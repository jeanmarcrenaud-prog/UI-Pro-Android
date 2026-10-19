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
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import { useEffect, useState, useRef, useCallback } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { LinearGradient } from 'expo-linear-gradient';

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

// ─── Message de conversation ──────────────────────────
interface Msg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  playing?: boolean;
}

const DEFAULT_CONFIG: ChatConfig = { baseUrl: '', apiKey: '' }; // URL forcée vide : config obligatoire (route /config)

// Suggestions de l'état vide (style Gemini) — libellés i18n + emojis
const SUGGESTION_KEYS = ['sug1', 'sug2', 'sug3', 'sug4'] as const;
const SUGGESTION_ICONS = ['💻', '🐛', '✍️', '💡'];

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

  // Refs audio (pas de state -> pas de re-render)
  const audioPlayerRef = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const tempFileRef = useRef<File | null>(null);
  const tssReqIdRef = useRef(0);
  const scrollRef = useRef<FlatList<Msg>>(null);
  const msgSeqRef = useRef(0);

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

  // Persiste l'historique à chaque changement
  useEffect(() => {
    if (messages.length > 0) saveMessages(messages);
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

    let acc = ''; // accumulateur streaming (onChunk reçoit des fragments)
    const patch = (content: string) =>
      setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, content } : m)));

    try {
      await streamChat(config, trimmed, (chunk) => {
        acc += chunk;
        patch(acc);
      });
      if (!acc) {
        console.warn('Stream SSE vide — repli REST');
        throw new Error('empty');
      }
    } catch (e: any) {
      if (acc) {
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
      setLoading(false);
    }
  }, [loading, config, t]);

  // Envoi depuis le bouton / la touche retour (lit l'état input)
  const send = useCallback(() => {
    void sendWith(input);
  }, [sendWith, input]);

  // Cleanup audio à la fermeture
  useEffect(() => {
    return () => {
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
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>✨ UI Pro</Text>
          {llm && (
            <Text style={styles.headerModel} numberOfLines={1}>
              {llm.provider ? `${llm.model} • ${llm.provider}` : llm.model}
            </Text>
          )}
        </View>
        <View style={styles.headerRight}>
          {healthOk !== null && (
            <View style={styles.statusPill}>
              <View style={[styles.statusDot, healthOk ? styles.dotOk : styles.dotBad]} />
              <Text style={styles.statusText}>{healthOk ? t.connected : t.offline}</Text>
            </View>
          )}

          {messages.length > 0 && (
            <TouchableOpacity
              onPress={() =>
                Alert.alert(t.clearTitle, t.clearMessage, [
                  { text: t.cancel, style: 'cancel' },
                  {
                    text: t.clear,
                    style: 'destructive',
                    onPress: () => {
                      clearMessages();
                      setMessages([]);
                    },
                  },
                ])
              }
              style={styles.iconBtn}
              accessibilityLabel={t.clearTitle}
            >
              <Text style={styles.iconBtnText}>🗑️</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={() => router.push('/config')}
            style={styles.iconBtn}
            accessibilityLabel={t.configTitle}
          >
            <Text style={styles.iconBtnText}>⚙️</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Messages */}
      <FlatList
        ref={scrollRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.messages}
        keyboardShouldPersistTaps="always"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#4285F4']} tintColor="#4285F4" />}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <LinearGradient
              colors={['#4285F4', '#9B72CB', '#D96570']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.greetingAccent}
            />
            <Text style={styles.greeting}>{t.greeting}</Text>
            <Text style={styles.greetingSub}>{t.greetingSub}</Text>

            <View style={styles.sugGrid}>
              {[0, 2].map((rowIdx) => (
                <View key={rowIdx} style={styles.sugRow}>
                  {[rowIdx, rowIdx + 1].map((i) => (
                    <TouchableOpacity
                      key={SUGGESTION_KEYS[i]}
                      style={styles.sugCard}
                      onPress={() => sendWith(t[SUGGESTION_KEYS[i]])}
                      disabled={loading}
                      accessibilityRole="button"
                    >
                      <Text style={styles.sugIcon}>{SUGGESTION_ICONS[i]}</Text>
                      <Text style={styles.sugLabel} numberOfLines={2}>
                        {t[SUGGESTION_KEYS[i]]}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ))}
            </View>
          </View>
        }
        ListFooterComponent={loading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="large" color="#4285F4" />
          </View>
        ) : null}
        renderItem={({ item: m }) =>
          m.role === 'user' ? (
            <View style={styles.bubbleUser}>
              <Text style={styles.userText}>{m.content}</Text>
            </View>
          ) : (
            <View style={styles.assistantBlock}>
              <Text style={styles.botText}>{m.content}</Text>

              {m.content.length > 0 && (
                <TouchableOpacity
                  onPress={() => playTss(m)}
                  disabled={!healthOk}
                  style={[
                    styles.tssBtn,
                    m.playing && styles.tssBtnActive,
                    !healthOk && styles.tssBtnDisabled,
                  ]}
                  accessibilityLabel={t.speakAloud}
                >
                  {m.playing ? (
                    <ActivityIndicator size="small" color="#4285F4" />
                  ) : (
                    <Text style={styles.tssIcon}>🔊</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          )
        }
      />

      {/* Input */}
      <View style={styles.inputBar}>
        <View style={styles.inputPill}>
          <TextInput
            style={styles.inputField}
            value={input}
            onChangeText={setInput}
            placeholder={t.inputPlaceholder}
            placeholderTextColor="#80868B"
          />
          <TouchableOpacity
            onPress={() => send()}
            disabled={!input.trim() || loading}
            activeOpacity={0.8}
            accessibilityLabel={t.inputPlaceholder}
          >
            <LinearGradient
              colors={!input.trim() || loading ? ['#DADCE0', '#DADCE0'] : ['#4285F4', '#9B72CB']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.sendBtn}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#4285F4" />
              ) : (
                <Text style={[styles.sendIcon, !input.trim() && styles.sendIconOff]}>➤</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── Styles (Material 3 / Gemini) ────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 16, backgroundColor: '#FFFFFF' },
  headerTitle: { fontSize: 18, fontWeight: '600', color: '#1F1F1F' },
  headerLeft: { flexShrink: 1, paddingRight: 8 },
  headerModel: { fontSize: 11, color: '#5F6368', marginTop: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  iconBtnText: { fontSize: 18 },

  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F0F4F9', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginRight: 4 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  dotOk: { backgroundColor: '#34A853' },
  dotBad: { backgroundColor: '#EA4335' },
  statusText: { fontSize: 12, color: '#5F6368', fontWeight: '500' },

  messages: { padding: 16, gap: 14, flexGrow: 1 },

  emptyState: { alignItems: 'center', paddingTop: 56 },
  greetingAccent: { width: 56, height: 5, borderRadius: 3, marginBottom: 22 },
  greeting: { fontSize: 30, fontWeight: '700', color: '#1F1F1F', textAlign: 'center' },
  greetingSub: { fontSize: 15, color: '#5F6368', textAlign: 'center', marginTop: 8, paddingHorizontal: 32, lineHeight: 22 },
  sugGrid: { alignSelf: 'stretch', marginTop: 34, gap: 10 },
  sugRow: { flexDirection: 'row', gap: 10 },
  sugCard: { flex: 1, backgroundColor: '#F0F4F9', borderRadius: 16, paddingVertical: 16, paddingHorizontal: 14, minHeight: 96 },
  sugIcon: { fontSize: 18, marginBottom: 8 },
  sugLabel: { fontSize: 13.5, color: '#1F1F1F', fontWeight: '500', lineHeight: 18 },

  bubbleUser: { alignSelf: 'flex-end', maxWidth: '84%', backgroundColor: '#E8F0FE', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 },
  userText: { color: '#1F1F1F', fontSize: 15, lineHeight: 21 },
  assistantBlock: { alignSelf: 'stretch', paddingVertical: 2 },
  botText: { color: '#1F1F1F', fontSize: 15, lineHeight: 22 },

  tssBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F0F4F9', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  tssBtnActive: { backgroundColor: '#E8F0FE' },
  tssBtnDisabled: { opacity: 0.4 },
  tssIcon: { fontSize: 14 },

  inputBar: { backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12 },
  inputPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0F4F9', borderRadius: 28, paddingLeft: 20, paddingRight: 6, minHeight: 56 },
  inputField: { flex: 1, fontSize: 15, color: '#1F1F1F', paddingVertical: 10, marginRight: 8 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  sendIcon: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  sendIconOff: { color: '#9AA0A6' },

  loadingRow: { flexDirection: 'row', marginBottom: 8 },
});
