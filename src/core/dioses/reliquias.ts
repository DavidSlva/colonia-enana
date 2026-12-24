/**
 * "Magia y dioses", tramo MD3: las reliquias consagradas (docs/diseno.md, "Reliquias y artefactos"; decisión "MD3"
 * de docs/decisiones.md). Mismo bloque que las maldiciones ("maldiciones").
 *
 *  - Una pieza con nombre de la elaboración (6g, las que entran en `ObjetosConDueno` de la sociedad, o una hallada
 *    en una ruina) se CONSAGRA a un dios despierto en su altar o templo con la carta de tres toques "Consagrar a
 *    {dios}" (Consagrarla / Otra pieza / Ahora no). La colonia la propone sola una vez por año y dios (a los 10 días de
 *    despertar como pronto), o el jugador desde el panel 🗿 ("Proponer una reliquia").
 *  - Consagrada: queda a la vista (`EXPUESTA` de la elaboración: no se usa, no se presta y el comercio no la da),
 *    suma +5 al poder del dios (`Dioses.reliquiasHook`, tope 15 de MD1), y sus creyentes la ven cada día (ánimo).
 *    Su dueño sigue siendo el de la sociedad (se hereda como siempre). Cumple el voto "una reliquia consagrada en un
 *    año" y devuelve lo robado (levanta la maldición de quien la sacó).
 *  - SACARLA es profanación: el panel abre la carta de aviso ("Sacar la reliquia": Sacarla / Dejarla) y, si se
 *    saca, la maldición cae sobre su dueño (o el adulto más cercano al altar).
 */
import type { Sim } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { MALDICIONES_MD3 } from "../../content/dioses";
import { FORMAS, nombrePieza } from "../../content/formas";
import { PODER_RELIQUIA, PODER_RELIQUIAS_TOPE } from "./api";
import { elaboracionOf, type Elaboracion } from "../elaboracion";
import { sociedadOf } from "../sociedad";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import type { Maldiciones, PendM } from "./maldiciones";

/** Una reliquia consagrada: la pieza (id estable de la elaboración), su dios, el día y su nombre. */
export interface ReliquiaG {
  nid: number;
  dios: number;
  dia: number;
  nombre: string;
}

const DIAS_ANIO = TICKS_PER_YEAR / TICKS_PER_DAY;
const DIARIO = TICKS_PER_DAY + 60;
/** La colonia propone una reliquia como mucho una vez por año y dios, desde estos días después de despertar. */
const PROPONE_DESDE = 10;
/** Reliquias por dios (lo que suma poder: el tope de MD1, 15, son tres). */
export const RELIQUIAS_POR_DIOS = Math.floor(PODER_RELIQUIAS_TOPE / PODER_RELIQUIA);

const fill = (s: string, v: Record<string, string | number>): string => s.replace(/\{([a-z.]+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
const nombre1 = (sim: Sim, p: number): string => (p >= 0 ? (sim.names[p] ?? "Alguien").split(" ")[0] : "Alguien");

/** El nombre de una pieza con nombre: "el pico de sílex «Ukra»". */
export function nombreReliquia(el: Elaboracion, k: number): string {
  const f = el.forma[k];
  const w = el.nombres.get(el.nid[k])?.w ?? "";
  const base = `${FORMAS[f]?.art ?? "la"} ${nombrePieza(f, el.mat[k], (el.flags[k] & 1) !== 0)}`;
  return (w ? `${base} «${w}»` : base).slice(0, 60);
}

/** Piezas con nombre que se pueden consagrar ahora (índices de la elaboración), las mejores primero. */
function candidatas(mod: Maldiciones): number[] {
  const el = elaboracionOf(mod.sim);
  if (!el) return [];
  const ya = new Set(mod.st.reliquias.map((r) => r.nid));
  return el.conNombre().filter((k) => el.consagrable(k) && !ya.has(el.nid[k]));
}

function cuantas(mod: Maldiciones, e: number): number {
  let n = 0;
  for (const r of mod.st.reliquias) if (r.dios === e) n++;
  return n;
}

/** Dioses despiertos con altar a los que se les puede proponer una reliquia (hay pieza libre y lugar). */
function proponibles(mod: Maldiciones): number[] {
  const out: number[] = [];
  const ds = mod.dioses.despiertos();
  if (!ds.length || !candidatas(mod).length) return out;
  for (const d of ds) if (mod.dioses.altarDe(d.espiritu) && cuantas(mod, d.espiritu) < RELIQUIAS_POR_DIOS) out.push(d.espiritu);
  return out;
}

/** La carta de tres toques: "Consagrar a {dios}" con la pieza siguiente a las ya vistas. */
function proponer(mod: Maldiciones, e: number, vistas: number[] = []): boolean {
  const el = elaboracionOf(mod.sim);
  if (!el || !mod.dioses.despierto(e) || !mod.dioses.altarDe(e) || cuantas(mod, e) >= RELIQUIAS_POR_DIOS) return false;
  const ks = candidatas(mod).filter((k) => !vistas.includes(el.nid[k]));
  if (!ks.length) return false;
  if (mod.st.pend.some((p) => p.tipo === "consagrar" && mod.sim.cards.some((c) => c.id === p.card))) return false;
  const k = ks[0];
  const nid = el.nid[k];
  const T = MALDICIONES_MD3;
  const D = mod.dioses.nombre(e);
  const pieza = nombreReliquia(el, k);
  mod.registrar();
  const card = mod.sim.addCard({
    title: fill(T.consagrarTitulo, { dios: D }).slice(0, 32),
    text: fill(T.consagrarTexto, { pieza, dios: D }).slice(0, 230),
    options: ks.length > 1 ? [T.consagrarla, T.otra, T.ahoraNo] : [T.consagrarla, T.ahoraNo],
    auto: ks.length > 1 ? 2 : 1,
    gravity: "neutra",
    spiritId: e,
    source: "dios:consagra",
    lugar: mod.dioses.altarDe(e)!.pos,
  });
  mod.esperar({ card, tipo: "consagrar", id: nid, dios: e, vistas: [...vistas, nid], tres: ks.length > 1 });
  const pr = mod.st.propuesta.find((x) => x[0] === e);
  if (pr) pr[1] = mod.dia;
  else mod.st.propuesta.push([e, mod.dia]);
  mod.cambio();
  return true;
}

/** Consagra la pieza `nid` a `e`: a la vista, +5 de poder, cumple el voto y devuelve lo robado. */
export function consagrar(mod: Maldiciones, e: number, nid: number): boolean {
  const sim = mod.sim;
  const el = elaboracionOf(sim);
  if (!el || !mod.dioses.despierto(e) || cuantas(mod, e) >= RELIQUIAS_POR_DIOS) return false;
  const k = el.porNid(nid);
  if (k < 0 || mod.st.reliquias.some((r) => r.nid === nid) || !el.consagrar(k)) return false;
  mod.registrar();
  const T = MALDICIONES_MD3;
  const D = mod.dioses.nombre(e);
  const pieza = nombreReliquia(el, k);
  mod.st.reliquias.push({ nid, dios: e, dia: mod.dia, nombre: pieza });
  mod.st.stats.consagradas++;
  const x = fill(T.consagrada, { pieza, dios: D });
  sim.say(x.slice(0, 120));
  sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "dios:consagra", s2: pieza.slice(0, 40), x: x.slice(0, 100) });
  // El voto de una reliquia queda cumplido.
  const d = mod.dioses.diosDe(e);
  const v = d?.votos.find((y) => y.que === T.votoReliquia);
  if (d && v) {
    d.votos = d.votos.filter((y) => y !== v);
    mod.dioses.st.stats.votosCumplidos++;
    mod.dioses.version++;
  }
  // Lo robado vuelve: se levanta la maldición de quien la sacó.
  for (const m of mod.st.malditos.slice()) if (m.por === "reliquia" && m.nid === nid && m.dios === e) mod.levantarla(m, T.porReliquia);
  mod.dioses.version++;
  mod.cambio();
  return true;
}

/** Del panel: la carta del aviso antes de sacar una reliquia (la profanación). */
function pedirSacar(mod: Maldiciones, nid: number): void {
  const r = mod.st.reliquias.find((x) => x.nid === nid);
  if (!r || mod.st.pend.some((p) => p.tipo === "sacar" && p.id === nid)) return;
  const T = MALDICIONES_MD3;
  const quien = quienSaca(mod, r);
  const card = mod.sim.addCard({
    title: T.sacarTitulo,
    text: fill(T.sacarTexto, { pieza: r.nombre, dios: mod.dioses.nombre(r.dios), "a.nombre": nombre1(mod.sim, quien) }).slice(0, 230),
    options: [T.sacarla, T.dejarla],
    auto: 1,
    gravity: "mala",
    spiritId: r.dios,
    source: "profanacion:aviso",
    ...(quien >= 0 ? { personId: quien } : {}),
  });
  mod.esperar({ card, tipo: "sacar", id: nid, dios: r.dios });
  mod.cambio();
}

/** Quien la saca: su dueño vivo, o el adulto más cercano al altar. */
function quienSaca(mod: Maldiciones, r: ReliquiaG): number {
  const d = sociedadOf(mod.sim)?.duenoDe(r.nid) ?? -1;
  if (d >= 0 && mod.agente(d) >= 0) return d;
  const al = mod.dioses.altarDe(r.dios);
  return al ? mod.cercano(al.pos) : -1;
}

function sacar(mod: Maldiciones, nid: number): void {
  const el = elaboracionOf(mod.sim);
  const r = mod.st.reliquias.find((x) => x.nid === nid);
  if (!el || !r) return;
  const k = el.porNid(nid);
  if (k >= 0) el.desconsagrar(k);
  mod.st.reliquias = mod.st.reliquias.filter((x) => x !== r);
  mod.st.stats.sacadas++;
  mod.ultimoNombre.set(nid, r.nombre);
  mod.dioses.version++;
  const quien = quienSaca(mod, r);
  const causa = fill(MALDICIONES_MD3.profanaReliquia, { pieza: r.nombre, dios: mod.dioses.nombre(r.dios) });
  const al = mod.dioses.altarDe(r.dios);
  mod.dioses.ofenderDios(r.dios, "profanacion", causa, quien, al?.pos ?? -1, true);
  mod.profanar(r.dios, "reliquia", causa, quien, al?.pos ?? -1, true, true, nid);
}

/** Una vez por día: las reliquias siguen donde estaban, sus creyentes las ven y la colonia propone otra. */
export function diaReliquias(mod: Maldiciones): void {
  const sim = mod.sim;
  const st = mod.st;
  const el = elaboracionOf(sim);
  if (st.reliquias.length && el) {
    for (const r of st.reliquias.slice()) {
      const k = el.porNid(r.nid);
      if (k >= 0 && el.expuesta(k)) continue;
      if (k >= 0 && el.consagrar(k)) continue; // volvió a la repisa por otra vía: se pone de nuevo a la vista
      st.reliquias = st.reliquias.filter((x) => x !== r);
      const x = fill(MALDICIONES_MD3.perdida, { pieza: r.nombre, dios: mod.dioses.nombre(r.dios) });
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "dios:reliquia_perdida", x: x.slice(0, 100) });
      mod.dioses.version++;
      mod.cambio();
    }
    const ctx = eventsOf(sim)?.ctx;
    if (ctx) {
      const vistos = new Set<number>();
      for (const r of st.reliquias) {
        if (vistos.has(r.dios) || !mod.dioses.despierto(r.dios)) continue;
        vistos.add(r.dios);
        for (const p of mod.dioses.fieles(r.dios)) addMoodThought(ctx, p, MALDICIONES_MD3.animo.reliquia, 2, DIARIO);
      }
    }
  }
  // La colonia propone una reliquia (una vez por año y dios).
  const dia = mod.dia;
  for (const d of mod.dioses.despiertos()) {
    if (dia - d.despierto < PROPONE_DESDE) continue;
    const pr = st.propuesta.find((x) => x[0] === d.espiritu);
    if (pr && dia - pr[1] < DIAS_ANIO) continue;
    if (!el || !mod.dioses.altarDe(d.espiritu) || cuantas(mod, d.espiritu) >= RELIQUIAS_POR_DIOS) continue;
    if (!candidatas(mod).length) break;
    if (proponer(mod, d.espiritu)) break; // una carta a la vez
  }
}

function elegir(mod: Maldiciones, p: PendM, opcion: number): void {
  if (p.tipo === "consagrar") {
    if (opcion === 0) consagrar(mod, p.dios, p.id);
    else if (opcion === 1 && p.tres) proponer(mod, p.dios, p.vistas ?? [p.id]);
  } else if (p.tipo === "sacar" && opcion === 0) sacar(mod, p.id);
}

/** Lo que maldiciones.ts usa de aquí (sin ciclo en el tope). */
export const instalarReliquias = {
  instalar(mod: Maldiciones, sim: Sim): void {
    mod.dioses.reliquiasHook = (e) => cuantas(mod, e) * PODER_RELIQUIA;
    sim.onCommand("reliquia", (_s, c) => {
      if (c.type !== "reliquia") return;
      if (c.act === "proponer") proponer(mod, c.dios);
      else if (c.act === "sacar") pedirSacar(mod, c.pieza);
    });
  },
  elegir,
  proponibles,
};

