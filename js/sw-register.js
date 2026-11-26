/**
 * @fileoverview Service Worker registration for Railway Ticket Manager PWA.
 * @version 1.0.0
 */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/service-worker.js');
      console.log('[SW] Registered:', reg.scope);
    } catch (e) {
      console.warn('[SW] Registration failed:', e);
    }
  });
}
