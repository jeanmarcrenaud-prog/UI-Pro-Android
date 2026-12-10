// ─── Plugin Expo local : permissions Android personnalisées ────
// Le plugin expo-build-properties (SDK 57) ne gère pas la clé `permissions`
// de app.json — elle est ignorée silencieusement. Ce plugin injecte les
// permissions Android via AndroidConfig.Manifest (mécanisme officiel).

const { withAndroidManifest } = require('expo/config-plugins');

const PERMISSIONS = [
  'RECORD_AUDIO',          // dictée vocale (expo-speech-recognition)
  'ACCESS_NETWORK_STATE',  // tests de connectivité
  'READ_MEDIA_IMAGES',     // galerie Android 13+
  'READ_EXTERNAL_STORAGE', // galerie Android <= 12
];

const withAndroidPermissions = (config) =>
  withAndroidManifest(config, (androidConfig) => {
    const manifest = androidConfig.modResults.manifest;
    const list = (manifest['uses-permission'] = manifest['uses-permission'] || []);
    for (const permission of PERMISSIONS) {
      const name = `android.permission.${permission}`;
      const exists = list.some(
        (entry) => entry && entry.$ && entry.$['android:name'] === name,
      );
      if (!exists) {
        list.push({ $: { 'android:name': name } });
      }
    }
    return androidConfig;
  });

module.exports = withAndroidPermissions;