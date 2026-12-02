import { useEffect, useState } from 'preact/hooks';
import { boards as boardsApi, edgings as edgingsApi, pieces as piecesApi, projects as projectsApi } from '../lib/store';
import { optimize } from '../lib/optimizer';
import type { Board, Edging, Piece, Project } from '../lib/types';
import { errMsg, t } from '../lib/i18n';

const n1 = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

// Dibujo pequeño de la pieza: L1 arriba, L2 abajo, C1 izquierda, C2 derecha. Línea gruesa = lleva canto.
function Mini({ p }: { p: Piece }) {
  const thick = 3.2;
  const thin = 0.8;
  const x0 = 8, y0 = 6, x1 = 112, y1 = 38;
  return (
    <svg viewBox="0 0 120 44" class="mini" aria-hidden="true">
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="#fff" stroke="#999" stroke-width={thin} />
      {p.grain && [0.25, 0.5, 0.75].map((f) => (
        <path key={f} d={`M${x0 + 4} ${y0 + (y1 - y0) * f} H${x1 - 4}`} stroke="#c9a96b" stroke-width="0.7" />
      ))}
      <line x1={x0} y1={y0} x2={x1} y2={y0} stroke="#000" stroke-width={p.edge_l1 ? thick : 0} />
      <line x1={x0} y1={y1} x2={x1} y2={y1} stroke="#000" stroke-width={p.edge_l2 ? thick : 0} />
      <line x1={x0} y1={y0} x2={x0} y2={y1} stroke="#000" stroke-width={p.edge_w1 ? thick : 0} />
      <line x1={x1} y1={y0} x2={x1} y2={y1} stroke="#000" stroke-width={p.edge_w2 ? thick : 0} />
    </svg>
  );
}

// Hoja de etiquetas: una por pieza (si hay 3 unidades, 3 etiquetas), para pegar al cortar.
export function LabelsView({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [edgings, setEdgings] = useState<Edging[]>([]);
  const [error, setError] = useState('');
  const [cols, setCols] = useState(3);

  useEffect(() => {
    Promise.all([projectsApi.get(id), piecesApi.list(id), boardsApi.list(), edgingsApi.list()])
      .then(([p, pcs, bs, es]) => { setProject(p); setPieces(pcs); setBoards(bs); setEdgings(es); })
      .catch((e) => setError(errMsg(e)));
  }, [id]);

  if (error) return <p class="error">{error}</p>;
  if (!project) return <p class="muted">{t('Cargando…')}</p>;

  // En qué tablero cae cada unidad de cada pieza (según la colocación calculada).
  const opt = optimize(pieces, boards, { kerf: project.kerf_mm, trim: project.trim_mm });
  const slots = new Map<string, { index: number; boardId: string }[]>();
  for (const l of opt.layouts) for (const pl of l.placements) {
    slots.set(pl.pieceId, [...(slots.get(pl.pieceId) ?? []), { index: l.index, boardId: l.boardId }]);
  }

  const labels = pieces.flatMap((p, i) =>
    Array.from({ length: p.qty }, (_, k) => ({ p, num: i + 1, unit: k + 1, slot: slots.get(p.id)?.[k] })));
  const board = (bid: string | null) => boards.find((b) => b.id === bid);

  return (
    <div class="print">
      <div class="noprint bar">
        <a class="back" href={`#/p/${id}`}>{t('← Volver al despiece')}</a>
        <button class="primary" onClick={() => window.print()}>{t('Imprimir etiquetas')}</button>
      </div>
      <div class="noprint opts">
        <label class="field">{t('Etiquetas por fila')}
          <select value={String(cols)} onChange={(e) => setCols(Number((e.target as HTMLSelectElement).value))}>
            <option value="2">{t('2 (grandes)')}</option>
            <option value="3">{t('3 (medianas)')}</option>
            <option value="4">{t('4 (pequeñas)')}</option>
          </select>
        </label>
        <p class="muted">{t('En el dibujo: L1 arriba, L2 abajo, C1 a la izquierda, C2 a la derecha. La línea gruesa es el lado con canto. {n} etiquetas.', { n: labels.length })}</p>
      </div>

      <div class="labels" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {labels.map(({ p, num, unit, slot }) => {
          const b = board(p.board_id);
          const g = edgings.find((x) => x.id === p.edging_id);
          const hasEdge = p.edge_l1 || p.edge_l2 || p.edge_w1 || p.edge_w2;
          return (
            <div class="label" key={`${p.id}-${unit}`}>
              <div class="l-top">
                <strong>{num}{p.name ? ` · ${p.name}` : ''}</strong>
                <span>{p.qty > 1 ? `${unit}/${p.qty}` : ''}</span>
              </div>
              <div class="l-size">{n1(p.length_mm)} × {n1(p.width_mm)}</div>
              <Mini p={p} />
              <div class="l-meta">
                {b ? `${b.material} ${b.thickness_mm} mm` : t('Sin material')}{p.grain ? t(' · veta ↔') : ''}
              </div>
              <div class="l-meta">
                {hasEdge ? t('Canto: {name}', { name: g?.name ?? t('¿tipo?') }) : t('Sin canto')}{slot ? t(' · Tablero {i}', { i: slot.index }) : ''}
              </div>
              <div class="l-proj">{project.name}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
