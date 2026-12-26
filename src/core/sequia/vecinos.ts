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
import { Clase } from "../../content/exterior";
import { VECINOS } from "../../content/sequia";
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

/** Lo hecho con un clan en las sequías: veces que dimos, negamos, recibimos, rechazamos, y el tick de la última negativa. */
export interface TratoClan {
  dimos: number;
  negamos: number;
  recibimos: number;
  rechazamos: number;
  /** Tick de la última vez que les negamos comida (−1: nunca). */
  negado: number;
}

/** Lo que se guarda (campo `ve` del bloque "sequia"): [clan, dimos, negamos, recibimos, rechazamos, negado]. */
export type VecinosSaved = [number, number, number, number, number, number][];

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
    return this.tratos.get(c) ?? { dimos: 0, negamos: 0, recibimos: 0, rechazamos: 0, negado: -1 };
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
      t.negamos++;
      t.negado = sim.tick;
      const co = comercioOf(sim);
      if (co) co.agraviar(c, "hambre");
      else w.relate(c, -6);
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
    return [...this.tratos.entries()].sort((a, b) => a[0] - b[0]).map(([c, t]) => [c, t.dimos, t.negamos, t.recibimos, t.rechazamos, t.negado]);
  }

  cargar(o: VecinosSaved | undefined): void {
    this.tratos.clear();
    if (!Array.isArray(o)) return;
    for (const x of o) if (Array.isArray(x) && x.length === 6) this.tratos.set(x[0], { dimos: x[1], negamos: x[2], recibimos: x[3], rechazamos: x[4], negado: x[5] });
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
