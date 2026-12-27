/**
 * La guerra, parte 1: el motor de la batalla (decisión "Guerra, parte 1" en `docs/decisiones.md`). Puro: no sabe de la
 * Sim, solo del mapa y del estado de la batalla (`Batalla`, arreglos de números: se guarda tal cual en JSON). Quien lo
 * usa (`casa.ts`) pone y saca a los nuestros, y aplica las heridas con las reglas de siempre.
 *
 * Cada uno camina por un campo de distancias (BFS en una caja alrededor de la batalla, con las escaleras) que se arma de
 * nuevo en cada tick en que alguien da un paso, con las posiciones de ese tick: nada se guarda en caché, así que guardar
 * y seguir es igual a no guardar. Todos pegan en el pulso (cada `BATALLA.pulso` ticks) y solo a quien tienen al lado; el
 * golpe es el de la fórmula (`gradoDe` y `herida`) a la misma tasa por hora que el lance de antes. El ánimo es de la
 * escuadra, en la escala del aguante (`aguanteInicial`, `bajaDe`, `cede`). El azar no tiene estado: un `Rng` por pulso
 * sembrado con la partida, la batalla y el tick.
 */
import type { GameMap } from "../map";
import { Tile } from "../map";
import { Rng } from "../rng";
import { FORMULA, bajaDe, cede, gradoDe, herida } from "../guerra/formula";
import type { Grado } from "../guerra/api";
import type { DificultadId } from "../../content/dificultad";
import { BATALLA, Modo, Papel, Tiro } from "../../content/batalla";
import { MILICIA } from "../../content/milicia";
import { guerraEra, type GuerraEra } from "../../content/guerra-eras";
import { BAJO } from "../../content/bajo-tierra";

/** Estado de una unidad. */
export const enum Est {
  Caido = 0,
  Pelea = 1,
  Huye = 2,
  Fuera = 3,
  /** De los nuestros: camina a su puesto con el camino de siempre (no lo mueve el motor). */
  Llega = 4,
}

/** Plan de la batalla (las posturas de hoy). */
export const enum Plan {
  Campo = 0,
  Boca = 1,
  Puerta = 2,
}

export interface Batalla {
  v: 1;
  id: number;
  t0: number;
  plan: Plan;
  /** Caja: esquina y tamaño. */
  x0: number;
  y0: number;
  z0: number;
  bw: number;
  bh: number;
  bd: number;
  /** Adónde van los de ellos sin nadie a la vista (el frente, la puerta o el pie de la boca) y adónde huyen. */
  meta: number;
  camp: number;
  /** Adónde corren los nuestros que se rompen (−1: fuera de la caja, los lleva el camino de siempre). */
  ref0: number;
  puerta: number;
  /** Aguante de la puerta acumulado (fuerza sumada hasta `puertaDiv`). */
  pAcu: number;
  // Unidades (SoA).
  lado: number[];
  pos: number[];
  /** Agente del mapa (los nuestros N0) o −1. */
  ag: number[];
  /** Agente y persona del luchador (para el golpe). */
  la: number[];
  lp: number[];
  fz: number[];
  arma: number[];
  arm: number[];
  es: number[];
  st: number[];
  ali: number[];
  /** Ranura de dibujo de los de ellos (−1 los nuestros). */
  ix: number[];
  /** Helado este lance (parte 8). */
  hel: number[];
  // Escuadras.
  eLado: number[];
  eMo: number[];
  eMo0: number[];
  eN: number[];
  eRota: number[];
  /** Primera unidad (el cabo). */
  eCabo: number[];
  /** Trampa: fuerza de ellos en por mil hasta un tick. */
  deb: number;
  debHasta: number;
  /** De ellos que esperan en el campamento (entran cuando cae uno). */
  reserva: number;
  sigIx: number;
  /** Desde el muro (parte del lugar): % para los nuestros en la boca o la puerta. */
  muroPct: number;
  /** ¿Hubo contacto? (el primer golpe o alguien al lado). */
  contacto: number;
  /** Tick del último golpe (o del comienzo). */
  ult: number;
  /** Plan de cada lado: 1 empujar (van por el más cercano), 0 aguantar (van solo si alguien llega a `alcanceQuieta`, su escuadra pelea o una vecina pelea). */
  planLado: [number, number];
  // Parte 2 (escuadras con el dedo). Opcionales en el tipo: una batalla guardada en la parte 1 los recibe en `asegurar`.
  /** Arma propia de cada unidad para el motor (`Tiro`: mano, lanza, honda). */
  ti?: number[];
  /** Por escuadra: papel, forma (1 cerrada, 0 suelta), modo, el modo que puso el cabo, espera la señal, escondida (sorpresa pendiente), con qué % de caídos vuelve, quién manda (0 el cabo, 1 el jugador). */
  ePa?: number[];
  eFo?: number[];
  eModo?: number[];
  eModoC?: number[];
  eEsp?: number[];
  eOc?: number[];
  eVu?: number[];
  eMa?: number[];
  /** Ruta (casillas del mapa), el punto al que va y el destino final (−1 sin ruta); rumbo de la fila al llegar (0 N, 1 E, 2 S, 3 O). */
  eRuta?: number[][];
  eRi?: number[];
  eDest?: number[];
  eFr?: number[];
  /** Adónde vuelven los nuestros que se repliegan (en la caja); −1: salen enseguida y los lleva el camino de siempre. */
  casa?: number;
  /**
   * Parte 3 (el enemigo piensa): la forma de ellos cuenta (su fila cerrada anda más lento con nosotros cerca, como la
   * nuestra), sus escuadras van por rutas (rodear), esperan juntarse y vuelven en orden a su campamento. Sin esto (una
   * batalla guardada antes) andan como en la parte 2. `pT`: tick del plan de ellos; `eVuelveE`: se retiran.
   */
  p3?: 1;
  pT?: number;
  eVuelveE?: 1;
  /**
   * Parte 4 (romper muros, Clásico y Desquiciado): los muros que pueden romper (casillas del mapa, los pone quien arma la
   * batalla; sin esto nadie rompe nada), el aguante que les queda y la fuerza juntada en cada uno. `romCae`: los que
   * cayeron en el último paso (quien usa el motor los vuelve suelo y vacía la lista en el mismo tick). `rU`: el último
   * tick en que alguien golpeó un muro (golpear un muro no es tocarse, pero la batalla no se calma mientras dura).
   */
  rom?: number[];
  romHp?: number[];
  romAcu?: number[];
  romCae?: number[];
  rU?: number;
  /**
   * Parte 7 (jefes con carácter, Desquiciado): fingir que huyen. `p`: la casilla adonde retroceden (y donde esperan);
   * `t`: desde cuándo; `h`: −1 avanzan hasta el primer contacto, 0 retroceden, 1 dieron la vuelta, 2 se volvió huida de
   * verdad; `s`: cuántos de los nuestros salieron tras ellos al dar la vuelta; `e`: la escuadra que espera escondida al
   * costado (−1 ninguna); `c`: dónde estaban los nuestros al empezar a retroceder; `v`: tick de la vuelta. Sin esto
   * (casi siempre) el motor anda como en la parte 4.
   */
  fg?: { p: number; t: number; h: number; s: number; e: number; c: number; v: number };
  /**
   * Cabo suelto de la parte 7: lo que decidió cada escuadra nuestra cuando ellos empezaron a fingir (`DecCabo` de
   * `escuadras.ts`: 0 los sigue, 1 los sigue sin romper la fila, 2 frena). Mientras retroceden, la que frena aguanta en
   * vez de empujar; en la vuelta, las que los reconocieron no se dejan sorprender. Sin esto, todas los siguen.
   */
  fgC?: number[];
  /** Parte 7: la unidad del jefe de ellos (para saber si cae). */
  jU?: number;
  /**
   * Parte 5 (batalla en su tierra): qué lado rompe los muros de `rom` (sin esto, ellos, como en la parte 4). Con 0 rompen
   * los nuestros que empujan sin ruta y sin camino, por el muro que más los acerca a ellos (o a `meta`).
   */
  romL?: 0 | 1;
  /**
   * "Organizar en paz" (solo si la batalla se armó con la milicia organizada; sin esto, nada cambia): el grado de lo
   * que practicó cada escuadra (de a cuatro: cerrar la fila, tirar juntos, relevarse, andar callados; 0..3), si
   * persigue al que huye, y los lazos entre unidades de la misma escuadra (de a dos: u, v) que duelen cuando cae uno.
   */
  eGr?: number[];
  ePe?: number[];
  lzP?: number[];
  /**
   * La guerra, parte 6 (bajo tierra): cuántos relevos hizo cada escuadra en el pasillo angosto (solo si alguno hubo; la
   * defensa lo dice la primera vez). Sin esto, nadie se relevó.
   */
  rlv?: number[];
  /**
   * Parte 8 (la guerra de cada era): la era de cada lado [nuestra, de ellos] (−1: sin era, como antes). Sin esto (una
   * batalla guardada antes, sin el módulo de las eras) todo es lo de antes. `oq`: las órdenes nuestras que todavía van
   * de boca en boca (tick en que llegan y la orden); las aplica quien usa el motor.
   */
  er?: number[];
  oq?: { t: number; o: Record<string, unknown> }[];
  /** Parte 8: ya se dijo en la barra que la orden tarda (una vez por batalla). */
  oqD?: 1;
}

/** Parte 8: lo de la era de un lado (sin `er`, la era 0, que son los números de antes). */
export const eraDe = (b: Batalla, lado: number): GuerraEra => guerraEra(b.er ? (b.er[lado] ?? -1) : -1);

/** Grado (0..3) de la práctica `k` de la escuadra `e` (0 sin la milicia). */
export const gradoDe4 = (b: Batalla, e: number, k: number): number => (b.eGr ? b.eGr[e * 4 + k] | 0 : 0);

/** Una batalla con todo lo de la parte 2 (después de `asegurar`). */
export type BatallaP2 = Batalla & Required<Pick<Batalla, "ti" | "ePa" | "eFo" | "eModo" | "eModoC" | "eEsp" | "eOc" | "eVu" | "eMa" | "eRuta" | "eRi" | "eDest" | "eFr" | "casa">>;

/** Llena lo de la parte 2 en una batalla guardada antes (los valores que tenía la parte 1: fila cerrada, el plan de su lado). */
export function asegurar(b: Batalla): BatallaP2 {
  if (b.eModo && b.ti && b.eRuta) return b as BatallaP2;
  const E = b.eLado.length;
  const de = (v: number) => new Array<number>(E).fill(v);
  b.ti ??= new Array<number>(b.lado.length).fill(Tiro.Mano);
  b.ePa ??= de(Papel.Escudos);
  b.eFo ??= de(1);
  b.eModo ??= b.eLado.map((l) => (b.planLado[l] ? Modo.Empujar : Modo.Aguantar));
  b.eModoC ??= b.eModo.slice();
  b.eEsp ??= de(0);
  b.eOc ??= de(0);
  b.eVu ??= de(100);
  b.eMa ??= de(0);
  b.eRuta ??= b.eLado.map(() => []);
  b.eRi ??= de(0);
  b.eDest ??= de(-1);
  b.eFr ??= de(0);
  b.casa ??= -1;
  return b as BatallaP2;
}

export interface UnidadNueva {
  lado: 0 | 1;
  pos: number;
  ag: number;
  la: number;
  lp: number;
  fz: number;
  arma: number;
  arm: number;
  st: Est;
  /** Parte 2: su arma para el motor (lanza, honda; sin ella, a mano). */
  ti?: number;
}

export interface GolpeMotor {
  u: number;
  v: number;
  grado: Grado;
  avisoHoras: number;
  enElActo: boolean;
  secuela: boolean;
}

export interface PulsoRes {
  golpes: GolpeMotor[];
  /** Escuadras que se rompieron en este pulso. */
  rotas: number[];
  /** Daño a la puerta en este pulso. */
  puerta: number;
  /** Lado que ya no tiene a nadie peleando (−1 ninguno; 2 los dos). */
  cede: number;
  /** Parte 2: escuadras que vuelven porque llegaron a sus caídos aceptados, y las que salieron de su escondite pegando. */
  repliegan: number[];
  sorpresas: number[];
}

const R = BATALLA;

export function nuevaBatalla(id: number, t0: number, plan: Plan, m: GameMap, centro: number, meta: number, camp: number, puerta: number): Batalla {
  const r = R.radio;
  const x = m.xOf(centro), y = m.yOf(centro), z = m.zOf(centro);
  const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), z0 = z;
  const x1 = Math.min(m.w - 1, x + r), y1 = Math.min(m.h - 1, y + r), z1 = Math.min(m.d - 1, z + 1);
  return {
    v: 1, id, t0, plan, x0, y0, z0, bw: x1 - x0 + 1, bh: y1 - y0 + 1, bd: z1 - z0 + 1, meta, camp, ref0: -1, puerta, pAcu: 0,
    lado: [], pos: [], ag: [], la: [], lp: [], fz: [], arma: [], arm: [], es: [], st: [], ali: [], ix: [], hel: [],
    eLado: [], eMo: [], eMo0: [], eN: [], eRota: [], eCabo: [], deb: 0, debHasta: 0, reserva: 0, sigIx: 0, muroPct: 100, contacto: 0, ult: t0, planLado: [plan === Plan.Campo ? 1 : 0, 1],
    ti: [], ePa: [], eFo: [], eModo: [], eModoC: [], eEsp: [], eOc: [], eVu: [], eMa: [], eRuta: [], eRi: [], eDest: [], eFr: [], casa: -1,
  };
}

/** Agrega una unidad a la escuadra `e` (−1: escuadra nueva con ánimo `mo`). Devuelve su índice. */
export function agregar(b0: Batalla, u: UnidadNueva, e: number, mo: number): number {
  const b = asegurar(b0);
  const k = b.lado.length;
  if (e < 0) {
    e = b.eLado.length;
    b.eLado.push(u.lado);
    b.eMo.push(mo);
    b.eMo0.push(mo);
    b.eN.push(0);
    b.eRota.push(0);
    b.eCabo.push(k);
    // Parte 2: escudos en fila cerrada, con el plan de su lado; sin ruta, nadie espera, vuelven al romperse.
    const md = b.planLado[u.lado] ? Modo.Empujar : Modo.Aguantar;
    b.ePa.push(Papel.Escudos);
    b.eFo.push(1);
    b.eModo.push(md);
    b.eModoC.push(md);
    b.eEsp.push(0);
    b.eOc.push(0);
    b.eVu.push(100);
    b.eMa.push(0);
    b.eRuta.push([]);
    b.eRi.push(0);
    b.eDest.push(-1);
    b.eFr.push(0);
  }
  b.ti.push(u.ti ?? Tiro.Mano);
  b.lado.push(u.lado);
  b.pos.push(u.pos);
  b.ag.push(u.ag);
  b.la.push(u.la);
  b.lp.push(u.lp);
  b.fz.push(u.fz);
  b.arma.push(u.arma);
  b.arm.push(u.arm);
  b.es.push(e);
  b.st.push(u.st);
  b.ali.push(100);
  b.ix.push(u.lado === 1 ? b.sigIx++ : -1);
  b.hel.push(0);
  b.eN[e]++;
  return k;
}

/** Tamaño de escuadra para `n` del lado (escuadras de hasta 8; los nuestros, como mucho `escuadrasNuestras`). */
export function tamEscuadra(n: number, nuestros: boolean): number {
  const t = R.escuadraMax;
  if (!nuestros) return t;
  return Math.max(t, Math.ceil(n / R.escuadrasNuestras));
}

// ------------------------------------------------------------------ campos de distancias

let buf: Int16Array[] = [];
let cola = new Int32Array(0);
let occ = new Int16Array(0);
/** Parte 4: el campo que cruza muros y qué muro hay en cada casilla de la caja (índice + 1). */
let dMuro = new Int16Array(0);
let romDe = new Int32Array(0);
/** Organizar en paz: el campo hacia ellos que suma a los que huyen (solo si alguna escuadra persigue). */
let dPe = new Int16Array(0);
const LEJOS = 0x7fff;

function scratch(n: number): void {
  if (cola.length >= n) return;
  let s = 1024;
  while (s < n) s <<= 1;
  buf = Array.from({ length: 4 + 8 }, () => new Int16Array(s)); // 4 de siempre + campos de ruta, puestos y casa (parte 2)
  cola = new Int32Array(s);
  occ = new Int16Array(s);
  dMuro = new Int16Array(s);
  romDe = new Int32Array(s);
  dPe = new Int16Array(s);
}

const enCaja = (b: Batalla, m: GameMap, p: number): number => {
  const x = m.xOf(p) - b.x0, y = m.yOf(p) - b.y0, z = m.zOf(p) - b.z0;
  if (x < 0 || y < 0 || z < 0 || x >= b.bw || y >= b.bh || z >= b.bd) return -1;
  return (z * b.bh + y) * b.bw + x;
};
const deCaja = (b: Batalla, m: GameMap, l: number): number => {
  const x = l % b.bw, r = (l - x) / b.bw, y = r % b.bh, z = (r - y) / b.bh;
  return m.idx(x + b.x0, y + b.y0, z + b.z0);
};

/** ¿La casilla `p` (del mapa) está en la caja? (índice local o −1). */
export function local(b: Batalla, m: GameMap, p: number): number {
  return p >= 0 && p < m.size ? enCaja(b, m, p) : -1;
}

/**
 * Lo caminable de la caja como máscara (bit 1 caminable, 2 sube por la escalera, 4 baja, 8/16 hay casilla al oeste/este,
 * 32/64 al norte/sur). Sale solo del mapa: se rearma cuando cambia `map.version` o la caja, así que no depende de
 * cuándo se cargó la partida.
 */
let mkHoy: Uint8Array = new Uint8Array(0);
const mascaras = new WeakMap<GameMap, { k: string; v: number; m: Uint8Array }>();
function mascara(b: Batalla, m: GameMap): Uint8Array {
  const k = `${b.x0},${b.y0},${b.z0},${b.bw},${b.bh},${b.bd}`;
  const c = mascaras.get(m);
  if (c && c.k === k && c.v === m.version) return c.m;
  const n = b.bw * b.bh * b.bd;
  const out = c && c.m.length >= n ? c.m : new Uint8Array(n);
  const MP = m.w * m.h;
  for (let z = 0, l = 0; z < b.bd; z++)
    for (let y = 0; y < b.bh; y++)
      for (let x = 0; x < b.bw; x++, l++) {
        const g = m.idx(x + b.x0, y + b.y0, z + b.z0);
        let v = m.walkable(g) ? 1 : 0;
        if (m.tiles[g] === Tile.Stair) {
          if (z > 0 && m.tiles[g - MP] === Tile.Stair) v |= 2;
          if (z < b.bd - 1 && m.tiles[g + MP] === Tile.Stair) v |= 4;
        }
        if (x > 0) v |= 8;
        if (x < b.bw - 1) v |= 16;
        if (y > 0) v |= 32;
        if (y < b.bh - 1) v |= 64;
        out[l] = v;
      }
  mascaras.set(m, { k, v: m.version, m: out });
  return out;
}

/** BFS desde `fuentes` (índices locales) por lo caminable de la caja; deja la distancia en `d`. */
function campo(b: Batalla, m: GameMap, fuentes: number[], d: Int16Array): void {
  const n = b.bw * b.bh * b.bd;
  const mk = mkHoy;
  d.fill(LEJOS, 0, n);
  let cab = 0, fin = 0;
  for (const l of fuentes) if (d[l] !== 0) {
    d[l] = 0;
    cola[fin++] = l;
  }
  const W = b.bw, P = b.bw * b.bh;
  // Lo ocupado no se cruza: el campo rodea a los que ya pelean (si no, se hace fila detrás del primero).
  while (cab < fin) {
    const l = cola[cab++];
    const nd = d[l] + 1;
    const v = mk[l];
    let q: number;
    if (v & 8 && d[(q = l - 1)] === LEJOS && occ[q] === 0 && mk[q] & 1) (d[q] = nd), (cola[fin++] = q);
    if (v & 16 && d[(q = l + 1)] === LEJOS && occ[q] === 0 && mk[q] & 1) (d[q] = nd), (cola[fin++] = q);
    if (v & 32 && d[(q = l - W)] === LEJOS && occ[q] === 0 && mk[q] & 1) (d[q] = nd), (cola[fin++] = q);
    if (v & 64 && d[(q = l + W)] === LEJOS && occ[q] === 0 && mk[q] & 1) (d[q] = nd), (cola[fin++] = q);
    if (v & 2 && d[(q = l - P)] === LEJOS && occ[q] === 0) (d[q] = nd), (cola[fin++] = q);
    if (v & 4 && d[(q = l + P)] === LEJOS && occ[q] === 0) (d[q] = nd), (cola[fin++] = q);
  }
}

/**
 * Parte 4: distancia a `fuentes` cruzando muros que se pueden romper (`romDe`): una casilla caminable cuesta 1 y un
 * muro `muroCosto`. Dijkstra de enteros chicos con cubos, en orden fijo (determinista). No mira quién ocupa qué.
 */
function campoMuros(b: Batalla, fuentes: number[], d: Int16Array): void {
  const n = b.bw * b.bh * b.bd;
  const mk = mkHoy;
  const K = R.muroCosto, nb = K + 1;
  d.fill(LEJOS, 0, n);
  const cub: number[][] = Array.from({ length: nb }, () => []);
  let pend = 0;
  for (const l of fuentes) if (d[l] !== 0) (d[l] = 0), cub[0].push(l), pend++;
  const W = b.bw, P = b.bw * b.bh;
  const vs = [0, 0, 0, 0, 0, 0];
  for (let cur = 0; pend > 0 && cur < LEJOS; cur++) {
    const lista = cub[cur % nb];
    // Los de este costo, en el orden en que entraron (los que se agregan con el mismo costo también).
    for (let i = 0; i < lista.length; i++) {
      const l = lista[i];
      pend--;
      if (d[l] !== cur) continue;
      const v = mk[l];
      let k = 0;
      if (v & 8) vs[k++] = l - 1;
      if (v & 16) vs[k++] = l + 1;
      if (v & 32) vs[k++] = l - W;
      if (v & 64) vs[k++] = l + W;
      if (v & 2) vs[k++] = l - P;
      if (v & 4) vs[k++] = l + P;
      for (let j = 0; j < k; j++) {
        const q = vs[j];
        const w = romDe[q] ? K : mk[q] & 1 ? 1 : 0;
        if (!w) continue;
        const nd = cur + w;
        if (nd < d[q] && nd < LEJOS) {
          d[q] = nd;
          cub[nd % nb].push(q);
          pend++;
        }
      }
    }
    lista.length = 0;
  }
}

/** Casillas vecinas para caminar (4 y la escalera), en índices locales. */
function vecinos(b: Batalla, m: GameMap, l: number, out: number[]): number {
  const W = b.bw, P = b.bw * b.bh;
  const v = mkHoy[l];
  let k = 0;
  if (v & 8) out[k++] = l - 1;
  if (v & 32) out[k++] = l - W;
  if (v & 16) out[k++] = l + 1;
  if (v & 64) out[k++] = l + W;
  if (v & 2) out[k++] = l - P;
  if (v & 4) out[k++] = l + P;
  return k;
}

const vivo = (s: number) => s === Est.Pelea || s === Est.Huye;

/** Las casillas de al lado de la puerta por donde se la golpea (índices locales). */
function juntoPuerta(b: Batalla, m: GameMap): number[] {
  const out: number[] = [];
  const l = local(b, m, b.puerta);
  if (l < 0) return out;
  const v: number[] = [];
  const W = b.bw, x = l % W, y = ((l - x) / W) % b.bh;
  if (x > 0) v.push(l - 1);
  if (x < W - 1) v.push(l + 1);
  if (y > 0) v.push(l - W);
  if (y < b.bh - 1) v.push(l + W);
  for (const q of v) if (m.walkable(deCaja(b, m, q))) out.push(q);
  return out;
}

/**
 * Los pasos de este tick. Los sueltos dan un paso cada `paso` ticks desde el comienzo; el orden de quién pisa primero
 * se alterna (par: de menor a mayor; impar: al revés), para que ningún lado gane por el orden.
 */
export function pasos(b0: Batalla, m: GameMap, tick: number): boolean {
  const b = asegurar(b0);
  const dt = tick - b.t0;
  if (dt <= 0 || dt % R.paso !== 0) return false;
  const n = b.bw * b.bh * b.bd;
  scratch(n);
  mkHoy = mascara(b, m);
  const [d0, d1, d2, d3] = buf;
  // Fuentes: los nuestros que pelean o llegan dentro de la caja; los de ellos que pelean.
  const f0: number[] = [], f1: number[] = [];
  const apilados: number[] = [];
  occ.fill(0, 0, n);
  const huyen = [false, false];
  for (let u = 0; u < b.lado.length; u++) {
    const s = b.st[u];
    if (s !== Est.Pelea && s !== Est.Huye && s !== Est.Llega) continue;
    const l = local(b, m, b.pos[u]);
    if (l < 0) continue;
    if (occ[l] !== 0) {
      // Dos en la misma casilla (el que llegó con el camino de siempre): el de después se aparta en este paso.
      if (s === Est.Pelea || (s === Est.Huye && b.lado[u] === 1)) apilados.push(u);
      continue;
    }
    occ[l] = u + 1;
    if (s === Est.Huye) {
      huyen[b.lado[u]] = true;
      continue;
    }
    (b.lado[u] === 0 ? f0 : f1).push(l);
  }
  // Parte 6: el relevo en el pasillo angosto (solo las escuadras nuestras que practicaron relevarse).
  const relevados = b.eGr ? relevos(b, m) : null;
  // d0: distancia a los nuestros (la siguen los de ellos); d1: a los de ellos (la siguen los nuestros).
  const conPuerta = b.plan === Plan.Puerta;
  const metaL = local(b, m, b.meta);
  campo(b, m, conPuerta ? juntoPuerta(b, m) : f0.length ? f0 : metaL >= 0 ? [metaL] : [], d0);
  campo(b, m, f1, d1);
  // Organizar en paz: las escuadras nuestras que persiguen siguen también a los de ellos que huyen.
  let d1h: Int16Array = d1;
  if (b.ePe && b.ePe.some((v, e) => v === 1 && b.eLado[e] === 0)) {
    const fh = f1.slice();
    for (let u = 0; u < b.lado.length; u++) if (b.lado[u] === 1 && b.st[u] === Est.Huye) {
      const l = local(b, m, b.pos[u]);
      if (l >= 0) fh.push(l);
    }
    if (fh.length > f1.length) {
      d1h = dPe;
      campo(b, m, fh, d1h);
    }
  }
  const campL = local(b, m, b.camp), refL = local(b, m, b.ref0);
  // Parte 3: los de ellos que vuelven en orden van a su campamento por el mismo campo que los que huyen.
  let vuelve1 = !!b.eVuelveE;
  if (b.p3) for (let e = 0; e < b.eLado.length && !vuelve1; e++) vuelve1 = b.eLado[e] === 1 && b.eModo[e] === Modo.Volver && !b.eRota[e];
  if (huyen[1] || vuelve1) campo(b, m, campL >= 0 ? [campL] : [], d2);
  if (huyen[0]) campo(b, m, refL >= 0 ? [refL] : [], d3);
  const vs: number[] = [0, 0, 0, 0, 0, 0];
  const N = b.lado.length;
  const E = b.eLado.length;
  const kPaso = dt / R.paso;
  // La fila cerrada da 5 pasos de cada 8 (con el enemigo cerca): el mismo reloj, sin otro campo. Desde la parte 3 (`p3`)
  // también la de ellos; una batalla guardada antes sigue con la de ellos al paso de la parte 1.
  const nCerr = Math.floor((kPaso * R.paso) / R.pasoCerrada);
  const cerradaMueve = nCerr !== Math.floor(((kPaso - 1) * R.paso) / R.pasoCerrada);
  // Quién pisa primero se alterna; en los pasos de la fila cerrada, alternando entre ellos (si no, un lado pisaría primero 3 de cada 5).
  const par = (cerradaMueve ? nCerr : kPaso) & 1;
  // Distancia de una unidad: 1 si tiene una fuente al lado; si no, 1 + la mejor casilla libre de al lado.
  const dDe = (d: Int16Array, l: number): number => {
    const k = vecinos(b, m, l, vs);
    let best = LEJOS;
    for (let j = 0; j < k; j++) {
      const c = vs[j];
      if (d[c] === 0) return 1;
      if (occ[c] === 0 && d[c] < best) best = d[c];
    }
    return best === LEJOS ? LEJOS : best + 1;
  };
  // Distancia propia hacia un destino (0 si está en él): para los que van a un punto, no a pegarle a alguien.
  const propia = (d: Int16Array, l: number): number => {
    if (d[l] === 0) return 0;
    const k = vecinos(b, m, l, vs);
    let best = LEJOS;
    for (let j = 0; j < k; j++) if (d[vs[j]] < best) best = d[vs[j]];
    return best === LEJOS ? LEJOS : best + 1;
  };
  // Parte 4: los de ellos sin camino van por el muro que más los acerca y lo golpean (solo si la batalla trae muros).
  const conMuros = !!(b.rom && b.rom.length && b.romHp);
  if (conMuros) b.romAcu ??= b.rom!.map(() => 0);
  let dW: Int16Array | null = null;
  const campoW = (): Int16Array => {
    if (dW) return dW;
    romDe.fill(0, 0, n);
    for (let k = 0; k < b.rom!.length; k++) {
      if (b.romHp![k] <= 0 || m.walkable(b.rom![k])) continue;
      const l = local(b, m, b.rom![k]);
      if (l >= 0) romDe[l] = k + 1;
    }
    const pl = local(b, m, b.puerta);
    const fu = b.romL === 0 ? f1 : f0;
    campoMuros(b, conPuerta ? (pl >= 0 ? [pl] : []) : fu.length ? fu : metaL >= 0 ? [metaL] : [], dMuro);
    return (dW = dMuro);
  };
  const romper = (u: number, l: number): boolean => {
    const dw = campoW();
    const k = vecinos(b, m, l, vs);
    let mejor = -1;
    for (let j = 0; j < k; j++) {
      const c = vs[(j + u + par) % k];
      // La mejor dirección sin mirar quién ocupa qué: solo se golpea el muro si el camino más corto pasa por él.
      if (dw[c] === LEJOS || (romDe[c] === 0 && !(mkHoy[c] & 1))) continue;
      if (mejor < 0 || dw[c] < dw[mejor]) mejor = c;
    }
    if (mejor < 0 || dw[mejor] >= dw[l] || (romDe[mejor] === 0 && occ[mejor] !== 0)) return false;
    if (romDe[mejor] > 0) {
      const q = romDe[mejor] - 1;
      const acu = b.romAcu!, hp = b.romHp!;
      acu[q] += Math.floor((b.fz[u] * eraDe(b, b.lado[u]).asedio) / 100);
      b.rU = tick;
      while (acu[q] >= R.muroDiv && hp[q] > 0) (acu[q] -= R.muroDiv), hp[q]--;
      if (hp[q] <= 0) {
        romDe[mejor] = 0;
        (b.romCae ??= []).push(b.rom![q]);
      }
      return false;
    }
    occ[l] = 0;
    occ[mejor] = u + 1;
    b.pos[u] = deCaja(b, m, mejor);
    return true;
  };
  const cand: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  // ¿Qué escuadras ya tocan a alguien? (la escuadra va junta; y la regla de ayudar al vecino).
  const traba = new Uint8Array(E);
  // Parte 2: dónde está cada escuadra nuestra (para la ruta) y su campo hacia la ruta, el puesto o la casa.
  const sx = new Array<number>(E).fill(0), sy = new Array<number>(E).fill(0), sn = new Array<number>(E).fill(0), sz = new Array<number>(E).fill(-1);
  for (let u = 0; u < N; u++) {
    if (b.st[u] !== Est.Pelea) continue;
    const l = local(b, m, b.pos[u]);
    if (l < 0) continue;
    if (alLado(b, m, u, cand) > 0 || dDe(b.lado[u] === 0 ? d1 : d0, l) <= 2) traba[b.es[u]] = 1;
    const e = b.es[u];
    sx[e] += m.xOf(b.pos[u]);
    sy[e] += m.yOf(b.pos[u]);
    sn[e]++;
    if (sz[e] < 0) sz[e] = m.zOf(b.pos[u]);
  }
  const hacia: (Int16Array | null)[] = new Array(E).fill(null);
  const cache = new Map<string, Int16Array>();
  let libreBuf = 4;
  const campoA = (fuentes: number[]): Int16Array | null => {
    if (!fuentes.length) return null;
    const key = fuentes.join(",");
    let d = cache.get(key);
    if (d) return d;
    if (libreBuf >= buf.length) return null; // sin buffer libre este paso: espera al próximo (no pasa con 5 escuadras)
    d = buf[libreBuf++];
    campo(b, m, fuentes, d);
    cache.set(key, d);
    return d;
  };
  let casaD: Int16Array | null = null;
  const casaL = local(b, m, b.casa);
  for (let e = 0; e < E; e++) {
    if ((b.eLado[e] !== 0 && !b.p3) || b.eRota[e] || !sn[e]) continue;
    if (b.eModo[e] === Modo.Volver) {
      if (b.eLado[e] === 1) continue; // ellos vuelven por `d2` (su campamento)
      if (casaL >= 0) hacia[e] = casaD ??= campoA([casaL]);
      continue;
    }
    const ruta = b.eRuta[e];
    // Llegó al punto: sigue al próximo (el último es el destino: al llegar, la ruta termina y manda su modo).
    while (b.eRi[e] < ruta.length) {
      const p = ruta[b.eRi[e]];
      const cx = Math.round(sx[e] / sn[e]), cy = Math.round(sy[e] / sn[e]);
      if (m.zOf(p) === sz[e] && Math.max(Math.abs(m.xOf(p) - cx), Math.abs(m.yOf(p) - cy)) <= R.llegaDist) b.eRi[e]++;
      else break;
    }
    if (b.eRi[e] < ruta.length - 1) {
      const l = local(b, m, ruta[b.eRi[e]]);
      hacia[e] = l >= 0 ? campoA([l]) : null;
    } else if (b.eDest[e] >= 0) hacia[e] = campoA(puestosDe(b, m, e, sn[e])); // el destino: los puestos de su fila
  }
  // Parte 7: mientras fingen huir, los de ellos que vuelven van al punto de la vuelta (y allí esperan), no a sus tiendas.
  const fingeE = !!b.fg && b.fg.h === 0 && !b.eVuelveE;
  const fpL = fingeE ? local(b, m, b.fg!.p) : -1;
  const dF = fpL >= 0 ? campoA([fpL]) : null;
  const quieto = R.alcanceQuieta;
  let movio = false;
  for (const u of apilados) {
    const l = local(b, m, b.pos[u]);
    const d = b.lado[u] === 1 ? d0 : d1;
    const k = vecinos(b, m, l, vs);
    let mejor = -1;
    for (let j = 0; j < k; j++) {
      const c = vs[(j + u) % k];
      if (occ[c] === 0 && m.walkable(deCaja(b, m, c)) && (mejor < 0 || d[c] < d[mejor])) mejor = c;
    }
    if (mejor < 0) continue;
    occ[mejor] = u + 1;
    b.pos[u] = deCaja(b, m, mejor);
    movio = true;
  }
  for (let q = 0; q < N; q++) {
    const u = par ? N - 1 - q : q;
    const s = b.st[u];
    if (s !== Est.Pelea && s !== Est.Huye) continue;
    const l = local(b, m, b.pos[u]);
    if (l < 0) {
      if (s === Est.Huye) b.st[u] = Est.Fuera;
      continue;
    }
    if (occ[l] !== u + 1) continue; // apilado (ya se apartó o no pudo)
    if (relevados && relevados.has(u)) {
      movio = true; // se cambiaron de casilla en este paso: no dan otro
      continue;
    }
    let d: Int16Array;
    let aPunto = false;
    if (s === Est.Huye) {
      d = b.lado[u] === 1 ? d2 : d3; // sin refugio en la caja, sale (a los nuestros los lleva el camino de siempre)
      const dh = dDe(d, l);
      if (dh <= 1 || dh === LEJOS) {
        b.st[u] = Est.Fuera;
        occ[l] = 0;
        continue;
      }
    } else {
      const e = b.es[u];
      const md = b.eModo[e];
      const vuelve = (b.lado[u] === 0 || !!b.p3) && md === Modo.Volver;
      // Al lado de uno de los otros: pega, no camina (el que se repliega da la cara: se aparta un paso de cada dos).
      // Parte 7: los que fingen huir se despegan a cada paso (para eso fingen: que los sigan, no quedarse a pelear).
      if (alLado(b, m, u, cand) > 0 && !(vuelve && (par || (fingeE && b.lado[u] === 1)))) continue;
      const dE = b.lado[u] === 1 ? d0 : b.ePe && b.ePe[e] === 1 ? d1h : d1;
      const dl = dDe(dE, l);
      if (vuelve) {
        // Vuelven adentro: sin casa en la caja (o al llegar), salen y los lleva el camino de siempre. Parte 3: los de
        // ellos vuelven a su campamento (`d2`).
        const dv = b.lado[u] === 1 ? (fingeE ? dF : campL >= 0 && vuelve1 ? d2 : null) : casaD;
        const dc = dv ? propia(dv, l) : LEJOS;
        if (b.lado[u] === 1 && fingeE) {
          if (!dv || dc <= 1 || dc === LEJOS) continue; // llegaron (o no hay por dónde): esperan dando la cara
        } else if (!dv || dc <= 1 || dc === LEJOS) {
          b.st[u] = Est.Fuera;
          occ[l] = 0;
          continue;
        }
        d = dv;
        aPunto = true;
      } else {
        // Parte 5: en su tierra rompen los nuestros (los que empujan, sin ruta pendiente).
        const rompe = b.romL === 0 ? b.lado[u] === 0 && md === Modo.Empujar && b.eRi[e] >= b.eRuta[e].length : b.lado[u] === 1;
        if (rompe && dl === LEJOS && conMuros && !b.eEsp[e]) {
          if (romper(u, l)) movio = true;
          continue;
        }
        const conRuta = (b.lado[u] === 0 || !!b.p3) && b.eRi[e] < b.eRuta[e].length && hacia[e] !== null;
        // Los honderos tiran desde donde están si tienen a alguien a tiro (y se apartan si hostigan y se les vienen).
        if (b.ePa[e] === Papel.Honderos && md !== Modo.Empujar && !conRuta) {
          const r = aTiro(b, m, u, eraDe(b, b.lado[u]).tiro.alcance);
          if (r >= 0) {
            if (md === Modo.Hostigar && r <= R.hostigaDist) {
              const k = vecinos(b, m, l, vs);
              let mejor = -1;
              for (let j = 0; j < k; j++) {
                const c = vs[(j + u + par) % k];
                if (occ[c] === 0 && dE[c] !== LEJOS && dE[c] >= dl && (mejor < 0 || dE[c] > dE[mejor])) mejor = c;
              }
              if (mejor >= 0) {
                occ[l] = 0;
                occ[mejor] = u + 1;
                b.pos[u] = deCaja(b, m, mejor);
                movio = true;
              }
            }
            continue;
          }
        }
        // La lanza pincha desde la segunda fila: con alguien a dos casillas no se adelanta.
        if (b.ti[u] === Tiro.Lanza && !conRuta && lanzaBlancos(b, m, u, cand) > 0) continue;
        if (conRuta) {
          d = hacia[e]!;
          aPunto = true;
        } else {
          if (b.eEsp[e]) continue; // espera la señal: no se mueve ni va a ayudar
          // Cabo suelto de la parte 7: la escuadra cuyo cabo frenó no sigue a los que fingen huir (se queda donde está).
          const frena = fingeE && b.lado[u] === 0 && !!b.fgC && b.fgC[e] === 2;
          let va = md === Modo.Empujar && !frena;
          if (b.ePa[e] === Papel.Cuidadores || frena) va = dl <= 1; // los cuidadores (y la que frenó) no salen: se defienden si llegan
          else if (!va) {
            // Aguantar: van si alguien está cerca, si su escuadra pelea o si una escuadra vecina pelea (no se salta).
            const ge = eraDe(b, b.lado[u]);
            const alcance = quieto + (b.ePa[e] === Papel.Honderos ? ge.tiro.alcance : 0);
            va = dl <= alcance || traba[e] === 1;
            if (!va && dl <= ge.ayuda + alcance) for (let f = 0; f < E && !va; f++) if (traba[f] && b.eLado[f] === b.lado[u] && !b.eEsp[f]) va = true;
          }
          if (va && dl > 1 && dl !== LEJOS) d = dE;
          else if ((b.lado[u] === 0 || b.p3) && hacia[e] && !(va && dl <= 1)) {
            d = hacia[e]!; // aguantan en sus puestos
            aPunto = true;
          } else continue;
        }
      }
      // La fila cerrada, con el enemigo cerca, anda más lento (parte 3: también la de ellos).
      if ((b.lado[u] === 0 || b.p3) && b.eFo[e] === 1 && !cerradaMueve && dl <= R.cierraDist) continue;
    }
    const k = vecinos(b, m, l, vs);
    let mejor = -1;
    if (aPunto) {
      const pr = propia(d, l);
      if (pr === 0 || pr === LEJOS) continue;
      for (let j = 0; j < k; j++) {
        const c = vs[(j + u + par) % k];
        if (occ[c] === 0 && d[c] < pr && (mejor < 0 || d[c] < d[mejor])) mejor = c;
      }
    } else
      for (let j = 0; j < k; j++) {
        const c = vs[(j + u + par) % k];
        if (occ[c] === 0 && d[c] !== LEJOS && (mejor < 0 || d[c] < d[mejor])) mejor = c;
      }
    if (mejor < 0) continue;
    occ[l] = 0;
    occ[mejor] = u + 1;
    b.pos[u] = deCaja(b, m, mejor);
    movio = true;
  }
  return movio;
}

/**
 * Parte 6 (bajo tierra): el relevo. En un pasillo angosto (la casilla del que pelea tiene dos salidas o menos en su
 * nivel, o es una escalera) el cansado del frente (aliento bajo `BAJO.relevoBaja`) cambia de casilla con un compañero
 * de su escuadra que está detrás, fresco (más de `BAJO.relevoSube`) y sin nadie de ellos al lado. Solo los nuestros y
 * solo las escuadras que practicaron relevarse (grado 1 o más): es lo que se practica en paz. Usa `occ` de este paso.
 * Devuelve las unidades que se cambiaron (no dan otro paso en este).
 */
function relevos(b: BatallaP2, m: GameMap): Set<number> | null {
  let out: Set<number> | null = null;
  const vs = [0, 0, 0, 0, 0, 0];
  const cand: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const N = b.lado.length;
  for (let u = 0; u < N; u++) {
    if (b.lado[u] !== 0 || b.st[u] !== Est.Pelea || b.ali[u] >= BAJO.relevoBaja || b.hel[u] || (out && out.has(u))) continue;
    if (gradoDe4(b, b.es[u], 2) < 1) continue;
    const l = local(b, m, b.pos[u]);
    if (l < 0 || occ[l] !== u + 1 || alLado(b, m, u, cand) === 0) continue;
    const k = vecinos(b, m, l, vs);
    let salidas = 0;
    for (let j = 0; j < k; j++) if (mkHoy[vs[j]] & 1) salidas++;
    if (salidas > 2 && m.tiles[deCaja(b, m, l)] !== Tile.Stair) continue;
    for (let j = 0; j < k; j++) {
      const o = occ[vs[j]];
      if (!o) continue;
      const v = o - 1;
      if (b.es[v] !== b.es[u] || b.st[v] !== Est.Pelea || b.ali[v] <= BAJO.relevoSube || b.hel[v] || (out && out.has(v)) || alLado(b, m, v, cand) > 0) continue;
      const pu = b.pos[u];
      b.pos[u] = b.pos[v];
      b.pos[v] = pu;
      occ[l] = v + 1;
      occ[vs[j]] = u + 1;
      (out ??= new Set()).add(u).add(v);
      const r = (b.rlv ??= new Array<number>(b.eLado.length).fill(0));
      while (r.length < b.eLado.length) r.push(0);
      r[b.es[u]]++;
      break;
    }
  }
  return out;
}

/**
 * Parte 2: los puestos de la fila de la escuadra `e` en su destino (índices de la caja): una fila de frente al rumbo
 * guardado (cerrada: hasta 6 de ancho y en dos filas; suelta: hasta 4, separados). Solo casillas caminables.
 */
export function puestosDe(b0: Batalla, m: GameMap, e: number, vivos: number): number[] {
  const b = asegurar(b0);
  const l = local(b, m, b.eDest[e]);
  if (l < 0) return [];
  mkHoy = mascara(b, m);
  const W = b.bw;
  const x = l % W, y = ((l - x) / W) % b.bh, z0 = l - (y * W + x);
  const cerr = b.eFo[e] === 1;
  const v = Math.max(1, vivos);
  const ancho = cerr ? Math.min(6, Math.ceil(v / 2)) : Math.min(4, v);
  const sep = cerr ? 1 : 2;
  const fr = b.eFr[e] & 3;
  const ax = fr === 0 || fr === 2 ? 1 : 0, ay = 1 - ax;
  const bx = fr === 1 ? -1 : fr === 3 ? 1 : 0, by = fr === 0 ? 1 : fr === 2 ? -1 : 0; // atrás: contra el rumbo
  const out: number[] = [];
  for (let k = 0; k < v; k++) {
    const col = k % ancho, fila = Math.floor(k / ancho);
    const off = Math.round((col - (ancho - 1) / 2) * sep);
    const xx = x + ax * off + bx * fila * sep, yy = y + ay * off + by * fila * sep;
    if (xx < 0 || yy < 0 || xx >= W || yy >= b.bh) continue;
    const q = z0 + yy * W + xx;
    if (mkHoy[q] & 1 && !out.includes(q)) out.push(q);
  }
  if (!out.length) out.push(l);
  return out;
}

/** ¿La línea entre dos casillas del mismo nivel (índices del mapa) cruza solo casillas caminables? (para tirar). */
function vistaLibre(b: Batalla, m: GameMap, a: number, c: number): boolean {
  const la = local(b, m, a), lc = local(b, m, c);
  if (la < 0 || lc < 0) return false;
  const W = b.bw;
  const xa = la % W, ya = ((la - xa) / W) % b.bh, base = la - (ya * W + xa);
  const xc = lc % W, yc = ((lc - xc) / W) % b.bh;
  if (lc - (yc * W + xc) !== base) return false;
  const dx = xc - xa, dy = yc - ya, nn = Math.max(Math.abs(dx), Math.abs(dy));
  for (let k = 1; k < nn; k++) {
    const x = xa + Math.round((dx * k) / nn), y = ya + Math.round((dy * k) / nn);
    if (!(mkHoy[base + y * W + x] & 1)) return false;
  }
  return true;
}

/** Distancia al enemigo vivo más cercano a tiro de honda (mismo nivel, vista libre), o −1. */
function aTiro(b: Batalla, m: GameMap, u: number, r: number): number {
  const p = b.pos[u], x = m.xOf(p), y = m.yOf(p), z = m.zOf(p);
  let best = -1;
  for (let v = 0; v < b.lado.length; v++) {
    if (b.lado[v] === b.lado[u] || !vivo(b.st[v])) continue;
    const q = b.pos[v];
    if (m.zOf(q) !== z) continue;
    const dd = Math.max(Math.abs(m.xOf(q) - x), Math.abs(m.yOf(q) - y));
    if (dd > r || (best >= 0 && dd >= best)) continue;
    if (vistaLibre(b, m, p, q)) best = dd;
  }
  return best;
}

/** Los blancos de la honda de `u`: los vivos del otro lado más cercanos a tiro (todos a la misma distancia). */
function blancosHonda(b: Batalla, m: GameMap, u: number, out: number[], humo?: (p: number) => boolean): number {
  const p = b.pos[u], x = m.xOf(p), y = m.yOf(p), z = m.zOf(p);
  // Parte 6: en el humo no se ve a tiro (ni desde él ni hacia él): solo de cerca. Parte 8: el alcance, el de su era.
  const enHumo = !!humo && humo(p);
  let best = (enHumo ? BAJO.humoVista : eraDe(b, b.lado[u]).tiro.alcance) + 1, k = 0;
  for (let v = 0; v < b.lado.length; v++) {
    if (b.lado[v] === b.lado[u] || !vivo(b.st[v])) continue;
    const q = b.pos[v];
    if (m.zOf(q) !== z) continue;
    const dd = Math.max(Math.abs(m.xOf(q) - x), Math.abs(m.yOf(q) - y));
    if (dd < 2 || dd > best || (humo && dd > BAJO.humoVista && humo(q)) || !vistaLibre(b, m, p, q)) continue;
    if (dd < best) {
      best = dd;
      k = 0;
    }
    if (k < out.length) out[k++] = v;
  }
  return k;
}

/** Los del otro lado a dos casillas de `u` (mismo nivel) con la casilla del medio sin roca: los que alcanza su lanza. */
function lanzaBlancos(b: Batalla, m: GameMap, u: number, out: number[]): number {
  const l = local(b, m, b.pos[u]);
  if (l < 0) return 0;
  const W = b.bw, x = l % W, y = ((l - x) / W) % b.bh;
  let k = 0;
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== 2) continue;
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= b.bh) continue;
      const o = occ[l + dy * W + dx];
      if (o === 0) continue;
      const v = o - 1;
      if (b.lado[v] === b.lado[u] || !vivo(b.st[v])) continue;
      const mx = Math.sign(dx) * Math.ceil(Math.abs(dx) / 2), my = Math.sign(dy) * Math.ceil(Math.abs(dy) / 2);
      if (!(mkHoy[l + my * W + mx] & 1)) continue;
      if (k < out.length) out[k++] = v;
    }
  return k;
}

// ------------------------------------------------------------------ el pulso

/** Unidades vivas del lado contrario a `u` en las 8 casillas de al lado (mismo nivel). */
function alLado(b: Batalla, m: GameMap, u: number, out: number[]): number {
  const l = local(b, m, b.pos[u]);
  if (l < 0) return 0;
  const W = b.bw, x = l % W, y = ((l - x) / W) % b.bh;
  let k = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx | dy) === 0) continue;
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= b.bh) continue;
      const o = occ[l + dy * W + dx];
      if (o === 0) continue;
      const v = o - 1;
      if (b.lado[v] !== b.lado[u] && vivo(b.st[v])) out[k++] = v;
    }
  // En la escalera se pelea con el de arriba o el de abajo (el pie de la boca es un frente de una casilla).
  const g = deCaja(b, m, l);
  if (m.tiles[g] === Tile.Stair) {
    const P = b.bw * b.bh, MP = m.w * m.h, z = Math.floor(l / P);
    for (const s of [-1, 1]) {
      if ((s < 0 && z === 0) || (s > 0 && z === b.bd - 1) || m.tiles[g + s * MP] !== Tile.Stair) continue;
      const o = occ[l + s * P];
      if (o && b.lado[o - 1] !== b.lado[u] && vivo(b.st[o - 1])) out[k++] = o - 1;
    }
  }
  return k;
}

function amigosAlLado(b: Batalla, m: GameMap, u: number): number {
  const l = local(b, m, b.pos[u]);
  if (l < 0) return 0;
  const W = b.bw, x = l % W, y = ((l - x) / W) % b.bh;
  let k = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx | dy) === 0) continue;
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= b.bh) continue;
      const o = occ[l + dy * W + dx];
      if (o && b.lado[o - 1] === b.lado[u] && b.st[o - 1] === Est.Pelea) k++;
    }
  return k;
}

/** ¿Hay alguien vivo del otro lado a `r` casillas o menos (mismo nivel)? */
function otroCerca(b: Batalla, m: GameMap, u: number, r: number): boolean {
  const l = local(b, m, b.pos[u]);
  if (l < 0) return false;
  const W = b.bw, x = l % W, y = ((l - x) / W) % b.bh;
  for (let dy = -r; dy <= r; dy++) {
    const yy = y + dy;
    if (yy < 0 || yy >= b.bh) continue;
    for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx;
      if (xx < 0 || xx >= W) continue;
      const o = occ[l + dy * W + dx];
      if (o && b.lado[o - 1] !== b.lado[u] && b.st[o - 1] === Est.Pelea) return true;
    }
  }
  return false;
}

const dist = (m: GameMap, a: number, c: number) => Math.max(Math.abs(m.xOf(a) - m.xOf(c)), Math.abs(m.yOf(a) - m.yOf(c))) + Math.abs(m.zOf(a) - m.zOf(c)) * 4;

/** ¿Es tick de pulso? */
export const esPulso = (b: Batalla, tick: number): boolean => tick > b.t0 && (tick - b.t0) % R.pulso === 0;

/**
 * El pulso: todos los que estaban vivos al empezar pegan a la vez (el que cae en este pulso todavía pega), el ánimo de
 * cada escuadra baja por sus heridas y sube si respira, y las escuadras rotas huyen.
 */
export function pulso(b0: Batalla, m: GameMap, tick: number, seed: number, dif: DificultadId, humo?: (p: number) => boolean): PulsoRes {
  const b = asegurar(b0);
  const res: PulsoRes = { golpes: [], rotas: [], puerta: 0, cede: -1, repliegan: [], sorpresas: [] };
  const n = b.bw * b.bh * b.bd;
  scratch(n);
  mkHoy = mascara(b, m);
  occ.fill(0, 0, n);
  const N = b.lado.length;
  for (let u = 0; u < N; u++) {
    if (!vivo(b.st[u])) continue;
    const l = local(b, m, b.pos[u]);
    if (l >= 0 && occ[l] === 0) occ[l] = u + 1; // apilados: el primero ocupa la casilla
  }
  const rng = new Rng(seed, `batalla:${b.id}:${tick}`);
  const par = ((tick - b.t0) / R.pulso) & 1;
  const cand: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const cae = new Uint8Array(N);
  const trabado = new Uint8Array(N);
  const debil = tick < b.debHasta ? b.deb : 0;
  const ataques = (v: number) => {
    // Cuántos de ellos rodean a v (para el costado).
    return alLado(b, m, v, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  };
  const vistos: number[] = [];
  const golpe = (u: number, v: number, pm: number) => {
    // Parte 2: la escuadra que esperaba escondida sale pegando (la de ellos pierde ánimo una vez); a la que pegan, la vieron.
    const eu = b.es[u], ev = b.es[v];
    if (b.eOc[eu]) {
      b.eOc[eu] = 0;
      // Cabo suelto de la parte 7: la escuadra que reconoció la huida fingida esperaba la vuelta (no la sorprende).
      if (!b.eRota[ev] && !(b.fgC && b.fgC[ev] > 0 && b.fg && b.fg.h === 1)) b.eMo[ev] = Math.max(0, b.eMo[ev] - R.sorpresa - MILICIA.calladosPct * gradoDe4(b, eu, 3));
      res.sorpresas.push(eu);
    }
    if (b.eOc[ev]) vistos.push(ev); // la vieron: se sabe al final del pulso (los golpes de un pulso son a la vez)
    if (pm > R.golpeTope) pm = R.golpeTope;
    if (rng.int(1000) >= pm) return;
    const g = gradoDe(rng, b.arma[u], b.hel[v] ? 0 : b.arm[v]);
    const h = herida(rng, g, dif);
    res.golpes.push({ u, v, grado: h.grado, avisoHoras: h.avisoHoras, enElActo: h.enElActo, secuela: h.secuela });
    if (h.grado !== "leve") cae[v] = 1;
  };
  // Parte 8: cada lado tira con el arma de su era (honda, ballesta, arcabuz, fusil), cada tantos pulsos.
  const ge0 = eraDe(b, 0), ge1 = eraDe(b, 1);
  const kp = Math.floor((tick - b.t0) / R.pulso);
  const tiraL = [kp % ge0.tiro.cada === 0, kp % ge1.tiro.cada === 0];
  // Organizar en paz: mientras alguno de ellos huye, la escuadra que persigue se desarma (pierde la defensa de la fila).
  let persiguen = false;
  if (b.ePe && b.ePe.some((x) => x === 1)) for (let u = 0; u < N && !persiguen; u++) if (b.lado[u] === 1 && b.st[u] === Est.Huye) persiguen = true;
  for (let q = 0; q < N; q++) {
    const u = par ? N - 1 - q : q;
    if (b.st[u] !== Est.Pelea) continue;
    const k = alLado(b, m, u, cand);
    if (k) trabado[u] = 1;
    if (b.hel[u]) continue;
    // Parte 2: sin nadie al lado, la lanza pincha desde la segunda fila y la honda tira de lejos.
    let v = -1, tipo = 100, lejos = false;
    const geU = b.lado[u] ? ge1 : ge0;
    if (k) v = cand[k > 1 ? rng.int(k) : 0];
    else if (b.ti[u] === Tiro.Lanza) {
      const kk = lanzaBlancos(b, m, u, cand);
      if (kk) {
        v = cand[kk > 1 ? rng.int(kk) : 0];
        tipo = geU.lanza;
      }
    } else if (b.ti[u] === Tiro.Honda && tiraL[b.lado[u]]) {
      const kk = blancosHonda(b, m, u, cand);
      if (kk) {
        v = cand[kk > 1 ? rng.int(kk) : 0];
        tipo = geU.tiro.pct + MILICIA.tirarPct * gradoDe4(b, b.es[u], 1);
        lejos = true;
      }
    }
    if (v < 0) continue;
    if (!lejos) trabado[v] = 1;
    let pm = Math.floor((b.fz[u] * 1000) / R.golpeDiv);
    const piso = geU.piso + MILICIA.relevoPct * gradoDe4(b, b.es[u], 2); // relevarse: se cansan menos (parte 8: el relevo de filas del Hierro)
    pm = Math.floor((pm * (piso + Math.floor(((100 - piso) * b.ali[u]) / 100))) / 100);
    if (tipo !== 100) pm = Math.floor((pm * tipo) / 100);
    // Parte 8: el metal de su era contra la armadura de la del otro (con las mismas eras se compensa casi entero).
    if (b.er) {
      const geW = b.lado[v] ? ge1 : ge0;
      pm = Math.floor((pm * (100 + R.eraMetalPct * geU.arma)) / (100 + R.eraMetalPct * geW.armadura));
    }
    if (b.ePa[b.es[u]] === Papel.Golpe) pm = Math.floor((pm * R.golpePct) / 100);
    if (b.lado[u] === 1 && debil) pm = Math.floor((pm * (1000 - debil)) / 1000);
    if (b.lado[u] === 0 && b.plan !== Plan.Campo) pm = Math.floor((pm * muroContra(b.muroPct, ge1)) / 100);
    if (b.st[v] === Est.Huye) pm = Math.floor((pm * R.huyePct) / 100);
    else {
      if (!lejos && ataques(v) >= 3) pm = Math.floor((pm * R.flancoPct) / 100);
      // La defensa de la fila: solo la cerrada (escudos y lanzas); contra las piedras, los escudos juntos las paran.
      const geV = b.lado[v] ? ge1 : ge0;
      if (b.eFo[b.es[v]] === 1 && !(persiguen && b.ePe![b.es[v]] === 1)) {
        // Parte 8: el muro de escudos (desde el Asentamiento) cuenta un compañero más; contra la pólvora, el escudo no para el tiro.
        const am = Math.min(geV.fila, amigosAlLado(b, m, v));
        pm = Math.floor((pm * Math.max(0, 100 - (R.vecinoPct + MILICIA.cerrarPct * gradoDe4(b, b.es[v], 0)) * am)) / 100);
        if (lejos && !geU.perfora) pm = Math.floor((pm * 100) / R.piedrasFilaPct);
      }
      // Parte 8: la trinchera (desde el Vapor) tapa del tiro a la escuadra que aguanta en su puesto.
      if (lejos && geV.trinchera < 100 && b.eModo[b.es[v]] === Modo.Aguantar) pm = Math.floor((pm * geV.trinchera) / 100);
    }
    golpe(u, v, pm);
  }
  for (const e of vistos) b.eOc[e] = 0;
  // La puerta: los de ellos que están a 2 casillas la golpean; los nuestros, desde el muro, a los que la golpean.
  if (b.plan === Plan.Puerta && b.puerta >= 0) {
    let suma = 0, cuantos = 0;
    const junto: number[] = [];
    for (let u = 0; u < N; u++) {
      if (b.lado[u] !== 1 || b.st[u] !== Est.Pelea || dist(m, b.pos[u], b.puerta) > 2 || m.zOf(b.pos[u]) !== m.zOf(b.puerta)) continue;
      junto.push(u);
      if (cuantos < 3 && !b.hel[u]) {
        suma += Math.floor((Math.floor((b.fz[u] * ge1.asedio) / 100) * (1000 - debil)) / 1000);
        cuantos++;
      }
    }
    if (junto.length) b.contacto = 1;
    // Organizar en paz: los zapadores junto a la puerta la tapan mientras la golpean.
    if (suma > 0 && b.ePa)
      for (let u = 0; u < N; u++) {
        if (b.lado[u] !== 0 || b.st[u] !== Est.Pelea || b.ePa[b.es[u]] !== Papel.Zapadores || dist(m, b.pos[u], b.puerta) > 3) continue;
        suma = Math.max(0, suma - Math.floor((b.fz[u] * MILICIA.zapaPct) / 100));
      }
    b.pAcu += suma;
    while (b.pAcu >= R.puertaDiv) {
      b.pAcu -= R.puertaDiv;
      res.puerta++;
    }
    if (b.muroPct > 100 && junto.length)
      for (let u = 0; u < N; u++) {
        if (b.lado[u] !== 0 || b.st[u] !== Est.Pelea || b.hel[u]) continue;
        const v = junto[junto.length > 1 ? rng.int(junto.length) : 0];
        golpe(u, v, Math.floor((Math.floor((b.fz[u] * 1000) / R.golpeDiv) * FORMULA.desdeMuroPct) / 100));
      }
  }
  // Aliento y caídos.
  for (let u = 0; u < N; u++) {
    if (!vivo(b.st[u])) continue;
    // Parte 6: en un cuarto con humo se cansan más y no toman aire.
    if (humo && humo(b.pos[u])) b.ali[u] = Math.max(0, b.ali[u] - (trabado[u] ? R.alientoBaja : 0) - BAJO.humoAli);
    else b.ali[u] = trabado[u] ? Math.max(0, b.ali[u] - R.alientoBaja) : Math.min(100, b.ali[u] + R.alientoSube);
  }
  if (res.golpes.length || res.puerta) {
    b.contacto = 1;
    b.ult = tick;
  }
  // El ánimo de cada escuadra: lo que duele cada golpe pesa por los que eran al empezar.
  const baja = new Array<number>(b.eLado.length).fill(0);
  for (const g of res.golpes) {
    const e = b.es[g.v];
    baja[e] += bajaDe(g.grado);
  }
  // Organizar en paz: con cuidadores en pie, cada caído nuestro duele menos.
  if (b.ePa && b.ePa.some((p, e) => p === Papel.Cuidadores && b.eLado[e] === 0)) {
    let cuidan = false;
    for (let u = 0; u < N && !cuidan; u++) if (b.lado[u] === 0 && b.st[u] === Est.Pelea && b.ePa[b.es[u]] === Papel.Cuidadores) cuidan = true;
    if (cuidan) for (let e = 0; e < baja.length; e++) if (b.eLado[e] === 0 && baja[e]) baja[e] = Math.floor((baja[e] * MILICIA.cuidaPct) / 100);
  }
  for (let u = 0; u < N; u++) if (cae[u]) {
    b.st[u] = Est.Caido;
    const e = b.es[u];
    // Organizar en paz: si cae uno, les duele a los suyos (cada lazo con alguien de su escuadra que sigue vivo).
    if (b.lzP)
      for (let i = 0; i + 1 < b.lzP.length; i += 2) {
        const o = b.lzP[i] === u ? b.lzP[i + 1] : b.lzP[i + 1] === u ? b.lzP[i] : -1;
        if (o >= 0 && vivo(b.st[o]) && !cae[o]) b.eMo[e] -= MILICIA.lazoDuele;
      }
    if (b.eCabo[e] === u) {
      b.eMo[e] -= R.cabo;
      // El cabo nuevo: el primero vivo de la escuadra.
      for (let w = 0; w < N; w++) if (b.es[w] === e && vivo(b.st[w])) {
        b.eCabo[e] = w;
        break;
      }
    }
  }
  for (let e = 0; e < b.eLado.length; e++) {
    if (baja[e]) b.eMo[e] -= Math.floor((baja[e] * FORMULA.aguanteK + b.eN[e] - 1) / Math.max(1, b.eN[e]));
    if (b.eRota[e]) continue;
    // Respira: sin nadie de los otros a `respiraDist` (ventana en la ocupación, no todos contra todos).
    let cerca = false;
    let quedan = 0;
    for (let u = 0; u < N && !cerca; u++) {
      if (b.es[u] !== e || b.st[u] !== Est.Pelea) continue;
      quedan++;
      if (otroCerca(b, m, u, R.respiraDist)) cerca = true;
    }
    if (!cerca && quedan) b.eMo[e] = Math.min(b.eMo0[e], b.eMo[e] + R.respira);
    if (b.eMo[e] < 0) b.eMo[e] = 0;
  }
  // Parte 2: las escuadras que llegaron a los caídos que aceptaban vuelven (dando la cara, sin romperse).
  for (let e = 0; e < b.eLado.length; e++) {
    if (b.eRota[e] || b.eModo[e] === Modo.Volver || b.eVu[e] >= 100) continue;
    let caidos = 0, pie = 0;
    for (let u = 0; u < N; u++) if (b.es[u] === e) {
      if (b.st[u] === Est.Caido) caidos++;
      else if (b.st[u] === Est.Pelea) pie++;
    }
    if (!pie || caidos * 100 < b.eVu[e] * b.eN[e]) continue;
    b.eModo[e] = Modo.Volver;
    b.eEsp[e] = 0;
    res.repliegan.push(e);
  }
  // Se rompen.
  for (let e = 0; e < b.eLado.length; e++) {
    if (b.eRota[e] || !cede(b.eMo[e])) continue;
    b.eRota[e] = 1;
    res.rotas.push(e);
    let ancla = -1;
    for (let u = 0; u < N; u++) if (b.es[u] === e && b.st[u] === Est.Pelea) {
      b.st[u] = Est.Huye;
      if (ancla < 0) ancla = b.pos[u];
    }
    // Ver romperse a la escuadra de al lado duele.
    if (ancla >= 0)
      for (let f = 0; f < b.eLado.length; f++) {
        if (f === e || b.eRota[f] || b.eLado[f] !== b.eLado[e]) continue;
        let ve = false;
        for (let u = 0; u < N && !ve; u++) if (b.es[u] === f && b.st[u] === Est.Pelea && dist(m, b.pos[u], ancla) <= R.vecinoRompeDist) ve = true;
        if (ve) b.eMo[f] = Math.max(0, b.eMo[f] - Math.floor((R.vecinoRompe * eraDe(b, b.eLado[f]).contagio) / 100));
      }
  }
  // ¿Queda alguien peleando (o llegando) de cada lado?
  const hay = [false, false];
  for (let u = 0; u < N; u++) if (b.st[u] === Est.Pelea || b.st[u] === Est.Llega) hay[b.lado[u]] = true;
  if (b.reserva > 0) hay[1] = true;
  res.cede = !hay[0] && !hay[1] ? 2 : !hay[0] ? 0 : !hay[1] ? 1 : -1;
  return res;
}

/** Parte 8: lo que vale el muro de los nuestros contra ellos (el cañón baja la parte sobre 100). */
function muroContra(muroPct: number, ellos: GuerraEra): number {
  return muroPct <= 100 ? muroPct : 100 + Math.floor(((muroPct - 100) * ellos.muroContra) / 100);
}

/** Ánimo de un lado para la vista y el aguante de siempre (promedio de sus escuadras, pesado por cabezas). */
export function animoLado(b: Batalla, lado: number): number {
  let s = 0, n = 0;
  for (let e = 0; e < b.eLado.length; e++) if (b.eLado[e] === lado) {
    s += b.eMo[e] * b.eN[e];
    n += b.eN[e];
  }
  return n ? Math.floor(s / n) : 0;
}

/** Para las pruebas: la distancia que ve cada unidad hacia los otros este tick (LEJOS = 32767). */
export function distancias(b: Batalla, m: GameMap): number[] {
  const n = b.bw * b.bh * b.bd;
  scratch(n);
  mkHoy = mascara(b, m);
  const [d0, d1] = buf;
  occ.fill(0, 0, n);
  const f0: number[] = [], f1: number[] = [];
  for (let u = 0; u < b.lado.length; u++) {
    const s = b.st[u];
    if (s !== Est.Pelea && s !== Est.Llega) continue;
    const l = local(b, m, b.pos[u]);
    if (l < 0 || occ[l]) continue;
    occ[l] = u + 1;
    (b.lado[u] === 0 ? f0 : f1).push(l);
  }
  campo(b, m, f0, d0);
  campo(b, m, f1, d1);
  return b.pos.map((p, u) => {
    const l = local(b, m, p);
    return l < 0 ? -1 : (b.lado[u] === 0 ? d1 : d0)[l];
  });
}
