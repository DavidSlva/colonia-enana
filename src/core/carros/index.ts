/**
 * Fase 10, tramo 10b: rueda, carro y caminos (docs/diseno.md, "Ficha 10b · Rueda, carro y caminos"; decisión "Fase 10,
 * tramo 10b" en docs/decisiones.md). Números y textos en src/content/carros.ts.
 *
 *  - La piedra de cantera: con la rueda sabida, cada roca picada lejos de la despensa (CANTERA_DIST) deja además una
 *    carga en un montón cercano; solo un vehículo la trae a la despensa (al almacén, `stock.stone`).
 *  - Los vehículos siguen a su enano: el trabajo JOB_CARRO en la casilla del carro lo engancha; al terminarlo, el enano
 *    lleva el carro por un camino que el carro puede pisar (sin escaleras salvo las rampas) hasta el montón y de ahí a la
 *    despensa. El carro va a su paso (`VEL`), a la mitad fuera del camino allanado, y gasta la rueda; si el enano lo
 *    suelta, el carro queda donde estaba.
 *  - Caminos allanados, tablones junto al agua, rampas y vías (trazo en L, marcas 20 a 23 con su trabajo); la carta de
 *    los atascos propone allanar donde los carros esperaron; la vagoneta corre sola por su vía.
 *  - El torno junto a la fosa cuece en la mitad; la rueda rota se arregla y su primera vez deja la rueda rajada.
 *
 * Perezoso (como la crianza): se instala siempre al final de registerSystems pero no guarda bloque, no pone ganchos y
 * no toca nada hasta que la colonia sabe algún saber del tramo (`sim.saber.unlocked`) o una partida armada se lo da
 * (`abrirCarros`). Sin eso, el archivo y `stateHash` son los de antes (carros.test.ts). Sin azar: el flujo "carros"
 * queda reservado. Bloque "carros" (JSON, FORMAT 1).
 *
 * Costo: una pasada por tick solo con vehículos en marcha (≤ tope de vehículos), una cada PLAN ticks y una al día; los
 * caminos de carro con BFS acotado (BUSCA_MAX) solo al enganchar.
 */
import type { Sim } from "../sim";
import { Tile, Mark } from "../map";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import type { SystemsState } from "../systems/state";
import { releaseJob, cancelJob } from "../systems/jobs";
import { refreshSpeed } from "../systems/control";
import { JOB_ALLANAR, JOB_TABLONES, JOB_RAMPA, JOB_VIA, JOB_CARRO, JOB_HACER_CARRO, JOB_ARREGLAR, JOB_COCER } from "../systems/worktypes";
import { PASO_CARROS } from "../systems/work";
import { stoneAgeOf } from "../systems/stoneage";
import { vistaOf, OBJ_ESTANTES, OBJ_FOSA, OBJ_TORNO, OBJ_RUEDA_ROTA } from "../systems/vista";
import { climateOf } from "../systems/clima";
import { FAUNA_GROWN_TICKS } from "../systems/tuning";
import { crianzaOf } from "../criaturas/crianza";
import { HechoTipo } from "../cronica/api";
import { CARROS_BLOB, CARGA, VEHICULOS, topeVehiculos, ganchosEdades, publicarEdad, type Vehiculo, type EdadesFoto, type VehiculoEstado } from "../edades/api";
import { edadesDe } from "../../content/edades";
import * as T from "../../content/carros";
import { CaminoTipo, trazoL, barrioDe, distCantera, junto, caminoDeCarro, BUSCA_MAX } from "./caminos";
import { pathfinderOf } from "../systems";

export { CaminoTipo } from "./caminos";

const FORMAT = 1;
/** Cada cuántos ticks se planea (trabajos, validar trazos). */
const PLAN = 50;
/** Puntos de rueda de un vehículo nuevo (o arreglado). */
const RUEDA_PUNTOS = 10;

/** Orden del jugador (sim.ts: `Command`). */
export type OrdenCarros = { type: "carros"; act: "allanar" | "via" | "rampa" | "quitar"; x0: number; y0: number; x1: number; y1: number; z: number };

/** Fases de un vehículo. */
const enum Fase {
  Quieto = 0,
  AlMonton = 1,
  ADespensa = 2,
  Arreglo = 3,
  /** Vagoneta en su vía: de ida (al extremo lejano) y de vuelta. */
  Ida = 4,
  Vuelta = 5,
}

interface Veh {
  id: number;
  k: Vehiculo;
  i: number;
  rueda: number;
  /** Desgaste acumulado hacia el próximo punto de rueda. */
  d: number;
  /** Agente que lo lleva (−1 nadie). */
  quien: number;
  /** Ranura de `Fauna` del animal que tira (−1 sin animal). */
  tiro: number;
  carga: number;
  /** Trabajo del tramo en curso (−1 ninguno) y su casilla. */
  job: number;
  dest: number;
  fase: Fase;
  /** Paso acumulado (%: con 100 da un paso) y ticks seguidos sin poder avanzar. */
  acc: number;
  trab: number;
  rota: boolean;
  /** Vagoneta: su vía (índice en `vias`), dónde va en ella y cuánto lleva esperando. */
  via: number;
  vi: number;
  esp: number;
}

interface Monton {
  i: number;
  n: number;
  /** Tick desde el que espera carga. */
  desde: number;
  /** Hasta este tick nadie lo va a buscar (no hubo por dónde llegar). */
  bloq: number;
}

interface Via {
  celdas: number[];
  veh: number;
}

interface Propuesta {
  card: number;
  celdas: number[];
}

interface Hacer {
  job: number;
  k: Vehiculo;
}

const F_JUGUETE = 1, F_CUNA = 2, F_CARRO = 4, F_CAMINO = 8, F_RAYOS = 16, F_CARRETILLA = 32, F_VAGONETA = 64, F_TORNO = 128, F_ROTA = 256;

const TIPO_DE_JOB: Record<number, CaminoTipo> = { [JOB_ALLANAR]: CaminoTipo.Allanado, [JOB_TABLONES]: CaminoTipo.Tablones, [JOB_RAMPA]: CaminoTipo.Rampa, [JOB_VIA]: CaminoTipo.Via };
const JOB_DE_TIPO: Record<number, number> = { [CaminoTipo.Allanado]: JOB_ALLANAR, [CaminoTipo.Tablones]: JOB_TABLONES, [CaminoTipo.Rampa]: JOB_RAMPA, [CaminoTipo.Via]: JOB_VIA };
const MARCA_DE_TIPO: Record<number, number> = { [CaminoTipo.Allanado]: Mark.Allanar, [CaminoTipo.Tablones]: Mark.Tablones, [CaminoTipo.Rampa]: Mark.Rampa, [CaminoTipo.Via]: Mark.Via };

const modulos = new WeakMap<Sim, Carros>();

export class Carros {
  activo = false;
  /** Saberes que una partida armada abrió (abrirCarros). */
  ab = new Set<string>();
  dep = -1;
  montones: Monton[] = [];
  vehs: Veh[] = [];
  next = 1;
  caminos = new Map<number, CaminoTipo>();
  pend = new Map<number, CaminoTipo>();
  /** Esperas de carros por barrio hoy y las casillas donde esperaron (las que propondría la carta). */
  atascos = new Map<number, number>();
  atascoCeldas = new Map<number, number[]>();
  propuestas: Propuesta[] = [];
  /** Vehículos que trabajaron en cada barrio hoy y ayer (N1). */
  hoy = new Map<number, number[]>();
  ayer = new Map<number, number[]>();
  hacer: Hacer[] = [];
  vias: Via[] = [];
  cruces = 0;
  /** Cargas que los vehículos trajeron a la despensa en toda la partida. */
  traidas = 0;
  flags = 0;
  /** Nombre del primer camino ("" sin él). */
  nombre = "";
  /** Día de la última carta de cruce y del último "sin camino" dicho. */
  diaCruce = -99;
  diaSinCamino = -99;
  /** Agente → vehículo que lleva (se rearma; no se guarda). */
  private lleva = new Map<number, Veh>();
  private registrado = false;

  constructor(
    readonly sim: Sim,
    readonly st: SystemsState,
    readonly dif: string | undefined,
  ) {}

  // ------------------------------------------------------------------ saber y encendido

  sabe(id: T.SaberCarros): boolean {
    return this.ab.has(id) || this.sim.saber?.unlocked(T.SABERES_CARROS[id]) === true;
  }

  private algunSaber(): boolean {
    for (const id of Object.keys(T.SABERES_CARROS) as T.SaberCarros[]) if (this.sabe(id)) return true;
    return false;
  }

  /** Enciende el tramo: bloque, ganchos, torno. Idempotente. */
  encender(): void {
    if (!this.activo) {
      this.activo = true;
      this.calcularDep();
    }
    if (this.registrado) return;
    this.registrado = true;
    const sim = this.sim;
    sim.saveHooks.set(CARROS_BLOB, () => this.serialize());
    const g = ganchosEdades(sim);
    g.carros = { enBarrio: (cell) => this.enBarrio(cell) };
    g.saber.push({ sirve: (id) => this.sirve(id), dormido: () => false });
    PASO_CARROS.set(sim, (a, next) => this.paso(a, next));
    sim.onCommand("carros", (_s, cmd) => {
      if (cmd.type === "carros") this.orden(cmd);
    });
    sim.onCommand("choose", (_s, cmd) => {
      if (cmd.type === "choose") this.elegir(cmd.card, cmd.option);
    });
    // El torno: la tanda de vasijas tarda TORNO_PCT con un torno junto a la fosa.
    const cocer = this.st.jobs.custom[JOB_COCER];
    if (cocer) {
      const prev = cocer.time;
      cocer.time = (t) => {
        const base = prev ? prev(t) : cocer.ticks;
        return this.tornoCerca() ? Math.max(1, Math.floor((base * T.TORNO_PCT) / 100)) : base;
      };
    }
    const vi = vistaOf(sim);
    if (vi) {
      const prevT = vi.tarjetaExtraHook;
      vi.tarjetaExtraHook = (o) => {
        if (o.t === OBJ_TORNO) return { titulo: T.TARJETA.torno.titulo, texto: T.TARJETA.torno.texto(this.tornoCerca()) };
        if (o.t === OBJ_RUEDA_ROTA) return { titulo: T.TARJETA.ruedaRota.titulo, texto: T.TARJETA.ruedaRota.texto };
        return prevT ? prevT(o) : null;
      };
    }
    this.rearmarLleva();
  }

  /** La causa por la que un saber se sabe pero no sirve (SaberEdadesHook). */
  sirve(id: string): string | null {
    if (id !== "rueda" || !this.sabe("rueda")) return null;
    return this.tipoAHacer() ? null : T.CARTA_JUGUETE.sirve;
  }

  // ------------------------------------------------------------------ lugares

  private calcularDep(): void {
    const sim = this.sim;
    // La primera hoguera (el centro de la colonia, donde llega el carro); sin ella, los estantes de la despensa.
    const s = stoneAgeOf(sim);
    let d = s && s.hearthPos.length ? s.hearthPos[0] : -1;
    if (d < 0) d = vistaOf(sim)?.objeto(OBJ_ESTANTES)?.pos ?? -1;
    if (d < 0) {
      const ag = sim.agents;
      for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) {
        d = ag.pos[a];
        break;
      }
    }
    if (d >= 0) this.dep = d;
  }

  private tornoCerca(): boolean {
    const vi = vistaOf(this.sim);
    const t = vi?.objeto(OBJ_TORNO), f = vi?.objeto(OBJ_FOSA);
    if (!t || !f) return false;
    const m = this.sim.map;
    return m.zOf(t.pos) === m.zOf(f.pos) && distCantera(m, t.pos, f.pos) <= T.TORNO_R;
  }

  esRampa(i: number): boolean {
    return this.caminos.get(i) === CaminoTipo.Rampa;
  }

  private enCamino(i: number): boolean {
    const t = this.caminos.get(i);
    return t === CaminoTipo.Allanado || t === CaminoTipo.Tablones || t === CaminoTipo.Rampa;
  }

  // ------------------------------------------------------------------ la piedra de cantera

  /** Se picó roca en `i` (digHook): lejos de la despensa, una carga más al montón cercano. */
  picado(tile: number, i: number): void {
    if (!this.activo || tile !== Tile.Rock || this.dep < 0) return;
    if (!this.sabe("rueda") && !this.sabe("carretilla")) return;
    const m = this.sim.map;
    if (distCantera(m, i, this.dep) < T.CANTERA_DIST) return;
    const z = m.zOf(i);
    let mo = this.montones.find((o) => m.zOf(o.i) === z && distCantera(m, o.i, i) <= T.MONTON_R && o.n < T.MONTON_MAX);
    if (!mo) {
      if (this.montones.length >= T.MONTONES_MAX) return;
      mo = { i, n: 0, desde: this.sim.tick, bloq: 0 };
      this.montones.push(mo);
    }
    if (mo.n === 0) mo.desde = this.sim.tick;
    mo.n++;
  }

  cargasEsperando(): number {
    let n = 0;
    for (const o of this.montones) n += o.n;
    return n;
  }

  // ------------------------------------------------------------------ animales y tipos

  /** Ranuras de los animales de carga criados y adultos que no tiran de otro vehículo. */
  private animalesLibres(): number[] {
    const cr = crianzaOf(this.sim);
    const fauna = stoneAgeOf(this.sim)?.fauna;
    if (!cr || !fauna) return [];
    const usados = new Set(this.vehs.map((v) => v.tiro));
    const out: number[] = [];
    for (const c of cr.criados) if (c.uso === "carga" && !c.arisco && !usados.has(c.ranura) && this.sim.tick - fauna.born[c.ranura] >= FAUNA_GROWN_TICKS) out.push(c.ranura);
    return out;
  }

  private animalVivo(r: number): boolean {
    const cr = crianzaOf(this.sim);
    return !!cr && cr.criados.some((c) => c.ranura === r && c.uso === "carga" && !c.arisco);
  }

  /** El vehículo que la colonia haría ahora para la piedra de cantera (null: ninguno sirve). */
  private tipoAHacer(): Vehiculo | null {
    const hay = this.animalesLibres().length > 0;
    if (hay && this.sabe("rueda_rayos")) return "carro_ligero";
    if (hay && this.sabe("rueda")) return "carro";
    if (this.sabe("carretilla")) return "carretilla";
    return null;
  }

  private necesitaAnimal(k: Vehiculo): boolean {
    return k === "carro" || k === "carro_ligero" || k === "carro_guerra";
  }

  private enanos(): number {
    const ag = this.sim.agents;
    let n = 0;
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) n++;
    return n;
  }

  tope(): number {
    return Math.max(1, topeVehiculos(this.enanos()));
  }

  // ------------------------------------------------------------------ el paso (work.ts)

  /** 0 = espera este tick, 1 = da su paso, 2 = da su paso y puede dar otro (camino allanado). */
  paso(a: number, next: number): number {
    const v = this.lleva.get(a);
    if (!v) return this.enCamino(next) && (this.sim.tick & 1) === 0 ? 2 : 1;
    const m = this.sim.map;
    if (v.k !== "carretilla" && m.tiles[next] === Tile.Stair && !this.esRampa(next)) {
      v.trab++;
      return 0;
    }
    const camino = this.enCamino(next);
    let vel = camino ? T.VEL[v.k].camino : T.VEL[v.k].fuera;
    if (v.k !== "narria" && m.zOf(next) === 0 && climateOf(this.sim).cold[dateOf(this.sim.tick).season]) vel = Math.floor((vel * T.NIEVE_PCT) / 100);
    v.acc += vel;
    if (v.acc < 100) {
      if (!camino) this.anotarAtasco(next);
      return 0;
    }
    v.acc -= 100;
    v.trab = 0;
    this.gastar(v, camino);
    this.anotarBarrio(v, next);
    return 1;
  }

  private anotarAtasco(i: number): void {
    const b = barrioDe(this.sim.map, i);
    this.atascos.set(b, (this.atascos.get(b) ?? 0) + 1);
    let c = this.atascoCeldas.get(b);
    if (!c) this.atascoCeldas.set(b, (c = []));
    if (c.length < T.ATASCO_CASILLAS && !c.includes(i) && !this.caminos.has(i) && !this.pend.has(i)) c.push(i);
  }

  private anotarBarrio(v: Veh, i: number): void {
    const b = barrioDe(this.sim.map, i);
    let l = this.hoy.get(b);
    if (!l) this.hoy.set(b, (l = []));
    if (!l.includes(v.id)) l.push(v.id);
  }

  private gastar(v: Veh, camino: boolean): void {
    const pct = edadesDe(this.dif).ruedaDesgastePct;
    v.d += (camino ? 1 : 2) * pct;
    const umbral = T.RUEDA_PASOS * 100 * (v.k === "carro_ligero" ? 3 : 1);
    if (v.k === "carretilla" || v.k === "narria") return void (v.d = Math.min(v.d, umbral));
    while (v.d >= umbral) {
      v.d -= umbral;
      v.rueda--;
    }
    if (v.rueda <= 0 && !v.rota) {
      v.rueda = 0;
      v.rota = true;
    }
  }

  /** N1 (CarrosHook): % que suma al frente de la cuadrilla en el barrio de la casilla. */
  enBarrio(cell: number): number {
    const b = barrioDe(this.sim.map, cell);
    const n = Math.max(this.hoy.get(b)?.length ?? 0, this.ayer.get(b)?.length ?? 0);
    return Math.min(T.N1_TOPE, n * T.N1_POR_VEHICULO);
  }

  // ------------------------------------------------------------------ trabajos

  private libreParaTrabajo(i: number): boolean {
    const m = this.sim.map;
    return i >= 0 && m.walkable(i) && m.tiles[i] !== Tile.Stair && this.st.jobs.jobAt[i] < 0;
  }

  /** Una casilla para el trabajo junto a `c` (ella o una vecina del mismo nivel), o −1. */
  private junto(c: number, r = 1): number {
    const m = this.sim.map;
    if (this.libreParaTrabajo(c)) return c;
    const x = m.xOf(c), y = m.yOf(c), z = m.zOf(c);
    for (let d = 1; d <= r; d++)
      for (let dy = -d; dy <= d; dy++)
        for (let dx = -d; dx <= d; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== d || !m.inBounds(x + dx, y + dy, z)) continue;
          const i = m.idx(x + dx, y + dy, z);
          if (this.libreParaTrabajo(i) && !this.vehs.some((v) => v.i === i)) return i;
        }
    return -1;
  }

  /** Manda al agente `a` (que ya está en el carro) con el carro hasta `hacia`. ¿Salió? */
  private llevar(v: Veh, a: number, hacia: number, fase: Fase, callado = false): boolean {
    const sim = this.sim, st = this.st, ag = sim.agents, m = sim.map;
    let dest = -1;
    let path: ArrayLike<number> | null = null;
    const x = m.xOf(hacia), y = m.yOf(hacia), z = m.zOf(hacia);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!m.inBounds(x + dx, y + dy, z)) continue;
      const c = m.idx(x + dx, y + dy, z);
      if (c !== v.i && !this.libreParaTrabajo(c)) continue;
      const p = c === v.i ? [] : this.caminoDe(v, c);
      if (p) {
        dest = c;
        path = p;
        break;
      }
    }
    if (dest < 0 || !path || st.jobs.jobAt[dest] >= 0) {
      if (!callado && sim.tick - this.diaSinCamino * TICKS_PER_DAY >= TICKS_PER_DAY) {
        this.diaSinCamino = Math.floor(sim.tick / TICKS_PER_DAY);
        sim.say(T.DICHO.sinCamino(v.k));
      }
      return false;
    }
    if (ag.job[a] >= 0) releaseJob(sim, st, a);
    st.extra.clearPath(a);
    const id = st.jobs.create(dest, JOB_CARRO);
    st.jobs.setClaim(id, a);
    ag.job[a] = id;
    ag.progress[a] = 0;
    st.extra.setPath(a, path, dest);
    ag.activity[a] = path.length ? Activity.Walking : Activity.Idle;
    refreshSpeed(sim, st, a);
    v.job = id;
    v.dest = dest;
    v.fase = fase;
    v.quien = a;
    v.trab = 0;
    this.lleva.set(a, v);
    return true;
  }

  /** La carretilla la lleva un enano: sube escaleras. Los demás, solo por lo que pisa un carro (rampas). */
  private caminoDe(v: Veh, to: number): ArrayLike<number> | null {
    const pf = pathfinderOf(this.sim);
    if (v.k === "carretilla") return pf?.path(v.i, to, BUSCA_MAX * 4) ?? null;
    // Primero el camino de siempre (A*, lejos y barato); si sube una escalera sin rampa, la búsqueda del carro.
    const m = this.sim.map;
    const p = pf?.path(v.i, to, BUSCA_MAX * 4);
    if (p && !p.some((i) => m.tiles[i] === Tile.Stair && !this.esRampa(i))) return p;
    return caminoDeCarro(m, v.i, to, (i) => this.esRampa(i));
  }

  private soltar(v: Veh): void {
    if (v.quien >= 0) this.lleva.delete(v.quien);
    v.quien = -1;
    v.job = -1;
    v.dest = -1;
    v.fase = Fase.Quieto;
    v.acc = 0;
    v.trab = 0;
  }

  private rearmarLleva(): void {
    this.lleva.clear();
    for (const v of this.vehs) if (v.quien >= 0) this.lleva.set(v.quien, v);
  }

  /** Terminó un trabajo JOB_CARRO en `t` hecho por `a`. */
  completarCarro(id: number, t: number, a: number): void {

    const v = this.vehs.find((x) => x.job === id && x.dest === t);
    if (!v) return;
    const sim = this.sim;
    if (v.quien >= 0) this.lleva.delete(v.quien);
    v.i = t;
    v.job = -1;
    if (v.rota || (this.necesitaAnimal(v.k) && (v.tiro < 0 || !this.animalVivo(v.tiro)))) return this.soltar(v);
    if (v.fase === Fase.AlMonton) {
      const mo = this.montones.find((o) => distCantera(sim.map, o.i, t) <= 1 && o.n > 0) ?? this.montones.find((o) => sim.map.zOf(o.i) === sim.map.zOf(t) && distCantera(sim.map, o.i, t) <= T.MONTON_R && o.n > 0);
      if (mo) {
        const n = Math.min(CARGA[v.k] - v.carga, mo.n);
        mo.n -= n;
        v.carga += n;
        if (mo.n === 0) this.montones.splice(this.montones.indexOf(mo), 1);
      }
      if (v.carga > 0 && this.aDespensa(v, a)) return;
      return this.soltar(v);
    }
    if (v.fase === Fase.ADespensa) {
      const n = v.carga;
      sim.stock.stone += n;
      this.traidas += n;
      v.carga = 0;
      this.soltar(v);
      if (n > 0) this.primeraVez(v, a, n);
      return;
    }
    // Quieto: lo engancharon.
    if (v.carga > 0 && this.dep >= 0) {
      if (!this.aDespensa(v, a)) this.soltar(v);
      return;
    }
    const mo = this.montonPara(v);
    if (mo && this.llevar(v, a, mo.i, Fase.AlMonton)) return;
    if (mo) mo.bloq = sim.tick + TICKS_PER_DAY;
    this.soltar(v);
  }

  /**
   * A la despensa; si queda en otro nivel y no hay rampa, a la boca de la bajada más cercana a ella en el nivel del
   * carro (la piedra que llega a la boca ya está en casa: de ahí la bajan a mano).
   */
  private aDespensa(v: Veh, a: number): boolean {
    if (this.dep < 0) return false;
    const m = this.sim.map;
    const z = m.zOf(v.i);
    if (z === m.zOf(this.dep) || v.k === "carretilla") return this.llevar(v, a, this.dep, Fase.ADespensa);
    const boca = this.boca(z);
    if (boca >= 0 && this.llevar(v, a, boca, Fase.ADespensa, true)) return true;
    return this.llevar(v, a, this.dep, Fase.ADespensa);
  }

  /** La escalera del nivel z más cercana a la despensa (a 16 casillas como mucho), o −1. */
  private boca(z: number): number {
    const m = this.sim.map;
    const dx = m.xOf(this.dep), dy = m.yOf(this.dep);
    for (let d = 0; d <= 16; d++)
      for (let y = dy - d; y <= dy + d; y++)
        for (let x = dx - d; x <= dx + d; x++) {
          if (Math.max(Math.abs(x - dx), Math.abs(y - dy)) !== d || !m.inBounds(x, y, z)) continue;
          const i = m.idx(x, y, z);
          if (m.tiles[i] === Tile.Stair) return i;
        }
    return -1;
  }

  private primeraVez(v: Veh, a: number, n: number): void {
    const sim = this.sim;
    const pid = sim.agents.nameId[a];
    const nom = (sim.names[pid] ?? "Alguien").split(" ")[0];
    const vi = vistaOf(sim);
    const mom = (f: number, mo: { id: string; name: string; text: (s: string) => string }, cron?: string) => {
      if (this.flags & f) return;
      this.flags |= f;
      vi?.momentoOtro(mo.id, mo.name, mo.text(nom), pid, v.i);
      if (cron) sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid, s: `edad:carro:${mo.id.split(":")[1]}`, x: cron });
    };
    if (v.k === "carro") mom(F_CARRO, T.MOMENTO.primerCarro, T.CRONICA.primerCarro(nom, n));
    else if (v.k === "carro_ligero") mom(F_RAYOS, T.MOMENTO.primerRayos);
    else if (v.k === "carretilla") mom(F_CARRETILLA, T.MOMENTO.primeraCarretilla);
  }

  /** El montón que este vehículo iría a buscar (con carga entera, o la mitad si espera hace días), o null. */
  private montonPara(v: Veh): Monton | null {
    const m = this.sim.map;
    let best: Monton | null = null;
    let bd = 1 << 30;
    for (const o of this.montones) {
      if (o.n <= 0 || o.bloq > this.sim.tick) continue;
      if (this.vehs.some((w) => w !== v && w.fase === Fase.AlMonton && w.dest >= 0 && distCantera(m, w.dest, o.i) <= 1)) continue;
      const viejo = this.sim.tick - o.desde >= T.MEDIA_CARGA_DIAS * TICKS_PER_DAY;
      if (o.n < (viejo ? Math.ceil(CARGA[v.k] / 2) : CARGA[v.k])) continue;
      if (v.k === "carretilla" && m.zOf(o.i) === 0 && this.sabe("rueda") && this.vehs.some((w) => w.k === "carro" || w.k === "carro_ligero")) continue;
      const d = distCantera(m, v.i, o.i);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  completarHacer(id: number, t: number, a: number): void {
    const k = this.hacer.findIndex((h) => h.job === id);
    if (k < 0) return;
    const h = this.hacer[k];
    this.hacer.splice(k, 1);
    const sim = this.sim;
    const s = stoneAgeOf(sim);
    if (!s || s.fuel < T.LENA[h.k]) return;
    let tiro = -1;
    if (this.necesitaAnimal(h.k)) {
      const libres = this.animalesLibres();
      if (!libres.length) return;
      tiro = libres[0];
    }
    s.fuel -= T.LENA[h.k];
    this.vehs.push({ id: this.next++, k: h.k, i: t, rueda: RUEDA_PUNTOS, d: 0, quien: -1, tiro, carga: 0, job: -1, dest: -1, fase: Fase.Quieto, acc: 0, trab: 0, rota: false, via: -1, vi: 0, esp: 0 });
    if (h.k === "vagoneta") this.engancharVagoneta(this.vehs[this.vehs.length - 1]);
    void a;
  }

  completarArreglo(id: number, t: number): void {
    const v = this.vehs.find((x) => x.job === id && x.fase === Fase.Arreglo && x.dest === t);
    if (!v) return;
    const s = stoneAgeOf(this.sim);
    v.job = -1;
    v.dest = -1;
    v.fase = Fase.Quieto;
    if (!s || s.fuel < T.ARREGLO_LENA) return;
    s.fuel -= T.ARREGLO_LENA;
    v.rota = false;
    v.rueda = RUEDA_PUNTOS;
    v.d = 0;
  }

  completarCamino(id: number, t: number, kind: number): void {
    void id;
    const tipo = TIPO_DE_JOB[kind];
    const m = this.sim.map;
    if (this.pend.get(t) !== tipo) return;
    this.pend.delete(t);
    if (m.marks[t] === MARCA_DE_TIPO[tipo]) m.clearMark(t);
    this.caminos.set(t, tipo);
    if (tipo === CaminoTipo.Allanado && !(this.flags & F_CAMINO)) {
      this.flags |= F_CAMINO;
      const L = this.sim.lengua;
      this.nombre = L ? L.fresh(0, "lugar", t).word : "la Cantera";
      vistaOf(this.sim)?.momentoOtro(T.MOMENTO.primerCamino.id, T.MOMENTO.primerCamino.name, T.MOMENTO.primerCamino.text(this.nombre), -1, t);
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: "edad:carro:primer_camino", x: T.CRONICA.primerCamino(this.nombre) });
    }
    if (tipo === CaminoTipo.Via) this.revisarVias();
  }

  // ------------------------------------------------------------------ trazos

  /** Traza un camino (o vía, o rampa) en L. Devuelve cuántas casillas quedaron marcadas. */
  trazar(tipo: "allanar" | "via" | "rampa", celdas: number[]): { n: number; corte: string } {
    const sim = this.sim, m = sim.map;
    let n = 0;
    let corte = "";
    if (tipo === "via" && !this.sabe("vias")) return { n: 0, corte: "nadie sabe tender vías" };
    if (tipo !== "via" && !this.sabe("allanar") && !(tipo === "rampa" && this.sabe("rueda"))) return { n: 0, corte: "nadie sabe allanar" };
    const total = this.caminos.size + this.pend.size;
    for (const i of celdas.slice(0, T.TRAZO_MAX)) {
      if (total + n >= T.CAMINO_MAX) {
        corte = "hay demasiado camino";
        break;
      }
      if (this.caminos.has(i) || this.pend.has(i)) continue;
      if (!m.walkable(i) || this.st.jobs.jobAt[i] >= 0) {
        corte ||= "algo lo tapa";
        continue;
      }
      let t: CaminoTipo;
      if (m.tiles[i] === Tile.Stair) {
        if (tipo === "via") {
          corte ||= "la vía no sube escaleras";
          continue;
        }
        if (sim.stock.stone < T.RAMPA_PIEDRA) {
          corte ||= "falta piedra para la rampa";
          continue;
        }
        sim.stock.stone -= T.RAMPA_PIEDRA;
        t = CaminoTipo.Rampa;
      } else if (tipo === "rampa") continue;
      else if (tipo === "via") t = CaminoTipo.Via;
      else t = junto(m, i, Tile.Water) ? CaminoTipo.Tablones : CaminoTipo.Allanado;
      this.pend.set(i, t);
      m.setMark(i, MARCA_DE_TIPO[t]);
      this.st.jobs.create(i, JOB_DE_TIPO[t]);
      n++;
    }
    if (tipo === "rampa") {
      // La rampa sube con la escalera: la de arriba y la de abajo también.
      const P = m.w * m.h;
      for (const i of celdas) for (const j of [i - P, i + P]) if (j >= 0 && j < m.size && m.tiles[j] === Tile.Stair && !this.caminos.has(j) && !this.pend.has(j) && this.st.jobs.jobAt[j] < 0 && sim.stock.stone >= T.RAMPA_PIEDRA) {
        sim.stock.stone -= T.RAMPA_PIEDRA;
        this.pend.set(j, CaminoTipo.Rampa);
        m.setMark(j, Mark.Rampa);
        this.st.jobs.create(j, JOB_RAMPA);
        n++;
      }
    }
    if (tipo === "via" && n > 0) this.vias.length < T.VIAS_MAX ? this.vias.push({ celdas: celdas.slice(0, T.TRAZO_MAX).filter((c) => this.pend.get(c) === CaminoTipo.Via || this.caminos.get(c) === CaminoTipo.Via), veh: -1 }) : (corte ||= "hay demasiadas vías");
    return { n, corte };
  }

  private quitar(celdas: number[]): void {
    const m = this.sim.map;
    for (const i of celdas) {
      if (this.pend.has(i)) {
        const id = this.st.jobs.jobAt[i];
        if (id >= 0 && TIPO_DE_JOB[this.st.jobs.kind[id]] !== undefined) cancelJob(this.sim, this.st, id);
        if (m.marks[i] >= Mark.Allanar && m.marks[i] <= Mark.Via) m.clearMark(i);
        this.pend.delete(i);
      }
      this.caminos.delete(i);
    }
    this.vias = this.vias.filter((v) => v.celdas.some((c) => this.caminos.get(c) === CaminoTipo.Via || this.pend.get(c) === CaminoTipo.Via));
  }

  orden(cmd: OrdenCarros): void {
    if (!this.activo) return;
    const m = this.sim.map;
    const { x0, y0, x1, y1, z } = cmd;
    if (![x0, y0, x1, y1, z].every(Number.isInteger)) return;
    const celdas = trazoL(m, x0, y0, x1, y1, z);
    if (!celdas.length) return void this.sim.say(T.DICHO.trazoMal("fuera del mapa"));
    if (cmd.act === "quitar") return this.quitar(celdas);
    const r = this.trazar(cmd.act, celdas);
    const que = cmd.act === "via" ? "Vía" : cmd.act === "rampa" ? "Rampa" : "Camino";
    this.sim.say(r.n ? T.DICHO.trazado(que, r.n, r.corte) : T.DICHO.trazoMal(r.corte || "ya está hecho"));
  }

  elegir(card: number, option: number): void {
    const k = this.propuestas.findIndex((p) => p.card === card);
    if (k < 0) return;
    const p = this.propuestas[k];
    this.propuestas.splice(k, 1);
    if (option !== 0) return;
    const r = this.trazar("allanar", p.celdas);
    this.sim.say(r.n ? T.DICHO.trazado("Camino", r.n, r.corte) : T.DICHO.trazoMal(r.corte || "ya está hecho"));
  }

  // ------------------------------------------------------------------ vías y vagonetas

  private viaLista(v: Via): boolean {
    return v.celdas.length >= T.VIA_MIN && v.celdas.every((c) => this.caminos.get(c) === CaminoTipo.Via);
  }

  private revisarVias(): void {
    const m = this.sim.map;
    for (const v of this.vias) {
      if (!this.viaLista(v) || this.dep < 0) continue;
      // El extremo 0 es el más cerca de la despensa.
      if (distCantera(m, v.celdas[v.celdas.length - 1], this.dep) < distCantera(m, v.celdas[0], this.dep)) v.celdas.reverse();
    }
  }

  private engancharVagoneta(w: Veh): void {
    const k = this.vias.findIndex((v) => v.veh < 0 && this.viaLista(v));
    if (k < 0) return;
    this.vias[k].veh = w.id;
    w.via = k;
    w.vi = 0;
    w.i = this.vias[k].celdas[0];
    w.fase = Fase.Ida;
  }

  /** Un tick de las vagonetas: corren solas por su vía; frenan si alguien cruza. */
  private correrVagonetas(): void {
    const sim = this.sim, ag = sim.agents, m = sim.map;
    let ocupadas: Set<number> | null = null;
    for (const w of this.vehs) {
      if (w.k !== "vagoneta" || w.via < 0 || (w.fase !== Fase.Ida && w.fase !== Fase.Vuelta)) continue;
      const via = this.vias[w.via];
      if (!via || !this.viaLista(via)) continue;
      const L = via.celdas.length;
      if (w.fase === Fase.Ida && w.vi === L - 1) {
        const lejos = via.celdas[L - 1];
        const mo = this.montones.find((o) => m.zOf(o.i) === m.zOf(lejos) && distCantera(m, o.i, lejos) <= T.MONTON_R && o.n > 0);
        if (mo) {
          const n = Math.min(CARGA.vagoneta - w.carga, mo.n);
          mo.n -= n;
          w.carga += n;
          if (mo.n === 0) this.montones.splice(this.montones.indexOf(mo), 1);
        }
        if (w.carga >= CARGA.vagoneta || ++w.esp >= T.VAGONETA_ESPERA) {
          w.esp = 0;
          if (w.carga > 0) w.fase = Fase.Vuelta;
        }
        continue;
      }
      if (w.fase === Fase.Vuelta && w.vi === 0) {
        if (w.carga > 0) {
          sim.stock.stone += w.carga;
          this.traidas += w.carga;
          w.carga = 0;
          if (!(this.flags & F_VAGONETA)) {
            this.flags |= F_VAGONETA;
            vistaOf(sim)?.momentoOtro(T.MOMENTO.primeraVagoneta.id, T.MOMENTO.primeraVagoneta.name, T.MOMENTO.primeraVagoneta.text(), -1, w.i);
            sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "edad:carro:primera_vagoneta", x: T.CRONICA.primeraVagoneta() });
          }
        }
        w.fase = Fase.Ida;
        continue;
      }
      const nvi = w.fase === Fase.Ida ? w.vi + 1 : w.vi - 1;
      const next = via.celdas[nvi];
      if (!ocupadas) {
        ocupadas = new Set<number>();
        for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) ocupadas.add(ag.pos[a]);
      }
      if (ocupadas.has(next)) {
        if (w.trab++ === 0) this.cruces++;
        continue;
      }
      w.trab = 0;
      w.vi = nvi;
      w.i = next;
      this.anotarBarrio(w, next);
    }
  }

  // ------------------------------------------------------------------ pasadas

  /** Cada tick: el carro sigue a su enano; si lo soltó, queda donde estaba. */
  tick(): void {
    if (!this.activo || !this.vehs.length) return;
    const sim = this.sim, ag = sim.agents, jobs = this.st.jobs;
    for (const v of this.vehs) {
      if (v.quien < 0 || v.fase === Fase.Arreglo || v.k === "vagoneta") continue;
      const a = v.quien;
      const sigue = ag.activity[a] !== Activity.Dead && ag.tier[a] !== Tier.Free && ag.job[a] === v.job && v.job >= 0 && jobs.target[v.job] === v.dest && jobs.kind[v.job] === JOB_CARRO;
      if (sigue) v.i = ag.pos[a];
      if (sigue && !v.rota && v.trab < T.TRABADO_TICKS) continue;
      // Lo soltó (hambre, sueño, huida), se trabó o se rompió la rueda.
      if (sigue) releaseJob(sim, this.st, a);
      if (v.job >= 0 && jobs.target[v.job] === v.dest && jobs.kind[v.job] === JOB_CARRO) cancelJob(sim, this.st, v.job);
      const rota = v.rota;
      this.soltar(v);
      if (rota) this.seRompio(v);
      else if (this.esRampa(v.i)) this.rodar(v, a);
    }
    this.correrVagonetas();
  }

  private seRompio(v: Veh): void {
    const sim = this.sim;
    sim.say(this.sabe("rueda") ? T.DICHO.ruedaRota(v.k) : T.DICHO.ruedaSinPortador(v.k));
    if (!(this.flags & F_ROTA)) {
      this.flags |= F_ROTA;
      vistaOf(sim)?.ponerCerca(OBJ_RUEDA_ROTA, 1, 3, false, v.i);
    }
  }

  /** El carro quedó en la rampa sin cuña: rueda hasta el pie y desparrama la carga (una vez: después llevan cuña). */
  private rodar(v: Veh, a: number): void {
    if (this.flags & F_CUNA) return;
    this.flags |= F_CUNA;
    const sim = this.sim, m = sim.map;
    const P = m.w * m.h;
    let i = v.i;
    while (i + P < m.size && this.esRampa(i + P)) i += P;
    v.i = i;
    const n = v.carga;
    v.carga = 0;
    if (n > 0) {
      const mo = this.montones.find((o) => o.i === i);
      if (mo) mo.n += n;
      else this.montones.push({ i, n, desde: sim.tick, bloq: 0 });
    }
    const pid = a >= 0 ? sim.agents.nameId[a] : -1;
    const quien = pid >= 0 ? (sim.names[pid] ?? "Alguien").split(" ")[0] : "Alguien";
    sim.addCard({ title: T.CARTA_CUNA.titulo, text: T.CARTA_CUNA.texto(quien, n), options: [], gravity: "neutra", cause: T.CARTA_CUNA.porque, source: T.CARTA_CUNA.source, lugar: i, porque: [T.CARTA_CUNA.porque] });
    publicarEdad(sim, { k: "carro:sin_cuna", tick: sim.tick, persona: pid, casilla: i, ciudad: 0, causa: T.CARTA_CUNA.porque });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "edad:carro:sin_cuna", x: T.CRONICA.sinCuna(n) });
  }

  /** Cada PLAN ticks: trabajos de enganchar, hacer y arreglar; validar los trazos pendientes. */
  planear(): void {
    if (!this.activo) return;
    const sim = this.sim, st = this.st, jobs = st.jobs, m = sim.map;
    // Trazos: si la marca o el trabajo desaparecieron (otro lo pisó, la casilla cambió), se borra.
    for (const [i, t] of [...this.pend]) {
      const id = jobs.jobAt[i];
      const ok = id >= 0 && jobs.kind[id] === JOB_DE_TIPO[t] && m.marks[i] === MARCA_DE_TIPO[t] && m.walkable(i);
      if (ok) continue;
      if (id >= 0 && jobs.kind[id] === JOB_DE_TIPO[t]) cancelJob(sim, st, id);
      if (m.marks[i] === MARCA_DE_TIPO[t]) m.clearMark(i);
      this.pend.delete(i);
    }
    // Hacer: trabajos que se perdieron.
    this.hacer = this.hacer.filter((h) => jobs.target[h.job] >= 0 && jobs.kind[h.job] === JOB_HACER_CARRO);
    for (const v of this.vehs) {
      if (v.k === "vagoneta") {
        if (v.via < 0) this.engancharVagoneta(v);
        continue;
      }
      if (v.quien >= 0) continue;
      if (v.job >= 0 && (jobs.target[v.job] !== v.dest || (jobs.kind[v.job] !== JOB_CARRO && jobs.kind[v.job] !== JOB_ARREGLAR))) {
        v.job = -1;
        v.fase = Fase.Quieto;
      }
      if (v.job >= 0) continue;
      if (v.rota) {
        const s = stoneAgeOf(sim);
        if (this.sabe("rueda") && s && s.fuel >= T.ARREGLO_LENA && this.libreParaTrabajo(v.i)) {
          v.job = jobs.create(v.i, JOB_ARREGLAR);
          v.dest = v.i;
          v.fase = Fase.Arreglo;
        }
        continue;
      }
      if (this.necesitaAnimal(v.k) && (v.tiro < 0 || !this.animalVivo(v.tiro))) {
        v.tiro = -1;
        const libres = this.animalesLibres();
        if (!libres.length) continue;
        v.tiro = libres[0];
      }
      if ((v.carga > 0 || this.montonPara(v)) && this.libreParaTrabajo(v.i)) {
        v.job = jobs.create(v.i, JOB_CARRO);
        v.dest = v.i;
        v.fase = Fase.Quieto;
      }
    }
    // Hacer un vehículo: piedra esperando, sitio en el tope y leña.
    const tope = this.tope();
    const n = this.vehs.length + this.hacer.length;
    if (n < tope && this.dep >= 0) {
      const s = stoneAgeOf(sim);
      const viaLibre = this.sabe("vias") && this.vias.some((v) => v.veh < 0 && this.viaLista(v)) && !this.hacer.some((h) => h.k === "vagoneta");
      const k: Vehiculo | null = viaLibre ? "vagoneta" : this.cargasEsperando() > 0 && !this.hacer.length ? this.tipoAHacer() : null;
      if (k && s && s.fuel >= T.LENA[k]) {
        const i = this.junto(this.dep, 3);
        if (i >= 0) this.hacer.push({ job: jobs.create(i, JOB_HACER_CARRO), k });
      }
    }
  }

  /** Al alba: despensa, el torno, las cartas del día (juguete, atascos, cruces) y los contadores. */
  dia(): void {
    const sim = this.sim;
    if (!this.activo) {
      if (this.algunSaber()) this.encender();
      if (!this.activo) return;
    }
    this.calcularDep();
    const m = sim.map;
    const vi = vistaOf(sim);
    // El torno: junto a la fosa, una vez.
    if (this.sabe("torno") && vi && !vi.objeto(OBJ_TORNO)) {
      const f = vi.objeto(OBJ_FOSA);
      if (f && vi.ponerCerca(OBJ_TORNO, 1, T.TORNO_R, false, f.pos) && !(this.flags & F_TORNO)) {
        this.flags |= F_TORNO;
        const ag = sim.agents;
        let pid = -1;
        for (let a = 0; a < ag.count && pid < 0; a++) if (ag.tier[a] !== Tier.Free && ag.activity[a] !== Activity.Dead) pid = ag.nameId[a];
        const nom = pid >= 0 ? (sim.names[pid] ?? "Alguien").split(" ")[0] : "Alguien";
        vi.momentoOtro(T.MOMENTO.primerTorno.id, T.MOMENTO.primerTorno.name, T.MOMENTO.primerTorno.text(nom), pid, f.pos);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "edad:carro:primer_torno", x: T.CRONICA.primerTorno(nom) });
      }
    }
    // La rueda es un juguete: hay piedra esperando y nada que la traiga.
    const cargas = this.cargasEsperando();
    if (!(this.flags & F_JUGUETE) && this.sabe("rueda") && cargas >= CARGA.carro && !this.vehs.some((v) => v.k !== "vagoneta") && !this.tipoAHacer()) {
      this.flags |= F_JUGUETE;
      sim.addCard({ title: T.CARTA_JUGUETE.titulo, text: T.CARTA_JUGUETE.texto, options: [], gravity: "neutra", cause: T.CARTA_JUGUETE.porque(cargas), source: T.CARTA_JUGUETE.source, porque: [T.CARTA_JUGUETE.porque(cargas)], lugar: this.montones[0]?.i });
    }
    // Atascos: el barrio con más esperas, si pasa el umbral y sabe allanar.
    let mb = -1, mn = 0;
    for (const [b, n] of this.atascos) if (n > mn) {
      mn = n;
      mb = b;
    }
    if (mb >= 0 && mn >= T.ATASCO_UMBRAL && this.sabe("allanar") && !this.propuestas.length) {
      const celdas = (this.atascoCeldas.get(mb) ?? []).filter((c) => !this.caminos.has(c) && !this.pend.has(c) && m.walkable(c));
      if (celdas.length) {
        const z = Math.floor(mb / 65536);
        const cerca = this.dep >= 0 && distCantera(m, celdas[0], this.dep) < T.CANTERA_DIST;
        const lugar = T.lugarAtasco(z, cerca);
        let quien = "Un carretero";
        for (const v of this.vehs) if (v.quien >= 0) quien = (sim.names[sim.agents.nameId[v.quien]] ?? quien).split(" ")[0];
        const card = sim.addCard({
          title: T.CARTA_ATASCO.titulo(lugar), text: T.CARTA_ATASCO.texto(quien, mn, celdas.length), options: T.CARTA_ATASCO.opciones(celdas.length),
          gravity: "neutra", cause: T.CARTA_ATASCO.porque(mn), source: T.CARTA_ATASCO.source, lugar: celdas[0], porque: [T.CARTA_ATASCO.porque(mn)], auto: 1,
        });
        this.propuestas.push({ card, celdas });
        publicarEdad(sim, { k: "carro:atasco", tick: sim.tick, persona: -1, casilla: celdas[0], ciudad: 0, causa: T.CARTA_ATASCO.porque(mn) });
      }
    }
    // Las propuestas cuya carta ya no está (se cerró sola) se olvidan.
    this.propuestas = this.propuestas.filter((p) => sim.cards.some((c) => c.id === p.card));
    // Cruces delante de la vagoneta.
    const hoyDia = Math.floor(sim.tick / TICKS_PER_DAY);
    if (this.cruces >= T.CRUCE_AVISO && hoyDia - this.diaCruce >= 10) {
      this.diaCruce = hoyDia;
      const w = this.vehs.find((v) => v.k === "vagoneta");
      sim.addCard({ title: T.CARTA_CRUCE.titulo, text: T.CARTA_CRUCE.texto(this.cruces), options: [], gravity: "neutra", cause: T.CARTA_CRUCE.porque(this.cruces), source: T.CARTA_CRUCE.source, porque: [T.CARTA_CRUCE.porque(this.cruces)], lugar: w?.i });
      publicarEdad(sim, { k: "via:cruce", tick: sim.tick, persona: -1, casilla: w?.i ?? -1, ciudad: 0, causa: T.CARTA_CRUCE.porque(this.cruces) });
    }
    // Caminos que ya no se pisan (un muro encima, agua): se borran.
    for (const i of [...this.caminos.keys()]) if (!m.walkable(i)) this.caminos.delete(i);
    this.cruces = 0;
    this.atascos.clear();
    this.atascoCeldas.clear();
    this.ayer = this.hoy;
    this.hoy = new Map();
  }

  // ------------------------------------------------------------------ lo que se ve

  foto(): EdadesFoto {
    const vs = new Int32Array(this.vehs.length * 4);
    this.vehs.forEach((v, k) => vs.set([v.id, VEHICULOS.indexOf(v.k), v.i, v.carga > 0 ? 1 : 0], k * 4));
    const cs: number[] = [];
    for (const [i, t] of this.caminos) cs.push(i, t);
    for (const o of this.montones) if (o.n > 0) cs.push(o.i, CaminoTipo.Monton);
    for (const p of this.propuestas) for (const c of p.celdas) cs.push(c, CaminoTipo.Fantasma);
    return { vehiculos: vs, caminos: Int32Array.from(cs) };
  }

  estados(): VehiculoEstado[] {
    return this.vehs.map((v) => ({ id: v.id, k: v.k, i: v.i, rueda: v.rueda, quien: v.quien >= 0 ? this.sim.agents.nameId[v.quien] : -1, tiro: v.tiro }));
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    const o = {
      v: FORMAT,
      ab: [...this.ab],
      dep: this.dep,
      mon: this.montones.map((x) => [x.i, x.n, x.desde, x.bloq]),
      veh: this.vehs.map((x) => [x.id, VEHICULOS.indexOf(x.k), x.i, x.rueda, x.d, x.quien, x.tiro, x.carga, x.job, x.dest, x.fase, x.acc, x.trab, x.rota ? 1 : 0, x.via, x.vi, x.esp]),
      next: this.next,
      cam: [...this.caminos],
      pend: [...this.pend],
      at: [...this.atascos],
      atc: [...this.atascoCeldas],
      prop: this.propuestas.map((p) => [p.card, p.celdas]),
      hoy: [...this.hoy],
      ayer: [...this.ayer],
      hacer: this.hacer.map((h) => [h.job, VEHICULOS.indexOf(h.k)]),
      vias: this.vias.map((v) => [v.celdas, v.veh]),
      cr: this.cruces,
      tr: this.traidas,
      f: this.flags,
      nom: this.nombre,
      dc: this.diaCruce,
      ds: this.diaSinCamino,
    };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    if (!o || o.v !== FORMAT) throw new Error("bloque de carros inválido");
    this.ab = new Set(o.ab);
    this.dep = o.dep;
    this.montones = o.mon.map((x: number[]) => ({ i: x[0], n: x[1], desde: x[2], bloq: x[3] }));
    this.vehs = o.veh.map((x: number[]) => ({
      id: x[0], k: VEHICULOS[x[1]], i: x[2], rueda: x[3], d: x[4], quien: x[5], tiro: x[6], carga: x[7], job: x[8], dest: x[9], fase: x[10], acc: x[11], trab: x[12], rota: x[13] === 1, via: x[14], vi: x[15], esp: x[16],
    }));
    this.next = o.next;
    this.caminos = new Map(o.cam);
    this.pend = new Map(o.pend);
    this.atascos = new Map(o.at);
    this.atascoCeldas = new Map(o.atc);
    this.propuestas = o.prop.map((p: [number, number[]]) => ({ card: p[0], celdas: p[1] }));
    this.hoy = new Map(o.hoy);
    this.ayer = new Map(o.ayer);
    this.hacer = o.hacer.map((h: number[]) => ({ job: h[0], k: VEHICULOS[h[1]] }));
    this.vias = o.vias.map((v: [number[], number]) => ({ celdas: v[0], veh: v[1] }));
    this.cruces = o.cr;
    this.traidas = o.tr;
    this.flags = o.f;
    this.nombre = o.nom;
    this.diaCruce = o.dc;
    this.diaSinCamino = o.ds;
    this.activo = true;
  }
}

export function carrosOf(sim: Sim): Carros | undefined {
  return modulos.get(sim);
}

/** La foto de los carros para la vista (Snapshot.edades), o null sin el tramo. */
export function carrosFoto(sim: Sim): EdadesFoto | null {
  const c = modulos.get(sim);
  return c && c.activo ? c.foto() : null;
}

/** Los carros de guerra de la ciudad (para la campaña de 9d: hoy solo se cuentan). */
export function carrosDeGuerra(sim: Sim): number {
  const c = modulos.get(sim);
  return c && c.activo ? c.vehs.filter((v) => v.k === "carro_guerra").length : 0;
}

/**
 * Partidas armadas (pruebas y demos): la colonia sabe estos saberes del tramo aunque el paso de era no los dé todavía.
 * Enciende el tramo.
 */
export function abrirCarros(sim: Sim, ids: T.SaberCarros[]): Carros {
  const c = modulos.get(sim);
  if (!c) throw new Error("sin módulo de carros");
  for (const id of ids) c.ab.add(id);
  c.encender();
  return c;
}

/**
 * Instala el tramo (al final de registerSystems). Los trabajos se definen siempre (el estado vivo puede traerlos); el
 * resto espera al primer saber.
 */
export function installCarros(sim: Sim, st: SystemsState, dificultad?: string): Carros {
  const c = new Carros(sim, st, dificultad);
  modulos.set(sim, c);
  const camino = (kind: number, ticks: number, label: (w: boolean) => string) => {
    st.jobs.custom[kind] = { ticks, complete: (id, t) => c.completarCamino(id, t, kind), label };
  };
  camino(JOB_ALLANAR, T.ALLANAR_TICKS, T.TRABAJO.allanar);
  camino(JOB_TABLONES, T.TABLONES_TICKS, T.TRABAJO.tablones);
  camino(JOB_RAMPA, T.RAMPA_TICKS, T.TRABAJO.rampa);
  camino(JOB_VIA, T.VIA_TICKS, T.TRABAJO.via);
  st.jobs.custom[JOB_CARRO] = { ticks: T.ENGANCHE_TICKS, complete: (id, t, a) => c.completarCarro(id, t, a), label: T.TRABAJO.carro };
  st.jobs.custom[JOB_HACER_CARRO] = { ticks: T.HACER_TICKS, complete: (id, t, a) => c.completarHacer(id, t, a), label: T.TRABAJO.hacer };
  st.jobs.custom[JOB_ARREGLAR] = { ticks: T.ARREGLO_TICKS, complete: (id, t) => c.completarArreglo(id, t), label: T.TRABAJO.arreglar };
  const prev = st.digHook;
  st.digHook = (t, a, i, mat) => {
    prev?.(t, a, i, mat);
    c.picado(t, i);
  };
  const blob = sim.restoreBlobs?.[CARROS_BLOB];
  if (blob) {
    delete sim.restoreBlobs![CARROS_BLOB];
    c.restore(blob);
    c.encender();
  }
  sim.addSystem({ name: "carros", period: 1, offset: 0, run: () => c.tick() });
  sim.addSystem({ name: "carros-plan", period: PLAN, offset: 23, run: () => c.planear() });
  sim.addSystem({ name: "carros-dia", period: TICKS_PER_DAY, offset: TICKS_PER_DAY - 7, run: () => c.dia() });
  return c;
}
