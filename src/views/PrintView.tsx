import { useEffect, useState } from 'preact/hooks';
import { boards as boardsApi, edgings as edgingsApi, pieces as piecesApi, projects as projectsApi } from '../lib/store';
import { edgeTotals, materialTotals, pieceEdgeMeters } from '../lib/calc';
import { optimize } from '../lib/optimizer';
import { cutSequence } from '../lib/cuts';
import { CutDiagram } from './CutDiagram';
import type { BoardLayout } from '../lib/optimizer';
import type { Board, Edging, Piece, Project } from '../lib/types';
import { errMsg, t } from '../lib/i18n';

const fmt = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (d: string) => d.split('-').reverse().join('/');
const num = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

function PrintCuts({ board, layout, kerf, trim }: { board: Board; layout: BoardLayout; kerf: number; trim: number }) {
  const steps = cutSequence(layout, board, { kerf, trim });
  if (!steps) return null;
  return (
    <>
      <p class="cuts-title">{t('Cortes en orden')}</p>
      <ol class="cuts">{steps.map((st) => <li key={st.n}>☐ {st.text}</li>)}</ol>
    </>
  );
}

function edgeText(p: Piece) {
  const parts = [p.edge_l1 && 'L1', p.edge_l2 && 'L2', p.edge_w1 && 'C1', p.edge_w2 && 'C2'].filter(Boolean);
  return parts.length ? parts.join(' ') : '—';
}

// Vista pensada para papel o PDF: sin menús ni casillas, solo el despiece.
export function PrintView({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [edgings, setEdgings] = useState<Edging[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([projectsApi.get(id), piecesApi.list(id), boardsApi.list(), edgingsApi.list()])
      .then(([p, pcs, bs, es]) => { setProject(p); setPieces(pcs); setBoards(bs); setEdgings(es); })
      .catch((e) => setError(errMsg(e)));
  }, [id]);

  if (error) return <p class="error">{error}</p>;
  if (!project) return <p class="muted">{t('Cargando…')}</p>;

  const boardName = (bid: string | null) => {
    const b = boards.find((x) => x.id === bid);
    return b ? `${b.material} ${b.thickness_mm} mm` : t('Sin material');
  };
  const edgingName = (eid: string | null) => edgings.find((g) => g.id === eid)?.name ?? '';

  // Piezas ordenadas por material para llevarlas al taller o a la tienda.
  const sorted = [...pieces].sort((a, b) => boardName(a.board_id).localeCompare(boardName(b.board_id)) || a.position - b.position);
  const opt = optimize(pieces, boards, { kerf: project.kerf_mm, trim: project.trim_mm });
  const mats = materialTotals(pieces, boards, project.waste_pct, opt.countByBoard);
  const numOf = new Map(pieces.map((p, i) => [p.id, i + 1]));
  const edges = edgeTotals(pieces, project.edge_margin_pct);
  const priceOf = (eid: string | null) => edgings.find((g) => g.id === eid)?.price_per_m ?? 0;
  const boardsCost = mats.reduce((n, m) => n + m.cost, 0);
  const edgeCost = edges.reduce((n, et) => n + et.withMargin * priceOf(et.edgingId), 0);

  return (
    <div class="print">
      <div class="noprint bar">
        <a class="back" href={`#/p/${id}`}>{t('← Volver al despiece')}</a>
        <button class="primary" onClick={() => window.print()}>{t('Imprimir / Guardar PDF')}</button>
      </div>

      <h1>{project.name}</h1>
      <p class="meta">
        {project.client && <>{t('Cliente')}: <strong>{project.client}</strong> · </>}
        {t('Fecha')}: {fmtDate(project.project_date)} · Woodyou Studio
      </p>

      <h3>{t('Piezas')}</h3>
      <table class="ptable">
        <thead>
          <tr><th>{t('N.º')}</th><th>{t('Pieza')}</th><th class="r">{t('Largo')}</th><th class="r">{t('Ancho')}</th><th class="r">{t('Ud.')}</th><th>{t('Material')}</th><th>{t('Veta')}</th><th>{t('Cantos')}</th><th>{t('Tipo canto')}</th></tr>
        </thead>
        <tbody>
          {sorted.map((p, i) => (
            <tr key={p.id}>
              <td>{numOf.get(p.id)}</td>
              <td>{p.name || '—'}</td>
              <td class="r">{num(p.length_mm)}</td>
              <td class="r">{num(p.width_mm)}</td>
              <td class="r">{p.qty}</td>
              <td>{boardName(p.board_id)}</td>
              <td>{p.grain ? t('Sí') : t('No')}</td>
              <td>{edgeText(p)}</td>
              <td>{pieceEdgeMeters(p) > 0 ? edgingName(p.edging_id) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="legend">{t('Medidas en mm. L = lado largo, C = lado corto. Veta «Sí» = no se puede girar la pieza.')}</p>

      <h3>{t('Material')}</h3>
      <table class="ptable">
        <thead><tr><th>{t('Material')}</th><th class="r">{t('m² piezas')}</th><th class="r">{t('m² con {p}%', { p: project.waste_pct })}</th><th class="r">{t('Tableros')}</th><th class="r">{t('Coste')}</th></tr></thead>
        <tbody>
          {mats.map((m) => {
            const b = boards.find((x) => x.id === m.boardId);
            return (
              <tr key={m.boardId ?? 'none'}>
                <td>{boardName(m.boardId)}{b ? ` (${b.length_mm}×${b.width_mm})` : ''}</td>
                <td class="r">{fmt(m.areaM2)}</td>
                <td class="r">{fmt(m.areaWithWaste)}</td>
                <td class="r">{b ? m.boardsNeeded : '—'}</td>
                <td class="r">{b ? `${fmt(m.cost)} €` : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {edges.length > 0 && (
        <>
          <h3>{t('Cantos')}</h3>
          <table class="ptable">
            <thead><tr><th>{t('Canto')}</th><th class="r">{t('Exacto')}</th><th class="r">{t('Con {p}%', { p: project.edge_margin_pct })}</th><th class="r">{t('Rollos')}</th><th class="r">{t('Coste')}</th></tr></thead>
            <tbody>
              {edges.map((et) => (
                <tr key={et.edgingId ?? 'none'}>
                  <td>{edgingName(et.edgingId) || t('Sin tipo elegido')}</td>
                  <td class="r">{fmt(et.net)} m</td>
                  <td class="r">{fmt(et.withMargin)} m</td>
                  <td class="r">{(() => { const g = edgings.find((x) => x.id === et.edgingId); return g?.roll_length_m ? `${Math.ceil(et.withMargin / g.roll_length_m - 1e-9)} × ${g.roll_length_m} m` : '—'; })()}</td>
                  <td class="r">{et.edgingId ? `${fmt(et.withMargin * priceOf(et.edgingId))} €` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <p class="grand">
        {t('Tableros')} {fmt(boardsCost)} € + {t('cantos')} {fmt(edgeCost)} €{project.discount_pct > 0 && <> − {t('descuento')} {fmt(project.discount_pct)} % ({fmt((boardsCost + edgeCost) * project.discount_pct / 100)} €)</>} = <strong>{t('Total material')} {fmt((boardsCost + edgeCost) * (1 - project.discount_pct / 100))} € ({t('sin IVA')})</strong>
      </p>
      <p class="legend">{t('Tableros calculados colocando las piezas (disco {kerf} mm, refilado {trim} mm por lado).', { kerf: project.kerf_mm, trim: project.trim_mm })}</p>

      {opt.unplaced.map((u) => (
        <p class="error" key={u.num}>{t('Pieza {n}{name}: {reason}. No se ha colocado.', { n: u.num, name: u.name ? ` (${u.name})` : '', reason: t(u.reason) })}</p>
      ))}
      {opt.layouts.length > 0 && <h3 class="newpage">{t('Cortes por tablero')}</h3>}
      <div class="diags">
        {opt.layouts.map((l) => {
          const b = boards.find((x) => x.id === l.boardId)!;
          return (
            <div class="diag" key={`${l.boardId}-${l.index}`}>
              <p class="diag-title"><strong>{b.material} {b.thickness_mm} mm · {t('tablero {i}', { i: l.index })}</strong><br />
                <span class="legend">{b.length_mm}×{b.width_mm} · {t('{n} piezas · aprovechado {p} %', { n: l.placements.length, p: Math.round(l.utilization * 100) })}</span></p>
              <CutDiagram board={b} layout={l} trim={project.trim_mm} uid={`p-${l.boardId}-${l.index}`} />
              <PrintCuts board={b} layout={l} kerf={project.kerf_mm} trim={project.trim_mm} />
            </div>
          );
        })}
      </div>
      {opt.layouts.length > 0 && <p class="legend">{t('Tablero en vertical; líneas onduladas = veta (a lo largo del tablero, de arriba abajo). Piezas lisas = sin veta. ↻ = pieza girada. El número es el de la tabla de piezas. Línea de puntos = refilado.')}</p>}
    </div>
  );
}
