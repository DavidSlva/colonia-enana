/**
 * El sitio ideal (Ficha 14 de "Construcción: lo hacen ellos, decides tú" en docs/diseno.md; decisión "El sitio ideal",
 * 2026-12-22; cimientos 13 y 16). Cuando la colonia pone sola una obra, elige el sitio que cumple lo que esa obra
 * necesita y lo dice en palabras.
 *
 *  - UN EVALUADOR POR TIPO DE OBRA: `evaluarSitio(sim, tipo, i)` da puntos enteros (más es mejor), las causas que más
 *    pesaron en palabras ("El humo sale por la escalera", "Las camas quedan a 3 pasos, en la luz") y, si la casilla no
 *    sirve, por qué no (`bloqueo`). Sin estado ni azar: misma partida, mismo resultado; empates por índice en quien
 *    elige. El planificador (obras.ts, vista.ts) lo llama en vez de sus reglas sueltas.
 *  - SOLO LO QUE TIENE EFECTO (cimiento 16): el humo del cuarto (aire.ts: se respira, hace toser y baja la calidad), las
 *    chispas (stoneage.ts: queman el bancal o los hongos pegados a la hoguera), el dormitorio de una familia que se
 *    vuelve común con un fuego adentro (ficha 7), la luz de la hoguera sobre las camas y el olor de la tina (−2 a quien
 *    duerme a OLOR_R casillas). Lo que no cambia nada (la despensa "fresca": lo que se pudre es del almacén entero) no
 *    se dice.
 *  - LO MÍNIMO PARA EL ESTADO IDEAL: la hoguera que juntaría humo se arma con su salida de humo si se puede abrir ahí
 *    (`aire.abrirSalida`: nunca hacia el agua; la chimenea no se camina ni corta pasos). `salida` lo avisa.
 *  - DESPUÉS: una vez por día se mira la tina; si quedó junto a camas (un nicho nuevo) y hay un sitio sin ninguna, la
 *    colonia lo propone con una carta (Mover / Dejarla; Dejarla calla un año).
 *  - EL PLANO: `st.planoHook?.(tipo, i)` suma o resta puntos y su causa es "Según el plano de la colonia" (o la que diga
 *    `st.planoCausaHook`). Sin plano, todo igual.
 *
 * Costo: la hoguera se evalúa como mucho una vez por día (≤ 169 casillas, el cuarto en caché de aire.ts); las camas
 * suman una lectura de humo por candidata (nada si no hay humo en el mapa); la tina, una vez por día. Bloque de guardado
 * "sitio-ideal" (JSON, FORMAT; "sitio" ya es el del lugar) con la carta de la tina y su veto: guardar y seguir es igual a no guardar.
 */
import { Activity, Tier } from "../agents";
import { Mark, Tile, TILE_INFO } from "../map";
import type { Sim, Command } from "../sim";
import type { SystemsState } from "./state";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import { HEARTH_RADIUS } from "./tuning";
import { aireOf, HUMO_HOGUERA, HUMO_FILTRA, HUMO_MOLESTA } from "./aire";
import { obrasOf } from "./obras";
import { vistaOf, OBJ_TINA, OBJ_TELAR, OBJ_ESTANTES, OBJ_VASIJAS, OBJ_AHUMADERO, OBJ_HORNO, OBJ_CIRCULO, OBJ_LENA, OBJ_TUMBA, OBJ_PIEDRA } from "./vista";
import { CuartoFn } from "../../content/obras";
import { SITIO, SITIO2, TINA_MOVER, HOGUERA_MOVER, SALIDA_HOGUERA } from "../../content/sitio";
import { PROPUESTA_HOGUERA } from "../../content/obras";
import { stoneAgeOf, stoneAgeSystemOf } from "./stoneage";
import { JOB_BURY } from "./worktypes";
import { cancelJob } from "./jobs";
import { ponerEntierroGanchos } from "./burial";
import { HechoTipo } from "../cronica/api";
import type { PathFinder } from "../path";
import { OLOR_R } from "../elaboracion/oficios";

export const SITIO_BLOB = "sitio-ideal";
/** FORMAT 2 (2026-12-23): suma la hoguera en mal sitio y los difuntos que llevan a las tumbas (el 1 carga). */
const FORMAT = 2;

/** Los tipos de obra que el evaluador conoce (el plano los recibe tal cual en `planoHook`). */
export type TipoSitio = "hoguera" | "jergon" | "nicho" | "tina" | "telar" | "estantes" | "vasijas" | "ahumadero" | "horno" | "circulo" | "lena" | "tumba";

/**
 * Cabos de la fase 8 (2026-12-23). Radio (Chebyshev, mismo nivel) del agua y del fuego que dañan la despensa y la leña;
 * de las camas y del fuego que sienten las tumbas (la leña mojada se pudre cada LENA_PUDRE_DIAS de vista.ts); lluvia desde la que la
 * leña al descubierto se moja; hasta dónde se busca el sitio de las tumbas; días seguidos de una hoguera en mal sitio
 * antes de la carta.
 */
export const DESPENSA_R = 2, TUMBA_R = 4, LLUEVE_MUCHO = 60, TUMBA_BUSCA = 12, HOGUERA_MALA_DIAS = 2;

/** Pesos (puntos enteros). Lo que bloquea no puntúa: dice por qué no. */
export const SP = {
  /** Humo: al aire libre o en una galería grande se va; en un cuarto que lo saca, bien; si se quedaría, mal. */
  humoVa: 40,
  humoSale: 40,
  /** Se quedaría pero abren una salida en la misma obra (cuesta un trabajo de minería). */
  humoSalida: -20,
  humoQueda: -150,
  /** Pegada a un bancal u hongos: las chispas los queman. A salvo (lo sembrado a 2 o 3 pasos): un poco mejor. */
  chispas: -300,
  aSalvo: 15,
  /** Dentro del dormitorio de una familia (dejaría de ser suyo) y pegada a un jergón. */
  dormitorio: -120,
  pegadaCama: -60,
  /** Las camas del nivel en la luz: base más tanto por paso de cercanía; fuera de la luz, menos por paso de más. */
  camasLuz: 20,
  camasPaso: 12,
  camasLejos: -6,
  /** Por vecina de roca hasta 4 (más de 4 es un rincón cerrado: menos). */
  abrigo: 5,
  /** Cama en un cuarto que ya junta humo. */
  camaHumo: -80,
  /** Tina: por cada cama a OLOR_R casillas o menos; sin ninguna, un poco mejor. */
  tinaCama: -150,
  tinaLejos: 10,
  /** Despensa (estantes) húmeda o pegada al fuego; leña mojada; tumbas junto a camas, al fuego o al agua; junto a los suyos. */
  despensaMala: -200,
  lenaMojada: -150,
  tumbaCama: -100,
  tumbaFuego: -150,
  tumbaAgua: -200,
  tumbaSuyos: 20,
} as const;

/** Lo que dice el evaluador de una casilla. */
export interface Sitio {
  /** Puntaje entero (más es mejor). Sin sentido si `bloqueo`. */
  puntos: number;
  /** Las causas que más pesaron (hasta 3), en palabras, de la más pesada a la menos. */
  causas: string[];
  /** Las condiciones que no se cumplen (las que dañan algo), en palabras. */
  malas: string[];
  /** Por qué no sirve la casilla (null si sirve). */
  bloqueo: string | null;
  /** Hoguera: el humo se quedaría y abrirán una salida en la misma obra. */
  salida: boolean;
}

interface Cond {
  p: number;
  t: string;
  mala: boolean;
}

/** Tipo de sitio de cada objeto de vista.ts (se arma al usarlo: vista.ts y este módulo se importan en ciclo). */
let objTipo: Readonly<Record<number, TipoSitio>> | null = null;
const tipoDeObjeto = (t: number): TipoSitio | undefined =>
  (objTipo ??= {
    [OBJ_TINA]: "tina",
    [OBJ_TELAR]: "telar",
    [OBJ_ESTANTES]: "estantes",
    [OBJ_VASIJAS]: "vasijas",
    [OBJ_AHUMADERO]: "ahumadero",
    [OBJ_HORNO]: "horno",
    [OBJ_CIRCULO]: "circulo",
    [OBJ_LENA]: "lena",
    [OBJ_TUMBA]: "tumba",
    [OBJ_PIEDRA]: "tumba",
  })[t];

/** Caché de las camas (casillas) por partida: vale mientras no cambien las obras ni el tick. */
interface Camas {
  ver: number;
  tick: number;
  camas: number[];
  /** Casillas con cama (para "pegada a un jergón"). */
  en: Set<number>;
  /** Por nivel: [suma de x, suma de y, cuántas]. */
  centro: Map<number, [number, number, number]>;
}
const camasCache = new WeakMap<Sim, Camas>();
const SIN_CAMAS: Camas = { ver: -1, tick: -1, camas: [], en: new Set(), centro: new Map() };

function camasInfo(sim: Sim): Camas {
  const ob = obrasOf(sim);
  if (!ob) return SIN_CAMAS;
  const c = camasCache.get(sim);
  if (c && c.ver === ob.version && c.tick === sim.tick) return c;
  const m = sim.map;
  const camas: number[] = [];
  for (const o of ob.obras) for (const k of o.camas) camas.push(k);
  camas.sort((a, b) => a - b);
  const centro = new Map<number, [number, number, number]>();
  for (const k of camas) {
    const z = m.zOf(k);
    const v = centro.get(z) ?? [0, 0, 0];
    v[0] += m.xOf(k);
    v[1] += m.yOf(k);
    v[2]++;
    centro.set(z, v);
  }
  const out: Camas = { ver: ob.version, tick: sim.tick, camas, en: new Set(camas), centro };
  camasCache.set(sim, out);
  return out;
}

/** Camas a `r` casillas o menos (Chebyshev, mismo nivel) de `i`. */
export function camasCerca(sim: Sim, i: number, r: number): number {
  const m = sim.map;
  const z = m.zOf(i),
    x = m.xOf(i),
    y = m.yOf(i);
  const info = camasInfo(sim);
  let n = 0;
  if ((2 * r + 1) * (2 * r + 1) < info.camas.length) {
    // Pocas casillas alrededor: se miran ellas.
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) if (m.inBounds(x + dx, y + dy, z) && info.en.has(m.idx(x + dx, y + dy, z))) n++;
    return n;
  }
  for (const c of info.camas) if (m.zOf(c) === z && Math.max(Math.abs(m.xOf(c) - x), Math.abs(m.yOf(c) - y)) <= r) n++;
  return n;
}

const cheb = (sim: Sim, a: number, b: number) => Math.max(Math.abs(sim.map.xOf(a) - sim.map.xOf(b)), Math.abs(sim.map.yOf(a) - sim.map.yOf(b)));

/** ¿Es paso? Una casilla con una sola salida o en un pasillo de uno, junto a una escalera o pegada a una hoguera. */
function esPaso(sim: Sim, i: number): boolean {
  const m = sim.map;
  const W = m.w,
    H = m.h,
    plane = W * H;
  const base = i - (i % plane);
  const x = i % W,
    y = Math.floor((i % plane) / W);
  const solid = (xx: number, yy: number) => xx < 0 || yy < 0 || xx >= W || yy >= H || TILE_INFO[m.tiles[base + yy * W + xx]].solid;
  const n = solid(x, y - 1),
    s = solid(x, y + 1),
    wv = solid(x - 1, y),
    e = solid(x + 1, y);
  const walk = Number(!n) + Number(!s) + Number(!wv) + Number(!e);
  if (walk <= 1 || (walk === 2 && ((n && s) || (wv && e)))) return true;
  for (let yy = y - 1; yy <= y + 1; yy++)
    for (let xx = x - 1; xx <= x + 1; xx++) {
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const t = m.tiles[base + yy * W + xx];
      if (t === Tile.Hearth || t === Tile.Stair) return true;
    }
  return false;
}

/** ¿Agua pegada (8 vecinas, o justo arriba o abajo)? */
function aguaPegada(sim: Sim, i: number): boolean {
  const m = sim.map;
  const plane = m.w * m.h;
  if ((i >= plane && m.tiles[i - plane] === Tile.Water) || (i + plane < m.size && m.tiles[i + plane] === Tile.Water)) return true;
  const x = m.xOf(i),
    y = m.yOf(i),
    z = m.zOf(i);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && m.inBounds(x + dx, y + dy, z) && m.tiles[m.idx(x + dx, y + dy, z)] === Tile.Water) return true;
  return false;
}

/** El plano (si hay): sus puntos con su causa. */
function plano(sim: Sim, tipo: TipoSitio, i: number, out: Cond[]): void {
  const st = stOf(sim);
  const p = st?.planoHook?.(tipo, i) ?? 0;
  if (!p || !Number.isFinite(p)) return;
  const zona = st?.planoCausaHook?.(tipo, i) ?? "";
  out.push({ p: Math.trunc(p), t: p > 0 ? zona || SITIO.plano : SITIO.fueraPlano, mala: false });
}

const states = new WeakMap<Sim, SystemsState>();
const stOf = (sim: Sim) => states.get(sim);

/** Lo que pasaría con el humo de una hoguera nueva en `i`. */
export function humoHoguera(sim: Sim, i: number): { p: number; t: string; mala: boolean; salida: boolean } | null {
  const m = sim.map;
  if (m.zOf(i) === 0) return { p: SP.humoVa, t: SITIO.humoAire, mala: false, salida: false };
  const ai = aireOf(sim);
  if (!ai) return null;
  const b = ai.bolsaDe(i);
  if (!b) return { p: SP.humoVa, t: SITIO.humoGaleria, mala: false, salida: false };
  // Lo que ya humea en el cuarto más la hoguera nueva, contra lo que sale con el viento en calma (el peor día).
  let entra = HUMO_HOGUERA;
  for (const [p, n] of ai.fuentes()) if (p !== i && ai.enBolsa(b, p)) entra += n;
  const sale = ai.salida(b, 0) + HUMO_FILTRA;
  if (entra <= sale) {
    const esc = b.escSup + b.esc;
    const por = esc === 0 ? SITIO.porChimenea : esc === 1 ? SITIO.porEscalera : SITIO.porEscaleras;
    return { p: SP.humoSale, t: SITIO.humoSale(por), mala: false, salida: false };
  }
  if (ai.chimeneaWhyNot(i) === "") return { p: SP.humoSalida, t: SITIO.humoSalida, mala: false, salida: true };
  return { p: SP.humoQueda, t: SITIO.humoQueda, mala: true, salida: false };
}

function evalHoguera(sim: Sim, i: number, propia: boolean, out: Cond[]): { bloqueo: string | null; salida: boolean } {
  const m = sim.map;
  const st = stOf(sim);
  const ob = obrasOf(sim);
  const t = m.tiles[i];
  if (t !== Tile.Open && !(propia && t === Tile.Hearth)) return { bloqueo: SITIO.no.suelo, salida: false };
  if (m.marks[i] !== Mark.None || ob?.zonaProhibida(i)) return { bloqueo: SITIO.no.jugador, salida: false };
  if (!propia && (ob?.obraAt(i) || (st && st.jobs.jobAt[i] >= 0) || vistaOf(sim)?.ocupa(i))) return { bloqueo: SITIO.no.ocupado, salida: false };
  if (esPaso(sim, i)) return { bloqueo: SITIO.no.paso, salida: false };
  if (aguaPegada(sim, i)) return { bloqueo: SITIO.no.agua, salida: false };
  // Humo.
  const h = humoHoguera(sim, i);
  let salida = false;
  if (h) {
    out.push({ p: h.p, t: h.t, mala: h.mala });
    salida = h.salida;
  }
  // Chispas: lo sembrado pegado se quema; a 2 o 3 pasos, a salvo.
  const x = m.xOf(i),
    y = m.yOf(i),
    z = m.zOf(i);
  let pegBancal = 0,
    pegHongo = 0,
    cerca = 0;
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      if (!(dx || dy) || !m.inBounds(x + dx, y + dy, z)) continue;
      const tt = m.tiles[m.idx(x + dx, y + dy, z)];
      if (tt !== Tile.Farm && tt !== Tile.Fungus) continue;
      const r = Math.max(Math.abs(dx), Math.abs(dy));
      if (r <= 1) {
        if (tt === Tile.Farm) pegBancal++;
        else pegHongo++;
      } else if (!cerca || r < cerca) cerca = r;
    }
  if (pegBancal || pegHongo) out.push({ p: SP.chispas, t: SITIO.chispas(pegBancal ? SITIO.queBancal : SITIO.queHongos), mala: true });
  else if (cerca) out.push({ p: SP.aSalvo, t: SITIO.aSalvo(cerca), mala: false });
  // Dentro del dormitorio de una familia, o pegada a un jergón.
  if (ob && z > 0 && ob.funcion(i) === CuartoFn.Familia) out.push({ p: SP.dormitorio, t: SITIO.dormitorio, mala: true });
  if (camasCerca(sim, i, 1) > 0) out.push({ p: SP.pegadaCama, t: SITIO.pegadaCama, mala: true });
  // Las camas del nivel: su centro en la luz.
  const [sx, sy, n] = camasInfo(sim).centro.get(z) ?? [0, 0, 0];
  if (n) {
    const d = Math.max(Math.abs(Math.floor(sx / n) - x), Math.abs(Math.floor(sy / n) - y));
    if (d <= HEARTH_RADIUS) out.push({ p: SP.camasLuz + (HEARTH_RADIUS - d) * SP.camasPaso, t: SITIO.camasLuz(d), mala: false });
    else out.push({ p: (d - HEARTH_RADIUS) * SP.camasLejos, t: SITIO.camasLejos(d), mala: false });
  }
  // Abrigo: algo de roca alrededor, sin ser un rincón cerrado.
  let sol = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && (!m.inBounds(x + dx, y + dy, z) || TILE_INFO[m.tiles[m.idx(x + dx, y + dy, z)]].solid)) sol++;
  const sc = sol <= 4 ? sol : 8 - sol;
  if (sc) out.push({ p: sc * SP.abrigo, t: SITIO.abrigo, mala: false });
  plano(sim, "hoguera", i, out);
  return { bloqueo: null, salida };
}

/** Distancia (Chebyshev, mismo nivel) al agua más cercana hasta `r` (o justo arriba o abajo: 0); −1 si no hay. */
function aguaA(sim: Sim, i: number, r: number): number {
  const m = sim.map;
  const plane = m.w * m.h;
  if ((i >= plane && m.tiles[i - plane] === Tile.Water) || (i + plane < m.size && m.tiles[i + plane] === Tile.Water)) return 0;
  const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
  let best = -1;
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      if (!m.inBounds(x + dx, y + dy, z) || m.tiles[m.idx(x + dx, y + dy, z)] !== Tile.Water) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      if (best < 0 || d < best) best = d;
    }
  return best;
}

/** Distancia (Chebyshev, mismo nivel) a la hoguera más cercana (encendida o no, sin contar `salvo`); −1 si no hay. */
export function hogueraA(sim: Sim, i: number, salvo = -1): number {
  const sa = stoneAgeOf(sim);
  if (!sa) return -1;
  const m = sim.map;
  let best = -1;
  for (const p of sa.hearthPos) {
    if (p === salvo || m.zOf(p) !== m.zOf(i)) continue;
    const d = cheb(sim, p, i);
    if (best < 0 || d < best) best = d;
  }
  return best;
}

/** ¿Roca en alguna de las 4 vecinas? (al abrigo de la roca) */
function contraRoca(sim: Sim, i: number): boolean {
  const m = sim.map;
  const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
  for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
    if (!m.inBounds(x + dx, y + dy, z)) continue;
    const t = m.tiles[m.idx(x + dx, y + dy, z)];
    if (TILE_INFO[t].solid && t !== Tile.Water) return true;
  }
  return false;
}

/** Despensa (los estantes): seca (sin agua a 2) y fresca (sin fuego a 2), cerca de la cocina. Lo bueno no puntúa. */
function evalEstantes(sim: Sim, i: number, out: Cond[]): void {
  const agua = aguaA(sim, i, DESPENSA_R);
  const fuego = hogueraA(sim, i);
  if (agua >= 0) out.push({ p: SP.despensaMala, t: SITIO2.despensaHumeda, mala: true });
  if (fuego >= 0 && fuego <= DESPENSA_R) out.push({ p: SP.despensaMala, t: SITIO2.despensaCalor, mala: true });
  if (agua < 0) out.push({ p: 0, t: SITIO2.despensaSeca, mala: false });
  if (fuego > DESPENSA_R) out.push({ p: 0, t: fuego <= 6 ? SITIO2.despensaFresca(fuego) : SITIO2.despensaLejos(fuego), mala: false });
}

/** ¿La leña de `i` se moja? (agua a 2, o al descubierto donde llueve mucho). La causa, o "". */
export function lenaMojada(sim: Sim, i: number): string {
  if (aguaA(sim, i, DESPENSA_R) >= 0) return SITIO2.lenaAgua;
  if (sim.map.zOf(i) === 0 && (sim.site?.rainfall ?? 0) >= LLUEVE_MUCHO && !contraRoca(sim, i)) return SITIO2.lenaLluvia;
  return "";
}

/** Montón de leña: seco, a cubierto y cerca de la hoguera. */
function evalLena(sim: Sim, i: number, out: Cond[]): void {
  const moja = lenaMojada(sim, i);
  if (moja) out.push({ p: SP.lenaMojada, t: moja, mala: true });
  else {
    out.push({ p: 0, t: SITIO2.lenaSeca, mala: false });
    const z = sim.map.zOf(i);
    out.push({ p: 0, t: z > 0 ? SITIO2.lenaBajo : contraRoca(sim, i) ? SITIO2.lenaAbrigo : SITIO2.lenaPocaLluvia, mala: false });
  }
  const d = hogueraA(sim, i);
  if (d >= 0) out.push({ p: 0, t: SITIO2.lenaCerca(d), mala: false });
}

/** Tumbas que hay (piedras de rito y montículos), por casilla. */
function tumbas(sim: Sim): Set<number> {
  const out = new Set<number>();
  const vi = vistaOf(sim);
  if (vi) for (const o of vi.objs) if (o.t === OBJ_TUMBA || o.t === OBJ_PIEDRA) out.add(o.pos);
  return out;
}

/** Tumba: lejos de las camas y del fuego donde comen, sin agua; mejor junto a las otras. */
function evalTumba(sim: Sim, i: number, propia: boolean, out: Cond[]): string | null {
  const m = sim.map;
  const st = stOf(sim);
  if (m.tiles[i] !== Tile.Open) return SITIO.no.suelo;
  if (m.marks[i] !== Mark.None || obrasOf(sim)?.zonaProhibida(i)) return SITIO.no.jugador;
  if (!propia && (obrasOf(sim)?.obraAt(i) || (st && st.jobs.jobAt[i] >= 0) || vistaOf(sim)?.ocupa(i))) return SITIO.no.ocupado;
  const n = camasCerca(sim, i, TUMBA_R);
  if (n) out.push({ p: n * SP.tumbaCama, t: SITIO2.tumbaCamas(n), mala: true });
  const f = hogueraA(sim, i);
  if (f >= 0 && f <= TUMBA_R) out.push({ p: SP.tumbaFuego, t: SITIO2.tumbaFuego, mala: true });
  if (aguaA(sim, i, DESPENSA_R) >= 0) out.push({ p: SP.tumbaAgua, t: SITIO2.tumbaAgua, mala: true });
  if (!out.some((c) => c.mala)) {
    out.push({ p: 0, t: SITIO2.tumbaApartada, mala: false });
    out.push({ p: 0, t: SITIO2.tumbaSeca, mala: false });
  }
  const ts = tumbas(sim);
  if (ts.size) {
    const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
    let suyos = false;
    for (let dy = -3; dy <= 3 && !suyos; dy++)
      for (let dx = -3; dx <= 3; dx++)
        if ((dx || dy) && m.inBounds(x + dx, y + dy, z) && ts.has(m.idx(x + dx, y + dy, z))) {
          suyos = true;
          break;
        }
    if (suyos) out.push({ p: SP.tumbaSuyos, t: SITIO2.tumbaSuyos, mala: false });
  }
  return null;
}

/**
 * El sitio de una tumba para un difunto de `desde`: el mejor sin ninguna condición mala en un cuadrado de TUMBA_BUSCA
 * alrededor (mismo nivel), más cerca de `desde` a igual puntaje, que `sirve` acepte (alcance). −1 si no hay.
 */
export function mejorSitioTumba(sim: Sim, desde: number, sirve: (i: number) => boolean): number {
  const m = sim.map;
  const x = m.xOf(desde), y = m.yOf(desde), z = m.zOf(desde);
  const cand: { i: number; p: number }[] = [];
  for (let dy = -TUMBA_BUSCA; dy <= TUMBA_BUSCA; dy++)
    for (let dx = -TUMBA_BUSCA; dx <= TUMBA_BUSCA; dx++) {
      if (!m.inBounds(x + dx, y + dy, z)) continue;
      const i = m.idx(x + dx, y + dy, z);
      if (m.tiles[i] !== Tile.Open) continue;
      const s = evaluarSitio(sim, "tumba", i);
      if (s.bloqueo || s.malas.length) continue;
      cand.push({ i, p: s.puntos - 3 * Math.max(Math.abs(dx), Math.abs(dy)) });
    }
  cand.sort((a, b) => b.p - a.p || a.i - b.i);
  for (const c of cand) if (sirve(c.i)) return c.i;
  return -1;
}

/**
 * El evaluador: qué tan bueno es `i` para una obra de tipo `tipo`, por qué y qué falta. `propia`: la obra ya está
 * ahí (su fantasma o la hoguera hecha): no se cuenta como ocupada.
 */
export function evaluarSitio(sim: Sim, tipo: TipoSitio, i: number, propia = false): Sitio {
  const out: Cond[] = [];
  let bloqueo: string | null = null;
  let salida = false;
  if (i < 0 || i >= sim.map.size) bloqueo = SITIO.no.suelo;
  else if (tipo === "hoguera") ({ bloqueo, salida } = evalHoguera(sim, i, propia, out));
  else if (tipo === "jergon" || tipo === "nicho") {
    const p = extraCama(sim, i);
    if (p.humo) out.push({ p: SP.camaHumo, t: SITIO.camaHumo, mala: true });
    plano(sim, tipo, i, out);
  } else if (tipo === "tina") {
    const n = camasCerca(sim, i, OLOR_R);
    if (n) out.push({ p: n * SP.tinaCama, t: SITIO.tinaCamas(n), mala: true });
    else out.push({ p: SP.tinaLejos, t: SITIO.tinaLejos, mala: false });
    plano(sim, tipo, i, out);
  } else if (tipo === "estantes") {
    evalEstantes(sim, i, out);
    plano(sim, tipo, i, out);
  } else if (tipo === "lena") {
    evalLena(sim, i, out);
    plano(sim, tipo, i, out);
  } else if (tipo === "tumba") {
    bloqueo = evalTumba(sim, i, propia, out);
    if (!bloqueo) plano(sim, tipo, i, out);
  } else plano(sim, tipo, i, out);
  let puntos = 0;
  for (const c of out) puntos += c.p;
  const orden = out.map((c, k) => ({ c, k })).sort((a, b) => Math.abs(b.c.p) - Math.abs(a.c.p) || a.k - b.k);
  return {
    puntos,
    causas: orden.slice(0, 3).map((o) => o.c.t),
    malas: out.filter((c) => c.mala).map((c) => c.t),
    bloqueo,
    salida,
  };
}

/** Para las camas (obras.ts, por candidata): ¿el cuarto ya junta humo? (`g`: la galería de la que sale el hueco). */
function extraCama(sim: Sim, g: number): { humo: boolean } {
  const ai = aireOf(sim);
  return { humo: !!ai && ai.humo.size > 0 && ai.humoEn(g) >= HUMO_MOLESTA };
}

/**
 * Lo que el sitio suma o resta a una cama candidata del planificador (obras.ts, `puntuar`): el humo del cuarto de su
 * galería `g` y el plano. `plano` > 0 si el plano la quiere ahí (para su "¿Por qué aquí?").
 */
export function sitioCama(sim: Sim, tipo: "jergon" | "nicho", i: number, g: number): { puntos: number; plano: number } {
  let puntos = extraCama(sim, g).humo ? SP.camaHumo : 0;
  const st = stOf(sim);
  const p = Math.trunc(st?.planoHook?.(tipo, i) ?? 0) || 0;
  puntos += p;
  return { puntos, plano: p };
}

/**
 * La hoguera pedida (obras.ts): el mejor sitio en un cuadrado de radio `r` alrededor de (cx, cy, z), entre los que
 * `sirve` acepta (lo que solo obras.ts sabe: zonas vetadas, alcance). Empates por índice. -1 si no hay.
 */
export function mejorSitioHoguera(sim: Sim, cx: number, cy: number, z: number, r: number, sirve: (i: number) => boolean): { pos: number; sitio: Sitio | null } {
  const m = sim.map;
  const cand: { i: number; s: Sitio }[] = [];
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      if (!m.inBounds(cx + dx, cy + dy, z)) continue;
      const i = m.idx(cx + dx, cy + dy, z);
      const s = evaluarSitio(sim, "hoguera", i);
      if (s.bloqueo) continue;
      cand.push({ i, s });
    }
  cand.sort((a, b) => b.s.puntos - a.s.puntos || a.i - b.i);
  for (const c of cand) if (sirve(c.i)) return { pos: c.i, sitio: c.s };
  return { pos: -1, sitio: null };
}

/** Las cláusulas del "¿Por qué?" de la carta de la hoguera: el sitio, o que no hay buen sitio. */
export function porqueHoguera(s: Sitio | null): string[] {
  if (!s) return [];
  if (s.malas.length) return [SITIO.sinBuen(s.malas[0])];
  return [SITIO.aqui(s.causas.slice(0, 2))];
}

/**
 * La hoguera se arma en `pos` (obras.ts, antes de ponerla): si su humo se quedaría y se puede, se abre la salida en la
 * misma obra. Devuelve true si quedó pedida.
 */
export function salidaParaHoguera(sim: Sim, pos: number): boolean {
  const h = humoHoguera(sim, pos);
  return !!h && h.salida;
}

export function abrirSalidaHoguera(sim: Sim, pos: number): boolean {
  return aireOf(sim)?.abrirSalida(pos, SALIDA_HOGUERA) ?? false;
}

/** Para vista.ts (`sitioHook`): lo que el sitio suma a un objeto de tipo `t` en `i`. */
export function sitioObjeto(sim: Sim, t: number, i: number): number {
  const tipo = tipoDeObjeto(t);
  if (!tipo) return 0;
  // Solo lo propio del objeto: el plano ya lo suma `vista.lugar` (a la mitad), una sola vez.
  if (tipo !== "tina" && tipo !== "estantes" && tipo !== "lena") return 0;
  const st = stOf(sim);
  const pl = st?.planoHook?.(tipo, i) ?? 0;
  return evaluarSitio(sim, tipo, i).puntos - (Number.isFinite(pl) ? Math.trunc(pl) : 0);
}

/**
 * Para la tarjeta del objeto (vista.ts, `sitioTarjetaHook`): lo que le falta (la primera condición mala) o lo que cumple
 * (hasta dos). null si el objeto no tiene sitio que decir.
 */
export function sitioTarjeta(sim: Sim, t: number, i: number): string | null {
  const tipo = tipoDeObjeto(t);
  if (tipo !== "estantes" && tipo !== "lena" && tipo !== "tumba") return null;
  const s = evaluarSitio(sim, tipo, i, true);
  if (s.malas.length) return SITIO2.tarjetaFalta(s.malas[0]);
  const buenas = s.causas.filter((c) => c !== SITIO.plano && c !== SITIO.fueraPlano).slice(0, 2);
  return buenas.length ? SITIO2.tarjetaBien(buenas) : null;
}

/** ¿El objeto de tipo `t` en `i` está en un sitio que lo daña? (la despensa húmeda o caliente, la leña mojada) */
export function sitioMalo(sim: Sim, t: number, i: number): boolean {
  if (t === OBJ_ESTANTES) {
    const out: Cond[] = [];
    evalEstantes(sim, i, out);
    return out.some((c) => c.mala);
  }
  if (t === OBJ_LENA) return lenaMojada(sim, i) !== "";
  return false;
}

// ------------------------------------------------------------------ después: la tina que quedó junto a las camas

/** Un difunto que llevan a las tumbas: ranura del cuerpo, su persona, quien lo lleva y adónde. */
interface Lleva {
  b: number;
  n: number;
  d: number;
  to: number;
}

interface SavedBlock {
  v: number;
  card: number;
  to: number;
  veto: number;
  /** FORMAT 2: la carta de la hoguera en mal sitio (carta, de, a, veto), días seguidos en mal sitio por hoguera. */
  hc?: number;
  hf?: number;
  ht?: number;
  hv?: number;
  hm?: [number, number][];
  /** FORMAT 2: los que llevan ahora [cuerpo, persona, quien, adónde] y las personas ya llevadas una vez. */
  ll?: [number, number, number, number][];
  lv?: number[];
}

export class SitioIdeal {
  card = -1;
  to = -1;
  veto = 0;
  /** La hoguera en mal sitio: su carta, de dónde, adónde y hasta cuándo no se vuelve a pedir. */
  hogCard = -1;
  hogDe = -1;
  hogA = -1;
  hogVeto = 0;
  /** Días seguidos en mal sitio de cada hoguera (por casilla). */
  hogMala = new Map<number, number>();
  /** Los difuntos que llevan ahora a las tumbas y las personas ya llevadas una vez (no se las vuelve a llevar). */
  lleva: Lleva[] = [];
  llevados = new Set<number>();
  pf: PathFinder | null = null;
  /**
   * CAVA-03 (cava.ts): el lugar libre de un cementerio cavado alcanzable desde `desde` (−1: ninguno). Con uno, el
   * difunto va allá aunque donde está la tumba no quedara mal (el cementerio reemplaza el montículo). No se guarda.
   */
  cementerioHook: ((desde: number) => number) | null = null;
  constructor(private readonly sim: Sim) {}

  /** Una vez por día: la tina junto a camas y la hoguera que quedó en mal sitio. */
  dia(): void {
    this.diaTina();
    this.diaHoguera();
  }

  private diaTina(): void {
    const sim = this.sim;
    if (this.card >= 0 || sim.tick < this.veto) return;
    const vi = vistaOf(sim);
    const tina = vi?.objeto(OBJ_TINA);
    if (!vi || !tina) return;
    const n = camasCerca(sim, tina.pos, OLOR_R);
    if (!n) return;
    const to = vi.buscarLugar(OBJ_TINA);
    if (to < 0 || camasCerca(sim, to, OLOR_R) > 0) return;
    this.to = to;
    this.card = sim.addCard({
      title: TINA_MOVER.titulo,
      text: TINA_MOVER.texto(n, this.quien(tina.pos)),
      options: TINA_MOVER.opciones.slice(),
      gravity: "neutra",
      cause: TINA_MOVER.causa(n),
      porque: [TINA_MOVER.causa(n), SITIO.aqui(evaluarSitio(sim, "tina", to).causas.slice(0, 1))],
      source: "sitio:tina",
      auto: 1,
      lugar: to,
    });
  }

  /** El primero (por ranura) que duerme a OLOR_R casillas o menos de la tina. */
  private quien(pos: number): string {
    const sim = this.sim;
    const ob = obrasOf(sim);
    const ag = sim.agents;
    if (!ob) return "";
    ag.tierLists();
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      const c = ob.camaDe(a);
      if (c >= 0 && sim.map.zOf(c) === sim.map.zOf(pos) && cheb(sim, c, pos) <= OLOR_R) return (sim.names[ag.nameId[a]] ?? "").split(" ")[0];
    }
    return "";
  }

  /** ¿Por qué está mal la hoguera de `p`? (el humo encerrado sin chimenea posible, el agua al lado), o "". */
  hogueraMala(p: number): string {
    const sim = this.sim;
    if (aguaPegada(sim, p)) return HOGUERA_MOVER.agua;
    const h = humoHoguera(sim, p);
    if (h && h.mala) return HOGUERA_MOVER.humo;
    return "";
  }

  /**
   * Una vez por día: una hoguera hecha cuyo lugar se volvió malo (humo encerrado sin chimenea posible, agua al lado)
   * HOGUERA_MALA_DIAS días seguidos: si hay un sitio bueno en el mismo nivel, la propuesta con su carta (cimiento 13:
   * Aceptar / No; nunca sola). No calla un año.
   */
  private diaHoguera(): void {
    const sim = this.sim;
    const sa = stoneAgeOf(sim);
    if (!sa || !sa.hearthPos.length) {
      if (this.hogMala.size) this.hogMala.clear();
      return;
    }
    const vistas = new Map<number, number>();
    for (const p of sa.hearthPos) {
      if (!this.hogueraMala(p)) continue;
      vistas.set(p, (this.hogMala.get(p) ?? 0) + 1);
    }
    this.hogMala = vistas;
    if (this.hogCard >= 0 || sim.tick < this.hogVeto) return;
    const m = sim.map;
    for (const p of sa.hearthPos) {
      const dias = vistas.get(p) ?? 0;
      if (dias < HOGUERA_MALA_DIAS) continue;
      const por = this.hogueraMala(p);
      const pf = this.pf;
      const elegido = mejorSitioHoguera(sim, m.xOf(p), m.yOf(p), m.zOf(p), 6, (i) => {
        if (i === p || cheb(sim, i, p) <= 1) return false;
        if (pf && sim.map.walkable(p) && !pf.reachable(i, p)) return false;
        const s = evaluarSitio(sim, "hoguera", i);
        return !s.malas.length && !aguaPegada(sim, i);
      });
      if (elegido.pos < 0) continue;
      this.hogDe = p;
      this.hogA = elegido.pos;
      const nivel = PROPUESTA_HOGUERA.nivel(m.zOf(p));
      this.hogCard = sim.addCard({
        title: HOGUERA_MOVER.titulo,
        text: HOGUERA_MOVER.texto(por, nivel),
        options: HOGUERA_MOVER.opciones.slice(),
        gravity: "neutra",
        cause: HOGUERA_MOVER.causa(por, dias),
        porque: [HOGUERA_MOVER.causa(por, dias), ...porqueHoguera(elegido.sitio)],
        source: "sitio:hoguera",
        auto: 1,
        lugar: elegido.pos,
      });
      return;
    }
  }

  private elegirHoguera(option: number): void {
    const sim = this.sim;
    this.hogCard = -1;
    const de = this.hogDe, a = this.hogA;
    this.hogDe = this.hogA = -1;
    if (option !== 0) {
      this.hogVeto = sim.tick + 4 * DAYS_PER_SEASON * TICKS_PER_DAY;
      sim.say(HOGUERA_MOVER.dejada);
      return;
    }
    const sys = stoneAgeSystemOf(sim);
    if (!sys || de < 0 || a < 0) return;
    // La chimenea de la hoguera nueva, si su humo se quedaría allá (antes de moverla: el cálculo la cuenta como nueva).
    const salida = salidaParaHoguera(sim, a);
    if (!sys.moverHoguera(de, a)) return;
    if (salida) abrirSalidaHoguera(sim, a);
    this.hogMala.delete(de);
    sim.say(HOGUERA_MOVER.movida);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "obra:hoguera-movida", x: HOGUERA_MOVER.cronica(PROPUESTA_HOGUERA.nivel(sim.map.zOf(a))) });
  }

  // ---------------------------------------------------------------- las tumbas apartadas

  /**
   * Al terminar el trabajo junto al difunto (burial.ts): si ahí la tumba quedaría junto a camas, al fuego o al agua y hay
   * un sitio apartado a TUMBA_BUSCA casillas que se alcanza, quien lo entierra lo lleva allá (el entierro pasa allá, con
   * el mismo trabajo). Una vez por persona: si lo sueltan en el camino, se lo entierra donde quedó.
   */
  llevar(pos: number, body: number, digger: number): boolean {
    const sim = this.sim;
    const ag = sim.agents;
    const st = stOf(sim);
    const pf = this.pf;
    const nid = ag.nameId[body];
    if (!st || !pf || this.llevados.has(nid)) return false;
    const from = ag.pos[digger];
    const cem = this.cementerioHook?.(from) ?? -1;
    let to = cem >= 0 && cem !== pos ? cem : -1;
    if (cem >= 0 && cem === pos) return false;
    if (to < 0) {
      const aqui = evaluarSitio(sim, "tumba", pos, true);
      if (!aqui.bloqueo && !aqui.malas.length) return false;
      to = mejorSitioTumba(sim, pos, (i) => i !== pos && st.jobs.jobAt[i] < 0 && pf.reachable(from, i));
    }
    if (to < 0) return false;
    const p = pf.path(from, to, 8000);
    if (!p) return false;
    this.llevados.add(nid);
    const id = st.jobs.create(to, JOB_BURY);
    st.jobs.setClaim(id, digger);
    ag.job[digger] = id;
    ag.progress[digger] = 0;
    st.extra.setPath(digger, p, to);
    ag.activity[digger] = Activity.Walking;
    this.lleva.push({ b: body, n: nid, d: digger, to });
    sim.say(SITIO2.lleva((sim.names[ag.nameId[digger]] ?? "Alguien").split(" ")[0], (sim.names[nid] ?? "el difunto").split(" ")[0]));
    return true;
  }

  llevando(body: number): boolean {
    for (const l of this.lleva) if (l.b === body) return true;
    return false;
  }

  llevaLabel(a: number): string | undefined {
    for (const l of this.lleva) if (l.d === a) return SITIO2.llevaLabel;
    return undefined;
  }

  /** Cada tick (nada si no llevan a nadie): el cuerpo va con quien lo lleva; si lo suelta, queda donde está. */
  seguir(): void {
    if (!this.lleva.length) return;
    const sim = this.sim;
    const ag = sim.agents;
    const st = stOf(sim);
    if (!st) return;
    for (let k = this.lleva.length - 1; k >= 0; k--) {
      const l = this.lleva[k];
      const vivoCuerpo = l.b < ag.count && ag.tier[l.b] !== Tier.Free && ag.activity[l.b] === Activity.Dead && ag.nameId[l.b] === l.n;
      const id = st.jobs.jobAt[l.to];
      const sigue = vivoCuerpo && id >= 0 && st.jobs.kind[id] === JOB_BURY && st.jobs.claim[id] === l.d && ag.job[l.d] === id && ag.activity[l.d] !== Activity.Dead;
      if (!sigue) {
        // Enterrado (el cuerpo ya no está) o lo soltó: el trabajo de allá se quita y el cuerpo queda donde está.
        if (id >= 0 && st.jobs.kind[id] === JOB_BURY && !(vivoCuerpo && st.jobs.claim[id] === l.d)) cancelJob(sim, st, id);
        if (!vivoCuerpo) this.llevados.delete(l.n);
        this.lleva.splice(k, 1);
        continue;
      }
      ag.pos[l.b] = ag.pos[l.d];
    }
  }

  /**
   * 12 veces por día: quien duerme a TUMBA_R casillas de una tumba (su cama) o come a esa distancia lo siente
   * (pensamiento "tumbas_cerca"). Nada si no hay tumbas.
   */
  sentirTumbas(): void {
    const sim = this.sim;
    const ts = tumbas(sim);
    if (!ts.size || !sim.people) return;
    const m = sim.map;
    const ob = obrasOf(sim);
    const ag = sim.agents;
    const camas = sim.tick % TICKS_PER_DAY < TICKS_PER_DAY / 12; // las camas, una vez por día
    const cerca = (p: number) => {
      const x = m.xOf(p), y = m.yOf(p), z = m.zOf(p);
      for (let dy = -TUMBA_R; dy <= TUMBA_R; dy++)
        for (let dx = -TUMBA_R; dx <= TUMBA_R; dx++) if (m.inBounds(x + dx, y + dy, z) && ts.has(m.idx(x + dx, y + dy, z))) return true;
      return false;
    };
    ag.tierLists();
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      const act = ag.activity[a];
      if (act === Activity.Dead) continue;
      let p = -1;
      if (act === Activity.Eating) p = ag.pos[a];
      else if (camas && ob) p = ob.camaDe(a);
      if (p >= 0 && cerca(p)) sim.people.addThought(ag.nameId[a], "tumbas_cerca");
    }
  }

  onChoose(card: number, option: number): boolean {
    if (card >= 0 && card === this.hogCard) {
      this.elegirHoguera(option);
      return true;
    }
    if (card < 0 || card !== this.card) return false;
    this.card = -1;
    const sim = this.sim;
    if (option === 0) {
      const vi = vistaOf(sim);
      const tina = vi?.objeto(OBJ_TINA);
      if (vi && tina) {
        let to = this.to;
        if (!vi.moverObjeto(tina, to)) {
          to = vi.buscarLugar(OBJ_TINA);
          if (to >= 0) vi.moverObjeto(tina, to);
        }
        sim.say(TINA_MOVER.movida);
      }
    } else {
      this.veto = sim.tick + 4 * DAYS_PER_SEASON * TICKS_PER_DAY;
      sim.say(TINA_MOVER.dejada);
    }
    this.to = -1;
    return true;
  }

  serialize(): ArrayBuffer {
    const o: SavedBlock = {
      v: FORMAT,
      card: this.card,
      to: this.to,
      veto: this.veto,
      hc: this.hogCard,
      hf: this.hogDe,
      ht: this.hogA,
      hv: this.hogVeto,
      hm: [...this.hogMala],
      ll: this.lleva.map((l) => [l.b, l.n, l.d, l.to]),
      lv: [...this.llevados],
    };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseSitioBlob(buf);
    this.card = o.card;
    this.to = o.to;
    this.veto = o.veto;
    this.hogCard = o.hc ?? -1;
    this.hogDe = o.hf ?? -1;
    this.hogA = o.ht ?? -1;
    this.hogVeto = o.hv ?? 0;
    this.hogMala = new Map(o.hm ?? []);
    this.lleva = (o.ll ?? []).map(([b, n, d, to]) => ({ b, n, d, to }));
    this.llevados = new Set(o.lv ?? []);
  }
}

/** Valida un bloque "sitio" (lanza si está dañado). */
export function parseSitioBlob(buf: ArrayBuffer): SavedBlock {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedBlock>;
  if (!o || typeof o !== "object" || (o.v !== FORMAT && o.v !== 1)) throw new Error("bloque del sitio ideal inválido");
  const n = (v: unknown, d: number) => (Number.isInteger(v) ? (v as number) : d);
  const ints = (a: unknown, len: number): number[][] =>
    Array.isArray(a) ? (a.filter((r) => Array.isArray(r) && r.length === len && r.every((v) => Number.isInteger(v))) as number[][]) : [];
  return {
    v: FORMAT,
    card: n(o.card, -1),
    to: n(o.to, -1),
    veto: n(o.veto, 0),
    hc: n(o.hc, -1),
    hf: n(o.hf, -1),
    ht: n(o.ht, -1),
    hv: n(o.hv, 0),
    hm: ints(o.hm, 2) as [number, number][],
    ll: ints(o.ll, 4) as [number, number, number, number][],
    lv: Array.isArray(o.lv) ? o.lv.filter((v) => Number.isInteger(v)) : [],
  };
}

const modules = new WeakMap<Sim, SitioIdeal>();
export function sitioOf(sim: Sim): SitioIdeal | undefined {
  return modules.get(sim);
}

/** Instala el sitio ideal: el gancho de vista.ts, la revisión del día, la carta y el bloque de guardado. */
export function installSitio(sim: Sim, st: SystemsState, pf?: PathFinder): SitioIdeal {
  states.set(sim, st);
  const s = new SitioIdeal(sim);
  s.pf = pf ?? null;
  modules.set(sim, s);
  const blob = sim.restoreBlobs?.[SITIO_BLOB];
  if (blob) {
    s.restore(blob);
    delete sim.restoreBlobs![SITIO_BLOB];
  }
  const vi = vistaOf(sim);
  if (vi) {
    vi.sitioHook = (t, i) => sitioObjeto(sim, t, i);
    vi.sitioTarjetaHook = (t, i) => sitioTarjeta(sim, t, i);
    vi.sitioMaloHook = (t, i) => sitioMalo(sim, t, i);
  }
  // Las tumbas apartadas: quien entierra lleva al difunto lejos de las camas y del fuego (burial.ts).
  ponerEntierroGanchos(sim, { llevar: (pos, b, d) => s.llevar(pos, b, d), llevando: (b) => s.llevando(b) });
  st.llevaLabel = (a) => s.llevaLabel(a);
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") s.onChoose(c.card, c.option);
  });
  sim.addSystem({ name: "sitio", period: TICKS_PER_DAY, offset: 733, run: () => s.dia() });
  sim.addSystem({ name: "sitio-tumbas", period: TICKS_PER_DAY / 12, offset: 37, run: () => s.sentirTumbas() });
  sim.addSystem({ name: "sitio-llevar", period: 1, offset: 0, run: () => s.seguir() });
  sim.saveHooks.set(SITIO_BLOB, () => s.serialize());
  return s;
}
