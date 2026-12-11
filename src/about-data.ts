// ─── Permissions réelles de l'app ────────────────────
// Lues dans le manifeste FUSIONNÉ du build release
// (android/app/build/intermediates/merged_manifests/release/processReleaseManifest/AndroidManifest.xml),
// pas dans le manifeste source : le mergeur ajoute celles des librairies natives.
// `key` pointe une clé i18n (libellé FR/EN), `scope` dit qui l'a déclarée.
export type PermissionScope = 'app' | 'expo' | 'lib';

export interface AppPermission {
  short: string;   // nom court affiché (sans le préfixe android.permission.)
  key: string;     // clé i18n du rôle
  scope: PermissionScope;
}

export const PERMISSIONS: AppPermission[] = [
  { short: 'INTERNET', key: 'permInternet', scope: 'app' },
  { short: 'RECORD_AUDIO', key: 'permMic', scope: 'app' },
  { short: 'READ_MEDIA_IMAGES', key: 'permPhotos', scope: 'app' },
  { short: 'CAMERA', key: 'permCamera', scope: 'expo' },
  { short: 'ACCESS_NETWORK_STATE', key: 'permNetwork', scope: 'expo' },
  { short: 'USE_FINGERPRINT', key: 'permBiometric', scope: 'expo' },
  { short: 'USE_BIOMETRIC', key: 'permBiometric', scope: 'expo' },
  { short: 'SYSTEM_ALERT_WINDOW', key: 'permOverlay', scope: 'lib' },
  { short: 'VIBRATE', key: 'permVibrate', scope: 'lib' },
  { short: 'DYNAMIC_RECEIVER_NOT_EXPORTED', key: 'permReceiver', scope: 'lib' },
];