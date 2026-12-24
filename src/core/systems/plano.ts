/**
 * El plano de la colonia (pedido de David del 2026-12-22; ficha 15 de "Construcción: lo hacen ellos, decides tú" en
 * docs/diseno.md; decisión "El plano de la colonia" en docs/decisiones.md; cimientos 13, 7, 17 y 19).
 *
 * Un diseño de la base que sale solo de las condiciones de hoy y que todos siguen: el DÓNDE GRANDE. El planificador de
 * obras (obras.ts) y la colocación de objetos (vista.ts) siguen eligiendo la casilla (el dónde chico, y la rama del
 * sitio ideal con `evaluarSitio`), pero preguntan al plano con `st.planoHook(tipo, i)`: la zona de su tipo suma, una
 * zona ajena que choca o un eje de pasillo restan, y la causa se lee ("Según el plano: zona de dormitorios").
 *
 *  - REJILLA: parcelas de P × P casillas centradas en el NÚCLEO (la primera hoguera encendida que vio el plano; sin
 *    hoguera, el campamento), a ±R parcelas (R crece con la población, con tope), en el nivel del núcleo y sus dos
 *    vecinos. Nada del tamaño del mapa (cimiento 7): la ventana es la de la colonia.
 *  - RESUMEN por parcela (enteros): suelo, roca, mena, agua adentro y a 2 casillas, huertos, escaleras, hogueras, camas
 *    hechas, marcas del jugador, luz de una hoguera encendida y humo del cuarto (aire.ts).
 *  - QUÉ HACE FALTA, por la población N0 y la era: dormitorios, despensa y leña, talleres, agua, huertos, tumbas y una
 *    reserva de crecimiento ("lo próximo", el fantasma del plano).
 *  - DÓNDE: cada tipo puntúa las parcelas con reglas decibles (lo común al centro, lo íntimo a un paso, los muertos
 *    aparte, lejos del agua lo que se guarda o donde se duerme) y elige la mejor en orden fijo; empates por índice; sin
 *    azar ni caminos. Una parcela nueva toca una ya puesta o lo ya cavado: la base crece pegada.
 *  - CRECE, NO SE REHACE: lo puesto se queda mientras valga. El agua que entra a una zona seca la quita (y se pone en
 *    otra parte, con su línea en la barra). Mudar el núcleo pide carta; rehacerlo entero, solo el jugador.
 *  - EL JUGADOR: ⊘ Aquí no (veta la parcela: la zona se va a otra), Permitir y ↺ Rehacer (orden "plano").
 *
 * COSTO: una pasada por día (sistema "plano") y tras cada orden del plano; lee P² casillas por parcela más un borde de
 * 2 para el agua. El gancho es O(1) (un mapa por parcela). Estado en el bloque "plano" (JSON, FORMAT 1), que entra en
 * stateHash; el índice por parcela se rehace de la lista. Guardar y seguir es igual a no guardar: el plano solo cambia
 * en su sistema y en las órdenes; leerlo (pantalla, tarjeta, gancho) no cambia nada.
 */
import { Activity } from "../agents";
import { Mark, Tile } from "../map";
import type { Sim, Command } from "../sim";
import type { SystemsState } from "./state";
import { TICKS_PER_DAY } from "../calendar";
import { HEARTH_RADIUS } from "./tuning";
import { stoneAgeOf } from "./stoneage";
import { obrasOf } from "./obras";
import { aireOf } from "./aire";
import { vistaOf } from "./vista";
import { eventsOf } from "../events";
import { HechoTipo } from "../cronica/api";
import { Zona, ZONA_NOMBRE, ZONA_QUE, Causa, CAUSA, PLANO, nivelNombre } from "../../content/plano";

/**
 * Los tipos de zona y las causas como constantes del módulo: en el bucle de la pasada, leerlas del módulo de textos
 * (enum de otro archivo) cuesta una búsqueda por cada lectura.
 */
const Z_AGUA = Zona.Agua;
const Z_DESPENSA = Zona.Despensa;
const Z_DORMIR = Zona.Dormir;
const Z_HUERTO = Zona.Huerto;
const Z_NUCLEO = Zona.Nucleo;
const Z_TALLER = Zona.Taller;
const Z_TUMBAS = Zona.Tumbas;
const Z_CURAR = Zona.Curar;
const C_AGUA_CERCA = Causa.AguaCerca;
const C_APARTADO = Causa.Apartado;
const C_CENTRO = Causa.Centro;
const C_CAMPAMENTO = Causa.Campamento;
const C_CERCA_NUCLEO = Causa.CercaNucleo;
const C_ESPACIO = Causa.Espacio;
const C_FRESCO = Causa.Fresco;
const C_HAY_AGUA = Causa.HayAgua;
const C_HECHO = Causa.Hecho;
const C_HUERTO_HECHO = Causa.HuertoHecho;
const C_LEJOS_RUIDO = Causa.LejosRuido;
const C_LUZ = Causa.Luz;
const C_NINGUNA = Causa.Ninguna;
const C_OTRO_NIVEL = Causa.OtroNivel;
const C_PIEDRA = Causa.Piedra;
const C_ROCA = Causa.Roca;
const C_SECO = Causa.Seco;

export const PLANO_BLOB = "plano";
const FORMAT = 1;

/** Lado de una parcela (casillas) y su mitad: la parcela (0, 0) va de núcleo − MITAD a núcleo + MITAD. */
export const PARCELA = 5;
const MITAD = 2;
/** Radio de la ventana en parcelas: R_BASE más una por cada R_POR enanos, hasta R_MAX. */
const R_BASE = 6;
const R_POR = 40;
const R_MAX = 12;
/** Lo que devuelve el gancho (puntos, en la escala del planificador de obras: la luz de una hoguera vale 70). */
export const PLANO_BONO = 40;
export const PLANO_RESERVA = 20;
export const PLANO_CHOQUE = -30;
export const PLANO_PASO = -40;
/** El eje de pasillo empieza a esta distancia del núcleo (Chebyshev): el corro alrededor del fuego queda libre. */
const PASO_DESDE = MITAD + 1;
/**
 * Cuántas parcelas nuevas pone como mucho una pasada: el plano crece de a poco (una colonia que salta de 6 a 500, al
 * cargar una partida vieja, lo arma en unos días) y la pasada no pasa de unos milisegundos (cimiento 7).
 */
const TOPE_PASADA = 8;
/** Hora del día de la pasada (antes de la llegada de los fundadores, que es el tick 200 del primer día). */
const PLANO_TICK = 150;

/** Qué zona busca cada tipo de obra u objeto que pregunta (el contrato `planoHook(tipo, i)`). */
const ZONA_DE_TIPO: Readonly<Record<string, Zona>> = {
  jergon: Z_DORMIR,
  nicho: Z_DORMIR,
  cama: Z_DORMIR,
  dormir: Z_DORMIR,
  hoguera: Z_NUCLEO,
  comedor: Z_NUCLEO,
  horno: Z_NUCLEO,
  ahumadero: Z_NUCLEO,
  circulo: Z_NUCLEO,
  fosa: Z_NUCLEO,
  tabla: Z_NUCLEO,
  despensa: Z_DESPENSA,
  estantes: Z_DESPENSA,
  vasijas: Z_DESPENSA,
  tiestos: Z_DESPENSA,
  lena: Z_DESPENSA,
  tallado: Z_TALLER,
  taller: Z_TALLER,
  banco: Z_TALLER,
  repisa: Z_TALLER,
  lascas: Z_TALLER,
  telar: Z_TALLER,
  tina: Z_TALLER,
  huerto: Z_HUERTO,
  pozo: Z_AGUA,
  nasa: Z_AGUA,
  acequia: Z_AGUA,
  cisterna: Z_AGUA,
  tumba: Z_TUMBAS,
  // Z1: lo de curar (las camas de curar y el rincón del curandero los pone E1).
  curar: Z_CURAR,
  cama_cura: Z_CURAR,
  rincon_cura: Z_CURAR,
};

/** ¿Choca lo que se quiere poner (fila) con la zona donde cae (columna)? (dormir en la despensa, la tumba en el núcleo) */
const CHOCA: Readonly<Record<number, readonly number[]>> = {
  [Z_DORMIR]: [Z_DESPENSA, Z_TALLER, Z_TUMBAS, Z_AGUA, Z_HUERTO],
  [Z_NUCLEO]: [Z_DESPENSA, Z_TUMBAS, Z_DORMIR],
  [Z_DESPENSA]: [Z_TUMBAS, Z_AGUA, Z_DORMIR],
  [Z_TALLER]: [Z_DORMIR, Z_TUMBAS],
  [Z_HUERTO]: [Z_DORMIR, Z_TUMBAS, Z_NUCLEO, Z_DESPENSA],
  [Z_AGUA]: [],
  [Z_TUMBAS]: [Z_NUCLEO, Z_DORMIR, Z_DESPENSA, Z_TALLER, Z_HUERTO, Z_AGUA, Z_CURAR],
  [Z_CURAR]: [Z_TUMBAS, Z_TALLER, Z_DESPENSA, Z_AGUA, Z_HUERTO],
};

/** Tipos que no pueden tener agua cerca (la zona se quita si el agua entra). */
const SECOS: readonly number[] = [Z_DORMIR, Z_DESPENSA, Z_TALLER, Z_TUMBAS, Z_CURAR];
/** Los ejes de pasillo no castigan a lo que va junto al agua o al campo. */
const SIN_PASO = new Set<string>(["acequia", "pozo", "nasa", "huerto", "cisterna"]);

/** Una zona del plano: una parcela (relativa al núcleo) en un nivel. */
export interface ZonaPlano {
  z: number;
  px: number;
  py: number;
  t: Zona;
  c1: Causa;
  c2: Causa;
  /** Día en que se puso. */
  dia: number;
  /** 1 = reserva de crecimiento (lo próximo), todavía no es zona. */
  res: number;
}

/** Lo que dice la tarjeta de una casilla con la capa del plano. */
export interface PlanoTile {
  zona: string;
  que: string;
  porque: string[];
  tipo: number;
  /** La parcela está vetada por el jugador (⊘ Aquí no). */
  veto: boolean;
  /** Es la reserva de crecimiento (lo próximo). */
  proxima: boolean;
  nucleo: boolean;
}

interface SavedBlock {
  v: number;
  nucleo: number;
  fuego: number;
  zonas: number[][];
  vetos: number[];
  card: number;
  cardPos: number;
  noNucleo: number;
  hitos: number;
  niveles: number[];
}

/** Resumen de las parcelas de un nivel (índice (py + R) × L + px + R). */
interface Resumen {
  z: number;
  open: Uint8Array;
  rock: Uint8Array;
  ore: Uint8Array;
  water: Uint8Array;
  wet: Uint8Array;
  farm: Uint8Array;
  stair: Uint8Array;
  hearth: Uint8Array;
  beds: Uint8Array;
  marc: Uint8Array;
  inb: Uint8Array;
  luz: Uint8Array;
  humo: Uint8Array;
  /** Z1: casillas de zonas Aquí no o No pasar del jugador (la parcela no es del plano). */
  veda: Uint8Array;
  /** Lo que ya está en la parcela: 0 nada, el tipo de zona (1..7), G_RESERVA o G_VETO. */
  g: Uint8Array;
}

/** Códigos de `Resumen.g` que no son zonas (Z1: pasaron de 8 y 9 a 10 y 11 para dejar el 8 a Zona.Curar; no se guardan). */
const G_RESERVA = 10;
/** La parcela y sus cuatro vecinas. */
const CRUZ: readonly [number, number][] = [
  [0, 0],
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const G_VETO = 11;

const T_AGUA: number = Tile.Water,
  T_ROCA: number = Tile.Rock,
  T_TIERRA: number = Tile.Soil,
  T_HONGO: number = Tile.Fungus,
  T_MENA: number = Tile.Ore,
  T_HUERTO: number = Tile.Farm,
  T_ESCALERA: number = Tile.Stair,
  T_HOGUERA: number = Tile.Hearth;
/** ¿La marca es una orden del jugador que el plano no pisa? (Demoler, Pulir y Grabar no cuentan: no ocupan.) */
const pisaMarca = (mm: number) => mm !== Mark.Quitar && mm !== Mark.Pulir && mm !== Mark.Grabar;

const H_PRIMERO = 1;
const H_NUCLEO = 2;

const modules = new WeakMap<Sim, Plano>();

export function planoOf(sim: Sim): Plano | undefined {
  return modules.get(sim);
}

const clave = (z: number, px: number, py: number) => (z * 64 + (py + 32)) * 64 + (px + 32);

export class Plano {
  /** Casilla del núcleo (-1 = sin plano) y si es una hoguera (si no, el campamento). */
  nucleo = -1;
  fuego = false;
  zonas: ZonaPlano[] = [];
  /** Parcelas vetadas por el jugador (clave). */
  vetos = new Set<number>();
  /** Carta de mudar el núcleo (id, -1 = ninguna), la hoguera que propone y la que ya rechazó. */
  card = -1;
  cardPos = -1;
  noNucleo = -1;
  hitos = 0;
  /** Niveles a los que ya creció el plano (para decirlo una vez por nivel). */
  niveles = new Set<number>();
  /** Sube cuando cambia algo que la pantalla dibuja. */
  version = 0;
  private idx = new Map<number, number>();
  private R = R_BASE;
  /** Z1 (src/core/zonas): las zonas del jugador que el plano respeta; null sin el módulo. No se guarda. */
  zonasHook: ZonasPlano | null = null;
  /** Z1 → E1: ¿la colonia necesita la parcela de curar (Zona.Curar)? Lo cambia la enfermería; sin ella, nunca. */
  pideCurar: () => boolean = () => false;

  constructor(private readonly sim: Sim) {}

  // ---------------------------------------------------------------- lectura (no cambia nada)

  /** Parcela (px, py) de la casilla `i`, relativa al núcleo; null sin plano. */
  parcela(i: number): { z: number; px: number; py: number } | null {
    if (this.nucleo < 0) return null;
    const m = this.sim.map;
    const nx = m.xOf(this.nucleo),
      ny = m.yOf(this.nucleo);
    return { z: m.zOf(i), px: Math.floor((m.xOf(i) - nx + MITAD) / PARCELA), py: Math.floor((m.yOf(i) - ny + MITAD) / PARCELA) };
  }

  /** La zona de la casilla `i` (o undefined). */
  zonaEn(i: number): ZonaPlano | undefined {
    const p = this.parcela(i);
    if (!p || Math.abs(p.px) > 31 || Math.abs(p.py) > 31) return undefined;
    const k = this.idx.get(clave(p.z, p.px, p.py));
    return k === undefined ? undefined : this.zonas[k];
  }

  /** ¿La casilla está sobre un eje de pasillo del plano (en cruz desde el núcleo, en su nivel)? */
  enPaso(i: number): boolean {
    if (this.nucleo < 0) return false;
    const m = this.sim.map;
    if (m.zOf(i) !== m.zOf(this.nucleo)) return false;
    const dx = m.xOf(i) - m.xOf(this.nucleo),
      dy = m.yOf(i) - m.yOf(this.nucleo);
    if (dx !== 0 && dy !== 0) return false;
    const d = Math.max(Math.abs(dx), Math.abs(dy));
    return d >= PASO_DESDE && d <= this.R * PARCELA + MITAD;
  }

  /**
   * El gancho del planificador (`st.planoHook`): puntos para poner algo de tipo `tipo` en la casilla `i`. +PLANO_BONO
   * en la zona de su tipo, +PLANO_RESERVA en la reserva si es para dormir, PLANO_CHOQUE en una zona que choca,
   * PLANO_PASO sobre un eje de pasillo; 0 sin plano o fuera de las zonas.
   */
  valor(tipo: string, i: number): number {
    if (this.nucleo < 0 || i < 0 || i >= this.sim.map.size) return 0;
    const want = ZONA_DE_TIPO[tipo];
    if (want === undefined) return 0;
    if (!SIN_PASO.has(tipo) && this.enPaso(i)) return PLANO_PASO;
    const zo = this.zonaEn(i);
    if (!zo) return 0;
    if (zo.res) return want === Z_DORMIR ? PLANO_RESERVA : 0;
    if (zo.t === want) return PLANO_BONO;
    // El corro del fuego (jergones alrededor de la hoguera) es parte del núcleo: dormir junto al fuego también vale.
    if (zo.t === Z_NUCLEO && tipo === "jergon") return PLANO_BONO;
    return CHOCA[want]?.includes(zo.t) ? PLANO_CHOQUE : 0;
  }

  /** La causa que lee la tarjeta de una obra que siguió al plano ("Según el plano: zona de dormitorios"), o null. */
  causa(tipo: string, i: number): string | null {
    if (this.valor(tipo, i) <= 0) return null;
    const zo = this.zonaEn(i);
    return zo ? PLANO.causaObra(zo.res ? Z_DORMIR : zo.t) : null;
  }

  /** La tarjeta de la casilla (con la capa prendida), o null si no está en el plano. */
  tile(i: number): PlanoTile | null {
    const p = this.parcela(i);
    if (!p) return null;
    const veto = this.vetos.has(clave(p.z, p.px, p.py)) || (this.zonasHook !== null && this.zonasHook.zonaEn(i) === "noaqui");
    const zo = this.zonaEn(i);
    if (!zo && !veto) return null;
    if (!zo) return { zona: "", que: PLANO.vetoTarjeta, porque: [], tipo: 0, veto: true, proxima: false, nucleo: false };
    const t = zo.res ? Z_DORMIR : zo.t;
    return {
      zona: ZONA_NOMBRE[t] ?? "",
      que: zo.res ? PLANO.proxima : (ZONA_QUE[t] ?? ""),
      porque: [zo.c1, zo.c2].filter((c) => c > 0).map((c) => CAUSA[c] ?? ""),
      tipo: t,
      veto,
      proxima: zo.res === 1,
      nucleo: zo.t === Z_NUCLEO,
    };
  }

  /**
   * Lo que se dibuja del nivel `z`: [nx, ny, enNivel, P, R] y por zona del nivel [x0, y0, tipo, flags] (flags 1 =
   * reserva). Sin plano, vacío.
   */
  nivel(z: number): Int16Array {
    if (this.nucleo < 0) return new Int16Array(0);
    const m = this.sim.map;
    const nx = m.xOf(this.nucleo),
      ny = m.yOf(this.nucleo);
    const out: number[] = [nx, ny, m.zOf(this.nucleo) === z ? 1 : 0, PARCELA, this.R];
    for (const zo of this.zonas) {
      if (zo.z !== z) continue;
      out.push(nx + zo.px * PARCELA - MITAD, ny + zo.py * PARCELA - MITAD, zo.res ? Z_DORMIR : zo.t, zo.res ? 1 : 0);
    }
    return Int16Array.from(out);
  }

  /** Cuántas zonas de cada tipo hay (sin la reserva). */
  cuenta(t: Zona): number {
    let n = 0;
    for (const zo of this.zonas) if (zo.t === t && !zo.res) n++;
    return n;
  }

  // ---------------------------------------------------------------- la pasada

  /** Población N0 viva. */
  private poblacion(): number {
    const ag = this.sim.agents;
    ag.tierLists();
    let n = 0;
    for (let k = 0; k < ag.n0Count; k++) if (ag.activity[ag.n0[k]] !== Activity.Dead) n++;
    return n;
  }

  /** La primera hoguera encendida (en orden de índice), o -1. */
  private primerFuego(): number {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return -1;
    for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0) return sa.hearthPos[h];
    return -1;
  }

  /** El campamento sin hoguera: el de obras si ya lo eligió, si no el centro de los colonos en su nivel más poblado. */
  private campamento(): number {
    const sim = this.sim;
    const ob = obrasOf(sim);
    if (ob && ob.campo >= 0 && sim.map.walkable(ob.campo)) return ob.campo;
    const m = sim.map;
    const ag = sim.agents;
    ag.tierLists();
    const plane = m.w * m.h;
    const byZ = new Int32Array(m.d);
    for (let k = 0; k < ag.n0Count; k++) if (ag.activity[ag.n0[k]] !== Activity.Dead) byZ[Math.floor(ag.pos[ag.n0[k]] / plane)]++;
    let z = 0;
    for (let k = 1; k < m.d; k++) if (byZ[k] > byZ[z]) z = k;
    if (!byZ[z]) return -1;
    let sx = 0,
      sy = 0;
    for (let k = 0; k < ag.n0Count; k++) {
      const p = ag.pos[ag.n0[k]];
      if (ag.activity[ag.n0[k]] === Activity.Dead || Math.floor(p / plane) !== z) continue;
      sx += m.xOf(p);
      sy += m.yOf(p);
    }
    const c = m.idx(Math.floor(sx / byZ[z]), Math.floor(sy / byZ[z]), z);
    return m.walkable(c) ? c : -1;
  }

  /** Núcleo de hoy: lo pone la primera vez, pasa del campamento al primer fuego y pide carta para mudar un fuego. */
  private nucleoHoy(): boolean {
    const sim = this.sim;
    const m = sim.map;
    const fuego = this.primerFuego();
    if (this.nucleo < 0 || (!this.fuego && fuego >= 0)) {
      const n = fuego >= 0 ? fuego : this.campamento();
      if (n < 0) return false;
      if (n !== this.nucleo) this.mudar(n, fuego >= 0);
      return true;
    }
    if (this.fuego && m.tiles[this.nucleo] !== Tile.Hearth && fuego >= 0 && fuego !== this.noNucleo && this.card < 0) {
      this.cardPos = fuego;
      this.card = sim.addCard({
        title: PLANO.nucleo.titulo,
        text: PLANO.nucleo.texto(nivelNombre(m.zOf(fuego))),
        options: PLANO.nucleo.opciones.slice(),
        gravity: "buena",
        cause: PLANO.nucleo.causa,
        source: "plano:nucleo",
        auto: 1,
        lugar: fuego,
      });
    }
    return true;
  }

  /** El núcleo pasa a `n`: el plano empieza de nuevo alrededor (los vetos eran de la rejilla vieja). */
  private mudar(n: number, fuego: boolean): void {
    this.nucleo = n;
    this.fuego = fuego;
    this.zonas = [];
    this.vetos.clear();
    this.reindex();
  }

  private reindex(): void {
    this.idx.clear();
    for (let k = 0; k < this.zonas.length; k++) {
      const zo = this.zonas[k];
      this.idx.set(clave(zo.z, zo.px, zo.py), k);
    }
    this.version++;
  }

  /** Resumen de las parcelas del nivel `z` con la ventana de radio R. */
  private resumir(z: number, R: number): Resumen {
    const sim = this.sim;
    const m = sim.map;
    const L = 2 * R + 1;
    const n = L * L;
    const r: Resumen = {
      z,
      open: new Uint8Array(n),
      rock: new Uint8Array(n),
      ore: new Uint8Array(n),
      water: new Uint8Array(n),
      wet: new Uint8Array(n),
      farm: new Uint8Array(n),
      stair: new Uint8Array(n),
      hearth: new Uint8Array(n),
      beds: new Uint8Array(n),
      marc: new Uint8Array(n),
      inb: new Uint8Array(n),
      luz: new Uint8Array(n),
      humo: new Uint8Array(n),
      veda: new Uint8Array(n),
      g: new Uint8Array(n),
    };
    const W = m.w,
      H = m.h;
    const base = z * W * H;
    const tiles = m.tiles;
    const marks = m.marks;
    const nx = m.xOf(this.nucleo),
      ny = m.yOf(this.nucleo);
    const ob = obrasOf(sim);
    const prohib = ob?.prohibidas;
    const hayProhib = !!prohib && prohib.size > 0;
    // Z1: las zonas del jugador (sin zonas, null: la pasada es la de siempre).
    const zh = this.zonasHook !== null && this.zonasHook.hay() ? this.zonasHook : null;
    // Hogueras encendidas del nivel (luz).
    const lit: number[] = [];
    const sa = stoneAgeOf(sim);
    if (sa) for (let h = 0; h < sa.hearthPos.length; h++) if (sa.hearthFuel[h] > 0 && m.zOf(sa.hearthPos[h]) === z) lit.push(sa.hearthPos[h]);
    const air = aireOf(sim);
    for (let py = -R; py <= R; py++)
      for (let px = -R; px <= R; px++) {
        const k = (py + R) * L + px + R;
        const x0 = nx + px * PARCELA - MITAD,
          y0 = ny + py * PARCELA - MITAD;
        if (x0 + PARCELA <= 0 || y0 + PARCELA <= 0 || x0 >= W || y0 >= H) continue;
        let open = 0,
          rock = 0,
          ore = 0,
          water = 0,
          farm = 0,
          stair = 0,
          hearth = 0,
          mk = 0,
          inb = 0,
          veda = 0;
        const ya = y0 < 0 ? 0 : y0,
          yb = y0 + PARCELA > H ? H : y0 + PARCELA,
          xa = x0 < 0 ? 0 : x0,
          xb = x0 + PARCELA > W ? W : x0 + PARCELA;
        for (let y = ya; y < yb; y++) {
          const row = base + y * W;
          for (let i = row + xa; i < row + xb; i++) {
            const t = tiles[i];
            if (t === T_AGUA) water++;
            else if (t === T_ROCA || t === T_TIERRA || t === T_HONGO) rock++;
            else if (t === T_MENA) ore++;
            else {
              open++;
              if (t === T_HUERTO) farm++;
              else if (t === T_ESCALERA) stair++;
              else if (t === T_HOGUERA) hearth++;
            }
            const mm = marks[i];
            if ((mm !== 0 && pisaMarca(mm)) || (hayProhib && prohib!.has(i))) mk++;
            if (zh !== null) {
              // Huerto del jugador: la parcela es del huerto (como un bancal hecho); Aquí no y No pasar: no es del plano.
              const zk = zh.zonaEn(i);
              if (zk === "huerto") farm++;
              else if (zk === "noaqui" || zk === "nopasar") veda++;
            }
          }
        }
        inb = (yb - ya) * (xb - xa);
        r.open[k] = open;
        r.rock[k] = rock;
        r.ore[k] = ore;
        r.water[k] = water;
        r.farm[k] = farm;
        r.stair[k] = stair;
        r.hearth[k] = hearth;
        r.marc[k] = mk + veda;
        r.veda[k] = veda;
        r.inb[k] = inb;
        r.wet[k] = water > 0 ? 1 : 0;
        // Luz: el centro de la parcela a HEARTH_RADIUS + 1 o menos de una hoguera encendida.
        const cx = nx + px * PARCELA,
          cy = ny + py * PARCELA;
        for (const h of lit)
          if (Math.max(Math.abs(m.xOf(h) - cx), Math.abs(m.yOf(h) - cy)) <= HEARTH_RADIUS + 1) {
            r.luz[k] = 1;
            break;
          }
        // Humo del cuarto del centro (aire.ts; bajo tierra), si el centro es suelo.
        if (air && open > 0 && z > 0 && cx >= 0 && cy >= 0 && cx < W && cy < H) {
          const c = base + cy * W + cx;
          if (m.walkable(c) && air.restaCalidad(c) > 0) r.humo[k] = 1;
        }
      }
    // Agua a 2 casillas del borde (dormitorios y despensa lejos de la humedad; huertos cerca): solo se mira casilla por
    // casilla donde una parcela vecina tiene agua (lo normal es que ninguna tenga: la pasada no lee el borde).
    for (let py = -R; py <= R; py++)
      for (let px = -R; px <= R; px++) {
        const k = (py + R) * L + px + R;
        if (r.wet[k] || !r.inb[k]) continue;
        let cerca = false;
        for (let dy = -1; dy <= 1 && !cerca; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const qx = px + dx,
              qy = py + dy;
            if (Math.abs(qx) <= R && Math.abs(qy) <= R && r.water[(qy + R) * L + qx + R]) {
              cerca = true;
              break;
            }
          }
        if (!cerca) continue;
        const x0 = nx + px * PARCELA - MITAD,
          y0 = ny + py * PARCELA - MITAD;
        let wet = 0;
        for (let y = Math.max(0, y0 - 2); y < Math.min(H, y0 + PARCELA + 2) && !wet; y++) {
          const row = base + y * W;
          for (let x = Math.max(0, x0 - 2); x < Math.min(W, x0 + PARCELA + 2); x++)
            if (tiles[row + x] === Tile.Water) {
              wet = 1;
              break;
            }
        }
        r.wet[k] = wet;
      }
    // Camas hechas (o por hacer) de las obras solas.
    if (ob)
      for (const o of ob.obras)
        for (const c of o.camas.length ? o.camas : [o.pos]) {
          if (m.zOf(c) !== z) continue;
          const px = Math.floor((m.xOf(c) - nx + MITAD) / PARCELA),
            py = Math.floor((m.yOf(c) - ny + MITAD) / PARCELA);
          if (Math.abs(px) > R || Math.abs(py) > R) continue;
          const k = (py + R) * L + px + R;
          if (r.beds[k] < 255) r.beds[k]++;
        }
    return r;
  }

  /** Una pasada del plano: el núcleo, lo que ya no vale, lo que falta y la reserva. Devuelve si cambió algo. */
  generar(): boolean {
    const sim = this.sim;
    const m = sim.map;
    if (!this.nucleoHoy()) return false;
    const pop = this.poblacion();
    const era = eventsOf(sim)?.ctx.eraNum?.() ?? 1;
    let R = Math.min(R_MAX, R_BASE + Math.floor(pop / R_POR));
    for (const zo of this.zonas) R = Math.max(R, Math.abs(zo.px), Math.abs(zo.py));
    R = Math.min(R, 31);
    this.R = R;
    const L = 2 * R + 1;
    const nz = m.zOf(this.nucleo);
    const res = new Map<number, Resumen>();
    for (let z = Math.max(0, nz - 1); z <= Math.min(m.d - 1, nz + 1); z++) res.set(z, this.resumir(z, R));
    const at = (z: number, px: number, py: number) => (Math.abs(px) > R || Math.abs(py) > R ? -1 : (py + R) * L + px + R);
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    const antes = this.zonas.length;
    const sigs = this.zonas.map((zo) => `${zo.z},${zo.px},${zo.py},${zo.t},${zo.res}`).join(";");
    const dichas: string[] = [];

    // 1. Lo que ya no vale: vetado, fuera de los niveles mirados, o seco con agua adentro (el agua subió).
    const keep: ZonaPlano[] = [];
    for (const zo of this.zonas) {
      if (this.vetos.has(clave(zo.z, zo.px, zo.py))) continue;
      const r = res.get(zo.z);
      const k = r ? at(zo.z, zo.px, zo.py) : -1;
      if (r && k >= 0 && r.veda[k] > 0 && !(zo.t === Z_NUCLEO && zo.px === 0 && zo.py === 0)) continue; // Z1: zona tuya encima
      if (r && k >= 0 && SECOS.includes(zo.t) && r.water[k] > 0) {
        if (!zo.res) dichas.push(PLANO.agua(zo.t));
        continue;
      }
      if (r && k >= 0 && zo.t === Z_AGUA && r.water[k] === 0 && r.wet[k] === 0) continue; // el agua se secó o se fue
      keep.push(zo);
    }
    this.zonas = keep;
    this.reindex();

    // Lo ya puesto y lo vetado, en la rejilla de cada nivel (sin buscar en mapas durante la búsqueda).
    for (const zo of this.zonas) {
      const r = res.get(zo.z);
      const k = r ? at(zo.z, zo.px, zo.py) : -1;
      if (k >= 0) r!.g[k] = zo.res ? G_RESERVA : zo.t;
    }
    for (const kv of this.vetos) {
      const z = Math.floor(kv / 4096),
        py = Math.floor((kv % 4096) / 64) - 32,
        px = (kv % 64) - 32;
      const r = res.get(z);
      const k = r ? at(z, px, py) : -1;
      if (k >= 0 && !r!.g[k]) r!.g[k] = G_VETO;
    }
    /** ¿Alguna vecina (4) de la parcela tiene un código que cumple `f`? */
    const vecinas = (r: Resumen, px: number, py: number, f: (g: number) => boolean) => {
      if (py > -R && (g0 = r.g[(py - 1 + R) * L + px + R]) && f(g0)) return true;
      if (px < R && (g0 = r.g[(py + R) * L + px + 1 + R]) && f(g0)) return true;
      if (py < R && (g0 = r.g[(py + 1 + R) * L + px + R]) && f(g0)) return true;
      if (px > -R && (g0 = r.g[(py + R) * L + px - 1 + R]) && f(g0)) return true;
      return false;
    };
    let g0 = 0;
    const zona = (g: number) => g > 0 && g !== G_VETO;
    let rehacerNotas = (_z: number, _px: number, _py: number): void => {};
    const poner = (z: number, px: number, py: number, t: Zona, c1: Causa, c2: Causa, reserva = false) => {
      this.zonas.push({ z, px, py, t, c1, c2, dia: day, res: reserva ? 1 : 0 });
      this.idx.set(clave(z, px, py), this.zonas.length - 1);
      const r = res.get(z);
      const k = r ? at(z, px, py) : -1;
      if (k >= 0) r!.g[k] = reserva ? G_RESERVA : t;
      rehacerNotas(z, px, py);
    };

    // 2. El núcleo.
    if (!this.idx.has(clave(nz, 0, 0))) poner(nz, 0, 0, Z_NUCLEO, this.fuego ? C_CENTRO : C_CAMPAMENTO, C_NINGUNA);

    // 3. Puntaje de una parcela para un tipo (NaN si no sirve) y sus dos causas más pesadas (en c1, c2). Sin crear
    //    objetos: corre por cada parcela de la ventana y cada zona nueva.
    let s0 = 0,
      p1 = 0,
      p2 = 0,
      c1: Causa = C_NINGUNA,
      c2: Causa = C_NINGUNA;
    const add = (p: number, c: Causa) => {
      s0 += p;
      if (c === C_NINGUNA || p <= 0) return;
      if (p > p1 || (p === p1 && c < c1)) {
        p2 = p1;
        c2 = c1;
        p1 = p;
        c1 = c;
      } else if (p > p2 || (p === p2 && c < c2)) {
        p2 = p;
        c2 = c;
      }
    };
    const esTaller = (g: number) => g === Z_TALLER;
    const esDormir = (g: number) => g === Z_DORMIR || g === G_RESERVA;
    const noTumba = (g: number) => zona(g) && g !== Z_TALLER && g !== Z_TUMBAS;
    const nota = (t: Zona, r: Resumen, px: number, py: number): number => {
      const k = (py + R) * L + px + R;
      if (r.inb[k] < 15 || r.g[k] || r.marc[k] > 0) return NaN;
      if (t !== Z_AGUA && r.water[k] > 0) return NaN;
      const d = (px < 0 ? -px : px) > (py < 0 ? -py : py) ? (px < 0 ? -px : px) + Math.abs(r.z - nz) : (py < 0 ? -py : py) + Math.abs(r.z - nz);
      const sameZ = r.z === nz;
      s0 = 0;
      p1 = p2 = 0;
      c1 = c2 = C_NINGUNA;
      switch (t) {
        case Z_AGUA:
          if (!r.water[k]) return NaN;
          add(100, C_HAY_AGUA);
          add(-10 * d, C_NINGUNA);
          add(d <= 2 ? 10 : 0, C_CERCA_NUCLEO);
          break;
        case Z_HUERTO:
          if (r.beds[k] || r.hearth[k]) return NaN;
          if (r.farm[k]) add(100, C_HUERTO_HECHO);
          else {
            if (!(r.open[k] > 0 || vecinas(r, px, py, zona))) return NaN;
            if (r.wet[k]) add(40, C_AGUA_CERCA);
            if (r.open[k] + r.rock[k] >= 15) add(20, C_ESPACIO);
            add(Math.max(0, 20 - 5 * d), C_CERCA_NUCLEO);
            if (!sameZ) add(-15, C_NINGUNA);
          }
          break;
        case Z_DESPENSA:
          if (r.wet[k] || r.hearth[k] || !(r.open[k] > 0 || vecinas(r, px, py, zona))) return NaN;
          add(d === 1 ? 60 : d === 2 ? 30 : 0, C_CERCA_NUCLEO);
          if (r.z > 0) add(20, C_FRESCO);
          if (r.rock[k] + r.ore[k] >= 8) add(10, C_ROCA);
          add(10, C_SECO);
          break;
        case Z_DORMIR:
          if (r.wet[k] || r.humo[k] || !(r.open[k] > 0 || vecinas(r, px, py, zona))) return NaN;
          add(d === 1 ? 60 : d === 2 ? 45 : d === 3 ? 20 : 0, C_CERCA_NUCLEO);
          if (r.luz[k]) add(25, C_LUZ);
          if (r.z > 0) add(15, C_ROCA);
          if (r.beds[k]) add(40, C_HECHO);
          if (sameZ) add(10, C_NINGUNA);
          add(10, C_SECO);
          if (vecinas(r, px, py, esTaller)) add(-30, C_NINGUNA);
          else add(12, C_LEJOS_RUIDO);
          break;
        case Z_TALLER:
          if (r.beds[k] || !(r.open[k] > 0 || vecinas(r, px, py, zona))) return NaN;
          add(d === 1 ? 35 : d === 2 ? 50 : d === 3 ? 25 : 0, C_CERCA_NUCLEO);
          if (r.open[k] >= 10) add(20, C_ESPACIO);
          if (r.rock[k] + r.ore[k] >= 8) add(15, C_PIEDRA);
          if (vecinas(r, px, py, esDormir)) add(-25, C_NINGUNA);
          if (!sameZ) add(-10, C_NINGUNA);
          break;
        case Z_CURAR: {
          // Z1 (regla "Zona.Curar"): pegada al núcleo, seca, sin humo, lejos de las tumbas y del taller (la tina), con agua cerca.
          if (r.wet[k] || r.humo[k] || r.farm[k] || !(r.open[k] > 0 || vecinas(r, px, py, zona))) return NaN;
          if (vecinas(r, px, py, (g) => g === Z_TUMBAS)) return NaN;
          add(d === 1 ? 60 : d === 2 ? 30 : 0, C_CERCA_NUCLEO);
          add(10, C_SECO);
          let agua = false;
          for (let dy = -1; dy <= 1 && !agua; dy++)
            for (let dx = -1; dx <= 1; dx++)
              if (Math.abs(px + dx) <= R && Math.abs(py + dy) <= R && r.water[(py + dy + R) * L + px + dx + R]) {
                agua = true;
                break;
              }
          if (agua) add(30, C_AGUA_CERCA);
          if (vecinas(r, px, py, esTaller)) add(-25, C_NINGUNA);
          else add(12, C_LEJOS_RUIDO);
          if (!sameZ) add(-20, C_NINGUNA);
          break;
        }
        case Z_TUMBAS:
          if (r.wet[k] || r.beds[k] || r.farm[k] || r.hearth[k] || d < 2) return NaN;
          if (!(r.open[k] > 0 || r.stair[k] > 0 || vecinas(r, px, py, zona))) return NaN;
          if (vecinas(r, px, py, noTumba)) return NaN;
          add(10 * d, C_APARTADO);
          if (!sameZ) add(30, C_OTRO_NIVEL);
          break;
        default:
          return NaN;
      }
      return s0;
    };
    /**
     * Notas por tipo, calculadas una vez por pasada (la primera vez que se busca ese tipo) y rehechas solo alrededor de
     * cada parcela que se pone (lo único que cambia es quién es vecina de quién): poner varias zonas no vuelve a mirar
     * toda la ventana.
     */
    const notas = new Map<Zona, Map<number, { s: Float64Array; a: Uint8Array; b: Uint8Array }>>();
    const anotar = (t: Zona, r: Resumen, c: { s: Float64Array; a: Uint8Array; b: Uint8Array }, px: number, py: number) => {
      const k = (py + R) * L + px + R;
      c.s[k] = nota(t, r, px, py);
      c.a[k] = c1;
      c.b[k] = c2;
    };
    rehacerNotas = (z: number, px: number, py: number) => {
      const r = res.get(z);
      if (!r) return;
      for (const [t, porZ] of notas) {
        const c = porZ.get(z)!;
        for (const [dx, dy] of CRUZ) {
          const qx = px + dx,
            qy = py + dy;
          if (qx >= -R && qx <= R && qy >= -R && qy <= R) anotar(t, r, c, qx, qy);
        }
      }
    };
    /** La mejor parcela para el tipo en todos los niveles mirados (puntaje; empates, el nivel y la parcela primeros). */
    const mejor = (t: Zona): { z: number; px: number; py: number; n: [number, Causa, Causa] } | null => {
      let porZ = notas.get(t);
      if (!porZ) {
        porZ = new Map();
        for (const [z, r] of res) {
          const c = { s: new Float64Array(L * L), a: new Uint8Array(L * L), b: new Uint8Array(L * L) };
          for (let py = -R; py <= R; py++) for (let px = -R; px <= R; px++) anotar(t, r, c, px, py);
          porZ.set(z, c);
        }
        notas.set(t, porZ);
      }
      let bs = -Infinity,
        bz = -1,
        bk = 0;
      for (const [z, c] of porZ) {
        const sc = c.s;
        for (let k = 0; k < sc.length; k++) if (sc[k] > bs) (bs = sc[k]), (bz = z), (bk = k);
      }
      if (bz < 0) return null;
      const c = porZ.get(bz)!;
      return { z: bz, px: (bk % L) - R, py: Math.floor(bk / L) - R, n: [bs, c.a[bk] as Causa, c.b[bk] as Causa] };
    };

    // 4. Lo que hace falta, por la población y la era.
    let farmParcels = 0,
      hayAgua = false;
    for (const r of res.values())
      for (let k = 0; k < r.inb.length; k++) {
        if (r.farm[k]) farmParcels++;
        if (r.water[k]) hayAgua = true;
      }
    const need: [Zona, number][] = [
      [Z_AGUA, hayAgua ? 1 : 0],
      [Z_HUERTO, farmParcels + (pop >= 3 ? 1 : 0)],
      [Z_DESPENSA, 1 + Math.floor(pop / 30)],
      [Z_DORMIR, Math.max(1, Math.ceil(pop / 5))],
      [Z_TALLER, 1 + Math.floor(pop / 12) + (era >= 2 ? 1 : 0)],
      [Z_TUMBAS, pop >= 3 ? 1 : 0],
      // Z1: la parcela de curar, solo cuando la enfermería la pide (sin ella, el plano es el de siempre).
      [Z_CURAR, this.pideCurar() ? 1 : 0],
    ];
    const nuevas: ZonaPlano[] = [];
    for (const [t, n] of need) {
      while (this.cuenta(t) < n && nuevas.length < TOPE_PASADA) {
        // Lo próximo se vuelve zona: la reserva de dormitorios pasa a ser dormitorio antes de buscar otra parcela.
        if (t === Z_DORMIR) {
          const rv = this.zonas.find((zo) => zo.res === 1);
          if (rv) {
            const r = res.get(rv.z);
            const k = r ? at(rv.z, rv.px, rv.py) : -1;
            if (k >= 0) r!.g[k] = Z_DORMIR;
            rehacerNotas(rv.z, rv.px, rv.py);
            rv.res = 0;
            rv.t = Z_DORMIR;
            rv.dia = day;
            nuevas.push(rv);
            continue;
          }
        }
        const b = mejor(t);
        if (!b) break;
        poner(b.z, b.px, b.py, t, b.n[1], b.n[2]);
        nuevas.push(this.zonas[this.zonas.length - 1]);
      }
    }
    // 5. La reserva de crecimiento: la mejor parcela para dormir que queda (el fantasma de lo próximo).
    if (!this.zonas.some((zo) => zo.res === 1)) {
      const b = mejor(Z_DORMIR);
      if (b) poner(b.z, b.px, b.py, Z_DORMIR, b.n[1], b.n[2], true);
    }
    this.reindex();

    // 6. Lo que se dice: la primera vez, cuando crece y cuando baja a otro nivel.
    const sigs2 = this.zonas.map((zo) => `${zo.z},${zo.px},${zo.py},${zo.t},${zo.res}`).join(";");
    const cambio = sigs !== sigs2;
    if (!(this.hitos & H_PRIMERO) && this.zonas.length > 1) {
      this.hitos |= H_PRIMERO;
      for (const zo of this.zonas) this.niveles.add(zo.z);
      dichas.push(PLANO.primero);
    } else if (nuevas.length && antes > 0) {
      const z2 = nuevas.find((zo) => !this.niveles.has(zo.z));
      if (z2) dichas.push(PLANO.nivel(z2.z));
      else dichas.push(PLANO.crece(nuevas[0].t, nuevas.length));
    }
    for (const zo of this.zonas) this.niveles.add(zo.z);
    if (dichas.length) sim.say(dichas[0]);
    return cambio;
  }

  // ---------------------------------------------------------------- órdenes y carta

  /** ⊘ Aquí no / Permitir sobre la parcela de `pos` (el núcleo no se veta), y ↺ Rehacer. */
  orden(act: string, pos: number): void {
    if (act === "rehacer") {
      this.zonas = [];
      this.reindex();
      this.generar();
      this.sim.say(PLANO.rehecho);
      return;
    }
    const p = this.parcela(pos);
    if (!p || Math.abs(p.px) > 31 || Math.abs(p.py) > 31) return;
    if (p.px === 0 && p.py === 0 && p.z === this.sim.map.zOf(this.nucleo)) return;
    const k = clave(p.z, p.px, p.py);
    // Z1 (decisión "Zonas del jugador, tramo Z1"): con las zonas instaladas, ⊘ Aquí no pone la parcela entera en la
    // zona Aquí no del jugador (la misma que la de las obras y la de la tira 🗺 Zonas: un solo "Aquí no"); los vetos de
    // antes siguen valiendo y Permitir los quita de las dos partes.
    const m = this.sim.map;
    const x0 = m.xOf(this.nucleo) + p.px * PARCELA - MITAD,
      y0 = m.yOf(this.nucleo) + p.py * PARCELA - MITAD;
    const zh = this.zonasHook;
    if (act === "noaqui") {
      if (this.vetos.has(k)) return;
      if (!(zh !== null && zh.noAqui(p.z, x0, y0, x0 + PARCELA - 1, y0 + PARCELA - 1, true))) this.vetos.add(k);
      this.generar();
      this.version++;
    } else if (act === "permitir") {
      const z1 = zh !== null && zh.noAqui(p.z, x0, y0, x0 + PARCELA - 1, y0 + PARCELA - 1, false);
      if (!this.vetos.delete(k) && !z1) return;
      this.version++;
    }
  }

  /** Respuesta a la carta de mudar el núcleo (Sí: el plano crece desde el fuego nuevo; No: sigue donde estaba). */
  onChoose(card: number, option: number): void {
    if (card !== this.card || card < 0) return;
    this.card = -1;
    const to = this.cardPos;
    this.cardPos = -1;
    const sim = this.sim;
    if (option === 0 && to >= 0 && sim.map.tiles[to] === Tile.Hearth) {
      this.mudar(to, true);
      this.noNucleo = -1;
      if (!(this.hitos & H_NUCLEO)) this.hitos |= H_NUCLEO;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 1, x: PLANO.nucleo.cronica(nivelNombre(sim.map.zOf(to))) });
      this.generar();
    } else this.noNucleo = to;
    this.version++;
  }

  // ---------------------------------------------------------------- guardado

  serialize(): ArrayBuffer {
    const o: SavedBlock = {
      v: FORMAT,
      nucleo: this.nucleo,
      fuego: this.fuego ? 1 : 0,
      zonas: this.zonas.map((zo) => [zo.z, zo.px, zo.py, zo.t, zo.c1, zo.c2, zo.dia, zo.res]),
      vetos: [...this.vetos].sort((a, b) => a - b),
      card: this.card,
      cardPos: this.cardPos,
      noNucleo: this.noNucleo,
      hitos: this.hitos,
      niveles: [...this.niveles].sort((a, b) => a - b),
    };
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(buf: ArrayBuffer): void {
    const o = parsePlanoBlob(buf);
    const m = this.sim.map;
    const ok = (i: number) => Number.isInteger(i) && i >= 0 && i < m.size;
    this.nucleo = ok(o.nucleo) ? o.nucleo : -1;
    this.fuego = o.fuego === 1;
    const int = (v: unknown) => (Number.isInteger(v) ? (v as number) : 0);
    this.zonas = o.zonas
      .filter((r) => Array.isArray(r) && r.length >= 8 && int(r[3]) >= Z_NUCLEO && int(r[3]) <= Z_CURAR && int(r[0]) >= 0 && int(r[0]) < m.d && Math.abs(int(r[1])) <= 31 && Math.abs(int(r[2])) <= 31)
      .map((r) => ({ z: int(r[0]), px: int(r[1]), py: int(r[2]), t: int(r[3]) as Zona, c1: int(r[4]) as Causa, c2: int(r[5]) as Causa, dia: int(r[6]), res: r[7] === 1 ? 1 : 0 }));
    this.vetos = new Set(o.vetos.filter((k) => Number.isInteger(k)));
    this.card = o.card;
    this.cardPos = ok(o.cardPos) ? o.cardPos : -1;
    this.noNucleo = ok(o.noNucleo) ? o.noNucleo : -1;
    this.hitos = o.hitos | 0;
    this.niveles = new Set(o.niveles.filter((z) => Number.isInteger(z)));
    this.reindex();
    // R de la ventana (no se guarda): el de la población no se sabe aquí; el de las zonas sí.
    this.R = R_BASE;
    for (const zo of this.zonas) this.R = Math.max(this.R, Math.abs(zo.px), Math.abs(zo.py));
  }

  /** R de la ventana de la última pasada (para la prueba de costo). */
  radio(): number {
    return this.R;
  }
}

/** Valida un bloque "plano" (lanza si está dañado). */
export function parsePlanoBlob(buf: ArrayBuffer): SavedBlock {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedBlock>;
  if (!o || typeof o !== "object" || o.v !== FORMAT) throw new Error("bloque del plano inválido");
  const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);
  return {
    v: FORMAT,
    nucleo: num(o.nucleo, -1),
    fuego: num(o.fuego, 0),
    zonas: arr<number[]>(o.zonas),
    vetos: arr<number>(o.vetos),
    card: num(o.card, -1),
    cardPos: num(o.cardPos, -1),
    noNucleo: num(o.noNucleo, -1),
    hitos: num(o.hitos, 0),
    niveles: arr<number>(o.niveles),
  };
}

/** Instala el plano: la pasada del día, la orden "plano", la carta del núcleo, el gancho y el bloque de guardado. */
export function installPlano(sim: Sim, st: SystemsState): Plano {
  const pl = new Plano(sim);
  modules.set(sim, pl);
  const blob = sim.restoreBlobs?.[PLANO_BLOB];
  if (blob) {
    pl.restore(blob);
    delete sim.restoreBlobs![PLANO_BLOB];
  }
  st.planoHook = (tipo, i) => pl.valor(tipo, i);
  // El sitio ideal (sitio.ts) dice la zona en la causa del sitio.
  st.planoCausaHook = (tipo, i) => pl.causa(tipo, i) ?? "";
  const vi = vistaOf(sim);
  if (vi) vi.planoHook = (tipo, i) => pl.valor(tipo, i);
  sim.onCommand("plano", (_s, c: Command) => {
    if (c.type !== "plano" || !["noaqui", "permitir", "rehacer"].includes(c.act)) return;
    if (c.act !== "rehacer" && !(Number.isInteger(c.pos) && c.pos >= 0 && c.pos < sim.map.size)) return;
    pl.orden(c.act, c.pos);
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") pl.onChoose(c.card, c.option);
  });
  sim.addSystem({ name: "plano", period: TICKS_PER_DAY, offset: (TICKS_PER_DAY - PLANO_TICK) % TICKS_PER_DAY, run: () => void pl.generar() });
  sim.saveHooks.set(PLANO_BLOB, () => pl.serialize());
  return pl;
}

/** Z1 (src/core/zonas/index.ts): lo que el plano lee de las zonas del jugador. */
export interface ZonasPlano {
  /** ¿Hay alguna zona de suelo del jugador? (sin ninguna, la pasada no pregunta casilla por casilla) */
  hay(): boolean;
  /** La zona del jugador en la casilla (null: ninguna). */
  zonaEn(i: number): "huerto" | "noaqui" | "nopasar" | "adentro" | null;
  /** ⊘ Aquí no (on) o Permitir sobre un rectángulo del nivel z. false si no cupo o no cambió nada. */
  noAqui(z: number, x0: number, y0: number, x1: number, y1: number, on: boolean): boolean;
}
