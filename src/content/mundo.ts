/**
 * Mundo generado (fase 4): gramáticas de nombres propios y textos de la evaluación de un lugar. Texto propio.
 *
 * El motor está en src/core/world. Aquí solo hay datos:
 *  - Raíces inventadas (sílabas) para nombres de lugares, ríos y montañas.
 *  - Tipos de región por bioma, con género y número para concordar los adjetivos.
 *  - Partes de los apellidos de clan (una sola palabra: "Peñahonda"), que heredan los migrantes.
 *  - Frases de "Ventajas / Riesgos" para elegir lugar en el celular.
 * Decisión y razones: docs/decisiones.md, "Fase 4: el mundo".
 */

/** Sílabas de las raíces de lugar: suenan a lengua vieja de la roca, distintas de las de los espíritus. */
export const RAIZ = {
  inicio: ["Br", "Gr", "Dur", "Kar", "Tor", "Vel", "Mor", "Hal", "Or", "Ust", "Bal", "Ner", "Zar", "Thur", "Ask", "Gal", "Rud", "Sk", "Ulm", "Fen"],
  medio: ["a", "e", "i", "o", "u", "ae", "au", "ei"],
  final: ["dor", "mar", "gund", "rak", "vel", "nir", "thal", "berk", "dun", "gar", "ost", "rim", "lok", "zan", "hem", "", ""],
} as const;

/** Género y número de un sustantivo, para concordar el adjetivo. */
export type Genero = "m" | "f" | "mp" | "fp";

export interface Sustantivo {
  n: string;
  g: Genero;
}

/** Adjetivos: forma masculina y femenina en singular (el plural se arma solo). */
export const ADJETIVOS: readonly (readonly [string, string])[] = [
  ["Callado", "Callada"],
  ["Viejo", "Vieja"],
  ["Hondo", "Honda"],
  ["Gris", "Gris"],
  ["Quieto", "Quieta"],
  ["Ventoso", "Ventosa"],
  ["Roto", "Rota"],
  ["Largo", "Larga"],
  ["Hambriento", "Hambrienta"],
  ["Dormido", "Dormida"],
  ["Pardo", "Parda"],
  ["Olvidado", "Olvidada"],
  ["Manso", "Mansa"],
  ["Bravo", "Brava"],
  ["Lejano", "Lejana"],
  ["Ciego", "Ciega"],
];

/** Tipos de región por bioma (índice = id de Biome). */
export const TIPO_REGION: readonly (readonly Sustantivo[])[] = [
  /* Bosque */ [{ n: "Bosque", g: "m" }, { n: "Fronda", g: "f" }, { n: "Arboleda", g: "f" }, { n: "Robledales", g: "mp" }],
  /* Pradera */ [{ n: "Llanos", g: "mp" }, { n: "Pradera", g: "f" }, { n: "Pastizales", g: "mp" }, { n: "Vega", g: "f" }],
  /* Tundra */ [{ n: "Tundra", g: "f" }, { n: "Escarchales", g: "mp" }, { n: "Páramo", g: "m" }, { n: "Tierras Blancas", g: "fp" }],
  /* Desierto */ [{ n: "Desierto", g: "m" }, { n: "Arenales", g: "mp" }, { n: "Yermo", g: "m" }, { n: "Dunas", g: "fp" }],
  /* Pantano */ [{ n: "Pantano", g: "m" }, { n: "Ciénaga", g: "f" }, { n: "Marismas", g: "fp" }, { n: "Fangales", g: "mp" }],
  /* Montaña */ [{ n: "Montes", g: "mp" }, { n: "Sierra", g: "f" }, { n: "Picos", g: "mp" }, { n: "Cumbres", g: "fp" }, { n: "Peñas", g: "fp" }],
  /* Selva */ [{ n: "Selva", g: "f" }, { n: "Espesura", g: "f" }, { n: "Junglas", g: "fp" }, { n: "Bosque Húmedo", g: "m" }],
];

/** "de {cosa}": cosas que se nombran con artículo, por bioma (índice = id de Biome). */
export const COSAS: readonly (readonly string[])[] = [
  /* Bosque */ ["los Ciervos Grises", "las Hojas Quietas", "los Búhos", "la Niebla Baja", "las Raíces Viejas"],
  /* Pradera */ ["los Vientos", "las Cien Colinas", "los Caballos Salvajes", "la Hierba Alta", "las Piedras Paradas"],
  /* Tundra */ ["los Lobos Blancos", "la Larga Noche", "las Escarchas", "el Hielo Viejo", "los Huesos"],
  /* Desierto */ ["la Sed", "los Escorpiones", "las Piedras Rojas", "el Sol Quieto", "los Pozos Secos"],
  /* Pantano */ ["las Ranas Ciegas", "la Bruma", "los Juncos", "las Aguas Negras", "los Mosquitos"],
  /* Montaña */ ["las Vetas", "el Trueno", "los Halcones", "la Roca Dormida", "las Nieves", "los Gigantes"],
  /* Selva */ ["las Lianas", "los Monos Gritones", "la Lluvia Eterna", "las Flores Grandes", "los Jaguares"],
];

/** Ríos, lagos y mares. */
export const TIPO_RIO: readonly Sustantivo[] = [{ n: "Río", g: "m" }, { n: "Arroyo", g: "m" }];
export const TIPO_LAGO: readonly Sustantivo[] = [{ n: "Lago", g: "m" }, { n: "Laguna", g: "f" }];
export const TIPO_MAR: readonly Sustantivo[] = [{ n: "Mar", g: "m" }, { n: "Golfo", g: "m" }];
export const COSAS_AGUA: readonly string[] = ["las Truchas", "los Sauces", "las Piedras Lisas", "la Corriente Fría", "los Ahogados", "las Garzas", "la Espuma"];

/** Apellidos de clan: una palabra ("Peña" + "honda" = "Peñahonda"). Los heredan los migrantes. */
export const CLAN_PRIMERA: readonly string[] = [
  "Peña", "Roca", "Hierro", "Cobre", "Grieta", "Ceniza", "Pizarra", "Laja", "Greda", "Turba",
  "Yunque", "Musgo", "Sima", "Cantera", "Escoria", "Hulla", "Arcilla", "Bruma", "Ocre", "Fragua",
];
export const CLAN_SEGUNDA: readonly string[] = [
  "honda", "fría", "negra", "alta", "dura", "viva", "clara", "vieja", "larga", "gris",
  "roja", "seca", "mansa", "brava", "fuerte", "lisa", "parda", "sorda",
];

/** Etiquetas de bioma y geología para la pantalla (índice = id). */
export const BIOMA_LABEL: readonly string[] = ["Bosque", "Pradera", "Tundra", "Desierto", "Pantano", "Montaña", "Selva"];
export const GEOLOGIA_LABEL: readonly string[] = ["Roca sedimentaria", "Roca ígnea", "Roca metamórfica", "Caliza"];
/** Qué significa la geología para el que excava (una frase). */
export const GEOLOGIA_TEXTO: readonly string[] = [
  "capas blandas y mucha tierra arriba; poco mineral",
  "roca dura con vetas de metal",
  "roca mezclada, con vetas y gemas",
  "roca blanda llena de cuevas y agua escondida",
];

/** Aspectos que mide la evaluación de un lugar (en este orden). */
export type Aspecto = "comida" | "piedra" | "mineral" | "agua" | "frio" | "peligro";
export const ASPECTOS: readonly Aspecto[] = ["comida", "piedra", "mineral", "agua", "frio", "peligro"];
export const ASPECTO_ICONO: Readonly<Record<Aspecto, string>> = { comida: "🍄", piedra: "🪨", mineral: "⛏️", agua: "💧", frio: "❄️", peligro: "⚔️" };
export const ASPECTO_LABEL: Readonly<Record<Aspecto, string>> = { comida: "Comida", piedra: "Piedra", mineral: "Mineral", agua: "Agua", frio: "Frío", peligro: "Peligro" };

/**
 * Frase por aspecto y nivel (0 = nada / poco … 3 = mucho). En comida, piedra, mineral y agua, más es mejor;
 * en frío y peligro, más es peor.
 */
export const ASPECTO_TEXTO: Readonly<Record<Aspecto, readonly [string, string, string, string]>> = {
  comida: ["Casi nada crece ni corre por aquí", "Poca caza y poca recolección", "Caza y hongos suficientes", "Tierra generosa: caza y recolección abundantes"],
  piedra: ["Mucha tierra y poca roca a mano", "Roca debajo de la tierra", "Roca firme cerca de la superficie", "Montaña entera para tallar"],
  mineral: ["Casi sin vetas", "Alguna veta suelta", "Vetas a la vista", "Roca rica en vetas"],
  agua: [
    "Tierra seca: un huerto sin agua cerca da la cuarta parte (la barba de roca, tres cuartos)",
    "Llueve poco: un huerto sin agua cerca da la mitad",
    "Roca húmeda: los huertos rinden enteros",
    "Río o lago a la mano: los huertos rinden enteros",
  ],
  frio: ["Sin invierno: la ladera da todo el año", "Invierno suave: la ladera sigue dando algo", "Invierno helado: hace falta acopio", "Frío largo: otoño e invierno helados, también la roca de arriba"],
  peligro: ["Tierra tranquila: casi sin fieras", "Alguna fiera, sobre todo en invierno", "Fieras que rondan todo el año", "Tierra salvaje: muchas fieras todo el año"],
};

/** Fase 6b-3: el viento del lugar (0..3, `windLevel`) en la tarjeta de elegir lugar, con su ícono. */
export const VIENTO_ICONO = "🌬";
export const VIENTO_NOMBRE: readonly string[] = ["calma", "brisa", "ventoso", "vendaval"];
export const VIENTO_TEXTO: readonly string[] = [
  "el humo de abajo sale despacio; harán falta más chimeneas",
  "las chimeneas tiran bien",
  "las chimeneas tiran fuerte",
  "el humo sale enseguida, y el frío entra",
];

/** La comida guardada se echa a perder rápido (calor y humedad: se suma a Riesgos) o se conserva (helada: Ventajas). */
export const TEXTO_PUDRE = (pct: string) => `Calor y humedad: lo guardado se pudre (${pct} por día)`;
/** Verano seco (REV4-03): va primero entre los riesgos, con lo que se pudre. */
export const TEXTO_SEQUIA = "Sequía en verano: la ladera no da nada y los huertos de arriba, la mitad";
export const TEXTO_CONSERVA = "La helada conserva la comida guardada";
export const TEXTO_CAVERNAS = (n: number) => (n === 1 ? "Una caverna abierta en lo hondo" : `${n} estratos de cavernas en lo hondo`);
export const TEXTO_CLAN_AMIGO = (clan: string, region: string) => `El clan ${clan} vive cerca, en ${region}: llegarán visitas y migrantes`;
export const TEXTO_CLAN_BELICOSO = (clan: string) => `El clan ${clan}, belicoso, vive cerca: trato difícil`;
export const TEXTO_SOLO = "Ningún clan cerca: no llegarán visitas";

/** Etiquetas de los lugares sugeridos (tres opciones a la vez, como en la pantalla del teléfono). */
export const SUGERENCIA_LABEL = { tranquilo: "Lugar tranquilo", rico: "Riqueza en la roca", duro: "Desafío" } as const;

/** Relación de un clan con la colonia (−100..100), en palabras. */
export function relacionLabel(r: number): string {
  if (r >= 50) return "Amigos";
  if (r >= 15) return "Cordial";
  if (r > -15) return "Indiferente";
  if (r > -50) return "Recelosa";
  return "Hostil";
}

// --- Visitantes ---

const dias = (n: number) => (n === 1 ? "1 día" : `${n} días`);

export const VISITA_COMERCIO = {
  titulo: (clan: string) => `Comerciantes del clan ${clan}`,
  texto: (n: number, clan: string, region: string, dias: number, dan: string, piden: string) =>
    `${n} comerciantes del clan ${clan}, de ${region}, acampan en la ladera por ${dias} días. Traen ${dan} y piden ${piden} a cambio.`,
  opciones: (dan: string, piden: string) => ["Que descansen y sigan", `Cambiar ${piden} por ${dan}`],
  causa: (clan: string, dist: number, rel: string) => `El clan ${clan} vive a ${dias(dist)} de camino y su trato con la colonia es: ${rel.toLowerCase()}.`,
  hecho: (dan: string, piden: string) => `Trato hecho: ${piden} por ${dan}.`,
  sinPaga: (piden: string) => `No alcanzó para pagar ${piden}: los comerciantes se van sin cambiar nada.`,
};

export const VISITA_VIAJERO = {
  titulo: (clan: string) => `Viajeros del clan ${clan}`,
  texto: (n: number, clan: string, region: string, dias: number) =>
    `${n === 1 ? "Un viajero" : `${n} viajeros`} del clan ${clan}, de ${region}, ${n === 1 ? "pide" : "piden"} refugio por ${dias} días. Traen noticias del mundo.`,
  opciones: (comida: number) => ["Un lugar junto al fuego", `Darles de comer (−${comida} 🍄)`],
  causa: (clan: string, dist: number) => `El clan ${clan} vive a ${dias(dist)} de camino; sus viajeros pasan por la montaña.`,
};

/** Noticias que traen los viajeros (de otro clan del mundo). */
export const NOTICIAS = {
  crece: (clan: string, region: string) => `Cuentan que el clan ${clan}, en ${region}, crece y ya no le alcanza la tierra.`,
  mengua: (clan: string, region: string) => `Cuentan que el clan ${clan}, en ${region}, pasa hambre y cada año son menos.`,
  belicoso: (clan: string) => `Cuentan que el clan ${clan} afila hachas y mira a sus vecinos con malos ojos.`,
  espiritu: (clan: string, espiritu: string, epiteto: string) => `Cuentan que el clan ${clan} venera a ${espiritu}, ${epiteto}.`,
};

export const VISITA_SE_VAN = (clan: string, comerciantes: boolean) =>
  comerciantes ? `Los comerciantes del clan ${clan} levantan el campamento y se van.` : `Los viajeros del clan ${clan} siguen su camino.`;
export const CLAN_DISPERSO = (clan: string) => `Llega la noticia: el clan ${clan} se dispersó.`;
export const MIGRANTE_DE = (nombre: string, clan: string) => `${nombre}, del clan ${clan}, se une a la colonia.`;
