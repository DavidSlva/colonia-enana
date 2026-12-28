/**
 * Mapa del mundo (fase 4): la pantalla de elegir lugar antes de fundar (MUNDO-01) y el mapa durante la partida
 * (MUNDO-02). Dibuja la vista compacta que manda el worker (WorldView) en un lienzo con las teselas de src/art/world.ts,
 * y arma el HTML de la tarjeta del lugar, la lista de clanes y la ficha de un clan.
 * Decisión del 2026-12-18 en docs/decisiones.md ("Pantalla de elegir lugar y mapa del mundo").
 */
import type { WorldView, ClanView, SiteEval, SiteSuggestion } from "../core/world";
import type { ClanMembers, PlacePressure, ToSim } from "../core/protocol";
import { buildWorldTiles, worldIconSprite, spriteCanvas, canvasEpoch, watchCanvas, WORLD_ICON_SIZE, hex, type WorldTiles, type WorldIconName, type AnyCanvas } from "../art";
import { esc } from "./colony-ui";
import { FIGURAS } from "../content/figuras";
import { TICKS_PER_DAY } from "../core/calendar";
import { DIFICULTADES } from "../content/dificultad";
import { HUESTE_MUNDO, MARCHA, OBJETIVOS_MARCHA } from "../content/campana";

/** Agua por celda (Water en src/core/world/gen.ts). */
const MAR = 1, LAGO = 2, RIO = 3;

/** Color del techo de un clan según su relación con la colonia (refuerza la palabra; la forma dice paz o guerra). */
export function relationColor(rel: number): string {
  if (rel >= 50) return "#5fd0a0";
  if (rel >= 15) return "#a8d67a";
  if (rel > -15) return "#c4b296";
  if (rel > -50) return "#ffb347";
  return "#ff6f4f";
}
/** Forma de la relación, para leerla sin color: ♥ amigos, + cordial, · indiferente, − recelosa, ✕ hostil. */
export function relationMark(rel: number): string {
  if (rel >= 50) return "♥";
  if (rel >= 15) return "+";
  if (rel > -15) return "≈";
  if (rel > -50) return "−";
  return "✕";
}

export interface WorldDrawState {
  mode: "choose" | "game";
  selected: { x: number; y: number } | null;
  /** Sugerencias numeradas (1..3) y cuál está elegida. */
  suggestions: SiteSuggestion[];
  /** Clan resaltado (ficha abierta o migrante). */
  focusClan: number | null;
  /** Fase 8a: celda resaltada (la ruina con su ficha abierta). */
  focusCell?: { x: number; y: number } | null;
}

interface Placed {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Lienzo del mapa del mundo: celdas de tamaño entero en píxeles del teléfono, teselas por forma, ríos y nombres. */
export class WorldMap {
  view: WorldView | null = null;
  /** Píxeles de dispositivo por celda. */
  cell = 8;
  dpr = 1;
  private tiles: WorldTiles | null = null;
  private base: AnyCanvas | null = null;
  private baseKey = "";
  private icons = new Map<string, AnyCanvas>();
  /** `canvasEpoch()` de lo horneado: si los lienzos se pierden (Chrome en Android), se hornea de nuevo. */
  private epoch = canvasEpoch();
  readonly ctx: CanvasRenderingContext2D;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  setView(v: WorldView): void {
    this.view = v;
    this.baseKey = "";
  }

  /** Ajusta el lienzo al espacio disponible (px CSS). Devuelve el tamaño CSS del mapa. */
  fit(cssW: number, cssH: number): { w: number; h: number } {
    const v = this.view;
    if (!v) return { w: 0, h: 0 };
    this.dpr = window.devicePixelRatio || 1;
    this.cell = Math.max(3, Math.floor(Math.min((cssW * this.dpr) / v.w, (cssH * this.dpr) / v.h)));
    const W = v.w * this.cell, H = v.h * this.cell;
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    const w = W / this.dpr, h = H / this.dpr;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    return { w, h };
  }

  /** Celda bajo un punto de la pantalla (null fuera del mapa). */
  cellAt(clientX: number, clientY: number): { x: number; y: number } | null {
    const v = this.view;
    if (!v) return null;
    const r = this.canvas.getBoundingClientRect();
    const x = Math.floor(((clientX - r.left) * this.dpr) / this.cell);
    const y = Math.floor(((clientY - r.top) * this.dpr) / this.cell);
    return x >= 0 && y >= 0 && x < v.w && y < v.h ? { x, y } : null;
  }

  /** Distancia en celdas (redondeada) desde un punto de la pantalla hasta el centro de una celda. */
  distanceTo(clientX: number, clientY: number, cx: number, cy: number): number {
    const r = this.canvas.getBoundingClientRect();
    const px = ((clientX - r.left) * this.dpr) / this.cell - (cx + 0.5);
    const py = ((clientY - r.top) * this.dpr) / this.cell - (cy + 0.5);
    return Math.hypot(px, py);
  }

  /** Olvida lo horneado si los lienzos se perdieron (ver `canvasEpoch` en src/art/atlas.ts). */
  private checkLost(): void {
    if (this.epoch === canvasEpoch()) return;
    this.epoch = canvasEpoch();
    this.base = null;
    this.baseKey = "";
    this.tiles = null;
    this.icons.clear();
  }

  private icon(name: WorldIconName, roof: string): AnyCanvas {
    this.checkLost();
    const k = `${name}|${roof}`;
    let c = this.icons.get(k);
    if (!c) this.icons.set(k, (c = spriteCanvas(worldIconSprite(name, hex(roof)))));
    return c;
  }

  /** Terreno, agua y ríos: se hornean una vez por vista y tamaño. */
  private bake(): AnyCanvas {
    this.checkLost();
    const v = this.view!;
    const key = `${v.seed}|${this.cell}`;
    if (this.base && key === this.baseKey) return this.base;
    this.baseKey = key;
    if (!this.tiles || this.tiles.size !== this.cell) this.tiles = buildWorldTiles(this.cell);
    const t = this.tiles;
    const s = this.cell;
    const c = watchCanvas(document.createElement("canvas"));
    c.width = v.w * s;
    c.height = v.h * s;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < v.h; y++)
      for (let x = 0; x < v.w; x++) {
        const i = y * v.w + x;
        const wt = v.water[i];
        const kind = wt === MAR ? 7 : wt === LAGO ? 8 : v.biome[i];
        const e = v.elevation[i];
        const band = wt === MAR || wt === LAGO ? 1 : e < 40 ? 0 : e < 75 ? 1 : 2;
        const r = t.rect(kind, (x * 7 + y * 13) & 1, band);
        ctx.drawImage(t.canvas, r.x, r.y, r.w, r.h, x * s, y * s, s, s);
      }
    // Costa: una línea clara donde el mar toca la tierra (se lee el borde aunque los colores se parezcan).
    ctx.fillStyle = "#cfe6f5";
    const lw = Math.max(1, Math.round(s / 8));
    for (let y = 0; y < v.h; y++)
      for (let x = 0; x < v.w; x++) {
        const i = y * v.w + x;
        if (v.water[i] !== MAR && v.water[i] !== LAGO) continue;
        const land = (nx: number, ny: number) => nx >= 0 && ny >= 0 && nx < v.w && ny < v.h && v.water[ny * v.w + nx] !== MAR && v.water[ny * v.w + nx] !== LAGO;
        if (land(x, y - 1)) ctx.fillRect(x * s, y * s, s, lw);
        if (land(x, y + 1)) ctx.fillRect(x * s, (y + 1) * s - lw, s, lw);
        if (land(x - 1, y)) ctx.fillRect(x * s, y * s, lw, s);
        if (land(x + 1, y)) ctx.fillRect((x + 1) * s - lw, y * s, lw, s);
      }
    // Ríos: cada celda de río se une a su vecina mojada más baja (río, lago o mar), como el agua que baja:
    // queda un árbol de cauces sin lazos.
    const wet = (x: number, y: number) => x >= 0 && y >= 0 && x < v.w && y < v.h && v.water[y * v.w + x] !== 0;
    const low = (x: number, y: number) => {
      const i = y * v.w + x;
      return v.water[i] === MAR || v.water[i] === LAGO ? -1 : v.elevation[i];
    };
    const segs: [number, number, number, number][] = [];
    for (let y = 0; y < v.h; y++)
      for (let x = 0; x < v.w; x++) {
        if (v.water[y * v.w + x] !== RIO) continue;
        let best: [number, number] | null = null;
        let be = Infinity;
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          if (!wet(x + dx, y + dy)) continue;
          // Las diagonales pesan un poco más: el cauce prefiere ir recto.
          const e = low(x + dx, y + dy) * 2 + (dx && dy ? 1 : 0);
          if (e < be) {
            be = e;
            best = [x + dx, y + dy];
          }
        }
        if (best) segs.push([x, y, best[0], best[1]]);
      }
    const line = (w: number, col: string) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const [ax, ay, bx, by] of segs) {
        ctx.moveTo((ax + 0.5) * s, (ay + 0.5) * s);
        ctx.lineTo((bx + 0.5) * s, (by + 0.5) * s);
      }
      ctx.stroke();
    };
    const rw = Math.max(2, Math.round(s * 0.3));
    line(rw + 2 * Math.max(1, Math.round(s / 10)), "#15304a");
    line(rw, "#6ab4e8");
    this.base = c;
    return c;
  }

  draw(st: WorldDrawState): void {
    const v = this.view;
    if (!v) return;
    const ctx = this.ctx;
    const s = this.cell;
    const d = this.dpr;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.bake() as CanvasImageSource, 0, 0);
    const placed: Placed[] = [];
    const cx = (x: number) => (x + 0.5) * s;
    const cy = (y: number) => (y + 0.5) * s;
    // Íconos: escala entera, del tamaño de una celda y media (mínimo 1 px de arte = 1 px del teléfono).
    const k = Math.max(1, Math.round((Math.max(s * 1.4, 14 * d)) / WORLD_ICON_SIZE));
    const ik = WORLD_ICON_SIZE * k;
    const drawIcon = (name: WorldIconName, roof: string, x: number, y: number, kk = k) => {
      const sz = WORLD_ICON_SIZE * kk;
      const px = Math.round(cx(x) - sz / 2), py = Math.round(cy(y) - sz / 2);
      ctx.drawImage(this.icon(name, roof) as CanvasImageSource, px, py, sz, sz);
      placed.push({ x0: px, y0: py, x1: px + sz, y1: py + sz });
    };
    // Fase 7c, tramo 2: las rutas propias (senda punteada, camino lleno, peligrosa en rojo) y las caravanas en camino.
    if (st.mode === "game" && v.rutas) this.rutas(v.rutas, cx, cy);
    // Fase 8a: las ruinas que se saben (más chicas que un clan; las de los antepasados, con techo dorado).
    if (v.historia) for (const r of v.historia.ruinas) drawIcon("ruin", r.propio ? "#ffd36b" : "#9c8a70", r.x, r.y, Math.max(1, k - 1));
    // Clanes.
    for (const c of v.clans) {
      const name: WorldIconName = c.gone ? "ruin" : c.warlike ? "fort" : "clan";
      drawIcon(name, st.mode === "game" ? relationColor(c.relation) : "#c4b296", c.x, c.y);
      // Ciudades vecinas, parte 1: la era de su ciudad (número chico abajo a la derecha; rojo en crisis, dorado si nos lleva).
      if (st.mode === "game" && c.ciudad && !c.gone) {
        const q = placed[placed.length - 1];
        const r = Math.max(5, Math.round(5 * d));
        ctx.beginPath();
        ctx.arc(q.x1 - r * 0.4, q.y1 - r * 0.4, r, 0, Math.PI * 2);
        ctx.fillStyle = c.ciudad.estado === "crisis" ? "#a8322b" : c.ciudad.adelante > 0 ? "#b8892a" : "rgba(21,16,12,.8)";
        ctx.fill();
        ctx.fillStyle = "#f4ead8";
        ctx.font = `bold ${Math.round(r * 1.4)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(c.ciudad.era + 1), q.x1 - r * 0.4, q.y1 - r * 0.35);
      }
    }
    // La colonia y los visitantes acampados.
    if (v.colony) {
      ctx.beginPath();
      ctx.arc(cx(v.colony.x), cy(v.colony.y), WORLD_ICON_SIZE * (k + 1) * 0.75, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(21,16,12,.55)";
      ctx.fill();
      ctx.lineWidth = Math.max(2, Math.round(2 * d));
      ctx.strokeStyle = "#ffd36b";
      ctx.stroke();
      drawIcon("colony", "#c4b296", v.colony.x, v.colony.y, k + 1);
      if (v.visitors.length) drawIcon("camp", "#c4b296", v.colony.x + 1.2, v.colony.y - 0.6);
    }
    if (st.mode === "game" && v.rutas) this.caravanas(v.rutas, (x) => cx(x) + s * 0.6, (y) => cy(y) + s * 0.6);
    // Fase 8: lo que se dice de fuera (marca tenue) y las huestes (estandarte; tenue mientras es rumor).
    if (st.mode === "game" && v.exterior) this.exterior(v.exterior, v.colony, cx, cy, placed);
    // Fase 9, tramo 9d: huestes del mundo, los nuestros que marchan y las rutas cortadas.
    if (st.mode === "game" && v.campana) dibujarCampana(this.ctx, this.dpr, v.campana, cx, cy, placed);
    // Sugerencias numeradas (círculo con número: se ve por forma y por cifra).
    const rad = Math.round(11 * d);
    st.suggestions.forEach((g) => {
      placed.push({ x0: cx(g.x) - rad, y0: cy(g.y) - rad, x1: cx(g.x) + rad, y1: cy(g.y) + rad });
    });
    // Nombres de las regiones más grandes (sin pisarse ni tapar íconos): texto de 12 px con contorno oscuro.
    this.labels(placed);
    // Clan (o ruina, fase 8a) resaltado.
    if (st.focusClan !== null || st.focusCell) {
      const c = st.focusCell ?? v.clans.find((q) => q.id === st.focusClan);
      if (c) {
        ctx.strokeStyle = "#ffd36b";
        ctx.lineWidth = Math.max(2, Math.round(2 * d));
        ctx.setLineDash([Math.round(4 * d), Math.round(3 * d)]);
        ctx.beginPath();
        ctx.arc(cx(c.x), cy(c.y), ik * 0.9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    st.suggestions.forEach((g, i) => {
      const on = st.selected && st.selected.x === g.x && st.selected.y === g.y;
      ctx.beginPath();
      ctx.arc(cx(g.x), cy(g.y), rad, 0, Math.PI * 2);
      ctx.fillStyle = on ? "#ffd36b" : "#1b1712";
      ctx.fill();
      ctx.lineWidth = Math.max(2, Math.round(2 * d));
      ctx.strokeStyle = on ? "#1b1712" : "#ffd36b";
      ctx.stroke();
      ctx.fillStyle = on ? "#1b1712" : "#ffd36b";
      ctx.font = `700 ${Math.round(13 * d)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), cx(g.x), cy(g.y) + d);
    });
    // Selección: esquinas claras alrededor de la celda (con margen, para que se vea en celdas chicas).
    if (st.selected) {
      const half = Math.max(s * 0.9, 10 * d);
      const x0 = cx(st.selected.x) - half, y0 = cy(st.selected.y) - half, x1 = cx(st.selected.x) + half, y1 = cy(st.selected.y) + half;
      const arm = half * 0.7;
      ctx.lineCap = "square";
      for (const [w, col] of [[Math.max(4, 4 * d), "#15100c"], [Math.max(2, 2 * d), "#fff4c2"]] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        for (const [ax, ay, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
          ctx.moveTo(ax + sx * arm, ay);
          ctx.lineTo(ax, ay);
          ctx.lineTo(ax, ay + sy * arm);
        }
        ctx.stroke();
      }
    }
  }

  private rutas(r: NonNullable<WorldView["rutas"]>, cx: (x: number) => number, cy: (y: number) => number): void {
    const ctx = this.ctx;
    const d = this.dpr;
    ctx.lineCap = "round";
    for (const q of r.rutas) {
      for (const [w, col] of [[4 * d, "rgba(21,16,12,.7)"], [2 * d, q.peligrosa ? "#e0604a" : q.camino ? "#e8c98a" : "#d8c7a4"]] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = Math.max(1, Math.round(q.camino ? w * 1.4 : w));
        ctx.setLineDash(q.camino ? [] : [Math.round(3 * d), Math.round(4 * d)]);
        ctx.beginPath();
        ctx.moveTo(cx(q.x0), cy(q.y0));
        ctx.lineTo(cx(q.x1), cy(q.y1));
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
  }

  /** La caravana en camino: un punto con su fardo, encima de los íconos (el primer día sigue junto a la colonia). */
  private caravanas(r: NonNullable<WorldView["rutas"]>, cx: (x: number) => number, cy: (y: number) => number): void {
    const ctx = this.ctx;
    const d = this.dpr;
    for (const c of r.caravanas) {
      const rr = Math.max(4, Math.round(5 * d));
      ctx.beginPath();
      ctx.arc(cx(c.x), cy(c.y), rr, 0, Math.PI * 2);
      ctx.fillStyle = "#ffd36b";
      ctx.fill();
      ctx.lineWidth = Math.max(2, Math.round(2 * d));
      ctx.strokeStyle = "#15100c";
      ctx.stroke();
      ctx.fillStyle = "#7a4a22";
      ctx.fillRect(Math.round(cx(c.x) - rr / 2), Math.round(cy(c.y) - rr / 2), rr, rr);
    }
  }

  /**
   * Fase 8 (ficha X1 y X2): cada rumor es un círculo punteado con su signo, más tenue cuanto menos fiel y más viejo; la
   * hueste, un estandarte rojo con su número y una línea punteada hasta la colonia (firme si ya se ve desde la ladera).
   */
  private exterior(e: NonNullable<WorldView["exterior"]>, colony: WorldView["colony"], cx: (x: number) => number, cy: (y: number) => number, placed: Placed[]): void {
    const ctx = this.ctx;
    const d = this.dpr;
    const r = Math.max(7, Math.round(9 * d));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const q of e.rumores) {
      const a = Math.max(0.35, Math.min(0.9, (q.f / 100) * (1 - Math.min(q.dias, 90) / 180)));
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.arc(cx(q.x), cy(q.y), r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(21,16,12,.6)";
      ctx.fill();
      ctx.setLineDash([Math.round(3 * d), Math.round(3 * d)]);
      ctx.lineWidth = Math.max(1, Math.round(1.5 * d));
      ctx.strokeStyle = "#f2e3c6";
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#f2e3c6";
      ctx.font = `700 ${Math.round(12 * d)}px system-ui, sans-serif`;
      ctx.fillText(q.icono, cx(q.x), cy(q.y) + d);
      placed.push({ x0: cx(q.x) - r, y0: cy(q.y) - r, x1: cx(q.x) + r, y1: cy(q.y) + r });
    }
    ctx.globalAlpha = 1;
    for (const h of e.huestes) {
      ctx.globalAlpha = h.vista ? 1 : 0.6;
      if (colony) {
        ctx.setLineDash([Math.round(4 * d), Math.round(4 * d)]);
        ctx.lineWidth = Math.max(2, Math.round(2 * d));
        ctx.strokeStyle = "#e0604a";
        ctx.beginPath();
        ctx.moveTo(cx(h.x), cy(h.y));
        ctx.lineTo(cx(colony.x), cy(colony.y));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // Estandarte: asta oscura y paño rojo con el número.
      const x = cx(h.x), y = cy(h.y);
      const fh = Math.round(14 * d), fw = Math.round(16 * d);
      ctx.fillStyle = "#15100c";
      ctx.fillRect(Math.round(x - fw / 2 - 2 * d), Math.round(y - fh), Math.max(2, Math.round(2 * d)), fh * 2);
      ctx.fillStyle = "#c8402c";
      ctx.fillRect(Math.round(x - fw / 2), Math.round(y - fh), fw, fh);
      ctx.strokeStyle = "#15100c";
      ctx.lineWidth = Math.max(1, Math.round(d));
      ctx.strokeRect(Math.round(x - fw / 2), Math.round(y - fh), fw, fh);
      ctx.fillStyle = "#fff4c2";
      ctx.font = `700 ${Math.round(11 * d)}px system-ui, sans-serif`;
      ctx.fillText(String(h.n), x, y - fh / 2 + d);
      placed.push({ x0: x - fw, y0: y - fh, x1: x + fw, y1: y + fh });
    }
    ctx.globalAlpha = 1;
  }

  private labels(placed: Placed[]): void {
    const v = this.view!;
    const ctx = this.ctx;
    const s = this.cell;
    const d = this.dpr;
    const W = this.canvas.width, H = this.canvas.height;
    const fs = Math.round(12 * d);
    const cands = [
      ...v.regions.filter((r) => r.size >= 14).map((r) => ({ name: r.name, x: r.x, y: r.y, size: r.size, water: r.kind === "mar" || r.kind === "lago" })),
      ...v.rivers.filter((r) => r.size >= 6).map((r) => ({ name: r.name, x: r.x, y: r.y, size: r.size / 2, water: true })),
    ].sort((a, b) => b.size - a.size);
    let n = 0;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const c of cands) {
      if (n >= 7) break;
      ctx.font = `${c.water ? "italic " : ""}600 ${fs}px system-ui, sans-serif`;
      const tw = ctx.measureText(c.name).width;
      if (tw > W - 8) continue;
      let x = (c.x + 0.5) * s;
      const y = Math.max(fs, Math.min(H - fs, (c.y + 0.5) * s));
      x = Math.max(tw / 2 + 4, Math.min(W - tw / 2 - 4, x));
      const box = { x0: x - tw / 2 - 3, y0: y - fs * 0.7, x1: x + tw / 2 + 3, y1: y + fs * 0.7 };
      if (placed.some((p) => p.x0 < box.x1 && p.x1 > box.x0 && p.y0 < box.y1 && p.y1 > box.y0)) continue;
      placed.push(box);
      ctx.lineJoin = "round";
      ctx.lineWidth = 3 * d;
      ctx.strokeStyle = "#15100c";
      ctx.strokeText(c.name, x, y);
      ctx.fillStyle = c.water ? "#cfe6f5" : "#f2e3c6";
      ctx.fillText(c.name, x, y);
      n++;
    }
  }
}

// --- Tarjetas (HTML) ---

/** Puntos de nivel 0..3 (forma: llenos y vacíos). */
const pips = (n: number) => "●".repeat(n) + "○".repeat(3 - n);

/** Tarjeta del lugar: título, resumen, seis aspectos (tocar uno explica su nivel), ventajas y riesgos. */
export function siteCardHtml(ev: SiteEval, label: string | null, openAspect: string | null): string {
  const note = ev.notes.find((n) => n.id === openAspect);
  const bad = (id: string) => id === "frio" || id === "peligro";
  return (
    `<div class="site-head">${label ? `<span class="site-tag">${esc(label)}</span>` : ""}<h2>${esc(ev.title)}</h2>` +
    `<p class="site-sum">${esc(ev.summary)}</p></div>` +
    (ev.notes.length === 0 ? "" : `<div class="aspects" role="group" aria-label="Seis aspectos del lugar">`) +
    ev.notes
      .map(
        (n) =>
          `<button class="asp${n.id === openAspect ? " on" : ""}${bad(n.id) && n.level >= 2 ? " bad" : ""}${!bad(n.id) && n.level >= 2 ? " good" : ""}" data-asp="${n.id}" ` +
          `aria-label="${esc(n.label)}: nivel ${n.level} de 3. ${esc(n.text)}"><span class="ai">${n.icon}</span><span class="ap">${pips(n.level)}</span><small>${esc(n.label)}</small></button>`,
      )
      .join("") +
    (ev.notes.length === 0 ? "" : `</div>`) +
    (note ? `<p class="asp-note">${note.icon} <b>${esc(note.label)}:</b> ${esc(note.text)}</p>` : "") +
    (ev.advantages.length + ev.risks.length === 0
      ? ""
      : `<ul class="site-list">` +
        ev.advantages.map((t) => `<li class="adv"><b aria-label="Ventaja">✓</b>${esc(t)}</li>`).join("") +
        ev.risks.map((t) => `<li class="risk"><b aria-label="Riesgo">⚠</b>${esc(t)}</li>`).join("") +
        `</ul>`) +
    (ev.viento ? `<p class="site-wind" aria-label="Viento: nivel ${ev.viento.level} de 3">🌬 <b>Viento ${pips(ev.viento.level)} ${esc(ev.viento.nombre)}:</b> ${esc(ev.viento.text)}</p>` : "") +
    (ev.rock ? `<p class="site-rock">${esc(ev.rock)}</p>` : "")
  );
}

const days = (n: number) => (n === 1 ? "1 día" : `${n} días`);

/** Línea de un clan en la lista: ícono por forma, nombre, relación (palabra + signo) y distancia. */
function clanRow(c: ClanView, members: string[]): string {
  const icon = c.gone ? "🏚" : c.warlike ? "🏰" : "🏠";
  const sub = c.gone
    ? c.ciudad?.linea ?? "Se dispersó"
    : `${relationMark(c.relation)} ${c.relationLabel} · a ${days(c.distance)}${c.ciudad ? ` · ${c.ciudad.eraNombre}` : ""}${members.length ? ` · ${members.length} ${members.length === 1 ? "vino" : "vinieron"} de aquí` : ""}`;
  return (
    `<button class="clan-row" data-clan="${c.id}" style="--rel:${relationColor(c.relation)}"><span class="ci">${icon}</span>` +
    `<span class="cw"><b>Clan ${esc(c.name)}</b><small>${esc(sub)}</small></span><span class="chev">›</span></button>`
  );
}

/** Panel del mundo en la partida: la colonia, los visitantes y los clanes del más cercano al más lejano. */
export function worldGameHtml(v: WorldView, colony: SiteEval | null, members: ClanMembers, tick: number): string {
  const vis = v.visitors.length
    ? `<ul class="site-list">${v.visitors
        .map((x) => {
          const left = Math.max(1, Math.ceil((x.leavesTick - tick) / TICKS_PER_DAY));
          return `<li class="visit"><b>${x.kind === "comerciantes" ? "🐂" : "🎒"}</b>${x.count} ${x.kind} del clan ${esc(x.clan)} acampan en la ladera · se van en ${days(left)}</li>`;
        })
        .join("")}</ul>`
    : `<p class="hint">Nadie acampa en la ladera ahora. Las visitas llegan en primavera, verano y otoño.</p>`;
  const clans = v.clans.slice().sort((a, b) => Number(a.gone) - Number(b.gone) || a.distance - b.distance || a.id - b.id);
  const dif = v.exterior?.dificultad;
  return (
    (colony
      ? `<div class="site-head"><span class="site-tag">Tu colonia${dif ? ` · ${esc(dif.icono)} ${esc(dif.nombre)}` : ""}</span><h2>${esc(colony.title)}</h2><p class="site-sum">${esc(colony.summary)}</p></div>`
      : "") +
    exteriorHtml(v) +
    campanaHtml(v) +
    `<h4>Visitas</h4>${vis}` +
    rutasHtml(v) +
    `<h4>Clanes vecinos</h4><p class="hint">🏠 en paz · 🏰 belicoso · ♥ amigos · + cordial · ≈ indiferente · − recelosa · ✕ hostil</p>` +
    `<div class="clan-list">${clans.map((c) => clanRow(c, members[c.id] ?? [])).join("")}</div>` +
    historiaBoton(v)
  );
}

/** Fase 8a: el botón de "Lo que pasó antes" (la página se carga con import(): src/client/historia-ui.ts). */
function historiaBoton(v: WorldView): string {
  const h = v.historia;
  if (!h) return "";
  return (
    `<h4>Antes de nosotros</h4><button class="clan-row" data-historia style="--rel:#ffd36b"><span class="ci">📜</span>` +
    `<span class="cw"><b>Lo que pasó antes</b><small>${h.anios} años · ${h.ruinas.length} ${h.ruinas.length === 1 ? "ruina sabida" : "ruinas sabidas"} · se sabe ${h.sabidos} de ${h.total}</small></span><span class="chev">›</span></button>`
  );
}

/** Ficha de un clan: población (niños, adultos, ancianos), cultura, espíritu, distancia, migrantes y tratos. */
export function clanCardHtml(c: ClanView, members: string[], recuerdan?: string[]): string {
  const [kids, adults, old] = c.cohorts;
  const rows: string[] = [];
  const row = (k: string, val: string) => rows.push(`<li><span class="fk">${k}</span><span class="fv">${val}</span></li>`);
  row("Relación", `<b style="color:${relationColor(c.relation)}">${relationMark(c.relation)}</b> ${esc(c.relationLabel)} (${c.relation > 0 ? "+" : ""}${c.relation})`);
  row("Población", c.gone ? "Se dispersó" : `${c.population}: ${kids} niños, ${adults} adultos, ${old} ancianos`);
  if (c.distance >= 0) row("Camino", `a ${days(c.distance)} de la colonia`);
  row("Tierra", `${esc(c.biome)} · ${esc(c.region)}`);
  if (c.ciudad) {
    row("Ciudad", `${esc(c.ciudad.linea)}${c.ciudad.muralla && !c.gone ? " · con muralla" : ""}<br><small>${esc(c.ciudad.segun)}</small>`);
    if (c.ciudad.hitos.length) row("Contaron", c.ciudad.hitos.map((t) => `· ${esc(t)}`).join("<br>"));
  }
  if (c.migrants || members.length) row("Migrantes", `${c.migrants} llegaron a la colonia${members.length ? `: ${members.map(esc).join(", ")}` : ""}`);
  if (c.trades) row("Tratos", `${c.trades} con la colonia`);
  // Fase 7c: la cuenta de favores (lo dado menos lo recibido), en palabras; con "Muescas de cuenta", también el número.
  if (c.cuenta && (c.trades || !c.cuenta.startsWith("la cuenta está pareja"))) row("Favores", esc(c.cuenta));
  // Fase 7c, tramo 1: lo que aprecian, los tabúes que ya sabemos, los agravios con su año y el trato en silencio.
  if (c.trato?.mudo) row("Lengua", "Otra lengua: el trato es en silencio, en la piedra");
  if (c.trato?.aprecian.length) row("Aprecian", esc(c.trato.aprecian.join(" y ")));
  if (c.trato?.tabues.length) row("Tabúes", c.trato.tabues.map((t) => `🚫 ${esc(t)}`).join("<br>"));
  if (c.trato?.agravios.length) row("Agravios", c.trato.agravios.map((t) => `⚡ ${esc(t)}`).join("<br>"));
  // Fase 8d (V8D-2): las figuras que recuerdan (solo si ya se sabe algo de su pasado).
  if (recuerdan) row("Recuerdan", recuerdan.length ? recuerdan.map((t) => `📜 ${esc(t)}`).join("<br>") : esc(FIGURAS.recuerdanNada));
  return (
    `<button class="link" id="w-back">‹ Todos los clanes</button>` +
    `<div class="site-head"><span class="site-tag">${c.warlike ? "🏰 Clan belicoso" : "🏠 Clan"}</span><h2>Clan ${esc(c.name)}</h2></div>` +
    `<ul class="family">${rows.join("")}</ul>` +
    // Fase 7c, tramo 2: la caravana propia (gris con su causa si no se puede).
    (c.ciudad?.mirar ? `<button type="button" class="w-tratar" data-mirar="${c.id}">👁 Entrar a mirar</button>` : "") +
    // El recuerdo: la ciudad como la vimos la última vez (solo si una caravana nuestra llegó alguna vez).
    (c.ciudad?.recuerdo ? `<button type="button" class="w-tratar" data-recuerdo="${c.id}">🕯 Ver el recuerdo</button>` : "") +
    (c.ir ? `<button type="button" class="w-tratar" data-tratar="${c.id}"${c.ir.ok ? "" : " disabled"}>${c.ir.ruinas ? "🐂 Ir a las ruinas" : "🐂 Ir a tratar"}</button>${c.ir.ok ? "" : `<p class="hint">${esc(c.ir.causa)}</p>`}` : "") +
    (c.values.length ? `<h4>Su cultura</h4><div class="chips">${c.values.map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>` : "") +
    `<p class="site-rock">🗿 ${esc(c.spirit)}</p>`
  );
}

/** Almacén (MAPA-03 y MAPA-04): el lugar y su clima, y lo excavado por tipo de material. */
export function placeStoreHtml(
  place: string | undefined,
  climate: string | undefined,
  mined: { name: string; kind: string; n: number }[] | undefined,
  pressure?: PlacePressure | null,
): string {
  let h = "";
  if (place || climate) h += `<h4>El lugar</h4><p class="site-rock">${place ? `📍 ${esc(place)}` : ""}${place && climate ? " · " : ""}${climate ? `Clima ${esc(climate)}` : ""}</p>`;
  // Lo que el lugar aprieta (decisión "El lugar aprieta"): lo que se pudre y los huertos secos, con la causa y qué hacer.
  if (pressure) {
    const rows: string[] = [];
    const rot = pressure.frozen
      ? `Con la helada casi no se pudre (${pressure.spoilPct} por día)`
      : pressure.spoilPerDay > 0
        ? `Se pudren ~${pressure.spoilPerDay} por día (${pressure.spoilPct} de lo crudo guardado). Lo cocinado aguanta.`
        : `Lo crudo guardado se pudre a ${pressure.spoilPct} por día; lo poco se come antes.`;
    rows.push(`<li><span class="fk">🍄 Se pudre</span><span class="fv">${esc(rot)}</span></li>`);
    // CIE6-03: la línea sale del núcleo (huertos.ts `lineaLugar`): lo que más les falta hoy a los bancales y lo que
    // crecen lejos del agua con el riego a mano y la barba (antes decía "rinden 25 %", la regla de antes de la 6f).
    if (pressure.farmsLine) rows.push(`<li><span class="fk">🌱 Huertos</span><span class="fv">${esc(pressure.farmsLine)}</span></li>`);
    // Fase 6f: la semilla guardada (lo que se vuelve a sembrar) y si faltan manos para los bancales.
    if (pressure.seed !== undefined) rows.push(`<li><span class="fk">🫘 Semilla</span><span class="fv">${esc(pressure.seed)}${pressure.seed === "ninguna" ? ": nadie puede sembrar" : ""}</span></li>`);
    if (pressure.hands) rows.push(`<li class="warn"><span class="fk">🧑‍🌾 Manos</span><span class="fv">${esc(pressure.hands)}</span></li>`);
    h += `<ul class="family">${rows.join("")}</ul>`;
  }
  if (mined?.length) {
    const groups: [string, string[]][] = [["Piedra", ["roca"]], ["Mineral y gemas", ["mineral", "gema"]], ["Para el fuego", ["carbon", "planta"]], ["Tierra", ["tierra"]]];
    const rows = groups
      .map(([label, kinds]) => {
        const l = mined.filter((m) => kinds.includes(m.kind));
        if (!l.length) return "";
        const tot = l.reduce((a, m) => a + m.n, 0);
        return `<li><span class="fk">${label}</span><span class="fv">${tot} (${l.slice(0, 4).map((m) => `${esc(m.name)} ${m.n}`).join(", ")}${l.length > 4 ? "…" : ""})</span></li>`;
      })
      .join("");
    if (rows) h += `<h4>Excavado hasta ahora</h4><ul class="family">${rows}</ul>`;
  }
  return h;
}

/** Fase 7c, tramo 2: las caravanas propias en camino y las rutas que se aprendieron (con su estado). */
function rutasHtml(v: WorldView): string {
  const r = v.rutas;
  if (!r || (!r.rutas.length && !r.caravanas.length)) return "";
  const li = (ico: string, t: string) => `<li class="visit"><b>${ico}</b>${esc(t)}</li>`;
  return (
    `<h4>Caravanas y caminos</h4><ul class="site-list">` +
    r.caravanas.map((c) => li("🐂", c.linea)).join("") +
    r.rutas.map((q) => li(q.peligrosa ? "⚠" : q.camino ? "═" : "┄", q.linea)).join("") +
    `</ul>`
  );
}

/** Fase 8 (fichas X1 y X2): las huestes que vienen y lo que se dice que pasa fuera, con quién lo trajo y cuándo. */
function exteriorHtml(v: WorldView): string {
  const e = v.exterior;
  if (!e || (!e.rumores.length && !e.huestes.length)) return "";
  const hu = e.huestes.map((h) => `<li class="visit hueste"><b>⚑</b>${esc(h.linea)}</li>`).join("");
  const ru = e.rumores
    .slice(0, 6)
    .map((r) => `<li class="visit rumor"><b>${esc(r.icono)}</b>${esc(r.linea)}</li>`)
    .join("");
  return (hu ? `<h4>Se acerca</h4><ul class="site-list">${hu}</ul>` : "") + (ru ? `<h4>Se dice que…</h4><ul class="site-list">${ru}</ul>` : "");
}

/** Fase 8 (ficha X4): el selector de dificultad de la pantalla de elegir lugar, con el lema del elegido. */
export function dificultadHtml(sel: string): string {
  const cur = DIFICULTADES.find((d) => d.id === sel) ?? DIFICULTADES[1];
  return (
    DIFICULTADES.map(
      (d) => `<button type="button" role="radio" aria-checked="${d.id === cur.id}" data-dif="${d.id}"${d.id === cur.id ? ' class="on"' : ""}>${d.icono} ${esc(d.nombre)}</button>`,
    ).join("") + `<p>${esc(cur.lema)}</p>`
  );
}

// ------------------------------------------------------------------ Fase 9, tramo 9d: la guerra en el mapa del mundo

/**
 * Ficha 9d (docs/diseno.md): la hueste del mundo es un estandarte rojo oscuro con su número y una flecha punteada hacia
 * a donde va; los nuestros que marchan, un estandarte dorado (el color de la colonia) con su número y la línea a su
 * destino; donde una hueste corta un camino nuestro, un ✕ rojo sobre la ruta. Se lee por forma, color y cifra.
 */
function dibujarCampana(
  ctx: CanvasRenderingContext2D,
  d: number,
  v: NonNullable<WorldView["campana"]>,
  cx: (x: number) => number,
  cy: (y: number) => number,
  placed: { x0: number; y0: number; x1: number; y1: number }[],
): void {
  const r = Math.max(8, Math.round(10 * d));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const estandarte = (x: number, y: number, tx: number, ty: number, n: number, fondo: string, borde: string, texto: string) => {
    const X = cx(x) + r * 0.4, Y = cy(y) - r * 0.4;
    ctx.setLineDash([Math.round(3 * d), Math.round(4 * d)]);
    ctx.lineWidth = Math.max(2, Math.round(2 * d));
    ctx.strokeStyle = fondo;
    ctx.beginPath();
    ctx.moveTo(X, Y);
    ctx.lineTo(cx(tx), cy(ty));
    ctx.stroke();
    ctx.setLineDash([]);
    // Asta y paño.
    ctx.fillStyle = "#15100c";
    ctx.fillRect(Math.round(X - r), Math.round(Y - r), Math.max(2, Math.round(2 * d)), Math.round(2 * r));
    ctx.beginPath();
    ctx.moveTo(X - r, Y - r);
    ctx.lineTo(X + r, Y - r);
    ctx.lineTo(X + r * 0.6, Y);
    ctx.lineTo(X + r, Y + r * 0.4);
    ctx.lineTo(X - r, Y + r * 0.4);
    ctx.closePath();
    ctx.fillStyle = fondo;
    ctx.fill();
    ctx.lineWidth = Math.max(1, Math.round(1.5 * d));
    ctx.strokeStyle = borde;
    ctx.stroke();
    ctx.fillStyle = texto;
    ctx.font = `700 ${Math.round(11 * d)}px system-ui, sans-serif`;
    ctx.fillText(String(n), X - r * 0.05, Y - r * 0.3 + d);
    placed.push({ x0: X - r, y0: Y - r, x1: X + r, y1: Y + r });
  };
  for (const h of v.huestes) estandarte(h.x, h.y, h.tx, h.ty, h.n, "#a8322a", "#f2e3c6", "#f2e3c6");
  for (const m of v.marchas) estandarte(m.x, m.y, m.tx, m.ty, m.n, "#ffd36b", "#15100c", "#15100c");
  for (const c of v.cortes) {
    const X = cx(c.x), Y = cy(c.y), q = Math.round(r * 0.7);
    ctx.lineWidth = Math.max(3, Math.round(3 * d));
    ctx.strokeStyle = "#15100c";
    ctx.beginPath();
    ctx.moveTo(X - q, Y - q);
    ctx.lineTo(X + q, Y + q);
    ctx.moveTo(X + q, Y - q);
    ctx.lineTo(X - q, Y + q);
    ctx.stroke();
    ctx.lineWidth = Math.max(2, Math.round(2 * d));
    ctx.strokeStyle = "#e0604a";
    ctx.stroke();
  }
}

/** La lista "La guerra afuera": los nuestros que marchan, las huestes del mundo, las rutas cortadas y el peaje. */
export function campanaHtml(v: WorldView): string {
  const c = v.campana;
  if (!c || (!c.marchas.length && !c.huestes.length && !c.cortes.length && !c.peaje)) return "";
  const li = (cls: string, ico: string, t: string) => `<li class="visit ${cls}"><b>${ico}</b>${esc(t)}</li>`;
  const filas = c.marchas.map((m) => li("marcha", "⚔", m.linea)).join("") + c.huestes.map((h) => li("hueste", "⚑", h.linea)).join("") + c.cortes.map((k) => li("hueste", "✕", k.linea)).join("");
  const peaje = c.peaje
    ? `<p class="hint">${esc(c.peaje.linea)}</p><button type="button" class="w-tratar" data-peaje="${c.peaje.on ? 0 : 1}">${esc(c.peaje.on ? HUESTE_MUNDO.peajeOff : HUESTE_MUNDO.peajeOn)}</button><p class="hint">${esc(HUESTE_MUNDO.peajeCausa)}</p>`
    : "";
  return (filas || peaje ? `<h4>La guerra afuera</h4>` : "") + (filas ? `<ul class="site-list">${filas}</ul>` : "") + peaje;
}

/** En la ficha de un clan en guerra con nosotros: "Marchar contra ellos" con sus tres objetivos (gris con su causa). */
export function campanaClanHtml(v: WorldView, clan: number): string {
  const q = v.campana?.marchar.find((m) => m.clan === clan);
  if (!q) return "";
  const botones = OBJETIVOS_MARCHA.map(
    (o) => `<button type="button" class="w-tratar" data-marchar="${clan}" data-objetivo="${o.k}"${q.ok ? "" : " disabled"}>${esc(o.icono)} ${esc(o.nombre)}<small> · ${esc(o.lema)}</small></button>`,
  ).join("");
  return `<h4>${esc(MARCHA.boton)}</h4>${botones}${q.ok ? "" : `<p class="hint">${esc(q.causa)}</p>`}`;
}

/**
 * Los botones de la ficha del clan que mandan una orden al worker (vivían en main.ts; aquí para no sumar al bundle de
 * la pantalla). 0: no era uno de ellos; 1: hecho; 2: hecho y se cierra el mundo para ver lo que sigue.
 *  - Fase 7c, tramo 2: "Ir a tratar" manda la carta de la caravana propia.
 *  - Fase 9, tramo 9d: "Marchar contra ellos" (sale la carta de quiénes van) y el peaje de guerra.
 *  - Ciudades vecinas, el recuerdo: "Ver el recuerdo" (la escena la arma el worker; la pantalla de la visita llega con
 *    la foto). `baja`: calidad baja o mínima del 3D (menos gente a la vista, como al entrar a mirar).
 */
export function ordenFicha(t: HTMLElement, send: (m: ToSim) => void, baja: boolean): 0 | 1 | 2 {
  const rec = t.closest<HTMLElement>("[data-recuerdo]");
  if (rec) {
    send({ type: "visita", act: "recuerdo", clan: Number(rec.dataset.recuerdo), max: baja ? 40 : 60 });
    return 2;
  }
  const ir = t.closest<HTMLButtonElement>("[data-tratar]");
  if (ir) {
    if (!ir.disabled) send({ type: "trato", act: "ir", clan: Number(ir.dataset.tratar) });
    return 2;
  }
  const mar = t.closest<HTMLButtonElement>("[data-marchar]");
  if (mar) {
    const objetivo = mar.dataset.objetivo as "cobrar" | "escarmentar" | "liberar";
    if (!mar.disabled) send({ type: "campana", act: "marchar", clan: Number(mar.dataset.marchar), objetivo });
    return 2;
  }
  const pj = t.closest<HTMLButtonElement>("[data-peaje]");
  if (pj) {
    send({ type: "campana", act: "peaje", on: pj.dataset.peaje === "1" });
    return 1;
  }
  return 0;
}
