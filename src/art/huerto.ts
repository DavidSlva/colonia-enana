/**
 * Fase 6f ("Huertos vivos"; fichas finas del tramo 1 en docs/diseno.md, V6F): lo que se ve de un bancal, dibujado en
 * código a 12×12 (el tamaño de la casilla del arte) sobre la casilla de huerto:
 *  - la cama (fresca: oscura con grumos; gastada: gris; sin cama: la piedra embarrada),
 *  - el cultivo en 5 etapas (recién sembrado, alfileres, crece, maduro, se pasa), con el color de cada cultivo,
 *  - la maleza (2 grados), el moho (señal: manchas blancas; brote: cama verde) y la mosquilla (señal: 3–5 puntos;
 *    brote: 8–10; dos cuadros cada una),
 *  - los íconos de 9×9 de lo que falta (gota, sol, copo, cama, maleza) y de las pestes y la semilla,
 *  - el semillero (cesto con 3 llenados y la marca del bollo).
 * Regla de accesibilidad (icons.ts): cada estado tiene forma propia; el color solo refuerza.
 */
import { type RGB, hex, mix } from "./color";
import { OUTLINE } from "./palette";
import { Sprite, hash4 } from "./sprite";
import { ICON_SIZE } from "./icons";

export const HUERTO_SIZE = 12;

const c = hex;
/** Cama fresca, gastada y sin cama (piedra embarrada). */
const CAMA: readonly [RGB, RGB][] = [
  [c("#3b2a1c"), c("#5a3f27")],
  [c("#5c5650"), c("#77706a")],
  [c("#4a4640"), c("#5e574c")],
];
/** Cultivos (bollo, barba, oreja, luz): sombrero y pie. */
const CULTIVO: readonly [RGB, RGB][] = [
  [c("#d9b98a"), c("#f1e6cf")], // bollo de cueva: pan claro
  [c("#9a8a6e"), c("#cfc3a4")], // barba de roca: gris paja, hebras
  [c("#c98f6a"), c("#e8cdb6")], // oreja de charca: rosada
  [c("#7fd0e8"), c("#d8f4ff")], // luz fría: azul que brilla
];
const PASADO: RGB = c("#6e5232");
const MALEZA: RGB = c("#9fd36b");
const MOHO_SENAL: RGB = c("#f4f1e6");
const MOHO_BROTE: RGB = c("#5f9a5a");
const MOSCA: RGB = c("#1a1612");

/** Cama del bancal: 0 fresca, 1 gastada, 2 sin cama. Variante para que no se vea a cuadros. */
export function camaSprite(bed: number, variant: number): Sprite {
  const sp = new Sprite(HUERTO_SIZE, HUERTO_SIZE);
  const [base, lump] = CAMA[Math.max(0, Math.min(2, bed))];
  for (let y = 1; y < HUERTO_SIZE - 1; y++)
    for (let x = 1; x < HUERTO_SIZE - 1; x++) {
      const h = hash4(x, y, variant, bed) & 15;
      sp.set(x, y, h < (bed === 0 ? 4 : bed === 1 ? 2 : 1) ? lump : base);
    }
  if (bed === 2) {
    // Sin cama: barro con charquitos claros.
    sp.set(3, 4, mix(base, c("#8d8a84"), 0.5));
    sp.set(8, 7, mix(base, c("#8d8a84"), 0.5));
  }
  return sp;
}

/**
 * El cultivo en una etapa (1 recién sembrado … 5 se pasa; 0 nada). Formas distintas: puntos, cabecitas de alfiler,
 * sombreros chicos, sombreros grandes y sombreros caídos pardos.
 */
export function cultivoSprite(crop: number, stage: number, variant: number): Sprite {
  const sp = new Sprite(HUERTO_SIZE, HUERTO_SIZE);
  const [cap, stem] = CULTIVO[Math.max(0, Math.min(3, crop))];
  const spots: [number, number][] = [
    [3, 3],
    [8, 4],
    [5, 8],
    [9, 9],
  ];
  const off = variant & 1;
  for (const [sx, sy0] of spots) {
    const sy = sy0 + off;
    switch (stage) {
      case 1: // recién sembrado: un punto claro de espora
        sp.set(sx, sy, stem);
        break;
      case 2: // alfileres: cabecita sobre un pie de un píxel
        sp.set(sx, sy, cap);
        sp.set(sx, sy + 1, stem);
        break;
      case 3: // crece: sombrero de 3 y pie de 2
        sp.rect(sx - 1, sy - 1, 3, 1, cap);
        sp.set(sx, sy, stem);
        sp.set(sx, sy + 1, stem);
        break;
      case 4: // maduro: sombrero de 3×2 y pie
        sp.rect(sx - 1, sy - 2, 3, 2, cap);
        sp.set(sx - 1, sy - 2, mix(cap, c("#ffffff"), 0.3));
        sp.set(sx, sy, stem);
        break;
      case 5: // se pasa: sombrero caído, pardo
        sp.set(sx - 1, sy, PASADO);
        sp.set(sx, sy - 1, PASADO);
        sp.set(sx + 1, sy, PASADO);
        sp.set(sx, sy + 1, mix(stem, PASADO, 0.6));
        break;
    }
  }
  return sp;
}

/** Maleza: 1 pocas yerbas claras, 2 muchas. */
export function malezaSprite(level: number): Sprite {
  const sp = new Sprite(HUERTO_SIZE, HUERTO_SIZE);
  const tufts: [number, number][] = level >= 2 ? [[1, 2], [6, 1], [10, 3], [2, 7], [7, 6], [10, 10], [4, 10]] : [[1, 6], [10, 2], [6, 10]];
  for (const [x, y] of tufts) {
    sp.set(x, y, MALEZA);
    sp.set(x - 1, y - 1, MALEZA);
    sp.set(x + 1, y - 1, MALEZA);
  }
  return sp;
}

/** Moho: señal (2 o 3 manchas blancas de 2×2) o brote (la cama verde y manchas grandes). */
/**
 * REV6C-07: el borde cortado de la peste (rayas claras de 2 píxeles en el contorno de cada casilla). Es una
 * forma, no solo un tinte: en gris (o para quien no distingue los colores) el bancal con peste se ve distinto del sano.
 */
function bordePeste(sp: Sprite, brote: boolean): void {
  const n = HUERTO_SIZE - 1;
  const osc = c("#16120e");
  const clr = c("#efe6cc");
  for (let k = 0; k <= n; k++)
    for (const [x, y] of [[k, 0], [k, n], [0, k], [n, k]] as const) {
      // Rayas claras sobre la tierra oscura (se leen en gris); con el brote, el hueco entre rayas va oscuro.
      const on = ((k >> 1) & 1) === 0;
      if (on) sp.set(x, y, clr, 230);
      else if (brote) sp.set(x, y, osc, 235);
    }
}

export function mohoSprite(brote: boolean): Sprite {
  const sp = new Sprite(HUERTO_SIZE, HUERTO_SIZE);
  bordePeste(sp, brote);
  if (brote) {
    for (let y = 1; y < HUERTO_SIZE - 1; y++) for (let x = 1; x < HUERTO_SIZE - 1; x++) if ((hash4(x, y, 7, 3) & 3) !== 0) sp.set(x, y, MOHO_BROTE, 200);
    sp.rect(2, 2, 3, 3, MOHO_SENAL);
    sp.rect(7, 6, 3, 3, MOHO_SENAL);
  } else {
    sp.rect(2, 6, 2, 2, MOHO_SENAL);
    sp.rect(7, 2, 2, 2, MOHO_SENAL);
    sp.rect(8, 9, 2, 2, MOHO_SENAL);
  }
  return sp;
}

/** Mosquilla: señal (4 puntos) o brote (9 puntos); dos cuadros (frame 0/1). Cada punto lleva un píxel de ala claro. */
export function mosquillaSprite(brote: boolean, frame: number): Sprite {
  const sp = new Sprite(HUERTO_SIZE, HUERTO_SIZE);
  bordePeste(sp, brote);
  const pts: [number, number][] = brote
    ? [[2, 2], [5, 1], [9, 2], [1, 5], [6, 4], [10, 6], [3, 8], [7, 9], [9, 10]]
    : [[3, 2], [7, 3], [5, 5], [8, 6]];
  for (const [x0, y0] of pts) {
    const x = x0 + (frame & 1 ? 1 : 0);
    const y = y0 + (frame & 1 ? (x0 & 1 ? -1 : 0) : 0);
    sp.set(x, y, MOSCA);
    sp.set(x + 1, y, c("#d8d4c8"), 180);
  }
  return sp;
}

type IconDef = { rows: readonly string[]; colors: Record<string, RGB> };
/** Los 8 íconos de 9×9 del bancal (lo que falta, las pestes y la semilla). */
const HUERTO_ICONS = {
  agua: { rows: ["...B...", "..BBB..", ".BBBBB.", ".BBWBB.", "BBBWBBB", ".BBBBB.", "..BBB.."], colors: { B: c("#5aa8e6"), W: c("#d8f0ff") } },
  sol: { rows: ["Y..Y..Y", ".YYYYY.", ".YYYYY.", "YYYYYYY", ".YYYYY.", ".YYYYY.", "Y..Y..Y"], colors: { Y: c("#ffd36b") } },
  frio: { rows: ["...W...", "W.WWW.W", ".W.W.W.", "WWWWWWW", ".W.W.W.", "W.WWW.W", "...W..."], colors: { W: c("#cfe8ff") } },
  cama: { rows: [".......", ".......", "G.G.G.G", "GGGGGGG", "DdDdDdD", "DDDDDDD", "......."], colors: { G: c("#77706a"), D: c("#5a3f27"), d: c("#3b2a1c") } },
  maleza: { rows: ["G..G..G", "GG.G.GG", ".GGGGG.", "..GGG..", "...G...", "DDDDDDD", "DDDDDDD"], colors: { G: MALEZA, D: c("#5a3f27") } },
  moho: { rows: ["..WW...", ".WWWW..", ".WGGW..", "..WW.WW", "....WGW", "WW..WWW", "WW....."], colors: { W: MOHO_SENAL, G: MOHO_BROTE } },
  mosquilla: { rows: ["K.....K", ".K...K.", "..KKK..", "WWKKKWW", "..KKK..", ".K...K.", "K.....K"], colors: { K: c("#2a2420"), W: c("#d8d4c8") } },
  semilla: { rows: ["...S...", "..SSS..", ".SSsSS.", ".SsSSS.", ".SSSsS.", "..SSS..", "...S..."], colors: { S: c("#d9b98a"), s: c("#8a6a3c") } },
} satisfies Record<string, IconDef>;

export type HuertoIcon = keyof typeof HUERTO_ICONS;
export const HUERTO_ICON_NAMES = Object.keys(HUERTO_ICONS) as HuertoIcon[];

/** Ícono del bancal con contorno oscuro (se lee sobre cualquier cama). */
export function huertoIconSprite(name: HuertoIcon): Sprite {
  const def: IconDef = HUERTO_ICONS[name];
  const sp = new Sprite(ICON_SIZE, ICON_SIZE);
  def.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = def.colors[row[x]];
      if (col) sp.set(x + 1, y + 1, col);
    }
  });
  sp.outline(OUTLINE);
  return sp;
}

/** Ícono de una falta del bancal (ids de FALTAS en src/content/huertos.ts) o de una peste; null si no tiene. */
export function huertoIconOf(id: string): HuertoIcon | null {
  if (id === "hondura") return "sol";
  return id in HUERTO_ICONS ? (id as HuertoIcon) : null;
}

/** El semillero: un cesto de mimbre con 0 vacío, 1 la mitad o 2 lleno de esporas, y la marca del bollo. */
export function semilleroSprite(fill: number): Sprite {
  const sp = new Sprite(HUERTO_SIZE, HUERTO_SIZE);
  const wick = c("#a8834a"), dark = c("#6b4a1e");
  // Cuerpo del cesto: trenzado (claro y oscuro alternados).
  for (let y = 6; y < 11; y++) for (let x = 2; x < 10; x++) sp.set(x, y, (x + y) & 1 ? wick : dark);
  sp.rect(1, 5, 10, 1, dark);
  // Esporas: el llenado sube.
  const spore = c("#e8dcc0");
  if (fill >= 1) sp.rect(3, 4, 6, 1, spore);
  if (fill >= 2) sp.rect(4, 3, 4, 1, spore);
  // Marca del bollo en el frente: un sombrerito claro.
  const [cap] = CULTIVO[0];
  sp.rect(5, 7, 2, 1, cap);
  sp.set(5, 8, cap);
  sp.outline(OUTLINE);
  return sp;
}
