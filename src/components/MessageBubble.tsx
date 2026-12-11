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
  /** TTS disponible (serveur joignable). */
  ttsEnabled: boolean;
  /** En attente du premier token : affiche l'indicateur de frappe. */
  typing?: boolean;
}

export default function MessageBubble({
  msg,
  onPlayTts,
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
          <TouchableOpacity
            onPress={() => onPlayTts?.(msg)}
            disabled={!ttsEnabled}
            style={[styles.tssBtn, msg.playing && styles.tssBtnActive]}
            accessibilityRole="button"
            accessibilityLabel={t.speakAloud}
            accessibilityState={{ disabled: !ttsEnabled, busy: !!msg.playing }}
          >
            {msg.playing ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Text style={styles.tssIcon}>🔊</Text>
            )}
          </TouchableOpacity>
          {/* Vitesse mesurée : tok/s, tokens générés, durée du décodage */}
          {msg.stats ? <Text style={styles.statsText}>{formatStats(msg.stats)}</Text> : null}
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
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
  },
  userImage: {
    width: 120,
    height: 120,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
    alignSelf: 'flex-start',
    backgroundColor: colors.disabledFill,
  },
  userText: { color: colors.textPrimary, fontSize: 15, lineHeight: 21 },
  assistantBlock: { alignSelf: 'stretch', paddingVertical: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },
  botText: { color: colors.textPrimary, fontSize: 15, lineHeight: 22 },
  assistantFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  tssBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tssBtnActive: { backgroundColor: colors.activeSurface },
  tssIcon: { fontSize: 16 },
  statsText: { fontSize: 11, color: colors.textSecondary },
});
