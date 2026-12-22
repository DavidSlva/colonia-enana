/**
 * Textos del sitio ideal (Ficha 14 de "Construcción" en docs/diseno.md; decisión "El sitio ideal", 2026-12-22). Cada
 * causa es una cláusula corta y verdadera que va en el "¿Por qué aquí?" de la tarjeta y en el "¿Por qué?" de la carta.
 * Límite de causa: 120 letras (LIMITES.causa).
 */

/** Cláusulas del evaluador (`systems/sitio.ts`). */
export const SITIO = {
  humoAire: "Al aire libre: el humo se va",
  humoGaleria: "El humo se reparte por la galería",
  humoSale: (por: string) => `El humo sale por ${por}`,
  porEscalera: "la escalera",
  porEscaleras: "las escaleras",
  porChimenea: "la chimenea",
  humoSalida: "Abrirán una salida de humo en el techo",
  humoQueda: "El humo se quedaría en el cuarto: no hay por dónde sacarlo",
  chispas: (que: string) => `Las chispas quemarían ${que} de al lado`,
  queBancal: "el bancal",
  queHongos: "los hongos",
  aSalvo: (n: number) => `Lejos de las chispas: lo sembrado queda a ${n} pasos`,
  dormitorio: "Dentro del dormitorio de una familia: dejaría de ser suyo",
  pegadaCama: "Pegada a un jergón",
  camasLuz: (n: number) => (n <= 1 ? "Las camas quedan al lado, en la luz" : `Las camas quedan a ${n} pasos, en la luz`),
  camasLejos: (n: number) => `Las camas quedarían a ${n} pasos, fuera de la luz`,
  abrigo: "Al abrigo de la roca",
  plano: "Según el plano de la colonia",
  fueraPlano: "Fuera de lo que pide el plano de la colonia",
  camaHumo: "En un cuarto que ya junta humo",
  tinaCamas: (n: number) => (n === 1 ? "El olor llegaría a una cama" : `El olor llegaría a ${n} camas`),
  tinaLejos: "Lejos de las camas: el olor no llega",
  /** Lo que bloquea (no puntúa): por qué no. */
  no: {
    suelo: "Tiene que ser suelo libre",
    jugador: "Ahí marcaste otra cosa",
    ocupado: "Ya hay algo ahí",
    paso: "Es paso y estorbaría",
    agua: "Está junto al agua",
  },
  /** Para la carta de la hoguera pedida. */
  aqui: (causas: string[]) => `Aquí: ${causas.join(" · ").toLowerCase()}`,
  sinBuen: (mala: string) => `No hay buen sitio: ${mala.charAt(0).toLowerCase()}${mala.slice(1)}; cava una salida o elige otro`,
} as const;

/** La carta de "después": la tina quedó junto a las camas. */
export const TINA_MOVER = {
  titulo: "La tina quedó junto a las camas",
  texto: (n: number, quien: string) =>
    `El olor de la tina de curtir llega a ${n === 1 ? "una cama" : `${n} camas`}${quien ? ` (la de ${quien})` : ""}. Proponen llevarla a un sitio sin camas cerca. "Ver dónde" muestra el sitio nuevo.`,
  causa: (n: number) => `${n === 1 ? "Una cama quedó" : `${n} camas quedaron`} a 4 casillas o menos de la tina: quien duerme ahí huele el curtido.`,
  opciones: ["Mover", "Dejarla"] as readonly string[],
  movida: "Llevaron la tina de curtir lejos de las camas.",
  dejada: "La tina se queda donde está. No lo vuelven a pedir en un año.",
} as const;

/** Por qué abrieron la chimenea junto con la hoguera (la tarjeta de la chimenea: "La cavaron solos: …"). */
export const SALIDA_HOGUERA = "la hoguera nueva necesitaba por dónde sacar el humo.";
