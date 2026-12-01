// Optimización de cortes: coloca las piezas en tableros con cortes "de lado a lado"
// (guillotina), como en una sierra con guía o una escuadradora.
// Función pura, sin pantallas ni base de datos.
//
// Convención: la veta va a lo largo del tablero (eje X, el lado "largo").
// Una pieza con veta se coloca con su "largo" en el eje X y no se gira.
// Una pieza sin veta se puede girar 90° si así aprovecha mejor el tablero.
import type { Board, Piece } from './types';

export interface Placement {
  pieceId: string;
  num: number; // nº de pieza en la lista del proyecto (1, 2, 3…)
  name: string;
  x: number; // mm desde el borde izquierdo de la zona útil
  y: number; // mm desde el borde superior de la zona útil
  w: number; // mm en el eje X (largo del tablero)
  h: number; // mm en el eje Y
  rotated: boolean;
  grain: boolean;
}

export interface BoardLayout {
  boardId: string;
  index: number; // nº de tablero dentro de su material (1, 2…)
  placements: Placement[];
  usedAreaM2: number;
  utilization: number; // 0..1 sobre el tablero completo
}

export interface Unplaced {
  num: number;
  name: string;
  reason: string;
}

export interface OptimizeResult {
  layouts: BoardLayout[];
  unplaced: Unplaced[];
  countByBoard: Map<string, number>;
}

interface Item { piece: Piece; num: number; w: number; h: number; canRotate: boolean }
interface Rect { x: number; y: number; w: number; h: number }
interface Bin { free: Rect[]; placements: Placement[] }

type Heuristic = 'baf' | 'bssf' | 'blsf';
type Split = 'A' | 'B' | 'minArea' | 'maxArea';

const SORTS: ((a: Item, b: Item) => number)[] = [
  (a, b) => b.w * b.h - a.w * a.h,
  (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h),
  (a, b) => b.h - a.h || b.w - a.w,
  (a, b) => b.w - a.w || b.h - a.h,
  (a, b) => b.w + b.h - (a.w + a.h),
];
const HEURISTICS: Heuristic[] = ['baf', 'bssf', 'blsf'];
const SPLITS: Split[] = ['A', 'B', 'minArea', 'maxArea'];

function score(h: Heuristic, r: Rect, w: number, hh: number): number {
  const lw = r.w - w;
  const lh = r.h - hh;
  if (h === 'baf') return r.w * r.h - w * hh;
  if (h === 'bssf') return Math.min(lw, lh);
  return Math.max(lw, lh);
}

function split(rule: Split, r: Rect, w: number, h: number): Rect[] {
  // A: corte horizontal primero  -> abajo (ancho completo) + derecha (alto de la pieza)
  const aBottom: Rect = { x: r.x, y: r.y + h, w: r.w, h: r.h - h };
  const aRight: Rect = { x: r.x + w, y: r.y, w: r.w - w, h };
  // B: corte vertical primero    -> derecha (alto completo) + abajo (ancho de la pieza)
  const bRight: Rect = { x: r.x + w, y: r.y, w: r.w - w, h: r.h };
  const bBottom: Rect = { x: r.x, y: r.y + h, w, h: r.h - h };
  const area = (rs: Rect[]) => rs.map((q) => q.w * q.h);
  let pick: 'A' | 'B';
  if (rule === 'A' || rule === 'B') pick = rule;
  else {
    const a = area([aBottom, aRight]);
    const b = area([bRight, bBottom]);
    const maxA = Math.max(...a);
    const maxB = Math.max(...b);
    pick = rule === 'maxArea' ? (maxA >= maxB ? 'A' : 'B') : (maxA <= maxB ? 'A' : 'B');
  }
  const out = pick === 'A' ? [aBottom, aRight] : [bRight, bBottom];
  return out.filter((q) => q.w > 0 && q.h > 0);
}

function pack(items: Item[], W: number, H: number, kerf: number, heur: Heuristic, rule: Split): Bin[] {
  const bins: Bin[] = [];
  const newBin = (): Bin => ({ free: [{ x: 0, y: 0, w: W + kerf, h: H + kerf }], placements: [] });

  for (const it of items) {
    type Cand = { bin: Bin; ri: number; rotated: boolean; s: number };
    let best: Cand | null = null;
    const consider = (bin: Bin, ri: number) => {
      const r = bin.free[ri];
      for (const rotated of it.canRotate ? [false, true] : [false]) {
        const w = (rotated ? it.h : it.w) + kerf;
        const h = (rotated ? it.w : it.h) + kerf;
        if (w <= r.w && h <= r.h) {
          const s = score(heur, r, w, h);
          if (!best || s < best.s) best = { bin, ri, rotated, s };
        }
      }
    };
    for (const bin of bins) {
      for (let ri = 0; ri < bin.free.length; ri++) consider(bin, ri);
      if (best) break; // primero se llenan los tableros ya abiertos
    }
    if (!best) {
      const bin = newBin();
      bins.push(bin);
      consider(bin, 0);
    }
    const chosen = best as Cand | null;
    if (!chosen) continue; // no debería pasar: ya se comprobó que cabe
    const { bin, ri, rotated } = chosen;
    const r = bin.free[ri];
    const rw = rotated ? it.h : it.w;
    const rh = rotated ? it.w : it.h;
    bin.placements.push({
      pieceId: it.piece.id, num: it.num, name: it.piece.name,
      x: r.x, y: r.y, w: rw, h: rh, rotated, grain: it.piece.grain,
    });
    bin.free.splice(ri, 1, ...split(rule, r, rw + kerf, rh + kerf));
  }
  return bins;
}

function packBest(items: Item[], W: number, H: number, kerf: number): Bin[] {
  let best: Bin[] | null = null;
  let bestKey: [number, number] = [Infinity, Infinity];
  for (const sort of SORTS) {
    const sorted = [...items].sort(sort);
    for (const heur of HEURISTICS) {
      for (const rule of SPLITS) {
        const bins = pack(sorted, W, H, kerf, heur, rule);
        const lastUsed = bins.length
          ? bins[bins.length - 1].placements.reduce((n, p) => n + p.w * p.h, 0)
          : 0;
        // Menos tableros; y a igualdad, que el último quede lo más vacío posible (sobra más retal).
        const key: [number, number] = [bins.length, lastUsed];
        if (key[0] < bestKey[0] || (key[0] === bestKey[0] && key[1] < bestKey[1])) {
          best = bins; bestKey = key;
        }
      }
    }
  }
  return best ?? [];
}

export function optimize(
  pieces: Piece[], // en el orden de la lista del proyecto: el nº de pieza es su posición
  boards: Board[],
  opts: { kerf: number; trim: number },
): OptimizeResult {
  const layouts: BoardLayout[] = [];
  const unplaced: Unplaced[] = [];
  const countByBoard = new Map<string, number>();

  for (const board of boards) {
    const W = board.length_mm - 2 * opts.trim;
    const H = board.width_mm - 2 * opts.trim;
    const items: Item[] = [];
    pieces.forEach((p, i) => {
      if (p.board_id !== board.id) return;
      const canRotate = !p.grain;
      const fits = (p.length_mm <= W && p.width_mm <= H) || (canRotate && p.width_mm <= W && p.length_mm <= H);
      if (!fits) {
        unplaced.push({
          num: i + 1, name: p.name,
          reason: p.grain ? 'No cabe en el tablero respetando la veta' : 'Es más grande que el tablero',
        });
        return;
      }
      for (let k = 0; k < p.qty; k++) items.push({ piece: p, num: i + 1, w: p.length_mm, h: p.width_mm, canRotate });
    });
    if (items.length === 0) continue;

    const bins = packBest(items, W, H, opts.kerf);
    const boardArea = board.length_mm * board.width_mm;
    bins.forEach((b, i) => {
      const used = b.placements.reduce((n, p) => n + p.w * p.h, 0);
      layouts.push({
        boardId: board.id, index: i + 1, placements: b.placements,
        usedAreaM2: used / 1e6, utilization: used / boardArea,
      });
    });
    countByBoard.set(board.id, bins.length);
  }
  return { layouts, unplaced, countByBoard };
}
