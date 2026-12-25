/**
 * Enanos que trabajan solos, tramo 3: "Comer y sacar piedra solos" (diseño "Enanos que trabajan solos (autonomía)" de
 * docs/diseno.md; decisión "Autonomía, tramo 3 …" en docs/decisiones.md; cimientos 13 (h) y 20).
 *
 * Este módulo SOLO DECIDE; ejecutan los de siempre:
 *  - COMER falta si la comida guardada está por debajo de la meta del modo (calmo 10 días, clásico 6, Desquiciado 3)
 *    o si los huertos dan en invierno menos de lo que comen. Entonces la colonia pide a la cava la SALA DEL HUERTO
 *    (`SalaTipo.Huerto`: fantasma, causa, Quitar, No aquí y Así no de siempre) en el nivel que dice el evaluador del
 *    sitio del huerto (systems/sitio-huerto.ts: con ❄ 3, debajo de la roca que hiela) y, cavada, planta su suelo con
 *    `Sim.buildFarm` (2 🪨 por casilla; el cultivo lo elige huertos.ts). Mientras no haya sala del huerto y la comida
 *    esté por debajo de su meta, también al sol, en la zona de huertos del plano, donde el evaluador dé lo suficiente.
 *    Paran cuando los huertos dan META_HUERTO por enano. Nunca más casillas de las que la semilla puede sembrar.
 *  - PIEDRA falta cuando no alcanza para lo que viene (las casillas de huerto que faltan más una reserva): la cava
 *    abre una CANTERA (`SalaTipo.Cantera`, roca sana, el tope de 24 juntas), de a una, hasta CANTERA_POR_ADULTO
 *    casillas por adulto en toda la partida.
 *
 * Solo desde "Hacen mucho" (cimiento 20): por debajo no hace nada. Sin azar; nada del tamaño del mapa (la sala del
 * huerto y una ventana chica alrededor del núcleo). Bloque "autonomia" (JSON, FORMAT 1: las casillas de cantera ya
 * puestas) solo desde la primera cantera: una partida que no llegó a eso tiene el mismo `stateHash` que sin el módulo.
 * `registerSystems(sim, { autonomia: false })` no lo instala.
 */
import { Activity } from "../agents";
import { Tile, Mark } from "../map";
import type { Sim } from "../sim";
import type { SystemsState } from "./state";
import { dateOf } from "../calendar";
import { obrasOf } from "./obras";
import { cavaOf, type PedidoSala } from "./cava";
import { huertosOf, BOLLO, BARBA } from "./huertos";
import { planoOf } from "./plano";
import { vistaOf } from "./vista";
import { zonasOf } from "../zonas";
import { exteriorOf } from "../exterior";
import { nivelSinHelada, pctHuerto } from "./sitio-huerto";
import { FARM_COST, SEMILLA_CASILLAS } from "./tuning";
import { Autonomia } from "../../content/obras";
import { SalaTipo, CAVA3 } from "../../content/cava";
import type { DificultadId } from "../../content/dificultad";

export const AUTONOMIA_BLOB = "autonomia";
const FORMAT = 1;

/** Días de comida guardada que quiere tener cada modo (tabla "Modos y eras" del diseño). */
export const COMIDA_DIAS: Readonly<Record<DificultadId, number>> = { calmo: 10, clasico: 6, caotico: 3 };
/** Raciones por enano y día que comen, y las que quieren de los huertos antes de parar de plantar. */
const COME = 1;
export const META_HUERTO = 1.25;
/** Lo que da una casilla de bollo entera por día ((rinde − semilla) / ciclo); para contar cuántas faltan. */
const CASILLA_DA = 0.3125;
/** Casillas de huerto que se piden de una vez como mucho (la cuenta de la piedra que falta). */
const FALTAN_MAX = 24;
/** Piedra que se guarda para lo demás (hogueras, herramientas, jergones). */
export const PIEDRA_RESERVA = 10;
/** Al plantar, nunca bajar de esto (la próxima hoguera). */
const PIEDRA_GUARDA = 4;
/** Tope de "Hacen mucho": casillas de cantera por adulto en toda la partida. */
export const CANTERA_POR_ADULTO = 40;
/** Casillas de una cantera (MEDIDA de cava.ts más la puerta): lo que se descuenta del tope antes de pedirla. */
const CANTERA_CASILLAS = 13;
/** Al sol: hasta estas casillas, a lo sumo a RADIO_SOL del núcleo, y solo donde el evaluador da PCT_SOL o más. */
const SOL_MAX = 12;
const RADIO_SOL = 7;
const PCT_SOL = 25;
/** Cada cuánto se mira si hay que plantar (ticks). */
export const AUTONOMIA_PERIODO = 50;

const modules = new WeakMap<Sim, Autonomia3>();

export function autonomiaOf(sim: Sim): Autonomia3 | undefined {
  return modules.get(sim);
}

/** Lo que dice la cuenta de la comida. */
export interface Comer {
  /** Vivos que comen, días de comida guardada y lo que dan los huertos en invierno por día. */
  vivos: number;
  dias: number;
  rinde: number;
  /** ¿Falta? (bajo la meta del modo, o los huertos dan menos de lo que comen) */
  falta: boolean;
  /** ¿Hay que plantar? (falta y los huertos no llegan a META_HUERTO por enano) */
  plantar: boolean;
  /** Casillas de huerto que faltan (aprox., hasta FALTAN_MAX). */
  faltan: number;
}

export class Autonomia3 {
  /** Casillas de cantera ya puestas (el tope por adulto). */
  cantera = 0;
  private guardado = false;

  constructor(
    private readonly sim: Sim,
    private readonly st: SystemsState,
    private readonly difInicial: DificultadId | undefined,
  ) {}

  /** ¿Lo hacen solos? Desde "Hacen mucho" (cimiento 20). */
  activo(): boolean {
    return (obrasOf(this.sim)?.autonomia ?? Autonomia.Basico) >= Autonomia.Mucho;
  }

  /** La dificultad de la partida (la guardada en "exterior" manda; si no, la de al crearla). */
  dificultad(): DificultadId {
    return (exteriorOf(this.sim)?.dif.id ?? this.difInicial ?? "clasico") as DificultadId;
  }

  metaDias(): number {
    return COMIDA_DIAS[this.dificultad()] ?? COMIDA_DIAS.clasico;
  }

  /** Adultos N0 vivos (el tope de la cantera). */
  adultos(): number {
    const sim = this.sim;
    const ag = sim.agents;
    ag.tierLists();
    let n = 0;
    for (let k = 0; k < ag.n0Count; k++) {
      const a = ag.n0[k];
      if (ag.activity[a] === Activity.Dead) continue;
      if (sim.people?.lifeStage?.(ag.nameId[a]) === 0) continue;
      n++;
    }
    return n;
  }

  comer(): Comer {
    const sim = this.sim;
    const vivos = sim.agents.livingDetailed();
    const h = huertosOf(sim);
    const rinde = h ? h.foodPerDay(3) : 0;
    const dias = vivos > 0 ? Math.floor(sim.stock.food / vivos) : 0;
    const falta = vivos > 0 && (dias < this.metaDias() || rinde < vivos * COME);
    const meta = vivos * COME * META_HUERTO;
    const plantar = falta && rinde < meta;
    const faltan = plantar ? Math.min(FALTAN_MAX, Math.ceil((meta - rinde) / CASILLA_DA)) : 0;
    return { vivos, dias, rinde, falta, plantar, faltan };
  }

  /** Casillas que la semilla guardada todavía puede sembrar (menos las de bancales vacíos que ya la esperan). */
  semillaCasillas(): number {
    const h = huertosOf(this.sim);
    if (!h) return 0;
    let espera = 0;
    for (const b of h.bancales) if (!b.fallow && b.stage === 0) espera += b.tiles.length;
    return (h.seeds[BOLLO] + h.seeds[BARBA]) * SEMILLA_CASILLAS - espera;
  }

  /** ¿Se puede plantar en la casilla? (suelo libre, sin marca, sin obra ni objeto, sin zona ni veto tuyo) */
  private libre(i: number): boolean {
    const sim = this.sim;
    const m = sim.map;
    if (m.tiles[i] !== Tile.Open || m.marks[i] !== Mark.None) return false;
    if (this.st.jobs.jobAt[i] >= 0) return false;
    const ob = obrasOf(sim);
    if (ob && (ob.obraAt(i) || ob.zonaProhibida(i) !== null)) return false;
    if (vistaOf(sim)?.ocupa(i)) return false;
    const zk = zonasOf(sim)?.zonaEn(i) ?? null;
    if (zk === "noaqui" || zk === "nopasar") return false;
    return true;
  }

  /** ¿Pega con una hoguera o una escalera (a 1 casilla)? Ahí no se planta: chispas y paso. */
  private pegaFuegoOEscalera(i: number): boolean {
    const m = this.sim.map;
    const W = m.w,
      plane = W * m.h;
    const z = Math.floor(i / plane),
      x = i % W,
      y = Math.floor((i % plane) / W);
    for (let yy = Math.max(0, y - 1); yy <= Math.min(m.h - 1, y + 1); yy++)
      for (let xx = Math.max(0, x - 1); xx <= Math.min(W - 1, x + 1); xx++) {
        const t = m.tiles[z * plane + yy * W + xx];
        if (t === Tile.Hearth || t === Tile.Stair) return true;
      }
    return false;
  }

  /** El suelo libre de las salas del huerto ya cavadas (sin la puerta), en orden. */
  private sueloDeSalas(): number[] {
    const cv = cavaOf(this.sim);
    if (!cv) return [];
    const out: number[] = [];
    for (const s of cv.hechas(SalaTipo.Huerto)) for (let k = 1; k < s.celdas.length; k++) if (this.libre(s.celdas[k])) out.push(s.celdas[k]);
    return out;
  }

  /** La sala que la colonia pide a la cava (el gancho `Cava.pedirSala`): la del huerto primero, si no la cantera. */
  pedir(): PedidoSala | null {
    if (!this.activo()) return null;
    const sim = this.sim;
    const cv = cavaOf(sim);
    const c = this.comer();
    const libres = c.plantar ? this.sueloDeSalas().length : 0;
    // Hay suelo del huerto esperando y no hay piedra para plantarlo: primero la cantera.
    if (libres > 0 && Math.floor(sim.stock.stone) < FARM_COST * 2 && !cv?.abierta(SalaTipo.Cantera)) {
      const ca = this.cantera3(c, false);
      if (ca) return ca;
    }
    if (c.plantar && !cv?.abierta(SalaTipo.Huerto)) {
      if (libres < Math.min(c.faltan, this.semillaCasillas())) {
        // Con la comida bajo su meta, el nivel que haya (una sala a medias en invierno da hoy; bajar tarda días); si
        // no, debajo de la roca que hiela (lo que falta es el invierno).
        const z = c.dias < this.metaDias() ? 0 : nivelSinHelada(sim);
        return {
          t: SalaTipo.Huerto,
          causa: c.dias < this.metaDias() ? CAVA3.causa.comida(c.dias) : CAVA3.causa.huertos,
          z,
          causaBajada: CAVA3.causa.sinHelada,
          // Un nivel recién abierto no tiene suelo de donde salga la bajada siguiente, o no hay sitio para la sala: la
          // cantera abre el nivel (y da piedra).
          antes: () => (cv?.abierta(SalaTipo.Cantera) ? null : this.cantera3(c, true)),
        };
      }
    }
    if (cv?.abierta(SalaTipo.Cantera)) return null;
    return this.cantera3(c, false);
  }

  /** La cantera, si la piedra no alcanza (o `abrir`: para abrir el nivel) y el tope de "Hacen mucho" la deja. */
  private cantera3(c: Comer, abrir: boolean): PedidoSala | null {
    const falta = PIEDRA_RESERVA + (c.plantar ? FARM_COST * c.faltan : 0);
    const hay = Math.floor(this.sim.stock.stone);
    if ((abrir || hay < falta) && this.cantera + CANTERA_CASILLAS <= CANTERA_POR_ADULTO * this.adultos())
      return { t: SalaTipo.Cantera, causa: abrir ? CAVA3.causa.abrir : CAVA3.causa.piedra(hay, falta), z: 0, puesta: (n) => this.contarCantera(n) };
    return null;
  }

  private contarCantera(n: number): void {
    this.cantera += n;
    this.registrarGuardado();
  }

  /** Planta lo que falta (cada AUTONOMIA_PERIODO ticks). */
  plantar(): void {
    if (!this.activo()) return;
    const sim = this.sim;
    const c = this.comer();
    if (!c.plantar) return;
    // Con la comida bajo la mitad de su meta, la piedra de la próxima hoguera también va al huerto.
    const guarda = c.dias * 2 < this.metaDias() ? 0 : PIEDRA_GUARDA;
    let n = Math.min(c.faltan, this.semillaCasillas(), Math.floor((sim.stock.stone - guarda) / FARM_COST));
    if (n <= 0) return;
    const m = sim.map;
    const season = dateOf(sim.tick).season;
    let puestas = 0;
    let enSala = true;
    // Primero la sala del huerto (lo que mejor crece primero; empates por casilla).
    const salas = this.sueloDeSalas()
      .map((i) => [pctHuerto(sim, i, season), i])
      .sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (const [pct, i] of salas) {
      if (n <= 0) break;
      if (pct <= 0 || this.pegaFuegoOEscalera(i)) continue;
      if (sim.buildFarm(m.xOf(i), m.yOf(i), m.zOf(i))) {
        n--;
        puestas++;
      }
    }
    // Al sol, solo mientras no haya sala del huerto y la comida esté bajo su meta: lo único que da en los primeros días.
    const cv = cavaOf(sim);
    if (!puestas && n > 0 && c.dias < this.metaDias() && !(cv && cv.hechas(SalaTipo.Huerto).length)) {
      enSala = false;
      for (const i of this.alSol(season, n)) {
        if (sim.buildFarm(m.xOf(i), m.yOf(i), m.zOf(i))) puestas++;
      }
    }
    if (puestas > 0) sim.say(CAVA3.plantan(puestas, enSala ? CAVA3.enSala : CAVA3.arriba, c.dias < this.metaDias() ? CAVA3.porComida(c.dias) : CAVA3.porHuertos));
  }

  /** Las mejores `n` casillas al sol alrededor del núcleo (zona de huertos del plano; nunca donde el plano choca). */
  private alSol(season: number, n: number): number[] {
    const sim = this.sim;
    const pl = planoOf(sim);
    if (!pl || pl.nucleo < 0) return [];
    const m = sim.map;
    const nuc = pl.nucleo;
    if (m.zOf(nuc) !== 0) return [];
    const nx = m.xOf(nuc),
      ny = m.yOf(nuc);
    let ya = 0;
    const cands: [number, number][] = [];
    for (let y = Math.max(1, ny - RADIO_SOL); y <= Math.min(m.h - 2, ny + RADIO_SOL); y++)
      for (let x = Math.max(1, nx - RADIO_SOL); x <= Math.min(m.w - 2, nx + RADIO_SOL); x++) {
        const i = m.idx(x, y, 0);
        if (m.tiles[i] === Tile.Farm) {
          ya++;
          continue;
        }
        if (!this.libre(i) || this.pegaFuegoOEscalera(i)) continue;
        const pv = pl.valor("huerto", i);
        if (pv < 0) continue;
        const pct = pctHuerto(sim, i, season);
        if (pct < PCT_SOL) continue;
        const d = Math.max(Math.abs(x - nx), Math.abs(y - ny));
        cands.push([pv + pct - 3 * d, i]);
      }
    cands.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    return cands.slice(0, Math.max(0, Math.min(n, SOL_MAX - ya))).map((c) => c[1]);
  }

  // ---------------------------------------------------------------- guardado

  private registrarGuardado(): void {
    if (this.guardado) return;
    this.guardado = true;
    this.sim.saveHooks.set(AUTONOMIA_BLOB, () => this.serialize());
  }

  serialize(): ArrayBuffer {
    return new TextEncoder().encode(JSON.stringify({ v: FORMAT, c: this.cantera })).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = JSON.parse(new TextDecoder().decode(buf)) as { v?: unknown; c?: unknown };
    if (typeof o !== "object" || o === null || typeof o.v !== "number" || o.v > FORMAT) throw new Error("autonomia: bloque dañado");
    this.cantera = Number.isInteger(o.c) && (o.c as number) > 0 ? (o.c as number) : 0;
    this.registrarGuardado();
  }
}

/**
 * Las partidas nuevas del juego empiezan en "Hacen mucho" (recomendación 4 del diseño, aprobada por David): lo llama el
 * worker al crear la partida (y las pruebas que juegan "sin órdenes" como una partida nueva). Una partida guardada
 * conserva su ajuste; una Sim armada a mano sigue en "Lo básico solos".
 */
export function partidaNueva(sim: Sim): void {
  obrasOf(sim)?.setAutonomia(Autonomia.Mucho);
}

/** Instala el tramo 3 después de la cava (le pone su gancho `pedirSala`). */
export function installAutonomia(sim: Sim, st: SystemsState, dificultad?: DificultadId): Autonomia3 {
  const au = new Autonomia3(sim, st, dificultad);
  modules.set(sim, au);
  const blob = sim.restoreBlobs?.[AUTONOMIA_BLOB];
  if (blob) {
    au.restore(blob);
    delete sim.restoreBlobs![AUTONOMIA_BLOB];
  }
  const cv = cavaOf(sim);
  if (cv) cv.pedirSala = () => au.pedir();
  sim.addSystem({ name: "autonomia", period: AUTONOMIA_PERIODO, offset: 37, run: () => au.plantar() });
  return au;
}

