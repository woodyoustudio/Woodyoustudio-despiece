import { useEffect, useState } from 'preact/hooks';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { clearCache } from './lib/store';
import { Login } from './views/Login';
import { Materials } from './views/Materials';
import { Projects } from './views/Projects';
import { ProjectView } from './views/ProjectView';
import { PrintView } from './views/PrintView';

function useHash() {
  const [hash, setHash] = useState(location.hash || '#/');
  useEffect(() => {
    const on = () => { setHash(location.hash || '#/'); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

// ¿Hay una sesión guardada en este aparato? Permite abrir la app en modo lectura sin internet,
// aunque la sesión haya caducado y no se pueda renovar sin conexión.
function hasStoredSession(): boolean {
  try {
    return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k));
  } catch { return false; }
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const hash = useHash();
  const online = useOnline();

  useEffect(() => {
    // Sin internet, renovar una sesión caducada reintenta durante mucho rato: no se espera.
    const giveUp = navigator.onLine ? undefined : setTimeout(() => setReady(true), 800);
    supabase.auth.getSession().then(({ data }) => {
      clearTimeout(giveUp);
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Al volver la conexión sin sesión activa, se recarga para renovarla.
  useEffect(() => {
    if (online && ready && !session && hasStoredSession()) location.reload();
  }, [online]);

  if (!ready) return <p class="center muted">Cargando…</p>;
  const offlineReadOnly = !session && !online && hasStoredSession();
  if (!session && !offlineReadOnly) return <Login />;

  const print = hash.match(/^#\/p\/([^/]+)\/imprimir$/);
  const project = hash.match(/^#\/p\/([^/]+)$/);
  const inMaterials = hash.startsWith('#/materiales');

  if (print) return <div class="shell"><PrintView id={print[1]} /></div>;

  return (
    <div class="shell">
      <header class="top">
        <strong>Despiece · Woodyou Studio</strong>
        <button class="link" onClick={async () => { clearCache(); await supabase.auth.signOut(); }}>Salir</button>
      </header>
      {!online && <p class="offline">Sin conexión · solo puedes consultar lo último que abriste. No se guardan cambios.</p>}
      <nav class="tabs">
        <a href="#/" class={!inMaterials ? 'on' : ''}>Despieces</a>
        <a href="#/materiales" class={inMaterials ? 'on' : ''}>Materiales</a>
      </nav>
      <main>
        {inMaterials ? <Materials /> : project ? <ProjectView id={project[1]} /> : <Projects />}
      </main>
    </div>
  );
}
