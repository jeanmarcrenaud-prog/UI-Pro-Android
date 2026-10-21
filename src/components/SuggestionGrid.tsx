// ─── SuggestionGrid : cartes de suggestions de l'état vide ────
import { View, TouchableOpacity, StyleSheet, Text } from 'react-native';
import { useT } from '@/i18n';
import { colors, spacing, radius } from '@/theme';
import { SUGGESTION_KEYS, SUGGESTION_ICONS, type SuggestionKey } from '@/types';

export interface SuggestionGridProps {
  loading: boolean;
  /** Reçoit le libellé i18n résolu. */
  onSelect: (label: string) => void;
}

export default function SuggestionGrid({ loading, onSelect }: SuggestionGridProps) {
  const t = useT();

  return (
    <View style={styles.grid}>
      {[0, 2].map((rowIdx) => (
        <View key={rowIdx} style={styles.row}>
          {[rowIdx, rowIdx + 1].map((i) => {
            const key: SuggestionKey = SUGGESTION_KEYS[i];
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
                <Text style={styles.icon}>{SUGGESTION_ICONS[i]}</Text>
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
    minHeight: 96,
  },
  icon: { fontSize: 18, marginBottom: spacing.sm },
  label: {
    fontSize: 13.5,
    color: colors.textPrimary,
    fontWeight: '500',
    lineHeight: 18,
  },
});
