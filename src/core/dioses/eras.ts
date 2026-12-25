/**
 * "Magia y dioses", tramo MD7: las esferas por era (docs/diseno.md, "Magia y dioses", "Cómo crece con las eras", y la
 * fila MD7 de "Fase 10: tramos paralelos y sus contratos"; decisión "MD7: esferas por era" de docs/decisiones.md).
 *
 *  - ESFERAS crece al final con cuatro esferas: la FRAGUA (Bronce), el JURAMENTO (Hierro), el OFICIO (Gremios) y la
 *    LETRA (Pólvora). No se reparten al nacer la colonia (`ESFERAS_BASE`): la tradición de una semilla de hoy es la
 *    misma. Cada una NACE como un espíritu nuevo cuando la colonia alcanza su era y tiene la obra que la ancla (el
 *    horno de fundir, la piedra de las leyes, el yunque o el horno del gremio, el archivo o la prensa), con su propio
 *    flujo de azar ("dioses-eras", creado solo entonces).
 *  - Un espíritu de una era no es de un credo: su "altar" es esa obra y sus creyentes, los creyentes de su oficio (los
 *    que trabajan el metal, los que hablan y juran…). DESPIERTA como los demás: 30 días seguidos con la obra en pie,
 *    sus creyentes (5 o un tercio de los adultos, lo menor); mientras tanto la obra le sostiene el favor en 30 (nace
 *    querido y nadie le lee señales todavía). La causa va en el "¿Por qué?". Si llega a ser el de un credo, despierta
 *    por el camino de siempre.
 *  - El PODER de todo dios suma por era alcanzada: cerca al principio (nada en la Piedra Viva ni en el Asentamiento),
 *    +5 por era desde el Bronce. Un dios NO MUERE: se duerme (10 años con menos de 2 creyentes) y puede volver; la
 *    carta de la vuelta lo dice (index.ts). Los muertos no se levantan en la colonia: ninguna esfera nueva lo hace.
 *  - Sus ofensas se miden con lo que publican las eras (`oirEdades`): colar en un molde mojado o dejar arder la
 *    carbonera (fragua), romper un voto (juramento, además del dios al que se prometió), que muera un maestro sin pasar
 *    el secreto de su gremio (oficio), que se moje o se queme lo escrito (letra). Favores, castigos y milagros: ánimo,
 *    descanso, hogueras, plazos de los votos y el aviso de lo que viene, dentro de los rangos de siempre (cimiento 16).
 *
 * Guardado: dentro del bloque "dioses" (FORMAT 2: la lista `nacidos`; un bloque sin nada de MD7 se sigue escribiendo
 * como FORMAT 1, igual byte a byte que antes, y el 1 carga). Mientras la colonia no llega al Bronce, este módulo solo
 * lee: no escribe, no crea flujos ni bloque (el `stateHash` de una partida de hoy no cambia).
 *
 * La era se lee de `erasOf(sim)`; las pruebas de las eras que todavía no están en `ERAS` la ponen a mano con
 * `fijarEraDioses` (no se guarda).
 */
import type { Sim } from "../sim";
import type { Rng } from "../rng";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { ESFERAS, ESFERAS_BASE, type Esfera, type EsferaDeEra } from "../../content/types";
import { ESFERAS_DEF, SILABAS, TEMPERAMENTOS, ESFERA_LABEL } from "../../content/tradicion";
import { DIOS_ESFERAS, DIOSES_MD7 } from "../../content/dioses";
import { SKILLS } from "../people/api";
import { OBJ_EDADES, ERA_INDICE, oirEdades, type EventoEdad } from "../edades/api";
import { DESPIERTA_DIAS, DESPIERTA_CREYENTES, DESPIERTA_FAVOR, DIOSES_ERAS_STREAM, type Eslabon, type PoderRenglon } from "./api";
import type { DiosG, OfensaG } from "./estado";
import type { Dioses, DiosesErasHook } from "./index";
import { erasOf } from "../eras";
import { vistaOf } from "../systems/vista";
import { leyesOf } from "../sociedad/leyes";
import { loreOf, spiritFem, spiritPrefix } from "../lore";
import type { Spirit } from "../lore/state";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import { stoneAgeOf } from "../systems/stoneage";
import { HechoTipo } from "../cronica/api";

const DIA = TICKS_PER_DAY;

/** Lo que suma al poder de cada dios cada era alcanzada desde el Bronce (Bronce +5 … Pólvora +20). */
export const PODER_POR_ERA = 5;
/** Desde qué era (índice) los dioses crecen: antes, cerca y caseros. */
export const ERA_CRECE = ERA_INDICE.bronce_runas;

/** Cada esfera de una era: su era (índice de ERA_INDICE), las obras que la anclan (objetos), si la ancla la piedra de las leyes, y los oficios de sus creyentes. */
export interface EsferaEraDef {
  esfera: EsferaDeEra;
  era: number;
  obras: readonly number[];
  leyes: boolean;
  oficios: readonly string[];
  /** La esfera de siempre que la vista usa para dibujarla (luz, partículas, avatar). */
  vista: Esfera;
}

export const ESFERAS_ERA: readonly EsferaEraDef[] = [
  { esfera: "fragua", era: ERA_INDICE.bronce_runas, obras: [OBJ_EDADES.hornoFundir], leyes: false, oficios: ["artesania", "mineria"], vista: "fuego" },
  { esfera: "juramento", era: ERA_INDICE.hierro_reinos, obras: [], leyes: true, oficios: ["social", "combate"], vista: "piedra" },
  { esfera: "oficio", era: ERA_INDICE.gremios, obras: [OBJ_EDADES.yunque, OBJ_EDADES.hornoAlto, OBJ_EDADES.hornoBajo], leyes: false, oficios: ["artesania", "construccion"], vista: "montana" },
  { esfera: "letra", era: ERA_INDICE.polvora_imprenta, obras: [OBJ_EDADES.prensa, OBJ_EDADES.archivo], leyes: false, oficios: ["social", "medicina"], vista: "sueno" },
];

const DEF_DE = new Map<string, EsferaEraDef>(ESFERAS_ERA.map((d) => [d.esfera, d]));
const ESF_INDEX = new Map<string, number>(ESFERAS.map((e, i) => [e, i]));
const VISTA_DE: number[] = ESFERAS.map((e, i) => (i < ESFERAS_BASE ? i : ESF_INDEX.get(DEF_DE.get(e)?.vista ?? "piedra") ?? 0));

/** ¿Es una esfera de una era? Pura. */
export function esEsferaDeEra(e: Esfera): e is EsferaDeEra {
  return DEF_DE.has(e);
}

const fill = (s: string, v: Record<string, string | number>): string => s.replace(/\{([a-z.]+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const eraNombre = (era: number) => DIOSES_MD7.eras[era] ?? `la era ${era + 1}`;

/** La era puesta a mano por las pruebas (las eras 4 a 6 todavía no están en ERAS). No se guarda. */
const eraMano = new WeakMap<object, number>();
export function fijarEraDioses(sim: Sim, era: number | null): void {
  if (era === null) eraMano.delete(sim);
  else eraMano.set(sim, era);
}
export function eraDe(sim: Sim): number {
  return eraMano.get(sim) ?? erasOf(sim)?.st.era ?? 0;
}

// ---------------------------------------------------------------------------------------------- el módulo

export class DiosesEras implements DiosesErasHook {
  constructor(readonly mod: Dioses) {}

  get sim(): Sim {
    return this.mod.sim;
  }
  get rng(): Rng {
    return this.sim.stream(DIOSES_ERAS_STREAM);
  }

  /** La esfera de era del espíritu (por su esfera principal), o null. */
  defDe(e: number): EsferaEraDef | null {
    const sp = this.mod.lore?.st.spirits[e];
    if (!sp || (sp.es[0] ?? 0) < ESFERAS_BASE) return null;
    return DEF_DE.get(ESFERAS[sp.es[0]]) ?? null;
  }

  /** El espíritu (índice en Lore.st.spirits) que nació con la esfera de era `esf`, o -1. */
  espirituDe(esf: EsferaDeEra): number {
    const idx = ESF_INDEX.get(esf)!;
    return this.mod.lore?.st.spirits.findIndex((s) => s.es[0] === idx) ?? -1;
  }

  /** La obra en pie que ancla a esta esfera: casilla, desde (tick) y cómo se dice. null si no hay. */
  obra(def: EsferaEraDef): { pos: number; desde: number; templo: boolean; texto: string } | null {
    const texto = upperFirst(DIOSES_MD7.obra[def.esfera]);
    if (def.leyes) {
      const le = leyesOf(this.sim);
      if (!le || !le.leyes.length || le.piedra < 0) return null;
      let desde = this.sim.tick;
      for (const l of le.leyes) desde = Math.min(desde, l.desde);
      return { pos: le.piedra, desde, templo: false, texto };
    }
    const vi = vistaOf(this.sim);
    if (!vi) return null;
    for (const t of def.obras) {
      const o = vi.objeto(t);
      if (o) return { pos: o.pos, desde: Math.min(this.sim.tick, o.d), templo: false, texto };
    }
    return null;
  }

  // -------------------------------------------------------------- DiosesErasHook

  altar(e: number): { pos: number; desde: number; templo: boolean; texto: string } | null {
    const def = this.defDe(e);
    return def ? this.obra(def) : null;
  }

  fieles(e: number, adultos: number[]): number[] | null {
    const def = this.defDe(e);
    if (!def) return null;
    const lo = this.mod.lore;
    const pe = this.sim.people;
    if (!lo || !pe) return [];
    const ks = def.oficios.map((o) => SKILLS.indexOf(o as (typeof SKILLS)[number]));
    return adultos.filter((p) => {
      if (!lo.believer(p)) return false;
      let best = 0;
      let lvl = -1;
      for (let k = 0; k < SKILLS.length; k++) {
        const l = pe.skillLevel(p, k);
        if (l > lvl) {
          lvl = l;
          best = k;
        }
      }
      return ks.includes(best);
    });
  }

  poderEra(): PoderRenglon | null {
    const era = eraDe(this.sim);
    if (era < ERA_CRECE) return null;
    return { texto: fill(DIOSES_MD7.poderEra, { era: DIOSES_MD7.erasCorto[era] ?? String(era + 1) }), n: PODER_POR_ERA * (era - ERA_CRECE + 1) };
  }

  vista(esfera: number): number {
    return VISTA_DE[esfera] ?? 0;
  }

  /** Una vez por día: nacen los de las eras alcanzadas (con su obra) y cuentan sus días para despertar. */
  dia(adultos: number[]): void {
    const era = eraDe(this.sim);
    if (era < ERA_CRECE && !this.mod.st.nacidos.length) return; // antes del Bronce: solo esto, nada se lee ni se escribe
    for (const def of ESFERAS_ERA) {
      const e = this.espirituDe(def.esfera);
      if (e < 0) {
        if (era >= def.era) {
          const ob = this.obra(def);
          if (ob) this.nacer(def, ob, era);
        }
        continue;
      }
      this.contar(def, e, adultos);
    }
  }

  faltas(adultos: number[]): { espiritu: number; nombre: string; falta: string[]; dias: number }[] {
    const out: { espiritu: number; nombre: string; falta: string[]; dias: number }[] = [];
    const lo = this.mod.lore;
    if (!lo) return out;
    const F = DIOSES_MD7.falta;
    for (const n of this.mod.st.nacidos) {
      const e = n[1];
      const def = this.defDe(e);
      if (!def || this.mod.despierto(e) || this.mod.credoDe(e) >= 0) continue;
      const falta: string[] = [];
      if (!this.obra(def)) falta.push(fill(F.obra, { obra: upperFirst(DIOSES_MD7.obra[def.esfera]) }));
      const hace = Math.max(1, Math.min(DESPIERTA_CREYENTES, Math.ceil(adultos.length / 3)));
      const f = this.fieles(e, adultos) ?? [];
      if (f.length < hace) falta.push(fill(F.creyentes, { n: hace - f.length, fieles: DIOSES_MD7.fieles[def.esfera] }));
      const dias = DESPIERTA_DIAS - n[3];
      if (!falta.length) falta.push(fill(F.dias, { n: dias }));
      out.push({ espiritu: e, nombre: this.mod.nombre(e), falta, dias });
    }
    return out;
  }

  // -------------------------------------------------------------- nacer y despertar

  /** Nace el espíritu de la esfera de una era: nombre en la lengua de la colonia, su mito y su favor de la obra nueva. */
  private nacer(def: EsferaEraDef, ob: { pos: number; desde: number; texto: string }, era: number): void {
    const sim = this.sim;
    const lo = loreOf(sim);
    if (!lo) return;
    const mod = this.mod;
    const r = this.rng;
    const idx = ESF_INDEX.get(def.esfera)!;
    const d0 = ESFERAS_DEF[idx];
    const ep = `${d0.epiteto[r.int(d0.epiteto.length)]} ${d0.epitetoFin[r.int(d0.epitetoFin.length)]}`;
    const fem = spiritFem(ep);
    const otros = lo.st.spirits;
    const nm = this.nombreNuevo(r, fem, otros);
    const formas = d0.forma.filter((f) => !(fem ? /^un (gigante|enano|viejo|anciano|hombre|herrero)\b/ : /^una (anciana|vieja|mujer|madre|abuela)\b/).test(f));
    const fo = (formas.length ? formas : d0.forma)[r.int(formas.length || d0.forma.length)];
    const mi = `Dicen que ${nm.spanish ? `${nm.word}, ${nm.spanish},` : nm.word} ${d0.origen[r.int(d0.origen.length)]}. Por eso ${d0.costumbre[r.int(d0.costumbre.length)]}.`;
    const sp: Spirit = { n: nm.word, ep, fo, mi: mi.slice(0, 230), es: [idx], te: r.int(TEMPERAMENTOS.length), fa: DESPIERTA_FAVOR, se: 0, ue: "", ut: -1 };
    otros.push(sp);
    const e = otros.length - 1;
    mod.registrar();
    mod.st.nacidos.push([idx, e, mod.dia, 0]);
    const obra = DIOSES_MD7.obra[def.esfera];
    const v = { dios: sp.n, ep, era: eraNombre(era), obra, esfera: ESFERA_LABEL[def.esfera], fieles: DIOSES_MD7.fieles[def.esfera] };
    sim.say(fill(DIOSES_MD7.naceBarra, v).slice(0, 120));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: `dios:nace:${def.esfera}`, x: fill(DIOSES_MD7.naceCronica, v).slice(0, 100) });
    sim.addCard({
      title: DIOSES_MD7.naceTitulo,
      text: fill(DIOSES_MD7.naceTexto, v).slice(0, 230),
      options: [],
      gravity: "buena",
      cause: `${fill(DIOSES_MD7.porque[0], v)} ${sp.mi}`.slice(0, 230),
      source: `dios:nace:${def.esfera}`,
      spiritId: e,
      lugar: ob.pos,
    });
    mod.luz(e, ob.pos, DIA * 2);
    mod.version++;
  }

  /** Nombre del espíritu nuevo: en la lengua de la colonia (sin repetir comienzo con otro espíritu), o de sílabas. */
  private nombreNuevo(r: Rng, fem: boolean, otros: readonly Spirit[]): { word: string; spanish?: string } {
    const lengua = this.sim.lengua;
    const libre = (w: string) => !otros.some((o) => o.n === w || spiritPrefix(o.n) === spiritPrefix(w));
    if (lengua) {
      const base = r.nextU32();
      for (let j = 0; j < 64; j++) {
        const sd = (base + Math.imul(j, 0x9e3779b1)) >>> 0;
        const c = lengua.name(0, "espiritu", sd);
        const genero = !c.spanish || !/^(el|la) /.test(c.spanish) || c.spanish.startsWith(fem ? "la " : "el ");
        if (!lengua.isUsed(c.word) && !lengua.blocked?.(c.word) && genero && libre(c.word)) return lengua.fresh(0, "espiritu", sd);
      }
      return lengua.fresh(0, "espiritu", base);
    }
    let w = "";
    for (let t = 0; t < 12 && (!w || !libre(w) || w.length < 4 || w.length > 10); t++) {
      const n = 2 + (r.int(4) === 0 ? 1 : 0);
      w = "";
      for (let k = 0; k < n; k++) w += SILABAS.inicio[r.int(SILABAS.inicio.length)] + SILABAS.vocal[r.int(SILABAS.vocal.length)] + (k === n - 1 || r.int(2) ? SILABAS.final[r.int(SILABAS.final.length)] : "");
      w = upperFirst(w);
    }
    return { word: w };
  }

  /** Cuenta los días con todo junto (obra en pie, creyentes de su oficio, favor) y despierta al que llega. */
  private contar(def: EsferaEraDef, e: number, adultos: number[]): void {
    const mod = this.mod;
    const n = mod.st.nacidos.find((x) => x[1] === e);
    if (!n || mod.despierto(e) || mod.credoDe(e) >= 0) return; // de un credo: despierta por el camino de siempre
    const sp = mod.lore?.st.spirits[e];
    const ob = this.obra(def);
    const f = ob ? (this.fieles(e, adultos) ?? []) : [];
    const hace = Math.max(1, Math.min(DESPIERTA_CREYENTES, Math.ceil(adultos.length / 3)));
    const ok = !!ob && f.length >= hace;
    // La obra en uso lo sostiene: mientras está en pie con sus creyentes, su favor no baja de 30 (la tradición lo
    // enfría 2 por día, y a un espíritu nuevo nadie le lee señales todavía).
    if (ok && sp && sp.fa < DESPIERTA_FAVOR) sp.fa = DESPIERTA_FAVOR;
    if (!ok) {
      if (n[3] !== 0) {
        n[3] = 0;
        mod.version++;
      }
      return;
    }
    n[3]++;
    if (n[3] < DESPIERTA_DIAS) return;
    n[3] = 0;
    const sim = this.sim;
    const v = { era: eraNombre(def.era), obra: upperFirst(DIOSES_MD7.obra[def.esfera]), fieles: DIOSES_MD7.fieles[def.esfera] };
    const P = DIOSES_MD7.porque;
    const cadena: Eslabon[] = [
      { hecho: (n[2] - 1) * DIA, causa: fill(P[0], v).slice(0, 120) },
      { hecho: ob!.desde, causa: fill(P[1], { ...v, n: Math.floor((sim.tick - ob!.desde) / DIA) }).slice(0, 120) },
      { hecho: sim.tick, causa: fill(P[2], { ...v, n: f.length }).slice(0, 120) },
      { hecho: sim.tick, causa: fill(P[3], { n: sp?.fa ?? 0 }) },
    ];
    mod.despertar(e, f.length, ob!, false, cadena);
  }
}

// ---------------------------------------------------------------------------------------------- las ofensas

/** Personas vivas (N0) en orden. */
function vivos(sim: Sim): number[] {
  const ag = sim.agents;
  const out: number[] = [];
  for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && ag.nameId[a] >= 0) out.push(ag.nameId[a]);
  return out.sort((x, y) => x - y);
}

function vivo(sim: Sim, p: number): boolean {
  if (p < 0) return false;
  const ag = sim.agents;
  for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === p) return ag.activity[a] !== Activity.Dead;
  return false;
}

/** Lo que publican las eras que ofende a un dios de una era (con su causa en palabras). */
function ofensaDe(sim: Sim, e: EventoEdad): EsferaDeEra | null {
  switch (e.k) {
    case "colada:molde_mojado":
    case "carbonera:ardio":
      return "fragua";
    case "gremio:secreto":
      // Lo publica el gremio al cerrar su taller (vive quien lo guarda) y al perderse con su último maestro (murió).
      return vivo(sim, e.persona) ? null : "oficio";
    case "tablilla:mojada":
    case "archivo:humo":
      return "letra";
    default:
      return null;
  }
}

/** Instala MD7 sobre los dioses ya instalados (al final de `installDioses`). */
export function instalarEras(mod: Dioses): DiosesEras {
  const sim = mod.sim;
  const er = new DiosesEras(mod);
  mod.erasHook = er;
  // Las ofensas de las esferas nuevas: lo que publican las eras. Sin un dios despierto de esa esfera, no hace nada.
  oirEdades(sim, (ev) => {
    if (!mod.st.dioses.length) return;
    const k = ofensaDe(sim, ev);
    if (k) mod.ofender(k, ev.causa.slice(0, 120) || DIOS_ESFERAS[k].ofensa, ev.persona, ev.casilla >= 0 ? ev.casilla : undefined);
  });
  // El juramento: romper un voto ante cualquier dios ofende también al dios de las promesas.
  const ofDios = mod.ofenderDios.bind(mod);
  mod.ofenderDios = (e, k, causa, persona, casilla, orden) => {
    ofDios(e, k, causa, persona, casilla, orden);
    if (k === "voto") {
      const j = er.espirituDe("juramento");
      if (j >= 0 && j !== e && mod.despierto(j)) ofDios(j, "juramento", causa, persona, casilla, orden);
    }
  };
  return er;
}

// ---------------------------------------------------------------------------------------------- los actos (actos.ts los llama)

function animo(mod: Dioses, ps: readonly number[], label: string, v: number, ticks: number): void {
  const ctx = eventsOf(mod.sim)?.ctx;
  if (!ctx) return;
  for (const p of ps) addMoodThought(ctx, p, label.slice(0, 40), v, Math.max(1, ticks));
}

function descanso(mod: Dioses, p: number, ticks: number, motivo: string): void {
  const ctx = eventsOf(mod.sim)?.ctx;
  if (!ctx || p < 0) return;
  ctx.st.rests.set(p, { u: mod.sim.tick + Math.max(1, ticks), m: motivo.slice(0, 120) });
}

const escala = (n: number, pct: number) => Math.max(1, Math.round((n * pct) / 100));

/** El favor de una esfera de era (`mult` 2 para el generoso). Ánimo de los suyos o de todos; nada crea bienes. */
export function favorEra(mod: Dioses, d: DiosG, esf: EsferaDeEra, mult: number): { que: string; lugar: number } {
  const def = DIOS_ESFERAS[esf];
  const T = DIOSES_MD7.animo;
  const dur = TICKS_PER_SEASON * mult;
  const fieles = mod.fieles(d.espiritu);
  const lugar = mod.altarDe(d.espiritu)?.pos ?? -1;
  switch (esf) {
    case "fragua":
      animo(mod, fieles, T.colada, 3, dur);
      break;
    case "juramento":
      animo(mod, vivos(mod.sim), T.palabra, 2, dur);
      break;
    case "oficio":
      animo(mod, fieles, T.mano, 3, dur);
      break;
    case "letra":
      animo(mod, fieles, T.letras, 3, dur);
      break;
  }
  return { que: def.favor.texto, lugar };
}

/** El castigo espejo de una esfera de era (fuerza `pct` de la dificultad). Local, reversible; nadie muere. */
export function castigoEra(mod: Dioses, d: DiosG, esf: EsferaDeEra, o: OfensaG, pct: number): { que: string; lugar: number } {
  const def = DIOS_ESFERAS[esf];
  const T = DIOSES_MD7.animo;
  const dias = (n: number) => escala(n, pct) * DIA;
  const fieles = mod.fieles(d.espiritu);
  const lugar = o.casilla !== undefined && o.casilla >= 0 ? o.casilla : (mod.altarDe(d.espiritu)?.pos ?? -1);
  switch (esf) {
    case "fragua":
      descanso(mod, o.persona, dias(1), DIOSES_MD7.descanso.quemado);
      animo(mod, fieles, T.horno, -2, dias(2));
      break;
    case "juramento":
      animo(mod, vivos(mod.sim), T.pesa, -3, dias(3));
      break;
    case "oficio":
      animo(mod, fieles, T.tiembla, -3, dias(3));
      break;
    case "letra":
      if (o.persona >= 0) animo(mod, [o.persona], T.borran, -3, dias(3));
      animo(mod, fieles.filter((p) => p !== o.persona), T.borran, -2, dias(3));
      break;
  }
  return { que: def.castigo.texto, lugar };
}

/** El milagro de una esfera de era (o lo que hace su avatar). Devuelve lo que pasó, en una línea. */
export function milagroEra(mod: Dioses, d: DiosG, esf: EsferaDeEra): string {
  const def = DIOS_ESFERAS[esf];
  const sim = mod.sim;
  switch (esf) {
    case "fragua": {
      const sa = stoneAgeOf(sim);
      if (sa) for (let h = 0; h < sa.hearthFuel.length; h++) if (sa.hearthFuel[h] > 0) sa.hearthFuel[h] += DIA;
      break;
    }
    case "juramento":
      for (const x of mod.st.dioses) for (const v of x.votos) v.plazo += TICKS_PER_SEASON / DIA;
      break;
    case "oficio":
      animo(mod, mod.fieles(d.espiritu), DIOSES_MD7.animo.mano, 3, TICKS_PER_SEASON);
      break;
    case "letra":
      mod.efecto("aviso", d.espiritu, TICKS_PER_SEASON, "director");
      break;
  }
  return def.milagro.texto;
}
