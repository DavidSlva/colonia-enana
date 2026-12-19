/**
 * Atlas en lienzo: vuelca los sprites generados a un canvas y da rectángulos para drawImage.
 * Es lo único del módulo que toca el DOM (o OffscreenCanvas dentro de un worker).
 */
import { Kind, KIND_COUNT, type TerrainPalette, terrainPalette } from "./palette";
import { Sprite } from "./sprite";
import { VARIANTS, paintTile } from "./tiles";
import { Activity } from "../core/agents";
import { DWARF_SIZE, HAND_COUNT, HAND_FRAMES, Hand, type DwarfLook, dwarfSprite, gearHand, gearLook } from "./dwarf";
import { ICON_NAMES, ICON_SIZE, type IconName, MARK_NAMES, type MarkName, iconSprite, markSprite } from "./icons";

export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
export interface Rect { x: number; y: number; w: number; h: number }

export function createCanvas(w: number, h: number): AnyCanvas {
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return watchCanvas(c);
  }
  return watchCanvas(new OffscreenCanvas(w, h));
}

/**
 * Lienzos perdidos (bug "no se ven los aldeanos", 2026-12-19). Chrome en Android puede perder el contexto 2D de los
 * lienzos acelerados (la app pasa a segundo plano, falta memoria de la GPU, se reinicia su proceso): al volver, el
 * lienzo está en blanco y avisa con `contextrestored`. Lo que se pinta una sola vez (hojas de enanos, atlas, íconos,
 * terreno horneado) queda vacío para siempre si nadie lo rehace. Cada lienzo de sprites se vigila aquí y una pérdida
 * sube `canvasEpoch()`: las cachés que lo comparan (DwarfCache, Renderer, WorldMap) se rearman al próximo uso.
 */
let epoch = 0;
const bumpEpoch = (): void => {
  epoch++;
};
/** Sube con cada lienzo de sprites que perdió su contenido. */
export const canvasEpoch = (): number => epoch;
/** Marca a mano que los lienzos se perdieron (la sonda de `canvasBlank` lo vio sin evento). */
export const markCanvasesLost = bumpEpoch;
/** Vigila un lienzo: si su contexto se pierde y vuelve, sube `canvasEpoch()`. Devuelve el mismo lienzo. */
export function watchCanvas<C extends AnyCanvas>(c: C): C {
  (c as unknown as EventTarget).addEventListener?.("contextrestored", bumpEpoch);
  return c;
}
/** ¿El píxel (x, y) del lienzo está transparente? Sonda barata (1 px) para ver si un lienzo pintado quedó en blanco. */
export function canvasBlank(c: AnyCanvas, x: number, y: number): boolean {
  try {
    return ctx2d(c).getImageData(x, y, 1, 1).data[3] === 0;
  } catch {
    return false;
  }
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
  /** Un píxel opaco del atlas: si sale transparente, el lienzo se perdió (ver `canvasBlank`). */
  probe: { x: number; y: number };
}

export function buildIconAtlas(): IconAtlas {
  const canvas = createCanvas(ICON_NAMES.length * ICON_SIZE, ICON_SIZE);
  const probe = { x: 0, y: 0 };
  ICON_NAMES.forEach((n, i) => {
    const sp = iconSprite(n);
    if (i === 0) {
      const k = sp.px.findIndex((c) => c >>> 24 !== 0);
      if (k >= 0) {
        probe.x = k % sp.w;
        probe.y = (k / sp.w) | 0;
      }
    }
    putSprite(canvas, sp, i * ICON_SIZE, 0);
  });
  return { canvas, probe, rect: (name) => ({ x: ICON_NAMES.indexOf(name) * ICON_SIZE, y: 0, w: ICON_SIZE, h: ICON_SIZE }) };
}

/** Fase 6g (ficha §9): tope de filas de manos por hoja (las combinaciones a la vista son pocas). */
export const GEAR_ROWS = 24;

/** Actividades en la hoja de cada enano (mismo orden que Activity del núcleo). */
export const SHEET_ACTIVITIES = 6;

export interface DwarfSheet {
  /** Lienzo de la hoja. Puede cambiar (crece una fila la primera vez que se pide una mano nueva): leerlo después de `rect`/`handRect`. */
  readonly canvas: AnyCanvas;
  /**
   * Cuadro de una actividad (Activity del núcleo), cuadro 0/1, reclutado o no. Durmiendo: acurrucado en la piedra, o
   * con manta y almohada si `bed` (duerme en su lugar, fase 6a; las dos columnas del final de la hoja).
   */
  rect(activity: number, frame?: number, drafted?: boolean, bed?: boolean): Rect;
  /**
   * Cuadro con lo que lleva en la mano (fase 6e). Solo cambia picar, caminar y quieto; para comer, dormir y muerto
   * (o Hand.None) da el mismo cuadro que `rect`. La fila de cada mano se arma la primera vez que se pide.
   * Fase 6g: `hand` es la clave completa (`gearKey` de dwarf.ts: mano, tinte, brillo, mella, remendada); una mano sola
   * es la clave con lo demás en 0. Tope de GEAR_ROWS filas por hoja: pasado, la pieza se dibuja sin tinte ni mella.
   */
  handRect(hand: number, activity: number, frame?: number): Rect;
  /** Etapa de la vida con la que se dibujó (0 niño, 1 adulto, 2 anciano). */
  stage: number;
}

/**
 * Hoja de un enano: 6 actividades × 2 cuadros más la columna de dormir en su lugar (fase 6e), fila 0 normal y fila 1
 * reclutado (156 × 24 px). Las manos (fase 6e) suman una fila de 5 cuadros por mano usada, al pedirla: un enano que
 * solo cava suma una fila, no quince.
 */
export function dwarfSheet(seedOrLook: number | DwarfLook, stage = 1): DwarfSheet {
  const S = DWARF_SIZE;
  const BED_COL = SHEET_ACTIVITIES * 2;
  let canvas = createCanvas((BED_COL + 1) * S, 2 * S);
  for (let d = 0; d < 2; d++) {
    for (let a = 0; a < SHEET_ACTIVITIES; a++)
      for (let f = 0; f < 2; f++) putSprite(canvas, dwarfSprite(seedOrLook, a, f, { drafted: d === 1, stage }), (a * 2 + f) * S, d * S);
    putSprite(canvas, dwarfSprite(seedOrLook, Activity.Sleeping, 0, { drafted: d === 1, stage, bed: true }), BED_COL * S, d * S);
  }
  /** Fila de cada clave de mano ya dibujada. */
  const rowOf = new Map<number, number>();
  let nextRow = 2;
  const rect = (activity: number, frame = 0, drafted = false, bed = false): Rect =>
    activity === Activity.Sleeping && bed
      ? { x: BED_COL * S, y: drafted ? S : 0, w: S, h: S }
      : { x: ((activity % SHEET_ACTIVITIES) * 2 + (frame & 1)) * S, y: drafted ? S : 0, w: S, h: S };
  return {
    get canvas() {
      return canvas;
    },
    stage,
    rect,
    handRect(hand, activity, frame = 0) {
      // Los niños no llevan herramientas (juegan o recolectan con las manos).
      const h = gearHand(hand);
      if (h <= Hand.None || h >= HAND_COUNT || stage === 0) return rect(activity, frame);
      const col = activity === Activity.Working ? (frame & 1) : activity === Activity.Walking ? 2 + (frame & 1) : activity === Activity.Idle ? 4 : -1;
      if (col < 0) return rect(activity, frame);
      let key = hand & 0x7fff;
      if (!rowOf.has(key) && rowOf.size >= GEAR_ROWS) key = h;
      let row = rowOf.get(key);
      if (!row) {
        row = nextRow++;
        rowOf.set(key, row);
        const grown = createCanvas(canvas.width, (row + 1) * S);
        (grown.getContext("2d") as CanvasRenderingContext2D).drawImage(canvas as CanvasImageSource, 0, 0);
        canvas = grown;
        const acts = [Activity.Working, Activity.Working, Activity.Walking, Activity.Walking, Activity.Idle];
        for (let c = 0; c < HAND_FRAMES; c++) putSprite(canvas, dwarfSprite(seedOrLook, acts[c], c & 1, { stage, hand: h as Hand, gear: key === h ? undefined : gearLook(key) }), c * S, row * S);
      }
      return { x: col * S, y: row * S, w: S, h: S };
    },
  };
}

/** Caché de hojas por semilla de persona. Las hojas se generan la primera vez que se dibuja a cada enano. */
export class DwarfCache {
  private sheets = new Map<number, DwarfSheet>();
  private epoch = canvasEpoch();
  /**
   * Hoja de un enano; si cambió de etapa (creció o envejeció), se rehace. Si los lienzos se perdieron (`canvasEpoch`),
   * se rehacen todas: si no, las filas armadas antes quedan en blanco y solo se ve a quien estrena una mano (picando).
   */
  get(seed: number, stage = 1): DwarfSheet {
    if (this.epoch !== canvasEpoch()) {
      this.epoch = canvasEpoch();
      this.sheets.clear();
    }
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
