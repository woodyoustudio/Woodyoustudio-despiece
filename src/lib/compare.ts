// Comparación de formatos de tablero: para un mismo material y grosor, ¿qué formato sale más barato?
// Función pura. Prueba cada formato registrado (p. ej. 2440×1220 y 3050×1530) colocando las piezas de verdad.
import type { Board, Piece } from './types';
import { optimize } from './optimizer';

export interface FormatOption {
  board: Board;
  count: number; // tableros de este formato
  cost: number; // count × precio
  utilization: number; // 0..1 sobre los tableros usados
  unfit: number; // piezas que no caben en este formato
}

export interface FormatGroup {
  key: string;
  label: string; // "Melamina blanca 16 mm"
  boardIds: string[]; // todos los formatos de este material y grosor
  options: FormatOption[];
  best: FormatOption | null; // el más barato que cabe y tiene precio
  currentCost: number; // coste con los formatos que están usando ahora las piezas
  usedBoardIds: string[]; // formatos asignados ahora
}

const keyOf = (b: Board) => `${b.material.trim().toLowerCase()}|${b.thickness_mm}`;

export function compareFormats(pieces: Piece[], boards: Board[], opts: { kerf: number; trim: number; discountPct?: number }): FormatGroup[] {
  const factor = 1 - (opts.discountPct ?? 0) / 100;
  const groups = new Map<string, Board[]>();
  for (const b of boards) {
    const k = keyOf(b);
    groups.set(k, [...(groups.get(k) ?? []), b]);
  }

  const out: FormatGroup[] = [];
  for (const [key, gb] of groups) {
    if (gb.length < 2) continue; // con un solo formato no hay nada que comparar
    const ids = new Set(gb.map((b) => b.id));
    const gp = pieces.filter((p) => p.board_id && ids.has(p.board_id));
    if (gp.length === 0) continue;

    const current = optimize(gp, gb, opts);
    const currentCost = gb.reduce((n, b) => n + (current.countByBoard.get(b.id) ?? 0) * b.price * factor, 0);

    const options: FormatOption[] = gb.map((b) => {
      const r = optimize(gp.map((p) => ({ ...p, board_id: b.id })), [b], opts);
      const count = r.countByBoard.get(b.id) ?? 0;
      const used = r.layouts.reduce((n, l) => n + l.usedAreaM2, 0);
      const area = (count * b.length_mm * b.width_mm) / 1e6;
      return { board: b, count, cost: count * b.price * factor, utilization: area > 0 ? used / area : 0, unfit: r.unplaced.length };
    });

    const candidates = options.filter((o) => o.unfit === 0 && o.count > 0 && o.board.price > 0);
    const best = candidates.length
      ? candidates.reduce((a, c) => (c.cost < a.cost - 1e-9 || (Math.abs(c.cost - a.cost) < 1e-9 && c.count < a.count) ? c : a))
      : null;

    out.push({
      key,
      label: `${gb[0].material} ${gb[0].thickness_mm} mm`,
      boardIds: gb.map((b) => b.id),
      options,
      best,
      currentCost,
      usedBoardIds: [...new Set(gp.map((p) => p.board_id as string))],
    });
  }
  return out;
}
