/**
 * "Magia y dioses" (tramo MD0): los textos de los dioses despiertos por esfera, las cartas de la escalera de actos y
 * lo desquiciado (antojos, celos, regalos de doble filo, tomar partido). Solo datos; los usan MD1 (dioses), MD3
 * (profanación) y MD5 (panel y cartas). Fichas y reglas en docs/diseno.md, "Magia y dioses", "Las diez esferas como
 * dios". Límites de LIMITES (content/types.ts); variables: {dios} (nombre), {d} (días), {ofensa}, {castigo},
 * {a.nombre} (quien lo hizo o lo pidió), {lugar}.
 */
import type { Esfera, EsferaDeEra, EsferaDeSiempre } from "./types";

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

/** Las diez de siempre; con las de las eras (MD7, al final del archivo) forman `DIOS_ESFERAS`. */
const DIOS_ESFERAS_DIEZ: Readonly<Record<EsferaDeSiempre, DiosEsferaDef>> = {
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

// ---------------------------------------------------------------------------------------------
// MD1 (los dioses que despiertan, src/core/dioses/index.ts): lo que el motor dice además de lo de arriba.
// Variables como arriba; {n} es un número, {res} una cosa ("5 de piedra").
// ---------------------------------------------------------------------------------------------

/** Lo que cuesta expiar, por esfera (lo que pide su ofrenda): recurso del almacén y cuánto. */
type CostoExpiar = { recurso: "piedra" | "mineral" | "comida" | "lena" | "hueso" | "cuero"; n: number };
/** Las diez de siempre; con las de las eras (MD7, al final) forman `EXPIAR_COSTO`. */
const EXPIAR_COSTO_DIEZ: Readonly<Record<EsferaDeSiempre, CostoExpiar>> = {
  piedra: { recurso: "piedra", n: 6 },
  fuego: { recurso: "lena", n: 6 },
  muerte: { recurso: "comida", n: 4 },
  profundidad: { recurso: "mineral", n: 3 },
  agua: { recurso: "comida", n: 3 },
  hongos: { recurso: "comida", n: 6 },
  oscuridad: { recurso: "lena", n: 3 },
  cielo: { recurso: "hueso", n: 2 },
  montana: { recurso: "piedra", n: 4 },
  sueno: { recurso: "cuero", n: 2 },
};

export const RECURSO_NOMBRE: Readonly<Record<string, string>> = {
  piedra: "de piedra", mineral: "de mineral", comida: "raciones", lena: "de leña", hueso: "de hueso", cuero: "de cuero",
};

export const DIOSES_MD1 = {
  /** Carta del aviso: las líneas de debajo (≤ causa). */
  avisoCosto: "Expiar cuesta {res}. Arreglarlo es deshacer la causa. Dejarlo es aceptar el castigo.",
  avisoSinCarta: "{dios} está ofendido: {ofensa}. Lo cobrará en {d} días.",
  expiado: "Se ofrendó a {dios}: {res}. Dio la ofensa por saldada.",
  expiarNo: "No alcanza para la ofrenda a {dios}: hace falta {res}.",
  arreglando: "La colonia va a arreglarlo para {dios}: {arreglo}.",
  arreglado: "{dios} vio que se arregló: {ofensa}",
  sigue: "{dios} sigue ofendido: la causa sigue ahí.",
  dejado: "Se dejó estar. {dios} cobrará lo suyo.",
  /** Quién decidió la opción sola. */
  decideReza: "{a.nombre}, que reza por todos, eligió expiar.",
  decideVoz: "La Voz eligió por todos.",
  decideConsejo: "El consejo de los mayores decidió la expiación.",
  /** Señales con causa (≤ causa). */
  contento: "{dios} está contento: {causa}.",
  enojado: "{dios} está enojado: {causa}.",
  /** Súplica: opciones (≤ opción) y lo que queda (≤ causa). */
  suplicaSi: "Pedirle a {dios}",
  suplicaNo: "No pedir",
  suplicaPor: { hambre: "el hambre", peste: "la peste en los bancales", hueste: "la hueste a las puertas", sequia: "la sequía" } as Record<string, string>,
  suplicaTexto: "Por {crisis}, la colonia puede pedirle a {dios} un milagro. El precio es un voto: {que}.",
  suplicaDormido: "Por {crisis}, la colonia puede suplicarle a {dios}. Todavía duerme: la súplica lo acerca a despertar.",
  suplicada: "La colonia le suplicó a {dios} por {crisis}.",
  /** Votos (≤ causa). */
  votoTemplo: "un templo en un año",
  votoCosecha: "diez raciones de la primera cosecha",
  votoCumplido: "Se cumplió la promesa a {dios}: {que}.",
  /** El milagro (carta y crónica). */
  milagroTexto: "{dios} respondió a la súplica: {milagro}",
  /** Avatar. */
  avatarTitulo: "{dios} anda entre nosotros",
  avatarTexto: "{dios} tomó su forma, {forma}, y anduvo un día por la colonia. {que}",
  avatarPor: { templo: "Lo llamó su primer templo.", profanado: "Vino por su templo profanado.", era: "Vino a ver el paso de era." } as Record<string, string>,
  /** Lejanía de la fe (sociedad): "Su dios despertó" (≤ causa). */
  lejosDespierto: "su dios despertó",
  /** La línea honesta del evento natural (con un dios despierto). */
  natural: "Causa natural. Los creyentes lo leen como señal de {dios}.",
  /** Tomar partido: el ánimo (≤ etiquetaAnimo). */
  animo: {
    milagro: "Vio el milagro de {dios}",
    pesadillas: "Pesadillas: los muertos inquietos",
    sinSueno: "Noches sin sueño",
    frio: "Se comió frío: el fuego no prende",
    agrio: "El agua del pozo está agria",
    rayo: "El rayo seco asustó a todos",
    roca: "Teme que la roca se cierre",
    favor: "Siente el favor de {dios}",
    buenMorir: "El duelo pesa menos",
    buenSueno: "Durmió con buenos sueños",
    guardado: "Se siente guardado en lo oscuro",
    canto: "Cantó para {dios}",
    setas: "Setas en la cama",
    piedraCanta: "La piedra cantó toda la noche",
    polillas: "Lo siguen las polillas",
    pozoColor: "El agua cambió de color",
    celosNoche: "No durmió: celos de {dios}",
    partidoSi: "{dios} estuvo de su lado",
    partidoNo: "El dios estuvo del lado del otro",
    dobleFilo: "Un regalo con su problema",
    aire: "El aire pesa en la galería",
  },
  /** Descansos (rests): lo que dice la ficha mientras dura (≤ causa). */
  descanso: { velar: "Vela para {dios}", perdido: "Se perdió en las galerías", aire: "Salió del aire viciado" },
  /** El porqué de lo desquiciado (≤ causa). */
  porqueAntojo: "{dios} es caprichoso: se le antojó.",
  porqueCelos: "{dios} es celoso: le dieron a {otro}.",
  porqueGeneroso: "{dios} es generoso: dio de más.",
  porquePartido: "{dios} tiene fuerza para meterse: {a.nombre} es su devoto.",
  porqueFe: "{a.nombre} es quien más le reza.",
  /** El dios que se duerme y el que se pasa de credo (≤ causa). */
  pasoCredo: "Se pasaron {n} del credo de {dios}.",
  /** Lo que se ve en la luz (≤ causa): la veta que se muestra y lo de abajo. */
  vetaVista: "La veta de mineral brilla a {n} casillas del altar.",
  abajoVisto: "Abajo, a {n} casillas, se ve lo que esconde la roca.",
  nadaVisto: "{dios} buscó qué mostrar y no halló nada cerca.",
  /** "¿Por qué?" del despertar (≤ causa). */
  porqueDespierta: [
    "Es el de la doctrina: {credo}.",
    "Tiene altar desde hace {n} días.",
    "Lo sostienen {n} creyentes.",
    "Su favor llegó a {n}.",
    "La colonia le suplicó en la crisis.",
  ],
  /** El panel (≤ causa). */
  panel: {
    ofende: "Lo ofende",
    dio: "Dio",
    cobro: "Cobró",
    votos: "Votos",
    ofensas: "Ofensas pendientes",
    avisoEn: "castigo en {d} días",
    sinAviso: "sin aviso todavía",
    poder: "Poder",
    favor: "Favor",
    creyentes: "Creyentes",
    reza: "Reza por todos",
    nadieReza: "Nadie reza por todos: sin ruego ni rito de perdón, solo ofrenda o arreglo.",
    dormidos: "Los que duermen",
    despierta: "Para despertar le faltan",
    falta: { credo: "ser el de la doctrina o de un credo", altar: "altar desde hace un año", creyentes: "{n} creyentes", favor: "favor de 30 o una súplica", dias: "{n} días con todo junto" } as Record<string, string>,
  },
} as const;

// ---------------------------------------------------------------------------------------------
// MD3 (profanación, maldiciones y reliquias: src/core/dioses/maldiciones.ts y reliquias.ts). Variables como arriba;
// {mal} es el nombre de la maldición ("El Desvelado"), {pieza} el de la reliquia.
// ---------------------------------------------------------------------------------------------

/** Qué maldición echa cada esfera, la que más le cuadra (el flujo "maldicion" elige otra una vez de cada tres). */
const MALDICION_DE_ESFERA_DIEZ: Readonly<Record<EsferaDeSiempre, "desvelado" | "seco" | "mudado">> = {
  piedra: "mudado", fuego: "seco", muerte: "desvelado", profundidad: "mudado", agua: "seco",
  hongos: "seco", oscuridad: "desvelado", cielo: "desvelado", montana: "mudado", sueno: "desvelado",
};

export const MALDICIONES_MD3 = {
  /** La franja de la tarjeta, después de la ofensa de MD1 (≤ causa con ella). */
  tarjeta: "Caerá una maldición sobre quien lo haga.",
  /** Profanaciones (≤ causa). */
  profanaAltar: "Quitó el altar de {dios} sin rito de despedida.",
  profanaReliquia: "Sacó {pieza} del altar de {dios}.",
  ordenTuya: "Lo hizo por orden tuya.",
  avisada: "Se avisó antes: lo ofendía.",
  /** Carta de la maldición (título ≤ 32; texto ≤ 230; opciones ≤ 40). */
  cartaTitulo: "Maldición: {mal}",
  cartaTexto: "{dios} maldijo a {a.nombre}: {causa} {efecto} Se levanta: {levantar}",
  prometer: "Prometerle una reliquia",
  dejar: "Dejarlo así",
  /** Cómo se levanta, según la causa (≤ causa). */
  levantaAltar: "rehacer el altar de {dios} o un voto.",
  levantaReliquia: "devolver {pieza} al altar o un voto.",
  levantaLinaje: "un voto a {dios}.",
  votoReliquia: "una reliquia consagrada en un año",
  levantada: "{dios} levantó la maldición de {a.nombre}: {por}",
  levantadaTitulo: "Se levantó la maldición",
  porVoto: "se le prometió una reliquia.",
  porAltar: "se rehízo su altar.",
  porReliquia: "volvió la reliquia a su altar.",
  /** Lo que la colonia ve (≤ causa) y su carta. */
  sabidaTitulo: "La colonia lo sabe",
  sabidaTexto: "Ya no es un secreto: {a.nombre} es {mal}. {seVio} ¿Qué hace la colonia?",
  seVio: { desvelado: "Tres noches sin pegar un ojo.", seco: "Dos guisos agrios de su mano.", mudado: "Lo vieron cambiar de cuerpo en la noche." } as Record<string, string>,
  apartar: "Apartarlo",
  queSiga: "Que siga entre todos",
  apartadoSeco: "Lo apartan de la cocina y los huertos.",
  apartadoDuerme: "Duerme aparte, lejos de las camas.",
  /** Lo que se nota (ánimo ≤ etiquetaAnimo). */
  animo: {
    desvelado: "No pega un ojo: está maldito",
    malDormir: "Durmió mal: alguien no duerme",
    agrio: "El guiso salió agrio",
    mudado: "Despertó lejos, con tierra en las uñas",
    anduvo: "Algo anduvo entre las camas",
    teme: "Teme a quien está maldito",
    apartado: "Lo apartaron por la maldición",
    reliquia: "Vio la reliquia en el altar",
    maldito: "Lleva una maldición",
  },
  /** El Mudado: en qué se vuelve (≤ causa). */
  muda: "{a.nombre} se volvió {cuerpo} en la noche de {dios}.",
  fiera: "una fiera",
  /** La muerte de quien muere maldito (≤ cronica). */
  murio: "{a.nombre} murió maldito, sin rito: dicen que no descansa.",
  /** Linaje (Caótico; ≤ título y texto). */
  linajeTitulo: "Nació con la maldición",
  linajeTexto: "{a.nombre} nació con {mal}, la de su {padre}: la maldición de {dios} pasa a los hijos. Se levanta: {levantar}",
  /** Reliquias: la carta de consagrar (tres toques) y la de sacarla (el aviso). */
  consagrarTitulo: "Consagrar a {dios}",
  consagrarTexto: "Pondrían {pieza} en el altar de {dios}: sube su poder 5 y los creyentes se alegran al verla. Ya no se usa ni se da.",
  consagrarla: "Consagrarla",
  otra: "Otra pieza",
  ahoraNo: "Ahora no",
  consagrada: "{pieza} quedó consagrada a {dios}.",
  sacarTitulo: "Sacar la reliquia",
  sacarTexto: "Sacar {pieza} del altar ofende a {dios}: es profanación, y caerá una maldición sobre quien la saque ({a.nombre}).",
  sacarla: "Sacarla",
  dejarla: "Dejarla",
  perdida: "{pieza} ya no está en el altar de {dios}.",
  /** El panel y la ficha (≤ causa). */
  panel: { reliquias: "Reliquias", malditos: "Malditos", proponer: "✦ Proponer una reliquia", sacar: "Sacar", poder: "+5 de poder", levanta: "Se levanta", sabe: "La colonia lo sabe", apartado: "Apartado" },
  ficha: { maldito: "Maldito: {mal}" },
} as const;

// ---------------------------------------------------------------------------------------------
// MD7 (esferas por era: src/core/dioses/eras.ts). Las cuatro esferas nuevas como dios, lo que se dice cuando nace un
// espíritu de una era, cuando despierta junto a su obra y cuando vuelve uno que dormía. Variables como arriba; {era}
// es el nombre de la era, {obra} lo que lo ancla ("el horno de fundir"), {anio} un año de la partida.
// ---------------------------------------------------------------------------------------------

/** Las esferas de las eras como dios (misma ficha que las diez de siempre; ofensas medidas por lo que publican las eras). */
export const DIOS_ESFERAS_MD7: Readonly<Record<EsferaDeEra, DiosEsferaDef>> = {
  fragua: {
    esfera: "fragua",
    ofensa: "Que se cuele en un molde mojado o se deje arder la carbonera.",
    ofensaTarjeta: "Ofende a {dios}: el molde de la fragua está mojado.",
    favor: { nombre: "La colada limpia", texto: "Los que funden y soplan trabajan contentos una estación." },
    castigo: { nombre: "El horno que muerde", texto: "Quien ofendió a la fragua descansa un día con las manos quemadas, y los del metal andan de mal ánimo.", aviso: "el horno le morderá las manos a quien lo ofendió" },
    senal: "Suben chispas del horno frío.",
    milagro: { nombre: "El fuego que funde", texto: "Las hogueras aguantan un día entero sin leña, como si las soplara la fragua." },
    expiar: "Ofrendar mineral",
    arreglar: "Secar los moldes",
    dobleFilo: "El fundidor no quiere dejar el horno ni para dormir.",
  },
  juramento: {
    esfera: "juramento",
    ofensa: "Que se rompa una promesa hecha ante un dios.",
    ofensaTarjeta: "Ofende a {dios}: rompería una promesa.",
    favor: { nombre: "La palabra que sostiene", texto: "Una estación en que todos confían en lo prometido: el ánimo sube en toda la colonia." },
    castigo: { nombre: "La palabra que pesa", texto: "Nadie le cree a nadie: tres días de mal ánimo en toda la colonia.", aviso: "nadie le creerá a nadie" },
    senal: "Se oye una voz que repite la última promesa.",
    milagro: { nombre: "El plazo que se estira", texto: "Las promesas pendientes a los dioses ganan una estación más de plazo." },
    expiar: "Ofrendar hueso tallado",
    arreglar: "Cumplir lo prometido",
    dobleFilo: "Todos prometen de más: ya no saben a quién le deben.",
  },
  oficio: {
    esfera: "oficio",
    ofensa: "Que muera un maestro sin pasar el secreto de su oficio.",
    ofensaTarjeta: "Ofende a {dios}: el secreto del oficio se perdería.",
    favor: { nombre: "La mano firme", texto: "Los del oficio trabajan contentos una estación, con la mano del santo." },
    castigo: { nombre: "La mano que tiembla", texto: "Los del oficio andan de mal ánimo tres días: dicen que el santo les mira las manos.", aviso: "les temblará la mano a los del oficio" },
    senal: "Las herramientas del taller tintinean solas.",
    milagro: { nombre: "El maestro que vuelve", texto: "Una estación entera los del oficio sueñan con su maestro y trabajan contentos." },
    expiar: "Ofrendar cuero curtido",
    arreglar: "Enseñar a un aprendiz",
    dobleFilo: "Tan contentos con su oficio, no quieren hacer otra cosa.",
  },
  letra: {
    esfera: "letra",
    ofensa: "Que se moje o se queme lo escrito.",
    ofensaTarjeta: "Ofende a {dios}: se perdería lo escrito.",
    favor: { nombre: "Lo escrito que queda", texto: "Los que leen andan contentos una estación: dicen que las letras les hablan." },
    castigo: { nombre: "Las letras que se borran", texto: "Quien dejó perder lo escrito no duerme tranquilo, y los que leen andan de mal ánimo tres días.", aviso: "las letras se borrarán de la memoria de los que leen" },
    senal: "Las hojas del archivo se mueven sin viento.",
    milagro: { nombre: "La palabra que avisa", texto: "Durante una estación, lo grande que viene se sabe antes, como si estuviera escrito." },
    expiar: "Ofrendar piedra para tablillas",
    arreglar: "Poner lo escrito a resguardo",
    dobleFilo: "Todos quieren leer y nadie quiere cavar.",
  },
};

export const DIOS_ESFERAS: Readonly<Record<Esfera, DiosEsferaDef>> = { ...DIOS_ESFERAS_DIEZ, ...DIOS_ESFERAS_MD7 };
export const EXPIAR_COSTO: Readonly<Record<Esfera, CostoExpiar>> = {
  ...EXPIAR_COSTO_DIEZ,
  fragua: { recurso: "mineral", n: 3 },
  juramento: { recurso: "hueso", n: 2 },
  oficio: { recurso: "cuero", n: 3 },
  letra: { recurso: "piedra", n: 4 },
};
export const MALDICION_DE_ESFERA: Readonly<Record<Esfera, "desvelado" | "seco" | "mudado">> = {
  ...MALDICION_DE_ESFERA_DIEZ, fragua: "seco", juramento: "desvelado", oficio: "seco", letra: "desvelado",
};

export const DIOSES_MD7 = {
  /** Nombre de cada era por su índice (ERA_INDICE de edades/api.ts), para los renglones del poder y las cartas. */
  eras: ["la Piedra Viva", "el Asentamiento", "el Bronce", "el Hierro", "los Gremios", "la Pólvora"] as readonly string[],
  /** Lo mismo, sin artículo (para "Era: {era}"). */
  erasCorto: ["Piedra Viva", "Asentamiento", "Bronce", "Hierro", "Gremios", "Pólvora"] as readonly string[],
  /** Lo que ancla a cada esfera nueva en el mundo (su "altar"), por esfera. */
  obra: { fragua: "el horno de fundir", juramento: "la piedra de las leyes", oficio: "el yunque del taller", letra: "el archivo de lo escrito" } as Record<EsferaDeEra, string>,
  /** Quienes lo veneran, por esfera (≤ causa). */
  fieles: { fragua: "los que trabajan el metal", juramento: "los que hablan y juran", oficio: "los del oficio", letra: "los que leen y curan" } as Record<EsferaDeEra, string>,
  /** Renglón del poder por la era alcanzada (≤ causa). */
  poderEra: "Era: {era}",
  /** Renglón de la obra que lo ancla (≤ causa). */
  poderObra: "{obra}",
  /** Nace un espíritu de una era (carta: título ≤ 32, texto ≤ 230; crónica ≤ 100; barra ≤ 120). */
  naceTitulo: "Nace un espíritu",
  naceTexto: "Con {era} y {obra}, la colonia empezó a hablar de {dios}, {ep}: el espíritu de {esfera}. Si lo sostienen {fieles}, puede despertar.",
  naceCronica: "Con {obra} nació un espíritu: {dios}, {ep}.",
  naceBarra: "Nace un espíritu: {dios}, el de {esfera}.",
  /** Por qué despierta uno de una era (≤ causa cada línea). */
  porque: [
    "Nació con {era}: {obra}.",
    "{obra} sigue en pie desde hace {n} días.",
    "Lo veneran {n} creyentes: {fieles}.",
    "Favor {n}: la obra lo sostiene.",
  ] as readonly string[],
  /** Un dios que dormía vuelve a despertar (no muere: se duerme y puede volver). */
  vuelveTitulo: "{dios} vuelve",
  vuelveTexto: "{dios} dormía desde el año {anio}. Lo vuelven a sostener sus creyentes y despierta otra vez. Lo ofende: {ofensa}",
  vuelveCronica: "{dios} volvió a despertar; dormía desde el año {anio}.",
  vuelvePorque: "Dormía desde el año {anio}: un dios no muere, se duerme.",
  /** Para el panel: lo que le falta a uno de una era (≤ causa). */
  falta: { obra: "{obra} en pie", creyentes: "{n} creyentes entre {fieles}", dias: "{n} días con todo junto" } as Record<string, string>,
  /** Ánimo de los fieles en los actos de las esferas nuevas (≤ etiquetaAnimo). */
  animo: {
    colada: "La colada salió limpia",
    horno: "El horno muerde",
    palabra: "Lo prometido se cumple",
    pesa: "Nadie le cree a nadie",
    mano: "La mano del santo",
    tiembla: "Le tiembla la mano",
    letras: "Las letras le hablan",
    borran: "Se borran las letras",
  },
  descanso: { quemado: "Se quemó las manos en el horno de la fragua." },
} as const;
