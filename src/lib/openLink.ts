import { Linking } from 'react-native';

/**
 * Opens a web link the user saved. On a phone it goes to the browser (or to the
 * service's own app), where the user is usually signed in; in the browser version,
 * to a new tab.
 */
export async function openLink(url: string): Promise<void> {
  await Linking.openURL(url);
}
