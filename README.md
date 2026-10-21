# UI-Pro — Client Android (Expo)

Application mobile (Expo / React Native) qui se connecte au **backend ui-pro local** (FastAPI, port 8000) pour discuter avec l'agent IA, écouter les réponses en synthèse vocale et suivre l'état du serveur — tout depuis un téléphone sur le même réseau local.

## Fonctionnalités

| Fonctionnalité | Détail |
|---|---|
| **Chat avec l'agent** | Envoi de messages, réponses token par token via **streaming SSE** (`POST /api/stream`, XHR `onprogress` — pas de dépendance native), avec **repli REST** (`POST /api/chat`) si le flux est vide ou interrompu (texte partiel conservé) |
| **Génération interruptible** | Bouton **Stop** pendant la génération : annule le flux SSE (`AbortController`), conserve le texte déjà reçu et rend la main immédiatement |
| **Clavier & zones sûres** | Clavier virtuel qui ne recouvre pas la saisie (`softwareKeyboardLayoutMode: "resize"` sur Android, `KeyboardAvoidingView` sur iOS), insets safe-area appliqués au header et à la barre de saisie |
| **Synthèse vocale (TTS)** | Bouton 🔊 par message → WAV 22 kHz (`POST /api/mario/tts`), **sélecteur de voix** (`GET /api/mario/voices`) persisté avec la config, lecture via `expo-audio` |
| **Santé du serveur** | Pastille Connecté / Hors ligne (`GET /health`, test au focus + au changement d'état de l'app) + **pull-to-refresh** pour re-tester manuellement |
| **Historique des conversations** | Persisté dans AsyncStorage (100 derniers messages), survit au redémarrage, bouton 🗑️ avec confirmation |
| **i18n FR / EN** | Détection de la langue du device (`expo-localization`), préférence persistée, sélecteur dans la config, toutes les chaînes UI traduites |
| **Configuration** | Modal de config : URL du serveur, clé API, voix TTS, langue — relue à chaque retour sur le chat |

## Interface & accessibilité

| Point | Détail |
|---|---|
| **Palette centralisée** | `src/theme.ts` : toutes les couleurs, espacements et rayons y sont définis une seule fois, plus aucune valeur en dur dans les écrans |
| **Contrastes WCAG** | Audit automatisé de la palette (texte sur fond, texte sur dégradé, placeholders) — **26/26 paires conformes** (`node --experimental-strip-types scripts/contrast-audit.mjs`) |
| **États de chargement** | Points animés (`TypingIndicator`) pendant la génération, indicateur d'accessibilité `progressbar` |
| **Cibles tactiles** | Boutons d'action ≥ 44 dp, libellés `accessibilityRole` / `accessibilityLabel` sur les contrôles iconiques |
| **Écran unique** | L'écran chat est décomposé en composants (`Header`, `MessageBubble`, `InputBar`, `SuggestionGrid`, `TypingIndicator`) — logique et affichage séparés |

## Sécurité

- **Clé API** stockée dans **SecureStore** (Keystore Android / Keychain iOS) — jamais dans les backups, jamais en clair dans AsyncStorage (migration automatique de l'ancien stockage).
- Avertissement explicite si l'URL est en **HTTP** (usage LAN/dev uniquement ; pour un accès hors LAN : HTTPS ou tunnel).
- Timeouts sur tous les appels (chat 30 s, santé 10 s, TTS 60 s, stream 3 min) via `AbortController` / XHR.

## Endpoints consommés

| Méthode | Endpoint | Rôle | Auth |
|---|---|---|---|
| `POST` | `/api/stream` | Réponse en streaming (SSE, format repr Python toléré + JSON) | `x-api-key` |
| `POST` | `/api/chat` | Réponse complète (repli) | `x-api-key` |
| `GET` | `/health` | Santé du backend | — |
| `POST` | `/api/mario/tts` | Synthèse vocale → WAV bytes | `x-api-key` |
| `GET` | `/api/mario/voices` | Liste des voix TTS | `x-api-key` |

## Architecture

```
android-client/
+-- src/
|   +-- app/                 # Routes Expo Router (file-based routing)
|   |   +-- _layout.tsx      # Stack racine + SafeAreaProvider + chargement langue
|   |   +-- index.tsx        # Écran chat (streaming, TTS, historique, pull-to-refresh)
|   |   +-- config.tsx       # Modal de configuration (URL, clé API, voix, langue)
|   +-- components/          # Composants d'UI (hors routes)
|   |   +-- Header.tsx        # En-tête : modèle, état serveur, effacer l'historique
|   |   +-- MessageBubble.tsx # Bulle de message (user/assistant) + lecture TTS
|   |   +-- InputBar.tsx      # Champ de saisie + boutons Envoyer / Stop
|   |   +-- SuggestionGrid.tsx# Suggestions de l'état vide
|   |   +-- TypingIndicator.tsx # Points animés pendant la génération
|   +-- theme.ts             # Palette + tokens (couleurs, espacements, rayons)
|   +-- types.ts             # Types partagés (Msg, PersistedMsg, suggestions)
|   +-- api.ts               # Client HTTP : config, SecureStore, chat, santé, TTS, voix
|   +-- sse.ts               # Streaming SSE (XHR onprogress, parseur JSON + repr Python)
|   +-- i18n.ts              # Dictionnaires FR/EN, useT (useSyncExternalStore)
+-- scripts/
|   +-- contrast-audit.mjs   # Audit WCAG de la palette (26 paires)
+-- app.json                 # Config Expo (scheme: ui-pro, plugins)
+-- package.json             # main: expo-router/entry
+-- TODO.md                  # Suivi des bugs / améliorations (31/31)
```

- **Expo Router** : toute navigation passe par `src/app/` ; le chat (`/`) renvoie vers la modale de config (`/config`) au premier lancement si aucune URL n'est définie.
- **Alias d'imports** : `@/*` → `./src/*` (tsconfig `paths`).
- Pas de dossiers `android/` / `ios/` manuels : générés à la volée (Continuous Native Generation), configurés via `app.json`.

## Démarrage

```bash
npm install
npx expo start          # dev server Metro
```

Puis :
- **Émulateur Android** : URL du serveur `http://10.0.2.2:8000` (loopback de l'hôte).
- **Téléphone physique** : IP LAN du PC (ex. `http://192.168.0.50:8000`), même Wi-Fi.

> **Development build requis** : l'app utilise des modules natifs (`expo-secure-store`, `expo-audio`, `expo-localization`) absents d'Expo Go. Lancer via `npx expo run:android` (ou un build EAS de profil development).

## Commandes

```bash
npx expo install <pkg>  # installer une dep compatible SDK (toujours préférer à npm add)
npx expo start          # dev server
npx expo lint           # lint
npx tsc --noEmit        # typecheck
npx expo-doctor         # diagnostic dépendances / config (attendu : 21/21)
node --experimental-strip-types scripts/contrast-audit.mjs  # audit contrastes WCAG (attendu : 0 échec / 26)
```

## Stack

Expo SDK 57 · React Native 0.86 · React 19 · TypeScript 6 (strict) · expo-router 57 · expo-audio · expo-secure-store · expo-localization · AsyncStorage
