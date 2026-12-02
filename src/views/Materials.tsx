import { useEffect, useState } from 'preact/hooks';
import { boards as boardsApi, edgings as edgingsApi } from '../lib/store';
import type { Board, Edging } from '../lib/types';
import { errMsg, t } from '../lib/i18n';
import { NumInput, TextInput } from './fields';

export function Materials() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [edgings, setEdgings] = useState<Edging[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function reload() {
    try {
      const [b, e] = await Promise.all([boardsApi.list(), edgingsApi.list()]);
      setBoards(b); setEdgings(e); setError('');
    } catch (err) { setError(errMsg(err)); }
    setLoading(false);
  }
  useEffect(() => { reload(); }, []);

  async function run(fn: () => Promise<unknown>) {
    try { await fn(); await reload(); } catch (err) { setError(errMsg(err)); }
  }

  return (
    <>
      <h2>{t('Tableros')}</h2>
      <p class="muted">{t('Medidas en mm. Precio por tablero, sin IVA.')}</p>
      {loading && <p class="muted">{t('Cargando…')}</p>}
      {error && <p class="error">{error}</p>}
      {boards.map((b) => (
        <div class="card" key={b.id}>
          <TextInput label={t('Material')} value={b.material} onSave={(v) => run(() => boardsApi.update(b.id, { material: v }))} />
          <div class="row">
            <NumInput min={0.1} label={t('Grosor')} value={b.thickness_mm} onSave={(n) => run(() => boardsApi.update(b.id, { thickness_mm: n }))} />
            <NumInput min={1} label={t('Largo')} value={b.length_mm} onSave={(n) => run(() => boardsApi.update(b.id, { length_mm: n }))} />
            <NumInput min={1} label={t('Ancho')} value={b.width_mm} onSave={(n) => run(() => boardsApi.update(b.id, { width_mm: n }))} />
            <NumInput label={t('Precio €')} value={b.price} onSave={(n) => run(() => boardsApi.update(b.id, { price: n }))} />
          </div>
          <button class="danger" onClick={() => confirm(t('¿Borrar {name}?', { name: `${b.material} ${b.thickness_mm} mm` })) && run(() => boardsApi.remove(b.id))}>{t('Borrar')}</button>
        </div>
      ))}
      <button class="primary" onClick={() => run(() => boardsApi.add({ material: t('Nuevo tablero'), thickness_mm: 16, length_mm: 2440, width_mm: 1220, price: 0 }))}>
        {t('+ Añadir tablero')}
      </button>

      <h2>{t('Cantos')}</h2>
      <p class="muted">{t('Precio por metro lineal, sin IVA.')}</p>
      {edgings.map((e) => (
        <div class="card" key={e.id}>
          <div class="row">
            <TextInput label={t('Tipo de canto')} value={e.name} onSave={(v) => run(() => edgingsApi.update(e.id, { name: v }))} />
            <NumInput label={t('€ / metro')} value={e.price_per_m} onSave={(n) => run(() => edgingsApi.update(e.id, { price_per_m: n }))} />
          </div>
          <NumInput label={t('Metros por rollo (opcional)')} value={e.roll_length_m ?? 0} onSave={(n) => run(() => edgingsApi.update(e.id, { roll_length_m: n > 0 ? n : null }))} />
          <button class="danger" onClick={() => confirm(t('¿Borrar {name}?', { name: e.name })) && run(() => edgingsApi.remove(e.id))}>{t('Borrar')}</button>
        </div>
      ))}
      <button class="primary" onClick={() => run(() => edgingsApi.add({ name: t('Nuevo canto'), price_per_m: 0, roll_length_m: null }))}>
        {t('+ Añadir canto')}
      </button>
    </>
  );
}
