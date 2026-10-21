// ─── Theme: palette centralisée + tokens d'espacement ────
// Couleurs validées WCAG 2.1 (scripts/contrast-audit.mjs).
// Règle : texte ≥ 4.5:1, éléments graphiques/icônes ≥ 3:1.

export const colors = {
  // Surfaces
  bg: '#FFFFFF',
  surface: '#F0F4F9',
  surfaceAlt: '#F4F6FB',
  userBubble: '#E8F0FE',
  activeSurface: '#E8F0FE',

  // Texte
  textPrimary: '#1F1F1F',
  textSecondary: '#5F6368', // 6.05:1 sur bg, 5.48:1 sur surface
  textPlaceholder: '#696E72', // 4.67:1 sur surface
  textOnAccent: '#FFFFFF',

  // Accent (brand) — #4285F4 ne passait pas avec du texte blanc (3.56:1)
  accent: '#1A73E8', // 4.51:1 avec blanc, 4.08:1 sur surface
  accentEnd: '#8A65B5', // 4.56:1 avec blanc (dégradé du bouton d'envoi)
  accentSoft: '#E8F0FE',

  // Statut
  success: '#319E4E', // 3.10:1 sur surface
  danger: '#EA4335', // 3.55:1 sur surface
  warning: '#B45309', // 4.64:1 sur surfaceAlt

  // Bordures / neutre
  border: '#868B90', // 3.11:1 sur surface, > 3:1 sur bg et surfaceAlt
  disabledFill: '#DADCE0',
  disabledIcon: '#868B90',
  disabledBorder: '#868B90',

  // Écran de configuration
  configBg: '#F4F6FB',
  configTitle: '#1E293B',
  configSubtitle: '#617187', // 4.60:1 sur configBg
  configInput: '#FFFFFF',
  configInputText: '#1E293B',
  configChipText: '#475569',
  configCta: '#7C3AED', // 5.70:1 avec blanc
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 12,
  md: 16,
  lg: 20,
  pill: 28,
  full: 999,
} as const;

/** Dégradé du bouton d'envoi — les deux extrémités passent 4.5:1 avec du texte blanc. */
export const sendGradient = {
  active: [colors.accent, colors.accentEnd] as const,
  disabled: [colors.disabledFill, colors.disabledFill] as const,
};
