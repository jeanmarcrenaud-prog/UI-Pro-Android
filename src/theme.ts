// ─── Theme : palette sombre inspirée de Gemini (Material 3 dark) ────
// Fond noir pur, surfaces gris neutres, une seule zone chromatique (bleu).
// Hiérarchie par alignement et luminance, pas par bordures.
// Contrastes validés WCAG 2.1 (scripts/contrast-audit.mjs).
// Règle : texte ≥ 4.5:1, éléments graphiques/icônes ≥ 3:1.

// Remplissages portant du texte/icône blanc : doivent passer 4.5:1 avec #FFFFFF
// tout en restant ≥ 3:1 sur les surfaces sombres.
const accentFill = '#2F6FD0'; // 4.83:1 avec blanc, 3.53:1 sur surface
const accentDeep = '#1E5BC6'; // 6.19:1 avec blanc (fin du dégradé d'envoi)
const dangerFill = '#D93025'; // 4.75:1 avec blanc

export const colors = {
  // Surfaces
  bg: '#000000',
  surface: '#1E1E1E',
  surfaceAlt: '#202124',
  userBubble: accentFill, // pilule utilisateur à droite (blanc 4.83:1)
  assistantBubble: '#1E1E1E', // bulle assistante : surface discrete sur noir
  activeSurface: '#2A2A2A',

  // Texte
  textPrimary: '#E3E3E3', // 16.7:1 sur bg, 13.6:1 sur userBubble
  textSecondary: '#9AA0A6', // 6.45:1 sur surface
  textPlaceholder: '#9AA0A6', // placeholder = secondaire (6.45:1)
  textOnAccent: '#FFFFFF',

  // Accent — seul élément chromatique (bleu Gemini)
  accent: '#8AB4F8', // texte/icône/lien sur fond noir (9.96:1)
  accentEnd: '#4285F4',
  accentSoft: '#14294A',
  accentFill,
  accentDeep,

  // Statut
  success: '#34A853', // 6.9:1 sur bg (graphic)
  danger: '#F28B82', // 8.8:1 sur bg (graphic)
  dangerFill,
  warning: '#FDD663', // 13.5:1 sur configBg

  // Bordures / neutre
  border: '#6B7075', // 3.2:1 sur surface, 3.9:1 sur bg
  hairline: '#2A2A2A', // séparateur discret, jamais porteur d'info seul
  disabledFill: '#3C4043',
  disabledIcon: '#9AA0A6',
  disabledBorder: '#6B7075',

  // Écran de configuration
  configBg: '#0E0F11',
  configTitle: '#E3E3E3',
  configSubtitle: '#9AA0A6',
  configInput: '#1E1E1E',
  configInputText: '#E3E3E3',
  configChipText: '#BDC1C6',
  configCta: accentFill,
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
  xl: 24, // bulle utilisateur (pilule Gemini)
  pill: 28, // conteneurs (barre de saisie)
  full: 999,
} as const;

/** Bouton d'envoi : les deux bleus passent ≥ 3:1 avec l'icône blanche. */
export const sendGradient = {
  active: [colors.accentFill, colors.accentDeep] as const,
  disabled: [colors.disabledFill, colors.disabledFill] as const,
};
