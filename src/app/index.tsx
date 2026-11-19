// ─── UI Pro — écran Chat (route /) ────────────────────
// Copilot local : chat avec le backend ui-pro + lecture vocale TTS
// Lecture audio : expo-audio (SDK 57) — le WAV 22050 Hz du backend est écrit
// en fichier temp (expo-file-system), lu via createAudioPlayer.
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
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {

  sendChat,
  checkHealth,
  fetchLlmInfo,
  synthesizeSpeech,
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

  // Refs audio (pas de state -> pas de re-render)
  const audioPlayerRef = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const tempFileRef = useRef<File | null>(null);
  const tssReqIdRef = useRef(0);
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
          fetchLlmInfo(c).then((info) => { if (alive) setLlm(info); });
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

  // Mode audio : audible même avec le switch silencieux (iOS) / ringer silencieux (Android)
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  // Test de santé du serveur
  const testHealth = useCallback(async () => {
    try {
      const h = await checkHealth(config);
      setHealthOk(h ? true : false);
    } catch {
      setHealthOk(false);
    }
    setLlm(await fetchLlmInfo(config));
  }, [config]);



  // Pull-to-refresh : re-teste la santé du serveur
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await testHealth();
    setRefreshing(false);
  }, [testHealth]);

  // Lecture TTS d'un message assistant (WAV écrit en fichier temp)
  const playTss = useCallback(async (msg: Msg) => {
    const reqId = ++tssReqIdRef.current;

    // Stop + cleanup du player / fichier précédent
    if (audioPlayerRef.current) {
      try { audioPlayerRef.current.remove(); } catch {}
      audioPlayerRef.current = null;
    }
    if (tempFileRef.current) {
      try { tempFileRef.current.delete(); } catch {}
      tempFileRef.current = null;
    }

    // Remet à false les spinners des autres messages (évite un spinner orphelin)
    setMessages((prev) => prev.map((m) => ({ ...m, playing: m.id === msg.id })));

    try {
      const buf = await synthesizeSpeech(config, msg.content, config.voice);
      if (reqId !== tssReqIdRef.current) return; // requête périmée (nouveau tap)
      if (!buf || buf.byteLength < 8) throw new Error('WAV vide');

      // Vérification du magic RIFF/WAV (une réponse JSON en 200 ne doit pas être écrite en .wav)
      const wavBytes = new Uint8Array(buf);
      if (wavBytes.byteLength < 12 || wavBytes[0] !== 0x52 || wavBytes[1] !== 0x49 || wavBytes[2] !== 0x46 || wavBytes[3] !== 0x46) {
        throw new Error('Réponse TTS non-WAV');
      }

      // Écrire le WAV en fichier temp (write = synchrone en SDK 57)
      const file = new File(Paths.cache, `mario_tss_${Date.now()}.wav`);
      file.write(wavBytes);
      tempFileRef.current = file;

      // Créer le player et lancer la lecture (expo-audio : createAudioPlayer + playbackStatusUpdate)
      const player = createAudioPlayer({ uri: file.uri });
      audioPlayerRef.current = player;

      const sub = player.addListener('playbackStatusUpdate', (status) => {
        if (!status.didJustFinish) return;
        sub.remove();
        try { player.remove(); } catch {}
        if (audioPlayerRef.current === player) audioPlayerRef.current = null;
        // Cleanup du fichier temp après la fin
        if (tempFileRef.current && tempFileRef.current.uri === file.uri) {
          try { file.delete(); } catch {}
          tempFileRef.current = null;
        }
        if (reqId === tssReqIdRef.current) {
          setMessages((prev) => prev.map((m) => m.id === msg.id ? { ...m, playing: false } : m));
        }
      });

      player.play();
    } catch (e: any) {
      if (reqId === tssReqIdRef.current) {
        setMessages((prev) => prev.map((m) => m.id === msg.id ? { ...m, playing: false } : m));
        Alert.alert(t.ttsErrorTitle, fmt(t.ttsErrorBody, { msg: e?.message || t.genericError }));
      }
      console.warn('TTS error', e?.message);
    }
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

    try {
      await streamChat(
        config,
        trimmed,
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
        // Aucun token reçu : repli sur /api/chat (non-streamé)
        try {
          const res: ChatResponse = await sendChat(config, trimmed);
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

  // Cleanup audio à la fermeture
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (audioPlayerRef.current) {
        try { audioPlayerRef.current.remove(); } catch {}
        audioPlayerRef.current = null;
      }
      if (tempFileRef.current) {
        try { tempFileRef.current.delete(); } catch {}
        tempFileRef.current = null;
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
