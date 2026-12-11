// ─── SuggestionGrid : cartes de suggestions de l'état vide ────
import { View, TouchableOpacity, StyleSheet, Text } from 'react-native';
import { useT } from '@/i18n';
import { colors, spacing, radius } from '@/theme';
import {
  IMAGE_SUGGESTION_KEYS,
  IMAGE_SUGGESTION_ICONS,
  SUGGESTION_KEYS,
  SUGGESTION_ICONS,
  type ImageSuggestionKey,
  type SuggestionKey,
} from '@/types';

export interface SuggestionGridProps {
  loading: boolean;
  /** Reçoit le libellé i18n résolu. */
  onSelect: (label: string) => void;
  /**
   * Une photo est en pièce jointe : les cartes passent sur les suggestions
   * « image ». L'envoi attache la photo, donc ces cartes sont envoyables telles
   * quelles. Retirer la photo fait revenir le jeu général (état piloté en amont).
   */
  imageMode?: boolean;
}

export default function SuggestionGrid({ loading, onSelect, imageMode = false }: SuggestionGridProps) {
  const t = useT();

  const keys = imageMode ? IMAGE_SUGGESTION_KEYS : SUGGESTION_KEYS;
  const icons = imageMode ? IMAGE_SUGGESTION_ICONS : SUGGESTION_ICONS;

  // Deux colonnes : une ligne par paire de clés (nombre pair garanti par types.ts)
  const rowCount = Math.ceil(keys.length / 2);

  return (
    <View style={styles.grid}>
      {Array.from({ length: rowCount }, (_, rowIdx) => (
        <View key={rowIdx} style={styles.row}>
          {[rowIdx * 2, rowIdx * 2 + 1].map((i) => {
            const key: SuggestionKey | ImageSuggestionKey = keys[i];
            const label = t[key];
            return (
              <TouchableOpacity
                key={key}
                style={styles.card}
                onPress={() => onSelect(label)}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ disabled: loading }}
              >
                <Text style={styles.icon}>{icons[i]}</Text>
                <Text style={styles.label} numberOfLines={2}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { alignSelf: 'stretch', marginTop: 34, gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
    paddingVertical: spacing.lg,
    paddingHorizontal: 14,
    minHeight: 104,
    justifyContent: 'space-between',
  },
  icon: { fontSize: 18, marginBottom: spacing.sm },
  label: {
    fontSize: 13.5,
    color: colors.textPrimary,
    fontWeight: '500',
    lineHeight: 18,
  },
});
