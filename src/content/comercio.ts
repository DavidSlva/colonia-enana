/**
 * Fase 7c, tramo 0, "Tratos": los textos y las tablas del comercio (cimiento 22; "Comercio: lo que se da, se cambia y
 * se vende" en docs/diseno.md). Texto propio. El motor está en src/core/comercio.
 *
 * Toda frase dice solo lo que la simulación hizo o calculó de verdad: cada cláusula de "¿Por qué este precio?" sale de
 * un dato del estado (la tierra del clan, su cultura, lo que ya les vendimos, los días de camino, la voz del trato) y
 * las pruebas la vuelven a calcular (comercio.test.ts, "ningún ¿Por qué? miente").
 *
 * Tramo 1 (al final del archivo): el valor de las piezas de la 6g (trabajo, material, grado, desgaste, autor), lo que
 * cada clan aprecia y sus tabúes (por su cultura y su familia de lengua), los agravios y el depósito mudo.
 */
import { MATERIALES, GRADOS, TRAMOS, Forma, MAT_HUESO, MAT_CRIATURA_DESDE, MAT_CRIATURA_HASTA } from "./formas";
import { VECINOS } from "./sequia";

/** Categorías comerciales del tramo 0 (lo que hay hoy en el almacén). El orden se guarda: agregar al final. */
export const enum Cat {
  Comida = 0,
  Piedra = 1,
  Mena = 2,
  Cuero = 3,
  Hueso = 4,
  Combustible = 5,
  Herramienta = 6,
  /** Fase 7c, tramo 1: las vasijas de la 6g (pilas por grado). */
  Vasija = 7,
}
export const NUM_CATS = 8;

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
  { id: Cat.Vasija, nombre: "vasija", titulo: "Vasijas", icono: "🏺", lote: 1, valor: 6, porque: "barro cocido en la fosa" },
];

/** "10 de comida", "1 herramienta de piedra", "2 de cuero". */
export function cantidad(cat: Cat, n: number): string {
  if (cat === Cat.Herramienta) return n === 1 ? "1 herramienta de piedra" : `${n} herramientas de piedra`;
  if (cat === Cat.Vasija) return n === 1 ? "1 vasija" : `${n} vasijas`;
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
  /* Desierto */ [Cat.Piedra, Cat.Mena, Cat.Herramienta],
  /* Pantano */ [Cat.Combustible, Cat.Comida, Cat.Vasija],
  /* Montaña */ [Cat.Piedra, Cat.Mena, Cat.Herramienta],
  /* Selva */ [Cat.Comida, Cat.Combustible, Cat.Cuero],
];

/** Lo que falta en la tierra de cada clan (por bioma): [categoría, porcentaje que pagan]. De 150 a 200 (el tope del diseño es 300). */
export const LE_FALTA: readonly (readonly (readonly [Cat, number])[])[] = [
  /* Bosque */ [[Cat.Piedra, 150], [Cat.Mena, 150], [Cat.Herramienta, 150]],
  /* Pradera */ [[Cat.Piedra, 200], [Cat.Combustible, 150], [Cat.Herramienta, 150]],
  /* Tundra */ [[Cat.Comida, 200], [Cat.Combustible, 200], [Cat.Herramienta, 150], [Cat.Vasija, 150]],
  /* Desierto */ [[Cat.Comida, 200], [Cat.Combustible, 200], [Cat.Cuero, 150]],
  /* Pantano */ [[Cat.Piedra, 200], [Cat.Herramienta, 150], [Cat.Mena, 150]],
  /* Montaña */ [[Cat.Comida, 150], [Cat.Combustible, 150], [Cat.Cuero, 150], [Cat.Vasija, 150]],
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
export type ClausulaK =
  | "base"
  | "escasez"
  | "sobra"
  | "gusto"
  | "hartazgo"
  | "distancia"
  // Fase 7c, tramo 1: lo que la pieza es (material, grado, desgaste, autor) y quién la mira (estilo, lo que aprecian).
  | "material"
  | "grado"
  | "desgaste"
  | "autor"
  | "lejos"
  | "tradicion"
  | "aprecian"
  // Fase 7c, tramo 2: el precio de la estación (comida, leña y cuero).
  | "estacion"
  // Fase 8e, tramo C5b: lo raro de la materia de criatura (ninguna tierra la da).
  | "rareza"
  | "sequia";

/** Una cláusula: un porcentaje (o el valor base) y el dato del estado que la explica. */
export interface Clausula {
  k: ClausulaK;
  /** Porcentaje (100 = igual). En "base", el valor de lo que es. */
  p: number;
  /**
   * Dato que la explica: lotes ya dados antes (hartazgo), días de camino (distancia), id del valor de cultura (gusto);
   * tramo 1: material (material), grado (grado), tramo de desgaste (desgaste), hechos del autor en la crónica (autor),
   * valor de tradición del clan (tradicion), índice en APRECIAN (aprecian).
   */
  n?: number;
  /** Hartazgo: lotes de lo mismo que van antes en este mismo trato. */
  m?: number;
}

const cap = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const signo = (p: number) => (p >= 100 ? `+${p - 100} %` : `−${100 - p} %`);
const por = (p: number) => `×${(p / 100).toLocaleString("es", { maximumFractionDigits: 2 })}`;

/** Frase del gusto por valor de cultura (id de VALUES de people/data) y signo. */
const GUSTO_TEXTO: Readonly<Record<number, [string, string]>> = {
  6: ["Ansían riquezas", "Desprecian la riqueza"],
  7: ["Admiran la buena hechura", "No aprecian la hechura"],
  8: ["Aman lo que crece: desdeñan lo que sale de matar", "No les importa de dónde sale"],
};

/** Lo que la línea sabe de su pieza para decirla (tramo 1): forma, nombre de la pieza y nombre de pila del autor. */
export interface PiezaTexto {
  forma: number;
  nombre: string;
  autor: string;
}

/** Una cláusula en palabras, con su número ("En su tierra no hay piedra (×1,5)"). */
export function clausulaTexto(c: Clausula, cat: Cat, clan: string, pz?: PiezaTexto): string {
  switch (c.k) {
    case "base":
      if (pz && pz.forma < 0) return `${cap(pz.nombre)}: ${c.p} (${MATERIA_BASE_TEXTO})`;
      if (pz) return `${cap(pz.nombre)}: ${c.p} (${TRABAJO_TEXTO[pz.forma] ?? CATS[cat].porque})`;
      return `${CATS[cat].titulo}: ${c.p} (${CATS[cat].porque})`;
    case "material":
      return `${cap(MATERIALES[c.n ?? 0]?.nombre ?? "material")}: ${materialPorque(c.n ?? 0)} (${por(c.p)})`;
    case "grado":
      return `Calidad: ${GRADOS[c.n ?? 1]?.nombre ?? "común"} ${GRADOS[c.n ?? 1]?.marca ?? ""}`.trimEnd() + ` (${por(c.p)})`;
    case "desgaste":
      return `${cap(TRAMOS[c.n ?? 0] ?? "usado")}: ${DESGASTE_TEXTO[c.n ?? 0] ?? ""} (${signo(c.p)})`;
    case "autor":
      return `La hizo ${pz?.autor || "alguien de la colonia"}, de quien la crónica cuenta ${c.n === 1 ? "1 hecho" : `${c.n} hechos`} (${signo(c.p)})`;
    case "lejos":
      return `Los ${clan} hablan otra lengua: nuestro estilo es raro para ellos (${signo(c.p)})`;
    case "tradicion":
      return `Los ${clan} respetan la tradición: lo de estilo ajeno les vale menos (${signo(c.p)})`;
    case "aprecian":
      return `Los ${clan} aprecian ${APRECIAN[c.n ?? 0]?.frase ?? "esto"} (${signo(c.p)})`;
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
    case "estacion":
      return `${ESTACION_TEXTO[cat]?.[c.n ?? 0] ?? "Por la estación"} (${por(c.p)})`;
    case "sequia":
      return `${c.n ? VECINOS.clausulaDamos(clan) : VECINOS.clausulaTraen(clan)} (${por(c.p)})`;
    case "rareza":
      return `${cap(MATERIALES[c.n ?? 0]?.nombre ?? "materia de bestia")}: ${rarezaPorque(c.n ?? 0)} (${por(c.p)})`;
  }
}

/** Lo que piden por encima de parejo: una cláusula por causa. */
export type PideK = "base" | "voz" | "amigos" | "desconfian" | "nos_deben" | "les_debemos" | "hacer_amigos" | "agravios" | "mudo";
export interface PideClausula {
  k: PideK;
  /** Puntos que suma o resta (en "base", el punto de partida: 110; en "mudo", lo que dejamos: 110). */
  p: number;
  /** Nivel de la voz (en "voz"); en "agravios", cuántos agravios vivos. */
  n?: number;
  /** En "agravios": la frase del más pesado y su año (desde 1). */
  x?: string;
  y?: number;
}

export function pideTexto(c: PideClausula, voz: string, clan: string): string {
  switch (c.k) {
    case "agravios":
      return `Los ${clan} recuerdan que ${c.x ?? "les fallamos"} (año ${c.y ?? 1})${(c.n ?? 1) > 1 ? ` y ${c.n! - 1 === 1 ? "otro agravio" : `${c.n! - 1} agravios más`}` : ""}: +${c.p} %`;
    case "mudo":
      return `No hablamos su lengua y no sabemos cuánto piden: dejamos lo parejo y un poco más (${c.p} %)`;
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

export const RESERVA_TEXTO: Readonly<Record<Cat, (n: number, extra: { bocas: number; invierno: number; hogueras: number; mayores?: number }) => string>> = {
  [Cat.Comida]: (n, e) =>
    e.invierno > 0 ? `${RESERVA_COMIDA_DIAS} días por boca y lo que pide el invierno: ${n}` : `${RESERVA_COMIDA_DIAS} días para ${e.bocas === 1 ? "1 boca" : `${e.bocas} bocas`}: ${n}`,
  [Cat.Piedra]: (n) => `un huerto, una hoguera y dos herramientas: ${n}`,
  [Cat.Mena]: (n) => `por si alguien la pide para una obra: ${n}`,
  [Cat.Cuero]: (n, e) =>
    e.mayores
      ? `un cuero por enano para el invierno y ${e.mayores === 1 ? "una piel guardada" : `${e.mayores} pieles guardadas`} para los mayores: ${n}`
      : `un cuero por enano para el invierno: ${n}`,
  [Cat.Hueso]: (n) => `para tallar herramientas: ${n}`,
  [Cat.Combustible]: (n, e) => (e.hogueras ? `el doble de lo que guardan las hogueras: ${n}` : `sin hogueras no se guarda leña: ${n}`),
  [Cat.Herramienta]: (n) => `una por cada dos enanos y una de repuesto: ${n}`,
  [Cat.Vasija]: (n) => `una por cada 25 raciones de la despensa: ${n}`,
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

// ------------------------------------------------------------------ tramo 1: el valor de las piezas (6g)

/** Material de objeto (índice de MATERIALES en formas.ts) de la obsidiana y la cuarcita. */
export const MAT_OBSIDIANA = 1;
export const MAT_CUARCITA = 2;

/**
 * Lo que vale una pieza por su trabajo (índice = Forma de formas.ts), en la misma medida que el tramo 0 (una
 * herramienta de piedra, 9). El percutor y el cesto llevan menos trabajo; la vasija, el de amasar y cocer.
 */
export const TRABAJO: readonly number[] = [9, 9, 9, 9, 5, 8, 4, 6];
export const TRABAJO_TEXTO: readonly string[] = [
  "lleva el trabajo de tallar",
  "lleva el trabajo de tallar",
  "lleva el trabajo de tallar",
  "lleva el trabajo de tallar",
  "una piedra golpeada: poco trabajo",
  "lleva el trabajo de tallar el hueso",
  "fibra trenzada: poco trabajo",
  "lleva amasar y cocer",
];

/** Factor de valor del material (×100): lo escogido vale más; lo que se desgrana, menos. 100 si no está. */
export function materialValor(mat: number): number {
  const m = MATERIALES[mat];
  if (!m) return 100;
  if (mat === MAT_OBSIDIANA) return 200;
  if (mat === MAT_CUARCITA) return 150;
  if (m.puntos > 0) return 120; // arcilla con chamota
  if (m.puntos < 0) return 80;
  return 100;
}
export function materialPorque(mat: number): string {
  if (mat === MAT_OBSIDIANA) return "la piedra que mejor corta";
  if (mat === MAT_CUARCITA) return "escogida, dura y clara";
  const m = MATERIALES[mat];
  if (m && m.puntos > 0) return "escogida";
  if (m && m.puntos < 0) return m.causa;
  return "común";
}

/** Lo que vale una pieza según su desgaste (×100, por tramo: nuevo, usado, gastado, por romperse). */
export const DESGASTE_VALOR: readonly number[] = [100, 80, 55, 30];
export const DESGASTE_TEXTO: readonly string[] = ["como recién hecha", "ya se usó", "le queda poco filo", "está por romperse"];

/** Renombre del autor: +5 % por cada hecho de la crónica que lo nombra (importancia 2 o más), hasta +50 %. */
export const FAMA_POR_HECHO = 5;
export const FAMA_TOPE = 50;
/** Lo nuestro vale más para un clan de otra familia de lengua (estilo raro); menos para uno de tradición alta. */
export const LEJOS_PCT = 20;
export const TRADICION_MIN = 15;
/** Lo que un clan aprecia lo paga un 30 % más. */
export const APRECIA_PCT = 130;

/** Lo que el comercio sabe de un bien para mirar gustos y tabúes (forma y material −1 en los lotes sin pieza). */
export interface Bien {
  cat: Cat;
  forma: number;
  mat: number;
  pulida: boolean;
}

/** Valores de cultura (índices de VALUES en people/data). */
const V_TRADICION = 0, V_TRABAJO = 1, V_FAMILIA = 3, V_SABER = 4, V_FE = 5, V_RIQUEZA = 6, V_ARTESANIA = 7, V_NATURALEZA = 8, V_PAZ = 9;

export interface GustoDef {
  id: string;
  /** "la obsidiana, que corta como ninguna" (Los X aprecian …) o "el hueso es de los muertos" (para ellos …). */
  frase: string;
  toca(b: Bien): boolean;
  /** Cuánto le pesa a una cultura (valores −50..50): el más alto gana; ≤ 0 nunca. */
  peso(v: readonly number[]): number;
}

/** Lo que un clan puede apreciar (dos por clan). El orden se guarda: agregar al final. */
export const APRECIAN: readonly GustoDef[] = [
  { id: "obsidiana", frase: "la obsidiana, que corta como ninguna", toca: (b) => b.mat === MAT_OBSIDIANA, peso: (v) => 20 + v[V_RIQUEZA] },
  { id: "cuarcita", frase: "la cuarcita clara", toca: (b) => b.mat === MAT_CUARCITA, peso: (v) => 20 + (v[V_ARTESANIA] >> 1) },
  { id: "pulido", frase: "la piedra pulida", toca: (b) => b.pulida, peso: (v) => 20 + v[V_ARTESANIA] },
  { id: "vasijas", frase: "las vasijas para guardar", toca: (b) => b.cat === Cat.Vasija, peso: (v) => 20 + v[V_FAMILIA] },
  { id: "cuero", frase: "el cuero bien secado", toca: (b) => b.cat === Cat.Cuero, peso: (v) => 20 - v[V_NATURALEZA] },
  { id: "hueso", frase: "el hueso tallado", toca: (b) => b.cat === Cat.Hueso || b.mat === MAT_HUESO, peso: (v) => 20 + (v[V_FE] >> 1) },
  { id: "mena", frase: "el mineral de veta", toca: (b) => b.cat === Cat.Mena, peso: (v) => 20 + (v[V_RIQUEZA] >> 1) },
  { id: "cestos", frase: "los cestos bien trenzados", toca: (b) => b.forma === Forma.Cesto, peso: (v) => 20 + (v[V_TRABAJO] >> 1) },
  // Fase 8e, tramo C5b (agregar al final): lo que aprecian de las bestias. NO entran al sorteo de los dos de siempre
  // (APRECIAN_VIEJOS): cada clan tiene a lo sumo uno de estos aparte (`gustoBestia` de comercio/valor.ts).
  { id: "bestia_piel", frase: "las pieles y escamas de bestia", toca: (b) => esBestia(b.mat) && rarezaDe(b.mat)?.cat === Cat.Cuero, peso: (v) => 20 - (v[V_NATURALEZA] >> 1) + (v[V_RIQUEZA] >> 1) },
  { id: "bestia_cuerno", frase: "el cuerno y el hueso de bestia", toca: (b) => esBestia(b.mat) && rarezaDe(b.mat)?.cat === Cat.Hueso, peso: (v) => 20 + (v[V_FE] >> 1) },
  { id: "seda", frase: "la seda de velo, que no se pudre", toca: (b) => b.mat === MAT_SEDA, peso: (v) => 20 + (v[V_ARTESANIA] >> 1) },
  { id: "cera", frase: "la cera que alumbra sin humo", toca: (b) => b.mat === MAT_CERA, peso: (v) => 20 + (v[V_FAMILIA] >> 1) },
];
/** Lo que se sortea entre los dos de cada clan (los de antes de C5b: así no cambia la cultura de ningún clan). */
export const APRECIAN_VIEJOS = 8;

/** Tabúes posibles (de 0 a 2 por clan, de su fe, su tradición, su paz y su amor por lo que crece). Agregar al final. */
export const TABUES: readonly GustoDef[] = [
  { id: "hueso", frase: "el hueso es de los muertos", toca: (b) => b.cat === Cat.Hueso || b.mat === MAT_HUESO, peso: (v) => v[V_FE] + v[V_TRADICION] },
  { id: "fuego", frase: "lo que sale del fuego hondo no se toca", toca: (b) => b.cat === Cat.Vasija, peso: (v) => v[V_FE] - v[V_SABER] },
  { id: "obsidiana", frase: "la piedra negra guarda la mala suerte", toca: (b) => b.mat === MAT_OBSIDIANA, peso: (v) => v[V_FE] + (v[V_TRADICION] >> 1) },
  { id: "matar", frase: "lo que sirve para matar no se cambia", toca: (b) => b.forma === Forma.Lanza || b.forma === Forma.Arpon, peso: (v) => v[V_PAZ] },
  { id: "piel", frase: "la piel es del animal que la llevó", toca: (b) => b.cat === Cat.Cuero, peso: (v) => v[V_NATURALEZA] },
  // Fase 8e, tramo C5b (agregar al final): tabúes de las bestias, aparte de los de siempre (TABUES_VIEJOS); a lo sumo
  // uno por clan (`gustoBestia`), en la tercera casilla.
  { id: "bestia", frase: "lo que fue de una bestia rara trae su enojo", toca: (b) => esBestia(b.mat), peso: (v) => v[V_FE] + (v[V_NATURALEZA] >> 1) - 15 },
  { id: "velo", frase: "la seda de velo enreda la suerte de quien la toca", toca: (b) => b.mat === MAT_SEDA, peso: (v) => v[V_FE] - v[V_SABER] - 10 },
];
export const TABUES_VIEJOS = 5;

/** Nivel de Trato social desde el que la voz nota los tabúes de un clan antes de romperlos (regla 7). */
export const TABU_OJO = 5;
/** Cuántos tabúes según su fe y su tradición (más un poco de azar fijo por clan). */
export function cuantosTabues(v: readonly number[], h: number): number {
  const s = v[V_FE] + v[V_TRADICION] + (h % 41) - 20;
  return s >= 30 ? 2 : s >= -10 ? 1 : 0;
}

// ------------------------------------------------------------------ tramo 1: agravios

/** "viejo" (fase 8a): un rencor de la historia previa contra el propio pueblo, que la colonia hereda. */
/** "profanacion" (MD6, magia y dioses): nos llevamos lo consagrado a un dios que su gente todavía honra; pesa como el de una guerra (sola, alcanza para mover una hueste). */
/** "paso" (D6, caos/sorpresas.ts): una fiera atacó a su gente en nuestro camino; su peso lo pone la dificultad (lo ajusta el suceso). */
export type AgravioK = "tabu" | "poco" | "deuda" | "viejo" | "profanacion" | "paso" | "hambre";
/** Peso con que nace cada agravio (baja un cuarto por año; se olvida bajo 3). */
export const AGRAVIO_PESO: Readonly<Record<AgravioK, number>> = { tabu: 15, poco: 8, deuda: 20, viejo: 12, profanacion: 30, paso: 12, hambre: 14 };
/** Cuánto baja la confianza en el momento. */
export const AGRAVIO_CONFIANZA: Readonly<Record<AgravioK, number>> = { tabu: -10, poco: -3, deuda: -8, viejo: -6, profanacion: -15, paso: -6, hambre: -6 };
export const AGRAVIOS_MAX = 4;
export const AGRAVIO_OLVIDO = 3;
/** Lo que piden de más por los agravios vivos: la mitad del peso sumado, hasta +20 %. */
export const AGRAVIO_PIDE_TOPE = 20;
/** Con este peso sumado no quieren tratar (hasta que el tiempo lo baje). */
export const AGRAVIO_CIERRA = 45;
export function agravioFrase(k: AgravioK, x: string): string {
  if (k === "tabu") return `rompimos su tabú: ${x}`;
  if (k === "poco") return "les dejamos poco en la piedra";
  if (k === "viejo") return `lo que les hicieron los de antes: ${x}`;
  if (k === "profanacion") return `profanamos lo de su dios: ${x}`;
  if (k === "paso") return `no cuidamos el paso: ${x}`;
  if (k === "hambre") return VECINOS.agravio;
  return "no devolvimos lo que nos dieron";
}

// ------------------------------------------------------------------ tramo 1: el depósito mudo

/** Lo que deja la colonia en la piedra cuando no entiende lo que piden (lo parejo y un poco más). */
export const MUDO_DEJAMOS = 110;
/** Tratos mudos tras los que la voz ya entiende lo suficiente de su lengua. */
export const MUDO_TRATOS = 2;

// ------------------------------------------------------------------ tramo 1: lo que se debe

/** Les debemos más que esto (más la mitad de su confianza) al empezar la estación: piden lo suyo. */
export const DEUDA_TOLERA = 30;

export const TRATO1 = {
  mudoTexto: (clan: string, que: string) => `Alguien dejó ${que} junto a la piedra del trato y se fue. No hablamos la lengua de los ${clan}: hay que dejar lo nuestro al lado y ver si se lo llevan.`,
  mudoOpciones: ["No dejar nada", "Dejar lo nuestro"] as const,
  mudoCausa: (clan: string) => `Los ${clan} son de otra lengua y nadie en la colonia la habla: el trato es en silencio, dejando las cosas en la piedra.`,
  mudoHecho: (clan: string, damos: string, recibimos: string) => `Los ${clan} se llevaron ${damos} de la piedra y dejaron ${recibimos}.`,
  mudoPoco: (clan: string) => `Los ${clan} miraron lo que dejamos y se fueron sin llevarse nada: esperaban más.`,
  mudoEntiende: (voz: string, clan: string) => `De tanto ir a la piedra, ${voz} ya entiende algo de la lengua de los ${clan}.`,
  cronicaMudo: (clan: string, damos: string, recibimos: string) => `El primer trato con los ${clan} fue en silencio, junto a la piedra: dejamos ${damos} y se llevaron lo nuestro a cambio de ${recibimos}.`,
  ojo: (voz: string, clan: string, frase: string) => `${voz} cree que a los ${clan} no les gusta: para ellos ${frase}.`,
  migrante: (quien: string, clan: string, frase: string) => `${quien}, que vino de los ${clan}, dice que para ellos ${frase}.`,
  ofendidos: (clan: string, frase: string) => `Los ${clan} se fueron ofendidos: para ellos ${frase}.`,
  ofendidosTitulo: (clan: string) => `Los ${clan} se fueron ofendidos`,
  ofendidosCausa: (que: string) => `Les ofrecimos ${que}. Desde ahora lo sabemos y no entrará en ningún trato con ellos.`,
  cronicaTabu: (clan: string, frase: string, que: string) => `Les ofrecimos ${que} a los ${clan}, sin saber que para ellos ${frase}. Se fueron ofendidos.`,
  cerrado: (clan: string, frase: string) => `Los ${clan} no quieren tratar: recuerdan que ${frase}.`,
  deudaTitulo: (clan: string) => `Los ${clan} piden lo suyo`,
  deudaTexto: (clan: string, cuenta: string, que: string) => `Los ${clan} recuerdan lo que nos dieron (${cuenta}) y piden algo de vuelta: ${que}.`,
  deudaCausa: "Entre extraños la cuenta no se perdona. Negarse deja un agravio.",
  deudaOpciones: ["No devolver", "Devolver"] as const,
  deudaHecho: (clan: string, que: string) => `Devolvimos a los ${clan} ${que}.`,
  deudaNo: (clan: string) => `No les devolvimos nada a los ${clan}: lo van a recordar.`,
  cronicaAgravio: (clan: string, frase: string) => `Los ${clan} guardan un agravio: ${frase}.`,
  /** Origen de una pieza de afuera (la tarjeta de la pieza). */
  origen: (clan: string, año: number) => `Hecha en la tierra de los ${clan}; la trajeron a la piedra el año ${año}.`,
  cronicaAjena: (quien: string, que: string, clan: string) => `${quien} recibió ${que} de los ${clan}: lo primero hecho afuera que se usa en la colonia.`,
};

// ------------------------------------------------------------------ tramo 2: el precio de la estación

/**
 * Lo que vale cada categoría según la estación (primavera, verano, otoño, invierno), en %: la comida falta al final del
 * invierno y en primavera, sobra con la cosecha; la leña y el cuero se buscan en el frío. Las demás no cambian.
 */
export const ESTACION_PCT: Readonly<Partial<Record<Cat, readonly [number, number, number, number]>>> = {
  [Cat.Comida]: [125, 100, 75, 150],
  [Cat.Combustible]: [100, 75, 100, 150],
  [Cat.Cuero]: [100, 75, 100, 125],
};
const ESTACION_TEXTO: Readonly<Partial<Record<Cat, readonly [string, string, string, string]>>> = {
  [Cat.Comida]: ["Es primavera: lo guardado se acaba y la cosecha no llegó", "", "Es otoño: la cosecha llena los graneros", "Es invierno: no crece nada"],
  [Cat.Combustible]: ["", "Es verano: nadie necesita leña", "", "Es invierno: todos queman leña"],
  [Cat.Cuero]: ["", "Es verano: nadie busca abrigo", "", "Es invierno: todos quieren abrigo"],
};

// ------------------------------------------------------------------ fase 8e, tramo C5b: el precio de lo raro

/** Materiales de objeto (índices de MATERIALES) de la seda de velo y la cera de tambor. */
const MAT_SEDA = MAT_CRIATURA_DESDE, MAT_CERA = MAT_CRIATURA_DESDE + 1;
/** ¿Es materia de criatura (de C5)? */
export const esBestia = (mat: number): boolean => mat >= MAT_CRIATURA_DESDE && mat < MAT_CRIATURA_HASTA && mat < MATERIALES.length;

/**
 * Lo raro de cada materia de criatura (por id de MATERIALES): cuánto más vale que lo común de su categoría (%), en
 * qué categoría entra (lo que pesa el hartazgo y lo que cubre la lista Nunca), cuánta guarda la colonia para sus
 * oficios y si se da. Lo que es siempre pieza con nombre (el albadón, las Grandes) no se da nunca, pero tiene su precio
 * para la tarjeta. La hiel y el musgo vivo no viajan (se echan a perder o se van a los bancales).
 */
export interface Rareza {
  pct: number;
  cat: Cat;
  guarda: number;
  daSe: boolean;
}
export const RAREZA: Readonly<Record<string, Rareza>> = {
  seda_velo: { pct: 250, cat: Cat.Cuero, guarda: 1, daSe: true },
  cera_tambor: { pct: 200, cat: Cat.Combustible, guarda: 2, daSe: true },
  quitina: { pct: 200, cat: Cat.Hueso, guarda: 2, daSe: true },
  cuerno_capas: { pct: 150, cat: Cat.Hueso, guarda: 0, daSe: true },
  cuerno_arco: { pct: 175, cat: Cat.Hueso, guarda: 0, daSe: true },
  cuerno_raiz: { pct: 150, cat: Cat.Hueso, guarda: 0, daSe: true },
  piel_blanca: { pct: 300, cat: Cat.Cuero, guarda: 2, daSe: true },
  escama_placa: { pct: 225, cat: Cat.Cuero, guarda: 2, daSe: true },
  hiel: { pct: 150, cat: Cat.Cuero, guarda: 0, daSe: false },
  gastrolito: { pct: 175, cat: Cat.Piedra, guarda: 4, daSe: true },
  hueso_suena: { pct: 300, cat: Cat.Hueso, guarda: 1, daSe: true },
  escama_no_arde: { pct: 400, cat: Cat.Cuero, guarda: 1, daSe: true },
  musgo_vivo: { pct: 125, cat: Cat.Comida, guarda: 0, daSe: false },
  pluma: { pct: 175, cat: Cat.Cuero, guarda: 0, daSe: true },
  cuerno_espiral: { pct: 600, cat: Cat.Hueso, guarda: 0, daSe: false },
  crin_blanca: { pct: 500, cat: Cat.Cuero, guarda: 0, daSe: false },
  restos_grande: { pct: 600, cat: Cat.Hueso, guarda: 0, daSe: false },
};
export function rarezaDe(mat: number): Rareza | undefined {
  return esBestia(mat) ? RAREZA[MATERIALES[mat].id] : undefined;
}
/** Por qué vale más: ninguna tierra la da, y su uso que no tiene otro (la tabla de C5). */
export function rarezaPorque(mat: number): string {
  const m = MATERIALES[mat];
  const uso = USO_BESTIA[m?.id ?? ""];
  return `ninguna tierra la da, sale de una bestia${uso ? `; ${uso}` : ""}`;
}
const USO_BESTIA: Readonly<Record<string, string>> = {
  seda_velo: "no se pudre",
  cera_tambor: "sella y alumbra sin humo",
  quitina: "placas duras",
  cuerno_capas: "se parte en láminas",
  cuerno_arco: "se dobla sin quebrarse",
  cuerno_raiz: "agarra",
  piel_blanca: "la que más abriga",
  escama_placa: "para el golpe",
  hiel: "apura el curtido",
  gastrolito: "pulido en el buche",
  hueso_suena: "suena antes de que algo llegue",
  escama_no_arde: "no arde",
  musgo_vivo: "rehace la tierra",
  pluma: "guía la flecha",
  cuerno_espiral: "uno por albadón",
  crin_blanca: "una por albadón",
  restos_grande: "de una sola bestia en el mundo",
};
/** La base de una línea de materia de criatura (la línea dice su nombre). */
export const MATERIA_BASE_TEXTO = "lo que vale lo común de su clase";
/** Unidades por línea de materia de criatura (es rara: va de a una). */
export const MATERIA_LOTE = 1;
