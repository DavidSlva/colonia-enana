/**
 * Ficha 15 (systems/plano.ts): la capa del plano de la colonia. Se carga con `import()` la primera vez que se prende
 * 🗺 Plano (tope del bundle) y se engancha en `PLANO` de render.ts. Dibuja cada parcela en color tenue con un borde
 * fino, el nombre de la zona en la primera parcela de cada grupo, los ejes de pasillo punteados desde el núcleo y la
 * reserva de crecimiento ("lo próximo") con borde punteado y un "+".
 */
import { PLANO } from "./render";
import { ZONA_NOMBRE } from "../content/plano";

/** Color de cada zona (1 núcleo … 7 tumbas): tenues sobre la roca y legibles de día y de noche. */
export const PLANO_COLOR: Readonly<Record<number, string>> = {
  1: "#ffb347",
  2: "#7fb2ff",
  3: "#d8a657",
  4: "#b0aaa0",
  5: "#8fd16b",
  6: "#6fd3e8",
  7: "#b39ddb",
  /** Z1: la parcela de curar (blanco hueso). */
  8: "#e8e0cc",
};

function dibujar(ctx: CanvasRenderingContext2D, d: Int16Array, ts: number, ox: number, oy: number, tx0: number, ty0: number, tx1: number, ty1: number, far: boolean): void {
  if (d.length < 5) return;
  const nx = d[0],
    ny = d[1],
    enNivel = d[2] === 1,
    P = d[3],
    R = d[4];
  // Las zonas: un tinte y un borde por parcela (y quién está a su lado, para nombrar cada grupo una vez).
  const tipoEn = new Map<number, number>();
  for (let k = 5; k + 3 < d.length; k += 4) tipoEn.set(((d[k] + 32768) << 16) | (d[k + 1] + 32768), d[k + 2] * 2 + (d[k + 3] & 1));
  ctx.save();
  for (let k = 5; k + 3 < d.length; k += 4) {
    const x0 = d[k],
      y0 = d[k + 1],
      t = d[k + 2],
      res = (d[k + 3] & 1) === 1;
    if (x0 + P < tx0 || y0 + P < ty0 || x0 > tx1 || y0 > ty1) continue;
    const col = PLANO_COLOR[t] ?? "#ffffff";
    const px = ox + x0 * ts,
      py = oy + y0 * ts,
      w = P * ts;
    if (!res) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = col;
      ctx.fillRect(px, py, w, w);
    }
    ctx.globalAlpha = res ? 0.8 : 0.45;
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1, ts / 10);
    if (res) ctx.setLineDash([Math.max(3, ts / 2), Math.max(3, ts / 2)]);
    ctx.strokeRect(px + 1, py + 1, w - 2, w - 2);
    ctx.setLineDash([]);
    if (res) {
      // Lo próximo: un "+" en el centro.
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = Math.max(2, ts / 6);
      const c = ts * 0.9;
      ctx.beginPath();
      ctx.moveTo(px + w / 2 - c, py + w / 2);
      ctx.lineTo(px + w / 2 + c, py + w / 2);
      ctx.moveTo(px + w / 2, py + w / 2 - c);
      ctx.lineTo(px + w / 2, py + w / 2 + c);
      ctx.stroke();
    }
  }
  // Los ejes de pasillo: en cruz desde el núcleo, en su nivel.
  if (enNivel) {
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = "#f2e6c9";
    ctx.lineWidth = Math.max(1, ts / 8);
    ctx.setLineDash([Math.max(2, ts / 3), Math.max(4, ts / 2)]);
    const L = R * P + 2;
    const cx = ox + (nx + 0.5) * ts,
      cy = oy + (ny + 0.5) * ts;
    ctx.beginPath();
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      ctx.moveTo(cx + dx * 3 * ts, cy + dy * 3 * ts);
      ctx.lineTo(cx + dx * L * ts, cy + dy * L * ts);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Los nombres: uno por grupo (la parcela sin vecina del mismo tipo a la izquierda ni arriba), con 12 px o más.
  if (!far && ts * P >= 40) {
    ctx.globalAlpha = 0.95;
    ctx.font = `600 ${Math.max(12, Math.min(14, Math.floor(ts * 0.9)))}px system-ui, sans-serif`;
    ctx.textBaseline = "top";
    for (let k = 5; k + 3 < d.length; k += 4) {
      const x0 = d[k],
        y0 = d[k + 1],
        code = d[k + 2] * 2 + (d[k + 3] & 1);
      if (x0 + P < tx0 || y0 + P < ty0 || x0 > tx1 || y0 > ty1) continue;
      const izq = tipoEn.get(((x0 - P + 32768) << 16) | (y0 + 32768));
      const arr = tipoEn.get(((x0 + 32768) << 16) | (y0 - P + 32768));
      if (izq === code || arr === code) continue;
      const res = (d[k + 3] & 1) === 1;
      const txt = res ? "+ Lo próximo" : (ZONA_NOMBRE[d[k + 2]] ?? "");
      const px = ox + x0 * ts + 4,
        py = oy + y0 * ts + 4;
      const w = ctx.measureText(txt).width;
      ctx.fillStyle = "rgba(20,16,12,.62)";
      ctx.fillRect(px - 2, py - 2, w + 4, 16);
      ctx.fillStyle = PLANO_COLOR[d[k + 2]] ?? "#fff";
      ctx.fillText(txt, px, py);
    }
  }
  ctx.restore();
}

PLANO.f = dibujar;
