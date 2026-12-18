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

export interface DwarfOptions {
  /** Reclutado: casco de metal y escudo con su color (forma distinta, no solo color). */
  drafted?: boolean;
  /** Mirar a la izquierda (espejo). */
  flip?: boolean;
  /** Etapa de la vida (PeopleAPI.lifeStage): 0 niño (sprite chico, sin barba), 1 adulto (por defecto), 2 anciano (canas). */
  stage?: number;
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
  if (sleeping) {
    // Acostado en su manta (color de su túnica), cabeza sobre la almohada: forma horizontal inconfundible.
    stamp(out, SLEEP, {
      K: mix(look.tunic, [255, 255, 255], 0.3), B: look.tunic, b: scale(look.tunic, 0.7), P: PILLOW,
      D: look.hair, S: skin, H: opts.drafted ? METAL : hatC,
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
    stamp(out, body, { S: skin, T: look.tunic, t: scale(look.tunic, 0.72), L: BELT, P: BOOTS, E: EYE });
    stamp(out, BEARDS[look.beard], { B: look.hair, b: scale(look.hair, 0.7), S: skin });
    if (opts.drafted) {
      stamp(out, HELMET, { M: METAL, m: mix(METAL, [255, 255, 255], 0.5) });
      stamp(out, SHIELD, { M: scale(METAL, 0.8), X: look.hat });
    } else {
      stamp(out, HATS[look.hatStyle], { H: look.hat, h: scale(look.hat, 0.66), k: mix(look.hat, [255, 255, 255], 0.35), B: look.hair });
    }
    for (const p of tool) out.set(p.x, p.y, p.c === "W" ? WOOD : p.c === "I" ? METAL : p.c === "G" ? MUG : FOAM);
  }
  if (opts.flip) out = out.flipX();
  out.outline(OUTLINE);
  return out;
}
