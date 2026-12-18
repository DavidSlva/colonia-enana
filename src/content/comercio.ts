/**
 * Fase 7c, tramo 0, "Tratos": los textos y las tablas del comercio (cimiento 22; "Comercio: lo que se da, se cambia y
 * se vende" en docs/diseno.md). Texto propio. El motor está en src/core/comercio.
 *
 * Toda frase dice solo lo que la simulación hizo o calculó de verdad: cada cláusula de "¿Por qué este precio?" sale de
 * un dato del estado (la tierra del clan, su cultura, lo que ya les vendimos, los días de camino, la voz del trato) y
 * las pruebas la vuelven a calcular (comercio.test.ts, "ningún ¿Por qué? miente").
 */

/** Categorías comerciales del tramo 0 (lo que hay hoy en el almacén). El orden se guarda: agregar al final. */
export const enum Cat {
  Comida = 0,
  Piedra = 1,
  Mena = 2,
  Cuero = 3,
  Hueso = 4,
  Combustible = 5,
  Herramienta = 6,
}
export const NUM_CATS = 7;

export interface CatDef {
  id: Cat;
  /** "comida", "piedra"… (para "10 de comida"). */
  nombre: string;
  /** Para la lista Nunca y el almacén ("Comida"). */
  titulo: string;
  icono: string;
  /** Unidades por lote (una carga de una persona en la Piedra Viva). */
  lote: number;
  /** Lo que vale una unidad por lo que es (trabajo y material), en la medida sin nombre. */
  valor: number;
  /** Por qué vale eso, en pocas palabras ("lleva el trabajo de tallar"). */
  porque: string;
}

export const CATS: readonly CatDef[] = [
  { id: Cat.Comida, nombre: "comida", titulo: "Comida", icono: "🍄", lote: 10, valor: 1, porque: "comida guardada" },
  { id: Cat.Piedra, nombre: "piedra", titulo: "Piedra", icono: "🪨", lote: 10, valor: 1, porque: "piedra de la ladera" },
  { id: Cat.Mena, nombre: "mineral", titulo: "Mineral", icono: "✨", lote: 4, valor: 3, porque: "mineral de veta: cuesta cavarlo" },
  { id: Cat.Cuero, nombre: "cuero", titulo: "Cuero", icono: "🟫", lote: 2, valor: 4, porque: "lleva desollar y secar" },
  { id: Cat.Hueso, nombre: "hueso", titulo: "Hueso", icono: "🦴", lote: 4, valor: 2, porque: "hueso limpio" },
  { id: Cat.Combustible, nombre: "leña y tallos", titulo: "Leña y tallos", icono: "🪵", lote: 10, valor: 1, porque: "combustible seco" },
  { id: Cat.Herramienta, nombre: "herramienta de piedra", titulo: "Herramientas", icono: "🪓", lote: 1, valor: 9, porque: "lleva el trabajo de tallar" },
];

/** "10 de comida", "1 herramienta de piedra", "2 de cuero". */
export function cantidad(cat: Cat, n: number): string {
  if (cat === Cat.Herramienta) return n === 1 ? "1 herramienta de piedra" : `${n} herramientas de piedra`;
  return `${n} de ${CATS[cat].nombre}`;
}

/**
 * Lo que da la tierra de cada clan (por bioma, índice = id de Biome): lo que trae en sus cargas. Sale de lo que el bioma
 * tiene de verdad: el bosque da leña y caza, la montaña piedra y vetas, la tundra pieles y hueso.
 */
export const TIENE: readonly (readonly Cat[])[] = [
  /* Bosque */ [Cat.Combustible, Cat.Cuero, Cat.Comida],
  /* Pradera */ [Cat.Comida, Cat.Cuero, Cat.Hueso],
  /* Tundra */ [Cat.Cuero, Cat.Hueso],
  /* Desierto */ [Cat.Piedra, Cat.Mena],
  /* Pantano */ [Cat.Combustible, Cat.Comida],
  /* Montaña */ [Cat.Piedra, Cat.Mena, Cat.Herramienta],
  /* Selva */ [Cat.Comida, Cat.Combustible, Cat.Cuero],
];

/** Lo que falta en la tierra de cada clan (por bioma): [categoría, porcentaje que pagan]. De 150 a 200 (el tope del diseño es 300). */
export const LE_FALTA: readonly (readonly (readonly [Cat, number])[])[] = [
  /* Bosque */ [[Cat.Piedra, 150], [Cat.Mena, 150], [Cat.Herramienta, 150]],
  /* Pradera */ [[Cat.Piedra, 200], [Cat.Combustible, 150], [Cat.Herramienta, 150]],
  /* Tundra */ [[Cat.Comida, 200], [Cat.Combustible, 200], [Cat.Herramienta, 150]],
  /* Desierto */ [[Cat.Comida, 200], [Cat.Combustible, 200], [Cat.Cuero, 150]],
  /* Pantano */ [[Cat.Piedra, 200], [Cat.Herramienta, 150], [Cat.Mena, 150]],
  /* Montaña */ [[Cat.Comida, 150], [Cat.Combustible, 150], [Cat.Cuero, 150]],
  /* Selva */ [[Cat.Piedra, 150], [Cat.Mena, 200], [Cat.Hueso, 150]],
];

/** Lo que su tierra ya da vale menos para ellos: lo pagan al 50 % y lo que traen, al 75 %. */
export const SOBRA_PAGAN = 50;
export const SOBRA_TRAEN = 75;
/** Lo que viene de lejos carga el viaje: +2 % por día de camino. */
export const DISTANCIA_POR_DIA = 2;
/** Hartazgo: −15 % por lote de la misma categoría dado al mismo clan, con piso del 25 %. Se recupera un lote cada 10 días. */
export const HARTAZGO_PCT = 15;
export const HARTAZGO_PISO = 25;
export const HARTAZGO_DIAS = 10;
/** Gusto de su cultura: solo pesa un valor marcado (|v| ≥ 15, de −50 a 50). */
export const GUSTO_MIN = 15;

/** Lo que piden por encima de parejo y por qué (en porcentaje; 100 = parejo). */
export const PIDE_BASE = 110;
export const PIDE_POR_NIVEL = 2;
export const PIDE_NIVEL_MAX = 10;
export const PIDE_AMIGOS = -5;
export const PIDE_DESCONFIAN = 10;
export const PIDE_FAVOR = 5;
/** Cuenta de favores que ya cuenta como "nos deben" o "les debemos". */
export const FAVOR_UMBRAL = 20;
export const PIDE_MIN = 85;
export const PIDE_MAX = 130;
/** "Hacer amigos": damos un 15 % más de lo que piden. */
export const AMIGOS_EXTRA = 15;

/** Topes de la comida en el comercio (cimiento 20 y ECON-01): por propuesta y por año. */
export const COMIDA_LOTES_DAMOS = 2;
export const COMIDA_LOTES_RECIBIMOS = 1;
/** Comida que puede entrar por tratos en un año, en días por boca. */
export const COMIDA_AÑO_DIAS = 3;
/** Días por boca que la colonia guarda siempre de comida (el piso de la banda de ECON-01). */
export const RESERVA_COMIDA_DIAS = 10;

/** Variantes de la propuesta que rota "Otra propuesta". */
export const VARIANTES = ["lo que más nos falta", "herramientas y materiales", "hacer amigos"] as const;

// ------------------------------------------------------------------ "¿Por qué este precio?"

/** Tipo de cláusula de un precio. */
export type ClausulaK = "base" | "escasez" | "sobra" | "gusto" | "hartazgo" | "distancia";

/** Una cláusula: un porcentaje (o el valor base) y el dato del estado que la explica. */
export interface Clausula {
  k: ClausulaK;
  /** Porcentaje (100 = igual). En "base", el valor de lo que es. */
  p: number;
  /** Dato que la explica: lotes ya dados antes (hartazgo), días de camino (distancia), id del valor de cultura (gusto). */
  n?: number;
  /** Hartazgo: lotes de lo mismo que van antes en este mismo trato. */
  m?: number;
}

const signo = (p: number) => (p >= 100 ? `+${p - 100} %` : `−${100 - p} %`);
const por = (p: number) => `×${(p / 100).toLocaleString("es", { maximumFractionDigits: 2 })}`;

/** Frase del gusto por valor de cultura (id de VALUES de people/data) y signo. */
const GUSTO_TEXTO: Readonly<Record<number, [string, string]>> = {
  6: ["Ansían riquezas", "Desprecian la riqueza"],
  7: ["Admiran la buena hechura", "No aprecian la hechura"],
  8: ["Aman lo que crece: desdeñan lo que sale de matar", "No les importa de dónde sale"],
};

/** Una cláusula en palabras, con su número ("En su tierra no hay piedra (×1,5)"). */
export function clausulaTexto(c: Clausula, cat: Cat, clan: string): string {
  switch (c.k) {
    case "base":
      return `${CATS[cat].titulo}: ${c.p} (${CATS[cat].porque})`;
    case "escasez":
      return `En la tierra de los ${clan} falta ${CATS[cat].nombre} (${por(c.p)})`;
    case "sobra":
      return c.p === SOBRA_PAGAN ? `A los ${clan} les sobra ${CATS[cat].nombre} (${por(c.p)})` : `En su tierra sobra: lo dan barato (${por(c.p)})`;
    case "gusto": {
      const t = GUSTO_TEXTO[c.n ?? -1];
      return `${t ? t[c.p >= 100 ? 0 : 1] : "Su gusto"} (${signo(c.p)})`;
    }
    case "hartazgo": {
      const lotes = (k: number) => (k === 1 ? "1 lote" : `${k} lotes`);
      const antes = c.n ? `Ya les dimos ${lotes(c.n)} de ${CATS[cat].nombre} hace poco` : "";
      const aqui = c.m ? `${antes ? " y va" : "Ya va"}${c.m === 1 ? "" : "n"} ${lotes(c.m)} ${antes ? "en" : `de ${CATS[cat].nombre} en`} este trato` : "";
      return `${antes}${aqui} (${signo(c.p)})`;
    }
    case "distancia":
      return `Lo cargaron ${c.n === 1 ? "1 día" : `${c.n} días`} de camino (${signo(c.p)})`;
  }
}

/** Lo que piden por encima de parejo: una cláusula por causa. */
export type PideK = "base" | "voz" | "amigos" | "desconfian" | "nos_deben" | "les_debemos" | "hacer_amigos";
export interface PideClausula {
  k: PideK;
  /** Puntos que suma o resta (en "base", el punto de partida: 110). */
  p: number;
  /** Nivel de la voz (en "voz"). */
  n?: number;
}

export function pideTexto(c: PideClausula, voz: string, clan: string): string {
  switch (c.k) {
    case "base":
      return `Quieren salir ganando algo: piden ${c.p - 100} % más de lo parejo`;
    case "voz":
      return c.n ? `${voz} trata (nivel ${c.n} de trato social): −${-c.p} %` : `${voz} todavía no sabe tratar: no saca nada`;
    case "amigos":
      return `Los ${clan} son amigos: −${-c.p} %`;
    case "desconfian":
      return `Los ${clan} desconfían: +${c.p} %`;
    case "nos_deben":
      return `Nos deben un favor: −${-c.p} %`;
    case "les_debemos":
      return `Les debemos un favor: +${c.p} %`;
    case "hacer_amigos":
      return `Para hacer amigos damos un poco más: +${c.p} %`;
  }
}

// ------------------------------------------------------------------ la cuenta de favores y la cara del clan

/** La cuenta de favores en palabras (lo dado menos lo recibido: positivo = nos deben). */
export function cuentaTexto(fav: number): string {
  const a = Math.abs(fav);
  if (a < 5) return "la cuenta está pareja";
  const tam = a < FAVOR_UMBRAL ? "un favor chico" : a < 60 ? "un favor" : "un favor grande";
  return fav > 0 ? `nos deben ${tam}` : `les debemos ${tam}`;
}

/** Cara del clan según la confianza. */
export function caraDe(rel: number): { cara: "contenta" | "seria" | "enojada"; icono: string } {
  if (rel >= 15) return { cara: "contenta", icono: "🙂" };
  if (rel > -15) return { cara: "seria", icono: "😐" };
  return { cara: "enojada", icono: "😠" };
}

/** Dónde cae la balanza (D / R en porcentaje, desde nuestro lado). */
export function balanzaTexto(ratio: number): "a su favor" | "parejo" | "a nuestro favor" {
  return ratio >= 112 ? "a su favor" : ratio > 95 ? "parejo" : "a nuestro favor";
}

// ------------------------------------------------------------------ reservas mínimas y lista Nunca

export const RESERVA_TEXTO: Readonly<Record<Cat, (n: number, extra: { bocas: number; invierno: number; hogueras: number }) => string>> = {
  [Cat.Comida]: (n, e) =>
    e.invierno > 0 ? `${RESERVA_COMIDA_DIAS} días por boca y lo que pide el invierno: ${n}` : `${RESERVA_COMIDA_DIAS} días para ${e.bocas === 1 ? "1 boca" : `${e.bocas} bocas`}: ${n}`,
  [Cat.Piedra]: (n) => `un huerto, una hoguera y dos herramientas: ${n}`,
  [Cat.Mena]: (n) => `por si alguien la pide para una obra: ${n}`,
  [Cat.Cuero]: (n, e) => `un cuero por enano para el invierno: ${n}`,
  [Cat.Hueso]: (n) => `para tallar herramientas: ${n}`,
  [Cat.Combustible]: (n, e) => (e.hogueras ? `el doble de lo que guardan las hogueras: ${n}` : `sin hogueras no se guarda leña: ${n}`),
  [Cat.Herramienta]: (n) => `una por cada dos enanos y una de repuesto: ${n}`,
};

/** Lo que nunca se da aunque el jugador no lo diga (vive en el objeto cuando la elaboración lo tenga, fase 6g). */
export const NUNCA_FIJO: readonly { titulo: string; porque: string }[] = [
  { titulo: "Reliquias y obras con nombre", porque: "Lo que tiene historia no tiene precio." },
  { titulo: "La última semilla de cada cepa", porque: "Sin ella no hay huerto el año que viene." },
  { titulo: "Lo que alguien heredó de un muerto", porque: "Es de la familia, no de la colonia." },
  { titulo: "Las herramientas del último que sabe hacerlas", porque: "Sin ellas se pierde el oficio." },
];

// ------------------------------------------------------------------ carta, registro, crónica y lugar

export const TRATO = {
  titulo: (clan: string) => `Trato con los ${clan}`,
  texto: (n: number, clan: string, region: string, dias: number) =>
    `${n} comerciantes de los ${clan}, de ${region}, tendieron sus mantas junto a la piedra del trato. Se quedan ${dias} días.`,
  textoOtra: (clan: string) => `Los ${clan} siguen junto a la piedra del trato con lo que les queda.`,
  causa: (clan: string, dist: number, confianza: string) =>
    `Viven a ${dist === 1 ? "1 día" : `${dist} días`} de camino y su trato con nosotros es ${confianza.toLowerCase()}: vienen a cambiar lo que su tierra da por lo que les falta.`,
  opciones: ["No por ahora", "Aceptar"] as const,
  /** Línea de la primera carta: cómo leer la barra (una sola vez por partida). */
  primera: "La barra dice quién sale ganando: en el medio, parejo. Toca una línea para ver por qué vale eso.",
  sinNada: (clan: string) => `Los ${clan} miraron lo que tenemos apartado y no hay nada que les sirva por lo que traen.`,
  hecho: (voz: string, clan: string, damos: string, recibimos: string) => `${voz} cerró trato con los ${clan}: dimos ${damos} y recibimos ${recibimos}.`,
  yaNo: (voz: string) => `Ya no alcanza lo que se iba a dar: ${voz} arma otra propuesta.`,
  noPorAhora: (clan: string) => `Los ${clan} guardan sus fardos; siguen acampados por si cambiamos de idea.`,
  bienvenida: (voz: string, clan: string, que: string) => `${voz} les dio ${que} a los ${clan} de bienvenida, como es costumbre.`,
  cronicaPrimero: (voz: string, clan: string, damos: string, recibimos: string) =>
    `${voz} hizo el primer trato con los ${clan} junto a la piedra: dimos ${damos} y nos dieron ${recibimos}.`,
  cronicaBienvenida: (voz: string, clan: string, que: string) => `${voz} recibió a los ${clan} con ${que}, el primer regalo de la colonia a ese clan.`,
  sinVoz: "Nadie puede hablar por la colonia ahora.",
};

export const EFECTO = {
  confianza: (amigos: boolean) => (amigos ? "La confianza sube" : "La confianza sube un poco"),
  comida: (dias: number, cuenta: boolean) => (cuenta ? `nos quedan ${dias} días de comida` : dias >= 30 ? "la comida sobra" : dias >= 10 ? "la comida alcanza" : "la comida queda justa"),
};

export const PIEDRA = {
  titulo: "La piedra del trato",
  /** Fantasma: todavía no la levantaron. */
  fantasma: (clan: string | null) => (clan ? `Se acercan forasteros: aquí recibirán a los ${clan}.` : "Se acercan forasteros: aquí los recibirán."),
  hecha: "Aquí se hacen los tratos. Los forasteros acampan al lado y no entran.",
  porque: "Está a la vista de la boca, del lado de donde vienen los clanes, en suelo libre y lejos del fuego y los huertos.",
  levantada: (quien: string) => `${quien} levantó la piedra del trato.`,
  movida: "La piedra del trato se movió.",
  noaqui: "La piedra del trato se fue a otro lado; aquí no la pondrán.",
  noSirve: "Ahí no puede ir la piedra del trato: hace falta suelo libre en la superficie, con lugar alrededor.",
  reubicada: "La piedra del trato quedó tapada: la pusieron en otro lado.",
  cronica: (nombre: string, gloss: string) => `La colonia puso una piedra plana en la ladera para recibir a los de afuera: la llamaron ${nombre} («${gloss}»).`,
  momento: { nombre: "La piedra del trato", tira: (clan: string) => `Los ${clan} tienden sus mantas junto a la piedra` },
};

export const NUNCA = {
  titulo: "Lo que nunca se da",
  hint: "La colonia aparta sola lo que sobra sobre la reserva. Toca una cosa para que nunca entre en un trato.",
  puesto: (t: string) => `🔒 ${t}: nunca entra en un trato.`,
  quitado: (t: string) => `${t} puede volver a darse si sobra.`,
};
