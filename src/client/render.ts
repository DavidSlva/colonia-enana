/**
 * Dibujo en Canvas 2D del nivel visible.
 * El terreno se "hornea" en un lienzo fuera de pantalla (T píxeles por casilla, con textura simple)
 * y se actualiza solo donde cambió; cada cuadro copia la parte visible escalada sin suavizado.
 * Encima se dibujan marcas, la vista previa de la selección y los colonos (solo lo visible).
 */
import { Tile, Mark } from "../core/map";
import { Activity } from "../core/agents";
import { type Snapshot, AGENT_STRIDE, A_X, A_Y, A_ACT, A_HUNGER, A_ID, A_MOOD, A_FLAGS, MOOD_UNKNOWN, FLAG_DRAFTED, FLAG_BREAK } from "../core/protocol";
import { type Camera, tileToScreen } from "./camera";

const T = 6; // píxeles por casilla en el lienzo horneado

type RGB = [number, number, number];
/** Color base y color de detalle por tipo de casilla. */
const PALETTE: Record<number, { base: RGB; detail: RGB }> = {
  [Tile.Open]: { base: [58, 49, 40], detail: [70, 60, 49] },
  [Tile.Rock]: { base: [107, 97, 89], detail: [84, 76, 70] },
  [Tile.Soil]: { base: [122, 86, 52], detail: [101, 70, 41] },
  [Tile.Ore]: { base: [96, 88, 80], detail: [232, 188, 58] },
  [Tile.Fungus]: { base: [86, 58, 104], detail: [190, 132, 214] },
  [Tile.Water]: { base: [38, 86, 132], detail: [82, 140, 190] },
  [Tile.Farm]: { base: [56, 78, 40], detail: [126, 164, 74] },
  [Tile.Stair]: { base: [66, 56, 46], detail: [200, 180, 138] },
};
const SURFACE: { base: RGB; detail: RGB } = { base: [66, 84, 46], detail: [80, 100, 56] };
const UNKNOWN: { base: RGB; detail: RGB } = { base: [255, 0, 255], detail: [0, 0, 0] };

const pack = (r: number, g: number, b: number) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; // RGBA little-endian

function hash(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** ¿Lleva detalle el píxel (px, py) de esta casilla? Patrón propio de cada tipo. */
function detailAt(t: number, px: number, py: number, h: number): boolean {
  const bit = (k: number) => ((h >>> k) & 1) === 1;
  switch (t) {
    case Tile.Rock:
      return (px + py * T) % 7 === h % 7 || (px === (h & 3) + 1 && py === ((h >>> 2) & 3) + 1);
    case Tile.Soil:
      return (px * 3 + py * 5 + h) % 9 === 0;
    case Tile.Ore:
      return (px === 1 + (h & 1) && py === 1 + ((h >>> 1) & 1)) || (px === 3 + ((h >>> 2) & 1) && py === 3 + ((h >>> 3) & 1)) || (bit(4) && px === 4 && py === 1);
    case Tile.Fungus:
      return (px === 1 + (h & 1) && py >= 2 && py <= 3) || (px === 3 + ((h >>> 1) & 1) && py >= 1 && py <= 2) || ((px === 1 || px === 4) && py === 1 && bit(5));
    case Tile.Water:
      return (py === 1 || py === 3) && (px + py + (h & 3)) % 4 !== 0 && px < T - 1;
    case Tile.Farm:
      return (px === 1 || px === 3) && py >= 1 && py <= 4;
    case Tile.Stair:
      return py % 2 === 1 && px >= 1 && px <= 4;
    default:
      return (px * 7 + py * 3 + h) % 17 === 0;
  }
}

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
  /** Tiempo (ms) para animar el anillo de selección y las crisis. */
  time: number;
}

/** Color del punto de ánimo: verde contento, amarillo neutro, naranja tenso, rojo mal. */
export function moodColor(mood: number): string {
  return mood >= 30 ? "#7fd36b" : mood >= 0 ? "#d9d36b" : mood >= -30 ? "#f0a040" : "#e0533d";
}

export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  private off: HTMLCanvasElement;
  private offCtx: CanvasRenderingContext2D;
  private img: ImageData | null = null;
  private pix: Uint32Array | null = null;
  private prevTiles: Uint8Array | null = null;
  private prevBelow: Uint8Array | null = null;
  private prevZ = -1;
  snap: Snapshot | null = null;
  dpr = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.off = document.createElement("canvas");
    this.offCtx = this.off.getContext("2d")!;
  }

  resize(): void {
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
  }

  setSnapshot(s: Snapshot): void {
    const full =
      !this.img || this.off.width !== s.w * T || this.off.height !== s.h * T || this.prevZ !== s.z ||
      this.prevTiles!.length !== s.tiles.length || this.prevBelow!.length !== s.below.length;
    if (!this.img || this.off.width !== s.w * T || this.off.height !== s.h * T) {
      this.off.width = s.w * T;
      this.off.height = s.h * T;
      this.img = this.offCtx.createImageData(s.w * T, s.h * T);
      this.pix = new Uint32Array(this.img.data.buffer);
    }
    let x0 = s.w, y0 = s.h, x1 = -1, y1 = -1;
    const pt = this.prevTiles, pb = this.prevBelow;
    const hasBelow = s.below.length > 0;
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const i = y * s.w + x;
        if (!full && pt![i] === s.tiles[i] && (!hasBelow || pb![i] === s.below[i])) continue;
        this.bakeTile(s, x, y);
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    if (x1 >= 0) this.offCtx.putImageData(this.img!, 0, 0, x0 * T, y0 * T, (x1 - x0 + 1) * T, (y1 - y0 + 1) * T);
    this.prevTiles = s.tiles;
    this.prevBelow = s.below;
    this.prevZ = s.z;
    this.snap = s;
  }

  private bakeTile(s: Snapshot, x: number, y: number): void {
    const i = y * s.w + x;
    const t = s.tiles[i];
    const pal = t === Tile.Open && s.z === 0 ? SURFACE : PALETTE[t] ?? UNKNOWN;
    let [br, bg, bb] = pal.base;
    // Pista del nivel de abajo: el suelo abierto se tiñe un poco con lo que hay debajo.
    if (t === Tile.Open && s.below.length) {
      const under = PALETTE[s.below[i]] ?? UNKNOWN;
      br = br * 0.8 + under.base[0] * 0.2;
      bg = bg * 0.8 + under.base[1] * 0.2;
      bb = bb * 0.8 + under.base[2] * 0.2;
    }
    const [dr, dg, db] = pal.detail;
    const h = hash(x, y, s.z);
    const shade = ((h >>> 20) & 7) - 3; // leve variación por casilla
    const base = pack(clamp(br + shade), clamp(bg + shade), clamp(bb + shade));
    const det = pack(dr, dg, db);
    const edge = pack(clamp(br * 0.8 + shade), clamp(bg * 0.8 + shade), clamp(bb * 0.8 + shade));
    const stride = s.w * T;
    const pix = this.pix!;
    for (let py = 0; py < T; py++) {
      let o = (y * T + py) * stride + x * T;
      for (let px = 0; px < T; px++, o++)
        pix[o] = px === T - 1 || py === T - 1 ? edge : detailAt(t, px, py, h) ? det : base;
    }
  }

  draw(cam: Camera, sel: Selection | null, ov: Overlay = { selected: null, orderMode: false, time: 0 }): void {
    const { ctx, canvas, snap: s } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#0e0c0a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!s) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const ts = cam.tile;

    // Rango visible de casillas (recorte a la vista).
    const tx0 = Math.max(0, Math.floor(cam.cx - cam.vw / 2 / ts));
    const ty0 = Math.max(0, Math.floor(cam.cy - cam.vh / 2 / ts));
    const tx1 = Math.min(s.w, Math.ceil(cam.cx + cam.vw / 2 / ts));
    const ty1 = Math.min(s.h, Math.ceil(cam.cy + cam.vh / 2 / ts));
    if (tx1 <= tx0 || ty1 <= ty0) return;
    const o = tileToScreen(cam, tx0, ty0);
    ctx.drawImage(this.off, tx0 * T, ty0 * T, (tx1 - tx0) * T, (ty1 - ty0) * T, o.x, o.y, (tx1 - tx0) * ts, (ty1 - ty0) * ts);

    // Borde del mapa.
    const m0 = tileToScreen(cam, 0, 0);
    ctx.strokeStyle = "#5a4a36";
    ctx.lineWidth = 2;
    ctx.strokeRect(m0.x - 1, m0.y - 1, s.w * ts + 2, s.h * ts + 2);

    // Escaleras conectadas (flechas) y marcas.
    const big = ts >= 12;
    ctx.lineWidth = Math.max(1, ts / 14);
    for (let y = ty0; y < ty1; y++)
      for (let x = tx0; x < tx1; x++) {
        const i = y * s.w + x;
        const mk = s.marks[i];
        const t = s.tiles[i];
        if (!mk && t !== Tile.Stair) continue;
        const px = o.x + (x - tx0) * ts;
        const py = o.y + (y - ty0) * ts;
        if (t === Tile.Stair && big) {
          const up = s.above.length > 0 && s.above[i] === Tile.Stair;
          const down = s.below.length > 0 && s.below[i] === Tile.Stair;
          ctx.fillStyle = "#f2e3c6";
          if (up) tri(ctx, px + ts * 0.3, py + ts * 0.42, ts * 0.18, -1);
          if (down) tri(ctx, px + ts * 0.7, py + ts * 0.58, ts * 0.18, 1);
        }
        if (mk === Mark.Dig || mk === Mark.Stair) {
          if (!big) {
            ctx.fillStyle = mk === Mark.Dig ? "rgba(255,211,107,.55)" : "rgba(107,211,255,.55)";
            ctx.fillRect(px, py, ts, ts);
            continue;
          }
          ctx.strokeStyle = mk === Mark.Dig ? "#ffd36b" : "#6bd3ff";
          const k = ts * 0.14;
          ctx.strokeRect(px + k, py + k, ts - 2 * k, ts - 2 * k);
          ctx.beginPath();
          if (mk === Mark.Dig) {
            ctx.moveTo(px + k, py + ts - k);
            ctx.lineTo(px + ts - k, py + k);
          } else {
            ctx.moveTo(px + k * 2, py + ts * 0.4);
            ctx.lineTo(px + ts - k * 2, py + ts * 0.4);
            ctx.moveTo(px + k * 2, py + ts * 0.6);
            ctx.lineTo(px + ts - k * 2, py + ts * 0.6);
          }
          ctx.stroke();
        }
      }

    // Orden directa: las casillas marcadas laten para indicar dónde tocar.
    if (ov.orderMode) {
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(ov.time / 180);
      ctx.fillStyle = "#ffffff";
      for (let y = ty0; y < ty1; y++)
        for (let x = tx0; x < tx1; x++) {
          if (!s.marks[y * s.w + x]) continue;
          ctx.fillRect(o.x + (x - tx0) * ts, o.y + (y - ty0) * ts, ts, ts);
        }
      ctx.globalAlpha = 1;
    }

    // Vista previa del rectángulo que se está pintando.
    if (sel) {
      const a = tileToScreen(cam, Math.min(sel.x0, sel.x1), Math.min(sel.y0, sel.y1));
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

    // Colonos con indicador de actividad, ánimo, reclutamiento y selección.
    const ag = s.agents;
    for (let k = 0; k < ag.length; k += AGENT_STRIDE) {
      const x = ag[k + A_X], y = ag[k + A_Y], act = ag[k + A_ACT], hunger = ag[k + A_HUNGER];
      const flags = ag[k + A_FLAGS], mood = ag[k + A_MOOD];
      if (x < tx0 - 1 || x > tx1 || y < ty0 - 1 || y > ty1) continue;
      const c = tileToScreen(cam, x + 0.5, y + 0.5);
      const r = Math.max(2.5, ts * 0.36);
      const drafted = (flags & FLAG_DRAFTED) !== 0 && act !== Activity.Dead;
      if (ag[k + A_ID] === ov.selected) {
        const pulse = 1 + 0.08 * Math.sin(ov.time / 200);
        ctx.beginPath();
        ctx.arc(c.x, c.y, Math.max(r + 5, ts * 0.62) * pulse, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(2, ts / 10);
        ctx.strokeStyle = "#fff4c2";
        ctx.stroke();
      }
      ctx.beginPath();
      if (drafted) {
        // Reclutado: escudo (pentágono) rojo en vez de círculo.
        ctx.moveTo(c.x - r, c.y - r * 0.85);
        ctx.lineTo(c.x + r, c.y - r * 0.85);
        ctx.lineTo(c.x + r, c.y + r * 0.1);
        ctx.lineTo(c.x, c.y + r * 1.05);
        ctx.lineTo(c.x - r, c.y + r * 0.1);
        ctx.closePath();
        ctx.fillStyle = "#d8574a";
      } else {
        ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
        ctx.fillStyle = ACT_COLOR[act] ?? "#f2e3c6";
      }
      ctx.fill();
      ctx.lineWidth = Math.max(1, ts / 12);
      ctx.strokeStyle = drafted ? "#fff4c2" : hunger >= 180 && act !== Activity.Dead ? "#e0533d" : "#1b1712";
      ctx.stroke();
      // Punto de ánimo encima de la cabeza (parpadea en crisis).
      if (mood !== MOOD_UNKNOWN && act !== Activity.Dead && ts >= 8) {
        const crisis = (flags & FLAG_BREAK) !== 0;
        if (!crisis || Math.sin(ov.time / 150) > -0.3) {
          const dr = Math.max(2.5, ts * (crisis ? 0.16 : 0.12));
          ctx.beginPath();
          ctx.arc(c.x, c.y - r - dr - 1.5, dr, 0, Math.PI * 2);
          ctx.fillStyle = crisis ? "#ff3b2f" : moodColor(mood);
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = "#1b1712";
          ctx.stroke();
        }
      }
      if (ts < 12) continue;
      const bx = c.x + r * 0.8, by = c.y - r * 0.8, br = r * 0.45;
      ctx.lineWidth = Math.max(1, ts / 18);
      switch (act) {
        case Activity.Working:
          ctx.fillStyle = "#1b1712";
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#ffd36b";
          ctx.beginPath(); // pico
          ctx.moveTo(bx - br * 0.6, by + br * 0.6);
          ctx.lineTo(bx + br * 0.5, by - br * 0.5);
          ctx.moveTo(bx - br * 0.1, by - br * 0.7);
          ctx.quadraticCurveTo(bx + br * 0.6, by - br * 0.6, bx + br * 0.7, by + br * 0.1);
          ctx.stroke();
          break;
        case Activity.Sleeping:
          ctx.fillStyle = "#cfe0ff";
          ctx.font = `bold ${Math.round(br * 2.2)}px system-ui, sans-serif`;
          ctx.fillText("z", bx - br * 0.5, by + br * 0.6);
          break;
        case Activity.Eating:
          ctx.fillStyle = "#8fd16b";
          ctx.beginPath();
          ctx.arc(bx, by, br * 0.7, 0, Math.PI * 2);
          ctx.fill();
          break;
        case Activity.Walking:
          ctx.fillStyle = "rgba(242,227,198,.7)";
          ctx.fillRect(c.x - r * 1.5, c.y + r * 0.2, r * 0.35, r * 0.35);
          ctx.fillRect(c.x - r * 2.1, c.y + r * 0.2, r * 0.25, r * 0.25);
          break;
        case Activity.Dead:
          ctx.strokeStyle = "#1b1712";
          ctx.beginPath();
          ctx.moveTo(c.x - r * 0.5, c.y - r * 0.5);
          ctx.lineTo(c.x + r * 0.5, c.y + r * 0.5);
          ctx.moveTo(c.x + r * 0.5, c.y - r * 0.5);
          ctx.lineTo(c.x - r * 0.5, c.y + r * 0.5);
          ctx.stroke();
          break;
      }
    }
  }
}

const ACT_COLOR: Record<number, string> = {
  [Activity.Idle]: "#f2e3c6",
  [Activity.Walking]: "#f2e3c6",
  [Activity.Working]: "#ffd36b",
  [Activity.Eating]: "#b6e39a",
  [Activity.Sleeping]: "#9db8e8",
  [Activity.Dead]: "#6a625a",
};

function clamp(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function tri(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, dir: 1 | -1): void {
  ctx.beginPath();
  ctx.moveTo(x, y + dir * r);
  ctx.lineTo(x - r, y - dir * r * 0.6);
  ctx.lineTo(x + r, y - dir * r * 0.6);
  ctx.closePath();
  ctx.fill();
}
