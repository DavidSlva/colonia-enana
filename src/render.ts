import { Game } from "./sim";
import { Tile } from "./world";

export interface Camera {
  x: number; // esquina superior izquierda, en casillas
  y: number;
  size: number; // píxeles por casilla
}

const COLORS: Record<Tile, string> = {
  [Tile.Floor]: "#3a3128",
  [Tile.Rock]: "#6b6159",
  [Tile.Soil]: "#7a5634",
  [Tile.Ore]: "#c9a227",
  [Tile.Fungus]: "#7c4d8f",
  [Tile.Water]: "#2c5d8a",
  [Tile.Farm]: "#4f6b3a",
};

export function draw(ctx: CanvasRenderingContext2D, g: Game, cam: Camera) {
  const { canvas } = ctx;
  const s = cam.size;
  ctx.fillStyle = "#0e0c0a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const w = g.world;
  const x0 = Math.max(0, Math.floor(cam.x));
  const y0 = Math.max(0, Math.floor(cam.y));
  const x1 = Math.min(w.w, Math.ceil(cam.x + canvas.width / s));
  const y1 = Math.min(w.h, Math.ceil(cam.y + canvas.height / s));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * w.w + x;
      const px = (x - cam.x) * s;
      const py = (y - cam.y) * s;
      ctx.fillStyle = COLORS[w.tiles[i]];
      ctx.fillRect(px, py, s - 1, s - 1);
      if (w.designated.has(i)) {
        ctx.strokeStyle = "#ffd36b";
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 2, py + 2, s - 5, s - 5);
      }
    }
  }
  for (const c of g.colonists) {
    const px = (c.x - cam.x) * s;
    const py = (c.y - cam.y) * s;
    ctx.fillStyle = c.alive ? (c.hunger > 70 ? "#e0533d" : "#f2e3c6") : "#555";
    ctx.beginPath();
    ctx.arc(px + s / 2, py + s / 2, s * 0.35, 0, Math.PI * 2);
    ctx.fill();
    if (c.job && c.path.length === 0) {
      ctx.fillStyle = "#ffd36b";
      ctx.fillRect(px + s * 0.6, py + s * 0.05, s * 0.3, s * 0.15);
    }
  }
}
