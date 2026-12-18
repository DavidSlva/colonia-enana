/**
 * Prueba de dibujo en el hilo principal: canvas 2D con una grilla visible de 40×80 casillas
 * y K puntos que se mueven, medido con requestAnimationFrame.
 */
import { stats, type TickStats } from "./types";

export interface RenderResult {
  dots: number;
  fps: number;
  frame: TickStats; // ms entre cuadros
  draw: TickStats; // ms de CPU dibujando cada cuadro
  canvas: string; // tamaño real del canvas en píxeles
}

const COLS = 40;
const ROWS = 80;
const TILE_COLORS = ["#3a3128", "#6b5a48", "#8a6a3f", "#b98d3a", "#5c7a3a", "#2f5c7a", "#4d6b2a", "#7a6b5c"];
const DOT_COLORS = ["#f2e3c6", "#e8b04a", "#e06c5a", "#7ad1e0"];

export async function runRender(
  stage: HTMLElement,
  dotCounts: number[],
  onStep: (i: number, label: string) => void,
  measureMs = 2500,
): Promise<RenderResult[]> {
  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.floor(Math.min(window.innerWidth, window.innerHeight / 2));
  const cssH = cssW * 2;
  const canvas = document.createElement("canvas");
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  stage.replaceChildren(canvas);
  stage.style.display = "block";
  const g = canvas.getContext("2d", { alpha: false })!;
  const W = canvas.width;
  const H = canvas.height;
  const ts = W / COLS;

  // Mapa visible con algunos tipos de casilla al azar (agrupados para parecerse a un mapa real).
  const tiles = new Uint8Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++)
      tiles[y * COLS + x] = (Math.floor(x / 5) * 3 + Math.floor(y / 7) * 5 + ((x * y) % 3)) % TILE_COLORS.length;

  const results: RenderResult[] = [];
  try {
    for (let r = 0; r < dotCounts.length; r++) {
      const K = dotCounts[r];
      onStep(r, `Dibujo · ${K.toLocaleString("es")} puntos`);
      const px = new Float32Array(K), py = new Float32Array(K), vx = new Float32Array(K), vy = new Float32Array(K);
      for (let i = 0; i < K; i++) {
        px[i] = Math.random() * W;
        py[i] = Math.random() * H;
        vx[i] = (Math.random() - 0.5) * ts * 0.2;
        vy[i] = (Math.random() - 0.5) * ts * 0.2;
      }
      const ds = Math.max(2, ts * 0.4);
      let off = 0;
      const draw = () => {
        // Grilla completa cada cuadro (peor caso: cámara en movimiento).
        off = (off + 1) % (ROWS * 8);
        const shift = Math.floor(off / 8);
        let last = -1;
        for (let y = 0; y < ROWS; y++) {
          const row = ((y + shift) % ROWS) * COLS;
          for (let x = 0; x < COLS; x++) {
            const c = tiles[row + x];
            if (c !== last) {
              g.fillStyle = TILE_COLORS[c];
              last = c;
            }
            g.fillRect(x * ts, y * ts, ts + 0.5, ts + 0.5);
          }
        }
        // Puntos: mover y dibujar, agrupados por color.
        const per = Math.ceil(K / DOT_COLORS.length);
        for (let c = 0; c < DOT_COLORS.length; c++) {
          g.fillStyle = DOT_COLORS[c];
          const end = Math.min(K, (c + 1) * per);
          for (let i = c * per; i < end; i++) {
            let x = px[i] + vx[i], y = py[i] + vy[i];
            if (x < 0 || x > W) { vx[i] = -vx[i]; x = px[i]; }
            if (y < 0 || y > H) { vy[i] = -vy[i]; y = py[i]; }
            px[i] = x;
            py[i] = y;
            g.fillRect(x, y, ds, ds);
          }
        }
      };
      const frames: number[] = [];
      const draws: number[] = [];
      await new Promise<void>((resolve) => {
        let warm = 20;
        let prev = 0;
        let start = 0;
        const loop = (now: number) => {
          const a = performance.now();
          draw();
          const d = performance.now() - a;
          if (warm > 0) {
            warm--;
            if (warm === 0) start = now;
          } else {
            frames.push(now - prev);
            draws.push(d);
          }
          prev = now;
          if (warm === 0 && now - start >= measureMs) resolve();
          else requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
      const total = frames.reduce((s, v) => s + v, 0);
      results.push({
        dots: K,
        fps: total > 0 ? (frames.length * 1000) / total : 0,
        frame: stats(frames),
        draw: stats(draws),
        canvas: `${W}×${H}`,
      });
    }
  } finally {
    stage.style.display = "none";
    stage.replaceChildren();
  }
  return results;
}
