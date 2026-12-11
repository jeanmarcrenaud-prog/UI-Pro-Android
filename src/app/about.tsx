// ─── À propos (route /about, modal) ──────────────────
// Nom, version et où parle l'app : utile avant de debugger une réponse du
// modèle local (serveur, modèle actif, langue, clé).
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

export default function AboutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useT();
  const menu = useTopMenu();
  const [config, setConfig] = useState<ChatConfig | null>(null);
  const [llm, setLlm] = useState<LlmInfo | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);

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
        if (alive) setOnline(h !== null);
      });
    });
    return () => {
      alive = false;
    };
  }, []);

  const version = Constants.expoConfig?.version ?? '—';
  const hit = { top: 8, bottom: 8, left: 8, right: 8 };

  const rows: [string, string][] = [
    [t.aboutVersion, version],
    [t.aboutServer, config?.baseUrl ? config.baseUrl : t.aboutUnset],
    [t.aboutModel, llm?.model ?? config?.model ?? t.aboutUnset],
    [t.aboutEngine, llm?.provider ?? 'strata'],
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
        {/* Carte d'identité : nom + version, en tête */}
        <View style={styles.hero}>
          <Text style={styles.heroName}>✨ Bulle</Text>
          <Text style={styles.heroMeta}>
            {t.aboutVersion} {version}
            {online === null ? '' : online ? ` · ${t.aboutOnline}` : ` · ${t.aboutOffline}`}
          </Text>
        </View>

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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  rowLabel: { flex: 1, fontSize: 13, color: colors.textSecondary },
  rowValue: { flex: 2, fontSize: 14, color: colors.textPrimary, textAlign: 'right' },
  credits: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
});