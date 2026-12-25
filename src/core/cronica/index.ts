/**
 * La crónica (fase 6): registro de hechos estructurados, consultable por persona, tipo, fecha e importancia, y lo que se
 * arma para leer (capítulos, relato, biografías y mitos, en texto.ts). Contrato: ./api.ts. Decisión: docs/decisiones.md,
 * "Fase 6: la crónica".
 *
 *   installCronica(sim)   lo llama registerSystems al final (después de personas, eventos, mundo, saber y eras).
 *   cronicaOf(sim)        el módulo (o undefined); también queda en `sim.cronica`.
 *
 * Fuentes (cada una es un `sim.cronica?.record(...)` en el punto justo de su módulo):
 *  - events/director.ts `chronicle`: todo lo que ya escribía (cartas, encargos, hitos, saber, eras, cavernas, relatos
 *    perdidos) pasa por `fromChronicle` y queda como hecho con su texto (`x`) y su tipo.
 *  - director.choose: la opción elegida de una carta (Carta con `n` = opción).
 *  - people.ts: nacimientos y parejas; systems/needs.ts kill: muertes; events/effects.ts: llegadas de migrantes;
 *    world/index.ts: visitas que llegan y se van, clanes que se dispersan; systems/stoneage.ts: ataques de fieras;
 *    saber/index.ts: descubrimientos con su chispa (el porqué).
 *  - El sistema propio "cronica" (una vez por día, sin azar): hambrunas (inicio y fin, con sus muertos) y niveles nuevos.
 *
 * Costo por tick: `record` es O(1) amortizado (arreglos tipados que crecen al doble; compactar cada MINOR_SLACK hechos
 * menores). Nada se arma por tick: capítulos, relato, biografías y mitos se calculan al pedirlos y se guardan en caché
 * mientras no cambie `version()`.
 *
 * Guardado: bloque CRONICA_BLOB (JSON con las columnas, entra en stateHash). Una partida vieja sin bloque siembra la
 * crónica con la del director, People (nacimientos, llegadas, muertes, parejas de los fundadores), los relatos de la
 * tradición y la historia de las eras.
 */
import type { Sim } from "../sim";
import { People, DEATH_CAUSES } from "../people/people";
import { RelKind } from "../people/data";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { LoadError, NEWER_SAVE } from "../save";
import { eventsOf, chronicleOf } from "../events";
import { TEMPLATES } from "../events/director";
import { METAS } from "../events/goals";
import { loreOf } from "../lore";
import { erasOf } from "../eras";
import { ERAS_DEF } from "../../content/eras";
import { CRONICA_BLOB, HechoTipo, type BiografiaView, type CapituloView, type ConsultaHechos, type CronicaApi, type Hecho, type HechoView, type LenguaApi, type MitoView, type RelatoView } from "./api";
import { HechoStore, NONE, STORE_FORMAT, type StoreBlob } from "./store";
import { ELEGIR_LEYENDAS, Lector, type ElegirLeyendas } from "./texto";
export { LEYENDAS_TOPE, type ElegirLeyendas } from "./texto";

export { HechoStore } from "./store";
/** 2 (2026-12-25, hilos): el registro guarda la causa de cada hecho (StoreBlob.w). El 1 carga sin causas. */
export const CRONICA_FORMAT = 2;
/** Causas de muerte (n de un hecho Muerte): las mismas de People, en el mismo orden. */
export const CAUSAS = DEATH_CAUSES;
/** Colonia chica: hasta aquí, cada nacimiento, pareja, llegada o muerte es notable (2). */
export const SMALL_COLONY = 40;
/** Un día con al menos 1 de cada HUNGRY_FRACTION con hambre (o una muerte de hambre) cuenta como día de hambre. */
export const HUNGRY_FRACTION = 5;
/** Días de hambre seguidos para que sea hambruna (y quede en la crónica). */
export const FAMINE_DAYS = 3;
const SYSTEM_OFFSET = 1031;
const HAMBRE = (DEATH_CAUSES as readonly string[]).indexOf("hambre");
const VIOLENT = new Set(["hambre", "sus heridas", "un accidente", "frío", "enfermedad", "sed", "falta de aire"].map((c) => (DEATH_CAUSES as readonly string[]).indexOf(c)));

/** Estado guardado del sistema diario (además de los hechos). */
interface Watch {
  /** Días de hambre seguidos, tick del primero y muertos de hambre en ella. */
  hr: number;
  hs: number;
  hd: number[];
  /** Hubo una muerte de hambre hoy. */
  ht: number;
  /** Nivel más hondo anotado. */
  md: number;
  /** Generación más alta nacida en la colonia y nacimientos contados. */
  mg: number;
  nb: number;
}

const newWatch = (): Watch => ({ hr: 0, hs: -1, hd: [], ht: 0, md: 0, mg: 0, nb: 0 });

/** Fuente de la lengua (la instala src/core/idioma, o una prueba). */
const lenguas = new WeakMap<Sim, () => LenguaApi | null | undefined>();
/** Conecta la lengua de una partida (para nombres propios). Sin esto, se busca `sim.lengua`. */
export function setLengua(sim: Sim, fn: (() => LenguaApi | null | undefined) | LenguaApi | null): void {
  if (fn === null) lenguas.delete(sim);
  else lenguas.set(sim, typeof fn === "function" ? fn : () => fn);
}
export function lenguaOfSim(sim: Sim): LenguaApi | null {
  const f = lenguas.get(sim);
  if (f) return f() ?? null;
  const l = (sim as unknown as { lengua?: LenguaApi | null }).lengua;
  return l && typeof l.name === "function" ? l : null;
}

/** Identidad de cada lengua vista (para que cambiar de lengua cambie la versión). */
const lenguaIds = new WeakMap<object, number>();
let lenguaNext = 1;
function lenguaId(l: LenguaApi): number {
  let id = lenguaIds.get(l);
  if (id === undefined) lenguaIds.set(l, (id = lenguaNext++));
  return id;
}

/** Años en que una plantilla que se repite baja un punto de importancia (AUD6-03). */
export const REPEAT_YEARS = 5;
/** Clave de plantilla de un hecho de carta, texto libre o espíritu (sin las respuestas elegidas), o null. */
function templateKey(k: HechoTipo, s: string | undefined, s2: string | undefined, n: number | undefined): string | null {
  if (k === HechoTipo.Carta) return s && n === undefined ? `c|${s}` : null;
  if (k === HechoTipo.Otro) return s ? `o|${s}` : null;
  if (k === HechoTipo.Espiritu) return s2 ? `e|${s2}` : null;
  return null;
}

export class Cronica implements CronicaApi {
  private ver = 1;
  /** Versión de lo notable (AUD6-12): sube con hechos de importancia 2 o 3 y con la tradición o la lengua. */
  private nver = 1;
  /**
   * Por plantilla: la importancia de base (la mayor vista) y el último tick en que entró con ella (AUD6-03). Derivado
   * del registro: se rehace al cargar, así que guardar y seguir da lo mismo.
   */
  private reps = new Map<string, { base: number; t: number }>();
  /** Personas con algún hecho notable (2 o 3): bit por PersonId. Derivado: se rehace al cargar. */
  private notable = new Uint8Array(64);
  private lector: Lector;
  private sig = "";
  /**
   * Fase 7b: la ciudad de esta partida (0 = la principal). Los hechos que se anotan sin `c` llevan esta; no se guarda
   * (lo pone el pueblo, src/core/ciudades, al instalarse).
   */
  ciudad = 0;

  constructor(
    readonly sim: Sim,
    readonly store: HechoStore,
    readonly w: Watch,
  ) {
    for (let r = 0; r < store.len; r++) {
      if (store.i[r] >= 2) this.markNotable(store.a[r], store.b[r]);
      const key = templateKey(store.k[r], store.getStr(store.s[r]), store.getStr(store.s2[r]), store.n[r] === NONE ? undefined : store.n[r]);
      if (key) {
        const e = this.reps.get(key);
        if (!e) this.reps.set(key, { base: store.i[r], t: store.t[r] });
        else if (store.i[r] > e.base) {
          e.base = store.i[r];
          e.t = store.t[r];
        } else if (store.i[r] === e.base) e.t = store.t[r];
      }
    }
    this.lector = new Lector(sim, store, () => lenguaOfSim(sim));
  }

  get people(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }

  private markNotable(a: number, b: number): void {
    for (const p of [a, b]) {
      if (p < 0) continue;
      if (p >= this.notable.length) {
        let n = this.notable.length;
        while (n <= p) n *= 2;
        const nw = new Uint8Array(n);
        nw.set(this.notable);
        this.notable = nw;
      }
      this.notable[p] = 1;
    }
  }

  isNotable(p: number): boolean {
    return p >= 0 && p < this.notable.length && this.notable[p] === 1;
  }

  // ------------------------------------------------------------------ registrar

  /**
   * Agrega un hecho. Puede SUBIR la importancia según el contexto: en una colonia chica cada vida cuenta; el primer
   * nacimiento y cada generación nueva son notables; una muerte violenta de alguien notable, más. Y la BAJA un punto
   * cuando la misma plantilla ya entró con su importancia hace menos de REPEAT_YEARS años (AUD6-03); la respuesta a una
   * carta lleva la de su carta.
   */
  record(h: Hecho): void {
    const sim = this.sim;
    if (h.t === undefined || h.t === null) h = { ...h, t: sim.tick };
    if (h.c === undefined && this.ciudad > 0) h = { ...h, c: this.ciudad };
    let i: number = h.i;
    const small = sim.agents.alive <= SMALL_COLONY;
    const pe = this.people;
    switch (h.k) {
      case HechoTipo.Nacimiento: {
        this.w.nb++;
        const g = pe && h.a !== undefined && h.a < pe.count ? pe.gen[h.a] : 0;
        if (this.w.nb === 1) i = 3;
        else if (g > this.w.mg) i = Math.max(i, 2) as 2;
        else if (small) i = Math.max(i, 2) as 2;
        if (g > this.w.mg) this.w.mg = g;
        break;
      }
      case HechoTipo.Muerte: {
        const violent = h.n !== undefined && VIOLENT.has(h.n);
        if (small || this.isNotable(h.a ?? -1)) i = Math.max(i, 2) as 2;
        if (violent && i >= 2 && small) i = 3;
        if (h.n === HAMBRE) {
          this.w.ht = 1;
          if (this.w.hr > 0 && h.a !== undefined) this.w.hd.push(h.a);
        }
        break;
      }
      case HechoTipo.Pareja:
      case HechoTipo.Llegada:
        if (small && h.a !== undefined) i = Math.max(i, 2) as 2;
        break;
    }
    // La misma plantilla otra vez en pocos años (el vigésimo derrumbe): un punto menos; la primera conserva la suya.
    const key = templateKey(h.k, h.s, h.s2, h.n);
    if (key) {
      const e = this.reps.get(key);
      if (e && i <= e.base && i > 1 && h.t - e.t < REPEAT_YEARS * TICKS_PER_YEAR) i = Math.min(i, e.base - 1);
      else if (!e || i >= e.base) this.reps.set(key, { base: Math.max(i, e?.base ?? 0), t: h.t });
    }
    // La respuesta a una carta va con la importancia de su carta.
    if (h.k === HechoTipo.Carta && h.n !== undefined && h.s) {
      const st = this.store;
      for (let r = st.len - 1; r >= 0 && h.t - st.t[r] <= 4 * TICKS_PER_DAY; r--)
        if (st.k[r] === HechoTipo.Carta && st.n[r] === NONE && st.getStr(st.s[r]) === h.s) {
          i = st.i[r];
          break;
        }
    }
    if (i !== h.i) h = { ...h, i: Math.max(1, i) as 1 | 2 | 3 };
    const row = this.store.push(h);
    if (h.w === undefined) this.causaPendiente(row, h);
    if (h.i >= 2) {
      this.markNotable(h.a ?? -1, h.b ?? -1);
      this.nver++;
    }
    this.ver++;
    if (this.store.needsCompaction()) this.store.compact(sim.tick);
  }

  /**
   * Lo que escribe events/director.ts `chronicle` (cartas, encargos, hitos, saber, eras, cavernas…) como hecho, con su
   * texto. Si el mismo texto ya se registró en este tick (el saber registra su descubrimiento con la chispa), no se repite.
   */
  fromChronicle(id: string, text: string, imp: number, persons: readonly number[]): void {
    const st = this.store;
    const t = this.sim.tick;
    for (let r = st.len - 1; r >= 0 && st.t[r] === t; r--) if (st.getStr(st.x[r]) === text) return;
    const ps = persons.filter((p) => p >= 0);
    const h: Hecho = { t, k: HechoTipo.Otro, i: Math.max(1, Math.min(3, imp | 0)) as 1 | 2 | 3, x: text };
    if (ps.length > 0) h.a = ps[0];
    if (ps.length > 1) h.b = ps[1];
    classify(this.sim, id, text, h);
    this.record(h);
  }

  // ------------------------------------------------------------------ causas (hilos, 2026-12-25)

  /** Cartas con causa mostradas en este tick que todavía no encontraron su hecho. Derivado del momento: no se guarda. */
  private cartas: { t: number; p: number; src: string; w: string }[] = [];
  /** Las cartas que esperan su hecho no pasan de un tick (ni de una orden): así guardar y seguir es igual. */
  soltarCartas(): void {
    if (this.cartas.length) this.cartas.length = 0;
  }

  /**
   * Una carta con "¿Por qué?" se mostró: su causa va al hecho del mismo tick que la explica (la misma persona, o la misma
   * plantilla del director). Si el hecho todavía no se anotó, queda esperando hasta que pase el tick. Solo texto: la
   * partida no cambia.
   */
  cartaMostrada(card: { cause?: string; personId?: number; source?: string }): void {
    const w = card.cause?.trim();
    if (!w) return;
    const t = this.sim.tick;
    const p = card.personId ?? -1;
    const src = card.source ?? "";
    const st = this.store;
    for (let r = st.len - 1; r >= 0 && st.t[r] === t; r--) if (st.w[r] < 0 && this.calza(r, p, src)) {
      if (st.setCause(r, w)) this.ver++;
      return;
    }
    this.cartas = this.cartas.filter((c) => c.t === t);
    this.cartas.push({ t, p, src, w });
  }

  private calza(r: number, p: number, src: string): boolean {
    const st = this.store;
    if (src && st.s[r] >= 0 && st.getStr(st.s[r]) === src) return true;
    return p >= 0 && (st.a[r] === p || st.b[r] === p) && st.k[r] !== HechoTipo.Nacimiento;
  }

  private causaPendiente(r: number, h: Hecho): void {
    if (!this.cartas.length) return;
    if (this.cartas[0].t !== h.t) {
      this.cartas = this.cartas.filter((c) => c.t === h.t);
      if (!this.cartas.length) return;
    }
    const j = this.cartas.findIndex((c) => this.calza(r, c.p, c.src));
    if (j < 0) return;
    this.store.setCause(r, this.cartas[j].w);
    this.cartas.splice(j, 1);
  }

  // ------------------------------------------------------------------ sistema diario

  /** Una vez por día: hambrunas y niveles nuevos. Solo lee; no usa azar. */
  daily(): void {
    const sim = this.sim;
    const ev = eventsOf(sim);
    if (!ev) return;
    const w = this.w;
    const alive = sim.agents.alive;
    const hungry = ev.ctx.metrics.hungry;
    const day = alive > 0 && (hungry * HUNGRY_FRACTION >= alive || w.ht === 1);
    w.ht = 0;
    if (day) {
      if (w.hr === 0) w.hs = sim.tick;
      w.hr++;
      if (w.hr === FAMINE_DAYS) this.record({ t: sim.tick, k: HechoTipo.Hambre, i: 2, n: 0 });
    } else if (w.hr > 0) {
      if (w.hr >= FAMINE_DAYS) {
        const dead = w.hd.slice(0, 8);
        this.record({ t: sim.tick, k: HechoTipo.Hambre, i: w.hd.length > 0 || w.hr >= 7 ? 3 : 2, n: w.hr, a: dead[0], b: dead[1], s2: dead.length ? dead.join(",") : undefined });
      }
      w.hr = 0;
      w.hs = -1;
      w.hd = [];
    }
    const depth = ev.state.maxDepth;
    while (w.md < depth) {
      w.md++;
      this.record({ t: sim.tick, k: HechoTipo.Lugar, i: w.md % 5 === 0 ? 2 : 1, n: w.md, s: "nivel" });
    }
  }

  // ------------------------------------------------------------------ consultas y lecturas

  facts(q: ConsultaHechos): HechoView[] {
    return this.lector.facts(q);
  }
  count(q: ConsultaHechos): number {
    return this.lector.count(q);
  }
  chapters(): CapituloView[] {
    this.version();
    return this.lector.chapters();
  }
  relato(chapterId: number): RelatoView {
    this.version();
    return this.lector.relato(chapterId);
  }
  biography(person: number): BiografiaView {
    this.version();
    return this.lector.biography(person);
  }
  /**
   * (Caída, 2026-12-25) El último hilo de una colonia caída en frases: de dónde venían, qué se decidió, quién cayó
   * primero y quién fue el último, y qué queda en pie. null si queda alguien vivo. Solo lee.
   */
  caida(): string[] | null {
    return this.lector.caidaTexto();
  }

  /** (Hilos) Filas que el Relato de ese capítulo cuenta con frase propia: para medir que lo importante no quede fuera. */
  contados(chapterId: number): Set<number> {
    return this.lector.contados(chapterId);
  }

  /** Las leyendas se rearman la próxima vez (cambió la forma de elegirlas). */
  olvidarMitos(): void {
    this.lector.olvidarMitos();
  }

  myths(): MitoView[] {
    this.version();
    return this.lector.myths();
  }

  /** Sube con cada hecho, cuando cambian los relatos de la tradición o aparece la lengua. */
  version(): number {
    const lore = loreOf(this.sim);
    const L = lenguaOfSim(this.sim);
    let sig = L ? `L${lenguaId(L)}` : "-";
    if (lore) {
      let s = lore.st.lost;
      for (const x of lore.st.stories) s = (s * 31 + x.id * 7 + lore.stageOf(lore.maxFidelity(x), x) * 3 + x.k.length) | 0;
      sig += `${lore.st.stories.length}:${s}`;
    }
    if (sig !== this.sig) {
      this.sig = sig;
      this.ver++;
      this.nver++;
    }
    this.lector.setVersion(this.ver, this.store.rev, this.sig);
    return this.ver;
  }

  /** Sube con lo notable, la tradición, la lengua o el año (para el sondeo del lector: AUD6-12). */
  notableVersion(): number {
    this.version();
    return this.nver * 4096 + Math.floor(this.sim.tick / TICKS_PER_YEAR);
  }

  serialize(): ArrayBuffer {
    const o = { f: CRONICA_FORMAT, w: this.w, h: this.store.toBlob() };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }
}

/** Tipo, ids y personas de una línea de la crónica del director, según su id. */
function classify(sim: Sim, id: string, text: string, h: Hecho): void {
  if (id.startsWith("saber:perdido:")) {
    h.k = HechoTipo.SaberPerdido;
    h.s = id.slice(14);
    return;
  }
  if (id.startsWith("saber:vuelve:")) {
    h.k = HechoTipo.Descubrimiento;
    h.s = id.slice(13);
    h.n = 1;
    return;
  }
  if (id.startsWith("saber:")) {
    h.k = HechoTipo.Descubrimiento;
    h.s = id.slice(6);
    if (/ recordó /.test(text)) h.n = 1;
    return;
  }
  if (id === "era_cambio" || id === "era_retroceso") {
    h.k = HechoTipo.Era;
    const eras = erasOf(sim);
    h.s = eras ? eras.current() : undefined;
    h.n = id === "era_cambio" ? 1 : -1;
    return;
  }
  if (id.startsWith("era_")) {
    h.k = HechoTipo.Crisis;
    h.s = id;
    return;
  }
  if (id === "caverna_abierta" || id === "subsuelo_caverna_hallada") {
    h.k = HechoTipo.Lugar;
    h.s = id;
    return;
  }
  const meta = METAS.get(id);
  if (meta) {
    h.k = meta.clase === "hito" ? HechoTipo.Hito : HechoTipo.Encargo;
    h.s = id;
    return;
  }
  const t = TEMPLATES.get(id);
  if (t) {
    if (id === "arrebato_obra") h.k = HechoTipo.Obra;
    else if (id.startsWith("espiritu_")) {
      h.k = HechoTipo.Espiritu;
      const lore = loreOf(sim);
      const sp = lore?.st.spirits.find((x) => text.includes(x.n));
      h.s = sp?.n;
      h.s2 = id;
      return;
    } else h.k = HechoTipo.Carta;
    h.s = id;
    return;
  }
  h.k = HechoTipo.Otro;
  h.s = id;
}

// ---------------------------------------------------------------------------------------------
// Instalación, guardado y partidas viejas
// ---------------------------------------------------------------------------------------------

const modules = new WeakMap<Sim, Cronica>();

export function cronicaOf(sim: Sim): Cronica | undefined {
  return modules.get(sim);
}

/** Lee y valida un bloque guardado (lanza Error si está dañado). */
export function parseCronicaBlob(buf: ArrayBuffer): { w: Watch; store: HechoStore } {
  let o: { f?: number; w?: Watch; h?: StoreBlob };
  try {
    o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
  } catch {
    throw new Error("Bloque de la crónica dañado.");
  }
  if (o && typeof o.f === "number" && o.f > CRONICA_FORMAT) throw new LoadError(NEWER_SAVE, `crónica: formato ${o.f}, este usa el ${CRONICA_FORMAT}`);
  if (o?.h && typeof o.h.f === "number" && o.h.f > STORE_FORMAT) throw new LoadError(NEWER_SAVE, `crónica: registro ${o.h.f}`);
  if (!o || (o.f !== CRONICA_FORMAT && o.f !== 1) || !o.h || !o.w) throw new Error(`Bloque de la crónica de otro formato (${String(o?.f)}).`);
  return { w: { ...newWatch(), ...o.w }, store: HechoStore.fromBlob(o.h) };
}

export function installCronica(sim: Sim): Cronica {
  const blob = sim.restoreBlobs?.[CRONICA_BLOB];
  let mod: Cronica;
  if (blob) {
    const p = parseCronicaBlob(blob);
    delete sim.restoreBlobs![CRONICA_BLOB];
    mod = new Cronica(sim, p.store, p.w);
  } else {
    mod = new Cronica(sim, new HechoStore(), newWatch());
    if (sim.tick === 0) seedFoundation(mod);
    else seedFromOld(mod);
  }
  modules.set(sim, mod);
  sim.cronica = mod;
  // La causa que ya sabe la carta (hilos): se envuelve addCard de esta partida, sin tocar lo que hace.
  const addCard = sim.addCard.bind(sim);
  sim.addCard = (card) => {
    const id = addCard(card);
    mod.cartaMostrada(card);
    return id;
  };
  sim.settleHooks.push(() => mod.soltarCartas());
  sim.addSystem({ name: "cronica", period: TICKS_PER_DAY, offset: SYSTEM_OFFSET, run: () => mod.daily() });
  sim.saveHooks.set(CRONICA_BLOB, () => mod.serialize());
  return mod;
}

/** Partida nueva: la fundación, los fundadores con pareja y los espíritus que nombraban. */
function seedFoundation(mod: Cronica): void {
  const sim = mod.sim;
  const pe = mod.people;
  mod.record({ t: 0, k: HechoTipo.Fundacion, i: 3, n: sim.agents.alive });
  if (pe) {
    for (let p = 0; p < pe.count; p++) {
      const q = partnerOf(pe, p);
      if (q > p) mod.record({ t: 0, k: HechoTipo.Pareja, i: 1, a: p, b: q, n: 0 });
    }
  }
  const lore = loreOf(sim);
  if (lore) for (const sp of lore.st.spirits) mod.record({ t: 0, k: HechoTipo.Espiritu, i: 2, s: sp.n, s2: sp.ep });
}

function partnerOf(pe: People, p: number): number {
  for (let r = 0; r < 16; r++) {
    const i = p * 16 + r;
    if (pe.relO[i] !== 0 && pe.relK[i] === RelKind.Pareja) return pe.relO[i] - 1;
  }
  return -1;
}

/**
 * Partida de antes de la fase 6 (sin bloque): se siembra con lo que se puede rearmar. La crónica del director (las 300
 * últimas), los relatos de la tradición (guardan su hecho de origen aunque la crónica lo haya perdido), la historia de
 * las eras y, de People, nacimientos, llegadas y muertes (con su fecha exacta) y las parejas vivas de los fundadores.
 */
function seedFromOld(mod: Cronica): void {
  const sim = mod.sim;
  const pe = mod.people;
  const out: { h: Hecho; id?: string; ps?: number[]; ord: number }[] = [];
  let ord = 0;
  const add = (h: Hecho, id?: string, ps?: number[]) => out.push({ h, id, ps, ord: ord++ });
  add({ t: 0, k: HechoTipo.Fundacion, i: 3, n: pe ? countFounders(pe) : sim.agents.count });
  const seen = new Set<string>();
  for (const c of chronicleOf(sim)) {
    seen.add(`${c.t}|${c.x}`);
    add({ t: c.t, k: HechoTipo.Otro, i: Math.max(1, Math.min(3, c.i)) as 1 | 2 | 3, x: c.x }, c.e, c.p);
  }
  const lore = loreOf(sim);
  if (lore) {
    for (const s of lore.st.stories) {
      if (s.e === "muerte" || seen.has(`${s.t}|${s.x}`)) continue;
      seen.add(`${s.t}|${s.x}`);
      add({ t: s.t, k: HechoTipo.Otro, i: Math.max(2, Math.min(3, s.i)) as 2 | 3, x: s.x }, s.e, s.p);
    }
    for (const sp of lore.st.spirits) add({ t: 0, k: HechoTipo.Espiritu, i: 2, s: sp.n, s2: sp.ep });
  }
  if (pe) {
    for (let p = 0; p < pe.count; p++) {
      if (pe.mother[p] > 0) add({ t: Math.max(0, pe.born[p]), k: HechoTipo.Nacimiento, i: 1, a: p, b: pe.mother[p] - 1, n: pe.father[p] - 1 });
      else if (pe.born[p] > 0) add({ t: pe.born[p], k: HechoTipo.Llegada, i: 1, a: p });
      if (pe.deathTick[p] > 0) add({ t: pe.deathTick[p] - 1, k: HechoTipo.Muerte, i: 1, a: p, n: pe.deathCause[p] });
      const q = partnerOf(pe, p);
      if (q > p && pe.born[p] <= 0 && pe.born[q] <= 0) add({ t: 0, k: HechoTipo.Pareja, i: 1, a: p, b: q, n: 0 });
    }
  }
  out.sort((x, y) => x.h.t - y.h.t || x.ord - y.ord);
  // Se registran en orden, con el tick de cada uno (record ajusta importancias como si pasaran ahora: sin la población de
  // entonces, se usa la de hoy).
  for (const e of out) {
    if (e.id !== undefined) {
      const ps = (e.ps ?? []).filter((p) => p >= 0);
      if (ps.length > 0) e.h.a = ps[0];
      if (ps.length > 1) e.h.b = ps[1];
      classify(sim, e.id, e.h.x ?? "", e.h);
      if (e.h.k === HechoTipo.Era) e.h.s = undefined; // la era de entonces no se sabe por el id
    }
    mod.record(e.h);
  }
  const eras = erasOf(sim);
  if (eras && eras.st.era > 0 && !out.some((e) => e.h.k === HechoTipo.Era)) mod.record({ t: sim.tick, k: HechoTipo.Era, i: 3, n: 1, s: ERAS_DEF[eras.st.era].id, x: `La colonia vivía en la ${ERAS_DEF[eras.st.era].name}.` });
  const ev = eventsOf(sim);
  if (ev) mod.w.md = ev.state.maxDepth;
}

function countFounders(pe: People): number {
  let n = 0;
  for (let p = 0; p < pe.count; p++) if (pe.mother[p] === 0 && pe.born[p] <= 0) n++;
  return n;
}

/**
 * El punto donde se enchufa la forma de elegir las leyendas de una partida ("olvidar como un pueblo", de `lore/`).
 * Sin enchufe, un tope simple (`LEYENDAS_TOPE` de `texto.ts`). `null` vuelve al tope. Leer no cambia la partida.
 */
export function setElegirLeyendas(sim: Sim, fn: ElegirLeyendas | null): void {
  if (fn) ELEGIR_LEYENDAS.set(sim, fn);
  else ELEGIR_LEYENDAS.delete(sim);
  cronicaOf(sim)?.olvidarMitos();
}
