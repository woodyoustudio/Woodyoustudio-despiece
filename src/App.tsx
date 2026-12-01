import { useEffect, useState } from 'preact/hooks';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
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

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const hash = useHash();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!ready) return <p class="center muted">Cargando…</p>;
  if (!session) return <Login />;

  const print = hash.match(/^#\/p\/([^/]+)\/imprimir$/);
  const project = hash.match(/^#\/p\/([^/]+)$/);
  const inMaterials = hash.startsWith('#/materiales');

  if (print) return <div class="shell"><PrintView id={print[1]} /></div>;

  return (
    <div class="shell">
      <header class="top">
        <strong>Despiece · Woodyou Studio</strong>
        <button class="link" onClick={() => supabase.auth.signOut()}>Salir</button>
      </header>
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
