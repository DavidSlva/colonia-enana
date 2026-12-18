/**
 * Arte del mapa del mundo (fase 4, MUNDO-01/02): una tesela de 8×8 por bioma y agua, y los íconos del mapa
 * (clan, clan belicoso, clan disperso, la colonia y el campamento de visitantes).
 *
 * Regla de visual.md: cada bioma se reconoce por su FORMA (árboles en punta, matas en V, rayas de nieve, dunas,
 * juncos, picos con nieve, copas redondas, olas) y no solo por el color; la prueba en gris está en world.test.ts.
 * La altura del mundo se ve en el valor: tres bandas de brillo (bajo, medio, alto).
 */
import { type RGB, hex, scale } from "./color";
import { OUTLINE, UI, WOOD } from "./palette";
import { Sprite } from "./sprite";
import { createCanvas, type AnyCanvas, type Rect } from "./atlas";

/** Lado de una tesela del mundo, en píxeles de arte. */
export const WORLD_CELL = 8;
/** Tipos de tesela: los 7 biomas (mismos ids que Biome en src/core/world/site.ts), el mar y el lago. */
export const WorldKind = { Bosque: 0, Pradera: 1, Tundra: 2, Desierto: 3, Pantano: 4, Montaña: 5, Selva: 6, Mar: 7, Lago: 8 } as const;
export type WorldKind = (typeof WorldKind)[keyof typeof WorldKind];
export const WORLD_KINDS = 9;
export const WORLD_VARIANTS = 2;
/** Bandas de altura (bajo, medio, alto) y su brillo. */
export const WORLD_BANDS = 3;
const BAND_K = [0.84, 1, 1.16];

type Def = { base: RGB; rows: readonly string[]; colors: Record<string, RGB> };

const c = hex;
/** Patrones de 8×8: '.' es el color de base. */
const DEFS: readonly Def[] = [
  // Bosque: pinos en punta con tronco.
  {
    base: c("#4a6a34"),
    rows: ["........", "...T....", "..TTT...", ".TTTTT..", "..TTT...", ".TTTTT..", "...w....", "........"],
    colors: { T: c("#1f3a18"), w: WOOD },
  },
  // Pradera: matas en V, claras.
  {
    base: c("#94aa52"),
    rows: ["........", ".g.g....", "..g.....", "........", "....g.g.", ".....g..", "........", "........"],
    colors: { g: c("#5a742a") },
  },
  // Tundra: rayas de nieve sobre musgo pálido.
  {
    base: c("#c4ccc8"),
    rows: ["........", ".sss....", "........", "....sss.", "........", ".m......", "......m.", "........"],
    colors: { s: c("#f4f8fa"), m: c("#7f8f84") },
  },
  // Desierto: dunas en arco.
  {
    base: c("#d6b46a"),
    rows: ["........", "..hhh...", ".d...d..", "........", ".....hhh", "....d...", "........", "........"],
    colors: { h: c("#f0d89c"), d: c("#a8823e") },
  },
  // Pantano: charcos y juncos verticales.
  {
    base: c("#566238"),
    rows: ["........", ".r...r..", ".r.r.r..", ".wwww...", "........", "....r...", "...wwww.", "........"],
    colors: { r: c("#25301a"), w: c("#3f6a72") },
  },
  // Montaña: pico con nieve, cara clara al oeste (la luz viene de arriba a la izquierda).
  {
    base: c("#7a746c"),
    rows: ["........", "...S....", "..SSS...", "..LDD...", ".LLDDD..", ".LLLDDD.", "LLLLDDDD", "........"],
    colors: { S: c("#f2f2ee"), L: c("#aaa49a"), D: c("#55504a") },
  },
  // Selva: copas redondas, densas.
  {
    base: c("#2c5a26"),
    rows: [".LL..LL.", "LLLLLLLL", "LDDLLDDL", ".DD..DD.", "...LL...", "..LLLL..", "..LDDL..", "...DD..."],
    colors: { L: c("#4f9a3a"), D: c("#173c14") },
  },
  // Mar: olas.
  {
    base: c("#1f4268"),
    rows: ["........", ".ww.....", "w..w....", "........", "....ww..", "...w..w.", "........", "........"],
    colors: { w: c("#4f7eaa") },
  },
  // Lago: ondas cortas, agua más clara.
  {
    base: c("#3a74a2"),
    rows: ["........", "........", "..www...", "........", "........", ".....ww.", "........", "........"],
    colors: { w: c("#8cc0e2") },
  },
];

/** Tesela de 8×8 de un tipo, variante (0 o 1: espejada) y banda de altura (0 bajo … 2 alto). */
export function worldCellSprite(kind: number, variant = 0, band = 1): Sprite {
  const def = DEFS[kind] ?? DEFS[0];
  const k = BAND_K[Math.max(0, Math.min(WORLD_BANDS - 1, band))];
  const sp = new Sprite(WORLD_CELL, WORLD_CELL);
  sp.fill(scale(def.base, k));
  def.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = def.colors[row[x]];
      if (col) sp.set(x, y, scale(col, k));
    }
  });
  return variant & 1 ? sp.flipX() : sp;
}

/** Color plano de un tipo (leyenda y zoom muy lejano). */
export function worldKindColor(kind: number): RGB {
  return (DEFS[kind] ?? DEFS[0]).base;
}

export interface WorldTiles {
  canvas: AnyCanvas;
  /** Lado de cada tesela en píxeles del lienzo. */
  size: number;
  rect(kind: number, variant: number, band: number): Rect;
}

/**
 * Hoja de teselas a `size` píxeles de dispositivo por celda (vecino más cercano desde el dibujo de 8×8): todas las
 * celdas iguales miden lo mismo, así no hay columnas más anchas que otras (visual.md, V3).
 */
export function buildWorldTiles(size: number): WorldTiles {
  size = Math.max(1, Math.floor(size));
  const cols = WORLD_VARIANTS * WORLD_BANDS;
  const canvas = createCanvas(cols * size, WORLD_KINDS * size);
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const img = ctx.createImageData(cols * size, WORLD_KINDS * size);
  const out = new Uint32Array(img.data.buffer);
  const W = cols * size;
  for (let k = 0; k < WORLD_KINDS; k++)
    for (let v = 0; v < WORLD_VARIANTS; v++)
      for (let b = 0; b < WORLD_BANDS; b++) {
        const sp = worldCellSprite(k, v, b);
        const ox = (v * WORLD_BANDS + b) * size;
        const oy = k * size;
        for (let y = 0; y < size; y++) {
          const sy = Math.floor((y * WORLD_CELL) / size);
          for (let x = 0; x < size; x++) out[(oy + y) * W + ox + x] = sp.px[sy * WORLD_CELL + Math.floor((x * WORLD_CELL) / size)];
        }
      }
  ctx.putImageData(img, 0, 0);
  return {
    canvas,
    size,
    rect: (kind, variant, band) => ({ x: ((variant % WORLD_VARIANTS) * WORLD_BANDS + band) * size, y: kind * size, w: size, h: size }),
  };
}

// --- Íconos del mapa del mundo (9×9 con contorno, como los de icons.ts) ---

export type WorldIconName = "clan" | "fort" | "ruin" | "colony" | "camp";
export const WORLD_ICON_SIZE = 9;

const ICON_ROWS: Record<WorldIconName, readonly string[]> = {
  // Clan en paz: casa con techo a dos aguas.
  clan: ["...R...", "..RRR..", ".RRRRR.", "RRRRRRR", ".WWWWW.", ".WWDWW.", ".WWDWW."],
  // Clan belicoso: torre con almenas (otra silueta, no solo otro color).
  fort: ["W.W.W.W", "WWWWWWW", ".WRWRW.", ".WWWWW.", ".WWWWW.", ".WWDWW.", ".WWDWW."],
  // Clan disperso: muro roto.
  ruin: [".......", ".......", "W......", "W...W..", "WW..W.W", "WWW.WWW", "WWWWWWW"],
  // La colonia: puerta en la roca con bandera.
  colony: ["...PFF.", "...PF..", "...P...", "..GGG..", ".GGGGG.", "GGDDDGG", "GGDDDGG"],
  // Campamento de visitantes: tienda.
  camp: ["...T...", "..TTT..", "..TDT..", ".TTDTT.", ".TDDDT.", "TTDDDTT", "......."],
};

/** Ícono del mapa del mundo. `roof`: color del techo o de las almenas (la relación con la colonia, en la partida). */
export function worldIconSprite(name: WorldIconName, roof: RGB = c("#c4b296")): Sprite {
  const colors: Record<string, RGB> = {
    R: roof,
    W: name === "ruin" ? c("#8a8278") : c("#eadcbc"),
    D: c("#2a2018"),
    G: c("#b8a890"),
    P: WOOD,
    F: c(UI.accent),
    T: c("#d9a35a"),
  };
  const sp = new Sprite(WORLD_ICON_SIZE, WORLD_ICON_SIZE);
  ICON_ROWS[name].forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = colors[row[x]];
      if (col) sp.set(x + 1, y + 1, col);
    }
  });
  sp.outline(OUTLINE);
  return sp;
}
