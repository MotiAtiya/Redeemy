import { useEffect, useRef, type RefObject } from 'react';
import { setPopStateGuard } from '@/lib/popStateGuard.web';

/**
 * Protects a form from the two exits React Navigation cannot stop:
 * - refreshing or closing the tab: the browser shows its own warning
 *   (iPhone Safari does not support one);
 * - the browser's back button or swipe: by the time the page hears about it the
 *   address has already changed, so step forward again and ask first.
 */
export function useBrowserExitGuard(
  active: boolean,
  confirm: (leave: () => void, stay: () => void) => void,
): { isLeaving: RefObject<boolean> } {
  const isLeaving = useRef(false);
  const confirmRef = useRef(confirm);
  useEffect(() => {
    confirmRef.current = confirm;
  });

  useEffect(() => {
    if (!active) return;
    let isRestoring = false;
    let isAsking = false;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }

    function handlePopState(event: PopStateEvent) {
      if (isLeaving.current) return;
      // Hide the event from React Navigation, which would already leave the form.
      event.stopImmediatePropagation();
      if (!isRestoring) {
        isRestoring = true;
        window.history.go(1);
        return;
      }
      isRestoring = false;
      if (isAsking) return;
      isAsking = true;
      confirmRef.current(
        () => {
          isLeaving.current = true;
          window.history.back();
        },
        () => {
          isAsking = false;
        },
      );
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
    setPopStateGuard(handlePopState);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      setPopStateGuard(null);
    };
  }, [active]);

  return { isLeaving };
}
