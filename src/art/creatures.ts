/**
 * Animales de la Era de la Piedra Viva (src/core/systems/fauna.ts), en pixel art de 12×12 (dibujo de 10×10 + contorno),
 * dos cuadros de paso. Regla de docs/experiencia/visual.md: silueta propia para cada especie y contorno oscuro para
 * que se lean sobre cualquier terreno; el color solo refuerza. Las fieras llevan ojos rojos (además de su forma).
 *
 * Uso: const sp = creatureSprite(species, frame); el índice de especie es el de SPECIES.
 */
import { type RGB, hex } from "./color";
import { OUTLINE } from "./palette";
import { Sprite } from "./sprite";

export const CREATURE_SIZE = 12;

type CreatureDef = { frames: readonly (readonly string[])[]; colors: Record<string, RGB> };

const c = hex;
const EYE_WILD = c("#ff4a3a");
const EYE = c("#1b1712");

/** Por índice de especie (mismo orden que SPECIES en fauna.ts). */
const CREATURES: readonly CreatureDef[] = [
  // corzuelo: patas largas y cuello alto, pardo con vientre claro
  {
    frames: [
      ["........hh", ".......HHe", ".......HH.", "BBBBBBBBB.", "BBBBBBBBB.", "bbbbbbbb..", ".L.L..L.L.", ".L.L..L.L.", ".L.L..L.L.", ".........."],
      ["........hh", ".......HHe", ".......HH.", "BBBBBBBBB.", "BBBBBBBBB.", "bbbbbbbb..", "..L.L.L.L.", ".L..L..LL.", "L...L.L..L", ".........."],
    ],
    colors: { B: c("#9a6a3e"), b: c("#d8b88a"), H: c("#9a6a3e"), h: c("#e8dcc8"), L: c("#5e3e22"), e: EYE },
  },
  // hozador: bajo y redondo, hocico duro
  {
    frames: [
      [".........", "..........", "..........", "...BBBBB..", "..BBBBBBB.", ".BBBBBBBSS", ".BBBBBBBeS", "..bbbbbb..", "..L.L.L.L.", ".........."],
      [".........", "..........", "..........", "...BBBBB..", "..BBBBBBB.", ".BBBBBBBSS", ".BBBBBBBeS", "..bbbbbb..", ".L.L..L.L.", ".........."],
    ],
    colors: { B: c("#8a7a6e"), b: c("#b8a898"), S: c("#d8c8b0"), L: c("#4f4843"), e: EYE },
  },
  // garrón: fiera gris de lomo erizado, cola baja y ojos rojos
  {
    frames: [
      ["..........", ".F.F.F....", "FFFFFFFFHH", "GGGGGGGGHe", "GGGGGGGGTT", "gGGGGGGG..", "g.L.L.L.L.", "..L.L.L.L.", "..W....W..", ".........."],
      ["..........", ".F.F.F....", "FFFFFFFFHH", "GGGGGGGGHe", "GGGGGGGGTT", "gGGGGGGG..", "g..L.L.LL.", ".L...L...L", ".W.....W..", ".........."],
    ],
    colors: { F: c("#4f4f58"), G: c("#7d7d88"), g: c("#5e5e68"), H: c("#7d7d88"), T: c("#f2e3c6"), L: c("#3a3a42"), W: c("#c4c4cc"), e: EYE_WILD },
  },
  // tragaluz: reptador pálido, cuerpo largo y patas cortas, ojos rojos grandes
  {
    frames: [
      ["..........", "..........", "..........", "P.P.P.P...", "PPPPPPPPee", "pPPPPPPPPP", "pppppppp..", "L.L.L.L...", "..........", ".........."],
      ["..........", "..........", "..........", ".P.P.P.P..", "PPPPPPPPee", "pPPPPPPPPP", "pppppppp..", ".L.L.L.L..", "..........", ".........."],
    ],
    colors: { P: c("#d8d0e0"), p: c("#a8a0b8"), L: c("#7a7088"), e: EYE_WILD },
  },
  // lanudo (fase 4, tundra y montaña): cuerpo de lana grande y claro, cabeza oscura con cuernos
  {
    frames: [
      ["..........", "........hh", ".WWWWWW.HH", "WWWWWWWWHe", "WWWWWWWWHH", "WWWWWWWW..", "wwwwwwww..", ".L.L..L.L.", ".L.L..L.L.", ".........."],
      ["..........", "........hh", ".WWWWWW.HH", "WWWWWWWWHe", "WWWWWWWWHH", "WWWWWWWW..", "wwwwwwww..", "..L.L.L.L.", ".L..L..L..", ".........."],
    ],
    colors: { W: c("#d6c6a6"), w: c("#a08c6c"), H: c("#5a4a3a"), h: c("#efe4cf"), L: c("#3e3228"), e: EYE },
  },
  // saltarena (fase 4, desierto): chico, orejas largas y patas de atrás largas
  {
    frames: [
      ["..........", "..........", ".......EE.", ".......EE.", "......HHHe", "..BBBBBHH.", ".BBBBBBB..", "..bbbbb...", "..L...LL..", ".L....L.L."],
      ["..........", ".......EE.", ".......EE.", "......HHHe", "..BBBBBHH.", ".BBBBBBB..", "..bbbbb...", "...L..L...", "..L....L..", ".........."],
    ],
    colors: { B: c("#d9b26a"), b: c("#f0dcb0"), H: c("#d9b26a"), E: c("#b0804a"), L: c("#8a6a3a"), e: EYE },
  },
  // ojoverde (fase 4, selva y pantano): fiera manchada y baja, dientes claros y ojos rojos
  {
    frames: [
      ["..........", "..........", "........HH", "SBSBBSBBHe", "BBBSBBBBTT", "BSBBBSBB..", "b.L.L.L.L.", "..L.L.L.L.", "..........", ".........."],
      ["..........", "..........", "........HH", "SBSBBSBBHe", "BBBSBBBBTT", "BSBBBSBB..", "b..L.L.LL.", ".L...L...L", "..........", ".........."],
    ],
    colors: { B: c("#6f7f3c"), S: c("#343c1c"), H: c("#6f7f3c"), T: c("#f2e3c6"), b: c("#4a5428"), L: c("#2e3418"), e: EYE_WILD },
  },
  // trotahongo (fase 4, cavernas): pálido y ciego, con un sombrero de hongo en el lomo
  {
    frames: [
      ["..........", "..........", "...CCCCC..", "..CcCCcCC.", "..PPPPPPPP", ".PPPPPPPPS", ".pppppppp.", "..L.L.L.L.", "..L.L.L.L.", ".........."],
      ["..........", "..........", "...CCCCC..", "..CcCCcCC.", "..PPPPPPPP", ".PPPPPPPPS", ".pppppppp.", ".L.L..L.L.", ".L..L..L..", ".........."],
    ],
    colors: { C: c("#b85a3a"), c: c("#f0e0d0"), P: c("#d8c8b8"), p: c("#a89888"), S: c("#e8b0a0"), L: c("#6a5a50") },
  },
];

export const CREATURE_KINDS = CREATURES.length;

/** Sprite de un animal (`frame` par o impar alterna el paso). Especie fuera de rango: silueta gris genérica. */
export function creatureSprite(species: number, frame = 0): Sprite {
  const def = CREATURES[species] ?? CREATURES[1];
  const rows = def.frames[frame & 1] ?? def.frames[0];
  const sp = new Sprite(CREATURE_SIZE, CREATURE_SIZE);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = def.colors[row[x]];
      if (col) sp.set(x + 1, y + 1, col);
    }
  });
  sp.outline(OUTLINE);
  return sp;
}
