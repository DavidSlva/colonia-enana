/**
 * Fase 10, tramo 10b: rueda, carro y caminos (docs/diseno.md, "Ficha 10b · Rueda, carro y caminos" y las fichas B1, B2,
 * B3, B14, H4, G5 y W16 de "Eras futuras"; decisión "Fase 10, tramo 10b" en docs/decisiones.md). Los números y los
 * textos; la mecánica está en src/core/carros/. Textos propios.
 */
import type { Vehiculo } from "../core/edades/api";

/**
 * Los saberes del tramo y la clave que abre cada uno (la que el núcleo pregunta con `sim.saber.unlocked`). Hasta que la
 * revisión del paso de era los pase a DESCUBRIMIENTOS siguen en SABER_FUTURO, y el tramo se enciende solo en las
 * partidas armadas que los dan (`abrirCarros` de src/core/carros). Desde "Bronce jugable" (2026-12-25) torno, rueda y
 * allanar ya se indagan en el Bronce; rueda de rayos, carretilla y vías siguen en SABER_FUTURO.
 */
export const SABERES_CARROS: Readonly<Record<string, string>> = {
  torno: "torno",
  rueda: "carro",
  allanar: "allanar",
  rueda_rayos: "rueda_rayos",
  carretilla: "carretilla",
  vias: "via",
};
export type SaberCarros = keyof typeof SABERES_CARROS;

/** Distancia (casillas del mismo nivel; cada nivel de diferencia cuenta 8) desde la que lo picado es "de cantera". */
export const CANTERA_DIST = 12;
/** Un montón junta lo picado a esta distancia (mismo nivel); tope de cargas por montón y de montones. */
export const MONTON_R = 6;
export const MONTON_MAX = 40;
export const MONTONES_MAX = 6;

/** Velocidad (% del paso de un enano) en camino y fuera de camino, por tipo. La vagoneta solo anda en su vía. */
export const VEL: Readonly<Record<Vehiculo, { camino: number; fuera: number }>> = {
  narria: { camino: 50, fuera: 50 },
  carro: { camino: 75, fuera: 37 },
  carro_ligero: { camino: 100, fuera: 50 },
  carretilla: { camino: 100, fuera: 100 },
  vagoneta: { camino: 100, fuera: 0 },
  carro_guerra: { camino: 100, fuera: 50 },
};
/** Con helada en la superficie, los carros de rueda van a este % (la narria no). */
export const NIEVE_PCT = 50;
/** Pasos por punto de rueda gastado (en camino); fuera del camino, la mitad (el doble de gasto); el ligero, un tercio. */
export const RUEDA_PASOS = 40;
/** Leña que cuesta hacer cada vehículo y arreglar una rueda. */
export const LENA: Readonly<Record<Vehiculo, number>> = { narria: 2, carro: 6, carro_ligero: 4, carretilla: 3, vagoneta: 5, carro_guerra: 6 };
export const ARREGLO_LENA = 2;
/** Ticks de trabajo: hacer un vehículo, engancharlo (o cargarlo o descargarlo), arreglar su rueda. */
export const HACER_TICKS = 400;
export const ENGANCHE_TICKS = 20;
export const ARREGLO_TICKS = 150;
/** Ticks de trabajo por casilla: allanar, tender tablones, hacer una rampa, tender vía. Piedra de la rampa. */
export const ALLANAR_TICKS = 60;
export const TABLONES_TICKS = 40;
export const RAMPA_TICKS = 200;
export const RAMPA_PIEDRA = 4;
export const VIA_TICKS = 80;
/** Largo máximo de un trazo y casillas de camino, rampas y vías en toda la colonia (costo). */
export const TRAZO_MAX = 40;
export const CAMINO_MAX = 2000;
export const VIAS_MAX = 4;
/** Una vía sirve desde este largo. La vagoneta espera carga en el extremo lejano hasta tantos ticks. */
export const VIA_MIN = 4;
export const VAGONETA_ESPERA = 300;
/** Carta de los atascos: esperas en un barrio (16 × 16) en un día para pedir el trazo; casillas que propone como mucho. */
export const ATASCO_UMBRAL = 40;
export const ATASCO_CASILLAS = 16;
/** Un carro que no pudo avanzar tantos ticks seguidos suelta el viaje (queda donde está). */
export const TRABADO_TICKS = 60;
/** Cruces de enanos frente a una vagoneta en un día para la carta "Cruce con mucho paso". */
export const CRUCE_AVISO = 10;
/** N1: lo que sube el frente de la cuadrilla por cada vehículo que trabajó en su barrio ese día, y el tope. */
export const N1_POR_VEHICULO = 10;
export const N1_TOPE = 30;
/** El torno: cocer una tanda de vasijas tarda este % con un torno junto a la fosa. */
export const TORNO_PCT = 50;
export const TORNO_R = 4;
/** El viaje sale con la carga entera; con la mitad si el montón espera desde hace dos días. */
export const MEDIA_CARGA_DIAS = 2;

export const NOMBRE_VEHICULO: Readonly<Record<Vehiculo, string>> = {
  narria: "narria",
  carro: "carro",
  carro_ligero: "carro de rayos",
  carretilla: "carretilla",
  vagoneta: "vagoneta",
  carro_guerra: "carro de guerra",
};

/** "el carro", "la carretilla"… */
export function elVehiculo(k: Vehiculo): string {
  return (k === "carretilla" || k === "vagoneta" || k === "narria" ? "la " : "el ") + NOMBRE_VEHICULO[k];
}
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const CARTA_JUGUETE = {
  titulo: "La rueda es un juguete",
  texto:
    "Saben hacer ruedas, pero no hay animal que tire ni camino donde rueden: los niños empujan carritos de barro y la piedra de cantera se queda donde se picó. Un bramador o un rumiapiedra criado y adulto tiraría del carro.",
  porque: (cargas: number) => `Hay ${cargas} cargas de piedra de cantera esperando y ningún animal de carga criado que esté libre.`,
  sirve: "no hay animal que tire",
  source: "carros:juguete",
};

export const CARTA_ATASCO = {
  titulo: (lugar: string) => `Los carros se traban ${lugar}`,
  texto: (quien: string, veces: number, n: number) =>
    `${quien} dice que los carros esperaron ${veces} veces hoy en ese tramo: van a la mitad por suelo sin allanar. ¿Allanar las ${n} ${n === 1 ? "casilla" : "casillas"} donde más esperaron? «Ver dónde» lleva al tramo; al allanar, el trazo queda marcado.`,
  opciones: (n: number) => [`🛤 Allanar ${n} ${n === 1 ? "casilla" : "casillas"}`, "Ahora no"],
  porque: (veces: number) => `Contaron ${veces} esperas de carros en ese barrio en un día (el umbral es ${ATASCO_UMBRAL}).`,
  source: "carros:atasco",
};

export const CARTA_CUNA = {
  titulo: "El carro bajó solo",
  texto: (quien: string, cargas: number) =>
    `El carro quedó parado en la rampa sin nadie que lo sujetara y rodó hasta abajo${cargas > 0 ? `: ${cargas} ${cargas === 1 ? "carga quedó desparramada" : "cargas quedaron desparramadas"} al pie` : ""}. ${quien} dice que desde ahora le ponen una cuña.`,
  porque: "Quedó en la rampa sin cuña cuando el carretero lo soltó.",
  source: "carros:sin_cuna",
};

export const CARTA_CRUCE = {
  titulo: "Cruce con mucho paso",
  texto: (veces: number) =>
    `La vagoneta tuvo que frenar ${veces} veces hoy porque alguien cruzaba la vía. Un paso más lejos de donde se cruza, o un camino que no pise la vía, evitaría el susto.`,
  porque: (veces: number) => `${veces} cruces delante de la vagoneta en un día.`,
  source: "carros:cruce",
};

export const DICHO = {
  noSabe: (que: string) => `Nadie sabe ${que}.`,
  trazoMal: (por: string) => `No se puede trazar ahí: ${por}.`,
  trazado: (que: string, n: number, corte: string) => `${que} trazado: ${n} ${n === 1 ? "casilla" : "casillas"}${corte ? ` (se cortó: ${corte})` : ""}.`,
  sinCamino: (k: Vehiculo) => `${mayus(elVehiculo(k))} no tiene por dónde llegar al montón: hace falta una rampa o un camino sin escaleras.`,
  ruedaRota: (k: Vehiculo) => `Se rompió la rueda ${k === "carro" || k === "carro_ligero" || k === "carro_guerra" ? "del " + NOMBRE_VEHICULO[k] : "de " + elVehiculo(k)}: queda parada hasta que alguien la arregle.`,
  ruedaSinPortador: (k: Vehiculo) => `${mayus(elVehiculo(k))} quedó con la rueda rota junto al camino: nadie recuerda cómo arreglar una rueda.`,
};

export const MOMENTO = {
  primerCarro: { id: "carros:primer_carro", name: "Tronco que camina", text: (n: string) => `${n} saca el primer carro de la colonia` },
  primerCamino: { id: "carros:primer_camino", name: "Piso de carro", text: (c: string) => `El primer carro rueda por el Camino de ${c}` },
  primerRayos: { id: "carros:primer_rayos", name: "Rueda de rayos", text: (n: string) => `${n} saca el primer carro de rayos` },
  primeraCarretilla: { id: "carros:primera_carretilla", name: "Rueda sola", text: (n: string) => `${n} saca la primera carretilla de piedra de la mina` },
  primeraVagoneta: { id: "carros:primera_vagoneta", name: "Perros de tablón", text: () => "La primera vagoneta sale de la mina ladrando" },
  primerTorno: { id: "carros:primer_torno", name: "Disco que gira", text: (n: string) => `${n} hace girar el primer torno` },
};

export const CRONICA = {
  primerCarro: (n: string, cargas: number) => `${n} trajo ${cargas} cargas de piedra en el primer carro: el año en que la piedra empezó a rodar.`,
  primerCamino: (c: string) => `Se terminó el primer tramo de camino allanado y lo llamaron el Camino de ${c}.`,
  sinCuna: (cargas: number) => `Un carro sin cuña bajó solo por la rampa${cargas ? ` y desparramó ${cargas} cargas` : ""}; desde entonces los carros llevan cuña.`,
  primeraVagoneta: () => "La mina empezó a ladrar: la primera vagoneta corrió por su vía.",
  primerTorno: (n: string) => `${n} hizo girar el primer torno: el año en que el barro empezó a girar.`,
};

export const TARJETA = {
  torno: { titulo: "Torno", texto: (cerca: boolean) => (cerca ? "Junto a la fosa: cocer una tanda de vasijas tarda la mitad." : "Sin fosa cerca: queda quieto con barro seco encima.") },
  ruedaRota: { titulo: "Rueda rajada", texto: "Una rueda maciza que se rajó en el camino. Quien la mira piensa en una rueda más liviana, con rayos." },
};

/** Etiquetas de los trabajos (ficha del enano). */
export const TRABAJO = {
  allanar: (w: boolean) => (w ? "Allanando el camino" : "Va a allanar el camino"),
  tablones: (w: boolean) => (w ? "Tendiendo tablones" : "Va a tender tablones"),
  rampa: (w: boolean) => (w ? "Haciendo una rampa de carro" : "Va a hacer una rampa"),
  via: (w: boolean) => (w ? "Tendiendo la vía" : "Va a tender la vía"),
  carro: (w: boolean) => (w ? "Enganchando el carro" : "Va a buscar el carro"),
  hacer: (w: boolean) => (w ? "Haciendo un carro" : "Va a hacer un carro"),
  arreglar: (w: boolean) => (w ? "Arreglando una rueda" : "Va a arreglar una rueda"),
};

/** "en el camino a la cantera del nivel 3", "cerca de la despensa"… */
export function lugarAtasco(z: number, cerca: boolean): string {
  if (cerca) return "cerca de la despensa";
  return z === 0 ? "en el camino a la cantera de arriba" : `en el camino a la cantera del nivel −${z}`;
}
