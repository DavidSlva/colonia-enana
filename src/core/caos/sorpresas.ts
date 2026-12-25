/**
 * Las sorpresas que quedaban del apartado D (D4 y D6 de "Un juego desquiciado"; aprobadas por David el 2026-12-25;
 * docs/diseno.md, "Las cadenas entre sistemas", Ficha 19c; decisión "2026-12-25 · El agua que revienta, la gran
 * crecida, la caravana atacada y la pieza que vuelve"). Números por dificultad en src/content/caos-sorpresas.ts
 * (`SORPRESAS[DificultadId]`): calmo avisa y no mata, clásico daña sin muertes en el acto, Desquiciado puede matar en
 * cadena.
 *
 *  - D4a EL AGUA QUE REVIENTA AL CAVAR (`cavo`, por `st.digHook`): una casilla cavada a dos pasos de agua escondida (la
 *    pared de en medio no avisaba: "Detrás hay agua" mira solo lo pegado) puede dejar la roca SUDANDO (la señal: gota
 *    en el mapa, tarjeta, carta "La roca suda" y línea en la barra). A los días, si nadie la tapó con piedra (o la
 *    piedra no alcanzó), revienta: el agua entra por el mecanismo común `AguaObras.reventar` (el mismo para cualquier
 *    agua que reviente, la caverna que se anega incluida) y alcanza a quien esté junto a la pared.
 *  - D4b LA GRAN CRECIDA (`AguaObras.sorpresasHook`): algunos años de crecida (puro: semilla, año y dificultad) la
 *    crecida es la grande: cubre más allá de la vega, baja por la boca a las galerías (el mismo `reventar`) y se lleva
 *    la comida de una despensa de la superficie. La señal es su carta de tres días, con "Sacar a todos".
 *  - D6a LA CARAVANA ATACADA EN NUESTRO CAMINO (`WorldModule.llegaHook`): una fiera suelta en la superficie cuando viene
 *    gente por el camino. La señal es la fiera y su carta ("Salir a esperarlos"); si nadie sale, ataca a los que vienen
 *    y su clan nos guarda el agravio "paso" ("no cuidamos el paso"), que pesa en las ganas de guerra.
 *  - D6b LA PIEZA VENDIDA QUE VUELVE (`Comercio.piezaDadaHook`, `Exterior.huesteHook` y `saquear` envueltos): lo que
 *    hicieron los nuestros y salió en un trato se recuerda; si su clan viene en hueste, se sabe con el aviso (la señal)
 *    y en el choque la pieza hiere a uno de los nuestros. A veces queda en el campo y vuelve a casa.
 *
 * Estado perezoso: nada se guarda ni se pide azar hasta el primer uso (bloque "caos-sorpresas", JSON, FORMAT 1; flujos
 * "caos-agua" y "caos-comercio"). Sin sus disparadores (agua a dos pasos de lo cavado, año de la grande, fiera con
 * visita, pieza nuestra vendida), la partida es la de antes. Costo: el dig mira 4 casillas; lo demás, una vez por hora
 * o por día sobre listas chicas.
 */
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { Tile, TILE_INFO } from "../map";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import type { Rng } from "../rng";
import type { SystemsState } from "../systems/state";
import { aguaOf } from "../systems/agua";
import { Riesgo, type AguaObras } from "../systems/agua-obras";
import { vistaOf, OBJ_ESTANTES, OBJ_VASIJAS } from "../systems/vista";
import { stoneAgeOf } from "../systems/stoneage";
import { SPECIES, NO_SPECIES } from "../systems/fauna";
import { FAUNA_GROWN_TICKS } from "../systems/tuning";
import { eventsOf } from "../events";
import { injure } from "../events/effects";
import { worldOf, type Visitor } from "../world";
import { comercioOf, type PiezaBien } from "../comercio";
import { exteriorOf, type Hueste } from "../exterior";
import { elaboracionOf } from "../elaboracion";
import { Geology } from "../world/site";
import { dificultadDeSim } from "../enfermeria/muerte";
import { Cat } from "../../content/comercio";
import { FORMAS, MATERIALES } from "../../content/formas";
import type { DificultadId } from "../../content/dificultad";
import { SORPRESAS, SORPRESA_TEXTO as T, REVENTON_R, TAPAR_PIEDRA, VENDIDAS_MAX, type SorpresaDif } from "../../content/caos-sorpresas";

export const SORPRESAS_BLOB = "caos-sorpresas";
const H = T.hilo;
const FORMAT = 1;
const HORA = TICKS_PER_DAY / 24;
const HORA_OFFSET = 41;
const DIA_OFFSET = 733;
const COMBATE = 5;
const ADULTO = 12;

/** La roca que suda: pared, agua detrás, casilla cavada, quién, cuándo, carta, respuesta (−1, 0 tapar, 1 dejar), opciones. */
export interface Suda {
  w: number;
  s: number;
  d: number;
  p: number;
  t0: number;
  t1: number;
  card: number;
  r: number;
  o: number[];
  /** 1 = la piedra se pagó. */
  pg: number;
  ag: string;
}
/** La gran crecida avisada: carta, respuesta, cuándo y lo que baja por la boca [casilla, fuente] (después de cubrir). */
export interface Gran {
  card: number;
  r: number;
  t0: number;
  baja: number[];
  por: string[];
}
/** La fiera junto al camino: carta, respuesta, cuándo, la visita esperada, la escolta y la fiera (nombre). */
export interface Ronda {
  card: number;
  r: number;
  t0: number;
  v: number;
  esc: number;
  fiera: string;
}
/** Una pieza nuestra que salió: [clan, forma, material, grado, autor, tick de la pieza, año, tick de la venta (el hilo)]. */
type Vendida = [number, number, number, number, number, number, number, number];
/** La pieza que viene en una hueste: [hueste, …Vendida]. */
type EnHueste = [number, ...Vendida];

interface Blob {
  f: number;
  su: Suda | null;
  ul: number;
  gr: Gran | null;
  ro: Ronda | null;
  vd: Vendida[];
  ph: EnHueste[];
}

export function parseSorpresasBlob(buf: ArrayBuffer): Blob | null {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Blob;
  if (d.f !== FORMAT) return null;
  const ints = (v: unknown) => Array.isArray(v) && v.every((x) => Number.isInteger(x));
  if (!Number.isInteger(d.ul) || !Array.isArray(d.vd) || !d.vd.every((x) => ints(x) && x.length === 8) || !Array.isArray(d.ph) || !d.ph.every((x) => ints(x) && x.length === 9))
    throw new Error("caos-sorpresas: bloque dañado");
  return d;
}

const modules = new WeakMap<Sim, Sorpresas>();
/** Las sorpresas de una Sim (undefined sin las cadenas del caos). */
export function sorpresasOf(sim: Sim): Sorpresas | undefined {
  return modules.get(sim);
}

const primer = (sim: Sim, p: number) => (p >= 0 ? (sim.names[p] ?? "Alguien") : "Alguien").split(" ")[0];
const idiv = (a: number, b: number) => Math.trunc(a / b);

export class Sorpresas {
  su: Suda | null = null;
  /** Tick de la última roca que sudó. */
  ul = -1_000_000_000;
  gr: Gran | null = null;
  ro: Ronda | null = null;
  vd: Vendida[] = [];
  ph: EnHueste[] = [];
  activa = false;
  difId: () => DificultadId;
  /** Para las pruebas: cambia los números. */
  difHook: ((d: SorpresaDif) => SorpresaDif) | null = null;
  private rngs = new Map<string, Rng>();

  constructor(
    readonly sim: Sim,
    readonly st: SystemsState,
  ) {
    this.difId = () => dificultadDeSim(sim).id;
  }

  dif(): SorpresaDif {
    const d = SORPRESAS[this.difId()] ?? SORPRESAS.clasico;
    return this.difHook ? this.difHook(d) : d;
  }

  private rng(name: "caos-agua" | "caos-comercio"): Rng {
    let r = this.rngs.get(name);
    if (!r) {
      r = this.sim.stream(name);
      this.rngs.set(name, r);
    }
    return r;
  }

  activar(): void {
    if (this.activa) return;
    this.activa = true;
    this.sim.saveHooks.set(SORPRESAS_BLOB, () => this.serialize());
  }

  private obras(): AguaObras | undefined {
    return aguaOf(this.sim)?.obras;
  }
  private ctx() {
    return eventsOf(this.sim)?.ctx;
  }
  private plane(): number {
    return this.sim.map.w * this.sim.map.h;
  }
  private z(i: number): number {
    return Math.floor(i / this.plane());
  }
  private cheb(i: number, j: number): number {
    const m = this.sim.map;
    if (this.z(i) !== this.z(j)) return 1e9;
    return Math.max(Math.abs(m.xOf(i) - m.xOf(j)), Math.abs(m.yOf(i) - m.yOf(j)));
  }
  /** Colonos N0 vivos (agentes), en orden. */
  private vivos(): number[] {
    const ag = this.sim.agents;
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) out.push(a);
    return out;
  }
  /** Un hecho de un hilo (ver `SORPRESA_TEXTO.hilo`): `n` es el tick en que se abrió. */
  private hilo(abre: number, s: string, i: 1 | 2 | 3, x: string, mito: string, a = -1, b = -1): void {
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i, s, n: abre, x, s2: mito, ...(a >= 0 ? { a } : {}), ...(b >= 0 ? { b } : {}) });
  }

  private quitarCarta(id: number): void {
    if (id >= 0) this.sim.cards = this.sim.cards.filter((c) => c.id !== id);
  }
  /** Hiere o mata (`mataPct`, solo con el gancho de matar) a la persona del agente `a`. Devuelve 2 muerto, 1 grave, 0 leve. */
  private golpe(a: number, r: Rng, gravePct: number, mataPct: number, origen: string, porque: string, clase: "golpe" | "mordida" | "corte"): number {
    const ctx = this.ctx();
    if (!ctx) return 0;
    const p = this.sim.agents.nameId[a];
    if (mataPct > 0 && ctx.hooks.kill && r.int(100) < mataPct) {
      ctx.hooks.kill(a, "un accidente", porque);
      return 2;
    }
    const grave = gravePct > 0 && r.int(100) < gravePct;
    injure(ctx, p, grave, origen, clase);
    return grave ? 1 : 0;
  }

  private anio(): number {
    return Math.floor(this.sim.tick / TICKS_PER_YEAR) + 1;
  }

  // ================================================================ D4a: el agua que revienta al cavar

  /** Agua escondida a dos pasos de la casilla cavada `i`: [pared, agua] o null. */
  aguaEscondida(i: number): [number, number] | null {
    const sim = this.sim;
    const m = sim.map;
    const aq = aguaOf(sim);
    if (!aq) return null;
    const x = m.xOf(i), y = m.yOf(i), z = this.z(i);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (!m.inBounds(x + 2 * dx, y + 2 * dy, z)) continue;
      const w = m.idx(x + dx, y + dy, z);
      const j = m.idx(x + 2 * dx, y + 2 * dy, z);
      const tw = TILE_INFO[m.tiles[w]];
      if (!tw.solid || tw.digTime <= 0 || m.tiles[j] !== Tile.Water) continue;
      const b = aq.basinAt(j);
      if (b < 0 || aq.dry[b]) continue;
      return [w, j];
    }
    return null;
  }

  /** Se cavó la casilla `i` (digHook): con agua escondida a dos pasos, la roca puede empezar a sudar. */
  cavo(a: number, i: number): void {
    const d = this.dif();
    if (d.sudaPct <= 0 || this.su || i < this.plane()) return;
    const sim = this.sim;
    if (sim.tick - this.ul < d.sudaCadaDias * TICKS_PER_DAY) return;
    const ob = this.obras();
    if (!ob || ob.riesgo(i) !== Riesgo.Nada) return;
    const hw = this.aguaEscondida(i);
    if (!hw) return;
    // La caliza deja pasar el agua: la mitad más.
    const pct = sim.site.geology === Geology.Caliza ? idiv(d.sudaPct * 3, 2) : d.sudaPct;
    if (this.rng("caos-agua").int(100) >= pct) return;
    this.empezarSuda(a, i, hw[0], hw[1]);
  }

  /** La roca empieza a sudar (también para las pruebas). */
  empezarSuda(a: number, dug: number, w: number, s: number): void {
    const sim = this.sim;
    const d = this.dif();
    this.activar();
    const aq = aguaOf(sim)!;
    const b = aq.basinAt(s);
    const ag = b >= 0 ? aq.nombre(b) : "agua";
    const p = a >= 0 && a < sim.agents.count ? sim.agents.nameId[a] : -1;
    const quien = primer(sim, p);
    const nivel = this.z(w);
    const tapar = sim.stock.stone >= TAPAR_PIEDRA;
    const o = tapar ? [0, 1] : [1];
    const por = this.porSuda(quien, ag);
    const card = sim.addCard({
      title: T.suda.titulo,
      text: T.suda.texto(quien, nivel, ag, tapar),
      options: o.map((k) => (k === 0 ? T.suda.tapar : T.suda.dejar)),
      auto: 0,
      gravity: "amenaza",
      cause: por.join(" "),
      porque: por,
      ...(p >= 0 ? { personId: p } : {}),
      source: "caos:suda",
      lugar: w,
    });
    this.su = { w, s, d: dug, p, t0: sim.tick, t1: sim.tick + Math.max(1, d.sudaDias) * TICKS_PER_DAY, card, r: -1, o, pg: 0, ag };
    this.ul = sim.tick;
    sim.say(T.suda.barra(nivel));
    this.hilo(sim.tick, "caos:suda", 2, `${T.suda.cronica(quien, nivel)} ${por[0]}`, H.suda.mito(quien), p);
    this.obras()!.version++;
  }

  private porSuda(quien: string, ag: string): string[] {
    const g = this.sim.site.geology;
    const geo = g === Geology.Caliza ? "caliza" : g === Geology.Sedimentaria ? "sedimentaria" : "";
    return [T.suda.causaCavo(quien, ag), ...(geo ? [T.suda.causaGeo(geo)] : []), T.suda.causaSenal];
  }

  /** Paga la piedra de tapar (si hay). */
  private pagar(su: Suda): boolean {
    if (su.pg) return true;
    if (this.sim.stock.stone < TAPAR_PIEDRA) return false;
    this.sim.stock.stone -= TAPAR_PIEDRA;
    su.pg = 1;
    return true;
  }

  /** Llegó el día de la roca que suda: aguanta o revienta. */
  private resolverSuda(): void {
    const su = this.su!;
    const sim = this.sim;
    const d = this.dif();
    const r = this.rng("caos-agua");
    this.su = null;
    this.quitarCarta(su.card);
    let resp = su.r;
    if (resp < 0) resp = su.o[0]; // sin respuesta, la primera (la prudente si había piedra)
    const nivel = this.z(su.w);
    const pago = resp === 0 && this.pagar(su);
    if (pago && r.int(100) < d.aguantaPct) {
      sim.say(T.suda.aguanto(nivel));
      this.hilo(su.t0, "caos:suda:cierra", 1, `${T.suda.aguanto(nivel)} ${H.suda.aguanto}`, H.suda.mito(primer(sim, su.p)), su.p);
      this.obras()!.version++;
      return;
    }
    const ob = this.obras();
    if (!ob || sim.map.tiles[su.s] !== Tile.Water) return this.hilo(su.t0, "caos:suda:cierra", 1, H.suda.seco, H.suda.mito(primer(sim, su.p)), su.p); // el agua ya no estaba
    const dias = Math.max(1, idiv(sim.tick - su.t0, TICKS_PER_DAY));
    const por = [T.reventon.hace(dias, nivel), ...this.porSuda(primer(sim, su.p), su.ag).slice(0, -1), pago ? T.suda.noAlcanzo : resp === 0 ? T.suda.sinPiedra : T.suda.noTapada];
    if (d.reventonPorHora <= 0) {
      ob.reventar(su.w, su.s, { porHora: 0, max: d.reventonMax, titulo: T.reventon.tituloGotea, texto: T.reventon.textoGotea(nivel), causa: por.join(" "), porque: por });
      sim.say(T.reventon.textoGotea(nivel));
      this.hilo(su.t0, "caos:suda:cierra", 1, `${T.reventon.cronica(nivel, "")} ${por.slice(1).join(" ")} ${H.suda.gotea(d.reventonMax)}`, H.suda.mito(primer(sim, su.p)), su.p);
      return;
    }
    // Quien está junto a la pared: el agua lo arrastra (cada uno por separado: en Desquiciado, la muerte en cadena).
    const heridos: string[] = [];
    const muertos: number[] = [];
    const estaban: string[] = [];
    if (d.reventonGravePct >= 0)
      for (const a of this.vivos()) {
        if (this.cheb(sim.agents.pos[a], su.w) > REVENTON_R) continue;
        const p = sim.agents.nameId[a];
        estaban.push(primer(sim, p));
        const g = this.golpe(a, r, d.reventonGravePct, d.reventonMataPct, T.reventon.heridoOrigen, T.reventon.ahogadoPorque(nivel), "golpe");
        if (g === 2) {
          muertos.push(p);
          heridos.push(T.reventon.ahogado(primer(sim, p)));
        } else heridos.push(T.reventon.herido(primer(sim, p), g === 1));
      }
    const porque = [...por, ...heridos];
    ob.reventar(su.w, su.s, {
      porHora: d.reventonPorHora,
      max: d.reventonMax,
      titulo: T.reventon.titulo,
      texto: T.reventon.texto(nivel, heridos.join(" ")),
      causa: por.join(" "),
      porque,
      gravity: muertos.length ? "mala" : "amenaza",
      ...(su.p >= 0 ? { personId: su.p } : {}),
    });
    const lm = T.lista(muertos.map((p) => primer(sim, p)));
    sim.say(T.reventon.cronica(nivel, lm));
    this.hilo(
      su.t0,
      "caos:suda:cierra",
      muertos.length ? 3 : 2,
      `${T.reventon.cronica(nivel, lm)} ${por.slice(1).join(" ")} ${H.estaban(estaban)} ${heridos.join(" ")} ${H.suda.revento(d.reventonMax)}`.replace(/ +/g, " "),
      H.suda.mito(primer(sim, su.p)),
      muertos[0] ?? su.p,
      muertos[1] ?? -1,
    );
    const ev = eventsOf(sim);
    if (ev) ev.ctx.st.lastBad = sim.tick;
  }

  // ================================================================ D4b: la gran crecida

  /** ¿Es la grande la crecida del año? Puro (semilla, año, dificultad): no gasta azar. */
  granDe(year: number): boolean {
    const pct = this.dif().granPct;
    if (pct <= 0) return false;
    const h = (Math.imul((this.sim.seed | 0) + 31, 0x27d4eb2d) ^ Math.imul(year + 977, 0x165667b1)) >>> 0;
    return (h >>> 9) % 100 < pct;
  }

  /** La escalera de la boca pegada a lo que cubrirá el agua: [casilla de galería abajo, casilla de agua arriba] o []. */
  private boca(tiles: readonly number[]): number[] {
    const m = this.sim.map;
    const plane = this.plane();
    const set = new Set(tiles);
    for (const t of tiles) {
      const x = m.xOf(t), y = m.yOf(t);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (!m.inBounds(x + dx, y + dy, 0)) continue;
        const s = m.idx(x + dx, y + dy, 0);
        if (set.has(s) || m.tiles[s] !== Tile.Stair || s + plane >= m.size) continue;
        const b = s + plane;
        const bx = m.xOf(b), by = m.yOf(b);
        for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          if (!m.inBounds(bx + ex, by + ey, 1)) continue;
          const g = m.idx(bx + ex, by + ey, 1);
          if (m.tiles[g] === Tile.Open) return [g, t];
        }
      }
    }
    return [];
  }

  granAviso(tiles: readonly number[], dias: number): void {
    const sim = this.sim;
    const d = this.dif();
    this.activar();
    const boca = d.granBajaMax > 0 && this.boca(tiles).length > 0;
    const por = [T.gran.causaLluvia, T.gran.causaEstacion, ...(boca ? [T.gran.causaBoca] : [])];
    const card = sim.addCard({
      title: T.gran.titulo,
      text: T.gran.texto(dias, tiles.length, boca),
      options: [T.gran.sacar, T.gran.seguir],
      auto: 0,
      gravity: "amenaza",
      cause: por.join(" "),
      porque: por,
      source: "caos:gran",
      lugar: tiles[0],
    });
    this.gr = { card, r: -1, t0: sim.tick, baja: [], por };
    sim.say(T.gran.titulo + ".");
    this.hilo(sim.tick, "caos:gran", 2, `${T.gran.titulo}. ${por.join(" ")}`, H.gran.mito(this.anio()));
  }

  granLlega(tiles: readonly number[]): void {
    const sim = this.sim;
    const d = this.dif();
    this.activar();
    const gr = this.gr ?? { card: -1, r: -1, t0: sim.tick, baja: [], por: [T.gran.causaLluvia, T.gran.causaEstacion] };
    this.gr = gr;
    this.quitarCarta(gr.card);
    gr.card = -1;
    const resp = gr.r < 0 ? 0 : gr.r;
    const set = new Set(tiles);
    const heridos: string[] = [];
    const muertos: number[] = [];
    const estaban: string[] = [];
    if (resp === 1 && d.granGravePct >= 0) {
      const r = this.rng("caos-agua");
      for (const a of this.vivos()) {
        if (!set.has(sim.agents.pos[a])) continue;
        const p = sim.agents.nameId[a];
        estaban.push(primer(sim, p));
        const dormia = sim.agents.activity[a] === Activity.Sleeping;
        const g = this.golpe(a, r, d.granGravePct, dormia ? d.granMataPct * 2 : d.granMataPct, T.gran.heridoOrigen, T.gran.ahogadoPorque(dormia), "golpe");
        if (g === 2) {
          muertos.push(p);
          heridos.push(T.gran.ahogado(primer(sim, p)));
        } else heridos.push(T.gran.herido(primer(sim, p), g === 1));
      }
    }
    // La despensa de la superficie que nadie subió.
    let comida = 0;
    if (resp === 1 && d.granComidaPct > 0) {
      const vi = vistaOf(sim);
      if (vi && vi.objs.some((o) => (o.t === OBJ_ESTANTES || o.t === OBJ_VASIJAS) && set.has(o.pos))) {
        const raw = Math.max(0, Math.floor(sim.stock.food - (stoneAgeOf(sim)?.cooked ?? 0)));
        comida = idiv(raw * d.granComidaPct, 100);
        sim.stock.food = Math.max(0, sim.stock.food - comida);
      }
    }
    const baja = d.granBajaMax > 0 ? this.boca(tiles) : [];
    gr.baja = baja;
    const por = [...gr.por, resp === 1 ? T.gran.noSacaron : T.gran.sacaron, ...(baja.length ? [T.gran.abajoCausa] : []), ...heridos];
    const lm = T.lista(muertos.map((p) => primer(sim, p)));
    sim.addCard({
      title: T.gran.llegaTitulo,
      text: T.gran.llegaTexto(tiles.length, baja.length > 0, comida, heridos.join(" ")),
      options: [],
      gravity: muertos.length ? "mala" : "amenaza",
      cause: por.join(" "),
      porque: por,
      source: "caos:gran",
      lugar: tiles[0],
    });
    sim.say(T.gran.barra(tiles.length));
    this.hilo(
      gr.t0,
      "caos:gran:cierra",
      muertos.length ? 3 : 2,
      `${T.gran.cronica(lm)} ${por.join(" ")} ${resp === 1 && estaban.length ? H.estaban(estaban) : ""} ${H.gran.perdido(tiles.length, comida)} ${H.gran.cierra}`.replace(/ +/g, " "),
      H.gran.mito(this.anio()),
      muertos[0] ?? -1,
      muertos[1] ?? -1,
    );
    if (!baja.length) this.gr = null;
  }

  /** Una hora después de cubrir: el agua baja por la boca (el mecanismo común). */
  private granBaja(): void {
    const gr = this.gr!;
    const d = this.dif();
    const [pos, src] = gr.baja;
    this.gr = null;
    const ob = this.obras();
    if (!ob || this.sim.map.tiles[src] !== Tile.Water) return;
    const por = [...gr.por, T.gran.abajoCausa];
    ob.reventar(pos, src, { porHora: Math.max(1, d.granBajaPorHora), max: d.granBajaMax, fija: true, titulo: T.gran.llegaTitulo, texto: T.gran.abajoCausa, causa: por.join(" "), porque: por });
  }

  // ================================================================ D6a: la caravana atacada en nuestro camino

  /** Una fiera crecida suelta en la superficie (ranura) o −1. */
  fieraSuelta(): number {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return -1;
    const f = sa.fauna;
    const plane = this.plane();
    for (let k = 0; k < f.cap; k++) {
      const sp = f.species[k];
      if (sp === NO_SPECIES || sp >= SPECIES.length) continue;
      const def = SPECIES[sp];
      if (!def.dangerous || def.cave || f.pos[k] >= plane || this.sim.tick - f.born[k] < FAUNA_GROWN_TICKS) continue;
      return k;
    }
    return -1;
  }

  private nombreFiera(k: number): string {
    const sp = stoneAgeOf(this.sim)!.fauna.species[k];
    return `un ${SPECIES[sp].name.toLowerCase()}`;
  }

  /** El adulto que mejor pelea (la escolta, el que recibe el golpe de la pieza), menos `menos`; −1 si nadie. */
  private peleador(menos: number[] = []): number {
    const sim = this.sim;
    const pp = sim.people as unknown as { ageOf?(p: number): number; skillLevel?(p: number, s: number): number } | null;
    let best = -1;
    let bv = -1;
    for (const a of this.vivos()) {
      const p = sim.agents.nameId[a];
      if (menos.includes(p) || (pp?.ageOf?.(p) ?? 20) < ADULTO) continue;
      const v = pp?.skillLevel?.(p, COMBATE) ?? 0;
      if (v > bv) (bv = v), (best = a);
    }
    return best;
  }

  dia(): void {
    const d = this.dif();
    const sim = this.sim;
    // D6a: la visita esperada no llegó (otro plan del mundo): el hilo se cierra sin daño.
    if (this.ro && sim.tick > this.ro.v + 2 * TICKS_PER_DAY) {
      const ro = this.ro;
      this.ro = null;
      this.quitarCarta(ro.card);
      this.hilo(ro.t0, "caos:caravana:cierra", 1, H.caravana.noLlegaron, H.caravana.mito(H.caravana.delCamino));
    }
    // D6a: viene gente y hay una fiera suelta.
    if (!this.ro && d.caravanaAviso > 0) {
      const wm = worldOf(sim);
      if (wm && wm.nextVisit > sim.tick) {
        const dias = Math.ceil((wm.nextVisit - sim.tick) / TICKS_PER_DAY);
        if (dias <= d.caravanaAviso) {
          const k = this.fieraSuelta();
          if (k >= 0) this.empezarRonda(k, wm.nextVisit, dias);
        }
      }
    }
    // D6b: la hueste avisada trae una pieza nuestra.
    const ex = exteriorOf(sim);
    if (ex && this.vd.length) {
      for (const q of ex.huestes) {
        if (q.aviso < 0 || q.e >= 3 || this.ph.some((e) => e[0] === q.h)) continue;
        let v: Vendida | undefined;
        for (let k = this.vd.length - 1; k >= 0 && !v; k--) if (this.vd[k][0] === q.c) v = this.vd[k];
        if (v) this.senalPieza(q, v);
      }
    }
    if (this.ph.length && ex) {
      for (const e of this.ph)
        if (!ex.huestes.some((q) => q.h === e[0] && q.e < 4)) {
          const clan = worldOf(sim)?.world.clans[e[1]]?.name ?? "otros";
          const pieza = this.nombrePieza(e[2], e[3]);
          this.hilo(e[8], "caos:pieza:cierra", 1, `${H.pieza.seFueron(clan, pieza)} ${H.pieza.queda(clan)}`, H.pieza.mito(pieza, primer(sim, e[5])), e[5]);
        }
      this.ph = this.ph.filter((e) => ex.huestes.some((q) => q.h === e[0] && q.e < 4));
    }
  }

  empezarRonda(k: number, visita: number, dias: number): void {
    const sim = this.sim;
    this.activar();
    const fiera = this.nombreFiera(k);
    const por = [T.caravana.causaFiera(fiera), T.caravana.causaVienen];
    const card = sim.addCard({
      title: T.caravana.titulo,
      text: T.caravana.texto(fiera, dias),
      options: [T.caravana.salir, T.caravana.solos],
      auto: 0,
      gravity: "amenaza",
      cause: por.join(" "),
      porque: por,
      source: "caos:caravana",
      lugar: stoneAgeOf(sim)!.fauna.pos[k],
    });
    this.ro = { card, r: -1, t0: sim.tick, v: visita, esc: -1, fiera };
    sim.say(T.caravana.barra(fiera));
    this.hilo(sim.tick, "caos:caravana", 2, `${T.caravana.barra(fiera)} ${por.join(" ")}`, H.caravana.mito(H.caravana.delCamino));
  }

  /** Llegó una visita (WorldModule.llegaHook). */
  llega(v: Visitor): void {
    const ro = this.ro;
    if (!ro) return;
    const sim = this.sim;
    const d = this.dif();
    this.ro = null;
    this.quitarCarta(ro.card);
    const wm = worldOf(sim);
    const clan = wm?.world.clans[v.c]?.name ?? "visitantes";
    const mito = H.caravana.mito(clan);
    if (this.fieraSuelta() < 0) return this.hilo(ro.t0, "caos:caravana:cierra", 1, H.caravana.sinFiera(clan), mito); // llegaron sin verla
    const r = this.rng("caos-comercio");
    const resp = ro.r < 0 ? 0 : ro.r;
    const dias = Math.max(1, idiv(sim.tick - ro.t0, TICKS_PER_DAY));
    if (resp === 0) {
      let a = ro.esc >= 0 ? this.agente(ro.esc) : -1;
      if (a < 0) a = this.peleador();
      if (a >= 0) {
        const p = sim.agents.nameId[a];
        const n = primer(sim, p);
        if (d.escoltaPct > 0 && r.int(100) < d.escoltaPct) {
          const g = this.golpe(a, r, d.escoltaGravePct, d.escoltaMataPct, T.caravana.escoltaOrigen, T.caravana.escoltaPorque(clan), "mordida");
          const por = [T.caravana.hace(dias, ro.fiera), T.caravana.escoltaPorque(clan)];
          sim.addCard({ title: T.caravana.escoltaTitulo(n), text: T.caravana.escoltaTexto(n, clan, g === 1, g === 2), options: [], gravity: g === 2 ? "mala" : "neutra", cause: por.join(" "), porque: por, personId: p, source: "caos:caravana" });
          sim.say(T.caravana.escoltaTexto(n, clan, g === 1, g === 2));
          this.hilo(ro.t0, "caos:caravana:cierra", g === 2 ? 3 : 2, `${T.caravana.cronicaEscolta(n, g === 2)} ${por.join(" ")} ${H.caravana.escolta}`, mito, p);
        } else {
          sim.say(T.caravana.escoltaBien(n, clan));
          this.hilo(ro.t0, "caos:caravana:cierra", 1, `${T.caravana.escoltaBien(n, clan)} ${H.caravana.bien}`, mito, p);
        }
        return;
      }
    }
    const danio = d.caravanaDanio;
    if (danio === 2 && v.n > 1) v.n--;
    const co = comercioOf(sim);
    let agr = false;
    if (co && d.caravanaAgravio > 0 && co.agr[v.c]) {
      co.agraviar(v.c, "paso", T.caravana.agravioFrase(danio));
      const l = co.agr[v.c];
      for (let k = l.length - 1; k >= 0; k--)
        if (l[k].k === "paso") {
          l[k].p = d.caravanaAgravio;
          break;
        }
      if (danio === 2) wm?.relate(v.c, -6);
      agr = true;
    }
    const por = [T.caravana.hace(dias, ro.fiera), T.caravana.nadieSalio, ...(agr ? [T.caravana.agravio(clan)] : [])];
    sim.addCard({ title: T.caravana.atacoTitulo(clan), text: T.caravana.atacoTexto(clan, ro.fiera, danio), options: [], gravity: danio ? "mala" : "neutra", cause: por.join(" "), porque: por, source: "caos:caravana" });
    sim.say(T.caravana.atacoTexto(clan, ro.fiera, danio));
    this.hilo(ro.t0, "caos:caravana:cierra", danio === 2 ? 3 : 2, `${T.caravana.cronica(clan, danio)} ${por.join(" ")} ${agr ? H.caravana.agravio(clan) : H.caravana.nada}`, mito);
  }

  private agente(p: number): number {
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.nameId[a] === p && ag.activity[a] !== Activity.Dead) return a;
    return -1;
  }

  // ================================================================ D6b: la pieza vendida que vuelve en la hueste

  /** Salió en un trato una pieza (Comercio.piezaDadaHook): se recuerda si la hicieron los nuestros. */
  piezaDada(c: number, pz: PiezaBien): void {
    if (pz.a < 0 || pz.cat !== Cat.Herramienta) return;
    this.activar();
    this.vd.push([c, pz.f, pz.m, pz.g, pz.a, pz.t, this.anio(), this.sim.tick]);
    const clan = worldOf(this.sim)?.world.clans[c]?.name ?? "otros";
    const pieza = this.nombrePieza(pz.f, pz.m);
    const autor = primer(this.sim, pz.a);
    this.hilo(this.sim.tick, "caos:pieza", 1, H.pieza.salio(pieza, autor, clan), H.pieza.mito(pieza, autor), pz.a);
    if (this.vd.length > VENDIDAS_MAX) this.vd.splice(0, this.vd.length - VENDIDAS_MAX);
  }

  /** "la lanza de obsidiana". */
  nombrePieza(f: number, m: number): string {
    const fd = FORMAS[f];
    const mat = MATERIALES[m]?.nombre;
    return fd ? `${fd.art} ${fd.nombre}${mat ? ` de ${mat}` : ""}` : "una pieza nuestra";
  }

  private senalPieza(q: Hueste, v: Vendida): void {
    const sim = this.sim;
    this.activar();
    this.ph.push([q.h, ...v]);
    const clan = worldOf(sim)?.world.clans[q.c]?.name ?? "otros";
    const pieza = this.nombrePieza(v[1], v[2]);
    const autor = primer(sim, v[4]);
    const por = [T.pieza.causaVenta(pieza, clan, v[6]), T.pieza.causaHueste(clan)];
    sim.addCard({ title: T.pieza.titulo(pieza), text: T.pieza.texto(clan, pieza, autor, v[6]), options: [], gravity: "amenaza", cause: por.join(" "), porque: por, source: "caos:pieza" });
    sim.say(T.pieza.barra(clan, pieza));
    this.hilo(v[7], "caos:pieza:senal", 2, `${T.pieza.barra(clan, pieza)} ${por.join(" ")}`, H.pieza.mito(pieza, autor), v[4]);
  }

  /** Hubo choque con la hueste `q` (negar o saqueo). */
  choque(q: Hueste): void {
    const k = this.ph.findIndex((e) => e[0] === q.h);
    if (k < 0) return;
    const e = this.ph[k];
    this.ph.splice(k, 1);
    const sim = this.sim;
    const d = this.dif();
    const r = this.rng("caos-comercio");
    const clan = worldOf(sim)?.world.clans[q.c]?.name ?? "otros";
    const pieza = this.nombrePieza(e[2], e[3]);
    const autor = primer(sim, e[5]);
    const vuelve = r.int(100) < d.piezaVuelvePct;
    if (vuelve) elaboracionOf(sim)?.nueva(e[2], e[3], e[4], null, e[5], 0, -1);
    const por = [T.pieza.hizo(autor), T.pieza.causaVenta(pieza, clan, e[7]), T.pieza.noLesDimos];
    if (!d.piezaHiere) {
      sim.addCard({ title: T.pieza.hirioTitulo(pieza), text: T.pieza.vista(pieza, vuelve), options: [], gravity: "neutra", cause: por.join(" "), porque: por, source: "caos:pieza" });
      sim.say(T.pieza.vista(pieza, vuelve));
      this.hilo(e[8], "caos:pieza:cierra", 2, `${T.pieza.cronica(pieza, clan, "", false)} ${por.join(" ")} ${vuelve ? H.pieza.vuelve : H.pieza.queda(clan)}`, H.pieza.mito(pieza, autor), e[5]);
      return;
    }
    const a = this.peleador();
    if (a < 0) return;
    const p = sim.agents.nameId[a];
    const n = primer(sim, p);
    const g = this.golpe(a, r, 100, d.piezaMataPct, T.pieza.origen(pieza), T.pieza.mataPorque(pieza, clan), "corte");
    let otro = "";
    if (g === 2) {
      const b = this.peleador([p]);
      if (b >= 0) {
        const ctx = this.ctx();
        const q2 = sim.agents.nameId[b];
        if (ctx) injure(ctx, q2, true, T.pieza.origen(pieza), "corte");
        otro = T.pieza.otro(primer(sim, q2));
      }
    }
    const texto = T.pieza.hirioTexto(pieza, n, g === 2, otro, vuelve);
    sim.addCard({ title: T.pieza.hirioTitulo(pieza), text: texto, options: [], gravity: "mala", cause: por.join(" "), porque: [...por, ...(otro ? [otro] : [])], personId: p, source: "caos:pieza" });
    sim.say(texto);
    this.hilo(e[8], "caos:pieza:cierra", g === 2 ? 3 : 2, `${T.pieza.cronica(pieza, clan, n, g === 2)} ${por.join(" ")} ${otro} ${vuelve ? H.pieza.vuelve : H.pieza.queda(clan)}`.replace(/ +/g, " "), H.pieza.mito(pieza, autor), p, e[5]);
  }

  /** Les dieron lo que pedían: se van con la pieza. */
  dar(q: Hueste): void {
    const k = this.ph.findIndex((e) => e[0] === q.h);
    if (k < 0) return;
    const e = this.ph[k];
    this.ph.splice(k, 1);
    const clan = worldOf(this.sim)?.world.clans[q.c]?.name ?? "otros";
    const pieza = this.nombrePieza(e[2], e[3]);
    this.sim.say(T.pieza.seLaLlevan(clan, pieza));
    this.hilo(e[8], "caos:pieza:cierra", 1, `${H.pieza.seFueron(clan, pieza)} ${H.pieza.queda(clan)}`, H.pieza.mito(pieza, primer(this.sim, e[5])), e[5]);
  }

  // ================================================================ cartas, hora y guardado

  elegir(card: number, option: number): void {
    const sim = this.sim;
    if (this.su && card === this.su.card) {
      const su = this.su;
      su.card = -1;
      su.r = su.o[option] ?? 1;
      if (su.r === 0 && !this.pagar(su)) su.r = 1;
      if (su.r === 0) sim.say(T.suda.tapada);
      return;
    }
    if (this.gr && card === this.gr.card) {
      this.gr.card = -1;
      this.gr.r = option === 1 ? 1 : 0;
      return;
    }
    if (this.ro && card === this.ro.card) {
      const ro = this.ro;
      ro.card = -1;
      ro.r = option === 1 ? 1 : 0;
      if (ro.r === 0) {
        const a = this.peleador();
        if (a >= 0) {
          ro.esc = sim.agents.nameId[a];
          sim.say(T.caravana.sale(primer(sim, ro.esc)));
        }
      }
    }
  }

  hora(): void {
    if (this.su && this.sim.tick >= this.su.t1) this.resolverSuda();
    if (this.gr && this.gr.baja.length && this.gr.card < 0 && this.gr.r >= -1 && this.sim.tick > this.gr.t0) {
      const ob = this.obras();
      if (ob && ob.crecida.state === 2) this.granBaja();
    }
  }

  serialize(): ArrayBuffer {
    const b: Blob = { f: FORMAT, su: this.su, ul: this.ul, gr: this.gr, ro: this.ro, vd: this.vd, ph: this.ph };
    return new TextEncoder().encode(JSON.stringify(b)).buffer as ArrayBuffer;
  }

  restore(d: Blob): void {
    this.su = d.su ? { ...d.su, o: d.su.o.slice() } : null;
    this.ul = d.ul;
    this.gr = d.gr ? { ...d.gr, baja: d.gr.baja.slice(), por: d.gr.por.slice() } : null;
    this.ro = d.ro ? { ...d.ro } : null;
    this.vd = d.vd.map((v) => v.slice() as Vendida);
    this.ph = d.ph.map((v) => v.slice() as EnHueste);
    for (const name of ["caos-agua", "caos-comercio"] as const) if (this.sim.rngs.has(name)) this.rngs.set(name, this.sim.stream(name));
    this.activar();
  }
}

/** Instala las sorpresas (lo llama `installCaos`, al final de `registerSystems`). */
export function installSorpresas(sim: Sim, st: SystemsState): Sorpresas {
  const s = new Sorpresas(sim, st);
  modules.set(sim, s);
  const blob = sim.restoreBlobs?.[SORPRESAS_BLOB];
  if (blob) {
    const d = parseSorpresasBlob(blob);
    if (d) s.restore(d);
    delete sim.restoreBlobs![SORPRESAS_BLOB];
  }
  // D4a: lo que se cava.
  const dig = st.digHook;
  st.digHook = (t, a, i, mat) => {
    dig?.(t, a, i, mat);
    s.cavo(a, i);
  };
  // D4: la gran crecida y la roca que suda en el agua de siempre.
  const ob = aguaOf(sim)?.obras;
  if (ob)
    ob.sorpresasHook = {
      granDe: (y) => s.granDe(y),
      granDist: () => s.dif().granDist,
      granAviso: (t, d) => s.granAviso(t, d),
      granLlega: (t) => s.granLlega(t),
      gotas: (z, add) => {
        if (s.su && Math.floor(s.su.w / (sim.map.w * sim.map.h)) === z) add(s.su.w);
      },
      aviso: (i) => (s.su && s.su.w === i ? T.suda.tarjeta : null),
    };
  // D6a y D6b: las visitas, lo que sale en los tratos y las huestes.
  const wm = worldOf(sim);
  if (wm) wm.llegaHook = (v) => s.llega(v);
  const co = comercioOf(sim);
  if (co) co.piezaDadaHook = (c, pz) => s.piezaDada(c, pz);
  const ex = exteriorOf(sim);
  if (ex) {
    const h = ex.huesteHook;
    if (h)
      ex.huesteHook = {
        gate: (c) => h.gate(c),
        negar: (q) => {
          const r = h.negar(q);
          if (r) s.choque(q);
          return r;
        },
        dar: (q) => {
          h.dar?.(q);
          s.dar(q);
        },
      };
    const saquear = ex.saquear.bind(ex);
    ex.saquear = (q) => {
      const r = saquear(q);
      s.choque(q);
      return r;
    };
  }
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") s.elegir(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "caos-sorpresas", period: HORA, offset: HORA_OFFSET, run: () => s.hora() });
  sim.addSystem({ name: "caos-sorpresas-dia", period: TICKS_PER_DAY, offset: DIA_OFFSET, run: () => s.dia() });
  return s;
}

