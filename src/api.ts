// ─── API client ui-pro (backend local) ──────────────
// Backend FastAPI : POST /api/chat     {message, model?, provider?} + header x-api-key → {result}
//                   GET  /health      (sans auth)
//                   POST /api/mario/tts {text, voice?} → WAV bytes (22050 Hz)

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { PersistedMsg } from './types';


const CONFIG_KEY = 'ui-pro-config';
const API_KEY_STORE = 'ui-pro-api-key';
const MESSAGES_KEY = 'ui-pro-messages';
// Clé API : Keystore Android / Keychain iOS — appareil déverrouillé, jamais dans les backups
const KEY_OPTS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export interface ChatConfig {
  baseUrl: string; // ex "http://192.168.0.50:8000"
  apiKey: string;
  voice?: string; // voix TTS sélectionnée (persistée avec la config)
  model?: string; // modèle LLM choisi dans la config (persisté, '' = défaut backend)
  theme?: 'light' | 'dark'; // thème de l'interface (persisté)
}

// Modèle exposé par GET /api/models (backend local : LM Studio / Ollama)
export interface ModelInfo {
  name: string; // ex "qwen3.8-27b" — nom tel que retourné par GET /api/models
  backend: string; // "ollama" | "lmstudio" | ... — moteur qui le sert
  size?: string; // ex "27B" — taille (paramètres)
  is_loaded?: boolean; // true si déjà chargé en mémoire (choix recommandé pour la rapidité)
}

// (PersistedMsg : type partagé dans ./types — sans le champ runtime `playing`)

const DEFAULT_CONFIG: ChatConfig = {
  baseUrl: '', // forcé vide : l'utilisateur doit saisir l'IP du serveur (voir ConfigScreen)
  apiKey: '',
};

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
      const voice = typeof parsed.voice === 'string' && parsed.voice ? parsed.voice : undefined;
const model = typeof parsed.model === 'string' && parsed.model ? parsed.model : undefined;
      const theme = typeof parsed.theme === 'string' && parsed.theme ? parsed.theme : 'light';
      return { baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '', apiKey, voice, model, theme };
    }
  } catch {
    /* pas de storage -> default */
  }
  return DEFAULT_CONFIG;
}

export async function saveConfig(config: ChatConfig): Promise<void> {
  try {
    // La clé API ne passe jamais par AsyncStorage (texte clair) → SecureStore (Keystore/Keychain)
    await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify({ baseUrl: config.baseUrl, voice: config.voice, model: config.model, theme: config.theme }));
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

// ─── Types de réponse ────────────────────────────────

export interface HealthData {
  available?: boolean;
  status?: string;
  [key: string]: unknown;
}

export interface ChatResponse {
  result?: string;
  status?: string;
  error?: string;
}

// ─── LLM actif : modèle + moteur ──────────────────────

export interface LlmInfo {
  model: string; // ex "liquid/lfm2.5-1.2b" — modèle par défaut du chat
  provider: string; // ex "ollama" — moteur démarré (/api/mario/status), vide si inconnu
}

// ─── Fetch avec timeout (Android n'a pas de timeout par défaut sur fetch) ──

const TIMEOUT_MS = { chat: 30_000, health: 10_000, tts: 60_000 };

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      throw new Error(`Délai dépassé (${Math.round(timeoutMs / 1000)}s) — serveur injoignable ?`);
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// ─── Chat : POST /api/chat ────────────────────────────

export async function sendChat(
  config: ChatConfig,
  message: string,
): Promise<ChatResponse> {
  const url = `${config.baseUrl}/api/chat`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { 'x-api-key': config.apiKey } : {}),
      },
      body: JSON.stringify({ message, ...(config.model ? { model: config.model } : {}) }),
    },
    TIMEOUT_MS.chat,
  );

  if (res.status === 401 || res.status === 403) {
    throw new Error('Clé API invalide (401/403) — vérifie x-api-key');
  }
  if (!res.ok) {
    let detail = `Erreur ${res.status}`;
    try {
      const d = await res.json();
      if (d.detail || d.error) detail = String(d.detail || d.error);
    } catch {}
    throw new Error(detail);
  }

  const data: ChatResponse = await res.json().catch(() => ({ result: '' }));
  return {
    result: typeof data.result === 'string' ? data.result : '',
    status: data.status || (data.result ? 'success' : 'unknown'),
    error: data.error,
  };
}

// ─── Santé : GET /health ──────────────────────────────

export async function checkHealth(
  config: ChatConfig,
): Promise<HealthData | null> {
  const url = `${config.baseUrl}/health`;
  const res = await fetchWithTimeout(url, { method: 'GET' }, TIMEOUT_MS.health);
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

// ─── TSS : POST /api/mario/tss → WAV bytes ────────────

export async function synthesizeSpeech(
  config: ChatConfig,
  text: string,
  voice?: string,
): Promise<ArrayBuffer> {
  const url = `${config.baseUrl}/api/mario/tts`;
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { 'x-api-key': config.apiKey } : {}),
      },
      body: JSON.stringify(voice ? { text, voice } : { text }),
    },
    TIMEOUT_MS.tts,
  );

  if (res.status === 401 || res.status === 403) {
    throw new Error('Clé API invalide pour TSS');
  }
  if (!res.ok) {
    let detail = `TSS ${res.status}`;
    try {
      const d = await res.json();
      if (d.detail) detail = String(d.detail);
    } catch {}
    throw new Error(detail);
  }

  // Le backend retourne un WAV en bytes (22050 Hz)
  const buf: ArrayBuffer = await res.arrayBuffer();
  return buf;
}

// ─── Voix TSS : GET /api/mario/voices ────────────────

export async function fetchVoices(
  config: ChatConfig,
): Promise<string[]> {
  try {
    const url = `${config.baseUrl}/api/mario/voices`;
    const res = await fetchWithTimeout(url, {
      headers: config.apiKey ? { 'x-api-key': config.apiKey } : {},
    }, TIMEOUT_MS.health);
    if (!res.ok) return [];
    const d: any = await res.json().catch(() => ({}));
    if (Array.isArray(d.voices)) return d.voices;
  } catch {}
  return [];
}

// ─── LLM actif : GET /api/settings (modèle) + /api/mario/status (moteur) ──

/**
 * Renvoie le LLM actif : le modèle par défaut du backend (`settings.model_fast`,
 * appliqué par POST /api/stream quand aucun modèle n'est fourni) et le moteur
 * réellement démarré (`llm_service` de /api/mario/status : ollama / lmstudio /
 * lemonade…), indépendamment du modèle.
 * Ne lève jamais : renvoie `null` si les deux sont indisponibles.
 */
export async function fetchLlmInfo(config: ChatConfig): Promise<LlmInfo | null> {
  const headers: Record<string, string> = config.apiKey ? { 'x-api-key': config.apiKey } : {};
  try {
    const [sRes, mRes] = await Promise.all([
      fetchWithTimeout(`${config.baseUrl}/api/settings`, { method: 'GET', headers }, TIMEOUT_MS.health),
      fetchWithTimeout(`${config.baseUrl}/api/mario/status`, { method: 'GET', headers }, TIMEOUT_MS.health),
    ]);

    // Modèle par défaut utilisé par le chat (POST /api/stream sans modèle explicite)
    let model = '';
    if (sRes.ok) {
      const s: any = await sRes.json().catch(() => null);
      model = typeof s?.model_fast === 'string' ? s.model_fast.trim() : '';
    }

    // Moteur réellement démarré, indépendant du modèle ("none" = aucun moteur LLM)
    let provider = '';
    if (mRes.ok) {
      const m: any = await mRes.json().catch(() => null);
      const svc = typeof m?.llm_service === 'string' ? m.llm_service.trim() : '';
      if (svc && svc !== 'none') provider = svc;
    }

    if (!model && !provider) return null;
    return { model, provider };
  } catch {
    return null;
  }
}
// ─── Modèles LLM disponibles : GET /api/models ──────────────────

/**
 * Liste des modèles LLM exposés par le backend local (LM Studio / Ollama).
 * Chaque modèle porte son nom, son moteur et sa taille ; is_loaded indique
 * s'il est déjà chargé en mémoire (choix recommandé pour la rapidité).
 * Ne lève jamais — renvoie une liste vide défensive si injoignable.
 */
export async function fetchModels(config: ChatConfig): Promise<ModelInfo[]> {
  const headers: Record<string, string> = config.apiKey ? { 'x-api-key': config.apiKey } : {};
  try {
    const res = await fetchWithTimeout(
      `${config.baseUrl}/api/models`,
      { method: 'GET', headers },
      TIMEOUT_MS.health,
    );
    if (!res.ok) return [];
    const d: any = await res.json().catch(() => null);
    const arr: any[] = Array.isArray(d?.models) ? d.models : [];
    return arr.map((m) => {
      const name = typeof m?.name === 'string' ? m.name.trim() : '';
      if (!name) return { name, backend: '' };
      return {
        name,
        backend: typeof m?.backend === 'string' ? m.backend : '',
        size: typeof m?.size === 'string' ? m.size : undefined,
        is_loaded: typeof m?.is_loaded === 'boolean' ? m.is_loaded : false,
      };
    });
  } catch {
    return [];
  }
}
