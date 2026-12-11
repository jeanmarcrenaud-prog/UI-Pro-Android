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
  /** Effet visible de « Accueil » quand on s'y trouve déjà. */
  onHome?: () => void;
}

export interface TopMenuState {
  menuOpen: boolean;
  toggleMenu: () => void;
  closeMenu: () => void;
  entries: MenuEntry[];
}

export function useTopMenu(options: UseTopMenuOptions = {}): TopMenuState {
  // Déstructuré : l'objet passed par l'écran est recréé à chaque rendu.
  const { onHome, onNewChat } = options;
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
        // segments vide = écran principal déjà au premier plan : on ne
        // navigue pas, on donne un retour visible (onHome).
        // Sinon : modale au premier plan → on la dépile, repli = replace.
        onPress: run(() => {
          if (segments.length === 0) {
            onHome?.();
            return;
          }
          if (typeof router.canDismiss === 'function' && router.canDismiss()) {
            router.dismiss();
            return;
          }
          router.replace('/');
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
    ];
    if (onNewChat) {
      list.push({
        key: 'newChat',
        icon: '✏️',
        label: t.menuNewChat,
        onPress: run(onNewChat),
      });
    }
    // « À propos » en bas de liste, séparé des actions du quotidien par un filet.
    list.push({
      key: 'about',
      icon: 'ℹ️',
      label: t.menuAbout,
      divider: true,
      onPress: run(() => router.push('/about')),
    });

    return list;
  }, [onHome, onNewChat, router, segments, t]);

  return { menuOpen, toggleMenu, closeMenu, entries };
}