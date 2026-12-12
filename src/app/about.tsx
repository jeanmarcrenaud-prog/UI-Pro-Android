// ─── À propos (route /about, modal) ──────────────────
// Identité, version + build, configuration courante, permissions réelles du
// manifeste fusionné et notes de version : tout ce qui évite de debugger à
// l'aveugle quand une réponse du modèle local surprend.
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { checkHealth, fetchLlmInfo, loadConfig, type ChatConfig, type LlmInfo } from '@/api';
import { getLang, useT } from '@/i18n';
import { colors, radius, spacing } from '@/theme';
import { TopMenu } from '@/components/TopMenu';
import { useTopMenu } from '@/lib/menu';
import { healthNote, healthOkOf } from '@/lib/health';
import { CHANGELOG } from '@/changelog';
import { PERMISSIONS, type PermissionScope } from '@/about-data';

export default function AboutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useT();
  const dict = t as Record<string, string>;
  const menu = useTopMenu();
  const [config, setConfig] = useState<ChatConfig | null>(null);
  const [llm, setLlm] = useState<LlmInfo | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [serverNote, setServerNote] = useState<string | null>(null);

  // Facts du serveur : silencieux si la configuration est vide
  useEffect(() => {
    let alive = true;
    void loadConfig().then((cfg) => {
      if (!alive) return;
      setConfig(cfg);
      void fetchLlmInfo(cfg).then((info) => {
        if (alive) setLlm(info);
      });
      void checkHealth(cfg).then((h) => {
        if (!alive) return;
        setOnline(healthOkOf(h));
        setServerNote(healthNote(h, t, Boolean(cfg.baseUrl)));
      });
    });
    return () => {
      alive = false;
    };
  }, [t]);

  const expo = Constants.expoConfig;
  const version = expo?.version ?? '—';
  // numéro de build : champ embarqué par app.json (extra) — les champs natifs
  // d'expo-constants restent vides sur Android
  const build = String(expo?.extra?.buildNumber ?? '—');

  const hit = { top: 8, bottom: 8, left: 8, right: 8 };
  const scopeLabel: Record<PermissionScope, string> = {
    app: t.aboutScopeApp,
    expo: t.aboutScopeExpo,
    lib: t.aboutScopeLib,
  };

  const rows: [string, string][] = [
    [t.aboutVersion, version],
    [t.aboutBuild, build],
    [t.aboutServer, config?.baseUrl ? config.baseUrl : t.aboutUnset],
    [t.aboutModel, llm?.model ?? config?.model ?? t.aboutUnset],
    [t.aboutEngine, llm?.provider || t.aboutUnset],
    [t.aboutLang, getLang().toUpperCase()],
    [t.aboutKey, t.aboutKeyStored],
  ];

  return (
    <View
      style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}
    >
      <View style={styles.header}>
        <TouchableOpacity
          onPress={menu.toggleMenu}
          style={[styles.iconBtn, menu.menuOpen && styles.menuBtnActive]}
          hitSlop={hit}
          accessibilityRole="button"
          accessibilityLabel={t.menuTitle}
          accessibilityState={{ expanded: menu.menuOpen }}
        >
          <Text style={styles.menuIcon}>☰</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.iconBtn}
          hitSlop={hit}
          accessibilityRole="button"
          accessibilityLabel={t.aboutClose}
        >
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>

        <Text style={styles.title} numberOfLines={1}>
          {t.aboutTitle}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {/* Carte d'identité : nom, version, build, état du serveur */}
        <View style={styles.hero}>
          <Text style={styles.heroName}>✨ Biscotte</Text>
          <Text style={styles.heroMeta}>
            {t.aboutVersion} {version} · {t.aboutBuild} {build}
            {online === null ? '' : online ? ` · ${t.aboutOnline}` : ` · ${t.aboutOffline}`}
          </Text>
        </View>
        {serverNote ? <Text style={styles.footnote}>{serverNote}</Text> : null}

        <SectionTitle>{t.aboutConfig}</SectionTitle>
        <View style={styles.card}>
          {rows.map(([label, value]) => (
            <View key={label} style={styles.row}>
              <Text style={styles.rowLabel}>{label}</Text>
              <Text style={styles.rowValue} numberOfLines={2}>
                {value}
              </Text>
            </View>
          ))}
        </View>

        <SectionTitle>{t.aboutPerms}</SectionTitle>
        <View style={styles.card}>
          {PERMISSIONS.map((p) => (
            <View key={p.short} style={styles.row}>
              <View style={styles.permLabel}>
                <Text style={styles.rowLabel}>{p.short}</Text>
                <Text style={styles.permScope}>{scopeLabel[p.scope]}</Text>
              </View>
              <Text style={styles.rowValue}>{dict[p.key]}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.footnote}>{t.aboutPermsNote}</Text>

        <SectionTitle>{t.aboutChangelog}</SectionTitle>
        {CHANGELOG.map((release) => (
          <View key={release.version} style={styles.card}>
            <Text style={styles.releaseHead}>
              {release.version} — {release.date}
            </Text>
            {release.notes.map((note) => (
              <Text key={note} style={styles.releaseNote}>
                • {note}
              </Text>
            ))}
          </View>
        ))}

        <Text style={styles.credits}>{t.aboutCredits}</Text>
      </ScrollView>

      <TopMenu
        visible={menu.menuOpen}
        entries={menu.entries}
        onClose={menu.closeMenu}
        topInset={insets.top}
        panelTop={64}
      />
    </View>
  );
}

/** Titre de section : même gabarit que les cartes, sans fond. */
function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  title: { flex: 1, fontSize: 18, fontWeight: '600', color: colors.textPrimary },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 22, color: colors.textPrimary },
  menuIcon: { fontSize: 20, color: colors.textPrimary },
  menuBtnActive: { backgroundColor: colors.surface },
  body: { paddingBottom: spacing.md },
  hero: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  heroName: { fontSize: 22, fontWeight: '700', color: colors.textPrimary },
  heroMeta: { fontSize: 13, color: colors.textSecondary, marginTop: 6 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.textSecondary,
    marginTop: spacing.lg,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: 4,
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  rowLabel: { fontSize: 13, color: colors.textSecondary },
  rowValue: { flex: 2, fontSize: 14, color: colors.textPrimary, textAlign: 'right' },
  permLabel: { flex: 1 },
  permScope: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  releaseHead: { fontSize: 14, fontWeight: '600', color: colors.textPrimary, paddingTop: 10 },
  releaseNote: { fontSize: 13, color: colors.textSecondary, marginTop: 6 },
  footnote: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: -4,
    marginBottom: spacing.md,
    paddingHorizontal: 4,
  },
  credits: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
  },
});
