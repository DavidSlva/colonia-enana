/**
 * Fase 11, tramo 11b: "Humo y agua sucia" (fichas V8 a V10 de la Era 7 y fila 11b de "Fase 11: tramos paralelos y sus
 * contratos" en docs/diseno.md; decisión "Fase 11, tramo 11b" en docs/decisiones.md). Números y textos en
 * src/content/sucio.ts; umbrales y cuentas puras en el contrato (src/core/industria/api.ts).
 *
 *  - HUMO POR BARRIO (barrios de 64 × 64, o los de 11d por `BarriosHook`). Las fuentes llegan de 11a por
 *    `oirIndustria`: cada `coque:humo` en una casilla es una caldera u horno que arde ese día (cuenta HUMO_VIVE_DIAS); una
 *    veta prendida por el gas también. Una vez por día `humoBarrio(fuentes, chimeneasAltas, viento)` (viento del día de
 *    systems/aire.ts). Desde HUMO_TOS la gente del barrio tose; desde HUMO_CIELO_NEGRO "el cielo negro" (se publica
 *    `barrio:cielo_negro`). La tos es el "pulmón negro": entra a la enfermería por `EnfermeriaHook.enfermar` como el
 *    mal "tos" con su causa (el catálogo de males es de E4; ver decisiones), con el % por estación de la dificultad.
 *  - CHIMENEA ALTA (V8): con su saber, cuando un barrio pasa CHIMENEA_PIDE_DIAS días seguidos sobre HUMO_TOS la colonia
 *    la pide con carta ("Levantarla" / "Todavía no"); cuesta piedra y unos días de obra y resta 20 al humo del barrio.
 *  - SUCIEDAD POR CUENCA (`suciedadDia`): lo que vierten las fuentes de 11a (ceniza lavada; una fábrica, mucho más) cae
 *    en el agua más cercana de su nivel. Se engancha a systems/agua.ts (`ponerSucioAgua`): quien bebe agua sobre
 *    SUCIA_ENFERMA enferma (mal "tripa", % por día de la dificultad) y desde SUCIA_PECES los peces mueren
 *    (`peces:mueren`, con la causa); en el río eso es un agravio para los clanes aguas abajo en el mapa del mundo.
 *  - FILTRO DE ARENA (V10): quien bebe en un barrio servido por un filtro (`servicioLlega`) recibe la mitad
 *    (`suciedadBebida`). Mide la prueba "rayo_limpia" del paso al Rayo (un año de agua limpia en la fuente).
 *  - GAS DE LA GALERÍA Y EL PÁJARO (V9): cavar hulla suelta gas en su tramo (bloque de 16 × 16 de un nivel); se va
 *    solo despacio. Con la jaula del pájaro, desde GAS_PAJARO el pájaro calla (`pajaro:callo`, la señal) y los mineros
 *    salen del tramo hasta que vuelve a cantar; sin pájaro, desde GAS_DANA alguien cae (`gas:galeria`), y si hay una
 *    llama en el tramo la veta prende (`veta:arde`) y echa humo por años.
 *
 * Perezoso: sin un saber del tramo ni un hecho oído de 11a no guarda nada, no pide flujo y el `stateHash` de hoy no
 * cambia. Bloque "sucio" (JSON, FORMAT 1) y flujo "sucio" (quién tose y quién enferma al beber). Nada al azar más que
 * a quién le toca entre quienes ya cumplen la causa. Costo: una pasada por día por fuentes, barrios y cuencas sucias, y
 * una por hora solo por los tramos con gas alto.
 */
import type { Sim } from "../sim";
import type { SystemsState } from "../systems/state";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, DAYS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { aguaOf, ponerSucioAgua, BasinKind, type Agua } from "../systems/agua";
import { aireOf } from "../systems/aire";
import { stoneAgeOf } from "../systems/stoneage";
import { cancelJob } from "../systems/jobs";
import { saberOf } from "../saber";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { comercioOf } from "../comercio";
import { worldOf } from "../world";
import { Mat } from "../materials";
import {
  SUCIO_BLOB, SUCIO_STREAM, INDUSTRIA_FORMAT, HUMO_TOS, HUMO_CIELO_NEGRO, SUCIA_ENFERMA, SUCIA_PECES,
  humoBarrio, suciedadDia, suciedadBebida, barrioDe, servicioLlega, ganchosIndustria, oirIndustria, publicarIndustria,
  type EventoIndustria, type HechoIndustria, type IndustriaFoto,
} from "../industria/api";
import { industriaDe, type IndustriaDificultad } from "../../content/industria";
import {
  SABERES_SUCIO, HUMO_VIVE_DIAS, VIERTE_FUEGO, VIERTE_FABRICA, VIERTE_RADIO, CIELO_VUELVE, PECES_VUELVEN,
  CHIMENEA_PIDE_DIAS, CHIMENEA_PIEDRA, CHIMENEA_DIAS, CHIMENEA_REPIDE_DIAS, SUCIO_TOPE, GAS_POR_HULLA, GAS_SE_VA,
  GAS_SE_VA_FUERA, GAS_PAJARO, GAS_DANA, GAS_CANTA, GAS_TOPE, VETA_ARDE_ANIOS, RIO_ABAJO_CELDAS, LIMPIA_DIAS, SUCIO_T as T,
} from "../../content/sucio";

export const HORA_SUCIO = TICKS_PER_DAY / 24;
/** Lado del tramo de galería donde se junta el gas (el bloque de 16 × 16 de los caminos). */
export const TRAMO_GAS = 16;

export type CosaSucio = "chimenea" | "filtro" | "jaula";
const SABER_DE: Readonly<Record<CosaSucio, string>> = { chimenea: "chimenea_alta", filtro: "filtro_arena", jaula: "pajaro_mina" };

/**
 * Orden de la pantalla: poner o quitar una chimenea alta, un filtro o una jaula. `Command` (sim.ts) no es de este tramo:
 * 11j la suma a la unión y la manda con `ordenSucio` (sin ella, la carta de la chimenea y la partida armada bastan).
 */
export type OrdenSucio = { type: "sucio"; act: "poner"; k: CosaSucio; i: number } | { type: "sucio"; act: "quitar"; i: number };
export function ordenSucio(sim: Sim, o: OrdenSucio): void {
  const s = modules.get(sim);
  if (!s) return;
  if (o.act === "poner") s.poner(o.k, o.i);
  else s.quitar(o.i);
}

/** Lo que ve la pantalla (11j): el velo de humo, las obras y el agua sucia. */
export interface SucioVista {
  /** De a dos: barrio, humo 0..100. */
  humo: Int32Array;
  /** De a dos: casilla, hecha (0/1). */
  chimeneas: Int32Array;
  filtros: Int32Array;
  /** De a dos: casilla de la jaula, el pájaro calla (0/1). */
  jaulas: Int32Array;
  /** De a dos: casilla representante de la cuenca, suciedad 0..100. */
  cuencas: Int32Array;
}

interface Cuenca { s: number; q: string; f: number }
const F_TURBIA = 1, F_PECES = 2;
interface Humo { h: number; d40: number; cn: number }
interface Chimenea { i: number; b: number; hecha: number }
interface Gas { g: number; fuera: number }

interface Bloque {
  v: number;
  dados: string[];
  f: [number, number, string][];
  c: [number, number, string, number][];
  h: [number, number, number, number][];
  ch: [number, number, number][];
  fi: number[];
  ja: number[];
  g: [number, number, number][];
  ve: [number, number][];
  card: number;
  cardB: number;
  ped: [number, number][];
  li: number;
  agr: [number, number][];
}

const modules = new WeakMap<Sim, Sucio>();
export function sucioOf(sim: Sim): Sucio | undefined {
  return modules.get(sim);
}

export class Sucio {
  activo = false;
  version = 0;
  readonly dif: IndustriaDificultad;
  readonly dados = new Set<string>();
  /** Fuentes de humo y vertido oídas de 11a: casilla → día hasta el que cuenta y su causa. */
  readonly fuentes = new Map<number, { h: number; c: string }>();
  /** Cuencas con suciedad, por su casilla representante (sobrevive al renumerar las cuencas). */
  readonly cuencas = new Map<number, Cuenca>();
  readonly humo = new Map<number, Humo>();
  chim: Chimenea[] = [];
  filtros: number[] = [];
  jaulas: number[] = [];
  readonly gas = new Map<number, Gas>();
  vetas: { i: number; hasta: number }[] = [];
  card = -1;
  cardB = -1;
  readonly pedida = new Map<number, number>();
  /** Día desde el que el agua de la fuente sale limpia sin cortar (−1: no hay filtro o se ensució). */
  limpia = -1;
  /** Clan → año del último agravio por el río (uno por año). */
  readonly agr = new Map<number, number>();
  private abajo: number[] | null = null;

  constructor(readonly sim: Sim, readonly st: SystemsState, dificultad?: string) {
    this.dif = industriaDe(dificultad);
  }

  private hoy(): number {
    return Math.floor(this.sim.tick / TICKS_PER_DAY);
  }

  // ---------------------------------------------------------------- saber y arranque

  sabe(id: string): boolean {
    return this.dados.has(id) || !!saberOf(this.sim)?.has(id);
  }

  /** Partida armada (testkit.ts): la colonia sabe estos saberes del tramo. Abre el módulo. */
  dar(ids: readonly string[]): void {
    for (const id of ids) if ((SABERES_SUCIO as readonly string[]).includes(id)) this.dados.add(id);
    this.activar();
  }

  /** Abre el módulo: su bloque y sus ganchos (agua, registro de la fase 11). Una sola vez. */
  activar(): void {
    if (this.activo) return;
    this.activo = true;
    const sim = this.sim;
    sim.saveHooks.set(SUCIO_BLOB, () => this.serialize());
    const g = ganchosIndustria(sim);
    g.sucio = { cuenca: (id) => this.sDe(id), barrio: (b) => this.humo.get(b)?.h ?? 0 };
    const aq = aguaOf(sim);
    if (aq) ponerSucioAgua(aq, { bebio: (a, b) => this.bebio(aq, a, b), peces: (b) => this.peces(aq, b) });
    this.version++;
  }

  // ---------------------------------------------------------------- lo que llega de 11a

  /** Un hecho de la fase 11: `coque:humo` en una casilla es una caldera, un horno o una fábrica que arde hoy. */
  oir(e: EventoIndustria): void {
    if (e.k !== "coque:humo" || e.casilla < 0 || e.casilla >= this.sim.map.size) return;
    this.activar();
    if (!this.fuentes.has(e.casilla) && this.fuentes.size >= SUCIO_TOPE * 4) return;
    this.fuentes.set(e.casilla, { h: this.hoy() + HUMO_VIVE_DIAS, c: e.causa || "caldera" });
    this.version++;
  }

  // ---------------------------------------------------------------- barrios y cuencas

  barrio(i: number): number {
    const m = this.sim.map;
    const bh = ganchosIndustria(this.sim).barrios;
    return bh ? bh.barrio(i) : barrioDe(m.xOf(i), m.yOf(i), m.w);
  }
  private sirve(desde: number, i: number): boolean {
    const bh = ganchosIndustria(this.sim).barrios;
    if (bh) return bh.barrio(desde) === bh.barrio(i);
    return servicioLlega(this.barrio(desde), this.barrio(i), this.sim.map.w);
  }
  nombreBarrio(b: number): string {
    return T.nombreBarrio(b);
  }

  /** Suciedad de la cuenca `b` (índice de agua.ts de hoy). */
  sDe(b: number): number {
    const aq = aguaOf(this.sim);
    if (!aq || b < 0 || b >= aq.n) return 0;
    return this.cuencaDe(aq, b)?.s ?? 0;
  }

  /** Lo guardado de la cuenca `b`: por su representante, o (si el agua cambió hoy y todavía no se volvió a anotar) por la casilla guardada. */
  private cuencaDe(aq: Agua, b: number): Cuenca | undefined {
    if (this.cuencas.size === 0) return undefined;
    const c = this.cuencas.get(aq.rep[b]);
    if (c) return c;
    for (const [k, x] of this.cuencas) if (aq.basinOf[k] - 1 === b) return x;
    return undefined;
  }

  /** La cuenca de agua más cercana a `i` en su nivel (hasta VIERTE_RADIO casillas), o −1. */
  cuencaCerca(aq: Agua, i: number): number {
    const m = this.sim.map;
    const x0 = m.xOf(i), y0 = m.yOf(i), z = m.zOf(i);
    let best = -1, bd = 1 << 30;
    for (let dy = -VIERTE_RADIO; dy <= VIERTE_RADIO; dy++) {
      const y = y0 + dy;
      if (y < 0 || y >= m.h) continue;
      for (let dx = -VIERTE_RADIO; dx <= VIERTE_RADIO; dx++) {
        const x = x0 + dx;
        if (x < 0 || x >= m.w) continue;
        const b = aq.basinOf[m.idx(x, y, z)] - 1;
        if (b < 0) continue;
        const d = dx * dx + dy * dy;
        if (d < bd) (bd = d), (best = b);
      }
    }
    return best;
  }

  private filtroPara(i: number): boolean {
    for (const f of this.filtros) if (this.sirve(f, i)) return true;
    return false;
  }

  /** agua.ts: el colono `a` bebió de la cuenca `b`. */
  private bebio(aq: Agua, a: number, b: number): void {
    const c = this.cuencaDe(aq, b);
    if (!c || c.s < SUCIA_ENFERMA) return;
    const ag = this.sim.agents;
    if (ag.tier[a] !== Tier.Detailed) return;
    const filtro = this.filtros.length > 0 && this.filtroPara(ag.pos[a]);
    if (suciedadBebida(c.s, filtro) < SUCIA_ENFERMA) return;
    if (this.sim.stream(SUCIO_STREAM).int(100) >= this.dif.sucioEnfermaPct) return;
    this.st.enfermeria.enfermar?.(ag.nameId[a], "tripa", T.bebioCausa(aq.nombre(b), T.fuente(c.q), filtro));
  }

  /** agua.ts: ¿mueren los peces de `b`? (la mitad por día mientras dure). */
  private peces(aq: Agua, b: number): boolean {
    const c = this.cuencaDe(aq, b);
    if (!c || !(c.f & F_PECES)) return false;
    aq.fish[b] = aq.fish[b] >> 1;
    return true;
  }

  // ---------------------------------------------------------------- la pasada del día

  diaPasa(): void {
    if (!this.activo) return;
    const hoy = this.hoy();
    for (const [i, f] of this.fuentes) if (f.h < hoy) this.fuentes.delete(i);
    this.vetas = this.vetas.filter((v) => v.hasta >= hoy);
    this.chimeneasDia(hoy);
    this.humoDia(hoy);
    this.aguaDia();
    this.gasDia();
    this.limpiaDia(hoy);
    this.version++;
  }

  private humoDia(hoy: number): void {
    const sim = this.sim;
    const n = new Map<number, number>();
    const suma = (i: number) => {
      const b = this.barrio(i);
      n.set(b, (n.get(b) ?? 0) + 1);
    };
    for (const i of this.fuentes.keys()) suma(i);
    for (const v of this.vetas) suma(v.i);
    const ch = new Map<number, number>();
    for (const c of this.chim) if (c.hecha <= hoy) ch.set(c.b, (ch.get(c.b) ?? 0) + 1);
    const viento = Math.max(0, Math.min(3, aireOf(sim)?.vientoHoy() ?? 0));
    const barrios = new Set<number>([...this.humo.keys(), ...n.keys()]);
    for (const b of [...barrios].sort((x, y) => x - y)) {
      const fu = n.get(b) ?? 0, chi = ch.get(b) ?? 0;
      const h = humoBarrio(fu, chi, viento);
      const x = this.humo.get(b) ?? { h: 0, d40: 0, cn: 0 };
      x.h = h;
      x.d40 = h >= HUMO_TOS ? x.d40 + 1 : 0;
      const nb = this.nombreBarrio(b);
      if (!x.cn && h >= HUMO_CIELO_NEGRO) {
        x.cn = 1;
        sim.say(T.cieloNegro(nb, fu));
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "sucio:cielo_negro", x: T.cieloNegro(nb, fu) });
        this.publicar("barrio:cielo_negro", -1, this.casillaDe(b), T.cieloCausa(nb, fu, chi, viento));
      } else if (x.cn && h < CIELO_VUELVE) {
        x.cn = 0;
        sim.say(T.cieloVuelve(nb));
      }
      if (x.h === 0 && x.d40 === 0 && !x.cn) this.humo.delete(b);
      else this.humo.set(b, x);
      if (h >= HUMO_TOS) this.tos(b, h);
      if (x.d40 >= CHIMENEA_PIDE_DIAS) this.pedirChimenea(b, x, hoy);
    }
  }

  /** Una casilla del barrio (una fuente suya, si hay) para los hechos. */
  private casillaDe(b: number): number {
    for (const i of this.fuentes.keys()) if (this.barrio(i) === b) return i;
    return -1;
  }

  /** El pulmón negro: quien vive en un barrio con humo tose (el % de la dificultad es por estación; a la mitad bajo el cielo negro). */
  private tos(b: number, h: number): void {
    const sim = this.sim;
    const enfermar = this.st.enfermeria.enfermar;
    if (!enfermar) return;
    const ag = sim.agents;
    ag.tierLists();
    const pct = h >= HUMO_CIELO_NEGRO ? this.dif.humoTosPct : this.dif.humoTosPct >> 1;
    if (pct <= 0) return;
    const causa = T.tosCausa(this.nombreBarrio(b), h);
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead || this.barrio(ag.pos[a]) !== b) continue;
      if (sim.stream(SUCIO_STREAM).int(100 * DAYS_PER_SEASON) >= pct * 100) continue;
      enfermar(ag.nameId[a], "tos", causa);
    }
  }

  // ---------------------------------------------------------------- chimenea alta

  private pedirChimenea(b: number, x: Humo, hoy: number): void {
    if (!this.sabe("chimenea_alta") || this.card >= 0) return;
    if (this.chim.some((c) => c.b === b)) return;
    const p = this.pedida.get(b);
    if (p !== undefined && hoy - p < CHIMENEA_REPIDE_DIAS) return;
    this.pedida.set(b, hoy);
    const nb = this.nombreBarrio(b);
    this.cardB = b;
    this.card = this.sim.addCard({
      title: T.chimeneaTitulo,
      text: T.chimeneaTexto(nb, x.h, x.d40),
      options: [...T.chimeneaOpciones],
      gravity: "neutra",
      source: "sucio:chimenea",
      cause: T.chimeneaCausa(nb, x.d40),
      auto: 1,
      lugar: this.casillaDe(b) >= 0 ? this.casillaDe(b) : undefined,
    });
  }

  onChoose(card: number, option: number): void {
    if (card !== this.card) return;
    const b = this.cardB;
    this.card = -1;
    this.cardB = -1;
    if (option !== 0) return;
    const i = this.casillaDe(b);
    if (i < 0) return;
    this.poner("chimenea", i);
  }

  private chimeneasDia(hoy: number): void {
    for (const c of this.chim) {
      if (c.hecha !== hoy) continue;
      const nb = this.nombreBarrio(c.b);
      this.sim.say(T.chimeneaHecha(nb));
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, s: "sucio:chimenea", x: T.chimeneaHecha(nb) });
    }
  }

  /** Poner una chimenea alta, un filtro de arena o la jaula del pájaro en `i` (pide su saber). Devuelve si se puso. */
  poner(k: CosaSucio, i: number): boolean {
    const sim = this.sim;
    if (i < 0 || i >= sim.map.size) return false;
    if (!this.sabe(SABER_DE[k])) return sim.say(T.noSabe(T.nombres[k])), false;
    if (this.chim.length + this.filtros.length + this.jaulas.length >= SUCIO_TOPE * 3) return sim.say(T.tope), false;
    this.activar();
    if (k === "chimenea") {
      if (sim.stock.stone < CHIMENEA_PIEDRA) return sim.say(T.chimeneaSinPiedra(CHIMENEA_PIEDRA - sim.stock.stone)), false;
      sim.stock.stone -= CHIMENEA_PIEDRA;
      const b = this.barrio(i);
      this.chim.push({ i, b, hecha: this.hoy() + CHIMENEA_DIAS });
      sim.say(T.chimeneaEmpieza(this.nombreBarrio(b)));
    } else if (k === "filtro") {
      const aq = aguaOf(sim);
      if (!aq || this.cuencaCerca(aq, i) < 0) return sim.say(T.filtroNoAgua), false;
      if (!this.filtros.includes(i)) this.filtros.push(i);
      sim.say(T.puesto(T.nombres.filtro));
    } else {
      if (sim.map.zOf(i) < 1) return sim.say(T.jaulaArriba), false;
      if (!this.jaulas.includes(i)) this.jaulas.push(i);
      sim.say(T.puesto(T.nombres.jaula));
    }
    this.version++;
    return true;
  }

  quitar(i: number): void {
    this.chim = this.chim.filter((c) => c.i !== i);
    this.filtros = this.filtros.filter((f) => f !== i);
    this.jaulas = this.jaulas.filter((j) => j !== i);
    this.version++;
  }

  // ---------------------------------------------------------------- agua sucia

  private aguaDia(): void {
    const sim = this.sim;
    const aq = aguaOf(sim);
    if (!aq) return;
    aq.ensure();
    // Las cuencas cambian de número (y de representante) cuando cambia el agua: se vuelve a la de hoy por su casilla.
    const viejas = [...this.cuencas];
    this.cuencas.clear();
    for (const [k, c] of viejas) {
      const b = aq.basinOf[k] - 1;
      if (b < 0) continue;
      const r = aq.rep[b];
      const o = this.cuencas.get(r);
      if (!o || o.s < c.s) this.cuencas.set(r, c);
    }
    // Lo que vierte hoy cada cuenca, y quién vierte más (la causa).
    const vierte = new Map<number, { n: number; q: string; max: number }>();
    for (const [i, f] of this.fuentes) {
      const b = this.cuencaCerca(aq, i);
      if (b < 0) continue;
      const n = /f[aá]brica/i.test(f.c) ? VIERTE_FABRICA : VIERTE_FUEGO;
      const r = aq.rep[b];
      const v = vierte.get(r) ?? { n: 0, q: f.c, max: 0 };
      v.n += n;
      if (n > v.max) (v.max = n), (v.q = f.c);
      vierte.set(r, v);
    }
    const reps = new Set<number>([...this.cuencas.keys(), ...vierte.keys()]);
    for (const r of [...reps].sort((x, y) => x - y)) {
      const b = aq.basinOf[r] - 1;
      if (b < 0) continue;
      const kind = aq.kind[b];
      const k = kind === BasinKind.Rio ? "rio" : kind === BasinKind.Acuifero ? "acuifero" : "charca";
      const v = vierte.get(r);
      const c = this.cuencas.get(r) ?? { s: 0, q: v?.q ?? "", f: 0 };
      if (v) c.q = v.q;
      c.s = suciedadDia(c.s, v?.n ?? 0, k);
      const nombre = aq.nombre(b);
      const quien = T.fuente(c.q);
      if (!(c.f & F_TURBIA) && c.s >= SUCIA_ENFERMA) {
        c.f |= F_TURBIA;
        sim.say(T.cuencaSucia(nombre, quien));
        this.publicar("cuenca:sucia", -1, r, T.cuencaSucia(nombre, quien));
      } else if (c.f & F_TURBIA && c.s < SUCIA_ENFERMA) c.f &= ~F_TURBIA;
      if (!(c.f & F_PECES) && c.s >= SUCIA_PECES) {
        c.f |= F_PECES;
        if (aq.fishMax[b] > 0) {
          sim.say(T.pecesMueren(nombre, quien));
          sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "sucio:peces", x: T.pecesMueren(nombre, quien) });
          this.publicar("peces:mueren", -1, r, T.pecesCausa(quien, c.s));
        }
        if (kind === BasinKind.Rio) this.agraviarRioAbajo();
      } else if (c.f & F_PECES && c.s < PECES_VUELVEN) {
        c.f &= ~F_PECES;
        if (aq.fishMax[b] > 0) sim.say(T.pecesVuelven(nombre));
      }
      if (c.s === 0 && c.f === 0) this.cuencas.delete(r);
      else this.cuencas.set(r, c);
    }
  }

  /** Los clanes junto a nuestro río, aguas abajo y a RIO_ABAJO_CELDAS celdas o menos (del mapa del mundo, sin estado). */
  rioAbajo(): number[] {
    if (this.abajo) return this.abajo;
    const wm = worldOf(this.sim);
    const out: number[] = [];
    if (wm) {
      const W = wm.world;
      const yo = wm.y * W.w + wm.x;
      const rio = W.river[yo];
      if (rio >= 0) {
        for (const cl of W.clans) {
          if (wm.gone[cl.id]) continue;
          if (Math.max(Math.abs(cl.x - wm.x), Math.abs(cl.y - wm.y)) > RIO_ABAJO_CELDAS) continue;
          let ok = false;
          for (let dy = -1; dy <= 1 && !ok; dy++)
            for (let dx = -1; dx <= 1 && !ok; dx++) {
              const x = cl.x + dx, y = cl.y + dy;
              if (x < 0 || y < 0 || x >= W.w || y >= W.h) continue;
              const c = y * W.w + x;
              if (W.river[c] === rio && W.elevation[c] < W.elevation[yo]) ok = true;
            }
          if (ok) out.push(cl.id);
        }
      }
    }
    this.abajo = out;
    return out;
  }

  /** Ensuciar el río de un clan que vive aguas abajo es un agravio (uno por año y clan). */
  private agraviarRioAbajo(): void {
    const co = comercioOf(this.sim);
    if (!co) return;
    const anio = Math.floor(this.sim.tick / TICKS_PER_YEAR);
    for (const c of this.rioAbajo()) {
      if (this.agr.get(c) === anio) continue;
      this.agr.set(c, anio);
      co.agraviar(c, "tabu", T.agravio);
    }
  }

  // ---------------------------------------------------------------- gas y pájaro

  tramoDe(i: number): number {
    const m = this.sim.map;
    const bw = Math.ceil(m.w / TRAMO_GAS), bh = Math.ceil(m.h / TRAMO_GAS);
    return m.zOf(i) * bw * bh + Math.floor(m.yOf(i) / TRAMO_GAS) * bw + Math.floor(m.xOf(i) / TRAMO_GAS);
  }

  /** Se cavó una casilla de hulla: suelta gas en su tramo. */
  cavo(i: number, mat: number): void {
    if (!this.activo || mat !== Mat.Hulla || this.sim.map.zOf(i) < 1) return;
    const k = this.tramoDe(i);
    const g = this.gas.get(k) ?? { g: 0, fuera: 0 };
    g.g = Math.min(GAS_TOPE, g.g + GAS_POR_HULLA);
    this.gas.set(k, g);
  }

  private jaulaEn(k: number): number {
    for (const j of this.jaulas) if (this.tramoDe(j) === k) return j;
    return -1;
  }

  private gasDia(): void {
    for (const [k, g] of [...this.gas]) {
      g.g = Math.max(0, g.g - (g.fuera ? GAS_SE_VA_FUERA : GAS_SE_VA));
      if (g.fuera && g.g < GAS_CANTA) {
        g.fuera = 0;
        this.sim.say(T.pajaroCanta);
      }
      if (g.g === 0 && !g.fuera) this.gas.delete(k);
    }
  }

  /** Una vez por hora, solo los tramos con gas alto: el pájaro calla y los mineros salen, o alguien cae. */
  horaPasa(): void {
    if (!this.activo || this.gas.size === 0) return;
    for (const [k, g] of this.gas) {
      if (g.g < GAS_PAJARO) continue;
      const j = this.jaulaEn(k);
      if (j >= 0) {
        if (!g.fuera) {
          g.fuera = 1;
          this.sim.say(T.pajaroCallo);
          this.publicar("pajaro:callo", -1, j, T.pajaroCausa(g.g));
        }
        this.sacarMineros(k);
      } else if (g.g >= GAS_DANA) this.cae(k, g);
    }
  }

  private tilesDe(k: number, f: (t: number) => void): void {
    const m = this.sim.map;
    const bw = Math.ceil(m.w / TRAMO_GAS), bh = Math.ceil(m.h / TRAMO_GAS);
    const z = Math.floor(k / (bw * bh)), r = k % (bw * bh);
    const x0 = (r % bw) * TRAMO_GAS, y0 = Math.floor(r / bw) * TRAMO_GAS;
    for (let y = y0; y < Math.min(m.h, y0 + TRAMO_GAS); y++) for (let x = x0; x < Math.min(m.w, x0 + TRAMO_GAS); x++) f(m.idx(x, y, z));
  }

  /** Los mineros salen: se dejan los trabajos del tramo (las marcas quedan; se retoman cuando el pájaro vuelve a cantar). */
  private sacarMineros(k: number): void {
    const jobs = this.st.jobs;
    this.tilesDe(k, (t) => {
      const id = jobs.jobAt[t];
      if (id >= 0) cancelJob(this.sim, this.st, id);
    });
  }

  /** Sin pájaro: el primero que está en el tramo cae (desmayo en calmo, herida en clásico, grave en desquiciado). */
  private cae(k: number, g: Gas): void {
    const sim = this.sim;
    const ag = sim.agents;
    ag.tierLists();
    let a = -1;
    for (let n = 0; n < ag.n0Count && a < 0; n++) {
      const x = ag.n0[n];
      if (ag.activity[x] !== Activity.Dead && this.tramoDe(ag.pos[x]) === k) a = x;
    }
    if (a < 0) return;
    const p = ag.nameId[a];
    const nombre = sim.names[p] ?? "Alguien";
    const causa = T.gasCausa(g.g);
    const ctx = eventsOf(sim)?.ctx;
    if (this.dif.calderaDano === "leve" || !ctx) sim.say(T.gasDesmayo(nombre));
    else {
      injure(ctx, p, this.dif.calderaDano === "muerte", T.gasOrigen, "golpe");
      sim.say(T.gasCayo(nombre));
    }
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: p, s: "sucio:gas", x: T.gasCayo(nombre) });
    this.publicar("gas:galeria", p, ag.pos[a], causa);
    // Si hay una llama en el tramo, el gas prende la veta: humo por años en su barrio.
    const sa = stoneAgeOf(sim);
    if (sa) {
      for (let h = 0; h < sa.hearthPos.length; h++) {
        if (sa.hearthFuel[h] <= 0 || this.tramoDe(sa.hearthPos[h]) !== k) continue;
        this.vetas.push({ i: sa.hearthPos[h], hasta: this.hoy() + Math.floor((VETA_ARDE_ANIOS * TICKS_PER_YEAR) / TICKS_PER_DAY) });
        sim.say(T.vetaArde);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "sucio:veta", x: T.vetaArde });
        this.publicar("veta:arde", -1, sa.hearthPos[h], T.vetaCausa);
        break;
      }
    }
    g.g = 0;
    g.fuera = 0;
  }

  // ---------------------------------------------------------------- la prueba del Rayo: agua limpia todo un año

  private limpiaDia(hoy: number): void {
    const aq = aguaOf(this.sim);
    if (!aq || this.filtros.length === 0) {
      this.limpia = -1;
      return;
    }
    let ok = true;
    for (const f of this.filtros) {
      const b = this.cuencaCerca(aq, f);
      if (b >= 0 && suciedadBebida(this.sDe(b), true) >= SUCIA_ENFERMA) ok = false;
    }
    if (!ok) this.limpia = -1;
    else if (this.limpia < 0) this.limpia = hoy;
  }

  diasLimpia(): number {
    return this.limpia < 0 ? 0 : this.hoy() - this.limpia;
  }

  pruebaLimpia(): { ok: boolean; linea: string } {
    if (this.filtros.length === 0) return { ok: false, linea: T.limpiaSinFiltro };
    const d = Math.min(LIMPIA_DIAS, this.diasLimpia());
    return { ok: d >= LIMPIA_DIAS, linea: T.limpiaLinea(d) };
  }

  // ---------------------------------------------------------------- hechos y vista

  private publicar(k: HechoIndustria, persona: number, casilla: number, causa: string): void {
    publicarIndustria(this.sim, { k, tick: this.sim.tick, persona, casilla, ciudad: 0, causa });
  }

  foto(): IndustriaFoto {
    return { humo: this.paresHumo() };
  }

  private paresHumo(): Int32Array {
    const out: number[] = [];
    for (const [b, x] of this.humo) if (x.h > 0) out.push(b, x.h);
    return Int32Array.from(out);
  }

  vista(): SucioVista {
    const hoy = this.hoy();
    const aq = aguaOf(this.sim);
    const jaulas: number[] = [];
    for (const j of this.jaulas) jaulas.push(j, this.gas.get(this.tramoDe(j))?.fuera ? 1 : 0);
    const cuencas: number[] = [];
    for (const [r, c] of this.cuencas) if (c.s > 0) cuencas.push(r, c.s);
    return {
      humo: this.paresHumo(),
      chimeneas: Int32Array.from(this.chim.flatMap((c) => [c.i, c.hecha <= hoy ? 1 : 0])),
      filtros: Int32Array.from(this.filtros),
      jaulas: Int32Array.from(jaulas),
      cuencas: aq ? Int32Array.from(cuencas) : new Int32Array(0),
    };
  }

  /** Líneas para la tarjeta de una casilla: el humo de su barrio, la suciedad de su agua y el gas de su galería. */
  tarjeta(i: number): string[] {
    if (!this.activo) return [];
    const out: string[] = [];
    const b = this.barrio(i);
    const h = this.humo.get(b)?.h ?? 0;
    if (h > 0) out.push(T.tarjetaHumo(this.nombreBarrio(b), h));
    const aq = aguaOf(this.sim);
    if (aq) {
      const c = aq.basinOf[i] - 1;
      const s = c >= 0 ? this.sDe(c) : 0;
      if (s > 0) out.push(T.tarjetaAgua(aq.nombre(c), s, this.filtroPara(i)));
    }
    const k = this.tramoDe(i);
    if (this.sim.map.zOf(i) >= 1 && (this.gas.has(k) || this.jaulaEn(k) >= 0)) out.push(T.tarjetaGas(this.gas.get(k)?.g ?? 0, this.jaulaEn(k) >= 0));
    return out;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const o: Bloque = {
      v: INDUSTRIA_FORMAT,
      dados: [...this.dados],
      f: [...this.fuentes].map(([i, f]) => [i, f.h, f.c]),
      c: [...this.cuencas].map(([r, c]) => [r, c.s, c.q, c.f]),
      h: [...this.humo].map(([b, x]) => [b, x.h, x.d40, x.cn]),
      ch: this.chim.map((c) => [c.i, c.b, c.hecha]),
      fi: [...this.filtros],
      ja: [...this.jaulas],
      g: [...this.gas].map(([k, g]) => [k, g.g, g.fuera]),
      ve: this.vetas.map((v) => [v.i, v.hasta]),
      card: this.card,
      cardB: this.cardB,
      ped: [...this.pedida],
      li: this.limpia,
      agr: [...this.agr],
    };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseSucioBlob(buf);
    const n = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : d);
    for (const id of o.dados ?? []) if ((SABERES_SUCIO as readonly string[]).includes(id)) this.dados.add(id);
    for (const [i, h, c] of o.f ?? []) this.fuentes.set(n(i), { h: n(h), c: String(c ?? "") });
    for (const [r, s, q, f] of o.c ?? []) this.cuencas.set(n(r), { s: n(s), q: String(q ?? ""), f: n(f) });
    for (const [b, h, d, c] of o.h ?? []) this.humo.set(n(b), { h: n(h), d40: n(d), cn: n(c) });
    this.chim = (o.ch ?? []).map(([i, b, h]) => ({ i: n(i), b: n(b), hecha: n(h) }));
    this.filtros = (o.fi ?? []).map((x) => n(x));
    this.jaulas = (o.ja ?? []).map((x) => n(x));
    for (const [k, g, f] of o.g ?? []) this.gas.set(n(k), { g: n(g), fuera: n(f) });
    this.vetas = (o.ve ?? []).map(([i, h]) => ({ i: n(i), hasta: n(h) }));
    this.card = n(o.card, -1);
    this.cardB = n(o.cardB, -1);
    for (const [b, d] of o.ped ?? []) this.pedida.set(n(b), n(d));
    this.limpia = n(o.li, -1);
    for (const [c, a] of o.agr ?? []) this.agr.set(n(c), n(a));
  }
}

/** Valida un bloque "sucio" (lanza si está dañado). */
export function parseSucioBlob(buf: ArrayBuffer): Partial<Bloque> {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<Bloque>;
  if (!o || typeof o !== "object" || o.v !== INDUSTRIA_FORMAT) throw new Error("bloque sucio inválido");
  return o;
}

/**
 * Instala el humo y el agua sucia (después de todo lo de la fase 10, en el orden de la fase 11). Sin saber del tramo,
 * hecho oído ni bloque guardado no hace nada: ni bloque, ni flujo, ni ganchos con estado.
 */
export function installSucio(sim: Sim, st: SystemsState, dificultad?: string): Sucio {
  const s = new Sucio(sim, st, dificultad);
  modules.set(sim, s);
  const blob = sim.restoreBlobs?.[SUCIO_BLOB];
  if (blob) {
    s.restore(blob);
    delete sim.restoreBlobs![SUCIO_BLOB];
    s.activar();
  }
  oirIndustria(sim, (e) => s.oir(e));
  ganchosIndustria(sim).pruebas.set("rayo_limpia", () => s.pruebaLimpia());
  const prev = st.digHook;
  st.digHook = (t, a, i, mat) => {
    prev?.(t, a, i, mat);
    s.cavo(i, mat);
  };
  sim.onCommand("choose", (_s, c) => {
    if (c.type === "choose" && s.activo) s.onChoose(c.card, c.option);
  });
  sim.onCommand("sucio", (_s, c) => c.type === "sucio" && ordenSucio(sim, c)); // 11j: la orden de la pantalla
  sim.addSystem({ name: "sucio", period: TICKS_PER_DAY, offset: 31, run: () => s.diaPasa() });
  sim.addSystem({ name: "sucio-hora", period: HORA_SUCIO, offset: 37, run: () => s.horaPasa() });
  return s;
}
