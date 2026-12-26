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
import { BATALLA } from "../../content/batalla";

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
  };
}

/** Agrega una unidad a la escuadra `e` (−1: escuadra nueva con ánimo `mo`). Devuelve su índice. */
export function agregar(b: Batalla, u: UnidadNueva, e: number, mo: number): number {
  const k = b.lado.length;
  if (e < 0) {
    e = b.eLado.length;
    b.eLado.push(u.lado);
    b.eMo.push(mo);
    b.eMo0.push(mo);
    b.eN.push(0);
    b.eRota.push(0);
    b.eCabo.push(k);
  }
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
const LEJOS = 0x7fff;

function scratch(n: number): void {
  if (cola.length >= n) return;
  let s = 1024;
  while (s < n) s <<= 1;
  buf = [new Int16Array(s), new Int16Array(s), new Int16Array(s), new Int16Array(s)];
  cola = new Int32Array(s);
  occ = new Int16Array(s);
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
export function pasos(b: Batalla, m: GameMap, tick: number): boolean {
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
  // d0: distancia a los nuestros (la siguen los de ellos); d1: a los de ellos (la siguen los nuestros).
  const conPuerta = b.plan === Plan.Puerta;
  const metaL = local(b, m, b.meta);
  campo(b, m, conPuerta ? juntoPuerta(b, m) : f0.length ? f0 : metaL >= 0 ? [metaL] : [], d0);
  campo(b, m, f1, d1);
  const campL = local(b, m, b.camp), refL = local(b, m, b.ref0);
  if (huyen[1]) campo(b, m, campL >= 0 ? [campL] : [], d2);
  if (huyen[0]) campo(b, m, refL >= 0 ? [refL] : [], d3);
  const vs: number[] = [0, 0, 0, 0, 0, 0];
  const N = b.lado.length;
  const par = (dt / R.paso) & 1;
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
  const cand: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  // ¿Qué escuadras nuestras ya tocan a alguien? (la escuadra va junta; y la regla de ayudar al vecino).
  const traba = new Uint8Array(b.eLado.length);
  for (let u = 0; u < N; u++) {
    if (b.st[u] !== Est.Pelea) continue;
    const l = local(b, m, b.pos[u]);
    if (l < 0) continue;
    if (alLado(b, m, u, cand) > 0 || dDe(b.lado[u] === 0 ? d1 : d0, l) <= 2) traba[b.es[u]] = 1;
  }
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
    let d: Int16Array;
    if (s === Est.Huye) {
      d = b.lado[u] === 1 ? d2 : d3; // sin refugio en la caja, sale (a los nuestros los lleva el camino de siempre)
      const dh = dDe(d, l);
      if (dh <= 1 || dh === LEJOS) {
        b.st[u] = Est.Fuera;
        occ[l] = 0;
        continue;
      }
    } else {
      if (alLado(b, m, u, cand) > 0) continue; // al lado de uno de los otros: pega, no camina
      d = b.lado[u] === 1 ? d0 : d1;
      const dl = dDe(d, l);
      if (dl <= 1 || dl === LEJOS) continue;
      if (!b.planLado[b.lado[u]]) {
        // Aguantar: van si alguien está cerca, si su escuadra pelea o si una escuadra vecina pelea (no se salta).
        let va = dl <= quieto || traba[b.es[u]] === 1;
        if (!va && dl <= R.ayudaDist + quieto) for (let e = 0; e < b.eLado.length && !va; e++) if (traba[e] && b.eLado[e] === b.lado[u]) va = true;
        if (!va) continue;
      }
    }
    const k = vecinos(b, m, l, vs);
    let mejor = -1;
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
export function pulso(b: Batalla, m: GameMap, tick: number, seed: number, dif: DificultadId): PulsoRes {
  const res: PulsoRes = { golpes: [], rotas: [], puerta: 0, cede: -1 };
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
  const golpe = (u: number, v: number, pm: number) => {
    if (pm > R.golpeTope) pm = R.golpeTope;
    if (rng.int(1000) >= pm) return;
    const g = gradoDe(rng, b.arma[u], b.hel[v] ? 0 : b.arm[v]);
    const h = herida(rng, g, dif);
    res.golpes.push({ u, v, grado: h.grado, avisoHoras: h.avisoHoras, enElActo: h.enElActo, secuela: h.secuela });
    if (h.grado !== "leve") cae[v] = 1;
  };
  for (let q = 0; q < N; q++) {
    const u = par ? N - 1 - q : q;
    if (b.st[u] !== Est.Pelea) continue;
    const k = alLado(b, m, u, cand);
    if (k) trabado[u] = 1;
    if (!k || b.hel[u]) continue;
    const v = cand[k > 1 ? rng.int(k) : 0];
    trabado[v] = 1;
    let pm = Math.floor((b.fz[u] * 1000) / R.golpeDiv);
    pm = Math.floor((pm * (60 + Math.floor((40 * b.ali[u]) / 100))) / 100);
    if (b.lado[u] === 1 && debil) pm = Math.floor((pm * (1000 - debil)) / 1000);
    if (b.lado[u] === 0 && b.plan !== Plan.Campo) pm = Math.floor((pm * b.muroPct) / 100);
    if (b.st[v] === Est.Huye) pm = Math.floor((pm * R.huyePct) / 100);
    else {
      if (ataques(v) >= 3) pm = Math.floor((pm * R.flancoPct) / 100);
      const am = Math.min(R.vecinosMax, amigosAlLado(b, m, v));
      pm = Math.floor((pm * (100 - R.vecinoPct * am)) / 100);
    }
    golpe(u, v, pm);
  }
  // La puerta: los de ellos que están a 2 casillas la golpean; los nuestros, desde el muro, a los que la golpean.
  if (b.plan === Plan.Puerta && b.puerta >= 0) {
    let suma = 0, cuantos = 0;
    const junto: number[] = [];
    for (let u = 0; u < N; u++) {
      if (b.lado[u] !== 1 || b.st[u] !== Est.Pelea || dist(m, b.pos[u], b.puerta) > 2 || m.zOf(b.pos[u]) !== m.zOf(b.puerta)) continue;
      junto.push(u);
      if (cuantos < 3 && !b.hel[u]) {
        suma += Math.floor((b.fz[u] * (1000 - debil)) / 1000);
        cuantos++;
      }
    }
    if (junto.length) b.contacto = 1;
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
    b.ali[u] = trabado[u] ? Math.max(0, b.ali[u] - R.alientoBaja) : Math.min(100, b.ali[u] + R.alientoSube);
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
  for (let u = 0; u < N; u++) if (cae[u]) {
    b.st[u] = Est.Caido;
    const e = b.es[u];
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
        if (ve) b.eMo[f] = Math.max(0, b.eMo[f] - R.vecinoRompe);
      }
  }
  // ¿Queda alguien peleando (o llegando) de cada lado?
  const hay = [false, false];
  for (let u = 0; u < N; u++) if (b.st[u] === Est.Pelea || b.st[u] === Est.Llega) hay[b.lado[u]] = true;
  if (b.reserva > 0) hay[1] = true;
  res.cede = !hay[0] && !hay[1] ? 2 : !hay[0] ? 0 : !hay[1] ? 1 : -1;
  return res;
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
