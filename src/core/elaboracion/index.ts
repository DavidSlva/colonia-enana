/**
 * Fase 6g, tramo 1: "Hecho a mano", herramientas y recipientes (cimiento 21; "Elaboración" y fichas G1–G13 en
 * docs/diseno.md; decisión del 2026-12-19 en docs/decisiones.md).
 *
 * - PIEZAS: cada herramienta (pico, lanza, azada, hoz, percutor, arpón, cesto) es una pieza con forma, material, grado,
 *   desgaste, autor, año y los seis puntos de mano que la hicieron (así la tarjeta dice sus dos causas y la que restó
 *   sin mentir: `calidad.ts`). Están en la mano de alguien (`mano[a]`) o en la REPISA (holder = -1). Son pocas (una por
 *   trabajador y repuesto): arreglos tipados que crecen, sin objetos por pieza.
 * - LA MANO: al tomar un trabajo (el gancho de velocidad de stoneage.ts), quien necesita la herramienta de su oficio la
 *   cambia en la repisa si la suya es de otro oficio (sin caminar: como hoy). Trabajando la gasta; en "por romperse"
 *   avisa y la colonia la ata de nuevo (dos veces como mucho); rota, deja resto y se repone.
 * - LA RESERVA (S2): una herramienta por trabajador de cada oficio que la usa (el último oficio con herramienta de cada
 *   adulto) más una cada cinco, con el ajuste de tres niveles. La talla el que tiene artesanía junto al fuego o en el
 *   rincón de tallado (JOB_CARVE de stoneage.ts), lo que más falta primero, con la piedra que escoge sola (G1, G13).
 * - LAS VASIJAS (G6): pilas por grado (no piezas), hechas en tandas de 3 en la FOSA de cocción (JOB_COCER) por quien
 *   tenga artesanía, cuando la despensa las pide (lo crudo ÷ 25, la capacidad de la 6e). Se rompen (vista.ts) y dejan
 *   tiestos; molidos, los tiestos son chamota (material escogido).
 * - Objetos de casilla (vista.ts): repisa (n = nivel de 0 a 4), fosa (n = 1 si humea), tiestos (n = cuántos).
 *
 * Determinismo: azar de sim.stream("elaboracion"); colonos y piezas en orden de índice; enteros. Estado en el bloque
 * "elaboracion" (JSON, ELAB_FORMAT). Una partida vieja sin bloque migra `toolDur` y `tools` de la piedra (regla 17).
 * Costo: nada por tick salvo el gancho de velocidad (O(piezas en la repisa) al cambiar de herramienta); la reserva se
 * recalcula en la pasada de cada ELAB_PERIOD ticks.
 */
import { Activity, Tier } from "../agents";
import { ELDER_AGE } from "../people/life";
import { People } from "../people";
import { Mark, Tile } from "../map";
import type { Command, Sim } from "../sim";
import type { SystemsState } from "../systems/state";
import { HechoTipo } from "../cronica/api";
import { TICKS_PER_DAY, dateOf } from "../calendar";
import { cancelJob } from "../systems/jobs";
import { stoneAgeOf, stoneAgeSystemOf } from "../systems/stoneage";
import { obrasOf } from "../systems/obras";
import { huertosOf } from "../systems/huertos";
import { vistaOf, VASIJA_CAP, VASIJAS_MAX, OBJ_VASIJAS, OBJ_FOSA, OBJ_REPISA, OBJ_TIESTOS, OBJ_BANCO, OBJ_LASCAS, OBJ_TINA, OBJ_TELAR, OBJ_MUEBLE, OBJ_NICHO, type Objeto } from "../systems/vista";
import { TallerTipo, TallerGrado } from "../../content/obras";
import { aguaOf } from "../systems/agua";
import { climateOf } from "../systems/clima";
import { sociedadOf } from "../sociedad";
import { lenguaOf } from "../idioma";
import { eventsOf } from "../events";
import { hashString } from "../rng";
import {
  JOB_CARVE, JOB_COCER, JOB_COSECHAR, JOB_ESCARDAR, JOB_FISH, JOB_FORAGE, JOB_HUNT, JOB_SEMBRAR, JOB_POZO, JOB_ACEQUIA,
} from "../systems/worktypes";
import { SKILL_ARTESANIA as ARTESANIA } from "../systems/worktypes";
import { TOOL_DURABILITY, TOOL_SPEED_PCT, TOOL_STONE } from "../systems/tuning";
import {
  ELAB, FORMAS, Forma, GRADOS, Grado, HERR_PUNTOS, MATERIALES, MAT_ARCILLA, MAT_BARRO, MAT_CHAMOTA, MAT_FIBRA, MAT_HUESO,
  MAT_PIEDRA, MAT_PIEL, MAT_MIMBRE, MAT_CUERO, MAT_TELA, OFICIOS, NUM_FORMAS, NUM_PTS, NUM_FAM, PTS_ANIMO, PTS_COSTUMBRE, PTS_HERR, PTS_LUGAR, PTS_MAT,
  PTS_NIVEL, PTS_SUERTE, SIN_HERR, Tinte, TITULOS, COSTUMBRE_TITULO, MOTIVOS, MANO_HASTA, PTS_MANO, MANO_PTS, MANO_PIEZAS,
  gradoDe, nombrePieza, tramoDe, valeCambiar, escalonHerramienta,
} from "../../content/formas";
import { Autonomia } from "../../content/obras";
import { gradoDe6, porque, puntosAnimo, puntosCostumbre, suerte, type CausaCtx } from "./calidad";
import { EstadoOficios, oficiosDia, responderMaterial, mueblesDe, cuadrarMantas, TINA_DIAS } from "./oficios";
import { ARMAS_DESDE, Arma, placaVista, armaDe, ABRIGO_BLANCO_PIELES, ABRIGO_BLANCO_PTS, FORMA_TROFEO, MAT_PIEL_BLANCA, MAT_RESTOS_GRANDE, PIEZAS_CRIATURA, raspadurasDe, TROFEO_RASPA } from "../../content/formas";
import { instalarArmas, ARMERO, FAM_ARMAS } from "./armas";
import { OBJ_ARMERO } from "../systems/vista";

export const ELAB_BLOB = "elaboracion";
/**
 * 3 desde el tramo 3 (ocho puntos: la mano encendida; las obras a la vista; mano y días de ánimo); 2 desde el tramo 2
 * (siete puntos, al cinto y en el cuerpo, costumbre, piezas con nombre, cuerda, encargos). El 1 y el 2 cargan.
 */
export const ELAB_FORMAT = 4;
/** Cada cuánto corre la pasada (reserva, trabajos de tallar y cocer, avisos). */
export const ELAB_PERIOD = 100;
/** Una piedra escogida es rara en este lugar si la colonia cavó menos de esto (G13). */
export const RARA_MIN = 20;
/** Ticks de una tanda de 3 vasijas en la fosa. */
export const COCER_TICKS = 300;
export const TANDA = 3;
/** Tandas de barro por casilla de arcilla cavada. */
export const TANDAS_POR_ARCILLA = 2;
/** Ticks que humea la fosa después de una tanda. */
const FOSA_HUMO = TICKS_PER_DAY / 2;
/** Atar de nuevo: vuelve al 85 % del máximo y el máximo baja al 90 %; como mucho dos veces (G2). */
const ATAR_VUELVE = 85, ATAR_MAX = 90, ATAR_VECES = 2;
/** Tramos de desgaste: lo que queda (%) desde donde empieza cada uno (nuevo, usado, gastado, por romperse). */
const TRAMO_DESDE = [75, 40, 15];
/** Días bajo la mitad de la reserva antes del aviso, y días con la repisa sin picos para el hecho de la crónica. */
const FALTA_DIAS = 3, VACIA_DIAS = 10;
/**
 * Arreglo de la batería lenta tras la 6g (decisiones 2026-12-19, "La 6g y la comida"): con menos piedra que esto (más
 * la de la pieza) solo se talla la primera de cada oficio; las demás esperan a que sobre (la piedra es también la de
 * los bancales y la hoguera, y en la selva casi no hay).
 */
export const PIEDRA_PISO = 6;

const FL_PULIDA = 1, FL_ATAR = 2, FL_AVISADA = 4, FL_EXPEDICION = 8, FL_AJENA = 16, FL_RESINA = 32, FL_FIRMA = 64, FL_LIBRE = 128;
const H_FINA = 1, H_MAESTRO = 2, H_ODRE = 4, H_ABRIGO = 8, H_CANASTO = 16, H_VASIJA = 32, H_MANO = 64;
/** Bit de "ya hay una con nombre por ser la primera de su forma" (bits 8 en adelante, uno por forma). */
const H_PRIMERA = (f: number) => 1 << (8 + f);
/** Dónde está una pieza que no lleva nadie: -1 en la repisa; MUEBLE en su lugar del mapa (el banco). */
export const MUEBLE = -2;
/** Tramo 3: a la vista en el taller (la obra del arrebato, la pieza de prueba): no se presta, no se gasta, no cuenta. */
export const EXPUESTA = -3;
/**
 * Mano encendida (regla 6, S6): días seguidos de ánimo alto (≥ MANO_ANIMO) tallando antes de que pueda encenderse, la
 * probabilidad por día (por mil, más por punto de costumbre) y cuánto dura sin usarla.
 */
const MANO_DIAS = 3, MANO_ANIMO = 40, MANO_PM = 40, MANO_PM_COST = 20, MANO_DURA = TICKS_PER_DAY * 8;
/** Aprendiz (E10): nivel de quien sabe "lo fino", cuánto espera la carta si se dice que no, y lo que juega un niño. */
const APR_NIVEL = 5, APR_NO_TICKS = TICKS_PER_DAY * 112, JUEGO_MAX = 20, COSTUMBRE_DESDE_JUEGO = 20;
/** Pieza de prueba (E17): nivel y piezas de su familia para pedirla; un año de espera si falla o se dice que no. */
const PRUEBA_NIVEL = 12, PRUEBA_PIEZAS = 60, PRUEBA_NO_TICKS = TICKS_PER_DAY * 112;
/** Tramo 2: cuerda que se trenza de un haz de tallos; rollos que se quieren a mano (más uno por nasa y por pozo). */
const CUERDA_POR_HAZ = 2, CUERDA_BASE = 2;
/** Años antes de ser mayor desde los que la colonia ya le guarda una piel suelta (pielPiso). */
const PIEL_ANTES = 10;

/** Pozal (G7): sacadas de agua que aguanta (una por bebedor y día) y la piel que pide uno nuevo. */
const POZAL_DUR = 120;
/** Encargos abiertos como mucho por ciudad (regla 15). */
export const ENCARGOS_MAX = 3;
/** Banco de trabajo: piedras que pide y piezas hechas en un taller sin banco antes de pedirlo (carta). */
const BANCO_PIEDRA = 3, BANCO_PIDE = 6;
/** Un año sin volver a pedir el banco si se dijo que no. */
const BANCO_NO_TICKS = TICKS_PER_DAY * 112;
/** Un abrigo se gasta un punto por día de uso en la estación fría (dura un par de inviernos). */
const ABRIGO_DUR = 160;
/** Ficha G32: telas sueltas que lleva un abrigo de tela (como las dos pieles del de piel). */
export const ROPA_TELAS = 2;
/** Lo que gana un aprendiz que talla mientras alguien 5 niveles mejor talla también (regla 12b), en experiencia. */
const APRENDIZ_XP = 6, APRENDIZ_DIF = 5;

/** Reserva: familias con ajuste (0 herramientas, 1 vasijas) y niveles (0 poco, 1 justo, 2 de sobra). */
export const FAM_HERR = 0, FAM_VASIJAS = 1;

/** Un encargo (regla 15, S5): qué forma, de qué material (-1 el común), para quién (-1 nadie) y si "lo mejor". */
export interface Encargo {
  f: number;
  mat: number;
  para: number;
  mejor: boolean;
  /** Tick en que se pidió. */
  t: number;
}

/** El nombre de una pieza con nombre (regla 8): palabra en la lengua, su traducción y por qué tiene nombre. */
interface NombrePieza {
  w: string;
  g: string;
  /** "maestro", "primera", "obra". */
  por: string;
}

/** La forma que pide un trabajo (-1 si ninguna). La lanza, el arpón y el cesto solo si se sabe usarlos. */
export function formaDeTrabajo(kind: number): number {
  switch (kind) {
    case Mark.Dig:
    case Mark.Stair:
    case JOB_POZO:
    case JOB_ACEQUIA:
      return Forma.Pico;
    case JOB_HUNT:
      return Forma.Lanza;
    case JOB_SEMBRAR:
    case JOB_ESCARDAR:
      return Forma.Azada;
    case JOB_COSECHAR:
      return Forma.Hoz;
    case JOB_CARVE:
      return Forma.Percutor;
    case JOB_FISH:
      return Forma.Arpon;
    case JOB_FORAGE:
      return Forma.Cesto;
  }
  return -1;
}

/** Lo que se ve de la herramienta en la mano (A_GEAR, sin la mano): tinte, brillo, tramo y atada. */
export interface GearVista {
  forma: number;
  tinte: number;
  /** 0 nada, 1 fino, 2 de maestro, 3 obra. */
  brillo: number;
  tramo: number;
  atada: boolean;
  pulida: boolean;
  /** Tramo 3: la mano encendida (chispa dorada en la mano). */
  encendida?: boolean;
}

/** La tarjeta de una pieza (ficha y mano). */
export interface PiezaVista {
  /** "Pico de cuarcita · bueno • · usado". */
  l1: string;
  /** La línea del porqué. */
  porque: string;
  /** "Hecho por Orla, año 3" / "De las que trajo la expedición". */
  hecho: string;
  /** "Lleva: pico de cuarcita, bueno, de Orla (usado)". */
  lleva: string;
  /** Lo que le queda (%) y su tramo (0..3), para la barra de cuatro tramos. */
  pct: number;
  tramo: number;
  atadas: number;
  grado: number;
  /** Tramo 2: el nombre en la lengua con su traducción (si es pieza con nombre), su dueño, la marca y el estilo. */
  nombre?: string;
  dueno?: string;
  /** Marca del autor: 25 bits (5 × 5, fila por fila) del glifo, si va firmada. */
  marca?: number;
  estilo?: string;
  /** Lo demás que se dice: la resina del mango. */
  extra?: string;
}

/** Tarjeta de un objeto de la elaboración (repisa, fosa, tiestos, vasijas), con el chip de la reserva si tiene. */
export interface ElabTarjeta {
  titulo: string;
  lineas: string[];
  /** Línea en amarillo (aviso), o "". */
  aviso: string;
  /** Familia de la reserva y su nivel (0..2), si se ajusta aquí. */
  reserva?: { fam: number; nivel: number; porque: string };
  /** Fase 9, tramo 9c: "Armar a todos" en el estante de armas (lo decide el jugador), con lo que cuesta. */
  armar?: { on: boolean; porque: string };
  /** La mejor pieza (su porqué). */
  mejor?: string;
  /** Tramo 2: los encargos abiertos (texto) y lo que se puede encargar aquí (tres toques). */
  encargos?: string[];
  encargar?: EncargarVista;
}

/** Una familia de la pestaña "Hecho a mano" (tramo 3). */
export interface HechoFamilia {
  fam: number;
  n: number;
  /** Cuántas de cada tramo de calidad: tosco, común, bueno, fino, de maestro (con las obras). */
  grados: number[];
  reserva?: { hay: number; pide: number; nivel: number };
  formas: { nombre: string; n: number }[];
  nombres: { w: string; g: string; pieza: string; de: string }[];
}
export interface HechoVista {
  familias: HechoFamilia[];
  oficios: string[];
  estilo: string;
}

/** Lo que muestra el "Encargar" de la repisa (S5): formas (ocho como mucho), materiales (cuatro) y para quién. */
export interface EncargarVista {
  formas: { f: number; nombre: string; falta: number }[];
  mats: { m: number; nombre: string; n: number; rara: boolean }[];
  personas: { pid: number; nombre: string }[];
  lleno: boolean;
}

/**
 * Fase 9, tramo 9c: lo que la elaboración le pide a las armas (src/core/elaboracion/armas.ts, `Armas`), sin importar
 * su clase (así index.ts no depende de ella para los tipos).
 */
export interface ArmasElab {
  aHacer(): number;
  material(f: number, elegirPiedra: (need: number) => number): number;
  run(): void;
  tarjeta(): ElabTarjeta;
  ficha(a: number): string;
  nivel(n: number): void;
  /** La mano del 3D cuando se arma (A_GEAR con el arma, la rodela y el casco); 0 si no lleva nada. */
  gear(a: number): number;
}

interface SavedElab {
  v: number;
  /** Piezas: [forma, mat, grado, flags, dur, max, atadas, autor, tick, holder, herrG, p0..p5] por pieza viva. */
  p: number[][];
  oficio: number[];
  /** Formas que usó cada colono hoy y ayer (bits); faltan en bloques de la primera versión de esta fase. */
  usa?: number[];
  demanda?: number[];
  usado: number[];
  vasijas: number[];
  /** Lote de cada grado de vasija: [p0..p5, autor, tick, mat] o []. */
  lotes: number[][];
  tiestos: number;
  nivel: number[];
  hitos: number;
  faltaDias: number;
  vaciaDias: number;
  vaciaDicha: number;
  rarasDichas: number;
  fosaHasta: number;
  diaAviso: number;
  // ---- FORMAT 2 (tramo 2); faltan en los bloques de FORMAT 1.
  /** Por pieza viva, en el mismo orden que `p`: [sitio, nid]. */
  px?: number[][];
  /** Por colono: pieza al cinto, en el cuerpo y si el odre está lleno (índices de `p`, -1). */
  cinto?: number[];
  ropa?: number[];
  odre?: number[];
  /** Costumbre: [persona, piezas por familia…]. */
  cost?: number[][];
  nombres?: [number, string, string, string][];
  nextNid?: number;
  cuerda?: number;
  /** Pozales: [casilla del pozo, lo que le queda]. */
  pozales?: number[][];
  encargos?: Encargo[];
  bancoCard?: number;
  bancoNo?: number;
  bancoSi?: number;
  sinBanco?: number;
  /** El primer objeto de cada forma (Libro de inventos): [forma, autor, tick, palabra, traducción]. */
  primeros?: [number, number, number, string, string][];
  // ---- FORMAT 3 (tramo 3); faltan en los bloques de FORMAT 1 y 2.
  /** Mano encendida: [persona, piezas que le quedan, hasta qué tick]; días seguidos de ánimo alto: [persona, días]. */
  mano?: number[][];
  manoDias?: number[][];
  /** Obras del arrebato (`st.artifacts` del director) que ya son piezas. */
  obrasN?: number;
  /** E10 y E17: [aprendiz, maestro]; la carta; [maestro, aprendiz] de la carta; hasta cuándo no; maestros [persona, familia]; [quien hace la prueba, carta, candidato]; esperas [persona, tick]. */
  apr?: number[][];
  aprCard?: number;
  aprPar?: number[];
  aprNo?: number;
  mtros?: number[][];
  prueba?: number[];
  pruebaNo?: number[][];
  /** Fase 9, tramo 9c (dentro del FORMAT 4, opcional): [nivel de la reserva de armas, armar a todos]; falta = [1, 0]. */
  arm?: number[];
  /** Ranuras libres entre piezas vivas: cuántas filas de `p` van antes de cada una (solo si hay; guardar y seguir). */
  lib?: number[];
  /** FORMAT 4 (E5 a E8): el estado de los oficios (EstadoOficios.toJSON) y las esperas de la carta de piedra buena. */
  of?: number[];
  ofNo?: number[][];
  lascas?: number;
  humedoDia?: number;
  abrigoDia?: number;
  dotacion?: number;
}

const modules = new WeakMap<Sim, Elaboracion>();

/** La elaboración de una Sim (undefined sin registerSystems). */
export function elaboracionOf(sim: Sim): Elaboracion | undefined {
  return modules.get(sim);
}

export const firstName = (sim: Sim, pid: number) => (pid >= 0 ? (sim.names[pid] ?? "alguien").split(" ")[0] : "alguien");

export class Elaboracion {
  // ---------------------------------------------------------------- piezas (SoA)
  cap = 0;
  /** Ranuras usadas como máximo + 1. */
  n = 0;
  forma = new Uint8Array(0);
  mat = new Uint8Array(0);
  grado = new Uint8Array(0);
  flags = new Uint8Array(0);
  atadas = new Uint8Array(0);
  dur = new Uint16Array(0);
  max = new Uint16Array(0);
  autor = new Int32Array(0);
  tick = new Int32Array(0);
  /** Colono que la lleva, o -1 en la repisa. */
  holder = new Int32Array(0);
  /** Grado del percutor con que se talló (-1 sin percutor). */
  herrG = new Int8Array(0);
  pts = new Int8Array(0);
  /** Mueble: la casilla donde está (el banco; -1 si no es mueble). */
  sitio = new Int32Array(0);
  /** Id estable de la pieza con nombre (0 = sin nombre): el que usa la sociedad para el dueño y la herencia. */
  nid = new Int32Array(0);
  /** Por colono: pieza en la mano (-1) y último oficio con herramienta (forma + 1; 0 = ninguno). */
  mano = new Int32Array(0);
  oficio = new Uint8Array(0);
  /** Por colono: el odre al cinto y la ropa (-1), y si el odre va lleno (1). */
  cinto = new Int32Array(0);
  ropa = new Int32Array(0);
  odreLleno = new Uint8Array(0);
  /** Costumbre (regla 11): piezas hechas por familia, por persona (id de persona → NUM_FAM cuentas). */
  costumbre = new Map<number, number[]>();
  /** Nombres de las piezas con nombre, por id estable. */
  nombres = new Map<number, NombrePieza>();
  nextNid = 1;
  /** Rollos de cuerda (G10: intermedio sin grado). */
  cuerda = 0;
  /** Pozales (G7): casilla del pozo → lo que le queda. */
  pozales = new Map<number, number>();
  /** Encargos abiertos (S5), como mucho ENCARGOS_MAX. */
  encargos: Encargo[] = [];
  /** Carta del banco (id o -1), hasta cuándo no se pide, si se aceptó (1) y piezas hechas sin banco. */
  bancoCard = -1;
  bancoNo = -1;
  bancoSi = 0;
  sinBanco = 0;
  /** El primer objeto de cada forma hecho aquí (Libro de inventos). */
  primeros = new Map<number, { autor: number; tick: number; w: string; g: string }>();
  /** Lascas en el suelo del rincón (resto de lo que se rompió y de lo que se talla). */
  lascas = 0;
  humedoDia = -1;
  abrigoDia = -1;
  /** Tallas y atados terminados (sin guardar: solo se compara dentro de un mismo trabajo). */
  hechas = 0;
  /** Por colono: formas usadas hoy (bits 0..7) y ayer (bits 8..15). La reserva cuenta a quien usó cada forma. */
  usa = new Uint16Array(0);
  /** Media de quienes usan cada forma por día, en dieciseisavos (sube de golpe con el día de más uso y baja 1/24 por día). */
  demanda = new Int32Array(NUM_FORMAS);
  /** Piedra y arcilla usadas por material del mapa (lo que queda a mano es lo cavado menos esto). */
  usado = new Int32Array(64);
  /** Vasijas por grado, y el lote (puntos, autor, tick, material) del que salió la última de cada grado. */
  vasijas = [0, 0, 0, 0, 0, 0];
  lotes: number[][] = [[], [], [], [], [], []];
  tiestos = 0;
  /** Nivel de la reserva por familia (0 poco, 1 lo justo, 2 de sobra). */
  nivel = [1, 1];
  hitos = 0;
  faltaDias = 0;
  vaciaDias = 0;
  vaciaDicha = -1;
  rarasDichas = 0;
  fosaHasta = -1;
  diaAviso = -1;
  /** Tramo 3: mano encendida por persona (piezas que le quedan y hasta cuándo) y días seguidos de ánimo alto tallando. */
  encendida = new Map<number, { n: number; hasta: number }>();
  manoDias = new Map<number, number>();
  /** Cuántas obras del arrebato (`st.artifacts` del director) ya son piezas con nombre (la migración sigue desde aquí). */
  obrasN = 0;
  /** E10: aprendiz → maestro (personas); la carta abierta, para quién y hasta cuándo no se vuelve a pedir. */
  maestroDe = new Map<number, number>();
  aprCard = -1;
  aprPar: [number, number] = [-1, -1];
  aprNo = -1;
  /** E17: maestros nombrados (persona → familia), quien hará ahora su pieza de prueba y hasta cuándo espera cada uno. */
  maestros = new Map<number, number>();
  pruebaPid = -1;
  pruebaCard = -1;
  pruebaCand = -1;
  pruebaNo = new Map<number, number>();
  /** E5 a E8 (oficios.ts): la tina, el hilo, la tela, las mantas, los muebles y la carta de piedra buena. */
  of = new EstadoOficios();
  /** Fase 9, tramo 9c (armas.ts): el módulo de las armas, el nivel de su reserva y "Armar a todos" (lo decide el jugador). */
  armas: ArmasElab | null = null;
  /**
   * Fase 10, tramo 10a (src/core/metal): las herramientas de metal. `tomar(f)` gasta un lingote para la forma `f` y
   * devuelve su material (índice de MATERIALES) o -1 (se hace de piedra, como siempre); `refundir` recibe la que se
   * rompió; `extra` es la línea de su tarjeta. null (sin la fase 10): todo igual que antes.
   */
  metal: { tomar(f: number): number; refundir(mat: number, k: number): void; extra(mat: number): string | null; esMetal(mat: number): boolean } | null = null;
  /**
   * Fase 8e, tramo C5c (lo pone src/core/criaturas/piezas.ts): la materia de criatura guardada (`crianzaOf(sim).materia`)
   * por id de MATERIALES. Nulo sin las criaturas: entonces el abrigo y las armas salen de lo de siempre.
   */
  materiaCriatura: { hay(id: string): number; tomar(id: string, n: number): number } | null = null;
  nivelArmas = 1;
  armarTodos = false;
  /** Sube cuando cambia algo que la pantalla muestra. */
  version = 0;
  private rngE: ReturnType<Sim["stream"]> | null = null;
  private rngM: ReturnType<Sim["stream"]> | null = null;

  constructor(
    readonly sim: Sim,
    private readonly st: SystemsState,
  ) {}

  private rng(): ReturnType<Sim["stream"]> {
    return (this.rngE ??= this.sim.stream("elaboracion"));
  }

  // ---------------------------------------------------------------- arreglos

  private grow(min: number): void {
    if (this.cap >= min) return;
    const cap = Math.max(64, this.cap * 2, min);
    const g8 = (a: Uint8Array) => { const b = new Uint8Array(cap); b.set(a); return b; };
    const g16 = (a: Uint16Array) => { const b = new Uint16Array(cap); b.set(a); return b; };
    const g32 = (a: Int32Array, fill = 0) => { const b = new Int32Array(cap).fill(fill); b.set(a); return b; };
    this.forma = g8(this.forma);
    this.mat = g8(this.mat);
    this.grado = g8(this.grado);
    const fl = new Uint8Array(cap).fill(FL_LIBRE);
    fl.set(this.flags);
    this.flags = fl;
    this.atadas = g8(this.atadas);
    this.dur = g16(this.dur);
    this.max = g16(this.max);
    this.autor = g32(this.autor, -1);
    this.tick = g32(this.tick);
    this.holder = g32(this.holder, -1);
    const hg = new Int8Array(cap).fill(-1);
    hg.set(this.herrG);
    this.herrG = hg;
    const p = new Int8Array(cap * NUM_PTS);
    p.set(this.pts);
    this.pts = p;
    this.sitio = g32(this.sitio, -1);
    this.nid = g32(this.nid);
    this.cap = cap;
  }

  ensureAgents(n: number): void {
    if (this.mano.length >= n) return;
    const m = new Int32Array(n).fill(-1);
    m.set(this.mano);
    this.mano = m;
    const o = new Uint8Array(n);
    o.set(this.oficio);
    this.oficio = o;
    const u = new Uint16Array(n);
    u.set(this.usa);
    this.usa = u;
    const c = new Int32Array(n).fill(-1);
    c.set(this.cinto);
    this.cinto = c;
    const r = new Int32Array(n).fill(-1);
    r.set(this.ropa);
    this.ropa = r;
    const ol = new Uint8Array(n);
    ol.set(this.odreLleno);
    this.odreLleno = ol;
  }

  /** El hueco de la persona donde va una pieza de la forma `f`: la mano, el cinto o el cuerpo. */
  private hueco(f: number): Int32Array {
    return f === Forma.Odre ? this.cinto : f === Forma.Abrigo ? this.ropa : this.mano;
  }

  /** Una pieza nueva (en la repisa). */
  nueva(f: number, mat: number, g: number, pts: ArrayLike<number> | null, autor: number, flags: number, herrG: number): number {
    let k = -1;
    for (let i = 0; i < this.n; i++) if (this.flags[i] & FL_LIBRE) { k = i; break; }
    if (k < 0) {
      this.grow(this.n + 1);
      k = this.n++;
    }
    this.forma[k] = f;
    this.mat[k] = mat;
    this.grado[k] = g;
    this.flags[k] = flags & ~FL_LIBRE;
    this.atadas[k] = 0;
    const m = this.durMax(f, mat, g, (flags & FL_PULIDA) !== 0);
    this.max[k] = m;
    this.dur[k] = m;
    this.autor[k] = autor;
    this.tick[k] = this.sim.tick;
    this.holder[k] = -1;
    this.herrG[k] = herrG;
    this.sitio[k] = -1;
    this.nid[k] = 0;
    for (let j = 0; j < NUM_PTS; j++) this.pts[k * NUM_PTS + j] = pts ? (pts[j] ?? 0) : 0;
    this.version++;
    return k;
  }

  /** Pone en la mano de `a` una pieza (pruebas, demos y partidas armadas). Devuelve su índice. */
  dar(a: number, f: number, mat = f === Forma.Arpon ? MAT_HUESO : MAT_PIEDRA, g: number = Grado.Comun, flags = FL_EXPEDICION): number {
    this.ensureAgents(this.sim.agents.capacity);
    const h = this.hueco(f);
    const old = h[a];
    if (old >= 0) this.holder[old] = -1;
    const k = this.nueva(f, mat, g, null, -1, flags, -1);
    this.holder[k] = a;
    h[a] = k;
    return k;
  }

  /** Sin ninguna herramienta (pruebas y partidas armadas): la colonia talla las que pide la reserva. */
  vaciar(): void {
    for (let k = 0; k < this.n; k++) this.flags[k] = FL_LIBRE;
    this.n = 0;
    this.mano.fill(-1);
    this.cinto.fill(-1);
    this.ropa.fill(-1);
    this.version++;
  }

  /** Pierde la pieza que lleva `a` (el arpón que se llevó un pez grande). */
  perder(a: number): void {
    const k = this.piezaDe(a);
    if (k < 0) return;
    // Tramo 3: perder una pieza con nombre es un hecho y le duele a su dueño (como romperla).
    const nm = this.nid[k] ? this.nombres.get(this.nid[k]) : undefined;
    if (nm) {
      const sim = this.sim;
      const pid = sim.agents.nameId[a];
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid, s: `pieza:perdida:${FORMAS[this.forma[k]].id}`, s2: nm.w, x: ELAB.cronicaNombrePerdida(nombrePieza(this.forma[k], this.mat[k], (this.flags[k] & FL_PULIDA) !== 0), nm.w, sim.names[pid] ?? "Alguien") });
      sim.people?.addThought(pid, "pieza_perdida");
    }
    this.quitar(k);
  }

  private quitar(k: number): void {
    const a = this.holder[k];
    const h = this.hueco(this.forma[k]);
    if (a >= 0 && a < h.length && h[a] === k) h[a] = -1;
    if (this.nid[k]) sociedadOf(this.sim)?.quitar(this.nid[k]);
    if (this.forma[k] === Forma.Banco && this.sitio[k] >= 0) vistaOf(this.sim)?.quitarEn?.(this.sitio[k], OBJ_BANCO);
    if (this.forma[k] >= Forma.Mesa && this.holder[k] === MUEBLE && this.sitio[k] >= 0) vistaOf(this.sim)?.quitarEn?.(this.sitio[k], OBJ_MUEBLE);
    this.flags[k] = FL_LIBRE;
    this.holder[k] = -1;
    this.sitio[k] = -1;
    this.nid[k] = 0;
    while (this.n > 0 && this.flags[this.n - 1] & FL_LIBRE) this.n--;
    this.version++;
  }

  /** Duración de una pieza nueva: la de siempre × grado × material × pulida (×1,5, G12). */
  durMax(f: number, mat: number, g: number, pulida: boolean): number {
    // La azada y la hoz cortan tierra y tallo, no roca: duran el doble (si no, el granjero que trabaja todo el día la
    // rompería en tres días). El cesto, la mitad (la fibra se deshace).
    const base =
      f === Forma.Cesto ? TOOL_DURABILITY / 2
      : f === Forma.Azada || f === Forma.Hoz ? TOOL_DURABILITY * 2
      : f === Forma.Odre ? 40 // sorbos de un día (se rellena en el agua)
      : f === Forma.Abrigo ? ABRIGO_DUR
      : f === Forma.Banco ? 60000
      : f >= ARMAS_DESDE ? (armaDe(f)?.dura ?? TOOL_DURABILITY)
      : TOOL_DURABILITY;
    let d = Math.floor((base * GRADOS[g].dura * (MATERIALES[mat]?.dura ?? 100)) / 10000);
    if (pulida) d = Math.floor((d * 3) / 2);
    if (f === Forma.Banco) d = 60000;
    return Math.max(1, Math.min(65535, d));
  }

  vivas(): number {
    let c = 0;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE)) c++;
    return c;
  }

  /** Tramo de desgaste (0 nuevo, 1 usado, 2 gastado, 3 por romperse). */
  tramo(k: number): number {
    const pct = Math.floor((this.dur[k] * 100) / Math.max(1, this.max[k]));
    return pct > TRAMO_DESDE[0] ? 0 : pct > TRAMO_DESDE[1] ? 1 : pct > TRAMO_DESDE[2] ? 2 : 3;
  }

  /** ¿La pieza ya no tiene arreglo y cuenta como faltante (por romperse y atada dos veces, o sin quien la ate)? */
  private condenada(k: number): boolean {
    return this.tramo(k) === 3 && (this.atadas[k] >= ATAR_VECES || !this.sabeReparar(k));
  }

  private sabeReparar(k: number): boolean {
    if (this.flags[k] & FL_AJENA) return false;
    const key = FORMAS[this.forma[k]]?.clave ?? "tallar";
    return this.sim.saber?.unlocked(key) ?? true;
  }

  // ---------------------------------------------------------------- la mano

  /** La pieza que lleva el colono `a` (-1). */
  piezaDe(a: number): number {
    return a >= 0 && a < this.mano.length ? this.mano[a] : -1;
  }

  /** ¿Lleva una herramienta de la forma `f` que no está por romperse? */
  lleva(a: number, f: number): boolean {
    const k = this.piezaDe(a);
    return k >= 0 && this.forma[k] === f && this.tramo(k) < 3;
  }

  /** ¿La lleva, aunque esté por romperse? */
  tiene(a: number, f: number): boolean {
    const k = this.piezaDe(a);
    return k >= 0 && this.forma[k] === f;
  }

  /** Lo que se ve de su herramienta (null si no lleva). */
  gear(a: number): GearVista | null {
    const k = this.piezaDe(a);
    if (k < 0) return null;
    const g = this.grado[k];
    const pulida = (this.flags[k] & FL_PULIDA) !== 0;
    return {
      forma: this.forma[k],
      tinte: pulida ? Tinte.Pulida : MATERIALES[this.mat[k]]?.tinte ?? Tinte.Ninguno,
      brillo: g === Grado.Fino ? 1 : g === Grado.Maestro ? 2 : g === Grado.Obra ? 3 : 0,
      tramo: this.tramo(k),
      atada: this.atadas[k] > 0,
      pulida,
      encendida: this.encendida.has(this.sim.agents.nameId[a]),
    };
  }

  /**
   * El gancho de velocidad (stoneage.ts → refreshSpeed): el colono `a` va a trabajar en un trabajo de tipo `kind`.
   * Toma la herramienta de su oficio de la repisa si la suya es de otro; trabajando la gasta. Devuelve la velocidad.
   */
  speed(a: number, kind: number, v: number): number {
    const f = formaDeTrabajo(kind);
    if (f < 0) return v;
    const sim = this.sim;
    const ag = sim.agents;
    this.ensureAgents(ag.capacity);
    if (f === Forma.Arpon && sim.saber && !sim.saber.unlocked("arpon")) return v;
    if (ag.tier[a] === Tier.Detailed) {
      this.oficio[a] = f + 1;
      this.usa[a] |= 1 << f;
    }
    let k = this.mano[a];
    // Salas equipadas, parte 3 ("Mejorar hasta el Asentamiento"): desde "Hacen mucho" cada uno cambia la suya por una
    // mejor de la repisa (un escalón más, el metal, o dos grados mejor: `valeCambiar`), como las armas; la suya vuelve
    // a la repisa para quien la necesite. En "Lo básico solos" se espera a que se rompa, como siempre.
    if (k >= 0 && this.forma[k] === f && (obrasOf(sim)?.autonomia ?? 0) >= Autonomia.Mucho) {
      const r = this.mejorRepisaPropia(f, ag.nameId[a]);
      if (r >= 0 && this.tramo(r) < 3 && valeCambiar({ esc: escalonHerramienta(this.mat[r]), g: this.grado[r] }, { esc: escalonHerramienta(this.mat[k]), g: this.grado[k] })) {
        this.holder[k] = -1;
        this.holder[r] = a;
        this.mano[a] = r;
        k = r;
        this.version++;
      }
    }
    if (k < 0 || this.forma[k] !== f) {
      const r = this.mejorEnRepisa(f, ag.nameId[a]);
      if (r >= 0) {
        if (k >= 0) this.holder[k] = -1;
        this.holder[r] = a;
        this.mano[a] = r;
        k = r;
        this.version++;
      } else if (k >= 0 && this.forma[k] !== f) {
        // No hay de la suya: deja igual la de otro oficio en la repisa (si no, se la guardaba mientras otro la buscaba:
        // la azada de quien se fue a cavar dejaba al que siembra sin ella, y el bancal al 75 %).
        this.holder[k] = -1;
        this.mano[a] = -1;
        this.version++;
        k = -1;
      }
    }
    if (k < 0) return v;
    if (ag.activity[a] === Activity.Working) {
      this.gastar(k, a);
      // G11: sin resina, en lo húmedo el mango se afloja (gasta el doble); con "Mango con resina", no.
      // (El arpón es del agua: no cuenta.)
      if (this.mano[a] === k && f !== Forma.Arpon && !(this.flags[k] & FL_RESINA) && this.humedo(ag.pos[a])) {
        this.gastar(k, a);
        const day = Math.floor(sim.tick / TICKS_PER_DAY);
        if ((this.humedoDia < 0 || day - this.humedoDia >= 10) && this.mano[a] === k) {
          this.humedoDia = day;
          if (sim.saber?.unlocked("mango_firme") !== true) sim.say(ELAB.humedo(firstName(sim, ag.nameId[a])));
        }
      }
    }
    if (this.mano[a] !== k) return v; // se rompió
    const uso = GRADOS[this.grado[k]].uso;
    switch (f) {
      case Forma.Pico:
      case Forma.Lanza:
        return Math.round((v * (100 + TOOL_SPEED_PCT + uso)) / 100);
      case Forma.Hoz:
        return Math.round((v * (120 + uso)) / 100);
      case Forma.Azada:
      case Forma.Cesto:
        return Math.round((v * (100 + uso)) / 100);
    }
    return v;
  }

  /**
   * La mejor de la forma `f` en la repisa para la persona `pid`: la suya con nombre primero; si no, la de mejor grado y
   * la más entera; la con nombre de otro solo prestada, si no queda otra; empates por índice. -1 si no hay.
   */
  private mejorEnRepisa(f: number, pid = -1): number {
    let best = -1;
    let prestada = -1;
    const soc = sociedadOf(this.sim);
    for (let k = 0; k < this.n; k++) {
      if (this.flags[k] & FL_LIBRE || this.holder[k] !== -1 || this.forma[k] !== f) continue;
      if (this.nid[k] && soc) {
        const d = soc.duenoDe(this.nid[k]);
        if (d >= 0 && d === pid) return k;
        if (d >= 0) {
          if (prestada < 0) prestada = k;
          continue;
        }
      }
      if (best < 0 || this.grado[k] > this.grado[best] || (this.grado[k] === this.grado[best] && this.dur[k] > this.dur[best])) best = k;
    }
    return best >= 0 ? best : prestada;
  }

  /**
   * Parte 3 de las salas: la mejor de la forma `f` en la repisa que `pid` puede tomar para quedársela (la suya con nombre
   * o una sin dueño; nunca la con nombre de otro), por escalón y grado. -1 si no hay.
   */
  private mejorRepisaPropia(f: number, pid: number): number {
    let best = -1;
    const soc = sociedadOf(this.sim);
    for (let k = 0; k < this.n; k++) {
      if (this.flags[k] & FL_LIBRE || this.holder[k] !== -1 || this.forma[k] !== f) continue;
      if (this.nid[k] && soc) {
        const d = soc.duenoDe(this.nid[k]);
        if (d >= 0 && d !== pid) continue;
      }
      if (best < 0) {
        best = k;
        continue;
      }
      const eb = escalonHerramienta(this.mat[best]), ek = escalonHerramienta(this.mat[k]);
      if (ek > eb || (ek === eb && this.grado[k] > this.grado[best])) best = k;
    }
    return best;
  }

  /** ¿La casilla está junto al agua (una de sus cuatro vecinas es agua)? Lo que ya sabe la 6b de lo húmedo. */
  private humedo(i: number): boolean {
    const m = this.sim.map;
    const x = m.xOf(i), y = m.yOf(i);
    return (
      (x > 0 && m.tiles[i - 1] === Tile.Water) ||
      (x < m.w - 1 && m.tiles[i + 1] === Tile.Water) ||
      (y > 0 && m.tiles[i - m.w] === Tile.Water) ||
      (y < m.h - 1 && m.tiles[i + m.w] === Tile.Water)
    );
  }

  /** Una pasada de trabajo con la pieza `k`: baja el desgaste, avisa en "por romperse" y se rompe al llegar a 0. */
  gastar(k: number, a: number): void {
    const antes = this.tramo(k);
    if (this.dur[k] > 0) this.dur[k]--;
    const sim = this.sim;
    if (this.dur[k] === 0) {
      this.romper(k, a);
      return;
    }
    const t = this.tramo(k);
    if (t !== antes) this.version++;
    if (t === 3 && !(this.flags[k] & FL_AVISADA)) {
      this.flags[k] |= FL_AVISADA;
      const repara = this.atadas[k] < ATAR_VECES && this.sabeReparar(k);
      if (repara) this.flags[k] |= FL_ATAR;
      sim.say(ELAB.porRomperse(`${FORMAS[this.forma[k]].art} ${FORMAS[this.forma[k]].nombre}`, firstName(sim, sim.agents.nameId[a]), repara));
    }
  }

  private romper(k: number, a: number): void {
    const sim = this.sim;
    const fd = FORMAS[this.forma[k]];
    const who = a >= 0 ? firstName(sim, sim.agents.nameId[a]) : "alguien";
    sim.say(ELAB.rota(`${fd.art} ${fd.nombre}`, who));
    if (this.grado[k] >= Grado.Maestro)
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: this.autor[k] >= 0 ? this.autor[k] : undefined, s: `pieza:rota:${fd.id}`, x: ELAB.cronicaRotaMaestro(this.autor[k] >= 0 ? (sim.names[this.autor[k]] ?? "alguien") : "alguien", nombrePieza(this.forma[k], this.mat[k], (this.flags[k] & FL_PULIDA) !== 0)) });
    // Pieza con nombre: un hecho, y le duele a su dueño (y a su autor, si no hizo muchas).
    const nm = this.nid[k] ? this.nombres.get(this.nid[k]) : undefined;
    if (nm) {
      const pieza = nombrePieza(this.forma[k], this.mat[k], (this.flags[k] & FL_PULIDA) !== 0);
      const dueno = sociedadOf(sim)?.duenoDe(this.nid[k]) ?? -1;
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: dueno >= 0 ? dueno : this.autor[k] >= 0 ? this.autor[k] : undefined, s: `pieza:rota:${fd.id}`, s2: nm.w, x: ELAB.cronicaNombreRota(pieza, nm.w) });
      if (dueno >= 0) sim.people?.addThought(dueno, "pieza_perdida");
      if (this.autor[k] >= 0 && this.autor[k] !== dueno && this.hechasDe(this.autor[k]) < 60) sim.people?.addThought(this.autor[k], "pieza_perdida");
    }
    // Resto (G2): la piedra vuelve como lascas al rincón (se ven en el suelo); la fibra y el cuero se deshacen.
    if (MATERIALES[this.mat[k]] && FORMAS[this.forma[k]].clase === "piedra" && !this.metal?.esMetal(this.mat[k])) this.lascas = Math.min(99, this.lascas + 2);
    this.metal?.refundir(this.mat[k], k); // 10a: la de metal vuelve al horno (nada se tira)
    this.quitar(k);
  }

  // ---------------------------------------------------------------- reserva

  /**
   * Trabajadores por forma: la media de los últimos días (en dieciseisavos, `demanda`) de cuántos adultos N0 la usaron
   * cada día. La media evita que un día de mucho cavar deje la repisa llena de picos para siempre. El percutor pide
   * como mucho dos (lo comparten los que tallan).
   */
  trabajadores(out: Int32Array = new Int32Array(NUM_FORMAS)): Int32Array {
    for (let f = 0; f < NUM_FORMAS; f++) out[f] = f < Forma.Vasija ? Math.ceil((this.demanda[f] - 6) / 16) : 0;
    for (let f = 0; f < NUM_FORMAS; f++) if (out[f] < 0) out[f] = 0;
    if (out[Forma.Percutor] > 2) out[Forma.Percutor] = 2;
    return out;
  }

  /** Cuántos adultos N0 vivos usaron cada forma hoy (bits de `usa`); lo junta `dia()` en la media. */
  private usaronHoy(out: Int32Array): Int32Array {
    out.fill(0);
    const ag = this.sim.agents;
    const pp = this.sim.people;
    for (let a = 0; a < ag.count && a < this.usa.length; a++) {
      const u = this.usa[a] & 0xff;
      if (!u || ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      if (pp?.lifeStage && pp.lifeStage(ag.nameId[a]) === 0) continue;
      for (let f = 0; f < Forma.Vasija; f++) if (u & (1 << f)) out[f]++;
    }
    return out;
  }
  private readonly otrosTmp = new Int32Array(NUM_FORMAS);

  /** Cuántas pide la repisa de cada forma (regla 13 y G3): una por trabajador, más una cada cinco, con el nivel. */
  reserva(out: Int32Array = new Int32Array(NUM_FORMAS)): Int32Array {
    const w = this.trabajadores(out);
    let total = 0;
    let top = -1;
    for (let f = 0; f < Forma.Vasija; f++) {
      total += w[f];
      if (w[f] > 0 && (top < 0 || w[f] > w[top])) top = f;
    }
    const lvl = this.nivel[FAM_HERR];
    if (lvl === 2) for (let f = 0; f < Forma.Vasija; f++) w[f] = Math.ceil((w[f] * 3) / 2);
    if (lvl >= 1 && top >= 0) w[top] += Math.ceil(total / 5);
    return w;
  }

  /** Cuántas hay de cada forma (en manos y en la repisa), sin contar las que ya no tienen arreglo. */
  cuenta(out: Int32Array = new Int32Array(NUM_FORMAS), soloRepisa = false): Int32Array {
    out.fill(0);
    for (let k = 0; k < this.n; k++) {
      if (this.flags[k] & FL_LIBRE || this.holder[k] === EXPUESTA || this.condenada(k)) continue;
      if (soloRepisa && this.holder[k] !== -1) continue;
      out[this.forma[k]]++;
    }
    return out;
  }

  private readonly rTmp = new Int32Array(NUM_FORMAS);
  private readonly cTmp = new Int32Array(NUM_FORMAS);

  /** La forma que más falta y tiene con qué hacerse (-1 si no falta nada o no hay material). */
  private aHacer(): number {
    const r = this.reserva(this.rTmp);
    const c = this.cuenta(this.cTmp);
    let best = -1, bestFalta = 0;
    // Si algún bancal dice "le falta azada" (G4: crece al 75 %), la azada va primero: la colonia lee la tarjeta.
    if (r[Forma.Azada] > c[Forma.Azada] && this.hayMaterial(Forma.Azada) && huertosOf(this.sim)?.bancales.some((b) => !b.azada && !b.fallow)) return Forma.Azada;
    // Con poca piedra, solo la primera de cada oficio (las de piedra; el cesto y el arpón no la gastan casi).
    const poca = this.sim.stock.stone < TOOL_STONE + PIEDRA_PISO;
    for (let f = 0; f < Forma.Vasija; f++) {
      const falta = r[f] - c[f];
      if (poca && c[f] > 0 && f !== Forma.Cesto && f !== Forma.Arpon) continue;
      if (falta > bestFalta && this.hayMaterial(f)) {
        best = f;
        bestFalta = falta;
      }
    }
    return best;
  }

  private hayMaterial(f: number): boolean {
    const sim = this.sim;
    const sa = stoneAgeOf(sim);
    const stone = sim.stock.stone, bone = sa?.bone ?? 0, fuel = sa?.fuel ?? 0, hide = sa?.hide ?? 0;
    if (f === Forma.Cesto) return fuel >= 1 && (sim.saber?.unlocked("tallar") ?? true);
    if (f === Forma.Arpon) return bone >= 2 || (bone >= 1 && stone >= 1);
    if (f === Forma.Odre) return (this.of.cuero >= 1 || hide >= 1 + this.pielPiso()) && this.sabe("odre");
    if (f === Forma.Abrigo) return (this.pielBlanca() || this.of.cuero >= 2 || this.telaParaRopa() || hide >= 2 + this.pielPiso()) && this.sabe("ropa_cosida");
    if (f === Forma.Banco) return stone >= BANCO_PIEDRA + PIEDRA_PISO && this.sabe("herramienta_dura");
    return stone >= TOOL_STONE || (stone >= 1 && bone >= 1);
  }

  /**
   * Ficha G32: ¿hay tela para un abrigo? Dos telas sueltas y todas las camas con su manta (las mantas van primero).
   * La tela abriga como la piel: solo ahorra pieles crudas.
   */
  /** C5c: ¿hay piel blanca de escarchón para un abrigo? (sin las criaturas, nunca). */
  pielBlanca(): boolean {
    return (this.materiaCriatura?.hay(MATERIALES[MAT_PIEL_BLANCA].id) ?? 0) >= ABRIGO_BLANCO_PIELES;
  }

  telaParaRopa(): boolean {
    return this.of.tela >= ROPA_TELAS && this.of.mantas >= (obrasOf(this.sim)?.lugaresDormir() ?? 0);
  }

  /**
   * Pieles sueltas que no se gastan donde hiela (REV3-07; pruebas lentas del 19-12-2026): una por cada mayor y por cada
   * quien le falta poco para serlo (PIEL_ANTES años). Una piel suelta abriga sin gastarse (stoneage.ts, `warmth`, primero
   * a los mayores) y el frío solo mata a los mayores: si el odre, el pozal, el abrigo de un joven o la tira del mango
   * se llevan la última, un viejo muere de frío en la superficie. Se calcula del estado (no se guarda).
   */
  pielPiso(): number {
    const sim = this.sim;
    if (!climateOf(sim).cold.some((x) => x)) return 0;
    const pp = sim.people;
    if (!(pp instanceof People)) return 0;
    const ag = sim.agents;
    let n = 0;
    for (let a = 0; a < ag.count; a++)
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && pp.ageOf(ag.nameId[a]) >= ELDER_AGE - PIEL_ANTES) n++;
    return n;
  }

  /** ¿La colonia sabe esta clave? (sin el saber instalado, todo se sabe, como en las pruebas viejas). */
  sabe(key: string): boolean {
    return this.sim.saber?.unlocked(key) ?? true;
  }

  // ---------------------------------------------------------------- tramo 2: lo que se hace además de herramientas

  /** Odres que pide la reserva (G7): uno por quien trabaja lejos del agua (tiene o tuvo sed estos días) y uno cada cinco. */
  odresPide(): number {
    if (!this.sabe("odre")) return 0;
    const agua = aguaOf(this.sim);
    const ag = this.sim.agents;
    if (!agua) return 0;
    let n = 0;
    for (let a = 0; a < ag.count && a < agua.thirst.length; a++)
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead && agua.thirst[a] > 0) n++;
    return n > 0 ? n + Math.ceil(n / 5) : 0;
  }

  /** ¿Hace frío de verdad en el lugar (otoño e invierno helados) o es invierno helado? */
  private lugarFrio(): boolean {
    const c = climateOf(this.sim).cold;
    return c[2] === true && c[3] === true;
  }
  private haceFrioAhora(): boolean {
    return climateOf(this.sim).cold[dateOf(this.sim.tick).season] === true;
  }

  /**
   * Abrigos que pide la reserva (E1, regla 13): uno por persona donde el invierno hiela, desde el otoño (antes del
   * frío, para que el aviso llegue antes); en lo cálido, ninguno.
   */
  abrigosPide(): number {
    if (!this.sabe("ropa_cosida")) return 0;
    const c = climateOf(this.sim).cold;
    if (!c.some((x) => x)) return 0;
    const season = dateOf(this.sim.tick).season;
    if (!this.lugarFrio() && season !== 2 && season !== 3) return 0;
    const ag = this.sim.agents;
    let n = 0;
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) n++;
    return n;
  }

  /** Rollos de cuerda que se quieren a mano (G10): dos, más uno por nasa y por pozo. */
  cuerdaPide(): number {
    if (!(this.sim.saber?.has("trenzado") ?? false)) return 0;
    const ob = aguaOf(this.sim)?.obras;
    return CUERDA_BASE + (ob ? ob.nasas.length + ob.pozos.length : 0);
  }

  /** ¿Hace falta un banco (lo pidieron con la carta y el taller está en su cuarto sin banco)? */
  private quiereBanco(): boolean {
    if (!this.bancoSi) return false;
    const tl = obrasOf(this.sim)?.tallerDeOficio(TallerTipo.Tallado);
    // Taller y despensa completos: el tajo de la sala cavada no es un banco; el banco pulido se sigue pidiendo.
    return !!tl && tl.grado >= TallerGrado.Taller && !tl.banco;
  }

  /**
   * Lo próximo que hará quien talla (en orden): atar lo que está por romperse, el encargo más viejo, el banco pedido,
   * la herramienta que más falta (con la azada primero si un bancal la pide), el odre, el abrigo y la cuerda. -1 nada.
   * Devuelve un código: 0 atar, 1 encargo, 2 banco, 3 herramienta, 4 odre, 5 abrigo, 6 cuerda, 7 arma (fase 9, tramo
   * 9c: la última, después de todo lo demás).
   */
  private proxima(): number {
    if (this.porAtar() >= 0) return 0;
    if (this.encargos.length && this.encargoPosible(this.encargos[0])) return 1;
    if (this.quiereBanco() && this.hayMaterial(Forma.Banco)) return 2;
    if (this.aHacer() >= 0) return 3;
    const c = this.cuenta(this.cTmp);
    if (this.odresPide() > c[Forma.Odre] && this.hayMaterial(Forma.Odre)) return 4;
    if (this.abrigosPide() > c[Forma.Abrigo] && this.hayMaterial(Forma.Abrigo)) return 5;
    const sa = stoneAgeOf(this.sim);
    if (this.cuerda < this.cuerdaPide() && sa && sa.fuel >= 2) return 6;
    if (this.armas && this.armas.aHacer() >= 0) return 7;
    return -1;
  }

  private encargoPosible(e: Encargo): boolean {
    if (!this.sabe(FORMAS[e.f]?.clave ?? "tallar")) return false;
    if (e.mat >= 0 && MATERIALES[e.mat].mat) {
      const m = MATERIALES[e.mat];
      if ((this.sim.mined[m.mat] ?? 0) - this.usado[m.mat] < TOOL_STONE) return false;
    }
    return this.hayMaterial(e.f);
  }

  /** ¿Hay algo que atar de nuevo? */
  private porAtar(): number {
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.flags[k] & FL_ATAR) return k;
    return -1;
  }

  /** Lo pregunta stoneage.ts (quiereTallar y la pasada de las hogueras): ¿hay algo que tallar o atar? */
  quiereTallar(): boolean {
    if (!(this.sim.saber?.unlocked("tallar") ?? true)) return false;
    return this.proxima() >= 0;
  }

  // ---------------------------------------------------------------- tallar (G1, G2, G12, G13)

  /** La piedra que escoge el tallador: la mejor que no es rara aquí y alcanza; si no, piedra común (MAT_PIEDRA). */
  private elegirPiedra(need: number, rara = false): number {
    const sim = this.sim;
    let best = MAT_PIEDRA, bestPts = -99;
    for (let i = 0; i < MATERIALES.length; i++) {
      const m = MATERIALES[i];
      if (!m.mat || i === MAT_ARCILLA || i === MAT_BARRO) continue;
      const mined = sim.mined[m.mat] ?? 0;
      if (m.escogido && mined < RARA_MIN && !rara) continue;
      const hay = Math.min(mined - this.usado[m.mat], sim.stock.stone);
      if (hay < need) continue;
      // Entre las comunes, la que más hay (la que el tallador tiene a mano); la escogida primero, la mala al final.
      const score = m.puntos * 1000 + Math.min(999, hay);
      if (score > bestPts) {
        bestPts = score;
        best = i;
      }
    }
    // Lo malo solo si no hay otra cosa que la piedra común (la piedra sin origen cuenta como común).
    if (best !== MAT_PIEDRA && MATERIALES[best].puntos < 0) {
      let otras = sim.stock.stone;
      for (let i = 0; i < MATERIALES.length; i++) if (MATERIALES[i].mat) otras -= Math.max(0, (sim.mined[MATERIALES[i].mat] ?? 0) - this.usado[MATERIALES[i].mat]);
      if (otras >= need) best = MAT_PIEDRA;
    }
    return best;
  }

  /**
   * Termina un trabajo de tallar (el rincón o el borde del fuego): ata de nuevo lo que está por romperse o hace lo que
   * dice `proxima` (encargo, banco, herramienta, odre, abrigo o cuerda).
   */
  completeCarve(a: number, pos: number): void {
    const sim = this.sim;
    const sa = stoneAgeOf(sim);
    const pid = sim.agents.nameId[a];
    this.ensureAgents(sim.agents.capacity);
    const que = this.proxima();
    if (que < 0) return;
    if (que === 0) {
      const k = this.porAtar();
      this.max[k] = Math.max(1, Math.floor((this.max[k] * ATAR_MAX) / 100));
      this.dur[k] = Math.max(this.dur[k], Math.floor((this.max[k] * ATAR_VUELVE) / 100));
      this.atadas[k]++;
      this.flags[k] &= ~(FL_ATAR | FL_AVISADA);
      // G10: la vuelta de cuerda del mango; sin cuerda, una tira de cuero o un haz de fibra.
      if (this.cuerda > 0) this.cuerda--;
      else if (sa && sa.hide > this.pielPiso()) sa.hide--;
      else if (sa && sa.fuel > 0) sa.fuel--;
      this.version++;
      this.hechas++;
      sim.people?.addThought(pid, "termino_trabajo");
      return;
    }
    if (que === 6) {
      // G10: trenzar dos rollos de un par de haces de tallos (ratos de quien talla).
      if (!sa || sa.fuel < 2) return;
      sa.fuel -= 2;
      this.cuerda += CUERDA_POR_HAZ;
      this.version++;
      this.hechas++;
      sim.people?.addThought(pid, "termino_trabajo");
      return;
    }
    let enc: Encargo | null = null;
    let f: number;
    if (que === 1) {
      enc = this.encargos[0];
      f = enc.f;
    } else if (que === 2) f = Forma.Banco;
    else if (que === 4) f = Forma.Odre;
    else if (que === 5) f = Forma.Abrigo;
    else if (que === 7) f = this.armas ? this.armas.aHacer() : -1;
    else f = this.aHacer();
    if (f < 0) return;
    // Material (y lo que se gasta).
    let mat = MAT_PIEDRA;
    let flags = 0;
    if (f >= ARMAS_DESDE) {
      // Fase 9, tramo 9c: el arma gasta lo suyo (piedra escogida, cuerda, mimbre, cuero o piel) en armas.ts.
      mat = this.armas ? this.armas.material(f, (need) => this.elegirPiedra(need)) : -1;
      if (mat < 0) return;
    } else if (f === Forma.Cesto) {
      if (!sa || sa.fuel < 1) return;
      sa.fuel--; // un haz de tallos (la hoguera tiene prioridad: solo con lo que sobra hoy)
      // E4: con la cestería, el cesto grande de mimbre (dura el doble y lleva más).
      mat = this.sabe("cestos") ? MAT_MIMBRE : MAT_FIBRA;
    } else if (f === Forma.Arpon) {
      if (!sa) return;
      if (sa.bone >= 2) sa.bone -= 2;
      else if (sa.bone >= 1 && sim.stock.stone >= 1) {
        sa.bone--;
        sim.stock.stone--;
      } else return;
      mat = MAT_HUESO;
    } else if (f === Forma.Odre || f === Forma.Abrigo) {
      const need = f === Forma.Odre ? 1 : 2;
      // C5c: la piel blanca de escarchón va primero al abrigo (es la que más abriga; no la da ninguna otra cosa).
      if (f === Forma.Abrigo && this.pielBlanca() && this.materiaCriatura!.tomar(MATERIALES[MAT_PIEL_BLANCA].id, ABRIGO_BLANCO_PIELES) === ABRIGO_BLANCO_PIELES) {
        mat = MAT_PIEL_BLANCA;
      } else if (this.of.cuero >= need) {
        this.of.cuero -= need;
        mat = MAT_CUERO;
      } else if (f === Forma.Abrigo && this.telaParaRopa()) {
        // Ficha G32: con telas de sobra, el abrigo es de tela (antes que gastar pieles crudas).
        this.of.tela -= ROPA_TELAS;
        mat = MAT_TELA;
      } else {
        if (!sa || sa.hide < need + this.pielPiso()) return;
        sa.hide -= need;
        mat = MAT_PIEL;
      }
    } else if (f === Forma.Banco) {
      if (sim.stock.stone < BANCO_PIEDRA) return;
      mat = this.elegirPiedra(BANCO_PIEDRA, true);
      sim.stock.stone -= BANCO_PIEDRA;
      if (MATERIALES[mat].mat) this.usado[MATERIALES[mat].mat] += BANCO_PIEDRA;
      flags |= FL_PULIDA;
    } else if (this.metal && (mat = this.metal.tomar(f)) >= 0) {
      // Fase 10, tramo 10a: la herramienta de metal se cuela de un lingote (el metal la elige y la gasta).
    } else {
      const bone = sa ? sa.bone : 0;
      const pulir = (f === Forma.Pico || f === Forma.Azada) && sim.saber?.unlocked("herramienta_dura") === true;
      // E17: la pieza de prueba se hace con lo mejor que haya (la piedra rara también: el jugador lo dio).
      const need = bone >= 1 && sim.stock.stone < TOOL_STONE ? 1 : TOOL_STONE;
      if (sim.stock.stone < need) return;
      // El encargo puede pedir la piedra rara (regla 14: lo raro solo por encargo).
      mat = enc && enc.mat >= 0 ? enc.mat : this.elegirPiedra(need, (enc !== null && enc.mejor) || pid === this.pruebaPid);
      sim.stock.stone -= need;
      if (need === 1 && sa) sa.bone--;
      if (MATERIALES[mat].mat) this.usado[MATERIALES[mat].mat] += need;
      // Pulir (G12): una piedra más y la cabeza clara; dura la mitad más.
      if (pulir && sim.stock.stone >= 1) {
        sim.stock.stone--;
        flags |= FL_PULIDA;
      }
      this.lascas = Math.min(99, this.lascas + 1);
    }
    // G11: con "Mango con resina", el mango queda firme.
    if (f < MANO_HASTA && f !== Forma.Cesto && this.sabe("mango_firme")) flags |= FL_RESINA;
    // Puntos de mano.
    const k0 = this.piezaDe(a);
    const herrG = k0 >= 0 && this.forma[k0] === Forma.Percutor ? this.grado[k0] : -1;
    // El lugar (regla 5): en el rincón de tallado, lo que dice su taller (con el banco, completo); en el borde del
    // fuego, −1; al aire, −2. La ropa y el odre se cosen sentado junto al fuego: el lugar es el del fuego.
    const tl = obrasOf(sim)?.tallerDeOficio(TallerTipo.Tallado) ?? null;
    const lugar = tl && pos === tl.pos ? tl.lugar : stoneAgeSystemOf(sim)?.hearthBesideAny?.(pos) ? -1 : -2;
    const herr = f === Forma.Odre || f === Forma.Abrigo || (f >= ARMAS_DESDE && FORMAS[f].clase === "cuero") ? (sa && sa.bone >= 0 && this.sabe("aguja") ? 0 : SIN_HERR) : herrG < 0 ? SIN_HERR : HERR_PUNTOS[herrG];
    const fam = FORMAS[f].fam;
    // C5c: la piel blanca abriga un grado más ("Materiales de criatura"): más puntos de material, que se dicen.
    const pts = this.puntos(pid, herr, lugar, MATERIALES[mat].puntos + (f === Forma.Abrigo && mat === MAT_PIEL_BLANCA ? ABRIGO_BLANCO_PTS : 0), fam);
    // Tramo 3: la mano encendida suma +3 (un punto más que se dice) en sus próximas tres piezas, y la que llega a "de
    // maestro" con ella es OBRA (regla 6). "Lo mejor que se pueda" del encargo no cambia la cuenta: escoge la piedra
    // buena aunque sea rara (arriba) y la talla en el rincón si lo hay.
    const mano = this.usarMano(pid);
    if (mano) pts[PTS_MANO] = MANO_PTS;
    let g = gradoDe6(pts);
    if (mano && g >= Grado.Maestro) g = Grado.Obra;
    const k = this.nueva(f, mat, g, pts, pid, flags, herrG);
    if (f >= ARMAS_DESDE) this.holder[k] = ARMERO; // al estante de armas
    if (g >= Grado.Bueno && this.sabe("firma") && (sim.people?.skillLevel(pid, ARTESANIA) ?? 0) >= 5) this.flags[k] |= FL_FIRMA;
    this.sumarCostumbre(pid, fam);
    this.aprendiz(a, pid);
    this.hechas++;
    sim.people?.addThought(pid, "creo_algo");
    if (tl && tl.grado >= TallerGrado.Taller && !tl.banco && pos === tl.pos) this.sinBanco++;
    if (f === Forma.Banco) this.ponerBanco(k, tl);
    if (enc) this.terminarEncargo(k, enc);
    // E17: la próxima pieza de quien pidió su prueba (de cualquier familia) es la pieza de prueba.
    if (!enc && pid === this.pruebaPid && this.holder[k] !== EXPUESTA) this.terminarPrueba(k, pid, pos);
    if (this.holder[k] !== EXPUESTA) this.hito(k, a, pos);
    // La primera pieza pulida en uso (el momento de Piedra pulida) la anota el gancho de excavar (stoneage.ts).
  }

  /** Los siete puntos de mano (regla 5, sin el gusto: ver la decisión del tramo 2). */
  puntos(pid: number, herr: number, lugar: number, mat: number, fam = 0): number[] {
    const sim = this.sim;
    const pp = sim.people;
    const nivel = Math.max(0, Math.min(20, pp ? pp.skillLevel(pid, ARTESANIA) | 0 : 0));
    const animo = pp ? puntosAnimo(pp.mood(pid), pp.inBreak(pid)) : 0;
    const r = this.rng();
    const s = suerte(r.int(3), r.int(3));
    const out = new Array<number>(NUM_PTS).fill(0);
    out[PTS_NIVEL] = nivel;
    out[PTS_HERR] = herr;
    out[PTS_LUGAR] = lugar;
    out[PTS_MAT] = mat;
    out[PTS_ANIMO] = animo;
    out[PTS_SUERTE] = s;
    out[PTS_COSTUMBRE] = puntosCostumbre(this.costumbreDe(pid, fam));
    return out;
  }

  // ---------------------------------------------------------------- costumbre y aprendices (reglas 11 y 12)

  /** Piezas de la familia `fam` que lleva hechas la persona. */
  costumbreDe(pid: number, fam: number): number {
    return this.costumbre.get(pid)?.[fam] ?? 0;
  }
  /** Piezas hechas en total (todas las familias). */
  hechasDe(pid: number): number {
    const c = this.costumbre.get(pid);
    return c ? c.reduce((x, y) => x + y, 0) : 0;
  }
  sumarCostumbre(pid: number, fam: number, n = 1): void {
    if (pid < 0 || fam < 0 || fam >= NUM_FAM) return;
    let c = this.costumbre.get(pid);
    if (!c) this.costumbre.set(pid, (c = new Array<number>(NUM_FAM).fill(0)));
    c[fam] = Math.min(9999, c[fam] + n);
  }
  /** El título del oficio de la persona ("talladora: 64 piezas"), o "" si todavía no tiene. */
  tituloDe(pid: number): string {
    const c = this.costumbre.get(pid);
    if (!c) return "";
    let best = -1;
    for (let f = 0; f < NUM_FAM; f++) if (c[f] >= COSTUMBRE_TITULO && (best < 0 || c[f] > c[best])) best = f;
    if (best < 0) return "";
    const mujer = (this.sim.people as unknown as { sex?: Uint8Array } | null)?.sex?.[pid] === 0;
    const t = TITULOS[best][mujer ? 1 : 0];
    // E17: el maestro nombrado por su pieza de prueba lo dice en su título.
    return ELAB.titulo(this.maestros.has(pid) ? ELAB.maestroTitulo(t) : t, c[best]);
  }

  /**
   * Regla 12b: quien talla mientras otro con 5 niveles más de artesanía también talla aprende más (gana experiencia
   * de más). Barato: una pasada por los que tienen trabajo de tallar o cocer.
   */
  private aprendiz(a: number, pid: number): void {
    const sim = this.sim;
    const pp = sim.people;
    if (!pp) return;
    const nivel = pp.skillLevel(pid, ARTESANIA);
    // E10: el aprendiz formal aprende la mitad más siempre que trabaja (su maestro le enseña aunque no esté al lado).
    if (this.maestroDe.has(pid)) pp.addXp(pid, ARTESANIA, APRENDIZ_XP);
    const ag = sim.agents;
    const jobs = this.st.jobs;
    for (let b = 0; b < ag.count; b++) {
      if (b === a || ag.tier[b] !== Tier.Detailed || ag.activity[b] !== Activity.Working) continue;
      const id = ag.job[b];
      if (id < 0 || (jobs.kind[id] !== JOB_CARVE && jobs.kind[id] !== JOB_COCER)) continue;
      if (pp.skillLevel(ag.nameId[b], ARTESANIA) >= nivel + APRENDIZ_DIF) {
        pp.addXp(pid, ARTESANIA, APRENDIZ_XP);
        return;
      }
    }
  }

  /**
   * La primera fina y la primera de maestro: momento (como mucho uno por día, cola de la 6e) y hecho en la crónica. Y
   * las piezas con nombre (regla 8): la de maestro y la primera de cada forma hecha aquí, con su nombre en la lengua.
   */
  hito(k: number, a: number, pos: number): void {
    const sim = this.sim;
    const g = this.grado[k];
    const f = this.forma[k];
    const pid = this.autor[k];
    const full = sim.names[pid] ?? "Alguien";
    const pila = firstName(sim, pid);
    const nombre = nombrePieza(f, this.mat[k], (this.flags[k] & FL_PULIDA) !== 0);
    const vi = vistaOf(sim);
    if (g >= Grado.Fino && !(this.hitos & H_FINA)) {
      this.hitos |= H_FINA;
      vi?.momentoOtro("pieza_fina", "Primera pieza fina", ELAB.momentoFina(pila), pid, pos);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid, s: `pieza:fino:${FORMAS[f].id}`, x: ELAB.cronicaFina(full, nombre) });
    }
    if (g >= Grado.Maestro && !(this.hitos & H_MAESTRO)) {
      this.hitos |= H_MAESTRO;
      vi?.momentoOtro("pieza_maestro", "Primera pieza de maestro", ELAB.momentoMaestro(pila), pid, pos);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: pid, s: `pieza:maestro:${FORMAS[f].id}`, x: ELAB.cronicaMaestro(full, nombre) });
    }
    if (f === Forma.Abrigo && !(this.hitos & H_ABRIGO)) {
      this.hitos |= H_ABRIGO;
      vi?.momentoOtro("abrigo", "Primer abrigo", ELAB.momentoAbrigo(pila), pid, pos);
    }
    const primera = !(this.hitos & H_PRIMERA(f));
    if (primera) this.hitos |= H_PRIMERA(f);
    if (g >= Grado.Maestro) this.nombrar(k, g === Grado.Obra ? "obra" : "maestro");
    else if (primera) this.nombrar(k, "primera");
    void a;
  }

  /** Le da nombre a una pieza (regla 8): en la lengua, con dueño (su autor, el del encargo o la colonia) y un hecho en la crónica. */
  nombrar(k: number, por: string, dueno = -1, dado?: { w: string; g: string }): void {
    const sim = this.sim;
    if (this.nid[k]) return;
    const f = this.forma[k];
    const pid = this.autor[k];
    const id = this.nextNid++;
    this.nid[k] = id;
    const L = lenguaOf(sim);
    let w = dado?.w ?? "", gl = dado?.g ?? "";
    if (L && !w) {
      try {
        const nm = L.fresh(0, "obra", hashString(`pieza:${id}:${pid}:${f}`));
        w = nm.word;
        gl = gl || (nm.spanish ?? nm.gloss ?? ""); // C5d: el trofeo de una Grande ya trae lo que quiere decir
      } catch {
        /* sin lengua: la pieza queda sin palabra */
      }
    }
    if (!w) w = `${FORMAS[f].nombre} ${id}`;
    this.nombres.set(id, { w, g: gl, por });
    const pieza = nombrePieza(f, this.mat[k], (this.flags[k] & FL_PULIDA) !== 0);
    const unaPieza = `${FORMAS[f].art === "la" ? "una" : "un"} ${pieza}`; // en la crónica, con su artículo
    const full = pid >= 0 ? (sim.names[pid] ?? "Alguien") : "Alguien";
    // La obra del arrebato ya tiene su hecho (el del director); la de la mano encendida, el suyo (más importante).
    if (por === "obra") sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: pid >= 0 ? pid : undefined, s: `pieza:obra:${FORMAS[f].id}`, s2: w, x: ELAB.cronicaObraMano(full, unaPieza, w, gl || w) });
    else if (por !== "arrebato" && por !== "hallada" && por !== "trofeo") sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid >= 0 ? pid : undefined, s: `pieza:nombre:${FORMAS[f].id}`, s2: w, x: ELAB.cronicaNombre(full, unaPieza, w, gl || w) });
    if (por === "primera" && !this.primeros.has(f)) this.primeros.set(f, { autor: pid, tick: sim.tick, w, g: gl || w });
    // La primera de cada forma es de la colonia (queda en la repisa para todos, como "el Primer Horno"); la de maestro
    // es de su autor y la del encargo, de para quien se hizo: esas entran en lo suyo de la sociedad y se heredan.
    const d = dueno >= 0 ? dueno : por === "primera" ? -1 : pid;
    if (d >= 0) sociedadOf(sim)?.pieza(id, d, `${pieza} ${ELAB.nombre(w, gl || w)}`);
    this.version++;
  }

  /** El banco recién tallado va al cuarto del rincón (objeto de casilla junto al rincón, contra la roca). */
  private ponerBanco(k: number, tl: { pos: number } | null): void {
    const vi = vistaOf(this.sim);
    this.holder[k] = MUEBLE;
    if (!vi || !tl) return;
    const o = vi.ponerCerca(OBJ_BANCO, 1, 2, true, tl.pos);
    if (o) {
      this.sitio[k] = o.pos;
      vi.ponerN(o, this.grado[k]);
    }
    this.bancoSi = 0;
    this.version++;
  }

  // ---------------------------------------------------------------- tramo 3: mano encendida y obras (regla 6, S6)

  private rngMano(): ReturnType<Sim["stream"]> {
    // Flujo propio: encender una mano no mueve las suertes de las piezas (ni la comida de las pruebas).
    return (this.rngM ??= this.sim.stream("elab-mano"));
  }

  /** ¿La persona tiene la mano encendida? Si sí, gasta una de sus piezas y devuelve true. */
  private usarMano(pid: number): boolean {
    const m = this.encendida.get(pid);
    if (!m) return false;
    if (--m.n <= 0) this.encendida.delete(pid);
    this.version++;
    return true;
  }

  /**
   * Una vez por día (regla 6): quien talló hoy o ayer con el ánimo alto (≥ 40) suma un día; con tres seguidos puede
   * encendérsele la mano (4 % por día, +2 por punto de costumbre). Sin usarla, se apaga a los ocho días.
   */
  private manoDia(): void {
    const sim = this.sim;
    const pp = sim.people;
    if (!pp) return;
    const ag = sim.agents;
    const talla = (1 << Forma.Percutor) | (1 << (8 + Forma.Percutor));
    for (const [pid, m] of [...this.encendida]) {
      if (sim.tick >= m.hasta || this.agenteDe(pid) < 0) {
        this.encendida.delete(pid);
        if (this.agenteDe(pid) >= 0) sim.say(ELAB.manoApaga(firstName(sim, pid)));
        this.version++;
      }
    }
    const vistos = new Set<number>();
    for (let a = 0; a < ag.count && a < this.usa.length; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const pid = ag.nameId[a];
      if (!(this.usa[a] & talla) || pp.inBreak(pid) || pp.mood(pid) < MANO_ANIMO) continue;
      vistos.add(pid);
      const d = Math.min(99, (this.manoDias.get(pid) ?? 0) + 1);
      this.manoDias.set(pid, d);
      if (d < MANO_DIAS || this.encendida.has(pid)) continue;
      const pm = MANO_PM + MANO_PM_COST * puntosCostumbre(this.costumbreDe(pid, FAM_HERR));
      if (this.rngMano().int(1000) >= pm) continue;
      this.encendida.set(pid, { n: MANO_PIEZAS, hasta: sim.tick + MANO_DURA });
      this.manoDias.set(pid, 0);
      pp.addThought(pid, "mano_encendida");
      const pila = firstName(sim, pid);
      if (!(this.hitos & H_MANO)) {
        this.hitos |= H_MANO;
        vistaOf(sim)?.momentoOtro("mano_encendida", "Mano encendida", ELAB.momentoMano(pila), pid, ag.pos[a]);
      }
      sim.say(ELAB.manoAviso(pila, d));
      this.version++;
    }
    for (const pid of [...this.manoDias.keys()]) if (!vistos.has(pid)) this.manoDias.delete(pid);
  }

  /** La mano encendida de la persona (piezas que le quedan), o 0. */
  manoDe(pid: number): number {
    return this.encendida.get(pid)?.n ?? 0;
  }

  /** Enciende la mano a alguien (pruebas y demos). */
  encender(pid: number): void {
    this.encendida.set(pid, { n: MANO_PIEZAS, hasta: this.sim.tick + MANO_DURA });
    this.version++;
  }

  /**
   * La obra de un arrebato creador (regla 6): una pieza con nombre, de la forma de la familia que más hizo su autor y
   * con el material de su oficio, a la vista en el taller (no se gasta, no se presta, no cuenta en la reserva). El
   * nombre es el que le dio el director. Reemplaza a `st.artifacts` como registro de la obra (S4).
   */
  obraArrebato(pid: number, tick: number, word?: string, gloss?: string): number {
    const sim = this.sim;
    const c = this.costumbre.get(pid);
    let fam = 0;
    if (c) for (let f = 1; f < NUM_FAM; f++) if (c[f] > c[fam]) fam = f;
    const f = fam === 1 ? Forma.Vasija : fam === 2 ? Forma.Abrigo : fam === 3 ? Forma.Banco : Forma.Pico;
    let mat = MAT_PIEDRA;
    if (f === Forma.Vasija) mat = this.tiestos > 0 ? MAT_CHAMOTA : MAT_ARCILLA;
    else if (f === Forma.Abrigo) mat = MAT_PIEL;
    else {
      // La mejor piedra que la colonia cavó (lo raro sirve para una obra: la pidió en el arrebato).
      let best = -1;
      for (let i = 0; i < MATERIALES.length; i++) {
        const m = MATERIALES[i];
        if (!m.mat || i === MAT_ARCILLA || i === MAT_BARRO || (sim.mined[m.mat] ?? 0) <= 0) continue;
        if (best < 0 || m.puntos > MATERIALES[best].puntos) best = i;
      }
      if (best >= 0) mat = best;
    }
    const k = this.nueva(f, mat, Grado.Obra, null, pid, f === Forma.Banco ? FL_PULIDA : 0, -1);
    this.tick[k] = tick;
    this.holder[k] = EXPUESTA;
    this.nombrar(k, "arrebato", pid, word ? { w: word, g: gloss ?? word } : undefined);
    return k;
  }

  /** Las obras del arrebato que todavía no son piezas (una partida vieja, o una hecha antes de instalar el gancho). */
  private migrarObras(): void {
    const st = eventsOf(this.sim)?.state;
    if (!st) return;
    for (let i = this.obrasN; i < st.artifacts.length; i++) {
      const w = st.artifacts[i];
      this.obraArrebato(w.p, w.t, w.n);
    }
    this.obrasN = st.artifacts.length;
  }

  /** ¿La pieza está a la vista en el taller (obra, pieza de prueba)? */
  expuesta(k: number): boolean {
    return k >= 0 && k < this.n && !(this.flags[k] & FL_LIBRE) && this.holder[k] === EXPUESTA;
  }

  /** Las piezas con nombre (índices), las obras primero y luego por id: el registro de piezas (S4). */
  conNombre(): number[] {
    const out: number[] = [];
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.nid[k]) out.push(k);
    return out.sort((x, y) => this.grado[y] - this.grado[x] || this.nid[x] - this.nid[y]);
  }

  /**
   * La línea del Libro de inventos de un saber (ficha §7): "Primer objeto: … de Orla, año 3. Hay 11 vasijas; la
   * mejor, fina, de Bruni." Solo si alguna forma que abre (sus claves) tiene su primer objeto. Puro.
   */
  libroDe(unlocks: readonly string[]): string | undefined {
    const sim = this.sim;
    for (let f = 0; f < NUM_FORMAS; f++) {
      const fd = FORMAS[f];
      const p = this.primeros.get(f);
      if (!p || !unlocks.includes(fd.clave)) continue;
      let txt = ELAB.libroPrimer(p.w, p.g, p.autor >= 0 ? firstName(sim, p.autor) : "alguien", dateOf(p.tick).year + 1);
      let n = 0, best = -1;
      if (f === Forma.Vasija) {
        n = this.vasijasTotal();
        for (let g = 5; g >= 0 && best < 0; g--) if (this.vasijas[g] > 0) best = g;
        const l = best >= 0 ? this.lotes[best] : [];
        const autor = l.length >= 3 ? l[l.length - 3] : -1;
        if (n) txt += ` ${ELAB.libroHay(n, fd.plural, best >= 0 ? `${gradoDe(f, best)}${autor >= 0 ? `, de ${firstName(sim, autor)}` : ""}` : "")}`;
      } else {
        let bk = -1;
        for (let k = 0; k < this.n; k++) {
          if (this.flags[k] & FL_LIBRE || this.forma[k] !== f) continue;
          n++;
          if (bk < 0 || this.grado[k] > this.grado[bk]) bk = k;
        }
        if (n) txt += ` ${ELAB.libroHay(n, fd.plural, bk >= 0 ? `${gradoDe(f, this.grado[bk])}${this.autor[bk] >= 0 ? `, de ${firstName(sim, this.autor[bk])}` : ""}` : "")}`;
      }
      return txt;
    }
    return undefined;
  }

  // ---------------------------------------------------------------- tramo 3: aprendices y niños (E10, regla 12d)

  /** La familia que más hizo la persona (0 si ninguna). */
  private famDe(pid: number): number {
    const c = this.costumbre.get(pid);
    let fam = 0;
    if (c) for (let f = 1; f < NUM_FAM; f++) if (c[f] > c[fam]) fam = f;
    return fam;
  }

  /** Si el niño juega a hacer junto al taller de quien lo cuida (E10), la familia de su juguete; si no, -1. */
  juegaA(pid: number): number {
    const pp = this.sim.people;
    if (!pp?.lifeStage || !pp.guardianAgent || pp.lifeStage(pid) !== 0 || !this.sabe("aprendiz")) return -1;
    const g = pp.guardianAgent(pid);
    if (g < 0 || g >= this.sim.agents.count) return -1;
    const gp = this.sim.agents.nameId[g];
    return this.hechasDe(gp) >= COSTUMBRE_DESDE_JUEGO ? this.famDe(gp) : -1;
  }

  /**
   * Una vez por día (E10): los niños de los artesanos juegan a hacer (una pieza de juego por día en la familia de quien
   * los cuida, hasta JUEGO_MAX: llegan a grandes con la primera costumbre); los aprendices sin maestro vivo se sueltan;
   * y, si un solo adulto sabe hacer lo fino, la colonia propone darle un aprendiz (carta "buena", Sí sola).
   */
  private aprendicesDia(): void {
    const sim = this.sim;
    const pp = sim.people;
    if (!pp || !this.sabe("aprendiz")) return;
    const ag = sim.agents;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const pid = ag.nameId[a];
      const fam = this.juegaA(pid);
      if (fam >= 0 && this.costumbreDe(pid, fam) < JUEGO_MAX) this.sumarCostumbre(pid, fam);
    }
    for (const [ap, ma] of [...this.maestroDe]) if (this.agenteDe(ap) < 0 || this.agenteDe(ma) < 0) this.maestroDe.delete(ap);
    if (this.aprCard >= 0) {
      if (!sim.cards.some((c) => c.id === this.aprCard)) this.aprCard = -1;
      return;
    }
    if (sim.tick < this.aprNo) return;
    // ¿Un solo portador de lo fino?
    let solo = -1, cuantos = 0;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const pid = ag.nameId[a];
      if (pp.lifeStage && pp.lifeStage(pid) === 0) continue;
      if (pp.skillLevel(pid, ARTESANIA) >= APR_NIVEL) {
        cuantos++;
        solo = pid;
      }
    }
    if (cuantos !== 1) return;
    const cupo = this.maestros.has(solo) ? 2 : 1;
    let tiene = 0;
    for (const ma of this.maestroDe.values()) if (ma === solo) tiene++;
    if (tiene >= cupo) return;
    // El aprendiz: el adulto (no anciano) con menos artesanía que no es aprendiz de nadie; empates por ranura.
    let cand = -1, cn = 99;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const pid = ag.nameId[a];
      if (pid === solo || this.maestroDe.has(pid) || (pp.lifeStage && pp.lifeStage(pid) !== 1)) continue;
      const n = pp.skillLevel(pid, ARTESANIA);
      if (n < cn) {
        cn = n;
        cand = pid;
      }
    }
    if (cand < 0) return;
    const m = firstName(sim, solo), ap = firstName(sim, cand);
    this.aprPar = [solo, cand];
    this.aprCard = sim.addCard({
      title: ELAB.aprCarta(m),
      text: ELAB.aprTexto(m, ap),
      options: ELAB.aprOpciones.slice(),
      personId: solo,
      gravity: "buena",
      cause: ELAB.aprCausa(m),
      source: "elab:aprendiz",
      auto: 0,
    });
  }

  private responderAprendiz(option: number): void {
    const sim = this.sim;
    this.aprCard = -1;
    const [ma, ap] = this.aprPar;
    if (option === 0 && this.agenteDe(ma) >= 0 && this.agenteDe(ap) >= 0) {
      this.maestroDe.set(ap, ma);
      const m = firstName(sim, ma), a = firstName(sim, ap);
      sim.say(ELAB.aprSi(m, a));
      const k = this.agenteDe(ma);
      vistaOf(sim)?.momentoOtro("aprendiz", "Aprendiz", ELAB.momentoAprendiz(m, a), ma, sim.agents.pos[k]);
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: ma, b: ap, s: "pieza:aprendiz", x: ELAB.cronicaAprendiz(sim.names[ma] ?? m, sim.names[ap] ?? a) });
    } else {
      this.aprNo = sim.tick + APR_NO_TICKS;
      sim.say(ELAB.aprNo);
    }
    this.aprPar = [-1, -1];
    this.version++;
  }

  // ---------------------------------------------------------------- tramo 3: pieza de prueba y maestro (E17, regla 12e)

  /**
   * Una vez por día (E17): quien llega a nivel 12 con 60 piezas de su familia pide hacer su pieza de prueba (carta;
   * "Dale lo mejor" sola). Su próxima pieza se hace con lo mejor que haya; fina o mejor, la nombran maestro y la pieza
   * queda en el taller con su nombre; si no, espera un año.
   */
  private pruebaDia(): void {
    const sim = this.sim;
    const pp = sim.people;
    if (!pp || !this.sabe("maestria")) return;
    if (this.pruebaPid >= 0 && this.agenteDe(this.pruebaPid) < 0) this.pruebaPid = -1;
    if (this.pruebaCard >= 0) {
      if (!sim.cards.some((c) => c.id === this.pruebaCard)) this.pruebaCard = -1;
      return;
    }
    if (this.pruebaPid >= 0) return;
    const ag = sim.agents;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const pid = ag.nameId[a];
      if (this.maestros.has(pid) || sim.tick < (this.pruebaNo.get(pid) ?? -1)) continue;
      const nivel = pp.skillLevel(pid, ARTESANIA);
      const n = this.costumbreDe(pid, this.famDe(pid));
      if (nivel < PRUEBA_NIVEL || n < PRUEBA_PIEZAS) continue;
      const who = firstName(sim, pid);
      this.pruebaCand = pid;
      this.pruebaCard = sim.addCard({
        title: ELAB.pruebaCarta(who),
        text: ELAB.pruebaTexto(who, n),
        options: ELAB.pruebaOpciones.slice(),
        personId: pid,
        gravity: "buena",
        cause: ELAB.pruebaCausa(who, nivel, n),
        source: "elab:prueba",
        auto: 0,
      });
      return;
    }
  }

  private responderPrueba(option: number): void {
    const sim = this.sim;
    this.pruebaCard = -1;
    const pid = this.pruebaCand;
    this.pruebaCand = -1;
    if (pid < 0 || this.agenteDe(pid) < 0) return;
    if (option === 0) {
      this.pruebaPid = pid;
      sim.say(ELAB.pruebaSi(firstName(sim, pid)));
    } else {
      this.pruebaNo.set(pid, sim.tick + PRUEBA_NO_TICKS);
      sim.say(ELAB.pruebaNo(firstName(sim, pid)));
    }
    this.version++;
  }

  /** Pide la pieza de prueba de alguien (pruebas y demos): su próxima pieza lo será. */
  pedirPrueba(pid: number): void {
    this.pruebaPid = pid;
  }

  /** El veredicto de la pieza de prueba `k` de `pid`. */
  private terminarPrueba(k: number, pid: number, pos: number): void {
    const sim = this.sim;
    this.pruebaPid = -1;
    const who = firstName(sim, pid);
    const full = sim.names[pid] ?? who;
    const g = this.grado[k];
    const pieza = nombrePieza(this.forma[k], this.mat[k], (this.flags[k] & FL_PULIDA) !== 0);
    const a = this.agenteDe(pid);
    vistaOf(sim)?.momentoOtro("pieza_prueba", "Pieza de prueba", ELAB.momentoPrueba(who), pid, a >= 0 ? sim.agents.pos[a] : pos);
    if (g >= Grado.Fino) {
      this.maestros.set(pid, FORMAS[this.forma[k]].fam);
      // La pieza queda en el taller (como en los gremios): no se presta ni se gasta.
      if (a >= 0 && this.mano[a] === k) this.mano[a] = -1;
      this.holder[k] = EXPUESTA;
      this.nombrar(k, "prueba");
      // En su nicho del taller (objeto con la forma): se ve y se toca.
      const vi = vistaOf(sim);
      const tl = obrasOf(sim)?.tallerDeOficio(TallerTipo.Tallado) ?? null;
      const nicho = vi?.ponerCerca(OBJ_NICHO, 1, 3, true, tl ? tl.pos : undefined) ?? null;
      if (nicho && vi) {
        this.sitio[k] = nicho.pos;
        vi.ponerN(nicho, this.forma[k]);
      }
      const w = this.nombres.get(this.nid[k])?.w ?? pieza;
      sim.say(ELAB.pruebaOk(who, pieza));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: pid, s: "pieza:prueba:maestro", s2: w, x: ELAB.cronicaPruebaOk(full, pieza, w) });
      sim.people?.addThought(pid, "le_dieron_lo_pedido");
    } else {
      this.pruebaNo.set(pid, sim.tick + PRUEBA_NO_TICKS);
      sim.say(ELAB.pruebaMal(who, gradoDe(this.forma[k], g)));
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid, s: "pieza:prueba:no", x: ELAB.cronicaPruebaMal(full, gradoDe(this.forma[k], g)) });
    }
    this.version++;
  }

  // ---------------------------------------------------------------- encargo (S5)

  /**
   * Orden "encargo" (tres toques: forma, material, para quién y cómo). Como mucho ENCARGOS_MAX abiertos. Devuelve ""
   * si quedó, o por qué no.
   */
  encargar(f: number, mat: number, para: number, mejor: boolean): string {
    if (!Number.isInteger(f) || f < 0 || f >= Forma.Mesa || f === Forma.Vasija) return "";
    if (this.encargos.length >= ENCARGOS_MAX) return ELAB.encargoLleno;
    if (!this.sabe(FORMAS[f].clave)) return ELAB.encargoNoSabe(FORMAS[f].plural);
    const okMat = Number.isInteger(mat) && mat >= 0 && mat < MATERIALES.length && MATERIALES[mat].mat > 0 && FORMAS[f].clase === "piedra";
    this.encargos.push({ f, mat: okMat ? mat : -1, para: Number.isInteger(para) && para >= 0 ? para : -1, mejor: !!mejor, t: this.sim.tick });
    this.version++;
    return "";
  }

  /** Cancela el encargo `i`. */
  cancelarEncargo(i: number): void {
    if (i >= 0 && i < this.encargos.length) {
      this.encargos.splice(i, 1);
      this.version++;
    }
  }

  private terminarEncargo(k: number, e: Encargo): void {
    const sim = this.sim;
    this.encargos.shift();
    const pieza = nombrePieza(this.forma[k], this.mat[k], (this.flags[k] & FL_PULIDA) !== 0);
    const para = e.para >= 0 ? firstName(sim, e.para) : "";
    // Lo encargado para alguien es un regalo: va a su mano (o a su cinto o cuerpo) y le alegra.
    if (e.para >= 0) {
      const a = this.agenteDe(e.para);
      if (a >= 0) {
        const h = this.hueco(this.forma[k]);
        const old = h[a];
        if (old >= 0) this.holder[old] = -1;
        this.holder[k] = a;
        h[a] = k;
        sim.people?.addThought(e.para, "encargo_recibido");
      }
      // Lo hecho para alguien con lo mejor que se pudo es suyo: pieza con nombre.
      if (e.mejor && this.grado[k] >= Grado.Fino) this.nombrar(k, "encargo", e.para);
    }
    sim.say(ELAB.encargoListo(pieza, para));
    this.version++;
  }

  /** El colono (ranura) de la persona, o -1. */
  agenteDe(pid: number): number {
    const ag = this.sim.agents;
    for (let a = 0; a < ag.count; a++) if (ag.nameId[a] === pid && ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) return a;
    return -1;
  }

  // ---------------------------------------------------------------- vasijas (G6)

  vasijasTotal(): number {
    let n = 0;
    for (const v of this.vasijas) n += v;
    return n;
  }

  /** Lo que pide la despensa: lo crudo guardado ÷ 25 (la capacidad de la 6e), con el nivel de la reserva. */
  vasijasPide(justo = false): number {
    const sim = this.sim;
    const sa = stoneAgeOf(sim);
    const raw = Math.max(0, Math.floor(sim.stock.food - (sa?.cooked ?? 0)));
    const want = Math.min(VASIJAS_MAX, Math.ceil(raw / VASIJA_CAP));
    if (justo) return want;
    const lvl = this.nivel[FAM_VASIJAS];
    return lvl === 0 ? Math.floor((want * 4) / 5) : lvl === 2 ? Math.min(VASIJAS_MAX + 6, Math.ceil((want * 3) / 2)) : want;
  }

  /** El material de la próxima tanda: arcilla con chamota si hay tiestos, arcilla si hay a mano, si no barro de charca. */
  private barroDe(): number {
    const sim = this.sim;
    const arcilla = (sim.mined[MATERIALES[MAT_ARCILLA].mat] ?? 0) * TANDAS_POR_ARCILLA - this.usado[MATERIALES[MAT_ARCILLA].mat];
    if (arcilla > 0) return this.tiestos > 0 ? MAT_CHAMOTA : MAT_ARCILLA;
    return MAT_BARRO;
  }

  /** Termina una tanda en la fosa: 3 vasijas (una puede rajarse en la fosa) con su grado. */
  completeCocer(a: number, pos: number): void {
    const sim = this.sim;
    const pid = sim.agents.nameId[a];
    const mat = this.barroDe();
    if (mat !== MAT_BARRO) this.usado[MATERIALES[MAT_ARCILLA].mat]++;
    if (mat === MAT_CHAMOTA) this.tiestos--;
    const vi = vistaOf(sim);
    const horno = vi ? vi.hornoCerca(pos) : false;
    const r = this.rng();
    let rajada = horno ? -1 : r.int(TANDA * 2); // en fosa, una de cada dos tandas pierde una pieza
    for (let j = 0; j < TANDA; j++) {
      const pts = this.puntos(pid, 0, horno ? 1 : 0, MATERIALES[mat].puntos);
      if (j === rajada) {
        this.tiestos++;
        rajada = -1;
        continue;
      }
      const g = gradoDe6(pts);
      this.vasijas[g]++;
      this.lotes[g] = [...pts, pid, sim.tick, mat];
      this.sumarCostumbre(pid, 1);
      if (!(this.hitos & H_VASIJA)) this.primeraVasija(pid);
      if (g >= Grado.Fino && !(this.hitos & H_FINA)) {
        this.hitos |= H_FINA;
        vi?.momentoOtro("pieza_fina", "Primera pieza fina", `${firstName(sim, pid)} saca de la fosa la primera vasija fina`, pid, pos);
        sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid, s: "pieza:fino:vasija", x: ELAB.cronicaFina(sim.names[pid] ?? "Alguien", "una vasija") });
      }
    }
    this.fosaHasta = sim.tick + FOSA_HUMO;
    sim.people?.addThought(pid, "creo_algo");
    this.version++;
    this.sincronizarObjetos();
    vi?.usar("barro", a, pos);
  }

  /** La primera vasija hecha aquí tiene nombre en la lengua (G6) y entra al Libro de inventos como primer objeto. */
  private primeraVasija(pid: number): void {
    const sim = this.sim;
    this.hitos |= H_VASIJA;
    const L = lenguaOf(sim);
    let w = "", gl = "";
    if (L) {
      try {
        const nm = L.fresh(0, "obra", hashString(`vasija:primera:${pid}`));
        w = nm.word;
        gl = nm.spanish ?? nm.gloss ?? "";
      } catch {
        /* sin lengua */
      }
    }
    if (!w) w = "la Primera Vasija";
    this.primeros.set(Forma.Vasija, { autor: pid, tick: sim.tick, w, g: gl || w });
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, a: pid, s: "pieza:nombre:vasija", s2: w, x: ELAB.cronicaNombre(sim.names[pid] ?? "Alguien", "la primera vasija", w, gl || w) });
  }

  /** Se rompe una vasija (vista.ts, la rotura de la 6e): la más débil primero, según cuánto dura su grado. */
  romperVasija(): boolean {
    const total = this.vasijasTotal();
    if (total <= 0) return false;
    // Peso de cada grado: cuántas hay ÷ cuánto dura (las buenas duran más antes de romperse).
    let suma = 0;
    const w = this.vasijas.map((n, g) => (n * 10000) / GRADOS[g].dura);
    for (const x of w) suma += x;
    let t = this.rng().int(Math.max(1, Math.floor(suma)));
    let g = 0;
    for (; g < 6; g++) {
      if (t < w[g]) break;
      t -= w[g];
    }
    if (g >= 6 || this.vasijas[g] === 0) g = this.vasijas.findIndex((n) => n > 0);
    this.vasijas[g]--;
    this.tiestos++;
    this.version++;
    this.sincronizarObjetos();
    return true;
  }

  // ---------------------------------------------------------------- la pasada

  /** Cada ELAB_PERIOD: los muertos dejan su herramienta, el trabajo de cocer, los objetos y, una vez por día, los avisos. */
  run(): void {
    const sim = this.sim;
    const ag = sim.agents;
    this.ensureAgents(ag.capacity);
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) continue;
      for (const h of [this.mano, this.cinto, this.ropa]) {
        const k = h[a];
        if (k >= 0) {
          this.holder[k] = -1;
          h[a] = -1;
          this.version++;
        }
      }
      this.oficio[a] = 0;
    }
    this.cocer();
    this.sincronizarObjetos();
    this.armas?.run();
    if (sim.tick % TICKS_PER_DAY < ELAB_PERIOD) this.dia();
  }

  /**
   * Una vez por día (tramo 2): el odre y el abrigo van de la repisa a quien los necesita (los de su hueco no cambian
   * de mano por trabajo); el abrigo se gasta en la estación fría y abriga (pensamientos); los pozales y la dotación
   * de la cuadrilla N1; la carta del banco.
   */
  private diaTramo2(): void {
    const sim = this.sim;
    if (this.lascas > 0) this.lascas--; // se barren de a poco
    const ag = sim.agents;
    const agua = aguaOf(sim);
    const frio = this.haceFrioAhora();
    const duro = this.lugarFrio();
    const pp = sim.people;
    let faltanAbrigo = 0;
    for (let a = 0; a < ag.count; a++) {
      if (ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      const pid = ag.nameId[a];
      // El odre: a quien tuvo sed (trabaja lejos del agua).
      if (this.cinto[a] < 0 && agua && a < agua.thirst.length && agua.thirst[a] > 0) {
        const r = this.mejorEnRepisa(Forma.Odre, pid);
        if (r >= 0) {
          this.holder[r] = a;
          this.cinto[a] = r;
          this.version++;
        }
      }
      // El abrigo: a todos cuando hace frío (o antes, donde hiela fuerte). Los mayores primero (los únicos a los que
      // el frío mata): si no queda ninguno en la repisa, un joven le cede el suyo (REV3-07).
      if (this.ropa[a] < 0 && (frio || (duro && dateOf(sim.tick).season === 2))) {
        let r = this.mejorEnRepisa(Forma.Abrigo, pid);
        if (r < 0 && pp?.lifeStage?.(pid) === 2) {
          for (let b = 0; b < ag.count && b < this.ropa.length; b++)
            if (this.ropa[b] >= 0 && ag.activity[b] !== Activity.Dead && pp.lifeStage(ag.nameId[b]) !== 2) {
              r = this.ropa[b];
              this.ropa[b] = -1;
              break;
            }
        }
        if (r >= 0) {
          this.holder[r] = a;
          this.ropa[a] = r;
          this.version++;
        }
      }
      const k = this.ropa[a];
      if (frio) {
        if (k >= 0) {
          const t0 = this.tramo(k);
          if (this.dur[k] > 0) this.dur[k]--;
          if (this.dur[k] === 0) {
            this.romper(k, a);
            continue;
          }
          if (this.tramo(k) !== t0) this.version++;
          pp?.addThought(pid, this.tramo(k) >= 2 ? "abrigo_raido" : this.mat[k] === MAT_PIEL_BLANCA ? "abrigo_blanco" : "abrigado");
          // Ficha G32: el abrigo de cuero curtido trae abarcas: pies secos en la helada.
          if (this.mat[k] === MAT_CUERO) pp?.addThought(pid, "pies_secos");
        } else {
          faltanAbrigo++;
          // Solo donde hiela fuerte (otoño e invierno) y quien anda en la superficie: el frío pesa (con aviso antes).
          if (duro && sim.map.zOf(ag.pos[a]) === 0 && this.sabe("ropa_cosida")) pp?.addThought(pid, "frio_sin_abrigo");
        }
      }
    }
    // El aviso de los abrigos, en otoño donde hiela fuerte (antes del invierno) o al empezar el frío.
    const d = dateOf(sim.tick);
    const pideAbr = this.abrigosPide();
    const hayAbr = this.cuenta(this.cTmp)[Forma.Abrigo];
    if (pideAbr > hayAbr && this.abrigoDia !== d.year * 4 + d.season && (d.season === 2 || frio)) {
      this.abrigoDia = d.year * 4 + d.season;
      sim.say(ELAB.faltanAbrigos(pideAbr - hayAbr));
    }
    void faltanAbrigo;
    this.pozalesDia();
    this.dotacionN1();
    this.cartaBanco();
  }

  // ---------------------------------------------------------------- pozal (G7)

  /** Lo que le queda al pozal del pozo de la casilla `pos` (POZAL_DUR nuevo), o -1 si el pozo no tiene pozal. */
  pozalDe(pos: number): number {
    return this.pozales.get(pos) ?? -1;
  }

  /** ¿Se puede sacar agua del pozo? (sin pozal y sin quien sepa hacer otro, el pozo riega pero no da de beber). */
  pozalSirve(pos: number): boolean {
    const v = this.pozales.get(pos);
    return v === undefined || v > 0;
  }

  /**
   * Una vez por día: cada pozo con agua gasta su pozal (una sacada por bebedor). Roto, se cuelga otro: de cuero si se
   * sabe ("Piel que no se pudre") y hay piel; si no, uno de fibra trenzada que dura la mitad. Solo sin piel ni tallos
   * el pozo se queda sin pozal (riega, pero no da de beber) hasta que haya.
   */
  private pozalesDia(): void {
    const sim = this.sim;
    const agua = aguaOf(sim);
    if (!agua) return;
    const sa = stoneAgeOf(sim);
    const sabe = this.sabe("odre");
    const vivos = new Set<number>();
    const colgar = (pos: number, aviso: boolean): void => {
      if (sabe && sa && sa.hide >= 1 + this.pielPiso()) {
        sa.hide--;
        if (this.cuerda > 0) this.cuerda--;
        this.pozales.set(pos, POZAL_DUR);
        if (aviso) sim.say(ELAB.pozalNuevo);
      } else if (sa && sa.fuel >= 1) {
        sa.fuel--;
        this.pozales.set(pos, POZAL_DUR >> 1);
      } else if (aviso) sim.say(ELAB.pozalRoto);
      agua.obras.version++;
    };
    for (const p of agua.obras.pozos) {
      if (!p.done) continue;
      vivos.add(p.pos);
      let v = this.pozales.get(p.pos);
      if (v === undefined) {
        // El primer pozal lo cuelga quien cavó el pozo (de la piel que haya, o de la expedición).
        this.pozales.set(p.pos, POZAL_DUR);
        continue;
      }
      if (v <= 0) {
        colgar(p.pos, false);
        continue;
      }
      const uso = Math.max(1, Math.ceil(sim.agents.livingDetailed() / 4));
      const antes = v;
      v = Math.max(0, v - uso);
      this.pozales.set(p.pos, v);
      const umbral = Math.floor((POZAL_DUR * TRAMO_DESDE[2]) / 100);
      if (antes > umbral && v <= umbral) sim.say(ELAB.pozalPorRomperse(sabe));
      if (v === 0) colgar(p.pos, true);
    }
    for (const pos of [...this.pozales.keys()]) if (!vivos.has(pos)) this.pozales.delete(pos);
  }

  /** El texto del pozal para la tarjeta del pozo ("Pozal de cuero · usado"). */
  pozalTexto(pos: number): string {
    const v = this.pozales.get(pos);
    if (v === undefined) return "";
    if (v <= 0) return "Sin pozal: riega, pero no da de beber hasta que haya piel o tallos para otro.";
    const pct = Math.floor((v * 100) / POZAL_DUR);
    const t = pct > TRAMO_DESDE[0] ? 0 : pct > TRAMO_DESDE[1] ? 1 : pct > TRAMO_DESDE[2] ? 2 : 3;
    return ELAB.pozal(tramoDe(Forma.Odre, t));
  }

  // ---------------------------------------------------------------- odre (G7)

  /**
   * El gancho de la sed (agua.ts): quien no llega al agua hoy y lleva el odre lleno bebe de él (la sed le aparece un
   * día más tarde). Devuelve true si bebió. Solo mejora lo de siempre.
   */
  beberOdre(a: number): boolean {
    const k = a >= 0 && a < this.cinto.length ? this.cinto[a] : -1;
    if (k < 0 || !this.odreLleno[a]) return false;
    this.odreLleno[a] = 0;
    if (this.dur[k] > 0) this.dur[k] = Math.max(0, this.dur[k] - 1);
    if (!(this.hitos & H_ODRE)) {
      this.hitos |= H_ODRE;
      const sim = this.sim;
      vistaOf(sim)?.momentoOtro("piel_raspada", "Primer odre", ELAB.momentoOdre(firstName(sim, sim.agents.nameId[a])), sim.agents.nameId[a], sim.agents.pos[a]);
    }
    if (this.dur[k] === 0) this.romper(k, a);
    this.version++;
    return true;
  }

  /** El gancho del agua: quien llegó al agua llena su odre. */
  llenarOdre(a: number): void {
    if (a >= 0 && a < this.cinto.length && this.cinto[a] >= 0 && !this.odreLleno[a]) {
      this.odreLleno[a] = 1;
      this.version++;
    }
  }

  /** El momento del primer canasto lleno (E4). */
  primerCanasto(a: number): void {
    if (this.hitos & H_CANASTO) return;
    this.hitos |= H_CANASTO;
    const sim = this.sim;
    const pid = sim.agents.nameId[a];
    vistaOf(sim)?.momentoOtro("cesteria", "Primer canasto", ELAB.momentoCanasto(firstName(sim, pid)), pid, sim.agents.pos[a]);
  }

  // ---------------------------------------------------------------- N1 (dotación)

  /** Dotación de herramientas de la cuadrilla N1 (0..100): lo que hay en la repisa sobre una cada diez trabajadores. */
  dotacion = 0;
  private dotacionN1(): void {
    const sim = this.sim;
    const ag = sim.agents;
    const n1 = Math.max(0, ag.alive - ag.livingDetailed());
    if (n1 <= 0) {
      this.dotacion = 0;
      return;
    }
    const pide = Math.max(1, Math.ceil(n1 / 10));
    const hay = this.herramientasGuardadas();
    this.dotacion = Math.min(100, Math.floor((hay * 100) / pide));
    // Gastan la pila a una tasa: la peor de la repisa pierde un punto por cada diez trabajadores (tope 20 por día).
    let worst = -1;
    for (let k = 0; k < this.n; k++)
      if (!(this.flags[k] & FL_LIBRE) && this.holder[k] === -1 && this.forma[k] < MANO_HASTA && !this.nid[k] && (worst < 0 || this.dur[k] < this.dur[worst])) worst = k;
    if (worst >= 0) {
      this.dur[worst] = Math.max(0, this.dur[worst] - Math.min(20, pide));
      if (this.dur[worst] === 0) this.romper(worst, -1);
    }
  }

  /** Lo que la dotación suma al rendimiento de la cuadrilla N1 (%, de 0 a 10): consecuencia de lo que hay en la repisa. */
  n1Extra(): number {
    return Math.floor(this.dotacion / 10);
  }

  // ---------------------------------------------------------------- el banco y su carta (regla 15, cimiento 13)

  /**
   * Carta del artesano: el dueño del rincón (o quien más talla) pide un banco cuando su taller está en un cuarto propio
   * sin banco y ya hizo BANCO_PIDE piezas ahí; hace falta Piedra pulida. Sí: lo tallan (tres piedras); No: un año.
   */
  private cartaBanco(): void {
    const sim = this.sim;
    if (this.bancoCard >= 0) {
      if (!sim.cards.some((c) => c.id === this.bancoCard)) this.bancoCard = -1;
      return;
    }
    if (this.bancoSi || sim.tick < this.bancoNo || this.sinBanco < BANCO_PIDE || !this.sabe("herramienta_dura")) return;
    const tl = obrasOf(sim)?.tallerDeOficio(TallerTipo.Tallado);
    if (!tl || tl.grado < TallerGrado.Taller || tl.banco) return;
    const who = tl.dueno >= 0 ? tl.dueno : -1;
    const a = who >= 0 ? firstName(sim, who) : "Quien talla";
    this.bancoCard = sim.addCard({
      title: ELAB.bancoCarta(a),
      text: ELAB.bancoTexto(a),
      options: ELAB.bancoOpciones.slice(),
      ...(who >= 0 ? { personId: who } : {}),
      gravity: "buena",
      cause: ELAB.bancoCausa(a, this.sinBanco),
      source: "elab:banco",
      auto: 1,
      lugar: tl.pos,
    });
  }

  /** Respuesta a la carta del banco. */
  responder(card: number, option: number): void {
    if (card >= 0 && card === this.aprCard) return this.responderAprendiz(option);
    if (card >= 0 && card === this.pruebaCard) return this.responderPrueba(option);
    if (card >= 0 && card === this.of.cartaMat) return responderMaterial(this, option);
    if (card < 0 || card !== this.bancoCard) return;
    this.bancoCard = -1;
    const sim = this.sim;
    const tl = obrasOf(sim)?.tallerDeOficio(TallerTipo.Tallado);
    const a = tl && tl.dueno >= 0 ? firstName(sim, tl.dueno) : "quien talla";
    if (option === 0) {
      this.bancoSi = 1;
      sim.say(ELAB.bancoSi(a));
    } else {
      this.bancoNo = sim.tick + BANCO_NO_TICKS;
      this.sinBanco = 0;
      sim.say(ELAB.bancoNo);
    }
    this.version++;
  }

  /** El gancho de obras.ts (`bancoHook`): ¿hay un banco de trabajo en el cuarto de estas casillas? */
  bancoEn(tiles: Int32Array): boolean {
    for (let k = 0; k < this.n; k++) {
      if (this.flags[k] & FL_LIBRE || this.forma[k] !== Forma.Banco || this.sitio[k] < 0) continue;
      for (let j = 0; j < tiles.length; j++) if (tiles[j] === this.sitio[k]) return true;
    }
    return false;
  }

  /** Crea (o quita) el trabajo de cocer en la fosa. */
  private cocer(): void {
    const sim = this.sim;
    const jobs = this.st.jobs;
    const vi = vistaOf(sim);
    const quiere = sim.saber?.unlocked("vasijas") === true && this.vasijasTotal() < this.vasijasPide();
    let fosa = vi?.objeto(OBJ_FOSA);
    if (!fosa && quiere && vi) fosa = vi.ponerCerca(OBJ_FOSA, 2, 6, false) ?? undefined;
    for (let id = 0; id < jobs.high; id++) {
      if (jobs.target[id] < 0 || jobs.kind[id] !== JOB_COCER) continue;
      if (!fosa || jobs.target[id] !== fosa.pos || (!quiere && jobs.claim[id] < 0)) cancelJob(sim, this.st, id);
      else return;
    }
    if (quiere && fosa && jobs.jobAt[fosa.pos] < 0 && sim.map.tiles[fosa.pos] === Tile.Open) jobs.create(fosa.pos, JOB_COCER);
  }

  /** La repisa (G3), la fosa y los tiestos en el mapa, con su número (vista.ts los dibuja). */
  sincronizarObjetos(): void {
    const vi = vistaOf(this.sim);
    if (!vi) return;
    const sim = this.sim;
    // Repisa: junto al rincón de tallado (o la hoguera más vieja) cuando hay algo que guardar.
    let rep = vi.objeto(OBJ_REPISA);
    const hay = this.vivas();
    if (!rep && hay > 0) {
      const spot = stoneAgeSystemOf(sim)?.carveSpot?.() ?? -1;
      rep = vi.ponerCerca(OBJ_REPISA, 1, 3, true, spot >= 0 ? spot : undefined) ?? undefined;
    }
    if (rep) vi.ponerN(rep, this.nivelRepisa());
    const fosa = vi.objeto(OBJ_FOSA);
    if (fosa) vi.ponerN(fosa, sim.tick < this.fosaHasta ? 1 : 0);
    let ti = vi.objeto(OBJ_TIESTOS);
    if (!ti && this.tiestos > 0) {
      const v = vi.objeto(OBJ_VASIJAS);
      ti = vi.ponerCerca(OBJ_TIESTOS, 1, 3, true, v ? v.pos : undefined) ?? undefined;
    }
    if (ti) vi.ponerN(ti, this.tiestos);
    // Lascas en el suelo del rincón (o junto a la repisa): lo que deja tallar y lo que se rompe de piedra.
    let la = vi.objeto(OBJ_LASCAS);
    if (!la && this.lascas > 0) {
      const spot = stoneAgeSystemOf(sim)?.carveSpot?.() ?? -1;
      const near = spot >= 0 ? spot : rep ? rep.pos : undefined;
      if (near !== undefined) la = vi.ponerCerca(OBJ_LASCAS, 1, 2, false, near) ?? undefined;
    }
    if (la) vi.ponerN(la, Math.min(9, this.lascas));
    const v = vi.objeto(OBJ_VASIJAS);
    if (v) {
      const best = this.mejorVasija();
      vi.ponerN(v, Math.min(0xfff, this.vasijasTotal()) | (best >= Grado.Fino ? 0x1000 : 0) | (best >= Grado.Maestro ? 0x2000 : 0));
    } else if (this.vasijasTotal() > 0) {
      const o = vi.ponerCerca(OBJ_VASIJAS, 2, 4, true);
      if (o) vi.ponerN(o, this.vasijasTotal());
    }
  }

  private mejorVasija(): number {
    for (let g = 5; g >= 0; g--) if (this.vasijas[g] > 0) return g;
    return -1;
  }

  /** Nivel de la repisa (0 vacía, 1 poco, 2 la mitad, 3 casi, 4 llena) contra la reserva. */
  nivelRepisa(): number {
    const r = this.reserva(this.rTmp);
    const c = this.cuenta(this.cTmp);
    let pide = 0, hay = 0;
    for (let f = 0; f < Forma.Vasija; f++) {
      pide += r[f];
      hay += Math.min(c[f], r[f]);
    }
    let enRepisa = 0;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.holder[k] === -1) enRepisa++;
    if (enRepisa === 0) return 0;
    if (pide === 0) return 4;
    const pct = Math.floor((hay * 100) / pide);
    return pct >= 100 ? 4 : pct >= 75 ? 3 : pct >= 50 ? 2 : 1;
  }

  /** Una vez por día: lo raro que llega, la falta en la reserva (aviso a los 3 días) y la falta larga (crónica). */
  private dia(): void {
    const sim = this.sim;
    const day = Math.floor(sim.tick / TICKS_PER_DAY);
    if (day === this.diaAviso) return;
    this.diaAviso = day;
    this.diaTramo2();
    this.manoDia();
    this.aprendicesDia();
    this.pruebaDia();
    oficiosDia(this);
    // La demanda del día entra en la media; lo de hoy pasa a ayer.
    const hoy = this.usaronHoy(this.otrosTmp);
    for (let f = 0; f < Forma.Vasija; f++) {
      const d = this.demanda[f], x = hoy[f] * 16;
      this.demanda[f] = x > d ? x : d - Math.ceil((d - x) / 24);
    }
    for (let a = 0; a < this.usa.length; a++) this.usa[a] = (this.usa[a] & 0xff) << 8;
    // Lo raro se guarda (G13).
    for (let i = 0; i < MATERIALES.length; i++) {
      const m = MATERIALES[i];
      if (!m.escogido || this.rarasDichas & (1 << i)) continue;
      const mined = sim.mined[m.mat] ?? 0;
      if (mined > 0 && mined < RARA_MIN) {
        this.rarasDichas |= 1 << i;
        sim.say(ELAB.raraLlega(m.nombre));
      }
    }
    // La falta.
    const r = this.reserva(this.rTmp);
    const c = this.cuenta(this.cTmp);
    let pide = 0, hay = 0;
    for (let f = 0; f < Forma.Vasija; f++) {
      pide += r[f];
      hay += Math.min(c[f], r[f]);
    }
    if (pide > 0 && hay * 2 < pide) this.faltaDias++;
    else this.faltaDias = 0;
    if (this.faltaDias === FALTA_DIAS) {
      const sin = this.sinHerramienta();
      sim.say(ELAB.faltaReserva(pide - hay, sin || "trabajadores"));
    }
    // El invierno (o la estación) sin picos: la repisa sin un pico y mineros cavando a mano diez días.
    if (r[Forma.Pico] > 0 && c[Forma.Pico] === 0) this.vaciaDias++;
    else this.vaciaDias = 0;
    const d = dateOf(sim.tick);
    const key = d.year * 4 + d.season;
    if (this.vaciaDias >= VACIA_DIAS && this.vaciaDicha !== key) {
      this.vaciaDicha = key;
      const est = ["primavera", "verano", "otoño", "invierno"][d.season] ?? "invierno";
      sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 2, s: "pieza:falta:pico", x: ELAB.cronicaFalta(est, "picos") });
    }
  }

  /** "2 mineros cavando" / "1 cazador": quiénes trabajan sin la herramienta de su oficio hoy. */
  private sinHerramienta(): string {
    const ag = this.sim.agents;
    const n = new Int32Array(NUM_FORMAS);
    for (let a = 0; a < ag.count && a < this.oficio.length; a++) {
      const o = this.oficio[a];
      if (!o || ag.tier[a] !== Tier.Detailed || ag.activity[a] === Activity.Dead) continue;
      if (!this.tiene(a, o - 1)) n[o - 1]++;
    }
    const nombres = ["minero", "cazador", "granjero", "segador", "tallador", "pescador", "recolector"];
    const verbos = ["cavando", "cazando", "sembrando", "cosechando", "tallando", "pescando", "juntando"];
    const parts: string[] = [];
    for (let f = 0; f < Forma.Vasija; f++)
      if (n[f] > 0) parts.push(`${n[f]} ${nombres[f]}${n[f] === 1 ? "" : f === 1 || f === 4 ? "es" : "s"} ${verbos[f]}`);
    return parts.slice(0, 2).join(" y ");
  }

  // ---------------------------------------------------------------- lo que ve la pantalla

  private ctx(k: number): CausaCtx {
    return { forma: this.forma[k], mat: this.mat[k], autor: firstName(this.sim, this.autor[k]), herrGrado: this.herrG[k] };
  }

  /** La tarjeta de la pieza `k`. */
  piezaVista(k: number): PiezaVista | null {
    if (k < 0 || k >= this.n || this.flags[k] & FL_LIBRE) return null;
    const sim = this.sim;
    const f = this.forma[k];
    const g = this.grado[k];
    const t = this.tramo(k);
    const nombre = nombrePieza(f, this.mat[k], (this.flags[k] & FL_PULIDA) !== 0);
    const exp = (this.flags[k] & FL_EXPEDICION) !== 0;
    const ajena = (this.flags[k] & FL_AJENA) !== 0;
    const sinAutor = !exp && !ajena && this.autor[k] < 0; // (puesta a mano en una prueba o demo): como de la expedición
    const autor = exp || ajena || sinAutor ? "" : firstName(sim, this.autor[k]);
    const anio = dateOf(this.tick[k]).year + 1;
    const mtro = this.autor[k] >= 0 ? this.maestroDe.get(this.autor[k]) : undefined;
    let hecho = exp || sinAutor ? ELAB.expedicion : ajena ? (this.origenHook?.(k) ?? ELAB.ajena) : mtro !== undefined ? ELAB.hechoTaller(autor, firstName(sim, mtro), anio) : ELAB.hecho(autor, anio);
    if (this.atadas[k]) hecho += ` ${ELAB.atada(this.atadas[k])}`;
    const nm0 = this.nid[k] ? this.nombres.get(this.nid[k]) : undefined;
    let pr = exp || ajena || sinAutor ? `${gradoDe(f, g)[0].toUpperCase()}${gradoDe(f, g).slice(1)}: ${exp || sinAutor ? "la trajo la expedición" : "vino de afuera"}.` : porque(this.pts.subarray(k * NUM_PTS, k * NUM_PTS + NUM_PTS), this.ctx(k));
    // La obra (regla 6): la del arrebato no sale de la cuenta (lo dice); la de la mano encendida es una de maestro que
    // la mano volvió obra: sus causas son las de siempre, más la mano.
    if (g === Grado.Obra && nm0?.por === "arrebato") pr = ELAB.obraArrebato(nombrePieza(f, this.mat[k], (this.flags[k] & FL_PULIDA) !== 0));
    else if (g === Grado.Obra && !exp && !ajena && !sinAutor) pr = `Obra${pr.slice(pr.indexOf(":"))} ${ELAB.manoObra}`;
    const out: PiezaVista = {
      l1: ELAB.l1(nombre, gradoDe(f, g), GRADOS[g].marca, tramoDe(f, t)),
      porque: pr,
      hecho,
      lleva: ELAB.lleva(nombre, gradoDe(f, g), autor, tramoDe(f, t)),
      pct: Math.floor((this.dur[k] * 100) / Math.max(1, this.max[k])),
      tramo: t,
      atadas: this.atadas[k],
      grado: g,
    };
    const nm = this.nid[k] ? this.nombres.get(this.nid[k]) : undefined;
    if (nm) {
      out.nombre = ELAB.nombre(nm.w, nm.g || nm.w);
      const d = sociedadOf(sim)?.duenoDe(this.nid[k]) ?? -1;
      if (d >= 0) out.dueno = ELAB.dueno(sim.names[d] ?? "alguien");
      out.lleva = `${out.lleva} ${out.nombre}`;
    }
    if (this.flags[k] & FL_FIRMA && this.autor[k] >= 0) out.marca = marcaDe(sim.names[this.autor[k]] ?? "");
    if (!ajena) out.estilo = ELAB.estilo(this.motivo());
    if (f < MANO_HASTA && f !== Forma.Cesto) out.extra = this.flags[k] & FL_RESINA ? ELAB.resina : ELAB.sinResina;
    if (this.holder[k] === EXPUESTA) out.extra = nm0?.por === "prueba" ? ELAB.prueba : ELAB.expuesta;
    // C5d: el trofeo no lo hizo nadie: lo trajo quien cazó la bestia.
    if (f === FORMA_TROFEO) {
      const gr = nm0?.g?.startsWith(PIEZAS_CRIATURA.HUESOS) ? nm0.g.slice(PIEZAS_CRIATURA.HUESOS.length) : "una Grande";
      const de = this.mat[k] === MAT_RESTOS_GRANDE ? PIEZAS_CRIATURA.deGrande(gr) : PIEZAS_CRIATURA.deAlbadon;
      out.hecho = PIEZAS_CRIATURA.trofeoExtra(autor || "alguien", de, anio);
      out.porque = `${gradoDe(f, g)[0].toUpperCase()}${gradoDe(f, g).slice(1)}: ${MATERIALES[this.mat[k]]?.causa ?? "de una bestia"}; no lo hizo la mano.`;
      delete out.extra;
      // C5e: lo que se raspó para la olla queda en la pieza (criaturas/piezas.ts).
      const es = MATERIALES[this.mat[k]]?.esencia;
      const r = es ? raspadurasDe(this.dur[k], this.max[k], es.n) : 0;
      if (es && r > 0) out.extra = TROFEO_RASPA.tarjeta(r, Math.max(0, es.n - r));
    } else if (f === Forma.Abrigo && this.mat[k] === MAT_PIEL_BLANCA) out.extra = PIEZAS_CRIATURA.abrigoBlanco;
    else if ((f === Arma.Escudo || f === Arma.Casco) && placaVista(this.mat[k])) out.extra = PIEZAS_CRIATURA.placas(MATERIALES[this.mat[k]].nombre);
    const mx = this.metal?.extra(this.mat[k]); // 10a: de qué metal y por qué dura más
    if (mx) out.extra = out.extra ? `${mx} ${out.extra}` : mx;
    return out;
  }

  /**
   * Fase 8e, tramo C5d: el trofeo de una bestia (el cuerno espiral o la crin blanca del albadón, los restos de una
   * Grande) en la repisa, EXPUESTO: con nombre en la lengua, de quien la cazó (`pid`, la sociedad lo hereda) y su hecho
   * en la crónica. `gloss`: lo que quiere decir su nombre, si se sabe (los restos de la Grande). Devuelve su índice.
   */
  ponerTrofeo(mat: number, pid: number, de: string, gloss?: string): number {
    const sim = this.sim;
    const k = this.nueva(FORMA_TROFEO, mat, Grado.Fino, null, pid, 0, -1);
    this.holder[k] = EXPUESTA;
    this.nombrar(k, "trofeo", pid, gloss ? { w: "", g: gloss } : undefined);
    const nm = this.nombres.get(this.nid[k]);
    const w = nm?.w ?? "";
    const gr = gloss?.startsWith(PIEZAS_CRIATURA.HUESOS) ? gloss.slice(PIEZAS_CRIATURA.HUESOS.length) : undefined;
    const pieza = PIEZAS_CRIATURA.dicho(MATERIALES[mat]?.id ?? "", gr);
    const full = pid >= 0 ? (sim.names[pid] ?? "Alguien") : "Alguien";
    sim.cronica?.record({ t: sim.tick, k: HechoTipo.Otro, i: 3, a: pid >= 0 ? pid : undefined, s: `pieza:trofeo:${MATERIALES[mat]?.id ?? "bestia"}`, s2: w, x: mat === MAT_RESTOS_GRANDE ? PIEZAS_CRIATURA.cronicaRestos(full, pieza, w) : PIEZAS_CRIATURA.cronicaTrofeo(full, pieza, de, w) });
    sim.say(PIEZAS_CRIATURA.registroTrofeo(pid >= 0 ? firstName(sim, pid) : "La colonia", pieza, w));
    return k;
  }

  /** El motivo del estilo de la colonia (regla 9): sale de la semilla de su lengua. */
  motivo(): string {
    const L = lenguaOf(this.sim);
    const seed = L ? hashString(L.describe(0).name) : 0;
    return MOTIVOS[seed % MOTIVOS.length];
  }

  /** La ficha: lo que lleva al cinto (odre) y en el cuerpo (abrigo), y su título de oficio. */
  fichaTramo2(a: number): { cinto?: string; ropa?: string; titulo?: string; mano?: string } {
    const sim = this.sim;
    const out: { cinto?: string; ropa?: string; titulo?: string; mano?: string } = {};
    const pid0 = a >= 0 && a < sim.agents.count ? sim.agents.nameId[a] : -1;
    const mn = pid0 >= 0 ? this.manoDe(pid0) : 0;
    const extra: string[] = [];
    if (mn) extra.push(ELAB.manoFicha(mn));
    const m = pid0 >= 0 ? this.maestroDe.get(pid0) : undefined;
    if (m !== undefined) extra.push(ELAB.fichaAprendiz(firstName(sim, m)));
    for (const [ap, ma] of this.maestroDe) if (ma === pid0) extra.push(ELAB.fichaMaestroDe(firstName(sim, ap)));
    const j = pid0 >= 0 ? this.juegaA(pid0) : -1;
    if (j >= 0) extra.push(ELAB.fichaJuega(ELAB.juguetes[j]));
    if (pid0 >= 0 && pid0 === this.of.hila) extra.push(OFICIOS.fichaHila);
    if (pid0 >= 0 && pid0 === this.of.carpintero) extra.push(OFICIOS.fichaCarpintero);
    if (pid0 >= 0 && pid0 === this.of.curte && this.of.tinaN > 0)
      extra.push(OFICIOS.fichaCurte(this.of.tinaN, Math.max(1, Math.ceil((this.of.tinaHasta - sim.tick) / TICKS_PER_DAY))));
    const ar = this.armas && a >= 0 ? this.armas.ficha(a) : "";
    if (ar) extra.push(ar);
    if (extra.length) out.mano = extra.join(" ");
    const c = a >= 0 && a < this.cinto.length ? this.cinto[a] : -1;
    // Ficha G32: dice de qué es (piel, cuero curtido o tela); el abrigo de cuero curtido trae abarcas.
    if (c >= 0) out.cinto = ELAB.cinto(nombrePieza(this.forma[c], this.mat[c], false), this.odreLleno[a] === 1, tramoDe(this.forma[c], this.tramo(c)));
    const r = a >= 0 && a < this.ropa.length ? this.ropa[a] : -1;
    if (r >= 0) out.ropa = ELAB.ropa(nombrePieza(this.forma[r], this.mat[r], false) + (this.mat[r] === MAT_CUERO ? OFICIOS.conAbarcas : ""), gradoDe(this.forma[r], this.grado[r]), tramoDe(this.forma[r], this.tramo(r)));
    const t = a >= 0 && a < sim.agents.count ? this.tituloDe(sim.agents.nameId[a]) : "";
    if (t) out.titulo = t;
    return out;
  }

  /** Los puntos guardados de la pieza (para la prueba "nunca miente"). */
  puntosDe(k: number): Int8Array {
    return this.pts.slice(k * NUM_PTS, k * NUM_PTS + NUM_PTS);
  }

  /** La tarjeta del objeto de la elaboración en la casilla `i` (repisa, fosa, tiestos o vasijas), o null. */
  tarjetaEn(i: number): ElabTarjeta | null {
    const o = vistaOf(this.sim)?.objetoEn(i);
    if (!o || (o.t !== OBJ_REPISA && o.t !== OBJ_FOSA && o.t !== OBJ_TIESTOS && o.t !== OBJ_VASIJAS && o.t !== OBJ_BANCO && o.t !== OBJ_LASCAS && o.t < OBJ_TINA)) return null;
    return this.tarjeta(o);
  }

  tarjeta(o: Objeto): ElabTarjeta | null {
    const sim = this.sim;
    if (o.t === OBJ_REPISA) return this.tarjetaRepisa();
    if (o.t === OBJ_FOSA) {
      const sabe = sim.saber?.unlocked("vasijas") === true;
      const job = this.jobCocer();
      const who = job >= 0 && this.st.jobs.claim[job] >= 0 ? firstName(sim, sim.agents.nameId[this.st.jobs.claim[job]]) : "";
      const lineas = [!sabe ? ELAB.fosaOlvidada : who ? ELAB.fosaCociendo(who) : sim.tick < this.fosaHasta ? "Humea: acaban de sacar una tanda." : ELAB.fosaFria];
      if (sabe && this.barroDe() === MAT_BARRO) lineas.push(ELAB.fosaSinBarro);
      lineas.push(ELAB.vasijasPide(this.vasijasTotal(), this.vasijasPide()));
      const vi = vistaOf(sim);
      if (!(vi && vi.hornoCerca(o.pos))) lineas.push("Le falta: horno (en fosa se rajan algunas).");
      return { titulo: ELAB.fosa, lineas, aviso: "", reserva: { fam: FAM_VASIJAS, nivel: this.nivel[FAM_VASIJAS], porque: ELAB.reservaPorqueVasijas[this.nivel[FAM_VASIJAS]] } };
    }
    if (o.t === OBJ_TIESTOS) return { titulo: ELAB.tiestos, lineas: [ELAB.tiestosTexto(this.tiestos)], aviso: "" };
    if (o.t === OBJ_LASCAS) return { titulo: "Lascas", lineas: ["Lo que salta al tallar y lo que queda de las herramientas de piedra rotas."], aviso: "" };
    if (o.t === OBJ_BANCO) {
      let k = -1;
      for (let j = 0; j < this.n; j++) if (!(this.flags[j] & FL_LIBRE) && this.forma[j] === Forma.Banco && this.sitio[j] === o.pos) k = j;
      const pv = k >= 0 ? this.piezaVista(k) : null;
      const lineas = pv ? [pv.l1, pv.porque, pv.hecho] : ["Banco de piedra pulida."];
      lineas.push("Con él, el rincón de tallado es un taller completo: las piezas suman dos puntos de lugar.");
      return { titulo: ELAB.banco, lineas, aviso: "" };
    }
    if (o.t === OBJ_VASIJAS) return this.tarjetaVasijas();
    if (o.t === OBJ_ARMERO) return this.armas ? this.armas.tarjeta() : null;
    return this.tarjetaOficio(o);
  }

  /** El motivo de la colonia como índice de MOTIVOS (para dibujarlo: el estilo de la cultura en los sprites). */
  estiloIdx(): number {
    if (this.estiloCache < 0) {
      const L = lenguaOf(this.sim);
      this.estiloCache = (L ? hashString(L.describe(0).name) : 0) % MOTIVOS.length;
    }
    return this.estiloCache;
  }
  private estiloCache = -1;

  /**
   * La pestaña "Hecho a mano" del almacén (ficha §"Ver lo que hay"): por familia, cuántas, las calidades (cinco tramos:
   * tosco, común, bueno, fino, de maestro u obra), la reserva con su nivel (herramientas y recipientes), las formas
   * con su cuenta y las piezas con nombre; abajo, lo de los oficios (cuero, hilo, tela, mantas). Puro.
   */
  hechoVista(): HechoVista {
    const sim = this.sim;
    const fams: HechoFamilia[] = [];
    for (let fam = 0; fam < NUM_FAM; fam++) fams.push({ fam, n: 0, grados: [0, 0, 0, 0, 0], formas: [], nombres: [] });
    const porForma = new Int32Array(NUM_FORMAS);
    for (let k = 0; k < this.n; k++) {
      if (this.flags[k] & FL_LIBRE) continue;
      const f = this.forma[k];
      const fd = FORMAS[f];
      if (!fd) continue;
      const fa = fams[fd.fam];
      fa.n++;
      fa.grados[Math.min(4, this.grado[k])]++;
      porForma[f]++;
      const nm = this.nid[k] ? this.nombres.get(this.nid[k]) : undefined;
      if (nm && fa.nombres.length < 6) {
        const d = this.holder[k] >= 0 && this.holder[k] < sim.agents.count ? sim.agents.nameId[this.holder[k]] : this.autor[k];
        fa.nombres.push({ w: nm.w, g: nm.g, pieza: nombrePieza(f, this.mat[k], (this.flags[k] & FL_PULIDA) !== 0), de: d >= 0 ? firstName(sim, d) : "" });
      }
    }
    // Las vasijas van en pilas (no son piezas): cuentan en recipientes.
    for (let g = 0; g < this.vasijas.length; g++) {
      fams[1].n += this.vasijas[g];
      fams[1].grados[Math.min(4, g)] += this.vasijas[g];
    }
    porForma[Forma.Vasija] += this.vasijasTotal();
    for (let f = 0; f < NUM_FORMAS; f++) if (porForma[f] > 0) fams[FORMAS[f].fam].formas.push({ nombre: porForma[f] === 1 ? FORMAS[f].nombre : FORMAS[f].plural, n: porForma[f] });
    const r = this.reserva(new Int32Array(NUM_FORMAS));
    const c = this.cuenta(new Int32Array(NUM_FORMAS));
    let pide = 0, hay = 0;
    for (let f = 0; f < Forma.Vasija; f++) {
      pide += r[f];
      hay += Math.min(c[f], r[f]);
    }
    fams[0].reserva = { hay, pide, nivel: this.nivel[FAM_HERR] };
    fams[1].reserva = { hay: this.vasijasTotal(), pide: this.vasijasPide(), nivel: this.nivel[FAM_VASIJAS] };
    const of = this.of;
    const oficios: string[] = [];
    if (of.cuero || of.tinaN) oficios.push(OFICIOS.cueroHay(of.cuero));
    if (of.hilo) oficios.push(OFICIOS.hiloHay(of.hilo));
    if (of.tela) oficios.push(OFICIOS.telaHay(of.tela));
    if (of.mantas) oficios.push(OFICIOS.mantas(of.mantas, obrasOf(sim)?.lugaresDormir() ?? 0));
    return { familias: fams, oficios, estilo: ELAB.estilo(this.motivo()) };
  }

  /** Tramo 3: las tarjetas de la tina, el telar, un mueble y el nicho de la pieza de prueba. */
  private tarjetaOficio(o: Objeto): ElabTarjeta | null {
    const sim = this.sim;
    const of = this.of;
    if (o.t === OBJ_TINA) {
      const lineas: string[] = [];
      if (!this.sabe("cuero")) lineas.push(OFICIOS.tinaOlvidada);
      else if (of.tinaN > 0) lineas.push(OFICIOS.tinaCurtiendo(of.tinaN, Math.max(1, Math.min(TINA_DIAS, Math.ceil((of.tinaHasta - sim.tick) / TICKS_PER_DAY)))));
      else lineas.push(OFICIOS.tinaSeca);
      lineas.push(OFICIOS.cueroHay(of.cuero), OFICIOS.tinaOlor);
      return { titulo: OFICIOS.tina, lineas, aviso: "" };
    }
    if (o.t === OBJ_TELAR) {
      const lineas: string[] = [];
      if (!this.sabe("tela")) lineas.push(OFICIOS.telarOlvidado);
      else lineas.push(of.teje >= 0 ? OFICIOS.telarTeje(firstName(sim, of.teje)) : OFICIOS.telarQuieto);
      lineas.push(OFICIOS.hiloHay(of.hilo), OFICIOS.telaHay(of.tela), OFICIOS.mantas(of.mantas, obrasOf(sim)?.lugaresDormir() ?? 0));
      return { titulo: OFICIOS.telar, lineas, aviso: "" };
    }
    if (o.t === OBJ_MUEBLE || o.t === OBJ_NICHO) {
      let k = -1;
      for (let j = 0; j < this.n; j++) if (!(this.flags[j] & FL_LIBRE) && this.sitio[j] === o.pos && (this.holder[j] === MUEBLE || this.holder[j] === EXPUESTA)) k = j;
      const pv = k >= 0 ? this.piezaVista(k) : null;
      if (!pv) return null;
      const lineas = [pv.l1, pv.porque, pv.hecho];
      if (pv.nombre) lineas.unshift(pv.nombre);
      lineas.push(o.t === OBJ_MUEBLE ? OFICIOS.muebleEn : ELAB.prueba);
      return { titulo: o.t === OBJ_MUEBLE ? (FORMAS[this.forma[k]]?.nombre ?? "Mueble").replace(/^./, (c) => c.toUpperCase()) : "Pieza de prueba", lineas, aviso: "" };
    }
    return null;
  }

  private jobCocer(): number {
    const jobs = this.st.jobs;
    for (let id = 0; id < jobs.high; id++) if (jobs.target[id] >= 0 && jobs.kind[id] === JOB_COCER) return id;
    return -1;
  }

  tarjetaVasijas(): ElabTarjeta {
    const sim = this.sim;
    const hay = this.vasijasTotal();
    const pide = this.vasijasPide(true);
    const lineas = [ELAB.vasijasPide(hay, pide)];
    const partes: string[] = [];
    for (let g = 5; g >= 0; g--) if (this.vasijas[g]) partes.push(`${this.vasijas[g]} ${this.vasijas[g] > 1 ? (g === Grado.Comun ? "comunes" : g < Grado.Maestro ? `${GRADOS[g].fem}s` : GRADOS[g].fem) : GRADOS[g].fem}`);
    if (partes.length) lineas.push(partes.join(" · "));
    const b = this.mejorVasija();
    let mejor: string | undefined;
    if (b >= 0 && this.lotes[b].length >= NUM_PTS + 3) {
      const l = this.lotes[b];
      mejor = porque(l, { forma: Forma.Vasija, mat: l[NUM_PTS + 2], autor: firstName(sim, l[NUM_PTS]), herrGrado: -1 });
    }
    if (this.tiestos) lineas.push(ELAB.tiestosTexto(this.tiestos));
    return { titulo: "Vasijas", lineas, aviso: hay < pide ? `Faltan ${pide - hay}: la despensa las pide.` : "", mejor, reserva: { fam: FAM_VASIJAS, nivel: this.nivel[FAM_VASIJAS], porque: ELAB.reservaPorqueVasijas[this.nivel[FAM_VASIJAS]] } };
  }

  tarjetaRepisa(): ElabTarjeta {
    const sim = this.sim;
    const r = this.reserva(new Int32Array(NUM_FORMAS));
    const c = this.cuenta(new Int32Array(NUM_FORMAS));
    const enRep = this.cuenta(new Int32Array(NUM_FORMAS), true);
    let pide = 0, hay = 0;
    const partes: string[] = [];
    for (let f = 0; f < Forma.Vasija; f++) {
      pide += r[f];
      hay += c[f];
      if (c[f] || r[f]) partes.push(`${FORMAS[f].plural[0].toUpperCase()}${FORMAS[f].plural.slice(1)} ${c[f]}${enRep[f] ? ` (${enRep[f]} aquí)` : ""}`);
    }
    const lineas = [ELAB.repisaCuenta(hay, pide)];
    if (partes.length) lineas.push(ELAB.repisaFormas(partes.slice(0, 4)));
    const sabe = sim.saber?.unlocked("tallar") ?? true;
    let gastadas = 0;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.tramo(k) >= 2) gastadas++;
    if (!sabe) lineas.push(ELAB.nadieTalla(this.vivas(), gastadas));
    else if (pide > hay) lineas.push(ELAB.faltan(pide - hay));
    else lineas.push(ELAB.sobran);
    const tl = obrasOf(sim)?.tallerDeOficio(TallerTipo.Tallado);
    if (tl && tl.falta.length) lineas.push(tl.faltaTxt);
    for (let i = 0; i < MATERIALES.length; i++) {
      const m = MATERIALES[i];
      const mined = m.mat ? (sim.mined[m.mat] ?? 0) : 0;
      if (m.escogido && mined > 0 && mined < RARA_MIN) lineas.push(ELAB.rara(m.nombre, Math.max(0, mined - this.usado[m.mat])));
    }
    // La mejor pieza (su porqué: nunca miente).
    let best = -1;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.forma[k] < ARMAS_DESDE && (best < 0 || this.grado[k] > this.grado[best])) best = k;
    const pv = best >= 0 ? this.piezaVista(best) : null;
    const aviso = this.faltaDias >= FALTA_DIAS ? ELAB.faltaReserva(pide - hay, this.sinHerramienta() || "trabajadores") : "";
    // Tramo 2: la cuerda, los odres y los abrigos guardados.
    if (this.cuerdaPide() > 0 || this.cuerda > 0) lineas.push(`${ELAB.cuerda(this.cuerda)}${this.cuerda ? "" : `. ${ELAB.sinCuerda}`}`);
    const otros: string[] = [];
    if (c[Forma.Odre] || this.odresPide()) otros.push(`Odres ${c[Forma.Odre]}${this.odresPide() ? ` de ${this.odresPide()}` : ""}`);
    if (c[Forma.Abrigo] || this.abrigosPide()) otros.push(`Abrigos ${c[Forma.Abrigo]}${this.abrigosPide() ? ` de ${this.abrigosPide()}` : ""}`);
    if (otros.length) lineas.push(otros.join(" · "));
    const encargos = this.encargos.map((e) => ELAB.encargo(e.mat >= 0 ? nombrePieza(e.f, e.mat, false) : FORMAS[e.f].nombre, e.para >= 0 ? firstName(sim, e.para) : "", e.mejor));
    return {
      titulo: ELAB.repisa,
      lineas,
      aviso,
      mejor: pv ? `${pv.l1}. ${pv.porque}` : undefined,
      reserva: { fam: FAM_HERR, nivel: this.nivel[FAM_HERR], porque: ELAB.reservaPorque[this.nivel[FAM_HERR]] },
      encargos,
      encargar: sabe ? this.encargarVista() : undefined,
    };
  }

  /**
   * La tarjeta del taller de tallado (ficha §4, tramo 3): qué se hace ahora y quién, la reserva que alimenta y el
   * Encargar. Lo que le falta para hacer mejor lo dice el taller deducido (obras.ts, `faltaTxt`) debajo. Puro.
   */
  tarjetaTaller(pos: number): ElabTarjeta | null {
    const sim = this.sim;
    const ag = sim.agents;
    let who = -1;
    for (let a = 0; a < ag.count; a++) if (ag.tier[a] === Tier.Detailed && ag.activity[a] === Activity.Working && ag.pos[a] === pos) who = a;
    const lineas: string[] = [];
    if (who >= 0) {
      const f = this.encargos.length ? this.encargos[0].f : this.aHacer();
      const que = f >= 0 ? `${FORMAS[f].art === "la" ? "una" : "un"} ${FORMAS[f].nombre}` : "lo que pide la repisa";
      lineas.push(OFICIOS.tallerAhora(firstName(sim, ag.nameId[who]), que));
    } else lineas.push(OFICIOS.tallerQuieto);
    const r = this.reserva(new Int32Array(NUM_FORMAS));
    const c = this.cuenta(new Int32Array(NUM_FORMAS));
    let pide = 0, hay = 0;
    for (let f = 0; f < Forma.Vasija; f++) {
      pide += r[f];
      hay += Math.min(c[f], r[f]);
    }
    lineas.push(`${ELAB.repisa}: ${OFICIOS.reservaDe(hay, pide)}`);
    const sabe = this.sabe("tallar");
    return {
      titulo: "Taller de tallado",
      lineas,
      aviso: "",
      reserva: { fam: FAM_HERR, nivel: this.nivel[FAM_HERR], porque: ELAB.reservaPorque[this.nivel[FAM_HERR]] },
      encargar: sabe ? this.encargarVista() : undefined,
    };
  }

  /** Lo que se puede encargar (tres toques): las formas que se saben hacer, ordenadas por lo que más falta. */
  encargarVista(): EncargarVista {
    const sim = this.sim;
    const r = this.reserva(new Int32Array(NUM_FORMAS));
    const c = this.cuenta(new Int32Array(NUM_FORMAS));
    const formas: EncargarVista["formas"] = [];
    for (let f = 0; f < NUM_FORMAS; f++) {
      if (f === Forma.Vasija || f >= Forma.Banco || !this.sabe(FORMAS[f].clave)) continue;
      if (f === Forma.Arpon && sim.saber && !sim.saber.unlocked("arpon")) continue;
      formas.push({ f, nombre: FORMAS[f].nombre, falta: Math.max(0, r[f] - c[f]) });
    }
    formas.sort((a, b) => b.falta - a.falta || a.f - b.f);
    const mats: EncargarVista["mats"] = [];
    for (let i = 0; i < MATERIALES.length; i++) {
      const m = MATERIALES[i];
      if (!m.mat || i === MAT_ARCILLA || i === MAT_BARRO) continue;
      const hay = Math.max(0, (sim.mined[m.mat] ?? 0) - this.usado[m.mat]);
      if (hay < TOOL_STONE) continue;
      mats.push({ m: i, nombre: m.nombre, n: hay, rara: m.escogido && (sim.mined[m.mat] ?? 0) < RARA_MIN });
    }
    mats.sort((a, b) => MATERIALES[b.m].puntos - MATERIALES[a.m].puntos || b.n - a.n);
    const personas: EncargarVista["personas"] = [];
    const ag = sim.agents;
    for (let a = 0; a < ag.count && personas.length < 6; a++)
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) personas.push({ pid: ag.nameId[a], nombre: firstName(sim, ag.nameId[a]) });
    return { formas: formas.slice(0, 8), mats: mats.slice(0, 4), personas, lleno: this.encargos.length >= ENCARGOS_MAX };
  }

  /** Orden "reserva": el ajuste de tres niveles de una familia. */
  command(fam: number, nivel: number): void {
    if (fam === FAM_ARMAS) return this.armas?.nivel(nivel);
    if ((fam !== FAM_HERR && fam !== FAM_VASIJAS) || !Number.isInteger(nivel) || nivel < 0 || nivel > 2) return;
    if (this.nivel[fam] === nivel) return;
    this.nivel[fam] = nivel;
    this.version++;
  }

  // ---------------------------------------------------------------- comercio (FuenteBienes de la 7c)

  /** Herramientas en la repisa (lo que se puede tratar) y lo que pide la reserva sin las que están en uso. */
  herramientasGuardadas(): number {
    let n = 0;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.holder[k] === -1 && this.forma[k] < MANO_HASTA) n++;
    return n;
  }
  herramientasEnUso(): number {
    let n = 0;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.holder[k] >= 0 && this.forma[k] < MANO_HASTA) n++;
    return n;
  }
  reservaTotal(): number {
    const r = this.reserva(new Int32Array(NUM_FORMAS));
    let n = 0;
    for (let f = 0; f < Forma.Vasija; f++) n += r[f];
    return n;
  }
  /** Saca `n` herramientas de la repisa (las peores primero). */
  sacarHerramientas(n: number): boolean {
    if (this.herramientasGuardadas() < n) return false;
    for (let j = 0; j < n; j++) {
      let worst = -1;
      for (let k = 0; k < this.n; k++)
        if (!(this.flags[k] & FL_LIBRE) && this.holder[k] === -1 && this.forma[k] < MANO_HASTA && !this.nid[k] && (worst < 0 || this.grado[k] < this.grado[worst] || (this.grado[k] === this.grado[worst] && this.dur[k] < this.dur[worst]))) worst = k;
      if (worst >= 0) this.quitar(worst);
    }
    return true;
  }
  /** Pone `n` herramientas de afuera (picos comunes de piedra: nadie aquí sabe repararlos). */
  ponerHerramientas(n: number): void {
    for (let j = 0; j < n; j++) this.nueva(Forma.Pico, MAT_PIEDRA, Grado.Comun, null, -1, FL_AJENA, -1);
  }

  // ---------------------------------------------------------------- comercio, tramo 1 (src/core/comercio)

  /**
   * Fase 7c, tramo 1: de dónde vino una pieza de afuera (lo pone el comercio; la tarjeta de la pieza lo dice en lugar
   * de "vino de afuera"). Null si no se sabe.
   */
  origenHook: ((k: number) => string | null) | null = null;
  /**
   * Cadenas (src/core/caos): la pieza `k` se rompe de golpe (una rabieta, el fuego), con lo de siempre al romperse:
   * el hecho si era de maestro o tenía nombre y el dolor de su dueño y su autor. `a`: el colono que la rompió (−1).
   */
  romperPor(k: number, a: number): void {
    if (k < 0 || k >= this.n || this.flags[k] & FL_LIBRE) return;
    this.romper(k, a);
  }
  /** Cadenas: ¿la ranura `k` es una pieza viva? */
  viva(k: number): boolean {
    return k >= 0 && k < this.n && !(this.flags[k] & FL_LIBRE);
  }
  /** Saca de la repisa la pieza `k` (dada en un trato). False si no está libre en la repisa. */
  sacarPieza(k: number): boolean {
    if (k < 0 || k >= this.n || this.flags[k] & FL_LIBRE || this.holder[k] !== -1) return false; // (el banco, MUEBLE, no se da)
    this.quitar(k);
    return true;
  }
  /** Pone en la repisa una pieza de afuera (forma, material y grado de quien la hizo). Devuelve su índice. */
  ponerAjena(f: number, mat: number, g: number): number {
    return this.nueva(f, mat, g, null, -1, FL_AJENA, -1);
  }
  /**
   * Fase 8b: una pieza de los de antes hallada en una ruina (o en el río): a la vista en la repisa (EXPUESTA: no se usa
   * ni se da), con nombre en la lengua de quien la hizo. Su origen lo dice el gancho `origenHook` (historia/ruinas.ts).
   */
  ponerHallada(f: number, mat: number, pulida: boolean, w: string, g: string): number {
    const k = this.nueva(f, mat, Grado.Fino, null, -1, FL_AJENA | (pulida ? FL_PULIDA : 0), -1);
    this.holder[k] = EXPUESTA;
    this.nombrar(k, "hallada", -1, { w, g });
    return k;
  }
  /** "Magia y dioses", MD3: la pieza con nombre `nid` (índice, o -1 si ya no está). */
  porNid(nid: number): number {
    if (nid <= 0) return -1;
    for (let k = 0; k < this.n; k++) if (!(this.flags[k] & FL_LIBRE) && this.nid[k] === nid) return k;
    return -1;
  }
  /**
   * MD3: ¿se puede consagrar la pieza `k`? Con nombre, en la repisa o en una mano (no un mueble, un arma ni la que ya
   * está a la vista).
   */
  consagrable(k: number): boolean {
    if (k < 0 || k >= this.n || this.flags[k] & FL_LIBRE || !this.nid[k]) return false;
    const f = this.forma[k];
    if (f >= ARMAS_DESDE || f === Forma.Banco || f >= Forma.Mesa) return false;
    return this.holder[k] === -1 || this.holder[k] >= 0;
  }
  /** MD3: la pieza pasa al altar (EXPUESTA: no se usa, no se presta, no se da). Si estaba en una mano, la suelta. */
  consagrar(k: number): boolean {
    if (!this.consagrable(k)) return false;
    const h = this.holder[k];
    if (h >= 0) {
      const hu = this.hueco(this.forma[k]);
      if (h < hu.length && hu[h] === k) hu[h] = -1;
    }
    this.holder[k] = EXPUESTA;
    this.version++;
    return true;
  }
  /** MD3: la reliquia sale del altar a la repisa. */
  desconsagrar(k: number): boolean {
    if (k < 0 || k >= this.n || this.flags[k] & FL_LIBRE || this.holder[k] !== EXPUESTA) return false;
    this.holder[k] = -1;
    this.version++;
    return true;
  }
  /** Saca una vasija del grado `g` (dada en un trato). */
  sacarVasija(g: number): boolean {
    if (!(this.vasijas[g] > 0)) return false;
    this.vasijas[g]--;
    this.version++;
    return true;
  }
  /** Pone `n` vasijas del grado `g` (traídas de afuera). */
  ponerVasijas(g: number, n: number): void {
    if (g < 0 || g >= this.vasijas.length || n <= 0) return;
    this.vasijas[g] += n;
    this.version++;
  }

  // ---------------------------------------------------------------- migración y guardado

  /** Una partida vieja (o la de hoy al empezar): `toolDur` y `tools` de la piedra pasan a ser piezas (regla 17). */
  migrar(): void {
    const sa = stoneAgeOf(this.sim);
    if (!sa) return;
    const ag = this.sim.agents;
    this.ensureAgents(ag.capacity);
    for (let a = 0; a < sa.toolDur.length && a < ag.count; a++) {
      if (sa.toolDur[a] <= 0) continue;
      const k = this.nueva(Forma.Pico, MAT_PIEDRA, Grado.Comun, null, -1, FL_EXPEDICION, -1);
      this.dur[k] = Math.min(this.max[k], sa.toolDur[a]);
      if (ag.tier[a] === Tier.Detailed && ag.activity[a] !== Activity.Dead) {
        this.holder[k] = a;
        this.mano[a] = k;
        this.oficio[a] = Forma.Pico + 1;
      }
      sa.toolDur[a] = 0;
    }
    for (let j = 0; j < sa.tools; j++) this.nueva(Forma.Pico, MAT_PIEDRA, Grado.Comun, null, -1, FL_EXPEDICION, -1);
    sa.tools = 0;
    this.demandaDeLoQueHay();
  }

  /** Al empezar (partida nueva o vieja), la media arranca en lo que hay: nadie talla el primer día por no saber. */
  private demandaDeLoQueHay(): void {
    const c = this.cuenta(new Int32Array(NUM_FORMAS));
    for (let f = 0; f < Forma.Vasija; f++) this.demanda[f] = c[f] * 16;
  }

  /** Una partida vieja sin bloque: la migración espera a que el estado vivo (systems/vivo.ts) ponga lo de la piedra. */
  porMigrar = false;

  /** Lo llama registerSystems al final (después del estado vivo): migra una partida vieja y deja la piedra en cero. */
  alCargar(): void {
    const sa = stoneAgeOf(this.sim);
    if (this.porMigrar) this.migrar();
    this.porMigrar = false;
    if (sa) {
      sa.tools = 0;
      sa.toolDur.fill(0);
    }
    // Tramo 3: la obra de cada arrebato es una pieza con nombre (S4). El director la anota en `st.artifacts` (que
    // sigue siendo su memoria: quién ya hizo la suya); aquí queda la pieza.
    const ev = eventsOf(this.sim);
    if (ev) {
      ev.state.obraHook = () => this.migrarObras();
      this.migrarObras();
    }
  }

  /** Una partida nueva: lo que trajo la expedición (un percutor, dos picos, una azada y una hoz comunes de piedra). */
  sembrar(): void {
    for (const f of [Forma.Percutor, Forma.Pico, Forma.Pico, Forma.Azada, Forma.Hoz]) this.nueva(f, MAT_PIEDRA, Grado.Comun, null, -1, FL_EXPEDICION, -1);
    this.demandaDeLoQueHay();
  }

  serialize(): ArrayBuffer {
    const p: number[][] = [];
    const px: number[][] = [];
    const lib: number[] = [];
    const idx = new Int32Array(Math.max(1, this.n)).fill(-1);
    for (let k = 0; k < this.n; k++) {
      if (this.flags[k] & FL_LIBRE) {
        // La ranura libre se guarda: la próxima pieza nueva la ocupa, y sin ella iría al final (otro orden al seguir).
        lib.push(p.length);
        continue;
      }
      idx[k] = p.length;
      const row = [this.forma[k], this.mat[k], this.grado[k], this.flags[k], this.dur[k], this.max[k], this.atadas[k], this.autor[k], this.tick[k], this.holder[k], this.herrG[k]];
      for (let j = 0; j < NUM_PTS; j++) row.push(this.pts[k * NUM_PTS + j]);
      p.push(row);
      px.push([this.sitio[k], this.nid[k]]);
    }
    const slot = (h: Int32Array) => Array.from({ length: this.sim.agents.count }, (_, a) => (a < h.length && h[a] >= 0 ? idx[h[a]] : -1));
    const nAg = this.sim.agents.count;
    const o: SavedElab = {
      v: ELAB_FORMAT,
      p,
      // Un valor por colono aunque los arreglos todavía no hayan crecido (guardar al empezar = guardar después).
      oficio: Array.from({ length: nAg }, (_, a) => (a < this.oficio.length ? this.oficio[a] : 0)),
      usa: Array.from({ length: nAg }, (_, a) => (a < this.usa.length ? this.usa[a] : 0)),
      demanda: Array.from(this.demanda),
      usado: Array.from(this.usado),
      vasijas: this.vasijas.slice(),
      lotes: this.lotes.map((l) => l.slice()),
      tiestos: this.tiestos,
      nivel: this.nivel.slice(),
      hitos: this.hitos,
      faltaDias: this.faltaDias,
      vaciaDias: this.vaciaDias,
      vaciaDicha: this.vaciaDicha,
      rarasDichas: this.rarasDichas,
      fosaHasta: this.fosaHasta,
      diaAviso: this.diaAviso,
      px,
      cinto: slot(this.cinto),
      ropa: slot(this.ropa),
      odre: Array.from({ length: this.sim.agents.count }, (_, a) => (a < this.odreLleno.length ? this.odreLleno[a] : 0)),
      cost: [...this.costumbre.entries()].sort((x, y) => x[0] - y[0]).map(([pid, c]) => [pid, ...c]),
      nombres: [...this.nombres.entries()].sort((x, y) => x[0] - y[0]).map(([id, n]) => [id, n.w, n.g, n.por]),
      nextNid: this.nextNid,
      cuerda: this.cuerda,
      pozales: [...this.pozales.entries()].sort((x, y) => x[0] - y[0]),
      encargos: this.encargos.map((e) => ({ ...e })),
      bancoCard: this.bancoCard,
      bancoNo: this.bancoNo,
      bancoSi: this.bancoSi,
      sinBanco: this.sinBanco,
      primeros: [...this.primeros.entries()].sort((x, y) => x[0] - y[0]).map(([f, v]) => [f, v.autor, v.tick, v.w, v.g]),
      mano: [...this.encendida.entries()].sort((x, y) => x[0] - y[0]).map(([pid, m]) => [pid, m.n, m.hasta]),
      manoDias: [...this.manoDias.entries()].sort((x, y) => x[0] - y[0]),
      obrasN: this.obrasN,
      apr: [...this.maestroDe.entries()].sort((x, y) => x[0] - y[0]),
      aprCard: this.aprCard,
      aprPar: this.aprPar.slice(),
      aprNo: this.aprNo,
      mtros: [...this.maestros.entries()].sort((x, y) => x[0] - y[0]),
      prueba: [this.pruebaPid, this.pruebaCard, this.pruebaCand],
      pruebaNo: [...this.pruebaNo.entries()].sort((x, y) => x[0] - y[0]),
      of: this.of.toJSON(),
      ofNo: this.of.noJSON(),
      lascas: this.lascas,
      humedoDia: this.humedoDia,
      abrigoDia: this.abrigoDia,
      dotacion: this.dotacion,
      // Fase 9, tramo 9c: solo si no es lo de siempre (una partida sin armas guarda lo mismo que antes).
      ...(this.nivelArmas !== 1 || this.armarTodos ? { arm: [this.nivelArmas, this.armarTodos ? 1 : 0] } : {}),
      ...(lib.length ? { lib } : {}),
    } as SavedElab;
    const u8 = new TextEncoder().encode(JSON.stringify(o));
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  restore(o: SavedElab): void {
    const ag = this.sim.agents;
    this.ensureAgents(Math.max(ag.capacity, o.oficio.length));
    const int = (x: unknown, d = 0) => (typeof x === "number" && Number.isFinite(x) ? Math.trunc(x) : d);
    const lib = (o.lib ?? []).map((x) => int(x, -1)).filter((x) => x >= 0 && x <= o.p.length).sort((x, y) => x - y);
    this.grow(o.p.length + lib.length);
    this.n = 0;
    let li = 0;
    const libres = (fila: number) => {
      for (; li < lib.length && lib[li] <= fila; li++) {
        const k = this.n++;
        this.flags[k] = FL_LIBRE;
        this.holder[k] = -1;
        this.sitio[k] = -1;
        this.nid[k] = 0;
      }
    };
    const deFila = new Int32Array(Math.max(1, o.p.length)).fill(-1);
    for (let fila = 0; fila < o.p.length; fila++) {
      libres(fila);
      const r = o.p[fila];
      // FORMAT 1 guardaba seis puntos; el 2, siete; el 3, ocho (lo que falta cuenta 0).
      if (!Array.isArray(r) || r.length < 11 + 6) continue;
      const f = int(r[0]);
      const mat = int(r[1]);
      const g = int(r[2]);
      if (f < 0 || f >= FORMAS.length || mat < 0 || mat >= MATERIALES.length || g < 0 || g > Grado.Obra) continue;
      const k = this.n++;
      deFila[fila] = k;
      this.forma[k] = f;
      this.mat[k] = mat;
      this.grado[k] = g;
      this.flags[k] = int(r[3]) & ~FL_LIBRE & 0xff;
      this.dur[k] = Math.max(0, Math.min(65535, int(r[4])));
      this.max[k] = Math.max(1, Math.min(65535, int(r[5], 1)));
      this.atadas[k] = Math.max(0, Math.min(255, int(r[6])));
      this.autor[k] = int(r[7], -1);
      this.tick[k] = int(r[8]);
      const h = int(r[9], -1);
      this.herrG[k] = Math.max(-1, Math.min(5, int(r[10], -1)));
      for (let j = 0; j < NUM_PTS; j++) this.pts[k * NUM_PTS + j] = Math.max(-128, Math.min(127, int(r[11 + j])));
      const x = o.px?.[fila];
      this.sitio[k] = Array.isArray(x) ? int(x[0], -1) : -1;
      this.nid[k] = Array.isArray(x) ? Math.max(0, int(x[1])) : 0;
      const hu = this.hueco(f);
      // Fase 9, tramo 9c: las armas no van en la mano de trabajo: en quien se arma o en el estante.
      if (f === FORMA_TROFEO) this.holder[k] = EXPUESTA; // C5d: el trofeo siempre está a la vista
      else if (f >= ARMAS_DESDE) this.holder[k] = h >= 0 && h < ag.capacity ? h : ARMERO;
      else if (h === MUEBLE && (f === Forma.Banco || f >= Forma.Mesa)) this.holder[k] = MUEBLE; // (los muebles de E7 también: antes volvían a la repisa al cargar)
      else if (h === EXPUESTA) this.holder[k] = EXPUESTA;
      else if (h >= 0 && h < hu.length && hu[h] < 0) {
        this.holder[k] = h;
        hu[h] = k;
      } else this.holder[k] = -1;
    }
    libres(o.p.length);
    while (this.n > 0 && this.flags[this.n - 1] & FL_LIBRE) this.n--;
    // Los huecos del cinto y del cuerpo se guardan aparte (índices de fila): mandan sobre el holder.
    const ponerHueco = (arr: number[] | undefined, hu: Int32Array) =>
      (arr ?? []).forEach((fila, a) => {
        const k = int(fila, -1) >= 0 && int(fila) < deFila.length ? deFila[int(fila)] : -1;
        if (k >= 0 && a < hu.length) {
          hu[a] = k;
          this.holder[k] = a;
        }
      });
    ponerHueco(o.cinto, this.cinto);
    ponerHueco(o.ropa, this.ropa);
    (o.odre ?? []).forEach((x, a) => {
      if (a < this.odreLleno.length) this.odreLleno[a] = int(x) ? 1 : 0;
    });
    this.costumbre.clear();
    for (const r of o.cost ?? []) if (Array.isArray(r) && r.length >= 1 + NUM_FAM) this.costumbre.set(int(r[0]), r.slice(1, 1 + NUM_FAM).map((v) => Math.max(0, int(v))));
    this.nombres.clear();
    for (const r of o.nombres ?? []) if (Array.isArray(r) && r.length >= 4) this.nombres.set(int(r[0]), { w: String(r[1]), g: String(r[2]), por: String(r[3]) });
    this.nextNid = Math.max(1, int(o.nextNid, 1));
    this.cuerda = Math.max(0, int(o.cuerda));
    this.pozales.clear();
    for (const r of o.pozales ?? []) if (Array.isArray(r) && r.length >= 2) this.pozales.set(int(r[0]), int(r[1]));
    this.encargos = (o.encargos ?? []).filter((e) => e && typeof e === "object").slice(0, ENCARGOS_MAX).map((e) => ({ f: int(e.f), mat: int(e.mat, -1), para: int(e.para, -1), mejor: !!e.mejor, t: int(e.t) }));
    this.bancoCard = int(o.bancoCard, -1);
    this.bancoNo = int(o.bancoNo, -1);
    this.bancoSi = int(o.bancoSi);
    this.sinBanco = int(o.sinBanco);
    this.primeros.clear();
    for (const r of o.primeros ?? []) if (Array.isArray(r) && r.length >= 5) this.primeros.set(int(r[0]), { autor: int(r[1], -1), tick: int(r[2]), w: String(r[3]), g: String(r[4]) });
    this.lascas = Math.max(0, int(o.lascas));
    this.encendida.clear();
    for (const r of o.mano ?? []) if (Array.isArray(r) && r.length >= 3 && int(r[1]) > 0) this.encendida.set(int(r[0]), { n: Math.min(MANO_PIEZAS, int(r[1])), hasta: int(r[2]) });
    this.manoDias.clear();
    for (const r of o.manoDias ?? []) if (Array.isArray(r) && r.length >= 2) this.manoDias.set(int(r[0]), Math.max(0, int(r[1])));
    this.obrasN = Math.max(0, int(o.obrasN));
    this.maestroDe.clear();
    for (const r of o.apr ?? []) if (Array.isArray(r) && r.length >= 2) this.maestroDe.set(int(r[0]), int(r[1]));
    this.aprCard = int(o.aprCard, -1);
    this.aprPar = [int(o.aprPar?.[0], -1), int(o.aprPar?.[1], -1)];
    this.aprNo = int(o.aprNo, -1);
    this.maestros.clear();
    for (const r of o.mtros ?? []) if (Array.isArray(r) && r.length >= 2) this.maestros.set(int(r[0]), int(r[1]));
    this.pruebaPid = int(o.prueba?.[0], -1);
    this.pruebaCard = int(o.prueba?.[1], -1);
    this.pruebaCand = int(o.prueba?.[2], -1);
    this.pruebaNo.clear();
    for (const r of o.pruebaNo ?? []) if (Array.isArray(r) && r.length >= 2) this.pruebaNo.set(int(r[0]), int(r[1]));
    this.of = new EstadoOficios();
    this.of.fromJSON(o.of, o.ofNo);
    this.humedoDia = int(o.humedoDia, -1);
    this.abrigoDia = int(o.abrigoDia, -1);
    this.dotacion = Math.max(0, Math.min(100, int(o.dotacion)));
    this.nivelArmas = Math.max(0, Math.min(2, int(o.arm?.[0], 1)));
    this.armarTodos = int(o.arm?.[1]) === 1;
    o.oficio.forEach((x, a) => {
      if (a < this.oficio.length) this.oficio[a] = Math.max(0, Math.min(NUM_FORMAS, int(x)));
    });
    (o.demanda ?? []).forEach((x, f) => {
      if (f < NUM_FORMAS) this.demanda[f] = Math.max(0, Math.min(16 * 4096, int(x)));
    });
    (o.usa ?? []).forEach((x, a) => {
      if (a < this.usa.length) this.usa[a] = int(x) & 0xffff;
    });
    o.usado.forEach((x, i) => {
      if (i < this.usado.length) this.usado[i] = Math.max(0, int(x));
    });
    for (let g = 0; g < 6; g++) {
      this.vasijas[g] = Math.max(0, int(o.vasijas[g]));
      const l = o.lotes[g];
      // El lote es [puntos…, autor, tick, material]: los de FORMAT 1 y 2 traen menos puntos (se completan con 0).
      if (Array.isArray(l) && l.length >= 6 + 3) {
        const v = l.map((x) => int(x));
        while (v.length < NUM_PTS + 3) v.splice(v.length - 3, 0, 0);
        this.lotes[g] = v.length > NUM_PTS + 3 ? [] : v;
      } else this.lotes[g] = [];
    }
    this.tiestos = Math.max(0, int(o.tiestos));
    this.nivel = [0, 1].map((f) => Math.max(0, Math.min(2, int(o.nivel[f], 1))));
    this.hitos = int(o.hitos);
    this.faltaDias = int(o.faltaDias);
    this.vaciaDias = int(o.vaciaDias);
    this.vaciaDicha = int(o.vaciaDicha, -1);
    this.rarasDichas = int(o.rarasDichas);
    this.fosaHasta = int(o.fosaHasta, -1);
    this.diaAviso = int(o.diaAviso, -1);
    this.version++;
  }
}

/**
 * La marca del autor (regla 9, E9): un glifo de 5 × 5 simétrico generado de su nombre, como las marcas de cantero.
 * 25 bits, fila por fila (bit 0 arriba a la izquierda). Puro: la pantalla lo dibuja.
 */
export function marcaDe(nombre: string): number {
  let h = hashString(`marca:${nombre}`) >>> 0;
  let bits = 0;
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 3; x++) {
      const on = (h & 1) === 1;
      h = h >>> 1 || hashString(`${nombre}:${y}:${x}`) >>> 0;
      if (!on) continue;
      bits |= 1 << (y * 5 + x);
      bits |= 1 << (y * 5 + (4 - x));
    }
  // Siempre algo en el centro (que no salga vacía).
  return bits | (1 << 12);
}

/** Valida un bloque "elaboracion" (lanza si está dañado). */
export function parseElabBlob(buf: ArrayBuffer): SavedElab {
  const o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))) as Partial<SavedElab>;
  if (!o || typeof o !== "object" || (o.v !== ELAB_FORMAT && o.v !== 3 && o.v !== 2 && o.v !== 1) || !Array.isArray(o.p)) throw new Error("bloque de elaboración inválido");
  const arr = (v: unknown) => (Array.isArray(v) ? (v as number[]) : []);
  const opt = <T>(v: unknown): T | undefined => (v === undefined ? undefined : (v as T));
  return {
    ...(o.v === ELAB_FORMAT ? { of: opt<number[]>(o.of), ofNo: opt<number[][]>(o.ofNo), arm: opt<number[]>(o.arm), lib: opt<number[]>(o.lib) } : {}),
    ...(o.v === ELAB_FORMAT || o.v === 3
      ? {
          mano: opt<number[][]>(o.mano), manoDias: opt<number[][]>(o.manoDias), obrasN: opt<number>(o.obrasN),
          apr: opt<number[][]>(o.apr), aprCard: opt<number>(o.aprCard), aprPar: opt<number[]>(o.aprPar), aprNo: opt<number>(o.aprNo),
          mtros: opt<number[][]>(o.mtros), prueba: opt<number[]>(o.prueba), pruebaNo: opt<number[][]>(o.pruebaNo),
        }
      : {}),
    ...(o.v !== 1
      ? {
          px: opt<number[][]>(o.px), cinto: opt<number[]>(o.cinto), ropa: opt<number[]>(o.ropa), odre: opt<number[]>(o.odre),
          cost: opt<number[][]>(o.cost), nombres: opt<[number, string, string, string][]>(o.nombres), nextNid: opt<number>(o.nextNid),
          cuerda: opt<number>(o.cuerda), pozales: opt<number[][]>(o.pozales), encargos: opt<Encargo[]>(o.encargos),
          bancoCard: opt<number>(o.bancoCard), bancoNo: opt<number>(o.bancoNo), bancoSi: opt<number>(o.bancoSi), sinBanco: opt<number>(o.sinBanco),
          primeros: opt<[number, number, number, string, string][]>(o.primeros), lascas: opt<number>(o.lascas),
          humedoDia: opt<number>(o.humedoDia), abrigoDia: opt<number>(o.abrigoDia), dotacion: opt<number>(o.dotacion),
        }
      : {}),
    v: ELAB_FORMAT,
    p: (o.p as unknown[]).filter((r) => Array.isArray(r)) as number[][],
    oficio: arr(o.oficio),
    usa: arr(o.usa),
    demanda: arr(o.demanda),
    usado: arr(o.usado),
    vasijas: arr(o.vasijas),
    lotes: Array.isArray(o.lotes) ? (o.lotes as unknown[]).map((l) => arr(l)) : [],
    tiestos: typeof o.tiestos === "number" ? o.tiestos : 0,
    nivel: arr(o.nivel),
    hitos: typeof o.hitos === "number" ? o.hitos : 0,
    faltaDias: typeof o.faltaDias === "number" ? o.faltaDias : 0,
    vaciaDias: typeof o.vaciaDias === "number" ? o.vaciaDias : 0,
    vaciaDicha: typeof o.vaciaDicha === "number" ? o.vaciaDicha : -1,
    rarasDichas: typeof o.rarasDichas === "number" ? o.rarasDichas : 0,
    fosaHasta: typeof o.fosaHasta === "number" ? o.fosaHasta : -1,
    diaAviso: typeof o.diaAviso === "number" ? o.diaAviso : -1,
  };
}

/**
 * Instala la elaboración (después de la piedra, las obras, la vista y los huertos): se engancha a la velocidad de
 * trabajo, al tallar y a la caza de stoneage.ts, a la rotura de las vasijas de vista.ts y a la azada de huertos.ts.
 */
export function installElaboracion(sim: Sim, st: SystemsState): Elaboracion | undefined {
  const sa = stoneAgeOf(sim);
  const sys = stoneAgeSystemOf(sim);
  if (!sa || !sys) return undefined;
  const e = new Elaboracion(sim, st);
  modules.set(sim, e);
  const blob = sim.restoreBlobs?.[ELAB_BLOB];
  if (blob) {
    e.restore(parseElabBlob(blob));
    delete sim.restoreBlobs![ELAB_BLOB];
  } else if (sim.tick > 0) e.porMigrar = true; // después del estado vivo (alCargar), que vuelve a poner tools y toolDur
  else e.sembrar();
  // Lo de la piedra que ya no se usa queda en cero (una partida vieja lo migra en alCargar).
  if (!e.porMigrar) {
    sa.tools = 0;
    sa.toolDur.fill(0);
  }
  sys.herr = {
    speed: (a, v) => {
      const id = sim.agents.job[a];
      return id >= 0 ? e.speed(a, st.jobs.kind[id], v) : v;
    },
    quiereTallar: () => e.quiereTallar(),
    tallar: (a, pos) => e.completeCarve(a, pos),
    lanza: (a) => (e.tiene(a, Forma.Lanza) ? GRADOS[e.grado[e.piezaDe(a)]].uso : null),
    pulida: (a) => {
      const k = e.piezaDe(a);
      return k >= 0 && e.forma[k] === Forma.Pico && (e.flags[k] & FL_PULIDA) !== 0;
    },
    guardadas: () => e.herramientasGuardadas(),
    enUso: () => e.herramientasEnUso(),
    reserva: () => e.reservaTotal(),
    sacar: (n) => e.sacarHerramientas(n),
    poner: (n) => e.ponerHerramientas(n),
    arpon: (a) => e.tiene(a, Forma.Arpon),
    perderArpon: (a) => e.perder(a),
    hechas: () => e.hechas,
    azadaOk: (a) => e.tiene(a, Forma.Azada) && e.tramo(e.piezaDe(a)) < 3,
    // Quien lleva abrigo no gasta una piel suelta del almacén y no junta frío (REV3-07; pruebas lentas del 19-12-2026).
    abrigo: (a) => a < e.ropa.length && e.ropa[a] >= 0,
  };
  st.jobs.custom[JOB_COCER] = {
    ticks: COCER_TICKS,
    complete: (_id, t, a) => e.completeCocer(a, t),
    label: (w) => (w ? "Cociendo vasijas en la fosa" : "Va a cocer vasijas"),
  };
  const vi = vistaOf(sim);
  if (vi) {
    vi.vasijasHook = () => e.vasijasTotal();
    vi.romperVasijaHook = () => e.romperVasija();
    vi.elabTarjeta = (o) => e.tarjeta(o);
  }
  sim.onCommand("reserva", (_s, c: Command) => {
    if (c.type === "reserva") e.command(c.fam, c.nivel);
  });
  // Tramo 2: el encargo (tres toques), la carta del banco, el banco del taller (obras.ts), el odre y el pozal (agua),
  // la nasa que se gasta (agua-obras), el cesto grande (recolectar) y la dotación de la cuadrilla N1.
  sim.onCommand("encargo", (_s, c: Command) => {
    if (c.type !== "encargo") return;
    if (c.quitar !== undefined) e.cancelarEncargo(c.quitar);
    else {
      const why = e.encargar(c.f, c.mat, c.para, c.mejor);
      if (why) sim.say(why);
    }
  });
  sim.onCommand("choose", (_s, c: Command) => {
    if (c.type === "choose") e.responder(c.card, c.option);
  });
  const ob = obrasOf(sim);
  if (ob) ob.bancoHook = (tiles) => e.bancoEn(tiles);
  if (ob) ob.mueblesHook = (tiles, camas) => mueblesDe(e, tiles, camas);
  const agua = aguaOf(sim);
  if (agua) {
    agua.odreHook = { beber: (a) => e.beberOdre(a), llenar: (a) => e.llenarOdre(a) };
    agua.obras.pozalHook = {
      sirve: (pos) => e.pozalSirve(pos),
      texto: (pos) => e.pozalTexto(pos),
      nivel: (pos) => {
        const v = e.pozalDe(pos);
        return v < 0 && !e.pozales.has(pos) ? 0 : v > 0 ? 1 : 2;
      },
    };
    agua.obras.nasaHook = {
      remendar: () => {
        if (!(sim.saber?.has("trenzado") ?? true) || e.cuerda <= 0) return false;
        e.cuerda--;
        e.version++;
        return true;
      },
      sabe: () => sim.saber?.has("trenzado") ?? true,
      mimbre: () => sim.saber?.unlocked("cestos") ?? false,
      texto: (t: number, mimbre: boolean) => ELAB.nasaTramo(tramoDe(Forma.Odre, t).replace("nuevo", "nueva").replace("usado", "usada").replace("gastado", "gastada"), mimbre),
    };
  }
  st.forageExtra = (a) => {
    // E4: el cesto grande de mimbre lleva el doble por viaje (una ración más por recolección).
    const k = e.piezaDe(a);
    if (k < 0 || e.forma[k] !== Forma.Cesto || e.mat[k] !== MAT_MIMBRE) return 0;
    e.primerCanasto(a);
    return 1;
  };
  st.n1Extra = () => e.n1Extra();
  sim.addSystem({ name: "elaboracion", period: ELAB_PERIOD, offset: 37, run: () => e.run() });
  sim.saveHooks.set(ELAB_BLOB, () => e.serialize());
  sim.settleHooks.push(() => cuadrarMantas(e));
  instalarArmas(sim, e, st); // fase 9, tramo 9c: da ArmasHook
  return e;
}

export { FL_PULIDA, FL_AJENA, FL_EXPEDICION, FL_RESINA, FL_FIRMA };

/**
 * Fase 10, tramo 10g (src/core/gremios): las herramientas de hierro y acero. El gancho `metal` es uno solo (lo pone
 * 10a al activarse); este encadena uno propio delante: `tomar` pide primero al de 10g (acero, hierro) y si no da,
 * al de antes (bronce, cobre); `refundir`, `extra` y `esMetal` preguntan a los dos. Se puede llamar de nuevo: si el
 * gancho de hoy ya es la cadena de `propio`, no hace nada; si 10a lo pisó al activarse después, vuelve a encadenar.
 */
export type MetalElab = NonNullable<Elaboracion["metal"]>;
const CADENA = new WeakMap<object, MetalElab>();
export function encadenarMetal(e: Elaboracion, propio: MetalElab): void {
  if (e.metal && CADENA.get(e.metal) === propio) return;
  const antes = e.metal;
  const cadena: MetalElab = {
    tomar: (f) => {
      const m = propio.tomar(f);
      return m >= 0 ? m : antes ? antes.tomar(f) : -1;
    },
    refundir: (mat, k) => (propio.esMetal(mat) ? propio.refundir(mat, k) : antes?.refundir(mat, k)),
    extra: (mat) => propio.extra(mat) ?? antes?.extra(mat) ?? null,
    esMetal: (mat) => propio.esMetal(mat) || (antes?.esMetal(mat) ?? false),
  };
  CADENA.set(cadena, propio);
  e.metal = cadena;
}
