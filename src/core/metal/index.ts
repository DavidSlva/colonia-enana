/**
 * Fase 10, tramo 10a: el Bronce en el núcleo (ficha 10a de docs/diseno.md; contrato en src/core/edades/api.ts).
 *
 * La carbonera que duerme la leña (carbonera.ts), el horno de fundir con su fuelle, molde y escoria (fundir.ts), el
 * fuego contra la roca (marca `Mark.FuegoRoca`), las cuentas de cobre martillado y las herramientas de metal de la
 * elaboración (colar, desgastar, refundir). Números y textos en src/content/metal.ts.
 *
 * Activo solo desde que la colonia sabe algo de esto (`carbonera`, `cobre_frio`, `fuego_roca`, `fundicion`): antes
 * no guarda bloque, no pide flujos de azar y no toca nada (una partida sin el Bronce da el mismo `stateHash`). Lo
 * que no se guarda (métricas del saber, el gancho `sirve`, los trabajos) se instala siempre: solo consulta.
 *
 * Bloque "metal" (JSON, FORMAT 1). Flujos "metal" (la colada) y "carbonera" (si arde), pedidos al primer uso.
 */
import type { Sim, Command } from "../sim";
import type { SystemsState } from "../systems/state";
import { Activity, Tier } from "../agents";
import { Mat, MATERIAL_DEFS } from "../materials";
import { Mark, Tile, TILE_INFO } from "../map";
import { TICKS_PER_DAY } from "../calendar";
import { TICKS_POR_HORA } from "../guerra/api";
import { METAL_BLOB, EDADES_FORMAT, ganchosEdades, publicarEdad, type HechoEdad, type PruebaMedida } from "../edades/api";
import { saberOf } from "../saber";
import { stoneAgeOf } from "../systems/stoneage";
import { vistaOf, OBJ_CARBONERA, OBJ_HORNO_FUNDIR, OBJ_MOLDE, OBJ_FUELLE, OBJ_ESCORIAL, type Objeto } from "../systems/vista";
import { aireOf } from "../systems/aire";
import { elaboracionOf } from "../elaboracion";
import { JOB_CARBONERA, JOB_FUNDIR, JOB_SOPLAR, JOB_FUEGO_ROCA } from "../systems/worktypes";
import { completeJob, cancelJob } from "../systems/jobs";
import { HechoTipo } from "../cronica/api";
import { firstNameOf } from "../names";
import { edadesDe, type EdadesDificultad } from "../../content/edades";
import { DESCUBRIMIENTOS, SABER_FUTURO } from "../../content/saber";
import { MATERIALES, MAT_BRONCE, MAT_COBRE, MAT_BRONCE_GRIS, Forma } from "../../content/formas";
import {
  METAL, CUENTAS_CADA, CUENTAS_MAX, FUEGO_ROCA_PCT, ROCA_DURA, FUEGO_ROCA_LENA, FUEGO_ROCA_HUMEA_H, HUMO_FUEGO_ROCA,
  TANDA_MENA, REFUNDE_MITADES, PIDE_LA_FUNDICION,
} from "../../content/metal";
import { carboneraHora, carboneraDia, carboneraTerminar, carboneraTarjeta, carboneraHumo } from "./carbonera";
import { fundirHora, fundirTerminar, soplarTerminar, fundirTarjeta, fundirHumo, fundirElegir } from "./fundir";

export const METAL_FORMAT = 1;
const HORA = TICKS_POR_HORA;

/** Una carbonera encendida (las apagadas no se guardan: el objeto queda con n = 4). */
export interface Carbonera { i: number; inicio: number; cuidadaHasta: number; lena: number; carbonero: number; negro: number }
/** La tanda del horno: metal ("cobre" | "bronce" | "bronce_gris"), quién funde y sopla, y cuándo termina (-1 sin empezar). */
export interface Tanda { metal: MetalTanda; quien: number; sopla: number; inicio: number; fin: number }
export type MetalTanda = "cobre" | "bronce" | "bronce_gris";

interface MetalBlob {
  f: number;
  carb: Carbonera[];
  lenaD: number;
  ling: Record<MetalTanda, number>;
  mit: Record<MetalTanda, number>;
  menaU: number;
  grisU: number;
  estU: number;
  estC: number;
  horno: number;
  tanda: Tanda | null;
  escoria: number;
  tandas: number;
  arb0: number;
  talado: number;
  ralea: number;
  carta: number;
  cartaHasta: number;
  gris: [number, number][];
  roca: [number, number][];
  cuentas: number;
  dicho: string[];
}

const modules = new WeakMap<Sim, MetalModule>();
/** El metal de una partida (undefined si no se instaló). */
export function metalOf(sim: Sim): MetalModule | undefined {
  return modules.get(sim);
}

const IDX = new Map(DESCUBRIMIENTOS.map((d, i) => [d.id, i]));
const MAT_DE: Record<MetalTanda, number> = { cobre: MAT_COBRE, bronce: MAT_BRONCE, bronce_gris: MAT_BRONCE_GRIS };
const TANDA_DE_MAT = new Map<number, MetalTanda>([[MAT_COBRE, "cobre"], [MAT_BRONCE, "bronce"], [MAT_BRONCE_GRIS, "bronce_gris"]]);
/** Las formas que se cuelan de metal (las herramientas de la mano que cortan o pican). */
const DE_METAL = new Set<number>([Forma.Pico, Forma.Azada, Forma.Hoz, Forma.Lanza]);

export class MetalModule {
  activo = false;
  carb: Carbonera[] = [];
  /** Leña dormida guardada (carbón de leña). */
  lenaDormida = 0;
  lingotes: Record<MetalTanda, number> = { cobre: 0, bronce: 0, bronce_gris: 0 };
  /** Mitades de lingote de lo refundido (dos mitades, un lingote). */
  mitades: Record<MetalTanda, number> = { cobre: 0, bronce: 0, bronce_gris: 0 };
  /** Lo gastado de lo picado (`sim.mined`): mena de cobre, de la veta gris y estaño; estaño traído de afuera. */
  menaUsada = 0;
  grisUsada = 0;
  estanoUsado = 0;
  estanoTraido = 0;
  horno = -1;
  tanda: Tanda | null = null;
  escoria = 0;
  tandas = 0;
  /** Árboles al activarse y talados para las carboneras (bosque raleado). */
  arboles0 = -1;
  talado = 0;
  raleaDicho = 0;
  /** Carta de la fundición pendiente (id) y hasta cuándo no se vuelve a proponer. */
  carta = -1;
  cartaHasta = 0;
  /** Tandas de bronce gris con humo sin tiro, por persona. */
  gris = new Map<number, number>();
  /** Roca que humea tras el fuego: casilla → tick hasta el que humea. */
  roca = new Map<number, number>();
  cuentas = 0;
  /** Avisos de una vez ("primera_carbonera", "veta_gris"…). */
  dicho = new Set<string>();
  version = 0;
  readonly dif: EdadesDificultad;

  constructor(readonly sim: Sim, readonly st: SystemsState, dificultad?: string) {
    this.dif = edadesDe(dificultad);
  }

  // ---------------------------------------------------------------- lo que se lee

  saber() {
    return saberOf(this.sim);
  }
  sabe(key: string): boolean {
    return this.sim.saber?.unlocked(key) === true;
  }
  /** ¿La persona `p` sabe el descubrimiento `id`? */
  conoce(p: number, id: string): boolean {
    const d = IDX.get(id);
    const s = this.saber();
    return d !== undefined && !!s && p >= 0 && s.knows(p, d);
  }
  /** Portadores vivos (N0) de `id`, por número de persona. */
  portadores(id: string): number[] {
    const ag = this.sim.agents;
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ag.nameId[a];
      if (this.conoce(p, id)) out.push(p);
    }
    return out.sort((x, y) => x - y);
  }
  nombre(p: number): string {
    return p >= 0 ? firstNameOf(this.sim.names[p] ?? "") || "Alguien" : "";
  }
  nombreCompleto(p: number): string {
    return p >= 0 ? (this.sim.names[p] ?? "Alguien") : "Alguien";
  }
  /** Mena de cobre picada y sin fundir. */
  mena(): number {
    return Math.max(0, (this.sim.mined[Mat.Cobre] ?? 0) - this.menaUsada);
  }
  /** Mena de la veta gris (el cobre que huele a ajo) picada y sin fundir. */
  menaGris(): number {
    return Math.max(0, (this.sim.mined[Mat.CobreGris] ?? 0) - this.grisUsada);
  }
  /** Estaño a mano: lo picado más lo traído, menos lo gastado. */
  estano(): number {
    return Math.max(0, (this.sim.mined[Mat.Estano] ?? 0) + this.estanoTraido - this.estanoUsado);
  }
  lingotesTotal(): number {
    return this.lingotes.cobre + this.lingotes.bronce + this.lingotes.bronce_gris;
  }
  /** Leña de la hoguera (la de la Edad de Piedra). */
  lena(): number {
    return stoneAgeOf(this.sim)?.fuel ?? 0;
  }
  gastarLena(n: number): boolean {
    const sa = stoneAgeOf(this.sim);
    if (!sa || sa.fuel < n) return false;
    sa.fuel -= n;
    return true;
  }
  objeto(t: number): Objeto | undefined {
    return vistaOf(this.sim)?.objeto(t);
  }
  /** El flujo de azar de la colada (pedido al primer uso: antes no existe y no entra en la huella). */
  rng(name: "metal" | "carbonera") {
    return this.sim.stream(name);
  }

  // ---------------------------------------------------------------- lo que se anota

  publicar(k: HechoEdad, persona: number, casilla: number, causa: string): void {
    publicarEdad(this.sim, { k, tick: this.sim.tick, persona, casilla, ciudad: 0, causa });
  }
  cronica(s: string, x: string, a: number, i: 1 | 2 | 3 = 2): void {
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i, a: a >= 0 ? a : undefined, s: `edad:${s}`, x });
  }
  /** Un aviso que se dice una sola vez por partida. */
  unaVez(k: string): boolean {
    if (this.dicho.has(k)) return false;
    this.dicho.add(k);
    return true;
  }
  /** El momento de primera vez del saber `id` (vista.ts), con el colono de la persona `p` o el más cercano. */
  primeraVez(id: string, p: number, pos: number): void {
    const a = p >= 0 ? (this.saber()?.agentOf(p) ?? -1) : -1;
    vistaOf(this.sim)?.usar(id, a, pos);
  }

  // ---------------------------------------------------------------- activación

  /** Desde ahora el metal tiene estado que guardar (bloque "metal"). */
  activar(): void {
    if (this.activo) return;
    this.activo = true;
    const sim = this.sim;
    sim.saveHooks.set(METAL_BLOB, () => this.serialize());
    const el = elaboracionOf(sim);
    if (el)
      el.metal = {
        tomar: (f) => this.tomar(f),
        refundir: (mat) => this.refundir(mat),
        extra: (mat) => this.extra(mat),
        esMetal: (mat) => TANDA_DE_MAT.has(mat),
      };
    const ai = aireOf(sim);
    if (ai) ai.fuentesExtra = () => this.fuentesHumo();
    this.version++;
  }

  /** ¿Hay algo del Bronce que la colonia sepa? (lo mira una vez por día hasta activarse). */
  private debeActivar(): boolean {
    return this.sabe("carbonera") || this.sabe("cobre_frio") || this.sabe("fuego_roca") || this.sabe("fundicion");
  }

  // ---------------------------------------------------------------- el tiempo

  hora(): void {
    if (!this.activo) return;
    carboneraHora(this);
    fundirHora(this);
    this.rocaHora();
  }

  dia(): void {
    if (!this.activo) {
      if (!this.debeActivar()) return;
      this.activar();
    }
    carboneraDia(this);
    this.cuentasDia();
    // "No sirve todavía": se vuelve a mirar cada día (el estaño que no hay, la mena que falta).
    const s = this.saber();
    if (s) for (const id of ["fundicion", "bronce"]) s.mirarSirve(id);
  }

  // ---------------------------------------------------------------- cuentas de cobre (cobre_frio)

  private cuentasDia(): void {
    if (!this.sabe("cobre_frio") || this.mena() < 1) return;
    const quiere = Math.min(CUENTAS_MAX, Math.ceil(this.sim.agents.livingDetailed() / CUENTAS_CADA));
    if (this.cuentas >= quiere) return;
    const ps = this.portadores("cobre_frio");
    if (!ps.length) return;
    const p = ps[this.cuentas % ps.length];
    this.menaUsada++;
    this.cuentas++;
    this.sim.say(METAL.cuentas.hecha(this.nombre(p)));
    this.sim.people?.addThought(p, "creo_algo");
    this.primeraVez("cobre_frio", p, this.horno >= 0 ? this.horno : -1);
    this.version++;
  }

  // ---------------------------------------------------------------- fuego contra la roca

  /** Tiempo de la casilla con fuego: en roca dura, FUEGO_ROCA_PCT % de picarla; en la blanda, lo mismo. */
  tiempoFuego(t: number): number {
    const m = this.sim.map;
    const dig = m.digTimeAt(t);
    const dura = (MATERIAL_DUREZA[m.mats[t]] ?? 100) >= ROCA_DURA;
    return Math.max(1, dura && this.lena() >= FUEGO_ROCA_LENA ? Math.floor((dig * FUEGO_ROCA_PCT) / 100) : dig);
  }

  /** Terminó el fuego en `t`: la roca rajada se saca como si se hubiera picado, y humea unas horas. */
  fuegoTerminar(t: number, a: number): void {
    const sim = this.sim;
    const m = sim.map;
    if (m.marks[t] !== Mark.FuegoRoca || !TILE_INFO[m.tiles[t]].solid) {
      if (m.marks[t] === Mark.FuegoRoca) m.clearMark(t);
      return;
    }
    const p = sim.agents.nameId[a];
    const conFuego = this.gastarLena(FUEGO_ROCA_LENA);
    if (conFuego) {
      this.roca.set(t, sim.tick + FUEGO_ROCA_HUMEA_H * HORA);
      if (this.unaVez("fuego_roca")) {
        sim.say(METAL.fuegoRoca.hecho(this.nombre(p)));
        this.cronica("fuego_roca", METAL.fuegoRoca.cronica(this.nombreCompleto(p)), p, 1);
      }
      this.primeraVez("fuego_roca", p, t);
    } else if (this.unaVez("fuego_roca_sin_lena")) sim.say(METAL.fuegoRoca.sinLena);
    // La roca se saca con lo de siempre (cuenta de lo picado, piedra, pensamientos): como un Excavar ya hecho.
    m.setMark(t, Mark.Dig);
    const id = this.st.jobs.create(t, Mark.Dig);
    if (id >= 0) completeJob(sim, this.st, id, a);
    this.version++;
  }

  private rocaHora(): void {
    const now = this.sim.tick;
    for (const [i, hasta] of this.roca) if (hasta <= now) this.roca.delete(i);
    // Los fuegos cuya marca se quitó: el trabajo se cancela (el tablero no los valida: no son marcas de 1 a 7).
    const jobs = this.st.jobs;
    const m = this.sim.map;
    for (let id = 0; id < jobs.high; id++) {
      const t = jobs.target[id];
      if (t >= 0 && jobs.kind[id] === JOB_FUEGO_ROCA && m.marks[t] !== Mark.FuegoRoca) {
        cancelJob(this.sim, this.st, id);
        jobs.gen++;
      }
    }
  }

  // ---------------------------------------------------------------- humo (aire.ts)

  fuentesHumo(): [number, number][] {
    const out: [number, number][] = [];
    carboneraHumo(this, out);
    fundirHumo(this, out);
    for (const i of this.roca.keys()) out.push([i, HUMO_FUEGO_ROCA]);
    return out;
  }

  // ---------------------------------------------------------------- la elaboración

  /** Un lingote para la forma `f`: el mejor metal guardado (bronce, bronce gris, cobre). -1 si no hay o no se cuela. */
  tomar(f: number): number {
    if (!DE_METAL.has(f)) return -1;
    for (const k of ["bronce", "bronce_gris", "cobre"] as const) {
      if (this.lingotes[k] > 0) {
        this.lingotes[k]--;
        this.version++;
        return MAT_DE[k];
      }
    }
    return -1;
  }
  /** La herramienta de metal rota vuelve al horno: media de lingote. */
  refundir(mat: number): void {
    const k = TANDA_DE_MAT.get(mat);
    if (!k) return;
    this.mitades[k] += REFUNDE_MITADES;
    while (this.mitades[k] >= 2) {
      this.mitades[k] -= 2;
      this.lingotes[k]++;
    }
    this.version++;
  }
  extra(mat: number): string | null {
    if (!TANDA_DE_MAT.has(mat)) return null;
    return METAL.pieza.extra(MATERIALES[mat].nombre, this.sabe("fundicion"));
  }

  // ---------------------------------------------------------------- "no sirve todavía" (SaberEdadesHook)

  sirve(id: string): string | null {
    if (id === "bronce" && this.estano() < 1 && this.lingotes.bronce === 0) return METAL.noSirve.bronce;
    if (id === "fundicion" && this.mena() < TANDA_MENA && this.menaGris() < TANDA_MENA && this.lingotesTotal() === 0 && this.tandas === 0) return METAL.noSirve.fundicion;
    return null;
  }

  // ---------------------------------------------------------------- prueba del paso al Bronce

  /**
   * "Mena de cobre vista y una fundición" (`PASO_BRONCE`): alguna vez se picó mena de cobre y el horno de fundir está
   * levantado (o ya fundió). Si falta, la línea dice qué, en palabras. Solo lee.
   */
  pruebaFundicion(): PruebaMedida {
    const P = METAL.prueba;
    const vista = (this.sim.mined[Mat.Cobre] ?? 0) + (this.sim.mined[Mat.CobreGris] ?? 0) > 0;
    const horno = this.horno >= 0 || this.tandas > 0;
    if (vista && horno) return { ok: true, linea: P.hecha(this.tandas) };
    const falta: string[] = [];
    if (!vista) falta.push(P.sinMena);
    if (!this.sabe("fundicion")) falta.push(P.noSaben(PIDE_LA_FUNDICION.filter((id) => this.saber()?.has(id) !== true).map((id) => DESCUBRIMIENTOS[IDX.get(id)!].name)));
    else if (!horno) falta.push(this.sim.tick < this.cartaHasta ? P.dijeronNo : P.sinHorno);
    return { ok: false, linea: P.falta(falta) };
  }

  // ---------------------------------------------------------------- tarjetas (vista.ts)

  tarjeta(o: Objeto): { titulo: string; texto: string } | null {
    if (o.t === OBJ_CARBONERA) return carboneraTarjeta(this, o);
    if (o.t === OBJ_HORNO_FUNDIR || o.t === OBJ_FUELLE || o.t === OBJ_MOLDE || o.t === OBJ_ESCORIAL) return fundirTarjeta(this, o);
    return null;
  }

  // ---------------------------------------------------------------- órdenes y cartas

  orden(c: Command): void {
    if (c.type !== "metal") return;
    if (c.op === "fuego_roca") {
      if (!this.sabe("fuego_roca")) {
        this.sim.say(METAL.fuegoRoca.noSaben);
        return;
      }
      const m = this.sim.map;
      if (!Number.isInteger(c.z) || c.z < 0 || c.z >= m.d) return;
      let n = 0;
      for (let y = Math.max(0, Math.min(c.y0, c.y1)); y <= Math.min(m.h - 1, Math.max(c.y0, c.y1)); y++)
        for (let x = Math.max(0, Math.min(c.x0, c.x1)); x <= Math.min(m.w - 1, Math.max(c.x0, c.x1)); x++) {
          const i = m.idx(x, y, c.z);
          if (TILE_INFO[m.tiles[i]].solid && TILE_INFO[m.tiles[i]].digTime > 0 && m.tiles[i] !== Tile.Soil) {
            m.setMark(i, Mark.FuegoRoca);
            n++;
          }
        }
      if (n) this.activar();
    } else if (c.op === "estano") {
      // Estaño traído (caravana, trato): lo suma quien lo trae (comercio, pruebas).
      this.estanoTraido += Math.max(0, Math.floor(c.n ?? 0));
      this.version++;
    }
  }

  choose(card: number, option: number): void {
    if (card !== this.carta) return;
    fundirElegir(this, option);
  }

  // ---------------------------------------------------------------- guardar

  serialize(): ArrayBuffer {
    const b: MetalBlob = {
      f: METAL_FORMAT,
      carb: this.carb.map((c) => ({ ...c })),
      lenaD: this.lenaDormida,
      ling: { ...this.lingotes },
      mit: { ...this.mitades },
      menaU: this.menaUsada,
      grisU: this.grisUsada,
      estU: this.estanoUsado,
      estC: this.estanoTraido,
      horno: this.horno,
      tanda: this.tanda ? { ...this.tanda } : null,
      escoria: this.escoria,
      tandas: this.tandas,
      arb0: this.arboles0,
      talado: this.talado,
      ralea: this.raleaDicho,
      carta: this.carta,
      cartaHasta: this.cartaHasta,
      gris: [...this.gris].sort((x, y) => x[0] - y[0]),
      roca: [...this.roca].sort((x, y) => x[0] - y[0]),
      cuentas: this.cuentas,
      dicho: [...this.dicho].sort(),
    };
    return new TextEncoder().encode(JSON.stringify(b)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const b = parseMetalBlob(buf);
    const n = (v: unknown, d = 0) => (Number.isInteger(v) ? (v as number) : d);
    const met = (r: Record<string, unknown> | undefined) => ({ cobre: Math.max(0, n(r?.cobre)), bronce: Math.max(0, n(r?.bronce)), bronce_gris: Math.max(0, n(r?.bronce_gris)) });
    this.carb = (b.carb ?? []).filter((c) => c && Number.isInteger(c.i)).map((c) => ({ i: c.i, inicio: n(c.inicio), cuidadaHasta: n(c.cuidadaHasta), lena: n(c.lena), carbonero: n(c.carbonero, -1), negro: n(c.negro) }));
    this.lenaDormida = Math.max(0, n(b.lenaD));
    this.lingotes = met(b.ling);
    this.mitades = met(b.mit);
    this.menaUsada = n(b.menaU);
    this.grisUsada = n(b.grisU);
    this.estanoUsado = n(b.estU);
    this.estanoTraido = n(b.estC);
    this.horno = n(b.horno, -1);
    const t = b.tanda;
    this.tanda = t && (t.metal === "cobre" || t.metal === "bronce" || t.metal === "bronce_gris") ? { metal: t.metal, quien: n(t.quien, -1), sopla: n(t.sopla, -1), inicio: n(t.inicio, -1), fin: n(t.fin, -1) } : null;
    this.escoria = n(b.escoria);
    this.tandas = n(b.tandas);
    this.arboles0 = n(b.arb0, -1);
    this.talado = n(b.talado);
    this.raleaDicho = n(b.ralea);
    this.carta = n(b.carta, -1);
    this.cartaHasta = n(b.cartaHasta);
    this.gris = new Map((b.gris ?? []).filter((e) => Array.isArray(e)).map((e) => [n(e[0]), n(e[1])]));
    this.roca = new Map((b.roca ?? []).filter((e) => Array.isArray(e)).map((e) => [n(e[0]), n(e[1])]));
    this.cuentas = n(b.cuentas);
    this.dicho = new Set((b.dicho ?? []).filter((x) => typeof x === "string"));
    this.activar();
  }
}

/** Dureza de cada material del mapa (índice de Mat), para el fuego contra la roca. */
const MATERIAL_DUREZA: number[] = [];
for (let k = 0; k < MATERIAL_DEFS.length; k++) MATERIAL_DUREZA[k] = MATERIAL_DEFS[k]?.hardness ?? 100;

/** Lee y valida el bloque (lanza Error si está dañado). */
export function parseMetalBlob(buf: ArrayBuffer): MetalBlob {
  const b = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as MetalBlob;
  if (!b || typeof b.f !== "number") throw new Error("metal: bloque dañado");
  if (b.f > METAL_FORMAT || b.f > EDADES_FORMAT) throw new Error(`metal: formato ${b.f}, este usa el ${METAL_FORMAT}`);
  return b;
}

/**
 * Instala el metal (lo llama registerSystems al final). Los trabajos, la métrica del saber y el gancho `sirve` van
 * siempre; el bloque, los flujos y los ganchos que cambian algo, solo al activarse.
 */
export function installMetal(sim: Sim, st: SystemsState, dificultad?: string): MetalModule {
  const mo = new MetalModule(sim, st, dificultad);
  modules.set(sim, mo);
  const blob = sim.restoreBlobs?.[METAL_BLOB];
  if (blob) {
    mo.restore(blob);
    delete sim.restoreBlobs![METAL_BLOB];
  }
  st.jobs.custom[JOB_CARBONERA] = { ticks: 120, complete: (_id, t, a) => carboneraTerminar(mo, t, a), label: (w) => METAL.carbonera.label(w) };
  st.jobs.custom[JOB_FUNDIR] = { ticks: 150, complete: (_id, t, a) => fundirTerminar(mo, t, a), label: (w) => METAL.fundicion.label(w) };
  st.jobs.custom[JOB_SOPLAR] = { ticks: 100, complete: (_id, t, a) => soplarTerminar(mo, t, a), label: (w) => METAL.fundicion.labelSoplar(w) };
  st.jobs.custom[JOB_FUEGO_ROCA] = { ticks: 300, time: (t) => mo.tiempoFuego(t), complete: (_id, t, a) => mo.fuegoTerminar(t, a), label: (w) => METAL.fuegoRoca.label(w), n1: true };
  // Lo que el saber pregunta (no guarda nada): las métricas de las condiciones y "no sirve todavía".
  const s = saberOf(sim);
  if (s) {
    s.metricaExtra.set("combustible", () => mo.lena() + mo.lenaDormida);
    s.metricaExtra.set("mena_cobre", () => mo.mena() + mo.menaGris());
    s.metricaExtra.set("estano", () => mo.estano());
    s.metricaExtra.set("sin_estano", () => (mo.tandas > 0 && mo.estano() === 0 ? 1 : 0));
  }
  ganchosEdades(sim).saber.push({ sirve: (id) => mo.sirve(id), dormido: () => false });
  // Paso de era (PASO_BRONCE y PASOS_FUTUROS): las pruebas que mide este tramo. Solo leen.
  const pr = ganchosEdades(sim).pruebas;
  pr.set("fundicion", () => mo.pruebaFundicion());
  if (SABER_FUTURO.some((d) => d.id === "hierro")) pr.set("hierro", () => ({ ok: false, linea: METAL.prueba.hierro }));
  // La tarjeta de sus objetos: encadena con la que ya hubiera (criaturas/oficios.ts).
  const vi = vistaOf(sim);
  if (vi) {
    const prev = vi.tarjetaExtraHook;
    vi.tarjetaExtraHook = (o) => mo.tarjeta(o) ?? prev?.(o) ?? null;
  }
  sim.onCommand("metal", (_s, c: Command) => mo.orden(c));
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") mo.choose(c.card, c.option);
  });
  sim.addSystem({ name: "metal-hora", period: HORA, offset: 37, run: () => mo.hora() });
  sim.addSystem({ name: "metal-dia", period: TICKS_PER_DAY, offset: 611, run: () => mo.dia() });
  return mo;
}
