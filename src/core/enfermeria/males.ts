/**
 * La enfermería, tramo E4 (2026-12-24): las enfermedades de personas y aislar ("Enfermería y zonas" en docs/diseno.md,
 * regla E11 y ficha E4; decisión "Enfermería E4: las enfermedades y aislar"; cimientos 7, 12, 16, 17, 18 y 19).
 *
 *  - TRES MALES CON CAUSA QUE SE LEE (catálogo en content/males.ts): la TOS (la traen una caravana que volvió de un clan
 *    con peste, los refugiados de un clan con peste, una criatura o el frío de dormir a la intemperie en invierno; se pega
 *    por cuarto), la FIEBRE DE CHARCA (dormir a dos casillas de agua quieta fuera del invierno) y el MAL DE TRIPA (lo
 *    crudo que se pudre en la despensa, beber de una charca baja, la carne con manchas de los sucesos raros). Cualquiera
 *    puede llamar `enfermar(p, mal, causa)` (el gancho de `EnfermeriaHook` y de events/heridas.ts).
 *  - DOS MOMENTOS, COMO LAS HERIDAS: con síntomas a la vista (tos, manta) y una carta de aviso en el primer caso de cada
 *    brote; a los `agravaDias` se mira si se agrava con `riesgoComplica(agravaPct + débil, atención)`; si no, sana. El
 *    agravado guarda cama (People.restHook), avisa con carta y su plazo, y al vencer muere SOLO por la vía de E3
 *    (`Muertes.desenlaceMal`: `muerteDesatencion` y `muerteAvisoMin` de la dificultad, la red de seguridad y la dureza),
 *    solo si es débil (mayor, niño chico o herido), con `riesgoMal(atención)` y nunca más de una muerte por mal al día.
 *    Caos en tres (2026-12-25, solo Desquiciado, `malMataSano`): también un adulto sano si NADIE lo atendió (`riesgoMal`
 *    sin atención, 40 %); la carta del agravado lo dice antes. En calmo y clásico, como antes.
 *  - CUIDADOS EN LA COLA DEL TRIAGE: el agravado sin atender hoy va en el tramo de la fiebre; el que tiene síntomas sin
 *    atender, como leve. Atender un mal es `JOB_ATENDER` (envío k = 2 de E1) con la misma cuenta de la atención (E5) y
 *    su saber (Hierba de la herida para la tos y la charca, Agua que hirvió para la tripa) y remedio (musgo, agua hervida).
 *  - AISLAR: la tos se pega por cuarto (el cuarto cerrado donde está a la hora de la pasada; fuera de un cuarto, a 4
 *    casillas), una vez por día. El aislado no la pega: va a un cuarto con destino "Aislar" del jugador (solo, si existe:
 *    marcarlo es la decisión) o, con la orden "Aislar a {n}", a una cama de curar libre en un cuarto cerrado. Queda ahí en
 *    reposo y duerme ahí. Nunca enferma más de la mitad de la colonia.
 *
 * Determinismo y huella: los detonantes del lugar (frío, charca, lo podrido, el agua baja, los que llegan) se tiran con
 * un hash sin estado (`hash3` de la semilla, el día y la persona): no gastan azar. El flujo "enfermeria" se pide solo con
 * enfermos (contagio, los dos momentos, la suerte de la atención). Lo que se guarda va en la clave `e4` del bloque
 * "enfermeria" solo si hubo un mal: SIN ENFERMEDAD NO HAY BLOQUE NUEVO NI CAMBIO DE `stateHash`.
 * Sequías, parte 5 ("Hambre y enfermedad", 2026-12-26; decisión "Sequías, parte 5" en docs/decisiones.md): quien lleva
 * días comiendo poco es débil como el mayor, el niño o el herido (`hambriento`: hambre ≥ HAMBRE_DEBIL, más de un día
 * sin comer cuando tocaba; o media ración de la sequía desde hace RACION_DEBIL_DIAS o más). Se enferma más fácil (el
 * frío y la charca por HAMBRE_X, el contagio por HAMBRE_X hasta CONTAGIO_MAX_HAMBRE), sana más lento (HAMBRE_SANA_PCT)
 * y, como débil, el mal puede llevárselo donde la dificultad deja (calmo nunca). Los refugiados de un clan al que la
 * sequía le secó la cosecha pueden traer la tos (`lleganConHambre`). `hambreHook` avisa a la sequía (el hilo).
 * Costo: una pasada por día por los colonos N0 (O(N) más, con enfermos de tos, O(enfermos × N)) y una mirada por enfermo
 * en la pasada de cada hora de E1.
 */
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import { Tile } from "../map";
import type { PathFinder } from "../path";
import type { SystemsState } from "../systems/state";
import { People } from "../people";
import { CHILD_WORK_AGE } from "../people/life";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR, dateOf } from "../calendar";
import { eventsOf } from "../events";
import { hash3 } from "../world/noise";
import { HechoTipo } from "../cronica/api";
import { obrasOf } from "../systems/obras";
import { stoneAgeOf } from "../systems/stoneage";
import { climateOf } from "../systems/clima";
import { aguaOf, BasinKind, LOW_PCT } from "../systems/agua";
import { spoilageOf } from "../systems/lugar";
import { HEARTH_RADIUS, FATIGUE_SLEEP, HUNGER_EAT } from "../systems/tuning";
import { refreshSpeed } from "../systems/control";
import { releaseJob } from "../systems/jobs";
import { SKILL_MEDICINA } from "../systems/worktypes";
import { saberOf } from "../saber";
import { zonasOf } from "../zonas";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { MAL_NOMBRE, GRADO_NOMBRE } from "../../content/enfermeria";
import { MAL_DEF, MAL_CAUSA_DE, MALES_T as T, MAL_ART } from "../../content/males";
import { aPasado } from "../../content/voz";
import { FLUJO_ENFERMERIA, PUNTOS, MALES, riesgoComplica, riesgoMal, type Atencion, type Mal, type FaseMal, type EnfermoVista, type TramoTriage } from "./api";
import { atender, lineaAtencion, type Lugar, type Tratamiento0 } from "./atencion";
import type { Muertes } from "./muerte";
import type { Tratamientos } from "./tratar";

const DIA = TICKS_PER_DAY;
const HORA = DIA / 24;
/** Detonantes del lugar, en milésimas por persona y día (frío, charca) o en % por día para la colonia (lo podrido, el agua baja). */
export const FRIO_PM = 4;
export const CHARCA_PM = 6;
export const CHARCA_R = 2;
export const PODRIDO_MIN = 4;
export const PODRIDO_PCT_MAX = 15;
export const AGUA_BAJA_PCT = 4;
/** De los que llegan de un clan con peste reciente, % de que el primero traiga la tos. */
export const LLEGAN_PCT = 35;
/** Sequías, parte 5: de los que llegan con hambre de un clan con la cosecha seca, % de que el primero traiga la tos. */
export const LLEGAN_HAMBRE_PCT = 25;
/** Parte 5, `hambriento`: hambre desde la que se lleva más de un día sin comer cuando tocaba (come a 120; muere a 255). */
export const HAMBRE_DEBIL = 160;
/** Parte 5, `hambriento`: días de media ración de la sequía desde los que se cuenta como débil. */
export const RACION_DEBIL_DIAS = 7;
/** Parte 5: el hambriento enferma más fácil (frío, charca y contagio por tanto) y sana más lento (% del tiempo). */
export const HAMBRE_X = 2;
export const CONTAGIO_MAX_HAMBRE = 40;
export const HAMBRE_SANA_PCT = 150;
/** Contagio: % por día = base + por cada otro en el cuarto, con tope; fuera de un cuarto, cerca es a tantas casillas. */
export const CONTAGIO_BASE = 4;
export const CONTAGIO_POR = 3;
export const CONTAGIO_MAX = 25;
export const CERCA = 4;
/** La tos pasada no se vuelve a pegar en un año. */
const INMUNE = TICKS_PER_YEAR;
/** El primer cuarto de juego no hay detonantes del lugar (la colonia recién llega). */
const DESDE = TICKS_PER_SEASON;
/** Nuevos casos por detonantes del lugar en un día, como mucho. */
const NUEVOS_DIA = 2;
/** Cada cuánto el agravado pide otra atención (medio día, como la fiebre de E1). */
const OTRA = DIA / 2;
const XP = 40;
const NODOS = 6000;

const IDX = (id: string) => DESCUBRIMIENTOS.findIndex((d) => d.id === id);
const SAL = { frio: 11, charca: 12, podrido: 13, agua: 14, llegan: 15, quien: 16 } as const;

/** Un enfermo. */
export interface Enf {
  mal: Mal;
  t0: number;
  causa: string;
  /** Quien se la pegó (−1). */
  de: number;
  fase: FaseMal;
  hasta: number;
  /** Mejor atención (puntos, −1 nadie), la última y cuándo. */
  q: number;
  a: Atencion | null;
  ta: number;
  /** Dónde está aislado (casilla, −1 no) y si el jugador lo pidió. */
  ais: number;
  pide: boolean;
  /** Tick en que empezó a guardar cama (−1). */
  tc: number;
}

/** Un brote: el mal, el año del primer caso, cuántos enfermaron y cuántos murieron. */
interface Brote {
  anio: number;
  n: number;
  muertos: number;
}

/** Lo que el mal le pide a la enfermería de E1. */
export interface MalesCtx {
  sim: Sim;
  st: SystemsState;
  pf: PathFinder;
  muerte: Muertes;
  e2: Tratamientos;
  agente(p: number): number;
  lugarEn(i: number): Lugar;
  activar(): void;
  cambio(): void;
  conHierba(): boolean;
  camas(): readonly { pos: number; ocupa: number }[];
  /** Hay un envío de atender en curso a `p`: quién (persona) o −1. */
  atiende(p: number): number;
}

/** Sequías, parte 5: qué pasó con hambre (un hambriento enfermó, o llegaron con hambre y trajeron el mal). */
export type HambreMal = "enfermo" | "llegan";

export type GuardadoE4 = { e: unknown[]; inm: number[]; b: [string, number, number, number][]; um: number };

const primer = (sim: Sim, p: number) => (p >= 0 ? (sim.names[p] ?? "Alguien") : "Alguien").split(" ")[0];
const mayus = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const minus = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

export class Males {
  e = new Map<number, Enf>();
  inm = new Map<number, number>();
  brotes = new Map<Mal, Brote>();
  /** Tick de la última muerte por un mal (una por día como mucho). */
  ultMuerte = -DIA;
  /** Sequías, parte 5: avisa que `p` enfermó de `mal` con hambre (el hilo de la sequía). No se guarda: lo pone la sequía. */
  hambreHook: ((p: number, mal: Mal, k: HambreMal, causa: string) => void) | null = null;
  private llegando = false;

  constructor(readonly c: MalesCtx) {}

  private get sim(): Sim {
    return this.c.sim;
  }
  private get people(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }

  hay(): boolean {
    return this.e.size > 0 || this.inm.size > 0 || this.brotes.size > 0;
  }

  /** Tick de juego que se sigue usando como "año" en la crónica. */
  private anio(): number {
    return Math.floor(this.sim.tick / TICKS_PER_YEAR) + 1;
  }

  /** ¿Enfermos de algo, sin contar los que ya sanan? */
  enfermos(): number {
    let n = 0;
    for (const x of this.e.values()) if (x.fase < 2) n++;
    return n;
  }

  /** Tope: nunca más de la mitad de la colonia enferma. */
  private cabe(): boolean {
    return this.e.size + 1 <= Math.floor(Math.max(0, this.sim.agents.alive) / 2);
  }

  // ---------------------------------------------------------------- enfermar

  /** `p` enferma de `mal` por `causa`. `de`: quien se la pegó. false si no prendió. */
  enfermar(p: number, mal: Mal, causa: string, de = -1): boolean {
    const sim = this.sim;
    if (!MALES.includes(mal) || this.e.has(p) || this.c.agente(p) < 0) return false;
    const a = this.c.agente(p);
    if (sim.agents.tier[a] !== Tier.Detailed) return false;
    if (mal === "tos" && (this.inm.get(p) ?? -1) > sim.tick) return false;
    if (!this.cabe()) return false;
    this.c.activar();
    const d = MAL_DEF[mal];
    const now = sim.tick;
    this.e.set(p, { mal, t0: now, causa, de, fase: 0, hasta: now + Math.round(d.agravaDias * DIA), q: -1, a: null, ta: -1, ais: -1, pide: false, tc: -1 });
    const n = sim.names[p] ?? "Alguien";
    let b = this.brotes.get(mal);
    if (!b) {
      b = { anio: this.anio(), n: 0, muertos: 0 };
      this.brotes.set(mal, b);
      // El primer caso de un brote: el aviso antes del daño, con su causa.
      sim.addCard({
        title: T.titulo[mal](primer(sim, p)).slice(0, 32),
        text: T.texto(primer(sim, p), causa, d.agravaDias <= 1 ? 1 : 2, d.contagia).slice(0, 230),
        options: [],
        personId: p,
        gravity: "mala",
        source: "enfermeria:mal",
        cause: `${causa}.`.slice(0, 120),
      });
      sim.cronica?.record({ t: now, k: HechoTipo.Otro, i: 2, a: p, s: `enfermeria:mal:${mal}`, x: `${mayus(T.brote(MAL_ART[mal], b.anio))} empezó con ${n}: ${aPasado(minus(causa))}.` });
    }
    b.n++;
    sim.say(T.dice[mal](n));
    if (this.hambreHook && !this.llegando && this.hambriento(p)) this.hambreHook(p, mal, "enfermo", causa);
    this.c.cambio();
    return true;
  }

  // ---------------------------------------------------------------- débil y reposo

  /** ¿Es débil? (lo único que el mal puede matar). Devuelve el porqué o "". */
  debil(p: number): "anciano" | "nino" | "herido" | "hambriento" | "" {
    const pe = this.people;
    if (!pe) return "";
    if ((pe.lifeStage?.(p) ?? 1) === 2) return "anciano";
    if (pe.ageOf(p) < CHILD_WORK_AGE) return "nino";
    if (eventsOf(this.sim)?.ctx.injured(p)) return "herido";
    if (this.hambriento(p)) return "hambriento";
    return "";
  }

  /**
   * Sequías, parte 5: ¿lleva días comiendo poco? Medible y sin estado propio: su hambre pasó HAMBRE_DEBIL (más de un día
   * sin comer cuando le tocaba: solo pasa sin comida en la despensa), o la colonia va a media ración de la sequía desde
   * hace RACION_DEBIL_DIAS o más (`SystemsState.racionDesde`, que pone irse.ts).
   */
  hambriento(p: number): boolean {
    const a = this.c.agente(p);
    if (a < 0) return false;
    if (this.sim.agents.hunger[a] >= HAMBRE_DEBIL) return true;
    const st = this.c.st;
    return st.comerExtra > 0 && this.sim.tick - st.racionDesde >= RACION_DEBIL_DIAS * DIA;
  }

  /** Días que tarda en sanar `p` del todo (`dias` de base): más con hambre. */
  private sanaEn(p: number, dias: number): number {
    return Math.round((this.hambriento(p) ? (dias * HAMBRE_SANA_PCT) / 100 : dias) * DIA);
  }

  /** El motivo para no trabajar (People.restHook): guarda cama o está aislado. */
  reposo(p: number): string | null {
    if (this.e.size === 0) return null;
    const x = this.e.get(p);
    if (!x) return null;
    if (x.fase === 1) return T.reposo.agravado;
    if (x.ais >= 0) return T.reposo.aislado;
    return null;
  }

  /** ¿El colono `a` duerme donde está? (el aislado, en su lugar de aislar). */
  duermeAqui(a: number): boolean {
    if (this.e.size === 0) return false;
    const x = this.e.get(this.sim.agents.nameId[a]);
    return !!x && x.ais >= 0 && this.sim.agents.pos[a] === x.ais;
  }

  // ---------------------------------------------------------------- la pasada de cada hora (desde E1)

  pasada(): void {
    if (this.e.size === 0) return;
    const sim = this.sim;
    const now = sim.tick;
    for (const [p, x] of [...this.e]) {
      const a = this.c.agente(p);
      if (a < 0) {
        this.soltar(p, x);
        continue;
      }
      if (x.ais >= 0) this.alAislado(p, x, a);
      else if (this.quiereAislar(x)) this.aislar(p, x);
      if (now < x.hasta) continue;
      const d = MAL_DEF[x.mal];
      const n = sim.names[p] ?? "Alguien";
      if (x.fase === 0) {
        const deb = this.debil(p);
        const pct = Math.min(100, d.agravaPct + (deb ? d.debilPct : 0));
        const roll = sim.stream(FLUJO_ENFERMERIA).int(100);
        if (roll < riesgoComplica(pct, x.q >= 0 ? x.q : null)) this.agravar(p, x, deb);
        else {
          x.fase = 2;
          x.hasta = now + this.sanaEn(p, d.sanaDias);
          sim.say(T.mejora(n));
        }
        this.c.cambio();
        continue;
      }
      if (x.fase === 1) {
        this.desenlace(p, x, a);
        continue;
      }
      // Sanó.
      sim.say(T.sano(n, MAL_ART[x.mal]));
      this.soltar(p, x);
      if (x.mal === "tos") this.inm.set(p, now + INMUNE);
    }
  }

  private agravar(p: number, x: Enf, deb: string): void {
    const sim = this.sim;
    const d = MAL_DEF[x.mal];
    const now = sim.tick;
    const dif = this.c.muerte.dif();
    const dias = Math.max(d.desenlaceDias, Math.ceil(dif.muerteAvisoMin / 24));
    x.fase = 1;
    x.tc = now;
    x.hasta = now + dias * DIA;
    const ctx = eventsOf(sim)?.ctx;
    // Caos en tres (Desquiciado, `malMataSano`): sin atender, también puede llevarse a un adulto sano; la carta lo dice.
    const sano = !deb && dif.malMataSano && x.q < 0;
    const puede = (!!deb || sano) && dif.muerteDesatencion && !!ctx && !ctx.safetyNet && ctx.dureza.eventosMatan;
    const a = this.c.agente(p);
    if (a >= 0 && sim.agents.job[a] >= 0) {
      releaseJob(sim, this.c.st, a);
      this.c.st.extra.clearPath(a);
      sim.agents.activity[a] = Activity.Idle;
    }
    sim.addCard({
      title: T.agravaTitulo(primer(sim, p)).slice(0, 32),
      text: T.agravaTexto(primer(sim, p), MAL_NOMBRE[x.mal], dias, puede, deb ? T.debil[deb as "anciano"] : sano ? T.sinCuidar : "").slice(0, 230),
      options: [],
      personId: p,
      gravity: "mala",
      source: "herida:fiebre", // de vida o muerte: pausa también en "Solo lo importante" (autopause.ts)
      cause: `${x.causa}.`.slice(0, 120),
    });
  }

  /** El agravado al vencer su plazo: vive o, solo por la vía de E3, muere. */
  private desenlace(p: number, x: Enf, a: number): void {
    const sim = this.sim;
    const now = sim.tick;
    const n = sim.names[p] ?? "Alguien";
    const deb = this.debil(p);
    const horas = Math.round((now - x.tc) / HORA);
    const ev = eventsOf(sim);
    let muere = false;
    const sano = !deb && x.q < 0 && this.c.muerte.dif().malMataSano;
    if ((deb || sano) && now - this.ultMuerte >= DIA && ev?.ctx.hooks.kill) muere = this.c.muerte.desenlaceMal(horas, x.q >= 0 ? x.q : null);
    if (!muere || !ev?.ctx.hooks.kill) {
      x.fase = 2;
      x.hasta = now + this.sanaEn(p, 2);
      sim.say(T.vencio(n, MAL_ART[x.mal]));
      this.c.cambio();
      return;
    }
    const why = this.porque(p, x, deb);
    const b = this.brotes.get(x.mal);
    if (b) b.muertos++;
    this.ultMuerte = now;
    this.soltar(p, x);
    ev.ctx.hooks.kill(a, "enfermedad", why);
  }

  /** La causa entera de la muerte, con cláusulas verdaderas del momento. */
  porque(p: number, x: Enf, deb: string): string {
    const sim = this.sim;
    const partes: string[] = [x.causa, T.muerte.agravo];
    if (x.a && x.q >= 0) {
      partes.push(T.muerte.atendio(primer(sim, x.a.quien), GRADO_NOMBRE[x.a.grado]));
      if (x.a.falto) partes.push(T.muerte.faltaba(x.a.falto));
    } else partes.push(T.muerte.nadie);
    if (MAL_DEF[x.mal].contagia && x.ais < 0) partes.push(T.muerte.sinAislar);
    const b = this.brotes.get(x.mal);
    const fin = deb === "anciano" ? T.muerte.edad : deb === "nino" ? T.muerte.nino : deb === "herido" ? T.muerte.herido : deb === "hambriento" ? T.muerte.hambriento : T.muerte.sano;
    return `${mayus(partes.join("; "))}${b ? ` (${T.brote(MAL_ART[x.mal], b.anio)})` : ""}. ${fin}`;
  }

  private soltar(p: number, x: Enf): void {
    this.desaislar(p, x, false);
    this.e.delete(p);
    // El brote termina cuando no queda nadie con ese mal: la crónica lo nombra.
    let queda = false;
    for (const y of this.e.values()) if (y.mal === x.mal) queda = true;
    const b = this.brotes.get(x.mal);
    if (!queda && b) {
      this.brotes.delete(x.mal);
      const linea = T.broteFin(T.brote(MAL_ART[x.mal], b.anio), b.n, b.muertos);
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: b.muertos ? 3 : 2, s: `enfermeria:brote:${x.mal}`, x: linea });
      this.sim.say(linea);
    }
    this.c.cambio();
  }

  // ---------------------------------------------------------------- aislar

  /** Los cuartos con destino "Aislar" del jugador: sus casillas. */
  private cuartosAislar(): Int32Array[] {
    const zo = zonasOf(this.sim);
    if (!zo || !zo.destinos.length) return [];
    const ob = obrasOf(this.sim);
    const out: Int32Array[] = [];
    for (const d of zo.destinos) {
      if (d.d !== "aislar") continue;
      const t = ob?.cuartoCerrado(d.llave);
      if (t) out.push(t);
    }
    return out;
  }

  /** ¿Va a aislarse solo? (contagioso y, o lo pidió el jugador, o el jugador marcó un cuarto para aislar). */
  private quiereAislar(x: Enf): boolean {
    if (!MAL_DEF[x.mal].contagia || x.fase === 2) return false;
    return x.pide || this.cuartosAislar().length > 0;
  }

  /** Un lugar para aislar a `p`: una casilla libre de un cuarto "Aislar" o una cama de curar libre en un cuarto cerrado sin otros. */
  donde(p: number): { pos: number; cama: boolean } | null {
    const sim = this.sim;
    const m = sim.map;
    const a = this.c.agente(p);
    if (a < 0) return null;
    const from = sim.agents.pos[a];
    const usado = new Set<number>();
    for (const y of this.e.values()) if (y.ais >= 0) usado.add(y.ais);
    for (const t of this.cuartosAislar())
      for (let k = 0; k < t.length; k++) {
        const i = t[k];
        if (usado.has(i) || !m.walkable(i) || !(i === from || this.c.pf.reachable(from, i))) continue;
        return { pos: i, cama: false };
      }
    const ob = obrasOf(sim);
    const camas = this.c.camas();
    for (const c of camas) {
      if (c.ocupa >= 0 || usado.has(c.pos) || !m.walkable(c.pos)) continue;
      const t = ob?.cuartoCerrado(c.pos);
      if (!t) continue;
      if (camas.some((o) => o !== c && o.ocupa >= 0 && t.includes(o.pos))) continue;
      if (c.pos !== from && !this.c.pf.reachable(from, c.pos)) continue;
      return { pos: c.pos, cama: true };
    }
    return null;
  }

  private aislar(p: number, x: Enf): boolean {
    const sim = this.sim;
    const d = this.donde(p);
    if (!d) return false;
    x.ais = d.pos;
    if (d.cama) for (const c of this.c.camas()) if (c.pos === d.pos) (c as { ocupa: number }).ocupa = p;
    sim.say(T.aislado(sim.names[p] ?? "Alguien", d.cama ? T.dondeCama : T.dondeCuarto));
    const a = this.c.agente(p);
    if (a >= 0) this.ir(a, x.ais);
    this.c.cambio();
    return true;
  }

  private desaislar(p: number, x: Enf, decir: boolean): void {
    if (x.ais < 0) return;
    for (const c of this.c.camas()) if (c.pos === x.ais && c.ocupa === p) (c as { ocupa: number }).ocupa = -1;
    x.ais = -1;
    if (decir) this.sim.say(T.noAislado(this.sim.names[p] ?? "Alguien"));
  }

  /** El aislado vuelve a su lugar si se movió (o lo suelta si el lugar ya no sirve). */
  private alAislado(p: number, x: Enf, a: number): void {
    const sim = this.sim;
    if (!this.quiereAislar(x) || !sim.map.walkable(x.ais)) {
      this.desaislar(p, x, true);
      this.c.cambio();
      return;
    }
    const ag = sim.agents;
    if (ag.pos[a] === x.ais || ag.activity[a] === Activity.Sleeping || ag.activity[a] === Activity.Eating) return;
    const ex = this.c.st.extra;
    if (ex.hasPath(a) && ex.pathGoal[a] === x.ais) return;
    this.ir(a, x.ais);
  }

  private ir(a: number, to: number): void {
    const sim = this.sim;
    const ag = sim.agents;
    if (ag.pos[a] === to) return;
    const ph = this.c.pf.path(ag.pos[a], to, NODOS);
    if (!ph) return;
    if (ag.job[a] >= 0) releaseJob(sim, this.c.st, a);
    this.c.st.extra.setPath(a, ph, to);
    if (ph.length) ag.activity[a] = Activity.Walking;
    refreshSpeed(sim, this.c.st, a);
  }

  /** La orden del jugador: "Aislar a {n}" o "Dejar de aislar". */
  orden(p: number, si: boolean): void {
    const x = this.e.get(p);
    if (!x) return;
    if (si) {
      if (!MAL_DEF[x.mal].contagia || x.fase === 2) return;
      x.pide = true;
      if (x.ais < 0 && !this.aislar(p, x)) this.sim.say(`${T.sinDonde}.`);
    } else {
      x.pide = false;
      if (this.cuartosAislar().length === 0) this.desaislar(p, x, true);
    }
    this.c.cambio();
  }

  // ---------------------------------------------------------------- el triage y la atención

  /** ¿Espera atención? El tramo del triage, o null. */
  tramo(p: number): TramoTriage | null {
    const x = this.e.get(p);
    if (!x) return null;
    const now = this.sim.tick;
    if (x.fase === 1 && (x.ta < x.tc || now - x.ta >= OTRA)) return "fiebre";
    if (x.fase === 0 && !x.a) return "leve";
    return null;
  }

  /** Terminó una atención del mal de `p`, hecha por el colono `a` en la casilla `t`. */
  atendido(p: number, a: number, t: number): void {
    const sim = this.sim;
    const x = this.e.get(p);
    const people = this.people;
    if (!x || !people) return;
    const ag = sim.agents;
    const quien = ag.nameId[a];
    const lugar = this.c.lugarEn(t);
    let animo = 0;
    if (ag.fatigue[a] >= (FATIGUE_SLEEP * 4) / 5) animo -= 5;
    if (ag.hunger[a] >= HUNGER_EAT) animo -= 3;
    if (people.mood(quien) < -30) animo -= 5;
    const mano = { nombre: primer(sim, quien), medicina: people.skillLevel(quien, SKILL_MEDICINA), animo };
    const tr = this.tratar(quien, x.mal, lugar);
    const suerte = sim.stream(FLUJO_ENFERMERIA).int(17) - 8;
    const at = atender(quien, Math.floor(sim.tick / DIA) + 1, mano, lugar, tr.t, suerte);
    at.hecho = tr.hecho.slice();
    // La causa de E1 habla de heridas ("solo supo lavar y apretar"): en un mal, lo que hizo de verdad.
    at.causas = at.causas.map((c) => c.replace("solo supo lavar y apretar", `solo supo ${MAL_DEF[x.mal].soloSupo}`));
    if (tr.musgo && this.c.e2.musgo > 0) this.c.e2.musgo--;
    x.a = at;
    x.ta = sim.tick;
    x.q = Math.max(x.q, at.puntos);
    // Bien cuidado, el mal con síntomas sana antes (hasta un cuarto de lo que le quedaba para el primer momento).
    if (x.fase !== 1) x.hasta -= Math.floor(((x.hasta - sim.tick) * at.puntos) / 400);
    people.addXp(quien, SKILL_MEDICINA, XP);
    sim.say(T.atendio(mano.nombre, sim.names[p] ?? "alguien", GRADO_NOMBRE[at.grado]));
    this.c.cambio();
  }

  /** Lo que hace quien cuida un mal: el saber que lo cura (15) o solo cuidar (5), y el remedio (musgo, agua hervida). */
  tratar(quien: number, mal: Mal, lugar: Lugar): { t: Tratamiento0; hecho: string[]; musgo: boolean } {
    const d = MAL_DEF[mal];
    const sab = saberOf(this.sim);
    const k = IDX(d.sabe);
    const sabe = k >= 0 && !!sab && sab.knows(quien, k);
    let remedio = 0;
    let musgo = false;
    const hecho = (sabe ? d.hecho : d.hechoSolo).slice();
    if (d.musgo && this.c.conHierba() && this.c.e2.musgo > 0) {
      remedio += PUNTOS.musgo;
      musgo = true;
    }
    const kh = IDX("agua_hervida");
    if (kh >= 0 && sab?.knows(quien, kh) && lugar.agua && lugar.luz) remedio += PUNTOS.hervida;
    return { t: { saber: sabe ? PUNTOS.saber : PUNTOS.saberSolo, remedio, trat: ["reposo"], noSupo: sabe ? "" : d.noSupo }, hecho, musgo };
  }

  // ---------------------------------------------------------------- la pasada del día

  /** Una vez por día (desde E1, aunque la enfermería no haya empezado): los detonantes del lugar y el contagio. */
  delDia(): void {
    const sim = this.sim;
    const now = sim.tick;
    // Lo inmune vence.
    if (this.inm.size) for (const [p, h] of [...this.inm]) if (h <= now || this.c.agente(p) < 0) this.inm.delete(p);
    const ev = eventsOf(sim);
    if (!ev || now < DESDE || ev.ctx.safetyNet) return;
    this.detonantes();
    if (this.e.size) this.contagio();
  }

  /** Tirada sin estado (0..999) para la persona `p` hoy (no gasta azar: sin enfermedad, la partida no cambia). */
  private hash(p: number, sal: number): number {
    return hash3(this.sim.seed ^ 0x5e4a11, Math.floor(this.sim.tick / DIA), p, sal) % 1000;
  }

  private detonantes(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const m = sim.map;
    const pe = this.people;
    if (!pe || ag.alive < 4) return;
    const season = dateOf(sim.tick).season;
    const frio = !!climateOf(sim).cold[season];
    const sa = stoneAgeOf(sim);
    const agua = aguaOf(sim);
    const ob = obrasOf(sim);
    let nuevos = 0;
    ag.tierLists();
    const lista: number[] = [];
    for (let q = 0; q < ag.n0Count; q++) {
      const a = ag.n0[q];
      if (ag.activity[a] !== Activity.Dead) lista.push(a);
    }
    const caliente = (i: number) => {
      if (!sa) return false;
      for (let h = 0; h < sa.hearthPos.length; h++) {
        const hp = sa.hearthPos[h];
        if (sa.hearthFuel[h] > 0 && m.zOf(hp) === m.zOf(i) && Math.max(Math.abs(m.xOf(hp) - m.xOf(i)), Math.abs(m.yOf(hp) - m.yOf(i))) <= HEARTH_RADIUS) return true;
      }
      return false;
    };
    for (const a of lista) {
      if (nuevos >= NUEVOS_DIA) break;
      const p = ag.nameId[a];
      if (this.e.has(p)) continue;
      const pos = ag.pos[a];
      // Parte 5: con hambre, el frío y la charca prenden más fácil (la misma tirada, el umbral por HAMBRE_X).
      const xh = this.hambriento(p) ? HAMBRE_X : 1;
      // El frío: durmiendo a la intemperie en invierno, lejos del fuego.
      if (frio && m.zOf(pos) === 0 && ag.activity[a] === Activity.Sleeping && !caliente(pos) && this.hash(p, SAL.frio) < FRIO_PM * xh) {
        if (this.enfermar(p, "tos", MAL_CAUSA_DE.frio)) nuevos++;
        continue;
      }
      // La charca: la cama (o donde duerme) a dos casillas de agua quieta, fuera del invierno.
      if (!frio && agua && this.hash(p, SAL.charca) < CHARCA_PM * xh) {
        const bed = ob?.puestoDe(a) ?? -1;
        const k = this.charcaCerca(bed >= 0 ? bed : pos);
        if (k && this.enfermar(p, "charca", MAL_CAUSA_DE.charca(k))) nuevos++;
      }
    }
    if (!lista.length || nuevos >= NUEVOS_DIA) return;
    // Lo crudo que se pudre: uno de los que comen hoy.
    const sp = spoilageOf(sim);
    if (sp.loss >= PODRIDO_MIN && this.hash(-1, SAL.podrido) % 100 < Math.min(PODRIDO_PCT_MAX, sp.loss)) {
      const a = lista[this.hash(-2, SAL.quien) % lista.length];
      if (this.enfermar(ag.nameId[a], "tripa", MAL_CAUSA_DE.podrido(sp.loss))) nuevos++;
    }
    // El agua baja de una charca de la que se bebe.
    if (agua && nuevos < NUEVOS_DIA && this.hash(-3, SAL.agua) % 100 < AGUA_BAJA_PCT) {
      for (let b = 0; b < agua.n; b++) {
        if (agua.drinkers[b] <= 0 || agua.dry[b] || agua.kind[b] !== BasinKind.Charca) continue;
        if (Math.floor((agua.level[b] * 100) / Math.max(1, agua.cap[b])) >= LOW_PCT) continue;
        const a = lista[this.hash(-4, SAL.quien) % lista.length];
        this.enfermar(ag.nameId[a], "tripa", MAL_CAUSA_DE.aguaBaja(agua.nombre(b)));
        break;
      }
    }
  }

  /** El nombre de la charca quieta a CHARCA_R casillas de `i` (en su nivel), o "". */
  private charcaCerca(i: number): string {
    const agua = aguaOf(this.sim);
    if (!agua) return "";
    const m = this.sim.map;
    const z = m.zOf(i),
      x = m.xOf(i),
      y = m.yOf(i);
    for (let dy = -CHARCA_R; dy <= CHARCA_R; dy++)
      for (let dx = -CHARCA_R; dx <= CHARCA_R; dx++) {
        if (!m.inBounds(x + dx, y + dy, z)) continue;
        const j = m.idx(x + dx, y + dy, z);
        if (m.tiles[j] !== Tile.Water || !agua.liveWater(j)) continue;
        const b = agua.basinAt(j);
        if (b >= 0 && (agua.kind[b] === BasinKind.Charca || agua.kind[b] === BasinKind.Caverna)) return agua.nombre(b);
      }
    return "";
  }

  /** La tos se pega por cuarto (o por cercanía fuera de los cuartos), una vez por día. El aislado no la pega. */
  private contagio(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const m = sim.map;
    const ob = obrasOf(sim);
    const fuentes: number[] = [];
    for (const [p, x] of this.e) if (MAL_DEF[x.mal].contagia && x.fase < 2 && x.ais < 0) fuentes.push(p);
    if (!fuentes.length) return;
    ag.tierLists();
    const rng = sim.stream(FLUJO_ENFERMERIA);
    for (const p of fuentes) {
      const a = this.c.agente(p);
      if (a < 0) continue;
      const pos = ag.pos[a];
      const tiles = ob?.cuartoCerrado(pos) ?? null;
      const cand: number[] = [];
      for (let q = 0; q < ag.n0Count; q++) {
        const b = ag.n0[q];
        const pid = ag.nameId[b];
        if (b === a || ag.activity[b] === Activity.Dead || this.e.has(pid) || (this.inm.get(pid) ?? -1) > sim.tick) continue;
        const bp = ag.pos[b];
        if (m.zOf(bp) !== m.zOf(pos)) continue;
        const cerca = tiles ? tiles.includes(bp) : Math.max(Math.abs(m.xOf(bp) - m.xOf(pos)), Math.abs(m.yOf(bp) - m.yOf(pos))) <= CERCA;
        if (cerca) cand.push(pid);
      }
      if (!cand.length) continue;
      const pct = Math.min(CONTAGIO_MAX, CONTAGIO_BASE + CONTAGIO_POR * cand.length);
      for (const q of cand) {
        if (!this.cabe()) return;
        // Parte 5: con hambre se pega más (la misma tirada: el azar que se gasta no cambia).
        const pq = this.hambriento(q) ? Math.min(CONTAGIO_MAX_HAMBRE, pct * HAMBRE_X) : pct;
        if (rng.int(100) < pq) this.enfermar(q, "tos", MAL_CAUSA_DE.contagio(primer(sim, p)), p);
      }
    }
  }

  /** Llegan personas de fuera (refugiados) de un clan con peste reciente: el primero puede traer la tos. */
  llegan(pids: readonly number[], clan: string): void {
    if (!pids.length) return;
    const p = pids[0];
    if (this.hash(p, SAL.llegan) % 100 < LLEGAN_PCT) this.enfermar(p, "tos", MAL_CAUSA_DE.refugiados(clan));
  }

  /**
   * Sequías, parte 5: llegan refugiados de un clan al que la sequía le secó la cosecha (vienen flacos y del camino): el
   * primero puede traer la tos. Hash sin estado, como `llegan`.
   */
  lleganConHambre(pids: readonly number[], clan: string): void {
    if (!pids.length) return;
    const p = pids[0];
    if (this.hash(p, SAL.llegan) % 100 >= LLEGAN_HAMBRE_PCT) return;
    const causa = MAL_CAUSA_DE.refugiadosHambre(clan);
    this.llegando = true;
    const prendio = this.enfermar(p, "tos", causa);
    this.llegando = false;
    if (prendio) this.hambreHook?.(p, "tos", "llegan", causa);
  }

  /** Vuelve una caravana propia de un clan con peste reciente: uno de los que van puede traer la tos. */
  vuelven(pids: readonly number[], destino: string): void {
    if (!pids.length) return;
    const p = pids[this.hash(pids[0], SAL.quien) % pids.length];
    if (this.hash(p, SAL.llegan) % 100 < LLEGAN_PCT) this.enfermar(p, "tos", MAL_CAUSA_DE.caravana(destino));
  }

  // ---------------------------------------------------------------- la ficha

  vista(p: number): EnfermoVista | null {
    const x = this.e.get(p);
    if (!x) return null;
    const sim = this.sim;
    const d = MAL_DEF[x.mal];
    const dif = this.c.muerte.dif();
    const puede = (!!this.debil(p) || (dif.malMataSano && x.q < 0)) && dif.muerteDesatencion;
    const dias = Math.max(1, Math.ceil((x.hasta - sim.tick) / DIA));
    const como = x.fase === 0 ? T.como.tose(dias) : x.fase === 1 ? (puede ? T.como.camaMorir : T.como.cama) : T.como.sana;
    const contagia = d.contagia && x.fase < 2;
    let aislado = "";
    let cama = false;
    if (x.ais >= 0) {
      cama = this.c.camas().some((c) => c.pos === x.ais);
      aislado = cama ? T.dondeCama : T.dondeCuarto;
    }
    const hayDonde = contagia && x.ais < 0 ? this.donde(p) !== null : false;
    return {
      mal: x.mal,
      causa: x.causa,
      fase: x.fase,
      como,
      contagia,
      aislado,
      puedeAislar: contagia && x.ais < 0 && hayDonde,
      ...(contagia && x.ais < 0 && !hayDonde ? { sinDonde: T.sinDonde } : {}),
      pedido: x.pide,
    };
  }

  /** La línea de la atención del mal (la misma de E1) o la de nadie. */
  lineaAtencion(p: number): string | null {
    const x = this.e.get(p);
    return x?.a ? lineaAtencion(x.a) : null;
  }

  /** El riesgo de morir ahora (%), solo para Mirar antes de tocar. */
  riesgo(p: number): number {
    const x = this.e.get(p);
    if (!x) return -1;
    if (x.fase === 0) return riesgoComplica(Math.min(100, MAL_DEF[x.mal].agravaPct + (this.debil(p) ? MAL_DEF[x.mal].debilPct : 0)), x.q >= 0 ? x.q : null);
    if (x.fase === 1) {
      const d = this.c.muerte.dif();
      return (this.debil(p) || (d.malMataSano && x.q < 0)) && d.muerteDesatencion ? riesgoMal(x.q >= 0 ? x.q : null) : 0;
    }
    return 0;
  }

  // ---------------------------------------------------------------- guardado (clave `e4` del bloque "enfermeria")

  guardar(): GuardadoE4 {
    return {
      e: [...this.e].map(([p, x]) => [p, x.mal, x.t0, x.causa, x.de, x.fase, x.hasta, x.q, x.a, x.ta, x.ais, x.pide ? 1 : 0, x.tc]),
      inm: [...this.inm].flatMap(([p, h]) => [p, h]),
      b: [...this.brotes].map(([k, b]) => [k, b.anio, b.n, b.muertos]),
      um: this.ultMuerte,
    };
  }

  cargar(v: unknown): void {
    this.e.clear();
    this.inm.clear();
    this.brotes.clear();
    this.ultMuerte = -DIA;
    if (!v || typeof v !== "object") return;
    const o = v as Partial<GuardadoE4>;
    const n = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) ? x | 0 : d);
    const esMal = (x: unknown): x is Mal => typeof x === "string" && (MALES as readonly string[]).includes(x);
    if (Array.isArray(o.e))
      for (const r of o.e) {
        if (!Array.isArray(r) || r.length < 13 || !esMal(r[1])) continue;
        const f = n(r[5]);
        this.e.set(n(r[0]), {
          mal: r[1],
          t0: n(r[2]),
          causa: typeof r[3] === "string" ? r[3] : "",
          de: n(r[4], -1),
          fase: (f === 1 || f === 2 ? f : 0) as FaseMal,
          hasta: n(r[6]),
          q: n(r[7], -1),
          a: r[8] && typeof r[8] === "object" ? (r[8] as Atencion) : null,
          ta: n(r[9], -1),
          ais: n(r[10], -1),
          pide: !!r[11],
          tc: n(r[12], -1),
        });
      }
    if (Array.isArray(o.inm)) for (let k = 0; k + 1 < o.inm.length; k += 2) this.inm.set(n(o.inm[k]), n(o.inm[k + 1]));
    if (Array.isArray(o.b)) for (const r of o.b) if (Array.isArray(r) && esMal(r[0])) this.brotes.set(r[0], { anio: n(r[1]), n: n(r[2]), muertos: n(r[3]) });
    this.ultMuerte = n(o.um, -DIA);
  }
}
