/**
 * Módulo de personas (fase 2): rasgos, valores, gustos, miedos, habilidades, necesidades, ánimo,
 * estrés, crisis, pensamientos, recuerdos y relaciones.
 *
 * Datos: arreglos tipados indexados por PersonId (= agents.nameId), con un paso fijo por persona
 * para lo que es múltiple (rasgos, pensamientos, relaciones…). Crecen al doble cuando hace falta.
 *
 * Sistemas (escalonados, en orden de id, aritmética entera, azar solo de sim.stream("personas")):
 *   personas-necesidades  cada 10   persona→colono, muertes, necesidades, ánimo, estrés, fin de crisis
 *   personas-social       cada 20   charlas entre vecinos (≤ SOCIAL_RANGE casillas, mismo z), rabietas, soledad
 *   personas-crisis       cada 50   tirada de crisis (estrés alto) e inspiraciones (ánimo alto)
 *   personas-entorno      cada 50   miedos (oscuridad, agua, cielo) y cadáveres a la vista
 *   personas-habilidades  cada 200  óxido de habilidades sin uso y metas de vida
 *   personas-n1           cada 400  N1: solo caducan pensamientos y se recalcula el ánimo
 */
import { HechoTipo } from "../cronica/api";
import { vistaGanchos } from "../systems/vista-ganchos";
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { Tile, TILE_INFO, CHANGE_LOG_SIZE } from "../map";
import { nameIndex, firstNameOf } from "../names";
import type { Rng } from "../rng";
import { TICKS_PER_DAY, TICKS_PER_YEAR, dateOf, SEASONS } from "../calendar";
import { SKILLS, SKILLS_BASE, SKILL_LABEL, type PeopleAPI, type PersonCard, type Reason, type EventCard, type KinRef, type Lineage } from "./api";
import { conCita } from "./citas";
import {
  ADULT_AGE,
  BIRTH_SPACING_TICKS,
  CARD_POP_LIMIT,
  CHILD_GROWTH,
  CHILD_SPEED_PCT,
  CHILD_WORK_AGE,
  CONCEIVE_PPM_PER_DAY,
  DETAIL_CAP,
  DETAIL_HYSTERESIS,
  LIFE_PERIOD,
  LIFE_SLICES,
  ELDER_AGE,
  ELDER_SPEED_PCT,
  FOUNDER_SEX,
  GESTATION_TICKS,
  LONELY_MAX_AGE,
  MIGRANT_AGE_MIN,
  MIGRANT_AGE_SPAN,
  MIGRANT_SURNAMES,
  MOURNING_TICKS,
  NAMES_F,
  ROMANCE_AGE_GAP,
  ROMANCE_MIN_AGE,
  ROMANCE_OPINION,
  ROMANCE_PPM,
  ROMANCE_PPM_PER_POINT,
  NAMES_M,
  Sex,
  Stage,
  TEACH_GAP,
  TEACH_RANGE,
  fertility,
  FOUNDER_AGE_MIN,
  FOUNDER_AGE_DRAW,
  FOOD_DAYS_MIN,
  foodFactor,
  housingFor,
  oldAgePpmPerDay,
  spaceFactor,
  surnameOf,
  uniqueName,
} from "./life";
import { TICKS_PER_SEASON } from "../calendar";
import {
  ANIMALS,
  BREAKS,
  Break,
  COLORS,
  CREATIVE_SKILLS,
  DARK_DEPTH,
  DECAY_AFTER,
  DECAY_FROM_LEVEL,
  F,
  FACETS,
  FACET_CONFLICTS,
  FEAR,
  FEARS,
  FOODS,
  FRIEND_AT,
  FRIEND_LOST,
  GOALS,
  type GoalDef,
  GOAL_FARM_LEVEL,
  GOAL_FRIENDS,
  LEVEL_TITLES,
  MATERIALS,
  MAX_LEVEL,
  MAX_SHOWN_TRAITS,
  MEMORY_REPEAT,
  MEMORY_STRONG,
  MOOD_BASE,
  MOOD_STEP,
  N,
  NEEDS,
  NEED_MAX,
  NEED_MILD,
  NEED_SEVERE,
  NO_FEAR,
  NUM_FACETS,
  NUM_NEEDS,
  NUM_VALUES,
  PASSION_PCT,
  REL_LABEL,
  RIVAL_AT,
  RIVAL_LOST,
  RelKind,
  THOUGHTS,
  THOUGHT_INDEX,
  TRAIT_HIGH,
  TRAIT_LOW,
  V,
  VALUES,
  VALUE_SHOWN,
  moodLabel,
  thoughtDef,
  xpForLevel,
  type ThoughtId,
} from "./data";

export const NUM_SKILLS = SKILLS.length;
/** Pensamientos activos por persona (memoria corta). */
export const MAX_THOUGHTS = 12;
/** Pasada N1 de personas (people/index.ts: personas-n1) y en cuántas partes se reparte a los N1. */
export const PEOPLE_SIMPLE_PERIOD = 50;
export const SIMPLE_SLICES = 8;
/** Recuerdos largos por persona. */
export const MAX_MEMORIES = 8;
/** Relaciones por persona. */
export const MAX_RELATIONS = 16;
/** Distancia (Chebyshev, mismo z) para charlar. */
export const SOCIAL_RANGE = 3;
/**
 * Una de cada CHARLA_BUSCA charlas va a quien más aprecia de los que tiene cerca, fuera de su familia (la otra vez, a
 * cualquiera). Batería lenta del 2026-12-24 (decisión "Se busca a los suyos para charlar"): con el comedor cavado
 * (CAVA-03) casi todas las charlas pasaban ahí con cualquiera, ninguna opinión llegaba al cortejo antes de enfriarse y
 * la colonia dejaba de formar parejas.
 */
export const CHARLA_BUSCA = 3;
/** Distancia a la que se ve un cadáver. */
export const CORPSE_RANGE = 3;
const CELL_SHIFT = 2; // celdas de 4×4 para la rejilla social
const SKILL_SOCIAL = SKILLS.indexOf("social");
const SKILL_FARM = SKILLS.indexOf("agricultura");
const SKILL_PESCA = SKILLS.indexOf("pesca");
/** Columnas con un dato por oficio (se ensancharon al agregar la pesca: formato 4). */
const SKILL_COLUMNS = new Set(["skill", "xp", "passion", "used"]);

/**
 * La pesca nace de la agricultura (decisión "La pesca por su cuenta", 2026-12-25): mismo nivel, experiencia, gusto y
 * último uso. Para quien se crea o nace (sin tirar azar) y para las partidas guardadas antes de que la pesca fuera
 * oficio (ahí pescar sumaba a la agricultura: lo que sabían de pescar está en ella).
 */
function pescaDeCampo(pp: { skill: Uint8Array; xp: Uint32Array; passion: Uint8Array; used: Int32Array }, p: number): void {
  const a = p * NUM_SKILLS + SKILL_FARM;
  const b = p * NUM_SKILLS + SKILL_PESCA;
  pp.skill[b] = pp.skill[a];
  pp.xp[b] = pp.xp[a];
  pp.passion[b] = pp.passion[a];
  pp.used[b] = pp.used[a];
}
/** Por debajo de este ánimo se acumula estrés. */
export const STRESS_MOOD = -10;
/** Ticks tras una crisis en los que no puede empezar otra. */
export const BREAK_COOLDOWN = TICKS_PER_DAY * 2;
/** Bonificación de velocidad de trabajo (%) durante un ánimo creativo. */
export const INSPIRED_SPEED_PCT = 25;
/** Hasta dónde llenan la necesidad de crear los ratos libres; al llegar, "Creó algo con sus propias manos". */
export const CREATE_SATISFIED = 500;
/** Ticks que la ficha sigue diciendo "Charlando" después de una charla (tres pasadas sociales). */
const CHARLA_SE_VE = 60;
/** Lo que dice la ficha en el rato libre (`ocio`). */
const OCIO = { charla: "Charlando", reza: "Rezando", crea: "Tallando una figurita" } as const;
/** Distancia a la que la compañía de otros llena un poco la necesidad social. */
export const COMPANY_RANGE = 6;
/** Cada cuántas pasadas de habilidades (200 ticks) las opiniones tibias se acercan 1 punto a 0. */
const OPINION_FADE_EVERY = 5;

type Arr = Uint8Array | Int8Array | Uint16Array | Int32Array | Uint32Array;
type ArrCtor = { new (n: number): Arr; BYTES_PER_ELEMENT: number };

/** Columnas guardadas: [nombre, tipo, paso por persona]. El ORDEN es el formato de guardado. */
const COLUMNS: readonly (readonly [string, ArrCtor, number])[] = [
  ["age0", Uint8Array, 1], // edad al crearse (años)
  ["born", Int32Array, 1], // tick de creación
  ["dead", Uint8Array, 1],
  ["facet", Uint8Array, NUM_FACETS],
  ["value", Int8Array, NUM_VALUES],
  ["like", Uint8Array, 4], // material, comida, color, animal
  ["fear", Uint8Array, 1],
  ["goal", Uint8Array, 1],
  ["goalDone", Uint8Array, 1],
  ["skill", Uint8Array, NUM_SKILLS],
  ["xp", Uint32Array, NUM_SKILLS], // centésimas de punto
  ["passion", Uint8Array, NUM_SKILLS],
  ["used", Int32Array, NUM_SKILLS], // último tick de uso
  ["need", Uint16Array, NUM_NEEDS],
  ["needRate", Uint8Array, NUM_NEEDS], // 0 = no tiene esa necesidad
  ["moodV", Int8Array, 1],
  ["stress", Uint16Array, 1], // 0..10000
  ["brk", Uint8Array, 1],
  ["brkUntil", Int32Array, 1],
  ["thT", Uint16Array, MAX_THOUGHTS], // plantilla + 1 (0 = libre)
  ["thUntil", Int32Array, MAX_THOUGHTS],
  ["thOther", Int32Array, MAX_THOUGHTS], // persona + 1 (0 = ninguna); -(oficio + 1) para {skill}
  ["thCount", Uint8Array, MAX_THOUGHTS],
  ["thMem", Uint8Array, MAX_THOUGHTS], // 1 = ya pasó a la memoria larga
  ["memT", Uint16Array, MAX_MEMORIES], // plantilla + 1
  ["memTick", Int32Array, MAX_MEMORIES],
  ["memOther", Int32Array, MAX_MEMORIES],
  ["relO", Int32Array, MAX_RELATIONS], // persona + 1 (0 = libre)
  ["relOp", Int8Array, MAX_RELATIONS], // opinión -100..100
  ["relK", Uint8Array, MAX_RELATIONS], // RelKind
  // Formato 2 (REV2-05): causa y momento de la muerte. Al cargar una partida de formato 1 quedan en 0.
  ["deathTick", Int32Array, 1], // tick de la muerte + 1 (0 = vivo o sin registrar)
  ["deathCause", Uint8Array, 1], // índice en DEATH_CAUSES
  // Formato 3 (fase 3, vida): sexo, linaje, embarazo, luto y etapa anunciada. De formatos viejos se deducen al cargar.
  ["sex", Uint8Array, 1], // Sex (0 mujer, 1 hombre)
  ["mother", Int32Array, 1], // persona + 1 (0 = desconocida: fundadores)
  ["father", Int32Array, 1], // persona + 1
  ["gen", Uint8Array, 1], // generación (0 = fundadores)
  ["pregUntil", Int32Array, 1], // tick del parto + 1 (0 = no está embarazada)
  ["pregBy", Int32Array, 1], // persona + 1 del otro progenitor
  ["nextFertile", Int32Array, 1], // tick desde el que puede volver a concebir
  ["mournUntil", Int32Array, 1], // luto por la pareja hasta este tick
  ["stageSeen", Uint8Array, 1], // última etapa anunciada (255 = sin anunciar todavía)
];
/** Columnas que no existían en el formato 1 de guardado. */
/** Columnas que guarda serialize() (el estado vivo, src/core/vivo.ts, no las repite). */
export const SAVED_COLUMNS: readonly string[] = COLUMNS.map((c) => c[0]);
const FORMAT2_COLUMNS = new Set(["deathTick", "deathCause"]);
/** Columnas que no existían en los formatos 1 y 2. */
const FORMAT3_COLUMNS = new Set(["sex", "mother", "father", "gen", "pregUntil", "pregBy", "nextFertile", "mournUntil", "stageSeen"]);
/**
 * Causas de muerte conocidas (el orden se guarda: agregar al final). Una causa que no está en la lista se
 * guarda como 0 y se muestra como "causas desconocidas".
 */
export const DEATH_CAUSES = ["causas desconocidas", "hambre", "sus heridas", "un accidente", "vejez", "enfermedad", "frío", "una prueba", "sed", "falta de aire"] as const;

const SAVE_MAGIC = 0x314c5050; // "PPL1"
/** 4: las columnas por oficio llevan la pesca (el 3 y anteriores se leen con SKILLS_BASE oficios). */
const SAVE_FORMAT = 4;
const HEADER = 24;

/**
 * Baja solo la primera letra de un motivo para usarlo en medio de una frase, y no la toca si el motivo
 * empieza con un nombre propio de la colonia (REV2-06: "murió Ivar Hondo", no "murió ivar hondo").
 */
export function lowerFirst(label: string, names: readonly string[]): string {
  if (!label) return label;
  for (const n of names) if (n && label.startsWith(n)) return label;
  return label[0].toLowerCase() + label.slice(1);
}

/** 1 = casilla sólida (por tipo), para contar casillas caminables sin llamar a walkable(). */
const SOLID = Uint8Array.from(TILE_INFO.map((t) => (t.solid ? 1 : 0)));
/** Páginas de la cuenta de casillas abiertas bajo tierra (openBelow): 256 casillas seguidas. */
const OPEN_PAGE_SHIFT = 8;
/** Llamadas de verifyOpen (una por pasada de necesidades, cada 10 ticks) para recontar todas las páginas: un día. */
const OPEN_VERIFY_SLICES = 120;
function decNeed(need: Uint16Array, i: number, d: number): void {
  need[i] = need[i] > d ? need[i] - d : 0;
}
function incNeed(need: Uint16Array, i: number, d: number): void {
  need[i] = Math.min(NEED_MAX, need[i] + d);
}
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const idiv = (a: number, b: number) => Math.trunc(a / b);
const T = (id: ThoughtId) => THOUGHT_INDEX.get(id)!;
const T_MAT = T("material_favorito");
const T_CORPSE = T("vio_cadaver");
const T_CORPSE_FEAR = T("miedo_cadaver");

/**
 * "En edad de tener hijos" para la causa y el director (familyOutlook): una pareja cuya fertilidad conjunta llega al
 * FAMILY_FERTILITY_PCT % (una mujer de 58 da 8 %: en la práctica no tendrá hijos) y solteros con al menos
 * FAMILY_SINGLE_PCT % propio (mujeres hasta 47, hombres hasta 70).
 */
const FAMILY_FERTILITY_PCT = 25;
const FAMILY_SINGLE_PCT = 50;
/** "1,5 días", "1 día". */
function fmtDays(d: number): string {
  const t = Number.isInteger(d) ? String(d) : d.toFixed(1).replace(".", ",");
  return `${t} ${d === 1 ? "día" : "días"}`;
}

export class People implements PeopleAPI {
  readonly sim: Sim;
  /** Personas creadas (ids 0..count-1). */
  count = 0;
  capacity = 0;
  /** Cultura de la colonia: valores medios del clan (-35..35), sale de la semilla. */
  culture = new Int8Array(NUM_VALUES);

  // Columnas (se asignan en alloc).
  age0!: Uint8Array;
  born!: Int32Array;
  dead!: Uint8Array;
  facet!: Uint8Array;
  value!: Int8Array;
  like!: Uint8Array;
  fear!: Uint8Array;
  goal!: Uint8Array;
  goalDone!: Uint8Array;
  skill!: Uint8Array;
  xp!: Uint32Array;
  passion!: Uint8Array;
  used!: Int32Array;
  need!: Uint16Array;
  needRate!: Uint8Array;
  moodV!: Int8Array;
  stress!: Uint16Array;
  brk!: Uint8Array;
  brkUntil!: Int32Array;
  thT!: Uint16Array;
  thUntil!: Int32Array;
  thOther!: Int32Array;
  thCount!: Uint8Array;
  thMem!: Uint8Array;
  memT!: Uint16Array;
  memTick!: Int32Array;
  memOther!: Int32Array;
  relO!: Int32Array;
  relOp!: Int8Array;
  relK!: Uint8Array;
  deathTick!: Int32Array;
  deathCause!: Uint8Array;
  sex!: Uint8Array;
  mother!: Int32Array;
  father!: Int32Array;
  gen!: Uint8Array;
  pregUntil!: Int32Array;
  pregBy!: Int32Array;
  nextFertile!: Int32Array;
  mournUntil!: Int32Array;
  stageSeen!: Uint8Array;

  /**
   * Mata a un colono por una causa (lo instala registerSystems con kill de systems/needs.ts, que suelta su
   * trabajo y abre la carta). Sin sistemas, la muerte se anota directamente.
   */
  killHook: ((agent: number, cause: string, why?: string) => void) | null = null;
  /** Causa de fondo de una muerte (la guarda el módulo de eventos; REV3-04). La instala installEvents. */
  deathWhyHook: ((id: number) => string | undefined) | null = null;
  /** Sube un N1 a N0 (lo instala systems/n1.ts para soltar su trabajo de cuadrilla). Sin él, solo cambia el nivel. */
  promoteHook: ((agent: number) => void) | null = null;
  /** Padres y sexo del próximo recién nacido (los lee generate durante sim.spawn). */
  private pendingBirth: { mother: number; father: number; sex: number } | null = null;
  /** Sexo y edad del próximo recién llegado (los lee generate durante sim.spawn; ver newcomer). */
  private pendingArrival: { sex: number; age: number; values?: readonly number[] } | null = null;
  /** Caché de lonelyAdults(): tick del cálculo y resultado (por tick exacto: una partida cargada da lo mismo). */
  private lonelyTick = -1;
  private lonelyN = 0;
  /** Caché de livingFirstNames(): tick, largo de sim.names y nombres de pila vivos. */
  private firstCache: Set<string> | null = null;
  /** Caché de dugSpace(true): casillas y día de la medición. */
  private dugN = 0;
  private dugDay = -1;
  /** Cuenta al día de openBelow(): total, versión del mapa y posición del registro de cambios, y cuenta por página. */
  private openN = 0;
  private openVer = -1;
  private openSeq = 0;
  private openPg: Uint16Array | null = null;
  /** Próxima página que recuenta verifyOpen. */
  private openCursor = 0;
  /** Mujeres sin embarazo por falta de comida o lugar en el día en curso (para el aviso de la estación). */
  private lifeBlocked = 0;
  private firstTick = -1;
  private firstLen = -1;

  /** Colono de cada persona (-1 = ninguno). Se reconstruye en cada pasada (va en el bloque "vivo"). */
  agentOf = new Int32Array(0);
  /**
   * Autonomía, tramo 1: tick de la última charla de cada persona y con quién (solo para la ficha, `ocio`: no cambia la
   * partida, no se guarda ni entra en la huella; al cargar se olvida la charla en curso).
   */
  private charlaTick = new Int32Array(0);
  private charlaCon = new Int32Array(0);
  private cellHead: Int32Array;
  private cellNext = new Int32Array(0);
  /** Celdas de `cellHead` escritas en la última pasada social (las únicas que hay que vaciar en la siguiente). */
  private cellUsed = new Int32Array(0);
  private cellUsedN = 0;
  private cand = new Int32Array(32);
  private bodies: number[] = [];
  private cultureReady = false;
  private goalWeights = new Int32Array(GOALS.length);
  /**
   * Aportes externos al ánimo con etiqueta propia (pensamientos de eventos, heridas). Lo instala el
   * módulo de eventos (src/core/events); devuelve la suma y, si hay `out`, agrega los motivos.
   */
  moodHook: ((p: number, tick: number, out?: Reason[]) => number) | null = null;
  /** Motivo por el que la persona no trabaja (pausa de un evento, convalecencia) o null. Lo instala el módulo de eventos. */
  restHook: ((p: number) => string | null) | null = null;

  constructor(sim: Sim, capacity = 64) {
    this.sim = sim;
    this.alloc(Math.max(8, capacity));
    const m = sim.map;
    this.cellHead = new Int32Array(((m.w + 3) >> CELL_SHIFT) * ((m.h + 3) >> CELL_SHIFT) * m.d).fill(-1);
  }

  private alloc(n: number): void {
    const self = this as unknown as Record<string, Arr | undefined>;
    for (const [name, Ctor, stride] of COLUMNS) {
      const b = new Ctor(n * stride);
      const old = self[name];
      if (old) b.set(old as never);
      self[name] = b;
    }
    const ag = new Int32Array(n).fill(-1);
    ag.set(this.agentOf);
    this.agentOf = ag;
    const ct = new Int32Array(n).fill(-CHARLA_SE_VE);
    ct.set(this.charlaTick);
    this.charlaTick = ct;
    const cc = new Int32Array(n).fill(-1);
    cc.set(this.charlaCon);
    this.charlaCon = cc;
    this.cellNext = new Int32Array(n);
    const used = new Int32Array(n);
    used.set(this.cellUsed.subarray(0, this.cellUsedN)); // las celdas escritas siguen por vaciar
    this.cellUsed = used;
    this.capacity = n;
  }

  private ensure(n: number): void {
    if (n <= this.capacity) return;
    let c = this.capacity;
    while (c < n) c *= 2;
    this.alloc(c);
  }

  private get rng(): Rng {
    return this.sim.stream("personas");
  }

  // ===========================================================================================
  // Generación
  // ===========================================================================================

  /** Cultura del clan: dos colonias con distinta semilla empiezan con valores distintos. */
  private ensureCulture(): void {
    if (this.cultureReady) return;
    this.cultureReady = true;
    const r = this.sim.stream("personas:cultura");
    for (let v = 0; v < NUM_VALUES; v++) this.culture[v] = r.int(41) - 20;
    for (let k = 0; k < 2; k++) {
      const v = r.int(NUM_VALUES);
      this.culture[v] = r.int(2) ? 25 + r.int(11) : -25 - r.int(11);
    }
    this.sim.rngs.delete("personas:cultura");
  }

  create(id: number): void {
    if (id < this.count) return;
    this.ensureCulture();
    this.ensure(id + 1);
    while (this.count <= id) this.generate(this.count++);
  }

  private generate(p: number): void {
    const sim = this.sim;
    const name = `persona:${p}`;
    const r = sim.stream(name);
    if (this.pendingBirth) {
      this.generateChild(p, r, this.pendingBirth.mother, this.pendingBirth.father, this.pendingBirth.sex);
      sim.rngs.delete(name);
      return;
    }
    const tri = () => idiv(r.int(101) + r.int(101) + r.int(101), 3);

    // Expedición de adultos de 18 a 56 años (media 37): parejas fértiles y algún mayor (decisión "La colonia no crecía").
    this.age0[p] = FOUNDER_AGE_MIN + r.int(FOUNDER_AGE_DRAW) + r.int(FOUNDER_AGE_DRAW);
    // Recién llegados: la edad la decidió newcomer (adultos jóvenes).
    if (this.pendingArrival) this.age0[p] = this.pendingArrival.age;
    this.born[p] = sim.tick;
    this.dead[p] = 0;

    // Rasgos: casi todos cerca de lo neutro, y dos extremos que definen a la persona.
    const fb = p * NUM_FACETS;
    for (let f = 0; f < NUM_FACETS; f++) this.facet[fb + f] = tri();
    for (let k = 0; k < 2; k++) {
      const f = r.int(NUM_FACETS);
      this.facet[fb + f] = r.int(2) ? 80 + r.int(18) : 3 + r.int(18);
    }
    this.tidyTraits(p);

    // Valores: la cultura del clan más una desviación personal, y una convicción propia.
    const vb = p * NUM_VALUES;
    // Un recién llegado de un clan del mundo (fase 4) trae la cultura de su clan, no la de la colonia.
    const base = this.pendingArrival?.values ?? this.culture;
    for (let v = 0; v < NUM_VALUES; v++) this.value[vb + v] = clamp((base[v] ?? 0) + r.int(31) - 15, -50, 50);
    const own = r.int(NUM_VALUES);
    this.value[vb + own] = clamp(this.value[vb + own] + (r.int(2) ? 30 : -30), -50, 50);

    // Gustos y miedo (los temerosos cargan miedos más a menudo).
    this.like[p * 4] = r.int(MATERIALS.length);
    this.like[p * 4 + 1] = r.int(FOODS.length);
    this.like[p * 4 + 2] = r.int(COLORS.length);
    this.like[p * 4 + 3] = r.int(ANIMALS.length);
    const brave = this.facet[fb + F.valentia];
    this.fear[p] = r.int(100) < idiv(110 - brave, 2) ? r.int(FEARS.length) : NO_FEAR;

    // Habilidades y pasiones: una pasión mayor, una o dos menores.
    // Solo los oficios de antes de la pesca tiran el azar (SKILLS_BASE): la pesca nace de la agricultura (mismo nivel,
    // experiencia y gusto: antes pescar era trabajo de campo), así una partida de siempre sale igual.
    const sb = p * NUM_SKILLS;
    this.passion[sb + r.int(SKILLS_BASE)] = 2;
    for (let k = 1 + r.int(2); k > 0; k--) {
      const s = r.int(SKILLS_BASE);
      if (this.passion[sb + s] === 0) this.passion[sb + s] = 1;
    }
    const yearsBonus = idiv(this.age0[p] - 20, 15);
    for (let s = 0; s < SKILLS_BASE; s++) {
      const lv = r.int(3) + (r.int(3) === 0 ? yearsBonus : 0) + this.passion[sb + s] * (1 + r.int(3));
      this.skill[sb + s] = Math.min(12, lv);
      this.xp[sb + s] = r.int(xpForLevel(this.skill[sb + s])) * 100;
      this.used[sb + s] = sim.tick;
    }
    pescaDeCampo(this, p);

    // Meta de vida, ponderada por valores y rasgos. Sin metas que ya llega cumplidas (REV2-07).
    this.goal[p] = this.pickGoal(p, r, this.skill[sb + SKILL_FARM] >= GOAL_FARM_LEVEL ? "tierra" : null);
    this.goalDone[p] = 0;

    this.computeNeedRates(p);
    const nb = p * NUM_NEEDS;
    for (let n = 0; n < NUM_NEEDS; n++) this.need[nb + n] = 600 + r.int(401);

    this.stress[p] = r.int(15) * 100;
    this.brk[p] = Break.None;
    this.moodV[p] = this.baseline(p);
    // Sexo: el de su nombre de pila si se conoce (fundadores), si no al azar (después de todo lo demás,
    // para no correr las tiradas anteriores).
    const known = FOUNDER_SEX[(sim.names[p] ?? "").split(" ")[0]];
    this.sex[p] = this.pendingArrival ? this.pendingArrival.sex : (known ?? r.int(2));
    this.stageSeen[p] = this.stageOf(p);
    // El flujo de generación ya no se necesita: se borra para no engordar las partidas.
    sim.rngs.delete(name);
  }

  /**
   * Ficha legible (REV-P2): sin pares de rasgos que se contradicen (el menos marcado vuelve hacia lo neutro)
   * y como mucho MAX_SHOWN_TRAITS visibles (los menos marcados quedan apenas dentro de lo neutro). Sin azar.
   */
  private tidyTraits(p: number): void {
    const fb = p * NUM_FACETS;
    const fc = this.facet;
    const side = (f: number) => (fc[fb + f] >= TRAIT_HIGH ? 1 : fc[fb + f] <= TRAIT_LOW ? -1 : 0);
    for (const [f1, s1, f2, s2] of FACET_CONFLICTS) {
      if (side(f1) !== s1 || side(f2) !== s2) continue;
      // El menos marcado (a igual distancia, el segundo) se lleva a 60/40, de su lado.
      const soft = Math.abs(fc[fb + f1] - 50) > Math.abs(fc[fb + f2] - 50) ? f2 : f1;
      fc[fb + soft] = side(soft) > 0 ? 60 : 40;
    }
    for (;;) {
      let shown = 0;
      let weakest = -1;
      let wd = 101;
      for (let f = 0; f < NUM_FACETS; f++) {
        if (side(f) === 0) continue;
        shown++;
        const d = Math.abs(fc[fb + f] - 50);
        if (d < wd) {
          wd = d;
          weakest = f;
        }
      }
      if (shown <= MAX_SHOWN_TRAITS) return;
      fc[fb + weakest] = side(weakest) > 0 ? TRAIT_HIGH - 5 : TRAIT_LOW + 5;
    }
  }

  /** Elige una meta de vida ponderada por valores y rasgos, sin la de tipo `skip`. */
  private pickGoal(p: number, r: Rng, skip: GoalDef["check"] | null): number {
    const vb = p * NUM_VALUES;
    const fb = p * NUM_FACETS;
    let total = 0;
    const w = this.goalWeights;
    for (let g = 0; g < GOALS.length; g++) {
      let x = 10;
      for (const v of GOALS[g].values) x += Math.max(0, this.value[vb + v]);
      for (const f of GOALS[g].facets) x += Math.max(0, this.facet[fb + f] - 50);
      if (skip !== null && GOALS[g].check === skip) x = 0;
      w[g] = x;
      total += x;
    }
    let pick = r.int(total);
    let g = 0;
    while (pick >= w[g]) pick -= w[g++];
    return g;
  }

  /** Tasas de caída de las necesidades (por pasada de 10 ticks, sobre NEED_MAX). 0 = no la tiene. */
  private computeNeedRates(p: number): void {
    const fb = p * NUM_FACETS;
    const nb = p * NUM_NEEDS;
    const fa = (f: number) => this.facet[fb + f];
    this.needRate[nb + N.social] = 1 + idiv(fa(F.sociabilidad) * 5, 100);
    this.needRate[nb + N.ocio] = 1 + idiv((100 - fa(F.laboriosidad)) * 3, 100) + idiv(fa(F.energia), 60);
    const piety = fa(F.piedad) + this.value[p * NUM_VALUES + V.fe];
    this.needRate[nb + N.fe] = piety < 60 ? 0 : 1 + idiv(piety - 60, 25);
    const creative = fa(F.imaginacion) + this.value[p * NUM_VALUES + V.artesania];
    this.needRate[nb + N.crear] = creative < 55 ? 0 : 1 + idiv(creative - 55, 25);
  }

  private baseline(p: number): number {
    return MOOD_BASE + idiv(this.facet[p * NUM_FACETS + F.alegria] - 50, 5);
  }

  /** Lazos familiares (y quizá una pareja) entre los fundadores. Determinista. */
  foundFamilies(ids: number[]): void {
    const r = this.sim.stream("personas:fundadores");
    for (let i = 1; i < ids.length; i++) {
      if (r.int(100) < 35) {
        const j = ids[r.int(i)];
        this.setRelation(ids[i], j, RelKind.Familia, 30 + r.int(41));
        this.setRelation(j, ids[i], RelKind.Familia, 30 + r.int(41));
      }
    }
    if (ids.length >= 4 && r.int(100) < 60) {
      const a = ids[r.int(ids.length)];
      let bi = r.int(ids.length);
      // Pareja de distinto sexo si la hay (sin tiradas extra): se busca la siguiente en orden.
      for (let k = 0; k < ids.length && this.sex[ids[bi]] === this.sex[a]; k++) bi = (bi + 1) % ids.length;
      const b = ids[bi];
      if (a !== b && this.relIndex(a, b) < 0) {
        this.setRelation(a, b, RelKind.Pareja, 60 + r.int(31));
        this.setRelation(b, a, RelKind.Pareja, 60 + r.int(31));
        // Quien llega con pareja no puede tener "Formar una familia" como meta: se le regalaría (REV2-07).
        for (const x of [a, b]) if (GOALS[this.goal[x]].check === "pareja") this.goal[x] = this.pickGoal(x, r, "pareja");
      }
    }
    this.sim.rngs.delete("personas:fundadores");
  }

  // ===========================================================================================
  // API pública
  // ===========================================================================================

  private valid(id: number): boolean {
    return Number.isInteger(id) && id >= 0 && id < this.count;
  }

  skillLevel(id: number, skill: number): number {
    return this.valid(id) && skill >= 0 && skill < NUM_SKILLS ? this.skill[id * NUM_SKILLS + skill] : 0;
  }

  /** Pasión por un oficio: 0 ninguna, 1 menor, 2 mayor. */
  passionOf(id: number, skill: number): number {
    return this.valid(id) && skill >= 0 && skill < NUM_SKILLS ? this.passion[id * NUM_SKILLS + skill] : 0;
  }

  addXp(id: number, skill: number, xp: number): void {
    if (!this.valid(id) || skill < 0 || skill >= NUM_SKILLS || !(xp > 0) || this.dead[id]) return;
    const k = id * NUM_SKILLS + skill;
    this.used[k] = this.sim.tick;
    const units = Math.floor(xp);
    if (CREATIVE_SKILLS.includes(skill) && this.needRate[id * NUM_NEEDS + N.crear] > 0) {
      const nk = id * NUM_NEEDS + N.crear;
      this.need[nk] = Math.min(NEED_MAX, this.need[nk] + units * 2);
    }
    let level = this.skill[k];
    if (level >= MAX_LEVEL) return;
    // Pasión (35/100/150 %) × curiosidad (90..110 %), en centésimas de punto.
    const learn = 90 + idiv(this.facet[id * NUM_FACETS + F.curiosidad], 5);
    let x = this.xp[k] + idiv(units * PASSION_PCT[this.passion[k]] * learn, 100);
    while (level < MAX_LEVEL && x >= xpForLevel(level) * 100) {
      x -= xpForLevel(level) * 100;
      level++;
      this.skill[k] = level;
      this.levelUp(id, skill, level);
    }
    this.xp[k] = level >= MAX_LEVEL ? 0 : x;
  }

  private levelUp(id: number, skill: number, level: number): void {
    const sim = this.sim;
    const name = sim.names[id] ?? "Alguien";
    const label = SKILL_LABEL[SKILLS[skill]];
    if (level >= MAX_LEVEL) {
      this.thought(id, "domino_oficio", -1, skill);
      sim.say(`${name} es ahora maestro en ${label}.`);
      sim.addCard({
        title: "Un nuevo maestro",
        text: `${name} domina por fin el oficio de ${label.toLowerCase()}. Sus compañeros lo miran con respeto.`,
        options: [],
        personId: id,
        gravity: "buena",
      });
      if (GOALS[this.goal[id]].check === "maestro") this.completeGoal(id);
    } else {
      this.thought(id, "subio_nivel", -1, skill);
      const title = LEVEL_TITLES[level];
      if (title) sim.say(`${name} ya es ${title} en ${label}.`);
    }
    // Evento para la pantalla solo en los niveles con título (5, 10, 15, 20), como el registro.
    if (level >= MAX_LEVEL || LEVEL_TITLES[level]) sim.emit({ type: "levelup", person: id, skill, level });
  }

  workSpeed(id: number, skill: number): number {
    if (!this.valid(id)) return 100;
    const b = this.brk[id];
    if (b !== Break.None && b !== Break.Creativo) return 50;
    let v = clamp(75 + this.skillLevel(id, skill) * 6 + idiv(this.moodV[id], 5), 50, 200);
    // Niños que ayudan y ancianos trabajan más lento (fase 3).
    const stage = this.stageOf(id);
    if (stage !== Stage.Adulto) v = Math.max(30, idiv(v * (stage === Stage.Nino ? CHILD_SPEED_PCT : ELDER_SPEED_PCT), 100));
    // Ánimo creativo (inspiración): trabaja un INSPIRED_SPEED_PCT % más rápido en cualquier oficio.
    return b === Break.Creativo ? idiv(v * (100 + INSPIRED_SPEED_PCT), 100) : v;
  }

  /** ¿Tiene un ánimo creativo (inspiración)? Es un estado bueno: trabaja, obedece y no cuenta como crisis. */
  inspired(id: number): boolean {
    return this.valid(id) && this.brk[id] === Break.Creativo;
  }

  /**
   * Qué hace en su rato libre, si se ve (autonomía, tramo 1: la ficha decía "Sin hacer nada"): charla con alguien (la
   * charla de hace menos de CHARLA_SE_VE ticks), reza (devoto con la fe por llenar: `updateNeeds` la llena así) o talla
   * una figurita (con ganas de crear por llenar). Lo pregunta la ficha solo de quien está quieto y sin trabajo. Solo lee.
   */
  ocio(id: number): string | null {
    if (!this.valid(id) || this.dead[id]) return null;
    if (this.sim.tick - this.charlaTick[id] < CHARLA_SE_VE) {
      const q = this.charlaCon[id];
      const n = q >= 0 ? (this.sim.names[q] ?? "").split(" ")[0] : "";
      return n ? `${OCIO.charla} con ${n}` : OCIO.charla;
    }
    const nb = id * NUM_NEEDS;
    if (this.needRate[nb + N.fe] > 0 && this.need[nb + N.fe] < 500) return OCIO.reza;
    if (this.needRate[nb + N.crear] > 0 && this.need[nb + N.crear] < CREATE_SATISFIED) return OCIO.crea;
    return null;
  }

  /** Motivo por el que no trabaja (pausa por un evento, herida), o null. */
  resting(id: number): string | null {
    return this.restHook && this.valid(id) && !this.dead[id] ? this.restHook(id) : null;
  }

  /** Empieza una crisis elegida por su personalidad (efecto "crisis" de los eventos). false si no se pudo. */
  forceBreak(id: number): boolean {
    if (!this.valid(id) || this.dead[id] || this.brk[id] !== Break.None) return false;
    this.startBreak(id, this.pickBreak(id, this.rng));
    return true;
  }

  /** Cambia la opinión de a sobre b (efecto "relacion" de los eventos), con amistad/rencor por histéresis. */
  adjustOpinion(a: number, b: number, delta: number): void {
    if (!this.valid(a) || !this.valid(b) || a === b || this.dead[a]) return;
    this.changeOpinion(a, b, delta | 0);
  }

  /** Crisis mala (rabieta, melancolía, huida). El ánimo creativo no cuenta: ver inspired. */
  inBreak(id: number): boolean {
    return this.valid(id) && this.brk[id] !== Break.None && this.brk[id] !== Break.Creativo;
  }

  /** Tipo de crisis actual (Break en data.ts; 0 = ninguna). */
  breakKind(id: number): number {
    return this.valid(id) ? this.brk[id] : 0;
  }

  /** Nombre de la crisis actual ("Rabieta", "Melancolía"…) o null. Barato (sin crear la ficha). */
  breakLabel(id: number): string | null {
    const b = this.breakKind(id);
    return b === Break.None || b === Break.Creativo ? null : BREAKS[b].label;
  }

  mood(id: number): number {
    return this.valid(id) ? this.moodV[id] : 0;
  }

  /** Estrés 0..100. */
  stressOf(id: number): number {
    return this.valid(id) ? idiv(this.stress[id], 100) : 0;
  }

  likesMaterial(id: number, name: string): boolean {
    return this.valid(id) && name !== "" && MATERIALS[this.like[id * 4]].label.toLowerCase() === name.toLowerCase();
  }

  addThought(id: number, thought: string, otherId?: number): void {
    const t = THOUGHT_INDEX.get(thought);
    if (t === undefined) throw new Error(`Pensamiento desconocido: ${thought}`);
    if (!this.valid(id) || this.dead[id]) return;
    this.addThoughtIdx(id, t, otherId !== undefined && this.valid(otherId) ? otherId : -1, 0);
  }

  /** Salas equipadas (2026-12-25): el pensamiento `thought` de `id` vence ya (cuenta solo la mejor sala del día). */
  olvidarThought(id: number, thought: string): void {
    const t = THOUGHT_INDEX.get(thought);
    if (t === undefined || !this.valid(id)) return;
    const tick = this.sim.tick;
    const base = id * MAX_THOUGHTS;
    for (let k = 0; k < MAX_THOUGHTS; k++) if (this.thT[base + k] === t + 1 && this.thUntil[base + k] > tick) this.thUntil[base + k] = tick;
  }

  private thought(id: number, thought: ThoughtId, other = -1, extra = 0): void {
    this.addThoughtIdx(id, T(thought), other, extra);
  }

  private addThoughtIdx(p: number, t: number, other: number, extra: number): void {
    let def = thoughtDef(t);
    // Gusto por el material: la misma tarea alegra más si es su material favorito.
    if (def.likeKind && MATERIALS[this.like[p * 4]].kind === def.likeKind) def = thoughtDef((t = T_MAT));
    // Miedo a los muertos: el cadáver pesa más.
    if (t === T_CORPSE && this.fear[p] === FEAR.muertos) def = thoughtDef((t = T_CORPSE_FEAR));
    const tick = this.sim.tick;
    const base = p * MAX_THOUGHTS;
    const otherStored = def.label.includes("{skill}") ? -(extra + 1) : other + 1;
    let slot = -1;
    let free = -1;
    for (let k = 0; k < MAX_THOUGHTS; k++) {
      const tt = this.thT[base + k];
      if (tt === 0 || this.thUntil[base + k] <= tick) {
        if (free < 0) free = k;
        continue;
      }
      if (tt === t + 1 && (!def.perOther || this.thOther[base + k] === otherStored)) {
        slot = k;
        break;
      }
    }
    if (slot >= 0) {
      const i = base + slot;
      if (this.thCount[i] < 255) this.thCount[i]++;
      this.thUntil[i] = tick + def.duration;
      this.thOther[i] = otherStored;
    } else {
      if (free < 0) {
        // Lleno: reemplaza al más débil si el nuevo pesa al menos lo mismo.
        let wv = 1 << 30;
        for (let k = 0; k < MAX_THOUGHTS; k++) {
          const e = Math.abs(this.effect(base + k));
          if (e < wv) {
            wv = e;
            free = k;
          }
        }
        if (Math.abs(def.mood) < wv) return;
      }
      slot = free;
      const i = base + slot;
      this.thT[i] = t + 1;
      this.thUntil[i] = tick + def.duration;
      this.thOther[i] = otherStored;
      this.thCount[i] = 1;
      this.thMem[i] = 0;
    }
    const i = base + slot;
    if (!this.thMem[i] && def.memory && (Math.abs(def.mood) >= MEMORY_STRONG || this.thCount[i] >= MEMORY_REPEAT)) {
      this.thMem[i] = 1;
      this.remember(p, t, this.thOther[i]);
    }
  }

  /** Aporte al ánimo del pensamiento en la ranura i (0 si está libre). */
  private effect(i: number): number {
    const tt = this.thT[i];
    if (tt === 0) return 0;
    const def = thoughtDef(tt - 1);
    const n = Math.min(this.thCount[i], def.stack);
    return idiv(def.mood * (100 + (n - 1) * def.stackPct), 100);
  }

  /** Pasa un pensamiento a la memoria larga; puede mover rasgos (como en Dwarf Fortress). */
  private remember(p: number, t: number, other: number): void {
    const def = thoughtDef(t);
    const base = p * MAX_MEMORIES;
    const tick = this.sim.tick;
    let slot = -1;
    for (let k = 0; k < MAX_MEMORIES; k++) {
      const i = base + k;
      if (this.memT[i] === t + 1 && this.memOther[i] === other) {
        this.memTick[i] = tick; // se refresca: no se duplica ni vuelve a cambiar rasgos
        return;
      }
      if (slot < 0 && this.memT[i] === 0) slot = k;
    }
    if (slot < 0) {
      slot = 0; // lleno: se olvida el más antiguo
      for (let k = 1; k < MAX_MEMORIES; k++) if (this.memTick[base + k] < this.memTick[base + slot]) slot = k;
    }
    this.memT[base + slot] = t + 1;
    this.memTick[base + slot] = tick;
    this.memOther[base + slot] = other;
    if (def.shift) {
      const fb = p * NUM_FACETS;
      for (const [f, d] of def.shift) this.facet[fb + f] = clamp(this.facet[fb + f] + d, 0, 100);
      this.computeNeedRates(p);
    }
  }

  // ===========================================================================================
  // Relaciones
  // ===========================================================================================

  private relIndex(a: number, b: number): number {
    const base = a * MAX_RELATIONS;
    for (let k = 0; k < MAX_RELATIONS; k++) if (this.relO[base + k] === b + 1) return base + k;
    return -1;
  }

  /** Opinión de a sobre b (0 si no se conocen). */
  opinion(a: number, b: number): number {
    if (!this.valid(a) || !this.valid(b)) return 0;
    const i = this.relIndex(a, b);
    return i < 0 ? 0 : this.relOp[i];
  }

  /** Tipo de relación de a con b (RelKind) o -1. */
  relationKind(a: number, b: number): number {
    if (!this.valid(a) || !this.valid(b)) return -1;
    const i = this.relIndex(a, b);
    return i < 0 ? -1 : this.relK[i];
  }

  /** Crea o cambia la relación de a hacia b (en un sentido). Para eventos y fundadores. */
  setRelation(a: number, b: number, kind: RelKind, opinion: number): void {
    if (!this.valid(a) || !this.valid(b) || a === b) return;
    let i = this.relIndex(a, b);
    if (i < 0) i = this.newRelSlot(a);
    if (i < 0) return;
    this.relO[i] = b + 1;
    this.relK[i] = kind;
    this.relOp[i] = clamp(opinion, -100, 100);
  }

  /** Ranura libre; si no hay, se olvida al conocido con opinión más tibia. -1 si todas son lazos fuertes. */
  private newRelSlot(a: number): number {
    const base = a * MAX_RELATIONS;
    let weakest = -1;
    let wv = 1000;
    for (let k = 0; k < MAX_RELATIONS; k++) {
      const i = base + k;
      if (this.relO[i] === 0) return i;
      if (this.relK[i] === RelKind.Conocido && Math.abs(this.relOp[i]) < wv) {
        wv = Math.abs(this.relOp[i]);
        weakest = i;
      }
    }
    if (weakest >= 0) this.relO[weakest] = 0;
    return weakest;
  }

  /** Cambia la opinión de a sobre b y actualiza amistad/rencor con histéresis. */
  private changeOpinion(a: number, b: number, delta: number): void {
    let i = this.relIndex(a, b);
    if (i < 0) {
      i = this.newRelSlot(a);
      if (i < 0) return;
      this.relO[i] = b + 1;
      this.relK[i] = RelKind.Conocido;
      this.relOp[i] = 0;
    }
    // Rendimientos decrecientes: cuanto más extrema la opinión, más cuesta moverla en ese sentido.
    const cur = this.relOp[i];
    if ((delta > 0 && cur > 0) || (delta < 0 && cur < 0)) delta = idiv(delta * (100 - Math.abs(cur)) + 50 * Math.sign(delta), 100);
    this.changeOpinionRaw(i, delta);
  }

  /** Aplica un cambio de opinión a la ranura i y ajusta amistad/rencor con histéresis. */
  private changeOpinionRaw(i: number, delta: number): void {
    const op = clamp(this.relOp[i] + delta, -100, 100);
    this.relOp[i] = op;
    const k = this.relK[i];
    if (k === RelKind.Conocido) {
      if (op >= FRIEND_AT) this.relK[i] = RelKind.Amistad;
      else if (op <= RIVAL_AT) this.relK[i] = RelKind.Rencor;
    } else if (k === RelKind.Amistad && op < FRIEND_LOST) this.relK[i] = op <= RIVAL_AT ? RelKind.Rencor : RelKind.Conocido;
    else if (k === RelKind.Rencor && op > RIVAL_LOST) this.relK[i] = op >= FRIEND_AT ? RelKind.Amistad : RelKind.Conocido;
  }

  private countKind(p: number, kind: RelKind): number {
    let n = 0;
    const base = p * MAX_RELATIONS;
    for (let k = 0; k < MAX_RELATIONS; k++) if (this.relO[base + k] !== 0 && this.relK[base + k] === kind) n++;
    return n;
  }

  // ===========================================================================================
  // Ánimo
  // ===========================================================================================

  /**
   * Ánimo objetivo: base + pensamientos vigentes + necesidades insatisfechas. No modifica estado
   * (la ficha lo usa en cualquier momento). Si `out` existe, agrega los motivos.
   */
  private targetMood(p: number, out?: Reason[]): number {
    const tick = this.sim.tick;
    let sum = this.baseline(p);
    if (out && sum !== 0) out.push({ label: sum > 0 ? "Su buen carácter" : "Su carácter sombrío", value: sum });
    const base = p * MAX_THOUGHTS;
    for (let k = 0; k < MAX_THOUGHTS; k++) {
      const i = base + k;
      if (this.thT[i] === 0 || this.thUntil[i] <= tick) continue;
      const e = this.effect(i);
      sum += e;
      if (out) out.push({ label: this.fill(thoughtDef(this.thT[i] - 1).label, p, this.thOther[i]), value: e, untilTick: this.thUntil[i] });
    }
    if (this.moodHook) sum += this.moodHook(p, tick, out);
    const nb = p * NUM_NEEDS;
    for (let n = 0; n < NUM_NEEDS; n++) {
      const v = this.need[nb + n];
      if (this.needRate[nb + n] === 0 || v >= NEED_MILD) continue;
      const d = NEEDS[n];
      const pen = v < NEED_SEVERE ? d.severeV : d.mildV;
      sum += pen;
      if (out) out.push({ label: v < NEED_SEVERE ? d.severe : d.mild, value: pen });
    }
    const a = this.agentOf[p];
    if (a >= 0) {
      const ag = this.sim.agents;
      const h = ag.hunger[a];
      if (h >= 140) {
        const pen = h >= 190 ? -20 : -6;
        sum += pen;
        if (out) out.push({ label: h >= 190 ? "Se muere de hambre" : "Tiene hambre", value: pen });
      }
      if (ag.fatigue[a] >= 190) {
        sum -= 6;
        if (out) out.push({ label: "Agotado", value: -6 });
      }
    }
    return clamp(sum, -100, 100);
  }

  private fill(text: string, p: number, other: number): string {
    if (!text.includes("{")) return text;
    return text
      .replace("{o}", other > 0 ? (this.sim.names[other - 1] ?? "alguien") : "alguien")
      .replace("{skill}", other < 0 ? SKILL_LABEL[SKILLS[-other - 1]].toLowerCase() : "su oficio")
      .replace("{mat}", MATERIALS[this.like[p * 4]].label.toLowerCase());
  }

  // ===========================================================================================
  // Sistemas
  // ===========================================================================================

  /** Reconstruye persona→colono y detecta muertes nuevas (transición a Activity.Dead). */
  private sync(): void {
    const ag = this.sim.agents;
    const map = this.agentOf;
    map.fill(-1);
    this.bodies.length = 0;
    const newly: number[] = [];
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Free) continue;
      const p = ag.nameId[a];
      if (p < 0 || p >= this.count) continue;
      map[p] = a;
      if (ag.activity[a] === Activity.Dead) {
        if (this.bodies.length < 64) this.bodies.push(ag.pos[a]);
        if (!this.dead[p]) newly.push(p);
      }
    }
    for (const p of newly) this.dead[p] = 1;
    for (const p of newly) this.onDeath(p);
  }

  private alive(p: number, tier: Tier = Tier.Detailed): number {
    const a = this.agentOf[p];
    if (a < 0 || this.dead[p]) return -1;
    const ag = this.sim.agents;
    return ag.tier[a] === tier && ag.activity[a] !== Activity.Dead ? a : -1;
  }

  /** Muerte: pensamientos para quienes tenían relación (y un poco para toda la colonia). */
  private onDeath(p: number): void {
    this.brk[p] = Break.None;
    const sim = this.sim;
    let griever = -1;
    let griefV = 0;
    // Una muerte de vejez pesa menos a parientes y amigos (no a la pareja ni a los padres).
    const oldAge = DEATH_CAUSES[this.deathCause[p]] === "vejez" && this.deathTick[p] > 0;
    for (let q = 0; q < this.count; q++) {
      if (q === p || this.dead[q] || this.agentOf[q] < 0) continue;
      const kind = this.relationKind(q, p);
      const parentOf = this.mother[p] === q + 1 || this.father[p] === q + 1;
      let t: ThoughtId = "murio_colono";
      if (parentOf) t = "murio_hijo";
      else if (kind === RelKind.Pareja) {
        t = "murio_pareja";
        this.mournUntil[q] = sim.tick + MOURNING_TICKS; // luto: un año sin nueva pareja
      } else if (oldAge && (kind === RelKind.Familia || kind === RelKind.Amistad)) t = "murio_anciano";
      else if (kind === RelKind.Familia) t = "murio_familiar";
      else if (kind === RelKind.Amistad) t = "murio_amigo";
      else if (kind === RelKind.Rencor) t = "murio_rival";
      // Rito de la última piedra (saber del Asentamiento): la muerte de alguien lejano ya no apena a todo el clan.
      if (t === "murio_colono" && sim.saber?.unlocked("ritos") === true) continue;
      this.thought(q, t, p);
      // Los compasivos sienten más cualquier muerte.
      if (t === "murio_colono" && this.facet[q * NUM_FACETS + F.empatia] >= TRAIT_HIGH) this.thought(q, t, p);
      const v = -thoughtDef(T(t)).mood;
      if (v > griefV) {
        griefV = v;
        griever = q;
      }
    }
    if (griever >= 0 && griefV >= 14) {
      const kind = this.relationKind(griever, p);
      const what =
        this.mother[p] === griever + 1 || this.father[p] === griever + 1
          ? "a su hijo"
          : kind === RelKind.Pareja
            ? "a su pareja"
            : kind === RelKind.Familia
              ? "a alguien de su sangre"
              : "a su amigo";
      sim.say(`${sim.names[griever]} llora ${what}, ${sim.names[p]}.`);
    }
  }

  /** Necesidades, ánimo, estrés y fin de crisis. Cada 10 ticks. */
  runNeeds(): void {
    this.sync();
    // Casillas abiertas bajo tierra: al día cada 10 ticks (así el registro de cambios del mapa no se desborda entre dos
    // días) y, de paso, se recuenta una tajada de páginas: lo escrito en `map.tiles` sin `setTile` (pruebas) se ve en
    // menos de un día, como con el recorrido diario de antes.
    this.openBelow();
    this.verifyOpen();
    const ag = this.sim.agents;
    const tick = this.sim.tick;
    for (let p = 0; p < this.count; p++) {
      const a = this.alive(p);
      if (a < 0) continue;
      this.updateNeeds(p, ag.activity[a], ag.job[a] >= 0);
      this.expireThoughts(p, tick);
      this.updateMood(p);
      if (this.brk[p] !== Break.None) {
        if (tick >= this.brkUntil[p]) this.endBreak(p);
      } else this.updateStress(p);
    }
  }

  /**
   * N1: solo caducan pensamientos y se recalcula el ánimo (sin estrés ni crisis). Escalonado: cada pasada mira
   * 1 de cada SIMPLE_SLICES personas, así cada N1 se actualiza cada period × SIMPLE_SLICES ticks sin el pico
   * de recorrer a 10 000 de una vez (AUD3 #5).
   */
  runSimple(): void {
    this.sync();
    const tick = this.sim.tick;
    const slice = Math.floor(tick / PEOPLE_SIMPLE_PERIOD) % SIMPLE_SLICES;
    for (let p = slice; p < this.count; p += SIMPLE_SLICES) {
      if (this.alive(p, Tier.Simple) < 0) continue;
      this.expireThoughts(p, tick);
      this.moodV[p] = this.targetMood(p);
    }
  }

  private expireThoughts(p: number, tick: number): void {
    const base = p * MAX_THOUGHTS;
    for (let k = 0; k < MAX_THOUGHTS; k++) {
      const i = base + k;
      if (this.thT[i] !== 0 && this.thUntil[i] <= tick) this.thT[i] = 0;
    }
  }

  private updateNeeds(p: number, act: number, hasJob: boolean): void {
    const nb = p * NUM_NEEDS;
    const rate = this.needRate;
    const need = this.need;
    // Sin cierres por llamada (antes, dos por persona y pasada: unos 15 MB de basura por día de juego con 500 N0).
    const awake = act !== Activity.Sleeping;
    // Compañía: cae despierto (cada 20 ticks); la llenan las charlas y, un poco, tener gente cerca.
    // (Esta pasada corre con tick ≡ 7 mod 10: hace falta el Math.floor para que alterne.)
    if (awake && Math.floor(this.sim.tick / 10) % 2 === 0) decNeed(need, nb + N.social, rate[nb + N.social]);
    // Ocio: cae trabajando; se recupera sin trabajo (pasear, descansar) y un poco durmiendo.
    if (act === Activity.Working || hasJob) decNeed(need, nb + N.ocio, rate[nb + N.ocio]);
    else incNeed(need, nb + N.ocio, act === Activity.Sleeping ? 2 : 8);
    // Fe: los devotos rezan cuando están libres.
    if (rate[nb + N.fe] > 0) {
      if (awake) decNeed(need, nb + N.fe, rate[nb + N.fe]);
      if (act === Activity.Idle && !hasJob && need[nb + N.fe] < 500) {
        incNeed(need, nb + N.fe, 40);
        if (need[nb + N.fe] >= 500) this.thought(p, "rezo");
      }
    }
    // Crear: se llena con trabajos creativos (addXp), un poco en ratos libres (tallar, garabatear)
    // y del todo con un ánimo creativo.
    if (rate[nb + N.crear] > 0) {
      if (awake) decNeed(need, nb + N.crear, rate[nb + N.crear]);
      if (act === Activity.Idle && !hasJob && need[nb + N.crear] < CREATE_SATISFIED) {
        incNeed(need, nb + N.crear, 4);
        // Terminó una figurita tallada en sus ratos libres.
        if (need[nb + N.crear] >= CREATE_SATISFIED) this.thought(p, "creo_algo");
      }
    }
    if (this.brk[p] === Break.Creativo) incNeed(need, nb + N.crear, 20);
  }

  private updateMood(p: number): void {
    const target = this.targetMood(p);
    const m = this.moodV[p];
    this.moodV[p] = m < target ? Math.min(target, m + MOOD_STEP) : Math.max(target, m - MOOD_STEP);
  }

  /** Estrés: sube con ánimo bajo (filtrado por ansiedad y resiliencia), baja con ánimo alto. */
  private updateStress(p: number): void {
    const fb = p * NUM_FACETS;
    const m = this.moodV[p];
    let s = this.stress[p];
    if (m < STRESS_MOOD) {
      const vuln = 40 + idiv(this.facet[fb + F.ansiedad] * 6, 10) + idiv((100 - this.facet[fb + F.resiliencia]) * 6, 10);
      s += idiv((STRESS_MOOD - m) * 2 * vuln, 100);
    } else if (m > 10) s -= m - 5;
    else s -= 3 + (m > 0 ? m : 0);
    this.stress[p] = clamp(s, 0, 10000);
  }

  /** Crisis por estrés e inspiraciones por buen ánimo. Cada 50 ticks. */
  runBreaks(): void {
    const r = this.rng;
    for (let p = 0; p < this.count; p++) {
      if (this.alive(p) < 0 || this.brk[p] !== Break.None || this.sim.tick < this.brkUntil[p] + BREAK_COOLDOWN) continue;
      const s = this.stress[p];
      if (s >= 7000) {
        if (r.int(100) < idiv(s - 6500, 100)) this.startBreak(p, this.pickBreak(p, r));
      } else if (this.moodV[p] >= 60 && s < 1000 && this.facet[p * NUM_FACETS + F.imaginacion] >= 60) {
        if (r.int(2000) < 3) this.startBreak(p, Break.Creativo);
      }
    }
  }

  /**
   * La personalidad decide la crisis: coléricos → rabieta, sombríos → melancolía, temerosos → huida.
   * El ánimo creativo ya no sale del estrés: es una inspiración que solo llega con buen ánimo (runBreaks).
   */
  private pickBreak(p: number, r: Rng): Break {
    const fb = p * NUM_FACETS;
    const fa = (f: number) => this.facet[fb + f];
    const w0 = Math.max(1, 10 + (fa(F.colera) - 50) + idiv(50 - fa(F.templanza), 2));
    const w1 = Math.max(1, 10 + (50 - fa(F.alegria)) + idiv(fa(F.ansiedad) - 50, 2));
    const w2 = Math.max(1, 5 + (50 - fa(F.valentia)) + idiv(fa(F.aventura) - 50, 2));
    let x = r.int(w0 + w1 + w2);
    if ((x -= w0) < 0) return Break.Rabieta;
    if ((x -= w1) < 0) return Break.Melancolia;
    return Break.Huida;
  }

  private startBreak(p: number, b: Break): void {
    const sim = this.sim;
    const def = BREAKS[b];
    this.brk[p] = b;
    this.brkUntil[p] = sim.tick + def.duration;
    // Motivo principal: lo que más resta al ánimo.
    const reasons: Reason[] = [];
    this.targetMood(p, reasons);
    let worst: Reason | null = null;
    for (const r of reasons) if (r.value < 0 && (!worst || r.value < worst.value)) worst = r;
    const name = sim.names[p] ?? "Alguien";
    const text = def.text.replace("{n}", name).replace("{m}", worst ? lowerFirst(worst.label, sim.names) : "todo a la vez");
    sim.addCard({ title: `${def.title}: ${name}`, text, options: [], personId: p, gravity: b === Break.Creativo ? "buena" : "mala" });
    if (b !== Break.Creativo) sim.emit({ type: "crisis", person: p, label: def.label });
    sim.say(b === Break.Creativo ? `${name} rebosa de ideas: trabaja con ánimo creativo.` : `${name} sufre una crisis: ${def.label.toLowerCase()}.`);
  }

  private endBreak(p: number): void {
    const b = this.brk[p];
    this.brk[p] = Break.None;
    if (b !== Break.Creativo) this.sim.emit({ type: "crisis.end", person: p });
    if (b === Break.Creativo) {
      this.stress[p] = idiv(this.stress[p], 4);
      this.need[p * NUM_NEEDS + N.crear] = NEED_MAX;
      this.thought(p, "obra_terminada");
      this.sim.say(`${this.sim.names[p]} terminó la obra que imaginaba.`);
    } else {
      this.stress[p] = idiv(this.stress[p] * 4, 10);
      this.thought(p, "desahogo");
    }
  }

  /** Charlas, rabietas y miedo a la soledad. Cada 20 ticks. */
  runSocial(): void {
    const sim = this.sim;
    const m = sim.map;
    const ag = sim.agents;
    const cw = (m.w + 3) >> CELL_SHIFT;
    const ch = (m.h + 3) >> CELL_SHIFT;
    const plane = m.w * m.h;
    // Fase 6c-3: el mapa creció hacia abajo (src/core/marco): la rejilla se agranda y se vacía entera.
    if (this.cellHead.length < cw * ch * m.d) {
      this.cellHead = new Int32Array(cw * ch * m.d).fill(-1);
      this.cellUsedN = 0;
    }
    const head = this.cellHead;
    // Fase 6c (PERF-MAPA-03): solo se vacían las celdas que se usaron la vez anterior (la rejilla entera son 2 MB en
    // 384 × 384 × 56). Toda celda escrita queda en `cellUsed`.
    const used = this.cellUsed;
    // Sin lista (la primera pasada, o una partida guardada antes de la lista), se vacía entera.
    if (this.cellUsedN === 0) head.fill(-1);
    else for (let k = 0; k < this.cellUsedN; k++) head[used[k]] = -1;
    let nu = 0;
    const next = this.cellNext;
    // Rejilla de personas despiertas (cada celda queda en orden de id).
    for (let p = this.count - 1; p >= 0; p--) {
      const a = this.alive(p);
      if (a < 0 || ag.activity[a] === Activity.Sleeping) continue;
      const pos = ag.pos[a];
      const z = (pos / plane) | 0;
      const rem = pos - z * plane;
      const y = (rem / m.w) | 0;
      const x = rem - y * m.w;
      const c = (z * ch + (y >> CELL_SHIFT)) * cw + (x >> CELL_SHIFT);
      if (head[c] < 0) used[nu++] = c;
      next[p] = head[c];
      head[c] = p;
    }
    this.cellUsedN = nu;
    const r = this.rng;
    const cand = this.cand;
    for (let p = 0; p < this.count; p++) {
      const a = this.alive(p);
      if (a < 0 || ag.activity[a] === Activity.Sleeping) continue;
      const raging = this.brk[p] === Break.Rabieta;
      const wantsChat = raging
        ? r.int(100) < 40
        : !this.inBreak(p) && r.int(200) < 2 + idiv(this.facet[p * NUM_FACETS + F.sociabilidad], 10);
      const pos = ag.pos[a];
      const z = (pos / plane) | 0;
      const rem = pos - z * plane;
      const y = (rem / m.w) | 0;
      const x = rem - y * m.w;
      let n = 0; // vecinos a distancia de charla
      let company = false; // alguien a distancia de compañía
      const cx0 = Math.max(0, (x - COMPANY_RANGE) >> CELL_SHIFT);
      const cx1 = Math.min(cw - 1, (x + COMPANY_RANGE) >> CELL_SHIFT);
      const cy0 = Math.max(0, (y - COMPANY_RANGE) >> CELL_SHIFT);
      const cy1 = Math.min(ch - 1, (y + COMPANY_RANGE) >> CELL_SHIFT);
      for (let cy = cy0; cy <= cy1; cy++)
        for (let cx = cx0; cx <= cx1; cx++)
          for (let q = head[(z * ch + cy) * cw + cx]; q >= 0 && n < cand.length; q = next[q]) {
            if (q === p) continue;
            const qp = ag.pos[this.agentOf[q]] - z * plane;
            const qy = (qp / m.w) | 0;
            const dx = Math.abs(qp - qy * m.w - x);
            const dy = Math.abs(qy - y);
            if (dx > COMPANY_RANGE || dy > COMPANY_RANGE) continue;
            company = true;
            if (!wantsChat) break;
            if (dx <= SOCIAL_RANGE && dy <= SOCIAL_RANGE) cand[n++] = q;
          }
      const sk = p * NUM_NEEDS + N.social;
      if (company) this.need[sk] = Math.min(NEED_MAX, this.need[sk] + 6);
      else if (this.fear[p] === FEAR.soledad) this.thought(p, "miedo_soledad");
      if (!wantsChat || n === 0) continue;
      // Se busca a los suyos (CHARLA_BUSCA): a veces charla con quien más aprecia de los de cerca, fuera de la familia.
      let q = cand[r.int(n)];
      if (!raging && n > 1 && r.int(CHARLA_BUSCA) === 0) {
        let bv = this.isKin(p, q) ? -1000 : this.opinion(p, q);
        for (let k = 0; k < n; k++) {
          const o = this.isKin(p, cand[k]) ? -1000 : this.opinion(p, cand[k]);
          if (o > bv) {
            bv = o;
            q = cand[k];
          }
        }
      }
      if (raging) this.insult(p, q, true);
      else this.chat(p, q, r);
    }
  }

  private insult(p: number, q: number, rage: boolean): void {
    this.thought(q, "insultado", p);
    this.changeOpinion(q, p, -10);
    this.changeOpinion(p, q, -3);
    if (rage) this.thought(q, "presencio_rabieta", p);
  }

  /** Una charla: la calidad depende de valores compartidos, cortesía, cólera, humor y opinión previa. */
  private chat(p: number, q: number, r: Rng): void {
    const fp = p * NUM_FACETS;
    const fq = q * NUM_FACETS;
    let dist = 0;
    for (let v = 0; v < NUM_VALUES; v++) dist += Math.abs(this.value[p * NUM_VALUES + v] - this.value[q * NUM_VALUES + v]);
    const quality =
      r.int(100) +
      20 -
      idiv(dist, 10) +
      idiv(this.facet[fp + F.cortesia] - 50, 5) +
      idiv(this.facet[fq + F.cortesia] - 50, 10) -
      idiv(this.facet[fp + F.colera] - 50, 5) +
      idiv(this.facet[fp + F.humor] - 50, 10) +
      idiv(this.opinion(p, q) + this.opinion(q, p), 10);
    for (const x of [p, q]) this.need[x * NUM_NEEDS + N.social] = Math.min(NEED_MAX, this.need[x * NUM_NEEDS + N.social] + 300);
    this.charlaTick[p] = this.charlaTick[q] = this.sim.tick;
    this.charlaCon[p] = q;
    this.charlaCon[q] = p;
    this.addXp(p, SKILL_SOCIAL, 4);
    if (quality < 10 && this.facet[fp + F.colera] >= 60) {
      this.insult(p, q, false);
    } else if (quality < 20) {
      this.thought(p, "discusion", q);
      this.thought(q, "discusion", p);
      // Ronda de los mayores (saber del Asentamiento): la discusión deja la mitad de rencor, si hay círculo donde
      // sentarse (fase 6e, tajada 3: systems/vista.ts lo pone junto al fuego; sin ese módulo, basta el saber).
      const g = vistaGanchos(this.sim);
      const circ = g ? g.circulo() : 0;
      const half = this.sim.saber?.unlocked("consejo") === true && circ >= 0 ? 2 : 1;
      if (half === 2 && g) g.usar("consejo", this.agentOf[p] ?? -1, circ);
      this.changeOpinion(p, q, -idiv(4 + r.int(4), half));
      this.changeOpinion(q, p, -idiv(4 + r.int(4), half));
    } else {
      const gain = quality >= 60 ? 5 : 3;
      this.changeOpinion(p, q, gain + idiv(this.facet[fp + F.empatia], 50));
      this.changeOpinion(q, p, gain + idiv(this.facet[fq + F.empatia], 50));
      const close = (k: number) => k === RelKind.Amistad || k === RelKind.Pareja || k === RelKind.Familia;
      this.thought(p, close(this.relationKind(p, q)) ? "charla_amigo" : "charla_agradable", q);
      this.thought(q, close(this.relationKind(q, p)) ? "charla_amigo" : "charla_agradable", p);
      this.maybeCouple(p, q, r);
    }
  }

  private maybeCouple(p: number, q: number, r: Rng): void {
    if (this.relationKind(p, q) !== RelKind.Amistad || this.relationKind(q, p) !== RelKind.Amistad) return;
    if (this.opinion(p, q) < 60 || this.opinion(q, p) < 60) return;
    if (this.livingPartner(p) >= 0 || this.livingPartner(q) >= 0) return;
    // Luto por la pareja muerta, y nada de parejas entre padres e hijos o hermanos.
    const tick = this.sim.tick;
    if (this.mournUntil[p] > tick || this.mournUntil[q] > tick || this.isKin(p, q)) return;
    if (this.ageOf(p) < 25 || this.ageOf(q) < 25 || r.int(100) >= 8) return;
    this.formCouple(p, q);
  }

  /** p y q pasan a ser pareja (charla o cortejo). Con colonia grande, solo el registro. */
  private formCouple(p: number, q: number): void {
    // La relación vieja con una pareja muerta queda como familia (sigue en la ficha como difunto).
    for (const x of [p, q]) {
      const old = this.deadPartnerSlot(x);
      if (old >= 0) this.relK[old] = RelKind.Familia;
    }
    this.relK[this.relIndex(p, q)] = RelKind.Pareja;
    this.relK[this.relIndex(q, p)] = RelKind.Pareja;
    this.thought(p, "pareja_nueva", q);
    this.thought(q, "pareja_nueva", p);
    const sim = this.sim;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Pareja, i: 1, a: Math.min(p, q), b: Math.max(p, q) });
    if (sim.agents.alive <= CARD_POP_LIMIT)
      sim.addCard({ title: "Nueva pareja", text: `${sim.names[p]} y ${sim.names[q]} se buscan a todas horas. Ahora son pareja.`, options: [], personId: p, gravity: "buena", ...conCita(sim, p, q, undefined, undefined, false) });
    sim.say(`${sim.names[p]} y ${sim.names[q]} son pareja.`);
    for (const x of [p, q]) if (GOALS[this.goal[x]].check === "pareja") this.completeGoal(x);
  }

  /** Miedos y cadáveres a la vista. Cada 50 ticks. */
  runSurroundings(): void {
    const sim = this.sim;
    const m = sim.map;
    const ag = sim.agents;
    const plane = m.w * m.h;
    const bodies = this.bodies;
    for (let p = 0; p < this.count; p++) {
      const a = this.alive(p);
      if (a < 0) continue;
      const pos = ag.pos[a];
      const z = (pos / plane) | 0;
      const x = pos % m.w;
      const y = ((pos / m.w) | 0) % m.h;
      const fear = this.fear[p];
      if (fear === FEAR.oscuridad && z >= DARK_DEPTH) this.thought(p, "miedo_oscuridad");
      else if (fear === FEAR.cielo && z === 0) this.thought(p, "miedo_cielo");
      else if (
        fear === FEAR.agua &&
        ((x > 0 && m.tiles[pos - 1] === Tile.Water) ||
          (x < m.w - 1 && m.tiles[pos + 1] === Tile.Water) ||
          (y > 0 && m.tiles[pos - m.w] === Tile.Water) ||
          (y < m.h - 1 && m.tiles[pos + m.w] === Tile.Water))
      )
        this.thought(p, "miedo_agua");
      for (let k = 0; k < bodies.length; k++) {
        const b = bodies[k];
        if (((b / plane) | 0) !== z) continue;
        const bx = b % m.w;
        const by = ((b / m.w) | 0) % m.h;
        if (Math.abs(bx - x) <= CORPSE_RANGE && Math.abs(by - y) <= CORPSE_RANGE) {
          this.thought(p, "vio_cadaver");
          break;
        }
      }
    }
  }

  /** Óxido de habilidades sin uso y metas de vida que se cumplen solas. Cada 200 ticks. */
  runSkills(): void {
    const sim = this.sim;
    const tick = sim.tick;
    const plane = sim.map.w * sim.map.h;
    const fade = Math.floor(tick / 200) % OPINION_FADE_EVERY === 0;
    for (let p = 0; p < this.count; p++) {
      const a = this.alive(p);
      if (a < 0) continue;
      const sb = p * NUM_SKILLS;
      for (let s = 0; s < NUM_SKILLS; s++) {
        const k = sb + s;
        const lv = this.skill[k];
        if (lv < DECAY_FROM_LEVEL || tick - this.used[k] < DECAY_AFTER) continue;
        const loss = (lv - DECAY_FROM_LEVEL + 1) * 200; // centésimas
        if (this.xp[k] >= loss) this.xp[k] -= loss;
        else {
          this.skill[k] = lv - 1;
          this.xp[k] = idiv(xpForLevel(lv - 1) * 100 * 3, 4);
        }
      }
      if (fade) this.fadeOpinions(p);
      if (this.goalDone[p]) continue;
      const check = GOALS[this.goal[p]].check;
      if (
        (check === "amigos" && this.countKind(p, RelKind.Amistad) >= GOAL_FRIENDS) ||
        (check === "pareja" && this.countKind(p, RelKind.Pareja) > 0) ||
        (check === "hondo" && ((sim.agents.pos[a] / plane) | 0) >= sim.map.d - 1) ||
        (check === "tierra" && this.skill[sb + SKILL_FARM] >= GOAL_FARM_LEVEL)
      )
        this.completeGoal(p);
    }
  }

  /** Sin trato, las opiniones de conocidos, amigos y rivales se enfrían (la familia y la pareja no). */
  private fadeOpinions(p: number): void {
    const base = p * MAX_RELATIONS;
    for (let k = 0; k < MAX_RELATIONS; k++) {
      const i = base + k;
      const kind = this.relK[i];
      if (this.relO[i] === 0 || kind === RelKind.Familia || kind === RelKind.Pareja) continue;
      const o = this.relO[i] - 1;
      const op = this.relOp[i];
      if (op !== 0) this.changeOpinionRaw(i, op > 0 ? -1 : 1);
      // Los conocidos muertos o indiferentes se olvidan.
      if (kind === RelKind.Conocido && (this.relOp[i] === 0 || this.dead[o])) this.relO[i] = 0;
    }
  }

  private completeGoal(p: number): void {
    if (this.goalDone[p]) return;
    this.goalDone[p] = 1;
    this.thought(p, "meta_cumplida");
    const sim = this.sim;
    sim.addCard({
      title: "Una meta cumplida",
      text: `${sim.names[p]} cumplió lo que más deseaba en la vida: ${GOALS[this.goal[p]].label.toLowerCase()}. Hoy está en paz.`,
      options: [],
      personId: p,
      gravity: "buena",
    });
    sim.say(`${sim.names[p]} cumplió la meta de su vida.`);
  }

  // ===========================================================================================
  // Vida: etapas, embarazo, nacimientos, vejez, crianza y linaje (fase 3, people/life.ts)
  // ===========================================================================================

  /** Etapa de la vida según la edad. */
  stageOf(p: number): Stage {
    const age = this.ageOf(p);
    return age < ADULT_AGE ? Stage.Nino : age >= ELDER_AGE ? Stage.Anciano : Stage.Adulto;
  }

  lifeStage(id: number): number {
    return this.valid(id) ? this.stageOf(id) : Stage.Adulto;
  }

  /** Los niños pequeños no trabajan; desde CHILD_WORK_AGE ayudan a recolectar y cultivar. */
  canWork(id: number, skill: number): boolean {
    if (!this.valid(id)) return true;
    const age = this.ageOf(id);
    if (age >= ADULT_AGE) return true;
    return age >= CHILD_WORK_AGE && (skill === SKILL_FARM || skill === SKILL_PESCA);
  }

  /** Pareja viva (persona) o -1. */
  livingPartner(p: number): number {
    const base = p * MAX_RELATIONS;
    for (let k = 0; k < MAX_RELATIONS; k++) {
      const i = base + k;
      if (this.relO[i] !== 0 && this.relK[i] === RelKind.Pareja && !this.dead[this.relO[i] - 1]) return this.relO[i] - 1;
    }
    return -1;
  }

  private deadPartnerSlot(p: number): number {
    const base = p * MAX_RELATIONS;
    for (let k = 0; k < MAX_RELATIONS; k++) {
      const i = base + k;
      if (this.relO[i] !== 0 && this.relK[i] === RelKind.Pareja && this.dead[this.relO[i] - 1]) return i;
    }
    return -1;
  }

  /** ¿Son padre/madre e hijo, o hermanos (comparten un progenitor)? */
  isKin(p: number, q: number): boolean {
    const mp = this.mother[p], fp = this.father[p], mq = this.mother[q], fq = this.father[q];
    if (mp === q + 1 || fp === q + 1 || mq === p + 1 || fq === p + 1) return true;
    return (mp !== 0 && (mp === mq || mp === fq)) || (fp !== 0 && (fp === mq || fp === fq));
  }

  /** Hijos (personas) en orden de id. */
  childrenOf(p: number): number[] {
    const out: number[] = [];
    for (let q = 0; q < this.count; q++) if (this.mother[q] === p + 1 || this.father[q] === p + 1) out.push(q);
    return out;
  }

  lineage(id: number): Lineage {
    if (!this.valid(id)) return { mother: -1, father: -1, children: [], generation: 0 };
    return { mother: this.mother[id] - 1, father: this.father[id] - 1, children: this.childrenOf(id), generation: this.gen[id] };
  }

  /** Persona viva con colono (cualquier nivel de detalle), o -1. */
  private livingAgent(p: number): number {
    const a = this.agentOf[p];
    if (a < 0 || this.dead[p]) return -1;
    const ag = this.sim.agents;
    return ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead ? a : -1;
  }

  /** Colono que cuida al niño: madre, padre o el pariente adulto vivo de mayor opinión. -1 si no hay. */
  guardianAgent(id: number): number {
    if (!this.valid(id) || this.stageOf(id) !== Stage.Nino) return -1;
    for (const par of [this.mother[id] - 1, this.father[id] - 1]) {
      if (par >= 0) {
        const a = this.livingAgent(par);
        if (a >= 0 && this.sim.agents.tier[a] === Tier.Detailed) return a;
      }
    }
    let best = -1;
    let bv = -1000;
    const base = id * MAX_RELATIONS;
    for (let k = 0; k < MAX_RELATIONS; k++) {
      const i = base + k;
      if (this.relO[i] === 0 || this.relK[i] !== RelKind.Familia) continue;
      const o = this.relO[i] - 1;
      const a = this.livingAgent(o);
      if (a < 0 || this.sim.agents.tier[a] !== Tier.Detailed || this.ageOf(o) < ADULT_AGE) continue;
      if (this.relOp[i] > bv) {
        bv = this.relOp[i];
        best = a;
      }
    }
    return best;
  }

  /**
   * Lugar excavado bajo tierra (casillas caminables con z ≥ 1). Con `daily`, el valor se reusa mientras no
   * cambie el día (la pasada de vida escalonada lo pide 24 veces por día; recorrer el mapa cuesta).
   */
  private dugSpace(daily = false): number {
    const day = Math.floor(this.sim.tick / TICKS_PER_DAY);
    if (daily && this.dugDay === day) return this.dugN;
    this.dugN = this.openBelow();
    this.dugDay = day;
    return this.dugN;
  }

  /**
   * Casillas no sólidas bajo la superficie (z ≥ 1), al día. Fase 6c (PERF-MAPA-03): antes se recorría el mapa entero
   * una vez por día (13 ms en 384 × 384 × 56); ahora se lleva una cuenta por página de 256 casillas y solo se recuentan
   * las páginas de las casillas que cambiaron de caminabilidad (`map.changeLog`, como los caminos). Si el registro se
   * desbordó o la versión cambió por otra vía (carga), se recuenta todo. Mismo número que el recorrido entero.
   */
  openBelow(): number {
    const m = this.sim.map;
    if (this.openVer === m.version && this.openSeq === m.changeSeq) return this.openN;
    const dv = m.version - this.openVer;
    const ds = m.changeSeq - this.openSeq;
    const pages = this.openPg;
    if (this.openVer >= 0 && pages && dv > 0 && dv === ds && ds <= CHANGE_LOG_SIZE) {
      const log = m.changeLog;
      let n = this.openN;
      let last = -1;
      for (let s = m.changeSeq - ds; s < m.changeSeq; s++) {
        const pg = log[s & (CHANGE_LOG_SIZE - 1)] >>> OPEN_PAGE_SHIFT;
        if (pg === last) continue;
        last = pg;
        const c = this.countOpenPage(pg);
        n += c - pages[pg];
        pages[pg] = c;
      }
      this.openN = n;
    } else {
      const np = (m.size + (1 << OPEN_PAGE_SHIFT) - 1) >>> OPEN_PAGE_SHIFT;
      const pg = (this.openPg = pages && pages.length === np ? pages : new Uint16Array(np));
      let n = 0;
      for (let p = 0; p < np; p++) n += pg[p] = this.countOpenPage(p);
      this.openN = n;
    }
    this.openVer = m.version;
    this.openSeq = m.changeSeq;
    return this.openN;
  }

  /** Recuenta la siguiente tajada de páginas de openBelow (todas en OPEN_VERIFY_SLICES llamadas). */
  private verifyOpen(): void {
    const pages = this.openPg;
    if (!pages) return;
    const np = pages.length;
    let pg = this.openCursor % np;
    let n = this.openN;
    for (let k = Math.ceil(np / OPEN_VERIFY_SLICES); k > 0; k--) {
      const c = this.countOpenPage(pg);
      n += c - pages[pg];
      pages[pg] = c;
      if (++pg === np) pg = 0;
    }
    this.openN = n;
    this.openCursor = pg;
  }

  /** Casillas no sólidas de la página `pg` que están bajo la superficie. */
  private countOpenPage(pg: number): number {
    const m = this.sim.map;
    const tiles = m.tiles;
    const solid = SOLID;
    const a = Math.max(pg << OPEN_PAGE_SHIFT, m.w * m.h);
    const b = Math.min((pg + 1) << OPEN_PAGE_SHIFT, m.size);
    let n = 0;
    for (let i = a; i < b; i++) n += solid[tiles[i]] ^ 1;
    return n;
  }

  /**
   * Estado del crecimiento de la colonia para la interfaz y las pruebas: vivos, cupo por lugar, factores de
   * comida y lugar (%) y la causa principal si no pueden nacer niños (`reason`, con su forma corta `short` para
   * Pendientes). `daily`: lugar medido una vez por día (pasada de vida). `withReason` = false: solo los factores (la
   * pasada de vida no necesita la causa en cada tajada).
   */
  growthStatus(
    daily = false,
    withReason = true,
  ): { alive: number; housing: number; food: number; space: number; reason: string | null; short: string | null } {
    const alive = this.sim.agents.alive;
    const housing = housingFor(this.dugSpace(daily));
    const food = foodFactor(this.sim.stock.food, alive);
    const space = spaceFactor(alive, housing);
    const out = { alive, housing, food, space, reason: null as string | null, short: null as string | null };
    if (!withReason || alive === 0) return out;
    if (food === 0) {
      const d = Math.trunc((this.sim.stock.food * 10) / alive) / 10;
      out.reason = `Falta comida guardada: hay para ${fmtDays(d)} por cabeza y con menos de ${FOOD_DAYS_MIN} días ninguna pareja busca tener hijos.`;
      out.short = "Sin hijos: falta comida guardada";
      return out;
    }
    if (space === 0) {
      out.reason = "No queda lugar para más familias: hay que excavar más salas.";
      out.short = "Sin hijos: falta lugar (excava salas)";
      return out;
    }
    const f = this.familyOutlook();
    if (f.fertileCouples > 0) return out;
    const n = this.sim.names;
    if (f.pair) {
      const [a, b] = f.pair;
      out.reason = `No hay parejas en edad de tener hijos. ${n[a]} y ${n[b]} podrían formar una, pero todavía no se buscan: se acercan charlando y comiendo juntos.`;
      out.short = "Sin hijos: todavía no hay parejas jóvenes";
      return out;
    }
    const missing = f.missing === Sex.Mujer ? "mujeres jóvenes" : f.missing === Sex.Hombre ? "hombres jóvenes" : "jóvenes";
    out.reason =
      (f.couples > 0 ? "Las parejas que hay ya no están en edad de tener hijos, y no" : "No") +
      ` hay con quién formar una familia nueva: faltan ${missing}. Pueden llegar de otros clanes en primavera y verano, si sobra comida y lugar.`;
    out.short = `Sin hijos: faltan ${missing}`;
    return out;
  }

  /**
   * Familias que pueden tener hijos (la causa de growthStatus y la métrica "familias_posibles" del director): parejas
   * vivas en edad fértil, más los pares que podrían formarse entre solteros en edad fértil (sin parentesco ni mucha
   * diferencia de edad), contados sin repetir a nadie. `pair`: el primero de esos pares; `missing`: el sexo que falta
   * entre los solteros fértiles (−1 si ninguno). Una vez por tick; O(vivos + solteros²) con tope de 64 solteros.
   */
  familyOutlook(): { couples: number; fertileCouples: number; possible: number; pair: [number, number] | null; missing: number } {
    const tick = this.sim.tick;
    if (this.familyCache && this.familyTick === tick) return this.familyCache;
    let couples = 0;
    let fertileCouples = 0;
    const women: number[] = [];
    const men: number[] = [];
    // Fase 6c (PERF-MAPA-03): con 10 000 personas esta vuelta costaba 1,4 ms cada 10 ticks. Mismo resultado, más
    // barato: los hombres solo importan para la lista de solteros (si ya está llena, no se miran), y las condiciones
    // baratas (edad, fertilidad) van antes de buscar la pareja.
    const sex = this.sex;
    for (let p = 0; p < this.count; p++) {
      const fem = sex[p] === Sex.Mujer;
      const list = fem ? women : men;
      if (!fem && list.length >= 64) continue;
      if (this.livingAgent(p) < 0) continue;
      const age = this.ageOf(p);
      let partner = -2; // −2 = sin buscar todavía
      if (fem) {
        const h = (partner = this.livingPartner(p));
        if (h >= 0 && this.livingAgent(h) >= 0 && sex[h] === Sex.Hombre) {
          couples++;
          if (fertility(age, Sex.Mujer) * fertility(this.ageOf(h), Sex.Hombre) >= FAMILY_FERTILITY_PCT * 100) fertileCouples++;
        }
      }
      // = single(p) && fertilidad propia ≥ FAMILY_SINGLE_PCT, en el orden más barato.
      if (list.length >= 64 || age < ROMANCE_MIN_AGE || fertility(age, sex[p]) < FAMILY_SINGLE_PCT) continue;
      if (this.mournUntil[p] > tick) continue;
      if ((partner === -2 ? this.livingPartner(p) : partner) >= 0) continue;
      list.push(p);
    }
    let possible = 0;
    let pair: [number, number] | null = null;
    const used = new Set<number>();
    // Cada soltera con el soltero libre de edad más parecida (el par que se nombra es el más natural).
    for (const w of women) {
      let best = -1;
      let gap = Infinity;
      for (const h of men) {
        if (used.has(h) || !this.couldPair(w, h)) continue;
        const d = Math.abs(this.ageOf(w) - this.ageOf(h));
        if (d < gap) {
          gap = d;
          best = h;
        }
      }
      if (best < 0) continue;
      used.add(best);
      possible++;
      pair ??= [w, best];
    }
    const missing = women.length > men.length ? Sex.Hombre : men.length > women.length ? Sex.Mujer : -1;
    this.familyTick = tick;
    this.familyCache = { couples, fertileCouples, possible, pair, missing };
    return this.familyCache;
  }
  private familyTick = -1;
  private familyCache: { couples: number; fertileCouples: number; possible: number; pair: [number, number] | null; missing: number } | null = null;

  /**
   * Pasada de vida, escalonada (LIFE_SLICES por día; ver life.ts): vejez, cambios de etapa, partos, cortejo y
   * embarazos nuevos de las personas de esta fracción (p % LIFE_SLICES); en la primera fracción del día, además,
   * la subida de N1 a N0. Cada persona pasa una vez por día, siempre a la misma hora. Azar solo de
   * sim.stream("personas:vida"), en orden de id dentro de la fracción.
   */
  runLife(): void {
    this.sync();
    const sim = this.sim;
    const ag = sim.agents;
    const tick = sim.tick;
    const r = sim.stream("personas:vida");
    const slice = Math.floor(tick / LIFE_PERIOD) % LIFE_SLICES;
    const S = LIFE_SLICES;

    // 1. Vejez y etapas.
    for (let p = slice; p < this.count; p += S) {
      const a = this.livingAgent(p);
      if (a < 0) continue;
      const age = this.ageOf(p);
      const ppm = oldAgePpmPerDay(age);
      if (ppm > 0 && r.int(1_000_000) < ppm) {
        this.dieOfAge(p, a);
        continue;
      }
      const st = this.stageOf(p);
      const seen = this.stageSeen[p];
      if (seen !== st) {
        this.stageSeen[p] = st;
        if (seen !== 255) this.announceStage(p, st);
      }
    }

    // 2. Partos (también si el otro progenitor ya murió). El parto llega en la fracción de la madre.
    for (let p = slice; p < this.count; p += S) {
      if (this.pregUntil[p] === 0 || tick + 1 < this.pregUntil[p]) continue;
      const a = this.livingAgent(p);
      const by = this.pregBy[p] - 1;
      this.pregUntil[p] = 0;
      this.pregBy[p] = 0;
      if (a < 0) continue;
      this.nextFertile[p] = tick + BIRTH_SPACING_TICKS;
      this.giveBirth(p, by, a, r);
    }

    // 3. Cortejo: adultos sin pareja que se aprecian mutuamente pueden formar una (además de las charlas).
    this.courtship(r, slice);

    // 4. Embarazos nuevos: parejas vivas de distinto sexo, frenadas por la comida y el lugar.
    const g = this.growthStatus(true, false);
    if (slice === 0) this.lifeBlocked = 0;
    for (let w = slice; w < this.count; w += S) {
      if (this.sex[w] !== Sex.Mujer || this.pregUntil[w] !== 0 || tick < this.nextFertile[w]) continue;
      if (this.livingAgent(w) < 0) continue;
      const h = this.livingPartner(w);
      if (h < 0 || this.sex[h] !== Sex.Hombre || this.livingAgent(h) < 0) continue;
      const fert = idiv(fertility(this.ageOf(w), Sex.Mujer) * fertility(this.ageOf(h), Sex.Hombre), 100);
      if (fert === 0) continue;
      if (g.food === 0 || g.space === 0) {
        this.lifeBlocked++;
        continue;
      }
      if (this.inBreak(w) || this.inBreak(h)) continue;
      // Deseo de hijos: el valor "familia" de los dos (50..150 %).
      const desire = clamp(100 + this.value[w * NUM_VALUES + V.familia] + this.value[h * NUM_VALUES + V.familia], 50, 150);
      let ppm = idiv(CONCEIVE_PPM_PER_DAY * fert, 100);
      ppm = idiv(ppm * desire, 100);
      ppm = idiv(ppm * g.food, 100);
      ppm = idiv(ppm * g.space, 100);
      if (r.int(1_000_000) >= ppm) continue;
      this.pregUntil[w] = tick + GESTATION_TICKS + 1;
      this.pregBy[w] = h + 1;
      this.thought(w, "espera_hijo", h);
      this.thought(h, "espera_hijo", w);
      sim.say(`${sim.names[w]} espera un hijo de ${sim.names[h]}.`);
    }
    // La causa se ve: una vez por estación (al cerrar su primer día), si no pueden nacer niños (comida, lugar o
    // nadie en edad de formar familia). Con colonia grande, solo si hay parejas frenadas por comida o lugar.
    if (slice === S - 1 && tick % TICKS_PER_SEASON < TICKS_PER_DAY && (this.lifeBlocked > 0 || sim.agents.alive <= CARD_POP_LIMIT)) {
      const why = this.growthStatus(true).reason;
      if (why) sim.say(why);
    }

    // 5. Nivel de detalle (una vez por día): si sobra lugar en N0, los N1 vivos suben (en orden de colono).
    // Los que importan suben aunque no sobre lugar: lo decide systems/n1.ts, que además suelta su trabajo.
    if (slice !== 0) return;
    let n0 = this.countN0();
    if (n0 < DETAIL_CAP - DETAIL_HYSTERESIS) {
      const n1 = ag.n1.slice(0, ag.n1Count);
      for (let k = 0; k < n1.length && n0 < DETAIL_CAP - DETAIL_HYSTERESIS; k++) {
        const a = n1[k];
        if (ag.activity[a] === Activity.Dead) continue;
        if (this.promoteHook) this.promoteHook(a);
        else ag.setTier(a, Tier.Detailed);
        n0++;
      }
    }
  }

  /** ¿Puede cortejar? Adulto en edad (ROMANCE_MIN_AGE+), vivo, sin pareja viva y sin luto. */
  private single(p: number): boolean {
    return this.livingAgent(p) >= 0 && this.ageOf(p) >= ROMANCE_MIN_AGE && this.mournUntil[p] <= this.sim.tick && this.livingPartner(p) < 0;
  }

  /**
   * Cortejo diario (como el romance de RimWorld, pero sin pantalla aparte): cada hombre sin pareja mira a las
   * mujeres sin pareja a las que aprecia (opinión mutua ≥ ROMANCE_OPINION, edades a ≤ ROMANCE_AGE_GAP años, sin
   * parentesco). La probabilidad crece con el aprecio. A lo sumo una pareja nueva por persona y día.
   */
  private courtship(r: Rng, slice: number): void {
    for (let h = slice; h < this.count; h += LIFE_SLICES) {
      if (this.sex[h] !== Sex.Hombre || !this.single(h)) continue;
      const base = h * MAX_RELATIONS;
      const ah = this.ageOf(h);
      for (let k = 0; k < MAX_RELATIONS; k++) {
        const i = base + k;
        if (this.relO[i] === 0) continue;
        const w = this.relO[i] - 1;
        if (this.sex[w] !== Sex.Mujer || this.relOp[i] < ROMANCE_OPINION) continue;
        const back = this.opinion(w, h);
        if (back < ROMANCE_OPINION || this.relIndex(w, h) < 0 || !this.single(w) || this.isKin(h, w)) continue;
        if (Math.abs(this.ageOf(w) - ah) > ROMANCE_AGE_GAP) continue;
        const avg = idiv(this.relOp[i] + back, 2);
        if (r.int(1_000_000) >= ROMANCE_PPM + (avg - ROMANCE_OPINION) * ROMANCE_PPM_PER_POINT) continue;
        this.formCouple(h, w);
        break;
      }
    }
  }

  private announceStage(p: number, st: Stage): void {
    const sim = this.sim;
    const fem = this.sex[p] === Sex.Mujer;
    if (st === Stage.Adulto) {
      this.thought(p, "se_hizo_adulto");
      sim.say(`${sim.names[p]} ya es ${fem ? "una adulta" : "un adulto"}: puede trabajar en cualquier oficio.`);
    } else if (st === Stage.Anciano) sim.say(`${sim.names[p]} entra en la vejez: trabaja más despacio y enseña mejor.`);
  }

  /** Muerte de vejez: por kill (sistemas) si está instalado; si no, se anota aquí. */
  private dieOfAge(p: number, a: number): void {
    if (this.killHook) {
      this.killHook(a, "vejez");
      return;
    }
    const sim = this.sim;
    const ag = sim.agents;
    ag.activity[a] = Activity.Dead;
    ag.alive--;
    sim.say(`${sim.names[p]} murió de vejez.`);
    const mourners = this.recordDeath(p, "vejez");
    const card = this.deathCard(p, "vejez", mourners);
    if (card) sim.addCard(card);
  }

  /** Carta de muerte: la de vejez es neutra y cuenta la descendencia; con colonia grande, sin carta. */
  deathCard(id: number, cause: string, mourners: string[]): Omit<EventCard, "id" | "tick"> | null | false {
    if (!this.valid(id) || cause !== "vejez") return null;
    const sim = this.sim;
    if (sim.agents.alive > CARD_POP_LIMIT) return false;
    const name = sim.names[id] ?? "Alguien";
    const kids = this.childrenOf(id);
    let grand = 0;
    for (const k of kids) grand += this.childrenOf(k).length;
    const age = this.ageOf(id);
    const desc =
      kids.length === 0
        ? "No deja hijos."
        : `Deja ${kids.length} ${kids.length === 1 ? "hijo" : "hijos"}${grand > 0 ? ` y ${grand} ${grand === 1 ? "nieto" : "nietos"}` : ""}.`;
    const who = mourners.length === 0 ? "" : ` Lo despiden ${mourners.length <= 3 ? mourners.join(", ") : `${mourners.slice(0, 3).join(", ")} y otros`}.`;
    return {
      title: `${name} murió de viejo`,
      text: `${name} se apagó en paz a los ${age} años. ${desc}${who}`,
      options: [],
      personId: id,
      gravity: "neutra",
      cause: `Murió de vejez a los ${age} años.`,
    };
  }

  /**
   * Nombres de pila de los vivos (para no repetirlos mientras se pueda). Se arma una vez por tick y se le suman
   * los recién creados (noteName): con 10 000 personas, armarlo en cada parto costaba milisegundos (AUD3 #5).
   * En un mismo tick nadie muere entre dos partos, así que da lo mismo que recorrer a todos cada vez.
   */
  private livingFirstNames(): Set<string> {
    const names = this.sim.names;
    if (this.firstCache && this.firstTick === this.sim.tick && this.firstLen === names.length) return this.firstCache;
    const out = new Set<string>();
    for (let p = 0; p < this.count; p++) if (!this.dead[p] && this.livingAgent(p) >= 0) out.add(firstNameOf(names[p] ?? ""));
    this.firstCache = out;
    this.firstTick = this.sim.tick;
    this.firstLen = names.length;
    return out;
  }

  /** Suma a la caché de nombres de pila vivos el del colono que se acaba de crear. */
  private noteName(name: string): void {
    if (!this.firstCache || this.firstTick !== this.sim.tick) return;
    this.firstCache.add(firstNameOf(name));
    this.firstLen = this.sim.names.length;
  }

  /** N0 vivos (recorre solo la lista de N0). */
  private countN0(): number {
    const ag = this.sim.agents;
    ag.tierLists();
    let n = 0;
    for (let k = 0; k < ag.n0Count; k++) if (ag.activity[ag.n0[k]] !== Activity.Dead) n++;
    return n;
  }

  /** ¿p y q podrían formar una pareja con hijos? Adultos sin pareja, de distinto sexo, sin parentesco y de edad parecida. */
  private couldPair(p: number, q: number): boolean {
    return this.sex[p] !== this.sex[q] && this.single(q) && !this.isKin(p, q) && Math.abs(this.ageOf(p) - this.ageOf(q)) <= ROMANCE_AGE_GAP;
  }

  /**
   * Adultos de ROMANCE_MIN_AGE a LONELY_MAX_AGE, sin pareja viva, que no tienen en la colonia a nadie con quien
   * podrían formar una familia (distinto sexo, sin pareja, sin parentesco, edad parecida). Es la causa de que una
   * colonia chica se estanque (hermanos entre sí, todos del mismo sexo): el director la usa para los migrantes.
   * Se calcula como mucho una vez por tick; O(solteros²) con un tope de 64 × 64 comparaciones.
   */
  lonelyAdults(): number {
    const tick = this.sim.tick;
    if (tick === this.lonelyTick) return this.lonelyN;
    this.lonelyTick = tick;
    const singles: number[] = [];
    for (let p = 0; p < this.count && singles.length < 64; p++) if (this.single(p) && this.ageOf(p) <= LONELY_MAX_AGE) singles.push(p);
    let n = 0;
    for (const p of singles) {
      let ok = false;
      for (const q of singles) if (q !== p && this.couldPair(p, q)) {
        ok = true;
        break;
      }
      if (!ok) n++;
    }
    this.lonelyN = n;
    return n;
  }

  /**
   * Recién llegado (forastero o migrante del director, efectos llegaColono y llegaMigrantes). Como en Dwarf
   * Fortress, viene de un clan vecino; a diferencia de sus olas al azar, su sexo y su edad equilibran a la
   * colonia: es un adulto joven del sexo que más falta a los solteros sin pareja posible (y, si no hay, del
   * que menos hay entre los adultos). Trae apellido propio y un nombre de pila que no lleva nadie vivo.
   * Azar del flujo "personas:llegadas". Devuelve el agente.
   */
  newcomer(pos: number, origin?: { surname: string; values?: readonly number[] }): number {
    const sim = this.sim;
    const ag = sim.agents;
    const r = sim.stream("personas:llegadas");
    // Lo que falta: por cada soltero sin pareja posible, un voto para el sexo contrario.
    const want = [0, 0];
    const adults = [0, 0];
    const singles: number[] = [];
    for (let p = 0; p < this.count; p++) {
      if (this.livingAgent(p) < 0 || this.ageOf(p) < ROMANCE_MIN_AGE) continue;
      adults[this.sex[p]]++;
      if (this.single(p) && this.ageOf(p) <= LONELY_MAX_AGE && singles.length < 64) singles.push(p);
    }
    for (const p of singles) if (!singles.some((q) => q !== p && this.couldPair(p, q))) want[1 - this.sex[p]]++;
    let sex: number;
    const miss = this.familyOutlook().missing;
    if (want[0] !== want[1]) sex = want[0] > want[1] ? Sex.Mujer : Sex.Hombre;
    // Si no, el sexo que falta entre los solteros en edad de tener hijos (decisión "La colonia no crecía").
    else if (miss >= 0) sex = miss;
    else if (adults[0] !== adults[1]) sex = adults[0] < adults[1] ? Sex.Mujer : Sex.Hombre;
    else sex = r.int(2);
    const age = MIGRANT_AGE_MIN + r.int(MIGRANT_AGE_SPAN);
    const list = sex === Sex.Mujer ? NAMES_F : NAMES_M;
    // Fase 4: con mundo, el apellido y la cultura son los de su clan de origen (world/index.ts, arrivalOrigin).
    const drawn = MIGRANT_SURNAMES[r.int(MIGRANT_SURNAMES.length)];
    const surname = origin?.surname || drawn;
    const name = uniqueName(list, r.int(list.length), surname, nameIndex(sim.names).full, this.livingFirstNames());
    const n0 = this.countN0();
    this.pendingArrival = { sex, age, values: origin?.values };
    let a: number;
    try {
      a = sim.spawn(pos, n0 >= DETAIL_CAP ? Tier.Simple : Tier.Detailed, name);
    } finally {
      this.pendingArrival = null;
    }
    this.noteName(name);
    this.lonelyTick = -1;
    this.familyTick = -1;
    this.agentOf[ag.nameId[a]] = a;
    return a;
  }

  /** Parto: nace un colono junto a la madre, con nombre propio, lazos de familia y carta. */
  private giveBirth(m: number, f: number, ma: number, r: Rng): void {
    const sim = this.sim;
    const ag = sim.agents;
    const sex = r.int(2);
    // Apellido: las hijas el de la madre, los hijos el del padre (si no se conoce, el de la madre).
    const surname = surnameOf(sim.names[sex === Sex.Mujer || f < 0 ? m : f] ?? "");
    const list = sex === Sex.Mujer ? NAMES_F : NAMES_M;
    const name = uniqueName(list, r.int(list.length), surname, nameIndex(sim.names).full, this.livingFirstNames());
    const n0 = this.countN0();
    this.pendingBirth = { mother: m, father: f, sex };
    let a: number;
    try {
      a = sim.spawn(ag.pos[ma], n0 >= DETAIL_CAP ? Tier.Simple : Tier.Detailed, name);
    } finally {
      this.pendingBirth = null;
    }
    this.noteName(name);
    const c = ag.nameId[a];
    this.agentOf[c] = a;
    // Lazos: padres e hijo, y hermanos vivos.
    for (const par of [m, f]) {
      if (par < 0) continue;
      this.setRelation(c, par, RelKind.Familia, 70);
      this.setRelation(par, c, RelKind.Familia, 90);
    }
    for (let q = 0; q < this.count; q++) {
      if (q === c || this.dead[q] || !this.isKin(c, q) || q === m || q === f) continue;
      this.setRelation(c, q, RelKind.Familia, 40);
      this.setRelation(q, c, RelKind.Familia, 40);
    }
    // Alegría: padres, abuelos y, un poco, toda la colonia.
    const grand = new Set<number>();
    for (const par of [m, f]) if (par >= 0) for (const gp of [this.mother[par] - 1, this.father[par] - 1]) if (gp >= 0) grand.add(gp);
    for (let q = 0; q < this.count; q++) {
      if (q === c || this.dead[q]) continue;
      const qa = this.livingAgent(q);
      if (qa < 0) continue;
      if (q === m || q === f) this.thought(q, "nacio_hijo", c);
      else if (grand.has(q)) this.thought(q, "nacio_nieto", c);
      // La alegría de toda la colonia, solo en los N0: los N1 llevan un ánimo grueso (decisión "N1 real y barato").
      else if (ag.tier[qa] === Tier.Detailed) this.thought(q, "nacio_en_colonia");
    }
    const fem = sex === Sex.Mujer;
    const parents = f >= 0 ? `${sim.names[m]} y ${sim.names[f]}` : `${sim.names[m]}`;
    const d = dateOf(sim.tick);
    const inh = this.inheritedOf(c);
    sim.say(`Nació ${name}, ${fem ? "hija" : "hijo"} de ${parents}.`);
    // Para la pantalla (sonido, destello): no cambia la simulación.
    sim.emit({ type: "birth", agent: a, person: c, mother: m, father: f, gen: this.gen[c] });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Nacimiento, i: 1, a: c, b: m, n: f });
    if (ag.alive <= CARD_POP_LIMIT)
      sim.addCard({
        title: `Nació ${name}`,
        text:
          `${name}, ${fem ? "hija" : "hijo"} de ${parents}, nació el día ${d.day} de ${SEASONS[d.season]}. ` +
          (inh.length ? `Tiene ${lowerFirst(inh[0], sim.names)}. ` : "") +
          `Es la generación ${this.gen[c]} del clan.`,
        options: [],
        personId: c,
        gravity: "buena",
        cause: `Nació de ${parents}.`,
      });
  }

  /** Datos de un recién nacido: rasgos y valores heredados con mutación, gustos y pasiones de sus padres. */
  private generateChild(p: number, r: Rng, m: number, f: number, sex: number): void {
    const tick = this.sim.tick;
    const tri = () => idiv(r.int(101) + r.int(101) + r.int(101), 3);
    const fa = f >= 0 ? f : m;
    this.age0[p] = 0;
    this.born[p] = tick;
    this.dead[p] = 0;
    this.sex[p] = sex;
    this.mother[p] = m + 1;
    this.father[p] = f + 1;
    this.gen[p] = Math.min(255, Math.max(this.gen[m], this.gen[fa]) + 1);

    // Rasgos: 60 % la media de los padres, 40 % propio; a veces (1 de 10) uno muta del todo, y la mitad de los
    // niños trae una seña extrema propia.
    const fb = p * NUM_FACETS;
    for (let k = 0; k < NUM_FACETS; k++) {
      const avg = idiv(this.facet[m * NUM_FACETS + k] + this.facet[fa * NUM_FACETS + k], 2);
      this.facet[fb + k] = r.int(10) === 0 ? tri() : clamp(idiv(avg * 6 + tri() * 4, 10), 0, 100);
    }
    if (r.int(2) === 0) {
      const k = r.int(NUM_FACETS);
      this.facet[fb + k] = r.int(2) ? 80 + r.int(18) : 3 + r.int(18);
    }
    this.tidyTraits(p);

    // Valores: los de casa (media de los padres) con poco ruido; 1 de 5 trae una convicción propia.
    const vb = p * NUM_VALUES;
    for (let v = 0; v < NUM_VALUES; v++) {
      const avg = idiv(this.value[m * NUM_VALUES + v] + this.value[fa * NUM_VALUES + v], 2);
      this.value[vb + v] = clamp(avg + r.int(17) - 8, -50, 50);
    }
    if (r.int(5) === 0) {
      const own = r.int(NUM_VALUES);
      this.value[vb + own] = clamp(this.value[vb + own] + (r.int(2) ? 30 : -30), -50, 50);
    }

    // Gustos: cada uno, la mitad de las veces, el de un progenitor.
    for (let k = 0; k < 4; k++) {
      const from = r.int(2) ? m : fa;
      const n = k === 0 ? MATERIALS.length : k === 1 ? FOODS.length : k === 2 ? COLORS.length : ANIMALS.length;
      this.like[p * 4 + k] = r.int(2) ? this.like[from * 4 + k] : r.int(n);
    }
    // Miedo: a veces se aprende en casa; si no, depende de su valentía.
    const parentFear = this.fear[m] !== NO_FEAR ? this.fear[m] : this.fear[fa];
    const brave = this.facet[fb + F.valentia];
    if (parentFear !== NO_FEAR && r.int(100) < 30) this.fear[p] = parentFear;
    else this.fear[p] = r.int(100) < idiv(110 - brave, 2) ? r.int(FEARS.length) : NO_FEAR;

    // Pasiones: cada pasión de un padre pasa con 40 %; si no queda ninguna mayor, nace una propia.
    const sb = p * NUM_SKILLS;
    let major = false;
    for (let s = 0; s < SKILLS_BASE; s++) {
      const inh = Math.max(this.passion[m * NUM_SKILLS + s], this.passion[fa * NUM_SKILLS + s]);
      this.passion[sb + s] = inh > 0 && r.int(100) < 40 ? (r.int(100) < 40 ? inh : 1) : 0;
      if (this.passion[sb + s] === 2) major = true;
      this.skill[sb + s] = 0;
      this.xp[sb + s] = 0;
      this.used[sb + s] = tick;
    }
    if (!major) this.passion[sb + r.int(SKILLS_BASE)] = 2;
    pescaDeCampo(this, p);

    this.goal[p] = this.pickGoal(p, r, null);
    this.goalDone[p] = 0;
    this.computeNeedRates(p);
    const nb = p * NUM_NEEDS;
    for (let n = 0; n < NUM_NEEDS; n++) this.need[nb + n] = 800;
    this.stress[p] = 0;
    this.brk[p] = Break.None;
    this.moodV[p] = this.baseline(p);
    this.stageSeen[p] = Stage.Nino;
  }

  /** Frases de lo heredado: rasgos extremos que comparte con un progenitor del mismo lado. */
  inheritedOf(p: number): string[] {
    const out: string[] = [];
    const fb = p * NUM_FACETS;
    for (const [par, who] of [
      [this.mother[p] - 1, "su madre"],
      [this.father[p] - 1, "su padre"],
    ] as const) {
      if (par < 0 || out.length >= 3) continue;
      let best = -1;
      let bd = 0;
      for (let k = 0; k < NUM_FACETS; k++) {
        const c = this.facet[fb + k];
        const q = this.facet[par * NUM_FACETS + k];
        const side = c >= TRAIT_HIGH && q >= TRAIT_HIGH ? 1 : c <= TRAIT_LOW && q <= TRAIT_LOW ? -1 : 0;
        if (side !== 0 && Math.abs(c - 50) > bd) {
          bd = Math.abs(c - 50);
          best = k;
        }
      }
      if (best >= 0) {
        const lbl = this.facet[fb + best] >= TRAIT_HIGH ? FACETS[best].high : FACETS[best].low;
        out.push(`El carácter ${lbl.toLowerCase()} de ${who}, ${this.sim.names[par] ?? "?"}`);
      }
    }
    return out;
  }

  /**
   * Crianza (cada TEACH_PERIOD ticks): cada niño aprende los oficios de los adultos cercanos (mismo nivel,
   * ≤ TEACH_RANGE), hasta un nivel menos que su maestro; si no hay nadie cerca, aprende a medias de sus padres.
   * Los ancianos enseñan la mitad más. De vez en cuando, un valor del niño se acerca al de quien lo cría.
   */
  runTeach(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const m = sim.map;
    const plane = m.w * m.h;
    const r = sim.stream("personas:vida");
    const near: number[] = this.teachBuf;
    for (let c = 0; c < this.count; c++) {
      const a = this.alive(c);
      if (a < 0 || this.ageOf(c) >= ADULT_AGE) continue;
      const pos = ag.pos[a];
      const z = (pos / plane) | 0;
      const x = pos % m.w;
      const y = ((pos / m.w) | 0) % m.h;
      near.length = 0;
      for (let q = 0; q < this.count; q++) {
        if (q === c) continue;
        const b = this.alive(q);
        if (b < 0 || ag.activity[b] === Activity.Sleeping) continue;
        const qp = ag.pos[b];
        if (((qp / plane) | 0) !== z) continue;
        if (Math.abs((qp % m.w) - x) > TEACH_RANGE || Math.abs((((qp / m.w) | 0) % m.h) - y) > TEACH_RANGE) continue;
        if (this.ageOf(q) >= ADULT_AGE) near.push(q);
      }
      const home = near.length === 0;
      if (home) for (const par of [this.mother[c] - 1, this.father[c] - 1]) if (par >= 0 && this.livingAgent(par) >= 0) near.push(par);
      if (near.length === 0) continue;
      let mainTeacher = -1;
      let mainGain = 0;
      // La pesca no se enseña de oído: se aprende pescando (y así los niños crecen igual que antes de ser oficio).
      for (let s = 0; s < SKILLS_BASE; s++) {
        let best = -1;
        let bl = 0;
        for (const q of near) {
          const l = this.skill[q * NUM_SKILLS + s];
          if (l > bl) {
            bl = l;
            best = q;
          }
        }
        if (best < 0 || this.skill[c * NUM_SKILLS + s] >= bl - TEACH_GAP) continue;
        let gain = 1 + idiv(bl, 4);
        if (this.stageOf(best) === Stage.Anciano) gain = idiv(gain * 3, 2);
        if (home) gain = Math.max(1, idiv(gain, 2));
        this.addXp(c, s, gain);
        if (gain > mainGain) {
          mainGain = gain;
          mainTeacher = best;
        }
      }
      if (mainTeacher >= 0 && !home && r.int(10) === 0) this.thought(mainTeacher, "enseno", c);
      // Los valores de casa: uno se acerca un punto al de quien lo cría.
      if (r.int(10) === 0) {
        const t = near[0];
        const v = r.int(NUM_VALUES);
        const cv = this.value[c * NUM_VALUES + v];
        const tv = this.value[t * NUM_VALUES + v];
        if (cv !== tv) this.value[c * NUM_VALUES + v] = cv + (tv > cv ? 1 : -1);
      }
    }
  }
  private teachBuf: number[] = [];

  /** Partes de la ficha de la fase 3: sexo, etapa, linaje, embarazo y herencia. */
  private lifeCard(p: number): Pick<PersonCard, "sex" | "stage" | "lineage" | "pregnancy" | "inherited"> {
    const sim = this.sim;
    const fem = this.sex[p] === Sex.Mujer;
    const st = this.stageOf(p);
    const age = this.ageOf(p);
    const stage: NonNullable<PersonCard["stage"]> =
      st === Stage.Nino
        ? {
            id: "niño",
            label: fem ? "Niña" : "Niño",
            text:
              age < CHILD_WORK_AGE
                ? "Juega y aprende de los adultos que tiene cerca; todavía no trabaja."
                : "Aprende de los adultos que tiene cerca y ayuda a recolectar y cultivar, más despacio.",
          }
        : st === Stage.Anciano
          ? { id: "anciano", label: fem ? "Anciana" : "Anciano", text: "Trabaja más despacio y enseña mejor a los niños." }
          : { id: "adulto", label: fem ? "Adulta" : "Adulto", text: "Puede trabajar en cualquier oficio." };
    const kin = (q: number): KinRef | null => (q < 0 ? null : { id: q, name: sim.names[q] ?? "?", dead: this.dead[q] === 1 });
    const mother = kin(this.mother[p] - 1);
    const father = kin(this.father[p] - 1);
    const children = this.childrenOf(p).map((q) => kin(q)!);
    const parts: string[] = [];
    if (mother || father) parts.push(`${fem ? "Hija" : "Hijo"} de ${[mother, father].filter((x) => x).map((x) => x!.name).join(" y ")}.`);
    else parts.push(fem ? "Fundadora del clan." : "Fundador del clan.");
    if (children.length) parts.push(`Tiene ${children.length} ${children.length === 1 ? "hijo" : "hijos"}.`);
    const out: Pick<PersonCard, "sex" | "stage" | "lineage" | "pregnancy" | "inherited"> = {
      sex: fem ? "mujer" : "hombre",
      stage,
      lineage: { mother, father, children, generation: this.gen[p], text: parts.join(" ") },
    };
    if (this.pregUntil[p] > 0 && !this.dead[p]) {
      const due = this.pregUntil[p] - 1;
      const d = dateOf(due);
      const by = sim.names[this.pregBy[p] - 1] ?? "?";
      out.pregnancy = { father: by, dueTick: due, text: `Espera un hijo de ${by} para el día ${d.day} de ${SEASONS[d.season]}.` };
    }
    const inh = this.inheritedOf(p);
    if (inh.length) out.inherited = inh;
    return out;
  }

  // ===========================================================================================
  // Ficha
  // ===========================================================================================

  /**
   * Edad en años. Para quien nació en la colonia (edad inicial 0), la niñez corre CHILD_GROWTH veces más
   * rápido que el calendario hasta ADULT_AGE; después, un año por año del calendario (people/life.ts).
   */
  ageOf(p: number): number {
    const end = this.deathTick[p] > 0 ? this.deathTick[p] - 1 : this.sim.tick;
    const t = Math.max(0, end - this.born[p]);
    if (this.age0[p] >= ADULT_AGE) return this.age0[p] + Math.floor(t / TICKS_PER_YEAR);
    const fast = this.age0[p] + Math.floor((t * CHILD_GROWTH) / TICKS_PER_YEAR);
    if (fast < ADULT_AGE) return fast;
    const used = Math.ceil(((ADULT_AGE - this.age0[p]) * TICKS_PER_YEAR) / CHILD_GROWTH);
    return ADULT_AGE + Math.floor(Math.max(0, t - used) / TICKS_PER_YEAR);
  }

  /**
   * Anota la causa y el momento de la muerte (lo llama kill en systems/needs.ts al morir el colono).
   * Devuelve los nombres de quienes la lloran: pareja, familia y amigos vivos, de mayor a menor opinión.
   */
  recordDeath(id: number, cause: string): string[] {
    if (!this.valid(id)) return [];
    const k = (DEATH_CAUSES as readonly string[]).indexOf(cause);
    this.deathCause[id] = k < 0 ? 0 : k;
    this.deathTick[id] = this.sim.tick + 1;
    const out: { name: string; op: number; o: number }[] = [];
    for (let r = 0; r < MAX_RELATIONS; r++) {
      const i = id * MAX_RELATIONS + r;
      if (this.relO[i] === 0) continue;
      const kind = this.relK[i];
      if (kind !== RelKind.Pareja && kind !== RelKind.Familia && kind !== RelKind.Amistad) continue;
      const o = this.relO[i] - 1;
      if (o === id || this.dead[o] || this.deathTick[o] > 0) continue;
      out.push({ name: this.sim.names[o] ?? "?", op: this.relOp[i], o });
    }
    out.sort((x, y) => y.op - x.op || x.o - y.o);
    return out.map((x) => x.name);
  }

  /** Causa de muerte para la ficha. */
  private deathInfo(p: number): NonNullable<PersonCard["death"]> {
    const tick = this.deathTick[p] - 1;
    const cause = DEATH_CAUSES[this.deathCause[p]] ?? DEATH_CAUSES[0];
    const d = dateOf(tick);
    const when = `el día ${d.day} de ${SEASONS[d.season]}${d.year > 1 ? ` del año ${d.year}` : ""}`;
    const why = this.deathWhyHook?.(p);
    return { cause, tick, text: `Murió de ${cause} ${when}.`, ...(why ? { why } : {}) };
  }

  card(id: number): PersonCard {
    if (!this.valid(id)) throw new Error(`Persona inexistente: ${id}`);
    const p = id;
    const sim = this.sim;
    const dead = this.dead[p] === 1;
    const reasons: Reason[] = [];
    if (!dead) this.targetMood(p, reasons);
    reasons.sort((a, b) => Math.abs(b.value) - Math.abs(a.value) || a.label.localeCompare(b.label));

    const fb = p * NUM_FACETS;
    const traits: PersonCard["traits"] = [];
    for (let f = 0; f < NUM_FACETS; f++) {
      const v = this.facet[fb + f];
      if (v <= TRAIT_LOW) traits.push({ label: FACETS[f].low, value: v, description: FACETS[f].lowDesc });
      else if (v >= TRAIT_HIGH) traits.push({ label: FACETS[f].high, value: v, description: FACETS[f].highDesc });
    }
    traits.sort((a, b) => Math.abs(b.value - 50) - Math.abs(a.value - 50));

    const values: PersonCard["values"] = [];
    for (let v = 0; v < NUM_VALUES; v++) {
      const x = this.value[p * NUM_VALUES + v];
      if (Math.abs(x) >= VALUE_SHOWN) values.push({ label: x > 0 ? VALUES[v].pos : VALUES[v].neg, value: x });
    }
    values.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));

    const skills: PersonCard["skills"] = SKILLS.map((s, i) => ({
      skill: s,
      label: SKILL_LABEL[s],
      level: this.skill[p * NUM_SKILLS + i],
      passion: this.passion[p * NUM_SKILLS + i] as 0 | 1 | 2,
    }));

    const needs: PersonCard["needs"] = [];
    const a = this.agentOf[p];
    if (a >= 0 && !dead) {
      needs.push({ label: "Comida", value: 100 - Math.min(100, idiv(sim.agents.hunger[a] * 100, 200)) });
      needs.push({ label: "Descanso", value: 100 - Math.min(100, idiv(sim.agents.fatigue[a] * 100, 200)) });
    }
    for (let n = 0; n < NUM_NEEDS; n++)
      if (this.needRate[p * NUM_NEEDS + n] > 0) needs.push({ label: NEEDS[n].label, value: idiv(this.need[p * NUM_NEEDS + n], 10) });

    const relations: PersonCard["relations"] = [];
    for (let k = 0; k < MAX_RELATIONS; k++) {
      const i = p * MAX_RELATIONS + k;
      if (this.relO[i] === 0) continue;
      const o = this.relO[i] - 1;
      relations.push({ id: o, name: sim.names[o] ?? "?", opinion: this.relOp[i], kind: REL_LABEL[this.relK[i]] + (this.dead[o] ? " (difunto)" : "") });
    }
    relations.sort((x, y) => Math.abs(y.opinion) - Math.abs(x.opinion) || x.id - y.id);

    const memories: PersonCard["memories"] = [];
    for (let k = 0; k < MAX_MEMORIES; k++) {
      const i = p * MAX_MEMORIES + k;
      if (this.memT[i] === 0) continue;
      memories.push({ label: this.fill(thoughtDef(this.memT[i] - 1).memory ?? "", p, this.memOther[i]), tick: this.memTick[i] });
    }
    memories.sort((x, y) => y.tick - x.tick || x.label.localeCompare(y.label));

    const mood = this.moodV[p];
    const stress = idiv(this.stress[p], 100);
    const b = this.brk[p];
    return {
      id: p,
      name: sim.names[p] ?? "?",
      age: this.ageOf(p),
      mood,
      moodLabel: dead ? "Difunto" : b === Break.Creativo ? "✨ Ánimo creativo" : b !== Break.None ? BREAKS[b].label : moodLabel(mood, stress),
      stress,
      reasons,
      // El ánimo creativo no es una crisis: no se muestra como tal (va en moodLabel).
      breakState: b === Break.None || b === Break.Creativo ? null : BREAKS[b].label,
      traits,
      values,
      likes: [MATERIALS[this.like[p * 4]].label, FOODS[this.like[p * 4 + 1]], COLORS[this.like[p * 4 + 2]], ANIMALS[this.like[p * 4 + 3]]],
      fears: this.fear[p] === NO_FEAR ? [] : [FEARS[this.fear[p]].label],
      skills,
      needs,
      relations,
      memories,
      lifeGoal: GOALS[this.goal[p]].label + (this.goalDone[p] ? " (cumplida)" : ""),
      ...(this.deathTick[p] > 0 ? { death: this.deathInfo(p) } : {}),
      ...this.lifeCard(p),
    };
  }

  // ===========================================================================================
  // Guardado
  // ===========================================================================================

  /**
   * Formato PPL1 (cabecera little-endian; las columnas se copian con el orden de bytes de la
   * plataforma, little-endian en todos los teléfonos y PC actuales):
   *   u32 magia "PPL1" · u32 formato (4; el 3 se lee con las columnas por oficio sin la pesca, el 2 además sin las columnas de vida y el 1 además sin las de muerte) · u32 count · i8[12] cultura (10 + relleno)
   *   por cada columna de COLUMNS, en orden: u32 bytes · datos (count × paso × tamaño) · relleno a 4
   * El azar ("personas") vive en sim.rngs y lo guarda save.ts. agentOf y la rejilla se reconstruyen.
   */
  serialize(): ArrayBuffer {
    const self = this as unknown as Record<string, Arr>;
    let total = HEADER;
    for (const [, Ctor, stride] of COLUMNS) total += 4 + ((this.count * stride * Ctor.BYTES_PER_ELEMENT + 3) & ~3);
    const buf = new ArrayBuffer(total);
    const dv = new DataView(buf);
    const u8 = new Uint8Array(buf);
    dv.setUint32(0, SAVE_MAGIC, true);
    dv.setUint32(4, SAVE_FORMAT, true);
    dv.setUint32(8, this.count, true);
    for (let v = 0; v < NUM_VALUES; v++) dv.setInt8(12 + v, this.culture[v]);
    let o = HEADER;
    for (const [name, Ctor, stride] of COLUMNS) {
      const bytes = this.count * stride * Ctor.BYTES_PER_ELEMENT;
      dv.setUint32(o, bytes, true);
      o += 4;
      const arr = self[name];
      u8.set(new Uint8Array(arr.buffer, arr.byteOffset, bytes), o);
      o += (bytes + 3) & ~3;
    }
    return buf;
  }

  /** Restaura los datos de personas sin registrar sistemas (para eso, installPeople(sim, { data })). */
  static deserialize(buf: ArrayBuffer, sim: Sim): People {
    const dv = new DataView(buf);
    if (buf.byteLength < HEADER || dv.getUint32(0, true) !== SAVE_MAGIC) throw new Error("Datos de personas inválidos.");
    const fmt = dv.getUint32(4, true);
    if (fmt < 1 || fmt > SAVE_FORMAT) throw new Error(`Formato de personas desconocido: ${fmt}`);
    const count = dv.getUint32(8, true);
    const pp = new People(sim, Math.max(64, count * 2));
    pp.count = count;
    pp.cultureReady = true;
    for (let v = 0; v < NUM_VALUES; v++) pp.culture[v] = dv.getInt8(12 + v);
    const self = pp as unknown as Record<string, Arr>;
    let o = HEADER;
    for (const [name, Ctor, stride] of COLUMNS) {
      if (fmt === 1 && FORMAT2_COLUMNS.has(name)) continue; // partida vieja: sin datos de muerte
      if (fmt < 3 && FORMAT3_COLUMNS.has(name)) continue; // sin datos de vida: se deducen abajo
      const bytes = dv.getUint32(o, true);
      o += 4;
      // Formato 3 o anterior: las columnas por oficio tienen SKILLS_BASE datos por persona (sin la pesca).
      const viejo = fmt < 4 && SKILL_COLUMNS.has(name);
      const paso = viejo ? SKILLS_BASE : stride;
      if (bytes !== count * paso * Ctor.BYTES_PER_ELEMENT || o + bytes > buf.byteLength) throw new Error("Datos de personas dañados.");
      if (viejo) {
        const src = new (Ctor as unknown as { new (b: ArrayBuffer): Arr })(buf.slice(o, o + bytes));
        const dst = self[name];
        for (let p = 0; p < count; p++) for (let s = 0; s < SKILLS_BASE; s++) dst[p * stride + s] = src[p * SKILLS_BASE + s];
      } else new Uint8Array(self[name].buffer, 0, bytes).set(new Uint8Array(buf, o, bytes));
      o += (bytes + 3) & ~3;
    }
    if (fmt < 4) for (let p = 0; p < count; p++) pescaDeCampo(pp, p);
    if (fmt < 3) {
      // Partida de antes de la fase 3: todos son fundadores; el sexo sale del nombre (o de la paridad del id)
      // y la etapa actual se toma como ya anunciada.
      for (let p = 0; p < count; p++) {
        const known = FOUNDER_SEX[(sim.names[p] ?? "").split(" ")[0]];
        pp.sex[p] = known ?? p % 2;
        pp.stageSeen[p] = 255;
      }
    }
    return pp;
  }

  // ------------------------------------------------------------------ fase 7b: varias ciudades (src/core/ciudades)

  /** Un parto fuera de la vida diaria (los nacidos mientras la ciudad dormía): lo mismo que `runLife`. */
  darALuz(madre: number, padre: number, agenteMadre: number, r: Rng): void {
    this.giveBirth(madre, padre, agenteMadre, r);
  }

  /** Las columnas guardadas `cols` de la persona `p` (lo que es: rasgos, valores, oficios…), para llevarla a otra ciudad. */
  columnasDe(p: number, cols: readonly string[]): Record<string, number[]> {
    const self = this as unknown as Record<string, ArrayLike<number>>;
    const out: Record<string, number[]> = {};
    for (const c of cols) {
      const arr = self[c];
      if (!arr) continue;
      const stride = arr.length / this.capacity;
      out[c] = Array.from({ length: stride }, (_, k) => arr[p * stride + k]);
    }
    return out;
  }

  /** Escribe en la persona `p` las columnas que trajo de otra ciudad (ver `columnasDe`). */
  ponerColumnas(p: number, vals: Readonly<Record<string, readonly number[]>>): void {
    const self = this as unknown as Record<string, { [k: number]: number; length: number }>;
    for (const c of Object.keys(vals)) {
      const arr = self[c];
      const v = vals[c];
      if (!arr || !v) continue;
      const stride = arr.length / this.capacity;
      for (let i = 0; i < Math.min(stride, v.length); i++) arr[p * stride + i] = v[i];
      // Quien viajó guardado antes de que la pesca fuera oficio: su pesca nace de su agricultura.
      if (SKILL_COLUMNS.has(c) && v.length === SKILLS_BASE && stride === NUM_SKILLS) arr[p * stride + SKILL_PESCA] = v[SKILL_FARM];
    }
  }

  /**
   * Fase 7b, REV7B-01: nacimientos que se esperan en los próximos `dias` días con las parejas de hoy, en millonésimas
   * (sin azar ni efectos: solo lee). Cada embarazo en curso cuenta uno; cada pareja fértil, su probabilidad de
   * concebir por día (la misma cuenta que la pasada de vida, con la comida y el lugar de hoy) por los días que le
   * quedan libres tras la crianza y la gestación. La ciudad dormida lo usa para no aprender "cero nacimientos" de un
   * año sin suerte.
   */
  nacimientosEsperados(dias: number): number {
    const tick = this.sim.tick;
    const g = this.growthStatus(false, false);
    const gest = Math.ceil(GESTATION_TICKS / TICKS_PER_DAY);
    let n = 0;
    for (let w = 0; w < this.count; w++) {
      if (this.sex[w] !== Sex.Mujer || this.livingAgent(w) < 0) continue;
      if (this.pregUntil[w] !== 0) {
        n += 1_000_000;
        continue;
      }
      const h = this.livingPartner(w);
      if (h < 0 || this.sex[h] !== Sex.Hombre || this.livingAgent(h) < 0) continue;
      const fert = idiv(fertility(this.ageOf(w), Sex.Mujer) * fertility(this.ageOf(h), Sex.Hombre), 100);
      if (fert === 0) continue;
      const desire = clamp(100 + this.value[w * NUM_VALUES + V.familia] + this.value[h * NUM_VALUES + V.familia], 50, 150);
      const ppm = idiv(idiv(idiv(idiv(CONCEIVE_PPM_PER_DAY * fert, 100) * desire, 100) * g.food, 100) * g.space, 100);
      const espera = Math.max(0, Math.ceil((this.nextFertile[w] - tick) / TICKS_PER_DAY));
      const libres = Math.max(0, dias - espera - gest);
      n += Math.min(1_000_000, ppm * libres);
    }
    return n;
  }
}

/** Ids de pensamientos válidos para addThought. */
export const THOUGHT_IDS: readonly ThoughtId[] = THOUGHTS.map((t) => t.id);
