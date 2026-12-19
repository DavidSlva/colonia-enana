/**
 * Menú 🔨 Construir (2026-12-19, decisión "Menú de construcción: Demoler, Pulir y Muro"): tres órdenes nuevas que son
 * marcas del mapa (como Excavar) y las hace un colono.
 *  - Demoler (`Mark.Quitar`): lo construido o puesto. Huerto y hoguera devuelven la mitad de su piedra (redondeando
 *    hacia arriba); escalera y acequia no tienen piedra que devolver; las obras solas (jergones, rincones, nichos)
 *    pasan por el Quitar de obras.ts (veto de un año y sus tallos); los objetos del saber (vasijas, repisa, estantes…)
 *    se llevan a otro lugar junto al fuego (la colonia los pone sola: demolerlos es decir "aquí no"). Un muro hecho se
 *    demuele como se excava (marca de Excavar): devuelve 1 de sus 2 piedras. La roca viva no se demuele (Excavar).
 *    Lo que no empezó (una obra fantasma, una acequia sin cavar) se quita al instante: no hay nada que desarmar.
 *  - Pulir (`Mark.Pulir`): una pared de roca o un suelo de piedra bajo tierra, si alguien sabe Piedra pulida. La
 *    calidad del cuarto (obras.ts, `pulidoHook`) suma uno con la mitad o más de las paredes pulidas y otro con el suelo.
 *  - Muro (`Mark.Muro`): sobre suelo libre, con MURO_COST piedras de un material de la reserva. El material de cada
 *    marca se guarda (`muroMat`); el muro hecho es roca de ese material y se recuerda (`muros`).
 *
 * La reserva de piedra por material (`piedras`) reparte `sim.stock.stone`: crece al excavar roca (digHook) y se cuadra
 * en `settleHooks` con lo que gastan o traen los demás (lo que falta sale de la "piedra suelta" y luego del material
 * más abundante; lo que sobra entra como piedra suelta). Bloque "construir" (JSON, FORMAT): reserva, marcas de muro,
 * muros y casillas pulidas. Una partida vieja sin bloque empieza con toda su piedra suelta.
 */
import { Mark, Tile, TILE_INFO } from "../map";
import type { Sim, Command } from "../sim";
import { Tier } from "../agents";
import type { SystemsState } from "./state";
import { MATERIAL_DEFS, NUM_MATERIALS } from "../materials";
import { TICKS_PER_DAY } from "../calendar";
import { obrasOf, ObraEstado } from "./obras";
import { vistaOf } from "./vista";
import { huertosOf } from "./huertos";
import { stoneAgeOf } from "./stoneage";
import { aguaOf } from "./agua";
import { cancelJob } from "./jobs";
import { isFarmJob, JOB_FUEL } from "./worktypes";
import { FARM_COST, HEARTH_COST, MURO_COST, MURO_TICKS, PULIR_TICKS, DEMOLER_TICKS } from "./tuning";
import { CONSTRUIR as T, COSA } from "../../content/construir";

export const CONSTRUIR_BLOB = "construir";
const FORMAT = 1;
/** Las órdenes del menú (la escalera, el huerto, la hoguera y la acequia tienen las suyas). */
export type ActConstruir = "demoler" | "pulir" | "muro";

/** Lo que hay para demoler en una casilla. */
export interface Demolible {
  tipo: "huerto" | "hoguera" | "escalera" | "acequia" | "obra" | "objeto" | "muro";
  /** Cómo se nombra ("el huerto", "🏺 Vasijas"). */
  cosa: string;
  /** Piedra que vuelve. */
  piedra: number;
  /** Lo que conviene confirmar antes (cama con dueño, huerto sembrado, la única hoguera, la acequia entera). */
  aviso?: string;
  /** Sin nada que desarmar (obra fantasma, acequia sin cavar): se quita al instante. */
  inmediato?: boolean;
  /** Para no marcar dos veces la misma cosa de varias casillas (una obra, una acequia). */
  clave: number;
}

/** Vista previa de una orden sobre un rectángulo (la pantalla confirma si hay avisos y dice las causas). */
export interface PreviaConstruir {
  act: ActConstruir;
  /** Casillas que se marcarían (o cosas que se quitarían al instante). */
  n: number;
  avisos: string[];
  no: string[];
  /** Material del muro (el elegido o el más abundante) y cuánto queda. */
  mat?: number;
}

/** Lo que la tarjeta de la casilla dice del menú: si se puede demoler o pulir (o por qué no) y qué marca tiene. */
export interface ConstruirTile {
  marca: ActConstruir | "excavar" | null;
  demoler: string | null;
  demolerAviso?: string;
  pulir: string | null;
  pulida: boolean;
  /** Si es un muro hecho por la colonia: su material. */
  muro?: string;
}

/** Una entrada de la reserva de piedra para el selector de material. */
export interface PiedraView {
  mat: number;
  name: string;
  n: number;
}

const modules = new WeakMap<Sim, Construir>();
export function construirOf(sim: Sim): Construir | undefined {
  return modules.get(sim);
}

const firstName = (n: string | undefined) => (n ?? "Alguien").split(" ")[0];
const half = (n: number) => Math.ceil(n / 2);
const PIEDRA_KINDS = new Set(["roca", "mineral", "gema"]);
/** Cada cuánto, como mucho, se anota en el registro un pulido o un muro (no llenar el registro de a casilla). */
const DICHO_CADA = TICKS_PER_DAY / 4;

export class Construir {
  /** Piedra en reserva por material (índice de MATERIAL_DEFS; 0 = piedra suelta). Suma `sim.stock.stone`. */
  readonly piedras = new Int32Array(NUM_MATERIALS);
  /** Material de cada marca de muro pendiente. */
  readonly muroMat = new Map<number, number>();
  /** Muros levantados por la colonia (casillas de roca). */
  readonly muros = new Set<number>();
  /** Casillas pulidas → el tipo de casilla que tenía al pulirse (si cambia, deja de estar pulida). */
  readonly pulidas = new Map<number, number>();
  /** Sube con cada cambio que la pantalla dibuja (pulidas, muros). */
  version = 0;
  private dichoPulir = -1_000_000;
  private dichoMuro = -1_000_000;

  constructor(private readonly sim: Sim, private readonly st: SystemsState) {}

  // ---------------------------------------------------------------- la reserva de piedra por material

  /** Deja la reserva por material igual a `stock.stone` (settleHooks: después de cada tick y de cada orden). */
  cuadrar(): void {
    const p = this.piedras;
    const s = Math.max(0, Math.floor(this.sim.stock.stone));
    let sum = 0;
    for (let k = 0; k < p.length; k++) sum += p[k];
    let d = s - sum;
    if (d > 0) p[0] += d;
    while (d < 0) {
      // Primero la piedra suelta; luego el material más abundante (empates: el de menor número).
      let k = p[0] > 0 ? 0 : -1;
      if (k < 0) for (let j = 1; j < p.length; j++) if (p[j] > 0 && (k < 0 || p[j] > p[k])) k = j;
      if (k < 0) break;
      const take = Math.min(p[k], -d);
      p[k] -= take;
      d += take;
    }
  }

  /** El material con más piedra (el que el menú propone primero), o 0. */
  masAbundante(): number {
    const p = this.piedras;
    let k = 0;
    for (let j = 1; j < p.length; j++) if (p[j] > p[k]) k = j;
    return k;
  }

  /** La reserva para el selector: lo que hay, de lo más abundante a lo menos. */
  piedrasView(): PiedraView[] {
    const out: PiedraView[] = [];
    for (let k = 0; k < this.piedras.length; k++) if (this.piedras[k] > 0) out.push({ mat: k, name: this.nombreMat(k), n: this.piedras[k] });
    return out.sort((a, b) => b.n - a.n || a.mat - b.mat);
  }

  nombreMat(k: number): string {
    return k === 0 ? T.piedraSuelta : (MATERIAL_DEFS[k]?.name ?? T.piedraSuelta);
  }

  /** Piedra de `mat` ya prometida a muros marcados. */
  private prometida(mat: number): number {
    const m = this.sim.map;
    let n = 0;
    for (const [i, k] of this.muroMat) if (k === mat && m.marks[i] === Mark.Muro) n += MURO_COST;
    return n;
  }

  // ---------------------------------------------------------------- qué se puede hacer en cada casilla

  /** ¿La casilla está pulida (y sigue siendo lo que se pulió)? */
  pulida(i: number): boolean {
    const t = this.pulidas.get(i);
    return t !== undefined && t === this.sim.map.tiles[i];
  }

  /** ¿Es un muro levantado por la colonia (y sigue en pie)? */
  esMuro(i: number): boolean {
    return this.muros.has(i) && this.sim.map.tiles[i] === Tile.Rock;
  }

  /**
   * Qué hay para demoler en la casilla `i`, o la causa de por qué no. `escalera`: mirar si es el único paso entre dos
   * niveles (recorre el nivel: solo al marcar y al terminar, nunca al validar).
   */
  queDemoler(i: number, escalera = true): Demolible | string {
    const sim = this.sim;
    const m = sim.map;
    const t = m.tiles[i];
    const ob = obrasOf(sim);
    const o = t === Tile.Hearth ? undefined : ob?.obraAt(i);
    if (o && ob) {
      const hecha = o.estado === ObraEstado.Hecha;
      return {
        tipo: "obra",
        cosa: ob.info(i)?.nombre ?? "la obra",
        piedra: 0,
        clave: o.pos,
        ...(hecha ? {} : { inmediato: true }),
        ...(hecha && o.dueno >= 0 ? { aviso: T.aviso.cama(firstName(sim.names[o.dueno])) } : {}),
      };
    }
    const vi = vistaOf(sim);
    if (vi && (vi.tabla === i || vi.objetoEn(i))) {
      const no = vi.mudarObjeto(i, true);
      if (no) return no;
      return { tipo: "objeto", cosa: vi.tarjetaEn(i)?.titulo ?? "el objeto", piedra: 0, clave: i };
    }
    const aq = aguaOf(sim)?.obras.acequiaEn(i);
    if (aq) {
      const r: Demolible = { tipo: "acequia", cosa: COSA.acequia, piedra: 0, clave: aq.primera };
      if (aq.cavadas === 0) r.inmediato = true;
      else if (aq.casillas > 1) r.aviso = T.aviso.acequia(aq.casillas);
      return r;
    }
    if (t === Tile.Hearth) {
      const sa = stoneAgeOf(sim);
      const r: Demolible = { tipo: "hoguera", cosa: COSA.hoguera, piedra: half(HEARTH_COST), clave: i };
      if (sa && sa.hearthPos.length === 1) r.aviso = T.aviso.unicaHoguera;
      return r;
    }
    if (t === Tile.Farm) {
      const r: Demolible = { tipo: "huerto", cosa: COSA.huerto, piedra: half(FARM_COST), clave: i };
      if (huertosOf(sim)?.cosechaEn(i)) r.aviso = T.aviso.cosecha;
      return r;
    }
    if (t === Tile.Stair) {
      const no = escalera ? this.unicoPaso(i) : null;
      return no ?? { tipo: "escalera", cosa: COSA.escalera, piedra: 0, clave: i };
    }
    if (this.esMuro(i)) return { tipo: "muro", cosa: COSA.muro, piedra: half(MURO_COST), clave: i };
    if (TILE_INFO[t].solid && TILE_INFO[t].digTime > 0) return T.no.roca;
    return T.no.nada;
  }

  /** Si la escalera de `i` es el único paso entre dos niveles (sin contar las marcadas para demoler), la causa. */
  private unicoPaso(i: number): string | null {
    const m = this.sim.map;
    const plane = m.w * m.h;
    const z = Math.floor(i / plane);
    const xy = i - z * plane;
    const tiles = m.tiles,
      marks = m.marks;
    const pares: number[] = [];
    if (z > 0 && tiles[i - plane] === Tile.Stair) pares.push(z - 1);
    if (z + 1 < m.d && tiles[i + plane] === Tile.Stair) pares.push(z);
    for (const a of pares) {
      const base = a * plane;
      let otro = false;
      for (let k = 0; k < plane && !otro; k++) {
        if (k === xy) continue;
        const u = base + k;
        if (tiles[u] === Tile.Stair && tiles[u + plane] === Tile.Stair && marks[u] !== Mark.Quitar && marks[u + plane] !== Mark.Quitar) otro = true;
      }
      if (!otro) return a === 0 ? T.no.escaleraSup(1) : T.no.escalera(a, a + 1);
    }
    return null;
  }

  /** Por qué no se puede pulir la casilla, o null si se puede. */
  quePulir(i: number): string | null {
    const sim = this.sim;
    const m = sim.map;
    if (sim.saber && !sim.saber.has("piedra_pulida")) return T.no.pulirSaber;
    if (m.zOf(i) === 0) return T.no.pulirArriba;
    if (this.pulida(i)) return T.no.pulida;
    const t = m.tiles[i];
    if (t === Tile.Rock || t === Tile.Ore) {
      const W = m.w,
        x = m.xOf(i),
        y = m.yOf(i);
      if ((x > 0 && m.walkable(i - 1)) || (x < W - 1 && m.walkable(i + 1)) || (y > 0 && m.walkable(i - W)) || (y < m.h - 1 && m.walkable(i + W))) return null;
      return T.no.pulirLlegar;
    }
    if (t === Tile.Open && PIEDRA_KINDS.has(MATERIAL_DEFS[m.mats[i]]?.kind ?? "")) return null;
    return T.no.pulirQue;
  }

  /** Por qué no puede ir un muro en la casilla (sin mirar el material), o null. */
  queMuro(i: number): string | null {
    const sim = this.sim;
    const m = sim.map;
    if (m.tiles[i] !== Tile.Open || obrasOf(sim)?.obraAt(i) || vistaOf(sim)?.ocupa(i) || aguaOf(sim)?.obras.acequiaEn(i)) return T.no.muroSuelo;
    const id = this.st.jobs.jobAt[i];
    if (id >= 0 && this.st.jobs.kind[id] !== Mark.Muro) return T.no.muroSuelo;
    return null;
  }

  /** Validación barata de las marcas del menú (validMark): ¿sigue habiendo algo que hacer? */
  markOk(i: number, mark: number): boolean {
    const sim = this.sim;
    const m = sim.map;
    const t = m.tiles[i];
    if (mark === Mark.Quitar) {
      if (t === Tile.Hearth || t === Tile.Farm || t === Tile.Stair) return true;
      if (obrasOf(sim)?.obraAt(i)) return true;
      const vi = vistaOf(sim);
      if (vi && (vi.tabla === i || vi.objetoEn(i))) return true;
      return !!aguaOf(sim)?.obras.acequiaEn(i);
    }
    if (mark === Mark.Pulir) return !this.pulida(i) && (t === Tile.Rock || t === Tile.Ore || t === Tile.Open);
    if (mark === Mark.Muro) return t === Tile.Open && this.muroMat.has(i);
    return false;
  }

  /** Lo que la tarjeta de la casilla dice del menú. */
  tile(i: number): ConstruirTile {
    const m = this.sim.map;
    const mk = m.marks[i];
    const marca = mk === Mark.Quitar ? "demoler" : mk === Mark.Pulir ? "pulir" : mk === Mark.Muro ? "muro" : mk === Mark.Dig && this.esMuro(i) ? "excavar" : null;
    const d = this.queDemoler(i);
    const out: ConstruirTile = { marca, demoler: typeof d === "string" ? d : null, pulir: this.quePulir(i), pulida: this.pulida(i) };
    if (typeof d !== "string" && d.aviso) out.demolerAviso = d.aviso;
    if (this.esMuro(i)) out.muro = this.nombreMat(m.mats[i]);
    return out;
  }

  // ---------------------------------------------------------------- órdenes

  /**
   * Una orden sobre el rectángulo (o su vista previa, con `aplicar` en false: no cambia nada). Demoler marca cada cosa
   * una vez (una obra o una acequia de varias casillas, en una); Pulir, cada casilla que se puede; Muro, las que
   * alcance el material (`mat`, o el más abundante).
   */
  orden(act: ActConstruir, x0: number, y0: number, x1: number, y1: number, z: number, mat: number | undefined, aplicar: boolean): PreviaConstruir {
    const sim = this.sim;
    const m = sim.map;
    const out: PreviaConstruir = { act, n: 0, avisos: [], no: [] };
    const di = (arr: string[], s: string) => {
      if (arr.length < 3 && !arr.includes(s)) arr.push(s);
    };
    if (!Number.isInteger(z) || z < 0 || z >= m.d) return out;
    const xa = Math.max(0, Math.min(x0, x1)),
      xb = Math.min(m.w - 1, Math.max(x0, x1)),
      ya = Math.max(0, Math.min(y0, y1)),
      yb = Math.min(m.h - 1, Math.max(y0, y1));
    let alcanza = 0;
    if (act === "muro") {
      const k = mat !== undefined && Number.isInteger(mat) && mat >= 0 && mat < NUM_MATERIALS ? mat : this.masAbundante();
      out.mat = k;
      alcanza = Math.floor((this.piedras[k] - this.prometida(k)) / MURO_COST);
      if (alcanza <= 0) {
        di(out.no, this.piedras[k] <= 0 && sim.stock.stone <= 0 ? T.no.muroPiedra : T.no.muroMaterial(this.nombreMat(k), MURO_COST));
        return out;
      }
    }
    const vistas = new Set<number>();
    for (let y = ya; y <= yb; y++)
      for (let x = xa; x <= xb; x++) {
        const i = m.idx(x, y, z);
        const mk = m.marks[i];
        if (act === "demoler") {
          if (mk === Mark.Quitar) continue;
          const r = this.queDemoler(i);
          if (typeof r === "string") {
            if (r !== T.no.nada) di(out.no, r);
            continue;
          }
          if (vistas.has(r.clave)) continue;
          vistas.add(r.clave);
          if (r.tipo === "muro" && mk === Mark.Dig) continue;
          if (mk !== Mark.None && r.tipo !== "muro") {
            di(out.no, T.no.otraMarca);
            continue;
          }
          out.n++;
          if (r.aviso) di(out.avisos, r.aviso);
          if (!aplicar) continue;
          if (r.tipo === "muro") m.setMark(i, Mark.Dig);
          else if (r.inmediato) {
            if (r.tipo === "obra") obrasOf(sim)?.quitar(i);
            else if (r.tipo === "acequia") aguaOf(sim)?.obras.quitarAcequia(i);
          } else {
            m.setMark(i, Mark.Quitar);
            // Lo que se hacía encima (sembrar, juntar tallos) se suelta: la casilla se va.
            const id = this.st.jobs.jobAt[i];
            if (id >= 0 && (isFarmJob(this.st.jobs.kind[id]) || this.st.jobs.kind[id] === JOB_FUEL)) cancelJob(sim, this.st, id);
          }
        } else if (act === "pulir") {
          if (mk === Mark.Pulir) continue;
          const no = this.quePulir(i);
          if (no) {
            // Lo que no es piedra (agua, tierra) no merece aviso en un arrastre grande: solo las causas de peso.
            if (no !== T.no.pulirQue || xa === xb) di(out.no, no);
            if (no === T.no.pulirSaber) return out;
            continue;
          }
          if (mk !== Mark.None) {
            di(out.no, T.no.otraMarca);
            continue;
          }
          out.n++;
          if (aplicar) m.setMark(i, Mark.Pulir);
        } else {
          if (mk === Mark.Muro) continue;
          const no = mk !== Mark.None ? T.no.otraMarca : this.queMuro(i);
          if (no) {
            di(out.no, no);
            continue;
          }
          if (alcanza <= 0) {
            di(out.no, T.no.muroMaterial(this.nombreMat(out.mat!), MURO_COST));
            continue;
          }
          alcanza--;
          out.n++;
          if (aplicar) {
            m.setMark(i, Mark.Muro);
            this.muroMat.set(i, out.mat!);
          }
        }
      }
    return out;
  }

  // ---------------------------------------------------------------- trabajos terminados

  private nombre(a: number): string {
    return firstName(this.sim.names[this.sim.agents.nameId[a]]);
  }

  /** Demoler terminado en `i` por el colono `a` (el trabajo ya salió del tablero). */
  demolido(i: number, a: number): void {
    const sim = this.sim;
    const m = sim.map;
    if (m.marks[i] === Mark.Quitar) m.marks[i] = Mark.None;
    const r = this.queDemoler(i);
    if (typeof r === "string") {
      if (m.tiles[i] === Tile.Stair) sim.say(T.hecho.escaleraNo);
      return;
    }
    const quien = this.nombre(a);
    switch (r.tipo) {
      case "obra":
        obrasOf(sim)?.quitar(i); // dice lo suyo ("Quitaron el jergón…") y devuelve sus tallos
        break;
      case "objeto":
        if (vistaOf(sim)?.mudarObjeto(i, false) === null) sim.say(T.hecho.mudo(quien, r.cosa));
        break;
      case "acequia":
        aguaOf(sim)?.obras.quitarAcequia(i);
        break;
      case "hoguera": {
        const sa = stoneAgeOf(sim);
        m.setTile(i, Tile.Open);
        const h = sa ? sa.hearthPos.indexOf(i) : -1;
        if (sa && h >= 0) {
          sa.hearthPos.splice(h, 1);
          sa.hearthFuel.splice(h, 1);
        }
        sim.stock.stone += r.piedra;
        sim.say(T.hecho.demolio(quien, r.cosa, r.piedra));
        break;
      }
      case "huerto":
      case "escalera":
        m.setTile(i, Tile.Open);
        sim.stock.stone += r.piedra;
        sim.say(T.hecho.demolio(quien, r.cosa, r.piedra));
        break;
      case "muro":
        break; // un muro se demuele con la marca de Excavar (completeJob)
    }
    sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
  }

  /** Pulido terminado en `i`. */
  pulido(i: number, a: number): void {
    const sim = this.sim;
    const m = sim.map;
    if (m.marks[i] === Mark.Pulir) m.marks[i] = Mark.None;
    if (this.quePulir(i)) return;
    this.pulidas.set(i, m.tiles[i]);
    this.version++;
    if (sim.tick - this.dichoPulir >= DICHO_CADA) {
      this.dichoPulir = sim.tick;
      sim.say(T.hecho.pulio(this.nombre(a), TILE_INFO[m.tiles[i]].solid ? "una pared" : "el suelo"));
    }
    sim.people?.addThought(sim.agents.nameId[a], "termino_trabajo");
  }

  /** Muro terminado en `i` por `a` (parado en una vecina). */
  levantado(i: number, a: number): void {
    const sim = this.sim;
    const m = sim.map;
    if (m.marks[i] === Mark.Muro) m.marks[i] = Mark.None;
    const mat = this.muroMat.get(i) ?? this.masAbundante();
    this.muroMat.delete(i);
    if (this.queMuro(i)) return;
    if (this.piedras[mat] < MURO_COST || sim.stock.stone < MURO_COST) {
      sim.say(T.hecho.faltoMaterial(this.nombreMat(mat)));
      return;
    }
    // Quien esté parado ahí se corre a donde está el que levanta el muro (nadie queda adentro de la piedra).
    const ag = sim.agents;
    const ex = this.st.extra;
    for (let b = 0; b < ag.count; b++)
      if (ag.pos[b] === i && ag.tier[b] !== Tier.Free) {
        ag.pos[b] = ag.pos[a];
        if (b < ex.capacity) ex.clearPath(b);
      }
    this.piedras[mat] -= MURO_COST;
    sim.stock.stone -= MURO_COST;
    m.setTile(i, Tile.Rock);
    m.mats[i] = mat;
    this.muros.add(i);
    this.pulidas.delete(i);
    this.version++;
    if (sim.tick - this.dichoMuro >= DICHO_CADA) {
      this.dichoMuro = sim.tick;
      sim.say(T.hecho.muro(this.nombre(a), this.nombreMat(mat)));
    }
    sim.people?.addThought(ag.nameId[a], "termino_trabajo");
  }

  /** Se excavó la casilla `i` (sólida, de tipo `tile` y material `mat`): la roca entra en la reserva con su material. */
  excavado(tile: number, i: number, mat: number): void {
    if (tile === Tile.Rock) this.piedras[mat > 0 && mat < NUM_MATERIALS && MATERIAL_DEFS[mat].kind === "roca" ? mat : 0]++;
    if (this.muros.delete(i) || this.pulidas.delete(i)) this.version++;
  }

  /** Una vez por día: olvida los muros y pulidos que ya no están (un derrumbe, el agua) y las marcas de muro canceladas. */
  podar(): void {
    const m = this.sim.map;
    let cambio = false;
    for (const i of [...this.muros]) if (m.tiles[i] !== Tile.Rock) cambio = this.muros.delete(i) || cambio;
    for (const [i, t] of [...this.pulidas]) if (m.tiles[i] !== t) cambio = this.pulidas.delete(i) || cambio;
    for (const i of [...this.muroMat.keys()]) if (m.marks[i] !== Mark.Muro) this.muroMat.delete(i);
    if (cambio) this.version++;
  }

  /** Las casillas pulidas del nivel z para la foto: de a dos (x, y). */
  pulidasNivel(z: number): Int16Array {
    const m = this.sim.map;
    const out: number[] = [];
    for (const [i, t] of this.pulidas) if (m.zOf(i) === z && m.tiles[i] === t) out.push(m.xOf(i), m.yOf(i));
    return Int16Array.from(out);
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const p: number[][] = [];
    for (let k = 0; k < this.piedras.length; k++) if (this.piedras[k] > 0) p.push([k, this.piedras[k]]);
    const o = {
      v: FORMAT,
      p,
      mm: [...this.muroMat],
      mu: [...this.muros],
      pu: [...this.pulidas],
      dp: this.dichoPulir,
      dm: this.dichoMuro,
    };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseConstruirBlob(buf);
    if (!o) return;
    const size = this.sim.map.size;
    const okI = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < size;
    for (const [k, n] of o.p ?? []) if (Number.isInteger(k) && k >= 0 && k < NUM_MATERIALS && Number.isInteger(n) && n > 0) this.piedras[k] = n;
    for (const [i, k] of o.mm ?? []) if (okI(i) && Number.isInteger(k) && k >= 0 && k < NUM_MATERIALS) this.muroMat.set(i, k);
    for (const i of o.mu ?? []) if (okI(i)) this.muros.add(i);
    for (const [i, t] of o.pu ?? []) if (okI(i) && Number.isInteger(t)) this.pulidas.set(i, t);
    if (Number.isInteger(o.dp)) this.dichoPulir = o.dp!;
    if (Number.isInteger(o.dm)) this.dichoMuro = o.dm!;
  }
}

interface SavedConstruir {
  v: number;
  p?: [number, number][];
  mm?: [number, number][];
  mu?: number[];
  pu?: [number, number][];
  dp?: number;
  dm?: number;
}

/** Lee el bloque (lanza si está dañado); null si es de un formato que no se conoce (empieza de cero). */
export function parseConstruirBlob(buf: ArrayBuffer): SavedConstruir | null {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as SavedConstruir;
  if (!o || typeof o !== "object") throw new Error("bloque construir dañado");
  return o.v === FORMAT ? o : null;
}

/** Instala el menú 🔨: después de obras, vista, huertos, agua y la elaboración (encadena el digHook al final). */
export function installConstruir(sim: Sim, st: SystemsState): Construir {
  const c = new Construir(sim, st);
  modules.set(sim, c);
  const blob = sim.restoreBlobs?.[CONSTRUIR_BLOB];
  if (blob) {
    c.restore(blob);
    delete sim.restoreBlobs![CONSTRUIR_BLOB];
  }
  st.markOk = (i, mk) => c.markOk(i, mk);
  st.jobs.custom[Mark.Quitar] = { ticks: DEMOLER_TICKS, complete: (_id, t, a) => c.demolido(t, a), label: T.label.demoler };
  st.jobs.custom[Mark.Pulir] = { ticks: PULIR_TICKS, complete: (_id, t, a) => c.pulido(t, a), label: T.label.pulir };
  st.jobs.custom[Mark.Muro] = { ticks: MURO_TICKS, complete: (_id, t, a) => c.levantado(t, a), label: T.label.muro };
  const prev = st.digHook;
  st.digHook = (t, a, i, mat) => {
    prev?.(t, a, i, mat);
    c.excavado(t, i, mat);
  };
  const ob = obrasOf(sim);
  if (ob) ob.pulidoHook = (i) => c.pulida(i);
  sim.onCommand("construir", (_s, cmd: Command) => {
    if (cmd.type !== "construir" || !["demoler", "pulir", "muro"].includes(cmd.act)) return;
    c.orden(cmd.act, cmd.x0, cmd.y0, cmd.x1, cmd.y1, cmd.z, cmd.mat, true);
  });
  sim.settleHooks.push(() => c.cuadrar());
  sim.addSystem({ name: "construir", period: TICKS_PER_DAY, offset: 13, run: () => c.podar() });
  sim.saveHooks.set(CONSTRUIR_BLOB, () => c.serialize());
  c.cuadrar();
  return c;
}
