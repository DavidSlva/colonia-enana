/**
 * Menú 🔨 en el mapa (aparte de render.ts para no tocarlo de más): las marcas de Demoler, Pulir y Muro, cada una con
 * color y forma propios (no solo color: se leen con daltonismo), y el brillo de las casillas pulidas.
 *  - Demoler: borde y aspa rojo anaranjado (algo se va).
 *  - Pulir: tres destellos blancos azulados.
 *  - Muro: un muro fantasma de piedra con sus hiladas (lo que va a haber).
 *  - Suelo: la cuadrícula de losas punteada sobre arena (lo que va a haber).
 *  - Grabar: un cincel en diagonal con una chispa de oro.
 *  - Columna (acabado 8, autonomía tramo 2): sobre la roca de la columna, el suelo alrededor y el fuste redondo visto
 *    desde arriba, con su capitel claro y la sombra hacia abajo; marcada (16), el círculo punteado del fuste.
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
  } else if (mk === Mark.Suelo) {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = UI.markSuelo;
    ctx.fillRect(px, py, ts, ts);
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = UI.markSuelo;
    ctx.lineWidth = lw;
    ctx.setLineDash([Math.max(2, ts / 6), Math.max(2, ts / 8)]);
    ctx.beginPath();
    ctx.rect(px + lw / 2, py + lw / 2, ts - lw, ts - lw);
    ctx.moveTo(px, py + ts / 2);
    ctx.lineTo(px + ts, py + ts / 2);
    ctx.moveTo(px + ts / 2, py);
    ctx.lineTo(px + ts / 2, py + ts);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  } else if (mk === Mark.Grabar) {
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = UI.markGrabar;
    ctx.fillRect(px, py, ts, ts);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = UI.markGrabar;
    ctx.lineWidth = Math.max(1, ts / 8);
    ctx.beginPath();
    ctx.moveTo(px + ts * 0.25, py + ts * 0.75);
    ctx.lineTo(px + ts * 0.7, py + ts * 0.3);
    ctx.stroke();
    ctx.fillStyle = UI.markGrabar;
    const s = Math.max(1, ts / 8);
    ctx.fillRect(px + ts * 0.75 - s / 2, py + ts * 0.18 - s * 1.5, s, s * 3);
    ctx.fillRect(px + ts * 0.75 - s * 1.5, py + ts * 0.18 - s / 2, s * 3, s);
  }
}

/** Tonos de las losas por material (un tono por material, de una paleta corta de piedras: se distinguen sin leer). */
const LOSA_TONOS = ["#b9ab93", "#a89a86", "#c4b8a2", "#9d9384", "#b3a58a", "#c9bfae", "#a39079", "#8f8a80"];

/**
 * Los acabados del nivel (de a cuatro: x, y, bits, material): la losa (cuadrícula de juntas sobre un tono de piedra),
 * el brillo de lo pulido (veta clara en diagonal) y el grabado (espiral tallada con un toque de oro). Forma además de
 * color, para que se lean con daltonismo.
 */
export function drawAcabados(ctx: CanvasRenderingContext2D, a: Int16Array, ts: number, ox: number, oy: number, tx0: number, ty0: number, tx1: number, ty1: number): void {
  if (ts < 6) return;
  ctx.save();
  for (let k = 0; k + 3 < a.length; k += 4) {
    const x = a[k], y = a[k + 1], b = a[k + 2];
    if (x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
    const px = ox + x * ts, py = oy + y * ts;
    if (b & 2) {
      // Losa: el tono del material y las juntas (dos losas por lado, la fila de abajo corrida media losa).
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = LOSA_TONOS[a[k + 3] % LOSA_TONOS.length];
      ctx.fillRect(px + 1, py + 1, ts - 2, ts - 2);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = "#3a3026";
      ctx.lineWidth = Math.max(1, ts / 16);
      ctx.beginPath();
      ctx.rect(px + 1, py + 1, ts - 2, ts - 2);
      ctx.moveTo(px + 1, py + ts / 2);
      ctx.lineTo(px + ts - 1, py + ts / 2);
      ctx.moveTo(px + ts / 2, py + 1);
      ctx.lineTo(px + ts / 2, py + ts / 2);
      ctx.moveTo(px + ts / 4, py + ts / 2);
      ctx.lineTo(px + ts / 4, py + ts - 1);
      ctx.moveTo(px + (3 * ts) / 4, py + ts / 2);
      ctx.lineTo(px + (3 * ts) / 4, py + ts - 1);
      ctx.stroke();
    }
    if (b & 1) {
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = "#f4f8ff";
      ctx.lineWidth = Math.max(1, ts / 14);
      ctx.beginPath();
      ctx.moveTo(px + ts * 0.18, py + ts * 0.62);
      ctx.lineTo(px + ts * 0.62, py + ts * 0.18);
      ctx.moveTo(px + ts * 0.42, py + ts * 0.86);
      ctx.lineTo(px + ts * 0.86, py + ts * 0.42);
      ctx.stroke();
    }
    if (b & 8) {
      // Columna hecha: suelo de su material alrededor (se camina) y el fuste redondo con capitel y sombra.
      const cx = px + ts / 2, cy = py + ts / 2;
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#3b332a";
      ctx.fillRect(px, py, ts, ts);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.ellipse(cx + ts * 0.06, cy + ts * 0.1, ts * 0.36, ts * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = LOSA_TONOS[a[k + 3] % LOSA_TONOS.length];
      ctx.strokeStyle = "#241c14";
      ctx.lineWidth = Math.max(1, ts / 14);
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#efe6d2";
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.22, Math.PI * 0.9, Math.PI * 1.7);
      ctx.stroke();
    }
    if (b & 16) {
      // Columna marcada: el fuste punteado sobre la marca del muro.
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = "#f2e8d0";
      ctx.lineWidth = Math.max(1, ts / 12);
      ctx.setLineDash([Math.max(2, ts / 8), Math.max(2, ts / 10)]);
      ctx.beginPath();
      ctx.arc(px + ts / 2, py + ts / 2, ts * 0.34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (b & 4) {
      // Grabado: una espiral tallada (surco oscuro) con su borde de luz.
      const cx = px + ts / 2, cy = py + ts / 2, r = ts * 0.3;
      ctx.lineWidth = Math.max(1, ts / 12);
      for (const [col, d, al] of [["#1d160f", 0, 0.9], ["#ffd98a", Math.max(1, ts / 16), 0.8]] as const) {
        ctx.globalAlpha = al;
        ctx.strokeStyle = col;
        ctx.beginPath();
        for (let s = 0; s <= 24; s++) {
          const t = (s / 24) * Math.PI * 3.2;
          const rr = (r * s) / 24;
          const xx = cx + Math.cos(t) * rr - d / 2, yy = cy + Math.sin(t) * rr - d / 2;
          if (s === 0) ctx.moveTo(xx, yy);
          else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
