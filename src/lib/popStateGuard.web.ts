type PopStateHandler = (event: PopStateEvent) => void;

let handler: PopStateHandler | null = null;

/** Lets one screen see the browser's back button before React Navigation does. */
export function setPopStateGuard(next: PopStateHandler | null): void {
  handler = next;
}

// Browsers call the window's popstate listeners in the order they were added
// (asking for the capture phase does not change that), so this has to be added
// before React Navigation's. AppFrame.web.tsx imports this file for that reason.
window.addEventListener('popstate', (event) => handler?.(event));
