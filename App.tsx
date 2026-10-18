// ─── UI Pro Android Client (Expo) ────────────────────
// Copilot local : chat avec le backend ui-pro + lecture vocale TSS
// Lecture audio : expo-av — WAV 22050 Hz écrit en fichier temp via expo-file-system,
//                car les data URIs base64 ne sont pas fiables sur Android/ExoPlayer.

import {
  StatusBar,
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
} from 'react-native';
import { useEffect, useState, useRef, useCallback } from 'react';
import * as AudioExp from 'expo-av';
import * as FS from 'expo-file-system';

import {
  sendChat,
  checkHealth,
  synthesizeSpeech,
  loadConfig,
  saveConfig,
  type ChatConfig,
  type ChatResponse,
} from './src/api';

// ─── Message de conversation ──────────────────────────
interface Msg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  playing?: boolean;
}

const DEFAULT_CONFIG: ChatConfig = { baseUrl: 'http://localhost:8000', apiKey: '' };

// ─── Écran Config ──────────────────────────────────────
function ConfigScreen({
  config,
  onSave,
}: {
  config: ChatConfig;
  onSave: (c: ChatConfig) => void;
}) {
  const [baseUrl, setBaseUrl] = useState(config.baseUrl);
  const [apiKey, setApiKey] = useState(config.apiKey);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>⚙️ Configuration</Text>
      <Text style={styles.subtitle}>Connexion au serveur ui-pro local</Text>

      <TextInput
        style={styles.input}
        placeholder="URL du serveur (ex: http://192.168.0.50:8000)"
        value={baseUrl}
        onChangeText={setBaseUrl}
        autoCapitalize="none"
        autoFocus
      />

      <TextInput
        style={[styles.input, { height: 44 }]}
        placeholder="Clé API (x-api-key)"
        secureTextEntry
        value={apiKey}
        onChangeText={setApiKey}
      />

      <TouchableOpacity
      onPress={() => {
        // Normalisation de l'URL (M3) : éviter double slash / URL relative
        const t = baseUrl.trim().replace(/\/+$/, '');
        const url = /^https?:\/\//.test(t) ? t : `http://${t}`;
        if (!/^https?:\/\/[^\s]+:\d+$/.test(url)) {
          alert('URL invalide — format attendu : http://192.168.0.50:8000');
          return;
        }
        onSave({ baseUrl: url, apiKey: apiKey });
      }}
      style={styles.btnPrimary}
    >
        <Text style={styles.btnText}>💾 Enregistrer & Connecter</Text>
      </TouchableOpacity>
    </View>
  );
}

// ─── App principale ────────────────────────────────────
export default function App() {
  const [config, setConfig] = useState<ChatConfig>(DEFAULT_CONFIG);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [healthOk, setHealthOk] = useState<boolean | null>(null);
  const [showConfig, setShowConfig] = useState(true);

  // Refs audio (pas de state -> pas de re-render)
  const audioRef = useRef<any>(null);
  const tempFileRef = useRef<FS.File | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  // Scroll vers le bas quand un nouveau message arrive
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages.length]);

  // Charge la config persistée à l'ouverture
  useEffect(() => {
    loadConfig().then((c) => {
      setConfig(c);
      if (c.baseUrl !== DEFAULT_CONFIG.baseUrl || c.apiKey) {
        setShowConfig(false);
      } else {
        setShowConfig(true);
      }
    });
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

  // Lecture TSS d'un message assistant (WAV écrit en fichier temp)
  const playTss = useCallback(async (msg: Msg) => {
    // Stop le son en cours
    if (audioRef.current) {
      try { await audioRef.current.stopAsync(); } catch {}
      try { await audioRef.current.unloadAsync(); } catch {}
      audioRef.current = null;
    }

    setMessages((prev) => prev.map((m) => m.id === msg.id ? { ...m, playing: true } : m));

    try {
      const buf = await synthesizeSpeech(config, msg.content);
      if (!buf || buf.byteLength < 8) throw new Error('WAV vide');

      // Écrire le WAV en fichier temp (expo-av n'accepte que file path / URL réseau sur Android)
      const dir = FS.Paths.cache;

      const file = new FS.File(dir, `mario_tss_${Date.now()}.wav`);
      tempFileRef.current = file;

      // Écrire en bytes binaires directs (expo-file-system : Uint8Array = vrai WAV)
      const wavBytes = new Uint8Array(buf);
      // Vérification du magic RIFF/WAV (une réponse JSON en 200 ne doit pas être écrite en .wav)
      if (wavBytes.byteLength < 12 || new TextDecoder().decode(wavBytes.subarray(0, 4)) !== 'RIFF') {
        throw new Error('Réponse TTS non-WAV');
      }
      await file.write(wavBytes);

      // Créer le sound et lancer la lecture (listener unique = fin du son)
      const { Audio } = AudioExp;
      const sound: any = await Audio.Sound.createAsync(
        { uri: file.uri },
        undefined,
        (state: any) => {
          if (state.didJustFinish || state.didJustPaused) {
            setMessages((prev) => prev.map((m) => m.id === msg.id ? { ...m, playing: false } : m));
            // Cleanup du fichier temp après la fin
            if (tempFileRef.current && tempFileRef.current.uri === file.uri) {
              try { tempFileRef.current.delete(); } catch {}
              tempFileRef.current = null;
            }
          }
        },
      );
      audioRef.current = sound;
      await sound.playAsync();
    } catch (e: any) {
      setMessages((prev) => prev.map((m) => m.id === msg.id ? { ...m, playing: false } : m));
      console.warn('TSS error', e?.message);
    }
  }, [config]);

  // Envoi d'un message de chat
  const send = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed || loading) return;
    setInput('');

    setMessages((prev) => [...prev, { id: Date.now().toString(), role: 'user', content: trimmed }]);
    setLoading(true);

    try {
      const res: ChatResponse = await sendChat(config, trimmed);
      const result = res.result || res.error || res.status || '…';
      setMessages((prev) => [...prev, { id: Date.now().toString(), role: 'assistant', content: result }]);
    } catch (e: any) {
      setMessages((prev) => [...prev, { id: Date.now().toString(), role: 'assistant', content: `❌ ${e.message || 'Erreur'}` }]);
    } finally {
      setLoading(false);
    }
  }, [input, loading, config]);

  // Cleanup audio à la fermeture
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        try { audioRef.current.stopAsync(); } catch {}
        try { audioRef.current.unloadAsync(); } catch {}
        audioRef.current = null;
      }
      if (tempFileRef.current) {
        try { tempFileRef.current.delete(); } catch {}
        tempFileRef.current = null;
      }
    };
  }, []);

  // Test de santé à l'ouverture du chat
  useEffect(() => {
    if (!showConfig && config.baseUrl !== DEFAULT_CONFIG.baseUrl) {
      testHealth();
    }
  }, [config, showConfig, testHealth]);

  if (showConfig) {
    return (
      <ConfigScreen
        config={config}
        onSave={(c) => {
          setConfig(c);
          saveConfig(c);
          setShowConfig(false);
        }}
      />
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🤖 UI Pro</Text>
        <TouchableOpacity onPress={() => setShowConfig(true)} style={styles.configBtn}>
          <Text style={styles.configBtnText}>⚙️</Text>
        </TouchableOpacity>

        {healthOk !== null && (
          <View style={[styles.statusDot, healthOk ? styles.dotOk : styles.dotBad]}>
            <Text style={styles.statusText}>{healthOk ? '✓ Connecté' : '✗ Serveur hors ligne'}</Text>
          </View>
        )}
      </View>

      {/* Messages */}
      <ScrollView contentContainerStyle={styles.messages}>
        {messages.length === 0 && (
          <Text style={styles.emptyText}>Envoie ton premier message pour démarrer…</Text>
        )}
        {messages.map((m) => (
          <View key={m.id} style={[styles.bubble, m.role === 'user' ? styles.bubbleUser : styles.bubbleBot]}>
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
                <Text style={styles.tssLabel} numberOfLines={1}>Lecture vocale</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}

        {loading && (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="large" color="#7c3aed" />
          </View>
        )}
      </ScrollView>

      {/* Input */}
      <View style={styles.inputRow}>
        <TextInput
          style={styles.inputField}
          value={input}
          onChangeText={setInput}
          placeholder="Parle à UI Pro..."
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

      <StatusBar barStyle="dark-content" />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6fb' },
  title: { fontSize: 30, fontWeight: '700', color: '#1e293b', paddingHorizontal: 24 },
  subtitle: { fontSize: 15, color: '#64748b', paddingHorizontal: 24, marginBottom: 24 },
  input: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginVertical: 8,
    height: 50,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    color: '#1e293b',
    fontSize: 15,
  },
  btnPrimary: { backgroundColor: '#7c3aed', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginVertical: 8 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 18, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#1e293b' },
  configBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  configBtnText: { fontSize: 22 },

  statusDot: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#f8fafc', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  dotOk: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22c55e' },
  dotBad: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#ef4444' },
  statusText: { fontSize: 12, color: '#64748b' },

  messages: { padding: 16, gap: 10 },
  emptyText: { color: '#94a3b8', textAlign: 'center', marginTop: 60, fontSize: 15 },
  bubble: { maxWidth: '85%', borderRadius: 16, padding: 13, elevation: 2 },
  bubbleUser: { alignSelf: 'flex-end', backgroundColor: '#7c3aed' },
  bubbleBot: { alignSelf: 'flex-start', backgroundColor: '#fff' },
  userText: { color: '#fff', fontSize: 15, lineHeight: 21 },
  botText: { color: '#1e293b', fontSize: 15, lineHeight: 21 },

  tssRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 8 },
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
