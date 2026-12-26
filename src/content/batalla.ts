/**
 * La guerra, parte 1: "Batalla de verdad en tu casa" (2026-12-26; decisión en docs/decisiones.md, anexo técnico de "La
 * guerra"). Los números del motor de batalla (`src/core/batalla/`). Los marcados [M] son puntos de partida del anexo
 * (medidos en la maqueta), para ajustar midiendo. El golpe, su grado y la herida NO están aquí: son los de
 * `guerra/formula.ts` (`fuerzaLuchador`, `gradoDe`, `herida`, `bajaDe`, `aguanteInicial`, `cede`), los de siempre.
 */
import type { DificultadId } from "./dificultad";

export const BATALLA = {
  /** Cada cuántos ticks se pega (todo golpe, aliento y ánimo pasa en el pulso). [M] */
  pulso: 10,
  /** Ticks por casilla. [M] */
  paso: 5,
  /**
   * Parte 2: nuestra fila cerrada anda más lento (ticks por casilla) cuando tiene al enemigo a `cierraDist` casillas o
   * menos (lejos marcha en columna, al paso de siempre). Con el mismo reloj de pasos: da 5 de cada 8. La de ellos, con la parte 3. [M]
   */
  pasoCerrada: 8,
  cierraDist: 8,
  /**
   * Un golpe por pulso con probabilidad fuerza × 1000 / golpeDiv (por mil). golpeDiv = `FORMULA.golpeCada` × pulsos por
   * hora (5): con todos trabados da los mismos golpes por hora que el lance de antes.
   */
  golpeDiv: 750,
  /** Tope de la probabilidad de un golpe por pulso (por mil). */
  golpeTope: 900,
  /** Por la espalda o el costado (según el rumbo de su escuadra), y a quien huye. % [M] */
  flancoPct: 200,
  huyePct: 220,
  /** Fila cerrada: % de defensa por compañero pegado, hasta `vecinosMax`. [M] */
  vecinoPct: 15,
  vecinosMax: 2,
  /** Aliento 0..100: baja peleando, sube descansando; pega a (60 + 40 × aliento / 100) %. [M] */
  alientoBaja: 2,
  alientoSube: 3,
  /** Ánimo de la escuadra (en la escala del aguante de la fórmula: se rompe con `cede`). */
  cabo: 18,
  vecinoRompe: 14,
  vecinoRompeDist: 14,
  /** Sin enemigos a 4 casillas, sube este tanto por pulso (hasta el inicial). */
  respira: 2,
  respiraDist: 4,
  /** Ayudar al vecino: una escuadra libre a 9 o menos de otra suya que pelea va a ayudar (regla que no se salta). */
  ayudaDist: 9,
  /** A cuántas casillas va por un enemigo la escuadra que aguanta. */
  alcanceQuieta: 3,
  /** Tope de una batalla (desde que empieza) y del asalto a una puerta en pie, en ticks. */
  topeTicks: 900,
  puertaTicks: 100,
  /** Sin un golpe en tanto rato (o sin llegar a tocarse), se apartan: el choque queda parejo, como el lance sin golpes de antes. */
  calmaTicks: 150,
  sinContactoTicks: 400,
  /** Daño a la puerta por pulso: fuerza de los de ellos a 2 casillas de la puerta / este número (= fuerza / 20 por hora). */
  puertaDiv: 100,
  /** Unidades por lado como mucho; el resto de ellos espera en el campamento y entra cuando cae uno. */
  maxLado: 64,
  /** Escuadras: tamaño y cuántas como mucho (las nuestras; diseño: hasta 5 estandartes). */
  escuadraMax: 8,
  escuadrasNuestras: 5,
  /** Radio de la caja de la batalla (casillas) alrededor de su centro. */
  radio: 24,
  /** Ticks que dura el efecto de una trampa (un lance de antes). */
  trampaTicks: 50,
  // ---------------------------------------------------------------- parte 2: escuadras con el dedo
  /** La lanza pega desde la segunda fila (a 2 casillas, con la del medio libre de roca), a este %. [M] */
  lanzaPct: 80,
  /** La honda tira a `hondaAlcance` casillas (en su nivel, con la vista libre), un pulso de cada `hondaCada`, a este %. [M] */
  hondaAlcance: 6,
  hondaCada: 2,
  hondaPct: 60,
  /** La fila cerrada contra las piedras: su defensa × este % (los escudos juntos las paran). [M] */
  piedrasFilaPct: 160,
  /** Hostigar: los honderos se apartan si el enemigo está a tantas casillas o menos. [M] */
  hostigaDist: 3,
  /** El plan de los cabos en el campo: los honderos se paran tantas casillas detrás del puesto de los nuestros. [M] */
  hondaAtras: 3,
  /** Golpe (fila suelta que carga): su golpe × este %, sin la defensa de la fila. [M] */
  golpePct: 115,
  /** La primera vez que pega una escuadra que esperaba escondida: la de ellos pierde tanto ánimo. [M] */
  sorpresa: 30,
  /** Puntos de una ruta (la flecha, ya simplificada) y a cuántas casillas cuenta como llegado a cada punto. */
  rutaMax: 12,
  llegaDist: 2,
} as const;

/** Papel de una escuadra (diseño: escudos, lanzas, honderos, golpe; zapadores y cuidadores en la parte 4). */
export const enum Papel {
  Escudos = 0,
  Lanzas = 1,
  Honderos = 2,
  Golpe = 3,
}
/** Cómo pelea una escuadra (las cuatro opciones del estandarte). */
export const enum Modo {
  Aguantar = 0,
  Empujar = 1,
  Hostigar = 2,
  Volver = 3,
}
/** Arma propia de una unidad para el motor: la lanza llega a la segunda fila, la honda tira de lejos. */
export const enum Tiro {
  Mano = 0,
  Lanza = 1,
  Honda = 2,
}

/** Lo que cambia por modo (diseño "La guerra", tabla "Según el modo"; decisión 2 aceptada por David). */
export interface BatallaDif {
  /** ¿Rompen lo nuestro? En Calmo no: la puerta o la barricada aguantan (calmo es el refugio). */
  rompe: boolean;
  /**
   * Parte 2: con cuántos caídos (% de la escuadra) vuelven solas nuestras escuadras si el jugador no lo cambia (el valor
   * que ponen los cabos). 100 = hasta que se rompan, como en la parte 1. En Calmo, con la mitad: es el refugio.
   */
  vuelveCabo: number;
}
export const BATALLA_DIF: Readonly<Record<DificultadId, BatallaDif>> = {
  calmo: { rompe: false, vuelveCabo: 50 },
  clasico: { rompe: true, vuelveCabo: 100 },
  caotico: { rompe: true, vuelveCabo: 100 },
};

export const BATALLA_TX = {
  /** La primera causa del choque: dónde es la batalla. */
  donde: { campo: "Se pelea en el campo, frente a la boca", boca: "Se pelea al pie de la boca", puerta: "Golpean la puerta de la boca" } as Record<string, string>,
  nuestrosHuyen: "Una de nuestras filas se rompió y corre adentro.",
  // Parte 2: las escuadras, sus papeles, el plan de los cabos y las órdenes (con la razón cuando no se cumplen).
  papel: ["Escudos", "Lanzas", "Honderos", "Golpe"] as readonly string[],
  papelIcono: ["🛡", "🔱", "🪨", "🪓"] as readonly string[],
  modo: ["Aguantar", "Empujar", "Hostigar", "Volver"] as readonly string[],
  escuadra: (cabo: string) => `Escuadra de ${cabo}`,
  /** Lo que el cabo quiere hacer (la tarjeta lo muestra; con el plan de la postura). */
  proposito: (papel: number, modo: number, plan: number, ruta: boolean, espera: boolean): string => {
    if (espera) return "Esperan escondidos la señal";
    if (modo === 3) return "Vuelven adentro dando la cara";
    if (ruta) return modo === 1 ? "Van por el camino que marcaste y cargan" : "Van por el camino que marcaste y aguantan allí";
    if (papel === 2) return modo === 2 ? "Tiran piedras desde atrás y se apartan si llegan" : "Tiran piedras desde donde están";
    if (plan === 0) return modo === 1 ? (papel === 1 ? "Salen detrás de los escudos y pinchan desde la segunda fila" : "Salen al paso y cargan") : "Aguantan en el campo";
    if (plan === 2) return "Esperan detrás de la puerta";
    return papel === 1 ? "Pinchan desde la segunda fila al pie de la boca" : "Tapan el pie de la boca";
  },
  planCabos: (n: number, honderos: number) =>
    `Los cabos arman ${n === 1 ? "una escuadra" : `${n} escuadras`}${honderos ? ` (${honderos === 1 ? "una de honderos atrás" : `${honderos} de honderos atrás`})` : ""}: arrastra un estandarte para mandarla por otro camino.`,
  repliega: (cabo: string, caidos: number) => `La escuadra de ${cabo} vuelve: ${caidos === 1 ? "cayó uno" : `cayeron ${caidos}`}, lo que aceptaban.`,
  sorpresa: (cabo: string) => `La escuadra de ${cabo} salió de donde esperaba y los tomó por sorpresa.`,
  causaHonda: (n: number) => `${n} con honda tiran desde atrás`,
  causaLanza: (n: number) => `${n} con lanza pinchan desde la segunda fila`,
  // Razones de una orden que no se cumple (a la vista, sin castigo).
  noBatalla: "Esa pelea ya terminó.",
  noEscuadra: "Esa escuadra ya no está en la pelea.",
  rotos: "Están rotos: corren y no oyen órdenes.",
  nadie: "De esa escuadra no queda nadie en pie.",
  roca: "Por ahí no se pasa: es roca.",
  lejos: "Eso queda lejos de la pelea.",
  soloHonda: "Hostigar es de los honderos.",
  sinHondas: "No tienen hondas: hace falta que la mitad lleve una.",
  llena: "Esa escuadra ya tiene ocho.",
  nadieEspera: "Nadie espera la señal.",
} as const;
