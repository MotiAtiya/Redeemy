/**
 * Web: NetInfo requests the site's home page every minute and reports "offline"
 * for any answer other than 200, so use the browser's own signal.
 */
export function subscribeToConnectivity(onChange: (isOnline: boolean) => void): () => void {
  const report = () => onChange(navigator.onLine);
  window.addEventListener('online', report);
  window.addEventListener('offline', report);
  report();
  return () => {
    window.removeEventListener('online', report);
    window.removeEventListener('offline', report);
  };
}
