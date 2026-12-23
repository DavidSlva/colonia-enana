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

/**
 * Cabos de la fase 8 (2026-12-23): la despensa fresca y seca, el montón de leña seco y a cubierto, las tumbas apartadas
 * y la hoguera que quedó en mal sitio. Cada cláusula dice una condición con efecto (cimiento 16): la despensa húmeda o
 * pegada al fuego conserva la mitad, la leña mojada se pudre, quien duerme o come junto a las tumbas lo siente y el agua
 * se lleva lo que toca.
 */
export const SITIO2 = {
  // Despensa (los estantes).
  despensaHumeda: "Junto al agua: lo guardado se humedece y los estantes conservan la mitad",
  despensaCalor: "Pegada al fuego: el calor echa a perder lo guardado y los estantes conservan la mitad",
  despensaSeca: "Seca: el agua queda lejos",
  despensaFresca: (n: number) => `Fresca y cerca de la cocina: a ${n} pasos del fuego, sin su calor`,
  despensaLejos: (n: number) => `Fresca: el fuego queda a ${n} pasos`,
  // Leña.
  lenaAgua: "Junto al agua: la leña se moja y se pudre",
  lenaLluvia: "Al descubierto donde llueve mucho: la leña se moja y se pudre",
  lenaSeca: "Seca: el agua queda lejos",
  lenaBajo: "A cubierto: bajo la roca",
  lenaAbrigo: "A cubierto: contra la roca",
  lenaPocaLluvia: "Aquí llueve poco: no hace falta techo",
  lenaCerca: (n: number) => (n <= 1 ? "Al lado de la hoguera" : `A ${n} pasos de la hoguera`),
  lenaPudre: (n: number) => `La leña mojada se pudre: se perdió ${n === 1 ? "1 de combustible" : `${n} de combustible`}.`,
  // Tumbas.
  tumbaCamas: (n: number) => (n === 1 ? "Una cama a 4 pasos: quien duerme ahí lo siente" : `${n} camas a 4 pasos: quienes duermen ahí lo sienten`),
  tumbaFuego: "Junto al fuego donde comen: quien come ahí lo siente",
  tumbaAgua: "Junto al agua: una crecida se llevaría la tumba",
  tumbaApartada: "Apartada: lejos de las camas y del fuego",
  tumbaSeca: "Sin agua cerca",
  tumbaSuyos: "Junto a los suyos",
  /** Barra: lo llevan a enterrar lejos. */
  lleva: (quien: string, muerto: string) => `${quien} lleva a ${muerto} a enterrar lejos de las camas y del fuego.`,
  /** Ficha del colono mientras lo lleva. */
  llevaLabel: "Llevando al difunto a las tumbas",
  /** Lo que se lee en la tarjeta del objeto: lo que cumple o lo que le falta. */
  tarjetaBien: (buenas: string[]) => `Sitio: ${buenas.join(" · ").toLowerCase()}.`,
  tarjetaFalta: (mala: string) => `Le falta: ${mala.charAt(0).toLowerCase()}${mala.slice(1)}.`,
} as const;

/** La carta de "después": una hoguera hecha que quedó en mal sitio (cimiento 13: propuesta, nunca sola). */
export const HOGUERA_MOVER = {
  titulo: "La hoguera quedó en mal sitio",
  texto: (por: string, nivel: string) =>
    `La hoguera de ${nivel} ya no está bien: ${por.charAt(0).toLowerCase()}${por.slice(1)}. Proponen llevar sus piedras y el fuego a otro sitio del mismo nivel. "Ver dónde" muestra el sitio nuevo.`,
  causa: (por: string, dias: number) => `${por} (lleva ${dias} días así).`,
  opciones: ["Aceptar", "No"] as readonly string[],
  humo: "El humo se queda en el cuarto: no hay por dónde sacarlo y no se puede abrir una chimenea",
  agua: "El agua llegó junto a la hoguera: si sube, la apaga",
  movida: "Llevaron la hoguera a un sitio mejor: las piedras y el fuego siguen.",
  dejada: "La hoguera se queda donde está. No lo vuelven a pedir en un año.",
  cronica: (nivel: string) => `La hoguera de ${nivel} se mudó a un sitio mejor.`,
} as const;
