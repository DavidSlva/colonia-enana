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
import { Activity } from "../agents";
import { Mark, Tile, TILE_INFO } from "../map";
import type { Sim, Command } from "../sim";
import type { SystemsState } from "./state";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import { HEARTH_RADIUS } from "./tuning";
import { aireOf, HUMO_HOGUERA, HUMO_FILTRA, HUMO_MOLESTA } from "./aire";
import { obrasOf } from "./obras";
import { vistaOf, OBJ_TINA, OBJ_TELAR, OBJ_ESTANTES, OBJ_VASIJAS, OBJ_AHUMADERO, OBJ_HORNO, OBJ_CIRCULO } from "./vista";
import { CuartoFn } from "../../content/obras";
import { SITIO, TINA_MOVER, SALIDA_HOGUERA } from "../../content/sitio";
import { OLOR_R } from "../elaboracion/oficios";

export const SITIO_BLOB = "sitio-ideal";
const FORMAT = 1;

/** Los tipos de obra que el evaluador conoce (el plano los recibe tal cual en `planoHook`). */
export type TipoSitio = "hoguera" | "jergon" | "nicho" | "tina" | "telar" | "estantes" | "vasijas" | "ahumadero" | "horno" | "circulo";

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
  if (tipo !== "tina") return 0;
  const st = stOf(sim);
  const pl = st?.planoHook?.(tipo, i) ?? 0;
  return evaluarSitio(sim, tipo, i).puntos - (Number.isFinite(pl) ? Math.trunc(pl) : 0);
}

// ------------------------------------------------------------------ después: la tina que quedó junto a las camas

interface SavedBlock {
  v: number;
  card: number;
  to: number;
  veto: number;
}

export class SitioIdeal {
  card = -1;
  to = -1;
  veto = 0;
  constructor(private readonly sim: Sim) {}

  /** Una vez por día: ¿la tina quedó junto a camas? Si hay un sitio sin ninguna, la carta. */
  dia(): void {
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

  onChoose(card: number, option: number): boolean {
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
    const o: SavedBlock = { v: FORMAT, card: this.card, to: this.to, veto: this.veto };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parseSitioBlob(buf);
    this.card = o.card;
    this.to = o.to;
    this.veto = o.veto;
  }
}

/** Valida un bloque "sitio" (lanza si está dañado). */
export function parseSitioBlob(buf: ArrayBuffer): SavedBlock {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedBlock>;
  if (!o || typeof o !== "object" || o.v !== FORMAT) throw new Error("bloque del sitio ideal inválido");
  const n = (v: unknown, d: number) => (Number.isInteger(v) ? (v as number) : d);
  return { v: FORMAT, card: n(o.card, -1), to: n(o.to, -1), veto: n(o.veto, 0) };
}

const modules = new WeakMap<Sim, SitioIdeal>();
export function sitioOf(sim: Sim): SitioIdeal | undefined {
  return modules.get(sim);
}

/** Instala el sitio ideal: el gancho de vista.ts, la revisión del día, la carta y el bloque de guardado. */
export function installSitio(sim: Sim, st: SystemsState): SitioIdeal {
  states.set(sim, st);
  const s = new SitioIdeal(sim);
  modules.set(sim, s);
  const blob = sim.restoreBlobs?.[SITIO_BLOB];
  if (blob) {
    s.restore(blob);
    delete sim.restoreBlobs![SITIO_BLOB];
  }
  const vi = vistaOf(sim);
  if (vi) vi.sitioHook = (t, i) => sitioObjeto(sim, t, i);
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") s.onChoose(c.card, c.option);
  });
  sim.addSystem({ name: "sitio", period: TICKS_PER_DAY, offset: 733, run: () => s.dia() });
  sim.saveHooks.set(SITIO_BLOB, () => s.serialize());
  return s;
}
