// ─── TopMenu : menu déroulant sous le header (Material 3) ────
// Overlay posé au-dessus de la conversation : fond atténué + panneau de
// lignes. Aucun dep native — pur View/TouchableOpacity.
import { Fragment } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useT } from '@/i18n';
import { colors, radius, spacing } from '@/theme';

export interface MenuEntry {
  key: string;
  icon: string;
  label: string;
  onPress: () => void;
  /** Filet décoratif au-dessus de la ligne : groupe détaché du reste. */
  divider?: boolean;
}

export interface TopMenuProps {
  visible: boolean;
  entries: MenuEntry[];
  onClose: () => void;
  /** Hauteur du header au-dessus du panneau (défaut 68). */
  panelTop?: number;
  /** inset haut (status bar) : le panneau se cale dessous. */
  topInset?: number;
}

export function TopMenu({
  visible,
  entries,
  onClose,
  panelTop = 68,
  topInset = 0,
}: TopMenuProps) {
  const t = useT();
  if (!visible) return null;

  return (
    // pointerEvents="box-none" : le fond capte les taps, le panneau aussi
    <View style={styles.layer} pointerEvents="box-none">
      <TouchableOpacity
        style={styles.backdrop}
        activeOpacity={1}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t.menuClose}
      />

      <View
        style={[styles.panel, { top: topInset + panelTop }]}
        accessibilityRole="menu"
      >
        {entries.map((entry, index) => (
          <Fragment key={entry.key}>
            {entry.divider && index > 0 ? <View style={styles.divider} /> : null}
            <TouchableOpacity
              style={styles.row}
              activeOpacity={0.7}
              onPress={() => {
                onClose();
                entry.onPress();
              }}
              accessibilityRole="menuitem"
            >
              <View style={styles.iconBox}>
                <Text style={styles.icon}>{entry.icon}</Text>
              </View>
              <Text style={styles.label} numberOfLines={1}>
                {entry.label}
              </Text>
            </TouchableOpacity>
          </Fragment>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // inset 0 = sous la barre d'état (le container applique déjà l'inset top)
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  // Panneau juste sous le header (hauteur header ≈ 68 px), pend sous le ☰ :
  // le ☰ est à gauche sur les quatre écrans → même inset à gauche.
  panel: {
    position: 'absolute',
    top: 68,
    left: spacing.lg,
    minWidth: 232,
    maxWidth: '86%',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
  },
  // Filet : séparateur décoratif, pas de texte → seuil de séparation seule.
  divider: {
    height: 1,
    backgroundColor: colors.disabledFill,
    marginVertical: spacing.sm,
    marginHorizontal: spacing.lg,
  },
  // Colonne d'icône figée et centrée : un emoji large ne décale plus le libellé
  iconBox: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 16 },
  label: { fontSize: 15, color: colors.textPrimary, flexShrink: 1 },
});