// ─── UI Pro — écran Chat (route /) ────────────────────
// Copilot local : chat DIRECT avec le serveur IA de la maison (Strata ou Basalt)
// (API compatible OpenAI, Bearer token).
// Lecture vocale : expo-speech — synthèse TTS locale de l'appareil
// (aucune requête serveur pour la voix).
// UI inspirée de Gemini (Material 3 dark) : fond noir pur, surfaces #1E1E1E,
// seul accent bleu, bulle utilisateur en pilule à droite, assistant sans bulle.

import {
  Alert,
  AppState,
  StyleSheet,
  Text,
  View,
  FlatList,
  RefreshControl,
  Platform,
  Keyboard,
  Share,
} from 'react-native';
import { useEffect, useState, useRef, useCallback } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { useShareIntent } from 'expo-share-intent';
import type { ShareIntent } from 'expo-share-intent';
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
// ⚠ `expo-file-system` (index) expose les fonctions legacy en "throw in runtime"
// (SDK 57) — le sous-export `/legacy` fournit les vraies implémentations.
import * as FileSystem from 'expo-file-system/legacy';

import {
  sendChat,
  checkHealth,
  fetchLlmInfo,
  loadConfig,
  loadMessages,
  saveMessages,
  clearMessages,
  archiveSession,
  loadSession,
  takeRestoreRequest,
  type ChatConfig,
  type ChatResponse,
  type LlmInfo,
} from '@/api';
import { streamChat } from '@/sse';
import type { StreamStats } from '@/sse';
import { useT, fmt, getLang, todayDate } from '@/i18n';
import { colors, spacing } from '@/theme';
import type { Msg, ContentPart, ImageAttachment } from '@/types';

import Header from '@/components/Header';
import MessageBubble from '@/components/MessageBubble';
import InputBar from '@/components/InputBar';
import SuggestionGrid from '@/components/SuggestionGrid';
import { TopMenu } from '@/components/TopMenu';
import { useTopMenu } from '@/lib/menu';
import { healthNote, healthOkOf } from '@/lib/health';

const DEFAULT_CONFIG: ChatConfig = { baseUrl: '', apiKey: '' }; // URL forcée vide : config obligatoire (route /config)

// Options du hook de partage — identité stable (pas de re-subscription à chaque render).
const SHARE_INTENT_OPTIONS = { resetOnBackground: false };

// ─── Écran Chat ───────────────────────────────────────
export default function ChatScreen() {
  const router = useRouter();
  const [config, setConfig] = useState<ChatConfig>(DEFAULT_CONFIG);
  const [booted, setBooted] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [healthOk, setHealthOk] = useState<boolean | null>(null);
  const [llm, setLlm] = useState<LlmInfo | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<ImageAttachment | null>(null);
  const t = useT();
  // En Android edge-to-edge (SDK 35+), le contenu passe sous la barre d'état :
  // on décale le header et la barre de saisie via les insets safe-area.
  const insets = useSafeAreaInsets();

  // Partage entrant : « Partager vers… » depuis n'importe quelle app Android.
  // resetOnBackground: false → le contenu partagé reste exploitable jusqu'à l'envoi.
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent(SHARE_INTENT_OPTIONS);

  // Refs (pas de state -> pas de re-render)
  const tssReqIdRef = useRef(0); // garde anti-callback obsolète du TTS
  const modelRef = useRef(''); // modèle actif résolu (serveur)
  const scrollRef = useRef<FlatList<Msg>>(null);
  const msgSeqRef = useRef(0);
  const messagesRef = useRef<Msg[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  // Scroll vers le bas quand un nouveau message arrive
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages.length]);

  // ─── Évitement clavier (Android edge-to-edge) ─────────
  // En edge-to-edge, `adjustResize` ne redimensionne plus la fenêtre : le clavier
  // recouvre le bas de l'écran. On mesure sa hauteur et on décale la barre de
  // saisie de cette valeur. iOS garde le KeyboardAvoidingView d'InputBar.
  const [kbHeight, setKbHeight] = useState(0);
  useEffect(() => {
    const onShow = Keyboard.addListener('keyboardDidShow', (e) => {
      setKbHeight(e.endCoordinates.height);
      // La liste a rétréci : garder le dernier message visible
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    });
    const onHide = Keyboard.addListener('keyboardDidHide', () => setKbHeight(0));
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  // (Re)charge la config à chaque focus : au premier lancement ouvre /config,
  // et après enregistrement depuis la modale les changements sont repris.
  // La santé du serveur est testée dans le callback async (pas dans le corps de l'effet).
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      loadConfig().then((c) => {
        if (!alive) return;
        setConfig(c);
        setBooted(true);
        if (!c.baseUrl) {
          // Pas d'adresse = pas de test possible : le dire plutôt que « hors ligne ».
          setHealthOk(false);
          setNetworkError(healthNote(null, t, false));
          router.push('/config');
        } else {
          checkHealth(c)
            .then((h) => {
              if (!alive) return;
              setHealthOk(healthOkOf(h));
              setNetworkError(healthNote(h, t));
            })
            .catch(() => {
              if (alive) { setHealthOk(false); setNetworkError(healthNote(null, t)); }
            });
          fetchLlmInfo(c).then((info) => {
            if (!alive) return;
            setLlm(info);
            modelRef.current = info?.model ?? '';
          });
        }
      });
      // Restauration demandée depuis l'écran Historique (demande posée en storage)
      takeRestoreRequest().then((id) => {
        if (!alive || !id) return;
        loadSession(id).then((msgs) => {
          if (!alive || msgs.length === 0) return;
          setMessages(msgs.map((m) => ({ ...m, playing: false })));
        });
      });
      return () => {
        alive = false;
      };
    }, [router, t])
  );

  // Charge l'historique persisté à l'ouverture
  useEffect(() => {
    loadMessages().then((msgs) => {
      if (msgs.length > 0) {
        setMessages(msgs.map((m) => ({ ...m, playing: false })));
      }
    });
  }, []);

  // Maintient une ref à jour des messages (évite la stale closure dans sendWith)
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Test de santé du serveur
  const testHealth = useCallback(async () => {
    try {
      const h = await checkHealth(config);
      setHealthOk(healthOkOf(h));
      setNetworkError(healthNote(h, t));
    } catch (e: any) {
      setHealthOk(false);
      setNetworkError(e?.message || t.genericError);
    }
    const info = await fetchLlmInfo(config);
    setLlm(info);
    modelRef.current = info?.model ?? '';
  }, [config, t]);

  // Retente la connexion (bouton 🔄 du header quand hors ligne)
  const handleRetry = useCallback(() => {
    setNetworkError(null);
    void testHealth();
  }, [testHealth]);

  // ─── Menu déroulant (header ☰) : préférences / historique / nouveau chat ──
  // Nouvelle conversation : archive d'abord la conversation en cours, puis vide.
  const startNewChat = useCallback(async () => {
    await archiveSession(messagesRef.current);
    await clearMessages();
    setMessages([]);
  }, []);

  const confirmNewChat = useCallback(() => {
    if (messagesRef.current.length === 0) {
      void startNewChat();
      return;
    }
    Alert.alert(t.menuNewChat, t.newChatMessage, [
      { text: t.cancel, style: 'cancel' },
      { text: t.clear, style: 'destructive', onPress: () => void startNewChat() },
    ]);
  }, [startNewChat, t]);

  // Menu déroulant : accueil, préférences, historique, nouvelle conversation
  // « Accueil » sur l'accueil = remonter au dernier message (retour visible).
  // Partager une réponse : feuille de partage de l'appareil (apps cibles au choix)
  const shareAnswer = useCallback(
    async (msg: Msg) => {
      const text = (msg.content ?? '').trim();
      if (!text) return;
      // RN expose Share.share(content, options) → Promise<ShareAction>.
      // Sur Android la promesse se résout toujours avec `sharedAction`.
      try {
        const action = await Share.share({ message: text }, { dialogTitle: t.shareReplyTitle });
        if (action?.action === 'dismissedAction') return; // l'utilisateur a annulé
      } catch (e: any) {
        Alert.alert(t.shareReplyTitle, String(e?.message || t.shareUnavailable));
      }
    },
    [t]
  );

  const menu = useTopMenu({ onNewChat: confirmNewChat });

  // Mode vocal : démarre/arrête la dictée vers le champ de saisie
  const startVoiceInput = useCallback(async () => {
    // Déjà en écoute → on arrête
    if (voiceListening) {
      setVoiceListening(false);
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        /* déjà arrêté */
      }
      return;
    }
    try {
      const available = ExpoSpeechRecognitionModule.isRecognitionAvailable();
      if (!available) {
        Alert.alert(t.voiceUnavailableTitle, t.voiceUnavailableBody);
        return;
      }
      const { status } = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(t.voicePermissionTitle, t.voicePermissionBody);
        return;
      }
      setVoiceListening(true);
      // Écoute les résultats de reconnaissance (événement natif)
      const mod = ExpoSpeechRecognitionModule as any;
      const resultSub = mod.addListener('result', (e: any) => {
        const transcript = e.results?.[0]?.transcript || '';
        if (!transcript) return;
        setInput((prev) => (prev ? prev + ' ' + transcript : transcript));
      });
      mod.start({
        lang: config.ttsLanguage || 'fr-FR',
        continuous: true,
        interimResults: false,
      });
      // On ne garde pas la subscription : stop() met fin à l'écoute
      void resultSub;
    } catch (e: any) {
      setVoiceListening(false);
      Alert.alert(t.voiceErrorTitle, String(e?.message || t.genericError));
    }
  }, [voiceListening, config, t]);

  // Nettoyage à la fermeture : coupe la reconnaissance vocale
  useEffect(() => {
    return () => {
      if (voiceListening) {
        setVoiceListening(false);
        try {
          ExpoSpeechRecognitionModule.stop();
        } catch {
          /* déjà arrêté */
        }
      }
    };
  }, [voiceListening]);

  // Ouvre le sélecteur galerie, lit l'image en base64 et la stocke pour l'envoi
  const pickImage = useCallback(async () => {
    try {
      const permission = await ImagePicker.getMediaLibraryPermissionsAsync();
      if (permission.status !== 'granted') {
        const asked = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (asked.status !== 'granted') {
          Alert.alert(t.genericError, 'Accès à la galerie refusé.');
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const uri = asset.uri;
      const mimeType = asset.mimeType || 'image/jpeg';
      // Lecture base64 pour l'envoi au serveur (data: URL dans le payload multimodal)
      let base64 = '';
      try {
        base64 = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
      } catch {
        /* lecture échouée : on prévient l'utilisateur plutôt que d'envoyer du vide */
      }
      if (!base64) {
        Alert.alert(t.imageReadErrorTitle, t.imageReadErrorBody);
        return;
      }
      setSelectedImage({
        uri,
        base64,
        mimeType,
        name: asset.fileName || undefined,
        width: asset.width,
        height: asset.height,
      });
    } catch (e: any) {
      Alert.alert(t.voiceErrorTitle, String(e?.message || t.genericError));
    }
  }, [t]);

  const removeSelectedImage = useCallback(() => {
    setSelectedImage(null);
  }, []);

  // ─── Partage entrant ────────────────────────────────
  const consumedShareRef = useRef('');

  // Applique un contenu partagé : texte/URL → saisie, image → pièce jointe base64.
  const applySharedContent = useCallback(
    async (intent: ShareIntent) => {
      const key = JSON.stringify({
        text: intent.text ?? null,
        url: intent.webUrl ?? null,
        files: intent.files?.map((f) => f.path) ?? null,
      });
      if (consumedShareRef.current === key) return; // déjà consommé (StrictMode / batching)
      consumedShareRef.current = key;

      const file = intent.files?.[0];
      const isImage = !!file && (file.mimeType || '').startsWith('image/');
      const text = (intent.text || intent.webUrl || '').trim();
      if (file && !isImage) {
        Alert.alert(t.shareTitle, t.shareUnsupported);
        return;
      }
      if (file) {
        // Lecture base64 (même chemin que pickImage) pour l'envoi au serveur
        let base64 = '';
        try {
          base64 = await FileSystem.readAsStringAsync(file.path, {
            encoding: FileSystem.EncodingType.Base64,
          });
        } catch {
          /* lecture échouée : on prévient plutôt que d'envoyer du vide */
        }
        if (!base64) {
          Alert.alert(t.imageReadErrorTitle, t.imageReadErrorBody);
          return;
        }
        setSelectedImage({
          uri: file.path,
          base64,
          mimeType: file.mimeType || 'image/jpeg',
          name: file.fileName || undefined,
          width: file.width ?? undefined,
          height: file.height ?? undefined,
        });
      }
      if (text) {
        setInput((prev) => (prev ? `${prev}\n${text}` : text));
      }
    },
    [t],
  );

  useEffect(() => {
    if (!hasShareIntent) return;
    // On applique d'abord, puis on vide le module natif : la copie JS est gardée.
    // Consommation d'un événement natif (« Partager vers… ») : la mise à jour
    // d'état EST la synchronisation attendue, pas une cascade de rendu.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void applySharedContent(shareIntent);
    resetShareIntent();
  }, [hasShareIntent, shareIntent, applySharedContent, resetShareIntent]);


  // Pull-to-refresh : re-teste la santé du serveur
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await testHealth();
    setRefreshing(false);
  }, [testHealth]);

  // Lecture TTS d'un message assistant — synthèse LOCALE de l'appareil
  // (expo-speech) : aucune requête serveur, voix selon ttsLanguage.
  const playTss = useCallback((msg: Msg) => {
    const reqId = ++tssReqIdRef.current;
    Speech.stop();
    setMessages((prev) => prev.map((m) => ({ ...m, playing: m.id === msg.id })));
    const stopSpinner = () => {
      if (reqId === tssReqIdRef.current) {
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, playing: false } : m)));
      }
    };
    Speech.speak(msg.content, {
      language: config.ttsLanguage || 'fr-FR',
      rate: 1.0,
      pitch: 1.0,
      onDone: stopSpinner,
      onStopped: stopSpinner,
      onError: (err) => {
        stopSpinner();
        Alert.alert(t.ttsErrorTitle, fmt(t.ttsErrorBody, { msg: err?.message || t.genericError }));
      },
    });
  }, [config, t]);

  // Envoi d'un message de chat — streaming SSE (repli REST si flux vide)
  const sendWith = useCallback(async (raw: string) => {
    const trimmed = raw.trim();
    // Un envoi image seule (sans texte) est autorisé
    if ((!trimmed && !selectedImage) || loading) return;
    setInput('');
    setNetworkError(null); // envoi lancé = serveur joignable

    const userId = `${Date.now().toString(36)}-${++msgSeqRef.current}`;
    const botId = `${Date.now().toString(36)}-${++msgSeqRef.current}`;
    // Contenu utilisateur : texte seul, image seule, ou texte + image
    // (format OpenAI multimodal — validé côté serveur)
    const parts: ContentPart[] = [];
    if (trimmed) parts.push({ type: 'text', text: trimmed });
    if (selectedImage) {
      parts.push({
        type: 'image_url',
        image_url: {
          url: `data:${selectedImage.mimeType};base64,${selectedImage.base64}`,
        },
      });
    }
    const userContent: string | ContentPart[] = parts.length > 0 ? parts : trimmed;
    setMessages((prev) => [
      ...prev,
      { id: userId, role: 'user', content: trimmed, image: selectedImage ?? undefined },
      { id: botId, role: 'assistant', content: '' },
    ]);
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let acc = ''; // accumulateur streaming (onChunk reçoit des fragments)
    let stats: StreamStats | null = null; // mesures de la réponse (tok/s)
    const patch = (content: string) =>
      setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, content } : m)));

    // Historique envoyé au serveur : messages persistés non vides + message courant
    const history = messagesRef.current
      .filter((m) => m.content.trim().length > 0)
      .slice(-24)
      .map((m) => ({ role: m.role, content: m.content }));
    // Contexte « informé du réel » : date actuelle en tête de chaque requête.
    // Pas de message `system` côté serveur → un message utilisateur épuré, envoyé
    // avec la requête mais jamais ajouté à l'historique affiché (messagesRef).
    const contextMsg = {
      role: 'user' as const,
      content: fmt(t.systemDate, { date: todayDate(getLang()) }),
    };
    const payload = [contextMsg, ...history, { role: 'user' as const, content: userContent }];

    try {
      stats = await streamChat(
        config,
        modelRef.current,
        payload,
        (chunk) => {
          acc += chunk;
          patch(acc);
        },
        { signal: controller.signal }
      );
      if (!acc) {
        console.warn('Stream SSE vide — repli REST');
        throw new Error('empty');
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        // Interruption volontaire : on conserve le texte partiel, aucune erreur affichée
        if (acc) patch(acc);
      } else if (acc) {
        // Flux interrompu en cours de route : on garde le texte partiel
        patch(`${acc}\n\n❌ ${e?.message || t.genericError}`);
      } else {
        // Aucun token reçu : repli sur /v1/chat/completions (non-streamé)
        try {
          const res: ChatResponse = await sendChat(config, modelRef.current, payload);
          const result = res.result || res.error || t.emptyResponse;
          patch(result);
        } catch (e2: any) {
          patch(`❌ ${e2?.message || t.genericError}`);
        }
      }
    } finally {
      abortRef.current = null;
      const finalStats = stats ?? undefined; // const : le narrowing survit au callback
      if (finalStats) {
        // Vitesse mesurée affichée sous la bulle (tok/s, tokens, durée)
        setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, stats: finalStats } : m)));
      }
      // Persiste l'historique une seule fois à la fin de la génération
      // (au lieu d'à chaque token du streaming SSE).
      saveMessages(messagesRef.current);
      setSelectedImage(null); // l'image a été envoyée : on retire la prévisualisation
      setLoading(false);
    }
  }, [loading, config, t, selectedImage]);

  // Envoi depuis le bouton / la touche retour (lit l'état input)
  const send = useCallback(() => {
    void sendWith(input);
  }, [sendWith, input]);

  // Arrêt de la génération en cours
  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  // Régénère la dernière réponse : on repart du dernier message utilisateur,
  // en remplaçant la réponse assistant courante (nouvelle bulle, nouveau botId).
  const regenerate = useCallback(async () => {
    if (loading) return;
    const msgs = messagesRef.current;
    // retrouve le dernier message utilisateur non vide
    let lastUserIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'user' && msgs[i].content.trim().length > 0) {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx < 0) return; // rien à régénérer
    const userMsg = msgs[lastUserIdx];
    const base = msgs.slice(0, lastUserIdx + 1); // jusqu'au dernier utilisateur inclus
    const botId = `${Date.now().toString(36)}-${++msgSeqRef.current}`;

    // remplace la réponse courante par une bulle vide
    setMessages([...base, { id: botId, role: 'assistant', content: '' }]);
    setLoading(true);
    setNetworkError(null);

    const controller = new AbortController();
    abortRef.current = controller;

    let acc = ''; // accumulateur streaming
    let stats: StreamStats | null = null;
    const patch = (content: string) =>
      setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, content } : m)));

    // Historique : base (jusqu'au dernier utilisateur) + contexte date
    const history = base
      .filter((m) => m.content.trim().length > 0)
      .slice(-24)
      .map((m) => ({ role: m.role, content: m.content }));
    const contextMsg = {
      role: 'user' as const,
      content: fmt(t.systemDate, { date: todayDate(getLang()) }),
    };
    // reconstruit le contenu utilisateur (texte seul, ou texte + image)
    const userContent: string | ContentPart[] = userMsg.image
      ? [
          { type: 'text', text: userMsg.content },
          {
            type: 'image_url',
            image_url: {
              url: `data:${userMsg.image.mimeType};base64,${userMsg.image.base64}`,
            },
          },
        ]
      : userMsg.content;
    const payload = [contextMsg, ...history, { role: 'user' as const, content: userContent }];

    try {
      stats = await streamChat(
        config,
        modelRef.current,
        payload,
        (chunk) => {
          acc += chunk;
          patch(acc);
        },
        { signal: controller.signal }
      );
      if (!acc) throw new Error('empty');
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        if (acc) patch(acc);
      } else if (acc) {
        patch(`${acc}\n\n❌ ${e?.message || t.genericError}`);
      } else {
        try {
          const res: ChatResponse = await sendChat(config, modelRef.current, payload);
          patch(res.result || res.error || t.emptyResponse);
        } catch (e2: any) {
          patch(`❌ ${e2?.message || t.genericError}`);
        }
      }
    } finally {
      abortRef.current = null;
      const finalStats = stats ?? undefined;
      if (finalStats) {
        setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, stats: finalStats } : m)));
      }
      saveMessages(messagesRef.current);
      setLoading(false);
    }
  }, [loading, config, t]);

  // Cleanup à la fermeture : coupe la génération et la lecture vocale
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      try {
        Speech.stop();
      } catch {
        /* déjà arrêté */
      }
    };
  }, []);

  // Re-test de la santé au retour au premier plan (la pastille ne doit pas mentir)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && config.baseUrl) {
        testHealth();
      } else if (state !== 'active') {
        // Arrière-plan : archive la conversation (upsert par id → pas de doublon)
        void archiveSession(messagesRef.current);
      }
    });
    return () => sub.remove();
  }, [config, testHealth]);

  if (!booted) {
    return null; // première charge : config en cours de lecture
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Header
        llm={llm}
        healthOk={healthOk}
        hasMessages={messages.length > 0}
        onClear={() => {
          clearMessages();
          setMessages([]);
        }}
        onOpenConfig={() => router.push('/config')}
        onRetry={healthOk === false ? handleRetry : undefined}
        menuOpen={menu.menuOpen}
        onToggleMenu={menu.toggleMenu}
      />

      {/* Bannière d'erreur réseau / serveur injoignable */}
      {networkError && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{networkError}</Text>
        </View>
      )}

      {/* Messages */}
      <FlatList
        ref={scrollRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.messages}
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.accent]}
            tintColor={colors.accent}
          />
        }
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <LinearGradient
              colors={[colors.accent, colors.accentEnd, colors.danger]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.greetingAccent}
            />
            <Text style={styles.greeting} accessibilityRole="header">
              {t.greeting}
            </Text>
            <Text style={styles.greetingSub}>{t.greetingSub}</Text>
            <Text style={styles.greetingDate}>{fmt(t.greetingDate, { date: todayDate(getLang()) })}</Text>

            {/* Une photo en pièce jointe → suggestions lisibles depuis l'image */}
            <Text style={styles.suggestionsTitle}>
              {selectedImage ? t.imageSuggestionsTitle : t.suggestionsTitle}
            </Text>
            <SuggestionGrid
              loading={loading}
              imageMode={!!selectedImage}
              onSelect={(label) => void sendWith(label)}
            />
          </View>
        }
        renderItem={({ item, index }) => {
          const isLast = index === messages.length - 1;
          const typing =
            loading && isLast && item.role === 'assistant' && !item.content;
          // bouton ↻ : dernière bulle assistant, hors génération en cours
          const canRegenerate = isLast && item.role === 'assistant' && !loading;
          return (
            <MessageBubble
              msg={item}
              onPlayTts={playTss}
              onShare={shareAnswer}
              onRegenerate={canRegenerate ? regenerate : undefined}
              ttsEnabled={!!healthOk}
              typing={typing}
            />
          );
        }}
      />

      {/* Input */}
      <InputBar
        value={input}
        onChangeText={setInput}
        onSend={send}
        onStop={stopGeneration}
        busy={loading}
        disabled={!config.baseUrl}
        bottomInset={insets.bottom + (Platform.OS === 'android' ? kbHeight : 0)}
        listening={voiceListening}
        onVoicePress={startVoiceInput}
        selectedImage={selectedImage}
        onImagePress={pickImage}
        onRemoveImage={removeSelectedImage}
      />

      {/* Menu déroulant sous le header : accueil / préférences / historique / nouveau chat */}
      <TopMenu
        visible={menu.menuOpen}
        entries={menu.entries}
        onClose={menu.closeMenu}
        topInset={insets.top}
      />
    </View>
  );
}

// ─── Styles (Material 3 / Gemini) ────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  messages: { padding: spacing.lg, gap: 14, flexGrow: 1 },

  emptyState: { alignItems: 'center', paddingTop: 56 },
  greetingAccent: { width: 56, height: 5, borderRadius: 3, marginBottom: 22 },
  greeting: {
    fontSize: 30,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  suggestionsTitle: {
    alignSelf: 'stretch',
    marginTop: 30,
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  greetingSub: {
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xxl,
    lineHeight: 22,
  },
  greetingDate: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  errorBanner: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface, // bannière en surface, texte rouge clair
    borderLeftWidth: 4,
    borderLeftColor: colors.danger,
    alignSelf: 'stretch',
  },
  errorBannerText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '500',
  },
});