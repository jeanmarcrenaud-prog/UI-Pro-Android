// ─── i18n léger (FR / EN) ──────────────────────────────
// Détection device via expo-localization, préférence persistée (AsyncStorage).
// Hook : useSyncExternalStore (React 19) — pas de re-render inutile.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { useSyncExternalStore } from 'react';

export type Lang = 'fr' | 'en';

const LANG_KEY = 'ui-pro-lang';

const STRINGS = {
  fr: {
    // Config
    configTitle: '⚙️ Configuration',
    configSubtitle: 'Connexion au serveur ui-pro local',
    serverPlaceholder: 'URL du serveur (ex: http://192.168.0.50:8000)',
    serverHint: 'Emulateur Android : http://10.0.2.2:8000 — Device physique : IP LAN du PC (ex: http://192.168.0.50:8000)',
    httpWarning: '⚠ Connexion non chiffrée (HTTP) — LAN/dev uniquement. Exposer hors LAN : HTTPS ou tunnel.',
    apiKeyPlaceholder: 'Clé API (x-api-key)',
    voicesTitle: 'Voix TTS',
    languageTitle: 'Langue',
    urlInvalid: 'URL invalide — format attendu : http://192.168.0.50:8000',
    saveConnect: '💾 Enregistrer & Connecter',
    // Chat
    connected: 'Connecté',
    offline: 'Hors ligne',
    clearTitle: 'Effacer la conversation',
    clearMessage: "Supprimer tout l'historique ?",
    cancel: 'Annuler',
    clear: 'Effacer',
    emptyHistory: 'Envoie ton premier message pour démarrer…',
    speakAloud: 'Lecture vocale',
    inputPlaceholder: 'Parle à UI Pro...',
    emptyResponse: '(réponse vide)',
    ttsErrorTitle: 'Lecture vocale',
    ttsErrorBody: 'Lecture impossible : {msg}',
    genericError: 'Erreur',
    greeting: 'Bonjour 👋',
    greetingSub: 'Comment puis-je t’aider aujourd’hui ?',
    sug1: 'Explique-moi du code',
    sug2: 'Aide-moi à corriger un bug',
    sug3: 'Écris un script pour moi',
    sug4: 'Trouve de nouvelles idées',
    // États de chargement / actions
    stopGeneration: 'Arrêter la génération',
    sendMessage: 'Envoyer le message',
    activeModel: 'Modèle actif',
    generationStopped: 'Génération interrompue',
  },
  en: {
    configTitle: '⚙️ Configuration',
    configSubtitle: 'Connect to your local ui-pro server',
    serverPlaceholder: 'Server URL (e.g. http://192.168.0.50:8000)',
    serverHint: 'Android emulator: http://10.0.2.2:8000 — Physical device: your PC LAN IP (e.g. http://192.168.0.50:8000)',
    httpWarning: '⚠ Unencrypted connection (HTTP) — LAN/dev only. To expose beyond LAN: HTTPS or a tunnel.',
    apiKeyPlaceholder: 'API key (x-api-key)',
    voicesTitle: 'TTS voices',
    languageTitle: 'Language',
    urlInvalid: 'Invalid URL — expected format: http://192.168.0.50:8000',
    saveConnect: '💾 Save & Connect',
    connected: 'Online',
    offline: 'Offline',
    clearTitle: 'Clear conversation',
    clearMessage: 'Delete all history?',
    cancel: 'Cancel',
    clear: 'Clear',
    emptyHistory: 'Send your first message to start…',
    speakAloud: 'Read aloud',
    inputPlaceholder: 'Talk to UI Pro...',
    emptyResponse: '(empty response)',
    ttsErrorTitle: 'Read aloud',
    ttsErrorBody: 'Cannot play: {msg}',
    genericError: 'Error',
    greeting: 'Hello 👋',
    greetingSub: 'How can I help you today?',
    sug1: 'Explain some code',
    sug2: 'Help me fix a bug',
    sug3: 'Write me a script',
    sug4: 'Help me find new ideas',
    // Loading states / actions
    stopGeneration: 'Stop generating',
    sendMessage: 'Send message',
    activeModel: 'Active model',
    generationStopped: 'Generation stopped',
  },
} as const;

export type Strings = (typeof STRINGS)[Lang];

function detectDeviceLang(): Lang {
  const code = getLocales()[0]?.languageCode;
  return code === 'fr' ? 'fr' : 'en';
}

let currentLang: Lang = detectDeviceLang();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function getLang(): Lang {
  return currentLang;
}

export function setLang(lang: Lang): void {
  if (lang === currentLang) return;
  currentLang = lang;
  AsyncStorage.setItem(LANG_KEY, lang).catch(() => {});
  emit();
}

/** Restaure la préférence persistée (sinon langue device). Émet si changée. */
export async function loadLang(): Promise<Lang> {
  try {
    const stored = await AsyncStorage.getItem(LANG_KEY);
    if ((stored === 'fr' || stored === 'en') && stored !== currentLang) {
      currentLang = stored;
      emit();
    }
  } catch {
    /* keep device lang */
  }
  return currentLang;
}

/** Hook : réactif au changement de langue. */
export function useT(): Strings {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => STRINGS[currentLang],
  );
}

/** Remplace un placeholder : t.tpl.replace('{msg}', valeur). */
export function fmt(template: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replace(`{${k}}`, v),
    template,
  );
}
