// ─── API client ui-pro (backend local) ──────────────
// Backend FastAPI : POST /api/chat     {message, model?, provider?} + header x-api-key → {result}
//                   GET  /health      (sans auth)
//                   POST /api/mario/tts {text, voice?} → WAV bytes (22050 Hz)

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const CONFIG_KEY = 'ui-pro-config';
const API_KEY_STORE = 'ui-pro-api-key';
const MESSAGES_KEY = 'ui-pro-messages';
// Clé API : Keystore Android / Keychain iOS — appareil déverrouillé, jamais dans les backups
const KEY_OPTS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export interface ChatConfig {
  baseUrl: string; // ex "http://192.168.0.50:8000"
  apiKey: string;
  voice?: string; // voix TTS sélectionnée (persistée avec la config)
}

// Message persisté (sans champ runtime `playing`)
export interface PersistedMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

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
      return { baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '', apiKey, voice };
    }
  } catch {
    /* pas de storage -> default */
  }
  return DEFAULT_CONFIG;
}

export async function saveConfig(config: ChatConfig): Promise<void> {
  try {
    // La clé API ne passe jamais par AsyncStorage (texte clair) → SecureStore (Keystore/Keychain)
    await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify({ baseUrl: config.baseUrl, voice: config.voice }));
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
      body: JSON.stringify({ message }),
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
    const res = await fetch(url, {
      headers: config.apiKey ? { 'x-api-key': config.apiKey } : {},
    });
    if (!res.ok) return [];
    const d: any = await res.json().catch(() => ({}));
    if (Array.isArray(d.voices)) return d.voices;
  } catch {}
  return [];
}
