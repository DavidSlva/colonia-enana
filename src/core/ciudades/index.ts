/**
 * Fase 7b, tramo 1: varias ciudades (docs/diseno.md, "Varias ciudades y mapas grandes" y "Fichas de la 7b").
 *
 * El pueblo es una lista de ciudades; el jugador mira una (la Sim despierta) y las demás duermen. Cada ciudad
 * dormida guarda su partida entera tal como estaba al dormirse (el archivo de save.ts, sin su bloque del pueblo)
 * y un resumen (`dormida.ts`) que avanza una vez por día con tasas aprendidas de su propia historia.
 *
 * El estado del pueblo viaja en el bloque "ciudades" de la Sim despierta: al ir a mirar otra ciudad (`irA`), la
 * despierta se guarda dormida dentro del bloque, la otra se carga de su archivo, recibe el bloque del pueblo al día,
 * su reloj salta hasta hoy y se le aplica lo que hizo dormida (obras de sueño: cavar, bancales, nacimientos,
 * muertes, comida), con un hecho en su crónica (`c` = la ciudad) y una carta.
 *
 * Determinismo: el salto de reloj es siempre de días enteros (se va a mirar al alba: `alAlba`), lo dormido no usa
 * azar y lo que sí elige (quién muere, quién da a luz) usa el flujo propio de cada ciudad (`ciudad:<id>`), guardado
 * en su entrada del pueblo. Guardar a mitad y seguir = no guardar: el bloque guarda todo, archivos incluidos.
 *
 * Tramo 1: expedición (quién va, qué lleva, carta Sí/No con causa), aldea hija (hasta 2 en el Asentamiento),
 * ciudad dormida y despertar, y el cambio de ciudad. Queda para el tramo 2: caravanas con riesgo, envíos y mudanzas,
 * apego, gobernador, encargo y tributo, lengua que deriva (ver la ficha del tramo 2 en docs/diseno.md).
 */
import { Sim, type Command } from "../sim";
import { Tier, Activity } from "../agents";
import { Rng } from "../rng";
import { Tile, TILE_INFO, Mark } from "../map";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { cronicaOf } from "../cronica";
import { People, RelKind, MAX_RELATIONS } from "../people";
import { SAVED_COLUMNS } from "../people/people";
import { ADULT_AGE } from "../people/life";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { erasOf } from "../eras";
import { worldOf } from "../world";
import { siteAt, canSettle, cellDistance, dangerAt, aspectLevels } from "../world/eval";
import { saveSim, loadSim, LoadError, NEWER_SAVE, DAMAGED_SAVE } from "../save";
import { MATERIAL_DEFS } from "../materials";
import { releaseJob } from "../systems/jobs";
import type { SystemsState } from "../systems/state";
import type { PathFinder } from "../path";
import { CIUDADES_TXT as T, listaNombres, partesFrase } from "../../content/ciudades";
import { aprender, nuevoResumen, pasoDormido, prestar, comidaDe, piedraDe, HIST_DIAS, type Muestra, type Resumen, type Tasas } from "./dormida";

export { aprender, pasoDormido, nuevoResumen, prestar, HIST_DIAS, type Muestra, type Resumen, type Tasas } from "./dormida";

export const CIUDADES_BLOB = "ciudades";
export const CIUDADES_FORMAT = 1;
const PERIOD = TICKS_PER_DAY;
/** Corre al alba del día siguiente al que mide (tick ≡ 0 mod día): justo después del último tick del día. */
const OFFSET = 0;

/** Ciudades del pueblo por era (índice de ERAS): 1 en la Piedra Viva, 2 en el Asentamiento, 4 en el Bronce… */
export const TOPE_POR_ERA = [1, 2, 4, 6, 8, 10, 12, 12, 12];
/** Adultos que tiene que tener la principal para mandar una expedición (los que se van salen de estos). */
export const EXP_ADULTOS_MIN = 40;
/** Adultos que van (parejas juntas; los hijos niños van con sus padres y no cuentan). */
export const EXP_ADULTOS = 7;
/** Comida que lleva cada uno: para la marcha (1 por día) y para empezar. */
export const EXP_COMIDA_CABEZA = 10;
export const EXP_PIEDRA_CABEZA = 3;
/** Comida por cabeza que tiene que quedar en la principal. */
export const EXP_RESERVA_CABEZA = 5;
/** Edad más alta de quien va (los mayores no aguantan la marcha). */
export const EXP_EDAD_MAX = 55;
export const EXP_MAX_DIAS = 8;
export const EXP_MIN_DIST = 2;
/** Una ciudad que se durmió no despierta antes de un día (histéresis, regla 3). */
export const DESPIERTA_MIN_TICKS = TICKS_PER_DAY;
/** Tope de casillas que se cavan al despertar (lo demás queda como obra pendiente para el próximo). */
const OBRAS_CAV_MAX = 2000;

export type RegisterFn = (sim: Sim) => PathFinder;

/** Una ciudad del pueblo. La despierta tiene `res` y `blob` en null. */
export interface Ciudad {
  id: number;
  nombre: string;
  /** Traducción del nombre en la lengua de la colonia ("" si no hay). */
  glosa: string;
  /** Celda del mundo. */
  x: number;
  y: number;
  /** Semilla de su partida y de su flujo de azar. */
  seed: number;
  fundada: number;
  /** Tick en que se durmió por última vez (−1 si nunca). */
  durmio: number;
  res: Resumen | null;
  /** Estado de su flujo de azar "ciudad:<id>" (4 palabras). */
  rng: number[];
  /** Lo último que aprendió despierta (las tasas con que se durmió). */
  tasas: Tasas | null;
  /** Su historia despierta (se lleva al dormirse y se retoma al despertar). */
  hist: Muestra[] | null;
  /** Su partida guardada mientras duerme. */
  blob: Uint8Array | null;
}

/** Lo que lleva una persona de la expedición a la aldea hija. */
export interface Fundador {
  name: string;
  age: number;
  /** Columnas de People (rasgos, valores, gustos, oficios, necesidades, sexo, generación). */
  cols: Record<string, number[]>;
  /** Ids de los descubrimientos que sabe. */
  saber: string[];
  /** Índices dentro de la expedición (−1 si no va). */
  pareja: number;
  madre: number;
  padre: number;
}

export interface Expedicion {
  /** 0 = esperando la carta; 1 = en camino. */
  estado: 0 | 1;
  card: number;
  x: number;
  y: number;
  lugar: string;
  dias: number;
  sale: number;
  llega: number;
  comida: number;
  piedra: number;
  gente: Fundador[];
}

/** Columnas de People que viajan con un fundador (lo que es la persona, no lo que le pasa ahora). */
const COLS_VIAJAN = SAVED_COLUMNS.filter((c) => ["facet", "value", "like", "fear", "goal", "goalDone", "skill", "xp", "passion", "need", "needRate", "moodV", "stress", "sex", "gen"].includes(c));

interface Grupo {
  adultos: number[];
  ninos: number[];
  /** persona → colono. */
  agente: Map<number, number>;
}

export interface CiudadFila {
  id: number;
  nombre: string;
  glosa: string;
  gente: number;
  comida: number;
  /** "aqui" la que miras; "dormida"; "camino" la expedición que va a fundarla. */
  estado: "aqui" | "dormida" | "camino";
  linea: string;
  puedeIr: boolean;
  porQueNo?: string;
}

export interface LugarAldea {
  x: number;
  y: number;
  lugar: string;
  dias: number;
  linea: string;
}

export interface PuebloView {
  actual: number;
  tope: number;
  ciudades: CiudadFila[];
  fundar: { ok: boolean; causa: string; lugares: LugarAldea[] };
}

export class CiudadesModule {
  actual = 0;
  sig = 1;
  ciudades: Ciudad[] = [];
  hist: Muestra[] = [];
  exped: Expedicion | null = null;
  /** Órdenes "ir a mirar": [tick, de, a]. */
  ordenes: [number, number, number][] = [];
  /** true mientras se guarda dormida (o si se cargó de un archivo dormido): el bloque sale sin el pueblo. */
  durmiendo = false;

  constructor(
    readonly sim: Sim,
    readonly st: SystemsState,
    readonly register: RegisterFn,
  ) {}

  entry(id: number): Ciudad | undefined {
    return this.ciudades.find((c) => c.id === id);
  }

  /** La ciudad principal al empezar una partida (o una partida de antes de la 7b). */
  initPrincipal(): void {
    const s = this.sim.site;
    this.ciudades = [{ id: 0, nombre: s.placeName || "la montaña", glosa: "", x: s.worldX ?? -1, y: s.worldY ?? -1, seed: this.sim.seed >>> 0, fundada: 0, durmio: -1, res: null, rng: [...new Rng(this.sim.seed, "ciudad:0").s], tasas: null, hist: null, blob: null }];
    this.actual = 0;
  }

  // ------------------------------------------------------------------ medir y aprender

  muestra(): Muestra {
    const sim = this.sim;
    let cav = 0;
    for (let k = 0; k < sim.mined.length; k++) cav += sim.mined[k];
    return {
      d: Math.floor(sim.tick / TICKS_PER_DAY),
      pop: sim.agents.alive,
      food: Math.floor(sim.stock.food),
      stone: Math.floor(sim.stock.stone),
      saber: sim.saber?.counts().known ?? 0,
      cav,
      hu: this.st.farms,
      per: sim.people instanceof People ? sim.people.count : sim.names.length,
    };
  }

  /** Una vez por día: la muestra de la despierta, un día de cada dormida y la expedición en camino. */
  run(): void {
    this.hist.push(this.muestra());
    if (this.hist.length > HIST_DIAS + 1) this.hist.splice(0, this.hist.length - HIST_DIAS - 1);
    for (const c of this.ciudades) if (c.res) pasoDormido(c.res, this.sim.tick - 1);
    const e = this.exped;
    if (e && e.estado === 1 && this.sim.tick >= e.llega) this.fundar();
  }

  /** Lo que aprendió la despierta (si su historia es corta, lo de antes o lo prestado de la principal). */
  tasasDe(c: Ciudad): Tasas {
    const t = aprender(this.hist);
    if (t.dias >= 10 || !c.tasas) return t;
    return c.tasas;
  }

  // ------------------------------------------------------------------ expedición

  tope(): number {
    const era = erasOf(this.sim)?.st.era ?? 0;
    return TOPE_POR_ERA[Math.min(era, TOPE_POR_ERA.length - 1)];
  }

  /** ¿Se puede mandar una expedición ahora? (sin mirar el lugar). La causa es la primera que falla. */
  puede(): { ok: boolean; causa: string; grupo?: Grupo; comida?: number; adultos?: number } {
    const sim = this.sim;
    if (!worldOf(sim)) return { ok: false, causa: T.noMundo };
    if ((erasOf(sim)?.st.era ?? 0) < 1) return { ok: false, causa: T.noEra };
    const tope = this.tope();
    const futuras = this.ciudades.length + (this.exped?.estado === 1 ? 1 : 0);
    if (futuras >= tope) return { ok: false, causa: T.noTope(tope) };
    if (this.actual !== 0) return { ok: false, causa: T.noPrincipal };
    if (this.exped?.estado === 1) return { ok: false, causa: T.enCamino };
    if (this.exped?.estado === 0) return { ok: false, causa: T.propuesta };
    const g = this.elegir();
    if (g.adultosTotal < EXP_ADULTOS_MIN) return { ok: false, causa: T.pocosAdultos(g.adultosTotal, EXP_ADULTOS_MIN) };
    if (g.adultos.length < EXP_ADULTOS) return { ok: false, causa: T.sinGente };
    const n = g.adultos.length + g.ninos.length;
    const need = n * (EXP_COMIDA_CABEZA + EXP_MAX_DIAS) + (sim.agents.alive - n) * EXP_RESERVA_CABEZA;
    const food = Math.floor(sim.stock.food);
    if (food < need) return { ok: false, causa: T.pocaComida(food, need) };
    return { ok: true, causa: T.puede(g.adultosTotal, food), grupo: g, comida: food, adultos: g.adultosTotal };
  }

  /** Lugares para una aldea: hasta 3, cerca de la principal, con comida y poco peligro. */
  lugares(): LugarAldea[] {
    const w = worldOf(this.sim);
    const p = this.entry(0);
    if (!w || !p || p.x < 0) return [];
    const out: (LugarAldea & { score: number })[] = [];
    const world = w.world;
    for (let y = Math.max(0, p.y - EXP_MAX_DIAS); y <= Math.min(world.h - 1, p.y + EXP_MAX_DIAS); y++)
      for (let x = Math.max(0, p.x - EXP_MAX_DIAS); x <= Math.min(world.w - 1, p.x + EXP_MAX_DIAS); x++) {
        const v = this.lugarValido(x, y);
        if (!v.ok) continue;
        const site = siteAt(world, x, y);
        const a = aspectLevels(site);
        const dias = this.diasA(x, y);
        const score = a.comida * 40 + a.agua * 20 + a.piedra * 10 - Math.floor(dangerAt(world, x, y)) - dias * 6;
        const linea = `${["Poca", "Algo de", "Buena", "Mucha"][a.comida]} comida · ${dias} ${dias === 1 ? "día" : "días"}`;
        out.push({ x, y, lugar: site.placeName || `la celda ${x},${y}`, dias, linea, score });
      }
    out.sort((a, b) => b.score - a.score || a.y - b.y || a.x - b.x);
    const pick: LugarAldea[] = [];
    for (const o of out) {
      if (pick.some((q) => cellDistance(q.x, q.y, o.x, o.y) < 2 || q.lugar === o.lugar)) continue;
      pick.push({ x: o.x, y: o.y, lugar: o.lugar, dias: o.dias, linea: o.linea });
      if (pick.length === 3) break;
    }
    return pick;
  }

  diasA(x: number, y: number): number {
    const p = this.entry(0)!;
    return Math.max(1, cellDistance(p.x, p.y, x, y));
  }

  lugarValido(x: number, y: number): { ok: boolean; causa: string } {
    const w = worldOf(this.sim);
    if (!w) return { ok: false, causa: T.noMundo };
    if (!Number.isInteger(x) || !Number.isInteger(y) || !canSettle(w.world, x, y)) return { ok: false, causa: T.lugarMalo };
    for (const c of this.ciudades) if (c.x >= 0 && cellDistance(c.x, c.y, x, y) < EXP_MIN_DIST) return { ok: false, causa: T.lugarMalo };
    const d = this.diasA(x, y);
    if (d > EXP_MAX_DIAS) return { ok: false, causa: T.lejos(d, EXP_MAX_DIAS) };
    return { ok: true, causa: "" };
  }

  /**
   * Quién va, con reglas fijas y en orden de id: parejas de adultos jóvenes juntas, después solteros, hasta
   * EXP_ADULTOS; si nadie de los elegidos sabe sembrar, el mejor sembrador cambia por el último soltero; los hijos
   * niños van con sus padres. Solo N0 sanos (sin crisis).
   */
  elegir(): Grupo & { adultosTotal: number } {
    const sim = this.sim;
    const ag = sim.agents;
    const pe = sim.people instanceof People ? sim.people : null;
    const agente = new Map<number, number>();
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) agente.set(ag.nameId[a], a);
    if (!pe) return { adultos: [], ninos: [], agente, adultosTotal: 0 };
    const vivos = [...agente.keys()].sort((a, b) => a - b);
    let adultosTotal = 0;
    const cand: number[] = [];
    for (const p of vivos) {
      const age = pe.ageOf(p);
      if (age < ADULT_AGE) continue;
      adultosTotal++;
      if (age <= EXP_EDAD_MAX && ag.tier[agente.get(p)!] === Tier.Detailed && !pe.inBreak(p)) cand.push(p);
    }
    const isCand = new Set(cand);
    const adultos: number[] = [];
    const taken = new Set<number>();
    for (const p of cand) {
      if (adultos.length >= EXP_ADULTOS - 1) break;
      const q = pe.livingPartner(p);
      if (taken.has(p) || q < 0 || !isCand.has(q) || taken.has(q)) continue;
      adultos.push(p, q);
      taken.add(p).add(q);
    }
    const singles: number[] = [];
    for (const p of cand) {
      if (adultos.length >= EXP_ADULTOS) break;
      if (taken.has(p) || pe.livingPartner(p) >= 0) continue;
      adultos.push(p);
      singles.push(p);
      taken.add(p);
    }
    const sab = saberOf(sim);
    const dH = DESCUBRIMIENTOS.findIndex((d) => d.unlocks.includes("huertos"));
    if (sab && dH >= 0 && adultos.length > 0 && !adultos.some((p) => sab.knows(p, dH))) {
      const farm = cand.filter((p) => !taken.has(p) && sab.knows(p, dH)).sort((a, b) => pe.skillLevel(b, 1) - pe.skillLevel(a, 1) || a - b)[0];
      if (farm !== undefined) {
        const out = singles.length ? singles[singles.length - 1] : -1;
        if (out >= 0) adultos.splice(adultos.indexOf(out), 1);
        else if (adultos.length >= EXP_ADULTOS) adultos.pop();
        adultos.push(farm);
      }
    }
    const ninos: number[] = [];
    const set = new Set(adultos);
    for (const p of vivos) if (pe.ageOf(p) < ADULT_AGE && (set.has(pe.mother[p] - 1) || set.has(pe.father[p] - 1))) ninos.push(p);
    return { adultos, ninos, agente, adultosTotal };
  }

  carga(g: Grupo, dias: number): { comida: number; piedra: number } {
    const n = g.adultos.length + g.ninos.length;
    return { comida: n * (EXP_COMIDA_CABEZA + dias), piedra: Math.min(Math.floor(this.sim.stock.stone / 4), n * EXP_PIEDRA_CABEZA) };
  }

  /** Orden "expedicion": arma la carta Sí/No con quién va, qué lleva y por qué se puede (o dice por qué no). */
  proponer(x: number, y: number): void {
    const sim = this.sim;
    const ok = this.puede();
    const v = ok.ok ? this.lugarValido(x, y) : ok;
    if (!ok.ok || !v.ok) {
      sim.addCard({ title: "No hay expedición", text: v.causa, options: [], gravity: "neutra", cause: v.causa });
      return;
    }
    const g = ok.grupo!;
    const dias = this.diasA(x, y);
    const { comida, piedra } = this.carga(g, dias);
    const lugar = siteAt(worldOf(sim)!.world, x, y).placeName || `la celda ${x},${y}`;
    const nombres = g.adultos.map((p) => (sim.names[p] ?? "").split(" ")[0]);
    const quedan = sim.agents.alive - g.adultos.length - g.ninos.length;
    const gente = `${g.adultos.length} adultos${g.ninos.length ? ` y ${g.ninos.length} niños` : ""}`;
    const card = sim.addCard({
      title: T.cartaTitulo(lugar),
      text: T.cartaTexto(listaNombres(nombres), g.ninos.length, lugar, dias, comida, piedra, quedan),
      options: [T.cartaSi, T.cartaNo],
      auto: 1,
      gravity: "neutra",
      cause: T.cartaPorque(ok.adultos!, ok.comida!, gente),
    });
    this.exped = { estado: 0, card, x, y, lugar, dias, sale: -1, llega: -1, comida, piedra, gente: [] };
  }

  /** Respuesta a la carta: Sí → parten (si todavía se puede); No → nada. */
  choose(card: number, option: number): void {
    const e = this.exped;
    if (!e || e.estado !== 0 || e.card !== card) return;
    this.exped = null;
    if (option !== 0) return;
    const sim = this.sim;
    const ok = this.puede();
    const v = ok.ok ? this.lugarValido(e.x, e.y) : ok;
    if (!ok.ok || !v.ok) {
      sim.addCard({ title: "No hay expedición", text: T.noSale(v.causa), options: [], gravity: "neutra", cause: v.causa });
      return;
    }
    const g = ok.grupo!;
    const { comida, piedra } = this.carga(g, e.dias);
    this.partir(g, { ...e, comida, piedra });
  }

  /** Los de la expedición dejan la ciudad: se guarda lo que son y sus colonos se van del mapa. */
  private partir(g: Grupo, e: Expedicion): void {
    const sim = this.sim;
    const pe = sim.people as People;
    const sab = saberOf(sim);
    const todos = [...g.adultos, ...g.ninos];
    const idx = new Map(todos.map((p, i) => [p, i]));
    const gente: Fundador[] = todos.map((p) => {
      const cols: Record<string, number[]> = {};
      const self = pe as unknown as Record<string, ArrayLike<number>>;
      for (const c of COLS_VIAJAN) {
        const arr = self[c];
        const stride = arr.length / pe.capacity;
        cols[c] = Array.from({ length: stride }, (_, k) => arr[p * stride + k]);
      }
      const saber: string[] = [];
      if (sab) for (let d = 0; d < DESCUBRIMIENTOS.length; d++) if (sab.knows(p, d)) saber.push(DESCUBRIMIENTOS[d].id);
      const q = pe.livingPartner(p);
      return { name: sim.names[p], age: pe.ageOf(p), cols, saber, pareja: idx.get(q) ?? -1, madre: idx.get(pe.mother[p] - 1) ?? -1, padre: idx.get(pe.father[p] - 1) ?? -1 };
    });
    for (const p of todos) {
      const a = g.agente.get(p)!;
      releaseJob(sim, this.st, a);
      this.st.extra.clearPath(a);
      sim.agents.remove(a);
    }
    sim.stock.food -= e.comida;
    sim.stock.stone -= e.piedra;
    e.estado = 1;
    e.sale = sim.tick;
    e.llega = sim.tick + e.dias * TICKS_PER_DAY;
    e.gente = gente;
    e.card = -1;
    this.exped = e;
    sim.say(T.sale(todos.length, e.lugar, e.dias));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, x: T.cronicaSale(todos.length, e.lugar) });
  }

  /** Llega la expedición: nace la ciudad hija (dormida, con su partida recién hecha) y su carta. */
  fundar(): void {
    const sim = this.sim;
    const e = this.exped!;
    this.exped = null;
    const id = this.sig++;
    const seed = new Rng(sim.seed, `ciudad:${id}`).nextU32();
    const site = siteAt(worldOf(sim)!.world, e.x, e.y);
    const nom = sim.lengua?.fresh(0, "lugar", seed);
    const nombre = nom?.word || site.placeName || `la aldea ${id}`;
    const glosa = nom?.gloss ?? "";
    const era = erasOf(sim)?.st.era ?? 0;
    const blob = crearHija(this.register, { id, seed, site, tick: sim.tick, gente: e.gente, comida: e.comida, piedra: e.piedra, era, nombre, w: sim.map.w, h: sim.map.h, d: sim.map.d });
    const madre = this.tasasDe(this.entry(this.actual)!);
    const res = nuevoResumen({ pop: e.gente.length, food: e.comida, stone: e.piedra, saber: new Set(e.gente.flatMap((f) => f.saber)).size }, prestar(madre, e.comida, e.gente.length));
    this.ciudades.push({ id, nombre, glosa, x: e.x, y: e.y, seed, fundada: sim.tick, durmio: sim.tick, res, rng: [...new Rng(seed, `ciudad:${id}`).s], tasas: res.tasas, hist: null, blob });
    sim.addCard({ title: T.llegoTitulo(nombre), text: T.llegoTexto(e.gente.length, nombre, glosa, e.lugar), options: [], gravity: "buena", cause: T.llegoPorque(e.dias) });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, x: T.cronicaFunda(e.gente.length, nombre) });
  }

  // ------------------------------------------------------------------ vista

  view(): PuebloView {
    const sim = this.sim;
    const filas: CiudadFila[] = this.ciudades.map((c) => {
      if (c.id === this.actual)
        return { id: c.id, nombre: c.nombre, glosa: c.glosa, gente: sim.agents.alive, comida: Math.floor(sim.stock.food), estado: "aqui", linea: T.aqui, puedeIr: false };
      const r = c.res!;
      const pronto = sim.tick - c.durmio < DESPIERTA_MIN_TICKS;
      return {
        id: c.id, nombre: c.nombre, glosa: c.glosa, gente: r.pop, comida: comidaDe(r), estado: "dormida",
        linea: T.dormida(Math.floor((sim.tick - c.durmio) / TICKS_PER_DAY)), puedeIr: !pronto, ...(pronto ? { porQueNo: T.muyPronto } : {}),
      };
    });
    const e = this.exped;
    if (e && e.estado === 1)
      filas.push({ id: -1, nombre: e.lugar, glosa: "", gente: e.gente.length, comida: e.comida, estado: "camino", linea: T.enCaminoFila(Math.max(1, Math.ceil((e.llega - sim.tick) / TICKS_PER_DAY))), puedeIr: false });
    const ok = this.puede();
    return { actual: this.actual, tope: this.tope(), ciudades: filas, fundar: { ok: ok.ok, causa: ok.causa, lugares: ok.ok ? this.lugares() : [] } };
  }

  // ------------------------------------------------------------------ bloque

  serialize(): ArrayBuffer {
    const blobs: Uint8Array[] = [];
    const meta = this.durmiendo
      ? { f: CIUDADES_FORMAT, stub: 1, actual: this.actual }
      : {
          f: CIUDADES_FORMAT,
          actual: this.actual,
          sig: this.sig,
          hist: this.hist,
          exped: this.exped,
          ordenes: this.ordenes,
          ciudades: this.ciudades.map((c) => {
            if (c.blob) blobs.push(c.blob);
            return { ...c, blob: c.blob ? blobs.length - 1 : -1 };
          }),
        };
    const json = new TextEncoder().encode(JSON.stringify(meta));
    let total = 8 + json.length;
    for (const b of blobs) total += 4 + b.length;
    const out = new Uint8Array(total);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, CIUDADES_FORMAT, true);
    dv.setUint32(4, json.length, true);
    out.set(json, 8);
    let o = 8 + json.length;
    for (const b of blobs) {
      dv.setUint32(o, b.length, true);
      out.set(b, o + 4);
      o += 4 + b.length;
    }
    return out.buffer;
  }

  restore(d: CiudadesBlob): void {
    this.actual = d.actual;
    if (d.stub) {
      this.durmiendo = true;
      return;
    }
    this.durmiendo = false;
    this.sig = d.sig!;
    this.hist = d.hist!;
    this.exped = d.exped ?? null;
    this.ordenes = d.ordenes ?? [];
    this.ciudades = d.ciudades!.map((c) => ({ ...c, blob: c.blob >= 0 ? d.blobs[c.blob] : null }));
  }
}

interface CiudadesBlob {
  f: number;
  stub?: number;
  actual: number;
  sig?: number;
  hist?: Muestra[];
  exped?: Expedicion | null;
  ordenes?: [number, number, number][];
  ciudades?: (Omit<Ciudad, "blob"> & { blob: number })[];
  blobs: Uint8Array[];
}

/** Lee y valida un bloque "ciudades" (lanza si está dañado). */
export function parseCiudadesBlob(buf: ArrayBuffer): CiudadesBlob {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  if (u8.length < 8) throw new Error("ciudades: bloque corto");
  const f = dv.getUint32(0, true);
  if (f > CIUDADES_FORMAT) throw new LoadError(NEWER_SAVE, `ciudades: formato ${f}`);
  if (f !== CIUDADES_FORMAT) throw new Error(`ciudades: formato ${f}`);
  const jl = dv.getUint32(4, true);
  if (8 + jl > u8.length) throw new Error("ciudades: JSON corto");
  const d = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + jl))) as CiudadesBlob;
  if (!Number.isInteger(d.actual)) throw new Error("ciudades: actual");
  d.blobs = [];
  let o = 8 + jl;
  while (o < u8.length) {
    if (o + 4 > u8.length) throw new Error("ciudades: archivo corto");
    const n = dv.getUint32(o, true);
    if (o + 4 + n > u8.length) throw new Error("ciudades: archivo corto");
    d.blobs.push(u8.slice(o + 4, o + 4 + n));
    o += 4 + n;
  }
  if (!d.stub) {
    if (!Array.isArray(d.ciudades) || !Array.isArray(d.hist) || !Number.isInteger(d.sig)) throw new Error("ciudades: dañado");
    if (!d.ciudades.some((c) => c.id === d.actual)) throw new Error("ciudades: falta la actual");
    for (const c of d.ciudades) if (c.blob >= d.blobs.length || (c.id !== d.actual && (c.blob < 0 || !c.res))) throw new Error("ciudades: ciudad dormida sin archivo");
  }
  return d;
}

const modules = new WeakMap<Sim, CiudadesModule>();

export function ciudadesOf(sim: Sim): CiudadesModule | undefined {
  return modules.get(sim);
}

/** Instala el pueblo (lo llama registerSystems después de la crónica). */
export function installCiudades(sim: Sim, st: SystemsState, register: RegisterFn): CiudadesModule {
  const mod = new CiudadesModule(sim, st, register);
  const blob = sim.restoreBlobs?.[CIUDADES_BLOB];
  if (blob) {
    mod.restore(parseCiudadesBlob(blob));
    delete sim.restoreBlobs![CIUDADES_BLOB];
  } else mod.initPrincipal();
  modules.set(sim, mod);
  const cr = cronicaOf(sim);
  if (cr) cr.ciudad = mod.actual;
  sim.onCommand("ciudad", (_s, cmd) => {
    if (cmd.type === "ciudad" && cmd.act === "expedicion" && !mod.durmiendo) mod.proponer(cmd.x | 0, cmd.y | 0);
  });
  sim.onCommand("choose", (_s, cmd) => {
    if (cmd.type === "choose") mod.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "ciudades", period: PERIOD, offset: OFFSET, run: () => (mod.durmiendo ? undefined : mod.run()) });
  sim.saveHooks.set(CIUDADES_BLOB, () => mod.serialize());
  return mod;
}

// ------------------------------------------------------------------ la aldea hija

interface Hija {
  id: number;
  seed: number;
  site: ReturnType<typeof siteAt>;
  tick: number;
  gente: Fundador[];
  comida: number;
  piedra: number;
  era: number;
  nombre: string;
  w: number;
  h: number;
  d: number;
}

/** El bloque "ciudades" de una partida dormida: solo quién es. */
function stubBlob(id: number): ArrayBuffer {
  const m = { f: CIUDADES_FORMAT, stub: 1, actual: id };
  const json = new TextEncoder().encode(JSON.stringify(m));
  const out = new Uint8Array(8 + json.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, CIUDADES_FORMAT, true);
  dv.setUint32(4, json.length, true);
  out.set(json, 8);
  return out.buffer;
}

/**
 * Hace la partida de la aldea hija (mapa del lugar, los fundadores con lo que son y lo que saben, la comida que
 * llevaron, la era de la madre) y la devuelve guardada: nace dormida.
 */
function crearHija(register: RegisterFn, h: Hija): Uint8Array {
  const b = new Sim({ w: h.w, h: h.h, d: h.d, seed: h.seed, site: h.site, colonists: 0 });
  b.tick = h.tick;
  const spots = b.freeSpotsNear(h.w >> 1, h.h >> 1, 0, h.gente.length);
  for (let k = 0; k < h.gente.length; k++) b.spawn(spots[k % Math.max(1, spots.length)], Tier.Detailed, h.gente[k].name);
  b.restoreBlobs = { [CIUDADES_BLOB]: stubBlob(h.id) };
  register(b);
  const pe = b.people instanceof People ? b.people : null;
  if (pe) {
    const self = pe as unknown as Record<string, { [k: number]: number; length: number }>;
    for (let k = 0; k < h.gente.length; k++) {
      const f = h.gente[k];
      const p = b.agents.nameId[k];
      for (const c of COLS_VIAJAN) {
        const vals = f.cols[c];
        const arr = self[c];
        if (!vals || !arr) continue;
        const stride = arr.length / pe.capacity;
        for (let i = 0; i < Math.min(stride, vals.length); i++) arr[p * stride + i] = vals[i];
      }
      pe.age0[p] = Math.min(255, f.age);
      pe.born[p] = b.tick;
      for (let i = 0; i < MAX_RELATIONS; i++) pe.relO[p * MAX_RELATIONS + i] = 0; // sin los lazos al azar de los fundadores
    }
    for (let k = 0; k < h.gente.length; k++) {
      const f = h.gente[k];
      const p = b.agents.nameId[k];
      if (f.pareja >= 0) pe.setRelation(p, b.agents.nameId[f.pareja], RelKind.Pareja, 80);
      for (const par of [f.madre, f.padre]) {
        if (par < 0) continue;
        const q = b.agents.nameId[par];
        pe.setRelation(p, q, RelKind.Familia, 70);
        pe.setRelation(q, p, RelKind.Familia, 90);
        if (par === f.madre) pe.mother[p] = q + 1;
        else pe.father[p] = q + 1;
      }
    }
  }
  const sab = saberOf(b);
  if (sab) {
    sab.known.fill(0);
    const W = Math.ceil(DESCUBRIMIENTOS.length / 32);
    for (let k = 0; k < h.gente.length; k++) {
      const p = b.agents.nameId[k];
      for (const id of h.gente[k].saber) {
        const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
        if (d < 0) continue;
        sab.known[p * W + (d >> 5)] |= 1 << (d & 31);
        sab.state[d] = 2; // Sabido
      }
    }
    for (let d = 0; d < DESCUBRIMIENTOS.length; d++) if (sab.state[d] === 2 && !h.gente.some((f) => f.saber.includes(DESCUBRIMIENTOS[d].id))) sab.state[d] = 0;
    (sab as unknown as { refreshUnlocked(): void }).refreshUnlocked();
    sab.recount();
  }
  const er = erasOf(b);
  if (er) er.st.era = h.era;
  b.stock.food = h.comida;
  b.stock.stone = h.piedra;
  b.stock.ore = 0;
  b.cards = [];
  b.cronica?.record({ t: b.tick, k: HechoTipo.Fundacion, i: 3, n: h.gente.length });
  b.cronica?.record({ t: b.tick, k: HechoTipo.Otro, i: 3, x: T.cronicaFunda(h.gente.length, h.nombre) });
  for (const f of b.settleHooks) f();
  return new Uint8Array(saveSim(b));
}

// ------------------------------------------------------------------ ir a mirar otra ciudad

/** Corre la ciudad despierta hasta el alba (se va a mirar otra al empezar un día: el reloj salta días enteros). */
export function alAlba(sim: Sim): void {
  while (sim.tick % TICKS_PER_DAY !== 0) sim.step();
}

/** ¿Se puede ir a mirar la ciudad `id` ahora? */
export function puedeIr(sim: Sim, id: number): { ok: boolean; causa: string } {
  const m = ciudadesOf(sim);
  const c = m?.entry(id);
  if (!m || !c || m.durmiendo) return { ok: false, causa: "No hay tal ciudad." };
  if (id === m.actual) return { ok: false, causa: "Ya estás ahí." };
  if (!c.blob || !c.res) return { ok: false, causa: DAMAGED_SAVE };
  if (sim.tick - c.durmio < DESPIERTA_MIN_TICKS) return { ok: false, causa: T.muyPronto };
  return { ok: true, causa: "" };
}

/** Duerme la ciudad despierta `dias` días y la despierta (sin otra ciudad): la prueba de fidelidad y la medida del despertar. */
export function ensayoSueno(sim: Sim, dias: number, cadaDia?: (r: Resumen) => void): Sim {
  const m = ciudadesOf(sim);
  if (!m || m.durmiendo) throw new Error("ensayoSueno: sin pueblo");
  if (sim.tick % TICKS_PER_DAY !== 0) throw new Error("ensayoSueno: solo al alba");
  for (const f of sim.settleHooks) f();
  const e = m.entry(m.actual)!;
  const tasas = m.tasasDe(e);
  const res = nuevoResumen({ pop: sim.agents.alive, food: sim.stock.food, stone: sim.stock.stone, saber: sim.saber?.counts().known ?? 0 }, tasas);
  m.durmiendo = true;
  const blob = saveSim(sim);
  m.durmiendo = false;
  for (let d = 0; d < dias; d++) {
    pasoDormido(res, sim.tick + d * TICKS_PER_DAY);
    cadaDia?.(res);
  }
  const pueblo = m.serialize();
  const b = loadSim(blob);
  b.tick = sim.tick + dias * TICKS_PER_DAY;
  b.restoreBlobs = { ...(b.restoreBlobs ?? {}), [CIUDADES_BLOB]: pueblo };
  m.register(b);
  aplicarSueno(b, res);
  return b;
}

/**
 * Va a mirar la ciudad `id`: la despierta se duerme (se guarda dentro del pueblo con su resumen), la otra se carga,
 * su reloj salta hasta hoy y se le aplica lo que hizo dormida. Pide estar al alba (ver `alAlba`). Devuelve la Sim
 * nueva ya con sus sistemas (y su buscador de caminos), o lanza sin tocar la ciudad de partida si algo falla.
 */
export function irA(simA: Sim, id: number): { sim: Sim; pf: PathFinder } {
  const mA = ciudadesOf(simA);
  const ok = puedeIr(simA, id);
  if (!mA || !ok.ok) throw new Error(ok.causa);
  if (simA.tick % TICKS_PER_DAY !== 0) throw new Error("irA: solo al alba");
  for (const f of simA.settleHooks) f();
  const antes = mA.serialize();
  try {
    const tick = simA.tick;
    const eA = mA.entry(mA.actual)!;
    const tasas = mA.tasasDe(eA);
    eA.res = nuevoResumen({ pop: simA.agents.alive, food: simA.stock.food, stone: simA.stock.stone, saber: simA.saber?.counts().known ?? 0 }, tasas);
    eA.tasas = tasas;
    eA.durmio = tick;
    eA.hist = mA.hist;
    mA.durmiendo = true;
    eA.blob = new Uint8Array(saveSim(simA));
    mA.durmiendo = false;
    const eB = mA.entry(id)!;
    const blobB = eB.blob!;
    const res = eB.res!;
    eB.blob = null;
    eB.res = null;
    mA.ordenes.push([tick, mA.actual, id]);
    mA.actual = id;
    mA.hist = eB.hist ?? [];
    eB.hist = null;
    const pueblo = mA.serialize();
    const b = loadSim(blobB.slice().buffer);
    b.tick = tick;
    b.restoreBlobs = { ...(b.restoreBlobs ?? {}), [CIUDADES_BLOB]: pueblo };
    const pf = mA.register(b);
    aplicarSueno(b, res);
    return { sim: b, pf };
  } catch (err) {
    mA.durmiendo = false;
    mA.restore(parseCiudadesBlob(antes));
    throw err;
  }
}

/** Lo que hizo dormida, aplicado al despertar: comida y piedra, muertes, nacimientos, cavar y bancales. */
export function aplicarSueno(b: Sim, res: Resumen): void {
  const m = ciudadesOf(b)!;
  const c = m.entry(m.actual)!;
  const rng = new Rng(c.seed, `ciudad:${c.id}`);
  rng.setState(c.rng);
  const o = res.obras;
  const firstCard = b.nextCardId;
  b.stock.food = comidaDe(res);
  b.stock.stone = piedraDe(res);
  const pe = b.people instanceof People ? b.people : null;
  const ag = b.agents;
  const vivos = (): number[] => {
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) out.push(a);
    return out;
  };
  const partes: string[] = [];
  // Muertes: los más viejos primero (a igual edad, el de id menor); las de hambre, después.
  let muertos = 0, hambre = 0;
  if (pe && pe.killHook) {
    for (const [n, cause] of [[o.muer, "vejez"], [o.hambre, "hambre"]] as const)
      for (let k = 0; k < n; k++) {
        const vs = vivos();
        if (vs.length <= 1) break;
        vs.sort((x, y) => pe.ageOf(ag.nameId[y]) - pe.ageOf(ag.nameId[x]) || x - y);
        pe.killHook(vs[0], cause, cause === "hambre" ? "Mientras nadie miraba la ciudad, la comida se acabó." : undefined);
        if (cause === "vejez") muertos++;
        else hambre++;
      }
  }
  // Nacimientos: una mujer adulta con pareja viva, elegida con el azar de la ciudad; sin ninguna, nadie nace.
  let nacidos = 0;
  if (pe && o.nac > 0) {
    const give = (pe as unknown as { giveBirth(m: number, f: number, ma: number, r: Rng): void }).giveBirth.bind(pe);
    for (let k = 0; k < o.nac; k++) {
      const madres = vivos().filter((a) => {
        const p = ag.nameId[a];
        const age = pe.ageOf(p);
        return pe.sex[p] === 0 && age >= ADULT_AGE && age <= 60 && pe.pregUntil[p] === 0 && pe.livingPartner(p) >= 0;
      });
      if (madres.length === 0) break;
      const ma = madres[rng.int(madres.length)];
      const mp = ag.nameId[ma];
      const before = pe.count;
      give(mp, pe.livingPartner(mp), ma, rng);
      if (pe.count > before) {
        // Nació en algún día del sueño, no hoy: así crece como corresponde.
        const span = Math.max(1, res.dias * TICKS_PER_DAY);
        pe.born[before] = Math.max(0, b.tick - rng.int(span));
        nacidos++;
      }
    }
  }
  // Obras: cavar junto a lo ya cavado (sin abrir agua) y bancales junto a los que hay.
  const cav = cavarSueno(b, Math.min(o.cav, OBRAS_CAV_MAX));
  const hu = b.saber && !b.saber.unlocked("huertos") ? 0 : bancalesSueno(b, o.hu);
  if (cav > 0) partes.push(T.suenoCavo(cav));
  if (hu > 0) partes.push(T.suenoHuertos(hu));
  if (nacidos > 0) partes.push(T.suenoNacio(nacidos));
  if (muertos > 0) partes.push(T.suenoMurio(muertos));
  if (hambre > 0) partes.push(T.suenoHambre(hambre));
  c.rng = [...rng.s];
  // Una sola carta para el despertar: las de cada muerte y nacimiento de recién no se muestran (quedan en la crónica).
  // Las informativas de antes de dormirse ya no dicen nada de hoy; las que esperaban respuesta se resuelven solas con
  // su opción prudente, como siempre.
  b.cards = b.cards.filter((k) => k.id < firstCard && k.options.length > 0);
  const frase = partesFrase(partes);
  b.addCard({
    title: T.suenoTitulo(c.nombre),
    text: partes.length ? T.suenoTexto(res.dias, frase) : T.suenoNada(res.dias),
    options: [],
    gravity: hambre > 0 ? "mala" : "buena",
    cause: T.suenoPorque,
  });
  if (partes.length) b.cronica?.record({ t: b.tick, k: HechoTipo.Otro, i: 2, x: T.cronicaSueno(c.nombre, frase) });
  for (const f of b.settleHooks) f();
}

/** ¿Hay agua junto a la casilla (6 vecinas)? Las obras de sueño nunca cavan hacia el agua (cimiento 13b). */
function junto(b: Sim, i: number, t: Tile): boolean {
  const m = b.map;
  const n = m.w * m.h;
  const x = i % m.w, y = Math.floor(i / m.w) % m.h, z = Math.floor(i / n);
  return (
    (x > 0 && m.tiles[i - 1] === t) || (x < m.w - 1 && m.tiles[i + 1] === t) || (y > 0 && m.tiles[i - m.w] === t) ||
    (y < m.h - 1 && m.tiles[i + m.w] === t) || (z > 0 && m.tiles[i - n] === t) || (z < m.d - 1 && m.tiles[i + n] === t)
  );
}

/** Centro de la gente (en casillas), para crecer desde ahí. */
function centro(b: Sim): { x: number; y: number } {
  const ag = b.agents;
  const m = b.map;
  let sx = 0, sy = 0, n = 0;
  for (let a = 0; a < ag.count; a++) {
    if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
    sx += ag.pos[a] % m.w;
    sy += Math.floor(ag.pos[a] / m.w) % m.h;
    n++;
  }
  return n ? { x: Math.round(sx / n), y: Math.round(sy / n) } : { x: m.w >> 1, y: m.h >> 1 };
}

/**
 * Cava `n` casillas de roca o tierra con reglas fijas: desde el borde de lo ya cavado bajo tierra (o en la
 * superficie si no hay nada abajo), primero lo más cerca de la gente, creciendo como una mancha; sin marcas del
 * jugador encima y sin agua al lado. Devuelve cuántas cavó.
 */
function cavarSueno(b: Sim, n: number): number {
  if (n <= 0) return 0;
  const m = b.map;
  const area = m.w * m.h;
  const c = centro(b);
  const dig = (i: number) => {
    const t = m.tiles[i];
    return (t === Tile.Rock || t === Tile.Soil) && m.marks[i] === Mark.None && !junto(b, i, Tile.Water);
  };
  const open = (i: number) => !TILE_INFO[m.tiles[i]].solid;
  const cand: number[] = [];
  for (let i = area; i < m.size; i++) {
    if (!dig(i)) continue;
    const x = i % m.w, y = Math.floor(i / m.w) % m.h;
    if ((x > 0 && open(i - 1)) || (x < m.w - 1 && open(i + 1)) || (y > 0 && open(i - m.w)) || (y < m.h - 1 && open(i + m.w))) cand.push(i);
  }
  const dist = (i: number) => Math.abs((i % m.w) - c.x) + Math.abs((Math.floor(i / m.w) % m.h) - c.y);
  cand.sort((p, q) => dist(p) - dist(q) || p - q);
  let done = 0;
  const queue = cand;
  for (let k = 0; k < queue.length && done < n; k++) {
    const i = queue[k];
    if (!dig(i)) continue;
    const mat = m.mats[i];
    m.setTile(i, Tile.Open);
    if (mat < b.mined.length && MATERIAL_DEFS[mat]?.kind !== "cubierta") b.mined[mat]++;
    done++;
    const x = i % m.w, y = Math.floor(i / m.w) % m.h;
    for (const j of [x > 0 ? i - 1 : -1, x < m.w - 1 ? i + 1 : -1, y > 0 ? i - m.w : -1, y < m.h - 1 ? i + m.w : -1]) if (j >= 0 && dig(j)) queue.push(j);
  }
  return done;
}

/** Pone `n` bancales en suelo libre junto a los que ya hay (mismo nivel), lo más cerca de la gente primero. */
function bancalesSueno(b: Sim, n: number): number {
  if (n <= 0) return 0;
  const m = b.map;
  const c = centro(b);
  const cand: number[] = [];
  for (let i = 0; i < m.size; i++) {
    if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None) continue;
    if (junto(b, i, Tile.Farm)) cand.push(i);
  }
  const dist = (i: number) => Math.abs((i % m.w) - c.x) + Math.abs((Math.floor(i / m.w) % m.h) - c.y);
  cand.sort((p, q) => dist(p) - dist(q) || p - q);
  let done = 0;
  for (const i of cand) {
    if (done >= n) break;
    if (m.tiles[i] !== Tile.Open) continue;
    m.setTile(i, Tile.Farm);
    done++;
  }
  return done;
}

/** Orden del jugador de la 7b (tipo "ciudad"). */
export type CiudadCommand = Extract<Command, { type: "ciudad" }>;
