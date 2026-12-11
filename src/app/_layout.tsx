// ─── Root layout Expo Router (SDK 57) ────────────────
// /        → écran chat
// /config  → configuration serveur/voix/langue (modal)
// /history → conversations archivées (modal)
// /about   → nom, version, serveur et modèle (modal)

import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { loadLang } from '@/i18n';

export default function RootLayout() {
  // Langue persistée chargée une fois au démarrage (tous écrans)
  useEffect(() => {
    loadLang();
  }, []);

  return (
    <SafeAreaProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="config" options={{ presentation: 'modal' }} />
        <Stack.Screen name="history" options={{ presentation: 'modal' }} />
        <Stack.Screen name="about" options={{ presentation: 'modal' }} />
      </Stack>
      {/* Fond sombre → icônes de barre d'état claires */}
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}
