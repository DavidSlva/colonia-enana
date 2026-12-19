/**
 * Fase 6g, tramo 3 ("Hecho a mano"): lo que se dibuja de la elaboración encima del mapa y no cabe en el bundle de la
 * pantalla (tope de scripts/revisar-bundle.mjs). Se carga con import() junto con elab-ui.ts y se engancha a
 * `ENCIMA` de render.ts (el odre al cinto y la chispa de la mano encendida) y a `POZAL` de agua-ui.ts (el pozal de
 * cuero colgado sobre el brocal). Hasta que llega, eso no se dibuja (nada más cambia). Arte propio, en píxeles del
 * enano de 12 × 12 (u = ts / 12).
 */
import { ENCIMA } from "./render";
import { POZAL } from "./agua-ui";

/** Pardo del odre (cuero ahumado), su costura clara; oro de la chispa. */
const ODRE = "#6e4a2c", ODRE_CLARO = "#b08a5a", CHISPA = "#ffd75a", CHISPA_BLANCA = "#fff6cf";

/**
 * Encima del enano (cimiento 19, fichas G14 y S6): el odre colgado del cinto (2 × 2 px pardos a la derecha de la
 * cintura, con una costura clara) y la chispa dorada de la mano encendida (una cruz de 1 px que titila junto a la mano).
 */
export function encima(ctx: CanvasRenderingContext2D, px: number, py: number, ts: number, odre: number, chispa: number, time: number, child: boolean): void {
  const u = ts / 12;
  if (odre) {
    const y = py + (child ? 9 : 8) * u;
    ctx.fillStyle = ODRE;
    ctx.fillRect(px + 8 * u, y, 2 * u, 2 * u);
    ctx.fillStyle = ODRE_CLARO;
    ctx.fillRect(px + 8 * u, y, 2 * u, Math.max(1, u * 0.5));
  }
  if (chispa) {
    // Dos cuadros: la chispa sube y baja un píxel y cambia de brillo (~4 veces por segundo).
    const f = Math.floor(time / 250) & 1;
    const cx = px + 10.5 * u, cy = py + (f ? 3.5 : 4.5) * u;
    ctx.fillStyle = f ? CHISPA_BLANCA : CHISPA;
    ctx.fillRect(cx - u / 2, cy - u * 1.5, u, u * 3);
    ctx.fillRect(cx - u * 1.5, cy - u / 2, u * 3, u);
  }
}

/**
 * El pozal (ficha G7): sobre el brocal, un travesaño con la cuerda y el pozal de cuero colgando, que baja y sube
 * despacio; sin pozal (`pz` = 2), la cuerda sola con la punta deshilachada.
 */
export function pozal(ctx: CanvasRenderingContext2D, cx: number, cy: number, ts: number, pz: number, time: number): void {
  const lw = Math.max(1, ts / 16);
  ctx.save();
  ctx.lineWidth = lw;
  // Travesaño de madera sobre el brocal.
  ctx.strokeStyle = "#5a3d22";
  ctx.beginPath();
  ctx.moveTo(cx - ts * 0.42, cy - ts * 0.36);
  ctx.lineTo(cx + ts * 0.42, cy - ts * 0.36);
  ctx.stroke();
  const baja = pz === 1 ? (Math.sin(time / 900) + 1) * ts * 0.06 : 0;
  const y1 = cy - ts * 0.12 + baja;
  ctx.strokeStyle = "#c9b183";
  ctx.beginPath();
  ctx.moveTo(cx, cy - ts * 0.36);
  ctx.lineTo(cx, y1);
  ctx.stroke();
  if (pz === 1) {
    // Pozal de cuero: un trapecio pardo con el borde claro.
    const w = ts * 0.22, h = ts * 0.18;
    ctx.fillStyle = ODRE;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, y1);
    ctx.lineTo(cx + w / 2, y1);
    ctx.lineTo(cx + w * 0.35, y1 + h);
    ctx.lineTo(cx - w * 0.35, y1 + h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = ODRE_CLARO;
    ctx.fillRect(cx - w / 2, y1, w, Math.max(1, lw));
  } else {
    // Sin pozal: la punta de la cuerda abierta en tres hebras.
    ctx.beginPath();
    for (const d of [-1, 0, 1]) {
      ctx.moveTo(cx, y1);
      ctx.lineTo(cx + d * ts * 0.05, y1 + ts * 0.07);
    }
    ctx.stroke();
  }
  ctx.restore();
}

ENCIMA.f = encima;
POZAL.f = pozal;
