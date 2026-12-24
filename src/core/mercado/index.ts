/**
 * Fase 10, tramo 10e: la moneda y los mercaderes (docs/diseno.md, "Fase 10: tramos paralelos y sus contratos", fila
 * 10e y su ficha; "Comercio", C5 a C13 y fichas 18 a 23; "Varias ciudades", regla 7; decisión "Fase 10, tramo 10e" en
 * docs/decisiones.md).
 *
 * Lo que hace, siempre por lo que la colonia sabe (las claves de los saberes de 10e; mientras sigan en `SABER_FUTURO`,
 * solo las partidas armadas de `testkit.ts` las tienen, con `dar`), nunca por la era (su paso está en revisión):
 *  - **Disco con marca** (C8, `moneda`): una carta con la ley (plena, media, liviana) que acuña el primer lingote con su
 *    nombre en nuestra lengua; la ceca sigue acuñando sola un lingote por estación con mena de sobra. Un lingote es
 *    `MERCADO.lingoteMena` de mena hasta que 10a funda lingotes (pendiente).
 *  - **Moneda liviana** (ficha 21): bajo la ley de la dificultad (`monedaLivianaLey`), o con una ciudad libre que acuña
 *    aparte, cada estación baja la confianza de los clanes que tratan con nosotros, con su cláusula; una carta al año
 *    (Reacuñar / Dejarla así) y el hecho `moneda:liviana` para 10h.
 *  - **Mercaderes por su cuenta** (7b; con la balanza, C5, pagan al peso): uno por estación posible (no en invierno; más
 *    con el patio de los forasteros, C6; seguro desde la casa de tratos, C12) trae lo que nos falta, con el precio por
 *    cláusulas (`precioMercader` de comercio/valor.ts: escasez, moneda liviana, sin hoja de precios, C13); comprar a
 *    deuda con la deuda en barro (C7); Los del camino largo (C10) compran solos lo de rutina; el que cruza tierra
 *    peligrosa puede llegar asaltado (`riesgoCelda`, hecho `mercader:robado`).
 *  - **Lo que se declara** (C9): con un camino de túnel propio, el peaje deja monedas por estación (de más, el doble y
 *    menos confianza).
 *  - **Mercaderes entre las ciudades** (regla 7): con moneda, la comida va sola de la ciudad que sobra a la que falta,
 *    y la que vende recibe (sube su apego por lo recibido); con la letra (C11), el doble.
 *  - **El mercado propio** (ficha 20): por ahora, el primer día de mercado en la crónica y los precios de cada ciudad
 *    para la hoja; los puestos y la compra por persona quedan para después (pendiente).
 *
 * Determinismo y guardado: azar solo del flujo "mercado" (`MERCADO_STREAM`), pedido la primera vez que llega un
 * mercader. Bloque "mercado" (JSON, FORMAT 1) del pueblo (viaja con la ciudad despierta), registrado solo cuando algo
 * empieza: una partida sin estos saberes no lo crea y su `stateHash` es el de antes.
 */
import type { Sim, Command } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { worldOf, cellDistance } from "../world";
import { riesgoCelda } from "../ciudades/caravanas";
import { ciudadesOf, BLOQUES_DEL_PUEBLO } from "../ciudades";
import { erasOf } from "../eras";
import { saberOf } from "../saber";
import { exteriorOf } from "../exterior";
import { vistaOf } from "../systems/vista";
import {
  MERCADO_BLOB, MERCADO_STREAM, EDADES_FORMAT, ERA_INDICE, PREFIJO_CRONICA_EDADES, monedasPorLingote, ganchosEdades, publicarEdad,
  type Moneda, type Mercader, type HechoEdad,
} from "../edades/api";
import { edadesDe } from "../../content/edades";
import { precioMercader, enMonedas, type ClausulaMercado } from "../comercio/valor";
import { MERCADO as K, MERCADO_TXT as T } from "../../content/mercado";
import type { Liga } from "./liga";

const DIA = TICKS_PER_DAY;
/** Corre después de las ciudades y de la independencia (al alba ya pasó): ve el apego y el almacén del día. */
const OFFSET = TICKS_PER_DAY - 401;
const TITULO_MAX = 32;
const TEXTO_MAX = 230;
const CAUSA_MAX = 120;
const corto = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);

/**
 * Claves que abren cada parte (las `unlocks` de los saberes de 10e en `SABER_FUTURO`), más dos que no son de un saber:
 * "camino_tunel" (la era del Hierro) y "ciudad_libre" (los Gremios o "Los del camino largo"), y "cartas" (las runas o
 * `EscritoHook.escribe` de 10c).
 */
export const CLAVES_MERCADO = [
  "balanza", "patio", "tablilla_deuda", "moneda", "peaje", "gremio_mercante", "letra", "casa_tratos", "precios_impresos",
  "camino_tunel", "ciudad_libre", "cartas",
] as const;
export type ClaveMercado = (typeof CLAVES_MERCADO)[number];

type Bien = "comida" | "piedra" | "mena";

/** Una carta puesta por el mercado: qué es, en qué ciudad se puso y qué es cada opción. */
interface CartaMercado {
  card: number;
  en: number;
  k: "moneda" | "liviana" | "mercader" | "peaje";
  ops: string[];
  /** Mercader: el clan, lo que trae, el precio y si paga con moneda (1) o al peso (0). */
  c?: number;
  bien?: Bien;
  n?: number;
  p?: number;
  mon?: 0 | 1;
  quien?: string;
}

interface Deuda {
  c: number;
  n: number;
  mon: 0 | 1;
  vence: number;
}

export interface MercadoVista {
  moneda: Moneda | null;
  monedas: number;
  liviana: boolean;
  deudas: { clan: string; n: number; dias: number }[];
  peaje: "justo" | "de_mas" | null;
  flujos: string[];
  precios: string[];
  mercaderes: { clan: string; nombre: string; dia: number }[];
}

export class MercadoModule {
  /** Claves dadas a mano (testkit) mientras los saberes de 10e no estén en DESCUBRIMIENTOS. */
  dado = new Set<string>();
  mon: Moneda | null = null;
  gloss = "";
  monedas = 0;
  /** Estación (índice desde el tick 0) ya mirada; −1 antes de empezar. */
  est = -1;
  cartas: CartaMercado[] = [];
  deudas: Deuda[] = [];
  /** Peaje: 0 sin decidir, 1 lo justo, 2 de más. */
  peaje = 0;
  /** Año (desde 0) del último aviso de moneda liviana; −1 nunca. */
  livAnio = -1;
  /** Año desde el que se puede volver a proponer la moneda tras un "Todavía no". */
  monEspera = 0;
  mercadoDia = 0;
  primeraCompra = 0;
  /** Los mercaderes que llegaron (los últimos 8). */
  mercaderes: Mercader[] = [];
  sigM = 1;
  /** Lo último que movieron los mercaderes entre las ciudades (las últimas 6 líneas). */
  flujos: string[] = [];
  version = 0;
  liga: Liga | null = null;
  private registrado = false;

  constructor(readonly sim: Sim) {}

  get umbral(): number {
    return edadesDe(exteriorOf(this.sim)?.dif.id).monedaLivianaLey;
  }

  /** El bloque nace con lo primero que pasa: sin estos saberes, el archivo y la huella son los de antes. */
  registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(MERCADO_BLOB, () => this.serialize());
    if (this.est < 0) this.est = Math.floor(this.sim.tick / TICKS_PER_SEASON);
  }

  /** Lo que la colonia sabe de lo que abre cada parte (sin efectos: lo consultan el apego y los caminos). */
  abre(k: ClaveMercado): boolean {
    if (this.dado.has(k)) return true;
    const sab = saberOf(this.sim);
    const era = erasOf(this.sim)?.st.era ?? 0;
    switch (k) {
      case "camino_tunel":
        return era >= ERA_INDICE.hierro_reinos;
      case "ciudad_libre":
        return era >= ERA_INDICE.gremios || this.abre("gremio_mercante");
      case "cartas":
        return !!ganchosEdades(this.sim).escrito?.escribe() || !!sab?.unlocked("runas");
      default:
        return !!sab?.unlocked(k);
    }
  }

  /** Una partida armada (testkit): la colonia sabe estas claves. */
  dar(...ks: ClaveMercado[]): void {
    for (const k of ks) this.dado.add(k);
    this.registrar();
    this.version++;
  }

  activo(): boolean {
    return this.registrado || this.abre("moneda") || this.abre("balanza");
  }

  liviana(): boolean {
    return !!this.mon && (this.mon.ley < this.umbral || (this.liga?.acunaAparte() ?? null) !== null);
  }

  private nombreClan(c: number): string {
    return worldOf(this.sim)?.world.clans[c]?.name ?? "?";
  }

  private hecho(k: HechoEdad, causa: string): void {
    publicarEdad(this.sim, { k, tick: this.sim.tick, persona: -1, casilla: -1, ciudad: ciudadesOf(this.sim)?.actual ?? 0, causa });
  }

  private cronica(s: string, x: string, i: 1 | 2 | 3 = 2): void {
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i, s: `${PREFIJO_CRONICA_EDADES}${s}`, x });
  }

  private poner(c: Omit<CartaMercado, "card" | "en">, card: { title: string; text: string; options: string[]; cause: string; gravity: "mala" | "neutra" | "buena"; auto: number }): void {
    const id = this.sim.addCard({
      title: corto(card.title, TITULO_MAX), text: corto(card.text, TEXTO_MAX), options: card.options, gravity: card.gravity,
      cause: corto(card.cause, CAUSA_MAX), auto: card.auto, source: `mercado:${c.k}`,
    });
    this.cartas.push({ ...c, card: id, en: ciudadesOf(this.sim)?.actual ?? 0 });
    this.version++;
  }

  private tiene(k: CartaMercado["k"]): boolean {
    return this.cartas.some((x) => x.k === k);
  }

  // ------------------------------------------------------------------ la pasada del día

  run(): void {
    if (!this.activo()) return;
    this.registrar();
    const sim = this.sim;
    const m = ciudadesOf(sim);
    const aqui = m?.actual ?? 0;
    // Las cartas que ya no están (se eligieron solas o quedaron en otra ciudad) se olvidan.
    if (this.cartas.length) this.cartas = this.cartas.filter((x) => x.en === aqui && sim.cards.some((k) => k.id === x.card));
    const est = Math.floor(sim.tick / TICKS_PER_SEASON);
    if (this.abre("moneda") && !this.mon && !this.tiene("moneda") && Math.floor(sim.tick / TICKS_PER_YEAR) >= this.monEspera && sim.stock.ore >= K.lingoteMena) this.proponerMoneda();
    if (this.mon && !this.mercadoDia && sim.agents.alive >= K.mercadoGente) {
      this.mercadoDia = sim.tick;
      this.cronica("mercado", T.primerMercado);
    }
    if (est === this.est) return;
    this.est = est;
    this.estacion(est % 4);
  }

  private estacion(estacion: number): void {
    this.cobrarDeudas();
    if (this.mon) {
      this.ceca();
      this.livianaEstacion();
      this.peajeEstacion();
      this.entreCiudades();
    }
    if (estacion !== 3) this.mercader();
  }

  // ------------------------------------------------------------------ disco con marca

  /** El nombre de la moneda en nuestra lengua (puro: no gasta nombres del registro). */
  private nombreMoneda(): { word: string; gloss: string } {
    const n = this.sim.lengua?.name(0, "obra", (this.sim.seed ^ 0x6d6f6e) >>> 0);
    const word = (n?.word ?? "Kudrem").split(" ")[0];
    return { word, gloss: n?.gloss ?? "cobre del hogar" };
  }

  private proponerMoneda(): void {
    const n = this.nombreMoneda();
    const leyes = [...K.leyes];
    this.poner({ k: "moneda", ops: [...leyes.map(String), "no"] }, {
      title: T.monedaTitulo, text: T.moneda(n.word, n.gloss, leyes, monedasPorLingote), options: [...T.monedaOps],
      cause: T.monedaPorque(Math.floor(this.sim.stock.ore)), gravity: "buena", auto: T.monedaOps.length - 1,
    });
  }

  /** Acuña la primera moneda con la ley elegida (o la reacuña). */
  acunar(ley: number): boolean {
    const sim = this.sim;
    if (sim.stock.ore < K.lingoteMena) return false;
    sim.stock.ore -= K.lingoteMena;
    const n = this.nombreMoneda();
    const primera = !this.mon;
    this.mon = { nombre: n.word, metal: "cobre", ley, dia: Math.floor(sim.tick / DIA) };
    this.gloss = n.gloss;
    this.monedas += monedasPorLingote(ley);
    if (primera) {
      this.cronica("moneda", T.cronicaMoneda(n.word, n.gloss, ley), 3);
      vistaOf(sim)?.momentoOtro("moneda", T.momentoMoneda, T.cronicaMoneda(n.word, n.gloss, ley), -1, -1);
    }
    this.version++;
    return true;
  }

  private ceca(): void {
    const sim = this.sim, mon = this.mon!;
    if (sim.stock.ore < 2 * K.lingoteMena || this.monedas >= K.monedasTope) return;
    sim.stock.ore -= K.lingoteMena;
    this.monedas += monedasPorLingote(mon.ley);
    this.version++;
  }

  // ------------------------------------------------------------------ moneda liviana

  /** Los clanes que tratan con nosotros (los que miran la moneda). */
  private conTrato(): number[] {
    const w = worldOf(this.sim);
    if (!w) return [];
    const out: number[] = [];
    for (const c of w.world.clans) if (!w.gone[c.id] && w.trades[c.id] > 0) out.push(c.id);
    return out;
  }

  private livianaEstacion(): void {
    if (!this.liviana()) return;
    const w = worldOf(this.sim);
    const mon = this.mon!;
    const clanes = this.conTrato();
    if (w) for (const c of clanes) w.relate(c, -K.livianaConfianza);
    const anio = Math.floor(this.sim.tick / TICKS_PER_YEAR);
    if (this.livAnio === anio || this.tiene("liviana")) return;
    this.livAnio = anio;
    const aparte = this.liga?.acunaAparte() ?? null;
    const nombres = clanes.slice(0, 2).map((c) => `los ${this.nombreClan(c)}`).join(" y ");
    const causa = T.livianaCausa(mon.nombre, mon.ley, this.umbral, K.livianaConfianza);
    const puede = this.sim.stock.ore >= K.reacunarLingotes * K.lingoteMena;
    const ops = puede ? T.livianaOps(K.reacunarLingotes) : [T.livianaOps(K.reacunarLingotes)[1]];
    this.poner({ k: "liviana", ops: puede ? ["reacunar", "dejar"] : ["dejar"] }, {
      title: T.livianaTitulo(mon.nombre), text: T.liviana(mon.nombre, mon.ley, this.umbral, nombres, aparte ?? ""), options: ops, cause: causa,
      gravity: "mala", auto: ops.length - 1,
    });
    this.hecho("moneda:liviana", causa);
  }

  // ------------------------------------------------------------------ peaje

  private peajeEstacion(): void {
    const tuneles = this.liga?.tunelesHechos() ?? 0;
    if (!this.abre("peaje") || tuneles === 0) return;
    if (this.peaje === 0) {
      if (!this.tiene("peaje"))
        this.poner({ k: "peaje", ops: ["justo", "de_mas"] }, {
          title: T.peajeTitulo, text: T.peaje(K.peajeMonedas * tuneles, this.mon!.nombre), options: [...T.peajeOps], cause: T.peajeCausa, gravity: "buena", auto: 0,
        });
      return;
    }
    this.monedas += K.peajeMonedas * tuneles * this.peaje;
    if (this.peaje === 2) {
      const w = worldOf(this.sim);
      if (w) for (const c of this.conTrato()) w.relate(c, K.peajeDeMasConfianza);
    }
    this.version++;
  }

  // ------------------------------------------------------------------ mercaderes por su cuenta

  /** Lo que le falta a la colonia (el mercader trae eso). */
  private queFalta(): { bien: Bien; falta: boolean } {
    const s = this.sim.stock, pop = Math.max(1, this.sim.agents.alive);
    if (s.food < pop * K.faltaComida) return { bien: "comida", falta: true };
    if (s.stone < 50) return { bien: "piedra", falta: true };
    return { bien: "mena", falta: false };
  }

  /** Si un clan acepta nuestra moneda (si no, con balanza, paga al peso). */
  private acepta(c: number): boolean {
    const w = worldOf(this.sim)!;
    return w.relation[c] >= K.aceptaConfianza || w.trades[c] >= K.aceptaTratos;
  }

  /** El clan de la casa de tratos (C12): el de más confianza, si llega a 60. */
  casaDe(): number {
    const w = worldOf(this.sim);
    if (!w || !this.abre("casa_tratos")) return -1;
    let best = -1;
    for (const c of w.world.clans) if (!w.gone[c.id] && w.relation[c.id] >= 60 && (best < 0 || w.relation[c.id] > w.relation[best])) best = c.id;
    return best;
  }

  private mercader(): void {
    const sim = this.sim, w = worldOf(sim);
    if (!w || this.tiene("mercader")) return;
    const balanza = this.abre("balanza");
    if (!this.mon && !balanza) return;
    const g = sim.stream(MERCADO_STREAM);
    let c = this.casaDe();
    if (c < 0) {
      const pct = K.mercaderPct + (this.abre("patio") ? K.patioPct : 0);
      if (g.int(100) >= pct) return;
      const cand = w.world.clans.filter((x) => !w.gone[x.id] && w.relation[x.id] >= 0 && (balanza || (this.mon && this.acepta(x.id))))
        .sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id).slice(0, 4);
      if (!cand.length) return;
      c = cand[g.int(cand.length)].id;
    }
    const clan = w.world.clans[c];
    const quien = sim.lengua?.name(clan.lang ?? 0, "persona", (sim.seed ^ Math.imul(this.sigM, 0x9e3779b1)) >>> 0)?.word.split(" ")[0] ?? "Un mercader";
    const merc: Mercader = { id: this.sigM++, clan: c, nombre: quien, ciudad: ciudadesOf(sim)?.actual ?? 0, lleva: [], dia: Math.floor(sim.tick / DIA) };
    // El camino: la celda del medio entre su tierra y la nuestra, con los días que dura.
    const dias = Math.max(1, cellDistance(clan.x, clan.y, w.x, w.y));
    const r = riesgoCelda(w.world, Math.round((clan.x + w.x) / 2), Math.round((clan.y + w.y) / 2), false);
    if (g.int(1_000_000) < Math.min(250_000, r.ppm * dias)) {
      const causa = r.causa.startsWith("hueste:") ? "una hueste le cortó el camino" : (T.causaCamino[r.causa] ?? T.causaCamino.fieras);
      sim.addCard({ title: corto(T.robadoTitulo(clan.name), TITULO_MAX), text: corto(T.robado(quien, causa), TEXTO_MAX), options: [], gravity: "mala", cause: corto(T.robadoCausa(dias), CAUSA_MAX), source: "mercado:robado" });
      this.hecho("mercader:robado", `${causa} (${clan.name})`);
      this.recordar(merc);
      return;
    }
    const { bien, falta } = this.queFalta();
    const n = K.lote[bien];
    merc.lleva = [{ bien, n }];
    const conMoneda = !!this.mon && this.acepta(c);
    const precio = precioMercader({
      n, valorUnidad: K.valor[bien], falta, escasezPct: K.escasezPct, ley: conMoneda ? this.mon!.ley : -1, umbral: this.umbral,
      aparte: conMoneda && (this.liga?.acunaAparte() ?? null) !== null, hoja: this.abre("precios_impresos"), sinHojaPct: K.sinHojaPct,
    });
    const p = enMonedas(precio.v, K.valorMoneda);
    const precioTxt = conMoneda ? T.precioMonedas(p, this.mon!.nombre) : T.precioPesos(p);
    const deuda = this.abre("tablilla_deuda");
    const ops = T.mercaderOps(precioTxt, deuda);
    const keys = ["comprar", ...(deuda ? ["deuda"] : []), "no"];
    const alcanza = conMoneda ? this.monedas >= p : sim.stock.ore >= p;
    const rutina = this.abre("gremio_mercante") && alcanza;
    const hoja = this.abre("precios_impresos") ? this.hojaLinea() : "";
    this.poner({ k: "mercader", ops: keys, c, bien, n, p, mon: conMoneda ? 1 : 0, quien }, {
      title: T.mercaderTitulo(clan.name), text: T.mercader(quien, clan.name, n, T.que[bien], precioTxt, falta, hoja), options: ops,
      cause: this.porque(precio.cl, bien, n, conMoneda, p), gravity: "neutra", auto: rutina ? 0 : keys.length - 1,
    });
    this.recordar(merc);
  }

  private recordar(m: Mercader): void {
    this.mercaderes.push(m);
    if (this.mercaderes.length > 8) this.mercaderes.shift();
  }

  /** El "¿Por qué este precio?" del mercader: cada cláusula en una línea corta. */
  private porque(cl: readonly ClausulaMercado[], bien: Bien, n: number, mon: boolean, p: number): string {
    const out: string[] = [];
    let v = 0;
    for (const x of cl) {
      if (x.k === "base") {
        v = x.p;
        out.push(T.clBase(n, T.que[bien], x.p));
      } else {
        v = Math.max(1, Math.floor((v * x.p) / 100));
        out.push(x.k === "escasez" ? T.clEscasez(x.p) : x.k === "liviana" ? T.clLiviana(this.mon!.nombre, this.mon!.ley, x.p) : T.clSinHoja(x.p));
      }
    }
    if (mon) out.push(T.clMoneda(v, p));
    return out.join(". ");
  }

  /** Los precios de las otras ciudades (la hoja de precios, C13): la comida por cabeza dice si está cara o barata. */
  precios(): string[] {
    const m = ciudadesOf(this.sim);
    if (!m) return [];
    const out: string[] = [];
    for (const c of m.ciudades) {
      if (c.id === m.actual) continue;
      const t = m.tiene(c.id);
      const ph = t.pop > 0 ? Math.floor(t.comida / t.pop) : 0;
      out.push(`en ${c.nombre}, comida ${ph < K.ciudadBaja ? "cara" : ph > K.ciudadAlta ? "barata" : "a precio parejo"}`);
    }
    return out;
  }

  private hojaLinea(): string {
    const p = this.precios();
    return p.length ? T.hoja(p.slice(0, 2).join("; ")) : "";
  }

  // ------------------------------------------------------------------ deuda en barro

  private cobrarDeudas(): void {
    if (!this.deudas.length) return;
    const sim = this.sim, w = worldOf(sim);
    const quedan: Deuda[] = [];
    for (const d of this.deudas) {
      if (sim.tick < d.vence) {
        quedan.push(d);
        continue;
      }
      const clan = this.nombreClan(d.c);
      if (d.mon ? this.monedas >= d.n : sim.stock.ore >= d.n) {
        if (d.mon) this.monedas -= d.n;
        else sim.stock.ore -= d.n;
        sim.say(T.deudaPagada(clan, d.n));
      } else {
        w?.relate(d.c, K.deudaConfianza);
        sim.addCard({ title: corto(T.deudaNoTitulo(clan), TITULO_MAX), text: corto(T.deudaNo(clan, d.n), TEXTO_MAX), options: [], gravity: "mala", cause: T.deudaNoCausa, source: "mercado:deuda" });
      }
    }
    this.deudas = quedan;
    this.version++;
  }

  // ------------------------------------------------------------------ mercaderes entre las ciudades

  private entreCiudades(): void {
    const m = ciudadesOf(this.sim);
    if (!m || m.ciudades.length < 2 || m.durmiendo) return;
    const letra = this.abre("letra");
    const lote = K.ciudadLote * (letra ? 2 : 1);
    const yo = m.entry(m.actual);
    if (!yo) return;
    for (const c of m.ciudades) {
      if (c.id === m.actual || !c.res) continue;
      const a = m.tiene(m.actual), b = m.tiene(c.id);
      const pa = a.pop > 0 ? Math.floor(a.comida / a.pop) : 0, pb = b.pop > 0 ? Math.floor(b.comida / b.pop) : 0;
      let linea = "";
      if (pa < K.ciudadBaja && pb > K.ciudadAlta) {
        const n = Math.min(lote, b.comida - b.pop * K.ciudadAlta);
        if (n <= 0) continue;
        m.intercambio(c.id, { comida: 0, piedra: 0 }, { comida: n, piedra: 0 }, n * K.valor.comida, n * K.valor.comida);
        this.sim.stock.food += n;
        linea = T.flujo(n, c.nombre, yo.nombre, letra);
      } else if (pb < K.ciudadBaja && pa > K.ciudadAlta) {
        const n = Math.min(lote, a.comida - a.pop * K.ciudadAlta);
        if (n <= 0) continue;
        this.sim.stock.food -= n;
        m.intercambio(c.id, { comida: n, piedra: 0 }, { comida: 0, piedra: 0 }, n * K.valor.comida, n * K.valor.comida);
        linea = T.flujo(n, yo.nombre, c.nombre, letra);
      }
      if (!linea) continue;
      m.anotar(c.id, linea, 1);
      this.flujos.push(linea);
      if (this.flujos.length > 6) this.flujos.shift();
      this.version++;
    }
  }

  // ------------------------------------------------------------------ cartas

  choose(card: number, option: number): boolean {
    const i = this.cartas.findIndex((x) => x.card === card);
    if (i < 0) return false;
    const x = this.cartas[i];
    this.cartas.splice(i, 1);
    const op = x.ops[option] ?? x.ops[x.ops.length - 1];
    const sim = this.sim;
    switch (x.k) {
      case "moneda":
        if (op === "no") this.monEspera = Math.floor(sim.tick / TICKS_PER_YEAR) + 1;
        else this.acunar(Number(op));
        break;
      case "liviana":
        if (op === "reacunar" && this.mon && sim.stock.ore >= K.reacunarLingotes * K.lingoteMena) {
          sim.stock.ore -= K.reacunarLingotes * K.lingoteMena;
          this.mon = { ...this.mon, ley: 100 };
          sim.say(T.reacunada(this.mon.nombre));
        }
        break;
      case "peaje":
        this.peaje = op === "de_mas" ? 2 : 1;
        break;
      case "mercader":
        if (op !== "no") this.comprar(x, op === "deuda");
        break;
    }
    this.version++;
    return true;
  }

  private comprar(x: CartaMercado, aDeuda: boolean): void {
    const sim = this.sim, w = worldOf(sim);
    const c = x.c!, p = x.p!, n = x.n!, clan = this.nombreClan(c);
    if (!aDeuda) {
      const ok = x.mon ? this.monedas >= p : sim.stock.ore >= p;
      if (!ok) {
        sim.say(T.noAlcanza(clan));
        return;
      }
      if (x.mon) this.monedas -= p;
      else sim.stock.ore -= p;
    } else {
      this.deudas.push({ c, n: p, mon: x.mon!, vence: sim.tick + TICKS_PER_SEASON });
      sim.say(T.deudaAnotada(clan, p));
    }
    if (x.bien === "comida") sim.stock.food += n;
    else if (x.bien === "piedra") sim.stock.stone += n;
    else sim.stock.ore += n;
    if (w) {
      w.trades[c]++;
      w.relate(c, K.compraConfianza);
    }
    sim.say(T.compra(clan, n, T.que[x.bien!]));
    if (!this.primeraCompra) {
      this.primeraCompra = sim.tick;
      this.cronica("mercader", T.primeraCompra(clan, x.quien ?? "?"));
    }
  }

  // ------------------------------------------------------------------ lo que se lee (sin efectos)

  vista(): MercadoVista {
    const sim = this.sim;
    return {
      moneda: this.mon,
      monedas: this.monedas,
      liviana: this.liviana(),
      deudas: this.deudas.map((d) => ({ clan: this.nombreClan(d.c), n: d.n, dias: Math.max(0, Math.ceil((d.vence - sim.tick) / DIA)) })),
      peaje: this.peaje === 0 ? null : this.peaje === 1 ? "justo" : "de_mas",
      flujos: [...this.flujos],
      precios: this.abre("precios_impresos") ? this.precios() : [],
      mercaderes: this.mercaderes.map((m) => ({ clan: this.nombreClan(m.clan), nombre: m.nombre, dia: m.dia })),
    };
  }

  // ------------------------------------------------------------------ bloque

  serialize(): ArrayBuffer {
    const d: MercadoBlob = ciudadesOf(this.sim)?.durmiendo
      ? { f: EDADES_FORMAT, stub: 1 }
      : {
          f: EDADES_FORMAT, dado: [...this.dado], mon: this.mon, gl: this.gloss, mo: this.monedas, est: this.est, ca: this.cartas, de: this.deudas,
          pe: this.peaje, la: this.livAnio, me: this.monEspera, md: this.mercadoDia, pc: this.primeraCompra, mc: this.mercaderes, sm: this.sigM, fl: this.flujos,
        };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(d: MercadoBlob): void {
    if (d.stub) return;
    this.dado = new Set(d.dado ?? []);
    this.mon = d.mon ?? null;
    this.gloss = d.gl ?? "";
    this.monedas = d.mo ?? 0;
    this.est = d.est ?? -1;
    this.cartas = d.ca ?? [];
    this.deudas = d.de ?? [];
    this.peaje = d.pe ?? 0;
    this.livAnio = d.la ?? -1;
    this.monEspera = d.me ?? 0;
    this.mercadoDia = d.md ?? 0;
    this.primeraCompra = d.pc ?? 0;
    this.mercaderes = d.mc ?? [];
    this.sigM = d.sm ?? 1;
    this.flujos = d.fl ?? [];
  }
}

export interface MercadoBlob {
  f: number;
  stub?: number;
  dado?: string[];
  mon?: Moneda | null;
  gl?: string;
  mo?: number;
  est?: number;
  ca?: CartaMercado[];
  de?: Deuda[];
  pe?: number;
  la?: number;
  me?: number;
  md?: number;
  pc?: number;
  mc?: Mercader[];
  sm?: number;
  fl?: string[];
}

export function parseMercadoBlob(buf: ArrayBuffer): MercadoBlob {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as MercadoBlob;
  if (!d || typeof d !== "object" || d.f !== EDADES_FORMAT) throw new Error("mercado: bloque dañado o de otro formato");
  return d;
}

const modules = new WeakMap<Sim, MercadoModule>();

export function mercadoOf(sim: Sim): MercadoModule | undefined {
  return modules.get(sim);
}

/**
 * Instala la moneda y los mercaderes (al final de registerSystems, en el orden de la fase 10). Da `MercadoHook` en
 * `ganchosEdades(sim).mercado` (la liga pone el estatuto de cada ciudad).
 */
export function installMercado(sim: Sim): MercadoModule {
  const blob = sim.restoreBlobs?.[MERCADO_BLOB];
  if (blob) delete sim.restoreBlobs![MERCADO_BLOB];
  BLOQUES_DEL_PUEBLO.add(MERCADO_BLOB);
  const mod = new MercadoModule(sim);
  if (blob) {
    const d = parseMercadoBlob(blob);
    if (!d.stub) {
      mod.restore(d);
      mod.registrar();
    }
  }
  modules.set(sim, mod);
  ganchosEdades(sim).mercado = { moneda: () => mod.mon, estatuto: (c) => mod.liga?.estatuto(c) ?? "propia" };
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") mod.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "mercado", period: DIA, offset: OFFSET, run: () => mod.run() });
  return mod;
}
