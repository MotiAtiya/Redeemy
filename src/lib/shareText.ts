import { Share } from 'react-native';

// expo-clipboard uses a native module not available in Expo Go — guard it.
let clipboardModule: { setStringAsync: (text: string) => Promise<void> } | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  clipboardModule = require('expo-clipboard');
} catch {
  clipboardModule = null;
}

/** Copies text. False when that is not possible here. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await clipboardModule!.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens the share sheet with a message. Where there is none (some browsers),
 * copies it instead. Says what happened: 'shared' (or closed), 'copied', or
 * 'failed' when neither worked.
 */
export async function shareMessage(message: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    await Share.share({ message });
    return 'shared';
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return 'shared'; // closed the share sheet
    return (await copyText(message)) ? 'copied' : 'failed';
  }
}

/** A WhatsApp link that opens a new message with this text. */
export function whatsAppUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
