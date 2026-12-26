/**
 * Fase 8, tramo "mundo exterior y director" (docs/diseno.md, "Fase 8: mundo exterior y director"; decisión "Fase 8:
 * mundo exterior, rumores, huestes y dificultad").
 *
 *  - LO DE FUERA a baja resolución, una vez por estación, sobre las cohortes N2 de los clanes (world/): guerras (por
 *    codicia o por un rencor anotado), pestes (hacinamiento o contagio) y hambrunas (invierno en tierra dura con mucha
 *    boca, o tras perder una guerra). Cada hecho tiene celda, día, clanes, cuántos y su causa, y baja la población.
 *  - RUMORES: la colonia no ve el mundo, oye. Cada día se mira quién podría traer cada hecho (una caravana propia, los
 *    mercaderes o viajeros que acampan, o de boca en boca a dos días por celda) con una fidelidad que baja con la
 *    distancia. Con poca fidelidad el número se agranda y, con muy poca, no se sabe la causa (nunca una causa falsa).
 *  - LA HUESTE: solo con agravio (los del comercio) o codicia (belicoso, apiñado, desconfiado y la colonia rica), y solo
 *    si el director la deja salir (red de seguridad, separación entre amenazas, presupuesto). Se junta 3 días y marcha a
 *    `diasPorCelda` por celda; su noticia corre a un día por celda: el aviso llega al menos 3 días antes.
 *  - EL DIRECTOR SUMA lo que el mundo hace posible: refugiados, pedidos de ayuda y la hueste (aviso y llegada), con las
 *    compuertas del director (separación entre cartas que pausan y entre malas), como los sucesos raros.
 *  - LA DIFICULTAD de la partida (src/content/dificultad.ts) se guarda aquí; el ritmo y la dureza van al director al
 *    crear la partida (registerSystems) y el piso del recuerdo al saber.
 *
 * Determinismo: azar solo de sim.stream("exterior"); clanes en orden de id; enteros. Bloque "exterior" (JSON, FORMAT 1)
 * en el guardado y en stateHash; una partida vieja sin bloque empieza sin hechos de fuera y en clásico.
 * Costo: un sistema por día (los hechos vivos son pocas decenas) y la estación con los pares de clanes cercanos.
 */
import { historiaOf, rencoresEntreClanes, puebloDeClan, diosDePueblo, type HistoriaPrevia } from "../historia";
import { BENDICION_CLAN, CASTIGO_CLAN, DIOS_CLAN } from "../../content/historia-dioses";
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { worldOf, type WorldModule, type ExteriorView, type ClanDef } from "../world";
import { cellDistance } from "../world/eval";
import { celdaDelDia } from "../ciudades/caravanas";
import { eventsOf } from "../events";
import { budget } from "../events/director";
import { injure } from "../events/effects";
import { DIRECTOR_PRESETS } from "../../content/director";
import { comercioOf } from "../comercio";
import { caravanasOf, type Viaje } from "../comercio/caravana";
import { saberOf } from "../saber";
import { relacionLabel } from "../../content/mundo";
import { dificultadDe, type Dificultad, type DificultadId } from "../../content/dificultad";
import {
  Clase,
  CLASE_ID,
  CLASE_ICONO,
  Portador,
  BIOMA_DURO,
  CAUSA,
  HUESTE,
  REFUGIO,
  AYUDA,
  RUMOR,
  hechoTexto,
  portadorTexto,
  rumorLinea,
  pedidoDe,
  huyenDe,
  type Causa,
} from "../../content/exterior";
import { VECINOS, ASALTO } from "../../content/sequia";

export const EXTERIOR_BLOB = "exterior";
const FORMAT = 1;
/** MD6: el bloque con lo de los dioses de los clanes (lo que hizo cada uno y cuándo); sin ellos se escribe el 1 de siempre. */
const FORMAT_DIOSES = 2;
/** Sequías, parte 4: con una hueste del hambre (dos campos más: la comida que pide y si les negamos comida); lee el 1 y el 2. */
const FORMAT_ASALTO = 3;
const PERIOD = TICKS_PER_DAY;
/** Corre a otra hora que el mundo (613) y las caravanas (611). */
const OFFSET = TICKS_PER_DAY - 607;
const STREAM = "exterior";
/** MD6: el azar de los dioses de los clanes, aparte (solo existe desde que hay un dios despierto que pueda obrar). */
export const STREAM_DIOSES = "exterior-dioses";

// --- números (decisión "Fase 8: mundo exterior…") ---
/** Distancia máxima entre dos clanes para guerrear. */
export const GUERRA_DIST = 8;
/** % por estación de que estalle una guerra si hay motivo (× mundoPct de la dificultad). */
export const GUERRA_PCT = 30;
export const GUERRAS_MAX = 2;
/** Peso mínimo de un rencor para que lleve a la guerra. */
export const RENCOR_GUERRA = 20;
export const PESTE_CROWD = 105;
export const PESTE_PCT = 12;
export const CONTAGIO_DIST = 3;
export const CONTAGIO_PCT = 15;
export const HAMBRE_CROWD = 85;
export const HAMBRE_PCT = 30;
/** Hechos nuevos por estación, como mucho (el mundo no se revuelve todo a la vez). */
export const NUEVOS_MAX = 2;
/** Los hechos se olvidan a los dos años. */
export const OLVIDO = 2 * TICKS_PER_YEAR;
/** Hueste: agravio que la mueve, riqueza que atrae la codicia, costo para el presupuesto del director. */
export const HUESTE_AGRAVIO = 30;
export const HUESTE_RENCOR = 50;
export const HUESTE_RIQUEZA = 1200;
export const HUESTE_COSTO = 20;
export const HUESTE_PCT = 35;
export const HUESTE_DIST = 16;
export const CODICIA_DIST = 12;
/** Días que se junta la hueste antes de salir (se ve "se arman"). */
export const JUNTA_DIAS = 3;
/** A esta distancia la ven desde la ladera. */
export const VISTA_CELDAS = 2;
/** Aviso mínimo (días) antes de que llegue una hueste: lo prueba exterior.test.ts. */
export const AVISO_MIN_DIAS = 3;
/** Refugiados y pedidos: hasta qué distancia, cuánto esperan una respuesta. */
export const REFUGIO_DIST = 10;
export const OFERTA_ESPERA = 3 * TICKS_PER_DAY;
export const AYUDA_CONFIANZA = 30;
export const AYUDA_COMIDA = 10;
/** Raciones por boca que la colonia no da (como la reserva del comercio). */
export const AYUDA_RESERVA_DIAS = 12;

/**
 * MD6 (magia y dioses): los dioses de los clanes. Un clan grande y viejo tiene su dios despierto (puro: no se guarda):
 * su pueblo tiene `DIOS_CLAN_ANIOS` años o más y su gente llega al `DIOS_CLAN_GENTE` % de lo que su tierra da. Una vez
 * por estación, cada uno obra con `DIOS_CLAN_PCT` % (× mundoPct), como mucho uno cada `DIOS_CLAN_CADA` años: castiga
 * a quien su clan guarda rencor (deja un rencor que puede ser guerra) o bendice a los suyos (algo más de gente). Nadie
 * muere. Llega a la colonia como rumor, por los caminos de siempre.
 */
export const DIOS_CLAN_ANIOS = 300;
export const DIOS_CLAN_GENTE = 60;
export const DIOS_CLAN_PCT = 10;
export const DIOS_CLAN_CADA = 2;
export const DIOS_CLAN_RENCOR = 25;
export const DIOS_CLAN_BENDICE = 2;

/** Un hecho de fuera. */
export interface HechoFuera {
  id: number;
  k: Clase;
  t: number;
  /** Tick en que terminó (−1 sigue). */
  fin: number;
  /** Estaciones que le quedan (guerras). */
  r: number;
  x: number;
  y: number;
  a: number;
  b: number;
  /** Cuántos (muertos, o la gente de una hueste). */
  n: number;
  cz: Causa;
  /** La causa en palabras (verdadera). */
  cx: string;
  /** MD6: lo que hizo (Clase.Dios), dicho como verdad. */
  q?: string;
}

/** Lo que la colonia sabe de un hecho. */
export interface Rumor {
  h: number;
  t: number;
  q: Portador;
  c: number;
  f: number;
  /** Número contado (agrandado según la fidelidad). */
  n: number;
  /** Celda que se sabe (la de la hueste cuando se supo). */
  x: number;
  y: number;
}

export interface Hueste {
  h: number;
  c: number;
  ox: number;
  oy: number;
  /** Tick en que sale (después de juntarse). */
  sale: number;
  v: number;
  n: number;
  piedra: number;
  mineral: number;
  /** Sequías, parte 4: comida que piden (la hueste del hambre; sin el campo, nada) y si les negamos comida (1). */
  comida?: number;
  neg?: 1;
  /** 0 se junta, 1 marcha, 2 a la vista, 3 acampa, 4 se fue. */
  e: number;
  x: number;
  y: number;
  /** Tick del aviso (−1 todavía no). */
  aviso: number;
  card: number;
}

export interface Rencor {
  /** Quién lo guarda y contra quién (−1 = la colonia). */
  a: number;
  b: number;
  p: number;
  cx: string;
  t: number;
}

export interface Oferta {
  k: 0 | 1; // 0 refugio, 1 ayuda
  h: number;
  c: number;
  n: number;
  desde: number;
  card: number;
}

/**
 * Gancho con la historia previa (fase 8a, contrato `HistoriaPrevia` en src/core/historia/): los rencores antiguos entre
 * clanes y contra nuestro pueblo. Hasta que exista, solo cuentan los que deja una guerra jugada y los agravios del comercio.
 */
/** Sequías, parte 3: lo que la colonia hizo con el pedido o la gente de un clan seco. */
export type TratoSequia = "dar" | "negar" | "recibir" | "rechazar";

/**
 * Sequías, parte 3 (src/core/sequia/vecinos.ts): mientras dura la sequía de la colonia, los clanes de cerca pueden
 * perder la cosecha (`pct` % por estación; 0 sin sequía, y entonces no se tira nada: la partida no cambia). Lo hecho
 * con sus pedidos y su gente se recuerda (`trato`). No se guarda: lo pone `enlazarSequia`.
 */
export interface SequiaExteriorHook {
  pct(c: number): number;
  causa(): string;
  hambre(c: number): void;
  trato(c: number, accion: TratoSequia, n?: number): void;
  /** Parte 4: ¿puede venir el clan por la despensa? (peso 0..100 de su rencor, si les negamos comida y la causa) */
  asalto?(c: number): { peso: number; negada: boolean; causa: string } | null;
  /** Parte 4: el clan pasa hambre por la sequía (para las ganas de guerra) y cuánto pesa que le negamos comida. */
  hambreDe?(c: number): { negada: number } | null;
  /** Parte 4: lo que pasó con la hueste del hambre (una línea en el hilo de la sequía). */
  asaltoHecho?(c: number, que: AsaltoQue, negada?: boolean): void;
}
/** Lo que pasa con la hueste del hambre (parte 4). */
export type AsaltoQue = "viene" | "regalo" | "dado" | "saqueo" | "cerrado" | "deshecha" | "guerra";
/** Comida que pide un clan seco y la confianza desde la que la pide (más baja que la de un pedido de siempre). */
export const SEQUIA_AYUDA_COMIDA = 15;
export const SEQUIA_AYUDA_CONFIANZA = 0;
/** Sequías, parte 4: % por estación de que un clan con hambre y rencor salga por la despensa (× el peso de su rencor, × huestePct). */
export const ASALTO_PCT = 40;
/** Sequías, parte 4: comida que pide cada cabeza de la hueste del hambre. */
export const ASALTO_COMIDA = 3;

export interface RencoresHook {
  entre(a: number, b: number): { p: number; cx: string } | null;
  contraNosotros(c: number): { p: number; cx: string } | null;
}

const idiv = (a: number, b: number) => Math.trunc(a / b);
const corto = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);

export class Exterior {
  dif: Dificultad;
  sig = 1;
  hechos: HechoFuera[] = [];
  rumores: Rumor[] = [];
  huestes: Hueste[] = [];
  rencores: Rencor[] = [];
  ofertas: Oferta[] = [];
  /** MD6: último tick en que obró el dios de cada clan ([clan, tick]). */
  diosActo: [number, number][] = [];
  /** Cartas de fuera mostradas (para las pruebas y el registro). */
  cartas = 0;
  version = 0;
  rencoresHook: RencoresHook | null = null;
  /** Desde qué tick llegan refugiados (el primer año, no: la colonia es nueva). No se guarda; las pruebas lo bajan. */
  refugioDesde = TICKS_PER_YEAR;
  /** Enfermería E4: llegaron a quedarse personas del clan `clan` (los refugiados recibidos). Sin guardar. */
  llegadaHook: ((pids: readonly number[], clan: number, cz?: string) => void) | null = null;

  /** Enfermería E4: ¿hubo peste en el clan `c` en el último medio año? (solo mira) */
  pesteReciente(c: number): boolean {
    const now = this.sim.tick;
    return this.hechos.some((h) => h.k === Clase.Peste && h.a === c && now - h.t <= 2 * TICKS_PER_SEASON);
  }
  /**
   * Fase 9a (src/core/guerra): con la guerra instalada, la hueste sale solo si su clan está en guerra con nosotros
   * (`gate`, ninguna guerra sin la razón dicha y sin enviado), "No darles nada" llama al choque (`negar` devuelve true si
   * se hizo cargo) y "Darles lo que piden" se le cuenta (`dar`). No se guarda: lo pone `installGuerra`.
   */
  huesteHook: { gate(c: number): boolean; negar(q: Hueste): boolean; dar?(q: Hueste): void } | null = null;
  /** Sequías, parte 3: la región también se seca (sin guardar; lo pone `enlazarSequia`). */
  sequiaHook: SequiaExteriorHook | null = null;

  constructor(
    readonly sim: Sim,
    readonly w: WorldModule,
    dif: DificultadId,
  ) {
    this.dif = dificultadDe(dif);
  }

  private get rng() {
    return this.sim.stream(STREAM);
  }

  private clan(c: number): ClanDef {
    return this.w.world.clans[c];
  }

  nombre(c: number): string {
    return c < 0 ? "" : (this.w.world.clans[c]?.name ?? "?");
  }

  private adultos(c: number): number {
    return this.w.pop[c * 3 + 1];
  }

  private crowd(c: number): number {
    return idiv(this.w.total(c) * 100, Math.max(1, this.w.capacidad(c)));
  }

  private vivo(c: number): boolean {
    return c >= 0 && !this.w.gone[c];
  }

  /** Quita `pct` % (redondeo al azar) de una cohorte; devuelve cuántos. */
  private matar(c: number, cohorte: number, pct: number): number {
    const i = c * 3 + cohorte;
    const t = this.w.pop[i] * pct;
    const n = Math.min(this.w.pop[i], idiv(t, 100) + (this.rng.int(100) < t % 100 ? 1 : 0));
    this.w.pop[i] -= n;
    return n;
  }

  nuevoHecho(k: Clase, a: number, b: number, n: number, cz: Causa, cx: string, r = 0): HechoFuera {
    const cl = this.clan(a);
    const h: HechoFuera = { id: this.sig++, k, t: this.sim.tick, fin: k === Clase.Guerra || k === Clase.Hueste ? -1 : this.sim.tick, r, x: cl.x, y: cl.y, a, b, n, cz, cx };
    this.hechos.push(h);
    this.version++;
    return h;
  }

  rencor(a: number, b: number): { p: number; cx: string } | null {
    let best: { p: number; cx: string } | null = null;
    for (const r of this.rencores) if (r.a === a && r.b === b && (!best || r.p > best.p)) best = { p: r.p, cx: r.cx };
    const viejo = b < 0 ? this.rencoresHook?.contraNosotros(a) : this.rencoresHook?.entre(a, b);
    if (viejo && (!best || viejo.p > best.p)) best = viejo;
    return best;
  }

  private anotarRencor(a: number, b: number, p: number, cx: string): void {
    const r = this.rencores.find((q) => q.a === a && q.b === b);
    if (r) {
      r.p = Math.min(100, r.p + p);
      r.cx = cx;
      r.t = this.sim.tick;
    } else this.rencores.push({ a, b, p: Math.min(100, p), cx, t: this.sim.tick });
  }

  // ------------------------------------------------------------------ la estación

  estacion(): void {
    const sim = this.sim;
    const season = Math.floor(sim.tick / TICKS_PER_SEASON) % 4;
    const anio = Math.floor(sim.tick / TICKS_PER_YEAR) + 1;
    const pct = this.dif.mundoPct;
    // Los rencores pesan un cuarto menos cada año (una vez por estación, un dieciseisavo).
    for (const r of this.rencores) r.p -= Math.max(1, r.p >> 4);
    this.rencores = this.rencores.filter((r) => r.p >= 3);
    // Lo que sigue: guerras que siguen, pestes y hambrunas que terminan.
    for (const h of this.hechos) {
      if (h.k !== Clase.Guerra || h.fin >= 0) continue;
      if (!this.vivo(h.a) || !this.vivo(h.b)) {
        h.fin = sim.tick;
        continue;
      }
      h.n += this.matar(h.a, 1, 4) + this.matar(h.b, 1, 8) + this.matar(h.b, 0, 3);
      if (--h.r > 0) continue;
      h.fin = sim.tick;
      this.anotarRencor(h.b, h.a, 40, CAUSA.rencorGuerra(this.nombre(h.a), anio));
      // El que la sufrió queda con hambre la mitad de las veces.
      if (this.rng.int(2) === 0) {
        const n = this.matar(h.b, 0, 10) + this.matar(h.b, 2, 15);
        const g = this.nuevoHecho(Clase.Hambruna, h.b, -1, n, "guerra", CAUSA.guerra(this.nombre(h.a)));
        this.ofrecer(g);
      }
    }
    let nuevos = 0;
    const roll = (p: number) => this.rng.int(100) < idiv(p * pct, 100);
    const clans = this.w.world.clans;
    // Guerras.
    const activas = this.hechos.filter((h) => h.k === Clase.Guerra && h.fin < 0).length;
    if (activas < GUERRAS_MAX) {
      const cands: { a: number; b: number; w: number; cz: Causa; cx: string }[] = [];
      for (const A of clans) {
        if (!this.vivo(A.id) || this.adultos(A.id) < 15) continue;
        for (const B of clans) {
          if (B.id === A.id || !this.vivo(B.id) || cellDistance(A.x, A.y, B.x, B.y) > GUERRA_DIST) continue;
          if (this.hechos.some((h) => h.k === Clase.Guerra && h.fin < 0 && (h.a === A.id || h.b === A.id || h.a === B.id || h.b === B.id))) continue;
          const ren = this.rencor(A.id, B.id);
          if (ren && ren.p >= RENCOR_GUERRA) cands.push({ a: A.id, b: B.id, w: ren.p, cz: "rencor", cx: CAUSA.rencor(ren.cx) });
          else if (A.warlike && this.crowd(A.id) >= 100 && this.adultos(A.id) > this.adultos(B.id))
            cands.push({ a: A.id, b: B.id, w: this.crowd(A.id) - 90, cz: "codicia", cx: CAUSA.codicia(A.name, B.name) });
        }
      }
      if (cands.length && roll(GUERRA_PCT)) {
        let tot = 0;
        for (const c of cands) tot += c.w;
        let x = this.rng.int(tot);
        const c = cands.find((q) => (x -= q.w) < 0) ?? cands[0];
        const g = this.nuevoHecho(Clase.Guerra, c.a, c.b, 0, c.cz, c.cx, 1 + this.rng.int(3));
        g.n = this.matar(c.a, 1, 3) + this.matar(c.b, 1, 6);
        // La guerra es entre los dos: la marca va entre sus celdas.
        g.x = (this.clan(c.a).x + this.clan(c.b).x) >> 1;
        g.y = (this.clan(c.a).y + this.clan(c.b).y) >> 1;
        this.ofrecer(g);
        nuevos++;
      }
    }
    // Pestes y hambrunas.
    for (const A of clans) {
      if (nuevos >= NUEVOS_MAX) break;
      if (!this.vivo(A.id) || this.w.total(A.id) < 12) continue;
      if (this.hechos.some((h) => h.a === A.id && (h.k === Clase.Peste || h.k === Clase.Hambruna) && sim.tick - h.t < TICKS_PER_YEAR)) continue;
      const cr = this.crowd(A.id);
      let peste: { cz: Causa; cx: string } | null = null;
      if (cr >= PESTE_CROWD && roll(PESTE_PCT)) peste = { cz: "hacinamiento", cx: CAUSA.hacinamiento() };
      else {
        const foco = this.hechos.find(
          (h) => h.k === Clase.Peste && h.a !== A.id && sim.tick - h.t <= TICKS_PER_SEASON + TICKS_PER_DAY && cellDistance(h.x, h.y, A.x, A.y) <= CONTAGIO_DIST,
        );
        if (foco && roll(CONTAGIO_PCT)) peste = { cz: "contagio", cx: CAUSA.contagio(this.nombre(foco.a)) };
      }
      if (peste) {
        const n = this.matar(A.id, 0, 12) + this.matar(A.id, 1, 10) + this.matar(A.id, 2, 20);
        this.ofrecer(this.nuevoHecho(Clase.Peste, A.id, -1, n, peste.cz, peste.cx));
        nuevos++;
        continue;
      }
      const bioma = BIOMA_DURO[this.w.world.biome[A.y * this.w.world.w + A.x]];
      if (season === 3 && bioma && cr >= HAMBRE_CROWD && roll(HAMBRE_PCT)) {
        const n = this.matar(A.id, 0, 10) + this.matar(A.id, 2, 15);
        this.ofrecer(this.nuevoHecho(Clase.Hambruna, A.id, -1, n, "invierno", CAUSA.invierno(bioma)));
        nuevos++;
      } else {
        // Sequías, parte 3: la sequía de la colonia les secó la cosecha (solo se tira mientras dura: pct 0 sin ella).
        const ps = this.sequiaHook?.pct(A.id) ?? 0;
        if (ps > 0 && roll(ps)) {
          this.hambreDeSequia(A.id);
          nuevos++;
        }
      }
    }
    this.diosesDeClanes();
    this.planearHueste();
    this.planearAsalto();
  }

  /** Sequías, parte 3: al clan `c` se le secó la cosecha (hambruna con la causa "sequia"): baja su gente y pide. */
  hambreDeSequia(c: number): HechoFuera | null {
    const hk = this.sequiaHook;
    if (!hk || !this.vivo(c)) return null;
    const n = this.matar(c, 0, 8) + this.matar(c, 2, 12);
    const g = this.nuevoHecho(Clase.Hambruna, c, -1, n, "sequia", hk.causa());
    hk.hambre(c);
    this.ofrecer(g);
    return g;
  }

  // ------------------------------------------------------------------ MD6: los dioses de los clanes

  /** El dios despierto de un clan (o null): el de su pueblo en la historia, si el clan es grande y viejo. Puro. */
  diosDeClan(c: number): { nombre: string; epiteto: string; esfera: import("../../content/types").Esfera; anios: number } | null {
    const h = historiaOf(this.sim)?.h;
    if (!h || !this.vivo(c)) return null;
    const p = puebloDeClan(h, c);
    const d = p ? diosDePueblo(h, p.id) : undefined;
    if (!p || !d) return null;
    const anios = -p.nace + Math.floor(this.sim.tick / TICKS_PER_YEAR);
    if (anios < DIOS_CLAN_ANIOS || this.w.total(c) * 100 < this.w.capacidad(c) * DIOS_CLAN_GENTE) return null;
    return { nombre: d.nombre, epiteto: d.epiteto, esfera: d.esfera, anios };
  }

  diosesDeClanes(): void {
    const sim = this.sim;
    const anio = Math.floor(sim.tick / TICKS_PER_YEAR) + 1;
    for (const A of this.w.world.clans) {
      const d = this.diosDeClan(A.id);
      if (!d) continue;
      const ult = this.diosActo.find((x) => x[0] === A.id);
      if (ult && sim.tick - ult[1] < DIOS_CLAN_CADA * TICKS_PER_YEAR) continue;
      const r = sim.stream(STREAM_DIOSES);
      if (r.int(100) >= idiv(DIOS_CLAN_PCT * this.dif.mundoPct, 100)) continue;
      // A quién castiga: el vecino contra quien su clan guarda más rencor.
      let b = -1, bp = RENCOR_GUERRA - 1, bcx = "";
      for (const B of this.w.world.clans) {
        if (B.id === A.id || !this.vivo(B.id) || cellDistance(A.x, A.y, B.x, B.y) > GUERRA_DIST) continue;
        const ren = this.rencor(A.id, B.id);
        if (ren && ren.p > bp) (b = B.id), (bp = ren.p), (bcx = ren.cx);
      }
      let g: HechoFuera;
      if (b >= 0) {
        g = this.nuevoHecho(Clase.Dios, A.id, b, 0, "fe", DIOS_CLAN.causaCastigo(bcx));
        g.q = DIOS_CLAN.castigo(d.nombre, d.epiteto, A.name, CASTIGO_CLAN[d.esfera], this.nombre(b));
        this.anotarRencor(b, A.id, DIOS_CLAN_RENCOR, DIOS_CLAN.rencor(d.nombre, d.epiteto, A.name, anio));
      } else {
        g = this.nuevoHecho(Clase.Dios, A.id, -1, 0, "fe", DIOS_CLAN.causaBendicion(d.anios));
        g.q = DIOS_CLAN.bendicion(d.nombre, d.epiteto, A.name, BENDICION_CLAN[d.esfera]);
        if (this.w.total(A.id) < this.w.capacidad(A.id)) this.w.pop[A.id * 3 + 1] += DIOS_CLAN_BENDICE;
      }
      if (ult) ult[1] = sim.tick;
      else this.diosActo.push([A.id, sim.tick]);
    }
  }

  // ------------------------------------------------------------------ la hueste

  /** El motivo de un clan para marchar contra la colonia (o null). */
  motivo(c: number, riqueza: number): { cz: Causa; cx: string } | null {
    const co = comercioOf(this.sim);
    const cl = this.clan(c);
    const d = this.w.distance(cl);
    const ag = co?.agravioPide(c);
    if (ag && ag.p >= HUESTE_AGRAVIO && d <= HUESTE_DIST) return { cz: "agravio", cx: CAUSA.agravio(ag.x, ag.y) };
    const ren = this.rencor(c, -1);
    if (ren && ren.p >= HUESTE_RENCOR && d <= HUESTE_DIST) return { cz: "rencor", cx: CAUSA.rencor(ren.cx) };
    if (this.dif.codicia && cl.warlike && this.crowd(c) >= 100 && this.w.relation[c] < 15 && d <= CODICIA_DIST && riqueza >= HUESTE_RIQUEZA)
      return { cz: "codicia", cx: CAUSA.codiciaNos(cl.name) };
    return null;
  }

  /** ¿El director deja salir una amenaza ahora? (red de seguridad, separación entre amenazas, presupuesto). */
  directorDeja(): boolean {
    const ev = eventsOf(this.sim);
    if (!ev) return false;
    const ctx = ev.ctx;
    if (ctx.safetyNet) return false;
    if (ctx.tick - ctx.st.lastThreat < ctx.ritmo.minEntreAmenazas * TICKS_PER_DAY) return false;
    ctx.metrics.refresh();
    return budget(ctx) >= HUESTE_COSTO;
  }

  /**
   * Una vez por estación: ¿algún clan con motivo pone en marcha una hueste? `forzar` (pruebas y demo) salta la espera del
   * primer año y la tirada, pero nunca el motivo ni lo que el director deja.
   */
  planearHueste(forzar = false): Hueste | null {
    const sim = this.sim;
    if (this.huestes.some((h) => h.e < 4)) return null;
    if (!forzar && sim.tick < TICKS_PER_YEAR * (this.dif.id === "calmo" ? 2 : 1)) return null;
    const ev = eventsOf(sim);
    if (!ev || sim.agents.alive === 0) return null;
    ev.ctx.metrics.refresh();
    const riqueza = ev.ctx.metrics.get("riqueza");
    const cands: { c: number; cz: Causa; cx: string }[] = [];
    for (const cl of this.w.world.clans) {
      if (!this.vivo(cl.id) || this.adultos(cl.id) < 20) continue;
      if (!forzar && this.huesteHook && !this.huesteHook.gate(cl.id)) continue;
      const m = this.motivo(cl.id, riqueza);
      if (m) cands.push({ c: cl.id, ...m });
    }
    if (!cands.length || !this.directorDeja()) return null;
    if (!forzar && this.rng.int(100) >= idiv(HUESTE_PCT * this.dif.huestePct, 100)) return null;
    const m = cands[this.rng.int(cands.length)];
    return this.crearHueste(m, sim.tick + JUNTA_DIAS * TICKS_PER_DAY);
  }

  /**
   * Sequías, parte 4: una vez por estación, ¿un clan con hambre por la sequía y rencor (negarle comida cuenta; en
   * Desquiciado basta belicoso) sale a llevarse la despensa? Sin candidatos no se tira nada (sin sequía, la partida no
   * cambia). `forzar` (pruebas y demo) salta la tirada, nunca el motivo ni lo que el director deja.
   */
  planearAsalto(forzar = false): Hueste | null {
    const hk = this.sequiaHook;
    const sim = this.sim;
    if (!hk?.asalto || this.huestes.some((h) => h.e < 4) || sim.agents.alive === 0) return null;
    const cands: { c: number; peso: number; negada: boolean; causa: string }[] = [];
    for (const cl of this.w.world.clans) {
      if (!this.vivo(cl.id) || this.adultos(cl.id) < 8 || this.w.distance(cl) > HUESTE_DIST) continue;
      const a = hk.asalto(cl.id);
      if (a) cands.push({ c: cl.id, ...a });
    }
    if (!cands.length || !this.directorDeja()) return null;
    const m = cands.length === 1 ? cands[0] : cands[this.rng.int(cands.length)];
    if (!forzar && this.rng.int(100) >= idiv(idiv(ASALTO_PCT * m.peso, 100) * this.dif.huestePct, 100)) return null;
    return this.lanzarAsalto(m.c, m);
  }

  /** Sequías, parte 4: la hueste del hambre del clan `c` se junta y sale (pide comida). Null si ya hay una hueste en marcha. */
  lanzarAsalto(c: number, a: { negada: boolean; causa: string }): Hueste | null {
    if (this.huestes.some((h) => h.e < 4) || !this.vivo(c)) return null;
    const q = this.crearHueste({ c, cz: "hambre", cx: a.causa }, this.sim.tick + JUNTA_DIAS * TICKS_PER_DAY);
    if (a.negada) q.neg = 1;
    this.sequiaHook?.asaltoHecho?.(c, "viene", a.negada);
    return q;
  }

  private crearHueste(m: { c: number; cz: Causa; cx: string }, sale: number): Hueste {
    const sim = this.sim;
    const ev = eventsOf(sim);
    const n = Math.max(4, Math.min(40, idiv(this.adultos(m.c) * 12, 100)));
    const cl = this.clan(m.c);
    const h = this.nuevoHecho(Clase.Hueste, m.c, -1, n, m.cz, m.cx);
    const q: Hueste = {
      h: h.id,
      c: m.c,
      ox: cl.x,
      oy: cl.y,
      sale,
      v: this.dif.diasPorCelda,
      n,
      piedra: m.cz === "hambre" ? 0 : n * 3,
      mineral: m.cz === "hambre" ? 0 : m.cz === "codicia" ? n * 2 : n,
      ...(m.cz === "hambre" ? { comida: n * ASALTO_COMIDA } : {}),
      e: 0,
      x: cl.x,
      y: cl.y,
      aviso: -1,
      card: -1,
    };
    this.huestes.push(q);
    // El director cuenta la amenaza desde que sale (no se le amontona otra).
    if (ev) ev.ctx.st.lastThreat = sim.tick;
    return q;
  }

  /**
   * Fase 9a: la hueste de una guerra declarada (con su razón dicha) sale de su clan; `sale` es el tick en que se pone en
   * marcha (la guerra lo pone para que el primer golpe llegue al menos `DIAS_AVISO_MIN` días después de "afilan
   * hachas"). Null si ya hay una hueste en marcha o el clan no puede.
   */
  lanzarHueste(c: number, cz: Causa, cx: string, sale: number): Hueste | null {
    if (this.huestes.some((h) => h.e < 4) || !this.vivo(c) || this.adultos(c) < 8) return null;
    return this.crearHueste({ c, cz, cx }, Math.max(sale, this.sim.tick + JUNTA_DIAS * TICKS_PER_DAY));
  }

  /** Fase 9a: anota un rencor (a guarda contra b; −1 = la colonia) desde la guerra. */
  anotar(a: number, b: number, p: number, cx: string): void {
    this.anotarRencor(a, b, p, cx);
  }

  /** Días que le faltan a la hueste para llegar (desde hoy). */
  diasParaLlegar(q: Hueste): number {
    const d = cellDistance(q.ox, q.oy, this.w.x, this.w.y);
    const llega = q.sale + Math.max(1, d) * q.v * TICKS_PER_DAY;
    return Math.max(0, Math.ceil((llega - this.sim.tick) / TICKS_PER_DAY));
  }

  private marchar(): void {
    const sim = this.sim;
    for (const q of this.huestes) {
      if (q.e >= 3) continue;
      const hecho = this.hechos.find((h) => h.id === q.h);
      if (!this.vivo(q.c) || this.adultos(q.c) < q.n >> 1) {
        q.e = 4;
        if (hecho) hecho.fin = sim.tick;
        if (q.aviso >= 0) sim.say(HUESTE.deshecha(this.nombre(q.c)));
        if (q.comida) this.sequiaHook?.asaltoHecho?.(q.c, "deshecha");
        this.version++;
        continue;
      }
      if (sim.tick < q.sale) continue;
      if (q.e === 0) q.e = 1;
      const d = Math.max(1, cellDistance(q.ox, q.oy, this.w.x, this.w.y));
      const k = Math.floor((sim.tick - q.sale) / (q.v * TICKS_PER_DAY));
      const p = celdaDelDia(q.ox, q.oy, this.w.x, this.w.y, Math.min(k, d), d);
      if (p.x !== q.x || p.y !== q.y) this.version++;
      q.x = p.x;
      q.y = p.y;
      if (q.e === 1 && cellDistance(q.x, q.y, this.w.x, this.w.y) <= VISTA_CELDAS) {
        q.e = 2;
        sim.say(HUESTE.vista(this.nombre(q.c)));
        this.saber(q.h, Portador.Ladera, -1, 100);
        this.version++;
      }
      // El aviso nunca falta (cimiento 16): si nadie lo trajo, lo ven desde la ladera.
      if (q.aviso < 0 && this.diasParaLlegar(q) <= AVISO_MIN_DIAS) this.saber(q.h, Portador.Ladera, -1, 100);
      if (k >= d) {
        q.e = 3;
        this.version++;
        this.cartaLlegada(q);
      }
    }
  }

  private cartaAviso(q: Hueste, r: Rumor): void {
    const sim = this.sim;
    q.aviso = sim.tick;
    const h = this.hechos.find((x) => x.id === q.h)!;
    const clan = this.nombre(q.c);
    const piedra = q.piedra >> 1;
    const mineral = q.mineral >> 1;
    if (q.comida) {
      // Sequías, parte 4: la hueste del hambre viene por la despensa ("Pasan hambre y les negamos comida").
      q.card = sim.addCard({
        title: ASALTO.avisoTitulo(!!q.neg),
        text: corto(ASALTO.avisoTexto(clan, r.n, Math.max(1, this.diasParaLlegar(q)), q.comida), 230),
        options: [HUESTE.esperar, ASALTO.regalo(q.comida >> 1)],
        gravity: "amenaza",
        cause: corto(ASALTO.avisoCausa(h.cx, portadorTexto(r.q, this.nombre(r.c))), 120),
        source: "exterior:hueste:aviso",
        auto: 0,
      });
      this.marcarCarta(true, false);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "exterior:hueste:aviso", x: RUMOR.cronica(hechoTexto(Clase.Hueste, clan, "", r.n), portadorTexto(r.q, this.nombre(r.c))) });
      return;
    }
    q.card = sim.addCard({
      title: HUESTE.avisoTitulo,
      text: corto(HUESTE.avisoTexto(clan, r.n, Math.max(1, this.diasParaLlegar(q)), q.piedra, q.mineral), 230),
      options: [HUESTE.esperar, HUESTE.regalo(piedra, mineral)],
      gravity: "amenaza",
      cause: corto(HUESTE.avisoCausa(h.cx, portadorTexto(r.q, this.nombre(r.c))), 120),
      source: "exterior:hueste:aviso",
      auto: 0,
    });
    this.marcarCarta(true, false);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "exterior:hueste:aviso", x: RUMOR.cronica(hechoTexto(Clase.Hueste, clan, "", r.n), portadorTexto(r.q, this.nombre(r.c))) });
  }

  private cartaLlegada(q: Hueste): void {
    const sim = this.sim;
    const h = this.hechos.find((x) => x.id === q.h)!;
    const clan = this.nombre(q.c);
    const hambre = !!q.comida;
    q.card = sim.addCard({
      title: hambre ? ASALTO.llegaTitulo : HUESTE.llegaTitulo,
      text: corto(hambre ? ASALTO.llegaTexto(clan, q.n, q.comida!) : HUESTE.llegaTexto(clan, q.n, q.piedra, q.mineral), 230),
      options: [hambre ? ASALTO.dar(q.comida!) : HUESTE.dar, HUESTE.negar],
      gravity: "amenaza",
      cause: corto(hambre ? ASALTO.llegaCausa(h.cx) : HUESTE.llegaCausa(h.cx), 120),
      source: "exterior:hueste:llega",
      auto: 0,
    });
    this.marcarCarta(true, true);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "exterior:hueste:llega", x: HUESTE.cronicaLlega(clan, h.cx) });
  }

  /** Cartas de fuera: cuentan para la separación del director (como los sucesos raros). */
  private marcarCarta(mala: boolean, amenaza: boolean): void {
    this.cartas++;
    const ev = eventsOf(this.sim);
    if (!ev) return;
    const now = this.sim.tick;
    ev.ctx.st.lastPause = now;
    if (mala) ev.ctx.st.lastBad = now;
    if (amenaza) ev.ctx.st.lastThreat = now;
  }

  /** ¿Puede salir ahora una carta de fuera que no es un aviso? (compuertas del director). */
  puedeCarta(mala: boolean): boolean {
    const ev = eventsOf(this.sim);
    if (!ev) return true;
    const ctx = ev.ctx;
    const now = this.sim.tick;
    if (now - ctx.st.lastPause < DIRECTOR_PRESETS.minEntreCartasConPausa * TICKS_PER_DAY) return false;
    if (mala && now - ctx.st.lastBad < ctx.ritmo.minEntreMalas * TICKS_PER_DAY) return false;
    return true;
  }

  private quitarAgravio(c: number, p: number): void {
    const co = comercioOf(this.sim);
    if (!co) return;
    for (const a of co.agr[c]) a.p = Math.max(0, a.p - p);
    co.agr[c] = co.agr[c].filter((a) => a.p >= 3);
    co.version++;
  }

  private responderHueste(q: Hueste, option: number): void {
    const sim = this.sim;
    const st = sim.stock;
    const clan = this.nombre(q.c);
    const h = this.hechos.find((x) => x.id === q.h);
    q.card = -1;
    this.version++;
    if (q.e < 3) {
      // El aviso: esperar o salir con un regalo.
      if (option !== 1) {
        sim.say(HUESTE.esperan(clan));
        return;
      }
      if (q.comida) {
        // Sequías, parte 4: mandarles comida al camino (la mitad de lo que vienen a buscar).
        const comida = q.comida >> 1;
        if (st.food < comida) {
          sim.say(ASALTO.regaloNoAlcanza(clan));
          return;
        }
        st.food -= comida;
        q.e = 4;
        if (h) h.fin = sim.tick;
        this.w.relate(q.c, 5);
        this.quitarAgravio(q.c, 10);
        sim.say(ASALTO.regaloHecho(clan));
        this.sequiaHook?.asaltoHecho?.(q.c, "regalo");
        return;
      }
      const piedra = q.piedra >> 1;
      const mineral = q.mineral >> 1;
      if (st.stone < piedra || st.ore < mineral) {
        sim.say(HUESTE.regaloNoAlcanza(clan));
        return;
      }
      st.stone -= piedra;
      st.ore -= mineral;
      q.e = 4;
      if (h) h.fin = sim.tick;
      this.w.relate(q.c, 5);
      this.quitarAgravio(q.c, 10);
      sim.say(HUESTE.regaloHecho(clan));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "exterior:hueste:regalo", x: HUESTE.regaloHecho(clan) });
      return;
    }
    q.e = 4;
    if (h) h.fin = sim.tick;
    if (option !== 1) {
      const piedra = Math.min(q.piedra, Math.floor(st.stone));
      const mineral = Math.min(q.mineral, Math.floor(st.ore));
      const comida = Math.min(q.comida ?? 0, Math.floor(st.food));
      st.stone -= piedra;
      st.ore -= mineral;
      st.food -= comida;
      this.w.relate(q.c, 3);
      this.quitarAgravio(q.c, 15);
      const r = this.rencores.find((x) => x.a === q.c && x.b === -1);
      if (r) r.p >>= 1;
      const line = q.comida ? ASALTO.dado(clan, comida) : HUESTE.dado(clan, piedra, mineral);
      sim.say(line);
      if (q.comida) this.sequiaHook?.asaltoHecho?.(q.c, "dado");
      else sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "exterior:hueste:tributo", x: line });
      this.huesteHook?.dar?.(q);
      return;
    }
    // Fase 9a: "No darles nada" llama al choque (src/core/guerra; la defensa de 9b o el choque por defecto).
    if (this.huesteHook?.negar(q)) return;
    const r = this.saquear(q);
    sim.say(r.line);
    if (q.comida) this.sequiaHook?.asaltoHecho?.(q.c, "saqueo");
    else sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "exterior:hueste:saqueo", x: r.line });
  }

  /**
   * Lo que se lleva una hueste a la que no se le dio nada y nadie le cerró el paso (lo de la 8c): piedra y mineral (y,
   * la hueste del hambre de la sequía, solo comida), nuestro rencor contra ellos y, en caótico, un herido leve.
   * Devuelve lo llevado y la línea.
   */
  saquear(q: Hueste): { piedra: number; mineral: number; comida: number; line: string } {
    const sim = this.sim;
    const st = sim.stock;
    const clan = this.nombre(q.c);
    const pct = this.dif.tomaPct;
    const piedra = Math.min(idiv(q.piedra * 3, 2), idiv(Math.floor(st.stone) * pct, 100));
    const mineral = Math.min(idiv(q.mineral * 3, 2), idiv(Math.floor(st.ore) * pct, 100));
    const comida = q.comida ? Math.min(idiv(q.comida * 3, 2), idiv(Math.floor(st.food) * pct, 100)) : 0;
    st.stone -= piedra;
    st.ore -= mineral;
    st.food -= comida;
    this.w.relate(q.c, -15);
    const anio = Math.floor(sim.tick / TICKS_PER_YEAR) + 1;
    this.anotarRencor(-1, q.c, 40, q.comida ? ASALTO.rencorSaqueo(anio) : CAUSA.rencorSaqueo(anio));
    let line = q.comida ? ASALTO.saqueo(clan, comida) : HUESTE.saqueo(clan, piedra, mineral);
    if (this.dif.hiere) {
      const ev = eventsOf(sim);
      const a = this.primerAdulto();
      if (ev && a >= 0) {
        const p = sim.agents.nameId[a];
        injure(ev.ctx, p, false, "hueste", "corte");
        line += ` ${HUESTE.herido(sim.names[p] ?? "Alguien")}`;
      }
    }
    return { piedra, mineral, comida, line };
  }

  private primerAdulto(): number {
    const a = this.sim.agents;
    for (let i = 0; i < a.count; i++) if (a.activity[i] !== Activity.Dead && a.tier[i] === Tier.Detailed) return i;
    return -1;
  }

  // ------------------------------------------------------------------ rumores

  /** Fidelidad de boca en boca a `d` celdas. */
  fidelidadBoca(d: number): number {
    return Math.max(15, 55 - 4 * d - this.dif.rumorMenos);
  }

  /** Días por celda de la noticia de boca en boca (una hueste corre más: la gente huye delante). */
  static diasBoca(k: Clase): number {
    return k === Clase.Hueste ? 1 : 2;
  }

  /** La colonia sabe (o sabe mejor) un hecho. */
  saber(id: number, q: Portador, c: number, f: number): Rumor | null {
    const h = this.hechos.find((x) => x.id === id);
    if (!h) return null;
    f = Math.max(5, Math.min(100, f));
    const old = this.rumores.find((r) => r.h === id);
    if (old && old.f + 10 > f && f < 100) return null;
    if (old && old.f >= f) return null;
    // Un rumor crece: el número se agranda hasta (100 − f) %.
    const n = f >= 100 ? h.n : h.n + idiv(h.n * this.rng.int(101 - f), 100);
    const hu = h.k === Clase.Hueste ? this.huestes.find((x) => x.h === id) : undefined;
    const r: Rumor = { h: id, t: this.sim.tick, q, c, f, n, x: hu ? hu.x : h.x, y: hu ? hu.y : h.y };
    if (old) Object.assign(old, r);
    else this.rumores.push(r);
    this.version++;
    const que = hechoTexto(h.k, this.nombre(h.a), this.nombre(h.b), n, h.q);
    const quien = portadorTexto(q, this.nombre(c));
    if (old) this.sim.say(RUMOR.mejor(que));
    else {
      this.sim.say(RUMOR.oido(que, quien));
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, s: `exterior:${CLASE_ID[h.k]}`, x: RUMOR.cronica(que, quien) });
    }
    if (hu && hu.aviso < 0 && hu.e < 3) this.cartaAviso(hu, old ?? r);
    return old ?? r;
  }

  private rumoresDelDia(): void {
    const now = this.sim.tick;
    const cx = this.w.x, cy = this.w.y;
    const menos = this.dif.rumorMenos;
    for (const h of this.hechos) {
      if (h.k === Clase.Hueste) {
        const q = this.huestes.find((x) => x.h === h.id);
        if (q && q.e >= 3) continue;
      }
      let best = -1, bq = Portador.Boca, bc = -1;
      const known = this.rumores.find((r) => r.h === h.id)?.f ?? 0;
      const dc = cellDistance(h.x, h.y, cx, cy);
      if (now >= h.t + Math.max(1, dc) * Exterior.diasBoca(h.k) * TICKS_PER_DAY) best = this.fidelidadBoca(dc);
      for (const v of this.w.visitors) {
        if (v.a > now) continue;
        const cl = this.clan(v.c);
        const dv = cellDistance(cl.x, cl.y, h.x, h.y);
        if (h.t + dv * TICKS_PER_DAY > v.a) continue;
        const f = (v.k === 0 ? 70 : 60) - 3 * dv - menos;
        if (f > best) (best = f), (bq = v.k === 0 ? Portador.Mercaderes : Portador.Viajeros), (bc = v.c);
      }
      if (best > 0 && best >= known + 10) this.saber(h.id, bq, bc, best);
    }
  }

  /** Lo que vio una caravana propia en su camino (gancho de comercio/caravana.ts, al volver). */
  cuentanCaravana(v: Viaje): string[] {
    const out: string[] = [];
    const now = this.sim.tick;
    for (const h of this.hechos) {
      if (h.t > now || now - h.t > OLVIDO || h.k === Clase.Hueste) continue;
      let cerca = false;
      for (let k = 0; k <= v.dias && !cerca; k++) {
        const p = celdaDelDia(v.ox, v.oy, v.x, v.y, k, v.dias);
        if (cellDistance(p.x, p.y, h.x, h.y) <= 3) cerca = true;
      }
      if (!cerca) continue;
      const r = this.saber(h.id, Portador.Caravana, -1, 90);
      if (r && out.length < 2) out.push(RUMOR.caravana(hechoTexto(h.k, this.nombre(h.a), this.nombre(h.b), r.n, h.q)));
    }
    return out;
  }

  // ------------------------------------------------------------------ lo que el director suma

  /** Un hecho puede traer refugiados o un pedido de ayuda (si está cerca y hay con quién). */
  ofrecer(h: HechoFuera): void {
    const quien = h.k === Clase.Guerra ? h.b : h.a;
    if (!this.vivo(quien)) return;
    const cl = this.clan(quien);
    const d = this.w.distance(cl);
    const rel = this.w.relation[quien];
    const llega = this.sim.tick + Math.max(1, d) * TICKS_PER_DAY;
    if (h.cz === "sequia") {
      // Sequías, parte 3: piden comida (también los que no son tan amigos) y su gente viene adonde hay comida.
      if (d <= 12 && rel >= SEQUIA_AYUDA_CONFIANZA) this.ofertas.push({ k: 1, h: h.id, c: quien, n: SEQUIA_AYUDA_COMIDA, desde: llega, card: -1 });
      if (d <= REFUGIO_DIST && rel >= -20 && this.adultos(quien) >= 8)
        this.ofertas.push({ k: 0, h: h.id, c: quien, n: 2 + this.rng.int(2), desde: llega + 2 * TICKS_PER_DAY, card: -1 });
      return;
    }
    if ((h.k === Clase.Guerra || h.k === Clase.Hambruna) && d <= REFUGIO_DIST && rel >= -20 && this.adultos(quien) >= 8)
      this.ofertas.push({ k: 0, h: h.id, c: quien, n: 2 + this.rng.int(2), desde: llega, card: -1 });
    else if (d <= 12 && rel >= AYUDA_CONFIANZA) this.ofertas.push({ k: 1, h: h.id, c: quien, n: AYUDA_COMIDA, desde: llega, card: -1 });
  }

  private ofertasDelDia(): void {
    const sim = this.sim;
    const now = sim.tick;
    const ev = eventsOf(sim);
    for (const o of this.ofertas) {
      if (o.card >= 0 || now < o.desde) continue;
      const h = this.hechos.find((x) => x.id === o.h);
      const clan = this.nombre(o.c);
      if (!h || !this.vivo(o.c) || now - o.desde > OFERTA_ESPERA) {
        o.card = -2;
        if (h && this.vivo(o.c)) sim.say(o.k === 0 ? REFUGIO.siguen(clan) : AYUDA.sinSobra(clan));
        continue;
      }
      const pop = Math.max(1, sim.agents.alive);
      if (o.k === 0) {
        if (ev?.director.famine() || ev?.ctx.hooks.winterShort?.(true)) continue;
        // El primer año la colonia es nueva y nadie la conoce: los que huyen siguen de largo (y el crecimiento del
        // primer año queda como antes: "la colonia crece en el primer año", sin explotar).
        // (Los de una sequía no: las sequías llegan desde el tercer año, y así la demo y las pruebas no tocan este campo.)
        if (sim.tick < this.refugioDesde && h.cz !== "sequia") continue;
        if (!this.puedeCarta(false)) continue;
        const de = huyenDe(h.k, this.nombre(h.a));
        const seca = h.cz === "sequia";
        this.saber(h.id, Portador.Huyen, o.c, 85);
        o.card = sim.addCard({
          title: corto(seca ? VECINOS.refugioTitulo(clan) : REFUGIO.titulo(clan), 32),
          text: corto(seca ? VECINOS.refugioTexto(o.n, clan) : REFUGIO.texto(o.n, clan, de), 260),
          options: [REFUGIO.recibir, REFUGIO.seguir],
          gravity: "buena",
          cause: corto(seca ? VECINOS.refugioCausa : REFUGIO.causa(de, h.k === Clase.Guerra ? h.cx : ""), 120),
          source: "exterior:refugio",
          auto: 0,
        });
        this.marcarCarta(false, false);
      } else {
        if (sim.stock.food < pop * AYUDA_RESERVA_DIAS + o.n) continue;
        if (!this.puedeCarta(false)) continue;
        const seca = h.cz === "sequia";
        const rel = relacionLabel(this.w.relation[o.c]).toLowerCase();
        o.card = sim.addCard({
          title: corto(seca ? VECINOS.ayudaTitulo(clan) : AYUDA.titulo(clan), 32),
          text: seca
            ? corto(VECINOS.ayudaTexto(clan, o.n, Math.floor(sim.stock.food) - o.n), 260)
            : corto(AYUDA.texto(clan, pedidoDe(h.k, this.nombre(h.k === Clase.Guerra ? (h.a === o.c ? h.b : h.a) : -1)), o.n, Math.floor(sim.stock.food) - o.n), 230),
          options: [AYUDA.no, AYUDA.si(o.n)],
          gravity: "neutra",
          cause: corto(seca ? VECINOS.ayudaCausa(rel) : AYUDA.causa(rel), 120),
          source: "exterior:ayuda",
          auto: 0,
        });
        this.marcarCarta(false, false);
      }
    }
    this.ofertas = this.ofertas.filter((o) => o.card === -1 || o.card >= 0);
  }

  private responderOferta(o: Oferta, option: number): void {
    const sim = this.sim;
    const clan = this.nombre(o.c);
    const h = this.hechos.find((x) => x.id === o.h);
    o.card = -2;
    this.ofertas = this.ofertas.filter((x) => x !== o);
    this.version++;
    const seca = h?.cz === "sequia" ? this.sequiaHook : null;
    if (o.k === 0) {
      if (option !== 0) {
        if (seca) seca.trato(o.c, "rechazar", o.n);
        else sim.say(REFUGIO.siguen(clan));
        return;
      }
      const ev = eventsOf(sim);
      const people = ev?.ctx.people;
      const spots = sim.freeSpotsNear(sim.map.w >> 1, 1, 0, o.n);
      const cl = this.clan(o.c);
      let n = 0;
      const llegan: number[] = [];
      for (const pos of spots) {
        if (this.w.pop[o.c * 3 + 1] <= 0) break;
        if (people) people.newcomer(pos, { surname: cl.name, values: cl.values });
        else sim.spawn(pos);
        this.w.pop[o.c * 3 + 1]--;
        this.w.migrants[o.c]++;
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Llegada, i: 1, a: sim.names.length - 1, s: cl.name });
        llegan.push(sim.names.length - 1);
        n++;
      }
      this.llegadaHook?.(llegan, o.c, h?.cz); // enfermería E4: los de un clan con peste pueden traer la tos (sequías, parte 5: y los del hambre de la sequía)
      this.w.relate(o.c, 8);
      if (seca) {
        seca.trato(o.c, "recibir", n);
        ev?.ctx.metrics.refresh(true);
        return;
      }
      const de = h ? huyenDe(h.k, this.nombre(h.a)) : "";
      const line = REFUGIO.cronica(n, clan, de);
      sim.say(line);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "exterior:refugio", x: line });
      ev?.ctx.metrics.refresh(true);
      return;
    }
    if (option !== 1 || sim.stock.food < o.n) {
      if (seca && option !== 1) return seca.trato(o.c, "negar");
      this.w.relate(o.c, -4);
      sim.say(AYUDA.negado(clan));
      return;
    }
    sim.stock.food -= o.n;
    this.w.relate(o.c, 12);
    const co = comercioOf(sim);
    if (co) {
      co.fav[o.c] += o.n;
      co.version++;
    }
    if (seca) return seca.trato(o.c, "dar");
    sim.say(AYUDA.dado(clan));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "exterior:ayuda", x: AYUDA.cronica(clan) });
  }

  choose(card: number, option: number): void {
    const q = this.huestes.find((x) => x.card === card);
    if (q) return this.responderHueste(q, option);
    const o = this.ofertas.find((x) => x.card === card);
    if (o) this.responderOferta(o, option);
  }

  // ------------------------------------------------------------------ el día

  run(): void {
    const sim = this.sim;
    if (sim.tick % TICKS_PER_SEASON < TICKS_PER_DAY) this.estacion();
    this.marchar();
    this.rumoresDelDia();
    this.ofertasDelDia();
    // Se olvida lo viejo (y sus rumores).
    const now = sim.tick;
    const viejo = (h: HechoFuera) => h.fin >= 0 && now - h.t > OLVIDO;
    if (this.hechos.some(viejo)) {
      const ids = new Set(this.hechos.filter(viejo).map((h) => h.id));
      this.hechos = this.hechos.filter((h) => !ids.has(h.id));
      this.rumores = this.rumores.filter((r) => !ids.has(r.h));
      this.huestes = this.huestes.filter((q) => !ids.has(q.h));
      this.ofertas = this.ofertas.filter((o) => !ids.has(o.h));
      this.version++;
    }
  }

  // ------------------------------------------------------------------ vista

  vista(): ExteriorView {
    const now = this.sim.tick;
    const rumores: ExteriorView["rumores"] = [];
    const huestes: ExteriorView["huestes"] = [];
    for (const r of this.rumores) {
      const h = this.hechos.find((x) => x.id === r.h);
      if (!h) continue;
      const hu = h.k === Clase.Hueste ? this.huestes.find((x) => x.h === h.id) : undefined;
      if (hu && hu.e === 4) continue;
      const linea = rumorLinea({
        k: h.k,
        a: this.nombre(h.a),
        b: this.nombre(h.b),
        n: r.n,
        causa: r.f >= 35 || h.k === Clase.Hueste ? h.cx : null,
        portador: portadorTexto(r.q, this.nombre(r.c)),
        haceDias: Math.floor((now - r.t) / TICKS_PER_DAY),
        distancia: Math.max(1, cellDistance(h.x, h.y, this.w.x, this.w.y)),
        deOidas: r.f < 50,
        q: h.q,
      });
      if (hu) {
        const vista = hu.e >= 2;
        const dias = this.diasParaLlegar(hu);
        huestes.push({
          x: vista ? hu.x : r.x,
          y: vista ? hu.y : r.y,
          n: vista ? hu.n : r.n,
          vista,
          linea: hu.e === 3 ? `${linea} Acampan a la vista.` : `${linea} Llegarían en unos ${Math.max(1, dias)} días.`,
        });
        continue;
      }
      rumores.push({ k: h.k, icono: CLASE_ICONO[h.k], x: h.x, y: h.y, f: r.f, dias: Math.floor((now - r.t) / TICKS_PER_DAY), linea });
    }
    rumores.sort((a, b) => a.dias - b.dias || b.f - a.f);
    return { dificultad: { id: this.dif.id, nombre: this.dif.nombre, icono: this.dif.icono }, rumores, huestes };
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    const dioses = this.diosActo.length > 0 || this.hechos.some((h) => h.q !== undefined);
    const asalto = this.huestes.some((q) => q.comida !== undefined);
    const d = {
      f: asalto ? FORMAT_ASALTO : dioses ? FORMAT_DIOSES : FORMAT,
      dif: this.dif.id,
      sig: this.sig,
      cartas: this.cartas,
      h: this.hechos.map((h) => (h.q !== undefined ? [h.id, h.k, h.t, h.fin, h.r, h.x, h.y, h.a, h.b, h.n, h.cz, h.cx, h.q] : [h.id, h.k, h.t, h.fin, h.r, h.x, h.y, h.a, h.b, h.n, h.cz, h.cx])),
      r: this.rumores.map((r) => [r.h, r.t, r.q, r.c, r.f, r.n, r.x, r.y]),
      q: this.huestes.map((q) => {
        const a = [q.h, q.c, q.ox, q.oy, q.sale, q.v, q.n, q.piedra, q.mineral, q.e, q.x, q.y, q.aviso, q.card];
        return q.comida !== undefined ? [...a, q.comida, q.neg ?? 0] : a;
      }),
      re: this.rencores.map((r) => [r.a, r.b, r.p, r.cx, r.t]),
      o: this.ofertas.map((o) => [o.k, o.h, o.c, o.n, o.desde, o.card]),
      ...(this.diosActo.length ? { dz: this.diosActo.map((x) => [x[0], x[1]]) } : {}),
    };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const d = parseExteriorBlob(buf);
    if (!d) return;
    this.dif = dificultadDe(d.dif);
    this.sig = d.sig;
    this.cartas = d.cartas;
    this.hechos = d.h.map((a) => ({ id: a[0], k: a[1], t: a[2], fin: a[3], r: a[4], x: a[5], y: a[6], a: a[7], b: a[8], n: a[9], cz: a[10], cx: a[11], ...(typeof a[12] === "string" ? { q: a[12] } : {}) }));
    this.rumores = d.r.map((a) => ({ h: a[0], t: a[1], q: a[2], c: a[3], f: a[4], n: a[5], x: a[6], y: a[7] }));
    this.huestes = d.q.map((a) => ({ h: a[0], c: a[1], ox: a[2], oy: a[3], sale: a[4], v: a[5], n: a[6], piedra: a[7], mineral: a[8], e: a[9], x: a[10], y: a[11], aviso: a[12], card: a[13], ...(typeof a[14] === "number" ? { comida: a[14] } : {}), ...(a[15] === 1 ? { neg: 1 as const } : {}) }));
    this.rencores = d.re.map((a) => ({ a: a[0], b: a[1], p: a[2], cx: a[3], t: a[4] }));
    this.ofertas = d.o.map((a) => ({ k: a[0], h: a[1], c: a[2], n: a[3], desde: a[4], card: a[5] }));
    this.diosActo = Array.isArray(d.dz) ? d.dz.filter((x) => Array.isArray(x) && x.length === 2).map((x) => [x[0], x[1]]) : [];
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
interface ExteriorBlob {
  f: number;
  dif: string;
  sig: number;
  cartas: number;
  h: any[][];
  r: any[][];
  q: any[][];
  re: any[][];
  o: any[][];
  /** MD6 (FORMAT 2): último acto del dios de cada clan. */
  dz?: any[][];
}

/** Lee y valida un bloque "exterior" (lanza Error si está dañado; null si es de otro formato: empieza de cero). */
export function parseExteriorBlob(buf: ArrayBuffer): ExteriorBlob | null {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as ExteriorBlob;
  if (d.f !== FORMAT && d.f !== FORMAT_DIOSES && d.f !== FORMAT_ASALTO) return null;
  const arr = (v: unknown) => Array.isArray(v) && v.every(Array.isArray);
  if (typeof d.dif !== "string" || !Number.isInteger(d.sig) || ![d.h, d.r, d.q, d.re, d.o].every(arr)) throw new Error("exterior: bloque dañado");
  return d;
}

const modules = new WeakMap<Sim, Exterior>();

export function exteriorOf(sim: Sim): Exterior | undefined {
  return modules.get(sim);
}

/**
 * Instala el mundo exterior (lo llama registerSystems al final, con el mundo, el comercio, el saber y las caravanas ya
 * instalados). Sin mundo no hace nada. `dif`: la dificultad elegida al crear la partida (al cargar manda el bloque).
 */
export function installExterior(sim: Sim, dif: DificultadId = "clasico"): Exterior | null {
  const w = worldOf(sim);
  const blob = sim.restoreBlobs?.[EXTERIOR_BLOB];
  if (blob) delete sim.restoreBlobs![EXTERIOR_BLOB];
  if (!w) return null;
  const ex = new Exterior(sim, w, dif);
  if (blob) ex.restore(blob);
  modules.set(sim, ex);
  w.exterior = ex;
  const hist = historiaOf(sim);
  if (hist) ex.rencoresHook = rencoresDeHistoria(hist.h);
  const car = caravanasOf(sim);
  if (car) car.cuentanHook = (v) => ex.cuentanCaravana(v);
  const sab = saberOf(sim);
  if (sab) sab.recuerdoPiso = ex.dif.saberPiso;
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") ex.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "exterior", period: PERIOD, offset: OFFSET, run: () => ex.run() });
  sim.saveHooks.set(EXTERIOR_BLOB, () => ex.serialize());
  return ex;
}

/**
 * Los rencores de la historia previa (8a) entre clanes vivos: pueden empezar una guerra de fuera (cimiento 22: la causa
 * es la de la historia, con su año). Los de un clan contra nosotros ya entran como agravio "viejo" del comercio (8a), que
 * es lo que mira la hueste: aquí no se cuentan dos veces.
 */
export function rencoresDeHistoria(h: HistoriaPrevia): RencoresHook {
  const entre = new Map<number, { p: number; cx: string }>();
  for (const { de, contra, r } of rencoresEntreClanes(h)) {
    const k = de * 4096 + contra;
    const otro = h.pueblos[r.contra]?.nombre ?? "otros";
    const lo = r.causa === "robo" ? "les robaron" : r.causa === "deuda" ? "no les pagaron una deuda" : "les hicieron la guerra";
    const cx = `los ${otro} ${lo} hace ${-r.anio} años`;
    const prev = entre.get(k);
    if (!prev || r.peso > prev.p) entre.set(k, { p: r.peso, cx });
  }
  return { entre: (a, b) => entre.get(a * 4096 + b) ?? null, contraNosotros: () => null };
}

/**
 * Varias ciudades (7b): lo que se sabe de fuera es del pueblo y viaja con la ciudad despierta (como el mundo y la
 * lengua). Al despertar `b`, toma de `a` los hechos, los rumores, los rencores y la dificultad; conserva sus propias
 * huestes y ofertas (van a esa ciudad y sus cartas son de esa partida) con los hechos que nombran.
 */
export function mezclarExterior(a: ArrayBuffer, b: ArrayBuffer | undefined): ArrayBuffer | undefined {
  try {
    const da = parseExteriorBlob(a);
    if (!da) return b;
    const db = b ? parseExteriorBlob(b) : { ...da, cartas: 0, h: [], q: [], o: [] };
    if (!db) return b;
    const ids = new Set<number>([...db.q.map((q) => q[0] as number), ...db.o.map((o) => o[1] as number)]);
    const propios = db.h.filter((h) => ids.has(h[0] as number) && !da.h.some((x) => x[0] === h[0]));
    const out = { ...da, f: Math.max(da.f, db.f), sig: Math.max(da.sig, db.sig), cartas: db.cartas, h: [...da.h, ...propios], q: db.q, o: db.o };
    return new TextEncoder().encode(JSON.stringify(out)).buffer as ArrayBuffer;
  } catch {
    return b;
  }
}
