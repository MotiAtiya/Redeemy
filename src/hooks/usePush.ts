import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import i18n from '@/lib/i18n';
import { disablePush, enablePush, getPushState, refreshPush, type PushState } from '@/lib/push';
import { getReminderSettings } from '@/lib/reminders/reminderSettings';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

const DEBOUNCE_MS = 1500;

/** What became of turning reminders on or off. */
export type PushResult = PushState | 'failed';

/** This browser's reminder state, null until known. Read again each time the screen comes into view. */
function usePushState() {
  const [state, setState] = useState<PushState | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    getPushState().then((s) => { if (active) setState(s); }, () => { if (active) setState('unsupported'); });
    return () => { active = false; };
  }, []));
  return [state, setState] as const;
}

/** Turning browser reminders on and off. On phones the state stays 'unsupported'. */
export function usePushToggle() {
  const [state, setState] = usePushState();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const toggle = useCallback(async (enabled: boolean): Promise<PushResult> => {
    const userId = useAuthStore.getState().currentUser?.uid;
    setFailed(!userId);
    if (!userId) return 'failed';
    setBusy(true);
    try {
      let next: PushState;
      if (enabled) {
        useSettingsStore.getState().setNotificationsEnabled(true);
        // No await before this call: browsers ask for permission only straight from a tap
        next = await enablePush(userId, i18n.language, getReminderSettings());
      } else {
        await disablePush();
        next = await getPushState();
      }
      setState(next);
      return next;
    } catch {
      setFailed(true);
      setState(await getPushState().catch(() => 'unsupported' as const));
      return 'failed';
    } finally {
      setBusy(false);
    }
  }, [setState]);

  return { state, busy, failed, toggle };
}

/** The text that explains a state: why reminders cannot be turned on, or how they work. */
export function pushNoteKey(result: PushResult): string {
  switch (result) {
    case 'failed': return 'notificationSettings.push.failed';
    case 'needs-install': return 'notificationSettings.push.needsInstall';
    case 'denied': return 'notificationSettings.push.denied';
    case 'unsupported': return 'notificationSettings.push.unsupported';
    default: return 'notificationSettings.push.daily';
  }
}

/** Whether this device really gets reminders. */
export function useRemindersOn(): boolean {
  const enabled = useSettingsStore((s) => s.notificationsEnabled);
  const [state] = usePushState();
  return enabled && (Platform.OS !== 'web' || state === 'on');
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
