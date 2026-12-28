/**
 * Fase 7c, tramo 2, "Los que van" (fichas 28 a 32 en docs/diseno.md, "Comercio"; decisión "Fase 7c, tramo 2").
 *
 *  - LA CARAVANA PROPIA: el jugador toca "Ir a tratar" en la ficha de un clan (o en 🏘 Pueblo, para otra ciudad) y llega
 *    una carta Sí/No con quién va (la voz del trato y sus cargadores), qué lleva (lo apartado que más vale allá:
 *    `Comercio.damosPara`), la comida del camino y el peligro con su causa. Si van, salen del mapa y vuelven con lo que
 *    trajeron, lo que pasó y lo que contaron. Nunca van la Voz de la sociedad, quien tiene cosas a su nombre (su herencia
 *    no se abre por un viaje), una embarazada, alguien en crisis ni el único que sabe algo (su saber se perdería).
 *  - EL CAMINO: cada día de marcha corre el riesgo de la celda que cruza (`riesgoCelda` de la 7b, con su causa) bajado
 *    por lo que se conoce la ruta. Un percance mata a uno (se sabe al volver) o se lleva un cuarto de la carga.
 *  - ALLÁ: tratan solos con lo que pide el clan (`pideDe`), sin el recargo del camino (lo cargamos nosotros); lo que no
 *    alcanzan a traer queda a favor en la cuenta. Con una ciudad del pueblo, comida por piedra a precio justo.
 *  - LA RUTA se aprende con cada viaje (senda, camino con nombre) y es peligrosa un tiempo donde murió alguien.
 *  - LA DEUDA QUE SE HEREDA: lo que se le debe a un clan es palabra de la voz del trato; si muere, un clan amigo perdona
 *    la mitad y si no, la hereda su hijo o hija mayor, su pareja o, con la ley "a quien lo trabaja", la nueva voz.
 *
 * Determinismo: el azar del camino sale de `sim.stream("caravanas")`. Los días se cuentan desde la salida: si la ciudad
 * duerme (7b), la caravana sigue al despertar donde iba. Estado en su bloque ("comercio-rutas", JSON).
 * COSTO: una cuenta por día por caravana (una a la vez) y un recorrido de las deudas por clan.
 */
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_YEAR, TICKS_PER_SEASON } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { worldOf, type RutasView } from "../world";
import { cellDistance } from "../world/eval";
import { celdaDelDia, riesgoCelda, type CausaCamino } from "../ciudades/caravanas";
import { ciudadesOf } from "../ciudades";
import { sociedadOf } from "../sociedad";
import { saberOf } from "../saber";
import { People, RelKind, MAX_RELATIONS } from "../people";
import { ADULT_AGE } from "../people/life";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { kill } from "../systems/needs";
import { releaseJob } from "../systems/jobs";
import type { SystemsState } from "../systems/state";
import { comercioOf, lista, SOCIAL, type Comercio, type Linea } from ".";
import { lineaRecibimos, lineaPiezaRecibimos, pideDe, meta, tiene, estacion, aplicar, base, bienDe } from "./valor";
import { Cat, CATS, NUM_CATS, LE_FALTA, TIENE, COMIDA_LOTES_RECIBIMOS, COMIDA_LOTES_DAMOS, TABUES, APRECIAN, AGRAVIO_CIERRA } from "../../content/comercio";
import {
  VAN_MAX,
  CARGAS_POR_PERSONA,
  QUEDAN_MIN,
  QUEDA_COMIDA_DIAS,
  VAN_EDAD_MAX,
  DIAS_MAX,
  RUTA_POR_VIAJE,
  RUTA_VIAJES_TOPE,
  CAMINO_DESDE,
  PELIGROSA_DIAS,
  PERCANCE_MATA,
  PERCANCE_CARGA,
  DEUDA_HEREDA_DESDE,
  PERDONA_CONFIANZA,
  riesgoPalabra,
  causaCamino,
  VAN,
  VUELTA,
  CUENTAN,
  RUTA,
  DEUDA,
} from "../../content/caravanas";
import { listaNombres } from "../../content/ciudades";
import { MIRAR, RUINAS_VISITA } from "../../content/visita";
import { MATERIALES } from "../../content/formas";

export const RUTAS_BLOB = "comercio-rutas";
const FORMAT = 1;
const PERIOD = TICKS_PER_DAY;
const OFFSET = TICKS_PER_DAY - 611;
const XP_VIAJE = 250;
/** Topes de las cartas (los de toda la partida). */
const TEXTO_MAX = 230;
const CAUSA_MAX = 120;
/** Habilidad de combate (índice en SKILLS): con camino peligroso va primero quien sabe pelear. */
const COMBATE = 5;
/** Riesgo de todo el viaje desde el que va uno más. */
const PPM_GUARDIA = 200_000;

/** Destino: 0 un clan, 1 una ciudad del pueblo. */
export type Tipo = 0 | 1;

/** Una ruta aprendida: de la ciudad `o` al destino (`k`, `d`), cuántos viajes la anduvieron y si es peligrosa. */
export interface Ruta {
  o: number;
  k: Tipo;
  d: number;
  viajes: number;
  /** Tick hasta el que es peligrosa (murió alguien en ella). */
  mala: number;
  nombre: string;
}

/** Una caravana propia en camino. */
export interface Viaje {
  id: number;
  o: number;
  ox: number;
  oy: number;
  k: Tipo;
  d: number;
  x: number;
  y: number;
  /** Días de ida (la vuelta tarda lo mismo y allá se queda uno). */
  dias: number;
  sale: number;
  /** Días ya andados (0 .. 2·dias + 1). */
  hecho: number;
  gente: number[];
  nombres: string[];
  guia: number;
  nivel: number;
  lleva: Linea[];
  dado: Linea[];
  trae: Linea[];
  comida: number;
  /** Los que murieron en el camino, con su causa (se aplica al volver). */
  muertos: [number, CausaCamino][];
  percances: string[];
  cuentan: string[];
  /** Lo que devolvieron por un tabú (vuelve a casa). */
  devuelto: Linea[];
  /** Ciudades vecinas, parte 2: fueron solo a mirar (no había nada que llevar). Se escribe solo si es 1. */
  mi?: 1;
  /** Ciudades vecinas, parte 4: los saberes que vieron allá y nosotros no (se traen al volver). Se escribe solo si hay. */
  vi?: string[];
  /** Ciudades vecinas, parte 2: días de más que se quedan allá ("Que se queden un día más", hasta `QUEDAR_MAX`). */
  q?: number;
  /** Ciudades vecinas, cabo de las ruinas: van a las ruinas de un clan caído (va con `mi`). Se escribe solo si es 1. */
  ru?: 1;
  /** Cabo de las ruinas: lo que hallaron allá y se trae al volver (vecinos/ruinas.ts, `Hallazgo`). Solo si hay. */
  rh?: number[][];
}

/** Ciudades vecinas, parte 2: días de más que se pueden quedar en la ciudad de un clan. */
export const QUEDAR_MAX = 3;
/** Último día (índice) del viaje: ida, los días allá y la vuelta. */
export const finDe = (v: Viaje): number => 2 * v.dias + (v.q ?? 0);

interface Pedido {
  card: number;
  k: Tipo;
  d: number;
}

/** Lo que se armaría para una caravana (o por qué no). */
export interface Plan {
  ok: boolean;
  causa: string;
  gente?: number[];
  guia?: number;
  nivel?: number;
  lleva?: Linea[];
  comida?: number;
  dias?: number;
  /** Riesgo sumado de ida y vuelta (ppm) y la causa de la celda más peligrosa. */
  ppm?: number;
  peor?: CausaCamino;
  /** Ciudades vecinas, parte 2: van solo a mirar. */
  mirar?: boolean;
  /** Cabo de las ruinas: van a las ruinas de un clan caído. */
  ruina?: boolean;
}

const estDe = (tick: number) => Math.floor((tick % TICKS_PER_YEAR) / TICKS_PER_SEASON);

/** Línea de un lote entre ciudades del pueblo: lo que es y la estación (precio justo, sin más cláusulas). */
export function lineaCiudad(cat: Cat, n: number, est: number): Linea {
  const cl = [base(cat, n)];
  const e = estacion(cat, est);
  if (e) cl.push(e);
  return { cat, n, v: aplicar(cl), cl };
}

export class Caravanas {
  viajes: Viaje[] = [];
  pedidos: Pedido[] = [];
  rutas: Ruta[] = [];
  sig = 1;
  primera = false;
  /** Por clan: de quién es la palabra de lo que se le debe (persona + 1; −1 de todos; 0 nadie) y de quién se heredó. */
  fiador: number[];
  heredo: number[];
  version = 0;
  /** Fase 8 (src/core/exterior): lo que vieron en el camino de lo que pasa fuera (rumores fieles); líneas para "cuentan". */
  cuentanHook: ((v: Viaje) => string[]) | null = null;
  /** Enfermería E4: volvieron a casa (`vivos`: las personas que llegaron). Sin guardar. */
  vueltaHook: ((v: Viaje, vivos: number[]) => void) | null = null;
  /** Ciudades vecinas, parte 2 (vecinos/): ¿se puede ir a mirar al clan `c` sin llevar nada? Sin guardar. */
  mirarHook: ((c: number) => boolean) | null = null;
  /** Ciudades vecinas, parte 2: llegaron a un clan (la ficha anota que la vimos). Sin guardar. */
  llegaHook: ((v: Viaje) => void) | null = null;
  /** Cabo de las ruinas (vecinos/): ¿se puede ir a las ruinas del clan caído `c`? (no si otra familia las pobló). Sin guardar. */
  ruinaHook: ((c: number) => boolean) | null = null;

  constructor(
    readonly sim: Sim,
    readonly co: Comercio,
    readonly st: SystemsState,
  ) {
    const n = co.world.world.clans.length;
    this.fiador = new Array(n).fill(0);
    this.heredo = new Array(n).fill(0);
  }

  // ------------------------------------------------------------------ dónde

  /** La ciudad que se mira y su celda del mundo. */
  origen(): { id: number; x: number; y: number } {
    const ci = ciudadesOf(this.sim);
    const e = ci?.entry(ci.actual);
    if (ci && e && e.x >= 0) return { id: ci.actual, x: e.x, y: e.y };
    return { id: ci?.actual ?? 0, x: this.co.world.x, y: this.co.world.y };
  }

  celda(k: Tipo, d: number): { x: number; y: number } | null {
    if (k === 0) {
      const c = this.co.world.world.clans[d];
      return c ? { x: c.x, y: c.y } : null;
    }
    const e = ciudadesOf(this.sim)?.entry(d);
    return e && e.x >= 0 ? { x: e.x, y: e.y } : null;
  }

  destino(k: Tipo, d: number): string {
    if (k === 0) return `los ${this.co.world.world.clans[d]?.name ?? "?"}`;
    return ciudadesOf(this.sim)?.entry(d)?.nombre ?? "?";
  }

  ruta(o: number, k: Tipo, d: number): Ruta | undefined {
    return this.rutas.find((r) => r.o === o && r.k === k && r.d === d);
  }

  /** Riesgo de un día (ppm) en la celda, bajado por lo que se conoce la ruta, y su causa. */
  riesgo(x: number, y: number, r: Ruta | undefined): { ppm: number; causa: CausaCamino } {
    const q = riesgoCelda(this.co.world.world, x, y, false);
    const viajes = Math.min(RUTA_VIAJES_TOPE, r?.viajes ?? 0);
    return { ppm: Math.floor((q.ppm * 100) / (100 + RUTA_POR_VIAJE * viajes)), causa: q.causa };
  }

  // ------------------------------------------------------------------ quién va y qué lleva

  /**
   * Quiénes pueden ir: adultos N0 de hasta VAN_EDAD_MAX años, sin crisis ni embarazo, que no sean la Voz de la sociedad,
   * no tengan cosas a su nombre y no sean el único que sabe algo. En orden de persona.
   */
  aptos(): { aptos: number[]; adultos: number; portadores: Int32Array } {
    const sim = this.sim;
    const pe = sim.people instanceof People ? sim.people : null;
    if (!pe) return { aptos: [], adultos: 0, portadores: new Int32Array(0) };
    const ag = sim.agents;
    const so = sociedadOf(sim);
    const sab = saberOf(sim);
    const D = DESCUBRIMIENTOS.length;
    const vivos: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) vivos.push(ag.nameId[a]);
    vivos.sort((a, b) => a - b);
    const portadores = new Int32Array(D);
    if (sab) for (const p of vivos) for (let d = 0; d < D; d++) if (sab.knows(p, d)) portadores[d]++;
    const duenos = new Set<number>();
    if (so) for (const c of so.cosas) if (c.d >= 0) duenos.add(c.d);
    let adultos = 0;
    const aptos: number[] = [];
    for (const p of vivos) {
      const age = pe.ageOf(p);
      if (age < ADULT_AGE) continue;
      adultos++;
      const a = pe.agentOf[p];
      if (a < 0 || ag.tier[a] !== Tier.Detailed || age > VAN_EDAD_MAX || pe.inBreak(p) || pe.pregUntil[p] > 0) continue;
      if (so && (so.voz === p || duenos.has(p))) continue;
      let unico = false;
      if (sab) for (let d = 0; d < D && !unico; d++) if (portadores[d] <= 1 && sab.knows(p, d)) unico = true;
      if (!unico) aptos.push(p);
    }
    return { aptos, adultos, portadores };
  }

  /** Lo apartado que llevaría una caravana a una ciudad del pueblo: comida si allá tienen menos por cabeza, si no piedra. */
  private llevaCiudad(d: number): Linea[] {
    const ci = ciudadesOf(this.sim);
    if (!ci) return [];
    const ex = this.co.fuente.existencias();
    const t = ci.tiene(d);
    const aqui = Math.floor(this.sim.stock.food) / Math.max(1, this.sim.agents.alive);
    const alla = t.comida / Math.max(1, t.pop);
    const cat = alla < aqui ? Cat.Comida : Cat.Piedra;
    const e = ex.find((q) => q.cat === cat);
    const lotes = Math.min(e ? this.co.apartado(e) : 0, cat === Cat.Comida ? COMIDA_LOTES_DAMOS : VAN_MAX * CARGAS_POR_PERSONA);
    const est = estDe(this.sim.tick);
    return lotes > 0 ? [lineaCiudad(cat, lotes * CATS[cat].lote, est)] : [];
  }

  /** ¿Se puede mandar una caravana a (k, d) desde la ciudad que se mira? Sin efectos: lo usan las vistas. */
  plan(k: Tipo, d: number): Plan {
    const sim = this.sim;
    const co = this.co;
    const no = (causa: string): Plan => ({ ok: false, causa });
    if (sim.saber && !sim.saber.unlocked("caravana_propia")) return no(VAN.sinSaber);
    if (this.viajes.length || this.pedidos.length) return no(VAN.yaVan);
    const o = this.origen();
    const cel = this.celda(k, d);
    if (!cel) return no(VAN.disperso);
    // Cabo de las ruinas: a un clan caído se puede ir a mirar sus ruinas (si nadie las volvió a poblar).
    const ruina = k === 0 && !!co.world.gone[d];
    if (ruina && !this.ruinaHook?.(d)) return no(VAN.disperso);
    if (k === 0) {
      const agr = ruina ? null : co.agravioPide(d);
      if (agr && agr.p >= AGRAVIO_CIERRA) return no(VAN.cerrado(co.world.world.clans[d].name, agr.x));
    } else if (d === o.id) return no(VAN.aqui);
    const dias = Math.max(1, cellDistance(o.x, o.y, cel.x, cel.y));
    if (dias > DIAS_MAX) return no(VAN.lejos(dias));
    // Lo que se lleva: lo apartado que más vale allá (nunca lo que su tierra da, ni lo de Nunca, ni un tabú sabido).
    let lleva: Linea[];
    if (ruina) lleva = [];
    else if (k === 0) {
      const bioma = co.bioma(d);
      lleva = co.damosPara(d, 1_000_000, co.fuente.existencias(), (cat) => tiene(bioma, cat)).damos; // C5e: con la materia de bestia, a su precio de lo raro
    } else lleva = this.llevaCiudad(d);
    lleva = lleva.slice(0, VAN_MAX * CARGAS_POR_PERSONA);
    // Ciudades vecinas, parte 2: sin nada que llevar, a un clan se puede ir solo a mirar (van dos).
    const mirar = ruina || (!lleva.length && k === 0 && !!this.mirarHook?.(d));
    if (!lleva.length && !mirar) return no(VAN.nada(this.destino(k, d)));
    const { aptos, adultos, portadores } = this.aptos();
    const pe = sim.people as People;
    if (!aptos.length) return no(VAN.sinVoz);
    let guia = aptos[0];
    for (const p of aptos) if (pe.skillLevel(p, SOCIAL) > pe.skillLevel(guia, SOCIAL)) guia = p;
    const resto = aptos.filter((p) => p !== guia).sort((a, b) => pe.skillLevel(b, COMBATE) - pe.skillLevel(a, COMBATE) || a - b);
    // El peligro del camino (ida y vuelta) con lo que se conoce la ruta; si es peligroso, va uno más.
    const r = this.ruta(o.id, k, d);
    let ppm = 0;
    let peor: CausaCamino = "fieras";
    let max = -1;
    for (let j = 0; j < dias; j++) {
      const c = celdaDelDia(o.x, o.y, cel.x, cel.y, j, dias);
      const q = this.riesgo(c.x, c.y, r);
      ppm += 2 * q.ppm;
      if (q.ppm > max) (max = q.ppm), (peor = q.causa);
    }
    let cargadores = Math.max(1, Math.ceil(lleva.length / CARGAS_POR_PERSONA) - 1);
    if (ppm >= PPM_GUARDIA) cargadores++;
    cargadores = Math.min(cargadores, VAN_MAX - 1, resto.length);
    if (cargadores < 1 || adultos - 1 - cargadores < QUEDAN_MIN) return no(VAN.pocos);
    // Que en casa quede al menos uno que sepa cada cosa (dos que saben lo mismo no van juntos).
    const sab = saberOf(sim);
    const D = portadores.length;
    const lleva1 = (p: number) => {
      if (sab) for (let d = 0; d < D; d++) if (sab.knows(p, d) && portadores[d] <= 1) return false;
      if (sab) for (let d = 0; d < D; d++) if (sab.knows(p, d)) portadores[d]--;
      return true;
    };
    lleva1(guia);
    const gente = [guia];
    for (const p of resto) if (gente.length <= cargadores && lleva1(p)) gente.push(p);
    if (gente.length - 1 < cargadores) return no(VAN.pocos);
    // La comida del camino: una ración por persona y día. En casa tienen que quedar los días de los que se quedan.
    const comida = gente.length * (2 * dias + 1);
    const llevaComida = lleva.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0);
    const quedan = Math.max(0, sim.agents.alive - gente.length);
    const hay = Math.floor(sim.stock.food) - llevaComida;
    const pide = comida + quedan * QUEDA_COMIDA_DIAS;
    if (hay < pide) return no(VAN.comida(Math.max(0, hay), pide));
    return { ok: true, causa: "", gente, guia, nivel: pe.skillLevel(guia, SOCIAL), lleva, comida, dias, ppm, peor, ...(mirar ? { mirar } : {}), ...(ruina ? { ruina } : {}) };
  }

  /** Lo que pagan bien allá (la línea que más rinde sobre lo que es), para la causa de la carta. */
  private pagan(k: Tipo, d: number, lleva: readonly Linea[]): string {
    if (k === 1) return VAN.paganCiudad(this.destino(k, d));
    let best = lleva[0];
    for (const l of lleva) if (l.v * best.cl[0].p > best.v * l.cl[0].p) best = l;
    return VAN.pagan(this.destino(k, d), lista([best]));
  }

  /** "Ir a tratar": la carta Sí/No con quién va, qué lleva y el peligro. */
  pedir(k: Tipo, d: number): void {
    const sim = this.sim;
    const p = this.plan(k, d);
    if (!p.ok) return sim.say(p.causa);
    const nombres = p.gente!.map((q) => this.nombre(q));
    const quienes = `${nombres[0]} (habla por la colonia)${nombres.length > 1 ? ` con ${nombres.slice(1).join(" y ")}` : ""}`;
    const destino = this.destino(k, d);
    const M = p.ruina ? RUINAS_VISITA : MIRAR;
    const card = sim.addCard({
      title: p.mirar ? M.titulo(destino) : VAN.titulo(destino),
      text: corto(p.mirar ? M.texto(quienes, p.comida!, 2 * p.dias! + 1) : VAN.texto(quienes, lista(p.lleva!), p.comida!, p.dias!), TEXTO_MAX),
      options: [...VAN.opciones],
      gravity: "neutra",
      cause: corto(p.mirar ? M.causa(riesgoPalabra(p.ppm!), causaCamino(p.peor!)) : VAN.causa(this.pagan(k, d, p.lleva!), riesgoPalabra(p.ppm!), causaCamino(p.peor!)), CAUSA_MAX),
      personId: p.guia,
      source: "comercio:caravana",
    });
    this.pedidos.push({ card, k, d });
    this.version++;
  }

  /** Respuesta a la carta (1 = que vayan). False si la carta no es de este módulo. */
  choose(card: number, option: number): boolean {
    const i = this.pedidos.findIndex((q) => q.card === card);
    if (i < 0) return false;
    const q = this.pedidos.splice(i, 1)[0];
    this.version++;
    if (option !== 1) {
      this.sim.say(VAN.no);
      return true;
    }
    // Lo de ahora (pudo cambiar desde la carta): si ya no se puede, no salen.
    const p = this.plan(q.k, q.d);
    if (!p.ok || !this.co.disponible(p.lleva!)) {
      this.sim.say(`${VAN.yaNo}${p.ok ? "" : ` ${p.causa}`}`);
      return true;
    }
    this.salir(q.k, q.d, p);
    return true;
  }

  private salir(k: Tipo, d: number, p: Plan): void {
    const sim = this.sim;
    const co = this.co;
    for (const l of p.lleva!) if (!(l.mt !== undefined ? !!co.fuente.sacarMateria?.(l.mt, l.n) : l.pz && co.fuente.sacarPieza ? co.fuente.sacarPieza(l.pz) : co.fuente.sacar(l.cat, l.n))) return sim.say(VAN.yaNo);
    sim.stock.food -= p.comida!;
    const cout = p.lleva!.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0);
    if (cout && k === 0) {
      co.comidaQuePuedeEntrar(); // rueda el año de las cuentas
      co.stats.comidaOut += cout;
      co.stats.comidaOutAño += cout;
    }
    const pe = sim.people as People;
    const nombres: string[] = [];
    for (const q of p.gente!) {
      nombres.push(this.nombre(q));
      const a = pe.agentOf[q];
      if (a < 0) continue;
      releaseJob(sim, this.st, a);
      this.st.extra.clearPath(a);
      sim.agents.remove(a);
    }
    const o = this.origen();
    const cel = this.celda(k, d)!;
    const v: Viaje = {
      id: this.sig++, o: o.id, ox: o.x, oy: o.y, k, d, x: cel.x, y: cel.y, dias: p.dias!, sale: sim.tick, hecho: 0,
      gente: [...p.gente!], nombres, guia: p.guia!, nivel: p.nivel!, lleva: p.lleva!, dado: [], trae: [], comida: p.comida!,
      muertos: [], percances: [], cuentan: [], devuelto: [],
      ...(p.mirar ? { mi: 1 as const } : {}),
      ...(p.ruina ? { ru: 1 as const } : {}),
    };
    this.viajes.push(v);
    if (!this.ruta(o.id, k, d)) this.rutas.push({ o: o.id, k, d, viajes: 0, mala: 0, nombre: "" });
    const destino = this.destino(k, d);
    sim.say(VAN.sale(listaNombres(nombres, 4), destino, 2 * v.dias + 1));
    if (!this.primera) {
      this.primera = true;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: v.guia, s: "trato:caravana_primera", x: VAN.cronicaPrimera(sim.names[v.guia] ?? "Alguien", destino) });
    }
    co.version++;
    this.version++;
  }

  nombre(p: number): string {
    return (this.sim.names[p] ?? "Alguien").split(" ")[0];
  }

  // ------------------------------------------------------------------ el camino

  /** Una vez por día: cada caravana anda los días que le tocan (varios si su ciudad durmió) y vuelve. */
  run(): void {
    const sim = this.sim;
    for (const v of this.viajes.slice()) {
      const dia = Math.floor((sim.tick - v.sale) / TICKS_PER_DAY);
      // Cabo de las ruinas: a las ruinas se llega al empezar el día de allá (lo que hallan se ve al entrar a mirar).
      while ((v.hecho < dia || (v.ru && v.hecho === v.dias && dia >= v.dias)) && v.hecho <= finDe(v)) {
        this.paso(v, v.hecho);
        v.hecho++;
        this.version++;
      }
      if (v.hecho > finDe(v)) this.volver(v);
    }
    this.deudas();
  }

  /** Celda del día `j` del viaje (ida, allá o vuelta). */
  celdaDia(v: Viaje, j: number): { x: number; y: number } {
    if (j < v.dias) return celdaDelDia(v.ox, v.oy, v.x, v.y, j, v.dias);
    if (j <= v.dias + (v.q ?? 0)) return { x: v.x, y: v.y };
    return celdaDelDia(v.x, v.y, v.ox, v.oy, j - v.dias - 1 - (v.q ?? 0), v.dias);
  }

  vivos(v: Viaje): number[] {
    return v.gente.filter((p) => !v.muertos.some((m) => m[0] === p));
  }

  private paso(v: Viaje, j: number): void {
    if (j === v.dias) {
      if (this.vivos(v).length) this.alla(v);
      return;
    }
    if (j > v.dias && j <= v.dias + (v.q ?? 0)) return; // ciudades vecinas, parte 2: los días de más, allá
    if (!this.vivos(v).length) return;
    const c = this.celdaDia(v, j);
    const q = this.riesgo(c.x, c.y, this.ruta(v.o, v.k, v.d));
    this.percance(v, q.ppm, q.causa, j < v.dias ? v.lleva : v.trae);
  }

  /** El azar del día: muere uno (una vez de cada PERCANCE_MATA) o se pierde un cuarto de la carga. */
  private percance(v: Viaje, ppm: number, causa: CausaCamino, carga: Linea[]): void {
    if (ppm <= 0) return;
    const r = this.sim.stream("caravanas");
    if (r.int(1_000_000) >= ppm) return;
    const vivos = this.vivos(v);
    const mata = r.int(PERCANCE_MATA) === 0 || !carga.length;
    // Fase 8e, tramo C4: una Grande no mata a nadie todavía (regla del 23-12-2026): en su territorio solo se pierde carga.
    if (mata && causa === "bestia") {
      if (carga.length) {
        const perdido = perder(carga, Math.max(1, Math.ceil(unidades(carga) / PERCANCE_CARGA)));
        if (perdido.length) v.percances.push(VUELTA.perdio(lista(perdido), causa));
      }
      return;
    }
    if (mata) {
      const p = vivos[r.int(vivos.length)];
      v.muertos.push([p, causa]);
      v.percances.push(VUELTA.murio(this.nombre(p), causa));
      const ru = this.ruta(v.o, v.k, v.d);
      if (ru) ru.mala = this.sim.tick + PELIGROSA_DIAS * TICKS_PER_DAY;
      return;
    }
    const perdido = perder(carga, Math.max(1, Math.ceil(unidades(carga) / PERCANCE_CARGA)));
    if (perdido.length) v.percances.push(VUELTA.perdio(lista(perdido), causa));
  }

  /** Llegaron: tratan solos (clan) o cambian a precio justo (ciudad). */
  private alla(v: Viaje): void {
    if (v.k === 1) return this.allaCiudad(v);
    const co = this.co;
    const w = co.world;
    const c = v.d;
    const clan = w.world.clans[c];
    // Cabo de las ruinas: allá no hay con quién tratar; vecinos/ elige lo que hallan.
    if (clan && v.ru) return this.llegaHook?.(v);
    if (!clan || w.gone[c]) return;
    this.llegaHook?.(v); // ciudades vecinas, parte 2: la ficha anota que la vimos
    // Un tabú que no sabíamos se rompe allá: devuelven lo ofendido y queda el agravio (desde ahí se sabe).
    const j = co.tabuRoto(c, v.lleva);
    if (j >= 0) {
      const t = co.tabuDe(c, j);
      co.tab[c] |= 1 << j;
      v.devuelto = v.lleva.filter((l) => TABUES[t].toca(bienDe(l.cat, l.pz, l.mt)));
      v.lleva = v.lleva.filter((l) => !v.devuelto.includes(l));
      v.cuentan.push(VUELTA.tabu(clan.name, TABUES[t].frase));
      co.agraviar(c, "tabu", TABUES[t].frase);
    }
    // Lo que nota la voz allá (con oído o alguien de ese clan): se cuenta al volver.
    const antes = co.tab[c];
    co.notarTabues(c, { person: v.guia, agent: -1, nivel: v.nivel });
    for (let q = 0; q < 2; q++) if (co.tab[c] & ~antes & (1 << q)) v.cuentan.push(CUENTAN.tabu(this.nombre(v.guia), clan.name, TABUES[co.tabuDe(c, q)].frase));
    const D = v.lleva.reduce((s, l) => s + l.v, 0);
    if (D > 0) {
      const pide = pideDe(w.relation[c], co.fav[c], co.esMudo(c) ? 0 : v.nivel, false, co.agravioPide(c));
      const rmax = Math.floor((D * 100) / meta(pide));
      v.trae = this.recibir(c, rmax, v.lleva, this.vivos(v).length * CARGAS_POR_PERSONA);
      const R = v.trae.reduce((s, l) => s + l.v, 0);
      v.dado = v.lleva;
      v.lleva = [];
      co.fav[c] += D - R;
      w.relate(c, 3);
      w.trades[c]++;
      co.stats.tratos++;
      // C5e: lo raro de las bestias, contado al volver con su precio ("los X pagaron la piel blanca como cosa rara").
      const raras = v.dado.filter((l) => l.mt !== undefined);
      if (raras.length) {
        const r = raras.reduce((a, b) => ((b.cl.find((q) => q.k === "rareza")?.p ?? 0) > (a.cl.find((q) => q.k === "rareza")?.p ?? 0) ? b : a));
        v.cuentan.unshift(CUENTAN.rareza(clan.name, `${raras.filter((l) => l.mt === r.mt).reduce((s, l) => s + l.n, 0)} de ${MATERIALES[r.mt!]?.nombre ?? "lo de la bestia"}`, r.cl.find((q) => q.k === "rareza")?.p ?? 100));
      }
      for (const l of v.dado) {
        const h = c * NUM_CATS + l.cat;
        co.hz[h] = Math.min(255, co.hz[h] + 1);
        co.stats.dados[l.cat] = (co.stats.dados[l.cat] ?? 0) + 1;
      }
      if (co.esMudo(c)) co.mudos[c] = Math.min(255, co.mudos[c] + 1);
      co.version++;
    }
    // Lo que cuentan: es el estado del clan y del mundo, no un rumor.
    const bioma = co.bioma(c);
    const falta = LE_FALTA[bioma]?.[0];
    if (falta) v.cuentan.push(CUENTAN.falta(clan.name, CATS[falta[0]].nombre));
    const ap = co.cultura(c).aprecian[0];
    if (ap !== undefined) v.cuentan.push(CUENTAN.aprecian(clan.name, APRECIAN[ap].frase));
    let otro = -1;
    let od = 1e9;
    for (const k of w.world.clans) {
      if (k.id === c || w.gone[k.id]) continue;
      const dd = cellDistance(k.x, k.y, clan.x, clan.y);
      if (dd < od) (od = dd), (otro = k.id);
    }
    if (otro >= 0) {
      const ok = w.world.clans[otro];
      v.cuentan.push(ok.warlike ? CUENTAN.seArman(ok.name) : CUENTAN.masAlla(ok.name, Math.max(1, od)));
    }
  }

  /**
   * Lo que el clan da a cambio, hasta `rmax` y `cargas` lotes: lo que su tierra da, primero lo que más nos falta, sin lo
   * que les llevamos; la comida con sus topes (cimiento 20, ECON-01). Sin el recargo del camino.
   */
  private recibir(c: number, rmax: number, lleva: readonly Linea[], cargas: number): Linea[] {
    const co = this.co;
    const ex = co.fuente.existencias();
    const bioma = co.bioma(c);
    const falta = (cat: Cat) => {
      const e = ex.find((q) => q.cat === cat);
      return e ? Math.max(0, Math.ceil((e.reserva - e.tiene) / CATS[cat].lote)) : 0;
    };
    const suyas = (TIENE[bioma] ?? []).filter((cat) => !lleva.some((l) => l.cat === cat));
    const orden = [...suyas].sort((a, b) => falta(b) - falta(a) || suyas.indexOf(a) - suyas.indexOf(b));
    const comidaMax = Math.min(COMIDA_LOTES_RECIBIMOS, Math.floor(co.comidaQuePuedeEntrar() / CATS[Cat.Comida].lote));
    const est = estDe(this.sim.tick);
    const n = new Map<Cat, number>();
    const linea = (cat: Cat, k: number): Linea => {
      const pz = co.piezaDeAfuera(c, cat);
      return pz ? lineaPiezaRecibimos(pz, k, 0) : co.comidaSeca(c, lineaRecibimos(cat, k * CATS[cat].lote, 0, est), false);
    };
    const total = () => [...n].reduce((s, [cat, k]) => s + (k > 0 ? linea(cat, k).v : 0), 0);
    let usadas = 0;
    for (let vuelta = 0; vuelta < 16 && usadas < cargas; vuelta++) {
      let puso = false;
      for (const cat of orden) {
        if (usadas >= cargas) break;
        const k = n.get(cat) ?? 0;
        if (cat === Cat.Comida && k >= comidaMax) continue;
        n.set(cat, k + 1);
        if (total() > rmax) {
          n.set(cat, k);
          continue;
        }
        usadas++;
        puso = true;
      }
      if (!puso) break;
    }
    return orden.filter((cat) => (n.get(cat) ?? 0) > 0).map((cat) => linea(cat, n.get(cat)!));
  }

  /** Con una ciudad del pueblo: lo que llevamos por lo que a ella le sobra de lo otro, a precio justo de la estación. */
  private allaCiudad(v: Viaje): void {
    const ci = ciudadesOf(this.sim);
    const e = ci?.entry(v.d);
    if (!ci || !e || v.d === ci.actual) return;
    const est = estDe(this.sim.tick);
    const D = v.lleva.reduce((s, l) => s + l.v, 0);
    const llevaC = v.lleva.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0);
    const llevaP = v.lleva.filter((l) => l.cat === Cat.Piedra).reduce((s, l) => s + l.n, 0);
    const otra = llevaC > 0 ? Cat.Piedra : Cat.Comida;
    const s = ci.sobra(v.d);
    const hay = otra === Cat.Comida ? s.comida : s.piedra;
    const cargas = this.vivos(v).length * CARGAS_POR_PERSONA;
    const lote = CATS[otra].lote;
    let lotes = 0;
    while (lotes < cargas && (lotes + 1) * lote <= hay && lineaCiudad(otra, (lotes + 1) * lote, est).v <= D) lotes++;
    v.trae = lotes ? [lineaCiudad(otra, lotes * lote, est)] : [];
    const R = v.trae.reduce((q, l) => q + l.v, 0);
    ci.intercambio(v.d, { comida: llevaC, piedra: llevaP }, { comida: otra === Cat.Comida ? lotes * lote : 0, piedra: otra === Cat.Piedra ? lotes * lote : 0 }, D, R);
    v.dado = v.lleva;
    v.lleva = [];
    const t = ci.tiene(v.d);
    v.cuentan.push(CUENTAN.ciudad(e.nombre, t.pop, t.comida));
  }

  /** Vuelven: la gente a casa (los muertos, con su causa), lo que traen al almacén, la ruta, la carta y la crónica. */
  private volver(v: Viaje): void {
    const sim = this.sim;
    const co = this.co;
    if (this.cuentanHook) v.cuentan.push(...this.cuentanHook(v));
    this.viajes = this.viajes.filter((q) => q !== v);
    this.version++;
    const destino = this.destino(v.k, v.d);
    const vivos = this.vivos(v);
    const ru = this.ruta(v.o, v.k, v.d);
    const m = sim.map;
    let spots = sim.freeSpotsNear(1, m.h >> 1, 0, v.gente.length);
    if (!spots.length) spots = sim.freeSpotsNear(m.w >> 1, m.h >> 1, 0, v.gente.length);
    const pe = sim.people instanceof People ? sim.people : null;
    v.gente.forEach((p, i) => {
      if (pe && (pe.dead[p] || pe.agentOf[p] >= 0)) return;
      const a = sim.agents.add(spots[i % Math.max(1, spots.length)] ?? 0, p, Tier.Detailed);
      const muerto = v.muertos.find((q) => q[0] === p);
      if (muerto) kill(sim, this.st, a, "un accidente", VUELTA.porqueMuerte(destino, muerto[1]));
      else sim.people?.addXp(p, SOCIAL, p === v.guia ? XP_VIAJE : XP_VIAJE >> 2);
    });
    // La carga: con gente, todo; sin nadie, solo si el animal sabía el camino (la mitad).
    let trae = [...v.trae, ...v.lleva, ...v.devuelto];
    const mula = !vivos.length && !!ru && ru.viajes >= 1 && (sim.saber?.unlocked("corral") ?? false);
    if (!vivos.length) trae = mula ? mitad(trae) : [];
    const año = Math.floor(sim.tick / TICKS_PER_YEAR) + 1;
    for (const l of trae) {
      if (l.mt !== undefined) co.fuente.ponerMateria?.(l.mt, l.n);
      else if (l.pz && co.fuente.ponerPiezas) {
        co.fuente.ponerPiezas(l.pz, l.n);
        if (l.cat === Cat.Herramienta && v.k === 0) co.ajenas.push({ t: sim.tick, f: l.pz.f, m: l.pz.m, c: v.d, y: año, u: 0 });
      } else co.fuente.poner(l.cat, l.n);
    }
    // ECON-01: la comida que entra de afuera cuenta en el tope del año (la propia que vuelve, no).
    const deAfuera = vivos.length ? v.trae : mula ? mitad(v.trae) : [];
    const cin = deAfuera.filter((l) => l.cat === Cat.Comida).reduce((s, l) => s + l.n, 0);
    if (cin && v.k === 0) {
      co.comidaQuePuedeEntrar();
      co.stats.comidaIn += cin;
      co.stats.comidaInAño += cin;
    }
    // La ruta se aprende (si llegaron y volvieron) y, al tercer viaje, la senda es un camino con nombre.
    if (ru && vivos.length) {
      ru.viajes++;
      if (ru.viajes === CAMINO_DESDE) {
        const cat = v.trae[0]?.cat ?? v.dado[0]?.cat ?? Cat.Piedra;
        ru.nombre = RUTA.nombre(cat);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "trato:ruta", x: RUTA.cronicaCamino(destino, ru.nombre) });
      }
    }
    co.version++;
    if (!vivos.length) {
      if (mula) {
        sim.addCard({ title: VUELTA.mula, text: corto(VUELTA.mulaTexto(destino, trae.length ? lista(trae) : VUELTA.nadaTrajeron), TEXTO_MAX), options: [], gravity: "mala", cause: VUELTA.mulaCausa, source: "comercio:caravana" });
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "trato:mula", x: VUELTA.cronicaMula(destino) });
      } else {
        sim.addCard({ title: VUELTA.perdida(destino), text: corto(VUELTA.perdidaTexto(destino, v.percances), TEXTO_MAX), options: [], gravity: "mala", cause: VUELTA.perdidaCausa, source: "comercio:caravana" });
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "trato:caravana_perdida", x: VUELTA.cronicaPerdida(destino) });
      }
      return;
    }
    this.vueltaHook?.(v, vivos); // enfermería E4: de un clan con peste pueden traer la tos
    const dimos = v.dado.length ? lista(v.dado) : VUELTA.nadaTrajeron;
    const trajeron = v.trae.length ? lista(v.trae) : VUELTA.nadaTrajeron;
    // Si no cabe en la carta, se dejan afuera las últimas cosas que cuentan (la crónica anota el viaje igual).
    const cuentan = [...v.cuentan];
    const armar = () => (v.ru ? RUINAS_VISITA.vuelta : v.mi ? MIRAR.vuelta : VUELTA.texto(dimos, trajeron)) + VUELTA.camino(v.percances) + VUELTA.cuentan(cuentan);
    let text = armar();
    while (text.length > TEXTO_MAX && cuentan.length) {
      cuentan.pop();
      text = armar();
    }
    sim.addCard({
      title: v.muertos.length ? VUELTA.tituloMala(destino) : VUELTA.titulo(destino),
      text: corto(text, TEXTO_MAX),
      options: [],
      gravity: v.muertos.length || v.percances.length ? "mala" : "buena",
      cause: v.ru ? RUINAS_VISITA.causaVuelta : v.k === 0 ? VUELTA.causa : VUELTA.causaCiudad,
      personId: v.guia,
      source: "comercio:caravana",
    });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: v.guia, s: "trato:caravana", x: VUELTA.cronica(sim.names[v.guia] ?? "Alguien", destino, dimos, trajeron) });
  }

  // ------------------------------------------------------------------ la deuda que se hereda

  /** Persona viva en el mapa o en una caravana nuestra. */
  private presente(p: number): boolean {
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    if (!pe || pe.dead[p]) return false;
    return pe.agentOf[p] >= 0 || this.viajes.some((v) => v.gente.includes(p));
  }

  /** Una vez por día: de quién es la palabra de lo que se debe, y quién la hereda si muere. */
  private deudas(): void {
    const co = this.co;
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    if (!pe) return;
    for (let c = 0; c < this.fiador.length; c++) {
      if (co.fav[c] >= -DEUDA_HEREDA_DESDE) {
        if (this.fiador[c] || this.heredo[c]) (this.fiador[c] = 0), (this.heredo[c] = 0), this.version++;
        continue;
      }
      const f = this.fiador[c];
      if (f === 0) {
        const voz = co.voz();
        if (voz) (this.fiador[c] = voz.person + 1), this.version++;
        continue;
      }
      if (f < 0) continue;
      const p = f - 1;
      if (this.presente(p)) continue;
      if (!pe.dead[p]) {
        // Se fue a otra ciudad: la palabra vuelve a quien hable por la colonia.
        this.fiador[c] = 0;
        this.version++;
        continue;
      }
      this.heredar(c, p);
    }
  }

  private heredar(c: number, p: number): void {
    const sim = this.sim;
    const co = this.co;
    const pe = sim.people as People;
    const clan = co.world.world.clans[c].name;
    const de = sim.names[p] ?? "Alguien";
    this.version++;
    co.version++;
    // Un clan amigo llora al muerto y perdona la mitad.
    if (co.world.relation[c] >= PERDONA_CONFIANZA) {
      co.fav[c] = Math.trunc(co.fav[c] / 2);
      this.fiador[c] = 0;
      this.heredo[c] = 0;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: p, s: "trato:deuda_perdon", x: DEUDA.perdon(clan, de) });
      return;
    }
    const vivo = (q: number) => q >= 0 && q < pe.count && !pe.dead[q] && pe.agentOf[q] >= 0;
    let heir = -1;
    let texto = "";
    const ley = sociedadOf(sim)?.leyHook?.herencia() ?? 0;
    if (ley === 2) {
      const voz = co.voz();
      if (voz && voz.person !== p) {
        heir = voz.person;
        texto = DEUDA.heredaLey(sim.names[heir] ?? "Alguien", de, clan);
      }
    } else {
      for (let q = 0; q < pe.count; q++) {
        if ((pe.mother[q] - 1 !== p && pe.father[q] - 1 !== p) || !vivo(q) || pe.ageOf(q) < ADULT_AGE) continue;
        if (heir < 0 || pe.ageOf(q) > pe.ageOf(heir)) heir = q;
      }
      if (heir >= 0) texto = DEUDA.hereda(sim.names[heir] ?? "Alguien", pe.sex[p] === 0 ? "su madre" : "su padre", de, clan);
      else {
        for (let k = 0; k < MAX_RELATIONS && heir < 0; k++) {
          const i = p * MAX_RELATIONS + k;
          if (pe.relK[i] === RelKind.Pareja && vivo(pe.relO[i] - 1)) heir = pe.relO[i] - 1;
        }
        if (heir >= 0) texto = DEUDA.hereda(sim.names[heir] ?? "Alguien", "su pareja", de, clan);
      }
    }
    this.heredo[c] = p + 1;
    if (heir < 0) {
      this.fiador[c] = -1;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: p, s: "trato:deuda_todos", x: DEUDA.todos(de, clan) });
      return;
    }
    this.fiador[c] = heir + 1;
    sociedadOf(sim)?.animoAdd(heir, DEUDA.animo(de.split(" ")[0], clan), -4, TICKS_PER_YEAR);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: heir, s: "trato:deuda_hereda", x: texto });
  }

  /** Lo que la cuenta de la ficha del clan dice de la palabra ("" si nada). */
  cuentaDe(c: number): string {
    if ((this.co.fav[c] ?? 0) >= -DEUDA_HEREDA_DESDE) return "";
    const f = this.fiador[c] ?? 0, h = this.heredo[c] ?? 0;
    if (f < 0) return h ? DEUDA.deTodos(this.nombre(h - 1)) : "";
    if (f === 0) return "";
    return h ? DEUDA.heredada(this.nombre(f - 1), this.nombre(h - 1)) : DEUDA.palabra(this.nombre(f - 1));
  }

  /** Lo que la carta "piden lo suyo" agrega si la deuda es heredada. */
  pideDe(c: number): string {
    const f = this.fiador[c] ?? 0, h = this.heredo[c] ?? 0;
    return f > 0 && h ? DEUDA.pide(this.nombre(f - 1)) : "";
  }

  // ------------------------------------------------------------------ ciudades vecinas, parte 2

  /** La caravana nuestra que está hoy en la ciudad del clan `c` (con alguien vivo), o null. Sin efectos. */
  enCiudad(c: number): Viaje | null {
    for (const v of this.viajes) {
      if (v.k !== 0 || v.d !== c || (this.co.world.gone[c] && !(v.ru && this.ruinaHook?.(c))) || !this.vivos(v).length) continue;
      const dia = Math.floor((this.sim.tick - v.sale) / TICKS_PER_DAY);
      if (dia >= v.dias && dia <= v.dias + (v.q ?? 0)) return v;
    }
    return null;
  }

  /** Días que les quedan allá contando hoy (1 = se vuelven mañana). */
  diasAlla(v: Viaje): number {
    return v.dias + (v.q ?? 0) - Math.floor((this.sim.tick - v.sale) / TICKS_PER_DAY) + 1;
  }

  /** ¿Pueden quedarse otro día? (no pasaron del tope y hay comida para ellos). */
  puedeQuedar(v: Viaje): boolean {
    return (v.q ?? 0) < QUEDAR_MAX && Math.floor(this.sim.stock.food) >= this.vivos(v).length;
  }

  /** "Que se queden un día más": una ración por persona sale de la despensa (la llevan los que van). */
  quedar(c: number): void {
    const v = this.enCiudad(c);
    if (!v) return;
    if ((v.q ?? 0) >= QUEDAR_MAX) return this.sim.say(MIRAR.noQuedan);
    const n = this.vivos(v).length;
    if (Math.floor(this.sim.stock.food) < n) return this.sim.say(MIRAR.sinComida);
    this.sim.stock.food -= n;
    v.q = (v.q ?? 0) + 1;
    v.comida += n;
    this.version++;
    this.sim.say(MIRAR.quedan(v.q));
  }

  // ------------------------------------------------------------------ vistas

  /** Rutas y caravanas para el mapa del mundo. */
  rutasView(): RutasView {
    const sim = this.sim;
    const ci = ciudadesOf(sim);
    const celO = (o: number) => {
      const e = ci?.entry(o);
      return e && e.x >= 0 ? { x: e.x, y: e.y } : { x: this.co.world.x, y: this.co.world.y };
    };
    const rutas = this.rutas.flatMap((r) => {
      const a = celO(r.o), b = this.celda(r.k, r.d);
      if (!b) return [];
      const camino = r.viajes >= CAMINO_DESDE;
      const peligrosa = r.mala > sim.tick;
      const estado = peligrosa ? RUTA.peligrosa : camino ? RUTA.camino : RUTA.senda;
      return [{ x0: a.x, y0: a.y, x1: b.x, y1: b.y, viajes: r.viajes, camino, peligrosa, linea: RUTA.linea(r.nombre || `A ${this.destino(r.k, r.d)}`, r.viajes, estado) }];
    });
    const caravanas = this.viajes.map((v) => {
      const j = Math.min(finDe(v), Math.max(0, Math.floor((sim.tick - v.sale) / TICKS_PER_DAY)));
      const c = this.celdaDia(v, j);
      const fase = j < v.dias ? VAN.faseIda : j <= v.dias + (v.q ?? 0) ? VAN.faseAlla : VAN.faseVuelta;
      const quedan = Math.max(1, Math.ceil((v.sale + (finDe(v) + 1) * TICKS_PER_DAY - sim.tick) / TICKS_PER_DAY));
      return { x: c.x, y: c.y, linea: VAN.fila(listaNombres(v.nombres, 4), this.destino(v.k, v.d), fase, quedan) };
    });
    return { rutas, caravanas };
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    const d = { f: FORMAT, sig: this.sig, pr: this.primera ? 1 : 0, v: this.viajes, p: this.pedidos, r: this.rutas, fi: this.fiador, he: this.heredo };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    if (d.f !== FORMAT) return;
    this.sig = Number.isInteger(d.sig) ? d.sig : 1;
    this.primera = d.pr === 1;
    this.viajes = Array.isArray(d.v) ? d.v : [];
    this.pedidos = Array.isArray(d.p) ? d.p : [];
    this.rutas = Array.isArray(d.r) ? d.r : [];
    // Fase 9e: un bloque de antes de sumarse un clan trae menos; lo del clan nuevo queda en cero.
    if (Array.isArray(d.fi) && d.fi.length <= this.fiador.length) this.fiador = [...d.fi, ...new Array(this.fiador.length - d.fi.length).fill(0)];
    if (Array.isArray(d.he) && d.he.length <= this.heredo.length) this.heredo = [...d.he, ...new Array(this.heredo.length - d.he.length).fill(0)];
  }
}

/** Unidades de carga (lotes y piezas) de unas líneas. */
function unidades(ls: readonly Linea[]): number {
  return ls.reduce((s, l) => s + (l.pz || l.mt !== undefined ? l.n : Math.ceil(l.n / CATS[l.cat].lote)), 0);
}

/** Saca `n` unidades de carga de las últimas líneas (se pierden) y devuelve lo perdido. */
function perder(ls: Linea[], n: number): Linea[] {
  const out: Linea[] = [];
  while (n > 0 && ls.length) {
    const l = ls[ls.length - 1];
    const lote = l.pz || l.mt !== undefined ? 1 : CATS[l.cat].lote; // C5e: la materia de bestia va de a una
    const u = Math.ceil(l.n / lote);
    const k = Math.min(u, n);
    n -= k;
    if (k === u) {
      ls.pop();
      out.push(l);
      continue;
    }
    ls[ls.length - 1] = recortar(l, l.n - k * lote);
    out.push(recortar(l, k * lote));
  }
  return out;
}

/** La misma línea con otra cantidad: la base cambia en proporción y las demás cláusulas quedan. */
function recortar(l: Linea, n: number): Linea {
  const cl = l.cl.map((c, i) => (i === 0 ? { ...c, p: Math.max(1, Math.floor((c.p * n) / Math.max(1, l.n))) } : c));
  return { ...l, n, v: aplicar(cl), cl };
}

/** La mitad de la carga (la que trae el animal solo). */
function mitad(ls: readonly Linea[]): Linea[] {
  const out: Linea[] = [];
  for (const l of ls) {
    const lote = l.pz || l.mt !== undefined ? 1 : CATS[l.cat].lote; // C5e: la materia de bestia va de a una
    const u = Math.floor(l.n / lote / 2);
    if (u > 0) out.push(recortar(l, u * lote));
  }
  return out;
}

function corto(t: string, max: number): string {
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

// ------------------------------------------------------------------ instalación

const modules = new WeakMap<Sim, Caravanas>();

export function caravanasOf(sim: Sim): Caravanas | undefined {
  return modules.get(sim);
}

/** Instala "Los que van" sobre el comercio (sin comercio no hace nada). Después del pueblo (ciudades) y la sociedad. */
export function installCaravanas(sim: Sim, st: SystemsState): Caravanas | null {
  const co = comercioOf(sim);
  if (!co || !worldOf(sim)) return null;
  const mod = new Caravanas(sim, co, st);
  const blob = sim.restoreBlobs?.[RUTAS_BLOB];
  if (blob) {
    try {
      mod.restore(blob);
    } catch {
      /* bloque dañado: sin caravanas ni rutas (la partida carga igual) */
    }
    delete sim.restoreBlobs![RUTAS_BLOB];
  }
  modules.set(sim, mod);
  co.deudaHook = { cuenta: (c) => mod.cuentaDe(c), pide: (c) => mod.pideDe(c) };
  const t = co.world.trato;
  if (t) {
    t.irDe = (c) => {
      // Cabo de las ruinas: un clan caído tiene el botón solo si se puede ir a sus ruinas (si las poblaron, se va a los nuevos).
      if (co.world.gone[c] && !mod.ruinaHook?.(c)) return null;
      const p = mod.plan(0, c);
      return { ok: p.ok, causa: p.causa, ...(co.world.gone[c] ? { ruinas: true } : {}) };
    };
    t.rutas = () => mod.rutasView();
  }
  const ci = ciudadesOf(sim);
  if (ci)
    ci.tratoHook = {
      puede: (a) => {
        const p = mod.plan(1, a);
        return { ok: p.ok, causa: p.causa };
      },
      ir: (a) => mod.pedir(1, a),
    };
  sim.onCommand("trato", (_s, c: Command) => {
    if (c.type === "trato" && c.act === "ir" && Number.isInteger(c.clan)) mod.pedir(0, c.clan as number);
    if (c.type === "trato" && c.act === "quedar" && Number.isInteger(c.clan)) mod.quedar(c.clan as number);
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") mod.choose(c.card, c.option);
  });
  sim.addSystem({ name: "caravanas", period: PERIOD, offset: OFFSET, run: () => mod.run() });
  sim.saveHooks.set(RUTAS_BLOB, () => mod.serialize());
  return mod;
}

/** Fase 9e: lo que se guarda por clan crece hasta el largo de `world.clans` (después de `world.sumarClan`). */
export function crecerClanesCaravanas(car: Caravanas): void {
  const n = car.co.world.world.clans.length;
  while (car.fiador.length < n) car.fiador.push(0);
  while (car.heredo.length < n) car.heredo.push(0);
}
