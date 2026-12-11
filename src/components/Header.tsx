// ─── Header : titre, modèle actif, pastille de statut, actions ────
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useT } from '@/i18n';
import { colors, spacing, radius } from '@/theme';
import type { LlmInfo } from '@/api';

export interface HeaderProps {
  llm: LlmInfo | null;
  healthOk: boolean | null;
  hasMessages: boolean;
  onClear: () => void;
  onOpenConfig: () => void;
  /** Retente la connexion au serveur (quand hors ligne). */
  onRetry?: () => void;
  /** Menu déroulant : ouvert / bascule (préférences + historique). */
  menuOpen: boolean;
  onToggleMenu: () => void;
}

export default function Header({
  llm,
  healthOk,
  hasMessages,
  onClear,
  onOpenConfig,
  onRetry,
  menuOpen,
  onToggleMenu,
}: HeaderProps) {
  const t = useT();

  const confirmClear = () => {
    Alert.alert(t.clearTitle, t.clearMessage, [
      { text: t.cancel, style: 'cancel' },
      { text: t.clear, style: 'destructive', onPress: onClear },
    ]);
  };

  return (
    <View style={styles.header}>
      {/* Menu déroulant : préférences + historique */}
      <TouchableOpacity
        onPress={onToggleMenu}
        style={[styles.iconBtn, menuOpen ? styles.menuBtnActive : undefined]}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={t.menuTitle}
        accessibilityState={{ expanded: menuOpen }}
      >
        <Text style={styles.menuIcon}>☰</Text>
      </TouchableOpacity>

      <View style={styles.headerLeft}>
        <Text style={styles.headerTitle} accessibilityRole="header">
          ✨ Biscotte
        </Text>
        {/* Sélecteur de modèle inline, comme Gemini : ligne cliquable + chevron */}
        {llm ? (
          <TouchableOpacity
            onPress={onOpenConfig}
            accessibilityRole="button"
            accessibilityLabel={t.activeModel}
          >
            <Text style={styles.headerModel} numberOfLines={1}>
              {[llm.model, llm.provider].filter(Boolean).join(' • ')} ▾
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.headerRight}>
        {healthOk !== null ? (
          <View
            style={styles.statusPill}
            accessibilityRole="text"
            accessibilityLabel={healthOk ? t.connected : t.offline}
          >
            <View
              style={[styles.statusDot, healthOk ? styles.dotOk : styles.dotBad]}
            />
            <Text style={styles.statusText}>
              {healthOk ? t.connected : t.offline}
            </Text>
          </View>
        ) : null}

        {hasMessages ? (
          <TouchableOpacity
            onPress={confirmClear}
            style={styles.iconBtn}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={t.clearTitle}
          >
            <Text style={styles.iconBtnText}>🗑️</Text>
          </TouchableOpacity>
        ) : null}

        {healthOk === false && onRetry ? (
          <TouchableOpacity
            onPress={onRetry}
            style={[styles.iconBtn, styles.retryBtn]}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="Réessayer la connexion"
          >
            <Text style={styles.iconBtnText}>🔄</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.bg,
    // Pas de filet : la hiérarchie vient de la typographie et de l'alignement
  },
  headerLeft: { flexShrink: 1, paddingRight: spacing.sm },
  headerTitle: { fontSize: 18, fontWeight: '600', color: colors.textPrimary },
  headerModel: { fontSize: 11, color: colors.textSecondary, marginTop: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: spacing.xs,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  dotOk: { backgroundColor: colors.success },
  dotBad: { backgroundColor: colors.danger },
  statusText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  // Actions : icônes nues, aucune bordure
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtn: { backgroundColor: colors.surface },
  // ☰ ouvert : la pastille signale l'état du menu
  menuBtnActive: { backgroundColor: colors.surface },
  menuIcon: { fontSize: 20, color: colors.textPrimary },
  iconBtnText: { fontSize: 18 },
});
