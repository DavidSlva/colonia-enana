/**
 * Gestos táctiles sobre el mapa:
 * - Un dedo con herramienta de órdenes: pinta un rectángulo (vista previa al arrastrar, se confirma al soltar).
 * - Un dedo con "Elegir" (seleccionar): arrastrar desplaza la cámara; un toque corto (sin moverse) llama a `tap`.
 * - Dos dedos: desplazan y hacen zoom (pellizco). Si aparece un segundo dedo mientras se pinta,
 *   la selección se cancela (el primer dedo casi siempre llega un poco antes).
 * - Ratón: rueda para zoom, arrastre con botón derecho o central para mover.
 */
import { type Camera, pan, zoomAt, screenToTile, clampCamera } from "./camera";

export type Tool = "select" | "dig" | "stair" | "farm" | "hearth" | "cancel" | "canal" | "wall" | "polish" | "demolish" | "floor" | "column" | "chimney" | "cistern" | "zona" | "barrio";

/** Herramientas de un toque (no pintan un rectángulo): arrastrar mueve la cámara y tocar llama a `tap`. */
const TAP_TOOLS: readonly Tool[] = ["select", "hearth", "chimney", "cistern"];

/** Distancia (px CSS) que puede moverse el dedo y seguir contando como toque. */
const TAP_SLOP = 10;

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface InputHandlers {
  tool(): Tool;
  mapSize(): { w: number; h: number } | null;
  /** Rectángulo en curso (null = sin selección). */
  preview(r: Rect | null): void;
  commit(r: Rect): void;
  changed(): void;
  /** Toque corto con una herramienta de toque (TAP_TOOLS; coordenadas de pantalla, px CSS). */
  tap(sx: number, sy: number): void;
  /** Terminó un pellizco o la rueda (para ajustar el zoom a una escala entera), con el punto fijo. */
  zoomEnd?(sx: number, sy: number): void;
  /** Z2: true si la herramienta de ahora es de toque aunque no esté en TAP_TOOLS (🗺 Zonas → Cuarto). */
  tapMode?(): boolean;
}

interface Pt {
  x: number;
  y: number;
}

export function attachInput(canvas: HTMLCanvasElement, cam: Camera, h: InputHandlers): void {
  const pts = new Map<number, Pt>();
  let mode: "none" | "paint" | "pan" | "select" | "multi" | "done" = "none";
  let down: Pt = { x: 0, y: 0 };
  let moved = 0;
  let sel: Rect | null = null;
  let lastMid: Pt = { x: 0, y: 0 };
  let lastDist = 0;
  let wheelTimer = 0;

  const local = (e: PointerEvent | WheelEvent): Pt => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const tileAt = (p: Pt) => {
    const t = screenToTile(cam, p.x, p.y);
    return { x: Math.floor(t.x), y: Math.floor(t.y) };
  };
  const midDist = () => {
    const [a, b] = [...pts.values()];
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const clamp = () => {
    const m = h.mapSize();
    if (m) clampCamera(cam, m.w, m.h);
  };
  const cancelSel = () => {
    if (sel) h.preview(null);
    sel = null;
  };

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const p = local(e);
    pts.set(e.pointerId, p);
    if (pts.size === 1) {
      const tool = h.tool();
      down = p;
      moved = 0;
      if (e.pointerType === "mouse" && e.button !== 0) mode = "pan";
      else if (TAP_TOOLS.includes(tool) || h.tapMode?.()) mode = "select";
      else {
        mode = "paint";
        const t = tileAt(p);
        sel = { x0: t.x, y0: t.y, x1: t.x, y1: t.y };
        h.preview(sel);
      }
    } else if (pts.size === 2) {
      cancelSel();
      mode = "multi";
      const md = midDist();
      lastMid = md.mid;
      lastDist = md.dist;
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId)!;
    const p = local(e);
    pts.set(e.pointerId, p);
    if (mode === "paint" && sel) {
      const t = tileAt(p);
      if (t.x !== sel.x1 || t.y !== sel.y1) {
        sel = { ...sel, x1: t.x, y1: t.y };
        h.preview(sel);
      }
    } else if (mode === "pan" || mode === "select") {
      const wasTap = moved <= TAP_SLOP;
      moved = Math.max(moved, Math.hypot(p.x - down.x, p.y - down.y));
      if (mode === "select" && moved <= TAP_SLOP) return; // todavía puede ser un toque
      // Al dejar de ser toque se recupera lo que el dedo ya se había movido.
      const from = mode === "select" && wasTap ? down : prev;
      pan(cam, p.x - from.x, p.y - from.y);
      clamp();
      h.changed();
    } else if (mode === "multi" && pts.size >= 2) {
      const md = midDist();
      pan(cam, md.mid.x - lastMid.x, md.mid.y - lastMid.y);
      if (lastDist > 10 && md.dist > 10) zoomAt(cam, md.dist / lastDist, md.mid.x, md.mid.y);
      clamp();
      lastMid = md.mid;
      lastDist = md.dist;
      h.changed();
    }
  });

  const end = (e: PointerEvent) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (mode === "multi" && pts.size < 2) h.zoomEnd?.(lastMid.x, lastMid.y);
    if (mode === "paint" && sel && e.type === "pointerup") {
      const r = sel;
      cancelSel();
      h.commit(r);
    } else {
      cancelSel();
      if (mode === "select" && moved <= TAP_SLOP && e.type === "pointerup") h.tap(down.x, down.y);
    }
    // Tras un gesto de dos dedos, el dedo que queda no pinta: se espera a soltar todos.
    mode = pts.size === 0 ? "none" : "done";
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const p = local(e);
      zoomAt(cam, Math.exp(-e.deltaY * 0.0015), p.x, p.y);
      clamp();
      h.changed();
      clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => h.zoomEnd?.(p.x, p.y), 160);
    },
    { passive: false },
  );
}
