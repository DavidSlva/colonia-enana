/**
 * Fase 9, tramo 9e: la guerra con las hijas (regla 14 de "Fase 9: guerra y diplomacia" en docs/diseno.md; decisión
 * "Fase 9, tramo 9e: las hijas" en docs/decisiones.md).
 *
 * La ruptura de la 7b (apego bajo 10, `Ciudad.ruptura` días seguidos) termina en **declara su independencia** cuando
 * dura lo que pide la dificultad (calmo dos estaciones, clásico y caótico una) y alguien la empuja (un gobernador
 * ambicioso o un nombrado con ambición de facción). La carta llega con el mensajero y dice la razón (la causa que más
 * pesa en el apego) y lo que pasaría con cada salida:
 *  - **Ceder**: vuelve a díscola, sin tributo, con una deuda reconocida en la cuenta entre ciudades (`dio`: la petición
 *    "algo a cambio" de la 7b la cobra después).
 *  - **Negociar**: una promesa con plazo según lo que más le pesa (no cobrar tributo, otro gobernador, comida, una
 *    familia, piedra para un templo). Cumplida, sube a tibia; incumplida, el apego cae a 0 y vuelve a declarar, ya sin
 *    creer en promesas.
 *  - **No ceder** abre la segunda carta: **dejarla ir** (se vuelve un clan N2 con `world.sumarClan`: su gente en las
 *    cohortes, su lengua de la familia de la colonia, el apellido de su linaje mayor, que cuenta como pariente en las
 *    ganas de la 9a, la confianza según el apego que tenía; la ciudad, con su mapa, queda guardada aquí por si vuelve)
 *    o **sofocarla** (la guerra civil: los que marchan de la 9d van contra la hija con `campanaOf(sim).pedir("hija")`;
 *    si ganamos, vuelve díscola con otro gobernador y un rencor que se gasta un punto por año; si perdemos, se va como
 *    clan con un rencor grande en el exterior; parejo, se puede marchar otra vez; sin marcha en el plazo, se va sola).
 *    En caótico, con un gobernador muy ambicioso, la hija ataca primero: "No ceder" ya es la guerra.
 *  - Una hija ida puede **volver** por diplomacia (confianza alta, un enemigo común o una boda entre los linajes) o,
 *    desde el Hierro, por el vasallaje de una paz de la 9a.
 * Muertes: ninguna nueva. Los golpes de muerte de los nuestros los decide la enfermería en la 9d; los de la hija (sin
 * nombre) pasan aquí por `st.enfermeria.desenlace`, que hoy no mata: vuelven heridos a su resumen.
 *
 * Determinismo y guardado: no usa azar (el flujo "independencia" queda reservado). Bloque "independencia" (FORMAT 1,
 * JSON + los archivos de las ciudades idas), registrado solo cuando hay algo que guardar: sin hijas en ruptura el
 * archivo y la huella son los de antes. El bloque es del pueblo: viaja con la ciudad despierta (`BLOQUES_DEL_PUEBLO`)
 * y se guarda como esbozo al dormirse.
 */
import type { Sim, Command } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { INDEPENDENCIA_BLOB, registrarHijas, avisarChoqueCivil, type BandoId, type ParientesEnBandos } from "../guerra/api";
import type { ChoqueResultado } from "../guerra/api";
import type { SystemsState } from "../systems/state";
import { worldOf, sumarClan, cellDistance, type ClanDef } from "../world";
import { comercioOf, crecerClanesComercio } from "../comercio";
import { caravanasOf, crecerClanesCaravanas } from "../comercio/caravana";
import { peligroExtra } from "./caravanas";
import { exteriorOf } from "../exterior";
import { Clase } from "../../content/exterior";
import { guerraOf } from "../guerra";
import { campanaOf } from "../campana";
import { erasOf } from "../eras";
import { V } from "../people/data";
import { Activity } from "../agents";
import { ciudadesOf, BLOQUES_DEL_PUEBLO, type Ciudad, type CiudadesModule, type PuebloView } from ".";
import { tramoDe, type CausaApego } from "./apego";
import { INDEPENDENCIA_DIF, INDEPENDENCIA as K, INDEPENDENCIA_TXT as T, PROMESA_TXT, type IndependenciaDif } from "../../content/ciudades";

const FORMAT = 1;
const DIA = TICKS_PER_DAY;
/** Corre después de las ciudades (al alba) y de la campaña: ve el apego y las marchas del día. */
const OFFSET = TICKS_PER_DAY - 597;
/** Ids de las guerras civiles (no chocan con los de la 9a: la campaña solo las ve por el enlace). */
const GUERRA_CIVIL_BASE = 1_000_000;
/** Era del Hierro (vasallaje, como `ERA_HIERRO` de guerra/paz.ts). */
const ERA_HIERRO = 3;
const TITULO_MAX = 32;
const TEXTO_MAX = 230;
const CAUSA_MAX = 120;

const corto = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);

/** En qué anda la independencia de una hija. */
export type FaseIndep = "declarada" | "que" | "negocia" | "civil" | "irse";

export interface Proceso {
  c: number;
  fase: FaseIndep;
  /** Tick de la declaración y de cuando llega el mensajero. */
  t: number;
  llega: number;
  /** Carta puesta (id, ciudad donde se puso y qué es cada opción); −1 sin carta. */
  card: number;
  en: number;
  ops: string[];
  razon: string;
  /** Quién habla por ella (el que la empuja). */
  quien: string;
  /** El apego que tenía al declarar (la confianza del clan si se va). */
  apego: number;
  /** 1: ya hubo una promesa incumplida (no hay "Negociar"). 1: ataca primero (caótico). */
  rota: 0 | 1;
  ataca: 0 | 1;
  /** Promesa: clave de PROMESA_TXT, cuánto, desde dónde se cuenta y plazo (tick). */
  pk: string;
  pv: number;
  p0: number;
  plazo: number;
  /** Guerra civil: id, tick de inicio, choques, último hecho (para la carta "sigue") y cómo se va si se va. */
  g: number;
  desde: number;
  choques: number;
  ult: number;
  como: "paz" | "guerra" | "sola";
}

/** Una hija que se fue y es clan: su ciudad entera (con su mapa) por si vuelve. */
export interface Ida {
  clan: number;
  t: number;
  como: "paz" | "guerra" | "sola";
  nombre: string;
  ciudad: Ciudad;
  /** Carta de volver puesta (−1 sin carta), ciudad donde está y por qué. */
  card: number;
  en: number;
  porque: string;
  /** Tick de la última vez que se miró si quiere volver (una vez por estación). */
  miro: number;
}

/** El rencor de una hija sometida (resta a su apego; se gasta un punto por año). */
export interface RencorHija {
  c: number;
  p: number;
  t: number;
}

export class Independencia {
  procs: Proceso[] = [];
  idas: Ida[] = [];
  ren: RencorHija[] = [];
  /** Tick hasta el que una ciudad no vuelve a declarar (después de ceder o de cumplir). */
  calma: Record<string, number> = {};
  /** Ciudades que ya no creen en promesas. */
  rotas: number[] = [];
  sigG = 1;
  version = 0;
  private registrado = false;

  constructor(
    readonly sim: Sim,
    readonly st: SystemsState,
  ) {}

  get m(): CiudadesModule | undefined {
    return ciudadesOf(this.sim);
  }

  get dif(): IndependenciaDif {
    const id = exteriorOf(this.sim)?.dif.id ?? "clasico";
    return INDEPENDENCIA_DIF[id as keyof typeof INDEPENDENCIA_DIF] ?? INDEPENDENCIA_DIF.clasico;
  }

  /** El bloque se registra con la primera declaración: sin ella, el archivo y la huella son los de antes. */
  registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(INDEPENDENCIA_BLOB, () => this.serialize());
  }

  proc(c: number): Proceso | undefined {
    return this.procs.find((p) => p.c === c);
  }

  // ------------------------------------------------------------------ lo que se lee (sin efectos)

  /** Quién empuja la ruptura (el gobernador ambicioso, o el nombrado con más ambición de facción), o null. */
  empuja(c: Ciudad): string | null {
    const d = this.dif;
    const gob = c.gob >= 0 ? c.nombrados[c.gob] : undefined;
    if (gob && gob.amb >= d.ambEmpuje) return gob.nombre;
    let top: { nombre: string; amb: number } | null = null;
    for (const n of c.nombrados) if (n.amb >= d.ambFaccion && (!top || n.amb > top.amb)) top = n;
    return top?.nombre ?? null;
  }

  /** Las ganas de una hija de irse (como las de un clan contra la principal: lo que le falta de apego, más el rencor). */
  ganas(c: number): number {
    const e = this.m?.entry(c);
    if (!e || e.id === 0) return 0;
    const gob = e.gob >= 0 ? e.nombrados[e.gob] : undefined;
    const amb = gob && gob.amb > 60 ? (gob.amb - 60) >> 1 : 0;
    const r = this.ren.find((x) => x.c === c)?.p ?? 0;
    return Math.max(0, Math.min(100, Math.max(0, 60 - e.apego) + amb + r));
  }

  /** Lo que la 9a ve de una ciudad: una hija que se fue es su clan; una que declaró, un bando "hija"; si no, la colonia. */
  bando(ciudad: number): BandoId {
    const ida = this.idas.find((i) => i.ciudad.id === ciudad);
    if (ida) return { k: "clan", clan: ida.clan };
    if (this.proc(ciudad)) return { k: "hija", ciudad };
    return { k: "colonia", ciudad };
  }

  /** La guerra civil abierta con una hija (id para la campaña), o −1. */
  guerraCon(ciudad: number): number {
    const p = this.proc(ciudad);
    return p && (p.fase === "que" || p.fase === "civil") ? p.g : -1;
  }

  // ------------------------------------------------------------------ el día

  run(): void {
    const m = this.m;
    if (!m || m.durmiendo) return;
    const sim = this.sim;
    const d = this.dif;
    for (const c of m.ciudades) {
      if (c.id === 0 || c.id === m.actual || !c.res || this.proc(c.id)) continue;
      if ((this.calma[String(c.id)] ?? -1) > sim.tick) continue;
      if (c.ruptura < d.diasRuptura || tramoDe(c.apego) !== "ruptura") continue;
      const quien = this.empuja(c);
      if (quien) this.declarar(c, quien);
    }
    for (const k of Object.keys(this.calma)) if (this.calma[k] <= sim.tick) {
      delete this.calma[k];
      this.version++;
    }
    for (const p of this.procs.slice()) this.paso(p);
    this.idasDelDia();
    if (sim.tick % TICKS_PER_YEAR < DIA)
      for (const r of this.ren) if (r.p > 0) {
        r.p--;
        this.version++;
      }
    this.ren = this.ren.filter((r) => r.p > 0 && m.entry(r.c));
  }

  private declarar(c: Ciudad, quien: string): void {
    const m = this.m!;
    const sim = this.sim;
    this.registrar();
    const causa = m.causas(c).find((x) => x.v < 0);
    const gob = c.gob >= 0 ? c.nombrados[c.gob] : undefined;
    const ataca = this.dif.atacaPrimero && !!gob && gob.amb >= this.dif.ambAtaca ? 1 : 0;
    const p: Proceso = {
      c: c.id, fase: "declarada", t: sim.tick, llega: sim.tick + Math.ceil(m.diasEntre(c.id, m.actual) / 2) * DIA, card: -1, en: -1, ops: [],
      razon: causa?.label ?? "", quien: quien.split(" ")[0], apego: c.apego, rota: this.rotas.includes(c.id) ? 1 : 0, ataca: ataca as 0 | 1,
      pk: "", pv: 0, p0: 0, plazo: -1, g: GUERRA_CIVIL_BASE + this.sigG++, desde: -1, choques: 0, ult: -1, como: "paz",
    };
    this.procs.push(p);
    this.procs.sort((a, b) => a.c - b.c);
    this.cronica(c.id, T.cronicaDeclara(c.nombre, p.razon), "independencia:declara");
    this.version++;
  }

  /** Lo que toca hoy a una independencia en curso. */
  private paso(p: Proceso): void {
    const m = this.m!;
    const sim = this.sim;
    const c = m.entry(p.c);
    if (!c) {
      this.procs = this.procs.filter((x) => x !== p);
      return;
    }
    // La carta vuelve a salir donde se mire (como las peticiones de la 7b).
    if (p.card >= 0 && p.en !== m.actual) this.reponer(p);
    switch (p.fase) {
      case "declarada":
        if (p.card < 0 && sim.tick >= p.llega) this.cartaDeclara(p, c);
        break;
      case "negocia":
        if (this.cumplida(p, c)) this.cumplir(p, c);
        else if (sim.tick >= p.plazo) this.romper(p, c);
        break;
      case "civil": {
        const cam = campanaOf(sim);
        if (!cam) return this.dejarIr(p, c, "sola");
        const marcha = cam.marchas.some((q) => q.ck === "hija" && q.c === p.c) || cam.pedidos.some((q) => q.ck === "hija" && q.c === p.c);
        if (marcha) break;
        if (p.card < 0 && p.choques === 0 && sim.tick >= p.desde + this.dif.plazoCivil * DIA) return this.dejarIr(p, c, "sola");
        if (p.card < 0 && sim.tick - p.ult >= 3 * DIA) this.cartaSigue(p, c);
        break;
      }
      case "irse": {
        // Se va cuando vuelven los que marcharon (la campaña todavía la nombra en su vuelta).
        const cam = campanaOf(sim);
        if (cam?.marchas.some((q) => q.ck === "hija" && q.c === p.c)) break;
        this.dejarIr(p, c, p.como);
        break;
      }
      default:
        break;
    }
    if (c.res && p.fase !== "irse") {
      // Mientras dura, no se acumula otra ruptura encima.
      c.ruptura = 0;
    }
  }

  // ------------------------------------------------------------------ cartas

  private poner(p: Proceso, card: { title: string; text: string; options: string[]; ops: string[]; cause: string; auto: number; gravity: "mala" | "neutra" | "buena"; source: string }): void {
    const m = this.m!;
    p.card = this.sim.addCard({
      title: corto(card.title, TITULO_MAX),
      text: corto(card.text, TEXTO_MAX),
      options: card.options,
      gravity: card.gravity,
      cause: corto(card.cause, CAUSA_MAX),
      auto: card.auto,
      source: card.source,
    });
    p.en = m.actual;
    p.ops = card.ops;
    this.version++;
  }

  private quitarCarta(p: Proceso): void {
    if (p.card >= 0) this.sim.cards = this.sim.cards.filter((k) => k.id !== p.card);
    p.card = -1;
    p.ops = [];
  }

  private reponer(p: Proceso): void {
    const c = this.m!.entry(p.c);
    p.card = -1;
    if (!c) return;
    if (p.fase === "declarada") this.cartaDeclara(p, c);
    else if (p.fase === "que") this.cartaQue(p, c);
    else if (p.fase === "civil") this.cartaSigue(p, c);
  }

  private cartaDeclara(p: Proceso, c: Ciudad): void {
    const ops = p.rota ? ["ceder", "noceder"] : ["ceder", "negociar", "noceder"];
    const labels = ops.map((k) => (k === "ceder" ? T.opCeder : k === "negociar" ? T.opNegociar : T.opNoCeder));
    this.poner(p, {
      title: T.declaraTitulo(c.nombre),
      text: p.rota ? T.declaraRota(c.nombre, p.razon, p.quien) : T.declara(c.nombre, p.razon, p.quien, p.ataca === 1),
      options: labels,
      ops,
      cause: T.declaraPorque(c.nombre, c.apego, this.dif.diasRuptura, p.quien),
      auto: 0,
      gravity: "mala",
      source: "independencia:declara",
    });
  }

  /** El plan de la campaña para sofocarla (sin efectos), o la causa por la que no se puede. */
  private planSofocar(c: Ciudad): { ok: boolean; causa: string; van?: number; dias?: number } {
    const cam = campanaOf(this.sim);
    if (!cam) return { ok: false, causa: "no hay quien marche." };
    const pl = cam.plan("hija", c.id, "someter");
    return pl.ok ? { ok: true, causa: "", van: pl.gente!.length, dias: 2 * pl.dias! + 1 } : { ok: false, causa: pl.causa };
  }

  private cartaQue(p: Proceso, c: Ciudad): void {
    const pl = this.planSofocar(c);
    const ops = pl.ok ? ["dejar", "sofocar"] : ["dejar", "ceder"];
    this.poner(p, {
      title: T.queHacerTitulo(c.nombre),
      text: T.queHacer(c.nombre, pl.ok ? T.sofocarSi(pl.van!, pl.dias!) : T.sofocarNo(pl.causa)),
      options: [T.opDejar, pl.ok ? T.opSofocar : T.opCederAlFin],
      ops,
      cause: T.queHacerPorque,
      auto: 0,
      gravity: "mala",
      source: "independencia:que",
    });
  }

  private cartaSigue(p: Proceso, c: Ciudad): void {
    const pl = this.planSofocar(c);
    this.poner(p, {
      title: T.sigueTitulo(c.nombre),
      text: `${T.sigue(c.nombre)}${pl.ok ? "" : ` ${T.sofocarNo(pl.causa)}`}`,
      options: pl.ok ? [T.opMarchar, T.opDejar] : [T.opDejar],
      ops: pl.ok ? ["marchar", "dejar"] : ["dejar"],
      cause: T.queHacerPorque,
      auto: pl.ok ? 1 : 0,
      gravity: "mala",
      source: "independencia:sigue",
    });
  }

  /** Respuesta a una carta suya. False si no es suya. */
  choose(card: number, option: number): boolean {
    const m = this.m;
    if (!m) return false;
    const p = this.procs.find((x) => x.card === card && x.en === m.actual);
    if (p) {
      const op = p.ops[option] ?? p.ops[0];
      const c = m.entry(p.c);
      p.card = -1;
      p.ops = [];
      this.version++;
      if (!c) return true;
      switch (op) {
        case "ceder":
          this.ceder(p, c);
          break;
        case "negociar":
          this.negociar(p, c);
          break;
        case "noceder":
          if (p.ataca) this.sofocar(p, c);
          else {
            p.fase = "que";
            this.cartaQue(p, c);
          }
          break;
        case "dejar":
          this.dejarIr(p, c, p.fase === "civil" ? "sola" : "paz");
          break;
        case "sofocar":
          this.sofocar(p, c);
          break;
        case "marchar":
          p.ult = this.sim.tick;
          campanaOf(this.sim)?.pedir("hija", c.id, "someter");
          break;
      }
      return true;
    }
    const ida = this.idas.find((x) => x.card === card && x.en === m.actual);
    if (ida) {
      ida.card = -1;
      this.version++;
      if (option === 0) this.volver(ida, "diplomacia");
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ las salidas

  private cerrar(p: Proceso): void {
    this.quitarCarta(p);
    this.procs = this.procs.filter((x) => x !== p);
    this.version++;
  }

  /** Ceder: díscola, sin tributo y con una deuda reconocida (la cuenta `dio` sube). */
  ceder(p: Proceso, c: Ciudad): void {
    const sim = this.sim;
    const pop = Math.max(1, this.m!.tiene(c.id).pop);
    const deuda = K.deudaCabeza * pop;
    c.apego = Math.max(c.apego, K.apegoCedida);
    c.tributo = 0;
    c.dio += deuda;
    c.ruptura = 0;
    this.calma[String(c.id)] = sim.tick + this.dif.calmaDias * DIA;
    this.rotas = this.rotas.filter((x) => x !== c.id);
    this.cerrar(p);
    sim.say(T.cedida(c.nombre, deuda));
    this.cronica(c.id, T.cronicaCedida(c.nombre), "independencia:cede");
  }

  /** La promesa que pide lo que más le pesa (clave, cuánto y desde dónde se cuenta). */
  promesaDe(c: Ciudad): { k: string; v: number; p0: number; causa: string } {
    const pop = Math.max(1, this.m!.tiene(c.id).pop);
    for (const x of this.m!.causas(c)) {
      if (x.v >= 0) continue;
      if (x.k === "tributo" && c.tributo > 0) return { k: "tributo", v: 0, p0: c.tributo, causa: x.label };
      if (x.k === "gobernador" && c.nombrados.length > 1) return { k: "gobernador", v: 0, p0: c.gob, causa: x.label };
      if (x.k === "hambre" || x.k === "cuenta") return { k: "comida", v: K.comidaCabeza * pop, p0: c.recibio, causa: x.label };
      if (x.k === "distancia") return { k: "familias", v: 1, p0: c.parientes, causa: x.label };
      if (x.k === "cultura" || x.k === "lengua" || x.k === "leyes" || x.k === "favor") return { k: "templo", v: K.piedraTemplo, p0: c.recibio, causa: x.label };
    }
    return { k: "comida", v: K.comidaCabeza * pop, p0: c.recibio, causa: "" };
  }

  negociar(p: Proceso, c: Ciudad): void {
    const sim = this.sim;
    const m = this.m!;
    const q = this.promesaDe(c);
    p.fase = "negocia";
    p.pk = q.k;
    p.pv = q.v;
    p.p0 = q.p0;
    const dias = this.dif.plazoPromesa + m.diasEntre(c.id, m.actual);
    p.plazo = sim.tick + dias * DIA;
    c.apego = Math.max(c.apego, K.apegoNegocia);
    c.ruptura = 0;
    const que = PROMESA_TXT[q.k].texto(c.nombre, q.v);
    sim.addCard({ title: corto(T.negociaTitulo(c.nombre), TITULO_MAX), text: corto(T.negocia(c.nombre, que, dias), TEXTO_MAX), options: [], gravity: "neutra", cause: corto(T.negociaPorque(q.causa), CAUSA_MAX), source: "independencia:promesa" });
    this.cronica(c.id, T.cronicaNegocia(c.nombre, PROMESA_TXT[q.k].corto), "independencia:promesa");
    this.version++;
  }

  /** ¿Se cumplió lo prometido? (lo mira contra el estado de hoy: la perilla, la cuenta, los parientes). */
  cumplida(p: Proceso, c: Ciudad): boolean {
    switch (p.pk) {
      case "tributo":
        return c.tributo === 0;
      case "gobernador":
        return c.gob !== p.p0;
      case "comida":
      case "templo":
        return c.recibio - p.p0 >= p.pv;
      case "familias":
        return c.parientes > p.p0;
      default:
        return false;
    }
  }

  private cumplir(p: Proceso, c: Ciudad): void {
    const sim = this.sim;
    c.apego = Math.max(c.apego, K.apegoCumplida);
    c.favor = Math.min(30, c.favor + 10);
    c.ruptura = 0;
    this.calma[String(c.id)] = sim.tick + this.dif.calmaDias * DIA;
    this.rotas = this.rotas.filter((x) => x !== c.id);
    this.cerrar(p);
    this.m!.noticia(c, T.cumplidaTitulo(c.nombre), T.cumplida(c.nombre, PROMESA_TXT[p.pk]?.hecho ?? ""), "buena");
    this.cronica(c.id, T.cronicaCumplida(c.nombre), "independencia:cumple");
  }

  private romper(p: Proceso, c: Ciudad): void {
    c.apego = 0;
    // Vuelve la ruptura con el apego más bajo: declara de nuevo apenas pueda, ya sin creer en promesas.
    c.ruptura = this.dif.diasRuptura;
    if (!this.rotas.includes(c.id)) this.rotas.push(c.id);
    this.cerrar(p);
    this.m!.noticia(c, T.rotaTitulo(c.nombre), T.rota(c.nombre, PROMESA_TXT[p.pk]?.corto ?? ""), "mala");
    this.cronica(c.id, T.cronicaRota(c.nombre), "independencia:rompe");
  }

  /** Sofocarla: la guerra civil; la campaña propone quiénes marchan (su carta Sí/No). */
  sofocar(p: Proceso, c: Ciudad): void {
    const sim = this.sim;
    p.fase = "civil";
    p.desde = sim.tick;
    p.ult = sim.tick;
    p.choques = 0;
    this.cronica(c.id, T.cronicaCivil(c.nombre, p.razon), "independencia:civil");
    campanaOf(sim)?.pedir("hija", c.id, "someter");
    this.version++;
  }

  /** Un choque de la guerra civil (lo manda la campaña por el enlace). */
  choque(guerra: number, res: ChoqueResultado): boolean {
    const p = this.procs.find((x) => x.g === guerra && x.fase === "civil");
    const m = this.m;
    if (!p || !m) return false;
    const c = m.entry(p.c);
    if (!c) return true;
    const sim = this.sim;
    p.choques++;
    p.ult = sim.tick;
    // Los suyos que recibieron un golpe de muerte: si viven o mueren lo decide la enfermería (sin E3, no mueren).
    if (c.res) {
      let vuelven = 0;
      for (const g of res.golpes)
        if (g.bando === 1 && g.persona < 0 && g.grado === "muerte" && !this.st.enfermeria.desenlace(-1, g.de, 0, "").muere) vuelven++;
      c.res.pop += vuelven;
    }
    // Costura con 9g ("Los dos hermanos", "Hermano contra hermano"): el choque con los parientes de cada lado.
    avisarChoqueCivil(sim, { ciudad: c.id, nombre: c.nombre, guerra, t: sim.tick, parientes: this.parientesEnBandos(c.id), res });
    if (c.parientes > 0 && res.golpes.some((g) => g.grado !== "leve")) {
      sim.say(T.hermanos(c.nombre));
      this.cronica(c.id, T.cronicaHermanos(c.nombre), "independencia:hermanos");
    }
    if (res.cede === "ellos") this.someter(p, c);
    else if (res.cede === "nosotros") {
      p.fase = "irse";
      p.como = "guerra";
    }
    this.version++;
    return true;
  }

  /** Ganamos la guerra civil: díscola, con otro gobernador y un rencor que tarda generaciones. */
  private someter(p: Proceso, c: Ciudad): void {
    const sim = this.sim;
    let best = -1;
    for (let k = 0; k < c.nombrados.length; k++) if (k !== c.gob && (best < 0 || c.nombrados[k].amb < c.nombrados[best].amb)) best = k;
    if (best >= 0) c.gob = best;
    c.apego = K.apegoCedida;
    c.ruptura = 0;
    const r = this.ren.find((x) => x.c === c.id);
    if (r) r.p = Math.max(r.p, K.rencorSometida);
    else this.ren.push({ c: c.id, p: K.rencorSometida, t: sim.tick });
    this.calma[String(c.id)] = sim.tick + this.dif.calmaDias * DIA;
    this.rotas = this.rotas.filter((x) => x !== c.id);
    this.cerrar(p);
    const gob = c.gob >= 0 ? c.nombrados[c.gob].nombre : "nadie";
    this.m!.noticia(c, T.sometidaTitulo(c.nombre), T.sometida(c.nombre, gob), "neutra");
    this.cronica(c.id, T.cronicaSometida(c.nombre), "independencia:somete");
  }

  /** El apellido del linaje mayor de la hija (el que comparten más nombrados), si no es el de otro clan. */
  private apellido(c: Ciudad, usados: Set<string>): string {
    const cuenta = new Map<string, number>();
    for (const n of c.nombrados) {
      const s = n.nombre.split(" ")[1];
      if (s && /^\p{L}+$/u.test(s) && !usados.has(s)) cuenta.set(s, (cuenta.get(s) ?? 0) + 1);
    }
    let top = "";
    for (const [s, k] of [...cuenta].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (!top || k > (cuenta.get(top) ?? 0)) top = s;
    if (top) return top;
    const alt = c.dialecto?.word ?? c.nombre;
    return usados.has(alt) ? `${alt}${c.id}` : alt;
  }

  /** Dejarla ir: la hija se vuelve un clan N2 (regla 14) y su ciudad queda guardada aquí por si vuelve. */
  dejarIr(p: Proceso, c: Ciudad, como: "paz" | "guerra" | "sola"): void {
    const sim = this.sim;
    const m = this.m!;
    const w = worldOf(sim);
    if (!w || !c.res) {
      this.cerrar(p);
      return;
    }
    const anio = Math.floor(sim.tick / TICKS_PER_YEAR) + 1;
    const usados = new Set(w.world.clans.map((k) => k.name));
    const nombre = this.apellido(c, usados);
    const pop = Math.max(1, c.res.pop);
    const ninos = Math.floor(pop / 4);
    const viejos = Math.floor(pop / 10);
    let cerca: ClanDef | null = null;
    for (const k of w.world.clans) if (!w.gone[k.id] && (!cerca || cellDistance(k.x, k.y, c.x, c.y) < cellDistance(cerca.x, cerca.y, c.x, c.y))) cerca = k;
    const vals = Array.from({ length: w.world.clans[0]?.values.length ?? 0 }, (_, i) => Math.max(-50, Math.min(50, Math.round(c.vals[i] ?? 0))));
    const viejo = w.world;
    const conf = como === "paz" ? K.confianzaBase + p.apego + Math.min(20, 2 * c.parientes) : -30;
    const clan = sumarClan(
      w,
      {
        name: nombre,
        x: Math.max(0, c.x),
        y: Math.max(0, c.y),
        values: vals,
        spirit: cerca ? { ...cerca.spirit } : { name: c.nombre, epithet: "" },
        warlike: (vals[V.paz] ?? 0) <= -15,
        pop: [ninos, pop - ninos - viejos, viejos],
        lang: 0,
        capacity: Math.max(20, Math.floor((pop * 3) / 2)),
      },
      { relacion: conf },
    );
    // Quien guarda algo por clan en arreglos de largo fijo crece; el peligro de las huestes sigue en el mundo nuevo.
    const co = comercioOf(sim);
    if (co) crecerClanesComercio(co);
    const car = caravanasOf(sim);
    if (car) crecerClanesCaravanas(car);
    const pe = peligroExtra.get(viejo);
    if (pe) peligroExtra.set(w.world, pe);
    if (como !== "paz") campanaOf(sim)?.rencorContra(clan, como === "guerra" ? K.rencorGanada : K.rencorSola, T.rencorClan(c.nombre, anio));
    // La ciudad sale del pueblo: sus caravanas, los envíos fijos que iban a ella y su petición.
    if (c.pet?.estado === 1 && c.pet.card >= 0) sim.cards = sim.cards.filter((k) => k.id !== c.pet!.card);
    c.pet = null;
    m.ciudades = m.ciudades.filter((x) => x.id !== c.id);
    m.caravanas = m.caravanas.filter((k) => k.a !== c.id && k.de !== c.id);
    for (const x of m.ciudades) x.fijos = x.fijos.filter((f) => f.a !== c.id);
    this.ren = this.ren.filter((r) => r.c !== c.id);
    this.rotas = this.rotas.filter((x) => x !== c.id);
    delete this.calma[String(c.id)];
    this.idas.push({ clan, t: sim.tick, como, nombre: c.nombre, ciudad: c, card: -1, en: -1, porque: "", miro: sim.tick });
    this.cerrar(p);
    const titulo = T.idaTitulo(c.nombre, nombre);
    const texto = como === "paz" ? T.ida(c.nombre, nombre, pop, c.parientes) : como === "guerra" ? T.idaGuerra(c.nombre, nombre) : T.idaSola(c.nombre, nombre);
    sim.addCard({ title: corto(titulo, TITULO_MAX), text: corto(texto, TEXTO_MAX), options: [], gravity: como === "paz" ? "neutra" : "mala", cause: T.porqueIda, source: "independencia:ida" });
    this.cronica(c.id, como === "paz" ? T.cronicaIda(c.nombre, nombre) : T.cronicaIdaGuerra(c.nombre, nombre), "independencia:ida");
    this.version++;
  }

  // ------------------------------------------------------------------ las que se fueron

  /** Una vez por estación: ¿quiere volver alguna? (diplomacia), y cada día, el vasallaje de una paz de la 9a. */
  private idasDelDia(): void {
    if (!this.idas.length) return;
    const sim = this.sim;
    const m = this.m!;
    const w = worldOf(sim);
    const rel = guerraOf(sim);
    if (!w) return;
    for (const ida of this.idas.slice()) {
      if (ida.card >= 0 && ida.en !== m.actual) this.cartaVuelve(ida);
      if (w.gone[ida.clan]) continue;
      // Vasallaje (desde el Hierro): una paz de la 9a con ese clan que lo deja vasallo.
      const vasa = rel?.guerras.find((g) => g.c === ida.clan && g.hasta >= ida.t && g.terminos.some((t) => t.k === "vasallaje"));
      if (vasa && (erasOf(sim)?.st.era ?? 0) >= ERA_HIERRO) {
        this.volver(ida, "vasallaje");
        continue;
      }
      if (ida.card >= 0 || sim.tick - ida.miro < TICKS_PER_YEAR / 4) continue;
      ida.miro = sim.tick;
      if (sim.tick - ida.t < K.aniosVolver * TICKS_PER_YEAR || rel?.enGuerra(ida.clan)) continue;
      const porque = this.porQueVuelve(ida);
      if (porque) {
        ida.porque = porque;
        this.cartaVuelve(ida);
      }
    }
  }

  /** Por qué una hija ida querría volver (confianza alta, un enemigo común o una boda entre los linajes), o "". */
  porQueVuelve(ida: Ida): string {
    const sim = this.sim;
    const w = worldOf(sim);
    if (!w) return "";
    const rel = guerraOf(sim);
    if (rel?.bodas.some((b) => b.c === ida.clan && b.b >= 0)) return T.vuelvePorBoda;
    const ex = exteriorOf(sim);
    if (rel && ex)
      for (const g of rel.guerras) {
        if (g.hasta >= 0 || g.c === ida.clan) continue;
        if (ex.hechos.some((h) => h.k === Clase.Guerra && h.fin < 0 && ((h.a === ida.clan && h.b === g.c) || (h.b === ida.clan && h.a === g.c)))) return T.vuelvePorEnemigo(w.world.clans[g.c]?.name ?? "?");
      }
    if (w.relation[ida.clan] >= K.confianzaVolver) return T.vuelvePorConfianza;
    return "";
  }

  private cartaVuelve(ida: Ida): void {
    const w = worldOf(this.sim);
    const clan = w?.world.clans[ida.clan]?.name ?? "?";
    ida.card = this.sim.addCard({
      title: corto(T.vuelveTitulo(clan, ida.nombre), TITULO_MAX),
      text: corto(T.vuelve(clan, ida.nombre, ida.porque), TEXTO_MAX),
      options: [T.opRecibir, T.opNo],
      gravity: "buena",
      cause: corto(T.vuelvePorque(w?.relation[ida.clan] ?? 0), CAUSA_MAX),
      auto: 1,
      source: "independencia:vuelve",
    });
    ida.en = this.m!.actual;
    this.version++;
  }

  /** Vuelve al pueblo: el clan se disuelve y su ciudad, con su mapa, vuelve a dormir en el pueblo. */
  volver(ida: Ida, como: "diplomacia" | "vasallaje"): void {
    const sim = this.sim;
    const m = this.m!;
    const w = worldOf(sim);
    if (!w) return;
    if (ida.card >= 0) this.sim.cards = this.sim.cards.filter((k) => k.id !== ida.card);
    const c = ida.ciudad;
    const total = Math.max(1, w.total(ida.clan));
    if (c.res) {
      // La gente del clan es la de la ciudad: lo que creció o se perdió se aplica al despertar (obras de sueño).
      const d = total - c.res.pop;
      if (d > 0) c.res.obras.nac += d;
      else c.res.obras.muer += -d;
      c.res.pop = total;
    }
    w.gone[ida.clan] = 1;
    c.apego = como === "vasallaje" ? K.apegoVasalla : K.apegoVuelve;
    c.ruptura = 0;
    c.tributo = 0;
    c.pet = null;
    m.ciudades.push(c);
    m.ciudades.sort((a, b) => a.id - b.id);
    this.idas = this.idas.filter((x) => x !== ida);
    this.calma[String(c.id)] = sim.tick + this.dif.calmaDias * DIA;
    if (como === "vasallaje") m.noticia(c, T.vasallaTitulo(c.nombre), T.vasalla(w.world.clans[ida.clan]?.name ?? "?", c.nombre), "buena");
    else sim.say(T.cronicaVuelve(c.nombre));
    this.cronica(c.id, T.cronicaVuelve(c.nombre), "independencia:vuelve");
    this.version++;
  }

  // ------------------------------------------------------------------ lo que leen otros (9g)

  /** Colonos vivos de la ciudad mirada con el apellido de un nombrado de la hija (hasta 4, en orden). */
  parientesEnBandos(ciudad: number): ParientesEnBandos[] {
    const c = this.m?.entry(ciudad) ?? this.idas.find((i) => i.ciudad.id === ciudad)?.ciudad;
    if (!c) return [];
    const sim = this.sim;
    const out: ParientesEnBandos[] = [];
    const usados = new Set<number>();
    for (const n of c.nombrados) {
      const ap = n.nombre.split(" ")[1];
      if (!ap) continue;
      for (let a = 0; a < sim.agents.count && out.length < 4; a++) {
        if (usados.has(a) || sim.agents.activity[a] === Activity.Dead) continue;
        if (sim.names[a]?.split(" ")[1] !== ap) continue;
        usados.add(a);
        out.push({ aqui: a, alla: n.nombre, apellido: ap });
        break;
      }
      if (out.length >= 4) break;
    }
    return out;
  }

  // ------------------------------------------------------------------ lo que ve la 7b

  causasDe(c: Ciudad): CausaApego[] {
    const r = this.ren.find((x) => x.c === c.id);
    if (!r) return [];
    return [{ k: "favor", label: T.filaRencor(r.p).replace(/\s*\(−\d+\)$/, ""), v: -r.p }];
  }

  fila(c: Ciudad): string | null {
    const p = this.proc(c.id);
    if (!p) return null;
    if (p.fase === "negocia") return T.filaNegocia(PROMESA_TXT[p.pk]?.corto ?? "", Math.max(1, Math.ceil((p.plazo - this.sim.tick) / DIA)));
    if (p.fase === "civil" || p.fase === "irse") return T.filaCivil;
    return p.fase === "declarada" && this.sim.tick < p.llega ? null : T.filaDeclarada;
  }

  vista(v: PuebloView): void {
    if (!this.idas.length) return;
    const w = worldOf(this.sim);
    v.idas = this.idas.map((i) => T.idaFila(w?.world.clans[i.clan]?.name ?? "?", i.nombre, w?.relation[i.clan] ?? 0));
  }

  noIr(id: number): string | null {
    const p = this.proc(id);
    if (!p || (p.fase === "declarada" && this.sim.tick < p.llega) || p.fase === "negocia") return null;
    return T.noIr(this.m?.entry(id)?.nombre ?? "");
  }

  private cronica(c: number, x: string, s: string): void {
    const m = this.m!;
    m.cron.push({ t: this.sim.tick, c, x });
    if (m.cron.length > 160) m.cron.splice(0, m.cron.length - 160);
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 3, s, x, ...(c !== m.actual ? { c } : {}) });
  }

  // ------------------------------------------------------------------ bloque

  serialize(): ArrayBuffer {
    const blobs: Uint8Array[] = [];
    const meta =
      this.m?.durmiendo
        ? { f: FORMAT, stub: 1 }
        : {
            f: FORMAT,
            sigG: this.sigG,
            p: this.procs,
            i: this.idas.map((x) => {
              if (x.ciudad.blob) blobs.push(x.ciudad.blob);
              return { ...x, ciudad: { ...x.ciudad, blob: x.ciudad.blob ? blobs.length - 1 : -1 } };
            }),
            r: this.ren,
            ca: this.calma,
            ro: this.rotas,
          };
    const json = new TextEncoder().encode(JSON.stringify(meta));
    let total = 8 + json.length;
    for (const b of blobs) total += 4 + b.length;
    const out = new Uint8Array(total);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, FORMAT, true);
    dv.setUint32(4, json.length, true);
    out.set(json, 8);
    let o = 8 + json.length;
    for (const b of blobs) {
      dv.setUint32(o, b.length, true);
      out.set(b, o + 4);
      o += 4 + b.length;
    }
    return out.buffer;
  }

  restore(d: IndependenciaBlob): void {
    if (d.stub) return;
    this.sigG = d.sigG ?? 1;
    this.procs = (d.p ?? []).map((p) => ({ ...p }));
    this.idas = (d.i ?? []).map((x) => ({ ...x, ciudad: { ...x.ciudad, blob: x.ciudad.blob >= 0 ? (d.blobs[x.ciudad.blob] ?? null) : null } as Ciudad }));
    this.ren = d.r ?? [];
    this.calma = d.ca ?? {};
    this.rotas = d.ro ?? [];
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface IndependenciaBlob {
  f: number;
  stub?: number;
  sigG?: number;
  p?: Proceso[];
  i?: (Omit<Ida, "ciudad"> & { ciudad: any })[];
  r?: RencorHija[];
  ca?: Record<string, number>;
  ro?: number[];
  blobs: Uint8Array[];
}

/** Lee y valida el bloque (lanza Error si está dañado; null si es de otro formato: empieza sin nada). */
export function parseIndependenciaBlob(buf: ArrayBuffer): IndependenciaBlob | null {
  const u = new Uint8Array(buf);
  if (u.length < 8) throw new Error("independencia: bloque corto");
  const dv = new DataView(buf);
  const f = dv.getUint32(0, true);
  const n = dv.getUint32(4, true);
  if (f !== FORMAT) return null;
  if (8 + n > u.length) throw new Error("independencia: bloque dañado");
  const d = JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + n))) as IndependenciaBlob;
  const blobs: Uint8Array[] = [];
  let o = 8 + n;
  while (o + 4 <= u.length) {
    const k = dv.getUint32(o, true);
    if (o + 4 + k > u.length) throw new Error("independencia: archivo de ciudad dañado");
    blobs.push(u.slice(o + 4, o + 4 + k));
    o += 4 + k;
  }
  d.blobs = blobs;
  if (!d.stub && (!Array.isArray(d.p) || !Array.isArray(d.i) || !Array.isArray(d.r))) throw new Error("independencia: bloque dañado");
  return d;
}

const modules = new WeakMap<Sim, Independencia>();

export function independenciaOf(sim: Sim): Independencia | undefined {
  return modules.get(sim);
}

/** Lo que la 9a pregunta de una ciudad (contrato: "hijaComoBando" de la tabla de tramos). */
export function hijaComoBando(sim: Sim, ciudad: number): BandoId {
  return independenciaOf(sim)?.bando(ciudad) ?? { k: "colonia", ciudad };
}

/**
 * Instala la independencia de las hijas (al final de registerSystems: después de las ciudades, el mundo, el comercio,
 * la 9a y la campaña). Sin pueblo no hace nada. Envuelve el enlace de la campaña para que la guerra civil se vea
 * como una guerra con el bando "hija" y sus choques lleguen aquí (no a la 9a).
 */
export function installIndependencia(sim: Sim, st: SystemsState): Independencia | null {
  const blob = sim.restoreBlobs?.[INDEPENDENCIA_BLOB];
  if (blob) delete sim.restoreBlobs![INDEPENDENCIA_BLOB];
  const m = ciudadesOf(sim);
  if (!m) return null;
  // Aquí y no al cargar el módulo: ciudades/index.ts y este se importan en ciclo (por systems/index.ts).
  BLOQUES_DEL_PUEBLO.add(INDEPENDENCIA_BLOB);
  const mod = new Independencia(sim, st);
  if (blob) {
    const d = parseIndependenciaBlob(blob);
    if (d && !d.stub) {
      mod.restore(d);
      mod.registrar();
    }
  }
  modules.set(sim, mod);
  registrarHijas(sim, {
    civiles: () => mod.procs.filter((p) => p.fase === "civil" || p.fase === "que").map((p) => ({ ciudad: p.c, nombre: m.entry(p.c)?.nombre ?? "", guerra: p.g, desde: p.desde })),
    parientesEnBandos: (c) => mod.parientesEnBandos(c),
    hijaDeClan: (clan) => mod.idas.find((i) => i.clan === clan)?.ciudad.id ?? -1,
  });
  m.indepHook = { causas: (c) => mod.causasDe(c), fila: (c) => mod.fila(c), vista: (v) => mod.vista(v), noIr: (id) => mod.noIr(id) };
  const cam = campanaOf(sim);
  if (cam) {
    const base = cam.enlace;
    cam.enlace = {
      ...(base ?? {}),
      guerraCon: (b) => (b.k === "hija" ? mod.guerraCon(b.ciudad) : (base?.guerraCon(b) ?? -1)),
      registrarChoque: (guerra, res, de, contra) => {
        if (contra.k === "hija") mod.choque(guerra, res);
        else base?.registrarChoque?.(guerra, res, de, contra);
      },
    };
  }
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") mod.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "independencia", period: DIA, offset: OFFSET, run: () => mod.run() });
  return mod;
}
