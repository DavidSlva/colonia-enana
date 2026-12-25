/**
 * Fase 11, tramo 11c: el Rayo (docs/diseno.md, "Fase 11: tramos paralelos y sus contratos", fila 11c y ficha "Era 8 ·
 * Rayo"; decisión "Fase 11, tramo 11c: el rayo por barrios" de docs/decisiones.md).
 *
 *  - DINAMO (R1): junto a una fuente de una red de fuerza de la 10d (la rueda, el molino) convierte en rayo el 80 % de
 *    lo que a esa red le sobra (`rayoDeDinamo`): la dinamo no roba fuerza a las máquinas que ya mueve. Lejos de toda red
 *    de la 10d toma lo que dice la potencia de la ciudad (`ganchosIndustria(sim).potencia`, que da 11a con sus calderas),
 *    repartida entre esas dinamos. La casa de máquinas de la presa (R6) da rayo parejo mientras guarde agua.
 *  - BARRIOS (R2): un toque pone la caseta y conecta el barrio entero (el de 11d por su gancho; fuera de sus barrios, o
 *    sin 11d, el de 64 × 64 de `barrioDe`, numerado desde BARRIO_64) con su prioridad (3 lo último que se apaga, 0 lo
 *    primero). Una vez por hora `horaRed` (reparto.ts) reparte lo que dan las dinamos más lo guardado; el barrio que no
 *    alcanza se apaga ENTERO, con la causa en la barra.
 *  - JARRAS (R3): guardan lo que sobra al 70 %, hasta 400 cada una, y pierden 2 por día (su tarjeta lo dice).
 *  - LUZ BLANCA (R4): lámparas que se encienden con la luz de su barrio (las de arriba solo de noche; las de abajo
 *    siempre: galerías sin sol) y, junto a un bancal, lámparas de cultivo (rinde al cosechar, gancho al final de
 *    systems/huertos.ts). VENTILACIÓN (R5): el ventilador encendido saca humo de su cuarto (fuente negativa en aire.ts).
 *  - NINGÚN CORTE AL AZAR. Tres causas que se leen: SOBRECARGA (la red avisa desde el 90 %; si falta de golpe, esa hora
 *    va forzada y avisa, y el corte llega después), TORMENTA (avisada con días según la dificultad, con "Proteger la
 *    red": esa noche paran las dinamos y solo alumbran las jarras; sin proteger, el rayo corta el hilo de los barrios de
 *    menor prioridad por un día) y SABOTAJE (solo clásico y Desquiciado: un bando con su barrio a oscuras día tras día
 *    mientras otro tiene luz murmura y después corta el hilo del barrio más alumbrado). Nada explota por tener guardado.
 *
 * Perezoso: se abre con un saber del tramo (del saber de la partida o dado por `darRayo`, testkit.ts, mientras las eras
 * 7 a 9 no estén en ERAS). Sin eso no corre: ni bloque, ni flujo, ni ganchos, y la huella de una partida es la de
 * siempre. Bloque "rayo" (JSON, FORMAT 1). El flujo "rayo" no se usa: los empates se ordenan por id de barrio.
 */
import type { Sim, Command } from "../sim";
import type { SystemsState } from "../systems/state";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { aguaOf } from "../systems/agua";
import { aireOf } from "../systems/aire";
import { vistaOf, type Objeto } from "../systems/vista";
import { ponerLuzCultivo } from "../systems/huertos";
import { saberOf } from "../saber";
import { sociedadOf } from "../sociedad";
import { tieneForma } from "../eras/forma";
import { ganchosEdades } from "../edades/api";
import {
  RAYO_BLOB, INDUSTRIA_FORMAT, OBJ_INDUSTRIA, ACUMULADOR_CAP, ACUMULADOR_PIERDE_DIA, SOBRECARGA_AVISO_PCT, rayoDeDinamo, acumuladorDia,
  barrioDe, ganchosIndustria, publicarIndustria, type HechoIndustria, type IndustriaFoto, type Prioridad,
} from "../industria/api";
import { industriaDe, type IndustriaDificultad } from "../../content/industria";
import {
  SABERES_RAYO, COSAS_RAYO, COSA_RAYO, DINAMO_ALCANCE, REPRESA_DA, REPRESA_DIAS, REPRESA_LLENA_PCT, REPRESA_MEDIA_PCT, REPRESA_ALCANCE,
  NOCHE_DESDE, NOCHE_HASTA, AVISO_OLVIDA_H, AVISO_OLVIDA_PCT, TORMENTA_CADA, TORMENTA_DESDE, TORMENTA_HASTA, TORMENTA_CORTE_H,
  SABOTAJE_MURMURA_DIAS, SABOTAJE_DIAS, SABOTAJE_OSCURO_H, SABOTAJE_CORTE_H, SABOTAJE_PAUSA_DIAS, LAMPARA_CULTIVO_R, LAMPARA_CULTIVO_PCT,
  VENTILA, COSAS_TOPE, CAUSAS_CORTE, BARRIO_64, RAYO_TXT as T, type CosaRayo,
} from "../../content/rayo";
import { horaRed, repartirGuardado, esNoche, type BarrioRed } from "./reparto";

export { RAYO_BLOB };
export const HORA_TICKS = TICKS_PER_DAY / 24;

/** La orden del jugador (la valida `Rayo.orden`; 11j la agrega al protocolo y a `Command`). */
export type OrdenRayo =
  | { type: "rayo"; act: "poner"; k: CosaRayo; pos: number; prioridad?: number }
  | { type: "rayo"; act: "quitar"; pos: number }
  | { type: "rayo"; act: "prioridad"; barrio: number; prioridad: number };

const KI = new Map<string, number>(COSAS_RAYO.map((k, i) => [k, i]));
const K = (k: CosaRayo) => KI.get(k)!;
const OBJ_DE: Record<CosaRayo, number> = {
  dinamo: OBJ_INDUSTRIA.dinamo, caseta: OBJ_INDUSTRIA.casetaBarrio, acumulador: OBJ_INDUSTRIA.acumulador,
  lampara: OBJ_INDUSTRIA.lampara, ventilador: OBJ_INDUSTRIA.ventilador, represa: OBJ_INDUSTRIA.dinamo,
};

interface Cosa {
  k: number;
  pos: number;
  /** Barrio de la casilla (se rehace cada hora: los barrios de 11d pueden cambiar). */
  b: number;
  /** Jarras: lo guardado. Presa: el agua guardada (horas de rayo). */
  g: number;
  /** Caseta: su prioridad. */
  prio: Prioridad;
  /** Presa: la casilla de agua que mira. */
  ancla: number;
  /** Rayo de esta hora (dinamo y presa); encendida (lámpara, ventilador). */
  da: number;
  causa: string;
  on: boolean;
}

interface Corte { b: number; hasta: number; causa: number }
interface Tormenta { dia: number; card: number; proteger: number; golpe: number }
interface Aviso { avisada: boolean; bajo: number }

interface Bloque {
  v: number;
  dados: string[];
  cosas: number[][];
  cortes: number[][];
  avisos: [number, number, number][];
  tormentas: number[][];
  envidia: [string, number, number][];
  luz: number[];
  oscuro: number[][];
  firsts: number;
  stats: Record<string, number>;
  ultimoSabotaje: number;
  guardadoAntes: number;
  redesF: (number | string | number[])[][];
}

const modules = new WeakMap<Sim, Rayo>();

/** El rayo de una partida (undefined sin registerSystems o con `rayo: false`). */
export function rayoOf(sim: Sim): Rayo | undefined {
  return modules.get(sim);
}

const cheb = (w: number, plane: number, a: number, b: number): number => {
  if (Math.floor(a / plane) !== Math.floor(b / plane)) return Infinity;
  return Math.max(Math.abs((a % w) - (b % w)), Math.abs(Math.floor((a % plane) / w) - Math.floor((b % plane) / w)));
};

export class Rayo {
  activo = false;
  dados = new Set<string>();
  cosas: Cosa[] = [];
  cortes: Corte[] = [];
  /** Aviso de sobrecarga por red (clave: barrio en "Cada barrio su luz"; 0 en una sola red). */
  avisos = new Map<number, Aviso>();
  tormentas: Tormenta[] = [];
  /** Días seguidos de cada bando con su barrio a oscuras (clave del bando) y el día de la última cuenta. */
  envidia = new Map<string, { dias: number; dia: number }>();
  /** Barrios con luz (la última hora). */
  luz = new Set<number>();
  /** Horas a oscuras hoy de cada barrio conectado. */
  oscuro = new Map<number, number>();
  firsts = 0;
  stats = { cortes: 0, sobrecarga: 0, tormenta: 0, sabotaje: 0, sinAviso: 0, avisos: 0 };
  ultimoSabotaje = -1_000_000;
  guardadoAntes = 0;
  /**
   * Las redes de la 10d tal como quedaron en su última hora (`leerFuerza`, en el mismo tick que su balance). Se guardan:
   * el balance de la fuerza no se guarda y se rearma en su hora, así que leerlo en vivo tras cargar daría otra cosa.
   */
  redesF: { fuentes: number[]; da: number; pide: number; pct: number; causa: string }[] = [];
  /** Barra de la última hora (suma de las redes). Derivada: se rehace a la hora siguiente. */
  barra = { da: 0, pide: 0, guardado: 0, cap: 0, causa: "" };
  /** Para las pruebas: si hay tormenta el día d (sin esto, la huella de la semilla). */
  tormentaHook: ((d: number) => boolean) | null = null;
  version = 0;
  readonly dif: IndustriaDificultad;
  private ventila: (() => [number, number][]) | null = null;

  constructor(private readonly sim: Sim, readonly st: SystemsState, dificultad?: string) {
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

  /** Partida armada (testkit.ts): la colonia sabe estos saberes del tramo. Abre el módulo. */
  dar(ids: readonly string[]): void {
    for (const id of ids) if ((SABERES_RAYO as readonly string[]).includes(id)) this.dados.add(id);
    this.activar();
  }

  /** Abre el módulo: su bloque y sus ganchos. Una sola vez. */
  activar(): void {
    if (this.activo) return;
    this.activo = true;
    const sim = this.sim;
    sim.saveHooks.set(RAYO_BLOB, () => this.serialize());
    const g = ganchosIndustria(sim);
    g.rayo = { luz: (b) => this.luz.has(b) };
    g.pruebas.set("rayo_dinamo", () => {
      const ok = this.cosas.some((c) => (c.k === K("dinamo") || c.k === K("represa")) && c.da > 0) && this.luz.size > 0;
      return { ok, linea: ok ? T.prueba.ok : T.prueba.falta };
    });
    const vi = vistaOf(sim);
    if (vi) {
      const prev = vi.tarjetaExtraHook;
      vi.tarjetaExtraHook = (o: Objeto) => this.tarjetaObj(o) ?? prev?.(o) ?? null;
    }
    ponerLuzCultivo(sim, (i) => this.luzCultivo(i));
  }

  /** El barrio de una casilla: el de 11d si cae en uno; si no, el de 64 × 64 (desde BARRIO_64, para no mezclar ids). */
  barrioEn(i: number): number {
    const b = ganchosIndustria(this.sim).barrios?.barrio(i) ?? -1;
    if (b >= 0) return b;
    const m = this.m;
    return BARRIO_64 + barrioDe(i % m.w, Math.floor((i % (m.w * m.h)) / m.w), m.w);
  }

  /** Las casetas, una por barrio (la primera manda: si dos quedaron en el mismo barrio de 11d, la otra no cuenta). */
  private casetas(): Cosa[] {
    const vistos = new Set<number>();
    const out: Cosa[] = [];
    for (const c of this.cosas) if (c.k === K("caseta") && !vistos.has(c.b)) vistos.add(c.b), out.push(c);
    return out;
  }

  // ---------------------------------------------------------------- órdenes

  /** Prueba antes de poner: la causa si no se puede, o null. */
  probar(k: CosaRayo, pos: number): string | null {
    const sim = this.sim;
    const def = COSA_RAYO[k];
    if (!def) return T.no.lugar;
    if (!this.sabe(def.saber)) return T.no.saber(def.nombre);
    if (!Number.isInteger(pos) || pos < 0 || pos >= this.m.size) return T.no.lugar;
    if (this.cosas.length >= COSAS_TOPE) return T.no.tope;
    if (sim.stock.stone < def.piedra) return T.no.piedra(def.piedra);
    if (k === "dinamo" && !this.redCerca(pos, true) && !this.redCerca(pos) && !ganchosIndustria(sim).potencia) return T.no.sinFuente;
    if (k === "represa" && this.aguaCerca(pos) < 0) return T.no.sinAgua;
    if (k === "caseta" && this.casetas().some((c) => c.b === this.barrioEn(pos))) return T.no.yaBarrio;
    return null;
  }

  orden(c: OrdenRayo): string | null {
    if (!this.activo) return null;
    if (c.act === "poner") {
      const no = KI.has(c.k) ? this.probar(c.k, c.pos) : T.no.lugar;
      if (no) {
        this.sim.say(no);
        return no;
      }
      return this.poner(c.k, c.pos, c.prioridad ?? 1);
    }
    if (c.act === "quitar") {
      const k = this.cosas.findIndex((x) => x.pos === c.pos);
      if (k < 0) return T.no.lugar;
      const x = this.cosas[k];
      this.cosas.splice(k, 1);
      vistaOf(this.sim)?.quitarEn(x.pos, OBJ_DE[COSAS_RAYO[x.k]]);
      if (x.k === K("caseta") && !this.casetas().some((y) => y.b === x.b)) this.luz.delete(x.b), this.oscuro.delete(x.b);
      this.version++;
      return null;
    }
    if (c.act === "prioridad") {
      const cs = this.casetas().find((x) => x.b === c.barrio);
      if (!cs) return T.no.sinCaseta;
      cs.prio = Math.max(0, Math.min(3, Math.floor(c.prioridad))) as Prioridad;
      this.version++;
      return null;
    }
    return null;
  }

  private poner(k: CosaRayo, pos: number, prioridad: number): string | null {
    const sim = this.sim;
    const vi = vistaOf(sim);
    const o = vi ? vi.ponerCerca(OBJ_DE[k], 0, 1, false, pos) : null;
    if (vi && !o) {
      sim.say(T.no.lugar);
      return T.no.lugar;
    }
    const p = o ? o.pos : pos;
    sim.stock.stone -= COSA_RAYO[k].piedra;
    const prio = Math.max(0, Math.min(3, Math.floor(prioridad))) as Prioridad;
    this.cosas.push({ k: K(k), pos: p, b: this.barrioEn(p), g: 0, prio, ancla: k === "represa" ? this.aguaCerca(p) : -1, da: 0, causa: "", on: false });
    this.version++;
    return null;
  }

  /** La red de fuerza de la 10d con una fuente a DINAMO_ALCANCE de la casilla (en su nivel), o null. */
  private redCerca(pos: number, vivo = false) {
    const m = this.m;
    const plane = m.w * m.h;
    const redes = vivo ? (ganchosEdades(this.sim).fuerza?.redes() ?? []) : this.redesF;
    return redes.find((r) => r.fuentes.some((f) => cheb(m.w, plane, f, pos) <= DINAMO_ALCANCE)) ?? null;
  }

  /**
   * Por qué una red de la 10d da poco, en palabras: la causa de su barra si va floja; si no (sin máquinas que mover, su
   * barra no lo dice), el río de su rueda bajo; si no hay nada que la explique, ninguna.
   */
  private causaRed(r: { da: number; pide: number; pct: number; causa: string; fuentes: number[] }): string {
    if (r.pide > 0 && r.pct < 100) return r.causa;
    if (r.da <= r.pide) return T.causa.sinFuerza;
    const aq = aguaOf(this.sim);
    if (aq)
      for (const f of r.fuentes) {
        const b = aq.basinAt(f);
        if (b >= 0 && aq.level[b] * 100 < aq.cap[b] * REPRESA_LLENA_PCT) return T.causa.rioBajo;
      }
    return "";
  }

  /** Una casilla de agua de una cuenca a REPRESA_ALCANCE (la primera en orden), o -1. */
  private aguaCerca(pos: number): number {
    const aq = aguaOf(this.sim);
    if (!aq) return -1;
    aq.ensure();
    const m = this.m;
    const plane = m.w * m.h;
    const x = pos % m.w, y = Math.floor((pos % plane) / m.w), z = Math.floor(pos / plane);
    for (let dy = -REPRESA_ALCANCE; dy <= REPRESA_ALCANCE; dy++)
      for (let dx = -REPRESA_ALCANCE; dx <= REPRESA_ALCANCE; dx++) {
        if (!m.inBounds(x + dx, y + dy, z)) continue;
        const i = m.idx(x + dx, y + dy, z);
        if (aq.basinAt(i) >= 0) return i;
      }
    return -1;
  }

  onChoose(card: number, option: number): void {
    const t = this.tormentas.find((x) => x.card === card);
    if (!t) return;
    t.card = -1;
    t.proteger = option === 0 ? 1 : 0;
    if (t.proteger) this.sim.say(T.dicho.protegida);
    this.version++;
  }

  // ---------------------------------------------------------------- la hora

  /** ¿Hay tormenta de rayos el día `d`? Primavera y verano, uno de cada TORMENTA_CADA por una huella (sin azar guardado). */
  tormenta(d: number): boolean {
    if (this.tormentaHook) return this.tormentaHook(d);
    const season = Math.floor(d / DAYS_PER_SEASON) % 4;
    if (season > 1) return false;
    const h = (Math.imul((this.sim.seed | 0) + 0x7a11, 0x9e3779b1) ^ Math.imul(d + 977, 0x85ebca6b)) >>> 0;
    return (h >>> 9) % TORMENTA_CADA === 0;
  }

  private unaRed(): boolean {
    return !tieneForma(this.sim, "rayo_barrios");
  }

  /** Rayo de cada dinamo y presa esta hora. */
  private darHora(protegida: boolean): void {
    const sim = this.sim;
    const sinRed: Cosa[] = [];
    for (const c of this.cosas) {
      if (c.k === K("dinamo")) {
        if (protegida) {
          c.da = 0;
          c.causa = T.causa.protegida;
          continue;
        }
        const r = this.redCerca(c.pos);
        if (r) {
          c.da = rayoDeDinamo(Math.max(0, r.da - r.pide));
          c.causa = this.causaRed(r);
        } else sinRed.push(c);
      } else if (c.k === K("represa")) {
        const aq = aguaOf(sim);
        const b = aq && c.ancla >= 0 ? aq.basinAt(c.ancla) : -1;
        const pct = b >= 0 && aq ? Math.floor((aq.level[b] * 100) / Math.max(1, aq.cap[b])) : 0;
        c.g = Math.min(REPRESA_DIAS * 24, c.g + (pct >= REPRESA_LLENA_PCT ? 2 : pct >= REPRESA_MEDIA_PCT ? 1 : 0));
        if (protegida) (c.da = 0), (c.causa = T.causa.protegida);
        else if (c.g > 0) (c.da = REPRESA_DA), (c.causa = ""), c.g--;
        else (c.da = 0), (c.causa = T.causa.presaSeca);
      }
    }
    if (sinRed.length) {
      // La potencia de 11a suma lo que entregan sus redes y las de la 10d: la parte de la 10d ya la tienen las dinamos
      // junto a sus ruedas (y su balance no se guarda), así que aquí va solo lo de 11a.
      const pot = ganchosIndustria(sim).potencia?.da() ?? { n: 0, causa: "" };
      let deFuerza = 0;
      for (const r of ganchosEdades(sim).fuerza?.redes() ?? []) deFuerza += Math.min(r.da, r.pide);
      const cada = Math.floor(Math.max(0, pot.n - deFuerza) / sinRed.length);
      for (const c of sinRed) (c.da = rayoDeDinamo(cada)), (c.causa = c.da > 0 ? "" : pot.causa || T.causa.sinFuerza);
    }
  }

  /** Justo después de la hora de la fuerza (mismo tick): copia sus redes. */
  leerFuerza(): void {
    if (!this.activo) return;
    const redes = ganchosEdades(this.sim).fuerza?.redes() ?? [];
    this.redesF = redes.map((r) => ({ fuentes: r.fuentes.slice(), da: r.da, pide: r.pide, pct: r.pct, causa: r.causa }));
  }

  /** Una vez por hora: reparto, avisos, tormenta, cortes, lámparas y ventiladores. */
  horaPasa(): void {
    if (!this.activo) return;
    const sim = this.sim;
    const hoy = this.hoy(), h = this.hora();
    for (const c of this.cosas) c.b = this.barrioEn(c.pos);
    this.cortes = this.cortes.filter((c) => c.hasta > sim.tick);
    // La tormenta de esta noche.
    let protegida = false;
    const tor = this.tormentas.find((t) => t.dia === hoy);
    if (tor && h >= TORMENTA_DESDE && h <= TORMENTA_HASTA) {
      if (tor.proteger === 1) protegida = true;
      else if (!tor.golpe) {
        tor.golpe = 1;
        this.golpeTormenta();
      }
    }
    if (tor && tor.proteger === 1 && h === TORMENTA_HASTA + 1 && !tor.golpe) {
      tor.golpe = 1;
      sim.say(T.dicho.pasoTormenta);
    }
    this.darHora(protegida);
    const noche = esNoche(h, NOCHE_DESDE, NOCHE_HASTA);
    const plane = this.m.w * this.m.h;
    const casetas = this.casetas();
    const cortado = new Map<number, number>();
    for (const c of this.cortes) if (!cortado.has(c.b)) cortado.set(c.b, c.causa);
    // Lo que pide cada barrio: sus casas, las lámparas encendibles (las de arriba, de noche) y los ventiladores.
    const pide = new Map<number, number>();
    for (const c of casetas) pide.set(c.b, COSA_RAYO.caseta.pide);
    for (const c of this.cosas) {
      if (!pide.has(c.b)) continue;
      if (c.k === K("lampara") && (noche || c.pos >= plane)) pide.set(c.b, pide.get(c.b)! + COSA_RAYO.lampara.pide);
      if (c.k === K("ventilador")) pide.set(c.b, pide.get(c.b)! + COSA_RAYO.ventilador.pide);
    }
    // Las redes: una sola, o una por barrio ("Cada barrio su luz").
    const una = this.unaRed();
    const clave = (b: number) => (una ? 0 : b);
    const claves = una ? [0] : [...new Set(casetas.map((c) => c.b))].sort((a, b) => a - b);
    const nueva = new Set<number>();
    const apagadosFalta = new Set<number>();
    let bda = 0, bpide = 0, bg = 0, bcap = 0;
    const causas: string[] = [];
    for (const key of claves) {
      const dinamos = this.cosas.filter((c) => (c.k === K("dinamo") || c.k === K("represa")) && clave(c.b) === key);
      const jarras = this.cosas.filter((c) => c.k === K("acumulador") && clave(c.b) === key);
      const barrios: BarrioRed[] = casetas.filter((c) => clave(c.b) === key).map((c) => ({ id: c.b, pide: pide.get(c.b) ?? 0, prioridad: c.prio, cortado: cortado.has(c.b) }));
      const da = dinamos.reduce((s, c) => s + c.da, 0);
      const cap = jarras.length * ACUMULADOR_CAP;
      const guardado = jarras.reduce((s, c) => s + c.g, 0);
      const av = this.avisos.get(key) ?? { avisada: false, bajo: 0 };
      // Protegida de la tormenta: la decisión fue el aviso; lo que no alcanzan las jarras queda a oscuras sin "corte".
      const r = horaRed({ da, guardado, cap, barrios, avisada: av.avisada || protegida });
      repartirGuardado(jarras.length, r.guardado).forEach((g, n) => (jarras[n].g = g));
      if (protegida) {
        // Las horas de la tormenta no cuentan para el aviso de sobrecarga.
      } else if (r.sobrecarga && !av.avisada && barrios.length) this.avisar(da, r.pide, barrios);
      if (protegida) av.bajo = 0;
      else if (r.sobrecarga && barrios.length) (av.avisada = true), (av.bajo = 0);
      else if (r.pide * 100 < da * AVISO_OLVIDA_PCT) {
        av.bajo++;
        if (av.bajo >= AVISO_OLVIDA_H) av.avisada = false;
      } else av.bajo = 0;
      this.avisos.set(key, av);
      for (const b of r.encendidos) nueva.add(b);
      for (const b of r.apagados) apagadosFalta.add(b);
      bda += da;
      bpide += r.pide;
      bg += r.guardado;
      bcap += cap;
      const fuerzaCausa = dinamos.find((c) => c.causa)?.causa;
      if (fuerzaCausa && barrios.length && (r.apagados.length || r.sobrecarga || !da)) causas.push(fuerzaCausa);
    }
    // Los que se apagan esta hora, con su causa.
    const apagadosAhora: number[] = [];
    for (const c of casetas) {
      const b = c.b;
      const antes = this.luz.has(b);
      const ahora = nueva.has(b);
      if (!ahora) this.oscuro.set(b, (this.oscuro.get(b) ?? 0) + 1);
      if (antes && !ahora && protegida && !cortado.has(b)) continue; // la red protegida: lo eligió el jugador, no es un corte
      if (antes && !ahora) {
        const ci = cortado.get(b);
        const causa = ci !== undefined ? CAUSAS_CORTE[ci] : "sobrecarga";
        if (causa === "sobrecarga") {
          // La red ya avisó (horaRed no apaga sin aviso); se cuenta por si algún día no fuera así.
          if (!(this.avisos.get(clave(b))?.avisada ?? false)) this.stats.sinAviso++;
          this.stats.sobrecarga++;
          apagadosAhora.push(b);
          if (!(this.firsts & (1 << 8))) {
            this.firsts |= 1 << 8;
            sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "ind:rayo:corte", x: T.cronica.primerCorte(T.barrio(b)) });
          }
        }
        this.stats.cortes++;
        this.publicar("rayo:corte", c.pos, causa);
      }
    }
    if (apagadosAhora.length) sim.say(T.dicho.apagado(apagadosAhora.map(T.barrio).join(", "), causas[0] ?? T.por.sobrecarga));
    // Las jarras se vaciaron con barrios a oscuras.
    if (this.guardadoAntes > 0 && bg === 0 && apagadosFalta.size) {
      sim.say(T.dicho.vacio);
      const j = this.cosas.find((c) => c.k === K("acumulador"));
      this.publicar("acumulador:vacio", j ? j.pos : -1, T.dicho.vacio);
    }
    this.guardadoAntes = bg;
    this.luz = nueva;
    this.barra = { da: bda, pide: bpide, guardado: bg, cap: bcap, causa: this.causaBarra(casetas, cortado, causas, protegida) };
    // Lámparas, ventiladores y dinamos: su número en la vista (encendida o quieta).
    const vi = vistaOf(sim);
    for (const c of this.cosas) {
      const k = COSAS_RAYO[c.k];
      if (k === "lampara" || k === "ventilador") c.on = nueva.has(c.b) && (k === "ventilador" || noche || c.pos >= plane);
      else if (k === "dinamo" || k === "represa") c.on = c.da > 0;
      else if (k === "caseta") c.on = nueva.has(c.b);
      else c.on = c.g > 0;
      const o = vi?.objetoEn(c.pos);
      if (o && o.t === OBJ_DE[k]) vi!.ponerN(o, c.on ? 1 : 0);
    }
    this.cadenaAire();
    this.primeras();
    this.version++;
  }

  private causaBarra(casetas: Cosa[], cortado: Map<number, number>, causas: string[], protegida: boolean): string {
    const oscuros = casetas.filter((c) => !this.luz.has(c.b)).map((c) => c.b);
    const partes: string[] = [];
    if (protegida) partes.push(T.causa.protegida);
    else if (causas.length) partes.push(causas[0]);
    const porFalta = oscuros.filter((b) => !cortado.has(b));
    if (porFalta.length) partes.push(T.causa.apagados(porFalta.map(T.barrio).join(", ")));
    for (const b of oscuros.filter((x) => cortado.has(x))) partes.push(T.causa.cortado(b, T.por[CAUSAS_CORTE[cortado.get(b)!]]));
    return partes.join("; ");
  }

  /** La red avisa de la sobrecarga (la señal antes del corte). */
  private avisar(da: number, pide: number, barrios: readonly BarrioRed[]): void {
    const sim = this.sim;
    const menor = barrios.filter((b) => !b.cortado).sort((a, b) => a.prioridad - b.prioridad || b.id - a.id)[0];
    const nombre = menor ? T.barrio(menor.id) : "";
    this.stats.avisos++;
    const caseta = menor ? this.casetas().find((c) => c.b === menor.id) : undefined;
    sim.addCard({
      title: T.cartas.sobrecarga.titulo, text: T.cartas.sobrecarga.texto(da, pide, nombre), options: [], gravity: "amenaza",
      cause: T.cartas.sobrecarga.causa, source: "ind:rayo:sobrecarga", ...(caseta ? { lugar: caseta.pos } : {}),
    });
    this.publicar("rayo:sobrecarga", caseta ? caseta.pos : -1, T.cartas.sobrecarga.causa);
  }

  /** El rayo cae en el hilo de una red sin proteger: los barrios de menor prioridad quedan cortados un día. */
  private golpeTormenta(): void {
    const sim = this.sim;
    const tope = this.unaRed() ? 3 : 2;
    const golpeados = this.casetas().filter((c) => c.prio < tope).sort((a, b) => a.b - b.b);
    if (!golpeados.length) return;
    for (const c of golpeados) {
      this.cortes.push({ b: c.b, hasta: sim.tick + TORMENTA_CORTE_H * HORA_TICKS, causa: CAUSAS_CORTE.indexOf("tormenta") });
      this.stats.tormenta++;
    }
    const bs = golpeados.map((c) => T.barrio(c.b)).join(", ");
    sim.addCard({ title: T.cartas.nocheSinLuz.titulo, text: T.cartas.nocheSinLuz.texto(bs), options: [], gravity: "amenaza", cause: T.cartas.nocheSinLuz.causa, source: "ind:rayo:tormenta", lugar: golpeados[0].pos });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "ind:rayo:tormenta", x: T.cronica.nocheSinLuz(bs) });
  }

  private publicar(k: HechoIndustria, casilla: number, causa: string): void {
    publicarIndustria(this.sim, { k, tick: this.sim.tick, persona: -1, casilla, ciudad: 0, causa });
  }

  /** Los ventiladores encendidos sacan humo de su cuarto (se suma, encadenado, a `Aire.fuentesExtra`). */
  private cadenaAire(): void {
    const ai = aireOf(this.sim);
    if (!ai || !this.cosas.some((c) => c.k === K("ventilador"))) return;
    if (this.ventila && ai.fuentesExtra === this.ventila) return;
    const prev = ai.fuentesExtra;
    const propio = (): [number, number][] => {
      const out = prev ? prev().slice() : [];
      for (const c of this.cosas) if (c.k === K("ventilador") && c.on) out.push([c.pos, -VENTILA]);
      return out;
    };
    this.ventila = propio;
    ai.fuentesExtra = propio;
  }

  /** Lámpara de cultivo: el % de la cosecha de un bancal (100 sin lámpara encendida a LAMPARA_CULTIVO_R). */
  luzCultivo(i: number): number {
    const m = this.m;
    const plane = m.w * m.h;
    for (const c of this.cosas) if (c.k === K("lampara") && c.on && cheb(m.w, plane, c.pos, i) <= LAMPARA_CULTIVO_R) return LAMPARA_CULTIVO_PCT;
    return 100;
  }

  /** Primeras veces: la de cada cosa que funciona (un momento y su línea en la crónica). */
  private primeras(): void {
    for (const c of this.cosas) {
      const bit = 1 << c.k;
      if ((this.firsts & bit) || !c.on) continue;
      this.firsts |= bit;
      const k = COSAS_RAYO[c.k];
      const def = COSA_RAYO[k];
      vistaOf(this.sim)?.momentoOtro(`rayo:${k}`, def.nombre, def.primera, -1, c.pos);
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, s: `ind:rayo:${k}`, x: def.cronica });
    }
  }

  // ---------------------------------------------------------------- el día

  diaPasa(): void {
    if (!this.activo) {
      if (SABERES_RAYO.some((id) => this.sabe(id))) this.activar();
      else return;
    }
    const sim = this.sim;
    const hoy = this.hoy();
    for (const c of this.cosas) if (c.k === K("acumulador")) c.g = acumuladorDia(c.g);
    // Las tormentas que vienen: se avisan con los días de la dificultad (viene del cielo: siempre avisa).
    this.tormentas = this.tormentas.filter((t) => t.dia >= hoy);
    if (this.casetas().length)
      for (let d = hoy + 1; d <= hoy + Math.max(1, this.dif.tormentaAvisoDias); d++) {
        if (!this.tormenta(d) || this.tormentas.some((t) => t.dia === d)) continue;
        const card = sim.addCard({
          title: T.cartas.tormenta.titulo, text: T.cartas.tormenta.texto(d - hoy), options: T.cartas.tormenta.opciones.slice(),
          // Calmo es el refugio: si nadie responde, se protege sola.
          auto: this.dif.sabotaje ? 1 : 0, gravity: "amenaza", cause: T.cartas.tormenta.causa, source: "ind:rayo:tormenta_viene",
        });
        this.tormentas.push({ dia: d, card, proteger: -1, golpe: 0 });
        this.publicar("tormenta:viene", -1, T.cartas.tormenta.causa);
      }
    if (this.dif.sabotaje) this.sabotajeDia(hoy);
    else this.envidia.clear();
    this.oscuro.clear();
    this.version++;
  }

  /** El sabotaje: un bando con su barrio a oscuras mientras otro tiene luz murmura y después corta el hilo. */
  private sabotajeDia(hoy: number): void {
    const sim = this.sim;
    const so = sociedadOf(sim);
    const casetas = this.casetas();
    if (!so || casetas.length < 2) {
      this.envidia.clear();
      return;
    }
    const oscuroDe = (b: number) => (this.oscuro.get(b) ?? 0) >= SABOTAJE_OSCURO_H;
    const conectado = new Set(casetas.map((c) => c.b));
    const alumbrados = casetas.filter((c) => !oscuroDe(c.b));
    const ag = sim.agents;
    const vistos = new Set<string>();
    for (const bando of so.bandos) {
      vistos.add(bando.k);
      const vivos = bando.m.filter((p) => p >= 0 && p < ag.count && ag.tier[p] !== Tier.Free && ag.activity[p] !== Activity.Dead);
      const enOscuro = vivos.filter((p) => {
        const b = this.barrioEn(ag.pos[p]);
        return conectado.has(b) && oscuroDe(b);
      });
      const e = this.envidia.get(bando.k) ?? { dias: 0, dia: hoy };
      if (vivos.length && enOscuro.length * 2 >= vivos.length && alumbrados.length) {
        e.dias++;
        e.dia = hoy;
        const suyo = this.barrioEn(ag.pos[enOscuro[0]]);
        const nombre = so.bandoNombre(bando);
        if (e.dias === SABOTAJE_MURMURA_DIAS) sim.say(T.dicho.murmuran(nombre, T.barrio(suyo)));
        if (e.dias >= SABOTAJE_DIAS && hoy - this.ultimoSabotaje >= SABOTAJE_PAUSA_DIAS) {
          const blanco = alumbrados.filter((c) => c.b !== suyo).sort((a, b) => b.prio - a.prio || a.b - b.b)[0];
          if (blanco) {
            this.ultimoSabotaje = hoy;
            this.cortes.push({ b: blanco.b, hasta: sim.tick + SABOTAJE_CORTE_H * HORA_TICKS, causa: CAUSAS_CORTE.indexOf("sabotaje") });
            this.stats.sabotaje++;
            sim.addCard({
              title: T.cartas.sabotaje.titulo, text: T.cartas.sabotaje.texto(nombre, T.barrio(blanco.b), e.dias, T.barrio(suyo)), options: [],
              gravity: "amenaza", cause: T.cartas.sabotaje.causa, source: "ind:rayo:sabotaje", lugar: blanco.pos, personId: enOscuro[0],
            });
            sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: enOscuro[0], s: "ind:rayo:sabotaje", x: T.cronica.sabotaje(nombre, T.barrio(blanco.b)) });
            e.dias = 0;
          }
        }
      } else e.dias = 0;
      this.envidia.set(bando.k, e);
    }
    for (const k of [...this.envidia.keys()]) if (!vistos.has(k)) this.envidia.delete(k);
  }

  // ---------------------------------------------------------------- pantalla

  /** La tarjeta de una cosa del rayo (encadenada en `Vista.tarjetaExtraHook`). */
  tarjetaObj(o: Objeto): { titulo: string; texto: string } | null {
    const t = this.tarjeta(o.pos);
    return t ? { titulo: t.titulo, texto: t.lineas.join(" ") } : null;
  }

  tarjeta(pos: number): { titulo: string; lineas: string[] } | null {
    const c = this.cosas.find((x) => x.pos === pos);
    if (!c) return null;
    const k = COSAS_RAYO[c.k];
    const lineas: string[] = [];
    if (k === "dinamo") lineas.push(T.tarjeta.dinamo(c.da, c.causa));
    if (k === "represa") lineas.push(T.tarjeta.represa(Math.floor(c.g / 24)), T.tarjeta.dinamo(c.da, c.causa));
    if (k === "acumulador") lineas.push(T.tarjeta.acumulador(c.g, ACUMULADOR_CAP, ACUMULADOR_PIERDE_DIA));
    if (k === "caseta") lineas.push(T.tarjeta.caseta(c.b, c.prio, this.luz.has(c.b), COSA_RAYO.caseta.pide));
    if (k === "lampara") lineas.push(T.tarjeta.lampara(c.on));
    if (k === "ventilador") lineas.push(T.tarjeta.ventilador(c.on));
    lineas.push(this.barraTexto());
    return { titulo: COSA_RAYO[k].nombre, lineas };
  }

  /** "Rayo 160/200 · guardado 120/400: …" */
  barraTexto(): string {
    const b = this.barra;
    return T.barra(b.da, b.pide, b.guardado, b.cap, b.causa);
  }

  /** Lo que la vista dibuja (`IndustriaFoto.luz` y `redRayo`, para 11j). */
  foto(): Pick<IndustriaFoto, "luz" | "redRayo"> {
    const luz: number[] = [];
    for (const c of this.casetas().sort((a, b) => a.b - b.b)) luz.push(c.b, this.luz.has(c.b) ? 1 : 0, c.prio);
    return { luz: Int32Array.from(luz), redRayo: { da: this.barra.da, pide: this.barra.pide, guardado: this.barra.guardado, causa: this.barra.causa } };
  }

  /** % de lo que da la red que piden los barrios (desde SOBRECARGA_AVISO_PCT la pantalla lo pinta como señal). */
  cargaPct(): number {
    return this.barra.da > 0 ? Math.floor((this.barra.pide * 100) / this.barra.da) : this.barra.pide > 0 ? SOBRECARGA_AVISO_PCT : 0;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const b: Bloque = {
      v: INDUSTRIA_FORMAT,
      dados: [...this.dados].sort(),
      cosas: this.cosas.map((c) => [c.k, c.pos, c.b, c.g, c.prio, c.ancla, c.da, c.on ? 1 : 0]),
      cortes: this.cortes.map((c) => [c.b, c.hasta, c.causa]),
      avisos: [...this.avisos].sort((a, b) => a[0] - b[0]).map(([k, a]) => [k, a.avisada ? 1 : 0, a.bajo]),
      tormentas: this.tormentas.map((t) => [t.dia, t.card, t.proteger, t.golpe]),
      envidia: [...this.envidia].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([k, e]) => [k, e.dias, e.dia]),
      luz: [...this.luz].sort((a, b) => a - b),
      oscuro: [...this.oscuro].sort((a, b) => a[0] - b[0]),
      firsts: this.firsts,
      stats: { ...this.stats },
      ultimoSabotaje: this.ultimoSabotaje,
      guardadoAntes: this.guardadoAntes,
      redesF: this.redesF.map((r) => [r.da, r.pide, r.pct, r.causa, r.fuentes]),
    };
    return new TextEncoder().encode(JSON.stringify(b)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const b = parseRayoBlob(buf);
    if (!b) return;
    const size = this.m.size;
    const ok = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < size;
    this.dados = new Set(b.dados.filter((s) => (SABERES_RAYO as readonly string[]).includes(s)));
    this.cosas = b.cosas
      .filter((r) => Array.isArray(r) && r.length >= 8 && r[0] >= 0 && r[0] < COSAS_RAYO.length && ok(r[1]))
      .map((r) => ({ k: r[0], pos: r[1], b: r[2] | 0, g: Math.max(0, r[3] | 0), prio: Math.max(0, Math.min(3, r[4] | 0)) as Prioridad, ancla: r[5] | 0, da: Math.max(0, r[6] | 0), causa: "", on: !!r[7] }));
    this.cortes = b.cortes.filter((r) => Array.isArray(r) && r.length >= 3).map((r) => ({ b: r[0] | 0, hasta: r[1], causa: r[2] | 0 }));
    this.avisos = new Map(b.avisos.filter((r) => Array.isArray(r)).map((r) => [r[0] | 0, { avisada: !!r[1], bajo: r[2] | 0 }]));
    this.tormentas = b.tormentas.filter((r) => Array.isArray(r) && r.length >= 4).map((r) => ({ dia: r[0] | 0, card: r[1] | 0, proteger: r[2] | 0, golpe: r[3] | 0 }));
    this.envidia = new Map(b.envidia.filter((r) => Array.isArray(r) && typeof r[0] === "string").map((r) => [r[0], { dias: r[1] | 0, dia: r[2] | 0 }]));
    this.luz = new Set(b.luz.filter((x) => Number.isInteger(x)));
    this.oscuro = new Map(b.oscuro.filter((r) => Array.isArray(r)).map((r) => [r[0] | 0, r[1] | 0]));
    this.firsts = b.firsts | 0;
    for (const k of Object.keys(this.stats) as (keyof Rayo["stats"])[]) this.stats[k] = b.stats[k] | 0;
    this.ultimoSabotaje = b.ultimoSabotaje;
    this.guardadoAntes = b.guardadoAntes | 0;
    this.redesF = b.redesF
      .filter((r) => Array.isArray(r) && r.length >= 5 && Array.isArray(r[4]))
      .map((r) => ({ da: Number(r[0]) | 0, pide: Number(r[1]) | 0, pct: Number(r[2]) | 0, causa: String(r[3]), fuentes: (r[4] as number[]).filter(ok) }));
  }
}

/** Valida un bloque "rayo" (lanza si está dañado; null si es de un FORMAT que no se conoce: empieza de cero). */
export function parseRayoBlob(buf: ArrayBuffer): Bloque | null {
  const o = JSON.parse(new TextDecoder().decode(buf)) as Partial<Bloque>;
  if (!o || typeof o !== "object") throw new Error("Bloque rayo dañado.");
  if (o.v !== INDUSTRIA_FORMAT) return null;
  const arr = <X>(v: unknown): X[] => (Array.isArray(v) ? (v as X[]) : []);
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return {
    v: o.v,
    dados: arr<string>(o.dados).filter((s) => typeof s === "string"),
    cosas: arr<number[]>(o.cosas),
    cortes: arr<number[]>(o.cortes),
    avisos: arr<[number, number, number]>(o.avisos),
    tormentas: arr<number[]>(o.tormentas),
    envidia: arr<[string, number, number]>(o.envidia),
    luz: arr<number>(o.luz),
    oscuro: arr<number[]>(o.oscuro),
    firsts: num(o.firsts, 0),
    stats: o.stats && typeof o.stats === "object" ? (o.stats as Record<string, number>) : {},
    ultimoSabotaje: num(o.ultimoSabotaje, -1_000_000),
    guardadoAntes: num(o.guardadoAntes, 0),
    redesF: arr<(number | string | number[])[]>(o.redesF),
  };
}

/**
 * Instala el rayo (al final de registerSystems, en el orden de la fase 11: vapor, sucio, rayo, barrios…). Sin saber del
 * tramo ni bloque guardado no hace nada más que mirar una vez por día si la colonia ya sabe algo de esto.
 */
export function installRayo(sim: Sim, st: SystemsState, dificultad?: string): Rayo {
  const r = new Rayo(sim, st, dificultad);
  modules.set(sim, r);
  const blob = sim.restoreBlobs?.[RAYO_BLOB];
  if (blob) {
    r.restore(blob);
    delete sim.restoreBlobs![RAYO_BLOB];
    r.activar();
  }
  sim.onCommand("rayo" as Command["type"], (_s, c: Command) => {
    const o = c as unknown as OrdenRayo;
    if (o.type === "rayo") r.orden(o);
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose" && r.activo) r.onChoose(c.card, c.option);
  });
  // La hora: en el mismo tick que la de la fuerza (offset 23 en fuerza/index.ts) se copian sus redes, y en el de 11a
  // (offset 37 en vapor/index.ts; el rayo se instala después, así que corre después) se reparte con su potencia fresca.
  sim.addSystem({ name: "rayo-fuerza", period: HORA_TICKS, offset: 23, run: () => r.leerFuerza() });
  sim.addSystem({ name: "rayo", period: HORA_TICKS, offset: 37, run: () => r.horaPasa() });
  sim.addSystem({ name: "rayo-dia", period: TICKS_PER_DAY, offset: 47, run: () => r.diaPasa() });
  return r;
}
