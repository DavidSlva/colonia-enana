/**
 * Vista 3D (tramo 2): la parte del worker del juego. Solo lee el mapa y arma, por foto, los bloques de TRES_B×TRES_B
 * casillas de un nivel que la pantalla 3D no tiene al día (TresFoto en core/protocol.ts).
 *
 * - Qué cambió: los registros del mapa. `tileLog` (lo que pasó por `setTile`) y `vistaLog` (marcas y materiales:
 *   `setMark`, `clearMark`, `setMat`). Sin huella ni recorrido del mapa: el costo es proporcional a lo que cambió.
 *   Si un registro se desbordó (más cambios entre dos fotos que su tamaño) o el mapa es otro (partida nueva o
 *   cargada), todos los bloques pasan a "no al día".
 * - Qué se manda: solo los bloques no al día de los niveles que la pantalla pidió (`pedir`: los visibles y uno de
 *   cada lado, que el mallado mira), los más cercanos al centro de la vista primero y como mucho `max` por foto.
 *   Lo de los niveles que no se ven queda pendiente hasta que se vean (mapas grandes, cimiento 11).
 *
 * Solo lee: no toca la partida (guardar y seguir, stateHash). El estado de aquí es de la pantalla y no se guarda.
 */
import { Tile, TILE_LOG_SIZE, VISTA_LOG_SIZE, type GameMap } from "../core/map";
import { TRES_B, TRES_ERA, TRES_GRABADA, TRES_LOSA, TRES_MARCO, TRES_PULIDA, type TresFoto } from "../core/protocol";

/** Bloques como mucho por foto (≈ 0,8 MB con 16×16×3 bytes): el resto va en las fotos siguientes. */
export const TRES_MAX_BLOQUES = 1024;

export class TresEstado {
  mapa: GameMap | null = null;
  tileSeq = 0;
  vistaSeq = 0;
  /** 1 = la pantalla tiene el bloque al día. */
  alDia = new Uint8Array(0);
  bw = 0;
  bh = 0;
  z0 = 0;
  z1 = 1 << 20;
  cx = 0;
  cy = 0;
  /**
   * Muros, parte 2: el valor con que se mandaron los muros (1 + era) cuando la era es una sola para todos; al cambiar,
   * sus bloques se mandan de nuevo. −1: cada obra con su era (parte 5).
   */
  muroValor = MURO_PIEDRA_VIVA;
  /** Muros, parte 5: la era de cada muro y losa mandada (solo las de era > 0) y la versión de Construir con que se miró. */
  erasVistas = new Map<number, number>();
  erasVer = -1;
  /** Muros, parte 3: las losas mandadas (una losa de "piedra suelta" no cambia el material: se nota aquí) y su versión. */
  losasVistas = new Set<number>();
  losasVer = -1;
  /**
   * Muros, parte 4: los acabados mandados que no cambian la casilla ni el material (pared pulida o grabada, boca de una
   * sala con su marco): casilla → bits (TRES_PULIDA | TRES_GRABADA en la roca, TRES_MARCO en lo abierto). Se rehacen
   * cuando sube la versión de Construir o la de la cava.
   */
  acabVistos = new Map<number, number>();
  acabVer = -1;
  cavaVer = -1;
  /** Niveles pedidos (los visibles ± 1) y el centro de la vista en casillas. Sin datos: todos. */
  pedir(z0?: number, z1?: number, cx?: number, cy?: number): void {
    if (typeof z0 === "number" && typeof z1 === "number" && z1 >= z0) { this.z0 = z0 | 0; this.z1 = z1 | 0; }
    if (typeof cx === "number" && typeof cy === "number") { this.cx = cx; this.cy = cy; }
  }
}

function bloqueDe(st: TresEstado, m: GameMap, i: number): number {
  const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
  return (z * st.bh + ((y / TRES_B) | 0)) * st.bw + ((x / TRES_B) | 0);
}

/** Pasa a "no al día" los bloques que tocaron los registros del mapa desde la última vez. */
export function anotarCambios(st: TresEstado, m: GameMap): void {
  // Un mapa nuevo, o el mismo que creció hacia abajo (6c-3, src/core/marco): todo de nuevo.
  if (st.mapa !== m || st.alDia.length !== st.bw * st.bh * m.d) {
    st.mapa = m;
    st.bw = Math.ceil(m.w / TRES_B);
    st.bh = Math.ceil(m.h / TRES_B);
    st.alDia = new Uint8Array(st.bw * st.bh * m.d);
    st.losasVistas = new Set();
    st.losasVer = -1;
    st.acabVistos = new Map();
    st.acabVer = st.cavaVer = -1;
    st.erasVistas = new Map();
    st.erasVer = -1;
    st.tileSeq = m.tileSeq;
    st.vistaSeq = m.vistaSeq;
    return;
  }
  if (m.tileSeq - st.tileSeq > TILE_LOG_SIZE || m.vistaSeq - st.vistaSeq > VISTA_LOG_SIZE) st.alDia.fill(0);
  else {
    for (let s = st.tileSeq; s < m.tileSeq; s++) st.alDia[bloqueDe(st, m, m.tileLog[s & (TILE_LOG_SIZE - 1)])] = 0;
    for (let s = st.vistaSeq; s < m.vistaSeq; s++) st.alDia[bloqueDe(st, m, m.vistaLog[s & (VISTA_LOG_SIZE - 1)])] = 0;
  }
  st.tileSeq = m.tileSeq;
  st.vistaSeq = m.vistaSeq;
}

/** Ids de los bloques a mandar ahora (y los marca al día): niveles pedidos, los cercanos al centro primero. */
export function elegirBloques(st: TresEstado, m: GameMap, max = TRES_MAX_BLOQUES): Uint32Array {
  const z0 = Math.max(0, st.z0), z1 = Math.min(m.d - 1, st.z1);
  const plano = st.bw * st.bh;
  const ccx = st.cx / TRES_B - 0.5, ccy = st.cy / TRES_B - 0.5;
  const cand: number[] = [];
  for (let z = z0; z <= z1; z++)
    for (let b = z * plano, fin = b + plano; b < fin; b++) if (!st.alDia[b]) cand.push(b);
  if (cand.length > max) {
    const dist = (b: number) => {
      const r = b % plano;
      return (r % st.bw - ccx) ** 2 + (((r / st.bw) | 0) - ccy) ** 2;
    };
    cand.sort((a, b) => dist(a) - dist(b) || a - b);
    cand.length = max;
    cand.sort((a, b) => a - b);
  }
  const ids = Uint32Array.from(cand);
  for (const b of ids) st.alDia[b] = 1;
  return ids;
}

/** Copia las casillas, materiales y marcas de los bloques `ids` (TRES_B² seguidas por bloque). */
export function copiarBloques(m: GameMap, bw: number, bh: number, ids: Uint32Array): { tiles: Uint8Array; mats: Uint8Array; marks: Uint8Array } {
  const n = TRES_B * TRES_B;
  const tiles = new Uint8Array(ids.length * n), mats = new Uint8Array(ids.length * n), marks = new Uint8Array(ids.length * n);
  for (let k = 0; k < ids.length; k++) {
    const b = ids[k];
    const z = Math.floor(b / (bw * bh)), by = Math.floor((b % (bw * bh)) / bw), bx = b % bw;
    for (let yy = 0; yy < TRES_B; yy++) {
      const y = by * TRES_B + yy;
      if (y >= m.h) break;
      const x0 = bx * TRES_B, ancho = Math.min(TRES_B, m.w - x0);
      const i = (z * m.h + y) * m.w + x0, o = k * n + yy * TRES_B;
      tiles.set(m.tiles.subarray(i, i + ancho), o);
      mats.set(m.mats.subarray(i, i + ancho), o);
      marks.set(m.marks.subarray(i, i + ancho), o);
    }
  }
  return { tiles, mats, marks };
}

/**
 * Valor de un muro levantado en `TresFoto.muros`: 1 + la era con que se dibuja (la vista elige el estilo con `estiloDe`,
 * que cae al más cercano con dibujo). Desde la parte 5, la era de cada muro (`Construir.eraDe`).
 */
export const MURO_PIEDRA_VIVA = 1;
export const muroDeEra = (era: number): number => 1 + Math.max(0, Math.min(TRES_ERA - 1, era | 0));
/** Muros, parte 3: valor de un suelo de losas en `TresFoto.muros` (TRES_LOSA + la era con que se dibuja). */
export const losaDeEra = (era: number): number => TRES_LOSA + Math.max(0, Math.min(TRES_ERA, era | 0));

/**
 * Muros, parte 4 ("Salas bajo tierra"): lo que la foto 3D necesita de los acabados que no cambian la casilla. `pulidas`
 * y `grabados` son los de `Construir` (casilla → tipo al pulirse / grabado con su tipo); `puertas`, la boca (primera
 * celda) de cada sala hecha de la cava; `ver`, algo que cambia cuando cambian (versiones de Construir y de la cava).
 */
export interface AcabadosFoto {
  pulidas?: ReadonlyMap<number, number>;
  grabados?: ReadonlyMap<number, { t: number }>;
  puertas?: readonly number[];
}

const ES_BOCA = 256;
/** Los bits de acabado de cada casilla (sin la era): la pared pulida o grabada bajo tierra y la boca de sala abierta. */
export function acabadosDe(m: GameMap, a: AcabadosFoto): Map<number, number> {
  const out = new Map<number, number>();
  const plano = m.w * m.h;
  if (a.pulidas) for (const [i, t] of a.pulidas) {
    if (i < plano || m.tiles[i] !== t || (t !== Tile.Rock && t !== Tile.Ore)) continue;
    const g = a.grabados?.get(i);
    out.set(i, TRES_PULIDA | (g && g.t === t ? TRES_GRABADA : 0));
  }
  // TRES_MARCO vale lo mismo que TRES_PULIDA (cada uno en su clase de casilla): la boca lleva además ES_BOCA (no viaja)
  // para que una pared pulida que se picó no pase por boca hasta la próxima cuenta.
  if (a.puertas) for (const i of a.puertas) if (m.tiles[i] === Tile.Open) out.set(i, TRES_MARCO | ES_BOCA);
  return out;
}

/**
 * Muros de verdad, parte 1: el arreglo `muros` de los bloques `ids` (TRES_B² por bloque, como `copiarBloques`), o
 * undefined si ninguno tiene un muro levantado. Recorre los muros (cientos), no el mapa. Un muro nuevo o quitado
 * cambia su casilla por `setTile`, así que su bloque ya viene en `ids`.
 */
export function murosDeBloques(m: GameMap, bw: number, bh: number, ids: Uint32Array, muros: ReadonlySet<number> | undefined, valor = MURO_PIEDRA_VIVA,
  losas?: Iterable<number>, valorLosa = losaDeEra(0), acab?: ReadonlyMap<number, number>, eraDe?: (i: number) => number): Uint8Array | undefined {
  if ((!muros || !muros.size) && !losas && (!acab || !acab.size) || !ids.length) return undefined;
  const n = TRES_B * TRES_B;
  const pos = new Map<number, number>();
  for (let k = 0; k < ids.length; k++) pos.set(ids[k], k);
  let out: Uint8Array | undefined;
  const poner = (i: number, v: number) => {
    const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
    const k = pos.get((z * bh + ((y / TRES_B) | 0)) * bw + ((x / TRES_B) | 0));
    if (k === undefined) return;
    (out ??= new Uint8Array(ids.length * n))[k * n + (y % TRES_B) * TRES_B + (x % TRES_B)] |= v;
  };
  // Muros, parte 5: con `eraDe`, cada muro y cada losa con su era.
  if (muros) for (const i of muros) if (m.tiles[i] === Tile.Rock) poner(i, eraDe ? muroDeEra(eraDe(i)) : valor);
  // Muros, parte 3: los suelos de losas (casilla abierta).
  if (losas) for (const i of losas) if (m.tiles[i] === Tile.Open) poner(i, eraDe ? losaDeEra(eraDe(i)) : valorLosa);
  // Muros, parte 4: pared pulida o grabada (roca o mena) y boca de sala (abierta), si la casilla sigue siendo eso.
  if (acab) for (const [i, b] of acab) {
    const t = m.tiles[i];
    if (b & ES_BOCA ? t === Tile.Open : t === Tile.Rock || t === Tile.Ore) poner(i, b & 255);
  }
  return out;
}

/**
 * La parte 3D de la foto. `agents`: los colonos de los niveles pedidos (como `Snapshot.agents`). `muros`: los de
 * `Construir`; `era`: un número, la misma para todos (Muros, parte 2; si cambia, se reenvían los bloques con muros), o
 * la era de cada muro y losa (parte 5, `Construir.eraDe`: sin dato, 0), que se compara con lo mandado cuando sube
 * `losasVer` (la versión de Construir: renovar una obra no cambia su casilla).
 */
export function tresFoto(st: TresEstado, m: GameMap, posOf: (agent: number) => number, agents: Int16Array, stride: number, idOff: number,
  faunaAt: (z: number) => Int16Array, hearthsAt: (z: number) => Int16Array, muros?: ReadonlySet<number>, era: number | ReadonlyMap<number, number> = 0,
  losas?: ReadonlyMap<number, unknown>, losasVer = -1, acab?: AcabadosFoto, cavaVer = -1): TresFoto {
  const t0 = performance.now();
  anotarCambios(st, m);
  const fija = typeof era === "number" ? era : null;
  const valor = fija === null ? -1 : muroDeEra(fija);
  if (valor !== st.muroValor) {
    st.muroValor = valor;
    if (muros) for (const i of muros) st.alDia[bloqueDe(st, m, i)] = 0;
    for (const i of st.losasVistas) st.alDia[bloqueDe(st, m, i)] = 0;
    st.erasVistas = new Map();
    st.erasVer = -1;
  }
  // Muros, parte 5: la era de cada obra; renovar no cambia la casilla: se compara con lo mandado cuando sube la versión.
  const eras = fija === null ? (era as ReadonlyMap<number, number>) : null;
  if (eras && losasVer !== st.erasVer) {
    st.erasVer = losasVer;
    const ahora = new Map<number, number>();
    for (const [i, e] of eras) if (e > 0 && (muros?.has(i) || losas?.has(i))) ahora.set(i, e);
    for (const [i, e] of ahora) if (st.erasVistas.get(i) !== e) st.alDia[bloqueDe(st, m, i)] = 0;
    for (const i of st.erasVistas.keys()) if (!ahora.has(i)) st.alDia[bloqueDe(st, m, i)] = 0;
    st.erasVistas = ahora;
  }
  // Muros, parte 4: pulir, grabar o abrir una sala no cambia la casilla: se compara con lo mandado cuando sube la
  // versión de Construir o de la cava (cientos de casillas, no el mapa).
  if (acab && (losasVer !== st.acabVer || cavaVer !== st.cavaVer)) {
    st.acabVer = losasVer; st.cavaVer = cavaVer;
    const ahora = acabadosDe(m, acab);
    for (const [i, b] of ahora) if (st.acabVistos.get(i) !== b) st.alDia[bloqueDe(st, m, i)] = 0;
    for (const i of st.acabVistos.keys()) if (!ahora.has(i)) st.alDia[bloqueDe(st, m, i)] = 0;
    st.acabVistos = ahora;
  }
  // Muros, parte 3: una losa puesta o quitada sin cambiar el material no pasa por los registros del mapa: se compara con
  // las mandadas cuando sube la versión de Construir (cientos de casillas, no el mapa).
  if (losas && losasVer !== st.losasVer) {
    st.losasVer = losasVer;
    const ahora = new Set<number>();
    for (const i of losas.keys()) if (m.tiles[i] === Tile.Open) ahora.add(i);
    for (const i of ahora) if (!st.losasVistas.has(i)) st.alDia[bloqueDe(st, m, i)] = 0;
    for (const i of st.losasVistas) if (!ahora.has(i)) st.alDia[bloqueDe(st, m, i)] = 0;
    st.losasVistas = ahora;
  }
  const ids = elegirBloques(st, m);
  const { tiles, mats, marks } = copiarBloques(m, st.bw, st.bh, ids);
  const ev = st.erasVistas;
  const mu = fija === null
    ? murosDeBloques(m, st.bw, st.bh, ids, muros, MURO_PIEDRA_VIVA, losas ? st.losasVistas : undefined, losaDeEra(0), acab ? st.acabVistos : undefined, (i) => ev.get(i) ?? 0)
    : murosDeBloques(m, st.bw, st.bh, ids, muros, valor, losas ? st.losasVistas : undefined, losaDeEra(fija), acab ? st.acabVistos : undefined);
  const na = agents.length / stride;
  const agentZ = new Uint8Array(na);
  for (let k = 0; k < na; k++) agentZ[k] = m.zOf(posOf(agents[k * stride + idOff]));
  // Animales y hogueras solo de los niveles pedidos (el resto, vacío).
  const vacio = new Int16Array(0);
  const fauna: Int16Array[] = [], hearths: Int16Array[] = [];
  for (let z = 0; z < m.d; z++) {
    const ve = z >= st.z0 && z <= st.z1;
    fauna.push(ve ? faunaAt(z) : vacio);
    hearths.push(ve ? hearthsAt(z) : vacio);
  }
  let pendientes = 0;
  for (let z = Math.max(0, st.z0); z <= Math.min(m.d - 1, st.z1); z++)
    for (let b = z * st.bw * st.bh, fin = b + st.bw * st.bh; b < fin; b++) if (!st.alDia[b]) pendientes++;
  return { bloques: ids, tiles, mats, marks, ...(mu ? { muros: mu } : {}), agents, agentZ, fauna, hearths, pendientes, ms: performance.now() - t0 };
}
