import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { registerNotificationCategories, requestNotificationPermission } from '@/lib/notifications';
import { useSettingsStore } from '@/stores/settingsStore';
import { pushNoteKey, usePushToggle } from './usePush';

/**
 * Whether reminders reach this device:
 * - on       they do
 * - ask      a tap can turn them on
 * - install  an iPhone browser: the site has to be on the home screen first
 * - blocked  this browser can't, or was told not to
 */
export type ReminderPermission = 'loading' | 'on' | 'ask' | 'install' | 'blocked';

type PhoneState = 'loading' | 'granted' | 'askable' | 'denied';

// The permission type does not resolve through expo-modules-core (see lib/notifications)
type Permission = { granted: boolean; canAskAgain: boolean };

function usePhonePermission() {
  const [state, setState] = useState<PhoneState>('loading');
  const read = useCallback(async () => {
    if (Platform.OS === 'web') return;
    const { granted, canAskAgain } = (await Notifications.getPermissionsAsync()) as unknown as Permission;
    setState(granted ? 'granted' : canAskAgain ? 'askable' : 'denied');
  }, []);
  useFocusEffect(useCallback(() => { read().catch(() => setState('askable')); }, [read]));
  // Back from the phone's settings
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (s) => { if (s === 'active') void read().catch(() => {}); });
    return () => subscription.remove();
  }, [read]);
  return { state, setState };
}

/** The state of reminders on this device, and turning them on from a tap. Phones and browsers alike. */
export function useReminderPermission() {
  const push = usePushToggle();
  const phone = usePhonePermission();
  const enabled = useSettingsStore((s) => s.notificationsEnabled);

  /** Says whether they are on now and, when a browser refused, why. */
  async function turnOn(): Promise<{ on: boolean; noteKey: string | null }> {
    if (Platform.OS === 'web') {
      const result = await push.toggle(true);
      return { on: result === 'on', noteKey: result === 'on' || result === 'off' ? null : pushNoteKey(result) };
    }
    if (phone.state === 'denied') {
      // The system won't ask again: only its settings can change it
      void Linking.openSettings();
      return { on: false, noteKey: null };
    }
    const granted = await requestNotificationPermission();
    phone.setState(granted ? 'granted' : 'denied');
    if (granted) await registerNotificationCategories();
    // Saved after the permission, so that the reminders are scheduled with it
    useSettingsStore.getState().setNotificationsEnabled(true);
    return { on: granted, noteKey: null };
  }

  let permission: ReminderPermission;
  if (Platform.OS === 'web') {
    permission = push.state === null ? 'loading'
      : push.state === 'on' ? (enabled ? 'on' : 'ask')
        : push.state === 'off' ? 'ask'
          : push.state === 'needs-install' ? 'install' : 'blocked';
  } else {
    permission = phone.state === 'loading' ? 'loading' : phone.state === 'granted' && enabled ? 'on' : 'ask';
  }

  const noteKey = push.failed
    ? pushNoteKey('failed')
    : permission === 'install' || permission === 'blocked' ? pushNoteKey(push.state!) : null;
  return { permission, noteKey, busy: push.busy, turnOn };
}

/** Whether this device really gets reminders, for texts that promise one. Assumed until known, so that nothing flickers. */
export function useRemindersOn(): boolean {
  const { permission } = useReminderPermission();
  return permission === 'on' || permission === 'loading';
}
