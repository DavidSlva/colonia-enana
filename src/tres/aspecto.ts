/**
 * Vista 3D: el aspecto (luz del día, cielo, niebla, ruido suave del suelo, colores vivos y qué efecto entra en cada
 * calidad). Puro: sin three ni DOM, para probarlo solo y para usarlo también en el worker del mallado (malla.ts).
 * Decisión "Vista 3D: gráficos" (docs/decisiones.md, 2026-12-23) y ficha "Vista 3D" de docs/diseno.md.
 */
import type { Modo3D } from "./calidad";

// ------------------------------------------------------------------ ruido suave (sin damero)

/** Azar fijo 0..1 por punto entero de la red. */
function red(x: number, y: number, k: number): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + k * 2147483647, 0x27d4eb2d);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) & 65535) / 65535;
}
const suave = (t: number) => t * t * (3 - 2 * t);

/** Ruido de valor 0..1 continuo en (x, y) con celdas de `lado` casillas (interpolado: sin bordes de casilla). */
export function ruidoSuave(x: number, y: number, lado: number, k = 0): number {
  const fx = x / lado, fy = y / lado;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const tx = suave(fx - ix), ty = suave(fy - iy);
  const a = red(ix, iy, k), b = red(ix + 1, iy, k), c = red(ix, iy + 1, k), d = red(ix + 1, iy + 1, k);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

/** Dos octavas (manchas grandes y medianas), 0..1. */
export function manchas(x: number, y: number, k = 0): number {
  return ruidoSuave(x, y, 11, k) * 0.65 + ruidoSuave(x, y, 4.3, k + 7) * 0.35;
}

// ------------------------------------------------------------------ colores

export type RGB = [number, number, number];

export const hexARgb = (h: number): RGB => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
export const rgbAHex = (c: readonly number[]): number =>
  (Math.round(Math.max(0, Math.min(255, c[0]))) << 16) | (Math.round(Math.max(0, Math.min(255, c[1]))) << 8) | Math.round(Math.max(0, Math.min(255, c[2])));

/** Mezcla dos colores 0xRRGGBB (t = 0 → a). */
export function mezclaHex(a: number, b: number, t: number): number {
  const A = hexARgb(a), B = hexARgb(b);
  return rgbAHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}

/**
 * Color "vivo" para la ropa y los gorros en 3D: la paleta del arte 2D es oscura (pensada para un fondo de píxeles) y,
 * con luz y sombra encima, la ropa se perdía contra el suelo. Sube la saturación y lleva la luminosidad a un piso.
 */
export function vivo(hex: number, sat = 1.3, lumMin = 0.36): number {
  const [r, g, b] = hexARgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let l = (mx + mn) / 2;
  const d = mx - mn;
  let h = 0, s = 0;
  if (d > 1e-6) {
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  s = Math.min(1, s * sat);
  l = Math.max(l, lumMin);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t: number) => {
    t = (t + 1) % 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return s === 0 ? rgbAHex([l * 255, l * 255, l * 255]) : rgbAHex([f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]);
}

// ------------------------------------------------------------------ luz del día

/** El cielo y la luz de una hora. Colores 0xRRGGBB (sRGB), intensidades para three (luces físicas, ACES). */
export interface Cielo {
  /** Color del cenit y del horizonte (el horizonte es también el de la niebla). */
  cenit: number;
  horizonte: number;
  sol: number;
  solI: number;
  /** Luz hemisférica: cielo y suelo. */
  hemiCielo: number;
  hemiSuelo: number;
  hemiI: number;
  /** Cuánto se nota el fuego (0 de día, 1 de noche cerrada). */
  fuego: number;
}

interface Clave extends Cielo { f: number }
/**
 * Horas clave (f: 0 medianoche, 0.25 alba, 0.5 mediodía, 0.75 ocaso). La noche no es negra: luz de luna azulada y una
 * hemisférica que deja leer formas (cimiento 5: se lee primero por forma y brillo).
 */
const CLAVES: Clave[] = [
  { f: 0.0, cenit: 0x0d1733, horizonte: 0x23345a, sol: 0xa8b6d8, solI: 0.55, hemiCielo: 0x7a84a4, hemiSuelo: 0x221f2c, hemiI: 0.62, fuego: 1 },
  { f: 0.2, cenit: 0x131c3c, horizonte: 0x3a3a62, sol: 0xa8b6d8, solI: 0.5, hemiCielo: 0x7c84a2, hemiSuelo: 0x26222e, hemiI: 0.6, fuego: 1 },
  { f: 0.26, cenit: 0x3d5f9a, horizonte: 0xf0a37a, sol: 0xffa868, solI: 1.1, hemiCielo: 0xb0b4d8, hemiSuelo: 0x5a4636, hemiI: 0.72, fuego: 0.55 },
  { f: 0.33, cenit: 0x5896dc, horizonte: 0xc8def0, sol: 0xffeccc, solI: 2.3, hemiCielo: 0xd8e6ff, hemiSuelo: 0x5c4c3a, hemiI: 0.9, fuego: 0.1 },
  { f: 0.5, cenit: 0x4a8ee0, horizonte: 0xc2dcef, sol: 0xfff4e4, solI: 2.6, hemiCielo: 0xdcebff, hemiSuelo: 0x5e4e3c, hemiI: 0.95, fuego: 0 },
  { f: 0.66, cenit: 0x5590d0, horizonte: 0xe4e2dc, sol: 0xffe2b8, solI: 2.35, hemiCielo: 0xdae2f6, hemiSuelo: 0x5e4a38, hemiI: 0.9, fuego: 0.1 },
  { f: 0.74, cenit: 0x46629c, horizonte: 0xffa868, sol: 0xffb070, solI: 2.1, hemiCielo: 0xb8bcd4, hemiSuelo: 0x5a4636, hemiI: 0.95, fuego: 0.55 },
  { f: 0.8, cenit: 0x1d2652, horizonte: 0x6a4a6a, sol: 0xa88ac0, solI: 0.65, hemiCielo: 0x7a86c0, hemiSuelo: 0x2a2432, hemiI: 0.68, fuego: 0.9 },
  { f: 1.0, cenit: 0x0d1733, horizonte: 0x23345a, sol: 0xa8b6d8, solI: 0.55, hemiCielo: 0x7a84a4, hemiSuelo: 0x221f2c, hemiI: 0.62, fuego: 1 },
];

/** El cielo de la hora `f` (0..1), interpolado entre las horas clave. */
export function cieloDe(f: number): Cielo {
  f = ((f % 1) + 1) % 1;
  let k = 0;
  while (k < CLAVES.length - 2 && CLAVES[k + 1].f <= f) k++;
  const a = CLAVES[k], b = CLAVES[k + 1];
  const t = suave(Math.max(0, Math.min(1, (f - a.f) / (b.f - a.f))));
  const n = (x: number, y: number) => x + (y - x) * t;
  return {
    cenit: mezclaHex(a.cenit, b.cenit, t), horizonte: mezclaHex(a.horizonte, b.horizonte, t), sol: mezclaHex(a.sol, b.sol, t),
    solI: n(a.solI, b.solI), hemiCielo: mezclaHex(a.hemiCielo, b.hemiCielo, t), hemiSuelo: mezclaHex(a.hemiSuelo, b.hemiSuelo, t),
    hemiI: n(a.hemiI, b.hemiI), fuego: n(a.fuego, b.fuego),
  };
}

/**
 * Bajo tierra (corte > 0) la luz no depende de la hora: luz de trabajo tibia y pareja (como las lámparas del 2D), para
 * que el corte se lea siempre; el fuego se nota igual.
 */
export const CIELO_HONDO: Cielo = {
  cenit: 0x2a2f3c, horizonte: 0x4a4a52, sol: 0xfff4e6, solI: 2.5, hemiCielo: 0xe8ecf6, hemiSuelo: 0x5a524a, hemiI: 1.35, fuego: 0.6,
};

/** Luminancia relativa aproximada (0..1) de un color con su intensidad: para comprobar que la noche se lee. */
export function luz(hex: number, i: number): number {
  const [r, g, b] = hexARgb(hex);
  return ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255) * i;
}

// ------------------------------------------------------------------ qué entra en cada calidad

export interface Graficos {
  /** Cielo con degradado (una esfera) en vez de un color plano. */
  cielo: boolean;
  /** Niebla de distancia del color del horizonte. */
  niebla: boolean;
  /** Sombras suaves (PCF suave) en vez de PCF (solo si la calidad tiene sombras). */
  sombraSuave: boolean;
  /** Sombra de contacto (mancha bajo cada colono y animal). */
  contacto: boolean;
  /** Halo aditivo del fuego (un "brillo" barato en vez de un bloom de pantalla). */
  halos: boolean;
  /** Luz de borde en los modelos (los separa del suelo). */
  borde: boolean;
  /** Agua con reflejo del cielo, brillo del sol y ondas (sombreador barato). */
  aguaViva: boolean;
  /** Matas de hierba en la malla (solo con detalle alto: se decide en malla.ts). */
  matas: boolean;
  /** Posproceso de pantalla (AO de pantalla, bloom): medido y apagado por defecto, ver decisiones. */
  posproceso: boolean;
  /**
   * Hasta dónde se dibuja (casillas desde la cámara): el plano lejano de la cámara. Con la vista rasante y lejos se
   * verían lotes hasta el borde del mapa; la niebla termina antes de este tope, así que el corte no se nota.
   */
  tope: number;
}

export const GRAFICOS: Record<Modo3D, Graficos> = {
  alta: { cielo: true, niebla: true, sombraSuave: true, contacto: true, halos: true, borde: true, aguaViva: true, matas: true, posproceso: false, tope: 420 },
  baja: { cielo: true, niebla: true, sombraSuave: false, contacto: true, halos: true, borde: true, aguaViva: true, matas: false, posproceso: false, tope: 200 },
  minima: { cielo: false, niebla: false, sombraSuave: false, contacto: false, halos: true, borde: false, aguaViva: false, matas: false, posproceso: false, tope: 260 },
};

/**
 * Niebla según lo lejos que mira la cámara (distancia al centro): empieza pasado el centro y cierra antes del borde de
 * lo que se dibuja, para que el mapa no termine en un corte duro.
 */
/** Plano lejano de la cámara: el tope de la calidad, pero siempre bastante más allá del punto mirado. */
export function lejosDe(dist: number, tope: number): number {
  return Math.max(tope, dist * 2.2);
}

export function nieblaDe(dist: number, tope = Infinity): { cerca: number; lejos: number } {
  // La niebla se cierra antes del tope de dibujo (plano lejano), para que el borde de lo dibujado no se vea.
  const lejos = Math.min(Math.max(30, dist * 1.6) + Math.max(90, dist * 3.2), tope * 0.95);
  return { cerca: Math.min(Math.max(30, dist * 1.6), lejos * 0.45), lejos };
}

/** Radio (casillas) de la caja de la sombra según la distancia de la cámara: más nítida de cerca. */
export function radioSombra(dist: number, tope: number): number {
  return Math.max(12, Math.min(tope, Math.round(dist * 0.95)));
}

/**
 * Muros de verdad, parte 5: desde qué `noche` (0 de día, 1 de noche cerrada; la de `FotoModelos.noche`) se encienden
 * las ventanas de las casas con alguien adentro (y se apagan al aclarar).
 */
export const VENTANAS_NOCHE = 0.45;
/** ¿Van encendidas las ventanas a esta hora? */
export const ventanasEncendidas = (noche: number): boolean => noche >= VENTANAS_NOCHE;
