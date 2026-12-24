/**
 * MD4 · la Callada (ficha M5 de docs/diseno.md, "Ficha de vista MD4"; decisión "MD4" de docs/decisiones.md). Hablar con
 * un muerto en su tumba, siempre decisión del jugador (la tarjeta de la tumba → la carta con todo el precio → el toque):
 *
 *  - SE ABRE (raro): un dios con la esfera de la muerte despierto y con poder ≥ 60 se lo da en sueños a un devoto con
 *    don; o lo abre otro sistema con `exponerCallada` (la tablilla de un santuario, MD6).
 *  - LO QUE DA: un saber que el muerto sabía y la colonia perdió VUELVE A UN PORTADOR A MEDIAS (`saber.devolver`: lo sabe
 *    y lo enseña a la mitad hasta que alguien lo aprende entero de él); qué quiso dejar (cierra el pleito de herencia de
 *    lo suyo con su primer heredero); o qué vio (una veta cerca de su tumba, un lugar de poder escondido).
 *  - EL PRECIO, dicho en la carta antes del toque: hondura +60 (la orden del jugador puede pasar de 60), envejece dos
 *    años, los demás dioses despiertos se ofenden (favor −15; el de la muerte, no) y quienes lo saben se asustan.
 *  - UN MUERTO SIN TUMBA NO CONTESTA; cada muerto, una vez por año.
 *  - LOS MUERTOS HABLAN, NUNCA SE LEVANTAN (pregunta abierta a David: levantar es del mundo, no de la colonia).
 *  - DESBORDES (flujo "magia-desborde"): el muerto NO SE VA (habla de noche junto a su tumba una estación: duermen mal
 *    los de cerca), DICE DE MÁS (dos vivos de los suyos se miran mal) o CONTESTA OTRO MUERTO (otro saber perdido vuelve a
 *    medias, o cosas que nadie entiende). Ninguno daña: se dicen cuando pasan, con su causa.
 */
import type { Magia } from "./index";
import { fill, vetaCerca } from "./marcas";
import { MAGIA_MD4 } from "../../content/magia";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { ESFERAS } from "../../content/types";
import { TICKS_PER_DAY, TICKS_PER_YEAR, DAYS_PER_SEASON } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import { loreOf } from "../lore";
import { sociedadOf } from "../sociedad";
import { vistaOf, OBJ_TUMBA, OBJ_PIEDRA } from "../systems/vista";
import { SaberEstado } from "../saber/api";
import { distancia } from "./lugares";

const T = MAGIA_MD4.callada;
const D = MAGIA_MD4.desborde;
const DIA = TICKS_PER_DAY;
export const SABER_CALLADA = "dicen_los_callados";
export const HONDURA_CALLADA = 60;
const ENVEJECE = 2;
const OFENDE = 15;
const SOCIAL = 6;
const MUERTE = ESFERAS.indexOf("muerte");
/** Poder del dios de la muerte desde el que da el secreto en sueños. */
const PODER_SECRETO = 60;
const DIAS_AÑO = TICKS_PER_YEAR / DIA;

/** Tumbas con su muerto (casilla → persona), de las piedras de rito y los montículos. */
export function tumbas(mg: Magia): { pos: number; m: number }[] {
  const v = vistaOf(mg.sim);
  const out: { pos: number; m: number }[] = [];
  if (v) for (const o of v.objs) if ((o.t === OBJ_TUMBA || o.t === OBJ_PIEDRA) && o.p >= 0) out.push({ pos: o.pos, m: o.p });
  return out;
}

/** Los saberes olvidados que sabía el muerto `m` (ids). */
export function perdidosDe(mg: Magia, m: number): string[] {
  const s = mg.saber;
  if (!s) return [];
  const out: string[] = [];
  for (let d = 0; d < DESCUBRIMIENTOS.length; d++) if (s.state[d] === SaberEstado.Olvidado && s.knows(m, d)) out.push(DESCUBRIMIENTOS[d].id);
  return out;
}

/** El pleito de herencia abierto por lo de `m`, si lo hay. */
function pleitoDe(mg: Magia, m: number) {
  return sociedadOf(mg.sim)?.pend.find((p) => p.tipo === "her" && p.muerto === m) as { card: number; a: number; cosa: number } | undefined;
}

/** Quien hablaría con los muertos ahora (sabe y tiene don; sin tope de solos: lo pide el jugador), o -1. */
export function hablante(mg: Magia): number {
  let best = -1;
  let bd = -1;
  for (const p of mg.vivosMap().keys()) {
    if (!mg.puede(p, SABER_CALLADA, 0, 100)) continue;
    const d = mg.don(p) - mg.hondura(p);
    if (d > bd || (d === bd && p < best)) (bd = d), (best = p);
  }
  return best;
}

function yaHablo(mg: Magia, m: number): boolean {
  return mg.st.md4.hablaron.some((x) => x[0] === m && mg.dia - x[1] < DIAS_AÑO);
}

// ---------------------------------------------------------------- se abre

/** Mira si un dios de la muerte despierto y fuerte da el secreto a un devoto con don (de `Magia.mirar`). */
export function mirarCallada(mg: Magia, vivos: Map<number, number>): void {
  if (mg.st.abiertos.includes(SABER_CALLADA) || MUERTE < 0) return;
  const dz = mg.dioses;
  if (!dz) return;
  for (const d of dz.despiertos()) {
    const sp = loreOf(mg.sim)?.st.spirits[d.espiritu];
    if (!sp || !sp.es.includes(MUERTE) || dz.poder(d.espiritu).total < PODER_SECRETO) continue;
    let p = -1;
    for (const q of dz.fieles(d.espiritu)) if (vivos.has(q) && mg.don(q) >= 60 && (p < 0 || mg.don(q) > mg.don(p))) p = q;
    if (p < 0) continue;
    exponerCallada(mg, p, fill(MAGIA_MD4.expone.callada, { dios: dz.nombre(d.espiritu), "a.nombre": mg.nombre(p) }));
    return;
  }
}

/** Abre la Callada (un sueño del dios de la muerte o la tablilla de un santuario, MD6). */
export function exponerCallada(mg: Magia, p: number, porque: string): void {
  mg.exponerTecnica(SABER_CALLADA, p, porque);
}

// ---------------------------------------------------------------- la carta

/** "Hablar con {muerto}" desde la tarjeta de su tumba: la carta con todo el precio, o false. */
export function pedirCallada(mg: Magia, pos: number): boolean {
  const sim = mg.sim;
  const t = tumbas(mg).find((x) => x.pos === pos);
  if (!t || !mg.activo || yaHablo(mg, t.m) || mg.st.md4.charlas.some((c) => c.m === t.m)) return false;
  const h = hablante(mg);
  if (h < 0) return false;
  const ops: string[] = [];
  const labels: string[] = [];
  const perd = perdidosDe(mg, t.m);
  if (perd.length) {
    ops.push(`saber:${perd[0]}`);
    labels.push(fill(T.opSaber, { saber: DESCUBRIMIENTOS.find((d) => d.id === perd[0])!.name }).slice(0, 40));
  }
  if (pleitoDe(mg, t.m)) ops.push("dejar"), labels.push(T.opDejar);
  ops.push("vio"), labels.push(T.opVio);
  ops.push("no"), labels.push(T.no);
  const h0 = mg.hondura(h);
  const texto = fill(T.texto, { "a.nombre": mg.nombre(h), "b.nombre": mg.nombre(t.m), antes: h0, despues: Math.min(100, h0 + HONDURA_CALLADA), ofende: ofendeTexto(mg) });
  const card = sim.addCard({ title: fill(T.titulo, { "b.nombre": mg.nombre(t.m) }).slice(0, 32), text: texto.slice(0, 230), options: labels, auto: labels.length - 1, gravity: "neutra", personId: h, lugar: pos, source: "magia:callada" });
  mg.registrar();
  mg.st.md4.charlas.push({ card, h, m: t.m, pos, ops });
  mg.version++;
  return true;
}

function ofendeTexto(mg: Magia): string {
  const dz = mg.dioses;
  const sps = loreOf(mg.sim)?.st.spirits;
  if (!dz || !sps) return T.nadieOfende;
  const ofen: string[] = [];
  let muerte = "";
  for (const d of dz.despiertos()) {
    if (sps[d.espiritu]?.es.includes(MUERTE)) muerte = dz.nombre(d.espiritu);
    else ofen.push(dz.nombre(d.espiritu));
  }
  if (!ofen.length) return T.nadieOfende;
  return muerte ? fill(T.ofendeSalvo, { lista: ofen.join(" y "), muerte }) : fill(T.ofende, { lista: ofen.join(" y ") });
}

export function elegirCallada(mg: Magia, card: number, op: number): boolean {
  const st = mg.st.md4;
  const c = st.charlas.find((x) => x.card === card);
  if (!c) return false;
  st.charlas = st.charlas.filter((x) => x !== c);
  const que = c.ops[op] ?? "no";
  if (que !== "no" && mg.puede(c.h, SABER_CALLADA, 0, 100) && tumbas(mg).some((t) => t.m === c.m)) hablar(mg, c.h, c.m, c.pos, que);
  mg.version++;
  return true;
}

/** Una Callada: el precio, lo que dice el muerto, la crónica, el momento y el desborde. */
export function hablar(mg: Magia, h: number, m: number, pos: number, que: string): void {
  const sim = mg.sim;
  const st = mg.st.md4;
  mg.registrar();
  mg.usar(h, HONDURA_CALLADA, "callada", mg.nombre(m));
  mg.st.stats.calladas = (mg.st.stats.calladas ?? 0) + 1;
  st.hablaron = [...st.hablaron.filter((x) => x[0] !== m), [m, mg.dia]];
  // El precio: envejece, los demás dioses se ofenden, los que lo saben se asustan.
  const pe = mg.people;
  if (pe) pe.born[h] -= ENVEJECE * TICKS_PER_YEAR;
  const e = st.envejecio.find((x) => x[0] === h);
  if (e) e[1] += ENVEJECE;
  else st.envejecio.push([h, ENVEJECE]);
  const dz = mg.dioses;
  const sps = loreOf(sim)?.st.spirits;
  if (dz && sps) for (const d of dz.despiertos()) {
    const sp = sps[d.espiritu];
    if (sp && !sp.es.includes(MUERTE)) sp.fa = Math.max(-100, sp.fa - OFENDE);
  }
  const ctx = eventsOf(sim)?.ctx;
  const saben = [...mg.vivosMap().keys()].filter((q) => q !== h && mg.sabe(q, SABER_CALLADA));
  if (ctx) for (const q of saben) addMoodThought(ctx, q, T.miedo, -3, DAYS_PER_SEASON * DIA);
  if (saben.length + 1 >= 3) sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, a: h, s: "magia:callada:temen", x: fill(T.bando, { n: saben.length + 1 }).slice(0, 100) });
  // Lo que dice.
  const A = mg.nombre(h);
  const B = mg.nombre(m);
  let dice = "";
  if (que.startsWith("saber:")) {
    const id = que.slice(6);
    if (mg.saber?.devolver(id, h)) dice = fill(T.volvio, { "a.nombre": A, "b.nombre": B, saber: DESCUBRIMIENTOS.find((d) => d.id === id)!.name });
  } else if (que === "dejar") {
    const pl = pleitoDe(mg, m);
    const so = sociedadOf(sim);
    if (pl && so) {
      const cosa = so.cosas.find((x) => x.id === pl.cosa);
      const nom = cosa ? so.cosaNombre(cosa) : "lo suyo";
      so.choose(pl.card, 0);
      sim.cards = sim.cards.filter((k) => k.id !== pl.card);
      dice = fill(T.dejo, { "b.nombre": B, cosa: nom, "c.nombre": mg.nombre(pl.a) });
    }
  }
  if (!dice) dice = vio(mg, m, pos);
  sim.say(dice.slice(0, 120));
  sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: h, b: m, s: `magia:callada:${que.split(":")[0]}`, x: fill(T.cronica, { "a.nombre": A, "b.nombre": B, que: dice }).slice(0, 100) });
  mg.primera("magia:callada", T.primera, fill(T.primeraTexto, { "a.nombre": A, "b.nombre": B }), h, pos);
  mg.charla(h, m, pos);
  const pesa = mg.desborde("callada", h, SOCIAL, false);
  if (pesa) desbordeCallada(mg, h, m, pos, pesa);
}

/** Qué vio: un lugar de poder escondido, una veta cerca de su tumba o nada nuevo. */
function vio(mg: Magia, m: number, pos: number): string {
  const B = mg.nombre(m);
  const n = mg.semilla.findIndex((_l, j) => !mg.halladoN(j));
  if (n >= 0) {
    mg.lugarG(n).revelado = true;
    return fill(T.vioLugar, { "b.nombre": B, lugar: mg.nombreLugar(n).toLowerCase() });
  }
  const v = pos >= 0 ? vetaCerca(mg, pos, 12) : -1;
  if (v >= 0) return fill(T.vioVeta, { "b.nombre": B, d: distancia(mg.sim, v, pos) });
  return fill(T.vioNada, { "b.nombre": B });
}

function desbordeCallada(mg: Magia, h: number, m: number, pos: number, pesa: string[]): void {
  const sim = mg.sim;
  const R = mg.rngDesborde;
  const k = (["no_se_va", "de_mas_muerto", "otro_muerto"] as const)[R.int(3)];
  const B = mg.nombre(m);
  const ctx = eventsOf(sim)?.ctx;
  let texto = "";
  if (k === "no_se_va") {
    mg.st.md4.noSeVan = [...mg.st.md4.noSeVan.filter((x) => x[0] !== m), [m, pos, mg.dia + DAYS_PER_SEASON]];
    const ag = sim.agents;
    if (ctx) for (const [q, a] of mg.vivosMap()) if (pos >= 0 && distancia(sim, ag.pos[a], pos) <= 8) addMoodThought(ctx, q, T.noSeVa, -2, 5 * DIA);
    texto = fill(D.noSeVa, { "b.nombre": B });
  } else if (k === "de_mas_muerto") {
    const vivos = [...mg.vivosMap().keys()].filter((q) => q !== h);
    const c = vivos.length ? vivos[R.int(vivos.length)] : -1;
    const otros = vivos.filter((q) => q !== c);
    const d = otros.length ? otros[R.int(otros.length)] : -1;
    if (c >= 0 && d >= 0) {
      if (ctx) for (const q of [c, d]) addMoodThought(ctx, q, T.deMas, -3, DAYS_PER_SEASON * DIA);
      texto = fill(D.deMas, { "b.nombre": B, "c.nombre": mg.nombre(c), "d.nombre": mg.nombre(d) });
    } else texto = fill(D.otroNada, { "c.nombre": B });
  } else {
    // Contesta otro muerto: uno con tumba que sabía otra cosa perdida; si no hay, habla de cosas que nadie entiende.
    const otro = tumbas(mg).find((t) => t.m !== m && perdidosDe(mg, t.m).length > 0);
    if (otro) {
      const id = perdidosDe(mg, otro.m)[0];
      mg.saber?.devolver(id, h);
      texto = fill(D.otroMuerto, { "c.nombre": mg.nombre(otro.m), saber: DESCUBRIMIENTOS.find((x) => x.id === id)!.name });
    } else {
      const t = tumbas(mg).find((x) => x.m !== m);
      texto = fill(D.otroNada, { "c.nombre": t ? mg.nombre(t.m) : "alguien" });
    }
  }
  mg.contarDesborde("callada", k, h, pos, texto, pesa, undefined, k === "otro_muerto" ? "neutra" : "mala");
}

// ---------------------------------------------------------------- lo que se ve

export function fichaCallada(mg: Magia, p: number): string[] {
  const out: string[] = [];
  const s = mg.saber;
  if (s?.medias.length) {
    const ids = s.medias.filter((x) => x[1] === p).map((x) => DESCUBRIMIENTOS[x[0]].name);
    if (ids.length) out.push(fill(T.medias, { lista: ids.join(", ") }));
  }
  const e = mg.st.md4.envejecio.find((x) => x[0] === p);
  if (e) out.push(fill(T.envejecio, { n: e[1] }));
  return out;
}

export function tarjetaCallada(mg: Magia, i: number): { lineas: string[]; hablar: number } {
  const t = tumbas(mg).find((x) => x.pos === i);
  if (!t) return { lineas: [], hablar: -1 };
  const pe = mg.people;
  const dt = pe ? pe.deathTick[t.m] - 1 : -1;
  const anio = dt >= 0 ? Math.floor(dt / TICKS_PER_YEAR) + 1 : 1;
  const out = [fill(T.tumba, { "b.nombre": mg.nombre(t.m), anio })];
  const perd = perdidosDe(mg, t.m);
  out.push(perd.length ? fill(T.sabia, { lista: perd.map((id) => DESCUBRIMIENTOS.find((d) => d.id === id)!.name).join(", ") }) : T.nada);
  const ya = yaHablo(mg, t.m);
  if (ya) out.push(T.yaHablo);
  if (mg.st.md4.noSeVan.some((x) => x[0] === t.m && x[2] >= mg.dia)) out.push(T.noSeVa);
  return { lineas: out, hablar: !ya && hablante(mg) >= 0 ? t.m : -1 };
}
