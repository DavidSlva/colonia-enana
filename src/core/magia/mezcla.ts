/**
 * MD4 · la Mezcla (ficha M4 de docs/diseno.md, "Ficha de vista MD4"; decisión "MD4" de docs/decisiones.md). Lo que dan
 * los cuerpos, cocido en barro por quien sabe La olla que cura y tiene don:
 *
 *  - UNGÜENTO (lo cotidiano, solo): con musgo de la herida (la pila de la enfermería, E2) o musgo vivo de cornamusgo
 *    (la materia de la crianza, C5), una vasija por día mientras haya heridos o ninguna guardada (tope `VASIJAS_TOPE`).
 *    Entra a la enfermería por el hueco que dejó E2 (`Tratamientos.remedioHook`): quien atiende pone la mejor vasija y
 *    la atención suma sus puntos de remedio (5 a 15 según el grado; el tope de remedio de E2 sigue en 20). No cura a
 *    nadie de muerte: es un remedio más en la cuenta de la atención.
 *  - BREBAJES (a pedido, con su carta; en Cuando aprieta y con crisis, el del aguante solo): piden una ESENCIA de un
 *    material de criatura (`MagiaCriaturasHook.esencia` de C4/C5, o la de la tabla de `MATERIALES`): ojo (oscuridad o
 *    profundidad: cava un cuarto más rápido cinco días, `speedHook`), aguante (montaña o fuego: la fatiga no le pesa
 *    tres días) y sueño hondo (sueños: descansa dos noches en una). Mal hecho (grado tosco), enferma un día; tomado
 *    otra vez antes de `PIDE_DIAS`, lo PIDEN una estación (la ficha lo avisa antes).
 *  - LA CALIDAD con la regla de lo hecho a mano (cimiento 21, `gradoDePuntos`): oficio de curar, material, saber
 *    (la Hierba de la herida), ánimo y una suerte chica del flujo "magia".
 *  - DESBORDES (flujo "magia-desborde", `Magia.desborde`): la olla ESTALLA (antes SILBA un día: la señal, con
 *    "Apartar la olla"; después, quemadura leve al que cuece, nunca la muerte), el brebaje MUDA (ojos que no se
 *    cierran una estación) o la PLAGA (el olor del material de criatura atrae a la fauna: el cebo de C1 junto al fuego).
 */
import type { Magia } from "./index";
import { BREBAJES, type BrebajeK } from "./api";
import type { VasijaG } from "./estado";
import { fill } from "./marcas";
import { BREBAJES_DEF, MAGIA_MD4, MAGIA_TROFEO } from "../../content/magia";
import { MATERIALES } from "../../content/formas";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { SPECIES } from "../systems/fauna";
import { TICKS_PER_DAY, DAYS_PER_SEASON } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { eventsOf } from "../events";
import { addMoodThought, injure } from "../events/effects";
import { gradoDePuntos, puntosAnimo, suerte } from "../elaboracion/calidad";
import { enfermeriaOf } from "../enfermeria";
import { crianzaOf } from "../criaturas/crianza";
import { criaturasOf } from "../criaturas/grandes";
import { faunaFantasticaOf } from "../criaturas/fauna";
import { stoneAgeOf } from "../systems/stoneage";
import { rarezasOf } from "../events/rarezas";
import { ganchoArcano } from "../events/rarezas/arcano";
import { trofeosConEsencia, trofeoEsencia, rasparTrofeo } from "../criaturas/piezas";

const T = MAGIA_MD4.mezcla;
const D = MAGIA_MD4.desborde;
const DIA = TICKS_PER_DAY;
/** Oficios (SKILLS de people/api.ts). */
const MINERIA = 0;
const MEDICINA = 7;
export const SABER_OLLA = "olla_que_cura";
/** Vasijas de ungüento guardadas como mucho. */
export const VASIJAS_TOPE = 3;
/** Puntos de remedio del ungüento por grado (tosco..maestro); E2 lo corta en 15 y el remedio entero en 20. */
export const PUNTOS_UNGUENTO = [5, 10, 12, 15, 15] as const;
/** Días de cada brebaje; tomar otro antes de PIDE_DIAS lo vuelve pedido una estación. */
const DURA: Readonly<Record<BrebajeK, number>> = { unguento: 0, ojo: 5, aguante: 3, sueno_hondo: 1 };
export const PIDE_DIAS = 10;
/** Lo que el brebaje del ojo suma a cavar (%). */
const OJO_PCT = 125;
const IDX_HIERBA = DESCUBRIMIENTOS.findIndex((d) => d.id === "hierba_herida");
const HONDURA_UNG = 5;
const HONDURA_BREBAJE = 10;

/** Índice de un brebaje en BREBAJES (la foto de MD5). */
export const BREBAJE_IDX = (k: BrebajeK): number => BREBAJES.indexOf(k);
const gradoTxt = (g: number) => T.grado[Math.max(0, Math.min(4, g))];
const nombreBrebaje = (k: BrebajeK) => BREBAJES_DEF[k].nombre;
// C5e: un trofeo raspado entra como "trofeo:<pieza>" (criaturas/piezas.ts); su material es el del trofeo.
const esTrofeo = (id: string) => id.startsWith("trofeo:");
const matDef = (id: string) => MATERIALES.find((m) => m.id === id);
const matDe = (mg: Magia, id: string) => matDef(esTrofeo(id) ? (trofeoEsencia(mg.sim, id)?.mat ?? "") : id);
const matNombreDe = (mg: Magia, id: string) => (esTrofeo(id) ? (trofeoEsencia(mg.sim, id)?.nombre ?? "un trofeo") : matNombre(id));
const matNombre = (id: string) => (id === "musgo" ? "musgo de la herida" : (matDef(id)?.nombre ?? id));

/** La esencia de un material: la del gancho de las criaturas (C4) y, si no la da, la de la tabla de C5. */
export function esenciaDe(mg: Magia, mat: string): { de: string; n: number } | null {
  if (esTrofeo(mat)) {
    const t = trofeoEsencia(mg.sim, mat);
    return t ? { de: t.de, n: t.quedan } : null;
  }
  const h = criaturasOf(mg.sim)?.magia.esencia(mat);
  if (h) return h;
  return matDef(mat)?.esencia ?? null;
}

/** Materia de criatura guardada (de la crianza), por id. */
function materia(mg: Magia): Map<string, number> {
  return crianzaOf(mg.sim)?.materia ?? new Map();
}

/**
 * El material para un brebaje (el primero que tiene la esencia que pide), o "". C5e: con `trofeos`, si ninguna materia
 * la tiene, un trofeo de la repisa que se puede raspar (solo a pedido del jugador: la carta dice el precio antes).
 */
export function materialPara(mg: Magia, k: BrebajeK, trofeos = false): string {
  if (k === "unguento") {
    if ((materia(mg).get("musgo_vivo") ?? 0) > 0) return "musgo_vivo";
    return (enfermeriaOf(mg.sim)?.e2.musgo ?? 0) > 0 ? "musgo" : "";
  }
  const pide = BREBAJES_DEF[k].esencia as readonly string[];
  for (const [mat, n] of [...materia(mg)].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (n <= 0) continue;
    const e = esenciaDe(mg, mat);
    if (e && pide.includes(e.de)) return mat;
  }
  if (trofeos) for (const t of trofeosConEsencia(mg.sim)) if (pide.includes(t.de)) return t.clave;
  return "";
}

/** ¿Hay en la colonia un material de criatura con esencia (lo que abre la olla)? */
export function hayEsencia(mg: Magia): string {
  for (const [mat, n] of [...materia(mg)].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (n > 0 && esenciaDe(mg, mat)) return mat;
  // C5e: un trofeo con esencia en la repisa también la abre (se mira, no se gasta).
  return trofeosConEsencia(mg.sim)[0]?.mat ?? "";
}

function gastar(mg: Magia, mat: string, quien = -1, para = ""): boolean {
  if (esTrofeo(mat)) return rasparTrofeo(mg.sim, mat, quien, para);
  if (mat === "musgo") {
    const e2 = enfermeriaOf(mg.sim)?.e2;
    if (!e2 || e2.musgo <= 0) return false;
    e2.musgo--;
    return true;
  }
  return (crianzaOf(mg.sim)?.tomar(mat, 1) ?? 0) > 0;
}

/** El grado que se espera de `p` con `mat` (sin la suerte) y el de verdad (con la suerte, del flujo "magia"). */
export function gradoEsperado(mg: Magia, p: number, mat: string, k: BrebajeK): number {
  return gradoDePuntos(puntos(mg, p, mat, k), mg.people?.skillLevel(p, MEDICINA) ?? 0);
}
function puntos(mg: Magia, p: number, mat: string, k: BrebajeK): number {
  const pe = mg.people;
  if (!pe) return 0;
  const lv = pe.skillLevel(p, MEDICINA);
  const m = matDe(mg, mat)?.puntos ?? 0;
  const sabe = k === "unguento" && IDX_HIERBA >= 0 && mg.saber?.knows(p, IDX_HIERBA) ? 2 : 0;
  return Math.min(20, lv) + m + sabe + puntosAnimo(pe.mood(p), false);
}

/** Quien cocería ahora (sabe la olla, tiene don y no pasa del tope de solos), o -1. */
export function cocinero(mg: Magia, sube = HONDURA_UNG): number {
  return mg.elegir(SABER_OLLA, sube, -1);
}

/** Una mezcla: gasta, sube la hondura, saca su grado, la cuenta y puede desbordarse. Devuelve el grado o -1. */
function cocer(mg: Magia, p: number, k: BrebajeK, mat: string): number {
  const sim = mg.sim;
  const nom = matNombreDe(mg, mat); // antes de gastar: el trofeo raspado del todo ya no se nombra
  const sp = matDe(mg, mat)?.sp ?? -1;
  const pts = puntos(mg, p, mat, k);
  if (!gastar(mg, mat, p, nombreBrebaje(k).toLowerCase())) return -1;
  mg.registrar();
  mg.usar(p, k === "unguento" ? HONDURA_UNG : HONDURA_BREBAJE, "mezcla", nombreBrebaje(k));
  const r = mg.rng;
  const g = gradoDePuntos(pts + suerte(r.int(3), r.int(3)), mg.people?.skillLevel(p, MEDICINA) ?? 0);
  mg.st.stats.mezclas = (mg.st.stats.mezclas ?? 0) + 1;
  const N = mg.nombre(p);
  const de = sp >= 0 ? SPECIES[sp]?.name : "";
  const primeraCriatura = !!de && !mg.st.primeras.includes("magia:mezcla:criatura");
  const x = primeraCriatura
    ? fill(T.cronicaCriatura, { "a.nombre": N, brebaje: nombreBrebaje(k).toLowerCase(), material: nom, especie: de })
    : fill(T.cronica, { "a.nombre": N, brebaje: nombreBrebaje(k).toLowerCase(), grado: gradoTxt(g), material: nom });
  if (primeraCriatura) mg.st.primeras.push("magia:mezcla:criatura");
  sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: primeraCriatura ? 2 : 1, a: p, s: `magia:mezcla:${k}`, x: x.slice(0, 100) });
  mg.primera("magia:mezcla", T.primera, fill(T.primeraTexto, { "a.nombre": N, brebaje: nombreBrebaje(k).toLowerCase() }), p, ollaPos(mg));
  mg.version++;
  return g;
}

/** Dónde está la olla: la primera hoguera (o -1). */
export function ollaPos(mg: Magia): number {
  return stoneAgeOf(mg.sim)?.hearthPos[0] ?? -1;
}

// ---------------------------------------------------------------- el día

/** La pasada del día de la Mezcla: lo que obra, la olla que silba, el ungüento de rutina y el aguante en una crisis. */
export function diaMezcla(mg: Magia, vivos: Map<number, number>): void {
  const st = mg.st.md4;
  const dia = mg.dia;
  const sim = mg.sim;
  st.tomas = st.tomas.filter((t) => t.hasta >= dia && vivos.has(t.p));
  st.piden = st.piden.filter((x) => x[1] >= dia && vivos.has(x[0]));
  st.mudados = st.mudados.filter((x) => x[1] >= dia && vivos.has(x[0]));
  st.ultimas = st.ultimas.filter((x) => dia - x[1] < PIDE_DIAS && vivos.has(x[0]));
  // El aguante: la fatiga no le pesa (se le quita una vez por día).
  for (const t of st.tomas) if (t.k === "aguante") {
    const a = vivos.get(t.p);
    if (a !== undefined) sim.agents.fatigue[a] = 0;
  }
  // La olla que silbaba: si nadie la apartó, estalla.
  if (st.olla && dia >= st.olla.dia) estallar(mg, vivos);
  if (!mg.sabido(SABER_OLLA) || mg.st.ajuste === "nada") return;
  const heridos = contarHeridos(mg, vivos);
  const ung = st.vasijas.filter((v) => v.k === "unguento").length;
  if (ung < VASIJAS_TOPE && (heridos > 0 || (ung === 0 && mg.st.ajuste === "siempre"))) {
    const mat = materialPara(mg, "unguento");
    const p = mat ? cocinero(mg) : -1;
    if (p >= 0) {
      const g = cocer(mg, p, "unguento", mat);
      if (g >= 0) {
        st.vasijas.push({ k: "unguento", g, autor: p, dia, mat });
        sim.say(fill(T.unguento, { "a.nombre": mg.nombre(p), grado: gradoTxt(g), material: matNombre(mat) }).slice(0, 120));
        desbordeMezcla(mg, p, "unguento", mat, -1);
      }
    }
  }
  // Cuando aprieta, en una crisis: el aguante para el más cansado, si hay con qué.
  if (mg.st.ajuste === "aprieta" && mg.crisis()) {
    const mat = materialPara(mg, "aguante");
    if (mat) {
      let q = -1;
      let f = -1;
      for (const [p, a] of vivos) if (!st.tomas.some((t) => t.p === p) && !st.ultimas.some((x) => x[0] === p) && sim.agents.fatigue[a] > f) (f = sim.agents.fatigue[a]), (q = p);
      const c = q >= 0 ? cocinero(mg, HONDURA_BREBAJE) : -1;
      if (c >= 0) darBrebaje(mg, q, "aguante", mat, c);
    }
  }
}

function contarHeridos(mg: Magia, vivos: Map<number, number>): number {
  const ctx = eventsOf(mg.sim)?.ctx;
  if (!ctx) return 0;
  let n = 0;
  for (const p of vivos.keys()) if (ctx.injured(p)) n++;
  return n;
}

// ---------------------------------------------------------------- la enfermería (el hueco de E2)

/**
 * `Tratamientos.remedioHook`: quien atiende pone la mejor vasija de ungüento (se gasta) y la atención suma sus puntos.
 * Sin vasijas, 0 y nada cambia (sin azar, sin bloque).
 */
export function remedio(mg: Magia, quien: number): number {
  const vs = mg.st.md4.vasijas;
  let best = -1;
  for (let k = 0; k < vs.length; k++) if (vs[k].k === "unguento" && (best < 0 || vs[k].g > vs[best].g)) best = k;
  if (best < 0) return 0;
  const v = vs.splice(best, 1)[0];
  mg.st.stats.unguentos = (mg.st.stats.unguentos ?? 0) + 1;
  mg.sim.say(fill(T.usado, { "a.nombre": mg.nombre(quien), "b.nombre": mg.nombre(v.autor) }).slice(0, 120));
  mg.version++;
  return PUNTOS_UNGUENTO[Math.max(0, Math.min(4, v.g))];
}

// ---------------------------------------------------------------- brebajes

/** El brebaje que se le puede dar a `p` ahora (el primero con material y cocinero), o null. */
export function brebajePosible(mg: Magia, p: number): { k: BrebajeK; mat: string; autor: number } | null {
  if (!mg.activo || !mg.sabido(SABER_OLLA) || mg.st.md4.tomas.some((t) => t.p === p)) return null;
  const autor = cocinero(mg, HONDURA_BREBAJE);
  if (autor < 0) return null;
  for (const k of BREBAJES) {
    if (k === "unguento") continue;
    const mat = materialPara(mg, k, true);
    if (mat) return { k, mat, autor };
  }
  return null;
}

/** "Darle un brebaje" (orden del jugador): la carta con el grado que se espera y el riesgo, o false. */
export function pedirBrebaje(mg: Magia, p: number): boolean {
  const b = brebajePosible(mg, p);
  if (!b || mg.st.md4.pedidos.some((x) => x.p === p)) return false;
  const N = mg.nombre(p);
  const pide = mg.st.md4.ultimas.some((x) => x[0] === p);
  const texto =
    fill(T.pedir, { "a.nombre": N, "b.nombre": mg.nombre(b.autor), brebaje: nombreBrebaje(b.k).toLowerCase(), material: matNombreDe(mg, b.mat), efecto: BREBAJES_DEF[b.k].efecto, grado: gradoTxt(gradoEsperado(mg, b.autor, b.mat, b.k)) }) +
    (pide ? T.pedirPide : "");
  // C5e: el precio de raspar un trofeo, antes de decidir: en el texto si cabe, si no en la causa de la carta.
  const precio = esTrofeo(b.mat) ? MAGIA_TROFEO.pedir(trofeoEsencia(mg.sim, b.mat)?.dueno ?? "") : "";
  const cabe = texto.length + precio.length <= 230;
  const card = mg.sim.addCard({
    title: fill(T.pedirTitulo, { "a.nombre": N }).slice(0, 32), text: (cabe ? texto + precio : texto).slice(0, 230), options: [T.si, T.no], auto: 1, gravity: "neutra", personId: p, source: "magia:brebaje",
    ...(precio && !cabe ? { cause: precio.trim().slice(0, 120) } : {}),
  });
  mg.st.md4.pedidos.push({ card, p, k: b.k, mat: b.mat, autor: b.autor });
  mg.version++;
  return true;
}

export function elegirBrebaje(mg: Magia, card: number, op: number): boolean {
  const st = mg.st.md4;
  const pd = st.pedidos.find((x) => x.card === card);
  if (!pd) return false;
  st.pedidos = st.pedidos.filter((x) => x !== pd);
  if (op === 0 && mg.puede(pd.autor, SABER_OLLA, 0, 100)) darBrebaje(mg, pd.p, pd.k, pd.mat, pd.autor);
  mg.version++;
  return true;
}

/** Cuece y da el brebaje `k` a `p`. */
export function darBrebaje(mg: Magia, p: number, k: BrebajeK, mat: string, autor: number): void {
  const sim = mg.sim;
  const st = mg.st.md4;
  const g = cocer(mg, autor, k, mat);
  if (g < 0) return;
  const dia = mg.dia;
  const ctx = eventsOf(sim)?.ctx;
  const a = mg.vivosMap().get(p);
  mg.st.stats.brebajes = (mg.st.stats.brebajes ?? 0) + 1;
  const N = mg.nombre(p);
  const B = nombreBrebaje(k);
  // Tomado seguido, lo piden (la ficha lo avisaba).
  if (st.ultimas.some((x) => x[0] === p) && !st.piden.some((x) => x[0] === p)) {
    st.piden.push([p, dia + DAYS_PER_SEASON]);
    if (ctx) addMoodThought(ctx, p, T.pide, -4, DAYS_PER_SEASON * DIA);
  }
  st.ultimas = [...st.ultimas.filter((x) => x[0] !== p), [p, dia]];
  if (g === 0) {
    // Mal hecho: enferma un día (descansa sin trabajar).
    if (ctx) {
      ctx.st.rests.set(p, { u: sim.tick + DIA, m: fill(T.malHecho, { brebaje: B, "a.nombre": N }).slice(0, 120) });
      addMoodThought(ctx, p, T.enfermo, -3, DIA);
    }
    sim.say(fill(T.malHecho, { brebaje: B, "a.nombre": N }).slice(0, 120));
  } else {
    st.tomas.push({ p, k, g, autor, hasta: dia + DURA[k] });
    if (a !== undefined && (k === "aguante" || k === "sueno_hondo")) sim.agents.fatigue[a] = 0;
    if (ctx) addMoodThought(ctx, p, k === "aguante" ? T.calienta : k === "sueno_hondo" ? T.durmio : T.ve, 3, DURA[k] * DIA);
    sim.say(fill(T.tomo, { "a.nombre": N, brebaje: B.toLowerCase(), grado: gradoTxt(g) }).slice(0, 120));
  }
  desbordeMezcla(mg, autor, k, mat, p);
}

/** El brebaje del ojo: cavar un cuarto más rápido (lo lee el `speedHook` del trabajo). */
export function velocidad(mg: Magia, p: number, skill: number, v: number): number {
  if (skill !== MINERIA) return v;
  return mg.st.md4.tomas.some((t) => t.p === p && t.k === "ojo") ? Math.floor((v * OJO_PCT) / 100) : v;
}

// ---------------------------------------------------------------- desbordes (con señal antes del daño)

function desbordeMezcla(mg: Magia, p: number, k: BrebajeK, mat: string, bebe: number): void {
  const pesa = mg.desborde("mezcla", p, MEDICINA, false);
  if (!pesa) return;
  const R = mg.rngDesborde;
  let kk = (["estalla", "muda", "plaga"] as const)[R.int(3)];
  const sp = matDe(mg, mat)?.sp ?? -1;
  if (kk === "muda" && bebe < 0) kk = "estalla";
  if (kk === "plaga" && sp < 0) kk = "estalla";
  const st = mg.st.md4;
  const pos = ollaPos(mg);
  const N = mg.nombre(p);
  if (kk === "estalla") {
    if (st.olla) return; // ya silba una
    // La señal: silba hoy; estalla mañana si nadie la aparta.
    st.olla = { autor: p, pos, dia: mg.dia + 1, k };
    mg.contarDesborde("mezcla", "estalla", p, pos, fill(D.silba, { "a.nombre": N }), pesa, D.silbaTitulo, "mala");
  } else if (kk === "muda") {
    st.mudados = [...st.mudados.filter((x) => x[0] !== bebe), [bebe, mg.dia + DAYS_PER_SEASON]];
    const ctx = eventsOf(mg.sim)?.ctx;
    if (ctx) addMoodThought(ctx, bebe, "Lo miran distinto", -2, DAYS_PER_SEASON * DIA);
    mg.contarDesborde("mezcla", "muda", bebe, -1, fill(D.muda, { brebaje: nombreBrebaje(k), "a.nombre": mg.nombre(bebe) }), pesa, undefined, "neutra");
  } else {
    // La plaga: el olor llama a la fauna (el cebo de C1 junto al fuego de arriba, cinco días).
    const fa = faunaFantasticaOf(mg.sim);
    if (fa && pos >= 0 && mg.sim.map.zOf(pos) === 0) fa.cebo = [pos, mg.sim.tick + 5 * DIA];
    mg.contarDesborde("mezcla", "plaga", p, pos, fill(D.plaga, { material: matNombreDe(mg, mat) }), pesa, undefined, "mala");
  }
}

/** Apartar la olla que silba (orden del jugador o de la tarjeta): se pierde lo que cocía, nadie se quema. */
export function apartar(mg: Magia): boolean {
  const o = mg.st.md4.olla;
  if (!o) return false;
  mg.st.md4.olla = null;
  if (o.k === "unguento") {
    // Lo que cocía era la última vasija.
    const vs = mg.st.md4.vasijas;
    for (let k = vs.length - 1; k >= 0; k--) if (vs[k].autor === o.autor && vs[k].k === "unguento") {
      vs.splice(k, 1);
      break;
    }
  }
  mg.sim.say(fill(T.apartada, { "a.nombre": mg.nombre(o.autor) }).slice(0, 120));
  mg.version++;
  return true;
}

function estallar(mg: Magia, vivos: Map<number, number>): void {
  const o = mg.st.md4.olla!;
  mg.st.md4.olla = null;
  const sim = mg.sim;
  const ctx = eventsOf(sim)?.ctx;
  // Una quemadura leve al que cocía (nunca grave: la olla no mata).
  if (ctx && vivos.has(o.autor)) injure(ctx, o.autor, false, "la olla de la mezcla", "quemadura");
  const texto = fill(D.estalla, { "a.nombre": mg.nombre(o.autor) });
  sim.addCard({ title: MAGIA_MD4.desborde.silbaTitulo.replace("silba", "estalló").slice(0, 32), text: texto.slice(0, 230), options: [], gravity: "mala", personId: o.autor, lugar: o.pos >= 0 ? o.pos : undefined, cause: D.silba.replace("{a.nombre}", mg.nombre(o.autor)).slice(0, 120), source: "magia:vuelta:estalla" });
  sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: o.autor, s: "magia:desborde:mezcla:estallo", x: texto.slice(0, 100) });
  rarezasOf(sim)?.st.ganchos.push(ganchoArcano("magia:desborde", "mezcla:estallo", o.autor, o.pos, sim.tick));
  mg.version++;
}

// ---------------------------------------------------------------- lo que se ve

export function fichaMezcla(mg: Magia, p: number): string[] {
  const st = mg.st.md4;
  const out: string[] = [];
  const dia = mg.dia;
  for (const t of st.tomas) if (t.p === p) out.push(fill(T.obra, { brebaje: nombreBrebaje(t.k), d: Math.max(0, t.hasta - dia), grado: gradoTxt(t.g), "b.nombre": mg.nombre(t.autor) }));
  const pi = st.piden.find((x) => x[0] === p);
  if (pi) out.push(fill(T.pideFicha, { d: pi[1] }));
  else {
    const u = st.ultimas.find((x) => x[0] === p);
    if (u) out.push(fill(T.avisoPide, { d: u[1] + PIDE_DIAS }));
  }
  if (st.mudados.some((x) => x[0] === p)) out.push(T.mudado);
  return out;
}

export function tarjetaMezcla(mg: Magia, i: number): { lineas: string[]; apartar: boolean } {
  const st = mg.st.md4;
  if (i < 0 || i !== ollaPos(mg)) return { lineas: [], apartar: false };
  const out: string[] = [];
  const vs: VasijaG[] = st.vasijas.filter((v) => v.k === "unguento");
  if (vs.length) {
    const cuenta = new Map<number, number>();
    for (const v of vs) cuenta.set(v.g, (cuenta.get(v.g) ?? 0) + 1);
    const lista = [...cuenta].sort((a, b) => b[0] - a[0]).map(([g, n]) => `${n} ${gradoTxt(g)}`).join(", ");
    out.push(fill(T.tarjeta, { brebaje: nombreBrebaje("unguento"), n: vs.length, lista }));
  }
  if (st.olla) out.push(T.silba);
  return { lineas: out, apartar: !!st.olla };
}
