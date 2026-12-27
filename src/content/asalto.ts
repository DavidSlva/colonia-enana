/**
 * La guerra, parte 5 ("Batalla en su tierra") y Ciudades vecinas, parte 5 ("La sala honda y la batalla"), 2026-12-27:
 * números y textos del asalto a la ciudad de un clan (`src/core/batalla/afuera.ts`). Los [M] son puntos de partida para
 * ajustar midiendo (`scripts/medir-asalto.ts`). El golpe, la herida y el ánimo NO están aquí: son los del motor
 * (`src/content/batalla.ts`) y de la fórmula de siempre.
 */
export const ASALTO = {
  /** Lo más que pelean de ellos a la vez (contrato: hasta 24 nuestros y 40 de ellos). */
  ellosMax: 40,
  /** Aguante de su muralla y su puerta para el motor: los "golpes de ariete" del contrato por este número. [M] */
  hpPorGolpe: 1,
  /** Nuestro campamento: tantas casillas afuera de lo construido (en el cinturón abierto). [M] */
  campAfuera: 6,
  /** Sostener el corazón (a esta distancia de la plaza, sin ninguno de ellos en pie a `corazonLibre`) tantos ticks gana. */
  corazonDist: 2,
  corazonLibre: 6,
  corazonTicks: 100,
  /** Una escuadra nuestra sin nadie de ellos a esta distancia va a sostener la plaza. [M] */
  buscaDist: 18,
  /** Tope del asalto (ticks; 18 horas) desde que llegan o, con muralla, desde que cae lo primero; y calma sin golpes ni muros golpeados. [M] */
  topeTicks: 900,
  calmaTicks: 200,
  /** Sin contacto todavía (caminando o rompiendo la puerta), lo más que dura antes de volverse. [M] */
  sinContactoTicks: 600,
  /** Ticks que espera la carta de la llegada antes de que sigan solos (la batalla ya corre: solo se deja de preguntar). */
  cartaTicks: 600,
  /** De los que pelean de ellos, cuántos esperan abajo, en su sala honda (%), para subir si llegamos a la plaza. [M] */
  hondaPct: 25,
} as const;

export const ASALTO_TX = {
  llegaronTitulo: (ciudad: string) => `Llegaron a ${ciudad}`,
  llegaron: (n: number, ciudad: string, cerradas: number, brechas: number) =>
    `Los ${n} que marcharon acampan frente a ${ciudad}.${cerradas ? ` ${cerradas === 1 ? "Su puerta está trancada" : `Sus ${cerradas} puertas están trancadas`}.` : ""}${brechas ? ` Queda ${brechas === 1 ? "una brecha abierta" : `${brechas} brechas abiertas`} de otra guerra.` : ""} Los cabos ya tienen su plan.`,
  llegaronCausa: "Una marcha con guerra declarada llegó a su ciudad: la batalla corre igual, la mires o no.",
  opciones: ["Ver la batalla", "Que sigan solos"] as readonly string[],
  /** La línea del registro al empezar y al terminar. */
  empieza: (ciudad: string) => `Empieza el asalto a ${ciudad}.`,
  rompen: (que: string) => `Los nuestros rompieron ${que}.`,
  puerta: "su puerta",
  muro: "un trozo de su muralla",
  plaza: (ciudad: string) => `Los nuestros llegaron a la plaza de ${ciudad}.`,
  suben: "Los que esperaban en su sala honda suben a la plaza.",
  tomada: (ciudad: string) => `Sostuvimos la plaza de ${ciudad}: se rinden. A los rendidos no se los toca.`,
  rinden: (ciudad: string) => `Los de ${ciudad} ya no pelean: se rinden. A los rendidos no se los toca.`,
  vuelven: (ciudad: string) => `Los nuestros se retiran de ${ciudad}.`,
  parejo: (ciudad: string) => `Ni ellos ni nosotros: los nuestros dejan ${ciudad} sin tomar la plaza.`,
  causas: {
    puerta: "Rompimos su puerta",
    muro: "Rompimos su muralla",
    brecha: "Entramos por la brecha de otra guerra",
    plaza: "Sostuvimos su plaza",
    honda: "Su gente esperó en la sala honda",
  },
  /** La barra mirando la batalla (en vez de los días de la visita). */
  barra: (ciudad: string, era: string, nuestros: number, ellos: number) => `Batalla en ${ciudad} (${era}) · ${nuestros} de los nuestros en pie, ${ellos} de ellos`,
  /** El toque en el mapa de la batalla. */
  refugio: (n: number) => (n ? `En el refugio de la sala honda esperan ${n} que no pelean.` : "El refugio de la sala honda está vacío."),
  nuestro: (nombre: string) => `${nombre}, de los nuestros.`,
  deEllos: (ciudad: string) => `Uno de ${ciudad}.`,
  /** Ciudades tomadas desde el Vapor: se entran a mirar como las demás, con la guarnición allá. */
  tomadaMirar: "Nuestra guarnición está allá: se puede entrar a mirar.",
} as const;
