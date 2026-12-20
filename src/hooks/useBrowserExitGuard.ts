import type { RefObject } from 'react';

interface ExitGuard {
  /** True once the user confirmed leaving with the browser's back button. */
  isLeaving: RefObject<boolean>;
}

const NEVER_LEAVING: RefObject<boolean> = { current: false };

/** Only browsers need this — see useBrowserExitGuard.web.ts. */
export function useBrowserExitGuard(
  _active: boolean,
  _confirm: (leave: () => void, stay: () => void) => void,
): ExitGuard {
  return { isLeaving: NEVER_LEAVING };
}
