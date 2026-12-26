/**
 * Fase 9, tramo 9g: SUCESOS RAROS DE GUERRA y la CRÓNICA DE LA GUERRA (docs/diseno.md, "Fase 9: guerra y diplomacia",
 * "Sucesos raros de guerra"; decisión "Fase 9, tramo 9g" en docs/decisiones.md; catálogo en src/content/rarezas3.ts).
 *
 *  - SUCESOS RAROS con piezas reales de la guerra (lo que publican 9a `guerraOf`, 9b `defensaOf`, 9d `campanaOf`, los
 *    dioses de MD1 y la fauna de C1): la hueste en la nieve, el cuerno que sonó solo, la prenda que no quiso volver,
 *    el forastero que pregunta mucho, la batalla que ganaron los dos, el que huyó y el que volvió, el caído que
 *    curamos, el que abre la puerta (con señal antes), la manada y el campamento, el dios en la boca. Cada carta dice
 *    su "¿Por qué?" eslabón por eslabón (cada cláusula se vuelve a evaluar en las pruebas: `onCarta`).
 *  - CADENAS: un suceso deja un ESLABÓN guardado (el que huyó, el caído curado, el cuerno en falso, el espía, la nieve,
 *    la batalla de los dos, el que no dejamos volver) que despierta otro suceso o entra en las ganas de guerra de un
 *    clan como una parte con su frase (`GanasRarasHook` de guerra/api.ts), por un tiempo.
 *  - LA CRÓNICA DE LA GUERRA: cada choque en la ciudad contra un clan toma NOMBRE en la lengua de la colonia por su
 *    lugar y lo que pasó ("la Puerta del Frío"); quien sostuvo la boca en una victoria gana EPÍTETO (y el que huyó, el
 *    suyo); al terminar una guerra queda su CAPÍTULO (causa, choques con nombre y cómo terminó). Familia "guerra:".
 *
 * Nadie muere por esto: lo que hace daño a uno de los nuestros llega después de una señal (la tranca) o es la
 * consecuencia de un choque que ya tuvo su aviso. Determinismo: azar solo del flujo "rarezas-guerra", pedido la
 * primera vez que una causa se cumple (una partida sin guerra no lo crea). Estado en el bloque "rarezas" (campo `g`,
 * que solo existe desde el primer hecho de guerra: el bloque de una partida sin guerra no cambia). Costo: un sistema
 * por día que sale al instante sin guerra ni amenaza; con ellas, unas pasadas por clanes, huestes y la guardia (y una
 * por los colonos para el forastero solo si un clan nos mira mal).
 */
import type { Sim } from "../../sim";
import { Activity, Tier } from "../../agents";
import { TICKS_PER_DAY, TICKS_PER_YEAR, dateOf } from "../../calendar";
import { Tile } from "../../map";
import { HechoTipo } from "../../cronica/api";
import type { Rng } from "../../rng";
import { People, RelKind } from "../../people";
import { F, NUM_FACETS } from "../../people/data";
import { ADULT_AGE } from "../../people/life";
import { releaseJob } from "../../systems/jobs";
import { SKILL_COMBATE } from "../../systems/worktypes";
import type { SystemsState } from "../../systems/state";
import { worldOf } from "../../world";
import { guerraOf } from "../../guerra";
import { defensaOf, FaseHostil, ObraDefEstado, type Hostil } from "../../defensa";
import { campanaOf } from "../../campana";
import { diosesOf } from "../../dioses";
import { faunaFantasticaOf } from "../../criaturas/fauna";
import { SOCIAL } from "../../comercio";
import { registrarGanasRaras, type ChoqueResultado, type ParteRara } from "../../guerra/api";
import { GRADOS } from "../../../content/rarezas";
import { RAREZAS_GUERRA, RAREZA_GUERRA_DE, BIOMAS_NIEVE, BIOMA_NOMBRE, RG, TX, BATALLA, EPITETO, CAPITULO, type SucesoGuerraDef } from "../../../content/rarezas3";
import { RAREZAS_GUERRA_POR_DIFICULTAD, type DificultadId } from "../../../content/dificultad";
import { eventsOf } from "..";
import { addMoodThought } from "../effects";
import { rarezasOf, type Rarezas } from ".";
import { armaDeFama, cubiertoEn, esMujer } from "../../guerra/fama";
import { FAMA } from "../../../content/fama";

export const FLUJO_RAREZAS_GUERRA = "rarezas-guerra";
const DAY = TICKS_PER_DAY;
const YEAR = TICKS_PER_YEAR;
const PERIOD = TICKS_PER_DAY;
const OFFSET = 613;
const EG_FORMAT = 1;
const idiv = (a: number, b: number) => Math.trunc(a / b);
const corto = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");
const anioDe = (t: number) => dateOf(Math.max(0, t)).year;
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Una cláusula del "¿Por qué?" con su prueba contra el estado (las pruebas la vuelven a evaluar al salir la carta). */
export interface Cl {
  t: string;
  ok: () => boolean;
}

/** Lo que el módulo deja para las pruebas en cada carta (no se guarda). */
export interface RegistroGuerra {
  tick: number;
  id: string;
  des: string;
  clausulas: Cl[];
  senal: boolean;
}

/** Un eslabón de una cadena: quién (p), de qué clan (c), cuándo (t), cuánto (n), un texto (x) y la hueste (h). */
export interface Eslabon {
  k: string;
  p: number;
  c: number;
  t: number;
  n: number;
  x: string;
  h: number;
}

interface PendG {
  card: number;
  id: string;
  o: string;
  a: number[];
  c: number;
  v: Record<string, string>;
  /** Opción que se elige sola. */
  au: number;
}

interface SenalG {
  id: string;
  card: number;
  t0: number;
  t1: number;
  r: number;
  a: number[];
  c: number;
  w: string[];
}

export interface EstadoGuerraRara {
  f: number;
  pend: PendG[];
  sen: SenalG[];
  cad: Eslabon[];
  /** Batallas con nombre: [nombre en la lengua, forma castellana, clan, tick, cede]. */
  bat: [string, string, number, number, string][];
  /** Guerras ya contadas en su capítulo. */
  cap: number[];
  /** Tick del último suceso raro de guerra. */
  ult: number;
  /** La carta de los caídos de 9b que se mira (card, clan, cuántos, tick) para el eslabón "caído curado". */
  cai: [number, number, number, number] | null;
}

function vacio(): EstadoGuerraRara {
  return { f: EG_FORMAT, pend: [], sen: [], cad: [], bat: [], cap: [], ult: -1_000_000_000, cai: null };
}

/** Cuánto dura cada eslabón (ticks); los de las ganas, lo que diga su parte. */
const DURA: Readonly<Record<string, number>> = {
  huyo: 3 * YEAR,
  caido: 10 * YEAR,
  cuerno: 3 * YEAR,
  vigilado: 2 * YEAR,
  nieve: RG.aniosNieve * YEAR,
  espia: RG.aniosEspia * YEAR,
  espia_falso: RG.aniosEspia * YEAR,
  desterrado: RG.aniosDesterrado * YEAR,
  guia: RG.aniosGuia * YEAR,
  batalla: RG.aniosBatalla * YEAR,
};

interface Pieza {
  c: number;
  a: number[];
  cl: Cl[];
  /** Lo que el desenlace necesita (hostil, hueste, eslabón…). */
  h?: Hostil;
  e?: Eslabon;
  n?: number;
  x?: string;
}

export class RarezasGuerra {
  /** Pruebas: cada carta con sus cláusulas, en el momento en que se arma (null en el juego). */
  onCarta: ((r: RegistroGuerra) => void) | null = null;
  /** Pruebas: toda tirada sale (no gasta azar) y no hace falta esperar entre dos sucesos. */
  siempre = false;
  private _rng: Rng | null = null;

  constructor(
    readonly sim: Sim,
    readonly rz: Rarezas,
    readonly sys: SystemsState | null,
  ) {}

  // ------------------------------------------------------------------ estado (perezoso: nace con el primer hecho)

  private get eg(): EstadoGuerraRara | null {
    const g = this.rz.st.g as EstadoGuerraRara | undefined;
    return g && g.f === EG_FORMAT ? g : null;
  }
  private get st(): EstadoGuerraRara {
    let g = this.eg;
    if (!g) {
      g = vacio();
      this.rz.st.g = g;
    }
    return g;
  }
  private get rng(): Rng {
    if (!this._rng) this._rng = this.sim.stream(FLUJO_RAREZAS_GUERRA);
    return this._rng;
  }
  private dif(): DificultadId {
    return guerraOf(this.sim)?.dif.id ?? defensaOf(this.sim)?.dif ?? "clasico";
  }
  private get ctx() {
    return eventsOf(this.sim)?.ctx ?? null;
  }
  private get pe(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }
  private nombre(p: number): string {
    return this.sim.names[p] ?? "Alguien";
  }
  private corto(p: number): string {
    return this.nombre(p).split(" ")[0];
  }
  private clanNombre(c: number): string {
    return worldOf(this.sim)?.world.clans[c]?.name ?? "forasteros";
  }
  /** El nombre de una hueste sin el artículo ("los Rok" → "Rok"): los textos ya lo ponen. */
  private hn(h: Hostil): string {
    return h.nombre.replace(/^(los|las) /i, "");
  }
  /** ¿Está en el mapa, vivo y detallado? */
  private aqui(p: number): boolean {
    const pe = this.pe;
    if (!pe || p < 0 || pe.dead[p]) return false;
    const a = this.agenteDe(p);
    return a >= 0 && this.sim.agents.activity[a] !== Activity.Dead && this.sim.agents.tier[a] === Tier.Detailed;
  }
  private valentia(p: number): number {
    const fac = (this.pe as unknown as { facet?: Uint8Array } | null)?.facet;
    return fac && p * NUM_FACETS + F.valentia < fac.length ? fac[p * NUM_FACETS + F.valentia] : 50;
  }
  private ansiedad(p: number): number {
    const fac = (this.pe as unknown as { facet?: Uint8Array } | null)?.facet;
    return fac && p * NUM_FACETS + F.ansiedad < fac.length ? fac[p * NUM_FACETS + F.ansiedad] : 50;
  }
  /** El colono de una persona, mirando los agentes (`People.agentOf` se rearma una vez por tick y puede ir atrás). */
  agenteDe(p: number): number {
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === p && ag.tier[a] !== Tier.Free) return a;
    return -1;
  }
  private adultosAqui(): number[] {
    const ag = this.sim.agents;
    const pe = this.pe;
    const out: number[] = [];
    if (!pe) return out;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (pe.ageOf(p) >= ADULT_AGE) out.push(p);
    }
    return out;
  }
  private eslabon(k: string, f: (e: Eslabon) => boolean = () => true): Eslabon | undefined {
    const g = this.eg;
    if (!g) return undefined;
    for (let i = g.cad.length - 1; i >= 0; i--) if (g.cad[i].k === k && f(g.cad[i])) return g.cad[i];
    return undefined;
  }
  private atar(e: Omit<Eslabon, "t"> & { t?: number }): Eslabon {
    const x: Eslabon = { t: this.sim.tick, ...e } as Eslabon;
    this.st.cad.push(x);
    if (this.st.cad.length > 64) this.st.cad.splice(0, this.st.cad.length - 64);
    const rel = guerraOf(this.sim);
    if (rel) rel.version++;
    return x;
  }
  private soltar(e: Eslabon): void {
    const g = this.eg;
    if (g) g.cad = g.cad.filter((x) => x !== e);
  }
  private pensar(p: number, label: string, v: number, dias: number): void {
    const ctx = this.ctx;
    if (ctx && p >= 0 && this.aqui(p)) addMoodThought(ctx, p, corto(label, 40), v, dias * DAY);
  }
  private aTodos(label: string, v: number, dias: number): void {
    for (const p of this.adultosAqui()) this.pensar(p, label, v, dias);
  }
  /** Saca a alguien del mapa vivo (se fue: huyó, se fue con los suyos, abrió la tranca). */
  private sacar(p: number): void {
    const pe = this.pe;
    if (!pe) return;
    const a = this.agenteDe(p);
    if (a < 0) return;
    if (this.sys) {
      releaseJob(this.sim, this.sys, a);
      this.sys.extra.clearPath(a);
    }
    this.sim.agents.remove(a);
  }
  /** Vuelve al mapa por el borde. */
  private traer(p: number): boolean {
    const sim = this.sim;
    const spot = sim.freeSpotsNear(1, sim.map.h >> 1, 0, 1)[0] ?? sim.freeSpotsNear(sim.map.w >> 1, sim.map.h >> 1, 0, 1)[0];
    if (spot === undefined) return false;
    sim.agents.add(spot, p, Tier.Detailed);
    return true;
  }

  // ------------------------------------------------------------------ partes de las ganas (GanasRarasHook)

  partes(c: number): ParteRara[] {
    const g = this.eg;
    if (!g) return [];
    const now = this.sim.tick;
    const out: ParteRara[] = [];
    for (const e of g.cad) {
      if (e.c !== c || now - e.t >= (DURA[e.k] ?? 0)) continue;
      const y = anioDe(e.t);
      if (e.k === "nieve") out.push({ k: "peso", p: RG.ganasNieve, frase: TX.nieve.parte(e.n, y), t: e.t });
      else if (e.k === "espia") out.push({ k: "codicia", p: RG.ganasEspia, frase: TX.espia.parte(e.x, y), t: e.t });
      else if (e.k === "espia_falso") out.push({ k: "codicia", p: RG.ganasEspiaFalso, frase: TX.espia.parteFalso(e.x, y), t: e.t });
      else if (e.k === "desterrado") out.push({ k: "ocasion", p: RG.ganasDesterrado, frase: TX.volvio.parte(e.x), t: e.t });
      else if (e.k === "guia") out.push({ k: "ocasion", p: RG.ganasGuia, frase: TX.caido.parteGuia(e.x, y), t: e.t });
      else if (e.k === "batalla") out.push({ k: "rencor", p: RG.ganasBatalla, frase: TX.dos.parte(e.x, y), t: e.t });
    }
    return out;
  }

  // ------------------------------------------------------------------ memoria y azar

  private reciente(id: string, des?: string): boolean {
    const d = RAREZA_GUERRA_DE.get(id)!;
    const pre = des ? `${id}:${des}` : `${id}:`;
    const v = this.rz.st.vistos;
    for (let k = v.length - 1; k >= 0; k--) {
      const f = v[k].f;
      if (des ? f === pre : f.startsWith(pre)) return d.anios > 0 && this.sim.tick - v[k].t < d.anios * YEAR;
    }
    return false;
  }
  private tirar(d: SucesoGuerraDef): boolean {
    if (this.siempre) return true;
    // El ritmo de la dificultad sube los sucesos por día; los de un choque ya dependen de cuántos choques hay y
    // guardan su probabilidad del contenido (un juego desquiciado, 2026-12-24: doblar "la batalla de los dos" la
    // volvía segura).
    if (d.cuando === "choque") return this.rng.int(100) < d.prob;
    const pct = RAREZAS_GUERRA_POR_DIFICULTAD[this.dif()].ritmoPct;
    return this.rng.int(100_000) < idiv(d.prob * pct, 100);
  }
  private separados(): boolean {
    const g = this.eg;
    if (!g || this.siempre) return true;
    return this.sim.tick - g.ult >= RAREZAS_GUERRA_POR_DIFICULTAD[this.dif()].entreDias * DAY;
  }

  // ------------------------------------------------------------------ la carta, la crónica y la memoria

  private contar(
    d: SucesoGuerraDef,
    des: string,
    o: { titulo: string; texto: string; cl: Cl[]; grav: "buena" | "mala" | "neutra"; cronica: string; a?: number[]; c: number; opciones?: string[]; au?: number; v?: Record<string, string>; i?: 2 | 3 },
  ): number {
    const sim = this.sim;
    const now = sim.tick;
    const a = (o.a ?? []).filter((p) => p >= 0);
    this.onCarta?.({ tick: now, id: d.id, des, clausulas: o.cl, senal: false });
    const porque = o.cl.map((c) => corto(c.t, 120));
    const card = sim.addCard({
      title: corto(o.titulo, 32),
      text: corto(o.texto, 230),
      options: (o.opciones ?? []).map((x) => corto(x, 40)),
      personId: a[0],
      gravity: o.grav,
      cause: porque.join(" "),
      porque,
      rareza: { grado: GRADOS[d.grado].nombre, linea: d.linea },
      source: `rareza:${d.id}`,
      auto: o.opciones ? (o.au ?? 0) : undefined,
    });
    const st = this.st;
    st.ult = now;
    if (o.opciones) st.pend.push({ card, id: d.id, o: des, a: o.a ?? [], c: o.c, v: o.v ?? {}, au: o.au ?? 0 });
    const rz = this.rz.st;
    rz.vistos.push({ f: `${d.id}:${des}`, t: now, s: 0, a: a[0] ?? -1 });
    if (rz.vistos.length > 400) rz.vistos.splice(0, rz.vistos.length - 400);
    for (const p of a) rz.personas.set(p, now);
    const linea = corto(o.cronica, 100);
    sim.cronica?.record({ t: now, k: HechoTipo.Otro, i: o.i ?? 2, s: `rareza:${d.id}:${des}`, a: a[0], b: a[1], x: linea });
    if (!o.opciones) sim.say(linea);
    this.ctx?.lore?.rareStory?.({ e: `rareza:${d.id}`, x: linea, ti: o.titulo, tono: d.tono, i: o.i ?? 2, p: a, my: d.mito });
    return card;
  }

  // ------------------------------------------------------------------ la pasada del día

  run(): void {
    const g = this.eg;
    const sim = this.sim;
    // Cartas con decisión que se cayeron de la lista: se elige la que iba sola.
    if (g) {
      for (const p of g.pend.slice()) if (!sim.cards.some((c) => c.id === p.card)) this.choose(p.card, p.au, true);
      for (const s of g.sen.slice()) {
        if (s.r < 0 && !sim.cards.some((c) => c.id === s.card)) s.r = 0;
        if (s.t1 <= sim.tick) this.desenlaceSenal(s);
      }
      g.cad = g.cad.filter((e) => sim.tick - e.t < (DURA[e.k] ?? YEAR));
    }
    this.mirarCaidos();
    this.capitulos();
    if (sim.agents.alive === 0 || !this.separados()) return;
    for (const d of RAREZAS_GUERRA) {
      if (d.cuando !== "dia") continue;
      if (!this.separados()) return;
      this.probarDia(d);
    }
  }

  private probarDia(d: SucesoGuerraDef): void {
    switch (d.id) {
      case "hueste_nieve": {
        if (this.reciente(d.id)) return;
        const p = this.piezaNieve();
        if (p && this.tirar(d)) this.nieve(d, p);
        return;
      }
      case "cuerno_solo": {
        const v = this.piezaCuernoVerdad();
        if (v && !this.reciente(d.id, "verdad")) {
          if (this.tirar(d)) this.cuerno(d, v, "verdad");
          return;
        }
        if (this.reciente(d.id)) return;
        const p = this.piezaCuerno();
        if (p && this.tirar(d)) this.cuerno(d, p, p.e ? "nadie" : "falsa");
        return;
      }
      case "prenda_queda": {
        if (this.reciente(d.id)) return;
        const p = this.piezaPrenda();
        if (p && this.tirar(d)) this.prenda(d, p);
        return;
      }
      case "forastero_pregunta": {
        if (this.reciente(d.id)) return;
        const p = this.piezaEspia();
        if (p && this.tirar(d)) this.espia(d, p);
        return;
      }
      case "el_que_volvio": {
        const p = this.piezaVolvio();
        if (p && this.tirar(d)) this.volvio(d, p);
        return;
      }
      case "caido_curado": {
        const p = this.piezaCaido();
        if (p && this.tirar(d)) this.caido(d, p);
        return;
      }
      case "abre_la_puerta": {
        if (this.reciente(d.id) || this.eg?.sen.some((s) => s.id === d.id)) return;
        const p = this.piezaPuerta();
        if (p && this.tirar(d)) this.senalPuerta(d, p);
        return;
      }
      case "manada_campamento": {
        if (this.reciente(d.id)) return;
        const p = this.piezaManada();
        if (p && this.tirar(d)) this.manada(d, p);
        return;
      }
      case "dios_en_la_boca": {
        if (this.reciente(d.id)) return;
        const p = this.piezaDios();
        if (p && this.tirar(d)) this.dios(d, p);
        return;
      }
    }
  }

  /** Para pruebas y demos: dispara el suceso si su causa se cumple (sin tirada ni separación). */
  forzar(id: string): boolean {
    const d = RAREZA_GUERRA_DE.get(id);
    if (!d) throw new Error(`Suceso raro de guerra desconocido: ${id}`);
    switch (id) {
      case "hueste_nieve": {
        const p = this.piezaNieve();
        return !!p && (this.nieve(d, p), true);
      }
      case "cuerno_solo": {
        const v = this.piezaCuernoVerdad();
        if (v) return this.cuerno(d, v, "verdad"), true;
        const p = this.piezaCuerno();
        return !!p && (this.cuerno(d, p, p.e ? "nadie" : "falsa"), true);
      }
      case "prenda_queda": {
        const p = this.piezaPrenda();
        return !!p && (this.prenda(d, p), true);
      }
      case "forastero_pregunta": {
        const p = this.piezaEspia();
        return !!p && (this.espia(d, p), true);
      }
      case "el_que_volvio": {
        const p = this.piezaVolvio();
        return !!p && (this.volvio(d, p), true);
      }
      case "caido_curado": {
        const p = this.piezaCaido();
        return !!p && (this.caido(d, p), true);
      }
      case "abre_la_puerta": {
        const p = this.piezaPuerta();
        return !!p && (this.senalPuerta(d, p), true);
      }
      case "manada_campamento": {
        const p = this.piezaManada();
        return !!p && (this.manada(d, p), true);
      }
      case "dios_en_la_boca": {
        const p = this.piezaDios();
        return !!p && (this.dios(d, p), true);
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ la hueste en la nieve (9d)

  private piezaNieve(): Pieza | null {
    const ca = campanaOf(this.sim);
    const w = worldOf(this.sim);
    if (!ca || !w || !ca.huestes.length) return null;
    const d = dateOf(this.sim.tick);
    if (d.season !== 3) return null;
    for (const h of ca.huestes) {
      if (h.e !== 1 || h.n < RG.nieveMin) continue;
      const bio = w.world.biome[h.y * w.world.w + h.x];
      if (!BIOMAS_NIEVE.includes(bio)) continue;
      if (this.eslabon("nieve", (e) => e.h === h.id)) continue;
      const A = this.clanNombre(h.a), B = this.clanNombre(h.b);
      const cl: Cl[] = [
        { t: TX.nieve.causaInvierno(d.day), ok: () => dateOf(this.sim.tick).season === 3 },
        { t: TX.nieve.causaHueste(A, h.n, B), ok: () => h.e === 1 && h.n >= RG.nieveMin },
        { t: TX.nieve.causaBioma(BIOMA_NOMBRE[bio] ?? "la nieve"), ok: () => BIOMAS_NIEVE.includes(w.world.biome[h.y * w.world.w + h.x]) },
      ];
      return { c: h.a, a: [], cl, n: h.id, x: B };
    }
    return null;
  }

  private nieve(d: SucesoGuerraDef, p: Pieza): void {
    const h = campanaOf(this.sim)!.huestes.find((x) => x.id === p.n)!;
    const casi = this.rng.int(100) < 40;
    const n0 = h.n;
    const quedan = casi ? Math.max(2, idiv(n0, 4)) : Math.max(2, idiv(n0, 2));
    const perdidos = n0 - quedan;
    const A = this.clanNombre(h.a);
    this.contar(d, casi ? "casi" : "mitad", {
      titulo: TX.nieve.titulo,
      texto: casi ? TX.nieve.casi(A, perdidos, quedan) : TX.nieve.mitad(A, perdidos, quedan),
      cl: p.cl,
      grav: "neutra",
      cronica: TX.nieve.cronica(A, perdidos),
      c: h.a,
    });
    h.n = quedan;
    this.atar({ k: "nieve", p: -1, c: h.a, n: perdidos, x: "", h: h.id });
  }

  // ------------------------------------------------------------------ el cuerno que sonó solo (9b)

  private vigiaHecho(): boolean {
    const de = defensaOf(this.sim);
    return !!de && de.obras.some((o) => o.k === "vigia" && o.e === ObraDefEstado.Hecha);
  }

  private piezaCuerno(): Pieza | null {
    const de = defensaOf(this.sim);
    if (!de || !de.activo || !this.vigiaHecho()) return null;
    if (de.hostiles.some((h) => h.fase !== FaseHostil.Fuera)) return null;
    const am = de.amenaza();
    if (!am) return null;
    const pe = this.pe;
    if (!pe) return null;
    for (const p of de.guardia) {
      if (!this.aqui(p)) continue;
      const es = pe.stressOf(p);
      const an = this.ansiedad(p);
      if (es < RG.estresVigia && an < RG.ansiedadVigia) continue;
      const n = this.corto(p);
      const e = this.eslabon("cuerno", (x) => x.p === p);
      const cl: Cl[] = [
        { t: TX.cuerno.causaVigia, ok: () => this.vigiaHecho() },
        { t: TX.cuerno.causaAmenaza(am), ok: () => !!defensaOf(this.sim)?.amenaza() },
        es >= RG.estresVigia ? { t: TX.cuerno.causaEstres(n, es), ok: () => pe.stressOf(p) >= RG.estresVigia } : { t: TX.cuerno.causaAnsioso(n), ok: () => this.ansiedad(p) >= RG.ansiedadVigia },
        { t: TX.cuerno.causaNadie, ok: () => !de.hostiles.some((h) => h.fase !== FaseHostil.Fuera) },
      ];
      if (e) cl.push({ t: TX.cuerno.causaAntes(n, anioDe(e.t)), ok: () => !!this.eslabon("cuerno", (x) => x.p === p) });
      return { c: -1, a: [p], cl, e };
    }
    return null;
  }

  private piezaCuernoVerdad(): Pieza | null {
    const de = defensaOf(this.sim);
    if (!de || !this.vigiaHecho()) return null;
    const h = de.hostiles.find((x) => x.fase === FaseHostil.Llegan && x.bando.k === "clan");
    if (!h) return null;
    const e = this.eslabon("cuerno", (x) => this.aqui(x.p));
    if (!e) return null;
    const n = this.corto(e.p);
    const cl: Cl[] = [
      { t: TX.cuerno.causaVigia, ok: () => this.vigiaHecho() },
      { t: TX.cuerno.causaAntes(n, anioDe(e.t)), ok: () => this.st.cad.includes(e) },
      { t: TX.cuerno.causaVerdad(this.hn(h)), ok: () => h.fase === FaseHostil.Llegan },
    ];
    return { c: h.bando.k === "clan" ? h.bando.clan : -1, a: [e.p], cl, h, e };
  }

  private cuerno(d: SucesoGuerraDef, p: Pieza, des: "falsa" | "nadie" | "verdad"): void {
    const v = p.a[0];
    const n = this.corto(v);
    if (des === "verdad") {
      const c = this.hn(p.h!);
      this.contar(d, des, { titulo: TX.cuerno.tituloVerdad, texto: TX.cuerno.verdad(n, c), cl: p.cl, grav: "mala", cronica: TX.cuerno.cronicaVerdad(n, c), a: [v], c: p.c, i: 3 });
      this.aTodos(TX.cuerno.animoVerdad, -3, 6);
      this.soltar(p.e!);
      return;
    }
    if (des === "nadie") {
      this.contar(d, des, { titulo: TX.cuerno.tituloNadie, texto: TX.cuerno.nadie(n), cl: p.cl, grav: "neutra", cronica: TX.cuerno.cronicaNadie(n), a: [v], c: -1 });
      this.pensar(v, TX.cuerno.animoVigia, -5, 8);
      return;
    }
    this.contar(d, des, { titulo: TX.cuerno.tituloFalsa, texto: TX.cuerno.falsa(n), cl: p.cl, grav: "neutra", cronica: TX.cuerno.cronicaFalsa(n), a: [v], c: -1 });
    this.aTodos(TX.cuerno.animoFalsa, -2, 2);
    this.pensar(v, TX.cuerno.animoVigia, -3, 6);
    this.atar({ k: "cuerno", p: v, c: -1, n: 0, x: "", h: -1 });
  }

  // ------------------------------------------------------------------ la prenda que no quiso volver (9a)

  private piezaPrenda(): Pieza | null {
    const rel = guerraOf(this.sim);
    const pe = this.pe;
    if (!rel || !pe || !rel.prendas.length) return null;
    const now = this.sim.tick;
    for (const pr of rel.prendas) {
      if (pr.nuestra || !this.aqui(pr.persona)) continue;
      const falta = pr.hasta - now;
      if (falta <= 0 || falta > RG.diasPrenda * DAY) continue;
      const p = pr.persona;
      let q = pe.livingPartner(p);
      let pareja = q >= 0 && this.aqui(q);
      if (!pareja) {
        q = -1;
        for (const x of this.adultosAqui()) if (x !== p && pe.relationKind(p, x) === RelKind.Amistad) {
          q = x;
          break;
        }
      }
      if (q < 0) continue;
      const n = this.corto(p), C = rel.nombre(pr.c), qn = this.corto(q);
      const pr0 = pr;
      const cl: Cl[] = [
        { t: TX.prenda.causaPlazo(n, C, Math.max(1, idiv(falta + DAY - 1, DAY))), ok: () => rel.prendas.includes(pr0) && pr0.hasta > this.sim.tick },
        pareja ? { t: TX.prenda.causaPareja(n, qn), ok: () => pe.livingPartner(p) === q } : { t: TX.prenda.causaAmigo(n, qn), ok: () => pe.relationKind(p, q) === RelKind.Amistad },
      ];
      return { c: pr.c, a: [p, q], cl, n: pr.hasta };
    }
    return null;
  }

  private prenda(d: SucesoGuerraDef, p: Pieza): void {
    const w = worldOf(this.sim);
    const rel = guerraOf(this.sim)!;
    const C = rel.nombre(p.c);
    const lazo = (w?.relation[p.c] ?? 0) >= 20;
    const n = this.corto(p.a[0]);
    this.contar(d, lazo ? "lazo" : "agravio", {
      titulo: TX.prenda.titulo,
      texto: TX.prenda.texto(n, C, lazo ? TX.prenda.reaccionLazo(C) : TX.prenda.reaccionAgravio(C)),
      cl: [...p.cl, lazo ? { t: TX.prenda.reaccionLazo(C), ok: () => (w?.relation[p.c] ?? 0) >= 20 } : { t: TX.prenda.reaccionAgravio(C), ok: () => (w?.relation[p.c] ?? 0) < 20 }],
      grav: "neutra",
      cronica: TX.prenda.cronicaQueda(n, C),
      a: p.a,
      c: p.c,
      opciones: [TX.prenda.volver, TX.prenda.quedarse],
      au: 0,
      v: { lazo: lazo ? "1" : "0" },
    });
  }

  // ------------------------------------------------------------------ el forastero que pregunta mucho (9a)

  private piezaEspia(): Pieza | null {
    const rel = guerraOf(this.sim);
    const w = worldOf(this.sim);
    const pe = this.pe;
    if (!rel || !w || !pe) return null;
    const mal = new Map<string, number>();
    for (const cl of w.world.clans) if (!w.gone[cl.id] && rel.ganas(cl.id) >= RG.ganasMinEspia) mal.set(cl.name, cl.id);
    if (!mal.size) return null;
    const prendas = new Set(rel.prendas.map((x) => x.persona));
    const bodas = new Set(rel.bodas.map((b) => b.b));
    const adultos = this.adultosAqui();
    for (const p of adultos) {
      if (prendas.has(p) || bodas.has(p)) continue;
      const ap = this.nombre(p).split(" ").slice(1).join(" ");
      let c = -1;
      for (const [nm, id] of mal) if (ap === nm || ap.startsWith(nm + " ")) c = id;
      if (c < 0) continue;
      if (pe.livingPartner(p) >= 0 || pe.childrenOf(p).some((h) => !pe.dead[h])) continue;
      const C = rel.nombre(c), n = this.corto(p), g0 = rel.ganas(c);
      let voz = -1, mejor = 0;
      for (const q of adultos) {
        if (q === p) continue;
        const s = pe.skillLevel(q, SOCIAL);
        if (s > mejor) (mejor = s), (voz = q);
      }
      const cl: Cl[] = [
        { t: TX.espia.causaGanas(C, g0), ok: () => rel.ganas(c) >= RG.ganasMinEspia },
        { t: TX.espia.causaSuyo(n, C), ok: () => this.aqui(p) },
        { t: TX.espia.causaSolo(n), ok: () => pe.livingPartner(p) < 0 },
      ];
      const nota = mejor >= RG.tratoNota;
      if (nota) cl.push({ t: TX.espia.causaVoz(this.corto(voz), mejor), ok: () => pe.skillLevel(voz, SOCIAL) >= RG.tratoNota });
      else cl.push({ t: TX.espia.causaSinVoz(mejor), ok: () => adultos.every((q) => q === p || pe.skillLevel(q, SOCIAL) < RG.tratoNota) });
      return { c, a: nota ? [p, voz] : [p], cl, n: nota ? 1 : 0 };
    }
    return null;
  }

  private espia(d: SucesoGuerraDef, p: Pieza): void {
    const rel = guerraOf(this.sim)!;
    const C = rel.nombre(p.c);
    const s = p.a[0];
    const n = this.corto(s);
    if (p.n === 1) {
      this.contar(d, "visto", {
        titulo: TX.espia.tituloNota,
        texto: TX.espia.nota(n, this.corto(p.a[1])),
        cl: p.cl,
        grav: "neutra",
        cronica: TX.espia.cronicaEchar(n),
        a: p.a,
        c: p.c,
        opciones: [TX.espia.echar, TX.espia.mentir],
        au: 0,
        v: { n },
      });
      return;
    }
    this.contar(d, "se_fue", { titulo: TX.espia.tituloSeFue, texto: TX.espia.seFue(n, C), cl: p.cl, grav: "mala", cronica: TX.espia.cronicaSeFue(n, C), a: [s], c: p.c });
    this.sacar(s);
    this.atar({ k: "espia", p: s, c: p.c, n: 0, x: n, h: -1 });
  }

  // ------------------------------------------------------------------ el que volvió (cadena de "el que huyó")

  private piezaVolvio(): Pieza | null {
    const pe = this.pe;
    if (!pe) return null;
    const e = this.eslabon("huyo", (x) => this.sim.tick - x.t >= RG.diasFuera * DAY && !pe.dead[x.p] && this.agenteDe(x.p) < 0);
    if (!e) return null;
    const n = this.corto(e.p);
    const cl: Cl[] = [
      { t: TX.volvio.causaHuyo(n, e.x, idiv(this.sim.tick - e.t, DAY)), ok: () => this.st.cad.includes(e) },
      { t: TX.volvio.causaVivo(n), ok: () => !pe.dead[e.p] && this.agenteDe(e.p) < 0 },
    ];
    return { c: e.c, a: [e.p], cl, e };
  }

  private rencorosos(p: number): number[] {
    const de = defensaOf(this.sim);
    if (!de) return [];
    const out = new Set<number>();
    for (const q of de.guardia) if (q !== p && this.aqui(q)) out.add(q);
    for (const s of de.secuelas) if (s.p !== p && this.aqui(s.p)) out.add(s.p);
    return [...out].sort((a, b) => a - b);
  }

  private volvio(d: SucesoGuerraDef, p: Pieza): void {
    const e = p.e!;
    const n = this.corto(e.p);
    this.contar(d, "a_la_puerta", {
      titulo: TX.volvio.titulo,
      texto: TX.volvio.texto(n, this.rencorosos(e.p).length),
      cl: p.cl,
      grav: "neutra",
      cronica: TX.volvio.cronicaRecibir(n),
      a: [e.p],
      c: e.c,
      opciones: [TX.volvio.recibir, TX.volvio.cerrar],
      au: 0,
    });
    this.soltar(e);
  }

  // ------------------------------------------------------------------ el caído que curamos (cadena de 9b)

  /** Mira la carta de los caídos de 9b: si se eligió curarlos, ata el eslabón. */
  private mirarCaidos(): void {
    const de = defensaOf(this.sim);
    if (!de) return;
    const c = de.caidos;
    if (c && c.card >= 0 && c.bando.k === "clan") {
      const g = this.eg;
      if (!g?.cai || g.cai[0] !== c.card) this.st.cai = [c.card, c.bando.clan, c.n, this.sim.tick];
    }
  }

  private piezaCaido(): Pieza | null {
    const rel = guerraOf(this.sim);
    const w = worldOf(this.sim);
    if (!rel || !w) return null;
    const e = this.eslabon("caido", (x) => this.sim.tick - x.t >= RG.diasCaido * DAY && !w.gone[x.c]);
    if (!e) return null;
    const C = rel.nombre(e.c);
    const g0 = rel.ganas(e.c);
    const guerra = rel.enGuerra(e.c) || g0 >= 55;
    const cl: Cl[] = [{ t: TX.caido.causaCurados(e.n, C, anioDe(e.t)), ok: () => this.st.cad.includes(e) }];
    if (rel.enGuerra(e.c)) cl.push({ t: TX.caido.causaGuerra(C), ok: () => rel.enGuerra(e.c) });
    else if (g0 >= 55) cl.push({ t: TX.caido.causaGanas(C, g0), ok: () => rel.ganas(e.c) >= 55 });
    else cl.push({ t: TX.caido.causaPaz(C, g0), ok: () => !rel.enGuerra(e.c) && rel.ganas(e.c) < 55 });
    const q = this.sim.lengua?.name(e.c + 1, "persona", (e.t * 2654435761) >>> 0).word ?? "Uno de ellos";
    return { c: e.c, a: [], cl, e, n: guerra ? 1 : 0, x: q };
  }

  private caido(d: SucesoGuerraDef, p: Pieza): void {
    const sim = this.sim;
    const C = this.clanNombre(p.c);
    const q = p.x!;
    if (p.n === 1) {
      this.contar(d, "guia", { titulo: TX.caido.tituloGuia, texto: TX.caido.guia(q, C), cl: p.cl, grav: "mala", cronica: TX.caido.cronicaGuia(q, C), c: p.c });
      this.aTodos(TX.caido.animoGuia, -2, 4);
      this.atar({ k: "guia", p: -1, c: p.c, n: 0, x: q, h: -1 });
    } else {
      this.contar(d, "regalo", { titulo: TX.caido.tituloRegalo, texto: TX.caido.regalo(q, C, RG.regaloPiedra, RG.regaloMineral), cl: p.cl, grav: "buena", cronica: TX.caido.cronicaRegalo(q, C), c: p.c });
      sim.stock.stone += RG.regaloPiedra;
      sim.stock.ore += RG.regaloMineral;
      worldOf(sim)?.relate(p.c, RG.lazoCaido);
    }
    this.soltar(p.e!);
  }

  // ------------------------------------------------------------------ el que abre la puerta (señal antes, 9b)

  private piezaPuerta(): Pieza | null {
    const de = defensaOf(this.sim);
    const pe = this.pe;
    if (!de || !pe || !de.cerradas.length) return null;
    const h = de.hostiles.find((x) => x.fase === FaseHostil.Asedian && x.bando.k === "clan");
    if (!h || h.bando.k !== "clan") return null;
    const c = h.bando.clan;
    const nm = this.clanNombre(c);
    for (const p of this.adultosAqui()) {
      const ap = this.nombre(p).split(" ").slice(1).join(" ");
      if (ap !== nm && !ap.startsWith(nm + " ")) continue;
      const m = pe.mood(p);
      if (m > RG.animoTraidor) continue;
      if (this.eslabon("vigilado", (x) => x.p === p)) continue;
      const n = this.corto(p);
      const cl: Cl[] = [
        { t: TX.puerta.causaAsedio(this.hn(h)), ok: () => h.fase === FaseHostil.Asedian && de.cerradas.length > 0 },
        { t: TX.puerta.causaSangre(n, nm), ok: () => this.aqui(p) },
        { t: TX.puerta.causaAnimo(n, m), ok: () => pe.mood(p) <= RG.animoTraidor },
      ];
      return { c, a: [p], cl, h };
    }
    return null;
  }

  private senalPuerta(d: SucesoGuerraDef, p: Pieza): void {
    const sim = this.sim;
    const n = this.corto(p.a[0]);
    this.onCarta?.({ tick: sim.tick, id: d.id, des: "senal", clausulas: p.cl, senal: true });
    const porque = p.cl.map((c) => corto(c.t, 120));
    const card = sim.addCard({
      title: TX.puerta.tituloSenal,
      text: corto(TX.puerta.senal(n), 230),
      options: [TX.puerta.vigilar, TX.puerta.dejar],
      personId: p.a[0],
      gravity: "mala",
      cause: porque.join(" "),
      porque,
      rareza: { grado: GRADOS[d.grado].nombre, linea: "Es una señal: todavía no pasó nada.", senal: true },
      source: `rareza:${d.id}`,
      auto: 0,
    });
    const dias = RAREZAS_GUERRA_POR_DIFICULTAD[this.dif()].senalDias;
    this.st.sen.push({ id: d.id, card, t0: sim.tick, t1: sim.tick + dias * DAY, r: -1, a: p.a, c: p.c, w: porque });
    this.st.ult = sim.tick;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: `rareza:${d.id}:senal`, a: p.a[0], x: corto(TX.puerta.tituloSenal + ".", 100) });
    sim.say(TX.puerta.tituloSenal + ".");
  }

  private desenlaceSenal(s: SenalG): void {
    const sim = this.sim;
    const d = RAREZA_GUERRA_DE.get(s.id)!;
    const g = this.st;
    g.sen = g.sen.filter((x) => x !== s);
    sim.cards = sim.cards.filter((c) => c.id !== s.card);
    const p = s.a[0];
    const n = this.corto(p);
    const de = defensaOf(sim);
    const h = de?.hostiles.find((x) => x.fase === FaseHostil.Asedian && x.bando.k === "clan" && x.bando.clan === s.c);
    const hace: Cl = { t: `Hace ${Math.max(1, idiv(sim.tick - s.t0, DAY))} días: ${s.w[0] ?? ""}`, ok: () => true };
    if (!h || !de || !this.aqui(p)) {
      this.contar(d, "se_fueron", { titulo: TX.puerta.tituloSeFueron, texto: TX.puerta.seFueron(n), cl: [hace, { t: "Ya no asedian la boca.", ok: () => !defensaOf(sim)?.hostiles.some((x) => x.fase === FaseHostil.Asedian && x.bando.k === "clan" && x.bando.clan === s.c) || !this.aqui(p) }], grav: "neutra", cronica: TX.puerta.cronicaSeFueron(n), a: [p], c: s.c });
      return;
    }
    if (s.r <= 0) {
      this.contar(d, "parado", { titulo: TX.puerta.tituloParado, texto: TX.puerta.parado(n), cl: [hace, { t: "Alguien dormía junto a la tranca, como se pidió.", ok: () => s.r <= 0 }], grav: "neutra", cronica: TX.puerta.cronicaParado(n), a: [p], c: s.c });
      this.pensar(p, TX.puerta.vigilado, -4, 10);
      this.atar({ k: "vigilado", p, c: s.c, n: 0, x: "", h: -1 });
      return;
    }
    const C = this.hn(h);
    this.contar(d, "abrio", { titulo: TX.puerta.tituloAbrio, texto: TX.puerta.abrio(n, C), cl: [hace, { t: "Nadie lo vigiló.", ok: () => s.r === 1 }], grav: "mala", cronica: TX.puerta.cronicaAbrio(n, C), a: [p], c: s.c, i: 3 });
    // La tranca abierta: la boca vuelve a estar abierta y el asalto del día es en la boca.
    const m = sim.map;
    for (const c of de.cerradas.slice()) {
      if (m.tiles[c.pos] === Tile.Rock) m.setTile(c.pos, c.tile as Tile);
    }
    de.cerradas = [];
    de.version++;
    this.sacar(p);
  }

  // ------------------------------------------------------------------ la manada y el campamento (C1 + 9b)

  private carrilDist(i: number): number {
    const fa = faunaFantasticaOf(this.sim);
    const m = this.sim.map;
    if (!fa || !fa.ruta.length) return 1e9;
    const largo = fa.ruta[0] === 0 ? m.h : m.w;
    const carril = Math.max(1, Math.min(largo - 2, fa.ruta[1] + fa.paso[4]));
    return Math.abs((fa.ruta[0] === 0 ? m.yOf(i) : m.xOf(i)) - carril);
  }

  private piezaManada(): Pieza | null {
    const de = defensaOf(this.sim);
    const fa = faunaFantasticaOf(this.sim);
    if (!de || !fa || fa.paso[2] !== 3 || !de.hostiles.length) return null;
    const h = de.hostiles.find((x) => (x.fase === FaseHostil.Acampan || x.fase === FaseHostil.Asedian) && !x.bestia && x.camp >= 0 && this.carrilDist(x.camp) <= RG.carrilManada);
    if (!h) return null;
    const cl: Cl[] = [
      { t: TX.manada.causaPaso(fa.paso[3]), ok: () => fa.paso[2] === 3 },
      { t: TX.manada.causaCamp(this.hn(h)), ok: () => this.carrilDist(h.camp) <= RG.carrilManada },
    ];
    return { c: h.bando.k === "clan" ? h.bando.clan : -1, a: [], cl, h };
  }

  private menos(h: Hostil, perdidos: number): void {
    const n = Math.max(0, h.grupo.n - perdidos);
    h.grupo = { ...h.grupo, fuerza: h.grupo.n > 0 ? Math.floor((h.grupo.fuerza * n) / h.grupo.n) : 0, n };
    defensaOf(this.sim)!.version++;
  }

  private manada(d: SucesoGuerraDef, p: Pieza): void {
    const h = p.h!;
    const perdidos = Math.max(1, idiv(h.grupo.n, 3));
    this.contar(d, "pisoteo", { titulo: TX.manada.titulo, texto: TX.manada.texto(this.hn(h), perdidos), cl: p.cl, grav: "buena", cronica: TX.manada.cronica(this.hn(h), perdidos), c: p.c, i: 3 });
    this.menos(h, perdidos);
    h.comida = idiv(h.comida, 2);
  }

  // ------------------------------------------------------------------ el dios en la boca (MD1 + 9b)

  private piezaDios(): Pieza | null {
    const de = defensaOf(this.sim);
    const di = diosesOf(this.sim);
    if (!de || !di || !de.hostiles.length) return null;
    const h = de.hostiles.find((x) => (x.fase === FaseHostil.Acampan || x.fase === FaseHostil.Asedian) && !x.bestia && x.grupo.n >= 3);
    if (!h) return null;
    for (const dg of di.despiertos()) {
      const e = dg.espiritu;
      const pod = di.poder(e).total;
      if (pod < RG.poderDios) continue;
      const nom = di.nombre(e);
      const cl: Cl[] = [
        { t: TX.dios.causaDios(nom, anioDe(dg.despierto * DAY), pod), ok: () => di.despierto(e) && di.poder(e).total >= RG.poderDios },
        { t: TX.dios.causaCamp(this.hn(h)), ok: () => h.fase === FaseHostil.Acampan || h.fase === FaseHostil.Asedian },
      ];
      return { c: h.bando.k === "clan" ? h.bando.clan : -1, a: [], cl, h, x: nom };
    }
    return null;
  }

  private dios(d: SucesoGuerraDef, p: Pieza): void {
    const h = p.h!;
    const se = Math.max(1, idiv(h.grupo.n, 5));
    this.contar(d, "se_van", { titulo: TX.dios.titulo, texto: TX.dios.texto(p.x!, this.hn(h), se), cl: p.cl, grav: "buena", cronica: TX.dios.cronica(p.x!, this.hn(h), se), c: p.c });
    this.menos(h, se);
  }

  // ------------------------------------------------------------------ al terminar un choque en la ciudad (9b)

  alChoque(res: ChoqueResultado, h: Hostil): void {
    this.mirarCaidos(); // la carta de los caídos nace en el mismo choque, antes de que lleguen los oyentes
    if (h.bando.k !== "clan" || res.lances < 2) return;
    const c = h.bando.clan;
    const bat = this.nombrarBatalla(res, h, c);
    this.epitetoHeroe(res, bat);
    if (!this.separados()) return;
    const dos = RAREZA_GUERRA_DE.get("batalla_de_dos")!;
    const g0 = res.golpes.filter((g) => g.bando === 0).length, g1 = res.golpes.filter((g) => g.bando === 1).length;
    if (res.cede === null && g0 > 0 && g1 > 0 && !this.reciente(dos.id) && this.tirar(dos)) {
      const cl: Cl[] = [
        { t: TX.dos.causaParejo(bat, res.lances), ok: () => res.cede === null },
        { t: TX.dos.causaGolpes(g0, g1), ok: () => g0 > 0 && g1 > 0 },
      ];
      this.contar(dos, "las_dos_cronicas", { titulo: TX.dos.titulo, texto: TX.dos.texto(bat, this.hn(h)), cl, grav: "neutra", cronica: TX.dos.cronica(bat, this.hn(h)), c, i: 3 });
      this.aTodos(TX.dos.animo(bat), 2, 4);
      this.atar({ k: "batalla", p: -1, c, n: 0, x: bat, h: -1 });
      return;
    }
    const huy = RAREZA_GUERRA_DE.get("el_que_huyo")!;
    if (res.cede !== "nosotros" || this.reciente(huy.id)) return;
    const de = defensaOf(this.sim);
    if (!de) return;
    const golpeados = new Set(res.golpes.filter((g) => g.bando === 0).map((g) => g.persona));
    let p = -1, v = 101;
    for (const q of de.guardia) {
      if (!this.aqui(q) || golpeados.has(q)) continue;
      const vq = this.valentia(q);
      if (vq <= RG.valentiaHuye && vq < v) (v = vq), (p = q);
    }
    if (p < 0 || !this.tirar(huy)) return;
    const n = this.corto(p);
    const ep = this.epiteto(p);
    const cl: Cl[] = [
      { t: TX.huyo.causaCede(bat), ok: () => res.cede === "nosotros" },
      { t: TX.huyo.causaGuardia(n), ok: () => de.guardia.includes(p) },
      { t: TX.huyo.causaMiedo(n, v), ok: () => this.valentia(p) <= RG.valentiaHuye },
    ];
    this.contar(huy, "al_monte", { titulo: TX.huyo.titulo(n), texto: TX.huyo.texto(n, ep), cl, grav: "mala", cronica: TX.huyo.cronica(n, bat), a: [p], c });
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: "guerra:epiteto:cobarde", a: p, x: corto(EPITETO.cobarde(n, ep), 100) });
    const pe = this.pe;
    const pareja = pe ? pe.livingPartner(p) : -1;
    if (pareja >= 0) this.pensar(pareja, TX.huyo.animoPareja(n), -5, 10);
    this.sacar(p);
    this.atar({ k: "huyo", p, c, n: 0, x: bat, h: -1 });
  }

  private epiteto(p: number): string {
    const nm = this.sim.lengua?.fresh(0, "epiteto", (Math.imul(p + 1, 0x9e3779b1) ^ this.sim.tick) >>> 0);
    return nm ? `${nm.word} («${nm.spanish ?? nm.gloss}»)` : "el del monte";
  }

  /** El nombre de la batalla por su lugar y lo que pasó (en la lengua y en castellano), con su hecho en la crónica. */
  private nombrarBatalla(res: ChoqueResultado, h: Hostil, c: number): string {
    const sim = this.sim;
    const L = BATALLA.lugar;
    const P = BATALLA.pasa;
    const lugar = res.causas.includes("La puerta cedió") || res.puerta > 0 ? L.puerta : h.postura === "salir" ? L.campo : L.boca;
    const hora = Math.floor((sim.tick % DAY) / (DAY / 24));
    const pasa =
      dateOf(sim.tick).season === 3 ? P.invierno
      : res.cede === null ? P.parejo
      : res.golpes.some((g) => g.grado === "muerte") ? P.sangre
      : h.comida <= 0 ? P.hambre
      : hora < 5 || hora >= 21 ? P.noche
      : res.cede === "ellos" ? P.ganamos
      : P.perdimos;
    const st = this.st;
    let es = `${lugar.es} ${pasa.es}`;
    const lengua = sim.lengua;
    let w = lengua ? `${cap(lengua.word(0, lugar.sig as never))} ${cap(lengua.word(0, pasa.sig as never))}` : es;
    const igual = st.bat.filter((b) => b[1] === es || b[1].startsWith(es + " ")).length;
    if (igual > 0) {
      const ord = ["", "", " II", " III", " IV", " V"][Math.min(5, igual + 1)] || ` ${igual + 1}`;
      es += ord;
      w += ord;
    }
    st.bat.push([w, es, c, sim.tick, res.cede ?? "parejo"]);
    if (st.bat.length > 40) st.bat.splice(0, st.bat.length - 40);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "guerra:batalla", x: BATALLA.cronica(w, es, this.clanNombre(c)) });
    return es;
  }

  /** Quien sostuvo la boca en una victoria (el de más Combate de la guardia que no cayó) gana epíteto. */
  private epitetoHeroe(res: ChoqueResultado, bat: string): void {
    if (res.cede !== "ellos" || res.lances < 3) return;
    const de = defensaOf(this.sim);
    const pe = this.pe;
    if (!de || !pe) return;
    const golpeados = new Set(res.golpes.filter((g) => g.bando === 0 && g.grado !== "leve").map((g) => g.persona));
    let p = -1, best = -1;
    for (const q of de.guardia) {
      if (!this.aqui(q) || golpeados.has(q)) continue;
      const s = pe.skillLevel(q, SKILL_COMBATE);
      if (s > best) (best = s), (p = q);
    }
    if (p < 0) return;
    const ep = this.epiteto(p);
    // Peleas, parte 7 ("Huellas y fama"): con qué arma sostuvo la boca y a quién de la guardia cubrió cuando cayó; de
    // ahí sale su apodo (`s2`, lo muestra la biografía). Solo cambia el texto del mismo hecho (src/core/guerra/fama.ts).
    const arma = armaDeFama(this.sim, p);
    const cub = cubiertoEn(res.golpes, p, de.guardia);
    const cubN = cub >= 0 ? this.corto(cub) : null;
    this.sim.cronica?.record({
      t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: "guerra:epiteto:heroe", a: p,
      x: corto(FAMA.heroe(this.corto(p), ep, bat, arma, cubN), 180), s2: FAMA.apodoHeroe(arma, esMujer(this.sim, p), cubN),
    });
    this.pensar(p, EPITETO.animoHeroe, 6, 20);
  }

  // ------------------------------------------------------------------ el capítulo de cada guerra (9a)

  private capitulos(): void {
    const rel = guerraOf(this.sim);
    if (!rel || !rel.guerras.length) return;
    for (const g of rel.guerras) {
      if (g.hasta < 0 || this.eg?.cap.includes(g.id)) continue;
      const st = this.st;
      st.cap.push(g.id);
      if (st.cap.length > 64) st.cap.splice(0, st.cap.length - 64);
      const C = rel.nombre(g.c);
      const bats = st.bat.filter((b) => b[2] === g.c && b[3] >= g.desde && b[3] <= g.hasta).map((b) => b[1]);
      const fin = g.terminos.length ? CAPITULO.terminos(g.terminos.map((t) => t.linea.toLowerCase()).slice(0, 3).join(", ")) : CAPITULO.blanca;
      const razon = g.razon.frase ? g.razon.frase[0].toLowerCase() + g.razon.frase.slice(1) : "sin razón dicha";
      const x = CAPITULO.texto(C, anioDe(g.desde), anioDe(g.hasta), razon, g.choques, bats.slice(0, 3).join(", "), fin);
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 3, s: "guerra:capitulo", x });
    }
  }

  /**
   * Solo para `?demo=rarezas` → `demoRareza("guerra")`: un choque parejo y uno perdido contra el clan más cercano
   * (la batalla de los dos, el que huyó con su epíteto) y, como si hubieran pasado 41 días, el que volvió.
   */
  demo(): void {
    const sim = this.sim;
    const de = defensaOf(sim);
    if (!de) return;
    const w = worldOf(sim);
    const c = w ? w.world.clans.findIndex((x) => !w.gone[x.id]) : 2;
    const g = de.guardia.length ? de.guardia : this.adultosAqui();
    const fac = (this.pe as unknown as { facet?: Uint8Array } | null)?.facet;
    if (g[0] !== undefined && fac) fac[g[0] * NUM_FACETS + F.valentia] = 10;
    const nombre = `los ${this.clanNombre(Math.max(0, c))}`;
    const h = { id: -1, bando: { k: "clan", clan: Math.max(0, c) }, nombre, postura: "cerrar", comida: 5, grupo: { n: 10, fuerza: 50, aguante: 50, nombrados: [] } } as unknown as Hostil;
    const golpe = (bando: 0 | 1, persona = -1) => ({ lance: 1, bando, a: -1, persona, grado: "grave", de: "un hacha", avisoHoras: 0, enElActo: false, secuela: false }) as ChoqueResultado["golpes"][number];
    const res = (cede: ChoqueResultado["cede"], golpes: ChoqueResultado["golpes"]) => ({ golpes, cede, lances: 4, botin: { bienes: {}, cautivos: [] }, aguante: [40, 40], puerta: 0, causas: [] }) as unknown as ChoqueResultado;
    this.siempre = true;
    this.alChoque(res(null, [golpe(0), golpe(1)]), h);
    this.alChoque(res("nosotros", [golpe(1)]), h);
    const e = this.eslabon("huyo");
    if (e) e.t -= (RG.diasFuera + 1) * DAY;
    this.forzar("el_que_volvio");
    this.siempre = false;
  }

  // ------------------------------------------------------------------ respuestas

  choose(card: number, option: number, sola = false): boolean {
    const g = this.eg;
    if (!g) return false;
    const s = g.sen.find((x) => x.card === card);
    if (s) {
      if (s.r < 0) {
        s.r = option === 1 ? 1 : 0;
        this.sim.say(s.r === 0 ? TX.puerta.resVigilar(this.corto(s.a[0])) : TX.puerta.resDejar(this.corto(s.a[0])));
      }
      return true;
    }
    const k = g.pend.findIndex((x) => x.card === card);
    if (k < 0) return false;
    const p = g.pend[k];
    g.pend.splice(k, 1);
    if (sola) option = p.au;
    this.responder(p, option);
    return true;
  }

  private responder(p: PendG, op: number): void {
    const sim = this.sim;
    const rel = guerraOf(sim);
    const pe = this.pe;
    const rec = (s: string, x: string) => sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: `rareza:${p.id}:${p.o}:${s}`, a: p.a[0], b: p.a[1], x: corto(x, 100) });
    if (p.id === "prenda_queda") {
      const persona = p.a[0];
      const n = this.corto(persona), C = this.clanNombre(p.c);
      if (op === 1 && rel && this.aqui(persona)) {
        rel.prendas = rel.prendas.filter((x) => x.persona !== persona);
        rel.version++;
        if (p.v.lazo === "1") {
          worldOf(sim)?.relate(p.c, RG.lazoPrenda);
          sim.say(TX.prenda.resQuedaLazo(n, C));
        } else {
          worldOf(sim)?.relate(p.c, -RG.agravioPrenda);
          sim.say(TX.prenda.resQuedaAgravio(n, C));
        }
        rec("queda", TX.prenda.cronicaQueda(n, C));
      } else {
        sim.say(TX.prenda.resVuelve(n));
        if (p.a[1] >= 0) this.pensar(p.a[1], TX.prenda.animoPareja(n), -4, 15);
        rec("vuelve", TX.prenda.cronicaVuelve(n, C));
      }
      return;
    }
    if (p.id === "forastero_pregunta") {
      const s = p.a[0];
      const n = this.corto(s);
      if (op === 1) {
        sim.say(TX.espia.resMentir(n));
        rec("mentir", TX.espia.cronicaMentir(n));
        this.sacar(s);
        this.atar({ k: "espia_falso", p: s, c: p.c, n: 0, x: n, h: -1 });
      } else {
        sim.say(TX.espia.resEchar(n));
        rec("echar", TX.espia.cronicaEchar(n));
        this.sacar(s);
        worldOf(sim)?.relate(p.c, -2);
      }
      return;
    }
    if (p.id === "el_que_volvio") {
      const q = p.a[0];
      const n = this.corto(q);
      if (!pe || pe.dead[q]) return;
      if (op === 1) {
        sim.say(TX.volvio.resCerrar(n));
        rec("cerrar", TX.volvio.cronicaCerrar(n));
        const pareja = pe.livingPartner(q);
        if (pareja >= 0) this.pensar(pareja, TX.volvio.animoPareja(n), -8, 15);
        this.atar({ k: "desterrado", p: q, c: p.c, n: 0, x: n, h: -1 });
      } else if (this.agenteDe(q) < 0 && this.traer(q)) {
        sim.say(TX.volvio.resRecibir(n));
        rec("recibir", TX.volvio.cronicaRecibir(n));
        for (const r of this.rencorosos(q)) {
          pe.setRelation(r, q, RelKind.Rencor, -30);
        }
        this.pensar(q, TX.volvio.animo, -6, 20);
      }
    }
  }

  /** La carta de los caídos de 9b se respondió (lo llama el oyente de "choose" antes de que 9b la borre). */
  alElegir(card: number, option: number): void {
    const g = this.eg;
    if (!g?.cai || g.cai[0] !== card) return;
    const [, c, n, t] = g.cai;
    g.cai = null;
    if (option === 0) this.atar({ k: "caido", p: -1, c, n, x: "", h: -1, t });
  }
}

const modules = new WeakMap<Sim, RarezasGuerra>();

/** Los sucesos raros de guerra de una simulación (undefined sin sucesos raros o sin guerra ni defensa). */
export function rarezasGuerraOf(sim: Sim): RarezasGuerra | undefined {
  return modules.get(sim);
}

/**
 * Lo instala registerSystems al final (después de la guerra, la defensa, la campaña, la fauna y los dioses): sin
 * sucesos raros o sin ninguno de los módulos de la guerra no hace nada.
 */
export function installRarezasGuerra(sim: Sim, sys: SystemsState | null): RarezasGuerra | null {
  const rz = rarezasOf(sim);
  if (!rz || (!guerraOf(sim) && !defensaOf(sim) && !campanaOf(sim))) return null;
  const mod = new RarezasGuerra(sim, rz, sys);
  modules.set(sim, mod);
  registrarGanasRaras(sim, { partes: (c) => mod.partes(c) });
  const de = defensaOf(sim);
  if (de) de.alChoque.push((r, h) => mod.alChoque(r, h));
  // La carta de los caídos de 9b ya quedó anotada al terminar el choque (`mirarCaidos`): aquí solo se ve qué se eligió.
  sim.onCommand("choose", (_s, cmd) => {
    if (cmd.type === "choose") {
      mod.alElegir(cmd.card, cmd.option);
      mod.choose(cmd.card, cmd.option);
    }
  });
  sim.addSystem({ name: "rarezas-guerra", period: PERIOD, offset: OFFSET, run: () => mod.run() });
  return mod;
}
