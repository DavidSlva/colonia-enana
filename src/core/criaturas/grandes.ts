/**
 * Fase 8e, tramo C4: las Grandes en la partida (docs/diseno.md, "Criaturas fantásticas", "Bestias generadas por
 * semilla: las Grandes" y "Contacto con la colonia"; decisión "Fase 8e, tramo C4" en docs/decisiones.md).
 *
 * Lee las Grandes del mundo de la historia previa (`grandesDe` de C3; `dios` es el id del clan cuyo espíritu es) y les
 * da vida en la partida:
 *
 *  - EN EL MUNDO, una pasada por estación a baja resolución (≤ GRANDES_MUNDO_MAX): duermen y despiertan, rondan su
 *    territorio, a veces salen con hambre sobre una aldea de un clan (hecho de fuera "bestia" del exterior, con su
 *    rumor), se curan, se vuelven a dormir, mueren de viejas (sus huesos quedan) y nacen nuevas (una cada 30 a 60 años
 *    de media por mundo, o la cría de una que se dejó). Su territorio suma la causa "bestia" al camino (`riesgoCelda`).
 *  - CON LA COLONIA, la escalera de cinco escalones (regla 2) con sus mínimos (`ticksMinimos`, que no bajan en ninguna
 *    dificultad): se sabe → despertó (rumor y carta, ≥ 10 días) → rastro (en el mapa, ≥ 5) → ronda (carta con
 *    opciones, ≥ 2; entra a la 9 como `AmenazaHook`) → llegada (carta que pausa y la bestia en el mapa local). Solo sube
 *    mientras lo que la trae (su apetito, medido en lo que la colonia hace de verdad: cantera, hogueras, despensa, luz
 *    en lo hondo, caza, acequias) siga pasando; si la colonia deja de hacerlo, baja. Solo una a la vez pasa de
 *    "despertó" (GRANDES_LOCAL_MAX).
 *  - EN EL MAPA LOCAL, como mucho una, que se mueve cada MUEVE ticks hacia lo que la trajo. La primera vez golpea cosas
 *    (apaga hogueras, se lleva comida, aplasta un huerto), no personas, salvo que alguien la ataque. Las heridas pasan
 *    por `injure` como las de siempre. **Una Grande no mata a nadie todavía** (regla de David del 23 de diciembre de
 *    2026): la herida de muerte de la cacería sigue la costura de la 9b/9d (plazo y `st.enfermeria.desenlace`, hoy
 *    `ENFERMERIA_NULA`, que no mata); `Dificultad.grandeMata` solo cuenta cuando la enfermería diga que muere.
 *  - LO QUE DECIDE EL JUGADOR (orden `{type:"criatura"}` y las cartas): lindero (no más hondo que, no sacar agua, o una
 *    línea: lo de más allá no cuenta para su apetito), ofrenda (comida de verdad; la sierva de un dios la entiende y no
 *    viene en un año), ahuyentar (con lo que la aleja, si se sabe; si lo sabido era un rumor falso, no sirve), gran
 *    cacería (la fórmula de la 9, `resolverResumido`, con las causas en palabras), restos y nido.
 *
 * Determinismo: flujo FLUJO_GRANDES, pedido solo cuando hay mundo con Grandes. Bloque GRANDES_BLOB (JSON, FORMAT 1,
 * ≤ 4 KB). Sin estado perezoso con efectos: todo cambia en sus sistemas o en sus órdenes.
 */
import { GRANDE, GOLPE_COSA, GOLPE_PERSONA, RASTRO_GRANDE, SENAL_DESPERTO } from "../../content/grandes-cartas";
import { CRIATURA } from "../../content/criaturas";
import { dificultadDe, type Dificultad } from "../../content/dificultad";
import { Clase } from "../../content/exterior";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { exteriorOf } from "../exterior";
import { historiaOf } from "../historia";
import { Lenguas } from "../idioma/lengua";
import { People } from "../people";
import { ADULT_AGE } from "../people/life";
import type { Rng } from "../rng";
import type { Command, Sim } from "../sim";
import { aguaOf } from "../systems/agua";
import { huertosOf } from "../systems/huertos";
import { kill } from "../systems/needs";
import { pathfinderOf } from "../systems";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import type { SystemsState } from "../systems/state";
import { Mark } from "../map";
import { worldOf, type WorldModule } from "../world";
import { peligroBestia } from "../ciudades/caravanas";
import {
  AVISO_BESTIA_MIN_TICKS, TICKS_POR_HORA, armasDe, defensaDe, ganchosDe,
  type AmenazaBestia, type ChoqueEntrada, type Luchador, type Modificador,
} from "../guerra/api";
import { bajaDe, resolverResumido } from "../guerra/formula";
import {
  ALEJAS_GRANDE, ESCALONES, FLUJO_GRANDES, GRANDES_BLOB, GRANDES_MUNDO_MAX, MAGIA_CRIATURAS_NULA,
  PREFIJO_BESTIA, RASTROS, TAMANO_LADO, escalonesDe, ticksMinimos,
  type AlejaGrande, type Apetito, type Conocimiento, type CriaturaCommand, type CriaturasApi, type CriaturasVista,
  type Escalon, type GrandeDef, type GrandeEstado, type GrandeVista, type LugarDeMuerte, type MagiaCriaturasHook,
  type Muerto, type Ofrenda, type VidaGrande, type EntradaBestiario,
} from "./api";
import {
  alejaTexto, apetitoTexto, armarGrande, grandesDe, leyendaDe, nombreBestia, nombreCompleto, epitetoDe, textoGrande,
  type SitioParaGrande,
} from "./grandes-gen";
import { faunaFantasticaOf } from "./fauna";
import { claseDeArmaGrande } from "../enfermeria/clases";
import { armaDeFama, cubiertoEn, esMujer } from "../guerra/fama";
import { FAMA } from "../../content/fama";

export const GRANDES_FORMAT = 1;
/** Celdas del mundo desde su guarida hasta donde mira la colonia (la historia: "salen a lo que tienen a 6 celdas"). */
export const ALCANCE = 6;
/** Con hambre llega más lejos. */
export const ALCANCE_HAMBRE = 9;
/** La pasada del día (escalera, rastros, medidas), poco antes del mediodía. */
const DIA_OFFSET = 240;
/** Cada cuántos ticks se mueve la que está en el mapa (diseño: "cada 5 ticks"). */
export const MUEVE = 5;
/** Cada hora se mira quién cava (el ruido de la cantera). */
const MUESTRA = 50;
const MUESTRAS_MAX = 48;
/** % por día (× bestiasPct / 100) de que una Grande despierta con su apetito cumplido mire hacia la colonia. */
const MIRA_PCT_DIA = 3;
/** Días sin apetito para bajar un escalón (desde despertó a "se sabe", 10). */
const BAJA_DIAS: Readonly<Record<Escalon, number>> = { sabe: 0, desperto: 10, rastro: 5, ronda: 3, llegada: 0 };
/** Días que se queda al llegar (con refugio, uno). */
const LLEGADA_DIAS = 2;
/** Estaciones saciada después de una visita (× 100 / bestiasPct). */
const SACIADA_VISITA = 3;
/** Cosas que golpea en una visita antes de irse, y golpes a personas como mucho. */
const COSAS_MAX = 3;
const GOLPES_MAX = 2;
/** Raciones de la ofrenda por casilla de lado (2, 3, 4 → 24, 36, 48). */
const OFRENDA_POR_LADO = 12;
/** Fuerza de la bestia en la cacería por tamaño, y bajas que la matan. */
const FUERZA: Readonly<Record<string, number>> = { grande: 320, enorme: 520, colosal: 820 };
const VIDA: Readonly<Record<string, number>> = { grande: 8, enorme: 12, colosal: 18 };
/** Riesgo del camino (ppm por día) en el territorio de una despierta, por tamaño. */
const RIESGO_PPM: Readonly<Record<string, number>> = { grande: 4000, enorme: 6000, colosal: 9000 };
/** % por estación (× bestiasPct / 100) de salir con hambre sobre una aldea. */
const HAMBRE_PCT = 4;
/** Una nueva por mundo cada 30 a 60 años de media: ~1 / (4 × 45) por estación, en diezmilésimos. */
const NUEVA_DIEZMIL = 56;
const CAZADORES_MAX = 6;
const RASTROS_GRANDE_MAX = 16;
const LINDEROS_MAX = 8;

const VIDAS: readonly VidaGrande[] = ["dormida", "ronda", "hambrienta", "herida", "vieja", "muerta"];
const SABES: readonly Conocimiento[] = ["nada", "oida", "vista", "estudiada"];
const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const corto = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);
const sabeMas = (a: Conocimiento, b: Conocimiento): Conocimiento => (SABES.indexOf(a) >= SABES.indexOf(b) ? a : b);

/** El estado de una Grande en la partida: el del contrato más lo que la escalera necesita. */
export interface EstadoGrande extends GrandeEstado {
  /** Lo que la colonia cree que la aleja (índice de ALEJAS_GRANDE; −1 no se sabe). Si salió de un rumor, puede ser falso. */
  alejaSabida: number;
  /** Días seguidos sin su apetito. */
  sin: number;
  /** Tick en que empezó a rondar (el aviso de la 9). */
  rondaT: number;
  /** Bajas que lleva de las cacerías. */
  heridas: number;
}

/** La que está en el mapa local. */
interface EnMapa {
  g: number;
  pos: number;
  /** Casilla por donde entró (y por donde se va). */
  boca: number;
  hasta: number;
  obj: number;
  cosas: number;
  golpes: number;
  cd: number;
  refugio: boolean;
  sale: boolean;
  /** Alguien la atacó: golpea personas aunque sea la primera vez. */
  atacada: boolean;
  /** El camino que sigue y a qué meta va (se guarda: rearmarlo al cargar daría otro si el mapa cambió). */
  camino: number[];
  caminoA: number;
}

/** Un lindero: 0 "no más hondo que z", 1 "no sacar agua de su charca", 2 una línea (lo de más allá es suyo). */
interface Lindero {
  g: number;
  k: 0 | 1 | 2;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z: number;
}

interface GrandesBlob {
  f: number;
  g: number[][];
  nv: GrandeDef[];
  nac: number[][];
  of: number[][];
  li: number[][];
  ra: number[];
  caz: number[];
  mu: number[];
  /** Hogueras encendidas medidas hoy (`lit`); solo si hay alguna (guardar y seguir, 2026-12-25). */
  lt?: number[];
  hm: number[][];
  lm: (number | string)[][];
  rn: number[][];
  en: (number | boolean)[];
  ca: number[];
}

/** Valida un bloque "grandes" (lanza Error si está dañado; null si es de otro formato: empieza de cero). */
export function parseGrandesBlob(buf: ArrayBuffer): GrandesBlob | null {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as GrandesBlob;
  if (d.f !== GRANDES_FORMAT) return null;
  const ints = (v: unknown) => Array.isArray(v) && v.every((x) => Number.isInteger(x));
  const filas = (v: unknown) => Array.isArray(v) && v.every(ints);
  if (![d.g, d.nac, d.of, d.li, d.hm, d.rn].every(filas) || ![d.ra, d.caz, d.mu, d.ca].every(ints) || (d.lt !== undefined && !ints(d.lt))) throw new Error("grandes: bloque dañado");
  if (!Array.isArray(d.nv) || !Array.isArray(d.lm) || !Array.isArray(d.en)) throw new Error("grandes: bloque dañado");
  if (d.g.some((r) => r.length !== 21) || d.ra.length % 4 !== 0 || d.caz.length % 2 !== 0) throw new Error("grandes: listas dañadas");
  return d;
}

export class Grandes implements CriaturasApi {
  readonly rng: Rng;
  defs: GrandeDef[];
  /** Grandes nacidas en la partida (van en el bloque: las de la historia salen de la semilla). */
  nuevas: GrandeDef[] = [];
  e: EstadoGrande[] = [];
  /** Crías dejadas que crecerán: [tick, madre]. */
  nac: number[][] = [];
  dadas: (Ofrenda & { g: number })[] = [];
  linderos: Lindero[] = [];
  /** Rastros de Grandes en el mapa, de a 4: casilla, tipo (RASTROS), grande, tick. */
  rastros: number[] = [];
  /** Cazas recientes, de a 2: tick, casilla (el apetito "sangre"). */
  caz: number[] = [];
  /** Muestras de hoy: dónde se cavaba cada hora. */
  mu: number[] = [];
  /** Heridas de muerte que esperan su desenlace: [persona, hasta, tick del golpe, grande]. */
  hm: number[][] = [];
  lugares: { g: number; l: LugarDeMuerte }[] = [];
  /** Renombre con los clanes: [clan, grande, tick, 0 la asoló, 1 la matamos, 2 la apaciguamos]. */
  rn: number[][] = [];
  ent: EnMapa | null = null;
  /** Cartas: ronda, llegada, restos, crías y la Grande de cada una. */
  ca: number[] = [-1, -1, -1, -1, -1, -1, -1, -1];
  magia: MagiaCriaturasHook = MAGIA_CRIATURAS_NULA;
  /** Para C2 y la 6g: medidas de los apetitos que todavía no tienen con qué medirse (ganado, metal, santuario). */
  medidaExtra: ((a: Apetito, g: GrandeDef) => boolean) | null = null;
  /** Para las pruebas y las demos: fija lo que la trae (undefined = medirlo). No se guarda: quien lo pone lo pone siempre. */
  apetitoHook: ((g: GrandeDef) => Apetito | null | undefined) | null = null;
  /** Sube cuando algo que se ve cambia (la pantalla rearma solo entonces). No se guarda. */
  version = 1;
  readonly amenaza = { pendientes: () => this.pendientes() };
  readonly luchadores = { extra: () => [] as Luchador[] };
  private readonly W: number;
  private readonly H: number;
  private readonly plane: number;
  // Lo medido en la pasada del día; va en el bloque ("lt"): lo leen otros (la defensa) antes de la pasada siguiente.
  private lit: number[] = [];

  constructor(
    readonly sim: Sim,
    readonly st: SystemsState,
    readonly w: WorldModule,
    base: GrandeDef[],
  ) {
    this.defs = base;
    this.W = sim.map.w;
    this.H = sim.map.h;
    this.plane = this.W * this.H;
    this.rng = sim.stream(FLUJO_GRANDES);
  }

  get dif(): Dificultad {
    return exteriorOf(this.sim)?.dif ?? dificultadDe("clasico");
  }
  private era(): number {
    return (eventsOf(this.sim)?.ctx.eraNum() ?? 1) - 1;
  }
  private pct(p: number): number {
    return Math.floor((p * this.dif.bestiasPct) / 100);
  }
  private nombre(id: number): string {
    return this.defs[id]?.nombres[0]?.nombre ?? "La bestia";
  }
  private lado(g: GrandeDef): number {
    return TAMANO_LADO[g.tamano];
  }
  private persona(p: number): string {
    return this.sim.names[p] ?? "Alguien";
  }

  // ---------------------------------------------------------------- arranque

  /** La primera vez (partida nueva): cada Grande con su vida al fundar, lo que se sabe y lo que se cree que la aleja. */
  iniciar(): void {
    const h = historiaOf(this.sim)?.h;
    const pct = Math.max(25, this.dif.bestiasPct);
    for (const g of this.defs) this.e.push(this.estadoNuevo(g, h?.bestias?.[g.id], pct));
  }
  private estadoNuevo(g: GrandeDef, prev: { muere: number | null; duerme: number } | undefined, pct: number): EstadoGrande {
    const t = this.sim.tick;
    let vida: VidaGrande = "ronda";
    let hasta = -1;
    if (prev && prev.muere !== null) vida = "muerta";
    else {
      // Calmo: duermen el doble; caótico, la mitad (bestiasPct).
      const anios = prev ? prev.duerme : g.piel === "dormidora" ? 20 + this.rng.int(60) : 0;
      if (anios > 0) {
        vida = "dormida";
        hasta = t + Math.floor((Math.min(anios, 400) * TICKS_PER_YEAR * 100) / pct);
      }
    }
    const d = cheb(g.x, g.y, this.w.x, this.w.y);
    const sabe: Conocimiento = d <= ALCANCE + 2 ? "oida" : "nada";
    const e: EstadoGrande = {
      id: g.id, vida, hasta, escalon: "sabe", desde: t, x: g.x, y: g.y, radio: this.lado(g), saciada: 0, ofrendas: 0, visitas: 0,
      crias: g.piel === "con_crias" ? 1 + this.rng.int(2) : 0, sabe, dicen: true, muda: false, muere: vida === "muerta" ? t : -1, mato: -1,
      alejaSabida: -1, sin: 0, rondaT: -1, heridas: 0,
    };
    if (sabe !== "nada") this.creer(e, g);
    return e;
  }
  /** Lo que se cuenta de lo que la aleja: de oídas, una vez de cada cuatro es falso (la carta dice "dicen que"). */
  private creer(e: EstadoGrande, g: GrandeDef): void {
    if (e.alejaSabida >= 0) return;
    const real = ALEJAS_GRANDE.indexOf(g.aleja);
    e.alejaSabida = e.dicen && this.rng.int(4) === 0 ? (real + 1 + this.rng.int(ALEJAS_GRANDE.length - 1)) % ALEJAS_GRANDE.length : real;
  }

  // ---------------------------------------------------------------- geometría del mapa local

  private xi(i: number): number {
    return i % this.W;
  }
  private yi(i: number): number {
    return Math.floor(i / this.W) % this.H;
  }
  private zi(i: number): number {
    return Math.floor(i / this.plane);
  }
  /** El borde del mapa que mira a su guarida (x, y). */
  private borde(g: GrandeDef): { x: number; y: number } {
    const dx = Math.sign(g.x - this.w.x), dy = Math.sign(g.y - this.w.y);
    const cx = this.W >> 1, cy = this.H >> 1;
    if (dx === 0 && dy === 0) return { x: 0, y: cy };
    return { x: cx + dx * (cx - 1), y: cy + dy * (cy - 1) };
  }
  private donde(i: number): string {
    const dx = this.xi(i) - (this.W >> 1), dy = this.yi(i) - (this.H >> 1);
    const z = this.zi(i);
    const lado = Math.abs(dx) < 6 && Math.abs(dy) < 6 ? "en medio del campamento" : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "al este" : "al oeste") : dy > 0 ? "al sur" : "al norte";
    return z > 0 ? `${lado}, en el nivel ${z}` : lado;
  }

  // ---------------------------------------------------------------- lo que la colonia hace (los apetitos)

  /** ¿Cuenta lo que pasa en `pos` para la Grande g, con sus linderos? (lo de este lado del lindero no la llama). */
  private pasa(pos: number, g: GrandeDef): boolean {
    for (const l of this.linderos) {
      if (l.g !== g.id) continue;
      if (l.k === 0 && this.zi(pos) <= l.z) return false;
      if (l.k === 2) {
        const b = this.borde(g);
        const lado = (px: number, py: number) => Math.sign((l.x1 - l.x0) * (py - l.y0) - (l.y1 - l.y0) * (px - l.x0));
        if (lado(this.xi(pos), this.yi(pos)) !== lado(b.x, b.y)) return false;
      }
    }
    return true;
  }
  /** Lo que de verdad la trae hoy (el primero de sus apetitos que la colonia cumple) o null. */
  apetitoHoy(g: GrandeDef): Apetito | null {
    if (this.apetitoHook) {
      const f = this.apetitoHook(g);
      if (f !== undefined) return f;
    }
    for (const a of g.apetito) if (this.cumple(a, g)) return a;
    return null;
  }
  private cumple(a: Apetito, g: GrandeDef): boolean {
    const sim = this.sim;
    const t = sim.tick;
    switch (a) {
      case "ruido_cantera":
        return this.mu.filter((p) => this.pasa(p, g)).length >= 6;
      case "humo": {
        // Dos hogueras, o una en un campamento grande (el humo de mucha gente).
        const n = this.lit.filter((p) => this.pasa(p, g)).length;
        return n >= 2 || (n >= 1 && sim.agents.alive >= 15);
      }
      case "olor_despensa":
        return sim.stock.food >= 20 * Math.max(1, sim.agents.alive) && this.lit.some((p) => this.pasa(p, g));
      case "luz_oscuro":
        return this.lit.some((p) => this.zi(p) > 0 && this.pasa(p, g));
      case "sangre":
        for (let k = 0; k < this.caz.length; k += 2) if (t - this.caz[k] < 10 * TICKS_PER_DAY && this.pasa(this.caz[k + 1], g)) return true;
        return false;
      case "agua_desviada":
        if (this.linderos.some((l) => l.g === g.id && l.k === 1)) return false;
        return (aguaOf(sim)?.obras.acequias ?? []).some((c) => c.built.length > 0);
      default:
        // Ganado (C2), metal fundido (6g) y profanar el santuario todavía no tienen con qué medirse.
        return this.medidaExtra?.(a, g) ?? false;
    }
  }
  private medirDia(): void {
    const s = stoneAgeOf(this.sim);
    this.lit = [];
    if (s) for (let h = 0; h < s.hearthPos.length; h++) if (s.hearthFuel[h] > 0) this.lit.push(s.hearthPos[h]);
  }
  /** Cada hora: quién cava (el ruido de la cantera). */
  muestra(): void {
    const ag = this.sim.agents;
    const jobs = this.st.jobs;
    for (let a = 0; a < ag.count && this.mu.length < MUESTRAS_MAX; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] !== Activity.Working) continue;
      const id = ag.job[a];
      if (id >= 0 && (jobs.kind[id] === Mark.Dig || jobs.kind[id] === Mark.Stair)) {
        this.mu.push(jobs.target[id] >= 0 ? jobs.target[id] : ag.pos[a]);
        return; // una por hora alcanza para saber que se cava (y dónde)
      }
    }
  }
  /** C5d: los restos que la colonia guarda (reliquia o piezas) dejan un trofeo con nombre (lo pone criaturas/piezas.ts). */
  restosHook: ((g: GrandeDef, persona: number, nombre: string) => void) | null = null;
  /** Gancho de la caza (StoneAgeSystem.abatidaHook, encadenado con C1). */
  cazada(pos: number): void {
    this.caz.push(this.sim.tick, pos);
    if (this.caz.length > 32) this.caz.splice(0, 2);
  }

  // ---------------------------------------------------------------- señales, cartas y crónica

  private hecho(que: string, x: string, i: 1 | 2 = 1, a = -1): void {
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i, s: `${PREFIJO_BESTIA}${que}`, x, ...(a >= 0 ? { a } : {}) });
  }
  private carta(o: { title: string; text: string; options: string[]; auto?: number; gravity: "neutra" | "mala" | "amenaza"; source: string; cause: string; lugar?: number }): number {
    this.version++;
    return this.sim.addCard({
      title: corto(o.title, 32),
      text: corto(o.text, 230),
      options: o.options,
      ...(o.auto !== undefined ? { auto: o.auto } : {}),
      gravity: o.gravity,
      source: o.source,
      cause: corto(o.cause, 120),
      ...(o.lugar !== undefined && o.lugar >= 0 ? { lugar: o.lugar } : {}),
    });
  }
  private quitarCarta(k: number): void {
    const id = this.ca[k];
    if (id >= 0) this.sim.cards = this.sim.cards.filter((c) => c.id !== id);
    this.ca[k] = -1;
  }
  private traeTexto(e: EstadoGrande, g: GrandeDef, a: Apetito | null): string | null {
    if (!a) return null;
    // Lo que la trae se dice si se sabe algo de ella (de oídas o vista); "dicen que" si fue de oídas.
    if (e.sabe === "nada") return null;
    const t = apetitoTexto({ apetito: [a] });
    return e.sabe === "oida" ? `${t} (dicen)` : t;
  }
  private alejaSabidaTexto(e: EstadoGrande): string | null {
    return e.alejaSabida >= 0 ? alejaTexto({ aleja: ALEJAS_GRANDE[e.alejaSabida] }) : null;
  }
  private ponerRastro(g: GrandeDef): number {
    const b = this.borde(g);
    const m = this.sim.map;
    const cx = this.W >> 1, cy = this.H >> 1;
    const k = 3 + this.rng.int(8);
    const x = Math.max(0, Math.min(this.W - 1, b.x + Math.sign(cx - b.x) * k + (this.rng.int(7) - 3)));
    const y = Math.max(0, Math.min(this.H - 1, b.y + Math.sign(cy - b.y) * k + (this.rng.int(7) - 3)));
    const pos = m.idx(x, y, 0);
    const tipo = RASTROS.indexOf(RASTRO_GRANDE[g.cuerpo].k);
    if (this.rastros.length / 4 >= RASTROS_GRANDE_MAX) this.rastros.splice(0, 4);
    this.rastros.push(pos, tipo, g.id, this.sim.tick);
    this.version++;
    return pos;
  }
  /** El colono N0 más cercano a una casilla (mismo nivel), o −1. */
  private cercano(pos: number, r: number): number {
    const ag = this.sim.agents;
    const x = this.xi(pos), y = this.yi(pos), z = this.zi(pos);
    let best = -1, bd = r + 1;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ag.pos[a];
      if (this.zi(p) !== z) continue;
      const d = cheb(this.xi(p), this.yi(p), x, y);
      if (d < bd) (bd = d), (best = a);
    }
    return best;
  }

  // ---------------------------------------------------------------- la estación: la vida en el mundo

  estacion(): void {
    const t = this.sim.tick;
    const ex = exteriorOf(this.sim);
    const W = this.w.world;
    for (const e of this.e) {
      const g = this.defs[e.id];
      if (!g || e.vida === "muerta") continue;
      if ((e.vida === "dormida" || e.vida === "herida") && e.hasta >= 0 && t >= e.hasta) {
        e.vida = "ronda";
        e.hasta = -1;
        if (e.sabe !== "nada") this.sim.say(GRANDE.despierta(this.nombre(g.id)));
        this.version++;
        continue;
      }
      if (e.vida === "hambrienta") {
        // Vuelve a su guarida.
        e.vida = "ronda";
        e.x = g.x;
        e.y = g.y;
        continue;
      }
      if (e.vida !== "ronda" || e.escalon !== "sabe") continue;
      // Muere de vieja (la vieja, o cualquiera de muchos siglos), y sus huesos quedan en la guarida.
      const edad = Math.floor(t / TICKS_PER_YEAR) - g.nace;
      if ((g.piel === "vieja" && edad > 200 && this.rng.int(100) < 2) || (edad > 700 && this.rng.int(200) === 0)) {
        this.morir(e, g, -1, "de vieja");
        continue;
      }
      // La dormidora vuelve a dormirse después de unos años despierta.
      if (g.piel === "dormidora" && this.rng.int(100) < 6) {
        e.vida = "dormida";
        e.hasta = t + Math.floor(((20 + this.rng.int(40)) * TICKS_PER_YEAR * 100) / Math.max(25, this.dif.bestiasPct));
        if (e.sabe !== "nada") this.sim.say(GRANDE.duerme(this.nombre(g.id)));
        continue;
      }
      // Con hambre: cae sobre una aldea de un clan a su alcance (hecho de fuera "bestia", con su rumor).
      if (ex && this.rng.int(100) < this.pct(HAMBRE_PCT)) {
        let c = -1, bd = ALCANCE + 1;
        for (const cl of W.clans) {
          if (this.w.gone[cl.id] || cl.id === g.dios) continue;
          const d = cheb(cl.x, cl.y, g.x, g.y);
          if (d < bd) (bd = d), (c = cl.id);
        }
        if (c >= 0) {
          const cl = W.clans[c];
          e.vida = "hambrienta";
          e.x = cl.x;
          e.y = cl.y;
          let n = 0;
          for (const k of [0, 1]) {
            const i = c * 3 + k;
            const m = Math.min(this.w.pop[i], Math.floor((this.w.pop[i] * (2 + this.rng.int(4))) / 100));
            this.w.pop[i] -= m;
            n += m;
          }
          const h = ex.nuevoHecho(Clase.Bestia, c, -1, n, "bestia", GRANDE.arrasa(nombreCompleto(g), cl.name));
          ex.ofrecer(h);
          this.rn.push([c, g.id, t, 0]);
          if (this.rn.length > 24) this.rn.shift();
          this.hecho("arrasa", GRANDE.cronica.arrasa(this.nombre(g.id), cl.name));
          this.version++;
        }
      }
    }
    // Las crías dejadas que crecieron, y las nuevas que llegan (el mundo no se vacía).
    for (const n of this.nac.slice()) if (t >= n[0]) {
      this.nac = this.nac.filter((x) => x !== n);
      this.nacer(n[1]);
    }
    const vivas = this.e.filter((e) => e.vida !== "muerta").length;
    if (vivas < GRANDES_MUNDO_MAX && this.rng.int(10000) < this.pct(NUEVA_DIEZMIL) + (vivas < 2 ? 400 : 0)) this.nacer(-1);
  }

  /** Una Grande nueva en el mundo (cría de `madre`, o una que sube de lo hondo o llega del borde). */
  nacer(madre: number): void {
    const h = historiaOf(this.sim)?.h;
    const W = this.w.world;
    if (!h || this.defs.length >= 32) return;
    const sitios: SitioParaGrande[] = h.sitios.map((s) => ({ x: s.x, y: s.y, tipo: s.tipo, cae: s.cae, clan: h.pueblos[s.pueblo]?.clan ?? -1, cuna: false }));
    const vivas = this.e.filter((e) => e.vida !== "muerta").map((e) => ({ x: this.defs[e.id].x, y: this.defs[e.id].y }));
    const p = armarGrande(this.rng, { W, sitios, guaridas: vivas, conRuina: false, clanes: W.clans.map((c) => c.id) });
    if (!p) return;
    let pueblo = 0, bd = 1e9;
    for (const q of h.pueblos) {
      const d = cheb(q.x, q.y, p.x, p.y);
      if (d < bd) (bd = d), (pueblo = q.id);
    }
    const lenguas = new Lenguas(h.seed, (c) => W.clans[c - 1]?.lang, 2);
    const usados = new Set(this.defs.flatMap((d) => d.nombres.map((n) => n.nombre.toLowerCase())));
    const nm = nombreBestia(lenguas, h.pueblos[pueblo]?.cultura ?? 0, this.rng.nextU32(), usados, this.rng);
    const eps = new Set(this.defs.map((d) => d.epiteto));
    const anio = Math.floor(this.sim.tick / TICKS_PER_YEAR);
    const g: GrandeDef = {
      id: this.defs.length, cuerpo: p.cuerpo, piel: p.piel, arma: p.arma, guarida: p.guarida, apetito: p.apetito, aleja: p.aleja,
      tamano: p.tamano, nombres: [{ pueblo, nombre: nm.nombre, glosa: nm.glosa }], epiteto: epitetoDe(this.rng, p, {}, eps), leyenda: [],
      x: p.x, y: p.y, sitio: -1, nace: anio, origen: p.origen, ...(p.dios !== undefined ? { dios: p.dios } : {}), ...(p.don ? { don: p.don } : {}),
    };
    this.defs.push(g);
    this.nuevas.push(g);
    const e = this.estadoNuevo(g, undefined, Math.max(25, this.dif.bestiasPct));
    e.vida = "ronda";
    e.hasta = -1;
    this.e.push(e);
    const texto = madre >= 0 ? GRANDE.naceDe(nombreCompleto(g), this.nombre(madre)) : GRANDE.nace(nombreCompleto(g), this.w.regionName(g.x, g.y));
    if (cheb(g.x, g.y, this.w.x, this.w.y) <= 12) this.sim.say(texto);
    this.hecho("nace", GRANDE.cronica.nace(nombreCompleto(g)));
    this.version++;
  }

  // ---------------------------------------------------------------- el día: la escalera con la colonia

  dia(): void {
    const t = this.sim.tick;
    if (t % TICKS_PER_SEASON < TICKS_PER_DAY) this.estacion();
    this.medirDia();
    this.heridasDeMuerte();
    // Los rastros se borran a los 6 días.
    if (this.rastros.length) {
      const out: number[] = [];
      for (let r = 0; r < this.rastros.length; r += 4) if (t - this.rastros[r + 3] < 6 * TICKS_PER_DAY) out.push(...this.rastros.slice(r, r + 4));
      if (out.length !== this.rastros.length) this.version++;
      this.rastros = out;
    }
    let activa = this.e.findIndex((e) => e.escalon === "rastro" || e.escalon === "ronda" || e.escalon === "llegada");
    for (const e of this.e) {
      const g = this.defs[e.id];
      if (!g) continue;
      if (e.vida === "muerta" || e.vida === "dormida" || e.vida === "herida") {
        if (e.escalon !== "sabe" && e.escalon !== "llegada") this.bajar(e, "sabe");
        continue;
      }
      const d = cheb(g.x, g.y, this.w.x, this.w.y);
      if (d > (e.vida === "hambrienta" ? ALCANCE_HAMBRE : ALCANCE)) {
        if (e.escalon !== "sabe" && e.escalon !== "llegada") this.bajar(e, "sabe");
        continue;
      }
      if (e.escalon === "llegada") continue; // la mueve el sistema del mapa
      const a = this.apetitoHoy(g);
      e.sin = a ? 0 : e.sin + 1;
      const pasado = t - e.desde;
      const saciada = t < e.saciada;
      if (e.escalon !== "sabe" && !a && e.sin >= BAJA_DIAS[e.escalon]) {
        const abajo = ESCALONES[ESCALONES.indexOf(e.escalon) - 1];
        this.bajar(e, abajo);
        if (abajo === "sabe" || abajo === "desperto") {
          this.sim.say(GRANDE.calma(this.nombre(g.id)));
          if (activa === this.e.indexOf(e)) activa = -1;
        }
        continue;
      }
      if (!a || saciada) continue;
      const dif = this.dif;
      if (e.escalon === "sabe") {
        if (this.rng.int(10000) < MIRA_PCT_DIA * dif.bestiasPct) this.despertar(e, g, a);
      } else if (e.escalon === "desperto") {
        if (pasado >= this.minimo("desperto") && (activa < 0 || activa === this.e.indexOf(e))) {
          activa = this.e.indexOf(e);
          this.aRastro(e, g);
        }
      } else if (e.escalon === "rastro") {
        if (this.rng.int(2) === 0) this.ponerRastro(g);
        if (pasado >= this.minimo("rastro")) this.aRonda(e, g, a);
      } else if (e.escalon === "ronda") {
        this.llevarse(g, false);
        if (pasado >= this.minimo("ronda") && t - e.rondaT >= Math.max(this.minimo("ronda"), AVISO_BESTIA_MIN_TICKS) && !this.ent) this.aLlegada(e, g, a);
      }
    }
    this.mu = [];
  }

  /**
   * Un juego desquiciado (2026-12-24): ¿este escalón pasa sin carta? (los que no están en `escalonesDe`: en clásico
   * despertó y ronda; en Desquiciado también el rastro). Pasan igual, con su señal en el mundo y con sus días: la
   * Grande tarda lo mismo en subir, solo calla la carta (sin los días llegaba unos 9 días antes y una colonia joven pasaba
   * hambre antes de la primera cosecha: ECON-01, semilla 2). La ronda conserva el aviso de la amenaza
   * (`AVISO_BESTIA_MIN_TICKS`) para que la defensa se prepare.
   */
  private calla(es: Escalon): boolean {
    return !escalonesDe(this.dif).includes(es);
  }
  private minimo(es: Escalon): number {
    return ticksMinimos(es, this.dif);
  }
  private subir(e: EstadoGrande, a: Escalon): void {
    e.escalon = a;
    e.desde = this.sim.tick;
    e.sin = 0;
    this.version++;
  }
  private bajar(e: EstadoGrande, a: Escalon): void {
    e.escalon = a;
    e.desde = this.sim.tick;
    e.sin = 0;
    if (a !== "ronda" && a !== "llegada") e.rondaT = -1;
    if (this.ca[7] === e.id) this.quitarCarta(0);
    this.version++;
  }
  private despertar(e: EstadoGrande, g: GrandeDef, a: Apetito): void {
    this.subir(e, "desperto");
    e.sabe = sabeMas(e.sabe, "oida");
    this.creer(e, g);
    const n = nombreCompleto(g);
    const trae = this.traeTexto(e, g, a);
    if (!this.calla("desperto")) this.carta({
      title: GRANDE.despertoTitulo(this.nombre(g.id)),
      text: GRANDE.despertoTexto(n, SENAL_DESPERTO[g.guarida], trae),
      options: [],
      gravity: "mala",
      source: "bestia:desperto",
      cause: GRANDE.despertoCausa(trae),
    });
    this.hecho("desperto", GRANDE.cronica.desperto(this.nombre(g.id)), 2);
  }
  private aRastro(e: EstadoGrande, g: GrandeDef): void {
    this.subir(e, "rastro");
    const pos = this.ponerRastro(g);
    const n = this.cercano(pos, 60);
    const quien = n >= 0 ? (this.sim.names[this.sim.agents.nameId[n]] ?? "Alguien") : "Alguien";
    if (n >= 0) this.sim.people?.addThought(this.sim.agents.nameId[n], "huella_enorme");
    if (!this.calla("rastro")) this.carta({
      title: GRANDE.rastroTitulo(this.nombre(g.id)),
      text: GRANDE.rastroTexto(quien, RASTRO_GRANDE[g.cuerpo].frase, this.donde(pos)),
      options: [],
      gravity: "mala",
      source: "bestia:rastro",
      cause: GRANDE.despertoCausa(this.traeTexto(e, g, this.apetitoHoy(g))),
      lugar: pos,
    });
    this.hecho("rastro", GRANDE.cronica.rastro(this.nombre(g.id), quien), 1);
  }
  /** En ronda: se lleva algo de afuera cada noche ("ganado perdido"). */
  private llevarse(g: GrandeDef, fuerte: boolean): string {
    const s = this.sim.stock;
    const q = Math.min(Math.floor(s.food), (fuerte ? 8 : 3) * this.lado(g));
    if (q <= 0) return GRANDE.llevo.nada;
    s.food -= q;
    return GRANDE.llevo.comida(q);
  }
  private opcionesRonda(e: EstadoGrande, g: GrandeDef): string[] {
    const o = [GRANDE.opLindero, GRANDE.opOfrenda(OFRENDA_POR_LADO * this.lado(g))];
    if (e.alejaSabida >= 0) o.push(GRANDE.opAhuyentar(GRANDE.conAleja[ALEJAS_GRANDE[e.alejaSabida]]));
    o.push(GRANDE.opCazar, GRANDE.opEsperar);
    return o;
  }
  private aRonda(e: EstadoGrande, g: GrandeDef, a: Apetito): void {
    this.subir(e, "ronda");
    e.rondaT = this.sim.tick;
    const llevo = this.llevarse(g, true);
    const trae = this.traeTexto(e, g, a);
    this.quitarCarta(0);
    if (this.calla("ronda")) {
      // Sin carta: lo que se llevó de noche es la señal (dicho en la barra).
      this.sim.say(corto(`${this.nombre(g.id)}: ${llevo}`, 120));
      this.hecho("ronda", GRANDE.cronica.ronda(this.nombre(g.id)), 2);
      return;
    }
    const ops = this.opcionesRonda(e, g);
    this.ca[0] = this.carta({
      title: GRANDE.rondaTitulo(this.nombre(g.id)),
      text: GRANDE.ronda(nombreCompleto(g), llevo, trae),
      options: ops,
      auto: ops.length - 1,
      gravity: "mala",
      source: "bestia:ronda",
      cause: GRANDE.llegadaCausa(trae, this.alejaSabidaTexto(e)),
    });
    this.ca[7] = g.id;
    this.hecho("ronda", GRANDE.cronica.ronda(this.nombre(g.id)), 2);
  }

  // ---------------------------------------------------------------- la llegada: la bestia en el mapa local

  private aLlegada(e: EstadoGrande, g: GrandeDef, a: Apetito): void {
    const sim = this.sim;
    const m = sim.map;
    // Nivel: la cavadora llega por la roca, donde está la gente más honda; las demás, por la superficie.
    let z = 0;
    if (g.piel === "cavadora") {
      const ag = sim.agents;
      for (let k = 0; k < ag.count; k++) if (ag.tier[k] === Tier.Detailed && ag.activity[k] !== Activity.Dead) z = Math.max(z, this.zi(ag.pos[k]));
    }
    const b = this.borde(g);
    const cx = this.W >> 1, cy = this.H >> 1;
    let boca = -1;
    for (const zz of z > 0 ? [z, 0] : [0]) {
      for (let k = 0; k <= 64 && boca < 0; k++) {
        const x = Math.round(b.x + ((cx - b.x) * k) / 64), y = Math.round(b.y + ((cy - b.y) * k) / 64);
        if (!m.inBounds(x, y, zz)) continue;
        const i = m.idx(x, y, zz);
        if (m.walkable(i)) boca = i;
      }
      if (boca >= 0) break;
    }
    if (boca < 0) return; // no hay por dónde: sigue rondando
    this.subir(e, "llegada");
    e.sabe = sabeMas(e.sabe, "vista");
    e.dicen = false;
    const refugio = false;
    this.ent = { g: g.id, pos: boca, boca, hasta: sim.tick + LLEGADA_DIAS * TICKS_PER_DAY, obj: -1, cosas: 0, golpes: 0, cd: 0, refugio, sale: false, atacada: false, camino: [], caminoA: -1 };
    this.ent.obj = this.objetivo(g);
    this.quitarCarta(0);
    this.quitarCarta(1);
    const primera = e.visitas === 0;
    this.ca[1] = this.carta({
      title: GRANDE.llegadaTitulo(this.nombre(g.id)),
      text: GRANDE.llegada(nombreCompleto(g), this.donde(boca), primera && !this.dif.primeraVisitaHiere), // la carta no promete lo que la dificultad no cumple
      options: [GRANDE.opRefugio, GRANDE.opOfrenda(OFRENDA_POR_LADO * this.lado(g)), GRANDE.opCazar],
      auto: 0,
      gravity: "amenaza",
      source: "bestia:llegada",
      cause: GRANDE.llegadaCausa(apetitoTexto({ apetito: [a] }), this.alejaSabidaTexto(e)),
      lugar: boca,
    });
    this.ca[6] = g.id;
    const n = this.cercano(boca, 30);
    if (n >= 0) sim.people?.addThought(sim.agents.nameId[n], "vio_grande");
    this.hecho("llegada", GRANDE.cronica.llegada(this.nombre(g.id), e.visitas + 1), 2);
  }
  /** Lo que busca: una hoguera encendida de su nivel (humo, luz, olor), o el centro del campamento. */
  private objetivo(g: GrandeDef): number {
    const en = this.ent!;
    const z = this.zi(en.pos);
    const x = this.xi(en.pos), y = this.yi(en.pos);
    const s = stoneAgeOf(this.sim);
    let best = -1, bd = 1e9;
    if (s) for (let h = 0; h < s.hearthPos.length; h++) {
      const p = s.hearthPos[h];
      if (s.hearthFuel[h] <= 0 || this.zi(p) !== z) continue;
      const d = cheb(this.xi(p), this.yi(p), x, y);
      if (d < bd) (bd = d), (best = p);
    }
    if (best >= 0) return best;
    const h = huertosOf(this.sim);
    if (h && z === 0) for (const b of h.bancales) {
      if (b.z !== 0 || !b.tiles.length) continue;
      const p = b.tiles[0];
      const d = cheb(this.xi(p), this.yi(p), x, y);
      if (d < bd) (bd = d), (best = p);
    }
    if (best >= 0) return best;
    return this.sim.map.idx(this.W >> 1, this.H >> 1, z);
  }
  /** Cada MUEVE ticks, la que está en el mapa da un paso y hace lo suyo. */
  mover(): void {
    const en = this.ent;
    if (!en) return;
    const sim = this.sim;
    const m = sim.map;
    const g = this.defs[en.g];
    const e = this.e[en.g];
    const t = sim.tick;
    if (!en.sale && (t >= en.hasta || en.cosas >= COSAS_MAX)) {
      en.sale = true;
      en.obj = en.boca;
    }
    const meta = en.obj;
    const lado = this.lado(g);
    const x = this.xi(en.pos), y = this.yi(en.pos);
    if (this.zi(meta) === this.zi(en.pos) && cheb(x, y, this.xi(meta), this.yi(meta)) <= (en.sale ? 0 : lado - 1)) {
      if (en.sale) return this.irse(e, g);
      this.golpearCosa(g, meta);
      en.cosas++;
      en.obj = en.cosas >= COSAS_MAX ? en.boca : this.objetivo(g);
      if (en.cosas >= COSAS_MAX) en.sale = true;
    } else {
      // Un paso por el camino a la meta (se busca cuando cambia la meta o se acaba; el camino va en el bloque).
      if (!en.camino.length || en.caminoA !== meta) {
        const pf = pathfinderOf(sim);
        const r = en.sale ? 0 : lado - 1;
        const mx = this.xi(meta), my = this.yi(meta), mz = this.zi(meta);
        const c = pf?.nearest(en.pos, (i) => this.zi(i) === mz && cheb(this.xi(i), this.yi(i), mx, my) <= r, 1 << 14) ?? null;
        en.camino = c ? Array.from(c) : [];
        en.caminoA = meta;
        if (!c) {
          // No hay por dónde: si iba a algo, se conforma con lo que tiene a mano; si se iba, sale por donde está.
          if (en.sale || t >= en.hasta) return this.irse(e, g);
          en.cosas++;
          en.obj = en.cosas >= COSAS_MAX ? en.boca : this.objetivo(g);
          if (en.cosas >= COSAS_MAX) en.sale = true;
          return;
        }
      }
      const sig = en.camino.shift();
      if (sig !== undefined && m.walkable(sig)) {
        en.pos = sig;
        this.version++;
      } else en.camino = [];
    }
    // Las personas: la primera vez no, salvo que la ataquen; con refugio, nadie está afuera. Con la defensa de la 9b
    // instalada, el choque con la gente lo lleva ella (toma la llegada por `AmenazaHook`): aquí solo las cosas.
    if (defensaDe(sim)) return;
    // Un juego desquiciado (2026-12-24): en clásico y Desquiciado la primera visita también hiere (nunca mata en el acto).
    if (en.refugio || en.golpes >= GOLPES_MAX || t < en.cd || (e.visitas === 0 && !en.atacada && !this.dif.primeraVisitaHiere)) return;
    const a = this.cercano(en.pos, lado);
    if (a < 0) return;
    en.cd = t + 2 * TICKS_POR_HORA;
    en.golpes++;
    this.golpearPersona(g, a);
  }
  private golpearCosa(g: GrandeDef, pos: number): void {
    const sim = this.sim;
    const B = this.nombre(g.id);
    const s = stoneAgeOf(sim);
    const h = s ? s.hearthPos.indexOf(pos) : -1;
    if (s && h >= 0 && s.hearthFuel[h] > 0) {
      s.hearthFuel[h] = 0;
      sim.say(GOLPE_COSA.hoguera(B));
    }
    const hu = huertosOf(sim);
    const b = hu ? hu.bancalAt(pos) : -1;
    if (hu && b >= 0 && hu.bancales[b]) {
      hu.bancales[b].growth = Math.floor(hu.bancales[b].growth / 2);
      sim.say(GOLPE_COSA.huerto(B));
    }
    const q = Math.min(Math.floor(sim.stock.food), 5 * this.lado(g));
    if (q > 0) {
      sim.stock.food -= q;
      sim.say(GOLPE_COSA.despensa(B, q));
    } else if (sim.stock.stone > 0) {
      const p = Math.min(sim.stock.stone, 6 * this.lado(g));
      sim.stock.stone -= p;
      sim.say(GOLPE_COSA.piedra(B, p));
    }
    this.version++;
  }
  /** Un golpe a una persona: por `injure`, como las heridas de siempre (ninguno mata en el acto). */
  private golpearPersona(g: GrandeDef, a: number): void {
    const sim = this.sim;
    const p = sim.agents.nameId[a];
    const n = this.persona(p);
    const B = this.nombre(g.id);
    const gp = GOLPE_PERSONA[g.arma];
    const mod = eventsOf(sim);
    const cause = `${gp.como} La trajo ${apetitoTexto(g)}; la aleja ${alejaTexto(g)}.`;
    if (g.arma === "chillido") {
      // Nadie durmió: el susto, a todos los de cerca.
      const ag = sim.agents;
      for (let k = 0; k < ag.count; k++) if (ag.tier[k] === Tier.Detailed && ag.activity[k] !== Activity.Dead) sim.people?.addThought(ag.nameId[k], "nadie_durmio");
    }
    if (mod) injure(mod.ctx, p, gp.grave, `Fue ${nombreCompleto(g)}. ${cause}`, claseDeArmaGrande(g.arma));
    sim.people?.addThought(p, "susto_bestia");
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Ataque, i: gp.grave ? 2 : 1, a: p, s: B, n: gp.grave ? 1 : 0 });
    if (gp.grave)
      sim.addCard({ title: corto(`${B} hirió a ${n.split(" ")[0]}`, 32), text: corto(gp.frase(B, n), 230), options: [], personId: p, gravity: "mala", source: "fauna:ataque", cause: corto(cause, 120) });
    else sim.say(gp.frase(B, n));
    this.version++;
  }
  /** Se va a su guarida: la escalera vuelve a "despertó" y queda saciada unas estaciones. */
  private irse(e: EstadoGrande, g: GrandeDef): void {
    const t = this.sim.tick;
    this.ent = null;
    e.visitas++;
    this.bajar(e, "desperto");
    e.saciada = Math.max(e.saciada, t + Math.floor((SACIADA_VISITA * TICKS_PER_SEASON * 100) / Math.max(25, this.dif.bestiasPct)));
    this.quitarCarta(1);
    this.sim.say(GRANDE.seVa(this.nombre(g.id)));
    // A veces deja su muda: guardarla la aleja (si su aleja es "muda", ya se sabe que sirve).
    if (!e.muda && this.rng.int(2) === 0) {
      e.muda = true;
      this.sim.say(GRANDE.muda(this.nombre(g.id)));
      if (g.aleja === "muda" && e.alejaSabida < 0) e.alejaSabida = ALEJAS_GRANDE.indexOf("muda");
    }
  }

  // ---------------------------------------------------------------- lo que decide el jugador

  elegir(card: number, option: number): void {
    if (card < 0) return;
    if (card === this.ca[0]) {
      const g = this.defs[this.ca[7]];
      this.ca[0] = -1;
      if (!g) return;
      const ops = this.opcionesRonda(this.e[g.id], g);
      const op = ops[option] ?? GRANDE.opEsperar;
      if (op === GRANDE.opLindero) this.lindero({ type: "criatura", act: "lindero", id: g.id });
      else if (op === ops[1]) this.ofrenda(g.id);
      else if (op === GRANDE.opCazar) this.caceria(g.id, undefined, "boca");
      else if (op !== GRANDE.opEsperar) this.ahuyentar(g.id);
    } else if (card === this.ca[1]) {
      const g = this.defs[this.ca[6]];
      this.ca[1] = -1;
      if (!g || !this.ent) return;
      if (option === 0) {
        this.ent.refugio = true;
        this.ent.hasta = Math.min(this.ent.hasta, this.sim.tick + TICKS_PER_DAY);
        this.sim.say(GRANDE.refugio);
        this.golpearCosa(g, this.ent.pos); // se lleva más de lo de afuera
      } else if (option === 1) this.ofrenda(g.id);
      else this.caceria(g.id, undefined, "boca");
    } else if (card === this.ca[2]) {
      this.ca[2] = -1;
      this.restos(this.ca[4], option);
    } else if (card === this.ca[3]) {
      this.ca[3] = -1;
      this.nido(this.ca[5], option === 1 ? "destruir" : "dejar");
    }
  }

  orden(c: CriaturaCommand): void {
    const id = c.id ?? -1;
    if (c.act === "quitar_lindero") {
      const l = this.linderos[id];
      if (!l) return;
      this.linderos.splice(id, 1);
      this.sim.say(GRANDE.linderoQuitado(this.nombre(l.g)));
      this.version++;
      return;
    }
    if (!this.defs[id] || !this.e[id]) return;
    if (c.act === "lindero") this.lindero(c);
    else if (c.act === "ofrenda") this.ofrenda(id);
    else if (c.act === "ahuyentar") this.ahuyentar(id);
    else if (c.act === "caceria") this.caceria(id, c.quienes, c.opcion ?? "boca");
    else if (c.act === "restos") this.restos(id, ["reliquia", "pieza", "venta", "nunca"].indexOf(c.opcion ?? "reliquia"));
    else if (c.act === "nido") this.nido(id, c.opcion === "destruir" ? "destruir" : "dejar");
  }

  lindero(c: CriaturaCommand): void {
    const g = this.defs[c.id ?? -1];
    if (!g || this.linderos.length >= LINDEROS_MAX) return;
    const ok = (v: number | undefined) => Number.isInteger(v);
    let l: Lindero;
    if (ok(c.x0) && ok(c.y0) && ok(c.x1) && ok(c.y1) && (c.x0 !== c.x1 || c.y0 !== c.y1)) l = { g: g.id, k: 2, x0: c.x0!, y0: c.y0!, x1: c.x1!, y1: c.y1!, z: c.z ?? 0 };
    else if (c.pos === -1 && ok(c.z)) l = { g: g.id, k: 0, x0: 0, y0: 0, x1: 0, y1: 0, z: Math.max(0, c.z!) };
    else if (ok(c.pos)) l = { g: g.id, k: 1, x0: 0, y0: 0, x1: 0, y1: 0, z: 0 };
    else l = this.linderoSolo(g);
    this.linderos.push(l);
    const n = this.nombre(g.id);
    this.sim.say(l.k === 0 ? GRANDE.linderoHondo(n, l.z) : l.k === 1 ? GRANDE.linderoCharca(n) : GRANDE.linderoLinea(n));
    this.hecho("lindero", GRANDE.cronica.lindero(n));
    this.version++;
  }
  /** El lindero de la carta: según lo que la trae, "no más hondo que aquí", "no sacar agua" o una línea entre ella y nosotros. */
  private linderoSolo(g: GrandeDef): Lindero {
    const a = this.apetitoHoy(g) ?? g.apetito[0];
    if (a === "ruido_cantera" || a === "luz_oscuro" || a === "metal_fundido") {
      let z = 0;
      for (const p of [...this.mu, ...this.lit]) z = Math.max(z, this.zi(p));
      return { g: g.id, k: 0, x0: 0, y0: 0, x1: 0, y1: 0, z };
    }
    if (a === "agua_desviada") return { g: g.id, k: 1, x0: 0, y0: 0, x1: 0, y1: 0, z: 0 };
    const b = this.borde(g);
    const cx = this.W >> 1, cy = this.H >> 1;
    const px = Math.round(b.x + (cx - b.x) / 3), py = Math.round(b.y + (cy - b.y) / 3);
    const vx = cx - b.x, vy = cy - b.y;
    return { g: g.id, k: 2, x0: px - vy, y0: py + vx, x1: px + vy, y1: py - vx, z: 0 };
  }

  ofrenda(id: number): void {
    const g = this.defs[id];
    const e = this.e[id];
    if (!g || !e || e.vida === "muerta") return;
    const sim = this.sim;
    const q = OFRENDA_POR_LADO * this.lado(g);
    const n = this.nombre(id);
    if (sim.stock.food < q) return sim.say(GRANDE.ofrendaNoAlcanza(n, q));
    sim.stock.food -= q;
    const t = sim.tick;
    const o: Ofrenda = { t, que: "carne", id: q, n: q, quien: -1 };
    this.dadas.push({ ...o, g: id });
    if (this.dadas.length > 24) this.dadas.shift();
    e.ofrendas += q;
    // Saciada hasta el fin de la estación; la sierva de un dios la entiende y no viene en un año.
    const finEst = (Math.floor(t / TICKS_PER_SEASON) + 1) * TICKS_PER_SEASON;
    const sierva = g.origen === "sierva" && g.dios !== undefined;
    e.saciada = Math.max(e.saciada, sierva ? t + TICKS_PER_YEAR : finEst);
    sim.say(GRANDE.ofrenda(n, q, e.ofrendas));
    if (sierva) {
      const clan = this.w.world.clans[g.dios!];
      if (clan) {
        sim.say(GRANDE.ofrendaSierva(n, clan.spirit.name));
        this.w.relation[clan.id] = Math.min(100, this.w.relation[clan.id] + 2);
      }
    }
    if (this.ent && this.ent.g === id) this.ent.sale = true;
    if (e.escalon === "ronda") this.bajar(e, "rastro");
    this.magia.ofrenda(id, o);
    for (const r of this.rn) if (r[1] === id && r[3] === 0 && t - r[2] < 20 * TICKS_PER_YEAR) this.rnPoner(r[0], id, 2);
    this.hecho("ofrenda", GRANDE.cronica.ofrenda(n, q));
    this.version++;
  }

  ahuyentar(id: number): void {
    const g = this.defs[id];
    const e = this.e[id];
    if (!g || !e || e.vida === "muerta") return;
    const sim = this.sim;
    const n = this.nombre(id);
    if (e.alejaSabida < 0) return sim.say(GRANDE.ahuyentaNoSe(n));
    const k = ALEJAS_GRANDE[e.alejaSabida];
    const s = stoneAgeOf(sim);
    let puede = false;
    if (k === "fuego_grande") puede = this.lit.length >= 2 && !!s && s.fuel >= 10;
    else if (k === "humo_amargo") puede = !!s && s.fuel >= 6;
    else if (k === "silencio") puede = this.mu.length === 0;
    else if (k === "agua_corre") puede = (aguaOf(sim)?.obras.acequias ?? []).some((c) => c.built.length > 0);
    else if (k === "sal") puede = sim.stock.stone >= 20;
    else puede = e.muda;
    if (!puede) return sim.say(GRANDE.ahuyentaSinCon(n, GRANDE.falta[k]));
    if (k === "fuego_grande") s!.fuel -= 10;
    else if (k === "humo_amargo") s!.fuel -= 6;
    else if (k === "sal") sim.stock.stone -= 20;
    const con = GRANDE.conAleja[k];
    if (k !== (g.aleja as AlejaGrande)) {
      // Lo que se decía era falso: no sirve, y ahora se sabe que no.
      sim.say(GRANDE.ahuyentaFalla(n, con));
      e.alejaSabida = -1;
      this.version++;
      return;
    }
    e.dicen = false;
    sim.say(GRANDE.ahuyentaOk(n, con));
    if (this.ent && this.ent.g === id) this.ent.sale = true;
    else if (e.escalon !== "sabe" && e.escalon !== "llegada") this.bajar(e, "desperto");
    e.saciada = Math.max(e.saciada, sim.tick + TICKS_PER_SEASON);
    this.hecho("ahuyento", GRANDE.cronica.ahuyento(n, con));
    this.version++;
  }

  /** Quiénes irían a la cacería: los adultos sanos con más Combate (la colonia propone). */
  cazadores(quienes?: number[]): number[] {
    const sim = this.sim;
    const pe = sim.people instanceof People ? sim.people : null;
    const ctx = eventsOf(sim)?.ctx;
    if (!pe) return [];
    const ag = sim.agents;
    const ok = (p: number) => {
      const a = pe.agentOf[p];
      return a >= 0 && ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && pe.ageOf(p) >= ADULT_AGE && !(ctx?.injured(p) ?? false);
    };
    if (quienes?.length) return quienes.filter(ok).slice(0, CAZADORES_MAX);
    const vivos: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && ok(ag.nameId[a])) vivos.push(ag.nameId[a]);
    vivos.sort((a, b) => pe.skillLevel(b, 5) - pe.skillLevel(a, 5) || a - b);
    return vivos.slice(0, CAZADORES_MAX);
  }
  /** Lo que dice la carta de la cacería: la palabra y las causas (sin tirar el azar). */
  chanceCaceria(id: number, quienes: number[], donde: string): { palabra: string; causas: string[]; mods: Modificador[]; nuestra: number } {
    const g = this.defs[id];
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    const gg = ganchosDe(this.sim);
    let nuestra = 0;
    for (const p of quienes) {
      const a = pe?.agentOf[p] ?? -1;
      const ar = armasDe(gg, a);
      nuestra += 10 + 3 * (pe?.skillLevel(p, 5) ?? 0) + ar.arma + Math.floor(ar.armadura / 2);
    }
    const causas: string[] = [];
    const mods: Modificador[] = [];
    let pct = 100;
    if (g.piel === "pizarra") {
      if (this.era() < 2) {
        pct -= 40;
        causas.push(GRANDE.causa.pizarra);
        mods.push({ bando: 0, fuerzaPct: -40, aguante: 0, golpes: [], causa: GRANDE.causa.pizarra });
      } else causas.push(GRANDE.causa.bronce);
    }
    if (donde === "foso") {
      if (g.piel === "muchos_ojos") causas.push(GRANDE.causa.ojos);
      else {
        pct += 30;
        causas.push(GRANDE.causa.foso);
        mods.push({ bando: 0, fuerzaPct: 30, aguante: 0, golpes: [], causa: GRANDE.causa.foso });
      }
    }
    if (g.herida?.lado) {
      const c = GRANDE.causa.herida(g.herida.texto, g.herida.lado);
      pct += 15;
      causas.push(c);
      mods.push({ bando: 0, fuerzaPct: 15, aguante: 0, golpes: [], causa: c });
    }
    if (g.piel === "vieja") mods.push({ bando: 1, fuerzaPct: -25, aguante: 0, golpes: [], causa: "es vieja y lenta" });
    causas.push(quienes.length <= 2 ? GRANDE.causa.pocos : GRANDE.causa.muchos(quienes.length));
    const r = Math.floor((nuestra * pct) / Math.max(1, FUERZA[g.tamano]));
    const palabra = GRANDE.palabras[r < 30 ? 0 : r < 60 ? 1 : r < 90 ? 2 : r < 130 ? 3 : 4];
    return { palabra, causas, mods, nuestra };
  }

  /** La gran cacería: se resuelve con la fórmula de la 9 (`resolverResumido`) y sus golpes. */
  caceria(id: number, quienes: number[] | undefined, donde: string): void {
    const g = this.defs[id];
    const e = this.e[id];
    const sim = this.sim;
    if (!g || !e || e.vida === "muerta") return;
    const n = this.nombre(id);
    const van = this.cazadores(quienes);
    if (!van.length) return sim.say(GRANDE.sinCazadores);
    const pe = sim.people as People;
    const gg = ganchosDe(sim);
    const ch = this.chanceCaceria(id, van, donde);
    sim.say(GRANDE.caceriaTexto(van.map((p) => this.persona(p).split(" ")[0]).join(", "), GRANDE.donde[donde] ?? "a buscarla", GRANDE.chance(ch.palabra, ch.causas)));
    const nuestros: Luchador[] = van.map((p) => {
      const a = pe.agentOf[p];
      const ar = armasDe(gg, a);
      return { agente: a, persona: p, combate: pe.skillLevel(p, 5), arma: ar.arma, armadura: ar.armadura, animo: 0, causa: `Combate ${pe.skillLevel(p, 5)}, ${ar.causa}` };
    });
    const entrada: ChoqueEntrada = {
      guerra: -1,
      atacante: { k: "colonia", ciudad: 0 },
      defensor: { k: "bestia", id },
      nuestros,
      ellos: { n: 1, fuerza: FUERZA[g.tamano], aguante: 100, nombrados: [], causa: nombreCompleto(g) },
      lugar: { muro: 0, puerta: 0, ancho: donde === "boca" ? 2 : 0, altura: false, noche: false, trampas: [] },
      postura: "salir",
      defiende: 1,
    };
    const res = resolverResumido(this.rng, entrada, { dificultad: this.dif.id, mods: ch.mods, casa: [false, false] });
    if (this.ent && this.ent.g === id) this.ent.atacada = true;
    e.sabe = "estudiada";
    e.dicen = false;
    // Los golpes a los nuestros: leves y graves por `injure`; los de muerte esperan su desenlace (no matan hoy).
    const mod = eventsOf(sim);
    let bajas = 0;
    for (const gp of res.golpes) {
      if (gp.bando === 1) {
        bajas += bajaDe(gp.grado);
        continue;
      }
      if (gp.persona < 0) continue;
      const de = `Fue ${nombreCompleto(g)}, en la gran cacería.`;
      if (gp.grado === "muerte") {
        if (this.hm.some((h) => h[0] === gp.persona)) continue;
        if (gp.enElActo) {
          this.desenlace(gp.persona, de, 0, id);
          continue;
        }
        this.hm.push([gp.persona, sim.tick + Math.max(6, gp.avisoHoras) * TICKS_POR_HORA, sim.tick, id]);
        if (mod) injure(mod.ctx, gp.persona, true, de, claseDeArmaGrande(g.arma));
        this.st.enfermeria.deMuerte?.(gp.persona, de, sim.tick + Math.max(6, gp.avisoHoras) * TICKS_POR_HORA); // E3: primero en el triage
        sim.addCard({ title: corto(`Herido de muerte`, 32), text: corto(GRANDE.heridaMuerte(this.persona(gp.persona), n), 230), options: [], personId: gp.persona, gravity: "mala", source: "herida:fiebre", cause: corto(de, 120) });
      } else if (mod) injure(mod.ctx, gp.persona, gp.grado === "grave", de, claseDeArmaGrande(g.arma));
    }
    e.heridas += bajas;
    if (e.heridas >= VIDA[g.tamano]) {
      const quien = van[0];
      sim.say(GRANDE.caceriaGana(n, this.persona(quien)));
      for (const p of van) sim.people?.addThought(p, "cazo_grande");
      this.morir(e, g, quien, "en la gran cacería");
      // Peleas, parte 7 ("Huellas y fama"): cómo cayó (dónde, con qué arma) y quién cubrió a quién; el apodo de quien la
      // tumbó va en `s2` (lo muestra la biografía). Solo cambia el texto del mismo hecho (src/core/guerra/fama.ts).
      const cubierto = cubiertoEn(res.golpes, -1, van);
      let cubre = -1;
      if (cubierto >= 0) {
        const tocados = new Set(res.golpes.filter((x) => x.bando === 0 && x.grado !== "leve").map((x) => x.persona));
        cubre = van.find((p) => p !== cubierto && !tocados.has(p)) ?? -1;
      }
      const corto1 = (p: number) => this.persona(p).split(" ")[0];
      const x = FAMA.grande(nombreCompleto(g), this.persona(quien), armaDeFama(sim, quien), donde === "foso", cubre >= 0 && cubre !== quien ? corto1(cubre) : null, cubierto >= 0 && cubre >= 0 ? corto1(cubierto) : null);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: `${PREFIJO_BESTIA}caza`, x: corto(x, 230), a: quien, s2: FAMA.apodoGrande(esMujer(sim, quien)) });
    } else if (res.cede === "ellos") {
      sim.say(GRANDE.caceriaHuye(n));
      if (this.ent && this.ent.g === id) this.ent = null;
      this.quitarCarta(1);
      e.vida = "herida";
      e.hasta = sim.tick + 2 * TICKS_PER_SEASON;
      this.bajar(e, "sabe");
      this.hecho("caceria", GRANDE.cronica.caceria(n));
    } else {
      sim.say(GRANDE.caceriaPierde(n));
      this.hecho("caceria", GRANDE.cronica.caceria(n));
    }
    this.version++;
  }

  private heridasDeMuerte(): void {
    const t = this.sim.tick;
    this.hm = this.hm.filter((h) => {
      if (t < h[1]) return true;
      this.desenlace(h[0], `Fue ${nombreCompleto(this.defs[h[3]])}, en la gran cacería.`, Math.floor((t - h[2]) / TICKS_POR_HORA), h[3]);
      return false;
    });
  }
  /** La costura de la 9b/9d: lo decide la enfermería (sin E3, `ENFERMERIA_NULA` no mata). */
  private desenlace(p: number, de: string, horas: number, _g: number): void {
    const sim = this.sim;
    const d = this.st.enfermeria.desenlace(p, de, horas, GRANDE.secuela);
    const a = (sim.people instanceof People ? sim.people.agentOf[p] : -1) ?? -1;
    if (d.muere && this.dif.grandeMata && a >= 0) {
      kill(sim, this.st, a, "sus heridas", d.porque || [de, ...d.causa].join(" "));
      return;
    }
    const mod = eventsOf(sim);
    if (mod) injure(mod.ctx, p, true, de);
    sim.say(GRANDE.salvo(this.persona(p)));
  }

  private morir(e: EstadoGrande, g: GrandeDef, por: number, causa: string): void {
    const sim = this.sim;
    const t = sim.tick;
    e.vida = "muerta";
    e.muere = t;
    e.mato = por;
    if (e.escalon !== "sabe") this.bajar(e, "sabe");
    const enMapa = this.ent?.g === g.id ? this.ent.pos : -1;
    if (enMapa >= 0) this.ent = null;
    this.quitarCarta(0);
    this.quitarCarta(1);
    const l: LugarDeMuerte = { t, ciudad: enMapa >= 0 ? 0 : -1, casilla: enMapa, x: enMapa >= 0 ? this.w.x : g.x, y: enMapa >= 0 ? this.w.y : g.y, por, causa };
    this.lugares.push({ g: g.id, l });
    this.magia.alMorir({ k: "grande", id: g.id }, l);
    if (por < 0) {
      if (e.sabe !== "nada") sim.say(GRANDE.muereVieja(nombreCompleto(g)));
      this.hecho("muere", GRANDE.cronica.muere(this.nombre(g.id)));
    } else {
      // Los clanes que asolaba nos lo agradecen; el clan cuyo espíritu servía, no.
      for (const r of this.rn.slice()) if (r[1] === g.id && r[3] === 0 && t - r[2] < 20 * TICKS_PER_YEAR) this.rnPoner(r[0], g.id, 1);
      if (g.dios !== undefined && this.w.world.clans[g.dios]) this.w.relation[g.dios] = Math.max(-100, this.w.relation[g.dios] - 8);
      this.quitarCarta(2);
      this.ca[2] = this.carta({ title: GRANDE.restosTitulo(this.nombre(g.id)), text: GRANDE.restosTexto(nombreCompleto(g)), options: [...GRANDE.restosOp], auto: 0, gravity: "neutra", source: "bestia:restos", cause: corto(`Cayó ${causa}.`, 120) });
      this.ca[4] = g.id;
      if (e.crias > 0) {
        this.quitarCarta(3);
        this.ca[3] = this.carta({ title: GRANDE.criasTitulo(this.nombre(g.id)), text: GRANDE.criasTexto(this.nombre(g.id), e.crias), options: [...GRANDE.criasOp], auto: 0, gravity: "neutra", source: "bestia:crias", cause: "Su madre cayó en la cacería." });
        this.ca[5] = g.id;
      }
    }
    if (e.crias > 0 && por < 0) this.nido(g.id, "dejar");
    this.version++;
  }
  private rnPoner(clan: number, g: number, k: number): void {
    if (this.rn.some((r) => r[0] === clan && r[1] === g && r[3] === k)) return;
    this.rn.push([clan, g, this.sim.tick, k]);
    if (this.rn.length > 24) this.rn.shift();
    if (this.w.world.clans[clan]) this.w.relation[clan] = Math.min(100, this.w.relation[clan] + (k === 1 ? 10 : 4));
  }
  restos(id: number, op: number): void {
    const g = this.defs[id];
    const e = this.e[id];
    if (!g || !e || e.vida !== "muerta" || e.mato < 0) return;
    const n = nombreCompleto(g);
    const s = stoneAgeOf(this.sim);
    const L = this.lado(g);
    if (op === 1 && s) {
      s.bone += 10 * L;
      s.hide += 4 * L;
      this.sim.say(GRANDE.restos.pieza(n, 10 * L, 4 * L));
    } else this.sim.say(op === 0 ? GRANDE.restos.reliquia(n) : op === 2 ? GRANDE.restos.venta(n) : GRANDE.restos.nunca(n));
    // C5d (criaturas/piezas.ts): la reliquia y las piezas dejan un trofeo con nombre, de quien dio el golpe.
    if (op === 0 || op === 1) this.restosHook?.(g, e.mato, n);
    this.hecho("restos", op === 0 ? GRANDE.restos.reliquia(n) : op === 1 ? GRANDE.restos.pieza(n, 10 * L, 4 * L) : op === 2 ? GRANDE.restos.venta(n) : GRANDE.restos.nunca(n));
    e.mato = -2; // ya se decidió
  }
  nido(id: number, que: "dejar" | "destruir"): void {
    const e = this.e[id];
    if (!e || e.crias <= 0) return;
    const n = this.nombre(id);
    if (que === "dejar") {
      for (let k = 0; k < e.crias; k++) this.nac.push([this.sim.tick + (30 + this.rng.int(31)) * TICKS_PER_YEAR, id]);
      if (e.mato >= -1 || e.sabe !== "nada") this.sim.say(GRANDE.criasDejadas(n));
    } else this.sim.say(GRANDE.criasDestruidas(n));
    e.crias = 0;
    this.version++;
  }

  // ---------------------------------------------------------------- lo que leen los demás (CriaturasApi)

  pendientes(): AmenazaBestia[] {
    const out: AmenazaBestia[] = [];
    const t = this.sim.tick;
    for (const e of this.e) {
      if (e.escalon !== "ronda" && e.escalon !== "llegada") continue;
      const g = this.defs[e.id];
      const a = this.apetitoHoy(g) ?? g.apetito[0];
      const trae = apetitoTexto({ apetito: [a] });
      const llega = e.escalon === "llegada" ? e.desde : Math.max(t, e.rondaT + Math.max(this.minimo("ronda"), AVISO_BESTIA_MIN_TICKS));
      out.push({
        bando: { k: "bestia", id: e.id },
        objetivo: "comer",
        grupo: { n: 1, fuerza: FUERZA[g.tamano], aguante: 100, nombrados: [], causa: nombreCompleto(g) },
        causa: `La trae ${trae}.`,
        aviso: e.escalon === "llegada" ? `${this.nombre(e.id)} entró.` : `${this.nombre(e.id)} ronda desde hace ${Math.max(0, Math.floor((t - e.rondaT) / TICKS_PER_DAY))} días.`,
        avisoTick: e.rondaT,
        llegaTick: llega,
        razon: { k: "bestia", frase: `La trae ${trae}`, t: e.rondaT, peso: 0 },
        escalon: e.escalon,
      });
    }
    return out;
  }
  bestiasDeClan(clan: number): number[] {
    const cl = this.w.world.clans[clan];
    if (!cl) return [];
    const b = this.w.world.biome[cl.y * this.w.world.w + cl.x];
    const out: number[] = [];
    for (const c of Object.values(CRIATURA)) if (c && c.capa === "superficie" && (!c.biomas.length || c.biomas.includes(b)) && (c.vinculos.includes("criar") || c.vinculos.includes("domar"))) out.push(c.sp);
    return out.sort((a, z) => a - z);
  }
  renombre(clan: number): { n: number; frase: string } | null {
    let best: { n: number; frase: string } | null = null;
    for (const r of this.rn) {
      if (r[0] !== clan || r[3] === 0) continue;
      const n = r[3] === 1 ? 10 : 4;
      if (!best || n > best.n) best = { n, frase: r[3] === 1 ? `Matamos a ${this.nombre(r[1])}, que los asolaba` : `Apaciguamos a ${this.nombre(r[1])}, que los asolaba` };
    }
    return best;
  }
  ofrendas(grande: number): readonly Ofrenda[] {
    return this.dadas.filter((o) => o.g === grande).map(({ g: _g, ...o }) => o);
  }
  lugarDeMuerte(m: Muerto): LugarDeMuerte | null {
    if (m.k !== "grande") return null;
    return this.lugares.find((x) => x.g === m.id)?.l ?? null;
  }
  riesgoCelda(x: number, y: number): { ppm: number; frase: string } | null {
    let best: { ppm: number; frase: string } | null = null;
    for (const e of this.e) {
      if (e.vida !== "ronda" && e.vida !== "hambrienta") continue;
      if (cheb(e.x, e.y, x, y) > e.radio) continue;
      const g = this.defs[e.id];
      const ppm = Math.floor((RIESGO_PPM[g.tamano] * this.dif.bestiasPct) / 100);
      if (!best || ppm > best.ppm) best = { ppm, frase: GRANDE.riesgo(this.nombre(e.id)) };
    }
    return best;
  }

  // ---------------------------------------------------------------- lo que ve la pantalla

  grandeVista(e: EstadoGrande): GrandeVista {
    const g = this.defs[e.id];
    const h = historiaOf(this.sim)?.h;
    const otros = g.nombres.slice(1).map((n) => ({ pueblo: h?.pueblos[n.pueblo]?.nombre ?? "otros", nombre: n.nombre }));
    const ap = e.sabe === "nada" ? null : apetitoTexto(g);
    const dios = g.dios !== undefined ? this.w.world.clans[g.dios]?.spirit.name : undefined;
    return {
      id: e.id,
      nombre: g.nombres[0]?.nombre ?? "?",
      glosa: g.nombres[0]?.glosa ?? "",
      epiteto: g.epiteto,
      otros,
      cuerpo: g.cuerpo,
      tamano: g.tamano,
      texto: h ? textoGrande(h, g) : "",
      escalon: e.escalon,
      vida: e.vida,
      sabe: e.sabe,
      dicen: e.dicen,
      apetito: ap,
      aleja: this.alejaSabidaTexto(e),
      leyenda: h ? leyendaDe(h, g) : [],
      ...(e.sabe !== "nada" && cheb(g.x, g.y, this.w.x, this.w.y) <= ALCANCE + 2 ? { guarida: { x: g.x, y: g.y } } : {}),
      ...(e.vida === "ronda" || e.vida === "hambrienta" ? { radio: e.radio } : {}),
      ...(dios && g.origen !== "natural" && e.sabe !== "nada" ? { dios: g.origen === "sierva" ? `Es sierva de ${dios}` : `La hizo ${dios}` } : {}),
      // C6: para armarla en 3D (piel, arma y la herida vieja con su lado) y dónde está si está en el mapa.
      piel: g.piel,
      arma: g.arma,
      ...(g.herida ? { herida: { texto: g.herida.texto, lado: g.herida.lado } } : {}),
      ...(this.ent && this.ent.g === e.id ? { local: this.localDe(g) } : {}),
    };
  }
  /** La esquina (menor x e y) de su lado × lado, su nivel y hacia dónde mira (a lo que va), para la pantalla. */
  private localDe(g: GrandeDef): { x: number; y: number; z: number; yaw: number } {
    const en = this.ent!;
    const L = this.lado(g);
    const x = Math.max(0, Math.min(this.W - L, this.xi(en.pos) - (L >> 1)));
    const y = Math.max(0, Math.min(this.H - L, this.yi(en.pos) - (L >> 1)));
    const sig = en.camino[0] ?? en.obj;
    const yaw = Math.atan2(this.yi(sig) - this.yi(en.pos), this.xi(sig) - this.xi(en.pos));
    return { x, y, z: this.zi(en.pos), yaw };
  }
  vista(): CriaturasVista {
    return this.vistaNivel(0);
  }
  /** La foto de las criaturas del nivel z (lo de C1 más las Grandes). */
  vistaNivel(z: number): CriaturasVista {
    const ff = faunaFantasticaOf(this.sim);
    const niv = ff?.vistaNivel(z) ?? { rastros: new Int16Array(0), nidos: new Int16Array(0), velos: new Int16Array(0) };
    const mios: number[] = [];
    const t = this.sim.tick;
    for (let r = 0; r < this.rastros.length; r += 4) {
      const p = this.rastros[r];
      if (this.zi(p) !== z) continue;
      mios.push(this.xi(p), this.yi(p), this.rastros[r + 1], -1, Math.floor((t - this.rastros[r + 3]) / TICKS_PER_DAY));
    }
    const rastros = new Int16Array(niv.rastros.length + mios.length);
    rastros.set(niv.rastros);
    rastros.set(mios, niv.rastros.length);
    const conocidas = this.e.filter((e) => e.sabe !== "nada");
    const bestiario: EntradaBestiario[] = [...(ff?.bestiario() ?? [])];
    for (const e of conocidas) bestiario.push({ sp: -1, grande: e.id, nombre: nombreCompleto(this.defs[e.id]), sabe: e.sabe, linea: this.defs[e.id].epiteto, hecho: -1 });
    const rumores: CriaturasVista["rumores"] = [];
    for (const e of conocidas) if (e.vida !== "muerta" && e.dicen) rumores.push({ grande: e.id, x: e.x, y: e.y, f: 40, linea: `Dicen que ${nombreCompleto(this.defs[e.id])} vive en ${this.w.regionName(this.defs[e.id].x, this.defs[e.id].y)}.` });
    let peligro: CriaturasVista["peligro"];
    let pd = 1e9;
    for (const e of conocidas) {
      if (e.vida === "muerta") continue;
      const d = cheb(e.x, e.y, this.w.x, this.w.y);
      if (d <= ALCANCE && d < pd) {
        pd = d;
        peligro = { grande: e.id, linea: `⚔ peligro: ${nombreCompleto(this.defs[e.id])} ${e.vida === "dormida" ? "duerme" : e.escalon === "sabe" ? "está despierta" : "mira hacia acá"}` };
      }
    }
    return {
      bestiario,
      grandes: conocidas.map((e) => this.grandeVista(e)),
      rastros,
      nidos: niv.nidos,
      velos: niv.velos,
      rumores,
      ...(peligro ? { peligro } : {}),
      version: this.version,
    };
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const en = this.ent;
    const d: GrandesBlob = {
      f: GRANDES_FORMAT,
      g: this.e.map((e) => [
        e.id, VIDAS.indexOf(e.vida), e.hasta, ESCALONES.indexOf(e.escalon), e.desde, e.x, e.y, e.radio, e.saciada, e.ofrendas, e.visitas, e.crias,
        SABES.indexOf(e.sabe), e.dicen ? 1 : 0, e.muda ? 1 : 0, e.muere, e.mato, e.alejaSabida, e.sin, e.rondaT, e.heridas,
      ]),
      nv: this.nuevas,
      nac: this.nac,
      of: this.dadas.map((o) => [o.g, o.t, ["ganado", "carne", "pieza"].indexOf(o.que), o.id, o.n, o.quien]),
      li: this.linderos.map((l) => [l.g, l.k, l.x0, l.y0, l.x1, l.y1, l.z]),
      ra: this.rastros,
      caz: this.caz,
      mu: this.mu,
      ...(this.lit.length ? { lt: this.lit } : {}),
      hm: this.hm,
      lm: this.lugares.map(({ g, l }) => [g, l.t, l.ciudad, l.casilla, l.x, l.y, l.por, l.causa]),
      rn: this.rn,
      en: en ? [en.g, en.pos, en.boca, en.hasta, en.obj, en.cosas, en.golpes, en.cd, en.refugio, en.sale, en.atacada, en.caminoA, ...en.camino] : [],
      ca: this.ca,
    };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }
  restore(d: GrandesBlob): void {
    this.nuevas = d.nv;
    for (const g of d.nv) if (!this.defs[g.id]) this.defs[g.id] = g;
    this.e = d.g
      .filter((r) => this.defs[r[0]])
      .map((r) => ({
        id: r[0], vida: VIDAS[r[1]] ?? "ronda", hasta: r[2], escalon: ESCALONES[r[3]] ?? "sabe", desde: r[4], x: r[5], y: r[6], radio: r[7], saciada: r[8],
        ofrendas: r[9], visitas: r[10], crias: r[11], sabe: SABES[r[12]] ?? "nada", dicen: r[13] === 1, muda: r[14] === 1, muere: r[15], mato: r[16],
        alejaSabida: r[17], sin: r[18], rondaT: r[19], heridas: r[20],
      }));
    this.nac = d.nac;
    this.dadas = d.of.map((r) => ({ g: r[0], t: r[1], que: (["ganado", "carne", "pieza"] as const)[r[2]] ?? "carne", id: r[3], n: r[4], quien: r[5] }));
    this.linderos = d.li.map((r) => ({ g: r[0], k: (r[1] === 0 || r[1] === 1 ? r[1] : 2) as 0 | 1 | 2, x0: r[2], y0: r[3], x1: r[4], y1: r[5], z: r[6] }));
    this.rastros = d.ra;
    this.caz = d.caz;
    this.mu = d.mu;
    this.lit = d.lt ?? [];
    this.hm = d.hm;
    this.lugares = d.lm.map((r) => ({ g: r[0] as number, l: { t: r[1] as number, ciudad: r[2] as number, casilla: r[3] as number, x: r[4] as number, y: r[5] as number, por: r[6] as number, causa: String(r[7]) } }));
    this.rn = d.rn;
    const n = d.en as number[];
    this.ent = d.en.length >= 12
      ? { g: n[0], pos: n[1], boca: n[2], hasta: n[3], obj: n[4], cosas: n[5], golpes: n[6], cd: n[7], refugio: !!d.en[8], sale: !!d.en[9], atacada: !!d.en[10], caminoA: n[11], camino: n.slice(12) }
      : null;
    if (d.ca.length === 8) this.ca = d.ca;
  }
}

/** Lo que la ciudad que despierta trae del mundo (7b): las Grandes son del mundo; la escalera es de cada ciudad. */
export function mezclarGrandes(a: ArrayBuffer, b: ArrayBuffer | undefined): ArrayBuffer | undefined {
  const da = parseGrandesBlob(a);
  if (!da) return b;
  const db = b ? parseGrandesBlob(b) : null;
  if (!db) {
    // La que despierta no tenía bloque: empieza con las Grandes del mundo y sin escalera con ella.
    for (const r of da.g) {
      r[3] = 0;
      r[18] = 0;
      r[19] = -1;
    }
    return new TextEncoder().encode(JSON.stringify({ ...da, lt: undefined, li: [], ra: [], caz: [], mu: [], hm: [], en: [], ca: [-1, -1, -1, -1, -1, -1, -1, -1] })).buffer as ArrayBuffer;
  }
  // Del mundo (de la que se duerme): vida, celda, hasta, crías, muerte, nuevas, nacimientos, renombre. De la ciudad: lo demás.
  const porId = new Map(db.g.map((r) => [r[0], r]));
  const g = da.g.map((r) => {
    const mine = porId.get(r[0]);
    if (!mine) return [...r.slice(0, 3), 0, r[4], ...r.slice(5, 18), 0, -1, r[20]];
    const out = mine.slice();
    for (const k of [1, 2, 5, 6, 7, 11, 15, 16]) out[k] = r[k];
    if (r[1] === VIDAS.indexOf("muerta")) out[3] = 0;
    return out;
  });
  return new TextEncoder().encode(JSON.stringify({ ...db, g, nv: da.nv, nac: da.nac, rn: da.rn, lm: da.lm })).buffer as ArrayBuffer;
}

const modulos = new WeakMap<Sim, Grandes>();

/** Las criaturas de la partida (`CriaturasApi`): undefined sin mundo o sin Grandes. */
export function criaturasOf(sim: Sim): Grandes | undefined {
  return modulos.get(sim);
}

/**
 * Instala las Grandes en la partida (registerSystems, después de la fauna fantástica, con el mundo, la historia y el
 * exterior ya instalados). Sin mundo o sin Grandes no hace nada: ni bloque ni flujo.
 */
export function installGrandes(sim: Sim, st: SystemsState): Grandes | null {
  const blob = sim.restoreBlobs?.[GRANDES_BLOB];
  if (blob) delete sim.restoreBlobs![GRANDES_BLOB];
  const w = worldOf(sim);
  const h = historiaOf(sim)?.h;
  if (!w || !h) return null;
  const base = grandesDe(w.world, h);
  const d = blob ? parseGrandesBlob(blob) : null;
  if (!base.length && !d?.nv.length) return null;
  const gr = new Grandes(sim, st, w, base);
  if (d) gr.restore(d);
  else gr.iniciar();
  modulos.set(sim, gr);
  ganchosDe(sim).amenazas.push(gr.amenaza);
  peligroBestia.set(w.world, (x, y) => gr.riesgoCelda(x, y)?.ppm ?? 0);
  const sys = stoneAgeSystemOf(sim);
  if (sys) {
    const antes = sys.abatidaHook;
    const fauna = stoneAgeOf(sim)!.fauna;
    sys.abatidaHook = (k, sp, a) => {
      antes?.(k, sp, a);
      gr.cazada(fauna.pos[k]);
    };
  }
  sim.onCommand("criatura", (_s, c: Command) => {
    if (c.type === "criatura") gr.orden(c);
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") gr.elegir(c.card, c.option);
  });
  sim.addSystem({ name: "grandes-mapa", period: MUEVE, offset: 2, run: () => gr.mover() });
  sim.addSystem({ name: "grandes-muestra", period: MUESTRA, offset: 17, run: () => gr.muestra() });
  sim.addSystem({ name: "grandes", period: TICKS_PER_DAY, offset: DIA_OFFSET, run: () => gr.dia() });
  sim.saveHooks.set(GRANDES_BLOB, () => gr.serialize());
  return gr;
}

