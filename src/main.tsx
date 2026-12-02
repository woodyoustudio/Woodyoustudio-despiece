import { render } from 'preact';
import { App } from './App';
import './style.css';

render(<App />, document.getElementById('app')!);

// Permite abrir la app sin internet: guarda en el aparato el código de la app.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      const ready = await navigator.serviceWorker.ready;
      // Se guardan los archivos que esta visita ya ha descargado (la primera vez aún no los controlaba el service worker).
      const urls = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin));
      (ready.active ?? reg.active)?.postMessage({ type: 'cache-urls', urls: [location.origin + '/', ...urls] });
    } catch { /* sin service worker la app funciona igual, pero necesita internet */ }
  });
}
