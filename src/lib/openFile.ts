import * as WebBrowser from 'expo-web-browser';

/** Shows a stored PDF in the phone's own viewer, inside the app. */
export async function openFile(url: string): Promise<void> {
  await WebBrowser.openBrowserAsync(url);
}
