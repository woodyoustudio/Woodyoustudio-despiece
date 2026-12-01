import { useEffect, useState } from 'preact/hooks';
import { boards as boardsApi, pieces as piecesApi, projects as projectsApi } from '../lib/store';
import type { Board, Piece, Project } from '../lib/types';
import { NumInput, TextInput } from './fields';

export const boardLabel = (b: Board) => `${b.material} ${b.thickness_mm} mm`;

export function ProjectView({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [list, setList] = useState<Piece[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function reload() {
    try {
      const [p, pcs, bs] = await Promise.all([projectsApi.get(id), piecesApi.list(id), boardsApi.list()]);
      setProject(p); setList(pcs); setBoards(bs); setError('');
    } catch (e) { setError((e as Error).message); }
    setLoading(false);
  }
  useEffect(() => { reload(); }, [id]);

  async function run(fn: () => Promise<unknown>) {
    try { await fn(); await reload(); } catch (e) { setError((e as Error).message); }
  }

  const upd = (pc: Piece, patch: Partial<Piece>) => run(() => piecesApi.update(pc.id, id, patch));

  const addPiece = () => run(() => {
    const last = list[list.length - 1];
    return piecesApi.add({
      project_id: id,
      position: list.length ? Math.max(...list.map((p) => p.position)) + 1 : 0,
      name: '',
      length_mm: last?.length_mm ?? 600,
      width_mm: last?.width_mm ?? 300,
      qty: 1,
      board_id: last?.board_id ?? boards[0]?.id ?? null,
    });
  });

  const duplicatePiece = (pc: Piece) => run(() => {
    const { id: _id, ...rest } = pc;
    return piecesApi.add({ ...rest, position: Math.max(...list.map((p) => p.position)) + 1 });
  });

  if (loading) return <p class="muted">Cargando…</p>;
  if (!project) return <p class="error">{error || 'No se encuentra el despiece.'}</p>;

  const totalPieces = list.reduce((n, p) => n + p.qty, 0);

  return (
    <>
      <a class="back" href="#/">← Mis despieces</a>
      <div class="card">
        <TextInput label="Nombre del proyecto" value={project.name} onSave={(v) => run(() => projectsApi.update(id, { name: v }))} />
        <div class="row">
          <TextInput label="Cliente" allowEmpty value={project.client} onSave={(v) => run(() => projectsApi.update(id, { client: v }))} />
          <TextInput label="Fecha" type="date" value={project.project_date} onSave={(v) => run(() => projectsApi.update(id, { project_date: v }))} />
        </div>
      </div>

      <h2>Piezas <span class="muted">({totalPieces} en total)</span></h2>
      {error && <p class="error">{error}</p>}
      {boards.length === 0 && <p class="error">Primero añade algún tablero en «Materiales».</p>}

      {list.map((pc, i) => (
        <div class="card" key={pc.id}>
          <div class="piece-head"><span class="muted">Pieza {i + 1}</span></div>
          <TextInput label="Nombre (lateral, estante…)" allowEmpty value={pc.name} onSave={(v) => upd(pc, { name: v })} />
          <div class="row">
            <NumInput min={1} label="Largo (mm)" value={pc.length_mm} onSave={(n) => upd(pc, { length_mm: n })} />
            <NumInput min={1} label="Ancho (mm)" value={pc.width_mm} onSave={(n) => upd(pc, { width_mm: n })} />
            <NumInput min={1} int label="Cantidad" value={pc.qty} onSave={(n) => upd(pc, { qty: n })} />
          </div>
          <label class="field">Material y grosor
            <select value={pc.board_id ?? ''} onChange={(e) => upd(pc, { board_id: (e.target as HTMLSelectElement).value || null })}>
              <option value="">— Sin material —</option>
              {boards.map((b) => <option value={b.id} key={b.id}>{boardLabel(b)}</option>)}
            </select>
          </label>
          <label class="check">
            <input type="checkbox" checked={pc.grain} onChange={(e) => upd(pc, { grain: (e.target as HTMLInputElement).checked })} />
            Lleva veta (no se puede girar)
          </label>
          <div class="actions">
            <button onClick={() => duplicatePiece(pc)}>Duplicar</button>
            <button class="danger" onClick={() => confirm('¿Borrar esta pieza?') && run(() => piecesApi.remove(pc.id, id))}>Borrar</button>
          </div>
        </div>
      ))}
      <button class="primary" onClick={addPiece}>+ Añadir pieza</button>

      <button class="danger wide" onClick={() => confirm(`¿Borrar el despiece «${project.name}» y todas sus piezas?`) &&
        run(async () => { await projectsApi.remove(id); location.hash = '#/'; })}>
        Borrar este despiece
      </button>
    </>
  );
}
