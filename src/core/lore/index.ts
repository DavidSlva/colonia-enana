/**
 * Tradición oral y espíritus de la roca (fase 3, era 1). Decisión: docs/decisiones.md,
 * "Fase 3: tradición oral y espíritus de la roca". Datos y gramáticas: src/content/tradicion.ts.
 *
 * Relatos
 *  - Cada hecho notable de la crónica (importancia >= 2, sin encargos) y cada muerte se vuelve un
 *    relato. Lo saben los protagonistas y quienes lo vieron, cada uno con su fidelidad (0..100).
 *  - Cada cuarto de día, con una probabilidad que baja con los años del hecho, alguien lo cuenta: entre
 *    dos que lo saben habla el mayor, y entre tres oyentes se prefiere al que no lo sabe y al más
 *    joven. El oyente se queda con la fidelidad del que cuenta menos una pérdida (menos si el que
 *    cuenta valora la tradición o tiene trato social). Sin contarse, la memoria se gasta despacio.
 *  - Según la fidelidad, el texto pasa por cuatro etapas: fiel, exagerado, confuso (los nombres se
 *    borran y se lo atribuye a un espíritu) y mito.
 *  - Un relato que nadie cuenta en 60 días empieza a olvidarse; si muere o olvida el último que lo
 *    sabe, se pierde (queda en la crónica que se perdió).
 *  - Oír un relato por primera vez deja un pensamiento según su tono; saber varios relatos de orgullo
 *    o de miedo deja un pensamiento diario. Un relato muy contado empuja un valor de la cultura.
 *
 * Espíritus
 *  - Tres por colonia, generados con la semilla (flujo "espiritus"), que se reparten TODAS las esferas.
 *  - Los eventos de SENALES se leen como señales: suben o bajan el favor que la colonia le atribuye al
 *    espíritu de esa esfera. No hay magia: el favor solo cambia creencias, devoción y ánimo.
 *  - Devoción por enano (0..100, base por piedad y el valor fe). Creyente >= 50. Cada enano venera al
 *    espíritu de la esfera de su mejor oficio. Los creyentes temen al espíritu enojado y se alegran con
 *    el complacido. Las ofrendas (efecto "ofrenda") suben el favor y satisfacen la necesidad de fe.
 *
 * Determinismo: azar solo de sim.stream("tradicion") (y "espiritus" al generar); personas en orden del
 * roster (orden de agente); enteros. Todo el estado está en LoreState (bloque "tradicion").
 */
import type { Sim } from "../sim";
import { Activity, Tier } from "../agents";
import type { Rng } from "../rng";
import { SEASONS, TICKS_PER_DAY, TICKS_PER_YEAR, dateOf } from "../calendar";
import { SKILLS } from "../people/api";
import { F, N, NEED_MAX, NUM_FACETS, NUM_NEEDS, NUM_VALUES, V, VALUES } from "../people/data";
import type { Efecto, EventoPlantilla, Esfera, Gravedad, Tono } from "../../content/types";
import { ESFERAS, ESFERAS_DE_SIEMPRE } from "../../content/types";
import {
  ANONIMOS,
  ATRIBUCION,
  ESFERAS_DEF,
  ESFERA_DE_OFICIO,
  ESFERA_LABEL,
  ETAPAS,
  EXAGERACION,
  NUM_ESPIRITUS,
  PENSAMIENTO_RELATO,
  SENALES,
  SILABAS,
  TEMPERAMENTOS,
  TONOS,
  VALOR_DE_FAMILIA,
  VALOR_DE_TONO,
} from "../../content/tradicion";
import type { EventsCtx } from "../events/ctx";
import type { ChronicleEntry } from "../events/state";
import { TEMPLATES, chronicle } from "../events/director";
import { METAS } from "../events/goals";
import { addMoodThought, targets, type EffectRun } from "../events/effects";
import { LoreState, type Spirit, type Story } from "./state";
import { HechoTipo } from "../cronica/api";
import { tituloSinDatos } from "../../content/voz";
import { espirituDe, mitoEnMemoria } from "./mitos";

export { LoreState, LORE_FORMAT, type Spirit, type Story } from "./state";
export { mitoDe, mitoEnMemoria, espirituDe, temaDe, pesoDeLeyenda, esLeyenda, leyendas, UMBRAL_LEYENDA, memoriaDelPueblo, parteDe, heroeDelOrigen, TOPE_PARTE, type Mito, type MemoriaDelPueblo, type ParteLeyenda } from "./mitos";

export const LORE_BLOB = "tradicion";
/** Cada cuarto de día, dos ticks después del director (que corre cuando tick % 300 === 1). */
const LORE_PERIOD = 300;
const LORE_OFFSET = 298;
const MAX_STORIES = 40;
/** Relatos vivos como mucho por cada hecho repetido (plantilla); los siguientes se funden con el último. */
const MAX_SAME_EVENT = 2;
/**
 * Topes por clase de relato (REV3-02): sueños ("mito") y muertes ("muerte") no pasan por la crónica, así que
 * tienen su propio tope; con más, se olvida el más viejo de esa clase. Con 20 a 40 relatos vivos, 3 es ≤ 15 %.
 */
const MAX_DREAMS = 3;
const MAX_DEATH_STORIES = 3;
/** Relatos vivos como mucho por protagonista: con uno más, se olvida su relato más viejo (REV3-02). */
const MAX_PER_PERSON = 3;
/** Sueños vivos como mucho por soñador: el siguiente se funde con el último (lo vuelve a contar). */
const MAX_DREAMS_PER_PERSON = 2;
const MAX_LOST_TITLES = 12;
/** Devoción mínima de un creyente y máxima de un escéptico. */
const BELIEVER = 50;
const SKEPTIC = 25;
/** Favor desde el que un espíritu se cree enojado o complacido. */
export const ANGRY = -30;
export const PLEASED = 30;
/** Días sin contarse tras los que un relato empieza a olvidarse. */
const FORGET_AFTER_DAYS = 60;
/** Veces contado para empujar la cultura (6, 12, 24). */
const NUDGE_AT = [6, 12, 24];
const DAY = TICKS_PER_DAY;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const pick = <T>(list: readonly T[], id: number, salt = 0): T => list[(id * 7 + salt * 13) % list.length];
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ESFERA_INDEX = new Map<string, number>(ESFERAS.map((e, i) => [e, i]));
const VALUE_INDEX = new Map<string, number>(VALUES.map((v, i) => [v.id, i]));

// =============================================================================================
// Generación de espíritus
// =============================================================================================

function spiritName(r: Rng): string {
  const syl = (last: boolean) =>
    SILABAS.inicio[r.int(SILABAS.inicio.length)] + SILABAS.vocal[r.int(SILABAS.vocal.length)] + (last || r.int(2) ? SILABAS.final[r.int(SILABAS.final.length)] : "");
  const n = 2 + (r.int(4) === 0 ? 1 : 0);
  let s = "";
  for (let k = 0; k < n; k++) s += syl(k === n - 1);
  return upperFirst(s);
}

/**
 * Genera los espíritus de una colonia con el azar dado. Reparte todas las esferas entre ellos.
 * `namer` (fase 6): nombre en la lengua de la colonia para el espíritu k (sim.lengua.fresh), con su forma en
 * castellano para el mito; sin él, las sílabas de la fase 3.
 */
/** Primeras tres letras sin tildes (dos espíritus de la misma colonia no las comparten: REV6-08). */
export const spiritPrefix = (w: string) => w.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").slice(0, 3);
/** ¿El espíritu es femenino? Lo dice su epíteto ("la Madre de las Vetas"). */
export const spiritFem = (ep: string) => /^la /i.test(ep);
/** Forma que solo le va a un género ("una anciana", "un gigante"); las demás (animales, cosas) le van a cualquiera. */
function formaFits(fo: string, fem: boolean): boolean {
  if (/^una (anciana|vieja|mujer|madre|abuela)\b/.test(fo)) return fem;
  if (/^un (gigante|enano|viejo|anciano|hombre)\b/.test(fo)) return !fem;
  return true;
}

export function generateSpirits(
  r: Rng,
  count = NUM_ESPIRITUS,
  namer?: (index: number, accept: (n: { word: string; spanish?: string }) => boolean) => { word: string; spanish?: string },
): Spirit[] {
  const order = ESFERAS_DE_SIEMPRE.map((_, i) => i); // MD7: solo las diez de siempre (las de las eras nacen con su era)
  for (let i = order.length - 1; i > 0; i--) {
    const j = r.int(i + 1);
    const t = order[i];
    order[i] = order[j];
    order[j] = t;
  }
  const out: Spirit[] = [];
  for (let s = 0; s < count; s++) {
    const es = order.filter((_, j) => j % count === s);
    // Las sílabas de la fase 3 se sortean igual aunque haya lengua: así el azar del resto (forma, mito, temperamento)
    // no cambia y una semilla da los mismos espíritus que antes, solo con otro nombre.
    let old = spiritName(r);
    for (let tries = 0; tries < 10 && (out.some((o) => o.n === old) || old.length < 4 || old.length > 10); tries++) old = spiritName(r);
    const d0 = ESFERAS_DEF[es[0]];
    const d1 = ESFERAS_DEF[es[1] ?? es[0]];
    const ep = `${d0.epiteto[r.int(d0.epiteto.length)]} ${d0.epitetoFin[r.int(d0.epitetoFin.length)]}`;
    // Un solo género en todo lo que se dice del espíritu (REV6-08): el del epíteto manda sobre el nombre en castellano y
    // la forma. Con lengua, además, sin el mismo comienzo que otro espíritu de la colonia (Atidrú y Atiru).
    const fem = spiritFem(ep);
    const nm = namer
      ? namer(s, (c) => (!c.spanish || /^(el|la) /.test(c.spanish) === false || c.spanish.startsWith(fem ? "la " : "el ")) && !out.some((o) => spiritPrefix(o.n) === spiritPrefix(c.word)))
      : { word: old };
    const n = nm.word;
    const formas = d0.forma.filter((f) => formaFits(f, fem));
    const fo = (formas.length ? formas : d0.forma)[r.int(formas.length || d0.forma.length)];
    const mi = `Dicen que ${nm.spanish ? `${n}, ${nm.spanish},` : n} ${d0.origen[r.int(d0.origen.length)]}. Por eso ${d1.costumbre[r.int(d1.costumbre.length)]}.`;
    out.push({ n, ep, fo, mi, es, te: r.int(TEMPERAMENTOS.length), fa: 0, se: 0, ue: "", ut: -1 });
  }
  return out;
}

// =============================================================================================
// Módulo
// =============================================================================================

export class Lore {
  constructor(
    readonly ctx: EventsCtx,
    readonly st: LoreState,
    readonly rng: Rng,
  ) {}

  /** Fase 8d: azar de los relatos de antes de la colonia (flujo propio; existe solo si hay uno). */
  private get rngAntes(): Rng {
    return this.sim.stream("antepasados");
  }

  private get sim(): Sim {
    return this.ctx.sim;
  }

  // ---------------------------------------------------------------------------------------------
  // Consultas
  // ---------------------------------------------------------------------------------------------

  /** Espíritu dueño de una esfera (siempre hay uno: se reparten todas). */
  ownerOf(esfera: Esfera | number): number {
    const i = typeof esfera === "number" ? esfera : ESFERA_INDEX.get(esfera) ?? 0;
    const k = this.st.spirits.findIndex((s) => s.es.includes(i));
    return k < 0 ? 0 : k;
  }

  /** Devoción de base: piedad y el valor fe. */
  baseDevotion(p: number): number {
    const people = this.ctx.people;
    if (!people || p < 0 || p >= people.count) return 30;
    const piety = people.facet[p * NUM_FACETS + F.piedad];
    const fe = people.value[p * NUM_VALUES + V.fe];
    // 42 + ¾ de la piedad + ½ del valor fe (que ya trae la cultura del clan): con fe neutra, ~3 de cada 10
    // creen; un clan devoto (fe +25), más de la mitad; uno descreído (fe −25), casi nadie (antes, con 35 + ½
    // piedad, muchos clanes empezaban sin un solo creyente y las cartas de señales quedaban sin nadie que las leyera).
    return clamp(45 + Math.trunc(((piety - 50) * 3) / 4) + Math.trunc(fe / 2), 0, 100);
  }

  devotion(p: number): number {
    return this.st.devotion.get(p) ?? this.baseDevotion(p);
  }

  setDevotion(p: number, v: number): void {
    v = clamp(Math.round(v), 0, 100);
    if (v === this.baseDevotion(p)) this.st.devotion.delete(p);
    else this.st.devotion.set(p, v);
  }

  believer(p: number): boolean {
    return this.devotion(p) >= BELIEVER;
  }

  /** Espíritu que venera: el de la esfera de su mejor oficio (a igual nivel, el primero). */
  patron(p: number): number {
    const people = this.ctx.people;
    if (!people || p < 0 || p >= people.count) return 0;
    let best = 0;
    let lvl = -1;
    for (let k = 0; k < SKILLS.length; k++) {
      const l = people.skillLevel(p, k);
      if (l > lvl) {
        lvl = l;
        best = k;
      }
    }
    return this.ownerOf(ESFERA_DE_OFICIO[SKILLS[best]] ?? "piedra");
  }

  /** Fidelidad con que `p` sabe el relato (-1 = no lo sabe). */
  fidelity(s: Story, p: number): number {
    const k = s.k.indexOf(p);
    return k < 0 ? -1 : s.f[k];
  }

  maxFidelity(s: Story): number {
    let m = 0;
    for (const f of s.f) if (f > m) m = f;
    return m;
  }

  /** Relatos que sabe cada persona (caché: se rehace cuando cambia quién sabe qué o cambia el tick). */
  private known = new Map<number, number>();
  private knownTick = -1;
  private knownDirty = true;

  storiesKnownBy(p: number): number {
    if (this.knownDirty || this.knownTick !== this.ctx.tick) {
      this.known.clear();
      for (const s of this.st.stories) if (!s.a) for (const q of s.k) this.known.set(q, (this.known.get(q) ?? 0) + 1);
      this.knownDirty = false;
      this.knownTick = this.ctx.tick;
    }
    return this.known.get(p) ?? 0;
  }

  /** Avisa que cambió quién sabe qué (para la caché de storiesKnownBy). */
  touch(): void {
    this.knownDirty = true;
  }

  inDanger(s: Story): boolean {
    return s.k.length > 0 && s.k.length <= 2 && this.ctx.metrics.get("poblacion") > s.k.length + 1;
  }

  deformed(s: Story): boolean {
    if (s.k.length < 2 || s.m) return false;
    let lo = 100;
    let hi = 0;
    for (const f of s.f) {
      if (f < lo) lo = f;
      if (f > hi) hi = f;
    }
    return hi - lo >= 25;
  }

  custodian(p: number): boolean {
    for (const s of this.st.stories) if (!s.a && this.inDanger(s) && s.k.includes(p)) return true;
    return false;
  }

  private matchesStory(s: Story, tono: Tono | "cualquiera", estado?: "deformado" | "en_peligro"): boolean {
    // Fase 8d: el relato de antes es heredado, no vivido: no cuenta para el director ni para la era.
    if (s.a) return false;
    if (tono !== "cualquiera" && TONOS[s.to] !== tono) return false;
    if (estado === "deformado" && !this.deformed(s)) return false;
    if (estado === "en_peligro" && !this.inDanger(s)) return false;
    return s.k.length > 0;
  }

  countStories(tono: Tono | "cualquiera", estado?: "deformado" | "en_peligro"): number {
    let n = 0;
    for (const s of this.st.stories) if (this.matchesStory(s, tono, estado)) n++;
    return n;
  }

  spiritMood(m: "enojado" | "complacido" | "cualquiera"): boolean {
    if (m === "cualquiera") return this.st.spirits.length > 0;
    return this.st.spirits.some((s) => (m === "enojado" ? s.fa <= ANGRY : s.fa >= PLEASED));
  }

  // ---------------------------------------------------------------------------------------------
  // Textos
  // ---------------------------------------------------------------------------------------------

  stageOf(fid: number, s?: Story): number {
    if (s?.m) return ETAPAS.length - 1;
    for (let k = 0; k < ETAPAS.length; k++) if (fid >= ETAPAS[k].min) return k;
    return ETAPAS.length - 1;
  }

  /** Versión del relato con esa fidelidad. Determinista (sin azar: depende del id del relato). */
  storyText(s: Story, fid: number): string {
    if (s.m) return s.x;
    const tono = TONOS[s.to];
    const stage = this.stageOf(fid);
    // Desde la etapa confusa, el espíritu es el del tema del hecho (mejora 2 de "Pulir la historia"): no el guardado en `s`,
    // que solo pesa en el credo y los dioses y no cambia.
    const e = stage >= 2 ? this.st.spirits[espirituDe(this, s)]?.n ?? "la montaña" : "";
    if (stage === 0) return s.x;
    if (stage === 1) return `${s.x} ${pick(EXAGERACION[tono], s.id)}`;
    if (stage === 2) {
      let x = s.x;
      const anon = pick(ANONIMOS, s.id, 1);
      for (const p of s.p) {
        const name = this.sim.names[p];
        if (name) x = x.split(name).join(anon);
      }
      return `${upperFirst(x)} ${pick(ATRIBUCION, s.id, 2).replace("{e}", e)}`;
    }
    // El mito recuerda algo: un detalle verdadero y otro torcido (src/core/lore/mitos.ts). Las frases fijas de MITO quedan
    // solo para medir que ya no salen.
    return mitoEnMemoria(this, s)?.texto ?? s.x;
  }

  // ---------------------------------------------------------------------------------------------
  // Relatos: nacimiento, transmisión y olvido
  // ---------------------------------------------------------------------------------------------

  private living(): number[] {
    const m = this.ctx.metrics;
    const out: number[] = [];
    for (let k = 0; k < m.rosterN; k++) if (m.rosterPerson[k] >= 0) out.push(m.rosterPerson[k]);
    return out;
  }

  private addStory(s: Omit<Story, "id" | "n" | "v" | "c" | "u">): Story {
    const story: Story = { ...s, id: this.st.nextStory++, n: 0, v: -1, c: 0, u: this.ctx.tick };
    this.touch();
    this.st.stories.push(story);
    // Nadie protagoniza más de MAX_PER_PERSON relatos vivos: con uno más, se olvida su relato más viejo.
    const who = story.p[0];
    if (who !== undefined && who >= 0) {
      let n = 0;
      let old = -1;
      this.st.stories.forEach((x, k) => {
        if (x === story || x.m || x.p[0] !== who) return;
        n++;
        if (old < 0 || x.t < this.st.stories[old].t) old = k;
      });
      if (n >= MAX_PER_PERSON && old >= 0) this.lose(old);
    }
    // Fase 8d: los relatos de antes (`a`) no cuentan para el tope ni se olvidan por él.
    let antiguos = 0;
    for (const x of this.st.stories) if (x.a) antiguos++;
    if (this.st.stories.length - antiguos > MAX_STORIES) {
      // Se olvida el que menos gente sabe (a igualdad, el menos importante y el más viejo).
      let w = -1;
      const score = (x: Story) => x.k.length * 10 + x.i * 3;
      for (let k = 0; k < this.st.stories.length - 1; k++) if (!this.st.stories[k].a && (w < 0 || score(this.st.stories[k]) < score(this.st.stories[w]))) w = k;
      if (w >= 0) this.lose(w);
    }
    return story;
  }

  /** Con más de `max` relatos vivos del hecho `e`, se olvida el más viejo (el de `t` menor). */
  private capKind(e: string, max: number): void {
    for (;;) {
      let n = 0;
      let old = -1;
      this.st.stories.forEach((x, k) => {
        if (x.e !== e || x.m) return;
        n++;
        if (old < 0 || x.t < this.st.stories[old].t) old = k;
      });
      if (n <= max || old < 0) return;
      this.lose(old);
    }
  }

  private lose(index: number): void {
    const s = this.st.stories[index];
    this.st.stories.splice(index, 1);
    this.touch();
    this.st.lost++;
    this.st.lostTitles.push(s.ti);
    if (this.st.lostTitles.length > MAX_LOST_TITLES) this.st.lostTitles.shift();
    // Fase 8d: el relato de antes se anota solo en la crónica (no en la memoria del director, que elige los sucesos).
    if (s.a) this.sim.cronica?.record({ t: this.ctx.tick, k: HechoTipo.Otro, i: 2, s: "antes:olvido", x: `Ya nadie recuerda el relato «${s.ti}». Con él se fue lo que se sabía de los de antes.` });
    else chronicle(this.ctx, `Ya nadie recuerda el relato «${s.ti}».`, 1, "relato_perdido", []);
    this.sim.say(`Ya nadie recuerda «${tituloSinDatos(s.ti)}».`);
  }

  /** La crónica avisa cada línea nueva (director y encargos). */
  onChronicle(c: ChronicleEntry): void {
    const t = TEMPLATES.get(c.e);
    const sph = SENALES[c.e];
    if (t && sph) this.sign(sph, t.gravedad, c.e);
    if (c.i < 2 || c.e.startsWith("enc_") || c.e === "relato_perdido") return;
    const meta = METAS.get(c.e);
    if (!t && !meta) return;
    let to: Tono = "orgullo";
    if (t) {
      to = t.gravedad === "buena" ? "orgullo" : t.gravedad === "neutra" ? "asombro" : "miedo";
      if (/entierro|difunto|muerte/.test(c.e)) to = "pena";
      if (t.familia === "arrebato" && t.gravedad === "mala") to = "pena";
    }
    const s = sph ? this.ownerOf(sph) : c.e.length % Math.max(1, this.st.spirits.length);
    const p = c.p.filter((x) => x >= 0);
    this.ctx.metrics.refresh();
    const k: number[] = [];
    const f: number[] = [];
    for (const q of this.living()) {
      if (p.includes(q)) {
        k.push(q);
        f.push(100);
      } else if (c.i >= 3 || this.rng.int(2) === 0) {
        k.push(q);
        f.push(c.i >= 3 ? 90 : 85);
      }
    }
    if (k.length === 0) return;
    // Repetidos (el quinto derrumbe): con MAX_SAME_EVENT relatos vivos del mismo hecho, el nuevo no hace relato
    // propio; se funde con el más reciente ("otra vez la sala grande…"), que gana testigos y vuelve a estar fresco.
    if (t) {
      let last: Story | null = null;
      let same = 0;
      for (const x of this.st.stories)
        if (x.e === c.e && !x.m) {
          same++;
          last = x;
        }
      if (last && same >= MAX_SAME_EVENT) {
        for (let j = 0; j < k.length; j++) {
          const at = last.k.indexOf(k[j]);
          if (at < 0) {
            last.k.push(k[j]);
            last.f.push(f[j]);
          } else if (f[j] > last.f[at]) last.f[at] = f[j];
        }
        last.u = this.ctx.tick;
        this.touch();
        return;
      }
    }
    const base = t ? fillTitle(this.sim, t.titulo.replace("{espiritu}", this.st.spirits[s]?.n ?? "los espíritus"), p) : meta!.titulo;
    const ti = this.uniqueTitle(base, p, c.t);
    this.addStory({ e: c.e, fam: t ? t.familia : "hito", t: c.t, x: c.x, ti, to: TONOS.indexOf(to), i: c.i, s, p, k, f, m: 0 });
  }

  /**
   * Fase 6d: un suceso raro se vuelve relato (lo saben los protagonistas y, como con los hechos notables, la mitad de
   * los demás; todos si es de importancia 3), con su mito propio para cuando se deforme del todo.
   */
  /**
   * Fase 8d: un relato de antes de la colonia (el de los antepasados, src/core/historia/antepasados.ts). Lo saben todos
   * los vivos con fidelidad `fid`; id 0 y su propio flujo de azar (`a`), así no mueve el azar de los demás relatos.
   * Sin espíritu (`s` = −1: lo guarda "la montaña"), así no pesa en el credo de la sociedad.
   * Solo uno: si ya hay, no hace nada.
   */
  relatoAntiguo(r: { e: string; x: string; ti: string; tono: Tono; fid: number; my: string }): Story | null {
    if (this.st.stories.some((x) => x.a)) return null;
    // Los vivos N0 leídos de los colonos (sin metrics.refresh: refrescar aquí cambia cuándo se barre el mapa).
    const ag = this.sim.agents;
    const k: number[] = [];
    for (let i = 0; i < ag.count; i++) if (ag.tier[i] === Tier.Detailed && ag.activity[i] !== Activity.Dead && ag.nameId[i] >= 0) k.push(ag.nameId[i]);
    if (k.length === 0) return null;
    // Ya es una enseñanza del clan desde hace generaciones (la tradición: VALOR_DE_FAMILIA.antepasados): sus empujones a
    // la cultura ya están dados en quienes llegan, así que contarlo no vuelve a empujar (c = todos los NUDGE_AT).
    const v = VALUE_INDEX.get(VALOR_DE_FAMILIA.antepasados?.[r.tono] ?? "tradicion") ?? V.tradicion;
    const story: Story = { id: 0, e: r.e, fam: "antepasados", t: this.ctx.tick, x: r.x, ti: r.ti, to: TONOS.indexOf(r.tono), i: 3, s: -1, p: [], k, f: k.map(() => r.fid), n: 0, v, c: NUDGE_AT.length, m: 0, u: this.ctx.tick, my: r.my, a: 1 };
    this.st.stories.push(story);
    this.touch();
    void this.rngAntes; // crea el flujo ahora: se guarda con la partida desde el día 0
    return story;
  }

  rareStory(r: { e: string; x: string; ti: string; tono: Tono; i: number; p: number[]; my: string }): void {
    this.ctx.metrics.refresh();
    const k: number[] = [];
    const f: number[] = [];
    for (const q of this.living()) {
      if (r.p.includes(q)) {
        k.push(q);
        f.push(100);
      } else if (r.i >= 3 || this.rng.int(2) === 0) {
        k.push(q);
        f.push(r.i >= 3 ? 90 : 85);
      }
    }
    if (k.length === 0) return;
    const s = r.e.length % Math.max(1, this.st.spirits.length);
    const ti = this.uniqueTitle(r.ti, r.p, this.ctx.tick);
    this.addStory({ e: r.e, fam: "rareza", t: this.ctx.tick, x: r.x, ti, to: TONOS.indexOf(r.tono), i: r.i, s, p: r.p, k, f, m: 0, my: r.my });
  }

  /**
   * Título que no repita el de otro relato vivo ni el de uno perdido hace poco: "¡Derrumbe!", luego
   * "¡Derrumbe! (Elva, año 3)" con el protagonista y el año; si aún se repite, con la estación.
   */
  private uniqueTitle(base: string, p: readonly number[], tick: number): string {
    const taken = (x: string) => this.st.stories.some((s) => s.ti === x) || this.st.lostTitles.includes(x);
    if (!taken(base)) return base;
    const d = dateOf(tick);
    const who = p.length > 0 && this.sim.names[p[0]] ? `${this.sim.names[p[0]].split(" ")[0]}, ` : "";
    const withYear = `${base} (${who}año ${d.year})`;
    if (!taken(withYear)) return withYear;
    const withSeason = `${base} (${who}${SEASONS[d.season]} del año ${d.year})`;
    return taken(withSeason) ? `${withSeason} · ${this.st.nextStory}` : withSeason;
  }

  private deathStories(): void {
    const deaths = this.ctx.st.deaths;
    if (deaths.size <= this.st.deathsSeen) return;
    let idx = 0;
    const people = this.ctx.people;
    for (const [p, t] of deaths) {
      if (idx++ < this.st.deathsSeen) continue;
      const name = this.sim.names[p];
      if (!name) continue;
      let cause = "";
      try {
        cause = people ? people.card(p).death?.cause ?? "" : "";
      } catch {
        cause = "";
      }
      const x = cause ? `${name} murió de ${cause}.` : `${name} murió.`;
      const k: number[] = [];
      const f: number[] = [];
      for (const q of this.living()) {
        k.push(q);
        f.push(90);
      }
      if (k.length > 0) {
        this.addStory({ e: "muerte", fam: "muerte", t, x, ti: this.uniqueTitle(`La muerte de ${name}`, [], t), to: TONOS.indexOf("pena"), i: 2, s: this.ownerOf("muerte"), p: [p], k, f, m: 0 });
        this.capKind("muerte", MAX_DEATH_STORIES);
      }
    }
    this.st.deathsSeen = deaths.size;
  }

  /** Probabilidad (por mil, por pasada) de que alguien cuente el relato. Baja con los años del hecho. */
  tellChance(s: Story): number {
    const base = s.i >= 3 ? 80 : 40;
    let years = Math.floor((this.ctx.tick - s.t) / TICKS_PER_YEAR);
    if (s.i >= 3) years = Math.floor(years / 2);
    let pct = Math.floor((base * 4) / (4 + years * years));
    if (this.ctx.flag("costumbre_cuentos")) pct *= 2;
    return Math.max(1, pct);
  }

  /** Pérdida al contar: menos si quien cuenta valora la tradición o tiene trato social. */
  private loss(teller: number, max: number, rng: Rng = this.rng): number {
    const people = this.ctx.people;
    let bonus = 0;
    if (people && teller < people.count) {
      if (people.value[teller * NUM_VALUES + V.tradicion] >= 20) bonus++;
      if (people.skillLevel(teller, SKILLS.indexOf("social")) >= 6) bonus++;
    }
    return Math.max(0, 1 + rng.int(max) - bonus);
  }

  /** `listener` oye el relato con fidelidad `fid`. Devuelve true si no lo sabía. */
  private hear(s: Story, listener: number, fid: number): boolean {
    fid = clamp(fid, 1, 100);
    const k = s.k.indexOf(listener);
    if (k >= 0) {
      if (fid > s.f[k]) s.f[k] = fid;
      return false;
    }
    s.k.push(listener);
    s.f.push(fid);
    this.touch();
    if (s.a) return true; // fase 8d: el de antes se aprende sin pensamiento (no mueve el ánimo ni la partida)
    const th = PENSAMIENTO_RELATO[TONOS[s.to]];
    addMoodThought(this.ctx, listener, th.label, th.v, DAY);
    return true;
  }

  private told(s: Story): void {
    s.n++;
    s.u = this.ctx.tick;
    if (s.c < NUDGE_AT.length && s.n >= NUDGE_AT[s.c]) this.nudge(s);
  }

  /** Un relato muy contado empuja un valor de la cultura y el de quienes lo saben. */
  private nudge(s: Story): void {
    const people = this.ctx.people;
    s.c++;
    if (s.v < 0) {
      const tono = TONOS[s.to];
      const id = s.m || s.fam === "mito" || this.maxFidelity(s) < ETAPAS[2].min ? "fe" : VALOR_DE_FAMILIA[s.fam]?.[tono] ?? VALOR_DE_TONO[tono];
      s.v = VALUE_INDEX.get(id) ?? V.tradicion;
      this.sim.say(`«${tituloSinDatos(s.ti)}» ya es una enseñanza del clan.`);
    }
    if (!people) return;
    people.culture[s.v] = clamp(people.culture[s.v] + 1, -40, 40);
    for (const p of s.k) if (p < people.count) people.value[p * NUM_VALUES + s.v] = clamp(people.value[p * NUM_VALUES + s.v] + 1, -50, 50);
  }

  /** Alguien cuenta el relato: habla el mayor de dos que lo saben; escucha el más joven de tres. */
  private tellOnce(s: Story, living: readonly number[], rng: Rng = this.rng): void {
    const people = this.ctx.people;
    const age = (p: number) => (people && p < people.count ? people.ageOf(p) : 0);
    let ti = rng.int(s.k.length);
    if (s.k.length > 1) {
      const t2 = rng.int(s.k.length);
      if (age(s.k[t2]) > age(s.k[ti])) ti = t2;
    }
    const teller = s.k[ti];
    let listener = -1;
    let lKnows = true;
    for (let tries = 0; tries < 3; tries++) {
      const q = living[rng.int(living.length)];
      if (q === teller) continue;
      const knows = s.k.includes(q);
      if (listener < 0 || (lKnows && !knows) || (lKnows === knows && age(q) < age(listener))) {
        listener = q;
        lKnows = knows;
      }
    }
    if (listener < 0) return;
    this.hear(s, listener, s.f[ti] - this.loss(teller, 6, rng));
    this.told(s);
  }

  // ---------------------------------------------------------------------------------------------
  // Espíritus: señales
  // ---------------------------------------------------------------------------------------------

  /** Un evento se lee como señal del espíritu de esa esfera. */
  sign(esfera: Esfera, g: Gravedad, eventId: string): void {
    const k = this.ownerOf(esfera);
    const sp = this.st.spirits[k];
    if (!sp) return;
    let d = g === "buena" ? 8 : g === "neutra" ? 2 : g === "mala" ? -8 : -15;
    d = this.temper(sp, d);
    sp.fa = clamp(sp.fa + d, -100, 100);
    sp.se++;
    sp.ue = eventId;
    sp.ut = this.ctx.tick;
    this.ctx.metrics.refresh();
    let believers = 0;
    for (const p of this.living())
      if (this.believer(p)) {
        believers++;
        this.setDevotion(p, this.devotion(p) + 2);
      }
    if (believers > 0) this.sim.say(`Los devotos ven aquí la mano de ${sp.n}.`);
  }

  private temper(sp: Spirit, d: number): number {
    const te = TEMPERAMENTOS[sp.te]?.id;
    if (te === "generoso" && d > 0) return Math.trunc((d * 3) / 2);
    if (te === "celoso" && d < 0) return Math.trunc((d * 3) / 2);
    if (te === "caprichoso") return d + this.rng.int(9) - 4;
    return d;
  }

  // ---------------------------------------------------------------------------------------------
  // Pasada periódica
  // ---------------------------------------------------------------------------------------------

  run(): void {
    const ctx = this.ctx;
    ctx.metrics.refresh();
    this.touch();
    const st = this.st;
    // Los muertos (y los que bajaron a N1: no cuentan relatos) se llevan lo que sabían. Compacta en el lugar,
    // en O(n): con splice uno por uno, 10 000 N1 que dejan un relato costaban O(n²) (AUD3 #5).
    for (let i = st.stories.length - 1; i >= 0; i--) {
      const s = st.stories[i];
      let w = 0;
      for (let k = 0; k < s.k.length; k++)
        if (ctx.agentOf(s.k[k]) >= 0) {
          s.k[w] = s.k[k];
          s.f[w] = s.f[k];
          w++;
        }
      if (w < s.k.length) {
        s.k.length = w;
        s.f.length = w;
      }
      if (s.k.length === 0) this.lose(i);
    }
    this.deathStories();
    const living = this.living();
    if (living.length >= 2)
      for (const s of st.stories) if (!s.a && s.k.length > 0 && this.rng.int(1000) < this.tellChance(s)) this.tellOnce(s, living);
    // Fase 8d: los relatos de antes se cuentan con su propio azar (no mueven el de los demás).
    if (living.length >= 2)
      for (const s of st.stories) if (s.a && s.k.length > 0 && this.rngAntes.int(1000) < this.tellChance(s)) this.tellOnce(s, living, this.rngAntes);
    while (st.lastDay < ctx.day) {
      st.lastDay++;
      this.daily(st.lastDay, living);
    }
  }

  private daily(day: number, living: readonly number[]): void {
    const ctx = this.ctx;
    this.touch();
    const st = this.st;
    const now = ctx.tick;
    // Memoria que se gasta y olvido de lo que nadie cuenta.
    for (let i = st.stories.length - 1; i >= 0; i--) {
      const s = st.stories[i];
      const period = s.i >= 3 ? 12 : 6;
      for (let k = 0; k < s.f.length; k++) if ((day + s.id + k * 7) % period === 0 && s.f[k] > 5) s.f[k]--;
      if (now - s.u > FORGET_AFTER_DAYS * DAY)
        for (let k = s.k.length - 1; k >= 0; k--)
          if ((s.a ? this.rngAntes : this.rng).int(100) < 3) {
            s.k.splice(k, 1);
            s.f.splice(k, 1);
          }
      if (s.k.length === 0) this.lose(i);
    }
    // El favor que se atribuye a los espíritus vuelve despacio a la indiferencia.
    for (const sp of st.spirits) sp.fa = sp.fa > 0 ? Math.max(0, sp.fa - 2) : Math.min(0, sp.fa + 2);
    // La devoción vuelve despacio a la de base.
    for (const [p, v] of [...st.devotion]) {
      const b = this.baseDevotion(p);
      this.setDevotion(p, v > b ? v - 1 : v + 1);
    }
    // Pensamientos del día: relatos que se saben y espíritus que se temen.
    const pride = new Map<number, number>();
    const fear = new Map<number, number>();
    for (const s of st.stories) {
      const tono = TONOS[s.to];
      if (s.a || (tono !== "orgullo" && tono !== "miedo")) continue; // fase 8d: el de antes no suma a estos pensamientos
      const m = tono === "orgullo" ? pride : fear;
      for (let k = 0; k < s.k.length; k++) if (s.f[k] >= 40) m.set(s.k[k], (m.get(s.k[k]) ?? 0) + 1);
    }
    const dur = DAY + LORE_PERIOD;
    for (const p of living) {
      if ((pride.get(p) ?? 0) >= 2) addMoodThought(ctx, p, "Orgullo por los relatos del clan", 3, dur);
      if ((fear.get(p) ?? 0) >= 2) addMoodThought(ctx, p, "Le pesan los relatos de miedo", -2, dur);
      if (!this.believer(p)) continue;
      const sp = st.spirits[this.patron(p)];
      if (!sp) continue;
      if (sp.fa <= ANGRY) addMoodThought(ctx, p, `Teme el enojo de ${sp.n}`, -4, dur);
      else if (sp.fa >= PLEASED) addMoodThought(ctx, p, `Siente el favor de ${sp.n}`, 3, dur);
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Cartas: el espíritu y el relato de cada evento
  // ---------------------------------------------------------------------------------------------

  /** Completa {espiritu} y {relato} de una carta (y sus índices ocultos _esp y _rel). */
  cardVars(t: EventoPlantilla, actors: readonly number[], vars: Record<string, string>): void {
    const st = this.st;
    if (st.spirits.length === 0) return;
    const a = actors[0] ?? -1;
    let s = -1;
    const sph = SENALES[t.id];
    const ec = t.condiciones.find((c) => "espiritu" in c) as { espiritu: string } | undefined;
    if (sph) s = this.ownerOf(sph);
    else if (ec && ec.espiritu !== "cualquiera") {
      s = 0;
      for (let k = 1; k < st.spirits.length; k++) {
        const better = ec.espiritu === "enojado" ? st.spirits[k].fa < st.spirits[s].fa : st.spirits[k].fa > st.spirits[s].fa;
        if (better) s = k;
      }
    } else if (a >= 0) s = this.patron(a);
    else {
      s = 0;
      for (let k = 1; k < st.spirits.length; k++) if (st.spirits[k].se > st.spirits[s].se) s = k;
    }
    vars.espiritu = st.spirits[s].n;
    vars._esp = String(s);
    const rc = t.condiciones.find((c) => "relatos" in c) as { relatos: Tono | "cualquiera"; estado?: "deformado" | "en_peligro" } | undefined;
    if (!rc) return;
    let best: Story | null = null;
    let bestScore = -1;
    for (const story of st.stories) {
      if (!this.matchesStory(story, rc.relatos, rc.estado)) continue;
      const fa = a >= 0 ? this.fidelity(story, a) : -1;
      const score = (fa >= 0 ? 100000 + fa * 1000 : 0) + story.k.length;
      if (score > bestScore) {
        best = story;
        bestScore = score;
      }
    }
    if (best) {
      vars.relato = `«${tituloSinDatos(best.ti)}»`; // en la carta y la barra, sin los datos de desempate
      vars._rel = String(best.id);
    }
  }

  private cardStory(run: EffectRun): Story | null {
    const id = Number(run.vars._rel);
    return Number.isFinite(id) ? this.st.stories.find((s) => s.id === id) ?? null : null;
  }

  private cardSpirit(run: EffectRun): number {
    const k = Number(run.vars._esp);
    return Number.isInteger(k) && k >= 0 && k < this.st.spirits.length ? k : 0;
  }

  /** Efectos de tradición y espíritus (los llama applyEffect). */
  apply(e: Efecto, run: EffectRun): void {
    const ctx = this.ctx;
    const people = ctx.people;
    const role = (r: string) => run.actors[r === "a" ? 0 : r === "b" ? 1 : 2] ?? -1;
    ctx.metrics.refresh();
    switch (e.tipo) {
      case "contarRelatos": {
        const teller = role(e.a);
        if (teller < 0) break;
        const card = this.cardStory(run);
        let list: Story[];
        if (card && card.k.includes(teller)) list = [card];
        else
          list = this.st.stories
            .filter((s) => !s.a && s.k.includes(teller)) // fase 8d: el de antes se cuenta solo, con su azar
            .sort((x, y) => this.fidelity(y, teller) - this.fidelity(x, teller) || x.id - y.id)
            .slice(0, 3);
        const living = this.living();
        for (const s of list) {
          const fid = this.fidelity(s, teller);
          for (const q of living) if (q !== teller) this.hear(s, q, fid - this.loss(teller, 3));
          this.told(s);
        }
        break;
      }
      case "fijarRelato": {
        const s = this.cardStory(run);
        if (!s) break;
        const m = this.maxFidelity(s);
        for (let k = 0; k < s.f.length; k++) s.f[k] = m;
        this.told(s);
        break;
      }
      case "ofrenda": {
        const sp = this.st.spirits[this.cardSpirit(run)];
        if (!sp) break;
        sp.fa = clamp(sp.fa + this.temper(sp, e.favor), -100, 100);
        for (const p of this.living()) {
          if (!this.believer(p)) continue;
          this.setDevotion(p, this.devotion(p) + 3);
          if (people && p < people.count) {
            const i = p * NUM_NEEDS + N.fe;
            people.need[i] = Math.min(NEED_MAX, people.need[i] + 400);
          }
          addMoodThought(ctx, p, `Hizo una ofrenda a ${sp.n}`, 3, DAY);
        }
        break;
      }
      case "devocion":
        for (const p of targets(ctx, e.a, run.actors)) this.setDevotion(p, this.devotion(p) + e.cambio);
        break;
      case "valorCultura": {
        const v = VALUE_INDEX.get(e.valor);
        if (!people || v === undefined) break;
        people.culture[v] = clamp(people.culture[v] + e.cambio, -40, 40);
        for (const p of this.living()) if (p < people.count) people.value[p * NUM_VALUES + v] = clamp(people.value[p * NUM_VALUES + v] + e.cambio, -50, 50);
        break;
      }
      case "mito": {
        const a = role(e.a);
        const sp = this.st.spirits[this.cardSpirit(run)];
        if (a < 0 || !sp) break;
        const name = this.sim.names[a] ?? "alguien";
        // REV3-02: como los demás hechos, los sueños tienen tope. Con MAX_DREAMS_PER_PERSON sueños vivos del
        // mismo soñador, el nuevo se funde con el último (lo vuelve a contar: queda fresco).
        let mine = 0;
        let last: Story | null = null;
        for (const x of this.st.stories)
          if (x.e === "mito" && x.p[0] === a) {
            mine++;
            last = x;
          }
        if (last && mine >= MAX_DREAMS_PER_PERSON) {
          last.u = ctx.tick;
          this.touch();
          break;
        }
        // Cada sueño trae un mito nuevo, armado con las esferas del espíritu.
        const d0 = ESFERAS_DEF[sp.es[run.rng.int(sp.es.length)]];
        const d1 = ESFERAS_DEF[sp.es[run.rng.int(sp.es.length)]];
        const x = `${name} soñó que ${sp.n} ${d0.origen[run.rng.int(d0.origen.length)]}. Desde entonces, ${d1.costumbre[run.rng.int(d1.costumbre.length)]}.`;
        const ti = this.uniqueTitle(`Lo que soñó ${name}`, [], ctx.tick);
        this.addStory({ e: "mito", fam: "mito", t: ctx.tick, x, ti, to: TONOS.indexOf("asombro"), i: 2, s: this.cardSpirit(run), p: [a], k: [a], f: [90], m: 0 });
        this.capKind("mito", MAX_DREAMS);
        break;
      }
      default:
        break;
    }
  }
}

/** Título de una plantilla con los nombres de sus protagonistas. */
function fillTitle(sim: Sim, title: string, p: readonly number[]): string {
  return title.replace(/\{([abc])\.nombre\}/g, (_, r: string) => sim.names[p["abc".indexOf(r)]] ?? "alguien").replace(/\{[^{}]*\}/g, "");
}

// =============================================================================================
// Instalación y vistas
// =============================================================================================

const modules = new WeakMap<Sim, Lore>();

export function loreOf(sim: Sim): Lore | undefined {
  return modules.get(sim);
}

/** Lee y valida un bloque guardado sin instalar nada (lanza Error si está dañado). */
export function parseLoreBlob(buf: ArrayBuffer): LoreState {
  return LoreState.deserialize(buf);
}

/** Lo instala installEvents (src/core/events/index.ts). Restaura el bloque "tradicion" si lo hay. */
export function installLore(ctx: EventsCtx): Lore {
  const sim = ctx.sim;
  const blob = sim.restoreBlobs?.[LORE_BLOB];
  let st: LoreState;
  if (blob) {
    st = LoreState.deserialize(blob);
    delete sim.restoreBlobs![LORE_BLOB];
  } else {
    st = new LoreState();
    const lengua = sim.lengua;
    const namer = lengua
      ? (k: number, accept: (n: { word: string; spanish?: string }) => boolean) => {
          const base = (Math.imul(k + 1, 0x27d4eb2d) ^ sim.seed) >>> 0;
          // El primero que sirve (género y comienzo: REV6-08), con las mismas semillas que prueba `fresh`.
          for (let j = 0; j < 64; j++) {
            const sd = (base + Math.imul(j, 0x9e3779b1)) >>> 0;
            const c = lengua.name(0, "espiritu", sd);
            if (!lengua.isUsed(c.word) && !lengua.blocked?.(c.word) && accept(c)) return lengua.fresh(0, "espiritu", sd);
          }
          return lengua.fresh(0, "espiritu", base);
        }
      : undefined;
    st.spirits = generateSpirits(sim.stream("espiritus"), NUM_ESPIRITUS, namer);
    sim.rngs.delete("espiritus");
    // Las muertes anteriores a la tradición (partidas viejas) no se vuelven relato.
    st.deathsSeen = ctx.st.deaths.size;
    st.lastDay = ctx.day;
    // El clan llega con los mitos de origen de sus espíritus: los saben todos los vivos.
    const ag = sim.agents;
    const living: number[] = [];
    // Solo los N0: los N1 no cuentan relatos (decisión "N1 real y barato").
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && ag.nameId[a] >= 0) living.push(ag.nameId[a]);
    if (living.length > 0)
      st.spirits.forEach((sp, i) => {
        st.stories.push({
          id: st.nextStory++,
          e: "mito_origen",
          fam: "mito",
          t: sim.tick,
          x: sp.mi,
          ti: `El mito de ${sp.n}`,
          to: TONOS.indexOf("asombro"),
          i: 3,
          s: i,
          p: [],
          k: living.slice(),
          f: living.map(() => 80),
          n: 0,
          v: -1,
          c: 0,
          m: 1,
          u: sim.tick,
        });
      });
  }
  const lore = new Lore(ctx, st, sim.stream("tradicion"));
  modules.set(sim, lore);
  sim.addSystem({ name: "tradicion", period: LORE_PERIOD, offset: LORE_OFFSET, run: () => lore.run() });
  sim.saveHooks.set(LORE_BLOB, () => st.serialize());
  return lore;
}

export interface StoryView {
  id: number;
  titulo: string;
  /** La versión que se cuenta (la de esa persona, o la más fiel de la colonia). */
  texto: string;
  /** "Fiel", "Exagerado", "Confuso" o "Mito". */
  etapa: string;
  tono: Tono;
  /** 0..100. */
  fidelidad: number;
  /** Tick del hecho. */
  tick: number;
  /** Cuántos vivos lo saben. */
  saben: number;
  /** Valor que enseña ("Respeta la tradición"), o null. */
  ensena: string | null;
  enPeligro: boolean;
  /** Espíritu al que se atribuye (desde la etapa confusa). */
  espiritu: string | null;
}

function storyView(l: Lore, s: Story, fid: number): StoryView {
  const stage = l.stageOf(fid, s);
  return {
    id: s.id,
    titulo: s.ti,
    texto: l.storyText(s, fid),
    etapa: ETAPAS[stage].label,
    tono: TONOS[s.to],
    fidelidad: fid,
    tick: s.t,
    saben: s.k.length,
    ensena: s.v >= 0 ? VALUES[s.v].pos : null,
    enPeligro: l.inDanger(s),
    espiritu: stage >= 2 ? l.st.spirits[espirituDe(l, s)]?.n ?? null : null,
  };
}

/** Relatos que sabe una persona (para su ficha), del más fiel al menos. */
export function storiesOf(sim: Sim, person: number): StoryView[] {
  const l = modules.get(sim);
  if (!l) return [];
  const out: StoryView[] = [];
  for (const s of l.st.stories) {
    const f = l.fidelity(s, person);
    if (f >= 0) out.push(storyView(l, s, f));
  }
  return out.sort((a, b) => b.fidelidad - a.fidelidad || a.id - b.id);
}

/** Tradición de la colonia: relatos vivos (versión más fiel) y perdidos. */
export function traditionView(sim: Sim): { relatos: StoryView[]; perdidos: number; ultimosPerdidos: string[] } {
  const l = modules.get(sim);
  if (!l) return { relatos: [], perdidos: 0, ultimosPerdidos: [] };
  l.ctx.metrics.refresh();
  return {
    relatos: l.st.stories.map((s) => storyView(l, s, l.maxFidelity(s))).sort((a, b) => b.saben - a.saben || a.id - b.id),
    perdidos: l.st.lost,
    ultimosPerdidos: l.st.lostTitles.slice(),
  };
}

export interface SpiritView {
  id: number;
  nombre: string;
  epiteto: string;
  esferas: string[];
  forma: string;
  mito: string;
  temperamento: string;
  temperamentoDesc: string;
  /** -100..100: lo que la colonia cree de su ánimo. */
  favor: number;
  /** "Enojado", "Molesto", "Indiferente", "Conforme" o "Complacido". */
  estado: string;
  creyentes: number;
  senales: number;
  /** Título del último evento leído como señal suya, o null. */
  ultimaSenal: string | null;
}

function favorLabel(fa: number): string {
  if (fa <= ANGRY) return "Enojado";
  if (fa < -10) return "Molesto";
  if (fa >= PLEASED) return "Complacido";
  if (fa > 10) return "Conforme";
  return "Indiferente";
}

/** Panteón de la colonia (para el menú). */
export function pantheonView(sim: Sim): { espiritus: SpiritView[]; creyentes: number; escepticos: number } {
  const l = modules.get(sim);
  if (!l) return { espiritus: [], creyentes: 0, escepticos: 0 };
  l.ctx.metrics.refresh();
  const m = l.ctx.metrics;
  const count = new Array(l.st.spirits.length).fill(0);
  let creyentes = 0;
  let escepticos = 0;
  for (let k = 0; k < m.rosterN; k++) {
    const p = m.rosterPerson[k];
    if (p < 0) continue;
    const d = l.devotion(p);
    if (d >= BELIEVER) {
      creyentes++;
      count[l.patron(p)]++;
    } else if (d < SKEPTIC) escepticos++;
  }
  return {
    espiritus: l.st.spirits.map((sp, i) => {
      const te = TEMPERAMENTOS[sp.te] ?? TEMPERAMENTOS[0];
      const last = sp.ue ? TEMPLATES.get(sp.ue)?.titulo ?? null : null;
      return {
        id: i,
        nombre: sp.n,
        epiteto: sp.ep,
        esferas: sp.es.map((e) => ESFERA_LABEL[ESFERAS[e]]),
        forma: sp.fo,
        mito: sp.mi,
        temperamento: te.label,
        temperamentoDesc: te.desc,
        favor: sp.fa,
        estado: favorLabel(sp.fa),
        creyentes: count[i],
        senales: sp.se,
        ultimaSenal: last && !last.includes("{") ? last : last ? last.replace(/\{[^{}]*\}/g, "").trim() : null,
      };
    }),
    creyentes,
    escepticos,
  };
}

/** Creencia de una persona (para su ficha). */
export function beliefOf(sim: Sim, person: number): { devocion: number; etiqueta: string; espiritu: string; espirituId: number } | null {
  const l = modules.get(sim);
  if (!l || l.st.spirits.length === 0) return null;
  const d = l.devotion(person);
  const k = l.patron(person);
  const n = l.st.spirits[k].n;
  const etiqueta = d >= 75 ? `Venera a ${n}` : d >= BELIEVER ? `Cree en ${n}` : d >= SKEPTIC ? `Respeta a ${n}` : "No cree en los espíritus";
  return { devocion: d, etiqueta, espiritu: n, espirituId: k };
}
