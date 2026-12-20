/** Shows a stored PDF in the browser's own viewer, in a new tab (on iPhone, over the app). */
export async function openFile(url: string): Promise<void> {
  window.open(url, '_blank', 'noopener');
}
