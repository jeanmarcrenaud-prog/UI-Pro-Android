// ─── TypingIndicator : points animés pendant la génération ────
import { useEffect, useMemo } from 'react';
import { Animated, View, StyleSheet } from 'react-native';
import { colors } from '@/theme';

const DOT_COUNT = 3;

const DOT_DURATION_MS = 450;

/**
 * Indicateur « en train d'écrire » — animation d'opacité native (useNativeDriver)
 * sans dépendance supplémentaire.
 */
export default function TypingIndicator() {
  // useMemo (et non useRef) : les Animated.Value doivent être stables entre les
  // renders, et la règle react-hooks/refs interdit l'accès à un ref au render.
  const opacities = useMemo(
    () => Array.from({ length: DOT_COUNT }, () => new Animated.Value(0.28)),
    []
  );

  useEffect(() => {
    const animations = opacities.map((opacity, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * (DOT_DURATION_MS / 2)),
          Animated.timing(opacity, {
            toValue: 1,
            duration: DOT_DURATION_MS,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.28,
            duration: DOT_DURATION_MS,
            useNativeDriver: true,
          }),
        ])
      )
    );

    animations.forEach((a) => a.start());
    return () => animations.forEach((a) => a.stop());
  }, [opacities]);

  return (
    <View style={styles.row} accessibilityRole="progressbar" accessibilityLiveRegion="polite">
      {opacities.map((opacity, i) => (
        <Animated.View key={i} style={[styles.dot, { opacity }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
});
