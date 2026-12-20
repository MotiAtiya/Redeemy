import { useEffect, useRef } from 'react';
import { View, Text, Animated, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useUIStore } from '@/stores/uiStore';

/** Far enough above the top edge to hide the whole banner, also on two lines. */
const HIDDEN_Y = -140;

/**
 * Floating banner that slides in from the top when the device is offline.
 * Mount once at the root level inside AuthGate.
 */
export function OfflineToast() {
  const { t } = useTranslation();
  const offlineMode = useUIStore((s) => s.offlineMode);
  const translateY = useRef(new Animated.Value(HIDDEN_Y)).current;

  useEffect(() => {
    Animated.timing(translateY, {
      toValue: offlineMode ? 0 : HIDDEN_Y,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [offlineMode, translateY]);

  return (
    <Animated.View
      style={[styles.container, { transform: [{ translateY }] }]}
      pointerEvents="none"
      role="status"
      aria-live="polite"
    >
      {/* Off screen it is still in the tree: keep screen readers from announcing it */}
      <View style={styles.banner} aria-hidden={!offlineMode}>
        <Ionicons name="cloud-offline-outline" size={16} color="#FFFFFF" />
        <Text style={styles.text}>{offlineMode ? t('offline.toast') : ''}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 999,
    alignItems: 'center',
    paddingTop: 52, // below status bar
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#424242',
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  text: { fontSize: 13, color: '#FFFFFF', fontWeight: '500' },
});
