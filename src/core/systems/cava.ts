/**
 * La colonia baja y abre sus salas (pedido de David del 2026-12-24: "siento que los aldeanos no toman la iniciativa
 * solos de comenzar a construir en un nivel abajo cuando por ejemplo estamos arriba al iniciar partida nueva, debo
 * construir yo escaleras para que inicien?"; eligió "Sí, que excaven solos"). Decisión "La colonia baja y abre sus
 * salas" en docs/decisiones.md; ficha 16 de "Construcción: lo hacen ellos, decides tú" en docs/diseno.md; cimiento 13.
 *
 *  - QUÉ CAVA: la BAJADA (una escalera de la superficie, o del nivel de las salas, al de abajo) y las SALAS del plano
 *    (systems/plano.ts): dormitorio, despensa, taller y cuarto de curar cuando la enfermería lo pide; más dormitorios a
 *    medida que crece la gente y, si el nivel ya no da más salas secas, otra bajada. Una sala es un rectángulo chico
 *    (3 × 3 a 5 × 3) con una sola puerta y roca alrededor, pegado a lo ya cavado y alcanzable.
 *  - NECESIDAD Y CAUSA (13a): la bajada y el primer dormitorio, cuando la gente duerme a la intemperie; la despensa,
 *    cuando hay comida al raso; el taller, cuando tallan al borde del fuego; curar, cuando el plano lo pide; más
 *    dormitorios, cuando alguien duerme arriba y el de abajo está lleno. Cada una dice su causa en la barra.
 *  - SE VE ANTES (13c): la sala nace como FANTASMA (lo punteado, `nivel` → `Obras.nivel`) un día antes de picar, con su
 *    línea "Vamos a abrir el dormitorio aquí: …". La tarjeta (`Obras.info` → `info`) dice por qué y ahí, con
 *    ✕ Quitar, ⊘ No aquí y Así no.
 *  - NO ROMPE NADA (13b): nunca donde hay una marca o zona tuya (Aquí no, No pasar, Huerto, el No aquí de las obras),
 *    lo pulido, un muro o una losa, una obra, ni con agua a 2 casillas, encima o un acuífero al lado; las salas son
 *    chicas y con roca alrededor (sin vanos anchos que se derrumben). Lo que el jugador marca encima la desarma.
 *  - LO TUYO VA PRIMERO: picar es poner marcas de Excavar o Escalera (las de siempre, así todo lo demás —trabajos,
 *    oficio, avisos— es lo de siempre), pero de a una o dos, solo cuando no hay excavaciones tuyas pendientes y nunca
 *    con hambre o sed: la comida y el agua van primero.
 *  - EL AJUSTE (13e, "¿Cuánto hacen solos?"): Preguntan todo = solo la bajada, las salas esperan tu sí; Lo básico solos
 *    (de fábrica) = la bajada y las salas del plano, de a una; Hacen mucho = de a dos y dormitorios más grandes.
 *  - LA MUDANZA (13d): con el dormitorio abierto, hasta tres jergones de arriba por día bajan a él (Obras.mudarJergon):
 *    quien dormía ahí lo sigue teniendo; el motivo se dice en la barra.
 *
 * COSTO (cimiento 7): una pasada por día (sistema "cava") que mira una ventana de 25 × 25 casillas alrededor de la
 * bajada y una validación cada CAVA_VALIDAR ticks que recorre solo las celdas de las salas abiertas y los trabajos
 * de excavar. Nada del tamaño del mapa. Estado en el bloque "cava" (JSON, FORMAT 1), que entra en stateHash. Sin azar:
 * orden fijo y empates por índice. Guardar y seguir es igual a no guardar: solo cambia en sus sistemas y sus órdenes.
 */
import { Activity } from "../agents";
import { Mark, Tile, TILE_INFO } from "../map";
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import type { SystemsState } from "./state";
import { TICKS_PER_DAY } from "../calendar";
import { FANTASMA_TICKS, VETO_TICKS } from "./tuning";
import { obrasOf, ObraEstado, type ObraInfo } from "./obras";
import { planoOf } from "./plano";
import { stoneAgeOf, foodLowForHunt } from "./stoneage";
import { aguaOf } from "./agua";
import { construirOf } from "./construir";
import { vistaOf } from "./vista";
import { zonasOf } from "../zonas";
import { HechoTipo } from "../cronica/api";
import { Autonomia, ObraTipo } from "../../content/obras";
import { SalaTipo, SalaRegla, SALA_NOMBRE, SALA_PLANO, SALA_REGLA, CAVA } from "../../content/cava";

export const CAVA_BLOB = "cava";
const FORMAT = 1;
/** Hora del día de la pasada (después de la del plano, tick 150). */
const CAVA_TICK = 170;
/** Cada cuánto se miran las salas abiertas (validez, marcas, fin). */
export const CAVA_VALIDAR = 50;
/** Radio de la ventana de salas alrededor de la bajada (en su nivel). */
const RADIO_SALAS = 12;
/** La bajada, a esta distancia (Chebyshev) del núcleo o del pie anterior. */
const BAJADA_MIN = 2;
const BAJADA_MAX = 8;
const BAJADA_IDEAL = 3;
/** Tope de salas en la lista (una señal de diseño, no del jugador). */
const SALAS_MAX = 48;
/** Jergones que bajan por día al dormitorio. */
const MUDA_DIA = 3;
/**
 * Tope de suelo conexo (sin escaleras) que puede quedar junto en un nivel con una sala nueva: bajo los 25 de la pista
 * del derrumbe y los 30 del suceso (`sala_mayor`, `events/metrics.ts`). Las salas de la colonia nunca juntan una "sala
 * grande": la que no cabe sale de la escalera (que parte) o de una bajada nueva.
 */
const CONEXA_MAX = 24;

/** Largo (hacia adentro desde la puerta) y ancho de cada sala; con "Hacen mucho", el dormitorio crece. */
const MEDIDA: Readonly<Record<number, readonly [number, number]>> = {
  [SalaTipo.Dormir]: [4, 3],
  [SalaTipo.Despensa]: [3, 3],
  [SalaTipo.Taller]: [4, 3],
  [SalaTipo.Curar]: [3, 3],
};
const MEDIDA_MUCHO_DORMIR: readonly [number, number] = [5, 3];

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

const enum Estado {
  Fantasma = 0,
  Cavando = 1,
  Hecha = 2,
}

/** Una sala (o una bajada) que la colonia abre sola. */
export interface Sala {
  id: number;
  t: SalaTipo;
  /** Nivel de las celdas (en una bajada, el de arriba). */
  z: number;
  /** Casillas a cavar, en orden (la puerta primero; en una bajada, [arriba, abajo]). */
  celdas: number[];
  estado: Estado;
  /** Tick en que nació y en que se puede empezar a picar. */
  dia: number;
  inicio: number;
  /** 1: espera tu sí (Preguntan todo o Así no). */
  pide: number;
  r1: SalaRegla;
  r2: SalaRegla;
  causa: string;
}

interface SavedBlock {
  v: number;
  salas: unknown[][];
  marcadas: number[];
  vetadas: [number, number][];
  asiNo: number[];
  hitos: number;
  dichos: number;
  nextId: number;
  mudaDia: number;
  arriba: number;
}

const H_BAJADA = 1;
const H_SALA = 2;
/** Lo que la barra ya dijo (no repetirlo en cada validación). */
const D_PAUSA = 1;
const D_ESPERA = 2;

const modules = new WeakMap<Sim, Cava>();

export function cavaOf(sim: Sim): Cava | undefined {
  return modules.get(sim);
}

export class Cava {
  salas: Sala[] = [];
  /** Casillas con una marca puesta por la colonia (no por el jugador). */
  marcadas = new Set<number>();
  /** Casillas de salas quitadas: no se vuelve a cavar ahí hasta el tick. */
  vetadas = new Map<number, number>();
  /** Tipos de sala que pasaste a pedido ("Así no"). */
  asiNo = new Set<number>();
  hitos = 0;
  dichos = 0;
  nextId = 1;
  /** Día de la última mudanza al dormitorio. */
  mudaDia = -1;
  /** Días seguidos con la mayoría durmiendo a la intemperie (la necesidad de la primera bajada). */
  arriba = 0;
  /** Sube cuando cambia algo que la pantalla dibuja. */
  version = 0;
  private porCelda = new Map<number, Sala>();

  constructor(
    private readonly sim: Sim,
    private readonly st: SystemsState,
    private readonly pf: PathFinder,
  ) {}

  // ---------------------------------------------------------------- lectura

  /** La sala de la casilla (cualquier celda), o undefined. */
  salaEn(i: number): Sala | undefined {
    return this.porCelda.get(i);
  }

  private reindex(): void {
    this.porCelda.clear();
    for (const s of this.salas) if (s.estado !== Estado.Hecha) for (const c of s.celdas) this.porCelda.set(c, s);
    this.version++;
    const ob = obrasOf(this.sim);
    if (ob) ob.version++;
  }

  /** ¿La celda de la sala ya está cavada? (en la bajada: escalera arriba y abajo) */
  private cavada(s: Sala, c: number): boolean {
    const t = this.sim.map.tiles[c];
    if (s.t === SalaTipo.Escalera) return t === Tile.Stair;
    return !TILE_INFO[t].solid;
  }

  /** Las salas abiertas (hechas) de un tipo. */
  hechas(t: SalaTipo): Sala[] {
    return this.salas.filter((s) => s.t === t && s.estado === Estado.Hecha);
  }

  /** Lo que se dibuja: el hueco punteado de lo que falta cavar (forma 0 de `Obras.nivel`). */
  nivel(z: number, out: number[]): void {
    const m = this.sim.map;
    for (const s of this.salas) {
      if (s.estado === Estado.Hecha) continue;
      for (const c of s.celdas) if (m.zOf(c) === z && !this.cavada(s, c)) out.push(m.xOf(c), m.yOf(c), 0, s.estado === Estado.Cavando ? ObraEstado.EnObra : ObraEstado.Fantasma);
    }
  }

  enMarcha(): number {
    let n = 0;
    for (const s of this.salas) if (s.estado !== Estado.Hecha && !s.pide) n++;
    return n;
  }

  /** La tarjeta de la sala de la casilla (la lee `Obras.info`). */
  info(pos: number): ObraInfo | null {
    const s = this.porCelda.get(pos);
    if (!s) return null;
    const T = CAVA.tarjeta;
    let hechas = 0;
    for (const c of s.celdas) if (this.cavada(s, c)) hechas++;
    const espera = s.estado === Estado.Cavando && this.frenada() !== null;
    return {
      nombre: SALA_NOMBRE[s.t] ?? "Sala",
      estado: s.estado === Estado.Fantasma ? "fantasma" : "en obra",
      para: T.para,
      texto: T.texto,
      porque: [s.r1, s.r2].filter((r) => r > 0).map((r) => SALA_REGLA[r] ?? ""),
      causa: s.causa,
      cuando: s.pide ? T.cuandoPide : s.estado === Estado.Fantasma ? T.cuandoFantasma : espera ? T.cuandoEspera : T.cuandoCavando(hechas, s.celdas.length),
      nota: "",
      icono: "⛏",
      cava: true,
      ...(s.pide ? { pide: true } : {}),
      ...(s.t !== SalaTipo.Escalera ? { asiNo: this.asiNo.has(s.t) ? ("quitar" as const) : ("poner" as const) } : {}),
    };
  }

  // ---------------------------------------------------------------- reglas de sitio

  /** ¿Lo puso o lo vedó el jugador (o es de otra obra)? */
  private vedado(i: number): boolean {
    const sim = this.sim;
    const m = sim.map;
    const mk = m.marks[i];
    if (mk !== Mark.None && !this.marcadas.has(i)) return true;
    const v = this.vetadas.get(i);
    if (v !== undefined && v > sim.tick) return true;
    const ob = obrasOf(sim);
    if (ob && (ob.zonaProhibida(i) !== null || ob.obraAt(i))) return true;
    const zk = zonasOf(sim)?.zonaEn(i) ?? null;
    if (zk === "noaqui" || zk === "nopasar" || zk === "huerto") return true;
    const co = construirOf(sim);
    if (co && (co.pulida(i) || co.esMuro(i) || co.losa(i))) return true;
    if (vistaOf(sim)?.ocupa(i)) return true;
    return false;
  }

  /** ¿Hay agua a 2 casillas en su nivel, encima (o encima al lado) o un riesgo de filtración? (13b: nunca hacia el agua) */
  private mojada(i: number): boolean {
    const m = this.sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const z = Math.floor(i / plane),
      x = i % W,
      y = Math.floor((i % plane) / W);
    const tiles = m.tiles;
    for (let yy = Math.max(0, y - 2); yy <= Math.min(H - 1, y + 2); yy++)
      for (let xx = Math.max(0, x - 2); xx <= Math.min(W - 1, x + 2); xx++) if (tiles[z * plane + yy * W + xx] === Tile.Water) return true;
    if (z > 0)
      for (let yy = Math.max(0, y - 1); yy <= Math.min(H - 1, y + 1); yy++)
        for (let xx = Math.max(0, x - 1); xx <= Math.min(W - 1, x + 1); xx++) if (tiles[(z - 1) * plane + yy * W + xx] === Tile.Water) return true;
    return false;
  }

  /** ¿Se puede cavar la celda para una sala? (roca, tierra o mena, libre y seca) */
  private cavable(i: number): boolean {
    const t = this.sim.map.tiles[i];
    if (t !== Tile.Rock && t !== Tile.Soil && t !== Tile.Ore) return false;
    if (this.porCelda.has(i) || this.st.jobs.jobAt[i] >= 0) return false;
    return !this.vedado(i) && !this.mojada(i);
  }

  /**
   * La mejor sala de tipo `t` pegada a lo cavado alrededor de `pie` (nivel de `pie`), o null. `abierto(i)` dice qué
   * cuenta como suelo de donde sale la puerta (en la primera bajada, el pie todavía es roca).
   */
  private buscarSala(t: SalaTipo, pie: number, abierto: ((i: number) => boolean) | null, mucho: boolean): { celdas: number[]; r1: SalaRegla; r2: SalaRegla } | null {
    const sim = this.sim;
    const m = sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const z = Math.floor(pie / plane);
    const px = pie % W,
      py = Math.floor((pie % plane) / W);
    const [L, A] = t === SalaTipo.Dormir && mucho ? MEDIDA_MUCHO_DORMIR : MEDIDA[t];
    const pl = planoOf(sim);
    const talleres = this.salas.filter((s) => s.t === SalaTipo.Taller && s.z === z);
    const dormir = this.salas.filter((s) => s.t === SalaTipo.Dormir && s.z === z);
    let best: { celdas: number[]; r1: SalaRegla; r2: SalaRegla } | null = null;
    let bs = -Infinity;
    const offs = [-(A >> 1), 0, -(A - 1)];
    const celdas: number[] = [];
    // Lo que ya se va a abrir en el nivel (salas sin terminar) cuenta como suelo junto, por las dudas.
    let pendiente = 0;
    for (const s of this.salas) if (s.z === z && s.estado !== Estado.Hecha && s.t !== SalaTipo.Escalera) for (const c of s.celdas) if (m.tiles[c] !== Tile.Open) pendiente++;
    // Sin `abierto`, la puerta sale solo del pie (la primera bajada: el pie todavía es roca).
    const R = abierto ? RADIO_SALAS : 0;
    for (let y = Math.max(1, py - R); y <= Math.min(H - 2, py + R); y++)
      for (let x = Math.max(1, px - R); x <= Math.min(W - 2, px + R); x++) {
        const o = z * plane + y * W + x;
        if (abierto && !abierto(o)) continue;
        let junto = -1; // suelo conexo desde `o` (perezoso: solo si alguna sala cabe)
        for (let d = 0; d < 4; d++) {
          const dx = DX[d],
            dy = DY[d];
          // Perpendicular.
          const qx = -dy,
            qy = dx;
          const door = o + dx + dy * W;
          if (!this.cavable(door)) continue;
          for (const off of offs) {
            celdas.length = 0;
            celdas.push(door);
            let ok = true;
            // La sala y su anillo de roca: k = 0 (fila de la puerta) a L + 1; j = off − 1 a off + A.
            for (let k = 0; k <= L + 1 && ok; k++)
              for (let j = off - 1; j <= off + A && ok; j++) {
                const xx = x + dx * (k + 1) + qx * j,
                  yy = y + dy * (k + 1) + qy * j;
                if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) {
                  ok = false;
                  break;
                }
                const i = z * plane + yy * W + xx;
                if (k === 0 && j === 0) continue; // la puerta
                const dentro = k >= 1 && k <= L && j >= off && j < off + A;
                if (dentro) {
                  if (!this.cavable(i)) ok = false;
                  else celdas.push(i);
                } else {
                  // Anillo: roca, nada abierto (una sola puerta) ni de otra sala; el agua ya la miró `mojada`. Sin hongos:
                  // los recolectan y abren un hueco que junta salas (y la sala grande se derrumba).
                  const tt = m.tiles[i];
                  if (!TILE_INFO[tt].solid || tt === Tile.Water || tt === Tile.Fungus || this.porCelda.has(i)) ok = false;
                }
              }
            if (!ok) continue;
            if (junto < 0) junto = this.conexo(o, CONEXA_MAX + 1);
            if (junto + pendiente + celdas.length > CONEXA_MAX) continue;
            // Puntaje: cerca de la bajada, según el plano, lejos del ruido; empates por la puerta y el orden.
            const cx = x + dx * (1 + ((L + 1) >> 1)) + qx * (off + (A >> 1)),
              cy = y + dy * (1 + ((L + 1) >> 1)) + qy * (off + (A >> 1));
            const centro = z * plane + cy * W + cx;
            const dist = Math.max(Math.abs(cx - px), Math.abs(cy - py));
            let s = 1000 - 8 * dist;
            const pv = pl ? pl.valor(SALA_PLANO[t], centro) : 0;
            s += pv;
            let lejos = true;
            const ruido = t === SalaTipo.Dormir ? talleres : t === SalaTipo.Taller ? dormir : [];
            for (const r of ruido) {
              const c0 = r.celdas[r.celdas.length - 1];
              if (Math.max(Math.abs(m.xOf(c0) - cx), Math.abs(m.yOf(c0) - cy)) <= 6) lejos = false;
            }
            if (!lejos) s -= 40;
            if (s > bs) {
              bs = s;
              const r2 = pv > 0 ? SalaRegla.Plano : lejos && ruido.length ? SalaRegla.LejosTaller : SalaRegla.RocaSana;
              best = { celdas: celdas.slice(), r1: SalaRegla.CercaBajada, r2 };
            }
          }
        }
      }
    return best;
  }

  /**
   * Casillas de suelo conexas en 4 direcciones desde `o` en su nivel (abiertas o huerto, sin escaleras: como
   * `sala_mayor`), contando hasta `tope`. Una escalera o roca da 0.
   */
  private conexo(o: number, tope: number): number {
    const m = this.sim.map;
    const W = m.w,
      plane = W * m.h;
    const suelo = (i: number) => m.tiles[i] === Tile.Open || m.tiles[i] === Tile.Farm;
    if (!suelo(o)) return 0;
    const z = Math.floor(o / plane);
    const visto = new Set<number>([o]);
    const cola = [o];
    for (let h = 0; h < cola.length && visto.size < tope; h++) {
      const i = cola[h];
      const x = i % W,
        y = Math.floor((i % plane) / W);
      for (let d = 0; d < 4; d++) {
        const xx = x + DX[d],
          yy = y + DY[d];
        if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
        const j = z * plane + yy * W + xx;
        if (visto.has(j) || !suelo(j)) continue;
        visto.add(j);
        cola.push(j);
      }
    }
    return visto.size;
  }

  /** La mejor bajada desde el nivel de `centro`, a BAJADA_MIN..BAJADA_MAX de él: [arriba, abajo] en orden de puntaje. */
  private bajadas(centro: number, enComplejo: boolean): number[][] {
    const sim = this.sim;
    const m = sim.map;
    const W = m.w,
      H = m.h,
      plane = W * H;
    const z = Math.floor(centro / plane);
    if (z + 1 >= m.d) return [];
    const cx = centro % W,
      cy = Math.floor((centro % plane) / W);
    const pl = planoOf(sim);
    const out: [number, number, number][] = [];
    for (let y = Math.max(1, cy - BAJADA_MAX); y <= Math.min(H - 2, cy + BAJADA_MAX); y++)
      for (let x = Math.max(1, cx - BAJADA_MAX); x <= Math.min(W - 2, cx + BAJADA_MAX); x++) {
        const d = Math.max(Math.abs(x - cx), Math.abs(y - cy));
        if (d < BAJADA_MIN) continue;
        const top = z * plane + y * W + x;
        if (m.tiles[top] !== Tile.Open || this.vedado(top) || this.st.jobs.jobAt[top] >= 0 || this.porCelda.has(top)) continue;
        if (!this.pf.reachable(centro, top)) continue;
        let fuego = false;
        for (let yy = y - 1; yy <= y + 1 && !fuego; yy++) for (let xx = x - 1; xx <= x + 1; xx++) if (m.tiles[z * plane + yy * W + xx] === Tile.Hearth) fuego = true;
        if (fuego) continue;
        const bot = top + plane;
        if (!this.cavable(bot)) continue;
        // Abajo, roca alrededor (que no se abra a una cueva ni al agua).
        let roca = true;
        for (let k = 0; k < 4; k++) {
          const tt = m.tiles[bot + DX[k] + DY[k] * W];
          if (!TILE_INFO[tt].solid || tt === Tile.Water) roca = false;
        }
        if (!roca && !enComplejo) continue;
        let s = -10 * Math.abs(d - BAJADA_IDEAL);
        if (pl?.enPaso(top)) s += 15;
        if (pl && pl.valor("dormir", top) > 0) s -= 10;
        out.push([s, top, bot]);
      }
    out.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    return out.map((r) => [r[1], r[2]]);
  }

  /** El pie de la bajada más honda que ya existe (alcanzable desde el núcleo), o -1. */
  private pie(): number {
    const sim = this.sim;
    const m = sim.map;
    const plane = m.w * m.h;
    const bajadas = this.hechas(SalaTipo.Escalera).filter((s) => m.tiles[s.celdas[1]] === Tile.Stair);
    if (bajadas.length) {
      let best = bajadas[0];
      for (const s of bajadas) if (s.z > best.z) best = s;
      return best.celdas[1];
    }
    // Una bajada que hizo el jugador cerca del núcleo también sirve ("¿debo construir yo escaleras?": si ya la hiciste,
    // la usan).
    const pl = planoOf(sim);
    if (!pl || pl.nucleo < 0) return -1;
    const n = pl.nucleo;
    const z = m.zOf(n);
    if (z + 1 >= m.d) return -1;
    const nx = m.xOf(n),
      ny = m.yOf(n);
    for (let y = Math.max(0, ny - RADIO_SALAS); y <= Math.min(m.h - 1, ny + RADIO_SALAS); y++)
      for (let x = Math.max(0, nx - RADIO_SALAS); x <= Math.min(m.w - 1, nx + RADIO_SALAS); x++) {
        const i = z * plane + y * m.w + x;
        if (m.tiles[i] === Tile.Stair && m.tiles[i + plane] === Tile.Stair && this.pf.reachable(n, i)) return i + plane;
      }
    return -1;
  }

  // ---------------------------------------------------------------- la pasada del día

  /** N0 vivos y cuántos duermen arriba del nivel `z` (o sin lugar). */
  private gente(z: number): { pop: number; arriba: number } {
    const sim = this.sim;
    const ag = sim.agents;
    const ob = obrasOf(sim);
    ag.tierLists();
    let pop = 0,
      arriba = 0;
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      pop++;
      const c = ob ? ob.lugarAsignado(a) : -1;
      if (c < 0 || sim.map.zOf(c) < z) arriba++;
    }
    return { pop, arriba };
  }

  private autonomia(): number {
    return obrasOf(this.sim)?.autonomia ?? Autonomia.Basico;
  }

  /** Una sala nueva (fantasma) con su línea en la barra. */
  private poner(t: SalaTipo, celdas: number[], r1: SalaRegla, r2: SalaRegla, causa: string, pide: boolean): Sala {
    const sim = this.sim;
    const m = sim.map;
    const s: Sala = { id: this.nextId++, t, z: m.zOf(celdas[0]), celdas, estado: Estado.Fantasma, dia: sim.tick, inicio: sim.tick + FANTASMA_TICKS, pide: pide ? 1 : 0, r1, r2, causa };
    this.salas.push(s);
    this.reindex();
    return s;
  }

  private anunciar(texto: string, pos: number): void {
    const sim = this.sim;
    sim.say(texto);
    const ob = obrasOf(sim);
    if (ob) {
      ob.anuncio = texto;
      ob.anuncioPos = pos;
    }
  }

  /** La pasada del día: la mudanza al dormitorio y, si hace falta, la próxima bajada o sala. */
  planear(): void {
    const sim = this.sim;
    const m = sim.map;
    const pl = planoOf(sim);
    if (!pl || pl.nucleo < 0) return;
    this.mudar();
    if (this.salas.length >= SALAS_MAX) this.olvidarHechas();
    const nivel = this.autonomia();
    const abiertas = this.salas.filter((s) => s.estado !== Estado.Hecha);
    const tope = nivel === Autonomia.Mucho ? 2 : 1;
    if (abiertas.filter((s) => !s.pide).length >= tope) return;
    if (abiertas.some((s) => s.pide)) return; // lo que espera tu sí, primero (no se llena de pedidos)
    const pie = this.pie();
    const nz = m.zOf(pl.nucleo);
    if (pie < 0) {
      // La primera bajada: cuando la mayoría duerme a la intemperie (sin roca encima) un día.
      const g = this.gente(nz + 1);
      if (g.pop === 0 || g.arriba * 2 < g.pop) {
        this.arriba = 0;
        return;
      }
      this.arriba++;
      if (this.arriba < 2) return; // la primera noche ya pasó (la pasada del día 0 es antes de la llegada)
      if (abiertas.some((s) => s.t === SalaTipo.Escalera)) return;
      const causa = CAVA.causa.arriba(g.arriba, g.pop);
      const cands = this.bajadas(pl.nucleo, false);
      const mucho = nivel === Autonomia.Mucho;
      for (const [top, bot] of cands.slice(0, 16)) {
        // Con "Preguntan todo", solo la bajada; si no, la bajada y su dormitorio juntos (un solo fantasma).
        const dorm = nivel === Autonomia.Preguntan ? null : this.buscarSala(SalaTipo.Dormir, bot, null, mucho);
        if (nivel !== Autonomia.Preguntan && !dorm) continue;
        this.poner(SalaTipo.Escalera, [top, bot], SalaRegla.CercaNucleo, pl.enPaso(top) ? SalaRegla.Paso : SalaRegla.RocaSana, causa, false);
        if (dorm) {
          const pide = this.asiNo.has(SalaTipo.Dormir);
          this.poner(SalaTipo.Dormir, dorm.celdas, dorm.r1, dorm.r2, causa, pide);
          this.anunciar(pide ? CAVA.piden(SalaTipo.Dormir, causa) : CAVA.vamosPrimera(causa), top);
        } else this.anunciar(CAVA.vamos(SalaTipo.Escalera, causa), top);
        return;
      }
      // Sin sitio para las dos: solo la bajada (la sala se busca cuando el pie esté abierto).
      if (cands.length) {
        const [top, bot] = cands[0];
        this.poner(SalaTipo.Escalera, [top, bot], SalaRegla.CercaNucleo, SalaRegla.RocaSana, causa, false);
        this.anunciar(CAVA.vamos(SalaTipo.Escalera, causa), top);
      }
      return;
    }
    this.arriba = 0;
    if (abiertas.some((s) => s.t === SalaTipo.Escalera)) return; // la bajada de más abajo, primero
    const zs = m.zOf(pie);
    const g = this.gente(zs);
    // Lo que hace falta, en orden: curar (si lo piden), dormitorio (si alguien duerme arriba y no cabe), despensa,
    // taller y más dormitorios.
    const hay = (t: SalaTipo) => this.salas.some((s) => s.t === t);
    const lleno = () => {
      const ob = obrasOf(sim);
      if (!ob) return false;
      for (const s of this.hechas(SalaTipo.Dormir)) for (const c of s.celdas) if (m.tiles[c] === Tile.Open && !ob.obraAt(c) && ob.sirveJergon(c)) return false;
      for (const s of abiertas) if (s.t === SalaTipo.Dormir) return false;
      return true;
    };
    let quiere: SalaTipo | null = null;
    let causa = "";
    if (pl.pideCurar() && !hay(SalaTipo.Curar)) {
      quiere = SalaTipo.Curar;
      causa = CAVA.causa.curar;
    } else if (g.arriba > 0 && sim.tick >= TICKS_PER_DAY && lleno()) {
      quiere = SalaTipo.Dormir;
      causa = hay(SalaTipo.Dormir) ? CAVA.causa.lleno(g.arriba) : CAVA.causa.arriba(g.arriba, g.pop);
    } else if (hay(SalaTipo.Dormir) && !hay(SalaTipo.Despensa) && sim.stock.food > 0) {
      quiere = SalaTipo.Despensa;
      causa = CAVA.causa.despensa(Math.floor(sim.stock.food));
    } else if (hay(SalaTipo.Despensa) && !hay(SalaTipo.Taller)) {
      const sa = stoneAgeOf(sim);
      const tallas = sa ? sa.tools : 0;
      if (tallas > 0 || g.pop >= 5) {
        quiere = SalaTipo.Taller;
        causa = CAVA.causa.taller(tallas);
      }
    }
    if (quiere === null) return;
    const pideAqui = nivel === Autonomia.Preguntan || this.asiNo.has(quiere);
    const abierto = (i: number) => m.walkable(i) && this.pf.reachable(pie, i);
    const b = this.buscarSala(quiere, pie, abierto, nivel === Autonomia.Mucho);
    if (b) {
      const s = this.poner(quiere, b.celdas, b.r1, b.r2, causa, pideAqui);
      this.anunciar(pideAqui ? CAVA.piden(quiere, causa) : CAVA.vamos(quiere, causa), s.celdas[0]);
      return;
    }
    // El nivel ya no da más salas secas (o juntaría una sala grande que se derrumba): otra bajada, desde lo cavado.
    if (nivel === Autonomia.Preguntan) return;
    const cands = this.bajadas(pie, true);
    if (!cands.length) return;
    const [top, bot] = cands[0];
    this.poner(SalaTipo.Escalera, [top, bot], SalaRegla.CercaBajada, SalaRegla.RocaSana, CAVA.causa.hondo, false);
    this.anunciar(CAVA.vamos(SalaTipo.Escalera, CAVA.causa.hondo), top);
  }

  /** Con la lista llena, se olvidan las salas hechas más viejas (su cuarto sigue en el mapa: lo deduce obras.ts). */
  private olvidarHechas(): void {
    const keep: Sala[] = [];
    let quitar = this.salas.length - SALAS_MAX + 8;
    for (const s of this.salas) {
      if (quitar > 0 && s.estado === Estado.Hecha && s.t !== SalaTipo.Escalera) {
        quitar--;
        continue;
      }
      keep.push(s);
    }
    this.salas = keep;
    this.reindex();
  }

  /** La mudanza: hasta MUDA_DIA jergones de arriba bajan por día a un dormitorio abierto con sitio. */
  mudar(): void {
    const sim = this.sim;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    if (this.mudaDia === day) return;
    const ob = obrasOf(sim);
    if (!ob) return;
    const m = sim.map;
    const dorms = this.hechas(SalaTipo.Dormir);
    if (!dorms.length) return;
    const quien: string[] = [];
    // Los jergones hechos de arriba con alguien que duerme ahí, en orden de casilla.
    const ag = sim.agents;
    const usados = new Set<number>();
    for (let a = 0; a < ag.count; a++) {
      const c = ob.lugarAsignado(a);
      if (c >= 0) usados.add(c);
    }
    const arriba = ob.obras.filter((o) => o.tipo === ObraTipo.Jergon && o.estado === ObraEstado.Hecha && usados.has(o.pos)).map((o) => o.pos).sort((a, b) => a - b);
    for (const pos of arriba) {
      if (quien.length >= MUDA_DIA) break;
      const zo = m.zOf(pos);
      let hecho = false;
      for (const s of dorms) {
        if (s.z <= zo) continue;
        // Del fondo de la sala hacia la puerta: la puerta queda libre para pasar.
        for (let k = s.celdas.length - 1; k >= 1 && !hecho; k--) {
          const c = s.celdas[k];
          if (m.tiles[c] !== Tile.Open || ob.obraAt(c)) continue;
          const o = ob.obraAt(pos);
          const dueno = o ? o.dueno : -1;
          if (ob.mudarJergon(pos, c)) {
            hecho = true;
            quien.push(dueno >= 0 ? (sim.names[dueno] ?? "Alguien").split(" ")[0] : "Alguien");
          }
        }
        if (hecho) break;
      }
    }
    if (!quien.length) return;
    this.mudaDia = day;
    sim.say(quien.length === 1 ? CAVA.muda(quien[0]) : CAVA.mudan(quien.length));
  }

  // ---------------------------------------------------------------- la validación y las marcas

  /** ¿Por qué no ponen marcas nuevas ahora? (null: pueden) */
  private frenada(): "comida" | "tuyas" | null {
    const sim = this.sim;
    if (foodLowForHunt(sim)) return "comida";
    const aq = aguaOf(sim);
    if (aq) {
      const ag = sim.agents;
      let sed = 0,
        vivos = 0;
      for (let a = 0; a < ag.count && a < aq.thirst.length; a++) {
        if (ag.activity[a] === Activity.Dead) continue;
        vivos++;
        if (aq.thirst[a] > 0) sed++;
      }
      if (vivos > 0 && sed * 3 > vivos) return "comida";
    }
    // Lo tuyo va primero: con excavaciones tuyas pendientes, no ponen marcas nuevas.
    const jobs = this.st.jobs;
    for (let id = 0; id < jobs.high; id++) {
      const k = jobs.kind[id];
      const t = jobs.target[id];
      // Las setas que trajo la lluvia (se marcan solas para juntarlas) no son excavaciones.
      if ((k === Mark.Dig || k === Mark.Stair) && t >= 0 && !this.marcadas.has(t) && this.sim.map.tiles[t] !== Tile.Fungus) return "tuyas";
    }
    return null;
  }

  /** Deja la sala: borra sus marcas (las de la colonia) y la saca; `veto`, sus casillas no se cavan en un año. */
  private dejar(s: Sala, veto: boolean): void {
    const m = this.sim.map;
    for (const c of s.celdas) {
      if (this.marcadas.has(c)) {
        if (m.marks[c] === Mark.Dig || m.marks[c] === Mark.Stair) m.clearMark(c);
        this.marcadas.delete(c);
      }
      if (veto) this.vetadas.set(c, this.sim.tick + VETO_TICKS);
    }
    const k = this.salas.indexOf(s);
    if (k >= 0) this.salas.splice(k, 1);
    // La bajada con su primer dormitorio: sin bajada, el dormitorio no tiene puerta.
    if (s.t === SalaTipo.Escalera && s.estado !== Estado.Hecha)
      for (const o of this.salas.slice()) if (o.estado === Estado.Fantasma && o.celdas[0] !== undefined && o.z === s.z + 1 && this.sinPuerta(o, s.celdas[1])) this.dejar(o, false);
    this.reindex();
  }

  /** ¿La sala salía del pie de esa bajada (y no tiene otra puerta abierta)? */
  private sinPuerta(o: Sala, pie: number): boolean {
    const m = this.sim.map;
    const door = o.celdas[0];
    const W = m.w;
    for (let k = 0; k < 4; k++) {
      const nb = door + DX[k] + DY[k] * W;
      if (nb === pie) return true;
    }
    return false;
  }

  /** Cada CAVA_VALIDAR: lo que ya no vale se deja; lo que cumplió su día empieza; se ponen las marcas; lo cavado termina. */
  validar(): void {
    const sim = this.sim;
    const m = sim.map;
    if (!this.salas.length && !this.marcadas.size) return;
    const nivel = this.autonomia();
    let freno: ReturnType<Cava["frenada"]> | undefined;
    const frenoHoy = () => (freno === undefined ? (freno = this.frenada()) : freno);
    let cambio = false;
    for (const s of this.salas.slice()) {
      if (s.estado === Estado.Hecha) continue;
      if (s.pide && nivel !== Autonomia.Preguntan && !this.asiNo.has(s.t)) {
        s.pide = 0;
        s.inicio = Math.max(s.inicio, sim.tick);
        cambio = true;
      }
      // ¿Sigue valiendo? Lo que falta cavar: libre, seco, sin nada tuyo encima; y las marcas de la colonia, puestas.
      let por: string | null = null;
      let veto = false;
      for (let k = 0; k < s.celdas.length && !por; k++) {
        const c = s.celdas[k];
        if (this.cavada(s, c)) {
          this.marcadas.delete(c);
          continue;
        }
        const mk = m.marks[c];
        if (this.marcadas.has(c)) {
          if (mk === Mark.None) {
            por = CAVA.porBorrado;
            veto = true;
          } else if (mk !== Mark.Dig && mk !== Mark.Stair) por = CAVA.porJugador;
          continue;
        }
        if (mk !== Mark.None) {
          // Excavar o Escalera tuyos encima: lo cavas tú (la sala sigue); cualquier otra marca tuya manda.
          if (mk !== Mark.Dig && mk !== Mark.Stair) por = CAVA.porJugador;
          continue;
        }
        if (s.t === SalaTipo.Escalera && k === 0) {
          if (m.tiles[c] !== Tile.Open || this.vedado(c)) por = CAVA.porJugador;
          continue;
        }
        if (this.vedado(c)) por = CAVA.porJugador;
        else if (this.mojada(c)) por = CAVA.porAgua;
        else if (!TILE_INFO[m.tiles[c]].solid) continue;
        else if (m.tiles[c] === Tile.Water) por = CAVA.porAgua;
      }
      if (por) {
        sim.say(CAVA.dejan(s.t, por));
        this.dejar(s, veto);
        cambio = true;
        continue;
      }
      // ¿Terminó?
      if (s.celdas.every((c) => this.cavada(s, c))) {
        this.terminar(s);
        cambio = true;
        continue;
      }
      if (s.pide || sim.tick < s.inicio) continue;
      if (s.estado === Estado.Fantasma) {
        // La sala que sale del pie de una bajada que todavía no está, espera a la bajada.
        if (s.t !== SalaTipo.Escalera && this.salas.some((b) => b.t === SalaTipo.Escalera && b.estado !== Estado.Hecha && b.z === s.z - 1)) continue;
        s.estado = Estado.Cavando;
        cambio = true;
      }
      // Las marcas: de a una (bajada) o dos (sala), donde ya se puede picar, solo sin freno.
      let puestas = 0;
      for (const c of s.celdas) if (this.marcadas.has(c) && !this.cavada(s, c)) puestas++;
      const max = s.t === SalaTipo.Escalera ? 1 : nivel === Autonomia.Mucho ? 3 : 2;
      if (puestas >= max) continue;
      const f = frenoHoy();
      if (f) {
        const bit = f === "comida" ? D_PAUSA : D_ESPERA;
        if (!(this.dichos & bit)) {
          this.dichos |= bit;
          sim.say(f === "comida" ? CAVA.pausa : CAVA.esperan);
        }
        continue;
      }
      this.dichos = 0;
      for (let k = 0; k < s.celdas.length && puestas < max; k++) {
        const c = s.celdas[k];
        if (this.cavada(s, c) || this.marcadas.has(c) || m.marks[c] !== Mark.None || this.st.jobs.jobAt[c] >= 0) continue;
        if (!this.picable(s, k)) continue;
        m.setMark(c, s.t === SalaTipo.Escalera ? Mark.Stair : Mark.Dig);
        this.marcadas.add(c);
        puestas++;
        cambio = true;
      }
    }
    if (cambio) this.reindex();
  }

  /** ¿Ya se puede picar la celda k? (tiene al lado suelo caminable de su nivel; en la bajada, la de arriba ya es escalera) */
  private picable(s: Sala, k: number): boolean {
    const m = this.sim.map;
    const c = s.celdas[k];
    if (s.t === SalaTipo.Escalera) return k === 0 ? m.tiles[c] === Tile.Open : m.tiles[s.celdas[0]] === Tile.Stair;
    const W = m.w,
      plane = W * m.h;
    const x = c % W,
      y = Math.floor((c % plane) / W);
    for (let d = 0; d < 4; d++) {
      const xx = x + DX[d],
        yy = y + DY[d];
      if (xx < 0 || yy < 0 || xx >= W || yy >= m.h) continue;
      if (m.walkable(c + DX[d] + DY[d] * W)) return true;
    }
    return false;
  }

  /** La sala quedó cavada: se dice, la primera va a la crónica y el dormitorio recibe a los de arriba. */
  private terminar(s: Sala): void {
    const sim = this.sim;
    s.estado = Estado.Hecha;
    for (const c of s.celdas) this.marcadas.delete(c);
    sim.say(CAVA.hecha(s.t));
    if (s.t === SalaTipo.Escalera && !(this.hitos & H_BAJADA)) {
      this.hitos |= H_BAJADA;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "obra:bajada", x: CAVA.cronicaBajada });
    } else if (s.t !== SalaTipo.Escalera && !(this.hitos & H_SALA)) {
      this.hitos |= H_SALA;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "obra:sala", x: CAVA.cronicaSala(s.t) });
    }
  }

  // ---------------------------------------------------------------- órdenes (desde la tarjeta, por obras.ts)

  quitar(pos: number): boolean {
    const s = this.porCelda.get(pos);
    if (!s) return false;
    this.dejar(s, true);
    this.sim.say(CAVA.quitada(s.t));
    return true;
  }

  si(pos: number): boolean {
    const s = this.porCelda.get(pos);
    if (!s || !s.pide) return false;
    s.pide = 0;
    s.inicio = this.sim.tick;
    this.reindex();
    this.sim.say(CAVA.si);
    return true;
  }

  /** "Así no" (on): ese tipo de sala pasa a pedirse; "Que lo hagan solos" (off): vuelve a hacerse solo. */
  cambiarAsiNo(pos: number, on: boolean): boolean {
    const s = this.porCelda.get(pos);
    if (!s || s.t === SalaTipo.Escalera) return false;
    if (on) {
      if (this.asiNo.has(s.t)) return false;
      this.asiNo.add(s.t);
      for (const o of this.salas)
        if (o.t === s.t && o.estado === Estado.Fantasma) o.pide = 1;
      this.sim.say(CAVA.asiNo(s.t));
    } else {
      if (!this.asiNo.delete(s.t)) return false;
      this.sim.say(CAVA.solos(s.t));
    }
    this.reindex();
    return true;
  }

  /** "No aquí" sobre una sala (obras.ts ya pintó la zona): se deja sin veto propio (la zona ya veda). */
  noAqui(pos: number): boolean {
    const s = this.porCelda.get(pos);
    if (!s) return false;
    this.dejar(s, false);
    return true;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const o: SavedBlock = {
      v: FORMAT,
      salas: this.salas.map((s) => [s.id, s.t, s.z, s.estado, s.dia, s.inicio, s.pide, s.r1, s.r2, s.causa, s.celdas]),
      marcadas: [...this.marcadas].sort((a, b) => a - b),
      vetadas: [...this.vetadas].filter(([, t]) => t > this.sim.tick).sort((a, b) => a[0] - b[0]),
      asiNo: [...this.asiNo].sort((a, b) => a - b),
      hitos: this.hitos,
      dichos: this.dichos,
      nextId: this.nextId,
      mudaDia: this.mudaDia,
      arriba: this.arriba,
    };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseCavaBlob(buf);
    const m = this.sim.map;
    const ok = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < m.size;
    const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : 0);
    this.salas = [];
    for (const r of o.salas) {
      if (!Array.isArray(r) || r.length < 11) continue;
      const t = int(r[1]);
      const celdas = Array.isArray(r[10]) ? (r[10] as unknown[]).filter(ok) : [];
      if (t < SalaTipo.Escalera || t > SalaTipo.Curar || !celdas.length) continue;
      const e = int(r[3]);
      this.salas.push({ id: int(r[0]), t, z: int(r[2]), estado: (e >= 0 && e <= 2 ? e : 0) as Estado, dia: int(r[4]), inicio: int(r[5]), pide: r[6] === 1 ? 1 : 0, r1: int(r[7]) as SalaRegla, r2: int(r[8]) as SalaRegla, causa: typeof r[9] === "string" ? r[9] : "", celdas });
    }
    this.marcadas = new Set(o.marcadas.filter(ok));
    this.vetadas = new Map(o.vetadas.filter((v) => Array.isArray(v) && ok(v[0]) && Number.isInteger(v[1])));
    this.asiNo = new Set(o.asiNo.filter((t) => Number.isInteger(t)));
    this.hitos = o.hitos | 0;
    this.dichos = o.dichos | 0;
    this.nextId = Math.max(1, o.nextId | 0);
    this.mudaDia = o.mudaDia | 0;
    this.arriba = o.arriba | 0;
    this.reindex();
  }
}

/** Valida un bloque "cava" (lanza si está dañado). */
export function parseCavaBlob(buf: ArrayBuffer): SavedBlock {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedBlock>;
  if (!o || typeof o !== "object" || o.v !== FORMAT) throw new Error("bloque de la colonia que cava inválido");
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);
  return {
    v: FORMAT,
    salas: arr<unknown[]>(o.salas),
    marcadas: arr<number>(o.marcadas),
    vetadas: arr<[number, number]>(o.vetadas),
    asiNo: arr<number>(o.asiNo),
    hitos: num(o.hitos, 0),
    dichos: num(o.dichos, 0),
    nextId: num(o.nextId, 1),
    mudaDia: num(o.mudaDia, -1),
    arriba: num(o.arriba, 0),
  };
}

/** Instala la colonia que cava: la pasada del día, la validación, el gancho de las obras y el bloque de guardado. */
export function installCava(sim: Sim, st: SystemsState, pf: PathFinder): Cava {
  const cv = new Cava(sim, st, pf);
  modules.set(sim, cv);
  const blob = sim.restoreBlobs?.[CAVA_BLOB];
  if (blob) {
    cv.restore(blob);
    delete sim.restoreBlobs![CAVA_BLOB];
  }
  const ob = obrasOf(sim);
  if (ob)
    ob.cavaHook = {
      info: (p) => cv.info(p),
      quitar: (p) => cv.quitar(p),
      si: (p) => cv.si(p),
      asiNo: (p, on) => cv.cambiarAsiNo(p, on),
      noAqui: (p) => cv.noAqui(p),
      nivel: (z, out) => cv.nivel(z, out),
      enMarcha: () => cv.enMarcha(),
    };
  sim.addSystem({ name: "cava", period: TICKS_PER_DAY, offset: (TICKS_PER_DAY - CAVA_TICK) % TICKS_PER_DAY, run: () => cv.planear() });
  sim.addSystem({ name: "cava-validar", period: CAVA_VALIDAR, offset: 17, run: () => cv.validar() });
  sim.saveHooks.set(CAVA_BLOB, () => cv.serialize());
  return cv;
}
