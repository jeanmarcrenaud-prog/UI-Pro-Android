// ─── InputBar : champ de saisie + bouton d'envoi / d'arrêt ────
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useT } from '@/i18n';
import { colors, spacing, radius, sendGradient } from '@/theme';
import type { ImageAttachment } from '@/types';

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
  /** Mode écoute vocale activé (bouton micro en surbrillance). */
  listening?: boolean;
  /** Appui sur le bouton micro (démarre/arrête la dictée). */
  onVoicePress?: () => void;
  /** Image sélectionnée en attente d'envoi (prévisualisation). */
  selectedImage?: ImageAttachment | null;
  /** Appui sur le bouton image (ouvre le sélecteur galerie). */
  onImagePress?: () => void;
  /** Appui sur la croix pour retirer l'image sélectionnée. */
  onRemoveImage?: () => void;
}

export default function InputBar({
  value,
  onChangeText,
  onSend,
  onStop,
  busy = false,
  disabled = false,
  bottomInset = 0,
  listening = false,
  onVoicePress,
  selectedImage = null,
  onImagePress,
  onRemoveImage,
}: InputBarProps) {
  const t = useT();
  const canSend =
    (value.trim().length > 0 || !!selectedImage) && !busy && !disabled;

  return (
    // iOS : la barre flotte au-dessus du clavier via le KAV. Android (edge-to-edge) :
    // `adjustResize` ne redimensionne pas la fenêtre, donc l'écran chat décale la
    // barre avec la hauteur du clavier mesurée (`bottomInset` = insets + clavier).
    <KeyboardAvoidingView
      style={[styles.container, { paddingBottom: spacing.md + bottomInset }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.inputPill}>
        {onVoicePress ? (
          <TouchableOpacity
            onPress={onVoicePress}
            style={[styles.voiceBtn, listening && styles.voiceBtnActive]}
            activeOpacity={0.8}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={listening ? t.stopListening : t.startListening}
            accessibilityState={{ checked: listening }}
          >
            <Text style={styles.voiceIcon}>{listening ? '⏹' : '🎙️'}</Text>
          </TouchableOpacity>
        ) : null}

        {/* Bouton image + prévisualisation de l'image sélectionnée */}
        {onImagePress ? (
          <View style={styles.imageWrapper}>
            <TouchableOpacity
              onPress={onImagePress}
              style={styles.imageBtn}
              activeOpacity={0.8}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={t.pickImage}
            >
              <Text style={styles.imageIcon}>🖼️</Text>
            </TouchableOpacity>
            {selectedImage ? (
              <View style={styles.imagePreview}>
                <Image
                  source={{ uri: selectedImage.uri }}
                  style={styles.imagePreviewThumb}
                />
                <TouchableOpacity
                  onPress={onRemoveImage}
                  style={styles.imageRemove}
                  accessibilityLabel={t.removeImage}
                >
                  <Text style={styles.imageRemoveText}>✕</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        ) : null}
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
    // Même gouttière que la liste de messages
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  // Pilule de saisie : surface pleine, coins très ouverts, aucun filet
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
  // Envoi : pastille bleue, seule zone chromatique du chat
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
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
  // Arrêt : icône nue dans la pilule (pas de surface dans une surface)
  stopBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopSquare: {
    width: 16,
    height: 16,
    borderRadius: 3,
    backgroundColor: colors.dangerFill,
  },
  // Micro : nu, sauf en écoute (pastille bleue = seul état chromatique)
  voiceBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  voiceBtnActive: { backgroundColor: colors.accentFill },
  voiceIcon: { fontSize: 18 },
  // Image sélectionnée
  imageWrapper: {
    marginRight: spacing.sm,
  },
  imageBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageIcon: { fontSize: 18 },
  imagePreview: {
    position: 'relative',
    width: 64,
    height: 64,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.activeSurface,
    marginRight: spacing.sm,
  },
  imagePreviewThumb: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  imageRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.dangerFill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  imageRemoveText: {
    color: colors.textOnAccent,
    fontSize: 14,
    fontWeight: '700',
  },
});
