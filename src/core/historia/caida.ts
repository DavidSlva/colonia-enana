/**
 * La colonia que cae (pregunta 3 de "Propuesta: un juego desquiciado", aprobada por David el 2026-12-24; ficha "La caída y
 * la ruina que queda" en docs/diseno.md; decisión del mismo nombre en docs/decisiones.md).
 *
 *   caidaDe(sim, como)        la caída como registro: dónde, cómo se llamaba, la cadena del último año (lo que dicen la
 *                             crónica y los muertos, en orden y sin culpas inventadas), lo que más pesó, la causa de la
 *                             ruina, y la partida como legado (`legadoDe` con sus piezas con nombre, tumbas y altares). Puro:
 *                             solo lee, sin azar. Lo guarda la pantalla (IndexedDB, por mundo) para la partida siguiente.
 *   sumarCaidas(h, caidas)    la historia de un mundo con las colonias que cayeron en él, una tras otra, cada partida
 *                             nueva ANIOS_DESPUES años después de la anterior (`sumarLegadoAnios`): la última que cayó es
 *                             el pueblo propio y su ruina se reclama, se halla y se estudia como las de la historia previa.
 *                             Sin caídas devuelve `h` tal cual (las partidas de siempre no cambian).
 *   CaidasModule              (bloque "caidas", FORMAT 1, solo si hay algo; es del pueblo: viaja con la ciudad despierta)
 *                             las ciudades que cayeron en esta partida (7b): quedan como ruinas en el mapa del mundo; y si
 *                             los vivos se fueron (`dejar`), cuándo.
 *   seguirTrasCaida(sim)      la ciudad mirada se quedó sin nadie y hay otras vivas: la partida sigue en la más poblada.
 */
import type { Sim } from "../sim";
import type { PathFinder } from "../path";
import { People, DEATH_CAUSES } from "../people/people";
import { cronicaOf } from "../cronica";
import { HechoTipo, type Hecho } from "../cronica/api";
import { TICKS_PER_DAY, TICKS_PER_YEAR, dateOf, SEASONS } from "../calendar";
import { worldOf } from "../world";
import { loadSim } from "../save";
import { ciudadesOf, alAlba, irA, puedeIr, BLOQUES_DEL_PUEBLO, type Ciudad } from "../ciudades";
import { legadoDe, sumarLegadoAnios } from "./legado";
import type { CausaCaida, HistoriaPrevia } from "./api";
import { CAIDA, ESLABON, PESO, lineaEslabon, fraseCaida, type EslabonK } from "../../content/caida";

export const CAIDA_FORMAT = 1;
export const CAIDAS_BLOB = "caidas";
/** La partida nueva en el mismo mundo empieza una generación después de la caída. */
export const ANIOS_DESPUES = 30;
/** Caídas que guarda un mundo como mucho (las más nuevas; la pantalla las recorta). */
export const MAX_CAIDAS_MUNDO = 6;
/** Eslabones que se cuentan como mucho (los que más pesaron, en su orden). */
const MAX_ESLABONES = 7;
/** Una muerte por heridas o accidente se ata al golpe que la antecede si pasó a esta distancia o menos (la herida de muerte tiene 24 h). */
const ATA_TICKS = 3 * TICKS_PER_DAY;
const CITA_MAX = 140;

/** Un eslabón de la cadena: una familia de lo que pasó, cuándo empezó y terminó, cuántos hechos y cuántos murieron por ella. */
export interface Eslabon {
  k: EslabonK;
  t: number;
  u: number;
  n: number;
  m: number;
  /** Lo que escribió la crónica en el hecho más grande de la familia (si lo escribió). */
  x?: string;
}

export interface Caida {
  f: number;
  /** Único por partida y momento: mundo, semilla de la partida, ciudad y tick. */
  id: string;
  mundo: number;
  x: number;
  y: number;
  nombre: string;
  glosa: string;
  causa: CausaCaida;
  como: "murieron" | "se_fueron";
  /** Año de la partida en que cayó (1 = el primero) y tick. */
  anio: number;
  tick: number;
  frase: string;
  cadena: Eslabon[];
  lineas: string[];
  /** (2026-12-25) La caída contada como el último hilo de la crónica; la ruina la cuenta así en la partida siguiente. */
  relato?: string;
  principal: EslabonK | null;
  ultimo: { nombre: string; causa: string } | null;
  muertosAnio: number;
  vivos: number;
  tumbas: number;
  piezas: { nombre: string; glosa: string; que: string; autor: string }[];
  altares: number;
  /** Ciudad del pueblo que cayó (7b; sin él, la única o la principal). */
  ciudad?: number;
  legado: HistoriaPrevia;
}

// ------------------------------------------------------------------ la cadena del último año

const MUERTE_K: readonly EslabonK[] = DEATH_CAUSES.map((c) =>
  c === "hambre" ? "hambre" : c === "sed" ? "sed" : c === "sus heridas" ? "heridas" : c === "un accidente" ? "accidente" : c === "vejez" ? "vejez" : c === "enfermedad" ? "peste" : c === "frío" ? "frio" : "otra",
);
/** Lo que puede dejar heridas de muerte (las muertes por heridas se atan al más cercano antes). */
const GOLPES = new Set<EslabonK>(["fuego", "hueste", "guerra", "bestia", "fieras", "crisis", "derrumbe"]);

/** La familia de un hecho de la crónica, o null si no es de los que tumban una colonia. */
export function familiaDe(h: Hecho): EslabonK | null {
  if (h.k === HechoTipo.Hambre) return "hambre";
  if (h.k === HechoTipo.Ataque) return "fieras"; // cadenaDe lo pasa a "bestia" si una Grande llegó en esos días
  if (h.k !== HechoTipo.Otro || !h.s || h.i < 2) return null;
  const s = h.s;
  if (/fuego|incendio|llamas|quema/.test(s)) return "fuego";
  if (s.startsWith("exterior:hueste:llega") || s.startsWith("exterior:hueste:saqueo")) return "hueste";
  if (s.startsWith("guerra:batalla") || s.startsWith("campana:choque")) return "guerra";
  // Una Grande cuenta cuando llega o arrasa (que despierte lejos o deje rastro no tumba a nadie).
  if (/^bestia:(llegada|ronda|arrasa)/.test(s)) return "bestia";
  if (/cisma/.test(s)) return "cisma";
  if (/rabieta|furia|crisis|jarras/.test(s)) return "crisis";
  if (s.startsWith("agua:anega") || s.startsWith("agua:crecida") || /acuifero/.test(s)) return "agua";
  if (/derrumbe/.test(s)) return "derrumbe";
  if (s.startsWith("peste:")) return "plaga";
  if (/^mal:|enfermeria:mal|contagio/.test(s)) return "peste";
  // Sequías (sequia/): que no llovió, la media ración, quién se fue y quién volvió (partes 1 y 2).
  if (s.startsWith("sequia:")) return "sequia";
  return null;
}

/** Cuándo, en palabras cortas ("Verano del año 12"). */
export function cuandoDe(t: number): string {
  const d = dateOf(t);
  const e = SEASONS[d.season] ?? "";
  return `${e[0].toUpperCase()}${e.slice(1)} del año ${d.year + 1}`;
}

/**
 * La cadena del último año antes de `fin`: cada familia con su primer y último hecho, cuántos hubo y cuántos murieron por
 * ella. Las muertes van a su causa; las de heridas o accidentes, al golpe que las antecede a ATA_TICKS o menos (si no hay,
 * quedan como "heridas"). Determinista: hechos en su orden y personas en el suyo.
 */
export function cadenaDe(sim: Sim, fin = sim.tick): Eslabon[] {
  const desde = Math.max(0, fin - TICKS_PER_YEAR);
  const por = new Map<EslabonK, Eslabon & { ii: number }>();
  const sumar = (k: EslabonK, t: number, hechos: number, muertos: number, x?: string, ii = 0) => {
    let e = por.get(k);
    if (!e) por.set(k, (e = { k, t, u: t, n: 0, m: 0, ii: -1 }));
    e.t = Math.min(e.t, t);
    e.u = Math.max(e.u, t);
    e.n += hechos;
    e.m += muertos;
    if (x && ii > e.ii) (e.x = x.length > CITA_MAX ? `${x.slice(0, CITA_MAX - 1)}…` : x), (e.ii = ii);
  };
  const cr = cronicaOf(sim);
  const golpes: { k: EslabonK; t: number }[] = [];
  if (cr) {
    const st = cr.store;
    const ciudad = cr.ciudad;
    let ultBestia = -1;
    for (let r = 0; r < st.len; r++) {
      if (st.t[r] < desde || st.t[r] > fin) continue;
      const h = st.get(r);
      if (h.c !== undefined && h.c !== ciudad) continue;
      let k = familiaDe(h);
      if (!k) continue;
      if (k === "bestia") ultBestia = h.t;
      if (k === "fieras" && ultBestia >= 0 && h.t - ultBestia <= ATA_TICKS) k = "bestia";
      // La hambruna se anota al empezar (n = 0) y al terminar (n = días): es un solo hambre.
      const cuenta = h.k === HechoTipo.Hambre && (h.n ?? 0) > 0 ? 0 : 1;
      sumar(k, h.t, cuenta, 0, h.x, h.i);
      if (GOLPES.has(k)) golpes.push({ k, t: h.t });
    }
  }
  const p = sim.people instanceof People ? sim.people : null;
  if (p)
    for (let q = 0; q < p.count; q++) {
      const dt = p.deathTick[q] - 1;
      if (dt < desde || dt > fin) continue;
      let k = MUERTE_K[p.deathCause[q]] ?? "otra";
      if (k === "heridas" || k === "accidente") {
        let g: { k: EslabonK; t: number } | null = null;
        for (const x of golpes) if (x.t <= dt && dt - x.t <= ATA_TICKS && (!g || x.t > g.t)) g = x;
        if (g) k = g.k;
      }
      sumar(k, dt, 0, 1);
    }
  const todos = [...por.values()].filter((e) => e.n > 0 || e.m > 0);
  // Los que más pesaron (muertos primero), y después en su orden.
  const peso = (e: Eslabon) => e.m * 4 + e.n;
  const quedan = todos.sort((a, b) => peso(b) - peso(a) || a.t - b.t || a.k.localeCompare(b.k)).slice(0, MAX_ESLABONES);
  return quedan.sort((a, b) => a.t - b.t || a.k.localeCompare(b.k)).map(({ ii: _ii, ...e }) => e);
}

/** Lo que más pesó: el eslabón con más muertos (empates: el más tardío); sin muertos, el de más hechos. */
export function principalDe(c: readonly Eslabon[]): Eslabon | null {
  let best: Eslabon | null = null;
  for (const e of c) if (!best || e.m > best.m || (e.m === best.m && (e.n > best.n || (e.n === best.n && e.t >= best.t)))) best = e;
  return best;
}

/** La causa de la ruina (CausaCaida) según lo que más pesó. */
export function causaDe(k: EslabonK | null, como: Caida["como"]): CausaCaida {
  switch (k) {
    case "hambre": case "sed": case "plaga": case "sequia": return "hambre";
    case "fuego": return "fuego";
    case "hueste": case "guerra": return "guerra";
    case "bestia": case "fieras": return "bestia";
    case "peste": return "peste";
    case "frio": return "frio";
    case "agua": return "crecida";
    case "derrumbe": case "accidente": return "derrumbe";
    default: return "abandono";
  }
}

/** La frase de cómo cayó con lo que más pesó y, si hubo, lo segundo ("se apagó con el fuego y el hambre"). */
function fraseDe(c: readonly Eslabon[], como: Caida["como"]): { frase: string; principal: EslabonK | null } {
  const pr = principalDe(c);
  if (!pr) return { frase: fraseCaida("abandono", como, null), principal: null };
  const peso = (e: Eslabon) => e.m * 4 + e.n;
  const seg = c.filter((e) => e !== pr && e.k !== "vejez" && e.k !== "otra").sort((a, b) => peso(b) - peso(a) || b.t - a.t)[0];
  const que = seg && peso(seg) >= 2 ? `${PESO[pr.k]} y ${PESO[seg.k]}` : PESO[pr.k];
  return { frase: fraseCaida(causaDe(pr.k, como), como, que), principal: pr.k };
}

// ------------------------------------------------------------------ el registro

/**
 * Cómo se acabó una colonia sin nadie: "se_fueron" si los últimos salieron por su pie (sequías, parte 2: se fueron con un
 * clan, hecho "sequia:se_fue") después de la última muerte; si no, "murieron".
 */
export function comoCayo(sim: Sim): Caida["como"] {
  const cr = cronicaOf(sim);
  if (!cr) return "murieron";
  let ida = -1;
  const st = cr.store;
  for (let r = st.len - 1; r >= 0 && ida < 0; r--) if (st.k[r] === HechoTipo.Otro && st.getStr(st.s[r]) === "sequia:se_fue") ida = st.t[r];
  if (ida < 0) return "murieron";
  let muerte = -1;
  const p = sim.people instanceof People ? sim.people : null;
  if (p) for (let q = 0; q < p.count; q++) muerte = Math.max(muerte, p.deathTick[q] - 1);
  return ida >= muerte ? "se_fueron" : "murieron";
}

/** La caída de la partida (o de la ciudad mirada) como registro. Puro: solo lee la partida. */
export function caidaDe(sim: Sim, como: Caida["como"] = "murieron"): Caida {
  const cadena = cadenaDe(sim);
  const { frase, principal } = fraseDe(cadena, como);
  const causa = causaDe(principal, como);
  const lineas = cadena.map((e) => lineaEslabon(e.k, cuandoDe(e.t), e.n, e.m));
  const p = sim.people instanceof People ? sim.people : null;
  // El último que murió (si murieron todos) y cuántas tumbas quedan (cada muerto tiene la suya).
  let ultimo: Caida["ultimo"] = null, tumbas = 0, muertosAnio = 0, ut = -1;
  const desde = sim.tick - TICKS_PER_YEAR;
  if (p)
    for (let q = 0; q < p.count; q++) {
      const dt = p.deathTick[q] - 1;
      if (dt < 0) continue;
      tumbas++;
      if (dt >= desde) muertosAnio++;
      if (dt > ut || (dt === ut && ultimo === null)) (ut = dt), (ultimo = { nombre: sim.names[q] ?? "Alguien", causa: DEATH_CAUSES[p.deathCause[q]] ?? DEATH_CAUSES[0] });
    }
  if (como === "se_fueron") ultimo = null;
  const relatoL = como === "murieron" ? cronicaOf(sim)?.caida() : null;
  const relato = relatoL && relatoL.length ? relatoL.join(" ") : undefined;
  const legado = legadoDe(sim, causa, { frase, lineas, tumbas, como, ...(cadena.some((e) => e.k === "fuego") ? { fuego: true as const } : {}), ...(relato ? { relato } : {}) }, true);
  const mundo = worldOf(sim);
  const ciu = ciudadesOf(sim);
  const ciudad = ciu && ciu.ciudades.length > 1 ? ciu.actual : undefined;
  const s0 = legado.sitios[0];
  // Con varias ciudades, la ruina lleva el nombre de la ciudad que cayó (el pueblo sigue siendo el de todas).
  const ent = ciudad !== undefined ? ciu!.entry(ciudad) : undefined;
  if (ent && s0) (s0.nombre = ent.nombre), (s0.glosa = ent.glosa);
  const piezas = legado.artefactos.map((a) => ({ nombre: a.nombre, glosa: a.glosa, que: `${a.forma} de ${a.material}`, autor: legado.figuras[a.autor]?.nombre ?? "alguien" }));
  return {
    f: CAIDA_FORMAT,
    id: `${legado.seed >>> 0}:${sim.seed >>> 0}:${ciudad ?? 0}:${sim.tick}`,
    mundo: legado.seed >>> 0,
    x: mundo ? mundo.x : sim.site.worldX,
    y: mundo ? mundo.y : sim.site.worldY,
    nombre: s0?.nombre ?? "la colonia",
    glosa: s0?.glosa ?? "",
    causa,
    como,
    anio: legado.anios,
    tick: sim.tick,
    frase,
    cadena,
    lineas,
    ...(relato ? { relato } : {}),
    principal,
    ultimo,
    muertosAnio,
    vivos: sim.agents.alive,
    tumbas,
    piezas,
    altares: legado.sitios.filter((s) => s.tipo === "santuario").length,
    ...(ciudad !== undefined ? { ciudad } : {}),
    legado,
  };
}

/** Lee una caída guardada (de IndexedDB o del bloque); null si no es una caída que se entienda. */
export function leerCaida(o: unknown): Caida | null {
  const c = o as Caida;
  const int = (v: unknown) => typeof v === "number" && Number.isInteger(v);
  if (!c || typeof c !== "object" || c.f !== CAIDA_FORMAT || typeof c.id !== "string" || !int(c.mundo) || !int(c.x) || !int(c.y)) return null;
  const h = c.legado;
  if (!h || !int(h.anios) || ![h.pueblos, h.sitios, h.figuras, h.artefactos, h.sucesos, h.rencores, h.perdido].every(Array.isArray) || !h.sitios.length || !h.pueblos.length) return null;
  if (!Array.isArray(c.lineas) || !Array.isArray(c.cadena) || !Array.isArray(c.piezas)) return null;
  return c;
}

/**
 * La historia de un mundo con sus caídas, en el orden dado (el de la caída): cada una suma su legado ANIOS_DESPUES años
 * antes de la partida siguiente. Solo las de este mundo; sin ninguna, `h` sin tocar.
 */
export function sumarCaidas(h: HistoriaPrevia, caidas: readonly Caida[]): HistoriaPrevia {
  let out = h;
  for (const c of caidas.slice(-MAX_CAIDAS_MUNDO)) if (c.mundo >>> 0 === h.seed >>> 0) out = sumarLegadoAnios(out, c.legado, ANIOS_DESPUES);
  return out;
}

/** Clave corta de una lista de caídas (para la caché de la historia). */
export const claveCaidas = (cs: readonly Caida[]) => cs.map((c) => c.id).join("|");

// ------------------------------------------------------------------ en la partida: ciudades que caen y los que se van

interface CaidasBlob {
  f: number;
  c: Caida[];
  /** Tick en que se fueron los vivos (falta si no se fueron). */
  i?: number;
}

export class CaidasModule {
  caidas: Caida[] = [];
  /** Tick en que los vivos dejaron la colonia (−1: no). Con él la partida terminó. */
  ida = -1;
  version = 0;
  private registrado = false;

  constructor(readonly sim: Sim) {}

  agregar(c: Caida): void {
    if (this.caidas.some((x) => x.id === c.id)) return;
    this.caidas.push(c);
    this.version++;
    this.registrar();
  }

  /** El bloque se escribe solo desde la primera caída (las partidas de siempre no lo tienen). */
  registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(CAIDAS_BLOB, () => this.serialize());
  }

  serialize(): ArrayBuffer {
    const b: CaidasBlob = { f: CAIDA_FORMAT, c: this.caidas };
    if (this.ida >= 0) b.i = this.ida;
    return new TextEncoder().encode(JSON.stringify(b)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as CaidasBlob;
    if (!d || d.f !== CAIDA_FORMAT || !Array.isArray(d.c)) throw new Error("caidas: dañado");
    this.caidas = d.c.map(leerCaida).filter((c): c is Caida => !!c);
    this.ida = Number.isInteger(d.i) ? d.i! : -1;
    this.registrar();
  }

  /** Las ruinas de las ciudades caídas para el mapa del mundo (HistoriaVista.ruinas). */
  ruinasVista(): { id: number; x: number; y: number; nombre: string; glosa: string; linea: string; propio: boolean; restos: string; saber: string[] }[] {
    return this.caidas.map((c, k) => ({
      id: 900000 + k,
      x: c.x,
      y: c.y,
      nombre: c.nombre,
      glosa: c.glosa,
      linea: `Ciudad de los nuestros; ${c.frase} en el año ${c.anio}.`,
      propio: true,
      restos: c.relato ?? c.lineas.join(" "),
      saber: [],
    }));
  }

  /** Una ciudad dormida se quedó sin nadie (su resumen llegó a 0): su ruina queda en el mundo y sale del pueblo. */
  caeDormida(c: Ciudad): void {
    const sim = this.sim;
    const m = ciudadesOf(sim);
    if (!m) return;
    let caida: Caida | null = null;
    // Su partida, tal como se durmió, dice sus piezas, tumbas y altares; si no se puede leer, lo mínimo.
    if (c.blob)
      try {
        const b = loadSim(c.blob.slice().buffer);
        b.restoreBlobs = { ...(b.restoreBlobs ?? {}) };
        m.register(b);
        b.tick = sim.tick;
        caida = caidaDe(b, "murieron");
      } catch {
        caida = null;
      }
    if (!caida) caida = caidaMinima(sim, c);
    caida = { ...caida, id: `${caida.mundo}:${sim.seed >>> 0}:${c.id}:${sim.tick}`, ciudad: c.id, nombre: c.nombre, glosa: c.glosa, x: c.x, y: c.y };
    this.agregar(caida);
    this.quitarDelPueblo(c.id, caida);
  }

  /** La ciudad `id` cayó: sale del pueblo (sus caravanas, envíos y petición), con su carta y su hecho. */
  quitarDelPueblo(id: number, caida: Caida): void {
    const sim = this.sim;
    const m = ciudadesOf(sim);
    if (!m) return;
    const c = m.entry(id);
    if (c?.pet?.estado === 1 && c.pet.card >= 0) sim.cards = sim.cards.filter((k) => k.id !== c.pet!.card);
    m.ciudades = m.ciudades.filter((x) => x.id !== id);
    m.caravanas = m.caravanas.filter((k) => k.a !== id && k.de !== id);
    for (const x of m.ciudades) x.fijos = x.fijos.filter((f) => f.a !== id);
    sim.addCard({
      title: CAIDA.titulo(caida.nombre),
      text: CAIDA.cartaCiudad(caida.nombre, caida.frase),
      options: [],
      gravity: "mala",
      cause: CAIDA.causaCiudad(caida.lineas.join(" ") || CAIDA.sinCadena),
      source: `caida:${id}`,
    });
    m.anotar(m.actual, CAIDA.cronica(caida.nombre, caida.frase, caida.anio), 3);
    this.version++;
  }

  /** ¿Se puede dejar la colonia? (sin otras ciudades: con ellas, la gente se muda desde el pueblo). */
  puedeDejar(): { ok: boolean; causa: string } {
    const m = ciudadesOf(this.sim);
    if (this.ida >= 0 || this.sim.agents.alive <= 0) return { ok: false, causa: "" };
    if (m && m.ciudades.length > 1) return { ok: false, causa: CAIDA.dejarNoCiudades };
    return { ok: true, causa: "" };
  }

  /** Los vivos se van: la colonia queda como ruina y la partida termina. */
  dejar(): Caida | null {
    if (!this.puedeDejar().ok) return null;
    const c = caidaDe(this.sim, "se_fueron");
    this.ida = this.sim.tick;
    this.agregar(c);
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 3, s: "caida:dejaron", x: CAIDA.cronica(c.nombre, c.frase, c.anio) });
    return c;
  }

  /** La caída que terminó la partida (los vivos se fueron), o null. */
  terminada(): Caida | null {
    return this.ida >= 0 ? (this.caidas.find((c) => c.tick === this.ida && c.como === "se_fueron") ?? null) : null;
  }
}

/** Lo mínimo de una ciudad dormida que cayó, sin su partida: nombre, lugar, muertes de hambre si las hubo. */
function caidaMinima(sim: Sim, c: Ciudad): Caida {
  const hambre = !!c.res && c.res.diasHambre > 0;
  const cadena: Eslabon[] = hambre ? [{ k: "hambre", t: sim.tick, u: sim.tick, n: 1, m: 0 }] : [];
  const { frase, principal } = fraseDe(cadena, "murieron");
  const causa = causaDe(principal, "murieron");
  const lineas = cadena.map((e) => lineaEslabon(e.k, cuandoDe(e.t), e.n, e.m));
  const anio = Math.max(1, Math.floor(sim.tick / TICKS_PER_YEAR) + 1);
  const funda = Math.floor(c.fundada / TICKS_PER_YEAR);
  const seed = worldOf(sim)?.world.seed ?? 0;
  const legado: HistoriaPrevia = {
    v: 3,
    seed: seed >>> 0,
    largo: "media",
    anios: anio,
    pueblos: [{ id: 0, nombre: c.nombre, glosa: c.glosa, cultura: 0, clan: -1, propio: true, padre: -1, nace: funda, cae: anio, causa, pico: 0, x: c.x, y: c.y, belicoso: false, saber: [...c.saberIds] }],
    sitios: [{ id: 0, nombre: c.nombre, glosa: c.glosa, pueblo: 0, x: c.x, y: c.y, tipo: "aldea", funda, cae: anio, causa, por: -1, pico: 0, restos: ["hogar", "muro", "tumbas"], artefactos: [], saber: [...c.saberIds], reclamable: true, caida: { frase, lineas, tumbas: 0, como: "murieron" } }],
    figuras: [],
    artefactos: [],
    sucesos: [
      { id: 0, anio: funda, k: "funda", a: 0, b: -1, f: -1, s: 0, art: -1, x: c.x, y: c.y, i: 2 },
      { id: 1, anio, k: "cae", a: 0, b: -1, f: -1, s: 0, art: -1, x: c.x, y: c.y, i: 3, causa },
    ],
    rencores: [],
    perdido: [],
  };
  return {
    f: CAIDA_FORMAT, id: "", mundo: seed >>> 0, x: c.x, y: c.y, nombre: c.nombre, glosa: c.glosa, causa, como: "murieron", anio, tick: sim.tick,
    frase, cadena, lineas, principal, ultimo: null, muertosAnio: 0, vivos: 0, tumbas: 0, piezas: [], altares: 0, ciudad: c.id, legado,
  };
}

const modules = new WeakMap<Sim, CaidasModule>();

export function caidasOf(sim: Sim): CaidasModule | undefined {
  return modules.get(sim);
}

/** Lo instala installHistoria (con mundo). El bloque, si viene, se lee; la 7b avisa de las dormidas que caen. */
export function installCaidas(sim: Sim): CaidasModule {
  const blob = sim.restoreBlobs?.[CAIDAS_BLOB];
  if (blob) delete sim.restoreBlobs![CAIDAS_BLOB];
  const mod = new CaidasModule(sim);
  if (blob) mod.restore(blob);
  modules.set(sim, mod);
  BLOQUES_DEL_PUEBLO.add(CAIDAS_BLOB);
  const m = ciudadesOf(sim);
  if (m) m.caeHook = (c) => mod.caeDormida(c);
  return mod;
}

/**
 * La ciudad mirada se quedó sin nadie y quedan otras vivas (7b): su caída se anota (viaja en el bloque del pueblo), la
 * partida sigue en la más poblada (al alba: `irA`) y la caída sale del pueblo allí. null si no hay otra ciudad viva (la
 * partida termina) o si no se pudo ir.
 */
export function seguirTrasCaida(simA: Sim): { sim: Sim; pf: PathFinder; caida: Caida } | null {
  const m = ciudadesOf(simA);
  const mod = caidasOf(simA);
  if (!m || !mod || m.durmiendo || simA.agents.alive > 0) return null;
  const vivas = m.ciudades.filter((c) => c.id !== m.actual && c.res && c.blob && c.res.pop > 0).sort((a, b) => b.res!.pop - a.res!.pop || a.id - b.id);
  if (!vivas.length) return null;
  const destino = vivas[0].id;
  const caida = caidaDe(simA, "murieron");
  const idA = m.actual;
  const conId: Caida = { ...caida, ciudad: idA };
  alAlba(simA);
  for (let d = 0; d < 2 && !puedeIr(simA, destino).ok; d++) for (let t = 0; t < TICKS_PER_DAY; t++) simA.step();
  if (!puedeIr(simA, destino).ok) return null;
  mod.agregar(conId);
  const r = irA(simA, destino);
  const modB = caidasOf(r.sim);
  modB?.agregar(conId);
  modB?.quitarDelPueblo(idA, conId);
  return { sim: r.sim, pf: r.pf, caida: conId };
}

/** Para las pruebas: guarda y vuelve a leer (la caída viaja como JSON). */
export function idaYVuelta(c: Caida): Caida | null {
  return leerCaida(JSON.parse(JSON.stringify(c)));
}

export { ESLABON };
