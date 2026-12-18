/** Cámara 2D: centro en casillas y tamaño de casilla en píxeles CSS. Sin dependencias del DOM (se prueba). */
export const MIN_TILE = 5;
export const MAX_TILE = 64;

export interface Camera {
  cx: number; // centro de la vista, en casillas
  cy: number;
  tile: number; // píxeles CSS por casilla
  vw: number; // tamaño de la vista en píxeles CSS
  vh: number;
}

export function screenToTile(cam: Camera, sx: number, sy: number): { x: number; y: number } {
  return { x: (sx - cam.vw / 2) / cam.tile + cam.cx, y: (sy - cam.vh / 2) / cam.tile + cam.cy };
}

export function tileToScreen(cam: Camera, tx: number, ty: number): { x: number; y: number } {
  return { x: (tx - cam.cx) * cam.tile + cam.vw / 2, y: (ty - cam.cy) * cam.tile + cam.vh / 2 };
}

/** Desplaza la cámara siguiendo el dedo (dx, dy en píxeles CSS). */
export function pan(cam: Camera, dx: number, dy: number): void {
  cam.cx -= dx / cam.tile;
  cam.cy -= dy / cam.tile;
}

/** Acerca o aleja por `factor` manteniendo fijo el punto de pantalla (sx, sy). */
export function zoomAt(cam: Camera, factor: number, sx: number, sy: number): void {
  const before = screenToTile(cam, sx, sy);
  cam.tile = Math.max(MIN_TILE, Math.min(MAX_TILE, cam.tile * factor));
  const after = screenToTile(cam, sx, sy);
  cam.cx += before.x - after.x;
  cam.cy += before.y - after.y;
}

/** Mantiene el centro dentro del mapa. */
export function clampCamera(cam: Camera, w: number, h: number): void {
  cam.cx = Math.max(0, Math.min(w, cam.cx));
  cam.cy = Math.max(0, Math.min(h, cam.cy));
}

/** Rectángulo normalizado y recortado al mapa; null si queda vacío. */
export function clampRect(
  x0: number, y0: number, x1: number, y1: number, w: number, h: number,
): { x0: number; y0: number; x1: number; y1: number } | null {
  const ax = Math.max(0, Math.min(x0, x1));
  const ay = Math.max(0, Math.min(y0, y1));
  const bx = Math.min(w - 1, Math.max(x0, x1));
  const by = Math.min(h - 1, Math.max(y0, y1));
  return ax > bx || ay > by ? null : { x0: ax, y0: ay, x1: bx, y1: by };
}

/** Píxeles del arte por casilla (src/art). */
export const ART_PX = 12;

/**
 * Tamaño de casilla (px CSS) más cercano a `tile` con el que cada píxel del arte mide un número entero de
 * píxeles del dispositivo (tile × dpr múltiplo de 12). Se aplica al soltar el pellizco, no durante el gesto.
 */
export function snapTile(tile: number, dpr: number): number {
  const lo = Math.ceil((MIN_TILE * dpr) / ART_PX - 1e-9);
  const hi = Math.max(lo, Math.floor((MAX_TILE * dpr) / ART_PX + 1e-9));
  const n = Math.max(lo, Math.min(hi, Math.round((tile * dpr) / ART_PX)));
  return (n * ART_PX) / dpr;
}

/** Ajusta el zoom al tamaño entero más cercano manteniendo fijo el punto de pantalla (sx, sy). */
export function snapZoom(cam: Camera, dpr: number, sx = cam.vw / 2, sy = cam.vh / 2): void {
  const before = screenToTile(cam, sx, sy);
  cam.tile = snapTile(cam.tile, dpr);
  const after = screenToTile(cam, sx, sy);
  cam.cx += before.x - after.x;
  cam.cy += before.y - after.y;
}
