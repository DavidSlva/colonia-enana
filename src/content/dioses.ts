/**
 * "Magia y dioses" (tramo MD0): los textos de los dioses despiertos por esfera, las cartas de la escalera de actos y
 * lo desquiciado (antojos, celos, regalos de doble filo, tomar partido). Solo datos; los usan MD1 (dioses), MD3
 * (profanación) y MD5 (panel y cartas). Fichas y reglas en docs/diseno.md, "Magia y dioses", "Las diez esferas como
 * dios". Límites de LIMITES (content/types.ts); variables: {dios} (nombre), {d} (días), {ofensa}, {castigo},
 * {a.nombre} (quien lo hizo o lo pidió), {lugar}.
 */
import type { Esfera } from "./types";

export interface DiosEsferaDef {
  esfera: Esfera;
  /** Lo que lo ofende, en una línea para el panel (≤ causa). */
  ofensa: string;
  /** Lo que dice la tarjeta antes del toque de una orden que ofende (≤ causa). */
  ofensaTarjeta: string;
  /** El favor (acotado): nombre (≤ título) y qué hace (≤ texto). */
  favor: { nombre: string; texto: string };
  /** El castigo espejo: nombre (≤ título), qué hace (≤ texto) y lo que se dice en el aviso (≤ causa). */
  castigo: { nombre: string; texto: string; aviso: string };
  /** La señal: algo que se ve, sin efecto (≤ causa). */
  senal: string;
  /** El milagro de la súplica (≤ título y ≤ texto). */
  milagro: { nombre: string; texto: string };
  /** Las dos salidas del aviso además de "Dejarlo" (≤ opción): la ofrenda que pide y deshacer la causa. */
  expiar: string;
  arreglar: string;
  /** El regalo de doble filo del dios generoso (≤ causa). */
  dobleFilo: string;
}

export const DIOS_ESFERAS: Readonly<Record<Esfera, DiosEsferaDef>> = {
  piedra: {
    esfera: "piedra",
    ofensa: "Que se demuela lo pulido o lo grabado.",
    ofensaTarjeta: "Ofende a {dios}: es una pared pulida o grabada.",
    favor: { nombre: "La veta que se muestra", texto: "Una veta a doce casillas de lo cavado queda a la vista, con su material." },
    castigo: { nombre: "La roca que se cierra", texto: "La sala de la ofensa se llena de grietas. Si nadie expía, una casilla cae; el aviso saca a todos de abajo.", aviso: "la roca se cerrará sobre la sala" },
    senal: "La pared del altar late de su color.",
    milagro: { nombre: "El techo que no cae", texto: "Hoy no se derrumba nada en la colonia: la roca se sostiene sola." },
    expiar: "Ofrendar piedra pulida",
    arreglar: "Volver a pulir lo demolido",
    dobleFilo: "La veta que mostró pasa justo debajo de una cuenca.",
  },
  fuego: {
    esfera: "fuego",
    ofensa: "Que se deje morir la hoguera del clan.",
    ofensaTarjeta: "Ofende a {dios}: la hoguera del clan se apagaría.",
    favor: { nombre: "La brasa que no se apaga", texto: "La hoguera aguanta una noche entera sin leña." },
    castigo: { nombre: "El fuego que no prende", texto: "Un día entero sin poder encender la hoguera: se come frío, como cuando falta leña.", aviso: "la hoguera no prenderá un día" },
    senal: "Las llamas se ponen azules un momento.",
    milagro: { nombre: "El fuego doble", texto: "En el invierno más duro, la hoguera calienta como dos." },
    expiar: "Ofrendar leña buena",
    arreglar: "Volver a encender la hoguera",
    dobleFilo: "La brasa que no se apaga prendió la leña acopiada.",
  },
  muerte: {
    esfera: "muerte",
    ofensa: "Muertos sin tumba más de tres días, o enterrados sin despedida.",
    ofensaTarjeta: "Ofende a {dios}: un muerto quedaría sin despedida.",
    favor: { nombre: "El buen morir", texto: "El duelo pesa la mitad a quienes lloran a sus muertos." },
    castigo: { nombre: "Los muertos inquietos", texto: "Todos tienen pesadillas tres noches seguidas.", aviso: "los muertos no dejarán dormir" },
    senal: "Los sonidos del lugar bajan hasta el silencio.",
    milagro: { nombre: "El que no se va", texto: "Un herido de muerte vive. Una sola vez." },
    expiar: "Ofrendar un cuenco de comida",
    arreglar: "Enterrar con despedida",
    dobleFilo: "El herido que vivió ahora habla con los muertos de noche.",
  },
  profundidad: {
    esfera: "profundidad",
    ofensa: "Que alguien cave solo bajo el nivel seis.",
    ofensaTarjeta: "Ofende a {dios}: cavaría solo en lo hondo.",
    favor: { nombre: "Lo que se muestra abajo", texto: "Una caverna o una veta honda queda marcada en el mapa." },
    castigo: { nombre: "El aire que pesa", texto: "El aire se vicia en la galería de la ofensa, con su aviso de siempre.", aviso: "el aire pesará en la galería" },
    senal: "Un eco contesta desde abajo.",
    milagro: { nombre: "El camino al agua", texto: "En la sequía, muestra el camino a una caverna con agua." },
    expiar: "Ofrendar mineral",
    arreglar: "Cavar de a dos en lo hondo",
    dobleFilo: "La caverna que mostró no estaba vacía.",
  },
  agua: {
    esfera: "agua",
    ofensa: "Ensuciar el agua de beber: tina, tumba o desagüe junto a una cuenca.",
    ofensaTarjeta: "Ofende a {dios}: ensuciaría el agua de beber.",
    favor: { nombre: "El agua que vuelve", texto: "Una cuenca no baja de la mitad en la sequía, una estación." },
    castigo: { nombre: "El pozo agrio", texto: "Un pozo no se puede beber tres días: la ronda del agua aprieta.", aviso: "el pozo se pondrá agrio" },
    senal: "Gotas que caen hacia arriba.",
    milagro: { nombre: "La crecida quieta", texto: "Una crecida que iba a anegar se queda en la vega." },
    expiar: "Ofrendar un cántaro limpio",
    arreglar: "Quitar lo que ensucia el agua",
    dobleFilo: "Le dio tanta agua a la cuenca que la vega se anegó.",
  },
  hongos: {
    esfera: "hongos",
    ofensa: "Arrancar un huerto entero o comerse la semilla.",
    ofensaTarjeta: "Ofende a {dios}: se pierde un huerto entero o su semilla.",
    favor: { nombre: "El bancal bendecido", texto: "Una peste retrocede una etapa, o la cama vieja aguanta una cosecha más." },
    castigo: { nombre: "La peste que llega", texto: "Una peste del catálogo cae en un bancal, con su señal de siempre.", aviso: "una peste llegará al bancal" },
    senal: "Las esporas brillan en la oscuridad.",
    milagro: { nombre: "Los bancales limpios", texto: "Todos los bancales con peste retroceden una etapa." },
    expiar: "Ofrendar la primera cosecha",
    arreglar: "Volver a sembrar",
    dobleFilo: "El bancal bendecido creció tanto que tapa el pasillo.",
  },
  oscuridad: {
    esfera: "oscuridad",
    ofensa: "Matar una criatura de lo oscuro que no atacó.",
    ofensaTarjeta: "Ofende a {dios}: esa criatura de lo oscuro no atacó.",
    favor: { nombre: "La oscuridad que esconde", texto: "En una huida, las fieras y las bestias pierden el rastro de los que huyen." },
    castigo: { nombre: "El que se pierde", texto: "Alguien se pierde un día en las galerías y vuelve.", aviso: "alguien se perderá en las galerías" },
    senal: "Las antorchas bajan solas.",
    milagro: { nombre: "La noche que tapa", texto: "Ante una bestia, la colonia entera se esconde una noche." },
    expiar: "Ofrendar una antorcha apagada",
    arreglar: "Enterrar a la criatura",
    dobleFilo: "Escondió tan bien a uno que no lo encuentran.",
  },
  cielo: {
    esfera: "cielo",
    ofensa: "Dormir arriba sin techo.",
    ofensaTarjeta: "Ofende a {dios}: dormirían arriba sin techo.",
    favor: { nombre: "El cielo que avisa", texto: "Los avisos de tormenta, helada y crecida llegan tres días antes." },
    castigo: { nombre: "El rayo seco", texto: "Un rayo seco o una helada temprana cae en la superficie, con su aviso.", aviso: "caerá un rayo seco arriba" },
    senal: "Una nube quieta sobre la entrada.",
    milagro: { nombre: "La tormenta que no llega", texto: "Una tormenta que venía se va por otro lado." },
    expiar: "Ofrendar plumas",
    arreglar: "Techar donde duermen",
    dobleFilo: "Avisa tanto que nadie quiere salir.",
  },
  montana: {
    esfera: "montana",
    ofensa: "Cavar de noche.",
    ofensaTarjeta: "Ofende a {dios}: cavarían de noche.",
    favor: { nombre: "La montaña quieta", texto: "Un temblor pasa y no tira nada." },
    castigo: { nombre: "El temblor", texto: "Se abren grietas en la sala cavada de noche, como cuando la roca se cierra.", aviso: "temblará la sala cavada de noche" },
    senal: "Un temblor chico que no rompe nada.",
    milagro: { nombre: "La grieta que se cierra", texto: "Se cierra una grieta hacia el agua que ya empezaba a abrirse." },
    expiar: "Ofrendar un pico",
    arreglar: "Parar de cavar de noche",
    dobleFilo: "La montaña quedó tan quieta que nadie oye venir lo que viene.",
  },
  sueno: {
    esfera: "sueno",
    ofensa: "Despertar a quien duerme para mandarlo a trabajar.",
    ofensaTarjeta: "Ofende a {dios}: despertaría a quien duerme.",
    favor: { nombre: "El sueño que dice", texto: "El próximo suceso grande se anuncia en un sueño, cinco días antes." },
    castigo: { nombre: "Las noches sin sueño", texto: "Todos descansan peor tres noches.", aviso: "nadie dormirá bien tres noches" },
    senal: "Polillas sobre las camas.",
    milagro: { nombre: "El sueño que resuelve", texto: "Un sueño adelanta un tercio una línea de indagación." },
    expiar: "Ofrendar una manta",
    arreglar: "Dejarlos dormir",
    dobleFilo: "El sueño que dijo lo que viene asustó a todos.",
  },
};

/** Cartas y textos de la escalera (≤ título para `titulo`, ≤ texto para `texto`, ≤ opción para las opciones). */
export const CARTAS_DIOSES = {
  panel: "Dioses y espíritus",
  despierta: { titulo: "La roca late", texto: "{dios} despertó. Lo sostienen sus creyentes y su altar. Lo ofende: {ofensa}" },
  aviso: { titulo: "{dios} está ofendido", texto: "{ofensa}. Si sigue así, {castigo} en {d} días." },
  opciones: { expiar: "Expiar", arreglar: "Arreglarlo", dejar: "Dejarlo" },
  castigo: { titulo: "Obra de {dios}", texto: "{dios} se cobró la ofensa: {ofensa}." },
  favor: { titulo: "Obra de {dios}", texto: "{dios} dio lo suyo." },
  suplica: { titulo: "Pedirle a {dios}", texto: "En la crisis, se le puede pedir un milagro. El precio es un voto grande." },
  noResponde: "{dios} no responde: {ofensa}.",
  sinPoder: "{dios} no tiene fuerza para eso: le faltan creyentes.",
  duerme: { titulo: "{dios} se durmió", texto: "Nadie le reza desde hace años. Su altar se enfría y vuelve a ser espíritu." },
  olvidado: { titulo: "Volver a encender su altar", texto: "El dios del santuario puede despertar como dios de la colonia, con la memoria de cómo cayó su pueblo." },
  voto: "Prometimos a {dios}: {que}. Quedan {d} días.",
  votoRoto: "Se rompió la promesa a {dios}: {que}.",
  /** La línea honesta de un evento natural con un dios despierto (la causa natural primero). */
  natural: "Los creyentes lo leen como señal de {dios}.",
  marca: "Obra de {dios}",
  ordenTuya: "Lo hizo {a.nombre} por orden tuya.",
} as const;

/** Renglones del poder (≤ causa). */
export const PODER_TEXTOS = {
  creyentes: "{n} creyentes",
  altar: "Altar",
  templo: "Templo",
  reliquias: "Reliquias consagradas",
  relatos: "Relatos suyos que se cuentan",
  ciudad: "Nadie le reza en {lugar}",
} as const;

/** Lo desquiciado: antojos del caprichoso (≤ causa). Salen del estado real; el motor (MD1) elige el que cabe. */
export const ANTOJOS: readonly { id: string; texto: string }[] = [
  { id: "canto", texto: "{dios} quiso oír otra vez el canto de {a.nombre}." },
  { id: "pozo_color", texto: "{dios} cambió el color del agua del pozo una estación." },
  { id: "velar", texto: "{dios} se llevó a {a.nombre} a velar tres noches." },
  { id: "setas_cama", texto: "{dios} hizo crecer setas en la cama de {a.nombre}." },
  { id: "piedra_canta", texto: "{dios} hizo cantar una piedra del altar toda una noche." },
  { id: "polillas", texto: "{dios} mandó polillas a seguir a {a.nombre} adonde vaya." },
];

/** Lo que se cobra el celoso cuando otro dios recibe una ofrenda grande (≤ causa). Nunca daña la vida. */
export const CELOS: readonly { id: string; texto: string }[] = [
  { id: "vasija", texto: "Le dan a {otro} lo que me deben: {dios} rompió una vasija de su altar." },
  { id: "noche", texto: "Le dan a {otro} lo que me deben: {a.nombre} no durmió en toda la noche." },
  { id: "humo", texto: "Le dan a {otro} lo que me deben: el humo de {dios} tapó el altar del otro." },
];

/** Cuando un dios toma partido (poder ≥ PODER_PARTIDO) en un pleito, una sucesión o un cisma (≤ causa). */
export const PARTIDO = {
  pleito: "{dios} favoreció a {a.nombre} en el pleito. El otro bando lo llama trampa.",
  sucesion: "{dios} se puso del lado de {a.nombre} en la sucesión.",
  cisma: "{dios} habló por boca de {a.nombre}: el credo apartado lo oyó como amenaza.",
  hijo: "{dios} bendijo al hijo de {a.nombre} y no al de {b.nombre}.",
} as const;

/** Profanaciones (MD3): qué se dice antes del toque (≤ causa). */
export const PROFANACIONES = {
  altar: "Quitar el altar sin rito de despedida ofende a {dios}.",
  reliquia: "Llevarse {cosa} ofende a {dios}, la de los de antes.",
  templo: "Matar en el templo ofende a {dios}.",
  vender: "Vender una reliquia consagrada ofende a {dios}.",
  sierva: "Es sierva de {dios}: matarla es profanación.",
} as const;
