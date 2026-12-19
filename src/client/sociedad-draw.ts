/**
 * Fase 7, tramo 2 (fichas S8 y S9 de docs/diseno.md): lo de la sociedad que se ve en el mapa, aparte de render.ts
 * para no tocarlo de más. Cada marca tiene forma propia (no solo color: se lee con daltonismo).
 *  - La piedra del habla: una laja alta y gris con una franja del color del respaldo (rojo, ámbar, verde) o morada
 *    mientras se disputa la voz.
 *  - El lugar del rito: un anillo de piedras paradas con la piedra del espíritu en el medio (ámbar la doctrina,
 *    violeta el credo apartado); el templo lleva además un dintel encima.
 *  - Lo disputado: una estaca con un trapo rojo.
 *  - Los turnos de la ronda en el pozo: tres muescas, la de hoy encendida.
 *  - La piedra de las leyes (tramo 3): una losa ancha y baja, echada, con una muesca blanca por ley; con la ley
 *    escrita, renglones de runas en vez de muescas y el borde dorado.
 * Los datos vienen de `Sociedad.nivel(z)` (de a cuatro: tipo, x, y, dato).
 */
import { MK_HABLA, MK_RITO, MK_DISPUTA, MK_TURNO, MK_LEYES } from "../core/sociedad/marcas";

const RESPALDO_COLOR = ["#e0533d", "#e8b04a", "#7fd36b", "#b77ce0"];
const CREDO_COLOR = ["#f0b545", "#a77be8"];

export function drawSociedad(ctx: CanvasRenderingContext2D, o: Int16Array, ts: number, ox: number, oy: number, tx0: number, ty0: number, tx1: number, ty1: number, time: number): void {
  if (ts < 6) return;
  const lw = Math.max(1, ts / 14);
  for (let k = 0; k + 3 < o.length; k += 4) {
    const tipo = o[k], x = o[k + 1], y = o[k + 2], d = o[k + 3];
    if (x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
    const px = ox + x * ts, py = oy + y * ts, cx = px + ts / 2;
    ctx.save();
    ctx.lineWidth = lw;
    if (tipo === MK_HABLA) {
      // Laja alta, con sombra al pie y la franja del respaldo.
      const w = ts * 0.34, h = ts * 0.78;
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(cx, py + ts * 0.88, w * 0.8, ts * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#8d8a86";
      ctx.strokeStyle = "#3b3833";
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, py + ts * 0.88);
      ctx.lineTo(cx - w / 2 + ts * 0.03, py + ts * 0.88 - h + ts * 0.06);
      ctx.lineTo(cx, py + ts * 0.88 - h);
      ctx.lineTo(cx + w / 2, py + ts * 0.88 - h + ts * 0.1);
      ctx.lineTo(cx + w / 2, py + ts * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = RESPALDO_COLOR[d] ?? RESPALDO_COLOR[1];
      ctx.fillRect(cx - w / 2 + lw, py + ts * 0.42, w - 2 * lw, Math.max(2, ts * 0.12));
    } else if (tipo === MK_RITO) {
      const col = CREDO_COLOR[d & 1];
      const templo = d >= 2;
      // Anillo de seis piedras paradas alrededor de la del espíritu.
      const r = ts * 0.36;
      // Suelo pisado del color del credo, para que se lea también de noche.
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(cx, py + ts * 0.55, r * 1.25, r * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#c9c2b4";
      ctx.strokeStyle = "#3b3833";
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * Math.PI * 2;
        const sx = cx + Math.cos(a) * r, sy = py + ts * 0.55 + Math.sin(a) * r * 0.7;
        ctx.fillRect(sx - ts * 0.05, sy - ts * 0.12, ts * 0.1, ts * 0.16);
        ctx.strokeRect(sx - ts * 0.05, sy - ts * 0.12, ts * 0.1, ts * 0.16);
      }
      const glow = 0.75 + 0.25 * Math.sin(time / 600);
      ctx.globalAlpha = glow;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx, py + ts * 0.3);
      ctx.lineTo(cx + ts * 0.1, py + ts * 0.62);
      ctx.lineTo(cx - ts * 0.1, py + ts * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();
      if (templo) {
        // Dintel: dos postes y una viga.
        ctx.fillStyle = "#6b5640";
        ctx.fillRect(px + ts * 0.12, py + ts * 0.08, ts * 0.76, ts * 0.09);
        ctx.fillRect(px + ts * 0.18, py + ts * 0.08, ts * 0.07, ts * 0.3);
        ctx.fillRect(px + ts * 0.75, py + ts * 0.08, ts * 0.07, ts * 0.3);
      }
    } else if (tipo === MK_DISPUTA) {
      // Estaca con un trapo rojo que se mueve.
      ctx.strokeStyle = "#5a3d22";
      ctx.lineWidth = Math.max(1, ts / 10);
      ctx.beginPath();
      ctx.moveTo(px + ts * 0.78, py + ts * 0.92);
      ctx.lineTo(px + ts * 0.78, py + ts * 0.14);
      ctx.stroke();
      const wv = Math.sin(time / 300) * ts * 0.05;
      ctx.fillStyle = "#d8402e";
      ctx.strokeStyle = "#5c1a12";
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(px + ts * 0.78, py + ts * 0.16);
      ctx.lineTo(px + ts * 0.42, py + ts * 0.24 + wv);
      ctx.lineTo(px + ts * 0.78, py + ts * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (tipo === MK_TURNO) {
      // Tres muescas en una tablita a un costado del pozo: la de hoy, encendida.
      ctx.fillStyle = "#6b5640";
      ctx.fillRect(px + ts * 0.06, py + ts * 0.04, ts * 0.88, ts * 0.2);
      for (let j = 0; j < 3; j++) {
        ctx.fillStyle = j === d ? "#7fd0ff" : "#2a2118";
        ctx.fillRect(px + ts * (0.14 + j * 0.28), py + ts * 0.07, ts * 0.16, ts * 0.14);
      }
    } else if (tipo === MK_LEYES) {
      const n = d & 7;
      const escrita = d >= 8;
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(cx, py + ts * 0.84, ts * 0.42, ts * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#a59d8f";
      ctx.strokeStyle = escrita ? "#d8b04a" : "#3b3833";
      ctx.lineWidth = escrita ? lw * 1.6 : lw;
      ctx.beginPath();
      ctx.moveTo(px + ts * 0.1, py + ts * 0.82);
      ctx.lineTo(px + ts * 0.16, py + ts * 0.36);
      ctx.lineTo(px + ts * 0.84, py + ts * 0.32);
      ctx.lineTo(px + ts * 0.9, py + ts * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f4efe2";
      if (escrita)
        for (let j = 0; j < Math.min(4, n); j++) {
          const yy = py + ts * (0.44 + j * 0.09);
          for (let q = 0; q < 5; q++) ctx.fillRect(px + ts * (0.24 + q * 0.11), yy, ts * 0.06, Math.max(1, ts * 0.04));
        }
      else
        for (let j = 0; j < n; j++) ctx.fillRect(px + ts * (0.24 + j * 0.1), py + ts * 0.46, Math.max(1, ts * 0.05), ts * 0.24);
    }
    ctx.restore();
  }
}
