// ─── Verdict réseau lisible ─────────────────────────────────
// Le serveur local répond, mais « Hors ligne » seul ne dit pas pourquoi :
// clé refusée (401), code inattendu, ou aucune réponse du tout. Une phrase,
// deux écrans (accueil + À propos) : la même lecture des deux côtés.
import { fmt, type Strings } from '@/i18n';
import type { HealthData } from '@/api';

/** true = serveur joignable ET clé acceptée (2xx). */
export function healthOkOf(h: HealthData | null): boolean {
  return h?.verdict === 'ok';
}

/** null = tout va bien ; sinon la phrase à afficher en bannière. */
export function healthNote(h: HealthData | null, t: Strings, hasAddress = true): string | null {
  if (!hasAddress) return t.healthNoAddress;
  if (!h) return t.healthUnreachable;
  if (h.verdict === 'ok') return null;
  if (h.verdict === 'auth') return t.healthAuth;
  if (h.verdict === 'http') return fmt(t.healthHttp, { code: String(h.code ?? '?') });
  return t.healthUnreachable;
}
