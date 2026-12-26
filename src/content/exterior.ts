/**
 * Fase 8: textos del mundo exterior (src/core/exterior): lo que pasa fuera, los rumores con quién los trajo, la hueste,
 * los refugiados y los pedidos de ayuda. Diseño: docs/diseno.md, "Fase 8: mundo exterior y director". Textos propios.
 * Topes de las cartas: título 32, texto 230, causa 120 letras.
 */
import { aPasado } from "./voz";

/** Clases de hecho de fuera (se guardan: agregar al final). */
export const enum Clase {
  Guerra = 0,
  Peste = 1,
  Hambruna = 2,
  Hueste = 3,
  /** Fase 8e (criaturas, C0): una Grande arrasa una aldea de un clan (con refugiados posibles). Lo crea C4. */
  Bestia = 4,
  /** MD6 (magia y dioses): el dios despierto de un clan grande y viejo obra algo (castigo o bendición). Sin muertos. */
  Dios = 5,
  /** Ciudades vecinas, parte 1: algo cambió en la ciudad de un clan (pasó de era, se quebró, cayó, la volvieron a poblar). Sin muertos. */
  Ciudad = 6,
}

export const CLASE_ID = ["guerra", "peste", "hambruna", "hueste", "bestia", "dios", "ciudad"] as const;
/** Signo de cada clase en el mapa y en la lista (se lee sin color). */
export const CLASE_ICONO = ["⚔", "☠", "∅", "⚑", "Ѡ", "✶", "⌂"] as const;

/** Por qué pasó (se guarda como texto corto: agregar al final). */
export type Causa = "codicia" | "rencor" | "agravio" | "hacinamiento" | "contagio" | "invierno" | "guerra" | "bestia" | "fe" | "sequia" | "hambre" | "ciudad";

/** Quién trae la noticia (se guarda: agregar al final). */
export const enum Portador {
  Caravana = 0,
  Mercaderes = 1,
  Viajeros = 2,
  Boca = 3,
  Huyen = 4,
  Ladera = 5,
}

export const BIOMA_DURO: Readonly<Record<number, string>> = { 2: "la tundra", 3: "el desierto", 5: "la montaña" };

export const CAUSA = {
  codicia: (a: string, b: string) => `codicia: a los ${a} les falta tierra y los ${b} son menos`,
  codiciaNos: (a: string) => `codicia: los ${a} viven apiñados y saben que aquí sobra`,
  rencor: (cx: string) => `un rencor viejo: ${cx}`,
  agravio: (cx: string, anio: number) => `agravio: ${cx} (año ${anio})`,
  hacinamiento: () => "el hacinamiento: viven más de los que su tierra sostiene",
  contagio: (de: string) => `contagio: se les pegó de los ${de}`,
  invierno: (bioma: string) => `el invierno en ${bioma} con muchas bocas`,
  guerra: (con: string) => `la guerra con los ${con}, que les quemó lo guardado`,
  /** Lo que deja una guerra en el que la sufrió (rencor contra el que atacó). */
  rencorGuerra: (a: string, anio: number) => `los ${a} les hicieron la guerra en el año ${anio}`,
  /** Lo que deja un saqueo en la colonia. */
  rencorSaqueo: (anio: number) => `se llevaron nuestra piedra en el año ${anio}`,
};

/** El hecho dicho como verdad (crónica y "lo que de verdad pasó"). `n` = cuántos. */
export function hechoTexto(k: Clase, a: string, b: string, n: number, q?: string): string {
  if (k === Clase.Dios) return q ?? `el dios del clan ${a} obró algo`;
  if (k === Clase.Ciudad) return q ?? `algo cambió en la ciudad de los ${a}`;
  if (k === Clase.Guerra) return `los ${a} y los ${b} pelean (unos ${n} muertos)`;
  if (k === Clase.Peste) return `una peste mata a unos ${n} en el clan ${a}`;
  if (k === Clase.Hambruna) return `hay hambre en el clan ${a} (unos ${n} muertos)`;
  if (k === Clase.Bestia) return `una bestia arrasa una aldea del clan ${a} (unos ${n} muertos)`;
  return `una hueste del clan ${a}, unos ${n}, marcha hacia aquí`;
}

export function portadorTexto(q: Portador, clan: string): string {
  switch (q) {
    case Portador.Caravana:
      return "los nuestros, de la caravana";
    case Portador.Mercaderes:
      return `mercaderes del clan ${clan}`;
    case Portador.Viajeros:
      return `viajeros del clan ${clan}`;
    case Portador.Huyen:
      return `los que huyen del clan ${clan}`;
    case Portador.Ladera:
      return "los que miran desde la ladera";
    default:
      return "de boca en boca: pastores y cazadores";
  }
}

const dias = (n: number) => (n <= 1 ? "1 día" : `${n} días`);
export { dias as diasTexto };

/** Línea del rumor en la lista del mapa y en el registro. */
export function rumorLinea(o: {
  k: Clase;
  a: string;
  b: string;
  n: number;
  causa: string | null;
  portador: string;
  haceDias: number;
  distancia: number;
  deOidas: boolean;
  /** MD6: lo que hizo un dios (Clase.Dios). */
  q?: string;
}): string {
  const que = hechoTexto(o.k, o.a, o.b, o.n, o.q) + (o.deOidas ? " (de oídas)" : "");
  const por = o.causa ? `, por ${o.causa}` : ", no se sabe por qué";
  const cuando = o.haceDias <= 0 ? "hoy" : `hace ${dias(o.haceDias)}`;
  const lejos = o.distancia <= 1 ? "a un día" : `a unos ${dias(o.distancia)}`;
  return `Se dice que ${que}${por}. Lo trajeron ${o.portador} ${cuando}; pasó ${lejos} de camino.`;
}

export const RUMOR = {
  /** Registro: una línea corta al oír algo nuevo. */
  oido: (que: string, portador: string) => `Se dice que ${que} (lo trajeron ${portador}).`,
  mejor: (que: string) => `Se supo mejor: ${que}.`,
  cronica: (que: string, portador: string) => `Llegó el rumor de que ${aPasado(que)}; lo trajeron ${portador}.`,
  caravana: (que: string) => `Vimos que ${que}.`,
};

export const HUESTE = {
  avisoTitulo: "Se acerca una hueste",
  avisoTexto: (clan: string, n: number, dias: number, piedra: number, mineral: number) =>
    `Dicen que una hueste del clan ${clan}, unos ${n}, viene hacia aquí. Llegaría en unos ${dias} días y pedirá ${piedra} 🪨 y ${mineral} ⛏️. Se puede salir con un regalo o esperarlos.`,
  avisoCausa: (causa: string, portador: string) => `Por ${causa}. Lo trajeron ${portador}.`,
  esperar: "Esperarlos",
  regalo: (piedra: number, mineral: number) => `Salir con un regalo (${piedra} 🪨, ${mineral} ⛏️)`,
  regaloHecho: (clan: string) => `Salimos al camino con un regalo y la hueste del clan ${clan} se volvió.`,
  regaloNoAlcanza: (clan: string) => `No había con qué hacer el regalo: la hueste del clan ${clan} sigue su marcha.`,
  esperan: (clan: string) => `Esperamos a la hueste del clan ${clan}.`,
  vista: (clan: string) => `Desde la ladera se ven los fuegos de la hueste del clan ${clan}: está a dos días.`,
  llegaTitulo: "La hueste acampa a la vista",
  llegaTexto: (clan: string, n: number, piedra: number, mineral: number) =>
    `Unos ${n} del clan ${clan} acampan junto a la colonia. Piden ${piedra} 🪨 y ${mineral} ⛏️. Si no se les da, se llevarán lo que encuentren afuera.`,
  llegaCausa: (causa: string) => `Vinieron por ${causa}.`,
  dar: "Darles lo que piden",
  negar: "No darles nada",
  dado: (clan: string, piedra: number, mineral: number) => `Le dimos a la hueste del clan ${clan} ${piedra} 🪨 y ${mineral} ⛏️; levantaron el campo.`,
  saqueo: (clan: string, piedra: number, mineral: number) => `La hueste del clan ${clan} se llevó por la fuerza ${piedra} 🪨 y ${mineral} ⛏️.`,
  herido: (quien: string) => `${quien} quiso cerrarles el paso y salió herido.`,
  deshecha: (clan: string) => `La hueste del clan ${clan} se deshizo en el camino.`,
  cronicaLlega: (clan: string, causa: string) => `Llegó a la colonia una hueste del clan ${clan}, por ${causa}.`,
};

export const REFUGIO = {
  titulo: (clan: string) => `Refugiados del clan ${clan}`,
  texto: (n: number, clan: string, de: string) =>
    `${n === 1 ? "Llega una persona" : `Llegan ${n}`} del clan ${clan} con lo puesto. Huyen ${de}. Piden quedarse; cada boca come.`,
  causa: (de: string, causa: string) => `Huyen ${de}${causa ? `, que empezó por ${causa}` : ""}.`,
  recibir: "Recibirlos",
  seguir: "Que sigan su camino",
  siguen: (clan: string) => `Los refugiados del clan ${clan} siguieron su camino.`,
  pasan: (clan: string) => `Pasaron refugiados del clan ${clan}, pero no nos sobra comida y siguieron de largo.`,
  cronica: (n: number, clan: string, de: string) => `Recibimos a ${n} refugiados del clan ${clan}, que huían ${de}.`,
};

export const AYUDA = {
  titulo: (clan: string) => `El clan ${clan} pide ayuda`,
  texto: (clan: string, de: string, comida: number, queda: number) =>
    `Un mensajero del clan ${clan} cuenta que ${de}. Piden ${comida} 🍄. Si se manda, quedan ${queda} en el almacén.`,
  causa: (rel: string) => `La relación con ellos es «${rel}» y la pasan mal de verdad.`,
  no: "No podemos ahora",
  si: (comida: number) => `Mandarles ${comida} 🍄`,
  dado: (clan: string) => `Mandamos comida al clan ${clan}. No lo van a olvidar.`,
  negado: (clan: string) => `No mandamos nada al clan ${clan}.`,
  sinSobra: (clan: string) => `El clan ${clan} pidió ayuda, pero no nos sobra comida.`,
  cronica: (clan: string) => `Mandamos comida al clan ${clan}, que pasaba hambre.`,
};

/** Lo que dice el mensajero del pedido, según la clase del hecho. */
export function pedidoDe(k: Clase, otro: string): string {
  if (k === Clase.Guerra) return `pelean con los ${otro} y no pueden cosechar`;
  if (k === Clase.Peste) return "una peste les tiene a medio clan en cama";
  return "el hambre les está llevando a los viejos y a los niños";
}

/** De qué huyen los refugiados (con su "de"). */
export function huyenDe(k: Clase, otro: string): string {
  if (k === Clase.Guerra) return `de la guerra con los ${otro}`;
  return "del hambre";
}
