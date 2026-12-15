// ─── Historique : conversations archivées ─────────────
// Liste des sessions archivées (api.ts). Un tap restaure la conversation
// dans le chat : la demande est posée en storage puis consommée par / (l'écran
// de chat relit `takeRestoreRequest` quand il reprend le focus).
import { useCallback, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clearSessions, deleteSession, listSessions, setRestoreRequest, setSessionTitle, type Session } from '@/api';
import { fmt, useT } from '@/i18n';
import { colors, radius, spacing } from '@/theme';
import { TopMenu } from '@/components/TopMenu';
import { useTopMenu } from '@/lib/menu';

/** Date courte sans Intl (le moteur JS Android ne le garantit pas). */
function formatDate(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} · ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function HistoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useT();
  const menu = useTopMenu();
  const [sessions, setSessions] = useState<Session[]>([]);

  const refresh = useCallback(async () => {
    setSessions(await listSessions());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const openSession = useCallback(
    async (session: Session) => {
      await setRestoreRequest(session.id);
      router.replace('/');
    },
    [router],
  );

  const [renameTarget, setRenameTarget] = useState<{ id: string; title: string } | null>(null);
  const [editValue, setEditValue] = useState('');

  const removeSession = useCallback(
    async (session: Session) => {
      await deleteSession(session.id);
      await refresh();
    },
    [refresh],
  );

  const renameSession = useCallback(
    async (session: Session, newTitle: string) => {
      await setSessionTitle(session.id, newTitle);
      setRenameTarget(null);
      await refresh();
    },
    [refresh],
  );

  const cancelRename = useCallback(() => {
    setRenameTarget(null);
  }, []);

  const confirmClearAll = useCallback(() => {
    Alert.alert(t.historyClearAll, t.historyClearMessage, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.clear,
        style: 'destructive',
        onPress: async () => {
          await clearSessions();
          await refresh();
        },
      },
    ]);
  }, [refresh, t]);

  const hit = { top: 8, bottom: 8, left: 8, right: 8 };

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={menu.toggleMenu}
          style={[styles.iconBtn, menu.menuOpen && styles.menuBtnActive]}
          hitSlop={hit}
          accessibilityRole="button"
          accessibilityLabel={t.menuTitle}
          accessibilityState={{ expanded: menu.menuOpen }}
        >
          <Text style={styles.menuIcon}>☰</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.iconBtn}
          hitSlop={hit}
          accessibilityRole="button"
          accessibilityLabel={t.historyClose}
        >
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>

        <Text style={styles.title} numberOfLines={1}>
          {t.historyTitle}
        </Text>

        {sessions.length > 0 ? (
          <TouchableOpacity
            onPress={confirmClearAll}
            style={styles.iconBtn}
            hitSlop={hit}
            accessibilityRole="button"
            accessibilityLabel={t.historyClearAll}
          >
            <Text style={styles.dangerIcon}>🗑</Text>
          </TouchableOpacity>
        ) : (
          // Espacement symétrique : le titre reste centré
          <View style={styles.iconBtn} />
        )}
      </View>

      <FlatList
        data={sessions}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        ListEmptyComponent={<Text style={styles.empty}>{t.historyEmpty}</Text>}
        renderItem={({ item }) => {
          const editing = renameTarget?.id === item.id;

          return (
            <TouchableOpacity
              style={styles.row}
              activeOpacity={0.7}
              onPress={() => void openSession(item)}
              accessibilityRole="button"
              accessibilityLabel={item.title}
            >
              {editing ? (
                <View style={[styles.rowText, { flex: 1 }]}>
                  <TextInput
                    style={[styles.rowTitle, styles.editInput]}
                    value={editing ? editValue : item.title}
                    onChangeText={setEditValue}
                    autoFocus
                    maxLength={80}
                    returnKeyType="done"
                    onSubmitEditing={() =>
                      void renameSession(item, editValue.trim() || item.title)
                    }
                  />
                  <View style={styles.editActions}>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() => void renameSession(item, editValue.trim() || item.title)}
                      accessibilityLabel={t.historyRenameSaved}
                    >
                      <Text style={styles.doneIcon}>✓</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={cancelRename}
                      accessibilityLabel={t.cancel}
                    >
                      <Text style={styles.cancelIcon}>✕</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.rowMeta}>
                    {formatDate(item.updatedAt)} ·{' '}
                    {fmt(t.historyMsgCount, { n: String(item.count) })}
                  </Text>
                </View>
              )}

              <View style={styles.rowActions}>
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={() => {
                    setRenameTarget({ id: item.id, title: item.title });
                    setEditValue(item.title);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t.historyRename}
                >
                  <Text style={styles.editIcon}>📝</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => void removeSession(item)}
                  style={styles.iconBtn}
                  hitSlop={hit}
                  accessibilityRole="button"
                  accessibilityLabel={t.historyDelete}
                >
                  <Text style={styles.dangerIcon}>🗑</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* ☰ depuis l'historique : accueil / préférences / historique */}
      <TopMenu
        visible={menu.menuOpen}
        entries={menu.entries}
        onClose={menu.closeMenu}
        topInset={insets.top}
        panelTop={64}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  title: { flex: 1, fontSize: 18, fontWeight: '600', color: colors.textPrimary },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 22, color: colors.textPrimary },
  menuIcon: { fontSize: 20, color: colors.textPrimary },
  menuBtnActive: { backgroundColor: colors.surface },
  dangerIcon: { fontSize: 17, color: colors.danger },
  list: { paddingBottom: spacing.md },
  sep: { height: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    minHeight: 68,
  },
  rowText: { flex: 1, gap: 4 },
  rowActions: { gap: 8 },
  rowTitle: { fontSize: 15, lineHeight: 20, color: colors.textPrimary },
  editInput: {
    fontSize: 15,
    lineHeight: 20,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.accentFill,
    borderRadius: radius.md,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flex: 1,
  },
  editActions: { flexDirection: 'row', gap: 6 },
  doneIcon: { fontSize: 16, color: colors.success },
  cancelIcon: { fontSize: 16, color: colors.textSecondary },
  editIcon: { fontSize: 16 },
  rowMeta: { fontSize: 12, color: colors.textSecondary },
  empty: { textAlign: 'center', color: colors.textSecondary, paddingVertical: spacing.xl },
});