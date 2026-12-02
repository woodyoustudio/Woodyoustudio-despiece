// Lista de cortes en orden para un tablero ya colocado (cortes "de lado a lado").
// Función pura. Parte de las posiciones que calcula el optimizador y reconstruye
// qué cortes hay que hacer, uno detrás de otro, hasta dejar cada pieza suelta.
//
// Ejes (los mismos que el optimizador): x = a lo largo del tablero, y = a lo ancho.
// En el dibujo el tablero está en vertical: x es "de arriba abajo" e y es "de izquierda a derecha".
import type { Board } from './types';
import type { BoardLayout, Placement } from './optimizer';
import { t } from './i18n';

export interface CutStep {
  n: number; // nº de corte
  text: string; // frase lista para leer (en el idioma actual)
  sig: string; // identificador que no depende del idioma (para recordar los cortes marcados)
}

interface Region { letter: string; x0: number; x1: number; y0: number; y1: number }

const EPS = 1e-6;
const mm = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
const letterName = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `R${i + 1}`);

/**
 * Devuelve los cortes en orden, o null si no se pudo reconstruir (la app entonces no muestra la lista).
 * Las coordenadas internas incluyen el grosor del disco tras cada pieza, igual que el optimizador.
 */
export function cutSequence(layout: BoardLayout, board: Board, opts: { kerf: number; trim: number }): CutStep[] | null {
  const { kerf, trim } = opts;
  const W = board.length_mm - 2 * trim;
  const H = board.width_mm - 2 * trim;
  const steps: CutStep[] = [];
  const add = (text: string, sig: string) => steps.push({ n: steps.length + 1, text, sig });

  if (trim > 0) {
    add(t('Refila {trim} mm en los 4 lados del tablero. Queda de {w} × {h} mm (largo × ancho). Las medidas siguientes se cuentan desde los bordes ya refilados.', { trim: mm(trim), w: mm(W), h: mm(H) }), `trim:${trim}`);
  }

  let letter = 0;
  const queue: { region: Region; pieces: Placement[] }[] = [
    { region: { letter: '', x0: 0, x1: W + kerf, y0: 0, y1: H + kerf }, pieces: layout.placements },
  ];

  // nombre de una región: sujeto ("tira A") y lugar ("en la tira A")
  const subject = (r: Region) => (r.letter ? t('tira {l}', { l: r.letter }) : t('tablero'));
  const where = (r: Region) => (r.letter ? t('en la tira {l}', { l: r.letter }) : t('en el tablero'));
  // tamaño real de una región (sin el disco que la rodea)
  const dims = (r: Region) => `${mm(r.x1 - r.x0 - kerf)} × ${mm(r.y1 - r.y0 - kerf)}`;
  const pieceLabel = (p: Placement) =>
    t('pieza {n}{name}, {dims}', {
      n: p.num,
      name: p.name ? ` (${p.name})` : '',
      dims: p.rotated ? `${mm(p.h)} × ${mm(p.w)}` : `${mm(p.w)} × ${mm(p.h)}`,
    });

  let guard = 0;
  while (queue.length) {
    if (++guard > 500) return null;
    const { region: r, pieces } = queue.shift()!;
    if (pieces.length === 0) continue; // retal: no hay nada que cortar

    // ¿una sola pieza que ya llena la región? Entonces está lista.
    if (pieces.length === 1) {
      const p = pieces[0];
      if (Math.abs(p.x + p.w + kerf - r.x1) < EPS && Math.abs(p.y + p.h + kerf - r.y1) < EPS) continue;
    }

    // Buscar un corte de lado a lado que no atraviese ninguna pieza.
    type Cut = { axis: 'x' | 'y'; c: number };
    let cut: Cut | null = null;
    const tryAxis = (axis: 'x' | 'y') => {
      const start = axis === 'x' ? 'x' : 'y';
      const size = axis === 'x' ? 'w' : 'h';
      const end = axis === 'x' ? r.x1 : r.y1;
      const candidates = [...new Set(pieces.map((p) => +(p[start] + p[size]).toFixed(6)))].sort((a, b) => a - b);
      for (const c of candidates) {
        if (c + kerf >= end - EPS) continue; // no queda nada a la derecha / abajo del corte
        if (pieces.every((p) => p[start] + p[size] <= c + EPS || p[start] >= c + kerf - EPS)) return { axis, c } as Cut;
      }
      return null;
    };
    cut = tryAxis('x') ?? tryAxis('y');
    if (!cut) return null;

    const first = cut.axis === 'x';
    const key = first ? 'x' : 'y';
    const size = first ? 'w' : 'h';
    const leftPieces = pieces.filter((p) => p[key] + p[size] <= cut!.c + EPS);
    const rightPieces = pieces.filter((p) => p[key] >= cut!.c + kerf - EPS);
    const a: Region = first
      ? { letter: letterName(letter++), x0: r.x0, x1: cut.c + kerf, y0: r.y0, y1: r.y1 }
      : { letter: letterName(letter++), x0: r.x0, x1: r.x1, y0: r.y0, y1: cut.c + kerf };
    const b: Region = first
      ? { letter: letterName(letter++), x0: cut.c + kerf, x1: r.x1, y0: r.y0, y1: r.y1 }
      : { letter: letterName(letter++), x0: r.x0, x1: r.x1, y0: cut.c + kerf, y1: r.y1 };

    const d = cut.c - (first ? r.x0 : r.y0);
    const how = first
      ? t('Corte a lo ancho, a {d} mm del borde de arriba', { d: mm(d) })
      : t('Corte a lo largo, a {d} mm del borde izquierdo', { d: mm(d) });
    const describe = (reg: Region, ps: Placement[]) =>
      ps.length === 0 ? t('{name} = retal, {dims}', { name: subject(reg), dims: dims(reg) })
        : ps.length === 1 && Math.abs(ps[0].x + ps[0].w + kerf - reg.x1) < EPS && Math.abs(ps[0].y + ps[0].h + kerf - reg.y1) < EPS
          ? t('{name} = {piece}', { name: subject(reg), piece: pieceLabel(ps[0]) })
          : t(ps.length === 1 ? '{name} ({dims}) con 1 pieza' : '{name} ({dims}) con {n} piezas', { name: subject(reg), dims: dims(reg), n: ps.length });
    add(
      t('{how}, {where} ({dims}). Salen: {a}; {b}.', { how, where: where(r), dims: dims(r), a: describe(a, leftPieces), b: describe(b, rightPieces) }),
      `${first ? 'x' : 'y'}:${d}:${dims(r)}:${leftPieces.map((p) => p.num).join(',')}|${rightPieces.map((p) => p.num).join(',')}`,
    );

    queue.push({ region: a, pieces: leftPieces }, { region: b, pieces: rightPieces });
  }
  return steps;
}
