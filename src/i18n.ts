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
    configSubtitle: 'Connexion directe au serveur IA (Strata ou Basalt, API compatible OpenAI)',
    serverPlaceholder: 'URL du serveur (ex: http://192.168.0.114:47832/v1)',
    serverHint: 'Émulateur Android : http://10.0.2.2:47832/v1 — Device physique : http://<IP-du-PC>:47832/v1 (le serveur doit partager le réseau local)',
    httpWarning: '⚠ Connexion non chiffrée (HTTP) — LAN/dev uniquement. Exposer hors LAN : HTTPS ou tunnel.',
    apiKeyPlaceholder: 'Clé API du serveur (Bearer)',
    modelTitle: 'Modèle LLM',
    modelHint: 'Modèle par défaut (vide) : le serveur utilise son modèle actif.',
    modelLoadedSuffix: '(chargé)',
    ttsLangTitle: 'Voix TTS (langue)',
    ttsHint: 'Synthèse vocale locale (TTS de l\u2019appareil) — aucune requête serveur.',
    languageTitle: 'Langue',
    urlInvalid: 'URL invalide — format attendu : http://host:port/v1 (ex: http://192.168.0.114:8080/v1)',
    saveConnect: '💾 Enregistrer & Connecter',
    backendTitle: 'Moteur',
    backendHint: 'Strata écoute sur le port 47832, Basalt sur le port 8080. Le port déduit le moteur automatiquement.',
    // Chat
    connected: 'Connecté',
    offline: 'Hors ligne',
  healthNoAddress: 'Aucune adresse serveur enregistrée — ouvre Préférences (☰ → ⚙️).',
  healthAuth: 'Serveur joignable mais clé refusée (401/403) — vérifie la clé en Préférences.',
  healthHttp: 'Serveur joignable, réponse HTTP {code} — modèle indisponible ?',
  healthUnreachable: 'Serveur sans réponse — vérifie l\u0027adresse et le Wi-Fi (même réseau).',
    clearTitle: 'Effacer la conversation',
    clearMessage: "Supprimer tout l'historique ?",
    cancel: 'Annuler',
    clear: 'Effacer',
    emptyHistory: 'Envoie ton premier message pour démarrer…',
    speakAloud: 'Lecture vocale',
    shareReply: 'Partager la réponse',
    shareReplyTitle: 'Biscotte — réponse',
    shareUnavailable: 'Partage indisponible sur cet appareil.',
    regenerate: 'Régénérer la réponse',
    inputPlaceholder: 'Parle à Biscotte…',
    startListening: 'Parler',
    stopListening: 'Arrêter',
    pickImage: '🖼️ Choisir une image',
    removeImage: "Supprimer l'image",
    imageReadErrorTitle: 'Image illisible',
    imageReadErrorBody: "L'image n'a pas pu être lue. Réessaie, ou choisis une autre photo.",
    shareTitle: 'Contenu partagé',
    shareUnsupported: "Ce type de partage n'est pas exploitable ici (texte ou image attendus).",
    voiceUnavailableTitle: 'Reconnaissance vocale',
    voiceUnavailableBody: "La reconnaissance vocale n'est pas disponible sur cet appareil.",
    voicePermissionTitle: 'Microphone',
    voicePermissionBody: "L'accès au microphone est nécessaire pour le mode vocal.",
    voiceErrorTitle: 'Erreur vocale',
    emptyResponse: '(réponse vide)',
    ttsErrorTitle: 'Lecture vocale',
    ttsErrorBody: 'Lecture impossible : {msg}',
    genericError: 'Erreur',
    greeting: 'Bonjour 👋',
    greetingSub: 'Comment puis-je t’aider aujourd’hui ?',
    systemDate: 'Contexte : aujourd’hui est le {date}.',
    greetingDate: 'Nous sommes le {date}.',
    sug1: 'Résume un texte que je vais coller',
    sug2: 'Rédige un mail professionnel',
    sug3: 'Brainstorme dix idées sur un sujet',
    sug4: 'Explique un concept simplement',
    sug5: 'Corrige et améliore une rédaction',
    sug6: 'Fais un plan d\u0027action pas à pas',
    suggestionsTitle: 'Suggestions',
    imageSuggestionsTitle: 'Suggestions pour la photo',
    img1: 'Décris cette photo en détail',
    img2: 'Extrais le texte de cette image',
    img3: 'Résume ce document ou cette capture',
    img4: 'Propose une légende pour cette photo',
    img5: 'Traduis le texte de cette image',
    img6: 'Signale ce qui pourrait être amélioré',
    // États de chargement / actions
    stopGeneration: 'Arrêter la génération',
    sendMessage: 'Envoyer le message',
    activeModel: 'Modèle actif',
    generationStopped: 'Génération interrompue',
    // Menu déroulant & historique
    menuTitle: 'Menu',
    menuClose: 'Fermer le menu',
    homeTitle: 'Accueil',
    menuPrefs: 'Préférences',
    menuHistory: 'Historique',
    menuNewChat: 'Nouvelle conversation',
    newChatMessage: 'Archiver la conversation en cours, puis en démarrer une nouvelle ?',
    historyTitle: 'Historique',
    historyEmpty: 'Aucune conversation archivée',
    historyMsgCount: '{n} messages',
    historyDelete: 'Supprimer cette conversation',
    historyRename: 'Renommer',
    historyRenameTitle: 'Nouveau nom',
    historyRenamePlaceholder: 'Nom de la conversation',
    historyRenameSaved: 'Renommé',
    historyClearAll: 'Tout effacer',
    historyClearMessage: 'Supprimer toutes les conversations archivées ?',
    historyClose: 'Retour',
    menuAbout: 'À propos',
    aboutTitle: 'À propos',
    aboutClose: 'Retour',
    aboutVersion: 'Version',
    aboutServer: 'Serveur',
    aboutModel: 'Modèle actif',
    aboutEngine: 'Moteur',
    aboutLang: 'Langue',
    aboutKey: 'Clé API',
    aboutKeyStored: 'Keystore Android (chiffrée)',
    aboutUnset: 'Non configuré',
    aboutOnline: 'serveur joignable',
    aboutOffline: 'serveur injoignable',
    aboutBuild: 'Build',
    aboutConfig: 'Configuration',
    aboutPerms: 'Permissions',
    aboutPermsNote:
      'Liste lue dans le manifeste fusionné du build release',
    aboutScopeApp: "déclarée par l'app",
    aboutScopeExpo: 'exposée par un module Expo',
    aboutScopeLib: 'exposée par une librairie native',
    aboutChangelog: 'Notes de version',
    permInternet: 'Appels au serveur IA (API + SSE)',
    permMic: 'Dictée vocale',
    permPhotos: 'Photos jointes aux messages',
    permCamera: 'Prise de vue depuis la galerie',
    permNetwork: 'État réseau — mises à jour Expo',
    permBiometric: 'Clé API chiffrée (Keystore / Keychain)',
    permOverlay: "Superposition — pas demandée par l'app",
    permVibrate: "Retour haptique — pas demandé par l'app",
    permReceiver: 'Récepteur dynamique interne',
    aboutCredits:
      'Client local — Strata ou Basalt sur le LAN · Expo Router · Material 3 dark',
  },
  en: {
    configTitle: '⚙️ Configuration',
    configSubtitle: 'Direct connection to your AI server (Strata or Basalt, OpenAI-compatible API)',
    serverPlaceholder: 'Server URL (e.g. http://192.168.0.114:47832/v1)',
    serverHint: 'Android emulator: http://10.0.2.2:47832/v1 — Physical device: http://<PC-LAN-IP>:47832/v1 (the server must share on the local network)',
    httpWarning: '⚠ Unencrypted connection (HTTP) — LAN/dev only. To expose beyond LAN: HTTPS or a tunnel.',
    apiKeyPlaceholder: 'Server API key (Bearer)',
    modelTitle: 'LLM model',
    modelHint: 'Default model (empty): the server uses its active model.',
    modelLoadedSuffix: '(loaded)',
    ttsLangTitle: 'TTS voice (language)',
    ttsHint: 'On-device speech synthesis — no server request.',
    languageTitle: 'Language',
    urlInvalid: 'Invalid URL — expected format: http://host:port/v1 (ex: http://192.168.0.114:8080/v1)',
    saveConnect: '💾 Save & Connect',
    backendTitle: 'Engine',
    backendHint: 'Strata listens on port 47832, Basalt on port 8080. The port infers the engine automatically.',
    connected: 'Online',
    offline: 'Offline',
  healthNoAddress: 'No server address saved — open Preferences (☰ → ⚙️).',
  healthAuth: 'Server reachable but key refused (401/403) — check the key in Preferences.',
  healthHttp: 'Server reachable, HTTP {code} response — model unavailable?',
  healthUnreachable: 'No answer from the server — check the address and the Wi-Fi (same network).',
    clearTitle: 'Clear conversation',
    clearMessage: 'Delete all history?',
    cancel: 'Cancel',
    clear: 'Clear',
    emptyHistory: 'Send your first message to start…',
    speakAloud: 'Read aloud',
    shareReply: 'Share the answer',
    shareReplyTitle: 'Biscotte — answer',
    shareUnavailable: 'Share unavailable on this device.',
    regenerate: 'Regenerate response',
    inputPlaceholder: 'Talk to Biscotte…',
    startListening: 'Speak',
    stopListening: 'Stop',
    pickImage: '🖼️ Pick an image',
    removeImage: 'Remove image',
    imageReadErrorTitle: 'Unreadable image',
    imageReadErrorBody: 'The image could not be read. Try again, or pick another photo.',
    shareTitle: 'Shared content',
    shareUnsupported: 'This share type cannot be used here (text or image expected).',
    voiceUnavailableTitle: 'Speech recognition',
    voiceUnavailableBody: 'Speech recognition is not available on this device.',
    voicePermissionTitle: 'Microphone',
    voicePermissionBody: 'Microphone access is required for voice mode.',
    voiceErrorTitle: 'Voice error',
    emptyResponse: '(empty response)',
    ttsErrorTitle: 'Read aloud',
    ttsErrorBody: 'Cannot play: {msg}',
    genericError: 'Error',
    greeting: 'Hello 👋',
    greetingSub: 'How can I help you today?',
    systemDate: 'Context: today is {date}.',
    greetingDate: 'Today is {date}.',
    sug1: 'Summarise a text I paste in',
    sug2: 'Draft a professional email',
    sug3: 'Brainstorm ten ideas on a topic',
    sug4: 'Explain a concept simply',
    sug5: 'Correct and improve a piece of writing',
    sug6: 'Build a step-by-step action plan',
    suggestionsTitle: 'Suggestions',
    imageSuggestionsTitle: 'Suggestions for the photo',
    img1: 'Describe this photo in detail',
    img2: 'Extract the text from this image',
    img3: 'Summarise this document or screenshot',
    img4: 'Suggest a caption for this photo',
    img5: 'Translate the text in this image',
    img6: 'Point out what could be improved',
    // Loading states / actions
    stopGeneration: 'Stop generating',
    sendMessage: 'Send message',
    activeModel: 'Active model',
    generationStopped: 'Generation stopped',
    // Dropdown menu & history
    menuTitle: 'Menu',
    menuClose: 'Close menu',
    homeTitle: 'Home',
    menuPrefs: 'Preferences',
    menuHistory: 'History',
    menuNewChat: 'New conversation',
    newChatMessage: 'Archive the current conversation, then start a new one?',
    historyTitle: 'History',
    historyEmpty: 'No archived conversation',
    historyMsgCount: '{n} messages',
    historyDelete: 'Delete this conversation',
    historyRename: 'Rename',
    historyRenameTitle: 'New name',
    historyRenamePlaceholder: 'Conversation name',
    historyRenameSaved: 'Renamed',
    historyClearAll: 'Clear all',
    historyClearMessage: 'Delete every archived conversation?',
    historyClose: 'Back',
    menuAbout: 'About',
    aboutTitle: 'About',
    aboutClose: 'Back',
    aboutVersion: 'Version',
    aboutServer: 'Server',
    aboutModel: 'Active model',
    aboutEngine: 'Engine',
    aboutLang: 'Language',
    aboutKey: 'API key',
    aboutKeyStored: 'Android Keystore (encrypted)',
    aboutUnset: 'Not set',
    aboutOnline: 'server reachable',
    aboutOffline: 'server unreachable',
    aboutBuild: 'Build',
    aboutConfig: 'Configuration',
    aboutPerms: 'Permissions',
    aboutPermsNote: 'Read from the merged manifest of the release build',
    aboutScopeApp: 'declared by the app',
    aboutScopeExpo: 'exposed by an Expo module',
    aboutScopeLib: 'exposed by a native library',
    aboutChangelog: 'Release notes',
    permInternet: 'Calls to the AI server (API + SSE)',
    permMic: 'Voice dictation',
    permPhotos: 'Photos attached to messages',
    permCamera: 'Taking a photo from the gallery',
    permNetwork: 'Network state — Expo updates',
    permBiometric: 'Encrypted API key (Keystore / Keychain)',
    permOverlay: 'Overlay — not requested by the app',
    permVibrate: 'Haptics — not requested by the app',
    permReceiver: 'Internal dynamic receiver',
    aboutCredits:
      'Local client — Strata or Basalt on the LAN · Expo Router · Material 3 dark',
  },
} as const;

export type Strings = (typeof STRINGS)[Lang];

// Noms de jours et de mois, formatés à la main : pas d'Intl côté Android.
const DAY_NAMES: Record<Lang, string[]> = {
  fr: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};
const MONTH_NAMES: Record<Lang, string[]> = {
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

/** Date du jour en toutes lettres, langue de l'appareil. Ex: « samedi 12 décembre 2026 ». */
export function todayDate(lang: Lang): string {
  const now = new Date();
  return `${DAY_NAMES[lang][now.getDay()]} ${now.getDate()} ${MONTH_NAMES[lang][now.getMonth()]} ${now.getFullYear()}`;
}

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