/**
 * Mundo de la partida (fase 4): el mundo generado, el lugar elegido y los clanes vecinos como poblaciones
 * resumidas (cohortes N2: niños, adultos y ancianos por clan), que se simulan una vez por estación.
 * De ellos salen los migrantes (origen real: apellido y cultura) y los visitantes (comerciantes y viajeros
 * que acampan unos días en la ladera, con una carta y algo que ofrecer).
 *
 *   generateWorld(seed)              el mundo (gen.ts); siteAt / evaluateSite / suggestSites (eval.ts)
 *   installWorld(sim, choice?)       lo llama registerSystems. Sin mundo (pruebas, partidas viejas) no hace nada:
 *                                    el juego sigue con DEFAULT_SITE y los apellidos de siempre.
 *   worldOf(sim) / worldViewOf(sim)  módulo y vista para la interfaz
 *   arrivalOrigin(sim, n)            clan de origen de n recién llegados (lo usan los efectos de llegada)
 *
 * Sistema "mundo" (cada día, tick % 1200 = 613): partidas de visitantes; al empezar la estación, la
 * simulación de los clanes y la próxima visita. Azar solo de sim.stream("mundo") y "mundo:llegadas".
 * Bloque de guardado "mundo" (JSON): semilla, celda, versión del generador y el estado que cambia.
 * El mapa del mundo no se guarda: se rehace de la semilla (determinista, < 50 ms).
 */
import { HechoTipo } from "../cronica/api";
import type { Sim } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { generateWorld, WORLD_GEN_VERSION, WORLD_NAMING, WORLD_W as WORLD_W_DEFAULT, WORLD_H as WORLD_H_DEFAULT, type World, type ClanDef } from "./gen";
import { LoadError } from "../save";
import { VISIT_RANGE, cellDistance, evaluateSite, siteAt, suggestSites, type SiteEval, type SiteSuggestion } from "./eval";
import type { SiteParams } from "./site";
import {
  BIOMA_LABEL,
  relacionLabel,
  VISITA_COMERCIO,
  VISITA_VIAJERO,
  NOTICIAS,
  VISITA_SE_VAN,
  CLAN_DISPERSO,
} from "../../content/mundo";
import { VALUES, NUM_VALUES } from "../people/data";

export { generateWorld, biomeOf, WORLD_W, WORLD_H, WORLD_GEN_VERSION, WORLD_NAMING, Water, type World, type ClanDef, type Region, type River } from "./gen";
export { siteAt, evaluateSite, suggestSites, canSettle, aspectLevels, dangerAt, clansNear, cellDistance, type SiteEval, type SiteSuggestion, type AspectNote } from "./eval";
export { Biome, Geology, DEFAULT_SITE, type SiteParams } from "./site";

export const WORLD_BLOB = "mundo";
const WORLD_FORMAT = 1;
const WORLD_PERIOD = TICKS_PER_DAY;
const WORLD_OFFSET = TICKS_PER_DAY - 613;

/** Recursos que se cambian con los comerciantes. */
const RES = ["food", "stone", "ore"] as const;
const RES_LABEL = (k: number, n: number) => `${n} ${["🍄", "🪨", "⛏️"][k]}`;
const TRADER = 0;
const TRAVELER = 1;
/** Comida que cuesta convidar a los viajeros. */
const TRAVELER_MEAL = 4;
/** Probabilidad (%) de una visita por estación sin invierno. */
const VISIT_CHANCE = 65;

/** La elección del jugador: el mundo y la celda. */
export interface WorldChoice {
  world: World;
  x: number;
  y: number;
}

/** Visitantes acampados en la ladera. */
export interface Visitor {
  /** Clan. */
  c: number;
  /** 0 comerciantes, 1 viajeros. */
  k: number;
  /** Cuántos son. */
  n: number;
  /** Tick de llegada y de partida. */
  a: number;
  l: number;
  /** Id de su carta (−1 si ya se respondió). */
  card: number;
  /** Oferta de los comerciantes: [recurso que dan, cantidad, recurso que piden, cantidad]. */
  o: [number, number, number, number];
}

/**
 * Fase 7c (src/core/comercio): el comercio toma las visitas de comerciantes (carta de trato con tres propuestas) y la
 * cuenta de favores de cada clan. Sin él, la oferta fija de la fase 4.
 */
export interface TratoHook {
  /** Llegan comerciantes: devuelve el id de su carta. */
  llegan(v: Visitor, clan: ClanDef, stay: number, region: string): number;
  /** Respuesta a una carta; false si no es una carta de trato. */
  choose(card: number, option: number): boolean;
  seVan(v: Visitor): void;
  /** La cuenta de favores en palabras (ficha del clan). */
  cuentaDe(c: number): string;
  /** Fase 7c, tramo 1: lo que aprecian, tabúes sabidos, agravios y si el trato es mudo (ficha del clan). */
  fichaDe?(c: number): { aprecian: string[]; tabues: string[]; agravios: string[]; mudo: boolean };
  /** Fase 7c, tramo 2 (comercio/caravana.ts): ¿se puede mandar una caravana a tratar con el clan? (botón de su ficha). */
  /** Null: sin botón (un clan caído cuyas ruinas no se visitan). `ruinas`: van a las ruinas de un clan caído. */
  irDe?(c: number): { ok: boolean; causa: string; ruinas?: boolean } | null;
  /** Fase 7c, tramo 2: las rutas que se aprendieron y las caravanas propias en camino (mapa del mundo). */
  rutas?(): RutasView;
}

/** Fase 7c, tramo 2: lo que el mapa del mundo dibuja de las caravanas propias. Celdas del mundo. */
export interface RutasView {
  rutas: { x0: number; y0: number; x1: number; y1: number; viajes: number; camino: boolean; peligrosa: boolean; linea: string }[];
  caravanas: { x: number; y: number; linea: string }[];
}

/**
 * Fase 8 (src/core/exterior): lo que el mapa del mundo dibuja de lo que pasa fuera: los rumores (marca tenue en la celda
 * del hecho, con su línea) y las huestes (estandarte en la última celda sabida). Celdas del mundo.
 */
export interface ExteriorView {
  dificultad: { id: string; nombre: string; icono: string };
  rumores: { k: number; icono: string; x: number; y: number; f: number; dias: number; linea: string }[];
  huestes: { x: number; y: number; n: number; vista: boolean; linea: string }[];
}

export class WorldModule {
  /** Fase 7c: el comercio, si está instalado. */
  trato: TratoHook | null = null;
  /** Fase 8: el mundo exterior, si está instalado (rumores y huestes para el mapa). */
  exterior: { vista(): ExteriorView } | null = null;
  /** Sequías, parte 3: clanes de los que no vienen llegadas (están secos). Sin guardar; lo pone `enlazarSequia`. */
  origenVeda: ((c: number) => boolean) | null = null;
  /** Fase 9, tramo 9d (src/core/campana): huestes del mundo, los que marchan y rutas cortadas. */
  campana: { vista(): import("../campana").CampanaView } | null = null;
  /**
   * Ciudades vecinas, parte 1 (src/core/vecinos): la gente que de verdad sostiene la tierra de un clan hoy (su era y la
   * tierra cansada). Sin guardar; lo pone `installVecinos`. Sin él, la capacidad de la semilla (lo de siempre).
   */
  capacidadHook: ((c: number) => number) | null = null;
  /** Ciudades vecinas, parte 1: lo que la ficha del clan sabe de su ciudad (era, estado, hitos). Sin guardar. */
  ciudadHook: ((c: number) => import("../vecinos").CiudadView | null) | null = null;
  /** Cohortes N2: por clan, [niños, adultos, ancianos]. */
  readonly pop: Int32Array;
  /** Relación de cada clan con la colonia (−100..100). */
  readonly relation: Int16Array;
  /** Migrantes que cada clan mandó a la colonia. */
  readonly migrants: Int32Array;
  /** Tratos hechos con cada clan. */
  readonly trades: Int32Array;
  /** 1 si el clan se dispersó. */
  readonly gone: Uint8Array;
  visitors: Visitor[] = [];
  /** D6 (caos/sorpresas.ts): llegó una visita (comerciantes o viajeros), ya en `visitors`. Null: nada más. */
  llegaHook: ((v: Visitor) => void) | null = null;
  /** Tick de la próxima visita, o −1. */
  nextVisit = -1;

  constructor(
    readonly sim: Sim,
    readonly world: World,
    readonly x: number,
    readonly y: number,
  ) {
    const n = world.clans.length;
    this.pop = new Int32Array(n * 3);
    this.relation = new Int16Array(n);
    this.migrants = new Int32Array(n);
    this.trades = new Int32Array(n);
    this.gone = new Uint8Array(n);
  }

  /** Estado inicial: poblaciones del mundo y relación según cercanía de cultura y distancia. */
  init(): void {
    const culture = (this.sim.people as unknown as { culture?: Int8Array } | null)?.culture;
    for (const c of this.world.clans) {
      for (let b = 0; b < 3; b++) this.pop[c.id * 3 + b] = c.pop[b];
      this.relation[c.id] = baseRelation(c, culture, this.distance(c));
    }
  }

  distance(c: ClanDef): number {
    return cellDistance(c.x, c.y, this.x, this.y);
  }

  total(c: number): number {
    return this.pop[c * 3] + this.pop[c * 3 + 1] + this.pop[c * 3 + 2];
  }

  /** Cuánta gente sostiene hoy la tierra del clan `c` (ciudades vecinas: su era y la tierra cansada). */
  capacidad(c: number): number {
    return this.capacidadHook ? this.capacidadHook(c) : this.world.clans[c].capacity;
  }

  /**
   * Ciudades vecinas, parte 1: quita `pct` % de cada cohorte del clan (hambre, gente que se va), hacia abajo y sin azar.
   * Devuelve cuántos. Quien mueve gente de un clan pasa por aquí, `quitarGente` o `mudarGente`, no escribe `pop`.
   */
  quitarPct(c: number, pct: number): number {
    let n = 0;
    for (let b = 0; b < 3; b++) {
      const i = c * 3 + b;
      const k = Math.floor((this.pop[i] * pct) / 100);
      this.pop[i] -= k;
      n += k;
    }
    return n;
  }

  /** Quita hasta [niños, adultos, ancianos] del clan; devuelve lo que de verdad salió. */
  quitarGente(c: number, n: readonly [number, number, number]): [number, number, number] {
    const out: [number, number, number] = [0, 0, 0];
    for (let b = 0; b < 3; b++) {
      const i = c * 3 + b;
      out[b] = Math.max(0, Math.min(this.pop[i], n[b] | 0));
      this.pop[i] -= out[b];
    }
    return out;
  }

  /** Ciudades vecinas, parte 3: llegan [niños, adultos, ancianos] al clan `c` (los que huyeron de otro). */
  darGente(c: number, n: readonly [number, number, number]): void {
    for (let b = 0; b < 3; b++) this.pop[c * 3 + b] += Math.max(0, n[b] | 0);
  }

  /** Todos los del clan `de` se van con el clan `a` (cohorte por cohorte). Devuelve cuántos. */
  mudarGente(de: number, a: number): number {
    let n = 0;
    for (let b = 0; b < 3; b++) {
      n += this.pop[de * 3 + b];
      this.pop[a * 3 + b] += this.pop[de * 3 + b];
      this.pop[de * 3 + b] = 0;
    }
    return n;
  }

  /** El clan deja su lugar (se fue toda su gente): queda como ruina en el mapa. Sin carta ni crónica: las pone quien llama. */
  dejarClan(c: number): void {
    this.gone[c] = 1;
  }

  regionName(x: number, y: number): string {
    return this.world.regions[this.world.region[y * this.world.w + x]]?.name ?? "tierras lejanas";
  }

  /** El lugar de la colonia como SiteParams. */
  site(): SiteParams {
    return siteAt(this.world, this.x, this.y);
  }

  // --- Simulación de los clanes (una vez por estación, barata: 3 cohortes por clan) ---

  runSeason(): void {
    const r = this.sim.stream("mundo");
    const culture = (this.sim.people as unknown as { culture?: Int8Array } | null)?.culture;
    // Paso proporcional con redondeo al azar: n·p/100 personas, en enteros.
    const part = (n: number, p: number) => {
      const t = n * p;
      return Math.floor(t / 100) + (r.int(100) < t % 100 ? 1 : 0);
    };
    for (const c of this.world.clans) {
      if (this.gone[c.id]) continue;
      const b = c.id * 3;
      const tot = this.total(c.id);
      const crowd = Math.floor((tot * 100) / Math.max(1, this.capacidad(c.id)));
      const birthP = crowd < 70 ? 9 : crowd < 100 ? 5 : 1;
      const births = part(this.pop[b + 1], birthP);
      const grow = part(this.pop[b], 6);
      const age = part(this.pop[b + 1], 2);
      const kidD = part(this.pop[b], crowd > 110 ? 6 : 2);
      const adultD = part(this.pop[b + 1], crowd > 110 ? 4 : 1);
      const oldD = part(this.pop[b + 2], 12);
      this.pop[b] = Math.max(0, this.pop[b] + births - grow - kidD);
      this.pop[b + 1] = Math.max(0, this.pop[b + 1] + grow - age - adultD);
      this.pop[b + 2] = Math.max(0, this.pop[b + 2] + age - oldD);
      // La relación vuelve despacio a la que dan la cultura y la distancia.
      const base = baseRelation(c, culture, this.distance(c));
      const rel = this.relation[c.id];
      if (rel > base) this.relation[c.id] = rel - 1;
      else if (rel < base) this.relation[c.id] = rel + 1;
      if (this.total(c.id) < 8) {
        this.gone[c.id] = 1;
        this.sim.say(CLAN_DISPERSO(c.name));
        this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: "clan_disperso", x: CLAN_DISPERSO(c.name).replace(/^Llega la noticia: /, "Llegó la noticia: ") });
      }
    }
  }

  /** Programa la visita de la estación (sin visitas en invierno ni en la primera estación). */
  planVisit(): void {
    const r = this.sim.stream("mundo");
    const season = Math.floor(this.sim.tick / TICKS_PER_SEASON) % 4;
    this.nextVisit = -1;
    if (season === 3 || this.sim.tick < TICKS_PER_SEASON) return;
    if (r.int(100) >= VISIT_CHANCE) return;
    this.nextVisit = this.sim.tick + (2 + r.int(9)) * TICKS_PER_DAY;
  }

  /** Clan que manda la visita: cerca, vivo y no enemistado; más probable si es amigo y está cerca. */
  private pickVisitor(): ClanDef | null {
    const r = this.sim.stream("mundo");
    let sum = 0;
    const w: number[] = [];
    for (const c of this.world.clans) {
      const d = this.distance(c);
      const ok = !this.gone[c.id] && d <= VISIT_RANGE && this.relation[c.id] >= -30 && this.pop[c.id * 3 + 1] >= 10;
      const v = ok ? (VISIT_RANGE + 6 - d) * (this.relation[c.id] + 60) : 0; // la cercanía pesa, sin acaparar
      w.push(v);
      sum += v;
    }
    if (sum <= 0) return null;
    let k = r.int(sum);
    for (const c of this.world.clans) {
      k -= w[c.id];
      if (k < 0) return c;
    }
    return null;
  }

  arrive(): void {
    const sim = this.sim;
    const clan = this.pickVisitor();
    if (!clan) return;
    const r = sim.stream("mundo");
    const dist = Math.max(1, this.distance(clan));
    const region = this.regionName(clan.x, clan.y);
    const stay = 3 + r.int(3);
    const n = 2 + r.int(3);
    const v: Visitor = { c: clan.id, k: TRAVELER, n, a: sim.tick, l: sim.tick + stay * TICKS_PER_DAY, card: -1, o: [0, 0, 0, 0] };
    const trader = r.int(100) < 65;
    const offer = trader && !this.trato ? this.makeOffer(clan) : null;
    if (trader && this.trato) {
      v.k = TRADER;
      this.visitors.push(v);
      v.card = this.trato.llegan(v, clan, stay, region);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Llegada, i: 1, s: clan.name, s2: "comerciantes", n: v.n });
      this.llegaHook?.(v);
      return;
    } else if (offer) {
      v.k = TRADER;
      v.o = offer;
      const dan = RES_LABEL(offer[0], offer[1]);
      const piden = RES_LABEL(offer[2], offer[3]);
      v.card = sim.addCard({
        title: VISITA_COMERCIO.titulo(clan.name),
        text: VISITA_COMERCIO.texto(n, clan.name, region, stay, dan, piden),
        options: VISITA_COMERCIO.opciones(dan, piden),
        gravity: "buena",
        cause: VISITA_COMERCIO.causa(clan.name, dist, relacionLabel(this.relation[clan.id])),
        source: "mundo:comerciantes",
      });
    } else {
      v.n = 1 + r.int(2);
      v.card = sim.addCard({
        title: VISITA_VIAJERO.titulo(clan.name),
        text: `${VISITA_VIAJERO.texto(v.n, clan.name, region, stay)} ${this.news(clan.id)}`,
        options: VISITA_VIAJERO.opciones(TRAVELER_MEAL),
        gravity: "buena",
        cause: VISITA_VIAJERO.causa(clan.name, dist),
        source: "mundo:viajeros",
      });
    }
    this.visitors.push(v);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Llegada, i: 1, s: clan.name, s2: v.k === TRADER ? "comerciantes" : "viajeros", n: v.n });
    this.llegaHook?.(v);
  }

  /**
   * Oferta de los comerciantes según lo que le falta a la colonia: con poca comida traen comida y piden mineral o
   * piedra; con comida de sobra traen piedra y piden comida. Mejor trato con los clanes amigos. Null si no hay
   * con qué pagar.
   */
  private makeOffer(clan: ClanDef): [number, number, number, number] | null {
    const r = this.sim.stream("mundo");
    const st = this.sim.stock;
    const heads = Math.max(1, this.sim.agents.alive);
    const bonus = this.relation[clan.id] >= 50 ? 125 : this.relation[clan.id] >= 15 ? 110 : 100;
    if (st.food < heads * 8) {
      const give = Math.floor(((10 + r.int(10)) * bonus) / 100);
      if (st.ore >= 4) return [0, give, 2, Math.min(Math.floor(st.ore), 3 + r.int(4))];
      const want = Math.max(3, Math.floor((give * 2) / 3));
      return st.stone >= want ? [0, give, 1, want] : null;
    }
    const give = Math.floor(((8 + r.int(8)) * bonus) / 100);
    const want = Math.max(4, Math.floor((give * 3) / 4));
    return st.food - want >= heads * 6 ? [1, give, 0, want] : null;
  }

  /** Una noticia de otro clan (para la carta de los viajeros). */
  private news(from: number): string {
    const r = this.sim.stream("mundo");
    const others = this.world.clans.filter((c) => c.id !== from && !this.gone[c.id]);
    if (!others.length) return "";
    const c = others[r.int(others.length)];
    const region = this.regionName(c.x, c.y);
    const crowd = Math.floor((this.total(c.id) * 100) / Math.max(1, this.capacidad(c.id)));
    if (c.warlike && r.int(2)) return NOTICIAS.belicoso(c.name);
    if (crowd >= 95) return NOTICIAS.crece(c.name, region);
    if (crowd < 40) return NOTICIAS.mengua(c.name, region);
    return NOTICIAS.espiritu(c.name, c.spirit.name, c.spirit.epithet);
  }

  /** Respuesta a la carta de una visita (orden "choose"). */
  choose(cardId: number, option: number): void {
    if (this.trato?.choose(cardId, option)) return;
    const v = this.visitors.find((k) => k.card === cardId);
    if (!v) return;
    v.card = -1;
    const st = this.sim.stock;
    if (v.k === TRADER) {
      if (option !== 1) {
        this.relate(v.c, 1);
        return;
      }
      const [g, gn, w, wn] = v.o;
      const piden = RES_LABEL(w, wn);
      if (st[RES[w]] < wn) {
        this.sim.say(VISITA_COMERCIO.sinPaga(piden));
        return;
      }
      st[RES[w]] -= wn;
      st[RES[g]] += gn;
      this.trades[v.c]++;
      this.relate(v.c, 6);
      this.sim.say(VISITA_COMERCIO.hecho(RES_LABEL(g, gn), piden));
    } else if (option === 1 && st.food >= TRAVELER_MEAL) {
      st.food -= TRAVELER_MEAL;
      this.relate(v.c, 10);
    } else this.relate(v.c, 3);
  }

  relate(c: number, d: number): void {
    this.relation[c] = Math.max(-100, Math.min(100, this.relation[c] + d));
  }

  /** Visitantes cuya estadía terminó: se van (con una línea en el registro). */
  departures(): void {
    if (!this.visitors.length) return;
    const t = this.sim.tick;
    const keep: Visitor[] = [];
    for (const v of this.visitors) {
      if (v.l > t) keep.push(v);
      else {
        this.trato?.seVan(v);
        this.sim.say(VISITA_SE_VAN(this.world.clans[v.c].name, v.k === TRADER));
        this.sim.cronica?.record({ t: t, k: HechoTipo.Partida, i: 1, s: this.world.clans[v.c].name, s2: v.k === TRADER ? "comerciantes" : "viajeros", n: v.n });
      }
    }
    this.visitors = keep;
  }

  run(): void {
    if (this.sim.tick % TICKS_PER_SEASON < TICKS_PER_DAY) {
      this.runSeason();
      this.planVisit();
    }
    if (this.nextVisit >= 0 && this.sim.tick >= this.nextVisit) {
      this.nextVisit = -1;
      this.arrive();
    }
    this.departures();
  }

  /**
   * Clan de origen de `n` recién llegados: un clan vivo, no enemistado, con adultos de sobra; más probable si
   * está cerca, lleno y es amigo. Sus adultos bajan en n y la relación sube un poco. Null si no hay ninguno.
   */
  origin(n: number): { clan: ClanDef; surname: string; values: number[] } | null {
    const r = this.sim.stream("mundo:llegadas");
    let sum = 0;
    const w: number[] = [];
    for (const c of this.world.clans) {
      const adults = this.pop[c.id * 3 + 1];
      const ok = !this.gone[c.id] && this.relation[c.id] >= -30 && adults >= n + 5;
      const crowd = Math.floor((this.total(c.id) * 100) / Math.max(1, this.capacidad(c.id)));
      const v = ok ? Math.max(1, 30 - this.distance(c)) * (40 + crowd) * (this.relation[c.id] + 60) : 0;
      w.push(v);
      sum += v;
    }
    if (sum <= 0) return null;
    let k = r.int(sum);
    let clan: ClanDef | null = null;
    for (const c of this.world.clans) {
      k -= w[c.id];
      if (k < 0) {
        clan = c;
        break;
      }
    }
    if (!clan) return null;
    // Sequías, parte 3: de un clan seco no viene nadie a quedarse por gusto. Si la tirada cae en uno, viene del de más
    // peso que no lo está (sin azar de más: sin clanes secos la elección es la de siempre).
    if (this.origenVeda?.(clan.id)) {
      let best: ClanDef | null = null;
      for (const c of this.world.clans) if (w[c.id] > 0 && !this.origenVeda(c.id) && (!best || w[c.id] > w[best.id])) best = c;
      if (!best) return null;
      clan = best;
    }
    this.pop[clan.id * 3 + 1] -= n;
    this.migrants[clan.id] += n;
    this.relate(clan.id, 2);
    return { clan, surname: clan.name, values: clan.values };
  }

  // --- Guardado ---

  serialize(): ArrayBuffer {
    const data = {
      f: WORLD_FORMAT,
      g: this.world.version,
      seed: this.world.seed,
      w: this.world.w,
      h: this.world.h,
      x: this.x,
      y: this.y,
      names: this.world.clans.map((c) => c.name),
      ln: this.world.naming ?? 0,
      pop: Array.from(this.pop),
      rel: Array.from(this.relation),
      mig: Array.from(this.migrants),
      tr: Array.from(this.trades),
      gone: Array.from(this.gone),
      vis: this.visitors.map((v) => [v.c, v.k, v.n, v.a, v.l, v.card, ...v.o]),
      next: this.nextVisit,
      // Fase 9e: los clanes que no salen de la semilla (hijas que se fueron); solo si los hay (mismos bytes sin ellos).
      ...(extrasDe(this).length ? { extra: extrasDe(this) } : {}),
    };
    return new TextEncoder().encode(JSON.stringify(data)).buffer as ArrayBuffer;
  }
}

/** Relación de partida: cultura parecida y cercanía acercan; un clan belicoso desconfía. −60..60. */
function baseRelation(c: ClanDef, culture: Int8Array | undefined, dist: number): number {
  let r = 10;
  if (culture) {
    let diff = 0;
    for (let v = 0; v < NUM_VALUES; v++) diff += Math.abs(c.values[v] - culture[v]);
    r += 30 - Math.floor(diff / 6);
  }
  if (dist <= 4) r += 5;
  if (c.warlike) r -= 30;
  return Math.max(-60, Math.min(60, r));
}

interface WorldBlob {
  seed: number;
  w: number;
  h: number;
  x: number;
  y: number;
  g: number;
  names: string[];
  /** Cómo se nombraron los clanes (World.naming). Falta en partidas de antes de la fase 6: 0. */
  ln?: number;
  pop: number[];
  rel: number[];
  mig: number[];
  tr: number[];
  gone: number[];
  vis: number[][];
  next: number;
  /** Fase 9e: clanes sumados a los de la semilla (`sumarClan`), en orden de id. */
  extra?: ClanDef[];
}

/** Lee y valida un bloque "mundo" (lanza Error si está dañado). */
export function parseWorldBlob(buf: ArrayBuffer): WorldBlob {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as WorldBlob & { f: number };
  const int = (v: unknown) => typeof v === "number" && Number.isInteger(v);
  if (d.f !== WORLD_FORMAT) throw new Error(`mundo: formato ${d.f}`);
  if (![d.seed, d.w, d.h, d.x, d.y, d.next].every(int)) throw new Error("mundo: cabecera dañada");
  if (d.w < 8 || d.h < 8 || d.w * d.h >= 65536 || d.x < 0 || d.y < 0 || d.x >= d.w || d.y >= d.h) throw new Error("mundo: tamaño fuera de rango");
  const n = d.names?.length ?? -1;
  if (d.extra !== undefined && (!Array.isArray(d.extra) || d.extra.length > n || d.extra.some((c) => !c || !int(c.id) || !int(c.x) || !int(c.y) || !Array.isArray(c.pop) || !Array.isArray(c.values))))
    throw new Error("mundo: clanes nuevos dañados");
  if (n < 0 || d.pop?.length !== n * 3 || d.rel?.length !== n || d.mig?.length !== n || d.tr?.length !== n || d.gone?.length !== n) throw new Error("mundo: clanes dañados");
  if (d.ln !== undefined && (!int(d.ln) || d.ln < 0 || d.ln > WORLD_NAMING)) throw new Error(`mundo: nombres ${d.ln}`);
  if (!Array.isArray(d.vis) || d.vis.some((v) => !Array.isArray(v) || v.length !== 10 || !v.every(int) || v[0] < 0 || v[0] >= n)) throw new Error("mundo: visitas dañadas");
  return d;
}

const modules = new WeakMap<Sim, WorldModule>();

/** Módulo del mundo de una simulación (undefined sin mundo). */
export function worldOf(sim: Sim): WorldModule | undefined {
  return modules.get(sim);
}

/** Caché del último mundo generado (al cargar se rehace de la semilla; la interfaz suele pedir el mismo). */
let lastWorld: World | null = null;
function worldFor(seed: number, w: number, h: number, naming = WORLD_NAMING): World {
  if (lastWorld && lastWorld.seed === seed >>> 0 && lastWorld.w === w && lastWorld.h === h && lastWorld.naming === naming) return lastWorld;
  return (lastWorld = generateWorld(seed, w, h, naming));
}

/**
 * Instala el mundo. Orden de prioridad: el bloque "mundo" de una partida cargada; la elección dada; el lugar de la
 * simulación (`sim.site`, si trae `worldSeed` y la celda). Sin nada de eso, no instala nada (partidas viejas).
 * Llamar después de las personas y los eventos (lo hace registerSystems).
 */
export function installWorld(sim: Sim, choice?: WorldChoice | null): WorldModule | null {
  const blob = sim.restoreBlobs?.[WORLD_BLOB];
  let mod: WorldModule;
  if (blob) {
    const d = parseWorldBlob(blob);
    delete sim.restoreBlobs![WORLD_BLOB];
    // AUD4-06: el mundo no se guarda, se rehace de su semilla. Con otro generador saldría otro mapa con otros clanes
    // en otras celdas: mejor no cargar (la partida queda en el respaldo) que cambiarle el mundo sin avisar.
    if (d.g !== WORLD_GEN_VERSION)
      throw new LoadError("La partida es de un mundo hecho con otra versión del juego y no se puede abrir con esta.", `mundo: generador ${d.g}, este usa el ${WORLD_GEN_VERSION}`);
    // Fase 6: una partida de antes (sin `ln`) rehace su mundo con los nombres de entonces (los de sus espíritus).
    const world = worldFor(d.seed, d.w, d.h, d.ln ?? 0);
    const extra = d.extra ?? [];
    if (world.clans.length + extra.length !== d.names.length) throw new Error("mundo: los clanes no coinciden con la semilla");
    // Los nombres de los clanes son los guardados (si el contenido cambió, la partida no los renombra).
    const clans = [...world.clans, ...extra.map((c, i) => ({ ...c, id: world.clans.length + i }))].map((c, i) => ({ ...c, name: d.names[i] }));
    mod = new WorldModule(sim, { ...world, clans }, d.x, d.y);
    if (extra.length) extras.set(mod, clans.slice(world.clans.length));
    mod.pop.set(d.pop);
    mod.relation.set(d.rel);
    mod.migrants.set(d.mig);
    mod.trades.set(d.tr);
    mod.gone.set(d.gone);
    mod.visitors = d.vis.map((v) => ({ c: v[0], k: v[1], n: v[2], a: v[3], l: v[4], card: v[5], o: [v[6], v[7], v[8], v[9]] }));
    mod.nextVisit = d.next;
  } else {
    let c = choice ?? null;
    const site = (sim as unknown as { site?: SiteParams }).site;
    if (!c && site && site.worldSeed !== undefined && site.worldX >= 0 && site.worldY >= 0) {
      c = { world: worldFor(site.worldSeed, WORLD_W_DEFAULT, WORLD_H_DEFAULT), x: site.worldX, y: site.worldY };
    }
    if (!c) return null;
    mod = new WorldModule(sim, c.world, c.x, c.y);
    mod.init();
  }
  modules.set(sim, mod);
  sim.onCommand("choose", (_s, cmd) => {
    if (cmd.type === "choose") mod.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "mundo", period: WORLD_PERIOD, offset: WORLD_OFFSET, run: () => mod.run() });
  sim.saveHooks.set(WORLD_BLOB, () => mod.serialize());
  return mod;
}

/**
 * Clan de origen para `n` recién llegados (efectos llegaColono y llegaMigrantes), o null sin mundo.
 * Lo usan los efectos de eventos para dar a los migrantes el apellido y la cultura de un clan real.
 */
export function arrivalOrigin(sim: Sim, n: number): { clan: string; surname: string; values: number[] } | null {
  const o = modules.get(sim)?.origin(n);
  return o ? { clan: o.clan.name, surname: o.surname, values: o.values } : null;
}

// ---------------------------------------------------------------------------------------------
// Vistas para la interfaz (datos simples: se mandan por postMessage)
// ---------------------------------------------------------------------------------------------

export interface ClanView {
  id: number;
  name: string;
  x: number;
  y: number;
  region: string;
  biome: string;
  /** Total y cohortes (niños, adultos, ancianos). */
  population: number;
  cohorts: [number, number, number];
  /** −100..100 y en palabras ("Cordial"). Sin partida: la de partida no se conoce y vale 0. */
  relation: number;
  relationLabel: string;
  warlike: boolean;
  /** Los dos valores más marcados de su cultura, como frases ("Valora el trabajo duro"). */
  values: string[];
  /** "Veneran a Borak, la Madre de las Vetas." */
  spirit: string;
  /** Días de camino hasta la colonia (−1 sin partida). */
  distance: number;
  migrants: number;
  trades: number;
  gone: boolean;
  /** Fase 7c: la cuenta de favores en palabras ("nos deben un favor chico"), si hay comercio. */
  cuenta?: string;
  /** Fase 7c, tramo 1: lo que aprecian, sus tabúes sabidos, los agravios con su año y si el trato es mudo. */
  trato?: { aprecian: string[]; tabues: string[]; agravios: string[]; mudo: boolean };
  /** Fase 7c, tramo 2: "Ir a tratar" (si se puede y por qué no). */
  ir?: { ok: boolean; causa: string; ruinas?: boolean };
  /** Ciudades vecinas, parte 1: su era, cómo le va y lo que se cuenta de su ciudad. */
  ciudad?: import("../vecinos").CiudadView;
}

export interface WorldView {
  seed: number;
  w: number;
  h: number;
  /** Por celda (y * w + x): bioma (id de Biome), altura 0..100, agua (Water), región, río (−1 si no hay). */
  biome: Uint8Array;
  elevation: Uint8Array;
  water: Uint8Array;
  region: Int16Array;
  river: Int16Array;
  regions: { id: number; name: string; kind: string; x: number; y: number; size: number }[];
  rivers: { id: number; name: string; x: number; y: number; size: number }[];
  clans: ClanView[];
  /** Celda de la colonia (null antes de elegir). */
  colony: { x: number; y: number } | null;
  /** Visitantes acampados ahora. */
  visitors: { clan: string; kind: "comerciantes" | "viajeros"; count: number; leavesTick: number }[];
  /** Fase 7c, tramo 2: rutas y caravanas propias. */
  rutas?: RutasView;
  /** Fase 8a: lo que se sabe de la historia previa (ruinas en el mapa y la página "Lo que pasó antes"). */
  historia?: import("../historia/api").HistoriaVista | null;
  /** Fase 8: rumores, huestes y la dificultad de la partida. */
  exterior?: ExteriorView;
  /** Fase 9, tramo 9d: huestes del mundo, los que marchan, rutas cortadas, "Marchar contra ellos" y el peaje. */
  campana?: import("../campana").CampanaView;
}

function clanView(world: World, c: ClanDef, mod?: WorldModule): ClanView {
  const cohorts: [number, number, number] = mod ? [mod.pop[c.id * 3], mod.pop[c.id * 3 + 1], mod.pop[c.id * 3 + 2]] : [...c.pop];
  const rel = mod ? mod.relation[c.id] : 0;
  const top = c.values
    .map((v, i) => ({ v, i }))
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v) || a.i - b.i)
    .slice(0, 2)
    .filter((e) => Math.abs(e.v) >= 15)
    .map((e) => (e.v > 0 ? VALUES[e.i].pos : VALUES[e.i].neg));
  return {
    id: c.id,
    name: c.name,
    x: c.x,
    y: c.y,
    region: world.regions[world.region[c.y * world.w + c.x]]?.name ?? "",
    biome: BIOMA_LABEL[world.biome[c.y * world.w + c.x]],
    population: cohorts[0] + cohorts[1] + cohorts[2],
    cohorts,
    relation: rel,
    relationLabel: relacionLabel(rel),
    warlike: c.warlike,
    values: top,
    spirit: `Veneran a ${c.spirit.name}, ${c.spirit.epithet}.`,
    distance: mod ? mod.distance(c) : -1,
    migrants: mod ? mod.migrants[c.id] : 0,
    trades: mod ? mod.trades[c.id] : 0,
    gone: mod ? mod.gone[c.id] === 1 : false,
    ...(mod?.trato ? { cuenta: mod.trato.cuentaDe(c.id) } : {}),
    ...(mod?.trato?.fichaDe ? { trato: mod.trato.fichaDe(c.id) } : {}),
    ...(mod?.trato?.irDe ? ((ir) => (ir ? { ir } : {}))(mod.trato.irDe(c.id)) : {}),
    ...(mod?.ciudadHook ? ((v) => (v ? { ciudad: v } : {}))(mod.ciudadHook(c.id)) : {}),
  };
}

/** Vista del mapa del mundo para elegir lugar (sin partida) o para verlo durante la partida. */
export function worldView(world: World, mod?: WorldModule): WorldView {
  return {
    seed: world.seed,
    w: world.w,
    h: world.h,
    biome: world.biome.slice(),
    elevation: world.elevation.slice(),
    water: world.water.slice(),
    region: world.region.slice(),
    river: world.river.slice(),
    regions: world.regions.map((r) => ({ id: r.id, name: r.name, kind: r.kind, x: r.x, y: r.y, size: r.size })),
    rivers: world.rivers.filter((r) => r.name).map((r) => ({ id: r.id, name: r.name, x: r.x, y: r.y, size: r.size })),
    clans: world.clans.map((c) => clanView(world, c, mod)),
    colony: mod ? { x: mod.x, y: mod.y } : null,
    visitors: mod
      ? mod.visitors.map((v) => ({ clan: world.clans[v.c].name, kind: v.k === TRADER ? "comerciantes" : "viajeros", count: v.n, leavesTick: v.l }))
      : [],
    ...(mod?.trato?.rutas ? { rutas: mod.trato.rutas() } : {}),
    ...(mod?.exterior ? { exterior: mod.exterior.vista() } : {}),
    ...(mod?.campana ? { campana: mod.campana.vista() } : {}),
  };
}

/** Vista del mundo de la partida (null sin mundo). */
export function worldViewOf(sim: Sim): WorldView | null {
  const mod = modules.get(sim);
  return mod ? worldView(mod.world, mod) : null;
}

/** Evaluación de una celda del mundo de la partida (o null sin mundo). */
export function evaluateCellOf(sim: Sim, x: number, y: number): SiteEval | null {
  const mod = modules.get(sim);
  return mod ? evaluateSite(mod.world, x, y) : null;
}

/** Atajo para la pantalla de elegir lugar: mundo, vista, tres sugerencias. */
export function newWorldChoice(seed: number): { world: World; view: WorldView; suggestions: SiteSuggestion[] } {
  const world = worldFor(seed, WORLD_W_DEFAULT, WORLD_H_DEFAULT);
  return { world, view: worldView(world), suggestions: suggestSites(world) };
}


// ─── Fase 9, tramo 9e: un clan que no sale de la semilla (una hija que se fue) ─────────────────────────────────────

/** Los clanes sumados con `sumarClan` (viajan en el bloque "mundo" como `extra`; sin ellos el bloque es el de antes). */
const extras = new WeakMap<WorldModule, ClanDef[]>();

export function extrasDe(mod: WorldModule): readonly ClanDef[] {
  return extras.get(mod) ?? [];
}

/**
 * Suma un clan N2 al mundo de la partida (una hija que se va, regla 14 de la fase 9): queda al final de
 * `world.clans` con id = el largo de antes, con su población en las cohortes y su relación con la colonia. El mundo
 * de la semilla no cambia (se copia: `World` puede ser el que la pantalla tiene en caché) y los arreglos por clan
 * crecen en uno. Quien guarda algo por clan en arreglos de largo fijo tiene que crecer después (el comercio:
 * `crecerClanesComercio`). Devuelve el id del clan nuevo.
 */
export function sumarClan(mod: WorldModule, def: Omit<ClanDef, "id">, o: { relacion: number }): number {
  const id = mod.world.clans.length;
  const cl: ClanDef = { ...def, id, values: [...def.values], pop: [def.pop[0], def.pop[1], def.pop[2]], spirit: { ...def.spirit } };
  const crece = <T extends Int32Array | Int16Array | Uint8Array>(a: T, k: number): T => {
    const b = new (a.constructor as { new (n: number): T })(a.length + k);
    b.set(a);
    return b;
  };
  const w = mod as unknown as { world: World; pop: Int32Array; relation: Int16Array; migrants: Int32Array; trades: Int32Array; gone: Uint8Array };
  w.world = { ...mod.world, clans: [...mod.world.clans, cl] };
  w.pop = crece(mod.pop, 3);
  w.relation = crece(mod.relation, 1);
  w.migrants = crece(mod.migrants, 1);
  w.trades = crece(mod.trades, 1);
  w.gone = crece(mod.gone, 1);
  for (let b = 0; b < 3; b++) w.pop[id * 3 + b] = Math.max(0, cl.pop[b] | 0);
  w.relation[id] = Math.max(-100, Math.min(100, o.relacion | 0));
  extras.set(mod, [...extrasDe(mod), cl]);
  return id;
}
