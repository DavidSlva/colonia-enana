/**
 * Ciudades vecinas, parte 2 ("Entrar a mirar"): LEVANTAR la ciudad de un clan. Puro: de la semilla del mundo, el id del
 * clan y unos pocos números de su ficha (era, gente, pico, muralla, quiebra) sale siempre la misma ciudad. No se guarda
 * ningún mapa: la ficha de `vecinos/` basta (anexo técnico, sección 3; prototipo `ciudad.mjs`).
 *
 *  1. TRAZADO (solo semilla + clan): plaza al centro, 3 o 4 calles que se doblan un poco (la primera, de 3 casillas de
 *     ancho; las otras, de 2) y una lista fija de hasta 110 parcelas de 5 × 5 ordenadas por cercanía a la plaza y a una
 *     calle. El orden es el orden en que se construyen: crecer NUNCA mueve una casa anterior.
 *  2. CASAS = gente / 7 (8 desde el Hierro, 10 desde los Gremios), tope 48. Las que sobran del pico quedan vacías dos
 *     años tras una quiebra y después caídas (sin techo, con muros que faltan).
 *  3. ERA DE CADA CASA: la de la ciudad, salvo las que todavía no renovaron desde que subió de era (se renuevan dos por
 *     estación desde el centro). No se guarda por casa: sale del hito.
 *  4. MURALLA (si la ficha la tiene: belicosos, atacados o desde el Hierro): encierra las casas que había el año en que
 *     la levantaron; las parcelas que la tocarían se saltan (arrabal afuera). Los pasos caen donde cruza una calle.
 *  5. TRES SEÑAS de su cultura y no más: torres junto a las puertas (belicosos, o desde el Bronce con muralla), la
 *     piedra del rito en la plaza (fe alta) y el taller con su fuego junto a la plaza (artesanía alta).
 *  6. LUGAR: bioma, árboles y roca del generador local de su celda (`generateMap` con `siteAt`), con el centro allanado.
 *
 * Determinismo: nada de `Math.random` ni de flujos de la partida; las vueltas van por una tabla de enteros (`COS`) para
 * que la misma ciudad salga igual en cualquier motor. 128 × 128 × 2 (superficie y macizo): unos 0,1 MB.
 */
import { GameMap, Tile } from "../map";
import { generateMap } from "../worldgen";
import { Mat } from "../materials";
import type { SiteParams } from "../world/site";
import { TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { Roto, ROTO_ESPERA } from "./roto";

/** Lado del mapa de toda ciudad (un solo tamaño: la planta es la misma de la aldea a la ciudad). */
export const LADO = 128;
/** Niveles: la superficie y el nivel de la sala honda (parte 3); desde el Hierro, uno más abajo (`profDe`). */
export const PROF = 2;
/** Niveles del mapa de una ciudad de la era `era`: la sala honda baja dos niveles desde el Hierro. */
export const profDe = (era: number): number => (era >= 3 ? PROF + 1 : PROF);
const C = LADO >> 1;
export const PARCELAS_MAX = 110;
/** Distancia máxima del centro de una parcela a la plaza (deja un cinturón abierto de 20 casillas o más). */
const RADIO_PARCELAS = 40;
export const CASAS_TOPE = 48;
/** Gente por casa según la era (índice de ERAS): 7, 8 desde el Hierro, 10 desde los Gremios. */
export const gentePorCasa = (era: number): number => (era >= 4 ? 10 : era >= 3 ? 8 : 7);
/** Casas que se renuevan a la era nueva por estación, desde el centro. */
const RENUEVA_POR_ESTACION = 2;
/** Años que una casa queda vacía tras una quiebra antes de caerse. */
const VACIA_ANIOS = 2;

/** Lados de la puerta, en el orden de `PUERTAS` de tres/modelos/muros.ts: norte, sur, oeste, este. */
export const LADO_N = 0, LADO_S = 1, LADO_O = 2, LADO_E = 3;
const PUERTA_DX = [2, 2, 0, 4], PUERTA_DY = [0, 4, 2, 2];

// ------------------------------------------------------------------ azar y vueltas, en enteros

/** Azar fijo de una semilla y hasta tres números (el del prototipo). */
export function h(s: number, a: number, b = 0, c = 0): number {
  let x = (s | 0) ^ Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35);
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  return (x ^ (x >>> 15)) >>> 0;
}

/** Una vuelta entera en ANG pasos; COS en 1/4096 de casilla (tabla de enteros: igual en todo motor). */
const ANG = 1024;
const FP = 4096;
const COS = new Int32Array(ANG);
for (let i = 0; i < ANG; i++) COS[i] = Math.round(Math.cos((2 * Math.PI * i) / ANG) * FP);
const cosA = (a: number) => COS[((a % ANG) + ANG) % ANG];
const sinA = (a: number) => COS[((((a - ANG / 4) % ANG) + ANG) % ANG)];
/** Redondeo de un valor en 1/FP de casilla. */
const rnd = (v: number) => Math.floor((v + FP / 2) / FP);
const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

// ------------------------------------------------------------------ 1. trazado

export interface Parcela {
  /** Esquina noroeste. */
  x: number;
  y: number;
  /** Lado de la puerta (LADO_*). */
  lado: number;
  /** Orden en la lista fija (el orden en que se construye). */
  k: number;
}

export interface Trazado {
  semilla: number;
  /** Casillas de la plaza (y·LADO + x). */
  plaza: number[];
  /** Casillas de cada calle, de la plaza hacia afuera. La primera es la principal (3 de ancho). */
  calles: number[][];
  par: Parcela[];
}

/** Semilla de la ciudad: la del mundo con el id del clan (la planta no depende de nada más). */
export const semillaCiudad = (mundo: number, clan: number): number => h(mundo, clan + 1, 0x51ed);

/** La planta: plaza, calles y la lista fija de parcelas. Solo depende de la semilla. */
export function trazado(semilla: number): Trazado {
  const L = LADO;
  // 0 libre, 1 calle, 2 plaza, 3 parcela.
  const occ = new Uint8Array(L * L);
  const plaza: number[] = [];
  for (let y = C - 5; y <= C + 5; y++)
    for (let x = C - 5; x <= C + 5; x++) {
      const r = 43 + (h(semilla, x, y) % 10); // radio 3,6 + hasta 0,75, en doceavos
      if (((x - C) ** 2 + (y - C) ** 2) * 144 < r * r) {
        plaza.push(y * L + x);
        occ[y * L + x] = 2;
      }
    }
  const nC = 3 + (h(semilla, 1) % 2);
  const a0 = h(semilla, 2) % ANG;
  const calles: number[][] = [];
  const pts: [number, number][][] = [];
  for (let k = 0; k < nC; k++) {
    let a = a0 + Math.floor((k * ANG) / nC) + Math.trunc((((h(semilla, 3, k) % 80) - 40) * ANG) / 628);
    let x = C * FP, y = C * FP;
    const T: number[] = [];
    const P: [number, number][] = [];
    for (let s = 0; s < 88; s++) {
      a += Math.trunc((((h(semilla, 4, k, s) % 100) - 50) * 181) / 1000);
      x += cosA(a) >> 1;
      y += sinA(a) >> 1;
      const X = rnd(x), Y = rnd(y);
      if (X < 1 || Y < 1 || X >= L - 2 || Y >= L - 2) break;
      P.push([X, Y]);
      const ancho = k === 0 ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0], [0, 1]];
      for (const [dx, dy] of ancho) {
        const i = (Y + dy) * L + X + dx;
        if (!occ[i]) {
          occ[i] = 1;
          T.push(i);
        }
      }
    }
    calles.push(T);
    pts.push(P);
  }
  // Candidatas: cerca de la plaza y de una calle, con algo de azar.
  const cand: [number, number, number][] = [];
  for (let y = 2; y < L - 7; y++)
    for (let x = 2; x < L - 7; x++) {
      const d = dist(x + 2, y + 2, C, C);
      if (d > RADIO_PARCELAS) continue;
      let c2 = 1e9;
      for (const P of pts)
        for (let q = 0; q < P.length; q += 3) {
          const dx = P[q][0] - x - 2, dy = P[q][1] - y - 2;
          const v = dx * dx + dy * dy;
          if (v < c2) c2 = v;
        }
      cand.push([d + Math.sqrt(c2) * 0.55 + (h(semilla, x, y, 7) % 100) / 28, x, y]);
    }
  cand.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]);
  const par: Parcela[] = [];
  const cerca = (X: number, Y: number) => {
    let m = dist(X, Y, C, C) * 0.8;
    for (const P of pts) for (let q = 0; q < P.length; q += 2) m = Math.min(m, dist(P[q][0], P[q][1], X, Y));
    return m;
  };
  for (const [, x, y] of cand) {
    if (par.length >= PARCELAS_MAX) break;
    let ok = true;
    for (let j = 0; j < 5 && ok; j++) for (let i = 0; i < 5; i++) if (occ[(y + j) * L + x + i]) ok = false;
    for (let j = -1; j < 6 && ok; j++) for (let i = -1; i < 6; i++) if (occ[(y + j) * L + x + i] === 3) ok = false;
    if (!ok) continue;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) occ[(y + j) * L + x + i] = 3;
    let lado = LADO_S, bd = 1e9;
    for (const l of [LADO_S, LADO_N, LADO_E, LADO_O]) {
      const X = l === LADO_O ? x - 1 : l === LADO_E ? x + 5 : x + 2;
      const Y = l === LADO_N ? y - 1 : l === LADO_S ? y + 5 : y + 2;
      const m = cerca(X, Y);
      if (m < bd) (bd = m), (lado = l);
    }
    par.push({ x, y, lado, k: par.length });
  }
  return { semilla, plaza, calles, par };
}

// ------------------------------------------------------------------ 4. muralla

export interface Muralla {
  /** Casillas del muro (y·LADO + x), cerrado en vecindad de cuatro. */
  muros: number[];
  /** Casillas de calle donde la cruza (los pasos), con su calle. */
  pasos: { pos: number; calle: number }[];
}

const RAYOS = 64;

/** Muralla alrededor de las primeras `n` parcelas (las que había cuando la levantaron). */
export function muralla(t: Trazado, n: number): Muralla {
  const L = LADO;
  const dentro = new Uint8Array(L * L);
  for (const p of t.par.slice(0, n))
    for (let j = -4; j <= 8; j++)
      for (let i = -4; i <= 8; i++) {
        const X = p.x + i, Y = p.y + j;
        const a = Math.max(0, -i, i - 4), b = Math.max(0, -j, j - 4);
        if (X > 0 && Y > 0 && X < L - 1 && Y < L - 1 && a * a + b * b <= 12) dentro[Y * L + X] = 1;
      }
  for (const i of t.plaza) dentro[i] = 1;
  // Por rayos: el radio de lo de adentro en cada dirección, alisado.
  const rad: number[] = [];
  for (let k = 0; k < RAYOS; k++) {
    const a = (k * ANG) / RAYOS;
    let r = 0;
    for (let q2 = 4; q2 < 92; q2++) {
      const X = rnd(C * FP + (cosA(a) * q2) / 2), Y = rnd(C * FP + (sinA(a) * q2) / 2);
      if (X > 1 && Y > 1 && X < L - 2 && Y < L - 2 && dentro[Y * L + X]) r = q2 / 2;
    }
    rad.push(r + 0.5);
  }
  const mx = rad.map((_, i) => Math.max(...[-3, -2, -1, 0, 1, 2, 3].map((d) => rad[(i + d + RAYOS) % RAYOS])));
  const s = mx.map((v, i) => (mx[(i + RAYOS - 2) % RAYOS] + mx[(i + RAYOS - 1) % RAYOS] + v + mx[(i + 1) % RAYOS] + mx[(i + 2) % RAYOS]) / 5);
  const S = new Map<number, number>();
  const poner = (X: number, Y: number) => {
    if (X >= 1 && Y >= 1 && X <= L - 2 && Y <= L - 2) S.set(Y * L + X, Y * L + X);
  };
  let px = -1, py = -1;
  const paso = ANG / RAYOS;
  for (let u = 0; u <= ANG; u++) {
    const k = Math.floor(u / paso) % RAYOS, f = (u % paso) / paso;
    const r = Math.min(44, s[k] * (1 - f) + s[(k + 1) % RAYOS] * f);
    const X = rnd(C * FP + cosA(u) * r), Y = rnd(C * FP + sinA(u) * r);
    if (px >= 0) {
      // De a un paso por eje: el muro queda cerrado en vecindad de cuatro.
      let x = px, y = py;
      while (x !== X || y !== Y) {
        if (x !== X) x += Math.sign(X - x);
        else y += Math.sign(Y - y);
        poner(x, y);
      }
    } else poner(X, Y);
    px = X;
    py = Y;
  }
  const pasos: { pos: number; calle: number }[] = [];
  t.calles.forEach((T, c) => {
    for (const i of T) if (S.delete(i)) pasos.push({ pos: i, calle: c });
  });
  return { muros: [...S.values()].sort((a, b) => a - b), pasos };
}

/** Las parcelas que valen: las de antes de la muralla y, después, las que no la tocan (arrabal o huecos de adentro). */
export function parcelas(t: Trazado, n: number, m: Muralla | null): Parcela[] {
  if (!m || !m.muros.length) return t.par;
  const S = new Set<number>([...m.muros, ...m.pasos.map((p) => p.pos)]);
  return t.par.filter((p, k) => {
    if (k < n) return true;
    for (let j = -1; j < 6; j++) for (let i = -1; i < 6; i++) if (S.has((p.y + j) * LADO + p.x + i)) return false;
    return true;
  });
}

// ------------------------------------------------------------------ la ciudad entera

/** Lo que hace falta para levantar una ciudad (todo de la ficha y del mundo: `entradaDe` en visita.ts). */
export interface EntradaCiudad {
  /** Semilla del mundo. */
  mundo: number;
  clan: number;
  sitio: SiteParams;
  era: number;
  /** Gente de hoy (niños, adultos, ancianos) y su pico. */
  gente: [number, number, number];
  pico: number;
  /** Muralla: [tick, casas que encierra]. */
  muralla?: readonly [number, number];
  /** Tick de la última quiebra y del último paso de era. */
  quiebra?: number;
  subeEra?: number;
  ruina: boolean;
  /** Ciudades vecinas, parte 3: lo roto de la ficha (`FichaCiudad.r`, ver roto.ts). */
  roto?: readonly (readonly number[])[];
  belicoso: boolean;
  /** Valores de su cultura que dan señas (−50..50). */
  fe: number;
  artesania: number;
  tick: number;
}

export const enum EstadoCasa {
  Viva = 0,
  Vacia = 1,
  Caida = 2,
  /** Parte 3: quemada hace menos de una estación (ceniza adentro); después es caída hasta que la reparan. */
  Quemada = 3,
}

export interface CasaCiudad {
  /** Orden en las parcelas válidas (k < casas vivas = habitada). */
  k: number;
  x: number;
  y: number;
  lado: number;
  /** Casilla de la puerta (y·LADO + x, nivel 0). */
  puerta: number;
  era: number;
  estado: EstadoCasa;
  viven: number;
}

export interface Entrada {
  pos: number;
  ancho: number;
  /** Parte 3: "brecha" (la muralla rota) y "secreta" (la salida de la sala honda, en el nivel 0). */
  k: "puerta" | "boca" | "brecha" | "secreta";
  /** La calle por donde entra (−1 en brechas y en la secreta). */
  calle: number;
  /** Parte 3: la puerta está rota (sin puerta y con las jambas caídas). */
  rota?: boolean;
}

/**
 * Parte 3: la SALA HONDA bajo la plaza (en el contrato con la guerra era la parte 5; vino con la parte 3 porque el
 * macizo ya estaba vacío): una escalera desde la plaza baja a la sala, con la despensa a un lado y el refugio al otro,
 * y un túnel que sale lejos, afuera de la muralla, a una escalera escondida (la entrada `secreta` de la guerra). Desde
 * el Hierro, otro nivel más abajo: el refugio hondo. Índices del mapa ENTERO (z·L·L + y·L + x) salvo donde se dice.
 */
export interface SalaHonda {
  /** Niveles bajo la plaza: 1, o 2 desde el Hierro. */
  niveles: number;
  /** Casilla de la escalera en la plaza (nivel 0; debajo sigue en el nivel 1). */
  escalera: number;
  sala: number[];
  despensa: number[];
  refugio: number[];
  /** El refugio hondo del nivel 2 (vacío antes del Hierro). */
  hondo: number[];
  /** El túnel de la sala a la salida (nivel 1). */
  tunel: number[];
  /** La salida secreta: casilla del nivel 0 (una escalera entre los árboles, afuera de la muralla). */
  secreta: number;
  /** Respiraderos: casillas del nivel 0 sobre la sala (para la sed y el humo de la guerra). */
  respiraderos: number[];
  /** Lo que guardan de verdad: dónde y cuánto (sale de su gente y su era; nada en una ruina). */
  botin: { pos: number; k: "comida" | "piedra" | "mineral" | "obra"; n: number }[];
}

/** La ciudad levantada: lo que la visita dibuja y lo que la guerra recibirá en `plazaDeGuerra`. */
export interface PlanoCiudad {
  map: GameMap;
  /** Valor 3D de los muros levantados (1 + era) por casilla del nivel 0. */
  muros: Uint8Array;
  trazado: Trazado;
  casas: CasaCiudad[];
  muralla: number[];
  /** Año (de la partida) de la muralla, o 0. */
  murallaAnio: number;
  entradas: Entrada[];
  /** Centro de la plaza (el corazón) y su pozo. */
  plaza: number;
  pozo: number;
  huertos: number[];
  /** Torres (esquina de cada una de 2 × 2). */
  torres: number[];
  /** La piedra del rito (−1 sin ella) y el fuego del taller (−1 sin él). */
  rito: number;
  taller: number;
  /** Lo de la ficha con que se levantó. */
  era: number;
  vivas: number;
  /** Parte 3: la sala honda y las calles cuya puerta está rota. */
  honda: SalaHonda;
}

/** Era con que se dibuja la casa k: las del centro se renuevan primero desde que la ciudad subió de era. */
function eraDeCasa(e: EntradaCiudad, k: number): number {
  if (e.subeEra === undefined || e.era === 0) return e.era;
  const est = Math.max(0, Math.floor((e.tick - e.subeEra) / TICKS_PER_SEASON));
  return k < RENUEVA_POR_ESTACION * (est + 1) ? e.era : e.era - 1;
}

/** La piedra con que construyen: la más común del macizo de su lugar (lo que sale al picar ahí). */
function piedraDe(m: GameMap): number {
  const n = new Map<number, number>();
  const plano = m.w * m.h;
  for (let i = plano; i < 2 * plano; i += 7) if (m.tiles[i] === Tile.Rock) n.set(m.mats[i], (n.get(m.mats[i]) ?? 0) + 1);
  let best = Mat.Arenisca as number, bn = -1;
  for (const [k, v] of [...n].sort((a, b) => a[0] - b[0])) if (v > bn) (bn = v), (best = k);
  return best;
}

/** Levanta la ciudad. Pura: misma entrada, misma ciudad (prueba en levantar.test.ts). */
export function levantarCiudad(e: EntradaCiudad): PlanoCiudad {
  const L = LADO;
  const sem = semillaCiudad(e.mundo, e.clan);
  const t = trazado(sem);
  const total = e.gente[0] + e.gente[1] + e.gente[2];
  const gpc = gentePorCasa(e.era);
  const vivas = e.ruina ? 0 : Math.min(CASAS_TOPE, Math.floor(total / gpc));
  const pico = Math.max(vivas, Math.min(CASAS_TOPE, Math.floor(e.pico / gpc)));
  const nMur = e.muralla ? Math.max(1, Math.min(CASAS_TOPE, e.muralla[1])) : 0;
  const mur = nMur ? muralla(t, nMur) : null;
  const par = parcelas(t, nMur, mur);
  const vacias = !e.ruina && e.quiebra !== undefined && e.tick - e.quiebra < VACIA_ANIOS * TICKS_PER_YEAR;

  // 6. El lugar: el mapa local de su celda, con la ciudad allanada.
  const prof = profDe(e.era);
  const map = generateMap(L, L, prof, e.mundo ^ sem, e.sitio);
  const plano = L * L;
  for (let i = plano; i < prof * plano; i++) if (map.tiles[i] === Tile.Water || map.tiles[i] === Tile.Open) map.tiles[i] = Tile.Rock;
  const usadas = par.slice(0, Math.max(pico, 1) + Math.ceil(pico / 3) + 2);
  let rc = 9;
  for (const p of usadas) rc = Math.max(rc, Math.ceil(dist(p.x + 2, p.y + 2, C, C)) + 6);
  if (mur) for (const i of mur.muros) rc = Math.max(rc, Math.ceil(dist(i % L, Math.floor(i / L), C, C)) + 3);
  const cover = map.cover || Mat.Hierba;
  for (let y = 0; y < L; y++)
    for (let x = 0; x < L; x++) {
      const borde = rc + (h(sem, x, y, 3) % 3);
      if ((x - C) ** 2 + (y - C) ** 2 > borde * borde) continue;
      map.tiles[y * L + x] = Tile.Open;
      map.mats[y * L + x] = cover;
    }
  for (const T of t.calles) for (const i of T) {
    map.tiles[i] = Tile.Open;
    map.mats[i] = Mat.Grava;
  }
  for (const i of t.plaza) map.mats[i] = Mat.Pedregal;
  const piedra = piedraDe(map);
  const muros = new Uint8Array(plano);
  const muro = (i: number, era: number) => {
    map.tiles[i] = Tile.Rock;
    map.mats[i] = piedra;
    muros[i] = 1 + Math.max(0, Math.min(62, era));
  };

  // 2 y 3. Las casas.
  const casas: CasaCiudad[] = [];
  // Parte 3: lo roto (casas quemadas o caídas por una guerra o una crisis, muralla, puertas, túneles, ceniza).
  const rotaCasa = new Map<number, number>();
  const rotoMuro = new Set<number>();
  const rotaPuerta = new Set<number>();
  const rotoSuelto: [number, number][] = [];
  for (const r of e.roto ?? []) {
    if (r[0] === Roto.Casa) rotaCasa.set(r[1], r[2]);
    else if (r[0] === Roto.Muro) rotoMuro.add(r[1]);
    else if (r[0] === Roto.Puerta) rotaPuerta.add(r[1]);
    else rotoSuelto.push([r[0], r[1]]);
  }
  let rotasVivas = 0;
  for (const [k] of rotaCasa) if (k < vivas) rotasVivas++;
  const enCasa = Math.max(1, vivas - rotasVivas);
  const habitantes = (k: number) => (k < vivas ? Math.max(1, Math.round(total / enCasa)) : 0);
  for (let k = 0; k < Math.min(pico, par.length); k++) {
    const p = par[k];
    let estado = k < vivas ? EstadoCasa.Viva : vacias ? EstadoCasa.Vacia : EstadoCasa.Caida;
    const quemo = rotaCasa.get(k);
    if (quemo !== undefined) estado = e.tick - quemo < ROTO_ESPERA ? EstadoCasa.Quemada : EstadoCasa.Caida;
    const era = eraDeCasa(e, k);
    const puerta = (p.y + PUERTA_DY[p.lado]) * L + p.x + PUERTA_DX[p.lado];
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 5; i++) {
        const c = (p.y + j) * L + p.x + i;
        map.tiles[c] = Tile.Open;
        map.mats[c] = cover;
        const borde = i === 0 || j === 0 || i === 4 || j === 4;
        if (!borde || c === puerta) continue;
        // La caída (y la quemada) pierde muros (un tercio, fijo por casilla) y con eso su puerta y su techo.
        if (estado >= EstadoCasa.Caida && h(sem, c, 9) % 3 === 0) continue;
        muro(c, era);
      }
    if (estado === EstadoCasa.Quemada)
      for (let j = 1; j < 4; j++) for (let i = 1; i < 4; i++) map.mats[(p.y + j) * L + p.x + i] = Mat.Ceniza;
    if (estado >= EstadoCasa.Caida) {
      // Siempre falta al menos uno junto a la puerta: no vuelve a verse entera.
      const lado = (p.lado + 2) % 4;
      const c = (p.y + PUERTA_DY[lado]) * L + p.x + PUERTA_DX[lado];
      map.tiles[c] = Tile.Open;
      map.mats[c] = Mat.Grava;
      muros[c] = 0;
    }
    casas.push({ k, x: p.x, y: p.y, lado: p.lado, puerta, era, estado, viven: estado === EstadoCasa.Viva ? habitantes(k) : 0 });
  }

  // 4. La muralla y sus pasos (una entrada por calle que la cruza; si no, la boca de la calle).
  const murallaCas: number[] = [];
  const entradas: Entrada[] = [];
  let murallaAnio = 0;
  if (mur) {
    murallaAnio = Math.floor(e.muralla![0] / TICKS_PER_YEAR) + 1;
    const eraMur = e.subeEra !== undefined && e.subeEra > e.muralla![0] ? Math.max(0, e.era - 1) : e.era;
    const rotos = new Set<number>();
    for (const j of rotoMuro) rotos.add(j % mur.muros.length);
    let antes = -9;
    mur.muros.forEach((i, j) => {
      if (rotos.has(j)) {
        // Parte 3: la brecha (piedras sueltas en el suelo); un tramo seguido es una sola entrada.
        map.tiles[i] = Tile.Open;
        map.mats[i] = Mat.Grava;
        if (j !== antes + 1) entradas.push({ pos: i, ancho: 1, k: "brecha", calle: -1 });
        else {
          const b = entradas[entradas.length - 1];
          b.ancho = Math.min(3, b.ancho + 1);
        }
        antes = j;
        return;
      }
      // En ruinas se cae a trozos.
      if (e.ruina && h(sem, i, 11) % 10 < 3) return;
      muro(i, eraMur);
      murallaCas.push(i);
    });
    for (const p of mur.pasos) {
      map.tiles[p.pos] = Tile.Open;
      map.mats[p.pos] = Mat.Grava;
    }
    for (let c = 0; c < t.calles.length; c++) {
      const ps = mur.pasos.filter((p) => p.calle === c).map((p) => p.pos);
      if (!ps.length) continue;
      const rota = rotaPuerta.has(c);
      entradas.push({ pos: ps[ps.length >> 1], ancho: Math.min(3, ps.length), k: "puerta", calle: c, ...(rota ? { rota } : {}) });
      // Parte 3: la puerta rota se lleva sus jambas (el muro de al lado del paso).
      if (rota)
        for (const q of ps)
          for (const n of [q - 1, q + 1, q - L, q + L])
            if (muros[n] && mur.muros.includes(n)) {
              map.tiles[n] = Tile.Open;
              map.mats[n] = Mat.Grava;
              muros[n] = 0;
              const k = murallaCas.indexOf(n);
              if (k >= 0) murallaCas.splice(k, 1);
            }
    }
  }
  if (!entradas.some((x) => x.k === "puerta"))
    t.calles.forEach((T, c) => {
      // La boca: la casilla de la calle más lejos de la plaza que quede dentro de lo allanado.
      let best = -1;
      for (const i of T) if (dist(i % L, Math.floor(i / L), C, C) <= rc) best = i;
      if (best >= 0) entradas.push({ pos: best, ancho: c === 0 ? 3 : 2, k: "boca", calle: c });
    });

  // La plaza: el fuego al centro y el pozo al lado.
  const plaza = C * L + C;
  map.tiles[plaza] = e.ruina ? Tile.Open : Tile.Hearth;
  const pozo = C * L + C + 2;
  if (!e.ruina) map.tiles[pozo] = Tile.Water;

  // Huertos: las parcelas siguientes a las casas (fuera del corazón), labradas.
  const huertos: number[] = [];
  if (!e.ruina) {
    const nh = Math.max(2, Math.ceil(vivas / 3));
    for (const p of par.slice(Math.min(pico, par.length), Math.min(pico, par.length) + nh))
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++) {
          const c = (p.y + j) * L + p.x + i;
          map.tiles[c] = Tile.Farm;
          map.mats[c] = Mat.TierraNegra;
          huertos.push(c);
        }
  }

  // 5. Las señas.
  const torres: number[] = [];
  if (!e.ruina && (e.belicoso || (e.era >= 2 && mur))) {
    for (const en of entradas) {
      // Dos casillas hacia adentro (o hacia afuera en la boca) y una al costado de la calle: torre de 2 × 2 suelta.
      const x0 = en.pos % L, y0 = Math.floor(en.pos / L);
      const dx = Math.sign(C - x0), dy = Math.sign(C - y0);
      // Perpendicular a la calle: a cada lado busca un hueco de 2 × 2 suelto (con un anillo libre), de cerca a lejos.
      const px = dy !== 0 ? 1 : 0, py = dy !== 0 ? 0 : 1;
      for (const lado of [1, -1]) {
        let hecho = false;
        for (let lejos = 3; lejos <= 7 && !hecho; lejos++)
          for (const fondo of [1, -1, 3, -3, 0]) {
            const tx = x0 + px * lado * lejos + dx * fondo - (lado < 0 ? px : 0);
            const ty = y0 + py * lado * lejos + dy * fondo - (lado < 0 ? py : 0);
            if (tx < 2 || ty < 2 || tx > L - 4 || ty > L - 4) continue;
            let libre = true;
            for (let j = -1; j <= 2 && libre; j++)
              for (let i = -1; i <= 2; i++) {
                const c = (ty + j) * L + tx + i;
                if (map.tiles[c] !== Tile.Open || muros[c] || map.mats[c] === Mat.Grava || map.mats[c] === Mat.Pedregal) libre = false;
              }
            if (!libre) continue;
            for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) muro((ty + j) * L + tx + i, e.era);
            torres.push(ty * L + tx);
            hecho = true;
            break;
          }
      }
    }
  }
  let rito = -1;
  if (!e.ruina && e.fe >= 25) {
    rito = (C - 2) * L + C;
    muro(rito, e.era);
  }
  let taller = -1;
  if (!e.ruina && e.artesania >= 25) {
    const c = casas.find((q) => q.estado === EstadoCasa.Viva);
    if (c) {
      taller = (c.y + 2) * L + c.x + 2;
      map.tiles[taller] = Tile.Hearth;
    }
  }
  // La sala honda (parte 3), y lo roto suelto: túneles y ceniza.
  const honda = salaHonda(map, e, t, mur, rc, total, prof, piedra);
  entradas.push({ pos: honda.secreta, ancho: 1, k: "secreta", calle: -1 });
  for (const [k, i] of rotoSuelto) {
    if (i < 0 || i >= map.tiles.length) continue;
    if (k === Roto.Tunel) {
      map.tiles[i] = Tile.Open;
      if (i < plano) {
        muros[i] = 0;
        map.mats[i] = Mat.Grava;
      }
    } else if (k === Roto.Ceniza && i < plano && map.tiles[i] === Tile.Open) map.mats[i] = Mat.Ceniza;
  }
  const habitadas = casas.reduce((n, c) => n + (c.estado === EstadoCasa.Viva ? 1 : 0), 0);
  return { map, muros, trazado: t, casas, muralla: murallaCas, murallaAnio, entradas, plaza, pozo, huertos, torres, rito, taller, era: e.era, vivas: habitadas, honda };
}

/** Parte 3: cava la sala honda bajo la plaza (ver `SalaHonda`). Pura: solo de la planta y de la ficha. */
function salaHonda(map: GameMap, e: EntradaCiudad, t: Trazado, mur: Muralla | null, rc: number, total: number, prof: number, piedra: number): SalaHonda {
  const L = LADO;
  const plano = L * L;
  const at = (x: number, y: number, z: number) => z * plano + y * L + x;
  const cavar = (x: number, y: number, z: number, out?: number[]) => {
    const i = at(x, y, z);
    map.tiles[i] = Tile.Open;
    map.mats[i] = piedra; // el suelo de lo cavado, de su piedra (no las vetas sueltas del macizo)
    out?.push(i);
  };
  const cuarto = (x0: number, y0: number, x1: number, y1: number, z: number) => {
    const out: number[] = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cavar(x, y, z, out);
    return out;
  };
  const sala = cuarto(C - 5, C - 3, C + 5, C + 3, 1);
  cavar(C + 6, C, 1);
  const despensa = cuarto(C + 7, C - 2, C + 10, C + 2, 1);
  cavar(C - 6, C, 1);
  const refugio = cuarto(C - 11, C - 3, C - 7, C + 3, 1);
  // La escalera de la plaza (al lado del fuego, lejos del pozo y de la piedra del rito).
  const escalera = at(C - 2, C + 1, 0);
  map.tiles[escalera] = Tile.Stair;
  map.tiles[at(C - 2, C + 1, 1)] = Tile.Stair;
  // El túnel: entre la primera y la segunda calle, desde la sala hasta pasar la muralla (o lo construido).
  let lejos = rc + 4;
  if (mur) for (const i of mur.muros) lejos = Math.max(lejos, Math.ceil(dist(i % L, Math.floor(i / L), C, C)) + 4);
  lejos = Math.min(lejos, C - 4);
  const a = (h(t.semilla, 2) % ANG) + Math.floor(ANG / (2 * t.calles.length));
  const tunel: number[] = [];
  let px = C, py = C + 3;
  for (let r = 4; r <= lejos; r++) {
    const X = Math.max(2, Math.min(L - 3, rnd(C * FP + cosA(a) * r))), Y = Math.max(2, Math.min(L - 3, rnd(C * FP + sinA(a) * r)));
    while (px !== X || py !== Y) {
      if (px !== X) px += Math.sign(X - px);
      else py += Math.sign(Y - py);
      if (Math.abs(px - C) > 5 || Math.abs(py - C) > 3) cavar(px, py, 1, tunel);
    }
  }
  map.tiles[at(px, py, 1)] = Tile.Stair;
  const secreta = at(px, py, 0);
  map.tiles[secreta] = Tile.Stair;
  map.mats[secreta] = map.cover || Mat.Hierba;
  // Desde el Hierro, el refugio hondo un nivel más abajo.
  let hondo: number[] = [];
  if (prof > PROF) {
    hondo = cuarto(C - 3, C - 2, C + 3, C + 2, 2);
    map.tiles[at(C + 3, C - 2, 1)] = Tile.Stair;
    map.tiles[at(C + 3, C - 2, 2)] = Tile.Stair;
  }
  const respiraderos = [at(C - 5, C - 3, 0), at(C + 5, C - 3, 0), at(C - 5, C + 3, 0), at(C + 5, C + 3, 0)];
  const vivo = e.ruina ? 0 : 1;
  const botin: SalaHonda["botin"] = [
    { pos: at(C + 9, C, 1), k: "comida", n: vivo * total * 3 },
    { pos: at(C + 8, C, 1), k: "piedra", n: vivo * total },
  ];
  if (e.era >= 2) botin.push({ pos: at(C + 8, C - 2, 1), k: "mineral", n: vivo * Math.floor(total / 4) });
  if (e.artesania >= 25) botin.push({ pos: at(C, C, 1), k: "obra", n: vivo });
  return { niveles: prof - 1, escalera, sala, despensa, refugio, hondo, tunel, secreta, respiraderos, botin };
}
