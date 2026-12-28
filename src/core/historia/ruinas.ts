/**
 * Fase 8b: ruinas y artefactos (docs/diseno.md, "Historia previa y mundo exterior (fase 8)", fichas V8B; decisión
 * "Fase 8b: ruinas y artefactos" en docs/decisiones.md).
 *
 *   conRuinas(site, h)   el lugar con las ruinas a 5 celdas o menos (`SiteParams.ruinas`): el generador local las dibuja
 *                        (worldgen.ts, LOCAL_GEN_VERSION 3; world/ruinas-mapa.ts). Lo llaman el worker al empezar, la 7b
 *                        al fundar una ciudad y las pruebas que lo piden.
 *   installRuinas(sim, mod)  lo llama installHistoria. Sin ruinas ni río con algo que traer, no pone sistema.
 *   ruinasOf(sim)        el módulo (estado de cada ruina; `linea(i)` para la ficha de una casilla; `vista()` para la página).
 *
 * Una pasada por día (barata: ≤ 4 ruinas × colonos): quien pasa a VISTA casillas de una ruina la halla (carta, crónica,
 * se sabe en el mapa del mundo); desde entonces se estudia sola (1 punto por día y 2 por colono que anda por ella, hasta
 * 3). Al 25 % y al 60 % cada resto expone su saber (`saber.exponer`, con la ruina como ¿Por qué?); al 35 % salen sus
 * artefactos (pieza con nombre a la vista en la elaboración, o "lo hallado"; la tablilla con deuda pide una decisión que
 * pasa por la cuenta del comercio); al 100 %, el saber perdido que guarda. El lingote del río: con río y algo que el río
 * se llevó cerca (o un pueblo que fundía cerca), al bajar una crecida (agua-obras.ts), una vez.
 * Determinismo: colonos en orden de ranura, ruinas en orden; azar solo de sim.stream("ruinas"). Bloque "ruinas".
 */
import { naceDe } from "../marco/afuera";
import type { Sim } from "../sim";
import { tumboFrase } from "../criaturas/grandes-gen";
import { Activity, Tier } from "../agents";
import { HechoTipo } from "../cronica/api";
import { TICKS_PER_DAY } from "../calendar";
import { worldOf } from "../world";
import type { RuinaLocal, SiteParams } from "../world/site";
import { cajasRuinas, type CajaRuina } from "../world/ruinas-mapa";
import { comercioOf } from "../comercio";
import { saberOf } from "../saber";
import { elaboracionOf } from "../elaboracion";
import { aguaOf } from "../systems/agua";
import { systemsState, pathfinderOf } from "../systems";
import { JOB_EXPLORAR } from "../systems/worktypes";
import { cancelJob } from "../systems/jobs";
import { refreshSpeed } from "../systems/control";
import { FATIGUE_SLEEP } from "../systems/tuning";
import { People } from "../people/people";
import { F, NUM_FACETS } from "../people/data";
import { dateOf } from "../calendar";
import { DESCUBRIMIENTOS } from "../../content/saber";
import { Forma, FORMAS, MATERIALES, NUM_FORMAS, MAT_ARCILLA, MAT_FIBRA, MAT_HUESO, MAT_MADERA, MAT_PIEDRA } from "../../content/formas";
import { CAIDA } from "../../content/caida";
/** Las piezas de la colonia que cayó vuelven si su forma es de las de antes de las armas (herramientas, vasijas, ropa, muebles). */
const ARMAS_HALLADAS = NUM_FORMAS;
import { RUINAS as T, RESTO_TEXTO, TIPO_SITIO, caidaFrase } from "../../content/historia";
import { puebloPropio, ruinasCerca, type ArtefactoPrevio, type HistoriaPrevia, type SitioPrevio } from "./api";
import type { HistoriaModule } from "./index";
import { diosDeSitio, herederos } from "./dioses";
import { agravioFe } from "../dioses";
import { loreOf } from "../lore";
import { tintaDe } from "../dioses/api";
import { DIOSES_ANTES as TD, SANTUARIO } from "../../content/historia-dioses";

/** MD6: lo que pesa en las ganas de guerra de un clan que honra al dios de un santuario profanado (como un agravio de guerra). */
export const PROFANA_FE = 30;

export const RUINAS_BLOB = "ruinas";
const RUINAS_FORMAT = 1;
/** Ruinas a esta distancia (celdas) o menos entran al mapa local; como mucho RUINAS_MAX, las más cercanas. */
export const RUINAS_RADIO = 5;
export const RUINAS_MAX = 4;
/** Casillas desde las que un colono ve los restos (la halla). */
export const VISTA = 8;
/** Puntos de estudio por día: los ratos de la gente, más por colono que anda por la ruina (hasta 3). */
const ESTUDIO_DIA = 1, ESTUDIO_COLONO = 2, ESTUDIO_COLONOS = 3;
/** Umbrales: exposición de los restos, artefactos, exposición otra vez, saber perdido. */
const U_EXPO1 = 25, U_ARTE = 35, U_EXPO2 = 60, U_FIN = 100;
const EXPO_PCT = 25, PERDIDO_PCT = 50;
/** Valor de una deuda vieja en la cuenta de favores del comercio. */
export const DEUDA_VIEJA = 12;
const LINGOTE_MINERAL = 3;
/** Cada cuántos ticks se mira quién anda cerca (12 veces por día: quien pasa de largo también la ve). */
const MIRADA = TICKS_PER_DAY / 12;
/**
 * Cabos de la fase 8 (2026-12-23): ir a mirar. Desde el día EXPLORA_DESDE, fuera del invierno y con comida para
 * EXPLORA_COMIDA días por enano, a media mañana (la mirada EXPLORA_MIRADA del día), el más curioso que esté libre
 * (curiosidad + ganas de aventura ≥ EXPLORA_CURIOSO) va a mirar la ruina sabida más cercana que nadie halló. Una salida
 * a la vez, cada EXPLORA_CADA días como mucho, EXPLORA_INTENTOS por ruina; si en EXPLORA_PLAZO días no llegó, se deja.
 */
const EXPLORA_DESDE = 3, EXPLORA_COMIDA = 3, EXPLORA_MIRADA = 4, EXPLORA_CURIOSO = 100, EXPLORA_CADA = 12, EXPLORA_INTENTOS = 3, EXPLORA_PLAZO = 6;
const EXPLORA_TICKS = 60;
/** Nodos del camino hasta la ruina (A*: unas casillas de superficie). */
const EXPLORA_NODOS = 20000;

const saberNombre = (id: string) => DESCUBRIMIENTOS.find((d) => d.id === id)?.name ?? id;
const dist = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

/** El lugar con las ruinas cercanas de la historia (las más cercanas primero; empates por id). */
export function conRuinas(site: SiteParams, h: HistoriaPrevia): SiteParams {
  if (site.worldX < 0 || site.worldY < 0) return site;
  const cerca = ruinasCerca(h, site.worldX, site.worldY, RUINAS_RADIO)
    .map((s) => ({ s, d: dist(s.x, s.y, site.worldX, site.worldY) }))
    .sort((a, b) => a.d - b.d || a.s.id - b.s.id)
    .slice(0, RUINAS_MAX);
  if (!cerca.length) return site;
  const ruinas: RuinaLocal[] = cerca.map(({ s }) => ({
    s: s.id,
    t: s.tipo,
    c: s.causa ?? "abandono",
    r: [...s.restos],
    dx: s.x - site.worldX,
    dy: s.y - site.worldY,
    n: s.pico > 150 ? 3 : s.pico > 60 ? 2 : 1,
    p: h.pueblos[s.pueblo]?.propio ?? false,
    ...(s.caida?.fuego ? { q: true as const } : {}),
  }));
  return { ...site, ruinas };
}

/** Forma de la elaboración de un artefacto (o −1 si no es de las que se hacen aquí) y su material. */
export function formaDe(a: ArtefactoPrevio): { f: number; mat: number; pulida: boolean } | null {
  // La colonia que cayó (caida.ts): la pieza vuelve con su forma y su material de la elaboración.
  if (a.fm !== undefined && a.fm >= 0 && a.fm < FORMAS.length && FORMAS[a.fm].id !== "banco" && a.fm < ARMAS_HALLADAS)
    return { f: a.fm, mat: a.mt !== undefined && a.mt >= 0 && a.mt < MATERIALES.length ? a.mt : MAT_PIEDRA, pulida: !!a.pu };
  const fm: Record<string, number> = { vasija: Forma.Vasija, "hacha pulida": Forma.Pico, punta: Forma.Lanza, manto: Forma.Abrigo, "arcón": Forma.Arcon };
  const f = fm[a.forma];
  if (f === undefined) return null;
  const m = a.material;
  const mat = /hueso|diente/.test(m) ? MAT_HUESO : /barro/.test(m) ? MAT_ARCILLA : /madera|roble/.test(m) ? MAT_MADERA : /lana|lino/.test(m) ? MAT_FIBRA : MAT_PIEDRA;
  return { f, mat, pulida: a.forma === "hacha pulida" };
}

interface Estado {
  /** Tick en que se halló (−1: todavía no). */
  v: number;
  /** Estudio, 0..100. */
  e: number;
  /** Umbrales ya pasados (bits 1, 2, 4, 8). */
  u: number;
}

interface Tabla {
  card: number;
  art: number;
  clan: number;
  /** 0: nos debían (pedir/perdonar); 1: debíamos (honrar/callar). */
  k: number;
}

interface Blob {
  f: number;
  r: [number, number, number][];
  p: [string, number, string][];
  h: number[];
  n: [number, number][];
  t: Tabla[];
  l: number;
  c: number;
  o?: number[];
  /** MD6 (opcional: sin santuarios con algo consagrado no se escribe): [artefacto, carta, 0 espera | 1 dejado | 2 llevado]. */
  s?: [number, number, number][];
  /** Cabos de la fase 8 (opcionales: sin salidas no se escriben): salida en curso, próxima, intentos, buscadas. */
  x?: [number, number, number, number] | null;
  xn?: number;
  xi?: number[];
  xb?: number;
}

export class RuinasModule {
  readonly ruinas: readonly RuinaLocal[];
  readonly cajas: CajaRuina[];
  readonly est: Estado[];
  /** Exposiciones que esperan (saber, %, porqué). */
  pend: [string, number, string][] = [];
  /** Artefactos hallados (ids de la historia), en orden. */
  hallados: number[] = [];
  /** Pieza de la elaboración (id estable `nid`) → artefacto. */
  piezas = new Map<number, number>();
  tablas: Tabla[] = [];
  /** 1: ya salió lo del río. */
  lingote = 0;
  /** Lo que el río puede traer: un artefacto (id), −2 un lingote, −1 nada. */
  readonly rio: number;
  readonly rioPueblo: number;
  /** Estado de la crecida el día anterior (para ver cuándo baja). */
  crecida = 0;
  /** Lo más de colonos a la vez en cada ruina en las miradas de hoy (se cuenta al cerrar el día). */
  hoy: number[];
  /** La salida a mirar en curso (ruina, casilla del trabajo, quién, hasta cuándo), o null; la próxima y los intentos. */
  expl: { k: number; t: number; a: number; hasta: number } | null = null;
  explNo = 0;
  intentos: number[];
  /** Ruinas que se hallaron yendo a buscarlas (bits por ruina). */
  buscadas = 0;
  /** MD6: lo consagrado de los santuarios que se halló: [artefacto, carta, 0 espera | 1 dejado | 2 llevado]. */
  consagrado: [number, number, number][] = [];
  version = 0;

  constructor(
    readonly sim: Sim,
    readonly mod: HistoriaModule,
  ) {
    this.ruinas = sim.site.ruinas ?? [];
    // Tajada 3 de la 6c-3: las ruinas se dibujaron en el mapa nacido (si creció a lo ancho, siguen donde estaban).
    const [w0, h0] = naceDe(sim);
    this.cajas = cajasRuinas(w0, h0, this.ruinas);
    this.est = this.ruinas.map(() => ({ v: -1, e: 0, u: 0 }));
    this.hoy = this.ruinas.map(() => 0);
    this.intentos = this.ruinas.map(() => 0);
    const h = mod.h;
    const { worldX: x, worldY: y } = sim.site;
    let rio = -1, rioPueblo = -1;
    if (sim.site.surfaceWater && x >= 0) {
      const dRio = (a: ArtefactoPrevio) => (a.donde.k === "rio" ? dist(a.donde.x, a.donde.y, x, y) : 99);
      const a = h.artefactos.filter((a) => dRio(a) <= RUINAS_RADIO).sort((p, q) => dRio(p) - dRio(q) || p.id - q.id)[0];
      if (a) (rio = a.id), (rioPueblo = a.pueblo);
      else {
        const s = h.sitios.find((s) => dist(s.x, s.y, x, y) <= RUINAS_RADIO && h.pueblos[s.pueblo]?.saber.includes("horno"));
        if (s) (rio = -2), (rioPueblo = s.pueblo);
      }
    }
    this.rio = rio;
    this.rioPueblo = rioPueblo;
  }

  private sitio(k: number): SitioPrevio {
    return this.mod.h.sitios[this.ruinas[k].s];
  }

  private P(i: number): string {
    return this.mod.h.pueblos[i]?.nombre ?? "otros";
  }

  /** Qué fue la ruina, en una línea (la de la ficha del mapa del mundo). */
  lineaSitio(s: SitioPrevio): string {
    const tipo = TIPO_SITIO[s.tipo];
    const h = this.mod.h;
    // 8e (historia v2): la que cayó por una Grande la nombra ("lo arrasó Ulvarak, la que bebe el río").
    const e = s.causa === "bestia" ? h.sucesos.find((x) => x.k === "cae" && x.s === s.id) : undefined;
    // La colonia que cayó (caida.ts): su frase dice lo que de verdad pasó, no la genérica de la causa.
    const causa = s.caida ? s.caida.frase : e ? tumboFrase(h, e) : caidaFrase(s.causa ?? "abandono", s.por >= 0 ? this.P(s.por) : null);
    return `${tipo[0].toUpperCase()}${tipo.slice(1)} de los ${this.P(s.pueblo)}; hace ${-(s.cae ?? 0)} años ${causa}.`;
  }

  /** Ruina (índice local) de la casilla (x, y) del nivel 0, o −1. */
  ruinaEn(x: number, y: number): number {
    for (let k = 0; k < this.cajas.length; k++) {
      const c = this.cajas[k];
      if (x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1) return k;
    }
    return -1;
  }

  /** Línea para la ficha de una casilla de la ruina (null si no es de ninguna). */
  linea(x: number, y: number, z: number): string | null {
    if (z !== 0) return null;
    const k = this.ruinaEn(x, y);
    if (k < 0) return null;
    const s = this.sitio(k);
    const d = diosDeSitio(this.mod.h, s.id);
    return T.casilla(s.nombre, this.lineaSitio(s), this.est[k].e, this.est[k].v >= 0) + (d ? TD.casilla(d.nombre, d.epiteto) : "");
  }

  /** Estudio (0..100) de una ruina de la historia (id de sitio), o −1 si no está en este mapa o nadie la halló. */
  estudioDe(sitio: number): number {
    const k = this.ruinas.findIndex((r) => r.s === sitio);
    return k < 0 || this.est[k].v < 0 ? -1 : this.est[k].e;
  }

  /** Lo hallado, en líneas para la página. */
  halladoLineas(): string[] {
    const h = this.mod.h;
    return this.hallados.map((id) => {
      const a = h.artefactos[id];
      const f = h.figuras[a.autor];
      return `${a.nombre} («${a.glosa}»), ${a.forma} de ${a.material}: ${T.origen(f?.nombre ?? "alguien", this.P(a.pueblo), -a.anio, this.dondeTexto(a))}`;
    });
  }

  private dondeTexto(a: ArtefactoPrevio): string {
    if (a.donde.k === "sitio") return this.mod.h.sitios[a.donde.id]?.nombre ?? "una ruina";
    if (a.donde.k === "rio") return "el río";
    return "la tierra";
  }

  /** Origen de una pieza hallada (gancho de la elaboración), o null si no es de las halladas. */
  origen(nid: number): string | null {
    const id = this.piezas.get(nid);
    if (id === undefined) return null;
    const a = this.mod.h.artefactos[id];
    return T.origen(this.mod.h.figuras[a.autor]?.nombre ?? "alguien", this.P(a.pueblo), -a.anio, this.dondeTexto(a));
  }

  // ---------------------------------------------------------------- el día

  /** Cada MIRADA ticks: quién anda cerca. Al cerrar el día: el estudio, lo que esperaba y el río. */
  run(): void {
    const sim = this.sim;
    if (this.ruinas.length) this.mirar();
    const mi = Math.floor(sim.tick / MIRADA) % (TICKS_PER_DAY / MIRADA);
    if (this.ruinas.length && (this.expl || mi === EXPLORA_MIRADA)) this.explorar(mi === EXPLORA_MIRADA);
    if (mi !== TICKS_PER_DAY / MIRADA - 1) return; // la última mirada del día
    if (this.ruinas.length) this.estudiar();
    if (this.pend.length) this.reintentar();
    if (this.rio !== -1 && !this.lingote) {
      const st = aguaOf(sim)?.obras.crecida.state ?? 0;
      if (this.crecida === 2 && st === 0) this.delRio();
      this.crecida = st;
    }
  }

  private mirar(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const m = sim.map;
    const plane = m.w * m.h;
    const n = this.ruinas.length;
    const ve = new Int32Array(n).fill(-1);
    const hay = new Int32Array(n);
    let quedan = 0;
    this.hoy.length = n;
    for (const e of this.est) if (e.v < 0 || e.e < U_FIN) quedan++;
    if (!quedan) return;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead) continue;
      const p = ag.pos[a];
      if (p < 0 || p >= plane) continue; // solo la superficie
      const x = p % m.w;
      const y = (p / m.w) | 0;
      for (let k = 0; k < n; k++) {
        const c = this.cajas[k];
        if (this.est[k].v < 0 && ve[k] < 0 && x >= c.x0 - VISTA && x <= c.x1 + VISTA && y >= c.y0 - VISTA && y <= c.y1 + VISTA) ve[k] = a;
        if (x >= c.x0 - 1 && x <= c.x1 + 1 && y >= c.y0 - 1 && y <= c.y1 + 1) hay[k]++;
      }
    }
    for (let k = 0; k < n; k++) {
      if (this.est[k].v < 0 && ve[k] >= 0) this.hallar(k, ve[k]);
      if (hay[k] > this.hoy[k]) this.hoy[k] = hay[k];
    }
  }

  /**
   * Ir a mirar (cabos de la fase 8). Con una salida en curso: si ya se halló la ruina o se pasó el plazo, se deja (el
   * trabajo se quita). Si no, `nueva` (la mirada de media mañana): ¿alguien curioso va a mirar la ruina sabida más cercana?
   * Barato: una vez por día, colonos N0 y cajas de ruinas; un solo camino A* por salida.
   */
  private explorar(nueva: boolean): void {
    const sim = this.sim;
    const st = systemsState(sim);
    if (!st) return;
    const ex = this.expl;
    if (ex) {
      const id = st.jobs.jobAt[ex.t];
      const vivo = id >= 0 && st.jobs.kind[id] === JOB_EXPLORAR;
      if (!vivo || this.est[ex.k].v >= 0 || sim.tick >= ex.hasta) {
        if (vivo) cancelJob(sim, st, id);
        this.expl = null;
      }
      return;
    }
    if (!nueva || sim.tick < this.explNo) return;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    if (day < EXPLORA_DESDE || dateOf(sim.tick).season === 3) return;
    const pf = pathfinderOf(sim);
    const people = sim.people instanceof People ? sim.people : null;
    if (!pf || !people) return;
    const ag = sim.agents;
    const m = sim.map;
    ag.tierLists();
    let n = 0, sx = 0, sy = 0;
    for (let q = 0; q < ag.n0Count; q++) {
      const a = ag.n0[q];
      if (ag.activity[a] === Activity.Dead) continue;
      n++;
      sx += m.xOf(ag.pos[a]);
      sy += m.yOf(ag.pos[a]);
    }
    if (!n || sim.stock.food < EXPLORA_COMIDA * n) return;
    const cx = Math.floor(sx / n), cy = Math.floor(sy / n);
    // La ruina sabida más cercana que nadie halló (empates por índice).
    let k = -1, dk = 1 << 30;
    for (let j = 0; j < this.ruinas.length; j++) {
      if (this.est[j].v >= 0 || this.intentos[j] >= EXPLORA_INTENTOS || !this.mod.sabeSitio[this.ruinas[j].s]) continue;
      const c = this.cajas[j];
      const d = dist(c.cx, c.cy, cx, cy);
      if (d < dk) (k = j), (dk = d);
    }
    if (k < 0) return;
    // El más curioso que está libre (adulto, despierto, sin trabajo ni camino, sin crisis ni reclutar).
    let who = -1, best = EXPLORA_CURIOSO - 1;
    for (let q = 0; q < ag.n0Count; q++) {
      const a = ag.n0[q];
      if (ag.activity[a] !== Activity.Idle || ag.job[a] >= 0 || st.extra.hasPath(a) || st.extra.drafted[a] === 1) continue;
      if (ag.fatigue[a] >= FATIGUE_SLEEP) continue;
      const pid = ag.nameId[a];
      if (people.inBreak(pid) || (people.lifeStage?.(pid) ?? 1) !== 1) continue;
      const fb = pid * NUM_FACETS;
      const c = people.facet[fb + F.curiosidad] + people.facet[fb + F.aventura];
      if (c > best) (best = c), (who = a);
    }
    if (who < 0) return;
    this.explNo = sim.tick + TICKS_PER_DAY; // si no sale hoy, se prueba mañana
    // Adónde: la casilla de superficie (con su vecina del este caminable) más cerca del campamento, a la vista de la ruina.
    const c = this.cajas[k];
    const r = VISTA - 2;
    const from = ag.pos[who];
    let t = -1, dt = 1 << 30;
    for (let y = c.y0 - r; y <= c.y1 + r; y++)
      for (let x = c.x0 - r; x <= c.x1 + r; x++) {
        if (!m.inBounds(x, y, 0) || !m.inBounds(x + 1, y, 0)) continue;
        const i = m.idx(x, y, 0);
        if (!m.walkable(i) || !m.walkable(i + 1) || st.jobs.jobAt[i] >= 0) continue;
        const d = dist(x, y, cx, cy);
        if (d < dt && pf.reachable(from, i + 1)) (t = i), (dt = d);
      }
    this.intentos[k]++;
    if (t < 0) return;
    const p = pf.path(from, t + 1, EXPLORA_NODOS);
    if (!p) return;
    const id = st.jobs.create(t, JOB_EXPLORAR);
    st.jobs.setClaim(id, who);
    ag.job[who] = id;
    ag.progress[who] = 0;
    refreshSpeed(sim, st, who);
    st.extra.setPath(who, p, t + 1);
    ag.activity[who] = p.length ? Activity.Walking : Activity.Idle;
    this.expl = { k, t, a: who, hasta: sim.tick + EXPLORA_PLAZO * TICKS_PER_DAY };
    this.explNo = sim.tick + EXPLORA_CADA * TICKS_PER_DAY;
    const quien = (sim.names[ag.nameId[who]] ?? "Alguien").split(" ")[0];
    sim.say(T.sale(quien, this.sitio(k).nombre));
    this.version++;
  }

  /** Llegó a mirar (el trabajo terminó): si nadie la había visto todavía, la halla quien fue. */
  mirado(target: number, a: number): void {
    const ex = this.expl;
    if (!ex || ex.t !== target) return;
    if (this.est[ex.k].v < 0) this.hallar(ex.k, a);
    this.expl = null;
  }

  private estudiar(): void {
    for (let k = 0; k < this.ruinas.length; k++) {
      const e = this.est[k];
      const hay = this.hoy[k];
      this.hoy[k] = 0;
      if (e.v < 0 || e.e >= U_FIN) continue;
      e.e = Math.min(U_FIN, e.e + ESTUDIO_DIA + ESTUDIO_COLONO * Math.min(ESTUDIO_COLONOS, hay));
      this.umbrales(k);
      this.version++;
    }
  }

  private hallar(k: number, a: number): void {
    const sim = this.sim;
    const s = this.sitio(k);
    const e = this.est[k];
    e.v = sim.tick;
    // Quien fue a buscarla (la salida a mirar en curso es para esta ruina y la halló quien iba).
    const buscada = !!this.expl && this.expl.k === k && this.expl.a === a;
    if (buscada) this.buscadas |= 1 << k;
    if (!this.mod.sabeSitio[s.id]) {
      this.mod.sabeSitio[s.id] = 1;
    }
    this.mod.version++;
    const pid = sim.agents.nameId[a];
    const quien = (sim.names[pid] ?? "Alguien").split(" ")[0];
    const c = this.cajas[k];
    const restos = s.restos.map((r) => RESTO_TEXTO[r]).join(", ");
    sim.addCard({
      title: T.hallaTitulo(s.nombre),
      text: s.caida
        ? `${CAIDA.hallaCaida(quien, s.nombre, s.caida.frase, -(s.cae ?? 0), s.causa === "fuego")}${s.caida.lineas.length ? ` ${CAIDA.cuentan} ${s.caida.lineas.slice(-3).join(" ")}` : ""}`
        : T.hallaTexto(quien, s.nombre, s.glosa, this.lineaSitio(s), restos),
      options: [],
      gravity: "buena",
      cause: buscada ? T.hallaCausaBuscada : T.hallaCausa,
      personId: pid,
      source: `ruina:${s.id}`,
      lugar: sim.map.idx(c.cx, c.cy, 0),
    });
    sim.say(`${quien} encontró las ruinas de ${s.nombre}.`);
    const quienC = sim.names[pid] ?? "Alguien", hace = -(s.cae ?? 0);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid, s: "ruina:hallada", s2: s.nombre, x: buscada ? T.cronicaHallaBuscada(quienC, s.nombre, this.P(s.pueblo), hace) : T.cronicaHalla(quienC, s.nombre, this.P(s.pueblo), hace) });
    this.version++;
  }

  private umbrales(k: number): void {
    const e = this.est[k];
    const s = this.sitio(k);
    const pasa = (bit: number, u: number) => {
      if (e.e < u || e.u & bit) return false;
      e.u |= bit;
      return true;
    };
    if (pasa(1, U_EXPO1)) this.exponerRestos(s);
    if (pasa(2, U_ARTE)) for (const id of s.artefactos) this.hallarArtefacto(id, s.nombre);
    if (pasa(4, U_EXPO2)) {
      this.exponerRestos(s);
      this.mito(s);
    }
    if (pasa(8, U_FIN)) {
      for (const sb of s.saber) this.exponer(sb, PERDIDO_PCT, T.porquePerdido(s.nombre, this.P(s.pueblo), saberNombre(sb)));
      this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 1, s: "ruina:estudiada", s2: s.nombre, x: T.cronicaEstudiada(s.nombre) });
    }
  }

  /** MD6: al 60 % del estudio de un santuario, el mito de su dios entra en la tradición (y en la crónica). */
  private mito(s: SitioPrevio): void {
    const d = diosDeSitio(this.mod.h, s.id);
    if (!d) return;
    const pueblo = this.P(d.pueblo);
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: "antes:mito", s2: d.nombre, x: TD.mitoCronica(d.nombre, d.epiteto, s.nombre, pueblo) });
    loreOf(this.sim)?.rareStory({ e: `mito:${d.nombre}`, x: TD.mitoTexto(d.nombre, d.epiteto, pueblo, d.forma, s.nombre), ti: TD.mitoTitulo(d.nombre), tono: "asombro", i: 2, p: [], my: TD.mitoCorto(d.nombre) });
  }

  /** MD6: los altares caídos de los santuarios de este mapa (para la vista 3D, MD5): casilla, tinta y estado (2 caído, 3 profanado). */
  altaresCaidos(): { casilla: number; tinta: number; estado: 2 | 3 }[] {
    const out: { casilla: number; tinta: number; estado: 2 | 3 }[] = [];
    for (let k = 0; k < this.ruinas.length; k++) {
      const s = this.sitio(k);
      const d = diosDeSitio(this.mod.h, s.id);
      if (!d) continue;
      const c = this.cajas[k];
      const llevado = this.consagrado.some(([a, , e]) => e === 2 && s.artefactos.includes(a));
      out.push({ casilla: this.sim.map.idx(c.cx, c.cy, 0), tinta: tintaDe(d.nombre), estado: llevado ? 3 : 2 });
    }
    return out;
  }

  private exponerRestos(s: SitioPrevio): void {
    for (const r of s.restos)
      for (const sb of T.saberDe[r] ?? []) this.exponer(sb, EXPO_PCT, T.porque(RESTO_TEXTO[r], s.nombre, this.P(s.pueblo), saberNombre(sb)));
  }

  private exponer(id: string, pct: number, porque: string): void {
    const sa = saberOf(this.sim);
    if (!sa) return;
    if (sa.exponer(id, pct, porque) === "espera") this.pend.push([id, pct, porque]);
  }

  /** Lo que esperaba (faltaba lo de antes o no había lugar para otra línea): se prueba una por día. */
  private reintentar(): void {
    const sa = saberOf(this.sim);
    if (!sa) return;
    const [id, pct, porque] = this.pend[0];
    if (sa.exponer(id, pct, porque) !== "espera") this.pend.shift();
    else this.pend.push(this.pend.shift()!);
  }

  hallarArtefacto(id: number, donde: string, rio = false): void {
    const sim = this.sim;
    const h = this.mod.h;
    const a = h.artefactos[id];
    if (!a || this.hallados.includes(id)) return;
    this.hallados.push(id);
    const que = `${a.forma} de ${a.material}`;
    const quien = h.figuras[a.autor]?.nombre ?? "alguien";
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: rio ? "hallazgo:rio" : "hallazgo:ruina", s2: a.nombre, x: rio ? T.cronicaRio(`${a.nombre} («${a.glosa}»), ${que}`, this.P(a.pueblo)) : T.cronicaHallazgo(a.nombre, a.glosa, que, donde) });
    this.version++;
    if (a.deuda) {
      this.tabla(a, donde);
      return;
    }
    // MD6: lo de un santuario está consagrado a su dios; llevárselo es profanación, y la carta lo dice antes.
    const santo = !rio && a.donde.k === "sitio" ? diosDeSitio(h, a.donde.id) : undefined;
    if (santo) {
      const clanes = this.clanesDe(santo);
      const sitio = h.sitios[(a.donde as { id: number }).id];
      const aviso = clanes.length ? SANTUARIO.avisoClan(santo.nombre, santo.epiteto, clanes.map((c) => worldOf(sim)!.world.clans[c].name).join(", ")) : SANTUARIO.avisoOlvidado(santo.nombre, santo.epiteto);
      const card = sim.addCard({
        title: SANTUARIO.titulo(santo.nombre),
        text: `${SANTUARIO.texto(`${a.nombre} («${a.glosa}»)`, que, sitio.nombre, santo.nombre, santo.epiteto, this.P(santo.pueblo))} ${aviso}`,
        options: [SANTUARIO.dejar, SANTUARIO.llevar],
        auto: 0,
        gravity: "neutra",
        cause: aviso,
        source: `santuario:${id}`,
      });
      this.consagrado.push([id, card, 0]);
      return;
    }
    this.ponerPieza(id, a, que, quien, donde, rio);
  }

  /** Clanes vivos que honran al dios (su pueblo o sus descendientes). */
  private clanesDe(d: import("./api").DiosPrevio): number[] {
    const w = worldOf(this.sim);
    return w ? herederos(this.mod.h, d, (c) => !w.gone[c]) : [];
  }

  /** MD6: la respuesta a la carta de lo consagrado. Dejarlo: nada. Llevárselo: la pieza y la profanación. */
  private elegirConsagrado(i: number, option: number): void {
    const sim = this.sim;
    const h = this.mod.h;
    const c = this.consagrado[i];
    const a = h.artefactos[c[0]];
    const sitio = a.donde.k === "sitio" ? h.sitios[a.donde.id] : undefined;
    const d = sitio ? diosDeSitio(h, sitio.id) : undefined;
    c[1] = -1;
    this.version++;
    const art = `${a.nombre} («${a.glosa}»)`;
    if (option !== 1 || !d || !sitio) {
      c[2] = 1;
      if (d) sim.say(SANTUARIO.dejado(art, d.nombre));
      return;
    }
    c[2] = 2;
    this.ponerPieza(a.id, a, `${a.forma} de ${a.material}`, h.figuras[a.autor]?.nombre ?? "alguien", sitio.nombre, false, true);
    const x = SANTUARIO.cronica(art, sitio.nombre, d.nombre);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "profanacion:santuario", s2: d.nombre, x });
    sim.say(x);
    const com = comercioOf(sim);
    for (const clan of this.clanesDe(d)) {
      com?.agraviar(clan, "profanacion", SANTUARIO.agravio(a.nombre, d.nombre));
      agravioFe(sim, clan, PROFANA_FE, SANTUARIO.fe(d.nombre, a.nombre));
    }
  }

  private ponerPieza(id: number, a: ArtefactoPrevio, que: string, quien: string, donde: string, rio: boolean, sinCarta = false): void {
    const sim = this.sim;
    let pieza = false;
    const fm = formaDe(a);
    const el = elaboracionOf(sim);
    if (fm && el) {
      const k = el.ponerHallada(fm.f, fm.mat, fm.pulida, a.nombre, a.glosa);
      this.piezas.set(el.nid[k], id);
      pieza = true;
    }
    if (rio || sinCarta) return;
    const sitio = a.donde.k === "sitio" ? this.mod.h.sitios[a.donde.id] : undefined;
    const caida = sitio?.caida;
    sim.addCard({
      title: T.hallazgoTitulo(donde),
      text: caida
        ? (sitio!.causa === "fuego" || sitio!.caida?.fuego ? CAIDA.entreCeniza : CAIDA.entreRestos)(a.nombre, a.glosa, que, quien, donde, -a.anio) + (pieza ? T.pieza : "")
        : T.hallazgoTexto(a.nombre, a.glosa, que, quien, this.P(a.pueblo), -a.anio) + (pieza ? T.pieza : ""),
      options: [],
      gravity: "buena",
      cause: T.hallazgoCausa(donde),
      source: `hallazgo:${id}`,
    });
  }

  /** La tablilla de una deuda vieja: pide una decisión si uno de los dos es un clan vivo y el otro, los nuestros. */
  private tabla(a: ArtefactoPrevio, donde: string): void {
    const sim = this.sim;
    const h = this.mod.h;
    const d = a.deuda!;
    const propio = puebloPropio(h)?.id ?? -1;
    const w = worldOf(sim);
    const vivo = (p: number) => {
      const c = h.pueblos[p]?.clan ?? -1;
      return c >= 0 && w && !w.gone[c] ? c : -1;
    };
    const clanDe = vivo(d.de), clanA = vivo(d.a);
    const nombreClan = (c: number) => w?.world.clans[c]?.name ?? "otros";
    if (clanDe >= 0 && d.a === propio && comercioOf(sim)) {
      const card = sim.addCard({ title: T.tablaTitulo, text: T.tablaNosDeben(nombreClan(clanDe), donde), options: [T.pedir, T.perdonar], auto: 1, gravity: "neutra", cause: T.tablaCausa, source: `tablilla:${a.id}` });
      this.tablas.push({ card, art: a.id, clan: clanDe, k: 0 });
    } else if (clanA >= 0 && d.de === propio && comercioOf(sim)) {
      const card = sim.addCard({ title: T.tablaTitulo, text: T.tablaDebemos(nombreClan(clanA), donde), options: [T.honrar, T.callar], auto: 1, gravity: "neutra", cause: T.tablaCausa, source: `tablilla:${a.id}` });
      this.tablas.push({ card, art: a.id, clan: clanA, k: 1 });
    } else {
      sim.addCard({ title: T.tablaTitulo, text: T.tablaVieja(this.P(d.de), this.P(d.a), donde), options: [], gravity: "neutra", cause: T.tablaCausa, source: `tablilla:${a.id}` });
    }
  }

  /** Respuesta a la carta de una tablilla. */
  elegir(card: number, option: number): void {
    const j = card >= 0 ? this.consagrado.findIndex((c) => c[1] === card) : -1;
    if (j >= 0) return this.elegirConsagrado(j, option);
    const i = this.tablas.findIndex((t) => t.card === card);
    if (i < 0) return;
    const t = this.tablas.splice(i, 1)[0];
    const sim = this.sim;
    const com = comercioOf(sim);
    const w = worldOf(sim);
    if (!com || !w) return;
    const clan = w.world.clans[t.clan]?.name ?? "otros";
    let x: string;
    if (t.k === 0 && option === 0) {
      com.fav[t.clan] += DEUDA_VIEJA;
      w.relate(t.clan, -4);
      x = T.cronicaPedir(clan);
    } else if (t.k === 0) {
      w.relate(t.clan, 10);
      x = T.cronicaPerdonar(clan);
    } else if (option === 0) {
      com.fav[t.clan] -= DEUDA_VIEJA;
      w.relate(t.clan, 6);
      x = T.cronicaHonrar(clan);
    } else x = T.cronicaCallar(clan);
    com.version++;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "tablilla:decision", x });
    sim.say(x);
    this.version++;
  }

  /** Bajó la crecida: lo que el río guardaba aparece en la vega (una vez). */
  private delRio(): void {
    const sim = this.sim;
    this.lingote = 1;
    const pueblo = this.P(this.rioPueblo);
    const vega = aguaOf(sim)?.obras.vega?.() ?? [];
    let que: string;
    if (this.rio >= 0) {
      const a = this.mod.h.artefactos[this.rio];
      que = `${a.nombre} («${a.glosa}»), ${a.forma} de ${a.material}`;
      this.hallarArtefacto(this.rio, "el río", true);
    } else {
      que = T.rioLingote;
      sim.stock.ore += LINGOTE_MINERAL;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: "hallazgo:rio", x: T.cronicaRio(que, pueblo) });
    }
    this.exponer("horno", EXPO_PCT, T.rioPorque(pueblo));
    sim.addCard({
      title: T.rioTitulo(this.rio < 0),
      text: T.rioTexto(que, pueblo),
      options: [],
      gravity: "buena",
      cause: T.rioCausa,
      source: "hallazgo:rio",
      lugar: vega[0],
    });
    sim.say(`${T.rioTitulo(this.rio < 0)}.`);
    this.version++;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const b: Blob = {
      f: RUINAS_FORMAT,
      r: this.est.map((e) => [e.v, e.e, e.u]),
      p: this.pend,
      h: this.hallados,
      n: [...this.piezas],
      t: this.tablas,
      l: this.lingote,
      c: this.crecida,
      o: this.hoy,
    };
    if (this.consagrado.length) b.s = this.consagrado.map((c) => [c[0], c[1], c[2]]);
    if (this.expl || this.explNo || this.buscadas || this.intentos.some((v) => v)) {
      b.x = this.expl ? [this.expl.k, this.expl.t, this.expl.a, this.expl.hasta] : null;
      b.xn = this.explNo;
      b.xi = this.intentos;
      b.xb = this.buscadas;
    }
    return new TextEncoder().encode(JSON.stringify(b)).buffer as ArrayBuffer;
  }

  restore(b: Blob): void {
    b.r.forEach(([v, e, u], k) => {
      if (k < this.est.length) this.est[k] = { v, e, u };
    });
    this.pend = b.p.map((x) => [x[0], x[1], x[2]]);
    this.hallados = [...b.h];
    this.piezas = new Map(b.n);
    this.tablas = b.t.map((t) => ({ ...t }));
    this.lingote = b.l;
    this.crecida = b.c;
    if (Array.isArray(b.o)) b.o.forEach((v, k) => k < this.hoy.length && (this.hoy[k] = v));
    this.expl = Array.isArray(b.x) && b.x.length === 4 ? { k: b.x[0], t: b.x[1], a: b.x[2], hasta: b.x[3] } : null;
    this.explNo = Number.isInteger(b.xn) ? b.xn! : 0;
    if (Array.isArray(b.xi)) b.xi.forEach((v, k) => k < this.intentos.length && (this.intentos[k] = v));
    this.buscadas = Number.isInteger(b.xb) ? b.xb! : 0;
    if (Array.isArray(b.s)) this.consagrado = b.s.filter((c) => Array.isArray(c) && c.length === 3).map((c) => [c[0], c[1], c[2]]);
  }
}

export function parseRuinasBlob(buf: ArrayBuffer): Blob {
  const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Blob;
  if (!d || d.f !== RUINAS_FORMAT || !Array.isArray(d.r) || !Array.isArray(d.p) || !Array.isArray(d.h) || !Array.isArray(d.n) || !Array.isArray(d.t)) throw new Error("ruinas: dañado");
  return d;
}

const modules = new WeakMap<Sim, RuinasModule>();

export function ruinasOf(sim: Sim): RuinasModule | undefined {
  return modules.get(sim);
}

/** Lo instala installHistoria (después del saber, la elaboración, el agua y el comercio). */
export function installRuinas(sim: Sim, mod: HistoriaModule): RuinasModule | null {
  const blob = sim.restoreBlobs?.[RUINAS_BLOB];
  if (blob) delete sim.restoreBlobs![RUINAS_BLOB];
  const r = new RuinasModule(sim, mod);
  if (!r.ruinas.length && r.rio === -1) return null;
  if (blob) r.restore(parseRuinasBlob(blob));
  modules.set(sim, r);
  sim.saveHooks.set(RUINAS_BLOB, () => r.serialize());
  sim.addSystem({ name: "ruinas", period: MIRADA, offset: MIRADA - 43, run: () => r.run() });
  // Cabos de la fase 8: ir a mirar una ruina (el trabajo que da la ruina al curioso; se trabaja desde una vecina).
  const st = systemsState(sim);
  if (st && r.ruinas.length) st.jobs.custom[JOB_EXPLORAR] = { ticks: EXPLORA_TICKS, complete: (_id, t, a) => r.mirado(t, a), label: T.label };
  sim.onCommand("choose", (_s, cmd) => {
    if (cmd.type === "choose") r.elegir(cmd.card, cmd.option);
  });
  // La pieza hallada dice de dónde vino (antes que lo ajeno del comercio).
  const el = elaboracionOf(sim);
  if (el) {
    const prev = el.origenHook;
    el.origenHook = (k) => r.origen(el.nid[k]) ?? prev?.(k) ?? null;
  }
  return r;
}
