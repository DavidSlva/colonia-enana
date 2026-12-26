/**
 * Fase 9, tramo 9f (worker): arma `Snapshot.guerra3d`, lo de la guerra que la pantalla ve en cada foto. Solo lee.
 *  - EL ENVIADO (W11): el que trae la razón camina solo desde el borde del lado de su clan hasta la piedra del trato (o
 *    hasta el fuego de la colonia) durante las horas antes de su carta, y espera allí mientras la carta está abierta.
 *  - LA PRENDA (W12): cada joven de otro pueblo que vive aquí, con cuánto se parece ya su ropa a la nuestra (lo hecho
 *    del plazo).
 *  - EL CHOQUE: el que está en curso en la ciudad mirada (`defensaOf(sim).choqueVivo`), con los golpes del último
 *    lance y las causas, para el aviso de arriba y las marcas de la vista 3D.
 * Barato: unas decenas de cuentas por foto y nada si no hay guerra.
 */
import type { Sim } from "../core/sim";
import type { ArmaGolpe, ChoqueVista, GuerraTres, SitioGolpe } from "../core/protocol";
import { MANO_ARMA } from "../core/protocol";
import { guerraOf } from "../core/guerra";
import { defensaOf, DEFENSA_OFF_HORA } from "../core/defensa";
import { DIBUJA_MAX } from "../core/defensa/hostiles";
import { armasOf } from "../core/elaboracion/armas";
import { claseDeOrigen } from "../core/enfermeria/clases";
import { TICKS_POR_HORA, LANCES } from "../core/guerra/api";
import { comercioOf } from "../core/comercio";
import { obrasOf } from "../core/systems/obras";
import { worldOf } from "../core/world";
import { TICKS_PER_DAY } from "../core/calendar";
import { FORMULA, cede } from "../core/guerra/formula";

/** Horas de juego que se lo ve caminar antes de que llegue su carta. */
export const ENVIADO_CAMINO = (TICKS_PER_DAY / 24) * 8;

const pct = (ag: number) => Math.max(0, Math.min(100, Math.round((100 * (ag - FORMULA.aguanteRoto)) / (FORMULA.aguanteMax - FORMULA.aguanteRoto))));

export function guerraTres(sim: Sim): GuerraTres | undefined {
  const rel = guerraOf(sim);
  const def = defensaOf(sim);
  if (!rel && !def) return undefined;
  const now = sim.tick;
  const m = sim.map;
  const out: GuerraTres = { enviados: [], prendas: [], choque: null };
  if (rel) {
    const w = worldOf(sim);
    for (const v of rel.enviados) {
      const abierta = v.card >= 0 && sim.cards.some((k) => k.id === v.card);
      if (!abierta && (now < v.llega - ENVIADO_CAMINO || v.card >= 0)) continue;
      const a = destino(sim);
      if (!a) continue;
      const cl = w?.world.clans[v.c];
      let dx = cl && w ? Math.sign(cl.x - w.x) : 1, dy = cl && w ? Math.sign(cl.y - w.y) : 0;
      if (!dx && !dy) dx = 1;
      const de: [number, number] = [Math.max(0, Math.min(m.w - 1, (m.w >> 1) + dx * (m.w >> 1))), Math.max(0, Math.min(m.h - 1, (m.h >> 1) + dy * (m.h >> 1)))];
      const p = abierta ? 1 : Math.max(0, Math.min(1, (now - (v.llega - ENVIADO_CAMINO)) / ENVIADO_CAMINO));
      out.enviados.push({ clan: v.c, nombre: rel.nombre(v.c), de, a, p });
    }
    for (const p of rel.prendas) {
      if (p.nuestra) continue;
      const largo = Math.max(1, p.hasta - p.desde);
      out.prendas.push({ persona: p.persona, clan: p.c, mezcla: Math.max(0, Math.min(1, (now - p.desde) / largo)) });
    }
  }
  const cv = def?.choqueVivo;
  const h = cv ? def!.hostiles.find((x) => x.id === cv.h) : undefined;
  let mem = memoria.get(sim);
  if (cv && h) {
    if (!mem || mem.cv !== cv) memoria.set(sim, (mem = { cv, h, lance: -1, inicio: now }));
    if (mem.lance !== cv.lance) {
      mem.lance = cv.lance;
      mem.inicio = inicioLance(now);
    }
    out.choque = choqueVista(sim, cv, h, mem.inicio);
  } else if (mem && def) {
    // Peleas, parte 1: el choque terminó en su último lance; la vista lo dibuja entero y la huida, y lo olvida.
    if (mem.lance !== mem.cv.lance) {
      mem.lance = mem.cv.lance;
      mem.inicio = inicioLance(now);
    }
    if (now < mem.inicio + TICKS_POR_HORA + PELEA_FIN || now < mem.inicio) {
      const cv2 = mem.cv;
      const c = choqueVista(sim, cv2, mem.h, mem.inicio);
      const caeA = cede(cv2.ag[0]) || cv2.nos.every((a) => cv2.caidos.includes(a));
      const caeB = cede(cv2.ag[1]) || mem.h.grupo.n <= 0;
      const fin = cv2.lance >= LANCES.min && (caeA || caeB) ? (caeA && caeB ? (cv2.ag[0] < cv2.ag[1] ? "nosotros" : "ellos") : caeA ? "nosotros" : "ellos") : null;
      out.peleaFin = { ...c, fin };
    } else memoria.delete(sim);
  }
  return out.enviados.length || out.prendas.length || out.choque || out.peleaFin ? out : undefined;
}

/** Adónde va el enviado: la piedra del trato, o junto al fuego de la colonia si está en la superficie. */
function destino(sim: Sim): [number, number] | null {
  const m = sim.map;
  const pi = comercioOf(sim)?.piedra;
  if (pi && m.zOf(pi.pos) === 0) return [m.xOf(pi.pos), m.yOf(pi.pos) + 1];
  const an = obrasOf(sim)?.ancla().pos ?? -1;
  if (an >= 0 && m.zOf(an) === 0) return [m.xOf(an) + 2, m.yOf(an)];
  return [m.w >> 1, m.h >> 1];
}

// --------------------------------------------------------------------------------- peleas, parte 1 (solo vista)

type CV = NonNullable<ReturnType<typeof defensaOf>>["choqueVivo"] & object;
type HostilV = NonNullable<ReturnType<typeof defensaOf>>["hostiles"][number];
/** Ticks que se sigue mandando el choque terminado después de su último lance (la huida). */
export const PELEA_FIN = 30;
/**
 * Lo que la vista recuerda del choque en curso (en el worker, nunca en la partida): el objeto del choque (el núcleo
 * lo cambia en su lugar en cada lance, también en el último, después de soltarlo) y el tick en que empezó el lance.
 */
const memoria = new WeakMap<Sim, { cv: CV; h: HostilV; lance: number; inicio: number }>();
/** El tick del último lance (la hora de la defensa corre con su desfase). */
export const inicioLance = (tick: number): number => tick - ((((tick - DEFENSA_OFF_HORA) % TICKS_POR_HORA) + TICKS_POR_HORA) % TICKS_POR_HORA);
/** Un número fijo de tres enteros (sin azar de la partida). */
export const hashPelea = (a: number, b: number, c: number): number => {
  let x = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b) ^ Math.imul((c | 0) + 0x165667b1, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; x ^= x >>> 12;
  return x >>> 0;
};

const ARMA_MANO: Record<number, ArmaGolpe> = {
  [MANO_ARMA.lanzaGuerra]: "lanza", [MANO_ARMA.maza]: "maza", [MANO_ARMA.hacha]: "hacha", [MANO_ARMA.hoja]: "espada", [MANO_ARMA.honda]: "honda",
};
/** El arma de un nuestro (la de la 9c; sin ella, por la causa: "un palo aguzado" pega como lanza). */
function armaNuestra(sim: Sim, a: number, de: string): ArmaGolpe {
  const g = armasOf(sim)?.gear(a) ?? 0;
  const k = ARMA_MANO[g & 63];
  if (k) return k;
  return /palo|lanza/.test(de) ? "lanza" : "punos";
}
const PALABRA: [RegExp, ArmaGolpe][] = [[/lanza|palo/, "lanza"], [/maza/, "maza"], [/hacha/, "hacha"], [/hoja|espada/, "espada"], [/honda/, "honda"]];

/** Dónde da un golpe a uno de los nuestros: lo mismo que pondrá la enfermería (la venda va donde fue el golpe). */
function sitioNuestro(de: string, persona: number): SitioGolpe {
  switch (claseDeOrigen(de) ?? "golpe") {
    case "hueso": return ((persona * 2654435761) >>> 0) % 2 === 0 ? "brazo" : "pierna";
    case "corte": case "quemadura": case "punta": return "brazo";
    case "mordida": return "pierna";
    default: return "cabeza";
  }
}
/** A ellos (sin venda que calce): cabeza 35, brazo 20, torso 15, pierna 30 (Towton y Visby, decisiones.md). */
function sitioSuyo(x: number): SitioGolpe {
  const r = x % 100;
  return r < 35 ? "cabeza" : r < 55 ? "brazo" : r < 70 ? "torso" : "pierna";
}

function choqueVista(sim: Sim, cv: CV, h: HostilV, inicio: number): ChoqueVista {
  const m = sim.map;
  const P = m.w * m.h;
  const fr = cv.donde === "campo" ? h.frente : cv.boca;
  const ult = cv.golpes.filter((g) => g.lance === cv.lance);
  // Todos los que caen y los leves hasta 12, en el orden del núcleo (el guion).
  let leves = 12 - ult.filter((g) => g.grado !== "leve").length;
  const elegidos = ult.filter((g) => g.grado !== "leve" || leves-- > 0);
  const caenAhora = new Set<number>();
  for (const g of ult) if (g.bando === 0 && g.grado !== "leve" && g.a >= 0) caenAhora.add(g.a);
  // Peleas, parte 8: el que se heló no pega (los golpes de los nuestros los da otro).
  const helados = cv.helados ?? [];
  const vivosTodos = cv.nos.filter((a) => !cv.caidos.includes(a) || caenAhora.has(a));
  const vivos = helados.length && vivosTodos.some((a) => !helados.includes(a)) ? vivosTodos.filter((a) => !helados.includes(a)) : vivosTodos;
  const huyen = (cv.huyen ?? []).filter(([, l]) => l === cv.lance).map(([a]) => a);
  const dibujados = Math.min(DIBUJA_MAX, h.grupo.n);
  const jefe = h.grupo.nombrados[0]?.causa;
  let bajasLance = 0;
  const golpes: ChoqueVista["golpes"] = elegidos.map((g, k) => {
    const x = hashPelea(cv.h * 31 + cv.lance, k, g.a);
    let deAg = -1, ix = -1, arma: ArmaGolpe, sitio: SitioGolpe;
    if (g.bando === 1) {
      // Lo da uno de los nuestros: el que lleva el arma que dice la causa; si no se sabe, uno de los que pelean.
      const pal = PALABRA.find(([re]) => re.test(g.de))?.[1];
      const conArma = pal ? vivos.filter((a) => armaNuestra(sim, a, "") === pal) : [];
      const de = conArma.length ? conArma : vivos;
      deAg = de.length ? de[x % de.length] : -1;
      arma = deAg >= 0 ? armaNuestra(sim, deAg, g.de) : "punos";
      if (g.grado === "leve") ix = g.a >= 0 && h.grupo.nombrados.length ? 0 : dibujados ? (x >>> 8) % dibujados : -1;
      else bajasLance++;
      sitio = sitioSuyo(x >>> 4);
    } else {
      ix = g.de === jefe ? 0 : dibujados ? (x >>> 8) % dibujados : -1;
      arma = h.bestia ? ((x >>> 3) & 1 ? "mordida" : "garra") : ix === 0 && !h.bestia ? "hacha" : "lanza";
      sitio = g.persona >= 0 ? sitioNuestro(g.de, g.persona) : sitioSuyo(x >>> 4);
    }
    // La guerra, parte 1: la batalla de verdad dice quién pegó, a quién y en qué tick (sin elegir por hash).
    if (g.t !== undefined) {
      if (g.bando === 1 && g.da !== undefined && g.da >= 0) {
        deAg = g.da;
        arma = armaNuestra(sim, deAg, g.de);
      }
      if (g.ix !== undefined && (g.bando === 0 || g.grado === "leve")) ix = g.ix;
      return { a: g.a, bando: g.bando, grado: g.grado, nombre: g.bando === 0 && g.persona >= 0 ? (sim.names[g.persona] ?? "Alguien") : h.nombre, de: g.de, deAg, ix, arma, sitio, t: g.t };
    }
    return { a: g.a, bando: g.bando, grado: g.grado, nombre: g.bando === 0 && g.persona >= 0 ? (sim.names[g.persona] ?? "Alguien") : h.nombre, de: g.de, deAg, ix, arma, sitio };
  });
  const clave = `${cv.h}:${cv.lance}:${cv.golpes.length}:${cv.caidos.length}:${cv.ag[0]}:${cv.ag[1]}:${h.grupo.n}${helados.length || huyen.length ? `:m${helados.length}.${huyen.length}` : ""}`;
  return {
    clave,
    donde: cv.donde,
    lance: cv.lance,
    max: cv.max,
    ellos: { nombre: h.nombre, clan: h.bando.k === "clan" ? h.bando.clan & 7 : 7, n: h.grupo.n, bajas: h.bajas, bestia: h.bestia, ...(h.bando.k === "bestia" ? { grande: h.bando.id } : {}) },
    aguante: [pct(cv.ag[0]), pct(cv.ag[1])],
    nos: cv.nos.slice(),
    caidos: cv.caidos.slice(),
    frente: fr >= 0 && fr < m.size ? [m.xOf(fr), m.yOf(fr), Math.floor(fr / P)] : [m.w >> 1, m.h >> 1, 0],
    golpes,
    causas: cv.causas.slice(0, 4),
    inicio,
    bajasLance,
    ...(helados.length || huyen.length ? { miedo: { helados: helados.slice(), huyen } } : {}),
  };
}
