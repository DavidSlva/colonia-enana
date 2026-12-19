/**
 * Fase 7c, tramo 0: el dibujo de la piedra del trato (losa plana con una marca tallada; fantasma al 40 % con el contorno
 * de puntos de las obras solas mientras no la levantan) y de la manta de los comerciantes con lo que traen (un bulto
 * por categoría, con forma propia además del color). Ficha 1 de "Comercio" en docs/diseno.md.
 */

/** Colores y forma de cada categoría en la manta (orden de Cat en src/content/comercio.ts). */
const BULTO: readonly { c: string; f: "hongo" | "losa" | "brillo" | "piel" | "hueso" | "atado" | "hacha" | "vasija" }[] = [
  { c: "#d8b878", f: "hongo" },
  { c: "#9a958c", f: "losa" },
  { c: "#e6c84a", f: "brillo" },
  { c: "#8a5a32", f: "piel" },
  { c: "#efe8d6", f: "hueso" },
  { c: "#7a5530", f: "atado" },
  { c: "#b9b4aa", f: "hacha" },
  // Fase 7c, tramo 1: las vasijas (barro cocido, panza redonda y boca).
  { c: "#b8653a", f: "vasija" },
];

export function drawPiedra(ctx: CanvasRenderingContext2D, px: number, py: number, ts: number, fantasma: boolean): void {
  ctx.save();
  if (fantasma) ctx.globalAlpha = 0.4;
  // Sombra, losa plana y la marca tallada (dos manos que se tocan: un trazo en V y otro invertido).
  ctx.fillStyle = "rgba(0,0,0,.4)";
  ctx.beginPath();
  ctx.ellipse(px + ts / 2, py + ts * 0.78, ts * 0.46, ts * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#a7a196";
  ctx.strokeStyle = "#2f2b26";
  ctx.lineWidth = Math.max(1, ts / 14);
  ctx.beginPath();
  ctx.moveTo(px + ts * 0.1, py + ts * 0.66);
  ctx.lineTo(px + ts * 0.22, py + ts * 0.36);
  ctx.lineTo(px + ts * 0.78, py + ts * 0.32);
  ctx.lineTo(px + ts * 0.92, py + ts * 0.62);
  ctx.lineTo(px + ts * 0.7, py + ts * 0.78);
  ctx.lineTo(px + ts * 0.26, py + ts * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#c8c2b6";
  ctx.fillRect(px + ts * 0.26, py + ts * 0.38, ts * 0.46, ts * 0.07);
  ctx.strokeStyle = "#4a443c";
  ctx.lineWidth = Math.max(1, ts / 16);
  ctx.beginPath();
  ctx.moveTo(px + ts * 0.36, py + ts * 0.48);
  ctx.lineTo(px + ts * 0.46, py + ts * 0.62);
  ctx.lineTo(px + ts * 0.5, py + ts * 0.5);
  ctx.lineTo(px + ts * 0.54, py + ts * 0.62);
  ctx.lineTo(px + ts * 0.64, py + ts * 0.48);
  ctx.stroke();
  ctx.restore();
  if (fantasma) {
    ctx.save();
    ctx.strokeStyle = "#efe4c8";
    ctx.lineWidth = Math.max(1, ts / 12);
    ctx.lineCap = "round";
    ctx.setLineDash([Math.max(0.5, ts / 24), ts / 6]);
    ctx.strokeRect(px + ts * 0.08, py + ts * 0.08, ts * 0.84, ts * 0.84);
    ctx.restore();
  }
}

/** La manta tendida con hasta tres bultos de lo que traen (categorías). */
export function drawManta(ctx: CanvasRenderingContext2D, px: number, py: number, ts: number, goods: readonly number[], cloth: string): void {
  ctx.save();
  ctx.fillStyle = cloth;
  ctx.strokeStyle = "#15100c";
  ctx.lineWidth = Math.max(1, ts / 16);
  ctx.fillRect(px + ts * 0.06, py + ts * 0.42, ts * 0.88, ts * 0.46);
  ctx.strokeRect(px + ts * 0.06, py + ts * 0.42, ts * 0.88, ts * 0.46);
  ctx.fillStyle = "rgba(255,240,200,.35)";
  ctx.fillRect(px + ts * 0.06, py + ts * 0.62, ts * 0.88, Math.max(1, ts * 0.05));
  const n = Math.min(3, goods.length);
  for (let k = 0; k < n; k++) {
    const b = BULTO[goods[k]] ?? BULTO[1];
    const cx = px + ts * (0.22 + k * 0.28), cy = py + ts * 0.56;
    const r = ts * 0.11;
    ctx.fillStyle = b.c;
    ctx.strokeStyle = "#15100c";
    ctx.beginPath();
    if (b.f === "hongo") {
      ctx.arc(cx, cy - r * 0.3, r, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(cx - r * 0.3, cy - r * 0.3, r * 0.6, r);
    } else if (b.f === "losa" || b.f === "piel") {
      ctx.rect(cx - r, cy - r * 0.6, r * 2, r * 1.3);
      ctx.fill();
      ctx.stroke();
    } else if (b.f === "brillo") {
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (b.f === "hueso") {
      ctx.rect(cx - r, cy - r * 0.25, r * 2, r * 0.5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - r, cy, r * 0.35, 0, Math.PI * 2);
      ctx.arc(cx + r, cy, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.f === "vasija") {
      ctx.arc(cx, cy + r * 0.15, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(cx - r * 0.35, cy - r * 0.95, r * 0.7, r * 0.4);
      ctx.strokeRect(cx - r * 0.35, cy - r * 0.95, r * 0.7, r * 0.4);
    } else if (b.f === "atado") {
      for (let j = -1; j <= 1; j++) ctx.rect(cx - r, cy + j * r * 0.45 - r * 0.15, r * 2, r * 0.3);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.moveTo(cx - r, cy + r);
      ctx.lineTo(cx + r * 0.2, cy - r);
      ctx.lineTo(cx + r, cy - r * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Ticks que tardan en llegar caminando desde el borde (y en irse). */
export const LLEGADA_TICKS = 600;

/** Dónde se ve a alguien que llega o se va: entre el borde y su lugar (fracción 0..1 del camino hecho). */
export function enCamino(tick: number, arrived: number | undefined, leaves: number | undefined): number {
  if (arrived === undefined || leaves === undefined) return 1;
  if (tick < arrived + LLEGADA_TICKS) return Math.max(0, (tick - arrived) / LLEGADA_TICKS);
  if (tick > leaves - LLEGADA_TICKS) return Math.max(0, (leaves - tick) / LLEGADA_TICKS);
  return 1;
}

/**
 * Fase 7c, tramo 1 (ficha 3, el depósito mudo): donde acampan los que no hablan nuestra lengua no se ve a nadie, solo
 * el humo de su fogata (la señal de que dejaron algo en la piedra). Tres bocanadas grises que suben despacio.
 */
export function drawHumo(ctx: CanvasRenderingContext2D, px: number, py: number, ts: number, time: number): void {
  ctx.save();
  ctx.fillStyle = "#3a2a1a";
  ctx.fillRect(px + ts * 0.3, py + ts * 0.78, ts * 0.4, ts * 0.12);
  ctx.fillStyle = "#e0703a";
  ctx.fillRect(px + ts * 0.42, py + ts * 0.7, ts * 0.16, ts * 0.1);
  for (let k = 0; k < 3; k++) {
    const f = ((time / 2400 + k / 3) % 1 + 1) % 1;
    ctx.globalAlpha = 0.55 * (1 - f);
    ctx.fillStyle = "#c9c4bc";
    ctx.beginPath();
    ctx.arc(px + ts * (0.5 + 0.12 * Math.sin(f * 6 + k)), py + ts * (0.6 - f * 0.9), ts * (0.12 + f * 0.16), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
