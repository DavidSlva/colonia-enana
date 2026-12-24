/**
 * Fase 10, tramo 10a: la carbonera (ficha B4 de docs/diseno.md). Un montón de leña tapado con tierra que arde
 * despacio unos días: su humo dice cómo va (blanco, gris, azulado: lista; negro: nadie la cuida y puede arder entera).
 * Hay que cuidarla (abrir y tapar sus agujeros) y abrirla cuando el humo azulea. Sale leña dormida (carbón de leña),
 * que arde más caliente: es la que funde la mena.
 *
 * Si falta leña, se marcan árboles para talar; el bosque que se ralea se dice ("bosque:raleado").
 */
import type { MetalModule, Carbonera } from "./index";
import { humoCarbonera, CARBONERA_HORAS, CARBONERAS_TOPE, type HumoCarbonera } from "../edades/api";
import { TICKS_POR_HORA } from "../guerra/api";
import { Mark, Tile, TILE_INFO } from "../map";
import { Mat } from "../materials";
import { vistaOf, OBJ_CARBONERA, type Objeto } from "../systems/vista";
import { JOB_CARBONERA } from "../systems/worktypes";
import {
  METAL, CARBONERA_LENA, CARBONERA_DA, LENA_RESERVA, LENA_DORMIDA_QUIERE, LENA_DORMIDA_QUIERE_FUNDIR, CUIDADO_H,
  CUIDADO_PIDE_H, TALA_POR_DIA, RALEADO_PCT, HUMO_CARBONERA,
} from "../../content/metal";

const HORA = TICKS_POR_HORA;
const HUMO_N: Record<HumoCarbonera, number> = { blanco: 0, gris: 1, azul: 2, negro: 3 };
/** n del objeto de una carbonera apagada (la mancha negra en el suelo). */
export const CARBONERA_APAGADA = 4;
/** Radio (casillas) alrededor del fuego más viejo donde se buscan los árboles para la carbonera. */
const TALA_R = 24;

/** Horas que lleva y horas sin cuidar de una carbonera. */
function horasDe(c: Carbonera, now: number): { horas: number; sinH: number } {
  return { horas: Math.floor((now - c.inicio) / HORA), sinH: Math.max(0, Math.floor((now - c.cuidadaHasta) / HORA)) };
}

/** El humo de una carbonera ahora (0 blanco, 1 gris, 2 azul, 3 negro). */
export function humoDe(c: Carbonera, now: number): number {
  const { horas, sinH } = horasDe(c, now);
  return HUMO_N[humoCarbonera(horas, sinH)];
}

export function lenaQuiere(mo: MetalModule): number {
  return mo.horno >= 0 ? LENA_DORMIDA_QUIERE_FUNDIR : LENA_DORMIDA_QUIERE;
}

/** Árboles de la superficie (lo que se puede talar para las carboneras). */
function contarArboles(mo: MetalModule): number {
  const m = mo.sim.map;
  const plane = m.w * m.h;
  let n = 0;
  for (let i = 0; i < plane; i++) if (m.mats[i] === Mat.Arbol && TILE_INFO[m.tiles[i]].solid) n++;
  return n;
}

/** Marca hasta `n` árboles para talar cerca del fuego más viejo (los más cercanos; empates por casilla). */
function marcarTala(mo: MetalModule, n: number): number {
  const vi = vistaOf(mo.sim);
  const c = vi ? vi.hogueraVieja() : -1;
  if (c < 0) return 0;
  const m = mo.sim.map;
  const plane = m.w * m.h;
  const cx = c % m.w, cy = Math.floor((c % plane) / m.w);
  const cand: { i: number; d: number }[] = [];
  for (let y = Math.max(0, cy - TALA_R); y <= Math.min(m.h - 1, cy + TALA_R); y++)
    for (let x = Math.max(0, cx - TALA_R); x <= Math.min(m.w - 1, cx + TALA_R); x++) {
      const i = y * m.w + x;
      if (m.mats[i] !== Mat.Arbol || !TILE_INFO[m.tiles[i]].solid || m.marks[i] !== Mark.None) continue;
      cand.push({ i, d: Math.max(Math.abs(x - cx), Math.abs(y - cy)) });
    }
  // Ya marcados para talar: no se marcan más hasta que caigan.
  let marcados = 0;
  for (let y = Math.max(0, cy - TALA_R); y <= Math.min(m.h - 1, cy + TALA_R); y++)
    for (let x = Math.max(0, cx - TALA_R); x <= Math.min(m.w - 1, cx + TALA_R); x++) {
      const i = y * m.w + x;
      if (m.mats[i] === Mat.Arbol && m.marks[i] === Mark.Dig) marcados++;
    }
  if (marcados >= n) return 0;
  cand.sort((a, b) => a.d - b.d || a.i - b.i);
  let k = 0;
  for (const e of cand) {
    if (k >= n - marcados) break;
    m.setMark(e.i, Mark.Dig);
    k++;
  }
  return k;
}

/** Una vez por día: arma una carbonera si falta leña dormida, marca árboles si falta leña, y mira el bosque. */
export function carboneraDia(mo: MetalModule): void {
  const sim = mo.sim;
  if (!mo.sabe("carbonera")) return;
  if (mo.arboles0 < 0) mo.arboles0 = contarArboles(mo);
  // El bosque raleado (la leña de las carboneras sale de algún lado).
  if (mo.arboles0 > 0 && !mo.raleaDicho) {
    mo.talado = Math.max(0, mo.arboles0 - contarArboles(mo));
    const pct = Math.floor((100 * mo.talado) / mo.arboles0);
    if (pct >= RALEADO_PCT) {
      mo.raleaDicho = 1;
      sim.say(METAL.carbonera.raleado(pct));
      mo.cronica("bosque:raleado", METAL.carbonera.cronicaRaleado(pct), -1, 1);
      mo.publicar("bosque:raleado", -1, -1, METAL.carbonera.raleado(pct));
    }
  }
  if (mo.carb.length >= Math.min(CARBONERAS_TOPE, mo.horno >= 0 ? 2 : 1)) return;
  if (mo.lenaDormida >= lenaQuiere(mo)) return;
  const ps = mo.portadores("carbon_lena");
  if (!ps.length) return;
  if (mo.lena() < LENA_RESERVA + CARBONERA_LENA) {
    const n = marcarTala(mo, TALA_POR_DIA);
    if (n > 0 && mo.unaVez("talar")) sim.say(METAL.carbonera.talar(n));
    return;
  }
  const vi = vistaOf(sim);
  if (!vi) return;
  // La de la colonia (apagada) se vuelve a armar en su lugar; si no hay, una nueva a unos pasos del fuego.
  let o: Objeto | null | undefined = vi.objs.find((x) => x.t === OBJ_CARBONERA && !mo.carb.some((c) => c.i === x.pos));
  if (!o) o = vi.ponerCerca(OBJ_CARBONERA, 3, 7, false);
  if (!o) return;
  if (!mo.gastarLena(CARBONERA_LENA)) return;
  const p = ps[mo.tandas % ps.length];
  const now = sim.tick;
  mo.carb.push({ i: o.pos, inicio: now, cuidadaHasta: now + CUIDADO_H * HORA, lena: CARBONERA_LENA, carbonero: p, negro: 0 });
  vi.ponerN(o, 0);
  sim.say(METAL.carbonera.empieza(mo.nombre(p)));
  mo.version++;
}

/** Cada hora: el humo, el cuidado que se pide y el fuego que se escapa. */
export function carboneraHora(mo: MetalModule): void {
  if (!mo.carb.length) return;
  const sim = mo.sim;
  const vi = vistaOf(sim);
  const now = sim.tick;
  const jobs = mo.st.jobs;
  for (let k = mo.carb.length - 1; k >= 0; k--) {
    const c = mo.carb[k];
    const o = vi?.objetoEn(c.i);
    if (!o || o.t !== OBJ_CARBONERA) {
      mo.carb.splice(k, 1); // la quitaron (o la casilla dejó de ser suelo)
      mo.version++;
      continue;
    }
    const h = humoDe(c, now);
    vi!.ponerN(o, h);
    if (h === 3) {
      if (!c.negro) {
        c.negro = 1;
        sim.say(METAL.carbonera.negro);
        mo.publicar("carbonera:sin_cuidar", c.carbonero, c.i, METAL.carbonera.negro);
        mo.version++;
      }
      // Sin cuidar: puede arder entera (la señal es el humo negro, que se ve; la causa se dice después).
      if (mo.rng("carbonera").int(1000) < mo.dif.carboneraArde) {
        const { sinH } = horasDe(c, now);
        const porque = METAL.carbonera.sinCuidarPorque(sinH, c.carbonero >= 0 ? mo.nombre(c.carbonero) : "");
        sim.say(METAL.carbonera.ardio(porque));
        mo.cronica("carbonera:ardio", METAL.carbonera.cronicaArdio("la colonia"), c.carbonero, 1);
        mo.publicar("carbonera:ardio", c.carbonero, c.i, porque);
        if (c.carbonero >= 0) sim.people?.addThought(c.carbonero, "carbonera_ardio");
        mo.carb.splice(k, 1);
        vi!.ponerN(o, CARBONERA_APAGADA);
        mo.version++;
        continue;
      }
    } else if (c.negro) {
      c.negro = 0;
      mo.version++;
    }
    // Se pide cuidarla cuando el cuidado se acaba, y abrirla cuando el humo azulea.
    const pide = h === 2 || h === 3 || c.cuidadaHasta - now <= CUIDADO_PIDE_H * HORA;
    if (pide && jobs.jobAt[c.i] < 0 && sim.map.tiles[c.i] === Tile.Open) jobs.create(c.i, JOB_CARBONERA);
  }
}

/** Terminó el trabajo de la carbonera: se abre si está lista o se cuida. Quien no sabe aprende ayudando (taller). */
export function carboneraTerminar(mo: MetalModule, t: number, a: number): void {
  const sim = mo.sim;
  const c = mo.carb.find((x) => x.i === t);
  if (!c) return;
  const p = sim.agents.nameId[a];
  const now = sim.tick;
  const sabe = mo.conoce(p, "carbon_lena");
  if (!sabe) mo.saber()?.ayudar(p, "carbon_lena", c.carbonero);
  else c.carbonero = p;
  if (horasDe(c, now).horas >= CARBONERA_HORAS) {
    mo.carb.splice(mo.carb.indexOf(c), 1);
    mo.lenaDormida += CARBONERA_DA;
    const vi = vistaOf(sim);
    const o = vi?.objetoEn(t);
    if (o) vi!.ponerN(o, CARBONERA_APAGADA);
    sim.say(METAL.carbonera.lista(CARBONERA_DA));
    if (mo.unaVez("primera_carbonera")) mo.cronica("carbonera:primera", METAL.carbonera.cronicaPrimera(mo.nombreCompleto(sabe ? p : c.carbonero)), sabe ? p : c.carbonero, 1);
    mo.primeraVez("carbon_lena", sabe ? p : -1, t);
  } else {
    c.cuidadaHasta = now + CUIDADO_H * HORA;
    c.negro = 0;
  }
  mo.version++;
}

export function carboneraTarjeta(mo: MetalModule, o: Objeto): { titulo: string; texto: string } {
  const T = METAL.carbonera;
  if (!mo.sabe("carbonera")) return { titulo: T.titulo, texto: T.olvidada };
  const c = mo.carb.find((x) => x.i === o.pos);
  if (!c) return { titulo: T.titulo, texto: T.vacia(mo.lenaDormida, lenaQuiere(mo)) };
  const now = mo.sim.tick;
  const { horas, sinH } = horasDe(c, now);
  const pct = Math.min(100, Math.floor((horas * 100) / CARBONERA_HORAS));
  return { titulo: T.titulo, texto: T.texto(humoDe(c, now), pct, c.carbonero >= 0 ? mo.nombre(c.carbonero) : "", sinH) };
}

export function carboneraHumo(mo: MetalModule, out: [number, number][]): void {
  for (const c of mo.carb) out.push([c.i, HUMO_CARBONERA]);
}
