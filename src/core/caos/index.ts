/**
 * Las cadenas entre sistemas (apartado D de la propuesta "Un juego desquiciado", aprobada por David el 2026-12-24;
 * docs/diseno.md, "Las cadenas entre sistemas" y su Ficha 19; decisión "2026-12-24 · Cadenas entre sistemas" en
 * docs/decisiones.md). Números por dificultad en src/content/caos.ts (`CAOS[DificultadId]`): calmo nada, clásico todo
 * sin muertes en el acto, desquiciado (id "caotico") sin frenos.
 *
 *  - D1 FUEGO (`fuego()`, cada hora): lista de casillas encendidas (tope FUEGO_MAX). Cada casilla prende como mucho una
 *    vecina que arde por pasada (huerto, hongos, el montón de leña, jergones, muebles, la repisa, la despensa), dos
 *    casillas a favor del viento de aire.ts y aparte la de arriba. La chispa de una hoguera encendida pegada a algo que
 *    arde lo prende; la de siempre (hoguera pegada a hongos o huerto, stoneage.ts) entra por `incendioHook`. Se apaga
 *    sin nada que arder o con alguien despierto a APAGA_R con agua (charca a AGUA_R o su odre lleno). Bajo tierra suma
 *    humo a su cuarto (envuelve `Aire.fuentes`); el humo cargado hiere (dormido, grave: la fiebre es su aviso) y en el
 *    desquiciado ahoga a quien duerme. Lo quemado deja ceniza (a la cama de los bancales: `huertos.materia`).
 *  - D2 CRISIS (`crisis()`, cada 50 ticks): la rabieta hace una cosa (romper la mejor pieza a mano, pegar, pisotear un
 *    bancal, abrir el corral); la furia (rabieta de un colérico al borde que odia a alguien) va a buscarlo y le pega.
 *  - D3 COMIDA PODRIDA, D5 ROBO y D8 SUELTOS (`dia()`, una vez por día).
 *
 * Estado perezoso: nada se guarda ni se pide azar hasta la primera cadena (su causa a la vista). Sin causas, el bloque
 * "caos" y los flujos "caos-fuego", "caos-crisis" y "caos-comida" no existen: la huella es la de antes. Bloque JSON,
 * FORMAT 1. Costo: listas acotadas y pasadas lentas; nada por casilla en todo el mapa (cimiento 7).
 */
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { Tile } from "../map";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { People } from "../people";
import { Break, F, NUM_FACETS } from "../people/data";
import type { Rng } from "../rng";
import type { SystemsState } from "../systems/state";
import type { PathFinder } from "../path";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import { vistaOf, OBJ_LENA, OBJ_MUEBLE, OBJ_REPISA, OBJ_ESTANTES, OBJ_VASIJAS, OBJ_SALA } from "../systems/vista";
import { salasOf } from "../systems/salas";
import { DANOS_SALAS, PERDER } from "../../content/salas";
import { obrasOf } from "../systems/obras";
import { aireOf, HUMO_TOS } from "../systems/aire";
import { huertosOf, Etapa } from "../systems/huertos";
import { elaboracionOf, MUEBLE } from "../elaboracion";
import { crianzaOf, CRIADOS_MAX } from "../criaturas/crianza";
import { faunaFantasticaOf, RANURAS_MAX } from "../criaturas/fauna";
import { SPECIES, SP_HOZADOR, SP_GARRON, SP_RISCON, SP_BRAMADOR, NUM_SPECIES_BASE, Beast } from "../systems/fauna";
import { FAUNA_GROWN_TICKS } from "../systems/tuning";
import { dificultadDeSim } from "../enfermeria/muerte";
import { FORMAS } from "../../content/formas";
import type { DificultadId } from "../../content/dificultad";
import { CAOS, CAOS_TEXTO as T, FURIA, RABIETA_R, ROBO, type CaosDif } from "../../content/caos";
import { Esquivar } from "./esquivar";
import { conCita } from "../people/citas";
import { JOB_APAGAR } from "../systems/worktypes";

export const CAOS_BLOB = "caos";
/** 1 (Ficha 19b agrega al incendio campos opcionales `es`, `dj`, `qa`, `qc`, `hq`: sin incendio, el bloque es el de antes). */
const FORMAT = 1;
/** Casillas encendidas a la vez como mucho. */
export const FUEGO_MAX = 256;
/** Manchas de ceniza a la vez y cuánto duran. */
const CENIZA_MAX = 64;
const CENIZA_DIAS = 3;
const HORA = TICKS_PER_DAY / 24;
const FUEGO_OFFSET = 37;
const CRISIS_PERIOD = 50;
const CRISIS_OFFSET = 13;
const DIA_OFFSET = 611;
/** Despensa húmeda: agua a esta distancia (la de sitio.ts). Días entre dos podridas. Bichos del olor a la vez. */
const DESPENSA_R = 2;
const PODRIDA_CADA = 10;
const BESTIAS_MAX = 4;
/** Ocho vecinas del plano. */
const D8: readonly (readonly [number, number])[] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

/** Lo que arde (las claves de `CAOS_TEXTO.fuego.que`). */
type Arde = "huerto" | "hongos" | "lena" | "cama" | "mueble" | "repisa" | "despensa" | "sala";

export interface Incendio {
  /** Tick en que empezó, qué prendió primero y dónde. */
  t: number;
  q: string;
  pos: number;
  /** El "¿Por qué?" en líneas (crece con lo que pasa). */
  por: string[];
  /** Lo quemado: clave → cuánto. */
  qm: Record<string, number>;
  /** Heridos y muertos (personas) y quién lo apagó (texto). */
  h: number[];
  mu: number[];
  ap: string;
  /** Dueños de las camas quemadas. */
  cd: number[];
  /** Ficha 19b (opcionales, sin cambiar el FORMAT): quien salía de junto a la llama, de a dos [persona, desde dónde]; quienes dejaron su
   *  trabajo; quienes apagaron y con qué el primero; quienes se quemaron apagando. */
  es?: number[];
  dj?: number[];
  qa?: number[];
  qc?: string;
  hq?: number[];
}

interface CaosBlob {
  f: number;
  ar: number[];
  ce: number[];
  inc: Incendio | null;
  vi: number[];
  fu: number[];
  ro: number[];
  rn: number;
  hd: number;
  ol: number[];
  ul: number;
  be: number[];
  rc: number[];
  ru: number;
  su: number[];
  sc: number;
  se: number;
  sd: number;
}

export function parseCaosBlob(buf: ArrayBuffer): CaosBlob | null {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as CaosBlob;
  if (d.f !== FORMAT) return null;
  const ints = (v: unknown) => Array.isArray(v) && v.every((x) => Number.isInteger(x));
  if (![d.ar, d.ce, d.vi, d.fu, d.ro, d.ol, d.be, d.rc, d.su].every(ints) || d.ar.length % 2 || d.ce.length % 2 || d.vi.length % 2 || d.fu.length % 3 || d.su.length % 2 || d.be.length % 2)
    throw new Error("caos: bloque dañado");
  if (![d.rn, d.hd, d.ul, d.ru, d.sc, d.se, d.sd].every((x) => Number.isInteger(x))) throw new Error("caos: bloque dañado");
  return d;
}

const modules = new WeakMap<Sim, Caos>();
/** Las cadenas de una Sim (undefined sin registerSystems o con `{ caos: false }`). */
export function caosOf(sim: Sim): Caos | undefined {
  return modules.get(sim);
}

export const primer = (sim: Sim, p: number) => (p >= 0 ? (sim.names[p] ?? "Alguien") : "Alguien").split(" ")[0];

export class Caos {
  readonly W: number;
  readonly plane: number;
  /** Casillas encendidas: de a dos [casilla, horas que le quedan]. */
  ar: number[] = [];
  /** Ceniza: de a dos [casilla, hasta el tick]. */
  ce: number[] = [];
  inc: Incendio | null = null;
  /** Rabietas ya miradas: de a dos [persona, su `brkUntil`]. */
  vi: number[] = [];
  /** Furias: de a tres [persona, a quién busca, hasta]. */
  fu: number[] = [];
  /** Piezas rotas por rabietas: de a dos [tick, forma]; `rn`: día de la última "noche de las … rotas". */
  ro: number[] = [];
  rn = -1;
  /** Despensa: días húmeda seguidos, el olor [casilla, hasta] y el tick de la última podrida. Bichos [ranura, born]. */
  hd = 0;
  ol: number[] = [];
  ul = -1_000_000;
  be: number[] = [];
  /** Carta del robo [carta, ladrón] y el día del último robo. */
  rc: number[] = [];
  ru = -1;
  /** Sueltos [ranura, born], si ya salió su carta, la última estación mirada (año × 4 + estación) y el último día que comieron. */
  su: number[] = [];
  sc = 0;
  se = -1;
  sd = -1;
  activa = false;
  /** La dificultad (se cambia en las pruebas). */
  difId: () => DificultadId;
  /** Para las pruebas: cambia los números de la dificultad. */
  difHook: ((d: CaosDif) => CaosDif) | null = null;
  /** Sube cuando cambia lo que se ve (fuego, ceniza). */
  version = 0;
  /** Esquivar el fuego y salir a apagarlo (esquivar.ts, Ficha 19b). */
  readonly esq: Esquivar;
  /** En la pasada del fuego (la capa se rehace al final, no en cada casilla que prende). */
  private enPasada = false;
  private rngs = new Map<string, Rng>();

  constructor(
    readonly sim: Sim,
    readonly st: SystemsState,
    readonly pf: PathFinder,
  ) {
    this.W = sim.map.w;
    this.plane = sim.map.w * sim.map.h;
    this.difId = () => dificultadDeSim(sim).id;
    this.esq = new Esquivar(this);
  }

  /** El nombre corto de la persona. */
  primer(p: number): string {
    return primer(this.sim, p);
  }

  /** El flujo del fuego (para esquivar.ts). */
  rngFuego(): Rng {
    return this.rng("caos-fuego");
  }

  dif(): CaosDif {
    const d = CAOS[this.difId()] ?? CAOS.clasico;
    return this.difHook ? this.difHook(d) : d;
  }

  /** El flujo de azar de una cadena: se pide solo al usarse (antes no existe y no mueve la huella). */
  private rng(name: "caos-fuego" | "caos-crisis" | "caos-comida"): Rng {
    let r = this.rngs.get(name);
    if (!r) {
      r = this.sim.stream(name);
      this.rngs.set(name, r);
    }
    return r;
  }

  /** Desde aquí hay bloque (antes de cambiar nada que se guarde). */
  activar(): void {
    if (this.activa) return;
    this.activa = true;
    this.sim.saveHooks.set(CAOS_BLOB, () => this.serialize());
  }

  private get people(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }

  // ---------------------------------------------------------------- geometría

  private x(i: number): number {
    return (i % this.plane) % this.W;
  }
  private y(i: number): number {
    return Math.floor((i % this.plane) / this.W);
  }
  private z(i: number): number {
    return Math.floor(i / this.plane);
  }
  private dist(i: number, j: number): number {
    if (this.z(i) !== this.z(j)) return 1e9;
    return Math.max(Math.abs(this.x(i) - this.x(j)), Math.abs(this.y(i) - this.y(j)));
  }
  private en(x: number, y: number, z: number): number {
    const m = this.sim.map;
    return m.inBounds(x, y, z) ? m.idx(x, y, z) : -1;
  }
  /** ¿Hay agua a `r` casillas o menos de `i` (mismo nivel)? */
  private aguaA(i: number, r: number): boolean {
    const m = this.sim.map;
    const x = this.x(i), y = this.y(i), z = this.z(i);
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const j = this.en(x + dx, y + dy, z);
        if (j >= 0 && m.tiles[j] === Tile.Water) return true;
      }
    return false;
  }
  private donde(i: number): string {
    const z = this.z(i);
    return z === 0 ? "en la superficie" : `en el nivel ${z}`;
  }

  /** Colonos N0 vivos (índices de agente), en orden. */
  private vivos(): number[] {
    const ag = this.sim.agents;
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) out.push(a);
    return out;
  }
  private agenteDe(p: number): number {
    const pp = this.people;
    if (!pp || p < 0 || p >= pp.agentOf.length) return -1;
    const ag = this.sim.agents;
    let a = pp.agentOf[p];
    if (a < 0 || a >= ag.count || ag.nameId[a] !== p) {
      a = -1;
      for (let b = 0; b < ag.count; b++) if (ag.tier[b] !== Tier.Free && ag.nameId[b] === p) a = b;
    }
    return a >= 0 && ag.activity[a] !== Activity.Dead ? a : -1;
  }
  private ctx() {
    return eventsOf(this.sim)?.ctx;
  }
  private testigos(pos: number, r: number, thought: string, menos: number[]): void {
    const ag = this.sim.agents;
    for (const a of this.vivos()) {
      const p = ag.nameId[a];
      if (menos.includes(p) || ag.activity[a] === Activity.Sleeping || this.dist(ag.pos[a], pos) > r) continue;
      this.sim.people?.addThought(p, thought);
    }
  }

  // ================================================================ D1: el fuego

  /** ¿Qué arde en la casilla? (tiles y lo que hay encima). `extra`: camas y objetos de la pasada. */
  private arde(j: number, extra: Map<number, Arde>): Arde | null {
    if (this.esCeniza(j)) return null;
    const t = this.sim.map.tiles[j];
    if (t === Tile.Farm) return "huerto";
    if (t === Tile.Fungus) return "hongos";
    return extra.get(j) ?? null;
  }

  /** Camas, leña, muebles, repisa y despensa por casilla (pocas; se arma por pasada). */
  private lasCosas(): Map<number, Arde> {
    const out = new Map<number, Arde>();
    const vi = vistaOf(this.sim);
    const sa = stoneAgeOf(this.sim);
    // Salas equipadas, parte 4: las piezas de madera de las salas arden (la piedra y el barro cocido, no).
    const salas = salasOf(this.sim);
    if (vi)
      for (const o of vi.objs) {
        if (o.t === OBJ_SALA) {
          if (salas?.ardeEn(o.pos)) out.set(o.pos, "sala");
        } else if (o.t === OBJ_LENA && (sa?.fuel ?? 0) > 0) out.set(o.pos, "lena");
        else if (o.t === OBJ_MUEBLE) out.set(o.pos, "mueble");
        else if (o.t === OBJ_REPISA) out.set(o.pos, "repisa");
        else if (o.t === OBJ_ESTANTES || o.t === OBJ_VASIJAS) out.set(o.pos, "despensa");
      }
    const ob = obrasOf(this.sim);
    if (ob) for (const c of ob.camasHechas()) if (!out.has(c)) out.set(c, "cama");
    return out;
  }

  ardiendo(j: number): boolean {
    for (let k = 0; k < this.ar.length; k += 2) if (this.ar[k] === j) return true;
    return false;
  }

  /** ¿Es ceniza todavía? Lo que ya ardió no vuelve a prender hasta que la ceniza se va (antes la despensa y la repisa
   * pegadas se prendían una a la otra durante horas, y cada vez se quemaba otra parte de lo crudo). */
  private esCeniza(j: number): boolean {
    for (let k = 0; k < this.ce.length; k += 2) if (this.ce[k] === j && this.ce[k + 1] > this.sim.tick) return true;
    return false;
  }

  /** Lo que el fuego le hace a lo que prende (una vez, al prender). */
  private quemar(j: number, que: Arde, inc: Incendio): void {
    const sim = this.sim;
    const m = sim.map;
    const add = (k: string, n: number) => {
      if (n > 0) inc.qm[k] = (inc.qm[k] ?? 0) + n;
    };
    switch (que) {
      case "huerto":
      case "hongos":
        m.setTile(j, Tile.Open);
        m.clearMark(j);
        add(que, 1);
        break;
      case "lena": {
        const sa = stoneAgeOf(sim);
        if (sa) {
          add("lena", sa.fuel);
          sa.fuel = 0;
        }
        break;
      }
      case "cama": {
        const d = obrasOf(sim)?.quemar(j);
        if (d !== null && d !== undefined) {
          add("cama", 1);
          if (d >= 0) {
            inc.cd.push(d);
            sim.people?.addThought(d, "fuego_su_cama");
          }
        }
        // Salas equipadas, parte 4: la cama de madera debajo del jergón arde con él.
        add("sala", salasOf(sim)?.quemar(j) ?? 0);
        break;
      }
      case "sala":
        add("sala", salasOf(sim)?.quemar(j) ?? 0);
        break;
      case "mueble": {
        const el = elaboracionOf(sim);
        if (el)
          for (let k = 0; k < el.n; k++)
            if (el.viva(k) && el.holder[k] === MUEBLE && el.sitio[k] === j) {
              el.romperPor(k, -1);
              add("mueble", 1);
            }
        break;
      }
      case "repisa": {
        const el = elaboracionOf(sim);
        let n = 0;
        if (el)
          for (let k = 0; k < el.n && n < 6; k++) {
            const c = FORMAS[el.forma[k]]?.clase;
            if (!el.viva(k) || el.holder[k] !== -1 || (c !== "madera" && c !== "fibra" && c !== "cuero")) continue;
            el.romperPor(k, -1);
            n++;
          }
        add("repisa", n);
        break;
      }
      case "despensa": {
        const raw = Math.max(0, Math.floor(sim.stock.food - (stoneAgeOf(sim)?.cooked ?? 0)));
        const n = Math.floor((raw * this.dif().despensaQuemaPct) / 100);
        sim.stock.food = Math.max(0, sim.stock.food - n);
        add("comida", n);
        break;
      }
    }
  }

  /** Prende la casilla `j` (lo que hay en ella ya arde). `causa`: la primera línea del "¿Por qué?" si es el comienzo. */
  encender(j: number, que: Arde, causa: string): boolean {
    if (!this.dif().fuego || this.ar.length / 2 >= FUEGO_MAX || this.ardiendo(j)) return false;
    this.activar();
    const sim = this.sim;
    let inc = this.inc;
    const nuevo = !inc;
    if (!inc) {
      inc = this.inc = { t: sim.tick, q: que, pos: j, por: [causa], qm: {}, h: [], mu: [], ap: "", cd: [] };
      const aire = aireOf(sim);
      const v = aire?.vientoHoy() ?? 0;
      if (v >= this.dif().vientoSalta) inc.por.push(T.fuego.vientoCausa(T.viento[v], T.rumbo[aire?.rumboHoy() ?? 0]));
    } else if (que !== inc.q && !inc.por.includes(T.fuego.llegoA(T.fuego.que[que]))) inc.por.push(T.fuego.llegoA(T.fuego.que[que]));
    this.quemar(j, que, inc);
    this.ar.push(j, this.dif().ardeHoras);
    this.version++;
    if (!this.enPasada) this.esq.zona();
    if (nuevo) {
      const v = aireOf(sim)?.vientoHoy() ?? 0;
      sim.addCard({
        title: T.fuego.empieza(T.fuego.que[que]),
        text: T.fuego.empiezaTexto(T.fuego.que[que], this.donde(j), T.viento[v][0].toUpperCase() + T.viento[v].slice(1)),
        options: [],
        gravity: "mala",
        cause: inc.por.join(" "),
        porque: inc.por.slice(),
        lugar: j,
        source: "caos:fuego",
      });
      this.testigos(j, 8, "vio_incendio", []);
    }
    return true;
  }

  /** La hoguera de siempre soltó chispas a hongos o a un huerto (stoneage.ts): el fuego entra a la lista. */
  chispaDeHoguera(i: number): boolean {
    if (!this.dif().fuego) return false;
    const x = this.x(i), y = this.y(i), z = this.z(i);
    let n = 0;
    const vacio = new Map<number, Arde>();
    for (const [dx, dy] of D8) {
      const j = this.en(x + dx, y + dy, z);
      if (j < 0) continue;
      const que = this.arde(j, vacio);
      if ((que === "huerto" || que === "hongos") && this.encender(j, que, T.fuego.hogueraCausa)) n++;
    }
    return n > 0;
  }

  /** Cada hora: las chispas de las hogueras y el fuego que avanza, se apaga, humea y hiere. */
  fuego(): void {
    const d = this.dif();
    if (!d.fuego) return;
    const sim = this.sim;
    const sa = stoneAgeOf(sim);
    const sys = stoneAgeSystemOf(sim);
    const cosas = sa && (sa.hearthPos.length || this.ar.length) ? this.lasCosas() : null;
    // Las chispas: una hoguera encendida (no la brasa tapada) pegada a algo que arde.
    if (sa && cosas && cosas.size)
      for (let h = 0; h < sa.hearthPos.length; h++) {
        if (sa.hearthFuel[h] <= 0 || sys?.dozing(h)) continue;
        const i = sa.hearthPos[h];
        const x = this.x(i), y = this.y(i), z = this.z(i);
        for (const [dx, dy] of D8) {
          const j = this.en(x + dx, y + dy, z);
          const que = j >= 0 ? cosas.get(j) : undefined;
          if (!que || this.ardiendo(j) || this.esCeniza(j)) continue;
          if (this.rng("caos-fuego").int(1000) < d.chispaPermille) this.encender(j, que, T.fuego.chispaCausa(T.fuego.que[que]));
          break; // una tirada por hoguera y hora
        }
      }
    this.lamparas();
    if (this.ar.length === 0 || !cosas) return;
    this.avanzar(d, cosas);
  }

  /**
   * Salas equipadas, parte 4 (solo Desquiciado, `DANOS_SALAS`): una lámpara de sala pegada a algo que arde puede volcar
   * su sebo encendido. Una tirada por lámpara y hora; sin lámparas junto a nada que arda, no se tira (ni se pide el flujo).
   */
  private lamparas(): void {
    const pdm = DANOS_SALAS[this.difId()]?.lamparaPorDiezMil ?? 0;
    const sa = pdm > 0 ? salasOf(this.sim) : undefined;
    if (!sa) return;
    const ls = sa.lamparas();
    if (!ls.length) return;
    const cosas = this.lasCosas();
    for (const l of ls) {
      const x = this.x(l.pos), y = this.y(l.pos), z = this.z(l.pos);
      for (const [dx, dy] of D8) {
        const j = this.en(x + dx, y + dy, z);
        const que = j >= 0 ? cosas.get(j) : undefined;
        if (!que || this.ardiendo(j) || this.esCeniza(j)) continue;
        if (this.rng("caos-fuego").int(10000) < pdm) this.encender(j, que, PERDER.lamparaCausa(l.sala));
        break; // una tirada por lámpara y hora
      }
    }
  }

  private avanzar(d: CaosDif, cosas: Map<number, Arde>): void {
    const sim = this.sim;
    const inc = this.inc!;
    const r = this.rng("caos-fuego");
    const aire = aireOf(sim);
    const viento = aire?.vientoHoy() ?? 0;
    const [wx, wy] = D8[aire?.rumboHoy() ?? 0];
    const vivos = this.vivos();
    const antes = this.ar.slice();
    this.enPasada = true;
    const siguen: number[] = [];
    for (let k = 0; k < antes.length; k += 2) {
      const i = antes[k];
      let horas = antes[k + 1];
      const x = this.x(i), y = this.y(i), z = this.z(i);
      // Apagar sola: el agua al lado (quien apaga con odre, cántaro o charca va con su trabajo: esquivar.ts).
      const apaga = this.aguaA(i, 1);
      if (apaga) {
        this.ceniza(i);
        continue;
      }
      // Avanza: una vecina que arde (o dos casillas a favor del viento), y aparte la de arriba.
      if (r.int(100) < d.propagaPct) {
        const cand: number[] = [];
        for (const [dx, dy] of D8) {
          const j = this.en(x + dx, y + dy, z);
          if (j >= 0 && !this.ardiendo(j) && this.arde(j, cosas)) cand.push(j);
        }
        if (viento >= d.vientoSalta) {
          const j = this.en(x + 2 * wx, y + 2 * wy, z);
          if (j >= 0 && !this.ardiendo(j) && this.arde(j, cosas)) cand.push(j, j); // a favor del viento pesa doble
        }
        if (cand.length) {
          const j = cand[r.int(cand.length)];
          this.encender(j, this.arde(j, cosas)!, "");
        }
      }
      if (z > 0 && d.arribaPct > 0) {
        const j = this.en(x, y, z - 1);
        if (j >= 0 && !this.ardiendo(j) && this.arde(j, cosas) && r.int(100) < d.arribaPct) {
          if (!inc.por.includes(T.fuego.subio)) inc.por.push(T.fuego.subio);
          this.encender(j, this.arde(j, cosas)!, "");
        }
      }
      if (--horas <= 0) this.ceniza(i);
      else siguen.push(i, horas);
    }
    // Lo encendido en esta pasada (al final de `ar`) sigue con sus horas.
    for (let k = antes.length; k < this.ar.length; k += 2) siguen.push(this.ar[k], this.ar[k + 1]);
    this.ar = siguen;
    this.enPasada = false;
    this.version++;
    this.esq.zona();
    this.heridas(d, vivos);
    if (this.ar.length === 0) {
      this.terminar();
      return;
    }
    this.esq.despejar(inc);
    this.esq.mandar(d);
  }

  /** Quien apaga apagó la casilla `i` (esquivar.ts): sale de la lista y queda ceniza. */
  apagar(i: number): void {
    for (let k = 0; k < this.ar.length; k += 2)
      if (this.ar[k] === i) {
        this.ar.splice(k, 2);
        break;
      }
    this.ceniza(i);
    this.version++;
    this.esq.zona();
    if (this.ar.length === 0) this.terminar();
  }

  private ceniza(i: number): void {
    this.ce.push(i, this.sim.tick + CENIZA_DIAS * TICKS_PER_DAY);
    while (this.ce.length / 2 > CENIZA_MAX) this.ce.splice(0, 2);
    const h = huertosOf(this.sim);
    if (h) h.materia += 1; // la ceniza va a la cama de los bancales
  }

  /** La llama quema a quien está encima o al lado; el humo del cuarto ahoga. */
  private heridas(d: CaosDif, vivos: number[]): void {
    const sim = this.sim;
    const ag = sim.agents;
    const inc = this.inc!;
    const ctx = this.ctx();
    const aire = aireOf(sim);
    // Los cuartos con fuego (bajo tierra).
    const cuartos = new Map<number, string>();
    if (aire)
      for (let k = 0; k < this.ar.length; k += 2) {
        if (this.ar[k] < this.plane) continue;
        const b = aire.bolsaDe(this.ar[k]);
        if (b && !cuartos.has(b.key)) cuartos.set(b.key, aire.nombreCuarto(b));
      }
    for (const a of vivos) {
      const p = ag.nameId[a];
      if (inc.h.includes(p) || inc.mu.includes(p)) continue;
      const pos = ag.pos[a];
      let cerca = false;
      for (let k = 0; k < this.ar.length && !cerca; k += 2) if (this.dist(pos, this.ar[k]) <= 1) cerca = true;
      if (cerca) {
        // Sale caminando; se quema solo si queda atrapado (quien va a apagar se arriesga en su tanda).
        this.esq.junto(a, p, inc);
        continue;
      }
      this.esq.lejos(p, inc);
      if (!aire || !cuartos.size || pos < this.plane) continue;
      const b = aire.bolsaDe(pos);
      if (!b || !cuartos.has(b.key)) continue;
      const humo = aire.humo.get(b.key) ?? 0;
      if (humo < HUMO_TOS) continue;
      const duerme = ag.activity[a] === Activity.Sleeping;
      const cuarto = cuartos.get(b.key)!;
      if (!inc.por.includes(T.fuego.humo(cuarto))) inc.por.push(T.fuego.humo(cuarto));
      if (duerme && d.humoMata > 0 && humo >= d.humoMata && ctx?.hooks.kill) {
        inc.mu.push(p);
        ctx.hooks.kill(a, "un accidente", T.fuego.ahogadoPorque(cuarto, inc.por[0]));
        continue;
      }
      if (ctx) injure(ctx, p, duerme, T.fuego.heridoOrigen(duerme), "quemadura");
      inc.h.push(p);
      inc.por.push(T.fuego.herido(primer(sim, p), duerme));
    }
  }

  private terminar(): void {
    const sim = this.sim;
    const inc = this.inc;
    if (!inc) return;
    this.inc = null;
    this.esq.limpiar();
    const q = inc.qm;
    const partes: string[] = [];
    if (q.lena) partes.push(T.fuego.leña(q.lena));
    if (q.cama) partes.push(T.fuego.camas(q.cama) + (inc.cd.length ? ` (de ${T.lista(inc.cd.map((p) => primer(sim, p)))})` : ""));
    if (q.mueble) partes.push(T.fuego.muebles(q.mueble));
    if (q.repisa) partes.push(T.fuego.piezas(q.repisa));
    if (q.sala) partes.push(PERDER.quemadas(q.sala));
    if (q.comida) partes.push(T.fuego.comida(q.comida));
    if (q.huerto) partes.push(T.fuego.huerto(q.huerto));
    if (q.hongos) partes.push(T.fuego.hongos(q.hongos));
    const quemado = T.lista(partes);
    const hq = inc.hq ?? [];
    const lineas = [
      ...inc.h.map((p) => (hq.includes(p) ? T.fuego.quemoApagando(primer(sim, p)) : `${primer(sim, p)} salió herido.`)),
      ...inc.mu.map((p) => T.fuego.ahogado(primer(sim, p))),
    ];
    if (inc.dj?.length) lineas.push(T.fuego.dejaron(T.lista(inc.dj.map((p) => primer(sim, p))), inc.dj.length > 1));
    const heridos = lineas.join(" ");
    const apago = inc.qa && inc.qa.length > 1 ? T.fuego.apagaron(T.lista(inc.qa.map((p) => primer(sim, p))), inc.qc ?? T.fuego.conCharca) : inc.ap;
    sim.addCard({
      title: T.fuego.fin,
      text: T.fuego.finTexto(quemado, heridos, apago),
      options: [],
      gravity: inc.mu.length ? "mala" : "neutra",
      cause: inc.por.join(" "),
      porque: inc.por.slice(0, 8),
      lugar: inc.pos,
      source: "caos:fuego",
    });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: inc.mu.length ? 3 : 2, ...(inc.mu[0] !== undefined ? { a: inc.mu[0] } : {}), s: "caos:incendio", x: T.fuego.cronica(T.fuego.que[inc.q] ?? inc.q, quemado) });
    this.version++;
  }

  // ================================================================ D2: las crisis que hacen cosas

  crisis(): void {
    const d = this.dif();
    const pp = this.people;
    if (!pp || (d.rabietaPct <= 0 && d.furiaPct <= 0 && this.fu.length === 0)) return;
    // Las rabietas nuevas.
    for (let p = 0; p < pp.count; p++) {
      if (pp.brk[p] !== Break.Rabieta || pp.dead[p]) continue;
      const until = pp.brkUntil[p];
      let visto = false;
      for (let k = 0; k < this.vi.length; k += 2) if (this.vi[k] === p && this.vi[k + 1] === until) visto = true;
      if (visto) continue;
      const a = this.agenteDe(p);
      if (a < 0) continue;
      this.activar();
      for (let k = this.vi.length - 2; k >= 0; k -= 2) if (this.vi[k] === p) this.vi.splice(k, 2);
      this.vi.push(p, until);
      if (!this.furia(p, a, until, d)) this.rabieta(p, a, d);
    }
    // Las que terminaron se olvidan.
    for (let k = this.vi.length - 2; k >= 0; k -= 2) if (pp.brk[this.vi[k]] !== Break.Rabieta) this.vi.splice(k, 2);
    this.furias(d);
  }

  /** ¿Empieza la furia? (rabieta de un colérico al borde que odia a alguien vivo). */
  private furia(p: number, a: number, until: number, d: CaosDif): boolean {
    const pp = this.people!;
    if (d.furiaPct <= 0 || pp.facet[p * NUM_FACETS + F.colera] < FURIA.colera || pp.stressOf(p) < FURIA.estres) return false;
    let odia = -1, peor = FURIA.odio + 1;
    for (let q = 0; q < pp.count; q++) {
      if (q === p || this.agenteDe(q) < 0) continue;
      const op = pp.opinion(p, q);
      if (op < peor) {
        peor = op;
        odia = q;
      }
    }
    if (odia < 0 || this.rng("caos-crisis").int(100) >= d.furiaPct) return false;
    this.fu.push(p, odia, until);
    const sim = this.sim;
    const n = primer(sim, p), o = primer(sim, odia);
    sim.addCard({
      title: T.crisis.furiaTitulo(n),
      text: T.crisis.furiaTexto(n, o),
      options: [],
      gravity: "mala",
      cause: T.crisis.furiaCausa(n, o, peor),
      porque: [T.crisis.furiaCausa(n, o, peor)],
      ...conCita(sim, p, odia, T.crisis.furiaCausa(n, o, peor), [T.crisis.furiaCausa(n, o, peor)], false),
      personId: p,
      source: "caos:furia",
    });
    void a;
    return true;
  }

  private furias(d: CaosDif): void {
    const sim = this.sim;
    const ag = sim.agents;
    const pp = this.people!;
    for (let k = this.fu.length - 3; k >= 0; k -= 3) {
      const p = this.fu[k], q = this.fu[k + 1], hasta = this.fu[k + 2];
      const a = this.agenteDe(p), b = this.agenteDe(q);
      if (a < 0 || b < 0 || pp.brk[p] !== Break.Rabieta || sim.tick > hasta) {
        if (a >= 0 && b >= 0) sim.say(T.crisis.furiaNada(primer(sim, p), primer(sim, q)));
        this.fu.splice(k, 3);
        continue;
      }
      if (this.dist(ag.pos[a], ag.pos[b]) <= 1) {
        this.fu.splice(k, 3);
        this.golpeFuria(p, a, q, b, d);
        continue;
      }
      // Va a buscarlo.
      const ex = this.st.extra;
      if (ag.activity[a] === Activity.Sleeping) continue;
      const camino = this.pf.path(ag.pos[a], ag.pos[b], 6000);
      if (camino && camino.length > 0) {
        ex.setPath(a, camino, ag.pos[b]);
        ag.activity[a] = Activity.Walking;
      }
    }
  }

  private golpeFuria(p: number, a: number, q: number, b: number, d: CaosDif): void {
    const sim = this.sim;
    const ctx = this.ctx();
    const n = primer(sim, p), o = primer(sim, q);
    const mata = d.furiaMataPct > 0 && !!ctx?.hooks.kill && this.rng("caos-crisis").int(100) < d.furiaMataPct;
    this.testigos(sim.agents.pos[b], RABIETA_R.testigo, "vio_golpe", [p, q]);
    this.people?.adjustOpinion(q, p, -50);
    if (mata) ctx!.hooks.kill!(b, "sus heridas", T.crisis.furiaMataPorque(n));
    else if (ctx) injure(ctx, q, true, T.crisis.furiaOrigen(n), "golpe");
    // Salas equipadas, parte 4 (Desquiciado): después del golpe le rompe el arcón.
    if (!mata) salasOf(sim)?.pelea(p, q);
    if (!mata)
      sim.addCard({ title: T.crisis.graveTitulo(o), text: T.crisis.furiaGolpe(n, o), options: [], gravity: "mala", cause: T.crisis.furiaOrigen(n), porque: [T.crisis.furiaOrigen(n)], ...conCita(sim, p, q, T.crisis.furiaOrigen(n), [T.crisis.furiaOrigen(n)], false), personId: q, source: "caos:furia" });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: p, b: q, s: "caos:furia", x: T.crisis.cronicaFuria(n, o, mata) });
  }

  /** Una rabieta nueva: hace una cosa con lo que tiene cerca (o nada, con la tirada). */
  private rabieta(p: number, a: number, d: CaosDif): void {
    if (d.rabietaPct <= 0) return;
    const r = this.rng("caos-crisis");
    if (r.int(100) >= d.rabietaPct) return;
    const sim = this.sim;
    const ag = sim.agents;
    const pos = ag.pos[a];
    const pieza = this.piezaAMano(a, pos);
    let otro = -1;
    for (const b of this.vivos()) {
      if (b === a || ag.activity[b] === Activity.Sleeping || this.dist(ag.pos[b], pos) > RABIETA_R.golpe) continue;
      otro = b;
      break;
    }
    const bancal = this.bancalCerca(pos);
    const criado = this.criadoCerca(pos);
    const opciones: [string, number][] = [];
    if (pieza >= 0) opciones.push(["rompe", 40]);
    if (otro >= 0) opciones.push(["pega", 30]);
    if (bancal >= 0) opciones.push(["pisa", 20]);
    if (criado >= 0) opciones.push(["corral", 10]);
    if (!opciones.length) return;
    let x = r.int(opciones.reduce((s, o) => s + o[1], 0));
    let que = opciones[0][0];
    for (const [k, w] of opciones) {
      if ((x -= w) < 0) {
        que = k;
        break;
      }
    }
    const n = primer(sim, p);
    if (que === "rompe") this.romper(p, a, pieza);
    else if (que === "pega") {
      const q = ag.nameId[otro];
      const grave = r.int(100) < d.golpeGravePct;
      const ctx = this.ctx();
      if (ctx) injure(ctx, q, grave, T.crisis.origenGolpe(n), "golpe");
      this.people?.adjustOpinion(q, p, -20);
      sim.say(T.crisis.pega(n, primer(sim, q)));
      this.testigos(pos, RABIETA_R.testigo, "vio_golpe", [p, q]);
      if (grave)
        sim.addCard({ title: T.crisis.graveTitulo(primer(sim, q)), text: T.crisis.graveTexto(n, primer(sim, q)), options: [], gravity: "mala", cause: T.crisis.rabietaCausa(n, ""), porque: [T.crisis.rabietaCausa(n, ""), T.crisis.estaba(primer(sim, q))], ...conCita(sim, p, q, T.crisis.rabietaCausa(n, ""), [T.crisis.rabietaCausa(n, ""), T.crisis.estaba(primer(sim, q))], false), personId: q, source: "caos:rabieta" });
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: grave ? 2 : 1, a: p, b: q, s: "caos:rabieta", x: T.crisis.pega(n, primer(sim, q)) });
      salasOf(sim)?.pelea(p, q);
    } else if (que === "pisa") {
      const h = huertosOf(sim)!;
      const b = h.bancales[bancal];
      b.growth = b.growth >> 1;
      sim.say(T.crisis.pisa(n));
      this.testigos(pos, RABIETA_R.testigo, "vio_rabieta", [p]);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: p, s: "caos:rabieta", x: T.crisis.pisa(n) });
    } else {
      const cr = crianzaOf(sim)!;
      const c = cr.de(criado);
      const nombre = c?.nombre || SPECIES[stoneAgeOf(sim)?.fauna.species[criado] ?? 0]?.name || "un criado";
      cr.orden({ act: "soltar", id: criado });
      sim.say(T.crisis.corral(n, nombre));
      this.testigos(pos, RABIETA_R.testigo, "vio_rabieta", [p]);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: p, s: "caos:rabieta", x: T.crisis.corral(n, nombre) });
    }
  }

  /** La mejor pieza a mano: la que lleva, o la de la repisa si está a RABIETA_R.pieza. */
  private piezaAMano(a: number, pos: number): number {
    const el = elaboracionOf(this.sim);
    if (!el) return -1;
    const cand: number[] = [];
    for (const arr of [el.mano, el.cinto, el.ropa]) if (a < arr.length && arr[a] >= 0) cand.push(arr[a]);
    const rep = vistaOf(this.sim)?.objeto(OBJ_REPISA);
    if (rep && this.dist(rep.pos, pos) <= RABIETA_R.pieza) for (let k = 0; k < el.n; k++) if (el.viva(k) && el.holder[k] === -1) cand.push(k);
    let best = -1;
    for (const k of cand) if (el.viva(k) && (best < 0 || el.grado[k] > el.grado[best])) best = k;
    return best;
  }

  private romper(p: number, a: number, k: number): void {
    const sim = this.sim;
    const el = elaboracionOf(sim)!;
    const f = FORMAS[el.forma[k]];
    const nid = el.nid[k];
    const nm = nid ? el.nombres.get(nid) : undefined;
    const autor = el.autor[k];
    const pieza = nm ? `${f.art} ${f.nombre} «${nm.w}»` : `${f.art} ${f.nombre}`;
    const n = primer(sim, p);
    el.romperPor(k, a);
    sim.say(T.crisis.rompe(n, pieza));
    this.testigos(sim.agents.pos[a], RABIETA_R.testigo, "vio_rabieta", [p]);
    if (autor >= 0 && autor !== p) {
      sim.people?.addThought(autor, "rompieron_su_obra");
      // Desquiciado: la espiral de DF sin freno (el autor queda al borde).
      const pp = this.people;
      if (pp && this.difId() === "caotico" && autor < pp.count) pp.stress[autor] = Math.min(10000, pp.stress[autor] + 1500);
    }
    if (nm || el.grado[k] >= 4)
      sim.addCard({
        title: T.crisis.rotaTitulo(pieza),
        text: T.crisis.rotaTexto(n, pieza, autor >= 0 && autor !== p ? primer(sim, autor) : ""),
        options: [],
        gravity: "mala",
        cause: T.crisis.rabietaCausa(n, ""),
        porque: [T.crisis.rabietaCausa(n, "")],
        ...(autor >= 0 && autor !== p ? conCita(sim, p, autor, T.crisis.rabietaCausa(n, ""), [T.crisis.rabietaCausa(n, "")], false) : {}),
        personId: p,
        source: "caos:rabieta",
      });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: nm ? 2 : 1, a: p, ...(autor >= 0 && autor !== p ? { b: autor } : {}), s: "caos:rabieta", x: T.crisis.rompe(n, pieza) });
    // La noche de las … rotas: tres piezas rotas por rabietas en un día.
    this.ro.push(sim.tick, el.forma[k]);
    while (this.ro.length && sim.tick - this.ro[0] > TICKS_PER_DAY) this.ro.splice(0, 2);
    const hoy = Math.floor(sim.tick / TICKS_PER_DAY);
    if (this.ro.length / 2 >= 3 && this.rn < hoy - 1) {
      this.rn = hoy;
      const cuenta = new Map<number, number>();
      for (let j = 1; j < this.ro.length; j += 2) cuenta.set(this.ro[j], (cuenta.get(this.ro[j]) ?? 0) + 1);
      let fm = this.ro[1], cm = 0;
      for (const [fk, c] of cuenta) if (c > cm) [fm, cm] = [fk, c];
      const cosa = FORMAS[fm]?.plural ?? "piezas";
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: p, s: "caos:noche", x: T.crisis.noche(cosa, this.ro.length / 2) });
    }
  }

  private bancalCerca(pos: number): number {
    const h = huertosOf(this.sim);
    if (!h) return -1;
    const m = this.sim.map;
    const x = this.x(pos), y = this.y(pos), z = this.z(pos);
    const R = RABIETA_R.bancal;
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const j = this.en(x + dx, y + dy, z);
        if (j < 0 || m.tiles[j] !== Tile.Farm) continue;
        const b = h.bancalAt(j);
        if (b >= 0 && h.bancales[b].stage >= Etapa.Sembrado && h.bancales[b].stage <= Etapa.Maduro && h.bancales[b].growth > 0) return b;
      }
    return -1;
  }

  private criadoCerca(pos: number): number {
    const cr = crianzaOf(this.sim);
    if (!cr || !cr.activa) return -1;
    for (let i = 0; i < cr.corrales.length; i += 2) {
      const corral = cr.corrales[i + 1];
      if (this.dist(corral, pos) > RABIETA_R.corral) continue;
      for (const c of cr.criados) if (c.casa === corral) return c.ranura;
    }
    return -1;
  }

  // ================================================================ una vez por día: D3, D5, D8

  dia(): void {
    const d = this.dif();
    if (this.ce.length) {
      const t = this.sim.tick;
      const antes = this.ce.length;
      for (let k = this.ce.length - 2; k >= 0; k -= 2) if (this.ce[k + 1] <= t) this.ce.splice(k, 2);
      if (this.ce.length !== antes) this.version++;
    }
    if (d.podridaDias > 0) this.comida(d);
    if (d.roboGenerosidad >= 0) this.robo(d);
    if (d.sueltosMax > 0) this.sueltos(d);
  }

  /** La despensa (estantes o vasijas) y si está húmeda. */
  private despensa(): number {
    const vi = vistaOf(this.sim);
    const o = vi?.objeto(OBJ_ESTANTES) ?? vi?.objeto(OBJ_VASIJAS);
    return o ? o.pos : -1;
  }

  /** ¿Huele a podrido la casilla `i`? Días que le quedan (0 si no). */
  olorEn(i: number): number {
    if (this.ol.length !== 2 || this.ol[0] !== i || this.ol[1] <= this.sim.tick) return 0;
    return Math.ceil((this.ol[1] - this.sim.tick) / TICKS_PER_DAY);
  }

  private comida(d: CaosDif): void {
    const sim = this.sim;
    const f = stoneAgeOf(sim)?.fauna;
    // Los bichos del olor comen de la despensa mientras están cerca.
    if (this.be.length && f) {
      const pos = this.ol.length === 2 ? this.ol[0] : this.despensa();
      for (let k = this.be.length - 2; k >= 0; k -= 2) {
        const r = this.be[k];
        if (!f.alive(r) || f.born[r] !== this.be[k + 1] || f.state[r] === Beast.Leave) {
          this.be.splice(k, 2);
          continue;
        }
        if (pos >= 0 && this.dist(f.pos[r], pos) <= 4 && sim.stock.food > 0) {
          const n = Math.min(2, Math.floor(sim.stock.food));
          sim.stock.food -= n;
          sim.say(T.comida.come(n, `Un ${SPECIES[f.species[r]].name}`));
        }
      }
    }
    if (this.ol.length === 2 && this.ol[1] <= sim.tick) this.ol = [];
    const pos = this.despensa();
    if (pos < 0 || !this.aguaA(pos, DESPENSA_R)) {
      if (this.hd) this.hd = 0;
      return;
    }
    this.activar();
    this.hd++;
    if (this.hd < d.podridaDias || sim.tick - this.ul < PODRIDA_CADA * TICKS_PER_DAY) return;
    const raw = Math.max(0, Math.floor(sim.stock.food - (stoneAgeOf(sim)?.cooked ?? 0)));
    if (raw < 3) return;
    const dias = this.hd;
    this.hd = 0;
    this.ul = sim.tick;
    const n = Math.min(raw, Math.max(3, Math.floor((raw * d.podridaPct) / 100)));
    sim.stock.food -= n;
    huertosOf(sim)?.rotted(n); // a los bancales: sube la mosquilla
    this.ol = [pos, sim.tick + d.olorDias * TICKS_PER_DAY];
    const por = [T.comida.causa(dias), T.comida.moscas];
    // El olor llama: el escarchón va al cebo; un bicho sale a comer.
    const ff = faunaFantasticaOf(sim);
    if (ff && ff.cebo[0] < 0) {
      ff.cebo = [pos, this.ol[1]];
      por.push(T.comida.escarchon);
    }
    let bestia = "";
    if (f && this.be.length / 2 < BESTIAS_MAX) {
      const invierno = dateOf(sim.tick).season === 3;
      const sp = invierno && this.difId() === "caotico" ? SP_GARRON : SP_HOZADOR;
      const libre = this.libreCerca(pos);
      if (libre >= 0) {
        const k = f.add(sp, libre, sim.tick - FAUNA_GROWN_TICKS);
        if (k >= 0) {
          this.be.push(k, f.born[k]);
          bestia = sp === SP_GARRON ? T.comida.bestiaGarron : T.comida.bestiaHozador;
        }
      }
    }
    sim.addCard({ title: T.comida.titulo, text: T.comida.texto(n, dias, bestia), options: [], gravity: "mala", cause: por.join(" "), porque: por, lugar: pos, source: "caos:comida" });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "caos:podrida", x: T.comida.cronica(n) });
    void this.rng;
  }

  /** Una casilla abierta y caminable cerca de `pos` (para el bicho que sale de la grieta), o −1. */
  private libreCerca(pos: number): number {
    const m = this.sim.map;
    const x = this.x(pos), y = this.y(pos), z = this.z(pos);
    for (let r = 2; r <= 4; r++)
      for (const [dx, dy] of D8) {
        const j = this.en(x + dx * r, y + dy * r, z);
        if (j >= 0 && m.tiles[j] === Tile.Open) return j;
      }
    return -1;
  }

  private robo(d: CaosDif): void {
    const sim = this.sim;
    const pp = this.people;
    if (!pp) return;
    const hoy = Math.floor(sim.tick / TICKS_PER_DAY);
    if (this.ru === hoy || this.rc.length) return;
    const ag = sim.agents;
    const vivos = this.vivos();
    if (!vivos.length || sim.stock.food < 2 || sim.stock.food >= ROBO.porBoca * vivos.length) return;
    let ladron = -1, gen = 101;
    for (const a of vivos) {
      const p = ag.nameId[a];
      const g = pp.facet[p * NUM_FACETS + F.generosidad];
      if (g > d.roboGenerosidad || ag.hunger[a] < ROBO.hambre || pp.inBreak(p) || pp.lifeStage(p) !== 1) continue;
      if (g < gen) {
        gen = g;
        ladron = a;
      }
    }
    if (ladron < 0) return;
    this.activar();
    this.ru = hoy;
    if (this.rng("caos-comida").int(100) >= d.roboPct) return;
    const p = ag.nameId[ladron];
    const cuanto = Math.max(1, Math.min(ROBO.max, Math.floor(sim.stock.food / 4)));
    const porBoca = (sim.stock.food / vivos.length).toFixed(1).replace(".", ",");
    sim.stock.food -= cuanto;
    ag.hunger[ladron] = 0;
    let testigo = -1;
    for (const b of vivos) if (b !== ladron && ag.activity[b] !== Activity.Sleeping && this.dist(ag.pos[b], ag.pos[ladron]) <= 8) { testigo = ag.nameId[b]; break; }
    for (const b of vivos) {
      const q = ag.nameId[b];
      if (q === p || pp.lifeStage(q) === 0) continue;
      pp.adjustOpinion(q, p, -10);
      pp.addThought(q, "le_robaron");
    }
    const n = primer(sim, p);
    const causa = T.robo.causa(porBoca, gen);
    const card = sim.addCard({ title: T.robo.titulo(n), text: T.robo.texto(n, cuanto, testigo >= 0 ? primer(sim, testigo) : ""), options: [...T.robo.opciones], gravity: "mala", cause: causa, porque: [causa], personId: p, source: "caos:robo", auto: 0 });
    this.rc = [card, p];
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: p, s: "caos:robo", x: T.robo.cronica(n, cuanto) });
  }

  /** La respuesta a la carta del robo. */
  elegir(card: number, option: number): void {
    if (this.rc.length !== 2 || this.rc[0] !== card) return;
    const sim = this.sim;
    const pp = this.people;
    const p = this.rc[1];
    this.rc = [];
    if (!pp) return;
    const n = primer(sim, p);
    if (option === 1) {
      pp.addThought(p, "castigado");
      sim.say(T.robo.castigado(n));
    } else {
      pp.addThought(p, "perdonado");
      const ag = sim.agents;
      for (const a of this.vivos()) {
        const q = ag.nameId[a];
        if (q !== p && pp.facet[q * NUM_FACETS + F.generosidad] <= 30) pp.adjustOpinion(q, p, -5);
      }
      sim.say(T.robo.perdonado(n));
    }
  }

  private sueltos(d: CaosDif): void {
    const sim = this.sim;
    const cr = crianzaOf(sim);
    const f = stoneAgeOf(sim)?.fauna;
    if (!cr || !cr.activa || !f) return;
    // Los que murieron o se fueron dejan de contar.
    for (let k = this.su.length - 2; k >= 0; k -= 2) if (!f.alive(this.su[k]) || f.born[this.su[k]] !== this.su[k + 1] || cr.criado(this.su[k])) this.su.splice(k, 2);
    const hoy = Math.floor(sim.tick / TICKS_PER_DAY);
    // Comen de la despensa.
    if (this.su.length && this.sd !== hoy) {
      this.activar();
      this.sd = hoy;
      const n = this.su.length / 2;
      const come = Math.min(Math.floor(sim.stock.food), Math.floor(n / d.sueltosPorRacion));
      sim.stock.food -= Math.max(0, come);
    }
    const fe = dateOf(sim.tick);
    const clave = fe.year * 4 + fe.season;
    if (fe.day !== 1 || this.se === clave || !d.sueltosEstaciones.includes(fe.season)) return;
    const llenos = cr.criados.length + cr.domas.length >= CRIADOS_MAX;
    if (!llenos && this.su.length === 0) return;
    this.activar();
    this.se = clave;
    const r = this.rng("caos-comida");
    const adulto = (k: number) => sim.tick - f.born[k] >= FAUNA_GROWN_TICKS;
    const criaturas = () => {
      let n = 0;
      for (let k = 0; k < f.cap; k++) if (f.alive(k) && f.species[k] >= NUM_SPECIES_BASE) n++;
      return n;
    };
    const nacer = (sp: number, cerca: number): boolean => {
      if (this.su.length / 2 >= d.sueltosMax) return false;
      if (sp >= NUM_SPECIES_BASE && criaturas() >= RANURAS_MAX) return false;
      const libre = this.libreCerca(cerca);
      if (libre < 0) return false;
      const k = f.add(sp, libre, sim.tick, Math.max(1, SPECIES[sp].hp >> 1));
      if (k < 0) return false;
      this.su.push(k, f.born[k]);
      return true;
    };
    let nacieron = 0;
    if (llenos)
      for (const sp of [SP_RISCON, SP_GARRON, SP_BRAMADOR]) {
        const ad = cr.criados.filter((c) => c.sp === sp && !c.arisco && adulto(c.ranura));
        if (ad.length < 2 || r.int(100) >= 50) continue;
        if (nacer(sp, f.pos[ad[0].ranura])) {
          nacieron++;
          if (!this.sc) {
            this.sc = 1;
            sim.addCard({ title: T.sueltos.titulo, text: T.sueltos.texto(`una cría de ${SPECIES[sp].name}`, SPECIES[sp].plural ?? SPECIES[sp].name), options: [], gravity: "mala", cause: T.sueltos.causa, porque: [T.sueltos.causa], source: "caos:sueltos" });
            sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "caos:sueltos", x: T.sueltos.cronica(SPECIES[sp].plural ?? SPECIES[sp].name) });
          }
        }
      }
    // Los sueltos adultos se cruzan (una cría por pareja, la mitad de las veces).
    const porSp = new Map<number, number[]>();
    for (let k = 0; k < this.su.length; k += 2) {
      const rk = this.su[k];
      if (!adulto(rk)) continue;
      const l = porSp.get(f.species[rk]) ?? [];
      l.push(rk);
      porSp.set(f.species[rk], l);
    }
    for (const [sp, l] of [...porSp].sort((a, b) => a[0] - b[0]))
      for (let j = 0; j + 1 < l.length; j += 2) if (r.int(100) < 50 && nacer(sp, f.pos[l[j]])) nacieron++;
    if (this.su.length) sim.say(T.sueltos.estacion(this.su.length / 2, Math.floor(this.su.length / 2 / d.sueltosPorRacion)));
    void nacieron;
  }

  // ---------------------------------------------------------------- la vista

  /** Para la pantalla: de a cinco [x, y, z, tipo (1 fuego, 2 ceniza), fuerza 0..3], o null si no hay nada. */
  foto(): Int16Array | null {
    const n = this.ar.length / 2 + this.ce.length / 2;
    if (!n) return null;
    const out = new Int16Array(n * 5);
    let o = 0;
    for (let k = 0; k < this.ar.length; k += 2) {
      const i = this.ar[k];
      out.set([this.x(i), this.y(i), this.z(i), 1, Math.min(3, this.ar[k + 1])], o);
      o += 5;
    }
    for (let k = 0; k < this.ce.length; k += 2) {
      const i = this.ce[k];
      out.set([this.x(i), this.y(i), this.z(i), 2, 0], o);
      o += 5;
    }
    return out;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const b: CaosBlob = { f: FORMAT, ar: this.ar, ce: this.ce, inc: this.inc, vi: this.vi, fu: this.fu, ro: this.ro, rn: this.rn, hd: this.hd, ol: this.ol, ul: this.ul, be: this.be, rc: this.rc, ru: this.ru, su: this.su, sc: this.sc, se: this.se, sd: this.sd };
    return new TextEncoder().encode(JSON.stringify(b)).buffer as ArrayBuffer;
  }

  restore(d: CaosBlob): void {
    this.ar = d.ar.slice();
    this.ce = d.ce.slice();
    this.inc = d.inc
      ? {
          ...d.inc,
          por: d.inc.por.slice(),
          qm: { ...d.inc.qm },
          h: d.inc.h.slice(),
          mu: d.inc.mu.slice(),
          cd: d.inc.cd.slice(),
          ...(d.inc.es ? { es: d.inc.es.slice() } : {}),
          ...(d.inc.dj ? { dj: d.inc.dj.slice() } : {}),
          ...(d.inc.qa ? { qa: d.inc.qa.slice() } : {}),
          ...(d.inc.hq ? { hq: d.inc.hq.slice() } : {}),
        }
      : null;
    this.vi = d.vi.slice();
    this.fu = d.fu.slice();
    this.ro = d.ro.slice();
    this.rn = d.rn;
    this.hd = d.hd;
    this.ol = d.ol.slice();
    this.ul = d.ul;
    this.be = d.be.slice();
    this.rc = d.rc.slice();
    this.ru = d.ru;
    this.su = d.su.slice();
    this.sc = d.sc;
    this.se = d.se;
    this.sd = d.sd;
    this.esq.zona();
    for (const name of ["caos-fuego", "caos-crisis", "caos-comida"] as const) if (this.sim.rngs.has(name)) this.rngs.set(name, this.sim.stream(name));
    this.activar();
  }
}

/** Instala las cadenas (al final de `registerSystems`; `{ caos: false }` no las instala). */
export function installCaos(sim: Sim, st: SystemsState, pf: PathFinder): Caos {
  const c = new Caos(sim, st, pf);
  modules.set(sim, c);
  const blob = sim.restoreBlobs?.[CAOS_BLOB];
  if (blob) {
    const d = parseCaosBlob(blob);
    if (d) c.restore(d);
    delete sim.restoreBlobs![CAOS_BLOB];
  }
  // La hoguera de siempre: su chispa entra a la lista donde el fuego se propaga.
  const sys = stoneAgeSystemOf(sim);
  if (sys) sys.incendioHook = (i) => c.chispaDeHoguera(i);
  // El humo del incendio llena el cuarto (aire.ts).
  const aire = aireOf(sim);
  if (aire) {
    const base = aire.fuentes.bind(aire);
    aire.fuentes = () => {
      const out = base();
      if (!c.ar.length) return out;
      const h = c.dif().humoIncendio;
      for (let k = 0; k < c.ar.length; k += 2) if (c.ar[k] >= c.plane && h > 0) out.push([c.ar[k], h]);
      return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    };
  }
  // La tarjeta de la despensa dice el olor.
  const vi = vistaOf(sim);
  if (vi) {
    const prev = vi.sitioTarjetaHook;
    vi.sitioTarjetaHook = (t, i) => {
      const base = prev ? prev(t, i) : null;
      const dias = (t === OBJ_ESTANTES || t === OBJ_VASIJAS) ? c.olorEn(i) : 0;
      if (!dias) return base;
      return base ? `${T.comida.tarjeta(dias)} ${base}` : T.comida.tarjeta(dias);
    };
  }
  // Ficha 19b: el trabajo de apagar, y quien sale de junto a la llama no se echa a dormir en el camino.
  st.jobs.custom[JOB_APAGAR] = {
    ticks: c.dif().apagaTicks,
    time: (t) => c.esq.tanda(t),
    complete: (_id, t, a) => c.esq.apagado(t, a),
    label: (w) => (w ? T.fuego.apaga : T.fuego.vaApagar),
  };
  const dormir = st.sleepHook;
  st.sleepHook = (a) => (c.ar.length > 0 && c.esq.saliendo(a)) || (dormir ? dormir(a) : false);
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") c.elegir(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "caos-fuego", period: HORA, offset: FUEGO_OFFSET, run: () => c.fuego() });
  sim.addSystem({ name: "caos-crisis", period: CRISIS_PERIOD, offset: CRISIS_OFFSET, run: () => c.crisis() });
  sim.addSystem({ name: "caos-dia", period: TICKS_PER_DAY, offset: DIA_OFFSET, run: () => c.dia() });
  return c;
}

/** La foto del fuego y la ceniza para la pantalla (worker.ts), o null. */
export function caosFoto(sim: Sim): Int16Array | null {
  return caosOf(sim)?.foto() ?? null;
}
