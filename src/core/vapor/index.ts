/**
 * Fase 11, tramo 11a: Vapor (docs/diseno.md, "Fase 11: tramos paralelos y sus contratos", fila 11a, y "Era 7 · Vapor";
 * decisión "Fase 11, tramo 11a: Vapor" de docs/decisiones.md).
 *
 *  - OBRAS (las pone el jugador, cimiento 13): caldera, bomba de fuego (el balancín), horno de coque, torno de cable,
 *    gran rueda, boca de vapor y máquina de vapor; y la LÍNEA DE VAPOR trazada en L (marca 30 mientras espera su
 *    trabajo). Cuestan piedra y un trabajo (`JOB_VAPOR`).
 *  - REDES: obras a 2 casillas en el mismo nivel, o unidas por la línea de vapor, son una red. Fuentes: la caldera
 *    (según su presión, `daCaldera`), la gran rueda (`fuerzaGranRueda`, la para el río bajo) y la boca de vapor (120
 *    constante, tapada). La bomba de fuego (pide 60 mientras haya agua que sacar) y el torno de cable (pide 40, y
 *    necesita algo que GIRE: una máquina de vapor, la gran rueda o la boca). Una barra por red con su causa.
 *  - LA CALDERA (caldera.ts y `presionHora` del contrato): presión, agua, carga (hulla, coque o leña), óxido, válvula
 *    y quien echa carga. El fogonero que sabe la sostiene; al dormir deja el fuego justo. Si falta (herido, muerto, o
 *    fuera por `ausenteHook`: la fiesta de 11i), echa el aprendiz, que puede no saber: no baja el fuego cuando silba y
 *    traba la válvula para que se calle. REVIENTA SOLO POR UNA CAUSA QUE SE LEE: sin válvula, válvula trabada (por la
 *    herrumbre o por un novato), poca agua, óxido o un fogonero sin enseñar; NADA AL AZAR (el flujo "vapor" no se usa).
 *    Señal: el chorro blanco (silba) o el temblor (sin válvula) en su objeto y su tarjeta; en calmo, además, carta.
 *    Daño por `INDUSTRIA_POR_DIFICULTAD.calderaDano` (calmo leve, clásico grave, desquiciado mata a quien echaba carga).
 *  - Publica `caldera:silba`, `caldera:revento`, `caldera:oxido`, `bomba_fuego:para`, `mina:anegada`, `coque:humo`,
 *    `boca_vapor:abierta`, `cable:cortado`; da `PotenciaHook` (suma la fuerza entregada de la 10d) y la prueba
 *    `vapor_bestia` del paso a la era 7.
 *
 * Perezoso: se abre con un saber del tramo (en SABER_FUTURO hasta que 11h lleve la era 7 a ERAS) o con `darVapor` de
 * testkit.ts. Sin eso no corre: ni bloque, ni flujo, ni ganchos, y la huella de una partida es la de siempre. Bloque
 * "vapor" (JSON, FORMAT 1) desde que se abre.
 */
import type { Sim, Command } from "../sim";
import type { SystemsState } from "../systems/state";
import { Mark, Tile } from "../map";
import { Activity, Tier } from "../agents";
import { Mat } from "../materials";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { cancelJob } from "../systems/jobs";
import { aguaOf } from "../systems/agua";
import { vistaOf } from "../systems/vista";
import { climateOf } from "../systems/clima";
import { stoneAgeOf } from "../systems/stoneage";
import { saberOf } from "../saber";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { ganchosEdades } from "../edades/api";
import {
  VAPOR_BLOB, INDUSTRIA_FORMAT, OBJ_INDUSTRIA, BOMBA_FUEGO_SACA, CALDERA_CARGA_H, CALDERAS_TOPE, FUERZA_DA_INDUSTRIA,
  presionHora, fuerzaGranRueda, ganchosIndustria, publicarIndustria, type Valvula, type CausaReventon, type HechoIndustria,
  type IndustriaFoto,
} from "../industria/api";
import { industriaDe, type IndustriaDificultad } from "../../content/industria";
import { OBRAS_VAPOR, OBRA_VAPOR, LINEA_VAPOR, SABERES_VAPOR, CAUSA_TXT, VAPOR_TXT as T, type ObraVaporK } from "../../content/vapor";
import { daCaldera, sacaDe, decidir, fuegoAlDormir, AGUA_POR_FUEGO } from "./caldera";

export { VAPOR_BLOB };
export const HORA_TICKS = TICKS_PER_DAY / 24;
/**
 * Trabajo del tramo (levantar, arreglar, poner válvula, limpiar el óxido, una casilla de la línea). Número alto, propio
 * del 11a (140 a 149), para no chocar con worktypes.ts ni con los demás tramos; lo crea y valida este módulo.
 */
export const JOB_VAPOR = 140;
/** Tope de obras de vapor y de casillas de línea por ciudad (costo). */
export const OBRAS_TOPE = 32;
export const LINEA_TOPE = 400;
export const LINEA_MAX = 64;
/** La bomba de fuego saca de una filtración a esta distancia, en su nivel. */
export const BOMBA_R = 6;
/** Agua para rellenar la caldera: a esta distancia (su nivel o el de arriba). */
export const AGUA_R = 4;
/** Cargas: unidades de fuego (una hora a fuego 1 gasta una). Hulla: CALDERA_CARGA_H horas a fuego 2. */
export const CARGA_HULLA = CALDERA_CARGA_H * 2;
export const CARGA_COQUE = CARGA_HULLA + CALDERA_CARGA_H;
export const CARGA_LENA = 8;
/** Leña (combustible de la Edad de Piedra) por carga. */
export const LENA_POR_CARGA = 2;
/** Cada casilla de hulla picada da tantas cargas. */
export const HULLA_POR_CASILLA = 3;
/** Horas del horno de coque por tanda (una hulla → un coque). */
export const COQUE_HORAS = 12;
/** El cable del torno dura tantas horas a pleno; avisa en su tarjeta desde el 80 %. */
export const CABLE_VIDA_H = 400;
/** Horas que tarda en aprender quien echa solo (el que mira al maestro suma el doble). */
export const APRENDE_H = 48;
/** El óxido traba la válvula desde aquí; desde 40 la caldera está roñosa (`presionHora`). */
export const OXIDO_TRABA = 25;
/** Presión desde la que la caldera sin válvula tiembla (su señal) y la de calmo trae carta. */
export const TIEMBLA = 80;
export const CARTA_CALMO = 70;

/** Estado de una obra. */
export const enum EstV {
  EnObra = 0,
  Hecha = 1,
  Rota = 2,
}
/** Lo que espera su trabajo. */
export const enum Tarea {
  Nada = 0,
  Levantar = 1,
  Arreglar = 2,
  Valvula = 3,
  Limpiar = 4,
}
/** Válvula guardada: 0 ninguna, 1 buena, 2 trabada por el óxido, 3 trabada a mano por un novato. */
export const enum ValV {
  Ninguna = 0,
  Buena = 1,
  TrabadaOxido = 2,
  TrabadaMano = 3,
}

export type OrdenVapor =
  | { type: "vapor"; act: "poner"; k: ObraVaporK; pos: number }
  | { type: "vapor"; act: "trazar"; x0: number; y0: number; x1: number; y1: number; z: number }
  | { type: "vapor"; act: "quitar" | "valvula" | "limpiar" | "tapa"; pos: number }
  | { type: "vapor"; act: "fogonero" | "aprendiz"; pos: number; persona: number };

export interface ObraV {
  k: number;
  pos: number;
  est: EstV;
  tarea: Tarea;
  dueno: number;
  dia: number;
  /** % de la última hora (fuente: lo que dio sobre su pleno; máquina: el de su red). */
  pct: number;
  // ---- caldera
  p: number;
  agua: number;
  carga: number;
  fuego: number;
  oxido: number;
  oxAcc: number;
  valv: ValV;
  silbaH: number;
  fogonero: number;
  aprendiz: number;
  /** Quien echó carga la última hora (−1 nadie) y si sabía. */
  ult: number;
  ultSabe: number;
  saca: number;
  avisada: number;
  cuidada: number;
  // ---- bomba, horno, torno, boca
  acc: number;
  sacadas: number;
  marca: number;
  tapada: number;
}

export interface LineaV {
  tiles: number[];
  built: number[];
}

interface Bloque {
  v: number;
  dados: string[];
  obras: ObraV[];
  lineas: [number[], number[]][];
  horas: [number, number][];
  fumarolas: number[];
  firsts: number;
  hullaUsada: number;
  hullaExtra: number;
  coque: number;
  humoDia: number;
}

interface RedV {
  id: number;
  fuentes: number[];
  maquinas: number[];
  da: number;
  pide: number;
  pct: number;
  causa: string;
}

const modules = new WeakMap<Sim, Vapor>();
export function vaporOf(sim: Sim): Vapor | undefined {
  return modules.get(sim);
}

const KI = new Map<string, number>(OBRAS_VAPOR.map((k, i) => [k, i]));
const K = (k: ObraVaporK) => KI.get(k)!;
const defDe = (o: { k: number }) => OBRA_VAPOR[OBRAS_VAPOR[o.k]];
const OBJ_DE = (k: number) => OBJ_INDUSTRIA.caldera + k;
const BIT_LINEA = 1 << OBRAS_VAPOR.length;
const nom = (s: string | undefined) => (s ?? "").split(" ")[0] || "Alguien";

function nuevaObra(k: number, pos: number): ObraV {
  return {
    k, pos, est: EstV.EnObra, tarea: Tarea.Levantar, dueno: -1, dia: -1, pct: 0, p: 0, agua: 100, carga: 0, fuego: 0, oxido: 0, oxAcc: 0,
    valv: ValV.Ninguna, silbaH: 0, fogonero: -1, aprendiz: -1, ult: -1, ultSabe: 1, saca: 0, avisada: 0, cuidada: 0, acc: 0, sacadas: 0,
    marca: 0, tapada: 1,
  };
}

export class Vapor {
  activo = false;
  dados = new Set<string>();
  obras: ObraV[] = [];
  lineas: LineaV[] = [];
  /** Horas de oficio de fogonero por persona (APRENDE_H = sabe). */
  horas = new Map<number, number>();
  /** Fumarolas del mapa (las da 10f con `fumarolaHook`, o una partida armada). */
  fumarolas: number[] = [];
  firsts = 0;
  hullaUsada = 0;
  /** Hulla traída o dada por una partida armada (cargas). */
  hullaExtra = 0;
  coque = 0;
  humoDia = -1;
  /** 11i (la fiesta) y otros: ¿la persona está fuera? Devuelve por qué (una frase) o null. */
  ausenteHook: ((persona: number) => string | null) | null = null;
  /** 10f: ¿la casilla es una fumarola? (sin él, solo las de `fumarolas`). */
  fumarolaHook: ((i: number) => boolean) | null = null;
  version = 0;
  private sucio = true;
  private grupos: number[][] = [];
  private balance: RedV[] = [];
  readonly dif: IndustriaDificultad;

  constructor(private readonly sim: Sim, private readonly st: SystemsState, dificultad?: string) {
    this.dif = industriaDe(dificultad);
  }

  private get m() {
    return this.sim.map;
  }
  private hoy(): number {
    return Math.floor(this.sim.tick / TICKS_PER_DAY);
  }
  private hora(): number {
    return Math.floor((this.sim.tick % TICKS_PER_DAY) / HORA_TICKS);
  }

  // ---------------------------------------------------------------- saber y arranque

  sabe(id: string): boolean {
    return this.dados.has(id) || !!saberOf(this.sim)?.has(id);
  }

  dar(ids: readonly string[]): void {
    for (const id of ids) if ((SABERES_VAPOR as readonly string[]).includes(id)) this.dados.add(id);
    this.activar();
  }

  activar(): void {
    if (this.activo) return;
    this.activo = true;
    const sim = this.sim;
    sim.saveHooks.set(VAPOR_BLOB, () => this.serialize());
    const g = ganchosIndustria(sim);
    const antes = g.potencia;
    g.potencia = {
      da: () => {
        const p = this.potencia();
        const a = antes?.da();
        return a ? { n: p.n + a.n, causa: p.causa || a.causa } : p;
      },
    };
    g.pruebas.set("vapor_bestia", () => {
      const n = this.obras.filter((o) => o.k === K("bomba_fuego")).reduce((s, o) => s + o.sacadas, 0);
      return { ok: n > 0, linea: n > 0 ? `La bestia sacó ${n} casillas de agua de la mina` : "Ninguna bestia sacó agua de la mina todavía" };
    });
  }

  // ---------------------------------------------------------------- personas

  private agenteDe(persona: number): number {
    if (persona < 0) return -1;
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === persona && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) return a;
    return -1;
  }
  private nombre(persona: number): string {
    return persona >= 0 ? (this.sim.names[persona] ?? "Alguien") : "";
  }
  sabeOficio(persona: number): boolean {
    return persona >= 0 && (this.horas.get(persona) ?? 0) >= APRENDE_H;
  }
  /** Por qué no está en la caldera (o null si está). */
  ausente(persona: number): string | null {
    const a = this.agenteDe(persona);
    if (a < 0) return T.quien.muerto;
    if (this.sim.agents.tier[a] !== Tier.Detailed) return T.quien.fuera;
    const fuera = this.ausenteHook?.(persona) ?? null;
    if (fuera) return fuera;
    if (eventsOf(this.sim)?.ctx.injured(persona)) return T.quien.herido;
    if (this.sim.agents.activity[a] === Activity.Sleeping) return T.quien.duerme;
    return null;
  }
  private sumarHoras(persona: number, n: number): void {
    if (persona < 0) return;
    const antes = this.horas.get(persona) ?? 0;
    const ahora = Math.min(APRENDE_H, antes + n);
    this.horas.set(persona, ahora);
    if (antes < APRENDE_H && ahora >= APRENDE_H) this.sim.say(T.dicho.ensenado(this.nombre(persona)));
  }

  /** Personas vivas N0 que no son fogonero ni aprendiz de otra caldera, ordenadas por oficio y número. */
  private libres(excepto: ObraV): number[] {
    const ag = this.sim.agents;
    const ocupados = new Set<number>();
    for (const o of this.obras) if (o !== excepto && o.k === K("caldera")) ocupados.add(o.fogonero), ocupados.add(o.aprendiz);
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (!ocupados.has(p) && p !== excepto.fogonero && p !== excepto.aprendiz) out.push(p);
    }
    return out.sort((x, y) => (this.horas.get(y) ?? 0) - (this.horas.get(x) ?? 0) || x - y);
  }

  /** Que cada caldera tenga fogonero y aprendiz vivos (los que más saben; si nadie, quien la levantó). */
  private repartir(o: ObraV): void {
    if (o.fogonero >= 0 && this.agenteDe(o.fogonero) < 0) o.fogonero = -1;
    if (o.aprendiz >= 0 && this.agenteDe(o.aprendiz) < 0) o.aprendiz = -1;
    if (o.fogonero < 0 && o.aprendiz >= 0 && this.sabeOficio(o.aprendiz)) (o.fogonero = o.aprendiz), (o.aprendiz = -1);
    if (o.fogonero < 0) {
      const l = this.libres(o);
      const sabe = l.find((p) => this.sabeOficio(p));
      if (sabe !== undefined) o.fogonero = sabe;
      else if (o.aprendiz >= 0) (o.fogonero = o.aprendiz), (o.aprendiz = -1);
      else if (l.length) o.fogonero = l[0];
      if (o.fogonero >= 0) this.sim.say(T.dicho.fogonero(this.nombre(o.fogonero)));
    }
    if (o.aprendiz < 0) {
      const l = this.libres(o).filter((p) => p !== o.fogonero);
      if (l.length) {
        o.aprendiz = l[l.length - 1];
        this.sim.say(T.dicho.aprendiz(this.nombre(o.aprendiz)));
      }
    }
  }

  // ---------------------------------------------------------------- consultas

  obraEn(pos: number): ObraV | undefined {
    return this.obras.find((o) => o.pos === pos);
  }
  lineaEn(pos: number): LineaV | undefined {
    return this.lineas.find((l) => l.tiles.includes(pos));
  }
  esFumarola(i: number): boolean {
    return this.fumarolas.includes(i) || !!this.fumarolaHook?.(i);
  }
  redes(): RedV[] {
    return this.balance.map((r) => ({ ...r, fuentes: r.fuentes.slice(), maquinas: r.maquinas.slice() }));
  }
  barraDe(pos: number): string | null {
    const r = this.balance.find((x) => x.fuentes.includes(pos) || x.maquinas.includes(pos));
    return r ? T.barra(r.da, r.pide, r.causa) : null;
  }
  /** Lo que las redes entregan (hasta lo que piden), más lo de la 10d; la causa de la red que más pide. */
  potencia(): { n: number; causa: string } {
    let n = this.balance.reduce((s, r) => s + Math.min(r.da, r.pide), 0);
    for (const r of ganchosEdades(this.sim).fuerza?.redes() ?? []) n += Math.min(r.da, r.pide);
    const mayor = [...this.balance].sort((a, b) => b.pide - a.pide || a.id - b.id)[0];
    return { n, causa: mayor ? mayor.causa : "" };
  }
  /** Hulla que queda (cargas): lo picado, lo traído, menos lo gastado. */
  hulla(): number {
    return Math.max(0, (this.sim.mined[Mat.Hulla] ?? 0) * HULLA_POR_CASILLA + this.hullaExtra - this.hullaUsada);
  }
  /** ¿Hay un torno de cable que sube desde el nivel z? (para 10b y la pantalla). */
  tornoSube(z: number): boolean {
    return this.obras.some((o) => o.k === K("torno_cable") && o.est === EstV.Hecha && o.pct > 0 && this.m.zOf(o.pos) >= z);
  }
  private aguaCerca(pos: number): boolean {
    const m = this.m;
    const x = m.xOf(pos), y = m.yOf(pos), z = m.zOf(pos);
    for (const zz of [z, z - 1]) {
      if (zz < 0) continue;
      for (let dy = -AGUA_R; dy <= AGUA_R; dy++)
        for (let dx = -AGUA_R; dx <= AGUA_R; dx++) if (m.inBounds(x + dx, y + dy, zz) && m.tiles[m.idx(x + dx, y + dy, zz)] === Tile.Water) return true;
    }
    return false;
  }
  private cheb(a: number, b: number): number {
    const m = this.m;
    if (m.zOf(a) !== m.zOf(b)) return 1 << 20;
    return Math.max(Math.abs(m.xOf(a) - m.xOf(b)), Math.abs(m.yOf(a) - m.yOf(b)));
  }
  static valvula(v: ValV): Valvula {
    return v === ValV.Buena ? "buena" : v === ValV.Ninguna ? "ninguna" : "trabada";
  }

  // ---------------------------------------------------------------- la prueba antes de poner

  probar(k: ObraVaporK, pos: number): { no: string | null; avisos: string[] } {
    const sim = this.sim;
    const m = this.m;
    const def = OBRA_VAPOR[k];
    const avisos: string[] = [];
    const no = (s: string) => ({ no: s, avisos });
    if (!def) return no(T.no.fuera);
    if (!this.sabe(def.saber)) return no(T.no.noSabe(def.nombre));
    if (!Number.isInteger(pos) || pos < 0 || pos >= m.size) return no(T.no.fuera);
    if (this.obraEn(pos) || this.lineaEn(pos)) return no(T.no.ocupada);
    if (this.st.jobs.jobAt[pos] >= 0 || m.marks[pos] !== Mark.None) return no(T.no.trabajo);
    if (this.obras.length >= OBRAS_TOPE || (k === "caldera" && this.obras.filter((o) => o.k === K("caldera")).length >= CALDERAS_TOPE)) return no(T.no.tope(OBRAS_TOPE));
    if (sim.stock.stone < def.piedra) return no(T.no.piedra(def.piedra));
    const t = m.tiles[pos];
    if (k === "gran_rueda") {
      if (t !== Tile.Water) return no(T.no.rio);
      const x = m.xOf(pos), y = m.yOf(pos), z = m.zOf(pos);
      const orilla = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => m.inBounds(x + dx, y + dy, z) && m.walkable(m.idx(x + dx, y + dy, z)));
      if (!orilla) return no(T.no.orilla);
      return { no: null, avisos };
    }
    if (t !== Tile.Open) return no(T.no.suelo);
    if (k === "boca_vapor" && !this.esFumarola(pos)) return no(T.no.fumarola);
    if (k === "caldera") {
      if (!this.aguaCerca(pos)) avisos.push(T.aviso.sinAgua);
      if (!this.sabe("valvula")) avisos.push(T.aviso.sinValvula);
    }
    if (def.pide && !this.obras.some((o) => defDe(o).fuente && this.cheb(o.pos, pos) <= 2)) avisos.push(T.aviso.sinCaldera);
    if (k === "bomba_fuego" && !(aguaOf(sim)?.obras.anegadasCerca(pos, BOMBA_R).length)) avisos.push(T.aviso.sinAnegada);
    return { no: null, avisos };
  }

  // ---------------------------------------------------------------- órdenes

  orden(c: OrdenVapor): void {
    if (!this.activo && !SABERES_VAPOR.some((id) => this.sabe(id))) return;
    this.activar();
    const sim = this.sim;
    if (c.act === "poner") {
      const p = this.probar(c.k, c.pos);
      if (p.no) return sim.say(p.no);
      const def = OBRA_VAPOR[c.k];
      sim.stock.stone -= def.piedra;
      this.obras.push(nuevaObra(K(c.k), c.pos));
      this.obras.sort((a, b) => a.pos - b.pos);
      this.trabajo(c.pos);
      sim.say(T.dicho.puesta(def.nombre) + (p.avisos.length ? ` ${p.avisos.join(" ")}` : ""));
    } else if (c.act === "trazar") this.trazar(c.x0, c.y0, c.x1, c.y1, c.z);
    else if (c.act === "quitar") this.quitar(c.pos);
    else {
      const o = this.obraEn(c.pos);
      if (!o) return sim.say(T.no.nada);
      if (c.act === "valvula" && o.k === K("caldera") && o.valv === ValV.Ninguna && this.sabe("valvula") && o.tarea === Tarea.Nada) {
        o.tarea = Tarea.Valvula;
        this.trabajo(o.pos);
        sim.say(T.dicho.valvula);
      } else if (c.act === "limpiar" && o.k === K("caldera") && o.est === EstV.Hecha && o.tarea === Tarea.Nada && (o.oxido > 0 || o.valv >= ValV.TrabadaOxido)) {
        o.tarea = Tarea.Limpiar;
        this.trabajo(o.pos);
        sim.say(T.dicho.limpiar);
      } else if (c.act === "tapa" && o.k === K("boca_vapor") && o.est === EstV.Hecha) {
        o.tapada = o.tapada ? 0 : 1;
        sim.say(T.dicho.tapa(!!o.tapada));
        if (!o.tapada) this.publicar("boca_vapor:abierta", o.pos, o.dueno, T.causa.destapada);
        this.objeto(o);
      } else if ((c.act === "fogonero" || c.act === "aprendiz") && o.k === K("caldera") && this.agenteDe(c.persona) >= 0) {
        for (const x of this.obras) {
          if (x.fogonero === c.persona) x.fogonero = -1;
          if (x.aprendiz === c.persona) x.aprendiz = -1;
        }
        if (c.act === "fogonero") o.fogonero = c.persona;
        else o.aprendiz = c.persona;
        sim.say(c.act === "fogonero" ? T.dicho.fogonero(this.nombre(c.persona)) : T.dicho.aprendiz(this.nombre(c.persona)));
      }
    }
    this.version++;
  }

  private trazar(x0: number, y0: number, x1: number, y1: number, z: number): void {
    const sim = this.sim;
    const m = this.m;
    if (![x0, y0, x1, y1, z].every(Number.isInteger) || !m.inBounds(x0, y0, z) || !m.inBounds(x1, y1, z)) return;
    if (!this.sabe(LINEA_VAPOR.saber)) return sim.say(T.no.noSabe(LINEA_VAPOR.nombre));
    const tiles: number[] = [];
    const sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0);
    for (let x = x0; ; x += sx) {
      tiles.push(m.idx(x, y0, z));
      if (x === x1) break;
    }
    if (y1 !== y0) for (let y = y0 + sy; ; y += sy) {
      tiles.push(m.idx(x1, y, z));
      if (y === y1) break;
    }
    if (tiles.length > LINEA_MAX) return sim.say(T.no.largo(LINEA_MAX));
    if (this.lineas.reduce((s, l) => s + l.tiles.length, 0) + tiles.length > LINEA_TOPE) return sim.say(T.no.tope(LINEA_TOPE));
    for (const t of tiles) {
      const pisa = m.tiles[t] === Tile.Open || m.tiles[t] === Tile.Stair;
      if (!pisa || m.marks[t] !== Mark.None || this.st.jobs.jobAt[t] >= 0 || this.obraEn(t) || this.lineaEn(t)) return sim.say(T.no.trazo);
    }
    const piedra = LINEA_VAPOR.piedra * tiles.length;
    if (sim.stock.stone < piedra) return sim.say(T.no.piedra(piedra));
    sim.stock.stone -= piedra;
    this.lineas.push({ tiles, built: tiles.map(() => 0) });
    for (const t of tiles) {
      m.setMark(t, Mark.LineaVapor);
      this.trabajo(t);
    }
    sim.say(T.dicho.trazo(LINEA_VAPOR.nombre, tiles.length));
  }

  private quitar(pos: number): void {
    const sim = this.sim;
    const o = this.obraEn(pos);
    if (o) {
      this.cancelar(pos);
      this.obras = this.obras.filter((x) => x !== o);
      vistaOf(sim)?.quitarEn(pos, OBJ_DE(o.k));
      sim.stock.stone += Math.floor(defDe(o).piedra / 2);
      sim.say(T.dicho.quitada(defDe(o).nombre));
    } else {
      const l = this.lineaEn(pos);
      if (!l) return sim.say(T.no.nada);
      for (const t of l.tiles) {
        this.cancelar(t);
        if (this.m.marks[t] === Mark.LineaVapor) this.m.clearMark(t);
      }
      this.lineas = this.lineas.filter((x) => x !== l);
      sim.stock.stone += Math.floor((LINEA_VAPOR.piedra * l.built.filter(Boolean).length) / 2);
      sim.say(T.dicho.quitada(LINEA_VAPOR.nombre));
    }
    this.sucio = true;
  }

  private trabajo(pos: number): void {
    const jobs = this.st.jobs;
    if (jobs.jobAt[pos] < 0) jobs.create(pos, JOB_VAPOR);
  }
  private cancelar(pos: number): void {
    const jobs = this.st.jobs;
    const id = jobs.jobAt[pos];
    if (id >= 0 && jobs.kind[id] === JOB_VAPOR) cancelJob(this.sim, this.st, id);
  }

  /** Terminó un trabajo de vapor en t, hecho por el colono a. */
  completar(t: number, a: number): void {
    const sim = this.sim;
    const persona = sim.agents.nameId[a];
    const quien = sim.names[persona] ?? "Alguien";
    const o = this.obraEn(t);
    if (o) {
      const def = defDe(o);
      const tarea = o.tarea;
      o.tarea = Tarea.Nada;
      if (tarea === Tarea.Levantar) {
        o.est = EstV.Hecha;
        o.dueno = persona;
        o.dia = this.hoy();
        if (o.k === K("caldera")) {
          o.valv = this.sabe("valvula") ? ValV.Buena : ValV.Ninguna;
          // Quien levanta la primera bestia aprende cómo respira: si nadie sabe el oficio, ella lo sabe.
          if (![...this.horas.values()].some((h) => h >= APRENDE_H)) this.horas.set(persona, APRENDE_H);
          if (o.fogonero < 0 && !this.obras.some((x) => x !== o && x.fogonero === persona)) o.fogonero = persona;
          this.repartir(o);
        }
        sim.say(T.dicho.hecha(quien, def.nombre));
      } else if (tarea === Tarea.Arreglar) {
        o.est = EstV.Hecha;
        o.p = 0;
        o.agua = 100;
        o.oxido = 0;
        o.oxAcc = 0;
        o.acc = 0;
        o.marca = 0;
        o.silbaH = 0;
        if (o.k === K("caldera")) o.valv = this.sabe("valvula") ? ValV.Buena : ValV.Ninguna;
        sim.say(T.dicho.arreglada(quien, def.nombre));
      } else if (tarea === Tarea.Valvula) {
        o.valv = ValV.Buena;
        sim.say(T.dicho.valvulaPuesta(quien));
      } else if (tarea === Tarea.Limpiar) {
        o.oxido = 0;
        o.oxAcc = 0;
        if (o.valv >= ValV.TrabadaOxido) o.valv = ValV.Buena;
        sim.say(T.dicho.limpia(quien));
      }
      this.objeto(o);
      this.sucio = true;
      this.version++;
      return;
    }
    const l = this.lineaEn(t);
    if (!l) return;
    l.built[l.tiles.indexOf(t)] = 1;
    if (this.m.marks[t] === Mark.LineaVapor) this.m.clearMark(t);
    if (l.built.every(Boolean)) {
      sim.say(T.dicho.trazoHecho(LINEA_VAPOR.nombre));
      if (!(this.firsts & BIT_LINEA)) {
        this.firsts |= BIT_LINEA;
        this.momento("vapor:linea", LINEA_VAPOR.nombre, LINEA_VAPOR.primera, LINEA_VAPOR.cronica, persona, t);
      }
    }
    this.sucio = true;
    this.version++;
  }

  tiempoDe(t: number): number {
    const o = this.obraEn(t);
    if (o) return o.tarea === Tarea.Levantar ? defDe(o).ticks : o.tarea === Tarea.Arreglar ? Math.floor(defDe(o).ticks / 2) : 300;
    return LINEA_VAPOR.ticks;
  }

  private asegurarTrabajos(): void {
    for (const o of this.obras) if (o.tarea !== Tarea.Nada) this.trabajo(o.pos);
    const m = this.m;
    for (const l of this.lineas)
      l.tiles.forEach((t, n) => {
        if (l.built[n]) return;
        if (m.marks[t] === Mark.None && (m.tiles[t] === Tile.Open || m.tiles[t] === Tile.Stair)) m.setMark(t, Mark.LineaVapor);
        this.trabajo(t);
      });
  }

  // ---------------------------------------------------------------- redes

  private nodos(): ObraV[] {
    return this.obras.filter((o) => o.est !== EstV.EnObra && OBRAS_VAPOR[o.k] !== "horno_coque");
  }

  /** Componentes: obras a 2 casillas en el mismo nivel, o tocadas por una línea hecha (que baja por la escalera). */
  private armar(): void {
    const m = this.m;
    const nodos = this.nodos();
    const linea: number[] = [];
    for (const l of this.lineas) l.tiles.forEach((t, n) => l.built[n] && linea.push(t));
    const N = nodos.length;
    const padre = Array.from({ length: N + linea.length }, (_, i) => i);
    const raiz = (i: number): number => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
    const unir = (a: number, b: number) => {
      const ra = raiz(a), rb = raiz(b);
      if (ra !== rb) padre[Math.max(ra, rb)] = Math.min(ra, rb);
    };
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (this.cheb(nodos[i].pos, nodos[j].pos) <= 2) unir(i, j);
    const plano = m.w * m.h;
    const enLinea = new Map(linea.map((t, k) => [t, N + k]));
    for (let k = 0; k < linea.length; k++) {
      const t = linea[k];
      for (const d of [1, -1, m.w, -m.w]) {
        const v = enLinea.get(t + d);
        if (v !== undefined && this.cheb(t, t + d) === 1) unir(N + k, v);
      }
      if (m.tiles[t] === Tile.Stair) for (const d of [plano, -plano]) {
        const v = enLinea.get(t + d);
        if (v !== undefined) unir(N + k, v);
      }
      for (let i = 0; i < N; i++) if (this.cheb(t, nodos[i].pos) <= 1) unir(N + k, i);
    }
    const por = new Map<number, number[]>();
    for (let i = 0; i < N; i++) {
      const r = raiz(i);
      const g = por.get(r) ?? [];
      g.push(this.obras.indexOf(nodos[i]));
      por.set(r, g);
    }
    this.grupos = [...por.values()];
    this.sucio = false;
  }

  /** Lo que da una fuente esta hora y por qué no da más. */
  private aporte(o: ObraV): { da: number; pleno: number; causa: string } {
    const k = OBRAS_VAPOR[o.k];
    if (k === "caldera") {
      const pleno = FUERZA_DA_INDUSTRIA.caldera;
      if (o.est === EstV.Rota) return { da: 0, pleno, causa: T.causa.rota };
      const da = daCaldera(o.p);
      const causa = da >= pleno ? "" : o.fuego === 0 && o.carga === 0 ? (this.hayCarga() ? T.causa.fria : T.causa.sinCarga) : !this.aguaCerca(o.pos) && o.fuego === 0 ? T.causa.sinAgua : T.causa.poca;
      return { da, pleno, causa };
    }
    if (k === "gran_rueda") {
      const pleno = FUERZA_DA_INDUSTRIA.gran_rueda;
      if (o.est !== EstV.Hecha) return { da: 0, pleno, causa: T.causa.rota };
      const aq = aguaOf(this.sim);
      const b = aq ? aq.basinAt(o.pos) : -1;
      if (!aq || b < 0 || aq.kind[b] !== 1) return { da: 0, pleno, causa: T.causa.quieta };
      const cold = climateOf(this.sim).cold[Math.floor(this.hoy() / DAYS_PER_SEASON) % 4];
      const helada = cold && aq.zOf[b] === 0;
      const nivel = Math.floor((aq.level[b] * 100) / Math.max(1, aq.cap[b]));
      const da = fuerzaGranRueda(nivel, helada);
      return { da, pleno, causa: helada ? T.causa.rioHelado : da < pleno ? T.causa.rioBajo : "" };
    }
    // Boca de vapor.
    const pleno = FUERZA_DA_INDUSTRIA.boca_vapor;
    if (o.est !== EstV.Hecha) return { da: 0, pleno, causa: T.causa.rota };
    return o.tapada ? { da: pleno, pleno, causa: "" } : { da: 0, pleno, causa: T.causa.destapada };
  }

  private pideDe(o: ObraV): number {
    if (o.est !== EstV.Hecha) return 0;
    const k = OBRAS_VAPOR[o.k];
    if (k === "bomba_fuego") {
      const cerca = aguaOf(this.sim)?.obras.anegadasCerca(o.pos, BOMBA_R) ?? [];
      return cerca.some((c) => c.agua > 0 || c.entra > 0) ? OBRA_VAPOR.bomba_fuego.pide! : 0;
    }
    if (k === "torno_cable") return OBRA_VAPOR.torno_cable.pide!;
    return 0;
  }

  private hayCarga(): boolean {
    return this.coque > 0 || this.hulla() > 0 || (stoneAgeOf(this.sim)?.fuel ?? 0) >= LENA_POR_CARGA;
  }

  /** Una carga para la caldera: coque, si no hulla, si no leña. */
  private cargar(o: ObraV): void {
    if (this.coque > 0) {
      this.coque--;
      o.carga += CARGA_COQUE;
    } else if (this.hulla() > 0) {
      this.hullaUsada++;
      o.carga += CARGA_HULLA;
    } else {
      const sa = stoneAgeOf(this.sim);
      if (sa && sa.fuel >= LENA_POR_CARGA) {
        sa.fuel -= LENA_POR_CARGA;
        o.carga += CARGA_LENA;
      }
    }
  }

  // ---------------------------------------------------------------- la hora

  horaPasa(): void {
    const sim = this.sim;
    if (!this.activo) {
      if (this.hora() === 0 && SABERES_VAPOR.some((id) => saberOf(sim)?.has(id))) this.activar();
      return;
    }
    this.asegurarTrabajos();
    const calderas = this.obras.filter((o) => o.k === K("caldera") && o.est === EstV.Hecha);
    // 1. Quien echa carga decide el fuego, el agua y la carga.
    for (const o of calderas) this.atender(o);
    // 2. El balance de cada red con la presión de ahora.
    if (this.sucio) this.armar();
    const balance: RedV[] = [];
    const saca = new Map<ObraV, number>();
    const enRed = new Set<ObraV>();
    for (let g = 0; g < this.grupos.length; g++) {
      const obras = this.grupos[g].map((k) => this.obras[k]).filter(Boolean);
      const fuentes = obras.filter((o) => defDe(o).fuente);
      const maquinas = obras.filter((o) => defDe(o).pide);
      const aportes = fuentes.map((o) => this.aporte(o));
      fuentes.forEach((o, n) => (o.pct = aportes[n].pleno ? Math.floor((aportes[n].da * 100) / aportes[n].pleno) : 0));
      const da = aportes.reduce((s, a) => s + a.da, 0);
      const giro = obras.some((o) => (OBRAS_VAPOR[o.k] === "maquina_vapor" && o.est === EstV.Hecha) || defDe(o).fuente === "giro");
      let pide = 0;
      for (const o of maquinas) if (!defDe(o).giro || giro) pide += this.pideDe(o);
      const pct = pide > 0 ? Math.min(100, Math.floor((da * 100) / pide)) : 0;
      let causa = "";
      if (!fuentes.length) causa = T.causa.sinFuente;
      else if (da < pide) {
        let peor = -1;
        aportes.forEach((a, n) => {
          if (a.causa && (peor < 0 || a.pleno - a.da > aportes[peor].pleno - aportes[peor].da)) peor = n;
        });
        causa = peor >= 0 ? aportes[peor].causa : T.causa.poca;
      } else if (pide > 0) causa = T.causa.sobra;
      for (const o of maquinas) {
        enRed.add(o);
        o.pct = !defDe(o).giro || giro ? (this.pideDe(o) > 0 ? pct : 0) : 0;
      }
      const usado = Math.min(da, pide);
      fuentes.forEach((o, n) => {
        if (o.k === K("caldera")) saca.set(o, sacaDe(da > 0 ? Math.floor((aportes[n].da * usado) / da) : 0));
      });
      const sinGiro = maquinas.some((o) => defDe(o).giro) && !giro;
      balance.push({
        id: g + 1, fuentes: fuentes.map((o) => o.pos), maquinas: maquinas.map((o) => o.pos), da, pide, pct,
        causa: sinGiro && !causa ? T.causa.sinGiro : sinGiro ? `${causa}; ${T.causa.sinGiro}` : causa,
      });
    }
    this.balance = balance;
    for (const o of this.obras) if (defDe(o).pide && !enRed.has(o)) o.pct = 0;
    // 3. La presión de cada caldera.
    for (const o of calderas) this.presion(o, saca.get(o) ?? 0);
    // 4. Lo que hacen las máquinas y los hornos.
    for (const o of this.obras) {
      if (o.est !== EstV.Hecha) continue;
      const k = OBRAS_VAPOR[o.k];
      if (k === "bomba_fuego") this.bombear(o);
      else if (k === "torno_cable") this.tornear(o);
      else if (k === "horno_coque") this.cocer(o);
      else if (k === "boca_vapor") this.boca(o);
      else if (k === "gran_rueda") {
        if (o.pct > 0) this.primera(o, -1);
        this.objeto(o);
      } else if (k === "maquina_vapor") {
        const g = this.grupoDe(o);
        o.pct = g?.some((x) => x.k === K("caldera") && x.p > 0) && g.some((x) => defDe(x).giro && x.pct > 0) ? 100 : 0;
        if (o.pct > 0) this.primera(o, o.dueno);
        this.objeto(o);
      }
    }
    this.version++;
  }

  private grupoDe(o: ObraV): ObraV[] | undefined {
    const i = this.obras.indexOf(o);
    const g = this.grupos.find((x) => x.includes(i));
    return g?.map((k) => this.obras[k]);
  }

  /** Quién está en la caldera esta hora y qué hace. */
  private atender(o: ObraV): void {
    this.repartir(o);
    const rf = o.fogonero >= 0 ? this.ausente(o.fogonero) : T.quien.muerto;
    let quien = -1;
    if (rf === null) quien = o.fogonero;
    else if (rf !== T.quien.duerme && o.aprendiz >= 0 && this.ausente(o.aprendiz) === null) quien = o.aprendiz;
    if (quien < 0) {
      // Nadie: si quien se fue sabía, dejó el fuego justo al irse; la caldera sigue con lo que tiene.
      if (o.ult >= 0 && o.ultSabe) o.fuego = Math.min(o.fuego, fuegoAlDormir(o.saca));
      o.ult = -1;
    } else {
      const sabe = this.sabeOficio(quien);
      const silba = o.silbaH > 0;
      const d = decidir({
        sabe, p: o.p, fuego: o.fuego, saca: o.saca, agua: o.agua, aguaCerca: this.aguaCerca(o.pos), silba, silbaH: o.silbaH,
        trabadaMano: o.valv === ValV.TrabadaMano, valvulaBuena: o.valv === ValV.Buena, sinCarga: o.carga <= 0 && !this.hayCarga(),
      });
      o.fuego = d.fuego;
      if (d.rellena) o.agua = 100;
      if (d.traba) {
        o.valv = ValV.TrabadaMano;
        this.sim.say(T.dicho.trabadaMano(this.nombre(quien)));
      }
      if (d.destraba) {
        o.valv = ValV.Buena;
        this.sim.say(T.dicho.destraba(this.nombre(quien)));
      }
      if (o.fuego > 0 && o.carga < 6) this.cargar(o);
      o.ult = quien;
      o.ultSabe = sabe ? 1 : 0;
      if (sabe) o.cuidada = 1;
      this.sumarHoras(quien, 1);
      // El aprendiz despierto aprende mirando al fogonero que sabe (el doble).
      if (quien === o.fogonero && sabe && o.aprendiz >= 0 && this.ausente(o.aprendiz) === null) this.sumarHoras(o.aprendiz, 2);
    }
    // La carga se gasta con el fuego; sin carga, el fuego se apaga.
    if (o.carga < o.fuego) o.fuego = o.carga;
    o.carga -= o.fuego;
    o.agua = Math.max(0, o.agua - o.fuego * AGUA_POR_FUEGO);
  }

  private presion(o: ObraV, saca: number): void {
    const sim = this.sim;
    o.saca = saca;
    const r = presionHora(o.p, { fuego: o.fuego, saca, agua: o.agua, valvula: Vapor.valvula(o.valv), oxido: o.oxido, ensenado: !!o.ultSabe });
    if (r.revienta) return this.reventar(o, r.causa!);
    o.p = r.p;
    if (r.silba) {
      if (o.silbaH === 0) this.publicar("caldera:silba", o.pos, o.ult, T.tarjeta.presion(o.p, true, false));
      o.silbaH++;
    } else o.silbaH = 0;
    if (o.fuego > 0 || o.p > 0) this.primera(o, o.ult >= 0 ? o.ult : o.dueno);
    // Calmo: carta cuando se acerca al reventón (además de la señal).
    const peligro = (o.valv !== ValV.Buena && o.p >= CARTA_CALMO) || (o.silbaH > 0 && o.ult >= 0 && !o.ultSabe);
    if (this.dif.calderaCarta && peligro && !o.avisada) {
      o.avisada = 1;
      const porque = o.valv === ValV.Ninguna ? CAUSA_TXT.sin_valvula : o.valv !== ValV.Buena ? CAUSA_TXT.valvula_trabada : CAUSA_TXT.fogonero_sin_ensenar;
      sim.addCard({ title: T.cartas.cerca.titulo, text: T.cartas.cerca.texto(o.p, porque), options: [], gravity: "amenaza", cause: T.cartas.cerca.causa, source: "ind:vapor:cerca", lugar: o.pos });
    }
    if (o.p < 50) o.avisada = 0;
    this.objeto(o);
  }

  /** La caldera revienta: la causa, quien echaba carga, el daño por dificultad, la carta y la crónica. */
  private reventar(o: ObraV, causa: CausaReventon): void {
    const sim = this.sim;
    const quien = o.ult;
    const ctx = eventsOf(sim)?.ctx ?? null;
    const porque = CAUSA_TXT[causa];
    // Las víctimas: quien echaba carga y quien estaba a 2 casillas.
    const ag = sim.agents;
    const victimas: number[] = [];
    if (quien >= 0 && this.agenteDe(quien) >= 0) victimas.push(quien);
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      if (this.cheb(ag.pos[a], o.pos) <= 2 && !victimas.includes(ag.nameId[a])) victimas.push(ag.nameId[a]);
    }
    const origen = T.heridaOrigen(porque);
    let murio = "";
    if (ctx)
      victimas.forEach((p, n) => {
        const dano = this.dif.calderaDano;
        if (n === 0 && quien >= 0 && dano === "muerte" && !ctx.safetyNet && ctx.hooks.kill) {
          ctx.hooks.kill(this.agenteDe(p), "un accidente", origen);
          murio = `${nom(this.nombre(p))} murió en el acto.`;
        } else injure(ctx, p, dano !== "leve" && ((n === 0 && quien >= 0) || dano === "muerte"), origen, "quemadura");
      });
    let extra = "";
    if (o.fogonero >= 0 && quien !== o.fogonero) {
      const rf = this.ausente(o.fogonero);
      if (rf) extra = T.quien.ausente(this.nombre(o.fogonero), rf);
    }
    const linea = quien >= 0 ? T.quien.echaba(this.nombre(quien), !!o.ultSabe) : T.quien.nadie;
    const texto = T.cartas.revento.texto(porque, linea, [extra, murio].filter(Boolean).join(" "));
    sim.addCard({ title: T.cartas.revento.titulo, text: texto, options: [], gravity: "mala", cause: T.cartas.revento.causa, source: "ind:vapor:revento", lugar: o.pos, ...(quien >= 0 ? { personId: quien } : {}) });
    this.publicar("caldera:revento", o.pos, quien, porque);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, ...(quien >= 0 ? { a: quien } : {}), s: `ind:vapor:revento:${causa}`, x: texto });
    o.est = EstV.Rota;
    o.tarea = Tarea.Arreglar;
    o.p = 0;
    o.fuego = 0;
    o.carga = 0;
    o.silbaH = 0;
    o.avisada = 0;
    this.trabajo(o.pos);
    this.sucio = true;
    this.objeto(o);
  }

  /** La bomba de fuego: saca a su ritmo; si saca menos de lo que entra, la mina se anega y lo avisa una vez. */
  private bombear(o: ObraV): void {
    const sim = this.sim;
    const ob = aguaOf(sim)?.obras;
    if (!ob) return;
    const cerca = ob.anegadasCerca(o.pos, BOMBA_R);
    const saca = BOMBA_FUEGO_SACA * o.pct;
    if (o.pct > 0) o.acc += saca;
    let n = 0;
    while (o.acc >= 100 && ob.bombear(o.pos, BOMBA_R)) {
      o.acc -= 100;
      n++;
    }
    o.acc = Math.min(o.acc, 100);
    o.sacadas += n;
    if (n) this.primera(o, -1);
    const entra = cerca.reduce((s, c) => s + c.entra, 0);
    const agua = cerca.reduce((s, c) => s + c.agua, 0);
    // Para: ya sacaba, hay agua y su red no da (la causa de la barra).
    if (o.pct === 0 && agua > 0 && o.sacadas > 0 && !(o.marca & 2)) {
      o.marca |= 2;
      this.publicar("bomba_fuego:para", o.pos, -1, this.barraDe(o.pos) ?? T.causa.sinFuente);
    }
    if (entra > 0 && saca < entra && agua > 0) {
      if (!(o.marca & 1)) {
        o.marca |= 1;
        const causa = this.barraDe(o.pos) ?? T.causa.sinFuente;
        sim.addCard({ title: T.cartas.mina.titulo, text: T.cartas.mina.texto(Math.floor(saca / 100), Math.floor(entra / 100), causa), options: [], gravity: "amenaza", cause: T.cartas.mina.causa, source: "ind:vapor:mina", lugar: o.pos });
        this.publicar("mina:anegada", o.pos, -1, causa);
      }
    } else if (saca >= entra && o.pct > 0) o.marca = 0;
    if (o.pct > 0) o.marca &= ~2;
    this.objeto(o);
  }

  /** El torno gasta su cable; avisa al 80 % y se corta al 100 % (con la tarjeta que lo dijo). */
  private tornear(o: ObraV): void {
    const sim = this.sim;
    if (o.pct > 0) {
      o.acc += o.pct;
      this.primera(o, -1);
    }
    const gastado = Math.floor(o.acc / CABLE_VIDA_H);
    if (gastado >= 80 && !o.marca) {
      o.marca = 1;
      sim.say(T.dicho.cableGastado);
    }
    if (gastado >= 100) {
      o.est = EstV.Rota;
      o.tarea = Tarea.Arreglar;
      o.pct = 0;
      this.trabajo(o.pos);
      sim.addCard({ title: T.cartas.cable.titulo, text: T.cartas.cable.texto, options: [], gravity: "amenaza", cause: T.cartas.cable.causa, source: "ind:vapor:cable", lugar: o.pos });
      this.publicar("cable:cortado", o.pos, -1, T.cartas.cable.causa);
      this.sucio = true;
    }
    this.objeto(o);
  }

  /** El horno de coque: una hulla se vuelve coque cada COQUE_HORAS, con su humo amarillo. */
  private cocer(o: ObraV): void {
    if (this.hulla() <= 0 && o.acc === 0) {
      o.pct = 0;
      this.objeto(o);
      return;
    }
    if (o.acc === 0) this.hullaUsada++;
    o.pct = 100;
    o.acc++;
    if (o.acc >= COQUE_HORAS) {
      o.acc = 0;
      this.coque++;
      this.primera(o, o.dueno);
    }
    if (this.humoDia !== this.hoy()) {
      this.humoDia = this.hoy();
      this.publicar("coque:humo", o.pos, o.dueno, "El horno de coque echa su humo amarillo.");
    }
    this.objeto(o);
  }

  /** La boca de vapor: tapada da; destapada quema a quien pasa junto a ella. */
  private boca(o: ObraV): void {
    if (o.tapada) {
      this.primera(o, o.dueno);
      return;
    }
    const ctx = eventsOf(this.sim)?.ctx;
    if (!ctx) return;
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      if (this.cheb(ag.pos[a], o.pos) <= 1 && !ctx.injured(ag.nameId[a])) injure(ctx, ag.nameId[a], false, T.causa.destapada, "quemadura");
    }
  }

  // ---------------------------------------------------------------- el día

  diaPasa(): void {
    if (!this.activo) return;
    const dias = 4 * DAYS_PER_SEASON;
    for (const o of this.obras) {
      if (o.k !== K("caldera") || o.est !== EstV.Hecha) continue;
      if (!o.cuidada) {
        o.oxAcc += Math.floor((this.dif.oxidoAnioPct * 100 * 100) / dias);
        if (o.oxAcc >= 10000) {
          o.oxido = Math.min(100, o.oxido + Math.floor(o.oxAcc / 10000));
          o.oxAcc %= 10000;
        }
      }
      o.cuidada = 0;
      if (o.oxido >= OXIDO_TRABA && o.valv === ValV.Buena) {
        o.valv = ValV.TrabadaOxido;
        this.sim.say(T.dicho.trabadaOxido);
        this.publicar("caldera:oxido", o.pos, o.dueno, T.dicho.trabadaOxido);
      }
      this.repartir(o);
    }
    this.version++;
  }

  // ---------------------------------------------------------------- vista, primera vez, sucesos

  private nObjeto(o: ObraV): number {
    if (o.est === EstV.Rota) return 3;
    const k = OBRAS_VAPOR[o.k];
    if (k === "caldera") return o.silbaH > 0 || (o.valv !== ValV.Buena && o.p >= TIEMBLA) ? 2 : o.fuego > 0 || o.p > 0 ? 1 : 0;
    if (k === "boca_vapor") return o.tapada ? 0 : 1;
    return o.pct > 0 ? 1 : 0;
  }

  /** El objeto de la obra en la vista (OBJ_INDUSTRIA 90 a 96) con su número: 0 quieta, 1 trabaja, 2 silba o tiembla, 3 rota. */
  private objeto(o: ObraV): void {
    const vi = vistaOf(this.sim);
    if (!vi || o.est === EstV.EnObra) return;
    const t = OBJ_DE(o.k);
    let ob = vi.objetoEn(o.pos);
    if (!ob || ob.t !== t) {
      if (ob) return;
      ob = vi.ponerCerca(t, 0, 0, false, o.pos) ?? undefined;
      if (!ob || ob.pos !== o.pos) return;
    }
    vi.ponerN(ob, this.nObjeto(o));
  }

  private primera(o: ObraV, persona: number): void {
    const bit = 1 << o.k;
    if (this.firsts & bit) return;
    this.firsts |= bit;
    const def = defDe(o);
    this.momento(`vapor:${OBRAS_VAPOR[o.k]}`, def.nombre, def.primera, def.cronica, persona, o.pos);
  }

  private momento(id: string, nombre: string, texto: string, cronica: string, persona: number, pos: number): void {
    const sim = this.sim;
    vistaOf(sim)?.momentoOtro(id, nombre, texto.replace("{n}", nom(this.nombre(persona))), persona, pos);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, ...(persona >= 0 ? { a: persona } : {}), s: `ind:${id}`, x: cronica.replace("{n}", persona >= 0 ? this.nombre(persona) : "Alguien") });
  }

  private publicar(k: HechoIndustria, casilla: number, persona: number, causa: string): void {
    publicarIndustria(this.sim, { k, tick: this.sim.tick, persona, casilla, ciudad: 0, causa });
  }

  // ---------------------------------------------------------------- pantalla

  tarjeta(pos: number): { titulo: string; lineas: string[]; botones: { act: string; label: string }[] } | null {
    const o = this.obraEn(pos);
    if (!o) {
      const l = this.lineaEn(pos);
      if (!l) return null;
      const h = l.built.filter(Boolean).length;
      return { titulo: LINEA_VAPOR.nombre, lineas: [h < l.tiles.length ? `En obra: ${h} de ${l.tiles.length} casillas.` : `${l.tiles.length} casillas.`], botones: [{ act: "quitar", label: "✕ Quitar" }] };
    }
    const k = OBRAS_VAPOR[o.k];
    const lineas: string[] = [];
    const botones: { act: string; label: string }[] = [];
    if (o.est === EstV.EnObra) lineas.push(T.tarjeta.enObra);
    if (o.est === EstV.Rota) lineas.push(T.tarjeta.rota);
    const barra = this.barraDe(pos);
    if (barra) lineas.push(barra);
    if (k === "caldera" && o.est !== EstV.EnObra) {
      lineas.push(T.tarjeta.presion(o.p, o.silbaH > 0, o.valv !== ValV.Buena && o.p >= TIEMBLA));
      lineas.push(T.tarjeta.agua(o.agua, this.aguaCerca(o.pos)));
      lineas.push(T.tarjeta.carga(Math.floor(o.carga / Math.max(1, o.fuego)), this.coque > 0 ? "coque" : this.hulla() > 0 ? "hulla" : "leña"));
      lineas.push(T.tarjeta.valvula(Vapor.valvula(o.valv)));
      lineas.push(T.tarjeta.oxido(o.oxido));
      lineas.push(T.tarjeta.fogonero(this.nombre(o.fogonero), this.sabeOficio(o.fogonero)));
      lineas.push(T.tarjeta.aprendiz(this.nombre(o.aprendiz), this.sabeOficio(o.aprendiz)));
      if (o.valv === ValV.Ninguna && this.sabe("valvula")) botones.push({ act: "valvula", label: "⊙ Ponerle válvula" });
      if (o.oxido > 0 || o.valv >= ValV.TrabadaOxido) botones.push({ act: "limpiar", label: "✧ Limpiar el óxido" });
    }
    if (k === "bomba_fuego") {
      const c = aguaOf(this.sim)?.obras.anegadasCerca(pos, BOMBA_R) ?? [];
      lineas.push(T.tarjeta.bomba(Math.floor((BOMBA_FUEGO_SACA * o.pct) / 100), Math.floor(c.reduce((s, x) => s + x.entra, 0) / 100)));
    }
    if (k === "torno_cable") lineas.push(T.tarjeta.cable(Math.min(100, Math.floor(o.acc / CABLE_VIDA_H))));
    if (k === "horno_coque") lineas.push(T.tarjeta.coque(this.coque, this.hulla()));
    if (k === "gran_rueda") {
      const aq = aguaOf(this.sim);
      const b = aq ? aq.basinAt(pos) : -1;
      if (aq && b >= 0) lineas.push(T.tarjeta.rueda(Math.floor((aq.level[b] * 100) / Math.max(1, aq.cap[b]))));
    }
    if (k === "boca_vapor" && o.est === EstV.Hecha) {
      lineas.push(T.tarjeta.boca(!!o.tapada));
      botones.push({ act: "tapa", label: o.tapada ? "◌ Destapar" : "● Tapar" });
    }
    botones.push({ act: "quitar", label: "✕ Quitar" });
    return { titulo: defDe(o).nombre, lineas, botones };
  }

  /** Lo que la vista dibuja: de a tres, casilla, presión y si silba (o tiembla). */
  foto(): Pick<IndustriaFoto, "calderas"> {
    const c: number[] = [];
    for (const o of this.obras) if (o.k === K("caldera") && o.est !== EstV.EnObra) c.push(o.pos, o.p, this.nObjeto(o) === 2 ? 1 : 0);
    return { calderas: Int32Array.from(c) };
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const b: Bloque = {
      v: INDUSTRIA_FORMAT,
      dados: [...this.dados].sort(),
      obras: this.obras.map((o) => ({ ...o })),
      lineas: this.lineas.map((l) => [l.tiles.slice(), l.built.slice()]),
      horas: [...this.horas.entries()].sort((a, b) => a[0] - b[0]),
      fumarolas: this.fumarolas.slice(),
      firsts: this.firsts,
      hullaUsada: this.hullaUsada,
      hullaExtra: this.hullaExtra,
      coque: this.coque,
      humoDia: this.humoDia,
    };
    return new TextEncoder().encode(JSON.stringify(b)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const b = parseVaporBlob(buf);
    if (!b) return;
    const size = this.m.size;
    const ok = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < size;
    this.dados = new Set(b.dados.filter((s) => (SABERES_VAPOR as readonly string[]).includes(s)));
    const base = nuevaObra(0, 0);
    this.obras = b.obras
      .filter((o) => o && typeof o === "object" && Number.isInteger(o.k) && o.k >= 0 && o.k < OBRAS_VAPOR.length && ok(o.pos))
      .map((o) => {
        const r = { ...base };
        for (const key of Object.keys(base) as (keyof ObraV)[]) if (typeof o[key] === "number" && Number.isFinite(o[key])) (r as Record<string, number>)[key] = o[key] as number;
        return r;
      });
    this.lineas = b.lineas.filter((l) => Array.isArray(l) && Array.isArray(l[0]) && l[0].every(ok)).map((l) => ({ tiles: l[0].slice(), built: l[0].map((_, n) => (l[1]?.[n] ? 1 : 0)) }));
    this.horas = new Map(b.horas.filter((h) => Array.isArray(h) && Number.isInteger(h[0])).map((h) => [h[0], Math.max(0, Math.min(APRENDE_H, h[1] | 0))]));
    this.fumarolas = b.fumarolas.filter(ok);
    this.firsts = b.firsts | 0;
    this.hullaUsada = Math.max(0, b.hullaUsada | 0);
    this.hullaExtra = Math.max(0, b.hullaExtra | 0);
    this.coque = Math.max(0, b.coque | 0);
    this.humoDia = b.humoDia | 0;
    this.sucio = true;
  }
}

/** Valida un bloque "vapor" (lanza si está dañado; null si es de un FORMAT que no se conoce: empieza de cero). */
export function parseVaporBlob(buf: ArrayBuffer): Bloque | null {
  const o = JSON.parse(new TextDecoder().decode(buf)) as Partial<Bloque>;
  if (!o || typeof o !== "object") throw new Error("Bloque vapor dañado.");
  if (o.v !== INDUSTRIA_FORMAT) return null;
  const arr = <X>(v: unknown): X[] => (Array.isArray(v) ? (v as X[]) : []);
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return {
    v: o.v,
    dados: arr<string>(o.dados).filter((s) => typeof s === "string"),
    obras: arr<ObraV>(o.obras),
    lineas: arr<[number[], number[]]>(o.lineas),
    horas: arr<[number, number]>(o.horas),
    fumarolas: arr<number>(o.fumarolas),
    firsts: num(o.firsts, 0),
    hullaUsada: num(o.hullaUsada, 0),
    hullaExtra: num(o.hullaExtra, 0),
    coque: num(o.coque, 0),
    humoDia: num(o.humoDia, -1),
  };
}

/**
 * Instala el vapor (al final de registerSystems, primero de los tramos de la fase 11). Sin saber del tramo ni bloque
 * guardado no hace nada más que mirar una vez por día si la colonia ya sabe algo de esto.
 */
export function installVapor(sim: Sim, st: SystemsState, dificultad?: string): Vapor {
  const v = new Vapor(sim, st, dificultad);
  modules.set(sim, v);
  const blob = sim.restoreBlobs?.[VAPOR_BLOB];
  if (blob) {
    v.restore(blob);
    delete sim.restoreBlobs![VAPOR_BLOB];
    v.activar();
  }
  st.jobs.custom[JOB_VAPOR] = { ticks: 300, time: (t) => v.tiempoDe(t), complete: (_id, t, a) => v.completar(t, a), label: (w) => (w ? "Trabajando en una obra de vapor" : "Yendo a la obra de vapor") };
  sim.onCommand("vapor" as Command["type"], (_s, c: Command) => {
    const o = c as unknown as OrdenVapor;
    if (o.type === "vapor") v.orden(o);
  });
  sim.addSystem({ name: "vapor", period: HORA_TICKS, offset: 37, run: () => v.horaPasa() });
  sim.addSystem({ name: "vapor-dia", period: TICKS_PER_DAY, offset: 41, run: () => v.diaPasa() });
  return v;
}

