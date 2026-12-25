/**
 * Zona de cantera (aprobada por David el 2026-12-25: "zonas de minado para la extracción de piedra pero sin afectar al
 * lugar principal"; decisión "Zona de cantera" en docs/decisiones.md). La zona es una clase más de las zonas del
 * jugador (`ZonaK` "cantera", tira 🗺 Zonas): no hay herramienta aparte.
 *
 *  - DE DÓNDE SALE LA PIEDRA: con una zona de cantera, la cantera que la colonia abre sola (la del tramo 3 por la
 *    reserva y los huertos, y la de la obra larga) va dentro de la zona (`Cava.salaEnZona`, `SalaRegla.Zona`) y no junto
 *    a la escalera. Es una sala de la cava como las demás: fantasma, causa, ✕ Quitar, ⊘ No aquí, Así no, el freno de
 *    siempre, nunca hacia el agua ni sobre lo tuyo, y la misma cuenta del tope de casillas cavadas. La cantera "para abrir
 *    el nivel" (espacio para la bajada del huerto, no piedra) sigue como hoy.
 *  - SI LA ZONA NO DA (se agotó, nadie llega, hay agua cerca o el techo no aguanta más hueco): un aviso con su causa (la
 *    barra, la nota de la fila Materiales de "Lo que falta" y la tarjeta de la zona) y vale la regla de hoy. Cuando la
 *    zona vuelve a dar, se dice.
 *  - EL ACARREO: la roca picada en una cantera de tu zona no entra sola al almacén: quien la picó la lleva (trabajo
 *    JOB_ACARREO, minería) a la despensa más cercana (una sala de despensa, los estantes o, sin despensa, el fuego del
 *    centro) o al montón de los carros más cercano (10b), y recién al dejarla cuenta. Los viajes largos son el precio.
 *    Si lo llaman el hambre o el sueño, la piedra sigue en sus manos y la lleva después; si muere, se pierde.
 *
 * Sin zona de cantera nada de esto corre: ni bloque ni trabajos; el `stateHash` es el de hoy. Bloque "zona-cantera"
 * (JSON, FORMAT 1) solo desde la primera cantera en la zona o el primer aviso: [agente, piedras, trabajo] de lo que
 * llevan en las manos y el aviso de hoy; no guarda casillas (el trabajo vive en el tablero, que se guarda vivo). Sin azar.
 * Costo: una mirada por tick solo mientras alguien lleva piedra; un camino acotado por entrega.
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile } from "../map";
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "../systems/state";
import { cancelJob, releaseJob } from "../systems/jobs";
import { refreshSpeed } from "../systems/control";
import { cavaOf } from "../systems/cava";
import { stoneAgeOf } from "../systems/stoneage";
import { vistaOf, OBJ_ESTANTES } from "../systems/vista";
import { carrosOf } from "../carros";
import { zonasOf } from "./index";
import { JOB_ACARREO } from "../systems/worktypes";
import { SalaTipo } from "../../content/cava";
import { MONTON_MAX } from "../../content/carros";
import { CANTERA_ZONA, type PorCantera } from "../../content/zonas";

export const CANTERA_BLOB = "zona-cantera";
const FORMAT = 1;
/** Ticks de dejar la piedra (a velocidad 100 %). */
export const ACARREO_TICKS = 4;
/** Nodos del camino de una entrega, y destinos que se prueban como mucho (los más cercanos a ojo). */
const NODOS = 6000;
const DESTINOS_MAX = 3;
const POR: readonly PorCantera[] = ["agotada", "camino", "agua", "techo"];

/** Lo que alguien lleva en las manos: piedras, el trabajo de llevarlas (-1: todavía no salió) y si va a un montón. */
interface Carga {
  a: number;
  n: number;
  job: number;
  /** 1: la lleva a un montón de los carros (10b); 0: a la despensa. */
  mo: number;
}

const modules = new WeakMap<Sim, CanteraZona>();

export function canteraZonaOf(sim: Sim): CanteraZona | undefined {
  return modules.get(sim);
}

export class CanteraZona {
  cargas: Carga[] = [];
  /** La causa por la que la zona no dio la última vez (null: dio, o no hay zona). */
  av: PorCantera | null = null;
  /** Hubo un aviso y la próxima cantera en la zona lo dice ("vuelven a sacar la piedra de tu zona"). */
  volver = false;
  private registrado = false;

  constructor(
    private readonly sim: Sim,
    private readonly st: SystemsState,
    private readonly pf: PathFinder,
  ) {}

  // ---------------------------------------------------------------- avisos (los llama la cava)

  aviso(por: PorCantera | null): void {
    if (por === this.av) return;
    if (por === null) {
      this.av = null;
      this.volver = true;
    } else {
      this.av = por;
      this.sim.say(CANTERA_ZONA.aviso(por));
    }
    this.registrar();
    zonasOf(this.sim)?.tocar();
  }

  puesta(): void {
    this.registrar();
    if (this.volver) {
      this.volver = false;
      this.sim.say(CANTERA_ZONA.otraVez);
    }
  }

  /** El aviso de hoy en palabras (la fila Materiales de "Lo que falta" y la tarjeta de la zona), o null. */
  avisoTexto(): string | null {
    return this.av === null ? null : CANTERA_ZONA.aviso(this.av);
  }

  // ---------------------------------------------------------------- el acarreo

  /** digHook: la roca picada en una cantera de tu zona queda en las manos de quien la picó. */
  picada(t: number, a: number, i: number): void {
    if (t !== Tile.Rock || a < 0) return;
    const cv = cavaOf(this.sim);
    if (!cv || !cv.deZona(i)) return;
    const ag = this.sim.agents;
    if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) return; // la cuadrilla N1 la deja de una
    if (this.sim.stock.stone < 1) return;
    this.sim.stock.stone -= 1; // jobs.ts ya la sumó: cuenta recién al dejarla
    const c = this.cargas.find((x) => x.a === a);
    if (c) c.n++;
    else this.cargas.push({ a, n: 1, job: -1, mo: 0 });
    this.registrar();
  }

  /** Cada tick con cargas: quien lleva piedra y está libre sale a dejarla; lo que se soltó se vuelve a tomar. */
  paso(): void {
    if (!this.cargas.length) return;
    const sim = this.sim;
    const ag = sim.agents;
    const jobs = this.st.jobs;
    const ex = this.st.extra;
    for (let k = 0; k < this.cargas.length; k++) {
      const c = this.cargas[k];
      const a = c.a;
      if (a >= ag.count || ag.activity[a] === Activity.Dead) {
        // Murió con la piedra en las manos: se pierde (y el trabajo, si quedó).
        if (this.vivo(c.job)) cancelJob(sim, this.st, c.job);
        this.cargas.splice(k--, 1);
        continue;
      }
      if (ag.tier[a] !== Tier.Detailed) {
        // Pasó a la cuadrilla resumida: la deja de una (como la cuadrilla N1).
        if (this.vivo(c.job)) cancelJob(sim, this.st, c.job);
        sim.stock.stone += c.n;
        this.cargas.splice(k--, 1);
        continue;
      }
      if (this.vivo(c.job)) {
        if (jobs.claim[c.job] === a && ag.job[a] === c.job) continue; // va en camino o la está dejando
        cancelJob(sim, this.st, c.job); // la soltó (hambre, sueño, otro): se vuelve a tomar cuando esté libre
      }
      c.job = -1;
      const act = ag.activity[a];
      if (act === Activity.Sleeping || act === Activity.Eating) continue;
      if (a < ex.capacity && ex.drafted[a] === 1) continue;
      const id = ag.job[a];
      if (id >= 0) {
        // Lo que lleva en las manos va antes que seguir picando.
        const kd = jobs.kind[id];
        if (kd !== Mark.Dig && kd !== Mark.Stair) continue;
        releaseJob(sim, this.st, a);
        ex.clearPath(a);
        ag.activity[a] = Activity.Idle;
      } else if (ex.pathIdx[a] < ex.pathLen[a]) continue; // camina a otra cosa (comer, dormir)
      if (!this.mandar(c)) {
        // No hay despensa ni montón a donde llegue: la deja donde está, como antes (entra al almacén).
        sim.stock.stone += c.n;
        this.cargas.splice(k--, 1);
      }
    }
  }

  private vivo(id: number): boolean {
    const jobs = this.st.jobs;
    return id >= 0 && jobs.target[id] >= 0 && jobs.kind[id] === JOB_ACARREO;
  }

  /** Las despensas y los montones a donde se puede llevar la piedra. */
  private destinos(): { i: number; monton: boolean }[] {
    const sim = this.sim;
    const out: { i: number; monton: boolean }[] = [];
    const cv = cavaOf(sim);
    if (cv)
      for (const s of cv.hechas(SalaTipo.Despensa)) out.push({ i: s.celdas[s.celdas.length >> 1], monton: false });
    const es = vistaOf(sim)?.objeto(OBJ_ESTANTES);
    if (es) out.push({ i: es.pos, monton: false });
    if (!out.length) {
      const sa = stoneAgeOf(sim);
      if (sa && sa.hearthPos.length) out.push({ i: sa.hearthPos[0], monton: false });
    }
    const ca = carrosOf(sim);
    if (ca) for (const o of ca.montones) if (o.n < MONTON_MAX) out.push({ i: o.i, monton: true });
    return out;
  }

  /** Manda a quien lleva la carga `c` a la despensa o al montón más cercano. false: no llega a ninguno. */
  private mandar(c: Carga): boolean {
    const sim = this.sim;
    const m = sim.map;
    const ag = sim.agents;
    const ex = this.st.extra;
    const a = c.a;
    const pos = ag.pos[a];
    const W = m.w,
      plane = W * m.h;
    const xyz = (i: number) => [i % W, Math.floor((i % plane) / W), Math.floor(i / plane)];
    const [ax, ay, az] = xyz(pos);
    const lejos = (i: number) => {
      const [x, y, z] = xyz(i);
      return Math.max(Math.abs(x - ax), Math.abs(y - ay)) + 4 * Math.abs(z - az);
    };
    const ds = this.destinos()
      .map((d) => ({ ...d, l: lejos(d.i) }))
      .sort((p, q) => p.l - q.l || p.i - q.i)
      .slice(0, DESTINOS_MAX);
    let mejor: {
      t: number;
      acc: number;
      path: Int32Array;
      mo: boolean;
    } | null = null;
    for (const d of ds) {
      const r = this.camino(d.i, pos);
      if (r && (!mejor || r.path.length < mejor.path.length)) mejor = { ...r, mo: d.monton };
    }
    if (!mejor) return false;
    const jobs = this.st.jobs;
    const id = jobs.create(mejor.t, JOB_ACARREO);
    jobs.setClaim(id, a);
    ag.job[a] = id;
    ag.progress[a] = 0;
    ex.clearPath(a);
    if (mejor.path.length) {
      ex.setPath(a, mejor.path, mejor.acc);
      ag.activity[a] = Activity.Walking;
    } else ag.activity[a] = Activity.Idle;
    refreshSpeed(sim, this.st, a);
    c.job = id;
    c.mo = mejor.mo ? 1 : 0;
    return true;
  }

  /**
   * Dónde dejar la piedra junto al destino `d` (la casilla sin otro trabajo, o una vecina) y desde qué casilla vecina
   * caminable, con su camino desde `pos`; null si no se llega.
   */
  private camino(d: number, pos: number): { t: number; acc: number; path: Int32Array } | null {
    const m = this.sim.map;
    const jobs = this.st.jobs;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const x0 = d % W,
      y0 = Math.floor((d % plane) / W),
      z = Math.floor(d / plane);
    for (let r = 0; r <= 1; r++)
      for (let y = y0 - r; y <= y0 + r; y++)
        for (let x = x0 - r; x <= x0 + r; x++) {
          if ((r === 1 && x === x0 && y === y0) || x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
          const t = z * plane + y * W + x;
          if (jobs.jobAt[t] >= 0) continue;
          // La vecina caminable más cercana a quien la lleva (una sola búsqueda de camino por casilla).
          let acc = -1,
            ad = Infinity;
          for (const j of [t - W, t + 1, t + W, t - 1]) {
            if (!m.walkable(j)) continue;
            const dj =
              Math.abs((j % W) - (pos % W)) + Math.abs(Math.floor((j % plane) / W) - Math.floor((pos % plane) / W));
            if (dj < ad || (dj === ad && j < acc)) {
              ad = dj;
              acc = j;
            }
          }
          if (acc < 0) continue;
          const path = acc === pos ? new Int32Array(0) : this.pf.path(pos, acc, NODOS);
          return path ? { t, acc, path } : null;
        }
    return null;
  }

  /** Terminó de dejar la piedra en `t`: entra al almacén (o al montón de los carros). */
  dejada(t: number, a: number): void {
    const k = this.cargas.findIndex((x) => x.a === a);
    if (k < 0) return;
    const c = this.cargas[k];
    this.cargas.splice(k, 1);
    // Al montón: el que está junto a donde la dejó (el destino o su vecina).
    const m = this.sim.map;
    const mo = c.mo
      ? carrosOf(this.sim)?.montones.find(
          (o) =>
            m.zOf(o.i) === m.zOf(t) && Math.max(Math.abs(m.xOf(o.i) - m.xOf(t)), Math.abs(m.yOf(o.i) - m.yOf(t))) <= 1,
        )
      : undefined;
    if (mo && mo.n + c.n <= MONTON_MAX) {
      if (mo.n === 0) mo.desde = this.sim.tick;
      mo.n += c.n;
    } else this.sim.stock.stone += c.n;
  }

  // ---------------------------------------------------------------- guardado

  private registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(CANTERA_BLOB, () => this.serialize());
  }

  serialize(): ArrayBuffer {
    const o = {
      v: FORMAT,
      c: this.cargas.map((c) => [c.a, c.n, c.job, c.mo]),
      av: this.av === null ? -1 : POR.indexOf(this.av),
      vu: this.volver ? 1 : 0,
    };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as {
      v?: unknown;
      c?: unknown;
      av?: unknown;
      vu?: unknown;
    };
    if (!o || typeof o !== "object" || o.v !== FORMAT) throw new Error("bloque de la zona de cantera inválido");
    const filas = Array.isArray(o.c)
      ? o.c.filter((f): f is number[] => Array.isArray(f) && f.length === 4 && f.every((v) => Number.isInteger(v)))
      : [];
    this.cargas = filas
      .filter((f) => f[0] >= 0 && f[1] > 0)
      .map((f) => ({ a: f[0], n: f[1], job: f[2], mo: f[3] === 1 ? 1 : 0 }));
    this.av = Number.isInteger(o.av) && (o.av as number) >= 0 ? (POR[o.av as number] ?? null) : null;
    this.volver = o.vu === 1;
    this.registrar();
  }
}

/** Instala la zona de cantera (después de la cava y las zonas; envuelve el digHook al final de la cadena de entonces). */
export function installCanteraZona(sim: Sim, st: SystemsState, pf: PathFinder): CanteraZona | null {
  const cv = cavaOf(sim);
  if (!cv) return null;
  const cz = new CanteraZona(sim, st, pf);
  modules.set(sim, cz);
  const blob = sim.restoreBlobs?.[CANTERA_BLOB];
  if (blob) {
    cz.restore(blob);
    delete sim.restoreBlobs![CANTERA_BLOB];
  }
  cv.canteraZona = cz;
  const zs = zonasOf(sim);
  if (zs) zs.faltaCantera = () => cz.avisoTexto();
  st.jobs.custom[JOB_ACARREO] = {
    ticks: ACARREO_TICKS,
    complete: (_id, t, a) => cz.dejada(t, a),
    label: (w) => (w ? CANTERA_ZONA.deja : CANTERA_ZONA.lleva),
  };
  const prev = st.digHook;
  st.digHook = (t, a, i, mat) => {
    prev?.(t, a, i, mat);
    cz.picada(t, a, i);
  };
  sim.addSystem({
    name: "zona-cantera",
    period: 1,
    offset: 0,
    run: () => cz.paso(),
  });
  return cz;
}
