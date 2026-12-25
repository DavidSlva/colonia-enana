/**
 * CONTRATO de la fase 11, "Eras 7 a 9: Vapor, Rayo y Estrellas Profundas" (tramo 11·0; docs/diseno.md, "Fase 11:
 * tramos paralelos y sus contratos"; decisión "Fase 11, tramo 0: el contrato de las eras 7 a 9" de docs/decisiones.md).
 * Solo tipos, nombres reservados, números del diseño, funciones puras y ganchos vacíos: NADA de esto corre todavía.
 * Una partida de hoy no crea ninguno de estos bloques ni flujos y su `stateHash` no cambia (prueba en
 * `contrato.test.ts`). Lo llenan los tramos:
 *  - 11a (`src/core/vapor/`): caldera, presión y válvula, bomba de fuego, hulla cocida, vagoneta de cable, vapor de la
 *    roca sobre una fumarola, gran rueda, línea de vapor; la potencia entra al medidor de energía.
 *  - 11b (`src/core/sucio/`): humo industrial por barrio, chimenea alta, agua sucia río abajo, peces que mueren, la tos
 *    del minero, el filtro de arena y el pájaro de la mina.
 *  - 11c (`src/core/rayo/`): dinamo, hilo de cobre, electricidad por barrios, acumuladores, cortes con causa y por
 *    prioridad, luz blanca, lámparas de cultivo y ventilación.
 *  - 11d (`src/core/barrios/`): la ciudad como unidad: barrios, servicios por barrio, fábricas con patrón, plan de ciudad.
 *  - 11e (`src/core/tren/`): túneles de vapor y tren entre ciudades, estación, telégrafo, precios del día.
 *  - 11f (`src/core/conquista/`): tomar la ciudad de otro clan, ocuparla, sostenerla o perderla.
 *  - 11g (`src/core/sellado/`): las Estrellas Profundas: agua cerrada, aire fabricado en cuartos sellados, tanques de
 *    cultivo y de peces, calor del núcleo y el sol de abajo.
 *  - 11h (`src/content/industria.ts` → `ERAS`): las eras 7 a 9 en el núcleo: sus pasos de era (`PASOS_INDUSTRIA`), sus
 *    crisis `era7_*`, `era8_*`, `era9_*` y la potencia en el medidor de energía (regla 12 de "Agua, viento y energía").
 *  - 11i (`src/core/industria/rarezas.ts`): los sucesos raros y las cadenas de las eras 7 a 9 (bloque y flujos propios).
 *  - 11j (`src/tres/modelos/industria.ts`, `src/client/industria-ui.ts`): la vista 3D y la pantalla de todo lo nuevo.
 *
 * Reglas para todos los tramos (las mismas de la fase 10, `src/core/edades/api.ts`):
 *  - Ids, saberes, objetos y marcas se agregan al final y nunca se reordenan (se guardan).
 *  - Un saber de estas eras vive en `SABER_FUTURO` (con `tramo: "11x"`, viene de `SABER_INDUSTRIA` de
 *    src/content/industria.ts) hasta que su tramo lo abre: sale de ahí y entra al final de `DESCUBRIMIENTOS`.
 *  - Todo en enteros; azar solo de los flujos de abajo, pedidos la primera vez que hacen falta.
 *  - Nada se rompe al azar: la caldera revienta por una causa que se ve (válvula trabada, poca agua, óxido, fogonero
 *    sin enseñar); el corte de luz empieza por el barrio que el jugador marcó como menos importante; el aire falta
 *    porque hay más gente que lo que el cuarto fabrica. Lo visible tiene su SEÑAL; lo invisible trae AVISO; todo trae
 *    su CADENA después (`Eslabon` de dioses/api.ts).
 *  - Unidades: la fuerza y la electricidad usan la misma escala que la fuerza de la fase 10 (una rueda del agua a
 *    pleno = 100), así la barra de una red se lee igual en todas las eras.
 *  - Ningún tramo importa a otro: se hablan por `ganchosIndustria(sim)` y `publicarIndustria`. No se tocan los
 *    archivos de la fase 10 que hoy trabajan otras ramas (eras.ts, gremios, hondo, la vista 3D de 10i).
 */
import type { Sim } from "../sim";
import type { Eslabon } from "../dioses/api";
import type { MedidaPrueba, PruebaMedida } from "../edades/api";

// ---------------------------------------------------------------------------------------------
// Las eras (los nombres) y su índice
// ---------------------------------------------------------------------------------------------

/** Eras 7 a 9, en el orden en que crecerán al final de `ERAS` (detrás de las de la fase 10) cuando entre 11h. */
export const ERAS_INDUSTRIA = ["vapor", "rayo", "estrellas_profundas"] as const;
export type EraIndustria = (typeof ERAS_INDUSTRIA)[number];
/** Índice que tendrá cada era en `ERAS` (siguen a `ERA_INDICE` de edades/api.ts, que llega a 5). */
export const ERA_INDICE_INDUSTRIA: Readonly<Record<EraIndustria, number>> = { vapor: 6, rayo: 7, estrellas_profundas: 8 };
/** El campo `era` de los saberes de `SABER_INDUSTRIA` y la era que será. */
export const ERA_DE_SABER_INDUSTRIA: Readonly<Record<string, EraIndustria>> = { vapor: "vapor", rayo: "rayo", estrellas: "estrellas_profundas" };

export type TramoIndustria = "11a" | "11b" | "11c" | "11d" | "11e" | "11f" | "11g" | "11h" | "11i" | "11j";
export const TRAMOS_INDUSTRIA: readonly TramoIndustria[] = ["11a", "11b", "11c", "11d", "11e", "11f", "11g", "11h", "11i", "11j"];

/**
 * Cómo se mide una prueba del paso a las eras 7 a 9: lo mismo que la fase 10, pero la prueba `gancho` la mide un tramo
 * de la fase 11. 11h, al pasar las eras a `ERAS`, ensancha `MedidaPrueba` de edades/api.ts con `TramoIndustria` (un
 * cambio de una línea) y registra cada prueba en `ganchosIndustria(sim).pruebas` con su id.
 */
export type MedidaIndustria = Exclude<MedidaPrueba, { k: "gancho" }> | { k: "gancho"; tramo: TramoIndustria };
export type PruebaIndustriaHook = () => PruebaMedida;

// ---------------------------------------------------------------------------------------------
// Nombres reservados: bloques de guardado (sim.saveHooks) y flujos de azar (sim.stream)
// ---------------------------------------------------------------------------------------------

/** 11a: calderas (presión, agua, óxido, fogonero), máquinas de vapor, bocas de la roca, vagonetas de cable. JSON, FORMAT 1. */
export const VAPOR_BLOB = "vapor";
/** 11b: humo de cada barrio, suciedad de cada cuenca, chimeneas altas, filtros. JSON, FORMAT 1. */
export const SUCIO_BLOB = "sucio";
/** 11c: dinamos, acumuladores (lo guardado), barrios conectados y su prioridad, cortes. JSON, FORMAT 1. */
export const RAYO_BLOB = "rayo";
/** 11d: barrios de la ciudad, servicios, fábricas y patrones, el plan de ciudad. JSON, FORMAT 1. */
export const BARRIOS_BLOB = "barrios";
/** 11e: túneles de vapor, estaciones, trenes en viaje, telégrafo. JSON, FORMAT 1 (el bloque "ciudades" no cambia). */
export const TREN_BLOB = "tren";
/** 11f: ciudades tomadas, guarnición, ocupación, asimilación, revueltas. JSON, FORMAT 1. */
export const CONQUISTA_BLOB = "conquista";
/** 11g: cuartos sellados (aire), agua cerrada, tanques, el pozo de calor, el sol de abajo. JSON, FORMAT 1. */
export const SELLADO_BLOB = "sellado";
/** 11i: sucesos raros de las eras 7 a 9 y sus eslabones. JSON, FORMAT 1 (no toca "rarezas" ni "edades-rarezas"). */
export const INDUSTRIA_RAREZAS_BLOB = "industria-rarezas";
export const INDUSTRIA_FORMAT = 1;

/** 11a: solo el óxido que sube y el fogonero que se distrae (la presión misma no sortea). */
export const VAPOR_STREAM = "vapor";
/** 11b: quién tose, qué peces mueren primero. */
export const SUCIO_STREAM = "sucio";
/** 11c: solo para desempatar barrios de igual prioridad (la luz no falla al azar). */
export const RAYO_STREAM = "rayo";
/** 11d: lo que pide el patrón de una fábrica, la familia que se muda de barrio. */
export const BARRIOS_STREAM = "barrios";
/** 11e: el tren que se atrasa (con causa), lo que trae el telégrafo. */
export const TREN_STREAM = "tren";
/** 11f: el asalto, la guarnición, quién se rebela. */
export const CONQUISTA_STREAM = "conquista";
/** 11g: la planta de aire que se cansa, el tanque que enferma. */
export const SELLADO_STREAM = "sellado";
/** 11i: qué suceso raro toca. */
export const INDUSTRIA_RAREZAS_STREAM = "industria-rarezas";
/** 11i: los eslabones que encadenan un suceso con otro (aparte: cambiar su ritmo no mueve lo demás). */
export const INDUSTRIA_CADENA_STREAM = "industria-cadena";

export const BLOQUES_INDUSTRIA = [VAPOR_BLOB, SUCIO_BLOB, RAYO_BLOB, BARRIOS_BLOB, TREN_BLOB, CONQUISTA_BLOB, SELLADO_BLOB, INDUSTRIA_RAREZAS_BLOB] as const;
export const FLUJOS_INDUSTRIA = [
  VAPOR_STREAM, SUCIO_STREAM, RAYO_STREAM, BARRIOS_STREAM, TREN_STREAM, CONQUISTA_STREAM, SELLADO_STREAM,
  INDUSTRIA_RAREZAS_STREAM, INDUSTRIA_CADENA_STREAM,
] as const;

/**
 * Objetos de casilla (`OBJ_*` de systems/vista.ts) reservados para la fase 11, del 90 al 119 (el 60..89 es de la fase
 * 10; el 43..59 sigue libre para otros). Cada tramo, al poner el suyo, lo agrega a `OBJ_FUERA` de vista.ts.
 */
export const OBJ_INDUSTRIA = {
  caldera: 90, balancin: 91, hornoCoque: 92, tornoCable: 93, granRueda: 94, bocaVapor: 95, maquinaVapor: 96, // 11a
  chimeneaAlta: 97, filtroArena: 98, jaulaPajaro: 99, // 11b
  dinamo: 100, acumulador: 101, casetaBarrio: 102, lampara: 103, ventilador: 104, // 11c
  fabrica: 105, fuentePublica: 106, escuela: 107, // 11d
  estacion: 108, telegrafo: 109, bocaTunel: 110, // 11e
  mojonTomado: 111, // 11f (la piedra con la marca de quien tomó la ciudad)
  tanqueAgua: 112, tanqueCultivo: 113, plantaAire: 114, puertaSello: 115, pozoCalor: 116, solDeAbajo: 117, // 11g
} as const;
export const OBJ_INDUSTRIA_DESDE = 90;
export const OBJ_INDUSTRIA_HASTA = 119;
export const OBJ_INDUSTRIA_TRAMO: Readonly<Record<keyof typeof OBJ_INDUSTRIA, TramoIndustria>> = {
  caldera: "11a", balancin: "11a", hornoCoque: "11a", tornoCable: "11a", granRueda: "11a", bocaVapor: "11a", maquinaVapor: "11a",
  chimeneaAlta: "11b", filtroArena: "11b", jaulaPajaro: "11b",
  dinamo: "11c", acumulador: "11c", casetaBarrio: "11c", lampara: "11c", ventilador: "11c",
  fabrica: "11d", fuentePublica: "11d", escuela: "11d",
  estacion: "11e", telegrafo: "11e", bocaTunel: "11e",
  mojonTomado: "11f",
  tanqueAgua: "11g", tanqueCultivo: "11g", plantaAire: "11g", puertaSello: "11g", pozoCalor: "11g", solDeAbajo: "11g",
};

/** Marcas del mapa (`Mark` de map.ts, un byte) reservadas para los trazos de la fase 11, del 30 al 39. */
export const MARCA_INDUSTRIA = {
  lineaVapor: 30, // 11a (de la caldera a sus máquinas, trazada como la línea de ejes)
  riel: 31, // 11e (la vía del tren hasta la estación)
  tunelVapor: 32, // 11e (la boca del gran túnel hacia el borde del mapa)
  sello: 33, // 11g (cerrar la boca de un cuarto para que guarde su aire)
} as const;
export const MARCA_INDUSTRIA_DESDE = 30;
export const MARCA_INDUSTRIA_HASTA = 39;

// ---------------------------------------------------------------------------------------------
// 11a · Vapor (regla 12 de "Agua, viento y energía": tres caminos según el lugar)
// ---------------------------------------------------------------------------------------------

/** Las fuentes nuevas de fuerza; se suman a `FUENTES` de edades/api.ts en la misma red y con la misma barra. */
export const FUENTES_INDUSTRIA = ["caldera", "boca_vapor", "gran_rueda", "pozo_calor", "sol_de_abajo"] as const;
export type FuenteIndustria = (typeof FUENTES_INDUSTRIA)[number];
/** Lo que da cada una a pleno (rueda del agua = 100). La boca de vapor y el pozo de calor dan siempre lo mismo, atados al lugar. */
export const FUERZA_DA_INDUSTRIA: Readonly<Record<FuenteIndustria, number>> = { caldera: 150, boca_vapor: 120, gran_rueda: 200, pozo_calor: 300, sol_de_abajo: 600 };
export const MAQUINAS_INDUSTRIA = ["bomba_fuego", "torno_cable", "telar_vapor", "martillo_vapor", "dinamo", "planta_aire", "bomba_agua_cerrada"] as const;
export type MaquinaIndustria = (typeof MAQUINAS_INDUSTRIA)[number];
export const FUERZA_PIDE_INDUSTRIA: Readonly<Record<MaquinaIndustria, number>> = {
  bomba_fuego: 60, torno_cable: 40, telar_vapor: 30, martillo_vapor: 50, dinamo: 0, planta_aire: 40, bomba_agua_cerrada: 20,
};
/** La bomba de fuego saca tantas casillas de agua por hora a pleno (la de émbolo, 2). */
export const BOMBA_FUEGO_SACA = 4;
/** Horas que dura una carga de hulla o coque en la caldera a pleno fuego. */
export const CALDERA_CARGA_H = 6;
/** Hornos de coque y calderas: tope por ciudad (costo). */
export const CALDERAS_TOPE = 8;

/** Presión de la caldera, 0..100. Con válvula buena silba en `PRESION_SILBA`; sin válvula (o trabada) revienta en el umbral. */
export const PRESION_SILBA = 80;
export const PRESION_REVIENTA = 100;
/** Agua de la caldera bajo este % = "poca agua": la presión sube más rápido (causa real de los reventones). */
export const CALDERA_POCA_AGUA = 20;
export type Valvula = "buena" | "trabada" | "ninguna";
export type CausaReventon = "valvula_trabada" | "sin_valvula" | "poca_agua" | "oxido" | "fogonero_sin_ensenar";

export interface CalderaHora {
  /** Fuego 0..3 (lo que el fogonero echa). */
  fuego: number;
  /** Lo que piden las máquinas de su línea (0..30 de presión por hora que se gasta). */
  saca: number;
  /** % de agua de la caldera. */
  agua: number;
  valvula: Valvula;
  /** Óxido 0..100: baja el umbral de reventón (un cuarto de su valor). */
  oxido: number;
  /** Si el fogonero aprendió el oficio (sin enseñar, echa un punto de fuego de más). */
  ensenado: boolean;
}

/**
 * Una hora de la caldera, pura: la presión nueva, si silba (la señal: el chorro blanco) y si revienta con su causa
 * principal. Nada al azar: el mismo estado da siempre lo mismo.
 */
export function presionHora(p: number, c: CalderaHora): { p: number; silba: boolean; revienta: boolean; causa: CausaReventon | null } {
  const fuego = Math.max(0, Math.min(3, Math.floor(c.fuego))) + (c.ensenado ? 0 : 1);
  let sube = fuego * 10 - Math.max(0, Math.min(30, Math.floor(c.saca)));
  const poca = c.agua < CALDERA_POCA_AGUA;
  if (poca) sube += 15;
  let q = Math.max(0, Math.min(150, Math.floor(p) + sube));
  if (c.valvula === "buena" && q >= PRESION_SILBA) return { p: PRESION_SILBA, silba: true, revienta: false, causa: null };
  const umbral = PRESION_REVIENTA - Math.floor(Math.max(0, Math.min(100, c.oxido)) / 4);
  if (q >= umbral) {
    const causa: CausaReventon = poca ? "poca_agua" : c.oxido >= 40 ? "oxido" : !c.ensenado ? "fogonero_sin_ensenar" : c.valvula === "trabada" ? "valvula_trabada" : "sin_valvula";
    return { p: 0, silba: false, revienta: true, causa };
  }
  q = Math.min(q, PRESION_REVIENTA);
  return { p: q, silba: false, revienta: false, causa: null };
}

/** La gran rueda: el doble de la rueda del agua, pero pide el río a más de la mitad (con menos, nada: la sequía la para). */
export const GRAN_RUEDA_NIVEL_MIN = 50;
export function fuerzaGranRueda(nivel: number, helada: boolean): number {
  if (helada || nivel < GRAN_RUEDA_NIVEL_MIN) return 0;
  return Math.floor((FUERZA_DA_INDUSTRIA.gran_rueda * Math.min(100, nivel)) / 100);
}

export interface CalderaEstado { id: number; i: number; p: number; agua: number; oxido: number; valvula: Valvula; fogonero: number; carga: number }

// ---------------------------------------------------------------------------------------------
// 11b · Humo industrial y agua sucia
// ---------------------------------------------------------------------------------------------

/** Humo de un barrio 0..100: desde `HUMO_TOS` la gente tose; desde `HUMO_CIELO_NEGRO` "el cielo negro" (crisis era7_humo). */
export const HUMO_TOS = 40;
export const HUMO_CIELO_NEGRO = 60;
/** Humo del barrio, puro: fuentes (calderas y hornos de coque a pleno en él), chimeneas altas y viento del día 0..3. */
export function humoBarrio(fuentes: number, chimeneasAltas: number, viento: number): number {
  const h = Math.max(0, fuentes) * 12 - Math.max(0, chimeneasAltas) * 20 - Math.max(0, Math.min(3, viento)) * 5;
  return Math.max(0, Math.min(100, Math.floor(h)));
}

/** Suciedad de una cuenca 0..100: desde `SUCIA_ENFERMA` beberla enferma; desde `SUCIA_PECES` los peces mueren. */
export const SUCIA_ENFERMA = 30;
export const SUCIA_PECES = 50;
/** Lo que se limpia sola por día: el río lo lleva; la charca, casi nada; el acuífero no se ensucia. */
export const LIMPIA_RIO = 15;
export const LIMPIA_CHARCA = 2;
/** La suciedad del día siguiente, pura (`vierte`: lo que echan talleres, calderas y letrinas de barrio ese día). */
export function suciedadDia(s: number, vierte: number, k: "rio" | "charca" | "acuifero"): number {
  if (k === "acuifero") return 0;
  const limpia = k === "rio" ? LIMPIA_RIO : LIMPIA_CHARCA;
  return Math.max(0, Math.min(100, Math.floor(s) + Math.max(0, Math.floor(vierte)) - limpia));
}
/** Lo que llega a quien bebe con filtro de arena: la mitad. */
export function suciedadBebida(s: number, filtro: boolean): number {
  return filtro ? Math.floor(s / 2) : s;
}

// ---------------------------------------------------------------------------------------------
// 11c · Rayo: electricidad por barrios (regla 11 de "Agua, viento y energía")
// ---------------------------------------------------------------------------------------------

/** La dinamo convierte este % de la fuerza de su red en rayo. */
export const DINAMO_PCT = 80;
/** El acumulador: cuánto guarda, qué % de lo que entra queda (RimWorld, 50) y cuánto pierde por día (se ve). */
export const ACUMULADOR_CAP = 400;
export const ACUMULADOR_GUARDA_PCT = 70;
export const ACUMULADOR_PIERDE_DIA = 2;
/** La red avisa de sobrecarga cuando lo que piden pasa este % de lo que da (la señal antes del corte). */
export const SOBRECARGA_AVISO_PCT = 90;
/** Prioridad de un barrio en el reparto: el jugador marca "lo último que se apaga" (3) y "lo primero" (0). */
export type Prioridad = 0 | 1 | 2 | 3;

export function rayoDeDinamo(fuerza: number): number {
  return Math.floor((Math.max(0, fuerza) * DINAMO_PCT) / 100);
}

/**
 * El reparto de una hora, puro: los barrios se encienden de mayor a menor prioridad (a igual, el de menor id) mientras
 * alcance lo que da la red más lo que sueltan los acumuladores; el resto queda apagado ENTERO (la luz no va "más lenta").
 * Lo que sobra entra a los acumuladores al `ACUMULADOR_GUARDA_PCT`.
 */
export function repartoRayo(da: number, guardado: number, barrios: readonly { id: number; pide: number; prioridad: Prioridad }[]): {
  encendidos: number[]; apagados: number[]; guardado: number; sobrecarga: boolean;
} {
  const orden = [...barrios].sort((a, b) => b.prioridad - a.prioridad || a.id - b.id);
  let resta = Math.max(0, Math.floor(da));
  let g = Math.max(0, Math.min(ACUMULADOR_CAP * 64, Math.floor(guardado)));
  const encendidos: number[] = [], apagados: number[] = [];
  let pideTodo = 0;
  for (const b of orden) {
    const p = Math.max(0, Math.floor(b.pide));
    pideTodo += p;
    if (p <= resta) { resta -= p; encendidos.push(b.id); }
    else if (p <= resta + g) { g -= p - resta; resta = 0; encendidos.push(b.id); }
    else apagados.push(b.id);
  }
  g += Math.floor((resta * ACUMULADOR_GUARDA_PCT) / 100);
  const sobrecarga = da > 0 ? pideTodo * 100 >= Math.floor(da) * SOBRECARGA_AVISO_PCT : pideTodo > 0;
  return { encendidos, apagados, guardado: g, sobrecarga };
}
/** Lo que queda en un acumulador al cerrar el día (pierde un poco, a la vista en su tarjeta). */
export function acumuladorDia(guardado: number): number {
  return Math.max(0, Math.floor(guardado) - ACUMULADOR_PIERDE_DIA);
}
export type CausaCorte = "sobrecarga" | "tormenta" | "sabotaje" | "sin_fuerza" | "dinamo_rota";

// ---------------------------------------------------------------------------------------------
// 11d · Barrios y servicios: la ciudad como unidad
// ---------------------------------------------------------------------------------------------

/** Lado de un barrio en casillas (el mismo barrio de 64 × 64 de la 6c que ya usan los N0 para preferir trabajos). */
export const BARRIO_LADO = 64;
export const SERVICIOS = ["agua", "luz", "calor", "curar", "escuela", "orden"] as const;
export type Servicio = (typeof SERVICIOS)[number];
/** Un servicio llega a su barrio y a los vecinos (los 8 alrededor). */
export const SERVICIO_ALCANCE = 1;
/** El barrio de una casilla (x, y) en un mapa de `ancho` casillas. */
export function barrioDe(x: number, y: number, ancho: number): number {
  const porFila = Math.max(1, Math.ceil(ancho / BARRIO_LADO));
  return Math.floor(y / BARRIO_LADO) * porFila + Math.floor(x / BARRIO_LADO);
}
/** Si el edificio de un servicio en el barrio `desde` cubre el barrio `b`, puro. */
export function servicioLlega(desde: number, b: number, ancho: number): boolean {
  const porFila = Math.max(1, Math.ceil(ancho / BARRIO_LADO));
  const dx = Math.abs((desde % porFila) - (b % porFila)), dy = Math.abs(Math.floor(desde / porFila) - Math.floor(b / porFila));
  return Math.max(dx, dy) <= SERVICIO_ALCANCE;
}
export type UsoBarrio = "vivienda" | "talleres" | "almacenes" | "fabricas" | "mixto";
export interface Barrio { id: number; nombre: string; uso: UsoBarrio; prioridad: Prioridad; servicios: Servicio[] }

// ---------------------------------------------------------------------------------------------
// 11e · Tren, túneles de vapor y telégrafo
// ---------------------------------------------------------------------------------------------

/** % de los días de viaje: camino de siempre, túnel (10e, la mitad) y túnel de vapor con tren (un cuarto). */
export const VIAJE_PCT: Readonly<Record<"camino" | "tunel" | "vapor", number>> = { camino: 100, tunel: 50, vapor: 25 };
export function diasViaje(dias: number, via: "camino" | "tunel" | "vapor"): number {
  return Math.max(1, Math.ceil((Math.max(0, dias) * VIAJE_PCT[via]) / 100));
}
/** Con telégrafo, las noticias llegan el mismo día; los precios de dos ciudades unidas se igualan hacia su media. */
export function precioUnido(a: number, b: number): number {
  return Math.floor((Math.floor(a) + Math.floor(b)) / 2);
}
/** Tope de ciudades en las eras 7 a 9 (igual a `TOPE_POR_ERA` de ciudades/index.ts, índices 6 a 8). */
export const CIUDADES_TOPE_INDUSTRIA = 12;

// ---------------------------------------------------------------------------------------------
// 11f · La conquista (decidido por David el 24 de diciembre de 2026: va en la fase 11; el gusto, en sus preguntas)
// ---------------------------------------------------------------------------------------------

/** Estatuto de una ciudad tomada: ocupada (la guarnición manda, todavía es "de ellos") o tomada (ya es del pueblo, díscola). */
export type EstatutoConquista = "ocupada" | "tomada";
/** Ganas de revuelta 0..100 desde las que la ciudad ocupada se alza (con aviso: los murmullos). */
export const REVUELTA_UMBRAL = 70;
/** Años de ocupación sin revuelta tras los que la ciudad pasa a "tomada" (propuesta; ver preguntas para David). */
export const OCUPACION_ANIOS = 5;

/**
 * Ganas de revuelta de una ciudad ocupada, puro: lo que le falta de apego, la lengua distinta y los años recientes
 * suben; la guarnición (% de su gente que son guardias nuestros, hasta 20) y los parientes entre los dos bajan.
 */
export function ganasRevuelta(apego: number, guarnicionPct: number, lenguaDistinta: boolean, anios: number, parientes: number): number {
  const falta = 100 - Math.max(0, Math.min(100, apego));
  const g = Math.floor(falta * 0.7) + (lenguaDistinta ? 20 : 0) + Math.max(0, 10 - Math.max(0, anios) * 2)
    - Math.min(20, Math.max(0, guarnicionPct)) * 2 - Math.min(15, Math.max(0, parientes)) * 2;
  return Math.max(0, Math.min(100, g));
}
export interface CiudadTomada { ciudad: number; clan: number; estatuto: EstatutoConquista; dia: number; guarnicion: number; ganas: number }

// ---------------------------------------------------------------------------------------------
// 11g · Estrellas Profundas: agua cerrada y aire fabricado
// ---------------------------------------------------------------------------------------------

/** Alientos por casilla de un cuarto sellado lleno de aire bueno; un enano gasta uno por hora (ONI: 100 g/s). */
export const ALIENTOS_CASILLA = 10;
export const ALIENTO_POR_ENANO_H = 1;
/** Lo que fabrica por hora la planta de aire a pleno (alcanza para 8, como el electrolizador de ONI) y un tanque de algas. */
export const PLANTA_AIRE_DA = 8;
export const TANQUE_ALGAS_DA = 2;
/** % de aire del cuarto: aviso (la señal: la llama baja y el pájaro calla) y falta (le falta el aire: se desmaya, no muere en el acto). */
export const AIRE_AVISO = 40;
export const AIRE_FALTA = 20;
/** Una hora de aire de un cuarto sellado, pura: alientos que quedan (0..capacidad). */
export function aireHora(alientos: number, casillas: number, enanos: number, fabrica: number): number {
  const cap = Math.max(0, casillas) * ALIENTOS_CASILLA;
  return Math.max(0, Math.min(cap, Math.floor(alientos) - Math.max(0, enanos) * ALIENTO_POR_ENANO_H + Math.max(0, Math.floor(fabrica))));
}
export function airePct(alientos: number, casillas: number): number {
  const cap = Math.max(0, casillas) * ALIENTOS_CASILLA;
  return cap === 0 ? 100 : Math.floor((Math.max(0, alientos) * 100) / cap);
}
/** El agua cerrada: lo que se bebe vuelve a este % (lo que no vuelve se pierde: hace falta una fuente que reponga). */
export const RECICLA_PCT = 90;
export function aguaCerradaDia(nivel: number, beben: number, entra: number, recicla = RECICLA_PCT): number {
  const pierde = Math.ceil((Math.max(0, beben) * (100 - Math.max(0, Math.min(100, recicla)))) / 100);
  return Math.max(0, Math.min(100, Math.floor(nivel) - pierde + Math.max(0, Math.floor(entra))));
}

/** La potencia por enano que suma el medidor de energía desde el Vapor (regla 12), pura. */
export function potenciaPorEnano(da: number, enanos: number): number {
  return enanos <= 0 ? 0 : Math.floor(Math.max(0, da) / enanos);
}

// ---------------------------------------------------------------------------------------------
// 11i · Lo que pasa, para los sucesos raros y las cadenas
// ---------------------------------------------------------------------------------------------

/** Hechos que publican los tramos con `publicarIndustria` (cada uno se VE en el mundo; el aviso, solo lo invisible). */
export const HECHOS_INDUSTRIA = [
  "caldera:silba", "caldera:revento", "caldera:oxido", "bomba_fuego:para", "mina:anegada", "coque:humo", "boca_vapor:abierta",
  "cable:cortado", "barrio:cielo_negro", "cuenca:sucia", "peces:mueren", "pajaro:callo", "gas:galeria", "veta:arde",
  "rayo:sobrecarga", "rayo:corte", "tormenta:viene", "acumulador:vacio", "fabrica:patron", "barrio:sin_servicio",
  "tren:atraso", "tunel:abierto", "telegrafo:noticia", "ciudad:ocupada", "ciudad:murmura", "ciudad:alzada", "ciudad:tomada",
  "aire:bajo", "aire:falta", "agua_cerrada:baja", "tanque:enfermo", "pozo_calor:sube",
] as const;
export type HechoIndustria = (typeof HECHOS_INDUSTRIA)[number];
/** Prefijo de la familia de la crónica de la fase 11 (`HechoTipo.Otro` con `s = "ind:…"`). */
export const PREFIJO_CRONICA_INDUSTRIA = "ind:";

export interface EventoIndustria { k: HechoIndustria; tick: number; persona: number; casilla: number; ciudad: number; causa: string; cadena?: Eslabon[] }

// ---------------------------------------------------------------------------------------------
// Ganchos: cada uno opcional; sin él todo funciona como hoy
// ---------------------------------------------------------------------------------------------

/** Lo da 11a (y suma 11c y 11g): la potencia de la ciudad para el medidor de energía. */
export interface PotenciaHook { da(): { n: number; causa: string } }
/** Lo da 11b: suciedad de una cuenca y humo de un barrio (lo leen agua, enfermería y huertos). */
export interface SucioHook { cuenca(id: number): number; barrio(b: number): number }
/** Lo da 11c: si un barrio tiene luz (null si no hay red: la pregunta no existe). */
export interface RayoHook { luz(barrio: number): boolean }
/** Lo da 11d. */
export interface BarriosHook { barrio(i: number): number; servicio(barrio: number, s: Servicio): boolean }
/** Lo da 11e: días hasta otra ciudad por la mejor vía, y si llegan las noticias el mismo día. */
export interface TrenHook { dias(ciudad: number): number | null; telegrafo(ciudad: number): boolean }
/** Lo da 11f. */
export interface ConquistaHook { estatuto(ciudad: number): EstatutoConquista | null }
/** Lo da 11g: % de aire en la casilla (100 fuera de un cuarto sellado). */
export interface SelladoHook { aire(i: number): number }

export interface GanchosIndustria {
  potencia: PotenciaHook | null;
  sucio: SucioHook | null;
  rayo: RayoHook | null;
  barrios: BarriosHook | null;
  tren: TrenHook | null;
  conquista: ConquistaHook | null;
  sellado: SelladoHook | null;
  oyentes: ((e: EventoIndustria) => void)[];
  /** Paso a las eras 7 a 9: las pruebas `gancho` que mide cada tramo, por id de prueba. */
  pruebas: Map<string, PruebaIndustriaHook>;
}

const registro = new WeakMap<object, GanchosIndustria>();

/** El registro de una partida (se crea vacío la primera vez; no se guarda). Cada `Sim` tiene el suyo. */
export function ganchosIndustria(sim: Sim | object): GanchosIndustria {
  let g = registro.get(sim);
  if (!g) {
    g = { potencia: null, sucio: null, rayo: null, barrios: null, tren: null, conquista: null, sellado: null, oyentes: [], pruebas: new Map() };
    registro.set(sim, g);
  }
  return g;
}

/** Potencia de la ciudad (0 sin fase 11). No crea el registro. */
export function potenciaDe(sim: Sim | object): { n: number; causa: string } {
  return registro.get(sim)?.potencia?.da() ?? { n: 0, causa: "" };
}
/** Si un barrio tiene luz; null sin red eléctrica (la pantalla no muestra nada). */
export function luzEn(sim: Sim | object, barrio: number): boolean | null {
  return registro.get(sim)?.rayo?.luz(barrio) ?? null;
}
/** Suciedad de una cuenca (0 sin 11b: el agua es la de siempre). */
export function suciedadDe(sim: Sim | object, cuenca: number): number {
  return registro.get(sim)?.sucio?.cuenca(cuenca) ?? 0;
}
/** Aire en una casilla (100 sin 11g). */
export function aireEn(sim: Sim | object, i: number): number {
  return registro.get(sim)?.sellado?.aire(i) ?? 100;
}
/** Estatuto de conquista de una ciudad (null: nuestra de siempre, o sin 11f). */
export function estatutoConquista(sim: Sim | object, ciudad: number): EstatutoConquista | null {
  return registro.get(sim)?.conquista?.estatuto(ciudad) ?? null;
}
/** La medida de una prueba `gancho` del paso a las eras 7 a 9 (null si ningún tramo la registró). */
export function medirPruebaIndustria(sim: Sim | object, id: string): PruebaMedida | null {
  return registro.get(sim)?.pruebas.get(id)?.() ?? null;
}

/** Un tramo cuenta algo que pasó; 11i (y quien quiera) lo oye. Sin oyentes no hace nada. */
export function publicarIndustria(sim: Sim | object, e: EventoIndustria): void {
  const g = registro.get(sim);
  if (!g) return;
  for (const f of g.oyentes) f(e);
}
export function oirIndustria(sim: Sim | object, f: (e: EventoIndustria) => void): void {
  ganchosIndustria(sim).oyentes.push(f);
}

// ---------------------------------------------------------------------------------------------
// 11j · La foto para la vista (irá en `Snapshot.industria`, opcional; la agrega 11j a protocol.ts)
// ---------------------------------------------------------------------------------------------

export interface IndustriaFoto {
  /** 11a: de a tres: casilla, presión 0..100, silba (0/1). */
  calderas?: Int32Array;
  /** 11b: de a dos: barrio, humo 0..100 (el velo gris sobre el barrio). */
  humo?: Int32Array;
  /** 11c: de a tres: barrio, luz (0/1), prioridad. */
  luz?: Int32Array;
  /** 11c: barra de la red ("Rayo 180/200 · guardado 120/400"). */
  redRayo?: { da: number; pide: number; guardado: number; causa: string };
  /** 11d: barrios con su uso y sus servicios (bits en el orden de SERVICIOS). */
  barrios?: { id: number; nombre: string; uso: UsoBarrio; servicios: number }[];
  /** 11g: de a dos: casilla clave del cuarto sellado, % de aire. */
  aire?: Int32Array;
}
