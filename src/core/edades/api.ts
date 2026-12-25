/**
 * CONTRATO de la fase 10, "Eras 3 a 6" (tramo 10·0; docs/diseno.md, "Fase 10: tramos paralelos y sus contratos";
 * decisión "Fase 10, tramo 0: el contrato de las eras 3 a 6" de docs/decisiones.md). Solo tipos, nombres reservados,
 * números del diseño, funciones puras y ganchos vacíos: NADA de esto corre todavía. Una partida de hoy no crea ninguno
 * de estos bloques ni flujos y su `stateHash` no cambia (prueba en `contrato.test.ts`). Lo llenan los tramos:
 *  - 10a (`src/core/metal/`): el Bronce en el núcleo: carbonera, fuego contra la roca, fundición, bronce; lee los
 *    campos nuevos del saber (`ensena`, `sirve`, `concepto`, `primeraVez`) y enchufa en el saber y en el medidor de
 *    energía los ganchos de abajo (`SaberEdadesHook`, `FuerzaHook`).
 *  - 10b (`src/core/carros/`): torno, rueda, carro, caminos allanados, rampas, carretilla y vías.
 *  - 10c (`src/core/escrito/`): runas, tablillas, saber dormido, papel e imprenta.
 *  - 10d (`src/core/fuerza/`): cigoñal, noria, rueda del agua, molino, martinete, tornillo, acueducto, presa,
 *    compuerta, molino de aspas, fuelle de rueda y bomba; las redes de fuerza.
 *  - 10e (`src/core/mercado/`): moneda, mercaderes, peaje, mercado, ciudades libres, la red de ciudades por era.
 *  - 10f (`src/core/hondo/`): caverna honda, roca honda y Mar de Brasa (pide la 6c-3).
 *  - 10g (`src/core/gremios/`): el hierro, el horno alto, el monte de turnos, los gremios y los secretos (eras 4 a 6).
 *  - 10h (`src/core/edades/rarezas.ts`): los sucesos raros y las cadenas de las eras (bloque y flujo propios).
 *  - 10i (`src/tres/modelos/edades.ts`, `src/client/edades-ui.ts`): la vista 3D y la pantalla de todo lo nuevo.
 *
 * CÓMO SE PASA DE ERA: decidido el 24 de diciembre de 2026 (propuesta "El paso de era con sentido", alternativa A).
 * El tipo es `PasoDeEra` (abajo): pruebas por hechos, la carta con las formas y "Todavía no", y lo que cada forma
 * abre, cuesta y pierde. Los datos de las eras 3 a 6 ya están (`ERAS_DEF[2]` y `PASOS_FUTUROS` de src/content/eras.ts);
 * cada tramo mide sus pruebas `gancho` con `ganchosEdades(sim).pruebas` y lee la forma con `formaDe(sim)`. El
 * gancho de energía (`FuerzaHook`, regla 12 de "Agua, viento y energía") vale igual.
 *
 * Reglas para todos los tramos:
 *  - Ids, materiales, formas, saberes, objetos y marcas se agregan al final y nunca se reordenan (se guardan).
 *  - Un saber de estas eras vive en `SABER_FUTURO` (src/content/saber.ts) hasta que su tramo lo abre: entonces sale de
 *    ahí, entra al final de `DESCUBRIMIENTOS` con su `DescubrimientoDef` completa y al final de `FUERA_DE_HISTORIA`.
 *  - Todo en enteros; azar solo de los flujos de abajo, pedidos la primera vez que hacen falta.
 *  - Nada se rompe al azar (regla 10 de "Agua, viento y energía"): cada falla tiene causa en el mundo y se cuenta
 *    después con su cadena (`Eslabon` de dioses/api.ts). Lo inesperado sí, lo injusto no (decisión "Propuesta: un
 *    juego desquiciado", aprobada el 24 de diciembre de 2026).
 *  - No se tocan los archivos del juego desquiciado (ramas caos-*): `src/content/dificultad.ts`, `src/content/director.ts`,
 *    `src/core/events/director.ts`, `src/core/events/rarezas/*`, el fuego de `systems/stoneage.ts`, las crisis de
 *    `people/` y la caída de la colonia. La dificultad de la fase 10 va en `EDADES_POR_DIFICULTAD`
 *    (src/content/edades.ts); los sucesos raros, en su propio bloque y flujo (10h), y se enteran de lo que pasa por
 *    `publicarEdad`/`oirEdades` (abajo), sin que ningún tramo importe a otro.
 */
import type { Sim } from "../sim";
import type { Eslabon } from "../dioses/api";
import type { TramoIndustria } from "../industria/api";

// ---------------------------------------------------------------------------------------------
// Las eras que vienen (los nombres) y cómo se pasa de una a otra
// ---------------------------------------------------------------------------------------------

/** Eras 4 a 6, en el orden en que crecerán al final de `ERAS` (src/core/saber/api.ts) cuando entre 10g. */
export const ERAS_FUTURAS = ["hierro_reinos", "gremios", "polvora_imprenta"] as const;
export type EraFutura = (typeof ERAS_FUTURAS)[number];
/** Índice que tendrá cada era en `ERAS` (las tres de hoy: 0, 1 y 2). Lo usan los topes por era. */
export const ERA_INDICE = { piedra_viva: 0, asentamiento: 1, bronce_runas: 2, hierro_reinos: 3, gremios: 4, polvora_imprenta: 5 } as const;
/** El campo `era` de `SaberFuturo` ("bronce", "hierro", "gremios", "polvora") y la era que será. */
export const ERA_DE_SABER_FUTURO: Readonly<Record<string, keyof typeof ERA_INDICE>> = {
  bronce: "bronce_runas", hierro: "hierro_reinos", gremios: "gremios", polvora: "polvora_imprenta",
};

/**
 * CÓMO SE PASA DE ERA (decisión "Propuesta: el paso de era con sentido", alternativa A, aprobada por David el 24 de
 * diciembre de 2026: "Sí, con todo"; docs/diseno.md, "Eras y cómo se pasa entre ellas"). Lo lleva cada era destino:
 * `EraDef` de src/content/eras.ts lo extiende para las eras de `ERAS`, y `PASOS_FUTUROS` (mismo archivo) lo tiene listo
 * para las eras 4 a 6 hasta que 10g las agregue a `ERAS`.
 *  1. Pruebas, no barras: 3 o 4 HECHOS (`pruebas`) que se ven en el panel con ✓/✗ y su línea. Pasan de una vez y
 *     quedan (no hay que sostenerlos); los cinco medidores solo deben estar sobre el piso de la era nueva.
 *  2. Lo pide alguien: cumplidas, la Voz (o el consejo, o el mayor) trae la carta `pregunta` con las `formas` y
 *     "Todavía no" (la que se elige sola). No hay transición sola.
 *  3. La forma tiene precio: cada una abre, cuesta y pierde algo, pone las crisis de la transición (`crisis`, una lista
 *     de ids de plantillas por etapa) y su `caos` (lo que rompe, a mitad del paso; en calmo con aviso, en clásico sin
 *     aviso y contado después). Los sistemas leen la forma elegida con `ErasApi.forma()` (o `formaDe(sim)` de
 *     src/core/eras/forma.ts, sin importar el módulo de eras), nunca un número de era suelto.
 * Un tramo que mide una prueba suya (`medida.k === "gancho"`) la registra en `ganchosEdades(sim).pruebas` con el mismo
 * id; sin gancho, la prueba sale ✗ con "todavía no se puede" y esa era no se ofrece (`salida` de la era anterior).
 */
export interface PasoDeEra {
  /** Los hechos que pide la era (3 o 4). */
  pruebas: readonly PruebaDef[];
  /** Las formas para elegir al pasar (2 o 3); "Todavía no" la agrega el módulo de eras. */
  formas: readonly FormaDef[];
  /** La carta: título ("¿Nos asentamos?") y lo que dice quien pide, sin su nombre (lo pone el módulo). */
  pregunta: { titulo: string; texto: string };
  /** Lo que la era abre de por sí, cualquiera sea la forma (la carta de llegada lo lista; frases cortas). */
  abre: readonly string[];
  /** Lo que la era deja atrás de por sí (la carta de llegada). */
  pierde: readonly string[];
}

/** Un hecho que pide una era: id (se guarda en `ErasState.hechos`), su texto corto y cómo se mide. */
export interface PruebaDef {
  id: string;
  texto: string;
  medida: MedidaPrueba;
}

/**
 * Cómo se mide una prueba. Las primeras las mide el módulo de eras con lo que ya existe; `gancho` la mide un tramo
 * (`ganchosEdades(sim).pruebas.get(id)`), y `tramo` dice cuál.
 */
export type MedidaPrueba =
  /** Años cerrados con excedente (`surplusYears` del director). */
  | { k: "excedente"; anios: number }
  /** Días con una hoguera encendida en el mismo lugar. */
  | { k: "fuego"; dias: number }
  /** Comida cosechada de los bancales, en total. */
  | { k: "cosecha"; comida: number }
  /** Enanos vivos o nacidos en la colonia vivos (cualquiera de los dos). */
  | { k: "gente"; enanos: number; nacidos: number }
  /** Viajes de caravanas propias que fueron y volvieron. */
  | { k: "caravana"; viajes: number }
  /** Ciudades del pueblo (la mirada más las dormidas). */
  | { k: "ciudades"; n: number }
  /** Cuántos de estos saberes sabe la colonia. */
  | { k: "saber"; ids: readonly string[]; n: number }
  /** Lo mide un tramo de la fase 10 (o de la 11, desde 11h: `TramoIndustria`). */
  | { k: "gancho"; tramo: Tramo | TramoIndustria };

/** Lo que dice una prueba medida: si está hecha y su línea ("hoy 6 de 10 raciones por enano"). */
export interface PruebaMedida {
  ok: boolean;
  linea: string;
}

/**
 * Una forma de la era: lo que se elige al pasar. `abre`, `cuesta` y `pierde` son frases cortas que la carta muestra
 * tal cual (cada una dice el efecto real en el juego); `crisis` son las plantillas que pueden salir en cada etapa de la
 * transición (las que no existen todavía se saltan); `caos` es el id de lo que la forma rompe a mitad del paso.
 */
export interface FormaDef {
  id: string;
  nombre: string;
  abre: string;
  cuesta: string;
  pierde: string;
  crisis: readonly [readonly string[], readonly string[], readonly string[]];
  caos: string;
}

/** Un tramo mide una prueba `gancho` suya. */
export type PruebaHook = () => PruebaMedida;

/** La medida de una prueba `gancho` (null si ningún tramo la registró). */
export function medirPruebaGancho(sim: Sim | object, id: string): PruebaMedida | null {
  return registro.get(sim)?.pruebas.get(id)?.() ?? null;
}

// ---------------------------------------------------------------------------------------------
// Nombres reservados: bloques de guardado (sim.saveHooks) y flujos de azar (sim.stream)
// ---------------------------------------------------------------------------------------------

/** 10a: carboneras, talleres con tanda (horno de fundir), estaño guardado, el metal de cada pieza. JSON, FORMAT 1. */
export const METAL_BLOB = "metal";
/** 10b: vehículos, caminos allanados, rampas, vías, atascos. JSON, FORMAT 1. */
export const CARROS_BLOB = "carros";
/** 10c: tablillas, libros, archivo, saber dormido, carteles. JSON, FORMAT 1. */
export const ESCRITO_BLOB = "escrito";
/** 10d: fuentes, máquinas, redes, compuertas, presas. JSON, FORMAT 1. */
export const FUERZA_BLOB = "fuerza";
/** 10e: moneda, mercaderes por su cuenta, peajes, mercado. JSON, FORMAT 1. */
export const MERCADO_BLOB = "mercado";
/** 10e: estatuto de cada ciudad (libre, vasalla), la liga. JSON, FORMAT 1 (el bloque "ciudades" no cambia de FORMAT). */
export const LIGA_BLOB = "liga";
/** 10f: capas hondas abiertas, el Mar de Brasa y sus bocas. JSON, FORMAT 1. */
export const HONDO_BLOB = "hondo";
/** 10g: gremios, secretos, horno alto, monte de turnos. JSON, FORMAT 1. */
export const GREMIOS_BLOB = "gremios";
/** 10h: sucesos raros de las eras y sus eslabones. JSON, FORMAT 1 (no toca el bloque "rarezas"). */
export const EDADES_RAREZAS_BLOB = "edades-rarezas";
export const EDADES_FORMAT = 1;

/** 10a: la colada, la tanda que sale bien o mal, la veta gris. */
export const METAL_STREAM = "metal";
/** 10a: la carbonera (cuándo pide cuidado, si arde o se hunde sin cuidar). */
export const CARBONERA_STREAM = "carbonera";
/** 10b: desgaste de ruedas, el carro que se escapa (con causa: sin cuña en la rampa). */
export const CARROS_STREAM = "carros";
/** 10c: la tablilla que se moja, la errata, quién lee. */
export const ESCRITO_STREAM = "escrito";
/** 10d: solo para desempatar el orden de las redes (la fuerza misma no sortea: nunca se rompe al azar). */
export const FUERZA_STREAM = "fuerza";
/** 10e: mercaderes que llegan, la moneda liviana. */
export const MERCADO_STREAM = "mercado";
/** 10e: la liga de ciudades libres. */
export const LIGA_STREAM = "liga";
/** 10f: lo que se encuentra en lo hondo y lo que sube del Mar de Brasa. */
export const HONDO_STREAM = "hondo";
/** 10g: gremios y secretos. */
export const GREMIOS_STREAM = "gremios";
/** 10h: qué suceso raro de las eras toca. */
export const EDADES_RAREZAS_STREAM = "edades-rarezas";
/** 10h: los eslabones que encadenan un suceso con otro (aparte, para que cambiar su ritmo no mueva lo demás). */
export const EDADES_CADENA_STREAM = "edades-cadena";

export const BLOQUES_EDADES = [METAL_BLOB, CARROS_BLOB, ESCRITO_BLOB, FUERZA_BLOB, MERCADO_BLOB, LIGA_BLOB, HONDO_BLOB, GREMIOS_BLOB, EDADES_RAREZAS_BLOB] as const;
export const FLUJOS_EDADES = [
  METAL_STREAM, CARBONERA_STREAM, CARROS_STREAM, ESCRITO_STREAM, FUERZA_STREAM, MERCADO_STREAM, LIGA_STREAM, HONDO_STREAM,
  GREMIOS_STREAM, EDADES_RAREZAS_STREAM, EDADES_CADENA_STREAM,
] as const;

/**
 * Objetos de casilla (`OBJ_*` de systems/vista.ts) reservados para la fase 10, del 60 al 89 (el 43..59 queda libre
 * para otros). Cada tramo, al poner el suyo, lo agrega a `OBJ_FUERA` de vista.ts (objetos de número alto válidos al
 * cargar). Hoy nadie los pone.
 */
export const OBJ_EDADES = {
  torno: 60, carbonera: 61, hornoFundir: 62, molde: 63, fuelle: 64, // 10a (torno: 10b)
  piedraRunica: 65, archivo: 66, // 10c
  cigonal: 67, // 10d
  yunque: 68, hornoBajo: 69, // 10g
  noria: 70, ruedaAgua: 71, molino: 72, martinete: 73, tornillo: 74, compuerta: 75, molinoAspas: 76, // 10d
  hornoAlto: 77, // 10g
  bomba: 78, // 10d
  prensa: 79, tinaPulpa: 80, // 10c
  balanza: 81, puesto: 82, peaje: 83, ceca: 84, // 10e
  ruedaRota: 85, // 10b (la rueda rajada del carretero, exposición de la de rayos)
  escorial: 86, // 10a (el montón de escoria)
} as const;
export const OBJ_EDADES_DESDE = 60;
export const OBJ_EDADES_HASTA = 89;
/** Quién pone cada objeto (la prueba de contrato lo usa para que dos tramos no se repartan el mismo número). */
export const OBJ_EDADES_TRAMO: Readonly<Record<keyof typeof OBJ_EDADES, Tramo>> = {
  torno: "10b", carbonera: "10a", hornoFundir: "10a", molde: "10a", fuelle: "10a", piedraRunica: "10c", archivo: "10c",
  cigonal: "10d", yunque: "10g", hornoBajo: "10g", noria: "10d", ruedaAgua: "10d", molino: "10d", martinete: "10d",
  tornillo: "10d", compuerta: "10d", molinoAspas: "10d", hornoAlto: "10g", bomba: "10d", prensa: "10c", tinaPulpa: "10c",
  balanza: "10e", puesto: "10e", peaje: "10e", ceca: "10e", ruedaRota: "10b", escorial: "10a",
};

/**
 * Marcas del mapa (`Mark` de map.ts, un byte) reservadas para los trazos de la fase 10, del 20 al 29 (el 8..19 queda
 * libre). El tramo que la usa la agrega al enum `Mark` con este número.
 */
export const MARCA_EDADES = {
  allanar: 20, rampa: 21, tablones: 22, via: 23, // 10b
  fuegoRoca: 24, // 10a (excavar con fuego: otra duración y humo)
  ejes: 25, acueducto: 26, presa: 27, // 10d
  carga: 28, // 10g (la carga de polvo que abre la roca, era 6)
} as const;

export type Tramo = "10a" | "10b" | "10c" | "10d" | "10e" | "10f" | "10g" | "10h" | "10i";

// ---------------------------------------------------------------------------------------------
// Campos nuevos del saber (regla 2 de "Eras futuras"): tipos en saber/api.ts (`DescubrimientoDef.ensena`, etc.)
// ---------------------------------------------------------------------------------------------

/** "comun": todo el clan; "oficio": maestro y aprendiz; "taller": se aprende ayudando 3 veces; "secreto": solo el gremio. */
export const ENSENA = ["comun", "oficio", "taller", "secreto"] as const;
/** Veces que hay que trabajar junto a un portador en su obra para aprender un saber "taller". */
export const TALLER_VECES = 3;
/** Recordar un saber dormido (su tablilla o libro existe) cuesta este % del costo (hoy recordar cuesta 50). */
export const DORMIDO_RECORDAR_PCT = 25;
/** Un libro enseña sin maestro a este % del ritmo con maestro (P2). */
export const LIBRO_ENSENA_PCT = 50;
/** Largo máximo del texto del momento (`primeraVez`). */
export const PRIMERA_VEZ_MAX = 60;

// ---------------------------------------------------------------------------------------------
// 10a · Metal y fuego
// ---------------------------------------------------------------------------------------------

/** Metales de las piezas (índices de MATERIALES de content/formas.ts por id, al final de la lista). */
export const METALES = ["cobre", "bronce_gris", "bronce", "hierro", "hierro_colado", "acero"] as const;
export type Metal = (typeof METALES)[number];

/** Combustibles y su calor (leña = 1). Solo la leña dormida, la hulla cocida (coque, era 7) y la brasa funden. */
export const COMBUSTIBLES = ["lena", "lena_dormida", "hulla", "coque"] as const;
export type Combustible = (typeof COMBUSTIBLES)[number];
export const CALOR: Readonly<Record<Combustible, number>> = { lena: 1, lena_dormida: 2, hulla: 2, coque: 3 };
export const FUNDE: Readonly<Record<Combustible, boolean>> = { lena: false, lena_dormida: true, hulla: false, coque: true };

/** El humo de la carbonera dice cómo va (B4): blanco (verde), gris, azulado (lista); negro = ardiendo sin cuidar. */
export type HumoCarbonera = "blanco" | "gris" | "azul" | "negro";
/** Horas de juego que tarda una tanda (unos días) y horas sin cuidar desde las que puede arder. */
export const CARBONERA_HORAS = 72;
export const CARBONERA_SIN_CUIDAR_H = 12;
/** Tope de carboneras por ciudad (costo). */
export const CARBONERAS_TOPE = 8;

/** El humo de una carbonera, puro: por cuánto lleva y cuántas horas nadie la cuida. */
export function humoCarbonera(horas: number, sinCuidarH: number): HumoCarbonera {
  if (sinCuidarH >= CARBONERA_SIN_CUIDAR_H) return "negro";
  if (horas * 3 < CARBONERA_HORAS) return "blanco";
  if (horas < CARBONERA_HORAS) return "gris";
  return "azul";
}

export interface CarboneraEstado { i: number; inicio: number; cuidadaHasta: number; leña: number; carbonero: number }
export interface TandaEstado { taller: number; metal: Metal; inicio: number; fin: number; quien: number; causa: string }

// ---------------------------------------------------------------------------------------------
// 10b · Rueda, carro y caminos
// ---------------------------------------------------------------------------------------------

export const VEHICULOS = ["narria", "carro", "carro_ligero", "carretilla", "vagoneta", "carro_guerra"] as const;
export type Vehiculo = (typeof VEHICULOS)[number];
/** Cargas que lleva (a mano 1; ficha "La rueda y el carro", B14, H4 y G5). */
export const CARGA: Readonly<Record<Vehiculo, number>> = { narria: 4, carro: 8, carro_ligero: 6, carretilla: 3, vagoneta: 10, carro_guerra: 0 };
/** Un vehículo cada tantos enanos y tope por ciudad ("Descubrimientos que se ven"). */
export const VEHICULO_CADA = 8;
export const VEHICULOS_TOPE = 64;
export function topeVehiculos(enanos: number): number {
  return Math.min(VEHICULOS_TOPE, Math.floor(Math.max(0, enanos) / VEHICULO_CADA));
}
/** Fuera del camino allanado el carro va a este % y gasta la rueda el doble (B3). */
export const FUERA_CAMINO_PCT = 50;

export interface VehiculoEstado { id: number; k: Vehiculo; i: number; rueda: number; quien: number; tiro: number }

// ---------------------------------------------------------------------------------------------
// 10c · La palabra que queda
// ---------------------------------------------------------------------------------------------

export interface Portador { k: "tablilla" | "libro"; saber: string; i: number; cocida: boolean; autor: number; dia: number }

// ---------------------------------------------------------------------------------------------
// 10d · Fuerza y agua (regla 10 de "Agua, viento y energía": redes, no ejes; nunca se rompe al azar)
// ---------------------------------------------------------------------------------------------

export const FUENTES = ["noria_tiro", "rueda_agua", "molino_aspas"] as const;
export type Fuente = (typeof FUENTES)[number];
export const MAQUINAS = ["muela", "martinete", "fuelle_rueda", "tornillo", "noria_corriente", "bomba"] as const;
export type Maquina = (typeof MAQUINAS)[number];
/** Fuerza que da cada fuente a pleno (rueda con la cuenca llena, molino con viento 3, noria con su animal). */
export const FUERZA_DA: Readonly<Record<Fuente, number>> = { noria_tiro: 40, rueda_agua: 100, molino_aspas: 60 };
/** Fuerza que pide cada máquina. */
export const FUERZA_PIDE: Readonly<Record<Maquina, number>> = { muela: 20, martinete: 40, fuelle_rueda: 30, tornillo: 20, noria_corriente: 10, bomba: 30 };
/** Cuenca bajo este % (o seca, o helada): la rueda no da nada; entre esto y 100, en proporción. */
export const RUEDA_NIVEL_MIN = 20;

/** Fuerza de una rueda del agua, pura: por el nivel de su cuenca (0..100) y si está helada. Sin movimiento perpetuo: la cuenca la pone quien llama, nunca agua que la red sube. */
export function fuerzaRueda(nivel: number, helada: boolean): number {
  if (helada || nivel < RUEDA_NIVEL_MIN) return 0;
  return Math.floor((FUERZA_DA.rueda_agua * Math.min(100, nivel)) / 100);
}
/** Fuerza de un molino de aspas, pura: viento del día 0..3; helado o con las velas recogidas, nada. */
export function fuerzaMolino(viento: number, helado: boolean, velasRecogidas: boolean): number {
  if (helado || velasRecogidas || viento <= 0) return 0;
  return Math.floor((FUERZA_DA.molino_aspas * Math.min(3, viento)) / 3);
}
/** Balance de una red, puro: lo que dan, lo que piden y a qué % va todo (como mucho 100: falta en proporción, nunca se corta). */
export function balanceRed(da: number, pide: number): { da: number; pide: number; pct: number } {
  const d = Math.max(0, Math.floor(da)), p = Math.max(0, Math.floor(pide));
  return { da: d, pide: p, pct: p === 0 ? 100 : Math.min(100, Math.floor((d * 100) / p)) };
}

export interface RedFuerza { id: number; fuentes: number[]; maquinas: number[]; da: number; pide: number; pct: number; causa: string }

// ---------------------------------------------------------------------------------------------
// 10e · Red de ciudades, moneda y mercaderes
// ---------------------------------------------------------------------------------------------

/**
 * Tope de ciudades y tamaño del mapa por índice de era ("Varias ciudades y mapas grandes", "Tamaño por era"). El de
 * ciudades ya existe (`TOPE_POR_ERA` de ciudades/index.ts; la prueba de contrato vigila que digan lo mismo).
 */
export const TOPES_POR_ERA: readonly { ciudades: number; ancho: number; niveles: number }[] = [
  { ciudades: 1, ancho: 128, niveles: 16 },
  { ciudades: 2, ancho: 192, niveles: 24 },
  { ciudades: 4, ancho: 256, niveles: 32 },
  { ciudades: 6, ancho: 256, niveles: 40 },
  { ciudades: 8, ancho: 320, niveles: 48 },
  { ciudades: 10, ancho: 384, niveles: 56 },
  { ciudades: 12, ancho: 384, niveles: 64 },
];
export function topesDeEra(era: number): { ciudades: number; ancho: number; niveles: number } {
  return TOPES_POR_ERA[Math.max(0, Math.min(TOPES_POR_ERA.length - 1, Math.floor(era)))];
}

/** Estatuto de una ciudad propia: la de siempre, libre (liga de gremios, era 5), vasalla o ya independiente (9e). */
export type Estatuto = "propia" | "libre" | "vasalla" | "independiente";

/** La moneda de la colonia: nombre en la lengua, metal, ley (% de metal: menos ley, más monedas y riesgo de "Moneda liviana"). */
export interface Moneda { nombre: string; metal: Metal; ley: number; dia: number }
export const LEY_PLENA = 100;
export const LEY_LIVIANA = 70;
/** Monedas por lingote según la ley, puro (a ley plena, 10). */
export function monedasPorLingote(ley: number): number {
  return Math.floor((10 * LEY_PLENA) / Math.max(10, Math.min(LEY_PLENA, Math.floor(ley))));
}

export interface Mercader { id: number; clan: number; nombre: string; ciudad: number; lleva: { bien: string; n: number }[]; dia: number }

// ---------------------------------------------------------------------------------------------
// 10f · Lo hondo (regla 8 de "Mapas grandes": "el fondo se abre al bajar")
// ---------------------------------------------------------------------------------------------

export const CAPAS = ["roca_alta", "caverna_alta", "roca_media", "caverna_media", "roca_honda_alta", "caverna_honda", "roca_honda", "mar_de_brasa", "fundido"] as const;
export type Capa = (typeof CAPAS)[number];
/** Primer nivel de cada capa (el Mar de Brasa se corre de 44 a 52 según el lugar: `mar` es su primer nivel). */
export function capaDe(z: number, mar = 44): Capa {
  if (z < 4) return "roca_alta";
  if (z < 9) return "caverna_alta";
  if (z < 14) return "roca_media";
  if (z < 19) return "caverna_media";
  if (z < 24) return "roca_honda_alta";
  if (z < 31) return "caverna_honda";
  if (z < mar) return "roca_honda";
  if (z < mar + 4) return "mar_de_brasa";
  return "fundido";
}
/** El tipo de casilla de la roca fundida (10f lo agrega al enum `Tile` de map.ts con este número). */
export const TILE_BRASA = 9;

// ---------------------------------------------------------------------------------------------
// 10h · Lo que pasa, para los sucesos raros y las cadenas (sin que nadie importe a nadie)
// ---------------------------------------------------------------------------------------------

/**
 * Hechos que publican los tramos con `publicarEdad` y que 10h escucha para armar sucesos raros y cadenas con causa.
 * Cada uno es algo que se VE en el mundo (la señal); el aviso antes es solo para lo que no se podía ver.
 */
export const HECHOS_EDADES = [
  "carbonera:sin_cuidar", "carbonera:ardio", "bosque:raleado", "fundicion:humo", "colada:molde_mojado", "veta_gris:abierta",
  "estano:llego", "estano:falta", "carro:sin_cuna", "carro:atasco", "via:cruce", "tablilla:mojada", "archivo:humo",
  "rueda:crecida", "rueda:quieta", "molino:polvo", "molino:tormenta", "martinete:crecida", "mina:cruje", "mina:acuifero",
  "moneda:liviana", "mercader:robado", "liga:pide", "hondo:abierto", "brasa:cerca", "gremio:secreto", "horno_alto:apagado",
  "prensa:apurada",
] as const;
export type HechoEdad = (typeof HECHOS_EDADES)[number];
/** Prefijo de la familia de la crónica de la fase 10 (`HechoTipo.Otro` con `s = "edad:…"`). */
export const PREFIJO_CRONICA_EDADES = "edad:";

export interface EventoEdad { k: HechoEdad; tick: number; persona: number; casilla: number; ciudad: number; causa: string; cadena?: Eslabon[] }

// ---------------------------------------------------------------------------------------------
// Ganchos: cada uno opcional; sin él todo funciona como hoy
// ---------------------------------------------------------------------------------------------

/** Lo da 10d; lo lee el medidor de energía (regla 12) (la salud de la era; el paso de era se decidió el 2026-12-24 y no lo usa todavía). */
export interface FuerzaHook {
  /** Fuerza por enano de la ciudad (0 sin redes) y la causa en palabras. */
  porEnano(): { n: number; causa: string };
  redes(): RedFuerza[];
}
/** Lo dan 10a a 10g por cada saber suyo; lo lee el saber (lo enchufa 10a). */
export interface SaberEdadesHook {
  /** Causa si el saber se sabe pero no sirve todavía ("no hay animal que tire"); null si sirve o no es suyo. */
  sirve(id: string): string | null;
  /** Si el saber, sin portadores, queda dormido en una tablilla o un libro (10c). */
  dormido(id: string): boolean;
}
/** Lo da 10b: lo que la cuadrilla N1 lee de su barrio (regla 7: un multiplicador que se ve). */
export interface CarrosHook { enBarrio(barrio: number): number }
/** Lo da 10c: si la colonia escribe (cartas rúnicas que achican la distancia en el apego, 10e). */
export interface EscritoHook { escribe(): boolean; leen(ciudad: number): number }
/** Lo da 10e. */
export interface MercadoHook { moneda(): Moneda | null; estatuto(ciudad: number): Estatuto }
/** Lo da 10f. */
export interface HondoHook { capa(z: number): Capa; abiertoHasta(): number }

export interface GanchosEdades {
  fuerza: FuerzaHook | null;
  saber: SaberEdadesHook[];
  carros: CarrosHook | null;
  escrito: EscritoHook | null;
  mercado: MercadoHook | null;
  hondo: HondoHook | null;
  oyentes: ((e: EventoEdad) => void)[];
  /** Paso de era: las pruebas `gancho` que mide cada tramo, por id de prueba (vacío: ninguna se cumple). */
  pruebas: Map<string, PruebaHook>;
}

const registro = new WeakMap<object, GanchosEdades>();

/** El registro de una partida (se crea vacío la primera vez; no se guarda). Cada `Sim` tiene el suyo. */
export function ganchosEdades(sim: Sim | object): GanchosEdades {
  let g = registro.get(sim);
  if (!g) {
    g = { fuerza: null, saber: [], carros: null, escrito: null, mercado: null, hondo: null, oyentes: [], pruebas: new Map() };
    registro.set(sim, g);
  }
  return g;
}

/** Causa de por qué un saber no sirve (la primera que diga un gancho), o null. Sin ganchos, null: todo sirve como hoy. */
export function noSirve(sim: Sim | object, id: string): string | null {
  const g = registro.get(sim);
  if (!g) return null;
  for (const h of g.saber) {
    const c = h.sirve(id);
    if (c) return c;
  }
  return null;
}
/** Si un saber quedaría dormido (10c). Sin ganchos, no: se olvida como hoy. */
export function dormido(sim: Sim | object, id: string): boolean {
  const g = registro.get(sim);
  return !!g && g.saber.some((h) => h.dormido(id));
}
/** Fuerza por enano (0 sin 10d). */
export function fuerzaPorEnano(sim: Sim | object): { n: number; causa: string } {
  return registro.get(sim)?.fuerza?.porEnano() ?? { n: 0, causa: "" };
}

/** Un tramo cuenta algo que pasó; 10h (y quien quiera) lo oye. Sin oyentes no hace nada. */
export function publicarEdad(sim: Sim | object, e: EventoEdad): void {
  const g = registro.get(sim);
  if (!g) return;
  for (const f of g.oyentes) f(e);
}
export function oirEdades(sim: Sim | object, f: (e: EventoEdad) => void): void {
  ganchosEdades(sim).oyentes.push(f);
}

// ---------------------------------------------------------------------------------------------
// 10i · La foto para la vista (Snapshot.edades, opcional: sin fase 10 no viaja)
// ---------------------------------------------------------------------------------------------

export interface EdadesFoto {
  /** 10a: casilla, humo (0 blanco, 1 gris, 2 azul, 3 negro). */
  carboneras?: Int32Array;
  /** 10b: de a cuatro: id, tipo (índice de VEHICULOS), casilla, cargado (0/1). */
  vehiculos?: Int32Array;
  /** 10d: de a tres: casilla, objeto (OBJ_EDADES), % de su red (las ruedas y aspas giran a ese ritmo). */
  maquinas?: Int32Array;
  /** 10d: barra de cada red ("Fuerza 70/100: la rueda va floja, el río está bajo"). */
  redes?: { id: number; da: number; pide: number; causa: string }[];
  /** 10f: primer nivel del Mar de Brasa abierto (-1 si no). */
  marDeBrasa?: number;
  /** 10d: de a cuatro: casilla, trazo (0 ejes, 1 acueducto, 2 presa), hecha (0/1), agua (acueducto 0/1; presa 0..2). */
  trazos?: Int32Array;
  /** 10b (agregado): de a dos: casilla, tipo (CAMINO_TIPO de src/core/carros: allanado, tablones, rampa, vía, montón, fantasma). */
  caminos?: Int32Array;
  /** 10g (agregado): de a dos: casilla, edad de su parcela del monte de turnos (0 tocón, 1 rebrote, 2 monte joven, 3 listo). */
  monte?: Int32Array;
}

/**
 * 10b (agregado): el `CarrosHook` de la partida sin crear su registro (n1.ts lo lee en cada pasada: sin carros, null y
 * la cuadrilla va como siempre). `CarrosHook.enBarrio` recibe la casilla del frente y la lleva a su barrio de 16 × 16.
 */
export function carrosDe(sim: Sim | object): CarrosHook | null {
  return registro.get(sim)?.carros ?? null;
}
