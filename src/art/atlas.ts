/**
 * Atlas en lienzo: vuelca los sprites generados a un canvas y da rectángulos para drawImage.
 * Es lo único del módulo que toca el DOM (o OffscreenCanvas dentro de un worker).
 */
import { Kind, KIND_COUNT, type TerrainPalette, terrainPalette } from "./palette";
import { Sprite } from "./sprite";
import { VARIANTS, paintTile } from "./tiles";
import { DWARF_SIZE, type DwarfLook, dwarfSprite } from "./dwarf";
import { ICON_NAMES, ICON_SIZE, type IconName, MARK_NAMES, type MarkName, iconSprite, markSprite } from "./icons";

export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
export interface Rect { x: number; y: number; w: number; h: number }

export function createCanvas(w: number, h: number): AnyCanvas {
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  return new OffscreenCanvas(w, h);
}

function ctx2d(c: AnyCanvas): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D {
  return c.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
}

/** Escribe un sprite en el lienzo en (x, y). */
export function putSprite(canvas: AnyCanvas, sp: Sprite, x: number, y: number): void {
  ctx2d(canvas).putImageData(toImageData(sp), x, y);
}

/** Copia un sprite a un ImageData nuevo. */
export function toImageData(sp: Sprite): ImageData {
  const data = new Uint8ClampedArray(sp.w * sp.h * 4);
  data.set(new Uint8ClampedArray(sp.px.buffer, sp.px.byteOffset, sp.px.byteLength));
  return new ImageData(data, sp.w, sp.h);
}

/** Un sprite suelto como lienzo (útil para depurar o para la vista previa). */
export function spriteCanvas(sp: Sprite): AnyCanvas {
  const c = createCanvas(sp.w, sp.h);
  putSprite(c, sp, 0, 0);
  return c;
}

export interface TileAtlas {
  canvas: AnyCanvas;
  tileSize: number;
  palette: TerrainPalette;
  /** Rectángulo de una casilla: tipo visual, máscara de 4 bits (ver tiles.ts) y variante 0..VARIANTS-1. */
  rect(kind: Kind, mask?: number, variant?: number): Rect;
  /** Marca de designación (excavar, escalera, huerto, selección, grilla). */
  mark(name: MarkName): Rect;
}

/**
 * Construye el atlas de terreno: 16 columnas (máscara) × (KIND_COUNT × VARIANTS) filas, más una fila de marcas.
 * Con tileSize 12 mide 192 × 492 px y se genera en pocos milisegundos: se puede rehacer al cambiar de nivel z
 * (la paleta cambia con la profundidad) o de estación.
 */
export function buildAtlas(tileSize = 12, palette: TerrainPalette = terrainPalette()): TileAtlas {
  const s = tileSize;
  const rows = KIND_COUNT * VARIANTS + 1;
  const canvas = createCanvas(16 * s, rows * s);
  const ctx = ctx2d(canvas);
  const img = ctx.createImageData(16 * s, rows * s);
  const out = new Uint32Array(img.data.buffer);
  const blit = (sp: Sprite, col: number, row: number) => {
    for (let y = 0; y < s; y++) out.set(sp.px.subarray(y * s, y * s + s), (row * s + y) * 16 * s + col * s);
  };
  for (let k = 0; k < KIND_COUNT; k++)
    for (let v = 0; v < VARIANTS; v++)
      for (let m = 0; m < 16; m++) blit(paintTile(k as Kind, m, v, s, palette), m, k * VARIANTS + v);
  MARK_NAMES.forEach((n, i) => blit(markSprite(n, s), i, KIND_COUNT * VARIANTS));
  ctx.putImageData(img, 0, 0);
  return {
    canvas,
    tileSize: s,
    palette,
    rect: (kind, mask = 0, variant = 0) => ({ x: (mask & 15) * s, y: (kind * VARIANTS + (variant % VARIANTS)) * s, w: s, h: s }),
    mark: (name) => ({ x: MARK_NAMES.indexOf(name) * s, y: KIND_COUNT * VARIANTS * s, w: s, h: s }),
  };
}

export interface IconAtlas {
  canvas: AnyCanvas;
  rect(name: IconName): Rect;
}

export function buildIconAtlas(): IconAtlas {
  const canvas = createCanvas(ICON_NAMES.length * ICON_SIZE, ICON_SIZE);
  ICON_NAMES.forEach((n, i) => putSprite(canvas, iconSprite(n), i * ICON_SIZE, 0));
  return { canvas, rect: (name) => ({ x: ICON_NAMES.indexOf(name) * ICON_SIZE, y: 0, w: ICON_SIZE, h: ICON_SIZE }) };
}

/** Actividades en la hoja de cada enano (mismo orden que Activity del núcleo). */
export const SHEET_ACTIVITIES = 6;

export interface DwarfSheet {
  canvas: AnyCanvas;
  /** Cuadro de una actividad (Activity del núcleo), cuadro 0/1, reclutado o no. */
  rect(activity: number, frame?: number, drafted?: boolean): Rect;
  /** Etapa de la vida con la que se dibujó (0 niño, 1 adulto, 2 anciano). */
  stage: number;
}

/** Hoja de un enano: 6 actividades × 2 cuadros, fila 0 normal y fila 1 reclutado (144 × 24 px). */
export function dwarfSheet(seedOrLook: number | DwarfLook, stage = 1): DwarfSheet {
  const S = DWARF_SIZE;
  const canvas = createCanvas(SHEET_ACTIVITIES * 2 * S, 2 * S);
  for (let d = 0; d < 2; d++)
    for (let a = 0; a < SHEET_ACTIVITIES; a++)
      for (let f = 0; f < 2; f++) putSprite(canvas, dwarfSprite(seedOrLook, a, f, { drafted: d === 1, stage }), (a * 2 + f) * S, d * S);
  return {
    canvas,
    stage,
    rect: (activity, frame = 0, drafted = false) => ({ x: ((activity % SHEET_ACTIVITIES) * 2 + (frame & 1)) * S, y: drafted ? S : 0, w: S, h: S }),
  };
}

/** Caché de hojas por semilla de persona. Las hojas se generan la primera vez que se dibuja a cada enano. */
export class DwarfCache {
  private sheets = new Map<number, DwarfSheet>();
  /** Hoja de un enano; si cambió de etapa (creció o envejeció), se rehace. */
  get(seed: number, stage = 1): DwarfSheet {
    let s = this.sheets.get(seed);
    if (!s || s.stage !== stage) this.sheets.set(seed, (s = dwarfSheet(seed, stage)));
    return s;
  }
  /** Olvida enanos que ya no existen (llamar de vez en cuando con los ids vivos). */
  retain(alive: Set<number>): void {
    for (const k of this.sheets.keys()) if (!alive.has(k)) this.sheets.delete(k);
  }
  get size(): number {
    return this.sheets.size;
  }
}
