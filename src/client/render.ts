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
import { Tile, Mark } from "../core/map";
import { Activity } from "../core/agents";
import { dateOf } from "../core/calendar";
import { TICKS_PER_DAY } from "../core/calendar";
import {
  type Snapshot, AGENT_STRIDE, A_X, A_Y, A_ACT, A_HUNGER, A_ID, A_PERSON, A_MOOD, A_FLAGS, MOOD_UNKNOWN, FLAG_DRAFTED, FLAG_BREAK,
} from "../core/protocol";
import { type Camera } from "./camera";
import {
  type TileAtlas, type IconName, type Season, Kind, VARIANTS, ICON_SIZE, UI,
  buildAtlas, buildIconAtlas, DwarfCache, terrainPalette, kindOf, tileMask, variantOf, flatColor, ambient, dwarfLook, toHex,
} from "../art";

/** Píxeles por casilla en el lienzo horneado (tamaño del arte). */
export const T = 12;
/** Por debajo de este tamaño de casilla (px CSS) se dibujan colores planos y puntos. */
export const FAR_TILE = 10;

export interface Selection {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
}

/** Lo que la interfaz superpone al mapa: colono seleccionado y modo de orden directa. */
export interface Overlay {
  selected: number | null;
  /** Resaltar las casillas marcadas (se está eligiendo el objetivo de una orden directa). */
  orderMode: boolean;
  /** Tiempo (ms) para animar sprites, agua, el anillo de selección y las crisis. */
  time: number;
  /** Sacudida de la cámara en px CSS (src/feel). */
  shakeX?: number;
  shakeY?: number;
}

/** Color del ánimo: verde contento, amarillo neutro, naranja tenso, rojo mal (siempre junto a una cara o un número). */
export function moodColor(mood: number): string {
  return mood >= 30 ? UI.moodGood : mood >= 0 ? UI.moodOk : mood >= -30 ? UI.moodLow : UI.moodBad;
}

/** Cuadro de animación de los enanos (cada 280 ms) y del agua (cada 350 ms). */
export const dwarfFrame = (time: number) => Math.floor(time / 280) & 1;
export const waterFrame = (time: number) => Math.floor(time / 350) % VARIANTS;

/**
 * Hora del día para la luz de la superficie (0 = medianoche, 0,5 = mediodía). El día del juego empieza al
 * amanecer (tick 0 de cada día: ahí suena "Amanece") y anochece a mitad del día (suena "Anochece"), así que
 * la primera mitad del día recorre de amanecer (0,27) a atardecer (0,78) y la segunda, la noche.
 */
export function dayFracOf(tick: number): number {
  const p = (tick % TICKS_PER_DAY) / TICKS_PER_DAY;
  const DAWN = 0.27, DUSK = 0.78;
  return p < 0.5 ? DAWN + (p / 0.5) * (DUSK - DAWN) : (DUSK + ((p - 0.5) / 0.5) * (1 + DAWN - DUSK)) % 1;
}

const packRGB = (c: readonly number[]) => ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0; // RGBA little-endian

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
  private prevTiles: Uint8Array | null = null;
  private dirty: Uint8Array | null = null;
  readonly icons = buildIconAtlas();
  readonly dwarves = new DwarfCache();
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

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.off = document.createElement("canvas");
    this.offCtx = this.off.getContext("2d")!;
    this.flat = document.createElement("canvas");
    this.flatCtx = this.flat.getContext("2d")!;
  }

  resize(): void {
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
  }

  /** Casilla (fraccionaria) → px CSS, con el mismo origen y sacudida que el último cuadro dibujado. */
  toScreen = (tx: number, ty: number): { x: number; y: number } => ({ x: this.ox + tx * this.ts, y: this.oy + ty * this.ts });

  /** Atlas del nivel y la estación (se rehace al cambiar de nivel o de estación: pocos ms). */
  private ensureAtlas(s: Snapshot): boolean {
    const season = dateOf(s.tick).season as Season;
    const key = `${s.z}|${s.d}|${season}`;
    if (key === this.atlasKey && this.atlas) return false;
    this.atlasKey = key;
    const atlas = buildAtlas(T, terrainPalette({ z: s.z, maxZ: Math.max(1, s.d - 1), season }));
    const c = atlas.canvas as HTMLCanvasElement;
    const data = (c.getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, c.width, c.height);
    this.atlas = atlas;
    this.atlasPix = new Uint32Array(data.data.buffer);
    this.atlasW = c.width;
    this.flatOf = [];
    for (let k = 0; k < 10; k++) this.flatOf[k] = packRGB(flatColor(atlas.palette, k as Kind));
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
    const full = resized || newAtlas || !this.prevTiles || this.prevTiles.length !== s.tiles.length;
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
  }

  private bakeTile(s: Snapshot, tileAt: (x: number, y: number) => number, x: number, y: number): void {
    const t = s.tiles[y * s.w + x];
    const kind = kindOf(t, s.z);
    const mask = tileMask(tileAt, x, y, s.z);
    const v = kind === Kind.Water ? 0 : variantOf(x, y, s.z); // el agua se anima encima
    const r = this.atlas!.rect(kind, mask, v);
    const src = this.atlasPix!, aw = this.atlasW;
    const dst = this.pix!, stride = s.w * T;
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

  private hat(person: number): string {
    let c = this.hatOf.get(person);
    if (!c) this.hatOf.set(person, (c = toHex(dwarfLook(person).hat)));
    return c;
  }

  draw(cam: Camera, sel: Selection | null, ov: Overlay = { selected: null, orderMode: false, time: 0 }): void {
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
    for (let y = ty0; y < ty1; y++)
      for (let x = tx0; x < tx1; x++) {
        const i = y * s.w + x;
        const mk = s.marks[i];
        const t = tiles[i];
        if (!mk && t !== Tile.Stair && t !== Tile.Water) continue;
        const px = ox + x * ts, py = oy + y * ts;
        if (t === Tile.Water) {
          water = true;
          if (!far && wf !== 0) {
            const r = atlas.rect(Kind.Water, tileMask(tileAt, x, y, s.z), wf);
            ctx.drawImage(atlas.canvas, r.x, r.y, r.w, r.h, px, py, ts, ts);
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
        }
      }
    this.waterVisible = water;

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

  private drawSelection(sel: Selection): void {
    const ctx = this.ctx, ts = this.ts;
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
      ctx.fillStyle = "#15100c";
      ctx.fillRect(cx - d / 2 - 1, cy - d / 2 - 1, d + 2, d + 2);
      ctx.fillStyle = dead ? "#7a7470" : this.hat(ag[k + A_PERSON]);
      ctx.fillRect(cx - d / 2, cy - d / 2, d, d);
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
      ctx.moveTo(cx + ts * 0.36, cy);
      ctx.ellipse(cx, cy, ts * 0.36, ts * 0.12, 0, 0, Math.PI * 2);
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
      const drafted = (flags & FLAG_DRAFTED) !== 0 && !dead;
      if (id === ov.selected) {
        const pulse = 1 + 0.08 * Math.sin(ov.time / 200);
        ctx.strokeStyle = UI.select;
        ctx.lineWidth = Math.max(2, ts / 10);
        ctx.beginPath();
        ctx.ellipse(px + ts / 2, py + ts - ts * 0.125, ts * 0.55 * pulse, ts * 0.24 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const sheet = this.dwarves.get(ag[k + A_PERSON]);
      const r = sheet.rect(act, frame, drafted);
      if (this.facing.get(id)?.left && !dead && act !== Activity.Sleeping) {
        ctx.setTransform(-dpr, 0, 0, dpr, (px + ts) * dpr, py * dpr);
        ctx.drawImage(sheet.canvas, r.x, r.y, r.w, r.h, 0, 0, ts, ts);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else ctx.drawImage(sheet.canvas, r.x, r.y, r.w, r.h, px, py, ts, ts);
      if (dead) continue;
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
        ctx.drawImage(icons.canvas, ir.x, ir.y, ir.w, ir.h, px + (ts - iconPx) / 2, py - iconPx + k1, iconPx, iconPx);
      }
    }
  }
}
