// ─── InputBar : champ de saisie + bouton d'envoi / d'arrêt ────
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useT } from '@/i18n';
import { colors, spacing, radius, sendGradient } from '@/theme';

export interface InputBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  /** Interrompt la génération en cours. */
  onStop?: () => void;
  /** Une génération est en cours. */
  busy?: boolean;
  /** Saisie désactivée (serveur injoignable par exemple). */
  disabled?: boolean;
  /** Hauteur de la zone de gesture (barre de navigation Android). */
  bottomInset?: number;
}

export default function InputBar({
  value,
  onChangeText,
  onSend,
  onStop,
  busy = false,
  disabled = false,
  bottomInset = 0,
}: InputBarProps) {
  const t = useT();
  const canSend = value.trim().length > 0 && !busy && !disabled;

  return (
    // iOS : la barre flotte au-dessus du clavier. Android : la fenêtre est
    // redimensionnée (softwareKeyboardLayoutMode: "resize" dans app.json),
    // un KAV supplémentaire décalerait la barre deux fois.
    <KeyboardAvoidingView
      style={[styles.container, { paddingBottom: spacing.md + bottomInset }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.inputPill}>
        <TextInput
          style={styles.inputField}
          value={value}
          onChangeText={onChangeText}
          placeholder={t.inputPlaceholder}
          placeholderTextColor={colors.textPlaceholder}
          editable={!disabled}
          multiline={false}
          returnKeyType="send"
          blurOnSubmit={false}
          onSubmitEditing={onSend}
          accessibilityLabel={t.inputPlaceholder}
        />

        {busy ? (
          <TouchableOpacity
            onPress={onStop}
            style={styles.stopBtn}
            activeOpacity={0.8}
hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={t.stopGeneration}
          >
            <View style={styles.stopSquare} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={onSend}
            disabled={!canSend}
            activeOpacity={0.8}
hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={t.sendMessage}
            accessibilityState={{ disabled: !canSend }}
          >
            <LinearGradient
              colors={canSend ? sendGradient.active : sendGradient.disabled}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
            >
              <Text style={[styles.sendIcon, !canSend && styles.sendIconOff]}>
                ➤
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  inputPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingLeft: spacing.lg,
    paddingRight: 6,
    minHeight: 56,
  },
  inputField: {
    flex: 1,
    fontSize: 15,
    color: colors.textPrimary,
    paddingVertical: 10,
    marginRight: spacing.sm,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    borderWidth: 1,
    borderColor: colors.disabledBorder,
  },
  sendIcon: {
    color: colors.textOnAccent,
    fontSize: 16,
    fontWeight: '700',
  },
  sendIconOff: { color: colors.disabledIcon },
  stopBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stopSquare: {
    width: 16,
    height: 16,
    borderRadius: 3,
    backgroundColor: colors.danger,
  },
});
