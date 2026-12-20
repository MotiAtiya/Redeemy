import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/** Root wrapper around all screens. The browser needs more — see AppFrame.web.tsx. */
export function AppFrame({ children }: { children: ReactNode }) {
  return <View style={styles.frame}>{children}</View>;
}

const styles = StyleSheet.create({
  frame: { flex: 1 },
});
