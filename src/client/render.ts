/**
 * Dibujo en Canvas 2D del nivel visible con el arte procedural de src/art (docs/experiencia/visual.md §6).
 *
 * - El terreno se "hornea" a 12 px por casilla en un lienzo fuera de pantalla copiando píxeles del atlas del
 *   nivel (paleta más fría y oscura cuanto más hondo). Cada casilla elige su pieza por tipo, máscara de
 *   vecinos y variante; al cambiar una casilla se rehornean también sus 4 vecinas.
 * - Con zoom lejano (casilla < 10 px CSS) se usa un lienzo de colores planos (1 píxel por casilla) y los
 *   enanos son puntos del color de su sombrero.
 * - Encima: agua animada, marcas, flechas de escalera, luz del día (solo en la superficie), enanos con su
 *   hoja de sprites (DwarfCache por persona), sombra de contacto y un solo ícono de estado.
 */
import { drawMarcaConstruir, drawAcabados } from "./construir-draw";
import { drawSociedad } from "./sociedad-draw";
import { Tile, Mark } from "../core/map";
import { Activity } from "../core/agents";
import { dateOf } from "../core/calendar";
import { TICKS_PER_DAY } from "../core/calendar";
import {
  type Snapshot, AGENT_STRIDE, A_X, A_Y, A_ACT, A_HUNGER, A_ID, A_PERSON, A_MOOD, A_FLAGS, A_GEAR, MOOD_UNKNOWN, FLAG_DRAFTED, FLAG_BREAK, FLAG_CHILD, FLAG_ELDER,
  FLAG_VENDA, FLAG_ABRIGO, FLAG_ODRE, FLAG_APRENDIZ, FLAG_JUGUETE, FLAG_HILA, FLAG_AZUELA, FLAG_BED, HEARTH_LIT, HEARTH_DOZING, HEARTH_R_SHIFT,
  FAUNA_STRIDE, F_ID, F_SPECIES, F_X, F_Y, F_FLAGS, FA_DANGEROUS, FA_HUNTED, FA_YOUNG, FA_STALK,
} from "../core/protocol";
import { type Camera } from "./camera";
import { drawAguaObj, canalCells } from "./agua-ui";
import { PLOT_STRIDE, LOOK_STAGE, LOOK_CROP, LOOK_PEST, LOOK_PSTAGE, LOOK_BED, LOOK_WEED, LOOK_SOWN, LOOK_CENTER } from "../core/protocol";
import { FALTAS } from "../content/huertos";
import {
  camaSprite, cultivoSprite, malezaSprite, mohoSprite, mosquillaSprite, huertoIconSprite, huertoIconOf, semilleroSprite, spriteCanvas,
  type AnyCanvas, type Sprite,
} from "../art";
import type { VisitorCamp } from "../core/protocol";
import { drawPiedra, drawManta, enCamino, drawHumo } from "./trato-draw";
import {
  type TileAtlas, type IconName, type Season, Kind, VARIANTS, ICON_SIZE, UI,
  buildAtlas, buildIconAtlas, DwarfCache, terrainPalette, kindOf, tileMask, variantOf, flatColor, ambient, dwarfLook, toHex,
  KIND_COUNT, CREATURE_SIZE, CREATURE_KINDS, creatureSprite, createCanvas, watchCanvas, canvasEpoch, markCanvasesLost, canvasBlank, putSprite, paintMaterialTile, drawnMaterial, MATERIAL_TINT, mix,
} from "../art";

/** Radio de luz de una hoguera encendida, en casillas (HEARTH_RADIUS de systems/tuning.ts). */
const HEARTH_LIGHT = 5;

/** Píxeles por casilla en el lienzo horneado (tamaño del arte). */
export const T = 12;
/** Por debajo de este tamaño de casilla (px CSS) se dibujan colores planos y puntos. */
export const FAR_TILE = 10;
/** Paletas (nivel y estación) cuyo atlas y casillas con material se guardan: ~10 niveles a la vista sin repintar. */
const PALETTE_CACHE = 12;

export interface Selection {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  /** Fase 6b: trazo en L de una acequia (en vez de un rectángulo). */
  line?: boolean;
}

/** Lo que la interfaz superpone al mapa: colono seleccionado y modo de orden directa. */
export interface Overlay {
  selected: number | null;
  /** Resaltar las casillas marcadas (se está eligiendo el objetivo de una orden directa). */
  orderMode: boolean;
  /** Tiempo (ms) para animar sprites, agua, el anillo de selección y las crisis. */
  time: number;
  /** "Reducir movimiento": lo que late (el contorno del fantasma) queda quieto. */
  still?: boolean;
  /** Animal elegido (tarjeta abierta): anillo como el del colono. */
  animal?: number | null;
  /** Herramienta Hoguera activa: se ve el radio de luz de cada hoguera. */
  hearthTool?: boolean;
  /**
   * Herramienta Huerto activa en un lugar con huertos secos (LUGAR-01): 1 = la casilla tiene agua a 3 o menos.
   * Esas casillas se aclaran; el resto se oscurece un poco, para que la franja junto al agua salte a la vista.
   */
  farmWater?: Uint8Array | null;
  /** Fase 6b: estado de cada casilla de agua del nivel (1 llena, 2 baja, 3 seca): la baja se aclara, la seca es barro. */
  waterState?: Uint8Array | null;
  /** Fase 6b, segunda parte: objetos del agua del nivel (agua-ui.ts, de a cuatro: tipo, x, y, estado). */
  aguaObj?: Int16Array | null;
  /** Menú 🔨: acabados del nivel (de a cuatro: x, y, bits pulida/losa/grabado, material de la losa). */
  pulidas?: Int16Array | null;
  /** Fase 7, tramo 2: marcas de la sociedad del nivel (sociedad-draw.ts, de a cuatro). */
  sociedad?: Int16Array | null;
  /** Ficha 15: el plano de la colonia del nivel, si la capa 🗺 está prendida (lo dibuja client/plano-draw.ts). */
  plano?: Int16Array | null;
  /** Fase 6f: bancales del nivel (Snapshot.plots), el semillero (x, y, llenado) y la lente 🌱 (% de cada bancal). */
  plots?: Int32Array | null;
  semillero?: Int32Array | null;
  farmLens?: boolean;
  /** Fase 6a, tramo 2: el suelo del cuarto de la tarjeta abierta (casillas 3D) y su tramo de calidad (color). */
  cuarto?: { tiles: number[]; tramo: number } | null;
  /** REV4-11: visitantes acampados en la ladera (se dibujan solo en la superficie). */
  visitors?: VisitorCamp[] | null;
  /** Fase 7c: la piedra del trato (superficie); estado 0 = fantasma. */
  piedra?: { x: number; y: number; estado: number } | null;
  /** Fase 6e: brillo de primera vez sobre una casilla del nivel z (mientras el tick de la foto sea menor que `until`). */
  brillo?: { x: number; y: number; z: number; until: number } | null;
  /** Sacudida de la cámara en px CSS (src/feel). */
  shakeX?: number;
  shakeY?: number;
}

/** Fase 6a, tramo 2: tinte del cuarto por tramo de calidad (pelado, sencillo, cuidado, digno: los de la tarjeta). */
const CUARTO_TINTE = ["#ff9a7a", "#d8cdb8", "#b6e08a", "#ffd76a"];

/** Color de la lente 🌱 según el % de un bancal (verde entero, amarillo justo, ámbar a medias, rojo poco). */
export function lensColor(pct: number): string {
  return pct >= 100 ? "#8fd16b" : pct >= 75 ? "#d6d36b" : pct >= 50 ? "#ffb347" : "#ff7a66";
}

/** Color del ánimo: verde contento, amarillo neutro, naranja tenso, rojo mal (siempre junto a una cara o un número). */
export function moodColor(mood: number): string {
  return mood >= 30 ? UI.moodGood : mood >= 0 ? UI.moodOk : mood >= -30 ? UI.moodLow : UI.moodBad;
}

/** Cuadro de animación de los enanos (cada 280 ms) y del agua (cada 350 ms). */
const dwarfFrame = (time: number) => Math.floor(time / 280) & 1;
const waterFrame = (time: number) => Math.floor(time / 350) % VARIANTS;

/**
 * Hora del día para la luz de la superficie (0 = medianoche, 0,5 = mediodía). El día del juego empieza al
 * amanecer (tick 0 de cada día: ahí suena "Amanece") y anochece a mitad del día (suena "Anochece"), así que
 * la primera mitad del día recorre de amanecer (0,27) a atardecer (0,78) y la segunda, la noche.
 */
function dayFracOf(tick: number): number {
  const p = (tick % TICKS_PER_DAY) / TICKS_PER_DAY;
  const DAWN = 0.27, DUSK = 0.78;
  return p < 0.5 ? DAWN + (p / 0.5) * (DUSK - DAWN) : (DUSK + ((p - 0.5) / 0.5) * (1 + DAWN - DUSK)) % 1;
}

const packRGB = (c: readonly number[]) => ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0; // RGBA little-endian

/** Lascas del rincón de tallado (fracciones de la casilla). */
const TALL_LASCAS: readonly (readonly [number, number])[] = [
  [0.14, 0.72],
  [0.66, 0.76],
  [0.22, 0.38],
  [0.58, 0.34],
];

const GLOW_STOPS: [number, string][] = [[0, "rgba(255,170,70,1)"], [0.45, "rgba(255,140,50,.55)"], [0.85, "rgba(255,120,40,.12)"], [1, "rgba(255,120,40,0)"]];
const EMBER_STOPS: [number, string][] = [[0, "rgba(230,60,30,1)"], [0.5, "rgba(190,40,20,.5)"], [1, "rgba(150,30,20,0)"]];

/** Fase 6g, tramo 3: lo que se dibuja encima de un enano (odre, chispa); lo pone client/hecho-aparte.ts al cargar. */
export const ENCIMA: { f?: (ctx: CanvasRenderingContext2D, px: number, py: number, ts: number, flags: number, chispa: number, time: number, child: boolean, estilo: number, pies: number) => void } = {};
/**
 * Fase 6g, tramo 3: los objetos de la elaboración que se dibujan en el módulo aparte (tina, telar, muebles, nicho: tipos
 * 13 a 16) y el motivo de la cultura sobre las vasijas (3) y el banco (11). Hasta que llega, esos no se dibujan.
 */
/** Ficha 15: la capa del plano de la colonia; la pone client/plano-draw.ts al cargar (con `import()`, por el tope). */
export const PLANO: { f?: (ctx: CanvasRenderingContext2D, data: Int16Array, ts: number, ox: number, oy: number, tx0: number, ty0: number, tx1: number, ty1: number, far: boolean) => void } = {};
export const OBJETO: { f?: (ctx: CanvasRenderingContext2D, tipo: number, px: number, py: number, ts: number, n: number, time: number, estilo: number) => void } = {};

export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  /** Terreno horneado (T px por casilla). */
  private off: HTMLCanvasElement;
  private offCtx: CanvasRenderingContext2D;
  private img: ImageData | null = null;
  private pix: Uint32Array | null = null;
  /** Colores planos (1 px por casilla) para el zoom lejano. */
  private flat: HTMLCanvasElement;
  private flatCtx: CanvasRenderingContext2D;
  private flatImg: ImageData | null = null;
  private flatPix: Uint32Array | null = null;
  private atlas: TileAtlas | null = null;
  private atlasPix: Uint32Array | null = null;
  private atlasW = 0;
  private atlasKey = "";
  private flatOf: number[] = [];
  /** Material de cada casilla del nivel visible (MAPA-01) y casillas teñidas por (tipo, máscara, variante, material). */
  private mats: Uint8Array | null = null;
  private matTiles = new Map<number, Uint32Array>();
  /** Atlas y casillas pintadas por paleta (nivel y estación), de la menos a la más reciente. */
  private palettes = new Map<string, { atlas: TileAtlas; pix: Uint32Array; w: number; flatOf: number[]; matTiles: Map<number, Uint32Array>; matFlat: Map<number, number> }>();
  private matFlat = new Map<number, number>();
  private prevTiles: Uint8Array | null = null;
  private dirty: Uint8Array | null = null;
  icons = buildIconAtlas();
  readonly dwarves = new DwarfCache();
  /** `canvasEpoch()` con el que se armaron los lienzos de sprites (atlas, íconos, animales, luces, terreno horneado). */
  private epoch = canvasEpoch();
  /** REV4-11: enanos de las visitas (aparte: no entran en el retain de los colonos). */
  private guests = new DwarfCache();
  private hatOf = new Map<number, string>();
  /** Mira a la izquierda: según el último paso de cada colono (por id). */
  private facing = new Map<number, { x: number; left: boolean }>();
  private seen = new Set<number>();
  private snapsSinceRetain = 0;
  /** Origen de la vista (px CSS, alineado a píxeles del dispositivo) del último cuadro. */
  private ox = 0;
  private oy = 0;
  private ts = 1;
  snap: Snapshot | null = null;
  dpr = 1;
  /** Hay agua visible: el mapa se anima aunque no pase nada más. */
  waterVisible = false;
  /** Hay hogueras encendidas o animales a la vista (llama y paso de los animales). */
  lifeVisible = false;
  /** Hoja de animales: una fila por especie, dos cuadros de paso (12 px). */
  private creatures = Renderer.buildCreatures();
  /** Luz cálida de hoguera, prerrenderizada una vez (se dibuja escalada: barato). */
  private glow = Renderer.buildGlow(GLOW_STOPS);
  /** Brasa dormida (fase 6e): resplandor rojo, chico y bajo (otro color que la llama). */
  private ember = Renderer.buildGlow(EMBER_STOPS);
  private static buildCreatures(): HTMLCanvasElement {
    const c = createCanvas(CREATURE_SIZE * 2, CREATURE_SIZE * CREATURE_KINDS);
    for (let sp = 0; sp < CREATURE_KINDS; sp++) for (let f = 0; f < 2; f++) putSprite(c, creatureSprite(sp, f), f * CREATURE_SIZE, sp * CREATURE_SIZE);
    return c as HTMLCanvasElement;
  }
  private static buildGlow(stops: [number, string][]): HTMLCanvasElement {
    const c = createCanvas(64, 64) as HTMLCanvasElement;
    const g = c.getContext("2d")!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, color] of stops) gr.addColorStop(at, color);
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return c;
  }
  /** Mira a la izquierda (animales): último paso de cada uno. */
  private beastFacing = new Map<number, { x: number; left: boolean }>();

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.off = createCanvas(1, 1) as HTMLCanvasElement;
    this.offCtx = this.off.getContext("2d")!;
    this.flat = createCanvas(1, 1) as HTMLCanvasElement;
    this.flatCtx = this.flat.getContext("2d")!;
    watchCanvas(canvas);
    // Sin evento `contextrestored` (navegadores que no lo mandan): al volver a la app, una sonda de 1 px en el atlas de
    // íconos dice si los lienzos quedaron en blanco.
    if (typeof document !== "undefined")
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && canvasBlank(this.icons.canvas, this.icons.probe.x, this.icons.probe.y)) markCanvasesLost();
      });
  }

  /**
   * Los lienzos se perdieron (Chrome en Android, ver `canvasEpoch` en src/art/atlas.ts): se rehace todo lo pintado una
   * sola vez. Las hojas de los enanos se rehacen solas en DwarfCache; el terreno se vuelve a hornear entero.
   */
  private rebuildCanvases(): void {
    this.epoch = canvasEpoch();
    this.icons = buildIconAtlas();
    this.creatures = Renderer.buildCreatures();
    this.glow = Renderer.buildGlow(GLOW_STOPS);
    this.ember = Renderer.buildGlow(EMBER_STOPS);
    this.huertoCache.clear();
    this.palettes.clear();
    this.atlas = null;
    this.atlasKey = "";
    this.img = null; // fuerza el horneado entero (y un lienzo de terreno nuevo)
    if (this.snap) this.setSnapshot(this.snap);
  }

  resize(): void {
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
  }

  /** Casilla (fraccionaria) → px CSS, con el mismo origen y sacudida que el último cuadro dibujado. */
  toScreen = (tx: number, ty: number): { x: number; y: number } => ({ x: this.ox + tx * this.ts, y: this.oy + ty * this.ts });

  /**
   * Atlas del nivel y la estación. Se guardan los últimos PALETTE_CACHE (atlas, colores planos y casillas con
   * material ya pintadas): volver a un nivel o a una estación ya vista no repinta nada (auditoría fase 4, #7).
   */
  private ensureAtlas(s: Snapshot): boolean {
    const season = dateOf(s.tick).season as Season;
    const key = `${s.z}|${s.d}|${season}`;
    if (key === this.atlasKey && this.atlas) return false;
    this.atlasKey = key;
    let e = this.palettes.get(key);
    if (e) this.palettes.delete(key); // al final: la más reciente
    else {
      const atlas = buildAtlas(T, terrainPalette({ z: s.z, maxZ: Math.max(1, s.d - 1), season }));
      const c = atlas.canvas as HTMLCanvasElement;
      const data = (c.getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, c.width, c.height);
      const flatOf: number[] = [];
      for (let k = 0; k < KIND_COUNT; k++) flatOf[k] = packRGB(flatColor(atlas.palette, k as Kind));
      e = { atlas, pix: new Uint32Array(data.data.buffer), w: c.width, flatOf, matTiles: new Map(), matFlat: new Map() };
      while (this.palettes.size >= PALETTE_CACHE) this.palettes.delete(this.palettes.keys().next().value!);
    }
    this.palettes.set(key, e);
    this.atlas = e.atlas;
    this.atlasPix = e.pix;
    this.atlasW = e.w;
    this.flatOf = e.flatOf;
    this.matTiles = e.matTiles;
    this.matFlat = e.matFlat;
    return true;
  }

  setSnapshot(s: Snapshot): void {
    const newAtlas = this.ensureAtlas(s);
    const resized = !this.img || this.off.width !== s.w * T || this.off.height !== s.h * T;
    if (resized) {
      this.off.width = s.w * T;
      this.off.height = s.h * T;
      this.img = this.offCtx.createImageData(s.w * T, s.h * T);
      this.pix = new Uint32Array(this.img.data.buffer);
      this.flat.width = s.w;
      this.flat.height = s.h;
      this.flatImg = this.flatCtx.createImageData(s.w, s.h);
      this.flatPix = new Uint32Array(this.flatImg.data.buffer);
      this.dirty = new Uint8Array(s.w * s.h);
    }
    // Materiales (MAPA-01): llegan solo cuando cambian; las casillas que cambiaron de material se rehornean.
    const pm = this.mats;
    let matsFull = false;
    if (s.mats) {
      matsFull = !pm || pm.length !== s.mats.length;
      this.mats = s.mats;
    } else if (pm && pm.length !== s.tiles.length) this.mats = null;
    const full = resized || newAtlas || matsFull || !this.prevTiles || this.prevTiles.length !== s.tiles.length;
    const pt = this.prevTiles;
    const dirty = this.dirty!;
    const w = s.w, h = s.h;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    const mark = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      dirty[y * w + x] = 1;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    };
    if (full) {
      dirty.fill(1);
      x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1;
    } else {
      for (let i = 0; i < s.tiles.length; i++) {
        if (pt![i] === s.tiles[i]) continue;
        const x = i % w, y = (i / w) | 0;
        // La máscara depende de los vecinos: se rehornean la casilla y sus 4 vecinas.
        mark(x, y); mark(x + 1, y); mark(x - 1, y); mark(x, y + 1); mark(x, y - 1);
      }
      if (s.mats && pm && pm !== s.mats)
        for (let i = 0; i < s.mats.length; i++) if (pm[i] !== s.mats[i]) mark(i % w, (i / w) | 0);
    }
    if (x1 >= 0) {
      const tiles = s.tiles;
      const tileAt = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : tiles[y * w + x]);
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const i = y * w + x;
          if (!dirty[i]) continue;
          dirty[i] = 0;
          this.bakeTile(s, tileAt, x, y);
        }
      this.offCtx.putImageData(this.img!, 0, 0, x0 * T, y0 * T, (x1 - x0 + 1) * T, (y1 - y0 + 1) * T);
      this.flatCtx.putImageData(this.flatImg!, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }
    this.prevTiles = s.tiles;
    this.snap = s;
    this.trackPeople(s);
    this.trackBeasts(s);
  }

  private bakeTile(s: Snapshot, tileAt: (x: number, y: number) => number, x: number, y: number): void {
    const t = s.tiles[y * s.w + x];
    const kind = kindOf(t, s.z);
    const mask = tileMask(tileAt, x, y, s.z);
    const v = kind === Kind.Water ? 0 : variantOf(x, y, s.z); // el agua se anima encima
    const dst = this.pix!, stride = s.w * T;
    // Un árbol o una mata solo se dibujan sobre tierra: talados (o bajo un huerto o una escalera), sin material.
    const mat = this.mats ? drawnMaterial(kind, this.mats[y * s.w + x]) : 0;
    const tint = mat ? MATERIAL_TINT[mat] : null;
    if (tint) {
      // Casilla con el tono de su material (y copa en árboles y matas), cacheada por tipo, máscara, variante y material.
      const key = ((kind * 16 + mask) * VARIANTS + v) * 256 + mat;
      let px = this.matTiles.get(key);
      if (!px) this.matTiles.set(key, (px = paintMaterialTile(kind, mask, v, T, this.atlas!.palette, mat).px));
      for (let py = 0; py < T; py++) dst.set(px.subarray(py * T, py * T + T), (y * T + py) * stride + x * T);
      const fk = kind * 256 + mat;
      let f = this.matFlat.get(fk);
      if (f === undefined) this.matFlat.set(fk, (f = packRGB(mix(flatColor(this.atlas!.palette, kind), tint, kind === Kind.Water ? 0 : 0.45).map(Math.round))));
      this.flatPix![y * s.w + x] = f;
      return;
    }
    const r = this.atlas!.rect(kind, mask, v);
    const src = this.atlasPix!, aw = this.atlasW;
    for (let py = 0; py < T; py++) {
      const so = (r.y + py) * aw + r.x;
      dst.set(src.subarray(so, so + T), (y * T + py) * stride + x * T);
    }
    this.flatPix![y * s.w + x] = this.flatOf[kind];
  }

  /** Dirección de cada colono y limpieza de la caché de sprites (los ids que dejan de verse se olvidan). */
  private trackPeople(s: Snapshot): void {
    const ag = s.agents;
    for (let k = 0; k < ag.length; k += AGENT_STRIDE) {
      const id = ag[k + A_ID], x = ag[k + A_X];
      this.seen.add(ag[k + A_PERSON]);
      const f = this.facing.get(id);
      if (!f) this.facing.set(id, { x, left: false });
      else if (x !== f.x) {
        f.left = x < f.x;
        f.x = x;
      }
    }
    if (++this.snapsSinceRetain >= 600) {
      // ~1 minuto de fotos: se guardan solo las hojas de quienes se vieron en ese tiempo.
      this.dwarves.retain(this.seen);
      for (const k of this.hatOf.keys()) if (!this.seen.has(k)) this.hatOf.delete(k);
      this.seen = new Set();
      this.snapsSinceRetain = 0;
    }
  }

  private trackBeasts(s: Snapshot): void {
    const fa = s.fauna;
    if (!fa) return;
    for (let k = 0; k + FAUNA_STRIDE <= fa.length; k += FAUNA_STRIDE) {
      const id = fa[k + F_ID], x = fa[k + F_X];
      const f = this.beastFacing.get(id);
      if (!f) this.beastFacing.set(id, { x, left: false });
      else if (x !== f.x) {
        f.left = x < f.x;
        f.x = x;
      }
    }
    if (this.beastFacing.size > 96) this.beastFacing.clear();
  }

  /**
   * Fase 6d (sucesos raros): la señal antes del daño, en su casilla. Un anillo violeta que late (lo mismo para todas,
   * para que se aprenda a buscarlo) y el dibujo de lo que se ve: el aire dulce que sube de la veta (ondas verdes), alguien
   * perdido (una antorcha), grietas en el huerto, manchas negras en lo guardado y la carne con manchas verdes.
   */
  private drawRarezas(tx0: number, ty0: number, tx1: number, ty1: number, ov: Overlay): void {
    const { ctx, snap: s } = this;
    const rz = s?.rarezas;
    if (!rz || !rz.length) return;
    const ts = this.ts, ox = this.ox, oy = this.oy;
    for (let k = 0; k + 2 < rz.length; k += 3) {
      const x = rz[k], y = rz[k + 1], marca = rz[k + 2];
      if (x < tx0 - 1 || x > tx1 || y < ty0 - 1 || y > ty1) continue;
      const px = ox + x * ts, py = oy + y * ts, cx = px + ts / 2, cy = py + ts / 2;
      const a = 0.45 + 0.3 * Math.sin(ov.time / 300);
      ctx.save();
      ctx.strokeStyle = `rgba(190, 160, 255, ${a.toFixed(2)})`;
      ctx.lineWidth = Math.max(2, ts / 7);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(6, ts * (0.85 + 0.1 * Math.sin(ov.time / 300))), 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = Math.max(1, ts / 12);
      if (marca === 1) {
        // Aire dulce: tres ondas verdes que suben.
        ctx.strokeStyle = "#9be07a";
        const rise = ((ov.time / 40) % ts) * 0.3;
        for (let j = 0; j < 3; j++) {
          const bx = px + ts * (0.25 + j * 0.25), by = py + ts * 0.8 - rise;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx - ts * 0.1, by - ts * 0.2, bx, by - ts * 0.4);
          ctx.quadraticCurveTo(bx + ts * 0.1, by - ts * 0.55, bx, by - ts * 0.65);
          ctx.stroke();
        }
      } else if (marca === 2) {
        // Alguien perdido: una antorcha clavada con su llama.
        ctx.fillStyle = "#6e4a2a";
        ctx.fillRect(cx - ts * 0.05, cy - ts * 0.05, ts * 0.1, ts * 0.4);
        ctx.fillStyle = Math.sin(ov.time / 90) > 0 ? "#ffb347" : "#ffd27a";
        ctx.beginPath();
        ctx.ellipse(cx, cy - ts * 0.15, ts * 0.12, ts * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (marca === 3) {
        // Grietas: zigzag oscuro sobre el huerto.
        ctx.strokeStyle = "#2a1a10";
        ctx.lineWidth = Math.max(1, ts / 10);
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.15, py + ts * 0.3);
        ctx.lineTo(px + ts * 0.4, py + ts * 0.5);
        ctx.lineTo(px + ts * 0.3, py + ts * 0.7);
        ctx.lineTo(px + ts * 0.65, py + ts * 0.55);
        ctx.lineTo(px + ts * 0.85, py + ts * 0.8);
        ctx.stroke();
      } else {
        // Moho o carne mala: un bulto con manchas (negras o verdes).
        ctx.fillStyle = marca === 5 ? "#b0574a" : "#c9a55a";
        ctx.beginPath();
        ctx.ellipse(cx, cy + ts * 0.1, ts * 0.3, ts * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = marca === 5 ? "#6fbf5a" : "#1a1410";
        for (const [dx, dy] of [[-0.12, 0.05], [0.08, 0.12], [0.15, 0.0]] as const) ctx.fillRect(cx + dx * ts, cy + dy * ts, Math.max(1, ts * 0.08), Math.max(1, ts * 0.08));
      }
      ctx.restore();
    }
  }

  /**
   * Fase 6e (systems/vista.ts): la tabla de muescas (tabla de madera apoyada, con las muescas en grupos de cinco, una
   * por día contado: hasta 2 grupos a la vista) y el brillo de un día sobre lo que se usó por primera vez.
   */
  private drawVista(tx0: number, ty0: number, tx1: number, ty1: number, ov: Overlay): void {
    const { ctx, snap: s } = this;
    if (!s) return;
    const ts = this.ts, ox = this.ox, oy = this.oy;
    const vi = s.vista;
    if (vi && vi.length)
      for (let k = 0; k + 3 < vi.length; k += 4) {
        const tipo = vi[k], x = vi[k + 1], y = vi[k + 2], n = vi[k + 3];
        if (x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
        const px = ox + x * ts, py = oy + y * ts;
        if (tipo !== 1) {
          this.drawObjeto(tipo, px, py, n, ov.time);
          continue;
        }
        // Tabla: rectángulo de madera clara con borde oscuro y una pata; las muescas, rayas oscuras de 4 + 1 cruzada.
        const bx = px + ts * 0.14, by = py + ts * 0.22, bw = ts * 0.72, bh = ts * 0.46;
        ctx.fillStyle = "#3a2a1c";
        ctx.fillRect(px + ts * 0.46, by + bh, ts * 0.08, ts * 0.24);
        ctx.fillStyle = "#b98c56";
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = "#3a2a1c";
        ctx.lineWidth = Math.max(1, ts / 16);
        ctx.strokeRect(bx, by, bw, bh);
        if (ts >= 8 && n > 0) {
          // Dos grupos de cinco como mucho (a 384 px una tabla mide menos de 30 px: más no se leería).
          const shown = Math.min(n, 10);
          const step = bw / 10.5;
          ctx.lineWidth = Math.max(1, ts / 26);
          ctx.beginPath();
          for (let j = 0; j < shown; j++) {
            const g = Math.floor(j / 5), q = j % 5;
            const gx = bx + step * (1 + g * 5);
            if (q < 4) {
              ctx.moveTo(gx + q * step, by + bh * 0.2);
              ctx.lineTo(gx + q * step, by + bh * 0.8);
            } else {
              ctx.moveTo(gx - step * 0.5, by + bh * 0.7);
              ctx.lineTo(gx + step * 3.5, by + bh * 0.3);
            }
          }
          ctx.stroke();
        }
      }
    const b = ov.brillo;
    if (b && b.z === s.z && s.tick < b.until && b.x >= tx0 - 1 && b.x <= tx1 && b.y >= ty0 - 1 && b.y <= ty1) {
      // Brillo suave y dorado que late (un día de juego): marca la cosa nueva sin tapar nada.
      const a = 0.35 + 0.25 * Math.sin(ov.time / 260);
      const cx = ox + (b.x + 0.5) * ts, cy = oy + (b.y + 0.5) * ts;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 226, 140, ${a.toFixed(2)})`;
      ctx.lineWidth = Math.max(2, ts / 8);
      ctx.beginPath();
      ctx.arc(cx, cy, ts * (0.7 + 0.08 * Math.sin(ov.time / 260)), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** Lienzos de los dibujos del huerto (src/art/huerto.ts), hechos una vez por clave. */
  private huertoCache = new Map<string, AnyCanvas>();
  private huertoCanvas(key: string, make: () => Sprite): AnyCanvas {
    let c = this.huertoCache.get(key);
    if (!c) this.huertoCache.set(key, (c = spriteCanvas(make())));
    return c;
  }

  /**
   * Fase 6f ("Huertos vivos"; V6F de docs/diseno.md): cada casilla de bancal con su cama, su cultivo en la etapa, la
   * maleza y la peste (la mosquilla en dos cuadros); un solo ícono por bancal, en su casilla del centro (la peste, o lo
   * que falta si crece a menos del 75 %); con 🌱, el color de la lente según el %. Devuelve si hay algo animado.
   */
  private drawBancales(tx0: number, ty0: number, tx1: number, ty1: number, ov: Overlay, far: boolean): boolean {
    const { ctx } = this;
    const ts = this.ts, ox = this.ox, oy = this.oy;
    const pl = ov.plots;
    let anim = false;
    const frame = Math.floor(ov.time / 280) & 1;
    if (pl)
      for (let k = 0; k + PLOT_STRIDE - 1 < pl.length; k += PLOT_STRIDE) {
        const x = pl[k], y = pl[k + 1];
        if (x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
        const look = pl[k + 2], pct = pl[k + 3], lack = pl[k + 4];
        const px = ox + x * ts, py = oy + y * ts;
        const stage = (look >> LOOK_STAGE) & 7, crop = (look >> LOOK_CROP) & 3, pest = (look >> LOOK_PEST) & 3, pstage = (look >> LOOK_PSTAGE) & 3;
        const bed = (look >> LOOK_BED) & 3, weed = (look >> LOOK_WEED) & 3, sown = (look >> LOOK_SOWN) & 1, center = (look >> LOOK_CENTER) & 1;
        if (far) {
          if (ov.farmLens) {
            ctx.globalAlpha = 0.55;
            ctx.fillStyle = lensColor(pct);
            ctx.fillRect(px, py, ts, ts);
            ctx.globalAlpha = 1;
          }
          continue;
        }
        const v = (x * 7 + y * 13) & 3;
        ctx.drawImage(this.huertoCanvas(`c${bed}${v}`, () => camaSprite(bed, v)), px, py, ts, ts);
        if (sown && stage > 0) ctx.drawImage(this.huertoCanvas(`k${crop}${stage}${v & 1}`, () => cultivoSprite(crop, stage, v)), px, py, ts, ts);
        if (weed) ctx.drawImage(this.huertoCanvas(`m${weed}`, () => malezaSprite(weed)), px, py, ts, ts);
        if (pest === 1) ctx.drawImage(this.huertoCanvas(`o${pstage}`, () => mohoSprite(pstage === 2)), px, py, ts, ts);
        else if (pest === 2) {
          anim = true;
          ctx.drawImage(this.huertoCanvas(`q${pstage}${frame}`, () => mosquillaSprite(pstage === 2, frame)), px, py, ts, ts);
        }
        if (ov.farmLens) {
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = lensColor(pct);
          ctx.fillRect(px, py, ts, ts);
          ctx.globalAlpha = 1;
        }
        if (center && ts >= 14) {
          const id = pest === 1 ? "moho" : pest === 2 ? "mosquilla" : pct < 75 ? (FALTAS[lack]?.id ?? "") : "";
          const name = id ? huertoIconOf(id) : null;
          if (name) {
            const sz = Math.max(ICON_SIZE, Math.round(ts * 0.6));
            ctx.fillStyle = "rgba(10,8,6,.55)";
            ctx.beginPath();
            ctx.arc(px + ts - sz / 2, py + sz / 2, sz * 0.62, 0, Math.PI * 2);
            ctx.fill();
            ctx.drawImage(this.huertoCanvas(`i${name}`, () => huertoIconSprite(name)), px + ts - sz, py, sz, sz);
          }
        }
      }
    const sm = ov.semillero;
    if (sm && sm.length >= 3 && !far) {
      const x = sm[0], y = sm[1];
      if (x >= tx0 && x < tx1 && y >= ty0 && y < ty1) ctx.drawImage(this.huertoCanvas(`s${sm[2]}`, () => semilleroSprite(sm[2])), ox + x * ts, oy + y * ts, ts, ts);
    }
    return anim;
  }

  /**
   * Fase 6e, tajada 3 (systems/vista.ts): los objetos del saber, con siluetas propias que se leen en gris: ahumadero
   * (dos postes, travesaño y tiras colgando; humo bajo y gris si humea), vasijas (de 1 a 4 panzas con cuello, y la
   * cuenta si hay más), horno (cúpula con boca; brasa y humo recto si tiene fuego), estantes (dos tablas con bultos),
   * círculo (anillo de piedras) y piedra de rito (lápida redonda con la marca del oficio). Pocos por pantalla: unos
   * rectángulos y arcos por objeto.
   */
  private drawObjeto(tipo: number, px: number, py: number, n: number, time: number): void {
    const ctx = this.ctx, ts = this.ts;
    if (tipo >= 13 && tipo < 100) {
      OBJETO.f?.(this.ctx, tipo, px, py, ts, n, time, this.snap?.estilo ?? -1);
      return;
    }
    const base = tipo >= 100;
    if (base) tipo -= 100;
    else if ((tipo === 3 || tipo === 11) && OBJETO.f) {
      // Primero el objeto de siempre; encima, el motivo de la cultura.
      this.drawObjeto(tipo + 100, px, py, n, time);
      OBJETO.f(this.ctx, tipo, px, py, ts, n, time, this.snap?.estilo ?? -1);
      return;
    }
    const u = ts / 12;
    const lw = Math.max(1, ts / 16);
    ctx.save();
    if (tipo === 2) {
      ctx.fillStyle = "#3a2a1c";
      ctx.fillRect(px + u * 2, py + u * 3, u, u * 8);
      ctx.fillRect(px + u * 9, py + u * 3, u, u * 8);
      ctx.fillRect(px + u * 1, py + u * 3, u * 10, u);
      ctx.fillStyle = "#9c4a34";
      for (const sx of [4, 6, 8]) ctx.fillRect(px + u * sx - u * 0.5, py + u * 4, u, u * (sx === 6 ? 4 : 3));
      if (n > 0) {
        // Humo bajo y denso, gris, que se arrastra de lado (distinto de las chispas de la hoguera).
        const t = (time / 900) % 1;
        ctx.fillStyle = "rgba(170, 166, 158, 0.55)";
        for (let j = 0; j < 3; j++) {
          const f = (t + j / 3) % 1;
          ctx.beginPath();
          ctx.ellipse(px + u * (3 + f * 7), py + u * (2.5 - f * 1.5), u * (1.2 + f), u * (0.7 + f * 0.4), 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (tipo === 3) {
      // Fase 6g: el número lleva el mejor grado en los bits de arriba (0x1000 fino, 0x2000 de maestro).
      const fina = (n & 0x1000) !== 0, maestra = (n & 0x2000) !== 0;
      n &= 0xfff;
      const shown = Math.max(1, Math.min(4, n));
      const spots = [[3.5, 7.5], [8.5, 7.5], [6, 4.5], [6, 9]].slice(0, shown);
      for (const [cx, cy] of spots) {
        ctx.fillStyle = "#b8683a";
        ctx.beginPath();
        ctx.ellipse(px + u * cx, py + u * cy, u * 1.9, u * 2.1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#6e3a20";
        ctx.fillRect(px + u * (cx - 0.9), py + u * (cy - 3), u * 1.8, u * 1.2);
        ctx.strokeStyle = "#4a2614";
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(px + u * (cx - 1.6), py + u * cy);
        ctx.lineTo(px + u * (cx + 1.6), py + u * cy);
        ctx.stroke();
      }
      if (maestra) {
        // De maestro: borde claro en la vasija del frente (ficha §1).
        const [cx, cy] = spots[0];
        ctx.strokeStyle = "#fbf3dc";
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.ellipse(px + u * cx, py + u * cy, u * 1.9, u * 2.1, 0, Math.PI * 0.6, Math.PI * 1.4);
        ctx.stroke();
      }
      if (fina || maestra) {
        // Fino: un píxel de brillo.
        const [cx, cy] = spots[0];
        ctx.fillStyle = "#fffaf0";
        ctx.fillRect(px + u * (cx - 1), py + u * (cy - 1.2), u, u);
      }
      if (n > 4 && ts >= 16) {
        ctx.fillStyle = "#f4ecd8";
        ctx.font = `bold ${Math.round(ts * 0.36)}px system-ui, sans-serif`;
        ctx.textAlign = "right";
        ctx.fillText(String(n), px + ts - u * 0.5, py + u * 3.5);
      }
    } else if (tipo === 4) {
      // Cúpula de barro claro sobre una base de piedra oscura: se distingue del pasto también en gris.
      ctx.fillStyle = "#d8a070";
      ctx.beginPath();
      ctx.ellipse(px + u * 6, py + u * 10, u * 5, u * 6.5, 0, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = "#3a2214";
      ctx.lineWidth = lw * 1.5;
      ctx.stroke();
      ctx.fillStyle = "#3a3430";
      ctx.fillRect(px + u * 0.5, py + u * 10, u * 11, u * 1.5);
      ctx.fillStyle = n > 0 ? (Math.sin(time / 300) > 0 ? "#f08a3a" : "#d0582a") : "#2a1a12";
      ctx.beginPath();
      ctx.ellipse(px + u * 6, py + u * 10, u * 1.8, u * 2.2, 0, Math.PI, 0);
      ctx.fill();
      if (n > 0) {
        // Humo recto desde la cúpula.
        const t = (time / 700) % 1;
        ctx.fillStyle = "rgba(200, 196, 188, 0.5)";
        for (let j = 0; j < 3; j++) {
          const f = (t + j / 3) % 1;
          ctx.beginPath();
          ctx.arc(px + u * 6, py + u * (3 - f * 4), u * (0.7 + f * 0.6), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (tipo === 5) {
      ctx.fillStyle = "#3a2a1c";
      ctx.fillRect(px + u * 1, py + u * 2, u, u * 9);
      ctx.fillRect(px + u * 10, py + u * 2, u, u * 9);
      ctx.fillStyle = "#9a8a72";
      ctx.fillRect(px + u * 1, py + u * 5, u * 10, u);
      ctx.fillRect(px + u * 1, py + u * 9, u * 10, u);
      ctx.fillStyle = "#c08a52";
      // Bultos y vasijas chicas sobre cada tabla.
      for (const [bx, by, bh] of [[2.5, 3, 2], [5.5, 3.5, 1.5], [7.8, 3, 2], [3, 7, 2], [6.5, 7.5, 1.5]]) ctx.fillRect(px + u * bx, py + u * by, u * 1.5, u * bh);
    } else if (tipo === 6) {
      ctx.fillStyle = "#8c867c";
      ctx.strokeStyle = "#3a352e";
      ctx.lineWidth = lw;
      for (let j = 0; j < 7; j++) {
        const a = (j / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(px + u * (6 + Math.cos(a) * 4.2), py + u * (6.5 + Math.sin(a) * 3.6), u * 1.1, u * 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (tipo === 8) {
      // Fase 6g: fosa de cocción. Hoyo oscuro con borde de piedras; cociendo, brasa y humo gris que sube torcido.
      ctx.fillStyle = "#2a1e16";
      ctx.beginPath();
      ctx.ellipse(px + u * 6, py + u * 8, u * 4.6, u * 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#8c867c";
      ctx.strokeStyle = "#3a352e";
      ctx.lineWidth = lw;
      for (let j = 0; j < 8; j++) {
        const a = (j / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(px + u * (6 + Math.cos(a) * 5), py + u * (8 + Math.sin(a) * 3), u * 0.9, u * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (n > 0) {
        ctx.fillStyle = Math.sin(time / 260) > 0 ? "#e0582a" : "#b04020";
        ctx.fillRect(px + u * 4, py + u * 7.5, u * 4, u);
        ctx.fillStyle = "#a8603e";
        ctx.fillRect(px + u * 5, py + u * 6.5, u * 2, u * 1.2);
        const t = (time / 1100) % 1;
        ctx.fillStyle = "rgba(150, 146, 140, 0.6)";
        for (let j = 0; j < 3; j++) {
          const f = (t + j / 3) % 1;
          ctx.beginPath();
          ctx.ellipse(px + u * (6 + Math.sin(f * 5) * 1.5), py + u * (6 - f * 6), u * (0.8 + f), u * (0.6 + f * 0.5), 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (tipo === 9) {
      // Fase 6g: repisa de herramientas contra la roca, en cinco niveles (0 vacía … 4 llena contra la reserva). Vacía
      // muestra la silueta punteada de lo que falta.
      ctx.fillStyle = "#5a3e26";
      ctx.fillRect(px + u * 1, py + u * 9, u * 10, u * 1.2);
      ctx.fillRect(px + u * 1.5, py + u * 10, u * 0.8, u * 1.5);
      ctx.fillRect(px + u * 9.7, py + u * 10, u * 0.8, u * 1.5);
      const lleno = Math.max(0, Math.min(4, n));
      for (let j = 0; j < 4; j++) {
        const x = px + u * (2 + j * 2.2);
        if (j < lleno) {
          ctx.fillStyle = "#6e4a2c";
          ctx.fillRect(x + u * 0.5, py + u * 3, u * 0.7, u * 6);
          ctx.fillStyle = j % 2 ? "#d8d4ca" : "#8c867c";
          ctx.fillRect(x - u * 0.3, py + u * 2, u * 2, u * 1.4);
        } else {
          ctx.strokeStyle = "rgba(216, 212, 202, 0.55)";
          ctx.lineWidth = Math.max(1, lw * 0.6);
          ctx.setLineDash([u * 0.6, u * 0.6]);
          ctx.strokeRect(x - u * 0.3, py + u * 2, u * 2, u * 7);
          ctx.setLineDash([]);
        }
      }
    } else if (tipo === 10) {
      // Fase 6g: montón de tiestos (vasijas rotas): curvas rojizas quebradas, más cuantos más hay.
      const shown = Math.max(2, Math.min(6, n + 1));
      ctx.strokeStyle = "#a8603e";
      ctx.lineWidth = lw * 1.6;
      for (let j = 0; j < shown; j++) {
        const cx = px + u * (3 + ((j * 5) % 7)), cy = py + u * (6 + ((j * 3) % 5));
        ctx.beginPath();
        ctx.arc(cx, cy, u * 1.4, Math.PI * (0.1 + j * 0.3), Math.PI * (0.9 + j * 0.3));
        ctx.stroke();
      }
      ctx.fillStyle = "#6e3a24";
      ctx.fillRect(px + u * 4, py + u * 9.5, u * 4, u);
    } else if (tipo === 11) {
      // Fase 6g, tramo 2: banco de trabajo de piedra pulida (tablero claro sobre dos patas, con una lasca encima); el
      // brillo según su grado (n).
      ctx.fillStyle = "#6e665c";
      ctx.fillRect(px + u * 2.5, py + u * 7, u * 1.4, u * 4);
      ctx.fillRect(px + u * 8.1, py + u * 7, u * 1.4, u * 4);
      ctx.fillStyle = "#c8c2b6";
      ctx.fillRect(px + u * 1.5, py + u * 5.5, u * 9, u * 1.8);
      ctx.fillStyle = "#f0ece2";
      ctx.fillRect(px + u * 1.5, py + u * 5.5, u * 9, u * 0.5);
      ctx.fillStyle = "#8c867c";
      ctx.fillRect(px + u * 4.5, py + u * 4.5, u * 1.6, u * 1);
      if (n >= 3) {
        ctx.fillStyle = "rgba(255, 240, 180, 0.8)";
        ctx.fillRect(px + u * 9, py + u * 5, u * 0.8, u * 0.8);
      }
    } else if (tipo === 12) {
      // Fase 6g, tramo 2: lascas en el rincón (lo que sobra de tallar y de lo roto): astillas grises en el suelo.
      const shown = Math.max(2, Math.min(7, n));
      ctx.fillStyle = "#9a948a";
      for (let j = 0; j < shown; j++) {
        const cx = px + u * (2.5 + ((j * 4) % 7)), cy = py + u * (7.5 + ((j * 5) % 4));
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + u * 1.2, cy + u * 0.3);
        ctx.lineTo(cx + u * 0.4, cy + u * 0.9);
        ctx.closePath();
        ctx.fill();
      }
    } else if (tipo === 7) {
      // Lápida: piedra alta de canto redondo, con la marca del oficio (una figura distinta por oficio).
      ctx.fillStyle = "#9a948a";
      ctx.beginPath();
      ctx.moveTo(px + u * 3.5, py + u * 11);
      ctx.lineTo(px + u * 3.5, py + u * 5);
      ctx.arc(px + u * 6, py + u * 5, u * 2.5, Math.PI, 0);
      ctx.lineTo(px + u * 8.5, py + u * 11);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#3a352e";
      ctx.lineWidth = lw;
      ctx.stroke();
      ctx.beginPath();
      const cx = px + u * 6, cy = py + u * 7;
      switch (n) {
        case 0: ctx.moveTo(cx - u * 1.5, cy + u); ctx.lineTo(cx, cy - u); ctx.lineTo(cx + u * 1.5, cy + u); break; // minería: pico
        case 1: ctx.moveTo(cx, cy + u * 1.5); ctx.lineTo(cx, cy - u); ctx.moveTo(cx - u, cy); ctx.lineTo(cx, cy - u); ctx.lineTo(cx + u, cy); break; // brote
        case 2: ctx.rect(cx - u, cy - u, u * 2, u * 2); break; // piedra de obra
        case 3: ctx.arc(cx, cy, u * 1.2, 0, Math.PI); break; // cuenco
        case 4: ctx.moveTo(cx - u * 1.5, cy - u); ctx.lineTo(cx + u * 1.5, cy + u); ctx.moveTo(cx - u * 1.5, cy + u); ctx.lineTo(cx + u * 1.5, cy - u); break; // lascas
        case 5: ctx.moveTo(cx, cy + u * 1.5); ctx.lineTo(cx, cy - u * 1.5); ctx.lineTo(cx - u * 0.8, cy - u * 0.5); break; // lanza
        case 6: ctx.arc(cx, cy, u * 1.2, 0, Math.PI * 2); break; // trato: ronda
        default: ctx.moveTo(cx - u * 1.3, cy); ctx.lineTo(cx + u * 1.3, cy); ctx.moveTo(cx, cy - u * 1.3); ctx.lineTo(cx, cy + u * 1.3); // medicina
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Fase 6a (systems/obras.ts; fichas de la 6a en docs/diseno.md): el rayado ocre tenue de "No aquí", el jergón (óvalo
   * bajo color paja, horizontal) y el fantasma: la obra al 40 % con un contorno de puntos color hueso, distinto de la
   * selección (rayas con relleno), del borde de la luz (círculo naranja) y del peligro (elipse roja). Un rincón por
   * cavar se ve como la sombra del hueco sobre la roca.
   */
  private dashTs = -1;
  private dashWork: number[] = [];
  private dashGhost: number[] = [];
  private drawObras(tx0: number, ty0: number, tx1: number, ty1: number, time: number): void {
    const { ctx, snap: s } = this;
    if (!s) return;
    const ts = this.ts, ox = this.ox, oy = this.oy;
    const no = s.noObras;
    if (no && no.length) {
      ctx.save();
      ctx.strokeStyle = "rgba(196, 150, 70, 0.35)";
      ctx.lineWidth = Math.max(1, ts / 14);
      ctx.beginPath();
      for (let k = 0; k + 1 < no.length; k += 2) {
        const x = no[k], y = no[k + 1];
        if (x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
        const px = ox + x * ts, py = oy + y * ts;
        ctx.moveTo(px, py + ts / 2);
        ctx.lineTo(px + ts / 2, py);
        ctx.moveTo(px, py + ts);
        ctx.lineTo(px + ts, py);
        ctx.moveTo(px + ts / 2, py + ts);
        ctx.lineTo(px + ts, py + ts / 2);
        ctx.moveTo(px, py + ts / 2);
        ctx.lineTo(px + ts / 2, py + ts);
        ctx.moveTo(px, py);
        ctx.lineTo(px + ts, py + ts);
        ctx.moveTo(px + ts / 2, py);
        ctx.lineTo(px + ts, py + ts / 2);
      }
      ctx.stroke();
      ctx.restore();
    }
    const ob = s.obras;
    if (!ob || !ob.length) return;
    for (let k = 0; k + 3 < ob.length; k += 4) {
      // Forma (systems/obras.ts, `nivel`): 0 hueco cavado sin jergón, 1 jergón del corro, 2 jergón de rincón o nicho,
      // 3 jergón chico; +4 enrollado ("Aquí dormía"); +16 sobre su cama de madera; 8 rincón de tallado; 9 hoguera
      // propuesta; 10 columna de la cava.
      const col = ob[k + 2] === 10;
      const x = ob[k], y = ob[k + 1], tall = ob[k + 2] === 8, hog = ob[k + 2] === 9 || col, forma = ob[k + 2] & 3, roll = !hog && !tall && (ob[k + 2] & 4) !== 0, estado = ob[k + 3];
      if (x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
      const px = ox + x * ts, py = oy + y * ts;
      const ghost = estado !== 2;
      ctx.save();
      if (ghost) ctx.globalAlpha = 0.4;
      if (col) {
        // Columna que la cava va a levantar (autonomía, tramo 2): el fuste redondo apenas dibujado.
        ctx.fillStyle = "#b9ab93";
        ctx.strokeStyle = "#3a3026";
        ctx.lineWidth = Math.max(1, ts / 16);
        ctx.beginPath();
        ctx.arc(px + ts / 2, py + ts / 2, ts * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (hog) {
        // Hoguera propuesta: el anillo de piedras y la llama apenas dibujada (lo que pidieron, todavía no está).
        ctx.fillStyle = "#8d8a84";
        ctx.strokeStyle = "#3a3632";
        ctx.lineWidth = Math.max(1, ts / 16);
        for (let j = 0; j < 6; j++) {
          const a = (j / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(px + ts / 2 + Math.cos(a) * ts * 0.28, py + ts * 0.56 + Math.sin(a) * ts * 0.2, ts * 0.08, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = "#ff9a3c";
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.5, py + ts * 0.22);
        ctx.quadraticCurveTo(px + ts * 0.66, py + ts * 0.46, px + ts * 0.5, py + ts * 0.58);
        ctx.quadraticCurveTo(px + ts * 0.34, py + ts * 0.46, px + ts * 0.5, py + ts * 0.22);
        ctx.fill();
      } else if (tall) {
        // Rincón de tallado: piedra plana de yunque, lascas claras alrededor y un percutor redondo.
        ctx.fillStyle = "#8d8a84";
        ctx.strokeStyle = "#3a3632";
        ctx.lineWidth = Math.max(1, ts / 16);
        ctx.beginPath();
        ctx.ellipse(px + ts * 0.46, py + ts * 0.6, ts * 0.3, ts * 0.17, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#b3b0a8";
        ctx.fillRect(px + ts * 0.28, py + ts * 0.5, ts * 0.3, ts * 0.06);
        ctx.fillStyle = "#e4ddc8";
        for (const [fx, fy] of TALL_LASCAS) ctx.fillRect(px + ts * fx, py + ts * fy, Math.max(1, ts * 0.09), Math.max(1, ts * 0.06));
        ctx.fillStyle = "#6e5a48";
        ctx.beginPath();
        ctx.arc(px + ts * 0.8, py + ts * 0.42, ts * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Hueco por cavar: la sombra del hueco sobre la roca.
      else if (forma !== 1 && ghost && !hog) {
        ctx.fillStyle = "#1c1814";
        ctx.fillRect(px + ts * 0.12, py + ts * 0.12, ts * 0.76, ts * 0.76);
      }
      if (roll) {
        // Jergón enrollado en una esquina, atado con una cuerda: aquí dormía alguien.
        ctx.fillStyle = "#b08f4c";
        ctx.strokeStyle = "#4a3518";
        ctx.lineWidth = Math.max(1, ts / 16);
        const rx = px + ts * 0.18, ry = py + ts * 0.6, rw = ts * 0.5, rh = ts * 0.24;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.beginPath();
        ctx.ellipse(rx + rw, ry + rh / 2, rh * 0.32, rh / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "#6b4a1e";
        ctx.beginPath();
        ctx.moveTo(rx + rw * 0.5, ry);
        ctx.lineTo(rx + rw * 0.5, ry + rh);
        ctx.stroke();
      } else if (forma !== 0 && !tall && !hog) {
        // Jergón: óvalo bajo y ancho en la mitad de abajo, paja con tallos claros y borde oscuro (el chico, más chico).
        const small = forma === 3;
        const cx = px + ts / 2, cy = py + ts * (small ? 0.7 : 0.64), rx = ts * (small ? 0.26 : 0.4), ry = ts * (small ? 0.15 : 0.2);
        if (ob[k + 2] & 16) {
          // Salas, parte 3: la cama de madera debajo del jergón (tablas y cabecera).
          ctx.fillStyle = "#9a6a3a";
          ctx.fillRect(cx - rx * 1.1, cy - ry * 0.6, rx * 2.2, ry * 1.9);
          ctx.fillStyle = "#5e3e20";
          ctx.fillRect(cx - rx * 1.2, cy - ry * 1.3, rx * 0.25, ry * 2.6);
          if (ob[k + 2] & 32) {
            // Salas, parte 5: la cama torneada, con un poste con su bulbo en cada esquina.
            ctx.fillStyle = "#b07a44";
            for (const [dx, dy] of [[-1.15, -0.75], [1.05, -0.75], [-1.15, 1.2], [1.05, 1.2]]) ctx.fillRect(cx + dx * rx - rx * 0.12, cy + dy * ry - ry * 0.25, rx * 0.28, ry * 0.5);
          }
        }
        ctx.fillStyle = "#c9a55a";
        ctx.strokeStyle = "#4a3518";
        ctx.lineWidth = Math.max(1, ts / 16);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "#ead08c";
        ctx.lineWidth = Math.max(1, ts / 24);
        ctx.beginPath();
        for (let j = -1; j <= 1; j++) {
          ctx.moveTo(cx - rx * 0.6, cy + j * ry * 0.45);
          ctx.lineTo(cx + rx * 0.6, cy + j * ry * 0.45 - ry * 0.15);
        }
        ctx.stroke();
      }
      ctx.restore();
      if (ghost) {
        // Contorno de puntos color hueso sobre un trazo oscuro (REV6A-10: se distingue en gris, sobre pasto y sobre
        // roca), más tupido cuando ya están trabajando; late despacio salvo con "Reducir movimiento".
        ctx.save();
        const lw = Math.max(1, ts / 12);
        ctx.globalAlpha = time ? 0.8 + 0.2 * Math.sin(time / 420 + x * 0.7 + y * 0.3) : 1;
        ctx.strokeStyle = "rgba(20, 15, 10, 0.75)";
        ctx.lineWidth = lw * 2.2;
        ctx.strokeRect(px + ts * 0.08, py + ts * 0.08, ts * 0.84, ts * 0.84);
        ctx.strokeStyle = "#efe4c8";
        ctx.lineWidth = lw;
        ctx.lineCap = "round";
        // Guiones fijos (AUD6A-14): dos arreglos que se rehacen solo al cambiar el zoom, no uno por fantasma y cuadro.
        if (this.dashTs !== ts) {
          this.dashTs = ts;
          const dot = Math.max(0.5, ts / 24);
          this.dashWork = [dot, ts / 10];
          this.dashGhost = [dot, ts / 6];
        }
        ctx.setLineDash(estado === 1 ? this.dashWork : this.dashGhost);
        ctx.strokeRect(px + ts * 0.08, py + ts * 0.08, ts * 0.84, ts * 0.84);
        ctx.setLineDash([]);
        // Chispa de "obra sola" en la esquina.
        ctx.fillStyle = "#efe4c8";
        const r = Math.max(1.5, ts * 0.09);
        const sx = px + ts * 0.82, sy = py + ts * 0.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy - r);
        ctx.lineTo(sx + r, sy);
        ctx.lineTo(sx, sy + r);
        ctx.lineTo(sx - r, sy);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /** Estado de la hoguera en (x, y) del nivel visible (bits HEARTH_*; 0 = apagada o no hay). */
  private hearthState(x: number, y: number): number {
    const h = this.snap?.hearths;
    if (!h) return 0;
    for (let k = 0; k + 2 < h.length; k += 3) if (h[k] === x && h[k + 1] === y) return h[k + 2];
    return 0;
  }

  private hat(person: number): string {
    let c = this.hatOf.get(person);
    if (!c) this.hatOf.set(person, (c = toHex(dwarfLook(person).hat)));
    return c;
  }

  draw(cam: Camera, sel: Selection | null, ov: Overlay = { selected: null, orderMode: false, time: 0 }): void {
    if (this.epoch !== canvasEpoch()) this.rebuildCanvases();
    const { ctx, canvas, snap: s, dpr } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = UI.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!s || !this.atlas) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const ts = cam.tile;
    // Origen alineado a píxeles del dispositivo: con zoom entero, cada píxel del arte mide lo mismo.
    this.ts = ts;
    this.ox = Math.round((cam.vw / 2 - cam.cx * ts + (ov.shakeX ?? 0)) * dpr) / dpr;
    this.oy = Math.round((cam.vh / 2 - cam.cy * ts + (ov.shakeY ?? 0)) * dpr) / dpr;
    const ox = this.ox, oy = this.oy;
    const far = ts < FAR_TILE;

    // Rango visible de casillas (recorte a la vista).
    const tx0 = Math.max(0, Math.floor(-ox / ts));
    const ty0 = Math.max(0, Math.floor(-oy / ts));
    const tx1 = Math.min(s.w, Math.ceil((cam.vw - ox) / ts));
    const ty1 = Math.min(s.h, Math.ceil((cam.vh - oy) / ts));
    if (tx1 <= tx0 || ty1 <= ty0) return;
    const vx = ox + tx0 * ts, vy = oy + ty0 * ts, vw = (tx1 - tx0) * ts, vh = (ty1 - ty0) * ts;
    if (far) ctx.drawImage(this.flat, tx0, ty0, tx1 - tx0, ty1 - ty0, vx, vy, vw, vh);
    else ctx.drawImage(this.off, tx0 * T, ty0 * T, (tx1 - tx0) * T, (ty1 - ty0) * T, vx, vy, vw, vh);

    // Borde del mapa.
    ctx.strokeStyle = UI.line;
    ctx.lineWidth = 2;
    ctx.strokeRect(ox - 1, oy - 1, s.w * ts + 2, s.h * ts + 2);

    // Agua animada, marcas y flechas de escalera.
    const atlas = this.atlas;
    const wf = waterFrame(ov.time);
    const big = ts >= 12;
    const stairPx = big ? (Math.max(1, Math.floor((ts * dpr * 0.42) / ICON_SIZE)) * ICON_SIZE) / dpr : 0;
    const icons = this.icons;
    const tiles = s.tiles;
    const tileAt = (x: number, y: number) => (x < 0 || y < 0 || x >= s.w || y >= s.h ? -1 : tiles[y * s.w + x]);
    let water = false;
    let life = false;
    for (let y = ty0; y < ty1; y++)
      for (let x = tx0; x < tx1; x++) {
        const i = y * s.w + x;
        const mk = s.marks[i];
        const t = tiles[i];
        if (!mk && t !== Tile.Stair && t !== Tile.Water && t !== Tile.Hearth) continue;
        const px = ox + x * ts, py = oy + y * ts;
        if (t === Tile.Water) {
          const ws = ov.waterState && ov.waterState.length === s.w * s.h ? ov.waterState[i] : 1;
          if (ws !== 3) water = true;
          if (!far && wf !== 0 && ws !== 3) {
            const r = atlas.rect(Kind.Water, tileMask(tileAt, x, y, s.z), wf);
            ctx.drawImage(atlas.canvas, r.x, r.y, r.w, r.h, px, py, ts, ts);
          }
          // Fase 6b: baja (orilla de barro clara encima) o seca (barro cuarteado, sin brillo).
          if (ws === 2) {
            ctx.fillStyle = "rgba(196, 168, 120, 0.30)";
            ctx.fillRect(px, py, ts, ts);
          } else if (ws === 3) {
            ctx.fillStyle = "rgba(104, 84, 60, 0.88)";
            ctx.fillRect(px, py, ts, ts);
            if (ts >= 8) {
              ctx.strokeStyle = "rgba(60, 46, 32, 0.9)";
              ctx.lineWidth = Math.max(1, ts / 16);
              ctx.beginPath();
              ctx.moveTo(px + ts * 0.2, py + ts * 0.3);
              ctx.lineTo(px + ts * 0.5, py + ts * 0.5);
              ctx.lineTo(px + ts * 0.8, py + ts * 0.35);
              ctx.moveTo(px + ts * 0.5, py + ts * 0.5);
              ctx.lineTo(px + ts * 0.45, py + ts * 0.85);
              ctx.stroke();
            }
          }
        }
        if (t === Tile.Hearth && !far) {
          const hst = this.hearthState(x, y);
          if (hst & HEARTH_DOZING) {
            // Brasa dormida (fase 6e): sin llama, ceniza encima y brasas rojas que laten despacio.
            life = true;
            const r = atlas.rect(Kind.Hearth, tileMask(tileAt, x, y, s.z), 0);
            ctx.drawImage(atlas.canvas, r.x, r.y, r.w, r.h, px, py, ts, ts);
            ctx.fillStyle = "#3b3632";
            ctx.beginPath();
            ctx.arc(px + ts / 2, py + ts / 2, ts * 0.3, 0, Math.PI * 2);
            ctx.fill();
            const pulse = 0.65 + 0.35 * Math.sin(ov.time / 600 + x + y);
            ctx.fillStyle = `rgba(226, 70, 34, ${pulse.toFixed(2)})`;
            ctx.fillRect(px + ts * 0.34, py + ts * 0.5, ts * 0.12, ts * 0.1);
            ctx.fillRect(px + ts * 0.52, py + ts * 0.44, ts * 0.12, ts * 0.1);
            ctx.fillRect(px + ts * 0.44, py + ts * 0.58, ts * 0.12, ts * 0.08);
            ctx.fillStyle = "#8a827a";
            ctx.fillRect(px + ts * 0.4, py + ts * 0.36, ts * 0.2, ts * 0.07);
          } else if (hst & HEARTH_LIT) {
            // Llama viva: alterna las variantes del atlas (la punta se inclina), como el agua.
            life = true;
            const r = atlas.rect(Kind.Hearth, tileMask(tileAt, x, y, s.z), Math.floor(ov.time / 220) % VARIANTS);
            ctx.drawImage(atlas.canvas, r.x, r.y, r.w, r.h, px, py, ts, ts);
          } else {
            // Apagada: ceniza gris sobre la llama (forma de la hoguera igual, sin fuego ni luz).
            ctx.fillStyle = "#3b3632";
            ctx.beginPath();
            ctx.arc(px + ts / 2, py + ts / 2, ts * 0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#8a827a";
            ctx.fillRect(px + ts * 0.38, py + ts * 0.46, ts * 0.24, ts * 0.1);
            ctx.fillRect(px + ts * 0.44, py + ts * 0.36, ts * 0.12, ts * 0.1);
          }
        }
        if (t === Tile.Stair && big) {
          const up = s.above.length > 0 && s.above[i] === Tile.Stair;
          const down = s.below.length > 0 && s.below[i] === Tile.Stair;
          if (up) {
            const r = icons.rect("up");
            ctx.drawImage(icons.canvas, r.x, r.y, r.w, r.h, px + ts * 0.04, py + ts * 0.04, stairPx, stairPx);
          }
          if (down) {
            const r = icons.rect("down");
            ctx.drawImage(icons.canvas, r.x, r.y, r.w, r.h, px + ts * 0.96 - stairPx, py + ts * 0.96 - stairPx, stairPx, stairPx);
          }
        }
        if (mk === Mark.Dig || mk === Mark.Stair) {
          if (big) {
            const r = atlas.mark(mk === Mark.Dig ? "dig" : "stair");
            ctx.drawImage(atlas.canvas, r.x, r.y, r.w, r.h, px, py, ts, ts);
          } else {
            ctx.globalAlpha = 0.6;
            ctx.fillStyle = mk === Mark.Dig ? UI.markDig : UI.markStair;
            ctx.fillRect(px, py, ts, ts);
            ctx.globalAlpha = 1;
          }
        } else if (mk >= Mark.Quitar) drawMarcaConstruir(ctx, mk, px, py, ts); // menú 🔨 (construir-draw.ts)
      }
    this.waterVisible = water;

    // Fase 6f: los bancales (cama, cultivo, maleza, pestes, un ícono por bancal), el semillero y la lente 🌱.
    if ((ov.plots || ov.semillero) && this.drawBancales(tx0, ty0, tx1, ty1, ov, far)) life = true;
    // Fase 6a: zonas "No aquí", jergones y rincones, y el fantasma de lo que harán solos.
    if (!far) this.drawObras(tx0, ty0, tx1, ty1, ov.still ? 0 : ov.time);
    // Arreglos f7 (ficha G31): la manta sobre la cama y las tablas que se secan (client/hecho-aparte.ts, aparte).
    const ofi = this.snap?.oficios;
    if (!far && ofi && ofi.length && OBJETO.f)
      for (let k = 0; k + 2 < ofi.length; k += 3)
        if (ofi[k] >= tx0 && ofi[k] < tx1 && ofi[k + 1] >= ty0 && ofi[k + 1] < ty1)
          OBJETO.f(this.ctx, ofi[k + 2], this.ox + ofi[k] * this.ts, this.oy + ofi[k + 1] * this.ts, this.ts, 0, ov.time, this.snap?.estilo ?? -1);
    // Fase 6e: la tabla de muescas y el brillo de la primera vez.
    if (!far) this.drawVista(tx0, ty0, tx1, ty1, ov);
    // Fase 6b, segunda parte: puestos, nasas, pozos, acequias, gotas de aviso, vega, limo y grietas.
    if (!far && ov.pulidas && ov.pulidas.length) drawAcabados(this.ctx, ov.pulidas, this.ts, this.ox, this.oy, tx0, ty0, tx1, ty1);
    if (!far && ov.aguaObj && ov.aguaObj.length) drawAguaObj(this.ctx, ov.aguaObj, this.ts, this.ox, this.oy, tx0, ty0, tx1, ty1, ov.time);
    if (ov.plano && ov.plano.length && PLANO.f) PLANO.f(this.ctx, ov.plano, this.ts, this.ox, this.oy, tx0, ty0, tx1, ty1, far); // ficha 15
    if (!far && ov.sociedad && ov.sociedad.length) drawSociedad(this.ctx, ov.sociedad, this.ts, this.ox, this.oy, tx0, ty0, tx1, ty1, ov.still ? 0 : ov.time);
    this.drawRarezas(tx0, ty0, tx1, ty1, ov);
    if (ZONAS2D.f) ZONAS2D.f(this.ctx, this.ts, this.ox, this.oy, tx0, ty0, tx1, ty1, far, ov.time); // Z2: zonas del jugador
    // Las cadenas (src/core/caos, D1; Ficha 19): rombo naranja que late donde arde, cuadro gris donde quedó ceniza.
    const inc = this.snap?.incendio;
    if (inc && inc.length) dibujarIncendio(this.ctx, inc, this.snap!.z, this.ts, this.ox, this.oy, tx0, ty0, tx1, ty1, ov.time);

    // Recolección automática (sin marca del jugador): un punto discreto en la esquina de la casilla.
    const fo = s.forage;
    if (fo && fo.length && ts >= 6) {
      ctx.fillStyle = "rgba(255, 236, 170, 0.75)";
      const r = Math.max(1.5, ts * 0.1);
      ctx.beginPath();
      for (let k = 0; k + 1 < fo.length; k += 2) {
        const x = fo[k], y = fo[k + 1];
        if (x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
        const cx = ox + x * ts + ts * 0.82, cy = oy + y * ts + ts * 0.18;
        ctx.moveTo(cx + r, cy);
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // Luz del día: solo en la superficie (bajo tierra la cueva es estable).
    const amb = s.z === 0 ? ambient(dayFracOf(s.tick)) : null;
    const ambColor = amb && amb.k > 0 ? toHex(amb.color) : null;
    if (ambColor) {
      ctx.globalCompositeOperation = "multiply";
      ctx.fillStyle = ambColor;
      ctx.fillRect(vx, vy, vw, vh);
      ctx.globalCompositeOperation = "source-over";
    }

    // Luz cálida de las hogueras encendidas (sutil; más fuerte de noche en la superficie). Marca la zona segura.
    const hs = s.hearths;
    if (hs && hs.length) {
      const night = amb ? amb.k : 0;
      const R = (HEARTH_LIGHT + 0.5) * ts;
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = s.z === 0 ? 0.1 + 0.3 * night : 0.14;
      // Brasa dormida (fase 6e): luz roja y corta, de EMBER_RADIUS casillas (2), o hasta el corro que duerme alrededor
      // (fase 6a, el radio viene en el estado): las fieras se acercan a lo que queda fuera.
      const emberR = (st: number) => ((st >> HEARTH_R_SHIFT) || 2) + 0.5;
      for (let k = 0; k + 2 < hs.length; k += 3) {
        if (!(hs[k + 2] & HEARTH_LIT)) continue;
        const doze = (hs[k + 2] & HEARTH_DOZING) !== 0;
        const cx = ox + (hs[k] + 0.5) * ts, cy = oy + (hs[k + 1] + 0.5) * ts;
        const r = doze ? emberR(hs[k + 2]) * ts : R;
        if (cx + r < vx || cx - r > vx + vw || cy + r < vy || cy - r > vy + vh) continue;
        ctx.drawImage(doze ? this.ember : this.glow, cx - r, cy - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      if (ov.hearthTool) {
        // Al elegir 🔥: el borde de la luz de cada hoguera (hasta dónde no entran las fieras).
        ctx.strokeStyle = "rgba(255,200,120,.7)";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        for (let k = 0; k + 2 < hs.length; k += 3) {
          ctx.beginPath();
          ctx.arc(ox + (hs[k] + 0.5) * ts, oy + (hs[k + 1] + 0.5) * ts, (hs[k + 2] & HEARTH_DOZING ? emberR(hs[k + 2]) : HEARTH_LIGHT + 0.5) * ts, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
    }

    // LUGAR-01: con 🌱, dónde un huerto rinde entero (agua a 3 casillas o menos en este nivel).
    const fw = ov.farmWater;
    if (fw && fw.length === s.w * s.h) this.drawFarmWater(fw, tx0, ty0, tx1, ty1);

    // Fase 6a, tramo 2: el cuarto de la tarjeta abierta, teñido por su tramo de calidad (la lente de cuartos de a uno).
    const cu = ov.cuarto;
    if (cu && cu.tiles.length) {
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = CUARTO_TINTE[cu.tramo] ?? CUARTO_TINTE[1];
      const plane = s.w * s.h;
      for (const i of cu.tiles) {
        const r = i % plane;
        const x = r % s.w,
          y = Math.floor(r / s.w);
        if (x >= tx0 - 1 && x <= tx1 && y >= ty0 - 1 && y <= ty1) ctx.fillRect(ox + x * ts, oy + y * ts, ts, ts);
      }
      ctx.globalAlpha = 1;
    }

    // Orden directa: las casillas marcadas laten para indicar dónde tocar.
    if (ov.orderMode) {
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(ov.time / 180);
      ctx.fillStyle = "#ffffff";
      for (let y = ty0; y < ty1; y++)
        for (let x = tx0; x < tx1; x++) if (s.marks[y * s.w + x]) ctx.fillRect(ox + x * ts, oy + y * ts, ts, ts);
      ctx.globalAlpha = 1;
    }

    // Vista previa del rectángulo que se está pintando.
    if (sel) this.drawSelection(sel);

    if (this.drawBeasts(tx0, ty0, tx1, ty1, ov, far)) life = true;
    const pd = s.z === 0 ? ov.piedra : null;
    if (pd && !far && pd.x >= tx0 - 1 && pd.x <= tx1 && pd.y >= ty0 - 1 && pd.y <= ty1) drawPiedra(this.ctx, ox + pd.x * ts, oy + pd.y * ts, ts, pd.estado === 0);
    if (s.z === 0 && ov.visitors?.length && this.drawVisitors(ov.visitors, tx0, ty0, tx1, ty1, ov, far)) life = true;
    this.lifeVisible = life;
    if (far) this.drawDots(tx0, ty0, tx1, ty1);
    else this.drawDwarves(tx0, ty0, tx1, ty1, ov);

    if (ambColor) {
      ctx.globalCompositeOperation = "multiply";
      ctx.globalAlpha = 0.33;
      ctx.fillStyle = ambColor;
      ctx.fillRect(vx, vy, vw, vh);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
  }

  /** Tinte de la herramienta Huerto: claro donde hay agua cerca, apagado lejos (sin tocar el agua ni lo sólido). */
  private drawFarmWater(fw: Uint8Array, tx0: number, ty0: number, tx1: number, ty1: number): void {
    const { ctx, snap: s } = this;
    if (!s) return;
    const ts = this.ts, ox = this.ox, oy = this.oy;
    const WATER: number = Tile.Water;
    ctx.fillStyle = "rgba(10, 8, 6, 0.38)";
    for (let y = ty0; y < ty1; y++)
      for (let x = tx0; x < tx1; x++) {
        const i = y * s.w + x;
        if (!fw[i] && s.tiles[i] !== WATER) ctx.fillRect(ox + x * ts, oy + y * ts, ts, ts);
      }
    ctx.fillStyle = "rgba(150, 240, 200, 0.30)";
    for (let y = ty0; y < ty1; y++)
      for (let x = tx0; x < tx1; x++) {
        const i = y * s.w + x;
        if (fw[i] && s.tiles[i] !== WATER) ctx.fillRect(ox + x * ts, oy + y * ts, ts, ts);
      }
    // Borde de la franja: una línea clara donde termina el agua cercana.
    if (ts >= 8) {
      ctx.strokeStyle = "rgba(170, 255, 215, 0.85)";
      ctx.lineWidth = Math.max(1, ts / 12);
      ctx.beginPath();
      for (let y = ty0; y < ty1; y++)
        for (let x = tx0; x < tx1; x++) {
          if (!fw[y * s.w + x]) continue;
          const px = ox + x * ts, py = oy + y * ts;
          if (x > 0 && !fw[y * s.w + x - 1]) (ctx.moveTo(px, py), ctx.lineTo(px, py + ts));
          if (x < s.w - 1 && !fw[y * s.w + x + 1]) (ctx.moveTo(px + ts, py), ctx.lineTo(px + ts, py + ts));
          if (y > 0 && !fw[(y - 1) * s.w + x]) (ctx.moveTo(px, py), ctx.lineTo(px + ts, py));
          if (y < s.h - 1 && !fw[(y + 1) * s.w + x]) (ctx.moveTo(px, py + ts), ctx.lineTo(px + ts, py + ts));
        }
      ctx.stroke();
    }
  }

  /**
   * Animales del nivel visible (F3-CAZA-01). Forma propia por especie (creatures.ts); las fieras llevan un
   * anillo rojo discontinuo bajo las patas y, si acechan, el ícono de alerta; las presas marcadas, una mira.
   * Devuelve true si hay alguno a la vista (para animar el paso).
   */
  private drawBeasts(tx0: number, ty0: number, tx1: number, ty1: number, ov: Overlay, far: boolean): boolean {
    const fa = this.snap?.fauna;
    if (!fa || !fa.length) return false;
    const { ctx, ts, ox, oy, dpr } = this;
    const frame = dwarfFrame(ov.time + 140);
    const n = Math.max(1, Math.round((ts * dpr) / T));
    const k1 = n / dpr;
    const iconPx = ICON_SIZE * k1;
    const icons = this.icons;
    let any = false;
    for (let k = 0; k + FAUNA_STRIDE <= fa.length; k += FAUNA_STRIDE) {
      const x = fa[k + F_X], y = fa[k + F_Y];
      if (x < tx0 - 1 || x > tx1 || y < ty0 - 1 || y > ty1) continue;
      any = true;
      const flags = fa[k + F_FLAGS];
      const sp = fa[k + F_SPECIES];
      const fierce = (flags & FA_DANGEROUS) !== 0;
      const px = ox + x * ts, py = oy + y * ts;
      // 8e (C1): las criaturas fantásticas no tienen dibujo 2D (el 2D quedó congelado): se ven como en el zoom lejano.
      if (far || sp >= CREATURE_KINDS) {
        // Zoom lejano: rombo (fiera) o círculo (mansa), con borde oscuro.
        const r = Math.max(2, ts * 0.38), cx = px + ts / 2, cy = py + ts / 2;
        ctx.beginPath();
        if (fierce) {
          ctx.moveTo(cx, cy - r - 1); ctx.lineTo(cx + r + 1, cy); ctx.lineTo(cx, cy + r + 1); ctx.lineTo(cx - r - 1, cy); ctx.closePath();
        } else ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = fierce ? UI.danger : "#d8b88a";
        ctx.strokeStyle = "#15100c";
        ctx.lineWidth = 1.5;
        ctx.fill();
        ctx.stroke();
        continue;
      }
      const young = (flags & FA_YOUNG) !== 0;
      const sz = young ? Math.round(ts * 0.72) : ts;
      const dx = px + (ts - sz) / 2, dy = py + (ts - sz);
      // Sombra y, en las fieras, anillo rojo discontinuo (forma, no solo color).
      ctx.fillStyle = "rgba(0,0,0,.4)";
      ctx.beginPath();
      ctx.ellipse(px + ts / 2, py + ts * 0.88, sz * 0.4, ts * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
      if (fierce) {
        // Anillo rojo discontinuo sobre uno oscuro: se lee en gris y sobre césped claro.
        ctx.beginPath();
        ctx.ellipse(px + ts / 2, py + ts * 0.88, ts * 0.5, ts * 0.2, 0, 0, Math.PI * 2);
        ctx.strokeStyle = "#15100c";
        ctx.lineWidth = Math.max(3, ts / 7);
        ctx.stroke();
        ctx.strokeStyle = UI.danger;
        ctx.lineWidth = Math.max(1.5, ts / 14);
        ctx.setLineDash([ts / 6, ts / 10]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (fa[k + F_ID] === ov.animal) {
        const pulse = 1 + 0.08 * Math.sin(ov.time / 200);
        ctx.strokeStyle = UI.select;
        ctx.lineWidth = Math.max(2, ts / 10);
        ctx.beginPath();
        ctx.ellipse(px + ts / 2, py + ts * 0.88, ts * 0.58 * pulse, ts * 0.26 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const S = CREATURE_SIZE;
      if (this.beastFacing.get(fa[k + F_ID])?.left) {
        ctx.setTransform(-dpr, 0, 0, dpr, (dx + sz) * dpr, dy * dpr);
        ctx.drawImage(this.creatures, frame * S, sp * S, S, S, 0, 0, sz, sz);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else ctx.drawImage(this.creatures, frame * S, sp * S, S, S, dx, dy, sz, sz);
      let icon: IconName | null = null;
      if (flags & FA_HUNTED) icon = "hunt";
      else if (flags & FA_STALK) icon = Math.sin(ov.time / 150) > -0.3 ? "alert" : null;
      if (icon) {
        const ir = icons.rect(icon);
        ctx.drawImage(icons.canvas, ir.x, ir.y, ir.w, ir.h, px + (ts - iconPx) / 2, dy - iconPx + k1, iconPx, iconPx);
      }
    }
    return any;
  }

  /**
   * REV4-11: el campamento de cada visita: una tienda con banderín y sus figuras (enanos de otro clan, con un
   * banderín sobre la cabeza para no confundirlos con los colonos). En zoom lejano, un triángulo por tienda.
   */
  private drawVisitors(list: VisitorCamp[], tx0: number, ty0: number, tx1: number, ty1: number, ov: Overlay, far: boolean): boolean {
    const { ctx, ts, ox, oy } = this;
    const inView = (x: number, y: number) => x >= tx0 - 1 && x <= tx1 && y >= ty0 - 1 && y <= ty1;
    const frame = dwarfFrame(ov.time + 70);
    let any = false;
    const tick = this.snap?.tick ?? 0;
    for (const v of list) {
      const [tx, ty] = v.tent;
      const trader = v.kind === "comerciantes";
      const cloth = trader ? "#c9873a" : "#6f8fb0";
      // Fase 7c: llegan caminando desde el borde y se van igual; la tienda y la manta están mientras acampan.
      const camino = enCamino(tick, v.arrived, v.leaves);
      const from = v.from;
      if (camino >= 1 && v.manta && v.goods && !far && inView(v.manta[0], v.manta[1])) {
        any = true;
        drawManta(ctx, ox + v.manta[0] * ts, oy + v.manta[1] * ts, ts, v.goods, "#a0442e");
      }
      if (v.mudo && camino >= 1 && inView(tx, ty)) {
        // Fase 7c, tramo 1: el depósito mudo: no se los ve, solo el humo de su fogata a lo lejos (la señal).
        any = true;
        drawHumo(ctx, ox + tx * ts, oy + ty * ts, ts, ov.time);
        continue;
      }
      if (camino >= 1 && inView(tx, ty)) {
        any = true;
        const px = ox + tx * ts, py = oy + ty * ts;
        // Tienda: triángulo con borde oscuro, abertura y banderín (forma, no solo color).
        ctx.fillStyle = "rgba(0,0,0,.4)";
        ctx.beginPath();
        ctx.ellipse(px + ts / 2, py + ts * 0.92, ts * 0.55, ts * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.5, py + ts * (far ? 0.05 : 0.12));
        ctx.lineTo(px + ts * 1.02, py + ts * 0.92);
        ctx.lineTo(px - ts * 0.02, py + ts * 0.92);
        ctx.closePath();
        ctx.fillStyle = cloth;
        ctx.strokeStyle = "#15100c";
        ctx.lineWidth = Math.max(1.5, ts / 12);
        ctx.fill();
        ctx.stroke();
        if (!far) {
          ctx.fillStyle = "#2a1d12";
          ctx.beginPath();
          ctx.moveTo(px + ts * 0.5, py + ts * 0.45);
          ctx.lineTo(px + ts * 0.66, py + ts * 0.92);
          ctx.lineTo(px + ts * 0.34, py + ts * 0.92);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#fff4c2";
          ctx.fillRect(px + ts * 0.5, py - ts * 0.08, ts * 0.22, ts * 0.12);
          ctx.fillStyle = "#15100c";
          ctx.fillRect(px + ts * 0.47, py - ts * 0.1, Math.max(1, ts * 0.05), ts * 0.26);
        }
      }
      if (far) continue;
      for (let k = 0; k + 1 < v.people.length; k += 2) {
        let x = v.people[k], y = v.people[k + 1];
        if (camino < 1 && from) {
          x = from[0] + (x - from[0]) * camino;
          y = from[1] + (y - from[1]) * camino;
        }
        if (!inView(x, y)) continue;
        any = true;
        const px = ox + x * ts, py = oy + y * ts;
        ctx.fillStyle = "rgba(0,0,0,.45)";
        ctx.beginPath();
        ctx.ellipse(px + ts / 2, py + ts - ts * 0.125, ts * 0.36, ts * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();
        const sheet = this.guests.get(100000 + v.clan * 16 + k, 1);
        const r = sheet.rect(Activity.Idle, frame, false);
        ctx.drawImage(sheet.canvas, r.x, r.y, r.w, r.h, px, py, ts, ts);
        // Banderín del color de la tienda sobre la cabeza: "es de afuera".
        ctx.fillStyle = cloth;
        ctx.strokeStyle = "#15100c";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.4, py - ts * 0.16);
        ctx.lineTo(px + ts * 0.66, py - ts * 0.08);
        ctx.lineTo(px + ts * 0.4, py);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    return any;
  }

  private drawSelection(sel: Selection): void {
    const ctx = this.ctx, ts = this.ts;
    if (sel.line) {
      // Acequia: las casillas del trazo en L, con el número de casillas.
      const cells = canalCells(sel.x0, sel.y0, sel.x1, sel.y1);
      ctx.fillStyle = sel.color;
      for (const [x, y] of cells) {
        const p = this.toScreen(x, y);
        ctx.globalAlpha = 0.35;
        ctx.fillRect(p.x + ts * 0.25, p.y + ts * 0.25, ts * 0.5, ts * 0.5);
      }
      ctx.globalAlpha = 1;
      const e = this.toScreen(sel.x1, sel.y1);
      const label = `〰 ${cells.length}`;
      ctx.font = "bold 14px system-ui, sans-serif";
      const lw = ctx.measureText(label).width + 10;
      const ly = e.y - 24 < 0 ? e.y + ts + 4 : e.y - 24;
      ctx.fillStyle = "rgba(14,12,10,.8)";
      ctx.fillRect(e.x, ly, lw, 20);
      ctx.fillStyle = sel.color;
      ctx.fillText(label, e.x + 5, ly + 15);
      return;
    }
    const a = this.toScreen(Math.min(sel.x0, sel.x1), Math.min(sel.y0, sel.y1));
    const wdt = (Math.abs(sel.x1 - sel.x0) + 1) * ts;
    const hgt = (Math.abs(sel.y1 - sel.y0) + 1) * ts;
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = sel.color;
    ctx.fillRect(a.x, a.y, wdt, hgt);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = sel.color;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(a.x + 1, a.y + 1, wdt - 2, hgt - 2);
    ctx.setLineDash([]);
    const label = `${Math.abs(sel.x1 - sel.x0) + 1}×${Math.abs(sel.y1 - sel.y0) + 1}`;
    ctx.font = "bold 14px system-ui, sans-serif";
    const lw = ctx.measureText(label).width + 10;
    const ly = a.y - 24 < 0 ? a.y + hgt + 4 : a.y - 24;
    ctx.fillStyle = "rgba(14,12,10,.8)";
    ctx.fillRect(a.x, ly, lw, 20);
    ctx.fillStyle = sel.color;
    ctx.fillText(label, a.x + 5, ly + 15);
  }

  /** Zoom lejano: un punto del color del sombrero por colono; si varios comparten casilla, un número. */
  private drawDots(tx0: number, ty0: number, tx1: number, ty1: number): void {
    const { ctx, ts, ox, oy } = this;
    const s = this.snap!;
    const ag = s.agents;
    const d = Math.max(3, Math.round(ts * 0.7));
    const count = new Map<number, number>();
    for (let k = 0; k < ag.length; k += AGENT_STRIDE) {
      const x = ag[k + A_X], y = ag[k + A_Y];
      if (x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
      const key = y * s.w + x;
      const n = (count.get(key) ?? 0) + 1;
      count.set(key, n);
      if (n > 1) continue;
      const cx = ox + (x + 0.5) * ts, cy = oy + (y + 0.5) * ts;
      const dead = ag[k + A_ACT] === Activity.Dead;
      const crisis = !dead && (ag[k + A_FLAGS] & FLAG_BREAK) !== 0;
      if (crisis) {
        // Crisis: rombo rojo más grande (forma propia, no solo color).
        const r = d * 0.85;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r - 1.5); ctx.lineTo(cx + r + 1.5, cy); ctx.lineTo(cx, cy + r + 1.5); ctx.lineTo(cx - r - 1.5, cy); ctx.closePath();
        ctx.fillStyle = "#15100c";
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath();
        ctx.fillStyle = UI.danger;
        ctx.fill();
        continue;
      }
      // Niño: punto más chico (forma, no color), como su sprite (F3-VIDA-02).
      const dd = ag[k + A_FLAGS] & FLAG_CHILD ? Math.max(2, Math.round(d * 0.6)) : d;
      ctx.fillStyle = "#15100c";
      ctx.fillRect(cx - dd / 2 - 1, cy - dd / 2 - 1, dd + 2, dd + 2);
      ctx.fillStyle = dead ? "#7a7470" : this.hat(ag[k + A_PERSON]);
      ctx.fillRect(cx - dd / 2, cy - dd / 2, dd, dd);
      if (dead) {
        // Muerto: cruz oscura sobre el punto gris.
        ctx.fillStyle = "#15100c";
        ctx.fillRect(cx - d / 2, cy - 0.5, d, 1);
        ctx.fillRect(cx - 0.5, cy - d / 2, 1, d);
      } else if (ag[k + A_HUNGER] >= 180 && d >= 4) {
        // Hambre grave: punto hueco (plato vacío).
        ctx.fillStyle = "#15100c";
        ctx.fillRect(cx - d / 4, cy - d / 4, d / 2, d / 2);
      }
    }
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#15100c";
    ctx.fillStyle = UI.text;
    for (const [key, n] of count) {
      if (n < 2) continue;
      const x = key % s.w, y = (key / s.w) | 0;
      const cx = ox + (x + 0.5) * ts + d / 2 + 4, cy = oy + (y + 0.5) * ts - d / 2 - 4;
      ctx.strokeText(String(n), cx, cy);
      ctx.fillText(String(n), cx, cy);
    }
    ctx.textAlign = "start";
    ctx.textBaseline = "alphabetic";
  }

  private drawDwarves(tx0: number, ty0: number, tx1: number, ty1: number, ov: Overlay): void {
    const { ctx, ts, ox, oy, dpr } = this;
    const s = this.snap!;
    const ag = s.agents;
    const frame = dwarfFrame(ov.time);
    const vis = (k: number) => {
      const x = ag[k + A_X], y = ag[k + A_Y];
      return x >= tx0 - 1 && x <= tx1 && y >= ty0 - 1 && y <= ty1;
    };
    // Sombras de contacto en un solo trazo.
    ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.beginPath();
    for (let k = 0; k < ag.length; k += AGENT_STRIDE) {
      if (!vis(k) || ag[k + A_ACT] === Activity.Dead || ag[k + A_ACT] === Activity.Sleeping) continue;
      const cx = ox + (ag[k + A_X] + 0.5) * ts, cy = oy + (ag[k + A_Y] + 1) * ts - ts * 0.125;
      const rx = ag[k + A_FLAGS] & FLAG_CHILD ? ts * 0.24 : ts * 0.36;
      ctx.moveTo(cx + rx, cy);
      ctx.ellipse(cx, cy, rx, ts * 0.12, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    // Escala entera del arte (n píxeles del dispositivo por píxel de sprite) para los íconos.
    const n = Math.max(1, Math.round((ts * dpr) / T));
    const k1 = n / dpr;
    const iconPx = ICON_SIZE * k1;
    const icons = this.icons;
    for (let k = 0; k < ag.length; k += AGENT_STRIDE) {
      if (!vis(k)) continue;
      const id = ag[k + A_ID], act = ag[k + A_ACT], flags = ag[k + A_FLAGS];
      const px = ox + ag[k + A_X] * ts, py = oy + ag[k + A_Y] * ts;
      const dead = act === Activity.Dead;
      const child = (flags & FLAG_CHILD) !== 0;
      const drafted = (flags & FLAG_DRAFTED) !== 0 && !dead && !child;
      if (id === ov.selected) {
        const pulse = 1 + 0.08 * Math.sin(ov.time / 200);
        ctx.strokeStyle = UI.select;
        ctx.lineWidth = Math.max(2, ts / 10);
        ctx.beginPath();
        ctx.ellipse(px + ts / 2, py + ts - ts * 0.125, ts * 0.55 * pulse, ts * 0.24 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const sheet = this.dwarves.get(ag[k + A_PERSON], child ? 0 : flags & FLAG_ELDER ? 2 : 1);
      // Fase 6e: lo que lleva en la mano (src/client/hand.ts); reclutado manda el escudo.
      const hand = ag[k + A_GEAR];
      const r = hand && !drafted ? sheet.handRect(hand & 0x7fff, act, frame) : sheet.rect(act, frame, drafted, (flags & FLAG_BED) !== 0);
      if (this.facing.get(id)?.left && !dead && act !== Activity.Sleeping) {
        ctx.setTransform(-dpr, 0, 0, dpr, (px + ts) * dpr, py * dpr);
        ctx.drawImage(sheet.canvas, r.x, r.y, r.w, r.h, 0, 0, ts, ts);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else ctx.drawImage(sheet.canvas, r.x, r.y, r.w, r.h, px, py, ts, ts);
      if (dead) continue;
      if (flags & FLAG_VENDA) {
        // Fase 6e, tajada 3: venda de musgo en la frente del herido grave (Hierba de la herida): una franja clara con
        // un punto verde, en píxeles del arte. Solo los vendados (pocos): no cambia el costo del cuadro.
        const u = ts / 12;
        const left = this.facing.get(id)?.left && act !== Activity.Sleeping;
        const bx = act === Activity.Sleeping ? 8 : 3, by = act === Activity.Sleeping ? 5 : child ? 6 : 3, bw = act === Activity.Sleeping ? 4 : 6;
        const x0 = left ? px + (12 - bx - bw) * u : px + bx * u;
        ctx.fillStyle = "#efe6cf";
        ctx.fillRect(x0, py + by * u, bw * u, u);
        ctx.fillStyle = "#5f8a3a";
        ctx.fillRect(left ? x0 + u : x0 + (bw - 2) * u, py + by * u, u, u);
      }
      if (flags & FLAG_ABRIGO && act !== Activity.Sleeping) {
        // Fase 6g, tramo 2: abrigo de piel: capa parda sobre los hombros con el borde claro (en píxeles del arte).
        const u = ts / 12;
        ctx.fillStyle = "#7a5232";
        ctx.fillRect(px + 3 * u, py + (child ? 7 : 5) * u, 6 * u, 2 * u);
        ctx.fillStyle = "#c9a878";
        ctx.fillRect(px + 3 * u, py + (child ? 7 : 5) * u, 6 * u, Math.max(1, u * 0.5));
      }
      // Fase 6g, tramo 3: el odre al cinto y la chispa de la mano encendida (client/hecho-aparte.ts, cargado aparte).
      // Ficha G32: el delantal (0x20) y la postura de los pies para las abarcas (0 quieto, 1 y 2 los cuadros del paso).
      if (ENCIMA.f && (flags & (FLAG_ODRE | FLAG_ABRIGO | FLAG_APRENDIZ | FLAG_JUGUETE | FLAG_HILA | FLAG_AZUELA | 0x20) || hand & 0x8000) && act !== Activity.Sleeping)
        ENCIMA.f(ctx, px, py, ts, flags, hand & 0x8000 ? 1 : 0, ov.time, child, s.estilo ?? -1, act === Activity.Walking ? 1 + (frame & 1) : 0);
      // Un solo ícono, por prioridad: crisis > reclutado > hambre > ánimo bajo > durmiendo.
      const mood = ag[k + A_MOOD];
      let icon: IconName | null = null;
      if (flags & FLAG_BREAK) icon = Math.sin(ov.time / 150) > -0.3 ? "alert" : null;
      else if (drafted) icon = "drafted";
      else if (ag[k + A_HUNGER] >= 180) icon = "hungry";
      else if (mood !== MOOD_UNKNOWN && mood < -30) icon = "moodBad";
      else if (mood !== MOOD_UNKNOWN && mood < 0) icon = "moodLow";
      else if (act === Activity.Sleeping) icon = "sleep";
      if (icon) {
        const ir = icons.rect(icon);
        ctx.drawImage(icons.canvas, ir.x, ir.y, ir.w, ir.h, px + (ts - iconPx) / 2, py - iconPx + k1 + (child ? 4 * k1 : 0), iconPx, iconPx);
      }
    }
  }
}

/** Z2: las zonas del jugador en el 2D de respaldo; las pone client/zonas-ui.ts al cargar (con `import()`, por el tope). */
export const ZONAS2D: { f?: (ctx: CanvasRenderingContext2D, ts: number, ox: number, oy: number, tx0: number, ty0: number, tx1: number, ty1: number, far: boolean, time: number) => void } = {};

/** Las cadenas (D1): el fuego que se propaga y la ceniza en el 2D (de a cinco: x, y, z, tipo, fuerza). */
function dibujarIncendio(ctx: CanvasRenderingContext2D, v: Int16Array, z: number, ts: number, ox: number, oy: number, tx0: number, ty0: number, tx1: number, ty1: number, time: number): void {
  for (let k = 0; k + 4 < v.length; k += 5) {
    const x = v[k], y = v[k + 1];
    if (v[k + 2] !== z || x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
    const px = ox + x * ts, py = oy + y * ts;
    if (v[k + 3] === 2) {
      ctx.fillStyle = "rgba(70, 66, 62, 0.7)";
      ctx.fillRect(px + ts * 0.15, py + ts * 0.15, ts * 0.7, ts * 0.7);
      continue;
    }
    const late = 0.8 + 0.2 * Math.sin(time / 90 + x * 1.7 + y);
    const r = ts * 0.42 * late;
    const cx = px + ts / 2, cy = py + ts / 2;
    ctx.fillStyle = "rgba(255, 110, 24, 0.9)";
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.8, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.8, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255, 230, 150, 0.95)";
    ctx.fillRect(cx - r * 0.18, cy - r * 0.18, r * 0.36, r * 0.36);
  }
}
