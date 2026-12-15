// ─── Streaming SSE — API OpenAI (Strata ou Basalt) ─────
// React Native n'a pas d'EventSource : lecture progressive de
// xhr.responseText via XHR. Chunks `data: {choices:[{delta:{content}}]}`,
// lignes `: keep-alive` ignorées, fin sur `data: [DONE]` ou finish_reason.

import type { ChatConfig, ChatMessage } from './api';
import { normalizeBaseUrl } from './api';

/** Classification rapide des erreurs réseau pour SSE. */
function classifySseError(e: any): string {
  const msg = String(e?.message || '');
  if (msg.includes('ENOTFOUND') || msg.includes('getaddrinfo')) {
    return 'DNS non résolu — vérifie l\'adresse du serveur';
  }
  if (msg.includes('ECONNREFUSED')) {
    return 'Connexion refusée — serveur éteint ou port bloqué ?';
  }
  if (msg.includes('ETIMEDOUT') || msg.includes('timeout')) {
    return 'Timeout réseau — le serveur ne répond pas';
  }
  return 'Réseau — serveur injoignable ?';
}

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

/** Mesures de génération, depuis le chunk `usage` du serveur. */
export interface StreamStats {
  completionTokens: number;
  reasoningTokens: number;
  promptTokens: number;
  /** Durée de la phase de décodage (du 1er token à la fin). */
  elapsedMs: number;
  tokPerSec: number;
}

const STREAM_TIMEOUT_MS = 180_000;
/** Marge après `finish_reason` : le chunk `usage` arrive juste après. */
const USAGE_GRACE_MS = 1_500;

/**
 * Streame une conversation vers POST /v1/chat/completions (stream: true).
 * onChunk reçoit les fragments `delta.content` au fil de l'eau ;
 * `reasoning_content` (modèles de raisonnement) est ignoré pour l'affichage.
 * Résout avec les mesures de génération (`StreamStats`), ou `null` si le
 * serveur n'a renvoyé aucun `usage`. Lève StreamAbortedError si annulé.
 */
export function streamChat(
  config: ChatConfig,
  model: string,
  messages: ChatMessage[],
  onChunk: (chunk: string) => void,
  options?: StreamChatOptions,
): Promise<StreamStats | null> {
  return new Promise<StreamStats | null>((resolve, reject) => {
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
    let firstTokenAt = 0; // horodatage du premier token décodé
    let usage: any = null; // chunk `usage` (tokens prompt/completion)
    let graceTimer: ReturnType<typeof setTimeout> | null = null;

    const timer = setTimeout(
      () =>
        finish(
          new Error(
            `Délai dépassé (${Math.round(timeoutMs / 1000)}s) — génération trop longue ?`,
          ),
        ),
      timeoutMs,
    );

    function computeStats(): StreamStats | null {
      const completion = Number(usage?.completion_tokens) || 0;
      const elapsedMs = firstTokenAt > 0 ? Date.now() - firstTokenAt : 0;
      if (completion <= 0 || elapsedMs <= 0) return null;
      return {
        completionTokens: completion,
        reasoningTokens:
          Number(usage?.completion_tokens_details?.reasoning_tokens) || 0,
        promptTokens: Number(usage?.prompt_tokens) || 0,
        elapsedMs,
        tokPerSec: completion / (elapsedMs / 1000),
      };
    }

    function finish(err?: Error) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (graceTimer) clearTimeout(graceTimer);
      try {
        xhr.abort();
      } catch {
        /* déjà terminé */
      }
      if (err) reject(err);
      else resolve(computeStats());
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
          if (d?.usage) usage = d.usage; // chunk final compté par le serveur
          const choice = Array.isArray(d?.choices) ? d.choices[0] : undefined;
          const delta = choice?.delta ?? {};
          const content = delta.content;
          if (typeof content === 'string' && content) {
            if (!firstTokenAt) firstTokenAt = Date.now();
            onChunk(content);
          } else if (typeof delta.reasoning_content === 'string') {
            if (!firstTokenAt) firstTokenAt = Date.now();
          }
          if (choice?.finish_reason) {
            // Ne pas clore ici : le chunk `usage` arrive juste après.
            // Fermeture de secours si le socket traîne.
            if (!graceTimer) {
              graceTimer = setTimeout(() => {
                processLines();
                finish();
              }, USAGE_GRACE_MS);
            }
          }
        } catch {
          /* chunk partiel : ignoré */
        }
      }
    }

    xhr.onprogress = () => processLines();
    xhr.onload = () => {
      if (xhr.status === 401 || xhr.status === 403) {
        finish(new Error('Clé API invalide (401/403) — vérifie la clé du serveur'));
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
        // Si erreur 5xx, ajouter un message plus précis
        if (xhr.status >= 500) {
          msg = `Serveur indisponible (${xhr.status}) — réessaie dans quelques instants`;
        }
        finish(new Error(msg));
        return;
      }
      processLines(); // vider le buffer restant avant la résolution
      finish();
    };
    xhr.onerror = () => {
      const classified = classifySseError({ message: 'network' });
      finish(new Error(classified));
    };
    xhr.ontimeout = () => {
      finish(new Error('Timeout réseau — le serveur ne répond pas'));
    };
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
      // Strata et Basalt exigent `x-api-key` ; Bearer envoyé en plus pour la compatibilité.
      xhr.setRequestHeader('x-api-key', config.apiKey);
      xhr.setRequestHeader('Authorization', `Bearer ${config.apiKey}`);
    }
    const body = {
      messages,
      stream: true,
      stream_options: { include_usage: true },
      ...(model ? { model } : {}),
    };
    try {
      xhr.send(JSON.stringify(body));
    } catch (e: any) {
      finish(new Error(e?.message || 'Envoi impossible'));
    }
  });
}