/**
 * Fase 10, tramo 10d: fuerza y agua (docs/diseno.md, "Fase 10: tramos paralelos y sus contratos", fila 10d, y "Ficha 10d
 * · Fuerza y agua"; reglas 10 y 12 de "Agua, viento y energía"; decisión "Fase 10, tramo 10d: fuerza y agua").
 *
 *  - OBRAS (las pone el jugador: cimiento 13, lo trascendental): cigoñal, noria de tiro, rueda del agua, muela del río,
 *    martillo del río, tornillo de agua, compuerta, brazos del aire, fuelle de rueda y bomba de émbolo; y TRAZOS en L
 *    con el dedo: línea de ejes, acueducto y presa (marcas 25 a 27 mientras se hacen). Cuestan piedra y un trabajo de
 *    construcción (`JOB_FUERZA`); la prueba antes de Poner dice por qué no o qué conviene saber (dos ruedas en el mismo
 *    tramo, el molino tapado, las camas cerca del martillo).
 *  - REDES (redes.ts): una fuente mueve las máquinas de su taller o unidas por ejes; una vez por hora suman lo que dan y
 *    lo que piden y, si falta, todo va más lento en proporción, con una sola barra y su causa. La rueda depende del nivel
 *    de su río (la sequía la frena, la helada la para) y solo cuenta agua de un río: lo que suben el tornillo, la noria
 *    y el cigoñal moja huertos y lo que saca la bomba se va, así que no hay movimiento perpetuo. El molino de aspas, del
 *    viento del día (aire.ts); la noria, de los animales de carga o de arado de la crianza.
 *  - AGUA: lo que sube agua moja bancales a MOJA_R (se suma a `AguaObras.farmSource` envolviendo la instancia); el
 *    acueducto lleva ese agua o la de una cuenca sin cavar; la presa guarda en la cuenca llena y suelta en la sequía
 *    (`Agua.cuencaHook`); la compuerta corta la acequia (`AguaObras.compuertaHook`); la bomba saca el agua de una
 *    filtración (`AguaObras.bombear`) y si no da abasto la mina se anega de a poco, con aviso.
 *  - NADA AL AZAR: la crecida se avisa días antes y se lleva la rueda que nadie sacó; la tormenta se avisa el día antes y
 *    rompe el aspa del molino con las velas puestas; la crecida moja el martillo que quedó en la vega. Todo se publica
 *    para los sucesos raros (`publicarEdad`: rueda:crecida, molino:tormenta, martinete:crecida, mina:acuifero).
 *
 * Se abre con lo que la colonia sabe: un saber de este tramo en el saber de la partida o dado por una partida armada
 * (`dar`, testkit.ts) mientras sus eras no estén en ERAS. Sin eso no corre: ni bloque, ni flujo, ni ganchos, y la huella
 * de una partida es la de siempre. Bloque "fuerza" (JSON, FORMAT 1) desde la primera vez que se abre. El flujo "fuerza"
 * no se usa: todo se ordena por casilla y nada se sortea.
 */
import type { Sim, Command } from "../sim";
import type { SystemsState } from "../systems/state";
import { Mark, Tile } from "../map";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { cancelJob } from "../systems/jobs";
import { JOB_FUERZA, JOB_CIGONAL } from "../systems/worktypes";
import { aguaOf } from "../systems/agua";
import { aireOf } from "../systems/aire";
import { obrasOf } from "../systems/obras";
import { vistaOf } from "../systems/vista";
import { climateOf } from "../systems/clima";
import { saberOf } from "../saber";
import { crianzaOf } from "../criaturas/crianza";
import { windLevel } from "../world/site";
import { Autonomia } from "../../content/obras";
import { edadesDe, type EdadesDificultad } from "../../content/edades";
import {
  FUERZA_BLOB, EDADES_FORMAT, FUERZA_DA, FUERZA_PIDE, OBJ_EDADES, fuerzaRueda, fuerzaMolino, ganchosEdades, publicarEdad,
  type EdadesFoto, type HechoEdad, type RedFuerza,
} from "../edades/api";
import { OBRAS_FUERZA, OBRA_FUERZA, TRAZOS_FUERZA, TRAZO_FUERZA, SABERES_FUERZA, FUERZA_TXT as T, PENSAMIENTO_MARTILLO, type ObraFuerzaK, type TrazoFuerzaK } from "../../content/fuerza";
import { armarRedes, balanceConCausa, type Aporte, type Nodo } from "./redes";
import {
  MOJA_R, MARTILLO_RUIDO, TRAMO_DIST, BOMBA_R, TRAZO_MAX, aguaParaSubir, aguaViva, alrededor, camasCerca, chebDe, cuencaDeRio,
  enVega, hornoCerca, rindeAspas, trazoL, vecinas4,
} from "./obras";

export { FUERZA_BLOB };
export const HORA_TICKS = TICKS_PER_DAY / 24;
/** Tope de obras de fuerza por ciudad y de casillas de trazos (costo). */
export const OBRAS_TOPE = 48;
export const TRAZOS_TOPE = 400;
/** La muela: horas por tanda a pleno, lo que toma del almacén y lo que devuelve; el dueño se queda un saco por tanda. */
export const MUELA_HORAS = 6;
export const MUELA_TOMA = 10;
export const MUELA_DA = 12;
/** La bomba saca esto por hora a pleno (casillas de agua). */
export const BOMBA_POR_HORA = 2;
/** La presa: cada casilla guarda este % de la capacidad de su cuenca; se llena a este % por día; suelta hasta este %. */
export const PRESA_PCT_CASILLA = 10;
export const PRESA_LLENA_PCT = 10;
export const PRESA_SUELTA_HASTA = 60;
/** La noria: con un animal, tira de esta hora a esta (con dos o más, todo el día). */
export const NORIA_DESDE = 6;
export const NORIA_HASTA = 18;
/** Tormenta: en otoño e invierno, un día de cada TORMENTA_CADA (por una huella de la semilla y el día), donde sopla algo. */
export const TORMENTA_CADA = 12;
/** Hora de la mañana en la que se pide tirar del cigoñal. */
export const CIGONAL_HORA = 6;
export const TIRAR_TICKS = 120;
export const SACAR_TICKS = 200;
export const ARREGLAR_TICKS = 300;

export const enum Est {
  EnObra = 0,
  Hecha = 1,
  Sacando = 2,
  Sacada = 3,
  Reponiendo = 4,
  Rota = 5,
}

export type OrdenFuerza =
  | { type: "fuerza"; act: "poner"; k: ObraFuerzaK; pos: number }
  | { type: "fuerza"; act: "trazar"; k: TrazoFuerzaK; x0: number; y0: number; x1: number; y1: number; z: number }
  | { type: "fuerza"; act: "quitar" | "sacar" | "reponer" | "compuerta"; pos: number }
  | { type: "fuerza"; act: "velas"; pos: number; on: boolean };

export interface ObraF {
  k: number;
  pos: number;
  est: Est;
  /** Persona que la levantó (−1 = de todos). */
  dueno: number;
  dia: number;
  /** % al que trabajó en la última hora (fuentes: lo que dio sobre su pleno; máquinas: el de su red). */
  pct: number;
  /** Lo que lleva hecho (centésimas): la tanda de la muela, el agua de la bomba. Nunca se pierde. */
  acc: number;
  tandas: number;
  maquila: number;
  /** Aspas: velas recogidas, recogidas por la tormenta, y lo que rinde aquí (40, 70, 100). */
  velas: number;
  porTormenta: number;
  rinde: number;
  /** Cigoñal: último día en que alguien tiró de él (−1 nunca). */
  tiro: number;
  /** Compuerta cerrada. */
  cerrada: number;
  /** Rueda: se eligió dejarla puesta en la crecida. Bomba: ya avisó que no da abasto. */
  marca: number;
}

export interface TrazoF {
  k: number;
  tiles: number[];
  built: number[];
  /** Presa: la casilla de agua junto a su primera casilla (su cuenca) y lo que guarda (unidades de nivel). */
  ancla: number;
  guarda: number;
}

interface Centro {
  pos: number;
  r: number;
  b: number;
}

interface Bloque {
  v: number;
  dados: string[];
  obras: number[][];
  trazos: [number, number[], number[], number, number][];
  centros: number[][];
  firsts: number;
  crecidaCard: number;
  crecidaAviso: number;
  crecidaLleva: number;
  tormentaCard: number;
  tormentaAviso: number;
}

const modules = new WeakMap<Sim, Fuerza>();

/** La fuerza de una partida (undefined sin registerSystems). */
export function fuerzaOf(sim: Sim): Fuerza | undefined {
  return modules.get(sim);
}

const KI = new Map<string, number>(OBRAS_FUERZA.map((k, i) => [k, i]));
const TI = new Map<string, number>(TRAZOS_FUERZA.map((k, i) => [k, i]));
const defDe = (o: { k: number }) => OBRA_FUERZA[OBRAS_FUERZA[o.k]];
/** Bit de "primera vez" de un trazo (después de las obras). */
const BIT_TRAZO = (k: number) => 1 << (OBRAS_FUERZA.length + k);
const SABE_FUERZA = ["noria_tiro", "rueda_agua", "molino_aspas"];

export class Fuerza {
  activo = false;
  dados = new Set<string>();
  obras: ObraF[] = [];
  trazos: TrazoF[] = [];
  centros: Centro[] = [];
  firsts = 0;
  crecidaCard = -1;
  /** Años (de la crecida) ya avisados y en los que el río ya se llevó lo que había. */
  crecidaAviso = -1;
  crecidaLleva = -1;
  tormentaCard = -1;
  tormentaAviso = -1;
  /** Derivado: las redes armadas (se rehacen al cambiar algo) y el balance de la última hora. */
  private sucio = true;
  private grupos: number[][] = [];
  private balance: RedFuerza[] = [];
  /** Para las pruebas: cuántos animales tiran (sin esto, los de la crianza). */
  tiroHook: (() => number) | null = null;
  /** Sube cuando cambia algo que ve la pantalla. */
  version = 0;
  readonly dif: EdadesDificultad;

  constructor(private readonly sim: Sim, private readonly st: SystemsState, dificultad?: string) {
    this.dif = edadesDe(dificultad);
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

  /** ¿La colonia sabe `id`? Del saber de la partida o dado por una partida armada (mientras su era no exista). */
  sabe(id: string): boolean {
    return this.dados.has(id) || !!saberOf(this.sim)?.has(id);
  }

  /** Partida armada (testkit.ts): la colonia sabe estos saberes del tramo. Abre el módulo. */
  dar(ids: readonly string[]): void {
    for (const id of ids) if ((SABERES_FUERZA as readonly string[]).includes(id)) this.dados.add(id);
    this.activar();
  }

  /** Abre el módulo: su bloque, sus ganchos en el agua y en el registro de la fase 10. Una sola vez. */
  activar(): void {
    if (this.activo) return;
    this.activo = true;
    const sim = this.sim;
    sim.saveHooks.set(FUERZA_BLOB, () => this.serialize());
    const g = ganchosEdades(sim);
    g.fuerza = { porEnano: () => this.porEnano(), redes: () => this.redes() };
    g.saber.push({ sirve: (id) => this.sirve(id), dormido: () => false });
    const aq = aguaOf(sim);
    if (aq) {
      const ob = aq.obras;
      aq.cuencaHook = (b, level, cap, kind) => this.presaDia(b, level, cap, kind);
      ob.compuertaHook = (t) => this.obras.some((o) => o.pos === t && o.k === KI.get("compuerta") && o.est === Est.Hecha && o.cerrada === 1);
      const fs = ob.farmSource.bind(ob);
      ob.farmSource = (i: number) => fs(i) ?? this.mojaA(i);
      const mk = ob.markFarmSources.bind(ob);
      ob.markFarmSources = (z: number, out: Uint8Array) => {
        mk(z, out);
        for (const c of this.centros) {
          if (this.m.zOf(c.pos) !== z || aq.dry[c.b]) continue;
          for (const j of alrededor(this.m, c.pos, c.r)) out[j % (this.m.w * this.m.h)] = 1;
        }
      };
    }
  }

  /** Lo que el saber pregunta: ¿sirve lo que se sabe? (la causa, o null). */
  sirve(id: string): string | null {
    const sim = this.sim;
    if (id === "rueda_agua") return aguaOf(sim) && [...Array(aguaOf(sim)!.n).keys()].some((b) => aguaOf(sim)!.kind[b] === 1) ? null : "No hay río que mueva la rueda.";
    if (id === "molino_aspas") return windLevel(sim.site) >= 1 ? null : "En este lugar casi no sopla el viento.";
    if (id === "noria_tiro") return this.animales() > 0 ? null : "No hay animal de carga o de arado que tire.";
    if (id === "martinete") return T.tarjeta.sinHerreria;
    return null;
  }

  animales(): number {
    if (this.tiroHook) return this.tiroHook();
    const cr = crianzaOf(this.sim);
    if (!cr) return 0;
    return cr.criados.filter((c) => (c.uso === "carga" || c.uso === "arado") && !c.arisco).length;
  }

  // ---------------------------------------------------------------- consultas

  obraEn(pos: number): ObraF | undefined {
    return this.obras.find((o) => o.pos === pos);
  }
  trazoEn(pos: number): TrazoF | undefined {
    return this.trazos.find((t) => t.tiles.includes(pos));
  }

  /** Las redes con su balance de la última hora (lo lee el medidor de energía y la pantalla). */
  redes(): RedFuerza[] {
    return this.balance.map((r) => ({ ...r, fuentes: r.fuentes.slice(), maquinas: r.maquinas.slice() }));
  }

  /** Fuerza por enano: lo que las redes entregan (lo que dan, hasta lo que piden) por cada enano de la ciudad. */
  porEnano(): { n: number; causa: string } {
    if (!this.balance.length) return { n: 0, causa: "" };
    const total = this.balance.reduce((s, r) => s + Math.min(r.da, r.pide), 0);
    const mayor = [...this.balance].sort((a, b) => b.pide - a.pide || a.id - b.id)[0];
    return { n: Math.floor(total / Math.max(1, this.sim.agents.alive)), causa: mayor.causa };
  }

  /** La barra de la red de una obra (o null si no es de ninguna). */
  barraDe(pos: number): string | null {
    const r = this.balance.find((x) => x.fuentes.includes(pos) || x.maquinas.includes(pos));
    return r ? T.barra(r.da, r.pide, r.causa) : null;
  }

  /** ¿Moja agua de una obra de este tramo la casilla i? [cuenca, 1] como una acequia, o null. */
  mojaA(i: number): [number, number] | null {
    if (!this.centros.length) return null;
    const m = this.m;
    const aq = aguaOf(this.sim);
    for (const c of this.centros) if (chebDe(m, c.pos, i) <= c.r && aq && !aq.dry[c.b]) return [c.b, 1];
    return null;
  }

  // ---------------------------------------------------------------- la prueba antes de poner

  /** ¿Se puede poner `k` en `pos`? `no` = por qué no; `avisos` = lo que conviene saber antes. */
  probar(k: ObraFuerzaK, pos: number): { no: string | null; avisos: string[] } {
    const sim = this.sim;
    const m = this.m;
    const def = OBRA_FUERZA[k];
    const avisos: string[] = [];
    const no = (s: string) => ({ no: s, avisos });
    if (!def) return no(T.no.fuera);
    if (!this.sabe(def.saber)) return no(T.no.noSabe(def.nombre));
    if (!Number.isInteger(pos) || pos < 0 || pos >= m.size) return no(T.no.fuera);
    if (this.obraEn(pos) || this.trazoEn(pos)) return no(T.no.ocupada);
    if (this.st.jobs.jobAt[pos] >= 0 || m.marks[pos] !== Mark.None) return no(T.no.trabajo);
    if (this.obras.length >= OBRAS_TOPE) return no(T.no.tope(OBRAS_TOPE));
    if (sim.stock.stone < def.piedra) return no(T.no.piedra(def.piedra));
    const t = m.tiles[pos];
    if (k === "rueda") {
      if (t !== Tile.Water) return no(T.no.rio);
      if (!vecinas4(m, pos).some((j) => m.walkable(j))) return no(T.no.orilla);
      const b = cuencaDeRio(sim, pos);
      if (b < 0) avisos.push(T.aviso.quieta);
      else if (this.obras.some((o) => o.k === KI.get("rueda") && cuencaDeRio(sim, o.pos) === b && chebDe(m, o.pos, pos) <= TRAMO_DIST)) avisos.push(T.aviso.tramo);
    } else if (k === "compuerta") {
      const ob = aguaOf(sim)?.obras;
      if (!ob || !ob.acequias.some((c) => c.tiles.some((x, n) => x === pos && c.built[n]))) return no(T.no.acequia);
    } else {
      if (t !== Tile.Open) return no(T.no.suelo);
      if (k === "aspas") {
        if (m.zOf(pos) !== 0) return no(T.no.superficie);
        const r = rindeAspas(m, pos);
        if (r.palabra > 0) avisos.push(T.aviso.rinde(T.rinde[r.palabra]));
      }
      if (def.sube && aguaParaSubir(sim, pos) < 0) return no(T.no.sinAgua);
      if (k === "noria" && this.animales() === 0) avisos.push(T.aviso.sinAnimal);
      if (k === "fuelle" && !hornoCerca(sim, pos)) return no(T.no.horno);
      if (k === "martinete") {
        const c = camasCerca(sim, pos);
        if (c > 0) avisos.push(T.aviso.camas(c));
        avisos.push(T.aviso.sinHerreria);
      }
      if (k === "bomba" && !(aguaOf(sim)?.obras.anegadasCerca(pos, BOMBA_R).length)) avisos.push(T.no.anegada);
      if (def.maquina && !this.obras.some((o) => defDe(o).fuente && chebDe(m, o.pos, pos) <= 2)) avisos.push(T.aviso.lejos);
      if (enVega(sim, pos)) avisos.push(T.aviso.crecida);
    }
    return { no: null, avisos };
  }

  // ---------------------------------------------------------------- órdenes

  orden(c: OrdenFuerza): void {
    if (!this.activo && !SABERES_FUERZA.some((id) => this.sabe(id))) return;
    this.activar();
    const sim = this.sim;
    if (c.act === "poner") {
      const p = this.probar(c.k, c.pos);
      if (p.no) return sim.say(p.no);
      const def = OBRA_FUERZA[c.k];
      sim.stock.stone -= def.piedra;
      const r = c.k === "aspas" ? rindeAspas(this.m, c.pos).pct : 100;
      this.obras.push({ k: KI.get(c.k)!, pos: c.pos, est: Est.EnObra, dueno: -1, dia: -1, pct: 0, acc: 0, tandas: 0, maquila: 0, velas: 0, porTormenta: 0, rinde: r, tiro: -1, cerrada: 0, marca: 0 });
      this.obras.sort((a, b) => a.pos - b.pos);
      this.trabajo(c.pos, JOB_FUERZA);
      sim.say(T.dicho.puesta(def.nombre) + (p.avisos.length ? ` ${p.avisos.join(" ")}` : ""));
    } else if (c.act === "trazar") this.trazar(c.k, c.x0, c.y0, c.x1, c.y1, c.z);
    else if (c.act === "quitar") this.quitar(c.pos);
    else if (c.act === "sacar") {
      const o = this.obraEn(c.pos);
      if (o && o.k === KI.get("rueda") && o.est === Est.Hecha) this.sacar(o);
    } else if (c.act === "reponer") {
      const o = this.obraEn(c.pos);
      if (o && o.k === KI.get("rueda") && o.est === Est.Sacada) this.cambiar(o, Est.Reponiendo);
    } else if (c.act === "velas") {
      const o = this.obraEn(c.pos);
      if (!o || o.k !== KI.get("aspas")) return;
      o.velas = c.on ? 1 : 0;
      o.porTormenta = 0;
      sim.say(c.on ? T.dicho.velas : T.dicho.velasSueltas);
      this.version++;
    } else if (c.act === "compuerta") {
      const o = this.obraEn(c.pos);
      if (!o || o.k !== KI.get("compuerta") || o.est !== Est.Hecha) return;
      o.cerrada ^= 1;
      sim.say(o.cerrada ? T.dicho.compuertaCierra : T.dicho.compuertaAbre);
      const ob = aguaOf(sim)?.obras;
      if (ob) ob.version++;
      this.primera(o, -1);
      this.version++;
    }
  }

  private trazar(kk: TrazoFuerzaK, x0: number, y0: number, x1: number, y1: number, z: number): void {
    const sim = this.sim;
    const m = this.m;
    const k = TI.get(kk);
    if (k === undefined || ![x0, y0, x1, y1, z].every(Number.isInteger) || !m.inBounds(x0, y0, z) || !m.inBounds(x1, y1, z)) return;
    const def = TRAZO_FUERZA[kk];
    if (kk === "ejes" ? !SABE_FUERZA.some((s) => this.sabe(s)) : !this.sabe(def.saber)) return sim.say(T.no.noSabe(def.nombre));
    const tiles = trazoL(m, x0, y0, x1, y1, z);
    if (tiles.length > TRAZO_MAX) return sim.say(T.no.largo(TRAZO_MAX));
    if (this.trazos.reduce((s, t) => s + t.tiles.length, 0) + tiles.length > TRAZOS_TOPE) return sim.say(T.no.tope(TRAZOS_TOPE));
    for (const t of tiles) {
      const pisa = m.tiles[t] === Tile.Open || (kk === "ejes" && m.tiles[t] === Tile.Stair);
      if (!pisa || m.marks[t] !== Mark.None || this.st.jobs.jobAt[t] >= 0 || this.obraEn(t) || this.trazoEn(t)) return sim.say(T.no.trazo);
    }
    let ancla = -1;
    if (kk === "presa") {
      ancla = vecinas4(m, tiles[0]).find((j) => m.tiles[j] === Tile.Water && aguaOf(sim)?.basinAt(j) !== undefined && aguaOf(sim)!.basinAt(j) >= 0) ?? -1;
      if (ancla < 0) return sim.say(T.no.presaAgua);
    }
    const piedra = def.piedra * tiles.length;
    if (sim.stock.stone < piedra) return sim.say(T.no.piedra(piedra));
    sim.stock.stone -= piedra;
    this.trazos.push({ k, tiles, built: tiles.map(() => 0), ancla, guarda: 0 });
    const mk = kk === "ejes" ? Mark.Ejes : kk === "acueducto" ? Mark.Acueducto : Mark.Presa;
    for (const t of tiles) {
      m.setMark(t, mk);
      this.trabajo(t, JOB_FUERZA);
    }
    sim.say(T.dicho.trazo(def.nombre, tiles.length));
    this.version++;
  }

  private quitar(pos: number): void {
    const sim = this.sim;
    const o = this.obraEn(pos);
    if (o) {
      this.cancelar(pos);
      this.obras = this.obras.filter((x) => x !== o);
      sim.stock.stone += Math.floor(defDe(o).piedra / 2);
      sim.say(T.dicho.quitada(defDe(o).nombre));
      const ob = aguaOf(sim)?.obras;
      if (ob && o.k === KI.get("compuerta")) ob.version++;
    } else {
      const tr = this.trazoEn(pos);
      if (!tr) return sim.say(T.no.nadaQueQuitar);
      for (const t of tr.tiles) {
        this.cancelar(t);
        if (this.m.marks[t] >= Mark.Ejes && this.m.marks[t] <= Mark.Presa) this.m.clearMark(t);
      }
      this.trazos = this.trazos.filter((x) => x !== tr);
      const def = TRAZO_FUERZA[TRAZOS_FUERZA[tr.k]];
      sim.stock.stone += Math.floor((def.piedra * tr.built.filter(Boolean).length) / 2);
      sim.say(T.dicho.quitada(def.nombre));
    }
    this.sucio = true;
    this.version++;
  }

  private sacar(o: ObraF): void {
    this.cambiar(o, Est.Sacando);
    this.sim.say(T.dicho.sacar);
  }

  private cambiar(o: ObraF, e: Est): void {
    o.est = e;
    if (e === Est.Sacando || e === Est.Reponiendo || e === Est.Rota || e === Est.EnObra) this.trabajo(o.pos, JOB_FUERZA);
    this.sucio = true;
    this.version++;
  }

  private trabajo(pos: number, kind: number): void {
    const jobs = this.st.jobs;
    if (jobs.jobAt[pos] < 0) jobs.create(pos, kind);
  }

  private cancelar(pos: number): void {
    const jobs = this.st.jobs;
    const id = jobs.jobAt[pos];
    if (id >= 0 && (jobs.kind[id] === JOB_FUERZA || jobs.kind[id] === JOB_CIGONAL)) cancelJob(this.sim, this.st, id);
  }

  // ---------------------------------------------------------------- trabajos

  /** Terminó un trabajo de fuerza en la casilla t (levantar, sacar, volver a poner, arreglar, o una casilla de trazo). */
  completar(t: number, a: number): void {
    const sim = this.sim;
    const quien = sim.names[sim.agents.nameId[a]] ?? "Alguien";
    const o = this.obraEn(t);
    if (o) {
      const def = defDe(o);
      if (o.est === Est.EnObra) {
        o.est = Est.Hecha;
        o.dueno = sim.agents.nameId[a];
        o.dia = this.hoy();
        sim.say(T.dicho.hecha(quien.split(" ")[0], def.nombre));
      } else if (o.est === Est.Sacando) {
        o.est = Est.Sacada;
        sim.say(T.dicho.sacada(quien.split(" ")[0]));
      } else if (o.est === Est.Reponiendo) {
        o.est = Est.Hecha;
        o.marca = 0;
        sim.say(T.dicho.puestaDeVuelta(quien.split(" ")[0]));
      } else if (o.est === Est.Rota) {
        o.est = Est.Hecha;
        sim.say(T.dicho.arreglada(quien.split(" ")[0], def.nombre));
      }
      this.sucio = true;
      this.version++;
      return;
    }
    const tr = this.trazoEn(t);
    if (!tr) return;
    const n = tr.tiles.indexOf(t);
    tr.built[n] = 1;
    if (this.m.marks[t] >= Mark.Ejes && this.m.marks[t] <= Mark.Presa) this.m.clearMark(t);
    if (tr.built.every(Boolean)) {
      const def = TRAZO_FUERZA[TRAZOS_FUERZA[tr.k]];
      sim.say(T.dicho.trazoHecho(def.nombre));
      if (tr.k === 0) this.primeraTrazo(tr, sim.agents.nameId[a]);
    }
    this.sucio = true;
    this.version++;
  }

  /** Terminó de tirar del cigoñal por la mañana: moja hoy y mañana temprano. */
  tirar(t: number, a: number): void {
    const o = this.obraEn(t);
    if (!o || o.k !== KI.get("cigonal")) return;
    o.tiro = this.hoy();
    this.primera(o, this.sim.agents.nameId[a]);
    this.version++;
  }

  /** Que cada obra pendiente tenga su trabajo (alguien pudo cancelarlo) y cada trazo, el de sus casillas sin hacer. */
  private asegurarTrabajos(): void {
    for (const o of this.obras) if (o.est === Est.EnObra || o.est === Est.Sacando || o.est === Est.Reponiendo || o.est === Est.Rota) this.trabajo(o.pos, JOB_FUERZA);
    const m = this.m;
    for (const tr of this.trazos)
      tr.tiles.forEach((t, n) => {
        if (tr.built[n]) return;
        if (m.marks[t] === Mark.None && (m.tiles[t] === Tile.Open || m.tiles[t] === Tile.Stair)) m.setMark(t, tr.k === 0 ? Mark.Ejes : tr.k === 1 ? Mark.Acueducto : Mark.Presa);
        this.trabajo(t, JOB_FUERZA);
      });
  }

  // ---------------------------------------------------------------- la hora

  /** Una vez por hora: redes, balance, lo que mueven las máquinas, el agua que suben y los momentos. */
  horaPasa(): void {
    const sim = this.sim;
    if (!this.activo) {
      if (this.hora() === 0 && SABERES_FUERZA.some((id) => saberOf(sim)?.has(id))) this.activar();
      return;
    }
    this.asegurarTrabajos();
    if (this.sucio) this.armar();
    const hoy = this.hoy();
    const hora = this.hora();
    // Tormenta de hoy: las aspas con las velas puestas se rompen (avisado ayer).
    if (hora === 1 && this.tormenta(hoy)) {
      for (const o of this.obras) {
        if (o.k !== KI.get("aspas") || o.est !== Est.Hecha || o.velas) continue;
        this.cambiar(o, Est.Rota);
        sim.addCard({ title: T.cartas.aspa.titulo, text: T.cartas.aspa.texto, options: [], gravity: "amenaza", cause: T.cartas.aspa.causa, source: "edad:fuerza:aspa", lugar: o.pos });
        this.publicar("molino:tormenta", o.pos, -1, T.cartas.aspa.causa);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "edad:fuerza:aspa", x: "La tormenta rompió un aspa del molino, que tenía las velas puestas." });
      }
      if (this.sucio) this.armar();
    }
    // El balance de cada red.
    const nodos = this.nodos();
    const balance: RedFuerza[] = [];
    const enRed = new Set<number>();
    for (let g = 0; g < this.grupos.length; g++) {
      const idx = this.grupos[g];
      const fuentes = idx.map((k) => nodos[k]).filter((o) => defDe(o).fuente);
      const maquinas = idx.map((k) => nodos[k]).filter((o) => defDe(o).maquina);
      const aportes: Aporte[] = fuentes.map((o) => this.aporte(o, hora));
      fuentes.forEach((o, n) => (o.pct = aportes[n].pleno ? Math.floor((aportes[n].da * 100) / aportes[n].pleno) : 0));
      const pide = maquinas.reduce((s, o) => s + (o.est === Est.Hecha ? FUERZA_PIDE[defDe(o).maquina!] : 0), 0);
      const b = balanceConCausa(aportes, pide, T.causa);
      for (const o of maquinas) {
        o.pct = o.est === Est.Hecha ? b.pct : 0;
        enRed.add(o.pos);
      }
      balance.push({ id: g + 1, fuentes: fuentes.map((o) => o.pos), maquinas: maquinas.map((o) => o.pos), da: b.da, pide: b.pide, pct: b.pct, causa: b.causa });
    }
    this.balance = balance;
    for (const o of this.obras) if (defDe(o).maquina && !enRed.has(o.pos)) o.pct = 0;
    // Lo que hace cada máquina con su %.
    for (const o of this.obras) {
      if (o.est !== Est.Hecha) continue;
      const k = OBRAS_FUERZA[o.k];
      if (defDe(o).fuente && o.pct > 0) this.primera(o, -1);
      if (k === "muela") this.moler(o);
      else if (k === "martinete" && o.pct > 0) {
        this.primera(o, -1);
        if (hora >= 22 || hora < 6) this.ruido(o);
      } else if (k === "bomba") this.bombear(o);
      else if (k === "fuelle" && o.pct > 0 && hornoCerca(sim, o.pos)) this.primera(o, -1);
    }
    // El cigoñal pide quien tire por la mañana.
    if (hora === CIGONAL_HORA)
      for (const o of this.obras)
        if (o.k === KI.get("cigonal") && o.est === Est.Hecha && o.tiro < hoy && aguaParaSubir(sim, o.pos) >= 0) this.trabajo(o.pos, JOB_CIGONAL);
    this.mojar();
    this.version++;
  }

  private nodos(): ObraF[] {
    return this.obras.filter((o) => o.est !== Est.EnObra && (defDe(o).fuente || defDe(o).maquina));
  }

  /** Rearma las redes (componentes conexas) cuando cambió algo. */
  private armar(): void {
    const m = this.m;
    const nodos = this.nodos();
    const ejes = new Set<number>();
    for (const tr of this.trazos) if (tr.k === 0) tr.tiles.forEach((t, n) => tr.built[n] && ejes.add(t));
    const n: Nodo[] = nodos.map((o) => ({ pos: o.pos, fuente: !!defDe(o).fuente, maquina: !!defDe(o).maquina }));
    this.grupos = armarRedes({ w: m.w, plane: m.w * m.h, d: m.d }, n, ejes);
    this.sucio = false;
  }

  /** Lo que da una fuente esta hora, sobre lo que daría a pleno, y por qué no da más. */
  aporte(o: ObraF, hora: number): Aporte {
    const sim = this.sim;
    const k = OBRAS_FUERZA[o.k];
    const cold = climateOf(sim).cold[Math.floor(this.hoy() / DAYS_PER_SEASON) % 4];
    if (k === "rueda") {
      const pleno = FUERZA_DA.rueda_agua;
      if (o.est !== Est.Hecha) return { da: 0, pleno, causa: o.est === Est.Rota ? T.causa.rota : T.causa.fuera };
      const b = cuencaDeRio(sim, o.pos);
      if (b < 0) return { da: 0, pleno, causa: T.causa.quieta };
      const aq = aguaOf(sim)!;
      if (cold && aq.zOf[b] === 0) return { da: 0, pleno, causa: T.causa.rioHelado };
      const nivel = Math.floor((aq.level[b] * 100) / Math.max(1, aq.cap[b]));
      let da = fuerzaRueda(nivel, false);
      let causa = nivel < 100 ? T.causa.rioBajo : "";
      const otra = this.obras.some((x) => x !== o && x.k === o.k && x.est === Est.Hecha && chebDe(this.m, x.pos, o.pos) <= TRAMO_DIST && cuencaDeRio(sim, x.pos) === b);
      if (otra) {
        da = Math.floor(da / 2);
        causa = T.causa.tramo;
      }
      return { da, pleno, causa };
    }
    if (k === "aspas") {
      const pleno = Math.floor((FUERZA_DA.molino_aspas * o.rinde) / 100);
      if (o.est === Est.Rota) return { da: 0, pleno, causa: T.causa.aspaRota };
      if (o.est !== Est.Hecha) return { da: 0, pleno, causa: T.causa.enObra };
      if (o.velas) return { da: 0, pleno, causa: T.causa.velas };
      if (cold) return { da: 0, pleno, causa: T.causa.helado };
      const v = aireOf(sim)?.vientoHoy() ?? windLevel(sim.site);
      const da = Math.floor((fuerzaMolino(v, false, false) * o.rinde) / 100);
      return { da, pleno, causa: v <= 0 ? T.causa.sinViento : v < 3 ? T.causa.pocoViento : o.rinde < 100 ? T.causa.tapado : "" };
    }
    // Noria de tiro.
    const pleno = FUERZA_DA.noria_tiro;
    if (o.est !== Est.Hecha) return { da: 0, pleno, causa: T.causa.rota };
    const n = this.animales();
    if (n === 0) return { da: 0, pleno, causa: T.causa.sinAnimal };
    const tira = n >= 2 || (hora >= NORIA_DESDE && hora < NORIA_HASTA);
    return tira ? { da: pleno, pleno, causa: "" } : { da: 0, pleno, causa: T.causa.descansa };
  }

  /** La muela: la tanda avanza a su %; terminada, toma del almacén y devuelve más; el dueño se queda su saco. */
  private moler(o: ObraF): void {
    const sim = this.sim;
    const tope = MUELA_HORAS * 100;
    if (o.pct > 0) o.acc = Math.min(tope, o.acc + o.pct);
    if (o.acc < tope || sim.stock.food < MUELA_TOMA) return;
    o.acc = 0;
    o.tandas++;
    const vivo = o.dueno >= 0 && this.vive(o.dueno);
    if (vivo) o.maquila++;
    sim.stock.food += MUELA_DA - MUELA_TOMA - (vivo ? 1 : 0);
    this.primera(o, o.dueno);
  }

  private vive(persona: number): boolean {
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === persona && ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) return true;
    return false;
  }

  /** El martillo de noche: quien duerme a MARTILLO_RUIDO casillas duerme mal. */
  private ruido(o: ObraF): void {
    const sim = this.sim;
    const ag = sim.agents;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] !== Activity.Sleeping) continue;
      if (chebDe(this.m, ag.pos[a], o.pos) <= MARTILLO_RUIDO) sim.people?.addThought(ag.nameId[a], PENSAMIENTO_MARTILLO);
    }
  }

  /** La bomba: saca a su ritmo; si saca menos de lo que entra, la mina se anega de a poco y lo avisa una vez. */
  private bombear(o: ObraF): void {
    const sim = this.sim;
    const ob = aguaOf(sim)?.obras;
    if (!ob) return;
    const cerca = ob.anegadasCerca(o.pos, BOMBA_R);
    const saca = BOMBA_POR_HORA * o.pct;
    if (o.pct > 0) o.acc += saca;
    let sacadas = 0;
    while (o.acc >= 100 && ob.bombear(o.pos, BOMBA_R)) {
      o.acc -= 100;
      sacadas++;
    }
    if (sacadas) this.primera(o, -1);
    o.acc = Math.min(o.acc, 100);
    const entra = cerca.reduce((s, c) => s + c.entra, 0);
    const agua = cerca.reduce((s, c) => s + c.agua, 0);
    if (entra > 0 && saca < entra && agua > 0) {
      if (!o.marca) {
        o.marca = 1;
        const causa = this.barraDe(o.pos) ?? T.causa.sinFuente;
        sim.addCard({
          title: T.cartas.mina.titulo,
          text: T.cartas.mina.texto(ritmo(saca), ritmo(entra), causa),
          options: [],
          gravity: "amenaza",
          cause: T.cartas.mina.causa,
          source: "edad:fuerza:mina",
          lugar: o.pos,
        });
        this.publicar("mina:acuifero", o.pos, -1, causa);
      }
    } else if (saca >= entra) o.marca = 0;
  }

  /** Lo que moja: el agua que suben el cigoñal, la noria y el tornillo, y la que lleva el acueducto. */
  private mojar(): void {
    const sim = this.sim;
    const m = this.m;
    const hoy = this.hoy();
    const c: Centro[] = [];
    for (const o of this.obras) {
      if (o.est !== Est.Hecha || !defDe(o).sube) continue;
      const k = OBRAS_FUERZA[o.k];
      let r = 0;
      if (k === "cigonal") r = o.tiro >= hoy - 1 && o.tiro >= 0 ? MOJA_R : 0;
      else if (k === "noria") r = this.animales() > 0 ? MOJA_R : 0;
      else if (k === "tornillo") r = o.pct > 0 ? Math.ceil((MOJA_R * o.pct) / 100) : 0;
      if (r <= 0) continue;
      const b = aguaParaSubir(sim, o.pos);
      if (b < 0) continue;
      c.push({ pos: o.pos, r, b });
      if (k !== "cigonal") this.primera(o, -1);
    }
    for (const tr of this.trazos) {
      if (tr.k !== 1 || !tr.built[0]) continue;
      const t0 = tr.tiles[0];
      let b = -1;
      for (const dz of [0, -1]) for (const j of alrededor(m, t0, 1, dz)) if (b < 0) b = aguaViva(sim, j);
      if (b < 0) b = c.find((x) => chebDe(m, x.pos, t0) <= 1)?.b ?? -1;
      if (b < 0) continue;
      for (let n = 0; n < tr.tiles.length && tr.built[n]; n++) c.push({ pos: tr.tiles[n], r: MOJA_R, b });
      this.primeraTrazo(tr, -1);
    }
    const antes = JSON.stringify(this.centros);
    this.centros = c;
    if (JSON.stringify(c) !== antes) {
      const ob = aguaOf(sim)?.obras;
      if (ob) ob.version++;
    }
  }

  // ---------------------------------------------------------------- el día

  /** Una vez por día (de noche): la crecida que viene, la tormenta de mañana, las velas que vuelven. */
  diaPasa(): void {
    if (!this.activo) return;
    const sim = this.sim;
    const hoy = this.hoy();
    const cr = aguaOf(sim)?.obras.crecida;
    const rueda = KI.get("rueda");
    const ruedas = () => this.obras.filter((o) => o.k === rueda && cuencaDeRio(sim, o.pos) >= 0);
    if (cr && cr.day >= 0) {
      // Aviso: días antes (por dificultad), una vez por año, si hay ruedas en el río.
      const aviso = this.dif.ruedaCrecidaAvisoDias;
      if (cr.state < 2 && hoy >= cr.day - aviso && hoy < cr.day && this.crecidaAviso !== cr.year) {
        const n = ruedas().filter((o) => o.est === Est.Hecha).length;
        if (n > 0) {
          this.crecidaAviso = cr.year;
          this.crecidaCard = sim.addCard({
            title: T.cartas.crecida.titulo,
            text: T.cartas.crecida.texto(n, cr.day - hoy),
            options: T.cartas.crecida.opciones.slice(),
            auto: 0,
            gravity: "amenaza",
            cause: T.cartas.crecida.causa,
            source: "edad:fuerza:crecida",
            lugar: ruedas()[0].pos,
          });
        }
      }
      // La crecida cubrió la vega: se lleva la rueda que quedó en el agua y moja el martillo de la vega.
      if (cr.state === 2 && this.crecidaLleva !== cr.year) {
        this.crecidaLleva = cr.year;
        for (const o of ruedas()) {
          if (o.est !== Est.Hecha && o.est !== Est.Sacando) continue;
          const porque = o.marca ? T.cartas.llevada.porque.dejar : T.cartas.llevada.porque.nadie;
          this.cancelar(o.pos);
          this.obras = this.obras.filter((x) => x !== o);
          this.sucio = true;
          sim.addCard({ title: T.cartas.llevada.titulo, text: T.cartas.llevada.texto(porque), options: [], gravity: "amenaza", cause: T.cartas.llevada.causa, source: "edad:fuerza:llevada", lugar: o.pos });
          this.publicar("rueda:crecida", o.pos, o.dueno, porque);
          sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, ...(o.dueno >= 0 ? { a: o.dueno } : {}), s: "edad:fuerza:llevada", x: `El río crecido se llevó la rueda. ${porque}` });
        }
        for (const o of this.obras) {
          if (o.k !== KI.get("martinete") || o.est !== Est.Hecha || !cr.tiles.includes(o.pos)) continue;
          this.cambiar(o, Est.Rota);
          sim.addCard({ title: T.cartas.mojado.titulo, text: T.cartas.mojado.texto, options: [], gravity: "amenaza", cause: T.cartas.mojado.causa, source: "edad:fuerza:mojado", lugar: o.pos });
          this.publicar("martinete:crecida", o.pos, o.dueno, T.cartas.mojado.causa);
        }
      }
    }
    // Bajó el agua: las ruedas sacadas vuelven solas a su sitio.
    if (!cr || cr.state === 0) for (const o of this.obras) if (o.k === rueda && o.est === Est.Sacada) this.cambiar(o, Est.Reponiendo);
    // La tormenta de mañana (se avisa hoy) y las velas que la tormenta de ayer dejó recogidas.
    const aspas = this.obras.filter((o) => o.k === KI.get("aspas") && o.est === Est.Hecha);
    if (!this.tormenta(hoy + 1)) for (const o of aspas) if (o.porTormenta) (o.velas = 0), (o.porTormenta = 0);
    if (this.tormenta(hoy + 1) && this.tormentaAviso !== hoy + 1) {
      const sueltas = aspas.filter((o) => !o.velas);
      if (sueltas.length) {
        this.tormentaAviso = hoy + 1;
        if (this.dif.velasSolas || (obrasOf(sim)?.autonomia ?? 0) >= Autonomia.Mucho) {
          for (const o of sueltas) (o.velas = 1), (o.porTormenta = 1);
          sim.say(T.dicho.velasSolas);
        } else
          this.tormentaCard = sim.addCard({
            title: T.cartas.tormenta.titulo, text: T.cartas.tormenta.texto, options: T.cartas.tormenta.opciones.slice(), auto: 0, gravity: "amenaza",
            cause: T.cartas.tormenta.causa, source: "edad:fuerza:tormenta", lugar: sueltas[0].pos,
          });
      }
    }
    this.version++;
  }

  /** ¿Hay tormenta el día `d`? Otoño e invierno, donde sopla algo, un día de cada TORMENTA_CADA por una huella (sin azar guardado). */
  tormenta(d: number): boolean {
    const sim = this.sim;
    const season = Math.floor(d / DAYS_PER_SEASON) % 4;
    if (season < 2 || windLevel(sim.site) < 1) return false;
    const h = (Math.imul((sim.seed | 0) + 0x51ed, 0x9e3779b1) ^ Math.imul(d + 313, 0x85ebca6b)) >>> 0;
    return (h >>> 11) % TORMENTA_CADA === 0;
  }

  onChoose(card: number, option: number): void {
    if (card === this.crecidaCard) {
      this.crecidaCard = -1;
      for (const o of this.obras) {
        if (o.k !== KI.get("rueda") || o.est !== Est.Hecha || cuencaDeRio(this.sim, o.pos) < 0) continue;
        if (option === 0) this.sacar(o);
        else o.marca = 1;
      }
    } else if (card === this.tormentaCard) {
      this.tormentaCard = -1;
      if (option === 0) for (const o of this.obras) if (o.k === KI.get("aspas") && o.est === Est.Hecha && !o.velas) (o.velas = 1), (o.porTormenta = 1);
      if (option === 0) this.sim.say(T.dicho.velas);
    }
    this.version++;
  }

  // ---------------------------------------------------------------- la presa (Agua.cuencaHook)

  /** La pasada del día de una cuenca con presa: guarda si está llena, suelta en la sequía hasta PRESA_SUELTA_HASTA. */
  presaDia(b: number, level: number, cap: number, _kind: number): number {
    if (!this.trazos.length) return level;
    const aq = aguaOf(this.sim);
    if (!aq) return level;
    for (const tr of this.trazos) {
      if (tr.k !== 2 || tr.ancla < 0 || aq.basinAt(tr.ancla) !== b) continue;
      const hechas = tr.built.filter(Boolean).length;
      if (!hechas) continue;
      const max = Math.floor((cap * PRESA_PCT_CASILLA * hechas) / 100);
      if (level * 100 >= cap * 90) {
        tr.guarda = Math.min(max, tr.guarda + Math.floor((cap * PRESA_LLENA_PCT) / 100));
        if (tr.guarda > 0) this.primeraTrazo(tr, -1);
      } else {
        const falta = Math.floor((cap * PRESA_SUELTA_HASTA) / 100) - level;
        if (falta > 0 && tr.guarda > 0) {
          const suelta = Math.min(tr.guarda, falta);
          tr.guarda -= suelta;
          level += suelta;
        }
      }
    }
    return level;
  }

  // ---------------------------------------------------------------- primera vez, crónica, sucesos

  private primera(o: ObraF, persona: number): void {
    const bit = 1 << o.k;
    if (this.firsts & bit) return;
    this.firsts |= bit;
    const def = defDe(o);
    this.momento(`fuerza:${OBRAS_FUERZA[o.k]}`, def.nombre, def.primera, def.cronica, persona, o.pos);
  }

  private primeraTrazo(tr: TrazoF, persona: number): void {
    const bit = BIT_TRAZO(tr.k);
    if (this.firsts & bit) return;
    this.firsts |= bit;
    const def = TRAZO_FUERZA[TRAZOS_FUERZA[tr.k]];
    this.momento(`fuerza:${TRAZOS_FUERZA[tr.k]}`, def.nombre, def.primera, def.cronica, persona, tr.tiles[0]);
  }

  private momento(id: string, nombre: string, texto: string, cronica: string, persona: number, pos: number): void {
    const sim = this.sim;
    const n = persona >= 0 ? (sim.names[persona] ?? "").split(" ")[0] || "Alguien" : "Alguien";
    vistaOf(sim)?.momentoOtro(id, nombre, texto.replace("{n}", n), persona, pos);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, ...(persona >= 0 ? { a: persona } : {}), s: `edad:${id}`, x: cronica.replace("{n}", persona >= 0 ? (sim.names[persona] ?? "Alguien") : "Alguien") });
  }

  private publicar(k: HechoEdad, casilla: number, persona: number, causa: string): void {
    publicarEdad(this.sim, { k, tick: this.sim.tick, persona, casilla, ciudad: 0, causa });
  }

  // ---------------------------------------------------------------- pantalla

  /** La tarjeta de una obra o de un trazo (para 10i y la demo): título, líneas y botones. */
  tarjeta(pos: number): { titulo: string; lineas: string[]; botones: { act: string; label: string }[] } | null {
    const sim = this.sim;
    const o = this.obraEn(pos);
    if (o) {
      const k = OBRAS_FUERZA[o.k];
      const def = defDe(o);
      const lineas: string[] = [];
      const botones: { act: string; label: string }[] = [];
      if (o.est === Est.EnObra) lineas.push(T.tarjeta.estado[0]);
      else lineas.push(T.tarjeta.de(o.dueno >= 0 ? (sim.names[o.dueno] ?? "").split(" ")[0] : ""));
      if (o.est >= Est.Sacando) lineas.push(T.tarjeta.estado[o.est]);
      const barra = this.barraDe(pos);
      if (barra) lineas.push(barra);
      else if (def.maquina) lineas.push(T.barra(0, FUERZA_PIDE[def.maquina], T.causa.sinFuente));
      if (k === "muela") lineas.push(T.tarjeta.maquila(o.maquila, o.tandas, o.dueno >= 0 ? (sim.names[o.dueno] ?? "").split(" ")[0] : ""));
      if (k === "tornillo") lineas.push(T.tarjeta.tornillo(this.centros.find((c) => c.pos === pos)?.r ?? 0));
      if (k === "martinete") lineas.push(T.tarjeta.sinHerreria);
      if (k === "fuelle" && !hornoCerca(sim, pos)) lineas.push(T.tarjeta.sinHorno);
      if (k === "cigonal") lineas.push(T.tarjeta.cigonal(o.tiro >= this.hoy() - 1 && o.tiro >= 0));
      if (k === "bomba") {
        const cerca = aguaOf(sim)?.obras.anegadasCerca(pos, BOMBA_R) ?? [];
        lineas.push(T.tarjeta.bomba(ritmo(BOMBA_POR_HORA * o.pct), ritmo(cerca.reduce((s, c) => s + c.entra, 0))));
      }
      if (k === "aspas") lineas.push(`Aquí rinde ${T.rinde[o.rinde >= 100 ? 0 : o.rinde >= 70 ? 1 : 2]}.`);
      if (k === "rueda" && o.est === Est.Hecha) botones.push({ act: "sacar", label: "⤒ Sacar la rueda" });
      if (k === "rueda" && o.est === Est.Sacada) botones.push({ act: "reponer", label: "⤓ Volver a ponerla" });
      if (k === "aspas" && o.est === Est.Hecha) botones.push({ act: "velas", label: o.velas ? "⛵ Soltar las velas" : "⛵ Recoger las velas" });
      if (k === "compuerta" && o.est === Est.Hecha) botones.push({ act: "compuerta", label: o.cerrada ? "▤ Abrir la compuerta" : "▤ Cerrar la compuerta" });
      botones.push({ act: "quitar", label: "✕ Quitar" });
      return { titulo: def.nombre, lineas, botones };
    }
    const tr = this.trazoEn(pos);
    if (!tr) return null;
    const def = TRAZO_FUERZA[TRAZOS_FUERZA[tr.k]];
    const hechas = tr.built.filter(Boolean).length;
    const lineas = [hechas < tr.tiles.length ? `En obra: ${hechas} de ${tr.tiles.length} casillas.` : `${tr.tiles.length} casillas.`];
    if (tr.k === 2) {
      const aq = aguaOf(sim);
      const b = aq && tr.ancla >= 0 ? aq.basinAt(tr.ancla) : -1;
      if (b >= 0 && aq) {
        const cap = Math.max(1, aq.cap[b]);
        const pct = Math.floor((tr.guarda * 100) / cap);
        const porDia = Math.max(1, Math.floor((cap * (PRESA_SUELTA_HASTA - 40)) / 100));
        lineas.push(T.tarjeta.presa(pct, Math.floor(tr.guarda / porDia)));
      }
    }
    if (tr.k === 1) lineas.push(this.centros.some((c) => tr.tiles.includes(c.pos)) ? "Lleva agua." : "Seco: su punta no toca agua.");
    return { titulo: def.nombre, lineas, botones: [{ act: "quitar", label: "✕ Quitar" }] };
  }

  /** Lo que la vista dibuja (EdadesFoto: máquinas, redes y trazos). */
  foto(): Pick<EdadesFoto, "maquinas" | "redes" | "trazos"> {
    const OBJ: Record<ObraFuerzaK, number> = {
      cigonal: OBJ_EDADES.cigonal, noria: OBJ_EDADES.noria, rueda: OBJ_EDADES.ruedaAgua, muela: OBJ_EDADES.molino, martinete: OBJ_EDADES.martinete,
      tornillo: OBJ_EDADES.tornillo, compuerta: OBJ_EDADES.compuerta, aspas: OBJ_EDADES.molinoAspas, fuelle: OBJ_EDADES.fuelle, bomba: OBJ_EDADES.bomba,
    };
    const maq: number[] = [];
    for (const o of this.obras) {
      const k = OBRAS_FUERZA[o.k];
      const pct = o.est !== Est.Hecha ? 0 : k === "compuerta" ? (o.cerrada ? 0 : 100) : k === "cigonal" ? (o.tiro >= this.hoy() - 1 && o.tiro >= 0 ? 100 : 0) : o.pct;
      maq.push(o.pos, OBJ[k], o.est === Est.EnObra ? -1 : pct);
    }
    const tz: number[] = [];
    for (const tr of this.trazos) {
      const moja = tr.k === 1 && this.centros.some((c) => tr.tiles.includes(c.pos));
      const aq = aguaOf(this.sim);
      const b = tr.k === 2 && aq && tr.ancla >= 0 ? aq.basinAt(tr.ancla) : -1;
      const alto = b >= 0 && aq ? Math.min(2, Math.floor((tr.guarda * 3) / Math.max(1, Math.floor((aq.cap[b] * PRESA_PCT_CASILLA * tr.tiles.length) / 100) + 1))) : 0;
      tr.tiles.forEach((t, n) => tz.push(t, tr.k, tr.built[n], tr.k === 1 ? (moja && tr.built[n] ? 1 : 0) : tr.k === 2 ? alto : 0));
    }
    return {
      maquinas: Int32Array.from(maq),
      redes: this.balance.map((r) => ({ id: r.id, da: r.da, pide: r.pide, causa: T.barra(r.da, r.pide, r.causa) })),
      trazos: Int32Array.from(tz),
    };
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const b: Bloque = {
      v: EDADES_FORMAT,
      dados: [...this.dados].sort(),
      obras: this.obras.map((o) => [o.k, o.pos, o.est, o.dueno, o.dia, o.pct, o.acc, o.tandas, o.maquila, o.velas, o.porTormenta, o.rinde, o.tiro, o.cerrada, o.marca]),
      trazos: this.trazos.map((t) => [t.k, t.tiles.slice(), t.built.slice(), t.ancla, t.guarda]),
      centros: this.centros.map((c) => [c.pos, c.r, c.b]),
      firsts: this.firsts,
      crecidaCard: this.crecidaCard,
      crecidaAviso: this.crecidaAviso,
      crecidaLleva: this.crecidaLleva,
      tormentaCard: this.tormentaCard,
      tormentaAviso: this.tormentaAviso,
    };
    return new TextEncoder().encode(JSON.stringify(b)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const b = parseFuerzaBlob(buf);
    if (!b) return;
    const size = this.m.size;
    const ok = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < size;
    this.dados = new Set(b.dados.filter((s) => (SABERES_FUERZA as readonly string[]).includes(s)));
    this.obras = b.obras
      .filter((r) => Array.isArray(r) && r.length >= 15 && r[0] >= 0 && r[0] < OBRAS_FUERZA.length && ok(r[1]))
      .map((r) => ({ k: r[0], pos: r[1], est: r[2] as Est, dueno: r[3], dia: r[4], pct: r[5], acc: r[6], tandas: r[7], maquila: r[8], velas: r[9], porTormenta: r[10], rinde: r[11], tiro: r[12], cerrada: r[13], marca: r[14] }));
    this.trazos = b.trazos
      .filter((r) => Array.isArray(r) && r[0] >= 0 && r[0] < TRAZOS_FUERZA.length && Array.isArray(r[1]) && r[1].every(ok))
      .map((r) => ({ k: r[0], tiles: r[1].slice(), built: r[1].map((_, n) => (r[2][n] ? 1 : 0)), ancla: r[3] | 0, guarda: Math.max(0, r[4] | 0) }));
    this.centros = b.centros.filter((r) => Array.isArray(r) && ok(r[0])).map((r) => ({ pos: r[0], r: r[1] | 0, b: r[2] | 0 }));
    this.firsts = b.firsts | 0;
    this.crecidaCard = b.crecidaCard;
    this.crecidaAviso = b.crecidaAviso;
    this.crecidaLleva = b.crecidaLleva;
    this.tormentaCard = b.tormentaCard;
    this.tormentaAviso = b.tormentaAviso;
    this.sucio = true;
  }
}

const ritmo = (centesimas: number): string =>
  centesimas <= 0 ? T.ritmo.porHora(0) : centesimas >= 100 ? T.ritmo.porHora(Math.floor(centesimas / 100) * 100) : T.ritmo.cadaHoras(Math.max(1, Math.round(100 / centesimas)));

/** Valida un bloque "fuerza" (lanza si está dañado; null si es de un FORMAT que no se conoce: empieza de cero). */
export function parseFuerzaBlob(buf: ArrayBuffer): Bloque | null {
  const o = JSON.parse(new TextDecoder().decode(buf)) as Partial<Bloque>;
  if (!o || typeof o !== "object") throw new Error("Bloque fuerza dañado.");
  if (o.v !== EDADES_FORMAT) return null;
  const arr = <X>(v: unknown): X[] => (Array.isArray(v) ? (v as X[]) : []);
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return {
    v: o.v,
    dados: arr<string>(o.dados).filter((s) => typeof s === "string"),
    obras: arr<number[]>(o.obras),
    trazos: arr<[number, number[], number[], number, number]>(o.trazos),
    centros: arr<number[]>(o.centros),
    firsts: num(o.firsts, 0),
    crecidaCard: num(o.crecidaCard, -1),
    crecidaAviso: num(o.crecidaAviso, -1),
    crecidaLleva: num(o.crecidaLleva, -1),
    tormentaCard: num(o.tormentaCard, -1),
    tormentaAviso: num(o.tormentaAviso, -1),
  };
}

/**
 * Instala la fuerza (al final de registerSystems, después de la crianza y los oficios de las criaturas). Sin saber del
 * tramo ni bloque guardado no hace nada más que mirar una vez por día si la colonia ya sabe algo de esto.
 */
export function installFuerza(sim: Sim, st: SystemsState, dificultad?: string): Fuerza {
  const f = new Fuerza(sim, st, dificultad);
  modules.set(sim, f);
  const blob = sim.restoreBlobs?.[FUERZA_BLOB];
  if (blob) {
    f.restore(blob);
    delete sim.restoreBlobs![FUERZA_BLOB];
    f.activar();
  }
  st.jobs.custom[JOB_FUERZA] = { ticks: 300, time: (t) => tiempoDe(f, t), complete: (_id, t, a) => f.completar(t, a), label: (w) => (w ? "Levantando una obra de fuerza" : "Yendo a la obra de fuerza") };
  st.jobs.custom[JOB_CIGONAL] = { ticks: TIRAR_TICKS, complete: (_id, t, a) => f.tirar(t, a), label: (w) => (w ? "Tirando del cigoñal" : "Yendo al cigoñal") };
  sim.onCommand("fuerza", (_s, c: Command) => {
    if (c.type === "fuerza") f.orden(c);
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose" && f.activo) f.onChoose(c.card, c.option);
  });
  // Eras jugables (2026-12-25): las pruebas del paso que mide este tramo (PASOS_FUTUROS: al Hierro, una rueda del
  // agua; a los Gremios, un molino). Solo leen: sin obras dan su línea de "todavía no".
  const pr = ganchosEdades(sim).pruebas;
  const hechas = (ks: readonly string[]) => f.obras.filter((o) => ks.includes(OBRAS_FUERZA[o.k]) && o.est !== Est.EnObra).length;
  pr.set("rueda_agua", () => {
    const n = hechas(["rueda"]);
    return n > 0 ? { ok: true, linea: `${n === 1 ? "Una rueda del agua gira" : `${n} ruedas del agua giran`} en el río.` } : { ok: false, linea: "Ninguna rueda del agua todavía: pide la rueda del río junto a un río." };
  });
  pr.set("molino", () => {
    const n = hechas(["muela", "aspas"]);
    return n > 0 ? { ok: true, linea: `${n === 1 ? "Un molino muele" : `${n} molinos muelen`}.` } : { ok: false, linea: "Ningún molino todavía: la muela del río o los brazos del aire." };
  });
  sim.addSystem({ name: "fuerza", period: HORA_TICKS, offset: 23, run: () => f.horaPasa() });
  sim.addSystem({ name: "fuerza-dia", period: TICKS_PER_DAY, offset: 29, run: () => f.diaPasa() });
  return f;
}

function tiempoDe(f: Fuerza, t: number): number {
  const o = f.obraEn(t);
  if (o) return o.est === Est.Sacando || o.est === Est.Reponiendo ? SACAR_TICKS : o.est === Est.Rota ? ARREGLAR_TICKS : OBRA_FUERZA[OBRAS_FUERZA[o.k]].ticks;
  const tr = f.trazoEn(t);
  return tr ? TRAZO_FUERZA[TRAZOS_FUERZA[tr.k]].ticks : 300;
}
