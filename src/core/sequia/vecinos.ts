/**
 * Sequías con historia, parte 3: "La región también se seca" (diseño aprobado por David el 2026-12-26, "Sí, las cinco";
 * decisión "Sequías, parte 3" en docs/decisiones.md). Una sequía no es de una colonia sola: mientras dura la de la
 * colonia, a los clanes de su región y a los de cerca también se les secan los campos (Dust Bowl, Sahel). Como en las
 * hambrunas de verdad, piden comida a quien todavía tiene, la cambian cara y su gente va adonde hay comida; y a la
 * tierra seca deja de llegar gente nueva (decisión 4 del diseño).
 *
 *  - PIERDEN LA COSECHA: una vez por estación (exterior/index.ts `estacion`), cada clan vivo de la región de la colonia
 *    o a VECINOS_DIST celdas o menos tiene `pct` % (menos cuanto más lejos, × mundoPct) de una hambruna con la causa
 *    "sequia". El resto lo hace el mundo exterior de siempre: el hecho baja su gente, corre como rumor y trae
 *    (`ofrecer`) un pedido de comida y refugiados.
 *  - PIDEN Y LLEGAN: la carta del pedido y la de los refugiados son las de siempre con texto de la sequía; el jugador
 *    decide (dar o negar, recibir o rechazar).
 *  - LA CAMBIAN CARA: en el trato (comercio/index.ts), con un clan seco la comida que traen vale el doble y la que les
 *    damos, la mitad más (una cláusula que lo dice).
 *  - DEJAN DE VENIR los que llegaban a quedarse por gusto, en todos los modos: mientras dura la sequía de la colonia no
 *    salen las plantillas que traen gente (events/director.ts `sinLlegadas`, salvo los rezagados de la expedición), y
 *    después, mientras un clan siga seco (su hambruna de la sequía tiene menos de un año), las llegadas no vienen de él
 *    (world `origenVeda`).
 *  - SE RECUERDA: dar suma confianza, recibir también; rechazar la baja un poco y negar comida es un agravio del trato
 *    ("les negamos comida cuando pasaban hambre"). Cada trato queda anotado por clan: `negoComida(c)` lo deja consultable
 *    para la parte 4 (el vecino con hambre).
 *
 * PARTE 4, "El vecino con hambre" (decisión "Sequías, parte 4"): un clan con la hambruna de la sequía que además nos
 * guarda rencor o al que le negamos comida (negar cuenta como rencor) puede venir a llevarse la despensa (`asalto`: la
 * hueste del hambre del mundo exterior, que pide comida). En Desquiciado basta con que el clan sea belicoso; en calmo no
 * roban. El hambre de ellos también suma a las ganas de guerra que ya nos tenían (`hambreDe`, guerra/ganas.ts). La
 * negativa que nadie eligió (la carta del pedido vencida) pesa PESO_NEGATIVA_SIN_RESPUESTA; el trato guarda cuántas
 * fueron así y el tick de la última elegida.
 *
 * Todo en el hilo de la sequía de la crónica ("sequia:region", "sequia:dimos", "sequia:negamos", "sequia:recibimos",
 * "sequia:rechazamos", con n = tick de inicio). Sin azar propio (las tiradas son las del mundo exterior, que solo se
 * hacen mientras hay sequía). Estado en el bloque "sequia" (FORMAT 3, campo `ve`), que nace con la primera sequía.
 */
import type { Sim } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { worldOf } from "../world";
import { cellDistance } from "../world/eval";
import { exteriorOf, type SequiaExteriorHook, type TratoSequia } from "../exterior";
import { comercioOf } from "../comercio";
import { eventsOf } from "../events";
import { Clase, Portador } from "../../content/exterior";
import { VECINOS, ASALTO } from "../../content/sequia";
import { sequiaOf, type Sequia } from ".";

/** % por estación de que a un clan de la región de la colonia se le seque la cosecha (× mundoPct de la dificultad). */
export const VECINOS_PCT = 60;
/** Lo que baja ese % por cada celda de distancia a la colonia, para los clanes de otra región. */
export const VECINOS_PASO = 5;
/** Celdas hasta donde llega la sequía a los clanes de otra región. */
export const VECINOS_DIST = 10;
/** Un clan sigue "seco" (no manda gente, cambia cara la comida) hasta un año después de su hambruna de la sequía. */
export const SECO_DURA = TICKS_PER_YEAR;
/** Confianza extra (además de la de siempre) por dar comida o recibir a su gente en la sequía; lo que baja rechazar. */
export const DAR_CONFIANZA = 6;
export const RECIBIR_CONFIANZA = 4;
export const RECHAZAR_CONFIANZA = -3;
/** Negar comida cuenta como rencor para la parte 4 durante estos años. */
export const NEGAR_RECUERDO = 3 * TICKS_PER_YEAR;

/**
 * Parte 4 (punto pendiente de David): cuánto pesa, de 0 a 1, una negativa que nadie eligió (la carta del pedido vencida,
 * que elige sola "No podemos ahora"). 1 = como una elegida (lo aprobado en el diseño); escala el agravio de esa negativa
 * y lo que cuenta como rencor para el asalto y las ganas de guerra.
 */
export const PESO_NEGATIVA_SIN_RESPUESTA = 1;

/** Lo hecho con un clan en las sequías: veces que dimos, negamos, recibimos, rechazamos, y el tick de la última negativa. */
export interface TratoClan {
  dimos: number;
  negamos: number;
  recibimos: number;
  rechazamos: number;
  /** Tick de la última vez que les negamos comida (−1: nunca). */
  negado: number;
  /** Parte 4: de las negativas, cuántas no las eligió nadie (la carta vencida). */
  solas: number;
  /** Parte 4: tick de la última negativa elegida por el jugador (−1: ninguna). */
  negadoE: number;
}

/**
 * Lo que se guarda (campo `ve` del bloque "sequia"): [clan, dimos, negamos, recibimos, rechazamos, negado, solas,
 * negadoE] (las dos últimas desde el FORMAT 4; las de 6 se leen como elegidas, que es lo que contaba la parte 3).
 */
export type VecinosSaved = number[][];

/** Lo que pesa el hambre de un clan para un asalto: el peso de su rencor (0..100) y si les negamos comida. */
export interface AsaltoPosible {
  peso: number;
  negada: boolean;
  causa: string;
}

export class Vecinos {
  private tratos = new Map<number, TratoClan>();

  constructor(readonly sq: Sequia) {}

  private get sim(): Sim {
    return this.sq.sim;
  }

  vacio(): boolean {
    return this.tratos.size === 0;
  }

  /** Lo hecho con el clan `c` en las sequías (ceros si nada). */
  trato(c: number): TratoClan {
    return this.tratos.get(c) ?? { dimos: 0, negamos: 0, recibimos: 0, rechazamos: 0, negado: -1, solas: 0, negadoE: -1 };
  }

  /** Lo que pesa una negativa que nadie eligió (sin guardar; la medición lo cambia). */
  pesoSinRespuesta = PESO_NEGATIVA_SIN_RESPUESTA;

  /**
   * Parte 4: cuánto pesa (0..100) que les negamos comida en los últimos `ventana` ticks: 100 si alguna la eligió el
   * jugador, `pesoSinRespuesta` × 100 si fueron solo las de la carta vencida, 0 si no les negamos.
   */
  pesoNegativa(c: number, ventana = NEGAR_RECUERDO): number {
    if (!this.negoComida(c, ventana)) return 0;
    const t = this.tratos.get(c)!;
    if (t.negadoE >= 0 && this.sim.tick - t.negadoE <= ventana) return 100;
    return Math.round(Math.max(0, Math.min(1, this.pesoSinRespuesta)) * 100);
  }

  /** Parte 4: ¿el clan pasa hambre por la sequía? (su hambruna de la sequía tiene menos de un año) */
  conHambre(c: number): boolean {
    const ex = exteriorOf(this.sim);
    const now = this.sim.tick;
    return !!ex && ex.hechos.some((h) => h.k === Clase.Hambruna && h.cz === "sequia" && h.a === c && now - h.t <= SECO_DURA);
  }

  /** Parte 4: ¿nos guardan rencor, fuera de la negativa? (un rencor anotado o un agravio del trato que no sea ese) */
  private rencorSinNegativa(c: number): boolean {
    const r = exteriorOf(this.sim)?.rencor(c, -1);
    if (r && r.p > 0) return true;
    const co = comercioOf(this.sim);
    return !!co && (co.agr[c] ?? []).some((a) => a.k !== "hambre" && a.p > 0);
  }

  /**
   * Parte 4: ¿puede venir el clan por la despensa? Hace falta que pase hambre por la sequía y, en clásico, rencor o
   * negarle comida (cuenta como rencor, con su peso); en Desquiciado también basta con que sea belicoso; en calmo,
   * nunca (piden y cambian). Null si no puede.
   */
  asalto(c: number): AsaltoPosible | null {
    const modo = this.sq.modo;
    if (modo === "calmo" || !this.conHambre(c)) return null;
    const neg = this.pesoNegativa(c);
    let peso = neg;
    let causa: string = ASALTO.causaNegada;
    if (this.rencorSinNegativa(c) && peso < 100) (peso = 100), (causa = ASALTO.causaRencor);
    if (peso <= 0 && modo === "caotico" && worldOf(this.sim)?.world.clans[c]?.warlike) (peso = 100), (causa = ASALTO.causaBelicosos);
    if (peso <= 0) return null;
    if (neg > 0) causa = ASALTO.causaNegada;
    return { peso, negada: neg > 0, causa };
  }

  /** Parte 4: lo que lee la guerra: el clan pasa hambre por la sequía y cuánto pesa que le negamos comida (0..100). */
  hambreDe(c: number): { negada: number } | null {
    if (this.sq.modo === "calmo" || !this.conHambre(c)) return null;
    return { negada: this.pesoNegativa(c) };
  }

  /** Parte 4: lo que pasó con la hueste del hambre, en el hilo de la sequía (sin cifras). */
  asaltoHecho(c: number, que: "viene" | "regalo" | "dado" | "saqueo" | "cerrado" | "deshecha" | "guerra", negada = false): void {
    const sim = this.sim;
    const clan = this.nombre(c);
    if (que === "regalo" || que === "dado") {
      const t = this.trato(c);
      t.dimos++;
      this.tratos.set(c, t);
    }
    const x =
      que === "viene"
        ? ASALTO.cronicaViene(clan, negada)
        : que === "regalo"
          ? ASALTO.cronicaRegalo(clan)
          : que === "dado"
            ? ASALTO.cronicaDado(clan)
            : que === "saqueo"
              ? ASALTO.cronicaSaqueo(clan)
              : que === "cerrado"
                ? ASALTO.cronicaCerrado(clan)
                : que === "deshecha"
                  ? ASALTO.cronicaDeshecha(clan)
                  : ASALTO.cronicaGuerra(clan);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: que === "viene" || que === "saqueo" || que === "guerra" ? 3 : 2, s: `sequia:asalto:${que}`, n: this.t0(), x });
  }

  /** Parte 4: ¿les negamos comida cuando pasaban hambre en los últimos `ventana` ticks? (cuenta como rencor) */
  negoComida(c: number, ventana = NEGAR_RECUERDO): boolean {
    const t = this.tratos.get(c);
    return !!t && t.negado >= 0 && this.sim.tick - t.negado <= ventana;
  }

  /** ¿El clan está en la región de la colonia? */
  private enRegion(c: number): boolean {
    const w = worldOf(this.sim);
    const cl = w?.world.clans[c];
    return !!w && !!cl && (w.world.region[cl.y * w.world.w + cl.x] ?? -1) === this.sq.region;
  }

  /** % de que el clan pierda la cosecha esta estación (0 sin sequía de la colonia o si queda lejos). */
  pct(c: number): number {
    if (!this.sq.act) return 0;
    const w = worldOf(this.sim);
    const cl = w?.world.clans[c];
    if (!w || !cl || w.gone[c]) return 0;
    if (this.enRegion(c)) return VECINOS_PCT;
    const d = cellDistance(cl.x, cl.y, w.x, w.y);
    return d <= VECINOS_DIST ? Math.max(0, VECINOS_PCT - VECINOS_PASO * d) : 0;
  }

  /** ¿El clan está seco? (hambruna de la sequía de menos de un año, o en la región de la colonia mientras no llueve) */
  seco(c: number): boolean {
    if (this.sq.act && this.enRegion(c)) return true;
    const ex = exteriorOf(this.sim);
    const now = this.sim.tick;
    return !!ex && ex.hechos.some((h) => h.k === Clase.Hambruna && h.cz === "sequia" && h.a === c && now - h.t <= SECO_DURA);
  }

  /** Tick de inicio de la sequía del hilo (la de ahora o la última). */
  private t0(): number {
    return this.sq.act?.t0 ?? this.sq.hist[this.sq.hist.length - 1]?.[0] ?? this.sim.tick;
  }

  private nombre(c: number): string {
    return worldOf(this.sim)?.world.clans[c]?.name ?? "otro clan";
  }

  /** El mundo exterior le secó la cosecha al clan: una línea en el hilo de la sequía. */
  hambre(c: number): void {
    const sim = this.sim;
    const l = VECINOS.cronicaSeca;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "sequia:region", n: this.t0(), x: l[(c + this.sq.hist.length) % l.length](this.nombre(c)) });
  }

  /** Lo que hicimos con su pedido o con su gente: confianza o agravio, la barra y el hilo de la sequía. */
  tratar(c: number, accion: TratoSequia, n = 0): void {
    const sim = this.sim;
    const w = worldOf(sim);
    if (!w || c < 0) return;
    const clan = this.nombre(c);
    const t = this.trato(c);
    this.tratos.set(c, t);
    const t0 = this.t0();
    const rec = (s: string, x: string, i: 1 | 2 = 2) => sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i, s, n: t0, x });
    if (accion === "dar") {
      t.dimos++;
      w.relate(c, DAR_CONFIANZA);
      sim.say(VECINOS.dado(clan));
      rec("sequia:dimos", VECINOS.cronicaDar(clan));
    } else if (accion === "negar") {
      // Parte 4: ¿la eligió alguien o se eligió sola (la carta vencida)? La sola pesa `pesoSinRespuesta`.
      const sola = sim.eligiendoSolo;
      t.negamos++;
      t.negado = sim.tick;
      if (sola) t.solas++;
      else t.negadoE = sim.tick;
      const peso = sola ? Math.max(0, Math.min(1, this.pesoSinRespuesta)) : 1;
      const co = comercioOf(sim);
      if (co) {
        co.agraviar(c, "hambre");
        const a = co.agr[c].find((x) => x.k === "hambre" && x.t === sim.tick);
        if (peso < 1 && a) a.p = Math.round(a.p * peso);
      } else w.relate(c, -6);
      sim.say(VECINOS.negado(clan));
      rec("sequia:negamos", VECINOS.cronicaNegar(clan));
    } else if (accion === "recibir") {
      t.recibimos++;
      w.relate(c, RECIBIR_CONFIANZA);
      sim.say(VECINOS.recibidos(clan));
      rec("sequia:recibimos", VECINOS.cronicaRecibir(clan, n !== 1));
    } else {
      t.rechazamos++;
      w.relate(c, RECHAZAR_CONFIANZA);
      sim.say(VECINOS.rechazados(clan));
      rec("sequia:rechazamos", VECINOS.cronicaRechazar(clan, n !== 1), 1);
    }
  }

  /** Engancha la parte 3 con el mundo exterior, el trato, las llegadas y el director (lo llama registerSystems). */
  enlazar(): void {
    const sim = this.sim;
    const ex = exteriorOf(sim);
    if (ex) {
      const hook: SequiaExteriorHook = {
        pct: (c) => this.pct(c),
        causa: () => VECINOS.causa(this.sq.nombreRegion),
        hambre: (c) => this.hambre(c),
        trato: (c, a, n) => this.tratar(c, a, n),
        asalto: (c) => this.asalto(c),
        hambreDe: (c) => this.hambreDe(c),
        asaltoHecho: (c, que, negada) => this.asaltoHecho(c, que, negada),
      };
      ex.sequiaHook = hook;
    }
    const co = comercioOf(sim);
    if (co) co.secoHook = (c) => this.seco(c);
    const w = worldOf(sim);
    if (w) w.origenVeda = (c) => this.seco(c);
    const ev = eventsOf(sim);
    if (ev) ev.ctx.sinLlegadas = () => this.sq.act !== null;
  }

  // ------------------------------------------------------------------ guardado

  guardar(): VecinosSaved {
    return [...this.tratos.entries()].sort((a, b) => a[0] - b[0]).map(([c, t]) => [c, t.dimos, t.negamos, t.recibimos, t.rechazamos, t.negado, t.solas, t.negadoE]);
  }

  cargar(o: VecinosSaved | undefined): void {
    this.tratos.clear();
    if (!Array.isArray(o)) return;
    for (const x of o) {
      if (!Array.isArray(x) || (x.length !== 6 && x.length !== 8)) continue;
      // Las de la parte 3 (6 campos) no sabían si la negativa fue elegida: cuentan como elegidas (lo que valía entonces).
      this.tratos.set(x[0], { dimos: x[1], negamos: x[2], recibimos: x[3], rechazamos: x[4], negado: x[5], solas: x[6] ?? 0, negadoE: x.length === 8 ? x[7] : x[5] });
    }
  }
}

/**
 * Para pruebas y la demo (`?demo=sequia&caso=region`): durante la sequía de la colonia, al clan vivo más cercano se le
 * seca la cosecha ahora y su pedido y su gente llegan ya (sin esperar el camino). Devuelve el clan, o −1 si no se pudo.
 */
export function secarVecino(sim: Sim): number {
  const sq = sequiaOf(sim);
  const ex = exteriorOf(sim);
  const w = worldOf(sim);
  if (!sq?.act || !ex || !w) return -1;
  let best = -1;
  let bd = Infinity;
  for (const c of w.world.clans) {
    if (w.gone[c.id] || w.relation[c.id] < -20 || w.pop[c.id * 3 + 1] < 8) continue;
    const d = w.distance(c);
    if (d < bd) (bd = d), (best = c.id);
  }
  if (best < 0) return -1;
  if (w.relation[best] < 10) w.relate(best, 10 - w.relation[best]);
  const antes = ex.ofertas.length;
  if (!ex.hambreDeSequia(best)) return -1;
  ex.ofertas.slice(antes).forEach((o, k) => (o.desde = sim.tick + k * (TICKS_PER_DAY >> 1)));
  return best;
}

/**
 * Parte 4, para pruebas y la demo (`?demo=sequia&caso=asalto`): durante la sequía de la colonia, al clan vecino se le
 * seca la cosecha, se le niega la comida (como elegida) y su hueste del hambre sale ya, desde la celda de al lado para
 * que llegue pronto; la carta "Pasan hambre; les negamos comida" sale enseguida. Devuelve el clan, o −1 si no se pudo.
 */
export function asaltoDeVecino(sim: Sim, cerca = true): number {
  const sq = sequiaOf(sim);
  const ex = exteriorOf(sim);
  const w = worldOf(sim);
  if (!sq || !ex || !w) return -1;
  const c = secarVecino(sim);
  if (c < 0) return -1;
  // El pedido de comida ya se negó (la carta no hace falta) y su gente no viene a pedir refugio: vienen por la despensa.
  ex.ofertas = ex.ofertas.filter((o) => o.c !== c);
  sq.vecinos.tratar(c, "negar");
  const a = sq.vecinos.asalto(c) ?? { peso: 100, negada: true, causa: ASALTO.causaNegada };
  const q = ex.lanzarAsalto(c, a);
  if (!q) return -1;
  q.sale = sim.tick;
  if (cerca) {
    q.ox = w.x + (w.x > 0 ? -1 : 1);
    q.oy = w.y;
    q.x = q.ox;
    q.y = q.oy;
  }
  ex.saber(q.h, Portador.Ladera, -1, 100);
  return c;
}
