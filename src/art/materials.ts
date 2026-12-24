/**
 * Arte por material (fase 4): cada casilla del núcleo tiene un material (src/core/materials.ts, GameMap.mats) y el
 * dibujante puede teñir la casilla con su color y, en árboles y matorrales, dibujar la copa encima.
 *
 * Regla de docs/experiencia/visual.md: el tipo de casilla se sigue leyendo por la forma (paredes, bordes, pepitas); el
 * material solo cambia el tono (granito moteado rosado, basalto casi negro, nieve blanca). El tinte es parcial
 * (MATERIAL_TINT_AMOUNT) para no romper la jerarquía de valor del terreno.
 *
 * Uso: const sp = paintMaterialTile(kind, mask, variant, size, pal, mat). El dibujante (src/client/render.ts) lo
 * cachea por (tipo, máscara, variante, material) y por paleta (nivel y estación). La copa de árbol o mata solo va
 * sobre Tile.Soil (`drawnMaterial`): un árbol talado, o un huerto donde hubo uno, se dibuja sin material.
 */
import { Mat, NUM_MATERIALS } from "../core/materials";
import { type RGB, hex, scale } from "./color";
import { Kind, type TerrainPalette } from "./palette";
import { Sprite, hash4, rng } from "./sprite";
import { paintTile } from "./tiles";

/** Cuánto tiñe el material (0..1). */
export const MATERIAL_TINT_AMOUNT = 0.45;

/** Color de cada material, por id de Mat (null = sin tinte: se ve como siempre). */
export const MATERIAL_TINT: readonly (RGB | null)[] = (() => {
  const t: (RGB | null)[] = new Array(NUM_MATERIALS).fill(null);
  const set = (m: Mat, h: string) => (t[m] = hex(h));
  set(Mat.Arenisca, "#c8955a");
  set(Mat.Lutita, "#6e6a62");
  set(Mat.Conglomerado, "#9a8670");
  set(Mat.Caliza, "#d8d2bc");
  set(Mat.Dolomia, "#d6c8c0");
  set(Mat.Toba, "#c8bc94");
  set(Mat.Granito, "#c49a92");
  set(Mat.Basalto, "#3a3a40");
  set(Mat.Obsidiana, "#24202c");
  set(Mat.Diorita, "#a8a8a4");
  set(Mat.Pizarra, "#4a5260");
  set(Mat.Marmol, "#e8e4dc");
  set(Mat.Gneis, "#8a8078");
  set(Mat.Esquisto, "#7a8478");
  set(Mat.Cuarcita, "#e0dcd0");
  set(Mat.Cobre, "#3fae7c");
  set(Mat.Estano, "#7c7c8c");
  set(Mat.Hierro, "#b0503a");
  set(Mat.Plata, "#d8dce4");
  set(Mat.Hulla, "#1c1a1a");
  set(Mat.Cuarzo, "#8a7a8c");
  set(Mat.Ambar, "#e0902a");
  set(Mat.TierraNegra, "#4a3a2a");
  set(Mat.Arcilla, "#a8523a");
  set(Mat.Arena, "#e0c890");
  set(Mat.Turba, "#3a2e1e");
  set(Mat.Grava, "#8a8274");
  set(Mat.Barro, "#5a4a30");
  set(Mat.Nieve, "#f4f6fa");
  set(Mat.Pedregal, "#a09a8c");
  set(Mat.Hojarasca, "#6a5a24");
  set(Mat.Arbol, "#3e5a2a");
  set(Mat.Matorral, "#7a7a3a");
  set(Mat.SetaCaverna, "#9a6ab8");
  set(Mat.Bayas, "#b03a4a");
  set(Mat.Liquen, "#a8b898");
  set(Mat.CardoDulce, "#7aa05a");
  set(Mat.TierraHelada, "#8a9aa8");
  // Fase 8b: ruinas.
  set(Mat.Mampuesto, "#8a7e6e");
  set(Mat.Tiestos, "#b8603e");
  set(Mat.Escoria, "#2a2630");
  set(Mat.Pesas, "#c89a50");
  set(Mat.Muescas, "#a08a64");
  set(Mat.Huesos, "#e8e2cc");
  set(Mat.Tumba, "#9a9a94");
  set(Mat.Ceniza, "#5a5450");
  // Fase 8e (C3): las marcas de una Grande.
  set(Mat.Garras, "#d8cfb4");
  // Fase 10, tramo 10·0: las menas y la roca de las eras 3 a 6 (nadie las genera todavía).
  set(Mat.CobreGris, "#8c9488");
  set(Mat.RocaBrasa, "#3a2420");
  set(Mat.PiedraIman, "#2c2a30");
  return t;
})();

/**
 * Tiñe los píxeles opacos de un sprite hacia `tint` conservando su luz (multiplica por el brillo relativo).
 * Sin arreglos temporales (auditoría fase 4, #7): la misma cuenta que scale + mix + pack, entero por entero.
 */
export function tintSprite(sp: Sprite, tint: RGB, amount = MATERIAL_TINT_AMOUNT): void {
  const px = sp.px;
  const tr = tint[0], tg = tint[1], tb = tint[2];
  const c255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  for (let i = 0; i < px.length; i++) {
    const p = px[i];
    if (!(p >>> 24)) continue;
    const r = p & 255, g = (p >>> 8) & 255, b = (p >>> 16) & 255;
    const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 160; // ~1 en el color base del terreno
    const k = lum < 0.35 ? 0.35 : lum > 1.6 ? 1.6 : lum;
    const nr = r + (c255(tr * k) - r) * amount;
    const ng = g + (c255(tg * k) - g) * amount;
    const nb = b + (c255(tb * k) - b) * amount;
    px[i] = ((255 << 24) | (c255(nb) << 16) | (c255(ng) << 8) | c255(nr)) >>> 0;
  }
}

/** ¿El material es una planta leñosa (árbol o mata)? Solo se dibuja como tal sobre Tile.Soil (Kind.Soil). */
const isPlant = (mat: number) => mat === Mat.Arbol || mat === Mat.Matorral;

/**
 * Material con el que se dibuja una casilla: un árbol o una mata solo existen sobre tierra (Tile.Soil); talados, o
 * bajo un huerto, una escalera o un hongo, la casilla se dibuja sin material (auditoría fase 4, #1).
 */
export function drawnMaterial(kind: Kind, mat: number): number {
  return isPlant(mat) && kind !== Kind.Soil ? 0 : mat;
}

/** Copa de un árbol o mata encima de la casilla (silueta propia: se lee aunque el color se parezca al suelo). */
function paintCanopy(sp: Sprite, mat: number, variant: number, size: number): void {
  const leaf = MATERIAL_TINT[mat] ?? hex("#3e5a2a");
  const dark = scale(leaf, 0.65);
  const light = scale(leaf, 1.35);
  const rand = rng(hash4(mat, variant, 53));
  const tree = mat === Mat.Arbol;
  const cx = size / 2 - 0.5 + (rand() - 0.5);
  const cy = tree ? size * 0.42 : size * 0.6;
  const rad = tree ? size * 0.42 : size * 0.3;
  if (tree) sp.rect(Math.round(cx) - 1, Math.round(size * 0.6), 2, Math.ceil(size * 0.35), hex("#5a3e24"));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - cx, (y - cy) * 1.1);
      if (d > rad + (rand() - 0.5) * 1.2) continue;
      const c = y < cy - rad * 0.3 && x < cx ? light : d > rad * 0.7 ? dark : leaf;
      sp.set(x, y, c);
    }
}

/**
 * Pinta una casilla con el tono de su material. Árboles y matorrales (Tile.Soil en la superficie) se dibujan como
 * suelo de la superficie con la copa encima; el resto es la casilla de siempre teñida.
 */
export function paintMaterialTile(kind: Kind, mask: number, variant: number, size: number, pal: TerrainPalette, mat: number): Sprite {
  mat = drawnMaterial(kind, mat);
  if (isPlant(mat)) {
    const sp = paintTile(Kind.Grass, 0, variant, size, pal);
    paintCanopy(sp, mat, variant, size);
    return sp;
  }
  if (isResto(mat) && kind === Kind.Grass) {
    const sp = paintTile(kind, mask, variant, size, pal);
    paintResto(sp, mat, variant, size);
    return sp;
  }
  const sp = paintTile(kind, mask, variant, size, pal);
  const tint = MATERIAL_TINT[mat];
  if (mat === Mat.Mampuesto && tint) {
    // Muro caído de los de antes (fase 8b): piedras puestas a mano, con juntas, para no confundirlo con la roca.
    tintSprite(sp, tint, MATERIAL_TINT_AMOUNT);
    const junta = scale(tint, 0.45);
    const fila = Math.max(3, Math.round(size / 3));
    for (let y = fila - 1, r = 0; y < size - 1; y += fila, r++) {
      sp.rect(1, y, size - 2, 1, junta);
      for (let x = (r % 2 ? fila >> 1 : 0) + 2; x < size - 1; x += fila + 1) sp.rect(x, y - fila + 1, 1, fila - 1, junta);
    }
    return sp;
  }
  if (tint && kind !== Kind.Water && kind !== Kind.Hearth && kind !== Kind.Stair) tintSprite(sp, tint, kind === Kind.Grass ? 0.7 : MATERIAL_TINT_AMOUNT);
  return sp;
}

/** ¿Es un resto de ruina sobre el suelo (fase 8b)? */
const isResto = (mat: number) => (mat >= Mat.Tiestos && mat <= Mat.Ceniza) || mat === Mat.Garras;

/**
 * Restos de una ruina (fase 8b) sobre el suelo: se leen por la forma, no solo por el tono (docs/experiencia/visual.md):
 * tiestos en esquirlas, escoria en grumos, pesas en anillos, muescas en un palo rayado, huesos en barras, la tumba en
 * losa y el hogar en un círculo de piedras con ceniza.
 */
function paintResto(sp: Sprite, mat: number, variant: number, size: number): void {
  const c = MATERIAL_TINT[mat] ?? hex("#888888");
  const dark = scale(c, 0.6);
  const light = scale(c, 1.25);
  const rand = rng(hash4(mat, variant, 81));
  const at = (k: number) => Math.max(1, Math.min(size - 3, Math.floor(rand() * (size - 3)) + k));
  const s3 = Math.max(2, Math.round(size / 6));
  switch (mat) {
    case Mat.Tiestos:
    case Mat.Escoria:
      for (let n = 0; n < 4; n++) {
        const x = at(0), y = at(0);
        sp.rect(x, y, s3, Math.max(1, s3 - 1), n % 2 ? dark : c);
        sp.set(x, y, light);
      }
      break;
    case Mat.Pesas:
      for (let n = 0; n < 3; n++) {
        const x = at(0), y = at(0);
        sp.rect(x, y, s3 + 1, s3 + 1, c);
        sp.set(x + 1, y + 1, dark);
      }
      break;
    case Mat.Muescas: {
      const y = Math.floor(size / 2);
      sp.rect(1, y, size - 2, 2, c);
      for (let x = 2; x < size - 2; x += 2) sp.set(x, y, dark);
      break;
    }
    case Mat.Huesos:
      for (let n = 0; n < 2; n++) {
        const x = at(0), y = at(0);
        sp.rect(x, y, Math.min(size - x - 1, s3 * 2), 1, c);
        sp.set(x, y - 1 < 0 ? y : y - 1, light);
      }
      break;
    case Mat.Garras: {
      // Tres surcos en diagonal (las garras) y un hueso largo.
      for (let n = 0; n < 3; n++) for (let k = 1; k < size - 2; k++) if (k + n * 2 < size - 1) sp.set(k + n * 2, k, dark);
      sp.rect(1, size - 3, size - 2, 1, light);
      break;
    }
    case Mat.Tumba: {
      const m = Math.floor(size / 4);
      sp.rect(m, m, size - 2 * m, size - 2 * m, c);
      sp.rect(m, m, size - 2 * m, 1, light);
      sp.rect(m, size - m - 1, size - 2 * m, 1, dark);
      break;
    }
    default: {
      // Hogar frío: anillo de piedras y ceniza en medio.
      const m = Math.floor(size / 4);
      sp.rect(m, m, size - 2 * m, size - 2 * m, c);
      for (let k = m; k < size - m; k += 2) {
        sp.set(k, m, dark);
        sp.set(k, size - m - 1, dark);
        sp.set(m, k, dark);
        sp.set(size - m - 1, k, dark);
      }
    }
  }
}

/** Color plano de un material (para minimapas y la vista lejana); null si no tiene. */
export function materialColor(mat: number): RGB | null {
  return MATERIAL_TINT[mat] ?? null;
}
