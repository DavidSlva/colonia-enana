/**
 * Fase 6g, tramo 3 ("Hecho a mano"): lo que se dibuja de la elaboración encima del mapa y no cabe en el bundle de la
 * pantalla (tope de scripts/revisar-bundle.mjs). Se carga con import() junto con elab-ui.ts y se engancha a
 * `ENCIMA` de render.ts (el odre al cinto y la chispa de la mano encendida; desde los arreglos de la f7, la pose de
 * hilar y la azuela; desde la ficha G32, el delantal, las abarcas y el abrigo de tela), a `OBJETO` (tina con su nube de olor, telar, muebles, nicho; la manta sobre la cama y las tablas
 * que se secan) y a `POZAL` de agua-ui.ts (el pozal de cuero colgado sobre el brocal). Hasta que llega, eso no se dibuja (nada más cambia). Arte propio, en píxeles del
 * enano de 12 × 12 (u = ts / 12).
 */
import { ENCIMA, OBJETO } from "./render";
import { POZAL } from "./agua-ui";
import { ESTILO_COLORES } from "../content/formas";
import { FLAG_HILA, FLAG_AZUELA, FLAG_CURTE, FLAG_ABARCAS, FLAG_TELA } from "../core/protocol";

/** Madera de los muebles (clara y oscura), el borde de maestro y el agua de la tina. */
const MADERA = "#9a6a3a", MADERA_OSC = "#5e3e20", ORO = "#e6c25a", TINA_AGUA = "#3e3424";
/** Arreglos f7 (ficha G31): la hebra y el copo del huso; la tela cruda de la manta y su borde. */
const HEBRA = "#e8dfc6", TELA = "#d8cfb4", TELA_OSC = "#a89c7e";
/** Pardo del odre (cuero ahumado), su costura clara; oro de la chispa. */
const ODRE = "#6e4a2c", ODRE_CLARO = "#b08a5a", CHISPA = "#ffd75a", CHISPA_BLANCA = "#fff6cf";
/** Ficha G32: el delantal de curtir (cuero pardo verdoso, sus manchas y el borde), las abarcas y la trama de la tela. */
const DELANTAL = "#6b5a3a", DELANTAL_OSC = "#463a24", DELANTAL_CLARO = "#8f7a52";
const ABARCA = "#c8905a", ABARCA_TIRA = "#5a3a1e", ABARCA_SUELA = "#dcbc8a", TRAMA = "rgba(120, 104, 74, 0.35)";
/** Dónde van los pies en cada postura (columnas del arte de 12 px): quieto, paso abierto y paso junto (dwarf.ts). */
const PIES: readonly (readonly [number, number][])[] = [
  [[3, 2], [7, 2]],
  [[2, 2], [8, 2]],
  [[4, 4]],
];

/**
 * Encima del enano (cimiento 19, fichas G14 y S6): el odre colgado del cinto (2 × 2 px pardos a la derecha de la
 * cintura, con una costura clara) y la chispa dorada de la mano encendida (una cruz de 1 px que titila junto a la mano).
 */
export function encima(ctx: CanvasRenderingContext2D, px: number, py: number, ts: number, flags: number, chispa: number, time: number, child: boolean, estilo = -1, pies = 0): void {
  const u = ts / 12;
  const odre = flags & 0x8000;
  if (flags & 0x4000 && flags & FLAG_TELA && !child) abrigoTela(ctx, px, py, u, ts, estilo);
  // El estilo de la cultura (regla 9): el motivo de la colonia bordado en el borde del abrigo (FLAG_ABRIGO).
  else if (flags & 0x4000 && estilo >= 0 && ts >= 16) motivo(ctx, px + 3 * u, py + (child ? 8.5 : 6.5) * u, 6 * u, u * 0.6, estilo);
  // Ficha G32: el delantal de cuero de quien cuida la tina y las abarcas del abrigo de cuero curtido.
  if (flags & FLAG_CURTE && !child) delantal(ctx, px, py, u);
  if (flags & FLAG_ABARCAS && !child) abarcas(ctx, px, py, u, pies);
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
  // Arreglos f7 (ficha G31): la pose de hilar. El brazo en alto con la hebra, el huso colgando con la tortera que gira
  // (dos cuadros) y el copo de fibra bajo el otro brazo.
  if (flags & FLAG_HILA && !child) {
    const f = Math.floor(time / 220) & 1;
    ctx.fillStyle = "#d9a77e";
    ctx.fillRect(px + 9 * u, py + 3.5 * u, u, 2.5 * u);
    ctx.fillStyle = HEBRA;
    ctx.fillRect(px + 9.35 * u, py + 3.5 * u, Math.max(1, u * 0.3), 6 * u);
    ctx.fillStyle = MADERA_OSC;
    ctx.fillRect(px + 9.2 * u, py + 8.5 * u, Math.max(1, u * 0.6), 3 * u);
    ctx.fillStyle = "#8a847a";
    const w = (f ? 2.4 : 1.4) * u;
    ctx.fillRect(px + 9.5 * u - w / 2, py + 10 * u, w, u * 0.8);
    ctx.fillStyle = HEBRA;
    ctx.fillRect(px + 1 * u, py + 6 * u, 2 * u, 1.8 * u);
    ctx.fillRect(px + 1.5 * u, py + 5.5 * u, u, u * 0.6);
  }
  // Arreglos f7 (ficha G31): la azuela de quien hizo un mueble hoy. Mango de madera y hoja de piedra que sube y baja.
  if (flags & FLAG_AZUELA && !child) {
    const arriba = (Math.floor(time / 380) & 1) === 1;
    ctx.save();
    ctx.translate(px + 9 * u, py + 8.5 * u);
    ctx.rotate(arriba ? -0.9 : -0.2);
    ctx.fillStyle = MADERA;
    ctx.fillRect(0, -u * 0.4, 3.6 * u, u * 0.8);
    ctx.fillStyle = "#8d8a84";
    ctx.fillRect(3.2 * u, -u * 0.2, u * 0.9, 2 * u);
    ctx.fillStyle = "#c8c2b6";
    ctx.fillRect(3.2 * u, 1.4 * u, u * 0.9, u * 0.4);
    ctx.restore();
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
 * Ficha G32: el abrigo de tela, una capa de tela cruda más larga que la de piel (de los hombros a la cintura), con la
 * trama en cuadros de medio píxel y el motivo de la cultura en el borde; a menos de 16 px, una franja lisa.
 */
function abrigoTela(ctx: CanvasRenderingContext2D, px: number, py: number, u: number, ts: number, estilo: number): void {
  ctx.fillStyle = TELA;
  ctx.fillRect(px + 2.5 * u, py + 5 * u, 7 * u, 3.6 * u);
  ctx.fillStyle = TELA_OSC;
  ctx.fillRect(px + 2.5 * u, py + 5 * u, 7 * u, Math.max(1, u * 0.4));
  ctx.fillRect(px + 5.8 * u, py + 5.4 * u, Math.max(1, u * 0.4), 3.2 * u);
  if (ts >= 16) {
    ctx.fillStyle = TRAMA;
    for (let j = 0; j < 7; j++) for (let i = 0; i < 3; i++) if ((i + j) & 1) ctx.fillRect(px + (2.5 + j) * u, py + (5.5 + i) * u, u * 0.5, u * 0.5);
  }
  if (estilo >= 0 && ts >= 16) motivo(ctx, px + 2.7 * u, py + 7.8 * u, 6.6 * u, u * 0.7, estilo);
  else {
    ctx.fillStyle = "#a0624a";
    ctx.fillRect(px + 2.5 * u, py + 8 * u, 7 * u, Math.max(1, u * 0.5));
  }
}

/** Ficha G32: el delantal de curtir, peto y falda de cuero con la tira al cuello y dos manchas de la tina. */
function delantal(ctx: CanvasRenderingContext2D, px: number, py: number, u: number): void {
  const t = Math.max(1, u * 0.4);
  ctx.fillStyle = DELANTAL_OSC;
  ctx.fillRect(px + 4.2 * u, py + 5.8 * u, t, 1.4 * u);
  ctx.fillRect(px + 7.4 * u, py + 5.8 * u, t, 1.4 * u);
  ctx.fillStyle = DELANTAL;
  ctx.fillRect(px + 4 * u, py + 7 * u, 4 * u, 2 * u);
  ctx.fillRect(px + 3.2 * u, py + 9 * u, 5.6 * u, 1.2 * u);
  ctx.fillStyle = DELANTAL_CLARO;
  ctx.fillRect(px + 4 * u, py + 7 * u, 4 * u, t);
  ctx.fillStyle = DELANTAL_OSC;
  ctx.fillRect(px + 4.8 * u, py + 7.9 * u, u, u * 0.8);
  ctx.fillRect(px + 6.6 * u, py + 9.3 * u, u * 0.9, u * 0.6);
}

/** Ficha G32: las abarcas, el pie de cuero claro con la tira oscura y la suela, en la postura de los pies del cuadro. */
function abarcas(ctx: CanvasRenderingContext2D, px: number, py: number, u: number, pies: number): void {
  const t = Math.max(1, u * 0.35);
  for (const [x, w] of PIES[pies] ?? PIES[0]) {
    ctx.fillStyle = ABARCA;
    ctx.fillRect(px + x * u, py + 10 * u, w * u, u);
    ctx.fillStyle = ABARCA_TIRA;
    ctx.fillRect(px + x * u, py + 10.25 * u, w * u, t);
    ctx.fillStyle = ABARCA_SUELA;
    ctx.fillRect(px + (x - 0.2) * u, py + 10.8 * u, (w + 0.4) * u, t);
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
    // Arreglos f7 (ficha G31): mientras curte, la nube de olor completa, del radio en que se siente (OLOR_R = 4
    // casillas): una mancha verde pálida muy tenue y cinco jirones que suben desde la tina y se deshacen.
    if (n > 0) nube(ctx, px + 6 * u, py + 6 * u, ts, time);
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
  } else if (tipo === 46) {
    // Salas equipadas (systems/salas.ts): la mesa, el banco y la lámpara de piedra (n = tinte × 256 + forma × 8 + grado).
    // Parte 3: el tinte dice el material (7 madera, 8 barro cocido); las patas y sombras, del mismo tono más oscuro.
    // Parte 5: n >> 12, los escalones que el material no dice (torneada, herrajes; la vasija: 1 vidriada, 2 de vidrio);
    // tinte 10 bronce, 12 cobre (la lámpara blanca), 13 hierro.
    const f = (n >> 3) & 31, g = n & 7, tinte = (n >> 8) & 15, extra = n >> 12;
    const base = tinte === 7 ? "#9a6a3a" : tinte === 8 ? "#b8683a" : tinte === 10 ? "#c08a44" : "#a8a296";
    const osc = tinte === 7 ? "#5e3e20" : tinte === 8 ? "#6e3a20" : "#7a746a";
    ctx.fillStyle = base;
    if (f === 26) {
      ctx.fillRect(px + 5 * u, py + 4 * u, 2 * u, 6.5 * u);
      ctx.fillRect(px + 3.5 * u, py + 3 * u, 5 * u, 1.5 * u);
      // La blanca: un globo claro que no parpadea; las otras, su llama.
      ctx.fillStyle = tinte === 12 ? "#f4f6ff" : (Math.floor(time / 220) & 1) ? "#ffc060" : "#ff9a3a";
      ctx.fillRect(px + 5.2 * u, py + 1.4 * u, 1.6 * u, 1.6 * u);
    } else if (f === 7) {
      // La vasija de la despensa: panza y cuello, vidriada (verde) o de vidrio (clara, con un brillo).
      ctx.fillStyle = extra >= 2 ? "#9fd4dc" : extra === 1 ? "#3f8a76" : "#b8683a";
      ctx.fillRect(px + 3.5 * u, py + 5 * u, 5 * u, 5.5 * u);
      ctx.fillRect(px + 4.8 * u, py + 3.2 * u, 2.4 * u, 2 * u);
      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.fillRect(px + 4.2 * u, py + 5.8 * u, 0.8 * u, 2.4 * u);
    } else if (f === 27) {
      // Taller y despensa completos: el tajo del taller (bloque bajo, cara clara y una muesca).
      ctx.fillRect(px + 2.5 * u, py + 5.5 * u, 7 * u, 5 * u);
      ctx.fillStyle = "#d0cabe";
      ctx.fillRect(px + 2 * u, py + 4.6 * u, 8 * u, 1.2 * u);
      ctx.fillStyle = "#6e6a62";
      ctx.fillRect(px + 7.2 * u, py + 4.6 * u, 1.4 * u, 0.8 * u);
      if (tinte === 10 || tinte === 13) {
        // Parte 5: la abrazadera de bronce o de hierro.
        ctx.fillStyle = tinte === 10 ? "#c08a44" : "#55585e";
        ctx.fillRect(px + 2.5 * u, py + 7.4 * u, 7 * u, 0.9 * u);
      }
    } else if (f === 28) {
      // El anaquel de la despensa: dos losas sobre pilares, con un fardo y un cuenco.
      ctx.fillRect(px + 1.5 * u, py + 3 * u, u, 7.5 * u);
      ctx.fillRect(px + 9.5 * u, py + 3 * u, u, 7.5 * u);
      ctx.fillStyle = "#d0cabe";
      ctx.fillRect(px + 1 * u, py + 3.5 * u, 10 * u, u);
      ctx.fillRect(px + 1 * u, py + 7.5 * u, 10 * u, u);
      ctx.fillStyle = "#b89a62";
      ctx.fillRect(px + 3 * u, py + 5.6 * u, 2.5 * u, 1.9 * u);
      ctx.fillStyle = "#b0683a";
      ctx.fillRect(px + 6.5 * u, py + 1.8 * u, 2 * u, 1.7 * u);
    } else if (f === 12) {
      // Parte 2: el arcón de piedra del dormitorio.
      ctx.fillRect(px + 2 * u, py + 5 * u, 8 * u, 5 * u);
      ctx.fillStyle = "#d0cabe";
      ctx.fillRect(px + 1.6 * u, py + 4.2 * u, 8.8 * u, 1.2 * u);
      ctx.fillStyle = osc;
      ctx.fillRect(px + 5.4 * u, py + 6.4 * u, 1.2 * u, 1.2 * u);
      if (extra > 0) {
        // Parte 5: los herrajes de hierro (dos bandas).
        ctx.fillStyle = "#4a4c50";
        ctx.fillRect(px + 3.4 * u, py + 4.2 * u, 0.8 * u, 6 * u);
        ctx.fillRect(px + 7.8 * u, py + 4.2 * u, 0.8 * u, 6 * u);
      }
    } else if (f === 11) {
      ctx.fillRect(px + 1 * u, py + 4.5 * u, 10 * u, 2 * u);
      ctx.fillStyle = osc;
      ctx.fillRect(px + 2 * u, py + 6.5 * u, 2 * u, 4 * u);
      ctx.fillRect(px + 8 * u, py + 6.5 * u, 2 * u, 4 * u);
      if (extra > 0) {
        // Parte 5: torneada, el bulbo de cada pata.
        ctx.fillStyle = base;
        ctx.fillRect(px + 1.6 * u, py + 7.8 * u, 2.8 * u, 1.2 * u);
        ctx.fillRect(px + 7.6 * u, py + 7.8 * u, 2.8 * u, 1.2 * u);
      }
    } else {
      ctx.fillRect(px + 2 * u, py + 6.5 * u, 8 * u, 1.5 * u);
      ctx.fillStyle = osc;
      ctx.fillRect(px + 2.5 * u, py + 8 * u, 1.5 * u, 2.5 * u);
      ctx.fillRect(px + 8 * u, py + 8 * u, 1.5 * u, 2.5 * u);
      if (extra > 0) {
        ctx.fillStyle = base;
        ctx.fillRect(px + 2.1 * u, py + 8.8 * u, 2.3 * u, 0.9 * u);
        ctx.fillRect(px + 7.6 * u, py + 8.8 * u, 2.3 * u, 0.9 * u);
      }
    }
    if (g >= 3) {
      ctx.fillStyle = "rgba(255, 240, 180, 0.8)";
      ctx.fillRect(px + 9.5 * u, py + 4 * u, u * 0.8, u * 0.8);
    }
  } else if (tipo === 17) {
    // Arreglos f7 (ficha G31): la manta de tela doblada a los pies del jergón, con una franja y el motivo de la cultura.
    ctx.fillStyle = TELA;
    ctx.fillRect(px + 2.5 * u, py + 7.6 * u, 7 * u, 2.4 * u);
    ctx.fillStyle = TELA_OSC;
    ctx.fillRect(px + 2.5 * u, py + 9.4 * u, 7 * u, u * 0.6);
    ctx.fillRect(px + 2.5 * u, py + 7.6 * u, u * 0.5, 2.4 * u);
    if (estilo >= 0 && ts >= 16) motivo(ctx, px + 3.2 * u, py + 8 * u, 6 * u, u * 0.7, estilo);
    else {
      ctx.fillStyle = "#a0624a";
      ctx.fillRect(px + 3.2 * u, py + 8.3 * u, 6 * u, u * 0.5);
    }
  } else if (tipo === 18) {
    // Arreglos f7 (ficha G31): el montón de tablas secándose junto al banco: tres tablas sobre separadores cruzados.
    for (let j = 0; j < 3; j++) {
      const y = py + (3.6 - j * 1.3) * u;
      ctx.fillStyle = MADERA_OSC;
      ctx.fillRect(px + 1.2 * u, y + u * 0.8, u * 0.6, u * 0.5);
      ctx.fillRect(px + 4.6 * u, y + u * 0.8, u * 0.6, u * 0.5);
      ctx.fillStyle = j & 1 ? "#b88a52" : "#c9a06a";
      ctx.fillRect(px + 0.4 * u, y, 5.6 * u, u * 0.8);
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

/** La nube de olor de la tina (ficha G31): radio de OLOR_R casillas (4), centrada en la tina. */
function nube(ctx: CanvasRenderingContext2D, cx: number, cy: number, ts: number, time: number): void {
  const r = 4 * ts;
  const g = ctx.createRadialGradient(cx, cy, ts * 0.5, cx, cy, r);
  g.addColorStop(0, "rgba(196, 214, 140, 0.30)");
  g.addColorStop(0.75, "rgba(196, 214, 140, 0.14)");
  g.addColorStop(1, "rgba(196, 214, 140, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  // Jirones: cada uno sale de la tina, se aleja en su dirección y se apaga (un ciclo de ~4 s, desfasados).
  for (let j = 0; j < 7; j++) {
    const t = (time / 4000 + j / 7) % 1;
    const a = j * 0.8976 + 0.4;
    const d = (0.2 + t * 0.75) * r;
    ctx.fillStyle = `rgba(214, 228, 160, ${(0.5 * (1 - t)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8 - t * ts * 0.6, ts * (0.16 + t * 0.32), 0, Math.PI * 2);
    ctx.fill();
  }
}

ENCIMA.f = encima;
OBJETO.f = objeto;
POZAL.f = pozal;
