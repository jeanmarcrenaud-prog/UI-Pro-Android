// ─── UI Pro — écran Config (route /config, modal) ─────
// Connexion directe au serveur IA (Strata ou Basalt, API OpenAI) : URL LAN,
// clé Bearer, modèle, voix TTS de l'appareil, thème.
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
import {
  fetchModels,
  loadConfig,
  saveConfig,
  normalizeBaseUrl,
  BACKEND_PORTS,
  type BackendKind,
  type ChatConfig,
  type ModelInfo,
} from '@/api';
import { useT, setLang, getLang, type Lang } from '@/i18n';
import { colors, spacing, radius } from '@/theme';
import { TopMenu } from '@/components/TopMenu';
import { useTopMenu } from '@/lib/menu';

const TTS_LANGUAGES = ['fr-FR', 'en-US', 'en-GB'] as const;

export default function ConfigScreen() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [ttsLanguage, setTtsLanguage] = useState<string>('fr-FR');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [backend, setBackend] = useState<BackendKind | undefined>(undefined);
  const [model, setModel] = useState<string>('');
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [savedConfig, setSavedConfig] = useState<ChatConfig | null>(null);
  const t = useT();
  const insets = useSafeAreaInsets();
  // ☰ : le même menu que sur l'accueil, « Accueil » dépile cette modale
  const menu = useTopMenu();

  // Charge la config persistée (pré-remplit le formulaire)
  useEffect(() => {
    loadConfig().then((cfg) => {
      setBaseUrl(cfg.baseUrl);
      setApiKey(cfg.apiKey);
      setTtsLanguage(cfg.ttsLanguage || 'fr-FR');
      setTheme(cfg.theme || 'light');
      setBackend(cfg.backend);
      setModel(cfg.model || '');
      setSavedConfig(cfg);
      setReady(true);
    });
  }, []);

  // Liste des modèles exposés par le serveur (silencieux s'il est injoignable)
  useEffect(() => {
    if (!savedConfig) return;
    let alive = true;
    fetchModels(savedConfig).then((v) => {
      if (alive) setModels(v);
    });
    return () => {
      alive = false;
    };
  }, [savedConfig]);

  // Choix explicite du moteur : pose l'indice ET aligne le port de l'adresse.
  const applyBackendPort = (kind: BackendKind) => {
    setBackend(kind);
    const port = String(BACKEND_PORTS[kind]);
    setBaseUrl((prev) => {
      const t = (prev || '').trim();
      if (!t) return t;
      if (/:\d+/.test(t)) return t.replace(/:\d+/, `:${port}`);
      return t.replace(/(\/v1)?$/, `:${port}$1`);
    });
  };

  const handleSave = () => {
    // Normalisation de l'URL (M3) : schéma + suffixe /v1 unique
    const u = baseUrl.trim().replace(/\/+$/, '');
    const url = /^https?:\/\//i.test(u) ? u : `http://${u}`;
    if (!/^https?:\/\/[^\s]+(:\d+)?(\/v1)?$/i.test(url)) {
      // React Native n'a pas de `alert()` global : on utilise Alert.alert
      Alert.alert(t.configTitle, t.urlInvalid);
      return;
    }
    saveConfig({ baseUrl: normalizeBaseUrl(url), apiKey, backend, ttsLanguage, model, theme });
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
      <TouchableOpacity
        onPress={menu.toggleMenu}
        style={[styles.menuBtn, { top: insets.top + 8 }]}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t.menuTitle}
        accessibilityState={{ expanded: menu.menuOpen }}
      >
        <Text style={styles.menuIcon}>☰</Text>
      </TouchableOpacity>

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

        <Text style={styles.sectionTitle}>{t.backendTitle}</Text>
        <View style={styles.chipRow}>
          {(['strata', 'basalt'] as BackendKind[]).map((kind) => (
            <TouchableOpacity
              key={kind}
              onPress={() => applyBackendPort(kind)}
              style={[styles.chip, backend === kind && styles.chipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: backend === kind }}
              accessibilityLabel={kind}
            >
              <Text style={backend === kind ? styles.chipTextActive : styles.chipText}>
                {kind === 'strata' ? 'Strata' : 'Basalt'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.hint}>{t.backendHint}</Text>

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

        {models.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>{t.modelTitle}</Text>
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
                  accessibilityLabel={
                    m.is_loaded ? `${m.name} ${t.modelLoadedSuffix}` : m.name
                  }
                >
                  <Text
                    style={m.name === model ? styles.chipTextActive : styles.chipText}
                    numberOfLines={2}
                  >
                    {m.name}
                    {m.is_loaded ? ` ${t.modelLoadedSuffix}` : ''}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.hint}>{t.modelHint}</Text>
          </>
        )}

        <Text style={styles.sectionTitle}>{t.ttsLangTitle}</Text>
        <View style={styles.chipRow}>
          {TTS_LANGUAGES.map((l) => (
            <TouchableOpacity
              key={l}
              onPress={() => setTtsLanguage(l)}
              style={[styles.chip, ttsLanguage === l && styles.chipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: ttsLanguage === l }}
              accessibilityLabel={l}
            >
              <Text style={ttsLanguage === l ? styles.chipTextActive : styles.chipText}>
                {l}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.hint}>{t.ttsHint}</Text>

        <Text style={styles.sectionTitle}>Thème</Text>
        <View style={styles.chipRow}>
          {(['light', 'dark'] as const).map((th) => (
            <TouchableOpacity
              key={th}
              onPress={() => setTheme(th)}
              style={[styles.chip, theme === th && styles.chipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: theme === th }}
              accessibilityLabel={th.charAt(0).toUpperCase() + th.slice(1)}
            >
              <Text style={theme === th ? styles.chipTextActive : styles.chipText}>
                {th.charAt(0).toUpperCase() + th.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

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
              <Text style={getLang() === l ? styles.chipTextActive : styles.chipText}>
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

      <TopMenu
        visible={menu.menuOpen}
        entries={menu.entries}
        onClose={menu.closeMenu}
        topInset={insets.top}
        panelTop={56}
      />
    </KeyboardAvoidingView>
  );
}

// ─── Styles ──────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.configBg },
  menuBtn: {
    position: 'absolute',
    // même côté que sur les autres écrans, et sous lui : panneau `left` 16
    left: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBtnActive: { backgroundColor: colors.activeSurface },
  menuIcon: { fontSize: 20, color: colors.configTitle },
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