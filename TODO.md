# TODO — android-client

Suivi des bugs, corrections et améliorations.
Dernière analyse : **2026-10-18** (revue de code complète, docs Expo SDK 57 vérifiées).
Dernières corrections : **2026-10-21** — **phase 1 du plan d'amélioration UI livrée** : écran chat décomposé en 5 composants (`Header`, `MessageBubble`, `InputBar`, `SuggestionGrid`, `TypingIndicator`), palette centralisée dans `src/theme.ts` (audit WCAG 26/26), types partagés dans `src/types.ts`, bouton **Stop** (annulation SSE via `AbortController`), gestion du clavier (`softwareKeyboardLayoutMode: "resize"` + `KeyboardAvoidingView`), insets safe-area (header + barre de saisie), correctif `alert()` → `Alert.alert` sur l'écran de config. Vérif : `tsc` 0 · `expo lint` 0 · `expo-doctor` 21/21 · bundle Metro OK (1301 modules) · audit contrastes 0 échec / 26.

**Légende** : 🔴 critique · 🟠 moyen · 🟡 mineur · ✅ fait · ⬜ à faire

**Progression** : 31/31 corrigé · **phase 1 UI** livrée (items 1.1, 1.5, 4.1, 5.2 ci-dessous)

**🎉 Confirmation utilisateur (2026-10-20)** : l'application Android ne s'arrête plus — crash corrigé, installation e2e validée sur device Pixel 7 Pro.

---

## 🔴 Critiques

- [x] **TTS cassé — API `expo-av` utilisée avec `expo-audio`**
  - Fichier : `App.tsx:18, 168-184`
  - `const { Audio } = AudioExp` → `undefined` ; `Audio.Sound.createAsync` lève un `TypeError` silencieux (attrapé par le `catch`). Le bouton 🔊 ne fait rien.
  - Preuve : `npx tsc --noEmit` → `error TS2339: Property 'Audio' does not exist on type 'typeof import(".../expo-audio/build/index")'`
  - **Fix** : migrer vers `createAudioPlayer({ uri })` + `player.addListener('playbackStatusUpdate', s => s.didJustFinish)` + `player.remove()` (obligatoire, l'écran officielle : https://docs.expo.dev/versions/v57.0.0/sdk/audio/)
  - **Fait le** : 2026-10-18 ✅ — migration `createAudioPlayer` + event `playbackStatusUpdate`/`didJustFinish` + `player.remove()` ; garde anti-race (`tssReqIdRef`) incluse ; vérifié `tsc` 0 erreur

- [x] **Retirer `expo-av` de `package.json`**
  - Fichier : `package.json` (`"expo-av": "^16.0.8"`)
  - Absent de `bundledNativeModules.json` SDK 57 → plus dans le SDK ; jamais importé en JS ; mais **autolinké** dans les builds EAS/dev-client → risque de break native contre RN 0.86 + `expo-doctor` en échec.
  - **Fix** : `npm uninstall expo-av` (pas `expo install`)
  - **Fait le** : 2026-10-18 ✅ — `npm uninstall expo-av` + `npx expo install expo-asset` (peer manquante résolue en 57.0.20) + doublons `expo-asset`/`expo-constants` éliminés + `appVersionSource` retiré de `app.json` (champ supprimé du schéma SDK 57) ; `expo-doctor` 21/21

---

## 🟠 Moyens

- [x] **Pastille "Connecté" du header cassée**
  - Fichier : `App.tsx:255-259` + styles `statusDot` / `dotOk` / `dotBad`
  - `styles.statusDot` et `styles.dotOk/dotBad` appliqués au **même `View`** → carré 8×8 coloré avec texte qui déborde.
  - **Fix** : séparer — `View` conteneur (pill) + `View` enfant 8×8 (le point) + `Text`.
  - **Fait le** : 2026-10-18 ✅ — `statusPill` (conteneur) + point 8×8 enfant (`statusDot` + `dotOk`/`dotBad`) séparés ; texte "Connecté" / "Hors ligne"

- [x] **Race condition sur `playTss` (taps rapides)**
  - Fichier : `App.tsx:139-189`
  - Pas de token d'annulation : 2 taps → 2 requêtes TTS concurrentes → 2 players qui peuvent se chevaucher + fichier temp orphelin (`tempFileRef` à un seul emplacement).
  - **Fix** : garder un `requestIdRef` (incrémenté à chaque tap) ; ignorer la réponse si `id` périmé ; `player.remove()` + delete du fichier de l'ancien avant de démarrer le nouveau.
  - **Fait le** : 2026-10-18 ✅ — `tssReqIdRef` + cleanup player/fichier au démarrage + reset des spinners des autres messages

- [x] **Erreurs TTS invisibles pour l'utilisateur**
  - Fichier : `App.tsx:185-188`
  - Seul `console.warn` → aucun feedback UI.
  - **Fix** : afficher une alerte ou un message éphémère ; au minimum remettre le label du bouton en état d'erreur.
  - **Fait le** : 2026-10-18 ✅ — `Alert.alert('Lecture vocale', ...)` dans le catch de `playTss` (seulement si la requête n'est pas périmée)

- [x] **Spinner infini si serveur LAN injoignable**
  - Fichier : `src/api.ts` (`sendChat`, `checkHealth`, `synthesizeSpeech`)
  - `fetch` sans `AbortController` ni timeout ; Android n'a pas de timeout par défaut.
  - **Fix** : wrapper `fetchWithTimeout(ms)` via `AbortController` (ex. 30 s chat, 15 s health, 60 s TTS).
  - **Fait le** : 2026-10-18 ✅ — `fetchWithTimeout` + `TIMEOUT_MS` : chat 30 s · health 10 s · TTS 60 s ; erreur claire "Délai dépassé (Ns) — serveur injoignable ?"

- [x] **Double-tap nécessaire sur le bouton 🔊 (clavier ouvert)**
  - Fichier : `App.tsx:263` (`ScrollView`)
  - `keyboardShouldPersistTaps` non défini → premier tap ferme le clavier.
  - **Fix** : `keyboardShouldPersistTaps="always"` sur le `ScrollView`.
  - **Fait le** : 2026-10-18 ✅ — `keyboardShouldPersistTaps="always"` ajouté au `ScrollView` des messages

- [x] **Réponse vide affiche "unknown" dans une bulle**
  - Fichier : `App.tsx:202`
  - `res.result || res.error || res.status || '…'` → status `'unknown'` devient le message affiché.
  - **Fix** : afficher un message du type "(réponse vide)" et logger le status.
  - **Fait le** : 2026-10-18 ✅ — seul `result`/`error` est affiché ; sinon "(réponse vide)" + `console.warn` du status

---

## 🟡 Mineurs

- [x] **`KeyboardAvoidingView` importé mais jamais utilisé** — enveloppe maintenant le rendu principal (header + messages + input) avec `behavior={Platform.OS === 'ios' ? 'padding' : undefined}` (iOS est bien ciblé dans `app.json`). **Fait le** : 2026-10-18 ✅
- [x] **Santé serveur testée une seule fois** — re-test au retour au premier plan via `AppState.addEventListener('change')` (`active` + URL configurée). **Fait le** : 2026-10-18 ✅
- [x] **`fetchVoices` code mort** — désormais appelé par `ConfigScreen` pour afficher les voix TTS disponibles. **Fait le** : 2026-10-18 ✅
- [x] **`await file.write(...)`** — `App.tsx` ; `write()` est synchrone (`void`) en SDK 57. ~~Retirer le `await`.~~ **Fait le** : 2026-10-18 ✅
- [x] **Commentaires obsolètes** — parlaient d'`expo-av` / ExoPlayer / data URIs. **Fait le** : 2026-10-18 ✅ — réécrits pour expo-audio (SDK 57)
- [x] **`tssRow` en `space-between`** — passé en `flex-start` (le label "Lecture vocale" est à côté du bouton 🔊, plus collé à droite). **Fait le** : 2026-10-18 ✅
- [x] **`ScrollView` non bornée** — remplacée par `FlatList` (`keyExtractor` + `onContentSizeChange` → `scrollToEnd`) : mémoire bornée + auto-scroll conservé. **Fait le** : 2026-10-18 ✅
- [x] **`eas.json` mal configuré pour les dev builds** — `"developmentClient": true` ajouté aux profils `development` et `developmentClient` (un `channel` pour `eas update` reste à configurer si besoin). **Fait le** : 2026-10-18 ✅
- [x] **iOS : pas de mode audio** — `setAudioModeAsync({ playsInSilentMode: true })` appelé au démarrage (le défaut SDK 57 est déjà `true` — vérifié dans `Audio.types.d.ts` — l'appel explicite garantit le comportement, y compris ringer silencieux Android). **Fait le** : 2026-10-18 ✅
- [x] **IDs de messages `Date.now().toString()`** — remplacés par `` `${Date.now().toString(36)}-${++msgSeqRef.current}` `` (compteur par ref : pas de collision possible). **Fait le** : 2026-10-18 ✅
- [x] **Auto-scroll cassé : `scrollRef` jamais attaché** *(bug découvert pendant la revue)* — `scrollRef` déclaré + `scrollToEnd` appelé dans un effet, mais aucune prop `ref` sur le `ScrollView` → l'auto-scroll en bas de conversation ne fonctionnait jamais. Fix : `ref={scrollRef}` ajouté. **Fait le** : 2026-10-18 ✅

- [x] **`appVersionSource` invalide dans le schéma SDK 57** — `app.json` ; champ retiré (`versionCode` reste explicite à 1). **Fait le** : 2026-10-18 ✅
- [x] **Peer `expo-asset` manquante + doublons natives** — `expo-audio` tirait `expo-asset@58`/`expo-constants@58` (peer `*`) au lieu des versions SDK 57 → fixé via `npx expo install expo-asset` (57.0.20, deduped). **Fait le** : 2026-10-18 ✅

---

## 🔒 Sécurité / config

- [x] **Clé API en clair dans `AsyncStorage`** — clé API déplacée dans `expo-secure-store` (Keystore Android / Keychain iOS, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, hors backups) ; migration auto au `loadConfig` des configs legacy ; suppression du champ `apiKey` du JSON AsyncStorage. **Fait le** : 2026-10-18 ✅
- [x] **HTTP clair (`usesCleartextTraffic: true`)** — requis pour le LAN sans TLS, conservé pour le dev ; ajout d'un avertissement visible dans `ConfigScreen` quand l'URL n'est pas en HTTPS ("LAN/dev uniquement, hors LAN : HTTPS ou tunnel"). **Fait le** : 2026-10-18 ✅
- [x] **URL `localhost` par défaut non fonctionnelle sur device physique** — `DEFAULT_CONFIG.baseUrl` forcé vide (l'écran Config s'ouvre au premier lancement) + hint visible : émulateur `http://10.0.2.2:8000` / device IP LAN. **Fait le** : 2026-10-18 ✅

---

## ✅ Améliorations (idées, hors bugs)

- [x] **Build APK corrigé `dev`** — migration `expo-audio` SDK 57 (lecture TSS) + backend local-first; EAS Build distribution internal. **Fait le** : 2026-10-20 ✅ — build ID `b9ec6888-1483-4f8d-b109-9ef174f96cec`

- [x] **Streaming des réponses chat** (SSE) — XHR POST `/api/stream` (sans dépendance native), parsing tolérant repr Python + JSON unifié, repli REST `/api/chat` si flux vide ou interrompu (texte partiel conservé). **Fait le** : 2026-10-18 ✅
- [x] **Expo Router** — routes `src/app/` (`index` chat + `config` en modal), entrée `expo-router/entry`, alias `@/*`, config/voix relues au focus du chat, anciennes entrées `App.tsx`/`index.ts` supprimées. **Fait le** : 2026-10-18 ✅
- [x] **Historique des sessions** — `loadMessages`/`saveMessages`/`clearMessages` (AsyncStorage, cap 100, strip `playing`) + bouton 🗑️ avec confirmation. **Fait le** : 2026-10-18 ✅
- [x] **Selector de voix TTS** — `fetchVoices` branché sur `ConfigScreen` (chips horizontales), `voice` transmis à `synthesizeSpeech` (toggle pour revenir à la voix par défaut). **Fait le** : 2026-10-18 ✅
- [x] **i18n** — `expo-localization`, dicts FR/EN, `useT` via `useSyncExternalStore`, sélecteur de langue (config), toutes les chaînes UI traduites. **Fait le** : 2026-10-18 ✅
- [x] **Pull-to-refresh / reconnexion auto** — `RefreshControl` sur le FlatList des messages → re-test de la santé du serveur. **Fait le** : 2026-10-18 ✅
- [x] **Lint** — `eslint` + `eslint-config-expo` installés, `eslint.config.js` (flat config officielle) créé, script `"lint": "expo lint"` en place ; warning `import/first` corrigé dans `src/api.ts` (import remonté en tête). **Fait le** : 2026-10-18 ✅
- [x] **Lint** — `eslint` + `eslint-config-expo` installés, `eslint.config.js` (flat config officielle) créé, script `"lint": "expo lint"` en place ; warning `import/first` corrigé dans `src/api.ts` (import remonté en tête). **Fait le** : 2026-10-18 ✅

---

## 🎨 Phase 1 — Plan d'amélioration UI (2026-10-21)

### 1.1 États de chargement avancés

- [x] **Indicateur de frappe** — `src/components/TypingIndicator.tsx` : 3 points animés en boucle (`Animated`, pas de dépendance native), `accessibilityRole="progressbar"`. Les `Animated.Value` sont créés en `useMemo` (la règle `react-hooks/refs` du compilateur React interdit l'accès à un ref pendant le render). **Fait le** : 2026-10-21 ✅
- [x] **Bouton Stop** — le bouton Envoyer devient Stop pendant la génération ; `abortRef` (`AbortController`) annule le flux SSE ; `StreamAbortedError` levée par `src/sse.ts` pour distinguer l'annulation d'une vraie erreur ; le texte déjà reçu est conservé. **Fait le** : 2026-10-21 ✅
- [x] **Libellé d'état de génération** — chaîne `generationStopped` (FR/EN) affichée après une annulation. **Fait le** : 2026-10-21 ✅

### 1.5 Gestion du clavier

- [x] **Clavier qui recouvre la saisie** — `app.json` : `android.softwareKeyboardLayoutMode: "resize"` (la fenêtre est redimensionnée) ; iOS : `KeyboardAvoidingView` `behavior="padding"`. **Fait le** : 2026-10-21 ✅
- [x] **Envoi au clavier** — `returnKeyType="send"` + `onSubmitEditing` sur le champ de saisie. **Fait le** : 2026-10-21 ✅
- [x] **Fermeture au scroll** — `keyboardDismissMode="on-drag"` + `keyboardShouldPersistTaps="always"` (un seul tap suffit, plus de double-tap). **Fait le** : 2026-10-21 ✅
- [x] **Insets safe-area** — `useSafeAreaInsets()` sur le chat et la config : en Android edge-to-edge (SDK 35+), le header et la barre de saisie ne passent plus sous la barre d'état / de navigation. **Fait le** : 2026-10-21 ✅

### 4.1 Accessibilité & contrastes

- [x] **Palette centralisée** — `src/theme.ts` : couleurs, espacements, rayons et dégradé d'envoi en un seul endroit ; plus aucune couleur en dur dans les écrans. **Fait le** : 2026-10-21 ✅
- [x] **Audit WCAG automatisé** — `scripts/contrast-audit.mjs` (lit `src/theme.ts`, calcule les ratios WCAG) : **0 échec / 26 paires**. **Fait le** : 2026-10-21 ✅
- [x] **Placeholder lisible** — `#696E72` (ratio 4.6:1) au lieu d'un gris trop clair qui échouait sur 4.5:1. **Fait le** : 2026-10-21 ✅
- [x] **Cibles tactiles** — boutons d'action à 44 dp minimum, `accessibilityRole` / `accessibilityLabel` sur les contrôles iconiques. **Fait le** : 2026-10-21 ✅

### 5.2 Architecture de l'écran chat

- [x] **Écran monolithique découpé** — `src/app/index.tsx` (400+ lignes) scindé en `Header`, `MessageBubble`, `InputBar`, `SuggestionGrid`, `TypingIndicator` sous `src/components/` (hors `src/app/`, conformément à la convention Expo Router). **Fait le** : 2026-10-21 ✅
- [x] **Types partagés** — `src/types.ts` : `Msg`, `PersistedMsg`, clés et icônes des suggestions ; l'interface locale de `src/api.ts` a été supprimée (source de vérité unique). **Fait le** : 2026-10-21 ✅
- [x] **Thème appliqué aux deux écrans** — chat et configuration lisent la même palette. **Fait le** : 2026-10-21 ✅
- [x] **Crash `alert()`** — `alert()` n'existe pas en React Native : remplacé par `Alert.alert(...)` (l'écran de config plantait à la validation d'une URL invalide). **Fait le** : 2026-10-21 ✅
---

## Règles de vérification (avant de dire "c'est fini")

```bash
npx tsc --noEmit      # doit passer à 0 erreur
npx expo lint         # 0 erreur / 0 warning (✅ depuis le 2026-10-18)
npx expo-doctor       # doit passer 21/21 (✅ depuis le 2026-10-18)
```
