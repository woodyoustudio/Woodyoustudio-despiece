import { useEffect, useState } from 'preact/hooks';
import { projects as api } from '../lib/store';
import type { Project } from '../lib/types';
import { errMsg, t } from '../lib/i18n';

const today = () => new Date().toISOString().slice(0, 10);
const fmt = (d: string) => d.split('-').reverse().join('/');

export function Projects() {
  const [list, setList] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [client, setClient] = useState('');
  const [date, setDate] = useState(today());

  async function reload() {
    try { setList(await api.list()); setError(''); } catch (e) { setError(errMsg(e)); }
    setLoading(false);
  }
  useEffect(() => { reload(); }, []);

  async function create(e: Event) {
    e.preventDefault();
    try {
      const p = await api.add({ name: name.trim(), client: client.trim(), project_date: date });
      location.hash = `#/p/${p.id}`;
    } catch (err) { setError(errMsg(err)); }
  }

  return (
    <>
      <h2>{t('Nuevo despiece')}</h2>
      <form class="card" onSubmit={create}>
        <label class="field">{t('Nombre del proyecto')}
          <input required value={name} placeholder={t('p. ej. Armario dormitorio')}
            onInput={(e) => setName((e.target as HTMLInputElement).value)} />
        </label>
        <div class="row">
          <label class="field">{t('Cliente')}
            <input value={client} onInput={(e) => setClient((e.target as HTMLInputElement).value)} />
          </label>
          <label class="field">{t('Fecha')}
            <input type="date" required value={date} onInput={(e) => setDate((e.target as HTMLInputElement).value)} />
          </label>
        </div>
        <button class="primary">{t('Crear despiece')}</button>
      </form>

      <h2>{t('Mis despieces')}</h2>
      {error && <p class="error">{error}</p>}
      {loading && <p class="muted">{t('Cargando…')}</p>}
      {!loading && list.length === 0 && <p class="muted">{t('Todavía no tienes ningún despiece.')}</p>}
      {list.map((p) => (
        <a class="card item" href={`#/p/${p.id}`} key={p.id}>
          <strong>{p.name}</strong>
          <span class="muted">{p.client || t('Sin cliente')} · {fmt(p.project_date)}</span>
        </a>
      ))}
    </>
  );
}
