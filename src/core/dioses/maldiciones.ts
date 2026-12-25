/**
 * "Magia y dioses", tramo MD3: profanación y maldiciones (docs/diseno.md, "Las bendiciones y maldiciones de las
 * personas"; decisión "MD3" de docs/decisiones.md). Las reliquias consagradas van en `reliquias.ts` (mismo bloque).
 *
 *  - PROFANACIÓN (con su aviso ANTES): quitar el altar de un dios despierto sin rito de despedida (la franja naranja
 *    de la tarjeta, la de MD1, suma "Caerá una maldición sobre quien lo haga") y sacar una reliquia de su altar (carta
 *    de aviso "Sacar la reliquia"). Vender una reliquia no puede pasar: queda a la vista (`EXPUESTA`) y el comercio
 *    solo da lo que está en la repisa. `profanar` queda abierto para MD6 (santuarios, siervas).
 *  - LA MALDICIÓN cae sobre quien lo hizo (por orden: el adulto más cercano al altar, o el dueño de la reliquia), el
 *    mismo día, con carta: quién, qué dios, por qué, "por orden tuya", qué hace y cómo se levanta. Cuál: la de la
 *    esfera del dios (`MALDICION_DE_ESFERA`), o una cualquiera una vez de cada tres (flujo "maldicion").
 *      · El Desvelado no duerme (`sleepHook`: nunca se acuesta ni se cansa) y quien duerme a 4 casillas descansa la
 *        mitad (`restHook`), con su pensamiento.
 *      · El Seco agria lo que cocina (envuelve `completeCook`: se pierde la tanda) y el bancal que cuida no crece
 *        (la pasada del día le quita lo de ese día).
 *      · El Mudado, en las noches de la señal de su dios (una de cada siete), anda como una criatura de su esfera
 *        (`MudadoHook.cuerpo`: una de las 14 especies si hay fauna fantástica; si no, una fiera de la fauna): despierta
 *        cansado y quien duerme cerca lo siente. No se contagia.
 *    Nadie muere por una maldición. Quien muere maldito queda en la crónica ("no descansa") y deja un gancho de sucesos
 *    raros; nadie se levanta (pregunta abierta a David).
 *  - LEVANTARLA: rehacer el altar (un rito nuevo de su credo), devolver la reliquia (consagrarla otra vez) o un voto
 *    (la carta: "Prometerle una reliquia", que MD1 cobra como voto roto si no se cumple en un año).
 *  - LA COLONIA LO SABE a las tres noches del Desvelado, a los dos guisos agrios del Seco o a las dos noches del
 *    Mudado: carta "Apartarlo" (el Seco no toca cocina ni huertos; los otros duermen aparte) o "Que siga entre todos"
 *    (los demás le temen).
 *  - LINAJE (solo con `Dificultad.maldicionLinaje`, hoy Caótico): un hijo nacido de un maldito la hereda la mitad de
 *    las veces, con su carta al nacer.
 *
 * Sin maldiciones ni reliquias, nada de esto escribe, crea su bloque ni su flujo: los envoltorios llaman al original.
 * Bloque "maldiciones" (JSON, FORMAT 1) y flujo "maldicion" desde la primera maldición o reliquia.
 */
import type { Sim } from "../sim";
import type { Rng } from "../rng";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY } from "../calendar";
import { isNightTick } from "../systems/tuning";
import type { Esfera } from "../../content/types";
import { MALDICIONES_DEF } from "../../content/magia";
import { MALDICIONES_MD3, MALDICION_DE_ESFERA } from "../../content/dioses";
import {
  MALDICIONES_BLOB, MALDICIONES_FORMAT, MALDICION_STREAM, MALDICIONES, tintaDe,
  type Maldicion, type MaldicionK, type DiosesFoto, type Eslabon,
} from "./api";
import { MUDADO_SIN_CRIATURAS, type MudadoHook } from "../magia/api";
import type { Dioses } from "./index";
import type { SystemsState } from "../systems/state";
import { People } from "../people";
import { sociedadOf } from "../sociedad";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import { rarezasOf } from "../events/rarezas";
import { ganchoArcano } from "../events/rarezas/arcano";
import { HechoTipo } from "../cronica/api";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import { huertosOf } from "../systems/huertos";
import { releaseJob } from "../systems/jobs";
import { JOB_COOK, isFarmJob } from "../systems/worktypes";
import { SPECIES, SP_GARRON, SP_RUMIAPIEDRA, SP_ASCUANA, SP_ESCARCHON, SP_OYELEJOS, SP_BOCALODO, SP_CORNAMUSGO, SP_MANOSO, SP_ALBADON, SP_RISCON, SP_TAMBORILERO } from "../systems/fauna";
import { faunaFantasticaOf } from "../criaturas/fauna";
import { diaReliquias, instalarReliquias, type ReliquiaG } from "./reliquias";

const DIA = TICKS_PER_DAY;
/** Cada cuánto se mira la noche (8 veces por día). */
const PASADA = TICKS_PER_DAY / 8;
/** Lo que dura un pensamiento que se refresca cada día. */
const DIARIO = TICKS_PER_DAY + 60;
/** Cerca de un Desvelado o de un Mudado (casillas, mismo nivel). */
const CERCA = 4;
/** Lo que deja de recuperar por pasada quien duerme cerca de un Desvelado (SLEEP_RECOVERY es 4). */
const DUERME_PEOR = 2;
/** El Mudado: una noche de cada tantas es la de la señal de su dios. */
const NOCHE_CADA = 7;
/** Lo que la colonia necesita ver para saberlo. */
const SABE_NOCHES = 3;
const SABE_AGRIOS = 2;
const SABE_MUDAS = 2;
/** Profanaciones que se recuerdan (para T3). */
const PROFANA_LOG = 32;

/** El cuerpo del Mudado por esfera: una de las 14 especies de la fauna fantástica (8 a 21 de `SPECIES`). */
export const CUERPO_DE_ESFERA: Readonly<Record<Esfera, number>> = {
  piedra: SP_RUMIAPIEDRA, fuego: SP_ASCUANA, muerte: SP_ESCARCHON, profundidad: SP_OYELEJOS, agua: SP_BOCALODO,
  hongos: SP_CORNAMUSGO, oscuridad: SP_MANOSO, cielo: SP_ALBADON, montana: SP_RISCON, sueno: SP_TAMBORILERO,
  // MD7: las esferas de las eras toman el cuerpo de la vieja que más se les parece.
  fragua: SP_ASCUANA, juramento: SP_ESCARCHON, oficio: SP_RUMIAPIEDRA, letra: SP_MANOSO,
};

const fill = (s: string, v: Record<string, string | number>): string => s.replace(/\{([a-z.]+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
const nombre1 = (sim: Sim, p: number): string => (p >= 0 ? (sim.names[p] ?? "Alguien").split(" ")[0] : "Alguien");

/** Una maldición con lo que necesita su vuelta. */
export interface MaldicionG extends Maldicion {
  id: number;
  /** Qué la causó: el altar quitado, la reliquia sacada (`nid`) o el padre (linaje). */
  por: "altar" | "reliquia" | "linaje";
  nid: number;
  /** Tick en que cayó. */
  desde: number;
  /** Noches sin dormir (Desvelado) o noches mudado (Mudado); guisos agrios (Seco). */
  noches: number;
  agrios: number;
  apartado: boolean;
  /** Día de la última noche mudado (-1). */
  mudaDia: number;
}

/** Una profanación (para el "¿Por qué?" y la prueba T3: cada maldición tiene antes la suya, avisada). */
export interface ProfanaG {
  dia: number;
  dios: number;
  k: "altar" | "reliquia" | "otra";
  persona: number;
  avisada: boolean;
  orden: boolean;
  causa: string;
}

export interface PendM {
  card: number;
  tipo: "maldicion" | "sabida" | "consagrar" | "sacar";
  /** Maldición (id) o pieza (nid). */
  id: number;
  dios: number;
  /** Consagrar: piezas ya ofrecidas en esta carta (para "Otra pieza"). */
  vistas?: number[];
  /** Consagrar: la carta tiene "Otra pieza" (tres opciones). */
  tres?: boolean;
}

export interface StatsMaldiciones {
  profanaciones: number;
  maldiciones: number;
  levantadas: number;
  sabidas: number;
  apartados: number;
  linaje: number;
  muertos: number;
  agrios: number;
  noches: number;
  mudas: number;
  consagradas: number;
  sacadas: number;
}

const statsVacias = (): StatsMaldiciones => ({
  profanaciones: 0, maldiciones: 0, levantadas: 0, sabidas: 0, apartados: 0, linaje: 0, muertos: 0, agrios: 0, noches: 0, mudas: 0, consagradas: 0, sacadas: 0,
});

export class MaldicionesEstado {
  malditos: MaldicionG[] = [];
  reliquias: ReliquiaG[] = [];
  profanaciones: ProfanaG[] = [];
  pend: PendM[] = [];
  /** Última propuesta de consagrar por dios: [espíritu, día]. */
  propuesta: [number, number][] = [];
  /** Personas vistas (para los hijos nacidos de un maldito). */
  personas = -1;
  /** Última noche mirada (día) y último día con un guiso agrio. */
  noche = -1;
  agrioDia = -1;
  nextId = 1;
  stats: StatsMaldiciones = statsVacias();

  serialize(): ArrayBuffer {
    return new TextEncoder().encode(JSON.stringify({ f: MALDICIONES_FORMAT, ...this })).buffer as ArrayBuffer;
  }

  static deserialize(buf: ArrayBuffer): MaldicionesEstado {
    let o: Record<string, unknown>;
    try {
      o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    } catch {
      throw new Error("Bloque de las maldiciones dañado.");
    }
    if (!o || o.f !== MALDICIONES_FORMAT) throw new Error(`Bloque de las maldiciones de otro formato (${String(o?.f)}).`);
    const s = new MaldicionesEstado();
    const self = s as unknown as Record<string, unknown>;
    for (const k of Object.keys(o)) if (k !== "f" && k in self) self[k] = o[k];
    s.stats = { ...statsVacias(), ...(o.stats as Partial<StatsMaldiciones>) };
    return s;
  }
}

/** Lo que la ficha dice de un maldito (`PersonMsg.maldicion`). */
export interface MaldicionFicha {
  titulo: string;
  porque: string;
  levantar: string;
  sabida: boolean;
  apartado: boolean;
}

/** Lo que el panel 🗿 muestra (`PantheonMsg.maldiciones`). */
export interface MaldicionesPanel {
  malditos: { persona: number; nombre: string; mal: string; dios: string; causa: string; levantar: string; sabida: boolean; apartado: boolean }[];
  reliquias: { nid: number; nombre: string; dios: number; diosNombre: string }[];
  /** Dioses despiertos con altar a los que se les puede proponer una reliquia (hay pieza libre). */
  proponer: { dios: number; nombre: string }[];
}

export class Maldiciones {
  st: MaldicionesEstado;
  version = 0;
  /** El cuerpo del Mudado (las criaturas): con fauna fantástica, la tabla; sin ella, ninguno (una fiera). */
  mudado: MudadoHook;
  private registrado = false;
  /** Agentes de los Desvelados que no están apartados (se rearma con `cacheV`). */
  private desAg: number[] = [];
  private cacheV = -1;
  private cambios = 0;

  constructor(
    readonly sim: Sim,
    readonly sys: SystemsState | null,
    readonly dioses: Dioses,
    st?: MaldicionesEstado,
  ) {
    this.st = st ?? new MaldicionesEstado();
    this.mudado = faunaFantasticaOf(sim) ? { cuerpo: (e) => CUERPO_DE_ESFERA[e] } : MUDADO_SIN_CRIATURAS;
    if (st) this.registrar();
  }

  get dia(): number {
    return Math.floor(this.sim.tick / DIA) + 1;
  }
  get rng(): Rng {
    return this.sim.stream(MALDICION_STREAM);
  }
  get pe(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }

  registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(MALDICIONES_BLOB, () => this.st.serialize());
    if (this.st.personas < 0) this.st.personas = this.pe?.count ?? 0;
  }

  cambio(): void {
    this.version++;
    this.cambios++;
  }

  /** Agente vivo y en detalle de una persona, o -1. */
  agente(p: number): number {
    const pe = this.pe;
    if (!pe || p < 0 || p >= pe.count || pe.dead[p]) return -1;
    const a = pe.agentOf[p];
    const ag = this.sim.agents;
    return a >= 0 && a < ag.count && ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead ? a : -1;
  }

  /** El adulto vivo más cercano a una casilla (quien cumple la orden), o -1. */
  cercano(pos: number): number {
    const so = sociedadOf(this.sim);
    const m = this.sim.map;
    let best = -1;
    let bd = 1 << 30;
    for (const p of so?.adultos() ?? []) {
      const a = this.agente(p);
      if (a < 0) continue;
      const q = this.sim.agents.pos[a];
      const d = Math.abs(m.xOf(q) - m.xOf(pos)) + Math.abs(m.yOf(q) - m.yOf(pos)) + 4 * Math.abs(m.zOf(q) - m.zOf(pos));
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  malditoDe(p: number): MaldicionG | undefined {
    return this.st.malditos.find((m) => m.persona === p);
  }

  /** Cómo se levanta esta maldición, en palabras. */
  levantar(m: MaldicionG): string {
    const D = this.dioses.nombre(m.dios);
    const T = MALDICIONES_MD3;
    return m.por === "altar" ? fill(T.levantaAltar, { dios: D }) : m.por === "reliquia" ? fill(T.levantaReliquia, { pieza: this.nombrePieza(m.nid), dios: D }) : fill(T.levantaLinaje, { dios: D });
  }

  nombrePieza(nid: number): string {
    return this.st.reliquias.find((r) => r.nid === nid)?.nombre ?? this.ultimoNombre.get(nid) ?? "la reliquia";
  }
  /** Nombres de las reliquias sacadas (para la carta y la ficha). No se guarda: se rearma del registro de profanaciones. */
  readonly ultimoNombre = new Map<number, string>();

  // ---------------------------------------------------------------- profanar y maldecir

  /**
   * Una profanación de un dios despierto: queda en la crónica y su maldición cae sobre `persona` el mismo día.
   * `avisada`: hubo aviso antes (tarjeta o carta). MD6 la usa para santuarios y siervas (k "otra").
   */
  profanar(e: number, k: ProfanaG["k"], causa: string, persona: number, casilla: number, orden: boolean, avisada: boolean, nid = 0): void {
    if (!this.dioses.despierto(e)) return;
    const sim = this.sim;
    this.registrar();
    this.st.profanaciones.push({ dia: this.dia, dios: e, k, persona, avisada, orden, causa: causa.slice(0, 120) });
    if (this.st.profanaciones.length > PROFANA_LOG) this.st.profanaciones.shift();
    this.st.stats.profanaciones++;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: persona >= 0 ? persona : undefined, s: `profanacion:${k}`, x: `${nombre1(sim, persona)}: ${causa}`.slice(0, 100) });
    rarezasOf(sim)?.st.ganchos.push(ganchoArcano("profanacion", k, persona, casilla, sim.tick));
    if (persona >= 0) this.maldecir(persona, e, k === "reliquia" ? "reliquia" : "altar", causa, orden, nid, casilla);
    this.cambio();
  }

  /** La maldición sobre `p` (una por persona: si ya está maldito, la nueva no cae). */
  maldecir(p: number, e: number, por: MaldicionG["por"], causa: string, orden: boolean, nid = 0, casilla = -1, padre = "", fija?: MaldicionK): MaldicionG | null {
    if (this.malditoDe(p)) return null;
    const sim = this.sim;
    this.registrar();
    const r = this.rng;
    const base = MALDICION_DE_ESFERA[this.dioses.esferaDe(e)];
    const k: MaldicionK = fija ?? (r.int(3) === 0 ? MALDICIONES[r.int(MALDICIONES.length)] : base);
    const m: MaldicionG = {
      persona: p, k, dios: e, causa: causa.slice(0, 120), dia: this.dia, sabida: false, carta: true, id: this.st.nextId++, por, nid,
      desde: sim.tick, noches: 0, agrios: 0, apartado: false, mudaDia: -1,
      ...(por === "linaje" ? { linaje: true } : {}),
    };
    this.st.malditos.push(m);
    this.st.stats.maldiciones++;
    const T = MALDICIONES_MD3;
    const def = MALDICIONES_DEF[k];
    const D = this.dioses.nombre(e);
    const A = nombre1(sim, p);
    const cadena: Eslabon[] = [{ hecho: sim.tick, causa: m.causa }];
    if (orden) cadena.push({ hecho: sim.tick, causa: T.ordenTuya });
    const prof = this.st.profanaciones[this.st.profanaciones.length - 1];
    if (prof && prof.avisada && por !== "linaje") cadena.push({ hecho: sim.tick, causa: T.avisada });
    const lev = this.levantar(m);
    if (por === "linaje") {
      sim.addCard({
        title: T.linajeTitulo,
        text: fill(T.linajeTexto, { "a.nombre": A, mal: def.nombre, padre, dios: D, levantar: lev }).slice(0, 230),
        options: [], gravity: "mala", personId: p, spiritId: e, source: `maldicion:${k}:linaje`,
        cause: cadena.map((c) => c.causa).join(" "), porque: cadena.map((c) => c.causa),
      });
    } else {
      const card = sim.addCard({
        title: fill(T.cartaTitulo, { mal: def.nombre }).slice(0, 32),
        text: fill(T.cartaTexto, { dios: D, "a.nombre": A, causa: `${m.causa}${orden ? ` ${T.ordenTuya}` : ""}`, efecto: def.efecto, levantar: lev }).slice(0, 230),
        options: [T.prometer, T.dejar],
        auto: 1,
        gravity: "mala",
        personId: p,
        spiritId: e,
        source: `maldicion:${k}:cae`,
        cause: cadena.map((c) => c.causa).join(" "),
        porque: cadena.map((c) => c.causa),
        ...(casilla >= 0 ? { lugar: casilla } : {}),
      });
      this.st.pend.push({ card, tipo: "maldicion", id: m.id, dios: e });
    }
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: p, s: `maldicion:${k}:${por === "linaje" ? "hijo" : "cae"}`, x: `${D} maldijo a ${A}: ${def.nombre}.`.slice(0, 100) });
    rarezasOf(sim)?.st.ganchos.push(ganchoArcano("maldicion", k, p, casilla, sim.tick));
    this.cambio();
    return m;
  }

  /** La maldición se levanta (rehecho el altar, devuelta la reliquia o un voto). */
  levantarla(m: MaldicionG, porQue: string): void {
    const sim = this.sim;
    this.st.malditos = this.st.malditos.filter((x) => x !== m);
    this.st.pend = this.st.pend.filter((x) => !((x.tipo === "maldicion" || x.tipo === "sabida") && x.id === m.id));
    this.st.stats.levantadas++;
    const T = MALDICIONES_MD3;
    const txt = fill(T.levantada, { dios: this.dioses.nombre(m.dios), "a.nombre": nombre1(sim, m.persona), por: porQue });
    sim.addCard({ title: T.levantadaTitulo, text: txt.slice(0, 230), options: [], gravity: "buena", personId: m.persona, spiritId: m.dios, source: `maldicion:${m.k}:levanta` });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: m.persona, s: `maldicion:${m.k}:levanta`, x: txt.slice(0, 100) });
    this.cambio();
  }

  // ---------------------------------------------------------------- las cartas

  elegir(card: number, opcion: number): void {
    const p = this.st.pend.find((x) => x.card === card);
    if (!p) return;
    this.st.pend = this.st.pend.filter((x) => x !== p);
    const T = MALDICIONES_MD3;
    if (p.tipo === "maldicion") {
      const m = this.st.malditos.find((x) => x.id === p.id);
      if (m && opcion === 0) {
        this.dioses.prometer(m.dios, T.votoReliquia, 60, m.persona, "ruego");
        this.levantarla(m, T.porVoto);
      }
    } else if (p.tipo === "sabida") {
      const m = this.st.malditos.find((x) => x.id === p.id);
      if (m && opcion === 0) {
        m.apartado = true;
        this.st.stats.apartados++;
        this.sim.say(`${nombre1(this.sim, m.persona)}: ${m.k === "seco" ? T.apartadoSeco : T.apartadoDuerme}`.slice(0, 120));
      }
    } else instalarReliquias.elegir(this, p, opcion);
    this.cambio();
  }

  /** Para reliquias.ts: una carta que espera respuesta. */
  esperar(p: PendM): void {
    this.st.pend.push(p);
  }

  // ---------------------------------------------------------------- la pasada del día

  dia1(): void {
    const st = this.st;
    if (!st.malditos.length && !st.reliquias.length && !this.dioses.despiertos().length) return;
    diaReliquias(this);
    if (!st.malditos.length) return;
    const sim = this.sim;
    const pe = this.pe;
    const ctx = eventsOf(sim)?.ctx ?? null;
    const T = MALDICIONES_MD3;
    for (const m of st.malditos.slice()) {
      // Murió maldito: no se levanta nadie (pregunta abierta); queda dicho.
      if (pe && (m.persona >= pe.count || pe.dead[m.persona])) {
        st.malditos = st.malditos.filter((x) => x !== m);
        st.stats.muertos++;
        const x = fill(T.murio, { "a.nombre": nombre1(sim, m.persona) });
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: m.persona, s: `maldicion:${m.k}:muere`, x: x.slice(0, 100) });
        rarezasOf(sim)?.st.ganchos.push(ganchoArcano("maldicion", "muerto", m.persona, -1, sim.tick));
        this.cambio();
        continue;
      }
      // Lo que la levanta.
      if (m.por === "altar") {
        const al = this.dioses.altarDe(m.dios);
        if (al && al.desde > m.desde) {
          this.levantarla(m, T.porAltar);
          continue;
        }
      }
      // Lo que se nota.
      if (ctx) {
        if (m.k === "desvelado") addMoodThought(ctx, m.persona, T.animo.desvelado, -3, DIARIO);
        else addMoodThought(ctx, m.persona, T.animo.maldito, -2, DIARIO);
        if (m.apartado) addMoodThought(ctx, m.persona, T.animo.apartado, -3, DIARIO);
      }
      if (m.k === "seco" && !m.apartado) this.secoBancales(m);
      // La colonia lo ve.
      if (!m.sabida && (m.k === "desvelado" ? m.noches >= SABE_NOCHES : m.k === "seco" ? m.agrios >= SABE_AGRIOS : m.noches >= SABE_MUDAS)) this.sabida(m);
      if (m.sabida && !m.apartado && ctx) {
        for (const p of sociedadOf(sim)?.adultos() ?? []) if (p !== m.persona) addMoodThought(ctx, p, T.animo.teme, -1, DIARIO);
      }
    }
    this.linaje();
  }

  private sabida(m: MaldicionG): void {
    const sim = this.sim;
    const T = MALDICIONES_MD3;
    m.sabida = true;
    this.st.stats.sabidas++;
    const def = MALDICIONES_DEF[m.k];
    const A = nombre1(sim, m.persona);
    const card = sim.addCard({
      title: T.sabidaTitulo,
      text: fill(T.sabidaTexto, { "a.nombre": A, mal: def.nombre, seVio: T.seVio[m.k] }).slice(0, 230),
      options: [T.apartar, T.queSiga],
      auto: 1,
      gravity: "neutra",
      personId: m.persona,
      spiritId: m.dios,
      source: `maldicion:${m.k}:sabida`,
      porque: [m.causa, T.seVio[m.k]],
      cause: `${m.causa} ${T.seVio[m.k]}`,
    });
    this.st.pend.push({ card, tipo: "sabida", id: m.id, dios: m.dios });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: m.persona, s: `maldicion:${m.k}:sabida`, x: `Se supo: ${A} es ${def.nombre}.`.slice(0, 100) });
    this.cambio();
  }

  /** El bancal que cuida el Seco no crece: se le quita lo que creció hoy. */
  private secoBancales(m: MaldicionG): void {
    const hu = huertosOf(this.sim);
    if (!hu) return;
    for (const b of hu.bancales) if (b.carer === m.persona && b.stage >= 1 && b.stage <= 3 && b.growth > 0) b.growth = Math.max(0, b.growth - b.pct);
  }

  /** Los hijos que nacen de un maldito (solo con `maldicionLinaje`): la mitad la heredan, con su carta al nacer. */
  private linaje(): void {
    const pe = this.pe;
    if (!pe) return;
    const st = this.st;
    if (st.personas < 0) st.personas = pe.count;
    if (pe.count <= st.personas) return;
    const desde = st.personas;
    st.personas = pe.count;
    if (!this.dioses.dif.maldicionLinaje) return;
    for (let q = desde; q < pe.count; q++) {
      if (pe.dead[q]) continue;
      const madre = pe.mother[q] - 1;
      const padre = pe.father[q] - 1;
      const mm = madre >= 0 ? this.malditoDe(madre) : undefined;
      const mp = padre >= 0 ? this.malditoDe(padre) : undefined;
      const m = mm ?? mp;
      if (!m || this.rng.int(2) !== 0) continue;
      // La misma de su padre o su madre.
      if (this.maldecir(q, m.dios, "linaje", m.causa, false, 0, -1, mm ? "madre" : "padre", m.k)) st.stats.linaje++;
    }
  }

  // ---------------------------------------------------------------- la noche

  /** Unas veces por día: de noche, lo del Desvelado y el Mudado; todo el día, el Seco apartado lejos de la cocina. */
  pasada(): void {
    const st = this.st;
    if (!st.malditos.length) return;
    const sim = this.sim;
    if (this.sys) {
      for (const m of st.malditos) {
        if (m.k !== "seco" || !m.apartado) continue;
        const a = this.agente(m.persona);
        const j = a >= 0 ? sim.agents.job[a] : -1;
        if (j >= 0) {
          const kind = this.sys.jobs.kind[j];
          if (kind === JOB_COOK || isFarmJob(kind)) releaseJob(sim, this.sys, a);
        }
      }
    }
    if (!isNightTick(sim.tick)) return;
    const dia = this.dia;
    if (st.noche === dia) return;
    st.noche = dia;
    const ctx = eventsOf(sim)?.ctx ?? null;
    const T = MALDICIONES_MD3;
    for (const m of st.malditos) {
      const a = this.agente(m.persona);
      if (a < 0) continue;
      if (m.k === "desvelado") {
        m.noches++;
        st.stats.noches++;
        if (!m.apartado && ctx) for (const b of this.cerca(a, true)) addMoodThought(ctx, sim.agents.nameId[b], T.animo.malDormir, -3, DIARIO);
      } else if (m.k === "mudado" && (dia + m.dios * 3) % NOCHE_CADA === 0) {
        m.noches++;
        m.mudaDia = dia;
        st.stats.mudas++;
        const ag = sim.agents;
        if (ag.fatigue[a] < 180) ag.fatigue[a] = 180; // despierta cansado
        if (ctx) {
          addMoodThought(ctx, m.persona, T.animo.mudado, -4, DIARIO);
          if (!m.apartado) for (const b of this.cerca(a, true)) addMoodThought(ctx, ag.nameId[b], T.animo.anduvo, -2, DIARIO);
        }
        const D = this.dioses.nombre(m.dios);
        const x = fill(T.muda, { "a.nombre": nombre1(sim, m.persona), cuerpo: this.cuerpoTexto(m), dios: D });
        if (m.noches === 1) sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: m.persona, s: "maldicion:mudado:noche", x: x.slice(0, 100) });
        this.cambio();
      }
    }
  }

  /** La especie en que anda el Mudado (una de las 14 si hay criaturas; si no, una fiera de la fauna). */
  cuerpo(m: MaldicionG): number {
    return this.mudado.cuerpo(this.dioses.esferaDe(m.dios)) ?? SP_GARRON;
  }
  cuerpoTexto(m: MaldicionG): string {
    const n = SPECIES[this.cuerpo(m)]?.name;
    return n ? `un ${n}` : MALDICIONES_MD3.fiera;
  }

  /** Agentes que duermen (o todos, si `durmiendo` es falso) a `CERCA` casillas de `a`, en su nivel. */
  private cerca(a: number, durmiendo: boolean): number[] {
    const ag = this.sim.agents;
    const m = this.sim.map;
    const p = ag.pos[a];
    const out: number[] = [];
    for (let b = 0; b < ag.count; b++) {
      if (b === a || ag.tier[b] !== Tier.Detailed || ag.activity[b] === Activity.Dead) continue;
      if (durmiendo && ag.activity[b] !== Activity.Sleeping) continue;
      const q = ag.pos[b];
      if (m.zOf(q) === m.zOf(p) && Math.max(Math.abs(m.xOf(q) - m.xOf(p)), Math.abs(m.yOf(q) - m.yOf(p))) <= CERCA) out.push(b);
    }
    return out;
  }

  /** Agentes de los Desvelados que no están apartados (derivado, se rearma al cambiar algo). */
  desvelados(): number[] {
    if (this.cacheV !== this.cambios) {
      this.cacheV = this.cambios;
      this.desAg = [];
      for (const m of this.st.malditos)
        if (m.k === "desvelado") {
          const a = this.agente(m.persona);
          if (a >= 0) this.desAg.push(a);
        }
    }
    return this.desAg;
  }

  // ---------------------------------------------------------------- lo que se ve

  ficha(p: number): MaldicionFicha | null {
    const m = this.malditoDe(p);
    if (!m || !m.carta) return null;
    const def = MALDICIONES_DEF[m.k];
    return { titulo: fill(MALDICIONES_MD3.ficha.maldito, { mal: def.nombre }), porque: m.causa, levantar: this.levantar(m), sabida: m.sabida, apartado: m.apartado };
  }

  panel(): MaldicionesPanel | null {
    const st = this.st;
    const proponer = instalarReliquias.proponibles(this);
    if (!st.malditos.length && !st.reliquias.length && !proponer.length) return null;
    return {
      malditos: st.malditos.filter((m) => m.carta).map((m) => ({
        persona: m.persona, nombre: nombre1(this.sim, m.persona), mal: MALDICIONES_DEF[m.k].nombre, dios: this.dioses.nombre(m.dios), causa: m.causa,
        levantar: this.levantar(m), sabida: m.sabida, apartado: m.apartado,
      })),
      reliquias: st.reliquias.map((r) => ({ nid: r.nid, nombre: r.nombre, dios: r.dios, diosNombre: this.dioses.nombre(r.dios) })),
      proponer: proponer.map((e) => ({ dios: e, nombre: this.dioses.nombre(e) })),
    };
  }

  /** Lo que se suma a la foto de la vista 3D (MD5): malditos y reliquias del nivel. */
  foto(f: DiosesFoto, z0: number, z1: number): DiosesFoto {
    const st = this.st;
    if (!st.malditos.length && !st.reliquias.length) return f;
    const sim = this.sim;
    const m = sim.map;
    const enZ = (i: number) => i >= 0 && m.zOf(i) >= z0 && m.zOf(i) <= z1;
    const ma: number[] = [];
    const dia = this.dia;
    const noche = isNightTick(sim.tick);
    for (const x of st.malditos) {
      const a = this.agente(x.persona);
      if (a < 0 || !enZ(sim.agents.pos[a])) continue;
      ma.push(a, MALDICIONES.indexOf(x.k), x.k === "mudado" && noche && x.mudaDia === dia ? this.cuerpo(x) : -1);
    }
    const re: number[] = [];
    const por = new Map<number, number>();
    for (const r of st.reliquias) por.set(r.dios, (por.get(r.dios) ?? 0) + 1);
    for (const [e, n] of por) {
      const al = this.dioses.altarDe(e);
      if (al && enZ(al.pos)) re.push(al.pos, tintaDe(this.dioses.nombre(e)), n);
    }
    return { ...f, ...(ma.length ? { malditos: Int32Array.from(ma) } : {}), ...(re.length ? { reliquias: Int32Array.from(re) } : {}) };
  }
}

const modules = new WeakMap<Sim, Maldiciones>();

export function maldicionesOf(sim: Sim): Maldiciones | undefined {
  return modules.get(sim);
}

/**
 * Instala las maldiciones y las reliquias justo después de los dioses (`installDioses`). Envuelve, en la instancia:
 * `sociedad.quitarRito` (la profanación del altar), `dioses.tarjeta` y `dioses.foto`, `st.sleepHook`/`restHook`
 * (el Desvelado), `completeCook` (el Seco) y da `dioses.reliquiasHook` (el poder de las reliquias).
 */
export function installMaldiciones(sim: Sim, sys: SystemsState | null, dioses: Dioses): Maldiciones {
  const blob = sim.restoreBlobs?.[MALDICIONES_BLOB];
  let st: MaldicionesEstado | undefined;
  if (blob) {
    try {
      st = MaldicionesEstado.deserialize(blob);
    } catch {
      st = undefined; // bloque dañado: sin maldiciones (la partida carga igual)
    }
    delete sim.restoreBlobs![MALDICIONES_BLOB];
  }
  const mod = new Maldiciones(sim, sys, dioses, st);
  modules.set(sim, mod);
  sim.addSystem({ name: "maldiciones", period: TICKS_PER_DAY, offset: 457, run: () => mod.dia1() });
  sim.addSystem({ name: "maldiciones-noche", period: PASADA, offset: 89, run: () => mod.pasada() });
  sim.onCommand("choose", (_s, c) => {
    if (c.type === "choose") mod.elegir(c.card, c.option);
  });
  // La profanación del altar: quitarlo con su dios despierto (la tarjeta ya lo avisó).
  const so = sociedadOf(sim);
  if (so) {
    const quitar = so.quitarRito.bind(so);
    so.quitarRito = (pos: number) => {
      const e = dioses.espirituDeAltar(pos);
      const desp = e >= 0 && dioses.despierto(e);
      const aviso = desp ? dioses.tarjeta(pos) : null;
      const quien = desp ? mod.cercano(pos) : -1;
      const ok = quitar(pos);
      if (ok && desp) mod.profanar(e, "altar", fill(MALDICIONES_MD3.profanaAltar, { dios: dioses.nombre(e) }), quien, pos, true, !!aviso);
      return ok;
    };
  }
  const tarjeta = dioses.tarjeta.bind(dioses);
  dioses.tarjeta = (i: number) => {
    const t = tarjeta(i);
    const e = t ? dioses.espirituDeAltar(i) : -1;
    return t && e >= 0 && dioses.despierto(e) ? `${t} ${MALDICIONES_MD3.tarjeta}` : t;
  };
  const foto = dioses.foto.bind(dioses);
  dioses.foto = (z0: number, z1: number) => mod.foto(foto(z0, z1), z0, z1);
  // El Desvelado: nunca se acuesta ni se cansa; quien duerme cerca descansa la mitad.
  if (sys) {
    const sleep = sys.sleepHook;
    sys.sleepHook = (a: number) => {
      if (mod.st.malditos.length && mod.desvelados().includes(a)) {
        sim.agents.fatigue[a] = 0;
        return true;
      }
      return sleep ? sleep(a) : false;
    };
    const rest = sys.restHook;
    sys.restHook = (a: number) => {
      const b = rest ? rest(a) : 0;
      if (!mod.st.malditos.length) return b;
      const ds = mod.desvelados();
      if (!ds.length) return b;
      const m = sim.map;
      const p = sim.agents.pos[a];
      for (const d of ds) {
        const q = sim.agents.pos[d];
        if (m.zOf(q) === m.zOf(p) && Math.max(Math.abs(m.xOf(q) - m.xOf(p)), Math.abs(m.yOf(q) - m.yOf(p))) <= CERCA) {
          const mm = mod.malditoDe(sim.agents.nameId[d]);
          if (mm && !mm.apartado) return b - DUERME_PEOR;
        }
      }
      return b;
    };
  }
  // El Seco: lo que cocina se agria (se pierde la tanda).
  const sa = stoneAgeSystemOf(sim);
  if (sa) {
    const cook = sa.completeCook.bind(sa);
    sa.completeCook = (a: number) => {
      const m = mod.st.malditos.length ? mod.malditoDe(sim.agents.nameId[a]) : undefined;
      if (!m || m.k !== "seco" || m.apartado) return cook(a);
      const s = stoneAgeOf(sim);
      const c0 = s?.cooked ?? 0;
      cook(a);
      const dy = (s?.cooked ?? 0) - c0;
      if (s && dy > 0) {
        sim.stock.food -= dy;
        s.cooked -= dy;
        m.agrios++;
        mod.st.stats.agrios++;
        const ctx = eventsOf(sim)?.ctx;
        const dia = mod.dia;
        if (ctx && mod.st.agrioDia !== dia) {
          mod.st.agrioDia = dia;
          for (const p of sociedadOf(sim)?.adultos() ?? []) addMoodThought(ctx, p, MALDICIONES_MD3.animo.agrio, -2, DIARIO);
        }
        if (m.agrios === 1) sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: m.persona, s: "maldicion:seco:agrio", x: `El guiso de ${nombre1(sim, m.persona)} salió agrio.`.slice(0, 100) });
        mod.cambio();
      }
    };
  }
  instalarReliquias.instalar(mod, sim);
  return mod;
}

