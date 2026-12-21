import { router, type Href } from 'expo-router';
import type { Feature } from '@/stores/syncStore';

/** The tab each feature lives in. */
export const featureRoute: Record<Feature, Href> = {
  credits: '/(tabs)/credits',
  subscriptions: '/(tabs)/subscriptions',
  warranties: '/(tabs)/vault?show=warranties',
  occasions: '/(tabs)/occasions',
  documents: '/(tabs)/vault?show=documents',
};

/**
 * Leaves the current screen: goes back, or to `fallback` when there is nothing to go back to — a screen
 * opened from a notification, a shared link, or after a browser refresh.
 *
 * Use instead of router.back(). (Not named goBack: the add screens have a local
 * goBack that only returns to the previous step.)
 */
export function exitScreen(fallback: Href = '/(tabs)'): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallback);
  }
}
