/**
 * Fase 9a (src/core/guerra): números y textos de las relaciones de guerra: las ganas por clan y sus partes, el enviado,
 * la declaración, los términos de paz, la paz que se compra, las prendas de paz y el matrimonio entre linajes. Solo
 * datos y frases (cimiento 3: propios). Las cartas respetan los topes de siempre: título 32, texto 230, causa 120.
 */
import { aPasado } from "./voz";

/** Números de las ganas (regla 1). Las partes que suman y las que restan. */
export const GANAS = {
  agravioMax: 45,
  agravioGuerraMax: 50,
  sangreMax: 40,
  rencorMax: 35,
  riquezaPorPunto: 150,
  riquezaMax: 20,
  leFalta: 6,
  apinado: 8,
  belicoso: 12,
  ansia: 4,
  hambre: 8,
  /** Sequías, parte 4: el hambre de ellos (con agravio, sangre o rencor; en Desquiciado también belicosos) y lo que suma haberles negado comida (× su peso). */
  hambreSuya: 12,
  hambreNegada: 10,
  otraGuerra: 8,
  marchan: 6,
  confianzaMax: 25,
  desconfianzaMax: 12,
  porLote: 3,
  dependenciaMax: 15,
  porPariente: 5,
  parientesMax: 15,
  porPrenda: 25,
  prendasMax: 40,
  tregua: 60,
  ajena: 10,
  /** Movimiento por día hacia la meta. */
  subeMax: 3,
  bajaMax: 4,
  histeresis: 5,
  /** Lo mínimo que tiene que pesar la razón (agravio, sangre, rencor, codicia o fe) para que haya enviado. */
  razonMin: 10,
  /** Fuera de este alcance (celdas) el clan no llega: sus ganas no pasan de recelo. */
  alcance: 16,
  bajariaNada: "Nada en especial: ya están tranquilos.",
  bajariaAgravio: "Lo bajaría reparar el agravio: un regalo o pagar lo que se debe.",
  bajariaSangre: "La sangre no se paga del todo: una prenda de paz o una tregua la calman.",
  bajariaCodicia: "Lo bajaría que nos vean fuertes, o que dependan de lo que les damos.",
  bajariaRencor: "Lo bajaría un regalo grande y el tiempo.",
  bajariaRegalo: "Lo bajaría un regalo grande o tratar más con ellos.",
} as const;

const anio = (y: number) => `año ${y}`;
/** "a, b y c". */
const enLista = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/** La frase de cada parte (lo que dice el "¿Por qué?"). */
export const PARTE = {
  agravio: (x: string, y: number) => `Por el agravio del ${anio(y)}: ${x}`,
  rencor: (cx: string) => `Nos guardan rencor: ${cx}`,
  vieron: (_r: number) => "Vieron lo que tenemos",
  leFalta: (x: string) => `Les falta ${x} y vieron que tenemos`,
  apinado: "Están apiñados en su tierra",
  belicoso: "Su gente admira la guerra",
  pacifico: "Su gente busca la paz",
  ansia: "Ansían riquezas",
  hambre: "Saben que pasamos hambre",
  otraGuerra: (n: string) => `Saben que peleamos con los ${n}`,
  marchan: "Saben que los nuestros marchan afuera",
  confianza: "Nos tienen confianza",
  desconfianza: "Desconfían de nosotros",
  dependen: (que: string) => `Dependen de lo que les damos (${que})`,
  parientes: (n: number) => (n === 1 ? "Uno de los suyos vive con nosotros" : `${n} de los suyos viven con nosotros`),
  prenda: "Hay una prenda de paz entre los dos",
  tregua: (y: number) => `Hay tregua hasta el ${anio(y)}`,
  peso: "Ya cargan el peso de la guerra",
  ajena: (n: string) => `Pelean con los ${n}`,
  compra: "Recuerdan el regalo de paz",
  /** Agravios de guerra (los guarda 9a). */
  enviadoDanado: "Por el enviado que no volvió",
  treguaRota: (y: number) => `Por la tregua que rompimos en el ${anio(y)}`,
  prendaDanada: "Por la prenda de paz que dañamos",
  sangre: (y: number, n: number) => `Por sus ${n === 1 ? "muerto" : `${n} muertos`} en la guerra del ${anio(y)}`,
  ofensa: "Por la oferta que los ofendió",
} as const;

/** Nombres de los tramos para la ficha. */
export const TRAMO_NOMBRE = { calma: "En calma", recelo: "Recelo", afilan: "Afilan hachas", puerta: "Guerra a la puerta" } as const;

/** Cartas de la escalada. */
export const RECELO = {
  titulo: (c: string) => `Los ${c} nos miran mal`,
  texto: (c: string, causa: string, _g: number) => `Los ${c} nos miran mal. ${causa}.`,
  causa: (tres: string) => `Lo que más pesa: ${tres}`,
} as const;

export const AFILAN = {
  titulo: (c: string) => `Los ${c} afilan hachas`,
  texto: (c: string, _g: number, tres: string, baja: string) => `Cuentan que los ${c} afilan hachas. ${tres}. ${baja}`,
  /** En la crónica, en pasado ("Una sola voz"). */
  cronica: (c: string, tres: string) => `Se supo que los ${c} afilaban hachas${tres ? `: ${aPasado(enLista(tres.split("; ").map((x) => x[0].toLowerCase() + x.slice(1))))}` : ""}.`,
  regalo: (de: number, a: number) => `Mandar un regalo (${de} → ${a})`,
  esperar: "Esperar",
  noAlcanza: (c: string) => `No alcanza para un regalo que calme a los ${c}.`,
  hecho: (c: string, de: number, a: number) => `Mandamos un regalo a los ${c}: sus ganas bajan de ${de} a ${a}.`,
} as const;

export const ENVIADO = {
  titulo: (c: string) => `Un enviado de los ${c}`,
  llega: (c: string) => `Llega un enviado de los ${c} con su vara de cintas.`,
  texto: (c: string, razon: string, pide: string) => `Un enviado de los ${c}, sin armas, planta su vara junto a la piedra. "${razon}". ${pide}`,
  pidePagar: (l: string) => `Piden ${l} para no venir.`,
  pideTributo: (l: string, anios: number) => `Piden ${l} por estación durante ${anios === 1 ? "un año" : `${anios} años`}.`,
  pidePrenda: "Piden una prenda de paz: uno de nuestros jóvenes vivirá con ellos.",
  pideSangre: "No piden nada: quieren sangre, y lo dicen.",
  dar: "Dar lo que piden",
  darPrenda: "Dar una prenda de paz",
  otra: "Ofrecer otra cosa",
  no: "No",
  causa: (frase: string, _g: number) => `${frase}.`,
  dado: (c: string) => `Le dimos al enviado lo que pedían. Los ${c} vuelven a su tierra.`,
  noAlcanza: (c: string) => `No tenemos lo que piden los ${c}: el enviado se va con lo que había.`,
  otraBasta: (c: string, voz: string) => `${voz} habló con el enviado: a los ${c} les basta lo que ofrecimos.`,
  otraOfende: (c: string, voz: string) => `${voz} habló con el enviado, pero lo ofrecido ofendió a los ${c}.`,
  cronica: (c: string, razon: string) => `Llegó un enviado de los ${c}: ${razon}.`,
} as const;

export const DECLARA = {
  titulo: (c: string) => `Los ${c} nos declaran la guerra`,
  texto: (c: string, razon: string, objetivo: string) => `Los ${c} nos declaran la guerra. ${razon}. Quieren ${objetivo}. Su hueste se junta.`,
  sinEnviado: (c: string, razon: string) => `Los ${c} no hablan nuestra lengua ni mandan enviado: vienen. ${razon}.`,
  causa: (frase: string) => `La razón que dieron: ${frase}.`,
  cronica: (c: string, razon: string) => `Los ${c} nos declararon la guerra. ${razon}.`,
} as const;

/** Lo que quiere quien declaró (Objetivo), en palabras. */
export const OBJETIVO_TEXTO: Readonly<Record<string, string>> = {
  cobrar: "cobrar lo que se les debe",
  escarmentar: "darnos un escarmiento",
  tomar: "tomar lo que vieron",
  liberar: "liberar a los suyos",
  tributo: "que les paguemos tributo",
  someter: "someternos",
  socorrer: "socorrer a un aliado",
  comer: "comer",
  guarida: "su guarida",
};

export const PAZ = {
  titulo: (c: string) => `Los ${c} hablan de paz`,
  texto: (c: string, clausulas: string, gana: string) => `Los ${c} mandan decir sus términos: ${clausulas}. ${gana}`,
  pedimos: (c: string, clausulas: string, gana: string) => `Ofrecemos a los ${c}: ${clausulas}. ${gana}`,
  aceptar: "Aceptar",
  otra: "Pedir otros términos",
  seguir: "Seguir la guerra",
  causa: (dias: number, choques: number) => `Llevamos ${dias} días de guerra y ${choques === 1 ? "un choque" : `${choques} choques`}.`,
  ganamos: (por: string) => `Vamos ganando: ${por}.`,
  ganan: (por: string) => `Van ganando ellos: ${por}.`,
  parejo: "Nadie va ganando.",
  porChoques: (a: number, b: number) => `ganamos ${a} choques y ellos ${b}`,
  porPeso: (n: number, e: number) => `nuestro cansancio ${n}, el suyo ${e}`,
  hecha: (c: string, lineas: string) => `Paz con los ${c}: ${lineas}.`,
  blanca: (c: string) => `Paz con los ${c}: ninguno quiere seguir.`,
  rechazan: (c: string) => `Los ${c} no aceptan: todavía creen que pueden ganar.`,
  cronica: (c: string, lineas: string) => `Terminó la guerra con los ${c}: ${lineas}.`,
  cronicaBlanca: (c: string) => `Terminó la guerra con los ${c}: ninguno quiso seguir.`,
} as const;

/** La línea de cada cláusula (Clausula.linea). */
export const CLAUSULA = {
  tregua: (anios: number) => `tregua de ${anios === 1 ? "un año" : `${anios} años`}`,
  treguaJurada: (anios: number, dios: string) => `tregua de ${anios === 1 ? "un año" : `${anios} años`} jurada ante ${dios}`,
  devolver: (l: string) => `devolver ${l}`,
  devolverGente: (n: number) => (n === 1 ? "devolver al cautivo" : `devolver a los ${n} cautivos`),
  pagar: (quien: string, l: string) => `${quien} ${l}`,
  tributo: (quien: string, l: string, anios: number) => `${quien} ${l} por estación durante ${anios === 1 ? "un año" : `${anios} años`}`,
  prenda: (de: string, anios: number) => `una prenda de paz ${de} por ${anios} años`,
  dejar: (que: string) => `dejar ${que}`,
  vasallaje: (c: string) => `los ${c} serán nuestros vasallos`,
  matrimonio: (a: string, b: string) => `boda de ${a} con ${b}`,
  pagamos: "pagamos",
  pagan: "pagan",
  nuestra: "nuestra",
  suya: "suya",
} as const;

export const bienesTexto = (piedra: number, mineral: number): string => {
  const p: string[] = [];
  if (piedra > 0) p.push(`${piedra} de piedra`);
  if (mineral > 0) p.push(`${mineral} de mineral`);
  return p.length ? p.join(" y ") : "nada";
};

export const COMPRA = {
  hecho: (c: string, de: number, a: number) => `Regalo de paz a los ${c}: sus ganas bajan de ${de} a ${a}.`,
  noAlcanza: (c: string) => `No hay piedra ni mineral para un regalo a los ${c}.`,
  sangre: "La sangre no se paga del todo: baja, pero no se borra.",
  cronica: (c: string, l: string) => `Le mandamos a los ${c} un regalo de paz: ${l}.`,
} as const;

export const PRENDA = {
  va: (n: string, c: string, anios: number) => `${n} se va a vivir con los ${c} por ${anios} años, como prenda de paz.`,
  llega: (n: string, c: string) => `${n}, de los ${c}, viene a vivir con nosotros como prenda de paz.`,
  vuelve: (n: string, c: string) => `${n} volvió de vivir con los ${c}: habla su lengua y sabe sus costumbres.`,
  seVa: (n: string, c: string) => `${n} vuelve con los ${c}: se cumplió el plazo de la prenda.`,
  enPeligro: (n: string, c: string) => `${n} vive con los ${c}, que están en guerra con nosotros.`,
  sinJoven: "No hay un joven que pueda ir como prenda.",
  /** Asalto a cabos: el nuestro que quedó atrás herido vuelve al cumplirse el plazo. */
  vuelveCautivo: (n: string, c: string) => `${n} volvió: los ${c} lo tuvieron desde el asalto y ya está sano.`,
  cronica: (n: string, c: string) => `${n} fue como prenda de paz con los ${c}.`,
} as const;

export const MATRIMONIO = {
  titulo: (c: string) => `Una boda con los ${c}`,
  texto: (c: string, n: string, otro: string) => `Los ${c} ofrecen a ${otro} para casarse con ${n}: ataría a los dos pueblos.`,
  si: "Que se casen",
  no: "No",
  causa: (c: string) => `Confianza alta con los ${c} y alguien sin pareja aquí.`,
  hecho: (a: string, b: string, c: string) => `${a} se casa con ${b}, de los ${c}: los dos pueblos quedan atados.`,
  noSe: (c: string) => `No se puede: hace falta confianza alta con los ${c} y alguien sin pareja.`,
} as const;

export const TRIBUTO = {
  pagamos: (c: string, l: string) => `Pagamos el tributo a los ${c}: ${l}.`,
  pagan: (c: string, l: string) => `Los ${c} pagan su tributo: ${l}.`,
  noAlcanza: (c: string) => `No alcanzó para el tributo a los ${c}: lo toman como agravio.`,
  pensamiento: (c: string) => `Pagamos a los ${c}`,
} as const;

export const CANSANCIO = {
  pensamiento: "Estamos cansados de la guerra",
  linea: (c: string) => `La guerra con los ${c} pesa: la gente está cansada.`,
} as const;

export const CHOQUE = {
  cronica: (c: string, quien: string, nuestros: number, suyos: number) =>
    `Choque con los ${c}: ${quien}. Caídos nuestros: ${nuestros}; suyos: ${suyos}.`,
  ceden: "cedieron ellos",
  cedemos: "nos replegamos",
  nadie: "nadie cedió",
  sinDefensa: "Cerramos como pudimos: se llevaron lo de afuera",
} as const;
