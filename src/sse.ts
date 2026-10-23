// ─── Streaming SSE mobile (POST /api/stream) ───────────
// Le backend (chat.py) émet des events `data: {'content': '…', 'done': false}`
// en repr Python (guillemets simples) — parseur tolérant côté client.
// RN n'a pas d'EventSource : XHR + onprogress sur responseText (cumulatif).

import type { ChatConfig } from './api';

const STREAM_TIMEOUT_MS = 180_000; // génération LLM longue possible

/** Erreur levée quand l'utilisateur interrompt la génération (bouton Stop). */
export class StreamAbortedError extends Error {
  constructor() {
    super('Génération interrompue');
    this.name = 'AbortError';
  }
}

export interface StreamChatOptions {
  /** Permet d'interrompre le flux (bouton Stop de l'InputBar). */
  signal?: AbortSignal;
}

/**
 * Envoie un message et stream la réponse token par token.
 * Résout à la fin du flux (`done: true` ou fin de réponse HTTP).
 * Rejette avec `StreamAbortedError` si `options.signal` est déclenché.
 */
export function streamChat(
  config: ChatConfig,
  message: string,
  onChunk: (text: string) => void,
  options?: StreamChatOptions,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${config.baseUrl}/api/stream`);
    xhr.setRequestHeader('Content-Type', 'application/json');
    if (config.apiKey) xhr.setRequestHeader('x-api-key', config.apiKey);
    xhr.timeout = STREAM_TIMEOUT_MS;

    let processed = 0; // octets déjà parsés de responseText
    let pending = ''; // dernière ligne incomplète
    let settled = false;

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      options?.signal?.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve();
    };

    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        /* déjà terminé */
      }
      finish(new StreamAbortedError());
    };

    if (options?.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener('abort', onAbort);
    }

    const handlePayload = (payload: string) => {
      let content: string | null = null;
      let done = false;
      let error: string | null = null;

      // 1) JSON strict (protocole unifié, si monté plus tard)
      try {
        const d = JSON.parse(payload) as {
          content?: unknown;
          done?: unknown;
          error?: unknown;
        };
        if (typeof d.content === 'string') content = d.content;
        if (d.done === true) done = true;
        if (d.error) error = String(d.error);
      } catch {
        // 2) repr Python (chat.py actuel) : {'content': '…', 'done': false}
        const c = payload.match(/'content':\s*'(.*)',\s*'done':/);
        if (c) content = c[1];
        if (/'done':\s*true/.test(payload)) done = true;
        const e = payload.match(/'error':\s*'(.*)'/);
        if (e) error = e[1];
      }

      if (content) onChunk(content);
      if (error) finish(new Error(error));
      else if (done) finish();
    };

    const pump = () => {
      const text = xhr.responseText ?? '';
      if (text.length <= processed) return;
      const delta = text.slice(processed);
      processed = text.length;
      const lines = (pending + delta).split('\n');
      pending = lines.pop() ?? ''; // conserve la ligne incomplète
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        handlePayload(trimmed.slice(5).trim());
      }
    };

    xhr.onprogress = pump;
    xhr.onload = () => {
      pump();
      // Flux terminé sans event `done` explicite (coupure serveur) : on clôture proprement
      finish();
    };
    xhr.onerror = () => finish(new Error('Réseau — serveur injoignable'));
    xhr.ontimeout = () =>
      finish(new Error('Délai dépassé (3 min) — génération trop longue ?'));

    const body: { message: string; model?: string } = { message };
  if (config.model) body.model = config.model;
  xhr.send(JSON.stringify(body));
  });
}
