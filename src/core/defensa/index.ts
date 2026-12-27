/**
 * Fase 9, tramo 9b: LA DEFENSA Y EL CHOQUE EN LA CIUDAD (docs/diseno.md, "Fase 9: guerra y diplomacia", reglas 7, 8 y
 * 10; decisión "Fase 9b: la defensa y el choque en la ciudad" en docs/decisiones.md). Contrato en `guerra/api.ts`;
 * la fórmula, la de `guerra/formula.ts` (la misma del choque resumido de 9d).
 *
 *  - LA GUARDIA (regla 7): un oficio con su ajuste de tres niveles (Pocos 1 de 15 adultos, Lo justo 1 de 8, Muchos 1
 *    de 4). Se elige una vez por día por Combate, valentía y sin hijos chicos, sin cambiar a nadie sin motivo; el
 *    jugador saca o pone a alguien. Con una amenaza a la vista (o con más de "Pocos") practica unas horas por día:
 *    sube Combate (el doble con el poste de golpes del patio de armas) y deja ese trabajo sin hacer (la pantalla dice
 *    cuánto). En paz y en Pocos no hace nada que cambie la partida: el hash de una partida sin guerra no se mueve.
 *  - LA DEFENSA QUE SE PREPARA SOLA (cimiento 13): con una amenaza (una hueste de la 8c en marcha, una hueste en el
 *    mapa, una bestia que viene o el gancho `ganasHook` de 9a en "afilan hachas") el planificador del día suma
 *    necesidades de defensa: muro en las bocas que nadie usó en un día (dejan la principal), la tranca de la puerta,
 *    el mojón del vigía (W5), el poste de golpes (W8) y el estandarte (W9); con carta, la puerta de la boca (W4), la
 *    zanja de puntas (W6) y el humo en la boca (W7). Decide el jugador: armar a todos, el techo suelto (W7b) y anegar
 *    la vega. Todo nace fantasma un día (Quitar, No aquí) y lo levanta un colono (JOB_DEFENSA). Los muros van por el
 *    menú 🔨 (`construirOf(sim).orden("muro")`), con su fantasma de siempre.
 *  - LA HUESTE EN EL MAPA (hostiles.ts): llega por el borde, acampa frente a la boca (W10) y pide la POSTURA con una
 *    carta que pausa siempre (Cerrar la boca, Salir al paso, Tratar) y dice "lo que se espera" de cada una, calculado
 *    con `resolverResumido` sobre cinco futuros. Cerrar: la boca se tapa (la puerta o una barricada: la casilla de la
 *    escalera se vuelve roca hasta que se abre o la rompen), el enemigo saquea lo de arriba un poco cada día y golpea
 *    la boca más floja una vez por día; se va si se le acaba la comida. Salir: choque en el campo. Tratar: dar lo que
 *    piden (o el gancho `tratarHook` de 9a).
 *  - EL CHOQUE POR LANCES (regla 8): uno por hora de juego, con el flujo "choque". Trampas que saltan la primera vez
 *    y que el clan recuerda (la próxima rinden un tercio: prueba 7); el aguante que se rompe; el bando que cede.
 *  - HERIDAS (regla 10): leve y grave con `injure` (la grave con su fiebre de siempre); una de cada tres graves deja
 *    secuela (cojera, un ojo, la mano, la cara: se ve, pesa en el ánimo y da epíteto); la de muerte deja al herido
 *    caído de 6 a 24 horas con su carta (lo que ayuda: llevarlo adentro, un curandero, una hoguera) y el desenlace por
 *    `heridas.ts`; el DESENLACE lo pide a la enfermería (`st.enfermeria.desenlace`, tramo E3) y, mientras no esté,
 *    nadie muere por la herida de muerte en ninguna dificultad (ni en el acto): `ENFERMERIA_NULA`.
 *  - LO QUE QUEDA: botín (lo que llevaban), caídos enemigos (carta: curarlos y devolverlos, que se queden hasta la paz
 *    o dejarlos ir), cautivos con nombre que vuelven con la paz (`liberarCautivos`), la piedra de los caídos (W14) y
 *    la crónica (familia "defensa:").
 *
 * Lo que da a los demás: `defensaOf(sim)` con `fuerzaVista()` (para las ganas de 9a), `choque(entrada, o)` (empieza
 * el choque en la ciudad con una hueste: lo llama 9a cuando la de la 8c llega y no se le da nada), `alChoque`
 * (oyentes del resultado: `registrarChoque` de 9a, la crónica de 9g), `liberarCautivos`, `vistaGuerra()` (la parte
 * `postura` y `guardia` de `GuerraView`) y `capa(z)` (lo que dibuja la vista 3D, `Snapshot.defensa`).
 *
 * COSTO (cimiento 7): en paz, una pasada por hora que sale al instante y una por día que elige la guardia (O(adultos)).
 * En un choque, un lance por hora en O(luchadores) con enteros y un camino de marcha por grupo, calculado una vez.
 * Bloque "defensa" (JSON, FORMAT 1). Una partida vieja sin bloque empieza en paz.
 */
import { salasOf } from "../systems/salas";
import { Activity, Tier } from "../agents";
import { Tile, type GameMap } from "../map";
import type { Sim, Command } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";
import { HechoTipo } from "../cronica/api";
import { eventsOf } from "../events";
import { injure, addMoodThought } from "../events/effects";
import { heridaDeMuerte, ayudaHerida, salvadoDeMuerte, muerePorHerida } from "../events/heridas";
import type { SystemsState } from "../systems/state";
import { JOB_DEFENSA, SKILL_COMBATE } from "../systems/worktypes";
import { cancelJob } from "../systems/jobs";
import { obrasOf, sitioDefensa, defensaPide } from "../systems/obras";
import { construirOf } from "../systems/construir";
import { huertosOf } from "../systems/huertos";
import { exteriorOf } from "../exterior";
import { worldOf } from "../world";
import { guerraOf } from "../guerra";
import { zonasOf } from "../zonas";
import { armasOf } from "../elaboracion/armas";
import { elaboracionOf } from "../elaboracion";
import type { EnfermeriaHook } from "../enfermeria/api";
import {
  DEFENSA_BLOB,
  FLUJO_CHOQUE,
  HORAS_HERIDA_MUERTE,
  LANCES,
  TICKS_POR_HORA,
  amenazasValidas,
  armasDe,
  ganchosDe,
  modsDe,
  modsCriaturas,
  magiaConocida,
  type BandoId,
  type CausaVista,
  type ChoqueEntrada,
  type ChoqueResultado,
  type Golpe,
  type GrupoResumido,
  type GuerraView,
  type Luchador,
  type Lugar,
  type Modificador,
  type Postura,
  type TrampaEnFrente,
  registrarDefensa,
  modValido,
  tramoDeGanas,
  type HuesteALaPuerta,
} from "../guerra/api";
import { lance, aguante, aguanteInicial, cede, cabezas, fuerzaLuchador, herida, gradoDe, FORMULA } from "../guerra/formula";
import { DEFENSA_DIF, DEF, MIEDO, MIEDO_DIF, MIEDO_TX, GUARDIA_DE, GUARDIA_NOMBRE, NIVELES_GUARDIA, OBRA_DEF, SECUELA, SECUELAS, type DefensaDif, type DefensaObraTipo, type NivelGuardia, type SecuelaTipo } from "../../content/defensa";
import { DIFICULTAD_POR_DEFECTO, dificultadDe, type DificultadId } from "../../content/dificultad";
import { adultos, valentia, hijosChicos, nuestros, grupoEnemigo, enemigoDeEra, esperar, lugarDe, ENEMIGO, type Espera } from "./choque";
import { conEra, erasDeHueste, retrasoOrden, causasEras, lineaEras, tiradoresDe, kitsBatalla } from "../batalla/eras";
import type { BatallaVista } from "../protocol";
import { GUERRA_ERAS_TX } from "../../content/guerra-eras";
import { claseDeOrigen } from "../enfermeria/clases";
import { decidirMiedo } from "./miedo";
import { Rng } from "../rng";
import { pathfinderOf } from "../systems/index";
import { Est, Plan, nuevaBatalla, agregar, tamEscuadra, pasos, pulso, esPulso, animoLado, local, asegurar, type Batalla } from "../batalla/motor";
import { Milicia, type MiliciaBlob, type MiliciaVista } from "../milicia";
import { planCabos, aplicarMilicia, cabosAnteFingir, DecCabo, type CaboAnte, ordenar, vistaEscuadras, vistaEllos, type OrdenBatalla } from "../batalla/escuadras";
import { BATALLA, BATALLA_DIF, BATALLA_TX, CABOS_FINGE, CABOS_FINGE_TX, JEFES, JEFES_TX, Modo, PENSAR, PENSAR_DIF, PENSAR_TX, PlanE, Tiro } from "../../content/batalla";
import { creenciaNueva, contar, decidir, explicar, jefeDe, lado as ladoDe, planCampo, escuadrasEllos, puntoExplorador, razonTx, ver, verdad, type Decision, type Mundo, type Propias } from "../batalla/pensar";
import { MemoriaGuerra, MEMORIA_BLOB } from "../batalla/memoria";
import { aprender, nacerJefe, nombreRespaldo, semillaNombre, type JefeH } from "../batalla/jefes";
import { caosOf } from "../caos";
import { aireOf, HUMO_MOLESTA } from "../systems/aire";
import { BAJO, BAJO_TX, RUEDA_DIF } from "../../content/bajo-tierra";
import { FaseHostil, marchaDe, campDe, frenteDe, ticksAlCamp, posEnemigo, TICKS_POR_PASO, DIBUJA_MAX, type Hostil, type Marcha } from "./hostiles";

export { FaseHostil, type Hostil } from "./hostiles";
/** 1; 2 solo si hay algo de la guerra, parte 4 (muros golpeados o rotos, un túnel, bocas sin túnel, el día del fuego). Lee los dos. */
const FORMAT = 1;
const FORMAT_P4 = 2;
/** "Organizar en paz": con la milicia organizada (campo `mil`; lleva también lo de la parte 4). */
const FORMAT_MIL = 3;
/** La guerra, parte 6 (bajo tierra): con algo de ella (obras nuevas, túnel callado u oído, fuego, puerta de piedra). */
const FORMAT_B6 = 4;
/** La guerra, parte 8: con eras en alguna hueste o en la batalla (`Hostil.er`, `Batalla.er`/`oq`); sin ellas, el de antes. */
const FORMAT_ERAS = 8;
const DAY = TICKS_PER_DAY;
const HORA = TICKS_POR_HORA;
/** Desfases de los sistemas (no chocan con los de exterior y obras). La vista de las peleas lee el de la hora. */
export const DEFENSA_OFF_HORA = 13;
const OFF_HORA = DEFENSA_OFF_HORA;
const OFF_DIA = 617;
/** Horas de práctica por día de la guardia. */
const HORAS_PRACTICA = 4;
/** Hora del día en que el asedio golpea la boca y en que saquean lo de arriba. */
const HORA_ASALTO = 10;
const HORA_SAQUEO = 20;
/** Una victoria cuenta para la fuerza vista durante un año. */
const VICTORIA_VALE = TICKS_PER_YEAR;
/** Una propuesta rechazada no vuelve en un año. */
const VETO_TICKS = TICKS_PER_YEAR;

/** Estado de una obra de defensa. */
export const enum ObraDefEstado {
  Fantasma = 0,
  Obra = 1,
  Hecha = 2,
  /** Propuesta con carta, esperando respuesta. */
  Propuesta = 3,
}

export interface ObraDef {
  id: number;
  k: DefensaObraTipo;
  /** Casilla (la boca, para el muro y la puerta). */
  pos: number;
  e: ObraDefEstado;
  t: number;
  card: number;
  causa: string;
  /** Puerta: aguante que le queda (y tranca puesta); humo: encendido; piedra: muescas. */
  hp?: number;
  tranca?: boolean;
  n?: number;
}

/** Tipos de objeto de la capa `Snapshot.defensa` (de a seis: tipo, x, y, a, b, c). */
export const DEF_PUERTA = 1, DEF_VIGIA = 2, DEF_ZANJA = 3, DEF_HUMO = 4, DEF_TECHO = 5, DEF_PATIO = 6, DEF_ESTANDARTE = 7, DEF_PIEDRA = 8;
export const DEF_TIENDA = 9, DEF_FOGATA = 10, DEF_ENEMIGO = 11, DEF_GUARDIA = 12, DEF_CAIDO = 13, DEF_SECUELA = 14, DEF_CAUTIVO = 15;
export const DEF_STRIDE = 6;
const TIPO_CAPA: Record<DefensaObraTipo, number> = { muro: 0, tranca: 0, vigia: DEF_VIGIA, patio: DEF_PATIO, estandarte: DEF_ESTANDARTE, piedra: DEF_PIEDRA, puerta: DEF_PUERTA, zanja: DEF_ZANJA, humo: DEF_HUMO, techo: DEF_TECHO, rueda: DEF_PIEDRA, oido: DEF_VIGIA, contra: DEF_TECHO };

/** El panel 🛡 Defensa (SlowInfo.defensa). */
export interface DefensaSlow {
  nivel: number;
  niveles: { nombre: string; n: number }[];
  guardia: { p: number; nombre: string; combate: number; secuela: string }[];
  costo: string;
  practica: boolean;
  armar: boolean;
  amenaza: string | null;
  obras: { pos: number; nombre: string; icono: string; estado: string; causa: string }[];
  hostiles: { nombre: string; n: number; fase: string; postura: string; comida: number }[];
  cautivos: number;
  vega: boolean;
  techo: boolean;
  fuerza: string[];
  /** "Organizar en paz": las escuadras de la milicia (las de los cabos mientras no des una orden). */
  milicia?: MiliciaVista;
}

interface Muerte {
  p: number;
  a: number;
  /** Cuándo cayó y cuándo vence el plazo. */
  t0: number;
  t: number;
  de: string;
  card: number;
}
interface Cautivo {
  id: number;
  bando: BandoId;
  nombre: string;
  desde: number;
  /** Asalto a cabos: vino del asalto a su ciudad (su clan los perdió de su gente: vuelven a él con la paz). */
  as?: 1;
}
interface Cerrada {
  pos: number;
  hp: number;
  max: number;
  /** Tipo de casilla que tenía (la escalera). */
  tile: number;
  /** Parte 6: es la puerta de piedra (no arde; solo se pone si es así). */
  pd?: 1;
}
interface ChoqueVivo {
  h: number;
  lance: number;
  max: number;
  donde: "campo" | "boca" | "puerta";
  ag: [number, number];
  nos: number[];
  caidos: number[];
  golpes: Golpe[];
  causas: string[];
  boca: number;
  mods: Modificador[];
  /** Trampas que ya saltaron en este choque. */
  saltaron: number[];
  /**
   * Peleas, parte 8 ("Miedo de verdad", solo Clásico y Desquiciado): los que se helaron en el último lance (agentes) y
   * los que huyeron ([agente, lance]; ya no están en `nos`). Opcionales: sin miedo no existen y el bloque no cambia.
   */
  helados?: number[];
  huyen?: [number, number][];
  /**
   * La guerra, parte 1: la batalla de verdad en el mapa (`batalla/motor.ts`). Sin ella (un choque guardado antes) el
   * choque sigue por lances como antes. `dr`: los agentes que la batalla reclutó (se sueltan al terminar).
   */
  bat?: Batalla;
  dr?: number[];
}

export interface LlegadaOpts {
  nombre: string;
  razon?: string;
  piedra?: number;
  mineral?: number;
  /** Sequías, parte 4: comida que piden (la hueste del hambre). */
  pideComida?: number;
  /** Días de comida (si falta, el de la dificultad). */
  comida?: number;
  /** Borde de entrada (0 N, 1 E, 2 S, 3 O); si falta, sale del bando. */
  borde?: number;
  /** Jefe con nombre (si falta, "su jefe"). */
  jefe?: string;
}

export const claveBando = (b: BandoId): string => (b.k === "colonia" || b.k === "hija" ? `${b.k}:${b.ciudad}` : b.k === "clan" ? `clan:${b.clan}` : `bestia:${b.id}`);
const idiv = (a: number, b: number) => Math.trunc(a / b);


export class Defensa {
  dif: DificultadId;
  nivel: NivelGuardia = "pocos";
  /** "Armar a todos" sin la 9c (con la 9c manda `elaboracionOf(sim).armarTodos`, orden `{type:"armar"}`). */
  private _armar = false;
  get armar(): boolean {
    return elaboracionOf(this.sim)?.armarTodos ?? this._armar;
  }
  set armar(on: boolean) {
    const ar = armasOf(this.sim);
    if (ar) ar.armar(on);
    else this._armar = on;
  }
  /**
   * ¿Ya pasó algo de la defensa en esta partida (una amenaza, una orden, una hueste)? Hasta entonces el bloque
   * "defensa" no existe (no entra en `stateHash`: una partida sin guerra da el mismo hash que antes de la 9b) y la
   * guardia se calcula al vuelo, pura, de la gente de ese momento.
   */
  activo = false;
  private _guardia: number[] = [];
  private _guardiaTick = -1;
  /** Guardia de hoy (personas). */
  get guardia(): number[] {
    if (this.activo) return this._guardia;
    if (this._guardiaTick !== this.sim.tick) {
      this._guardiaTick = this.sim.tick;
      this._guardia = this.calcularGuardia();
    }
    return this._guardia;
  }
  set guardia(v: number[]) {
    this._guardia = v;
  }
  /** Lo que pidió el jugador (sacar o poner). */
  fuera: number[] = [];
  dentro: number[] = [];
  obras: ObraDef[] = [];
  /** Lo que cada bando recuerda que le saltó ("clan:3:zanja"). */
  vistas: string[] = [];
  hostiles: Hostil[] = [];
  choqueVivo: ChoqueVivo | null = null;
  muertes: Muerte[] = [];
  cautivos: Cautivo[] = [];
  secuelas: { p: number; k: SecuelaTipo }[] = [];
  cerradas: Cerrada[] = [];
  /** Carta de los caídos enemigos: carta, grupo y cuántos. */
  caidos: { card: number; h: number; n: number; bando: BandoId; nombre: string } | null = null;
  /** Uso de las bocas medido bajo amenaza: boca → veces que se vio a alguien en ella; desde qué tick se mide. */
  uso: [number, number][] = [];
  usoDesde = -1;
  /** Vetos de propuestas rechazadas: tipo → hasta qué tick. */
  vetos: [string, number][] = [];
  /** Tick de la última victoria y muertos de la colonia en guerra (para la piedra de los caídos). */
  victoria = -1;
  muertos = 0;
  vega = -1;
  /**
   * La guerra, parte 4: los muros golpeados en esta guerra y el aguante que les queda (de a dos: [casilla, aguante]; se
   * olvida cuando no queda hueste) y los muros que rompieron, que se marcan para levantarlos de nuevo cuando se van.
   */
  mh: number[] = [];
  rotos: number[] = [];
  /**
   * Cabo suelto de la parte 7: lo que la colonia recuerda de la huida fingida. `fv`: las personas que la vieron (las
   * más nuevas, hasta `CABOS_FINGE.testigos`); `fc`: cuántas batallas con el ardid vio la colonia. Campos opcionales
   * del bloque (sin ardid visto no se escriben).
   */
  fv: number[] = [];
  fc = 0;
  sig = 1;
  version = 0;
  /** Gancho de 9a: el tramo de ganas más alto de los clanes ("afilan"/"puerta" = amenaza) con su nombre. */
  ganasHook: (() => { nombre: string; afilan: boolean } | null) | null = null;
  /** Gancho de 9a para "Tratar" (la última oferta): true si se fueron. Sin él, se da lo que piden si alcanza. */
  tratarHook: ((h: Hostil) => boolean) | null = null;
  /** Fase 10, tramo 10g (src/core/gremios): el muro de una boca (0 nada, 2 con almenas y torre: W18). null sin él. */
  muroHook: ((boca: number) => 0 | 1 | 2) | null = null;
  /** Oyentes del resultado de cada choque (9a `registrarChoque`, 9g la crónica). */
  alChoque: ((r: ChoqueResultado, h: Hostil) => void)[] = [];
  /**
   * Peleas, parte 7 ("Huellas y fama"): dónde fue el choque que acaba de terminar (la casilla del frente: el campamento
   * en el campo, la boca o la puerta), para quien escucha `alChoque`. Transitorio: no se guarda ni decide nada.
   */
  ultimoChoque: { donde: "campo" | "boca" | "puerta"; pos: number } | null = null;
  private marchas = new Map<number, Marcha>();
  /** La guerra, parte 3: lo que cada pueblo recuerda de una guerra a otra (bloque "guerra-memoria", perezoso). */
  readonly mem: MemoriaGuerra;
  /** La guerra, parte 8, solo demos y mediciones: las eras [nuestra, de ellos] de las huestes que lleguen (no se guarda). */
  erasForzadas: number[] | null = null;
  /** "Organizar en paz": la milicia (campo `mil` del bloque, solo desde la primera orden de milicia). */
  readonly mil: Milicia;
  /** El último grito de ellos en la batalla (solo vista, no se guarda). */
  private gritoBat: [number, string] | null = null;
  private hechas = 0;

  constructor(
    readonly sim: Sim,
    readonly st: SystemsState,
  ) {
    this.dif = exteriorOf(sim)?.dif.id ?? DIFICULTAD_POR_DEFECTO;
    this.mem = new MemoriaGuerra(sim);
    this.mil = new Milicia(sim, st, {
      // Con "Armar a todos", la milicia son todos los adultos (la guardia primero): todos salen a pelear.
      guardia: () => {
        const g = this.guardia;
        if (!this.armar) return g;
        const ya = new Set(g);
        return [...g, ...adultos(sim).map((x) => sim.agents.nameId[x]).filter((p) => !ya.has(p))];
      },
      amenaza: () => this.hostiles.some((h) => h.fase !== FaseHostil.Fuera && h.fase !== FaseHostil.Retiran), // una hueste a la vista
      choque: () => !!this.choqueVivo,
      boca: () => this.bocaPrincipal(),
      cerrada: () => this.cerradas.length > 0,
      herido: (p) => this.herido(p),
      tiro: (a) => {
        const d = armasOf(sim)?.detalle(a);
        return d?.honda ? Tiro.Honda : d?.lanza ? Tiro.Lanza : Tiro.Mano;
      },
      descansa: (p, horas, m) => {
        const ev = this.ev();
        if (!ev) return;
        const r = ev.st.rests.get(p);
        const desde = r && r.u > sim.tick ? r.u : sim.tick;
        ev.st.rests.set(p, { u: desde + horas * HORA, m: r && r.u > sim.tick ? r.m : m });
      },
      reubicar: (a, pos) => this.ev()?.hooks.relocate(a, pos),
    });
  }

  get D(): DefensaDif {
    return DEFENSA_DIF[this.dif];
  }

  // ------------------------------------------------------------------ amenaza

  /** ¿Hay una amenaza a la vista? Devuelve quién (para la causa) o null. Solo lee. */
  amenaza(): string | null {
    for (const h of this.hostiles) if (h.fase !== FaseHostil.Fuera) return h.nombre;
    const ex = exteriorOf(this.sim);
    if (ex) {
      const w = worldOf(this.sim);
      for (const q of ex.huestes) if (q.e >= 1 && q.e <= 3) return w?.world.clans[q.c]?.name ? `los ${w.world.clans[q.c].name}` : "una hueste";
    }
    const g = this.ganasHook?.();
    if (g?.afilan) return g.nombre;
    // Con la 9a: un clan en "afilan hachas" o peor, o en guerra con nosotros.
    const gu = this.ganasHook ? undefined : guerraOf(this.sim);
    const w = gu ? worldOf(this.sim) : undefined;
    if (gu && w)
      for (const c of w.world.clans) {
        const t = tramoDeGanas(gu.ganas(c.id));
        if (t === "afilan" || t === "puerta" || gu.enGuerra(c.id)) return gu.nombre(c.id);
      }
    for (const a of amenazasValidas(ganchosDe(this.sim))) if (a.avisoTick <= this.sim.tick) return a.causa;
    return null;
  }

  private ev() {
    return eventsOf(this.sim)?.ctx;
  }

  private nombreDe(p: number): string {
    return this.sim.names[p] ?? "Alguien";
  }

  private agenteDe(p: number): number {
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] !== Tier.Free && ag.nameId[a] === p) return a;
    return -1;
  }

  private herido(p: number): boolean {
    return this.ev()?.injured(p) ?? false;
  }

  // ------------------------------------------------------------------ la guardia

  /** Cuántos van a la guardia con este nivel y estos adultos. */
  cuantos(nAdultos: number, nivel = this.nivel): number {
    if (nAdultos < 3) return 0;
    return Math.max(1, Math.ceil(nAdultos / GUARDIA_DE[nivel]));
  }

  /** Elige la guardia del día (estable: quien ya estaba suma, nadie cambia sin un motivo). */
  elegirGuardia(): void {
    if (!this.activo) return; // al vuelo (getter)
    const nueva = this.calcularGuardia();
    if (nueva.length !== this._guardia.length || nueva.some((p, k) => p !== this._guardia[k])) {
      this._guardia = nueva;
      this.version++;
    }
  }

  private calcularGuardia(): number[] {
    const sim = this.sim;
    const ad = adultos(sim);
    const n = this.cuantos(ad.length);
    const antes = new Set(this.activo ? this._guardia : []);
    const fuera = new Set(this.fuera);
    const cand: { p: number; s: number }[] = [];
    for (const a of ad) {
      const p = sim.agents.nameId[a];
      if (fuera.has(p)) continue;
      let s = (sim.people?.skillLevel(p, SKILL_COMBATE) ?? 0) * 10 + idiv(valentia(sim, p), 5);
      if (hijosChicos(sim, p)) s -= 30;
      if (antes.has(p)) s += 15;
      if (this.dentro.includes(p)) s += 1000;
      cand.push({ p, s });
    }
    cand.sort((x, y) => y.s - x.s || x.p - y.p);
    return cand.slice(0, Math.max(n, cand.filter((c) => c.s >= 1000).length)).map((c) => c.p);
  }

  /** Desde ahora la defensa tiene estado que guardar (bloque "defensa"). */
  activar(): void {
    if (this.activo) return;
    const g = this.guardia;
    this.activo = true;
    this._guardia = g.slice();
    // El bloque va donde lo pone una partida cargada (antes de "vivo", que se instala después de la defensa): si no,
    // activarse a mitad de partida lo deja al final y guardar y seguir da otro archivo (lo encontró C4 con una Grande).
    const hooks = this.sim.saveHooks;
    if (hooks.has("vivo")) {
      const todos = [...hooks];
      hooks.clear();
      for (const [k, f] of todos) {
        if (k === "vivo") hooks.set(DEFENSA_BLOB, () => this.serialize());
        hooks.set(k, f);
      }
    } else hooks.set(DEFENSA_BLOB, () => this.serialize());
    this.version++;
  }

  /** ¿Practica hoy la guardia? (amenaza a la vista o más que "Pocos"). */
  practica(): boolean {
    return this.nivel !== "pocos" || this.amenaza() !== null;
  }

  /** Lo que cuesta la guardia en el trabajo (% de horas de los adultos). */
  costoPct(): number {
    const ad = adultos(this.sim).length;
    if (!ad || !this.practica()) return 0;
    return Math.round((100 * this.guardia.length * HORAS_PRACTICA) / (ad * 12));
  }

  private practicar(): void {
    const ev = this.ev();
    const pe = this.sim.people;
    if (!pe) return;
    const patio = this.obras.some((o) => o.k === "patio" && o.e === ObraDefEstado.Hecha);
    const xp = this.D.practicaXp * (patio ? 2 : 1);
    for (const p of this.guardia) {
      if (this.herido(p)) continue;
      pe.addXp(p, SKILL_COMBATE, xp);
      if (ev) ev.st.rests.set(p, { u: this.sim.tick + HORAS_PRACTICA * HORA, m: DEF.practica });
    }
  }

  // ------------------------------------------------------------------ bocas

  /** Las bocas: escaleras de la superficie (y las cerradas por la defensa). En orden del mapa. */
  bocas(): number[] {
    const m = this.sim.map;
    // Guerra, parte 3 (costo): la hueste que piensa las pide cada hora. Lo mismo mientras el mapa (su `version`, que sube
    // con cada `setTile`) y las cerradas no cambien; se devuelve una copia.
    const clave = `${m.version}:${m.size}:${this.cerradas.map((c) => c.pos).join(",")}`;
    if (this.bocasCache && this.bocasCache[0] === m && this.bocasCache[1] === clave) return this.bocasCache[2].slice();
    const out = this.bocasCalc();
    this.bocasCache = [m, clave, out.slice()];
    return out;
  }
  private bocasCache: [GameMap, string, number[]] | null = null;

  private bocasCalc(): number[] {
    const m = this.sim.map;
    const P = m.w * m.h;
    const out: number[] = [];
    // Las escaleras de arriba, en orden, y las cerradas que ya no son escalera (en su lugar del orden). Sin un Set por
    // casilla: la parte 3 lo pide cada hora con mapas grandes.
    const t = m.tiles;
    for (let i = 0; i < P; i++) if (t[i] === Tile.Stair) out.push(i);
    let extra = false;
    for (const c of this.cerradas) if (c.pos >= 0 && c.pos < P && t[c.pos] !== Tile.Stair && !out.includes(c.pos)) (out.push(c.pos), (extra = true));
    if (extra) out.sort((a, b) => a - b);
    return out;
  }

  /** La boca principal: la más cercana al ancla de la colonia (−1 sin bocas). */
  bocaPrincipal(bocas = this.bocas()): number {
    if (!bocas.length) return -1;
    const m = this.sim.map;
    const anc = obrasOf(this.sim)?.ancla().pos ?? -1;
    const ax = anc >= 0 ? m.xOf(anc) : m.w >> 1,
      ay = anc >= 0 ? m.yOf(anc) : m.h >> 1;
    let best = bocas[0],
      bd = Infinity;
    for (const b of bocas) {
      const d = Math.max(Math.abs(m.xOf(b) - ax), Math.abs(m.yOf(b) - ay));
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  /** Mide el uso de las bocas (una vez por hora bajo amenaza): quién está en la boca o al pie de ella. */
  private medirUso(): void {
    const m = this.sim.map;
    const P = m.w * m.h;
    const bocas = this.bocas();
    if (this.usoDesde < 0) this.usoDesde = this.sim.tick;
    const map = new Map(this.uso);
    for (const b of bocas) if (!map.has(b)) map.set(b, 0);
    const set = new Set(bocas);
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const p = ag.pos[a];
      const b = p < P ? p : p - P;
      if (set.has(b)) map.set(b, (map.get(b) ?? 0) + 1);
    }
    this.uso = [...map];
  }

  // ------------------------------------------------------------------ obras de defensa

  private vetado(k: string): boolean {
    return this.vetos.some(([t, u]) => t === k && u > this.sim.tick);
  }

  private tiene(k: DefensaObraTipo): ObraDef | undefined {
    return this.obras.find((o) => o.k === k);
  }

  obraEn(pos: number): ObraDef | undefined {
    return this.obras.find((o) => o.pos === pos);
  }

  /** La primera casilla buena a distancia d0..d1 (Chebyshev) de `c` en su nivel, en orden del mapa. */
  private sitioCerca(c: number, d0: number, d1: number): number {
    const m = this.sim.map;
    const cx = m.xOf(c),
      cy = m.yOf(c),
      z = m.zOf(c);
    const usados = new Set(this.obras.map((o) => o.pos));
    for (let d = d0; d <= d1; d++)
      for (let y = cy - d; y <= cy + d; y++)
        for (let x = cx - d; x <= cx + d; x++) {
          if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== d || !m.inBounds(x, y, z)) continue;
          const i = m.idx(x, y, z);
          if (!usados.has(i) && sitioDefensa(this.sim, i) === null) return i;
        }
    return -1;
  }

  private nuevaObra(k: DefensaObraTipo, pos: number, causa: string): ObraDef {
    const pide = OBRA_DEF[k].quien === "carta" || (OBRA_DEF[k].quien === "solo" && defensaPide(this.sim));
    const o: ObraDef = { id: this.sig++, k, pos, e: pide ? ObraDefEstado.Propuesta : ObraDefEstado.Fantasma, t: this.sim.tick, card: -1, causa };
    if (k === "puerta") {
      o.hp = this.D.puerta;
      o.tranca = false;
    }
    this.obras.push(o);
    this.version++;
    if (!pide) this.sim.say(DEF.obraFantasma(OBRA_DEF[k].nombre, causa));
    return o;
  }

  /** El planificador de la defensa (una vez por día, solo con amenaza). */
  private planificar(quien: string): void {
    const sim = this.sim;
    const m = sim.map;
    const P = m.w * m.h;
    const bocas = this.bocas();
    const boca = this.bocaPrincipal(bocas);
    const por = DEF.porAmenaza(quien);
    // 1. Muro en las bocas que nadie usó en un día de medida (dejan la principal).
    if (bocas.length >= 2 && this.usoDesde >= 0 && sim.tick - this.usoDesde >= DAY) {
      const uso = new Map(this.uso);
      for (const b of bocas) {
        if (b === boca || (uso.get(b) ?? 0) > 0 || this.obras.some((o) => o.k === "muro" && o.pos === b) || this.cerradas.some((c) => c.pos === b)) continue;
        this.nuevaObra("muro", b, DEF.muroBoca);
      }
    }
    // 2. Lo que hacen solos: vigía, poste de golpes, estandarte; la piedra de los caídos tras el primer muerto.
    const anc = obrasOf(sim)?.ancla().pos ?? -1;
    if (boca >= 0 && !this.tiene("vigia")) {
      const s = this.sitioCerca(boca % P, 6, 10);
      if (s >= 0) this.nuevaObra("vigia", s, DEF.vigiaPor);
    }
    if (anc >= 0 && this.guardia.length && !this.tiene("patio")) {
      const s = this.sitioCerca(anc, 3, 7);
      if (s >= 0) this.nuevaObra("patio", s, DEF.patioPor);
    }
    if (boca >= 0 && !this.tiene("estandarte")) {
      const s = this.sitioCerca(boca % P, 1, 2);
      if (s >= 0) this.nuevaObra("estandarte", s, DEF.estandartePor);
    }
    // Parte 6: si pueden cavar (Desquiciado, con niveles abajo), el oído en la roca al pie de la boca, solo.
    if (boca >= 0 && m.d > 1 && PENSAR_DIF[this.dif].planes.includes(PlanE.Cavar) && !this.tiene("oido") && !this.vetado("oido")) {
      const s = this.sitioCerca((boca % P) + P, BAJO.oidoDist[0], BAJO.oidoDist[1]);
      if (s >= 0) this.nuevaObra("oido", s, BAJO_TX.oidoPor);
    }
    // 3. Con carta, de a una: la puerta, la zanja (con "Punta endurecida") y el humo en la boca.
    if (this.obras.some((o) => o.e === ObraDefEstado.Propuesta && o.card >= 0)) return;
    // Parte 6: golpearon o quemaron la puerta de madera: la puerta de piedra (desde Clásico; en Calmo nada se rompe).
    if (boca >= 0 && m.d > 1 && RUEDA_DIF[this.dif] > 0 && !this.tiene("rueda") && !this.vetado("rueda") && this.cerradas.some((c) => !c.pd && c.hp < c.max)) {
      const s = this.sitioCerca((boca % P) + P, 1, 2);
      if (s >= 0) return this.proponer(this.nuevaObra("rueda", s, BAJO_TX.ruedaPor), BAJO_TX.ruedaProp, quien);
    }
    if (boca >= 0 && !this.tiene("puerta") && !this.vetado("puerta")) return this.proponer(this.nuevaObra("puerta", boca % P, por), DEF.propPuerta, quien);
    if (boca >= 0 && !this.tiene("zanja") && !this.vetado("zanja") && (sim.saber?.unlocked("caza_certera") ?? true)) {
      const s = this.sitioCerca(boca % P, 2, 3);
      if (s >= 0) return this.proponer(this.nuevaObra("zanja", s, por), DEF.propZanja, quien);
    }
    if (boca >= 0 && !this.tiene("humo") && !this.vetado("humo") && m.d > 1) {
      const s = this.sitioCerca((boca % P) + P, 1, 1);
      if (s >= 0) return this.proponer(this.nuevaObra("humo", s, por), DEF.propHumo, quien);
    }
    // Lo solo con "Preguntan todo": una carta por obra, también de a una.
    const pide = this.obras.find((o) => o.e === ObraDefEstado.Propuesta && o.card < 0);
    if (pide) this.proponer(pide, `${OBRA_DEF[pide.k].nombre}: ${pide.causa}.`, quien);
  }

  private proponer(o: ObraDef, texto: string, quien: string): void {
    o.card = this.sim.addCard({
      title: DEF.propTitulo(OBRA_DEF[o.k].nombre),
      text: texto,
      options: [DEF.propSi, DEF.propNo],
      gravity: "neutra",
      cause: DEF.propCausa(quien),
      source: `defensa:propuesta:${o.k}`,
      lugar: o.pos,
      auto: 0,
    });
  }

  /** Avanza las obras: fantasma → trabajo; muros por el menú 🔨; la tranca sola en la puerta hecha. */
  private avanzarObras(): void {
    const sim = this.sim;
    const jobs = this.st.jobs;
    this.limpiarContras();
    for (const o of this.obras) {
      if (o.e === ObraDefEstado.Fantasma && sim.tick - o.t >= DAY) {
        if (o.k === "muro") {
          const co = construirOf(sim);
          const m = sim.map;
          const x = m.xOf(o.pos),
            y = m.yOf(o.pos);
          let n = 0;
          for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
            if (!m.inBounds(x + dx, y + dy, 0)) continue;
            const i = m.idx(x + dx, y + dy, 0);
            if (m.tiles[i] !== Tile.Open || sitioDefensa(sim, i) !== null) continue;
            if (co) n += co.orden("muro", x + dx, y + dy, x + dx, y + dy, 0, undefined, true).n;
          }
          o.e = ObraDefEstado.Hecha; // el muro lo levantan las marcas de siempre (con su fantasma)
          o.n = n;
        } else o.e = ObraDefEstado.Obra;
        this.version++;
      }
      if (o.e === ObraDefEstado.Obra && jobs.jobAt[o.pos] < 0 && sim.stock.stone >= OBRA_DEF[o.k].piedra && sim.map.walkable(o.pos)) jobs.create(o.pos, JOB_DEFENSA);
      if (o.k === "puerta" && o.e === ObraDefEstado.Hecha && !o.tranca && this.amenaza()) {
        o.tranca = true;
        this.version++;
      }
    }
  }

  /** Parte 4: los muros que rompieron vuelven a marcarse (los levantan las marcas de siempre, con su fantasma). */
  private levantarRotos(): void {
    const sim = this.sim;
    const m = sim.map;
    const co = construirOf(sim);
    let n = 0;
    for (const i of this.rotos) if (co && m.tiles[i] === Tile.Open && m.marks[i] === 0) n += co.orden("muro", m.xOf(i), m.yOf(i), m.xOf(i), m.yOf(i), m.zOf(i), undefined, true).n;
    if (n) sim.say(BATALLA_TX.muroOtraVez(n));
    this.mh = [];
    this.rotos = [];
    this.version++;
  }

  /** Lo terminó un colono (JOB_DEFENSA). */
  terminar(pos: number, a: number): void {
    const o = this.obras.find((x) => x.pos === pos && x.e === ObraDefEstado.Obra);
    if (!o) return;
    const sim = this.sim;
    if (o.k === "contra") return this.contraHecha(o, a);
    sim.stock.stone = Math.max(0, sim.stock.stone - OBRA_DEF[o.k].piedra);
    o.e = ObraDefEstado.Hecha;
    o.t = sim.tick;
    this.hechas++;
    this.version++;
    sim.say(DEF.obraHecha(OBRA_DEF[o.k].nombre));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: o.k === "puerta" || o.k === "piedra" ? 2 : 1, a: sim.agents.nameId[a], s: `defensa:obra:${o.k}`, x: DEF.obraHecha(OBRA_DEF[o.k].nombre) });
    // Parte 6: la puerta de piedra rueda enseguida si la boca ya está cerrada (si no, al cerrarla).
    if (o.k === "rueda") {
      const c = this.cerradas.find((x) => x.pos === this.bocaPrincipal()) ?? this.cerradas[0];
      if (c) this.rodar(c);
    }
  }

  // ------------------------------------------------------------------ parte 6: bajo tierra

  /** ¿Está hecha la puerta de piedra? */
  private ruedaHecha(): boolean {
    return RUEDA_DIF[this.dif] > 0 && this.obras.some((o) => o.k === "rueda" && o.e === ObraDefEstado.Hecha);
  }

  /** La boca cerrada pasa a ser la puerta de piedra: aguante de piedra, no arde (apaga lo que ardía). */
  private rodar(c: Cerrada): void {
    if (c.pd) return;
    c.pd = 1;
    c.max = RUEDA_DIF[this.dif];
    c.hp = c.max;
    for (const h of this.hostiles) if (h.fu?.b === c.pos) delete h.fu;
    this.sim.say(BAJO_TX.ruedaCierra);
    this.version++;
  }

  /** El lado de una boca, en palabras (para lo que se dice). */
  private ladoBoca(h: Hostil, b: number): string {
    return PENSAR_TX.lado(!h.cr || b === h.cr.c ? -1 : ladoDe(this.sim.map, h.cr.c, b));
  }

  /**
   * ¿Oímos el túnel de `h`? Con ruido, cualquiera de los nuestros en el nivel donde sale, a `BAJO.ruido` casillas; callado,
   * solo a `BAJO.ruidoCallado`. El oído en la roca hecho en ese nivel oye `BAJO.oidoMas` más lejos. No mira a través de
   * nada más: es lo que se oye en la roca. 0 nadie, 1 alguien, 2 el oído.
   */
  private oyen(h: Hostil): 0 | 1 | 2 {
    const cv = h.cv!;
    const sim = this.sim;
    const m = sim.map;
    const P = m.w * m.h;
    const a = cv.s + P;
    const x = m.xOf(a), y = m.yOf(a);
    const r = cv.c ? BAJO.ruidoCallado : BAJO.ruido;
    const ag = sim.agents;
    for (let k = 0; k < ag.count; k++) {
      if (ag.tier[k] === Tier.Free || ag.activity[k] === Activity.Dead) continue;
      const q = ag.pos[k];
      if (q < P || q >= 2 * P || Math.max(Math.abs(m.xOf(q) - x), Math.abs(m.yOf(q) - y)) > r) continue;
      return 1;
    }
    for (const o of this.obras)
      if (o.k === "oido" && o.e === ObraDefEstado.Hecha && m.zOf(o.pos) === 1 && Math.max(Math.abs(m.xOf(o.pos) - x), Math.abs(m.yOf(o.pos) - y)) <= r + BAJO.oidoMas) return 2;
    return 0;
  }

  /** Oyeron el pico: se dice y sale la contramina (solos: es urgente, sin día de fantasma), pegada a donde sale el túnel. */
  private oido(h: Hostil, quien: 1 | 2): void {
    const cv = h.cv!;
    const sim = this.sim;
    const m = sim.map;
    const P = m.w * m.h;
    cv.o = 1;
    const d = this.ladoBoca(h, cv.b);
    sim.say(cv.c ? BAJO_TX.oyenCallado(h.nombre, d, quien === 2) : PENSAR_TX.cavan(h.nombre, d));
    const a = cv.s + P;
    const x = m.xOf(a), y = m.yOf(a);
    let pos = -1;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      if (!m.inBounds(x + dx, y + dy, 1)) continue;
      const i = m.idx(x + dx, y + dy, 1);
      if (!m.walkable(i) || this.obras.some((o) => o.pos === i)) continue;
      if (sitioDefensa(sim, i) === null) {
        pos = i;
        break;
      }
      if (pos < 0 && m.tiles[i] === Tile.Open && this.st.jobs.jobAt[i] < 0) pos = i;
    }
    this.version++;
    if (pos < 0) return;
    this.obras.push({ id: this.sig++, k: "contra", pos, e: ObraDefEstado.Obra, t: sim.tick, card: -1, causa: BAJO_TX.contraPor(d) });
    if (this.st.jobs.jobAt[pos] < 0) this.st.jobs.create(pos, JOB_DEFENSA);
  }

  /** La contramina llegó: si su túnel sigue ahí, le hunden el techo (quedan abajo los que picaban y no cavan más por ahí). */
  private contraHecha(o: ObraDef, a: number): void {
    const sim = this.sim;
    const m = sim.map;
    const P = m.w * m.h;
    this.obras = this.obras.filter((x) => x !== o);
    this.version++;
    const h = this.hostiles.find((x) => x.cv && this.junto(x.cv.s + P, o.pos));
    if (!h) {
      sim.say(BAJO_TX.contraTarde);
      return;
    }
    const cv = h.cv!;
    const n = Math.min(BAJO.contraBajas, h.grupo.n);
    for (let k = 0; k < n; k++) {
      h.bajas++;
      const q = Math.max(0, h.grupo.n - 1);
      h.grupo = { ...h.grupo, fuerza: h.grupo.n > 0 ? Math.floor((h.grupo.fuerza * q) / h.grupo.n) : 0, n: q };
    }
    const tx = BAJO_TX.contraHecha(h.nombre, this.ladoBoca(h, cv.b), n);
    (h.nc ??= []).push(cv.b);
    delete h.cv;
    h.cm = 1;
    if (h.pl) h.pl.g = 1;
    sim.say(tx);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: sim.agents.nameId[a], s: "defensa:contramina", x: tx });
  }

  /** ¿`p` y `q` están pegadas (en el mismo nivel, a una casilla)? */
  private junto(p: number, q: number): boolean {
    const m = this.sim.map;
    return m.zOf(p) === m.zOf(q) && Math.max(Math.abs(m.xOf(p) - m.xOf(q)), Math.abs(m.yOf(p) - m.yOf(q))) <= 1;
  }

  /** Quita las contraminas que ya no tienen túnel al lado (lo abrieron, lo dejaron o se fueron); `tarde`: decirlo. */
  private limpiarContras(tarde = false): void {
    const P = this.sim.map.w * this.sim.map.h;
    const sobran = this.obras.filter((o) => o.k === "contra" && !this.hostiles.some((h) => h.cv && h.fase !== FaseHostil.Fuera && this.junto(h.cv.s + P, o.pos)));
    if (!sobran.length) return;
    for (const o of sobran) {
      const id = this.st.jobs.jobAt[o.pos];
      if (id >= 0 && this.st.jobs.kind[id] === JOB_DEFENSA) cancelJob(this.sim, this.st, id);
    }
    this.obras = this.obras.filter((o) => !sobran.includes(o));
    if (tarde) this.sim.say(BAJO_TX.contraTarde);
    this.version++;
  }

  /**
   * La puerta de madera que arde (Desquiciado), una vez por hora: le quita aguante y echa humo por la escalera al cuarto
   * del pie de la boca; al llegar a cero, cede. Mientras hay batalla no avanza (la pelea manda en la puerta).
   */
  private arder(h: Hostil): void {
    const fu = h.fu!;
    const sim = this.sim;
    const c = this.cerradas.find((x) => x.pos === fu.b);
    if (!c || c.pd) {
      delete h.fu;
      this.version++;
      return;
    }
    if (this.choqueVivo) return;
    c.hp = Math.max(0, c.hp - BAJO.fuegoPuerta);
    const pu = this.obras.find((o) => o.k === "puerta" && o.e === ObraDefEstado.Hecha && o.pos === c.pos);
    if (pu) pu.hp = c.hp;
    this.version++;
    if (c.hp <= 0) {
      const m = sim.map;
      sim.say(BAJO_TX.fuegoCae);
      if (m.tiles[c.pos] === Tile.Rock) m.setTile(c.pos, c.tile as Tile);
      this.cerradas = this.cerradas.filter((x) => x !== c);
      delete h.fu;
      const e = h.cr?.ent.find((x) => x.p === c.pos);
      if (e) Object.assign(e, { cer: 0, hp: -1, max: -1, t: sim.tick });
      if (h.pl) h.pl.g = 1;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "defensa:fuego:puerta", x: BAJO_TX.fuegoCae });
      return;
    }
    if (--fu.h <= 0) {
      delete h.fu;
      sim.say(BAJO_TX.fuegoApaga);
      if (h.pl) h.pl.g = 1;
    }
  }

  /** Humo de esta hora para `systems/aire.ts`: la puerta que arde (al pie de la boca) y el humo de la boca con ellos adentro. */
  private humoBajo(): [number, number][] {
    const out: [number, number][] = [];
    const m = this.sim.map;
    const P = m.w * m.h;
    for (const h of this.hostiles) if (h.fu && (h.fu.b % P) + P < m.size) out.push([(h.fu.b % P) + P, BAJO.humoFuego]);
    const b = this.choqueVivo?.bat;
    if (b && b.lado.some((l, u) => l === 1 && b.st[u] === Est.Pelea && b.pos[u] >= P))
      for (const o of this.obras) if (o.k === "humo" && o.e === ObraDefEstado.Hecha && o.pos >= P) out.push([o.pos, BAJO.humoPote]);
    return out;
  }

  /** Engancha `humoBajo` a las fuentes del aire (encadenado: el metal reemplaza el gancho al activarse; se vuelve a poner). */
  private humoFn: (() => [number, number][]) | null = null;
  private humoPrev: (() => [number, number][]) | null = null;
  private engancharHumo(): void {
    const ai = aireOf(this.sim);
    if (!ai) return;
    if (!this.humoFn) this.humoFn = () => [...(this.humoPrev ? this.humoPrev() : []), ...this.humoBajo()];
    if (ai.fuentesExtra === this.humoFn) return;
    this.humoPrev = ai.fuentesExtra;
    ai.fuentesExtra = this.humoFn;
  }

  quitar(pos: number, noAqui: boolean): void {
    const k = this.obras.findIndex((o) => o.pos === pos);
    if (k < 0) return;
    const o = this.obras[k];
    const id = this.st.jobs.jobAt[pos];
    if (id >= 0 && this.st.jobs.kind[id] === JOB_DEFENSA) cancelJob(this.sim, this.st, id);
    this.obras.splice(k, 1);
    this.vetos.push([o.k, this.sim.tick + VETO_TICKS]);
    if (noAqui) obrasOf(this.sim)?.zona(pos, true);
    this.version++;
  }

  // ------------------------------------------------------------------ cartas

  choose(card: number, option: number): void {
    const o = this.obras.find((x) => x.card === card && x.e === ObraDefEstado.Propuesta);
    if (o) {
      o.card = -1;
      if (option === 0) {
        o.e = ObraDefEstado.Fantasma;
        o.t = this.sim.tick;
      } else {
        this.obras = this.obras.filter((x) => x !== o);
        this.vetos.push([o.k, this.sim.tick + VETO_TICKS]);
      }
      this.version++;
      return;
    }
    const h = this.hostiles.find((x) => x.card === card);
    if (h) {
      const ops = this.opciones(h);
      this.elegir(h, ops[option] ?? ops[0], false);
      return;
    }
    if (this.caidos && this.caidos.card === card) this.responderCaidos(option);
  }

  // ------------------------------------------------------------------ hostiles

  /**
   * Empieza un choque en la ciudad mirada con una hueste (o una bestia): la entrada del contrato (`ellos` es el grupo
   * enemigo; `nuestros` se arma aquí con la gente de la colonia). Devuelve el id del grupo hostil.
   */
  choque(e: ChoqueEntrada, o: LlegadaOpts): number {
    const ellos: GrupoResumido = Array.isArray(e.ellos)
      ? { n: e.ellos.length, fuerza: e.ellos.reduce((s, l) => s + fuerzaLuchador(l), 0), aguante: 0, nombrados: e.ellos }
      : e.ellos;
    const bando = e.atacante.k === "colonia" ? e.defensor : e.atacante;
    return this.llega(bando, e.guerra, ellos, o);
  }

  /** La hueste de la 8c a la que no se le dio nada (9a, `DefensaHook.hueste`): entra al mapa y pide la postura. */
  hueste(q: HuesteALaPuerta): boolean {
    const nombre = guerraOf(this.sim)?.nombre(q.clan) ?? worldOf(this.sim)?.world.clans[q.clan]?.name ?? "Los de afuera";
    this.llega({ k: "clan", clan: q.clan }, q.guerra, Math.max(1, q.n), { nombre, razon: q.razon, piedra: q.pide.piedra ?? 0, mineral: q.pide.mineral ?? 0, ...(q.pide.comida ? { pideComida: q.pide.comida } : {}) });
    return true;
  }

  /** Lo que ven de nosotros, en una frase y un peso (lo que la 9a resta a las ganas). */
  fuerzaVistaUna(): CausaVista | null {
    const v = this.fuerzaVista();
    if (!v.length) return null;
    return { frase: v.map((c) => c.frase).join("; "), p: v.reduce((a, c) => a + c.p, 0) };
  }

  /** Llega una hueste: entra por el borde y marcha a acampar frente a la boca. */
  llega(bando: BandoId, guerra: number, grupo: GrupoResumido | number, o: LlegadaOpts): number {
    const sim = this.sim;
    this.activar();
    const m = sim.map;
    // La guerra, parte 8: la era con que pelean (la de su ciudad, con el tope del modo) y la nuestra al llegar.
    const ers = bando.k === "bestia" ? null : (this.erasForzadas?.slice() ?? erasDeHueste(sim, bando, this.dif));
    const g = typeof grupo === "number" ? grupoEnemigo(grupo, o.jefe ?? "su jefe", ers ? ers[1] : -1) : grupo;
    const boca = this.bocaPrincipal();
    const anc = obrasOf(sim)?.ancla().pos ?? m.idx(m.w >> 1, m.h >> 1, 0);
    const destino = boca >= 0 ? boca : anc % (m.w * m.h);
    const borde = o.borde ?? ((bando.k === "clan" ? bando.clan : bando.k === "bestia" ? bando.id : 0) & 3);
    const mar = marchaDe(m, destino, borde);
    const id = this.sig++;
    this.marchas.set(id, mar);
    const h: Hostil = {
      id, bando, guerra, nombre: o.nombre, razon: o.razon ?? "", piedra: o.piedra ?? 0, mineral: o.mineral ?? 0, ...(o.pideComida ? { pideComida: o.pideComida } : {}), grupo: g,
      comida: (o.comida ?? this.D.diasComida) * 24, fase: FaseHostil.Llegan, t0: sim.tick, tCamp: sim.tick + ticksAlCamp(mar), tFase: sim.tick,
      borde, boca: destino, camp: campDe(mar), frente: frenteDe(mar), card: -1, postura: "", diaChoque: -1, choques: 0, dias: 0, bajas: 0, llevan: { comida: 0, piedra: 0, mineral: 0 },
      bestia: bando.k === "bestia",
    };
    if (ers) h.er = ers;
    if (!h.bestia) this.empezarAPensar(h, destino);
    this.hostiles.push(h);
    this.version++;
    const vigia = this.obras.some((x) => x.k === "vigia" && x.e === ObraDefEstado.Hecha);
    sim.say(vigia ? DEF.aLaVistaVigia(o.nombre, g.n, bando.k === "bestia") : DEF.aLaVista(o.nombre, g.n, bando.k === "bestia"));
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "defensa:llegan", x: DEF.aLaVista(o.nombre, g.n, bando.k === "bestia") });
    if (ers && ers[1] > 0) sim.say(GUERRA_ERAS_TX.vienenCon(ers[1]));
    return id;
  }

  private marcha(h: Hostil): Marcha {
    let mar = this.marchas.get(h.id);
    if (!mar) this.marchas.set(h.id, (mar = marchaDe(this.sim.map, h.boca, h.borde)));
    return mar;
  }

  /** Las posturas que ofrece la carta de este grupo, en orden. */
  opciones(h: Hostil): Postura[] {
    const out: Postura[] = [];
    if (this.bocas().length) out.push("cerrar");
    out.push("salir");
    if (!h.bestia && (h.piedra > 0 || h.mineral > 0 || (h.pideComida ?? 0) > 0 || this.tratarHook)) out.push("tratar");
    return out;
  }

  /** La entrada de un choque con este grupo (para la carta, la espera y los lances). */
  private entrada(h: Hostil, donde: "campo" | "boca" | "puerta", puerta: number): ChoqueEntrada {
    const g = ganchosDe(this.sim);
    const drafted = (a: number) => a < this.st.extra.capacity && this.st.extra.drafted[a] === 1;
    let nos = nuestros(this.sim, g, this.guardia, drafted, (p) => this.herido(p), donde !== "campo", this.armar);
    // Organizar en paz: los que se quedan en casa no salen al campo.
    if (donde === "campo" && this.mil.activa) nos = nos.filter((l) => !this.mil.seQueda(l.persona));
    // La guerra, parte 8: lo que nuestra era suma a cada uno (metal y armadura).
    if (h.er && h.er[0] > 0) nos = nos.map((l) => conEra(l, h.er![0]));
    const ancho = donde === "campo" ? 0 : 1;
    const noche = this.sim.tick % DAY >= (DAY * 19) / 24 || this.sim.tick % DAY < (DAY * 5) / 24;
    return {
      guerra: h.guerra, atacante: h.bando, defensor: { k: "colonia", ciudad: 0 }, nuestros: nos, ellos: h.grupo,
      lugar: this.lugarBoca(donde === "campo" ? -1 : this.bocaPrincipal(), puerta, ancho, noche && donde !== "campo"), postura: (h.postura || "cerrar") as Postura, defiende: 0,
    };
  }

  /** 10g: el lugar del frente con el muro de la boca (W18: con almenas, ×1,5 y altura para los honderos). */
  private lugarBoca(boca: number, puerta: number, ancho: number, noche: boolean): Lugar {
    const muro = boca >= 0 && this.muroHook ? this.muroHook(boca) : 0;
    return lugarDe(muro, puerta, ancho, noche, muro === 2);
  }

  /** Puerta (aguante) de la boca que se cerraría: la puerta hecha o una barricada. */
  private aguantePuerta(): number {
    const p = this.obras.find((o) => o.k === "puerta" && o.e === ObraDefEstado.Hecha);
    return p ? (p.hp ?? this.D.puerta) : this.D.barricada;
  }

  /** "Lo que se espera" de cada postura (cinco futuros con `resolverResumido`, sin gastar azar de la partida). */
  espera(h: Hostil): Record<Postura, string> & { sal: Espera } {
    const e = this.entrada(h, "campo", 0);
    const sal = esperar(e, this.dif, (this.sim.seed ^ (h.id * 7919) ^ this.sim.tick) >>> 0, { casa: [true, false] });
    const nos = cabezas(e.nuestros);
    const bocas = this.bocas();
    const piden = this.piden(h);
    const alcanza = this.sim.stock.stone >= h.piedra && this.sim.stock.ore >= h.mineral && this.sim.stock.food >= (h.pideComida ?? 0);
    return {
      sal,
      cerrar: DEF.esperaCerrar(Math.ceil(h.comida / 24), this.aguantePuerta(), bocas.length === 0),
      salir: DEF.esperaSalir(nos, h.grupo.n, sal.heridosMin, sal.heridosMax, sal.muere, sal.gana),
      tratar: DEF.esperaTratar(piden, alcanza),
    };
  }

  private piden(h: Hostil): string {
    const p: string[] = [];
    if (h.piedra) p.push(`${h.piedra} de piedra`);
    if (h.mineral) p.push(`${h.mineral} de mineral`);
    if (h.pideComida) p.push(`${h.pideComida} de comida`);
    return p.join(" y ");
  }

  private cartaPostura(h: Hostil): void {
    const esp = this.espera(h);
    const ops = this.opciones(h);
    const mag = magiaConocida(ganchosDe(this.sim), h.bando);
    // Desquiciado (2026-12-24, `muerteEnLance`): la carta lo dice antes; así el golpe en el acto tiene su aviso.
    const caotico = dificultadDe(this.dif).muerteEnLance ? DEF.muerteEnLance : "";
    h.card = this.sim.addCard({
      title: DEF.posturaTitulo(h.nombre),
      text: DEF.posturaTexto(h.nombre, h.grupo.n, this.piden(h), esp.salir + caotico, h.bando.k === "bestia"),
      options: ops.map((p) => DEF[p]),
      gravity: "amenaza", // la única carta de la guerra que pausa siempre (autopause: amenaza)
      cause: DEF.posturaCausa(h.razon),
      porque: [...ops.map((p) => esp[p]), ...mag].slice(0, 4),
      source: "defensa:postura",
      lugar: h.camp,
      auto: 0,
    });
  }

  /** La postura elegida (por la carta o sola al vencer la espera). */
  elegir(h: Hostil, p: Postura, solo: boolean): void {
    h.postura = p;
    if (h.card >= 0) {
      if (solo) this.sim.cards = this.sim.cards.filter((c) => c.id !== h.card);
      h.card = -1;
    }
    if (solo) this.sim.say(DEF.porDefecto);
    this.version++;
  }

  private irse(h: Hostil, por: string): void {
    if (h.fase === FaseHostil.Retiran || h.fase === FaseHostil.Fuera) return;
    if (h.jf && por === DEF.pagaron) h.jf.gano = 1; // parte 7: se van con lo que vinieron a buscar
    h.fase = FaseHostil.Retiran;
    h.tFase = this.sim.tick;
    if (h.card >= 0) {
      this.sim.cards = this.sim.cards.filter((c) => c.id !== h.card);
      h.card = -1;
    }
    this.sim.say(DEF.seVan(h.nombre, por, h.bando.k === "bestia"));
    this.alIrse(h);
    if (h.dias > 0) this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: "defensa:asedio", x: DEF.cronicaAsedio(h.nombre, h.dias, por, h.bando.k === "bestia") });
    if (!this.hostiles.some((x) => x !== h && (x.fase === FaseHostil.Asedian || x.fase === FaseHostil.Chocan))) this.abrirBocas();
    this.version++;
  }

  /** Agentes de la guardia para la 9c (vacío hasta que la defensa se activa). */
  agentesGuardia(): number[] {
    if (!this.activo || !this._guardia.length) return [];
    const set = new Set(this._guardia);
    const ag = this.sim.agents;
    const out: number[] = [];
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && set.has(ag.nameId[a])) out.push(a);
    return out;
  }

  /**
   * Lo propio de las armas de la 9c en este choque (la maza contra el casco). La honda y la lanza ya no son un % (guerra,
   * parte 2): en la batalla la honda tira de lejos y la lanza pega desde la segunda fila (`Tiro` del motor).
   */
  private modsArmas(nos: readonly Luchador[]): Modificador[] {
    const ar = armasOf(this.sim);
    if (!ar) return [];
    let maza = 0;
    for (const l of nos) {
      if (l.agente < 0) continue;
      const d = ar.detalle(l.agente);
      if (!d.honda && !d.lanza && d.maza) maza++;
    }
    const out: Modificador[] = [];
    if (maza && ENEMIGO.armadura > 0) out.push({ bando: 0, fuerzaPct: Math.min(15, maza * 3), aguante: 0, golpes: [], causa: `${maza} mazas contra los cascos` });
    return out;
  }

  // ------------------------------------------------------------------ la boca cerrada

  /** Cierra todas las bocas: la principal con la puerta (si hay) y las demás con barricada. Mete adentro a los de arriba. */
  private cerrarBocas(): void {
    const sim = this.sim;
    const m = sim.map;
    const P = m.w * m.h;
    const bocas = this.bocas().filter((b) => !this.cerradas.some((c) => c.pos === b));
    if (!bocas.length) return;
    const principal = this.bocaPrincipal();
    const ev = this.ev();
    // Todos adentro: los N0 de la superficie van a la zona Adentro del jugador (Z1, `zonasOf(sim).refugio`) si la hay
    // bajo tierra; si no, al pie de la boca principal, antes de cerrar.
    const ag = sim.agents;
    const zs = zonasOf(sim);
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Free || ag.activity[a] === Activity.Dead || ag.pos[a] >= P) continue;
      let dest = principal >= 0 ? principal + P : -1;
      const camino = zs?.refugio(ag.pos[a]);
      if (camino && camino.length) {
        const fin = zs!.zonaEn(camino[camino.length - 1]) === "adentro" ? camino[camino.length - 1] : camino[0];
        if (fin >= P) dest = fin;
      }
      if (dest >= 0 && dest < m.size && m.walkable(dest)) ev?.hooks.relocate(a, dest);
    }
    for (const b of bocas) {
      const max = b === principal ? this.aguantePuerta() : this.D.barricada;
      const c: Cerrada = { pos: b, hp: max, max, tile: m.tiles[b] };
      // Parte 6: con la puerta de piedra hecha, la boca principal se cierra con ella.
      if (b === principal && this.ruedaHecha()) Object.assign(c, { pd: 1, hp: RUEDA_DIF[this.dif], max: RUEDA_DIF[this.dif] });
      this.cerradas.push(c);
      m.setTile(b, Tile.Rock);
    }
    this.mil.ninosAlFondo();
    this.version++;
  }

  /** Abre las bocas cerradas (vuelven a ser escalera). */
  private abrirBocas(): void {
    const m = this.sim.map;
    for (const c of this.cerradas) if (m.tiles[c.pos] === Tile.Rock) m.setTile(c.pos, c.tile as Tile);
    this.cerradas = [];
    this.version++;
  }

  /** La boca cerrada más floja (la que golpea el enemigo). */
  private masFloja(): Cerrada | null {
    let best: Cerrada | null = null;
    for (const c of this.cerradas) if (!best || c.hp < best.hp) best = c;
    return best;
  }

  // ------------------------------------------------------------------ el día y la hora

  /** Una vez por día: guardia, práctica, uso de las bocas, planificador de la defensa y limpieza. */
  dia(): void {
    if (this.sim.agents.alive <= 0) return;
    this.elegirGuardia();
    const quien = this.amenaza();
    if (quien || this.nivel !== "pocos") this.activar();
    if (this.practica()) this.practicar();
    this.mil.dia();
    if (quien) this.planificar(quien);
    else this.usoDesde = -1;
    this.avanzarObras();
    if (this.muertos > 0 && !this.tiene("piedra")) {
      const anc = obrasOf(this.sim)?.ancla().pos ?? -1;
      const s = anc >= 0 ? this.sitioCerca(anc, 4, 9) : -1;
      if (s >= 0) this.nuevaObra("piedra", s, DEF.piedraPor(this.muertos));
    }
    // Cautivos: comen (vigilados, en un rincón apartado) y vuelven cuando la 9a firma la paz con su clan.
    if (this.cautivos.length) {
      this.sim.stock.food = Math.max(0, this.sim.stock.food - this.cautivos.length);
      const gu = guerraOf(this.sim);
      if (gu) for (const c of [...new Set(this.cautivos.map((x) => (x.bando.k === "clan" ? x.bando.clan : -1)))]) if (c >= 0 && !gu.enGuerra(c)) this.liberarCautivos({ k: "clan", clan: c });
    }
    const antes = this.hostiles.length;
    this.hostiles = this.hostiles.filter((h) => h.fase !== FaseHostil.Fuera);
    if (this.hostiles.length !== antes) this.version++;
    // Parte 4: sin hueste, lo golpeado se olvida y lo roto se marca para levantarlo otra vez (con su fantasma).
    if (!this.hostiles.length && (this.mh.length || this.rotos.length)) this.levantarRotos();
    this.vetos = this.vetos.filter(([, u]) => u > this.sim.tick);
  }

  /** Una vez por hora: heridas de muerte, hostiles, lances. Sale al instante en paz. */
  hora(): void {
    const sim = this.sim;
    if (this.muertes.length) this.vencerMuertes();
    const bestias = ganchosDe(sim).amenazas.length ? amenazasValidas(ganchosDe(sim)) : [];
    for (const b of bestias) if (b.llegaTick <= sim.tick && !this.hostiles.some((h) => h.bando.k === "bestia" && h.bando.id === b.bando.id))
      this.llega(b.bando, -1, b.grupo, { nombre: b.grupo.causa ?? b.causa, razon: b.razon?.frase ?? b.causa }); // el nombre de la bestia, no su causa
    if (this.mil.activa) this.mil.hora();
    if (!this.hostiles.length) return;
    if (this.amenaza()) this.medirUso();
    const hora = Math.floor((sim.tick % DAY) / HORA);
    const dia = Math.floor(sim.tick / DAY);
    if (this.hostiles.some((h) => h.fu) || this.obras.some((o) => o.k === "humo" && o.e === ObraDefEstado.Hecha)) this.engancharHumo();
    for (const h of this.hostiles) {
      if (h.cr) this.mirar(h);
      if (h.fu) this.arder(h);
      switch (h.fase) {
        case FaseHostil.Llegan:
          if (sim.tick >= h.tCamp) {
            h.fase = FaseHostil.Acampan;
            h.tFase = sim.tick;
            sim.say(DEF.acampan(h.nombre, h.bando.k === "bestia"));
            this.cartaPostura(h);
            this.version++;
          }
          break;
        case FaseHostil.Acampan: {
          h.comida--;
          if (!h.postura && sim.tick - h.tFase >= this.D.horasPostura * HORA) this.elegir(h, this.opciones(h)[0], true);
          if (!h.postura || sim.tick - h.tFase < this.D.horasAntesDeGolpe * HORA) break;
          if (h.postura === "tratar") {
            if (this.tratar(h)) break;
            h.postura = this.bocas().length ? "cerrar" : "salir";
          }
          // Parte 3: lo que ven hacer (cerrar o salir) es la costumbre que recuerdan.
          this.costumbre(h.postura === "salir" ? 1 : 0);
          if (h.postura === "salir") this.empezar(h, "campo");
          else {
            this.cerrarBocas();
            h.fase = FaseHostil.Asedian;
            h.tFase = sim.tick;
          }
          this.version++;
          break;
        }
        case FaseHostil.Asedian:
          h.comida--;
          if (h.comida <= 0) {
            this.irse(h, DEF.sinComida);
            break;
          }
          if (hora === HORA_SAQUEO) this.saquear(h);
          // Parte 3: el que piensa elige con lo que sabe; uno de una partida de antes, como siempre (la más floja).
          if (h.cr) this.pensarAsedio(h, hora, dia);
          else if (hora === HORA_ASALTO && h.diaChoque !== dia && !this.choqueVivo) {
            const c = this.masFloja();
            this.empezar(h, c && c.hp > 0 ? "puerta" : "boca");
          }
          break;
        case FaseHostil.Chocan:
          if (this.choqueVivo?.bat) h.comida--; // la batalla puede durar horas: comen igual
          if (this.choqueVivo?.h === h.id) {
            if (this.choqueVivo.bat) this.horaBatalla(h);
            else this.lanceAhora(h); // un choque guardado antes de la batalla de verdad sigue por lances
          }
          break;
        case FaseHostil.Retiran: {
          const mar = this.marcha(h);
          if (sim.tick - h.tFase >= Math.max(1, mar.pasos.length) * TICKS_POR_PASO) {
            h.fase = FaseHostil.Fuera;
            this.version++;
          }
          break;
        }
      }
    }
  }

  private tratar(h: Hostil): boolean {
    const sim = this.sim;
    if (this.tratarHook) {
      if (this.tratarHook(h)) {
        this.irse(h, DEF.pagaron);
        return true;
      }
      return false;
    }
    const comida = h.pideComida ?? 0;
    if (sim.stock.stone < h.piedra || sim.stock.ore < h.mineral || sim.stock.food < comida) return false;
    sim.stock.stone -= h.piedra;
    sim.stock.ore -= h.mineral;
    sim.stock.food -= comida;
    if (h.bando.k === "clan") worldOf(sim)?.relate(h.bando.clan, 3);
    this.irse(h, DEF.pagaron);
    return true;
  }

  private saquear(h: Hostil): void {
    const sim = this.sim;
    const pct = this.D.saqueoDiaPct;
    // Sequías, parte 4: los que vienen por la despensa la buscan también abajo.
    const arriba = (huertosOf(sim)?.plots(0).length ?? 0) > 0 || (h.pideComida ?? 0) > 0;
    const comida = arriba ? Math.min(idiv(Math.floor(sim.stock.food) * pct, 100), 6 * h.grupo.n) : 0;
    const piedra = Math.min(idiv(Math.floor(sim.stock.stone) * pct, 100), Math.max(h.piedra, 2 * h.grupo.n));
    sim.stock.food -= comida;
    sim.stock.stone -= piedra;
    h.llevan.comida += comida;
    h.llevan.piedra += piedra;
    h.dias++;
    h.comida += comida >> 1; // comen de lo nuestro
    if (comida || piedra) sim.say(DEF.saqueo(h.nombre, comida, piedra, h.bando.k === "bestia"));
  }

  // ------------------------------------------------------------------ el enemigo piensa (guerra, parte 3)

  /** Al llegar: lo que saben (la boca que buscan y lo que su pueblo recuerda) y su jefe. */
  private empezarAPensar(h: Hostil, destino: number): void {
    const sim = this.sim;
    const cr = creenciaNueva(destino);
    cr.ent.push({ p: destino, t: sim.tick, cer: 0, hp: -1, max: -1, def: 0, caen: 0, trampa: 0 });
    const r = this.mem.de(claveBando(h.bando), this.dif);
    if (r) {
      for (const e of r.ent) {
        const ya = cr.ent.find((x) => x.p === e.p);
        if (ya) Object.assign(ya, { ...e });
        else cr.ent.push({ ...e });
      }
      cr.hab = [r.hab[0], r.hab[1]];
      cr.mir = r.mir.slice();
      // Saben que solemos cerrar la boca: vienen con comida para cercar.
      if (r.hab[0] >= 40) h.comida += 48;
      sim.say(PENSAR_TX.recuerdan(h.nombre));
    }
    h.cr = cr;
    h.pl = { plan: -1, obj: -1, t: -1, g: 0 };
    h.dec = [];
    h.tx = -1;
    h.gr = -1;
    h.n0 = h.grupo.n;
    h.ts = [];
    this.traerJefe(h);
  }

  /**
   * Parte 7: el jefe que los guía. Si su pueblo lo recuerda vivo (y dentro de los años del modo), vuelve el mismo, con lo
   * que aprendió y sus derrotas; si no, nace uno nuevo (otra generación) de la cultura de su gente y de lo que su pueblo
   * ya perdió contra nosotros. Su carácter no cambia nunca. La barra y la crónica dicen quién es.
   */
  private traerJefe(h: Hostil): void {
    const sim = this.sim;
    // Calmo es el refugio: sin carácter ni memoria del jefe, como antes de la parte 7 (la misma partida, el mismo hash).
    if (PENSAR_DIF[this.dif].memoriaAnios <= 0) return;
    const clave = claveBando(h.bando);
    const jm = this.mem.jefe(clave, this.dif);
    let jf: JefeH;
    if (jm.vigente && jm.mem) {
      const r = jm.mem;
      jf = { n: r.n, car: r.car, r: r.r.slice(), g: r.g, ve: r.ve, de: r.de };
      if (r.f) jf.f = r.f.slice();
    } else {
      const clan = h.bando.k === "clan" ? worldOf(sim)?.world.clans[h.bando.clan] : undefined;
      const pueblo = this.mem.de(clave, this.dif);
      const caidos = pueblo ? pueblo.ent.reduce((a, e) => a + e.caen, 0) : 0;
      // Sin nada recordado (nunca volvió nadie a contar), cada guerra trae a otro: la semilla lleva la hueste.
      const cj = jm.mem ? clave : `${clave}#${h.id}`;
      const { car, r } = nacerJefe(sim.seed, cj, jm.g, { valores: clan?.values ?? null, belicoso: !!clan?.warlike, caidos });
      const cultura = h.bando.k === "clan" ? h.bando.clan + 1 : 0;
      const lengua = sim.lengua;
      const n = lengua ? lengua.name(cultura, "persona", semillaNombre(sim.seed, cj, jm.g)).word : nombreRespaldo(sim.seed, cj, jm.g);
      jf = { n, car, r, g: jm.g, ve: 0, de: 0 };
    }
    h.jf = jf;
    const tx = JEFES_TX.llega(jf.n, h.nombre, jf.car, jf.ve, jf.de, jm.vigente ? "" : jm.muerto);
    sim.say(tx);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "defensa:jefe", x: tx });
  }

  /** Ven cómo nos defendemos (0 cerrar, 1 salir): los que piensan lo suman a lo que saben. */
  private costumbre(k: 0 | 1): void {
    for (const h of this.hostiles) {
      const cr = h.cr;
      if (!cr) continue;
      cr.hab[k] = Math.floor((cr.hab[k] * 3) / 4) + 25;
      cr.hab[1 - k] = Math.floor((cr.hab[1 - k] * 3) / 4);
    }
  }

  private jefe(h: Hostil) {
    const j = h.jf;
    if (!j) return jefeDe(this.sim.seed, claveBando(h.bando)); // una hueste de antes de la parte 7
    return { audacia: j.r[0], paciencia: j.r[1], astucia: j.r[2], cuidado: j.r[3], orgullo: j.r[4], car: j.car, ...(j.f ? { f: j.f } : {}) };
  }

  private vistaR(): number {
    const t = this.sim.tick % DAY;
    return t >= (DAY * 19) / 24 || t < (DAY * 5) / 24 ? PENSAR.vistaNoche : PENSAR.vistaDia;
  }

  /** Lo que hay de verdad (para los ojos: `ver` deja pasar solo lo que se ve). */
  /**
   * Lo que hay de verdad cerca de los ojos de esta hora. Solo los nuestros a `r + 3` casillas de algún ojo: `ver` cuenta
   * a los que están a `r` de un ojo y a 3 de una boca que ese ojo ve, así que los demás no cambian nada (costo).
   */
  private mundo(ojos: number[], r: number): Mundo {
    const m = this.sim.map;
    const P = m.w * m.h;
    // Parte 4: la escalera rodeada de muros se ve tapiada (no se llega a pie); con su aguante de muro si no está cerrada.
    const muro = BATALLA_DIF[this.dif].muro;
    const bocas = this.bocas().map((p) => {
      const c = this.cerradas.find((x) => x.pos === p);
      const tap = this.tapiada(p);
      const b: Mundo["bocas"][number] = c ? { p, cer: 1, hp: c.hp, max: c.max } : tap ? { p, cer: 1, hp: muro, max: muro } : { p, cer: 0, hp: -1, max: -1 };
      if (tap) b.tap = 1;
      return b;
    });
    const ag = this.sim.agents;
    const nuestros: number[] = [];
    const R = r + 3;
    const ox = ojos.map((o) => m.xOf(o)), oy = ojos.map((o) => m.yOf(o));
    const tier = ag.tier, act = ag.activity, pos = ag.pos, W = m.w, n = ag.count;
    for (let a = 0; a < n; a++) {
      if (tier[a] !== Tier.Detailed) continue;
      const p = pos[a];
      if (act[a] === Activity.Dead || p >= P) continue;
      const x = p % W, y = (p - x) / W;
      for (let k = 0; k < ox.length; k++)
        if (Math.abs(x - ox[k]) <= R && Math.abs(y - oy[k]) <= R) {
          nuestros.push(p);
          break;
        }
    }
    const w: Mundo = { bocas, nuestros };
    // Parte 4 (Desquiciado, con fuego): los huertos de arriba cerca de los ojos, para quemar.
    if (this.puedeQuemar()) {
      const arden: number[] = [];
      const t = m.tiles;
      for (let k = 0; k < ojos.length && arden.length < 64; k++)
        for (let y = Math.max(0, oy[k] - r); y <= Math.min(m.h - 1, oy[k] + r); y++)
          for (let x = Math.max(0, ox[k] - r); x <= Math.min(W - 1, ox[k] + r); x++) {
            const i = y * W + x;
            if (t[i] === Tile.Farm && !arden.includes(i)) arden.push(i);
          }
      if (arden.length) w.arden = arden;
    }
    return w;
  }

  /** Parte 4: ¿la boca (de la superficie) está rodeada de muros por sus cuatro lados? (no se llega a pie). */
  private tapiada(p: number): boolean {
    const m = this.sim.map;
    const co = construirOf(this.sim);
    if (!co || m.zOf(p) !== 0) return false;
    const x = m.xOf(p), y = m.yOf(p);
    let muros = 0;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      if (!m.inBounds(x + dx, y + dy, 0)) continue;
      const i = m.idx(x + dx, y + dy, 0);
      if (m.walkable(i)) return false;
      if (co.esMuro(i)) muros++;
    }
    return muros > 0;
  }

  /** Parte 4: ¿esta partida deja quemar? (Desquiciado con el fuego del caos). */
  private puedeQuemar(): boolean {
    return PENSAR_DIF[this.dif].planes.includes(PlanE.Quemar) && !!caosOf(this.sim)?.dif().fuego;
  }

  /** Exploradores que salen (los últimos de la hueste) y dónde está cada uno hoy (−1 si no salieron). */
  private exploradores(h: Hostil): number[] {
    if (!h.cr || h.tx === undefined || h.tx < 0) return [];
    if (h.fase !== FaseHostil.Acampan && h.fase !== FaseHostil.Asedian) return [];
    // Miran mientras quede un lado sin mirar (o si el plan es mirar antes): después vuelven al campamento.
    if (h.pl?.plan !== PlanE.Tantear && h.cr.mir.every((t) => t >= 0)) return [];
    const n = Math.min(PENSAR_DIF[this.dif].exploradores, Math.max(0, h.grupo.n - 2));
    const hora = Math.floor((this.sim.tick - h.tx) / HORA);
    const out: number[] = [];
    for (let j = 0; j < n; j++) out.push(puntoExplorador(this.sim.map, h.cr.c, j, hora));
    return out;
  }

  /** Cada hora: sus ojos miran (la cabeza de la columna, el campamento y los exploradores). */
  private mirar(h: Hostil): void {
    const cr = h.cr;
    if (!cr) return;
    const sim = this.sim;
    const m = sim.map;
    const P = m.w * m.h;
    const r = this.vistaR();
    // Al acampar salen los exploradores (dan la vuelta mientras el resto arma el campamento).
    if ((h.tx === undefined || h.tx < 0) && h.fase === FaseHostil.Acampan) h.tx = sim.tick;
    let vistos = 0;
    const ojos: number[] = [];
    if (h.fase === FaseHostil.Llegan) {
      const p = posEnemigo(h, this.marcha(h), 0, sim.tick, m.w);
      if (p >= 0 && p < P) ojos.push(p);
    } else if (h.fase !== FaseHostil.Retiran && h.fase !== FaseHostil.Fuera) ojos.push(h.camp % P);
    // Los exploradores: el que pasa a pocas casillas de uno de los nuestros armado se ve visto y escapa sin mirar.
    const exs = this.exploradores(h);
    // Los nuestros armados de arriba (la guardia y los reclutados), una vez por hora y no por explorador.
    let armados: number[] | null = null;
    for (const p of exs) {
      if (p < 0) continue;
      armados ??= this.armadosArriba();
      let visto = false;
      for (let k = 0; k < armados.length && !visto; k++) {
        const q = armados[k];
        if (Math.max(Math.abs(m.xOf(q) - m.xOf(p)), Math.abs(m.yOf(q) - m.yOf(p))) <= PENSAR.espantaDist) visto = true;
      }
      if (visto) {
        if (!cr.hue) sim.say(PENSAR_TX.espantado(h.nombre));
        cr.hue++;
        continue;
      }
      ojos.push(p);
    }
    const w = this.mundo(ojos, r);
    for (const o of ojos) vistos = Math.max(vistos, ver(cr, m, o, r, w, sim.tick));
    contar(cr, vistos, sim.tick, DAY);
  }

  /** Dónde están los nuestros armados en la superficie (la guardia o reclutados, vivos). */
  private armadosArriba(): number[] {
    const sim = this.sim;
    const ag = sim.agents;
    const ex = this.st.extra;
    const P = sim.map.w * sim.map.h;
    const out: number[] = [];
    const guardia = new Uint8Array(ag.count);
    for (const a of this.agentesGuardia()) guardia[a] = 1;
    const dr = ex.drafted, cap = ex.capacity, act = ag.activity, pos = ag.pos, n = ag.count;
    for (let a = 0; a < n; a++) {
      if (!(guardia[a] === 1 || (a < cap && dr[a] === 1)) || act[a] === Activity.Dead || pos[a] >= P) continue;
      out.push(pos[a]);
    }
    return out;
  }

  private propias(h: Hostil): Propias {
    const pr: Propias = { n: h.grupo.n, n0: h.n0 ?? h.grupo.n, comidaH: h.comida, rompe: BATALLA_DIF[this.dif].rompe, cerrado: this.cerradas.length > 0 };
    // Parte 4 (Desquiciado): cavar (con niveles abajo y sin túnel empezado) y quemar (una vez por día).
    if (PENSAR_DIF[this.dif].planes.includes(PlanE.Cavar) && this.sim.map.d > 1) {
      pr.cava = true;
      if (h.nc?.length) pr.noCava = h.nc;
    }
    if (this.puedeQuemar() && h.qd !== Math.floor(this.sim.tick / DAY)) pr.quema = true;
    // Parte 6 (Desquiciado): la puerta cerrada se puede quemar (si no arde ya una).
    if (PENSAR_DIF[this.dif].planes.includes(PlanE.Quemar) && !h.fu && this.cerradas.length) pr.quemaPuerta = true;
    return pr;
  }

  /** Anota una decisión (si cambió) y la grita si es verdad y hace rato que no gritan. */
  private anotar(h: Hostil, d: Decision, centro: number, donde = ""): void {
    const sim = this.sim;
    const dec = (h.dec ??= []);
    const ult = dec[dec.length - 1];
    if (ult && ult.plan === d.plan && ult.obj === d.obj) return;
    dec.push(d);
    if (dec.length > PENSAR.decisionesMax) dec.shift();
    // Parte 7: fingir no se grita al decidirlo (sería avisar): se grita al retroceder, y eso es verdad.
    if (d.plan === PlanE.Fingir) return;
    if (h.gr !== undefined && h.gr >= 0 && sim.tick - h.gr < PENSAR.gritoCada) return;
    h.gr = sim.tick;
    const m = sim.map;
    const lugar = donde || PENSAR_TX.lado(d.obj < 0 || d.obj === centro ? -1 : ladoDe(m, centro, d.obj));
    let g = PENSAR_TX.grito(this.jefeNombre(h), d.plan, lugar);
    // Parte 7: lo que dice su carácter, cuando el plan es de los que su carácter prefiere.
    const jf = h.jf;
    if (jf && (JEFES.peso[jf.car]?.[d.plan] ?? 0) > 0) g += " " + JEFES_TX.dice[jf.car][d.t % 2];
    sim.say(g);
  }

  /**
   * Parte 7: el jefe con su nombre (el pueblo lo recuerda; nunca sube de rango ni se venga de una persona nuestra, ver
   * decisiones, partes 3 y 7). Las huestes de antes de la parte 7 siguen sin nombre propio.
   */
  private jefeNombre(h: Hostil): string {
    return h.jf ? h.jf.n : `El jefe de ${h.nombre}`;
  }

  /** En el asedio, cada hora: el jefe piensa cuando le toca (o tras un golpe grave) y hace su plan. */
  private pensarAsedio(h: Hostil, hora: number, dia: number): void {
    const sim = this.sim;
    const cr = h.cr!;
    const pl = (h.pl ??= { plan: -1, obj: -1, t: -1, g: 0 });
    const reac = PENSAR_DIF[this.dif].reaccion;
    // Piensa cada `reaccion` ticks del modo (o enseguida tras un golpe grave); entre medio sigue con lo que decidió.
    // Parte 4: con el túnel empezado siguen cavando hasta abrirlo (solo un golpe grave los hace pensar de nuevo).
    const toca = pl.plan < 0 || pl.g === 1 || (sim.tick - pl.t >= reac && !(h.cv && pl.plan === PlanE.Cavar));
    if (toca) {
      const pr = this.propias(h);
      const d = decidir(cr, pr, this.jefe(h), this.dif, pl, sim.tick);
      // P5: solo se cuenta lo que, vuelto a pensar con lo que saben, sale igual.
      if (verdad(d, cr, pr, this.jefe(h), this.dif, pl)) this.anotar(h, d, cr.c);
      pl.t = sim.tick;
      pl.plan = d.plan;
      pl.obj = d.obj;
      pl.g = 0;
      if (d.plan === PlanE.Tantear && (h.tx === undefined || h.tx < 0)) h.tx = sim.tick;
      if (d.plan === PlanE.Irse) {
        this.irse(h, d.r.map((r) => razonTx(sim.map, cr.c, r)).join(" y "));
        return;
      }
    }
    if (pl.plan === PlanE.Cercar && hora === HORA_SAQUEO + 2) this.saquear(h); // cortan lo de arriba: el doble
    if (pl.plan === PlanE.Cavar) return this.cavar(h, pl);
    if (h.cv) delete h.cv; // cambiaron de plan: el túnel queda a medias (se retoma de cero si vuelven a elegirlo)
    if (pl.plan === PlanE.Quemar) return this.quemar(h, pl);
    if ((pl.plan === PlanE.Masa || pl.plan === PlanE.AbrirPaso) && hora === HORA_ASALTO && h.diaChoque !== dia && !this.choqueVivo) {
      const c = this.cerradas.find((x) => x.pos === pl.obj);
      if (c && c.hp > 0) this.empezar(h, "puerta", c);
      else if (this.bocas().includes(pl.obj)) this.empezar(h, "boca", null, pl.obj); // abierta o con la puerta rota
      else pl.g = 1; // lo que creían ya no está: vuelven a pensar
    }
  }

  /**
   * Parte 4 (Desquiciado): cavan un túnel junto a la boca cerrada `pl.obj`. La primera hora eligen dónde (arriba una
   * casilla libre pegada a la boca; abajo, roca que se cava y que da a lo nuestro) y se oye el pico (la señal); a las
   * `PENSAR.cavaHoras` la casilla de arriba y la de abajo son una escalera nueva y entran por ahí. Nunca hacia el agua,
   * nunca en lo labrado (pulido, grabado, muros) ni bajo donde duermen los niños: si no hay dónde, lo dejan y lo saben.
   */
  private cavar(h: Hostil, pl: { plan: number; obj: number; t: number; g: number }): void {
    const sim = this.sim;
    const m = sim.map;
    const lado = (b: number) => PENSAR_TX.lado(!h.cr || b === h.cr.c ? -1 : ladoDe(m, h.cr.c, b));
    if (!h.cv || h.cv.b !== pl.obj) {
      const s = this.sitioTunel(pl.obj);
      if (s < 0) {
        (h.nc ??= []).push(pl.obj);
        sim.say(PENSAR_TX.noCavan(h.nombre, lado(pl.obj), this.ninosTunel));
        pl.g = 1;
        return;
      }
      // Parte 6: cavan callados si aprendieron (les hundimos un túnel o les falló cavar): tarda más y se oye de cerca.
      const callado = !!h.cm || (h.jf?.f?.[PlanE.Cavar] ?? 0) > 0;
      h.cv = { s, b: pl.obj, h: PENSAR.cavaHoras * (callado ? BAJO.calladoPor : 1) };
      if (callado) h.cv.c = 1;
      // Se oye el pico solo si alguno de los nuestros está cerca, abajo (o el oído en la roca).
      const q = this.oyen(h);
      if (q) this.oido(h, q);
      this.version++;
      return;
    }
    // Lo de abajo pudo cambiar mientras cavaban (alguien levantó algo): se vuelve a mirar antes de abrir.
    const no = this.sitioTunelNo(h.cv.s);
    if (no) {
      (h.nc ??= []).push(h.cv.b);
      sim.say(PENSAR_TX.noCavan(h.nombre, lado(h.cv.b), no === 2));
      delete h.cv;
      pl.g = 1;
      return;
    }
    if (!h.cv.o) {
      const q = this.oyen(h);
      if (q) this.oido(h, q);
    }
    if (--h.cv.h > 0) return;
    const s = h.cv.s, b = h.cv.b, P = m.w * m.h;
    delete h.cv;
    this.limpiarContras(true);
    m.clearMark(s);
    m.clearMark(s + P);
    m.setTile(s, Tile.Stair);
    m.setTile(s + P, Tile.Stair);
    const tx = PENSAR_TX.cavaron(h.nombre, lado(b));
    sim.say(tx);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "defensa:tunel", x: tx });
    // Saben de la boca que abrieron (la vieron abierta) y van por ella enseguida si nadie pelea.
    h.cr?.ent.push({ p: s, t: sim.tick, cer: 0, hp: -1, max: -1, def: 0, caen: 0, trampa: 0 });
    pl.plan = PlanE.Masa;
    pl.obj = s;
    pl.t = sim.tick;
    if (!this.choqueVivo) this.empezar(h, "boca", null, s);
    this.version++;
  }

  /** La casilla de arriba para el túnel junto a la boca `b` (o −1): en orden fijo alrededor de la boca. */
  /** Transitorio (no se guarda): si el último `sitioTunel` descartó alguna casilla por los niños de abajo. */
  private ninosTunel = false;

  private sitioTunel(b: number): number {
    this.ninosTunel = false;
    const m = this.sim.map;
    const P = m.w * m.h;
    const x = m.xOf(b % P), y = m.yOf(b % P);
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const) {
      if (!m.inBounds(x + dx, y + dy, 0)) continue;
      const s = m.idx(x + dx, y + dy, 0);
      const no = this.sitioTunelNo(s);
      if (no === 0) return s;
      if (no === 2) this.ninosTunel = true;
    }
    return -1;
  }

  /** Por qué no sirve `s` para el túnel: 0 sirve, 1 agua, roca labrada o nada que dé a lo nuestro, 2 niños debajo. */
  private sitioTunelNo(s: number): number {
    const sim = this.sim;
    const m = sim.map;
    const P = m.w * m.h;
    const co = construirOf(sim);
    if (m.d < 2 || s < 0 || s >= P || m.tiles[s] !== Tile.Open || m.marks[s] !== 0 || this.obras.some((o) => o.pos === s)) return 1;
    const a = s + P;
    const t = m.tiles[a];
    // Roca o tierra que pican, o el techo de una sala que ya está abajo (se abre el agujero y bajan).
    if (t !== Tile.Rock && t !== Tile.Soil && t !== Tile.Ore && t !== Tile.Open) return 1;
    if (co && (co.esMuro(a) || co.pulida(a) || co.grabado(a))) return 1;
    const x = m.xOf(a), y = m.yOf(a);
    let da = false;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const) {
      if (!m.inBounds(x + dx, y + dy, 1)) continue;
      const i = m.idx(x + dx, y + dy, 1);
      if (m.tiles[i] === Tile.Water || m.tiles[i - P] === Tile.Water) return 1; // nunca hacia el agua
      if (Math.abs(dx) + Math.abs(dy) === 1 && m.walkable(i)) da = true;
    }
    if (!da || (m.d > 2 && m.tiles[a + P] === Tile.Water)) return 1;
    // Nunca bajo donde están los niños (a 4 casillas, en ese nivel).
    const ag = sim.agents, pe = sim.people;
    for (let k = 0; k < ag.count; k++) {
      if (ag.tier[k] !== Tier.Detailed || ag.activity[k] === Activity.Dead) continue;
      const q = ag.pos[k];
      if (q < P || q >= 2 * P || Math.max(Math.abs(m.xOf(q) - x), Math.abs(m.yOf(q) - y)) > 4) continue;
      if ((pe?.lifeStage?.(ag.nameId[k]) ?? 1) === 0) return 2;
    }
    return 0;
  }

  /**
   * Parte 4 (Desquiciado): le prenden fuego al huerto que vieron (`pl.obj`) con el fuego del caos (se propaga, se apaga
   * y lo cuenta su carta, con esta causa). Una vez por día; si ya no está (cosechado, quemado), lo borran y piensan de nuevo.
   */
  private quemar(h: Hostil, pl: { plan: number; obj: number; t: number; g: number }): void {
    const sim = this.sim;
    const q = pl.obj;
    pl.g = 1;
    // Parte 6: una boca cerrada es la puerta (de madera arde; de piedra no prende y lo aprenden).
    const c = this.cerradas.find((x) => x.pos === q);
    if (c || this.bocas().includes(q)) {
      if (!c) return;
      const d = this.ladoBoca(h, q);
      if (c.pd) {
        sim.say(BAJO_TX.fuegoNo(h.nombre, d));
        const e = h.cr?.ent.find((x) => x.p === q);
        if (e) e.pd = 1;
      } else if (!h.fu) {
        h.fu = { b: q, h: BAJO.fuegoHoras };
        sim.say(BAJO_TX.fuego(h.nombre, d));
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "defensa:fuego", x: BAJO_TX.fuego(h.nombre, d) });
      }
      this.version++;
      return;
    }
    if (h.cr?.q) {
      h.cr.q = h.cr.q.filter((x) => x !== q);
      if (!h.cr.q.length) delete h.cr.q;
    }
    h.qd = Math.floor(sim.tick / DAY);
    if (q < 0 || q >= sim.map.size || sim.map.tiles[q] !== Tile.Farm) return;
    caosOf(sim)?.encender(q, "huerto", PENSAR_TX.quemaCausa(h.nombre));
    this.version++;
  }

  /** Al terminar un choque en una boca: lo que vieron allí (cuántos les cayeron, si les saltó algo, si quedó abierta). */
  private aprenderChoque(h: Hostil, cv: ChoqueVivo): void {
    const cr = h.cr;
    if (!cr) return;
    if (h.pl) h.pl.g = 1;
    if (cv.donde === "campo") return;
    let caen = 0;
    for (const g of cv.golpes) if (g.bando === 1 && g.grado !== "leve") caen++;
    const c = this.cerradas.find((x) => x.pos === cv.boca);
    let e = cr.ent.find((x) => x.p === cv.boca);
    if (!e) cr.ent.push((e = { p: cv.boca, t: this.sim.tick, cer: 0, hp: -1, max: -1, def: 0, caen: 0, trampa: 0 }));
    e.caen += caen;
    if (cv.saltaron.some((id) => this.obras.every((o) => o.id !== id || o.k !== "zanja"))) e.trampa++;
    e.t = this.sim.tick;
    e.cer = c ? 1 : 0;
    e.hp = c ? c.hp : -1;
    e.max = c ? c.max : -1;
  }

  /** Al irse: lo que se lee después (por qué lo hicieron y lo que no sabían) y lo que su pueblo recordará. */
  private alIrse(h: Hostil): void {
    const cr = h.cr;
    if (!cr || h.bestia) return;
    const sim = this.sim;
    const jf = h.jf;
    // Parte 7: lo que salió de fingir que huían (si lo intentaron) va primero entre lo que se lee.
    const mas: string[] = [];
    if (jf?.fi === 1) mas.push(JEFES_TX.bienFinge(jf.s ?? 1));
    else if (jf?.fi === 2) mas.push(JEFES_TX.errorFingeNadie);
    else if (jf?.fi === 3) mas.push(JEFES_TX.errorFingeQuiebra);
    else if (jf?.fi === 4) mas.push(JEFES_TX.errorFingeFrenan);
    const quienes = jf ? JEFES_TX.quien(jf.n, jf.car, h.nombre) : h.nombre;
    const tx = explicar(sim.map, quienes, h.dec ?? [], cr, this.bocas(), h.ts ?? [], mas);
    if (tx) {
      sim.say(tx);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "defensa:explica", x: tx });
    }
    const clave = claveBando(h.bando);
    this.mem.contar(clave, cr, this.dif, h.grupo.n);
    if (jf) {
      // Lo que su pueblo recordará de él: si volvió, sus derrotas y lo que le falló; si no, que no volvió.
      const derrota = !jf.gano;
      const vuelve = !jf.cae && h.grupo.n > 0;
      if (vuelve) {
        const tj = derrota ? JEFES_TX.derrota(jf.n, jf.de + 1) : JEFES_TX.vence(jf.n);
        sim.say(tj);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "defensa:jefe", x: tj });
      }
      const fingeMal = jf.fi === undefined ? null : jf.fi !== 1;
      const f = aprender(jf.f, (h.dec ?? []).map((d) => d.plan), derrota, fingeMal, PlanE.Fingir, jf.fi === 4 ? 2 : 1);
      // Si no vuelve nadie, nadie cuenta nada (como la memoria de la parte 3): solo queda que el que recordaban no volvió.
      if (h.grupo.n > 0 || this.mem.j[clave]) this.mem.contarJefe(clave, jf, this.dif, vuelve, derrota, f);
    }
  }

  // ------------------------------------------------------------------ el choque por lances

  private empezar(h: Hostil, donde: "campo" | "boca" | "puerta", cer?: Cerrada | null, boca = -1): void {
    const sim = this.sim;
    const c = donde === "puerta" ? (cer ?? this.masFloja()) : null;
    const e = this.entrada(h, donde, c ? c.hp : 0);
    const nos = e.nuestros as Luchador[];
    if (donde === "campo" && nos.length === 0) {
      // Nadie para salir: se cierra la boca (o, sin boca, pelean todos en la casa).
      if (this.bocas().length) {
        this.cerrarBocas();
        h.fase = FaseHostil.Asedian;
        h.tFase = sim.tick;
        h.postura = "cerrar";
        return;
      }
      return this.empezar(h, "boca");
    }
    const g = ganchosDe(sim);
    const mods: Modificador[] = [...modsDe(g, e, 0), ...modsDe(g, e, 1), ...this.modsArmas(nos), ...modsCriaturas(sim, e, 0), ...modsCriaturas(sim, e, 1)];
    if (this.obras.some((o) => o.k === "estandarte" && o.e === ObraDefEstado.Hecha)) mods.push({ bando: 0, fuerzaPct: 0, aguante: 10, golpes: [], causa: "El estandarte a la vista" });
    if (this.obras.some((o) => o.k === "vigia" && o.e === ObraDefEstado.Hecha)) mods.push({ bando: 0, fuerzaPct: 0, aguante: 5, golpes: [], causa: "El cuerno del vigía avisó a tiempo" });
    if (this.vega >= 0 && sim.tick - this.vega < 30 * DAY) mods.push({ bando: 1, fuerzaPct: -10, aguante: -10, golpes: [], causa: "La vega anegada: barro hasta las rodillas" });
    const casa = true;
    this.choqueVivo = {
      h: h.id, lance: 1, max: LANCES.max, donde, nos: nos.map((l) => l.agente), caidos: [], golpes: [], causas: [], boca: c ? c.pos : h.boca,
      ag: [aguanteInicial(0, 0, casa, mods), aguanteInicial(1, h.grupo.aguante, false, mods)], mods, saltaron: [],
    };
    if (donde === "boca" && boca >= 0) this.choqueVivo.boca = boca;
    h.fase = FaseHostil.Chocan;
    h.tFase = sim.tick;
    h.diaChoque = Math.floor(sim.tick / DAY);
    h.choques++;
    for (const l of nos) if (l.persona >= 0) this.ev()?.st.rests.set(l.persona, { u: sim.tick + LANCES.max * HORA, m: DEF.enFrente });
    // La guerra, parte 1: nadie salta al frente; cada uno camina y la batalla pasa en el mapa.
    this.armarBatalla(h, this.choqueVivo, nos, c);
    if (donde !== "puerta") this.mil.ninosAlFondo(); // con la puerta, ya bajaron al cerrar
    sim.say(DEF.choqueEmpieza(donde === "campo" ? DEF.enElCampo : donde === "puerta" ? DEF.enLaPuerta : DEF.enLaBoca));
    this.version++;
  }

  // ------------------------------------------------------------------ la batalla de verdad (guerra, parte 1)

  /** Arma la batalla: los nuestros caminan a su puesto, los de ellos salen de donde se ven, por escuadras. */
  private armarBatalla(h: Hostil, cv: ChoqueVivo, nos: Luchador[], c: Cerrada | null): void {
    const sim = this.sim;
    const m = sim.map;
    const P = m.w * m.h;
    const ag = sim.agents;
    const ex = this.st.extra;
    const donde = cv.donde;
    const plan = donde === "campo" ? Plan.Campo : donde === "puerta" ? Plan.Puerta : Plan.Boca;
    const boca = cv.boca;
    const pie = boca >= 0 && boca % P + P < m.size ? (boca % P) + P : boca;
    const centro = donde === "campo" ? h.frente : boca % P;
    const meta = donde === "campo" ? h.frente : donde === "puerta" ? boca : pie;
    const b = nuevaBatalla(h.id * 4096 + h.choques, sim.tick, plan, m, centro, meta, h.camp, donde === "puerta" ? boca : -1);
    const lug = this.lugarBoca(donde === "campo" ? -1 : boca, c ? c.hp : 0, donde === "campo" ? 0 : 1, false);
    b.muroPct = donde === "campo" ? 100 : FORMULA.muroPct[lug.muro] + (lug.altura ? FORMULA.alturaPct : 0);
    // Fuerza por los modificadores, como en `lance` (la honda también: tirar desde lejos llega en la parte 2), y sus causas.
    const pct = [100, 100];
    if (BATALLA_TX.donde[donde]) cv.causas.push(BATALLA_TX.donde[donde]);
    for (const md of cv.mods) {
      if (!modValido(md)) continue;
      pct[md.bando] += md.fuerzaPct | 0;
      cv.causas.push(md.causa);
    }
    if (lug.muro > 0) cv.causas.push(lug.muro === 2 ? "Muro con almenas" : "Muro");
    if (lug.altura) cv.causas.push("Pelean desde lo alto");
    const fz = (f: number, lado: 0 | 1) => Math.max(1, Math.floor((f * Math.max(0, pct[lado])) / 100));
    // Los nuestros: los puestos alrededor del frente (en el campo) o al pie de la boca.
    const pf = pathfinderOf(sim);
    const ancla = donde === "campo" ? h.frente : pie;
    const spots = ancla >= 0 && ancla < m.size ? sim.freeSpotsNear(m.xOf(ancla), m.yOf(ancla), m.zOf(ancla), Math.min(64, nos.length)) : [];
    const mo0 = cv.ag[0], mo1 = cv.ag[1];
    const tam0 = tamEscuadra(nos.length, true);
    const dr: number[] = [];
    let e = -1, enE = 0;
    // Parte 2: el arma de cada uno para el motor; los de honda van juntos al final (los cabos arman con ellos su escuadra).
    const arms = armasOf(sim);
    const tiroDe = (l: Luchador): number => {
      if (!arms || l.agente < 0) return Tiro.Mano;
      const d = arms.detalle(l.agente);
      return d.honda ? Tiro.Honda : d.lanza ? Tiro.Lanza : Tiro.Mano;
    };
    const conTiro = nos.slice(0, BATALLA.maxLado).map((l) => ({ l, ti: tiroDe(l) }));
    let orden = [...conTiro.filter((x) => x.ti !== Tiro.Honda), ...conTiro.filter((x) => x.ti === Tiro.Honda)];
    // Organizar en paz: con la milicia organizada, cada escuadra de la milicia es una escuadra de la batalla (en su
    // orden); los demás (los que se arman o bajan a pelear sin ser guardia) van después, como siempre.
    const grupos = this.mil.grupos();
    const corte = new Set<number>();
    const milDe: number[] = [];
    if (grupos) {
      const porP = new Map<number, (typeof orden)[number]>();
      for (const x of conTiro) if (x.l.persona >= 0) porP.set(x.l.persona, x);
      const usados = new Set<(typeof orden)[number]>();
      const o2: typeof orden = [];
      grupos.forEach((g, gi) => {
        let primero = true;
        for (const p of g) {
          const x = porP.get(p);
          if (!x || usados.has(x)) continue;
          usados.add(x);
          if (primero) corte.add(o2.length);
          primero = false;
          o2.push(x);
          milDe.push(gi);
        }
      });
      const resto = orden.filter((x) => !usados.has(x));
      if (resto.length) corte.add(o2.length);
      for (const x of resto) {
        o2.push(x);
        milDe.push(-1);
      }
      orden = o2;
    }
    const escMil: number[] = [];
    let nuevo = false;
    let nHonda = 0, nLanza = 0;
    orden.forEach(({ l, ti }, k) => {
      if (corte.has(k)) nuevo = true;
      const a = l.agente;
      const real = a >= 0 && a < ag.count && ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && l.persona >= 0 && ag.nameId[a] === l.persona;
      const spot = spots.length ? spots[k % spots.length] : ancla;
      let st = Est.Pelea, pos = spot;
      if (real) {
        pos = ag.pos[a];
        if (ex.drafted[a] !== 1) {
          ex.drafted[a] = 1;
          dr.push(a);
        }
        if (ag.activity[a] === Activity.Sleeping) ag.activity[a] = Activity.Idle;
        const p = pos !== spot && pf && spot >= 0 ? pf.path(pos, spot, 20000) : null;
        if (p && p.length) {
          ex.setPath(a, p, spot);
          ag.activity[a] = Activity.Walking;
          st = Est.Llega;
        } else if (pos !== spot && local(b, m, pos) < 0) st = Est.Fuera; // no llega: no pelea
        else ex.clearPath(a);
      }
      if (spot < 0 && !real) return;
      const deMil = grupos ? milDe[k] >= 0 : false;
      if (nuevo) e = -1, enE = 0, nuevo = false;
      if (enE >= tam0 && !deMil) e = -1, enE = 0;
      // La escuadra de honda empieza aparte (los de mano no se mezclan con ellos).
      if (ti === Tiro.Honda && !nHonda && enE && !deMil) e = -1, enE = 0;
      if (ti === Tiro.Honda) nHonda++;
      else if (ti === Tiro.Lanza) nLanza++;
      const u = agregar(b, { lado: 0, pos, ag: real ? a : -1, la: a, lp: l.persona, fz: fz(fuerzaLuchador(l), 0), arma: l.arma, arm: l.armadura, st, ti }, e, mo0);
      e = b.es[u];
      enE++;
      if (grupos) escMil[e] = milDe[k];
    });
    if (nHonda) cv.causas.push(BATALLA_TX.causaHonda(nHonda));
    if (nLanza) cv.causas.push(BATALLA_TX.causaLanza(nLanza));
    // Los de ellos: salen de donde se los ve (las ranuras del mapa), el resto del campamento.
    const mar = this.marcha(h);
    const n = Math.max(0, h.grupo.n);
    const activos = Math.min(BATALLA.maxLado, n);
    // La guerra, parte 8: las eras de cada lado van con la batalla (el motor las lee por lado).
    const enE1 = enemigoDeEra(h.er ? h.er[1] : -1);
    const tirE = h.er ? Math.min(Math.max(0, activos - 1), tiradoresDe(h.er[1], activos)) : 0;
    if (h.er) {
      asegurar(b).er = h.er.slice();
      for (const c of causasEras(h.er)) cv.causas.push(c);
      if (tirE) cv.causas.push(GUERRA_ERAS_TX.causaTiro(tirE, h.er[1]));
      const l = lineaEras(h.er, h.nombre);
      if (l) sim.say(l);
    }
    const libres = sim.freeSpotsNear(m.xOf(h.camp), m.yOf(h.camp), m.zOf(h.camp), Math.min(activos + 8, 160));
    const usados = new Set<number>();
    for (let u = 0; u < b.lado.length; u++) if (b.st[u] === Est.Pelea || b.st[u] === Est.Llega) usados.add(b.pos[u]);
    e = -1;
    enE = 0;
    for (let k = 0; k < activos; k++) {
      let pos = k < DIBUJA_MAX ? posEnemigo(h, mar, k, sim.tick, m.w) : -1;
      if (pos < 0 || pos >= m.size || !m.walkable(pos) || usados.has(pos)) pos = libres.find((q) => !usados.has(q)) ?? h.camp;
      usados.add(pos);
      const nom = h.grupo.nombrados[k];
      const f = nom ? fuerzaLuchador(nom) : Math.max(1, Math.floor(h.grupo.fuerza / Math.max(1, n)));
      if (enE >= BATALLA.escuadraMax) e = -1, enE = 0;
      // Parte 8: los de su era (el arma de tiro la llevan los últimos: el jefe va primero, a mano).
      const ti = k >= activos - tirE ? Tiro.Honda : Tiro.Mano;
      const u = agregar(b, { lado: 1, pos, ag: -1, la: nom ? nom.agente : -1, lp: -1, fz: fz(f, 1), arma: nom ? nom.arma : enE1.arma, arm: nom ? nom.armadura : enE1.armadura, st: Est.Pelea, ti }, e, mo1);
      e = b.es[u];
      enE++;
      if (k === 0 && h.jf && !h.jf.cae) asegurar(b).jU = u; // parte 7: el primero es su jefe
    }
    b.reserva = n - activos;
    // Parte 3: los que piensan arman su plan con lo que ven (en el campo pueden rodear); en la boca, la masa cerrada.
    if (h.cr) {
      if (donde === "campo") {
        const d = planCampo(b, m, h.cr, this.jefe(h), this.dif, sim.tick, this.vistaR());
        this.anotar(h, d, h.frente, PENSAR_TX.lado(-1));
      } else if (donde === "boca") {
        // En la boca abierta entran en masa, en fila cerrada y empujando (su forma cuenta: anda más lento cerca de los
        // nuestros). Contra la puerta golpean como siempre: el ariete no va en fila.
        const bq = asegurar(b);
        bq.p3 = 1;
        for (let q = 0; q < bq.eLado.length; q++) if (bq.eLado[q] === 1) {
          bq.eFo[q] = 1;
          bq.eModo[q] = bq.eModoC[q] = Modo.Empujar;
        }
      }
    }
    // Parte 2: el plan de los cabos (papel, modo y adónde van) y adónde vuelven los que se repliegan.
    const pc = planCabos(b, m, this.dif, ancla);
    const bp = asegurar(b);
    bp.casa = donde === "campo" && boca >= 0 && boca < m.size && local(b, m, boca) >= 0 && m.walkable(boca) ? boca : -1;
    if (pc.n) sim.say(BATALLA_TX.planCabos(pc.n, pc.honderos));
    // Organizar en paz: lo que el jugador dejó puesto en paz (papel, forma, modo, cuándo vuelven, perseguir, práctica)
    // y quién va con quién (lazos dentro de cada escuadra).
    if (grupos) {
      const aj = bp.eLado.map((_, q) => (escMil[q] !== undefined && escMil[q] >= 0 ? this.mil.ajuste(escMil[q]) : null));
      aplicarMilicia(b, aj, this.mil.lazos(b.lp));
    }
    // Parte 4: los muros que pueden romper si no tienen otro camino (Clásico y Desquiciado).
    this.murosBatalla(b);
    cv.bat = b;
    cv.dr = dr;
    cv.max = Math.ceil(BATALLA.topeTicks / HORA); // el cartel dice "lance n de max": la batalla dura hasta su tope
    // La puerta suma lo que le dé la magia (una vez).
    if (c) for (const md of cv.mods) if (md.bando === 0 && md.puerta) c.hp = Math.max(1, c.hp + md.puerta);
    // Los golpes de los modificadores (magia, criaturas) caen al empezar, con la herida de siempre.
    const rng = sim.stream(FLUJO_CHOQUE);
    for (const md of cv.mods) for (const g of md.golpes) {
      const he = herida(rng, g.grado, this.dif);
      this.golpeBatalla(h, cv, { ...g, lance: 1, grado: he.grado, avisoHoras: he.avisoHoras, enElActo: he.enElActo, secuela: he.secuela, de: g.de || md.causa }, -1);
    }
    // La zanja salta en el campo al empezar; el humo y el techo en la boca sin puerta.
    this.trampasBatalla(h, cv);
    cv.ag = [animoLado(b, 0), animoLado(b, 1)];
  }

  /**
   * Parte 4: los muros de la caja que pueden romper (los de la gente, no los grabados ni las columnas), los más
   * cercanos al centro primero, con el aguante que les quedó de otro asalto de esta guerra. En Calmo, ninguno.
   */
  private murosBatalla(b: Batalla): void {
    const hp0 = BATALLA_DIF[this.dif].muro;
    const co = construirOf(this.sim);
    if (!BATALLA_DIF[this.dif].rompe || hp0 <= 0 || !co || !co.muros.size) return;
    const m = this.sim.map;
    const cx = b.x0 + (b.bw >> 1), cy = b.y0 + (b.bh >> 1);
    const dc = (i: number) => Math.max(Math.abs(m.xOf(i) - cx), Math.abs(m.yOf(i) - cy));
    const cand: number[] = [];
    for (const i of co.muros) if (local(b, m, i) >= 0 && co.esMuro(i) && !co.grabado(i) && !co.esColumna(i)) cand.push(i);
    if (!cand.length) return;
    cand.sort((a, c) => dc(a) - dc(c) || a - c);
    if (cand.length > BATALLA.murosMax) cand.length = BATALLA.murosMax;
    b.rom = cand;
    b.romHp = cand.map((i) => {
      for (let k = 0; k < this.mh.length; k += 2) if (this.mh[k] === i) return this.mh[k + 1];
      return hp0;
    });
    b.romAcu = cand.map(() => 0);
  }

  /** Parte 4: los muros que cayeron en este paso se vuelven suelo; se dice y se anota, y quedan para levantarlos otra vez. */
  private murosCaen(h: Hostil, cv: ChoqueVivo, b: Batalla): void {
    const sim = this.sim;
    const m = sim.map;
    const co = construirOf(sim);
    const centro = h.cr?.c ?? this.bocaPrincipal();
    for (const i of b.romCae ?? []) {
      if (m.tiles[i] !== Tile.Rock) continue;
      m.setTile(i, Tile.Open);
      co?.derribado(i);
      if (!this.rotos.includes(i)) this.rotos.push(i);
      for (let k = 0; k < this.mh.length; k += 2) if (this.mh[k] === i) this.mh.splice(k, 2);
      const tx = BATALLA_TX.muroCae(h.nombre[0].toUpperCase() + h.nombre.slice(1), centro >= 0 ? PENSAR_TX.lado(ladoDe(m, centro, i)).replace("principal", "de la boca") : "");
      sim.say(tx);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "defensa:muro", x: tx });
      if (!cv.causas.includes(BATALLA_TX.causaMuro)) cv.causas.push(BATALLA_TX.causaMuro);
    }
    delete b.romCae;
    this.version++;
  }

  /** Parte 4: al terminar una batalla, lo que les queda a los muros golpeados (para el próximo asalto de esta guerra). */
  private guardarMuros(b: Batalla): void {
    if (!b.rom || !b.romHp) return;
    const hp0 = BATALLA_DIF[this.dif].muro;
    for (let k = 0; k < b.rom.length; k++) {
      const hp = b.romHp[k];
      if (hp >= hp0 || hp <= 0) continue;
      let j = 0;
      while (j < this.mh.length && this.mh[j] !== b.rom[k]) j += 2;
      if (j < this.mh.length) this.mh[j + 1] = hp;
      else this.mh.push(b.rom[k], hp);
    }
  }

  /** Las trampas de este momento: quitan fuerza a los de ellos un rato (un lance de antes). */
  private trampasBatalla(h: Hostil, cv: ChoqueVivo): void {
    const b = cv.bat!;
    const ts = this.trampas(h, cv, b.plan === Plan.Puerta ? 1 : 0);
    if (!ts.length) return;
    let total = 0;
    for (let u = 0; u < b.lado.length; u++) if (b.lado[u] === 1 && b.st[u] === Est.Pelea) total += b.fz[u];
    let quita = 0;
    for (const t of ts) {
      quita += t.recordada ? Math.floor(t.fuerza / FORMULA.trampaRecordadaDiv) : t.fuerza;
      this.saltar(h, cv, t);
      if (cv.lance === 1) cv.causas.push(t.recordada ? `${t.causa} (la conocían y la rodearon)` : t.causa); // el texto de `lance` (formula.ts)
    }
    b.deb = total > 0 ? Math.min(1000, Math.floor((quita * 1000) / total)) : 0;
    b.debHasta = this.sim.tick + BATALLA.trampaTicks;
  }

  /** Un golpe de la batalla: a los nuestros, la herida de siempre; a los de ellos, una cabeza menos si cae. */
  private golpeBatalla(h: Hostil, cv: ChoqueVivo, gl: Golpe, v: number): void {
    const b = cv.bat!;
    if (v < 0) {
      // Golpe sin unidad (de un modificador): al primero de ese lado que pelea.
      for (let u = 0; u < b.lado.length && v < 0; u++) if (b.lado[u] === gl.bando && b.st[u] === Est.Pelea && (gl.bando === 1 || gl.a < 0 || b.la[u] === gl.a)) v = u;
      if (v < 0) return;
      if (gl.grado !== "leve") b.st[v] = Est.Caido;
    }
    cv.golpes.push(gl);
    if (gl.bando === 0) {
      if (gl.a >= 0 && gl.grado !== "leve" && !cv.caidos.includes(gl.a)) cv.caidos.push(gl.a);
      if (gl.persona >= 0) this.herir(gl);
      if (gl.grado !== "leve") this.soltarUnidad(cv, v);
    } else if (gl.grado !== "leve") {
      h.bajas++;
      const n = Math.max(0, h.grupo.n - 1);
      h.grupo = { ...h.grupo, fuerza: h.grupo.n > 0 ? Math.floor((h.grupo.fuerza * n) / h.grupo.n) : 0, n };
    }
  }

  /** Suelta a un agente de la batalla (cayó, huyó o terminó): deja de estar reclutado si lo reclutó ella. */
  private soltarUnidad(cv: ChoqueVivo, u: number): void {
    const b = cv.bat!;
    const a = b.ag[u];
    if (a < 0 || a >= this.sim.agents.count) return;
    if (cv.dr?.includes(a)) {
      this.st.extra.drafted[a] = 0;
      cv.dr = cv.dr.filter((x) => x !== a);
    }
    b.ag[u] = -1;
  }

  /** Cada tick con batalla: los nuestros que llegan, los pasos, el pulso y el final. */
  tickBatalla(): void {
    const cv = this.choqueVivo;
    if (!cv?.bat) return;
    const sim = this.sim;
    const b = cv.bat;
    const h = this.hostiles.find((x) => x.id === cv.h);
    if (!h || h.fase !== FaseHostil.Chocan) return;
    const m = sim.map;
    const ag = sim.agents;
    const ex = this.st.extra;
    const tick = sim.tick;
    // Parte 8: las órdenes que iban de boca en boca y ya llegaron (en el orden en que se dieron).
    if (b.oq?.length && b.oq[0].t <= tick) {
      while (b.oq.length && b.oq[0].t <= tick) {
        const r = ordenar(b, m, b.oq.shift()!.o as unknown as OrdenBatalla);
        if (r) sim.say(r);
      }
      if (!b.oq.length) delete b.oq;
      this.version++;
    }
    // Los nuestros: el mapa manda (caminan con el camino de siempre hasta su puesto).
    for (let u = 0; u < b.lado.length; u++) {
      const a = b.ag[u];
      if (b.lado[u] !== 0 || a < 0) continue;
      if (a >= ag.count || ag.activity[a] === Activity.Dead) {
        if (b.st[u] !== Est.Caido) b.st[u] = Est.Caido;
        this.soltarUnidad(cv, u);
        continue;
      }
      b.pos[u] = ag.pos[a];
      if (b.st[u] === Est.Llega && (ex.pathIdx[a] >= ex.pathLen[a] || (b.contacto && local(b, m, ag.pos[a]) >= 0))) {
        b.st[u] = local(b, m, ag.pos[a]) >= 0 ? Est.Pelea : Est.Fuera;
        ex.clearPath(a);
        ag.activity[a] = Activity.Idle;
        if (b.st[u] === Est.Fuera) this.soltarUnidad(cv, u);
      }
    }
    // Parte 3: las escuadras de ellos que rodean entran juntas, la que vimos venir pierde la sorpresa, y se van en orden.
    if (b.p3) {
      const g = escuadrasEllos(b, m, tick, this.dif, this.jefeNombre(h), this.vistaR());
      if (g) {
        this.gritoBat = [tick, g];
        // Parte 7: lo del ardid se grita siempre (es lo que se ve: retroceden, dan la vuelta, huyen).
        const ardid = !!b.fg && (b.fg.t === tick || b.fg.v === tick);
        if (ardid || h.gr === undefined || h.gr < 0 || tick - h.gr >= PENSAR.gritoCada) {
          h.gr = tick;
          sim.say(g);
        }
        if (b.eVuelveE && h.pl) h.pl.g = 1;
      }
      // Cabo suelto de la parte 7: al empezar a retroceder, cada cabo nuestro decide si los sigue.
      if (b.fg && b.fg.h === 0 && b.fg.t === tick && !b.fgC) this.cabosFingir(b);
    }
    const rlv0 = b.rlv ? b.rlv.slice() : null;
    const movio = pasos(b, m, tick);
    // Parte 6: la primera vez que una escuadra se releva en el pasillo, se dice.
    if (b.rlv) for (let e = 0; e < b.rlv.length; e++) if (b.rlv[e] > 0 && !(rlv0?.[e] ?? 0)) sim.say(BAJO_TX.relevo(this.caboDe(b, e)));
    if (b.romCae?.length) this.murosCaen(h, cv, b);
    if (movio)
      for (let u = 0; u < b.lado.length; u++) {
        const a = b.ag[u];
        if (b.lado[u] !== 0 || a < 0) continue;
        if (b.st[u] === Est.Pelea && ag.pos[a] !== b.pos[u]) {
          ag.pos[a] = b.pos[u];
          ex.clearPath(a);
        } else if (b.st[u] === Est.Fuera) this.soltarUnidad(cv, u); // parte 2: volvieron (salen de la caja o llegan a casa)
      }
    if (!esPulso(b, tick)) return;
    // Parte 6: el humo del cuarto cansa y tapa la vista (solo si hay humo en algún cuarto: si no, el pulso de siempre).
    const ai = aireOf(sim);
    let humo: ((p: number) => boolean) | undefined;
    if (ai) for (const v of ai.humo.values()) if (v >= HUMO_MOLESTA) {
      humo = (p) => p >= m.w * m.h && ai.humoEn(p) >= HUMO_MOLESTA;
      break;
    }
    const r = pulso(b, m, tick, sim.seed, this.dif, humo);
    for (const g of r.golpes) {
      const v = g.v, u = g.u;
      const de = b.lado[u] === 0 ? this.causaNuestra(b.la[u]) : (h.grupo.nombrados.find((l) => l.agente === b.la[u] && b.la[u] >= 0)?.causa ?? h.grupo.causa ?? "uno de ellos");
      const ix = b.lado[u] === 1 ? b.ix[u] : b.ix[v];
      const gl: Golpe = { lance: cv.lance, bando: b.lado[v] as 0 | 1, a: b.lado[v] === 0 ? b.la[v] : -1, persona: b.lp[v], grado: g.grado, de, avisoHoras: g.avisoHoras, enElActo: g.enElActo, secuela: g.secuela, t: tick, ix };
      if (b.lado[u] === 0 && b.ag[u] >= 0) gl.da = b.ag[u];
      this.golpeBatalla(h, cv, gl, v);
    }
    // Parte 7: si cae su jefe, se dice con su nombre y a los suyos se les va el ánimo (como el asedio que se rompe al
    // caer quien lo lleva).
    const jU = b.jU;
    if (h.jf && !h.jf.cae && jU !== undefined && b.st[jU] === Est.Caido) {
      h.jf.cae = 1;
      sim.say(JEFES_TX.cae(h.jf.n, h.nombre));
      sim.cronica?.record({ t: tick, k: HechoTipo.Otro, i: 1, s: "defensa:jefe:cae", x: JEFES_TX.cae(h.jf.n, h.nombre) });
      const bq = asegurar(b);
      for (let q = 0; q < bq.eLado.length; q++) if (bq.eLado[q] === 1) bq.eMo[q] = Math.max(0, bq.eMo[q] - JEFES.caeAnimo);
    }
    // La puerta.
    const cer = b.plan === Plan.Puerta ? this.cerradas.find((c) => c.pos === b.puerta) : undefined;
    if (cer && r.puerta) {
      const rompe = BATALLA_DIF[this.dif].rompe;
      cer.hp = Math.max(rompe ? 0 : 1, cer.hp - r.puerta);
      const pu = this.obras.find((o) => o.k === "puerta" && o.e === ObraDefEstado.Hecha && o.pos === cer.pos);
      if (pu) pu.hp = cer.hp;
      if (cer.hp <= 0) {
        sim.say(DEF.puertaCede);
        if (m.tiles[cer.pos] === Tile.Rock) m.setTile(cer.pos, cer.tile as Tile);
        this.cerradas = this.cerradas.filter((x) => x !== cer);
        cv.donde = "boca";
        cv.causas.push("La puerta cedió");
        b.plan = Plan.Boca;
        const P = m.w * m.h;
        b.meta = cer.pos % P + P < m.size ? (cer.pos % P) + P : cer.pos;
        b.puerta = -1;
        this.trampasBatalla(h, cv);
      }
      this.version++;
    }
    // Parte 2: las que vuelven con los caídos que aceptaban y las que salieron por sorpresa.
    for (const e of r.repliegan) if (b.eLado[e] === 0) sim.say(BATALLA_TX.repliega(this.caboDe(b, e), this.caidosDe(b, e)));
    for (const e of r.sorpresas) if (b.eLado[e] === 0) sim.say(BATALLA_TX.sorpresa(this.caboDe(b, e)));
    // Las escuadras que se rompen.
    for (const e of r.rotas) {
      if (b.eLado[e] === 0) {
        // Se sueltan: dejan de estar reclutados y vuelven adentro a lo suyo con el camino de siempre (sin buscar un
        // camino por cada uno en este tick: el costo de un pulso no puede saltar).
        sim.say(BATALLA_TX.nuestrosHuyen);
        for (let u = 0; u < b.lado.length; u++) {
          if (b.es[u] !== e || b.st[u] !== Est.Huye) continue;
          b.st[u] = Est.Fuera;
          this.soltarUnidad(cv, u);
        }
      }
    }
    // Entran los que esperaban en el campamento.
    let activos = 0;
    for (let u = 0; u < b.lado.length; u++) if (b.lado[u] === 1 && (b.st[u] === Est.Pelea || b.st[u] === Est.Huye)) activos++;
    if (b.reserva > 0 && activos < BATALLA.maxLado) {
      const libres = sim.freeSpotsNear(m.xOf(h.camp), m.yOf(h.camp), m.zOf(h.camp), Math.min(b.reserva, BATALLA.maxLado - activos));
      const f = Math.max(1, Math.floor(h.grupo.fuerza / Math.max(1, h.grupo.n)));
      let e = -1, enE = 0;
      for (const pos of libres) {
        if (b.reserva <= 0) break;
        if (enE >= BATALLA.escuadraMax) e = -1, enE = 0;
        const u = agregar(b, { lado: 1, pos, ag: -1, la: -1, lp: -1, fz: f, arma: ENEMIGO.arma, arm: ENEMIGO.armadura, st: Est.Pelea }, e, aguanteInicial(1, h.grupo.aguante, false, cv.mods));
        e = b.es[u];
        enE++;
        b.reserva--;
      }
    }
    cv.ag = [animoLado(b, 0), animoLado(b, 1)];
    this.version++;
    const dt = tick - b.t0;
    if (r.cede >= 0) this.terminarChoque(h, r.cede === 2 ? (cv.ag[0] < cv.ag[1] ? "nosotros" : "ellos") : r.cede === 0 ? "nosotros" : "ellos");
    else {
      // Parte 4: mientras golpean un muro la batalla no se calma (hasta su tope).
      const rompen = b.rU !== undefined && tick - b.rU < BATALLA.calmaTicks;
      if (b.plan === Plan.Puerta && dt >= BATALLA.puertaTicks && !rompen) this.terminarChoque(h, null);
      else if (dt >= BATALLA.topeTicks) this.terminarChoque(h, null);
      else if (!rompen && (b.contacto ? tick - b.ult >= BATALLA.calmaTicks : dt >= BATALLA.sinContactoTicks)) this.terminarChoque(h, null);
    }
  }

  /**
   * Cabo suelto de la parte 7: lo que sabe el cabo de cada escuadra nuestra (si él o uno de los suyos vio el ardid, si
   * se contaba en la colonia, su oficio y la orden de perseguir de su escuadra de la milicia), la decisión pura y lo
   * que se dice en la barra, en pasado y con su causa.
   */
  private cabosFingir(b: Batalla): void {
    const sim = this.sim;
    const vistos = new Set(this.fv);
    const esc = this.mil.grupos();
    const info: (CaboAnte | null)[] = b.eLado.map((l, e) => {
      if (l !== 0) return null;
      let cu = b.eCabo[e];
      if (cu < 0 || (b.st[cu] !== Est.Pelea && b.st[cu] !== Est.Llega)) {
        cu = -1;
        for (let w = 0; w < b.lado.length && cu < 0; w++) if (b.es[w] === e && (b.st[w] === Est.Pelea || b.st[w] === Est.Llega)) cu = w;
      }
      if (cu < 0) return null;
      const pc = b.lp[cu];
      let suyo = false;
      for (let w = 0; w < b.lado.length && !suyo; w++) if (w !== cu && b.es[w] === e && b.st[w] === Est.Pelea && b.lp[w] >= 0 && vistos.has(b.lp[w])) suyo = true;
      // La escuadra de la milicia: la del cabo (la batalla arma una escuadra por cada una de la milicia).
      let per = -1;
      if (esc && pc >= 0) {
        const k = esc.findIndex((g) => g.includes(pc));
        if (k >= 0) per = this.mil.ajuste(k).si;
      }
      return { vio: pc >= 0 && vistos.has(pc), suyo, oyo: this.fc > 0, oficio: pc >= 0 ? (sim.people?.skillLevel(pc, SKILL_COMBATE) ?? 0) : 0, per };
    });
    for (const r of cabosAnteFingir(b, info, sim.seed)) {
      const c = this.caboDe(b, r.e);
      const causa = CABOS_FINGE_TX.causa[r.c](c);
      sim.say(r.d === DecCabo.Frena ? CABOS_FINGE_TX.frena(causa) : CABOS_FINGE_TX.cuidado(c, causa));
    }
    this.version++;
  }

  /** Nombre (de pila) del cabo de la escuadra `e` (o del primero en pie). */
  private caboDe(b: Batalla, e: number): string {
    let u = b.eCabo[e];
    if (u < 0 || (b.st[u] !== Est.Pelea && b.st[u] !== Est.Llega)) for (let w = 0; w < b.lado.length; w++) if (b.es[w] === e && (b.st[w] === Est.Pelea || b.st[w] === Est.Llega)) {
      u = w;
      break;
    }
    return this.nombreUnidad(b, u < 0 ? b.eCabo[e] : u);
  }

  private nombreUnidad(b: Batalla, u: number): string {
    if (u < 0 || b.lp[u] < 0) return "uno de los nuestros";
    return this.nombreDe(b.lp[u]).split(" ")[0];
  }

  private caidosDe(b: Batalla, e: number): number {
    let n = 0;
    for (let u = 0; u < b.lado.length; u++) if (b.es[u] === e && b.st[u] === Est.Caido) n++;
    return n;
  }

  /**
   * La guerra, parte 2: una orden del jugador a la batalla (orden `{type:"batalla"}`). Devuelve null si se cumple o la
   * razón; la razón va a la barra (sin castigo). `pasa`/`suelta`/… dejan lo que haría el cabo en manos del jugador.
   */
  ordenBatalla(o: OrdenBatalla): string | null {
    const b = this.choqueVivo?.bat;
    if (!b) return BATALLA_TX.noBatalla;
    // La guerra, parte 8: antes de la radio la orden tarda un poco en llegar (voz, cuerno). Se prueba ya en una copia
    // (lo que no se puede se dice enseguida) y se aplica de verdad al llegar.
    const tarda = retrasoOrden(b);
    if (tarda > 0) {
      const r0 = ordenar(structuredClone(b), this.sim.map, o);
      if (r0) {
        this.sim.say(r0);
        return r0;
      }
      (b.oq ??= []).push({ t: this.sim.tick + tarda, o: o as unknown as Record<string, unknown> });
      if (!b.oqD) {
        b.oqD = 1;
        this.sim.say(GUERRA_ERAS_TX.ordenTarda(b.er ? b.er[0] : 0));
      }
      this.version++;
      return null;
    }
    const r = ordenar(b, this.sim.map, o);
    if (r) this.sim.say(r);
    this.version++;
    return r;
  }

  /** Lo que la pantalla ve de nuestras escuadras (null sin batalla). Solo lee. */
  vistaBatalla(): BatallaVista | null {
    const b = this.choqueVivo?.bat;
    if (!b) return null;
    const esc = vistaEscuadras(b, this.sim.map, (u) => this.nombreUnidad(b, u));
    const out: BatallaVista = { id: b.id, plan: b.plan, esperan: esc.some((q) => q.esp && !q.rota), escuadras: esc };
    // Parte 8, la vista: la era de cada lado y lo que lleva cada uno (los de ellos, por su ranura: la de la capa).
    if (b.er) {
      out.er = [b.er[0] ?? -1, b.er[1] ?? -1];
      out.kit = kitsBatalla(b, (u) => (b.lado[u] === 0 ? b.ag[u] : -1 - (b.ix[u] & 1023)));
    }
    // Parte 3: las escuadras de ellos que los nuestros ven (no las que rodean sin que nadie las vea).
    if (b.p3) {
      out.ellos = vistaEllos(b, this.sim.map, this.vistaR());
      if (this.gritoBat && this.sim.tick - this.gritoBat[0] < 2 * HORA) out.grito = this.gritoBat[1];
    }
    return out;
  }

  private causaNuestra(a: number): string {
    if (a < 0 || a >= this.sim.agents.count) return "uno de los nuestros";
    return this.luchador(a).causa;
  }

  /** Cada hora de la batalla: el lance que cuentan la vista y el miedo (parte 8), y las armas que se gastan. */
  private horaBatalla(h: Hostil): void {
    const sim = this.sim;
    const cv = this.choqueVivo!;
    const b = cv.bat!;
    cv.lance++;
    const nos: Luchador[] = [];
    for (let u = 0; u < b.lado.length; u++) if (b.lado[u] === 0 && b.st[u] === Est.Pelea && b.ag[u] >= 0) nos.push(this.luchador(b.ag[u]));
    b.hel.fill(0);
    if (MIEDO_DIF[this.dif] && b.plan !== Plan.Puerta && b.contacto && nos.length) {
      const antes = new Set(cv.nos);
      this.miedo(h, cv, nos);
      const hel = new Set(cv.helados ?? []);
      const sigue = new Set(cv.nos);
      for (let u = 0; u < b.lado.length; u++) {
        if (b.lado[u] !== 0 || b.ag[u] < 0) continue;
        if (hel.has(b.ag[u])) b.hel[u] = 1;
        if (antes.has(b.ag[u]) && !sigue.has(b.ag[u])) {
          b.st[u] = Est.Fuera;
          this.soltarUnidad(cv, u);
        }
      }
    }
    const arm = armasOf(sim);
    if (arm && b.contacto) for (const l of nos) arm.gastar(l.agente, 1);
  }

  /** Al terminar: los que la batalla reclutó vuelven a lo suyo. */
  private cerrarBatalla(cv: ChoqueVivo): void {
    if (cv.bat) this.guardarMuros(cv.bat);
    // Parte 7: cómo les salió fingir que huían (1 salieron tras ellos, 2 nadie, 3 se volvió huida), para lo que se lee y lo que aprende el jefe.
    const fg = cv.bat?.fg;
    const h = fg && fg.h >= 1 ? this.hostiles.find((x) => x.id === cv.h) : undefined;
    if (h?.jf && fg) {
      // Cabo suelto de la parte 7: nadie salió porque algún cabo nuestro frenó (el jefe lo anota con más fuerza).
      h.jf.fi = fg.h === 2 ? 3 : fg.s > 0 ? 1 : cv.bat?.fgC?.some((x) => x === DecCabo.Frena) ? 4 : 2;
      if (fg.s > 0) h.jf.s = fg.s;
    }
    // Cabo suelto de la parte 7: los nuestros que vieron el ardid (empezaron a retroceder delante de ellos) lo recuerdan.
    if (cv.bat && fg && fg.h >= 0) this.vieronFingir(cv.bat, h ?? this.hostiles.find((x) => x.id === cv.h));
    const ex = this.st.extra;
    for (const a of cv.dr ?? []) if (a < this.sim.agents.count) {
      ex.drafted[a] = 0;
      if (this.sim.agents.activity[a] !== Activity.Dead) ex.clearPath(a);
    }
    cv.dr = [];
  }

  /** Cabo suelto de la parte 7: los que estaban en la batalla cuando fingieron huir (y siguen vivos) lo recuerdan. */
  private vieronFingir(b: Batalla, h: Hostil | undefined): void {
    const sim = this.sim;
    let n = 0;
    for (let u = 0; u < b.lado.length; u++) {
      const p = b.lp[u];
      if (b.lado[u] !== 0 || p < 0 || b.st[u] === Est.Llega) continue;
      const a = b.ag[u];
      if (a >= 0 && (a >= sim.agents.count || sim.agents.activity[a] === Activity.Dead)) continue;
      const i = this.fv.indexOf(p);
      if (i >= 0) this.fv.splice(i, 1);
      this.fv.push(p);
      n++;
    }
    if (this.fv.length > CABOS_FINGE.testigos) this.fv.splice(0, this.fv.length - CABOS_FINGE.testigos);
    if (!n) return;
    this.fc++;
    const tx = CABOS_FINGE_TX.visto(h?.nombre ?? "Los de afuera", n);
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "defensa:finge:visto", x: tx });
  }

  /** Las trampas que saltan en este lance (la primera vez de cada una en el choque). */
  private trampas(h: Hostil, cv: ChoqueVivo, puerta: number): TrampaEnFrente[] {
    const out: TrampaEnFrente[] = [];
    const key = claveBando(h.bando);
    for (const o of this.obras) {
      if (o.e !== ObraDefEstado.Hecha || cv.saltaron.includes(o.id)) continue;
      const ok = o.k === "zanja" ? cv.lance === 1 : (o.k === "humo" || o.k === "techo") && cv.donde !== "campo" && puerta === 0;
      if (!ok) continue;
      const fuerza = o.k === "zanja" ? this.D.zanja : o.k === "humo" ? this.D.humo : this.D.techo;
      out.push({ id: o.id, tipo: o.k, fuerza, recordada: this.vistas.includes(`${key}:${o.k}`), causa: OBRA_DEF[o.k].nombre });
    }
    return out;
  }

  private lanceAhora(h: Hostil): void {
    const sim = this.sim;
    const cv = this.choqueVivo!;
    cv.lance++;
    const ag = sim.agents;
    const caidos = new Set(cv.caidos);
    let nos: Luchador[] = [];
    for (const a of cv.nos) if (a < ag.count && ag.activity[a] === Activity.Dead) caidos.add(a);
    for (const a of cv.nos) if (!caidos.has(a)) nos.push(this.luchador(a));
    // Peleas, parte 8: el miedo del lance (Calmo no entra: `MIEDO_DIF` no tiene entrada y nada cambia). Contra la puerta
    // en pie no hay cuerpo a cuerpo: golpean la madera, no a la gente.
    if (MIEDO_DIF[this.dif] && cv.donde !== "puerta") nos = this.miedo(h, cv, nos);
    const cer = cv.donde === "puerta" ? this.cerradas.find((c) => c.pos === cv.boca) : undefined;
    const puerta = cer ? cer.hp : 0;
    const trampas = this.trampas(h, cv, puerta);
    const lugar: Lugar = this.lugarBoca(cv.donde === "campo" ? -1 : cv.boca, puerta, cv.donde === "campo" ? 0 : 1, false);
    lugar.trampas = trampas;
    const mods = cv.lance === 1 ? cv.mods : cv.mods.filter((m) => !m.causa.includes("con honda")).map((m) => ({ ...m, golpes: [], aguante: 0, puerta: 0 }));
    const r = lance(sim.stream(FLUJO_CHOQUE), nos, h.grupo, lugar, mods, { lance: cv.lance, defiende: 0, dificultad: this.dif, puerta });
    if (cv.lance === 1) cv.causas.push(...r.causas);
    for (const t of trampas) this.saltar(h, cv, t);
    // La puerta.
    if (cer) {
      cer.hp = r.puerta;
      const pu = this.obras.find((o) => o.k === "puerta" && o.e === ObraDefEstado.Hecha && o.pos === cer.pos);
      if (pu) pu.hp = r.puerta;
      if (r.puerta <= 0) {
        sim.say(DEF.puertaCede);
        const m = sim.map;
        if (m.tiles[cer.pos] === Tile.Rock) m.setTile(cer.pos, cer.tile as Tile);
        this.cerradas = this.cerradas.filter((c) => c !== cer);
        cv.donde = "boca";
        cv.causas.push("La puerta cedió");
      }
    }
    // Las armas se gastan (9c): una pasada por lance para quien pelea.
    const arm = armasOf(sim);
    if (arm) for (const l of nos) if (l.agente >= 0) arm.gastar(l.agente, 1);
    // Los golpes.
    for (const gl of r.golpes) {
      cv.golpes.push(gl);
      if (gl.bando === 0) {
        if (gl.a >= 0 && gl.grado !== "leve") caidos.add(gl.a);
        if (gl.persona >= 0) this.herir(gl);
      } else if (gl.grado !== "leve") h.bajas++;
    }
    cv.caidos = [...caidos];
    // Los caídos enemigos salen del frente (el grupo pierde cabezas).
    let bajasLance = 0;
    for (const gl of r.golpes) if (gl.bando === 1 && gl.grado !== "leve") bajasLance++;
    if (bajasLance) {
      const n = Math.max(0, h.grupo.n - bajasLance);
      h.grupo = { ...h.grupo, fuerza: h.grupo.n > 0 ? Math.floor((h.grupo.fuerza * n) / h.grupo.n) : 0, n };
    }
    cv.ag = [aguante(cv.ag[0], r.golpes, 0, Math.max(1, nos.length)), aguante(cv.ag[1], r.golpes, 1, Math.max(1, h.grupo.n + bajasLance))];
    const caeA = cede(cv.ag[0]) || nos.length - [...caidos].filter((a) => cv.nos.includes(a)).length <= 0;
    const caeB = cede(cv.ag[1]) || h.grupo.n <= 0;
    const conPuerta = this.cerradas.some((c) => c.pos === cv.boca);
    if (cv.lance >= LANCES.min && (caeA || caeB)) this.terminarChoque(h, caeA && caeB ? (cv.ag[0] < cv.ag[1] ? "nosotros" : "ellos") : caeA ? "nosotros" : "ellos");
    else if (cv.lance >= cv.max || (conPuerta && cv.lance >= LANCES.min && r.golpes.length === 0)) this.terminarChoque(h, null);
  }

  /**
   * Peleas, parte 8 ("Miedo de verdad"): quién se hiela y quién huye en este lance (`miedo.ts`, puro, con un azar propio
   * sembrado por la partida, el choque y el lance: no gasta del flujo "choque"). El helado sigue en el frente sin pegar
   * ni esquivar (fuerza 0, armadura 0); quien huye sale del choque, corre hacia el fuego de la colonia, se esconde unas
   * horas, baja el aguante de los suyos y a veces lo alcanzan por la espalda (`alcanzaPct`). Todo se dice en la barra en pasado y con su causa; las huidas, en la crónica.
   */
  private miedo(h: Hostil, cv: ChoqueVivo, nos: Luchador[]): Luchador[] {
    const sim = this.sim;
    const cfg = MIEDO_DIF[this.dif]!;
    const ant = cv.lance - 1;
    const cayeron: number[] = [];
    const heridos = new Set<number>();
    for (const g of cv.golpes) {
      if (g.bando !== 0 || g.persona < 0) continue;
      if (g.lance === ant && g.grado !== "leve") cayeron.push(g.persona);
      heridos.add(g.persona);
    }
    const huyeron: number[] = [];
    for (const [a, l] of cv.huyen ?? []) if (l === ant && a < sim.agents.count) huyeron.push(sim.agents.nameId[a]);
    const pe = sim.people as unknown as { relationKind?: (a: number, b: number) => number } | null;
    // Madre y padre de cada persona (1 + id; 0 = nadie): padre, madre o hijo se sabe en O(1). `lineage` recorre a todos
    // para los hijos y pedirlo por cada par costaba 25 ms por lance con 500 personas.
    const par = sim.people as unknown as { mother?: Int32Array | Uint32Array | Uint16Array; father?: Int32Array | Uint32Array | Uint16Array } | null;
    const pm = par?.mother, pf = par?.father;
    // El sexo directo de la columna (0 = mujer): `card()` arma la ficha entera, hijos y nietos incluidos.
    const sexo = (sim.people as unknown as { sex?: Uint8Array } | null)?.sex;
    const esMujer = (p: number) => (sexo ? sexo[p] === 0 : sim.people?.card(p).sex === "mujer");
    const rng = new Rng(sim.seed, `miedo:${cv.h}:${cv.lance}`);
    const r = decidirMiedo(
      {
        cfg, nos, cayeron, huyeron, heridos,
        valentia: (p) => valentia(sim, p),
        nombre: (p) => this.nombreDe(p).split(" ")[0],
        mujer: esMujer,
        cercanos: (p, q) => {
          const k = pe?.relationKind?.(p, q) ?? -1;
          if (k >= 1 && k <= 3) return true; // familia, pareja, amistad
          return !!pm && !!pf && (pm[p] === q + 1 || pf[p] === q + 1 || pm[q] === p + 1 || pf[q] === p + 1);
        },
        bestia: h.bestia ? h.nombre : null,
        ruge: h.bestia && cv.lance === (cv.bat ? 2 : 1), // con la batalla, el primer miedo es en el lance 2
        aguante: cv.ag[0],
      },
      rng,
    );
    cv.helados = r.helados.length ? r.helados : undefined;
    const ev = this.ev();
    for (const t of r.textos) {
      sim.say(t.t);
      // Importancia 1: la crónica lo cuenta, pero huir no da renombre (`Comercio.fama` cuenta los de 2 o más).
      if (t.k === "huyo") sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, s: "defensa:miedo:huyo", a: t.p, x: t.t });
      if (ev && t.k !== "sostuvo") addMoodThought(ev, t.p, t.k === "huyo" ? MIEDO_TX.animoHuyo : MIEDO_TX.animoHelado, t.k === "huyo" ? MIEDO.animoHuyo : MIEDO.animoHelado, (t.k === "huyo" ? 3 : 1) * DAY);
    }
    if (r.huyen.length) {
      const fuera = new Set(r.huyen);
      cv.nos = cv.nos.filter((a) => !fuera.has(a));
      (cv.huyen ??= []).push(...r.huyen.map((a): [number, number] => [a, cv.lance]));
      cv.ag[0] = Math.max(0, cv.ag[0] - cfg.aguanteHuida * r.huyen.length);
      // Corren hacia el fuego de la colonia (o se quedan donde están si no hay adónde) y se esconden unas horas.
      const m = sim.map;
      const an = obrasOf(sim)?.ancla().pos ?? -1;
      const spots = an >= 0 && an < m.size ? sim.freeSpotsNear(m.xOf(an), m.yOf(an), m.zOf(an), Math.min(12, r.huyen.length + 4)) : [];
      r.huyen.forEach((a, k) => {
        if (a < 0 || a >= sim.agents.count) return;
        if (spots.length && cv.bat) {
          // La guerra, parte 1: corre de verdad, no salta (camino de siempre; la batalla lo suelta en horaBatalla).
          const cam = pathfinderOf(sim)?.path(sim.agents.pos[a], spots[k % spots.length], 20000);
          if (cam && cam.length) {
            this.st.extra.setPath(a, cam, spots[k % spots.length]);
            sim.agents.activity[a] = Activity.Walking;
          }
        } else if (spots.length) ev?.hooks.relocate(a, spots[k % spots.length]);
        const p = sim.agents.nameId[a];
        if (p >= 0) ev?.st.rests.set(p, { u: sim.tick + MIEDO.horasEscondido * HORA, m: MIEDO_TX.escondido });
        // Lo alcanzan por la espalda: un golpe de los de enfrente sin armadura que valga, con las reglas de la herida de
        // la dificultad (en Clásico, la de muerte deja su plazo; en Desquiciado puede matar en el acto).
        if (p < 0 || h.grupo.n <= 0 || rng.int(100) >= cfg.alcanzaPct) return;
        const he = herida(rng, gradoDe(rng, ENEMIGO.arma, 0), this.dif);
        const gl: Golpe = { lance: cv.lance, bando: 0, a, persona: p, grado: he.grado, de: MIEDO_TX.deEspalda(h.grupo.causa ?? h.nombre), avisoHoras: he.avisoHoras, enElActo: he.enElActo, secuela: he.secuela };
        sim.say(MIEDO_TX.espalda(this.nombreDe(p).split(" ")[0], esMujer(p)));
        cv.golpes.push(gl);
        this.herir(gl);
      });
    }
    if (!r.huyen.length && !r.helados.length) return nos;
    const hel = new Set(r.helados), huy = new Set(r.huyen);
    this.version++;
    return nos.filter((l) => !huy.has(l.agente)).map((l) => (hel.has(l.agente) ? { ...l, armadura: 0, helado: true } : l));
  }

  private luchador(a: number): Luchador {
    const sim = this.sim;
    const g = ganchosDe(sim);
    const p = sim.agents.nameId[a];
    const combate = sim.people?.skillLevel(p, SKILL_COMBATE) ?? 0;
    let ar = armasDe(g, a);
    if (this.armar && ar.arma === 0) ar = { arma: 3, armadura: ar.armadura, causa: "un palo aguzado" };
    return { agente: a, persona: p, combate, arma: ar.arma, armadura: ar.armadura, animo: sim.people?.mood(p) ?? 0, causa: `Combate ${combate}${ar.arma ? ` y ${ar.causa}` : ""}` };
  }

  private saltar(h: Hostil, cv: ChoqueVivo, t: TrampaEnFrente): void {
    const sim = this.sim;
    cv.saltaron.push(t.id);
    const key = `${claveBando(h.bando)}:${t.tipo}`;
    if (h.ts && !this.vistas.includes(key) && !h.ts.includes(t.tipo)) h.ts.push(t.tipo); // no lo sabían
    if (!this.vistas.includes(key)) this.vistas.push(key);
    sim.say(t.tipo === "techo" ? DEF.techoCae(Math.min(h.grupo.n, 7)) : DEF.trampa(t.causa));
    if (t.tipo === "techo") {
      // El techo se viene abajo: la galería se pierde (hay que volver a cavar).
      const o = this.obras.find((x) => x.id === t.id);
      if (o) {
        if (sim.map.walkable(o.pos)) sim.map.setTile(o.pos, Tile.Rock);
        this.obras = this.obras.filter((x) => x !== o);
      }
    }
    this.version++;
  }

  /** Un golpe a uno de los nuestros (regla 10). */
  private herir(gl: Golpe): void {
    const sim = this.sim;
    const ev = this.ev();
    if (!ev) return;
    const p = gl.persona;
    const a = gl.a;
    // La rodela de la 9c para uno de cada tres golpes de muerte: queda grave y la rodela toma nombre (`salvo`).
    const arm = armasOf(sim);
    if (gl.grado === "muerte" && a >= 0 && arm?.detalle(a).escudo && sim.stream(FLUJO_CHOQUE).int(3) === 0) {
      arm.salvo(a);
      gl = { ...gl, grado: "grave", avisoHoras: 0, enElActo: false };
    }
    if (gl.grado === "leve") injure(ev, p, false, gl.de, claseDeOrigen(gl.de) ?? "golpe");
    else if (gl.grado === "grave") {
      injure(ev, p, true, `Lo hirió ${gl.de} en el choque.`, claseDeOrigen(gl.de) ?? "golpe");
      const sexo = (sim.people as unknown as { sex?: Uint8Array } | null)?.sex;
      sim.say(DEF.graveFiebre(this.nombreDe(p), gl.de, sexo ? sexo[p] === 0 : sim.people?.card(p).sex === "mujer"));
      if (gl.secuela) this.secuela(p);
    } else {
      if (this.muertes.some((x) => x.p === p)) return;
      // Desquiciado (`muerteEnLance`): el golpe en el acto mata en el lance si la enfermería lo decide; la carta de la
      // postura ya lo dijo. La causa se lee en la crónica y en la lápida (`porque`).
      if (gl.enElActo && dificultadDe(this.dif).muerteEnLance && a >= 0) {
        const d = this.enfermeria().desenlace(p, `Lo hirió ${gl.de} en el choque.`, 0, undefined, undefined, true);
        if (d.muere && !ev.safetyNet && ev.dureza.eventosMatan) {
          this.muertos++;
          muerePorHerida(ev, a, p, d.porque || DEF.muerteWhy(gl.de, d.causa));
          return;
        }
      }
      // "En el acto" en las demás también deja su plazo: nadie muere sin aviso hasta que la enfermería decida (E3).
      const horas = Math.max(HORAS_HERIDA_MUERTE.min, gl.avisoHoras);
      heridaDeMuerte(ev, p, `Lo hirió ${gl.de} en el choque.`);
      const ay = ayudaHerida(ev, p);
      const ayuda = `${ay.hoguera ? "Hay una hoguera encendida" : "No hay hoguera encendida"} y ${ay.curandero >= 0 ? `${this.nombreDe(ay.curandero).split(" ")[0]} sabe curar` : "nadie sabe curar"}.`;
      const card = sim.addCard({
        title: DEF.muerteTitulo(this.nombreDe(p).split(" ")[0]),
        text: DEF.muerteTexto(this.nombreDe(p), gl.de, horas, ayuda),
        options: [],
        personId: p,
        gravity: "mala",
        source: "herida:muerte", // de vida o muerte: pausa en "Solo lo importante" (autopause.ts, DANGER_SOURCES)
        cause: DEF.muerteCausa(gl.de),
      });
      this.muertes.push({ p, a, t0: sim.tick, t: sim.tick + horas * HORA, de: gl.de, card });
      // E3: desde aquí va primero en el triage de la enfermería (tramo "muerte").
      this.enfermeria().deMuerte?.(p, gl.de, sim.tick + horas * HORA);
      // La familia va a su lado (pensamiento de los suyos).
      const lin = sim.people?.lineage?.(p);
      if (lin) for (const q of [lin.mother, lin.father, ...lin.children]) if (q >= 0) addMoodThought(ev, q, `${this.nombreDe(p).split(" ")[0]} está malherido`, -12, 2 * DAY);
    }
  }

  private secuela(p: number): void {
    if (this.secuelas.some((s) => s.p === p)) return;
    const propuesta = SECUELAS[this.sim.stream(FLUJO_CHOQUE).int(SECUELAS.length)];
    // La 9b propone; la enfermería (si está) decide cuál queda (`secuelaDe`).
    const k = this.enfermeria().secuelaDe(p, propuesta);
    if ((SECUELAS as readonly string[]).includes(k)) this.ponerSecuela(p, k as SecuelaTipo);
  }

  private ponerSecuela(p: number, k: SecuelaTipo): void {
    this.secuelas.push({ p, k });
    const ev = this.ev();
    if (ev) addMoodThought(ev, p, SECUELA[k].pensamiento, -6, 60 * DAY);
    this.sim.say(DEF.secuela(this.nombreDe(p), SECUELA[k].nombre));
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, a: p, s: `defensa:secuela:${k}`, x: DEF.secuela(this.nombreDe(p), SECUELA[k].nombre) });
    this.version++;
  }

  /** La secuela de una persona (para la ficha, el oficio y la vista 3D). */
  secuelaDe(p: number): SecuelaTipo | null {
    return this.secuelas.find((s) => s.p === p)?.k ?? null;
  }

  /** Vencen los plazos de las heridas de muerte: con lo que ayuda, vive o muere. */
  /** La enfermería (contrato EZ0, `st.enfermeria`): decide el desenlace. Por defecto `ENFERMERIA_NULA`: nadie muere. */
  private enfermeria(): EnfermeriaHook {
    return this.st.enfermeria;
  }

  /**
   * Vencen los plazos de las heridas de muerte. El desenlace NO lo decide la defensa: se lo pide a la enfermería
   * (`st.enfermeria.desenlace`, diseño "Enfermería y zonas", tramo E3). Mientras no esté, nadie muere por la herida
   * de muerte, en ninguna dificultad (David, 2026-12-23): el herido queda grave y se salva.
   */
  private vencerMuertes(): void {
    const sim = this.sim;
    const ev = this.ev();
    const quedan: Muerte[] = [];
    for (const x of this.muertes) {
      if (sim.tick < x.t) {
        quedan.push(x);
        continue;
      }
      const a = this.agenteDe(x.p);
      if (!ev || a < 0 || sim.agents.activity[a] === Activity.Dead) continue;
      sim.cards = sim.cards.filter((c) => c.id !== x.card);
      const horas = Math.round((sim.tick - x.t0) / HORA);
      const d = this.enfermeria().desenlace(x.p, x.de, horas);
      if (!d.muere || ev.safetyNet || !ev.dureza.eventosMatan) {
        salvadoDeMuerte(ev, x.p);
        sim.say(DEF.salvado(this.nombreDe(x.p)));
        if (d.secuela && !this.secuelas.some((q) => q.p === x.p) && (SECUELAS as readonly string[]).includes(d.secuela)) this.ponerSecuela(x.p, d.secuela as SecuelaTipo);
        continue;
      }
      this.muertos++;
      muerePorHerida(ev, a, x.p, d.porque || DEF.muerteWhy(x.de, d.causa));
    }
    this.muertes = quedan;
  }

  private terminarChoque(h: Hostil, quien: "nosotros" | "ellos" | null): void {
    const sim = this.sim;
    const cv = this.choqueVivo!;
    this.choqueVivo = null;
    if (cv.bat) this.cerrarBatalla(cv);
    this.aprenderChoque(h, cv);
    const ev = this.ev();
    for (const a of cv.nos) {
      const p = a < sim.agents.count ? sim.agents.nameId[a] : -1;
      if (p >= 0 && ev?.st.rests.get(p)?.m === DEF.enFrente) ev.st.rests.delete(p);
    }
    const botin = { bienes: {} as Record<string, number>, cautivos: [] as number[] };
    let heridos = 0,
      muertos = 0;
    for (const g of cv.golpes) if (g.bando === 0) g.grado === "muerte" ? muertos++ : heridos++; // "muertos": caídos con herida de muerte
    let gano: string = DEF.parejo;
    if (quien === "ellos") {
      gano = DEF.ganamos(h.nombre, h.bando.k === "bestia");
      this.victoria = sim.tick;
      // Dejan lo que cargaban.
      sim.stock.food += h.llevan.comida;
      sim.stock.stone += h.llevan.piedra;
      sim.stock.ore += h.llevan.mineral;
      if (h.llevan.comida) botin.bienes.comida = h.llevan.comida;
      if (h.llevan.piedra) botin.bienes.piedra = h.llevan.piedra;
      h.llevan = { comida: 0, piedra: 0, mineral: 0 };
      const n = Math.min(h.bajas, 12);
      if (n > 0 && !h.bestia && !this.caidos) {
        this.caidos = { card: -1, h: h.id, n, bando: h.bando, nombre: h.nombre };
        this.caidos.card = sim.addCard({ title: DEF.caidosTitulo(n), text: DEF.caidosTexto(n, h.nombre), options: [DEF.curar, DEF.quedarse, DEF.dejar], gravity: "neutra", cause: DEF.caidosCausa, source: "defensa:caidos", auto: 0 });
      }
      this.irse(h, DEF.cedieron);
    } else if (quien === "nosotros") {
      gano = DEF.perdimos;
      if (cv.donde === "campo") {
        sim.say(DEF.perdimos);
        if (this.bocas().length) this.cerrarBocas();
        h.fase = FaseHostil.Asedian;
        h.tFase = sim.tick;
        h.postura = "cerrar";
      } else {
        // Entraron: se llevan lo que pueden y se van (nadie extermina a nadie).
        const pct = exteriorOf(sim)?.dif.tomaPct ?? 33;
        const piedra = idiv(Math.floor(sim.stock.stone) * pct, 100),
          mineral = idiv(Math.floor(sim.stock.ore) * pct, 100),
          comida = idiv(Math.floor(sim.stock.food) * pct, 200);
        sim.stock.stone -= piedra;
        sim.stock.ore -= mineral;
        sim.stock.food -= comida;
        sim.say(DEF.saqueo(h.nombre, comida, piedra, h.bando.k === "bestia"));
        // Salas equipadas, parte 4 (Desquiciado): la gente que entra se lleva además la mejor pieza de las salas.
        if (h.bando.k !== "bestia") salasOf(sim)?.robo(h.nombre);
        if (h.jf) h.jf.gano = 1; // parte 7: entraron y se llevaron lo que pudieron
        this.irse(h, DEF.saqueo(h.nombre, comida, piedra, h.bando.k === "bestia"));
      }
    } else if (cv.donde === "campo") {
      if (this.bocas().length) this.cerrarBocas();
      h.fase = FaseHostil.Asedian;
      h.tFase = sim.tick;
      h.postura = "cerrar";
    } else {
      h.fase = FaseHostil.Asedian;
      h.tFase = sim.tick;
    }
    const donde = cv.donde === "campo" ? DEF.enElCampo : DEF.enLaBoca;
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, s: `defensa:choque:${quien ?? "parejo"}`, x: DEF.cronicaChoque(h.nombre, donde, gano, heridos, muertos) });
    const res: ChoqueResultado = { golpes: cv.golpes, cede: quien, lances: cv.lance, botin, aguante: cv.ag, puerta: this.cerradas.find((c) => c.pos === cv.boca)?.hp ?? 0, causas: cv.causas };
    // 9a: el choque cuenta en el peso de la guerra (y en sus ganas).
    if (h.guerra >= 0) guerraOf(sim)?.registrarChoque(res, h.guerra);
    this.ultimoChoque = { donde: cv.donde, pos: cv.donde === "campo" ? h.frente : cv.boca };
    for (const f of this.alChoque) f(res, h);
    this.version++;
  }

  private responderCaidos(option: number): void {
    const c = this.caidos!;
    this.caidos = null;
    const sim = this.sim;
    if (option === 0) {
      if (c.bando.k === "clan") worldOf(sim)?.relate(c.bando.clan, 4);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "defensa:caidos:curados", x: `Curamos a ${c.n} de ${c.nombre} y los devolvimos.` });
    } else if (option === 1) {
      const cultura = c.bando.k === "clan" ? c.bando.clan + 1 : 0;
      for (let k = 0; k < c.n; k++) {
        const id = this.sig++;
        const nombre = sim.lengua?.name(cultura, "persona", (sim.seed ^ (id * 2654435761)) >>> 0).word ?? `Cautivo ${id}`;
        this.cautivos.push({ id, bando: c.bando, nombre, desde: sim.tick });
      }
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "defensa:cautivos", x: `${c.n} de ${c.nombre} quedan con nosotros, vigilados, hasta la paz.` });
    }
    this.version++;
  }

  /** Asalto a cabos: los cautivos que trae la marcha que asaltó su ciudad (ver `DefensaHook.cautivos`). */
  recibirCautivos(bando: BandoId, n: number, nombreBando: string): number {
    const sim = this.sim;
    const k = Math.max(0, Math.min(12, n | 0));
    if (!k) return 0;
    this.activar();
    const cultura = bando.k === "clan" ? bando.clan + 1 : 0;
    for (let i = 0; i < k; i++) {
      const id = this.sig++;
      const nombre = sim.lengua?.name(cultura, "persona", (sim.seed ^ (id * 2654435761)) >>> 0).word ?? `Cautivo ${id}`;
      this.cautivos.push({ id, bando, nombre, desde: sim.tick, as: 1 });
    }
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "defensa:cautivos", x: `${k} de ${nombreBando} quedan con nosotros, vigilados, hasta la paz.` });
    this.version++;
    return k;
  }

  /** Los cautivos de un bando vuelven con la paz (lo llama 9a al firmar los términos). Devuelve cuántos. */
  liberarCautivos(bando: BandoId): number {
    const k = claveBando(bando);
    const van = this.cautivos.filter((c) => claveBando(c.bando) === k);
    if (!van.length) return 0;
    this.cautivos = this.cautivos.filter((c) => claveBando(c.bando) !== k);
    // Asalto a cabos: los que vinieron del asalto a su ciudad vuelven a su gente (el asalto se los quitó).
    const delAsalto = van.filter((c) => c.as).length;
    if (delAsalto && bando.k === "clan") worldOf(this.sim)?.darGente(bando.clan, [0, delAsalto, 0]);
    const nombre = this.hostiles.find((h) => claveBando(h.bando) === k)?.nombre ?? "su clan";
    this.sim.say(DEF.cautivosVuelven(van.length, nombre));
    this.sim.cronica?.record({ t: this.sim.tick, k: HechoTipo.Otro, i: 2, s: "defensa:cautivos:vuelven", x: DEF.cautivosVuelven(van.length, nombre) });
    this.version++;
    return van.length;
  }

  // ------------------------------------------------------------------ lo que ven los demás

  /** Nuestra fuerza VISTA (regla 1: resta a las ganas de guerra de 9a), cada parte con su frase. */
  fuerzaVista(): CausaVista[] {
    const out: CausaVista[] = [];
    if (this.guardia.length) out.push({ frase: `Una guardia de ${this.guardia.length}`, p: Math.min(15, this.guardia.length * 3) });
    if (this.obras.some((o) => o.k === "puerta" && o.e === ObraDefEstado.Hecha)) out.push({ frase: "La puerta de la boca", p: 8 });
    const muros = this.obras.filter((o) => o.k === "muro" && o.e === ObraDefEstado.Hecha).length;
    if (muros) out.push({ frase: "Las bocas tapadas con muro", p: Math.min(6, muros * 3) });
    if (this.armar) out.push({ frase: "Cada adulto lleva un arma", p: 6 });
    if (this.victoria >= 0 && this.sim.tick - this.victoria < VICTORIA_VALE) out.push({ frase: "Les ganamos un choque hace poco", p: 12 });
    return out;
  }

  /** La parte de `GuerraView` que llena 9b (la postura pedida y la guardia). */
  vistaGuerra(): Pick<GuerraView, "postura" | "guardia"> {
    const h = this.hostiles.find((x) => x.card >= 0);
    let postura: GuerraView["postura"] = null;
    if (h) {
      const e = this.espera(h);
      postura = { guerra: h.guerra, quienes: h.nombre, cuantos: h.grupo.n, espera: { cerrar: e.cerrar, salir: e.salir, tratar: e.tratar } };
    }
    const pct = this.costoPct();
    return { postura, guardia: { nivel: this.nivel, n: this.guardia.length, armarATodos: this.armar, costo: `${GUARDIA_NOMBRE[this.nivel]}: ${DEF.guardiaCosto(pct)}` } };
  }

  /** Lo que muestra el panel 🛡 Defensa (SlowInfo.defensa). Solo lee. */
  slow(): DefensaSlow {
    const sim = this.sim;
    const ad = adultos(sim).length;
    const FASE = ["vienen", "acampan", "asedian", "chocan", "se van", "se fueron"];
    return {
      nivel: NIVELES_GUARDIA.indexOf(this.nivel),
      niveles: NIVELES_GUARDIA.map((n) => ({ nombre: GUARDIA_NOMBRE[n], n: this.cuantos(ad, n) })),
      guardia: this.guardia.map((p) => ({ p, nombre: this.nombreDe(p), combate: sim.people?.skillLevel(p, SKILL_COMBATE) ?? 0, secuela: this.secuelaDe(p) ? SECUELA[this.secuelaDe(p)!].nombre : "" })),
      costo: DEF.guardiaCosto(this.costoPct()),
      practica: this.practica(),
      armar: this.armar,
      amenaza: this.amenaza(),
      obras: this.obras.filter((o) => TIPO_CAPA[o.k] || o.k === "muro").map((o) => ({ pos: o.pos, nombre: OBRA_DEF[o.k].nombre, icono: OBRA_DEF[o.k].icono, estado: ["por hacer", "en obra", "hecha", "propuesta"][o.e], causa: o.causa })),
      hostiles: this.hostiles.filter((h) => h.fase !== FaseHostil.Fuera).map((h) => ({ nombre: h.nombre, n: h.grupo.n, fase: FASE[h.fase], postura: h.postura ? DEF[h.postura as Postura] : "", comida: Math.max(0, Math.ceil(h.comida / 24)) })),
      cautivos: this.cautivos.length,
      vega: (huertosOf(sim)?.plots(0).length ?? 0) > 0 && !(this.vega >= 0 && sim.tick - this.vega < 30 * DAY),
      techo: this.bocas().length > 0 && sim.map.d > 1,
      fuerza: this.fuerzaVista().map((c) => c.frase),
      milicia: this.guardia.length || this.armar || this.mil.activa ? this.mil.vista() : undefined,
    };
  }

  /**
   * La capa de la vista 3D (`Snapshot.defensa`), de a DEF_STRIDE: tipo, x, y, a, b, c (enemigo: a clan, b jefe,
   * c = número << 5 | fase << 1 | bestia). Objetos del nivel `z`; los
   * enemigos y el campamento en la superficie (hasta DIBUJA_MAX); la guardia, los caídos y las secuelas por agente
   * (la vista los pone sobre el colono). Solo lee.
   */
  capa(z: number): Int16Array {
    const sim = this.sim;
    const m = sim.map;
    const P = m.w * m.h;
    const v: number[] = [];
    const put = (t: number, i: number, a = 0, b = 0, c = 0) => v.push(t, m.xOf(i), m.yOf(i), a, b, c);
    for (const o of this.obras) {
      const t = TIPO_CAPA[o.k];
      if (!t || m.zOf(o.pos) !== z) continue;
      const est = o.e === ObraDefEstado.Hecha ? 2 : o.e === ObraDefEstado.Obra ? 1 : 0;
      if (o.e === ObraDefEstado.Propuesta) continue;
      if (o.k === "puerta") {
        const cer = this.cerradas.find((c) => c.pos === o.pos);
        put(t, o.pos, est, cer ? 1 : o.tranca ? 1 : 0, Math.round((100 * (o.hp ?? this.D.puerta)) / this.D.puerta));
      } else if (o.k === "zanja") put(t, o.pos, est, this.vistas.some((k) => k.endsWith(":zanja")) ? 1 : 0);
      else if (o.k === "piedra") put(t, o.pos, est, Math.min(30, this.muertos));
      else if (o.k === "vigia") put(t, o.pos, est, (sim.tick % DAY) / DAY > 0.8 || (sim.tick % DAY) / DAY < 0.2 ? 1 : 0, this.amenaza() ? 1 : 0);
      else put(t, o.pos, est);
    }
    for (const c of this.cerradas) if (z === 0 && !this.obras.some((o) => o.k === "puerta" && o.pos === c.pos)) put(DEF_PUERTA, c.pos, 3, 1, Math.round((100 * c.hp) / Math.max(1, c.max)));
    // La guerra, parte 1: en la batalla, los de ellos están donde el motor los tiene (en su nivel, con su ranura).
    const bat = this.choqueVivo?.bat;
    const hb = bat ? this.hostiles.find((x) => x.id === this.choqueVivo!.h) : undefined;
    if (bat && hb)
      for (let u = 0, primero = true; u < bat.lado.length; u++) {
        if (bat.lado[u] !== 1 || (bat.st[u] !== Est.Pelea && bat.st[u] !== Est.Huye) || m.zOf(bat.pos[u]) !== z) continue;
        put(DEF_ENEMIGO, bat.pos[u], hb.bando.k === "clan" ? hb.bando.clan & 7 : 7, primero && !hb.bestia ? 1 : 0, ((bat.ix[u] & 1023) << 5) | ((bat.st[u] === Est.Huye ? FaseHostil.Retiran : hb.fase) << 1) | (hb.bestia ? 1 : 0));
        primero = false;
      }
    if (z === 0)
      for (const h of this.hostiles) {
        if (h.fase === FaseHostil.Fuera) continue;
        const mar = this.marcha(h);
        if (h.fase !== FaseHostil.Llegan && h.fase !== FaseHostil.Retiran) {
          const camp = h.camp;
          const cul = h.bando.k === "clan" ? h.bando.clan : 7;
          if (!h.bestia) {
            for (let k = 0; k < Math.min(6, 1 + (h.grupo.n >> 3)); k++) {
              const i = camp + ((k % 3) - 1) * 3 + (Math.floor(k / 3) * 2 - 1) * 2 * m.w;
              if (i >= 0 && i < P) put(DEF_TIENDA, i, cul, k === 0 ? 1 : 0);
            }
            put(DEF_FOGATA, camp, (sim.tick % DAY) / DAY > 0.75 ? 1 : 0);
          }
        }
        const n = bat && hb === h ? 0 : Math.min(DIBUJA_MAX, h.grupo.n);
        // Parte 3: los últimos de la hueste salen a mirar (los exploradores, donde andan hoy).
        const exs = n ? this.exploradores(h) : [];
        for (let k = 0; k < n; k++) {
          const j = k - (n - exs.length);
          let i = j >= 0 && exs[j] >= 0 ? exs[j] : posEnemigo(h, mar, k, sim.tick, m.w);
          if (i < 0 || i >= P) i = h.boca % P;
          put(DEF_ENEMIGO, i, h.bando.k === "clan" ? h.bando.clan & 7 : 7, k === 0 && !h.bestia ? 1 : 0, (k << 5) | (h.fase << 1) | (h.bestia ? 1 : 0));
        }
      }
    const g = ganchosDe(sim);
    const pid2a = new Map<number, number>();
    const ag = sim.agents;
    if (this.guardia.length || this.muertes.length || this.secuelas.length)
      for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) pid2a.set(ag.nameId[a], a);
    // Con la 9c, la rodela y el casco de verdad los dibuja el colono (A_GEAR): aquí solo sin ella.
    if (!armasOf(sim)) for (const p of this.guardia) {
      const a = pid2a.get(p);
      if (a === undefined) continue;
      const c = armasDe(g, a).causa;
      const escudo = /bronce/.test(c) ? 2 : /cuero/.test(c) ? 1 : 0;
      const casco = /metal|bronce|hierro/.test(c) ? 1 : 0;
      v.push(DEF_GUARDIA, 0, 0, a, escudo, casco);
    }
    for (const x of this.muertes) {
      const a = pid2a.get(x.p);
      if (a !== undefined) v.push(DEF_CAIDO, 0, 0, a, 0, 0);
    }
    for (const s of this.secuelas) {
      const a = pid2a.get(s.p);
      if (a !== undefined) v.push(DEF_SECUELA, 0, 0, a, SECUELAS.indexOf(s.k), 0);
    }
    if (this.cautivos.length) {
      const anc = obrasOf(sim)?.ancla().pos ?? -1;
      if (anc >= 0 && m.zOf(anc) === z) this.cautivos.slice(0, 12).forEach((c, k) => put(DEF_CAUTIVO, anc + (k % 4) - 6 + (Math.floor(k / 4) - 6) * m.w, k, c.bando.k === "clan" ? c.bando.clan : 0));
    }
    return Int16Array.from(v);
  }

  // ------------------------------------------------------------------ órdenes del jugador

  orden(c: Extract<Command, { type: "defensa" }>): void {
    const sim = this.sim;
    this.activar();
    switch (c.act) {
      case "nivel":
        if (typeof c.n === "number" && NIVELES_GUARDIA[c.n]) {
          this.nivel = NIVELES_GUARDIA[c.n];
          this.elegirGuardia();
          this.version++;
        }
        break;
      case "armar":
        this.armar = !!c.on;
        if (this.armar && !armasOf(sim)) sim.say(DEF.armarSi); // con la 9c lo dice ella
        this.version++;
        break;
      case "guardia":
        if (typeof c.p !== "number") break;
        this.fuera = this.fuera.filter((p) => p !== c.p);
        this.dentro = this.dentro.filter((p) => p !== c.p);
        if (c.on) this.dentro.push(c.p);
        else this.fuera.push(c.p);
        this.elegirGuardia();
        this.version++;
        break;
      case "quitar":
      case "noaqui":
        if (typeof c.pos === "number") this.quitar(c.pos, c.act === "noaqui");
        break;
      case "techo": {
        const m = sim.map;
        // Sin casilla: la galería junto al pie de la boca principal.
        const b = this.bocaPrincipal();
        const pos = typeof c.pos === "number" ? c.pos : b >= 0 && m.d > 1 ? this.sitioCerca((b % (m.w * m.h)) + m.w * m.h, 2, 4) : -1;
        if (pos < 0 || m.zOf(pos) === 0 || sitioDefensa(sim, pos) !== null || this.obraEn(pos)) {
          sim.say(DEF.techoNo);
          break;
        }
        this.obras.push({ id: this.sig++, k: "techo", pos, e: ObraDefEstado.Fantasma, t: sim.tick, card: -1, causa: DEF.techoHecho });
        sim.say(DEF.techoHecho);
        this.version++;
        break;
      }
      case "mil":
        if (this.mil.orden(c.n, c.p, c.pos)) {
          armasOf(sim)?.repartir();
          this.version++;
        }
        break;
      case "vega":
        if ((huertosOf(sim)?.plots(0).length ?? 0) === 0) {
          sim.say(DEF.vegaNo);
          break;
        }
        this.vega = sim.tick;
        // La cosecha de arriba se pierde: la comida que daría la vega este mes no llega (se descuenta ahora).
        sim.stock.food = Math.max(0, sim.stock.food - Math.floor((huertosOf(sim)?.plots(0).length ?? 0) / 4));
        sim.say(DEF.vegaAnegada);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "defensa:vega", x: DEF.vegaAnegada });
        this.version++;
        break;
    }
  }

  // ------------------------------------------------------------------ guardado

  serialize(): ArrayBuffer {
    const d = {
      f: FORMAT, dif: this.dif, nivel: this.nivel, armar: this._armar, guardia: this._guardia, fuera: this.fuera, dentro: this.dentro, obras: this.obras,
      vistas: this.vistas, hostiles: this.hostiles, choque: this.choqueVivo, muertes: this.muertes, cautivos: this.cautivos, secuelas: this.secuelas,
      cerradas: this.cerradas, caidos: this.caidos, uso: this.uso, usoDesde: this.usoDesde, vetos: this.vetos, victoria: this.victoria, muertos: this.muertos,
      vega: this.vega, sig: this.sig, hechas: this.hechas,
    } as Record<string, unknown>;
    // Parte 4: solo si pasó algo de ella (sin esto el bloque es el de antes, con su FORMAT y su hash).
    const p4 = this.mh.length > 0 || this.rotos.length > 0 || !!this.choqueVivo?.bat?.rom || this.hostiles.some((h) => h.cv || h.nc || h.qd !== undefined);
    // Parte 7: el jefe (`Hostil.jf`) y el ardid (`Batalla.fg`) son campos opcionales, como lo que sabe la hueste de la
    // parte 3: el bloque sigue en su FORMAT (lo nuevo entre guerras va en "guerra-memoria" FORMAT 2).
    if (p4) {
      d.f = FORMAT_P4;
      d.mh = this.mh;
      d.rotos = this.rotos;
    }
    // Organizar en paz: solo con la milicia organizada (sin ella, el bloque de antes).
    const mil = this.mil.blob();
    if (mil) {
      d.f = FORMAT_MIL;
      d.mh = this.mh;
      d.rotos = this.rotos;
      d.mil = mil;
    }
    // Parte 6 (bajo tierra): solo con algo de ella (campos nuevos en obras, hostiles y bocas cerradas). Lleva lo de antes.
    const b6 =
      this.obras.some((o) => o.k === "rueda" || o.k === "oido" || o.k === "contra") ||
      this.cerradas.some((c) => c.pd) ||
      this.hostiles.some((h) => h.fu || h.cm || h.cv?.c || h.cv?.o);
    if (b6) {
      d.f = FORMAT_B6;
      d.mh = this.mh;
      d.rotos = this.rotos;
    }
    // La guerra, parte 8: con eras (los campos van en las huestes y en la batalla), FORMAT 8; sin ellas, el de antes.
    if (this.hostiles.some((h) => h.er) || !!this.choqueVivo?.bat?.er) {
      d.f = FORMAT_ERAS;
      d.mh = this.mh;
      d.rotos = this.rotos;
      if (mil) d.mil = mil;
    }
    // Cabo suelto de la parte 7: lo que la colonia recuerda del ardid (campos opcionales: sin él, el bloque de antes).
    if (this.fc > 0) {
      d.fv = this.fv;
      d.fc = this.fc;
    }
    return new TextEncoder().encode(JSON.stringify(d)).buffer as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const d = parseDefensaBlob(buf);
    if (!d) return;
    this.activar();
    Object.assign(this, {
      dif: d.dif ?? this.dif, nivel: d.nivel, _armar: d.armar, guardia: d.guardia, fuera: d.fuera, dentro: d.dentro, obras: d.obras, vistas: d.vistas,
      hostiles: d.hostiles, choqueVivo: d.choque, muertes: d.muertes, cautivos: d.cautivos, secuelas: d.secuelas, cerradas: d.cerradas, caidos: d.caidos,
      uso: d.uso, usoDesde: d.usoDesde, vetos: d.vetos, victoria: d.victoria, muertos: d.muertos, vega: d.vega, sig: d.sig, hechas: d.hechas ?? 0,
      mh: d.mh ?? [], rotos: d.rotos ?? [], fv: Array.isArray(d.fv) ? d.fv : [], fc: typeof d.fc === "number" ? d.fc : 0,
    });
    this.mil.restore(d.mil as MiliciaBlob | undefined);
  }
}

/** Lee el bloque (null si es de otro formato o está dañado: la defensa empieza de cero, en paz). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseDefensaBlob(buf: ArrayBuffer): any | null {
  try {
    const d = JSON.parse(new TextDecoder().decode(buf));
    return d && (d.f === FORMAT || d.f === FORMAT_P4 || d.f === FORMAT_MIL || d.f === FORMAT_B6 || d.f === FORMAT_ERAS) ? d : null;
  } catch {
    return null;
  }
}

const modules = new WeakMap<Sim, Defensa>();

/** La defensa de una partida (undefined si no se instaló). */
export function defensaOf(sim: Sim): Defensa | undefined {
  return modules.get(sim);
}

/**
 * Instala la defensa (registerSystems, después del exterior y antes del estado vivo: el trabajo JOB_DEFENSA tiene que
 * existir antes de que se restauren los trabajos guardados).
 */
export function installDefensa(sim: Sim, st: SystemsState): Defensa {
  const d = new Defensa(sim, st);
  const blob = sim.restoreBlobs?.[DEFENSA_BLOB];
  if (blob) {
    d.restore(blob);
    delete sim.restoreBlobs![DEFENSA_BLOB];
  }
  // La guerra, parte 3: lo que recuerdan los pueblos (solo si había algo guardado).
  const mb = sim.restoreBlobs?.[MEMORIA_BLOB];
  if (mb) {
    d.mem.restore(mb);
    delete sim.restoreBlobs![MEMORIA_BLOB];
  }
  modules.set(sim, d);
  // 9c: la guardia se arma del estante (solo desde que la defensa se activó: en paz la economía no cambia).
  const ar = armasOf(sim);
  if (ar) {
    ar.guardia = () => d.agentesGuardia();
    ar.prefiere = (a) => d.mil.prefiere(a);
  }
  // Lo que da a la 9a (guerra/api.ts, `DefensaHook`).
  registrarDefensa(sim, { fuerzaVista: () => d.fuerzaVistaUna(), hueste: (q) => d.hueste(q), vista: () => d.vistaGuerra(), cautivos: (b, n, nombre) => d.recibirCautivos(b, n, nombre) });
  st.jobs.custom[JOB_DEFENSA] = {
    ticks: 300,
    time: (t) => OBRA_DEF[d.obras.find((o) => o.pos === t)?.k ?? "patio"].trabajo,
    complete: (_id, t, a) => d.terminar(t, a),
    label: (w) => (w ? "Levanta una obra de defensa" : "Va a levantar una obra de defensa"),
    n1: true,
  };
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") d.choose(c.card, c.option);
  });
  sim.onCommand("defensa", (_s, c: Command) => {
    if (c.type === "defensa") d.orden(c);
  });
  // La guerra, parte 2: las órdenes a las escuadras.
  sim.onCommand("batalla", (_s, c: Command) => {
    if (c.type === "batalla") d.ordenBatalla(c.o);
  });
  sim.addSystem({ name: "defensa-hora", period: TICKS_POR_HORA, offset: OFF_HORA, run: () => d.hora() });
  // La guerra, parte 1: la batalla de verdad, cada tick mientras dura (sin batalla sale al instante).
  sim.addSystem({ name: "batalla", period: 1, offset: 0, run: () => d.tickBatalla() });
  sim.addSystem({ name: "defensa-dia", period: TICKS_PER_DAY, offset: OFF_DIA, run: () => d.dia() });
  // El bloque se registra solo al activarse (`activar`): sin guerra, el hash es el de antes.
  return d;
}
