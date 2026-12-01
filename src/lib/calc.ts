// Cálculos del despiece. Funciones puras (sin pantallas ni base de datos),
// para poder probarlas y reutilizarlas (p. ej. en la optimización de cortes).
import type { Piece } from './types';

/** Metros lineales de canto de UNA pieza (sin contar la cantidad). */
export function pieceEdgeMeters(p: Piece): number {
  const longSides = (p.edge_l1 ? 1 : 0) + (p.edge_l2 ? 1 : 0);
  const shortSides = (p.edge_w1 ? 1 : 0) + (p.edge_w2 ? 1 : 0);
  return (longSides * p.length_mm + shortSides * p.width_mm) / 1000;
}

export interface EdgeTotal {
  edgingId: string | null; // null = piezas con canto marcado pero sin tipo elegido
  net: number; // metros exactos
  withMargin: number; // metros con sobrante
}

/** Metros de canto por tipo de canto, con el margen de sobrante (%) aplicado. */
export function edgeTotals(pieces: Piece[], marginPct: number): EdgeTotal[] {
  const byType = new Map<string | null, number>();
  for (const p of pieces) {
    const m = pieceEdgeMeters(p) * p.qty;
    if (m <= 0) continue;
    byType.set(p.edging_id, (byType.get(p.edging_id) ?? 0) + m);
  }
  return [...byType.entries()].map(([edgingId, net]) => ({
    edgingId,
    net,
    withMargin: net * (1 + marginPct / 100),
  }));
}

import type { Board } from './types';

export interface MaterialTotal {
  boardId: string | null; // null = piezas sin material elegido
  areaM2: number; // m² de pieza (suma de largo × ancho × cantidad)
  areaWithWaste: number; // m² contando el desperdicio
  boardsExact: number; // tableros (con decimales)
  boardsNeeded: number; // tableros enteros: los reales si se han colocado las piezas, o la estimación
  boardsEstimated: number; // estimación por superficie
  cost: number; // tableros enteros × precio
}

/** m², tableros aproximados y coste por material. El desperdicio es un % sobre los m² de pieza. */
export function materialTotals(
  pieces: Piece[], boards: Board[], wastePct: number,
  packedCounts?: Map<string, number>, // tableros reales si ya se han colocado las piezas
): MaterialTotal[] {
  const area = new Map<string | null, number>();
  for (const p of pieces) {
    const a = (p.length_mm * p.width_mm * p.qty) / 1_000_000;
    area.set(p.board_id, (area.get(p.board_id) ?? 0) + a);
  }
  return [...area.entries()].map(([boardId, areaM2]) => {
    const board = boards.find((b) => b.id === boardId);
    const areaWithWaste = areaM2 * (1 + wastePct / 100);
    const boardArea = board ? (board.length_mm * board.width_mm) / 1_000_000 : 0;
    const boardsExact = boardArea > 0 ? areaWithWaste / boardArea : 0;
    const estimated = Math.ceil(boardsExact - 1e-9);
    const boardsNeeded = (boardId && packedCounts?.get(boardId)) || estimated;
    return { boardId, areaM2, areaWithWaste, boardsExact, boardsNeeded, boardsEstimated: estimated, cost: boardsNeeded * (board?.price ?? 0) };
  });
}
