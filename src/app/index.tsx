// ─── UI Pro — écran Chat (route /) ────────────────────
// Copilot local : chat DIRECT avec le serveur Strata de la maison
// (API compatible OpenAI, Bearer token).
// Lecture vocale : expo-speech — synthèse TTS locale de l'appareil
// (aucune requête serveur pour la voix).
// UI inspirée de Gemini (Material 3) : fond blanc, surfaces #F0F4F9,
// accent bleu Google, état vide avec suggestions, bulles user arrondies.

import {
  Alert,
  AppState,
  StyleSheet,
  Text,
  View,
  FlatList,
  RefreshControl,
  Platform,
} from 'react-native';
import { useEffect, useState, useRef, useCallback } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  sendChat,
  checkHealth,
  fetchLlmInfo,
  loadConfig,
  loadMessages,
  saveMessages,
  clearMessages,
  type ChatConfig,
  type ChatResponse,
  type LlmInfo,
} from '@/api';
import { streamChat } from '@/sse';
import { useT, fmt } from '@/i18n';
import { colors, spacing } from '@/theme';
import type { Msg } from '@/types';

import Header from '@/components/Header';
import MessageBubble from '@/components/MessageBubble';
import InputBar from '@/components/InputBar';
import SuggestionGrid from '@/components/SuggestionGrid';

const DEFAULT_CONFIG: ChatConfig = { baseUrl: '', apiKey: '' }; // URL forcée vide : config obligatoire (route /config)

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
  const t = useT();
  // En Android edge-to-edge (SDK 35+), le contenu passe sous la barre d'état :
  // on décale le header et la barre de saisie via les insets safe-area.
  const insets = useSafeAreaInsets();

  // Refs (pas de state -> pas de re-render)
  const tssReqIdRef = useRef(0); // garde anti-callback obsolète du TTS
  const modelRef = useRef(''); // modèle actif résolu (Strata)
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
          router.push('/config');
        } else {
          checkHealth(c)
            .then((h) => { if (alive) setHealthOk(!!h); })
            .catch(() => { if (alive) setHealthOk(false); });
          fetchLlmInfo(c).then((info) => {
            if (!alive) return;
            setLlm(info);
            modelRef.current = info?.model ?? '';
          });
        }
      });
      return () => {
        alive = false;
      };
    }, [router])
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

  // Test de santé du serveur Strata
  const testHealth = useCallback(async () => {
    try {
      const h = await checkHealth(config);
      setHealthOk(h ? true : false);
    } catch {
      setHealthOk(false);
    }
    const info = await fetchLlmInfo(config);
    setLlm(info);
    modelRef.current = info?.model ?? '';
  }, [config]);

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
    if (!trimmed || loading) return;
    setInput('');

    const userId = `${Date.now().toString(36)}-${++msgSeqRef.current}`;
    const botId = `${Date.now().toString(36)}-${++msgSeqRef.current}`;
    setMessages((prev) => [
      ...prev,
      { id: userId, role: 'user', content: trimmed },
      { id: botId, role: 'assistant', content: '' },
    ]);
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let acc = ''; // accumulateur streaming (onChunk reçoit des fragments)
    const patch = (content: string) =>
      setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, content } : m)));

    // Historique envoyé au serveur : messages persistés non vides + message courant
    const history = messagesRef.current
      .filter((m) => m.content.trim().length > 0)
      .slice(-24)
      .map((m) => ({ role: m.role, content: m.content }));
    const payload = [...history, { role: 'user' as const, content: trimmed }];

    try {
      await streamChat(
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
      // Persiste l'historique une seule fois à la fin de la génération
      // (au lieu d'à chaque token du streaming SSE).
      saveMessages(messagesRef.current);
      setLoading(false);
    }
  }, [loading, config, t]);

  // Envoi depuis le bouton / la touche retour (lit l'état input)
  const send = useCallback(() => {
    void sendWith(input);
  }, [sendWith, input]);

  // Arrêt de la génération en cours
  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
  }, []);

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
      />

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
              colors={[colors.accent, colors.accentEnd, '#D96570']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.greetingAccent}
            />
            <Text style={styles.greeting} accessibilityRole="header">
              {t.greeting}
            </Text>
            <Text style={styles.greetingSub}>{t.greetingSub}</Text>

            <SuggestionGrid
              loading={loading}
              onSelect={(label) => void sendWith(label)}
            />
          </View>
        }
        renderItem={({ item, index }) => {
          const isLast = index === messages.length - 1;
          const typing =
            loading && isLast && item.role === 'assistant' && !item.content;
          return (
            <MessageBubble
              msg={item}
              onPlayTts={playTss}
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
        bottomInset={insets.bottom}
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
  greetingSub: {
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xxl,
    lineHeight: 22,
  },
});