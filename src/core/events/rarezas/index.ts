/**
 * Sucesos raros (fase 6d, primer tramo). Diseño: docs/diseno.md, "Sucesos raros y una historia que no se repite";
 * contenido: src/content/rarezas.ts. Encima de las cartas de siempre, el motor ARMA sucesos con piezas que ya existen en
 * la partida (causa × lugar × persona × objeto × desenlace):
 *
 *  - Riesgo por exposición: cada detonante tiene una tasa por siglo que se multiplica por su exposición (casillas cavadas
 *    en hulla, leña acopiada, raciones guardadas…, ×0,25 a ×4) y por el carácter del lugar (un multiplicador fijo por
 *    lugar y detonante, que sale del lugar y no se guarda: cada mundo tiene sus sucesos). Lo que nunca salió pesa el
 *    doble. Sin la causa no puede pasar.
 *  - Presupuesto de rareza: un cupo que se llena un punto por año (tope 2) y que frena lo curioso, lo bueno y los
 *    prodigios; los peligros físicos no se frenan (sería mentir sobre la causa) pero siempre dan SEÑAL antes y respetan
 *    la separación entre golpes del director. Lo que cambia por dificultad va en `PRESUPUESTO_POR_DIFICULTAD` (un
 *    juego desquiciado, C5): en calmo, después de cualquier suceso raro lo curioso espera 3 años (FX3); en clásico y
 *    Desquiciado el ritmo sube ×4 y ×8, sin esa espera, y un suceso sube la exposición de los de su familia o su lugar
 *    (cadenas, `cadenaDe`).
 *  - Señal antes del daño: lo que hace daño empieza como señal (carta con decisión y marca en el mapa) de 3 días o más;
 *    el desenlace depende de lo que se hizo.
 *  - Memoria: la firma (detonante × desenlace) no se repite salvo en los peligros, que citan al anterior; entre
 *    desenlaces sale uno al azar, pesado por lo específico; nadie protagoniza dos en 10 años.
 *  - La carta dice por qué (una cláusula verdadera por pieza), cuán raro (una vez cada N años en un lugar así) y si
 *    fue suerte. La crónica lo guarda (hecho Otro con s = "rareza:<firma>") y la tradición oral lo vuelve relato con su
 *    mito; los rarísimos y prodigios nombran el año en la lengua.
 *
 * Costo: un sistema cada 50 ticks (24 tajadas por día); cada tajada mira uno de los detonantes con condiciones en O(1).
 * La búsqueda de lugar (un recorrido del mapa) y de personas solo se hace cuando la tirada sale.
 * Determinismo: azar solo del flujo "rarezas"; personas en orden del roster; enteros. Bloque "rarezas".
 */
import type { Sim } from "../../sim";
import { TICKS_PER_DAY, TICKS_PER_YEAR, dateOf } from "../../calendar";
import { Tile, Mark } from "../../map";
import { Mat } from "../../materials";
import { HechoTipo } from "../../cronica/api";
import { hashString, type Rng } from "../../rng";
import { cavernasAbiertas } from "../../systems/cavernas";
import { Geology } from "../../world/site";
import { climateOf } from "../../systems/clima";
import { stoneAgeOf } from "../../systems/stoneage";
import { SPECIES, NO_SPECIES } from "../../systems/fauna";
import type { FiltroActor } from "../../../content/types";
import {
  RAREZAS,
  RAREZA_DE,
  GRADOS,
  PRESUPUESTO,
  PRESUPUESTO_POR_DIFICULTAD,
  CADENA_TEXTO,
  type PresupuestoDificultad,
  ANIOS_REDONDOS,
  SELLO,
  TESTIGO,
  type Detonante,
  type Desenlace,
  type Req,
  type Clausula,
  type EfectoRaro,
  type OpcionRara,
  type ActorRaro,
  type MineralId,
  type GeologiaId,
} from "../../../content/rarezas";
import type { EventsCtx } from "../ctx";
import { applyEffect, injure } from "../effects";
import { baseVars, fillText } from "../text";
import { compare, cumple, cumpleTodas, matches, ROLE_INDEX, skillIndex } from "../conditions";
import { RarezasState, RAREZAS_BLOB, type Activo } from "./estado";
import { RelKind } from "../../people/data";
import { Sex } from "../../people/life";

export { RAREZAS_BLOB, RarezasState } from "./estado";

/** Cada cuántos ticks corre una tajada (24 por día). */
export const RAREZAS_PERIOD = TICKS_PER_DAY / 24;
const RAREZAS_OFFSET = 17;
const MINERAL: Readonly<Record<MineralId, number>> = { hulla: Mat.Hulla, hierro: Mat.Hierro, ambar: Mat.Ambar, cobre: Mat.Cobre, caliza: Mat.Caliza };
const GEOLOGIA: Readonly<Record<GeologiaId, number>> = { sedimentaria: Geology.Sedimentaria, ignea: Geology.Ignea, metamorfica: Geology.Metamorfica, caliza: Geology.Caliza };
const GEO_NOMBRE = ["sedimentaria", "ígnea", "metamórfica", "caliza"];
/**
 * Carácter de la partida: multiplicador (%) de cada detonante según el lugar y la semilla (sale de ellos, no se
 * guarda). En una partida la madera alumbra seguido y la sala nunca canta; en otra, al revés. DREV-01 (19-12-2026):
 * más abierto en los dos extremos (antes 5 a 600 %), para que cada partida tenga unos pocos sucesos suyos y le falten
 * otros: con 100 semillas, los mismos 16 detonantes salían en casi todas.
 */
const CARACTER = [1, 2, 5, 25, 100, 300, 700, 1200] as const;
/**
 * Novedad (diseño, 6d punto 6): el detonante que nunca salió en esta partida pesa el doble; el que ya salió, la mitad
 * (además de esperar `aniosPorDetonante`). Va dentro de la probabilidad que muestra la carta: la línea no miente.
 */
const NUEVO_MUL = 2;
const REPETIDO_DIV = 2;
const LUGAR_MAX = 64;
const RADIO_DESMARCAR = 3;

/** Cláusula ya escrita, con lo que hace falta para volver a evaluarla (pruebas). */
export interface PorQue {
  texto: string;
  req?: Req;
  /** Actor (rol y filtro) si la cláusula habla de una persona. */
  rol?: "a" | "b" | "c";
  filtro?: FiltroActor;
  /** Lo medido ({v}), si había. */
  v?: string;
}

/** Lo que el motor deja para las pruebas en cada carta (no se guarda). */
export interface RegistroCarta {
  tick: number;
  det: string;
  des: string | null;
  senal: boolean;
  danio: boolean;
  actores: number[];
  respuesta: number;
  lugar: number;
  pm: number;
  clausulas: PorQue[];
  linea: string;
  /** DREV-01: la pieza del testigo (pareja, hijo, amigo, rencor…), o "" si nadie lo vio. */
  testigo?: string;
}

const idiv = (a: number, b: number) => Math.trunc(a / b);

/** Probabilidad por año (millonésimas) → "una vez cada N años" con palabras redondas. */
export function lineaRareza(pm: number): string {
  if (pm <= 0) return "Algo así casi nunca pasa en un lugar como este.";
  const years = 1_000_000 / pm;
  if (years < 2) return "Algo así pasa casi todos los años en un lugar como este.";
  if (years < 4) return "Algo así pasa cada dos o tres años en un lugar como este.";
  if (years > 700) return "Algo así pasa una vez en muchas vidas en un lugar como este.";
  let best: number = ANIOS_REDONDOS[0];
  for (const n of ANIOS_REDONDOS) if (Math.abs(n - years) < Math.abs(best - years)) best = n;
  return `Algo así pasa una vez cada ${best} años en un lugar como este.`;
}

export class Rarezas {
  /**
   * Para las pruebas: se llama con cada carta en el momento en que se arma su "¿Por qué?", antes de cualquier efecto,
   * para volver a evaluar cada cláusula contra el estado. Null en el juego.
   */
  onCarta: ((r: RegistroCarta) => void) | null = null;
  /** 8e (C5, criaturas/oficios.ts): guarda la materia de criatura del efecto `rz_materia`. Null: no se guarda. */
  materiaHook: ((mat: string, n: number) => void) | null = null;

  constructor(
    readonly sim: Sim,
    readonly ctx: EventsCtx,
    readonly st: RarezasState,
    readonly rng: Rng,
  ) {}

  // ------------------------------------------------------------------ medidas y condiciones

  /** Lo que cambia del presupuesto por dificultad (un juego desquiciado, C5). */
  get pres(): PresupuestoDificultad {
    return PRESUPUESTO_POR_DIFICULTAD[this.ctx.dificultad];
  }

  /**
   * C5, cadenas: el suceso raro más reciente de la misma familia o del mismo lugar que `d` (otro detonante), si pasó
   * hace menos de `cadenaDias`. Sube la exposición de `d` y la carta lo dice. Null en calmo o sin uno así.
   */
  cadenaDe(d: Detonante): { det: Detonante; dias: number } | null {
    const pr = this.pres;
    if (pr.cadenaPct <= 0) return null;
    const now = this.ctx.tick;
    for (let k = this.st.vistos.length - 1; k >= 0; k--) {
      const v = this.st.vistos[k];
      if (now - v.t >= pr.cadenaDias * TICKS_PER_DAY) break;
      const id = v.f.slice(0, v.f.indexOf(":"));
      if (id === d.id) continue;
      const o = RAREZA_DE.get(id);
      if (o && (o.familia === d.familia || o.lugar === d.lugar)) return { det: o, dias: Math.max(1, idiv(now - v.t, TICKS_PER_DAY)) };
    }
    return null;
  }

  /** Probabilidad por año en millonésimas: tasa × exposición × carácter de la partida × novedad. */
  probAnio(d: Detonante): number {
    const p = idiv(d.tasa * this.pres.ritmo * this.exposicion(d) * this.caracter(d), 100);
    return this.st.vistos.some((v) => v.f.startsWith(`${d.id}:`)) ? idiv(p, REPETIDO_DIV) : p * NUEVO_MUL;
  }

  exposicion(d: Detonante): number {
    let pct = 100;
    if (d.exp) {
      const v = this.medida(d.exp.m);
      pct = Math.max(25, Math.min(400, idiv(v * 100, Math.max(1, d.exp.base))));
    }
    if (d.gancho) {
      const g = this.gancho(d.gancho);
      if (g) pct = idiv(pct * Math.max(10, 100 - idiv(this.ctx.tick - g.t, TICKS_PER_YEAR) * PRESUPUESTO.ganchoPorAnio), 100);
    }
    if (this.cadenaDe(d)) pct = idiv(pct * this.pres.cadenaPct, 100);
    return pct;
  }

  caracter(d: Detonante): number {
    const s = this.sim.site;
    const h = hashString(`${this.sim.seed >>> 0}:${s.seed >>> 0}:${s.worldX}:${s.worldY}:${s.biome}:${d.id}`);
    return CARACTER[h % CARACTER.length];
  }

  medida(m: string): number {
    const sim = this.sim;
    const mt = this.ctx.metrics;
    switch (m) {
      case "hulla":
        return sim.mined[Mat.Hulla];
      case "hierro":
        return sim.mined[Mat.Hierro];
      case "ambar":
        return sim.mined[Mat.Ambar];
      case "excavadas":
        return mt.get("casillas_excavadas");
      case "combustible":
        return stoneAgeOf(sim)?.fuel ?? 0;
      case "comida_colono":
        return idiv(mt.get("comida"), Math.max(1, mt.get("poblacion")));
      case "sala":
        return mt.get("sala_mayor");
      case "poblacion":
        return mt.get("poblacion");
    }
    return 0;
  }

  private gancho(k: string): { k: string; p: number; l: number; t: number } | undefined {
    for (let i = this.st.ganchos.length - 1; i >= 0; i--) if (this.st.ganchos[i].k === k) return this.st.ganchos[i];
    return undefined;
  }

  /** Día de la estación en que empezó a helar, o -1 (hoy no hiela o la estación anterior ya helaba). */
  private diasDeHelada(): number {
    const cold = climateOf(this.sim).cold;
    const d = dateOf(this.ctx.tick);
    if (!cold[d.season] || cold[(d.season + 3) % 4]) return -1;
    return d.day;
  }

  private animalManso(): number {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return -1;
    const f = sa.fauna;
    for (let k = 0; k < f.cap; k++) {
      const sp = f.species[k];
      if (sp === NO_SPECIES) continue;
      const def = SPECIES[sp];
      if (!def.dangerous && !def.cave && this.sim.map.zOf(f.pos[k]) === 0) return k;
    }
    return -1;
  }

  private hogueraEncendida(): number {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return -1;
    for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0) return h;
    return -1;
  }

  /**
   * ¿Se cumple la condición? `actors` y `resp` solo para las de desenlace. Exportada para las pruebas, que vuelven a
   * evaluar cada cláusula del "¿Por qué?" contra el estado.
   */
  evaluar(r: Req, actors: readonly number[] = [-1, -1, -1], resp = -1): boolean {
    const sim = this.sim;
    const ctx = this.ctx;
    if ("c" in r) return cumple(r.c, ctx);
    if ("minado" in r) return sim.mined[MINERAL[r.minado]] >= r.min;
    if ("geologia" in r) return r.geologia.some((g) => GEOLOGIA[g] === sim.site.geology);
    if ("lluvia" in r) return compare(sim.site.rainfall, r.lluvia, r.v);
    if ("temperatura" in r) return compare(sim.site.temperature, r.temperatura, r.v);
    if ("aguaSuperficie" in r) return sim.site.surfaceWater;
    // Batería lenta del 2026-12-24 (decisión "El lugar vuelve a apretar"): no basta con bajar al nivel de la
    // caverna (la colonia ahora cava sola hasta ahí); hace falta haberse abierto paso a ella (cavernas.ts).
    if ("cavernaAlcanzada" in r) return cavernasAbiertas(sim, (f) => ctx.flag(f)).length > 0;
    if ("combustible" in r) return (stoneAgeOf(sim)?.fuel ?? 0) >= r.combustible;
    if ("hoguera" in r) return this.hogueraEncendida() >= 0 === r.hoguera;
    if ("sinCocido" in r) return (stoneAgeOf(sim)?.cooked ?? 0) === 0;
    if ("inicioHelada" in r) {
      const d = this.diasDeHelada();
      return d >= 1 && d <= r.inicioHelada;
    }
    if ("comidaPorColono" in r) return this.medida("comida_colono") >= r.comidaPorColono;
    if ("animalManso" in r) return this.animalManso() >= 0;
    if ("saber" in r) return (sim.saber ? sim.saber.has(r.saber) : true) === r.tiene;
    if ("gancho" in r) {
      const g = this.gancho(r.gancho);
      return !!g && ctx.tick - g.t >= r.dias * TICKS_PER_DAY;
    }
    if ("actor" in r) {
      const p = actors[ROLE_INDEX[r.actor]];
      if (p === undefined || p < 0) return false;
      const a = ctx.agentOf(p);
      return a >= 0 && matches(ctx, p, a, { ...r.filtro, disponible: false }, actors);
    }
    if ("respuesta" in r) return (r.respuesta === "prudente" ? 0 : 1) === resp;
    return false;
  }

  /** Lo que la cláusula mide ({v}), en texto. */
  medir(r: Req): string | undefined {
    const sim = this.sim;
    const ctx = this.ctx;
    if ("c" in r && "m" in r.c) return String(ctx.metrics.get(r.c.m));
    if ("minado" in r) return String(sim.mined[MINERAL[r.minado]]);
    if ("geologia" in r) return GEO_NOMBRE[sim.site.geology] ?? "";
    if ("lluvia" in r) return String(sim.site.rainfall);
    if ("temperatura" in r) return String(sim.site.temperature);
    if ("cavernaAlcanzada" in r) return String(cavernasAbiertas(sim, (f) => this.ctx.flag(f))[0] ?? Math.min(...sim.site.cavernDepths));
    if ("combustible" in r) return String(stoneAgeOf(sim)?.fuel ?? 0);
    if ("inicioHelada" in r) return String(this.diasDeHelada());
    if ("comidaPorColono" in r) return String(this.medida("comida_colono"));
    if ("animalManso" in r) {
      const k = this.animalManso();
      return k >= 0 ? SPECIES[stoneAgeOf(sim)!.fauna.species[k]].name : "";
    }
    if ("gancho" in r) {
      const g = this.gancho(r.gancho);
      return g ? String(idiv(ctx.tick - g.t, TICKS_PER_DAY)) : "";
    }
    return undefined;
  }

  // ------------------------------------------------------------------ la pasada

  /** Una tajada (cada RAREZAS_PERIOD ticks). */
  run(): void {
    const ctx = this.ctx;
    const st = this.st;
    const slice = idiv(ctx.tick % TICKS_PER_DAY, RAREZAS_PERIOD);
    if (slice === 0) st.cupo = Math.min(PRESUPUESTO.tope, st.cupo + PRESUPUESTO.porDia);
    // Cartas con decisión que se cayeron de la lista: se elige la primera, como en las de siempre.
    for (const p of st.pend.slice()) if (!this.sim.cards.some((c) => c.id === p.card)) this.choose(p.card, 0);
    for (let k = st.activos.length - 1; k >= 0; k--) {
      const a = st.activos[k];
      if (a.t1 <= ctx.tick) {
        st.activos.splice(k, 1);
        this.desenlazar(RAREZA_DE.get(a.d)!, a.a, a.l, a.v, a, a.pm);
      }
    }
    if (this.sim.agents.alive === 0 || ctx.safetyNet || st.activos.length > 0) return;
    if (ctx.tick - st.ultimo < this.pres.entreSucesos * TICKS_PER_DAY) return;
    for (let i = slice; i < RAREZAS.length; i += 24) this.probar(RAREZAS[i]);
  }

  /** ¿Puede salir el detonante (causas, era, memoria, presupuesto)? No usa azar. */
  posible(d: Detonante): boolean {
    const ctx = this.ctx;
    const st = this.st;
    if (!d.eras.includes(ctx.eraNum())) return false;
    if (d.grado === "prodigio") {
      if (st.vistos.some((v) => v.f.startsWith(`${d.id}:`))) return false;
      if (ctx.tick - st.prodigio < PRESUPUESTO.aniosEntreProdigios * TICKS_PER_YEAR) return false;
    }
    if (!d.peligro && st.cupo < GRADOS[d.grado].costo) return false;
    if (!d.peligro && ctx.tick - st.ultimo < this.pres.diasEntreCuriosos * TICKS_PER_DAY) return false;
    // La separación de golpes del director, con su % por dificultad (un juego desquiciado, C1).
    if (d.peligro && ctx.tick - ctx.st.lastBad < (ctx.ritmo.minEntreMalas * TICKS_PER_DAY * ctx.frenos.separacionPct) / 100) return false;
    if (!d.peligro && d.desenlaces.every((o) => this.visto(d, o))) return false;
    {
      const pre = `${d.id}:`;
      const anios = d.peligro ? this.pres.aniosPorPeligro : this.pres.aniosPorDetonante;
      for (let k = st.vistos.length - 1; k >= 0; k--)
        if (st.vistos[k].f.startsWith(pre)) {
          if (ctx.tick - st.vistos[k].t < anios * TICKS_PER_YEAR) return false;
          break;
        }
    }
    ctx.metrics.refresh();
    for (const c of d.causas) if (!this.evaluar(c.si)) return false;
    return true;
  }

  private visto(d: Detonante, o: Desenlace): boolean {
    const f = `${d.id}:${o.id}`;
    return this.st.vistos.some((v) => v.f === f);
  }

  private probar(d: Detonante): void {
    if (!this.posible(d)) return;
    const num = this.probAnio(d);
    // Por año (millonésimas) → por tajada del día en que se mira (una vez por día).
    if (this.rng.int(60_000_000) >= num) return;
    this.disparar(d);
  }

  /** Arma y dispara el suceso: lugar, personas, señal o desenlace. Devuelve false si no hubo lugar o personas. */
  disparar(d: Detonante): boolean {
    const ctx = this.ctx;
    const st = this.st;
    ctx.metrics.refresh(true);
    const vars: Record<string, string> = {};
    const lugar = this.lugar(d, vars);
    if (lugar === -2) return false;
    const actors = this.elegir(d.actores);
    if (!actors) return false;
    const pm = this.probAnio(d);
    Object.assign(vars, baseVars(ctx, actors));
    if (lugar >= 0) vars.nivel = String(this.sim.map.zOf(lugar));
    const people = ctx.people;
    for (const r of ["a", "b", "c"] as const) {
      const p = actors[ROLE_INDEX[r]];
      if (p >= 0 && people) vars[`${r}.edad`] = String(people.ageOf(p));
    }
    const now = ctx.tick;
    st.ultimo = now;
    if (!d.peligro) st.cupo -= GRADOS[d.grado].costo;
    if (d.grado === "prodigio") st.prodigio = now;
    for (const p of actors) if (p >= 0) st.personas.set(p, now);
    if (!d.senal) {
      this.desenlazar(d, actors, lugar, vars, null, pm);
      return true;
    }
    // Señal: carta con decisión, marca en el mapa y el desenlace en unos días.
    const s = d.senal;
    const why = this.porQue(d, actors, vars);
    const dias = s.dias[0] + (s.dias[1] > s.dias[0] ? this.rng.int(s.dias[1] - s.dias[0] + 1) : 0);
    const act: Activo = { d: d.id, t0: now, t1: now + dias * TICKS_PER_DAY, l: lugar, a: actors.slice(), card: -1, r: -1, v: vars, w: why.map((c) => c.texto), pm };
    this.anotar({ tick: now, det: d.id, des: null, senal: true, danio: false, actores: actors.slice(), respuesta: -1, lugar, pm, clausulas: why, linea: "" });
    const run = { actors, vars, rng: this.rng };
    if (s.alEmpezar) this.efectos(s.alEmpezar, run, lugar, d);
    const fill = (x: string) => this.fill(x, actors, vars, d);
    const opts = s.opciones.map((o) => o).filter((o) => !o.requiere || cumpleTodas(o.requiere, ctx));
    if (!opts.includes(s.opciones[1])) opts.push(s.opciones[1]);
    act.card = this.sim.addCard({
      title: fill(s.titulo),
      text: fill(s.texto),
      options: opts.map((o) => fill(o.texto)),
      personId: actors[0] >= 0 ? actors[0] : undefined,
      gravity: "mala",
      cause: why.map((c) => c.texto).join(" "),
      porque: why.map((c) => c.texto),
      rareza: { grado: GRADOS[d.grado].nombre, linea: "Es una señal: todavía no pasó nada.", senal: true },
      source: `rareza:${d.id}`,
      lugar: lugar >= 0 ? lugar : undefined,
      auto: 0,
    });
    // Respuesta visible → índice de la señal (0 prudente, 1 nada).
    act.v.__opts = opts.map((o) => (o === s.opciones[0] ? "0" : "1")).join(",");
    st.activos.push(act);
    ctx.st.lastPause = now;
    this.sim.cronica?.record({ t: now, k: HechoTipo.Otro, i: 1, s: `rareza:${d.id}:senal`, a: actors[0] >= 0 ? actors[0] : undefined, x: fill(s.titulo) + "." });
    this.sim.say(fill(s.titulo) + ".");
    return true;
  }

  /** Cláusulas del "¿Por qué?" de las causas, el lugar y las personas. */
  private porQue(d: Detonante, actors: readonly number[], vars: Record<string, string>): PorQue[] {
    const out: PorQue[] = [];
    for (const c of d.causas) out.push(this.clausula(c, actors, vars));
    out.push({ texto: this.fill(d.lugarTexto, actors, vars, d) });
    for (const a of d.actores) {
      const p = actors[ROLE_INDEX[a.rol]];
      if (p >= 0) out.push({ texto: this.fill(a.t, actors, vars, d), rol: a.rol, filtro: a.filtro });
    }
    // C5: la cadena, si la hubo (verdadera por construcción: es lo que subió la exposición).
    const c = this.cadenaDe(d);
    if (c) out.push({ texto: CADENA_TEXTO(c.dias, c.det.nombre) });
    return out;
  }

  private clausula(c: Clausula, actors: readonly number[], vars: Record<string, string>): PorQue {
    const v = this.medir(c.si);
    const t = this.fill(c.t.replace("{v}", v ?? ""), actors, vars);
    const q: PorQue = { texto: t, req: c.si, v };
    if ("actor" in c.si) {
      q.rol = c.si.actor;
      q.filtro = c.si.filtro;
    }
    return q;
  }

  private fill(s: string, actors: readonly number[], vars: Record<string, string>, d?: Detonante): string {
    let x = s;
    for (const r of ["a", "b", "c"]) if (vars[`${r}.edad`] !== undefined) x = x.split(`{${r}.edad}`).join(vars[`${r}.edad`]);
    return fillText(this.ctx, x, actors, vars, d?.actores);
  }

  /** Elige el desenlace y lo cuenta: carta, efectos, crónica, relato. */
  private desenlazar(d: Detonante, actors: number[], lugar: number, vars: Record<string, string>, act: Activo | null, pm: number): void {
    const ctx = this.ctx;
    const st = this.st;
    ctx.metrics.refresh(true);
    // Los actores muertos desde la señal quedan vacíos (el desenlace que los pida no calza).
    for (let k = 0; k < actors.length; k++) if (actors[k] >= 0 && ctx.agentOf(actors[k]) < 0) actors[k] = -1;
    let resp = -1;
    if (act) {
      resp = act.r;
      if (resp < 0) resp = 0; // la prudente se eligió sola (la carta tenía auto = 0)
      const card = this.sim.cards.find((c) => c.id === act.card);
      if (card) this.sim.cards = this.sim.cards.filter((c) => c.id !== act.card);
    }
    const o = this.elegirDesenlace(d, actors, resp);
    if (!o) return;
    const firma = `${d.id}:${o.id}`;
    const now = ctx.tick;
    const prev = d.peligro ? st.vistos.find((v) => v.f.startsWith(`${d.id}:`)) : undefined;
    const why: PorQue[] = act ? act.w.map((t) => ({ texto: t })) : this.porQue(d, actors, vars);
    if (act) why[0] = { texto: `Hace ${Math.max(1, idiv(now - act.t0, TICKS_PER_DAY))} días: ${why[0].texto}` };
    for (const c of o.requiere ?? []) why.push(this.clausula(c, actors, vars));
    if (prev) why.push({ texto: `Ya había pasado en el año ${dateOf(prev.t).year}${prev.y ? `, ${prev.y}` : ""}.` });
    // Suerte: la causa estaba y la tirada decidió (probabilidad por año baja).
    const mala = o.gravedad === "mala" || o.gravedad === "amenaza";
    const baja = pm * 100 < PRESUPUESTO.suertePctAnio * 1_000_000;
    const suerte = !baja ? 0 : o.gravedad === "buena" ? 1 : mala ? 2 : 0;
    const linea = lineaRareza(pm);
    const sello = suerte === 1 ? SELLO.buena : suerte === 2 ? SELLO.mala : mala ? SELLO.visto : undefined;
    // El año con nombre (rarísimos y prodigios).
    let anio: string | undefined;
    if (d.anio && this.sim.lengua) {
      const w = (s: string) => {
        const x = this.sim.lengua!.word(0, s as never);
        return x ? x[0].toUpperCase() + x.slice(1) : s;
      };
      anio = `${d.anio.es} (${w(d.anio.sig[0])} ${w(d.anio.sig[1])})`;
      vars.anio = anio;
    }
    // DREV-01: el testigo, una pieza más del suceso (quién de los suyos lo vio, fuera de los que ya están en él). Desde el
    // 19-12-2026 también en los sucesos de dos o tres personas: el sueño de dos o el cuento del viejo también se ven.
    const tg = actors[0] >= 0 ? this.testigo(actors[0], actors) : null;
    this.anotar({ tick: now, det: d.id, des: o.id, senal: false, danio: !!o.danio, actores: actors.slice(), respuesta: resp, lugar, pm, clausulas: why, linea, testigo: tg?.pieza ?? "" });
    const run = { actors, vars, rng: this.rng };
    if (o.efectos && !o.opciones) this.efectos(o.efectos, run, lugar, d);
    const fill = (x: string) => this.fill(x, actors, vars, d);
    let line = fill(o.cronica);
    if (anio) line += ` Desde entonces lo llaman ${anio}.`;
    const visto = tg ? TESTIGO.frase(this.sim.names[tg.p] ?? "alguien", tg.rel) : "";
    if (visto) line += ` ${visto}`;
    const cardText = visto && fill(o.texto).length + visto.length + 1 <= TESTIGO.textoMax ? `${fill(o.texto)} ${visto}` : fill(o.texto);
    const optIdx: number[] = [];
    o.opciones?.forEach((op, k) => {
      if (!op.requiere || cumpleTodas(op.requiere, ctx)) optIdx.push(k);
    });
    const cardId = this.sim.addCard({
      title: fill(o.titulo),
      text: cardText,
      options: optIdx.map((k) => fill(o.opciones![k].texto)),
      personId: actors[0] >= 0 ? actors[0] : undefined,
      gravity: o.gravedad,
      cause: why.map((c) => c.texto).join(" "),
      porque: why.map((c) => c.texto),
      rareza: { grado: GRADOS[d.grado].nombre, linea, sello, suerte: suerte === 1 ? "buena" : suerte === 2 ? "mala" : undefined },
      source: `rareza:${d.id}`,
      lugar: lugar >= 0 ? lugar : undefined,
      auto: o.opciones ? 0 : undefined,
    });
    if (o.opciones) st.pend.push({ card: cardId, d: d.id, o: o.id, a: actors.slice(), l: lugar, v: { ...vars, __opts: optIdx.join(",") } });
    if (mala) ctx.st.lastBad = now;
    if (mala || o.opciones) ctx.st.lastPause = now;
    st.vistos.push({ f: firma, t: now, st: act?.t0, s: suerte, a: actors[0], y: anio });
    if (st.vistos.length > 400) st.vistos.splice(0, st.vistos.length - 400);
    const [ca, cb0] = actors.filter((p) => p >= 0);
    const cb = cb0 ?? tg?.p; // el testigo entra en su biografía
    this.sim.cronica?.record({ t: now, k: HechoTipo.Otro, i: o.importancia, s: `rareza:${firma}`, a: ca, b: cb, n: suerte, x: line });
    if (!o.opciones) this.sim.say(line);
    ctx.lore?.rareStory?.({ e: `rareza:${d.id}`, x: line, ti: anio ? `${fill(o.titulo)}: ${d.anio!.es}` : fill(o.titulo), tono: o.tono, i: o.importancia, p: actors.filter((p) => p >= 0), my: o.mito });
    ctx.metrics.refresh(true);
  }

  /**
   * El desenlace: entre los que calzan y no se vieron, uno al azar pesado por lo específico (cada requisito cumplido
   * suma; el que pide más del estado pesa más, pero no gana siempre: así dos partidas con las mismas causas no
   * terminan igual). Un peligro que vuelve puede repetir salida (y cita al anterior). Tras una señal, solo los que
   * dependen de la respuesta.
   */
  private elegirDesenlace(d: Detonante, actors: readonly number[], resp: number): Desenlace | null {
    const nuevos: Desenlace[] = [];
    const vistos: Desenlace[] = [];
    for (const o of d.desenlaces) {
      if (!(o.requiere ?? []).every((c) => this.evaluar(c.si, actors, resp))) continue;
      if (d.senal && resp >= 0 && !(o.requiere ?? []).some((c) => "respuesta" in c.si)) continue;
      if (!this.visto(d, o)) nuevos.push(o);
      else if (d.peligro) vistos.push(o);
    }
    const pool = nuevos.length ? nuevos : vistos;
    if (pool.length <= 1) return pool[0] ?? null;
    const peso = (o: Desenlace) => 2 + 2 * (o.requiere?.length ?? 0);
    let total = 0;
    for (const o of pool) total += peso(o);
    let r = this.rng.int(total);
    for (const o of pool) {
      r -= peso(o);
      if (r < 0) return o;
    }
    return pool[pool.length - 1];
  }


  // ------------------------------------------------------------------ piezas: lugar y personas

  /** Casilla del lugar (-1 si el lugar no es una casilla, -2 si no hay dónde). Puede dejar variables ({animal}). */
  private lugar(d: Detonante, vars: Record<string, string>): number {
    const sim = this.sim;
    const map = sim.map;
    const plane = map.w * map.h;
    const pick = (list: number[]) => (list.length === 0 ? -2 : list[this.rng.int(list.length)]);
    // Hasta LUGAR_MAX casillas por nivel (DREV-01: antes el tope era para todos los niveles juntos y la galería salía
    // siempre en el primero; ahora cada nivel cavado puede ser el lugar).
    const scan = (z0: number, z1: number, ok: (i: number) => boolean): number[] => {
      const out: number[] = [];
      for (let z = Math.max(0, z0); z <= Math.min(map.d - 1, z1); z++) {
        let n = 0;
        for (let i = z * plane, e = i + plane; i < e && n < LUGAR_MAX; i++) if (ok(i)) out.push(i), n++;
      }
      return out;
    };
    const dug = (i: number) => map.tiles[i] === Tile.Open;
    const animal = d.causas.some((c) => "animalManso" in c.si) ? this.animalManso() : -1;
    if (animal >= 0) {
      const sa = stoneAgeOf(sim)!;
      vars.animal = SPECIES[sa.fauna.species[animal]].name;
      vars.__animal = String(animal);
    }
    switch (d.lugar) {
      case "veta_hulla":
      case "veta_hierro":
      case "veta_ambar": {
        const m = d.lugar === "veta_hulla" ? Mat.Hulla : d.lugar === "veta_hierro" ? Mat.Hierro : Mat.Ambar;
        return pick(scan(1, map.d - 1, (i) => dug(i) && map.mats[i] === m));
      }
      case "galeria":
        return pick(scan(1, map.d - 1, dug));
      case "galeria_alta":
        return pick(scan(1, 2, dug));
      case "caverna": {
        // Solo una caverna abierta: el que se pierde baja caminando, no aparece dentro de una cueva sellada.
        const z = cavernasAbiertas(sim, (f) => this.ctx.flag(f))[0];
        if (z === undefined) return -2;
        return pick(scan(z, z, (i) => map.walkable(i)));
      }
      case "hoguera": {
        const sa = stoneAgeOf(sim);
        if (!sa || sa.hearthPos.length === 0) return -2;
        const h = this.hogueraEncendida();
        return sa.hearthPos[h >= 0 ? h : 0];
      }
      case "sala": {
        const mt = this.ctx.metrics;
        const room = mt.bigRoomSeed >= 0 ? mt.roomTiles(mt.bigRoomSeed) : [];
        return room.length ? room[idiv(room.length, 2)] : -2;
      }
      case "huerto_hueco":
        return pick(scan(0, map.d - 2, (i) => map.tiles[i] === Tile.Farm && map.walkable(i + plane) && map.tiles[i + plane] !== Tile.Stair));
      case "gancho": {
        const g = d.gancho ? this.gancho(d.gancho) : undefined;
        return g ? g.l : -2;
      }
      case "boca": {
        const st = scan(0, 0, (i) => map.tiles[i] === Tile.Stair);
        if (st.length) return st[0];
        const f = sim.freeSpotsNear(map.w >> 1, map.h >> 1, 0, 1);
        return f.length ? f[0] : -1;
      }
    }
    return -1;
  }

  /**
   * Personas por rol: quien pasa el filtro y no protagonizó otro suceso raro en 10 años; gana quien cumple más
   * filtros de `preferir` (y, con "mas_habil", más oficio); a igualdad, la suerte.
   */
  private elegir(list: readonly ActorRaro[]): number[] | null {
    const ctx = this.ctx;
    const m = ctx.metrics;
    const chosen = [-1, -1, -1];
    const busy = new Set<number>();
    for (const a of this.st.activos) for (const p of a.a) busy.add(p);
    const cool = this.pres.aniosPorPersona * TICKS_PER_YEAR;
    for (const ac of list) {
      let best: number[] = [];
      let bestScore = -1;
      for (let j = 0; j < m.rosterN; j++) {
        const p = m.rosterPerson[j];
        if (p < 0 || chosen.includes(p) || busy.has(p)) continue;
        const last = this.st.personas.get(p);
        if (last !== undefined && ctx.tick - last < cool) continue;
        if (!matches(ctx, p, m.rosterAgent[j], ac.filtro, chosen)) continue;
        let s = 0;
        for (const f of ac.preferir ?? []) if (matches(ctx, p, m.rosterAgent[j], { ...f, disponible: false }, chosen)) s += 100;
        if (ac.elegir === "mas_habil" && ctx.people) s += ctx.people.skillLevel(p, skillIndex(ac.oficioClave ?? "mineria"));
        if (s > bestScore) {
          bestScore = s;
          best = [p];
        } else if (s === bestScore) best.push(p);
      }
      if (best.length === 0) {
        if (ac.opcional) continue;
        return null;
      }
      chosen[ROLE_INDEX[ac.rol]] = best.length === 1 ? best[0] : best[this.rng.int(best.length)];
    }
    return chosen;
  }

  /**
   * El testigo (DREV-01): entre los vivos que tienen un lazo con el protagonista (pareja, familia, amistad o rencor), uno
   * al azar del flujo "rarezas"; una vez de cada TESTIGO.nadie, nadie lo vio. Sin candidatos no se tira el azar.
   */
  private testigo(a: number, actors: readonly number[]): { p: number; rel: string; pieza: string } | null {
    const people = this.ctx.people;
    if (!people) return null;
    const m = this.ctx.metrics;
    const cand: number[] = [];
    for (let j = 0; j < m.rosterN; j++) {
      const q = m.rosterPerson[j];
      if (q < 0 || q === a || actors.includes(q)) continue;
      const k = Math.max(people.relationKind(a, q), people.relationKind(q, a));
      if (k > RelKind.Conocido) cand.push(q);
    }
    if (cand.length === 0) return null;
    const r = this.rng.int(cand.length + TESTIGO.nadie);
    if (r >= cand.length) return null;
    const q = cand[r];
    const fem = people.sex[q] === Sex.Mujer;
    const k1 = people.relationKind(a, q);
    const k2 = people.relationKind(q, a);
    const has = (k: RelKind) => k1 === k || k2 === k;
    let pieza: keyof typeof TESTIGO.rel;
    if (has(RelKind.Pareja)) pieza = "pareja";
    else if (people.mother[q] === a + 1 || people.father[q] === a + 1) pieza = "hijo";
    else if (people.mother[a] === q + 1 || people.father[a] === q + 1) pieza = "padre";
    else if (people.isKin(a, q)) pieza = "hermano";
    else if (has(RelKind.Familia)) pieza = "familia";
    else if (has(RelKind.Rencor)) pieza = "rencor";
    else pieza = "amigo";
    const rel = TESTIGO.rel[pieza](fem, people.sex[a] === Sex.Mujer);
    return { p: q, rel, pieza };
  }

  // ------------------------------------------------------------------ efectos y respuestas

  private efectos(list: readonly EfectoRaro[], run: { actors: number[]; vars: Record<string, string>; rng: Rng }, lugar: number, d: Detonante): void {
    const ctx = this.ctx;
    const sim = this.sim;
    const map = sim.map;
    const role = (r: string) => run.actors[ROLE_INDEX[r as "a"]] ?? -1;
    for (const e of list) {
      switch (e.tipo) {
        case "rz_desmarcar": {
          if (lugar < 0) break;
          const x0 = map.xOf(lugar), y0 = map.yOf(lugar), z = map.zOf(lugar);
          for (let y = y0 - RADIO_DESMARCAR; y <= y0 + RADIO_DESMARCAR; y++)
            for (let x = x0 - RADIO_DESMARCAR; x <= x0 + RADIO_DESMARCAR; x++) {
              if (!map.inBounds(x, y, z)) continue;
              const i = map.idx(x, y, z);
              if (map.marks[i] === Mark.Dig) map.setMark(i, Mark.None);
            }
          break;
        }
        case "rz_hundir":
          if (lugar >= 0 && map.tiles[lugar] === Tile.Farm) {
            map.setTile(lugar, Tile.Open);
            ctx.metrics.markDirty(map.zOf(lugar));
          }
          break;
        case "rz_animal": {
          const sa = stoneAgeOf(sim);
          const k = Number(run.vars.__animal ?? -1);
          if (!sa || k < 0 || sa.fauna.species[k] === NO_SPECIES) {
            run.vars.cantidad = "0";
            break;
          }
          const meat = SPECIES[sa.fauna.species[k]].meat;
          sa.fauna.remove(k);
          if (e.comer) {
            sim.stock.food += meat;
            run.vars.cantidad = String(meat);
          }
          break;
        }
        case "rz_gancho": {
          const g = this.st.ganchos;
          g.push({ k: e.k, p: role("a"), l: lugar, t: ctx.tick });
          if (g.length > PRESUPUESTO.maxGanchos) g.splice(0, g.length - PRESUPUESTO.maxGanchos);
          break;
        }
        case "rz_materia":
          // 8e (C5): materia de criatura que se junta (la seda del velo); la guarda criaturas/oficios.ts.
          this.materiaHook?.(e.mat, e.n);
          break;
        case "rz_soltarGancho":
          this.st.ganchos = this.st.ganchos.filter((g) => g.k !== e.k);
          break;
        case "rz_epiteto": {
          const p = role(e.a);
          const nm = p >= 0 ? sim.lengua?.fresh(0, "epiteto", (Math.imul(p + 1, 0x9e3779b1) ^ ctx.tick) >>> 0) : undefined;
          run.vars.epiteto = nm ? `${nm.word} («${nm.spanish ?? nm.gloss}»)` : "el del fuego";
          break;
        }
        case "rz_senal":
          ctx.lore?.sign(e.esfera, e.g, `rareza:${d.id}`);
          break;
        case "rz_heridaLugar": {
          if (lugar < 0) break;
          const x0 = map.xOf(lugar), y0 = map.yOf(lugar), z = map.zOf(lugar);
          const m = ctx.metrics;
          for (let j = 0; j < m.rosterN; j++) {
            const p = m.rosterPerson[j];
            if (p < 0 || run.actors.includes(p)) continue;
            const pos = sim.agents.pos[m.rosterAgent[j]];
            if (map.zOf(pos) === z && Math.abs(map.xOf(pos) - x0) <= 2 && Math.abs(map.yOf(pos) - y0) <= 2) injure(ctx, p, e.gravedad === "grave", d.nombre);
          }
          break;
        }
        case "rz_llevar": {
          const p = role(e.a);
          const a = p >= 0 ? ctx.agentOf(p) : -1;
          if (a < 0) break;
          if (lugar >= 0 && map.walkable(lugar)) ctx.hooks.relocate(a, lugar);
          ctx.st.rests.set(p, { u: ctx.tick + e.dias * TICKS_PER_DAY, m: e.motivo });
          break;
        }
        default:
          applyEffect(ctx, e, run);
      }
    }
  }

  /** Respuesta del jugador (o la que se eligió sola) a una carta de suceso raro. */
  choose(cardId: number, option: number): void {
    const st = this.st;
    const act = st.activos.find((a) => a.card === cardId);
    if (act) {
      if (act.r >= 0) return;
      const d = RAREZA_DE.get(act.d)!;
      const map = (act.v.__opts ?? "0,1").split(",").map(Number);
      act.r = map[option] ?? 0;
      const o = d.senal!.opciones[act.r];
      this.responder(o, act.a, act.v, act.l, d, `${d.id}:senal:${act.r}`);
      return;
    }
    const k = st.pend.findIndex((p) => p.card === cardId);
    if (k < 0) return;
    const pend = st.pend[k];
    st.pend.splice(k, 1);
    const d = RAREZA_DE.get(pend.d);
    const o = d?.desenlaces.find((x) => x.id === pend.o);
    if (!d || !o?.opciones) return;
    const map = (pend.v.__opts ?? "").split(",").map(Number);
    const opt = o.opciones[map[option] ?? map[0] ?? 0];
    if (!opt) return;
    this.responder(opt, pend.a, pend.v, pend.l, d, `${d.id}:${o.id}:${map[option] ?? 0}`);
  }

  private responder(o: OpcionRara, actors: number[], vars: Record<string, string>, lugar: number, d: Detonante, s: string): void {
    const ctx = this.ctx;
    ctx.metrics.refresh(true);
    const v = { ...vars };
    this.efectos(o.efectos, { actors, vars: v, rng: this.rng }, lugar, d);
    this.sim.say(this.fill(o.resultado, actors, v, d));
    const [ca, cb] = actors.filter((p) => p >= 0);
    this.sim.cronica?.record({ t: ctx.tick, k: HechoTipo.Otro, i: 1, s: `rareza:${s}`, a: ca, b: cb, x: this.fill(o.cronica, actors, v, d) });
    ctx.metrics.refresh(true);
  }

  private anotar(r: RegistroCarta): void {
    this.onCarta?.(r);
  }

  // ------------------------------------------------------------------ pruebas y pantalla

  /**
   * Fuerza un detonante si sus causas se cumplen (sin tirada, presupuesto ni separación). Para pruebas y la demo.
   * Devuelve false si no hay causa, lugar o personas.
   */
  forzar(id: string): boolean {
    const d = RAREZA_DE.get(id);
    if (!d) throw new Error(`Suceso raro desconocido: ${id}`);
    this.ctx.metrics.refresh(true);
    if (!d.causas.every((c) => this.evaluar(c.si))) return false;
    return this.disparar(d);
  }

  /** Marcas de las señales en el nivel z: x, y, marca (de a tres). */
  marcas(z: number): Int16Array | null {
    const map = this.sim.map;
    let n = 0;
    for (const a of this.st.activos) if (a.l >= 0 && map.zOf(a.l) === z) n++;
    if (n === 0) return null;
    const out = new Int16Array(n * 3);
    let k = 0;
    for (const a of this.st.activos) {
      if (a.l < 0 || map.zOf(a.l) !== z) continue;
      out[k++] = map.xOf(a.l);
      out[k++] = map.yOf(a.l);
      out[k++] = RAREZA_DE.get(a.d)?.senal?.marca ?? 0;
    }
    return out;
  }
}

const modules = new WeakMap<Sim, Rarezas>();

/** Los sucesos raros de una simulación (undefined si no se instalaron). */
export function rarezasOf(sim: Sim): Rarezas | undefined {
  return modules.get(sim);
}

/** Lee un bloque sin instalar nada (lanza Error si está dañado). */
export function parseRarezasBlob(buf: ArrayBuffer): void {
  RarezasState.deserialize(buf);
}

/** Lo instala registerSystems después de los eventos y las eras. */
export function installRarezas(sim: Sim, ctx: EventsCtx): Rarezas {
  const blob = sim.restoreBlobs?.[RAREZAS_BLOB];
  let st: RarezasState | null = null;
  if (blob) {
    st = RarezasState.deserialize(blob);
    delete sim.restoreBlobs![RAREZAS_BLOB];
  }
  const mod = new Rarezas(sim, ctx, st ?? new RarezasState(), sim.stream("rarezas"));
  modules.set(sim, mod);
  sim.addSystem({ name: "rarezas", period: RAREZAS_PERIOD, offset: RAREZAS_OFFSET, run: () => mod.run() });
  sim.onCommand("choose", (_s, cmd) => {
    if (cmd.type === "choose") mod.choose(cmd.card, cmd.option);
  });
  sim.saveHooks.set(RAREZAS_BLOB, () => mod.st.serialize());
  return mod;
}
