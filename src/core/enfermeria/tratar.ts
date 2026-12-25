/**
 * Tratamientos y saberes de curar (tramo E2 de "Enfermería y zonas" en docs/diseno.md: reglas E4, E7 y E8; fichas
 * E-V3, E-V4 y E-V6; cimientos 14, 19 y 21). David (2026-12-23): "Quiero que puedan morir, pero para eso tenemos que
 * desarrollar todo el tema de enfermería". Este tramo NO mata a nadie de nuevo (la muerte es E3): cambia qué se hace
 * sobre cada herida y qué queda después.
 *
 *  - LA CLASE DE LA HERIDA (`Injury.k`, E7): la pone quien hiere (`injure(…, clase)`: fieras y bestias muerden, el
 *    fuego quema, el derrumbe rompe huesos, el arma corta) o, si no la dijo, sale de la frase del origen
 *    (`claseDeOrigen`) o de la crónica. Solo con la enfermería instalada (sin ella, nada cambia).
 *  - EL TRATAMIENTO (`elegir`, la costura `Enfermeria.tratar` de E1): cada clase pide el suyo (`PIDE`): coser el corte
 *    (Hilo en la carne), entablillar el hueso (Hueso derecho y una tablilla), reposo para el golpe, musgo para la
 *    quemadura (Hierba de la herida y musgo en la pila), lavar la mordida (agua a mano) y sacar la punta (Cuchillo
 *    limpio, de la era siguiente: hoy no se sabe). Sin lo que pide, la atención pierde los 15 de saber y la tarjeta dice
 *    "faltó alguien que supiera …". El remedio: musgo (10), agua hervida junto al fuego con Agua que hirvió (+5) y el
 *    hueco del ungüento de la magia (`remedioHook`, MD4), tope 20.
 *  - LAS PILAS (cimiento 21: lo común se cuenta en pilas): el musgo de herida lo juntan cada día los que saben la Hierba
 *    (más donde hay agua: el lugar importa); la tablilla se hace en el momento de madera o hueso y vuelve al rincón al
 *    sanar; la muleta la talla quien tiene mejor mano para el cojo que no la tiene.
 *  - LAS SECUELAS (`secuelaFinal`, E8): la 9b propone (`secuelaDe`) y la enfermería decide AL SANAR, según cómo se
 *    trató: el hueso bien entablillado (atención buena o de maestro) suelda derecho y no deja cojera; sin tablilla, casi
 *    siempre cojea; el corte sin coser deja la cicatriz grande; la mordida que se pudrió deja la mano torpe.
 *  - MIRAR ANTES DE TOCAR: la ficha dice qué pide la herida y su riesgo en números (`mirar`).
 *
 * Determinismo: azar solo del flujo "enfermeria" (una tirada por herida grave que sana); personas en orden de inserción.
 * Estado dentro del bloque "enfermeria" (clave `e2`, opcional: un bloque de E1 sin ella empieza de cero). Costo: una
 * vuelta por los heridos graves en la pasada de E1 (cada 50 ticks) y una por las secuelas una vez por día.
 */
import { Activity, Tier } from "../agents";
import { Tile } from "../map";
import type { Sim } from "../sim";
import { People } from "../people";
import { TICKS_PER_DAY } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import type { Injury } from "../events/state";
import { WOUND, feverRisk, origenHerida } from "../events/heridas";
import { saberOf } from "../saber";
import { stoneAgeOf } from "../systems/stoneage";
import { vistaOf, OBJ_CURA } from "../systems/vista";
import { vistaGanchos } from "../systems/vista-ganchos";
import { obrasOf } from "../systems/obras";
import { SKILL_ARTESANIA } from "../systems/worktypes";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { SECUELAS, type SecuelaTipo } from "../../content/defensa";
import { CLASE_PIDE, DICE_E2, E6, MOMENTO_E2, NO_SUPO, SECUELA_E2 } from "../../content/enfermeria";
import { FLUJO_ENFERMERIA, HUESO_SIN_TABLILLA_PCT, MORDIDA_COMPLICA_PCT, PIDE, PUNTOS, riesgoComplica, conHierba, gradoDe, type ClaseHerida, type GradoAtencion, type Atencion, type Tratamiento } from "./api";
import type { Lugar, Tratamiento0 } from "./atencion";
import { claseDeOrigen } from "./clases";
import { dificultadDeSim } from "./muerte";

const DIA = TICKS_PER_DAY;

// ─── Los saberes de curar (content/saber.ts) ────────────────────────────────────────────────────────────────────────

export const SABER_HUESO = "hueso_derecho";
export const SABER_HILO = "hilo_carne";
export const SABER_HERVIDA = "agua_hervida";
export const SABER_MIRAR = "mirar_antes";
/** Lo que abre Mirar antes de tocar (`sim.saber.unlocked`). */
export const ABRE_DIAGNOSTICO = "diagnostico";
const idx = (id: string) => DESCUBRIMIENTOS.findIndex((d) => d.id === id);
const IDX_HUESO = idx(SABER_HUESO);
const IDX_HILO = idx(SABER_HILO);
const IDX_HERVIDA = idx(SABER_HERVIDA);
const IDX_HIERBA = idx("hierba_herida");

// ─── La clase de la herida (E7): en clases.ts (puro, lo importan los que hieren) ──────────────────────────────────────

export { claseDeOrigen, claseDeArmaGrande } from "./clases";

// ─── El tratamiento (E4, E5 y E7) ───────────────────────────────────────────────────────────────────────────────────

/** Lo que sabe quien atiende. */
export interface Sabe {
  hueso: boolean;
  hilo: boolean;
  hervida: boolean;
  /** La Hierba de la herida (la colonia la tiene abierta y quien atiende la sabe). */
  hierba: boolean;
}
/** Lo que hay a mano. */
export interface Hay {
  musgo: boolean;
  /** Una tablilla en el rincón o madera o hueso para hacerla. */
  tablilla: boolean;
  agua: boolean;
  /** Fuego cerca (para hervir el agua). */
  fuego: boolean;
  /** Puntos de remedio de otro lado (el ungüento de la magia, MD4); 0 sin nada. */
  unguento: number;
}
/** El tratamiento elegido y lo que gasta. */
export interface Eleccion extends Tratamiento0 {
  gastaMusgo: boolean;
  gastaTablilla: boolean;
}

/**
 * Qué hace quien atiende sobre una herida de clase `clase` (null sin clase: lo de E1, lavar y apretar, y con la Hierba
 * el musgo). Puro. Sin lo que pide la clase, 5 de saber (solo lava y aprieta) y lo que no supo hacer.
 */
export function elegir(clase: ClaseHerida | null, sabe: Sabe, hay: Hay): Eleccion {
  const trat: Tratamiento[] = [];
  let saber: number = PUNTOS.saberSolo;
  let noSupo = "";
  let gastaMusgo = false,
    gastaTablilla = false;
  let remedio = 0;
  const conMusgo = sabe.hierba && hay.musgo;
  if (clase === null) {
    trat.push("lavar", "apretar");
    if (sabe.hierba) saber = PUNTOS.saber;
  } else {
    const pide = PIDE[clase];
    if (pide !== "lavar" || hay.agua) trat.push("lavar");
    trat.push("apretar");
    switch (pide) {
      case "coser":
        if (sabe.hilo) (saber = PUNTOS.saber), trat.push("coser");
        break;
      case "entablillar":
        if (sabe.hueso && hay.tablilla) (saber = PUNTOS.saber), trat.push("entablillar"), (gastaTablilla = true);
        break;
      case "reposo":
        saber = PUNTOS.saber;
        trat.push("reposo");
        break;
      case "musgo":
        if (conMusgo) saber = PUNTOS.saber;
        break;
      case "lavar":
        if (hay.agua) saber = PUNTOS.saber;
        break;
      default:
        // "sacar" (la punta) pide Cuchillo limpio, de la era siguiente (E6): hoy nadie lo sabe.
        break;
    }
    if (saber < PUNTOS.saber && !(pide === "entablillar" && sabe.hueso)) noSupo = NO_SUPO[clase];
  }
  if (conMusgo) {
    remedio += PUNTOS.musgo;
    trat.push("musgo");
    gastaMusgo = true;
  }
  if (sabe.hervida && hay.agua && hay.fuego) {
    remedio += PUNTOS.hervida;
    trat.push("hervida");
  }
  remedio = Math.min(PUNTOS.remedio, remedio + Math.max(0, hay.unguento | 0));
  return { saber, remedio, trat, noSupo, gastaMusgo, gastaTablilla };
}

// ─── Las secuelas (E8) ──────────────────────────────────────────────────────────────────────────────────────────────

/** Cómo se curó una herida grave. */
export interface ComoSano {
  clase: ClaseHerida | null;
  /** Se entablilló, se cosió, se lavó (con agua). */
  ent: boolean;
  cos: boolean;
  lav: boolean;
  /** Grado de la mejor atención (null: nadie la atendió). */
  grado: GradoAtencion | null;
  /** Se complicó (fiebre). */
  inf: boolean;
}

/** % de que quede secuela propia (sin propuesta de la 9b), según cómo se curó. */
export const SECUELA_PCT = {
  /** Hueso sin tablilla: casi siempre cojea. */
  huesoSin: 75,
  /** Hueso entablillado con atención torpe o sencilla. */
  huesoMal: 40,
  /** Corte grave sin coser: la cicatriz grande. */
  corteSin: 50,
  /** Mordida que se pudrió: la mano torpe. */
  mordidaInf: 60,
} as const;

const bien = (g: GradoAtencion | null) => g === "buena" || g === "maestro";

/**
 * La secuela que queda (null: ninguna). `propuesta`: la de la 9b (una de cada tres graves del choque), que esto decide;
 * sin propuesta, la que deja la herida misma. `tirada` 0..99 (del flujo "enfermeria"). Puro.
 */
export function secuelaFinal(c: ComoSano, propuesta: SecuelaTipo | null, tirada: number): SecuelaTipo | null {
  if (propuesta) {
    switch (propuesta) {
      case "cojera":
        // El hueso bien entablillado suelda derecho (E8: "no deja cojera").
        return c.ent && bien(c.grado) ? null : "cojera";
      case "mano":
        return c.cos && bien(c.grado) && !c.inf ? null : "mano";
      case "cara":
        return c.cos && bien(c.grado) ? null : "cara";
      default:
        return propuesta; // el ojo no lo devuelve nadie
    }
  }
  switch (c.clase) {
    case "hueso":
      if (c.ent && bien(c.grado)) return null;
      return tirada < (c.ent ? SECUELA_PCT.huesoMal : SECUELA_PCT.huesoSin) ? "cojera" : null;
    case "corte":
      return !c.cos && tirada < SECUELA_PCT.corteSin ? "cara" : null;
    case "mordida":
      return c.inf && tirada < SECUELA_PCT.mordidaInf ? "mano" : null;
    default:
      return null;
  }
}

// ─── El estado (dentro del bloque "enfermeria") ─────────────────────────────────────────────────────────────────────

/** Musgo que cabe en la pila (con el rincón, el doble). */
export const MUSGO_MAX = 6;
/** Tablillas que esperan en el rincón. */
export const TABLILLAS_MAX = 4;

/** Lo que E2 recuerda de una herida grave hasta que sana. */
interface R2 {
  k: ClaseHerida | null;
  /** La secuela que propuso la 9b (o null). */
  prop: SecuelaTipo | null;
  ent: number;
  cos: number;
  lav: number;
  /** Puntos de la mejor atención (−1 nadie). */
  pts: number;
  inf: number;
  /** Lleva una tablilla puesta. */
  tb: number;
}

/** Una secuela que dejó una herida y la muleta que se le talló (autor, −1 ninguna). */
export interface Secuela2 {
  p: number;
  k: SecuelaTipo;
  dia: number;
  mu: number;
}

export interface GuardadoE2 {
  r: [number, ClaseHerida | null, SecuelaTipo | null, number, number, number, number, number, number][];
  musgo: number;
  tabl: number;
  secs: [number, SecuelaTipo, number, number][];
  dichos: number;
}

const D_MUSGO = 1,
  D_MULETA = 2;
const CLASES = new Set<string>(["corte", "hueso", "golpe", "quemadura", "mordida", "punta"]);

/** Lo que el tramo E2 necesita de la enfermería de E1 (sin importar su clase). */
export interface EnfermeriaE2 {
  readonly sim: Sim;
  /** Que el bloque entre en la partida (lo primero que se guarda). */
  activar(): void;
  version: number;
}

export class Tratamientos {
  r = new Map<number, R2>();
  musgo = 0;
  tablillas = 0;
  secs: Secuela2[] = [];
  dichos = 0;
  /** El hueco del ungüento de la Mezcla (MD4): puntos de remedio que da a quien atiende (0..15), o null. */
  remedioHook: ((quien: number) => number) | null = null;

  constructor(readonly e: EnfermeriaE2) {}

  private get sim(): Sim {
    return this.e.sim;
  }
  private get people(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }
  private agentOf(p: number): number {
    const ag = this.sim.agents;
    const a = this.people?.agentOf[p] ?? -1;
    return a >= 0 && a < ag.count && ag.nameId[a] === p && ag.activity[a] !== Activity.Dead ? a : -1;
  }
  private nombre(p: number): string {
    return (p >= 0 ? (this.sim.names[p] ?? "Alguien") : "Alguien").split(" ")[0];
  }
  private sabe(p: number, d: number): boolean {
    return d >= 0 && (saberOf(this.sim)?.knows(p, d) ?? false);
  }

  // ---------------------------------------------------------------- al herir (heridas.ts)

  /** La clase de la herida recién hecha: la que dijo quien hiere o la del origen. La del hueso tarda el doble. */
  anotar(_p: number, inj: Injury, grave: boolean, nueva: boolean, clase: ClaseHerida | undefined, origen: string): void {
    const k = clase ?? claseDeOrigen(origen) ?? (nueva ? null : (inj.k ?? null));
    if (k) inj.k = k;
    else if (nueva) delete inj.k;
    // Un hueso sin tablilla tarda el doble en sanar (E7); la tablilla lo devuelve a lo de siempre (`aplicar`).
    if (grave && nueva && inj.k === "hueso") {
      const now = this.sim.tick;
      inj.u = now + Math.floor(((inj.u - now) * HUESO_SIN_TABLILLA_PCT) / 100);
    }
  }

  /** El % de complicarse según la clase: la mordida, el doble (E7). */
  pctComplica(p: number, pct: number): number {
    const i = eventsOf(this.sim)?.state.injuries.get(p);
    return i?.k === "mordida" ? Math.floor((pct * MORDIDA_COMPLICA_PCT) / 100) : pct;
  }

  /** Al mirar de nuevo si se complica: la mordida bien lavada vuelve a su riesgo de siempre. */
  pctAlMirar(p: number, pct: number): number {
    const r = this.r.get(p);
    return r && r.k === "mordida" && r.lav ? Math.floor((pct * 100) / MORDIDA_COMPLICA_PCT) : pct;
  }

  // ---------------------------------------------------------------- en la pasada de E1

  /** Una herida a la vista: si no tenía clase, la de su origen (o de la crónica); las graves se recuerdan. */
  ver(p: number, i: Injury, desde: number): void {
    if (!i.k) {
      const ev = eventsOf(this.sim);
      const o = ev ? origenHerida(ev.ctx, p, desde - 8 * DIA) : "";
      i.k = claseDeOrigen(o) ?? "golpe";
    }
    if (i.g >= 1) this.recDe(p, i);
  }

  private recDe(p: number, i: Injury | undefined): R2 {
    let r = this.r.get(p);
    if (!r) {
      r = { k: i?.k ?? null, prop: null, ent: 0, cos: 0, lav: 0, pts: -1, inf: 0, tb: 0 };
      this.r.set(p, r);
    } else if (i?.k && !r.k) r.k = i.k;
    return r;
  }

  /** Lo que sanó (o murió) se decide y se suelta; lo que sigue, se mira si se complicó. */
  pasada(): void {
    if (this.r.size === 0) return;
    const sim = this.sim;
    const inj = eventsOf(sim)?.state.injuries;
    if (!inj) return;
    const now = sim.tick;
    for (const [p, r] of this.r) {
      const i = inj.get(p);
      const a = this.agentOf(p);
      if (i && i.u > now && a >= 0) {
        if (i.f !== undefined && !r.inf) r.inf = 1;
        if (!r.k && i.k) r.k = i.k;
        continue;
      }
      this.r.delete(p);
      if (r.tb) this.tablillas = Math.min(TABLILLAS_MAX, this.tablillas + 1); // la tablilla vuelve al rincón
      if (a >= 0) this.sano(p, r);
      this.e.version++;
    }
  }

  /** Sanó: la secuela según cómo se curó (E8). */
  private sano(p: number, r: R2): void {
    const sim = this.sim;
    const tirada = sim.stream(FLUJO_ENFERMERIA).int(100);
    const grado = r.pts >= 0 ? gradoDe(r.pts) : null;
    const k = secuelaFinal({ clase: r.k, ent: !!r.ent, cos: !!r.cos, lav: !!r.lav, grado, inf: !!r.inf }, r.prop, tirada);
    if (!k) {
      if (r.k === "hueso" && r.ent) sim.say(DICE_E2.derecho(sim.names[p] ?? "Alguien"));
      return;
    }
    if (this.secs.some((s) => s.p === p && s.k === k)) return;
    this.secs.push({ p, k, dia: Math.floor(sim.tick / DIA) + 1, mu: -1 });
    const ev = eventsOf(sim);
    const t = SECUELA_E2[k];
    if (ev) addMoodThought(ev.ctx, p, t.pensamiento, -6, 60 * DIA);
    const x = t.dice(sim.names[p] ?? "Alguien");
    sim.say(x);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: p, s: `enfermeria:secuela:${k}`, x });
  }

  /** La 9b propone una secuela: se decide al sanar (si no hay herida que sanar, queda la propuesta). */
  secuelaDe(p: number, propuesta: string): string {
    const i = eventsOf(this.sim)?.state.injuries.get(p);
    if (!i || i.u <= this.sim.tick || !(SECUELAS as readonly string[]).includes(propuesta)) return propuesta;
    this.e.activar();
    this.recDe(p, i).prop = propuesta as SecuelaTipo;
    this.e.version++;
    return "";
  }

  // ---------------------------------------------------------------- atender

  /** Qué hace `quien` (persona) sobre la herida de clase `clase` en `lugar` (la costura `Enfermeria.tratar`). */
  tratar(quien: number, clase: ClaseHerida | null, conHierba: boolean, lugar?: Lugar): Eleccion {
    const sa = stoneAgeOf(this.sim);
    const sabe: Sabe = { hueso: this.sabe(quien, IDX_HUESO), hilo: this.sabe(quien, IDX_HILO), hervida: this.sabe(quien, IDX_HERVIDA), hierba: conHierba };
    const hay: Hay = {
      musgo: this.musgo > 0,
      tablilla: this.tablillas > 0 || (!!sa && (sa.fuel > 0 || sa.bone > 0)),
      agua: lugar?.agua ?? false,
      fuego: lugar?.luz ?? false,
      unguento: this.remedioHook ? Math.max(0, Math.min(PUNTOS.unguento, this.remedioHook(quien) | 0)) : 0,
    };
    return elegir(clase, sabe, hay);
  }

  /** Terminó una atención: lo que gastó, lo que hizo y la primera vez de cada saber. */
  aplicar(p: number, i: Injury, at: Atencion, el: Eleccion, agente: number): void {
    const sim = this.sim;
    const r = i.g >= 1 ? this.recDe(p, i) : null;
    if (el.gastaMusgo && this.musgo > 0) this.musgo--;
    const pos = agente >= 0 ? sim.agents.pos[agente] : -1;
    const vg = vistaGanchos(sim);
    const hizo = (t: Tratamiento) => el.trat.includes(t);
    if (hizo("entablillar") && r && !r.tb) {
      if (this.tablillas > 0) this.tablillas--;
      else {
        const sa = stoneAgeOf(sim);
        if (sa && sa.fuel > 0) sa.fuel--;
        else if (sa && sa.bone > 0) sa.bone--;
      }
      r.tb = 1;
      // Con la tablilla, el hueso tarda lo de siempre (sin ella, el doble).
      i.u -= Math.floor((i.u - sim.tick) / 2);
      sim.say(DICE_E2.tablilla(this.nombre(at.quien), sim.names[p] ?? "alguien"));
      vg?.usar(SABER_HUESO, agente, pos);
    }
    if (hizo("coser")) {
      if (r && !r.cos) sim.say(DICE_E2.cosio(this.nombre(at.quien), sim.names[p] ?? "alguien"));
      vg?.usar(SABER_HILO, agente, pos);
    }
    if (hizo("hervida")) vg?.usar(SABER_HERVIDA, agente, pos);
    if (r) {
      if (hizo("entablillar")) r.ent = 1;
      if (hizo("coser")) r.cos = 1;
      if (hizo("lavar")) r.lav = 1;
      r.pts = Math.max(r.pts, at.puntos);
    }
    this.e.version++;
  }

  // ---------------------------------------------------------------- una vez por día

  /** El musgo que se junta y las muletas que se tallan. */
  delDia(conHierba: boolean): void {
    const sim = this.sim;
    const ag = sim.agents;
    const people = this.people;
    if (!people) return;
    ag.tierLists();
    // El musgo de herida: lo junta quien sabe la Hierba (el primero en el orden de los colonos que está sano), uno por
    // día y otro más si hay agua cerca del rincón (el musgo crece en lo húmedo). Con el rincón cabe el doble.
    const rin = vistaOf(sim)?.objeto(OBJ_CURA);
    const tope = rin ? MUSGO_MAX * 2 : MUSGO_MAX;
    if (conHierba && IDX_HIERBA >= 0 && this.musgo < tope) {
      let quien = -1;
      for (let q = 0; q < ag.n0Count && quien < 0; q++) {
        const a = ag.n0[q];
        const p = ag.nameId[a];
        if (ag.activity[a] === Activity.Dead || eventsOf(sim)?.ctx.injured(p)) continue;
        if (this.sabe(p, IDX_HIERBA)) quien = p;
      }
      if (quien >= 0) {
        const humedo = this.humedo(rin?.pos ?? obrasOf(sim)?.ancla().pos ?? -1);
        this.musgo = Math.min(tope, this.musgo + 1 + (humedo ? 1 : 0));
        if (!(this.dichos & D_MUSGO)) {
          this.dichos |= D_MUSGO;
          sim.say(DICE_E2.musgo(this.nombre(quien), this.musgo));
        }
        this.e.version++;
      }
    }
    // La muleta (E8, E-V6): la talla quien tiene mejor mano, de un haz de leña, para el cojo que no la tiene.
    for (const s of this.secs) {
      if (s.k !== "cojera" || s.mu >= 0 || this.agentOf(s.p) < 0) continue;
      const sa = stoneAgeOf(sim);
      if (!sa || sa.fuel < 1) break;
      let best = -1,
        bl = -1;
      for (let q = 0; q < ag.n0Count; q++) {
        const a = ag.n0[q];
        const p = ag.nameId[a];
        if (p === s.p || ag.activity[a] === Activity.Dead || ag.tier[a] !== Tier.Detailed || people.ageOf(p) < 16) continue;
        const l = people.skillLevel(p, SKILL_ARTESANIA);
        if (l > bl) (bl = l), (best = p);
      }
      if (best < 0) continue;
      sa.fuel--;
      s.mu = best;
      const x = DICE_E2.muleta(this.nombre(best), sim.names[s.p] ?? "alguien");
      sim.say(x);
      if (!(this.dichos & D_MULETA)) {
        this.dichos |= D_MULETA;
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: best, b: s.p, s: "enfermeria:muleta", x });
        const a = this.agentOf(best);
        vistaOf(sim)?.momentoOtro("muleta", MOMENTO_E2.muleta.nombre, MOMENTO_E2.muleta.tira(this.nombre(best), this.nombre(s.p)), best, a >= 0 ? ag.pos[a] : -1);
      }
      this.e.version++;
    }
  }

  private humedo(i: number): boolean {
    if (i < 0) return false;
    const m = this.sim.map;
    const z = m.zOf(i),
      x = m.xOf(i),
      y = m.yOf(i);
    const R = 8;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (m.inBounds(x + dx, y + dy, z) && m.tiles[m.idx(x + dx, y + dy, z)] === Tile.Water) return true;
    return false;
  }

  // ---------------------------------------------------------------- lo que se ve

  /** Mirar antes de tocar (E-V9): qué pide la herida y su riesgo en números; sin portador, nada. */
  mirar(p: number, i: Injury, a: Atencion | null): { pct: number; pide: string } | null {
    const sim = this.sim;
    if (sim.saber?.unlocked(ABRE_DIAGNOSTICO) !== true) return null;
    const ev = eventsOf(sim);
    let pct = 0;
    if (i.f !== undefined && ev) pct = feverRisk(ev.ctx, p).pct;
    else if (i.g >= 1) {
      const viejo = (sim.people?.lifeStage?.(p) ?? 1) === 2;
      let base = WOUND.empeoraPct + (viejo ? WOUND.empeoraAnciano : 0);
      if (sim.saber?.unlocked("curar")) base = conHierba(base, dificultadDeSim(sim).hierbaEnProporcion);
      if (i.k === "mordida") base = this.pctAlMirar(p, this.pctComplica(p, base));
      pct = riesgoComplica(base, a ? a.puntos : null);
    }
    const r = this.r.get(p);
    const hecho = !i.k || (i.k === "hueso" && r?.ent) || (i.k === "corte" && r?.cos) || (i.k === "mordida" && r?.lav) || i.k === "golpe";
    return { pct, pide: hecho ? "" : CLASE_PIDE[i.k!] };
  }

  /** Las secuelas que se ven en 3D: [agente, tipo de `tres/modelos/secuelas.ts`] (cojera solo con muleta). */
  vistaSecuelas(): number[] {
    const out: number[] = [];
    for (const s of this.secs) {
      const a = this.agentOf(s.p);
      if (a < 0) continue;
      const t = s.k === "cojera" ? (s.mu >= 0 ? 0 : -1) : s.k === "ojo" ? 1 : s.k === "mano" ? 2 : 3;
      if (t >= 0) out.push(a, t);
    }
    return out;
  }

  /** La secuela de una persona que dejó la enfermería (o null). */
  secuelaDePersona(p: number): Secuela2 | null {
    return this.secs.find((s) => s.p === p) ?? null;
  }

  // ---------------------------------------------------------------- guardado

  guardar(): GuardadoE2 {
    return {
      r: [...this.r].map(([p, r]) => [p, r.k, r.prop, r.ent, r.cos, r.lav, r.pts, r.inf, r.tb]),
      musgo: this.musgo,
      tabl: this.tablillas,
      secs: this.secs.map((s) => [s.p, s.k, s.dia, s.mu]),
      dichos: this.dichos,
    };
  }

  cargar(o: unknown): void {
    this.r.clear();
    this.secs = [];
    this.musgo = this.tablillas = this.dichos = 0;
    if (!o || typeof o !== "object") return;
    const g = o as Partial<GuardadoE2>;
    const n = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) ? x | 0 : d);
    const clase = (x: unknown): ClaseHerida | null => (typeof x === "string" && CLASES.has(x) ? (x as ClaseHerida) : null);
    const sec = (x: unknown): SecuelaTipo | null => (typeof x === "string" && (SECUELAS as readonly string[]).includes(x) ? (x as SecuelaTipo) : null);
    if (Array.isArray(g.r))
      for (const x of g.r)
        if (Array.isArray(x) && x.length >= 9)
          this.r.set(n(x[0]), { k: clase(x[1]), prop: sec(x[2]), ent: n(x[3]) & 1, cos: n(x[4]) & 1, lav: n(x[5]) & 1, pts: n(x[6], -1), inf: n(x[7]) & 1, tb: n(x[8]) & 1 });
    this.musgo = Math.max(0, Math.min(MUSGO_MAX * 2, n(g.musgo)));
    this.tablillas = Math.max(0, Math.min(TABLILLAS_MAX, n(g.tabl)));
    if (Array.isArray(g.secs))
      for (const x of g.secs) {
        const k = Array.isArray(x) ? sec(x[1]) : null;
        if (k) this.secs.push({ p: n(x[0]), k, dia: n(x[2]), mu: n(x[3], -1) });
      }
    this.dichos = n(g.dichos);
  }
}

// ─── Tramo E6 (2026-12-25): lo que la medicina gana con las eras (puro; el estado y las cartas van en eras.ts) ─────────

/** Tipos de secuela de la vista 3D que agrega E6 (después de muleta, parche, mano y cicatriz de tres/modelos/secuelas.ts). */
export const SEC_PATA = 4,
  SEC_MANO_BRONCE = 5;

/** Cuchillo limpio: la punta clavada se saca (los 15 de saber y "sacar" en lo hecho; ya no falta quien sepa). Puro. */
export function conCuchillo<T extends Tratamiento0>(el: T): T {
  if (el.trat.includes("sacar")) return el;
  return { ...el, saber: PUNTOS.saber, trat: [...el.trat, "sacar"], noSupo: "" };
}

/**
 * ¿La herida está en una pierna (1), en un brazo (0) o en otro lado (−1)? La misma regla que la venda de la vista
 * (client/enfermeria-vista.ts): el golpe va en la cabeza; la mordida, en la pierna; el hueso, en el brazo o la pierna
 * según la persona (siempre lo mismo para la misma); el corte, la quemadura y la punta, en el brazo. Puro.
 */
export function enPierna(clase: ClaseHerida | null, p: number): number {
  switch (clase) {
    case "mordida":
      return 1;
    case "hueso":
      return ((p * 2654435761) >>> 0) % 2 === 0 ? 0 : 1;
    case "corte":
    case "quemadura":
    case "punta":
      return 0;
    default:
      return -1;
  }
}

/** Riesgo (%) de morir del corte (E9) con la atención de quien corta: base − atención × peso / 100, con su piso. Puro. */
export function amputarRiesgo(atencion: number): number {
  const a = Math.max(0, Math.min(100, atencion | 0));
  return Math.max(E6_CORTE.piso, E6_CORTE.base - Math.floor((a * E6_CORTE.atencion) / 100));
}
const E6_CORTE = { base: E6.ampBase, atencion: E6.ampAtencion, piso: E6.ampPiso } as const;

/** Las secuelas de la vista ([agente, tipo] por pares) con las prótesis puestas (agente → tipo nuevo). Puro. */
export function secuelasConProtesis(base: readonly number[], protesis: ReadonlyMap<number, number>): number[] {
  const out: number[] = [];
  const hecho = new Set<number>();
  for (let k = 0; k + 1 < base.length; k += 2) {
    const a = base[k];
    const t = protesis.get(a);
    out.push(a, t ?? base[k + 1]);
    if (t !== undefined) hecho.add(a);
  }
  for (const [a, t] of protesis) if (!hecho.has(a)) out.push(a, t);
  return out;
}
