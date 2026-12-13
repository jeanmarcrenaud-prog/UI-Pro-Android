// ─── MessageBubble : bulle utilisateur ou bloc assistant + TTS ────
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useT } from '@/i18n';
import { colors, spacing, radius } from '@/theme';
import type { GenStats, Msg } from '@/types';
import TypingIndicator from './TypingIndicator';

export interface MessageBubbleProps {
  msg: Msg;
  onPlayTts?: (msg: Msg) => void;
  /** Partager la réponse — feuille de partage de l'appareil. */
  onShare?: (msg: Msg) => void;
  /** Régénérer la réponse (fourni uniquement sur la dernière bulle assistant). */
  onRegenerate?: (msg: Msg) => void;
  /** TTS disponible (serveur joignable). */
  ttsEnabled: boolean;
  /** En attente du premier token : affiche l'indicateur de frappe. */
  typing?: boolean;
}

export default function MessageBubble({
  msg,
  onPlayTts,
  onShare,
  onRegenerate,
  ttsEnabled,
  typing = false,
}: MessageBubbleProps) {
  const t = useT();
  const isUser = msg.role === 'user';

  if (isUser) {
    return (
      <View style={styles.bubbleUser}>
        {msg.image ? (
          <Image
            source={{ uri: msg.image.uri }}
            style={styles.userImage}
            resizeMode="cover"
          />
        ) : null}
        <Text style={styles.userText}>{msg.content}</Text>
      </View>
    );
  }

  return (
    <View style={styles.assistantBlock}>
      {typing && !msg.content ? (
        <TypingIndicator />
      ) : (
        <Text style={styles.botText}>{msg.content}</Text>
      )}

      {msg.content.length > 0 ? (
        <View style={styles.assistantFooter}>
          {/* Vitesse mesurée : tok/s, tokens générés, durée du décodage */}
          {msg.stats ? <Text style={styles.statsText}>{formatStats(msg.stats)}</Text> : null}
          {/* Régénérer la réponse (uniquement fourni sur la dernière bulle) */}
          {onRegenerate ? (
            <TouchableOpacity
              onPress={() => onRegenerate(msg)}
              style={[styles.iconBtn, styles.iconBtnRegenerate]}
              accessibilityRole="button"
              accessibilityLabel={t.regenerate}
            >
              <Text style={styles.iconGlyph}>🔄</Text>
            </TouchableOpacity>
          ) : null}
          {/* Partage de la réponse, puis voix à droite (icônes à gauche, locuteur à droite) */}
          <TouchableOpacity
            onPress={() => onShare?.(msg)}
            style={[styles.iconBtn, styles.iconBtnPush]}
            accessibilityRole="button"
            accessibilityLabel={t.shareReply}
            accessibilityState={{ disabled: msg.content.length === 0 }}
          >
            <Text style={styles.iconGlyph}>📤</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onPlayTts?.(msg)}
            disabled={!ttsEnabled}
            style={[styles.iconBtn, msg.playing && styles.iconBtnActive]}
            accessibilityRole="button"
            accessibilityLabel={t.speakAloud}
            accessibilityState={{ disabled: !ttsEnabled, busy: !!msg.playing }}
          >
            {msg.playing ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Text style={styles.iconGlyph}>🔊</Text>
            )}
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

/** « 52.3 tok/s · 320 tok · 6.1 s » — tokens comptés par le serveur. */
function formatStats(s: GenStats): string {
  const tps = s.tokPerSec >= 100 ? s.tokPerSec.toFixed(0) : s.tokPerSec.toFixed(1);
  const secs = (s.elapsedMs / 1000).toFixed(1);
  return `${tps} tok/s · ${s.completionTokens} tok · ${secs} s`;
}

const styles = StyleSheet.create({
  bubbleUser: {
    alignSelf: 'flex-end',
    maxWidth: '88%',
    backgroundColor: colors.userBubble,
    borderRadius: radius.xl, // pilule : coin très ouvert, l'alignement dit le rôle
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
  },
  userImage: {
    width: 120,
    height: 120,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    alignSelf: 'flex-start',
    backgroundColor: colors.activeSurface,
  },
  userText: { color: colors.textOnAccent, fontSize: 15, lineHeight: 21 },
  // Assistant : bulle discrète — surface sur fond noir, coin ouvert à gauche
  assistantBlock: {
    alignSelf: 'flex-start',
    maxWidth: '92%',
    backgroundColor: colors.assistantBubble,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
  },
  botText: { color: colors.textPrimary, fontSize: 15, lineHeight: 22 },
  assistantFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  statsText: { fontSize: 11, color: colors.textSecondary, flexShrink: 1 },
  // Actions (partage, voix) : icônes nues, pas de pastille — la surface reste au contenu
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnPush: { marginLeft: 'auto' },
  // Bouton régénérer : fond marqué pour être visible sur tout appareil
  iconBtnRegenerate: { backgroundColor: colors.accentFill },
  iconBtnActive: { backgroundColor: colors.accentSoft },
  iconGlyph: { fontSize: 16 },
});
