import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import i18n from '@/lib/i18n';
import { disablePush, enablePush, getPushState, refreshPush, type PushState } from '@/lib/push';
import { getReminderSettings } from '@/lib/reminders/reminderSettings';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

const DEBOUNCE_MS = 1500;

/** Browser reminders for the settings screen. On phones the state stays 'unsupported'. */
export function usePushToggle() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    getPushState().then((s) => { if (active) setState(s); }, () => { if (active) setState('unsupported'); });
    return () => { active = false; };
  }, []);

  const toggle = useCallback(async (enabled: boolean) => {
    const userId = useAuthStore.getState().currentUser?.uid;
    if (!userId) return;
    setBusy(true);
    setFailed(false);
    try {
      if (enabled) {
        useSettingsStore.getState().setNotificationsEnabled(true);
        // No await before this call: browsers ask for permission only straight from a tap
        setState(await enablePush(userId, i18n.language, getReminderSettings()));
      } else {
        await disablePush();
        setState(await getPushState());
      }
    } catch {
      setFailed(true);
      setState(await getPushState().catch(() => 'unsupported' as const));
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, failed, toggle };
}

/** Whether this device really gets reminders. Read again each time the screen comes into view. */
export function useRemindersOn(): boolean {
  const enabled = useSettingsStore((s) => s.notificationsEnabled);
  const [pushOn, setPushOn] = useState(false);

  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'web') return;
    let active = true;
    getPushState().then((s) => { if (active) setPushOn(s === 'on'); }, () => { if (active) setPushOn(false); });
    return () => { active = false; };
  }, []));

  return Platform.OS === 'web' ? enabled && pushOn : enabled;
}

/** Keeps the server's copy of this browser's choices up to date. Call once at the root. */
export function usePushSync(): void {
  const userId = useAuthStore((s) => s.currentUser?.uid);

  useEffect(() => {
    if (Platform.OS !== 'web' || !userId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let saved = '';
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const settings = getReminderSettings();
        const next = JSON.stringify(settings);
        if (next === saved) return;
        refreshPush(userId, i18n.language, settings).then(() => { saved = next; }, () => {});
      }, DEBOUNCE_MS);
    };
    schedule();
    const unsubscribe = useSettingsStore.subscribe(schedule);
    return () => { clearTimeout(timer); unsubscribe(); };
  }, [userId]);
}
