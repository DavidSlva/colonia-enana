/**
 * Era de la Piedra Viva: fauna y caza, fuego y piedra tallada (fase 3).
 * Decisión del 2026-12-18 en docs/decisiones.md ("Fauna y caza, fuego y piedra tallada").
 *
 * FAUNA (fauna.ts: especies y arreglos). Pocas decenas de animales con especies propias:
 *  - Corzuelos (superficie, mansos, en manada): llegan en primavera, crían y se van al llegar el invierno.
 *  - Hozadores (túneles, mansos): salen de las grietas de lo excavado.
 *  - Garrones (superficie, fieras): bajan solo en invierno. Tragaluces (lo hondo, z ≥ 3, fieras).
 *  Las fieras acechan a quien esté cerca y lo atacan (herida leve o grave, del motor de eventos), pero
 *  le temen al fuego: no entran en la luz de una hoguera encendida. La fiera que hiere a alguien queda
 *  marcada para cazar ("defensa"). Ninguna aparece antes del día FAUNA_DANGER_FROM_DAY.
 *
 * CAZA (JOB_HUNT, oficio combate). Se caza un animal marcado por el jugador (orden "hunt"), o los de una
 * especie según su política (orden "hunt_species": nunca / cuando falta comida / siempre; todas empiezan
 * en "nunca": la recolección ya es la red automática y la caza es una decisión del jugador). El trabajo sigue al animal; el cazador se acerca (la presa huye de
 * quien camina cerca) y lanza desde HUNT_RANGE casillas. Acertar depende del nivel de combate y de tener
 * herramienta. Una presa abatida da carne (a la comida), cuero y hueso. Riesgo: una fiera responde a cada
 * intento con un ataque (HUNT_REVENGE_PCT); una presa mansa, rara vez con una coz leve.
 *
 * FUEGO (Tile.Hearth, orden "hearth"). Una hoguera cuesta HEARTH_COST de piedra y quema combustible del
 * almacén (FUEL_TICKS por unidad). El combustible sale de excavar tierra (raíces y turba) y de excavar o recolectar
 * hongos (tallos); y, sobre todo, de los huertos: cuando el combustible baja de FUEL_TARGET_DAYS días por hoguera,
 * alguien va a juntar los tallos secos de un huerto (JOB_FUEL, agricultura, FUEL_PER_STALKS por tanda; AUD3-02).
 * Encendida da: luz (aleja a las fieras), calor (en invierno, quien vive en los niveles 0..COLD_MAX_Z pasa
 * frío sin un fuego cerca; las pieles de cuero abrigan a uno cada una), cocina (JOB_COOK: 2 de comida cruda
 * → 3 raciones cocinadas, "Comió algo cocinado al fuego") y es el taller donde se talla. Riesgo de incendio:
 * una hoguera pegada a hongos o a un huerto puede soltar chispas (FIRE_RISK_PERMILLE por pasada) y quemarlos;
 * la carta dice la causa. Lejos de ellos, nunca.
 *
 * PIEDRA TALLADA (JOB_CARVE, oficio artesanía). Junto a una hoguera se tallan herramientas (2 de piedra, o
 * 1 de piedra y 1 de hueso) hasta tener 1 por cada TOOLS_PER enanos. Quien excava o caza toma una del
 * almacén: trabaja TOOL_SPEED_PCT % más rápido y acierta más. Se gasta con el uso y se rompe.
 *
 * Estado en el bloque de guardado "piedra" (formato abajo) y en stateHash. Los trabajos (y fauna.job) van en el
 * bloque "vivo" (src/core/vivo.ts). Determinismo: azar de sim.stream("fauna"), ("caza") y ("fuego"); animales, hogueras y colonos en
 * orden de índice; enteros.
 */
import { HechoTipo } from "../cronica/api";
import { Activity, Tier } from "../agents";
import { Mark, Tile } from "../map";
import type { Sim, Command } from "../sim";
import type { PathFinder } from "../path";
import type { Rng } from "../rng";
import type { SystemsState } from "./state";
import { cancelJob, canWorkFrom, releaseJob } from "./jobs";
import { JOB_HUNT, JOB_COOK, JOB_CARVE, JOB_FUEL, SKILL_MINERIA, SKILL_COMBATE, SKILL_COCINA, SKILL_CONSTRUCCION } from "./worktypes";
import { Beast, Fauna, NO_SPECIES, NUM_SPECIES, NUM_SPECIES_BASE, SPECIES, SP_TROTAHONGO, faunaPlan, type FaunaPlan } from "./fauna";
import { climateOf } from "./clima";
import { DEFAULT_SITE } from "../world/site";
import { MATERIAL_DEFS } from "../materials";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import { eventsOf } from "../events";
import { cavernasAbiertas } from "./cavernas";
import { injure } from "../events/effects";
import { exposeCold } from "../events/heridas";
import {
  FAUNA_CAP,
  FAUNA_MOVE_PERIOD,
  HUNT_PERIOD,
  FAUNA_LIFE_PERIOD,
  FAUNA_BREED_PCT,
  FAUNA_ARRIVE_PCT,
  FAUNA_GROWN_TICKS,
  FAUNA_DANGER_FROM_DAY,
  FAUNA_ATTACK_COOLDOWN,
  FAUNA_ATTACK_HIT_PCT,
  FAUNA_GRAVE_PCT,
  HUNT_FOOD_DAYS,
  HUNT_TICKS,
  HUNT_HIT_BASE,
  HUNT_KICK_PCT,
  HUNT_REVENGE_PCT,
  HUNT_REPATHS,
  MAX_HEARTHS,
  HEARTH_COST,
  FIRE_PERIOD,
  FUEL_TICKS,
  FUEL_PER_DIG,
  FUEL_PER_STALKS,
  STALKS_TICKS,
  FUEL_TARGET_DAYS,
  HEARTH_RADIUS,
  EMBER_RADIUS,
  EMBER_BURN_PCT,
  isNightTick,
  COLD_MAX_Z,
  COLD_PERIOD,
  FIRE_RISK_PERMILLE,
  COOK_RAW,
  COOK_YIELD,
  COOK_SKILL_BONUS,
  COOK_TICKS,
  COOK_TARGET_DAYS,
  TOOL_STONE,
  CARVE_TICKS,
  TOOLS_PER,
  TOOL_DURABILITY,
  TOOL_SPEED_PCT,
  SOPLO_R,
  SOPLO_TICKS,
} from "./tuning";
import { PRESA } from "../../content/vista";

export const STONE_BLOB = "piedra";
const STONE_SAVE_VERSION = 1;
const STONE_MAGIC = 0x44454950; // "PIED"

/** Política de caza por especie. */
export const HUNT_NEVER = 0;
export const HUNT_WHEN_HUNGRY = 1;
export const HUNT_ALWAYS = 2;

/** Nodos máximos al replanificar el camino de un cazador. */
const HUNT_PATH_NODES = 4000;

/** Estado de la Era de la Piedra Viva de una Sim. */
export class StoneAge {
  /** Almacén propio: cuero, hueso, combustible, herramientas guardadas y raciones cocinadas (parte de stock.food). */
  hide = 0;
  bone = 0;
  fuel = 0;
  tools = 0;
  cooked = 0;
  readonly fauna = new Fauna(FAUNA_CAP);
  /**
   * Política de caza por especie (HUNT_NEVER / HUNT_WHEN_HUNGRY / HUNT_ALWAYS). 8e (C0): solo las especies de antes
   * (NUM_SPECIES_BASE): las criaturas fantásticas no aparecen todavía y este arreglo va en "piedra" y en "vivo", así
   * que alargarlo cambiaría la huella. C1 lo alarga a NUM_SPECIES al encenderlas (y, como "vivo" reemplaza un arreglo
   * de otro largo al cargar, lo vuelve a alargar después de `liveRestore`). C1 (criaturas/fauna.ts) lo hace con
   * `alargarPolitica()` solo en las partidas con mundo, donde viven las criaturas: las de antes sin mundo guardan
   * los mismos bytes que siempre.
   */
  policy = new Uint8Array(NUM_SPECIES_BASE);
  /** Hogueras: casilla y ticks de fuego que le quedan (0 = apagada). */
  hearthPos: number[] = [];
  hearthFuel: number[] = [];
  /** Desgaste restante de la herramienta de cada colono (0 = sin herramienta). */
  toolDur = new Uint16Array(0);
  /** Último aviso de hoguera apagada (para no repetirlo). */
  saidOutTick = -1_000_000;
  /**
   * Ataques de fieras del año `attackYear` (LUGAR-04): cuántas veces atacó una fiera y cuántas hirió. Van en el
   * bloque "vivo" (StoneAge está registrado allí), no en el binario de "piedra"; partidas viejas empiezan en 0.
   */
  attackYear = 0;
  attacksYear = 0;
  woundsYear = 0;
  /**
   * Fase 6e, tajada 3 (van en el bloque "vivo", como los ataques; partidas viejas empiezan vacías):
   *  - `cargan`: presas a cuestas, de a 7 [colono, especie, carne, cuero, hueso, casilla meta, tick de la caza]. La carne
   *    llega al almacén cuando el cazador la trae al fuego (o se pierde si muere en el camino).
   *  - `sinSoplar`: hogueras (casillas) cuya brasa durmió y nadie sopló todavía: siguen dormidas de día hasta que
   *    alguien pasa cerca y la sopla. `nocheAntes`: la última pasada del fuego fue de noche.
   *  - `soplan`: de a 2 [colono, hasta qué tick] quien está soplando la brasa (la pose).
   */
  cargan: number[] = [];
  sinSoplar: number[] = [];
  nocheAntes = false;
  soplan: number[] = [];
  // Colonos N0 vivos de la última pasada de movimiento (sin crear objetos).
  dN = 0;
  dAgent = new Int32Array(64);
  dX = new Int32Array(64);
  dY = new Int32Array(64);
  dZ = new Int32Array(64);

  constructor() {
    // Por defecto no se caza nada sin que el jugador lo pida (marcar un animal o una especie): la caza es la
    // respuesta del jugador a la presión de comida, no una red automática más (la recolección ya lo es).
    this.policy.fill(HUNT_NEVER);
  }

  /** 8e (C1): la política de caza para todas las especies (las nuevas empiezan en "nunca"). Idempotente. */
  alargarPolitica(): void {
    if (this.policy.length >= NUM_SPECIES) return;
    const p = new Uint8Array(NUM_SPECIES).fill(HUNT_NEVER);
    p.set(this.policy);
    this.policy = p;
  }

  ensureAgents(n: number): void {
    if (this.toolDur.length >= n) return;
    const t = new Uint16Array(n);
    t.set(this.toolDur);
    this.toolDur = t;
  }

  /** Especie de la presa que carga el colono `a` (-1 si no carga nada). */
  presaDe(a: number): number {
    for (let k = 0; k < this.cargan.length; k += 7) if (this.cargan[k] === a) return this.cargan[k + 1];
    return -1;
  }

  /** ¿El colono `a` está soplando la brasa en el tick `t`? */
  soplando(a: number, t: number): boolean {
    for (let k = 0; k < this.soplan.length; k += 2) if (this.soplan[k] === a && this.soplan[k + 1] > t) return true;
    return false;
  }

  /** Herramientas en manos de colonos vivos. */
  toolsInUse(sim: Sim): number {
    const ag = sim.agents;
    let n = 0;
    for (let a = 0; a < ag.count && a < this.toolDur.length; a++)
      if (this.toolDur[a] > 0 && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) n++;
    return n;
  }

  // ------------------------------------------------------------------ guardado

  /**
   * Formato (little-endian), versión STONE_SAVE_VERSION:
   *   u32 magia "PIED" · u16 versión · u16 nEspecies
   *   i32 cuero · i32 hueso · i32 combustible · i32 herramientas · i32 cocinadas · i32 último aviso de hoguera apagada
   *   u8[nEspecies] política de caza
   *   u16 nHogueras · por hoguera: i32 casilla, i32 ticks de fuego
   *   u16 nAnimales · por animal: u8 ranura, u8 especie, i32 casilla, u8 vida, u8 estado, i32 enfriamiento, i32 nacimiento, u8 marca
   *   u32 nColonos · por colono: u16 desgaste de la herramienta
   */
  serialize(nAgents: number): ArrayBuffer {
    const f = this.fauna;
    const nh = this.hearthPos.length;
    const per = 1 + 1 + 4 + 1 + 1 + 4 + 4 + 1;
    const np = this.policy.length;
    const size = 8 + 6 * 4 + np + 2 + nh * 8 + 2 + f.live * per + 4 + nAgents * 2;
    const buf = new ArrayBuffer(size);
    const dv = new DataView(buf);
    let o = 0;
    dv.setUint32(o, STONE_MAGIC, true);
    dv.setUint16(o + 4, STONE_SAVE_VERSION, true);
    dv.setUint16(o + 6, np, true);
    o += 8;
    for (const v of [this.hide, this.bone, this.fuel, this.tools, this.cooked, this.saidOutTick]) {
      dv.setInt32(o, v, true);
      o += 4;
    }
    for (let s = 0; s < np; s++) dv.setUint8(o++, this.policy[s]);
    dv.setUint16(o, nh, true);
    o += 2;
    for (let h = 0; h < nh; h++) {
      dv.setInt32(o, this.hearthPos[h], true);
      dv.setInt32(o + 4, this.hearthFuel[h], true);
      o += 8;
    }
    dv.setUint16(o, f.live, true);
    o += 2;
    for (let k = 0; k < f.cap; k++) {
      if (f.species[k] === NO_SPECIES) continue;
      dv.setUint8(o, k);
      dv.setUint8(o + 1, f.species[k]);
      dv.setInt32(o + 2, f.pos[k], true);
      dv.setUint8(o + 6, f.hp[k]);
      dv.setUint8(o + 7, f.state[k]);
      dv.setInt32(o + 8, f.cd[k], true);
      dv.setInt32(o + 12, f.born[k], true);
      dv.setUint8(o + 16, f.mark[k]);
      o += per;
    }
    dv.setUint32(o, nAgents, true);
    o += 4;
    for (let a = 0; a < nAgents; a++, o += 2) dv.setUint16(o, a < this.toolDur.length ? this.toolDur[a] : 0, true);
    return buf;
  }

  /** Lee un bloque de serialize(). Lanza Error si está dañado. */
  static deserialize(buf: ArrayBuffer, mapSize: number): StoneAge {
    const bad = (why: string) => new Error(`Estado de la Era de la Piedra Viva dañado: ${why}.`);
    const dv = new DataView(buf);
    const need = (o: number, n: number) => {
      if (o + n > buf.byteLength) throw bad("truncado");
    };
    need(0, 8);
    if (dv.getUint32(0, true) !== STONE_MAGIC) throw bad("magia");
    const ver = dv.getUint16(4, true);
    if (ver !== STONE_SAVE_VERSION) throw new Error(`Versión del estado de la Era de la Piedra Viva no soportada: ${ver}.`);
    const ns = dv.getUint16(6, true);
    const s = new StoneAge();
    if (ns > s.policy.length) s.alargarPolitica(); // 8e (C1): partidas con las criaturas
    let o = 8;
    need(o, 24 + ns + 2);
    const ints: number[] = [];
    for (let k = 0; k < 6; k++, o += 4) ints.push(dv.getInt32(o, true));
    [s.hide, s.bone, s.fuel, s.tools, s.cooked, s.saidOutTick] = ints.map((v, k) => (k < 5 ? Math.max(0, v) : v));
    for (let k = 0; k < ns; k++, o++) if (k < s.policy.length) s.policy[k] = Math.min(HUNT_ALWAYS, dv.getUint8(o));
    const nh = dv.getUint16(o, true);
    o += 2;
    need(o, nh * 8 + 2);
    for (let h = 0; h < nh; h++, o += 8) {
      const p = dv.getInt32(o, true);
      if (p < 0 || p >= mapSize) throw bad("hoguera fuera del mapa");
      s.hearthPos.push(p);
      s.hearthFuel.push(Math.max(0, dv.getInt32(o + 4, true)));
    }
    const nf = dv.getUint16(o, true);
    o += 2;
    const per = 17;
    need(o, nf * per + 4);
    const f = s.fauna;
    for (let i = 0; i < nf; i++, o += per) {
      const k = dv.getUint8(o);
      const sp = dv.getUint8(o + 1);
      const p = dv.getInt32(o + 2, true);
      if (k >= f.cap || sp >= NUM_SPECIES || p < 0 || p >= mapSize || f.species[k] !== NO_SPECIES) throw bad("animal inválido");
      f.species[k] = sp;
      f.pos[k] = p;
      f.hp[k] = dv.getUint8(o + 6);
      f.state[k] = dv.getUint8(o + 7);
      f.cd[k] = dv.getInt32(o + 8, true);
      f.born[k] = dv.getInt32(o + 12, true);
      f.mark[k] = dv.getUint8(o + 16);
      f.job[k] = -1;
      f.live++;
    }
    const nt = dv.getUint32(o, true);
    o += 4;
    need(o, nt * 2);
    s.toolDur = new Uint16Array(nt);
    for (let a = 0; a < nt; a++, o += 2) s.toolDur[a] = dv.getUint16(o, true);
    return s;
  }
}

const states = new WeakMap<Sim, StoneAge>();

const systems = new WeakMap<Sim, StoneAgeSystem>();

/** Sistema instalado (para pruebas y depuración). */
export function stoneAgeSystemOf(sim: Sim): StoneAgeSystem | undefined {
  return systems.get(sim);
}

/** Estado de la Era de la Piedra Viva (undefined si no se instaló). */
export function stoneAgeOf(sim: Sim): StoneAge | undefined {
  return states.get(sim);
}

// ------------------------------------------------------------------ vistas para la interfaz

export interface AnimalView {
  /** Ranura (es lo que se manda en la orden "hunt"). */
  id: number;
  species: number;
  name: string;
  pos: number;
  dangerous: boolean;
  /** Marcado para cazar (por el jugador, por defensa o por la política de su especie). */
  hunted: boolean;
  young: boolean;
  /** "deambula" | "huye" | "acecha" | "se va". */
  state: string;
}

export interface StoneAgeView {
  hide: number;
  bone: number;
  fuel: number;
  /** Herramientas guardadas y en uso. */
  tools: number;
  toolsInUse: number;
  /** Raciones cocinadas (incluidas en la comida). */
  cooked: number;
  /** Hogueras: encendida y, de noche, si duerme con la brasa tapada (fase 6e). */
  hearths: { pos: number; lit: boolean; dozing: boolean }[];
  animals: AnimalView[];
  /** Política de caza por especie (0 nunca, 1 cuando falta comida, 2 siempre). */
  policy: number[];
  species: { id: string; name: string; plural: string; dangerous: boolean; desc: string }[];
  /** Fieras de este año (LUGAR-04): ataques (zarpazos, también los esquivados) y heridos. */
  attacksYear: number;
  woundsYear: number;
}

const STATE_LABEL = ["deambula", "huye", "acecha", "se va"];
const sys0 = (sim: Sim) => systems.get(sim);

/** Fase 6g, tramo 1: lo que la elaboración (src/core/elaboracion) pone en el sistema de la piedra. */
export interface HerrHook {
  /** Velocidad de trabajo del colono `a` (toma y gasta la herramienta de su oficio). */
  speed(a: number, v: number): number;
  quiereTallar(): boolean;
  tallar(a: number, pos: number): void;
  /** "Lo que hace su uso" de la lanza que lleva (%), o null sin lanza. */
  lanza(a: number): number | null;
  /** ¿Cava con un pico pulido? */
  pulida(a: number): boolean;
  guardadas(): number;
  enUso(): number;
  /** Lo que pide la reserva de herramientas (todas las formas). */
  reserva(): number;
  /** Comercio (7c): saca `n` de la repisa (las peores primero) o pone `n` de afuera. */
  sacar(n: number): boolean;
  poner(n: number): void;
  /** Agua (6e): ¿pesca con un arpón en la mano? Y perderlo (un pez grande sin cuerda). */
  arpon(a: number): boolean;
  perderArpon(a: number): void;
  /** Huertos (G4): ¿lleva una azada que no está por romperse? */
  azadaOk(a: number): boolean;
  /** Cuenta de tallas y atados terminados (obras.ts compara antes y después para saber si se talló algo). */
  hechas(): number;
  /** Ropa (6g, tramo 2): ¿lleva puesto un abrigo? Abriga como una piel suelta, sin gastar las del almacén. */
  abrigo?(a: number): boolean;
}

/** Datos simples para la interfaz (se pueden mandar por postMessage). Null si el módulo no está. */
export function stoneAgeView(sim: Sim): StoneAgeView | null {
  const s = states.get(sim);
  if (!s) return null;
  const f = s.fauna;
  const hungry = foodLowForHunt(sim);
  const animals: AnimalView[] = [];
  for (let k = 0; k < f.cap; k++) {
    const sp = f.species[k];
    if (sp === NO_SPECIES) continue;
    animals.push({
      id: k,
      species: sp,
      name: SPECIES[sp].name,
      pos: f.pos[k],
      dangerous: SPECIES[sp].dangerous,
      hunted: wantsHunt(s, k, hungry),
      young: sim.tick - f.born[k] < FAUNA_GROWN_TICKS,
      state: STATE_LABEL[f.state[k]] ?? "deambula",
    });
  }
  return {
    hide: s.hide,
    bone: s.bone,
    fuel: s.fuel,
    tools: sys0(sim)?.herr?.guardadas() ?? s.tools,
    toolsInUse: sys0(sim)?.herr?.enUso() ?? s.toolsInUse(sim),
    cooked: s.cooked,
    hearths: s.hearthPos.map((p, h) => ({ pos: p, lit: s.hearthFuel[h] > 0, dozing: systems.get(sim)?.dozing(h) ?? false })),
    animals,
    policy: Array.from(s.policy),
    attacksYear: s.attackYear === dateOf(sim.tick).year ? s.attacksYear : 0,
    woundsYear: s.attackYear === dateOf(sim.tick).year ? s.woundsYear : 0,
    species: SPECIES.map((d) => ({ id: d.id, name: d.name, plural: d.plural, dangerous: d.dangerous, desc: d.desc })),
  };
}

// ------------------------------------------------------------------ utilidades

const livingDetailed = (sim: Sim): number => sim.agents.livingDetailed();

/**
 * ¿La colonia "pasa hambre" para la política de caza "cuando falta comida"? La usan la caza y la pantalla (marca
 * de presa en el mapa): una sola regla (AUD3-10).
 */
export function foodLowForHunt(sim: Sim): boolean {
  return sim.stock.food < livingDetailed(sim) * HUNT_FOOD_DAYS;
}

function wantsHunt(s: StoneAge, k: number, hungry: boolean): boolean {
  const p = s.policy[s.fauna.species[k]];
  return s.fauna.mark[k] > 0 || p === HUNT_ALWAYS || (p === HUNT_WHEN_HUNGRY && hungry);
}

const nameOf = (sim: Sim, a: number) => sim.names[sim.agents.nameId[a]] ?? "Un colono";
/** El saber (fase 5, src/core/saber): `can` habilita (sin módulo, todo vale); `better` mejora (sin módulo, nada). */
const can = (sim: Sim, key: string) => sim.saber?.unlocked(key) ?? true;
const better = (sim: Sim, key: string) => sim.saber?.unlocked(key) === true;
const art = (name: string) => (name.endsWith("a") ? "una" : "un");

// ------------------------------------------------------------------ módulo

class StoneAgeSystem {
  private readonly W: number;
  private readonly H: number;
  private readonly plane: number;
  private readonly faunaRng: Rng;
  private readonly huntRng: Rng;
  private readonly fireRng: Rng;
  /** Fauna del lugar (fase 4): qué especies, cuántas y dónde están las cavernas. */
  private planC: FaunaPlan | null = null;
  private planD = -1;
  /** La fauna del lugar según su hondura; se rehace si el mapa creció hacia abajo (6c-3, src/core/marco). Pura. */
  private get plan(): FaunaPlan {
    const d = this.sim.map.d;
    if (!this.planC || this.planD !== d) {
      this.planC = faunaPlan(this.sim.site ?? DEFAULT_SITE, FAUNA_ARRIVE_PCT, d);
      this.planD = d;
    }
    return this.planC;
  }
  /**
   * Fase 6e (systems/vista.ts los pone): ¿el jugador pidió luz toda la noche en esa hoguera? y la primera vez que se
   * usa un saber (id del descubrimiento, colono o -1, casilla). Sin vista.ts, ninguna vela y nada se anota.
   */
  velando: ((pos: number) => boolean) | null = null;
  usoHook: ((id: string, a: number, pos: number) => void) | null = null;
  /** Cadenas (src/core/caos, D1): la hoguera `i` soltó chispas a hongos o a un huerto; true si el fuego lo lleva ese módulo. */
  incendioHook: ((i: number) => boolean) | null = null;
  /**
   * Fase 6a (systems/obras.ts los pone): dónde se talla si hay rincón de tallado (-1: en el borde del fuego), y hasta
   * dónde alumbra la brasa dormida de una hoguera (alcanza al corro que duerme alrededor: AUD6A-03).
   */
  carveSpot: (() => number) | null = null;
  emberLight: ((hearthPos: number) => number) | null = null;
  /** Muros de verdad, parte 6 (obras.ts): 0 afuera, 1 adentro de una casa (techo), 2 con su piel de abrigo. */
  casaAbrigo: ((i: number) => number) | null = null;
  /** Fase 6e, tajada 3 (vista.ts): ¿la casilla donde se cocina está junto al horno, y el horno tiene fuego? */
  hornoCerca: ((pos: number) => boolean) | null = null;
  /**
   * Fase 6g, tramo 1 (src/core/elaboracion la pone): las herramientas pasan a ser piezas con forma, material, grado y
   * desgaste. Con ella, `tools` y `toolDur` quedan en cero (se migraron) y todo pasa por aquí.
   */
  herr: HerrHook | null = null;
  /**
   * 8e (C1, criaturas/fauna.ts): cómo se defiende una criatura que se cazó sin abatirla (true: ya respondió y no va la
   * coz de siempre), y lo que pasa cuando se la abate (la bandada que se va, el año del albadón, la crónica).
   */
  defensaHook: ((k: number, a: number) => boolean) | null = null;
  abatidaHook: ((k: number, sp: number, a: number) => void) | null = null;
  /**
   * 8e (C2, criaturas/crianza.ts): la ranura es de un criado o de un animal que se amansa (no se mueve, no migra, no se
   * caza aquí); la luz viva de una brasilla criada (lo que huye de la luz no la pisa); un guardián criado cerca (ninguna
   * fiera ataca ahí); y un animal de carga en el nivel de quien construye. Sin criados, todos dan false.
   */
  criadoHook: ((k: number) => boolean) | null = null;
  luzVivaHook: ((i: number) => boolean) | null = null;
  guardaHook: ((i: number) => boolean) | null = null;
  cargaHook: ((a: number) => boolean) | null = null;
  /** Fase 6a-2: ¿la colonia quiere tallar ahora? (lo pregunta obras.ts para llevar a quien pidió el rincón a tallar
   * ahí). La misma cuenta que `workAtHearths`, hecha al momento: no depende de cuándo corrió la última pasada. */
  quiereTallar(): boolean {
    const sim = this.sim;
    const s = this.s;
    const canCarve = sim.stock.stone >= TOOL_STONE || (sim.stock.stone >= 1 && s.bone >= 1);
    if (this.herr) return s.hearthPos.length > 0 && this.herr.quiereTallar();
    return s.hearthPos.length > 0 && canCarve && s.tools + s.toolsInUse(sim) < Math.max(1, Math.ceil(livingDetailed(sim) / TOOLS_PER)) && can(sim, "tallar");
  }
  /** Caché del tick: ¿es de noche y la colonia sabe dormir la brasa? (derivado del tick y del saber). */
  private nightTick = -1;
  private nightDoze = false;

  constructor(
    private readonly sim: Sim,
    private readonly st: SystemsState,
    private readonly pf: PathFinder,
    readonly s: StoneAge,
  ) {
    this.W = sim.map.w;
    this.H = sim.map.h;
    this.plane = this.W * this.H;
    this.faunaRng = sim.stream("fauna");
    this.huntRng = sim.stream("caza");
    this.fireRng = sim.stream("fuego");
  }

  private xOf(i: number): number {
    return i % this.W;
  }
  private yOf(i: number): number {
    return Math.floor(i / this.W) % this.H;
  }
  private zOf(i: number): number {
    return Math.floor(i / this.plane);
  }
  /** Distancia Chebyshev en el mismo nivel (o 1e9 si están en niveles distintos). */
  private dist(i: number, j: number): number {
    if (this.zOf(i) !== this.zOf(j)) return 1e9;
    return Math.max(Math.abs(this.xOf(i) - this.xOf(j)), Math.abs(this.yOf(i) - this.yOf(j)));
  }

  /**
   * Brasa dormida (fase 6e): ¿la hoguera h duerme ahora? De noche, si la colonia sabe tapar la brasa (fuego_lento) y
   * nadie pidió luz toda la noche en esa hoguera. Dormida: gasta EMBER_BURN_PCT % y alumbra EMBER_RADIUS casillas.
   */
  dozing(h: number): boolean {
    const s = this.s;
    if (s.hearthFuel[h] <= 0) return false;
    const sim = this.sim;
    if (this.nightTick !== sim.tick) {
      this.nightTick = sim.tick;
      this.nightDoze = isNightTick(sim.tick) && better(sim, "fuego_lento");
    }
    if (this.nightDoze) return !(this.velando?.(s.hearthPos[h]) ?? false);
    // Tajada 3: de día sigue dormida hasta que alguien la sopla (o hasta la primera pasada del fuego del día).
    const pos = s.hearthPos[h];
    if (s.sinSoplar.length && s.sinSoplar.includes(pos)) return true;
    return s.nocheAntes && better(sim, "fuego_lento") && !(this.velando?.(pos) ?? false);
  }

  /**
   * Fase 6e, tajada 3: al amanecer cada brasa que durmió queda esperando que alguien la sople; quien pase despierto a
   * SOPLO_R casillas o menos se agacha y la sopla (pose de SOPLO_TICKS). Hasta entonces sigue dormida: alumbra poco.
   */
  private soplar(): void {
    const sim = this.sim;
    const s = this.s;
    const night = isNightTick(sim.tick);
    if (!night && s.nocheAntes && better(sim, "fuego_lento"))
      for (let h = 0; h < s.hearthPos.length; h++) {
        const p = s.hearthPos[h];
        if (s.hearthFuel[h] > 0 && !(this.velando?.(p) ?? false) && !s.sinSoplar.includes(p)) s.sinSoplar.push(p);
      }
    if (night) s.sinSoplar.length = 0;
    s.nocheAntes = night;
    for (let k = s.soplan.length - 2; k >= 0; k -= 2) if (s.soplan[k + 1] <= sim.tick) s.soplan.splice(k, 2);
    if (!s.sinSoplar.length) return;
    const ag = sim.agents;
    const people = sim.people;
    for (let q = s.sinSoplar.length - 1; q >= 0; q--) {
      const p = s.sinSoplar[q];
      const h = s.hearthPos.indexOf(p);
      if (h < 0 || s.hearthFuel[h] <= 0) {
        s.sinSoplar.splice(q, 1);
        continue;
      }
      let who = -1;
      for (let a = 0; a < ag.count && who < 0; a++) {
        if (ag.tier[a] !== Tier.Detailed) continue;
        const act = ag.activity[a];
        if (act === Activity.Dead || act === Activity.Sleeping || act === Activity.Eating) continue;
        if ((people?.lifeStage?.(ag.nameId[a]) ?? 1) === 0) continue;
        if (this.dist(ag.pos[a], p) <= SOPLO_R) who = a;
      }
      if (who < 0) continue;
      s.sinSoplar.splice(q, 1);
      s.soplan.push(who, sim.tick + SOPLO_TICKS);
    }
  }

  /** ¿La casilla está en la luz de una hoguera encendida? (una brasa dormida alumbra menos: EMBER_RADIUS). */
  lit(i: number): boolean {
    const s = this.s;
    for (let h = 0; h < s.hearthPos.length; h++)
      if (s.hearthFuel[h] > 0 && this.dist(i, s.hearthPos[h]) <= this.lightRadius(h)) return true;
    return false;
  }

  /**
   * Hasta dónde alumbra la hoguera h ahora: HEARTH_RADIUS encendida; dormida, EMBER_RADIUS, o hasta el corro que duerme
   * a su alrededor (fase 6a, AUD6A-03: los que duermen en el corro quedan en la luz de la brasa).
   */
  lightRadius(h: number): number {
    if (!this.dozing(h)) return HEARTH_RADIUS;
    return Math.max(EMBER_RADIUS, this.emberLight?.(this.s.hearthPos[h]) ?? EMBER_RADIUS);
  }

  /** ¿La casilla está en el calor de una hoguera encendida? (la brasa dormida también calienta). */
  warm(i: number): boolean {
    const s = this.s;
    for (let h = 0; h < s.hearthPos.length; h++) if (s.hearthFuel[h] > 0 && this.dist(i, s.hearthPos[h]) <= HEARTH_RADIUS) return true;
    return false;
  }

  // ---------------------------------------------------------------- heridas

  /** Hiere al colono `a` (herida del motor de eventos) y lo cuenta. */
  private hurt(a: number, grave: boolean, by: string, cause: string): void {
    const sim = this.sim;
    const pid = sim.agents.nameId[a];
    const mod = eventsOf(sim);
    if (mod) injure(mod.ctx, pid, grave, `Fue el ataque de ${by.toLowerCase()}. ${cause}`, "mordida");
    sim.people?.addThought(pid, "ataque_fiera");
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Ataque, i: grave ? 2 : 1, a: pid, s: by, n: grave ? 1 : 0 });
    const name = nameOf(sim, a);
    if (grave) {
      sim.addCard({
        title: `${by} hirió a ${name}`,
        text: `${name} quedó malherido y tendrá que guardar reposo unos días. Una hoguera encendida mantiene lejos a las fieras.`,
        options: [],
        personId: pid,
        gravity: "mala",
        source: "fauna:ataque", // un ataque: pausa también en "Solo lo importante" (autopause.ts)
        cause,
      });
    } else sim.say(`${by} hirió levemente a ${name}.`);
  }

  /** La fiera k ataca al colono a. */
  private attack(k: number, a: number, hunting: boolean): void {
    const f = this.s.fauna;
    const sim = this.sim;
    const sp = SPECIES[f.species[k]];
    f.cd[k] = sim.tick + FAUNA_ATTACK_COOLDOWN;
    // La fiera que ataca queda marcada para cazar (defensa): un toque menos en el celular.
    if (f.mark[k] === 0) f.mark[k] = 2;
    const s = this.s;
    const year = dateOf(sim.tick).year;
    if (s.attackYear !== year) {
      s.attackYear = year;
      s.attacksYear = 0;
      s.woundsYear = 0;
    }
    s.attacksYear++;
    if (this.faunaRng.int(100) >= FAUNA_ATTACK_HIT_PCT) {
      sim.say(`${nameOf(sim, a)} esquivó el zarpazo de ${art(sp.name)} ${sp.name}.`);
      return;
    }
    s.woundsYear++;
    const grave = this.faunaRng.int(100) < FAUNA_GRAVE_PCT;
    const by = `${art(sp.name) === "una" ? "Una" : "Un"} ${sp.name}`;
    this.hurt(a, grave, by, hunting ? `Lo hirió mientras lo cazaba: las fieras se defienden.` : `Andaba cerca de ${art(sp.name)} ${sp.name}, lejos de la luz de una hoguera.`);
  }

  // ---------------------------------------------------------------- fauna: movimiento

  /** Lista de colonos N0 vivos (posiciones descompuestas), para las distancias. */
  private collectDwarves(): void {
    const s = this.s;
    const ag = this.sim.agents;
    if (s.dAgent.length < ag.count) {
      const n = Math.max(ag.count, s.dAgent.length * 2);
      s.dAgent = new Int32Array(n);
      s.dX = new Int32Array(n);
      s.dY = new Int32Array(n);
      s.dZ = new Int32Array(n);
    }
    let n = 0;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ag.pos[a];
      s.dAgent[n] = a;
      s.dX[n] = p % this.W;
      s.dY[n] = Math.floor(p / this.W) % this.H;
      s.dZ[n] = Math.floor(p / this.plane);
      n++;
    }
    s.dN = n;
  }

  /** Índice (en la lista) del colono más cercano en el mismo nivel dentro de `r`, o -1. `onlyMoving`: ignora a quien está quieto trabajando. */
  private nearestDwarf(i: number, r: number, onlyMoving: boolean): number {
    const s = this.s;
    const ag = this.sim.agents;
    const x = this.xOf(i);
    const y = this.yOf(i);
    const z = this.zOf(i);
    let best = -1;
    let bd = r + 1;
    for (let k = 0; k < s.dN; k++) {
      if (s.dZ[k] !== z) continue;
      const d = Math.max(Math.abs(s.dX[k] - x), Math.abs(s.dY[k] - y));
      if (d >= bd) continue;
      if (onlyMoving && ag.activity[s.dAgent[k]] !== Activity.Walking) continue;
      bd = d;
      best = k;
    }
    return best;
  }

  /** ¿Puede un animal de la especie pisar la casilla j (vecina en el mismo nivel)? */
  private canStep(sp: number, j: number): boolean {
    const m = this.sim.map;
    if (!m.walkable(j) || m.tiles[j] === Tile.Hearth) return false;
    if (SPECIES[sp].shy && (this.lit(j) || this.luzVivaHook?.(j))) return false;
    return true;
  }

  /** Vecina (4 direcciones) del animal en i; dir 0..3; -1 si sale del mapa. */
  private neighbor(i: number, dir: number): number {
    const x = this.xOf(i);
    const y = this.yOf(i);
    if (dir === 0) return x > 0 ? i - 1 : -1;
    if (dir === 1) return x < this.W - 1 ? i + 1 : -1;
    if (dir === 2) return y > 0 ? i - this.W : -1;
    return y < this.H - 1 ? i + this.W : -1;
  }

  /** Paso que acerca (sign = -1) o aleja (sign = 1) del punto (tx, ty); -1 si no hay. */
  private stepRel(sp: number, i: number, tx: number, ty: number, sign: number): number {
    const d0 = Math.max(Math.abs(this.xOf(i) - tx), Math.abs(this.yOf(i) - ty));
    let best = -1;
    let bv = d0;
    let bm = Math.abs(this.xOf(i) - tx) + Math.abs(this.yOf(i) - ty);
    for (let dir = 0; dir < 4; dir++) {
      const j = this.neighbor(i, dir);
      if (j < 0 || !this.canStep(sp, j)) continue;
      const d = Math.max(Math.abs(this.xOf(j) - tx), Math.abs(this.yOf(j) - ty));
      const man = Math.abs(this.xOf(j) - tx) + Math.abs(this.yOf(j) - ty);
      const better = sign > 0 ? d > bv || (d === bv && man > bm) : d < bv || (d === bv && man < bm);
      if (better) {
        best = j;
        bv = d;
        bm = man;
      }
    }
    return best;
  }

  private moveTo(k: number, j: number): void {
    this.s.fauna.pos[k] = j;
  }

  /** Quita un animal del mapa (se fue o murió) y cancela su caza. */
  private dropAnimal(k: number): void {
    const f = this.s.fauna;
    const id = f.job[k];
    const jobs = this.st.jobs;
    if (id >= 0 && jobs.target[id] >= 0 && jobs.kind[id] === JOB_HUNT) cancelJob(this.sim, this.st, id);
    f.remove(k);
  }

  moveFauna(): void {
    const f = this.s.fauna;
    if (f.live === 0) return;
    this.collectDwarves();
    const rng = this.faunaRng;
    const s = this.s;
    const tick = this.sim.tick;
    for (let k = 0; k < f.cap; k++) {
      const sp = f.species[k];
      if (sp === NO_SPECIES || sp >= NUM_SPECIES_BASE) continue; // 8e (C1): las criaturas las mueve criaturas/fauna.ts
      if (this.criadoHook?.(k)) continue; // 8e (C2): los criados los mueve criaturas/crianza.ts
      const def = SPECIES[sp];
      const i = f.pos[k];
      // Casilla que dejó de ser pisable (excavación cerrada, hoguera nueva…): se aparta o se va.
      if (!this.sim.map.walkable(i)) {
        this.dropAnimal(k);
        continue;
      }
      if (f.state[k] === Beast.Leave) {
        const x = this.xOf(i);
        const y = this.yOf(i);
        if (x === 0 || y === 0 || x === this.W - 1 || y === this.H - 1) {
          this.dropAnimal(k);
          continue;
        }
        // Hacia el borde más cercano.
        const tx = x < this.W - 1 - x ? -1000 : this.W + 1000;
        const ty = y < this.H - 1 - y ? -1000 : this.H + 1000;
        const ex = Math.min(x, this.W - 1 - x) <= Math.min(y, this.H - 1 - y);
        const j = this.stepRel(sp, i, ex ? tx : x, ex ? y : ty, -1);
        if (j >= 0) this.moveTo(k, j);
        else {
          const r = this.neighbor(i, rng.int(4));
          if (r >= 0 && this.canStep(sp, r)) this.moveTo(k, r);
        }
        continue;
      }
      if (def.aggro > 0) {
        const n = this.nearestDwarf(i, def.aggro, false);
        if (n >= 0 && !this.lit(this.sim.agents.pos[s.dAgent[n]]) && !this.guardaHook?.(this.sim.agents.pos[s.dAgent[n]])) {
          f.state[k] = Beast.Stalk;
          const a = s.dAgent[n];
          const d = Math.max(Math.abs(s.dX[n] - this.xOf(i)), Math.abs(s.dY[n] - this.yOf(i)));
          if (d <= 1) {
            if (f.cd[k] <= tick) this.attack(k, a, false);
            continue;
          }
          const j = this.stepRel(sp, i, s.dX[n], s.dY[n], -1);
          if (j >= 0) this.moveTo(k, j);
          continue;
        }
        f.state[k] = Beast.Wander;
      } else if (def.flee > 0) {
        // Huye de quien camina cerca; quien está quieto apuntando no la espanta (acecho).
        const n = this.nearestDwarf(i, def.flee, true);
        if (n >= 0) {
          f.state[k] = Beast.Flee;
          const j = this.stepRel(sp, i, s.dX[n], s.dY[n], 1);
          if (j >= 0) this.moveTo(k, j);
          continue;
        }
        f.state[k] = Beast.Wander;
      }
      if (rng.int(100) < def.roam) {
        const j = this.neighbor(i, rng.int(4));
        if (j >= 0 && this.canStep(sp, j)) this.moveTo(k, j);
      }
    }
  }

  // ---------------------------------------------------------------- fauna: vida (estaciones, llegadas, crías)

  /** Casilla pisable cerca de i (en el mismo nivel), al azar; -1 si no hay. */
  private spotNear(sp: number, i: number): number {
    const rng = this.faunaRng;
    const start = rng.int(4);
    for (let t = 0; t < 4; t++) {
      const j = this.neighbor(i, (start + t) % 4);
      if (j >= 0 && this.canStep(sp, j) && this.sim.map.tiles[j] === Tile.Open) return j;
    }
    return this.sim.map.tiles[i] === Tile.Open ? i : -1;
  }

  /** Una manada de superficie entra por un borde. */
  private arriveSurface(sp: number, n: number): void {
    const rng = this.faunaRng;
    const m = this.sim.map;
    const side = rng.int(4);
    const along = rng.int(side < 2 ? this.H : this.W);
    let x = side === 0 ? 0 : side === 1 ? this.W - 1 : along;
    let y = side < 2 ? along : side === 2 ? 0 : this.H - 1;
    const dx = side === 0 ? 1 : side === 1 ? -1 : 0;
    const dy = side === 2 ? 1 : side === 3 ? -1 : 0;
    let at = -1;
    for (let t = 0; t < 6 && at < 0; t++, x += dx, y += dy) {
      if (!m.inBounds(x, y, 0)) break;
      const i = m.idx(x, y, 0);
      if (m.tiles[i] === Tile.Open && this.canStep(sp, i)) at = i;
    }
    if (at < 0) return;
    let placed = 0;
    for (let c = 0; c < n; c++) {
      const p = c === 0 ? at : this.spotNear(sp, at);
      if (p < 0) break;
      if (this.s.fauna.add(sp, p, this.sim.tick - FAUNA_GROWN_TICKS) < 0) break;
      placed++;
    }
    if (placed > 0) {
      const d = SPECIES[sp];
      this.sim.say(d.dangerous ? `${placed === 1 ? `Llegó ${art(d.name)} ${d.name}` : `Llegaron ${placed} ${d.plural}`} a la montaña. Cuidado lejos del fuego.` : `Una manada de ${d.plural} llegó a la ladera.`);
    }
  }

  /** Un animal de caverna sale de una grieta en lo excavado (lejos de los enanos y de la luz). */
  private emergeCave(sp: number): void {
    const rng = this.faunaRng;
    const m = this.sim.map;
    const def = SPECIES[sp];
    if (def.minZ >= m.d) return;
    const caverns = this.plan.caverns;
    // Batería lenta del 2026-12-24 (decisión "La barba vuelve a aguantar lo árido"): una fiera de lo hondo sale de una
    // caverna a la que la colonia ya se abrió paso, no de la roca maciza que se cava (como en Dwarf Fortress: lo que
    // vive abajo llega cuando se rompe la caverna). Sin caverna abierta, la cava honda de la tierra tranquila no trae
    // tragaluces.
    let open: number[] | null = null;
    if (def.dangerous) {
      const flags = eventsOf(this.sim)?.state.flags;
      open = cavernasAbiertas(this.sim, (f) => flags?.has(f) ?? false).filter((z) => z >= def.minZ && z < m.d);
      if (open.length === 0) return;
    }
    for (let t = 0; t < 24; t++) {
      // Los trotahongos viven en los estratos de cavernas abiertas (fase 4); las fieras, en las cavernas abiertas; los
      // demás, en cualquier túnel hondo.
      const z = open ? open[rng.int(open.length)] : sp === SP_TROTAHONGO && caverns.length > 0 ? caverns[rng.int(caverns.length)] : def.minZ + rng.int(m.d - def.minZ);
      const i = m.idx(rng.int(this.W), rng.int(this.H), z);
      if (m.tiles[i] !== Tile.Open || !this.canStep(sp, i) || this.lit(i)) continue;
      if (this.nearestDwarf(i, 6, false) >= 0) continue;
      if (this.s.fauna.add(sp, i, this.sim.tick - FAUNA_GROWN_TICKS) >= 0 && def.dangerous)
        this.sim.say(`Algo se arrastra en los túneles del nivel ${z}: ${art(def.name)} ${def.name}. Le teme a la luz.`);
      return;
    }
  }

  lifeFauna(): void {
    const sim = this.sim;
    const f = this.s.fauna;
    const rng = this.faunaRng;
    const season = dateOf(sim.tick).season;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    this.collectDwarves();
    // Migración: quien no es de esta estación se va por el borde.
    for (let k = 0; k < f.cap; k++) {
      const sp = f.species[k];
      if (sp !== NO_SPECIES && !SPECIES[sp].seasons[season] && f.state[k] !== Beast.Leave && !this.criadoHook?.(k)) f.state[k] = Beast.Leave;
    }
    const plan = this.plan;
    const cold = climateOf(sim).cold[season];
    // 8e (C1): las criaturas fantásticas (8 en adelante) llegan y se mueven por su módulo (criaturas/fauna.ts), con su
    // propio flujo de azar: aquí solo las de antes, así su azar no cambia.
    for (let sp = 0; sp < NUM_SPECIES_BASE; sp++) {
      const def = SPECIES[sp];
      const cap = plan.caps[sp]; // fauna del lugar (fase 4); 0 = no vive aquí
      if (cap <= 0 || !def.seasons[season]) continue;
      if (def.dangerous && day < FAUNA_DANGER_FROM_DAY) continue;
      let n = 0;
      let adults = 0;
      for (let k = 0; k < f.cap; k++)
        if (f.species[k] === sp && f.state[k] !== Beast.Leave && !this.criadoHook?.(k)) {
          n++;
          if (sim.tick - f.born[k] >= FAUNA_GROWN_TICKS) adults++;
        }
      if (n >= cap || f.live >= f.cap) continue;
      // Llegadas: la especie que falta; en cavernas, hasta la mitad del tope; las fieras de la superficie que viven
      // todo el año, hasta su tope con la mitad de probabilidad (decisión "El lugar aprieta": el peligro de la zona
      // decide cuántas rondan; antes nunca pasaban de una, porque solo llegaban si no quedaba ninguna).
      const beast = def.dangerous && !def.cave && def.seasons.every(Boolean);
      if (n === 0 || (def.cave && n < Math.ceil(cap / 2)) || beast) {
        if (rng.int(100) >= (n > 0 ? plan.arrivePct >> 1 : plan.arrivePct)) continue;
        if (def.cave) this.emergeCave(sp);
        else this.arriveSurface(sp, def.herd[0] + rng.int(def.herd[1] - def.herd[0] + 1));
        continue;
      }
      // Cría: dos adultos, fuera del frío del lugar (las de caverna crían todo el año).
      if (adults < 2 || (cold && !def.cave) || rng.int(100) >= FAUNA_BREED_PCT) continue;
      let pick = rng.int(adults);
      for (let k = 0; k < f.cap; k++) {
        if (f.species[k] !== sp || f.state[k] === Beast.Leave || sim.tick - f.born[k] < FAUNA_GROWN_TICKS || this.criadoHook?.(k)) continue;
        if (pick-- > 0) continue;
        const p = this.spotNear(sp, f.pos[k]);
        if (p >= 0) f.add(sp, p, sim.tick, Math.max(1, def.hp >> 1));
        break;
      }
    }
  }

  // ---------------------------------------------------------------- caza

  runHunts(): void {
    const sim = this.sim;
    const st = this.st;
    const jobs = st.jobs;
    const f = this.s.fauna;
    const ag = sim.agents;
    const ex = st.extra;
    this.carry();
    if (f.live === 0) return;
    const hungry = foodLowForHunt(sim);
    let repaths = 0;
    for (let k = 0; k < f.cap; k++) {
      if (f.species[k] === NO_SPECIES || this.criadoHook?.(k)) continue; // 8e (C2): a los criados no se los caza
      const pos = f.pos[k];
      let id = f.job[k];
      if (id >= 0 && (jobs.target[id] < 0 || jobs.kind[id] !== JOB_HUNT)) id = f.job[k] = -1; // terminado o reemplazado
      const want = wantsHunt(this.s, k, hungry) && f.state[k] !== Beast.Leave;
      if (!want) {
        // Sin interés (la comida volvió, se desmarcó): se suelta si nadie la estaba cazando, o si se desmarcó.
        if (id >= 0 && (jobs.claim[id] < 0 || (f.mark[k] === 0 && this.s.policy[f.species[k]] === HUNT_NEVER))) {
          cancelJob(sim, st, id);
          f.job[k] = -1;
        }
        continue;
      }
      if (id < 0) {
        if (jobs.jobAt[pos] < 0 && can(sim, "caza")) f.job[k] = jobs.create(pos, JOB_HUNT);
        continue;
      }
      jobs.move(id, pos);
      const a = jobs.claim[id];
      if (a < 0 || ag.job[a] !== id) continue;
      const act = ag.activity[a];
      if (act === Activity.Eating || act === Activity.Sleeping) continue;
      const target = jobs.target[id];
      if (canWorkFrom(sim.map, ag.pos[a], target, JOB_HUNT)) {
        if (ex.hasPath(a)) ex.clearPath(a); // a tiro: se detiene a apuntar
        continue;
      }
      if (ex.hasPath(a) && this.dist(ex.pathGoal[a], target) <= 2) continue;
      if (repaths >= HUNT_REPATHS) continue;
      repaths++;
      const p = this.pf.path(ag.pos[a], target, HUNT_PATH_NODES);
      if (p && p.length > 0) {
        ex.setPath(a, p, target);
        ag.activity[a] = Activity.Walking;
      } else {
        releaseJob(sim, st, a);
        ex.clearPath(a);
        if (act === Activity.Walking || act === Activity.Working) ag.activity[a] = Activity.Idle;
        jobs.backoff(id, sim.tick);
      }
    }
  }

  completeHunt(id: number, a: number): void {
    const sim = this.sim;
    const f = this.s.fauna;
    let k = -1;
    for (let j = 0; j < f.cap; j++) if (f.species[j] !== NO_SPECIES && f.job[j] === id) k = j;
    if (k < 0) return;
    f.job[k] = -1;
    const sp = f.species[k];
    const def = SPECIES[sp];
    const pid = sim.agents.nameId[a];
    const skill = sim.people ? sim.people.skillLevel(pid, SKILL_COMBATE) | 0 : 0;
    // Fase 6g: la lanza es una pieza; su grado suma o resta la mitad de "lo que hace su uso".
    const uso = this.herr ? this.herr.lanza(a) : a < this.s.toolDur.length && this.s.toolDur[a] > 0 ? 0 : null;
    const tool = uso !== null;
    const rng = this.huntRng;
    const hitPct = Math.min(95, HUNT_HIT_BASE + 2 * skill + (uso !== null ? 15 + Math.trunc(uso / 2) : 0) + (better(sim, "caza_certera") ? 10 : 0));
    // Fase 6e: la primera cacería con la punta endurecida (vista.ts mira si esa persona lo sabe).
    if (this.usoHook && better(sim, "caza_certera")) this.usoHook("punta_endurecida", a, sim.agents.pos[a]);
    if (rng.int(100) < hitPct) {
      const dmg = 2 + (tool ? 1 : 0) + (skill >= 10 ? 1 : 0);
      if (f.hp[k] <= dmg) {
        this.killAnimal(k, a);
        return;
      }
      f.hp[k] -= dmg;
    }
    // Herida o fallo: la presa huye; la fiera responde.
    if (this.defensaHook?.(k, a)) return;
    if (def.dangerous) {
      if (rng.int(100) < HUNT_REVENGE_PCT) this.attack(k, a, true);
    } else {
      f.state[k] = Beast.Flee;
      if (rng.int(100) < HUNT_KICK_PCT) this.hurt(a, false, `${art(def.name) === "una" ? "Una" : "Un"} ${def.name}`, "Lo pateó la presa que cazaba.");
    }
  }

  private killAnimal(k: number, a: number): void {
    const sim = this.sim;
    const f = this.s.fauna;
    const def = SPECIES[f.species[k]];
    const young = sim.tick - f.born[k] < FAUNA_GROWN_TICKS;
    const part = (v: number) => (young ? Math.ceil(v / 2) : v);
    // Corral (saber): las presas mansas dan la mitad más de carne.
    const meat = part(def.meat) + (!def.dangerous && better(sim, "corral") ? Math.ceil(part(def.meat) / 2) : 0);
    const hide = young ? 0 : def.hide;
    const bone = part(def.bone);
    const extra = [hide ? `${hide} de cuero` : "", bone ? `${bone} de hueso` : ""].filter(Boolean).join(" y ");
    const name = nameOf(sim, a);
    const pid = sim.agents.nameId[a];
    this.st.juiceHook?.(a, 3); // fase 6b: la sangre de la presa calma la sed
    // Fase 6e, tajada 3: el cazador carga la presa hasta el fuego; la carne llega al almacén cuando la trae.
    const goal = this.hearthGoal(sim.agents.pos[a]);
    const path = goal >= 0 ? this.pf.path(sim.agents.pos[a], goal, HUNT_PATH_NODES) : null;
    if (path && path.length > 0) {
      this.s.cargan.push(a, f.species[k], meat, hide, bone, goal, sim.tick);
      this.st.extra.setPath(a, path, goal);
      sim.agents.activity[a] = Activity.Walking;
      sim.say(PRESA.trae(name, art(def.name), def.name, meat, extra));
    } else {
      this.deliver(a, meat, hide, bone);
      sim.say(`${name} cazó ${art(def.name)} ${def.name}: +${meat} de comida${extra ? `, ${extra}` : ""}.`);
    }
    if (def.dangerous)
      sim.addCard({
        title: `${name} abatió ${art(def.name)} ${def.name}`,
        text: `La fiera ya no rondará la colonia. Su cuero y sus huesos quedan para la colonia.`,
        options: [],
        personId: pid,
        gravity: "buena",
        cause: `${name} salió a cazarla.`,
      });
    this.abatidaHook?.(k, f.species[k], a);
    f.remove(k);
  }

  /** La presa llega al almacén: carne, cuero y hueso, y el cazador vuelve contento. */
  private deliver(a: number, meat: number, hide: number, bone: number): void {
    const sim = this.sim;
    sim.stock.food += meat;
    this.s.hide += hide;
    this.s.bone += bone;
    sim.people?.addThought(sim.agents.nameId[a], "cazo_presa");
  }

  /** Casilla caminable junto a la hoguera más cercana (mismo nivel primero), o -1 si no hay hogueras. */
  private hearthGoal(from: number): number {
    const s = this.s;
    const m = this.sim.map;
    let best = -1, bd = Infinity;
    for (let h = 0; h < s.hearthPos.length; h++) {
      const d = this.dist(from, s.hearthPos[h]);
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    if (best < 0) return -1;
    const p = s.hearthPos[best];
    for (let dir = 0; dir < 4; dir++) {
      const j = this.neighbor(p, dir);
      if (j >= 0 && m.walkable(j)) return j;
    }
    return -1;
  }

  /** Las presas a cuestas: llegan al fuego (o el cazador se desvió: la deja en el almacén igual) o se pierden. */
  private carry(): void {
    const sim = this.sim;
    const s = this.s;
    if (!s.cargan.length) return;
    const ag = sim.agents;
    const ex = this.st.extra;
    for (let k = s.cargan.length - 7; k >= 0; k -= 7) {
      const a = s.cargan[k], goal = s.cargan[k + 5];
      const dead = a >= ag.count || ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead;
      if (dead) {
        sim.say(PRESA.perdida(sim.names[ag.nameId[a]] ?? "El cazador", SPECIES[s.cargan[k + 1]]?.name ?? "animal"));
        s.cargan.splice(k, 7);
        continue;
      }
      const there = !ex.hasPath(a) || ex.pathGoal[a] !== goal || sim.tick - s.cargan[k + 6] > TICKS_PER_DAY / 2;
      if (!there) continue;
      this.deliver(a, s.cargan[k + 2], s.cargan[k + 3], s.cargan[k + 4]);
      s.cargan.splice(k, 7);
    }
  }

  // ---------------------------------------------------------------- fuego

  /** ¿Hay hongos o un huerto pegados a la casilla (8 vecinos, mismo nivel)? Cuántos. */
  private flammableAround(i: number, burn: boolean): number {
    const m = this.sim.map;
    const x = this.xOf(i);
    const y = this.yOf(i);
    const z = this.zOf(i);
    let n = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx | dy) === 0 || !m.inBounds(x + dx, y + dy, z)) continue;
        const j = m.idx(x + dx, y + dy, z);
        const t = m.tiles[j];
        if (t !== Tile.Farm && t !== Tile.Fungus) continue;
        n++;
        if (burn) {
          m.setTile(j, Tile.Open);
          m.clearMark(j);
        }
      }
    return n;
  }

  /** Puesto libre junto a la hoguera h (casilla abierta vecina sin trabajos); -1 si no hay. */
  private freeSpot(h: number): number {
    const m = this.sim.map;
    const i = this.s.hearthPos[h];
    for (let dir = 0; dir < 4; dir++) {
      const j = this.neighbor(i, dir);
      if (j >= 0 && m.tiles[j] === Tile.Open && m.marks[j] === Mark.None && this.st.jobs.jobAt[j] < 0) return j;
    }
    return -1;
  }

  /** Fase 6g: ¿la casilla está pegada a una hoguera? (el lugar de quien talla en el borde del fuego). */
  hearthBesideAny(j: number): boolean {
    return j >= 0 && this.hearthBeside(j, false) >= 0;
  }

  /** Hoguera (índice) pegada a la casilla j; `litOnly`: solo encendidas. -1 si no hay. */
  private hearthBeside(j: number, litOnly: boolean): number {
    const s = this.s;
    for (let h = 0; h < s.hearthPos.length; h++) {
      const p = s.hearthPos[h];
      if (litOnly && s.hearthFuel[h] <= 0) continue;
      const d = p - j;
      if ((d === 1 || d === -1) && this.yOf(p) === this.yOf(j) && this.zOf(p) === this.zOf(j)) return h;
      if ((d === this.W || d === -this.W) && this.zOf(p) === this.zOf(j)) return h;
    }
    return -1;
  }

  runFire(): void {
    const sim = this.sim;
    const s = this.s;
    const m = sim.map;
    // Hogueras que ya no están (un derrumbe las tapó).
    for (let h = s.hearthPos.length - 1; h >= 0; h--)
      if (m.tiles[s.hearthPos[h]] !== Tile.Hearth) {
        s.hearthPos.splice(h, 1);
        s.hearthFuel.splice(h, 1);
      }
    this.soplar();
    // Combustible: cada hoguera consume del almacén; sin combustible se apaga y vuelve a prender sola.
    let wentOut = false;
    let litCount = 0;
    for (let h = 0; h < s.hearthPos.length; h++) {
      const was = s.hearthFuel[h] > 0;
      // Brasa dormida (fase 6e): de noche, tapada con ceniza, gasta menos (y alumbra menos: lit).
      const doze = this.dozing(h);
      if (doze) this.usoHook?.("brasa_dormida", -1, s.hearthPos[h]);
      s.hearthFuel[h] = Math.max(0, s.hearthFuel[h] - (doze ? Math.floor((FIRE_PERIOD * EMBER_BURN_PCT) / 100) : FIRE_PERIOD));
      if (s.hearthFuel[h] <= 0 && s.fuel > 0) {
        s.fuel--;
        s.hearthFuel[h] += FUEL_TICKS;
      }
      if (s.hearthFuel[h] > 0) litCount++;
      else if (was) wentOut = true;
    }
    if (wentOut && sim.tick - s.saidOutTick >= TICKS_PER_DAY) {
      s.saidOutTick = sim.tick;
      sim.say(
        this.st.farms > 0
          ? "Una hoguera se apagó: no queda combustible. Ya van a juntar tallos secos de los huertos."
          : "Una hoguera se apagó: no queda combustible. Un huerto 🌱 da tallos secos para el fuego; excavar tierra u hongos, raíces y tallos.",
      );
    }
    // Incendio: solo una hoguera encendida pegada a hongos o a un huerto (la brasa tapada con ceniza no salta).
    for (let h = 0; h < s.hearthPos.length; h++) {
      if (s.hearthFuel[h] <= 0 || this.dozing(h)) continue;
      const i = s.hearthPos[h];
      if (this.flammableAround(i, false) === 0 || this.fireRng.int(1000) >= FIRE_RISK_PERMILLE) continue;
      this.wildfire(i);
    }
    s.cooked = Math.min(s.cooked, Math.max(0, sim.stock.food));
    if (Math.floor(sim.tick / FIRE_PERIOD) % Math.max(1, Math.round(COLD_PERIOD / FIRE_PERIOD)) === 0) this.warmth();
    this.workAtHearths(litCount);
    this.gatherFuel();
  }

  /**
   * Tallos secos para el fuego (AUD3-02): con hogueras y el combustible (guardado y en camino) por debajo de
   * FUEL_TARGET_DAYS días, se crea un trabajo de juntar tallos sobre el huerto más cercano a una hoguera (hasta
   * uno por hoguera, máximo 2). Con combustible de sobra se sueltan los que nadie empezó.
   */
  private gatherFuel(): void {
    const sim = this.sim;
    const st = this.st;
    const jobs = st.jobs;
    const s = this.s;
    const m = sim.map;
    const hearths = s.hearthPos.length;
    const need = hearths * FUEL_TARGET_DAYS * Math.ceil(TICKS_PER_DAY / FUEL_TICKS);
    let open = 0;
    for (let id = 0; id < jobs.high; id++) {
      const t = jobs.target[id];
      if (t < 0 || jobs.kind[id] !== JOB_FUEL) continue;
      if (m.tiles[t] !== Tile.Farm || m.marks[t] !== Mark.None || (jobs.claim[id] < 0 && s.fuel >= need)) {
        cancelJob(sim, st, id);
        continue;
      }
      open++;
    }
    if (hearths === 0 || livingDetailed(sim) === 0) return;
    const max = Math.min(2, hearths);
    while (open < max && s.fuel + open * FUEL_PER_STALKS < need) {
      const j = this.farmNearHearth();
      if (j < 0) return;
      jobs.create(j, JOB_FUEL);
      open++;
    }
  }

  /** Huerto libre (sin marca ni trabajo) más cercano a una hoguera de su nivel; si no hay, -1. Orden fijo. */
  private farmNearHearth(): number {
    const m = this.sim.map;
    const s = this.s;
    const jobAt = this.st.jobs.jobAt;
    const plane = this.W * this.H;
    let best = -1;
    let bestD = Infinity;
    const seen = new Set<number>();
    for (const hp of s.hearthPos) {
      const z = this.zOf(hp);
      if (seen.has(z)) continue;
      seen.add(z);
      const lo = z * plane;
      for (let i = lo; i < lo + plane; i++) {
        if (m.tiles[i] !== Tile.Farm || m.marks[i] !== Mark.None || jobAt[i] >= 0) continue;
        let d = Infinity;
        for (const h of s.hearthPos) if (this.zOf(h) === z) d = Math.min(d, this.dist(i, h));
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    return best;
  }

  completeFuel(a: number, t: number): void {
    const sim = this.sim;
    if (sim.map.tiles[t] !== Tile.Farm) return;
    this.s.fuel += FUEL_PER_STALKS;
    sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
  }

  wildfire(i: number): void {
    // Cadenas (src/core/caos, D1): donde el fuego se propaga, la chispa entra a su lista y la carta la da ese módulo.
    if (this.incendioHook?.(i)) return;
    const sim = this.sim;
    const ag = sim.agents;
    const m = sim.map;
    const x = this.xOf(i);
    const y = this.yOf(i);
    const z = this.zOf(i);
    let farm = 0;
    let fungus = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        if ((dx | dy) !== 0 && m.inBounds(x + dx, y + dy, z)) {
          const t = m.tiles[m.idx(x + dx, y + dy, z)];
          if (t === Tile.Farm) farm++;
          else if (t === Tile.Fungus) fungus++;
        }
    this.flammableAround(i, true);
    const what = [farm ? `${farm} ${farm === 1 ? "casilla" : "casillas"} de huerto` : "", fungus ? `${fungus} de hongos` : ""].filter(Boolean).join(" y ");
    // Quien estaba al lado del fuego se chamusca (leve) y todos los que lo ven se asustan.
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const d = this.dist(ag.pos[a], i);
      if (d <= 1) {
        const mod = eventsOf(sim);
        if (mod) injure(mod.ctx, ag.nameId[a], false, "", "quemadura");
      }
      if (d <= HEARTH_RADIUS + 3) sim.people?.addThought(ag.nameId[a], "vio_incendio");
    }
    sim.addCard({
      title: "Las chispas prendieron fuego",
      text: `Se quemaron ${what} junto a una hoguera. Lejos de los hongos y los huertos, el fuego no se escapa.`,
      options: [],
      gravity: "mala",
      cause: "La hoguera estaba pegada a hongos o a un huerto y soltó chispas.",
    });
  }

  /** En invierno: calor junto al fuego o frío en los niveles altos (las pieles abrigan a uno cada una). */
  private warmth(): void {
    const sim = this.sim;
    if (!climateOf(sim).cold[dateOf(sim.tick).season]) return; // el frío del lugar (fase 4: más largo en la tundra)
    const people = sim.people;
    if (!people) return;
    const ag = sim.agents;
    const ev = eventsOf(sim);
    // Las pieles sueltas abrigan primero a los mayores (los únicos a los que el frío mata, REV3-07): los demás toman
    // las que sobran. Quien lleva abrigo (6g) no gasta una.
    const mayor = (a: number) => (people.lifeStage?.(ag.nameId[a]) ?? 1) === 2;
    // Muros, parte 6: adentro de una casa no se pasa el frío de la intemperie (techo). Quien duerme en ella no necesita
    // una piel suelta (la casa cerrada guarda el calor de los que duermen juntos, como el corro junto al fuego); con la
    // piel de abrigo de la casa, nadie adentro la necesita (`casaAbrigo`: 0 afuera, 1 bajo techo, 2 con la piel).
    const casa = this.casaAbrigo;
    const enCasa = (a: number) => {
      const c = casa ? casa(ag.pos[a]) : 0;
      return c >= 2 || (c === 1 && ag.activity[a] === Activity.Sleeping);
    };
    const sinAbrigo = (a: number) => !this.warm(ag.pos[a]) && this.zOf(ag.pos[a]) <= COLD_MAX_Z && !this.herr?.abrigo?.(a) && !enCasa(a);
    let paraMayores = 0;
    for (let a = 0; a < ag.count; a++)
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && mayor(a) && sinAbrigo(a)) paraMayores++;
    let covered = 0;
    let coveredMayores = 0;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ag.pos[a];
      const pid = ag.nameId[a];
      // Frío extremo (REV3-07): a la intemperie (superficie, sin fuego ni piel) junta frío; si no, se le pasa.
      let exposed = false;
      if (this.warm(p)) people.addThought(pid, "calor_hoguera");
      else if (sinAbrigo(a)) {
        const old = mayor(a);
        if (old ? coveredMayores < this.s.hide : covered < this.s.hide - Math.min(this.s.hide, paraMayores)) {
          if (old) coveredMayores++;
          else covered++;
        } else {
          people.addThought(pid, "paso_frio");
          exposed = this.zOf(p) === 0 && !(casa && casa(p) > 0);
        }
      }
      if (ev) exposeCold(ev.ctx, pid, a, exposed, COLD_PERIOD);
    }
  }

  /** Crea trabajos de cocinar y tallar en los puestos de las hogueras; suelta los que ya no tienen sentido. */
  private workAtHearths(litCount: number): void {
    const sim = this.sim;
    const st = this.st;
    const jobs = st.jobs;
    const s = this.s;
    const alive = livingDetailed(sim);
    const raw = sim.stock.food - s.cooked;
    const wantCook = litCount > 0 && raw >= COOK_RAW && s.cooked < Math.ceil(alive * COOK_TARGET_DAYS) && can(sim, "cocinar");
    const tools = s.tools + s.toolsInUse(sim);
    const canCarve = sim.stock.stone >= TOOL_STONE || (sim.stock.stone >= 1 && s.bone >= 1);
    const wantCarve = this.herr ? s.hearthPos.length > 0 && this.herr.quiereTallar() : s.hearthPos.length > 0 && canCarve && tools < Math.max(1, Math.ceil(alive / TOOLS_PER)) && can(sim, "tallar");
    let cook = 0;
    let carve = 0;
    // Fase 6a: con el rincón de tallado hecho, se talla allí y no en el borde del fuego.
    const spot = this.carveSpot?.() ?? -1;
    for (let id = 0; id < jobs.high; id++) {
      const t = jobs.target[id];
      if (t < 0) continue;
      const kind = jobs.kind[id];
      if (kind !== JOB_COOK && kind !== JOB_CARVE) continue;
      const ok = (kind === JOB_CARVE && t === spot) || (this.hearthBeside(t, kind === JOB_COOK) >= 0 && sim.map.tiles[t] === Tile.Open);
      const useful = kind === JOB_COOK ? wantCook : wantCarve;
      if (!ok || (!useful && jobs.claim[id] < 0)) {
        cancelJob(sim, st, id);
        continue;
      }
      if (kind === JOB_COOK) cook++;
      else carve++;
    }
    if (alive === 0) return;
    for (let h = 0; h < s.hearthPos.length; h++) {
      const lit = s.hearthFuel[h] > 0;
      if (wantCook && lit && cook < Math.min(2, litCount)) {
        const j = this.freeSpot(h);
        if (j >= 0) {
          jobs.create(j, JOB_COOK);
          cook++;
        }
      }
      // Fase 6g: con las piezas hay mucho más que tallar y atar; mientras el dueño talla en su rincón, otro puede
      // tallar en el borde del fuego (el rincón sigue siendo solo suyo). Sin la elaboración, uno solo como antes.
      if (wantCarve && carve < (this.herr && spot >= 0 ? 2 : 1)) {
        const j = spot >= 0 ? (jobs.jobAt[spot] < 0 ? spot : this.herr ? this.freeSpot(h) : -1) : this.freeSpot(h);
        if (j >= 0) {
          jobs.create(j, JOB_CARVE);
          carve++;
        }
      }
    }
  }

  completeCook(a: number): void {
    const sim = this.sim;
    const s = this.s;
    if (sim.stock.food - s.cooked < COOK_RAW) return;
    const pid = sim.agents.nameId[a];
    // Horno de barro (tajada 3): la ración de más sale solo si se cocina junto al horno (y el horno tiene fuego).
    const pos = sim.agents.pos[a];
    const horno = better(sim, "horno") && (this.hornoCerca ? this.hornoCerca(pos) : true);
    if (horno) this.usoHook?.("horno", a, pos);
    const y = COOK_YIELD + (sim.people && sim.people.skillLevel(pid, SKILL_COCINA) >= COOK_SKILL_BONUS ? 1 : 0) + (horno ? 1 : 0);
    sim.stock.food += y - COOK_RAW;
    s.cooked += y;
    sim.people?.addThought(pid, "termino_trabajo");
  }

  completeCarve(a: number, pos = -1): void {
    const sim = this.sim;
    const s = this.s;
    if (this.herr) {
      this.herr.tallar(a, pos >= 0 ? pos : sim.agents.pos[a]);
      return;
    }
    if (s.bone >= 1 && sim.stock.stone >= 1) {
      s.bone--;
      sim.stock.stone--;
    } else if (sim.stock.stone >= TOOL_STONE) sim.stock.stone -= TOOL_STONE;
    else return;
    s.tools++;
    sim.people?.addThought(sim.agents.nameId[a], "creo_algo");
  }

  // ---------------------------------------------------------------- herramientas y ganchos

  speed(a: number, skill: number, v: number): number {
    // El saber (fase 5): galería apuntalada (excavar +15 %) y narria (construir +10 %).
    if (skill === SKILL_MINERIA && better(this.sim, "excavar_rapido")) v = Math.floor((v * 115) / 100);
    else if (skill === SKILL_CONSTRUCCION && better(this.sim, "acarreo")) v = Math.floor((v * 110) / 100);
    // 8e (C2): un animal de carga criado en su nivel tira de la narria (crianza.ts, CARGA_PCT).
    if (skill === SKILL_CONSTRUCCION && this.cargaHook?.(a)) v = Math.floor((v * 110) / 100);
    if (this.herr) return this.herr.speed(a, v);
    if (skill !== SKILL_MINERIA && skill !== SKILL_COMBATE) return v;
    const s = this.s;
    s.ensureAgents(this.sim.agents.capacity);
    if (s.toolDur[a] === 0 && s.tools > 0) {
      s.tools--;
      s.toolDur[a] = better(this.sim, "herramienta_dura") ? Math.floor((TOOL_DURABILITY * 3) / 2) : TOOL_DURABILITY;
    }
    if (s.toolDur[a] === 0) return v;
    if (this.sim.agents.activity[a] === Activity.Working && --s.toolDur[a] === 0)
      this.sim.say(`A ${nameOf(this.sim, a)} se le rompió la herramienta de piedra.`);
    return Math.round((v * (100 + TOOL_SPEED_PCT)) / 100);
  }

  eat(): boolean {
    const s = this.s;
    if (s.cooked <= 0) return false;
    s.cooked--;
    if (s.cooked > this.sim.stock.food) s.cooked = Math.max(0, this.sim.stock.food);
    return true;
  }

  dug(tile: number, mat: number): void {
    if (tile === Tile.Soil || tile === Tile.Fungus) this.s.fuel += FUEL_PER_DIG;
    // Fase 4: árboles, matorral, turba y hulla dan más fuego. Solo si la casilla era de tierra o mena: un hongo que
    // brotó sobre un material de árbol (partidas v3, AUD4-04) da lo de cualquier hongo.
    if (tile === Tile.Soil || tile === Tile.Ore) this.s.fuel += MATERIAL_DEFS[mat]?.fuel ?? 0;
  }

  // ---------------------------------------------------------------- órdenes

  buildHearth(x: number, y: number, z: number, remove: boolean): void {
    const sim = this.sim;
    const m = sim.map;
    const s = this.s;
    if (![x, y, z].every(Number.isInteger) || !m.inBounds(x, y, z)) return;
    const i = m.idx(x, y, z);
    if (remove) {
      if (m.tiles[i] !== Tile.Hearth) return;
      m.setTile(i, Tile.Open);
      const h = s.hearthPos.indexOf(i);
      if (h >= 0) {
        s.hearthPos.splice(h, 1);
        s.hearthFuel.splice(h, 1);
      }
      sim.say("Se desarmó una hoguera.");
      return;
    }
    if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None || this.st.jobs.jobAt[i] >= 0) {
      sim.say("La hoguera va sobre suelo libre, sin marcas ni trabajos.");
      return;
    }
    if (!can(sim, "hogueras")) {
      sim.say("Nadie en el clan sabe encender fuego: no se puede armar una hoguera nueva.");
      return;
    }
    if (s.hearthPos.length >= MAX_HEARTHS) {
      sim.say(`Ya hay ${MAX_HEARTHS} hogueras.`);
      return;
    }
    if (sim.stock.stone < HEARTH_COST) {
      sim.say(`Una hoguera necesita ${HEARTH_COST} de piedra.`);
      return;
    }
    // Un animal parado ahí se aparta (lo quita moveFauna si no puede): la hoguera es pisable pero no la pisan.
    sim.stock.stone -= HEARTH_COST;
    m.setTile(i, Tile.Hearth);
    s.hearthPos.push(i);
    let fuel = 0;
    if (s.fuel > 0) {
      s.fuel--;
      fuel = FUEL_TICKS;
    }
    s.hearthFuel.push(fuel);
    const risk = this.flammableAround(i, false) > 0 ? " Ojo: hay hongos o un huerto pegados, y las chispas pueden prenderlos." : "";
    sim.say(fuel > 0 ? `Se encendió una hoguera.${risk}` : `Se armó una hoguera, pero falta combustible: los huertos 🌱 dan tallos secos, y excavar tierra u hongos, raíces y tallos.${risk}`);
  }

  /**
   * El sitio ideal (sitio.ts, carta "La hoguera quedó en mal sitio", aceptada): la hoguera de `from` pasa a `to` (suelo
   * libre del mismo nivel) con sus piedras y su fuego; no cuesta piedra ni combustible. ¿Se movió?
   */
  moverHoguera(from: number, to: number): boolean {
    const m = this.sim.map;
    const s = this.s;
    const h = s.hearthPos.indexOf(from);
    if (h < 0 || m.tiles[from] !== Tile.Hearth || to < 0 || to >= m.size || m.tiles[to] !== Tile.Open || m.marks[to] !== Mark.None || this.st.jobs.jobAt[to] >= 0) return false;
    if (m.zOf(from) !== m.zOf(to)) return false;
    m.setTile(from, Tile.Open);
    m.setTile(to, Tile.Hearth);
    s.hearthPos[h] = to;
    return true;
  }

  setHunt(k: number, on: boolean): void {
    const f = this.s.fauna;
    if (!Number.isInteger(k) || !f.alive(k)) return;
    f.mark[k] = on ? 1 : 0;
    if (!on) {
      const id = f.job[k];
      const jobs = this.st.jobs;
      if (id >= 0 && jobs.target[id] >= 0 && jobs.kind[id] === JOB_HUNT && this.s.policy[f.species[k]] !== HUNT_ALWAYS) {
        cancelJob(this.sim, this.st, id);
        f.job[k] = -1;
      }
    }
  }

  setPolicy(sp: number, level: number): void {
    if (!Number.isInteger(sp) || sp < 0 || sp >= NUM_SPECIES) return;
    this.s.policy[sp] = Math.max(HUNT_NEVER, Math.min(HUNT_ALWAYS, Math.floor(level) || 0));
  }

  /** Partida nueva: una manada de corzuelos pasta lejos del campamento. */
  seed(): void {
    const sim = this.sim;
    const m = sim.map;
    const rng = this.faunaRng;
    const cx = this.W >> 1;
    const cy = this.H >> 1;
    const far = Math.min(10, Math.max(3, this.W >> 2));
    const sp = this.plan.grazer; // la presa del lugar (corzuelo en la montaña de siempre)
    for (let t = 0; t < 40; t++) {
      const x = rng.int(this.W);
      const y = rng.int(this.H);
      if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) < far) continue;
      const i = m.idx(x, y, 0);
      if (m.tiles[i] !== Tile.Open) continue;
      const n = SPECIES[sp].herd[0] + rng.int(SPECIES[sp].herd[1] - SPECIES[sp].herd[0] + 1);
      for (let c = 0; c < n; c++) {
        const p = c === 0 ? i : this.spotNear(sp, i);
        if (p >= 0) this.s.fauna.add(sp, p, -FAUNA_GROWN_TICKS);
      }
      return;
    }
  }
}

/**
 * Instala la Era de la Piedra Viva en la simulación: trabajos (cazar, cocinar, tallar), ganchos (herramientas,
 * comida cocinada, combustible al excavar), órdenes ("hunt", "hunt_species", "hearth"), sistemas y guardado.
 * Lo llama registerSystems.
 */
export function installStoneAge(sim: Sim, st: SystemsState, pf: PathFinder): StoneAge {
  const blob = sim.restoreBlobs?.[STONE_BLOB];
  const s = blob ? StoneAge.deserialize(blob, sim.map.size) : new StoneAge();
  if (blob) delete sim.restoreBlobs![STONE_BLOB];
  s.ensureAgents(sim.agents.capacity);
  states.set(sim, s);
  const sys = new StoneAgeSystem(sim, st, pf, s);
  systems.set(sim, sys);
  const jobs = st.jobs;
  jobs.custom[JOB_HUNT] = {
    ticks: HUNT_TICKS,
    complete: (id, _t, a) => sys.completeHunt(id, a),
    label: (w) => (w ? "Cazando" : "Siguiendo el rastro de una presa"),
  };
  jobs.custom[JOB_COOK] = {
    ticks: COOK_TICKS,
    complete: (_id, _t, a) => sys.completeCook(a),
    label: (w) => (w ? "Cocinando junto al fuego" : "Yendo a cocinar a la hoguera"),
  };
  jobs.custom[JOB_FUEL] = {
    ticks: STALKS_TICKS,
    complete: (_id, t, a) => sys.completeFuel(a, t),
    label: (w) => (w ? "Juntando tallos secos para el fuego" : "Yendo a juntar tallos al huerto"),
  };
  jobs.custom[JOB_CARVE] = {
    ticks: CARVE_TICKS,
    complete: (_id, t, a) => sys.completeCarve(a, t),
    label: (w) => (w ? "Tallando o atando una herramienta" : "Yendo a tallar junto al fuego"),
  };
  st.speedHook = (a, skill, v) => sys.speed(a, skill, v);
  st.eatHook = () => sys.eat();
  st.digHook = (t, a, i, mat) => {
    sys.dug(t, mat);
    // Fase 6e: el primer pico de piedra pulida (quien lo sabe y cava con herramienta).
    // Fase 6g: el pico pulido es una pieza de piedra pulida (G12), no el saber de quien cava.
    if (sys.usoHook && a >= 0 && (sys.herr ? sys.herr.pulida(a) : a < s.toolDur.length && s.toolDur[a] > 0 && better(sim, "herramienta_dura"))) sys.usoHook("piedra_pulida", a, i);
  };

  sim.onCommand("hunt", (_s, c: Command) => {
    if (c.type === "hunt") sys.setHunt(c.animal, !!c.on);
  });
  sim.onCommand("hunt_species", (_s, c: Command) => {
    if (c.type === "hunt_species") sys.setPolicy(c.species, c.level);
  });
  sim.onCommand("hearth", (_s, c: Command) => {
    if (c.type === "hearth") sys.buildHearth(c.x, c.y, c.z, !!c.remove);
  });

  // Escalonados: el movimiento cae en ticks impares de 5; la caza y el fuego, en desfases libres.
  sim.addSystem({ name: "fauna", period: FAUNA_MOVE_PERIOD, offset: 3, run: () => sys.moveFauna() });
  sim.addSystem({ name: "caza", period: HUNT_PERIOD, offset: 7, run: () => sys.runHunts() });
  sim.addSystem({ name: "fauna-vida", period: FAUNA_LIFE_PERIOD, offset: 41, run: () => sys.lifeFauna() });
  sim.addSystem({ name: "fuego", period: FIRE_PERIOD, offset: 23, run: () => sys.runFire() });
  sim.saveHooks.set(STONE_BLOB, () => s.serialize(sim.agents.count));
  if (!blob && sim.tick === 0) sys.seed();
  return s;
}
