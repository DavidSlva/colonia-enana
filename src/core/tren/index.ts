/**
 * Fase 11, tramo 11e: tren, túneles de vapor y telégrafo (docs/diseno.md, "Fase 11: tramos paralelos y sus contratos",
 * fila 11e y fichas V13 y R7; decisión "Fase 11, tramo 11e" en docs/decisiones.md).
 *
 *  - **Túnel de vapor** ("Camino que humea"): una carta por estación propone cavarlo entre la ciudad que se mira y otra
 *    (piedra, mena para los rieles y días de obra). Hecho, el tren va solo entre las dos estaciones: `diasEntre` de las
 *    ciudades da **un cuarto de los días** (`diasViaje(…, "vapor")` del contrato) por la red de túneles, así que
 *    viajes, envíos, caravanas, mudanzas, la deriva de la lengua y la distancia del apego lo usan (encadenado sobre el
 *    camino de túnel de la 10e con `encadenarCamino` de ciudades/caravanas.ts).
 *  - **El tren que se atrasa** solo con causa (escarcha en la cuesta en invierno por tierra fría, o una hueste cerca de
 *    la vía) y con el % de la dificultad (`trenAtrasoPct`): las caravanas en esa vía llegan un día tarde (`tren:atraso`).
 *  - **Telégrafo** ("Palabra que corre por el hilo"): el hilo se tiende solo a lo largo de cada túnel hecho. Entre las
 *    ciudades unidas por el hilo las noticias llegan el mismo día (envuelve `noticia` de la instancia de las ciudades y
 *    adelanta el mensajero de las peticiones), los rumores del exterior cerca de ellas llegan sin deformar, el apego
 *    deja de sufrir la distancia (`causaTelegrafo`, encadenada con `encadenarApego`) y la comida tiene un precio del día
 *    igual en todas, con su "¿Por qué este precio?" (`porquePrecio`).
 *  - **El tope de doce**: el tren no lo sube; la carta "No hay expedición" lo dice.
 *
 * Bloque "tren" (JSON, FORMAT 1) del pueblo, registrado cuando la colonia sabe algo del tramo: sin esas claves no
 * existe, ni el flujo "tren" (solo se pide cuando hay causa de atraso y un tren en la vía): el `stateHash` de hoy no
 * cambia. Las claves se dan a mano en las pruebas (`darTren` de testkit.ts) mientras sus saberes sigan en SABER_FUTURO.
 */
import type { Sim, Command } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR, dateOf } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { ciudadesOf, BLOQUES_DEL_PUEBLO, type Ciudad, type CiudadesModule } from "../ciudades";
import { encadenarApego, causaTelegrafo, type CausaApego } from "../ciudades/apego";
import { encadenarCamino, celdaDelDia, peligroExtra } from "../ciudades/caravanas";
import { cellDistance } from "../world/eval";
import { worldOf } from "../world";
import { exteriorOf } from "../exterior";
import { saberOf } from "../saber";
import { hechoTexto } from "../../content/exterior";
import {
  TREN_BLOB, TREN_STREAM, PREFIJO_CRONICA_INDUSTRIA, CIUDADES_TOPE_INDUSTRIA, diasViaje, precioUnido, ganchosIndustria,
  publicarIndustria, type HechoIndustria,
} from "../industria/api";
import { industriaDe } from "../../content/industria";
import { TREN as K, TREN_TXT as T } from "../../content/tren";

const DIA = TICKS_PER_DAY;
/** Después de las ciudades y de la liga (que corren cerca del final del día). */
const OFFSET = TICKS_PER_DAY - 401;
export const TREN_FORMAT = 1;
const TITULO_MAX = 32;
const TEXTO_MAX = 230;
const corto = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);

export const CLAVES_TREN = ["tunel_vapor", "telegrafo"] as const;
export type ClaveTren = (typeof CLAVES_TREN)[number];

/** Un túnel de vapor entre dos ciudades, y su hilo. */
export interface Linea {
  a: number;
  b: number;
  /** Tick en que termina la obra; `hecho` cuando terminó. */
  fin: number;
  hecho: 0 | 1;
  /** Hilo del telégrafo: tick en que termina de tenderse (−1 sin empezar) y si está. */
  hiloFin: number;
  hilo: 0 | 1;
}

interface CartaTren {
  card: number;
  en: number;
  c: number;
  piedra: number;
  mena: number;
  obra: number;
}

/** El precio de la comida en una ciudad por su comida por cabeza (100 = parejo), puro. */
export function precioComida(porCabeza: number): number {
  const v = Math.floor((100 * K.precioParejo) / Math.max(1, Math.floor(porCabeza)));
  return Math.max(K.precioMin, Math.min(K.precioMax, v));
}

export class TrenModule {
  dado = new Set<string>();
  lineas: Linea[] = [];
  cartas: CartaTren[] = [];
  /** "tunel:<a>:<b>" → año desde el que se puede volver a proponer. */
  espera: Record<string, number> = {};
  est = -1;
  /** Ids de hechos del exterior que ya trajo el hilo. */
  oidos: number[] = [];
  /** Lo último que trajo el hilo (las últimas 6 líneas). */
  rumores: string[] = [];
  /** Ya llegó la primera palabra por el hilo (la crónica la cuenta una vez). */
  primera: 0 | 1 = 0;
  atrasos = 0;
  version = 0;
  private registrado = false;

  constructor(readonly sim: Sim) {}

  get m(): CiudadesModule | undefined {
    return ciudadesOf(this.sim);
  }

  registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(TREN_BLOB, () => this.serialize());
    if (this.est < 0) this.est = Math.floor(this.sim.tick / TICKS_PER_SEASON);
  }

  abre(k: ClaveTren): boolean {
    return this.dado.has(k) || !!saberOf(this.sim)?.unlocked(k);
  }

  /** Una partida armada (testkit): la colonia sabe estas claves. */
  dar(...ks: ClaveTren[]): void {
    for (const k of ks) this.dado.add(k);
    this.registrar();
    this.version++;
  }

  activo(): boolean {
    return this.registrado || this.abre("tunel_vapor") || this.abre("telegrafo");
  }

  linea(a: number, b: number): Linea | undefined {
    return this.lineas.find((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a));
  }

  /** Días de marcha crudos entre dos ciudades (1 celda ≈ 1 día), como `diasEntre` sin ganchos. */
  private crudos(a: number, b: number): number {
    const ca = this.m?.entry(a), cb = this.m?.entry(b);
    if (!ca || !cb || ca.x < 0 || cb.x < 0) return 1;
    return Math.max(1, cellDistance(ca.x, ca.y, cb.x, cb.y));
  }

  /** Días de `a` a `b` solo en tren, por la red de túneles hechos (null si no hay vía). Hasta 12 ciudades: barato. */
  enTren(a: number, b: number): number | null {
    if (a === b) return 0;
    if (!this.lineas.some((l) => l.hecho)) return null;
    const dist = new Map<number, number>([[a, 0]]);
    const hechos = new Set<number>();
    for (;;) {
      let u = -1, du = Infinity;
      for (const [k, v] of dist) if (!hechos.has(k) && (v < du || (v === du && k < u))) (u = k), (du = v);
      if (u < 0) return null;
      if (u === b) return du;
      hechos.add(u);
      for (const l of this.lineas) {
        if (!l.hecho || (l.a !== u && l.b !== u)) continue;
        const v = l.a === u ? l.b : l.a;
        const d = du + diasViaje(this.crudos(l.a, l.b), "vapor");
        if (d < (dist.get(v) ?? Infinity)) dist.set(v, d);
      }
    }
  }

  /** ¿Están unidas por el hilo `a` y `b` (por cualquier camino de hilos)? */
  telegrafoEntre(a: number, b: number): boolean {
    if (a === b) return true;
    if (!this.lineas.some((l) => l.hilo)) return false;
    const vistos = new Set<number>([a]);
    const cola = [a];
    while (cola.length) {
      const u = cola.shift()!;
      for (const l of this.lineas) {
        if (!l.hilo || (l.a !== u && l.b !== u)) continue;
        const v = l.a === u ? l.b : l.a;
        if (v === b) return true;
        if (!vistos.has(v)) vistos.add(v), cola.push(v);
      }
    }
    return false;
  }

  /** Las ciudades unidas por el hilo con `c` (incluida). */
  unidas(c: number): number[] {
    const m = this.m;
    if (!m) return [c];
    return m.ciudades.map((x) => x.id).filter((id) => this.telegrafoEntre(c, id));
  }

  /** Lo que da el gancho de días: lo mejor entre lo de antes (camino o túnel de 10e) y el tren. */
  dias(a: number, b: number, antes: number): number {
    const t = this.enTren(a, b);
    return t !== null && t < antes ? Math.max(1, t) : antes;
  }

  /** Lo que el telégrafo suma al apego de una ciudad (`dias` es a la principal, como lo cuenta el apego). */
  causas(c: number, dias: number, antes: readonly CausaApego[]): CausaApego[] {
    if (c === 0 || !this.telegrafoEntre(c, 0)) return [];
    const x = causaTelegrafo(dias, antes, T.cTelegrafo);
    return x ? [x] : [];
  }

  // ------------------------------------------------------------------ precios

  /** Comida por cabeza de una ciudad. */
  private porCabeza(c: number): number {
    const t = this.m?.tiene(c);
    return t && t.pop > 0 ? Math.floor(t.comida / t.pop) : 0;
  }

  /** El precio de la comida en `c` hoy: el suyo, o el del día si el hilo la une con otras (la media). */
  precioDelDia(c: number): number {
    const u = this.unidas(c);
    if (u.length < 2) return precioComida(this.porCabeza(c));
    if (u.length === 2) return precioUnido(precioComida(this.porCabeza(u[0])), precioComida(this.porCabeza(u[1])));
    let s = 0;
    for (const id of u) s += precioComida(this.porCabeza(id));
    return Math.floor(s / u.length);
  }

  /** El "¿Por qué este precio?" de la comida en `c`: una línea por ciudad unida y la del telégrafo. */
  porquePrecio(c: number): string[] {
    const m = this.m;
    if (!m) return [];
    const u = this.unidas(c);
    const out = u.map((id) => T.precioCiudad(m.entry(id)?.nombre ?? "?", this.porCabeza(id), precioComida(this.porCabeza(id))));
    if (u.length >= 2) out.push(T.precioDia(u.map((id) => m.entry(id)?.nombre ?? "?").join(", "), this.precioDelDia(c)));
    return out;
  }

  // ------------------------------------------------------------------ la fila del 🏘 Pueblo

  fila(c: Ciudad): string | null {
    const m = this.m;
    if (!m || c.id === m.actual) return null;
    const out: string[] = [];
    const l = this.linea(m.actual, c.id);
    if (l && !l.hecho) out.push(T.tunelObra(c.nombre, Math.max(1, Math.ceil((l.fin - this.sim.tick) / DIA))));
    const t = this.enTren(m.actual, c.id);
    if (t !== null) out.push(T.tunelHecho(Math.max(1, t)));
    if (l?.hecho && !l.hilo && l.hiloFin >= 0) out.push(T.hiloObra(Math.max(1, Math.ceil((l.hiloFin - this.sim.tick) / DIA))));
    if (this.telegrafoEntre(m.actual, c.id)) out.push(`${T.hiloHecho}: ${T.filaPrecio(this.precioDelDia(c.id))}`);
    return out.length ? out.join(" · ") : null;
  }

  // ------------------------------------------------------------------ la pasada del día

  private hecho(k: HechoIndustria, ciudad: number, causa: string): void {
    publicarIndustria(this.sim, { k, tick: this.sim.tick, persona: -1, casilla: -1, ciudad, causa });
  }

  private cronica(c: number, x: string): void {
    const m = this.m;
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: `${PREFIJO_CRONICA_INDUSTRIA}tren`, x, ...(m && c !== m.actual && c > 0 ? { c } : {}) });
    m?.anotar(c, x, 2);
  }

  run(): void {
    const m = this.m;
    if (!m || m.durmiendo || !this.activo()) return;
    this.registrar();
    const sim = this.sim;
    if (this.cartas.length) this.cartas = this.cartas.filter((x) => x.en === m.actual && sim.cards.some((k) => k.id === x.card));
    this.obras(m);
    if (this.lineas.some((l) => l.hilo)) {
      this.mensajeros(m);
      this.rumoresDelHilo(m);
    }
    if (this.lineas.some((l) => l.hecho) && m.caravanas.length) this.atrasar(m);
    const est = Math.floor(sim.tick / TICKS_PER_SEASON);
    if (est === this.est) return;
    this.est = est;
    if (this.abre("tunel_vapor")) this.proponer(m, Math.floor(sim.tick / TICKS_PER_YEAR));
  }

  private obras(m: CiudadesModule): void {
    const sim = this.sim;
    for (const l of this.lineas) {
      if (!l.hecho && sim.tick >= l.fin) {
        l.hecho = 1;
        const a = m.entry(l.a)?.nombre ?? "?", b = m.entry(l.b)?.nombre ?? "?";
        const d = diasViaje(this.crudos(l.a, l.b), "vapor");
        this.cronica(l.b, T.cronicaTunel(a, b, d));
        sim.addCard({
          title: T.primerTrenTitulo, text: corto(T.primerTren(l.b === m.actual ? a : b, d), TEXTO_MAX), options: [], gravity: "buena",
          cause: T.primerTrenPorque(this.crudos(l.a, l.b), d), source: "tren:abierto",
        });
        this.hecho("tunel:abierto", l.b, T.cronicaTunel(a, b, d));
        this.version++;
      }
      if (l.hecho && !l.hilo && this.abre("telegrafo")) {
        if (l.hiloFin < 0) {
          if (sim.stock.ore < K.hiloMena) continue;
          sim.stock.ore -= K.hiloMena;
          l.hiloFin = sim.tick + K.hiloDias * DIA;
          this.version++;
        } else if (sim.tick >= l.hiloFin) {
          l.hilo = 1;
          this.cronica(l.b, T.cronicaHilo(m.entry(l.a)?.nombre ?? "?", m.entry(l.b)?.nombre ?? "?"));
          this.version++;
        }
      }
    }
  }

  /** El mensajero de una petición de una ciudad unida por el hilo ya llegó. */
  private mensajeros(m: CiudadesModule): void {
    const t = this.sim.tick;
    for (const c of m.ciudades) if (c.pet && c.pet.estado === 0 && c.pet.llega > t && this.telegrafoEntre(c.id, m.actual)) c.pet.llega = t;
  }

  /** Lo que pasa fuera cerca de una ciudad unida llega por el hilo el mismo día y sin deformar. */
  private rumoresDelHilo(m: CiudadesModule): void {
    const ex = exteriorOf(this.sim);
    if (!ex || !ex.hechos.length) return;
    const now = this.sim.tick;
    const cerca = m.ciudades.filter((c) => c.id !== m.actual && c.x >= 0 && this.telegrafoEntre(c.id, m.actual));
    if (!cerca.length) return;
    const vivos = new Set(ex.hechos.map((h) => h.id));
    if (this.oidos.some((id) => !vivos.has(id))) this.oidos = this.oidos.filter((id) => vivos.has(id));
    for (const h of ex.hechos) {
      if (h.t > now || now - h.t > K.rumorDias * DIA || this.oidos.includes(h.id)) continue;
      const c = cerca.find((x) => cellDistance(x.x, x.y, h.x, h.y) <= K.rumorRadio);
      if (!c) continue;
      this.oidos.push(h.id);
      const linea = T.rumor(c.nombre, hechoTexto(h.k, ex.nombre(h.a), ex.nombre(h.b), h.n, h.q), h.cx);
      this.sim.say(linea);
      this.rumores.push(linea);
      if (this.rumores.length > 6) this.rumores.shift();
      this.hecho("telegrafo:noticia", c.id, linea);
      this.version++;
    }
  }

  /** Por qué se atrasaría hoy el tren de una vía (o null: sin causa, nunca se atrasa). */
  causaAtraso(l: Linea): string | null {
    const m = this.m, w = worldOf(this.sim)?.world;
    const ca = m?.entry(l.a), cb = m?.entry(l.b);
    if (!w || !ca || !cb || ca.x < 0 || cb.x < 0) return null;
    const d = this.crudos(l.a, l.b);
    const invierno = dateOf(this.sim.tick).season === 3;
    let hueste = false, frio = false;
    const extra = peligroExtra.get(w);
    for (let k = 0; k <= d; k++) {
      const p = celdaDelDia(ca.x, ca.y, cb.x, cb.y, k, d);
      const b = w.biome[p.y * w.w + p.x];
      if (invierno && (b === 2 || b === 5)) frio = true;
      const e = extra?.(p.x, p.y);
      if (e && e.ppm > 0) hueste = true;
    }
    return hueste ? T.causaHueste : frio ? T.causaEscarcha : null;
  }

  /** Un día de cada vía con un tren cargado: con causa y el % de la dificultad, llega un día tarde. */
  private atrasar(m: CiudadesModule): void {
    const pct = industriaDe(exteriorOf(this.sim)?.dif.id).trenAtrasoPct;
    const now = this.sim.tick;
    for (const l of this.lineas) {
      if (!l.hecho) continue;
      const van = m.caravanas.filter((c) => c.llega > now && ((c.de === l.a && c.a === l.b) || (c.de === l.b && c.a === l.a)) && c.dias === diasViaje(this.crudos(l.a, l.b), "vapor"));
      if (!van.length) continue;
      const causa = this.causaAtraso(l);
      if (!causa) continue;
      if (this.sim.stream(TREN_STREAM).int(100) >= pct) continue;
      for (const c of van) c.llega += DIA;
      const a = m.entry(l.a)?.nombre ?? "?", b = m.entry(l.b)?.nombre ?? "?";
      const txt = T.atraso(a, b, causa);
      this.sim.say(txt);
      this.atrasos++;
      this.hecho("tren:atraso", l.b, txt);
      this.version++;
    }
  }

  costo(dias: number): { piedra: number; mena: number; obra: number } {
    return { piedra: K.piedra + K.piedraDia * dias, mena: K.mena + K.menaDia * dias, obra: K.obraDia * dias };
  }

  private proponer(m: CiudadesModule, anio: number): void {
    if (this.cartas.length) return;
    const sim = this.sim;
    for (const c of m.ciudades) {
      const key = `tunel:${Math.min(m.actual, c.id)}:${Math.max(m.actual, c.id)}`;
      if (c.id === m.actual || this.linea(m.actual, c.id) || (this.espera[key] ?? 0) > anio) continue;
      const hoy = m.diasEntre(m.actual, c.id);
      const crudo = this.crudos(m.actual, c.id);
      const luego = diasViaje(crudo, "vapor");
      if (crudo < K.diasMin || luego >= hoy) continue;
      const k = this.costo(crudo);
      if (sim.stock.stone < k.piedra || sim.stock.ore < k.mena) continue;
      const id = sim.addCard({
        title: corto(T.tunelTitulo(c.nombre), TITULO_MAX), text: corto(T.tunel(c.nombre, hoy, luego, k.piedra, k.mena, k.obra), TEXTO_MAX),
        options: [...T.tunelOps], gravity: "buena", cause: T.tunelPorque, auto: 1, source: "tren:tunel",
      });
      this.cartas.push({ card: id, en: m.actual, c: c.id, ...k });
      this.version++;
      return;
    }
  }

  choose(card: number, option: number): boolean {
    const i = this.cartas.findIndex((x) => x.card === card);
    if (i < 0) return false;
    const x = this.cartas[i];
    this.cartas.splice(i, 1);
    const m = this.m, sim = this.sim;
    this.version++;
    if (!m || !m.entry(x.c)) return true;
    const key = `tunel:${Math.min(m.actual, x.c)}:${Math.max(m.actual, x.c)}`;
    if (option === 0 && sim.stock.stone >= x.piedra && sim.stock.ore >= x.mena) {
      sim.stock.stone -= x.piedra;
      sim.stock.ore -= x.mena;
      this.lineas.push({ a: m.actual, b: x.c, fin: sim.tick + x.obra * DIA, hecho: 0, hiloFin: -1, hilo: 0 });
    } else this.espera[key] = Math.floor(sim.tick / TICKS_PER_YEAR) + K.esperaAnios;
    return true;
  }

  /** Una noticia de una ciudad unida por el hilo: carta ya, con su "¿Por qué?"; la primera, a la crónica. */
  noticiaHilo(c: Ciudad, titulo: string, texto: string, gravedad: string): void {
    this.sim.addCard({ title: titulo, text: texto, options: [], gravity: gravedad as "buena" | "mala" | "neutra", cause: T.porqueHilo(c.nombre), source: "tren:hilo" });
    if (!this.primera) {
      this.primera = 1;
      this.registrar();
      this.cronica(c.id, T.cronicaPrimeraPalabra(titulo));
    }
    this.hecho("telegrafo:noticia", c.id, titulo);
    this.version++;
  }

  // ------------------------------------------------------------------ bloque

  serialize(): ArrayBuffer {
    const d: TrenBlob = this.m?.durmiendo
      ? { f: TREN_FORMAT, stub: 1 }
      : { f: TREN_FORMAT, k: [...this.dado], l: this.lineas, ca: this.cartas, es: this.espera, est: this.est, o: this.oidos, r: this.rumores, p: this.primera, at: this.atrasos };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(d: TrenBlob): void {
    if (d.stub) return;
    this.dado = new Set(d.k ?? []);
    this.lineas = d.l ?? [];
    this.cartas = d.ca ?? [];
    this.espera = d.es ?? {};
    this.est = d.est ?? -1;
    this.oidos = d.o ?? [];
    this.rumores = d.r ?? [];
    this.primera = d.p ?? 0;
    this.atrasos = d.at ?? 0;
  }
}

export interface TrenBlob {
  f: number;
  stub?: number;
  k?: string[];
  l?: Linea[];
  ca?: CartaTren[];
  es?: Record<string, number>;
  est?: number;
  o?: number[];
  r?: string[];
  p?: 0 | 1;
  at?: number;
}

export function parseTrenBlob(buf: ArrayBuffer): TrenBlob {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as TrenBlob;
  if (!d || typeof d !== "object" || d.f !== TREN_FORMAT) throw new Error("tren: bloque dañado o de otro formato");
  return d;
}

const modules = new WeakMap<Sim, TrenModule>();

export function trenOf(sim: Sim): TrenModule | undefined {
  return modules.get(sim);
}

/**
 * Instala el tren después de todo lo de la fase 10 (encadena el gancho de días y las causas del apego de la liga, y su
 * línea del 🏘 Pueblo). Sin pueblo, nada.
 */
export function installTren(sim: Sim): TrenModule | null {
  const blob = sim.restoreBlobs?.[TREN_BLOB];
  if (blob) delete sim.restoreBlobs![TREN_BLOB];
  const m = ciudadesOf(sim);
  if (!m) return null;
  BLOQUES_DEL_PUEBLO.add(TREN_BLOB);
  const mod = new TrenModule(sim);
  if (blob) {
    const d = parseTrenBlob(blob);
    if (!d.stub) {
      mod.restore(d);
      mod.registrar();
    }
  }
  modules.set(sim, mod);
  encadenarCamino(sim, (a, b, _d, antes) => mod.dias(a, b, antes));
  encadenarApego(sim, (c, dias, antes) => mod.causas(c, dias, antes));
  // Las noticias de una ciudad unida por el hilo llegan el mismo día (envuelve la instancia; sin hilo, lo de siempre).
  const noticia = m.noticia.bind(m);
  m.noticia = (c, titulo, texto, gravedad) => {
    if (c.id !== m.actual && mod.telegrafoEntre(c.id, m.actual)) mod.noticiaHilo(c, titulo, texto, gravedad);
    else noticia(c, titulo, texto, gravedad);
  };
  const base = m.indepHook;
  m.indepHook = {
    causas: (c) => base?.causas(c) ?? [],
    fila: (c) => {
      const a = base?.fila(c) ?? null, b = mod.fila(c);
      return a && b ? `${a} · ${b}` : (a ?? b);
    },
    vista: (v) => base?.vista(v),
    noIr: (id) => base?.noIr(id) ?? null,
  };
  const g = ganchosIndustria(sim);
  g.tren = {
    dias: (c) => (mod.activo() ? m.diasEntre(m.actual, c) : null),
    telegrafo: (c) => mod.telegrafoEntre(c, m.actual) && c !== m.actual,
  };
  g.pruebas.set("rayo_telegrafo", () => {
    const l = mod.lineas.find((x) => x.hilo);
    return l ? { ok: true, linea: T.cronicaHilo(m.entry(l.a)?.nombre ?? "?", m.entry(l.b)?.nombre ?? "?") } : { ok: false, linea: "Ningún hilo de telégrafo une dos ciudades todavía." }; // eras jugables: la línea de lo que falta
  });
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") mod.choose(cmd.card, cmd.option);
  });
  // El tope de doce: la carta "No hay expedición" de las ciudades ya dice el tope de la era; el tren agrega por qué no
  // lo sube.
  sim.onCommand("ciudad", (_s, cmd: Command) => {
    if (cmd.type !== "ciudad" || cmd.act !== "expedicion" || !mod.activo() || m.ciudades.length < CIUDADES_TOPE_INDUSTRIA) return;
    const k = [...sim.cards].reverse().find((x) => x.tick === sim.tick && x.title === "No hay expedición");
    if (k && !k.text.endsWith(T.topeTren)) {
      k.text += T.topeTren;
      k.cause += T.topeTren;
    }
  });
  sim.addSystem({ name: "tren", period: DIA, offset: OFFSET, run: () => mod.run() });
  return mod;
}
