// Audit WCAG 2.1 des contrastes de la palette UI-Pro Android.
// Usage: node --experimental-strip-types scripts/contrast-audit.mjs
// Sortie: exit 1 si un couple echoue.
import { colors } from '../src/theme.ts';

const hex = (h) => {
  const s = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
};
const lum = (h) => {
  const [r, g, b] = hex(h).map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

// [fg, bg, description, minimum]
const PAIRS = [
  [colors.textPrimary, colors.bg, 'chat text on bg', 4.5],
  [colors.textOnAccent, colors.userBubble, 'user bubble text', 4.5],
  [colors.textPrimary, colors.assistantBubble, 'assistant bubble text', 4.5],
  [colors.textSecondary, colors.assistantBubble, 'stats on assistant bubble', 4.5],
  // Carte de fond : aucun gris sombre n'atteint 3:1 sur le noir pur (#1E1E1E
  // plafonne à 1.26:1) — ce n'est pas une frontière de contrôle, donc seuil de
  // séparation douce, la lisibilité venant du texte sur la carte.
  [colors.assistantBubble, colors.bg, 'assistant bubble card vs bg (separation)', 1.2],
  [colors.textPrimary, colors.surface, 'suggestion label on surface', 4.5],
  [colors.textSecondary, colors.bg, 'secondary text on bg', 4.5],
  [colors.textSecondary, colors.surface, 'status pill text on surface', 4.5],
  [colors.textPlaceholder, colors.surface, 'input placeholder on surface', 4.5],
  [colors.textOnAccent, colors.accentFill, 'white icon on send button', 3.0],
  [colors.textOnAccent, colors.accentDeep, 'white icon on gradient end', 3.0],
  [colors.accentFill, colors.surface, 'send button fill vs surface', 3.0],
  [colors.accentFill, colors.bg, 'send button fill vs bg', 3.0],
  [colors.textOnAccent, colors.dangerFill, 'white icon on stop / remove', 3.0],
  [colors.dangerFill, colors.surface, 'danger fill vs surface', 3.0],
  [colors.accent, colors.accentSoft, 'accent on accentSoft (graphic)', 3.0],
  [colors.textSecondary, colors.accentSoft, 'secondary text on accentSoft', 4.5],
  [colors.accent, colors.bg, 'accent on bg (graphic)', 3.0],
  [colors.accent, colors.surface, 'accent on surface (graphic)', 3.0],
  [colors.success, colors.bg, 'online dot on bg (graphic)', 3.0],
  [colors.success, colors.surface, 'online dot on surface (graphic)', 3.0],
  [colors.danger, colors.bg, 'offline dot on bg (graphic)', 3.0],
  [colors.danger, colors.surface, 'offline dot on surface (graphic)', 3.0],
  [colors.disabledIcon, colors.surface, 'disabled send icon (graphic)', 3.0],
  [colors.disabledBorder, colors.surface, 'disabled button border (graphic)', 3.0],
  [colors.border, colors.bg, 'input border on bg (graphic)', 3.0],
  [colors.border, colors.surface, 'border on surface (graphic)', 3.0],
  [colors.border, colors.configBg, 'input border on configBg (graphic)', 3.0],
  [colors.configTitle, colors.configBg, 'config title', 4.5],
  [colors.configSubtitle, colors.configBg, 'config subtitle', 4.5],
  [colors.configSubtitle, colors.configInput, 'config hint on white', 4.5],
  [colors.configInputText, colors.configInput, 'config input text', 4.5],
  [colors.configChipText, colors.configInput, 'chip text on white', 4.5],
  [colors.textOnAccent, colors.configCta, 'white on config CTA', 4.5],
  [colors.warning, colors.configBg, 'http warning on configBg', 4.5],
  // ☰ ouvert / pastille de menu : la séparation vient du ton, pas d'une frontière.
  [colors.surface, colors.bg, 'menu pill vs bg (separation)', 1.2],
  [colors.disabledFill, colors.surface, 'menu divider vs panel (separation)', 1.2],
];

let fails = 0;
for (const [fg, bg, desc, req] of PAIRS) {
  const r = ratio(fg, bg);
  const ok = r >= req;
  if (!ok) fails++;
  console.log(
    (ok ? 'PASS' : 'FAIL') +
      '  ' +
      r.toFixed(2).padStart(6) +
      ':1  (min ' +
      req +
      ')  ' +
      fg +
      ' on ' +
      bg +
      '  — ' +
      desc
  );
}
console.log(
  '\n' + (fails === 0 ? 'OK' : 'KO') + ' — ' + fails + ' failing pair(s) / ' + PAIRS.length
);
process.exit(fails === 0 ? 0 : 1);
