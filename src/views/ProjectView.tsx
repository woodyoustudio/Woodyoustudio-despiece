import { useEffect, useState } from 'preact/hooks';
import { boards as boardsApi, edgings as edgingsApi, pieces as piecesApi, projects as projectsApi } from '../lib/store';
import { edgeTotals, pieceEdgeMeters } from '../lib/calc';
import type { Board, Edging, Piece, Project } from '../lib/types';
import { NumInput, TextInput } from './fields';

const fmtM = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const EDGE_SIDES: ['edge_l1' | 'edge_l2' | 'edge_w1' | 'edge_w2', string][] = [
  ['edge_l1', 'Largo 1'],
  ['edge_l2', 'Largo 2'],
  ['edge_w1', 'Corto 1'],
  ['edge_w2', 'Corto 2'],
];

export const boardLabel = (b: Board) => `${b.material} ${b.thickness_mm} mm`;

export function ProjectView({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [list, setList] = useState<Piece[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [edgings, setEdgings] = useState<Edging[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function reload() {
    try {
      const [p, pcs, bs, eds] = await Promise.all([projectsApi.get(id), piecesApi.list(id), boardsApi.list(), edgingsApi.list()]);
      setProject(p); setList(pcs); setBoards(bs); setEdgings(eds); setError('');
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
      edging_id: last?.edging_id ?? edgings[0]?.id ?? null,
    });
  });

  const duplicatePiece = (pc: Piece) => run(() => {
    const { id: _id, ...rest } = pc;
    return piecesApi.add({ ...rest, position: Math.max(...list.map((p) => p.position)) + 1 });
  });

  if (loading) return <p class="muted">Cargando…</p>;
  if (!project) return <p class="error">{error || 'No se encuentra el despiece.'}</p>;

  const totalPieces = list.reduce((n, p) => n + p.qty, 0);
  const totals = edgeTotals(list, project.edge_margin_pct);

  return (
    <>
      <a class="back" href="#/">← Mis despieces</a>
      <div class="card">
        <TextInput label="Nombre del proyecto" value={project.name} onSave={(v) => run(() => projectsApi.update(id, { name: v }))} />
        <div class="row">
          <TextInput label="Cliente" allowEmpty value={project.client} onSave={(v) => run(() => projectsApi.update(id, { client: v }))} />
          <TextInput label="Fecha" type="date" value={project.project_date} onSave={(v) => run(() => projectsApi.update(id, { project_date: v }))} />
        </div>
        <NumInput label="Sobrante de canto (%)" value={project.edge_margin_pct} onSave={(n) => run(() => projectsApi.update(id, { edge_margin_pct: n }))} />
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
          <p class="muted sub">Cantos (marca los lados que llevan canto)</p>
          <div class="edges">
            {EDGE_SIDES.map(([key, label]) => (
              <label class="check" key={key}>
                <input type="checkbox" checked={pc[key]} onChange={(e) => upd(pc, { [key]: (e.target as HTMLInputElement).checked })} />
                {label}
              </label>
            ))}
          </div>
          {pieceEdgeMeters(pc) > 0 && (
            <label class="field">Tipo de canto
              <select value={pc.edging_id ?? ''} onChange={(e) => upd(pc, { edging_id: (e.target as HTMLSelectElement).value || null })}>
                <option value="">— Elige el canto —</option>
                {edgings.map((g) => <option value={g.id} key={g.id}>{g.name}</option>)}
              </select>
            </label>
          )}
          {pieceEdgeMeters(pc) > 0 && (
            <p class="muted">Canto de esta pieza: {fmtM(pieceEdgeMeters(pc) * pc.qty)} m{pc.qty > 1 ? ` (${pc.qty} uds.)` : ''}</p>
          )}
          <div class="actions">
            <button onClick={() => duplicatePiece(pc)}>Duplicar</button>
            <button class="danger" onClick={() => confirm('¿Borrar esta pieza?') && run(() => piecesApi.remove(pc.id, id))}>Borrar</button>
          </div>
        </div>
      ))}
      <button class="primary" onClick={addPiece}>+ Añadir pieza</button>

      <h2>Cantos</h2>
      {totals.length === 0 && <p class="muted">Ninguna pieza lleva canto.</p>}
      {totals.length > 0 && (
        <div class="card">
          <table class="sum">
            <thead><tr><th>Canto</th><th>Exacto</th><th>Con {project.edge_margin_pct}% extra</th></tr></thead>
            <tbody>
              {totals.map((t) => (
                <tr key={t.edgingId ?? 'none'}>
                  <td>{t.edgingId ? (edgings.find((g) => g.id === t.edgingId)?.name ?? '—') : <span class="error">Sin tipo elegido</span>}</td>
                  <td>{fmtM(t.net)} m</td>
                  <td><strong>{fmtM(t.withMargin)} m</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <button class="danger wide" onClick={() => confirm(`¿Borrar el despiece «${project.name}» y todas sus piezas?`) &&
        run(async () => { await projectsApi.remove(id); location.hash = '#/'; })}>
        Borrar este despiece
      </button>
    </>
  );
}
