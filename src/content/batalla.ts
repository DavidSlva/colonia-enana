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
  /** Ticks por casilla: suelta y en fila cerrada. [M] */
  paso: 5,
  pasoCerrada: 8,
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
  /** La lanza pega desde la segunda fila a este %; la honda, a este % y un pulso sí y otro no. */
  lanzaLejosPct: 80,
  hondaPct: 60,
  hondaAlcance: 7,
  /** Aliento 0..100: baja peleando, sube descansando; pega a (60 + 40 × aliento / 100) %. [M] */
  alientoBaja: 2,
  alientoSube: 3,
  /** Ánimo de la escuadra (en la escala del aguante de la fórmula: se rompe con `cede`). */
  cabo: 18,
  vecinoRompe: 14,
  vecinoRompeDist: 14,
  /** Rodeados: por pulso, hasta 3 golpes de costado × este número / 2. [M] */
  rodeado: 6,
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
} as const;

/** Lo que cambia por modo (diseño "La guerra", tabla "Según el modo"; decisión 2 aceptada por David). */
export interface BatallaDif {
  /** ¿Rompen lo nuestro? En Calmo no: la puerta o la barricada aguantan (calmo es el refugio). */
  rompe: boolean;
}
export const BATALLA_DIF: Readonly<Record<DificultadId, BatallaDif>> = {
  calmo: { rompe: false },
  clasico: { rompe: true },
  caotico: { rompe: true },
};

export const BATALLA_TX = {
  calmoAguanta: "La puerta aguanta: no pasan.",
  seRompen: (quien: string) => `${quien} se rompieron y huyeron.`,
  nuestrosHuyen: "Una de nuestras filas se rompió y corre adentro.",
} as const;
