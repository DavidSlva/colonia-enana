/**
 * Enanos de 12×12 píxeles, compuestos por capas: cuerpo (según la pose) → barba → sombrero → herramienta → contorno.
 * La identidad de cada enano sale de su semilla (color y forma del sombrero, barba, túnica, piel) y es estable.
 * Plantillas de píxeles dibujadas a mano para este juego (arte propio).
 */
import { Activity } from "../core/agents";
import { type RGB, gray, hex, mix, scale } from "./color";
import { HAIR_COLORS, HAT_COLORS, METAL, OUTLINE, SKIN_COLORS, TUNIC_COLORS, WOOD } from "./palette";
import { Sprite, hash4, rng } from "./sprite";

export const DWARF_SIZE = 12;

export const enum HatStyle { Hood = 0, Cap = 1, Bare = 2 }
export const enum BeardStyle { Long = 0, Short = 1, Forked = 2, Braids = 3 }

export interface DwarfLook {
  hat: RGB;
  hatStyle: HatStyle;
  tunic: RGB;
  hair: RGB;
  skin: RGB;
  beard: BeardStyle;
}

/** Rasgos visuales de una persona a partir de su semilla (por ejemplo, su id o nameId). */
export function dwarfLook(seed: number): DwarfLook {
  const r = rng(hash4(seed, 0x5eed, 3));
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  return {
    hat: pick(HAT_COLORS),
    hatStyle: pick([HatStyle.Hood, HatStyle.Hood, HatStyle.Cap, HatStyle.Bare]),
    tunic: pick(TUNIC_COLORS),
    hair: pick(HAIR_COLORS),
    skin: pick(SKIN_COLORS),
    beard: pick([BeardStyle.Long, BeardStyle.Long, BeardStyle.Short, BeardStyle.Forked, BeardStyle.Braids]),
  };
}

type Template = readonly string[];

// Cuerpos por pose. S piel, T túnica, t túnica en sombra, L cinturón, P botas, E ojos.
const BODY_IDLE: Template = [
  "............",
  "............",
  "............",
  "....SSSS....",
  "...SESSES...",
  "...SSSSSS...",
  "..TTSSSSTT..",
  "..TTTTTTTT..",
  ".STtTTTTtTS.",
  "..TLLLLLLT..",
  "...PP..PP...",
  "............",
];
const BODY_WALK_A: Template = [
  ...BODY_IDLE.slice(0, 7),
  ".STTTTTTTT..",
  "..TtTTTTtTS.",
  "..TLLLLLLT..",
  "..PP....PP..",
  "............",
];
const BODY_WALK_B: Template = [
  ...BODY_IDLE.slice(0, 7),
  "..TTTTTTTTS.",
  ".STtTTTTtT..",
  "..TLLLLLLT..",
  "....PPPP....",
  "............",
];
const BODY_WORK_A: Template = [
  ...BODY_IDLE.slice(0, 6),
  "..TTSSSSTTS.",
  "..TTTTTTTTT.",
  ".STtTTTTtT..",
  "..TLLLLLLT..",
  "...PP..PP...",
  "............",
];
const BODY_EAT_A: Template = [
  ...BODY_IDLE.slice(0, 7),
  "..TTTSSTTT..",
  "..TtTTTTtT..",
  "..TLLLLLLT..",
  "...PP..PP...",
  "............",
];
const BODY_EAT_B: Template = [
  ...BODY_IDLE.slice(0, 6),
  "..TTSSSSTT..",
  "..TTTTTSST..",
  "..TtTTTTtT..",
  "..TLLLLLLT..",
  "...PP..PP...",
  "............",
];

// Niños (F3-VIDA-02): silueta de 7 píxeles de alto en vez de 11, cabeza grande, sin barba y con un gorrito
// del color de su sombrero (la identidad se conserva). Se distinguen por forma, no por color: se leen en gris.
// H gorro, h gorro en sombra, B pelo; el resto como los adultos.
const CHILD_IDLE: Template = [
  "............",
  "............",
  "............",
  "............",
  "............",
  "....hHHh....",
  "...BSSSSB...",
  "...SESSES...",
  "...STTTTS...",
  "....TLLT....",
  "....P..P....",
  "............",
];
const CHILD_WALK_A: Template = [...CHILD_IDLE.slice(0, 8), "..STTTTT....", "....TLLTS...", "...P....P...", "............"];
const CHILD_WALK_B: Template = [...CHILD_IDLE.slice(0, 8), "....TTTTTS..", "...STLLT....", ".....PP.....", "............"];
// Juega o recolecta: brazos arriba.
const CHILD_WORK_A: Template = [
  "............",
  "............",
  "............",
  "............",
  "............",
  "..S.hHHh.S..",
  "..SBSSSSBS..",
  "...SESSES...",
  "....TTTT....",
  "....TLLT....",
  "....P..P....",
  "............",
];
const CHILD_EAT: Template = [...CHILD_IDLE.slice(0, 8), "...TTSSTT...", "....TLLT....", "....P..P....", "............"];
/** Canas de los ancianos: el pelo y la barba se aclaran hacia un gris cálido (forma igual, valor más claro). */
const GRAY_HAIR: RGB = hex("#d9d4c8");

// Barbas (B pelo, b pelo en sombra, S piel de la nariz).
const BEARDS: Record<BeardStyle, Template> = {
  [BeardStyle.Long]: ["", "", "", "", "", "...BBSSBB...", "...BBBBBB...", "....BbbB....", ".....BB....."],
  [BeardStyle.Short]: ["", "", "", "", "", "...BBSSBB...", "....BbbB...."],
  [BeardStyle.Forked]: ["", "", "", "", "", "...BBSSBB...", "...BBBBBB...", "...Bb..bB...", "...b....b..."],
  [BeardStyle.Braids]: ["", "", "", "", "..B......B..", "..B......B..", "..b......b.."],
};

// Sombreros (H color, h sombra, k brillo, B pelo, M metal, m metal claro).
const HATS: Record<HatStyle, Template> = {
  [HatStyle.Hood]: [".......HH...", "....kHHH....", "...kHHHHH...", "..hHHHHHHh.."],
  [HatStyle.Cap]: ["", "....kHHH....", "...kHHHHHH..", "..hhhhhhhh.."],
  [HatStyle.Bare]: ["", "", "....BBBB....", "...BBBBBB..."],
};
const HELMET: Template = ["", "....mMMM....", "...mMMMMM...", "..MMMMMMMM..", ".....MM....."];
const SHIELD: Template = ["", "", "", "", "", "", "MMM", "MXM", "MXM", ".M."];

interface ToolPx { x: number; y: number; c: "W" | "I" | "G" | "F" }
const PICK_UP: ToolPx[] = [
  { x: 10, y: 5, c: "W" }, { x: 10, y: 4, c: "W" }, { x: 10, y: 3, c: "W" },
  { x: 8, y: 3, c: "I" }, { x: 9, y: 2, c: "I" }, { x: 10, y: 2, c: "I" }, { x: 11, y: 3, c: "I" },
];
const PICK_DOWN: ToolPx[] = [{ x: 11, y: 9, c: "W" }, { x: 10, y: 10, c: "I" }, { x: 11, y: 10, c: "I" }, { x: 11, y: 11, c: "I" }];
const MUG_LOW: ToolPx[] = [{ x: 5, y: 6, c: "G" }, { x: 6, y: 6, c: "G" }, { x: 5, y: 5, c: "F" }, { x: 6, y: 5, c: "F" }];
const MUG_SIP: ToolPx[] = [{ x: 6, y: 5, c: "G" }, { x: 7, y: 5, c: "G" }, { x: 7, y: 4, c: "F" }];

const EYE: RGB = hex("#2a1a14");
const BELT: RGB = hex("#3a2a1c");
const BOOTS: RGB = hex("#2a211b");
const MUG: RGB = hex("#c08a4a");
const FOAM: RGB = hex("#f4ecd8");
const PILLOW: RGB = hex("#e8dcc4");

// Durmiendo (cabeza a la derecha). K borde de la manta, B manta, b sombra, P almohada, D barba, S cara, H gorro.
const SLEEP: Template = [
  "............",
  "............",
  "............",
  "............",
  "........PPP.",
  ".KKKKKKKPHHH",
  ".BBBBBBDSSHH",
  ".BBBBBBDSSHH",
  ".BBBBBBBPHH.",
  ".bbbbbbbPPP.",
  "............",
  "............",
];
// Acurrucado en la piedra (fase 6e): de lado, rodillas al pecho, sin manta ni almohada, la túnica tapando y un tono
// más oscuro. Más corto y más alto que el que duerme en jergón (9 × 5 contra 11 × 6) y sin el blanco de la almohada;
// distinto del muerto (brazos abiertos, gris). T túnica, t túnica en sombra, S cara, D barba, H gorro, P botas.
const CURLED: Template = [
  "............",
  "............",
  "............",
  "............",
  "............",
  "............",
  "....tTTT.HH.",
  "...tTTTTTSHH",
  "...tTTTTDSS.",
  "...ttTTTTPP.",
  "....tttt....",
  "............",
];
// Muerto: tendido, brazos abiertos.
const DEAD: Template = [
  "............",
  "............",
  "............",
  "............",
  ".....S...HH.",
  ".PPLTTTTDSSH",
  ".PPLTTTTDSSH",
  ".PPLTTTTDSSH",
  ".....S...HH.",
  "............",
  "............",
  "............",
];

function stamp(sp: Sprite, t: Template, colors: Record<string, RGB | undefined>, dx = 0, dy = 0): void {
  for (let y = 0; y < t.length; y++)
    for (let x = 0; x < t[y].length; x++) {
      const c = colors[t[y][x]];
      if (c) sp.set(x + dx, y + dy, c);
    }
}

// ------------------------------------------------------------------------------------------------
// Lo que llevan en la mano (fase 6e, cimiento 19: "lo que se sabe se ve"). La herramienta sale del trabajo que
// hacen y de lo que sabe cada persona (src/client/hand.ts); aquí solo se dibuja. Arte propio.

/**
 * Qué lleva un enano en la mano. 0 = sin dato (la hoja base, como antes). Desde la 6g el valor viaja en A_GEAR (6 bits
 * de mano, ver `gearKey`), con el tinte, el brillo y la mella de la pieza.
 */
export const enum Hand {
  None = 0,
  /** Sin herramienta: excava o pesca a mano (polvo en el suelo). */
  Bare = 1,
  /** Pico de lasca (Lasca y filo: tiene una herramienta de piedra tallada). */
  PickStone = 2,
  /** Pico de piedra pulida (Piedra pulida): cabeza clara con brillo. */
  PickPolished = 3,
  /** Lanza con punta de piedra (Rastro y lanza, con herramienta). */
  Spear = 4,
  /** Lanza de punta endurecida al fuego (Punta endurecida): punta negra. */
  SpearHard = 5,
  /** Lanza de palo aguzado (sin herramienta de piedra). */
  SpearWood = 6,
  /** Arpón de hueso (Arpón de hueso): punta blanca con púa. */
  Harpoon = 7,
  /** Arpón con cuerda (Arpón de hueso + Cuerda trenzada). */
  HarpoonCord = 8,
  /** Espetón con la comida (Asar en la brasa). */
  Skewer = 9,
  /** Piedra de golpear para tallar (Lasca y filo). */
  Hammer = 10,
  /** Cesto (Ojo para los hongos). */
  Basket = 11,
  /** Haz de tallos secos para el fuego. */
  Stalks = 12,
  /** Palo de cavar (la tumba). */
  DigStick = 13,
  /** Pose de cargar: va inclinado con el bulto de comida cruda a la espalda (rumbo a la brasa). */
  Carry = 14,
  /** Tajada 3: el cazador trae la presa al fuego, cruzada sobre los hombros (patas colgando). */
  CarryPrey = 15,
  /** Tajada 3: de rodillas soplando la brasa al alba (ceniza y una chispa delante). */
  Blow = 16,
  /** Fase 6g: azada (hoja en ángulo recto) para sembrar y escardar. */
  Hoe = 17,
  /** Fase 6g: hoz de lascas (curva) para cosechar. */
  Sickle = 18,
  /** Fase 6g: bola de barro en la mano (la alfarera en la fosa). */
  Clay = 19,
}
export const HAND_COUNT = 20;
/** Nombre de cada mano (para `seVe.sprites` de src/content/saber.ts y la vista previa). Índice = Hand. */
export const HAND_NAMES = [
  "", "a_mano", "pico_lasca", "pico_pulido", "lanza", "lanza_endurecida", "lanza_palo", "arpon", "arpon_cuerda",
  "espeton", "percutor", "cesto", "haz", "palo_cavar", "cargar", "cargar_presa", "soplar", "azada", "hoz", "barro",
] as const;

/**
 * Fase 6g: la clave de la mano completa (A_GEAR de protocol.ts, 15 bits): mano 6 bits, tinte de la cabeza 4 (Tinte de
 * src/content/formas.ts), brillo 2 (0 nada, 1 fino, 2 de maestro, 3 obra), tramo 2 (0 nuevo … 3 por romperse) y
 * remendada 1. La mano sola (sin pieza) es una clave con todo lo demás en 0.
 */
export const gearKey = (hand: number, tinte = 0, brillo = 0, tramo = 0, atada = false): number =>
  (hand & 63) | ((tinte & 15) << 6) | ((brillo & 3) << 10) | ((tramo & 3) << 12) | (atada ? 1 << 14 : 0);
export const gearHand = (k: number): number => k & 63;
export interface GearLook {
  tinte: number;
  brillo: number;
  tramo: number;
  atada: boolean;
}
export const gearLook = (k: number): GearLook => ({ tinte: (k >> 6) & 15, brillo: (k >> 10) & 3, tramo: (k >> 12) & 3, atada: (k & (1 << 14)) !== 0 });

/** Cuadros de una mano en la hoja: picar ×2, caminar ×2, quieto. */
export const HAND_FRAMES = 5;

const STONE: RGB = hex("#8c867c");
const STONE_LIGHT: RGB = hex("#d8d4ca");
const STONE_SHINE: RGB = hex("#fbf8f0");
const WOOD_LIGHT: RGB = hex("#c08a52");
const CHAR: RGB = hex("#241c18");
const EMBER: RGB = hex("#e0582a");
const BONE: RGB = hex("#efe4c8");
const ROPE: RGB = hex("#c9a860");
const MEAT: RGB = hex("#b04a36");
const MEAT_DARK: RGB = hex("#6e2e22");
const SHROOM: RGB = hex("#e0b47a");
const STRAW: RGB = hex("#e2c25a");
const STRAW_DARK: RGB = hex("#9a7a2c");
const DUST: RGB = hex("#a89c8c");
const COOKED: RGB = hex("#c8743a");
const FUR: RGB = hex("#9a7650");
const FUR_DARK: RGB = hex("#4e3a28");

const CLAY: RGB = hex("#a8603e");
const CLAY_DARK: RGB = hex("#6e3a24");
const CRACK: RGB = hex("#1a1414");

const HAND_COLORS: Record<string, RGB> = {
  W: WOOD, w: WOOD_LIGHT, K: STONE, k: STONE_LIGHT, h: STONE_SHINE, C: CHAR, e: EMBER, B: BONE, R: ROPE,
  F: MEAT, f: MEAT_DARK, M: SHROOM, Y: STRAW, y: STRAW_DARK, D: DUST, c: COOKED, U: FUR, u: FUR_DARK,
  A: CLAY, a: CLAY_DARK, x: CRACK, l: STONE_SHINE,
};

/**
 * Fase 6g (ficha §1): tinte de la cabeza por material, [oscuro, claro]. En gris se separan por luminancia en
 * escalones de un cuarto: obsidiana ~15 %, piedra común ~45 %, cuarcita ~70 %, hueso ~85 %. Índice = Tinte.
 */
const TINTES: readonly (readonly [RGB, RGB] | null)[] = [
  null,
  [hex("#1e1a24"), hex("#3c3848")], // obsidiana: casi negra (el reflejo lo pone el brillo o el píxel claro)
  [hex("#b4b2ac"), hex("#d6d4ce")], // cuarcita: gris clara
  [STONE, hex("#aaa398")], // piedra común: gris parda (la de siempre)
  [hex("#6a5a48"), hex("#8e7c66")], // parda (lo malo: arenisca, caliza)
  [hex("#d8ccb0"), BONE], // hueso: crema
  [hex("#c4c0b8"), STONE_LIGHT], // pulida: gris clara con punta blanca
  [STRAW_DARK, STRAW], // fibra
  [CLAY_DARK, CLAY], // barro
];

/** Los caracteres de la cabeza (lo que tiñe el material y se mella). */
const HEAD = "KkhB";

/**
 * Aplica la pieza a la plantilla de la mano: la mella (gastado: la cabeza un píxel más corta; por romperse, además
 * un píxel de grieta), el brillo (fino: un píxel blanco en el filo; de maestro: borde claro) y la vuelta de cuerda
 * en el mango (remendada). `up` = la cabeza apunta arriba (picar arriba, caminar, quieto) o abajo (picar abajo).
 */
function conPieza(t: Template, g: GearLook, up: boolean): Template {
  if (!g.tramo && !g.brillo && !g.atada) return t;
  const cells: string[][] = t.map((r) => r.padEnd(12, ".").split(""));
  const head: [number, number][] = [];
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (HEAD.includes(cells[y][x])) head.push([y, x]);
  if (!head.length) return t;
  // El filo: la celda de la cabeza más lejos de la mano (arriba si apunta arriba), y entre iguales la de más a la izquierda.
  head.sort((a, b) => (up ? a[0] - b[0] : b[0] - a[0]) || a[1] - b[1]);
  let i = 0;
  if (g.tramo >= 2 && head.length > 2) cells[head[i][0]][head[i++][1]] = ".";
  if (g.tramo >= 3 && head.length > i + 1) cells[head[i + 1][0]][head[i + 1][1]] = "x";
  if (g.brillo >= 1 && i < head.length) cells[head[i][0]][head[i][1]] = "h";
  if (g.brillo >= 2) {
    // Borde claro: las celdas de la cabeza con un vacío a la izquierda.
    for (const [y, x] of head) if (cells[y][x] !== "." && cells[y][x] !== "x" && (x === 0 || cells[y][x - 1] === ".")) cells[y][x] = "l";
  }
  if (g.atada) {
    // La vuelta de cuerda: el primer pedazo de mango junto a la cabeza.
    let best: [number, number] | null = null;
    for (let y = 0; y < 12; y++)
      for (let x = 0; x < 12; x++) {
        if (cells[y][x] !== "W") continue;
        let d = 99;
        for (const [hy, hx] of head) d = Math.min(d, Math.abs(hy - y) + Math.abs(hx - x));
        if (!best || d < best[0]) best = [d, y * 12 + x];
      }
    if (best) cells[Math.floor(best[1] / 12)][best[1] % 12] = "R";
  }
  return cells.map((r) => r.join(""));
}

/** Plantillas de 12 filas por mano: [arriba (picar 0), abajo (picar 1), en la mano al caminar o quieto]. */
type HandSet = readonly [Template, Template, Template];
const rows = (r: Record<number, string>): Template => Array.from({ length: 12 }, (_, i) => r[i] ?? "");
/**
 * Lanza vertical en x = 11. `tip` son las 3 filas de la punta, de arriba abajo, como ternas [x9, x10, x11] ("." =
 * nada); el asta sigue hasta abajo. Arriba al picar (estocada alta), abajo en el cuadro 1. `drop` acorta el asta por
 * arriba (la lanza de palo es más corta).
 *
 * REV6A-08: a 24 px y en gris, cada mano se distingue por la forma y no por el color: la lanza de lasca tiene la punta
 * ancha (una hoja de tres), la endurecida es fina y oscura, la de palo es más corta y sin punta, el arpón tiene la púa
 * hacia atrás separada del asta y el de cuerda, además, el rollo colgando.
 */
const spear = (tip: readonly string[]): HandSet => {
  // Tajada 3: la punta ocupa x9..x11 (3 columnas) y el asta baja por x10: las puntas se distinguen por la forma
  // (hoja ancha, aguja con collar, palo sin punta, púas a un lado), no por uno o dos píxeles de color.
  const at = (top: number, bottom: number): Template =>
    rows(Object.fromEntries(Array.from({ length: bottom - top + 1 }, (_, k) => [top + k, "........." + (k < tip.length ? tip[k] : ".W.")])));
  return [at(0, 8), at(2, 11), at(1, 10)];
};
/** Pico de lasca: cabeza maciza y roma (bloque de 2 × 2). */
const PICK_STONE: HandSet = [
  rows({ 2: "........KK..", 3: "........KkW.", 4: "..........W.", 5: "..........W." }),
  rows({ 9: "...........W", 10: "..........KK", 11: "..........kK" }),
  rows({ 3: "..........Kk", 4: "..........KK", 5: "...........W", 6: "...........W", 7: "...........W" }),
];
/** Pico pulido: cabeza larga y fina en arco, con la punta que brilla. */
const PICK_POLISHED: HandSet = [
  rows({ 1: "...........h", 2: "........kkk.", 3: ".......k..W.", 4: "..........W.", 5: "..........W." }),
  rows({ 9: "...........W", 10: ".........kkh", 11: "........k..." }),
  rows({ 2: "...........h", 3: "..........k.", 4: ".........k.W", 5: "........k..W", 6: "...........W", 7: "...........W" }),
];
const HAND_SETS: Record<Exclude<Hand, Hand.None | Hand.Carry | Hand.CarryPrey | Hand.Blow>, HandSet> = {
  [Hand.Bare]: [rows({}), rows({ 10: "...........D", 11: ".........D.D" }), rows({})],
  [Hand.PickStone]: PICK_STONE,
  [Hand.PickPolished]: PICK_POLISHED,
  // Lasca: hoja de piedra ancha (rombo). Endurecida: aguja negra larga con un collar de brasa. Palo: sin punta.
  [Hand.Spear]: spear([".k.", "kKk", "KKK", ".K."]),
  [Hand.SpearHard]: spear([".C.", ".C.", ".C.", "eCe"]),
  [Hand.SpearWood]: spear(["...", ".w.", ".W."]),
  // Hueso: punta blanca con dos púas hacia atrás, de un solo lado.
  [Hand.Harpoon]: spear([".B.", "BB.", ".B.", "BW."]),
  [Hand.HarpoonCord]: (() => {
    const [a, b, c] = spear([".B.", "BB.", ".B.", "BW."]);
    // El rollo de cuerda abraza el asta junto a la mano (a los dos lados).
    const cord = (t: Template, y: number): Template => t.map((r, i) => (i === y || i === y + 1 ? ".........RWR" : r));
    return [cord(a, 6), cord(b, 8), cord(c, 7)] as const;
  })(),
  [Hand.Skewer]: [
    rows({ 2: "...........W", 3: "..........cc", 4: "..........cc", 5: "...........W" }),
    rows({ 8: "...........W", 9: "...........F", 10: "..........FF", 11: "...........W" }),
    rows({ 4: "...........W", 5: "..........FF", 6: "..........FF", 7: "...........W" }),
  ],
  [Hand.Hammer]: [
    rows({ 4: "..........kK", 5: "..........KK" }),
    rows({ 9: "..........kK", 10: "..........KK", 11: ".........k.k" }),
    rows({ 8: "..........kK", 9: "..........KK" }),
  ],
  [Hand.Basket]: [
    rows({ 4: "..........M.", 8: "..........yY", 9: "..........YY", 10: "..........Yy" }),
    rows({ 8: "..........yY", 9: "..........YY", 10: "..........Yy" }),
    rows({ 8: "..........yY", 9: "..........YY", 10: "..........Yy" }),
  ],
  [Hand.Stalks]: [
    rows({ 2: "..........Y.", 3: "..........YY", 4: "...........Y", 5: "...........y" }),
    rows({ 8: "...........y", 9: "..........YY", 10: "..........YY", 11: ".........Y.Y" }),
    rows({ 3: ".........Y.Y", 4: "..........YY", 5: "..........YY", 6: "...........y", 7: "...........y" }),
  ],
  // Fase 6g. Azada: hoja ancha en ángulo recto al final del mango (de lado: una "L" invertida).
  [Hand.Hoe]: [
    rows({ 2: "........KKW.", 3: "........k.W.", 4: "..........W.", 5: "..........W." }),
    rows({ 8: "...........W", 9: "...........W", 10: "........kKKW", 11: "............" }),
    rows({ 3: "..........KK", 4: "..........kW", 5: "...........W", 6: "...........W", 7: "...........W" }),
  ],
  // Hoz de lascas: hoja curva hacia adentro (media luna), mango corto.
  [Hand.Sickle]: [
    rows({ 2: ".........kK.", 3: "........K...", 4: "........K.W.", 5: ".........kW." }),
    rows({ 9: ".........K.W", 10: ".........K.W", 11: "..........kK" }),
    rows({ 3: "..........kK", 4: ".........K..", 5: ".........K.W", 6: "..........kW", 7: "...........W" }),
  ],
  // Bola de barro: alisando (arriba y abajo, como amasar) o en la mano.
  [Hand.Clay]: [
    rows({ 7: "..........aA", 8: "..........AA" }),
    rows({ 8: "..........AA", 9: "..........aA", 10: ".........D.." }),
    rows({ 8: "..........aA", 9: "..........AA" }),
  ],
  [Hand.DigStick]: [
    rows({ 2: "..........w.", 3: "..........W.", 4: "..........W.", 5: "..........W." }),
    rows({ 9: "...........W", 10: "...........W", 11: "...........w" }),
    rows({ 3: "...........w", 4: "...........W", 5: "...........W", 6: "...........W", 7: "...........W" }),
  ],
};

// Pose de cargar: el cuerpo se inclina hacia adelante (cabeza y hombros un píxel más allá) y el bulto va a la espalda.
const CARRY_TOP: Template = ["............", "............", "............", ".....SSSS...", "....SESSES..", "....SSSSSS..", "...TTSSSSTT."];
const BODY_CARRY_A: Template = [...CARRY_TOP, "..TTTTTTTTS.", "..TtTTTTtT..", "..TLLLLLLT..", "..PP....PP..", "............"];
const BODY_CARRY_B: Template = [...CARRY_TOP, "..TTTTTTTTS.", "..TtTTTTtT..", "..TLLLLLLT..", "....PPPP....", "............"];
const CARRY_LOAD: Template = rows({ 3: ".M..........", 4: "MFf.........", 5: "FFFf........", 6: "fFFf........", 7: ".ff........." });
// Tajada 3: la presa cruzada sobre los hombros, la cabeza a un lado y las patas colgando al otro (pelaje pardo).
const PREY_LOAD: Template = rows({ 4: "uU......UUu.", 5: "UUUUUUUUUUUu", 6: "u.u......u.u", 7: "u........u.." });
// De rodillas soplando la brasa: el cuerpo baja dos filas y se inclina; delante, ceniza que se levanta y una chispa.
const BODY_KNEEL: Template = [
  "............",
  "............",
  "............",
  "............",
  "............",
  ".....SSSS...",
  "....SESSES..",
  "....SSSSSS..",
  "...TTTTTTTS.",
  "..TtTTTTtTS.",
  "..PPLLLLPP..",
  "............",
];
const PUFF: readonly [Template, Template] = [rows({ 9: "...........D", 10: "...........e" }), rows({ 8: "...........D", 10: "..........De" })];

export interface DwarfOptions {
  /** Reclutado: casco de metal y escudo con su color (forma distinta, no solo color). */
  drafted?: boolean;
  /** Mirar a la izquierda (espejo). */
  flip?: boolean;
  /** Etapa de la vida (PeopleAPI.lifeStage): 0 niño (sprite chico, sin barba), 1 adulto (por defecto), 2 anciano (canas). */
  stage?: number;
  /**
   * Durmiendo (fase 6e): `bed` = en su lugar (jergón o rincón, fase 6a): acostado con manta y almohada. Sin lugar,
   * acurrucado en la piedra.
   */
  bed?: boolean;
  /**
   * Lo que lleva en la mano (fase 6e). Con una mano distinta de None la herramienta de picar se reemplaza por
   * la de la mano (también al caminar y quieto). Solo adultos y ancianos sin reclutar; comer, dormir y muerto no cambian.
   */
  hand?: Hand;
  /** Fase 6g: la pieza que lleva (tinte, brillo, mella, remendada; ver `gearKey`). Sin pieza, la mano de siempre. */
  gear?: GearLook;
}

/**
 * Sprite de 12×12 de un enano. `frame` (0 o 1) alterna los cuadros de caminar, picar y comer;
 * cambiar de cuadro cada ~250 ms basta para que se lea la acción.
 */
export function dwarfSprite(seedOrLook: number | DwarfLook, activity: number, frame = 0, opts: DwarfOptions = {}): Sprite {
  let look = typeof seedOrLook === "number" ? dwarfLook(seedOrLook) : seedOrLook;
  if (opts.stage === 2) look = { ...look, hair: mix(look.hair, GRAY_HAIR, 0.75) };
  const child = opts.stage === 0;
  const f = frame & 1;
  let body = BODY_IDLE;
  let tool: ToolPx[] = [];
  switch (activity) {
    case Activity.Walking: body = f ? BODY_WALK_B : BODY_WALK_A; break;
    case Activity.Working: body = f ? BODY_IDLE : BODY_WORK_A; tool = f ? PICK_DOWN : PICK_UP; break;
    case Activity.Eating: body = f ? BODY_EAT_B : BODY_EAT_A; tool = f ? MUG_SIP : MUG_LOW; break;
  }
  const sleeping = activity === Activity.Sleeping;
  const dead = activity === Activity.Dead;
  const skin = look.skin;
  const hatC = look.hatStyle === HatStyle.Bare ? look.hair : look.hat;
  let out = new Sprite(DWARF_SIZE, DWARF_SIZE);
  if (sleeping && opts.bed) {
    // Acostado en su manta (color de su túnica), cabeza sobre la almohada: forma horizontal inconfundible.
    stamp(out, SLEEP, {
      K: mix(look.tunic, [255, 255, 255], 0.3), B: look.tunic, b: scale(look.tunic, 0.7), P: PILLOW,
      D: look.hair, S: skin, H: opts.drafted ? METAL : hatC,
    });
  } else if (sleeping) {
    // En la piedra: hecho un ovillo, tapado con su túnica, un tono más oscuro (fase 6e).
    stamp(out, CURLED, {
      T: scale(look.tunic, 0.8), t: scale(look.tunic, 0.55), S: scale(skin, 0.85), D: scale(look.hair, 0.85),
      H: scale(opts.drafted ? METAL : hatC, 0.85), P: BOOTS,
    });
  } else if (dead) {
    // Tendido con los brazos abiertos y sin color.
    stamp(out, DEAD, { S: skin, T: look.tunic, L: BELT, P: BOOTS, D: look.hair, H: hatC });
    out.map((c) => scale(mix(c, gray(c), 0.85), 0.75));
  } else if (child) {
    // Los niños no se reclutan: sin casco ni escudo aunque llegue drafted.
    const cb = activity === Activity.Walking ? (f ? CHILD_WALK_B : CHILD_WALK_A)
      : activity === Activity.Working ? (f ? CHILD_IDLE : CHILD_WORK_A)
      : activity === Activity.Eating ? CHILD_EAT : CHILD_IDLE;
    stamp(out, cb, {
      S: skin, T: look.tunic, t: scale(look.tunic, 0.72), L: BELT, P: BOOTS, E: EYE,
      H: look.hatStyle === HatStyle.Bare ? look.hair : look.hat, h: scale(look.hatStyle === HatStyle.Bare ? look.hair : look.hat, 0.66), B: look.hair,
    });
  } else {
    const hand = !opts.drafted && activity !== Activity.Eating ? opts.hand ?? Hand.None : Hand.None;
    // Cargar: solo al caminar (quieto o picando vuelve a la pose de siempre). La presa va en los hombros siempre.
    const carry = (hand === Hand.Carry || hand === Hand.CarryPrey) && activity === Activity.Walking;
    const kneel = hand === Hand.Blow;
    const dx = carry || kneel ? 1 : 0;
    const dy = kneel ? 2 : 0;
    if (carry) body = f ? BODY_CARRY_B : BODY_CARRY_A;
    if (kneel) body = BODY_KNEEL;
    stamp(out, body, { S: skin, T: look.tunic, t: scale(look.tunic, 0.72), L: BELT, P: BOOTS, E: EYE });
    stamp(out, BEARDS[look.beard], { B: look.hair, b: scale(look.hair, 0.7), S: skin }, dx, dy);
    if (opts.drafted) {
      stamp(out, HELMET, { M: METAL, m: mix(METAL, [255, 255, 255], 0.5) });
      stamp(out, SHIELD, { M: scale(METAL, 0.8), X: look.hat });
    } else {
      stamp(out, HATS[look.hatStyle], { H: look.hat, h: scale(look.hat, 0.66), k: mix(look.hat, [255, 255, 255], 0.35), B: look.hair }, dx, dy);
    }
    if (kneel) stamp(out, PUFF[f], HAND_COLORS);
    else if (hand === Hand.CarryPrey) stamp(out, PREY_LOAD, HAND_COLORS, 0, carry ? 0 : 1);
    else if (carry) stamp(out, CARRY_LOAD, HAND_COLORS);
    else if (hand !== Hand.None && hand !== Hand.Carry) {
      const set = HAND_SETS[hand];
      const g = opts.gear;
      let colors = HAND_COLORS;
      const tt = g ? TINTES[g.tinte] : null;
      if (tt) colors = hand === Hand.Basket ? { ...HAND_COLORS, y: tt[0], Y: tt[1] } : { ...HAND_COLORS, K: tt[0], k: tt[1], B: tt[1] };
      // Picar: arriba en el cuadro 0, abajo en el 1. Caminar: la mano sube un píxel en el cuadro 1 (WALK_B).
      if (activity === Activity.Working) stamp(out, g ? conPieza(set[f], g, f === 0) : set[f], colors);
      else stamp(out, g ? conPieza(set[2], g, true) : set[2], colors, 0, activity === Activity.Walking && f ? -1 : 0);
    } else if (hand === Hand.None) for (const p of tool) out.set(p.x, p.y, p.c === "W" ? WOOD : p.c === "I" ? METAL : p.c === "G" ? MUG : FOAM);
  }
  if (opts.flip) out = out.flipX();
  out.outline(OUTLINE);
  return out;
}
