// ─── UI Pro — écran Config (route /config, modal) ─────
// URL du serveur + clé API, voix TTS et langue.
// Sauvegarde puis retour au chat (la config est relue au focus du chat).

import { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchVoices, loadConfig, saveConfig, fetchModels, type ChatConfig, type ModelInfo } from '@/api';
import { useT, setLang, getLang, type Lang } from '@/i18n';
import { colors, spacing, radius, sendGradient } from '@/theme';

export default function ConfigScreen() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [voice, setVoice] = useState<string | undefined>(undefined);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [model, setModel] = useState<string>('');
  const [model_fast, setModel_fast] = useState<string>('');
  const [model_reasoning, setModel_reasoning] = useState<string>('');
  const [model_code, setModel_code] = useState<string>('');
  const [active_preset, setActivePreset] = useState<string>('fast');
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [voices, setVoices] = useState<string[]>([]);
  const [savedConfig, setSavedConfig] = useState<ChatConfig | null>(null);
  const t = useT();
  const insets = useSafeAreaInsets();

  // Charge la config persistée (pré-remplit le formulaire)
  useEffect(() => {
    loadConfig().then((cfg) => {
      setBaseUrl(cfg.baseUrl);
      setApiKey(cfg.apiKey);
      setVoice(cfg.voice);
      setTheme(cfg.theme || 'light');
      setModel(cfg.model || '');
      setSavedConfig(cfg);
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

  // Liste des modèles LLM disponibles (silencieux si le serveur est injoignable)
  useEffect(() => {
    if (!savedConfig) return;
    let alive = true;
    fetchModels(savedConfig).then((v) => setModels(v));
    return () => {
      alive = false;
    };
  }, [savedConfig]);

  // Chargement des modèles à VRAM (silencieux si le serveur est injoignable)
  useEffect(() => {
    if (!savedConfig) return;
    let alive = true;
    // Charger les modèles VRAM après avoir la config
    // Cela se fait via le bouton "Charger" dans le picker
  }, [savedConfig]);

  const handleSave = () => {
    // Normalisation de l'URL (M3) : éviter double slash / URL relative
    const u = baseUrl.trim().replace(/\/+$/, '');
    const url = /^https?:\/\//.test(u) ? u : `http://${u}`;
    if (!/^https?:\/\/[^\s]+:\d+$/.test(url)) {
      // React Native n'a pas de `alert()` global : on utilise Alert.alert
      Alert.alert(t.configTitle, t.urlInvalid);
      return;
    }
    saveConfig({ baseUrl: url, apiKey, voice, model, theme });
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
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: 48 + insets.top,
            paddingBottom: spacing.xxl + insets.bottom,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <Text style={styles.title} accessibilityRole="header">
          {t.configTitle}
        </Text>
        <Text style={styles.subtitle}>{t.configSubtitle}</Text>

        <TextInput
          style={styles.input}
          placeholder={t.serverPlaceholder}
          placeholderTextColor={colors.textPlaceholder}
          value={baseUrl}
          onChangeText={setBaseUrl}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="next"
          accessibilityLabel={t.serverPlaceholder}
        />
        <Text style={styles.hint}>{t.serverHint}</Text>
        {baseUrl.trim() !== '' && !baseUrl.includes('https://') && (
          <Text style={styles.hintWarn}>{t.httpWarning}</Text>
        )}

        <TextInput
          style={[styles.input, styles.inputShort]}
          placeholder={t.apiKeyPlaceholder}
          placeholderTextColor={colors.textPlaceholder}
          secureTextEntry
          value={apiKey}
          onChangeText={setApiKey}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={t.apiKeyPlaceholder}
        />

        {voices.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>{t.voicesTitle}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {voices.map((v) => (
                <TouchableOpacity
                  key={v}
                  onPress={() => setVoice(v === voice ? undefined : v)}
                  style={[styles.chip, voice === v && styles.chipActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: voice === v }}
                  accessibilityLabel={v}
                >
                  <Text style={voice === v ? styles.chipTextActive : styles.chipText}>
                    {v}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </>
        )}

        {models.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Modèle LLM</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {models.map((m) => (
                <TouchableOpacity
                  key={m.name}
                  onPress={() => setModel(m.name === model ? '' : m.name)}
                  style={[styles.chip, m.name === model && styles.chipActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: m.name === model }}
                  accessibilityLabel={m.is_loaded ? `${m.name} (chargé)` : m.name}
                >
                  <Text
                    style={m.name === model ? styles.chipTextActive : styles.chipText}
                    numberOfLines={2}
                  >
                    {m.name}
                    {m.size ? ` ( ${m.size} )` : ''}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.hint}>Modèle par défaut (vide) : le backend utilise son réglage.</Text>
          </>
        )}

        <Text style={styles.sectionTitle}>Thème</Text>
        <View style={styles.chipRow}>
          {['light', 'dark'].map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => setTheme(t as 'light' | 'dark')}
              style={[styles.chip, theme === t && styles.chipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: theme === t }}
              accessibilityLabel={t.charAt(0).toUpperCase() + t.slice(1)}
            >
              <Text
                style={theme === t ? styles.chipTextActive : styles.chipText}
              >
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {active_preset.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Model Preset</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {['light', 'balanced', 'heavy'].map((p) => (
                <TouchableOpacity
                  key={p}
                  onPress={() => setActivePreset(active_preset === p ? '' : p)}
                  style={[styles.chip, active_preset === p && styles.chipActive]}
                  accessibilityRole='button'
                  accessibilityState={{ selected: active_preset === p }}
                  accessibilityLabel={p}
                >
                  <Text
                    style={active_preset === p ? styles.chipTextActive : styles.chipText}
                  >
                    {p}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.hint}>Default: backend setting</Text>
          </>
        )}

        {voices.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>{t.voicesTitle}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {voices.map((v) => (
                <TouchableOpacity
                  key={v}
                  onPress={() => setVoice(v === voice ? undefined : v)}
                  style={[styles.chip, voice === v && styles.chipActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: voice === v }}
                  accessibilityLabel={v}
                >
                  <Text style={voice === v ? styles.chipTextActive : styles.chipText}>
                    {v}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </>
        )}

        {models.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Modèle LLM</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {models.map((m) => (
                <TouchableOpacity
                  key={m.name}
                  onPress={() => setModel(m.name === model ? '' : m.name)}
                  style={[styles.chip, m.name === model && styles.chipActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: m.name === model }}
                  accessibilityLabel={m.is_loaded ? `${m.name} (chargé)` : m.name}
                >
                  <Text
                    style={m.name === model ? styles.chipTextActive : styles.chipText}
                    numberOfLines={2}
                  >
                    {m.name}
                    {m.size ? ` ( ${m.size} )` : ''}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.hint}>Modèle par défaut (vide) : le backend utilise son réglage.</Text>
          </>
        )}

        <Text style={styles.sectionTitle}>{t.languageTitle}</Text>
        <View style={styles.chipRow}>
          {(['fr', 'en'] as Lang[]).map((l) => (
            <TouchableOpacity
              key={l}
              onPress={() => setLang(l)}
              style={[styles.chip, getLang() === l && styles.chipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: getLang() === l }}
              accessibilityLabel={l.toUpperCase()}
            >
              <Text
                style={getLang() === l ? styles.chipTextActive : styles.chipText}
              >
                {l.toUpperCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          onPress={handleSave}
          style={styles.btnPrimary}
          accessibilityRole="button"
          accessibilityLabel={t.saveConnect}
        >
          <Text style={styles.btnText}>{t.saveConnect}</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ──────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.configBg },
  scroll: { paddingTop: 48, paddingBottom: spacing.xxl },
  title: {
    fontSize: 30,
    fontWeight: '700',
    color: colors.configTitle,
    paddingHorizontal: spacing.xl,
  },
  subtitle: {
    fontSize: 15,
    color: colors.configSubtitle,
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.xl,
  },
  input: {
    backgroundColor: colors.configInput,
    borderRadius: radius.sm,
    padding: 14,
    marginVertical: spacing.sm,
    marginHorizontal: spacing.xl,
    height: 50,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.configInputText,
    fontSize: 15,
  },
  inputShort: { height: 44 },
  btnPrimary: {
    backgroundColor: colors.configCta,
    borderRadius: radius.sm,
    paddingVertical: 14,
    alignItems: 'center',
    marginVertical: spacing.sm,
    marginHorizontal: spacing.xl,
  },
  btnText: { color: colors.textOnAccent, fontSize: 16, fontWeight: '600' },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.configTitle,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  chipRow: { gap: spacing.sm, paddingHorizontal: spacing.xl, marginBottom: spacing.lg },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.configInput,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.configCta, borderColor: colors.configCta },
  chipText: { color: colors.configChipText, fontSize: 13 },
  chipTextActive: { color: colors.textOnAccent, fontSize: 13, fontWeight: '600' },
  hint: {
    color: colors.configSubtitle,
    fontSize: 12,
    paddingHorizontal: spacing.xl,
    marginBottom: 10,
  },
  hintWarn: {
    color: colors.warning,
    fontSize: 12,
    paddingHorizontal: spacing.xl,
    marginBottom: 10,
  },
});