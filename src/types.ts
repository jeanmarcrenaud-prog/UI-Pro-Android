// ─── Types partagés (hors src/app : Expo Router = routes only) ────

export type MsgRole = 'user' | 'assistant';

/** Pièce jointe image (encodée base64 pour l'envoi, uri pour l'affichage). */
export interface ImageAttachment {
  uri: string;        // chemin fichier local (file://...) pour l'affichage
  base64: string;     // données encodées base64 (sans préfixe data:)
  mimeType: string;   // ex 'image/jpeg', 'image/png'
  name?: string;      // nom du fichier
  width?: number;     // dimensions optionnelles
  height?: number;
}

/** Mesures de génération d'une réponse (source : `usage` du serveur SSE). */
export interface GenStats {
  completionTokens: number;
  reasoningTokens: number;
  promptTokens: number;
  elapsedMs: number;
  tokPerSec: number;
}

/** Message de conversation (runtime). */
export interface Msg {
  id: string;
  role: MsgRole;
  content: string;
  /** Image jointe (messages utilisateur uniquement). Jamais persistée telle quelle : le base64 est trop volumineux. */
  image?: ImageAttachment;
  /** Runtime uniquement : lecture TTS en cours. Jamais persisté. */
  playing?: boolean;
  /** Mesures de la réponse (tok/s, tokens, durée) — assistant seulement. */
  stats?: GenStats;
}

/** Message persisté (AsyncStorage) — sans l'état runtime `playing` ni l'image base64. */
export type PersistedMsg = Omit<Msg, 'playing' | 'image'>;

/** Partie de contenu (format OpenAI multimodal : texte + image_url). */
export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

/** Clés de suggestion de l'état vide. */
export const SUGGESTION_KEYS = ['sug1', 'sug2', 'sug3', 'sug4'] as const;
export type SuggestionKey = (typeof SUGGESTION_KEYS)[number];

/** Émojis associés aux suggestions (index aligné sur SUGGESTION_KEYS). */
export const SUGGESTION_ICONS = ['💻', '🐛', '✍️', '💡'] as const;
