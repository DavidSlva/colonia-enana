/**
 * Salas equipadas y confort, parte 1: el comedor con mesa (diseño "Colonia Enana: salas equipadas y confort", aprobado
 * por David el 2026-12-25; decisión "Salas equipadas, parte 1" en docs/decisiones.md).
 *
 * - Reconoce las salas que cavó la colonia (cava.ts) por su tipo y sus celdas, no por la geometría: `Obras.salaHook`
 *   (comedor, despensa, taller y curar dejan de ser "Ninguno").
 * - Equipa el comedor con mesa, lámpara y dos bancos de piedra, tallados por quien tenga más artesanía (trabajo
 *   `JOB_TALLAR_PIEZA` en su puesto) y llevados a la sala (`JOB_PONER_PIEZA`, parado sobre la casilla donde quedan).
 *   Cada pieza nace con su escalón y su grado; un solo comparador (`comparaPieza`: escalón primero, grado después).
 *   Desde "Hacen mucho", una vez por estación, la sala cambia una pieza por otra mejor (la vieja se desarma: vuelve la
 *   mitad de su piedra).
 * - El confort reemplaza a la calidad en el comedor (`Obras.confortHook`): equipo, belleza y molestias, con los mismos
 *   cuatro nombres. Lo vacío no castiga.
 * - Al comer en un comedor cuidado, +1; en uno digno, +3 (sobre el +3 de siempre); cuenta la mejor sala del día.
 * - Frenos: piedra solo de la que sobra de la reserva (`Autonomia3.piedraFalta`), ninguna pieza tapa un paso, como
 *   mucho cuatro por sala, una pieza a la vez por cada cuatro adultos.
 * - "¿Cuánto hacen solos?": Preguntan todo pide el sí una vez por sala (carta); Lo básico solos equipa el comedor; desde
 *   Hacen mucho, todo y mejorar.
 *
 * Bloque "salas" (JSON, FORMAT 1), registrado solo cuando hay algo que guardar (sin salas equipadas, mismo stateHash).
 * Flujo de azar "salas" (la suerte de la talla), solo al tallar. `{ salas: false }` lo apaga.
 */
import { Activity } from "../agents";
import type { Sim, Command } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { cancelJob, releaseJob } from "./jobs";
import { refreshSpeed } from "./control";
import { JOB_PONER_PIEZA, JOB_TALLAR_PIEZA } from "./worktypes";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { Tile } from "../map";
import { obrasOf, type CalidadInfo, type ObraInfo } from "./obras";
import { cavaOf, COMEDOR_POR, type Sala } from "./cava";
import { autonomiaOf, PIEDRA_RESERVA } from "./autonomia";
import { construirOf } from "./construir";
import { stoneAgeOf, stoneAgeSystemOf } from "./stoneage";
import { vistaOf, OBJ_SALA, OBJ_PIEDRA, OBJ_TUMBA, OBJ_MUEBLE, type Objeto } from "./vista";
import { elaboracionOf, MUEBLE } from "../elaboracion";
import { gradoDe6, gradoDePuntos, puntosAnimo, puntosCostumbre, suerte } from "../elaboracion/calidad";
import { Autonomia, CALIDAD, CuartoFn, Tramo, TallerTipo } from "../../content/obras";
import { SalaTipo } from "../../content/cava";
import {
  FORMAS, GRADOS, Grado, MATERIALES, MATERIAL_DE_MAT, MAT_PIEDRA, NUM_PTS, PTS_ANIMO, PTS_COSTUMBRE, PTS_HERR, PTS_LUGAR,
  PTS_MAT, PTS_NIVEL, PTS_SUERTE, comparaPieza, escalonDe, gradoDe, ESCALONES,
} from "../../content/formas";
import { SKILL_ARTESANIA } from "./worktypes";
import {
  ADULTOS_POR_PIEZA, CLASES_QUE_SE_HACEN, EQUIPO, ESPERA_MEJOR, FALTA_EQUIPO, GRADOS_PARA_CAMBIAR, NO_TICKS, PIEZAS_POR_SALA,
  PONER_TICKS, SALAS, type EquipoDef,
} from "../../content/salas";

export const SALAS_BLOB = "salas";
const FORMAT = 1;
/** Cada cuánto se mira qué tallar y se cuidan los trabajos (ticks). */
export const SALAS_PERIODO = 50;
/** Nodos de búsqueda al mandar a alguien (como la enfermería). */
const NODOS = 6000;
/** Tipos de sala que se reconocen por su tipo (sin camas: para dormir manda lo de siempre hasta la parte 2). */
const RECONOCIDAS: Readonly<Partial<Record<number, CuartoFn>>> = {
  [SalaTipo.Comedor]: CuartoFn.Comedor,
  [SalaTipo.Despensa]: CuartoFn.Despensa,
  [SalaTipo.Taller]: CuartoFn.Taller,
  [SalaTipo.Curar]: CuartoFn.Curar,
};
/** El primer momento: la primera mesa del comedor. */
const H_MESA = 1;

/** Una pieza puesta en su sala. */
export interface Pieza {
  id: number;
  sala: number;
  f: number;
  mat: number;
  g: number;
  esc: number;
  autor: number;
  dia: number;
  pos: number;
}

/** Lo que está en marcha: tallar (k 0, en el puesto `t`) o llevar (k 1, a la casilla `t` de la sala). */
interface Tarea {
  k: 0 | 1;
  sala: number;
  f: number;
  t: number;
  /** Pieza que reemplaza (id) o −1. */
  swap: number;
  desde: number;
  /** Lo tallado (solo k 1). */
  mat: number;
  g: number;
  esc: number;
  autor: number;
  dia: number;
}

interface Saved {
  v: number;
  n: number;
  h: number;
  pz?: number[][];
  tr?: number[][];
  ok?: number[];
  no?: number[][];
  cam?: number[][];
  me?: number[][];
  ca?: number[];
  es?: number;
}

const modules = new WeakMap<Sim, Salas>();

export function salasOf(sim: Sim): Salas | undefined {
  return modules.get(sim);
}

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

export class Salas {
  piezas: Pieza[] = [];
  tareas: Tarea[] = [];
  /** Preguntan todo: salas con el sí. */
  ok = new Set<number>();
  /** Preguntan todo: "Todavía no" hasta el tick. */
  no = new Map<number, number>();
  /** Estación del último cambio por sala (mejorar, una vez por estación). */
  cam = new Map<number, number>();
  /** La mejor sala del día de cada persona: día × 4 + tramo. */
  me = new Map<number, number>();
  /** La carta pendiente [id de la carta, sala]. */
  carta: [number, number] | null = null;
  /** Desde cuándo se espera al mejor artesano (−1: nadie espera). */
  espera = -1;
  hitos = 0;
  nextId = 1;
  /** Fila "Equipar" parada (lo guarda la autonomía). */
  private parada = false;
  private guardado = false;
  version = 0;

  constructor(
    readonly sim: Sim,
    private readonly st: SystemsState,
    private readonly pf: PathFinder,
  ) {}

  // ---------------------------------------------------------------- lectura

  /** La sala hecha de la casilla, si es de las que se reconocen. */
  salaReconocida(pos: number): Sala | undefined {
    const s = cavaOf(this.sim)?.hechaEn(pos);
    return s && RECONOCIDAS[s.t] !== undefined ? s : undefined;
  }

  /** La sala de la casilla para la geometría de obras.ts (null si no es de las que se reconocen). */
  geoDe(pos: number): { t: number; celdas: readonly number[]; fn: number } | null {
    const s = this.salaReconocida(pos);
    return s ? { t: s.t, celdas: s.celdas, fn: RECONOCIDAS[s.t]! } : null;
  }

  piezasDe(sala: number): Pieza[] {
    return this.piezas.filter((p) => p.sala === sala);
  }

  private equipoDe(s: Sala): readonly EquipoDef[] {
    return EQUIPO[s.t] ?? [];
  }

  private totalDe(s: Sala): number {
    let n = 0;
    for (const d of this.equipoDe(s)) n += d.n;
    return Math.min(PIEZAS_POR_SALA, n);
  }

  /** El escalón más alto de la forma que la colonia sabe hacer y este módulo hace (parte 1: la piedra). */
  private mejorHacible(f: number): number {
    const es = ESCALONES[f];
    if (!es) return 0;
    let k = 0;
    for (let j = 1; j < es.length; j++) if (CLASES_QUE_SE_HACEN.includes(es[j].clase) && (!es[j].saber || this.sabe(es[j].saber))) k = j;
    return k;
  }

  private sabe(clave: string): boolean {
    return this.sim.saber?.unlocked(clave) ?? true;
  }

  /** ¿La sala es bella? (losas o paredes pulidas en la mitad, un grabado o una pieza fina o mejor). Qué, o "". */
  private bello(s: Sala, tiles: readonly number[]): string {
    for (const p of this.piezasDe(s.id)) if (p.g >= Grado.Fino) return `${FORMAS[p.f]?.nombre ?? "pieza"} ${gradoDe(p.f, p.g)}`;
    const co = construirOf(this.sim);
    if (!co) return "";
    const m = this.sim.map;
    const W = m.w,
      plane = W * m.h;
    let suelo = 0,
      paredes = 0,
      pul = 0;
    for (const i of tiles) {
      if (co.pulida(i) || co.losa(i)) suelo++;
      if (co.grabados.has(i)) return "un grabado";
      const x = i % W,
        y = Math.floor((i % plane) / W);
      for (let d = 0; d < 4; d++) {
        const xx = x + DX[d],
          yy = y + DY[d];
        if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
        const nb = i + DX[d] + DY[d] * W;
        const tt = m.tiles[nb];
        if (tt !== Tile.Rock && tt !== Tile.Ore) continue;
        paredes++;
        if (co.pulida(nb)) {
          pul++;
          if (co.grabados.has(nb)) return "un grabado";
        }
      }
    }
    if (tiles.length && suelo * 2 >= tiles.length) return "suelo de losas o pulido";
    if (paredes && pul * 2 >= paredes) return "paredes pulidas";
    return "";
  }

  /** Las molestias de la sala (cada una baja un paso): humo, agua, apretados, tumba, sucio. */
  private molestias(s: Sala, tiles: readonly number[]): (keyof typeof SALAS.molestia)[] {
    const sim = this.sim;
    const m = sim.map;
    const ob = obrasOf(sim);
    const out: (keyof typeof SALAS.molestia)[] = [];
    if (tiles.length && ob?.humoHook && ob.humoHook(tiles[0]) > 0) out.push("humo");
    const W = m.w,
      plane = W * m.h;
    let agua = false;
    for (const i of tiles) {
      const x = i % W,
        y = Math.floor((i % plane) / W);
      for (let d = 0; d < 4 && !agua; d++) {
        const xx = x + DX[d],
          yy = y + DY[d];
        if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
        if (m.tiles[i + DX[d] + DY[d] * W] === Tile.Water) agua = true;
      }
      if (agua) break;
    }
    if (agua) out.push("agua");
    if (s.t === SalaTipo.Comedor) {
      const n = cavaOf(sim)?.hechas(SalaTipo.Comedor).length ?? 1;
      if (sim.agents.alive > COMEDOR_POR * Math.max(1, n)) out.push("apretados");
    }
    const vi = vistaOf(sim);
    if (vi)
      for (const i of tiles) {
        const o = vi.objetoEn(i);
        if (o && (o.t === OBJ_PIEDRA || o.t === OBJ_TUMBA)) {
          out.push("tumba");
          break;
        }
      }
    if (this.suciedadHook?.(tiles)) out.push("sucio");
    return out;
  }

  /**
   * El confort de la sala `s` (los cuatro nombres de siempre). Pelado: nada del equipo; sencillo: algo; cuidado:
   * completo; digno: completo, al día con lo que saben hacer y bello. Cada molestia baja un paso, nunca bajo pelado.
   */
  confort(s: Sala, texto: boolean, tiles?: readonly number[]): CalidadInfo & { alDia: boolean; bello: string; mol: (keyof typeof SALAS.molestia)[]; tiene: number; total: number } {
    const ts = tiles ?? s.celdas.slice(1).filter((c) => this.sim.map.walkable(c));
    const ps = this.piezasDe(s.id);
    const total = this.totalDe(s);
    const tiene = Math.min(total, ps.length);
    let alDia = true;
    for (const p of ps) if (p.esc < this.mejorHacible(p.f)) alDia = false;
    const bello = tiene >= total ? this.bello(s, ts) : "";
    const base = tiene <= 0 ? Tramo.Pelado : tiene < total ? Tramo.Sencillo : alDia && bello ? Tramo.Digno : Tramo.Cuidado;
    const mol = this.molestias(s, ts);
    const tramo = Math.max(Tramo.Pelado, base - mol.length) as Tramo;
    const causas: string[] = [];
    let sube = "";
    if (texto) {
      causas.push(`${tiene > 0 ? "+" : "·"} ${SALAS.causaEquipo(tiene, total)}`);
      if (tiene >= total) causas.push(`${alDia ? "+" : "·"} ${alDia ? SALAS.causaAlDia : SALAS.causaViejo}`);
      if (bello) causas.push(`+ ${SALAS.causaBello(bello)}`);
      for (const k of mol) causas.push(`−1 ${SALAS.molestiaCausa[k]}`);
      if (tramo < Tramo.Digno) {
        const falta = this.falta(s, ps, total, alDia, bello, mol);
        if (falta.length) sube = CALIDAD.sube(falta[0]);
      }
    }
    return {
      tramo,
      nombre: CALIDAD.tramo[tramo],
      puntos: tramo,
      causas,
      sube,
      efecto: s.t === SalaTipo.Comedor ? SALAS.da.comedor[tramo] : CALIDAD.efecto[tramo],
      alDia,
      bello,
      mol,
      tiene,
      total,
    };
  }

  /** Lo que le falta a la sala para digno, en orden (las molestias primero). */
  private falta(s: Sala, ps: Pieza[], total: number, alDia: boolean, bello: string, mol: (keyof typeof SALAS.molestia)[]): string[] {
    const out: string[] = mol.map((k) => SALAS.molestia[k]);
    if (ps.length < total) {
      const faltan: string[] = [];
      for (const d of this.equipoDe(s)) {
        const n = d.n - ps.filter((p) => p.f === d.f).length;
        if (n > 0) faltan.push(SALAS.cuantos(n, FORMAS[d.f].nombre, FORMAS[d.f].plural, FORMAS[d.f].art));
      }
      if (faltan.length) out.push(juntarY(faltan));
    } else {
      if (!alDia) out.push(SALAS.alDia(juntarY(ps.filter((p) => p.esc < this.mejorHacible(p.f)).map((p) => `${FORMAS[p.f].art} ${FORMAS[p.f].nombre}`))));
      if (!bello) out.push(SALAS.bello);
    }
    return out;
  }

  /** La tarjeta de la sala (Tiene, Le falta para digno, Da), para `ObraInfo.sala`. */
  tarjeta(s: Sala): ObraInfo["sala"] | null {
    if (!EQUIPO[s.t]) return null;
    const c = this.confort(s, true);
    const ps = this.piezasDe(s.id);
    const nm = (id: number) => (id >= 0 ? (this.sim.names[id] ?? "").split(" ")[0] : "");
    const tiene = ps.map((p) => SALAS.pieza(FORMAS[p.f].nombre, MATERIALES[p.mat]?.nombre ?? "piedra", gradoDe(p.f, p.g), nm(p.autor)));
    const falta = c.tramo >= Tramo.Digno ? [] : this.falta(s, ps, c.total, c.alDia, c.bello, c.mol);
    return { tramo: c.tramo, nombre: CALIDAD.tramo[c.tramo], tiene: tiene.length ? tiene : [SALAS.nada], falta, da: c.efecto };
  }

  /** Gancho de obras.ts: el confort del cuarto de estas casillas, si es una sala que se equipa. */
  confortDe(tiles: Int32Array, texto: boolean): CalidadInfo | null {
    if (!tiles.length) return null;
    const s = cavaOf(this.sim)?.hechaEn(tiles[0]);
    if (!s || !EQUIPO[s.t]) return null;
    const c = this.confort(s, texto, Array.from(tiles));
    return { tramo: c.tramo, nombre: c.nombre, puntos: c.puntos, causas: c.causas, sube: c.sube, efecto: c.efecto };
  }

  /** Fase 2 de la limpieza (barrer, tramo "trabajo-diario"): ¿la sala está sucia? Hasta que exista, null. */
  suciedadHook: ((tiles: readonly number[]) => boolean) | null = null;

  // ---------------------------------------------------------------- comer

  /** Acaba de comer en el comedor `s` (cava.ts): +1 si está cuidado, +3 si digno; cuenta la mejor sala del día. */
  comio(a: number, s: Sala): void {
    const sim = this.sim;
    const pp = sim.people;
    if (!pp || !EQUIPO[s.t]) return;
    const t = this.confort(s, false).tramo;
    if (t < Tramo.Cuidado) return;
    const pid = sim.agents.nameId[a];
    const dia = Math.floor(sim.tick / TICKS_PER_DAY);
    const prev = this.me.get(pid);
    if (prev !== undefined && Math.floor(prev / 4) === dia && prev % 4 >= t) return;
    if (t >= Tramo.Digno) {
      pp.olvidarThought?.(pid, "comio_a_la_mesa");
      pp.addThought(pid, "comio_en_sala_digna");
    } else pp.addThought(pid, "comio_a_la_mesa");
    this.me.set(pid, dia * 4 + t);
    this.registrar();
  }

  // ---------------------------------------------------------------- decidir y despachar

  private nivel(): number {
    return obrasOf(this.sim)?.autonomia ?? Autonomia.Basico;
  }

  /** ¿Se equipa esta sala solo? (Preguntan: con el sí; Básico: el comedor; Mucho: todo). */
  private puede(s: Sala): boolean {
    const n = this.nivel();
    if (n >= Autonomia.Mucho) return true;
    if (n >= Autonomia.Basico) return s.t === SalaTipo.Comedor;
    return this.ok.has(s.id);
  }

  /** Adultos vivos de la ciudad (los que pueden tallar). */
  private adultos(): number[] {
    const sim = this.sim;
    const ag = sim.agents;
    ag.tierLists();
    const out: number[] = [];
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      if (sim.people?.lifeStage?.(ag.nameId[a]) === 0) continue;
      out.push(a);
    }
    return out;
  }

  private artesania(a: number): number {
    const pp = this.sim.people;
    return pp ? pp.skillLevel(this.sim.agents.nameId[a], SKILL_ARTESANIA) | 0 : 0;
  }

  /** Piedra que sobra de la reserva (lo que piden los huertos y la reserva de siempre no se toca). */
  sobra(): number {
    const sim = this.sim;
    const au = autonomiaOf(sim);
    // La piedra de los huertos que faltan solo se aparta cuando la colonia los planta sola (desde "Hacen mucho").
    const need = au ? (au.activo() ? au.piedraFalta() : PIEDRA_RESERVA) : PIEDRA_RESERVA;
    let pend = 0;
    for (const t of this.tareas) if (t.k === 0) pend += this.defDe(t.sala, t.f)?.piedra ?? 0;
    return Math.floor(sim.stock.stone) - need - pend;
  }

  private defDe(sala: number, f: number): EquipoDef | undefined {
    const s = this.salaPorId(sala);
    return s ? this.equipoDe(s).find((d) => d.f === f) : undefined;
  }

  private salaPorId(id: number): Sala | undefined {
    return cavaOf(this.sim)?.salas.find((s) => s.id === id);
  }

  /** Lo que falta en la sala (formas), en el orden del equipo, sin contar lo que ya se talla o se lleva. */
  private faltanDe(s: Sala): number[] {
    const out: number[] = [];
    const ps = this.piezasDe(s.id);
    let hay = ps.length + this.tareas.filter((t) => t.sala === s.id && t.swap < 0).length;
    for (const d of this.equipoDe(s)) {
      const ya = ps.filter((p) => p.f === d.f).length + this.tareas.filter((t) => t.sala === s.id && t.f === d.f && t.swap < 0).length;
      for (let j = ya; j < d.n && hay < PIEZAS_POR_SALA; j++, hay++) out.push(d.f);
    }
    return out;
  }

  /** La pasada: cuida lo que está en marcha y, si hay lugar, empieza otra pieza. */
  pasar(): void {
    const sim = this.sim;
    const cv = cavaOf(sim);
    if (!cv) return;
    this.cuidar();
    if (this.parada) return;
    const salas = cv.salas.filter((s) => cv.estadoSala(s.id) === "hecha" && EQUIPO[s.t]);
    if (!salas.length) return;
    // Preguntan todo: una carta por sala.
    if (this.nivel() < Autonomia.Basico) this.preguntar(salas);
    const ads = this.adultos();
    const cupo = Math.max(1, Math.floor(ads.length / ADULTOS_POR_PIEZA));
    if (this.tareas.length >= cupo) return;
    // Lo que se hace: la primera pieza que falta de la primera sala que se puede; si nada falta, mejorar.
    let pick: { s: Sala; f: number; swap: number } | null = null;
    for (const s of salas) {
      if (!this.puede(s)) continue;
      // Solo se talla lo que tiene dónde ir: sin lugar en la sala, no se gasta piedra en una pieza que se desarmaría.
      const f = this.faltanDe(s).find((x) => this.destino(s, x) >= 0);
      if (f !== undefined) {
        pick = { s, f, swap: -1 };
        break;
      }
    }
    if (!pick && this.nivel() >= Autonomia.Mucho) pick = this.mejorar(salas, ads);
    if (!pick) return;
    const d = this.defDe(pick.s.id, pick.f);
    if (!d || this.sobra() < d.piedra) return;
    const a = this.quien(ads);
    if (a < 0) return;
    const spot = this.puesto(a);
    if (spot < 0) return;
    if (!this.mandar(a, spot, JOB_TALLAR_PIEZA)) return;
    this.espera = -1;
    this.tareas.push({ k: 0, sala: pick.s.id, f: pick.f, t: spot, swap: pick.swap, desde: sim.tick, mat: -1, g: 0, esc: 0, autor: -1, dia: 0 });
    if (pick.swap >= 0) this.cam.set(pick.s.id, Math.floor(sim.tick / TICKS_PER_SEASON));
    sim.say(SALAS.tallando(this.nombre(a), this.conArt(pick.f), SALAS.el[pick.s.t] ?? "la sala"));
    this.version++;
    this.registrar();
  }

  /** Una vez por estación por sala, completa, sin hambre y sin nadie sin cama: la pieza que más mejora. */
  private mejorar(salas: Sala[], ads: number[]): { s: Sala; f: number; swap: number } | null {
    const sim = this.sim;
    const au = autonomiaOf(sim);
    if (au && (au.comer().falta || au.sinCama() > 0)) return null;
    const est = Math.floor(sim.tick / TICKS_PER_SEASON);
    let best = -1;
    for (const a of ads) if (best < 0 || this.artesania(a) > this.artesania(best)) best = a;
    if (best < 0) return null;
    for (const s of salas) {
      if (this.cam.get(s.id) === est) continue;
      const ps = this.piezasDe(s.id);
      if (ps.length < this.totalDe(s) || this.tareas.some((t) => t.sala === s.id)) continue;
      // La que más ganaría: escalón primero, grado después (el mismo comparador).
      let peor: Pieza | null = null;
      for (const p of ps) if (!peor || comparaPieza(p, peor) < 0) peor = p;
      if (!peor) continue;
      const esc = this.mejorHacible(peor.f);
      const g = this.gradoEsperado(best);
      if (esc > peor.esc || g >= peor.g + GRADOS_PARA_CAMBIAR) return { s, f: peor.f, swap: peor.id };
    }
    return null;
  }

  /** El grado que sacaría `a` hoy, sin suerte (para decidir si vale cambiar). */
  gradoEsperado(a: number): number {
    const pid = this.sim.agents.nameId[a];
    const nivel = Math.max(0, Math.min(20, this.artesania(a)));
    const lugar = this.lugarDe(this.puestoBase());
    const mat = Math.max(0, MATERIALES[this.matHoy()]?.puntos ?? 0);
    const pp = this.sim.people;
    const an = pp ? puntosAnimo(pp.mood(pid), pp.inBreak(pid)) : 0;
    const cos = puntosCostumbre(elaboracionOf(this.sim)?.costumbreDe(pid, 3) ?? 0);
    return gradoDePuntos(nivel + lugar + mat + an + cos, nivel);
  }

  /** Quién talla: el de más artesanía; si está ocupado, se espera medio día y luego el mejor de los libres. */
  private quien(ads: number[]): number {
    const sim = this.sim;
    const ag = sim.agents;
    const pp = sim.people;
    const libre = (a: number) => ag.job[a] < 0 && ag.activity[a] === Activity.Idle && !pp?.inBreak(ag.nameId[a]);
    let best = -1,
      bestLibre = -1;
    for (const a of ads) {
      if (pp?.inBreak(ag.nameId[a])) continue;
      if (best < 0 || this.artesania(a) > this.artesania(best)) best = a;
      if (libre(a) && (bestLibre < 0 || this.artesania(a) > this.artesania(bestLibre))) bestLibre = a;
    }
    if (best < 0) return -1;
    if (best === bestLibre) return best;
    // Primero en la fila "Equipar": se le quita lo que hace al mejor.
    const au = autonomiaOf(sim);
    if (au && au.rango("equipar") < Infinity && ag.activity[best] !== Activity.Sleeping && ag.activity[best] !== Activity.Eating) return best;
    if (this.espera < 0) {
      this.espera = sim.tick;
      this.registrar();
      return -1;
    }
    if (sim.tick - this.espera < ESPERA_MEJOR) return -1;
    return bestLibre;
  }

  /** El puesto base: el rincón de tallado si lo hay, si no junto a la hoguera más vieja (−1 si ninguno). */
  private puestoBase(): number {
    const sim = this.sim;
    const tl = obrasOf(sim)?.tallerDeOficio(TallerTipo.Tallado);
    if (tl) return tl.pos;
    const sa = stoneAgeOf(sim);
    if (sa) for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0) return sa.hearthPos[h];
    return -1;
  }

  /** La casilla donde talla `a`: el rincón (o junto a él) o junto al fuego, alcanzable y sin otro trabajo. */
  private puesto(a: number): number {
    const sim = this.sim;
    const m = sim.map;
    const base = this.puestoBase();
    const from = sim.agents.pos[a];
    const ok = (i: number) => i >= 0 && i < m.size && m.walkable(i) && m.tiles[i] !== Tile.Hearth && this.st.jobs.jobAt[i] < 0 && this.pf.reachable(from, i);
    if (base >= 0) {
      if (ok(base)) return base;
      const W = m.w;
      for (let r = 1; r <= 2; r++)
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const x = m.xOf(base) + dx,
              y = m.yOf(base) + dy;
            if (x < 0 || y < 0 || x >= W || y >= m.h) continue;
            const i = base + dx + dy * W;
            if (ok(i)) return i;
          }
    }
    return ok(from) ? from : -1;
  }

  /** Los puntos de lugar de tallar en `i` (como la elaboración: el rincón dice su taller; junto al fuego −1; al aire −2). */
  private lugarDe(i: number): number {
    const sim = this.sim;
    if (i < 0) return -2;
    const tl = obrasOf(sim)?.tallerDeOficio(TallerTipo.Tallado);
    const m = sim.map;
    if (tl && m.zOf(tl.pos) === m.zOf(i) && Math.max(Math.abs(m.xOf(tl.pos) - m.xOf(i)), Math.abs(m.yOf(tl.pos) - m.yOf(i))) <= 1) return tl.lugar;
    return stoneAgeSystemOf(sim)?.hearthBesideAny?.(i) ? -1 : -2;
  }

  /** El material de hoy: el de más piedra en la reserva (índice de MATERIALES). */
  private matHoy(): number {
    const co = construirOf(this.sim);
    const k = co ? co.masAbundante() : 0;
    return k === 0 ? MAT_PIEDRA : (MATERIAL_DE_MAT[k] ?? MAT_PIEDRA);
  }

  private mandar(a: number, t: number, kind: number): boolean {
    const sim = this.sim;
    const st = this.st;
    const ag = sim.agents;
    if (st.jobs.jobAt[t] >= 0) return false;
    const path = t === ag.pos[a] ? new Int32Array(0) : this.pf.path(ag.pos[a], t, NODOS);
    if (!path) return false;
    if (ag.job[a] >= 0) releaseJob(sim, st, a);
    st.extra.clearPath(a);
    const id = st.jobs.create(t, kind);
    st.jobs.setClaim(id, a);
    ag.job[a] = id;
    ag.progress[a] = 0;
    st.extra.setPath(a, path, t);
    ag.activity[a] = path.length ? Activity.Walking : Activity.Idle;
    refreshSpeed(sim, st, a);
    return true;
  }

  /** Cuida lo que está en marcha: si un trabajo se perdió, la talla se deja y lo tallado se vuelve a pedir. */
  private cuidar(): void {
    const st = this.st;
    const jobs = st.jobs;
    let cambio = false;
    for (const t of this.tareas.slice()) {
      const kind = t.k === 0 ? JOB_TALLAR_PIEZA : JOB_PONER_PIEZA;
      const id = jobs.jobAt[t.t];
      if (id >= 0 && jobs.kind[id] === kind) continue;
      const s = this.salaPorId(t.sala);
      if (t.k === 0 || !s) {
        this.quitarTarea(t);
        if (t.k === 1) this.sim.stock.stone += this.defDe(t.sala, t.f)?.piedra ?? 1;
        cambio = true;
        continue;
      }
      // Lo tallado espera en su sala: otro lugar si este se ocupó, y cualquiera lo lleva.
      const dest = t.swap >= 0 ? (this.piezas.find((p) => p.id === t.swap)?.pos ?? -1) : this.destino(s, t.f);
      if (dest < 0 || jobs.jobAt[dest] >= 0) {
        this.quitarTarea(t);
        this.sim.stock.stone += this.defDe(t.sala, t.f)?.piedra ?? 1;
        cambio = true;
        continue;
      }
      t.t = dest;
      jobs.create(dest, JOB_PONER_PIEZA);
      cambio = true;
    }
    if (cambio) this.version++;
  }

  private quitarTarea(t: Tarea): void {
    const k = this.tareas.indexOf(t);
    if (k >= 0) this.tareas.splice(k, 1);
  }

  /**
   * La casilla donde va una pieza nueva: en la sala, no la puerta ni junto a ella, libre, sin tapar un paso (contando las
   * piezas como si no se pudiera pasar) y, para lo que va contra la pared, la que más pared tiene; la mesa, al medio.
   */
  destino(s: Sala, f: number): number {
    const sim = this.sim;
    const m = sim.map;
    const vi = vistaOf(sim);
    const W = m.w,
      plane = W * m.h;
    const puerta = s.celdas[0];
    const celdas = s.celdas.slice(1).filter((c) => m.walkable(c));
    const tapado = new Set<number>();
    for (const p of this.piezasDe(s.id)) tapado.add(p.pos);
    for (const t of this.tareas) if (t.sala === s.id && t.k === 1) tapado.add(t.t);
    if (tapado.size >= PIEZAS_POR_SALA) return -1;
    const enSala = new Set(celdas);
    const vecinoPuerta = (c: number) => {
      const dx = Math.abs((c % W) - (puerta % W)),
        dy = Math.abs(Math.floor((c % plane) / W) - Math.floor((puerta % plane) / W));
      return dx + dy <= 1;
    };
    const mesa = this.piezasDe(s.id).find((p) => p.f === FORMAS.findIndex((x) => x.id === "mesa"));
    let best = -1,
      bs = -Infinity;
    for (const c of celdas) {
      if (tapado.has(c) || vecinoPuerta(c) || (vi && (vi.objetoEn(c) || c === vi.tabla)) || this.st.jobs.jobAt[c] >= 0) continue;
      if (!this.dejaPasar(celdas, enSala, tapado, c, puerta)) continue;
      let pared = 0;
      const x = c % W,
        y = Math.floor((c % plane) / W);
      for (let d = 0; d < 4; d++) {
        const xx = x + DX[d],
          yy = y + DY[d];
        if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
        if (!m.walkable(c + DX[d] + DY[d] * W)) pared++;
      }
      let sc = FORMAS[f]?.id === "mesa" ? -pared * 10 : pared * 10;
      if (mesa && FORMAS[f]?.id === "asiento") sc = 100 - (Math.abs((mesa.pos % W) - x) + Math.abs(Math.floor((mesa.pos % plane) / W) - y)) * 10 + pared;
      if (sc > bs) {
        bs = sc;
        best = c;
      }
    }
    return best;
  }

  /** ¿Con la pieza en `c`, todas las celdas libres de la sala se alcanzan desde la puerta? */
  private dejaPasar(celdas: number[], enSala: Set<number>, tapado: Set<number>, c: number, puerta: number): boolean {
    const W = this.sim.map.w;
    const libres = celdas.filter((x) => x !== c && !tapado.has(x));
    if (!libres.length) return false;
    const seen = new Set<number>([puerta]);
    const cola = [puerta];
    while (cola.length) {
      const i = cola.pop()!;
      for (const nb of [i - W, i + W, i - 1, i + 1]) {
        if (seen.has(nb) || !enSala.has(nb) || nb === c || tapado.has(nb)) continue;
        if (Math.abs((nb % W) - (i % W)) > 1) continue;
        seen.add(nb);
        cola.push(nb);
      }
    }
    return libres.every((x) => seen.has(x));
  }

  /** Terminó de tallar en `t` (el trabajo lo hizo `a`): la pieza nace, se paga la piedra y la lleva a su sala. */
  tallado(t: number, a: number): void {
    const sim = this.sim;
    const ta = this.tareas.find((x) => x.k === 0 && x.t === t);
    if (!ta) return;
    const s = this.salaPorId(ta.sala);
    const d = this.defDe(ta.sala, ta.f);
    if (!s || !d) {
      this.quitarTarea(ta);
      return;
    }
    const co = construirOf(sim);
    const mapMat = co ? co.masAbundante() : 0;
    if (Math.floor(sim.stock.stone) < d.piedra) {
      this.quitarTarea(ta);
      sim.say(SALAS.sinPiedra(this.conArt(ta.f)));
      this.version++;
      return;
    }
    const mat = mapMat === 0 ? MAT_PIEDRA : (MATERIAL_DE_MAT[mapMat] ?? MAT_PIEDRA);
    if (co) co.piedras[mapMat] = Math.max(0, co.piedras[mapMat] - d.piedra);
    sim.stock.stone -= d.piedra;
    // Los puntos de siempre (regla 5 de "Elaboración"): nivel, herramienta (0), lugar, material (lo que se desgrana no
    // resta en un mueble), ánimo, suerte y costumbre de muebles.
    const pid = sim.agents.nameId[a];
    const pp = sim.people;
    const pts = new Array<number>(NUM_PTS).fill(0);
    pts[PTS_NIVEL] = Math.max(0, Math.min(20, this.artesania(a)));
    pts[PTS_HERR] = 0;
    pts[PTS_LUGAR] = this.lugarDe(t);
    pts[PTS_MAT] = Math.max(0, MATERIALES[mat]?.puntos ?? 0);
    pts[PTS_ANIMO] = pp ? puntosAnimo(pp.mood(pid), pp.inBreak(pid)) : 0;
    const r = sim.stream("salas");
    pts[PTS_SUERTE] = suerte(r.int(3), r.int(3));
    pts[PTS_COSTUMBRE] = puntosCostumbre(elaboracionOf(sim)?.costumbreDe(pid, 3) ?? 0);
    const g = Math.min(Grado.Maestro, gradoDe6(pts));
    pp?.addThought(pid, "creo_algo");
    // El destino se busca antes de pasar la tarea a "llevar": con k 1 y `t` aún en el puesto, `destino` la contaba como
    // una casilla tapada de la sala y la cuarta pieza nunca tenía lugar (se tallaba, se desarmaba y se volvía a tallar).
    const dest = ta.swap >= 0 ? (this.piezas.find((p) => p.id === ta.swap)?.pos ?? -1) : this.destino(s, ta.f);
    ta.k = 1;
    ta.mat = mat;
    ta.g = g;
    ta.esc = escalonDe(ta.f, mat);
    ta.autor = pid;
    ta.dia = Math.floor(sim.tick / TICKS_PER_DAY);
    if (dest < 0 || !this.mandarOPedir(a, dest)) {
      this.quitarTarea(ta);
      sim.stock.stone += Math.floor(d.piedra / 2);
      this.version++;
      return;
    }
    ta.t = dest;
    sim.say(SALAS.lleva(this.nombre(a), this.conArt(ta.f), SALAS.el[s.t] ?? "la sala"));
    this.version++;
    this.registrar();
  }

  /** Manda a `a` a dejar la pieza en `dest`; si no hay camino, deja el trabajo para cualquiera. */
  private mandarOPedir(a: number, dest: number): boolean {
    if (this.mandar(a, dest, JOB_PONER_PIEZA)) return true;
    if (this.st.jobs.jobAt[dest] >= 0) return false;
    this.st.jobs.create(dest, JOB_PONER_PIEZA);
    return true;
  }

  /** La dejó en `t`: queda puesta (o cambia la vieja si salió mejor; si no, la nueva se desarma). */
  puesto_(t: number, a: number): void {
    const sim = this.sim;
    const ta = this.tareas.find((x) => x.k === 1 && x.t === t);
    if (!ta) return;
    this.quitarTarea(ta);
    const s = this.salaPorId(ta.sala);
    const d = this.defDe(ta.sala, ta.f);
    const vi = vistaOf(sim);
    if (!s || !d || !vi) return;
    const nueva = { esc: ta.esc, g: ta.g };
    const que = this.conArt(ta.f);
    if (ta.swap >= 0) {
      const vieja = this.piezas.find((p) => p.id === ta.swap);
      if (vieja && comparaPieza(nueva, vieja) <= 0) {
        sim.stock.stone += Math.floor(d.piedra / 2);
        sim.say(SALAS.noMejor(cap(que)));
        this.version++;
        return;
      }
      if (vieja) {
        const o = vi.objetoEn(vieja.pos);
        if (o && o.t === OBJ_SALA) vi.quitarObjeto(o);
        this.piezas.splice(this.piezas.indexOf(vieja), 1);
        sim.stock.stone += Math.floor(d.piedra / 2);
        sim.say(SALAS.cambiada(`${que} ${gradoDe(ta.f, ta.g)}`, `${que} ${gradoDe(vieja.f, vieja.g)}`));
      }
    }
    const tinte = MATERIALES[ta.mat]?.tinte ?? 0;
    const o = vi.ponerEn(OBJ_SALA, t, tinte * 256 + ta.f * 8 + ta.g, ta.autor);
    if (!o) {
      sim.stock.stone += Math.floor(d.piedra / 2);
      this.version++;
      return;
    }
    const p: Pieza = { id: this.nextId++, sala: s.id, f: ta.f, mat: ta.mat, g: ta.g, esc: ta.esc, autor: ta.autor, dia: ta.dia, pos: t };
    this.piezas.push(p);
    const c = this.confort(s, false);
    if (ta.swap < 0) sim.say(SALAS.puesta(cap(que), SALAS.el[s.t] ?? "la sala", CALIDAD.tramo[c.tramo].toLowerCase()));
    if (!(this.hitos & H_MESA) && FORMAS[ta.f]?.id === "mesa") {
      this.hitos |= H_MESA;
      vi.momentoOtro("primera_mesa", SALAS.momentoNombre, SALAS.momento(this.nombre(a)), ta.autor, t);
    }
    const ob = obrasOf(sim);
    if (ob) ob.version++;
    this.version++;
    this.registrar();
  }

  // ---------------------------------------------------------------- Preguntan todo

  private preguntar(salas: Sala[]): void {
    const sim = this.sim;
    if (this.carta) return;
    for (const s of salas) {
      if (this.ok.has(s.id) || this.piezasDe(s.id).length >= this.totalDe(s)) continue;
      const hasta = this.no.get(s.id);
      if (hasta !== undefined && hasta > sim.tick) continue;
      if (this.sobra() < (this.equipoDe(s)[0]?.piedra ?? 1)) continue;
      const el = SALAS.el[s.t] ?? "la sala";
      let piedra = 0;
      const que: string[] = [];
      for (const d of this.equipoDe(s)) {
        piedra += d.piedra * d.n;
        que.push(SALAS.cuantos(d.n, FORMAS[d.f].nombre, FORMAS[d.f].plural, FORMAS[d.f].art));
      }
      const id = sim.addCard({
        title: SALAS.carta.titulo(el),
        text: SALAS.carta.texto(juntarY(que), piedra),
        options: [...SALAS.carta.opciones],
        gravity: "neutra",
        cause: SALAS.carta.causa(el),
        source: "salas:equipar",
        auto: 1,
        lugar: s.celdas[1] ?? s.celdas[0],
      });
      this.carta = [id, s.id];
      this.registrar();
      return;
    }
  }

  choose(card: number, opcion: number): void {
    if (!this.carta || this.carta[0] !== card) return;
    const sala = this.carta[1];
    this.carta = null;
    const s = this.salaPorId(sala);
    const el = s ? (SALAS.el[s.t] ?? "la sala") : "la sala";
    if (opcion === 0) {
      this.ok.add(sala);
      this.no.delete(sala);
      this.sim.say(SALAS.carta.si(el));
    } else {
      this.no.set(sala, this.sim.tick + NO_TICKS);
      this.sim.say(SALAS.carta.no(el));
    }
    this.version++;
  }

  // ---------------------------------------------------------------- la fila "Equipar"

  fila(): { falta: boolean; causa: string; hacen: string; nota: string; pos: number } | null {
    const sim = this.sim;
    const cv = cavaOf(sim);
    if (!cv) return null;
    const salas = cv.salas.filter((s) => cv.estadoSala(s.id) === "hecha" && EQUIPO[s.t]);
    for (const s of salas) {
      const ps = this.piezasDe(s.id);
      const total = this.totalDe(s);
      const ts = this.tareas.filter((t) => t.sala === s.id);
      if (ps.length >= total && !ts.length) continue;
      const el = SALAS.el[s.t] ?? "la sala";
      const faltan = this.falta(s, ps, total, true, "x", []);
      const causa = FALTA_EQUIPO.causa(el, faltan[0] ?? SALAS.nada);
      let hacen = "";
      let pos = s.celdas[1] ?? s.celdas[0];
      const t0 = ts[0];
      if (t0) {
        hacen = t0.k === 0 ? FALTA_EQUIPO.hacen(this.conArt(t0.f), ps.length + 1, total) : FALTA_EQUIPO.llevan(this.conArt(t0.f));
        pos = t0.t;
      } else if (!this.puede(s)) hacen = this.carta ? FALTA_EQUIPO.pide : "";
      else if (this.sobra() < (this.equipoDe(s)[0]?.piedra ?? 1)) hacen = FALTA_EQUIPO.espera;
      return { falta: true, causa, hacen, nota: this.nivel() < Autonomia.Basico && !this.ok.has(s.id) ? FALTA_EQUIPO.nota : "", pos };
    }
    return null;
  }

  casillas(): number[] {
    return this.tareas.map((t) => t.t);
  }

  pararFila(on: boolean): void {
    this.parada = on;
    if (!on) return;
    // Parar: las tallas se cancelan en el acto (lo ya tallado se deja en su sala igual: ya se pagó).
    const jobs = this.st.jobs;
    for (const t of this.tareas.slice()) {
      if (t.k !== 0) continue;
      const id = jobs.jobAt[t.t];
      if (id >= 0 && jobs.kind[id] === JOB_TALLAR_PIEZA) cancelJob(this.sim, this.st, id);
      this.quitarTarea(t);
    }
    this.version++;
  }

  // ---------------------------------------------------------------- objetos

  /** Una pieza tapada se corre dentro de su sala. */
  mudar(o: Objeto): number {
    if (o.t !== OBJ_SALA) return -1;
    const p = this.piezas.find((x) => x.pos === o.pos);
    const s = p ? this.salaPorId(p.sala) : undefined;
    if (!p || !s) return -1;
    const viejo = p.pos;
    this.piezas.splice(this.piezas.indexOf(p), 1);
    const to = this.destino(s, p.f);
    this.piezas.push(p);
    p.pos = viejo;
    return to;
  }

  movido(o: Objeto, desde: number): void {
    if (o.t === OBJ_SALA) {
      const p = this.piezas.find((x) => x.pos === desde);
      if (p) {
        p.pos = o.pos;
        this.version++;
      }
      return;
    }
    // Arreglo (salas equipadas, parte 1): el mueble de madera que se muda lleva su casilla en la elaboración.
    if (o.t === OBJ_MUEBLE) {
      const e = elaboracionOf(this.sim);
      if (e) for (let k = 0; k < e.n; k++) if (e.holder[k] === MUEBLE && e.sitio[k] === desde) e.sitio[k] = o.pos;
    }
  }

  tarjetaObj(o: Objeto): { titulo: string; texto: string } | null {
    if (o.t !== OBJ_SALA) return null;
    const p = this.piezas.find((x) => x.pos === o.pos);
    const f = (o.n >> 3) & 31;
    const g = o.n & 7;
    const fd = FORMAS[f];
    if (!fd) return null;
    const mat = p ? (MATERIALES[p.mat]?.nombre ?? "piedra") : "piedra";
    const autor = o.p >= 0 ? (this.sim.names[o.p] ?? "").split(" ")[0] : "";
    const s = p ? this.salaPorId(p.sala) : undefined;
    const titulo = `${cap(fd.nombre)} ${gradoDe(f, g)} (${GRADOS[g]?.marca ?? ""})`.replace(" ()", "");
    const texto = `${SALAS.pieza(cap(fd.nombre), mat, gradoDe(f, g), autor)}. ${cap(fd.uso)}${s ? ` en ${SALAS.el[s.t] ?? "la sala"}` : ""}.`;
    return { titulo, texto };
  }

  // ---------------------------------------------------------------- ayudas

  private nombre(a: number): string {
    return (this.sim.names[this.sim.agents.nameId[a]] ?? "Alguien").split(" ")[0];
  }

  private conArt(f: number): string {
    const fd = FORMAS[f];
    return fd ? `${fd.art} ${fd.nombre}` : "la pieza";
  }

  /** El día pasó: lo de ayer en `me` ya no sirve. */
  podar(): void {
    const dia = Math.floor(this.sim.tick / TICKS_PER_DAY);
    for (const [pid, v] of this.me) if (Math.floor(v / 4) < dia) this.me.delete(pid);
    for (const [s, h] of this.no) if (h <= this.sim.tick) this.no.delete(s);
  }

  // ---------------------------------------------------------------- guardado

  private vacio(): boolean {
    return !this.piezas.length && !this.tareas.length && !this.ok.size && !this.no.size && !this.cam.size && !this.me.size && !this.carta && this.espera < 0 && !this.hitos;
  }

  registrar(): void {
    if (this.guardado || this.vacio()) return;
    this.guardado = true;
    this.sim.saveHooks.set(SALAS_BLOB, () => this.serialize());
  }

  serialize(): ArrayBuffer {
    const o: Saved = { v: FORMAT, n: this.nextId, h: this.hitos };
    if (this.piezas.length) o.pz = this.piezas.map((p) => [p.id, p.sala, p.f, p.mat, p.g, p.esc, p.autor, p.dia, p.pos]);
    if (this.tareas.length) o.tr = this.tareas.map((t) => [t.k, t.sala, t.f, t.t, t.swap, t.desde, t.mat, t.g, t.esc, t.autor, t.dia]);
    if (this.ok.size) o.ok = [...this.ok];
    if (this.no.size) o.no = [...this.no];
    if (this.cam.size) o.cam = [...this.cam];
    if (this.me.size) o.me = [...this.me];
    if (this.carta) o.ca = [...this.carta];
    if (this.espera >= 0) o.es = this.espera;
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(buf)) as Saved;
    if (typeof o !== "object" || o === null || typeof o.v !== "number" || o.v > FORMAT) throw new Error("salas: bloque dañado");
    const num = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) ? x : d);
    const filas = (x: unknown): number[][] => (Array.isArray(x) ? (x.filter((r) => Array.isArray(r)) as number[][]) : []);
    this.nextId = Math.max(1, num(o.n, 1));
    this.hitos = num(o.h);
    this.piezas = filas(o.pz)
      .filter((r) => r.length >= 9)
      .map((r) => ({ id: num(r[0]), sala: num(r[1]), f: num(r[2]), mat: num(r[3]), g: num(r[4]), esc: num(r[5]), autor: num(r[6], -1), dia: num(r[7]), pos: num(r[8], -1) }));
    this.tareas = filas(o.tr)
      .filter((r) => r.length >= 11)
      .map((r) => ({ k: (r[0] === 1 ? 1 : 0) as 0 | 1, sala: num(r[1]), f: num(r[2]), t: num(r[3], -1), swap: num(r[4], -1), desde: num(r[5]), mat: num(r[6]), g: num(r[7]), esc: num(r[8]), autor: num(r[9], -1), dia: num(r[10]) }));
    this.ok = new Set(Array.isArray(o.ok) ? o.ok.filter((x) => typeof x === "number") : []);
    this.no = new Map(filas(o.no).map((r) => [num(r[0]), num(r[1])] as [number, number]));
    this.cam = new Map(filas(o.cam).map((r) => [num(r[0]), num(r[1])] as [number, number]));
    this.me = new Map(filas(o.me).map((r) => [num(r[0]), num(r[1])] as [number, number]));
    this.carta = Array.isArray(o.ca) && o.ca.length >= 2 ? [num(o.ca[0]), num(o.ca[1])] : null;
    this.espera = num(o.es, -1);
    this.registrar();
  }
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function juntarY(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;
}

/** Instala las salas equipadas después de la cava, la autonomía y las obras grandes. */
export function installSalas(sim: Sim, st: SystemsState, pf: PathFinder): Salas {
  const sa = new Salas(sim, st, pf);
  modules.set(sim, sa);
  const blob = sim.restoreBlobs?.[SALAS_BLOB];
  if (blob) {
    sa.restore(blob);
    delete sim.restoreBlobs![SALAS_BLOB];
  }
  const ob = obrasOf(sim);
  if (ob) {
    ob.salaHook = (pos) => sa.geoDe(pos);
    ob.confortHook = (tiles, texto) => sa.confortDe(tiles, texto);
    ob.columnaHook = (i) => construirOf(sim)?.esColumna(i) ?? false;
  }
  const cv = cavaOf(sim);
  if (cv) {
    cv.comioHook = (a, s) => sa.comio(a, s);
    cv.salaInfoHook = (s) => sa.tarjeta(s);
  }
  const au = autonomiaOf(sim);
  if (au) {
    au.salasHoja = { fila: () => sa.fila(), casillas: () => sa.casillas(), parar: (on) => sa.pararFila(on) };
    if (au.paradas.has("equipar")) sa.pararFila(true);
  }
  const vi = vistaOf(sim);
  if (vi) {
    const prevM = vi.mudarHook;
    vi.mudarHook = (o) => (o.t === OBJ_SALA ? sa.mudar(o) : (prevM?.(o) ?? -1));
    const prevV = vi.movidoHook;
    vi.movidoHook = (o, desde) => {
      sa.movido(o, desde);
      prevV?.(o, desde);
    };
    const prevT = vi.tarjetaExtraHook;
    vi.tarjetaExtraHook = (o) => sa.tarjetaObj(o) ?? prevT?.(o) ?? null;
  }
  st.jobs.custom[JOB_TALLAR_PIEZA] = {
    ticks: 360,
    time: (t) => {
      const ta = sa.tareas.find((x) => x.k === 0 && x.t === t);
      const s = ta ? cavaOf(sim)?.salas.find((x) => x.id === ta.sala) : undefined;
      return (s && ta ? EQUIPO[s.t]?.find((d) => d.f === ta.f)?.ticks : undefined) ?? 360;
    },
    complete: (_id, t, a) => sa.tallado(t, a),
    label: (w) => SALAS.labelTallar(w),
  };
  st.jobs.custom[JOB_PONER_PIEZA] = { ticks: PONER_TICKS, complete: (_id, t, a) => sa.puesto_(t, a), label: (w) => SALAS.labelLlevar(w) };
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") sa.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "salas", period: SALAS_PERIODO, offset: 23, run: () => sa.pasar() });
  sim.addSystem({ name: "salas-dia", period: TICKS_PER_DAY, offset: 611, run: () => sa.podar() });
  return sa;
}
