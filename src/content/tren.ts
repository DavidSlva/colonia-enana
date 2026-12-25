/**
 * Fase 11, tramo 11e: tren, túneles de vapor y telégrafo (src/core/tren/). Números y textos.
 * Ficha V13 ("Camino que humea") y R7 ("Palabra que corre por el hilo") de docs/diseno.md, "Fase 11: tramos paralelos y
 * sus contratos"; decisión "Fase 11, tramo 11e" en docs/decisiones.md. La dificultad (`trenAtrasoPct`) está en
 * src/content/industria.ts. Textos propios.
 */

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// ------------------------------------------------------------------ números

export const TREN = {
  /** El túnel de vapor: piedra y mena (los rieles) fijas y por cada día de camino de hoy, y días de obra por día. */
  piedra: 80,
  piedraDia: 15,
  mena: 10,
  menaDia: 2,
  obraDia: 6,
  /** Una ciudad a menos de estos días de camino no pide túnel (ya está cerca). */
  diasMin: 2,
  /** Un "Ahora no" espera un año para volver a proponerse. */
  esperaAnios: 1,
  /** El hilo del telégrafo se tiende solo a lo largo de cada túnel hecho: mena y días. */
  hiloMena: 5,
  hiloDias: 10,
  /** Rumores del exterior que trae el hilo: hechos a esta distancia (celdas) de una ciudad unida. */
  rumorRadio: 3,
  /** Solo hechos de hace menos de esto (días). */
  rumorDias: 30,
  /** Precio de la comida: 100 con esta comida por cabeza; entre `precioMin` y `precioMax`. */
  precioParejo: 17,
  precioMin: 25,
  precioMax: 400,
} as const;

// ------------------------------------------------------------------ textos

export const TREN_TXT = {
  tunelTitulo: (c: string) => `Un túnel de vapor a ${c}`,
  tunel: (c: string, hoy: number, luego: number, piedra: number, mena: number, obra: number) =>
    `Con vía y tren, ${c} quedaría a ${plural(luego, "día", "días")} en vez de ${hoy}. Cuesta ${piedra} de piedra, ${mena} de mena para los rieles y ${plural(obra, "día", "días")} de obra.`,
  tunelPorque: "El vapor mueve un tren por un túnel largo: viajes, envíos, caravanas y apego van a un cuarto de los días.",
  tunelOps: ["Cavarlo", "Ahora no"] as const,
  tunelObra: (c: string, d: number) => `Túnel de vapor a ${c}: faltan ${plural(d, "día", "días")}`,
  tunelHecho: (d: number) => `En tren: ${plural(d, "día", "días")}`,
  hiloObra: (d: number) => `el hilo, en ${plural(d, "día", "días")}`,
  hiloHecho: "telégrafo",
  cronicaTunel: (a: string, b: string, d: number) => `Se abrió el túnel de vapor entre ${a} y ${b}: el tren llega en ${plural(d, "día", "días")}.`,
  primerTrenTitulo: "El primer tren",
  primerTren: (b: string, d: number) => `El tren llegó a ${b} en ${plural(d, "día", "días")}, echando humo por la boca del túnel.`,
  primerTrenPorque: (antes: number, d: number) => `Antes eran ${plural(antes, "día", "días")} de marcha; el tren va solo entre las dos estaciones (un cuarto de los días).`,
  cronicaHilo: (a: string, b: string) => `Se tendió el hilo del telégrafo entre ${a} y ${b}.`,
  // El telégrafo
  porqueHilo: (c: string) => `Llegó por el hilo del telégrafo desde ${c}: el mismo día, sin mensajero.`,
  cronicaPrimeraPalabra: (noticia: string) => `Llegó la primera palabra por el hilo: decía «${noticia}».`,
  rumor: (c: string, que: string, causa: string) => `Por el hilo desde ${c}: ${que}, por ${causa}.`,
  // El tren que se atrasa
  causaEscarcha: "escarcha en la cuesta del túnel",
  causaHueste: "una hueste cerca de la vía",
  atraso: (a: string, b: string, causa: string) => `El tren entre ${a} y ${b} llega un día tarde: ${causa}.`,
  // El apego
  cTelegrafo: "El telégrafo: la palabra llega el mismo día",
  // Los precios
  precioCiudad: (c: string, ph: number, p: number) => `En ${c} hay ${plural(ph, "ración", "raciones")} por cabeza: la comida vale ${p}.`,
  precioDia: (cs: string, p: number) => `El telégrafo une ${cs}: los mercaderes saben el precio de todas el mismo día y queda en la media, ${p}.`,
  filaPrecio: (p: number) => `comida a ${p}`,
  // El tope
  topeTren: " Ni el tren ni el telégrafo cambian eso: el pueblo tiene que poder contarse ciudad por ciudad, y doce ya es todo lo que se puede llevar.",
} as const;
