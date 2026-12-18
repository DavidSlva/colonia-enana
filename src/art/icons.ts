/**
 * Íconos de 9×9 (dibujo de 7×7 + contorno) y marcas de designación del tamaño de una casilla.
 * Regla de accesibilidad: cada estado tiene forma propia; el color solo refuerza.
 */
import { type RGB, hex, mix, scale } from "./color";
import { OUTLINE, UI, METAL, WOOD } from "./palette";
import { Sprite } from "./sprite";

export const ICON_SIZE = 9;

type IconDef = { rows: readonly string[]; colors: Record<string, RGB> };

const c = hex;
const ICONS = {
  dig: { rows: [".IIIII.", "I..W..I", "...W...", "...W...", "...W...", "...W...", "...W..."], colors: { I: METAL, W: WOOD } },
  stair: { rows: [".....AA", ".....AA", "...AAAA", "...AAAA", ".AAAAAA", ".AAAAAA", "AAAAAAA"], colors: { A: c(UI.markStair) } },
  farm: { rows: ["GG...GG", "GGG.GGG", ".GGGGG.", "...G...", "...G...", ".DDDDD.", "DDDDDDD"], colors: { G: c(UI.markFarm), D: c("#8a5a32") } },
  sleep: { rows: ["ZZZZZ..", "...Z...", "..Z....", "ZZZZZ..", "....zzz", ".....z.", "....zzz"], colors: { Z: c("#cfe0ff"), z: c("#9db8e8") } },
  eat: { rows: ["..RRR..", ".RRWRR.", "RRRRRRR", "..SSS..", "..SSS..", "..SSS..", "......."], colors: { R: c("#e0533d"), W: c("#fff4e0"), S: c("#e8dcc8") } },
  alert: { rows: ["..XXX..", "..XXX..", "..XXX..", "..XXX..", ".......", "..XXX..", "..XXX.."], colors: { X: c(UI.danger) } },
  drafted: { rows: ["MMMMMMM", "MXXXXXM", "MXXXXXM", "MXXXXXM", ".MXXXM.", "..MXM..", "...M..."], colors: { M: METAL, X: c(UI.danger) } },
  moodGood: { rows: [".FFFFF.", "FFFFFFF", "FDFFFDF", "FFFFFFF", "FDFFFDF", "FFDDDFF", ".FFFFF."], colors: { F: c(UI.moodGood), D: OUTLINE } },
  moodOk: { rows: [".FFFFF.", "FFFFFFF", "FDFFFDF", "FFFFFFF", "FFFFFFF", "FDDDDDF", ".FFFFF."], colors: { F: c(UI.moodOk), D: OUTLINE } },
  moodLow: { rows: [".FFFFF.", "FFFFFFF", "FDFFFDF", "FFFFFFF", "FFDDDFF", "FDFFFDF", ".FFFFF."], colors: { F: c(UI.moodLow), D: OUTLINE } },
  moodBad: { rows: [".FFFFF.", "FDFFFDF", "FFDFDFF", "FFFFFFF", "FFDDDFF", "FDFFFDF", ".FFFFF."], colors: { F: c(UI.moodBad), D: OUTLINE } },
  up: { rows: ["...A...", "..AAA..", ".AAAAA.", "AAAAAAA", "..AAA..", "..AAA..", "..AAA.."], colors: { A: c("#f2e3c6") } },
  down: { rows: ["..AAA..", "..AAA..", "..AAA..", "AAAAAAA", ".AAAAA.", "..AAA..", "...A..."], colors: { A: c("#f2e3c6") } },
  // Mira de caza (animal marcado): anillo con cruz, forma propia (no solo color).
  hunt: { rows: ["...X...", ".XXXXX.", ".X.X.X.", "XXX.XXX", ".X.X.X.", ".XXXXX.", "...X..."], colors: { X: c("#fff4c2") } },
  hungry: { rows: ["..s.s..", ".s.s...", ".......", "BBBBBBB", "BbbbbbB", ".BBBBB.", "..BBB.."], colors: { B: c(UI.warn), b: c("#7a4a1a"), s: c("#c4b296") } },
} satisfies Record<string, IconDef>;

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

/** Ícono con contorno oscuro (se lee sobre cualquier terreno). */
export function iconSprite(name: IconName): Sprite {
  const def: IconDef = ICONS[name];
  const sp = new Sprite(ICON_SIZE, ICON_SIZE);
  def.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = def.colors[row[x]];
      if (col) sp.set(x + 1, y + 1, col);
    }
  });
  sp.outline(OUTLINE);
  return sp;
}

/** Ícono de ánimo para un valor de ánimo (−100..100): cara + color. */
export function moodIcon(mood: number): IconName {
  return mood >= 30 ? "moodGood" : mood >= 0 ? "moodOk" : mood >= -30 ? "moodLow" : "moodBad";
}

export type MarkName = "dig" | "stair" | "farm" | "select" | "grid";
export const MARK_NAMES: MarkName[] = ["dig", "stair", "farm", "select", "grid"];

/**
 * Marca de designación del tamaño de una casilla: patrón translúcido propio + esquinas.
 * Excavar = rayado diagonal amarillo; escalera = peldaños celestes; huerto = puntos verdes en hileras;
 * selección = esquinas claras; grilla = líneas tenues (modo construir).
 */
export function markSprite(name: MarkName, size: number): Sprite {
  const sp = new Sprite(size, size);
  if (name === "grid") {
    for (let i = 0; i < size; i++) { sp.set(i, 0, [255, 244, 194], 36); sp.set(0, i, [255, 244, 194], 36); }
    return sp;
  }
  const col = hex(name === "dig" ? UI.markDig : name === "stair" ? UI.markStair : name === "farm" ? UI.markFarm : UI.select);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const on = name === "dig" ? (x + y) % 4 === 0 : name === "stair" ? y % 4 === 1 && x > 1 && x < size - 2 : name === "farm" ? x % 3 === 1 && y % 3 === 1 : false;
      if (on) sp.set(x, y, col, 170);
    }
  // Esquinas en L con borde oscuro interior para que se lean sobre suelo claro u oscuro.
  const L = Math.max(3, Math.round(size / 3));
  const dark = scale(mix(col, OUTLINE, 0.6), 0.6);
  const corner = (cx: number, cy: number, dx: number, dy: number) => {
    for (let i = 0; i < L; i++) {
      sp.set(cx + dx * i, cy, col);
      sp.set(cx, cy + dy * i, col);
      if (i > 0) { sp.set(cx + dx * i, cy + dy, dark); sp.set(cx + dx, cy + dy * i, dark); }
    }
  };
  corner(0, 0, 1, 1);
  corner(size - 1, 0, -1, 1);
  corner(0, size - 1, 1, -1);
  corner(size - 1, size - 1, -1, -1);
  return sp;
}
