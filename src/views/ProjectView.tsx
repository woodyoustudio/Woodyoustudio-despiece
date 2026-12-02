import { useEffect, useState } from 'preact/hooks';
import { boards as boardsApi, edgings as edgingsApi, pieces as piecesApi, projects as projectsApi } from '../lib/store';
import { edgeTotals, materialTotals, pieceEdgeMeters } from '../lib/calc';
import { optimize } from '../lib/optimizer';
import { cutSequence } from '../lib/cuts';
import { compareFormats } from '../lib/compare';
import { CutDiagram } from './CutDiagram';
import type { BoardLayout } from '../lib/optimizer';
import type { Board, Edging, Piece, Project } from '../lib/types';
import { NumInput, TextInput } from './fields';

const fmt = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtM = fmt;

const EDGE_SIDES: ['edge_l1' | 'edge_l2' | 'edge_w1' | 'edge_w2', string][] = [
  ['edge_l1', 'Largo 1'],
  ['edge_l2', 'Largo 2'],
  ['edge_w1', 'Corto 1'],
  ['edge_w2', 'Corto 2'],
];

function hashText(t: string) {
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Lista de cortes en orden de un tablero (plegable), con casilla "hecho" en cada corte.
 *  Las marcas se guardan en este aparato (sirven también sin internet). Si cambias las piezas, se reinician. */
export function CutList({ board, layout, kerf, trim, projectId }: { board: Board; layout: BoardLayout; kerf: number; trim: number; projectId: string }) {
  const steps = cutSequence(layout, board, { kerf, trim });
  const storageKey = steps ? `despiece-done:${projectId}:${layout.boardId}-${layout.index}:${hashText(steps.map((x) => x.text).join('|'))}` : '';
  const [done, setDone] = useState<number[]>([]);

  useEffect(() => {
    if (!storageKey) return;
    try { setDone(JSON.parse(localStorage.getItem(storageKey) ?? '[]')); } catch { setDone([]); }
  }, [storageKey]);

  if (!steps) return null;
  const toggle = (n: number) => {
    const next = done.includes(n) ? done.filter((x) => x !== n) : [...done, n];
    setDone(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* sin espacio: no pasa nada */ }
  };
  const doneCount = steps.filter((st) => done.includes(st.n)).length;

  return (
    <details class="cutlist">
      <summary>Lista de cortes ({doneCount}/{steps.length} hechos)</summary>
      <ol>
        {steps.map((st) => (
          <li key={st.n} class={done.includes(st.n) ? 'done' : ''}>
            <label class="stepcheck">
              <input type="checkbox" checked={done.includes(st.n)} onChange={() => toggle(st.n)} />
              <span>{st.text}</span>
            </label>
          </li>
        ))}
      </ol>
      {doneCount > 0 && <button class="link" onClick={() => { setDone([]); try { localStorage.removeItem(storageKey); } catch { /* nada */ } }}>Desmarcar todo</button>}
    </details>
  );
}

/** Texto del pedido para el proveedor: tableros enteros y metros de canto (redondeados hacia arriba). */
function buildOrder(name: string, mats: ReturnType<typeof materialTotals>, totals: ReturnType<typeof edgeTotals>, boards: Board[], edgings: Edging[]) {
  const lines: string[] = [];
  const boardLines = mats.flatMap((m) => {
    const b = boards.find((x) => x.id === m.boardId);
    return b ? [`- ${m.boardsNeeded} × ${b.material} ${b.thickness_mm} mm (${b.length_mm}×${b.width_mm})`] : [];
  });
  const edgeLines = totals.flatMap((t) => {
    const g = edgings.find((x) => x.id === t.edgingId);
    return g ? [`- ${g.name}: ${Math.ceil(t.withMargin - 1e-9)} m`] : [];
  });
  if (boardLines.length) lines.push('Tableros:', ...boardLines);
  if (edgeLines.length) lines.push(...(lines.length ? [''] : []), 'Cantos:', ...edgeLines);
  return { empty: lines.length === 0, text: [`Pedido · ${name}`, '', ...lines].join('\n') };
}

export const boardLabel = (b: Board) => `${b.material} ${b.thickness_mm} mm`;

export function ProjectView({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [list, setList] = useState<Piece[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [edgings, setEdgings] = useState<Edging[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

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
  const opt = optimize(list, boards, { kerf: project.kerf_mm, trim: project.trim_mm });
  const mats = materialTotals(list, boards, project.waste_pct, opt.countByBoard);
  const formatGroups = compareFormats(list, boards, { kerf: project.kerf_mm, trim: project.trim_mm, discountPct: project.discount_pct });
  const orderText = buildOrder(project.name, mats, totals, boards, edgings);
  const boardsCost = mats.reduce((n, m) => n + m.cost, 0);
  const edgeCost = totals.reduce((n, t) => n + t.withMargin * (edgings.find((g) => g.id === t.edgingId)?.price_per_m ?? 0), 0);

  return (
    <>
      <div class="barrow">
        <a class="back" href="#/">← Mis despieces</a>
        <div class="btns">
          <a class="btnlink" href={`#/p/${id}/etiquetas`}>Etiquetas</a>
          <a class="btnlink" href={`#/p/${id}/imprimir`}>Imprimir / PDF</a>
        </div>
      </div>
      <div class="card">
        <TextInput label="Nombre del proyecto" value={project.name} onSave={(v) => run(() => projectsApi.update(id, { name: v }))} />
        <div class="row">
          <TextInput label="Cliente" allowEmpty value={project.client} onSave={(v) => run(() => projectsApi.update(id, { client: v }))} />
          <TextInput label="Fecha" type="date" value={project.project_date} onSave={(v) => run(() => projectsApi.update(id, { project_date: v }))} />
        </div>
        <div class="row">
          <NumInput label="Desperdicio de tablero (%)" value={project.waste_pct} onSave={(n) => run(() => projectsApi.update(id, { waste_pct: n }))} />
          <NumInput label="Sobrante de canto (%)" value={project.edge_margin_pct} onSave={(n) => run(() => projectsApi.update(id, { edge_margin_pct: n }))} />
        </div>
        <div class="row">
          <NumInput label="Disco de corte (mm)" value={project.kerf_mm} onSave={(n) => run(() => projectsApi.update(id, { kerf_mm: n }))} />
          <NumInput label="Refilado por lado (mm)" value={project.trim_mm} onSave={(n) => run(() => projectsApi.update(id, { trim_mm: n }))} />
        </div>
        <NumInput max={99.9} label="Descuento sobre tarifa (%)" value={project.discount_pct} onSave={(n) => run(() => projectsApi.update(id, { discount_pct: n }))} />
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

      <h2>Resultado</h2>
      <div class="card">
        <p class="sub2">Material</p>
        {mats.length === 0 && <p class="muted">Añade piezas para ver el resultado.</p>}
        {mats.map((m) => {
          const b = boards.find((x) => x.id === m.boardId);
          return (
            <div class="res" key={m.boardId ?? 'none'}>
              {b ? (
                <>
                  <strong>{boardLabel(b)}</strong>
                  <div class="kv"><span>Piezas</span><span>{fmt(m.areaM2)} m²</span></div>
                  <div class="kv"><span>Con {project.waste_pct}% de desperdicio</span><span>{fmt(m.areaWithWaste)} m²</span></div>
                  <div class="kv"><span>Tableros ({b.length_mm}×{b.width_mm})</span><span><strong>{m.boardsNeeded}</strong></span></div>
                  <div class="kv"><span>Estimación solo por superficie</span><span>{m.boardsEstimated}</span></div>
                  <div class="kv"><span>Coste ({fmt(b.price)} € / tablero)</span><span><strong>{fmt(m.cost)} €</strong></span></div>
                </>
              ) : (
                <>
                  <strong class="error">Sin material elegido</strong>
                  <div class="kv"><span>Piezas</span><span>{fmt(m.areaM2)} m²</span></div>
                </>
              )}
            </div>
          );
        })}

        <p class="sub2">Cantos</p>
        {totals.length === 0 && <p class="muted">Ninguna pieza lleva canto.</p>}
        {totals.map((t) => {
          const g = edgings.find((x) => x.id === t.edgingId);
          return (
            <div class="res" key={t.edgingId ?? 'none'}>
              {g ? <strong>{g.name}</strong> : <strong class="error">Sin tipo de canto elegido</strong>}
              <div class="kv"><span>Exacto</span><span>{fmt(t.net)} m</span></div>
              <div class="kv"><span>Con {project.edge_margin_pct}% de sobrante</span><span><strong>{fmt(t.withMargin)} m</strong></span></div>
              {g && <div class="kv"><span>Coste ({fmt(g.price_per_m)} € / m)</span><span><strong>{fmt(t.withMargin * g.price_per_m)} €</strong></span></div>}
            </div>
          );
        })}

        <div class="total">
          <div class="kv"><span>Tableros (tarifa)</span><span>{fmt(boardsCost)} €</span></div>
          <div class="kv"><span>Cantos (tarifa)</span><span>{fmt(edgeCost)} €</span></div>
          {project.discount_pct > 0 && (
            <div class="kv"><span>Descuento {fmt(project.discount_pct)} %</span><span>−{fmt((boardsCost + edgeCost) * project.discount_pct / 100)} €</span></div>
          )}
          <div class="kv big"><span>Total material (sin IVA)</span><span>{fmt((boardsCost + edgeCost) * (1 - project.discount_pct / 100))} €</span></div>
        </div>
        <p class="muted">Tableros calculados colocando las piezas (disco {project.kerf_mm} mm, refilado {project.trim_mm} mm por lado). El desperdicio (%) solo se usa en la estimación por superficie.</p>
      </div>

      {formatGroups.length > 0 && (
        <>
          <h2>Formatos de tablero</h2>
          {formatGroups.map((g) => (
            <div class="card" key={g.key}>
              <strong>{g.label}</strong>
              <table class="sum fmt">
                <thead><tr><th>Formato</th><th class="r">Tableros</th><th class="r">Coste</th><th class="r">Aprov.</th></tr></thead>
                <tbody>
                  {g.options.map((o) => (
                    <tr key={o.board.id} class={g.best?.board.id === o.board.id ? 'best' : ''}>
                      <td>{o.board.length_mm}×{o.board.width_mm}{g.usedBoardIds.includes(o.board.id) ? ' (en uso)' : ''}</td>
                      {o.unfit > 0
                        ? <td class="r error" colSpan={3}>{o.unfit === 1 ? 'Una pieza no cabe' : `${o.unfit} piezas no caben`}</td>
                        : <><td class="r">{o.count}</td><td class="r">{o.board.price > 0 ? `${fmt(o.cost)} €` : 'sin precio'}</td><td class="r">{Math.round(o.utilization * 100)} %</td></>}
                    </tr>
                  ))}
                </tbody>
              </table>
              {g.best && !(g.usedBoardIds.length === 1 && g.usedBoardIds[0] === g.best.board.id) && (
                <>
                  <p class="muted">
                    {g.best.cost < g.currentCost - 0.005
                      ? `Con ${g.best.board.length_mm}×${g.best.board.width_mm} ahorras ${fmt(g.currentCost - g.best.cost)} € (${fmt(g.currentCost)} → ${fmt(g.best.cost)} €).`
                      : `El formato más barato es ${g.best.board.length_mm}×${g.best.board.width_mm} (${fmt(g.best.cost)} €).`}
                  </p>
                  <button onClick={() => confirm(`¿Pasar todas las piezas de ${g.label} al formato ${g.best!.board.length_mm}×${g.best!.board.width_mm}?`) &&
                    run(() => piecesApi.setBoard(id, g.boardIds, g.best!.board.id))}>
                    Usar {g.best.board.length_mm}×{g.best.board.width_mm}
                  </button>
                </>
              )}
              {g.best && g.usedBoardIds.length === 1 && g.usedBoardIds[0] === g.best.board.id && (
                <p class="muted">Ya usas el formato más barato.</p>
              )}
              {!g.best && <p class="muted">Pon precio a los formatos en «Materiales» para saber cuál compensa.</p>}
            </div>
          ))}
        </>
      )}

      <h2>Pedido</h2>
      <div class="card">
        {orderText.empty
          ? <p class="muted">Añade piezas con material para preparar el pedido.</p>
          : (
            <>
              <pre class="order">{orderText.text}</pre>
              <div class="actions">
                <button onClick={async () => {
                  try { await navigator.clipboard.writeText(orderText.text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError('No se pudo copiar.'); }
                }}>{copied ? '¡Copiado!' : 'Copiar'}</button>
                <a class="btnlink wa" href={`https://wa.me/?text=${encodeURIComponent(orderText.text)}`} target="_blank" rel="noopener">WhatsApp</a>
              </div>
            </>
          )}
      </div>

      <h2>Cortes por tablero</h2>
      {opt.unplaced.map((u) => (
        <p class="error" key={u.num}>Pieza {u.num}{u.name ? ` (${u.name})` : ''}: {u.reason}. No se ha colocado.</p>
      ))}
      {opt.layouts.length === 0 && <p class="muted">Añade piezas con material para ver los tableros.</p>}
      <div class="diags">
        {opt.layouts.map((l) => {
          const b = boards.find((x) => x.id === l.boardId)!;
          return (
            <div class="card diag" key={`${l.boardId}-${l.index}`}>
              <p class="diag-title"><strong>{boardLabel(b)} · tablero {l.index}</strong><br />
                <span class="muted">{l.placements.length} piezas · aprovechado {Math.round(l.utilization * 100)} %</span></p>
              <CutDiagram board={b} layout={l} trim={project.trim_mm} uid={`${l.boardId}-${l.index}`} />
              <CutList board={b} layout={l} kerf={project.kerf_mm} trim={project.trim_mm} projectId={id} />
            </div>
          );
        })}
      </div>
      {opt.layouts.length > 0 && (
        <p class="muted">El tablero se dibuja en vertical y las líneas onduladas son la veta (a lo largo del tablero, de arriba abajo). Las piezas lisas no llevan veta; ↻ = girada. El número es el de la pieza en la lista. La línea de puntos marca el refilado.</p>
      )}

      <button class="wide dup" onClick={() => run(async () => {
        const copy = await projectsApi.duplicate(id);
        location.hash = `#/p/${copy.id}`;
      })}>
        Duplicar este despiece
      </button>

      <button class="danger wide" onClick={() => confirm(`¿Borrar el despiece «${project.name}» y todas sus piezas?`) &&
        run(async () => { await projectsApi.remove(id); location.hash = '#/'; })}>
        Borrar este despiece
      </button>
    </>
  );
}
