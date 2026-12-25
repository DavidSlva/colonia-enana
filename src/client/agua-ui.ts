/**
 * Fase 6b, agua viva (segunda parte) en la pantalla: lo que se ve en el mapa (puestos de pesca, nasas, pozos, acequias,
 * la gota de "Detrás hay agua", la vega avisada, el limo y la grieta de una filtración) y lo que dice la tarjeta de la
 * casilla, con sus botones (desde la 6b-3, en agua-aparte.ts, que se carga aparte). Sin estado: dibuja y arma HTML con lo que manda el worker (Snapshot.aguaObj, TileMsg.agua;
 * el núcleo en src/core/systems/agua-obras.ts).
 *
 * Los botones llevan data-act="agua" y data-do = nasa | pozo | picar | tapar | canal | desague (la acequia se quita con el 🗑 Demoler de la tarjeta), con data-on
 * ("1" poner, "0" quitar). main.ts los conecta.
 */
import type { AguaTileInfo } from "../core/systems/agua-obras";

/** Tipos de objeto (iguales a AguaObj de agua-obras.ts; const enum no cruza al cliente sin importar el núcleo). */
const PUESTO = 1, NASA = 2, POZO = 3, ACEQUIA = 4, GOTA = 5, VEGA = 6, LIMO = 7, GRIETA = 8;
/** Fase 6b-3: chimenea (9) a sumidero (14) se dibujan y explican en agua-aparte.ts, que se carga aparte (el bundle de la pantalla tiene tope). */
const CHIMENEA = 9, SUMIDERO = 14;
/** Fase 6g, tramo 3: el pozal sobre el brocal; lo pone client/hecho-aparte.ts al cargar. */
export const POZAL: { f?: (ctx: CanvasRenderingContext2D, cx: number, cy: number, ts: number, pz: number, time: number) => void } = {};
let aireMod: typeof import("./agua-aparte") | null = null;
void import("./agua-aparte").then((mod) => (aireMod = mod));
export const aireHint = (t: "chimney" | "cistern"): string => aireMod?.AIRE_HINT[t] ?? "";

/** Las líneas y botones del agua en la tarjeta de una casilla (fase 6b-3: en agua-aparte.ts, que se carga al empezar). */
export function aguaTileHtml(a: AguaTileInfo): string {
  return aireMod ? aireMod.aguaTarjeta(a) : "";
}

/**
 * Dibuja los objetos del agua (de a cuatro: tipo, x, y, estado) en el rectángulo visible [tx0, tx1) × [ty0, ty1).
 * ts = lado de la casilla en px del canvas; (ox, oy) = esquina de la casilla 0,0.
 */
export function drawAguaObj(ctx: CanvasRenderingContext2D, o: Int16Array, ts: number, ox: number, oy: number, tx0: number, ty0: number, tx1: number, ty1: number, time: number): void {
  const lw = Math.max(1, ts / 14);
  for (let k = 0; k + 3 < o.length; k += 4) {
    const tipo = o[k], x = o[k + 1], y = o[k + 2];
    let e = o[k + 3];
    if (x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
    const px = ox + x * ts, py = oy + y * ts, cx = px + ts / 2, cy = py + ts / 2;
    ctx.save();
    ctx.lineWidth = lw;
    switch (tipo) {
      case PUESTO: {
        // Estaca en la orilla con un sedal y un corcho rojo que flota. La pesca por su cuenta: 1 = fantasma (mañana
        // pescan: a medias), 2 = la orilla descansa (sin corcho).
        if (e === 1) ctx.globalAlpha = 0.45;
        ctx.strokeStyle = "#5a3d22";
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.18, py + ts * 0.85);
        ctx.lineTo(px + ts * 0.3, py + ts * 0.2);
        ctx.stroke();
        ctx.strokeStyle = "rgba(240, 240, 230, 0.7)";
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.3, py + ts * 0.2);
        ctx.quadraticCurveTo(px + ts * 0.6, py + ts * 0.3, px + ts * 0.65, py + ts * 0.6);
        ctx.stroke();
        if (e !== 2) {
          ctx.fillStyle = "#d94a3a";
          ctx.beginPath();
          ctx.arc(px + ts * 0.65, py + ts * 0.62 + Math.sin(time / 300) * ts * 0.03, Math.max(1.5, ts * 0.09), 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case NASA: {
        // Cesto de mimbre en forma de embudo, medio hundido; con peces, un brillo plateado dentro.
        ctx.globalAlpha = e === 0 ? 0.45 : 1;
        ctx.fillStyle = "#a9824a";
        ctx.strokeStyle = "#5e4422";
        ctx.beginPath();
        ctx.ellipse(cx, cy, ts * 0.32, ts * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        for (let j = -2; j <= 2; j++) {
          ctx.moveTo(cx + j * ts * 0.1, cy - ts * 0.17);
          ctx.lineTo(cx + j * ts * 0.06, cy + ts * 0.17);
        }
        ctx.stroke();
        ctx.fillStyle = "#3a2a14";
        ctx.beginPath();
        ctx.ellipse(cx - ts * 0.22, cy, ts * 0.07, ts * 0.11, 0, 0, Math.PI * 2);
        ctx.fill();
        if (e === 2) {
          ctx.fillStyle = "#dfe8ee";
          ctx.fillRect(cx, cy - ts * 0.04, ts * 0.14, ts * 0.06);
        }
        break;
      }
      case POZO: {
        // Fase 6g, tramo 3: el pozal (1 colgado, 2 sin pozal) va en los bits de arriba; lo dibuja hecho-aparte.ts.
        const pz = e >> 4;
        e &= 15;
        if (pz && e === 1) POZAL.f?.(ctx, cx, cy, ts, pz, time);
        // Brocal de piedra con el agua oscura adentro (en obra: el hueco y piedras sueltas; seco: barro).
        ctx.globalAlpha = e === 0 ? 0.6 : 1;
        ctx.fillStyle = "#8d8a84";
        ctx.beginPath();
        ctx.arc(cx, cy, ts * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#4e4b47";
        ctx.stroke();
        ctx.fillStyle = e === 1 ? "#1f4f78" : e === 2 ? "#6b5236" : "#1b1714";
        ctx.beginPath();
        ctx.arc(cx, cy, ts * 0.24, 0, Math.PI * 2);
        ctx.fill();
        if (e === 1) {
          ctx.fillStyle = "rgba(190, 225, 255, 0.6)";
          ctx.fillRect(cx - ts * 0.1, cy - ts * 0.05 + Math.sin(time / 500) * ts * 0.02, ts * 0.12, Math.max(1, ts * 0.04));
        }
        break;
      }
      case ACEQUIA: {
        // Canal de piedra: dos bordes grises y el agua en el medio, unido a la casilla anterior (o a la orilla).
        const st = e & 7, dir = e >> 3;
        const w = ts * 0.34;
        const seg = (x0: number, y0: number, x1: number, y1: number) => {
          // Tramos que se tocan de punta a punta (sin redondear): el borde de uno no pisa el agua del anterior.
          ctx.lineCap = dir ? "butt" : "round";
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          // VIS6-08: un borde oscuro de 1 px a cada lado, para que en gris el canal no se pierda en el pasto claro.
          ctx.strokeStyle = "#24211d";
          ctx.lineWidth = w + lw * 4;
          ctx.stroke();
          ctx.strokeStyle = "#7c7870";
          ctx.lineWidth = w + lw * 2;
          ctx.stroke();
          ctx.strokeStyle = st === 1 ? "#3d86c6" : st === 2 ? "#6b5236" : st === 3 ? "#5a4026" : "#2a2420";
          ctx.lineWidth = w;
          ctx.stroke();
        };
        ctx.globalAlpha = st === 0 ? 0.5 : 1;
        const fx = dir === 1 ? px : dir === 2 ? px + ts : cx;
        const fy = dir === 3 ? py : dir === 4 ? py + ts : cy;
        // Desde el centro de la casilla anterior (o de la orilla): el cauce se ve seguido, sin cortes entre casillas.
        if (dir) seg(2 * fx - cx, 2 * fy - cy, cx, cy);
        else seg(cx - ts * 0.01, cy, cx + ts * 0.01, cy);
        if (st === 1) {
          // Brillo que corre por el agua.
          ctx.fillStyle = "rgba(200, 232, 255, 0.7)";
          const f = ((time / 600) % 1) * 0.6 + 0.2;
          ctx.fillRect(fx + (cx - fx) * f - lw, fy + (cy - fy) * f - lw, lw * 2, lw * 2);
        }
        break;
      }
      case GOTA: {
        // La gota de "Detrás hay agua": azul, sobre la roca que no se marcó (estado 0); más chica y en la esquina
        // sobre la marca de picar ya confirmada con "Picar igual" (estado 1).
        const k = e === 1 ? 0.5 : 1;
        const gx = e === 1 ? px + ts * 0.72 : cx;
        const gy = e === 1 ? py + ts * 0.02 : py;
        ctx.fillStyle = "rgba(70, 150, 230, 0.9)";
        ctx.strokeStyle = "#f2f6ff";
        ctx.beginPath();
        ctx.moveTo(gx, gy + ts * 0.18 * k);
        ctx.quadraticCurveTo(gx + ts * 0.3 * k, gy + ts * 0.65 * k, gx, gy + ts * 0.82 * k);
        ctx.quadraticCurveTo(gx - ts * 0.3 * k, gy + ts * 0.65 * k, gx, gy + ts * 0.18 * k);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case VEGA: {
        // La vega avisada: rayas azules que laten (la crecida llega).
        const a = 0.45 + 0.2 * Math.sin(time / 400);
        ctx.strokeStyle = `rgba(80, 160, 230, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(px, py + ts * 0.35);
        ctx.lineTo(px + ts, py + ts * 0.25);
        ctx.moveTo(px, py + ts * 0.75);
        ctx.lineTo(px + ts, py + ts * 0.65);
        ctx.stroke();
        break;
      }
      case LIMO: {
        // Limo: manchas pardo oscuro, húmedas.
        ctx.fillStyle = "rgba(70, 50, 30, 0.35)";
        ctx.fillRect(px + ts * 0.1, py + ts * 0.55, ts * 0.45, ts * 0.2);
        ctx.fillRect(px + ts * 0.45, py + ts * 0.2, ts * 0.4, ts * 0.18);
        break;
      }
      case GRIETA: {
        // La grieta: una raya quebrada blanca y salpicaduras (al taparla, piedras).
        ctx.strokeStyle = "rgba(235, 245, 255, 0.9)";
        ctx.lineWidth = Math.max(1, ts / 10);
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.25, py + ts * 0.2);
        ctx.lineTo(px + ts * 0.45, py + ts * 0.45);
        ctx.lineTo(px + ts * 0.35, py + ts * 0.6);
        ctx.lineTo(px + ts * 0.7, py + ts * 0.85);
        ctx.stroke();
        if (e === 1) {
          ctx.fillStyle = "#8d8a84";
          ctx.fillRect(px + ts * 0.55, py + ts * 0.15, ts * 0.22, ts * 0.18);
          ctx.fillRect(px + ts * 0.15, py + ts * 0.65, ts * 0.2, ts * 0.16);
        }
        break;
      }
      default:
        if (tipo >= CHIMENEA && tipo <= SUMIDERO) aireMod?.drawAireObj(ctx, tipo, x, y, e, px, py, cx, cy, ts, lw, time);
    }
    ctx.restore();
  }
}

/** Las casillas del trazo en L de una acequia (primero a lo ancho, después a lo alto), para la vista previa. */
export function canalCells(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const out: [number, number][] = [];
  const sx = x1 >= x0 ? 1 : -1, sy = y1 >= y0 ? 1 : -1;
  for (let x = x0; x !== x1 + sx; x += sx) out.push([x, y0]);
  for (let y = y0 + sy; y !== y1 + sy; y += sy) out.push([x1, y]);
  return out;
}
