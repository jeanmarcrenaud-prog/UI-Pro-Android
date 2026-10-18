// ─── UI Pro — écran Chat (route /) ────────────────────
// Copilot local : chat avec le backend ui-pro + lecture vocale TTS
// Lecture audio : expo-audio (SDK 57) — le WAV 22050 Hz du backend est écrit
// en fichier temp (expo-file-system), lu via createAudioPlayer.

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

import {
  sendChat,
  checkHealth,
  synthesizeSpeech,
  loadConfig,
  loadMessages,
  saveMessages,
  clearMessages,
  type ChatConfig,
  type ChatResponse,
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

// ─── Écran Chat ───────────────────────────────────────
export default function ChatScreen() {
  const router = useRouter();
  const [config, setConfig] = useState<ChatConfig>(DEFAULT_CONFIG);
  const [booted, setBooted] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [healthOk, setHealthOk] = useState<boolean | null>(null);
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
  const send = useCallback(async () => {
    const trimmed = input.trim();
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
  }, [input, loading, config, t]);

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
        <Text style={styles.headerTitle}>🤖 UI Pro</Text>
        <TouchableOpacity onPress={() => router.push('/config')} style={styles.configBtn}>
          <Text style={styles.configBtnText}>⚙️</Text>
        </TouchableOpacity>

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
            style={styles.configBtn}
          >
            <Text style={styles.configBtnText}>🗑️</Text>
          </TouchableOpacity>
        )}

        {healthOk !== null && (
          <View style={styles.statusPill}>
            <View style={[styles.statusDot, healthOk ? styles.dotOk : styles.dotBad]} />
            <Text style={styles.statusText}>{healthOk ? t.connected : t.offline}</Text>
          </View>
        )}
      </View>

      {/* Messages */}
      <FlatList
        ref={scrollRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.messages}
        keyboardShouldPersistTaps="always"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#7c3aed']} tintColor="#7c3aed" />}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={<Text style={styles.emptyText}>{t.emptyHistory}</Text>}
        ListFooterComponent={loading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="large" color="#7c3aed" />
          </View>
        ) : null}
        renderItem={({ item: m }) => (
          <View style={[styles.bubble, m.role === 'user' ? styles.bubbleUser : styles.bubbleBot]}>
            <Text style={m.role === 'user' ? styles.userText : styles.botText}>{m.content}</Text>

            {m.role === 'assistant' && (
              <TouchableOpacity
                onPress={() => playTss(m)}
                disabled={!healthOk}
                style={styles.tssRow}
              >
                <View style={[styles.btnTss, m.playing ? styles.btnTssActive : {}]}>
                  {m.playing ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.tssIcon}>🔊</Text>
                  )}
                </View>
                <Text style={styles.tssLabel} numberOfLines={1}>{t.speakAloud}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      />

      {/* Input */}
      <View style={styles.inputRow}>
        <TextInput
          style={styles.inputField}
          value={input}
          onChangeText={setInput}
          placeholder={t.inputPlaceholder}
        />
        <TouchableOpacity
          onPress={send}
          disabled={!input.trim() || loading}
          style={[styles.btnSend, !input.trim() || loading ? styles.btnSendDisabled : {}]}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.btnText}>➤</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ──────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6fb' },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 18, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#1e293b' },
  configBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  configBtnText: { fontSize: 22 },

  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f8fafc', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: '#e2e8f0' },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  dotOk: { backgroundColor: '#22c55e' },
  dotBad: { backgroundColor: '#ef4444' },
  statusText: { fontSize: 12, color: '#64748b' },

  messages: { padding: 16, gap: 10 },
  emptyText: { color: '#94a3b8', textAlign: 'center', marginTop: 60, fontSize: 15 },
  bubble: { maxWidth: '85%', borderRadius: 16, padding: 13, elevation: 2 },
  bubbleUser: { alignSelf: 'flex-end', backgroundColor: '#7c3aed' },
  bubbleBot: { alignSelf: 'flex-start', backgroundColor: '#fff' },
  userText: { color: '#fff', fontSize: 15, lineHeight: 21 },
  botText: { color: '#1e293b', fontSize: 15, lineHeight: 21 },

  tssRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 6, marginTop: 8 },
  btnTss: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#7c3aed', alignItems: 'center', justifyContent: 'center' },
  btnTssActive: { backgroundColor: '#facc15' },
  tssIcon: { color: '#fff', fontSize: 16 },
  tssLabel: { color: '#64748b', fontSize: 12 },

  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e2e8f0' },
  inputField: {
    flex: 1, height: 44, borderRadius: 12, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 14, color: '#1e293b', fontSize: 15,
  },
  btnSend: { width: 46, height: 44, borderRadius: 12, backgroundColor: '#7c3aed', alignItems: 'center', justifyContent: 'center' },
  btnSendDisabled: { opacity: 0.4 },
  loadingRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
});
