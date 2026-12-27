/**
 * Fase 9, tramo 9d: la guerra en el mundo y los que marchan (docs/diseno.md, "Fase 9: guerra y diplomacia", reglas 11
 * a 13; ficha "9d · La guerra en el mapa del mundo"; decisión "Fase 9, tramo 9d" en docs/decisiones.md).
 *
 *  - LOS QUE MARCHAN (regla 11): con un clan en guerra con nosotros (lo dice 9a por `GuerraEnlace`), el jugador toca
 *    "Marchar contra ellos" con un objetivo (cobrar, escarmentar, liberar; socorrer sale de un pedido de ayuda). La
 *    colonia propone quiénes van (los que tienen armas y más Combate; nunca el único que sabe algo, quien cría solo a
 *    un niño chico, una embarazada, alguien en crisis ni la Voz; la carta dice por qué no va cada uno) y la comida. Es
 *    la caravana de la 7b/7c (una celda por día, riesgo por celda de `riesgoCelda`) con gente armada: salen del mapa,
 *    chocan allá con el choque resumido y vuelven con lo conseguido, sus heridos y sus muertos con nombre.
 *  - EL CHOQUE RESUMIDO (regla 12, `resumido.ts`): la fórmula del contrato (`resolverResumido`) por grupos: los clanes
 *    por sus cohortes N2, la ciudad dormida por su resumen; los nuestros, con nombre. La herida de muerte avisa con su
 *    carta y de 6 a 24 horas antes de que se sepa (regla 10); si vive o muere lo decide la enfermería
 *    (`st.enfermeria.desenlace`, contrato EZ0): hasta que esté la E3, nadie muere de una herida de guerra en ninguna
 *    dificultad (vuelven heridos, con su marca y su carta).
 *  - LA GUERRA EN EL MUNDO (regla 13): cada guerra entre clanes del exterior (8c) saca su hueste, que marcha una celda
 *    por día de un clan al otro y se ve en el mapa del mundo (si se sabe de la guerra o pasa cerca): corta las rutas
 *    por donde pasa (suma peligro a las caravanas, con la causa "una hueste de los Rok"), choca con el otro clan
 *    (choque resumido, bajas en sus cohortes), asedia nuestras ciudades dormidas que tiene al lado si nos mira mal
 *    (`asedioDormida`), y si va contra un aliado nuestro (del círculo), este pide ayuda: gente, comida o nada (negarse
 *    es un agravio). Peaje de guerra: la hueste que cruza un camino nuestro paga (si el jugador lo pide) o, si es de un
 *    clan en guerra con nosotros, tiene que rodear.
 *
 * Da `CampanaHook` (`enviar`, `enCamino`, `asedioDormida`) en `ganchosDe(sim).campana`. Lee de 9a solo `GuerraEnlace`
 * (lo pone 9a en `campanaOf(sim).enlace`; sin él no hay guerras con nosotros y nadie marcha, salvo a socorrer).
 *
 * Determinismo: azar solo de `sim.stream("campana")`, pedido solo cuando hay una hueste, un choque o una herida (una
 * partida sin guerras no lo crea). Bloque "campana" (JSON, FORMAT 1). Una partida vieja sin bloque empieza sin huestes.
 * Costo (cimiento 7): un sistema por día; cada hueste y cada marcha es una cuenta por día y el choque, de 2 a 8 lances
 * por grupos (sin caminos ni recorridos del mapa). Medido en `campana.test.ts`.
 */
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { worldOf, type WorldModule } from "../world";
import { cellDistance } from "../world/eval";
import { celdaDelDia, peligroExtra, riesgoCelda } from "../ciudades/caravanas";
import { ciudadesOf } from "../ciudades";
import { exteriorOf, type Exterior } from "../exterior";
import { caravanasOf } from "../comercio/caravana";
import { comercioOf } from "../comercio";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { erasOf } from "../eras";
import { eraDeClan } from "../vecinos";
import { eraNuestra, eraTope, kitsBatalla } from "../batalla/eras";
import { saberOf } from "../saber";
import { sociedadOf } from "../sociedad";
import { People } from "../people";
import { ADULT_AGE } from "../people/life";
import { kill } from "../systems/needs";
import { releaseJob } from "../systems/jobs";
import type { SystemsState } from "../systems/state";
import { DIRECTOR_PRESETS } from "../../content/director";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { Clase } from "../../content/exterior";
import { CAMINO_DESDE } from "../../content/caravanas";
import { listaNombres } from "../../content/ciudades";
import { dificultadDe, type DificultadId } from "../../content/dificultad";
import {
  CAMPANA_BLOB,
  FLUJO_CAMPANA,
  TICKS_POR_HORA,
  ganchosDe,
  defensaDe,
  type BandoId,
  type Bienes,
  type CampanaHook,
  type ChoqueResultado,
  type GrupoResumido,
  type Luchador,
  type Marcha,
  type Objetivo,
} from "../guerra/api";
import {
  COMBATE,
  botinPor,
  chocar,
  conAliados,
  contar,
  defensores,
  fuerzaDe,
  grupoClan,
  grupoDormida,
  hueste,
  lugarAbierto,
  lugarDormida,
  luchadorDe,
} from "./resumido";
import { guerraOf, type Relaciones } from "../guerra";
import { entradaDe } from "../vecinos/visita";
import { aplicarHuella, type HuellaDeGuerra } from "../vecinos/huella";
import { Tile } from "../map";
import { animoLado, Est } from "../batalla/motor";
import type { BatallaVista } from "../protocol";
import { iniciarAsalto, mapaAsalto, pasoAsalto, muertosDeEllos, type Asalto, type MapaAsalto, type FinAsalto } from "../batalla/afuera";
import { ordenar, vistaEscuadras, vistaEllos, type OrdenBatalla } from "../batalla/escuadras";
import { ASALTO_TX, ASALTO_BOTIN } from "../../content/asalto";
import {
  CAMPANA,
  campanaDif,
  espera,
  OBJETIVO_TEXTO,
  NO_VA,
  MARCHA,
  HUESTE_MUNDO,
  ASEDIO,
  AYUDA_ALIADO,
  listaCampana,
  type CampanaDif,
} from "../../content/campana";

const FORMAT = 1;
const PERIOD = TICKS_PER_DAY;
/** Corre después de las caravanas (611) y del exterior (607): ve las guerras del día. */
const OFFSET = TICKS_PER_DAY - 601;
/** Parte 5: el id de la batalla de un asalto (lejos de los de la defensa en casa, h·4096 + n) y cuánto ven los nuestros. */
const ASALTO_ID = 1 << 24;
const ASALTO_VISTA = 16;
const TEXTO_MAX = 230;
const CAUSA_MAX = 120;

/**
 * Lo que 9a publica de sus guerras para que 9d sepa con quién estamos en guerra (9a lo pone en `campanaOf(sim).enlace`).
 * Todo opcional salvo `guerraCon`. Sin enlace, no hay guerra con nosotros: solo se marcha a socorrer.
 */
export interface GuerraEnlace {
  /** Id de la guerra abierta entre la colonia y el bando (−1 si no hay). */
  guerraCon(b: BandoId): number;
  /** Los nuestros que tiene ese bando (cautivos o prenda), para "liberar". */
  cautivos?(guerra: number): number[];
  /** Vuelven los liberados (9a los devuelve a casa). */
  liberados?(guerra: number, personas: number[]): void;
  /** Lo que piden nuestros términos (para "cobrar"; claves de bienes del comercio: "piedra", "mineral"). */
  cobro?(guerra: number): Bienes | null;
  /** Un choque resumido de esta guerra (peso, hechos, crónica de la guerra). */
  registrarChoque?(guerra: number, res: ChoqueResultado, de: BandoId, contra: BandoId): void;
}

/** Una marcha propia (los que marchan). e: 0 ida, 1 allá (esperan al enemigo: socorrer), 2 vuelta. */
export interface MarchaP {
  id: number;
  guerra: number;
  /** Contra quién: "clan" (id de clan) o "hija" (id de ciudad). */
  ck: "clan" | "hija";
  c: number;
  objetivo: Objetivo;
  /** Ciudad de donde salen y su celda; destino. */
  o: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
  dias: number;
  sale: number;
  e: 0 | 1 | 2;
  /** Tick en que empezó la vuelta (−1 todavía no). */
  tv: number;
  /** Días andados del tramo actual (ida o vuelta). */
  hecho: number;
  gente: number[];
  nombres: string[];
  /** Cómo pelean (se mide al salir, con lo que llevan). */
  lu: Luchador[];
  comida: number;
  /** Heridos: [persona, 1 si grave, 1 si le queda secuela]. */
  heridos: [number, number, number][];
  /** Heridos de muerte que esperan: [persona, tick en que se sabe, tick del golpe, qué lo hirió]. */
  graves: [number, number, number, string][];
  /** Muertos con lo que los mató. */
  muertos: [number, string][];
  percances: string[];
  /** El choque: quién cedió (0 nadie, 1 ellos, 2 nosotros), lances y la causa. */
  ch: [number, number, string] | null;
  /** Asalto a cabos: `comida` solo si el asalto sacó de su despensa (sin ella, el botín de siempre). */
  botin: { piedra: number; mineral: number; comida?: number };
  liberados: number[];
  /** Asalto a cabos: cautivos de ellos que vienen con la marcha (llegan a la defensa al volver) y la prenda suya (1). */
  cv?: number;
  pr?: 1;
  /** Socorrer: el aliado y la hueste del mundo que esperan. */
  aliado: number;
  host: number;
  /**
   * La guerra, parte 5: el asalto a su ciudad, mientras dura (ver batalla/afuera.ts). Sin él (casi siempre, y en toda
   * partida de antes) la marcha choca resumida como siempre; el bloque sigue en FORMAT 1.
   */
  as?: Asalto;
  /** Parte 5: llegaron y el asalto empieza en el tick siguiente (levantar su ciudad no va en el paso del día). */
  ap?: 1;
}

/** Una hueste de una guerra entre clanes (regla 13). e: 0 se junta, 1 marcha, 2 vuelve, 3 terminó. */
export interface HuesteMundo {
  id: number;
  /** Hecho de guerra del exterior. */
  h: number;
  a: number;
  b: number;
  n: number;
  ox: number;
  oy: number;
  tx: number;
  ty: number;
  dias: number;
  sale: number;
  e: 0 | 1 | 2 | 3;
  x: number;
  y: number;
  /** Tick del choque (−1 todavía no) y de la vuelta. */
  ch: number;
  /** Quién ganó: 0 nadie, 1 el atacante, 2 el defensor. */
  gana: number;
  /** Ciudades nuestras ya asediadas en esta marcha. */
  as: number[];
  /** 1 si ya pasó por nuestros caminos (peaje o rodeo). */
  paso: number;
  fin: number;
}

interface Pedido {
  card: number;
  ck: "clan" | "hija";
  c: number;
  objetivo: Objetivo;
}

interface AyudaPend {
  host: number;
  card: number;
}

export interface CampanaView {
  huestes: { id: number; x: number; y: number; tx: number; ty: number; n: number; vuelve: boolean; linea: string }[];
  marchas: { id: number; x: number; y: number; tx: number; ty: number; n: number; vuelve: boolean; linea: string }[];
  cortes: { x: number; y: number; linea: string }[];
  /** Por clan en guerra con nosotros: ¿se puede marchar y por qué no? */
  marchar: { clan: number; ok: boolean; causa: string }[];
  peaje: { on: boolean; linea: string } | null;
}

const idiv = (a: number, b: number) => Math.trunc(a / b);
const corto = (t: string, max: number) => (t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`);

export interface PlanMarcha {
  ok: boolean;
  causa: string;
  guerra?: number;
  gente?: number[];
  noVan?: string[];
  comida?: number;
  dias?: number;
  fuerza?: [number, number];
  ellos?: number;
}

export class Campana {
  marchas: MarchaP[] = [];
  huestes: HuesteMundo[] = [];
  pedidos: Pedido[] = [];
  ayudas: AyudaPend[] = [];
  peaje = false;
  sig = 1;
  version = 0;
  /** Lo que 9a publica de sus guerras (sin guardar: lo pone 9a al instalarse). */
  enlace: GuerraEnlace | null = null;
  /** Cartas de la campaña mostradas (pruebas: poco toque). */
  cartas = 0;
  /** Parte 5: el mapa de cada asalto, por marcha (sin guardar: sale de la entrada guardada y de lo roto). */
  private mapasAs = new Map<number, MapaAsalto>();

  constructor(
    readonly sim: Sim,
    readonly w: WorldModule,
    readonly st: SystemsState,
  ) {}

  private get rng() {
    return this.sim.stream(FLUJO_CAMPANA);
  }

  get ex(): Exterior | undefined {
    return exteriorOf(this.sim);
  }

  get difId(): DificultadId {
    return (this.ex?.dif.id ?? "clasico") as DificultadId;
  }

  get dif(): CampanaDif {
    return campanaDif(this.difId);
  }

  private clanNombre(c: number): string {
    return this.w.world.clans[c]?.name ?? "?";
  }

  private vivo(c: number): boolean {
    return c >= 0 && c < this.w.gone.length && !this.w.gone[c];
  }

  private adultos(c: number): number {
    return this.w.pop[c * 3 + 1];
  }

  /** La era con la que se arman los clanes: la nuestra más lo que crecieron sin nosotros ("Todavía no", 2026-12-24). */
  private era(): number {
    return erasOf(this.sim)?.eraDeLosClanes() ?? 0;
  }

  /** Ciudades vecinas, parte 1: la era del clan `c` (la suya); sin ciudades vecinas, la de antes. */
  private eraClan(c: number): number {
    return eraDeClan(this.sim, c) ?? this.era();
  }

  /** El agente vivo de una persona en el mapa (−1 si no está: afuera o muerta). Recorre los agentes (pocas veces). */
  agenteDe(p: number): number {
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === p && ag.activity[a] !== Activity.Dead && ag.tier[a] !== Tier.Free) return a;
    return -1;
  }

  nombre(p: number): string {
    return (this.sim.names[p] ?? "Alguien").split(" ")[0];
  }

  /** La ciudad que se mira y su celda. */
  origen(): { id: number; x: number; y: number } {
    const ci = ciudadesOf(this.sim);
    const e = ci?.entry(ci.actual);
    if (ci && e && e.x >= 0) return { id: ci.actual, x: e.x, y: e.y };
    return { id: ci?.actual ?? 0, x: this.w.x, y: this.w.y };
  }

  private destino(ck: "clan" | "hija", c: number): { x: number; y: number; nombre: string } | null {
    if (ck === "clan") {
      const cl = this.w.world.clans[c];
      return cl && this.vivo(c) ? { x: cl.x, y: cl.y, nombre: cl.name } : null;
    }
    const e = ciudadesOf(this.sim)?.entry(c);
    return e && e.x >= 0 ? { x: e.x, y: e.y, nombre: e.nombre } : null;
  }

  private bando(ck: "clan" | "hija", c: number): BandoId {
    return ck === "clan" ? { k: "clan", clan: c } : { k: "hija", ciudad: c };
  }

  /** Un rencor contra la colonia en el bloque del exterior (lo leen la hueste de la 8c y las ganas de 9a). */
  rencorContra(c: number, p: number, cx: string): void {
    const ex = this.ex;
    if (!ex || c < 0) return;
    const r = ex.rencores.find((q) => q.a === c && q.b === -1);
    if (r) {
      r.p = Math.min(100, r.p + p);
      r.cx = cx;
      r.t = this.sim.tick;
    } else ex.rencores.push({ a: c, b: -1, p: Math.min(100, p), cx, t: this.sim.tick });
    ex.version++;
  }

  /** Cartas de la campaña: cuentan para la separación del director (como las del exterior). */
  private marcar(mala: boolean): void {
    this.cartas++;
    const ev = eventsOf(this.sim);
    if (!ev) return;
    ev.ctx.st.lastPause = this.sim.tick;
    if (mala) ev.ctx.st.lastBad = this.sim.tick;
  }

  private puedeCarta(): boolean {
    const ex = this.ex;
    if (ex) return ex.puedeCarta(false);
    const ev = eventsOf(this.sim);
    return !ev || this.sim.tick - ev.ctx.st.lastPause >= DIRECTOR_PRESETS.minEntreCartasConPausa * TICKS_PER_DAY;
  }

  // ------------------------------------------------------------------ quiénes marchan

  /**
   * La gente que podría marchar, en orden (con armas primero, luego más Combate, luego id), y por qué no va cada uno
   * de los que quedan afuera (los de más Combate primero). Sin efectos.
   */
  aptos(): { aptos: number[]; adultos: number; noVan: { p: number; por: string }[]; portadores: Int32Array } {
    const sim = this.sim;
    const pe = sim.people instanceof People ? sim.people : null;
    if (!pe) return { aptos: [], adultos: 0, noVan: [], portadores: new Int32Array(0) };
    const ag = sim.agents;
    const so = sociedadOf(sim);
    const sab = saberOf(sim);
    const g = ganchosDe(sim);
    const D = DESCUBRIMIENTOS.length;
    const vivos: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) vivos.push(ag.nameId[a]);
    vivos.sort((a, b) => a - b);
    const portadores = new Int32Array(D);
    if (sab) for (const p of vivos) for (let d = 0; d < D; d++) if (sab.knows(p, d)) portadores[d]++;
    const noVan: { p: number; por: string }[] = [];
    const aptos: number[] = [];
    let adultos = 0;
    for (const p of vivos) {
      const age = pe.ageOf(p);
      if (age < ADULT_AGE) continue;
      adultos++;
      let por = "";
      if (age > CAMPANA.edadMax) por = NO_VA.viejo;
      else if (pe.inBreak(p)) por = NO_VA.crisis;
      else if (pe.pregUntil[p] > 0) por = NO_VA.embarazo;
      else if (so && so.voz === p) por = NO_VA.voz;
      else if (pe.livingPartner(p) < 0 && pe.childrenOf(p).some((q) => !pe.dead[q] && pe.ageOf(q) <= CAMPANA.ninoChico)) por = NO_VA.padre;
      else if (sab) for (let d = 0; d < D && !por; d++) if (portadores[d] <= 1 && sab.knows(p, d)) por = NO_VA.unico;
      if (por) noVan.push({ p, por });
      else aptos.push(p);
    }
    const agente = new Map<number, number>();
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) agente.set(ag.nameId[a], a);
    const armado = (p: number) => {
      const a = agente.get(p) ?? -1;
      return a >= 0 && g.armas ? (g.armas.fuerza(a).arma > 0 ? 1 : 0) : 0;
    };
    aptos.sort((a, b) => armado(b) - armado(a) || pe.skillLevel(b, COMBATE) - pe.skillLevel(a, COMBATE) || a - b);
    noVan.sort((a, b) => pe.skillLevel(b.p, COMBATE) - pe.skillLevel(a.p, COMBATE) || a.p - b.p);
    return { aptos, adultos, noVan, portadores };
  }

  /** El grupo enemigo que espera allá (o el de la hueste a la que se va a hacer frente al socorrer). */
  private ellosDe(ck: "clan" | "hija", c: number, host: HuesteMundo | null, llegan = 0): GrupoResumido {
    if (host) return grupoClan(host.n, this.clanNombre(host.a), this.w.world.clans[host.a]?.warlike ?? false, this.eraClan(host.a));
    if (ck === "clan") return grupoClan(defensores(this.adultos(c), llegan), this.clanNombre(c), this.w.world.clans[c]?.warlike ?? false, this.eraClan(c));
    const e = ciudadesOf(this.sim)?.entry(c);
    return e?.res ? grupoDormida(e.res, e.encargo === 4, e.nombre) : { n: 0, fuerza: 0, aguante: 0, nombrados: [] };
  }

  /** ¿Se puede marchar contra (ck, c) con este objetivo? Sin efectos: lo usan la vista y la carta. */
  plan(ck: "clan" | "hija", c: number, objetivo: Objetivo, host: HuesteMundo | null = null): PlanMarcha {
    const sim = this.sim;
    const no = (causa: string): PlanMarcha => ({ ok: false, causa });
    if (this.era() < CAMPANA.eraMin) return no(MARCHA.sinEra);
    if (this.marchas.length || this.pedidos.length) return no(MARCHA.yaVan);
    const des = this.destino(ck, c);
    if (!des) return no(MARCHA.disperso);
    let guerra = -1;
    if (objetivo !== "socorrer") {
      guerra = this.enlace?.guerraCon(this.bando(ck, c)) ?? -1;
      if (guerra < 0) return no(MARCHA.sinGuerra);
    }
    const o = this.origen();
    const dias = Math.max(1, cellDistance(o.x, o.y, des.x, des.y)) * CAMPANA.diasPorCelda;
    if (dias > CAMPANA.diasMax) return no(MARCHA.lejos(dias));
    const { aptos, adultos, noVan, portadores } = this.aptos();
    const quiere = Math.max(CAMPANA.marchanMin, Math.min(CAMPANA.marchanMax, idiv(adultos, CAMPANA.marchanDiv)));
    // Guerra parte 5 (David, 2026-12-26): hasta 24, nunca más de un tercio de los adultos.
    const cabe = Math.min(quiere, adultos - CAMPANA.quedanMin, idiv(adultos, CAMPANA.marchanDiv));
    // Dos que saben lo mismo no van juntos: en casa tiene que quedar alguien que sepa cada cosa.
    const sab = saberOf(sim);
    const D = portadores.length;
    const gente: number[] = [];
    for (const p of aptos) {
      if (gente.length >= cabe) break;
      let deja = true;
      if (sab) for (let d = 0; d < D && deja; d++) if (sab.knows(p, d) && portadores[d] <= 1) deja = false;
      if (!deja) continue;
      if (sab) for (let d = 0; d < D; d++) if (sab.knows(p, d)) portadores[d]--;
      gente.push(p);
    }
    if (gente.length < CAMPANA.marchanMin) return no(MARCHA.pocos);
    const comida = gente.length * (2 * dias + 1) * CAMPANA.racionDia;
    const hay = Math.floor(sim.stock.food);
    const pide = comida + Math.max(0, sim.agents.alive - gente.length) * CAMPANA.quedaComidaDias;
    if (hay < pide) return no(MARCHA.comida(Math.max(0, hay), pide));
    const pe = sim.people as People;
    const g = ganchosDe(sim);
    const lu = gente.map((p) => luchadorDe(pe, g, p, this.nombre(p), this.agenteDe(p)));
    const ellos = this.ellosDe(ck, c, host, gente.length);
    return {
      ok: true,
      causa: "",
      guerra,
      gente,
      noVan: noVan.slice(0, 3).map((q) => `${this.nombre(q.p)} (${q.por})`),
      comida,
      dias,
      fuerza: [fuerzaDe(lu), ellos.fuerza],
      ellos: ellos.n,
    };
  }

  private textoPlan(p: PlanMarcha, objetivo: Objetivo): { text: string; cause: string } {
    const nombres = p.gente!.map((q) => this.nombre(q));
    const [f, g] = p.fuerza!;
    const r = g > 0 ? idiv(f * 100, g) : 999;
    let text = MARCHA.texto(listaCampana(nombres, 5), OBJETIVO_TEXTO[objetivo] ?? objetivo, p.comida!, 2 * p.dias! + 1, p.noVan!.length ? listaCampana(p.noVan!, 3) : "");
    // Desquiciado (2026-12-24, `muerteEnLance`): la carta dice antes que se puede morir en el lance.
    if (dificultadDe(this.difId).muerteEnLance) text = `${MARCHA.muerteEnLance} ${text}`;
    return { text: corto(text, TEXTO_MAX), cause: corto(MARCHA.causa(nombres.length, f, p.ellos!, g, espera(r)), CAUSA_MAX) };
  }

  /** "Marchar contra ellos": la carta Sí/No con quiénes van, por qué no van otros y lo que se espera. */
  pedir(ck: "clan" | "hija", c: number, objetivo: Objetivo): void {
    const sim = this.sim;
    const p = this.plan(ck, c, objetivo);
    if (!p.ok) return sim.say(p.causa);
    const { text, cause } = this.textoPlan(p, objetivo);
    const card = sim.addCard({
      title: MARCHA.titulo(this.destino(ck, c)!.nombre),
      text,
      options: [...MARCHA.opciones],
      gravity: "neutra",
      cause,
      personId: p.gente![0],
      source: "campana:marchar",
      auto: 0,
    });
    this.pedidos.push({ card, ck, c, objetivo });
    this.marcar(false);
    this.version++;
  }

  /**
   * CampanaHook.enviar: salen del mapa los que marchan (con la comida) hacia `contra`. Devuelve la marcha o null si no
   * se puede (persona que no está, sin destino, sin comida). Lo usan la carta de arriba, 9a y 9e (sofocar).
   */
  enviar(guerra: number, _de: BandoId, contra: BandoId, objetivo: Objetivo, personas: number[], comida: number, aliado = -1, host = -1): MarchaP | null {
    const sim = this.sim;
    const pe = sim.people instanceof People ? sim.people : null;
    if (!pe || (contra.k !== "clan" && contra.k !== "hija")) return null;
    const ck = contra.k;
    const c = contra.k === "clan" ? contra.clan : contra.ciudad;
    const des = this.destino(ck, c);
    if (!des || !personas.length || sim.stock.food < comida) return null;
    const agentes = personas.map((p) => (pe.dead[p] ? -1 : this.agenteDe(p)));
    if (agentes.some((a) => a < 0)) return null;
    const o = this.origen();
    const dias = Math.max(1, cellDistance(o.x, o.y, des.x, des.y)) * CAMPANA.diasPorCelda;
    const g = ganchosDe(sim);
    // Cómo pelean se mide al salir (las armas que llevan); el agente deja de existir mientras están afuera.
    const lu = personas.map((p, i) => ({ ...luchadorDe(pe, g, p, this.nombre(p), agentes[i]), agente: -1 - p }));
    sim.stock.food -= comida;
    for (const a of agentes) {
      releaseJob(sim, this.st, a);
      this.st.extra.clearPath(a);
      sim.agents.remove(a);
    }
    const m: MarchaP = {
      id: this.sig++, guerra, ck, c, objetivo, o: o.id, ox: o.x, oy: o.y, x: des.x, y: des.y, dias, sale: sim.tick, e: 0, tv: -1, hecho: 0,
      gente: [...personas], nombres: personas.map((p) => this.nombre(p)), lu, comida, heridos: [], graves: [], muertos: [], percances: [],
      ch: null, botin: { piedra: 0, mineral: 0 }, liberados: [], aliado, host,
    };
    this.marchas.push(m);
    const nombres = listaNombres(m.nombres, 4);
    if (objetivo === "socorrer") sim.say(AYUDA_ALIADO.gente(nombres, this.clanNombre(aliado)));
    else sim.say(MARCHA.sale(nombres, des.nombre, 2 * dias + 1));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: personas[0], s: "campana:marcha", x: MARCHA.cronicaSale(nombres, objetivo === "socorrer" ? this.clanNombre(host >= 0 ? (this.huestes.find((h) => h.id === host)?.a ?? c) : c) : des.nombre, OBJETIVO_TEXTO[objetivo] ?? objetivo) });
    this.version++;
    return m;
  }

  /** Respuesta a una carta de la campaña. False si no es suya. */
  choose(card: number, option: number): boolean {
    const i = this.pedidos.findIndex((q) => q.card === card);
    if (i >= 0) {
      const q = this.pedidos.splice(i, 1)[0];
      this.version++;
      if (option !== 1) {
        this.sim.say(MARCHA.no);
        return true;
      }
      const p = this.plan(q.ck, q.c, q.objetivo);
      if (!p.ok) {
        this.sim.say(`${MARCHA.yaNo} ${p.causa}`);
        return true;
      }
      this.enviar(p.guerra!, { k: "colonia", ciudad: this.origen().id }, this.bando(q.ck, q.c), q.objetivo, p.gente!, p.comida!);
      return true;
    }
    const j = this.ayudas.findIndex((q) => q.card === card);
    if (j >= 0) {
      const q = this.ayudas.splice(j, 1)[0];
      this.responderAyuda(q, option);
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ el camino de los que marchan

  vivos(m: MarchaP): number[] {
    return m.gente.filter((p) => !m.muertos.some((q) => q[0] === p));
  }

  /** Celda de la marcha hoy. */
  celdaDe(m: MarchaP): { x: number; y: number } {
    const now = this.sim.tick;
    if (m.e === 0) return celdaDelDia(m.ox, m.oy, m.x, m.y, Math.min(m.dias, Math.floor((now - m.sale) / TICKS_PER_DAY)), m.dias);
    if (m.e === 1) return { x: m.x, y: m.y };
    return celdaDelDia(m.x, m.y, m.ox, m.oy, Math.min(m.dias, Math.floor((now - m.tv) / TICKS_PER_DAY)), m.dias);
  }

  /** Un día de camino: el peligro de la celda (con su causa) puede herir a uno (leve: van armados y juntos). */
  private camino(m: MarchaP, x: number, y: number): void {
    const q = riesgoCelda(this.w.world, x, y, false);
    if (q.ppm <= 0) return;
    const r = this.rng;
    if (r.int(1_000_000) >= q.ppm) return;
    const vivos = this.vivos(m);
    if (!vivos.length) return;
    const p = vivos[r.int(vivos.length)];
    if (!m.heridos.some((h) => h[0] === p)) m.heridos.push([p, 0, 0]);
    m.percances.push(MARCHA.caminoHerido(this.nombre(p), causaTexto(q.causa)));
  }

  private marchar(m: MarchaP): void {
    const now = this.sim.tick;
    if (m.e === 0) {
      const k = Math.floor((now - m.sale) / TICKS_PER_DAY);
      while (m.hecho < Math.min(k, m.dias)) {
        const c = celdaDelDia(m.ox, m.oy, m.x, m.y, m.hecho, m.dias);
        this.camino(m, c.x, c.y);
        m.hecho++;
        this.version++;
      }
      if (k >= m.dias) {
        m.e = 1;
        this.version++;
        this.llegar(m);
      }
    }
    if (m.e === 1 && m.objetivo === "socorrer") {
      // Esperan con el aliado a la hueste; si ya no viene (se fue, terminó la guerra), vuelven.
      const h = this.huestes.find((q) => q.id === m.host);
      if (!h || h.e >= 2 || !this.vivo(m.aliado)) {
        if (!m.ch) m.percances.push(MARCHA.tarde(h ? this.clanNombre(h.a) : "?"));
        this.empezarVuelta(m);
      }
    }
    if (m.e === 2) {
      const k = Math.floor((now - m.tv) / TICKS_PER_DAY);
      while (m.hecho < Math.min(k, m.dias)) {
        const c = celdaDelDia(m.x, m.y, m.ox, m.oy, m.hecho, m.dias);
        this.camino(m, c.x, c.y);
        m.hecho++;
        this.version++;
      }
      this.heridasDeMuerte(m, false);
      if (k >= m.dias) this.volver(m);
    }
  }

  private empezarVuelta(m: MarchaP): void {
    m.e = 2;
    m.tv = this.sim.tick;
    m.hecho = 0;
    this.version++;
  }

  /** Llegaron: chocan con los de allá (socorrer: esperan a la hueste). */
  private llegar(m: MarchaP): void {
    if (m.objetivo === "socorrer") return;
    const des = this.destino(m.ck, m.c);
    if (!des) {
      this.empezarVuelta(m);
      return;
    }
    const ellos = this.ellosDe(m.ck, m.c, null, this.vivos(m).length);
    // Parte 5: contra la ciudad de un clan (con ciudades vecinas), la batalla de verdad en su tierra (empieza en el tick
    // siguiente, en el sistema "asalto": levantar la ciudad cuesta lo que la visita al entrar, y no va en el paso del día).
    if (m.ck === "clan" && this.puedeAsaltar(m)) {
      m.ap = 1;
      return;
    }
    const lugar = m.ck === "hija" ? lugarDormida() : lugarAbierto();
    this.choqueMarcha(m, ellos, lugar, null, this.bando(m.ck, m.c));
    this.empezarVuelta(m);
  }

  /**
   * El choque de los que marchan (y de sus aliados, al socorrer): golpes por nombre a los nuestros, bajas sin nombre a
   * ellos, el botín y los rencores según el objetivo.
   */
  private choqueMarcha(m: MarchaP, ellos: GrupoResumido, lugar: ReturnType<typeof lugarAbierto>, aliados: GrupoResumido | null, contra: BandoId): ChoqueResultado {
    const vivos = new Set(this.vivos(m));
    const lu = m.lu.filter((l) => vivos.has(l.persona));
    const de: BandoId = { k: "colonia", ciudad: m.o };
    const rng = this.rng;
    const socorro = m.objetivo === "socorrer";
    const { res } = chocar(
      rng,
      { guerra: m.guerra, atacante: socorro ? contra : de, defensor: socorro ? de : contra, nuestros: conAliados(lu, aliados), ellos, lugar, defiende: socorro ? 0 : 1 },
      this.difId,
      this.dif.lancesMax,
    );
    return this.trasChoque(m, res, aliados, contra);
  }

  /**
   * Lo que sigue a un choque de los que marchan (el resumido o el asalto de la parte 5): los nuestros por nombre, las
   * bajas sin nombre de ellos (`bajas`: no en el asalto, que las da la huella), el botín, los rencores y el registro en
   * la guerra (`antes`: lo que va justo antes del registro, la huella del asalto).
   */
  private trasChoque(m: MarchaP, res: ChoqueResultado, aliados: GrupoResumido | null, contra: BandoId, bajas = true, antes?: () => void): ChoqueResultado {
    const sim = this.sim;
    const vivos = new Set(this.vivos(m));
    const de: BandoId = { k: "colonia", ciudad: m.o };
    const socorro = m.objetivo === "socorrer";
    const contraNombre = contra.k === "clan" ? this.clanNombre(contra.clan) : (this.destino("hija", contra.k === "hija" ? contra.ciudad : -1)?.nombre ?? "?");
    // Los nuestros, por nombre.
    const deMuerte: string[] = [];
    let ultimoDe = "";
    for (const g of res.golpes) {
      if (g.bando !== 0 || g.persona < 0 || !vivos.has(g.persona)) continue;
      const p = g.persona;
      if (g.grado === "muerte") {
        if (m.graves.some((q) => q[0] === p) || m.muertos.some((q) => q[0] === p)) continue;
        if (g.enElActo) {
          // Caótico: el golpe que podría matar en el acto también lo decide la enfermería (sin E3, no mata).
          const d = this.st.enfermeria.desenlace(p, g.de, 0, MARCHA.secuela, m.gente, true);
          if (d.muere) {
            m.muertos.push([p, conCausa(g.de, d.causa)]);
            m.percances.push(MARCHA.muerteActo(this.nombre(p), contraNombre, g.de));
          } else this.herido(m, p, d.secuela);
          continue;
        }
        const tg = g.t ?? sim.tick;
        m.graves.push([p, tg + Math.max(6, g.avisoHoras) * TICKS_POR_HORA, tg, g.de]);
        deMuerte.push(this.nombre(p));
        ultimoDe = g.de;
        continue;
      }
      const h = m.heridos.find((q) => q[0] === p);
      const grave = g.grado === "grave" ? 1 : 0;
      if (h) {
        h[1] = Math.max(h[1], grave);
        h[2] = Math.max(h[2], g.secuela ? 1 : 0);
      } else m.heridos.push([p, grave, g.secuela ? 1 : 0]);
    }
    // La carta de la herida de muerte (regla 10): una por choque, con los nombres y las horas.
    if (deMuerte.length) {
      const horas = Math.max(6, Math.min(...m.graves.slice(-deMuerte.length).map((q) => Math.round((q[1] - sim.tick) / TICKS_POR_HORA))));
      sim.addCard({
        title: MARCHA.muerteTitulo,
        text: corto(MARCHA.muerteTexto(listaCampana(deMuerte, 3), contraNombre, ultimoDe, horas), TEXTO_MAX),
        options: [],
        gravity: "mala",
        cause: MARCHA.muerteCausa,
        personId: m.graves[m.graves.length - 1][0],
        source: "campana:herida_muerte",
      });
      this.marcar(true);
    }
    // Ellos: bajas en sus cohortes (o en el resumen de la hija).
    const cu = contar(res, 1);
    if (contra.k === "clan" && bajas) this.bajas(contra.clan, cu.muerteSinNombre);
    else if (contra.k === "hija") {
      const e = ciudadesOf(sim)?.entry(contra.ciudad);
      if (e?.res) e.res.pop = Math.max(1, e.res.pop - cu.muerteSinNombre);
    }
    if (aliados && m.aliado >= 0) this.bajas(m.aliado, contar(res, 0).muerteSinNombre);
    const gana = res.cede === "ellos" ? 1 : res.cede === "nosotros" ? 2 : 0;
    const anio = Math.floor(sim.tick / TICKS_PER_YEAR) + 1;
    if (contra.k === "clan") {
      const c = contra.clan;
      this.w.relate(c, CAMPANA.confianzaMarcha);
      if (gana === 1) {
        const vuelven = this.vivos(m).length;
        if (m.objetivo === "cobrar" || m.objetivo === "escarmentar") {
          const pide = m.objetivo === "cobrar" ? this.enlace?.cobro?.(m.guerra) : null;
          const b = botinPor(m.objetivo, Math.max(0, vuelven));
          m.botin = { piedra: pide?.piedra ?? b.piedra, mineral: pide?.mineral ?? b.mineral };
        }
        if (m.objetivo === "liberar") m.liberados = this.enlace?.cautivos?.(m.guerra) ?? [];
        if (m.objetivo === "escarmentar") {
          this.rencorContra(c, CAMPANA.rencorEscarmiento, MARCHA.rencorEscarmiento(anio));
          for (const k of this.w.world.clans) if (k.id !== c && this.vivo(k.id)) this.w.relate(k.id, CAMPANA.confianzaEscarmientoOtros);
          m.percances.push(MARCHA.escarmiento(this.clanNombre(c)));
        } else if (!socorro) this.rencorContra(c, CAMPANA.rencorDerrota, MARCHA.rencorDerrota(anio));
      }
    }
    if (socorro && m.aliado >= 0 && gana === 1) {
      this.w.relate(m.aliado, CAMPANA.confianzaSocorro);
      const co = comercioOf(sim);
      if (co) {
        co.fav[m.aliado] += vivos.size * 2;
        co.version++;
      }
    }
    m.ch = [gana, res.lances, res.causas.slice(0, 2).join("; ")];
    antes?.();
    this.enlace?.registrarChoque?.(m.guerra, res, de, contra);
    const como = gana === 1 ? MARCHA.ganamos(contraNombre) : gana === 2 ? MARCHA.perdimos(contraNombre) : MARCHA.parejo;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: m.gente[0], s: "campana:choque", x: `${listaNombres(m.nombres, 4)}: ${como}` });
    this.version++;
    return res;
  }

  // ------------------------------------------------------------------ parte 5: el asalto en su tierra

  /** El mapa del asalto de la marcha `m` (se rearma al cargar o la primera vez que se pide: no se guarda). */
  mapaAs(m: MarchaP): MapaAsalto | null {
    if (!m.as) return null;
    let ma = this.mapasAs.get(m.id);
    if (!ma) {
      ma = mapaAsalto(m.as.ent, m.as.rot);
      this.mapasAs.set(m.id, ma);
    }
    return ma;
  }

  /** El borde de su ciudad que mira hacia nosotros (el de `plazaDeGuerra`). */
  private borde(c: number): number {
    const cl = this.w.world.clans[c];
    if (!cl) return 0;
    const dx = this.w.x - cl.x, dy = this.w.y - cl.y;
    return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : dy < 0 ? 0 : 1;
  }

  /** ¿Hay una ciudad que asaltar? (con ciudades vecinas, el clan en pie y alguien nuestro que pelee). */
  private puedeAsaltar(m: MarchaP): boolean {
    if (m.objetivo === "socorrer") return false;
    const ent = entradaDe(this.sim, m.c);
    return !!ent && !ent.ruina && this.vivos(m).length > 0;
  }

  /** Llegaron a la ciudad de un clan: empieza el asalto (false: no hay ciudad que asaltar y chocan resumido). */
  private empezarAsalto(m: MarchaP): boolean {
    if (m.objetivo === "socorrer") return false;
    const sim = this.sim;
    const ent = entradaDe(sim, m.c);
    if (!ent || ent.ruina) return false;
    const vivos = new Set(this.vivos(m));
    const lu = m.lu.filter((l) => vivos.has(l.persona));
    if (!lu.length) return false;
    const ellos = this.ellosDe("clan", m.c, null, lu.length);
    const ma = mapaAsalto(ent, []);
    const era = Math.max(0, ent.era);
    // La guerra, parte 8: también en su tierra cada lado pelea con su era (sin el módulo de las eras, el asalto de antes).
    const nosEra = eraNuestra(sim);
    const er = nosEra >= 0 ? [nosEra, eraTope(nosEra, era, this.difId)] : undefined;
    m.as = iniciarAsalto(
      { id: ASALTO_ID + m.id, t0: sim.tick, ent, borde: this.borde(m.c), nos: lu, ellos, arma: CAMPANA.clanArma + CAMPANA.clanArmaPorEra * era, armadura: CAMPANA.clanArmadura, dif: this.difId, er },
      ma,
    );
    this.mapasAs.set(m.id, ma);
    sim.say(ASALTO_TX.empieza(this.clanNombre(m.c)));
    this.version++;
    return true;
  }

  /** La causa del golpe de la unidad nuestra `u` (su arma, como en el choque resumido). */
  private causaUnidad(m: MarchaP, u: number): string {
    const p = m.as!.b.lp[u];
    return m.lu.find((l) => l.persona === p)?.causa ?? this.nombre(p);
  }

  /** Cada tick: los asaltos que corren (nada sin asalto). */
  asaltos(): void {
    if (!this.marchas.some((m) => m.as || m.ap)) return;
    const sim = this.sim;
    for (const m of this.marchas.slice()) {
      if (m.ap) {
        delete m.ap;
        if (!this.empezarAsalto(m)) {
          // Ya no hay ciudad (cayó entre el día y el tick): chocan resumido, como antes.
          this.choqueMarcha(m, this.ellosDe(m.ck, m.c, null, this.vivos(m).length), lugarAbierto(), null, this.bando(m.ck, m.c));
          this.empezarVuelta(m);
        }
        continue;
      }
      if (!m.as) continue;
      const ma = this.mapaAs(m)!;
      const r = pasoAsalto(m.as, ma, sim.tick, sim.seed, this.difId, this.clanNombre(m.c), (u) => this.causaUnidad(m, u));
      for (const d of r.dice) sim.say(d);
      if (r.golpes.length || r.cayeron.length || r.dice.length) this.version++;
      if (r.fin) this.terminarAsalto(m, r.fin);
    }
  }

  /** Termina el asalto: el resultado como un choque (heridos, botín, rencores), la huella en su ciudad y la vuelta. */
  private terminarAsalto(m: MarchaP, fin: FinAsalto): void {
    const sim = this.sim;
    const a = m.as!;
    const nombre = this.clanNombre(m.c);
    const cede = fin === "tomada" || fin === "rinden" ? "ellos" : fin === "perdimos" ? "nosotros" : null;
    const res: ChoqueResultado = {
      golpes: a.golpes, cede, lances: Math.max(1, Math.ceil((sim.tick - a.t0) / TICKS_POR_HORA)), botin: { bienes: {}, cautivos: [] },
      aguante: [animoLado(a.b, 0), animoLado(a.b, 1)], puerta: 0, causas: a.causas.slice(),
    };
    let heridos = 0;
    for (const g of a.golpes) if (g.bando === 1 && g.grado === "grave") heridos++;
    // Asalto a cabos: si ceden, lo que se trae (su despensa y su taller) y sus caídos que no pueden irse (cautivos).
    const gana = cede === "ellos";
    const muertos = muertosDeEllos(a);
    let cautivos = 0;
    let bot: { piedra: number; mineral: number; comida: number } | null = null;
    if (gana && m.objetivo !== "socorrer") {
      bot = this.botinAsalto(m, this.mapaAs(m)!, fin);
      let caidos = 0;
      for (let u = 0; u < a.b.lado.length; u++) if (a.b.lado[u] === 1 && a.b.st[u] === Est.Caido) caidos++;
      if (defensaDe(sim)?.cautivos) cautivos = Math.max(0, Math.min(fin === "tomada" ? ASALTO_BOTIN.cautivosTomada : ASALTO_BOTIN.cautivosRinden, caidos - muertos));
      if (bot.comida) res.botin.bienes.comida = bot.comida;
      if (bot.piedra) res.botin.bienes.piedra = bot.piedra;
      if (bot.mineral) res.botin.bienes.mineral = bot.mineral;
    }
    const huella: HuellaDeGuerra = {
      ciudad: m.c, dia: Math.floor(sim.tick / TICKS_PER_DAY), roto: a.rot.map((pos) => ({ pos, era: Tile.Rock })), quemado: [],
      muertos, heridos, huyeron: 0, cautivos, botin: { ...res.botin.bienes }, tomada: fin === "tomada",
    };
    delete m.as;
    this.mapasAs.delete(m.id);
    sim.say(fin === "tomada" ? ASALTO_TX.tomada(nombre) : fin === "rinden" ? ASALTO_TX.rinden(nombre) : fin === "perdimos" ? ASALTO_TX.vuelven(nombre) : ASALTO_TX.parejo(nombre));
    this.trasChoque(m, res, null, { k: "clan", clan: m.c }, false, () => aplicarHuella(sim, huella));
    if (gana) {
      // Lo de la despensa reemplaza el botín de la cuenta resumida; los nuestros que tenían allá vuelven con la marcha.
      if (bot) {
        m.botin = bot;
        const que = ASALTO_TX.botin(bot.comida, bot.piedra, bot.mineral);
        if (que) sim.say(ASALTO_TX.despensa(nombre, que));
      }
      if (cautivos) {
        m.cv = cautivos;
        sim.say(ASALTO_TX.cautivos(cautivos, nombre));
      }
      if (fin === "tomada" && guerraOf(sim)) m.pr = 1;
      const nuestros = this.enlace?.cautivos?.(m.guerra) ?? [];
      if (nuestros.length) m.liberados = [...new Set([...m.liberados, ...nuestros])];
    } else if (fin === "perdimos") this.quedanAtras(m, a);
    this.empezarVuelta(m);
  }

  /**
   * Asalto a cabos: lo que se llevan de su despensa y su taller (la sala honda de su ciudad: comida y piedra; mineral
   * desde el Bronce, por su era), según cómo terminó y el objetivo, hasta lo que cargan los que vuelven por su pie.
   * "Cobrar" pide al menos lo que se debe (los términos), si lo tienen.
   */
  private botinAsalto(m: MarchaP, ma: MapaAsalto, fin: FinAsalto): { piedra: number; mineral: number; comida: number } {
    const pct = (fin === "tomada" ? ASALTO_BOTIN.tomadaPct : ASALTO_BOTIN.rindenPct) * (ASALTO_BOTIN.objetivoPct[m.objetivo] ?? 100);
    const hay = { comida: 0, piedra: 0, mineral: 0 };
    for (const q of ma.plano.honda.botin) if (q.k !== "obra") hay[q.k] += Math.max(0, q.n | 0);
    const parte = (k: "comida" | "piedra" | "mineral") => Math.min(hay[k], idiv(hay[k] * pct, 10_000));
    const out = { comida: parte("comida"), piedra: parte("piedra"), mineral: parte("mineral") };
    const pide = m.objetivo === "cobrar" ? this.enlace?.cobro?.(m.guerra) : null;
    if (pide) {
      out.piedra = Math.max(out.piedra, Math.min(hay.piedra, pide.piedra ?? 0));
      out.mineral = Math.max(out.mineral, Math.min(hay.mineral, pide.mineral ?? 0));
    }
    const graves = new Set(m.graves.map((q) => q[0]));
    const cargan = this.vivos(m).filter((p) => !graves.has(p)).length;
    const tope = cargan * ASALTO_BOTIN.carga;
    const total = out.comida + out.piedra + out.mineral;
    if (total > tope) {
      // Se carga primero lo que vale más por peso: el mineral, la piedra y lo que quede de comida.
      out.mineral = Math.min(out.mineral, tope);
      out.piedra = Math.min(out.piedra, tope - out.mineral);
      out.comida = Math.min(out.comida, tope - out.mineral - out.piedra);
    }
    return out;
  }

  /**
   * Asalto a cabos: perdimos y nos retiramos; los nuestros que cayeron heridos (no los de herida de muerte) y no pudimos
   * cargar quedan atrás, cautivos en su ciudad, hasta el plazo o hasta que una marcha los libere (`Relaciones.quedaCautivo`:
   * los ve `nuestrosEn`). En Calmo, ninguno: los traen a todos.
   */
  private quedanAtras(m: MarchaP, a: Asalto): void {
    const sim = this.sim;
    const g = guerraOf(sim);
    const cupo = ASALTO_BOTIN.quedanAtras[this.difId] ?? 0;
    if (!g || cupo <= 0) return;
    const fuera = new Set([...m.muertos.map((q) => q[0]), ...m.graves.map((q) => q[0])]);
    const quedan: number[] = [];
    for (let u = 0; u < a.b.lado.length && quedan.length < cupo; u++) {
      const p = a.b.lp[u];
      if (a.b.lado[u] !== 0 || a.b.st[u] !== Est.Caido || p < 0 || fuera.has(p) || !m.gente.includes(p) || quedan.includes(p)) continue;
      quedan.push(p);
    }
    if (!quedan.length) return;
    const ciudad = this.clanNombre(m.c);
    const nombres = quedan.map((p) => this.nombre(p));
    for (const p of quedan) {
      const i = m.gente.indexOf(p);
      m.gente.splice(i, 1);
      if (i < m.nombres.length) m.nombres.splice(i, 1);
      m.lu = m.lu.filter((l) => l.persona !== p);
      m.heridos = m.heridos.filter((q) => q[0] !== p);
      g.quedaCautivo(p, m.c, ASALTO_BOTIN.quedanAnios);
    }
    const lista = listaCampana(nombres, 3);
    m.percances.push(ASALTO_TX.quedanAtras(lista, ciudad));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: quedan[0], s: "campana:quedan", x: ASALTO_TX.quedanCronica(lista, ciudad) });
    this.version++;
  }

  /** El asalto que corre en la ciudad del clan `c` (para la pantalla: el mapa y la batalla), o null. */
  asaltoEn(c: number): { m: MarchaP; a: Asalto; ma: MapaAsalto } | null {
    const m = this.marchas.find((q) => q.as && q.c === c);
    return m ? { m, a: m.as!, ma: this.mapaAs(m)! } : null;
  }

  /** El primer asalto que corre (la pantalla ofrece mirarlo), o null. */
  asaltoActivo(): { m: MarchaP; a: Asalto; ma: MapaAsalto } | null {
    const m = this.marchas.find((q) => q.as);
    return m ? this.asaltoEn(m.c) : null;
  }

  /** La batalla del asalto del clan `c` para la pantalla (como `Defensa.vistaBatalla`). */
  vistaAsalto(c: number): BatallaVista | null {
    const r = this.asaltoEn(c);
    if (!r) return null;
    const b = r.a.b;
    const esc = vistaEscuadras(b, r.ma.map, (u) => this.nombre(b.lp[u]));
    // La guerra, parte 8 (vista): en la escena del asalto cada unidad es un agente con su índice (afuera-escena.ts).
    const er: Pick<BatallaVista, "er" | "kit"> = b.er ? { er: [b.er[0] ?? -1, b.er[1] ?? -1], kit: kitsBatalla(b, (u) => u) } : {};
    return { id: b.id, plan: b.plan, esperan: esc.some((q) => q.esp && !q.rota), escuadras: esc, ellos: vistaEllos(b, r.ma.map, ASALTO_VISTA), ...er };
  }

  /** Una orden a las escuadras del asalto (la de `o.b`); null si no es de ningún asalto. */
  ordenAsalto(o: OrdenBatalla): string | null {
    const m = this.marchas.find((q) => q.as && q.as.b.id === o.b);
    if (!m) return null;
    const r = ordenar(m.as!.b, this.mapaAs(m)!.map, o);
    if (r) this.sim.say(r);
    this.version++;
    return r;
  }

  /** Bajas sin nombre de un clan (adultos). */
  private bajas(c: number, n: number): void {
    if (c < 0 || n <= 0) return;
    const i = c * 3 + 1;
    this.w.pop[i] = Math.max(0, this.w.pop[i] - n);
  }

  /** Herido grave que vive; con secuela si la enfermería deja una. */
  private herido(m: MarchaP, p: number, secuela: string | null): void {
    const h = m.heridos.find((q) => q[0] === p);
    const marca = secuela ? 1 : 0;
    if (h) {
      h[1] = 1;
      h[2] = Math.max(h[2], marca);
    } else m.heridos.push([p, 1, marca]);
  }

  /** Los heridos de muerte: a su hora se sabe si murieron (o, al volver, todos). */
  private heridasDeMuerte(m: MarchaP, todas: boolean): void {
    const now = this.sim.tick;
    m.graves = m.graves.filter((q) => {
      if (!todas && now < q[1]) return true;
      const [p, , golpe, de] = q;
      const d = this.st.enfermeria.desenlace(p, de, Math.floor((now - golpe) / TICKS_POR_HORA), MARCHA.secuela, m.gente);
      if (d.muere) {
        m.muertos.push([p, conCausa(de, d.causa)]);
        m.percances.push(MARCHA.murioAlla(this.nombre(p)));
      } else {
        this.herido(m, p, d.secuela);
        m.percances.push(MARCHA.salvo(this.nombre(p)));
      }
      this.version++;
      return false;
    });
  }

  /** Vuelven: la gente a casa (los muertos, con su causa), los heridos a reposar, el botín al almacén, carta y crónica. */
  private volver(m: MarchaP): void {
    const sim = this.sim;
    this.heridasDeMuerte(m, true);
    this.marchas = this.marchas.filter((q) => q !== m);
    this.version++;
    const contraNombre = m.ck === "clan" ? this.clanNombre(m.c) : (this.destino("hija", m.c)?.nombre ?? "?");
    const mapa = sim.map;
    let spots = sim.freeSpotsNear(1, mapa.h >> 1, 0, m.gente.length);
    if (!spots.length) spots = sim.freeSpotsNear(mapa.w >> 1, mapa.h >> 1, 0, m.gente.length);
    const pe = sim.people instanceof People ? sim.people : null;
    const ev = eventsOf(sim);
    const muertos: string[] = [];
    const heridos: string[] = [];
    const marcados: string[] = [];
    m.gente.forEach((p, i) => {
      if (pe && (pe.dead[p] || this.agenteDe(p) >= 0)) return;
      const a = sim.agents.add(spots[i % Math.max(1, spots.length)] ?? 0, p, Tier.Detailed);
      const muerto = m.muertos.find((q) => q[0] === p);
      if (muerto) {
        muertos.push(this.nombre(p));
        kill(sim, this.st, a, "sus heridas", MARCHA.porqueMuerte(contraNombre, muerto[1]));
        return;
      }
      if (m.ch) sim.people?.addXp(p, COMBATE, CAMPANA.xpChoque);
      const h = m.heridos.find((q) => q[0] === p);
      if (h) {
        heridos.push(this.nombre(p));
        if (h[2]) marcados.push(this.nombre(p));
        if (ev) injure(ev.ctx, p, h[1] === 1, "guerra", "corte");
      }
    });
    // Lo que traen: el botín (con gente que lo cargue) y los liberados.
    const vivos = this.vivos(m).length;
    const trae: string[] = [];
    const comida = m.botin.comida ?? 0;
    if (vivos > 0 && (m.botin.piedra || m.botin.mineral || comida)) {
      sim.stock.stone += m.botin.piedra;
      sim.stock.ore += m.botin.mineral;
      sim.stock.food += comida;
      trae.push(comida ? ASALTO_TX.botin(comida, m.botin.piedra, m.botin.mineral) : `${m.botin.piedra} de piedra y ${m.botin.mineral} de mineral`);
    }
    // Asalto a cabos: los cautivos de ellos (a la defensa: comen y vuelven con la paz) y el joven suyo en prenda.
    if (vivos > 0 && m.cv && m.ck === "clan") {
      const n = defensaDe(sim)?.cautivos?.({ k: "clan", clan: m.c }, m.cv, contraNombre) ?? 0;
      if (n) trae.push(ASALTO_TX.cautivosVuelta(n));
    }
    if (vivos > 0 && m.pr && m.ck === "clan" && this.vivo(m.c) && guerraOf(sim)?.recibirPrenda(m.c, ASALTO_BOTIN.prendaAnios)) trae.push(ASALTO_TX.prenda);
    if (m.liberados.length) {
      this.enlace?.liberados?.(m.guerra, m.liberados);
      trae.push(MARCHA.liberados(m.liberados.length));
    } else if (m.objetivo === "liberar" && m.ch?.[0] === 1) m.percances.push(MARCHA.sinCautivos);
    const como = !m.ch ? "" : m.ch[0] === 1 ? MARCHA.ganamos(contraNombre) : m.ch[0] === 2 ? MARCHA.perdimos(contraNombre) : MARCHA.parejo;
    const armar = (partes: string[]) =>
      `${como}${trae.length ? MARCHA.trajeron(trae.join(" y ")) : ""}${muertos.length ? MARCHA.muertos(listaCampana(muertos, 4)) : ""}${heridos.length ? MARCHA.heridos(listaCampana(heridos, 4)) : ""}${marcados.length ? MARCHA.marca(listaCampana(marcados, 3)) : ""}${partes.length ? ` ${partes.join("; ")}.` : ""}`.trim();
    const partes = [...m.percances];
    let text = armar(partes);
    while (text.length > TEXTO_MAX && partes.length) {
      partes.pop();
      text = armar(partes);
    }
    sim.addCard({
      title: muertos.length ? MARCHA.vueltaMala(contraNombre) : MARCHA.vuelta(contraNombre),
      text: corto(text || MARCHA.parejo, TEXTO_MAX),
      options: [],
      gravity: muertos.length ? "mala" : m.ch?.[0] === 1 ? "buena" : "neutra",
      cause: corto(m.ch ? MARCHA.vueltaCausa(m.ch[1], m.ch[2]) : MARCHA.tarde(contraNombre), CAUSA_MAX),
      personId: m.gente[0],
      source: "campana:vuelta",
    });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: muertos.length ? 3 : 2, a: m.gente[0], s: "campana:vuelta", x: MARCHA.cronica(listaNombres(m.nombres, 4), contraNombre, como || MARCHA.parejo, muertos.length ? MARCHA.muertos(listaCampana(muertos, 4)) : "") });
    ev?.ctx.metrics.refresh(true);
  }

  // ------------------------------------------------------------------ la guerra en el mundo

  /** Las guerras abiertas del exterior (8c) entre dos clanes vivos. */
  private guerrasMundo(): { id: number; a: number; b: number; t: number }[] {
    const ex = this.ex;
    if (!ex) return [];
    const out: { id: number; a: number; b: number; t: number }[] = [];
    for (const h of ex.hechos) if (h.k === Clase.Guerra && h.fin < 0 && h.b >= 0 && this.vivo(h.a) && this.vivo(h.b)) out.push({ id: h.id, a: h.a, b: h.b, t: h.t });
    return out;
  }

  /** Una vez por día: cada guerra del mundo saca su hueste (una a la vez, con respiro) y las huestes marchan. */
  private mundo(): void {
    const sim = this.sim;
    const now = sim.tick;
    const guerras = this.guerrasMundo();
    const abiertas = new Set(guerras.map((g) => g.id));
    // Las que terminaron o cuya guerra terminó: se deshacen.
    for (const h of this.huestes) {
      if (h.e === 3) continue;
      if (!abiertas.has(h.h) || !this.vivo(h.a)) {
        h.e = 3;
        h.fin = now;
        this.version++;
      }
    }
    // Lo viejo se olvida (las terminadas, a la estación).
    const antes = this.huestes.length;
    this.huestes = this.huestes.filter((h) => h.e !== 3 || now - h.fin < TICKS_PER_SEASON);
    if (this.huestes.length !== antes) this.version++;
    const estacion = now % TICKS_PER_SEASON < TICKS_PER_DAY;
    for (const g of guerras) {
      const suyas = this.huestes.filter((h) => h.h === g.id);
      if (suyas.some((h) => h.e < 3)) continue;
      const ultima = suyas.reduce((t, h) => Math.max(t, h.fin), -1);
      // La primera hueste sale al empezar la guerra; las demás, con respiro y a la estación.
      if (suyas.length ? !estacion || now - ultima < CAMPANA.respiroDias * TICKS_PER_DAY : false) continue;
      if (this.rng.int(100) >= this.dif.huesteMundoPct) {
        if (!suyas.length) this.huestes.push(this.nuevaHueste(g, 3)); // la marca de que esta guerra ya tiró (sin hueste)
        continue;
      }
      this.huestes.push(this.nuevaHueste(g, 0));
    }
    for (const h of this.huestes) if (h.e < 3) this.marcharHueste(h);
  }

  private nuevaHueste(g: { id: number; a: number; b: number }, e: 0 | 3): HuesteMundo {
    const A = this.w.world.clans[g.a];
    const B = this.w.world.clans[g.b];
    const dias = Math.max(1, cellDistance(A.x, A.y, B.x, B.y)) * CAMPANA.diasPorCelda;
    const h: HuesteMundo = {
      id: this.sig++, h: g.id, a: g.a, b: g.b, n: hueste(this.adultos(g.a)), ox: A.x, oy: A.y, tx: B.x, ty: B.y, dias,
      sale: this.sim.tick + CAMPANA.juntaDias * TICKS_PER_DAY, e, x: A.x, y: A.y, ch: -1, gana: 0, as: [], paso: 0, fin: e === 3 ? this.sim.tick : -1,
    };
    this.version++;
    if (e === 0) {
      this.pasoPorCaminos(h);
      this.quizaAyuda(h);
    }
    return h;
  }

  /** Celda de la hueste el día `k` desde que salió (ida, choque, vuelta). */
  private celdaHueste(h: HuesteMundo, k: number): { x: number; y: number } {
    if (k <= h.dias) return celdaDelDia(h.ox, h.oy, h.tx, h.ty, Math.max(0, k), h.dias);
    return celdaDelDia(h.tx, h.ty, h.ox, h.oy, Math.min(h.dias, k - h.dias), h.dias);
  }

  private marcharHueste(h: HuesteMundo): void {
    const now = this.sim.tick;
    if (now < h.sale) return;
    if (h.e === 0) {
      h.e = 1;
      this.version++;
    }
    const k = Math.floor((now - h.sale) / TICKS_PER_DAY);
    const p = this.celdaHueste(h, k);
    if (p.x !== h.x || p.y !== h.y) this.version++;
    h.x = p.x;
    h.y = p.y;
    if (h.e === 1) this.asediosAlPaso(h);
    if (h.e === 1 && k >= h.dias) this.choqueMundo(h);
    if (h.e === 2 && k >= 2 * h.dias) {
      h.e = 3;
      h.fin = now;
      this.version++;
    }
  }

  /** ¿Se sabe de esta guerra? (un rumor del exterior) — si no, la crónica no la cuenta. */
  private sabida(h: HuesteMundo): boolean {
    return !!this.ex?.rumores.some((r) => r.h === h.h);
  }

  /** La hueste llega al otro clan: choque resumido, bajas de los dos y, si van socorridos, los nuestros pelean. */
  private choqueMundo(h: HuesteMundo): void {
    const sim = this.sim;
    const A = this.w.world.clans[h.a];
    const B = this.w.world.clans[h.b];
    h.ch = sim.tick;
    h.e = 2;
    this.version++;
    const ellos = grupoClan(h.n, A.name, A.warlike, this.eraClan(h.a));
    const defienden = grupoClan(defensores(this.adultos(h.b), h.n), B.name, B.warlike, this.eraClan(h.b));
    // ¿Hay de los nuestros esperando con el aliado? Pelean con ellos (socorrer).
    const m = this.marchas.find((q) => q.objetivo === "socorrer" && q.host === h.id && q.e === 1);
    let res: ChoqueResultado;
    if (m) {
      res = this.choqueMarcha(m, ellos, lugarAbierto(), defienden, { k: "clan", clan: h.a });
      this.empezarVuelta(m);
      h.gana = res.cede === "nosotros" ? 1 : res.cede === "ellos" ? 2 : 0;
    } else {
      res = chocar(this.rng, { guerra: -1, atacante: { k: "clan", clan: h.a }, defensor: { k: "clan", clan: h.b }, nuestros: ellos, ellos: defienden, lugar: lugarAbierto(), defiende: 1 }, this.difId, this.dif.lancesMax).res;
      h.gana = res.cede === "ellos" ? 1 : res.cede === "nosotros" ? 2 : 0;
      this.bajas(h.a, contar(res, 0).muerteSinNombre);
      this.bajas(h.b, contar(res, 1).muerteSinNombre);
    }
    const muertos = contar(res, 0).muerteSinNombre + contar(res, 1).muerteSinNombre;
    const hecho = this.ex?.hechos.find((x) => x.id === h.h);
    if (hecho) hecho.n += muertos;
    if (this.sabida(h) || m) {
      const gana = h.gana === 1 ? HUESTE_MUNDO.ganaA(A.name) : h.gana === 2 ? HUESTE_MUNDO.ganaB(B.name) : HUESTE_MUNDO.nadie;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "campana:mundo", x: HUESTE_MUNDO.cronicaChoque(A.name, B.name, gana, muertos) });
    }
  }

  /** Al pasar al lado de una ciudad dormida nuestra, si nos mira mal (o estamos en guerra), la asedia. */
  private asediosAlPaso(h: HuesteMundo): void {
    const ci = ciudadesOf(this.sim);
    if (!ci) return;
    const enemigo = (this.enlace?.guerraCon({ k: "clan", clan: h.a }) ?? -1) >= 0;
    if (!enemigo && this.w.relation[h.a] >= CAMPANA.asediaBajo) return;
    for (const c of ci.ciudades) {
      if (c.id === ci.actual || !c.res || c.x < 0 || h.as.includes(c.id)) continue;
      if (cellDistance(c.x, c.y, h.x, h.y) > CAMPANA.asedioDist) continue;
      h.as.push(c.id);
      if (this.rng.int(100) >= this.dif.asedioPct) continue;
      const res = this.asedio(c.id, { k: "clan", clan: h.a }, h.n);
      if (res) h.n = Math.max(1, h.n - contar(res, 1).muerteSinNombre);
    }
  }

  /**
   * CampanaHook.asedioDormida: una ciudad dormida nuestra asediada por `contra` (choque resumido con su resumen; sus
   * muertos se aplican al despertar como los sucesos de la 7b; la noticia llega con el mensajero).
   */
  asedio(ciudad: number, contra: BandoId, n = -1): ChoqueResultado | null {
    const sim = this.sim;
    const ci = ciudadesOf(sim);
    const c = ci?.entry(ciudad);
    if (!ci || !c || !c.res || ciudad === ci.actual || contra.k !== "clan" || !this.vivo(contra.clan)) return null;
    const clan = this.w.world.clans[contra.clan];
    const r = c.res;
    const ellos = grupoClan(n > 0 ? n : hueste(this.adultos(contra.clan)), clan.name, clan.warlike, this.eraClan(contra.clan));
    const nuestros = grupoDormida(r, c.encargo === 4, c.nombre);
    const de: BandoId = { k: "colonia", ciudad };
    const rng = this.rng;
    const { res } = chocar(rng, { guerra: this.enlace?.guerraCon(contra) ?? -1, atacante: contra, defensor: de, nuestros, ellos, lugar: lugarDormida(), defiende: 0 }, this.difId, this.dif.lancesMax);
    const cu = contar(res, 0);
    let muertos = 0;
    for (let k = 0; k < cu.muerteSinNombre; k++) if (rng.int(100) >= this.dif.sobrevivePct) muertos++;
    muertos = Math.min(muertos, Math.max(0, r.pop - 2));
    const heridos = cu.grave + cu.muerteSinNombre - muertos;
    let comida = 0;
    if (res.cede === "nosotros") {
      comida = Math.floor((Math.floor(r.foodM / 1000) * CAMPANA.saqueoPct) / 100);
      r.foodM = Math.max(0, r.foodM - comida * 1000);
      r.stoneM = Math.max(0, r.stoneM - Math.floor((r.stoneM * CAMPANA.saqueoPct) / 100));
    }
    r.pop -= muertos;
    this.bajas(contra.clan, contar(res, 1).muerteSinNombre);
    const como = res.cede === "ellos" ? ASEDIO.aguantaron : res.cede === "nosotros" ? ASEDIO.cayeron : ASEDIO.parejo;
    const texto = ASEDIO.texto(c.nombre, clan.name, como, muertos, Math.max(0, heridos), comida);
    c.sucesos.push({ t: sim.tick, tipo: "asedio", muertos, comida, texto });
    ci.noticia(c, ASEDIO.titulo(c.nombre), texto, "mala");
    ci.anotar(c.id, texto, muertos ? 3 : 2);
    if (res.cede === "ellos") this.rencorContra(contra.clan, CAMPANA.rencorDerrota, ASEDIO.rencor(c.nombre, Math.floor(sim.tick / TICKS_PER_YEAR) + 1));
    this.enlace?.registrarChoque?.(this.enlace.guerraCon(contra), res, de, contra);
    this.version++;
    return res;
  }

  /**
   * Peaje de guerra: si la hueste cruza un camino nuestro (una ruta con nombre), al enemigo se le cierra el paso (rodea)
   * y, con el peaje pedido, los demás pagan el doble (agravio leve). Una vez por hueste.
   */
  private pasoPorCaminos(h: HuesteMundo): void {
    const car = caravanasOf(this.sim);
    if (!car || h.paso) return;
    const o = this.origen();
    const caminos = car.rutas.filter((r) => r.viajes >= CAMINO_DESDE && r.o === o.id);
    if (!caminos.length) return;
    let cruza = false;
    for (const r of caminos) {
      const b = car.celda(r.k, r.d);
      if (!b) continue;
      const dr = Math.max(1, cellDistance(o.x, o.y, b.x, b.y));
      for (let j = 0; j <= dr && !cruza; j++) {
        const rc = celdaDelDia(o.x, o.y, b.x, b.y, j, dr);
        for (let k = 0; k <= h.dias && !cruza; k++) {
          const hc = celdaDelDia(h.ox, h.oy, h.tx, h.ty, k, h.dias);
          if (cellDistance(rc.x, rc.y, hc.x, hc.y) <= CAMPANA.corteDist) cruza = true;
        }
      }
      if (cruza) break;
    }
    if (!cruza) return;
    h.paso = 1;
    const clan = this.clanNombre(h.a);
    const sim = this.sim;
    if ((this.enlace?.guerraCon({ k: "clan", clan: h.a }) ?? -1) >= 0) {
      h.dias += CAMPANA.rodeoDias;
      sim.say(HUESTE_MUNDO.rodeo(clan));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "campana:rodeo", x: HUESTE_MUNDO.rodeo(clan) });
      return;
    }
    if (!this.peaje) return;
    const piedra = h.n * CAMPANA.peajePiedra;
    sim.stock.stone += piedra;
    this.w.relate(h.a, CAMPANA.confianzaPeaje);
    this.rencorContra(h.a, CAMPANA.rencorPeaje, "les cobramos peaje de guerra");
    sim.say(HUESTE_MUNDO.peaje(clan, piedra));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "campana:peaje", x: HUESTE_MUNDO.peaje(clan, piedra) });
  }

  // ------------------------------------------------------------------ los aliados piden ayuda

  /** Si la hueste va contra un clan del círculo (confianza de amigos y cerca), pedirá ayuda. */
  private quizaAyuda(h: HuesteMundo): void {
    if (!this.dif.ayuda || !this.vivo(h.b)) return;
    const B = this.w.world.clans[h.b];
    if (this.w.relation[h.b] < CAMPANA.aliado || this.w.distance(B) > CAMPANA.aliadoDist) return;
    this.ayudas.push({ host: h.id, card: -1 });
  }

  private ayudasDelDia(): void {
    const sim = this.sim;
    for (const q of this.ayudas) {
      if (q.card !== -1) continue;
      const h = this.huestes.find((x) => x.id === q.host);
      if (!h || h.e >= 2 || !this.vivo(h.b)) {
        q.card = -2;
        continue;
      }
      if (!this.puedeCarta()) continue;
      const faltan = Math.max(1, Math.ceil((h.sale + h.dias * TICKS_PER_DAY - sim.tick) / TICKS_PER_DAY));
      const plan = this.plan("clan", h.b, "socorrer", h);
      const ok = plan.ok && plan.dias! <= faltan;
      const B = this.clanNombre(h.b);
      q.card = sim.addCard({
        title: AYUDA_ALIADO.titulo(B),
        text: corto(AYUDA_ALIADO.texto(B, this.clanNombre(h.a), h.n, faltan, ok ? listaCampana(plan.gente!.map((p) => this.nombre(p)), 4) : ""), TEXTO_MAX),
        options: AYUDA_ALIADO.opciones(CAMPANA.ayudaComida, ok),
        gravity: "neutra",
        cause: corto(AYUDA_ALIADO.causa(B), CAUSA_MAX),
        source: "campana:ayuda",
        auto: 0,
      });
      this.marcar(false);
      this.version++;
    }
    this.ayudas = this.ayudas.filter((q) => q.card !== -2);
  }

  private responderAyuda(q: AyudaPend, option: number): void {
    const sim = this.sim;
    const h = this.huestes.find((x) => x.id === q.host);
    this.version++;
    if (!h || !this.vivo(h.b)) return;
    const B = this.clanNombre(h.b);
    const A = this.clanNombre(h.a);
    if (option === 2) {
      const p = this.plan("clan", h.b, "socorrer", h);
      if (p.ok && h.e < 2) {
        const m = this.enviar(-1, { k: "colonia", ciudad: this.origen().id }, { k: "clan", clan: h.b }, "socorrer", p.gente!, p.comida!, h.b, h.id);
        if (m) return;
      }
      option = 1; // si ya no pueden ir, se manda comida
    }
    if (option === 1 && sim.stock.food >= CAMPANA.ayudaComida) {
      sim.stock.food -= CAMPANA.ayudaComida;
      this.w.relate(h.b, CAMPANA.confianzaComida);
      const co = comercioOf(sim);
      if (co) {
        co.fav[h.b] += CAMPANA.ayudaComida;
        co.version++;
      }
      sim.say(AYUDA_ALIADO.comida(B, CAMPANA.ayudaComida));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "campana:ayuda", x: AYUDA_ALIADO.cronicaComida(B, A) });
      return;
    }
    this.w.relate(h.b, CAMPANA.confianzaNegada);
    this.rencorContra(h.b, CAMPANA.rencorAyudaNegada, AYUDA_ALIADO.rencor);
    sim.say(AYUDA_ALIADO.negada(B));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "campana:ayuda_negada", x: AYUDA_ALIADO.cronicaNegada(B, A) });
  }

  // ------------------------------------------------------------------ el peligro que suman las huestes (cortan rutas)

  /** Peligro extra de una celda para las caravanas (registrado en `peligroExtra` de ciudades/caravanas.ts). */
  peligro(x: number, y: number): { ppm: number; causa: `hueste:${string}` } | null {
    for (const h of this.huestes) {
      if (h.e !== 1 && h.e !== 2) continue;
      if (cellDistance(h.x, h.y, x, y) <= CAMPANA.corteDist) return { ppm: this.dif.cortePpm, causa: `hueste:${this.clanNombre(h.a)}` };
    }
    return null;
  }

  // ------------------------------------------------------------------ el día

  run(): void {
    this.mundo();
    for (const m of this.marchas.slice()) this.marchar(m);
    this.ayudasDelDia();
  }

  // ------------------------------------------------------------------ lo que ven los demás tramos

  /** ¿El clan anda en guerra con otro (su hueste afuera)? 9a lo resta de sus ganas contra nosotros. */
  ocupado(c: number): boolean {
    return this.huestes.some((h) => h.e < 3 && (h.a === c || h.b === c));
  }

  /** Cuántos de los nuestros marchan (la ocasión de la regla 1: la colonia está más débil). */
  fuera(): number {
    let n = 0;
    for (const m of this.marchas) n += this.vivos(m).length;
    return n;
  }

  enCamino(): Marcha[] {
    const w = this.w.world.w;
    return this.marchas.map((m) => {
      const c = this.celdaDe(m);
      const llega = m.e === 2 ? m.tv + m.dias * TICKS_PER_DAY : m.sale + m.dias * TICKS_PER_DAY;
      return { id: m.id, guerra: m.guerra, de: { k: "colonia", ciudad: m.o }, contra: this.bando(m.ck, m.c), objetivo: m.objetivo, personas: [...m.gente], celda: c.y * w + c.x, llega };
    });
  }

  // ------------------------------------------------------------------ vista (mapa del mundo)

  /** ¿Se ve la hueste? Si se sabe de su guerra o pasa cerca de una ciudad nuestra. */
  private visible(h: HuesteMundo): boolean {
    if (this.sabida(h)) return true;
    const o = this.origen();
    if (cellDistance(o.x, o.y, h.x, h.y) <= 4) return true;
    const ci = ciudadesOf(this.sim);
    return !!ci?.ciudades.some((c) => c.x >= 0 && cellDistance(c.x, c.y, h.x, h.y) <= 3);
  }

  vista(): CampanaView {
    const now = this.sim.tick;
    const huestes: CampanaView["huestes"] = [];
    for (const h of this.huestes) {
      if (h.e === 3 || (h.e === 0 && now < h.sale - TICKS_PER_DAY) || !this.visible(h)) continue;
      const fase = h.e === 0 ? HUESTE_MUNDO.faseJunta : h.e === 1 ? HUESTE_MUNDO.faseMarcha : HUESTE_MUNDO.faseVuelve;
      huestes.push({ id: h.id, x: h.x, y: h.y, tx: h.e === 2 ? h.ox : h.tx, ty: h.e === 2 ? h.oy : h.ty, n: h.n, vuelve: h.e === 2, linea: HUESTE_MUNDO.fila(this.clanNombre(h.a), this.clanNombre(h.b), h.n, fase) });
    }
    const marchas = this.marchas.map((m) => {
      const c = this.celdaDe(m);
      const contra = m.ck === "clan" ? this.clanNombre(m.objetivo === "socorrer" ? m.aliado : m.c) : (this.destino("hija", m.c)?.nombre ?? "?");
      const fase = m.e === 0 ? MARCHA.faseIda : m.e === 1 ? MARCHA.faseEspera : MARCHA.faseVuelta;
      const fin = m.e === 2 ? m.tv + m.dias * TICKS_PER_DAY : m.sale + (2 * m.dias + 1) * TICKS_PER_DAY;
      return {
        id: m.id, x: c.x, y: c.y, tx: m.e === 2 ? m.ox : m.x, ty: m.e === 2 ? m.oy : m.y, n: this.vivos(m).length, vuelve: m.e === 2,
        linea: MARCHA.fila(listaNombres(m.nombres, 3), contra, fase, Math.max(1, Math.ceil((fin - now) / TICKS_PER_DAY))),
      };
    });
    // Rutas cortadas: los caminos nuestros que pasan por donde marcha una hueste (el hacha donde se cruzan).
    const cortes: CampanaView["cortes"] = [];
    const car = caravanasOf(this.sim);
    if (car && car.rutas.length) {
      const o = this.origen();
      for (const r of car.rutas) {
        if (r.o !== o.id) continue;
        const b = car.celda(r.k, r.d);
        if (!b) continue;
        const dr = Math.max(1, cellDistance(o.x, o.y, b.x, b.y));
        for (let j = 0; j <= dr; j++) {
          const rc = celdaDelDia(o.x, o.y, b.x, b.y, j, dr);
          const p = this.peligro(rc.x, rc.y);
          if (!p) continue;
          cortes.push({ x: rc.x, y: rc.y, linea: HUESTE_MUNDO.corta(p.causa.slice(7)) });
          break;
        }
      }
    }
    const marchar: CampanaView["marchar"] = [];
    if (this.enlace)
      for (const c of this.w.world.clans) {
        if (!this.vivo(c.id) || this.enlace.guerraCon({ k: "clan", clan: c.id }) < 0) continue;
        const p = this.plan("clan", c.id, "cobrar");
        marchar.push({ clan: c.id, ok: p.ok, causa: p.causa });
      }
    const oid = this.origen().id;
    const hayCaminos = !!car?.rutas.some((r) => r.viajes >= CAMINO_DESDE && r.o === oid);
    return { huestes, marchas, cortes, marchar, peaje: hayCaminos ? { on: this.peaje, linea: HUESTE_MUNDO.peajeLinea(this.peaje) } : null };
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    const d = { f: FORMAT, sig: this.sig, pj: this.peaje ? 1 : 0, ca: this.cartas, m: this.marchas, q: this.huestes, p: this.pedidos, ay: this.ayudas };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    if (d.f !== FORMAT) return;
    const arr = (v: unknown) => (Array.isArray(v) ? v : []);
    this.sig = Number.isInteger(d.sig) ? d.sig : 1;
    this.peaje = d.pj === 1;
    this.cartas = Number.isInteger(d.ca) ? d.ca : 0;
    this.marchas = arr(d.m);
    this.huestes = arr(d.q);
    this.pedidos = arr(d.p);
    this.ayudas = arr(d.ay);
  }
}

/** Qué lo hirió y, si la enfermería las da, las cláusulas de por qué murió. */
function conCausa(de: string, causa: readonly string[]): string {
  return causa.length ? `${de}; ${causa.join("; ")}` : de;
}

/** La causa del camino en palabras (las de las caravanas y las de las huestes). */
function causaTexto(c: string): string {
  if (c.startsWith("hueste:")) return `una hueste de los ${c.slice(7)}`;
  return { clan: "un clan belicoso", fieras: "las fieras", frio: "el frío", sed: "la sed", rio: "el río" }[c] ?? "el camino";
}

// ------------------------------------------------------------------ instalación

/**
 * El enlace con 9a: la guerra abierta con un clan (`Relaciones.guerraCon`), los nuestros que tiene como prenda (para
 * "liberar": vuelven con los que marchan, al día siguiente, por la vuelta de prendas de 9a) y el choque que suma peso.
 */
export function enlaceDe9a(sim: Sim, rel: Relaciones): GuerraEnlace {
  const clanDe = (guerra: number) => rel.guerras.find((g) => g.id === guerra && g.hasta < 0)?.c ?? -1;
  return {
    guerraCon: (b) => (b.k === "clan" ? (rel.guerraCon(b.clan)?.id ?? -1) : -1),
    cautivos: (guerra) => {
      const c = clanDe(guerra);
      return c < 0 ? [] : rel.prendas.filter((p) => p.c === c && p.nuestra).map((p) => p.persona);
    },
    liberados: (_guerra, personas) => {
      for (const p of rel.prendas) if (p.nuestra && personas.includes(p.persona)) p.hasta = Math.min(p.hasta, sim.tick);
      rel.version++;
    },
    registrarChoque: (guerra, res) => rel.registrarChoque(res, guerra),
  };
}

const modules = new WeakMap<Sim, Campana>();

export function campanaOf(sim: Sim): Campana | undefined {
  return modules.get(sim);
}

/**
 * Instala la campaña (después del exterior; sin mundo no hace nada). Registra `CampanaHook` en `ganchosDe(sim)`, el
 * peligro de las huestes en las caravanas, las órdenes `{ type: "campana" }`, el sistema diario y el bloque "campana".
 */
export function installCampana(sim: Sim, st: SystemsState): Campana | null {
  const w = worldOf(sim);
  const blob = sim.restoreBlobs?.[CAMPANA_BLOB];
  if (blob) delete sim.restoreBlobs![CAMPANA_BLOB];
  if (!w) return null;
  const mod = new Campana(sim, w, st);
  if (blob) {
    try {
      mod.restore(blob);
    } catch {
      /* bloque dañado: sin marchas ni huestes (la partida carga igual) */
    }
  }
  modules.set(sim, mod);
  w.campana = mod;
  const hook: CampanaHook = {
    enviar: (guerra, de, contra, objetivo, personas, comida) => {
      const m = mod.enviar(guerra, de, contra, objetivo, personas, comida);
      return m ? (mod.enCamino().find((q) => q.id === m.id) ?? null) : null;
    },
    enCamino: () => mod.enCamino(),
    asedioDormida: (ciudad, contra) => mod.asedio(ciudad, contra),
  };
  ganchosDe(sim).campana = hook;
  // Las guerras con la colonia son de 9a (src/core/guerra, instalada antes): el enlace se arma con `guerraOf`.
  const rel = guerraOf(sim);
  if (rel) mod.enlace = enlaceDe9a(sim, rel);
  peligroExtra.set(w.world, (x, y) => mod.peligro(x, y));
  sim.onCommand("campana", (_s, c: Command) => {
    if (c.type !== "campana") return;
    if (c.act === "marchar" && Number.isInteger(c.clan)) mod.pedir("clan", c.clan, c.objetivo);
    else if (c.act === "peaje") {
      mod.peaje = !!c.on;
      mod.version++;
    }
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") mod.choose(c.card, c.option);
  });
  sim.addSystem({ name: "campana", period: PERIOD, offset: OFFSET, run: () => mod.run() });
  // Parte 5: el asalto en su tierra corre cada tick (sin asalto no hace nada) y oye las órdenes a sus escuadras.
  sim.addSystem({ name: "asalto", period: 1, offset: 0, run: () => mod.asaltos() });
  sim.onCommand("batalla", (_s, c: Command) => {
    if (c.type === "batalla") mod.ordenAsalto(c.o);
  });
  sim.saveHooks.set(CAMPANA_BLOB, () => mod.serialize());
  return mod;
}
