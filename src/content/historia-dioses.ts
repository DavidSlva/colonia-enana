/**
 * Textos de MD6 (magia y dioses, "El mundo"): los dioses de la historia previa, sus santuarios en las ruinas, los dioses
 * de los clanes que llegan como rumor y la profanación de lo consagrado. Propios; nada copiado.
 * Reciben nombres ya escritos (dioses, pueblos, lugares) y devuelven frases.
 */
import type { Esfera } from "./types";

/** Lo que hace un dios en la leyenda de su pueblo (pasado, sin sujeto). */
export const MILAGRO_BATALLA: Readonly<Record<Esfera, string>> = {
  piedra: "cerró un paso de roca detrás de ellos",
  fuego: "encendió el pasto bajo los pies de sus enemigos",
  muerte: "les mostró en sueños dónde dormían sus enemigos",
  profundidad: "les abrió un túnel por debajo del muro",
  agua: "hizo crecer el río entre ellos y sus enemigos",
  hongos: "hizo que el moho comiera las cuerdas de los arcos enemigos",
  oscuridad: "les tapó la luna la noche de la batalla",
  cielo: "mandó una niebla que los escondió",
  montana: "soltó una ladera sobre el camino enemigo",
  sueno: "les dio el sueño a los centinelas del otro lado",
  fragua: "les forjó armas en una noche",
  juramento: "hizo que el enemigo cumpliera su palabra",
  oficio: "les dio la mano firme en la pelea",
  letra: "les escribió en el cielo dónde atacar",
};

export const MILAGRO_SABER: Readonly<Record<Esfera, string>> = {
  piedra: "se lo enseñó golpeando una pared por dentro",
  fuego: "se lo mostró en la forma de una llama",
  muerte: "se lo dijo un muerto en su tumba",
  profundidad: "se lo enseñó en lo más hondo de una cueva",
  agua: "lo dejó escrito en el barro de la orilla",
  hongos: "se lo mostró en un corro de setas",
  oscuridad: "se lo susurró en una noche sin fuego",
  cielo: "lo dibujó con un rayo",
  montana: "se lo enseñó con un temblor",
  sueno: "se lo dio en un sueño",
  fragua: "se lo enseñó en las chispas del horno",
  juramento: "se lo hizo jurar antes de dárselo",
  oficio: "se lo pasó de maestro a aprendiz",
  letra: "se lo dejó escrito en una piedra",
};

/** Lo que un dios despierto de un clan hace hoy (rumores de la 8c). Castigo: a quien su clan guarda rencor. */
export const CASTIGO_CLAN: Readonly<Record<Esfera, string>> = {
  piedra: "les hundió una mina",
  fuego: "les quemó lo guardado",
  muerte: "les dejó sin un anciano cada luna",
  profundidad: "les secó los pozos",
  agua: "les secó el río",
  hongos: "les pudrió la cosecha",
  oscuridad: "les apagó los fuegos una semana",
  cielo: "les mandó granizo",
  montana: "les tiró una ladera encima del camino",
  sueno: "no los deja dormir",
  fragua: "les rajó los hornos",
  juramento: "les hizo romper sus tratos",
  oficio: "les quebró las herramientas",
  letra: "les borró lo escrito",
};

export const BENDICION_CLAN: Readonly<Record<Esfera, string>> = {
  piedra: "les abrió una veta nueva",
  fuego: "les guardó el fuego en el invierno más largo",
  muerte: "les devolvió sanos a los que cayeron enfermos",
  profundidad: "les mostró una cueva seca y honda",
  agua: "les llenó los pozos en plena sequía",
  hongos: "les dio setas donde no había",
  oscuridad: "los escondió de una hueste",
  cielo: "les trajo lluvia a tiempo",
  montana: "les calmó la montaña",
  sueno: "les mandó sueños que dicen dónde cazar",
  fragua: "les dio metal limpio",
  juramento: "les sostuvo los tratos",
  oficio: "les dio buenos maestros",
  letra: "les dio quien lea",
};

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** "la diosa" o "el dios" según el epíteto ("la Madre…", "el Viejo…"). */
export const quienEs = (epiteto: string) => (/^la /i.test(epiteto) ? "la diosa" : "el dios");

/** "de la piedra", "del fuego" (contrae "de el"). */
const de = (label: string) => (label.startsWith("el ") ? `del ${label.slice(3)}` : `de ${label}`);
/** "lo" o "la" según el epíteto. */
const loLa = (epiteto: string) => (/^la /i.test(epiteto) ? "la" : "lo");

export const DIOSES_ANTES = {
  /** Línea de un dios en "Lo que pasó antes". */
  linea: (nombre: string, epiteto: string, pueblo: string, esfera: string, vive: boolean, hace: number | null, clan: string | null) =>
    vive
      ? `${nombre}, ${epiteto}: ${quienEs(epiteto)} ${de(esfera)} de los ${pueblo}. Sigue: es el espíritu del clan ${clan ?? pueblo}.`
      : `${nombre}, ${epiteto}: ${quienEs(epiteto)} ${de(esfera)} de los ${pueblo}. Nadie ${loLa(epiteto)} honra desde que cayeron${hace !== null ? `, hace ${hace} años` : ""}.`,
  templo: (pueblo: string, nombre: string, sitio: string) => `los ${pueblo} alzaron a ${nombre} su santuario de ${sitio}`,
  profanacion: (otro: string, nombre: string, sitio: string) => `los ${otro} tomaron el santuario de ${nombre} en ${sitio} y tumbaron su altar`,
  milagroBatalla: (nombre: string, pueblo: string, que: string) => `dicen que ${nombre} ${que} y los ${pueblo} vencieron`,
  milagroSaber: (nombre: string, pueblo: string, saber: string, como: string) => `dicen que los ${pueblo} aprendieron ${saber} porque ${nombre} ${como}`,
  hace: (anios: number, t: string) => `Hace ${anios} años: ${cap(t)}.`,
  /** La ficha de una ruina que fue santuario. */
  ruina: (nombre: string, epiteto: string, olvidado: boolean) => `Santuario de ${nombre}, ${epiteto}${olvidado ? `: su altar está caído y nadie ${loLa(epiteto)} honra` : ""}`,
  casilla: (nombre: string, epiteto: string) => ` Era el santuario de ${nombre}, ${epiteto}; su altar está caído.`,
  /** Al 60 % del estudio: el mito entra en la tradición. */
  mitoTitulo: (nombre: string) => `El mito de ${nombre}`,
  mitoTexto: (nombre: string, epiteto: string, pueblo: string, forma: string, ruina: string) =>
    `En las piedras de ${ruina} se lee a ${nombre}, ${epiteto}: los ${pueblo} ${loLa(epiteto)} veían como ${forma}.`,
  mitoCronica: (nombre: string, epiteto: string, ruina: string, pueblo: string) => `Estudiando ${ruina} se supo el mito de ${nombre}, ${quienEs(epiteto)} de los ${pueblo}.`,
  mitoCorto: (nombre: string) => `${nombre} cuidaba a los de antes`,
};

/** Lo consagrado de un santuario: la carta que avisa ANTES de llevárselo (cimiento 16). */
export const SANTUARIO = {
  titulo: (nombre: string) => `Consagrado a ${nombre}`.slice(0, 32),
  texto: (art: string, que: string, sitio: string, dios: string, epiteto: string, pueblo: string) =>
    `En el altar caído de ${sitio} quedó ${art}, ${que}. Está consagrado a ${dios}, ${epiteto}, ${quienEs(epiteto)} de los ${pueblo}.`,
  avisoOlvidado: (dios: string, epiteto: string) => `⚠ Llevárselo ofende a ${dios}, ${/^la /i.test(epiteto) ? "la" : "el"} de los de antes. Nadie vivo ${loLa(epiteto)} honra hoy.`,
  avisoClan: (dios: string, epiteto: string, clanes: string) => `⚠ Llevárselo ofende a ${dios}: los ${clanes} ${loLa(epiteto)} honran todavía y lo tomarán como profanación.`,
  dejar: "Dejarlo en su altar",
  llevar: "Llevárnoslo",
  dejado: (art: string, dios: string) => `Dejamos ${art} en el altar de ${dios}.`,
  cronica: (art: string, sitio: string, dios: string) => `Nos llevamos ${art} del santuario de ${dios} en ${sitio}: es una profanación.`,
  agravio: (art: string, dios: string) => `nos llevamos ${art} del santuario de ${dios}`,
  fe: (dios: string, art: string) => `${dios} pide ${art}, que nos llevamos de su santuario.`,
};

/** Los dioses de los clanes vivos (8c): el rumor y su causa. */
export const DIOS_CLAN = {
  castigo: (dios: string, epiteto: string, a: string, que: string, b: string) => `${quienEs(epiteto)} de los ${a}, ${dios}, ${que} a los ${b}`,
  bendicion: (dios: string, epiteto: string, a: string, que: string) => `${quienEs(epiteto)} de los ${a}, ${dios}, ${que}`,
  causaCastigo: (cx: string) => `la fe: los suyos le piden por ${cx}`,
  causaBendicion: (anios: number) => `la fe: lo honran desde hace ${anios} años`,
  rencor: (dios: string, epiteto: string, a: string, anio: number) => `${dios}, ${quienEs(epiteto)} de los ${a}, los castigó en el año ${anio}`,
};
