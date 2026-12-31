import { useEffect, useState, type ReactNode } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '@/hooks/useAppTheme';
import { unlockVault } from '@/lib/vaultLock';
import { useSettingsStore } from '@/stores/settingsStore';
import { lockVault, useVaultOpen } from '@/stores/vaultStore';
import { PrimaryButton } from '../PrimaryButton';

// Open until the app goes to the background or another tab is chosen
AppState.addEventListener('change', (state) => {
  if (state !== 'active') lockVault();
});

/**
 * Shows its children only after Face ID / a fingerprint, when the vault lock is on.
 * Wraps the vault tab and the document and warranty screens, which can also be
 * opened from the home screen or a reminder. `once`: an edit form, which is asked
 * for on the way in only. Taking a photo sends the app to the background, and
 * closing the form then would lose what was typed.
 */
export function VaultGate({ children, once = false }: { children: ReactNode; once?: boolean }) {
  const locked = useSettingsStore((s) => s.vaultLock);
  const open = useVaultOpen((s) => s.open);
  const allowed = !locked || open;
  const [entered, setEntered] = useState(false);
  useEffect(() => { if (allowed) setEntered(true); }, [allowed]);
  if (allowed || (once && entered)) return <>{children}</>;
  return <VaultLocked />;
}

function VaultLocked() {
  const colors = useAppTheme();
  const { t } = useTranslation();
  const setOpen = useVaultOpen((s) => s.setOpen);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // A fresh lock screen starts without the last attempt's message
  useEffect(() => () => setFailed(false), []);

  async function handleUnlock() {
    setBusy(true);
    const ok = await unlockVault();
    setBusy(false);
    if (ok) setOpen(true);
    else setFailed(true);
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.center}>
        <View style={[styles.circle, { backgroundColor: colors.primarySurface }]}>
          <Ionicons name="lock-closed-outline" size={34} color={colors.primary} />
        </View>
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">{t('vaultLock.lockedTitle')}</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>{t('vaultLock.lockedBody')}</Text>
        <PrimaryButton label={t('vaultLock.unlock')} icon="finger-print-outline" onPress={handleUnlock} loading={busy} style={styles.button} />
        {failed && (
          <Text style={[styles.body, { color: colors.textSecondary }]} accessibilityRole="alert">{t('vaultLock.failed')}</Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 36, gap: 12 },
  circle: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { fontSize: 20, fontWeight: '700', textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  button: { marginTop: 8, alignSelf: 'stretch' },
});
