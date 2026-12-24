/**
 * Fase 10, tramo 10e: la red de ciudades (docs/diseno.md, "Varias ciudades y mapas grandes", "Por era"; ficha 10e de
 * "Fase 10: tramos paralelos y sus contratos"; decisión "Fase 10, tramo 10e").
 *  - **Ciudades libres** (Gremios, o desde "Los del camino largo"): una hija tibia o díscola pide gobernarse sola. Si se
 *    le concede, no paga tributo ni recibe encargo, su apego suma "Ciudad libre: se gobierna sola" y cada estación su
 *    liga pide algo (acuñar aparte, grano para sus artesanos, sus propias leyes): Conceder / Negociar / No. Cada "No"
 *    suma ganas de irse (por dificultad, `ligaGanasPct`) que restan a su apego; **pedir no es declararse**: si se va,
 *    se va por el camino de siempre (la ruptura de la 7b y la independencia de la 9e). Acuñar aparte hace liviana la
 *    moneda (Gresham, src/core/mercado/index.ts). Hecho `liga:pide` para 10h.
 *  - **Caminos de túnel** (Hierro): una carta propone cavar el camino entre la ciudad que se mira y otra (piedra y días
 *    de obra); hecho, `diasEntre` de las ciudades da la mitad (`caminoHook` de ciudades/caravanas.ts): viajes,
 *    caravanas, deriva de la lengua y distancia del apego.
 *  - **Cartas rúnicas** (Bronce, con 10c): la causa "Las cartas rúnicas acortan el camino" devuelve la mitad de lo que
 *    resta la distancia (`apegoExtra` de ciudades/apego.ts).
 * Sin conquista (pregunta 12): el vasallaje sigue siendo el de la paz de la 9a.
 *
 * Bloque "liga" (JSON, FORMAT 1) del pueblo, registrado con la primera carta: sin estas claves no existe. El flujo
 * "liga" queda reservado: lo que pide una ciudad libre sale de la estación y de su id, sin azar.
 */
import type { Sim, Command } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { ciudadesOf, BLOQUES_DEL_PUEBLO, tramoDe, type Ciudad, type CiudadesModule } from "../ciudades";
import { apegoExtra, causaCartas, type CausaApego } from "../ciudades/apego";
import { caminoHook, diasPorTunel } from "../ciudades/caravanas";
import { exteriorOf } from "../exterior";
import { LIGA_BLOB, EDADES_FORMAT, PREFIJO_CRONICA_EDADES, ganchosEdades, publicarEdad, type Estatuto } from "../edades/api";
import { edadesDe } from "../../content/edades";
import { LIGA as K, LIGA_TXT as T } from "../../content/mercado";
import { mercadoOf, type MercadoModule } from ".";

const DIA = TICKS_PER_DAY;
/** Justo antes del mercado: la moneda ve si una ciudad acuña aparte desde el mismo día. */
const OFFSET = TICKS_PER_DAY - 411;
const TITULO_MAX = 32;
const TEXTO_MAX = 230;
const CAUSA_MAX = 120;
const corto = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);

export const PEDIDOS_LIGA = ["acunar", "comida", "leyes"] as const;
export type PedidoLiga = (typeof PEDIDOS_LIGA)[number];

/** Una ciudad libre. */
export interface Libre {
  c: number;
  desde: number;
  ganas: number;
  /** Acuña su propia moneda (1) y tiene sus leyes de mercado (1). */
  aparte: 0 | 1;
  leyes: 0 | 1;
  /** Ya avisó que habla de irse. */
  irse: 0 | 1;
  pedidos: number;
}

export interface Tunel {
  a: number;
  b: number;
  fin: number;
  hecho: 0 | 1;
}

interface CartaLiga {
  card: number;
  en: number;
  k: "libre" | "pide" | "tunel";
  c: number;
  ops: string[];
  que?: PedidoLiga;
  piedra?: number;
  obra?: number;
}

export class Liga {
  libres: Libre[] = [];
  tuneles: Tunel[] = [];
  cartas: CartaLiga[] = [];
  /** "libre:<c>" o "tunel:<a>:<b>" → año desde el que se puede volver a proponer. */
  espera: Record<string, number> = {};
  est = -1;
  version = 0;
  private registrado = false;

  constructor(
    readonly sim: Sim,
    readonly mercado: MercadoModule,
  ) {}

  get m(): CiudadesModule | undefined {
    return ciudadesOf(this.sim);
  }

  get ganasPct(): number {
    return edadesDe(exteriorOf(this.sim)?.dif.id).ligaGanasPct;
  }

  registrar(): void {
    if (this.registrado) return;
    this.registrado = true;
    this.sim.saveHooks.set(LIGA_BLOB, () => this.serialize());
    if (this.est < 0) this.est = Math.floor(this.sim.tick / TICKS_PER_SEASON);
  }

  libre(c: number): Libre | undefined {
    return this.libres.find((x) => x.c === c);
  }

  estatuto(c: number): Estatuto {
    return this.libre(c) ? "libre" : "propia";
  }

  /** La ciudad libre que acuña aparte (su nombre), o null. */
  acunaAparte(): string | null {
    const l = this.libres.find((x) => x.aparte);
    return l ? (this.m?.entry(l.c)?.nombre ?? null) : null;
  }

  tunelesHechos(): number {
    return this.tuneles.filter((t) => t.hecho).length;
  }

  private tunel(a: number, b: number): Tunel | undefined {
    return this.tuneles.find((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a));
  }

  /** Días entre dos ciudades con los túneles hechos (lo consulta `diasEntre`; sin efectos). */
  dias(a: number, b: number, d: number): number {
    return this.tunel(a, b)?.hecho ? diasPorTunel(d) : d;
  }

  /** Lo que la red suma al apego de una ciudad (sin efectos: lo pide `causas` de las ciudades). */
  causas(c: number, dias: number): CausaApego[] {
    const out: CausaApego[] = [];
    if (c !== 0 && this.mercado.abre("cartas")) {
      const leen = (ganchosEdades(this.sim).escrito?.leen(c) ?? 0) > 0;
      const x = causaCartas(dias, leen, T.cCartas);
      if (x) out.push(x);
    }
    const l = this.libre(c);
    if (l) {
      out.push({ k: "favor", label: T.cAutonomia, v: K.autonomia });
      const g = Math.min(K.ganasTope, Math.floor(l.ganas / K.ganasDiv));
      if (g > 0) out.push({ k: "favor", label: T.cNegado, v: -g });
    }
    return out;
  }

  /** La línea de la fila del 🏘 Pueblo (o null). */
  fila(c: Ciudad): string | null {
    const out: string[] = [];
    const l = this.libre(c.id);
    if (l) out.push(T.fila(l.ganas));
    const m = this.m;
    if (m) {
      const t = this.tunel(m.actual, c.id);
      if (t) out.push(t.hecho ? T.tunelHecho(c.nombre, m.diasEntre(m.actual, c.id)) : T.tunelObra(c.nombre, Math.max(1, Math.ceil((t.fin - this.sim.tick) / DIA))));
    }
    return out.length ? out.join(" · ") : null;
  }

  private activo(): boolean {
    return this.registrado || this.mercado.abre("ciudad_libre") || this.mercado.abre("camino_tunel");
  }

  private poner(c: Omit<CartaLiga, "card" | "en">, card: { title: string; text: string; options: string[]; cause: string; auto: number; gravity: "mala" | "neutra" | "buena" }): void {
    this.registrar();
    const id = this.sim.addCard({
      title: corto(card.title, TITULO_MAX), text: corto(card.text, TEXTO_MAX), options: card.options, gravity: card.gravity,
      cause: corto(card.cause, CAUSA_MAX), auto: card.auto, source: `liga:${c.k}`,
    });
    this.cartas.push({ ...c, card: id, en: this.m?.actual ?? 0 });
    this.version++;
  }

  private cronica(c: number, x: string): void {
    const m = this.m;
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: `${PREFIJO_CRONICA_EDADES}liga`, x, ...(m && c !== m.actual && c > 0 ? { c } : {}) });
    m?.anotar(c, x, 2);
  }

  // ------------------------------------------------------------------ la pasada del día

  run(): void {
    const m = this.m;
    if (!m || m.durmiendo || !this.activo()) return;
    this.registrar();
    const sim = this.sim;
    if (this.cartas.length) this.cartas = this.cartas.filter((x) => x.en === m.actual && sim.cards.some((k) => k.id === x.card));
    for (const t of this.tuneles)
      if (!t.hecho && sim.tick >= t.fin) {
        t.hecho = 1;
        this.cronica(t.b, T.cronicaTunel(m.entry(t.a)?.nombre ?? "?", m.entry(t.b)?.nombre ?? "?"));
        this.version++;
      }
    const est = Math.floor(sim.tick / TICKS_PER_SEASON);
    if (est === this.est) return;
    this.est = est;
    const anio = Math.floor(sim.tick / TICKS_PER_YEAR);
    if (this.mercado.abre("ciudad_libre")) {
      this.proponerLibre(m, anio);
      for (const l of this.libres) this.pedir(m, l, est);
    }
    if (this.mercado.abre("camino_tunel")) this.proponerTunel(m, anio);
  }

  private proponerLibre(m: CiudadesModule, anio: number): void {
    if (this.cartas.some((x) => x.k === "libre")) return;
    for (const c of m.ciudades) {
      if (c.id === 0 || this.libre(c.id) || (this.espera[`libre:${c.id}`] ?? 0) > anio) continue;
      const tr = tramoDe(c.apego);
      if (tr !== "tibia" && tr !== "discola") continue;
      this.poner({ k: "libre", c: c.id, ops: ["si", "no"] }, {
        title: T.libreTitulo(c.nombre), text: T.libre(c.nombre), options: [...T.libreOps], cause: T.librePorque(c.nombre, c.apego), auto: 1, gravity: "neutra",
      });
      return;
    }
  }

  private pedir(m: CiudadesModule, l: Libre, est: number): void {
    const c = m.entry(l.c);
    // Una estación sí y otra no (por su id, para que dos ciudades libres no pidan a la vez).
    if (!c || (est + l.c) % 2 !== 0 || this.cartas.some((x) => x.k === "pide" && x.c === l.c)) return;
    // Lo que pide sale de la estación y de su id (sin azar): solo lo que tiene sentido hoy.
    const posibles = PEDIDOS_LIGA.filter((q) => (q === "acunar" ? !!this.mercado.mon && !l.aparte : q === "leyes" ? !l.leyes : m.actual === 0 && l.c !== m.actual));
    if (!posibles.length) return;
    const que = posibles[Math.floor((est + l.c) / 2) % posibles.length];
    this.poner({ k: "pide", c: l.c, ops: ["si", "negocia", "no"], que }, {
      title: T.pideTitulo(c.nombre), text: T.pide[que](c.nombre, K.comidaPide), options: [...T.pideOps], cause: T.pidePorque(l.ganas), auto: 1, gravity: "neutra",
    });
    l.pedidos++;
    publicarEdad(this.sim, { k: "liga:pide", tick: this.sim.tick, persona: -1, casilla: -1, ciudad: l.c, causa: `${c.nombre} pide ${que}` });
  }

  /** Costo del túnel entre la ciudad que se mira y `c` (piedra y días de obra). */
  costoTunel(dias: number): { piedra: number; obra: number } {
    return { piedra: K.tunelPiedra + K.tunelPiedraDia * dias, obra: K.tunelObraDia * dias };
  }

  private proponerTunel(m: CiudadesModule, anio: number): void {
    if (this.cartas.some((x) => x.k === "tunel")) return;
    for (const c of m.ciudades) {
      if (c.id === m.actual || this.tunel(m.actual, c.id) || (this.espera[`tunel:${Math.min(m.actual, c.id)}:${Math.max(m.actual, c.id)}`] ?? 0) > anio) continue;
      const hoy = m.diasEntre(m.actual, c.id);
      if (hoy < 2) continue;
      const k = this.costoTunel(hoy);
      if (this.sim.stock.stone < k.piedra) continue;
      this.poner({ k: "tunel", c: c.id, ops: ["si", "no"], piedra: k.piedra, obra: k.obra }, {
        title: T.tunelTitulo(c.nombre), text: T.tunel(c.nombre, hoy, diasPorTunel(hoy), k.piedra, k.obra), options: [...T.tunelOps], cause: T.tunelPorque, auto: 1, gravity: "buena",
      });
      return;
    }
  }

  // ------------------------------------------------------------------ cartas

  choose(card: number, option: number): boolean {
    const i = this.cartas.findIndex((x) => x.card === card);
    if (i < 0) return false;
    const x = this.cartas[i];
    this.cartas.splice(i, 1);
    const op = x.ops[option] ?? x.ops[x.ops.length - 1];
    const m = this.m;
    const c = m?.entry(x.c);
    const sim = this.sim;
    const anio = Math.floor(sim.tick / TICKS_PER_YEAR);
    this.version++;
    if (!m || !c) return true;
    if (x.k === "libre") {
      if (op === "si") {
        this.libres.push({ c: c.id, desde: sim.tick, ganas: 0, aparte: 0, leyes: 0, irse: 0, pedidos: 0 });
        c.tributo = 0;
        c.encargo = 0;
        this.cronica(c.id, T.cronicaLibre(c.nombre));
      } else {
        c.favor -= 5;
        this.espera[`libre:${c.id}`] = anio + K.esperaAnios;
      }
    } else if (x.k === "pide") {
      const l = this.libre(c.id);
      if (!l) return true;
      if (op === "si" || op === "negocia") {
        l.ganas = Math.max(0, l.ganas - (op === "si" ? K.ganasSi : K.ganasNegocia));
        if (x.que === "acunar" && op === "si") l.aparte = 1;
        if (x.que === "leyes" && op === "si") l.leyes = 1;
        if (x.que === "comida" && c.id !== m.actual) {
          const n = Math.min(Math.floor(sim.stock.food), op === "si" ? K.comidaPide : Math.floor(K.comidaPide / 2));
          if (n > 0) {
            sim.stock.food -= n;
            m.intercambio(c.id, { comida: n, piedra: 0 }, { comida: 0, piedra: 0 }, n, 0);
          }
        }
      } else {
        l.ganas += Math.floor((K.ganasNo * this.ganasPct) / 100);
        if (l.ganas >= K.ganasIrse && !l.irse) {
          l.irse = 1;
          sim.addCard({ title: corto(T.irseTitulo(c.nombre), TITULO_MAX), text: corto(T.irse(c.nombre), TEXTO_MAX), options: [], gravity: "mala", cause: corto(T.pidePorque(l.ganas), CAUSA_MAX), source: "liga:irse" });
        }
      }
    } else if (x.k === "tunel") {
      const key = `tunel:${Math.min(m.actual, c.id)}:${Math.max(m.actual, c.id)}`;
      if (op === "si" && sim.stock.stone >= (x.piedra ?? 0)) {
        sim.stock.stone -= x.piedra ?? 0;
        this.tuneles.push({ a: m.actual, b: c.id, fin: sim.tick + (x.obra ?? 1) * DIA, hecho: 0 });
      } else this.espera[key] = anio + K.esperaAnios;
    }
    return true;
  }

  // ------------------------------------------------------------------ bloque

  serialize(): ArrayBuffer {
    const d: LigaBlob = this.m?.durmiendo
      ? { f: EDADES_FORMAT, stub: 1 }
      : { f: EDADES_FORMAT, l: this.libres, t: this.tuneles, ca: this.cartas, es: this.espera, est: this.est };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(d: LigaBlob): void {
    if (d.stub) return;
    this.libres = d.l ?? [];
    this.tuneles = d.t ?? [];
    this.cartas = d.ca ?? [];
    this.espera = d.es ?? {};
    this.est = d.est ?? -1;
  }
}

export interface LigaBlob {
  f: number;
  stub?: number;
  l?: Libre[];
  t?: Tunel[];
  ca?: CartaLiga[];
  es?: Record<string, number>;
  est?: number;
}

export function parseLigaBlob(buf: ArrayBuffer): LigaBlob {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as LigaBlob;
  if (!d || typeof d !== "object" || d.f !== EDADES_FORMAT) throw new Error("liga: bloque dañado o de otro formato");
  return d;
}

const modules = new WeakMap<Sim, Liga>();

export function ligaOf(sim: Sim): Liga | undefined {
  return modules.get(sim);
}

/** Instala la liga después del mercado (y de la independencia: encadena su línea del 🏘 Pueblo). Sin pueblo, nada. */
export function installLiga(sim: Sim): Liga | null {
  const blob = sim.restoreBlobs?.[LIGA_BLOB];
  if (blob) delete sim.restoreBlobs![LIGA_BLOB];
  const mer = mercadoOf(sim);
  const m = ciudadesOf(sim);
  if (!mer || !m) return null;
  BLOQUES_DEL_PUEBLO.add(LIGA_BLOB);
  const mod = new Liga(sim, mer);
  if (blob) {
    const d = parseLigaBlob(blob);
    if (!d.stub) {
      mod.restore(d);
      mod.registrar();
    }
  }
  modules.set(sim, mod);
  mer.liga = mod;
  caminoHook.set(sim, (a, b, d) => mod.dias(a, b, d));
  apegoExtra.set(sim, (c, dias) => mod.causas(c, dias));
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
  sim.onCommand("choose", (_s, cmd: Command) => {
    if (cmd.type === "choose") mod.choose(cmd.card, cmd.option);
  });
  sim.addSystem({ name: "liga", period: DIA, offset: OFFSET, run: () => mod.run() });
  return mod;
}
