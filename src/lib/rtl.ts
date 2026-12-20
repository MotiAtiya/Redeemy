import { I18nManager, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import RNRestart from 'react-native-restart';

/** Returns true if a restart is needed (RTL direction changed) */
export function applyRTL(language: 'en' | 'he'): boolean {
  const shouldBeRTL = language === 'he';
  if (I18nManager.isRTL !== shouldBeRTL) {
    I18nManager.forceRTL(shouldBeRTL);
    I18nManager.allowRTL(shouldBeRTL);
    return true;
  }
  return false;
}

/**
 * Restart the app so a freshly-applied I18nManager.forceRTL() takes visual effect.
 *
 * iOS uses Updates.reloadAsync() — under the new architecture (bridgeless),
 * react-native-restart's bare RCTTriggerReloadCommandListeners() leaves the
 * RCTHost in a half-recreated state and the app appears to shut down. expo-updates
 * does the launcher/bundle-URL prep that bridgeless reload needs.
 *
 * Android uses RNRestart — Updates.reloadAsync() only recreates the JS context,
 * so the existing Activity keeps its old layoutDirection and the RTL flip never
 * shows up. RNRestart kills and re-launches the process via ProcessPhoenix.
 */
export function restartApp(): void {
  if (Platform.OS === 'ios') {
    Updates.reloadAsync();
  } else {
    RNRestart.restart();
  }
}
