/**
 * Fase 7, tramo 3, "Sociedad": LEYES con su porqué, CLASES y GOBIERNO por era y por ciudad (reglas y fichas S12 a
 * S15 en docs/diseno.md, "Las reglas del tramo 3"; decisión "Fase 7, tramo 3" en docs/decisiones.md).
 *
 *  - LEYES: nacen de un problema que se ve (la ronda rota, un pleito, un tabú del trato roto, los que se alejan del
 *    rito, la envidia de lo fino). Quien gobierna las PIDE con su causa en una carta de tres toques (dos formas de la
 *    ley y "Sin ley por ahora"). Cada ley tiene un efecto que se mide (antes y desde que rige), quién la aprueba y
 *    quién no por sus valores (ánimo, respaldo por bando), quién la rompe y su castigo según quién juzga. Si tres o
 *    más la rechazan (un cuarto de los adultos), piden quitarla: la DISPUTA por la ley.
 *  - CLASES: lo que cada adulto tiene en la mano (piezas de la 6g; el dueño por `duenoDe` si la pieza lo tiene):
 *    a mano, con herramienta, con lo fino (grado fino o mejor, o material escogido). Lo fino da rango en el reparto,
 *    la envidia de los de a mano pesa en el ánimo y, con tres o más, son un bando.
 *  - GOBIERNO por era (la Voz en la Piedra Viva; la Voz y el consejo en el Asentamiento; la ley escrita desde el
 *    Bronce y las Runas) y por ciudad: en una hija, el gobernador hace cumplir las leyes del pueblo que le parecen
 *    bien. Lo que rige en cada ciudad se anota en su entrada del pueblo (`Ciudad.leyes`) y la diferencia con la
 *    principal pesa en el apego (src/core/ciudades/apego.ts, causa "leyes").
 *
 * Se engancha a la sociedad sin reescribirla (`Sociedad.leyHook`): respaldo, ronda, herencia, lejanía, rango, bandos,
 * ficha, panel y mapa. Bloque propio "leyes" (JSON, FORMAT 1); una partida vieja sin bloque empieza sin leyes.
 * Azar: solo las rupturas de temporada (flujo "sociedad-ley"). Costo: una pasada por día O(adultos × leyes) y las
 * clases una vez por tick que se pidan (caché por tick: pura).
 */
import type { Sim, Command } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_SEASON, TICKS_PER_YEAR, SEASONS, dateOf } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { People } from "../people/people";
import { F, V, VALUES, NUM_VALUES, VALUE_SHOWN, TRAIT_HIGH, TRAIT_LOW } from "../people/data";
import type { Reason } from "../people/api";
import { elaboracionOf } from "../elaboracion";
import { comercioOf } from "../comercio";
import { worldOf } from "../world";
import { erasOf } from "../eras";
import { obrasOf } from "../systems/obras";
import { ciudadesOf, GID_CIUDAD } from "../ciudades";
import { Tile } from "../map";
import { FORMAS, MATERIALES, Grado } from "../../content/formas";
import { first, ANIMO } from "../../content/sociedad";
import {
  LEYES,
  LEY_IDS,
  LEY_CAUSA,
  LEY,
  EFECTO,
  GOBIERNO,
  GOB,
  CLASE,
  CLASES,
  type LeyId,
  type GobiernoId,
} from "../../content/leyes";
import { MK_LEYES } from "./marcas";
import type { Sociedad, CausaView, PersonaRef, PersonaSociedad, SociedadTile, LeyGanchos } from "./index";

export const LEYES_BLOB = "leyes";
const FORMAT = 1;
const OFFSET = TICKS_PER_DAY - 731;
/** Rupturas de la ronda en un mes que hacen pedir su ley. */
export const LEY_RONDA_ROTAS = 2;
/** Días desde un pleito en los que se puede pedir la ley de herencias. */
const PLEITO_DIAS = 60;
/** Envidiosos que hacen pedir la ley de lo fino. */
export const LEY_FINO_ENVIDIA = 2;
/** Los que rechazan una ley (por sus valores o porque la rompieron este año) para pedir quitarla… */
export const QUITAR_MIN = 3;
/** …y al menos uno de cada tantos adultos. */
export const QUITAR_FRAC = 10;
/** Años sin volver a discutir la misma ley tras una disputa. */
export const DISPUTA_ESPERA = 3;
/** Rupturas seguidas sin castigo que hacen olvidar una ley. */
export const OLVIDO = 3;
/** Días seguidos que una forma de gobierno nueva tiene que durar para asentarse (sin ir y venir). */
export const GOB_DIAS = 5;
/** Probabilidad (ppm por estación) de que alguien rompa la ley de los vecinos o la de lo fino. */
export const ROMPE_TEMPORADA_PPM = 250_000;
const DIARIO = TICKS_PER_DAY + 60;
const RESPALDO_BANDO = 3;

export interface Ley {
  id: LeyId;
  /** Forma elegida (0 o 1). */
  v: number;
  desde: number;
  /** Quién la pidió (texto) y por qué. */
  quien: string;
  causa: string;
  /** Lo que se medía al nacer (ronda: turnos rotos; rito: alejados; fino: envidiosos). */
  m0: number;
  /** Rupturas, castigos, rupturas seguidas sin castigo. */
  r: number;
  c: number;
  sc: number;
  /** Efecto que se acumula (herencia: pleitos evitados; vecinos: confianza ganada). */
  fx: number;
  /** Última vez que se pidió quitarla. */
  disp: number;
}

type PendLey =
  | { tipo: "ley"; card: number; id: LeyId; causa: string; quien: string; auto: number; m0: number }
  | { tipo: "quitar"; card: number; id: LeyId; contra: number[]; auto: number };

export interface LeyesStats {
  propuestas: number;
  leyes: number;
  rechazadas: number;
  rupturas: number;
  castigos: number;
  /** Pedidos de quitar una ley (la disputa por ella). */
  disputas: number;
  quitadas: number;
  olvidadas: number;
  /** Herencias que decidió la ley sin pleito. */
  porLey: number;
  gobiernos: number;
}

export interface LeyesView {
  gobierno: { nombre: string; texto: string; juez: string; cupo: string };
  lista: { nombre: string; dice: string; desde: string; efecto: string; opinan: string; rotas: string; rompe: string }[];
  espera?: string;
  vacio?: string;
  clases: { nombre: string; miembros: PersonaRef[] }[];
  envidia: string;
  pueblo?: string;
  /** Títulos del panel: viajan con la vista para que la pantalla no cargue src/content/leyes.ts (tope del bundle). */
  titulos: { leyes: string; clases: string; clasesVacio: string };
}

interface Clases {
  tick: number;
  /** Por adulto: clase (0 a mano, 1 herramienta, 2 lo fino) y la pieza ("pico de cuarcita"). */
  de: Map<number, { c: number; pieza: string }>;
  fino: number[];
  envidiosos: number[];
}

const modules = new WeakMap<Sim, Leyes>();

export function leyesOf(sim: Sim): Leyes | undefined {
  return modules.get(sim);
}

const fecha = (tick: number): string => {
  const d = dateOf(tick);
  return `el día ${d.day} de ${SEASONS[d.season]}${d.year > 1 ? ` del año ${d.year}` : ""}`;
};
const joinY = (xs: string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}` : xs[0] ?? "");
/** "ronda:0" (id y forma): así se anota lo que rige en cada ciudad. */
export const leyClave = (l: { id: LeyId; v: number }): string => `${l.id}:${l.v}`;

export class Leyes implements LeyGanchos {
  leyes: Ley[] = [];
  pend: PendLey[] = [];
  ultimaProp = -TICKS_PER_SEASON;
  /** Última vez que se rechazó o se quitó cada ley (no se vuelve a pedir en un año). */
  rechazo: Partial<Record<LeyId, number>> = {};
  /** Rupturas de la ronda (ticks, último mes). */
  rupT: number[] = [];
  pleitoUlt: { t: number; a: string; b: string; cosa: string } | null = null;
  piedra = -1;
  gobVisto: GobiernoId | "" = "";
  /** Días seguidos en que la era y la ciudad piden otra forma de gobierno (se asienta a los GOB_DIAS). */
  gobDias = 0;
  ciudadVista = -1;
  temporada = -1;
  castT = -TICKS_PER_YEAR;
  /** Quién rompió qué y cuándo: [persona, ley, tick] (los últimos 30). */
  rotos: [number, LeyId, number][] = [];
  stats: LeyesStats = { propuestas: 0, leyes: 0, rechazadas: 0, rupturas: 0, castigos: 0, disputas: 0, quitadas: 0, olvidadas: 0, porLey: 0, gobiernos: 0 };
  private cl: Clases | null = null;

  constructor(
    private readonly sim: Sim,
    private readonly so: Sociedad,
  ) {}

  private get pe(): People | null {
    return this.sim.people instanceof People ? this.sim.people : null;
  }

  ley(id: LeyId): Ley | undefined {
    return this.leyes.find((l) => l.id === id);
  }

  private record(i: 1 | 2 | 3, s: string, x: string, a?: number, b?: number): void {
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i, ...(a !== undefined && a >= 0 ? { a } : {}), ...(b !== undefined && b >= 0 ? { b } : {}), s, x });
    this.so.version++;
  }

  // ---------------------------------------------------------------- aprobación

  /** −1, 0 o 1: qué le parece a quien tiene estos valores la forma `v` de la ley. */
  aprobVals(vals: (v: number) => number, id: LeyId, v: number): number {
    const d = LEYES[id].variantes[v];
    let s = 0;
    for (const [k, sg] of d.gusta) if (vals(k) * sg >= VALUE_SHOWN) s++;
    for (const [k, sg] of d.disgusta) if (vals(k) * sg >= VALUE_SHOWN) s--;
    return Math.sign(s);
  }

  aprob(p: number, id: LeyId, v: number): number {
    return this.aprobVals((k) => this.so.valor(p, k), id, v);
  }

  // ---------------------------------------------------------------- gobierno

  /** La forma de gobierno vigente (la que se asentó: ver `gobiernoDia`). Pura. */
  gobierno(): GobiernoId {
    return this.gobVisto || this.gobiernoHoy();
  }

  /** La forma que piden hoy la era y la ciudad (sin asentar). Pura. */
  gobiernoHoy(): GobiernoId {
    const ci = ciudadesOf(this.sim);
    if (ci && !ci.durmiendo && ci.actual !== 0 && this.gobernador() >= 0) return "gobernador";
    const era = erasOf(this.sim)?.st.era ?? 0;
    if (era >= 2) return "escrita";
    if (era >= 1 && this.so.consejoM.length) return "consejo";
    return "voz";
  }

  /** El gobernador de esta ciudad hija, si vive aquí (persona local) o −1. */
  gobernador(): number {
    const ci = ciudadesOf(this.sim);
    if (!ci || ci.durmiendo || ci.actual === 0) return -1;
    const e = ci.entry(ci.actual);
    const n = e && e.gob >= 0 ? e.nombrados[e.gob] : undefined;
    if (!n) return -1;
    const p = n.g - ci.actual * GID_CIUDAD;
    return p >= 0 && p < GID_CIUDAD && this.sim.names[p] === n.nombre && this.so.adulto(p) ? p : -1;
  }

  /** Quien guarda las leyes escritas: el adulto que más respeta la ley (a igual, el de menor id). */
  private guardian(adultos = this.so.adultos()): number {
    let best = -1;
    let bv = -999;
    for (const p of adultos) {
      const v = this.so.valor(p, V.ley);
      if (v > bv) {
        bv = v;
        best = p;
      }
    }
    return best;
  }

  /** Quién decide y juzga hoy: las personas y cómo se nombra. Vacío si nadie (sin Voz). */
  juez(): { ids: number[]; nombre: string } {
    const so = this.so;
    const g = this.gobierno();
    const voz = so.voz >= 0 && so.vivo(so.voz) ? so.voz : -1;
    if (g === "gobernador") {
      const p = this.gobernador();
      const ci = ciudadesOf(this.sim)!;
      return { ids: [p], nombre: GOB.gobernador(first(so.name(p)), ci.entry(0)?.nombre ?? "la principal") };
    }
    if (g === "escrita") {
      const p = this.guardian();
      return p >= 0 ? { ids: [p], nombre: GOB.guardian(first(so.name(p))) } : { ids: [], nombre: LEY.sinJuez };
    }
    if (g === "consejo") {
      const m = so.consejoM.filter((p) => so.vivo(p));
      if (m.length) return { ids: m, nombre: GOB.consejo(joinY(m.map((p) => first(so.name(p))))) };
    }
    return voz >= 0 ? { ids: [voz], nombre: first(so.name(voz)) } : { ids: [], nombre: LEY.sinJuez };
  }

  max(): number {
    return GOBIERNO[this.gobierno()].max;
  }

  // ---------------------------------------------------------------- clases

  /** Clases de hoy (caché por tick: pura, se rearma igual tras cargar). */
  clases(): Clases {
    const sim = this.sim;
    if (this.cl && this.cl.tick === sim.tick) return this.cl;
    const pe = this.pe;
    const el = elaboracionOf(sim);
    const de = new Map<number, { c: number; pieza: string }>();
    const fino: number[] = [];
    const envidiosos: number[] = [];
    const adultos = this.so.adultos();
    const set = new Set(adultos);
    if (pe && el) {
      for (const p of adultos) {
        const a = pe.agentOf[p];
        let k = el.piezaDe(a);
        // La pieza con dueño (contrato de la 6g) es de su dueño, aunque la lleve otro.
        // Por su id estable (`nid`), no por el índice: el índice de la pieza no es el id que guarda la sociedad.
        if (k >= 0 && el.nid[k]) {
          const d = this.so.duenoDe(el.nid[k]);
          if (d >= 0 && d !== p && set.has(d)) k = -1;
        }
        if (k < 0) {
          if (!de.has(p)) de.set(p, { c: 0, pieza: "" });
          continue;
        }
        // Fase 10, tramo 10a (decisión de David, "las tres preguntas de la fase 10"): desde el Bronce se ve quién lleva
        // metal, y el metal en la mano cuenta como lo fino (semilla de las clases). Sin el metal activo, `el.metal` es null.
        const finoK = el.grado[k] >= Grado.Fino || MATERIALES[el.mat[k]]?.escogido === true || el.metal?.esMetal(el.mat[k]) === true;
        const pieza = `${FORMAS[el.forma[k]]?.nombre ?? "herramienta"} de ${MATERIALES[el.mat[k]]?.nombre ?? "piedra"}`;
        de.set(p, { c: finoK ? 2 : 1, pieza });
        if (finoK) fino.push(p);
      }
      if (fino.length)
        for (const p of adultos)
          if (de.get(p)?.c === 0 && (this.so.facet(p, F.vanidad) > TRAIT_HIGH || this.so.facet(p, F.ambicion) > TRAIT_HIGH || this.so.codicioso(p))) envidiosos.push(p);
    }
    this.cl = { tick: sim.tick, de, fino, envidiosos };
    return this.cl;
  }

  // ---------------------------------------------------------------- ganchos (LeyGanchos)

  respaldo(): CausaView[] {
    const out: CausaView[] = [];
    const so = this.so;
    for (const l of this.leyes) {
      const d = LEYES[l.id].variantes[l.v];
      const nombre = LEYES[l.id].nombre;
      for (const b of so.bandos) {
        let s = 0;
        if (b.k === "m") s = l.id === "fino" ? (l.v === 0 ? 1 : -1) : 0;
        else if (b.k.startsWith("v")) {
          const v = Number(b.k.slice(1, -1));
          const sg = b.k.endsWith("+") ? 1 : -1;
          if (d.gusta.some(([k, x]) => k === v && x === sg)) s = 1;
          else if (d.disgusta.some(([k, x]) => k === v && x === sg)) s = -1;
        }
        if (s) out.push({ label: s > 0 ? LEY.aprueban(so.bandoNombre(b), nombre) : LEY.rechazan(so.bandoNombre(b), nombre), value: s * RESPALDO_BANDO });
      }
    }
    if (this.sim.tick - this.castT < TICKS_PER_SEASON) out.push({ label: LEY.seCumplen, value: 3 });
    if (this.leyes.some((l) => l.sc > 0)) out.push({ label: LEY.sinCastigo, value: -4 });
    return out;
  }

  rondaDiv(): number {
    const l = this.ley("ronda");
    return l ? (l.v === 0 ? 3 : 2) : 1;
  }

  rompioRonda(p: number, _v: number): void {
    const t = this.sim.tick;
    this.rupT = this.rupT.filter((x) => t - x < 30 * TICKS_PER_DAY);
    this.rupT.push(t);
    const l = this.ley("ronda");
    if (!l) return;
    if (l.v === 0) this.so.animoAdd(p, LEY.sinTurno, -5, 3 * TICKS_PER_DAY);
    else {
      const pe = this.pe!;
      for (const q of this.so.adultos()) if (q !== p) pe.adjustOpinion(q, p, -3);
      this.so.animoAdd(p, LEY.verguenza, -3, 3 * TICKS_PER_DAY);
    }
    this.romper(p, l);
  }

  herencia(): number {
    const l = this.ley("herencia");
    return l ? l.v + 1 : 0;
  }

  porLey(gana: number, pierde: number, cosa: string, muerto: number): void {
    const l = this.ley("herencia");
    if (l) l.fx++;
    this.stats.porLey++;
    this.record(1, "ley:herencia", LEY.cronicaPorLey(this.so.name(gana), cosa, this.so.name(muerto), first(this.so.name(pierde))), gana, pierde);
  }

  falso(f: number, _cosa: string): boolean {
    const l = this.ley("herencia");
    if (!l) return false;
    this.so.animoAdd(f, ANIMO.mentiroso, -3, 5 * TICKS_PER_DAY);
    this.romper(f, l);
    return true;
  }

  pleito(a: number, b: number, cosa: string): void {
    this.pleitoUlt = { t: this.sim.tick, a: first(this.so.name(a)), b: first(this.so.name(b)), cosa };
  }

  lejaniaLey(): number {
    const l = this.ley("rito");
    return l ? (l.v === 0 ? -10 : -5) : 0;
  }

  rangoClase(p: number): number {
    const c = this.clases().de.get(p);
    if (!c || c.c !== 2) return 0;
    const l = this.ley("fino");
    if (l && l.v === 0) return 0;
    return l ? 2 : 1;
  }

  bandoMano(adultos: number[]): number[] | null {
    const l = this.ley("fino");
    if (l && l.v === 0) return null;
    const set = new Set(adultos);
    const m = this.clases().envidiosos.filter((p) => set.has(p));
    return m.length >= 3 ? m : null;
  }

  manoContra(): boolean {
    const so = this.so;
    if (so.voz < 0) return false;
    return this.clases().de.get(so.voz)?.c === 2 || this.ley("fino")?.v === 1;
  }

  persona(p: number, out: PersonaSociedad): void {
    const c = this.clases().de.get(p);
    if (c) out.clase = CLASES.ficha(CLASE[c.c].ficha, c.pieza);
    const ls: string[] = [];
    for (const l of this.leyes) {
      const a = this.aprob(p, l.id, l.v);
      if (a) ls.push(a > 0 ? LEY.justa(LEYES[l.id].nombre) : LEY.injusta(LEYES[l.id].nombre));
    }
    for (const [q, id, t] of this.rotos) if (q === p) ls.push(LEY.rompio(LEYES[id].nombre, fecha(t)));
    if (ls.length) out.leyes = ls;
  }

  nivel(push: (t: number, pos: number, d: number) => void): void {
    if (this.piedra >= 0 && this.leyes.length) push(MK_LEYES, this.piedra, Math.min(6, this.leyes.length) + (this.gobierno() === "escrita" ? 8 : 0));
  }

  tile(i: number): SociedadTile | null {
    if (i !== this.piedra || !this.leyes.length) return null;
    const dichos = this.leyes.map((l) => LEYES[l.id].variantes[l.v].dice).join(" ");
    return { titulo: this.gobierno() === "escrita" ? LEY.piedraEscrita : LEY.piedra, texto: LEY.piedraTexto(this.leyes.length, dichos) };
  }

  // ---------------------------------------------------------------- el día

  run(): void {
    const sim = this.sim;
    if (!this.pe) return;
    const tick = sim.tick;
    for (const pd of this.pend.slice()) if (!sim.cards.some((c) => c.id === pd.card)) this.resolver(pd, -1);
    this.rupT = this.rupT.filter((x) => tick - x < 30 * TICKS_PER_DAY);
    this.rotos = this.rotos.filter((r) => tick - r[2] < TICKS_PER_YEAR).slice(-30);
    const adultos = this.so.adultos();
    this.ciudadDia();
    this.gobiernoDia();
    this.animoDia(adultos);
    const temp = Math.floor(tick / TICKS_PER_SEASON);
    if (this.temporada < 0) this.temporada = temp;
    else if (temp !== this.temporada) {
      this.temporada = temp;
      this.temporadaDia(adultos);
    }
    this.quitarDia(adultos);
    this.proponer(adultos);
    this.piedraDia();
    this.anotarCiudad();
  }

  /** El ánimo de cada día: la envidia de lo fino, lo fino que es de todos y el rito ajeno. */
  private animoDia(adultos: number[]): void {
    const so = this.so;
    const cl = this.clases();
    const fino = this.ley("fino");
    if (!(fino && fino.v === 0) && cl.fino.length) {
      const o = first(so.name(cl.fino[0]));
      for (const p of cl.envidiosos) so.animoAdd(p, CLASES.envidia(o), -1, DIARIO);
    }
    if (fino && fino.v === 0)
      for (const p of cl.fino) if (so.valor(p, V.artesania) >= VALUE_SHOWN || so.codicioso(p)) so.animoAdd(p, CLASES.deTodos, -1, DIARIO);
    const rito = this.ley("rito");
    const c1 = so.credos[1];
    if (rito && rito.v === 0 && c1) {
      const set = new Set(adultos);
      for (const p of c1.m) if (set.has(p)) so.animoAdd(p, LEY.ritoAjeno, -3, DIARIO);
    }
  }

  /** Lo que pasa una vez por estación: la confianza de los vecinos y las rupturas de los vecinos, el rito y lo fino. */
  private temporadaDia(adultos: number[]): void {
    const sim = this.sim;
    const so = this.so;
    const rng = sim.stream("sociedad-ley");
    const tabu = this.ley("tabu");
    const co = comercioOf(sim);
    const wo = worldOf(sim);
    if (tabu && co && wo) {
      const conTabu: number[] = [];
      for (let c = 0; c < co.tab.length; c++) if (co.tab[c]) conTabu.push(c);
      for (const c of conTabu) {
        const antes = wo.relation[c];
        wo.relation[c] = Math.min(80, antes + (tabu.v === 0 ? 2 : 1));
        tabu.fx += wo.relation[c] - antes;
      }
      const cand = adultos.filter((p) => so.valor(p, V.ley) <= -VALUE_SHOWN && (so.valor(p, V.riqueza) >= VALUE_SHOWN || so.facet(p, F.generosidad) < TRAIT_LOW));
      if (conTabu.length && cand.length && rng.int(1_000_000) < ROMPE_TEMPORADA_PPM) {
        const p = cand[rng.int(cand.length)];
        co.agraviar(conTabu[0], "tabu", "a escondidas");
        if (tabu.v === 0) this.romper(p, tabu);
        else this.anotarRotura(p, tabu);
      }
    }
    const rito = this.ley("rito");
    const c1 = so.credos[1];
    if (rito && rito.v === 0 && c1) {
      const set = new Set(adultos);
      for (const p of c1.m) if (set.has(p) && (so.valor(p, V.fe) >= VALUE_SHOWN || so.facet(p, F.terquedad) > TRAIT_HIGH)) this.romper(p, rito);
    }
    const fino = this.ley("fino");
    if (fino && fino.v === 0) {
      const cand = this.clases().fino.filter((p) => so.codicioso(p) && so.valor(p, V.ley) < VALUE_SHOWN);
      if (cand.length && rng.int(1_000_000) < ROMPE_TEMPORADA_PPM) this.romper(cand[rng.int(cand.length)], fino);
    }
  }

  private anotarRotura(p: number, l: Ley): void {
    l.r++;
    this.stats.rupturas++;
    this.rotos.push([p, l.id, this.sim.tick]);
    this.record(1, "ley:rompe", LEY.cronicaRompe(this.so.name(p), LEYES[l.id].nombre), p);
  }

  /** Alguien rompió una ley: la juzga quien gobierna; sin juez, tres seguidas y se olvida. */
  private romper(p: number, l: Ley): void {
    const so = this.so;
    const j = this.juez();
    const jueces = j.ids.filter((q) => q >= 0 && q !== p && so.vivo(q));
    l.r++;
    this.stats.rupturas++;
    this.rotos.push([p, l.id, this.sim.tick]);
    if (!jueces.length) {
      l.sc++;
      this.record(1, "ley:rompe", LEY.cronicaRompe(so.name(p), LEYES[l.id].nombre), p);
      if (l.sc >= OLVIDO) this.olvidar(l);
      return;
    }
    l.sc = 0;
    l.c++;
    this.stats.castigos++;
    this.castT = this.sim.tick;
    const g = this.gobierno();
    if (g === "escrita") so.animoAdd(p, LEY.castigado, -3, 5 * TICKS_PER_DAY);
    else if (g === "consejo") {
      so.animoAdd(p, LEY.castigado, -4, 5 * TICKS_PER_DAY);
      for (const q of jueces) this.pe!.adjustOpinion(p, q, -4);
    } else {
      so.animoAdd(p, LEY.castigado, -5, 5 * TICKS_PER_DAY);
      for (const q of jueces) so.agraviar(p, q, LEY.castigoAgravio, g === "gobernador" ? -8 : -10);
    }
    this.record(1, "ley:castigo", LEY.cronicaCastigo(so.name(p), LEYES[l.id].nombre, j.nombre), p, jueces[0]);
  }

  private olvidar(l: Ley): void {
    this.leyes = this.leyes.filter((x) => x !== l);
    this.rechazo[l.id] = this.sim.tick;
    this.stats.olvidadas++;
    this.record(2, "ley:olvida", LEY.cronicaOlvida(LEYES[l.id].nombre));
    this.alPueblo(l, false);
  }

  /** El gobierno cambia con la era y la ciudad; si recuerda menos leyes, se olvidan las más viejas. */
  private gobiernoDia(): void {
    const g = this.gobiernoHoy();
    if (!this.gobVisto) this.gobVisto = g;
    this.gobDias = g === this.gobVisto ? 0 : this.gobDias + 1;
    if (g !== this.gobVisto && this.gobDias >= GOB_DIAS) {
      this.gobDias = 0;
      this.stats.gobiernos++;
      this.record(2, "ley:gobierno", GOB.cambio(GOBIERNO[this.gobVisto].nombre, GOBIERNO[g].nombre));
      this.sim.say(GOB.barra(GOBIERNO[g].nombre));
      this.gobVisto = g;
    }
    const max = GOBIERNO[this.gobVisto].max;
    while (this.leyes.length > max) this.olvidar(this.leyes[0]);
  }

  // ---------------------------------------------------------------- pedir una ley

  /** ¿Qué problema pide esta ley hoy? Su causa y lo que se mide al nacer, o null. */
  detonante(id: LeyId, adultos: number[]): { causa: string; m0: number } | null {
    const sim = this.sim;
    const so = this.so;
    switch (id) {
      case "ronda":
        return this.rupT.length >= LEY_RONDA_ROTAS ? { causa: LEY_CAUSA.ronda(this.rupT.length), m0: so.stats.rupturas } : null;
      case "herencia": {
        const p = this.pleitoUlt;
        return p && sim.tick - p.t < PLEITO_DIAS * TICKS_PER_DAY ? { causa: LEY_CAUSA.herencia(p.a, p.b, p.cosa), m0: 0 } : null;
      }
      case "tabu": {
        const co = comercioOf(sim);
        const wo = worldOf(sim);
        if (!co || !wo) return null;
        for (let c = 0; c < co.agr.length; c++)
          if (co.agr[c].some((a) => a.k === "tabu" && sim.tick - a.t < TICKS_PER_YEAR)) return { causa: LEY_CAUSA.tabu(wo.world.clans[c]?.name ?? "vecinos"), m0: 0 };
        return null;
      }
      case "rito": {
        if (!so.credos[0] || !so.ritos.some((r) => r.k === 0)) return null;
        const n = this.alejados(adultos);
        if (so.credos[1]) return { causa: LEY_CAUSA.ritoCisma(so.espNombre(so.credos[1].e)), m0: n };
        return n >= 2 ? { causa: LEY_CAUSA.ritoLejos(n), m0: n } : null;
      }
      case "fino": {
        const cl = this.clases();
        const set = new Set(adultos);
        const env = cl.envidiosos.filter((p) => set.has(p));
        return env.length >= LEY_FINO_ENVIDIA && cl.fino.length ? { causa: LEY_CAUSA.fino(env.length, first(so.name(cl.fino[0]))), m0: env.length } : null;
      }
    }
  }

  /** Cuántos creyentes de la doctrina se alejan (lejanía ≥ 40). */
  private alejados(adultos: number[]): number {
    const so = this.so;
    const cx = so.lejCtx(adultos);
    if (!cx) return 0;
    let n = 0;
    for (const p of adultos) if (so.credoDe(p) === 0 && so.lejania(p, cx).v >= 40) n++;
    return n;
  }

  /** Quién pide (texto) y la opción sola: la que más aprueban quien decide (por tres) y el corro (sin ley si las dos pesan en contra). */
  private decide(id: LeyId): { quien: string; auto: number; ids: number[] } | null {
    const j = this.juez();
    if (!j.ids.length || j.ids[0] < 0) return null;
    const g = this.gobierno();
    const quien = g === "consejo" ? LEY.quienConsejo : first(this.so.name(j.ids[0]));
    // Quien decide pesa por tres; el corro (todos los adultos), uno cada uno.
    const adultos = this.so.adultos();
    const s = [0, 1].map((v) => j.ids.reduce((n, p) => n + 3 * this.aprob(p, id, v), 0) + adultos.reduce((n, p) => n + this.aprob(p, id, v), 0));
    const auto = s[1] > s[0] ? 1 : 0;
    return { quien, auto: s[auto] < 0 ? 2 : auto, ids: j.ids };
  }

  private proponer(adultos: number[]): void {
    const sim = this.sim;
    if (this.pend.some((p) => p.tipo === "ley") || sim.tick - this.ultimaProp < TICKS_PER_SEASON) return;
    if (this.leyes.length >= this.max() || adultos.length < 3) return;
    for (const id of LEY_IDS) {
      if (this.ley(id)) continue;
      const r = this.rechazo[id];
      if (r !== undefined && sim.tick - r < TICKS_PER_YEAR) continue;
      const det = this.detonante(id, adultos);
      if (!det) continue;
      const d = this.decide(id);
      if (!d) return;
      const def = LEYES[id];
      const decide = d.auto === 2 ? LEY.decideSola(d.quien, LEY.sinLey) : LEY.decideSola(d.quien, def.variantes[d.auto].opcion);
      const card = sim.addCard({
        title: def.titulo,
        text: LEY.cartaTexto(d.quien, det.causa, def.nombre, decide),
        options: [def.variantes[0].opcion, def.variantes[1].opcion, LEY.sinLey],
        gravity: "neutra",
        cause: LEY.cartaCausa(det.causa),
        source: "sociedad:ley",
        personId: d.ids[0],
        auto: d.auto,
      });
      this.pend.push({ tipo: "ley", card, id, causa: det.causa, quien: d.quien, auto: d.auto, m0: det.m0 });
      this.ultimaProp = sim.tick;
      this.stats.propuestas++;
      this.so.version++;
      return;
    }
  }

  /** La disputa por una ley: si tres o más la rechazan, y son más que los que la aprueban, piden quitarla. Una por año. */
  private quitarDia(adultos: number[]): void {
    const sim = this.sim;
    if (this.pend.some((p) => p.tipo === "quitar")) return;
    // Como mucho una disputa por año en todo el pueblo, y la misma ley no vuelve a discutirse en DISPUTA_ESPERA años.
    if (this.leyes.some((l) => sim.tick - l.disp < TICKS_PER_YEAR)) return;
    for (const l of this.leyes) {
      if (sim.tick - l.desde < TICKS_PER_SEASON || sim.tick - l.disp < DISPUTA_ESPERA * TICKS_PER_YEAR) continue;
      // La rechazan por sus valores, o porque la rompieron este año (y les pesa el castigo o la vergüenza).
      const contra: number[] = [];
      const rotas = new Set<number>();
      for (const [q, id] of this.rotos) if (id === l.id) rotas.add(q);
      for (const p of adultos) if (rotas.has(p) || this.aprob(p, l.id, l.v) < 0) contra.push(p);
      if (contra.length < Math.max(QUITAR_MIN, Math.ceil(adultos.length / QUITAR_FRAC))) continue;
      const j = this.juez();
      const jueces = j.ids.filter((p) => p >= 0 && !contra.includes(p));
      const mantener = jueces.reduce((n, p) => n + this.aprob(p, l.id, l.v), 0) >= 0 && jueces.length > 0;
      const auto = mantener ? 0 : 1;
      const nombre = LEYES[l.id].nombre;
      const quienes = joinY(contra.slice(0, 3).map((p) => first(this.so.name(p)))) + (contra.length > 3 ? ` y ${contra.length - 3} más` : "");
      const porque = this.porqueContra(contra, l, rotas);
      const juez = jueces.length ? (this.gobierno() === "consejo" ? LEY.quienConsejo : first(this.so.name(jueces[0]))) : LEY.sinJuez;
      const card = sim.addCard({
        title: LEY.quitarTitulo(nombre),
        text: LEY.quitarTexto(quienes, nombre, porque, mantener ? LEY.decideMantener(juez) : LEY.decideQuitar(juez)),
        options: [...LEY.quitarOpciones],
        gravity: "neutra",
        cause: LEY.quitarCausa,
        source: "sociedad:quitar_ley",
        personId: contra[0],
        auto,
      });
      l.disp = sim.tick;
      this.pend.push({ tipo: "quitar", card, id: l.id, contra, auto });
      this.stats.disputas++;
      this.so.version++;
      return;
    }
  }

  /** El valor que más comparten los que rechazan la ley ("desprecian las normas"). */
  private porqueContra(contra: number[], l: Ley, rotas: Set<number>): string {
    const d = LEYES[l.id].variantes[l.v];
    let best = "";
    let bn = contra.filter((p) => rotas.has(p)).length;
    if (bn) best = LEY.porqueRota;
    const all = [...d.disgusta, ...d.gusta.map(([k, s]) => [k, -s as 1 | -1] as const)];
    for (const [k, s] of all) {
      const n = contra.filter((p) => this.so.valor(p, k) * s >= VALUE_SHOWN).length;
      if (n > bn) {
        bn = n;
        const def = VALUES[k];
        best = `«${(s > 0 ? def.pos : def.neg).toLowerCase()}»`;
      }
    }
    return best || "sus valores";
  }

  // ---------------------------------------------------------------- cartas

  choose(card: number, opcion: number): void {
    const pd = this.pend.find((p) => p.card === card);
    if (pd) this.resolver(pd, opcion);
  }

  private resolver(pd: PendLey, opcion: number): void {
    const sim = this.sim;
    const so = this.so;
    this.pend = this.pend.filter((p) => p !== pd);
    so.version++;
    const k = opcion < 0 ? pd.auto : opcion;
    const nombre = LEYES[pd.id].nombre;
    if (pd.tipo === "ley") {
      if (k !== 0 && k !== 1) {
        this.rechazo[pd.id] = sim.tick;
        this.stats.rechazadas++;
        this.record(1, "ley:rechaza", LEY.cronicaRechaza(pd.quien, nombre));
        return;
      }
      if (this.ley(pd.id)) return;
      const max = this.max();
      while (this.leyes.length >= max && this.leyes.length) this.olvidar(this.leyes[0]);
      const l: Ley = { id: pd.id, v: k, desde: sim.tick, quien: pd.quien, causa: pd.causa, m0: pd.m0, r: 0, c: 0, sc: 0, fx: 0, disp: -DISPUTA_ESPERA * TICKS_PER_YEAR };
      this.leyes.push(l);
      this.stats.leyes++;
      sim.say(LEY.barra(nombre));
      this.record(2, "ley:nace", LEY.cronicaNace(nombre, LEYES[pd.id].variantes[k].dice), so.voz);
      this.alPueblo(l, true);
      return;
    }
    // Pedido de quitarla.
    const l = this.ley(pd.id);
    if (!l) return;
    const vivos = pd.contra.filter((p) => so.vivo(p));
    const quienes = joinY(vivos.slice(0, 3).map((p) => first(so.name(p)))) || "Algunos";
    if (k === 1) {
      this.leyes = this.leyes.filter((x) => x !== l);
      this.rechazo[l.id] = sim.tick;
      this.stats.quitadas++;
      for (const p of so.adultos()) if (this.aprob(p, l.id, l.v) > 0) so.animoAdd(p, LEY.quitada, -2, 3 * TICKS_PER_DAY);
      this.record(2, "ley:quita", LEY.cronicaQuita(nombre, quienes), vivos[0]);
      this.alPueblo(l, false);
    } else {
      for (const p of vivos) so.animoAdd(p, LEY.mantenida, -3, 3 * TICKS_PER_DAY);
      this.record(1, "ley:mantiene", LEY.cronicaMantiene(nombre, quienes), vivos[0]);
    }
  }

  // ---------------------------------------------------------------- el mapa

  /** La piedra de las leyes: junto a la piedra del habla, mientras haya leyes; no se mueve sin motivo. */
  private piedraDia(): void {
    const sim = this.sim;
    const m = sim.map;
    const h = this.so.habla;
    if (!this.leyes.length || h < 0) return;
    const p = this.piedra;
    const ok = (i: number) => m.walkable(i) && m.tiles[i] === Tile.Open && i !== h && !this.so.ritos.some((r) => r.pos === i) && !obrasOf(sim)?.obraAt(i);
    if (p >= 0 && ok(p) && m.zOf(p) === m.zOf(h) && Math.max(Math.abs(m.xOf(p) - m.xOf(h)), Math.abs(m.yOf(p) - m.yOf(h))) <= 2) return;
    const x0 = m.xOf(h), y0 = m.yOf(h), z = m.zOf(h);
    for (const r of [1, 2])
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !m.inBounds(x0 + dx, y0 + dy, z)) continue;
          const i = m.idx(x0 + dx, y0 + dy, z);
          if (!ok(i) || m.marks[i]) continue;
          if (i !== this.piedra) {
            this.piedra = i;
            this.so.version++;
          }
          return;
        }
  }

  // ---------------------------------------------------------------- ciudades

  /** Lo que rige aquí, anotado en la entrada de esta ciudad del pueblo (lo lee el apego). */
  private anotarCiudad(): void {
    const ci = ciudadesOf(this.sim);
    if (!ci || ci.durmiendo) return;
    const e = ci.entry(ci.actual);
    if (!e) return;
    const ids = this.leyes.map(leyClave).sort();
    if ((e.leyes ?? []).join() !== ids.join()) e.leyes = ids;
  }

  /**
   * Al mirar otra ciudad (o la primera vez): rige lo que el pueblo anotó para ella; si nunca se anotó (una hija
   * nueva), las leyes de la principal que su gobernador aprueba.
   */
  private ciudadDia(): void {
    const ci = ciudadesOf(this.sim);
    if (!ci || ci.durmiendo) return;
    if (this.ciudadVista === ci.actual) return;
    const primera = this.ciudadVista < 0;
    this.ciudadVista = ci.actual;
    this.gobVisto = this.gobiernoHoy(); // otra ciudad: su gobierno rige desde el primer día
    this.gobDias = 0;
    const e = ci.entry(ci.actual);
    if (!e) return;
    let meta = e.leyes;
    if (!meta && ci.actual !== 0) meta = (ci.entry(0)?.leyes ?? []).filter((k) => this.gobApruebaClave(e, k));
    if (!meta || (primera && ci.actual === 0)) return;
    const quiere = new Set(meta);
    this.leyes = this.leyes.filter((l) => quiere.has(leyClave(l)));
    for (const k of meta) {
      const [id, v] = k.split(":") as [LeyId, string];
      if (!LEYES[id] || this.ley(id)) continue;
      this.leyes.push({ id, v: Number(v) === 1 ? 1 : 0, desde: this.sim.tick, quien: LEY.llega, causa: LEY.llega, m0: 0, r: 0, c: 0, sc: 0, fx: 0, disp: -DISPUTA_ESPERA * TICKS_PER_YEAR });
    }
    this.so.version++;
  }

  private gobApruebaClave(e: { gob: number; nombrados: { vals: number[] }[] }, k: string): boolean {
    const n = e.gob >= 0 ? e.nombrados[e.gob] : undefined;
    if (!n || n.vals.length < NUM_VALUES) return true;
    const [id, v] = k.split(":") as [LeyId, string];
    return !LEYES[id] || this.aprobVals((x) => n.vals[x] ?? 0, id, Number(v)) >= 0;
  }

  /** Una ley nace o se va en la principal: las hijas dormidas la toman si su gobernador la aprueba. */
  private alPueblo(l: Ley, nace: boolean): void {
    const ci = ciudadesOf(this.sim);
    if (!ci || ci.durmiendo || ci.actual !== 0) return;
    const k = leyClave(l);
    for (const c of ci.ciudades) {
      if (c.id === 0) continue;
      const sin = (c.leyes ?? []).filter((x) => !x.startsWith(`${l.id}:`));
      if (!nace) c.leyes = sin;
      else if (this.gobApruebaClave(c, k)) c.leyes = [...sin, k].sort();
      else {
        c.leyes = sin;
        const g = c.gob >= 0 ? c.nombrados[c.gob] : undefined;
        this.sim.say(LEY.noCumple(first(g?.nombre ?? "El gobernador"), c.nombre, LEYES[l.id].nombre));
      }
    }
  }

  /** Cuántas leyes de esta ciudad difieren de las de la principal (o null en la principal o sin pueblo). */
  difierePueblo(): number | null {
    const ci = ciudadesOf(this.sim);
    if (!ci || ci.durmiendo || ci.actual === 0) return null;
    const a = new Set(this.leyes.map(leyClave));
    const b = new Set(ci.entry(0)?.leyes ?? []);
    let n = 0;
    for (const x of a) if (!b.has(x)) n++;
    for (const x of b) if (!a.has(x)) n++;
    return n;
  }

  // ---------------------------------------------------------------- vista

  /** Lo que la ley mide hoy (la línea "Efecto" del panel). */
  efecto(l: Ley, adultos: number[]): string {
    switch (l.id) {
      case "ronda":
        return EFECTO.ronda(l.m0, l.r);
      case "herencia":
        return EFECTO.herencia(l.fx);
      case "tabu":
        return EFECTO.tabu(l.fx);
      case "rito":
        return EFECTO.rito(l.m0, this.alejados(adultos));
      case "fino":
        return EFECTO.fino(l.m0, this.ley("fino")?.v === 0 ? 0 : this.clases().envidiosos.length);
    }
  }

  view(): LeyesView {
    const so = this.so;
    const pe = this.pe;
    const adultos = so.adultos();
    const ref = (p: number): PersonaRef => ({ id: p, name: so.name(p), agent: pe && so.vivo(p) ? pe.agentOf[p] : -1 });
    const g = this.gobierno();
    const j = this.juez();
    const max = GOBIERNO[g].max;
    const lista = this.leyes.map((l) => {
      let si = 0, no = 0;
      for (const p of adultos) {
        const a = this.aprob(p, l.id, l.v);
        if (a > 0) si++;
        else if (a < 0) no++;
      }
      return {
        nombre: LEYES[l.id].nombre.charAt(0).toUpperCase() + LEYES[l.id].nombre.slice(1),
        dice: LEYES[l.id].variantes[l.v].dice,
        desde: LEY.desde(fecha(l.desde), l.quien, l.causa),
        efecto: this.efecto(l, adultos),
        opinan: LEY.opinan(si, no),
        rotas: LEY.rotas(l.r, l.c),
        rompe: LEYES[l.id].rompe,
      };
    });
    const pd = this.pend.find((p) => p.tipo === "ley" || p.tipo === "quitar");
    const cl = this.clases();
    const clases = [2, 1, 0]
      .map((c) => ({ nombre: CLASE[c].nombre, miembros: adultos.filter((p) => (cl.de.get(p)?.c ?? 0) === c).map(ref) }))
      .filter((c) => c.miembros.length);
    const dif = this.difierePueblo();
    return {
      gobierno: { nombre: GOBIERNO[g].nombre, texto: GOBIERNO[g].texto, juez: j.ids.length ? GOB.juez(j.nombre) : GOB.nadieJuzga, cupo: LEY.cupo(this.leyes.length, max) },
      lista,
      ...(pd ? { espera: LEY.espera(pd.tipo === "ley" ? LEYES[pd.id].titulo : LEY.quitarTitulo(LEYES[pd.id].nombre)) } : {}),
      ...(lista.length ? {} : { vacio: LEY.ninguna }),
      clases: cl.fino.length || cl.de.size ? clases : [],
      titulos: { leyes: LEY.titulo, clases: CLASES.titulo, clasesVacio: CLASES.vacio },
      envidia: this.ley("fino")?.v === 0 ? CLASES.envidian(0) : CLASES.envidian(cl.envidiosos.length),
      ...(dif !== null ? { pueblo: LEY.pueblo(dif) } : {}),
    };
  }

  // ---------------------------------------------------------------- ánimo (gancho de People)

  moodOf(p: number, _tick: number, out?: Reason[]): number {
    let s = 0;
    for (const l of this.leyes) {
      const a = this.aprob(p, l.id, l.v);
      if (!a) continue;
      s += a;
      if (out) out.push({ label: a > 0 ? LEY.justa(LEYES[l.id].nombre) : LEY.injusta(LEYES[l.id].nombre), value: a });
    }
    return s;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const d = {
      v: FORMAT,
      leyes: this.leyes,
      pend: this.pend,
      ultimaProp: this.ultimaProp,
      rechazo: this.rechazo,
      rupT: this.rupT,
      pleitoUlt: this.pleitoUlt,
      piedra: this.piedra,
      gobVisto: this.gobVisto,
      gobDias: this.gobDias,
      ciudadVista: this.ciudadVista,
      temporada: this.temporada,
      castT: this.castT,
      rotos: this.rotos,
      stats: this.stats,
    };
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const d = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    if (d.v !== FORMAT) return;
    this.leyes = d.leyes ?? [];
    this.pend = d.pend ?? [];
    this.ultimaProp = d.ultimaProp;
    this.rechazo = d.rechazo ?? {};
    this.rupT = d.rupT ?? [];
    this.pleitoUlt = d.pleitoUlt ?? null;
    this.piedra = d.piedra ?? -1;
    this.gobVisto = d.gobVisto ?? "";
    this.gobDias = d.gobDias ?? 0;
    this.ciudadVista = d.ciudadVista ?? -1;
    this.temporada = d.temporada ?? -1;
    this.castT = d.castT ?? -TICKS_PER_YEAR;
    this.rotos = d.rotos ?? [];
    this.stats = { ...this.stats, ...d.stats };
  }
}

/** Instala las leyes sobre la sociedad (lo llama installSociedad). */
export function installLeyes(sim: Sim, so: Sociedad): Leyes {
  const mod = new Leyes(sim, so);
  const blob = sim.restoreBlobs?.[LEYES_BLOB];
  if (blob) {
    try {
      mod.restore(blob);
    } catch {
      /* bloque dañado: sin leyes (la partida carga igual) */
    }
    delete sim.restoreBlobs![LEYES_BLOB];
  }
  modules.set(sim, mod);
  so.leyHook = mod;
  const people = sim.people;
  if (people instanceof People) {
    const prev = people.moodHook;
    people.moodHook = (p, tick, out) => (prev ? prev(p, tick, out) : 0) + mod.moodOf(p, tick, out);
  }
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") mod.choose(c.card, c.option);
  });
  sim.addSystem({ name: "leyes", period: TICKS_PER_DAY, offset: OFFSET, run: () => mod.run() });
  sim.saveHooks.set(LEYES_BLOB, () => mod.serialize());
  return mod;
}
