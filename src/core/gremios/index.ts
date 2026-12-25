/**
 * Fase 10, tramo 10g: las eras 4 a 6 en el núcleo (docs/diseno.md, "Fase 10: tramos paralelos y sus contratos", fila
 * 10g; fichas H1 a H3, G1 a G4, P1 de "Eras futuras"; E15 a E21 de "Elaboración"; W18 y W19; huertos por era; decisión
 * "Fase 10, tramo 10g" de docs/decisiones.md). Lo que NO es de aquí: el paso de era (ERAS, src/core/eras/).
 *
 *  - EL HIERRO (horno-alto.ts): horno bajo → esponja → yunque → lingote; el temple (secreto) da acero; el horno que no
 *    duerme da hierro colado, no se apaga sin que el jugador lo decida (y apagarlo lo arruina) y se come el bosque si no
 *    hay monte de turnos (monte.ts, trazado por el jugador).
 *  - LOS GREMIOS: cada saber del tramo se enseña como dice `ensena` (común: lo sabe la colonia; oficio y taller: de a un
 *    aprendiz por vez; secreto: solo dentro del gremio que lo guarda). Con "La mesa del oficio" y GREMIO_MIN que saben
 *    lo mismo, carta para juntarse; el gremio cierra su taller (`gremio:secreto`) y la carta ofrece abrirlo (lo deja
 *    resentido: un bando de `sociedad/` en contra de la Voz) o dar aprendices por ley. Si muere el último que sabe un
 *    secreto, se pierde. La academia hace que todo se enseñe el doble de rápido.
 *  - LOS OFICIOS (E15 a E21): toneles con aros de hierro, botellas sopladas, gres (con fuelle de rueda), el sello del
 *    gremio, el remiendo con bronce y el calibre. Toneles, botellas y gres guardan la comida (`Vista.conserva`).
 *  - EL MURO CON ALMENAS (W18): carta y obra en la boca más usada; la defensa lo lee por `Defensa.muroHook`.
 *  - EL POLVO QUE TRUENA (W19, `Mark.Carga` 28): el jugador marca la roca; la primera carga puesta abre todo el grupo
 *    de golpe, con su nube y, si la galería queda ancha, el aviso de derrumbe (`mina:cruje`) con su plazo por dificultad.
 *    Nadie muere: lo que cae es piedra sin nadie debajo.
 *  - HUERTOS: arado (con animal, sembrar y escardar arriba en la mitad), montón que calienta (materia por estación) y
 *    almanaque (todos siembran como granjero de oficio).
 *
 * PEREZOSO: sin un saber del tramo (en el saber de la partida o dado por `darGremios` de testkit.ts mientras sus eras no
 * estén en ERAS) no guarda bloque, no pide flujo, no pone ganchos ni cambia nada: la huella de una partida es la de
 * siempre. Bloque "gremios" (JSON, FORMAT 1) desde que se abre; el flujo "gremios" no se usa (nada se sortea).
 * Costo: una pasada por hora y otra por día con cuentas chicas; la tala libre y contar el bosque, una vez por día.
 */
import type { Sim, Command } from "../sim";
import type { SystemsState } from "../systems/state";
import { Mark, Tile, TILE_INFO } from "../map";
import { Mat } from "../materials";
import { Activity } from "../agents";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { completeJob, cancelJob } from "../systems/jobs";
import { JOB_HORNO_BAJO, JOB_FORJA, JOB_CARGA, JOB_OBRA_GREMIO, JOB_SEMBRAR, JOB_ESCARDAR, SKILL_ARTESANIA, SKILL_AGRICULTURA, SKILL_MINERIA } from "../systems/worktypes";
import { vistaOf, OBJ_HORNO_ALTO, type Objeto } from "../systems/vista";
import { stoneAgeOf } from "../systems/stoneage";
import { aireOf } from "../systems/aire";
import { huertosOf } from "../systems/huertos";
import { elaboracionOf, encadenarMetal, type MetalElab } from "../elaboracion";
import { sociedadOf } from "../sociedad";
import { defensaOf } from "../defensa";
import { crianzaOf } from "../criaturas/crianza";
import { saberOf } from "../saber";
import { firstNameOf } from "../names";
import { GREMIOS_BLOB, EDADES_FORMAT, ganchosEdades, publicarEdad, oirEdades, type EdadesFoto, type HechoEdad, type PruebaMedida } from "../edades/api";
import { DESCUBRIMIENTOS, SABER_FUTURO } from "../../content/saber";
import {
  SABERES_GREMIOS, SABER_GREMIO, GREMIOS, GREMIO_MIN, ENSENA_DIAS, ENSENA_TOPE, AGRAVIO_DIAS, ACADEMIA_SABIOS, ACADEMIA_NIVEL,
  ACADEMIA_PIEDRA, TONEL_CADA, TONEL_LENA, TONEL_AROS_CADA, BOTELLA_CADA, BOTELLA_LENA, GRES_CADA, GRES_LENA, GRES_PIEDRA,
  CONSERVA_TONEL, CONSERVA_BOTELLA, CONSERVA_GRES, CONSERVA_MAX, ALMENAS_PIEDRA, ALMENAS_TICKS, CARGA_MAX, CARGA_LENA, CARGA_TICKS,
  NUBE_H, HUMO_NUBE, DERRUMBE_AVISO_H, APUNTALAR_PIEDRA, DERRUMBE_CASILLAS, ALMANAQUE_NIVEL, COMPOST_MATERIA, COMPOST_CADA,
  LENA_RESERVA, ALTO_TICKS, GREMIOS_TXT as T,
} from "../../content/gremios";
import {
  Alto, hierroDia, hierroHora, bajoTerminar, forjaTerminar, forjaTicks, metalPropio, hierroTarjeta, altoPoner, altoHecho,
  altoEncender, altoPedirApagar, altoElegir, altoHora, altoDia,
} from "./horno-alto";
import { trazarMonte, monteEstacion, fotoMonte, type Monte } from "./monte";

export { GREMIOS_BLOB };
export const HORA_TICKS = TICKS_PER_DAY / 24;

/** Órdenes del jugador (Command de sim.ts). */
export type OrdenGremios =
  | { type: "gremios"; act: "alto_poner" | "alto_encender" | "alto_apagar" | "monte_quitar" }
  | { type: "gremios"; act: "monte" | "carga"; x0: number; y0: number; x1: number; y1: number; z: number };

/** Un gremio formado. */
export interface Gremio {
  g: number;
  miembros: number[];
  /** Cerró su taller (guarda sus secretos). */
  cerrado: boolean;
  /** Le abrieron el secreto sin su permiso. */
  abierto: boolean;
  /** Toma un aprendiz de afuera por estación (por ley). */
  ley: boolean;
  /** Tick hasta el que está en contra de quien habla. */
  agravio: number;
  sellos: number;
  /** Estación del último aprendiz por ley. */
  leyEst: number;
  /** Ya se preguntó por su secreto. */
  preguntado: boolean;
}

export interface AltoEstado {
  est: Alto;
  pos: number;
  desde: number;
  horas: number;
  hambre: number;
  arboles0: number;
  raleado: number;
}

interface Bloque {
  v: number;
  dados: string[];
  saben: [string, number[]][];
  ayudas: [number, number][];
  dicho: string[];
  firsts: string[];
  n: number[]; // menaUsada, esponjas, hierro, acero, colado, mitades, hechas, toneles, botellas, gres, academia, ultEnsena, ultEstacion
  alto: AltoEstado;
  monte: Monte | null;
  gremios: Gremio[];
  cartas: Cartas;
  almenas: [number, number];
  carga: number[];
  nube: [number, number];
  derrumbe: [number[], number, number];
  oido: string[];
}

interface Cartas {
  gremio: [number, number];
  secreto: [number, number];
  apagar: number;
  almenas: number;
  academia: number;
  derrumbe: number;
}

const modules = new WeakMap<Sim, Gremios>();
export function gremiosOf(sim: Sim): Gremios | undefined {
  return modules.get(sim);
}

const NOMBRE_SABER = new Map([...SABER_FUTURO, ...DESCUBRIMIENTOS].map((s) => [s.id, s.name])); // eras jugables: los de 10g ya están en DESCUBRIMIENTOS
const SKILL_GREMIO = { artesania: SKILL_ARTESANIA, agricultura: SKILL_AGRICULTURA } as const;
const NIVELES = ["calmo", "clasico", "caotico"] as const;

export class Gremios {
  activo = false;
  /** Saberes dados por una partida armada (los comunes: los sabe la colonia). */
  dados = new Set<string>();
  /** Portadores (pid) de cada saber de oficio, taller o secreto. */
  saben = new Map<string, number[]>();
  /** Tandas que cada uno ayudó en el horno bajo sin saber (taller). */
  ayudas = new Map<number, number>();
  private dicho = new Set<string>();
  private firsts = new Set<string>();
  menaUsada = 0;
  esponjas = 0;
  hierro = 0;
  acero = 0;
  colado = 0;
  mitades = 0;
  /** Esponjas sacadas en total (la prueba "hierro"). */
  hechas = 0;
  toneles = 0;
  botellas = 0;
  gres = 0;
  academia = false;
  private ultEnsena = -1;
  private ultEstacion = -1;
  alto: AltoEstado = { est: Alto.Nada, pos: -1, desde: -1, horas: 0, hambre: 0, arboles0: 0, raleado: 0 };
  monte: Monte | null = null;
  gremios: Gremio[] = [];
  cartas: Cartas = { gremio: [-1, -1], secreto: [-1, -1], apagar: -1, almenas: -1, academia: -1, derrumbe: -1 };
  /** Muro con almenas: estado (-1 nada, 0 en obra, 1 hecho) y su boca. */
  almenas: [number, number] = [-1, -1];
  /** Casillas con la carga puesta (esperan su trabajo). */
  carga: number[] = [];
  /** Nube de la última carga: casilla y tick hasta el que humea. */
  nube: [number, number] = [-1, 0];
  /** Aviso de derrumbe: casillas que caerían, tick en que caen (−1: apuntalada o nada). */
  derrumbe: [number[], number, number] = [[], -1, -1];
  /** Hechos de otros tramos oídos con el módulo abierto (estano:falta, bosque:raleado). */
  oido = new Set<string>();
  /** Para las pruebas: animales que tiran (sin esto, los de la crianza). */
  tiroHook: (() => number) | null = null;
  version = 0;
  private metalMio: MetalElab | null = null;
  readonly nivel: (typeof NIVELES)[number];

  constructor(readonly sim: Sim, readonly st: SystemsState, dificultad?: string) {
    this.nivel = (NIVELES as readonly string[]).includes(dificultad ?? "") ? (dificultad as (typeof NIVELES)[number]) : "clasico";
  }

  // ---------------------------------------------------------------- saber

  /** ¿La colonia sabe `id`? Dado, con algún portador vivo o en el saber de la partida. */
  sabe(id: string): boolean {
    return this.dados.has(id) || this.portadores(id) > 0 || !!saberOf(this.sim)?.has(id);
  }
  portadores(id: string): number {
    const l = this.saben.get(id);
    if (l && l.length) return l.length;
    const def = SABER_GREMIO.get(id);
    // Un saber común (o del saber de la partida, cuando su era exista) no lleva portadores propios.
    if (def && (def.ensena === "comun" || this.dados.has(id))) return this.dados.has(id) || saberOf(this.sim)?.has(id) ? 1 : 0;
    return saberOf(this.sim)?.has(id) ? 1 : 0;
  }
  esPortador(id: string, p: number): boolean {
    return !!this.saben.get(id)?.includes(p);
  }

  /** Partida armada (testkit.ts): la colonia sabe estos saberes. Los de oficio, a los GREMIO_MIN que mejor lo harían. */
  dar(ids: readonly string[]): void {
    const adultos = this.adultos();
    for (const id of ids) {
      const def = SABER_GREMIO.get(id);
      if (!def) continue;
      if (def.ensena === "comun") {
        this.dados.add(id);
        continue;
      }
      const skill = def.gremio >= 0 ? SKILL_GREMIO[GREMIOS[def.gremio].skill] : SKILL_MINERIA;
      const orden = adultos.slice().sort((a, b) => this.nivelDe(b, skill) - this.nivelDe(a, skill) || a - b);
      for (const p of orden.slice(0, GREMIO_MIN)) this.aprender(id, p, -1, true);
    }
    this.activar();
  }

  /** `p` aprende `id` (de `de`, o -1). */
  aprender(id: string, p: number, de: number, callado = false): void {
    const l = this.saben.get(id) ?? [];
    if (l.includes(p)) return;
    l.push(p);
    this.saben.set(id, l);
    if (!callado && de >= 0) this.sim.say(T.gremio.aprendio(this.nombre(p), NOMBRE_SABER.get(id) ?? id, this.nombre(de)));
    this.version++;
  }

  private nivelDe(p: number, skill: number): number {
    return this.sim.people?.skillLevel(p, skill) ?? 0;
  }

  adultos(): number[] {
    const so = sociedadOf(this.sim);
    if (so) return so.adultos();
    const ag = this.sim.agents;
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.activity[a] !== Activity.Dead && ag.nameId[a] >= 0) out.push(ag.nameId[a]);
    return out;
  }

  private vivo(p: number): boolean {
    const pe = this.sim.people as unknown as { dead?: ArrayLike<number>; count?: number } | undefined;
    if (pe?.dead && p < (pe.count ?? Infinity)) return !pe.dead[p];
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === p) return ag.activity[a] !== Activity.Dead;
    return false;
  }

  // ---------------------------------------------------------------- ayudas

  nombre(p: number): string {
    return p >= 0 ? firstNameOf(this.sim.names[p] ?? "") || "Alguien" : "Alguien";
  }
  nombreCompleto(p: number): string {
    return p >= 0 ? (this.sim.names[p] ?? "Alguien") : "Alguien";
  }
  unaVez(k: string): boolean {
    if (this.dicho.has(k)) return false;
    this.dicho.add(k);
    return true;
  }
  cronica(s: string, x: string, a: number, i: 1 | 2 | 3 = 2): void {
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i, a: a >= 0 ? a : undefined, s: `edad:${s}`, x });
  }
  publicar(k: HechoEdad, persona: number, casilla: number, causa: string): void {
    publicarEdad(this.sim, { k, tick: this.sim.tick, persona, casilla, ciudad: 0, causa });
  }
  /** El momento de la primera vez de un saber del tramo (una por partida). */
  primeraVez(id: string, p: number, pos: number, cronica?: string): void {
    if (this.firsts.has(id)) return;
    this.firsts.add(id);
    const def = SABER_GREMIO.get(id);
    const texto = (def?.primera ?? id).replace("{n}", this.nombre(p));
    vistaOf(this.sim)?.momentoOtro(`gremios:${id}`, NOMBRE_SABER.get(id) ?? id, texto, p, pos);
    this.cronica(`gremios:${id}`, cronica ?? texto, p, 1);
  }
  mena(): number {
    return Math.max(0, (this.sim.mined[Mat.Hierro] ?? 0) - this.menaUsada);
  }
  lena(): number {
    return stoneAgeOf(this.sim)?.fuel ?? 0;
  }
  gastarLena(n: number): boolean {
    const sa = stoneAgeOf(this.sim);
    if (!sa || sa.fuel < n) return false;
    sa.fuel -= n;
    return true;
  }
  objetoAlto(): Objeto | undefined {
    return this.alto.pos >= 0 ? vistaOf(this.sim)?.objetoEn(this.alto.pos) : undefined;
  }
  /** Casillas con un colono encima (para no rebrotar ni derrumbar sobre nadie). */
  ocupadas(): Set<number> {
    const ag = this.sim.agents;
    const s = new Set<number>();
    for (let a = 0; a < ag.count; a++) if (ag.activity[a] !== Activity.Dead) s.add(ag.pos[a]);
    return s;
  }
  /** Lo que salió de un taller con gremio formado lleva su sello (E18). */
  sellar(g: number): void {
    if (!this.sabe("sello_gremio")) return;
    const gr = this.gremios.find((x) => x.g === g);
    if (!gr) return;
    gr.sellos++;
    if (gr.sellos === 1) this.primeraVez("sello_gremio", gr.miembros[0] ?? -1, -1);
  }
  animales(): number {
    if (this.tiroHook) return this.tiroHook();
    const cr = crianzaOf(this.sim);
    if (!cr) return 0;
    return cr.criados.filter((c) => (c.uso === "carga" || c.uso === "arado") && !c.arisco).length;
  }

  // ---------------------------------------------------------------- activación

  /** Desde ahora el tramo tiene estado que guardar y ganchos puestos. Una sola vez. */
  activar(): void {
    if (this.activo) return;
    this.activo = true;
    const sim = this.sim;
    sim.saveHooks.set(GREMIOS_BLOB, () => this.serialize());
    ganchosEdades(sim).saber.push({ sirve: (id) => this.sirve(id), dormido: () => false });
    this.metalMio = metalPropio(this);
    this.encadenar();
    const ai = aireOf(sim);
    // El humo de los hornos y la nube de la carga, encadenado delante de lo que haya (10a lo pisa al activarse: se rehace por día).
    if (ai) this.envolverHumo();
    const vi = vistaOf(sim);
    if (vi) {
      const prev = vi.tarjetaExtraHook;
      vi.tarjetaExtraHook = (o) => hierroTarjeta(this, o) ?? prev?.(o) ?? null;
      const c0 = vi.conserva.bind(vi);
      vi.conserva = (raw: number) => c0(raw) + this.conservaPropia();
    }
    const so = sociedadOf(sim);
    if (so)
      so.gremiosHook = {
        bandos: (adultos) => {
          const set = new Set(adultos);
          return this.gremios.map((g) => ({ k: `g${g.g}`, m: g.miembros.filter((p) => set.has(p)) }));
        },
        nombre: (k) => GREMIOS[Number(k.slice(1))]?.nombre ?? "Un gremio",
        porque: (k) => {
          const g = this.gremios.find((x) => x.g === Number(k.slice(1)));
          return T.gremio.bandoPorque(GREMIOS[Number(k.slice(1))]?.nombre ?? "Un gremio", !!g && g.agravio > sim.tick);
        },
        contra: (k) => {
          const g = this.gremios.find((x) => x.g === Number(k.slice(1)));
          return !!g && g.agravio > sim.tick;
        },
      };
    const de = defensaOf(sim);
    if (de) de.muroHook = (boca) => (this.almenas[0] === 1 && this.almenas[1] === boca ? 2 : 0);
    this.envolverHuertos();
    this.version++;
  }

  private encadenar(): void {
    const el = elaboracionOf(this.sim);
    if (el && this.metalMio && (this.sabe("forja") || this.hierro + this.acero > 0)) encadenarMetal(el, this.metalMio);
  }

  private humoPropio: (() => [number, number][]) | null = null;
  private envolverHumo(): void {
    const ai = aireOf(this.sim);
    if (!ai || (this.humoPropio && ai.fuentesExtra === this.humoPropio)) return;
    const prev = ai.fuentesExtra;
    this.humoPropio = () => {
      const out = prev ? prev() : [];
      if (this.alto.est === Alto.Encendido) out.push([this.alto.pos, HUMO_NUBE]);
      if (this.nube[0] >= 0 && this.sim.tick < this.nube[1]) out.push([this.nube[0], HUMO_NUBE]);
      return out;
    };
    ai.fuentesExtra = this.humoPropio;
  }

  private envolverHuertos(): void {
    const jobs = this.st.jobs;
    const m = this.sim.map;
    for (const kind of [JOB_SEMBRAR, JOB_ESCARDAR]) {
      const cj = jobs.custom[kind];
      if (!cj) continue;
      const t0 = cj.time?.bind(cj);
      cj.time = (t: number) => {
        const base = t0 ? t0(t) : cj.ticks;
        return this.sabe("arado") && m.zOf(t) === 0 && this.animales() > 0 ? Math.max(1, base >> 1) : base;
      };
    }
    const cs = jobs.custom[JOB_SEMBRAR];
    if (cs) {
      const c0 = cs.complete.bind(cs);
      cs.complete = (id, t, a) => {
        c0(id, t, a);
        if (!this.sabe("almanaque")) return;
        const h = huertosOf(this.sim);
        const b = h?.bancales.find((x) => x.tiles.includes(t));
        const piso = ALMANAQUE_NIVEL >= 9 ? 175 : ALMANAQUE_NIVEL >= 6 ? 150 : ALMANAQUE_NIVEL >= 3 ? 125 : 100;
        if (b && b.mult < piso) b.mult = piso;
        this.primeraVez("almanaque", this.sim.agents.nameId[a], t);
      };
    }
  }

  /** ¿Lo sabido sirve? (la causa para la ficha ⛔). */
  sirve(id: string): string | null {
    if (id === "hierro" && this.sabe("hierro") && !this.sabe("forja")) return T.forja.sinForja;
    if (id === "gres" && this.sabe("gres") && !ganchosEdades(this.sim).fuerza?.redes().length) return T.oficios.gresSinFuelle;
    if (id === "arado" && this.sabe("arado") && this.animales() === 0) return T.huerto.aradoSinAnimal;
    if (id === "tonel" && this.sabe("tonel") && this.hierro === 0 && this.toneles === 0) return T.oficios.sinAros;
    return null;
  }

  private debeActivar(): boolean {
    for (const id of SABERES_GREMIOS) if (saberOf(this.sim)?.has(id)) return true;
    return false;
  }

  // ---------------------------------------------------------------- el tiempo

  hora(): void {
    if (!this.activo) return;
    hierroHora(this);
    altoHora(this);
    this.cargaHora();
    if (this.derrumbe[1] >= 0 && this.sim.tick >= this.derrumbe[1]) this.caer();
  }

  dia(): void {
    if (!this.activo) {
      if (this.debeActivar()) this.activar();
      else return;
    }
    const sim = this.sim;
    this.encadenar();
    this.envolverHumo();
    this.muertes();
    hierroDia(this);
    altoDia(this);
    const hoy = Math.floor(sim.tick / TICKS_PER_DAY);
    const cada = this.academia ? Math.max(1, ENSENA_DIAS >> 1) : ENSENA_DIAS;
    if (this.ultEnsena < 0 || hoy - this.ultEnsena >= cada) {
      this.ultEnsena = hoy;
      this.ensenar();
      this.pedirGremios();
      this.pedirAcademia();
    }
    this.preguntarSecreto();
    this.pedirAlmenas();
    this.oficios();
    const est = Math.floor(sim.tick / TICKS_PER_SEASON);
    if (est !== this.ultEstacion) {
      if (this.ultEstacion >= 0) {
        monteEstacion(this);
        this.compost();
      }
      this.ultEstacion = est;
    }
  }

  // ---------------------------------------------------------------- enseñar y perder

  /** Los que murieron dejan de saber; si era el último, el saber se pierde (con su crónica). */
  private muertes(): void {
    for (const [id, l] of this.saben) {
      if (!l.length) continue;
      const vivos = l.filter((p) => this.vivo(p));
      if (vivos.length === l.length) continue;
      const ultimo = l.find((p) => !vivos.includes(p))!;
      this.saben.set(id, vivos);
      if (vivos.length === 0 && !saberOf(this.sim)?.has(id)) {
        const nom = NOMBRE_SABER.get(id) ?? id;
        this.sim.say(T.gremio.perdido(nom, this.nombre(ultimo)));
        this.cronica("gremio:secreto", T.gremio.cronicaPerdido(nom, this.nombreCompleto(ultimo)), ultimo, 2);
        this.publicar("gremio:secreto", ultimo, -1, T.gremio.perdido(nom, this.nombre(ultimo)));
      }
      this.version++;
    }
    for (const g of this.gremios) g.miembros = g.miembros.filter((p) => this.vivo(p));
  }

  /** Un aprendiz por saber y vuelta (los de taller, solo con las manos: horno-alto.ts). */
  private ensenar(): void {
    const adultos = this.adultos();
    const est = Math.floor(this.sim.tick / TICKS_PER_SEASON);
    for (const def of SABER_GREMIO.values()) {
      if (def.ensena === "comun" || def.id === "hierro") continue;
      const l = this.saben.get(def.id);
      if (!l || !l.length || l.length >= ENSENA_TOPE) continue;
      const gr = def.gremio >= 0 ? this.gremios.find((x) => x.g === def.gremio) : undefined;
      const cerrado = def.ensena === "secreto" && gr && gr.cerrado && !gr.abierto;
      let elegibles = adultos.filter((p) => !l.includes(p));
      if (cerrado) {
        const dentro = elegibles.filter((p) => gr!.miembros.includes(p));
        if (dentro.length === 0 && gr!.ley && gr!.leyEst !== est) {
          gr!.leyEst = est;
        } else elegibles = dentro;
      }
      if (!elegibles.length) continue;
      const skill = def.gremio >= 0 ? SKILL_GREMIO[GREMIOS[def.gremio].skill] : SKILL_MINERIA;
      elegibles.sort((a, b) => this.nivelDe(b, skill) - this.nivelDe(a, skill) || a - b);
      const p = elegibles[0];
      this.aprender(def.id, p, l[0]);
      // Quien aprende lo del gremio entra al gremio (salvo el secreto abierto: lo aprende cualquiera).
      if (gr && !gr.miembros.includes(p) && !(def.ensena === "secreto" && gr.abierto)) gr.miembros.push(p);
    }
  }

  // ---------------------------------------------------------------- gremios

  /** Los de cada oficio que saben algo de su gremio. */
  private delOficio(g: number): number[] {
    const set = new Set<number>();
    for (const def of SABER_GREMIO.values()) if (def.gremio === g) for (const p of this.saben.get(def.id) ?? []) set.add(p);
    return [...set].sort((a, b) => a - b);
  }

  private pedirGremios(): void {
    if (!this.sabe("gremio") || this.cartas.gremio[1] >= 0) return;
    for (let g = 0; g < GREMIOS.length; g++) {
      if (this.gremios.some((x) => x.g === g)) continue;
      const m = this.delOficio(g);
      if (m.length < GREMIO_MIN) continue;
      const d = GREMIOS[g];
      this.cartas.gremio = [g, this.sim.addCard({
        title: T.gremio.carta.titulo(d.los),
        text: T.gremio.carta.texto(d.los, m.length, this.nombre(m[0])),
        options: [...T.gremio.carta.opciones],
        gravity: "neutra",
        cause: T.gremio.carta.porque(d.los, m.length),
        source: "edad:gremios:mesa",
        personId: m[0],
        auto: 1,
      })];
      return;
    }
  }

  private formarGremio(g: number): void {
    const m = this.delOficio(g);
    const d = GREMIOS[g];
    const guarda = [...SABER_GREMIO.values()].some((s) => s.gremio === g && s.ensena === "secreto");
    this.gremios.push({ g, miembros: m, cerrado: guarda, abierto: false, ley: false, agravio: 0, sellos: 0, leyEst: -1, preguntado: false });
    this.sim.say(T.gremio.nace(d.nombre));
    const nombres = m.slice(0, 4).map((p) => this.nombre(p)).join(", ");
    this.cronica("gremios:nace", T.gremio.cronica(d.nombre, nombres), m[0] ?? -1, 2);
    this.primeraVez("gremio", m[0] ?? -1, -1);
    this.version++;
    this.preguntarSecreto();
  }

  /** El gremio cierra su taller sobre un secreto que sabe: se publica y la carta ofrece abrirlo. */
  private preguntarSecreto(): void {
    if (this.cartas.secreto[1] >= 0) return;
    for (const gr of this.gremios) {
      if (gr.preguntado || !gr.cerrado) continue;
      const def = [...SABER_GREMIO.values()].find((s) => s.gremio === gr.g && s.ensena === "secreto" && (this.saben.get(s.id)?.length ?? 0) > 0);
      if (!def) continue;
      gr.preguntado = true;
      const d = GREMIOS[gr.g];
      const nom = NOMBRE_SABER.get(def.id) ?? def.id;
      const n = this.saben.get(def.id)!.length;
      this.publicar("gremio:secreto", gr.miembros[0] ?? -1, -1, T.gremio.secreto.porque(nom));
      this.cartas.secreto = [gr.g, this.sim.addCard({
        title: T.gremio.secreto.titulo,
        text: T.gremio.secreto.texto(d.nombre, nom, n),
        options: [...T.gremio.secreto.opciones],
        gravity: "neutra",
        cause: T.gremio.secreto.porque(nom),
        source: "edad:gremios:secreto",
        auto: 0,
      })];
      this.version++;
      return;
    }
  }

  private elegirSecreto(g: number, option: number): void {
    const gr = this.gremios.find((x) => x.g === g);
    if (!gr) return;
    const def = [...SABER_GREMIO.values()].find((s) => s.gremio === g && s.ensena === "secreto" && (this.saben.get(s.id)?.length ?? 0) > 0);
    const nom = def ? (NOMBRE_SABER.get(def.id) ?? def.id) : "";
    const d = GREMIOS[g];
    if (option === 1) {
      gr.abierto = true;
      gr.agravio = this.sim.tick + AGRAVIO_DIAS * TICKS_PER_DAY;
      this.sim.say(T.gremio.abierto(nom, d.nombre));
      this.cronica("gremios:abierto", T.gremio.abierto(nom, d.nombre), -1, 2);
    } else if (option === 2) {
      gr.ley = true;
      this.sim.say(T.gremio.ley(nom));
    } else this.sim.say(T.gremio.respetado(nom));
    this.version++;
  }

  // ---------------------------------------------------------------- academia

  private sabios(): number[] {
    return this.adultos().filter((p) => [SKILL_ARTESANIA, SKILL_AGRICULTURA, SKILL_MINERIA].some((s) => this.nivelDe(p, s) >= ACADEMIA_NIVEL));
  }

  private pedirAcademia(): void {
    if (this.academia || !this.sabe("academia") || this.cartas.academia >= 0 || this.dicho.has("academia_no")) return;
    const s = this.sabios();
    if (s.length < ACADEMIA_SABIOS) return;
    this.cartas.academia = this.sim.addCard({
      title: T.academia.carta.titulo,
      text: T.academia.carta.texto(s.length),
      options: [...T.academia.carta.opciones],
      gravity: "buena",
      cause: T.academia.carta.porque,
      source: "edad:gremios:academia",
      auto: 1,
    });
  }

  private abrirAcademia(): void {
    if (this.sim.stock.stone < ACADEMIA_PIEDRA) return;
    this.sim.stock.stone -= ACADEMIA_PIEDRA;
    this.academia = true;
    this.sim.say(T.academia.abre);
    this.cronica("gremios:academia", T.academia.cronica, -1, 2);
    this.primeraVez("academia", -1, -1);
    this.version++;
  }

  // ---------------------------------------------------------------- oficios (E15 a E21)

  private oficios(): void {
    const n = this.adultos().length;
    const fuelle = !!ganchosEdades(this.sim).fuerza?.redes().some((r) => r.da > 0);
    if (this.sabe("tonel") && this.toneles < Math.ceil(n / TONEL_CADA) && this.lena() >= LENA_RESERVA + TONEL_LENA) {
      const aros = (this.toneles + 1) % TONEL_AROS_CADA === 0;
      if (aros && this.hierro === 0) {
        if (this.unaVez("tonel_aros")) this.sim.say(T.oficios.sinAros);
      } else {
        if (aros) this.hierro--;
        this.gastarLena(TONEL_LENA);
        this.toneles++;
        this.primeraVez("tonel", this.portador("tonel"), -1);
        this.sellar(1);
      }
    }
    if (this.sabe("soplado") && this.botellas < Math.ceil(n / BOTELLA_CADA) && this.lena() >= LENA_RESERVA + BOTELLA_LENA) {
      this.gastarLena(BOTELLA_LENA);
      this.botellas++;
      this.primeraVez("soplado", this.portador("soplado"), -1);
      this.sellar(1);
    }
    if (this.sabe("gres") && this.gres < Math.ceil(n / GRES_CADA)) {
      if (!fuelle) {
        if (this.unaVez("gres_fuelle")) this.sim.say(T.oficios.gresSinFuelle);
      } else if (this.lena() >= LENA_RESERVA + GRES_LENA && this.sim.stock.stone >= GRES_PIEDRA) {
        this.gastarLena(GRES_LENA);
        this.sim.stock.stone -= GRES_PIEDRA;
        this.gres++;
        this.primeraVez("gres", this.portador("gres"), -1);
        this.sellar(1);
      }
    }
    if (this.sabe("remiendo_oro") && this.unaVez("remiendo")) this.sim.say(T.oficios.remiendo);
    if (this.sabe("calibre") && this.unaVez("calibre")) this.sim.say(T.oficios.calibre);
  }

  private portador(id: string): number {
    return this.saben.get(id)?.[0] ?? -1;
  }

  /** % que la comida cruda deja de pudrirse por toneles, botellas y gres. */
  conservaPropia(): number {
    if (!this.activo) return 0;
    const t = Math.min(CONSERVA_TONEL, this.toneles * 5);
    return Math.min(CONSERVA_MAX, t + this.botellas * CONSERVA_BOTELLA + this.gres * CONSERVA_GRES);
  }

  /** Montón que calienta: materia para las camas de los bancales, por estación. */
  private compost(): void {
    if (!this.sabe("monton_calienta")) return;
    const h = huertosOf(this.sim);
    if (!h) return;
    const montones = Math.max(1, Math.ceil(this.adultos().length / COMPOST_CADA));
    h.materia += COMPOST_MATERIA * montones;
    this.primeraVez("monton_calienta", this.portador("monton_calienta"), -1);
  }

  // ---------------------------------------------------------------- muro con almenas (W18)

  private pedirAlmenas(): void {
    if (!this.sabe("almenas") || this.almenas[0] >= 0 || this.cartas.almenas >= 0 || this.dicho.has("almenas_no")) return;
    const boca = defensaOf(this.sim)?.bocaPrincipal() ?? -1;
    if (boca < 0) return;
    const quien = this.adultos()[0] ?? -1;
    this.cartas.almenas = this.sim.addCard({
      title: T.almenas.carta.titulo,
      text: T.almenas.carta.texto(this.nombre(quien)),
      options: [...T.almenas.carta.opciones],
      gravity: "neutra",
      cause: T.almenas.carta.porque,
      source: "edad:gremios:almenas",
      lugar: boca,
      auto: 1,
    });
  }

  private levantarAlmenas(): void {
    const boca = defensaOf(this.sim)?.bocaPrincipal() ?? -1;
    if (boca < 0) return;
    if (this.sim.stock.stone < ALMENAS_PIEDRA) {
      this.sim.say(T.almenas.sinPiedra);
      return;
    }
    this.sim.stock.stone -= ALMENAS_PIEDRA;
    this.almenas = [0, boca];
    this.st.jobs.create(boca, JOB_OBRA_GREMIO);
    this.version++;
  }

  /** Fin de una obra del tramo: la torre del horno o el muro con almenas. */
  obraTerminar(t: number, a: number): void {
    if (this.alto.est === Alto.Obra && t === this.alto.pos) altoHecho(this);
    else if (this.almenas[0] === 0 && t === this.almenas[1]) {
      this.almenas[0] = 1;
      const p = this.sim.agents.nameId[a];
      this.sim.say(T.almenas.hecho(this.nombre(p)));
      this.primeraVez("almenas", p, t);
      this.version++;
    }
  }

  obraTicks(t: number): number {
    return t === this.alto.pos ? ALTO_TICKS : ALMENAS_TICKS;
  }

  // ---------------------------------------------------------------- polvo que truena (W19)

  private ponerCarga(x0: number, y0: number, x1: number, y1: number, z: number): string | null {
    const m = this.sim.map;
    if (!this.sabe("polvo_que_truena")) return T.carga.noSaben;
    if (![x0, y0, x1, y1, z].every(Number.isInteger) || z < 0 || z >= m.d) return T.ordenes.nada;
    const ax = Math.max(0, Math.min(x0, x1)), bx = Math.min(m.w - 1, Math.max(x0, x1));
    const ay = Math.max(0, Math.min(y0, y1)), by = Math.min(m.h - 1, Math.max(y0, y1));
    const tiles: number[] = [];
    for (let y = ay; y <= by; y++)
      for (let x = ax; x <= bx; x++) {
        const i = m.idx(x, y, z);
        const tl = m.tiles[i];
        if ((tl === Tile.Rock || tl === Tile.Ore) && m.marks[i] === Mark.None && m.mats[i] !== Mat.Arbol) tiles.push(i);
      }
    if (!tiles.length) return T.carga.noRoca;
    if (tiles.length > CARGA_MAX) return T.carga.grande(CARGA_MAX);
    for (const i of tiles) {
      m.setMark(i, Mark.Carga);
      this.st.jobs.create(i, JOB_CARGA);
      this.carga.push(i);
    }
    this.sim.say(T.carga.puesta(tiles.length));
    this.version++;
    return null;
  }

  /** Alguien puso la carga: si hay con qué, truena todo el grupo de una vez. */
  cargaTerminar(t: number, a: number): void {
    const sim = this.sim;
    const m = sim.map;
    if (!this.carga.includes(t)) return;
    if (!this.gastarLena(CARGA_LENA)) {
      if (this.unaVez("carga_sin_lena")) sim.say(T.carga.sinLena);
      return; // la marca queda; cargaHora vuelve a pedir el trabajo
    }
    const p = sim.agents.nameId[a];
    const abiertas: number[] = [];
    for (const i of this.carga) {
      const id = this.st.jobs.jobAt[i];
      if (id >= 0) cancelJob(sim, this.st, id);
      if (m.marks[i] === Mark.Carga) m.clearMark(i);
      if (m.tiles[i] !== Tile.Rock && m.tiles[i] !== Tile.Ore) continue;
      m.setMark(i, Mark.Dig);
      const dig = this.st.jobs.create(i, Mark.Dig);
      if (dig >= 0) completeJob(sim, this.st, dig, a);
      if (!TILE_INFO[m.tiles[i]].solid) abiertas.push(i);
    }
    this.carga = [];
    this.nube = [t, sim.tick + NUBE_H * HORA_TICKS];
    sim.say(T.carga.truena(this.nombre(p), abiertas.length));
    this.cronica("gremios:carga", T.carga.cronica(this.nombreCompleto(p), abiertas.length), p, 2);
    this.primeraVez("polvo_que_truena", p, t);
    this.crujir(abiertas);
    this.version++;
  }

  /** Una galería abierta de golpe y ancha cruje: aviso de derrumbe con su plazo. */
  private crujir(abiertas: number[]): void {
    const m = this.sim.map;
    const set = new Set(abiertas);
    const vecinasAbiertas = (i: number) => {
      const x = m.xOf(i), y = m.yOf(i), z = m.zOf(i);
      let n = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= m.w || yy >= m.h) continue;
        if (!TILE_INFO[m.tiles[m.idx(xx, yy, z)]].solid) n++;
      }
      return n;
    };
    const anchas = abiertas.filter((i) => vecinasAbiertas(i) >= 3).sort((a, b) => vecinasAbiertas(b) - vecinasAbiertas(a) || a - b);
    if (!anchas.length || set.size < 3) return;
    const h = DERRUMBE_AVISO_H[this.nivel];
    const caen = anchas.slice(0, DERRUMBE_CASILLAS);
    this.derrumbe = [caen, this.sim.tick + h * HORA_TICKS, this.sim.addCard({
      title: T.carga.aviso.titulo,
      text: T.carga.aviso.texto(h),
      options: [...T.carga.aviso.opciones],
      gravity: "amenaza",
      cause: T.carga.aviso.porque,
      source: "edad:gremios:cruje",
      lugar: caen[0],
      auto: 0,
    })];
    this.cartas.derrumbe = this.derrumbe[2];
    this.publicar("mina:cruje", -1, caen[0], T.carga.aviso.porque);
  }

  private apuntalar(): void {
    if (this.derrumbe[1] < 0) return;
    if (this.sim.stock.stone < APUNTALAR_PIEDRA) {
      this.sim.say(T.carga.sinPiedra);
      return;
    }
    this.sim.stock.stone -= APUNTALAR_PIEDRA;
    this.derrumbe = [[], -1, -1];
    this.sim.say(T.carga.apuntalada);
    this.version++;
  }

  /** Vence el plazo: cae la roca floja sobre las casillas sin nadie (nadie muere). */
  private caer(): void {
    const m = this.sim.map;
    const ocup = this.ocupadas();
    let k = 0;
    for (const i of this.derrumbe[0]) {
      if (ocup.has(i) || TILE_INFO[m.tiles[i]].solid || m.tiles[i] === Tile.Stair) continue;
      m.setTile(i, Tile.Rock);
      k++;
    }
    this.derrumbe = [[], -1, -1];
    this.cartas.derrumbe = -1;
    if (k > 0) {
      this.sim.say(T.carga.cae(k));
      this.cronica("gremios:derrumbe", T.carga.cae(k), -1, 2);
    }
    this.version++;
  }

  private cargaHora(): void {
    if (!this.carga.length) return;
    const m = this.sim.map;
    // Lo que el jugador quitó deja de esperar; lo que espera sin trabajo lo vuelve a pedir.
    this.carga = this.carga.filter((i) => m.marks[i] === Mark.Carga);
    for (const i of this.carga) if (this.st.jobs.jobAt[i] < 0) this.st.jobs.create(i, JOB_CARGA);
  }

  // ---------------------------------------------------------------- órdenes y cartas

  orden(c: Command): void {
    if (c.type !== "gremios") return;
    const o = c as OrdenGremios;
    let causa: string | null = null;
    if (o.act === "alto_poner") causa = altoPoner(this);
    else if (o.act === "alto_encender") causa = altoEncender(this);
    else if (o.act === "alto_apagar") altoPedirApagar(this);
    else if (o.act === "monte_quitar") {
      if (this.monte) {
        this.monte = null;
        this.sim.say(T.monte.quitado);
        this.version++;
      }
    } else if (o.act === "monte") causa = this.sabe("monte_rebrote") ? trazarMonte(this, o.x0, o.y0, o.x1, o.y1) : T.monte.noSaben;
    else if (o.act === "carga") causa = this.ponerCarga(o.x0, o.y0, o.x1, o.y1, o.z);
    if (causa) this.sim.say(causa);
  }

  choose(card: number, option: number): void {
    if (!this.activo) return;
    const c = this.cartas;
    if (card === c.apagar) altoElegir(this, option);
    else if (card === c.gremio[1]) {
      const g = c.gremio[0];
      c.gremio = [-1, -1];
      if (option === 0) this.formarGremio(g);
    } else if (card === c.secreto[1]) {
      const g = c.secreto[0];
      c.secreto = [-1, -1];
      this.elegirSecreto(g, option);
    } else if (card === c.academia) {
      c.academia = -1;
      if (option === 0) this.abrirAcademia();
      else this.dicho.add("academia_no");
    } else if (card === c.almenas) {
      c.almenas = -1;
      if (option === 0) this.levantarAlmenas();
      else this.dicho.add("almenas_no");
    } else if (card === c.derrumbe) {
      c.derrumbe = -1;
      if (option === 0) this.apuntalar();
    }
  }

  oir(k: string): void {
    if (this.activo && (k === "estano:falta" || k === "bosque:raleado") && !this.oido.has(k)) this.oido.add(k);
  }

  // ---------------------------------------------------------------- pruebas del paso de era

  pruebaHierro(): PruebaMedida {
    if (this.hechas > 0) return { ok: true, linea: T.pruebas.hierro(this.hechas) };
    if (this.oido.has("estano:falta")) return { ok: false, linea: T.pruebas.estano };
    return { ok: false, linea: T.pruebas.hierro(0) };
  }
  pruebaGremio(): PruebaMedida {
    const g = this.gremios[0];
    return g ? { ok: true, linea: T.pruebas.gremio(GREMIOS[g.g].nombre) } : { ok: false, linea: T.pruebas.sinGremio };
  }
  pruebaAcademia(): PruebaMedida {
    return this.academia ? { ok: true, linea: T.pruebas.academia } : { ok: false, linea: T.pruebas.sinAcademia };
  }
  pruebaBosque(): PruebaMedida {
    if (this.alto.raleado) return { ok: true, linea: T.pruebas.bosque(30) };
    if (this.oido.has("bosque:raleado")) return { ok: true, linea: T.pruebas.bosqueOido };
    return { ok: false, linea: T.pruebas.sinBosque };
  }

  // ---------------------------------------------------------------- vista

  /** Para Snapshot.edades (10i): el monte de turnos. */
  foto(): Partial<EdadesFoto> {
    const monte = fotoMonte(this);
    return monte ? { monte } : {};
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const b: Bloque = {
      v: EDADES_FORMAT,
      dados: [...this.dados].sort(),
      saben: [...this.saben.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)),
      ayudas: [...this.ayudas.entries()].sort((a, b) => a[0] - b[0]),
      dicho: [...this.dicho].sort(),
      firsts: [...this.firsts].sort(),
      n: [this.menaUsada, this.esponjas, this.hierro, this.acero, this.colado, this.mitades, this.hechas, this.toneles, this.botellas, this.gres, this.academia ? 1 : 0, this.ultEnsena, this.ultEstacion],
      alto: this.alto,
      monte: this.monte,
      gremios: this.gremios,
      cartas: this.cartas,
      almenas: this.almenas,
      carga: this.carga,
      nube: this.nube,
      derrumbe: this.derrumbe,
      oido: [...this.oido].sort(),
    };
    const u = new TextEncoder().encode(JSON.stringify(b));
    return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer | Uint8Array): void {
    const b = parseGremiosBlob(buf);
    if (!b) return;
    this.dados = new Set(b.dados);
    this.saben = new Map(b.saben);
    this.ayudas = new Map(b.ayudas);
    this.dicho = new Set(b.dicho);
    this.firsts = new Set(b.firsts);
    const n = b.n;
    [this.menaUsada, this.esponjas, this.hierro, this.acero, this.colado, this.mitades, this.hechas, this.toneles, this.botellas, this.gres] = n.slice(0, 10);
    this.academia = n[10] === 1;
    this.ultEnsena = n[11] ?? -1;
    this.ultEstacion = n[12] ?? -1;
    this.alto = b.alto;
    this.monte = b.monte;
    this.gremios = b.gremios;
    this.cartas = b.cartas;
    this.almenas = b.almenas;
    this.carga = b.carga;
    this.nube = b.nube;
    this.derrumbe = b.derrumbe;
    this.oido = new Set(b.oido);
  }
}

/** Valida un bloque "gremios" (lanza si está dañado; null si es de un FORMAT que no se conoce: empieza de cero). */
export function parseGremiosBlob(buf: ArrayBuffer | Uint8Array): Bloque | null {
  const o = JSON.parse(new TextDecoder().decode(buf)) as Partial<Bloque>;
  if (!o || typeof o !== "object") throw new Error("Bloque gremios dañado.");
  if (o.v !== EDADES_FORMAT) return null;
  if (!Array.isArray(o.n) || !o.alto || !o.cartas) throw new Error("Bloque gremios dañado.");
  const arr = <X>(v: unknown): X[] => (Array.isArray(v) ? (v as X[]) : []);
  return {
    v: o.v,
    dados: arr<string>(o.dados),
    saben: arr<[string, number[]]>(o.saben),
    ayudas: arr<[number, number]>(o.ayudas),
    dicho: arr<string>(o.dicho),
    firsts: arr<string>(o.firsts),
    n: o.n,
    alto: o.alto,
    monte: o.monte ?? null,
    gremios: arr<Gremio>(o.gremios),
    cartas: o.cartas,
    almenas: (o.almenas ?? [-1, -1]) as [number, number],
    carga: arr<number>(o.carga),
    nube: (o.nube ?? [-1, 0]) as [number, number],
    derrumbe: (o.derrumbe ?? [[], -1, -1]) as [number[], number, number],
    oido: arr<string>(o.oido),
  };
}

/** Compone una prueba con la que otro tramo ya hubiera registrado (vale si cualquiera vale). */
function registrarPrueba(sim: Sim, id: string, f: () => PruebaMedida): void {
  const pr = ganchosEdades(sim).pruebas;
  const prev = pr.get(id);
  pr.set(id, prev ? () => {
    const a = f();
    if (a.ok) return a;
    const b = prev();
    return b.ok ? b : a;
  } : f);
}

/**
 * Instala el tramo (en registerSystems, después de los carros y antes de los sucesos raros de las edades). Sin saber
 * del tramo ni bloque guardado no hace más que mirar una vez por día si la colonia ya sabe algo de esto.
 */
export function installGremios(sim: Sim, st: SystemsState, dificultad?: string): Gremios {
  const g = new Gremios(sim, st, dificultad);
  modules.set(sim, g);
  const blob = sim.restoreBlobs?.[GREMIOS_BLOB];
  if (blob) {
    g.restore(blob);
    delete sim.restoreBlobs![GREMIOS_BLOB];
    g.activar();
  }
  st.jobs.custom[JOB_HORNO_BAJO] = { ticks: 240, complete: (_id, t, a) => bajoTerminar(g, t, a), label: (w) => T.bajo.label(w) };
  st.jobs.custom[JOB_FORJA] = { ticks: 160, time: () => forjaTicks(g), complete: (_id, t, a) => forjaTerminar(g, t, a), label: (w) => (w ? "Martillando en el yunque" : "Va a la herrería") };
  st.jobs.custom[JOB_CARGA] = { ticks: CARGA_TICKS, complete: (_id, t, a) => g.cargaTerminar(t, a), label: (w) => T.carga.label(w) };
  st.jobs.custom[JOB_OBRA_GREMIO] = { ticks: ALMENAS_TICKS, time: (t) => g.obraTicks(t), complete: (_id, t, a) => g.obraTerminar(t, a), label: (w) => (w ? "Levantando una obra del oficio" : "Va a la obra") };
  sim.onCommand("gremios", (_s, c: Command) => g.orden(c));
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") g.choose(c.card, c.option);
  });
  oirEdades(sim, (e) => g.oir(e.k));
  registrarPrueba(sim, "hierro", () => g.pruebaHierro());
  registrarPrueba(sim, "gremio_archivo", () => g.pruebaGremio());
  registrarPrueba(sim, "academia", () => g.pruebaAcademia());
  registrarPrueba(sim, "bosque", () => g.pruebaBosque());
  sim.addSystem({ name: "gremios-hora", period: HORA_TICKS, offset: 41, run: () => g.hora() });
  sim.addSystem({ name: "gremios-dia", period: TICKS_PER_DAY, offset: 643, run: () => g.dia() });
  return g;
}

export { OBJ_HORNO_ALTO };
