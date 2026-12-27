import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { sheetWidth } from '@/constants/layout';
import { useAppTheme } from '@/hooks/useAppTheme';
import { useIsWide } from '@/hooks/useLayoutSize';
import { SheetBackdrop } from './SheetBackdrop';

/** How a sheet's Modal should appear: sliding up on a phone, fading in as a dialog on a wide window. */
export function useSheetAnimation(slide: 'slide' | 'fade' = 'slide'): 'slide' | 'fade' {
  return useIsWide() ? 'fade' : slide;
}

/**
 * Escape closes it, on a computer's keyboard (React Native Web's Modal does not).
 * Heard first and kept to itself (cancelled too: the form under it checks), so a form
 * under the sheet stays open.
 */
function useEscape(onClose: () => void) {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      event.preventDefault();
      onClose();
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
}

interface Props {
  onClose: () => void;
  /** The panel's own padding and spacing. */
  style?: StyleProp<ViewStyle>;
  /** The little bar at the top of a sheet that slides up. */
  handle?: boolean;
  children: ReactNode;
}

/**
 * The inside of a sheet's Modal: the dark backdrop and the panel. On a phone the
 * panel sits at the bottom; on a wide browser window it is a dialog in the middle.
 */
export function SheetPanel({ onClose, style, handle = false, children }: Props) {
  const colors = useAppTheme();
  const centered = useIsWide();
  useEscape(onClose);

  if (centered) {
    return (
      <View style={styles.center}>
        <SheetBackdrop onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={[style, styles.dialog, { backgroundColor: colors.surface }]}>{children}</View>
      </View>
    );
  }
  return (
    <>
      <SheetBackdrop onPress={onClose} />
      <View style={[style, styles.sheet, sheetWidth, { backgroundColor: colors.surface }]}>
        {handle && <View style={[styles.handle, { backgroundColor: colors.separator }]} />}
        {children}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    borderRadius: 20,
    paddingBottom: 20,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 24 },
    shadowOpacity: 0.28,
    shadowRadius: 64,
  },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
});
