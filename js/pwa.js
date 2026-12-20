// Install support: registers the service worker and remembers the browser's install prompt.
let deferred = null;
const listeners = new Set();
const notify = () => listeners.forEach(fn => fn());

export const PWA = {
  register() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline mode not available:', e.message));
    }
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; notify(); });
    window.addEventListener('appinstalled', () => { deferred = null; notify(); });
  },
  isInstalled: () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true,
  isIOS: () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  // 'prompt' = we can show the browser's install box; 'ios' = show Share > Add to Home Screen help; '' = nothing to show
  mode() {
    if (this.isInstalled()) return '';
    if (deferred) return 'prompt';
    if (this.isIOS()) return 'ios';
    return '';
  },
  async install() {
    if (!deferred) return false;
    deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null; notify();
    return outcome === 'accepted';
  },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
};
