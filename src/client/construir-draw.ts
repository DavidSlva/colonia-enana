/**
 * Menú 🔨 en el mapa (aparte de render.ts para no tocarlo de más): las marcas de Demoler, Pulir y Muro, cada una con
 * color y forma propios (no solo color: se leen con daltonismo), y el brillo de las casillas pulidas.
 *  - Demoler: borde y aspa rojo anaranjado (algo se va).
 *  - Pulir: tres destellos blancos azulados.
 *  - Muro: un muro fantasma de piedra con sus hiladas (lo que va a haber).
 */
import { Mark } from "../core/map";
import { UI } from "../art/palette";

export function drawMarcaConstruir(ctx: CanvasRenderingContext2D, mk: number, px: number, py: number, ts: number): void {
  const lw = Math.max(1, Math.round(ts / 10));
  if (mk === Mark.Quitar) {
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = UI.markQuitar;
    ctx.fillRect(px, py, ts, ts);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = UI.markQuitar;
    ctx.lineWidth = lw;
    const m = ts * 0.22;
    ctx.beginPath();
    ctx.moveTo(px + m, py + m);
    ctx.lineTo(px + ts - m, py + ts - m);
    ctx.moveTo(px + ts - m, py + m);
    ctx.lineTo(px + m, py + ts - m);
    ctx.stroke();
    ctx.strokeRect(px + lw / 2, py + lw / 2, ts - lw, ts - lw);
  } else if (mk === Mark.Pulir) {
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = UI.markPulir;
    ctx.fillRect(px, py, ts, ts);
    ctx.globalAlpha = 1;
    ctx.fillStyle = UI.markPulir;
    const s = Math.max(1, ts / 8);
    for (const [fx, fy] of [[0.3, 0.3], [0.7, 0.45], [0.4, 0.72]]) {
      const cx = px + ts * fx, cy = py + ts * fy;
      ctx.fillRect(cx - s / 2, cy - s * 1.5, s, s * 3);
      ctx.fillRect(cx - s * 1.5, cy - s / 2, s * 3, s);
    }
  } else if (mk === Mark.Muro) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = UI.markMuro;
    ctx.fillRect(px, py, ts, ts);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = "#2a2118";
    ctx.lineWidth = Math.max(1, ts / 16);
    ctx.beginPath();
    for (let k = 1; k < 3; k++) {
      ctx.moveTo(px, py + (ts * k) / 3);
      ctx.lineTo(px + ts, py + (ts * k) / 3);
    }
    ctx.moveTo(px + ts / 2, py);
    ctx.lineTo(px + ts / 2, py + ts / 3);
    ctx.moveTo(px + ts / 4, py + ts / 3);
    ctx.lineTo(px + ts / 4, py + (2 * ts) / 3);
    ctx.moveTo(px + (3 * ts) / 4, py + ts / 3);
    ctx.lineTo(px + (3 * ts) / 4, py + (2 * ts) / 3);
    ctx.moveTo(px + ts / 2, py + (2 * ts) / 3);
    ctx.lineTo(px + ts / 2, py + ts);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/** El brillo de lo pulido: una veta clara en diagonal (pares x, y del nivel). */
export function drawPulidas(ctx: CanvasRenderingContext2D, xy: Int16Array, ts: number, ox: number, oy: number, tx0: number, ty0: number, tx1: number, ty1: number): void {
  if (ts < 6) return;
  ctx.save();
  ctx.strokeStyle = "#f4f8ff";
  ctx.lineWidth = Math.max(1, ts / 14);
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  for (let k = 0; k + 1 < xy.length; k += 2) {
    const x = xy[k], y = xy[k + 1];
    if (x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
    const px = ox + x * ts, py = oy + y * ts;
    ctx.moveTo(px + ts * 0.18, py + ts * 0.62);
    ctx.lineTo(px + ts * 0.62, py + ts * 0.18);
    ctx.moveTo(px + ts * 0.42, py + ts * 0.86);
    ctx.lineTo(px + ts * 0.86, py + ts * 0.42);
  }
  ctx.stroke();
  ctx.restore();
}
