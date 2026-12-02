import type { Board } from '../lib/types';
import type { BoardLayout } from '../lib/optimizer';
import { t } from '../lib/i18n';

const n1 = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

// Dibujo de un tablero visto de frente y SIEMPRE en vertical, con las piezas colocadas.
// La veta va a lo largo del tablero (de arriba abajo). Las piezas con veta muestran las líneas;
// las lisas son piezas sin veta (se pueden girar).
// El optimizador trabaja con x = a lo largo del tablero e y = a lo ancho; aquí se traspone.
export function CutDiagram({ board, layout, trim, uid }: { board: Board; layout: BoardLayout; trim: number; uid: string }) {
  const L = board.length_mm;
  const W = board.width_mm;
  const pid = `grain-${uid}`;
  const unit = L / 100; // referencia para tamaños de texto y trazos

  return (
    <svg class="cut" viewBox={`0 0 ${W} ${L}`} role="img"
      aria-label={t('Tablero {i}: {n} piezas', { i: layout.index, n: layout.placements.length })}>
      <defs>
        <pattern id={pid} patternUnits="userSpaceOnUse" patternTransform="rotate(90)" width={unit * 14} height={unit * 3.2}>
          <path d={`M0 ${unit * 0.8} C ${unit * 3.5} ${unit * 0.1}, ${unit * 9} ${unit * 1.5}, ${unit * 14} ${unit * 0.8}`}
            fill="none" stroke="#a97d43" stroke-width={unit * 0.11} opacity="0.55" />
          <path d={`M0 ${unit * 2.2} C ${unit * 4} ${unit * 2.9}, ${unit * 10} ${unit * 1.7}, ${unit * 14} ${unit * 2.2}`}
            fill="none" stroke="#a97d43" stroke-width={unit * 0.08} opacity="0.4" />
        </pattern>
      </defs>

      {/* tablero entero */}
      <rect x="0" y="0" width={W} height={L} fill="#ead9b5" stroke="#2f2a24" stroke-width={unit * 0.2} />
      <rect x="0" y="0" width={W} height={L} fill={`url(#${pid})`} />
      {/* zona útil, tras el refilado */}
      {trim > 0 && (
        <rect x={trim} y={trim} width={W - 2 * trim} height={L - 2 * trim} fill="none"
          stroke="#7a7268" stroke-width={unit * 0.1} stroke-dasharray={`${unit * 0.8} ${unit * 0.6}`} />
      )}

      {layout.placements.map((p, i) => {
        // dibujo en vertical: ancho del dibujo = lado ancho de la pieza colocada
        const x = trim + p.y;
        const y = trim + p.x;
        const dw = p.h;
        const dh = p.w;
        const fs = Math.max(unit * 0.9, Math.min(unit * 2.4, Math.min(dw, dh) * 0.3));
        const lines = [`${p.num}${p.rotated ? ' ↻' : ''}`];
        if (dh > fs * 3.4 && dw > fs * 5) lines.push(p.rotated ? `${n1(p.h)} × ${n1(p.w)}` : `${n1(p.w)} × ${n1(p.h)}`);
        if (dh > fs * 5.2 && dw > fs * 5 && p.name) lines.push(p.name.length > 18 ? p.name.slice(0, 17) + '…' : p.name);
        const lh = fs * 1.15;
        const y0 = y + dh / 2 - ((lines.length - 1) * lh) / 2 + fs * 0.35;
        return (
          <g key={i}>
            <rect x={x} y={y} width={dw} height={dh}
              fill={p.grain ? '#f7ecd2' : '#fbf8f1'} stroke="#2f2a24" stroke-width={unit * 0.14} />
            {p.grain && <rect x={x} y={y} width={dw} height={dh} fill={`url(#${pid})`} />}
            {lines.map((t, k) => (
              <text key={k} x={x + dw / 2} y={y0 + k * lh} text-anchor="middle"
                font-family="Arial, Helvetica, sans-serif" fill="#2f2a24"
                font-size={k === 0 ? fs * 1.25 : fs * 0.85} font-weight={k === 0 ? 700 : 400}>{t}</text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
