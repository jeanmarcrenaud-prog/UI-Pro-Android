// ─── UI Pro — écran Config (route /config, modal) ─────
// URL du serveur + clé API, voix TTS et langue.
// Sauvegarde puis retour au chat (la config est relue au focus du chat).

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';

import { fetchVoices, loadConfig, saveConfig, type ChatConfig } from '@/api';
import { useT, setLang, getLang, type Lang } from '@/i18n';

export default function ConfigScreen() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [voice, setVoice] = useState<string | undefined>(undefined);
  const [voices, setVoices] = useState<string[]>([]);
  const [savedConfig, setSavedConfig] = useState<ChatConfig | null>(null);
  const t = useT();

  // Charge la config persistée (pré-remplit le formulaire)
  useEffect(() => {
    loadConfig().then((c) => {
      setBaseUrl(c.baseUrl);
      setApiKey(c.apiKey);
      setVoice(c.voice);
      setSavedConfig(c);
      setReady(true);
    });
  }, []);

  // Liste des voix TTS disponibles (silencieux si le serveur est injoignable)
  useEffect(() => {
    if (!savedConfig) return;
    let alive = true;
    fetchVoices(savedConfig).then((v) => {
      if (alive) setVoices(v);
    });
    return () => {
      alive = false;
    };
  }, [savedConfig]);

  const handleSave = () => {
    // Normalisation de l'URL (M3) : éviter double slash / URL relative
    const u = baseUrl.trim().replace(/\/+$/, '');
    const url = /^https?:\/\//.test(u) ? u : `http://${u}`;
    if (!/^https?:\/\/[^\s]+:\d+$/.test(url)) {
      alert(t.urlInvalid);
      return;
    }
    saveConfig({ baseUrl: url, apiKey, voice });
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  if (!ready) {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t.configTitle}</Text>
      <Text style={styles.subtitle}>{t.configSubtitle}</Text>

      <TextInput
        style={styles.input}
        placeholder={t.serverPlaceholder}
        value={baseUrl}
        onChangeText={setBaseUrl}
        autoCapitalize="none"
        autoFocus
      />
      <Text style={styles.hint}>{t.serverHint}</Text>
      {baseUrl.trim() !== '' && !baseUrl.includes('https://') && (
        <Text style={styles.hintWarn}>{t.httpWarning}</Text>
      )}

      <TextInput
        style={[styles.input, { height: 44 }]}
        placeholder={t.apiKeyPlaceholder}
        secureTextEntry
        value={apiKey}
        onChangeText={setApiKey}
      />

      {voices.length > 0 && (
        <>
          <Text style={styles.voiceTitle}>{t.voicesTitle}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.voiceRow}>
            {voices.map((v) => (
              <TouchableOpacity
                key={v}
                onPress={() => setVoice(v === voice ? undefined : v)}
                style={[styles.voiceChip, voice === v ? styles.voiceChipActive : {}]}
              >
                <Text style={voice === v ? styles.voiceChipTextActive : styles.voiceChipText}>{v}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </>
      )}

      <Text style={styles.voiceTitle}>{t.languageTitle}</Text>
      <View style={styles.langRow}>
        {(['fr', 'en'] as Lang[]).map((l) => (
          <TouchableOpacity
            key={l}
            onPress={() => setLang(l)}
            style={[styles.voiceChip, getLang() === l ? styles.voiceChipActive : {}]}
          >
            <Text style={getLang() === l ? styles.voiceChipTextActive : styles.voiceChipText}>
              {l.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity onPress={handleSave} style={styles.btnPrimary}>
        <Text style={styles.btnText}>{t.saveConnect}</Text>
      </TouchableOpacity>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f6fb', paddingTop: 48 },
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
  btnPrimary: { backgroundColor: '#7c3aed', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginVertical: 8, marginHorizontal: 24 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },

  voiceTitle: { fontSize: 14, fontWeight: '600', color: '#1e293b', paddingHorizontal: 24, marginBottom: 8 },
  voiceRow: { gap: 8, paddingHorizontal: 24, marginBottom: 16 },
  langRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 24, marginBottom: 16 },
  voiceChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0' },
  voiceChipActive: { backgroundColor: '#7c3aed', borderColor: '#7c3aed' },
  voiceChipText: { color: '#475569', fontSize: 13 },
  voiceChipTextActive: { color: '#fff', fontSize: 13, fontWeight: '600' },
  hint: { color: '#64748b', fontSize: 12, paddingHorizontal: 24, marginBottom: 10 },
  hintWarn: { color: '#b45309', fontSize: 12, paddingHorizontal: 24, marginBottom: 10 },
});
