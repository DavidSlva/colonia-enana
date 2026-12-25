/**
 * "Magia y dioses", tramo MD1: los dioses que despiertan (docs/diseno.md, "Magia y dioses", "Los dioses" y "Lo
 * desquiciado"; decisión "Magia y dioses: diseño" y "MD1" de docs/decisiones.md).
 *
 * El dios ES el espíritu de la roca de `lore/` despierto: no se cambia el bloque "tradicion" (el favor es `Spirit.fa`).
 * La doctrina, el credo apartado y el lugar del rito son los de `sociedad/` (se leen; el bloque "sociedad" no cambia).
 *
 *  - DESPERTAR: un espíritu junta días (`racha`) mientras es el de un credo, tiene altar desde hace un año y 5
 *    creyentes (o un tercio de los adultos, lo menor); cada día con favor ≥ 30 (o con una súplica en los últimos 30
 *    días) suma uno; al llegar a 30, despierta. Si falta lo de base, la cuenta vuelve a 0. Se DUERME tras 10 años con
 *    menos de 2 creyentes.
 *  - PODER (puro, no se guarda): creyentes, altar o templo, reliquias (MD3, `reliquiasHook`) y relatos.
 *  - OFENSAS: la de su esfera principal, medida por ganchos en el momento (`ofensas.ts`), más profanar y romper un
 *    voto. Las órdenes del jugador que ofenden se avisan en la tarjeta antes del toque (`ofenderia`, `tarjeta`).
 *  - LA ESCALERA, una vez por día: votos, olvido, aviso (favor ≤ −30 y ofensa pendiente; Expiar, Arreglar o
 *    Dejarlo), castigo espejo pasados los días de la dificultad, favor (uno por estación), señal, súplica y milagro en
 *    una crisis, avatar rarísimo; lo desquiciado (antojo, celos, doble filo, tomar partido) con su flujo propio.
 *  - LO QUE CONSULTAN LOS DEMÁS: `st.arcano` (events/state.ts) encadenado: derrumbe, cuencaPiso, avisoExtra, esconde.
 *  - FASE 9: `FeHook` en `ganchosDe(sim).fe` (ganas por fe y perjurio).
 *
 * Mientras ningún espíritu junta días ni despierta, este módulo no escribe nada, no crea su bloque ni sus flujos y no
 * saca azar de nadie (prueba T2): solo lee.
 *
 * Determinismo: azar solo de "dioses-actos" (escalera) y "dioses-antojo" (lo desquiciado), creados al despertar el
 * primero. Se instala al final de `registerSystems` (después del estado vivo), así su bloque, si nace en la partida,
 * queda en el mismo lugar del archivo que al cargarlo.
 */
import type { Sim } from "../sim";
import type { Rng } from "../rng";
import { TICKS_PER_DAY, TICKS_PER_YEAR, DAYS_PER_SEASON, dateOf } from "../calendar";
import { ESFERAS, type Esfera } from "../../content/types";
import { TEMPERAMENTOS } from "../../content/tradicion";
import { DIOS_ESFERAS, CARTAS_DIOSES, PODER_TEXTOS, PROFANACIONES, DIOSES_MD1, DIOSES_MD7, EXPIAR_COSTO, RECURSO_NOMBRE } from "../../content/dioses";
import { dificultadDe, type Dificultad, type DificultadId } from "../../content/dificultad";
import {
  DIOSES_BLOB, DIOSES_ACTOS_STREAM, DIOSES_ANTOJO_STREAM, DESPIERTA_DIAS, DESPIERTA_ALTAR_ANIOS, DESPIERTA_CREYENTES,
  DESPIERTA_FAVOR, DUERME_ANIOS, DUERME_CREYENTES, PODER_ALTAR, PODER_TEMPLO, PODER_RELIQUIAS_TOPE, PODER_SENAL,
  PODER_FAVOR, PODER_PARTIDO, PODER_MILAGRO, PODER_AVATAR, FAVOR_DA, FAVOR_ENOJADO, FAVOR_COBRADO, VOTO_ROTO, CELOS_PASO,
  MILAGRO_CADA_ANIOS, OFENSAS_TOPE, VOTOS_TOPE, cadenaCorta, tintaDe,
  type DiosesApi, type OfensaK, type RespuestaRuego, type PoderRenglon, type DiosesVista, type DiosVista, type DiosesFoto,
  type Eslabon, type ActoK, type Voto,
} from "./api";
import { DiosesEstado, ACTOS_LOG, type DiosG, type OfensaG, type EfectoG } from "./estado";
import { loreOf, type Lore } from "../lore";
import { sociedadOf, type Sociedad } from "../sociedad";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import type { ArcanoGanchos } from "../events/state";
import { rarezasOf } from "../events/rarezas";
import { ganchoArcano, type GanchoArcano } from "../events/rarezas/arcano";
import { HechoTipo } from "../cronica/api";
import { ganchosDe, type FeHook, type BandoId } from "../guerra/api";
import { exteriorOf } from "../exterior";
import { erasOf } from "../eras";
import { People } from "../people";
import type { SystemsState } from "../systems/state";
import { instalarOfensas, causaSigue } from "./ofensas";
import { instalarEras } from "./eras";
import { aplicarFavor, aplicarCastigo, aplicarMilagro, aplicarAntojo, aplicarDobleFilo, crisisDe, type Crisis } from "./actos";

export { DiosesEstado } from "./estado";

const DIA = TICKS_PER_DAY;
const DIAS_ANIO = TICKS_PER_YEAR / TICKS_PER_DAY;
const ESF_INDEX = new Map<string, number>(ESFERAS.map((e, i) => [e, i]));
/** Días sin aviso tras los que se olvida una ofensa pendiente (× diosOlvidoPct / 100… al revés: más % = más rápido). */
const OLVIDO_DIAS = 40;
/** Lo que baja el favor una ofensa de su esfera; tope por día y dios (las profanaciones y los votos no tienen tope). */
const OFENSA_FAVOR = -10;
const PROFANA_FAVOR = -30;
const CAIDA_DIA_TOPE = -20;
/** Lo que sube el favor una expiación y un arreglo. */
const EXPIAR_FAVOR = 15;
const ARREGLO_FAVOR = 5;
/** Señal sin causa: 1 de cada tantos días (× diosActosPct). Favor: probabilidad por día (‰) una vez cumplida la estación. */
const SENAL_CADA = 20;
const FAVOR_PPM_DIA = 150;
/** Carta de señal con causa: como mucho una cada tantos días por dios. */
const SENAL_CARTA_DIAS = 10;
/** Súplica: como mucho una carta por estación; crisis de hambre y otras (actos.ts). */
const SUPLICA_CADA = DAYS_PER_SEASON;
/** Avatar: como mucho uno cada tantos años por dios; dura un día. */
const AVATAR_CADA_ANIOS = 10;
/** Doble filo del generoso (1 de cada tantos favores) y tomar partido (1 de cada tantas cartas). */
const DOBLE_FILO_DE = 3;
const PARTIDO_DE = 2;

/**
 * MD7: lo que las esferas de las eras (dioses/eras.ts) le suman a los dioses. Un espíritu de una era no es de un credo:
 * su "altar" es la obra que lo ancla (el horno de fundir para la fragua) y sus creyentes, los de su oficio.
 */
export interface DiosesErasHook {
  /** La obra que ancla a un espíritu de una era (null si no es de una era o no hay obra). */
  altar(e: number): { pos: number; desde: number; templo: boolean; texto: string } | null;
  /** Los creyentes de un espíritu de una era (null si no es de una era). */
  fieles(e: number, adultos: number[]): number[] | null;
  /** El renglón del poder por la era alcanzada (null antes del Bronce: cerca al principio). */
  poderEra(): PoderRenglon | null;
  /** Una vez por día, después de los despertares de los credos: nacen y despiertan los de las eras. */
  dia(adultos: number[]): void;
  /** Lo que le falta a cada espíritu de una era para despertar (panel). */
  faltas(adultos: number[]): { espiritu: number; nombre: string; falta: string[]; dias: number }[];
  /** Índice de esfera que dibuja la vista (las de las eras usan la de siempre que más se les parece). */
  vista(esfera: number): number;
}

const fill = (s: string, v: Record<string, string | number>): string => s.replace(/\{([a-z.]+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
const nombre1 = (sim: Sim, p: number): string => (p >= 0 ? (sim.names[p] ?? "Alguien").split(" ")[0] : "la colonia");
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class Dioses implements DiosesApi {
  st: DiosesEstado;
  /** Sube con cada cambio que ve la pantalla. */
  version = 0;
  readonly dif: Dificultad;
  /** MD3: reliquias consagradas por dios (para el poder). Sin MD3, ninguna. No se guarda. */
  reliquiasHook: ((espiritu: number) => number) | null = null;
  /** MD7 (dioses/eras.ts): las esferas de las eras. Sin él, todo como antes. No se guarda. */
  erasHook: DiosesErasHook | null = null;
  private registrado = false;
  private poderCache = new Map<number, { dia: number; v: { total: number; causas: PoderRenglon[] } }>();

  constructor(
    readonly sim: Sim,
    readonly sys: SystemsState | null,
    dif: DificultadId | undefined,
    st?: DiosesEstado,
  ) {
    this.dif = dificultadDe(dif);
    this.st = st ?? new DiosesEstado();
    if (st) this.registrar();
  }

  // ---------------------------------------------------------------- lo que se lee de otros

  get lore(): Lore | undefined {
    return loreOf(this.sim);
  }
  get soc(): Sociedad | undefined {
    return sociedadOf(this.sim);
  }
  get dia(): number {
    return Math.floor(this.sim.tick / DIA) + 1;
  }
  get actos(): Rng {
    return this.sim.stream(DIOSES_ACTOS_STREAM);
  }
  get antojo(): Rng {
    return this.sim.stream(DIOSES_ANTOJO_STREAM);
  }

  /** El bloque se registra la primera vez que hay algo que guardar (y al cargar uno). */
  registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(DIOSES_BLOB, () => this.st.serialize());
  }

  nombre(e: number): string {
    return this.lore?.st.spirits[e]?.n ?? "el espíritu";
  }
  esferaDe(e: number): Esfera {
    return ESFERAS[this.lore?.st.spirits[e]?.es[0] ?? 0];
  }
  temperamento(e: number): string {
    return TEMPERAMENTOS[this.lore?.st.spirits[e]?.te ?? 0]?.id ?? "generoso";
  }
  diosDe(e: number): DiosG | undefined {
    return this.st.dioses.find((d) => d.espiritu === e);
  }
  despiertos(): DiosG[] {
    return this.st.dioses.filter((d) => d.despierto >= 0);
  }

  /** Credo (0 doctrina, 1 apartado) del espíritu, o -1. */
  credoDe(e: number): number {
    const c = this.soc?.credos ?? [];
    for (let k = 0; k < c.length; k++) if (c[k].e === e) return k;
    return -1;
  }

  /** El altar (lugar del rito) de su credo, o null. */
  altarDe(e: number): { pos: number; desde: number; templo: boolean } | null {
    const k = this.credoDe(e);
    if (k < 0) return this.erasHook?.altar(e) ?? null;
    return this.soc?.ritos.find((r) => r.k === k) ?? null;
  }

  /** Creyentes del dios: los fieles de su credo; sin credo, los creyentes que lo veneran (adultos de hoy). */
  fieles(e: number, adultos?: number[]): number[] {
    const so = this.soc;
    const lo = this.lore;
    if (!so || !lo) return [];
    const ad = adultos ?? so.adultos();
    const k = this.credoDe(e);
    const c1 = so.credos[1];
    if (k === 1) {
      const set = new Set(c1.m);
      return ad.filter((p) => set.has(p));
    }
    const m1 = new Set(c1?.m ?? []);
    if (k < 0) {
      const fe = this.erasHook?.fieles(e, ad);
      if (fe) return fe;
    }
    if (k === 0) return ad.filter((p) => lo.believer(p) && !m1.has(p));
    return ad.filter((p) => lo.believer(p) && !m1.has(p) && lo.patron(p) === e);
  }

  // ---------------------------------------------------------------- la API

  despierto(e: number): boolean {
    return (this.diosDe(e)?.despierto ?? -1) >= 0;
  }

  poder(e: number): { total: number; causas: PoderRenglon[] } {
    const dia = this.dia;
    const c = this.poderCache.get(e);
    if (c && c.dia === dia) return c.v;
    const v = this.calcPoder(e);
    this.poderCache.set(e, { dia, v });
    return v;
  }

  private calcPoder(e: number): { total: number; causas: PoderRenglon[] } {
    const lo = this.lore;
    if (!lo || !this.despierto(e)) return { total: 0, causas: [] };
    const causas: PoderRenglon[] = [];
    const f = this.fieles(e);
    let dev = 0;
    for (const p of f) dev += lo.devotion(p);
    const nc = Math.min(60, Math.floor(dev / 25));
    causas.push({ texto: fill(PODER_TEXTOS.creyentes, { n: f.length }), n: nc });
    const al = this.altarDe(e);
    if (al) causas.push(al.templo ? { texto: PODER_TEXTOS.templo, n: PODER_TEMPLO } : { texto: "texto" in al ? String(al.texto) : PODER_TEXTOS.altar, n: PODER_ALTAR });
    const rel = Math.min(PODER_RELIQUIAS_TOPE, Math.max(0, this.reliquiasHook?.(e) ?? 0));
    if (rel > 0) causas.push({ texto: PODER_TEXTOS.reliquias, n: rel });
    let rel2 = 0;
    for (const s of lo.st.stories) if (s.s === e && s.k.length > 0) rel2 += 2;
    rel2 = Math.min(10, rel2);
    if (rel2 > 0) causas.push({ texto: PODER_TEXTOS.relatos, n: rel2 });
    const pe = this.erasHook?.poderEra();
    if (pe) causas.push(pe);
    let total = 0;
    for (const r of causas) total += r.n;
    return { total: clamp(total, 0, 100), causas };
  }

  ofender(k: OfensaK, causa: string, persona: number, casilla?: number): void {
    if (!this.st.dioses.length) return;
    if (k === "profanacion") {
      const e = casilla !== undefined ? this.espirituDeAltar(casilla) : -1;
      if (e >= 0) this.ofenderDios(e, k, causa, persona, casilla ?? -1, false);
      return;
    }
    if (k === "voto") {
      const d = this.despiertos().find((x) => x.votos.some((v) => v.de === persona)) ?? this.despiertos()[0];
      if (d) this.ofenderDios(d.espiritu, k, causa, persona, casilla ?? -1, false);
      return;
    }
    const idx = ESF_INDEX.get(k) ?? -1;
    for (const d of this.despiertos()) if ((this.lore?.st.spirits[d.espiritu]?.es[0] ?? -1) === idx) this.ofenderDios(d.espiritu, k, causa, persona, casilla ?? -1, false);
  }

  /** Lo mismo que `ofender`, desde una orden del jugador (la carta lo dice: "por orden tuya"). */
  ofenderOrden(k: OfensaK, causa: string, persona: number, casilla?: number): void {
    const antes = this.st.stats.ofensas;
    this.ofender(k, causa, persona, casilla);
    if (this.st.stats.ofensas > antes)
      for (const d of this.despiertos()) {
        const o = d.ofensas[d.ofensas.length - 1];
        if (o && o.dia === this.dia && o.k === k) o.orden = true;
      }
  }

  ofenderia(k: OfensaK, casilla?: number): string | null {
    if (!this.st.dioses.length) return null;
    if (k === "profanacion") {
      const e = casilla !== undefined ? this.espirituDeAltar(casilla) : -1;
      return e >= 0 && this.despierto(e) ? fill(PROFANACIONES.altar, { dios: this.nombre(e) }) : null;
    }
    if (k === "voto") return null;
    const idx = ESF_INDEX.get(k) ?? -1;
    for (const d of this.despiertos())
      if ((this.lore?.st.spirits[d.espiritu]?.es[0] ?? -1) === idx) return fill(DIOS_ESFERAS[k].ofensaTarjeta, { dios: this.nombre(d.espiritu) });
    return null;
  }

  pedir(e: number, favor: Esfera, quien: number): RespuestaRuego {
    const d = this.diosDe(e);
    const sp = this.lore?.st.spirits[e];
    if (!d || d.despierto < 0 || !sp) return "sin_poder";
    if (this.poder(e).total < PODER_FAVOR) return "sin_poder";
    if (sp.fa < 0 || d.ofensas.some((o) => o.avisoDia >= 0)) return "no_responde";
    const idx = ESF_INDEX.get(favor) ?? -1;
    if (!sp.es.includes(idx)) return "no_responde";
    if (d.ultimoFavor >= 0 && this.dia - d.ultimoFavor < DAYS_PER_SEASON) return "no_responde";
    this.darFavor(d, favor, [{ hecho: this.sim.tick, causa: fill(DIOSES_MD1.porqueFe, { "a.nombre": nombre1(this.sim, quien) }) }], quien);
    return "si";
  }

  /** Espíritu cuyo altar está en `casilla` (aunque esté dormido), o -1. */
  espirituDeAltar(casilla: number): number {
    const so = this.soc;
    if (!so) return -1;
    const r = so.ritos.find((x) => x.pos === casilla);
    return r ? (so.credos[r.k]?.e ?? -1) : -1;
  }

  // ---------------------------------------------------------------- ofensas

  ofenderDios(e: number, k: OfensaK, causa: string, persona: number, casilla: number, orden: boolean): void {
    const d = this.diosDe(e);
    const lo = this.lore;
    if (!d || d.despierto < 0 || !lo) return;
    const sp = lo.st.spirits[e];
    const dia = this.dia;
    const prev = d.ofensas.find((o) => o.k === k && o.avisoDia < 0);
    if (prev) {
      prev.n++;
      prev.causa = causa;
      if (persona >= 0) prev.persona = persona;
      if (casilla >= 0) prev.casilla = casilla;
    } else {
      if (d.ofensas.length >= OFENSAS_TOPE) d.ofensas.shift();
      const o: OfensaG = { dios: e, k, causa, dia, avisoDia: -1, persona, id: this.st.nextId++, n: 1, card: -1 };
      if (casilla >= 0) o.casilla = casilla;
      if (orden) o.orden = true;
      d.ofensas.push(o);
    }
    // El favor baja (con tope por día salvo profanar y romper un voto).
    let baja = k === "voto" ? VOTO_ROTO : k === "profanacion" ? PROFANA_FAVOR : OFENSA_FAVOR;
    if (d.caidaDia !== dia) {
      d.caidaDia = dia;
      d.caida = 0;
    }
    if (k !== "voto" && k !== "profanacion") {
      baja = Math.max(baja, CAIDA_DIA_TOPE - d.caida);
      d.caida += baja;
    }
    const antes = sp.fa;
    sp.fa = clamp(sp.fa + baja, -100, 100);
    this.st.stats.ofensas++;
    this.log(e, "ofensa", causa, [{ hecho: this.sim.tick, causa }]);
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, a: persona >= 0 ? persona : undefined, s: `dios:ofensa:${k}`, x: `${this.nombre(e)} se ofendió: ${causa}`.slice(0, 100) });
    if (antes > FAVOR_ENOJADO && sp.fa <= FAVOR_ENOJADO) this.senalCausa(d, false, causa);
    this.version++;
  }

  // ---------------------------------------------------------------- la pasada del día

  /** Una vez por día (sistema "dioses"). */
  dia1(): void {
    const sim = this.sim;
    const lo = this.lore;
    const so = this.soc;
    if (!lo || !so || !lo.st.spirits.length) return;
    const adultos = so.adultos();
    this.despertares(adultos);
    this.erasHook?.dia(adultos);
    if (!this.st.dioses.length) return;
    const dia = this.dia;
    // El paso de era (para el avatar).
    const era = erasOf(sim)?.st.era ?? 0;
    const pasoEra = this.st.era >= 0 && era > this.st.era;
    this.st.era = era;
    this.celosCredo();
    for (const d of this.st.dioses) {
      if (d.despierto < 0) continue;
      const f = this.fieles(d.espiritu, adultos);
      if (f.length < DUERME_CREYENTES) {
        if (d.pocos < 0) d.pocos = dia;
        else if (dia - d.pocos >= DUERME_ANIOS * DIAS_ANIO) {
          this.dormir(d);
          continue;
        }
      } else d.pocos = -1;
      this.votos(d);
      this.escalera(d);
      this.avatarPor(d, pasoEra);
    }
    this.suplicas(adultos);
    this.partido();
    this.antojos();
    // Lo que ya no obra.
    const t = sim.tick;
    if (this.st.efectos.some((x) => x.hasta <= t)) this.st.efectos = this.st.efectos.filter((x) => x.hasta > t);
    if (this.st.profanados.some((x) => x[2] <= t)) this.st.profanados = this.st.profanados.filter((x) => x[2] > t);
  }

  /** Cuenta los días de cada espíritu que cumple; despierta al que llega. Solo lee hasta que hay algo que contar. */
  private despertares(adultos: number[]): void {
    const lo = this.lore!;
    const so = this.soc!;
    const sim = this.sim;
    const dia = this.dia;
    const vistos = new Set<number>();
    for (const c of so.credos) {
      const e = c.e;
      if (vistos.has(e) || this.despierto(e)) continue;
      vistos.add(e);
      const al = this.altarDe(e);
      const base = !!al && sim.tick - al.desde >= DESPIERTA_ALTAR_ANIOS * TICKS_PER_YEAR;
      const f = base ? this.fieles(e, adultos) : [];
      const hace = Math.min(DESPIERTA_CREYENTES, Math.ceil(adultos.length / 3));
      const ok = base && f.length >= Math.max(1, hace);
      let r = this.st.racha.find((x) => x[0] === e);
      if (!ok) {
        if (r) {
          this.st.racha = this.st.racha.filter((x) => x !== r);
          this.version++;
        }
        continue;
      }
      const sp = lo.st.spirits[e];
      const suplico = r ? r[2] >= 0 && dia - r[2] <= DESPIERTA_DIAS : false;
      if (!r) {
        if (!(sp && sp.fa >= DESPIERTA_FAVOR)) continue; // nada que contar todavía: no se escribe nada
        r = [e, 0, -1];
        this.st.racha.push(r);
        this.registrar();
      }
      if ((sp?.fa ?? 0) >= DESPIERTA_FAVOR || suplico) r[1]++;
      if (r[1] >= DESPIERTA_DIAS) {
        this.st.racha = this.st.racha.filter((x) => x !== r);
        this.despertar(e, f.length, al!, suplico);
      }
    }
    // Los que dejaron de ser de un credo: su cuenta se pierde.
    if (this.st.racha.some((x) => !vistos.has(x[0]))) this.st.racha = this.st.racha.filter((x) => vistos.has(x[0]));
  }

  /** Despierta (o vuelve a despertar) un espíritu. MD7: `porque` trae la cadena de uno de una era (su origen es "nuevo"). */
  despertar(e: number, creyentes: number, al: { pos: number; desde: number; templo: boolean }, suplico: boolean, porque?: Eslabon[]): void {
    const sim = this.sim;
    const sp = this.lore!.st.spirits[e];
    const dia = this.dia;
    this.registrar();
    let d = this.diosDe(e);
    // MD7: un dios no muere; el que dormía vuelve, y la carta lo dice.
    const dormia = d && d.dormido >= 0 ? d.dormido : -1;
    if (!d) {
      d = {
        espiritu: e, origen: porque ? "nuevo" : "propio", despierto: dia, dormido: -1, ofensas: [], votos: [], ultimoFavor: -1, ultimoMilagro: -1, tocado: -1,
        dio: "", cobro: "", pocos: -1, senal: -1, antojoAnio: 0, antojos: 0, avatar: -1, avatarHasta: -1, caida: 0, caidaDia: -1, templo: al.templo, suplica: -1,
      };
      this.st.dioses.push(d);
    } else {
      d.despierto = dia;
      d.pocos = -1;
    }
    // Los flujos nacen con el primer dios (antes de esto, nadie los creó: prueba T2).
    void this.actos;
    void this.antojo;
    this.st.stats.despertares++;
    const N = sp.n;
    const ofensa = DIOS_ESFERAS[this.esferaDe(e)].ofensa;
    const k = this.credoDe(e);
    const pq = DIOSES_MD1.porqueDespierta;
    const cadena: Eslabon[] = porque ? porque.slice() : [
      { hecho: this.soc?.credos[k]?.desde ?? sim.tick, causa: fill(pq[0], { credo: this.soc?.credos[k]?.manda ?? "" }).slice(0, 120) },
      { hecho: al.desde, causa: fill(pq[1], { n: Math.floor((sim.tick - al.desde) / DIA) }) },
      { hecho: sim.tick, causa: fill(pq[2], { n: creyentes }) },
      { hecho: sim.tick, causa: suplico ? pq[4] : fill(pq[3], { n: sp.fa }) },
    ];
    const anio = dormia >= 0 ? dateOf((dormia - 1) * DIA).year : 0;
    if (dormia >= 0) cadena.unshift({ hecho: (dormia - 1) * DIA, causa: fill(DIOSES_MD7.vuelvePorque, { anio }) });
    const cad = cadenaCorta(cadena);
    this.log(e, "despierta", N, cad);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "dios:despierta", x: (dormia >= 0 ? fill(DIOSES_MD7.vuelveCronica, { dios: N, anio }) : `La roca latió: ${N}, ${sp.ep}, despertó.`).slice(0, 100) });
    sim.say(dormia >= 0 ? `${fill(DIOSES_MD7.vuelveTitulo, { dios: N })}.` : `La roca late: ${N} despertó.`);
    sim.addCard({
      title: (dormia >= 0 ? fill(DIOSES_MD7.vuelveTitulo, { dios: N }) : CARTAS_DIOSES.despierta.titulo).slice(0, 32),
      text: fill(dormia >= 0 ? DIOSES_MD7.vuelveTexto : CARTAS_DIOSES.despierta.texto, { dios: N, ofensa, anio }).slice(0, 230),
      options: [],
      gravity: "buena",
      cause: cadena.map((c) => c.causa).join(" "),
      porque: cadena.map((c) => c.causa),
      source: "dios:despierta",
      spiritId: e,
      lugar: al.pos,
    });
    this.luz(e, al.pos, TICKS_PER_DAY * 3);
    this.version++;
  }

  private dormir(d: DiosG): void {
    const sim = this.sim;
    const N = this.nombre(d.espiritu);
    d.despierto = -1;
    d.dormido = this.dia;
    d.ofensas = [];
    d.pocos = -1;
    this.st.stats.dormidos++;
    this.st.pend = this.st.pend.filter((p) => p.dios !== d.espiritu);
    this.log(d.espiritu, "duerme", N, [{ hecho: sim.tick, causa: `Nadie le reza desde hace ${DUERME_ANIOS} años.` }]);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "dios:duerme", x: `${N} se durmió: nadie le rezaba.`.slice(0, 100) });
    sim.addCard({ title: fill(CARTAS_DIOSES.duerme.titulo, { dios: N }).slice(0, 32), text: CARTAS_DIOSES.duerme.texto, options: [], gravity: "neutra", source: "dios:duerme", spiritId: d.espiritu });
    this.version++;
  }

  // ---------------------------------------------------------------- la escalera de un dios

  private escalera(d: DiosG): void {
    const sim = this.sim;
    const lo = this.lore!;
    const sp = lo.st.spirits[d.espiritu];
    if (!sp) return;
    const dia = this.dia;
    const N = sp.n;
    const pod = this.poder(d.espiritu).total;
    // Lo arreglado: si la causa ya no sigue, se salda.
    for (const o of d.ofensas.slice())
      if (o.arreglo && !causaSigue(this, o)) {
        d.ofensas = d.ofensas.filter((x) => x !== o);
        sp.fa = clamp(sp.fa + ARREGLO_FAVOR, -100, 100);
        sim.say(fill(DIOSES_MD1.arreglado, { dios: N, ofensa: o.causa }).slice(0, 120));
        this.log(d.espiritu, "expiacion", o.causa, [{ hecho: o.dia * DIA, causa: o.causa }]);
        this.version++;
      }
    // El olvido: sin aviso, con el favor ya no enojado, la ofensa se olvida con los días.
    const olvido = Math.max(5, Math.floor((OLVIDO_DIAS * 100) / Math.max(1, this.dif.diosOlvidoPct)));
    if (d.ofensas.some((o) => o.avisoDia < 0 && dia - o.dia > olvido && sp.fa > FAVOR_ENOJADO)) {
      d.ofensas = d.ofensas.filter((o) => !(o.avisoDia < 0 && dia - o.dia > olvido && sp.fa > FAVOR_ENOJADO));
      this.version++;
    }
    // El castigo: avisado, pasados los días, sin expiar.
    const avisada = d.ofensas.find((o) => o.avisoDia >= 0);
    if (avisada) {
      if (dia - avisada.avisoDia >= this.dif.diosAvisoDias && !this.st.pend.some((p) => p.tipo === "aviso" && p.of === avisada.id && this.cartaAbierta(p.card)))
        this.castigar(d, avisada);
      return; // uno a la vez
    }
    // El aviso: enojado y con una ofensa pendiente.
    if (sp.fa <= FAVOR_ENOJADO) {
      const o = d.ofensas.find((x) => x.avisoDia < 0);
      if (o) {
        this.avisar(d, o);
        return;
      }
    }
    // El favor: con poder y favor, como mucho uno por estación.
    if (pod >= PODER_FAVOR && sp.fa >= FAVOR_DA && (d.ultimoFavor < 0 || dia - d.ultimoFavor >= DAYS_PER_SEASON)) {
      const ppm = Math.floor((FAVOR_PPM_DIA * this.dif.diosActosPct) / 100);
      if (this.actos.int(1000) < ppm) {
        const esf = this.esferaUtil(d.espiritu);
        this.darFavor(d, esf, [{ hecho: sim.tick, causa: fill(DIOSES_MD1.contento, { dios: N, causa: `favor ${sp.fa}` }).slice(0, 120) }], -1);
        return;
      }
    }
    // La señal sin causa (siente algo y se ve), con poder.
    if (pod >= PODER_SENAL && this.actos.int(SENAL_CADA * 100) < this.dif.diosActosPct) {
      const esf = ESFERAS[sp.es[this.actos.int(sp.es.length)] ?? sp.es[0]];
      this.st.stats.senales++;
      sim.say(`${N}: ${DIOS_ESFERAS[esf].senal}`.slice(0, 120));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: `dios:senal:${esf}`, x: `${N}: ${DIOS_ESFERAS[esf].senal}`.slice(0, 100) });
      const al = this.altarDe(d.espiritu);
      if (al) this.luz(d.espiritu, al.pos, DIA);
    }
  }

  /** ¿La carta sigue sin responder? */
  private cartaAbierta(card: number): boolean {
    return card >= 0 && this.sim.cards.some((c) => c.id === card);
  }

  /** La esfera de sus favores que más sirve ahora (la ficha de cada esfera): peste, invierno, muerte reciente… */
  esferaUtil(e: number): Esfera {
    const sp = this.lore!.st.spirits[e];
    const mias = sp.es.map((i) => ESFERAS[i]);
    const cr = crisisDe(this);
    const quiere: Esfera[] = [];
    if (cr.peste) quiere.push("hongos");
    if (dateOf(this.sim.tick).season === 3) quiere.push("fuego");
    if (cr.sequia) quiere.push("agua");
    if (cr.muerte) quiere.push("muerte");
    for (const q of quiere) if (mias.includes(q)) return q;
    return mias[0];
  }

  darFavor(d: DiosG, esf: Esfera, cadena: Eslabon[], quien: number): void {
    const sim = this.sim;
    const N = this.nombre(d.espiritu);
    d.ultimoFavor = this.dia;
    this.st.stats.favores++;
    // El generoso da de más, con su problema (lo desquiciado: sin aviso, con su porqué).
    const doble = this.temperamento(d.espiritu) === "generoso" && this.antojo.int(DOBLE_FILO_DE) === 0;
    const r = aplicarFavor(this, d, esf, doble ? 2 : 1, quien);
    const def = DIOS_ESFERAS[esf];
    d.dio = def.favor.nombre;
    const al = this.altarDe(d.espiritu);
    this.luz(d.espiritu, r.lugar >= 0 ? r.lugar : (al?.pos ?? -1), DIA, ESF_INDEX.get(esf) ?? 0);
    const cad = [...cadena, { hecho: sim.tick, causa: `${def.favor.nombre}: ${r.que}`.slice(0, 120) }];
    this.log(d.espiritu, "favor", def.favor.nombre, cad);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: quien >= 0 ? quien : undefined, s: `dios:favor:${esf}`, x: `${def.favor.nombre}: obra de ${N}.`.slice(0, 100) });
    sim.addCard({
      title: fill(CARTAS_DIOSES.favor.titulo, { dios: N }).slice(0, 32),
      text: `${def.favor.nombre}. ${r.que}`.slice(0, 230),
      options: [],
      gravity: "buena",
      cause: cad.map((c) => c.causa).join(" "),
      porque: cad.map((c) => c.causa),
      source: `dios:favor:${esf}`,
      spiritId: d.espiritu,
      ...(r.lugar >= 0 ? { lugar: r.lugar } : {}),
    });
    this.gancho("dios:milagro", `favor:${esf}`, quien, r.lugar);
    if (doble) {
      this.st.stats.dobleFilo++;
      const dfq = aplicarDobleFilo(this, d, esf);
      const cad2 = [...cad, { hecho: sim.tick, causa: fill(DIOSES_MD1.porqueGeneroso, { dios: N }) }];
      d.dio = `${def.favor.nombre} (de más)`;
      this.log(d.espiritu, "doble_filo", def.dobleFilo, cad2);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: `dios:doble_filo:${esf}`, x: def.dobleFilo.slice(0, 100) });
      sim.addCard({
        title: fill(CARTAS_DIOSES.marca, { dios: N }).slice(0, 32),
        text: `${def.dobleFilo} ${dfq}`.trim().slice(0, 230),
        options: [],
        gravity: "neutra",
        cause: cad2.map((c) => c.causa).join(" "),
        porque: cadenaCorta(cad2).map((c) => c.causa),
        source: `dios:doble_filo:${esf}`,
        spiritId: d.espiritu,
      });
      this.gancho("dios:doble_filo", esf, quien, r.lugar);
    }
    this.version++;
  }

  private avisar(d: DiosG, o: OfensaG): void {
    const sim = this.sim;
    const N = this.nombre(d.espiritu);
    const esf = this.esferaCastigo(d, o);
    const def = DIOS_ESFERAS[esf];
    o.avisoDia = this.dia;
    this.st.stats.avisos++;
    const dd = this.dif.diosAvisoDias;
    const cadena: Eslabon[] = [{ hecho: o.dia * DIA - DIA, causa: o.causa }];
    if (o.orden && o.persona >= 0) cadena.push({ hecho: o.dia * DIA - DIA, causa: fill(CARTAS_DIOSES.ordenTuya, { "a.nombre": nombre1(sim, o.persona) }) });
    this.log(d.espiritu, "aviso", o.causa, cadena);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: o.persona >= 0 ? o.persona : undefined, s: `dios:aviso:${esf}`, x: `${N} avisó: ${def.castigo.aviso}.`.slice(0, 100) });
    if (!this.dif.avisoCastigo) {
      sim.say(fill(DIOSES_MD1.avisoSinCarta, { dios: N, ofensa: o.causa, d: dd }).slice(0, 120));
      this.version++;
      return;
    }
    const cost = this.costo(esf);
    const card = sim.addCard({
      title: fill(CARTAS_DIOSES.aviso.titulo, { dios: N }).slice(0, 32),
      text: fill(CARTAS_DIOSES.aviso.texto, { ofensa: o.causa.replace(/\.$/, ""), castigo: def.castigo.aviso, d: dd }).slice(0, 230),
      options: [def.expiar, def.arreglar, CARTAS_DIOSES.opciones.dejar],
      gravity: "mala",
      cause: [...cadena.map((c) => c.causa), fill(DIOSES_MD1.avisoCosto, { res: cost.texto })].join(" "),
      porque: [...cadena.map((c) => c.causa), fill(DIOSES_MD1.avisoCosto, { res: cost.texto })],
      source: `dios:aviso:${esf}`,
      spiritId: d.espiritu,
      auto: this.opcionSola(esf),
      ...(o.casilla !== undefined && o.casilla >= 0 ? { lugar: o.casilla } : {}),
      ...(o.persona >= 0 ? { personId: o.persona } : {}),
    });
    o.card = card;
    this.st.pend.push({ card, tipo: "aviso", dios: d.espiritu, of: o.id });
    this.version++;
  }

  /** La esfera del castigo: la de la ofensa, o la principal del dios para profanar y romper un voto. */
  esferaCastigo(d: DiosG, o: OfensaG): Esfera {
    return o.k === "profanacion" || o.k === "voto" ? this.esferaDe(d.espiritu) : o.k;
  }

  costo(esf: Esfera): { recurso: string; n: number; texto: string } {
    const c = EXPIAR_COSTO[esf];
    return { ...c, texto: `${c.n} ${RECURSO_NOMBRE[c.recurso]}` };
  }

  /** Lo que hay del recurso (y quitarlo). */
  private hay(recurso: string): number {
    const sim = this.sim;
    const sa = this.sys ? stoneOf(sim) : undefined;
    switch (recurso) {
      case "piedra": return sim.stock.stone;
      case "mineral": return sim.stock.ore;
      case "comida": return Math.floor(sim.stock.food);
      case "lena": return sa?.fuel ?? 0;
      case "hueso": return sa?.bone ?? 0;
      case "cuero": return sa?.hide ?? 0;
    }
    return 0;
  }
  private pagar(recurso: string, n: number): boolean {
    if (this.hay(recurso) < n) return false;
    const sim = this.sim;
    const sa = stoneOf(sim);
    switch (recurso) {
      case "piedra": sim.stock.stone -= n; break;
      case "mineral": sim.stock.ore -= n; break;
      case "comida": sim.stock.food -= n; break;
      case "lena": if (sa) sa.fuel -= n; break;
      case "hueso": if (sa) sa.bone -= n; break;
      case "cuero": if (sa) sa.hide -= n; break;
    }
    return true;
  }

  /** La opción que se elige sola: la de quien reza por todos (expiar si alcanza); si nadie, la Voz; si no, el consejo. */
  private opcionSola(esf: Esfera): number {
    const c = this.costo(esf);
    if (this.hay(c.recurso) < c.n) return 2;
    if (this.rezaPorTodos() >= 0) return 0;
    const so = this.soc;
    if (so && so.voz >= 0) return 0;
    if (so && so.consejoM.length) return 0;
    return 2;
  }

  /** Respuesta a una carta de los dioses (orden "choose"). */
  elegir(card: number, opcion: number): void {
    const p = this.st.pend.find((x) => x.card === card);
    if (!p) return;
    this.st.pend = this.st.pend.filter((x) => x !== p);
    const d = this.diosDe(p.dios);
    if (!d) return;
    if (p.tipo === "suplica") {
      this.responderSuplica(d, opcion === 0);
      return;
    }
    const o = d.ofensas.find((x) => x.id === p.of);
    if (!o) return;
    const sim = this.sim;
    const sp = this.lore!.st.spirits[d.espiritu];
    const N = sp.n;
    const esf = this.esferaCastigo(d, o);
    const def = DIOS_ESFERAS[esf];
    if (opcion === 0) {
      const c = this.costo(esf);
      if (!this.pagar(c.recurso, c.n)) {
        sim.say(fill(DIOSES_MD1.expiarNo, { dios: N, res: c.texto }).slice(0, 120));
        return; // queda como dejarlo: el castigo llega a su día
      }
      d.ofensas = d.ofensas.filter((x) => x !== o);
      sp.fa = clamp(Math.max(sp.fa, FAVOR_ENOJADO) + EXPIAR_FAVOR, -100, 100);
      this.st.stats.expiaciones++;
      sim.say(fill(DIOSES_MD1.expiado, { dios: N, res: c.texto }).slice(0, 120));
      this.log(d.espiritu, "expiacion", o.causa, [{ hecho: o.dia * DIA, causa: o.causa }, { hecho: sim.tick, causa: c.texto }]);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "dios:expiacion", x: `Se expió la ofensa a ${N}: ${c.texto}.`.slice(0, 100) });
      this.celos(d, this.rezaPorTodos());
    } else if (opcion === 1) {
      o.arreglo = true;
      sim.say(fill(DIOSES_MD1.arreglando, { dios: N, arreglo: def.arreglar.toLowerCase() }).slice(0, 120));
    } else {
      sim.say(fill(DIOSES_MD1.dejado, { dios: N }).slice(0, 120));
    }
    this.version++;
  }

  private castigar(d: DiosG, o: OfensaG): void {
    const sim = this.sim;
    const sp = this.lore!.st.spirits[d.espiritu];
    const N = sp.n;
    const esf = this.esferaCastigo(d, o);
    const def = DIOS_ESFERAS[esf];
    const r = aplicarCastigo(this, d, esf, o, this.dif.diosCastigoPct);
    d.ofensas = d.ofensas.filter((x) => x !== o && !(x.k === o.k && x.avisoDia < 0));
    sp.fa = FAVOR_COBRADO;
    d.cobro = def.castigo.nombre;
    this.st.stats.castigos++;
    const cadena: Eslabon[] = [
      { hecho: o.dia * DIA - DIA, causa: o.causa },
      { hecho: o.avisoDia * DIA - DIA, causa: fill(CARTAS_DIOSES.aviso.texto, { ofensa: N, castigo: def.castigo.aviso, d: this.dif.diosAvisoDias }).slice(0, 120) },
      { hecho: sim.tick, causa: r.que.slice(0, 120) },
    ];
    this.log(d.espiritu, "castigo", def.castigo.nombre, cadena);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: o.persona >= 0 ? o.persona : undefined, s: `dios:castigo:${esf}`, x: `${def.castigo.nombre}: ${N} se cobró la ofensa.`.slice(0, 100) });
    sim.addCard({
      title: fill(CARTAS_DIOSES.castigo.titulo, { dios: N }).slice(0, 32),
      text: `${fill(CARTAS_DIOSES.castigo.texto, { dios: N, ofensa: o.causa.replace(/\.$/, "") })} ${r.que}`.slice(0, 230),
      options: [],
      gravity: "mala",
      cause: cadena.map((c) => c.causa).join(" "),
      porque: cadena.map((c) => c.causa),
      source: `dios:castigo:${esf}`,
      spiritId: d.espiritu,
      ...(r.lugar >= 0 ? { lugar: r.lugar } : {}),
    });
    this.gancho("dios:castigo", esf, o.persona, r.lugar);
    this.version++;
  }

  // ---------------------------------------------------------------- votos

  private votos(d: DiosG): void {
    if (!d.votos.length) return;
    const sim = this.sim;
    const N = this.nombre(d.espiritu);
    const dia = this.dia;
    for (const v of d.votos.slice()) {
      const cumplido = v.que === DIOSES_MD1.votoTemplo ? !!this.altarDe(d.espiritu)?.templo : false;
      if (cumplido) {
        d.votos = d.votos.filter((x) => x !== v);
        this.st.stats.votosCumplidos++;
        sim.say(fill(DIOSES_MD1.votoCumplido, { dios: N, que: v.que }).slice(0, 120));
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "dios:voto", x: fill(DIOSES_MD1.votoCumplido, { dios: N, que: v.que }).slice(0, 100) });
        this.version++;
        continue;
      }
      if (dia < v.plazo) continue;
      // Al plazo: la ofrenda prometida se paga sola si alcanza; si no, el voto se rompe.
      if (v.que === DIOSES_MD1.votoCosecha && this.pagar("comida", 10)) {
        d.votos = d.votos.filter((x) => x !== v);
        this.st.stats.votosCumplidos++;
        sim.say(fill(DIOSES_MD1.votoCumplido, { dios: N, que: v.que }).slice(0, 120));
        this.celos(d, v.de);
        this.version++;
        continue;
      }
      d.votos = d.votos.filter((x) => x !== v);
      this.st.stats.votosRotos++;
      const causa = fill(CARTAS_DIOSES.votoRoto, { dios: N, que: v.que }).slice(0, 120);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: v.de >= 0 ? v.de : undefined, s: "dios:voto_roto", x: causa.slice(0, 100) });
      this.ofenderDios(d.espiritu, "voto", causa, v.de, -1, false);
    }
  }

  /** Un voto nuevo (milagro, ruego grande, juramento de una tregua de la fase 9). */
  prometer(e: number, que: string, dias: number, de: number, por: Voto["por"]): void {
    const d = this.diosDe(e);
    if (!d) return;
    let n = 0;
    for (const x of this.st.dioses) n += x.votos.length;
    if (n >= VOTOS_TOPE) return;
    d.votos.push({ dios: e, que, plazo: this.dia + dias, de, ...(por ? { por } : {}) });
    this.version++;
  }

  // ---------------------------------------------------------------- súplica y milagro

  private suplicas(adultos: number[]): void {
    const cr = crisisDe(this);
    if (!cr.cual) return;
    const dia = this.dia;
    if (this.st.pend.some((p) => p.tipo === "suplica")) return;
    // Un dios despierto con poder y favor, o el espíritu que junta días (la súplica lo acerca).
    for (const d of this.despiertos()) {
      const sp = this.lore!.st.spirits[d.espiritu];
      if (!sp || sp.fa < 0 || this.poder(d.espiritu).total < PODER_MILAGRO) continue;
      if (d.ultimoMilagro >= 0 && dia - d.ultimoMilagro < MILAGRO_CADA_ANIOS * DIAS_ANIO) continue;
      if (d.suplica >= 0 && dia - d.suplica < SUPLICA_CADA) continue;
      this.cartaSuplica(d, cr);
      return;
    }
    for (const r of this.st.racha) {
      const d = this.diosDe(r[0]);
      if (d && d.despierto >= 0) continue;
      if (r[2] >= 0 && dia - r[2] < SUPLICA_CADA) continue;
      this.cartaSuplicaDormido(r, cr);
      return;
    }
    void adultos;
  }

  private cartaSuplica(d: DiosG, cr: Crisis): void {
    const sim = this.sim;
    const N = this.nombre(d.espiritu);
    d.suplica = this.dia;
    const que = this.altarDe(d.espiritu)?.templo ? DIOSES_MD1.votoCosecha : DIOSES_MD1.votoTemplo;
    const crisis = DIOSES_MD1.suplicaPor[cr.cual!];
    const card = sim.addCard({
      title: fill(CARTAS_DIOSES.suplica.titulo, { dios: N }).slice(0, 32),
      text: fill(DIOSES_MD1.suplicaTexto, { crisis, dios: N, que }).slice(0, 230),
      options: [fill(DIOSES_MD1.suplicaSi, { dios: N }).slice(0, 40), DIOSES_MD1.suplicaNo],
      gravity: "neutra",
      cause: `${cr.porque} ${DIOS_ESFERAS[this.esferaDe(d.espiritu)].milagro.nombre}.`.slice(0, 230),
      source: "dios:suplica",
      spiritId: d.espiritu,
      auto: 1,
    });
    this.st.pend.push({ card, tipo: "suplica", dios: d.espiritu, of: -1 });
    this.version++;
  }

  private cartaSuplicaDormido(r: [number, number, number], cr: Crisis): void {
    const sim = this.sim;
    const e = r[0];
    const N = this.nombre(e);
    r[2] = this.dia; // la carta salió (si dice que no, no cuenta: ver responderSuplica)
    const crisis = DIOSES_MD1.suplicaPor[cr.cual!];
    // Para responder, el espíritu necesita su estado (dormido): se crea sin despertar.
    let d = this.diosDe(e);
    if (!d) {
      d = {
        espiritu: e, origen: "propio", despierto: -1, dormido: -1, ofensas: [], votos: [], ultimoFavor: -1, ultimoMilagro: -1, tocado: -1,
        dio: "", cobro: "", pocos: -1, senal: -1, antojoAnio: 0, antojos: 0, avatar: -1, avatarHasta: -1, caida: 0, caidaDia: -1, templo: false, suplica: this.dia,
      };
      this.st.dioses.push(d);
    }
    const card = sim.addCard({
      title: fill(CARTAS_DIOSES.suplica.titulo, { dios: N }).slice(0, 32),
      text: fill(DIOSES_MD1.suplicaDormido, { crisis, dios: N }).slice(0, 230),
      options: [fill(DIOSES_MD1.suplicaSi, { dios: N }).slice(0, 40), DIOSES_MD1.suplicaNo],
      gravity: "neutra",
      cause: cr.porque.slice(0, 230),
      source: "dios:suplica",
      spiritId: e,
      auto: 1,
    });
    this.st.pend.push({ card, tipo: "suplica", dios: e, of: -1 });
    this.version++;
  }

  private responderSuplica(d: DiosG, si: boolean): void {
    const sim = this.sim;
    const e = d.espiritu;
    const N = this.nombre(e);
    const r = this.st.racha.find((x) => x[0] === e);
    if (!si) {
      if (r) r[2] = -1;
      return;
    }
    const cr = crisisDe(this);
    const crisis = DIOSES_MD1.suplicaPor[cr.cual ?? "hambre"];
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "dios:suplica", x: fill(DIOSES_MD1.suplicada, { dios: N, crisis }).slice(0, 100) });
    if (d.despierto < 0) {
      // Dormido: la súplica cuenta para despertar (condición 4), sin milagro.
      if (r) r[2] = this.dia;
      sim.say(fill(DIOSES_MD1.suplicada, { dios: N, crisis }).slice(0, 120));
      this.version++;
      return;
    }
    const esf = this.esferaDe(e);
    const m = aplicarMilagro(this, d, esf);
    d.ultimoMilagro = this.dia;
    this.st.stats.milagros++;
    const def = DIOS_ESFERAS[esf];
    const que = this.altarDe(e)?.templo ? DIOSES_MD1.votoCosecha : DIOSES_MD1.votoTemplo;
    this.prometer(e, que, que === DIOSES_MD1.votoTemplo ? DIAS_ANIO : DAYS_PER_SEASON, this.rezaPorTodos(), "milagro");
    d.dio = def.milagro.nombre;
    const anio = dateOf(sim.tick).year;
    const cad: Eslabon[] = [{ hecho: sim.tick, causa: cr.porque.slice(0, 120) }, { hecho: sim.tick, causa: fill(DIOSES_MD1.suplicada, { dios: N, crisis }).slice(0, 120) }, { hecho: sim.tick, causa: m.slice(0, 120) }];
    this.log(e, "milagro", def.milagro.nombre, cad);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: `dios:milagro:${esf}`, x: `El año ${anio}, ${N} respondió: ${def.milagro.nombre}.`.slice(0, 100) });
    const al = this.altarDe(e);
    if (al) this.luz(e, al.pos, DIA * 2, ESF_INDEX.get(esf) ?? 0);
    sim.addCard({
      title: fill(CARTAS_DIOSES.marca, { dios: N }).slice(0, 32),
      text: `${fill(DIOSES_MD1.milagroTexto, { dios: N, milagro: def.milagro.texto })} ${fill(CARTAS_DIOSES.voto, { dios: N, que, d: que === DIOSES_MD1.votoTemplo ? DIAS_ANIO : DAYS_PER_SEASON })}`.slice(0, 230),
      options: [],
      gravity: "buena",
      cause: cad.map((c) => c.causa).join(" "),
      porque: cad.map((c) => c.causa),
      source: `dios:milagro:${esf}`,
      spiritId: e,
    });
    this.gancho("dios:milagro", esf, -1, al?.pos ?? -1);
    this.version++;
  }

  // ---------------------------------------------------------------- avatar

  private avatarPor(d: DiosG, pasoEra: boolean): void {
    const al = this.altarDe(d.espiritu);
    const primerTemplo = !!al?.templo && !d.templo;
    if (al?.templo) d.templo = true;
    const por = primerTemplo ? "templo" : pasoEra ? "era" : null;
    if (por) this.avatar(d, por);
  }

  /** El avatar (poder ≥ 85): anda un día, hace una cosa de su esfera y se va. `por`: templo, profanado o era. */
  avatar(d: DiosG, por: "templo" | "profanado" | "era"): void {
    const sim = this.sim;
    if (this.poder(d.espiritu).total < PODER_AVATAR) return;
    const dia = this.dia;
    if (d.avatar >= 0 && dia - d.avatar < AVATAR_CADA_ANIOS * DIAS_ANIO) return;
    if (this.st.dioses.some((x) => x.avatarHasta > sim.tick)) return; // uno a la vez
    const sp = this.lore!.st.spirits[d.espiritu];
    d.avatar = dia;
    d.avatarHasta = sim.tick + DIA;
    this.st.stats.avatares++;
    const esf = this.esferaDe(d.espiritu);
    const que = aplicarMilagro(this, d, esf);
    const forma = sp.fo;
    const N = sp.n;
    const cad: Eslabon[] = [{ hecho: sim.tick, causa: DIOSES_MD1.avatarPor[por] }, { hecho: sim.tick, causa: que.slice(0, 120) }];
    this.log(d.espiritu, "avatar", forma, cad);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: `dios:avatar:${esf}`, x: `${N} anduvo entre nosotros como ${forma}.`.slice(0, 100) });
    sim.addCard({
      title: fill(DIOSES_MD1.avatarTitulo, { dios: N }).slice(0, 32),
      text: fill(DIOSES_MD1.avatarTexto, { dios: N, forma, que }).slice(0, 230),
      options: [],
      gravity: "buena",
      cause: cad.map((c) => c.causa).join(" "),
      porque: cad.map((c) => c.causa),
      source: "dios:avatar",
      spiritId: d.espiritu,
    });
    this.gancho("dios:avatar", esf, -1, this.altarDe(d.espiritu)?.pos ?? -1);
    this.version++;
  }

  // ---------------------------------------------------------------- lo desquiciado

  /** Antojos del caprichoso: `antojosAnio` por año de media, sin aviso, con su causa. */
  private antojos(): void {
    const anio = dateOf(this.sim.tick).year;
    for (const d of this.despiertos()) {
      if (this.temperamento(d.espiritu) !== "caprichoso") continue;
      if (d.antojoAnio !== anio) {
        d.antojoAnio = anio;
        d.antojos = 0;
      }
      const n = this.dif.antojosAnio;
      if (d.antojos >= n * 2) continue;
      if (this.antojo.int(DIAS_ANIO) >= n) continue;
      d.antojos++;
      const r = aplicarAntojo(this, d);
      if (!r) continue;
      this.st.stats.antojos++;
      const N = this.nombre(d.espiritu);
      const cad: Eslabon[] = [...r.cadena, { hecho: this.sim.tick, causa: fill(DIOSES_MD1.porqueAntojo, { dios: N }) }];
      this.log(d.espiritu, "antojo", r.texto, cad);
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, a: r.persona >= 0 ? r.persona : undefined, s: `dios:antojo:${r.id}`, x: r.texto.slice(0, 100) });
      this.sim.addCard({
        title: fill(CARTAS_DIOSES.marca, { dios: N }).slice(0, 32),
        text: r.texto.slice(0, 230),
        options: [],
        gravity: "neutra",
        cause: cad.map((c) => c.causa).join(" "),
        porque: cadenaCorta(cad).map((c) => c.causa),
        source: `dios:antojo:${r.id}`,
        spiritId: d.espiritu,
        ...(r.persona >= 0 ? { personId: r.persona } : {}),
      });
      this.gancho("dios:antojo", r.id, r.persona, -1);
      this.version++;
    }
  }

  /** Celos: otro dios recibió una ofrenda grande (`dado`); el celoso se cobra una pequeña, sin daño a la vida. */
  celos(dado: DiosG, quien: number): void {
    const sim = this.sim;
    for (const d of this.despiertos()) {
      if (d === dado || this.temperamento(d.espiritu) !== "celoso") continue;
      const sp = this.lore!.st.spirits[d.espiritu];
      if (!sp || sp.fa >= FAVOR_DA) continue;
      const N = this.nombre(d.espiritu);
      const otro = this.nombre(dado.espiritu);
      const p = quien >= 0 ? quien : this.rezaPorTodos();
      const ops = (p >= 0 ? ["vasija", "noche", "humo"] : ["vasija", "humo"]) as string[];
      const id = ops[this.antojo.int(ops.length)];
      const ev = eventsOf(sim);
      if (id === "noche" && ev) addMoodThought(ev.ctx, p, fill(DIOSES_MD1.animo.celosNoche, { dios: N }).slice(0, 40), -3, DIA);
      if (id === "humo" && ev) for (const q of this.fieles(dado.espiritu)) addMoodThought(ev.ctx, q, DIOSES_MD1.animo.dobleFilo, -1, DIA);
      const texto = fill(celosTexto(id), { otro, dios: N, "a.nombre": nombre1(sim, p) });
      this.st.stats.celos++;
      const cad: Eslabon[] = [{ hecho: sim.tick, causa: `Le dieron a ${otro} una ofrenda grande.` }, { hecho: sim.tick, causa: fill(DIOSES_MD1.porqueCelos, { dios: N, otro }) }];
      this.log(d.espiritu, "celos", texto, cad);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: `dios:celos:${id}`, x: texto.slice(0, 100) });
      sim.addCard({ title: fill(CARTAS_DIOSES.marca, { dios: N }).slice(0, 32), text: texto.slice(0, 230), options: [], gravity: "neutra", cause: cad.map((c) => c.causa).join(" "), porque: cad.map((c) => c.causa), source: `dios:celos:${id}`, spiritId: d.espiritu });
      this.version++;
    }
  }

  /** Los celos de un cisma: cada creyente que se pasa al credo apartado baja el favor del dios que deja. */
  private celosCredo(): void {
    const so = this.soc!;
    const ahora = (so.credos[1]?.m ?? []).slice().sort((a, b) => a - b);
    const antes = new Set(this.st.apartados);
    let pasan = 0;
    for (const p of ahora) if (!antes.has(p)) pasan++;
    if (ahora.join() !== this.st.apartados.join()) this.st.apartados = ahora;
    if (!pasan || !so.credos[0]) return;
    const e0 = so.credos[0].e;
    const d0 = this.diosDe(e0);
    const sp = this.lore!.st.spirits[e0];
    if (!d0 || d0.despierto < 0 || !sp) return;
    sp.fa = clamp(sp.fa + CELOS_PASO * pasan, -100, 100);
    this.sim.say(fill(DIOSES_MD1.pasoCredo, { n: pasan, dios: sp.n }).slice(0, 120));
    this.version++;
  }

  /** Tomar partido (poder ≥ 50): en un pleito, una sucesión o una pelea, el dios se pone del lado de su devoto. */
  private partido(): void {
    const so = this.soc!;
    const sim = this.sim;
    const lo = this.lore!;
    const pend = (so.pend as { tipo: string; card: number; a?: number; b?: number }[]).filter((p) => (p.tipo === "suc" || p.tipo === "her" || p.tipo === "pelea") && p.a !== undefined && p.b !== undefined);
    for (const p of pend) {
      if (this.st.vistas.includes(p.card)) continue;
      this.st.vistas.push(p.card);
      if (this.st.vistas.length > 32) this.st.vistas.shift();
      const a = p.a!;
      const b = p.b!;
      for (const d of this.despiertos()) {
        if (this.poder(d.espiritu).total < PODER_PARTIDO) continue;
        if (this.antojo.int(PARTIDO_DE) !== 0) continue;
        const fa = new Set(this.fieles(d.espiritu));
        const da = fa.has(a) ? lo.devotion(a) : -1;
        const db = fa.has(b) ? lo.devotion(b) : -1;
        if (da < 0 && db < 0) continue;
        const [gana, pierde] = da >= db ? [a, b] : [b, a];
        const N = this.nombre(d.espiritu);
        const ev = eventsOf(sim);
        if (ev) {
          addMoodThought(ev.ctx, gana, fill(DIOSES_MD1.animo.partidoSi, { dios: N }).slice(0, 40), 3, 5 * DIA);
          addMoodThought(ev.ctx, pierde, DIOSES_MD1.animo.partidoNo, -3, 5 * DIA);
        }
        so.agraviar(pierde, gana, `${N} estuvo de su lado`, -5);
        const k = p.tipo === "suc" ? "sucesion" : "pleito";
        const texto = fill(k === "sucesion" ? "{dios} se puso del lado de {a.nombre} en la sucesión." : "{dios} favoreció a {a.nombre} en el pleito. El otro bando lo llama trampa.", { dios: N, "a.nombre": nombre1(sim, gana) });
        this.st.stats.partido++;
        const cad: Eslabon[] = [{ hecho: sim.tick, causa: `Pleito entre ${nombre1(sim, a)} y ${nombre1(sim, b)}.` }, { hecho: sim.tick, causa: fill(DIOSES_MD1.porquePartido, { dios: N, "a.nombre": nombre1(sim, gana) }) }];
        this.log(d.espiritu, "partido", texto, cad);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: gana, b: pierde, s: `dios:partido:${k}`, x: texto.slice(0, 100) });
        sim.addCard({ title: fill(CARTAS_DIOSES.marca, { dios: N }).slice(0, 32), text: texto.slice(0, 230), options: [], gravity: "neutra", cause: cad.map((c) => c.causa).join(" "), porque: cad.map((c) => c.causa), source: `dios:partido:${k}`, spiritId: d.espiritu, personId: gana });
        this.gancho("dios:partido", k, gana, -1);
        this.version++;
        break;
      }
    }
  }

  /** Señal con causa (contento o enojado), con carta como mucho cada SENAL_CARTA_DIAS. */
  private senalCausa(d: DiosG, contento: boolean, causa: string): void {
    const sim = this.sim;
    const N = this.nombre(d.espiritu);
    const esf = this.esferaDe(d.espiritu);
    const texto = fill(contento ? DIOSES_MD1.contento : DIOSES_MD1.enojado, { dios: N, causa: causa.replace(/\.$/, "").toLowerCase() }).slice(0, 120);
    this.st.stats.senales++;
    sim.say(texto);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: `dios:senal:${esf}`, x: texto.slice(0, 100) });
    if (d.senal >= 0 && this.dia - d.senal < SENAL_CARTA_DIAS) return;
    d.senal = this.dia;
    sim.addCard({ title: fill(CARTAS_DIOSES.marca, { dios: N }).slice(0, 32), text: `${DIOS_ESFERAS[esf].senal} ${texto}`.slice(0, 230), options: [], gravity: contento ? "buena" : "mala", cause: causa.slice(0, 230), source: `dios:senal:${esf}`, spiritId: d.espiritu });
  }

  // ---------------------------------------------------------------- utilidades

  /** Quien reza por todos: el creyente de un dios despierto con más devoción y Trato social (devoción ≥ 60), o -1. */
  rezaPorTodos(): number {
    const lo = this.lore;
    const pe = this.sim.people instanceof People ? this.sim.people : null;
    if (!lo || !pe) return -1;
    let best = -1;
    let bv = -1;
    for (const d of this.despiertos())
      for (const p of this.fieles(d.espiritu)) {
        const dv = lo.devotion(p);
        if (dv < 60) continue;
        const v = dv + pe.skillLevel(p, SOCIAL) * 3;
        if (v > bv || (v === bv && p < best)) {
          bv = v;
          best = p;
        }
      }
    return best;
  }

  /** Una luz (columna o partículas) para la vista, unos ticks. */
  luz(e: number, casilla: number, ticks: number, esfera = -1): void {
    if (casilla < 0) return;
    const sp = this.lore?.st.spirits[e];
    this.st.efectos.push({ k: "luz", dios: e, hasta: this.sim.tick + ticks, i: casilla, e: esfera >= 0 ? esfera : (sp?.es[0] ?? 0), causa: "" });
    const luces = this.st.efectos.filter((x) => x.k === "luz");
    if (luces.length > 12) this.st.efectos = this.st.efectos.filter((x) => x !== luces[0]);
  }

  /** Un efecto que obra unos ticks (lo leen los ganchos de `st.arcano`). */
  efecto(k: EfectoG["k"], e: number, ticks: number, causa: string, i = -1): void {
    this.st.efectos.push({ k, dios: e, hasta: this.sim.tick + ticks, i, e: -1, causa });
  }

  private log(e: number, k: ActoK | "despierta" | "duerme" | "ofensa" | "expiacion", que: string, cadena: Eslabon[]): void {
    this.st.actos.push({ dia: this.dia, dios: e, k, que: que.slice(0, 120), cadena: cadenaCorta(cadena) });
    if (this.st.actos.length > ACTOS_LOG) this.st.actos.splice(0, this.st.actos.length - ACTOS_LOG);
  }

  /** El gancho para los sucesos raros (6d): un detonante divino que otro suceso puede tomar como causa. */
  private gancho(k: GanchoArcano, sufijo: string, persona: number, casilla: number): void {
    const rz = rarezasOf(this.sim);
    if (!rz) return;
    rz.st.ganchos.push(ganchoArcano(k, sufijo, persona, casilla, this.sim.tick));
  }

  // ---------------------------------------------------------------- lo que se ve

  /** Lo que dice la tarjeta de la casilla ANTES de una orden que ofende (Demoler lo pulido, quitar el altar). */
  tarjeta(i: number): string | null {
    if (!this.st.dioses.length) return null;
    return this.ofenderia("profanacion", i) ?? (ofensasPiedra(this.sim, i) ? this.ofenderia("piedra", i) : null);
  }

  vista(): DiosesVista {
    const lo = this.lore;
    const out: DiosVista[] = [];
    if (!lo) return { dioses: [], rezaPorTodos: -1, alguno: false };
    const dia = this.dia;
    for (const d of this.st.dioses) {
      if (d.despierto < 0) continue;
      const sp = lo.st.spirits[d.espiritu];
      if (!sp) continue;
      const pw = this.poder(d.espiritu);
      out.push({
        espiritu: d.espiritu,
        nombre: sp.n,
        epiteto: sp.ep,
        origen: d.origen,
        poder: pw.total,
        poderCausas: pw.causas,
        favor: sp.fa,
        ofende: DIOS_ESFERAS[this.esferaDe(d.espiritu)].ofensa,
        dio: d.dio,
        cobro: d.cobro,
        votos: d.votos.map((v) => ({ que: v.que, quedan: Math.max(0, v.plazo - dia) })),
        ofensas: d.ofensas.map((o) => ({ causa: o.causa, avisoEn: o.avisoDia >= 0 ? Math.max(0, o.avisoDia + this.dif.diosAvisoDias - dia) : -1 })),
        creyentes: this.fieles(d.espiritu).length,
        tinta: tintaDe(sp.n),
      });
    }
    return { dioses: out, rezaPorTodos: this.rezaPorTodos(), alguno: out.length > 0 };
  }

  /** Lo que le falta a cada espíritu de un credo para despertar (para el panel; puro). */
  faltas(): { espiritu: number; nombre: string; falta: string[]; dias: number }[] {
    const so = this.soc;
    const lo = this.lore;
    if (!so || !lo) return [];
    const out: { espiritu: number; nombre: string; falta: string[]; dias: number }[] = [];
    const ad = so.adultos();
    const F = DIOSES_MD1.panel.falta;
    for (const c of so.credos) {
      if (this.despierto(c.e) || out.some((x) => x.espiritu === c.e)) continue;
      const falta: string[] = [];
      const al = this.altarDe(c.e);
      if (!al || this.sim.tick - al.desde < DESPIERTA_ALTAR_ANIOS * TICKS_PER_YEAR) falta.push(F.altar);
      const hace = Math.max(1, Math.min(DESPIERTA_CREYENTES, Math.ceil(ad.length / 3)));
      const n = this.fieles(c.e, ad).length;
      if (n < hace) falta.push(fill(F.creyentes, { n: hace - n }));
      const r = this.st.racha.find((x) => x[0] === c.e);
      if ((lo.st.spirits[c.e]?.fa ?? 0) < DESPIERTA_FAVOR && !(r && r[2] >= 0)) falta.push(F.favor);
      const dias = DESPIERTA_DIAS - (r?.[1] ?? 0);
      if (!falta.length) falta.push(fill(F.dias, { n: dias }));
      out.push({ espiritu: c.e, nombre: this.nombre(c.e), falta, dias });
    }
    if (this.erasHook) for (const x of this.erasHook.faltas(ad)) if (!out.some((y) => y.espiritu === x.espiritu)) out.push(x);
    return out;
  }

  /** La foto para la vista 3D (MD5) de los niveles z0..z1. */
  foto(z0: number, z1: number): DiosesFoto {
    const m = this.sim.map;
    const lo = this.lore;
    const so = this.soc;
    const alt: number[] = [];
    const enZ = (i: number) => i >= 0 && m.zOf(i) >= z0 && m.zOf(i) <= z1;
    if (so && lo)
      for (const r of so.ritos) {
        if (!enZ(r.pos)) continue;
        const e = so.credos[r.k]?.e ?? -1;
        const d = e >= 0 ? this.diosDe(e) : undefined;
        const estado = d && d.despierto >= 0 ? 1 : d && d.dormido >= 0 ? 2 : 0;
        alt.push(r.pos, tintaDe(this.nombre(e)), estado);
      }
    for (const [pos, tinta] of this.st.profanados) if (enZ(pos)) alt.push(pos, tinta, 3);
    const lu: number[] = [];
    for (const x of this.st.efectos) if (x.k === "luz" && enZ(x.i) && lu.length < 36) lu.push(x.i, tintaDe(this.nombre(x.dios)), this.erasHook ? this.erasHook.vista(x.e) : x.e);
    const av: number[] = [];
    const t = this.sim.tick;
    for (const d of this.st.dioses)
      if (d.avatarHasta > t) {
        const al = this.altarDe(d.espiritu);
        if (al && enZ(al.pos)) av.push(al.pos, tintaDe(this.nombre(d.espiritu)), this.erasHook?.vista(this.lore?.st.spirits[d.espiritu]?.es[0] ?? 0) ?? this.lore?.st.spirits[d.espiritu]?.es[0] ?? 0);
        break;
      }
    return { altares: Int32Array.from(alt), luces: Int32Array.from(lu), avatar: Int32Array.from(av) };
  }

  /** Lo que la sociedad suma a la lejanía de un creyente de la doctrina: "su dios despertó" (−10). */
  lejania(e: number): { n: number; texto: string } | null {
    return this.despierto(e) ? { n: -10, texto: DIOSES_MD1.lejosDespierto } : null;
  }

  // ---------------------------------------------------------------- st.arcano

  /** Encadena los ganchos de los dioses sobre los que ya hay (MD2 puede venir antes o después: cada uno envuelve). */
  ganchos(prev: ArcanoGanchos): ArcanoGanchos {
    const activo = (k: string, i = -1) => this.st.efectos.find((x) => x.k === k && x.hasta > this.sim.tick && (i < 0 || x.i < 0 || x.i === i));
    return {
      derrumbe: (i) => prev.derrumbe(i) ?? activo("derrumbe")?.causa ?? null,
      podrir: (i) => prev.podrir(i),
      cuencaPiso: (c) => {
        const p = prev.cuencaPiso(c);
        const x = activo("cuenca");
        if (!x) return p;
        return Math.max(p, piso(this.sim, c));
      },
      avisoExtra: (k) => {
        let n = prev.avisoExtra(k);
        for (const x of this.st.efectos) if (x.k === "aviso" && x.hasta > this.sim.tick && (x.causa === k || x.causa === "*")) n = Math.max(n, k === "director" ? 5 : 3);
        return n;
      },
      umbral: (i) => prev.umbral(i),
      esconde: () => prev.esconde() || !!activo("esconde"),
    };
  }
}

/** Nivel mínimo de la cuenca en la sequía con "el agua que vuelve": la mitad de lo que cabe. */
function piso(sim: Sim, c: number): number {
  const ag = aguaDe(sim);
  return ag && c >= 0 && c < ag.cap.length ? Math.floor(ag.cap[c] / 2) : 0;
}

const SOCIAL = 6;

function celosTexto(id: string): string {
  return id === "vasija"
    ? "Le dan a {otro} lo que me deben: {dios} rompió una vasija de su altar."
    : id === "noche"
      ? "Le dan a {otro} lo que me deben: {a.nombre} no durmió en toda la noche."
      : "Le dan a {otro} lo que me deben: el humo de {dios} tapó el altar del otro.";
}

// Los módulos que se leen sin importarlos en el tope (evita ciclos al instalar).
import { stoneAgeOf } from "../systems/stoneage";
import { aguaOf } from "../systems/agua";
import { construirOf } from "../systems/construir";
const stoneOf = (sim: Sim) => stoneAgeOf(sim);
const aguaDe = (sim: Sim) => aguaOf(sim);
function ofensasPiedra(sim: Sim, i: number): boolean {
  const c = construirOf(sim);
  return !!c && (c.pulida(i) || !!c.grabado(i));
}

const modules = new WeakMap<Sim, Dioses>();

/** Los dioses de la partida; sin el módulo, la API nula (nada despierto). */
export function diosesOf(sim: Sim): Dioses | undefined {
  return modules.get(sim);
}

/** Lee y valida un bloque guardado sin instalar nada (lanza Error si está dañado). */
export function parseDiosesBlob(buf: ArrayBuffer): DiosesEstado {
  return DiosesEstado.deserialize(buf);
}

/**
 * Instala los dioses (al final de `registerSystems`, después del estado vivo y de la sociedad). `dificultad`: la de
 * la partida (si no, la del exterior; si no, Clásico).
 */
export function installDioses(sim: Sim, sys: SystemsState | null, dificultad?: DificultadId): Dioses | null {
  if (!loreOf(sim) || !sociedadOf(sim)) return null;
  const blob = sim.restoreBlobs?.[DIOSES_BLOB];
  let st: DiosesEstado | undefined;
  if (blob) {
    try {
      st = DiosesEstado.deserialize(blob);
    } catch {
      st = undefined; // bloque dañado: los dioses empiezan dormidos (la partida carga igual)
    }
    delete sim.restoreBlobs![DIOSES_BLOB];
  }
  const dif = (exteriorOf(sim)?.dif.id ?? dificultad) as DificultadId | undefined;
  const mod = new Dioses(sim, sys, dif, st);
  modules.set(sim, mod);
  // Una vez por día, a media mañana (después del alba de las obras y la sociedad).
  sim.addSystem({ name: "dioses", period: TICKS_PER_DAY, offset: 433, run: () => mod.dia1() });
  sim.onCommand("choose", (_s, c) => {
    if (c.type === "choose") mod.elegir(c.card, c.option);
  });
  // Los ganchos que consultan los demás sistemas (encadenados: MD2 puede envolverlos también).
  const ev = eventsOf(sim);
  if (ev) ev.ctx.st.arcano = mod.ganchos(ev.ctx.st.arcano);
  // La lejanía de la fe: "su dios despertó".
  const so = sociedadOf(sim)!;
  so.diosLejania = (e) => mod.lejania(e);
  // Fase 9: la fe en las ganas de guerra y el perjurio.
  const fe: FeHook = {
    ganas: (clan) => {
      let best: [number, number, string] | null = null;
      for (const x of mod.st.feClanes) if (x[0] === clan && (!best || x[1] > best[1])) best = x;
      return best ? { p: best[1], frase: best[2] } : null;
    },
    perjurio: (_bando: BandoId, dios: number) => (mod.despierto(dios) ? `Romper lo jurado ante ${mod.nombre(dios)} es romper un voto: su favor cae ${-VOTO_ROTO} y avisa antes de cobrar.` : ""),
  };
  ganchosDe(sim).fe.push(fe);
  instalarOfensas(mod, sim, sys);
  instalarEras(mod);
  return mod;
}

/** MD3/MD6: una ofensa de fe de la colonia contra un clan (reliquia suya, santuario profanado): suma a sus ganas. */
export function agravioFe(sim: Sim, clan: number, p: number, frase: string): void {
  const mod = modules.get(sim);
  if (!mod) return;
  mod.registrar();
  mod.st.feClanes.push([clan, p | 0, frase.slice(0, 120)]);
  if (mod.st.feClanes.length > 16) mod.st.feClanes.shift();
}

