/**
 * Fase 9, tramo 9c: armas y armaduras (fichas W1, W2, W3 y W17 de "Fase 9: guerra y diplomacia" en docs/diseno.md;
 * decisión "Fase 9, tramo 9c: armas y armaduras" en docs/decisiones.md). Da `ArmasHook` (contrato en guerra/api.ts).
 *
 * - LAS PIEZAS: rodela, casco, lanza de guerra, maza y honda son formas de la elaboración (ids 14 en adelante de
 *   FORMAS), con material, grado por causas (cimiento 21), autor, desgaste y ataduras, en los mismos arreglos que las
 *   herramientas y en el mismo bloque "elaboracion" (sin cambiar su FORMAT). Viven en el ESTANTE DE ARMAS (holder
 *   ARMERO, objeto OBJ_ARMERO de vista.ts) o en quien se arma (holder = agente, fuera de la mano de trabajo).
 *   El hacha de guerra, la hoja de filo duro y el carro son datos sin abrir (entran con su era en la fase 10).
 * - QUIÉN SE ARMA: la guardia (`guardia`, la pone 9b), los reclutados y, si el jugador lo decidió ("Armar a todos",
 *   orden `{type:"armar"}`), todos los adultos. En ese orden y por Combate, cada uno toma lo mejor del estante (la
 *   suya con nombre primero). Lo que nadie lleva vuelve al estante.
 * - LA RESERVA (familia "armas", ajuste de tres niveles como las herramientas): un arma por cada uno que se arma, más
 *   rodela, casco y repuesto según el nivel. Se hacen en los ratos de quien talla o cose, DESPUÉS de todo lo demás
 *   (`proxima` código 7 de index.ts) y solo con material de sobra: en paz, sin guardia, nadie las pide y la economía
 *   no cambia.
 * - SE GASTAN Y SE REPARAN: un punto por día que se llevan (la guardia vigila y practica) y lo que pida el choque
 *   (`gastar`); en "por romperse" la colonia las ata de nuevo como toda herramienta.
 * - LA HISTORIA: la primera de cada forma tiene nombre (como las herramientas); la rodela que paró un golpe de muerte
 *   (`salvo`, lo llama 9b) se llama "la que salvó a {n}", es de quien salvó y se hereda.
 *
 * Determinismo: sin azar salvo los cortes de "Armar a todos" (flujo "elab-armas", pedido solo entonces); colonos y
 * piezas en orden de índice; enteros. Costo: nada si no hay armas ni quien se arme; si no, O(piezas + colonos) cada
 * ELAB_PERIOD ticks.
 */
import { Activity, Tier } from "../agents";
import type { Sim } from "../sim";
import type { SystemsState } from "../systems/state";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { ganchosDe, type ArmasHook } from "../guerra/api";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import { vistaOf, OBJ_REPISA, OBJ_ARMERO } from "../systems/vista";
import { sociedadOf } from "../sociedad";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { exteriorOf } from "../exterior";
import { SKILL_COMBATE } from "../systems/worktypes";
import { TOOL_STONE } from "../systems/tuning";
import { gearArma, MANO_ARMA } from "../protocol";
import {
  ARMAS, ARMAS_DESDE, ARMAS_TXT, ARMAR_FRENOS, Arma, DEFENSA_CASCO, DEFENSA_MAT, FORMAS, GRADOS, HERR_COMO_ARMA, MATERIALES,
  MAT_CUERO, MAT_FIBRA, MAT_MIMBRE, MAT_PIEL, Tinte, armaDe, cascoVista, escudoVista, placaVista, gradoDe, nombrePieza, tramoDe,
  MAT_ESCAMA_PLACA, MAT_QUITINA, PLACAS_PIEZA,
} from "../../content/formas";
import type { ArmasElab, Elaboracion, ElabTarjeta } from "./index";

/** Dónde está un arma que nadie lleva: en el estante de armas. */
export const ARMERO = -4;
/** Familia de la reserva de armas en la orden "reserva" (0 herramientas, 1 vasijas). */
export const FAM_ARMAS = 2;
/** Flujo de azar de los cortes de "Armar a todos" (se pide solo con todos armados: en paz no existe). */
export const FLUJO_ARMAS = "elab-armas";
/** Formas que se hacen hoy (las de eras siguientes no). */
const HOY = ARMAS.filter((d) => !d.futura).map((d) => d.f);
const NA = ARMAS.length;
const FL_LIBRE = 128, FL_PULIDA = 1;
/** Piedra que se deja siempre sin tocar para las armas (como PIEDRA_PISO de las herramientas, un poco más). */
const PISO_PIEDRA = 8;

const modules = new WeakMap<Sim, Armas>();
export function armasOf(sim: Sim): Armas | undefined {
  return modules.get(sim);
}

/** Lo que lleva un agente (índices de pieza, -1 nada). */
interface Lleva {
  arma: number;
  escudo: number;
  casco: number;
}

export class Armas implements ArmasElab, ArmasHook {
  /** Agentes de la guardia (9b lo pone; sin él, solo los reclutados y "Armar a todos"). */
  guardia: (() => readonly number[]) | null = null;
  /**
   * "Organizar en paz" (9b, la milicia): la forma de arma que prefiere un agente por el papel de su escuadra (−1
   * ninguna). Sin él, o con −1 para todos, el reparto es el de siempre.
   */
  prefiere: ((agente: number) => number) | null = null;
  private cache: Lleva[] = [];
  private cacheV = -1;
  private cacheN = -1;

  constructor(
    readonly sim: Sim,
    readonly e: Elaboracion,
    private readonly st: SystemsState,
  ) {}

  // ---------------------------------------------------------------- lo de cada pieza

  esArma(k: number): boolean {
    const e = this.e;
    return k >= 0 && k < e.n && !(e.flags[k] & FL_LIBRE) && e.forma[k] >= ARMAS_DESDE && e.forma[k] < ARMAS_DESDE + NA;
  }

  /** Puntos de la pieza (0..30): su ataque o su defensa por material, grado y desgaste. */
  puntos(k: number): number {
    const e = this.e;
    const d = armaDe(e.forma[k]);
    if (!d) return 0;
    const m = e.mat[k];
    const base = d.hueco === "escudo" ? (DEFENSA_MAT[m] ?? d.defensa) : d.hueco === "casco" ? (DEFENSA_CASCO[m] ?? d.defensa) : d.ataque;
    let v = Math.floor((base * (100 + GRADOS[e.grado[k]].uso + 5 * (MATERIALES[m]?.puntos ?? 0))) / 100);
    if (e.tramo(k) === 3) v = Math.floor((v * 70) / 100);
    return Math.max(1, Math.min(30, v));
  }

  private nombre(k: number): string {
    const e = this.e;
    return nombrePieza(e.forma[k], e.mat[k], (e.flags[k] & FL_PULIDA) !== 0);
  }

  /** "lanza de guerra de basalto buena". */
  private corto(k: number): string {
    const e = this.e;
    const g = e.grado[k];
    return g === 1 ? this.nombre(k) : `${this.nombre(k)} ${gradoDe(e.forma[k], g)}`;
  }

  private condenada(k: number): boolean {
    return this.e.tramo(k) === 3 && this.e.atadas[k] >= 2;
  }

  // ---------------------------------------------------------------- quién se arma

  /** ¿Lo decidió el jugador? */
  get todos(): boolean {
    return this.e.armarTodos;
  }

  private vivo(a: number): boolean {
    const ag = this.sim.agents;
    return a >= 0 && a < ag.count && ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead;
  }

  private adulto(a: number): boolean {
    const pp = this.sim.people;
    return !pp?.lifeStage || pp.lifeStage(this.sim.agents.nameId[a]) !== 0;
  }

  private reclutado(a: number): boolean {
    const ex = this.st.extra;
    return a < ex.capacity && ex.drafted[a] === 1;
  }

  /** La guardia viva (9b), sin repetidos ni niños. */
  private deLaGuardia(): number[] {
    const out: number[] = [];
    const g = this.guardia?.() ?? [];
    for (const a of g) if (this.vivo(a) && this.adulto(a) && !out.includes(a)) out.push(a);
    return out;
  }

  /**
   * Los que se arman, en el orden en que eligen del estante: la guardia, los reclutados y, con "Armar a todos", los
   * demás adultos; dentro de cada grupo por Combate (de más a menos) y por índice. `nG`: cuántos son guardia o
   * reclutados (los que piden casco con "Lo justo").
   */
  armados(): { lista: number[]; nG: number } {
    const sim = this.sim;
    const ag = sim.agents;
    const pp = sim.people;
    const comb = (a: number) => (pp ? pp.skillLevel(ag.nameId[a], SKILL_COMBATE) | 0 : 0);
    const porCombate = (x: number[]) => x.sort((a, b) => comb(b) - comb(a) || a - b);
    const guardia = this.deLaGuardia();
    const en = new Uint8Array(ag.count);
    for (const a of guardia) en[a] = 1;
    const recl: number[] = [];
    const resto: number[] = [];
    for (let a = 0; a < ag.count; a++) {
      if (en[a] || !this.vivo(a) || !this.adulto(a)) continue;
      if (this.reclutado(a)) recl.push(a);
      else if (this.e.armarTodos) resto.push(a);
    }
    porCombate(recl);
    porCombate(resto);
    const lista = [...porCombate(guardia), ...recl, ...resto];
    return { lista, nG: guardia.length + recl.length };
  }

  // ---------------------------------------------------------------- la reserva (familia "armas")

  /** Cuántas pide el estante de cada forma (índice = forma − ARMAS_DESDE). */
  pide(out = new Int32Array(NA)): Int32Array {
    out.fill(0);
    const { lista, nG } = this.armados();
    const n = lista.length;
    if (n === 0) return out;
    const e = this.e;
    const lvl = e.nivelArmas;
    const honda = e.sabe("honda") ? Math.floor(n / 4) : 0;
    let cuerpo = n - honda;
    if (lvl === 2) cuerpo = Math.ceil((cuerpo * 3) / 2);
    const rep = lvl >= 1 ? Math.ceil(n / 5) : 0;
    const melee = cuerpo + rep;
    const lanzas = e.sabe("caza_certera") ? Math.ceil((melee * 2) / 3) : 0;
    out[Arma.LanzaGuerra - ARMAS_DESDE] = lanzas;
    out[Arma.Maza - ARMAS_DESDE] = melee - lanzas;
    out[Arma.Honda - ARMAS_DESDE] = honda;
    // La milicia: lo que prefieren por su papel se pide (si se sabe hacer), sin bajar lo de siempre.
    if (this.prefiere) {
      const quiere = new Int32Array(NA);
      for (const a of lista) {
        const f = this.prefiere(a);
        if (f >= ARMAS_DESDE && f - ARMAS_DESDE < NA && armaDe(f)?.hueco === "arma" && e.sabe(FORMAS[f].clave)) quiere[f - ARMAS_DESDE]++;
      }
      for (let i = 0; i < NA; i++) if (quiere[i] > out[i]) out[i] = quiere[i];
    }
    if (e.sabe("parar")) {
      out[Arma.Escudo - ARMAS_DESDE] = lvl === 0 ? 0 : lvl === 1 ? n : n + rep;
      out[Arma.Casco - ARMAS_DESDE] = lvl === 0 ? 0 : lvl === 1 ? nG : n;
    }
    return out;
  }

  /** Cuántas hay de cada forma (en el estante y en quien se arma), sin las que ya no tienen arreglo. */
  cuenta(out = new Int32Array(NA), soloEstante = false): Int32Array {
    out.fill(0);
    const e = this.e;
    for (let k = 0; k < e.n; k++) {
      if (!this.esArma(k) || this.condenada(k)) continue;
      if (soloEstante && e.holder[k] !== ARMERO) continue;
      out[e.forma[k] - ARMAS_DESDE]++;
    }
    return out;
  }

  private readonly pTmp = new Int32Array(NA);
  private readonly cTmp = new Int32Array(NA);

  /** El arma que más falta y tiene con qué hacerse (-1). Primero el arma de mano, después la rodela, la honda y el casco. */
  aHacer(): number {
    const p = this.pide(this.pTmp);
    if (!p.some((x) => x > 0)) return -1;
    const c = this.cuenta(this.cTmp);
    const orden = [Arma.LanzaGuerra, Arma.Maza, Arma.Escudo, Arma.Honda, Arma.Casco];
    // Entre la lanza y la maza, la que más falta.
    if (p[Arma.Maza - ARMAS_DESDE] - c[Arma.Maza - ARMAS_DESDE] > p[Arma.LanzaGuerra - ARMAS_DESDE] - c[Arma.LanzaGuerra - ARMAS_DESDE]) orden.splice(0, 2, Arma.Maza, Arma.LanzaGuerra);
    for (const f of orden) {
      const i = f - ARMAS_DESDE;
      if (p[i] > c[i] && this.e.sabe(FORMAS[f].clave) && this.hayMaterial(f)) return f;
    }
    return -1;
  }

  /** ¿Hay con qué hacerla sin tocar lo que piden las herramientas, la hoguera y los mayores (pielPiso)? */
  hayMaterial(f: number): boolean {
    const sim = this.sim;
    const e = this.e;
    const sa = stoneAgeOf(sim);
    const fuel = sa?.fuel ?? 0, hide = sa?.hide ?? 0;
    switch (f) {
      case Arma.LanzaGuerra:
        return sim.stock.stone >= TOOL_STONE + PISO_PIEDRA;
      case Arma.Maza:
        return sim.stock.stone >= TOOL_STONE + 1 + PISO_PIEDRA;
      case Arma.Honda:
        return e.cuerda >= 1 || fuel >= 4;
      case Arma.Escudo:
        return this.placa() >= 0 || (e.sabe("cestos") && fuel >= 4) || e.of.cuero >= 1 || hide >= 1 + e.pielPiso();
      case Arma.Casco:
        return this.placa() >= 0 || e.of.cuero >= 1 || hide >= 1 + e.pielPiso();
    }
    return false;
  }

  /** Gasta el material de la forma `f` y dice de qué salió (-1 si ya no alcanza). */
  material(f: number, elegirPiedra: (need: number) => number): number {
    const sim = this.sim;
    const e = this.e;
    const sa = stoneAgeOf(sim);
    if (!this.hayMaterial(f) || !sa) return -1;
    switch (f) {
      case Arma.LanzaGuerra:
      case Arma.Maza: {
        const need = f === Arma.Maza ? TOOL_STONE + 1 : TOOL_STONE;
        const mat = elegirPiedra(need);
        sim.stock.stone -= need;
        const mm = MATERIALES[mat]?.mat ?? 0;
        if (mm) e.usado[mm] += need;
        return mat;
      }
      case Arma.Honda:
        if (e.cuerda >= 1) e.cuerda--;
        else sa.fuel -= 2;
        return MAT_FIBRA;
      case Arma.Escudo:
        if (this.tomarPlaca()) return this.ultimaPlaca;
        if (e.of.cuero >= 1) {
          e.of.cuero--;
          return MAT_CUERO;
        }
        if (e.sabe("cestos") && sa.fuel >= 4) {
          sa.fuel -= 2;
          return MAT_MIMBRE;
        }
        sa.hide--;
        return MAT_PIEL;
      case Arma.Casco:
        if (this.tomarPlaca()) return this.ultimaPlaca;
        if (e.of.cuero >= 1) {
          e.of.cuero--;
          return MAT_CUERO;
        }
        sa.hide--;
        return MAT_PIEL;
    }
    return -1;
  }

  /**
   * Fase 8e, tramo C5c: la placa de criatura que hay para una rodela o un casco (la escama en placa del bocalodo
   * primero, que para más; después la quitina del tamborilero), o -1. Sin las criaturas (`e.materiaCriatura` nulo),
   * -1 siempre: la economía de la 9c no cambia.
   */
  placa(): number {
    const mc = this.e.materiaCriatura;
    if (!mc) return -1;
    for (const m of [MAT_ESCAMA_PLACA, MAT_QUITINA]) if (mc.hay(MATERIALES[m].id) >= PLACAS_PIEZA) return m;
    return -1;
  }
  private ultimaPlaca = -1;
  private tomarPlaca(): boolean {
    const m = this.placa();
    const mc = this.e.materiaCriatura;
    if (m < 0 || !mc || mc.tomar(MATERIALES[m].id, PLACAS_PIEZA) < PLACAS_PIEZA) return false;
    this.ultimaPlaca = m;
    return true;
  }

  // ---------------------------------------------------------------- quién lleva qué

  /** Lo que lleva cada agente (caché que se rearma cuando cambian las piezas; leerlo no cambia la partida). */
  llevaDe(a: number): Lleva | null {
    const e = this.e;
    if (this.cacheV !== e.version || this.cacheN !== e.n) {
      this.cacheV = e.version;
      this.cacheN = e.n;
      this.cache = [];
      for (let k = 0; k < e.n; k++) {
        if (!this.esArma(k) || e.holder[k] < 0) continue;
        const h = e.holder[k];
        const l = (this.cache[h] ??= { arma: -1, escudo: -1, casco: -1 });
        const d = armaDe(e.forma[k])!;
        if (d.hueco === "escudo") l.escudo = k;
        else if (d.hueco === "casco") l.casco = k;
        else if (d.hueco === "arma") l.arma = k;
      }
    }
    return this.cache[a] ?? null;
  }

  /**
   * El reparto (cada pasada): lo que lleva quien ya no se arma vuelve al estante; después, en el orden de `armados`,
   * cada uno toma (o cambia por) lo mejor del estante en cada hueco. La suya con nombre, primero.
   */
  repartir(): void {
    const e = this.e;
    const sim = this.sim;
    let hay = false;
    for (let k = 0; k < e.n && !hay; k++) if (this.esArma(k)) hay = true;
    if (!hay) return;
    const { lista } = this.armados();
    const en = new Uint8Array(sim.agents.count + 1);
    for (const a of lista) en[a] = 1;
    for (let k = 0; k < e.n; k++) {
      if (!this.esArma(k) || e.holder[k] < 0) continue;
      const h = e.holder[k];
      if (h >= sim.agents.count || !en[h] || !this.vivo(h)) {
        e.holder[k] = ARMERO;
        e.version++;
      }
    }
    if (!lista.length) return;
    const soc = sociedadOf(sim);
    const llevaHueco = (a: number, hueco: string): number => {
      for (let k = 0; k < e.n; k++) if (this.esArma(k) && e.holder[k] === a && armaDe(e.forma[k])!.hueco === hueco) return k;
      return -1;
    };
    // La milicia: la forma que prefiere cada uno por su papel vale más que cualquier otra (solo en el hueco del arma).
    const pref = this.prefiere;
    const PREF = 1 << 20;
    const valor = (a: number, k: number, hueco: string): number => {
      const v = this.puntos(k);
      if (!pref || hueco !== "arma") return v;
      const f = pref(a);
      return f >= 0 && e.forma[k] === f ? v + PREF : v;
    };
    for (const hueco of ["arma", "escudo", "casco"] as const) {
      for (const a of lista) {
        const pid = sim.agents.nameId[a];
        const cur = llevaHueco(a, hueco);
        let best = -1, bestV = cur >= 0 ? valor(a, cur, hueco) : -1, suya = -1;
        for (let k = 0; k < e.n; k++) {
          if (!this.esArma(k) || e.holder[k] !== ARMERO || armaDe(e.forma[k])!.hueco !== hueco || this.condenada(k)) continue;
          const d = e.nid[k] && soc ? soc.duenoDe(e.nid[k]) : -1;
          if (d >= 0 && d === pid) suya = k;
          if (d >= 0 && d !== pid) continue; // la con nombre de otro no se toma
          const v = valor(a, k, hueco);
          if (v > bestV) {
            best = k;
            bestV = v;
          }
        }
        const toma = suya >= 0 && suya !== cur ? suya : best;
        if (toma < 0) continue;
        if (cur >= 0) e.holder[cur] = ARMERO;
        e.holder[toma] = a;
        e.version++;
      }
    }
    if (pref) this.cambiarPorPapel(lista, llevaHueco);
  }

  /**
   * La milicia: quien no consiguió la forma que prefiere la cambia con otro que la lleva sin preferirla (si el otro
   * prefiere la suya o no prefiere nada). Una pasada, en el orden de `armados`.
   */
  private cambiarPorPapel(lista: number[], llevaHueco: (a: number, hueco: string) => number): void {
    const e = this.e;
    const pref = this.prefiere!;
    for (const a of lista) {
      const f = pref(a);
      if (f < 0) continue;
      const mia = llevaHueco(a, "arma");
      if (mia >= 0 && e.forma[mia] === f) continue;
      for (const b of lista) {
        if (b === a) continue;
        const suya = llevaHueco(b, "arma");
        if (suya < 0 || e.forma[suya] !== f) continue;
        const fb = pref(b);
        if (fb === f || (fb >= 0 && (mia < 0 || e.forma[mia] !== fb))) continue;
        if (e.nid[suya] || (mia >= 0 && e.nid[mia])) continue; // las con nombre no se cambian
        e.holder[suya] = a;
        if (mia >= 0) e.holder[mia] = b;
        e.version++;
        break;
      }
    }
  }

  // ---------------------------------------------------------------- ArmasHook y lo que usa 9b

  /** `ArmasHook`: arma y armadura de un agente (0..30) con su causa en palabras. */
  fuerza(agente: number): { arma: number; armadura: number; causa: string } {
    const l = this.llevaDe(agente);
    const partes: string[] = [];
    let arma = 0, armadura = 0;
    if (l && l.arma >= 0) {
      arma = this.puntos(l.arma);
      partes.push(this.corto(l.arma));
    } else {
      // Sin arma de verdad, la herramienta del trabajo (la lanza de caza, el pico).
      const k = this.e.piezaDe(agente);
      const v = k >= 0 ? (HERR_COMO_ARMA[this.e.forma[k]] ?? 0) : 0;
      if (v > 0) {
        arma = v;
        partes.push(ARMAS_TXT.causaHerr(`${FORMAS[this.e.forma[k]].art} ${FORMAS[this.e.forma[k]].nombre}`));
      }
    }
    if (l && l.escudo >= 0) {
      armadura += this.puntos(l.escudo);
      partes.push(this.corto(l.escudo));
    }
    if (l && l.casco >= 0) {
      armadura += this.puntos(l.casco);
      partes.push(this.corto(l.casco));
    }
    return { arma: Math.min(30, arma), armadura: Math.min(30, armadura), causa: partes.length ? partes.join(", ") : "sin armas" };
  }

  /** Lo propio de lo que lleva (para 9b: la honda tira antes, la lanza rinde en la boca angosta, la maza contra casco). */
  detalle(agente: number): { forma: number; honda: boolean; lanza: boolean; maza: boolean; escudo: boolean; casco: boolean; rinde: string } {
    const l = this.llevaDe(agente);
    const f = l && l.arma >= 0 ? this.e.forma[l.arma] : -1;
    return {
      forma: f,
      honda: f === Arma.Honda,
      lanza: f === Arma.LanzaGuerra,
      maza: f === Arma.Maza,
      escudo: !!l && l.escudo >= 0,
      casco: !!l && l.casco >= 0,
      rinde: f >= 0 ? (armaDe(f)?.rinde ?? "") : "",
    };
  }

  /** Los que van armados hoy (agentes). */
  portadores(): number[] {
    const out: number[] = [];
    for (let a = 0; a < this.sim.agents.count; a++) if (this.llevaDe(a)) out.push(a);
    return out;
  }

  /** El choque (9b) o la práctica gastan lo que lleva `agente` (`veces` pasadas por pieza). */
  gastar(agente: number, veces = 1): void {
    const e = this.e;
    for (let k = 0; k < e.n; k++) {
      if (!this.esArma(k) || e.holder[k] !== agente) continue;
      for (let i = 0; i < veces && this.esArma(k) && e.holder[k] === agente; i++) e.gastar(k, agente);
    }
  }

  /**
   * La rodela de `agente` paró un golpe de muerte (lo llama 9b): la rodela toma nombre ("la que salvó a Brom"), es de
   * quien salvó y se hereda; momento, crónica y un recuerdo bueno. Sin rodela, nada.
   */
  salvo(agente: number): void {
    const l = this.llevaDe(agente);
    if (!l || l.escudo < 0) return;
    const sim = this.sim;
    const e = this.e;
    const k = l.escudo;
    const pid = sim.agents.nameId[agente];
    const pila = (sim.names[pid] ?? "alguien").split(" ")[0];
    if (!e.nid[k]) e.nombrar(k, "salvo", pid);
    const nm = e.nombres.get(e.nid[k]);
    const gloss = ARMAS_TXT.salvoGloss(pila);
    // La primera vez que salva a alguien, su nombre dice a quién (aunque ya tuviera nombre por ser la primera).
    if (nm && !nm.g.includes("salvó")) {
      nm.g = gloss;
      const w = nm.w;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: pid, s: "pieza:salvo:escudo", s2: w, x: ARMAS_TXT.cronicaSalvo(sim.names[pid] ?? pila, this.nombre(k), w) });
    }
    vistaOf(sim)?.momentoOtro("rodela_salvo", "La rodela que salvó", ARMAS_TXT.momentoSalvo(pila), pid, sim.agents.pos[agente]);
    sim.people?.addThought(pid, "rodela_salvo");
    e.version++;
  }

  // ---------------------------------------------------------------- la pasada

  run(): void {
    this.repartir();
    const sim = this.sim;
    if (sim.tick % TICKS_PER_DAY < 100) this.dia();
    this.objeto();
  }

  /** Una vez por día: lo que se lleva se gasta un poco; con todos armados, la tensión y algún corte. */
  private dia(): void {
    const sim = this.sim;
    const e = this.e;
    const ag = sim.agents;
    for (let k = 0; k < e.n; k++) {
      if (!this.esArma(k)) continue;
      const a = e.holder[k];
      if (a >= 0 && a < ag.count) e.gastar(k, a);
    }
    if (!e.armarTodos) return;
    const dif = exteriorOf(sim)?.dif.id ?? "clasico";
    const freno = ARMAR_FRENOS[dif] ?? ARMAR_FRENOS.clasico;
    const guardia = new Set(this.deLaGuardia());
    const rng = sim.stream(FLUJO_ARMAS);
    const ctx = eventsOf(sim)?.ctx;
    for (let a = 0; a < ag.count; a++) {
      const l = this.llevaDe(a);
      if (!l || guardia.has(a) || this.reclutado(a)) continue;
      const pid = ag.nameId[a];
      if (freno.tension) sim.people?.addThought(pid, "todos_armados");
      if (l.arma >= 0 && rng.int(1000) < freno.accidentePm) {
        const arma = `${FORMAS[e.forma[l.arma]].art} ${FORMAS[e.forma[l.arma]].nombre}`;
        if (ctx) injure(ctx, pid, false, ARMAS_TXT.accidenteOrigen(arma), "corte");
        sim.people?.addThought(pid, "corte_arma");
        sim.say(ARMAS_TXT.accidente((sim.names[pid] ?? "Alguien").split(" ")[0], arma));
      }
    }
  }

  /**
   * El estante de armas en el mapa (OBJ_ARMERO), junto a la repisa, cuando hay alguna. Su número dice lo que cuelga:
   * lanzas (bits 0–1), mazas (2–3), rodelas (4–5), cascos (6–7), honda (8), y el material de la mejor rodela (9–10) y
   * del mejor casco (11–12), para el 3D.
   */
  private objeto(): void {
    const vi = vistaOf(this.sim);
    if (!vi) return;
    const e = this.e;
    let hay = false;
    for (let k = 0; k < e.n && !hay; k++) if (this.esArma(k)) hay = true;
    let o = vi.objeto(OBJ_ARMERO);
    if (!o && !hay) return;
    if (!o) {
      const rep = vi.objeto(OBJ_REPISA);
      const spot = rep ? rep.pos : (stoneAgeSystemOf(this.sim)?.carveSpot?.() ?? -1);
      o = vi.ponerCerca(OBJ_ARMERO, 1, 3, true, spot >= 0 ? spot : undefined) ?? undefined;
      if (!o) return;
    }
    const c = this.cuenta(this.cTmp, true);
    const m3 = (x: number) => Math.min(3, x);
    let esc = 0, cas = 0, escV = -1, casV = -1, pla = 0;
    for (let k = 0; k < e.n; k++) {
      if (!this.esArma(k) || e.holder[k] !== ARMERO) continue;
      const v = this.puntos(k);
      if (e.forma[k] === Arma.Escudo && v > escV) (escV = v), (esc = escudoVista(e.mat[k])), (pla = placaVista(e.mat[k]));
      if (e.forma[k] === Arma.Casco && v > casV) (casV = v), (cas = cascoVista(e.mat[k]));
    }
    const n =
      m3(c[Arma.LanzaGuerra - ARMAS_DESDE]) | (m3(c[Arma.Maza - ARMAS_DESDE]) << 2) | (m3(c[Arma.Escudo - ARMAS_DESDE]) << 4) |
      (m3(c[Arma.Casco - ARMAS_DESDE]) << 6) | ((c[Arma.Honda - ARMAS_DESDE] > 0 ? 1 : 0) << 8) | (esc << 9) | (cas << 11) |
      (pla << 13); // C5c: la placa de la mejor rodela (1 quitina, 2 escama; 0 sin placa: el número de siempre)
    vi.ponerN(o, n);
  }

  // ---------------------------------------------------------------- lo que se ve

  /** La mano del 3D cuando se arma (A_GEAR con MANO_ARMA, escudo y casco); 0 si no lleva nada. */
  gear(a: number): number {
    const l = this.llevaDe(a);
    if (!l) return 0;
    const e = this.e;
    const k = l.arma;
    const mano = k >= 0 ? (armaDe(e.forma[k])?.mano ?? MANO_ARMA.soloArmadura) : MANO_ARMA.soloArmadura;
    const tinte = k >= 0 ? (e.flags[k] & FL_PULIDA ? Tinte.Pulida : (MATERIALES[e.mat[k]]?.tinte ?? 0)) : 0;
    const esc = l.escudo >= 0 ? escudoVista(e.mat[l.escudo]) : 0;
    const cas = l.casco >= 0 ? cascoVista(e.mat[l.casco]) : 0;
    return gearArma(mano, tinte, esc, cas, k >= 0 && e.tramo(k) >= 2);
  }

  /** La línea de la ficha: "⚔ Lleva: lanza de guerra de basalto, buena (usada); rodela de mimbre, común (nueva)." */
  ficha(a: number): string {
    const l = this.llevaDe(a);
    if (!l) return "";
    const e = this.e;
    const partes: string[] = [];
    for (const k of [l.arma, l.escudo, l.casco])
      if (k >= 0) partes.push(ARMAS_TXT.parte(this.nombre(k), gradoDe(e.forma[k], e.grado[k]), tramoDe(e.forma[k], e.tramo(k))));
    return ARMAS_TXT.ficha(partes);
  }

  /** La tarjeta del estante de armas, con el ajuste de tres niveles y "Armar a todos". */
  tarjeta(): ElabTarjeta {
    const e = this.e;
    const p = this.pide(new Int32Array(NA));
    const c = this.cuenta(new Int32Array(NA));
    const enEst = this.cuenta(new Int32Array(NA), true);
    let pide = 0, hay = 0;
    const partes: string[] = [];
    for (const f of HOY) {
      const i = f - ARMAS_DESDE;
      pide += p[i];
      hay += c[i];
      if (c[i] || p[i]) partes.push(`${FORMAS[f].plural[0].toUpperCase()}${FORMAS[f].plural.slice(1)} ${c[i]}${p[i] ? ` de ${p[i]}` : ""}${enEst[i] !== c[i] ? ` (${enEst[i]} aquí)` : ""}`);
    }
    const lineas = [ARMAS_TXT.cuenta(hay, pide)];
    if (partes.length) lineas.push(partes.slice(0, 5).join(" · "));
    const port = this.portadores().length;
    lineas.push(port ? ARMAS_TXT.llevan(port) : ARMAS_TXT.nadie);
    let falta = 0;
    for (const f of HOY) falta += Math.max(0, p[f - ARMAS_DESDE] - c[f - ARMAS_DESDE]);
    lineas.push(pide === 0 ? ARMAS_TXT.sinPedido : falta > 0 ? ARMAS_TXT.faltan(falta) : ARMAS_TXT.sobran);
    if (e.armarTodos) lineas.push(ARMAS_TXT.armarOn);
    let best = -1;
    for (let k = 0; k < e.n; k++) if (this.esArma(k) && (best < 0 || e.grado[k] > e.grado[best] || (e.grado[k] === e.grado[best] && this.puntos(k) > this.puntos(best)))) best = k;
    const pv = best >= 0 ? e.piezaVista(best) : null;
    return {
      titulo: ARMAS_TXT.armero,
      lineas,
      aviso: "",
      mejor: pv ? `${pv.l1}. ${pv.porque}` : undefined,
      reserva: { fam: FAM_ARMAS, nivel: e.nivelArmas, porque: ARMAS_TXT.reservaPorque[e.nivelArmas] },
      armar: { on: e.armarTodos, porque: ARMAS_TXT.armarPorque },
    };
  }

  // ---------------------------------------------------------------- órdenes

  nivel(n: number): void {
    if (!Number.isInteger(n) || n < 0 || n > 2 || this.e.nivelArmas === n) return;
    this.e.nivelArmas = n;
    this.e.version++;
  }

  armar(on: boolean): void {
    if (this.e.armarTodos === on) return;
    this.e.armarTodos = on;
    this.e.version++;
    this.sim.say(ARMAS_TXT.armarDicho(on));
    this.repartir();
  }
}

/** Instala las armas sobre la elaboración y registra `ArmasHook` en `ganchosDe(sim)`. */
export function instalarArmas(sim: Sim, e: Elaboracion, st: SystemsState): Armas {
  const a = new Armas(sim, e, st);
  modules.set(sim, a);
  e.armas = a;
  ganchosDe(sim).armas = a;
  sim.onCommand("armar", (_s, c) => {
    if (c.type === "armar") a.armar(!!c.on);
  });
  return a;
}
