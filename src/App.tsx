import { useEffect, useState } from 'preact/hooks';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { Login } from './views/Login';
import { Materials } from './views/Materials';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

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

  return (
    <div class="shell">
      <header class="top">
        <strong>Despiece · Woodyou Studio</strong>
        <button class="link" onClick={() => supabase.auth.signOut()}>Salir</button>
      </header>
      <main>
        <Materials />
      </main>
    </div>
  );
}
