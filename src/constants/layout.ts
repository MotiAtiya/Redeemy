import { Platform, type ViewStyle } from 'react-native';

/** Widest the app gets in a desktop browser. Phones are always narrower. */
export const MAX_CONTENT_WIDTH = Platform.OS === 'web' ? 600 : Infinity;

/**
 * Add to every bottom sheet / dialog panel that sits inside a <Modal>: modals
 * cover the whole browser window, so the panel needs its own width limit.
 * Does nothing on native.
 */
export const sheetWidth: ViewStyle =
  Platform.OS === 'web'
    ? { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' }
    : {};
