/**
 * La enfermería, tramo E1 (2026-12-24; "Enfermería y zonas" en docs/diseno.md, reglas E1, E2, E3, E5, E6 y E10; fichas
 * E-V1, E-V2, E-V7 y E-V9; cimientos 7, 13, 16, 17, 19 y 21). David: "Quiero que puedan morir, pero para eso tenemos
 * que desarrollar todo el tema de enfermería". Este tramo NO mata a nadie de nuevo: `desenlace` sigue sin matar (la
 * muerte por herida de muerte es E3); lo que cambia es que la atención baja el riesgo de las heridas de siempre.
 *
 *  - ATENDER (`JOB_ATENDER`, medicina): por cada herido que lo necesita, en el orden del triage (triage.ts), el mejor
 *    curandero libre va hasta él y lo atiende. La calidad sale de causas que se leen (atencion.ts, `sumarAtencion`).
 *  - LLEVAR (`JOB_LLEVAR`): si hay una cama de curar libre, alguien (primero la familia) va a buscar al herido grave y
 *    lo acompaña hasta ella; ahí se atiende mejor y duerme ahí hasta sanar.
 *  - EL RINCÓN Y LA CAMA (`JOB_ARMAR_CURA`, construcción): ante la primera herida grave, si alguien sabe algo de curar
 *    o se sabe la Hierba de la herida, la colonia pide el rincón del curandero (`OBJ_CURA`) y una cama de curar por cada
 *    15 enanos (mínimo una) en la zona de curar del plano (`Zona.Curar`), con fantasma y causa; se deshacen con Quitar,
 *    Mover, No aquí y Así no (orden "enfermeria"). El cuarto donde quedan se deduce (`CuartoFn.Curar`, obras.ts).
 *  - LOS DOS MOMENTOS DE LAS HERIDAS (agregado al final de events/heridas.ts): la atención puede dejar limpia una
 *    herida que se habría complicado, y la atención de la fiebre baja su riesgo (nunca lo sube).
 *  - LA FICHA DE SALUD (`ficha(p)`) y `Snapshot.enfermeria` (`vista()`), y "Primero a {n}" (orden "enfermeria").
 *
 * Determinismo: azar solo del flujo "enfermeria" (la suerte chica de cada atención); personas en el orden del mapa de
 * heridas. SIN HERIDAS NO HAY NADA: el bloque "enfermeria" (JSON, FORMAT 1) y el flujo nacen con la primera herida
 * atendible, así que una partida sin heridas tiene el `stateHash` de antes. Sin instalar (`{ enfermeria: false }`),
 * todo es lo de antes. Costo (cimiento 7): una pasada cada 50 ticks sobre la lista de heridos (vacía, una lectura), a lo
 * sumo DESPACHOS caminos A* por pasada; la búsqueda de sitio, una vez por día y solo con un pedido que poner.
 */
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { Mark, Tile } from "../map";
import type { PathFinder } from "../path";
import type { SystemsState } from "../systems/state";
import { People } from "../people";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { eventsOf } from "../events";
import { ponerHeridasEnfermeria, ponerEnfermar } from "../events/heridas";
import { exteriorOf } from "../exterior";
import { caravanasOf } from "../comercio/caravana";
import { cancelJob, releaseJob } from "../systems/jobs";
import { refreshSpeed } from "../systems/control";
import { JOB_ATENDER, JOB_LLEVAR, JOB_ARMAR_CURA, SKILL_MEDICINA, NUM_SKILLS } from "../systems/worktypes";
import { FATIGUE_SLEEP, HUNGER_EAT, HEARTH_RADIUS } from "../systems/tuning";
import { obrasOf } from "../systems/obras";
import { vistaOf, OBJ_CURA, OBJ_TUMBA, OBJ_PIEDRA, OBJ_TINA, type Objeto } from "../systems/vista";
import { stoneAgeOf } from "../systems/stoneage";
import { aireOf } from "../systems/aire";
import { planoOf, PARCELA } from "../systems/plano";
import { saberOf } from "../saber";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { Zona } from "../../content/plano";
import { Autonomia } from "../../content/obras";
import { ZONAS_NULA, type ZonasApi } from "../zonas/api";
import { zonasOf } from "../zonas";
import {
  ENFERMERIA_BLOB,
  FLUJO_ENFERMERIA,
  gradoDe,
  riesgoComplica,
  riesgoFiebre,
  type Atencion,
  type EnfermeriaHook,
  type EnfermeriaView,
  type HeridoVista,
  type CuartoCurarVista,
  type TramoTriage,
  type Desenlace,
} from "./api";
import { atender, lineaAtencion, type Lugar, type Mano, type Tratar } from "./atencion";
import { ordenarFila, type EnFila } from "./triage";
import { ErasE6, instalarErasE6, type GuardadoE6 } from "./eras";
import { Muertes } from "./muerte";
import { Tratamientos, ABRE_DIAGNOSTICO, type Eleccion } from "./tratar";
import { Males, type GuardadoE4 } from "./males";
import type { Injury } from "../events/state";
import type { ClaseHerida } from "./api";
import * as T from "../../content/enfermeria";

const DIA = TICKS_PER_DAY;
const HORA = DIA / 24;
const FORMAT = 1;
/** Periodo de la pasada (una hora de juego) y su desfase: la de cada día cae a la hora 3,6 (tick 180), tras el plano. */
export const ENF_PERIOD = 50;
const ENF_OFFSET = 20;
const DIA_TICK = 180; // (tick + ENF_OFFSET) % ENF_PERIOD === 0
/** Caminos A* que pide como mucho una pasada (despachos) y nodos de cada uno. */
const DESPACHOS = 3;
const NODOS = 6000;
/** Lo que dura cada atención (ticks a velocidad 100 %): leve media hora, fiebre una hora, grave hora y media. */
const TICKS_LEVE = HORA / 2;
const TICKS_FIEBRE = HORA;
const TICKS_GRAVE = Math.round(HORA * 1.5);
const TICKS_LLEVAR = 10;
const TICKS_ARMAR = 200;
/** Plazo de un envío (si no llegó, se suelta y se vuelve a mirar). */
const PLAZO_ENVIO = DIA / 2;
/** Cada cuánto la fiebre pide otra atención (medio día). */
const FIEBRE_OTRA = DIA / 2;
/** Cuánto espera la atención a que el herido llegue a la cama (después se atiende donde esté). */
const ESPERA_CAMA = DIA / 4;
/** Experiencia de medicina al terminar una atención (además de la de cada pasada trabajando). */
const XP_ATENCION = 60;
/** Una cama de curar por cada tantos enanos (mínimo una). */
const ENANOS_POR_CAMA = 15;
/** La enfermería temprana: desde qué día, con cuántos colonos y cuánta comida por cabeza; y el día en que no espera las camas. */
export const TEMPRANO_DIA = 3, TEMPRANO_MIN = 3, TEMPRANO_COMIDA = 4, TEMPRANO_TARDE = 8;
/** Radio de búsqueda del sitio (Chebyshev) alrededor del ancla, y de la cama alrededor del rincón. */
const RADIO_SITIO = 6;
const RADIO_CAMA = 4;
/** Distancias del cuarto de curar (regla E2): agua a 6 casillas, sin tumbas a 8. */
const AGUA_R = 6;
const TUMBA_R = 8;
/** Manchas de la manta: limpia hasta 1, se ve muy sucia en 3. */
const MANCHA_MAX = 3;
const MANCHA_LIMPIA = 1;

const K_RINCON = 0,
  K_CAMA = 1;
const ASINO_RINCON = 1,
  ASINO_CAMA = 2;

const IDX_HIERBA = DESCUBRIMIENTOS.findIndex((d) => d.id === "hierba_herida");

/** Lo que la enfermería recuerda de la herida activa de una persona. */
interface Rec {
  /** Tick en que se vio la herida. */
  d: number;
  /** La última atención de esta herida. */
  a: Atencion | null;
  /** Tick de la última atención (−1 nadie) y puntos de la mejor atención con fiebre (−1 nadie). */
  ta: number;
  qf: number;
  /** La tirada de complicarse que la habría complicado: [tirada, %, reabierta] (null si no se complicaba). */
  cr: [number, number, number] | null;
  /** Cama de curar que ocupa (su casilla) o −1, y desde cuándo va hacia ella. */
  cama: number;
  lt: number;
}

/** Un envío en curso: atender (0) o llevar (1) a la persona `p`, por el colono `a`, con el trabajo en la casilla `t`. */
interface Envio {
  k: number;
  p: number;
  a: number;
  t: number;
  hasta: number;
}

/** Lo que se pidió armar: rincón (0) o cama (1), en `pos`, por `quien`, porque `herido` se hirió. */
interface Pedido {
  k: number;
  pos: number;
  quien: number;
  herido: number;
  dia: number;
  /** Espera el sí del jugador ("Preguntan todo" o "Así no"). */
  pide: boolean;
}

/** Una cama de curar hecha. */
interface Cama {
  pos: number;
  mancha: number;
  autor: number;
  ocupa: number;
}

interface Saved {
  v: number;
  rec: [number, number, Atencion | null, number, number, [number, number, number] | null, number, number][];
  env: number[][];
  ped: [number, number, number, number, number, number][];
  camas: number[][];
  rincon: number;
  primero: number;
  quiere: number;
  vetos: number[];
  asino: number;
  noAntes: [number, number];
  dichos: number;
  /** E3 (muerte.ts): heridas de muerte abiertas [persona, t0, hasta, de, propio, antes quien, antes a quién]. */
  m?: unknown[];
  /** E2 (tratar.ts): opcional; un bloque sin él empieza de cero. */
  e2?: import("./tratar").GuardadoE2;
  /** E4 (males.ts): los enfermos, lo inmune y los brotes; solo si hubo un mal (sin él, el bloque es el de antes). */
  e4?: GuardadoE4;
  /** E6 (eras.ts): lo que la medicina gana con las eras; solo si hay algo (sin ello, el bloque es el de antes). */
  e6?: GuardadoE6;
}

const modules = new WeakMap<Sim, Enfermeria>();
export function enfermeriaOf(sim: Sim): Enfermeria | undefined {
  return modules.get(sim);
}

const primerNombre = (sim: Sim, p: number) => (p >= 0 ? (sim.names[p] ?? "Alguien") : "Alguien").split(" ")[0];
const fmt = (s: string, v: Record<string, string>) => s.replace(/\{(\w)\}/g, (_, k: string) => v[k] ?? "");

export class Enfermeria {
  /** ¿Ya hubo una herida atendible? (desde entonces el bloque se guarda). */
  act = false;
  /** ¿Hubo una herida grave? (la colonia quiere dónde curar: zona del plano, rincón y cama). */
  quiere = false;
  /**
   * La enfermería temprana (David, 2026-12-24: "No los veo construyendo enfermería tampoco"; dijo que sí a "que dejen
   * lista una enfermería básica antes del primer herido"): la colonia la quiso antes de la primera herida grave, en
   * cuanto tuvo techo y comida (`listaTemprano`). Entonces pide el rincón y la cama aunque nadie sepa curar.
   */
  temprano = false;
  rec = new Map<number, Rec>();
  env: Envio[] = [];
  ped: Pedido[] = [];
  camas: Cama[] = [];
  /** Quién armó el rincón (persona) o −1. */
  rinconAutor = -1;
  /** "Primero a {n}" (persona) o −1. */
  primero = -1;
  vetos = new Set<number>();
  asino = 0;
  /** Tick desde el que se vuelve a pedir cada cosa (tras Quitar: un año). */
  noAntes: [number, number] = [0, 0];
  /** Bits de lo ya dicho una vez (sin lugar). */
  dichos = 0;
  version = 0;
  /** Las zonas del jugador (`zonasOf(sim)` de Z1, al instalar); sin ellas, todo deducido. */
  zonas: ZonasApi = ZONAS_NULA;
  /** E2 (tratar.ts): clases de herida, tratamientos, pilas de musgo y tablillas, secuelas y muletas. */
  readonly e2: Tratamientos = new Tratamientos(this);
  /** La costura con E2: qué tratamiento hace quien atiende (E2 por defecto; `TRATAR_E1` es lo de antes). */
  tratar: Tratar = (q, clase, conHierba, lugar) => this.e6.tratar(q, clase, this.e2.tratar(q, clase, conHierba, lugar));
  /** E6 (eras.ts): cuchillo limpio y la carta de cortar, la sangría y su desmentida, prótesis, casa de curar y libro. */
  readonly e6: ErasE6 = new ErasE6(this);
  readonly hook: EnfermeriaHook;
  /** E3 (muerte.ts): el desenlace de la herida de muerte, su tramo del triage, desangrarse y la causa que se lee. */
  readonly muerte: Muertes;
  /** E4 (males.ts): las enfermedades, el contagio por cuarto y aislar. */
  readonly males: Males;
  private registrado = false;
  private camaEn = new Map<number, Cama>();
  /** E5: quién lleva a cada herido a la cama de curar (persona → agente). Solo para la vista 3D: no se guarda ni entra al hash. */
  lleva = new Map<number, number>();

  constructor(
    readonly sim: Sim,
    readonly st: SystemsState,
    readonly pf: PathFinder,
  ) {
    const self = this;
    this.muerte = new Muertes(sim, {
      rec: (p) => self.rec.get(p),
      agente: (p) => self.agentOf(p),
      sabenCurar: () => self.sabenCurar(),
      hayCama: () => self.camas.length > 0,
      activar: (p) => {
        self.activar();
        self.recDe(p);
      },
    });
    this.males = new Males({
      sim,
      st,
      pf,
      muerte: this.muerte,
      e2: this.e2,
      agente: (p) => self.agentOf(p),
      lugarEn: (i) => self.lugarEn(i),
      activar: () => self.activar(),
      cambio: () => void self.version++,
      conHierba: () => self.conHierba(),
      camas: () => self.camas,
      atiende: (p) => {
        const e = self.env.find((x) => x.k === 2 && x.p === p);
        return e ? sim.agents.nameId[e.a] : -1;
      },
    });
    this.hook = {
      enfermar: (p, mal, causa) => self.males.enfermar(p, mal, causa),
      atencion: (p) => self.rec.get(p)?.a ?? null,
      desenlace: (p, de, h, propuesta, acompanan, enLance) => self.muerte.desenlace(p, de, h, propuesta, acompanan, enLance),
      secuelaDe: (p, propuesta) => self.e2.secuelaDe(p, propuesta),
      deMuerte: (p, de, hasta) => self.muerte.deMuerte(p, de, hasta),
    };
  }

  // ---------------------------------------------------------------- lectura

  private get ctx() {
    return eventsOf(this.sim)?.ctx;
  }
  private get people(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }
  private agentOf(p: number): number {
    const ag = this.sim.agents;
    const a = this.people?.agentOf[p] ?? -1;
    return a >= 0 && a < ag.count && ag.nameId[a] === p && ag.activity[a] !== Activity.Dead ? a : -1;
  }
  esCama(i: number): boolean {
    return this.camaEn.has(i);
  }
  private rehacerCamas(): void {
    this.camaEn.clear();
    for (const c of this.camas) this.camaEn.set(c.pos, c);
  }

  /** La última atención de la herida activa de `p`, o null. */
  atencion(p: number): Atencion | null {
    return this.rec.get(p)?.a ?? null;
  }

  /** Lo que tiene el lugar de la casilla `i` (regla E2), para la atención y la tarjeta del cuarto. */
  lugarEn(i: number): Lugar {
    const sim = this.sim;
    const m = sim.map;
    const c = this.camaEn.get(i);
    const tiles = obrasOf(sim)?.cuartoCerrado(i) ?? null;
    const z = m.zOf(i),
      x = m.xOf(i),
      y = m.yOf(i);
    // Agua: el cubo del rincón en el mismo cuarto (o a 3), o agua a 6 casillas en el nivel.
    let agua = false;
    const rin = vistaOf(sim)?.objeto(OBJ_CURA);
    if (rin && m.zOf(rin.pos) === z && (Math.max(Math.abs(m.xOf(rin.pos) - x), Math.abs(m.yOf(rin.pos) - y)) <= 3 || (tiles && tiles.includes(rin.pos)))) agua = true;
    if (!agua) agua = this.aguaCerca(i, AGUA_R);
    const luz = this.luzEn(i, tiles);
    const limpio = !!tiles && !this.sucio(i);
    return { cama: !!c, limpia: !!c && c.mancha <= MANCHA_LIMPIA, agua, luz, limpio };
  }

  private aguaCerca(i: number, r: number): boolean {
    const m = this.sim.map;
    const z = m.zOf(i),
      x = m.xOf(i),
      y = m.yOf(i);
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) if (m.inBounds(x + dx, y + dy, z) && m.tiles[m.idx(x + dx, y + dy, z)] === Tile.Water) return true;
    return false;
  }

  private luzEn(i: number, tiles: Int32Array | null): boolean {
    // Salas equipadas, parte 2: la lámpara del cuarto de curar cuenta como luz.
    if (tiles && this.luzHook?.(tiles)) return true;
    const sa = stoneAgeOf(this.sim);
    if (!sa) return false;
    const m = this.sim.map;
    const z = m.zOf(i);
    for (let h = 0; h < sa.hearthPos.length; h++) {
      if (sa.hearthFuel[h] <= 0 || m.zOf(sa.hearthPos[h]) !== z) continue;
      const hp = sa.hearthPos[h];
      if (Math.max(Math.abs(m.xOf(hp) - m.xOf(i)), Math.abs(m.yOf(hp) - m.yOf(i))) <= HEARTH_RADIUS) return true;
      if (tiles && tiles.includes(hp)) return true;
    }
    return false;
  }

  /** ¿Humo en el cuarto, una tumba a 8 casillas o la tina de curtir cerca? */
  private sucio(i: number): boolean {
    const sim = this.sim;
    if ((aireOf(sim)?.humoEn(i) ?? 0) > 0) return true;
    const vi = vistaOf(sim);
    if (!vi) return false;
    const m = sim.map;
    const z = m.zOf(i),
      x = m.xOf(i),
      y = m.yOf(i);
    for (const o of vi.objs) {
      if (o.t !== OBJ_TUMBA && o.t !== OBJ_PIEDRA && o.t !== OBJ_TINA) continue;
      if (m.zOf(o.pos) !== z) continue;
      if (Math.max(Math.abs(m.xOf(o.pos) - x), Math.abs(m.yOf(o.pos) - y)) <= TUMBA_R) return true;
    }
    return false;
  }

  private conHierba(): boolean {
    return this.sim.saber?.unlocked("curar") === true;
  }

  /** ¿Alguien de la colonia sabe algo de curar (medicina ≥ 1) o se sabe la Hierba de la herida? (regla E3) */
  private sabenCurar(): boolean {
    if (this.conHierba()) return true;
    const people = this.people;
    if (!people) return false;
    const ag = this.sim.agents;
    ag.tierLists();
    for (let q = 0; q < ag.n0Count; q++) {
      const a = ag.n0[q];
      if (ag.activity[a] !== Activity.Dead && people.skillLevel(ag.nameId[a], SKILL_MEDICINA) >= 1) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- el gancho de las heridas (heridas.ts)

  complicaria(p: number, roll: number, pct: number, reopened: boolean): void {
    this.activar();
    const r = this.recDe(p);
    r.cr = [roll, pct, reopened ? 1 : 0];
  }

  seComplica(p: number): boolean {
    const r = this.rec.get(p);
    if (!r || !r.cr) return true;
    const [roll, pct, re] = r.cr;
    r.cr = null;
    if (re || !r.a) return true;
    return roll < riesgoComplica(this.e2.pctAlMirar(p, pct), r.a.puntos);
  }

  /** E2: la clase de la herida recién hecha (heridas.ts, `anotarHerida`). */
  anotar(p: number, inj: Injury, grave: boolean, nueva: boolean, clase: ClaseHerida | undefined, origen: string): void {
    this.e2.anotar(p, inj, grave, nueva, clase, origen);
  }
  /** E2: la mordida se complica el doble. */
  pctComplica(p: number, pct: number): number {
    return this.e2.pctComplica(p, pct);
  }
  /** Caos en tres: la Hierba de la herida resta en proporción (solo Desquiciado). */
  hierbaEnProporcion(): boolean {
    return this.muerte.dif().hierbaEnProporcion;
  }

  riesgoFiebre(p: number, hearth: boolean, elder: boolean): number {
    const r = this.rec.get(p);
    const q = r && r.qf >= 0 ? r.qf : 0;
    const dur = this.ctx?.dureza.id;
    const piso = dur === "leyenda" || dur === "polvo_y_ceniza" ? 20 : 10;
    // La hoguera y la hierba siguen contando; la atención de la fiebre reemplaza al "curandero en algún lado".
    const base = riesgoFiebre(q, elder, piso) - (hearth ? 15 : 0) - (this.conHierba() ? 5 : 0);
    return Math.max(piso, base);
  }

  sanoLimpia(p: number): string {
    const a = this.rec.get(p)?.a;
    const n = this.sim.names[p] ?? "Alguien";
    return a ? T.DICE.limpia(n, primerNombre(this.sim, a.quien)) : T.DICE.limpiaSola(n);
  }

  lineaFiebre(p: number): string {
    const e = this.env.find((x) => x.k === 0 && x.p === p);
    if (e) return T.FIEBRE_LINEA.atiende(primerNombre(this.sim, this.sim.agents.nameId[e.a]));
    const a = this.rec.get(p)?.a;
    if (a) return T.FIEBRE_LINEA.atendida(primerNombre(this.sim, a.quien), T.GRADO_NOMBRE[a.grado]);
    return T.FIEBRE_LINEA.nadie;
  }

  faltoMuerte(p: number): string[] {
    const r = this.rec.get(p);
    if (!r || r.qf < 0 || !r.a) return this.sabenCurar() ? [T.FALTO_MUERTE.nadie] : [];
    return [T.FALTO_MUERTE.torpe(primerNombre(this.sim, r.a.quien), T.GRADO_NOMBRE[r.a.grado], r.a.falto)];
  }

  /** E3: la muerte por fiebre, con la misma frase que la herida de muerte (muerte.ts). */
  porqueFiebre(p: number, origen: string, sinHoguera: boolean, anciano: boolean): string {
    return this.muerte.porqueFiebre(p, origen, sinHoguera, anciano, this.rec.get(p)?.qf ?? -1);
  }

  /** E1 (lo de antes, sin matar): dice qué se hizo, con cláusulas verdaderas. El gancho usa el de E3 (`muerte`). */
  desenlace(p: number, de: string, propuesta?: string): Desenlace {
    const causa: string[] = [];
    if (de) causa.push(fmt(T.CARTA_MUERTE.hirio, { d: de }));
    const a = this.rec.get(p)?.a;
    if (a) {
      causa.push(fmt(T.CARTA_MUERTE.hizo, { c: primerNombre(this.sim, a.quien), h: a.hecho.join(" y ") }));
      if (a.falto) causa.push(fmt(T.CARTA_MUERTE.falto, { x: a.falto }));
    } else causa.push(T.CARTA_MUERTE.nadie);
    return { muere: false, secuela: propuesta ?? null, causa };
  }

  // ---------------------------------------------------------------- estado

  /** La primera herida atendible: desde aquí el bloque entra en la partida. */
  activar(): void {
    if (this.act) return;
    this.act = true;
    this.registrar();
    this.version++;
  }
  /** Los bloques que ya estaban al instalar: el nuestro va justo después (el archivo guardado lista los bloques en el
   *  orden del mapa; así es el mismo si el bloque nació a mitad de partida o al cargar, y guardar y seguir da el mismo
   *  archivo byte a byte). */
  antes: ReadonlySet<string> = new Set();
  private registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    const hooks = this.sim.saveHooks;
    const todos = [...hooks];
    hooks.clear();
    for (const [k, f] of todos) if (this.antes.has(k)) hooks.set(k, f);
    hooks.set(ENFERMERIA_BLOB, () => this.serialize());
    for (const [k, f] of todos) if (!this.antes.has(k)) hooks.set(k, f);
  }
  private recDe(p: number): Rec {
    let r = this.rec.get(p);
    if (!r) {
      r = { d: this.sim.tick, a: null, ta: -1, qf: -1, cr: null, cama: -1, lt: -1 };
      this.rec.set(p, r);
    }
    return r;
  }

  // ---------------------------------------------------------------- la pasada (cada hora)

  pasada(): void {
    const sim = this.sim;
    const ev = eventsOf(sim);
    if (!ev) return;
    const inj = ev.state.injuries;
    // E4: los detonantes del lugar y el contagio, una vez por día (sin estado si nadie enferma).
    if ((sim.tick % DIA) === DIA_TICK) {
      this.males.delDia();
      // La enfermería temprana: con camas para todos y comida guardada, la colonia la quiere antes del primer herido.
      if (!this.quiere && this.listaTemprano()) {
        this.quiere = this.temprano = true;
        this.activar();
        sim.say(T.DICE.temprano);
      }
    }
    if (!this.act && inj.size === 0) return;
    const now = sim.tick;
    const ag = sim.agents;
    // 1. Los heridos de hoy.
    for (const [p, i] of inj) {
      if (i.u <= now) continue;
      const a = this.agentOf(p);
      if (a < 0 || ag.tier[a] !== Tier.Detailed) continue;
      this.activar();
      const rr = this.recDe(p);
      this.e2.ver(p, i, rr.d);
      if (i.g >= 1 && !this.quiere) {
        this.quiere = true;
        this.version++;
      }
    }
    if (!this.act) return;
    // E2: lo que sanó deja (o no) su secuela según cómo se trató.
    this.e2.pasada();
    // Lo que sanó o murió se suelta.
    for (const [p, r] of this.rec) {
      const i = inj.get(p);
      if (i && i.u > now && this.agentOf(p) >= 0) continue;
      if (r.cama >= 0) {
        const c = this.camaEn.get(r.cama);
        if (c && c.ocupa === p) c.ocupa = -1;
      }
      this.rec.delete(p);
      this.lleva.delete(p);
      if (this.primero === p) this.primero = -1;
      this.version++;
    }
    this.muerte.pasada();
    this.males.pasada(); // E4: los dos momentos de cada mal y el aislado
    this.e6.pasada(); // E6: la carta de cortar y la cuenta de los sangrados
    this.validarEnvios();
    this.validarPedidos();
    if ((now % DIA) === DIA_TICK) this.delDia();
    this.despachar();
  }

  private soltar(e: Envio): void {
    const st = this.st;
    const id = st.jobs.jobAt[e.t];
    if (id >= 0 && st.jobs.kind[id] === (e.k === 1 ? JOB_LLEVAR : JOB_ATENDER)) cancelJob(this.sim, st, id);
    const k = this.env.indexOf(e);
    if (k >= 0) this.env.splice(k, 1);
    this.version++;
  }

  private validarEnvios(): void {
    const sim = this.sim;
    const st = this.st;
    const ag = sim.agents;
    for (const e of this.env.slice()) {
      const id = st.jobs.jobAt[e.t];
      const vivo = id >= 0 && st.jobs.kind[id] === (e.k === 1 ? JOB_LLEVAR : JOB_ATENDER) && st.jobs.claim[id] === e.a && ag.job[e.a] === id;
      const h = this.agentOf(e.p);
      const movido = h < 0 || (ag.pos[h] !== e.t && ag.progress[e.a] === 0);
      const sigue = e.k === 2 ? this.males.e.has(e.p) : this.rec.has(e.p);
      if (!vivo || movido || sim.tick > e.hasta || !sigue) this.soltar(e);
    }
  }

  private despachar(): void {
    const sim = this.sim;
    const ev = eventsOf(sim);
    const people = this.people;
    if (!ev || !people || (this.rec.size === 0 && this.males.e.size === 0)) return;
    const inj = ev.state.injuries;
    const now = sim.tick;
    const ag = sim.agents;
    const fila = this.fila();
    let caminos = 0;
    for (const f of fila) {
      if (caminos >= DESPACHOS) break;
      const p = f.persona;
      if (f.mal) {
        // E4: cuidar un mal (envío k = 2).
        const h = this.agentOf(p);
        if (h < 0 || this.env.some((e) => e.p === p)) continue;
        caminos++;
        this.enviarAtender(p, h, f.tramo, 2);
        continue;
      }
      const i = inj.get(p)!;
      const r = this.rec.get(p)!;
      const h = this.agentOf(p);
      if (h < 0 || this.env.some((e) => e.p === p)) continue;
      // Llevarlo a la cama de curar primero (si hay una libre y no está en ella). El corte grave que nadie apretó se
      // aprieta donde cayó antes de cargarlo (si no, en caótico se desangra en el camino; con la enfermería temprana la
      // cama ya está antes del primer herido).
      const apretar = i.k === "corte" && !r.a;
      if (i.g >= 1 && f.tramo !== "muerte" && !apretar) {
        if (r.cama >= 0 && ag.pos[h] !== r.cama && now - r.lt < ESPERA_CAMA) continue; // va camino a la cama
        if (r.cama < 0 && r.lt < 0) {
          const c = this.camaLibre(ag.pos[h]);
          if (c) {
            r.lt = now; // se intenta una vez por herida
            caminos++;
            if (this.enviarLlevar(p, h, c)) continue;
          }
        }
        // Ya atendido donde cayó: solo se lo vuelve a atender en la cama de curar.
        if (r.a && !(r.cama >= 0 && ag.pos[h] === r.cama)) continue;
      }
      caminos++;
      this.enviarAtender(p, h, f.tramo);
    }
  }

  /** La cola del triage (el nombre del contrato de la tabla de tramos). */
  cola(): EnFila[] {
    return this.fila();
  }

  /** ¿Atendido donde cayó y falta llevarlo a una cama de curar libre, o ya llegó y falta atenderlo ahí? */
  private aLaCama(p: number, r: Rec): boolean {
    if (r.cama >= 0) return r.ta < r.lt && this.sim.agents.pos[this.agentOf(p)] === r.cama;
    return r.lt < 0 && this.camas.some((c) => c.ocupa < 0);
  }

  /** La fila del triage: quién espera atención, ya ordenada (regla E10). */
  fila(): EnFila[] {
    const sim = this.sim;
    const ev = eventsOf(sim);
    if (!ev) return [];
    const inj = ev.state.injuries;
    const now = sim.tick;
    const people = this.people;
    const sab = saberOf(sim);
    const riesgo = sab ? sab.atRisk() : [];
    const out: EnFila[] = [];
    let orden = 0;
    for (const [p, i] of inj) {
      const r = this.rec.get(p);
      if (!r || i.u <= now) continue;
      let tramo: TramoTriage | null = null;
      const hm = this.muerte.horasDeMuerte(p);
      if (i.g >= 2 || hm >= 0) tramo = "muerte";
      else if (i.f !== undefined && (r.qf < 0 || now - r.ta >= FIEBRE_OTRA)) tramo = "fiebre";
      else if (i.g === 1 && (!r.a || this.aLaCama(p, r))) tramo = "grave";
      else if (i.g === 0 && !r.a) tramo = "leve";
      if (!tramo) continue;
      let unico = false;
      if (sab && riesgo.length)
        for (const id of riesgo) {
          const d = DESCUBRIMIENTOS.findIndex((x) => x.id === id);
          if (d >= 0 && sab.knows(p, d)) unico = true;
        }
      out.push({ persona: p, tramo, horas: tramo === "muerte" ? hm : -1, nino: (people?.lifeStage?.(p) ?? 1) === 0, saberUnico: unico, orden: orden++, primero: this.primero === p });
    }
    // E4: los enfermos que esperan cuidado (el agravado sin atender hoy, como la fiebre; el que tiene síntomas, como leve).
    if (this.males.e.size)
      for (const p of this.males.e.keys()) {
        if (out.some((f) => f.persona === p)) continue;
        const tramo = this.males.tramo(p);
        if (!tramo) continue;
        out.push({ persona: p, tramo, horas: -1, nino: (people?.lifeStage?.(p) ?? 1) === 0, saberUnico: false, orden: orden++, primero: this.primero === p, mal: true });
      }
    return ordenarFila(out);
  }

  /** ¿Quién puede ir a atender (o a llevar)? El mejor libre; −1 si nadie. `leve`: solo quien sabe algo y está ocioso. */
  private quienVa(p: number, desde: number, medico: boolean, soloOcioso: boolean, familia: number[]): number {
    const sim = this.sim;
    const ag = sim.agents;
    const st = this.st;
    const ctx = this.ctx;
    const people = this.people!;
    const m = sim.map;
    ag.tierLists();
    let best = -1,
      bs = -(1 << 30);
    for (let q = 0; q < ag.n0Count; q++) {
      const a = ag.n0[q];
      const pid = ag.nameId[a];
      if (pid === p) continue;
      const act = ag.activity[a];
      if (act === Activity.Dead || act === Activity.Sleeping || act === Activity.Eating) continue;
      if (a < st.extra.capacity && st.extra.drafted[a] === 1) continue;
      if (ag.fatigue[a] >= FATIGUE_SLEEP) continue;
      if (people.inBreak(pid) || people.resting?.(pid) || ctx?.injured(pid)) continue;
      if ((people.lifeStage?.(pid) ?? 1) === 0) continue;
      if (medico && (st.extra.prio[a * NUM_SKILLS + SKILL_MEDICINA] === 0 || (people.canWork && !people.canWork(pid, SKILL_MEDICINA)))) continue;
      if (this.env.some((e) => e.a === a)) continue;
      const ocioso = ag.job[a] < 0 && !st.extra.hasPath(a);
      if (soloOcioso && !ocioso) continue;
      // Quien está con otro trabajo de la enfermería no se lo deja.
      const jid = ag.job[a];
      if (jid >= 0 && (st.jobs.kind[jid] === JOB_ATENDER || st.jobs.kind[jid] === JOB_LLEVAR)) continue;
      const med = people.skillLevel(pid, SKILL_MEDICINA);
      if (soloOcioso && medico && med < 1) continue;
      const dz = Math.abs(m.zOf(ag.pos[a]) - m.zOf(desde));
      const d = Math.max(Math.abs(m.xOf(ag.pos[a]) - m.xOf(desde)), Math.abs(m.yOf(ag.pos[a]) - m.yOf(desde))) + dz * 8;
      const s = (medico ? med * 1000 : familia.includes(pid) ? 1000 : 0) + (ocioso ? 50 : 0) - d;
      if (s > bs) (bs = s), (best = a);
    }
    return best;
  }

  /** Una vecina caminable de `t` desde la que `a` llega (o −1). */
  private acceso(a: number, t: number): number {
    const m = this.sim.map;
    const W = m.w;
    const x = m.xOf(t),
      y = m.yOf(t);
    const cand = [x > 0 ? t - 1 : -1, x < W - 1 ? t + 1 : -1, y > 0 ? t - W : -1, y < m.h - 1 ? t + W : -1];
    const from = this.sim.agents.pos[a];
    for (const c of cand) if (c >= 0 && m.walkable(c) && (c === from || this.pf.reachable(from, c))) return c;
    return -1;
  }

  /** Manda al colono `a` a trabajar el trabajo `kind` en `t` (lo suelta de lo que hacía). ¿Salió? */
  private mandar(a: number, t: number, kind: number): boolean {
    const sim = this.sim;
    const st = this.st;
    const ag = sim.agents;
    if (st.jobs.jobAt[t] >= 0) return false;
    const acc = this.acceso(a, t);
    if (acc < 0) return false;
    const path = acc === ag.pos[a] ? new Int32Array(0) : this.pf.path(ag.pos[a], acc, NODOS);
    if (!path) return false;
    if (ag.job[a] >= 0) releaseJob(sim, st, a);
    st.extra.clearPath(a);
    const id = st.jobs.create(t, kind);
    st.jobs.setClaim(id, a);
    ag.job[a] = id;
    ag.progress[a] = 0;
    st.extra.setPath(a, path, acc);
    ag.activity[a] = path.length ? Activity.Walking : Activity.Idle;
    refreshSpeed(sim, st, a);
    return true;
  }

  private enviarAtender(p: number, h: number, tramo: TramoTriage, k = 0): boolean {
    const t = this.sim.agents.pos[h];
    const a = this.quienVa(p, t, true, tramo === "leve", []);
    if (a < 0 || !this.mandar(a, t, JOB_ATENDER)) return false;
    this.env.push({ k, p, a, t, hasta: this.sim.tick + PLAZO_ENVIO });
    this.version++;
    return true;
  }

  private familia(p: number): number[] {
    const pp = this.people;
    if (!pp) return [];
    const out: number[] = [];
    const par = pp.livingPartner(p);
    if (par >= 0) out.push(par);
    if (pp.mother[p] >= 0) out.push(pp.mother[p]);
    if (pp.father[p] >= 0) out.push(pp.father[p]);
    for (const c of pp.childrenOf(p)) out.push(c);
    return out;
  }

  private enviarLlevar(p: number, h: number, c: Cama): boolean {
    const t = this.sim.agents.pos[h];
    if (!this.pf.reachable(t, c.pos)) return false;
    const a = this.quienVa(p, t, false, false, this.familia(p));
    if (a < 0 || !this.mandar(a, t, JOB_LLEVAR)) return false;
    this.env.push({ k: 1, p, a, t, hasta: this.sim.tick + PLAZO_ENVIO });
    this.version++;
    return true;
  }

  /** Una cama de curar libre a la que se llega desde `desde` (la más cercana; empates, la primera). */
  private camaLibre(desde: number): Cama | null {
    const m = this.sim.map;
    let best: Cama | null = null,
      bd = 1 << 30;
    for (const c of this.camas) {
      if (c.ocupa >= 0 || !m.walkable(c.pos)) continue;
      const d = Math.max(Math.abs(m.xOf(c.pos) - m.xOf(desde)), Math.abs(m.yOf(c.pos) - m.yOf(desde))) + 8 * Math.abs(m.zOf(c.pos) - m.zOf(desde));
      if (d < bd) (bd = d), (best = c);
    }
    return best;
  }

  // ---------------------------------------------------------------- lo que se termina

  /** Terminó una atención (trabajo en la casilla `t`, hecho por el colono `a`). */
  atendido(t: number, a: number): void {
    const sim = this.sim;
    const ag = sim.agents;
    const ev = eventsOf(sim);
    const people = this.people;
    const e = this.env.find((x) => (x.k === 0 || x.k === 2) && x.t === t && x.a === a);
    if (e) this.env.splice(this.env.indexOf(e), 1);
    if (!ev || !people || !e) return;
    const p = e.p;
    if (e.k === 2) {
      this.males.atendido(p, a, t); // E4: el cuidado de un mal
      if (this.primero === p) this.primero = -1;
      return;
    }
    const i = ev.state.injuries.get(p);
    const r = this.rec.get(p);
    if (!i || !r || i.u <= sim.tick) return;
    const quien = ag.nameId[a];
    const lugar = this.lugarEn(t);
    let animo = 0;
    if (ag.fatigue[a] >= (FATIGUE_SLEEP * 4) / 5) animo -= 5;
    if (ag.hunger[a] >= HUNGER_EAT) animo -= 3;
    if (people.mood(quien) < -30) animo -= 5;
    const mano: Mano = { nombre: primerNombre(sim, quien), medicina: people.skillLevel(quien, SKILL_MEDICINA), animo };
    const trat = this.tratar(quien, i.k ?? null, this.conHierba() && IDX_HIERBA >= 0 && (saberOf(sim)?.knows(quien, IDX_HIERBA) ?? false), lugar);
    const suerte = sim.stream(FLUJO_ENFERMERIA).int(17) - 8;
    const at = atender(quien, Math.floor(sim.tick / DIA) + 1, mano, lugar, trat, suerte);
    r.a = at;
    r.ta = sim.tick;
    if (i.f !== undefined) r.qf = Math.max(r.qf, at.puntos);
    i.q = at.puntos;
    i.t = sim.tick;
    if ("gastaMusgo" in trat) this.e2.aplicar(p, i, at, trat as Eleccion, a);
    this.e6.atendido(p, i, r, at, trat, a); // E6: el jabón, la primera punta sacada y la sangría
    // La sangre ensucia la manta de la cama de curar donde se atendió una grave.
    const c = this.camaEn.get(t);
    if (c && i.g >= 1) c.mancha = Math.min(MANCHA_MAX, c.mancha + 1);
    // Una leve bien atendida sana antes (hasta un cuarto de lo que le quedaba).
    if (i.g === 0) i.u -= Math.floor(((i.u - sim.tick) * at.puntos) / 400);
    people.addXp(quien, SKILL_MEDICINA, XP_ATENCION);
    this.muerte.alAtender(p, quien);
    if (this.primero === p) this.primero = -1;
    sim.say(T.DICE.atendio(mano.nombre, sim.names[p] ?? "alguien", T.GRADO_NOMBRE[at.grado]));
    this.version++;
  }

  /** Llegó a buscar al herido: lo acompaña hasta la cama de curar. */
  llevado(t: number, a: number): void {
    const sim = this.sim;
    const ag = sim.agents;
    const st = this.st;
    const e = this.env.find((x) => x.k === 1 && x.t === t && x.a === a);
    if (e) this.env.splice(this.env.indexOf(e), 1);
    if (!e) return;
    const r = this.rec.get(e.p);
    const h = this.agentOf(e.p);
    if (!r || h < 0) return;
    const c = this.camaLibre(ag.pos[h]);
    if (!c) return;
    const ph = this.pf.path(ag.pos[h], c.pos, NODOS);
    if (!ph) return;
    st.extra.setPath(h, ph, c.pos);
    if (ph.length) ag.activity[h] = Activity.Walking;
    const acc = this.acceso(a, c.pos);
    const pa = acc >= 0 ? this.pf.path(ag.pos[a], acc, NODOS) : null;
    if (pa && pa.length) {
      st.extra.setPath(a, pa, acc);
      ag.activity[a] = Activity.Walking;
    }
    c.ocupa = e.p;
    r.cama = c.pos;
    r.lt = sim.tick;
    this.lleva.set(e.p, a); // E5: quién lo lleva al hombro (solo para la vista; no se guarda)
    sim.say(T.DICE.lleva(primerNombre(sim, ag.nameId[a]), sim.names[e.p] ?? "alguien"));
    this.version++;
  }

  /** Se armó lo pedido en `t`. */
  armado(t: number, a: number): void {
    const sim = this.sim;
    const k = this.ped.findIndex((x) => x.pos === t);
    if (k < 0) return;
    const pd = this.ped[k];
    this.ped.splice(k, 1);
    const quien = sim.agents.nameId[a];
    if (pd.k === K_RINCON) {
      const vi = vistaOf(sim);
      if (!vi || vi.objeto(OBJ_CURA)) return;
      const o = vi.ponerCerca(OBJ_CURA, 0, 0, false, t) ?? vi.ponerCerca(OBJ_CURA, 1, 3, true, t);
      if (!o) return;
      this.rinconAutor = quien;
      sim.say(T.DICE.rincon(primerNombre(sim, quien)));
    } else {
      this.camas.push({ pos: t, mancha: 0, autor: quien, ocupa: -1 });
      this.rehacerCamas();
      sim.say(T.DICE.cama(primerNombre(sim, quien)));
    }
    this.version++;
  }

  // ---------------------------------------------------------------- el sueño del herido en su cama de curar

  /** ¿El colono `a` duerme donde está? (el herido en su cama de curar no se va a su jergón) */
  duermeAqui(a: number): boolean {
    if (!this.act || this.camas.length === 0) return false;
    const p = this.sim.agents.nameId[a];
    const r = this.rec.get(p);
    return !!r && r.cama >= 0;
  }

  // ---------------------------------------------------------------- el rincón y la cama que la colonia pide (E3)

  private validarPedidos(): void {
    const sim = this.sim;
    const st = this.st;
    const m = sim.map;
    for (const pd of this.ped.slice()) {
      const id = st.jobs.jobAt[pd.pos];
      const ok = m.tiles[pd.pos] === Tile.Open && m.marks[pd.pos] === Mark.None && !obrasOf(sim)?.obraAt(pd.pos) && !vistaOf(sim)?.objetoEn(pd.pos);
      if (!ok) {
        if (id >= 0 && st.jobs.kind[id] === JOB_ARMAR_CURA) cancelJob(sim, st, id);
        this.ped.splice(this.ped.indexOf(pd), 1);
        this.version++;
        continue;
      }
      if (!pd.pide && id < 0) st.jobs.create(pd.pos, JOB_ARMAR_CURA);
    }
    // Una cama pisada se pierde (derrumbe, agua, una marca encima).
    for (const c of this.camas.slice()) {
      if (m.tiles[c.pos] === Tile.Open && !pisa(m.marks[c.pos]) && !vistaOf(sim)?.objetoEn(c.pos)) continue;
      this.quitarCama(c);
    }
  }

  private quitarCama(c: Cama): void {
    const k = this.camas.indexOf(c);
    if (k < 0) return;
    this.camas.splice(k, 1);
    for (const r of this.rec.values()) if (r.cama === c.pos) r.cama = -1;
    this.rehacerCamas();
    this.version++;
  }

  /** La pasada del día: lavar las mantas y pedir lo que falta. */
  private delDia(): void {
    const sim = this.sim;
    this.e2.delDia(this.conHierba()); // E2: el musgo que se junta y las muletas
    this.e6.delDia(); // E6: pata de roble, mano de bronce, jabón y el libro
    for (const c of this.camas)
      if (c.mancha > 0 && c.ocupa < 0 && this.aguaCerca(c.pos, AGUA_R)) {
        c.mancha = 0;
        sim.say(T.DICE.lavada);
        this.version++;
      }
    if (!this.quiere || (!this.temprano && !this.sabenCurar())) return;
    const vi = vistaOf(sim);
    if (!vi) return;
    const now = sim.tick;
    const hayRincon = !!vi.objeto(OBJ_CURA) || this.ped.some((x) => x.k === K_RINCON);
    if (!hayRincon && now >= this.noAntes[K_RINCON]) {
      this.pedir(K_RINCON);
      return; // la cama, mañana (junto al rincón)
    }
    const pop = Math.max(1, sim.agents.alive);
    const quieren = Math.max(1, Math.floor(pop / this.e6.enanosPorCama(ENANOS_POR_CAMA)));
    if (hayRincon && now >= this.noAntes[K_CAMA] && this.camas.length + this.ped.filter((x) => x.k === K_CAMA).length < quieren) this.pedir(K_CAMA);
  }

  /**
   * ¿Ya conviene la enfermería temprana? Desde el día `TEMPRANO_DIA`, con al menos `TEMPRANO_MIN` colonos, comida para
   * unos días (`TEMPRANO_COMIDA` raciones por cabeza) y cada colono con su lugar de dormir hecho; o, si las camas no
   * llegan, desde el día `TEMPRANO_TARDE` con la comida. Así no le quita brazos a la comida ni al refugio de las
   * primeras horas (decisión "Enfermería temprana"). Solo mira: sin herida ni momento, nada cambia.
   */
  private listaTemprano(): boolean {
    const sim = this.sim;
    const now = sim.tick;
    if (now < TEMPRANO_DIA * DIA) return false;
    const ag = sim.agents;
    const vivos = ag.alive;
    if (vivos < TEMPRANO_MIN || sim.stock.food < vivos * TEMPRANO_COMIDA) return false;
    if (now >= TEMPRANO_TARDE * DIA) return true;
    const ob = obrasOf(sim);
    if (!ob) return false;
    ag.tierLists();
    for (let q = 0; q < ag.n0Count; q++) {
      const a = ag.n0[q];
      if (ag.activity[a] !== Activity.Dead && ob.camaDe(a) < 0) return false;
    }
    return true;
  }

  /** El herido grave más reciente (para la causa del pedido) y quien más sabe de curar (quien lo pide). */
  private causaPedido(): { quien: number; herido: number } {
    const sim = this.sim;
    const people = this.people;
    let herido = -1;
    const ev = eventsOf(sim);
    if (ev) for (const [p, i] of ev.state.injuries) if (i.g >= 1) herido = p;
    let quien = -1,
      lv = -1;
    if (people) {
      const ag = sim.agents;
      ag.tierLists();
      for (let q = 0; q < ag.n0Count; q++) {
        const a = ag.n0[q];
        const pid = ag.nameId[a];
        if (ag.activity[a] === Activity.Dead || pid === herido) continue;
        const l = people.skillLevel(pid, SKILL_MEDICINA);
        if (l > lv) (lv = l), (quien = pid);
      }
    }
    return { quien, herido };
  }

  private pedir(k: number): void {
    const sim = this.sim;
    const pos = this.mejorSitio(k);
    if (pos < 0) {
      if (!(this.dichos & (1 << k))) {
        this.dichos |= 1 << k;
        sim.say(T.DICE.sinLugar(k === K_RINCON ? T.QUE.rincon : T.QUE.cama));
      }
      return;
    }
    const { quien, herido } = this.causaPedido();
    const asino = (this.asino & (k === K_RINCON ? ASINO_RINCON : ASINO_CAMA)) !== 0;
    const pide = asino || obrasOf(sim)?.autonomia === Autonomia.Preguntan;
    this.ped.push({ k, pos, quien, herido, dia: sim.tick, pide });
    if (!pide) this.st.jobs.create(pos, JOB_ARMAR_CURA);
    this.version++;
  }

  /** Dónde se busca, en orden: la zona de curar del plano, el ancla de las obras y el primer fuego. */
  private anclas(): number[] {
    const sim = this.sim;
    const m = sim.map;
    const out: number[] = [];
    const pl = planoOf(sim);
    if (pl && pl.nucleo >= 0) {
      const zc = pl.zonas.find((z) => z.t === Zona.Curar && !z.res);
      if (zc) {
        const x = m.xOf(pl.nucleo) + zc.px * PARCELA,
          y = m.yOf(pl.nucleo) + zc.py * PARCELA;
        if (m.inBounds(x, y, zc.z)) out.push(m.idx(x, y, zc.z));
      }
    }
    const an = obrasOf(sim)?.ancla().pos ?? -1;
    if (an >= 0 && !out.includes(an)) out.push(an);
    const sa = stoneAgeOf(sim);
    if (sa && sa.hearthPos.length && !out.includes(sa.hearthPos[0])) out.push(sa.hearthPos[0]);
    return out;
  }

  /** La mejor casilla para el rincón (0) o una cama (1), o −1. Una vez por pedido: O(radio²). */
  mejorSitio(k: number, cerca?: number): number {
    const sim = this.sim;
    const m = sim.map;
    const st = this.st;
    const vi = vistaOf(sim);
    const ob = obrasOf(sim);
    let c0 = cerca ?? -1;
    let r = RADIO_SITIO;
    if (c0 < 0 && k === K_CAMA) {
      const rin = vi?.objeto(OBJ_CURA)?.pos ?? this.ped.find((x) => x.k === K_RINCON)?.pos ?? -1;
      if (rin >= 0) (c0 = rin), (r = RADIO_CAMA);
    }
    if (c0 < 0) {
      for (const an of this.anclas()) {
        const i = this.mejorSitio(k, an);
        if (i >= 0) return i;
      }
      return -1;
    }
    const z = m.zOf(c0),
      cx = m.xOf(c0),
      cy = m.yOf(c0);
    const tipo = k === K_RINCON ? "rincon_cura" : "cama_cura";
    let best = -1,
      bs = -(1 << 30);
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx,
          y = cy + dy;
        if (!m.inBounds(x, y, z)) continue;
        const i = m.idx(x, y, z);
        if (i === c0 && k === K_CAMA && cerca === undefined) continue;
        if (!this.libre(i)) continue;
        let s = (st.planoHook ? st.planoHook(tipo, i) : 0) - 2 * Math.max(Math.abs(dx), Math.abs(dy));
        const tiles = ob?.cuartoCerrado(i) ?? null;
        if (tiles) {
          s += 40;
          for (let q = 0; q < tiles.length; q++) if (m.tiles[tiles[q]] === Tile.Hearth) s -= 60;
        }
        if (this.aguaCerca(i, AGUA_R)) s += 20;
        if (this.luzEn(i, tiles)) s += 15;
        if (this.sucio(i)) s -= 40;
        if (this.zonas.destinoDe(i) === "curar") s += 300;
        s += this.sitioSalaHook?.(i) ?? 0; // salas equipadas, parte 2: el cuarto de curar cavado
        if (this.paso(i)) s -= 30;
        let walls = 0;
        for (const [ex, ey] of [[0, -1], [-1, 0], [1, 0], [0, 1]])
          if (m.inBounds(x + ex, y + ey, z) && !m.walkable(m.idx(x + ex, y + ey, z)) && m.tiles[m.idx(x + ex, y + ey, z)] !== Tile.Water) walls++;
        if (walls > 0) s += 10;
        if (s > bs) (bs = s), (best = i);
      }
    return best;
  }

  /** Salas equipadas, parte 2: la lámpara de sala en estas casillas (luz) y lo que suma una casilla del cuarto de curar cavado. */
  luzHook: ((tiles: Int32Array) => boolean) | null = null;
  sitioSalaHook: ((i: number) => number) | null = null;

  /** Las casillas de las camas de curar. */
  camasPos(): number[] {
    return this.camas.map((c) => c.pos);
  }

  /** ¿La cama de curar de `pos` está libre (nadie en ella ni asignado)? */
  camaSinNadie(pos: number): boolean {
    const c = this.camaEn.get(pos);
    if (!c || c.ocupa >= 0) return false;
    for (const r of this.rec.values()) if (r.cama === pos) return false;
    return true;
  }

  /** Salas equipadas, parte 2: una cama de curar libre (nadie en ella) se muda a `to`. ¿Se mudó? */
  moverCama(desde: number, to: number): boolean {
    const c = this.camaEn.get(desde);
    if (!c || c.ocupa >= 0 || to < 0 || to >= this.sim.map.size || !this.libre(to)) return false;
    for (const r of this.rec.values()) if (r.cama === desde) return false;
    c.pos = to;
    this.rehacerCamas();
    this.version++;
    return true;
  }

  /** ¿Suelo libre para armar? (sin marca, obra, objeto, trabajo, cama ni pedido, y no vetado) */
  private libre(i: number): boolean {
    const sim = this.sim;
    const m = sim.map;
    if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None || this.st.jobs.jobAt[i] >= 0) return false;
    if (this.vetos.has(i) || this.camaEn.has(i) || this.ped.some((x) => x.pos === i)) return false;
    if (obrasOf(sim)?.obraAt(i) || vistaOf(sim)?.objetoEn(i)) return false;
    if (this.zonas.zonaEn(i) === "noaqui" || this.zonas.zonaEn(i) === "nopasar") return false;
    return true;
  }

  /** ¿Es un paso de una casilla de ancho? (no se tapa un pasillo) */
  private paso(i: number): boolean {
    const m = this.sim.map;
    const W = m.w,
      x = m.xOf(i),
      y = m.yOf(i);
    const n = y > 0 && m.walkable(i - W),
      s = y < m.h - 1 && m.walkable(i + W),
      w = x > 0 && m.walkable(i - 1),
      e = x < W - 1 && m.walkable(i + 1);
    return (n && s && !w && !e) || (w && e && !n && !s);
  }

  // ---------------------------------------------------------------- órdenes (Quitar, No aquí, Mover, Así no, Sí, Primero a)

  orden(c: Extract<Command, { type: "enfermeria" }>): void {
    const sim = this.sim;
    const size = sim.map.size;
    if (c.act === "primero") {
      const p = c.persona ?? -1;
      if (!this.rec.has(p) && !this.males.e.has(p)) return;
      this.primero = p;
      sim.say(T.DICE.primero(sim.names[p] ?? "alguien"));
      this.version++;
      return;
    }
    if (c.act === "aislar" || c.act === "noaislar") {
      this.males.orden(c.persona ?? -1, c.act === "aislar"); // E4: "Aislar a {n}" y "Dejar de aislar"
      return;
    }
    const pos = c.pos ?? -1;
    if (!Number.isInteger(pos) || pos < 0 || pos >= size) return;
    if (c.act === "solos") {
      const bit = pos === K_RINCON ? ASINO_RINCON : ASINO_CAMA;
      if (!(this.asino & bit)) return;
      this.asino &= ~bit;
      for (const pd of this.ped) if (pd.k === pos && pd.pide) this.empezar(pd);
      sim.say(T.DICE.solos(pos === K_RINCON ? "El rincón del curandero" : "La cama de curar"));
      this.version++;
      return;
    }
    const pd = this.ped.find((x) => x.pos === pos);
    const cama = this.camaEn.get(pos);
    const rin = vistaOf(sim)?.objeto(OBJ_CURA);
    const esRin = !!rin && rin.pos === pos;
    const k = pd ? pd.k : cama ? K_CAMA : esRin ? K_RINCON : -1;
    if (k < 0) return;
    const que = k === K_RINCON ? T.QUE.rincon : T.QUE.cama;
    switch (c.act) {
      case "si":
        if (pd && pd.pide) this.empezar(pd);
        return;
      case "quitar":
      case "no":
      case "noaqui": {
        this.quitarEn(pos, pd, cama, esRin);
        if (c.act === "noaqui") {
          this.vetos.add(pos);
          sim.say(T.DICE.noaqui(que));
        } else {
          this.noAntes[k] = sim.tick + TICKS_PER_YEAR;
          sim.say(T.DICE.quitado(que));
        }
        this.version++;
        return;
      }
      case "mover": {
        const to = c.to ?? -1;
        if (!Number.isInteger(to) || to < 0 || to >= size || !this.libre(to)) return;
        if (pd) {
          const id = this.st.jobs.jobAt[pd.pos];
          if (id >= 0 && this.st.jobs.kind[id] === JOB_ARMAR_CURA) cancelJob(sim, this.st, id);
          pd.pos = to;
          if (!pd.pide) this.st.jobs.create(to, JOB_ARMAR_CURA);
        } else if (cama) {
          if (cama.ocupa >= 0) return;
          cama.pos = to;
          this.rehacerCamas();
        } else if (rin && vistaOf(sim)!.moverObjeto(rin, to)) {
          /* movido */
        }
        this.version++;
        return;
      }
      case "asino": {
        const bit = k === K_RINCON ? ASINO_RINCON : ASINO_CAMA;
        this.asino |= bit;
        for (const x of this.ped)
          if (x.k === k && !x.pide) {
            x.pide = true;
            const id = this.st.jobs.jobAt[x.pos];
            if (id >= 0 && this.st.jobs.kind[id] === JOB_ARMAR_CURA) cancelJob(sim, this.st, id);
          }
        sim.say(T.DICE.asino(que));
        this.version++;
        return;
      }
    }
  }

  private empezar(pd: Pedido): void {
    pd.pide = false;
    if (this.st.jobs.jobAt[pd.pos] < 0) this.st.jobs.create(pd.pos, JOB_ARMAR_CURA);
    this.version++;
  }

  private quitarEn(pos: number, pd: Pedido | undefined, cama: Cama | undefined, esRin: boolean): void {
    const sim = this.sim;
    if (pd) {
      const id = this.st.jobs.jobAt[pos];
      if (id >= 0 && this.st.jobs.kind[id] === JOB_ARMAR_CURA) cancelJob(sim, this.st, id);
      this.ped.splice(this.ped.indexOf(pd), 1);
    } else if (cama) this.quitarCama(cama);
    else if (esRin) {
      vistaOf(sim)?.quitarEn(pos, OBJ_CURA);
      this.rinconAutor = -1;
    }
  }

  // ---------------------------------------------------------------- lo que ve la pantalla

  /** Los cuartos de curar deducidos (uno por cuarto cerrado con cama de curar; E-V7). */
  cuartos(): CuartoCurarVista[] {
    const sim = this.sim;
    const ob = obrasOf(sim);
    const out: CuartoCurarVista[] = [];
    const vistos = new Set<number>();
    for (const c of this.camas) {
      const tiles = ob?.cuartoCerrado(c.pos) ?? null;
      if (!tiles) continue;
      let llave = tiles[0];
      for (let q = 1; q < tiles.length; q++) if (tiles[q] < llave) llave = tiles[q];
      if (vistos.has(llave)) continue;
      vistos.add(llave);
      let camas = 0,
        limpias = 0;
      for (const d of this.camas)
        if (tiles.includes(d.pos)) {
          camas++;
          if (d.mancha <= MANCHA_LIMPIA) limpias++;
        }
      const l = this.lugarEn(c.pos);
      const falta: string[] = [];
      if (limpias < camas) falta.push(T.FALTA_CUARTO.limpias);
      if (!l.agua) falta.push(T.FALTA_CUARTO.agua);
      if (!l.luz) falta.push(T.FALTA_CUARTO.luz);
      if (!l.limpio) falta.push(T.FALTA_CUARTO.limpio);
      const pts = (limpias ? 10 : 0) + (l.agua ? 5 : 0) + (l.luz ? 5 : 0) + (l.limpio ? 5 : 0);
      out.push({ llave, camas, limpias, grado: gradoDe(pts * 4), falta, delJugador: this.zonas.destinoDe(llave) === "curar" });
    }
    return out;
  }

  /** La ficha de salud de `p` (E-V9), o null si no hay nada que decir. */
  ficha(p: number): HeridoVista | null {
    const h = this.fichaHerida(p);
    if (!this.males.e.size) return h;
    const en = this.males.vista(p);
    if (!en) return h;
    if (h) return { ...h, mal: en.mal, enfermo: en };
    return this.fichaMal(p, en);
  }

  /** E4: la ficha de quien solo tiene un mal. */
  private fichaMal(p: number, en: import("./api").EnfermoVista): HeridoVista {
    const sim = this.sim;
    const x = this.males.e.get(p)!;
    const fila = this.fila();
    const k = fila.findIndex((f) => f.persona === p);
    const e = this.env.find((y) => y.k === 2 && y.p === p);
    const linea = this.males.lineaAtencion(p);
    const mirar = sim.saber?.unlocked(ABRE_DIAGNOSTICO) === true;
    return {
      persona: p,
      nombre: sim.names[p] ?? "",
      gravedad: x.fase === 1 ? 1 : 0,
      clase: null,
      mal: x.mal,
      grado: x.a ? x.a.grado : null,
      causas: linea ? [linea] : [x.fase === 1 && x.ta >= 0 ? T.SIN_ATENDER_HOY : T.SIN_ATENDER],
      falto: x.a ? x.a.falto : "",
      riesgo: en.como,
      pct: mirar ? this.males.riesgo(p) : -1,
      tramo: k >= 0 ? fila[k].tramo : x.fase === 1 ? "fiebre" : "leve",
      lugar: k,
      atiende: e ? sim.agents.nameId[e.a] : -1,
      primero: this.primero === p,
      quedan: -1,
      atiendeNombre: e ? primerNombre(sim, sim.agents.nameId[e.a]) : x.a ? primerNombre(sim, x.a.quien) : undefined,
      hecho: x.a && x.a.hecho.length ? x.a.hecho : undefined,
      enfermo: en,
      soloMal: true,
    };
  }

  private fichaHerida(p: number): HeridoVista | null {
    const sim = this.sim;
    const ev = eventsOf(sim);
    const i = ev?.state.injuries.get(p);
    const r = this.rec.get(p);
    if (!i || !r || i.u <= sim.tick) return null;
    const fila = this.fila();
    const k = fila.findIndex((f) => f.persona === p);
    const e = this.env.find((x) => x.k === 0 && x.p === p);
    const a = r.a;
    const tramo: TramoTriage = k >= 0 ? fila[k].tramo : i.g >= 2 ? "muerte" : i.f !== undefined ? "fiebre" : i.g === 1 ? "grave" : "leve";
    let riesgo: string = T.RIESGO.sana;
    const quedan = this.muerte.quedan(p);
    if (quedan >= 0) riesgo = quedan <= 6 * HORA ? T.RIESGO.noche : T.RIESGO.horas.replace("{h}", String(Math.ceil(quedan / HORA)));
    else if (i.f !== undefined) riesgo = T.RIESGO.fiebre;
    else if (i.w !== undefined) riesgo = T.RIESGO.vigilar;
    else if (i.g >= 1 && !a) riesgo = T.RIESGO.esta_mal;
    const causas = a ? [lineaAtencion(a)] : [r.qf < 0 && i.f !== undefined && r.ta >= 0 ? T.SIN_ATENDER_HOY : T.SIN_ATENDER];
    const mi = this.e2.mirar(p, i, a);
    return {
      persona: p,
      nombre: sim.names[p] ?? "",
      gravedad: (i.g >= 2 || quedan >= 0 ? 2 : i.g) as 0 | 1 | 2,
      clase: i.k ?? null,
      mal: null,
      grado: a ? a.grado : null,
      causas,
      falto: a ? a.falto : "",
      riesgo,
      pct: mi ? mi.pct : -1,
      tramo,
      lugar: k,
      atiende: e ? sim.agents.nameId[e.a] : -1,
      primero: this.primero === p,
      quedan,
      atiendeNombre: e ? primerNombre(sim, sim.agents.nameId[e.a]) : a ? primerNombre(sim, a.quien) : undefined,
      hecho: a && a.hecho.length ? a.hecho : undefined, // E5: lo que se hizo, para la ficha
      pide: mi?.pide || undefined,
    };
  }

  vista(): EnfermeriaView {
    const heridos: HeridoVista[] = [];
    for (const p of this.rec.keys()) {
      const f = this.ficha(p);
      if (f) heridos.push(f);
    }
    // E4: los que solo tienen un mal.
    for (const p of this.males.e.keys()) {
      if (this.rec.has(p)) continue;
      const f = this.ficha(p);
      if (f) heridos.push(f);
    }
    const sec = this.e6.secuelasVista(this.e2.vistaSecuelas());
    return { version: this.version, heridos, cuartos: this.cuartos(), ...(sec.length ? { secuelas: sec } : {}) };
  }

  /** La tarjeta de la casilla: el rincón, una cama de curar o lo pedido (con lo que se puede hacer), o null. */
  tarjetaEn(i: number): { titulo: string; texto: string; acciones: string[]; k: number } | null {
    const sim = this.sim;
    const pd = this.ped.find((x) => x.pos === i);
    if (pd) {
      const que = pd.k === K_RINCON ? T.QUE.rincon : T.QUE.cama;
      const causa = pd.herido < 0
        ? fmt(pd.k === K_RINCON ? T.PIDE_RINCON_ANTES : T.PIDE_CAMA_ANTES, { c: primerNombre(sim, pd.quien) })
        : fmt(pd.k === K_RINCON ? T.PIDE_RINCON : T.PIDE_CAMA, { c: primerNombre(sim, pd.quien), n: primerNombre(sim, pd.herido) });
      const texto = `${T.TARJETA.fantasma(que)} ${causa}.${pd.pide ? ` ${T.TARJETA.espera}` : ""}`;
      return { titulo: pd.k === K_RINCON ? T.NOMBRE.rincon : T.NOMBRE.cama, texto, acciones: pd.pide ? ["si", "mover", "no", "noaqui"] : ["mover", "quitar", "noaqui", "asino"], k: pd.k };
    }
    const c = this.camaEn.get(i);
    if (c) return { titulo: T.NOMBRE.cama, texto: T.TARJETA.cama(primerNombre(sim, c.autor), c.mancha, c.ocupa >= 0 ? (sim.names[c.ocupa] ?? "") : ""), acciones: c.ocupa >= 0 ? ["quitar", "noaqui"] : ["mover", "quitar", "noaqui"], k: K_CAMA };
    // E5: el rincón del curandero con Mover, Quitar y No aquí (su texto es el de la vista: tarjetaRincon).
    const rin = vistaOf(sim)?.objeto(OBJ_CURA);
    if (rin && rin.pos === i) return { ...this.tarjetaRincon(rin), acciones: ["mover", "quitar", "noaqui"], k: K_RINCON };
    return null;
  }

  tarjetaRincon(o: Objeto): { titulo: string; texto: string } {
    return { titulo: T.NOMBRE.rincon, texto: T.TARJETA.rincon(primerNombre(this.sim, this.rinconAutor), this.conHierba()) };
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const b: Saved = {
      v: FORMAT,
      rec: [...this.rec].map(([p, r]) => [p, r.d, r.a, r.ta, r.qf, r.cr, r.cama, r.lt]),
      env: this.env.map((e) => [e.k, e.p, e.a, e.t, e.hasta]),
      ped: this.ped.map((x) => [x.k, x.pos, x.quien, x.herido, x.dia, x.pide ? 1 : 0]),
      camas: this.camas.map((c) => [c.pos, c.mancha, c.autor, c.ocupa]),
      rincon: this.rinconAutor,
      primero: this.primero,
      quiere: this.quiere ? (this.temprano ? 2 : 1) : 0,
      vetos: [...this.vetos].sort((a, b) => a - b),
      asino: this.asino,
      noAntes: this.noAntes,
      dichos: this.dichos,
      e2: this.e2.guardar(),
      // E3: las heridas de muerte abiertas, solo si hay (sin ellas el bloque es el de E1 byte a byte).
      ...(this.muerte.m.size ? { m: this.muerte.guardar() } : {}),
      // E4: los males, solo si hubo alguno (sin ellos el bloque es el de antes byte a byte).
      ...(this.males.hay() ? { e4: this.males.guardar() } : {}),
      // E6: solo si hay algo (sin ello el bloque es el de antes byte a byte).
      ...(this.e6.hay() ? { e6: this.e6.guardar() } : {}),
    };
    const u8 = new TextEncoder().encode(JSON.stringify(b));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseEnfermeriaBlob(buf);
    const size = this.sim.map.size;
    const ok = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < size;
    const n = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) ? x | 0 : d);
    this.rec.clear();
    for (const r of o.rec)
      this.rec.set(n(r[0]), {
        d: n(r[1]),
        a: r[2] && typeof r[2] === "object" ? (r[2] as Atencion) : null,
        ta: n(r[3], -1),
        qf: n(r[4], -1),
        cr: Array.isArray(r[5]) && r[5].length === 3 ? [n(r[5][0]), n(r[5][1]), n(r[5][2])] : null,
        cama: ok(r[6]) ? r[6] : -1,
        lt: n(r[7], -1),
      });
    this.env = o.env.filter((e) => e.length >= 5 && ok(e[3])).map((e) => ({ k: n(e[0]), p: n(e[1]), a: n(e[2]), t: e[3], hasta: n(e[4]) }));
    this.ped = o.ped.filter((x) => x.length >= 6 && ok(x[1])).map((x) => ({ k: n(x[0]) === K_CAMA ? K_CAMA : K_RINCON, pos: x[1], quien: n(x[2], -1), herido: n(x[3], -1), dia: n(x[4]), pide: !!x[5] }));
    this.camas = o.camas.filter((c) => c.length >= 4 && ok(c[0])).map((c) => ({ pos: c[0], mancha: Math.max(0, Math.min(MANCHA_MAX, n(c[1]))), autor: n(c[2], -1), ocupa: n(c[3], -1) }));
    this.rinconAutor = n(o.rincon, -1);
    this.primero = n(o.primero, -1);
    this.quiere = !!o.quiere;
    this.temprano = o.quiere === 2;
    this.vetos = new Set(o.vetos.filter(ok));
    this.asino = n(o.asino) & 3;
    this.noAntes = [n(o.noAntes?.[0]), n(o.noAntes?.[1])];
    this.dichos = n(o.dichos);
    this.muerte.cargar(o.m);
    this.e2.cargar(o.e2);
    this.males.cargar(o.e4);
    this.e6.cargar(o.e6);
    this.rehacerCamas();
    this.act = true;
    this.registrar();
    this.version++;
  }
}

const pisa = (mk: number): boolean => mk !== Mark.None && mk !== Mark.Quitar && mk !== Mark.Pulir && mk !== Mark.Grabar;

/** Valida un bloque "enfermeria" (lanza si está dañado). */
export function parseEnfermeriaBlob(buf: ArrayBuffer): Saved {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<Saved>;
  if (!o || typeof o !== "object" || o.v !== FORMAT) throw new Error("bloque de enfermería inválido");
  const arr = <X>(v: unknown): X[] => (Array.isArray(v) ? (v as X[]).filter((x) => Array.isArray(x)) : []);
  return {
    v: FORMAT,
    rec: arr(o.rec),
    env: arr(o.env),
    ped: arr(o.ped),
    camas: arr(o.camas),
    rincon: typeof o.rincon === "number" ? o.rincon : -1,
    primero: typeof o.primero === "number" ? o.primero : -1,
    quiere: typeof o.quiere === "number" ? o.quiere : 0,
    vetos: Array.isArray(o.vetos) ? (o.vetos as number[]).filter((x) => typeof x === "number") : [],
    asino: typeof o.asino === "number" ? o.asino : 0,
    noAntes: Array.isArray(o.noAntes) ? (o.noAntes as [number, number]) : [0, 0],
    dichos: typeof o.dichos === "number" ? o.dichos : 0,
    e2: o.e2,
    ...(Array.isArray(o.m) ? { m: o.m } : {}),
    ...(o.e4 && typeof o.e4 === "object" ? { e4: o.e4 } : {}),
    ...(o.e6 && typeof o.e6 === "object" ? { e6: o.e6 } : {}),
  };
}

/**
 * Instala la enfermería (después de las obras, la vista, el plano y los eventos; antes del estado vivo): los trabajos,
 * el gancho de las heridas, `st.enfermeria`, el cuarto de curar deducido, la zona de curar del plano, el sueño en la cama
 * de curar, la orden "enfermeria" y la pasada. El bloque se registra solo al cargar uno o con la primera herida.
 */
export function installEnfermeria(sim: Sim, st: SystemsState, pf: PathFinder): Enfermeria {
  const e = new Enfermeria(sim, st, pf);
  modules.set(sim, e);
  e.antes = new Set(sim.saveHooks.keys());
  const blob = sim.restoreBlobs?.[ENFERMERIA_BLOB];
  if (blob) {
    e.restore(blob);
    delete sim.restoreBlobs![ENFERMERIA_BLOB];
  }
  st.enfermeria = e.hook;
  st.jobs.custom[JOB_ATENDER] = {
    ticks: TICKS_GRAVE,
    time: (t) => {
      const h = e.env.find((x) => (x.k === 0 || x.k === 2) && x.t === t);
      if (h && h.k === 2) return TICKS_FIEBRE; // E4: cuidar un mal, una hora
      const i = h ? eventsOf(sim)?.state.injuries.get(h.p) : undefined;
      return !i ? TICKS_LEVE : i.f !== undefined ? TICKS_FIEBRE : i.g >= 1 ? TICKS_GRAVE : TICKS_LEVE;
    },
    complete: (_id, t, a) => e.atendido(t, a),
    label: (w) => (w ? "Atendiendo a un herido" : "Va a atender a un herido"),
  };
  st.jobs.custom[JOB_LLEVAR] = { ticks: TICKS_LLEVAR, complete: (_id, t, a) => e.llevado(t, a), label: (w) => (w ? "Levanta a un herido" : "Va a buscar a un herido") };
  st.jobs.custom[JOB_ARMAR_CURA] = {
    ticks: TICKS_ARMAR,
    complete: (_id, t, a) => e.armado(t, a),
    label: (w) => (w ? "Arma un lugar para curar" : "Va a armar un lugar para curar"),
  };
  ponerHeridasEnfermeria(sim, e);
  const ob = obrasOf(sim);
  if (ob) ob.curaHook = (i) => e.esCama(i);
  const pl = planoOf(sim);
  if (pl) pl.pideCurar = () => e.quiere;
  // Z1: las zonas del jugador (Aquí no, No pasar y el destino "curar" de un cuarto, que gana a lo deducido).
  const zo = zonasOf(sim);
  if (zo) e.zonas = zo;
  const vi = vistaOf(sim);
  if (vi) vi.curaTarjetaHook = (o) => e.tarjetaRincon(o);
  // El herido en su cama de curar duerme ahí (no camina a su jergón).
  const sueno = st.sleepHook;
  st.sleepHook = (a) => (e.duermeAqui(a) || e.males.duermeAqui(a) ? false : (sueno ? sueno(a) : false));
  // E4: el enfermo agravado guarda cama y el aislado no trabaja (encadenado al reposo de los eventos).
  if (sim.people instanceof People) {
    const pe = sim.people;
    const prev = pe.restHook;
    pe.restHook = (p) => (prev ? prev(p) : null) ?? e.males.reposo(p);
  }
  conectarMales(sim, e);
  sim.onCommand("enfermeria", (_s, c: Command) => {
    if (c.type === "enfermeria") e.orden(c);
  });
  sim.addSystem({ name: "enfermeria", period: ENF_PERIOD, offset: ENF_OFFSET, run: () => e.pasada() });
  instalarErasE6(sim, e.e6); // E6: la carta de cortar y la métrica de los sangrados muertos
  return e;
}

/**
 * E4: los que traen la tos de fuera. Los refugiados de un clan con peste reciente (exterior) y la caravana propia que
 * vuelve de uno (comercio/caravana.ts); y el efecto "mal" de los sucesos raros (events/heridas.ts). Ganchos que solo
 * miran: sin peste afuera ni suceso, nada cambia.
 */
function conectarMales(sim: Sim, e: Enfermeria): void {
  ponerEnfermar(sim, (p, mal, causa) => e.males.enfermar(p, mal, causa));
  const ex = exteriorOf(sim);
  if (ex) {
    const prev = ex.llegadaHook;
    ex.llegadaHook = (pids, clan, cz) => {
      prev?.(pids, clan, cz);
      if (ex.pesteReciente(clan)) e.males.llegan(pids, ex.nombre(clan));
      // Sequías, parte 5: los que huyen del hambre de la sequía también pueden traer algo.
      else if (cz === "sequia") e.males.lleganConHambre(pids, ex.nombre(clan));
    };
  }
  const car = caravanasOf(sim);
  if (car) {
    const prev = car.vueltaHook;
    car.vueltaHook = (v, vivos) => {
      prev?.(v, vivos);
      if (v.k === 0 && ex?.pesteReciente(v.d)) e.males.vuelven(vivos, ex.nombre(v.d));
    };
  }
}
