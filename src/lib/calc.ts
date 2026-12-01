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
