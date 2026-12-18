/* SimuTAC · versión web instalable (PWA): funcionamiento sin conexión y botón «Instalar SimuTAC».
 * Solo actúa cuando la aplicación se abre desde un servidor web (http/https); en la versión de escritorio no hace nada. */
(function () {
  if (!/^https?:$/.test(location.protocol) || !('serviceWorker' in navigator)) return;
  const toast = (msg) => (window.ST && ST.toast ? ST.toast(msg, 'info') : null);

  // 1) Copia local de la aplicación para usarla sin conexión
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing; if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Hay una versión nueva de SimuTAC: se aplicará la próxima vez que la abras.');
        });
      });
    }).catch((e) => console.warn('SimuTAC: no se pudo activar el modo sin conexión', e));
  });

  // 2) Botón «Instalar SimuTAC» (Chrome y Edge lo ofrecen cuando la aplicación es instalable)
  let deferred = null;
  const btn = document.createElement('button');
  btn.className = 'btn small pwa-install'; btn.type = 'button'; btn.hidden = true;
  btn.title = 'Añade SimuTAC al menú Inicio y al escritorio como una aplicación; funciona sin conexión.';
  btn.textContent = '⤓ Instalar SimuTAC';
  btn.addEventListener('click', async () => {
    if (!deferred) return; btn.hidden = true;
    deferred.prompt(); const r = await deferred.userChoice; deferred = null;
    if (r && r.outcome === 'accepted') toast('SimuTAC se ha instalado: lo encontrarás en el menú Inicio.');
  });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; btn.hidden = false; if (!btn.isConnected) document.body.append(btn); });
  window.addEventListener('appinstalled', () => { deferred = null; btn.hidden = true; });
})();
