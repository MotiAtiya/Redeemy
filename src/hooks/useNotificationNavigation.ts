import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter, type Href } from 'expo-router';
import { getUrlFromNotification } from '@/lib/notifications';

/** Opens the right item when a reminder is tapped, also when the tap launched the app. */
export function useNotificationNavigation(isAuthenticated: boolean): void {
  const router = useRouter();
  const handledId = useRef<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const id = `${response.notification.request.identifier}@${response.notification.date}`;
      if (handledId.current === id) return;
      const url = getUrlFromNotification(response);
      if (!url) return;
      handledId.current = id;
      router.push(url as Href);
    };
    void Notifications.getLastNotificationResponseAsync().then(open);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [isAuthenticated, router]);
}
