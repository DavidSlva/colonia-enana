/**
 * Fase 9, tramo 9b: los forasteros hostiles en el mapa local (docs/diseno.md, "Fase 9", regla 8 y "Lo que cuesta").
 * No son agentes: un grupo es un registro chico (bando, cabezas, comida, fase) y lo que se ve sale de un solo CAMPO
 * DE MARCHA por grupo, un camino por la superficie desde el borde hasta la boca, calculado una vez con un BFS sobre
 * z = 0 (sin caminos por luchador). La posición de cada uno es una función del tick: la simulación solo guarda los
 * ticks de llegada, de acampar y de irse, así guardar y seguir es igual a no guardar y el camino no entra en el
 * guardado (se rehace al cargar, igual, porque sale del mapa).
 */
import type { JefeH } from "../batalla/jefes";
import type { GameMap } from "../map";
import type { BandoId, GrupoResumido } from "../guerra/api";
import type { Creencia, Decision } from "../batalla/pensar";

/** Fases de un grupo hostil. */
export const enum FaseHostil {
  /** Entra por el borde y camina al campamento. */
  Llegan = 0,
  /** Acampa frente a la boca y espera la postura. */
  Acampan = 1,
  /** Asedio (la boca cerrada): un choque por día contra la puerta o la barricada. */
  Asedian = 2,
  /** Choque en curso (salir al paso o la boca rota). */
  Chocan = 3,
  /** Se retiran hacia el borde. */
  Retiran = 4,
  /** Se fueron (se borra al día siguiente). */
  Fuera = 5,
}

/** Ticks por casilla de marcha. */
export const TICKS_POR_PASO = 12;
/** Casillas del campamento a la boca, y del frente del campo a la boca. */
export const CAMP_DIST = 12;
export const FRENTE_DIST = 4;
/** Enemigos que se dibujan como mucho (W10: el resto es "y 30 más" en su tarjeta). */
export const DIBUJA_MAX = 40;

/** Un grupo hostil (se guarda en el bloque "defensa"). */
export interface Hostil {
  id: number;
  bando: BandoId;
  guerra: number;
  nombre: string;
  /** La razón en una frase (la de 9a, la de la hueste de la 8c o la de la bestia). */
  razon: string;
  /** Lo que piden para irse (piedra y mineral, como la hueste de la 8c); 0 y 0: nada (venganza o bestia). */
  piedra: number;
  mineral: number;
  /** Sequías, parte 4: comida que piden (la hueste del hambre; sin el campo, nada). */
  pideComida?: number;
  /** El grupo con su fuerza (cabezas, fuerza total, aguante inicial, jefe con nombre). */
  grupo: GrupoResumido;
  /** Comida que les queda, en horas. */
  comida: number;
  fase: FaseHostil;
  /** Tick en que entraron, en que llegan al campamento, en que empezó la fase actual. */
  t0: number;
  tCamp: number;
  tFase: number;
  /** Borde por el que entran: 0 norte, 1 este, 2 sur, 3 oeste. */
  borde: number;
  /** Casilla de la boca que buscan (la más débil al cerrar). */
  boca: number;
  /** Casillas del campamento y del frente del campo (salen del camino al llegar y se guardan). */
  camp: number;
  frente: number;
  /** Carta de la postura (−1 ninguna) y postura elegida ("" todavía no). */
  card: number;
  postura: "" | "cerrar" | "salir" | "tratar";
  /** Día del último choque (nunca más de uno por día con el mismo enemigo). */
  diaChoque: number;
  /** Choques, días de asedio, caídos que dejaron, bajas (graves y de muerte) que sufrieron. */
  choques: number;
  dias: number;
  bajas: number;
  /** Lo que llevan saqueado (vuelve si ceden). */
  llevan: { comida: number; piedra: number; mineral: number };
  /** Bestia: sin enviado ni términos (no se trata). */
  bestia: boolean;
  /**
   * La guerra, parte 3 (el enemigo piensa; solo los que no son bestias, desde su llegada; una partida guardada antes
   * sigue sin ellos, como en la parte 2): lo que saben (`cr`), su plan de ahora (`pl`: plan, boca, desde qué tick, y
   * `g` = 1 tras un golpe grave, que los hace pensar de nuevo), lo que decidieron (`dec`, tope `PENSAR.decisionesMax`),
   * desde cuándo exploran (`tx`, −1 nadie), el último grito (`gr`), cuántos eran al llegar (`n0`) y las trampas que les
   * saltaron sin saber (`ts`).
   */
  cr?: Creencia;
  pl?: { plan: number; obj: number; t: number; g: number };
  dec?: Decision[];
  tx?: number;
  gr?: number;
  n0?: number;
  ts?: string[];
  /**
   * La guerra, parte 4 (Desquiciado): el túnel que cavan (`cv`: casilla de arriba, la boca junto a la que cavan y las
   * horas de pico que faltan), las bocas donde probaron y no se pudo (`nc`) y el último día en que quemaron (`qd`).
   * Solo existen si pasó: sin ellos el bloque es el de antes.
   */
  cv?: { s: number; b: number; h: number; c?: 1; o?: 1 };
  nc?: number[];
  qd?: number;
  /**
   * La guerra, parte 6 (bajo tierra; solo si pasó): en `cv`, `c` = cavan callados (aprendieron: les cortaron un túnel
   * o les falló cavar) y `o` = ya los oímos; `fu` = la puerta de madera que arde (casilla de la boca, horas que le
   * quedan); `cm` = les hundimos un túnel en esta guerra.
   */
  fu?: { b: number; h: number };
  cm?: 1;
  /**
   * La guerra, parte 7 (jefes con carácter y memoria): su jefe, con nombre, carácter, rasgos, lo que recuerda de otras
   * guerras contra nosotros y cómo le va en esta. Solo las huestes de un pueblo llegadas desde la parte 7 (no las bestias):
   * con alguno el bloque "defensa" pasa a FORMAT 3.
   */
  jf?: JefeH;
  /**
   * La guerra, parte 8 (la guerra de cada era): las eras con que pelean [nuestra al llegar, la suya], fijas para toda
   * la guerra con esta hueste. Sin el campo (llegada antes, o sin el módulo de las eras), la batalla de antes.
   */
  er?: number[];
}

/** Un camino de marcha: casillas desde el borde hasta la boca (inclusive). */
export interface Marcha {
  pasos: Int32Array;
}

/**
 * El campo de marcha del grupo: BFS sobre la superficie (z = 0) desde la boca hasta el borde pedido. O(casillas de la
 * superficie), una vez por grupo. Si no hay camino al borde (la boca en un pozo cerrado), sale el más cercano al
 * borde de lo alcanzado; si la boca no es de la superficie, se usa su columna en z = 0.
 */
export function marchaDe(m: GameMap, boca: number, borde: number): Marcha {
  const W = m.w,
    H = m.h,
    P = W * H;
  const start = boca % P;
  const prev = new Int32Array(P).fill(-2);
  const cola = new Int32Array(P);
  let qh = 0,
    qt = 0;
  prev[start] = -1;
  cola[qt++] = start;
  let mejor = start,
    mejorD = distBorde(start, W, H, borde);
  while (qh < qt) {
    const i = cola[qh++];
    const d = distBorde(i, W, H, borde);
    if (d < mejorD) {
      mejorD = d;
      mejor = i;
      if (d === 0) break;
    }
    const x = i % W,
      y = (i / W) | 0;
    // Orden fijo de vecinas: N, E, S, O (determinista).
    if (y > 0) visitar(i - W);
    if (x < W - 1) visitar(i + 1);
    if (y < H - 1) visitar(i + W);
    if (x > 0) visitar(i - 1);
  }
  function visitar(j: number): void {
    if (prev[j] !== -2 || !m.walkable(j)) return;
    prev[j] = cola[qh - 1];
    cola[qt++] = j;
  }
  const out: number[] = [];
  for (let i = mejor; i >= 0; i = prev[i]) out.push(i);
  return { pasos: Int32Array.from(out) };
}

function distBorde(i: number, W: number, H: number, borde: number): number {
  const x = i % W,
    y = (i / W) | 0;
  return borde === 0 ? y : borde === 1 ? W - 1 - x : borde === 2 ? H - 1 - y : x;
}

/** Casilla del campamento (a CAMP_DIST de la boca por el camino) y del frente del campo. */
export function campDe(mar: Marcha): number {
  const n = mar.pasos.length;
  return mar.pasos[Math.max(0, n - 1 - CAMP_DIST)];
}
export function frenteDe(mar: Marcha): number {
  const n = mar.pasos.length;
  return mar.pasos[Math.max(0, n - 1 - FRENTE_DIST)];
}

/** Ticks que tarda en llegar al campamento. */
export function ticksAlCamp(mar: Marcha): number {
  return Math.max(1, mar.pasos.length - CAMP_DIST) * TICKS_POR_PASO;
}

/**
 * Dónde está el enemigo k del grupo en el tick `t` (casilla de la superficie). Van en fila por el camino; acampados,
 * alrededor del campamento; chocando, en el frente; retirándose, de vuelta por el camino. Puro: no toca el estado.
 */
export function posEnemigo(h: Hostil, mar: Marcha, k: number, t: number, W: number): number {
  const n = mar.pasos.length;
  const camp = Math.max(0, n - 1 - CAMP_DIST);
  const fila = (paso: number) => mar.pasos[Math.max(0, Math.min(n - 1, paso))];
  const alrededor = (c: number, r: number) => {
    const ang = k * 2.4;
    const rr = 1 + (k % r);
    const dx = Math.round(Math.cos(ang) * rr),
      dy = Math.round(Math.sin(ang) * rr);
    return c + dy * W + dx;
  };
  switch (h.fase) {
    case FaseHostil.Llegan:
      return fila(Math.floor((t - h.t0) / TICKS_POR_PASO) - k * 2);
    case FaseHostil.Acampan:
    case FaseHostil.Asedian:
      return alrededor(fila(camp), 3);
    case FaseHostil.Chocan:
      return alrededor(fila(h.postura === "salir" ? n - 1 - FRENTE_DIST : n - 2), 2);
    case FaseHostil.Retiran:
      return fila(camp - Math.floor((t - h.tFase) / TICKS_POR_PASO) + k * 2);
    default:
      return -1;
  }
}
