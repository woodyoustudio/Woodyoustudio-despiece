import { useEffect, useState } from 'preact/hooks';
import { boards as boardsApi, edgings as edgingsApi } from '../lib/store';
import type { Board, Edging } from '../lib/types';

const num = (v: string) => (v === '' ? 0 : Number(v.replace(',', '.')));

function NumInput(props: { value: number; onSave: (n: number) => void; step?: string; label: string }) {
  return (
    <label class="field">{props.label}
      <input type="text" inputMode="decimal" defaultValue={String(props.value)}
        onBlur={(e) => {
          const n = num((e.target as HTMLInputElement).value);
          if (!Number.isNaN(n) && n !== props.value) props.onSave(n);
        }} />
    </label>
  );
}

function TextInput(props: { value: string; onSave: (s: string) => void; label: string }) {
  return (
    <label class="field">{props.label}
      <input type="text" defaultValue={props.value}
        onBlur={(e) => {
          const s = (e.target as HTMLInputElement).value.trim();
          if (s && s !== props.value) props.onSave(s);
        }} />
    </label>
  );
}

export function Materials() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [edgings, setEdgings] = useState<Edging[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function reload() {
    try {
      const [b, e] = await Promise.all([boardsApi.list(), edgingsApi.list()]);
      setBoards(b); setEdgings(e); setError('');
    } catch (err) { setError((err as Error).message); }
    setLoading(false);
  }
  useEffect(() => { reload(); }, []);

  async function run(fn: () => Promise<unknown>) {
    try { await fn(); await reload(); } catch (err) { setError((err as Error).message); }
  }

  return (
    <>
      <h2>Tableros</h2>
      <p class="muted">Medidas en mm. Precio por tablero, sin IVA.</p>
      {loading && <p class="muted">Cargando…</p>}
      {error && <p class="error">{error}</p>}
      {boards.map((b) => (
        <div class="card" key={b.id}>
          <TextInput label="Material" value={b.material} onSave={(v) => run(() => boardsApi.update(b.id, { material: v }))} />
          <div class="row">
            <NumInput label="Grosor" value={b.thickness_mm} onSave={(n) => run(() => boardsApi.update(b.id, { thickness_mm: n }))} />
            <NumInput label="Largo" value={b.length_mm} onSave={(n) => run(() => boardsApi.update(b.id, { length_mm: n }))} />
            <NumInput label="Ancho" value={b.width_mm} onSave={(n) => run(() => boardsApi.update(b.id, { width_mm: n }))} />
            <NumInput label="Precio €" value={b.price} onSave={(n) => run(() => boardsApi.update(b.id, { price: n }))} />
          </div>
          <button class="danger" onClick={() => confirm(`¿Borrar ${b.material} ${b.thickness_mm} mm?`) && run(() => boardsApi.remove(b.id))}>Borrar</button>
        </div>
      ))}
      <button class="primary" onClick={() => run(() => boardsApi.add({ material: 'Nuevo tablero', thickness_mm: 16, length_mm: 2440, width_mm: 1220, price: 0 }))}>
        + Añadir tablero
      </button>

      <h2>Cantos</h2>
      <p class="muted">Precio por metro lineal, sin IVA.</p>
      {edgings.map((e) => (
        <div class="card" key={e.id}>
          <div class="row">
            <TextInput label="Tipo de canto" value={e.name} onSave={(v) => run(() => edgingsApi.update(e.id, { name: v }))} />
            <NumInput label="€ / metro" value={e.price_per_m} onSave={(n) => run(() => edgingsApi.update(e.id, { price_per_m: n }))} />
          </div>
          <button class="danger" onClick={() => confirm(`¿Borrar ${e.name}?`) && run(() => edgingsApi.remove(e.id))}>Borrar</button>
        </div>
      ))}
      <button class="primary" onClick={() => run(() => edgingsApi.add({ name: 'Nuevo canto', price_per_m: 0 }))}>
        + Añadir canto
      </button>
    </>
  );
}
