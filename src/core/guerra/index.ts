/**
 * Fase 9a, "Relaciones: ganas, enviado, guerra y paz" (docs/diseno.md, "Fase 9: guerra y diplomacia", reglas 1 a 6, 9
 * y 15; contrato en `api.ts`; decisión "Fase 9a: ganas, enviado, guerra y paz" en docs/decisiones.md).
 *
 *  - LAS GANAS DE GUERRA por clan (0..100) van cada día hacia su meta, que suma partes con su frase (`ganas.ts`):
 *    agravios del comercio y de la guerra, sangre, rencor (8c y 8a), codicia de lo que vio, carácter, ocasión y fe
 *    (`FeHook`); restan confianza, dependencia, parientes, prendas, tregua, la fuerza que ven (`DefensaHook`), el peso
 *    de la guerra, otra guerra suya y la paz que se compró. Cuatro tramos: en calma, recelo (una línea en Pendientes),
 *    afilan hachas (carta de aviso con las tres causas y lo que la bajaría) y guerra a la puerta (el enviado).
 *  - EL ENVIADO llega con la razón (la parte razonable que más pesa: un agravio o una codicia que se lea) y lo que
 *    quiere: Dar / Ofrecer otra cosa / No. Con "No", o sin respuesta, el clan declara la guerra. Solo en caótico el clan
 *    mudo viene sin enviado. La hueste de la guerra (la de la 8c, `Exterior.lanzarHueste`) sale de modo que el primer
 *    golpe llegue al menos `avisoDias` (15, 10 o 6) después de "afilan hachas".
 *  - "NO DARLES NADA" (8c) llama al choque: la defensa de 9b si está (`registrarDefensa`), y si no, el choque por
 *    defecto (`choqueSinDefensa`: se cierran como pueden y se llevan lo de afuera, sin sangre, lo de la 8c).
 *  - LA GUERRA tiene razón, objetivo, peso de cada lado (días, choques, comercio cortado) y sus hechos; corta el trato
 *    (la confianza baja de −30: no vienen sus caravanas). Termina siempre por términos (`paz.ts`: tregua, devolver,
 *    pagar, tributo, prenda, juramento, vasallaje desde el Hierro) o en paz blanca cuando los dos pesos pasan el umbral.
 *  - LA PAZ QUE SE COMPRA (orden `{type:"guerra", act:"comprar"}`), las prendas de paz (personas que van a vivir con el
 *    otro pueblo por unos años; la gente no se vende) y el matrimonio entre linajes (carta). Lo que queda: la sangre
 *    se gasta un punto por año, los rencores quedan en la 8c y todo en la crónica.
 *
 * Determinismo: azar solo de `sim.stream("guerra")`, pedido únicamente cuando hace falta; clanes en orden de id;
 * enteros. Bloque "guerra" (JSON, FORMAT 1) en el guardado y en stateHash; una partida vieja sin bloque empieza en paz
 * con las ganas en su meta (como mucho "en calma"). Costo: un sistema por día, unas sumas por clan y una pasada por los
 * colonos para los parientes (medido en guerra.test.ts).
 */
import type { Sim, Command } from "../sim";
import { Activity, Tier } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { worldOf, type WorldModule } from "../world";
import { comercioOf, SOCIAL } from "../comercio";
import { exteriorOf, ASALTO_COMIDA, type Exterior, type Hueste } from "../exterior";
import { ASALTO } from "../../content/sequia";
import { Clase, type Causa } from "../../content/exterior";
import { eventsOf } from "../events";
import { addMoodThought } from "../events/effects";
import { erasOf } from "../eras";
import { ciudadesOf } from "../ciudades";
import { People, RelKind } from "../people";
import { ADULT_AGE } from "../people/life";
import { V } from "../people/data";
import { releaseJob } from "../systems/jobs";
import type { SystemsState } from "../systems/state";
import { Cat, CATS, NUM_CATS, LE_FALTA } from "../../content/comercio";
import { GUERRA_POR_DIFICULTAD, type Dificultad, type GuerraDificultad } from "../../content/dificultad";
import {
  GUERRA_BLOB,
  FLUJO_GUERRA,
  ganchosDe,
  ganasFe,
  perjurio,
  defensaDe,
  tramoDeGanas,
  partesRaras,
  type BandoId,
  type Clausula,
  type ChoqueResultado,
  type ChoqueEntrada,
  type Guerra,
  type GuerraView,
  type Objetivo,
  type Razon,
  type TramoGanas,
} from "./api";
import { partesDe, metaDe, paso, tramoAnunciado, tresMayores, razonDe, razonDeHambre, bajaria, vistaDe, type EntornoClan, type Parte } from "./ganas";
import { armarTerminos, lineas, quienGana, rindeCompra, pesoDeChoque, caidos, PESO, ERA_MATRIMONIO, CONFIANZA_MATRIMONIO, PRENDA_ANIOS } from "./paz";
import {
  GANAS,
  PARTE,
  RECELO,
  AFILAN,
  ENVIADO,
  DECLARA,
  OBJETIVO_TEXTO,
  PAZ,
  COMPRA,
  PRENDA,
  MATRIMONIO,
  TRIBUTO,
  CANSANCIO,
  CHOQUE,
  bienesTexto,
} from "../../content/guerra";

export { GUERRA_BLOB } from "./api";
const FORMAT = 1;
const PERIOD = TICKS_PER_DAY;
/** Corre a otra hora que el mundo exterior (593), el mundo (613) y las caravanas (611). */
const OFFSET = TICKS_PER_DAY - 601;
const DIA = TICKS_PER_DAY;

const idiv = (a: number, b: number) => Math.trunc(a / b);
const corto = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);
const anioDe = (t: number) => Math.floor(t / TICKS_PER_YEAR) + 1;

/** Lo que pide un enviado. */
export type Pide =
  | { k: "pagar"; piedra: number; mineral: number }
  | { k: "tributo"; piedra: number; mineral: number; anios: number }
  | { k: "prenda" }
  | { k: "sangre" }
  /** Sequías, parte 4: la guerra que encendió el hambre pide comida. */
  | { k: "comida"; comida: number };

/** Por clan: las ganas y por dónde va la escalada. */
export interface Escalada {
  c: number;
  g: number;
  /** Tramo anunciado (con histéresis). */
  tr: TramoGanas;
  /** Tick de "afilan hachas" de esta escalada (−1 si no). */
  af: number;
  /** Tick de la última carta de recelo. */
  re: number;
  /** Carta de "afilan hachas" abierta (−1). */
  card: number;
  /** Lo que resta todavía la paz que se compró. */
  compra: number;
  /** Tick del último enviado (no vuelve antes de una estación). */
  env: number;
  /** Cartas con decisión y cartas que pausaron en esta escalada (pasan a la guerra; prueba 6). */
  dec: number;
  pau: number;
}

export interface Enviado {
  c: number;
  llega: number;
  card: number;
  razon: Razon;
  pide: Pide;
}

/** Una guerra con lo que 9a lleva aparte del contrato. Lado 0 = atacante, 1 = defensor (como `Guerra.peso`). */
export interface GuerraEst extends Guerra {
  c: number;
  choques: number;
  /** Choques que ganó cada lado (0 = nosotros, 1 = ellos). */
  gan: [number, number];
  /** Centésimos del peso por días (lado 0 y 1 del contrato). */
  pc: [number, number];
  /** Lo que se llevaron de lo nuestro (piedra, mineral). */
  saq: [number, number];
  /** Muertos de cada lado (0 = nosotros, 1 = ellos). */
  muertos: [number, number];
  /** Carta de paz abierta y sus términos; tick de la última oferta; variante pedida. */
  paz: number;
  pazT: number;
  vari: 0 | 1;
  prop: Clausula[];
  /** Tick en que se lanzó la última hueste (−1 ninguna) y el de "afilan hachas" que la precedió. */
  hueste: number;
  af: number;
  sinEnviado: boolean;
  dec: number;
  pau: number;
}

export interface Tregua {
  c: number;
  hasta: number;
  /** Dios ante quien se juró (−1 sin juramento). */
  dios: number;
}

export interface Tributo {
  /** 0: pagamos nosotros; 1: nos pagan. */
  de: 0 | 1;
  c: number;
  piedra: number;
  mineral: number;
  hasta: number;
}

export interface Prenda {
  persona: number;
  c: number;
  hasta: number;
  nuestra: boolean;
  desde: number;
  /** Asalto a cabos: 1 si es uno de los nuestros que quedó atrás, herido, en un asalto perdido (no una prenda de paz). */
  k?: 1;
}

/** Agravio o sangre que guarda un clan contra nosotros por la guerra (lo del comercio queda en el comercio). */
export interface AgravioG {
  c: number;
  k: "agravio" | "sangre";
  p: number;
  x: string;
  t: number;
}

export interface Boda {
  c: number;
  /** Nuestra persona y la suya (−1 hasta que llega). */
  a: number;
  b: number;
  t: number;
  /** Carta abierta (−1). */
  card: number;
}

/** El choque por defecto, sin la defensa de 9b: nadie sale, se llevan lo de afuera (la salida de la 8c), sin sangre. */
export function choqueSinDefensa(ex: Exterior, q: Hueste): { res: ChoqueResultado; linea: string } {
  const r = ex.saquear(q);
  return {
    linea: r.line,
    res: {
      golpes: [],
      cede: "nosotros",
      lances: 0,
      botin: { bienes: { ...(r.piedra > 0 ? { piedra: r.piedra } : {}), ...(r.mineral > 0 ? { mineral: r.mineral } : {}), ...(r.comida > 0 ? { comida: r.comida } : {}) }, cautivos: [] },
      aguante: [0, 0],
      puerta: 0,
      causas: [CHOQUE.sinDefensa],
    },
  };
}

export class Relaciones {
  dif: Dificultad;
  gd: GuerraDificultad;
  sig = 1;
  esc: Escalada[] = [];
  enviados: Enviado[] = [];
  guerras: GuerraEst[] = [];
  treguas: Tregua[] = [];
  tributos: Tributo[] = [];
  prendas: Prenda[] = [];
  agravios: AgravioG[] = [];
  bodas: Boda[] = [];
  /** Cartas de la guerra mostradas (para las pruebas y el registro). */
  cartas = 0;
  version = 0;
  /** Las partes de hoy por clan (no se guardan: se rearman en `run` o, al leer, sin tocar nada). */
  private partes = new Map<number, Parte[]>();
  /** `version` con que se armaron (si cambió algo después, se rearman al leer). */
  private partesV = -1;
  /** Pruebas: se llama al declarar con la razón y las partes de ese día (prueba 1). No se guarda. */
  alDeclarar: ((g: GuerraEst, partes: Parte[]) => void) | null = null;

  constructor(
    readonly sim: Sim,
    readonly w: WorldModule,
    readonly ex: Exterior,
    readonly st: SystemsState | null,
  ) {
    this.dif = ex.dif;
    this.gd = GUERRA_POR_DIFICULTAD[this.dif.id];
  }

  private get rng() {
    return this.sim.stream(FLUJO_GUERRA);
  }

  nombre(c: number): string {
    return this.w.world.clans[c]?.name ?? "?";
  }

  private vivo(c: number): boolean {
    return !this.w.gone[c] && this.w.total(c) > 0;
  }

  private nos(): BandoId {
    return { k: "colonia", ciudad: ciudadesOf(this.sim)?.actual ?? 0 };
  }

  private escDe(c: number): Escalada {
    let e = this.esc.find((x) => x.c === c);
    if (!e) {
      e = { c, g: 0, tr: "calma", af: -1, re: -1e9, card: -1, compra: 0, env: -1e9, dec: 0, pau: 0 };
      this.esc.push(e);
      this.esc.sort((a, b) => a.c - b.c);
    }
    return e;
  }

  // ------------------------------------------------------------------ lo que da a los demás (guerraOf)

  /** Las ganas de guerra de un clan contra nosotros (0..100). */
  ganas(c: number): number {
    return this.esc.find((x) => x.c === c)?.g ?? 0;
  }

  /** La guerra abierta con un clan, o null. */
  guerraCon(c: number): GuerraEst | null {
    return this.guerras.find((g) => g.c === c && g.hasta < 0) ?? null;
  }

  enGuerra(c: number): boolean {
    return !!this.guerraCon(c);
  }

  enTregua(c: number): Tregua | null {
    return this.treguas.find((t) => t.c === c && t.hasta > this.sim.tick) ?? null;
  }

  /** Abre una guerra (la declaran ellos contra nosotros, o la colonia contra un clan si `nosotrosAtacamos`). */
  abrir(c: number, razon: Razon, objetivo: Objetivo, nosotrosAtacamos = false, sinEnviado = false): GuerraEst {
    const sim = this.sim;
    const ellos: BandoId = { k: "clan", clan: c };
    const e = this.escDe(c);
    const g: GuerraEst = {
      id: this.sig++,
      atacante: nosotrosAtacamos ? this.nos() : ellos,
      defensor: nosotrosAtacamos ? ellos : this.nos(),
      aliados: [[], []],
      razon,
      objetivo,
      desde: sim.tick,
      hasta: -1,
      peso: [0, 0],
      terminos: [],
      c,
      choques: 0,
      gan: [0, 0],
      pc: [0, 0],
      saq: [0, 0],
      muertos: [0, 0],
      paz: -1,
      pazT: sim.tick,
      vari: 0,
      prop: [],
      hueste: -1,
      af: e.af >= 0 ? e.af : sim.tick,
      sinEnviado,
      dec: e.dec,
      pau: e.pau,
    };
    e.dec = 0;
    e.pau = 0;
    this.guerras.push(g);
    this.cortar(c);
    this.version++;
    return g;
  }

  /** Cierra una guerra con sus términos ([] = paz blanca). */
  cerrar(id: number, terminos: Clausula[]): void {
    const g = this.guerras.find((x) => x.id === id && x.hasta < 0);
    if (!g) return;
    const sim = this.sim;
    g.hasta = sim.tick;
    g.terminos = terminos;
    if (g.paz >= 0) this.quitarCarta(g.paz);
    g.paz = -1;
    for (const t of terminos) this.aplicar(g, t);
    // La paz blanca también deja un año de tregua (que nadie vuelva al día siguiente).
    if (!terminos.some((t) => t.k === "tregua")) this.treguas.push({ c: g.c, hasta: sim.tick + TICKS_PER_YEAR, dios: -1 });
    this.w.relate(g.c, 10);
    // Lo que queda: los rencores de los dos lados (la 8c los guarda y los gasta lento).
    const y = anioDe(g.desde);
    if (g.muertos[1] > 0) this.ex.anotar(g.c, -1, 20 + 10 * g.muertos[1], PARTE.sangre(y, g.muertos[1]).replace(/^Por /, "por "));
    if (g.muertos[0] > 0) this.ex.anotar(-1, g.c, 20 + 10 * g.muertos[0], PARTE.sangre(y, g.muertos[0]).replace(/^Por sus /, "por nuestros "));
    const c = this.nombre(g.c);
    const l = terminos.length ? lineas(terminos) : "";
    const linea = l ? PAZ.hecha(c, l) : PAZ.blanca(c);
    sim.say(linea);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "guerra:paz", x: l ? PAZ.cronica(c, l) : PAZ.cronicaBlanca(c) });
    const e = this.escDe(g.c);
    e.af = -1;
    e.env = sim.tick;
    this.version++;
  }

  /**
   * Un choque terminó (lo llama 9b o 9d, o el choque por defecto). `guerra`: el id (o la entrada del choque); sin él, la
   * guerra abierta más reciente. Suma el peso de cada lado, los caídos, lo saqueado, la sangre y su hecho en la crónica.
   */
  registrarChoque(res: ChoqueResultado, guerra?: number | ChoqueEntrada): void {
    const id = typeof guerra === "number" ? guerra : guerra?.guerra;
    const abiertas = this.guerras.filter((x) => x.hasta < 0);
    const g = (id !== undefined ? abiertas.find((x) => x.id === id) : null) ?? abiertas[abiertas.length - 1];
    if (!g) return;
    const sim = this.sim;
    const nos = this.ladoNos(g);
    g.choques++;
    const dp = pesoDeChoque(res);
    g.peso[nos] = this.tope(g.peso[nos] + dp[0]);
    g.peso[1 - nos] = this.tope(g.peso[1 - nos] + dp[1]);
    if (res.cede === "ellos") g.gan[0]++;
    else if (res.cede === "nosotros") g.gan[1]++;
    const { muertos } = caidos(res);
    g.muertos[0] += muertos[0];
    g.muertos[1] += muertos[1];
    const b = res.botin.bienes;
    if (res.cede === "nosotros") {
      g.saq[0] += b.piedra ?? 0;
      g.saq[1] += b.mineral ?? 0;
    }
    if (muertos[1] > 0) this.sumarSangre(g.c, 15 * muertos[1], PARTE.sangre(anioDe(sim.tick), g.muertos[1]));
    if (muertos[0] > 0) this.ex.anotar(-1, g.c, 15 * muertos[0], PARTE.sangre(anioDe(sim.tick), muertos[0]).replace(/^Por sus /, "por nuestros "));
    const quien = res.cede === "ellos" ? CHOQUE.ceden : res.cede === "nosotros" ? CHOQUE.cedemos : CHOQUE.nadie;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "guerra:choque", x: CHOQUE.cronica(this.nombre(g.c), quien, muertos[0], muertos[1]) });
    // Después de un choque, los dos piensan en la paz: la oferta puede salir mañana.
    g.pazT = Math.min(g.pazT, sim.tick - TICKS_PER_SEASON + DIA);
    this.version++;
  }

  private ladoNos(g: GuerraEst): 0 | 1 {
    return g.atacante.k === "clan" ? 1 : 0;
  }

  private tope(v: number): number {
    return Math.max(0, Math.min(PESO.max, v));
  }

  private sumarSangre(c: number, p: number, x: string): void {
    const a = this.agravios.find((q) => q.c === c && q.k === "sangre");
    if (a) {
      a.p = Math.min(100, a.p + p);
      a.x = x;
      a.t = this.sim.tick;
    } else this.agravios.push({ c, k: "sangre", p: Math.min(100, p), x, t: this.sim.tick });
  }

  /** Agravio de guerra (enviado dañado, tregua rota, prenda dañada, ofensa, tributo impago). */
  agraviar(c: number, p: number, x: string): void {
    this.agravios.push({ c, k: "agravio", p, x, t: this.sim.tick });
    this.version++;
  }

  // ------------------------------------------------------------------ el entorno de un clan (lo que pesa hoy)

  /** Personas vivas de la colonia por apellido de clan (los parientes: migrantes y prendas suyas). */
  private parientesPorClan(): Map<string, number> {
    const out = new Map<string, number>();
    const a = this.sim.agents;
    for (let i = 0; i < a.count; i++) {
      if (a.activity[i] === Activity.Dead || a.tier[i] !== Tier.Detailed) continue;
      const full = this.sim.names[a.nameId[i]] ?? "";
      const sp = full.lastIndexOf(" ");
      if (sp < 0) continue;
      const s = full.slice(sp + 1);
      out.set(s, (out.get(s) ?? 0) + 1);
    }
    return out;
  }

  /** Arma el entorno del clan con el estado de hoy (no cambia nada: lo usan `run`, la vista y las pruebas). */
  entorno(c: number, riqueza: number, parientes: Map<string, number>): EntornoClan {
    const sim = this.sim;
    const w = this.w;
    const cl = w.world.clans[c];
    const co = comercioOf(sim);
    const ag = co?.agravioPide(c) ?? null;
    let agrT = -1;
    if (co && ag) for (const a of co.agr[c]) if (agravioMayor(co.agr[c]) === a) agrT = a.t;
    const sangre = this.agravios.find((a) => a.c === c && a.k === "sangre") ?? null;
    // Dependencia: lotes que les dimos y todavía usan (el hartazgo de la 7c), y el bien que más.
    let dep = 0;
    let depCat = -1;
    let depMax = 0;
    if (co)
      for (let k = 0; k < NUM_CATS; k++) {
        const h = co.hz[c * NUM_CATS + k];
        dep += h;
        if (h > depMax) (depMax = h), (depCat = k);
      }
    // Lo que les falta y tenemos de sobra (piedra o mineral, que es lo que una hueste puede llevar).
    const bioma = w.world.biome[cl.y * w.world.w + cl.x];
    let leFalta: string | null = null;
    for (const [cat] of LE_FALTA[bioma] ?? []) {
      if (cat === Cat.Piedra && sim.stock.stone >= 300) leFalta = CATS[cat].nombre;
      if (cat === Cat.Mena && sim.stock.ore >= 60) leFalta = CATS[cat].nombre;
    }
    // Ciudades vecinas, parte 2: el hacinamiento con la capacidad de hoy (era y tierra cansada de `vecinos/`), no la base.
    const crowd = idiv(w.total(c) * 100, Math.max(1, w.capacidad(c)));
    const otra = this.guerras.find((g) => g.hasta < 0 && g.c !== c);
    const ajena = this.ex.hechos.find((h) => h.k === Clase.Guerra && h.fin < 0 && (h.a === c || h.b === c));
    const tr = this.enTregua(c);
    const gu = this.guerraCon(c);
    const fe = ganasFe(ganchosDe(sim), c);
    const fz = defensaDe(sim)?.fuerzaVista() ?? null;
    const camp = ganchosDe(sim).campana?.enCamino() ?? [];
    const contacto = w.trades[c] > 0 || w.migrants[c] > 0 || (co?.reg[c] ?? 0) > 0;
    const e = this.esc.find((x) => x.c === c);
    return {
      nombre: cl.name,
      agravio: ag ? { p: ag.p, x: ag.x, y: ag.y, t: agrT } : null,
      agravioGuerra: this.agravios.filter((a) => a.c === c && a.k === "agravio").map((a) => ({ p: a.p, x: a.x, t: a.t })),
      sangre: sangre ? { p: sangre.p, x: sangre.x, t: sangre.t } : null,
      rencor: this.ex.rencor(c, -1),
      contacto,
      riqueza: contacto ? riqueza : 0,
      leFalta,
      apinado: crowd >= 100,
      belicoso: cl.warlike,
      paz: cl.values[V.paz] ?? 0,
      ansiaRiqueza: cl.values[V.riqueza] ?? 0,
      hambre: sim.agents.alive > 0 && sim.stock.food < sim.agents.alive * 2,
      otraGuerra: otra ? this.nombre(otra.c) : null,
      marchan: camp.length > 0,
      fe,
      confianza: w.relation[c],
      dependencia: { n: dep, que: depCat >= 0 ? (CATS[depCat]?.nombre ?? "") : "" },
      parientes: (parientes.get(cl.name) ?? 0) + this.bodas.filter((b) => b.c === c && b.b >= 0).length,
      prendas: this.prendas.filter((p) => p.c === c).length,
      tregua: tr ? anioDe(tr.hasta) : 0,
      fuerzaVista: fz,
      peso: gu ? gu.peso[1 - this.ladoNos(gu)] : 0,
      ajena: ajena ? this.nombre(ajena.a === c ? ajena.b : ajena.a) : null,
      compra: e?.compra ?? 0,
      raras: partesRaras(sim, c),
      // Sequías, parte 4: el hambre de ellos (sin sequía, null y no suma nada).
      hambreSuya: this.ex.sequiaHook?.hambreDe?.(c) ?? null,
    };
  }

  /** Las partes de hoy de un clan (las del último día, o rearmadas sin tocar nada). */
  partesDe(c: number, par?: Map<string, number>): Parte[] {
    const p = this.partesV === this.version ? this.partes.get(c) : undefined;
    if (p) return p;
    const r = eventsOf(this.sim)?.ctx.metrics.get("riqueza") ?? 0;
    return partesDe(this.entorno(c, r, par ?? this.parientesPorClan()), this.gd);
  }

  /** Prueba 1: ¿la razón dicha es una de las partes del estado de hoy, con su frase? */
  razonVerdadera(c: number, r: Razon): boolean {
    const r2 = eventsOf(this.sim)?.ctx.metrics.get("riqueza") ?? 0;
    const partes = partesDe(this.entorno(c, r2, this.parientesPorClan()), this.gd);
    return partes.some((p) => p.frase === r.frase && p.p >= GANAS.razonMin);
  }

  /** ¿Llega a nosotros? (más lejos no pasa de recelo). */
  private alcanza(c: number): boolean {
    return this.w.distance(this.w.world.clans[c]) <= GANAS.alcance;
  }

  // ------------------------------------------------------------------ el día

  run(): void {
    const sim = this.sim;
    const now = sim.tick;
    const dia = Math.floor(now / DIA);
    const ev = eventsOf(sim);
    if (ev) ev.ctx.metrics.refresh();
    const riqueza = ev?.ctx.metrics.get("riqueza") ?? 0;
    const par = this.parientesPorClan();
    this.partes.clear();
    let cambio = false;
    for (const cl of this.w.world.clans) {
      const c = cl.id;
      if (!this.vivo(c)) continue;
      const partes = partesDe(this.entorno(c, riqueza, par), this.gd);
      this.partes.set(c, partes);
      let meta = metaDe(partes);
      const razon = razonDe(partes, now);
      // Sin razón que se lea no hay enviado (tope bajo la puerta); fuera de alcance, no pasan del recelo.
      if (!this.alcanza(c)) meta = Math.min(meta, 54);
      else if (!razon) meta = Math.min(meta, 74);
      const e = this.escDe(c);
      const g0 = e.g;
      e.g = paso(e.g, meta, this.gd, dia);
      if (e.g !== g0) cambio = true;
      if (this.enGuerra(c)) continue;
      this.escalar(e, partes, razon);
    }
    // La compra de paz se olvida despacio (un punto cada cuatro días).
    if (dia % 4 === 0) for (const e of this.esc) if (e.compra > 0) e.compra--;
    this.enviadosDelDia();
    this.guerrasDelDia();
    this.lazosDelDia();
    if (now % TICKS_PER_SEASON < DIA) this.estacion();
    if (cambio) this.version++;
    this.partesV = this.version;
  }

  /** Las cartas de la escalada según el tramo nuevo (regla 1). */
  private escalar(e: Escalada, partes: Parte[], razon: Razon | null): void {
    const sim = this.sim;
    const now = sim.tick;
    const antes = e.tr;
    const tr = tramoAnunciado(antes, e.g);
    e.tr = tr;
    const c = e.c;
    const nombre = this.nombre(c);
    const tres = tresMayores(partes);
    const tresTxt = tres.map((p) => p.frase).join("; ");
    if (tr === "calma" && e.g < 25) e.af = -1;
    const sube = (t: TramoGanas) => ORDEN.indexOf(tr) >= ORDEN.indexOf(t) && ORDEN.indexOf(antes) < ORDEN.indexOf(t);
    if (sube("recelo") && tr === "recelo" && now - e.re >= this.gd.receloCada * DIA) {
      e.re = now;
      this.carta({
        title: corto(RECELO.titulo(nombre), 32),
        text: corto(RECELO.texto(nombre, tres[0]?.frase ?? "", e.g), 230),
        options: [],
        gravity: "neutra",
        cause: corto(RECELO.causa(tresTxt), 120),
        porque: tres.map((p) => `${p.frase} (+${p.p})`),
        source: "guerra:recelo",
      }, e);
    }
    if ((tr === "afilan" || tr === "puerta") && e.af < 0) {
      e.af = now;
      const reg = this.regaloPara(c, e.g, partes);
      const a = Math.max(0, e.g - reg.baja);
      e.card = this.carta({
        title: corto(AFILAN.titulo(nombre), 32),
        text: corto(AFILAN.texto(nombre, e.g, tresTxt, bajaria(partes)), 230),
        options: reg.baja > 0 ? [AFILAN.regalo(e.g, a), AFILAN.esperar] : [AFILAN.esperar],
        gravity: "amenaza",
        cause: corto(RECELO.causa(tresTxt), 120),
        porque: tres.map((p) => `${p.frase} (+${p.p})`),
        source: "guerra:afilan",
        auto: reg.baja > 0 ? 1 : 0,
      }, e, true);
      sim.cronica?.record({ t: now, k: HechoTipo.Otro, i: 2, s: "guerra:afilan", x: AFILAN.cronica(nombre, tresTxt) });
      return; // el enviado, si toca, otro día: primero se avisa
    }
    if (tr !== "puerta" || !razon) return;
    if (this.enTregua(c) || this.enviados.some((x) => x.c === c) || now - e.env < TICKS_PER_SEASON) return;
    if (this.gd.mudoSinEnviado && comercioOf(sim)?.esMudo(c)) {
      e.env = now;
      this.declarar(c, razon, true, partes);
      return;
    }
    e.env = now;
    this.enviados.push({ c, llega: now + (1 + this.rng.int(2)) * DIA, card: -1, razon, pide: this.pideDe(c, razon) });
    this.version++;
  }

  /** Lo que pide el enviado según la razón (regla 2). */
  private pideDe(c: number, r: Razon): Pide {
    const n = Math.max(4, Math.min(40, idiv(this.w.pop[c * 3 + 1] * 12, 100)));
    if (r.k === "venganza") return { k: "sangre" };
    if (razonDeHambre(r)) return { k: "comida", comida: n * ASALTO_COMIDA };
    if (r.k === "codicia") return { k: "tributo", piedra: n * 2, mineral: n, anios: 1 };
    if (r.k === "rencor" && this.prendaPosible() >= 0) return { k: "prenda" };
    return { k: "pagar", piedra: n * 3 + r.peso * 2, mineral: n + r.peso };
  }

  private pideTexto(p: Pide): string {
    if (p.k === "pagar") return ENVIADO.pidePagar(bienesTexto(p.piedra, p.mineral));
    if (p.k === "tributo") return ENVIADO.pideTributo(bienesTexto(p.piedra, p.mineral), p.anios);
    if (p.k === "prenda") return ENVIADO.pidePrenda;
    if (p.k === "comida") return ENVIADO.pidePagar(ASALTO.pideEnviado(p.comida));
    return ENVIADO.pideSangre;
  }

  /** Un regalo que bajaría las ganas por debajo de "afilan hachas" (o lo que alcance): piedra y mineral. */
  private regaloPara(c: number, g: number, partes: Parte[]): { piedra: number; mineral: number; baja: number } {
    const st = this.sim.stock;
    const sangre = partes.some((p) => p.k === "sangre" && p === tresMayores(partes)[0]);
    const agr = partes.filter((p) => p.k === "agravio").reduce((s, p) => s + p.p, 0);
    const piedra = Math.min(Math.floor(st.stone) >> 2, 240);
    const mineral = Math.min(Math.floor(st.ore) >> 2, 60);
    void c;
    const baja = Math.min(g, rindeCompra(piedra, mineral, agr, sangre));
    return { piedra, mineral, baja };
  }

  /** Muestra una carta de la guerra y cuenta decisiones y pausas (prueba 6). */
  private carta(card: Parameters<Sim["addCard"]>[0], cuenta: { dec: number; pau: number }, pausa = card.gravity === "amenaza"): number {
    this.cartas++;
    if (card.options.length) cuenta.dec++;
    if (pausa) cuenta.pau++;
    const ev = eventsOf(this.sim);
    if (ev && pausa) {
      ev.ctx.st.lastPause = this.sim.tick;
      ev.ctx.st.lastThreat = this.sim.tick;
    }
    this.version++;
    return this.sim.addCard(card);
  }

  private quitarCarta(id: number): void {
    const i = this.sim.cards.findIndex((k) => k.id === id);
    if (i >= 0) this.sim.cards.splice(i, 1);
  }

  private enviadosDelDia(): void {
    const sim = this.sim;
    const now = sim.tick;
    for (const v of this.enviados.slice()) {
      if (v.card < 0 && now >= v.llega) {
        const c = this.nombre(v.c);
        const e = this.escDe(v.c);
        const opt0 = v.pide.k === "sangre" ? ENVIADO.darPrenda : ENVIADO.dar;
        v.card = this.carta({
          title: corto(ENVIADO.titulo(c), 32),
          text: corto(ENVIADO.texto(c, v.razon.frase, this.pideTexto(v.pide)), 230),
          options: [opt0, ENVIADO.otra, ENVIADO.no],
          gravity: "amenaza",
          cause: corto(ENVIADO.causa(v.razon.frase, e.g), 120),
          porque: tresMayores(this.partesDe(v.c)).map((p) => `${p.frase} (+${p.p})`),
          source: "guerra:enviado",
          auto: 2,
        }, e);
        sim.say(ENVIADO.llega(c));
        sim.cronica?.record({ t: now, k: HechoTipo.Otro, i: 2, s: "guerra:enviado", x: ENVIADO.cronica(c, v.razon.frase) });
        continue;
      }
      // La carta se perdió (tope de cartas): sin respuesta en los días que espera, declaran.
      if (v.card >= 0 && now - v.llega >= this.gd.esperaEnviado * DIA && !sim.cards.some((k) => k.id === v.card)) this.responderEnviado(v, 2);
    }
  }

  private responderEnviado(v: Enviado, option: number): void {
    const sim = this.sim;
    this.enviados = this.enviados.filter((x) => x !== v);
    const c = this.nombre(v.c);
    const e = this.escDe(v.c);
    const st = sim.stock;
    this.version++;
    if (option === 0) {
      const p = v.pide;
      if (p.k === "comida") {
        // Sequías, parte 4: les damos la comida que piden (o la que hay, que pesa como "otra cosa").
        if (st.food >= p.comida) {
          st.food -= p.comida;
          this.repara(v.c, e, 40);
          sim.say(ENVIADO.dado(c));
          this.ex.sequiaHook?.asaltoHecho?.(v.c, "dado");
          return;
        }
        const dc = Math.max(0, Math.floor(st.food));
        st.food -= dc;
        sim.say(ENVIADO.noAlcanza(c));
        return this.probarOtra(v, e, idiv(dc * 100, Math.max(1, p.comida)));
      }
      if (p.k === "pagar" || p.k === "tributo") {
        const tp = p.k === "tributo" ? p.piedra : p.piedra;
        const tm = p.mineral;
        if (st.stone >= tp && st.ore >= tm) {
          if (p.k === "pagar") {
            st.stone -= tp;
            st.ore -= tm;
          } else this.tributos.push({ de: 0, c: v.c, piedra: p.piedra, mineral: p.mineral, hasta: sim.tick + p.anios * TICKS_PER_YEAR });
          this.repara(v.c, e, 40);
          sim.say(ENVIADO.dado(c));
          sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "guerra:enviado_dado", x: ENVIADO.dado(c) });
          return;
        }
        // No alcanza: se da lo que hay y pesa como "otra cosa".
        const dp = Math.min(Math.floor(st.stone), tp);
        const dm = Math.min(Math.floor(st.ore), tm);
        st.stone -= dp;
        st.ore -= dm;
        sim.say(ENVIADO.noAlcanza(c));
        return this.probarOtra(v, e, idiv((dp + 2 * dm) * 100, Math.max(1, tp + 2 * tm)));
      }
      // Prenda (o sangre: la prenda es lo único que se puede dar).
      const persona = this.prendaPosible();
      if (persona >= 0) {
        this.enviarPrenda(persona, v.c, PRENDA_ANIOS);
        this.repara(v.c, e, p.k === "sangre" ? 25 : 35);
        sim.say(ENVIADO.dado(c));
        return;
      }
      sim.say(PRENDA.sinJoven);
      this.declarar(v.c, v.razon, false);
      return;
    }
    if (option === 1) {
      // La voz del trato ofrece un regalo de la mitad de lo que pedían.
      const reg = this.regaloPara(v.c, e.g, this.partesDe(v.c));
      st.stone -= reg.piedra >> 1;
      st.ore -= reg.mineral >> 1;
      return this.probarOtra(v, e, 50);
    }
    this.declarar(v.c, v.razon, false);
  }

  /** "Ofrecer otra cosa": puede bastar o puede ofender (voz del trato, lo ofrecido y si es sangre). */
  private probarOtra(v: Enviado, e: Escalada, pct: number): void {
    const sim = this.sim;
    const c = this.nombre(v.c);
    const voz = comercioOf(sim)?.voz() ?? null;
    const nivel = voz?.nivel ?? 0;
    const chance = Math.max(5, Math.min(90, 20 + nivel * 6 + (pct >> 1) - (v.razon.k === "venganza" ? 30 : 0)));
    const quien = voz ? sim.names[voz.person] ?? "La voz del trato" : "La voz del trato";
    if (this.rng.int(100) < chance) {
      this.repara(v.c, e, 25);
      sim.say(ENVIADO.otraBasta(c, quien));
      if (voz) sim.people?.addXp(voz.person, SOCIAL, 40);
      return;
    }
    sim.say(ENVIADO.otraOfende(c, quien));
    this.agraviar(v.c, 10, PARTE.ofensa);
    this.declarar(v.c, v.razon, false);
  }

  /** Lo dado repara: baja las ganas (como paz comprada), sus agravios del comercio y sube la confianza. */
  private repara(c: number, e: Escalada, p: number): void {
    e.compra = Math.min(60, e.compra + p);
    e.g = Math.max(0, e.g - (p >> 1));
    const co = comercioOf(this.sim);
    if (co) {
      for (const a of co.agr[c]) a.p = Math.max(0, a.p - (p >> 2));
      co.agr[c] = co.agr[c].filter((a) => a.p >= 3);
      co.version++;
    }
    this.w.relate(c, 5);
  }

  /** El clan declara la guerra con la razón dicha (regla 2) y su hueste se pone en marcha. */
  declarar(c: number, razon: Razon, sinEnviado: boolean, partes?: Parte[]): GuerraEst {
    const sim = this.sim;
    const objetivo: Objetivo = razonDeHambre(razon) ? "cobrar" : razon.k === "codicia" ? "tomar" : razon.k === "agravio" || razon.k === "fe" ? "cobrar" : "escarmentar";
    const g = this.abrir(c, razon, objetivo, false, sinEnviado);
    const nombre = this.nombre(c);
    this.carta({
      title: corto(DECLARA.titulo(nombre), 32),
      text: corto(sinEnviado ? DECLARA.sinEnviado(nombre, razon.frase) : DECLARA.texto(nombre, razon.frase, OBJETIVO_TEXTO[objetivo]), 230),
      options: [],
      gravity: "mala",
      cause: corto(DECLARA.causa(razon.frase), 120),
      porque: [razon.frase],
      source: "guerra:declara",
    }, g, false);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "guerra:declara", x: DECLARA.cronica(nombre, razon.frase) });
    this.lanzar(g);
    const ps = partes ?? this.partesDe(c);
    // Sequías, parte 4: el hambre de ellos encendió este pleito (una línea en el hilo de la sequía).
    if (ps.some((p) => p.k === "hambre")) this.ex.sequiaHook?.asaltoHecho?.(c, "guerra");
    this.alDeclarar?.(g, ps);
    return g;
  }

  /** La hueste de la guerra: sale para que el primer golpe llegue al menos `avisoDias` después de "afilan hachas". */
  private lanzar(g: GuerraEst): boolean {
    const hambre = razonDeHambre(g.razon);
    const cz: Causa = hambre ? "hambre" : g.razon.k === "agravio" ? "agravio" : g.razon.k === "codicia" ? "codicia" : "rencor";
    const sale = g.sinEnviado ? this.sim.tick : g.af + this.gd.avisoDias * DIA;
    const q = this.ex.lanzarHueste(g.c, cz, g.razon.frase, sale);
    if (!q) return false;
    if (hambre && g.razon.frase === ASALTO.parteNegada) q.neg = 1;
    g.hueste = this.sim.tick;
    return true;
  }

  /** Corta el trato con el clan mientras dura la guerra (sus caravanas no vienen: confianza bajo −30). */
  private cortar(c: number): void {
    if (this.w.relation[c] > -40) this.w.relation[c] = -40;
  }

  private guerrasDelDia(): void {
    const sim = this.sim;
    const now = sim.tick;
    for (const g of this.guerras) {
      if (g.hasta >= 0) continue;
      this.cortar(g.c);
      // El peso de los días (regla 9), × la dificultad; el comercio cortado pesa un poco más al clan que trataba.
      for (const lado of [0, 1] as const) {
        g.pc[lado] += idiv(PESO.diaCentesimos * this.gd.pesoPct, 100) + (lado !== this.ladoNos(g) && this.w.trades[g.c] > 0 ? 20 : 0);
        while (g.pc[lado] >= PESO.centesimosPorPunto) {
          g.pc[lado] -= PESO.centesimosPorPunto;
          g.peso[lado] = this.tope(g.peso[lado] + 1);
        }
      }
      // Paz blanca: ninguno quiere seguir.
      if (g.peso[0] >= PESO.blanca && g.peso[1] >= PESO.blanca) {
        this.cerrar(g.id, []);
        continue;
      }
      // La hueste: la primera en cuanto se pueda; las siguientes, una por estación si el clan no está cansado.
      const enMarcha = this.ex.huestes.some((q) => q.e < 4 && q.c === g.c);
      if (g.hueste < 0) this.lanzar(g);
      else if (!enMarcha && now - g.hueste >= TICKS_PER_SEASON && g.peso[1 - this.ladoNos(g)] < PESO.pidePaz && this.ex.directorDeja()) {
        g.af = now - this.gd.avisoDias * DIA;
        this.lanzar(g);
      }
      // La carta de paz: tras un choque, o con un lado cansado, o al pasar dos estaciones.
      if (g.paz < 0 && now - g.pazT >= TICKS_PER_SEASON && !enMarcha) {
        const cansado = Math.max(g.peso[0], g.peso[1]) >= PESO.pidePaz;
        if (g.choques > 0 || cansado || now - g.desde >= 2 * TICKS_PER_SEASON) this.ofrecerPaz(g);
      }
    }
  }

  /** Los términos de hoy para una guerra (quien va ganando pide más). */
  terminos(g: GuerraEst, variante: 0 | 1): Clausula[] {
    const nos = this.ladoNos(g);
    const gana = quienGana(g.gan[0], g.gan[1], g.peso[nos], g.peso[1 - nos]);
    const n = Math.max(4, Math.min(40, idiv(this.w.pop[g.c * 3 + 1] * 12, 100)));
    const dios = ganchosDe(this.sim).fe.length ? { id: g.c, nombre: this.w.world.clans[g.c].spirit.name } : null;
    return armarTerminos({
      nos: this.nos(),
      ellos: { k: "clan", clan: g.c },
      nombre: this.nombre(g.c),
      gana: gana.lado,
      variante,
      saqueado: { piedra: g.saq[0], mineral: g.saq[1] },
      razon: g.razon.k,
      era: erasOf(this.sim)?.st.era ?? 0,
      dios,
      prendaNuestra: this.prendaPosible(),
      base: { piedra: n * 3, mineral: n },
    });
  }

  private ofrecerPaz(g: GuerraEst): void {
    const sim = this.sim;
    const nos = this.ladoNos(g);
    const gana = quienGana(g.gan[0], g.gan[1], g.peso[nos], g.peso[1 - nos]);
    g.prop = this.terminos(g, g.vari);
    g.pazT = sim.tick;
    const c = this.nombre(g.c);
    const jur = g.prop.find((t) => t.k === "juramento");
    const porque = [gana.frase, PAZ.causa(Math.floor((sim.tick - g.desde) / DIA), g.choques)];
    if (jur && jur.k === "juramento") porque.push(...perjurio(ganchosDe(sim), this.nos(), jur.dios));
    g.paz = this.carta({
      title: corto(PAZ.titulo(c), 32),
      text: corto(PAZ.texto(c, lineas(g.prop), gana.frase), 230),
      options: [PAZ.aceptar, PAZ.otra, PAZ.seguir],
      gravity: "buena",
      cause: corto(`${gana.frase} ${PAZ.causa(Math.floor((sim.tick - g.desde) / DIA), g.choques)}`, 120),
      porque,
      source: "guerra:paz",
      auto: 0,
    }, g, false);
  }

  private responderPaz(g: GuerraEst, option: number): void {
    g.paz = -1;
    this.version++;
    if (option === 0) return this.cerrar(g.id, g.prop);
    if (option === 1) {
      g.vari = g.vari === 0 ? 1 : 0;
      return this.ofrecerPaz(g);
    }
    g.pazT = this.sim.tick;
  }

  /** Aplica una cláusula de los términos. */
  private aplicar(g: GuerraEst, t: Clausula): void {
    const sim = this.sim;
    const st = sim.stock;
    const pagamos = t.de.k === "colonia";
    switch (t.k) {
      case "tregua":
      {
        const jur = g.terminos.find((x) => x.k === "juramento");
        this.treguas.push({ c: g.c, hasta: sim.tick + t.anios * TICKS_PER_YEAR, dios: jur && jur.k === "juramento" ? jur.dios : -1 });
      }
        break;
      case "devolver":
      case "pagar": {
        const p = t.bienes.piedra ?? 0;
        const m = t.bienes.mineral ?? 0;
        if (pagamos) {
          st.stone -= Math.min(Math.floor(st.stone), p);
          st.ore -= Math.min(Math.floor(st.ore), m);
        } else {
          st.stone += p;
          st.ore += m;
        }
        if (t.k === "devolver") g.saq = [0, 0];
        break;
      }
      case "tributo":
        this.tributos.push({ de: pagamos ? 0 : 1, c: g.c, piedra: t.porEstacion.piedra ?? 0, mineral: t.porEstacion.mineral ?? 0, hasta: sim.tick + t.anios * TICKS_PER_YEAR });
        break;
      case "prenda":
        if (pagamos) {
          const p = t.persona >= 0 && this.puedeIr(t.persona) ? t.persona : this.prendaPosible();
          if (p >= 0) this.enviarPrenda(p, g.c, t.anios);
        } else this.recibirPrenda(g.c, t.anios);
        break;
      case "vasallaje": {
        const n = Math.max(2, idiv(this.w.pop[g.c * 3 + 1], 10));
        this.tributos.push({ de: 1, c: g.c, piedra: n * 2, mineral: n, hasta: sim.tick + 10 * TICKS_PER_YEAR });
        break;
      }
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ prendas, bodas y tributos

  /** ¿Esta persona puede ir como prenda? (joven, sin pareja ni hijos chicos, en el mapa). */
  private puedeIr(p: number): boolean {
    const pe = this.sim.people;
    if (!(pe instanceof People)) return false;
    const a = pe.agentOf[p];
    if (a < 0 || pe.dead[p]) return false;
    if (this.sim.agents.tier[a] !== Tier.Detailed || this.sim.agents.activity[a] === Activity.Dead) return false;
    const edad = pe.ageOf(p);
    if (edad < ADULT_AGE || edad > 24) return false;
    if (pe.livingPartner(p) >= 0) return false;
    return !pe.childrenOf(p).some((h) => !pe.dead[h] && pe.ageOf(h) < ADULT_AGE);
  }

  /** El joven que iría como prenda (el más joven que puede), o −1. */
  prendaPosible(): number {
    const pe = this.sim.people;
    if (!(pe instanceof People)) return -1;
    const a = this.sim.agents;
    let best = -1;
    let edad = 99;
    for (let i = 0; i < a.count; i++) {
      if (a.activity[i] === Activity.Dead || a.tier[i] !== Tier.Detailed) continue;
      const p = a.nameId[i];
      if (!this.puedeIr(p)) continue;
      const e = pe.ageOf(p);
      if (e < edad || (e === edad && p < best)) (edad = e), (best = p);
    }
    return best;
  }

  /** Un joven nuestro va a vivir con el clan (sale del mapa; vuelve al terminar el plazo con su lengua y su gusto). */
  enviarPrenda(persona: number, c: number, anios: number): boolean {
    const sim = this.sim;
    const pe = sim.people;
    if (!(pe instanceof People) || !this.puedeIr(persona)) return false;
    const a = pe.agentOf[persona];
    if (this.st) {
      releaseJob(sim, this.st, a);
      this.st.extra.clearPath(a);
    }
    sim.agents.remove(a);
    this.prendas.push({ persona, c, hasta: sim.tick + anios * TICKS_PER_YEAR, nuestra: true, desde: sim.tick });
    const n = sim.names[persona] ?? "Alguien";
    sim.say(PRENDA.va(n, this.nombre(c), anios));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: persona, s: "guerra:prenda", x: PRENDA.cronica(n, this.nombre(c)) });
    this.version++;
    return true;
  }

  /**
   * Asalto a cabos: uno de los nuestros que marchaba quedó atrás, herido, cuando perdimos el asalto (ya está fuera del
   * mapa: marchaba). Vive allá como los de prenda (`nuestrosEn` lo muestra) hasta el plazo, o antes si una marcha lo
   * libera (`cautivos` del enlace de la campaña ya lo cuenta).
   */
  quedaCautivo(persona: number, c: number, anios: number): void {
    const sim = this.sim;
    if (this.prendas.some((p) => p.persona === persona)) return;
    this.prendas.push({ persona, c, hasta: sim.tick + anios * TICKS_PER_YEAR, nuestra: true, desde: sim.tick, k: 1 });
    this.version++;
  }

  /** Un joven del clan viene a vivir con nosotros (con su apellido y su cultura). */
  recibirPrenda(c: number, anios: number): boolean {
    const sim = this.sim;
    const pe = sim.people;
    if (!(pe instanceof People)) return false;
    const spot = sim.freeSpotsNear(sim.map.w >> 1, 1, 0, 1)[0];
    if (spot === undefined) return false;
    const cl = this.w.world.clans[c];
    const a = pe.newcomer(spot, { surname: cl.name, values: cl.values });
    const persona = sim.agents.nameId[a];
    this.prendas.push({ persona, c, hasta: sim.tick + anios * TICKS_PER_YEAR, nuestra: false, desde: sim.tick });
    sim.say(PRENDA.llega(sim.names[persona] ?? "Alguien", cl.name));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Llegada, i: 2, a: persona, s: cl.name });
    this.version++;
    return true;
  }

  private lazosDelDia(): void {
    const sim = this.sim;
    const now = sim.tick;
    const pe = sim.people instanceof People ? sim.people : null;
    for (const p of this.prendas.slice()) {
      if (now < p.hasta) continue;
      this.prendas = this.prendas.filter((x) => x !== p);
      this.version++;
      const n = sim.names[p.persona] ?? "Alguien";
      const c = this.nombre(p.c);
      if (!pe || pe.dead[p.persona]) continue;
      if (p.nuestra) {
        if (pe.agentOf[p.persona] >= 0) continue;
        const spot = sim.freeSpotsNear(1, sim.map.h >> 1, 0, 1)[0] ?? sim.freeSpotsNear(sim.map.w >> 1, sim.map.h >> 1, 0, 1)[0];
        if (spot === undefined) continue;
        sim.agents.add(spot, p.persona, Tier.Detailed);
        sim.people?.addXp(p.persona, SOCIAL, 200);
        const dice = p.k ? PRENDA.vuelveCautivo(n, c) : PRENDA.vuelve(n, c);
        sim.say(dice);
        sim.cronica?.record({ t: now, k: HechoTipo.Otro, i: 2, a: p.persona, s: "guerra:prenda_vuelve", x: dice });
      } else {
        const a = pe.agentOf[p.persona];
        if (a >= 0) {
          if (this.st) {
            releaseJob(sim, this.st, a);
            this.st.extra.clearPath(a);
          }
          sim.agents.remove(a);
        }
        sim.say(PRENDA.seVa(n, c));
      }
    }
    this.treguas = this.treguas.filter((t) => t.hasta > now);
    this.tributos = this.tributos.filter((t) => t.hasta > now);
  }

  /** Una vez por estación: tributos, la sangre que se gasta, el cansancio y alguna boda que piden. */
  private estacion(): void {
    const sim = this.sim;
    const st = sim.stock;
    const ev = eventsOf(sim);
    for (const t of this.tributos) {
      const c = this.nombre(t.c);
      if (t.de === 1) {
        st.stone += t.piedra;
        st.ore += t.mineral;
        sim.say(TRIBUTO.pagan(c, bienesTexto(t.piedra, t.mineral)));
        continue;
      }
      if (st.stone >= t.piedra && st.ore >= t.mineral) {
        st.stone -= t.piedra;
        st.ore -= t.mineral;
        sim.say(TRIBUTO.pagamos(c, bienesTexto(t.piedra, t.mineral)));
        if (ev) this.aTodos((p) => addMoodThought(ev.ctx, p, TRIBUTO.pensamiento(c), -4, TICKS_PER_SEASON));
      } else {
        sim.say(TRIBUTO.noAlcanza(c));
        this.agraviar(t.c, 15, TRIBUTO.noAlcanza(c).replace(/\.$/, ""));
      }
    }
    // Agravios de guerra: un dieciseisavo por estación (un cuarto por año); la sangre, un punto por año.
    const nuevoAnio = sim.tick % TICKS_PER_YEAR < DIA;
    for (const a of this.agravios) {
      if (a.k === "agravio") a.p -= Math.max(1, a.p >> 4);
      else if (nuevoAnio) a.p -= 1;
    }
    this.agravios = this.agravios.filter((a) => a.p > 0);
    // El cansancio de la guerra (regla 9): con peso alto, la gente lo siente.
    for (const g of this.guerras) {
      if (g.hasta >= 0 || g.peso[this.ladoNos(g)] < 40 || !ev) continue;
      sim.say(CANSANCIO.linea(this.nombre(g.c)));
      this.aTodos((p) => addMoodThought(ev.ctx, p, CANSANCIO.pensamiento, -6, TICKS_PER_SEASON));
    }
    // Una boda que pide un clan amigo (desde el Asentamiento, confianza alta), una vez al año como mucho.
    if (nuevoAnio && (erasOf(sim)?.st.era ?? 0) >= ERA_MATRIMONIO && !this.bodas.some((b) => b.card >= 0)) {
      const amigos = this.w.world.clans.filter((cl) => this.vivo(cl.id) && this.w.relation[cl.id] >= CONFIANZA_MATRIMONIO && !this.enGuerra(cl.id));
      if (amigos.length && this.soltero() >= 0 && this.rng.int(4) === 0) this.ofrecerBoda(amigos[this.rng.int(amigos.length)].id);
    }
  }

  private aTodos(f: (p: number) => void): void {
    const a = this.sim.agents;
    for (let i = 0; i < a.count; i++) if (a.activity[i] !== Activity.Dead && a.tier[i] === Tier.Detailed) f(a.nameId[i]);
  }

  /** Alguien sin pareja, adulto, en el mapa (−1). */
  private soltero(): number {
    const pe = this.sim.people;
    if (!(pe instanceof People)) return -1;
    const a = this.sim.agents;
    for (let i = 0; i < a.count; i++) {
      if (a.activity[i] === Activity.Dead || a.tier[i] !== Tier.Detailed) continue;
      const p = a.nameId[i];
      if (pe.ageOf(p) >= 16 && pe.ageOf(p) <= 40 && pe.livingPartner(p) < 0) return p;
    }
    return -1;
  }

  /** La carta de la boda entre linajes (la piden ellos o la ofrece el jugador). */
  ofrecerBoda(c: number): boolean {
    const sim = this.sim;
    const a = this.soltero();
    if (a < 0 || (erasOf(sim)?.st.era ?? 0) < ERA_MATRIMONIO || this.w.relation[c] < CONFIANZA_MATRIMONIO || this.enGuerra(c)) {
      sim.say(MATRIMONIO.noSe(this.nombre(c)));
      return false;
    }
    const nombre = this.nombre(c);
    const b: Boda = { c, a, b: -1, t: sim.tick, card: -1 };
    const cuenta = this.escDe(c);
    b.card = this.carta({
      title: corto(MATRIMONIO.titulo(nombre), 32),
      text: corto(MATRIMONIO.texto(nombre, sim.names[a] ?? "alguien", `alguien de los ${nombre}`), 230),
      options: [MATRIMONIO.si, MATRIMONIO.no],
      gravity: "buena",
      cause: corto(MATRIMONIO.causa(nombre), 120),
      source: "guerra:boda",
      personId: a,
      auto: 1,
    }, cuenta, false);
    this.bodas.push(b);
    return true;
  }

  private responderBoda(b: Boda, option: number): void {
    const sim = this.sim;
    b.card = -1;
    this.version++;
    const pe = sim.people;
    if (option !== 0 || !(pe instanceof People) || pe.dead[b.a] || pe.agentOf[b.a] < 0) {
      this.bodas = this.bodas.filter((x) => x !== b);
      return;
    }
    const cl = this.w.world.clans[b.c];
    const spot = sim.freeSpotsNear(sim.map.w >> 1, 1, 0, 1)[0];
    if (spot === undefined) return;
    const ag = pe.newcomer(spot, { surname: cl.name, values: cl.values });
    b.b = sim.agents.nameId[ag];
    pe.setRelation(b.a, b.b, RelKind.Pareja, 60);
    pe.setRelation(b.b, b.a, RelKind.Pareja, 60);
    this.w.relate(b.c, 10);
    const linea = MATRIMONIO.hecho(sim.names[b.a] ?? "?", sim.names[b.b] ?? "?", cl.name);
    sim.say(linea);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Pareja, i: 2, a: b.a, b: b.b, n: 1, s: cl.name, x: linea });
  }

  // ------------------------------------------------------------------ la paz que se compra (orden del jugador)

  /** Un regalo grande (regla 5): baja las ganas con el número dicho; menos si es sangre. */
  comprar(c: number): boolean {
    const sim = this.sim;
    const e = this.escDe(c);
    const partes = this.partesDe(c);
    const reg = this.regaloPara(c, Math.max(e.g, 1), partes);
    const nombre = this.nombre(c);
    if (reg.piedra + reg.mineral <= 0) {
      sim.say(COMPRA.noAlcanza(nombre));
      return false;
    }
    sim.stock.stone -= reg.piedra;
    sim.stock.ore -= reg.mineral;
    const de = e.g;
    e.compra = Math.min(60, e.compra + reg.baja);
    e.g = Math.max(0, e.g - reg.baja);
    const g = this.guerraCon(c);
    if (g) {
      const ellos = 1 - this.ladoNos(g);
      g.peso[ellos] = this.tope(g.peso[ellos] + (reg.baja >> 1));
      g.pazT = Math.min(g.pazT, sim.tick - TICKS_PER_SEASON + DIA);
    }
    this.w.relate(c, 3);
    const sangre = partes.some((p) => p.k === "sangre");
    sim.say(COMPRA.hecho(nombre, de, e.g) + (sangre ? ` ${COMPRA.sangre}` : ""));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "guerra:compra", x: COMPRA.cronica(nombre, bienesTexto(reg.piedra, reg.mineral)) });
    this.version++;
    return true;
  }

  /** Pedir la paz nosotros: los términos de hoy; la aceptan si van perdiendo o están cansados. */
  pedirPaz(c: number): boolean {
    const g = this.guerraCon(c);
    if (!g) return false;
    const nos = this.ladoNos(g);
    const gana = quienGana(g.gan[0], g.gan[1], g.peso[nos], g.peso[1 - nos]);
    if (gana.lado >= 0 || g.peso[1 - nos] >= PESO.pidePaz) {
      this.cerrar(g.id, this.terminos(g, 0));
      return true;
    }
    this.sim.say(PAZ.rechazan(this.nombre(c)));
    return false;
  }

  /** Ofrecer una prenda de paz sin guerra (regla 6). */
  ofrecerPrenda(c: number): boolean {
    const p = this.prendaPosible();
    if (p < 0) {
      this.sim.say(PRENDA.sinJoven);
      return false;
    }
    if (!this.enviarPrenda(p, c, PRENDA_ANIOS)) return false;
    this.repara(c, this.escDe(c), 30);
    return true;
  }

  // ------------------------------------------------------------------ la 8c: la hueste a la puerta

  /** "No darles nada": se abre la guerra si no la había y se llama al choque (9b, o el de por defecto). */
  negar(q: Hueste): boolean {
    const sim = this.sim;
    let g = this.guerraCon(q.c);
    if (!g && q.comida) {
      // Sequías, parte 4: la hueste del hambre viene por la despensa, no a una guerra: el choque sin abrir guerra.
      const d = defensaDe(sim);
      const h = this.ex.hechos.find((x) => x.id === q.h);
      if (d && d.hueste({ guerra: -1, clan: q.c, n: q.n, pide: { comida: q.comida }, razon: h?.cx ?? "" })) {
        this.ex.sequiaHook?.asaltoHecho?.(q.c, "cerrado");
        return true;
      }
      const r = choqueSinDefensa(this.ex, q);
      sim.say(r.linea);
      this.ex.sequiaHook?.asaltoHecho?.(q.c, "saqueo");
      return true;
    }
    if (!g) {
      // Solo pasa con una hueste forzada (demo y pruebas de la 8c) o de antes de la fase 9: la razón es la de su hecho.
      const h = this.ex.hechos.find((x) => x.id === q.h);
      const razon: Razon = { k: h?.cz === "codicia" ? "codicia" : h?.cz === "rencor" ? "rencor" : "agravio", frase: h?.cx ?? "", t: h?.t ?? sim.tick, peso: 0 };
      g = this.abrir(q.c, razon, "cobrar", false, true);
      g.hueste = sim.tick;
    }
    const d = defensaDe(sim);
    if (d && d.hueste({ guerra: g.id, clan: q.c, n: q.n, pide: q.comida ? { comida: q.comida } : { piedra: q.piedra, mineral: q.mineral }, razon: g.razon.frase })) return true;
    const r = choqueSinDefensa(this.ex, q);
    sim.say(r.linea);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "exterior:hueste:saqueo", x: r.linea });
    this.registrarChoque(r.res, g.id);
    return true;
  }

  /** "Darles lo que piden" a una hueste en guerra: cobraron; los dos piensan en la paz. */
  dar(q: Hueste): void {
    const g = this.guerraCon(q.c);
    if (!g) return;
    const nos = this.ladoNos(g);
    g.peso[nos] = this.tope(g.peso[nos] + 5);
    g.gan[1]++;
    g.pazT = Math.min(g.pazT, this.sim.tick - TICKS_PER_SEASON + DIA);
    this.version++;
  }

  // ------------------------------------------------------------------ cartas y órdenes

  choose(card: number, option: number): boolean {
    const e = this.esc.find((x) => x.card === card);
    if (e) {
      e.card = -1;
      if (option === 0) {
        const opts = this.sim.cards.find((k) => k.id === card)?.options;
        if (!opts || opts.length > 1) this.comprar(e.c);
      }
      return true;
    }
    const v = this.enviados.find((x) => x.card === card);
    if (v) {
      this.responderEnviado(v, option);
      return true;
    }
    const g = this.guerras.find((x) => x.paz === card);
    if (g) {
      this.responderPaz(g, option);
      return true;
    }
    const b = this.bodas.find((x) => x.card === card);
    if (b) {
      this.responderBoda(b, option);
      return true;
    }
    return false;
  }

  orden(act: string, c: number): void {
    if (!Number.isInteger(c) || c < 0 || c >= this.w.world.clans.length || !this.vivo(c)) return;
    if (act === "comprar") this.comprar(c);
    else if (act === "paz") this.pedirPaz(c);
    else if (act === "prenda") this.ofrecerPrenda(c);
    else if (act === "boda") this.ofrecerBoda(c);
  }

  // ------------------------------------------------------------------ vista

  vista(): GuerraView {
    const sim = this.sim;
    const clanes: GuerraView["clanes"] = [];
    const par = this.partesV === this.version ? undefined : this.parientesPorClan();
    for (const e of this.esc) {
      if (!this.vivo(e.c)) continue;
      const partes = this.partesDe(e.c, par);
      if (e.g <= 0 && !partes.length) continue;
      const causas = vistaDe(partes.slice().sort((a, b) => Math.abs(b.p) - Math.abs(a.p)));
      clanes.push({ bando: { k: "clan", clan: e.c }, nombre: this.nombre(e.c), ganas: e.g, tramo: this.enGuerra(e.c) ? "puerta" : tramoDeGanas(e.g), causas });
    }
    clanes.sort((a, b) => b.ganas - a.ganas);
    const guerras: GuerraView["guerras"] = this.guerras
      .filter((g) => g.hasta < 0)
      .map((g) => ({ id: g.id, contra: { k: "clan", clan: g.c }, nombre: this.nombre(g.c), razon: g.razon.frase, objetivo: g.objetivo, peso: [g.peso[0], g.peso[1]], choques: g.choques, desde: g.desde }));
    const d = defensaDe(sim)?.vista?.();
    let adultos = 0;
    this.aTodos(() => adultos++);
    return {
      version: this.version,
      clanes,
      guerras,
      postura: d?.postura ?? null,
      guardia: d?.guardia ?? { nivel: "pocos", n: Math.ceil(adultos / 15), armarATodos: false, costo: "" },
      treguas: this.treguas.map((t) => ({ con: { k: "clan", clan: t.c }, nombre: this.nombre(t.c), hasta: t.hasta })),
      prendas: this.prendas.map((p) => ({ persona: p.persona, nombre: sim.names[p.persona] ?? "?", con: { k: "clan", clan: p.c }, hasta: p.hasta, nuestra: p.nuestra })),
    };
  }

  /** Una línea para la ficha de una persona: la prenda en peligro o su clan en guerra con nosotros. */
  lineaPersona(persona: number): string | null {
    const p = this.prendas.find((x) => x.persona === persona);
    if (p && p.nuestra && this.enGuerra(p.c)) return PRENDA.enPeligro(this.sim.names[persona] ?? "?", this.nombre(p.c));
    return null;
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    const d = {
      f: FORMAT,
      sig: this.sig,
      cartas: this.cartas,
      e: this.esc.map((e) => [e.c, e.g, ORDEN.indexOf(e.tr), e.af, e.re, e.card, e.compra, e.env, e.dec, e.pau]),
      v: this.enviados.map((v) => [v.c, v.llega, v.card, v.razon, v.pide]),
      g: this.guerras.map((g) => [
        g.id, g.atacante, g.defensor, g.aliados, g.razon, g.objetivo, g.desde, g.hasta, g.peso, g.terminos, g.c, g.choques,
        g.gan, g.pc, g.saq, g.muertos, g.paz, g.pazT, g.vari, g.prop, g.hueste, g.af, g.sinEnviado ? 1 : 0, g.dec, g.pau,
      ]),
      t: this.treguas.map((t) => [t.c, t.hasta, t.dios]),
      tr: this.tributos.map((t) => [t.de, t.c, t.piedra, t.mineral, t.hasta]),
      p: this.prendas.map((p) => (p.k ? [p.persona, p.c, p.hasta, p.nuestra ? 1 : 0, p.desde, 1] : [p.persona, p.c, p.hasta, p.nuestra ? 1 : 0, p.desde])),
      a: this.agravios.map((a) => [a.c, a.k === "sangre" ? 1 : 0, a.p, a.x, a.t]),
      b: this.bodas.map((b) => [b.c, b.a, b.b, b.t, b.card]),
    };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const d = parseGuerraBlob(buf);
    if (!d) return;
    this.sig = d.sig;
    this.cartas = d.cartas;
    this.esc = d.e.map((a) => ({ c: a[0], g: a[1], tr: ORDEN[a[2]] ?? "calma", af: a[3], re: a[4], card: a[5], compra: a[6], env: a[7], dec: a[8], pau: a[9] }));
    this.enviados = d.v.map((a) => ({ c: a[0], llega: a[1], card: a[2], razon: a[3], pide: a[4] }));
    this.guerras = d.g.map((a) => ({
      id: a[0], atacante: a[1], defensor: a[2], aliados: a[3], razon: a[4], objetivo: a[5], desde: a[6], hasta: a[7], peso: a[8], terminos: a[9], c: a[10],
      choques: a[11], gan: a[12], pc: a[13], saq: a[14], muertos: a[15], paz: a[16], pazT: a[17], vari: a[18], prop: a[19], hueste: a[20], af: a[21],
      sinEnviado: a[22] === 1, dec: a[23], pau: a[24],
    }));
    this.treguas = d.t.map((a) => ({ c: a[0], hasta: a[1], dios: a[2] }));
    this.tributos = d.tr.map((a) => ({ de: a[0], c: a[1], piedra: a[2], mineral: a[3], hasta: a[4] }));
    this.prendas = d.p.map((a) => ({ persona: a[0], c: a[1], hasta: a[2], nuestra: a[3] === 1, desde: a[4], ...(a[5] === 1 ? { k: 1 as const } : {}) }));
    this.agravios = d.a.map((a) => ({ c: a[0], k: a[1] === 1 ? "sangre" : "agravio", p: a[2], x: a[3], t: a[4] }));
    this.bodas = d.b.map((a) => ({ c: a[0], a: a[1], b: a[2], t: a[3], card: a[4] }));
  }

  /** Al instalarse en una partida sin bloque: las ganas empiezan en su meta, como mucho "en calma" (se las ve subir). */
  sembrar(): void {
    const ev = eventsOf(this.sim);
    const r = ev?.ctx.metrics.get("riqueza") ?? 0;
    const par = this.parientesPorClan();
    for (const cl of this.w.world.clans) {
      if (!this.vivo(cl.id)) continue;
      const e = this.escDe(cl.id);
      e.g = Math.min(29, metaDe(partesDe(this.entorno(cl.id, r, par), this.gd)));
    }
  }
}

const ORDEN: TramoGanas[] = ["calma", "recelo", "afilan", "puerta"];

function agravioMayor<T extends { p: number }>(l: readonly T[]): T | undefined {
  let top: T | undefined;
  for (const a of l) if (!top || a.p > top.p) top = a;
  return top;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
interface GuerraBlob {
  f: number;
  sig: number;
  cartas: number;
  e: any[][];
  v: any[][];
  g: any[][];
  t: any[][];
  tr: any[][];
  p: any[][];
  a: any[][];
  b: any[][];
}

/** Lee y valida un bloque "guerra" (lanza Error si está dañado; null si es de otro formato: empieza en paz). */
export function parseGuerraBlob(buf: ArrayBuffer): GuerraBlob | null {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as GuerraBlob;
  if (d.f !== FORMAT) return null;
  const arr = (v: unknown) => Array.isArray(v) && v.every(Array.isArray);
  if (!Number.isInteger(d.sig) || ![d.e, d.v, d.g, d.t, d.tr, d.p, d.a, d.b].every(arr)) throw new Error("guerra: bloque dañado");
  return d;
}

const modules = new WeakMap<Sim, Relaciones>();

/** Lo que 9a da a los demás tramos: `ganas(c)`, `enGuerra(c)`, `abrir`, `cerrar`, `registrarChoque(res, guerra)`. */
export function guerraOf(sim: Sim): Relaciones | undefined {
  return modules.get(sim);
}

/**
 * Instala las relaciones de guerra (lo llama registerSystems después del mundo exterior: sin mundo ni exterior no hace
 * nada). `st`: el estado de los sistemas (para que la prenda deje su trabajo al irse).
 */
export function installGuerra(sim: Sim, st: SystemsState | null = null): Relaciones | null {
  const blob = sim.restoreBlobs?.[GUERRA_BLOB];
  if (blob) delete sim.restoreBlobs![GUERRA_BLOB];
  const w = worldOf(sim);
  const ex = exteriorOf(sim);
  if (!w || !ex) return null;
  const rel = new Relaciones(sim, w, ex, st);
  if (blob) rel.restore(blob);
  else rel.sembrar();
  modules.set(sim, rel);
  ex.huesteHook = {
    // La hueste de la estación ya no sale sola: la lanza la guerra declarada (ninguna sin razón dicha ni enviado).
    gate: () => false,
    negar: (q) => rel.negar(q),
    dar: (q) => rel.dar(q),
  };
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") rel.choose(cmd.card, cmd.option);
  });
  sim.onCommand("guerra", (_s, cmd: Command) => {
    if (cmd.type === "guerra") rel.orden(cmd.act, cmd.clan);
  });
  sim.addSystem({ name: "guerra", period: PERIOD, offset: OFFSET, run: () => rel.run() });
  sim.saveHooks.set(GUERRA_BLOB, () => rel.serialize());
  return rel;
}
