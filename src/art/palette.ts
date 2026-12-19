/**
 * Paletas del juego: terreno por tipo de casilla, profundidad, estaciones, luz del día y tokens de interfaz.
 *
 * Jerarquía de valor (de más oscuro a más claro), para que la escena se lea incluso en escala de grises:
 *   suelo excavado (oscuro) < roca interior (masa apagada) < cara superior de paredes < objetos de valor (mineral, hongos)
 *   < enanos (el sombrero es lo más saturado de la escena) < marcas y avisos de la interfaz (colores Okabe-Ito + patrón).
 */
import { type RGB, hex, mix, scale } from "./color";

/** Tipos visuales. No es el enum Tile del núcleo: el césped es "suelo en la superficie" y Void es fuera del mapa. */
export const Kind = {
  Void: 0,
  Floor: 1,
  Grass: 2,
  Rock: 3,
  Soil: 4,
  Ore: 5,
  Fungus: 6,
  Water: 7,
  Farm: 8,
  Stair: 9,
  Hearth: 10,
} as const;
export type Kind = (typeof Kind)[keyof typeof Kind];
export const KIND_COUNT = 11;
export const KIND_NAMES = ["vacío", "suelo", "césped", "roca", "tierra", "mineral", "hongos", "agua", "huerto", "escalera", "hoguera"] as const;

/** Clase de autotiling de cada tipo. */
export const enum TileClass {
  Floor = 0, // caminable: recibe sombra de las paredes vecinas
  Wall = 1, // macizo: muestra bordes, labio y cara frontal hacia el espacio abierto
  Liquid = 2, // agua: orilla con espuma hacia lo que no es agua
  Void = 3,
}
export const KIND_CLASS: readonly TileClass[] = [
  TileClass.Void, TileClass.Floor, TileClass.Floor, TileClass.Wall, TileClass.Wall,
  TileClass.Wall, TileClass.Wall, TileClass.Liquid, TileClass.Floor, TileClass.Floor, TileClass.Floor,
];

/** Rampa de color de un tipo: del más oscuro (cara frontal) al detalle más claro. */
export interface Ramp {
  deep: RGB; // cara frontal de la pared, sombras profundas
  dark: RGB; // grietas, surcos
  base: RGB; // color principal
  light: RGB; // borde iluminado (luz desde arriba a la izquierda)
  accent: RGB; // rasgo distintivo (pepitas, sombreros de hongo, brotes, espuma)
  accentLight: RGB; // brillo del rasgo
}

export interface TerrainPalette {
  ramps: Ramp[]; // indexado por Kind
  outline: RGB; // contorno de siluetas (enanos, iconos)
  shadow: RGB; // color de la sombra que proyectan las paredes sobre el suelo
}

const R = (deep: string, dark: string, base: string, light: string, accent: string, accentLight: string): Ramp => ({
  deep: hex(deep), dark: hex(dark), base: hex(base), light: hex(light), accent: hex(accent), accentLight: hex(accentLight),
});

/** Paleta base (nivel subterráneo poco profundo, verano). */
const BASE_RAMPS: readonly Ramp[] = [
  /* Void   */ R("#060505", "#0a0908", "#0e0c0a", "#141210", "#1b1712", "#26201a"),
  /* Floor  */ R("#17130f", "#251e18", "#332a22", "#3f352b", "#52453a", "#655648"),
  /* Grass  */ R("#2a3d1d", "#3a5228", "#4b6833", "#5e7f3e", "#86a852", "#b4cf78"),
  /* Rock   */ R("#36302c", "#4f4843", "#6c645e", "#8a827a", "#a29a91", "#c2bab0"),
  /* Soil   */ R("#3c2a1b", "#5c4129", "#7a5838", "#946d47", "#ab8660", "#c9a77f"),
  /* Ore    */ R("#36302c", "#4f4843", "#6a625c", "#867e76", "#f2c443", "#fff2b0"),
  /* Fungus */ R("#251c2c", "#372b40", "#4a3b56", "#5e4b6b", "#e07cd2", "#f8c8ee"),
  /* Water  */ R("#0f2945", "#173c62", "#215482", "#3a74a6", "#8cc4e8", "#d4ecfa"),
  /* Farm   */ R("#2a1e14", "#3a2a1c", "#4c3726", "#5e4632", "#7fc451", "#c4ea86"),
  /* Stair  */ R("#1d1813", "#2c241d", "#463b30", "#66574a", "#c9b48a", "#eadbb8"),
  /* Hearth */ R("#1a1410", "#2e241c", "#3a2e24", "#8a827a", "#f08a2a", "#ffe08a"), // ceniza, piedras y llama
];

export const OUTLINE: RGB = hex("#15100c");
const SHADOW: RGB = hex("#0a0806");

export const enum Season {
  Spring = 0,
  Summer = 1,
  Autumn = 2,
  Winter = 3,
}

/** Césped de la superficie por estación (la estación solo cambia la superficie: abajo no hay estaciones). */
const GRASS_BY_SEASON: readonly Ramp[] = [
  R("#2b411c", "#3c5826", "#4f7232", "#64903f", "#9cc860", "#e8f0a0"), // primavera: verde fresco con flores claras
  BASE_RAMPS[Kind.Grass], // verano
  R("#3d3218", "#5a4a22", "#76622e", "#927a3a", "#c98a3a", "#e8b860"), // otoño: ocre
  R("#7d8a98", "#9fb0bf", "#c4d0da", "#e3eaf0", "#6f7d5e", "#ffffff"), // invierno: nieve con matas asomando
];

export interface PaletteOptions {
  /** Profundidad z (0 = superficie). */
  z?: number;
  /** Profundidad máxima del mapa (para normalizar el tinte). */
  maxZ?: number;
  season?: Season;
}

/** Bruma de profundidad: cuanto más abajo, más fría y oscura. */
const DEPTH_FOG: RGB = hex("#161c2a");

/**
 * Paleta para un nivel z. La superficie conserva sus colores; cada nivel hacia abajo se mezcla con una bruma azulada
 * y pierde algo de luz, así el jugador sabe "qué tan hondo está" sin leer un número. Los acentos (mineral, hongos)
 * se tiñen la mitad para que lo valioso siga destacando.
 */
export function terrainPalette(opts: PaletteOptions = {}): TerrainPalette {
  const z = opts.z ?? 1;
  const maxZ = Math.max(1, opts.maxZ ?? 9);
  const f = z <= 0 ? 0 : Math.min(1, z / maxZ);
  const fog = 0.42 * f;
  const dim = 1 - 0.26 * f;
  const tint = (c: RGB, k = 1) => scale(mix(c, DEPTH_FOG, fog * k), 1 - (1 - dim) * k);
  const ramps = BASE_RAMPS.map((r, k) => {
    if (k === Kind.Grass) r = GRASS_BY_SEASON[opts.season ?? Season.Summer];
    if (k === Kind.Void || k === Kind.Grass) return r; // el césped solo existe en la superficie
    return {
      deep: tint(r.deep), dark: tint(r.dark), base: tint(r.base), light: tint(r.light),
      accent: tint(r.accent, 0.5), accentLight: tint(r.accentLight, 0.5),
    };
  });
  return { ramps, outline: OUTLINE, shadow: SHADOW };
}

/** Color plano por tipo, para el zoom lejano (una casilla = 1 a 4 píxeles) y el minimapa. */
export function flatColor(pal: TerrainPalette, kind: Kind): RGB {
  const r = pal.ramps[kind];
  return KIND_CLASS[kind] === TileClass.Wall ? mix(r.base, r.accent, kind === Kind.Ore || kind === Kind.Fungus ? 0.35 : 0) : r.base;
}

// ---------------------------------------------------------------------------------------------------------------
// Luz del día (solo superficie)

interface AmbientKey {
  t: number; // fracción del día: 0 = medianoche, 0,5 = mediodía
  color: RGB;
  k: number; // intensidad del tinte multiplicativo
}
const AMBIENT_KEYS: AmbientKey[] = [
  { t: 0.0, color: hex("#2c3a6e"), k: 0.62 },
  { t: 0.2, color: hex("#2c3a6e"), k: 0.6 },
  { t: 0.27, color: hex("#e09a7a"), k: 0.3 }, // amanecer
  { t: 0.36, color: hex("#ffffff"), k: 0 },
  { t: 0.7, color: hex("#ffffff"), k: 0 },
  { t: 0.78, color: hex("#e08a5a"), k: 0.32 }, // atardecer
  { t: 0.86, color: hex("#2c3a6e"), k: 0.6 },
  { t: 1.0, color: hex("#2c3a6e"), k: 0.62 },
];

/**
 * Color para multiplicar sobre la superficie (globalCompositeOperation = "multiply").
 * Bajo tierra no hay ciclo de día: la cueva es estable y el día se ve solo en el reloj de la interfaz.
 * Devuelve blanco (sin efecto) a mediodía. `k` es la intensidad, útil para decidir si dibujar luces.
 */
export function ambient(dayFrac: number): { color: RGB; k: number } {
  const t = ((dayFrac % 1) + 1) % 1;
  let i = 0;
  while (i < AMBIENT_KEYS.length - 2 && AMBIENT_KEYS[i + 1].t <= t) i++;
  const a = AMBIENT_KEYS[i], b = AMBIENT_KEYS[i + 1];
  const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
  const k = a.k + (b.k - a.k) * u;
  const color = mix(a.color, b.color, u);
  return { color: mix([255, 255, 255], color, k), k };
}

// ---------------------------------------------------------------------------------------------------------------
// Colores semánticos de la interfaz (tema oscuro de cueva)

/**
 * Tokens de interfaz. Reglas:
 * - Texto sobre `bg`/`surface`/`panel` debe pasar 4,5:1 (se comprueba en art.html y en pruebas).
 * - Los colores de estado nunca van solos: siempre con forma o ícono (ver icons.ts).
 * - Marcas del mapa: colores de la paleta Okabe-Ito (segura para daltonismo) + patrón distinto cada una.
 */
export const UI = {
  bg: "#0e0c0a", // fondo del lienzo y de la app
  surface: "#1b1712", // barras
  panel: "#26201a", // hojas y tarjetas
  panelHi: "#332a21", // fila seleccionada, botón secundario
  line: "#4a3d30", // separadores (decorativo, sin exigencia de contraste)
  text: "#f2e3c6", // texto principal (pergamino)
  textDim: "#c4b296", // texto secundario
  accent: "#ffd36b", // acción principal, oro
  onAccent: "#1b1712", // texto sobre botón dorado
  ok: "#5fd0a0", // bien (verde azulado, distinguible del rojo con deuteranopía por valor)
  warn: "#ffb347", // atención
  danger: "#ff6f4f", // peligro
  info: "#6bc4ff", // información
  // Marcas de designación en el mapa (Okabe-Ito):
  markDig: "#f0e442", // excavar: amarillo + rayado diagonal
  markStair: "#56b4e9", // escalera: celeste + peldaños
  markFarm: "#3fcf8e", // huerto: verde azulado + puntos en hileras
  markHaul: "#cc79a7", // acarrear (futuro): púrpura rojizo + flechas
  markQuitar: "#ff6a3d", // demoler: rojo anaranjado + aspa y borde
  markPulir: "#dff1ff", // pulir: blanco azulado + destellos
  markMuro: "#c9b49a", // muro por levantar: piedra clara + hiladas
  markSuelo: "#d8c9a8", // suelo por enlosar: arena + cuadrícula de losas
  markGrabar: "#ffd98a", // grabar: oro pálido + cincel y espiral
  select: "#fff4c2", // selección
  // Ánimo: color + cara (forma) siempre juntos.
  moodGood: "#5fd0a0",
  moodOk: "#f0e442",
  moodLow: "#ffb347",
  moodBad: "#ff6f4f",
} as const;
export type UIToken = keyof typeof UI;

/** Pares que deben cumplir contraste mínimo (texto 4,5:1; gráficos 3:1). Se verifican en la vista previa y en pruebas. */
export const CONTRAST_RULES: readonly { fg: UIToken; bg: UIToken; min: number; use: string }[] = [
  { fg: "text", bg: "bg", min: 4.5, use: "texto" },
  { fg: "text", bg: "panel", min: 4.5, use: "texto" },
  { fg: "textDim", bg: "panel", min: 4.5, use: "texto secundario" },
  { fg: "textDim", bg: "surface", min: 4.5, use: "texto secundario" },
  { fg: "onAccent", bg: "accent", min: 4.5, use: "botón principal" },
  { fg: "accent", bg: "surface", min: 3, use: "ícono activo" },
  { fg: "ok", bg: "panel", min: 3, use: "estado" },
  { fg: "warn", bg: "panel", min: 3, use: "estado" },
  { fg: "danger", bg: "panel", min: 3, use: "estado" },
  { fg: "info", bg: "panel", min: 3, use: "estado" },
  { fg: "markDig", bg: "bg", min: 3, use: "marca" },
  { fg: "markStair", bg: "bg", min: 3, use: "marca" },
  { fg: "markFarm", bg: "bg", min: 3, use: "marca" },
  { fg: "markQuitar", bg: "bg", min: 3, use: "marca" },
  { fg: "markPulir", bg: "bg", min: 3, use: "marca" },
  { fg: "markMuro", bg: "bg", min: 3, use: "marca" },
  { fg: "markSuelo", bg: "bg", min: 3, use: "marca" },
  { fg: "markGrabar", bg: "bg", min: 3, use: "marca" },
  { fg: "select", bg: "bg", min: 3, use: "selección" },
];

/** Tipografía: la del sistema (rápida, nítida, con buen soporte de acentos). Tamaños en px CSS. */
export const TYPE = {
  family: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  mono: 'ui-monospace, "SF Mono", "Roboto Mono", monospace',
  size: { caption: 12, body: 14, label: 15, title: 17, heading: 20 },
  minOnMap: 12, // ningún texto sobre el mapa por debajo de 12 px CSS, siempre con contorno oscuro de 3 px
  numbers: "tabular-nums",
} as const;

/** Colores de identidad de los enanos (sombreros): saturados, distinguibles entre sí y del terreno apagado. */
export const HAT_COLORS: readonly RGB[] = [
  "#d8412f", "#e8a33a", "#3aa7a0", "#3f6fd1", "#6dbb3f", "#9a4fc7", "#f0e0c0", "#d0609a",
].map(hex);
export const TUNIC_COLORS: readonly RGB[] = ["#7a4a2e", "#4f5f3a", "#3f4f6a", "#6a3a44", "#5f5547", "#80683a"].map(hex);
export const HAIR_COLORS: readonly RGB[] = ["#1f1a17", "#4a2e1c", "#7a3a1e", "#b8642a", "#d8b060", "#9a948c", "#e8e4dc"].map(hex);
export const SKIN_COLORS: readonly RGB[] = ["#f0c8a0", "#d9a07a", "#b97a52", "#8a5638", "#5e3a26"].map(hex);
export const METAL: RGB = hex("#b8c0c8");
export const WOOD: RGB = hex("#8a5a32");


