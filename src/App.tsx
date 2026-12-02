import { useEffect, useState } from 'preact/hooks';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { clearCache } from './lib/store';
import { ping } from './lib/connection';
import { Login } from './views/Login';
import { Materials } from './views/Materials';
import { Projects } from './views/Projects';
import { ProjectView } from './views/ProjectView';
import { PrintView } from './views/PrintView';
import { LabelsView } from './views/LabelsView';
import { LangSwitch } from './views/LangSwitch';
import { t, useLang } from './lib/i18n';

function useHash() {
  const [hash, setHash] = useState(location.hash || '#/');
  useEffect(() => {
    const on = () => { setHash(location.hash || '#/'); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

// "Sin conexión" solo se muestra si una petición real a la base de datos falla.
function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const ok = navigator.onLine ? true : await ping();
      if (alive) setOnline(ok);
    };
    check();
    const onOnline = () => check();
    const onOffline = () => check();
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const timer = setInterval(() => { if (!navigator.onLine) check(); }, 10000); // por si vuelve sin avisar
    return () => { alive = false; clearInterval(timer); window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); };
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

// El idioma se aplica a toda la app: al cambiarlo, la app se vuelve a dibujar entera.
export function App() {
  const lang = useLang();
  return <AppInner key={lang} />;
}

function AppInner() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const hash = useHash();
  const online = useOnline();

  useEffect(() => {
    // Sin internet, renovar una sesión caducada reintenta durante mucho rato: no se espera.
    // Si la sesión tarda demasiado en comprobarse (servidor lento o sin respuesta), se enseña la pantalla de entrada
    // en lugar de quedarse en «Cargando…» para siempre; si la sesión llega después, la app aparece sola.
    const giveUp = setTimeout(() => setReady(true), navigator.onLine ? 8000 : 1500);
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

  if (!ready) return <p class="center muted">{t('Cargando…')}</p>;
  const offlineReadOnly = !session && !online && hasStoredSession();
  if (!session && !offlineReadOnly) return <Login />;

  const labels = hash.match(/^#\/p\/([^/]+)\/etiquetas$/);
  const print = hash.match(/^#\/p\/([^/]+)\/imprimir$/);
  const project = hash.match(/^#\/p\/([^/]+)$/);
  const inMaterials = hash.startsWith('#/materiales');

  if (labels) return <div class="shell"><LabelsView id={labels[1]} /></div>;
  if (print) return <div class="shell"><PrintView id={print[1]} /></div>;

  return (
    <div class="shell">
      <header class="top">
        <strong>{t('Despiece · Woodyou Studio')}</strong>
        <span class="hdr-right">
          <LangSwitch />
          <button class="link" onClick={async () => { clearCache(); await supabase.auth.signOut(); }}>{t('Salir')}</button>
        </span>
      </header>
      {!online && <p class="offline">{t('Sin conexión · solo puedes consultar lo último que abriste. No se guardan cambios.')}</p>}
      <nav class="tabs">
        <a href="#/" class={!inMaterials ? 'on' : ''}>{t('Despieces')}</a>
        <a href="#/materiales" class={inMaterials ? 'on' : ''}>{t('Materiales')}</a>
      </nav>
      <main>
        {inMaterials ? <Materials /> : project ? <ProjectView id={project[1]} /> : <Projects />}
      </main>
    </div>
  );
}
