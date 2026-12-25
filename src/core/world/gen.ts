/**
 * Generador del mundo (fase 4): una grilla chica, por capas y en enteros, a partir de una semilla.
 *
 * Orden (el de Dwarf Fortress, simplificado para el celular):
 *   1. Placas: 7 placas con dirección de deriva; donde chocan se alzan cordilleras y donde se separan, fosas.
 *   2. Altura: placas + ruido; el nivel del mar deja ~30 % de agua; la tierra se reparte por rango (0..100).
 *   3. Temperatura: de norte (frío) a sur (cálido), menos la altura.
 *   4. Lluvia: ruido + humedad que trae el viento del oeste (sombra de lluvia tras las montañas) + franja seca.
 *   5. Drenaje y geología (de las placas, la altura y el ruido).
 *   6. Cuencas: inundación por prioridad desde el mar; lagos en las hondonadas y ríos donde se junta el agua.
 *   7. Biomas, vida y salvajismo; cavernas profundas por celda.
 *   8. Regiones (biomas contiguos), montañas, ríos y aguas con nombre propio.
 *   9. Clanes vecinos (ubicados en tierra fértil, separados entre sí), con cultura y espíritu propios.
 *
 * Determinismo: azar solo de flujos Rng con nombre derivados de la semilla, y ruido entero (noise.ts).
 * Decisión: docs/decisiones.md, "Fase 4: el mundo".
 */
import { Rng } from "../rng";
import { Biome, Geology } from "./site";
import { fbm, hash3 } from "./noise";
import {
  RAIZ,
  ADJETIVOS,
  TIPO_REGION,
  COSAS,
  TIPO_RIO,
  TIPO_LAGO,
  TIPO_MAR,
  COSAS_AGUA,
  CLAN_PRIMERA,
  CLAN_SEGUNDA,
  type Sustantivo,
} from "../../content/mundo";
import { ESFERAS_DEF, SILABAS } from "../../content/tradicion";
import { ESFERAS_BASE } from "../../content/types";
import { NUM_VALUES, V } from "../people/data";
import { Lenguas } from "../idioma/lengua";
import { NUM_FAMILIAS } from "../idioma/gen";

/** Tamaño por defecto: vertical, para la pantalla del teléfono (≈ 9 px por celda en 360 px de ancho). */
export const WORLD_W = 40;
export const WORLD_H = 56;
/** Sube si cambia lo que genera una semilla. El guardado la anota y al cargar se compara (installWorld, AUD4-06). */
export const WORLD_GEN_VERSION = 1;

/** Agua de la superficie por celda. */
export const enum Water {
  Tierra = 0,
  Mar = 1,
  Lago = 2,
  /** Tierra con río (se puede asentar al lado). */
  Rio = 3,
}

export interface Region {
  id: number;
  name: string;
  kind: "region" | "montaña" | "mar" | "lago";
  /** Bioma dominante (−1 en el agua). */
  biome: number;
  size: number;
  /** Celda donde va la etiqueta (dentro de la región, cerca de su centro). */
  x: number;
  y: number;
}

export interface River {
  id: number;
  name: string;
  size: number;
  x: number;
  y: number;
}

/** Clan vecino tal como lo crea el mundo (lo que cambia durante la partida está en WorldModule, world/index.ts). */
export interface ClanDef {
  id: number;
  /** Apellido del clan, una palabra ("Peñahonda"): lo heredan sus migrantes. */
  name: string;
  x: number;
  y: number;
  /** Valores de su cultura (−50..50, en el orden de VALUES de people/data). */
  values: number[];
  /** Espíritu que veneran. */
  spirit: { name: string; epithet: string };
  /** Belicoso: su cultura admira la guerra (valor "paz" ≤ −15). Sube el peligro cerca. */
  warlike: boolean;
  /** Población inicial: niños, adultos y ancianos (cohortes N2). */
  pop: [number, number, number];
  /**
   * Familia de su lengua (fase 6, src/core/idioma): los clanes se reparten por cercanía entre NUM_FAMILIAS cunas;
   * la colonia es de la familia 0. Su cultura en la lengua es `id + 1`.
   */
  lang: number;
  /** Cuánta gente sostiene su tierra. */
  capacity: number;
}

export interface World {
  seed: number;
  w: number;
  h: number;
  version: number;
  /** Altura 0..100 en tierra (por rango); 0 en el mar. */
  elevation: Uint8Array;
  /** Grados enteros −20..35. */
  temperature: Int8Array;
  rainfall: Uint8Array;
  drainage: Uint8Array;
  biome: Uint8Array;
  geology: Uint8Array;
  water: Uint8Array;
  /** Id de río por celda, o −1. */
  river: Int16Array;
  /** Id de región por celda (tierra y agua). */
  region: Int16Array;
  /** Estratos de cavernas abiertas bajo la celda (0..3). */
  caverns: Uint8Array;
  /** Vida de la superficie 0..100. */
  life: Uint8Array;
  /** Salvajismo 0..100 (fieras). */
  savagery: Uint8Array;
  plate: Uint8Array;
  regions: Region[];
  rivers: River[];
  clans: ClanDef[];
  /**
   * Nombres de clanes y de sus espíritus: 0 = las listas de la fase 4 (partidas guardadas antes de la fase 6, que se
   * rehacen igual); 1 = en la lengua de cada clan con el generador de lenguas 1; 2 = con el generador 2 (REV6-09).
   * Lo demás del mundo no cambia.
   */
  naming: number;
}

/** Cómo se nombran hoy los clanes de un mundo nuevo (ver World.naming). */
export const WORLD_NAMING = 2;

const NUM_PLATES = 7;
const SEA_FRACTION = 30; // %

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const N4 = [1, 0, -1, 0, 0, 1, 0, -1];
const N8 = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, -1, 1, 1, -1, -1, -1];

export function generateWorld(seed: number, w = WORLD_W, h = WORLD_H, naming = WORLD_NAMING): World {
  seed = seed >>> 0;
  const n = w * h;
  const W: World = {
    seed,
    w,
    h,
    version: WORLD_GEN_VERSION,
    naming,
    elevation: new Uint8Array(n),
    temperature: new Int8Array(n),
    rainfall: new Uint8Array(n),
    drainage: new Uint8Array(n),
    biome: new Uint8Array(n),
    geology: new Uint8Array(n),
    water: new Uint8Array(n),
    river: new Int16Array(n).fill(-1),
    region: new Int16Array(n).fill(-1),
    caverns: new Uint8Array(n),
    life: new Uint8Array(n),
    savagery: new Uint8Array(n),
    plate: new Uint8Array(n),
    regions: [],
    rivers: [],
    clans: [],
  };
  const r = new Rng(seed, "mundo:placas");
  const scale = Math.max(4, Math.floor(Math.min(w, h) / 3));

  // --- 1. Placas ---
  const px: number[] = [];
  const py: number[] = [];
  const pdx: number[] = [];
  const pdy: number[] = [];
  const cont: boolean[] = [];
  for (let p = 0; p < NUM_PLATES; p++) {
    px.push(r.int(w));
    py.push(r.int(h));
    let dx = r.int(3) - 1;
    let dy = r.int(3) - 1;
    if (dx === 0 && dy === 0) dx = r.int(2) ? 1 : -1;
    pdx.push(dx);
    pdy.push(dy);
    cont.push(p < 3 || r.int(100) < 45); // al menos 3 continentales
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // Distorsión del dominio: placas de bordes irregulares.
      const wx = x * 4 + ((fbm(seed, 1, x, y, scale) - 128) >> 3);
      const wy = y * 4 + ((fbm(seed, 2, x, y, scale) - 128) >> 3);
      let best = 0;
      let bd = Infinity;
      for (let p = 0; p < NUM_PLATES; p++) {
        const dx = wx - px[p] * 4;
        const dy = wy - py[p] * 4;
        const d = dx * dx + dy * dy;
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      W.plate[y * w + x] = best;
    }

  // Choques entre placas: + cordillera (convergen), − fosa (divergen). volc: vulcanismo.
  const uplift = new Int16Array(n);
  const volc = new Uint8Array(n);
  const boundary = new Int8Array(n); // 1 convergente, −1 divergente
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const a = W.plate[i];
      for (let k = 0; k < 8; k += 2) {
        const nx = x + N4[k];
        const ny = y + N4[k + 1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const b = W.plate[ny * w + nx];
        if (b === a) continue;
        const conv = (pdx[a] - pdx[b]) * N4[k] + (pdy[a] - pdy[b]) * N4[k + 1];
        if (conv > 0) {
          boundary[i] = 1;
          const u = cont[a] && cont[b] ? 70 : cont[a] ? 55 : 25;
          if (u > uplift[i]) uplift[i] = u;
          if (cont[a] !== cont[b]) volc[i] = 200;
        } else if (conv < 0 && boundary[i] === 0) {
          boundary[i] = -1;
          uplift[i] = Math.min(uplift[i], -25);
          volc[i] = Math.max(volc[i], 140);
        }
      }
    }
  // El choque se reparte dos celdas hacia adentro, cada vez más suave.
  for (let pass = 0; pass < 2; pass++) {
    const prev = uplift.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        let best = prev[i];
        for (let k = 0; k < 16; k += 2) {
          const nx = x + N8[k];
          const ny = y + N8[k + 1];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const v = prev[ny * w + nx];
          if (v > 0 && v - 25 > best) best = v - 25;
          else if (v < 0 && best <= 0 && v + 12 < best) best = v + 12;
        }
        uplift[i] = best;
      }
  }

  // --- 2. Altura ---
  const raw = new Int32Array(n);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const base = cont[W.plate[i]] ? 150 : 85;
      // Los bordes del mapa tienden al mar: el mundo es una tierra rodeada de agua.
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y);
      const fall = edge < 3 ? (3 - edge) * 22 : 0;
      raw[i] = base + ((fbm(seed, 3, x, y, scale) - 128) * 3) / 4 + uplift[i] - fall;
      raw[i] = Math.floor(raw[i]);
      const v = fbm(seed, 4, x, y, Math.max(2, scale >> 1));
      if (v > 205) volc[i] = Math.max(volc[i], v); // puntos calientes
    }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => raw[a] - raw[b] || a - b);
  const seaCount = Math.floor((n * SEA_FRACTION) / 100);
  const land: number[] = [];
  for (let k = 0; k < n; k++) {
    const i = order[k];
    if (k < seaCount) W.water[i] = Water.Mar;
    else land.push(i);
  }
  for (let k = 0; k < land.length; k++) W.elevation[land[k]] = Math.floor((k * 100) / Math.max(1, land.length - 1));

  // --- 3. Temperatura ---
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const lat = Math.floor((y * 100) / Math.max(1, h - 1)); // 0 norte … 100 sur
      let t = -11 + Math.floor((lat * 44) / 100);
      if (W.water[i] !== Water.Mar) t -= Math.floor((Math.max(0, W.elevation[i] - 35) * 22) / 100); // frío de altura
      t += Math.floor(((fbm(seed, 5, x, y, scale) - 128) * 3) / 128);
      W.temperature[i] = clamp(t, -20, 35);
    }

  // --- 4. Lluvia: el viento viene del oeste, se carga sobre el mar y se descarga al subir ---
  for (let y = 0; y < h; y++) {
    let m = 50;
    let prevE = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const base = Math.floor((fbm(seed, 6, x, y, scale) * 100) / 255);
      let here: number;
      if (W.water[i] === Water.Mar) {
        m = Math.min(100, m + 12);
        here = m;
        prevE = 0;
      } else {
        const e = W.elevation[i];
        const climb = e - prevE;
        here = m + (climb > 0 ? climb >> 1 : 0); // llueve más donde el aire sube
        if (climb > 0) m -= climb >> 1; // y se seca detrás (sombra de lluvia)
        m = Math.max(5, m - 2);
        prevE = e;
      }
      const lat = Math.floor((y * 100) / Math.max(1, h - 1));
      const belt = lat >= 58 && lat <= 82 ? -22 : lat >= 90 ? 10 : 0; // franja seca subtropical
      W.rainfall[i] = clamp(Math.floor((base + here) / 2) + 6 + belt, 0, 100);
    }
  }

  // --- 5. Drenaje y geología ---
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const e = W.elevation[i];
      const gn = fbm(seed, 7, x, y, Math.max(2, scale >> 1));
      const nearConv = uplift[i] >= 30 || boundary[i] === 1;
      let g: Geology;
      if (volc[i] >= 180 || boundary[i] === -1) g = Geology.Ignea;
      else if (nearConv) g = cont[W.plate[i]] ? Geology.Metamorfica : Geology.Ignea;
      else if (e >= 72) g = Geology.Metamorfica;
      else if (e < 50 && gn > 150) g = Geology.Caliza;
      else if (gn < 70) g = Geology.Metamorfica;
      else g = Geology.Sedimentaria;
      W.geology[i] = g;
      let dr = Math.floor((fbm(seed, 8, x, y, scale) * 100) / 255);
      if (g === Geology.Caliza) dr += 25;
      if (g === Geology.Ignea) dr -= 8;
      dr += (e - 50) >> 2;
      W.drainage[i] = clamp(dr, 0, 100);
    }

  // --- 6. Cuencas, lagos y ríos ---
  basinsAndRivers(W);

  // --- 7. Biomas, vida, salvajismo y cavernas ---
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      W.biome[i] = biomeOf(W.elevation[i], W.temperature[i], W.rainfall[i], W.drainage[i]);
      const BASE_LIFE = [70, 55, 25, 15, 65, 35, 85];
      let life = BASE_LIFE[W.biome[i]] + ((W.rainfall[i] - 50) >> 2) + ((fbm(seed, 9, x, y, scale) - 128) >> 4);
      if (W.river[i] >= 0) life += 10;
      W.life[i] = W.water[i] === Water.Mar || W.water[i] === Water.Lago ? 0 : clamp(life, 5, 95);
      W.savagery[i] = Math.floor((fbm(seed, 10, x, y, scale) * 100) / 255);
      if (W.water[i] === Water.Mar || W.water[i] === Water.Lago) continue;
      const cv = fbm(seed, 11, x, y, Math.max(2, scale >> 1));
      let cav = cv > 180 ? 2 : cv > 148 ? 1 : 0;
      if (W.geology[i] === Geology.Caliza) cav++;
      if (W.elevation[i] >= 85 && cav > 0 && (hash3(seed, x, y, 12) & 3) === 0) cav++;
      W.caverns[i] = Math.min(3, cav);
    }

  // --- 8. Regiones y nombres ---
  const names = new Namer(new Rng(seed, "mundo:nombres"));
  buildRegions(W, names);
  nameRivers(W, names);

  // --- 9. Clanes ---
  placeClans(W, names, new Rng(seed, "mundo:clanes"));
  clanLanguages(W);
  if (naming >= 1) nameClansInTheirTongue(W);
  return W;
}

/** Bioma por altura, temperatura, lluvia y drenaje (en este orden de prioridad). */
export function biomeOf(e: number, t: number, rain: number, drain: number): Biome {
  if (e >= 84) return Biome.Montaña;
  if (t <= -5) return Biome.Tundra;
  if (drain < 40 && rain >= 50 && e < 45) return Biome.Pantano;
  if (t >= 22) return rain >= 60 ? Biome.Selva : rain < 30 ? Biome.Desierto : Biome.Pradera;
  if (rain < 18 && t >= 12) return Biome.Desierto;
  return rain >= 45 ? Biome.Bosque : Biome.Pradera;
}

// =============================================================================================
// Cuencas: inundación por prioridad (priority-flood) desde el mar y los bordes
// =============================================================================================

function basinsAndRivers(W: World): void {
  const { w, h } = W;
  const n = w * h;
  const fill = new Int16Array(n);
  const down = new Int32Array(n).fill(-1);
  const seen = new Uint8Array(n);
  const popOrder: number[] = [];
  // Montículo binario de claves (relleno * 65536 + índice): orden total, determinista.
  const heap: number[] = [];
  const push = (k: number) => {
    heap.push(k);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heap[p] <= heap[c]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const pop = (): number => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1;
        const r = l + 1;
        let m = c;
        if (l < heap.length && heap[l] < heap[m]) m = l;
        if (r < heap.length && heap[r] < heap[m]) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]];
        c = m;
      }
    }
    return top;
  };
  for (let i = 0; i < n; i++) {
    const x = i % w;
    const y = (i / w) | 0;
    const border = x === 0 || y === 0 || x === w - 1 || y === h - 1;
    if (W.water[i] === Water.Mar || border) {
      seen[i] = 1;
      fill[i] = W.water[i] === Water.Mar ? 0 : W.elevation[i];
      push(fill[i] * 65536 + i);
    }
  }
  while (heap.length) {
    const key = pop();
    const c = key % 65536;
    popOrder.push(c);
    const cx = c % w;
    const cy = (c / w) | 0;
    for (let k = 0; k < 16; k += 2) {
      const nx = cx + N8[k];
      const ny = cy + N8[k + 1];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (seen[j]) continue;
      seen[j] = 1;
      fill[j] = Math.max(W.elevation[j], fill[c]);
      down[j] = c;
      push(fill[j] * 65536 + j);
    }
  }
  // Lagos: hondonadas que el agua llena (al menos 6 de profundidad).
  for (let i = 0; i < n; i++) if (W.water[i] === Water.Tierra && fill[i] - W.elevation[i] >= 6) W.water[i] = Water.Lago;

  // Caudal: cada celda aporta según su lluvia; se suma aguas abajo.
  const flow = new Int32Array(n);
  for (let i = 0; i < n; i++) flow[i] = W.water[i] === Water.Mar ? 0 : 1 + Math.floor(W.rainfall[i] / 25);
  for (let k = popOrder.length - 1; k >= 0; k--) {
    const c = popOrder[k];
    if (down[c] >= 0 && W.water[c] !== Water.Mar) flow[down[c]] += flow[c];
  }
  const landFlows: number[] = [];
  for (let i = 0; i < n; i++) if (W.water[i] === Water.Tierra) landFlows.push(flow[i]);
  landFlows.sort((a, b) => a - b);
  const threshold = Math.max(18, landFlows[Math.floor((landFlows.length * 92) / 100)] ?? 18);
  const isRiver = (i: number) => W.water[i] === Water.Tierra && flow[i] >= threshold;

  // Afluente principal de cada celda (el de más caudal; en empate, el de menor índice).
  const main = new Int32Array(n).fill(-1);
  for (const c of popOrder) {
    const d = down[c];
    if (d < 0 || !isRiver(c)) continue;
    if (main[d] < 0 || flow[c] > flow[main[d]] || (flow[c] === flow[main[d]] && c < main[d])) main[d] = c;
  }
  // Ids de río: desde la desembocadura hacia arriba; el afluente principal sigue el mismo río.
  let next = 0;
  const cells: number[][] = [];
  for (const c of popOrder) {
    if (!isRiver(c)) continue;
    const d = down[c];
    let id: number;
    if (d >= 0 && W.river[d] >= 0 && (main[d] === c || cells[W.river[d]].length < 3)) id = W.river[d];
    else {
      id = next++;
      cells.push([]);
    }
    W.river[c] = id;
    cells[id].push(c);
  }
  for (let i = 0; i < n; i++) if (W.river[i] >= 0) W.water[i] = Water.Rio;
  W.rivers = cells.map((cs, id) => {
    const mid = cs[cs.length >> 1];
    return { id, name: "", size: cs.length, x: mid % w, y: (mid / w) | 0 };
  });
}

// =============================================================================================
// Nombres
// =============================================================================================

const plural = (s: string) => (/[aeiouáéíóú]$/.test(s) ? s + "s" : s + "es");

/** Concuerda un adjetivo [masc, fem] con el género y número dados. */
function agree(adj: readonly [string, string], g: string): string {
  const base = g === "f" || g === "fp" ? adj[1] : adj[0];
  return g === "mp" || g === "fp" ? plural(base) : base;
}

class Namer {
  private used = new Set<string>();
  constructor(readonly r: Rng) {}

  private pick<T>(list: readonly T[]): T {
    return list[this.r.int(list.length)];
  }

  /** Raíz inventada de 2 sílabas ("Durmar", "Velthal"). */
  root(): string {
    const s = this.pick(RAIZ.inicio) + this.pick(RAIZ.medio) + this.pick(RAIZ.final);
    return s.length < 4 ? s + this.pick(RAIZ.medio) + "n" : s;
  }

  private unique(make: () => string): string {
    let s = make();
    for (let k = 0; k < 12 && this.used.has(s); k++) s = make();
    if (this.used.has(s)) s = `${s} ${this.root()}`;
    this.used.add(s);
    return s;
  }

  /** Nombre de un lugar: "{Tipo} {Adj}", "{Tipo} de {Raíz}" o "{Tipo} de {cosa}". */
  place(types: readonly Sustantivo[], things: readonly string[]): string {
    return this.unique(() => {
      const t = this.pick(types);
      const k = this.r.int(3);
      if (k === 0) return `${t.n} ${agree(this.pick(ADJETIVOS), t.g)}`;
      if (k === 1) return `${t.n} de ${this.root()}`;
      return `${t.n} de ${this.pick(things)}`.replace(" de el ", " del ");
    });
  }

  /** Apellido de clan de una palabra ("Peñahonda"); evita los de la expedición y los ya usados. */
  clan(): string {
    return this.unique(() => {
      const a = this.pick(CLAN_PRIMERA);
      let b = this.pick(CLAN_SEGUNDA);
      if (b.startsWith("r")) b = "r" + b; // "Peña" + "roja" = "Peñarroja"
      return a + b;
    });
  }

  /** Nombre de espíritu (mismas sílabas que la tradición de la colonia). */
  spirit(): string {
    const syl = (last: boolean) =>
      this.pick(SILABAS.inicio) + this.pick(SILABAS.vocal) + (last || this.r.int(2) ? this.pick(SILABAS.final) : "");
    let s = "";
    for (let k = 0; k < 2; k++) s += syl(k === 1);
    s = s.charAt(0).toUpperCase() + s.slice(1);
    return s.length < 4 ? s + "rn" : s;
  }
}

function buildRegions(W: World, names: Namer): void {
  const { w, h } = W;
  const n = w * h;
  const isLand = (i: number) => W.water[i] === Water.Tierra || W.water[i] === Water.Rio;
  const comps: { cells: number[]; key: number; water: number }[] = [];
  const comp = new Int32Array(n).fill(-1);
  // Componentes: tierra del mismo bioma, o agua del mismo tipo (4 vecinos).
  for (let s = 0; s < n; s++) {
    if (comp[s] >= 0) continue;
    const land = isLand(s);
    const key = land ? W.biome[s] : W.water[s];
    const id = comps.length;
    const cells = [s];
    comp[s] = id;
    for (let q = 0; q < cells.length; q++) {
      const c = cells[q];
      const cx = c % w;
      const cy = (c / w) | 0;
      for (let k = 0; k < 8; k += 2) {
        const nx = cx + N4[k];
        const ny = cy + N4[k + 1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (comp[j] >= 0 || isLand(j) !== land) continue;
        if ((land ? W.biome[j] : W.water[j]) !== key) continue;
        comp[j] = id;
        cells.push(j);
      }
    }
    comps.push({ cells, key, water: land ? Water.Tierra : W.water[s] });
  }
  // Las regiones de tierra de 1 o 2 celdas se suman a la vecina de tierra más grande.
  const target = comps.map((_, i) => i);
  for (let id = 0; id < comps.length; id++) {
    const c = comps[id];
    if (c.water !== Water.Tierra || c.cells.length > 2) continue;
    let best = -1;
    for (const cell of c.cells) {
      const cx = cell % w;
      const cy = (cell / w) | 0;
      for (let k = 0; k < 8; k += 2) {
        const nx = cx + N4[k];
        const ny = cy + N4[k + 1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const o = comp[ny * w + nx];
        if (o === id || comps[o].water !== Water.Tierra || comps[o].cells.length <= 2) continue;
        if (best < 0 || comps[o].cells.length > comps[best].cells.length) best = o;
      }
    }
    if (best >= 0) target[id] = best;
  }
  const finalId = new Int32Array(comps.length).fill(-1);
  for (let id = 0; id < comps.length; id++) {
    if (target[id] !== id) continue;
    const c = comps[id];
    const rid = W.regions.length;
    finalId[id] = rid;
    const isWater = c.water !== Water.Tierra;
    let kind: Region["kind"];
    if (!isWater) kind = c.key === Biome.Montaña ? "montaña" : "region";
    else kind = c.water === Water.Lago || c.cells.length < 8 ? "lago" : "mar";
    W.regions.push({ id: rid, name: "", kind, biome: isWater ? -1 : c.key, size: 0, x: 0, y: 0 });
  }
  for (let i = 0; i < n; i++) {
    const rid = finalId[target[comp[i]]];
    W.region[i] = rid;
    W.regions[rid].size++;
  }
  // Etiqueta: la celda de la región más cercana a su centro.
  const sx = new Float64Array(W.regions.length);
  const sy = new Float64Array(W.regions.length);
  for (let i = 0; i < n; i++) {
    sx[W.region[i]] += i % w;
    sy[W.region[i]] += (i / w) | 0;
  }
  const bestD = new Int32Array(W.regions.length).fill(0x7fffffff);
  for (let i = 0; i < n; i++) {
    const rg = W.regions[W.region[i]];
    const cx = Math.floor(sx[rg.id] / rg.size);
    const cy = Math.floor(sy[rg.id] / rg.size);
    const x = i % w;
    const y = (i / w) | 0;
    const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
    if (d < bestD[rg.id]) {
      bestD[rg.id] = d;
      rg.x = x;
      rg.y = y;
    }
  }
  for (const rg of W.regions) {
    if (rg.kind === "mar") rg.name = names.place(TIPO_MAR, COSAS_AGUA);
    else if (rg.kind === "lago") rg.name = names.place(TIPO_LAGO, COSAS_AGUA);
    else rg.name = names.place(TIPO_REGION[rg.biome], COSAS[rg.biome]);
  }
}

function nameRivers(W: World, names: Namer): void {
  // Solo los ríos de 3 celdas o más llevan nombre; los demás son arroyos sin nombre.
  for (const rv of W.rivers) if (rv.size >= 3) rv.name = names.place(rv.size >= 6 ? [TIPO_RIO[0]] : TIPO_RIO, COSAS_AGUA);
}

/** Cuántos clanes según el tamaño del mundo (10 en 40 × 56). */
function clanCount(W: World): number {
  return clamp(Math.floor((W.w * W.h) / 220), 4, 40);
}

function placeClans(W: World, names: Namer, r: Rng): void {
  const { w, h } = W;
  const cand: { i: number; s: number }[] = [];
  for (let i = 0; i < w * h; i++) {
    if (W.water[i] === Water.Mar || W.water[i] === Water.Lago) continue;
    if (W.life[i] < 30 || W.biome[i] === Biome.Montaña) continue;
    cand.push({ i, s: W.life[i] + (W.river[i] >= 0 ? 15 : 0) + r.int(40) });
  }
  cand.sort((a, b) => b.s - a.s || a.i - b.i);
  const want = clanCount(W);
  const tilt: Record<number, [number, number][]> = {
    [Biome.Bosque]: [[V.naturaleza, 20]],
    [Biome.Pradera]: [[V.familia, 12], [V.paz, 10]],
    [Biome.Tundra]: [[V.tradicion, 20], [V.trabajo, 8]],
    [Biome.Desierto]: [[V.fe, 20], [V.paz, -10]],
    [Biome.Pantano]: [[V.fe, 10], [V.saber, -10]],
    [Biome.Montaña]: [[V.trabajo, 15], [V.artesania, 15]],
    [Biome.Selva]: [[V.naturaleza, 15], [V.paz, -8]],
  };
  for (let minD = 7; minD >= 4 && W.clans.length < want; minD--)
    for (const c of cand) {
      if (W.clans.length >= want) break;
      const x = c.i % w;
      const y = (c.i / w) | 0;
      if (W.clans.some((k) => Math.max(Math.abs(k.x - x), Math.abs(k.y - y)) < minD)) continue;
      const values: number[] = [];
      for (let v = 0; v < NUM_VALUES; v++) values.push(r.int(41) - 20);
      for (const [v, d] of tilt[W.biome[c.i]] ?? []) values[v] = clamp(values[v] + d, -50, 50);
      const own = r.int(NUM_VALUES);
      values[own] = clamp(values[own] + (r.int(2) ? 25 : -25), -50, 50);
      const sph = ESFERAS_DEF[r.int(ESFERAS_BASE)]; // MD7: las de las eras no tienen clanes de antes
      const spirit = { name: W.naming >= 1 ? "" : names.spirit(), epithet: `${sph.epiteto[r.int(sph.epiteto.length)]} ${sph.epitetoFin[r.int(sph.epitetoFin.length)]}` };
      const life = W.life[c.i];
      const adults = 30 + (life >> 1) + r.int(40);
      W.clans.push({
        id: W.clans.length,
        name: W.naming >= 1 ? "" : names.clan(),
        x,
        y,
        values,
        spirit,
        warlike: values[V.paz] <= -15,
        pop: [Math.floor((adults * 35) / 100), adults, Math.floor((adults * 15) / 100)],
        capacity: 60 + life * 3 + (W.river[c.i] >= 0 ? 60 : 0),
        lang: 0,
      });
    }
}

/**
 * Familias de lenguas (fase 6): NUM_FAMILIAS clanes al azar son las cunas y cada clan habla una lengua de la familia
 * de la cuna más cercana (los vecinos se entienden a medias; los lejanos, nada). Flujo propio: no cambia lo demás.
 */
function clanLanguages(W: World): void {
  const n = W.clans.length;
  if (n === 0) return;
  const r = new Rng(W.seed, "mundo:lenguas");
  const ids = W.clans.map((c) => c.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = r.int(i + 1);
    const t = ids[i];
    ids[i] = ids[j];
    ids[j] = t;
  }
  const cradles = ids.slice(0, Math.min(NUM_FAMILIAS, n)).map((id) => W.clans[id]);
  for (const c of W.clans) {
    let best = 0;
    let bestD = Infinity;
    cradles.forEach((k, f) => {
      const d = (k.x - c.x) * (k.x - c.x) + (k.y - c.y) * (k.y - c.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    });
    c.lang = best;
  }
}

/** Clanes y espíritus con nombre en su propia lengua (World.naming 1 o 2: el generador de lenguas). Sin repetir en el mundo. */
function nameClansInTheirTongue(W: World): void {
  const lenguas = new Lenguas(W.seed, (c) => W.clans[c - 1]?.lang, W.naming >= 2 ? 2 : 1);
  const r = new Rng(W.seed, "mundo:nombres-lengua");
  for (const c of W.clans) {
    c.name = lenguas.fresh(c.id + 1, "clan", r.nextU32()).word;
    c.spirit.name = lenguas.fresh(c.id + 1, "espiritu", r.nextU32()).word;
  }
}
