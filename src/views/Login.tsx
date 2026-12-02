import { useState } from 'preact/hooks';
import { supabase } from '../lib/supabase';
import { t } from '../lib/i18n';
import { LangSwitch } from './LangSwitch';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: Event) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(t('Correo o contraseña incorrectos.'));
    setBusy(false);
  }

  return (
    <form class="card login" onSubmit={submit}>
      <div class="login-lang"><LangSwitch /></div>
      <h1>{t('Despiece')}</h1>
      <p class="muted">Woodyou Studio</p>
      <label>{t('Correo')}
        <input type="email" required autoComplete="username" value={email}
          onInput={(e) => setEmail((e.target as HTMLInputElement).value)} />
      </label>
      <label>{t('Contraseña')}
        <input type="password" required autoComplete="current-password" value={password}
          onInput={(e) => setPassword((e.target as HTMLInputElement).value)} />
      </label>
      {error && <p class="error">{error}</p>}
      <button class="primary" disabled={busy}>{busy ? t('Entrando…') : t('Entrar')}</button>
    </form>
  );
}
