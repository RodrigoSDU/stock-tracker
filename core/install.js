/*
 * Home Screen install + persistent storage.
 *
 * Why it matters: Safari deletes a site's localStorage after 7 days of Safari
 * use without a visit. A Home Screen app keeps its own clock, so an app you
 * open regularly keeps its data. On iOS the Home Screen app has its OWN storage,
 * separate from Safari tabs (move data with Export/Import).
 *
 * navigator.storage.persist() additionally asks the browser not to clear the
 * data under storage pressure. Browsers may say no; it's a request.
 *
 * No service worker on purpose: the app needs a connection to load.
 */

/** @type {any} Chrome/Edge/Android install prompt, saved for the Settings button. */
let deferredPrompt = null;

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
});
addEventListener('appinstalled', () => { deferredPrompt = null; });

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || /** @type {any} */ (navigator).standalone === true;

export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const canPromptInstall = () => !!deferredPrompt;

/** Show the browser's install dialog (Chrome/Edge/Android). Resolves true if accepted. */
export async function promptInstall() {
  if (!deferredPrompt) return false;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  return outcome === 'accepted';
}

export async function isPersisted() {
  try { return !!(await navigator.storage?.persisted?.()); } catch { return false; }
}

let asked = false;

/** Ask once per session for persistent storage. Resolves true if granted. */
export async function requestPersistence() {
  if (asked) return isPersisted();
  asked = true;
  try {
    if (await isPersisted()) return true;
    return !!(await navigator.storage?.persist?.());
  } catch {
    return false;
  }
}
