// ─── Streaming SSE — API OpenAI du serveur Strata ──────
// React Native n'a pas d'EventSource : lecture progressive de
// xhr.responseText via XHR. Chunks `data: {choices:[{delta:{content}}]}`,
// lignes `: keep-alive` ignorées, fin sur `data: [DONE]` ou finish_reason.

import type { ChatConfig, ChatMessage } from './api';
import { normalizeBaseUrl } from './api';

export class StreamAbortedError extends Error {
  constructor() {
    super('Génération interrompue');
    this.name = 'AbortError'; // index.tsx teste e?.name === 'AbortError'
  }
}

export interface StreamChatOptions {
  /** Permet d'interrompre la génération (bouton Stop). */
  signal?: AbortSignal;
  /** Timeout global du flux (ms). */
  timeoutMs?: number;
}

const STREAM_TIMEOUT_MS = 180_000;

/**
 * Streame une conversation vers POST /v1/chat/completions (stream: true).
 * onChunk reçoit les fragments `delta.content` au fil de l'eau ;
 * `reasoning_content` (modèles de raisonnement) est ignoré pour l'affichage.
 * Lève StreamAbortedError (name 'AbortError') si signal annulé.
 */
export function streamChat(
  config: ChatConfig,
  model: string,
  messages: ChatMessage[],
  onChunk: (chunk: string) => void,
  options?: StreamChatOptions,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const base = normalizeBaseUrl(config.baseUrl);
    if (!base) {
      reject(new Error('URL du serveur manquante'));
      return;
    }
    const url = `${base}/chat/completions`;
    const timeoutMs = options?.timeoutMs ?? STREAM_TIMEOUT_MS;

    const xhr = new XMLHttpRequest();
    let done = false;
    let cursor = 0; // offset déjà traité dans xhr.responseText
    let partial = ''; // dernière ligne possiblement coupée

    const timer = setTimeout(
      () =>
        finish(
          new Error(
            `Délai dépassé (${Math.round(timeoutMs / 1000)}s) — génération trop longue ?`,
          ),
        ),
      timeoutMs,
    );

    function finish(err?: Error) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        xhr.abort();
      } catch {
        /* déjà terminé */
      }
      if (err) reject(err);
      else resolve();
    }

    function processLines() {
      const text = xhr.responseText.slice(cursor);
      cursor = xhr.responseText.length;
      const lines = (partial + text).split('\n');
      partial = lines.pop() ?? '';
      for (const raw of lines) {
        const line = raw.trim();
        if (!line || line.startsWith(':')) continue; // keep-alive / vide
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') {
          finish();
          return;
        }
        try {
          const d: any = JSON.parse(payload);
          const choice = Array.isArray(d?.choices) ? d.choices[0] : undefined;
          const content = choice?.delta?.content;
          if (typeof content === 'string' && content) onChunk(content);
          if (choice?.finish_reason) {
            finish();
            return;
          }
        } catch {
          /* chunk partiel : ignoré */
        }
      }
    }

    xhr.onprogress = () => processLines();
    xhr.onload = () => {
      if (xhr.status === 401 || xhr.status === 403) {
        finish(new Error('Clé API invalide (401/403) — vérifie la clé Strata'));
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        let msg = `Erreur ${xhr.status}`;
        try {
          const d: any = JSON.parse(xhr.responseText);
          msg = String(d?.error?.message || d?.error || msg);
        } catch {
          /* corps non-JSON */
        }
        finish(new Error(msg));
        return;
      }
      processLines(); // vider le buffer restant avant la résolution
      finish();
    };
    xhr.onerror = () => finish(new Error('Réseau — serveur injoignable ?'));
    xhr.onabort = () => finish(new StreamAbortedError());

    const signal = options?.signal;
    if (signal) {
      if (signal.aborted) {
        finish(new StreamAbortedError());
        return;
      }
      signal.addEventListener('abort', () => finish(new StreamAbortedError()), { once: true });
    }

    xhr.open('POST', url, true);
    xhr.setRequestHeader('Accept', 'text/event-stream');
    xhr.setRequestHeader('Content-Type', 'application/json');
    if (config.apiKey) {
      xhr.setRequestHeader('Authorization', `Bearer ${config.apiKey}`);
    }
    const body = {
      messages,
      stream: true,
      ...(model ? { model } : {}),
    };
    try {
      xhr.send(JSON.stringify(body));
    } catch (e: any) {
      finish(new Error(e?.message || 'Envoi impossible'));
    }
  });
}