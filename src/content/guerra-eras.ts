/**
 * La guerra, parte 8: "La guerra de cada era" (2026-12-27; decisión en docs/decisiones.md). Lo que cambia la batalla
 * según la era de CADA bando (la nuestra, la de su ciudad: `vecinos/`). Datos, no código: el motor (`core/batalla/`)
 * los lee por lado con `core/batalla/eras.ts`. El índice es el de `ERAS` (0 Piedra Viva … 8 Estrellas Profundas).
 *
 * Regla de David: nadie pega más fuerte por el modo, solo por su era. Por eso nada de esta tabla depende del modo; lo
 * que sí depende del modo (cuántas eras puede ir adelante un vecino) es `ADELANTO` de `core/vecinos`.
 *
 * La era 0 son los números de antes (los de `BATALLA`): una batalla sin era (guardada antes, contra una bestia o sin el
 * módulo de las eras) es exactamente la de antes. Los marcados [M] son puntos de partida, para ajustar midiendo.
 */

/** Lo que trae una era a la batalla. */
export interface GuerraEra {
  /** Lo que el metal y la armadura de la era suman a cada uno (puntos del contrato, como `ArmasHook`). [M] */
  arma: number;
  armadura: number;
  /** El arma de tiro de la era (la llevan quienes van con honda): alcance en casillas, % del golpe y cada cuántos pulsos tira. [M] */
  tiro: { alcance: number; pct: number; cada: number };
  /** ¿El tiro atraviesa los escudos? (desde la pólvora, la fila cerrada ya no para lo que viene de lejos). */
  perfora: boolean;
  /** Compañeros pegados que cuentan para la defensa de la fila cerrada (2 de antes; 3 = muro de escudos). */
  fila: number;
  /** % del golpe de la lanza desde la segunda fila (80 de antes; las picas largas, más). */
  lanza: number;
  /** Piso del aliento: con relevo de filas se cansan menos (60 de antes). */
  piso: number;
  /** % del daño a puertas y muros (ariete, escaleras, zapadores de oficio, pólvora). [M] */
  asedio: number;
  /** % de lo que vale nuestro muro contra ellos (el cañón lo baja): solo cuenta la parte sobre 100. */
  muroContra: number;
  /** Trincheras: % del tiro que recibe una escuadra que aguanta en su puesto (100 = sin trinchera). */
  trinchera: number;
  /** Defensa en profundidad: % del ánimo que quita ver romperse a la escuadra de al lado (100 de antes). */
  contagio: number;
  /** A cuántas casillas van solos los cabos a ayudar a otra escuadra que pelea (9 de antes; con radio, toda la batalla). */
  ayuda: number;
  /** Ticks que tarda en llegar una orden nuestra a la escuadra (voz, cuerno, banderas, radio). */
  orden: number;
  /** % de los de ellos que van con arma de tiro (antes ninguno; desde la ballesta). [M] */
  tiradores: number;
}

/** Índice = era. La era 0 son los números de antes. */
export const GUERRA_ERAS: readonly GuerraEra[] = [
  // 0 Piedra Viva: honda y maza, casi todo por sorpresa (la escondida de la parte 2). Lo de siempre.
  { arma: 0, armadura: 0, tiro: { alcance: 6, pct: 60, cada: 2 }, perfora: false, fila: 2, lanza: 80, piso: 60, asedio: 100, muroContra: 100, trinchera: 100, contagio: 100, ayuda: 9, orden: 10, tiradores: 0 },
  // 1 Asentamiento: el muro de escudos (los escudos se montan: cuenta un compañero más), cuero curtido.
  { arma: 1, armadura: 2, tiro: { alcance: 6, pct: 60, cada: 2 }, perfora: false, fila: 3, lanza: 80, piso: 60, asedio: 100, muroContra: 100, trinchera: 100, contagio: 100, ayuda: 9, orden: 10, tiradores: 0 },
  // 2 Bronce: hacha de metal y casco de bronce; el cuerno lleva la orden y junta a los cabos de más lejos.
  { arma: 3, armadura: 4, tiro: { alcance: 6, pct: 60, cada: 2 }, perfora: false, fila: 3, lanza: 80, piso: 60, asedio: 125, muroContra: 100, trinchera: 100, contagio: 100, ayuda: 12, orden: 5, tiradores: 0 },
  // 3 Hierro: hoja de hierro, relevo de filas, ariete y escaleras.
  { arma: 6, armadura: 6, tiro: { alcance: 6, pct: 60, cada: 2 }, perfora: false, fila: 3, lanza: 80, piso: 70, asedio: 200, muroContra: 100, trinchera: 100, contagio: 100, ayuda: 12, orden: 5, tiradores: 0 },
  // 4 Gremios: picas largas, ballesta, armadura de placas y zapadores de oficio.
  { arma: 8, armadura: 9, tiro: { alcance: 8, pct: 80, cada: 2 }, perfora: false, fila: 3, lanza: 100, piso: 70, asedio: 250, muroContra: 100, trinchera: 100, contagio: 100, ayuda: 12, orden: 5, tiradores: 25 },
  // 5 Pólvora: arcabuz en filas que se turnan (lejos, atraviesa el escudo), la mina y el petardo rompen muros, el muro
  // vale la mitad. La media armadura sigue (la placa no se dejó hasta el fusil): ninguna era se defiende peor que la anterior.
  { arma: 11, armadura: 10, tiro: { alcance: 10, pct: 100, cada: 2 }, perfora: true, fila: 3, lanza: 100, piso: 70, asedio: 400, muroContra: 50, trinchera: 100, contagio: 100, ayuda: 12, orden: 5, tiradores: 33 },
  // 6 Vapor: fusil, trinchera en zigzag y defensa en profundidad; la corneta y el tren de tropas juntan más.
  { arma: 13, armadura: 10, tiro: { alcance: 12, pct: 130, cada: 2 }, perfora: true, fila: 2, lanza: 100, piso: 70, asedio: 500, muroContra: 50, trinchera: 50, contagio: 50, ayuda: 16, orden: 5, tiradores: 50 },
  // 7 Rayo: la radio: la orden llega al instante y todos los cabos ven lo que ve cada uno.
  { arma: 15, armadura: 11, tiro: { alcance: 12, pct: 150, cada: 2 }, perfora: true, fila: 2, lanza: 100, piso: 70, asedio: 500, muroContra: 50, trinchera: 50, contagio: 50, ayuda: 99, orden: 0, tiradores: 50 },
  // 8 Estrellas Profundas: lo del Rayo con armadura cerrada y aire propio.
  { arma: 16, armadura: 12, tiro: { alcance: 12, pct: 150, cada: 2 }, perfora: true, fila: 2, lanza: 100, piso: 70, asedio: 500, muroContra: 50, trinchera: 50, contagio: 50, ayuda: 99, orden: 0, tiradores: 50 },
];

/** La era de la tabla para un lado (−1 o fuera de rango: la de antes, era 0; más alta: la última). */
export const guerraEra = (e: number): GuerraEra => GUERRA_ERAS[Math.max(0, Math.min(GUERRA_ERAS.length - 1, e | 0))];

/** Textos (barra ≤ 120, causas ≤ 80). En pasado o presente con su causa; nombres propios del juego. */
export const GUERRA_ERAS_TX = {
  /** Cómo se dice la era en una causa ("con lo del Bronce"). */
  era: ["la Piedra Viva", "el Asentamiento", "el Bronce", "el Hierro", "los Gremios", "la Pólvora", "el Vapor", "el Rayo", "las Estrellas Profundas"] as readonly string[],
  /** Lo que se ve de cada era en la batalla (la causa del choque). */
  lleva: [
    "hondas y mazas",
    "muro de escudos y cuero curtido",
    "hachas de bronce y cuerno",
    "hojas de hierro, ariete y escaleras",
    "picas, ballestas y placas",
    "arcabuces y petardos",
    "fusiles y trincheras",
    "fusiles y radio",
    "armaduras cerradas y radio",
  ] as readonly string[],
  /** El arma de tiro de la era (para la causa de los que tiran). */
  tiro: ["honda", "honda", "honda", "honda", "ballesta", "arcabuz", "fusil", "fusil", "fusil"] as readonly string[],
  causaEllos: (era: number) => `Ellos pelean con lo de ${GUERRA_ERAS_TX.era[era]}: ${GUERRA_ERAS_TX.lleva[era]}`,
  causaNos: (era: number) => `Nosotros, con lo de ${GUERRA_ERAS_TX.era[era]}: ${GUERRA_ERAS_TX.lleva[era]}`,
  /** La línea de la barra al empezar, solo si las eras no son iguales (se nota quién va adelante). */
  adelante: (quienes: string, n: number) => `${quienes} van ${n === 1 ? "una era" : `${n} eras`} adelante: su metal pega más y su asedio rompe antes.`,
  atras: (quienes: string, n: number) => `${quienes} van ${n === 1 ? "una era" : `${n} eras`} atrás: nuestro metal pega más.`,
  /** Al llegar la hueste (lo que ve el vigía). */
  vienenCon: (era: number) => `Vienen con ${GUERRA_ERAS_TX.lleva[era]}.`,
  causaTiro: (n: number, era: number) => `${n} de ellos tiran con ${GUERRA_ERAS_TX.tiro[era]}`,
  /** La primera orden que tarda (una vez por batalla). */
  ordenTarda: (era: number) => (era >= 2 ? "La orden va con el cuerno: llega en un momento." : "La orden corre de boca en boca: llega en un momento."),
  ordenRadio: "Con la radio la orden llega al instante.",
} as const;
