/**
 * Las Grandes en la historia (fase 8e, tramo C3; diseño en docs/diseno.md, "Criaturas fantásticas", "Bestias generadas
 * por semilla: las Grandes"; decisión en docs/decisiones.md, "Fase 8e, tramo C3"). Puro: semilla + mundo + historia →
 * `GrandeDef[]`. Nada de esto corre en la partida ni tiene estado: la partida (C4) lo lee una vez.
 *
 *  - Historia v2 (`HISTORIA_GEN_VERSION` 2): las Grandes viven dentro de la simulación de la historia (gen.ts llama a
 *    `BestiasHistoria.anio` cada año): llegan, se llevan gente con nombre, hacen caer lugares (causa "bestia", resto
 *    "garras"), duermen, son heridas y a veces mueren. Quedan en `HistoriaPrevia.bestias` y sus sucesos llevan `g`.
 *  - Historia v1 (partidas guardadas antes de la 8e): sus Grandes salen aparte, por semilla (flujo "historia:bestias"),
 *    sin sucesos ni lugares caídos: solo rumor ("se dice que"). La historia v1 no cambia en nada.
 *
 * Cómo se arma una (todo por semilla): cuerpo × piel × arma × guarida × apetito × lo que la aleja × tamaño × leyenda.
 * Las piezas que no tienen sentido juntas no salen (una anfibia vive en el agua; una cavadora, bajo tierra; una alada no
 * cava), así cada una es una pregunta y no "más vida y más daño". Textos en src/content/grandes.ts.
 * Magia y dioses: una de cada diez o así es "obra" o "sierva" del espíritu de un clan vivo del mundo (`dios` = id del
 * clan cuyo espíritu es, `W.clans[dios].spirit`), con un don del catálogo `DONES` de su esfera.
 */
import { Rng } from "../rng";
import { Biome, Geology } from "../world/site";
import { Water, type World } from "../world/gen";
import { Lenguas } from "../idioma/lengua";
import { ESFERAS_DEF } from "../../content/tradicion";
import { DONES } from "../../content/magia";
import type { Esfera } from "../../content/types";
import {
  ALEJA_TEXTO,
  APETITO_TEXTO,
  CUERPO_DEF,
  DICEN,
  DUERME,
  EPITETO_ARMA,
  EPITETO_CUERPO,
  EPITETO_HERIDA,
  EPITETO_OBRA,
  EPITETO_PIEL,
  EPITETO_SIERVA,
  EPITETO_TUMBO,
  GUARIDA_TEXTO,
  HERIDA,
  LLEGA,
  LLEGA_OBRA,
  LLEGA_SIERVA,
  MATA,
  MATA_GENTE,
  MUERE_MANOS,
  MUERE_VIEJA,
  OTRA_HERIDA,
  RUMOR_APARTE,
  TUMBA,
  descripcionGrande,
} from "../../content/grandes";
import {
  ALEJAS_GRANDE,
  CUERPOS,
  FLUJO_HISTORIA_BESTIAS,
  GRANDES_CERCA_CELDAS,
  GRANDES_CERCA_MAX,
  GRANDES_POR_MUNDO,
  PIELES,
  type Apetito,
  type AlejaGrande,
  type Arma,
  type BestiaPrevia,
  type Cuerpo,
  type GrandeDef,
  type Guarida,
  type HeridaVieja,
  type NombreGrande,
  type OrigenGrande,
  type Piel,
  type Tamano,
} from "./api";
import type { HistoriaPrevia, Largo, SucesoK, SucesoPrevio, TipoSitio } from "../historia/api";

const cheb = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const pick = <T>(r: Rng, l: readonly T[]): T => l[r.int(l.length)];

/** Una Grande planeada (lo que sale de la semilla antes de la leyenda). */
export interface PlanGrande {
  cuerpo: Cuerpo;
  piel: Piel;
  arma: Arma;
  guarida: Guarida;
  apetito: Apetito[];
  aleja: AlejaGrande;
  tamano: Tamano;
  x: number;
  y: number;
  /** Sitio de la historia donde vive (ruina tomada o santuario que guarda); −1 si no. */
  sitio: number;
  origen: OrigenGrande;
  /** Clan del mundo cuyo espíritu es su dios (obra o sierva). */
  dios?: number;
  don?: string;
}

/** Lo que el armado necesita saber de los lugares de la historia (de gen.ts o de HistoriaPrevia.sitios). */
export interface SitioParaGrande {
  x: number;
  y: number;
  tipo: TipoSitio;
  cae: number | null;
  /** Clan del mundo del pueblo dueño (−1 si su pueblo no es un clan). */
  clan: number;
  cuna: boolean;
}

/** Cuántas Grandes tiene un mundo: 4 a 10, más con salvajismo y con historia larga. */
export function cuantasGrandes(W: World, largo: Largo, r: Rng): number {
  let s = 0;
  let n = 0;
  for (let i = 0; i < W.w * W.h; i++)
    if (W.water[i] !== Water.Mar) {
      s += W.savagery[i];
      n++;
    }
  const sav = n ? s / n : 50;
  const extra = (largo === "larga" ? 2 : largo === "corta" ? -1 : 0) + (sav >= 55 ? 1 : 0) + (sav >= 65 ? 1 : 0);
  return Math.max(GRANDES_POR_MUNDO[0], Math.min(GRANDES_POR_MUNDO[1], 4 + r.int(4) + extra));
}

/** Esfera del espíritu de un clan (sale de su epíteto, que se armó con la esfera en world/gen.ts). */
export function esferaDeClan(W: World, clan: number): Esfera | null {
  const ep = W.clans[clan]?.spirit.epithet ?? "";
  for (const e of ESFERAS_DEF) if (e.epiteto.some((a) => ep.startsWith(a + " ")) && e.epitetoFin.some((b) => ep.endsWith(" " + b))) return e.id as Esfera;
  return null;
}

/** Guaridas que admite una piel (la anfibia en el agua, la cavadora bajo tierra). */
function guaridasDePiel(p: Piel): readonly Guarida[] | null {
  if (p === "anfibia") return ["charca"];
  if (p === "cavadora") return ["caverna", "grieta"];
  if (p === "trepadora") return ["risco", "ruina", "bosque_viejo", "caverna"];
  return null;
}

/** ¿La celda sirve de guarida de esa clase? */
function celdaSirve(W: World, g: Guarida, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= W.w || y >= W.h) return false;
  const i = y * W.w + x;
  const wt = W.water[i];
  if (wt === Water.Mar || wt === Water.Lago) return false;
  const b = W.biome[i];
  switch (g) {
    case "charca": {
      if (b === Biome.Pantano || wt === Water.Rio) return true;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < W.w && ny < W.h && W.water[ny * W.w + nx] === Water.Lago) return true;
        }
      return false;
    }
    case "risco":
      return b === Biome.Montaña || W.elevation[i] >= 70;
    case "caverna":
      return W.caverns[i] >= 1;
    case "grieta":
      return W.geology[i] === Geology.Ignea && W.caverns[i] >= 1;
    case "bosque_viejo":
      return (b === Biome.Bosque || b === Biome.Selva) && W.life[i] >= 35;
    case "ruina":
      return true;
  }
}

/** Como mucho GRANDES_CERCA_MAX guaridas a GRANDES_CERCA_CELDAS o menos de cualquier lugar donde se pueda fundar. */
function cabeGuarida(W: World, x: number, y: number, otras: readonly { x: number; y: number }[]): boolean {
  if (otras.some((o) => o.x === x && o.y === y)) return false;
  const R = GRANDES_CERCA_CELDAS;
  const cerca = otras.filter((o) => cheb(o.x, o.y, x, y) <= 2 * R);
  if (cerca.length < GRANDES_CERCA_MAX) return true;
  for (let py = Math.max(0, y - R); py <= Math.min(W.h - 1, y + R); py++)
    for (let px = Math.max(0, x - R); px <= Math.min(W.w - 1, x + R); px++) {
      let n = 1;
      for (const o of cerca) if (cheb(o.x, o.y, px, py) <= R) n++;
      if (n > GRANDES_CERCA_MAX) return false;
    }
  return true;
}

/** Apetitos según la guarida y la piel: siempre algo que la colonia hace y puede dejar de hacer. */
function apetitosDe(r: Rng, g: Guarida, p: Piel): Apetito[] {
  const base: Readonly<Record<Guarida, readonly Apetito[]>> = {
    charca: ["agua_desviada"],
    caverna: ["ruido_cantera", "luz_oscuro", "metal_fundido"],
    grieta: ["metal_fundido", "ruido_cantera", "humo"],
    risco: ["ganado", "humo", "ruido_cantera"],
    bosque_viejo: ["humo", "ganado", "olor_despensa"],
    ruina: ["olor_despensa", "ganado", "luz_oscuro"],
  };
  const out: Apetito[] = [pick(r, base[g])];
  if (p === "olfato_sangre") out.push("sangre");
  else if (p === "luz_propia" && !out.includes("luz_oscuro") && r.int(2)) out.push("luz_oscuro");
  else if (r.int(3) === 0) {
    const otro = pick(r, ["ganado", "olor_despensa", "humo", "ruido_cantera", "metal_fundido"] as const);
    if (!out.includes(otro)) out.push(otro);
  }
  return out;
}

export interface ContextoArmado {
  W: World;
  /** Lugares de la historia por id (vivos y caídos). */
  sitios: readonly SitioParaGrande[];
  /** Guaridas ya puestas. */
  guaridas: readonly { x: number; y: number }[];
  /** Se puede tomar un lugar vivo como ruina (solo la historia v2: la bestia lo hace caer). */
  conRuina: boolean;
  /** Clanes del mundo que ya existen (para obra y sierva). */
  clanes: readonly number[];
}

/**
 * Arma una Grande por semilla. Elige el cuerpo, una piel que le vaya, una guarida que admitan los dos y que exista en
 * el mundo, el arma de su cuerpo, el tamaño (colosal solo de lo hondo), sus apetitos, lo que la aleja y, a veces, su
 * dios. Devuelve null si no encontró dónde ponerla (el mundo ya está lleno de guaridas).
 */
export function armarGrande(r: Rng, ctx: ContextoArmado): PlanGrande | null {
  const { W } = ctx;
  for (let intento = 0; intento < 12; intento++) {
    const cuerpo = pick(r, CUERPOS);
    const cd = CUERPO_DEF[cuerpo];
    const pieles = PIELES.filter((p) => !cd.sinPiel.includes(p));
    const piel = pick(r, pieles);
    const porPiel = guaridasDePiel(piel);
    let guaridas = cd.guaridas.filter((g) => !porPiel || porPiel.includes(g));
    if (!ctx.conRuina) guaridas = guaridas.filter((g) => g !== "ruina");
    if (!guaridas.length) continue;
    // Obra o sierva de un dios (lo desquiciado: dioses reales). La sierva guarda un santuario si lo hay.
    let origen: OrigenGrande = "natural";
    let dios: number | undefined;
    const tiro = r.int(100);
    const santuarios = ctx.sitios.map((s, id) => ({ s, id })).filter(({ s }) => s.tipo === "santuario" && s.clan >= 0);
    if (tiro < 9 && santuarios.length && guaridas.includes("ruina")) origen = "sierva";
    else if (tiro >= 92 && ctx.clanes.length) origen = "obra";
    let guarida = pick(r, guaridas);
    let x = -1, y = -1, sitio = -1;
    if (origen === "sierva") {
      const sa = pick(r, santuarios);
      if (cabeGuarida(W, sa.s.x, sa.s.y, ctx.guaridas)) {
        guarida = "ruina";
        x = sa.s.x;
        y = sa.s.y;
        sitio = sa.id;
        dios = sa.s.clan;
      } else origen = "natural";
    }
    if (origen === "obra") dios = pick(r, ctx.clanes);
    if (x < 0 && guarida === "ruina") {
      // Una ruina que tomará: un lugar vivo que no sea cuna (la v2 lo hace caer y se muda a él).
      const vivos = ctx.sitios.map((s, id) => ({ s, id })).filter(({ s }) => s.cae === null && !s.cuna && cabeGuarida(W, s.x, s.y, ctx.guaridas));
      if (!vivos.length) continue;
      const v = pick(r, vivos);
      x = v.s.x;
      y = v.s.y;
    }
    if (x < 0) {
      // La mejor de unas celdas al azar que sirven: salvaje y con gente a pocos días (donde la leyenda pasa).
      let best = -1, bs = -1;
      for (let t = 0; t < 48; t++) {
        const cx = r.int(W.w), cy = r.int(W.h);
        if (!celdaSirve(W, guarida, cx, cy) || !cabeGuarida(W, cx, cy, ctx.guaridas)) continue;
        const gente = ctx.sitios.some((s) => s.cae === null && cheb(s.x, s.y, cx, cy) <= 6 && cheb(s.x, s.y, cx, cy) >= 1);
        const sc = W.savagery[cy * W.w + cx] + (gente ? 60 : 0) + r.int(30);
        if (sc > bs) (bs = sc), (best = cy * W.w + cx);
      }
      if (best < 0) continue;
      x = best % W.w;
      y = (best / W.w) | 0;
    }
    const arma = pick(r, cd.armas);
    const hondo = guarida === "grieta" || guarida === "caverna";
    const t = r.int(100);
    const tamano: Tamano = hondo && t < (guarida === "grieta" ? 30 : 12) ? "colosal" : t < 45 ? "enorme" : "grande";
    const apetito = apetitosDe(r, guarida, piel);
    if (origen === "sierva" && !apetito.includes("profanar_santuario")) apetito.push("profanar_santuario");
    const aleja: AlejaGrande = piel === "con_crias" || piel === "vieja" ? (r.int(2) ? "muda" : pick(r, ALEJAS_GRANDE)) : pick(r, ALEJAS_GRANDE);
    const plan: PlanGrande = { cuerpo, piel, arma, guarida, apetito, aleja, tamano, x, y, sitio, origen };
    if (dios !== undefined) {
      plan.dios = dios;
      const esf = esferaDeClan(W, dios);
      if (esf) plan.don = DONES[esf].id;
    }
    return plan;
  }
  return null;
}

// ─── Nombres ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Nombre en la lengua de una cultura (gramática "bestia") y su traducción ("la del Hambre de Piedra"). */
export function nombreBestia(lenguas: Lenguas, cultura: number, seed: number, usados: Set<string>, rn: Rng): { nombre: string; glosa: string } {
  let n = lenguas.name(cultura, "bestia", seed);
  for (let k = 0; k < 16 && usados.has(n.word.toLowerCase()); k++) n = lenguas.name(cultura, "bestia", rn.nextU32());
  usados.add(n.word.toLowerCase());
  const es = n.spanish ?? n.gloss;
  return { nombre: n.word, glosa: /^de(l)? /.test(es) ? `la ${es}` : es };
}

/** Epíteto en castellano, del cuerpo, el arma, la piel y la leyenda. Sin repetir dentro del mundo. */
export function epitetoDe(
  r: Rng,
  p: Pick<PlanGrande, "cuerpo" | "piel" | "arma" | "origen">,
  leyenda: { tumbo?: string; quien?: string; dios?: string },
  usados: Set<string>,
): string {
  for (let k = 0; k < 8; k++) {
    const t = r.int(100);
    let e: string;
    if (leyenda.tumbo && t < 45) e = pick(r, EPITETO_TUMBO).replace("{sitio}", leyenda.tumbo);
    else if (leyenda.dios && p.origen === "sierva" && t < 60) e = pick(r, EPITETO_SIERVA).replace("{dios}", leyenda.dios);
    else if (leyenda.dios && p.origen === "obra" && t < 60) e = pick(r, EPITETO_OBRA).replace("{dios}", leyenda.dios);
    else if (leyenda.quien && t < 62) e = pick(r, EPITETO_HERIDA).replace("{quien}", leyenda.quien);
    else {
      const u = r.int(10);
      const porPiel = EPITETO_PIEL[p.piel];
      e = porPiel && u < 4 ? pick(r, porPiel) : u < 7 ? pick(r, EPITETO_ARMA[p.arma]) : pick(r, EPITETO_CUERPO[p.cuerpo]);
    }
    if (!usados.has(e) || k === 7) {
      usados.add(e);
      return e;
    }
  }
  return "la sin nombre";
}

/** Una herida vieja con su lado (la leyenda dice dónde le duele: "entrar por la izquierda"). */
export function heridaDe(r: Rng, cuerpo: Cuerpo, por: number, anio: number): HeridaVieja {
  const h = pick(r, CUERPO_DEF[cuerpo].heridas);
  const izq = r.int(2) === 0;
  const lado = izq ? "izquierda" : "derecha";
  const palabra = h.g === "m" ? (izq ? "izquierdo" : "derecho") : lado;
  return { texto: h.texto.replace("{lado}", palabra), lado, por, anio };
}

// ─── Historia v2: las Grandes dentro de la simulación ────────────────────────────────────────────────────────────

/** Lo que gen.ts le presta a las bestias (sus listas internas, sin copiarlas). */
export interface HistoriaEnCurso {
  W: World;
  t0: number;
  anios: number;
  largo: Largo;
  sitios: readonly { pueblo: number; x: number; y: number; tipo: TipoSitio; cae: number | null; pop: number; cuna: boolean }[];
  pueblos: readonly { cae: number | null; nace: number; clan: number }[];
  /** Agrega un suceso y devuelve su id. */
  ev(anio: number, k: SucesoK, a: number, x: number, y: number, i: 1 | 2 | 3, o?: Partial<SucesoPrevio>): number;
  /** Hace caer un lugar por la bestia g. */
  caer(si: number, anio: number, g: number): void;
  /** Una figura nueva del pueblo (héroe o víctima) y su año de muerte. */
  figura(pueblo: number, papel: "heroe" | "jefe", anio: number, muere: number): number;
  /** Epíteto de una figura (se arma al nombrar: "quien hirió a {bestia}"). */
  epitetoFigura(f: number, ep: string): void;
}

/** Una Grande mientras corre la historia. */
export interface Viva extends PlanGrande {
  nace: number;
  muere: number | null;
  /** Hasta qué año duerme o se esconde herida. */
  hasta: number;
  dormida: boolean;
  heridas: number;
  herida?: HeridaVieja;
  /** Pueblos que la sufrieron, en orden (el primero la nombra). */
  sufrieron: number[];
  /** Lugares que hizo caer (ids de sitio). */
  tumbo: number[];
}

/** Prefijo del epíteto de figura que se completa al nombrar ("quien hirió a " + nombre de la bestia g). */
export const EP_HIRIO = "\u0000hirio:";
export const EP_MATO = "\u0000mato:";

/**
 * Las Grandes en la simulación de la historia v2. Azar propio ("historia:bestias"), así que lo demás de la historia
 * solo cambia por lo que ellas hacen (un lugar que cae, gente que falta).
 */
export class BestiasHistoria {
  readonly r: Rng;
  readonly lista: Viva[] = [];
  private llegadas: number[];

  constructor(readonly h: HistoriaEnCurso) {
    this.r = new Rng(h.W.seed >>> 0, FLUJO_HISTORIA_BESTIAS);
    const n = cuantasGrandes(h.W, h.largo, this.r);
    // Llegan repartidas a lo largo de la historia; la última, al menos 15 años antes de la fundación.
    this.llegadas = [];
    for (let k = 0; k < n; k++) {
      const desde = h.t0 + Math.floor((h.anios * k) / (n + 1));
      this.llegadas.push(Math.min(-15, desde + this.r.int(Math.max(1, Math.floor(h.anios / (n + 1))))));
    }
    this.llegadas.sort((a, b) => a - b);
  }

  private vivas(): number {
    return this.lista.filter((b) => b.muere === null).length;
  }

  /** Un año de la historia. */
  anio(anio: number): void {
    const { h, r } = this;
    while (this.llegadas.length && this.llegadas[0] <= anio) {
      this.llegadas.shift();
      this.llegar(anio);
    }
    for (let g = 0; g < this.lista.length; g++) {
      const b = this.lista[g];
      if (b.muere !== null || anio < b.hasta) continue;
      b.dormida = false;
      // De vieja: una vieja que ya vivió siglos puede apagarse (nunca baja de 4 Grandes vivas).
      if (b.piel === "vieja" && anio - b.nace > 250 && r.int(1000) < 6 && this.vivas() > GRANDES_POR_MUNDO[0]) {
        b.muere = anio;
        h.ev(anio, "bestia_muere", this.puebloCerca(b), b.x, b.y, 3, { g });
        continue;
      }
      if (r.int(1000) >= (b.piel === "dormidora" ? 11 : 17)) continue;
      // Sale a lo que la atrae: un lugar vivo de su tierra (6 celdas), el más grande primero.
      const blancos = h.sitios
        .map((s, id) => ({ s, id }))
        .filter(({ s }) => s.cae === null && cheb(s.x, s.y, b.x, b.y) <= 6 && h.pueblos[s.pueblo].cae === null)
        .sort((a, c) => c.s.pop - a.s.pop || a.id - c.id);
      if (!blancos.length) continue;
      const { s, id: si } = blancos[r.int(Math.min(2, blancos.length))];
      this.atacar(g, b, si, s.pueblo, anio);
    }
  }

  private puebloCerca(b: { x: number; y: number }): number {
    let best = 0, bd = 1e9;
    this.h.sitios.forEach((s, id) => {
      const d = cheb(s.x, s.y, b.x, b.y) * 2 + (s.cae === null ? 0 : 1);
      if (d < bd) (bd = d), (best = id);
    });
    return this.h.sitios[best]?.pueblo ?? 0;
  }

  private llegar(anio: number): void {
    const { h, r } = this;
    const sitios: SitioParaGrande[] = h.sitios.map((s) => ({ x: s.x, y: s.y, tipo: s.tipo, cae: s.cae, clan: h.pueblos[s.pueblo]?.clan ?? -1, cuna: s.cuna }));
    const clanes = [...new Set(h.pueblos.filter((p) => p.cae === null && p.clan >= 0 && p.nace <= anio).map((p) => p.clan))].sort((a, b) => a - b);
    const plan = armarGrande(r, { W: h.W, sitios, guaridas: this.lista, conRuina: true, clanes });
    if (!plan) return;
    const b: Viva = { ...plan, nace: anio, muere: null, hasta: anio, dormida: false, heridas: 0, sufrieron: [], tumbo: [] };
    // La dormidora llega y se duerme enseguida: la escalera de la partida empieza por "despertó".
    if (plan.piel === "dormidora" && r.int(2)) (b.hasta = anio + 30 + r.int(120)), (b.dormida = true);
    const g = this.lista.length;
    this.lista.push(b);
    h.ev(anio, "bestia_llega", this.puebloCerca(b), b.x, b.y, 2, { g, ...(b.sitio >= 0 ? { s: b.sitio } : {}) });
    if (b.dormida) h.ev(anio, "bestia_duerme", this.puebloCerca(b), b.x, b.y, 1, { g });
  }

  private atacar(g: number, b: Viva, si: number, pueblo: number, anio: number): void {
    const { h, r } = this;
    const s = h.sitios[si];
    if (!b.sufrieron.includes(pueblo)) b.sufrieron.push(pueblo);
    const fuerza = b.tamano === "colosal" ? 3 : b.tamano === "enorme" ? 2 : 1;
    // Alguien le planta cara: más en una fortaleza; con suerte, la hiere (y la leyenda sabe dónde).
    const planta = r.int(100) < (s.tipo === "fortaleza" ? 40 : 22) - fuerza * 3;
    if (planta) {
      const f = h.figura(pueblo, "heroe", anio, Math.min(-1, anio + 5 + r.int(40)));
      b.heridas++;
      if (!b.herida) b.herida = heridaDe(r, b.cuerpo, f, anio);
      h.epitetoFigura(f, EP_HIRIO + g);
      if (b.heridas >= 3 && r.int(2) === 0 && this.vivas() > GRANDES_POR_MUNDO[0]) {
        b.muere = anio;
        h.epitetoFigura(f, EP_MATO + g);
        h.ev(anio, "bestia_muere", pueblo, b.x, b.y, 3, { g, f });
        return;
      }
      h.ev(anio, "bestia_herida", pueblo, s.x, s.y, 2, { g, f, s: si });
      b.hasta = anio + 5 + r.int(20);
      return;
    }
    // Se lleva gente: a veces a alguien con nombre (un héroe que salió a buscarla, o quien mandaba).
    if (r.int(100) < 45) {
      const f = h.figura(pueblo, r.int(3) === 0 ? "jefe" : "heroe", anio, anio);
      h.ev(anio, "bestia_mata", pueblo, s.x, s.y, 2, { g, f, s: si });
    } else h.ev(anio, "bestia_mata", pueblo, s.x, s.y, b.sufrieron.length === 1 && b.tumbo.length === 0 ? 2 : 1, { g, s: si });
    const sm = h.sitios[si] as { pop: number };
    sm.pop = Math.max(0, sm.pop - Math.floor(sm.pop / (4 - Math.min(2, fuerza - 1))));
    // Hace caer el lugar (nunca una cuna): más los chicos, más con el tamaño.
    if (!s.cuna && r.int(100) < (s.pop < 25 ? 45 : 6 + fuerza * 7)) {
      h.caer(si, anio, g);
      b.tumbo.push(si);
      if (b.guarida === "ruina" && b.sitio < 0) {
        b.x = s.x;
        b.y = s.y;
        b.sitio = si;
      }
    }
    // Después duerme (la dormidora, casi siempre y por mucho tiempo).
    const duerme = b.piel === "dormidora" ? r.int(100) < 75 : r.int(100) < 40;
    if (duerme) {
      b.dormida = true;
      b.hasta = anio + (b.piel === "dormidora" ? 60 + r.int(160) : 20 + r.int(90));
      h.ev(anio, "bestia_duerme", this.puebloCerca(b), b.x, b.y, 1, { g });
    } else b.hasta = anio + 2 + r.int(6);
  }

  /**
   * Cierra la lista al final de la historia: la que debía tomar una ruina y no hizo caer ninguna se muda a la ruina
   * más cercana (o baja a la caverna), y queda cuántos años le faltan dormida al fundar. Los nombres los pone `nombrar`.
   */
  cerrar(): Viva[] {
    const { h } = this;
    for (const b of this.lista) {
      if (b.guarida !== "ruina" || b.sitio >= 0) continue;
      let best = -1, bd = 7;
      h.sitios.forEach((s, id) => {
        const d = cheb(s.x, s.y, b.x, b.y);
        if (s.cae !== null && d < bd && !this.lista.some((o) => o !== b && o.sitio === id)) (bd = d), (best = id);
      });
      if (best >= 0) {
        b.sitio = best;
        b.x = h.sitios[best].x;
        b.y = h.sitios[best].y;
      } else b.guarida = CUERPO_DEF[b.cuerpo].guaridas.find((g) => g !== "ruina" && (g !== "charca" || b.piel === "anfibia")) ?? "caverna";
    }
    return this.lista;
  }
}

/**
 * Pone nombre y epíteto a las Grandes de la historia v2 (después de todo lo demás, con su propio azar: no cambia ningún
 * otro nombre) y arma `HistoriaPrevia.bestias`.
 */
export function nombrarBestias(
  W: World,
  lista: Viva[],
  lenguas: Lenguas,
  usados: Set<string>,
  culturaDe: (pueblo: number) => number,
  nombreSitio: (si: number) => string,
  pueblosCerca: (b: { x: number; y: number }) => number,
  figuraNombre: (f: number) => string,
): BestiaPrevia[] {
  const rn = new Rng(W.seed >>> 0, FLUJO_HISTORIA_BESTIAS + ":nombres");
  const eps = new Set<string>();
  return lista.map((b, id) => {
    const quienes = b.sufrieron.length ? b.sufrieron : [pueblosCerca(b)];
    const culturas = new Set<number>();
    const nombres: NombreGrande[] = [];
    for (const p of quienes) {
      const c = culturaDe(p);
      if (culturas.has(c) || nombres.length >= 3) continue;
      culturas.add(c);
      const n = nombreBestia(lenguas, c, rn.nextU32(), usados, rn);
      nombres.push({ pueblo: p, nombre: n.nombre, glosa: n.glosa });
    }
    const dios = b.dios !== undefined ? W.clans[b.dios]?.spirit.name : undefined;
    const epiteto = epitetoDe(
      rn,
      b,
      { tumbo: b.tumbo.length ? nombreSitio(b.tumbo[0]) : undefined, quien: b.herida && b.herida.por >= 0 ? figuraNombre(b.herida.por) : undefined, dios },
      eps,
    );
    const out: BestiaPrevia = {
      id,
      cuerpo: b.cuerpo,
      piel: b.piel,
      arma: b.arma,
      guarida: b.guarida,
      apetito: b.apetito,
      aleja: b.aleja,
      tamano: b.tamano,
      nombres,
      epiteto,
      x: b.x,
      y: b.y,
      sitio: b.sitio,
      nace: b.nace,
      muere: b.muere,
      duerme: b.muere === null && b.dormida ? Math.max(0, b.hasta) : 0,
      ...(b.herida ? { herida: b.herida } : {}),
      origen: b.origen,
      ...(b.dios !== undefined ? { dios: b.dios } : {}),
      ...(b.don ? { don: b.don } : {}),
      ...(dios ? { diosNombre: dios } : {}),
    };
    return out;
  });
}

// ─── Lo que leen las demás partes ───────────────────────────────────────────────────────────────────────────────

/** Ids de los sucesos de una bestia (su leyenda), en orden de año. */
export function leyendaIds(h: HistoriaPrevia, g: number): number[] {
  return h.sucesos.filter((s) => s.g === g).map((s) => s.id);
}

/**
 * Las Grandes de un mundo, para la partida (C4) y la pantalla. Con historia v2, las de `HistoriaPrevia.bestias` con su
 * leyenda; con historia v1 (o sin `bestias`), las de la vía aparte: por semilla, sin sucesos ni lugares caídos.
 */
export function grandesDe(W: World, h: HistoriaPrevia): GrandeDef[] {
  if (h.bestias) {
    return h.bestias.map((b) => ({
      id: b.id,
      cuerpo: b.cuerpo,
      piel: b.piel,
      arma: b.arma,
      guarida: b.guarida,
      apetito: b.apetito.slice(),
      aleja: b.aleja,
      tamano: b.tamano,
      nombres: b.nombres.map((n) => ({ ...n })),
      epiteto: b.epiteto,
      leyenda: leyendaIds(h, b.id),
      x: b.x,
      y: b.y,
      sitio: b.sitio,
      nace: b.nace,
      ...(b.herida ? { herida: { ...b.herida } } : {}),
      origen: b.origen ?? "natural",
      ...(b.dios !== undefined ? { dios: b.dios } : {}),
      ...(b.don ? { don: b.don } : {}),
    }));
  }
  return grandesAparte(W, h);
}

/** La vía aparte (historias v1): Grandes por semilla, sin leyenda de sucesos. Solo rumor. */
export function grandesAparte(W: World, h: HistoriaPrevia): GrandeDef[] {
  const r = new Rng(W.seed >>> 0, FLUJO_HISTORIA_BESTIAS + ":aparte");
  const n = cuantasGrandes(W, h.largo, r);
  const sitios: SitioParaGrande[] = h.sitios.map((s) => ({ x: s.x, y: s.y, tipo: s.tipo, cae: s.cae, clan: h.pueblos[s.pueblo]?.clan ?? -1, cuna: false }));
  const clanes = W.clans.map((c) => c.id);
  const lenguas = new Lenguas(h.seed, (c) => W.clans[c - 1]?.lang, 2);
  const usados = new Set<string>([...W.clans.flatMap((c) => [c.name.toLowerCase(), c.spirit.name.toLowerCase()]), ...h.pueblos.map((p) => p.nombre.toLowerCase()), ...h.sitios.map((s) => s.nombre.toLowerCase())]);
  const eps = new Set<string>();
  const out: GrandeDef[] = [];
  for (let k = 0; k < n; k++) {
    const p = armarGrande(r, { W, sitios, guaridas: out, conRuina: false, clanes });
    if (!p) continue;
    // La nombra el pueblo vivo más cercano a su guarida (el que cuenta de ella).
    let pueblo = 0, bd = 1e9;
    for (const q of h.pueblos) {
      const d = cheb(q.x, q.y, p.x, p.y) * 2 + (q.cae === null ? 0 : 1);
      if (d < bd) (bd = d), (pueblo = q.id);
    }
    const nm = nombreBestia(lenguas, h.pueblos[pueblo]?.cultura ?? 0, r.nextU32(), usados, r);
    const dios = p.dios !== undefined ? W.clans[p.dios]?.spirit.name : undefined;
    out.push({
      id: out.length,
      cuerpo: p.cuerpo,
      piel: p.piel,
      arma: p.arma,
      guarida: p.guarida,
      apetito: p.apetito,
      aleja: p.aleja,
      tamano: p.tamano,
      nombres: [{ pueblo, nombre: nm.nombre, glosa: nm.glosa }],
      epiteto: epitetoDe(r, p, { dios }, eps),
      leyenda: [],
      x: p.x,
      y: p.y,
      sitio: p.sitio,
      nace: -(20 + r.int(Math.max(1, h.anios - 20))),
      origen: p.origen,
      ...(p.dios !== undefined ? { dios: p.dios } : {}),
      ...(p.don ? { don: p.don } : {}),
    });
  }
  return out;
}

// ─── Textos: la leyenda que se lee ───────────────────────────────────────────────────────────────────────────────

type ConNombre = Pick<GrandeDef, "nombres" | "epiteto" | "guarida" | "sitio"> & { diosNombre?: string; herida?: HeridaVieja };

const variante = (l: readonly string[], k: number) => l[((k % l.length) + l.length) % l.length];

/** "Ulvarak, la que bebe el río". */
export function nombreCompleto(b: Pick<GrandeDef, "nombres" | "epiteto">): string {
  return `${b.nombres[0]?.nombre ?? "Una bestia"}, ${b.epiteto}`;
}

function dondeDe(h: HistoriaPrevia, b: ConNombre): string {
  if (b.guarida === "ruina" && h.sitios[b.sitio]) return h.sitios[b.sitio].nombre;
  return GUARIDA_TEXTO[b.guarida];
}

/** Un suceso de bestia en una frase (sin el "Hace N años:"). null si no es de bestia o la bestia no está. */
export function lineaBestia(h: HistoriaPrevia, s: SucesoPrevio): string | null {
  const b = s.g !== undefined ? h.bestias?.[s.g] : undefined;
  if (!b) return null;
  const P = h.pueblos[s.a]?.nombre ?? "otros";
  const f = h.figuras[s.f];
  const fn = f ? f.nombre : "alguien";
  // La primera vez que se la nombra (al llegar) va con su epíteto; después, solo el nombre.
  const B = s.k === "bestia_llega" ? nombreCompleto(b) : (b.nombres[0]?.nombre ?? "La bestia");
  const sust = (t: string) =>
    t
      .replace(/\{B\}(?= [^\s])/g, s.k === "bestia_llega" ? `${B},` : B)
      .replace(/\{B\}/g, B)
      .replace(/\{P\}/g, P)
      .replace(/\{f\}/g, fn)
      .replace(/\{donde\}/g, dondeDe(h, b))
      .replace(/\{dios\}/g, b.diosNombre ?? "su dios")
      .replace(/\{herida\}/g, b.herida && b.herida.anio === s.anio ? b.herida.texto : variante(OTRA_HERIDA, s.id))
      .replace(/ a el /g, " al ")
      .replace(/ de el /g, " del ");
  // La i-ésima vez que le pasa lo mismo usa la variante siguiente: la leyenda no repite la misma frase seguida.
  const mismo = (x: SucesoPrevio) => x.g === s.g && x.k === s.k && (x.f >= 0) === (s.f >= 0);
  let k = (s.g ?? 0) * 3;
  for (const x of h.sucesos) {
    if (x.id >= s.id) break;
    if (mismo(x)) k++;
  }
  let t: string;
  switch (s.k) {
    case "bestia_llega":
      t = variante(b.origen === "obra" ? LLEGA_OBRA : b.origen === "sierva" ? LLEGA_SIERVA : LLEGA, k);
      break;
    case "bestia_mata":
      t = variante(s.f >= 0 ? MATA : MATA_GENTE, k);
      break;
    case "bestia_herida":
      t = variante(HERIDA, k);
      break;
    case "bestia_duerme":
      t = variante(DUERME, k);
      break;
    case "bestia_muere":
      t = variante(s.f >= 0 ? MUERE_MANOS : MUERE_VIEJA, k);
      break;
    default:
      return null;
  }
  const out = sust(t);
  return out[0].toUpperCase() + out.slice(1);
}

/** La leyenda de una Grande en líneas (para la tarjeta y el Bestiario): sus sucesos, o el rumor de la vía aparte. */
export function leyendaDe(h: HistoriaPrevia, g: GrandeDef): { anio: number; texto: string }[] {
  if (h.bestias && g.leyenda.length) {
    const out: { anio: number; texto: string }[] = [];
    for (const id of g.leyenda) {
      const s = h.sucesos[id];
      const t = s ? (s.k === "cae" ? `Cae ${h.sitios[s.s]?.nombre ?? "un lugar"}, de los ${h.pueblos[s.a]?.nombre ?? "otros"}: ${tumboFrase(h, s)}.` : lineaBestia(h, s)) : null;
      if (t && s) out.push({ anio: s.anio, texto: t });
    }
    return out;
  }
  const t = variante(RUMOR_APARTE, g.id * 3 + g.x + g.y)
    .replace(/\{B\}/g, nombreCompleto(g))
    .replace(/\{donde\}/g, GUARIDA_TEXTO[g.guarida])
    .replace(/\{n\}/g, String(-g.nace));
  return [{ anio: g.nace, texto: t }];
}

/** "lo arrasó Ulvarak, la que bebe el río" (la causa "bestia" de una ruina con su nombre). */
export function tumboFrase(h: HistoriaPrevia, s: Pick<SucesoPrevio, "g" | "id">): string {
  const b = s.g !== undefined ? h.bestias?.[s.g] : undefined;
  if (!b) return "lo arrasó una bestia que todavía se nombra";
  let k = (s.g ?? 0) * 2;
  for (const x of h.sucesos) {
    if (x.id >= s.id) break;
    if (x.k === "cae" && x.g === s.g) k++;
  }
  return variante(TUMBA, k)
    .replace(/\{B\}(?= [^\s])/g, `${nombreCompleto(b)},`)
    .replace(/\{B\}/g, nombreCompleto(b));
}

/** La bestia que hizo caer un lugar (o undefined). */
export function bestiaDeSitio(h: HistoriaPrevia, sitio: number): BestiaPrevia | undefined {
  const s = h.sucesos.find((x) => x.k === "cae" && x.s === sitio && x.g !== undefined);
  return s ? h.bestias?.[s.g!] : undefined;
}

/** La descripción armada de una Grande ("Una serpentina enorme de piel de pizarra. … Dicen que …"). */
export function textoGrande(h: HistoriaPrevia, g: GrandeDef): string {
  let ley: string | null = null;
  const sucesos = g.leyenda.map((id) => h.sucesos[id]).filter(Boolean);
  const cae = sucesos.find((s) => s.k === "cae");
  const mata = sucesos.find((s) => s.k === "bestia_mata" && s.f >= 0);
  if (cae) ley = DICEN.tumbo(h.sitios[cae.s]?.nombre ?? "un lugar", -cae.anio);
  else if (g.herida && g.herida.por >= 0 && h.figuras[g.herida.por]) ley = DICEN.herida(h.figuras[g.herida.por].nombre, g.herida.texto);
  else if (mata) ley = DICEN.mato(h.figuras[mata.f].nombre, -mata.anio);
  else {
    const dios = h.bestias?.[g.id]?.diosNombre;
    ley = dios && g.origen === "sierva" ? DICEN.sierva(dios, -g.nace) : dios && g.origen === "obra" ? DICEN.obra(dios, -g.nace) : g.leyenda.length ? DICEN.llego(-g.nace) : DICEN.aparte(-g.nace);
  }
  const don = g.don ? donFrase(g.don) : null;
  return descripcionGrande(g.cuerpo, g.piel, g.arma, g.tamano, ley, don);
}

function donFrase(id: string): string | null {
  for (const d of Object.values(DONES)) if (d.id === id) return `${d.nombre}: ${d.golpe[0].toLowerCase()}${d.golpe.slice(1)}`;
  return null;
}

/** Lo que la trae y lo que la aleja, en palabras (la carta lo nombra cuando se sabe). */
export function apetitoTexto(g: Pick<GrandeDef, "apetito">): string {
  return g.apetito.map((a) => APETITO_TEXTO[a]).join(" y ");
}
export function alejaTexto(g: Pick<GrandeDef, "aleja">): string {
  return ALEJA_TEXTO[g.aleja];
}

/** Huella de un bestiario (prueba 1 del diseño: el parecido medio entre dos mundos ≤ 0,25). */
export function huellaBestiario(gs: readonly GrandeDef[]): Map<string, number> {
  const m = new Map<string, number>();
  const add = (k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const g of gs) {
    add(`c:${g.cuerpo}:${g.piel}`);
    add(`a:${g.arma}:${g.guarida}`);
    add(`p:${g.apetito.join("+")}:${g.tamano}`);
  }
  return m;
}
