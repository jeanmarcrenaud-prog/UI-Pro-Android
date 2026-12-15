// ─── API client (Strata ou Basalt — connexion directe) ──
// Le téléphone parle directement au serveur IA de la maison,
// API compatible OpenAI (Strata comme Basalt) :
//   GET  /v1/models           → modèles (+ statut côté Strata)
//   POST /v1/chat/completions → chat (stream SSE ou non)
// Clé API envoyée en `x-api-key` (+ Bearer) : acceptée par les deux.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { MsgRole, PersistedMsg, ContentPart } from './types';

const CONFIG_KEY = 'ui-pro-config';
const API_KEY_STORE = 'ui-pro-api-key';
const MESSAGES_KEY = 'ui-pro-messages';
// Clé API : Keystore Android / Keychain iOS — appareil déverrouillé, jamais dans les backups
const KEY_OPTS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

// Moteur connu : Strata (port 47832) ou Basalt (port 8080). Sert d'indice pour
// l'affichage du moteur ; la détection depuis le serveur prime.
export const BACKEND_PORTS = { strata: 47832, basalt: 8080 } as const;
export type BackendKind = keyof typeof BACKEND_PORTS;

export interface ChatConfig {
  baseUrl: string;        // ex "http://192.168.0.114:47832/v1" ou "...:8080/v1"
  apiKey: string;            // clé API du serveur (Strata ou Basalt)
  backend?: BackendKind;  // moteur choisi par l'utilisateur (indice d'affichage)
  ttsLanguage?: string;   // voix TTS de l'appareil (expo-speech), ex "fr-FR"
  model?: string;         // id de modèle forcé ('' = modèle actif du serveur)
  theme?: 'light' | 'dark'; // thème de l'interface (persisté)
}
/** Message envoyé au serveur (subset de Msg, sans l'id runtime). Le contenu peut être du texte simple ou un tableau multimodal OpenAI (texte + image_url). */
export type ChatMessage = { role: MsgRole; content: string | ContentPart[] };

// Modèle exposé par GET /v1/models (Strata ou Basalt)
export interface ModelInfo {
  name: string;         // id du modèle, ex "qwen4-35b-a3b-gsq-rco-iq3_xxs"
  backend: string;      // moteur détecté : "strata" (status présent) ou "" (autre)
  size?: string;        // non exposé par ces serveurs
  is_loaded?: boolean;  // status.value === 'loaded' → déjà en mémoire (Strata)
}
// (PersistedMsg : type partagé dans ./types — sans le champ runtime `playing`)

const DEFAULT_CONFIG: ChatConfig = {
  baseUrl: '', // forcé vide : l'utilisateur doit saisir l'adresse du serveur (voir ConfigScreen)
  apiKey: '',
};

/** Normalise l'URL de base : schéma, slash terminal, suffixe /v1 unique. */
export function normalizeBaseUrl(raw: string): string {
  let u = (raw || '').trim().replace(/\/+$/, '');
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = `http://${u}`;
  if (!/\/v1$/i.test(u)) u = `${u}/v1`;
  return u;
}

/** Déduit le moteur depuis le port de l'adresse (indice : 47832=Strata, 8080=Basalt). */
export function backendFromUrl(raw: string): BackendKind | undefined {
  const m = (raw || '').trim().match(/:(\d+)/);
  const port = m ? Number(m[1]) : NaN;
  if (port === BACKEND_PORTS.strata) return 'strata';
  if (port === BACKEND_PORTS.basalt) return 'basalt';
  return undefined;
}

function authHeaders(config: ChatConfig): Record<string, string> {
  // Strata exige `x-api-key` (Bearer seul → 401) ; Basalt aussi. Les deux sont
  // envoyés : le serveur accepte le double header et reste compatible Bearer.
  return config.apiKey
    ? { 'x-api-key': config.apiKey, Authorization: `Bearer ${config.apiKey}` }
    : {};
}

// ─── Store config (persistée) ────────────────────────

export async function loadConfig(): Promise<ChatConfig> {
  try {
    const raw = await AsyncStorage.getItem(CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ChatConfig>;
      // Migration : clé API historiquement stockée en clair dans AsyncStorage → SecureStore
      if (typeof parsed.apiKey === 'string' && parsed.apiKey) {
        await SecureStore.setItemAsync(API_KEY_STORE, parsed.apiKey, KEY_OPTS);
        delete parsed.apiKey;
        await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(parsed));
      }
      const apiKey = (await SecureStore.getItemAsync(API_KEY_STORE, KEY_OPTS)) ?? '';
      const ttsLanguage =
        typeof parsed.ttsLanguage === 'string' && parsed.ttsLanguage ? parsed.ttsLanguage : 'fr-FR';
      const model = typeof parsed.model === 'string' && parsed.model ? parsed.model : undefined;
      const theme = typeof parsed.theme === 'string' && parsed.theme ? parsed.theme : 'light';
      const backend =
        parsed.backend === 'strata' || parsed.backend === 'basalt' ? parsed.backend : undefined;
      return {
        baseUrl: normalizeBaseUrl(typeof parsed.baseUrl === 'string' ? parsed.baseUrl : ''),
        apiKey,
        backend,
        ttsLanguage,
        model,
        theme,
      };
    }
  } catch {
    /* pas de storage -> default */
  }
  return DEFAULT_CONFIG;
}

export async function saveConfig(config: ChatConfig): Promise<void> {
  try {
    // La clé API ne passe jamais par AsyncStorage (texte clair) → SecureStore (Keystore/Keychain)
    await AsyncStorage.setItem(
      CONFIG_KEY,
      JSON.stringify({
        baseUrl: normalizeBaseUrl(config.baseUrl),
        backend: config.backend,
        ttsLanguage: config.ttsLanguage,
        model: config.model,
        theme: config.theme,
      }),
    );
    if (config.apiKey) {
      await SecureStore.setItemAsync(API_KEY_STORE, config.apiKey, KEY_OPTS);
    } else {
      await SecureStore.deleteItemAsync(API_KEY_STORE, KEY_OPTS);
    }
  } catch {
    /* ignore */
  }
}

// ─── Historique des messages (persisté) ────────────

export async function loadMessages(): Promise<PersistedMsg[]> {
  try {
    const raw = await AsyncStorage.getItem(MESSAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m: any) =>
        m &&
        typeof m.id === 'string' &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string',
    );
  } catch {
    return [];
  }
}

export async function saveMessages(msgs: PersistedMsg[]): Promise<void> {
  try {
    // Limite l'historique persisté (évite un storage qui grossit sans limite)
    const trimmed = msgs.slice(-100).map(({ id, role, content }) => ({ id, role, content }));
    await AsyncStorage.setItem(MESSAGES_KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore */
  }
}

export async function clearMessages(): Promise<void> {
  try {
    await AsyncStorage.removeItem(MESSAGES_KEY);
  } catch {
    /* ignore */
  }
}

// ─── Historique multi-sessions (archivage) ───────────

const SESSIONS_KEY = 'ui-pro-sessions';
const RESTORE_KEY = 'ui-pro-restore';
const SESSIONS_MAX = 20; // garde le storage borné

/** Conversation archivée. Idempotence : upsert par `id` (= 1er message). */
export interface Session {
  id: string;
  title: string; // extrait du premier message, une ligne
  startedAt: number; // epoch ms (repris de l'id du 1er message)
  updatedAt: number; // epoch ms du dernier archivage
  count: number; // messages non vides archivés
  messages: PersistedMsg[];
}

/** Timestamp encodé dans l'id de message (`Date.now().toString(36)`). */
function startedFrom(id: string, fallback: number): number {
  const ts = parseInt(id.split('-')[0], 36);
  return Number.isFinite(ts) && ts > 0 ? ts : fallback;
}

/** Construit une session archivable ; `null` si la conversation est trop mince. */
function sessionOf(msgs: PersistedMsg[], now: number): Session | null {
  const withContent = msgs.filter((m) => m.content.trim().length > 0);
  if (withContent.length < 2) return null; // une salutation seule n'est pas une conversation
  const first = withContent[0];
  const titleSource = withContent.find((m) => m.role === 'user') ?? first;
  return {
    id: first.id,
    title: titleSource.content.replace(/\s+/g, ' ').trim().slice(0, 80),
    startedAt: startedFrom(first.id, now),
    updatedAt: now,
    count: withContent.length,
    messages: withContent.slice(-100).map(({ id, role, content }) => ({ id, role, content })),
  };
}

export async function listSessions(): Promise<Session[]> {
  try {
    const raw = await AsyncStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s: any) =>
        s && typeof s.id === 'string' && typeof s.title === 'string' && Array.isArray(s.messages),
    );
  } catch {
    return [];
  }
}

/** Archive la conversation en cours (remplace l'entrée du même id). */
export async function archiveSession(msgs: PersistedMsg[]): Promise<Session | null> {
  const session = sessionOf(msgs, Date.now());
  if (!session) return null;
  try {
    const all = await listSessions();
    const next = [session, ...all.filter((s) => s.id !== session.id)].slice(0, SESSIONS_MAX);
    await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
    return session;
  } catch {
    return null;
  }
}

export async function loadSession(id: string): Promise<PersistedMsg[]> {
  const all = await listSessions();
  return all.find((s) => s.id === id)?.messages ?? [];
}

export async function deleteSession(id: string): Promise<void> {
  try {
    const all = await listSessions();
    await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(all.filter((s) => s.id !== id)));
  } catch {
    /* ignore */
  }
}

/** Renomme une session archivée (idempotent : upsert par id). */
export async function setSessionTitle(id: string, newTitle: string): Promise<void> {
  try {
    const all = await listSessions();
    const next = all.map((s) =>
      s.id === id ? { ...s, title: newTitle.trim().slice(0, 80) || s.title, updatedAt: Date.now() } : s,
    );
    await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export async function clearSessions(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SESSIONS_KEY);
  } catch {
    /* ignore */
  }
}

// Demande de restauration posée par /history, consommée par l'écran Chat.
export async function setRestoreRequest(id: string): Promise<void> {
  try {
    await AsyncStorage.setItem(RESTORE_KEY, id);
  } catch {
    /* ignore */
  }
}

export async function takeRestoreRequest(): Promise<string | null> {
  try {
    const id = await AsyncStorage.getItem(RESTORE_KEY);
    if (id) await AsyncStorage.removeItem(RESTORE_KEY);
    return id ?? null;
  } catch {
    return null;
  }
}

// ─── Types de réponse ────────────────────────────────

export interface HealthData {
  available?: boolean;
  status?: string;
  models?: number;
  /** ok = 2xx · auth = 401/403 · http = autre code · unreachable = pas de réponse. */
  verdict: 'ok' | 'auth' | 'http' | 'unreachable';
  /** Code HTTP reçu — absent quand le serveur n'a pas répondu. */
  code?: number;
  [key: string]: unknown;
}

export interface ChatResponse {
  result?: string;
  status?: string;
  error?: string;
}

// ─── LLM actif : modèle + moteur ──────────────────────

export interface LlmInfo {
  model: string;    // modèle actif résolu (choix config > loaded > premier)
  provider: string; // moteur détecté : "strata", "basalt" ou "" (inconnu)
}

// ─── Fetch avec timeout + retry (Android n'a pas de timeout par défaut sur fetch) ──

const TIMEOUT_MS = { chat: 120_000, health: 10_000 };

/** Classification des erreurs réseau pour affichage utilisateur. */
export type NetworkErrorKind = 'dns' | 'timeout' | 'refused' | 'server' | 'rate-limit' | 'unknown';

interface ClassifiedError {
  kind: NetworkErrorKind;
  message: string;
}

/** Classifie une erreur fetch en type exploitable (DNS, timeout, refused, etc.). */
function classifyNetworkError(e: any): ClassifiedError {
  if (e?.name === 'AbortError') {
    return { kind: 'timeout', message: 'Délai dépassé — serveur injoignable ?' };
  }
  const msg = String(e?.message || '');
  if (msg.includes('ENOTFOUND') || msg.includes('getaddrinfo')) {
    return { kind: 'dns', message: 'DNS non résolu — vérifie l\'adresse du serveur' };
  }
  if (msg.includes('ECONNREFUSED')) {
    return { kind: 'refused', message: 'Connexion refusée — serveur éteint ou port bloqué ?' };
  }
  if (msg.includes('ETIMEDOUT') || msg.includes('timeout')) {
    return { kind: 'timeout', message: 'Timeout réseau — le serveur ne répond pas' };
  }
  return { kind: 'unknown', message: 'Erreur réseau — vérifie ta connexion' };
}

/** Retente une requête avec backoff exponentiel (3 tentatives max). */
async function fetchWithRetry(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  maxRetries: number = 3,
): Promise<Response> {
  let lastError: any = null;
  const backoffs = [2000, 5000, 15000]; // ms entre chaque tentative

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, { ...init, signal: controller.signal });
        clearTimeout(timer);
        return res;
      } catch (e: any) {
        clearTimeout(timer);
        throw e;
      }
    } catch (e: any) {
      lastError = e;
      // Ne pas retenter si erreur 4xx (clé invalide, etc.) — seulement 5xx ou réseau
      if (e?.name !== 'AbortError' && e?.status && e.status >= 400 && e.status < 500) {
        throw e;
      }
      if (attempt === maxRetries) break;
      // Attente avant la prochaine tentative
      await new Promise((resolve) => setTimeout(resolve, backoffs[attempt] || 15000));
    }
  }
  // Toutes les tentatives ont échoué : classer et lever l'erreur
  const classified = classifyNetworkError(lastError);
  throw new Error(`${classified.message} (${maxRetries + 1} tentatives)`);
}

// ─── Chat : POST /v1/chat/completions (non-streamé) ──

export async function sendChat(
  config: ChatConfig,
  model: string,
  messages: ChatMessage[],
): Promise<ChatResponse> {
  const base = normalizeBaseUrl(config.baseUrl);
  if (!base) throw new Error('URL du serveur manquante');
  const res = await fetchWithRetry(
    `${base}/chat/completions`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(config),
      },
      body: JSON.stringify({ messages, stream: false, ...(model ? { model } : {}) }),
    },
    TIMEOUT_MS.chat,
    1, // retry unique pour le chat (éviter trop long)
  );

  if (res.status === 401 || res.status === 403) {
    throw new Error('Clé API invalide (401/403) — vérifie la clé du serveur');
  }
  if (!res.ok) {
    let detail = `Erreur ${res.status}`;
    try {
      const d: any = await res.json();
      detail = String(d?.error?.message || d?.error || detail);
    } catch {
      /* corps non-JSON */
    }
    throw new Error(detail);
  }

  const data: any = await res.json().catch(() => null);
  const content = data?.choices?.[0]?.message?.content;
  const result = typeof content === 'string' ? content : '';
  return {
    result,
    status: result ? 'success' : 'unknown',
    error: typeof data?.error?.message === 'string' ? data.error.message : undefined,
  };
}

// ─── Santé : GET /v1/models — 200 = API joignable + clé acceptée ──

export async function checkHealth(
  config: ChatConfig,
): Promise<HealthData | null> {
  const base = normalizeBaseUrl(config.baseUrl);
  if (!base) return null;
  try {
    const res = await fetchWithRetry(
      `${base}/models`,
      { method: 'GET', headers: authHeaders(config) },
      TIMEOUT_MS.health,
      2, // 2 retries pour la santé (rapide)
    );
    const d: any = await res.json().catch(() => null);
    const models = Array.isArray(d?.data) ? d.data.length : 0;
    if (res.ok) {
      return { available: true, status: 'ok', models, verdict: 'ok', code: res.status };
    }
    // Une réponse est une réponse : 401 veut dire « serveur joignable, clé refusée ».
    if (res.status === 401 || res.status === 403) {
      return { available: true, status: 'auth', models, verdict: 'auth', code: res.status };
    }
    return { available: true, status: `http-${res.status}`, models, verdict: 'http', code: res.status };
  } catch {
    // Pas de réponse du tout : réseau, adresse, serveur éteint.
    return { available: false, status: 'unreachable', verdict: 'unreachable' };
  }
}

// ─── Modèles exposés : GET /v1/models ────────────────

/**
 * Liste des modèles du serveur (GET /v1/models, OpenAI) — Strata ou Basalt.
 * Le moteur est détecté depuis la réponse : Strata expose `status.value ===
 * 'loaded'` (déjà en mémoire, donc sans délai de chargement) ; Basalt non.
 * Ne lève jamais — renvoie une liste vide défensive si injoignable.
 */
export async function fetchModels(config: ChatConfig): Promise<ModelInfo[]> {
  const base = normalizeBaseUrl(config.baseUrl);
  if (!base) return [];
  try {
    const res = await fetchWithRetry(
      `${base}/models`,
      { method: 'GET', headers: authHeaders(config) },
      TIMEOUT_MS.health,
      2, // 2 retries pour les modèles
    );
    if (!res.ok) return [];
    const d: any = await res.json().catch(() => null);
    const arr: any[] = Array.isArray(d?.data) ? d.data : [];
    // Basalt signale owned_by 'basalt' ; Strata non → par défaut 'strata'
    return arr
      .map((m) => {
        const name = typeof m?.id === 'string' ? m.id.trim() : '';
        const backend = m && typeof m === 'object' && m.owned_by === 'basalt' ? 'basalt' : 'strata';
        return { name, backend, is_loaded: m?.status?.value === 'loaded' };
      })
      .filter((m) => m.name);
  } catch {
    return [];
  }
}

/** Résout le modèle à demander : choix config > modèle chargé > premier exposé. */
export function resolveActiveModel(config: ChatConfig, models: ModelInfo[]): string {
  const chosen = (config.model || '').trim();
  if (chosen) return chosen;
  const loaded = models.find((m) => m.is_loaded);
  return loaded?.name || models[0]?.name || '';
}

/**
 * LLM actif affiché (header) : modèle résolu + moteur détecté (Strata/Basalt).
 * Ne lève jamais : renvoie `null` si aucun modèle n'est exposé.
 */
export async function fetchLlmInfo(config: ChatConfig): Promise<LlmInfo | null> {
  const models = await fetchModels(config);
  const model = resolveActiveModel(config, models);
  if (!model) return null;
  // Moteur : détection serveur (Strata expose `status`), sinon indice port/choix.
  const detected = models.find((m) => m.name === model)?.backend;
  const provider = detected || backendFromUrl(config.baseUrl) || config.backend || '';
  return { model, provider };
}