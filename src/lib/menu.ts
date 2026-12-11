// ─── UI Pro — menu déroulant partagé (☰) ────────────
// Le même menu sur l'accueil et sur les modales : « Accueil » a donc toujours
// un effet réel (dépiler la modale au premier plan), jamais une entrée morte.

import { useCallback, useMemo, useState } from 'react';
import { useRouter, useSegments } from 'expo-router';

import type { MenuEntry } from '@/components/TopMenu';
import { useT } from '@/i18n';

export interface UseTopMenuOptions {
  /** Entrée « Nouvelle conversation » — écran de chat uniquement. */
  onNewChat?: () => void;
}

export interface TopMenuState {
  menuOpen: boolean;
  toggleMenu: () => void;
  closeMenu: () => void;
  entries: MenuEntry[];
}

export function useTopMenu(options: UseTopMenuOptions = {}): TopMenuState {
  const router = useRouter();
  // Typage expo-router = tuples littéraux : on élargit pour pouvoir compter.
  const segments = useSegments() as readonly string[];
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);

  const toggleMenu = useCallback(() => setMenuOpen((open) => !open), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Toute ligne referme le menu puis joue son action (sinon le panneau resterait ouvert).
  const run = (action: () => void) => () => {
    setMenuOpen(false);
    action();
  };

  const entries = useMemo<MenuEntry[]>(() => {
    const list: MenuEntry[] = [
      {
        key: 'home',
        icon: '🏠',
        label: t.homeTitle,
        // Déjà sur l'accueil : rien à re-naviguer, le menu se referme simplement.
        // Modale au premier plan : on la dépile plutôt que d'empiler une nouvelle home.
        onPress: run(() => {
          if (segments.length === 0) return;
          if (router.canDismiss()) router.dismiss();
          else router.replace('/');
        }),
      },
      {
        key: 'prefs',
        icon: '⚙️',
        label: t.menuPrefs,
        onPress: run(() => router.push('/config')),
      },
      {
        key: 'history',
        icon: '🗂️',
        label: t.menuHistory,
        onPress: run(() => router.push('/history')),
      },
      {
        key: 'about',
        icon: 'ℹ️',
        label: t.menuAbout,
        onPress: run(() => router.push('/about')),
      },
    ];
    if (options.onNewChat) {
      list.push({
        key: 'newChat',
        icon: '✏️',
        label: t.menuNewChat,
        onPress: run(options.onNewChat),
      });
    }
    return list;
  }, [options.onNewChat, router, segments, t]);

  return { menuOpen, toggleMenu, closeMenu, entries };
}