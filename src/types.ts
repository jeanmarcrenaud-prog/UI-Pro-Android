// ─── Types partagés (hors src/app : Expo Router = routes only) ────

export type MsgRole = 'user' | 'assistant';

/** Message de conversation (runtime). */
export interface Msg {
  id: string;
  role: MsgRole;
  content: string;
  /** Runtime uniquement : lecture TTS en cours. Jamais persisté. */
  playing?: boolean;
}

/** Message persisté (AsyncStorage) — sans l'état runtime `playing`. */
export type PersistedMsg = Omit<Msg, 'playing'>;

/** Clés de suggestion de l'état vide. */
export const SUGGESTION_KEYS = ['sug1', 'sug2', 'sug3', 'sug4'] as const;
export type SuggestionKey = (typeof SUGGESTION_KEYS)[number];

/** Émojis associés aux suggestions (index aligné sur SUGGESTION_KEYS). */
export const SUGGESTION_ICONS = ['💻', '🐛', '✍️', '💡'] as const;
