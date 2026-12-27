/**
 * La guerra, parte 6: "Guerra bajo tierra" (decisión en `docs/decisiones.md`; diseño "La guerra", pestaña "Cómo funciona",
 * sección "Bajo tierra", y anexo técnico, sección 6). Números y textos de lo que pasa bajo tierra: el ruido del pico
 * que los nuestros oyen, la contramina, el fuego en la puerta de madera y su humo, la puerta de piedra y el relevo en
 * el pasillo. Los marcados [M] son puntos de partida, para ajustar midiendo. Solo lo usa el núcleo (no la pantalla).
 */
import type { DificultadId } from "./dificultad";

export const BAJO = {
  /**
   * Ruido del pico: a cuántas casillas se oye (en el nivel de abajo, donde sale el túnel). Cavar rápido se oye lejos;
   * cavar callado, solo de cerca y estando quieto. El oído en la roca (cuencos de escucha) oye `oidoMas` más lejos. [M]
   */
  ruido: 14,
  ruidoCallado: 6,
  oidoMas: 10,
  /** Cavar callado tarda tantas veces más (anexo: 120 ticks por casilla callado, 40 con ruido). [M] */
  calladoPor: 3,
  /** Contramina: ticks de trabajo para llegar a su túnel y hundirle el techo, y cuántos de ellos quedan abajo. [M] */
  contraTrabajo: 150,
  contraBajas: 2,
  /**
   * Fuego en la puerta de madera (solo Desquiciado): aguante que le quita por hora y cuántas horas arde antes de que
   * tengan que volver a prenderla. El humo baja por la escalera al cuarto del pie de la boca (humo por hora, en la escala
   * de `systems/aire.ts`). [M]
   */
  fuegoPuerta: 12,
  fuegoHoras: 6,
  humoFuego: 20,
  /** El humo de la boca (la obra "humo") encendido cuando hay de ellos en su cuarto: humo por hora. [M] */
  humoPote: 30,
  /** En la batalla, quien está en un cuarto con humo que molesta pierde tanto aliento más por pulso y ve (tira) hasta tantas casillas. [M] */
  humoAli: 4,
  humoVista: 2,
  /** Relevo en el pasillo angosto (con la práctica "relevarse"): pasa atrás con menos aliento que esto; entra uno con más. [M] */
  relevoBaja: 45,
  relevoSube: 80,
  /** Oído en la roca: de cuántas casillas del pie de la boca se pone. */
  oidoDist: [2, 4] as readonly number[],
} as const;

/** La puerta de piedra (rueda desde adentro): aguante por modo (0: no se propone; en Calmo nada se rompe). [M] */
export const RUEDA_DIF: Readonly<Record<DificultadId, number>> = { calmo: 0, clasico: 420, caotico: 380 };

/** Textos (en pasado y con su causa). */
export const BAJO_TX = {
  oyen: (quienes: string, d: string) => `Se oyó picar la roca junto a la boca ${d}: ${quienes} empezaron a cavar para entrar.`,
  oyenCallado: (quienes: string, d: string, oido: boolean) =>
    `${oido ? "El oído en la roca" : "Uno de los nuestros, abajo en la galería,"} oyó picar despacio junto a la boca ${d}: ${quienes} cavan callados para entrar.`,
  contra: "Contramina",
  contraPor: (d: string) => `se oye su pico junto a la boca ${d}: hay que llegar antes y hundirles el techo`,
  contraHecha: (quienes: string, d: string, n: number) =>
    `Los nuestros llegaron a su túnel junto a la boca ${d} y le hundieron el techo: ${n === 1 ? "uno" : n} de ${quienes} ${n === 1 ? "quedó" : "quedaron"} abajo y no cavan más por ahí.`,
  contraTarde: "La contramina llegó tarde: ya habían abierto el túnel.",
  oido: "Oído en la roca",
  oidoPor: "pueden cavar para entrar: unos cuencos contra la roca dicen por dónde vienen",
  rueda: "Puerta de piedra",
  ruedaPor: "golpearon la puerta de madera: una rueda de piedra cerrada desde adentro no arde ni deja pasar el humo",
  ruedaProp: "Golpearon la puerta de la boca. Proponen tallar una rueda de piedra que se cierra desde adentro: aguanta mucho más, no arde y corta el humo.",
  ruedaCierra: "Rodaron la puerta de piedra: la boca quedó cerrada desde adentro.",
  fuego: (quienes: string, d: string) => `${quienes} le prendieron fuego a la puerta de la boca ${d}: el humo baja por la escalera.`,
  fuegoCae: "La puerta de madera ardió y cedió.",
  fuegoNo: (quienes: string, d: string) => `${quienes} quisieron quemar la puerta de la boca ${d}, pero es de piedra: no prende.`,
  fuegoApaga: "Se apagó el fuego de la puerta.",
  relevo: (cabo: string) => `La escuadra de ${cabo} se releva en el pasillo: el cansado pasa atrás y entra uno fresco.`,
  humoBatalla: "Pelean en el humo: se cansan antes y no se ve a tiro",
  /** Razones del jefe (para lo que se lee después). */
  madera: (d: string) => `la puerta de la boca ${d} es de madera`,
  grito: (jefe: string, d: string) => `${jefe} grita: «¡Fuego a la puerta ${d}! Que se ahoguen adentro.»`,
} as const;
