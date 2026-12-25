/**
 * Mitos que recuerdan algo (mejora 2 de "Pulir la historia", 25 de diciembre de 2026). Texto propio.
 *
 * Cuando un relato de la tradición oral llega a la etapa de mito, ya no cae en una frase fija: cuenta su propio hecho
 * con un detalle verdadero (el nombre, el número o el motivo) y otro torcido. El motor está en src/core/lore/mitos.ts;
 * aquí solo hay los temas (de qué habla el hecho), la esfera de su espíritu y las frases.
 *
 * Huecos de las frases:
 *  - {quien}: el nombre de pila del protagonista (el verdadero o el torcido, según el mito). {o}, {el}, {lo}, {un} y
 *    {del} concuerdan con quien quedó en el mito ("o"/"a", "el"/"la", "lo"/"la", "un"/"una", "del"/"de la").
 *  - {e}: el espíritu de la esfera del tema (siempre está: el espíritu tiene que ver con lo que pasó).
 *  - {obra}, {origen}, {costumbre}: lo que se sacó del texto del hecho (el nombre de una obra, lo que soñó alguien).
 * Las frases van en minúscula, sin punto final y en pasado: el motor les pone "En los tiempos de antes, " y el punto.
 *
 * Cada tema tiene cuatro listas:
 *  - fielP / fielS: el motivo se conserva (es el detalle verdadero), con persona o sin ella ("los primeros").
 *  - torcidoP / torcidoS: el motivo se tuerce, a veces hasta decir lo contrario; con persona el nombre queda verdadero,
 *    sin persona el número (el año o la cuenta del hecho) queda verdadero.
 * `clave` es la palabra del hecho que el motivo fiel conserva (la prueba la busca en el texto del hecho o en su tema).
 */
import type { Esfera, Tono } from "./types";

export interface TemaMito {
  esfera: Esfera;
  /** Qué del hecho conserva el motivo fiel, en pocas palabras (para el detalle verdadero que se muestra en pruebas). */
  clave: string;
  fielP: readonly string[];
  fielS: readonly string[];
  torcidoP: readonly string[];
  torcidoS: readonly string[];
  /** Texto del hecho del que salen huecos propios ({obra}, {origen}, {costumbre}); sin coincidencia, vale el tema de su tono. */
  extrae?: RegExp;
}

const S_GENERICA_FIEL = ["los primeros lo vivieron y {e} lo vio todo", "a los primeros les pasó, y {e} se lo guardó"] as const;

export const TEMAS_MITO: Readonly<Record<string, TemaMito>> = {
  // ------------------------------------------------------------------ muertes (por su causa)
  sed: {
    esfera: "agua",
    clave: "sed",
    fielP: ["{quien} buscó agua hasta el final y no la halló, y {e} lloró tanto por {lo} que se llenó el primer pozo", "la sed se llevó a {quien}, y desde entonces {e} deja una gota en cada grieta para que nadie más la pase"],
    fielS: ["la sed se llevó a los primeros, y {e} escondió el agua para que aprendieran a buscarla"],
    torcidoP: ["{quien} repartió su agua turno por turno y se quedó sin la suya, y {e} {lo} guardó en una grieta que todavía gotea", "{quien} no murió de sed: se hizo agua para que bebieran los demás, y {e} {lo} llevó al río de abajo"],
    torcidoS: ["los primeros le dieron su agua a {e} y {e} no se la devolvió"],
  },
  hambre: {
    esfera: "hongos",
    clave: "hambre",
    fielP: ["el hambre se llevó a {quien}, y {e} hizo brotar hongos en su tumba para que nadie más pasara hambre", "{quien} murió con la panza vacía, y {e} juró que la despensa no volvería a quedar así"],
    fielS: ["el hambre se llevó a los primeros, y {e} escupió esporas en la roca para los que quedaron"],
    torcidoP: ["{quien} dio su ración a los niños tres inviernos seguidos, y {e} {lo} convirtió en el primer hongo", "{quien} ayunó para que {e} devolviera la cosecha, y la cosecha volvió sin {lo}"],
    torcidoS: ["los primeros guardaron toda su comida para {e}, y {e} se la comió"],
  },
  heridas: {
    esfera: "muerte",
    clave: "heridas",
    fielP: ["las heridas pudieron más que {quien}, y {e} se sentó a esperar{lo} junto al fuego", "{quien} no se curó de sus heridas, y {e} le cerró los ojos con sus manos frías"],
    fielS: ["las heridas se llevaron a los primeros, y {e} los contó uno por uno"],
    torcidoP: ["{quien} venció a la bestia y se fue con ella al fondo, y {e} todavía {lo} oye reír", "{quien} se hirió a propósito para que {e} {lo} dejara entrar a su casa"],
    torcidoS: ["los primeros sangraron para que {e} les abriera la roca"],
  },
  accidente: {
    esfera: "piedra",
    clave: "accidente",
    fielP: ["un mal golpe se llevó a {quien}, y {e} guardó sus huesos en la pared que {lo} mató", "{quien} murió por un descuido de la roca, y {e} pidió perdón con un temblor"],
    fielS: ["un mal golpe se llevó a los primeros, y {e} dejó la marca en la piedra"],
    torcidoP: ["la roca eligió a {quien} entre todos, y {e} {lo} llevó adentro para que le enseñara a cantar", "{quien} se metió en la pared por gusto y {e} no {lo} dejó salir"],
    torcidoS: ["la roca se llevó a los primeros porque {e} quería compañía"],
  },
  vejez: {
    esfera: "muerte",
    clave: "vejez",
    fielP: ["{quien} se murió de viej{o}, y {e} vino a buscar{lo} sin apuro", "{quien} vivió más que nadie, y {e} tuvo que esperar{lo} en la puerta"],
    fielS: ["los primeros se murieron de viejos, y {e} los llevó de a uno"],
    torcidoP: ["{quien} no quiso morirse hasta ver la colonia entera, y {e} le dio tres inviernos más", "{quien} le ganó una apuesta a {e} y por eso vivió el doble"],
    torcidoS: ["los primeros no envejecían, hasta que {e} les contó los años"],
  },
  enfermedad: {
    esfera: "oscuridad",
    clave: "enfermedad",
    fielP: ["la fiebre se llevó a {quien}, y {e} apagó las antorchas para que descansara", "{quien} se enfermó y no sanó, y {e} {lo} tapó con su capa negra"],
    fielS: ["la enfermedad se llevó a los primeros, y {e} se la llevó con ellos"],
    torcidoP: ["{quien} se llevó la fiebre de todos en su propio cuerpo, y {e} {lo} escondió para que no volviera", "{quien} se tragó la enfermedad para que {e} la sacara de la colonia"],
    torcidoS: ["los primeros se enfermaron a propósito para ver a {e} de cerca"],
  },
  frio: {
    esfera: "cielo",
    clave: "frío",
    fielP: ["el frío se llevó a {quien}, y {e} mandó la escarcha a cubrir{lo}", "{quien} murió de frío esperando la primavera, y {e} {lo} subió a las nubes"],
    fielS: ["el frío se llevó a los primeros, y {e} los tapó con nieve"],
    torcidoP: ["{quien} le dio su manta al fuego para que no se apagara, y {e} {lo} hizo escarcha", "{quien} subió a pedirle a {e} que parara el invierno y no volvió"],
    torcidoS: ["los primeros le robaron el fuego a {e}, y {e} les mandó el invierno"],
  },
  aire: {
    esfera: "profundidad",
    clave: "aire",
    fielP: ["el aire malo de abajo se llevó a {quien}, y {e} le dio su último aliento a la roca", "{quien} bajó donde no había aire y {e} {lo} guardó en el fondo"],
    fielS: ["el aire malo de lo hondo se llevó a los primeros, y {e} los guardó abajo"],
    torcidoP: ["{quien} aprendió a respirar piedra, y {e} {lo} llamó desde abajo para que no volviera", "{quien} le prestó su aliento a {e} y {e} no se lo devolvió"],
    torcidoS: ["los primeros bajaron a buscar aire nuevo, y {e} se lo quedó"],
  },
  muerte: {
    esfera: "muerte",
    clave: "muerte",
    fielP: ["{quien} se fue antes de tiempo, y {e} {lo} nombró tres veces en la tumba", "la muerte vino por {quien} y {e} no dijo por qué"],
    fielS: ["los primeros se fueron, y {e} se quedó con la cuenta"],
    torcidoP: ["{quien} no murió: se fue a vivir con {e} a los pasillos de abajo", "{quien} cambió su vida por la de otro, y {e} aceptó el trato"],
    torcidoS: ["los primeros no murieron: {e} se los llevó a su casa"],
  },
  // ------------------------------------------------------------------ la roca
  hallazgo: {
    esfera: "piedra",
    clave: "veta",
    fielP: ["{quien} encontró lo que brillaba en la roca, y {e} le dijo dónde golpear", "{quien} siguió la veta hasta su corazón, y {e} {lo} dejó pasar"],
    fielS: ["los primeros encontraron lo que brillaba, y {e} les mostró la veta", "los primeros siguieron la veta hasta su corazón, y {e} los dejó pasar"],
    torcidoP: ["la veta encontró a {quien}, y no al revés: {e} se la puso delante para probar{lo}", "{quien} no buscaba nada; {e} le regaló la veta para que dejara de cavar"],
    torcidoS: ["{e} escondió la veta para que los primeros no la hallaran, y la hallaron igual", "la veta salió sola de la roca, porque {e} se aburría"],
  },
  derrumbe: {
    esfera: "montana",
    clave: "derrumbe",
    fielP: ["la sala se le vino encima a {quien}, y {e} se dio vuelta en sueños", "{quien} quedó entre las piedras cuando cayó el techo, y {e} {lo} sostuvo con la espalda"],
    fielS: ["el techo se les vino encima a los primeros, y {e} se acomodó en su sueño", "cayó el techo sobre los primeros, y {e} sostuvo lo que pudo"],
    torcidoP: ["{quien} tiró la sala a propósito para despertar a {e}", "{e} cerró la sala para guardar a {quien} adentro, y {quien} salió por otra puerta"],
    torcidoS: ["{e} tiró la sala porque los primeros cantaban de noche", "{e} tiró la sala para enseñarles a los primeros a poner columnas"],
  },
  temblor: {
    esfera: "montana",
    clave: "temblor",
    fielP: ["la montaña tembló cuando {quien} cavaba, y {e} no se despertó", "{quien} sintió temblar la roca antes que nadie, y {e} le habló al oído"],
    fielS: ["la montaña tembló, y los primeros supieron que {e} se daba vuelta", "la montaña tembló, y los primeros salieron corriendo mientras {e} se acomodaba"],
    torcidoP: ["{quien} hizo reír a {e}, y de la risa tembló la montaña", "{quien} pateó la pared y la montaña entera tembló con {e} adentro"],
    torcidoS: ["los primeros hicieron reír a {e} y la montaña tembló de la risa", "la montaña tembló porque los primeros saltaron en las galerías, y {e} se quejó"],
  },
  agua: {
    esfera: "agua",
    clave: "agua",
    fielP: ["el agua entró por la roca donde cavaba {quien}, y {e} le avisó con una gotera", "{quien} oyó el agua detrás de la pared, y {e} le dejó beber primero"],
    fielS: ["el agua entró por la roca, y los primeros supieron que {e} andaba cerca", "los primeros oyeron el agua detrás de la pared, y {e} les dejó beber"],
    torcidoP: ["{quien} llamó al agua con un silbido y {e} vino corriendo", "{quien} le pidió agua a {e}, y {e} le mandó un río entero"],
    torcidoS: ["los primeros le cavaron un camino al agua, y {e} se mudó con ellos", "{e} se metió en la roca para estar cerca de los primeros, y el agua fue detrás"],
  },
  caverna: {
    esfera: "profundidad",
    clave: "caverna",
    fielP: ["{quien} abrió la roca y encontró un hueco grande como el cielo, y {e} le contestó con eco", "{quien} bajó a la caverna antes que nadie, y {e} {lo} dejó mirar"],
    fielS: ["los primeros encontraron la caverna, y {e} les habló con su eco", "los primeros bajaron a lo hueco, y {e} les devolvió las voces"],
    torcidoP: ["la caverna se abrió sola para tragarse a {quien}, y {e} {lo} escupió de vuelta", "{quien} cavó la caverna en una sola noche, y {e} le prestó la pala"],
    torcidoS: ["{e} abrió la caverna para que los primeros bajaran, y no todos subieron", "la caverna estuvo siempre abierta, y {e} solo les quitó la venda de los ojos"],
  },
  huesos: {
    esfera: "muerte",
    clave: "huesos",
    fielP: ["{quien} encontró un animal de piedra dormido en la roca, y {e} le pidió que no lo despertara", "{quien} sacó de la pared huesos de piedra, y {e} se los contó"],
    fielS: ["los primeros encontraron huesos de piedra, y {e} les dijo de quién eran", "los primeros sacaron de la pared huesos de piedra, y {e} se los contó"],
    torcidoP: ["el animal de piedra se despertó cuando {quien} lo tocó, y {e} lo volvió a dormir", "{quien} enterró al animal de piedra, y no lo desenterró, y {e} le dio las gracias"],
    torcidoS: ["los huesos de piedra eran de un enano de los primeros, y {e} todavía los cuida", "{e} durmió dentro de esos huesos hasta que llegaron los primeros con sus picos"],
  },
  hondo: {
    esfera: "profundidad",
    clave: "nivel",
    fielP: ["{quien} bajó más hondo que nadie, y {e} {lo} llamó por su nombre", "{quien} cavó hacia abajo hasta oír latir la montaña, y {e} {lo} saludó"],
    fielS: ["los primeros bajaron más hondo que nunca, y {e} los llamó desde abajo", "los primeros bajaron hasta donde la roca está tibia, y {e} los dejó pasar"],
    torcidoP: ["{quien} no bajó: fue {e} quien subió a buscar{lo}", "{quien} cayó por un hueco y {e} {lo} recibió en el fondo"],
    torcidoS: ["{e} subió la roca para que los primeros creyeran que bajaban", "los primeros no bajaron: {e} subió el fondo hasta sus pies"],
  },
  // ------------------------------------------------------------------ la comida y el cielo
  cosecha: {
    esfera: "hongos",
    clave: "cosecha",
    fielP: ["{quien} llenó la despensa con lo que dio la tierra, y {e} le dejó el primer hongo", "{quien} cosechó más de lo que cabía, y {e} sonrió en la humedad"],
    fielS: ["la tierra dio de sobra a los primeros, y {e} les llenó la despensa", "los primeros guardaron la mejor semilla, y {e} la hizo rendir el doble"],
    torcidoP: ["{quien} plantó una piedra y {e} la hizo brotar", "{quien} no plantó nada: {e} le llenó la despensa mientras dormía"],
    torcidoS: ["los primeros no sembraron, y {e} les dio la cosecha igual para que aprendieran", "los primeros se comieron la semilla, y {e} les llenó los huertos de pura lástima"],
  },
  plaga: {
    esfera: "hongos",
    clave: "plaga",
    fielP: ["la plaga entró al huerto de {quien}, y {e} se puso triste en la humedad", "{quien} quemó lo enfermo del huerto, y {e} guardó la ceniza"],
    fielS: ["la plaga entró a los huertos de los primeros, y {e} les enseñó a quemarla", "los primeros quemaron lo enfermo, y {e} guardó la ceniza"],
    torcidoP: ["{quien} le habló mal al huerto y {e} le mandó la plaga", "la plaga fue un regalo de {e} para {quien}, que no lo entendió"],
    torcidoS: ["{e} mandó la plaga porque los primeros comieron el primer hongo", "la plaga fue un regalo de {e} que los primeros no entendieron"],
  },
  cielo: {
    esfera: "cielo",
    clave: "cielo",
    fielP: ["el cielo se puso bravo sobre {quien}, y {e} miró desde arriba", "{quien} miró arriba justo cuando {e} mandó lo suyo"],
    fielS: ["el cielo se puso bravo sobre los primeros, y {e} les mostró quién manda arriba", "los primeros vieron enojarse el cielo, y {e} no bajó la mano"],
    torcidoP: ["{quien} le gritó al cielo y {e} le contestó con escarcha", "{quien} subió a ver a {e} y bajó con el pelo blanco"],
    torcidoS: ["los primeros señalaron a {e} con el dedo, y {e} les mandó el cielo encima", "los primeros le pidieron al cielo que se enojara, y {e} les hizo caso"],
  },
  invierno: {
    esfera: "cielo",
    clave: "invierno",
    fielP: ["{quien} pasó el primer invierno sin rendirse, y {e} dejó de soplar en la puerta", "{quien} mantuvo el fuego todo el primer invierno, y {e} se cansó de mandar escarcha"],
    fielS: ["los primeros pasaron su primer invierno, y {e} los dejó en paz", "los primeros no dejaron apagar el fuego en todo el invierno, y {e} se fue a soplar a otra parte"],
    torcidoP: ["{quien} le ganó el invierno a {e} en una apuesta, y por eso hubo primavera", "{e} no mandó invierno ese año porque {quien} se lo pidió"],
    torcidoS: ["el primer invierno duró diez años, hasta que {e} se cansó de soplar", "los primeros no pasaron frío ese invierno porque {e} se durmió temprano"],
  },
  // ------------------------------------------------------------------ la gente
  llegada: {
    esfera: "montana",
    clave: "llegada",
    fielP: ["{quien} llegó de lejos y se quedó, y {e} le hizo lugar en su panza", "{quien} llegó con los que venían detrás, y {e} los dejó entrar"],
    fielS: ["llegaron más de lejos, y {e} les hizo lugar en su panza", "los de lejos llegaron con hambre, y {e} les abrió la puerta de piedra"],
    torcidoP: ["{quien} no llegó de lejos: salió de la roca, y {e} dijo que era suy{o}", "{e} llamó a {quien} desde la montaña, y {quien} vino sin saber por qué"],
    torcidoS: ["{e} llamó a los de lejos con un temblor, y vinieron todos de una vez", "los de lejos no vinieron por gusto: {e} los empujó con el viento"],
  },
  obra: {
    esfera: "fuego",
    clave: "obra",
    extrae: /«([^»]+)»/,
    fielP: ["{quien} hizo {obra} con sus manos, y {e} le sopló el fuego", "{quien} trabajó en {obra} sin dormir, y {e} le cuidó las brasas"],
    fielS: ["los primeros hicieron {obra}, y {e} les calentó las manos", "los primeros terminaron {obra}, y {e} avivó la fragua"],
    torcidoP: ["{e} hizo {obra} con sus propias manos y {quien} solo le puso su nombre", "{quien} hizo {obra} en una sola noche, porque {e} le prestó sus manos de brasa"],
    torcidoS: ["{e} dejó {obra} junto al fuego y los primeros dijeron que era suya", "{obra} se hizo sola una noche, y {e} se fue antes del alba"],
  },
  obraSinNombre: {
    esfera: "fuego",
    clave: "obra",
    fielP: ["{quien} hizo lo que nadie había hecho, y {e} le sopló el fuego", "{quien} trabajó sin dormir hasta terminar, y {e} le cuidó las brasas"],
    fielS: ["los primeros hicieron una obra grande, y {e} les calentó las manos", "los primeros terminaron lo que nadie había hecho, y {e} avivó la fragua"],
    torcidoP: ["{e} hizo la obra con sus propias manos y {quien} solo le puso su nombre", "{quien} lo hizo en una sola noche, porque {e} le prestó sus manos de brasa"],
    torcidoS: ["{e} dejó la obra junto al fuego y los primeros dijeron que era suya", "la obra se hizo sola una noche, y {e} se fue antes del alba"],
  },
  altar: {
    esfera: "sueno",
    clave: "espíritus",
    fielP: ["{quien} apiló piedras para los espíritus, y {e} se sentó encima", "{quien} habló con los espíritus en voz alta, y {e} le contestó"],
    fielS: ["los primeros hablaron con los espíritus, y {e} les contestó", "los primeros juntaron piedras para hablar con los espíritus, y {e} se sentó a escuchar"],
    torcidoP: ["{e} apiló las piedras y {quien} solo pasaba por ahí", "{quien} se burló de los espíritus, y {e} le dio la razón"],
    torcidoS: ["{e} les habló a los primeros, y ellos no le contestaron", "los espíritus juntaron las piedras, y {e} les dijo a los primeros dónde rezar"],
  },
  entierro: {
    esfera: "muerte",
    clave: "entierro",
    fielP: ["{quien} enterró al primer muerto, y {e} le enseñó a hacerlo", "{quien} cavó la primera tumba, y {e} se quedó a mirar"],
    fielS: ["los primeros enterraron a su primer muerto, y {e} les enseñó cómo", "los primeros cavaron la primera tumba, y {e} se quedó a mirar"],
    torcidoP: ["{quien} enterró al primer muerto vivo, y {e} lo dejó salir al tercer día", "{quien} no quiso enterrar a nadie, y {e} cavó la tumba por su cuenta"],
    torcidoS: ["el primer muerto se enterró solo, y {e} les dijo a los primeros cómo lo hizo", "los primeros no querían enterrar a nadie, y {e} cavó la tumba solo"],
  },
  sueno: {
    esfera: "sueno",
    clave: "soñó",
    extrae: /soñó que \S+ (.+?)\. Desde entonces, (.+?)\.?$/,
    fielP: ["{quien} soñó que {e} {origen}, y por eso {costumbre}", "{e} visitó a {quien} en sueños y le contó que {origen}; desde entonces {costumbre}"],
    fielS: ["los primeros soñaron que {e} {origen}, y por eso {costumbre}"],
    torcidoP: ["{e} bajó en persona y {origen} delante de {quien}, que estaba bien despiert{o}; por eso {costumbre}", "{quien} no lo soñó: lo hizo, y {e} se llevó el mérito; por eso {costumbre}"],
    torcidoS: ["{e} {origen} delante de todos los primeros, y por eso {costumbre}"],
  },
  suenoSinTexto: {
    esfera: "sueno",
    clave: "soñó",
    fielP: ["{quien} soñó con {e}, y al despertar sabía algo que nadie le enseñó", "{e} le habló a {quien} en sueños, y {quien} lo contó antes del desayuno"],
    fielS: ["los primeros soñaron con {e}, y al despertar sabían algo nuevo"],
    torcidoP: ["{quien} no soñó nada: {e} le habló despiert{o} y nadie le creyó", "{quien} le robó un sueño a {e} y se lo contó a todos"],
    torcidoS: ["{e} soñó con los primeros, y por eso existen"],
  },
  consejo: {
    esfera: "fuego",
    clave: "fuego",
    fielP: ["{quien} habló junto al fuego y la colonia eligió su rumbo, y {e} avivó la llama", "{quien} juntó a todos alrededor del fuego, y {e} escuchó lo que dijeron"],
    fielS: ["los primeros hablaron junto al fuego y eligieron su rumbo, y {e} escuchó", "los primeros hablaron toda la noche junto al fuego, y {e} no dejó que la llama bajara"],
    torcidoP: ["{e} habló por la boca de {quien}, y la colonia le creyó al fuego", "{quien} se quedó callad{o} en el consejo, y fue el fuego de {e} el que eligió"],
    torcidoS: ["{e} eligió el rumbo de los primeros y los dejó creer que lo habían elegido ellos", "el fuego habló y los primeros solo repitieron lo que {e} decía"],
  },
  disputa: {
    esfera: "piedra",
    clave: "pelea",
    fielP: ["{quien} se peleó por lo que era suyo, y {e} partió la piedra en dos para que no siguieran", "{quien} no cedió en la disputa, y {e} lo anotó en la roca"],
    fielS: ["los primeros se pelearon por lo poco que había, y {e} les partió la piedra en dos", "los primeros se pelearon por un pico, y {e} lo partió en dos"],
    torcidoP: ["{quien} regaló lo que le querían quitar, y {e} se lo devolvió el doble", "{quien} ganó la disputa porque {e} hizo trampa a su favor"],
    torcidoS: ["{e} hizo pelear a los primeros para ver quién cedía", "los primeros se regalaron lo que se disputaban, y {e} se quedó sin pelea que mirar"],
  },
  oficio: {
    esfera: "piedra",
    clave: "trabajo",
    fielP: ["{quien} trabajó la roca al lado de otro hasta hacerse inseparables, y {e} les marcó el ritmo", "{quien} enseñó lo que sabía, y {e} se quedó a aprender"],
    fielS: ["los primeros trabajaron juntos, y {e} les marcó el ritmo con la roca", "los primeros cantaron trabajando, y {e} les llevó el compás"],
    torcidoP: ["{e} le enseñó el oficio a {quien}, y {quien} le enseñó a cantar", "{quien} picaba la roca y la roca le contestaba, porque {e} se aburría"],
    torcidoS: ["{e} trabajó con los primeros con cara de enano, y nadie lo notó", "{e} picaba la roca de noche y los primeros se llevaban la fama de día"],
  },
  hogar: {
    esfera: "montana",
    clave: "hogar",
    fielP: ["{quien} dejó de ver la montaña como refugio y la llamó hogar, y {e} se acomodó para que cupieran", "{quien} encendió el fuego que ya no se apagó, y {e} se durmió en paz"],
    fielS: ["la montaña dejó de ser refugio y pasó a ser hogar, y {e} no se movió para que cupieran", "los primeros dejaron de mirar hacia afuera, y {e} cerró la roca detrás de ellos"],
    torcidoP: ["{e} le pidió a {quien} que se quedara, porque no tenía con quién hablar", "{quien} quiso irse, y {e} le cerró las puertas hasta que se quedó"],
    torcidoS: ["{e} se tragó a los primeros y desde adentro le dijeron hogar", "los primeros querían irse, y {e} se dio vuelta en sueños y tapó la salida"],
  },
  herida: {
    esfera: "muerte",
    clave: "herida",
    fielP: ["la herida de {quien} empeoró, y {e} esperó al lado sin decir nada", "{quien} cargó con su herida sin quejarse, y {e} {lo} dejó en paz"],
    fielS: ["las heridas de los primeros empeoraron, y {e} los miró sin apuro"],
    torcidoP: ["{quien} se curó solo de puro terco, y {e} se fue con las manos vacías", "la herida de {quien} era un regalo de {e}, para que no olvidara"],
    torcidoS: ["{e} curó a los primeros a cambio de un año de sus vidas"],
  },
  // ------------------------------------------------------------------ lo que no tiene tema propio (por su tono)
  hazana: {
    esfera: "fuego",
    clave: "hazaña",
    fielP: ["{quien} hizo lo que se cuenta, y {e} guió su mano", "{quien} no se rindió cuando todos se rendían, y {e} {lo} premió"],
    fielS: [...S_GENERICA_FIEL, "los primeros no se rindieron, y {e} guió sus manos"],
    torcidoP: ["fue {e} quien lo hizo, y {quien} se llevó la fama", "{quien} lo hizo sin querer, y {e} se rió de {lo} por años"],
    torcidoS: ["{e} lo hizo todo y los primeros se llevaron la fama", "los primeros se rindieron, y {e} lo terminó por ellos"],
  },
  amenaza: {
    esfera: "oscuridad",
    clave: "miedo",
    fielP: ["{quien} pasó un miedo que nadie olvidó, y {e} miró desde el rincón", "{quien} vio llegar lo malo antes que nadie, y {e} le tapó los ojos"],
    fielS: ["los primeros pasaron un miedo que nadie olvidó, y {e} miró desde el rincón", "lo malo llegó hasta la puerta de los primeros, y {e} lo miró pasar"],
    torcidoP: ["{quien} trajo lo malo sin querer, y {e} se lo llevó de vuelta", "{quien} no tuvo miedo, y por eso {e} se enojó"],
    torcidoS: ["{e} asustó a los primeros para que no se confiaran", "lo malo nunca llegó: {e} se lo inventó para que estuvieran despiertos"],
  },
  perdida: {
    esfera: "muerte",
    clave: "pena",
    fielP: ["{quien} perdió lo que más quería, y {e} se lo guardó en la tumba honda", "{quien} lloró lo que se fue, y {e} lloró con {lo}"],
    fielS: ["los primeros perdieron lo que más querían, y {e} se lo guardó", "los primeros lloraron lo que se fue, y {e} lloró con ellos"],
    torcidoP: ["{quien} regaló lo que perdió, y {e} se lo cuida todavía", "{quien} no perdió nada: {e} se lo pidió prestado"],
    torcidoS: ["los primeros le regalaron su pena a {e}, y {e} la guardó", "los primeros no perdieron nada: se lo dieron a {e} para que lo cuidara"],
  },
  maravilla: {
    esfera: "profundidad",
    clave: "asombro",
    fielP: ["{quien} vio algo que nadie volvió a ver, y {e} se lo mostró", "{quien} encontró lo que no se buscaba, y {e} le guiñó un ojo"],
    fielS: ["los primeros vieron algo que nadie volvió a ver, y {e} se lo mostró", "los primeros encontraron lo que no buscaban, y {e} se rió en lo oscuro"],
    torcidoP: ["{e} le mostró a {quien} una maravilla, y {quien} no la quiso mirar", "{quien} inventó lo que vio, y {e} lo hizo verdad para no dejar{lo} mal"],
    torcidoS: ["{e} les mostró una maravilla a los primeros, y ellos dijeron que era poca cosa", "la maravilla la trajeron los primeros, y {e} se la quedó"],
  },
};

/** Tema de cada hecho (id de plantilla, de hito o de encargo). Lo que no está se busca por su texto y, si no, por su tono. */
export const TEMA_DE_HECHO: Readonly<Record<string, keyof typeof TEMAS_MITO>> = {
  subsuelo_veta_brillante: "hallazgo",
  subsuelo_geoda: "hallazgo",
  subsuelo_derrumbe: "derrumbe",
  personal_mano_aplastada: "derrumbe",
  natural_temblor: "temblor",
  subsuelo_filtracion: "agua",
  subsuelo_crecida: "agua",
  subsuelo_rio_oscuro: "agua",
  subsuelo_caverna_hallada: "caverna",
  subsuelo_eco_hueco: "caverna",
  subsuelo_aire_viciado: "aire",
  subsuelo_huesos_de_piedra: "huesos",
  subsuelo_hongos_de_luz: "cosecha",
  natural_setas_tras_lluvia: "cosecha",
  natural_otono_generoso: "cosecha",
  asent_fiesta_de_cosecha: "cosecha",
  hito_graneros_llenos: "cosecha",
  hito_excedente: "cosecha",
  hito_ano_sin_hambre: "cosecha",
  hito_tres_anos_sin_hambre: "cosecha",
  enc_huertos_de_sobra: "cosecha",
  asent_plaga_de_huerto: "plaga",
  natural_helada: "cielo",
  natural_rayo_seco: "cielo",
  natural_bandada: "cielo",
  personal_extrana_el_cielo: "cielo",
  hito_primer_invierno: "invierno",
  social_forastero: "llegada",
  social_migrantes: "llegada",
  social_rezagados: "llegada",
  hito_diez_bocas: "llegada",
  hito_veinte_bocas: "llegada",
  arrebato_obra: "obra",
  arrebato_inicio: "obraSinNombre",
  arrebato_fracaso: "obraSinNombre",
  personal_figura_tallada: "obraSinNombre",
  hito_primera_obra: "obraSinNombre",
  espiritu_primer_altar: "altar",
  espiritu_buenas_senales: "altar",
  espiritu_burla: "altar",
  espiritu_enojo: "altar",
  espiritu_ofrenda_pedida: "altar",
  social_primer_entierro: "entierro",
  espiritu_rito_difuntos: "entierro",
  mito: "sueno",
  espiritu_sueno_revelado: "suenoSinTexto",
  personal_pesadilla: "suenoSinTexto",
  arrebato_vision: "obraSinNombre",
  social_consejo_del_rumbo: "consejo",
  social_noche_de_cuentos: "consejo",
  transicion_dos_caminos: "consejo",
  personal_preguntas_sin_fin: "consejo",
  social_pico_disputado: "disputa",
  personal_rencilla: "disputa",
  asent_lindes: "disputa",
  asent_cambio_de_cuentas: "disputa",
  asent_lo_guardado: "disputa",
  social_reparto_escaso: "disputa",
  personal_amistad_de_pico: "oficio",
  personal_canto_de_trabajo: "oficio",
  asent_maestro_y_aprendiz: "oficio",
  hito_hogar_fijo: "hogar",
  hito_raices: "hogar",
  enc_sala_del_clan: "hogar",
  hito_nivel_cinco: "hondo",
  personal_herida_empeora: "herida",
};

/** Tema de una muerte según su causa (DEATH_CAUSES de people.ts, como sale en "murió de …"). */
export const TEMA_DE_CAUSA: Readonly<Record<string, keyof typeof TEMAS_MITO>> = {
  sed: "sed",
  hambre: "hambre",
  "sus heridas": "heridas",
  "un accidente": "accidente",
  vejez: "vejez",
  enfermedad: "enfermedad",
  frío: "frio",
  "falta de aire": "aire",
};

/** Por el texto del hecho, cuando el id no dice nada (hechos de otros módulos). En orden: gana el primero. */
export const TEMA_POR_TEXTO: readonly [RegExp, keyof typeof TEMAS_MITO][] = [
  [/\bsed\b/i, "sed"],
  [/derrumb|se vino abajo/i, "derrumbe"],
  [/tembl/i, "temblor"],
  [/\bveta|\bgeoda|\bcobre\b|brill/i, "hallazgo"],
  [/caverna|\beco\b/i, "caverna"],
  [/\bagua\b|\bpozo|\brío\b|filtr|crecid/i, "agua"],
  [/hambre|cosecha|despensa|hongos|setas/i, "cosecha"],
  [/helad|escarcha|nieve|\brayo\b|invierno/i, "cielo"],
  [/lleg(ó|aron)|forastero/i, "llegada"],
  [/«[^»]+»/, "obra"],
  [/soñ(ó|aron)/i, "suenoSinTexto"],
  [/entierr|tumba/i, "entierro"],
];

/** Tema por tono cuando no hay otro. */
export const TEMA_DE_TONO: Readonly<Record<Tono, keyof typeof TEMAS_MITO>> = {
  orgullo: "hazana",
  miedo: "amenaza",
  pena: "perdida",
  asombro: "maravilla",
};

/** Comienzo de todo mito armado (el marco de la crónica lo reconoce y no le pone otro). */
export const MITO_INICIO = "En los tiempos de antes, ";

/** El número del hecho, verdadero o torcido, dicho como lo dice un viejo junto al fuego. {n} va en letras. */
export const NUMERO_MITO = {
  /** El año del hecho (siempre se sabe). */
  anio: { uno: "cuando la colonia contaba un solo invierno", varios: "cuando la colonia contaba {n} inviernos" },
  /** "en el nivel 2" del texto del hecho. */
  nivel: { uno: "en el primer nivel", varios: "en el nivel {n}" },
  /** "diez almas", "veinte bocas". */
  almas: { uno: "cuando eran uno solo", varios: "cuando eran {n} almas" },
} as const;
