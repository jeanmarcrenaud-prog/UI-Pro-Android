// ─── API client ui-pro (backend local) ──────────────
// Backend FastAPI : POST /api/chat     {message, model?, provider?} + header x-api-key → {result}
//                   GET  /health      (sans auth)
//                   POST /api/mario/tts {text, voice?} → WAV bytes (22050 Hz)

export interface ChatConfig {
  baseUrl: string; // ex "http://192.168.0.50:8000"
  apiKey: string;
}

const DEFAULT_CONFIG: ChatConfig = {
  baseUrl: 'http://localhost:8000',
  apiKey: '',
};

// ─── Store config (persistée) ────────────────────────
import AsyncStorage from '@react-native-async-storage/async-storage';

export async function loadConfig(): Promise<ChatConfig> {
  try {
    const raw = await AsyncStorage.getItem('ui-pro-config');
    if (raw) return JSON.parse(raw);
  } catch {
    /* pas de storage -> default */
  }
  return DEFAULT_CONFIG;
}

export async function saveConfig(config: ChatConfig): Promise<void> {
  try {
    await AsyncStorage.setItem('ui-pro-config', JSON.stringify(config));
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

// ─── Chat : POST /api/chat ────────────────────────────

export async function sendChat(
  config: ChatConfig,
  message: string,
): Promise<ChatResponse> {
  const url = `${config.baseUrl}/api/chat`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.apiKey ? { 'x-api-key': config.apiKey } : {}),
    },
    body: JSON.stringify({ message }),
  });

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
  const res = await fetch(url, { method: 'GET' });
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
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.apiKey ? { 'x-api-key': config.apiKey } : {}),
    },
    body: JSON.stringify(voice ? { text, voice } : { text }),
  });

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
