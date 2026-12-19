/**
 * Fase 6g, tramo 3 ("Hecho a mano"): lo que se dibuja de la elaboración encima del mapa y no cabe en el bundle de la
 * pantalla (tope de scripts/revisar-bundle.mjs). Se carga con import() junto con elab-ui.ts y se engancha a
 * `ENCIMA` de render.ts (el odre al cinto y la chispa de la mano encendida) y a `POZAL` de agua-ui.ts (el pozal de
 * cuero colgado sobre el brocal). Hasta que llega, eso no se dibuja (nada más cambia). Arte propio, en píxeles del
 * enano de 12 × 12 (u = ts / 12).
 */
import { ENCIMA, OBJETO } from "./render";
import { POZAL } from "./agua-ui";
import { ESTILO_COLORES } from "../content/formas";

/** Pardo del odre (cuero ahumado), su costura clara; oro de la chispa. */
const ODRE = "#6e4a2c", ODRE_CLARO = "#b08a5a", CHISPA = "#ffd75a", CHISPA_BLANCA = "#fff6cf";

/**
 * Encima del enano (cimiento 19, fichas G14 y S6): el odre colgado del cinto (2 × 2 px pardos a la derecha de la
 * cintura, con una costura clara) y la chispa dorada de la mano encendida (una cruz de 1 px que titila junto a la mano).
 */
export function encima(ctx: CanvasRenderingContext2D, px: number, py: number, ts: number, flags: number, chispa: number, time: number, child: boolean, estilo = -1): void {
  const u = ts / 12;
  const odre = flags & 0x8000;
  // El estilo de la cultura (regla 9): el motivo de la colonia bordado en el borde del abrigo (FLAG_ABRIGO).
  if (flags & 0x4000 && estilo >= 0 && ts >= 16) motivo(ctx, px + 3 * u, py + (child ? 8.5 : 6.5) * u, 6 * u, u * 0.6, estilo);
  // El aprendiz (E10): un brazo estirado hacia adelante, como quien alcanza la pieza que le pasan.
  if (flags & 0x200) {
    ctx.fillStyle = "#d9a77e";
    ctx.fillRect(px + 9 * u, py + 6.5 * u, 2 * u, u);
    ctx.fillStyle = "#7a5232";
    ctx.fillRect(px + 8.5 * u, py + 6.5 * u, u * 0.7, u);
  }
  // El niño que juega a hacer (E10): una vasijita de barro en la mano.
  if (flags & 0x400) {
    ctx.fillStyle = "#b0683a";
    ctx.fillRect(px + 8.5 * u, py + 9 * u, 1.6 * u, 1.4 * u);
    ctx.fillStyle = "#d89a6a";
    ctx.fillRect(px + 8.3 * u, py + 8.8 * u, 2 * u, Math.max(1, u * 0.4));
  }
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

/**
 * El motivo de una cultura en una franja (regla 9): espirales, zigzag, puntos, ondas, rombos o cuerda, en su color
 * preferido. A menos de 16 px por casilla no se dibuja (no se leería).
 */
export function motivo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, idx: number): void {
  const col = ESTILO_COLORES[idx % ESTILO_COLORES.length];
  ctx.save();
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(1, h / 2);
  const paso = Math.max(h * 1.6, 2);
  const m = idx % 6;
  ctx.beginPath();
  for (let cx = x + paso / 2; cx < x + w; cx += paso) {
    if (m === 0) {
      ctx.moveTo(cx + h / 2, y + h / 2);
      ctx.arc(cx, y + h / 2, h / 2, 0, Math.PI * 1.5);
    } else if (m === 1) {
      ctx.moveTo(cx - paso / 2, y + h);
      ctx.lineTo(cx, y);
      ctx.lineTo(cx + paso / 2, y + h);
    } else if (m === 2) ctx.rect(cx - h / 3, y + h / 3, (h * 2) / 3, (h * 2) / 3);
    else if (m === 3) {
      ctx.moveTo(cx - paso / 2, y + h / 2);
      ctx.quadraticCurveTo(cx - paso / 4, y, cx, y + h / 2);
      ctx.quadraticCurveTo(cx + paso / 4, y + h, cx + paso / 2, y + h / 2);
    } else if (m === 4) {
      ctx.moveTo(cx, y);
      ctx.lineTo(cx + h / 2, y + h / 2);
      ctx.lineTo(cx, y + h);
      ctx.lineTo(cx - h / 2, y + h / 2);
      ctx.closePath();
    } else {
      ctx.moveTo(cx - h / 2, y + h);
      ctx.lineTo(cx + h / 2, y);
    }
  }
  if (m === 2) ctx.fill();
  else ctx.stroke();
  ctx.restore();
}

/** Madera de los muebles (clara y oscura), el borde de maestro y el agua de la tina. */
const MADERA = "#9a6a3a", MADERA_OSC = "#5e3e20", ORO = "#e6c25a", TINA_AGUA = "#3e3424";

/**
 * Los objetos de la elaboración del tramo 3 (tipos de vista.ts), en píxeles de la casilla (u = ts / 12): la tina de
 * curtir (13: dos tinas de barro con agua oscura, las pieles colgando y el olor; n pieles), el telar de pesas (14: dos
 * palos, los hilos y las piedras; con n = 1 los hilos tiemblan), un mueble (15: mesa, arcón o estante según n >> 3,
 * con brillo desde fino) y el nicho de la pieza de prueba (16: arco en la roca con la pieza y el borde dorado). Sobre
 * las vasijas (3) y el banco (11), el motivo de la cultura.
 */
export function objeto(ctx: CanvasRenderingContext2D, tipo: number, px: number, py: number, ts: number, n: number, time: number, estilo: number): void {
  const u = ts / 12;
  ctx.save();
  if (tipo === 3 || tipo === 11) {
    if (estilo >= 0 && ts >= 16) motivo(ctx, px + 2 * u, py + (tipo === 3 ? 7.5 : 6) * u, 8 * u, u * 0.7, estilo);
  } else if (tipo === 13) {
    for (const dx of [1, 6.5]) {
      ctx.fillStyle = "#8a5a3a";
      ctx.fillRect(px + dx * u, py + 6 * u, 4.5 * u, 4.5 * u);
      ctx.fillStyle = TINA_AGUA;
      ctx.fillRect(px + (dx + 0.6) * u, py + 6.6 * u, 3.3 * u, 1.4 * u);
    }
    if (n > 0) {
      ctx.fillStyle = "#a07a52";
      for (let j = 0; j < Math.min(3, n); j++) ctx.fillRect(px + (2 + j * 3) * u, py + 2 * u, 2 * u, 3.5 * u);
      ctx.fillStyle = "#5a3d22";
      ctx.fillRect(px + 1 * u, py + 1.6 * u, 10 * u, Math.max(1, u * 0.5));
    }
    // El olor: tres puntos verde pálido que suben despacio.
    const t = (time / 1400) % 1;
    ctx.fillStyle = "rgba(190, 210, 150, 0.6)";
    for (let j = 0; j < 3; j++) ctx.fillRect(px + (3 + j * 3) * u, py + (5 - ((t + j / 3) % 1) * 4) * u, u, u);
  } else if (tipo === 14) {
    ctx.fillStyle = MADERA_OSC;
    ctx.fillRect(px + 2 * u, py + 1 * u, u, 10 * u);
    ctx.fillRect(px + 9 * u, py + 1 * u, u, 10 * u);
    ctx.fillRect(px + 2 * u, py + 1 * u, 8 * u, u);
    const mueve = n ? (Math.floor(time / 300) & 1) * u * 0.3 : 0;
    ctx.fillStyle = "#e0d4b8";
    for (let j = 0; j < 5; j++) ctx.fillRect(px + (3.2 + j * 1.3) * u + (j & 1 ? mueve : 0), py + 2 * u, Math.max(1, u * 0.35), 6.5 * u);
    ctx.fillStyle = "#8a847a";
    for (let j = 0; j < 5; j++) ctx.fillRect(px + (3 + j * 1.3) * u, py + 8.5 * u, u * 0.9, u * 0.9);
    if (estilo >= 0 && ts >= 16) motivo(ctx, px + 3 * u, py + 4.5 * u, 6 * u, u * 0.7, estilo);
  } else if (tipo === 15) {
    const f = n >> 3, g = n & 7;
    ctx.fillStyle = MADERA;
    if (f === 11) {
      ctx.fillRect(px + 1.5 * u, py + 5 * u, 9 * u, 1.5 * u);
      ctx.fillStyle = MADERA_OSC;
      ctx.fillRect(px + 2.5 * u, py + 6.5 * u, u, 4 * u);
      ctx.fillRect(px + 8.5 * u, py + 6.5 * u, u, 4 * u);
    } else if (f === 12) {
      ctx.fillRect(px + 2 * u, py + 5 * u, 8 * u, 5.5 * u);
      ctx.fillStyle = MADERA_OSC;
      ctx.fillRect(px + 2 * u, py + 5 * u, 8 * u, u);
      ctx.fillRect(px + 5.5 * u, py + 6 * u, u, 1.5 * u);
    } else {
      ctx.fillRect(px + 1.5 * u, py + 3 * u, 9 * u, u);
      ctx.fillRect(px + 1.5 * u, py + 7 * u, 9 * u, u);
      ctx.fillStyle = "#b0683a";
      ctx.fillRect(px + 3 * u, py + 1.5 * u, 1.5 * u, 1.5 * u);
      ctx.fillRect(px + 7 * u, py + 5.5 * u, 1.5 * u, 1.5 * u);
    }
    if (estilo >= 0 && ts >= 16) motivo(ctx, px + 2.5 * u, py + (f === 13 ? 8.2 : 5.6) * u, 7 * u, u * 0.6, estilo);
    if (g >= 3) {
      ctx.fillStyle = "rgba(255, 240, 180, 0.8)";
      ctx.fillRect(px + 9 * u, py + 4.5 * u, u * 0.8, u * 0.8);
    }
  } else if (tipo === 16) {
    ctx.fillStyle = "#2a2420";
    ctx.beginPath();
    ctx.moveTo(px + 3 * u, py + 10.5 * u);
    ctx.lineTo(px + 3 * u, py + 5 * u);
    ctx.arc(px + 6 * u, py + 5 * u, 3 * u, Math.PI, 0);
    ctx.lineTo(px + 9 * u, py + 10.5 * u);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ORO;
    ctx.lineWidth = Math.max(1, ts / 20);
    ctx.stroke();
    ctx.fillStyle = n === 7 ? "#b0683a" : "#c8c2b6";
    ctx.fillRect(px + 5 * u, py + 6 * u, 2 * u, 3 * u);
    ctx.fillStyle = MADERA_OSC;
    ctx.fillRect(px + 5.7 * u, py + 8 * u, u * 0.6, 2 * u);
  }
  ctx.restore();
}

ENCIMA.f = encima;
OBJETO.f = objeto;
POZAL.f = pozal;
