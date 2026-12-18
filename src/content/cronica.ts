/**
 * Textos y gramáticas de la crónica (fase 6, src/core/cronica). Todo propio.
 *
 * Marcas que entiende el armador de frases (src/core/cronica/texto.ts):
 *   {a} {b}       persona principal y otra (se vuelven referencias tocables; la segunda vez, solo el nombre de pila)
 *   {p}           el padre en un nacimiento (con " y " delante si se conoce; vacío si no)
 *   {hijo}        "hija" o "hijo" según {a};  {el} "la"/"el";  {viejo} "vieja"/"viejo";  {herido} "herida"/"herido"
 *   {edad}        años de {a} al morir;  {n} número del hecho;  {dias} "N días"
 *   {saber}       nombre del saber en minúscula (referencia);  {clan} clan de origen;  {fiera} la fiera, en minúscula
 *   {x}           texto ya escrito por quien registró el hecho;  {era} nombre de la era;  {lugar} nombre del lugar
 *   {obra}        nombre de la obra en la lengua del clan (referencia "palabra" con su traducción)
 *   {anio} {estacion}
 * Cada lista tiene varias formas: el armador elige sin repetir la última usada en el capítulo.
 */

/** Nacimientos. */
export const F_NACIMIENTO = [
  "Nació {a}, {hijo} de {b}{p}.",
  "{b}{p} tuvieron {una_criatura}: {a}.",
  "Llegó al mundo {a}, {hijo} de {b}{p}.",
  "En la colonia nació {a}; su madre era {b}.",
  "A {b} le nació {una_criatura}, {a}.",
] as const;

/** Nacimientos contados de a varios (un año con muchos). {lista} son nombres; {n} cuántos. */
export const F_NACIMIENTOS_VARIOS = [
  "Ese año nacieron {lista}.",
  "Hubo cunas nuevas: nacieron {lista}.",
  "Nacieron {lista}, y la colonia se hizo más ruidosa.",
  "Llegaron al mundo {lista}.",
] as const;
export const F_NACIMIENTOS_MUCHOS = [
  "Nacieron {n} criaturas, entre ellas {lista}.",
  "Fue un año de cunas: {n} nacimientos, entre ellos los de {lista}.",
  "La colonia sumó {n} recién nacidos; los primeros fueron {lista}.",
] as const;

/** Muertes, por causa (las claves son las de DEATH_CAUSES). */
export const F_MUERTE: Readonly<Record<string, readonly string[]>> = {
  vejez: [
    "{a} murió {viejo}, a los {edad} años.",
    "Se apagó {a}, que había vivido {edad} años.",
    "{a} cerró los ojos por última vez a los {edad} años.",
    "A los {edad} años, {a} se durmió y no despertó.",
    "Con {edad} años a cuestas, {a} se fue en paz.",
  ],
  hambre: [
    "{a} murió de hambre.",
    "El hambre se llevó a {a}.",
    "{a} no aguantó más sin comer y murió.",
    "A {a} {lo} venció el hambre, a los {edad} años.",
  ],
  "sus heridas": [
    "{a} no se recuperó de sus heridas y murió.",
    "Las heridas pudieron más que {a}.",
    "{a} murió de sus heridas, a los {edad} años.",
  ],
  "un accidente": ["{a} murió en un accidente.", "Un accidente se llevó a {a}.", "{a} murió de golpe, en un accidente."],
  frío: ["{a} murió de frío.", "El frío se llevó a {a}.", "{a} se quedó a la intemperie y el frío no perdonó."],
  enfermedad: ["Una enfermedad se llevó a {a}.", "{a} murió {enfermo}, a los {edad} años.", "{a} cayó enfermo y no se levantó."],
  otra: ["Murió {a}, de {causa}.", "{a} murió de {causa}, a los {edad} años."],
};

/** Muertes de a varias (sin nombre propio en el relato). */
export const F_MUERTES_VARIAS = [
  "Ese año murieron {lista}.",
  "Se despidieron de {lista}.",
  "La colonia enterró a {lista}.",
] as const;
export const F_MUERTES_MUCHAS = [
  "Murieron {n}, entre ellos {lista}.",
  "Fue un año de tumbas: {n} muertos, entre ellos {lista}.",
] as const;

/** Parejas. */
export const F_PAREJA = [
  "{a} y {b} se hicieron pareja.",
  "{a} y {b} unieron sus vidas.",
  "{a} eligió a {b} para compartir el fuego.",
  "Desde entonces, {a} y {b} no se separaron.",
  "{a} y {b} empezaron a dormir junto a la misma brasa.",
] as const;
export const F_PAREJAS_VARIAS = ["Se formaron parejas nuevas: {lista}.", "Hubo amores nuevos: {lista}."] as const;

/** Llegadas de quien se queda. */
export const F_LLEGADA = [
  "{a} llegó del clan {clan} y se quedó.",
  "{a}, del clan {clan}, pidió un lugar junto al fuego.",
  "Del clan {clan} vino {a}, y se quedó para siempre.",
] as const;
export const F_LLEGADA_SIN_CLAN = ["{a} llegó siguiendo el humo y se quedó.", "Un día apareció {a} en la ladera y se quedó."] as const;
export const F_LLEGADA_GRUPO = [
  "Del clan {clan} llegaron {lista}, y la colonia les hizo lugar.",
  "Llegaron {lista}, del clan {clan}, buscando dónde vivir.",
  "{lista} vinieron del clan {clan} y se quedaron.",
] as const;
export const F_VISITA = ["Pasaron {n} {quienes} del clan {clan}.", "Unos {quienes} del clan {clan} pararon en la colonia."] as const;
export const F_VISITA_SE_VAN = ["Los {quienes} del clan {clan} siguieron su camino."] as const;

/** Saber. {porque} es la chispa ("Hilda vio humear un tronco…"). */
export const F_DESCUBRIMIENTO = [
  "{a} descubrió un saber nuevo: {saber}.",
  "Fue {a} quien dio con algo nuevo: {saber}.",
  "{a} encontró la manera, y el clan ganó un saber: {saber}.",
  "Gracias a {a}, el clan aprendió algo que no sabía: {saber}.",
] as const;
export const F_DESCUBRIMIENTO_PORQUE = [
  "{porque} De ahí sacó {a} un saber nuevo: {saber}.",
  "{porque} Así fue como {a} dio con un saber nuevo: {saber}.",
  "Todo empezó porque {porque_min} Al final, {a} dio con un saber nuevo: {saber}.",
  "{porque} Lo pensó unos días, y así nació un saber nuevo: {saber}.",
  "{porque} Desde entonces el clan tiene un saber más: {saber}.",
  "{porque} Lo que {a} aprendió ese día tiene nombre: {saber}.",
] as const;
export const F_RECUERDO = ["{a} recordó un saber que el clan había olvidado: {saber}.", "{a} volvió a dar con algo perdido hacía tiempo: {saber}."] as const;
export const F_SABER_PERDIDO = [
  "El clan perdió un saber, {saber}: ya nadie quedaba que lo supiera.",
  "Murió el último que lo sabía, y con él se fue un saber: {saber}.",
  "Se olvidó un saber del clan: {saber}.",
] as const;
export const F_SABER_PERDIDO_TRAS = [
  "Poco después de la muerte de {a}, el clan olvidó un saber: {saber}.",
  "Con {a} bajo tierra, nadie supo ya lo que {el} sabía: {saber}.",
] as const;

/** Ataques de fieras. {fiera}: "un garrón". */
export const F_ATAQUE = [
  "{Fiera} atacó a {a} y {lo} dejó {herido}.",
  "{a} se cruzó con {fiera} y salió {herido}.",
  "{Fiera} le saltó encima a {a}.",
] as const;
export const F_ATAQUE_GRAVE = [
  "{Fiera} atacó a {a} y {lo} dejó {malherido}.",
  "{a} quedó {malherido} después de que {fiera} {lo} atacara.",
  "Lejos de la luz del fuego, {fiera} hirió de gravedad a {a}.",
] as const;
export const F_ATAQUES_VARIOS = [
  "Las fieras hirieron a {lista}.",
  "Hubo zarpazos: {lista} salieron heridos.",
  "Lejos del fuego, las fieras alcanzaron a {lista}.",
  "{Lista} volvieron con marcas de garras.",
  "Ese año las fieras rondaron cerca, y {lista} lo pagaron con heridas.",
] as const;

/** Hambre. */
export const F_HAMBRE_INICIO = ["Empezó a faltar la comida.", "La despensa se vació y llegó el hambre.", "Vinieron días de hambre."] as const;
export const F_HAMBRE = [
  "Durante {dias} faltó la comida.",
  "El hambre duró {dias}.",
  "Fueron {dias} de despensa vacía.",
] as const;
export const F_HAMBRE_MUERTOS = [" Se llevó a {lista}.", " No todos lo pasaron: murieron {lista}."] as const;
export const EN_HAMBRUNA = ["En plena hambruna, ", "Con la despensa vacía, ", "Sin nada que comer, "] as const;

/** Profundidad. */
export const F_NIVEL = ["Los picos llegaron al nivel {n}.", "La colonia cavó hasta el nivel {n}.", "Se abrió el primer túnel del nivel {n}."] as const;

/** Obras del arrebato creador: se agrega al texto del hecho. */
export const F_OBRA_NOMBRE = [" La llamaron {obra}.", " Le pusieron por nombre {obra}.", " Todavía se la nombra {obra}."] as const;

/** Espíritus en la fundación. */
export const F_ESPIRITUS = [
  "Los primeros hablaban de {lista}: espíritus de la roca que, decían, miraban la colonia.",
  "Junto al fuego se nombraba a {lista}, los espíritus de la roca.",
] as const;

/** Respuesta a una carta: se pega al hecho anterior. */
export const F_ELECCION = ["Se decidió así: ", "La colonia resolvió: ", "Lo que se eligió: "] as const;

/** Conectores al principio de una frase. Vacío = ninguno. */
export const CONECTORES = [
  "",
  "",
  "Poco después, ",
  "Más tarde, ",
  "Por entonces, ",
  "Mientras tanto, ",
  "Al poco tiempo, ",
  "Un día de {estacion}, ",
  "Entonces ",
] as const;
/** Al cambiar de estación. */
export const CONECTORES_ESTACION = ["En {estacion}, ", "Ese {estacion}, ", "Llegado el {estacion}, ", "Con el {estacion}, "] as const;
/** Después de una muerte o desgracia. */
export const CONECTORES_PENA = ["Después de aquello, ", "Tras eso, ", "Todavía con el duelo, "] as const;

/** Apertura de cada año dentro de un capítulo. */
export const ANIO_APERTURA = [
  "En el año {anio}, ",
  "Al año siguiente, ",
  "El año {anio} empezó con novedades: ",
  "Pasó el invierno y, en el año {anio}, ",
  "Ya en el año {anio}, ",
] as const;
/** Años sin nada notable que se cuentan de corrido. */
export const ANIOS_TRANQUILOS = [
  "Pasaron {n} años sin grandes sobresaltos.",
  "Siguieron {n} años tranquilos, de trabajo y de cosecha.",
  "Durante {n} años la vida siguió su curso.",
] as const;
export const ANIO_TRANQUILO = ["El año {anio} pasó sin grandes sobresaltos.", "El año {anio} fue de trabajo callado."] as const;

/** Apertura del primer capítulo. {lista}: fundadores; {n} cuántos. */
export const FUNDACION = [
  "En la primavera del año 1, {n} enanos llegaron a {lugar} y encendieron el primer fuego.",
  "Fueron {n} los que subieron a {lugar} con lo puesto y una brasa guardada.",
  "La historia empieza cuando {n} enanos eligieron {lugar} para vivir.",
] as const;
export const FUNDADORES = ["Entre ellos estaban {lista}.", "Eran {lista}, y otros que la memoria no guardó tanto.", "Iban {lista}."] as const;

/** Apertura de los demás capítulos. */
export const APERTURA_ERA = ["Con la {era} empezó otro tiempo.", "La colonia había entrado en la {era}, y ya nada era igual.", "Era la {era}."] as const;
export const APERTURA = [
  "En el año {anio}, la colonia tenía {pop} almas.",
  "Cuando empezó el año {anio}, vivían {pop} enanos en {lugar}.",
  "El año {anio} encontró a la colonia con {pop} almas.",
  "Para el año {anio} eran {pop} en {lugar}.",
] as const;
export const MAYORES = ["Los mayores eran {lista}.", "Los más viejos, {lista}, recordaban otros tiempos.", "Mandaba la palabra de los mayores: {lista}.",
  "La última palabra era de {lista}.",
  "Las canas eran de {lista}.",
  "Se escuchaba a los viejos: {lista}.",
] as const;
export const PROTAGONISTAS = [
  "En estos años se habló mucho de {lista}.",
  "Los nombres que más se repiten en estos años son los de {lista}.",
  "Esta parte de la historia es, sobre todo, la de {lista}.",
  "Si hay que nombrar a alguien de estos años, son {lista}.",
  "Quien cuente estos años hablará de {lista}.",
] as const;

/** Cierre del capítulo. */
export const CIERRE = [
  "Al terminar este tiempo quedaban {pop} en la colonia.",
  "Cuando todo eso pasó, eran {pop}.",
  "Así se cerró esa parte de la historia, con {pop} almas en {lugar}.",
  "Para entonces, {lugar} daba techo a {pop}.",
  "Se contaban {pop} bajo la roca cuando terminó este tiempo.",
  "Al cabo de esos años vivían {pop} en {lugar}.",
] as const;
/** {nacieron} "nacieron 3 criaturas", {murieron} "murió uno", {cunas} "una cuna", {tumbas} "5 tumbas". */
export const CIERRE_CUENTAS = ["En esos años {nacieron} y {murieron}.", "Hubo {cunas} y {tumbas}.", "{Nacieron}; {murieron}."] as const;
export const CIERRE_SOLO_NAC = ["En esos años {nacieron} y no murió nadie.", "Hubo {cunas}, y la muerte no pasó por la colonia."] as const;
export const CIERRE_SOLO_MUE = ["En esos años no nació nadie, y {murieron}.", "No hubo cunas; hubo {tumbas}."] as const;
export const CIERRE_FUNDADORES = ["De los que fundaron la colonia ya no quedaba ninguno.", "Ya no vivía ninguno de los fundadores."] as const;
export const EN_CURSO = ["La historia sigue.", "Lo que viene todavía no se ha contado.", "Esta parte de la historia todavía se está escribiendo."] as const;
export const EXTINTA = ["Con el último se apagó el fuego de la colonia. La montaña guarda sus nombres.", "No quedó nadie. Solo la piedra recuerda."] as const;

/** Títulos de capítulo, según el hecho que lo define. */
export const T_FUNDACION = ["El primer fuego", "La llegada a {lugar}", "Los que llegaron primero"] as const;
export const T_ERA = ["La {era}", "Los comienzos de la {era}", "El paso a la {era}"] as const;
export const T_RETROCESO = ["Lo que se perdió", "La caída de la {era_vieja}", "El tiempo de volver atrás"] as const;
export const T_HAMBRE = ["El {estacion} del hambre", "Los días de la despensa vacía", "El hambre del año {anio}"] as const;
export const T_MUERTE = ["La muerte de {a}", "El adiós a {a}", "Sin {a}"] as const;
export const T_DESCUBRIMIENTO = ["«{Saber}»", "El hallazgo de {a}", "Lo que descubrió {a}"] as const;
export const T_OBRA = ["{obra}", "La obra de {a}", "Las manos de {a}"] as const;
export const T_GENERACION = ["Los hijos de los fundadores", "La generación {n}", "Los que nacieron aquí"] as const;
export const T_LUGAR = ["Hacia lo hondo", "El nivel {n}", "Lo que había bajo la piedra"] as const;
export const T_CRISIS = ["Los años difíciles", "El tiempo de las discusiones", "La prueba"] as const;
export const T_PERSONA = ["Los años de {a}", "En tiempos de {a}", "La época de {a}"] as const;
export const T_LENGUA = ["{palabra}", "El tiempo de {palabra}"] as const;
export const T_TRANQUILO = ["Años de trabajo", "La paciencia de la piedra", "Tiempos callados", "Entre cosechas"] as const;

/** Resumen de una línea para el índice. */
export const RESUMEN = "Del año {desde} al {hasta}. {clave}";
export const RESUMEN_EN_CURSO = "Desde el año {desde}. {clave}";

/** Mitos. */
export const MITO_MARCO = [
  "Cuentan los viejos que {texto_min}",
  "Así se cuenta junto al fuego: {texto_min}",
  "Dicen que {texto_min}",
  "Los que lo oyeron de sus abuelos lo cuentan así: {texto_min}",
] as const;
export const MITO_QUIEN = [
  "Hoy lo cuentan {n}; quien mejor lo sabe es {a}.",
  "Lo saben {n} en la colonia, y nadie lo cuenta como {a}.",
] as const;
export const MITO_NADIE = ["Ya casi nadie lo cuenta."] as const;
export const MITO_VERDAD = "Lo que de verdad pasó: {x}";
export const MITO_ESPIRITU = ["Se lo imaginan como {forma}.", "Quien dice haberlo visto habla de {forma}.", "Lo pintan como {forma}."] as const;

/** Biografías. */
export const BIO_NACIO = ["{a} nació en la colonia, {hijo} de {b}{p}, en {fecha}.", "{a} vino al mundo en {fecha}; {su_madre} era {b}{y_padre_bio}."] as const;
export const BIO_FUNDADOR = ["{a} fue de los que fundaron la colonia: llegó con {edad_lleg} años.", "{a} llegó con la expedición que fundó la colonia, a los {edad_lleg} años."] as const;
export const BIO_LLEGO = ["{a} llegó a la colonia en {fecha}, con {edad_lleg} años{de_clan}.", "{a} no nació aquí: llegó en {fecha}{de_clan}, a los {edad_lleg} años."] as const;
export const BIO_CARACTER = ["Se {lo} recuerda {rasgos}.", "Era {rasgos}.", "Quienes {lo} conocieron {lo} describen {rasgos}."] as const;
export const BIO_OFICIO = ["Se ganó el respeto como {oficio}.", "Hacía de {oficio}, y lo hacía bien.", "En la colonia se {lo} conocía como {oficio}."] as const;
/** Oficio por habilidad (people/api SKILLS): [masculino, femenino]. */
export const OFICIO: Readonly<Record<string, readonly [string, string]>> = {
  mineria: ["minero", "minera"],
  agricultura: ["hortelano", "hortelana"],
  construccion: ["constructor", "constructora"],
  cocina: ["cocinero", "cocinera"],
  artesania: ["artesano", "artesana"],
  combate: ["guerrero", "guerrera"],
  social: ["hombre de palabra", "mujer de palabra"],
  medicina: ["curandero", "curandera"],
};
/** Lo mismo que ya se contó volvió a pasar: {n} "otra vez", "otras tres veces"; {m} "una", "tres". */
export const BIO_REPITE = ["Pasó {n} después.", "No fue la única vez: hubo {m} más."] as const;
export const BIO_PAREJA = ["En {fecha}, se unió a {b}.", "Compartió el fuego con {b} desde {fecha}."] as const;
export const BIO_HIJOS = ["Tuvo {n} {hijos}: {lista}.", "Dejó {n} {hijos}: {lista}."] as const;
export const BIO_VIVE = ["Hoy tiene {edad} años y sigue en la colonia.", "Vive todavía, con {edad} años."] as const;
export const BIO_MURIO = ["Murió de {causa} en {fecha}, a los {edad} años.", "Su vida terminó en {fecha}: murió de {causa} a los {edad} años."] as const;
export const BIO_RELATOS = ["De {el_ella} se cuenta {lista}.", "Su nombre vive en {lista}."] as const;

/** Rasgos para la biografía, por etiqueta de la ficha (si falta, la etiqueta en minúscula). */
export const RASGO_CORTO: Readonly<Record<string, string>> = {};

/** Palabras del texto corrido que pueden ir en minúscula detrás de un conector. */
export const MINUSCULA = new Set([
  "el", "la", "los", "las", "un", "una", "unos", "unas", "se", "en", "ya", "nació", "nacieron", "murió", "murieron", "hubo",
  "llegó", "llegaron", "pasaron", "pasó", "fue", "fueron", "todo", "durante", "con", "desde", "empezó", "vinieron", "del",
  "lejos", "al", "así", "sin", "gracias", "a", "de", "cuando", "otra", "otro", "apareció", "unos", "ese", "esa", "hoy",
  "alguien", "nadie", "algo", "tras", "después", "poco", "más", "por", "entre", "aquel", "aquella", "las", "lo", "le",
  "dicen", "cuentan", "contaron", "hiela", "llegué", "encontraron", "descubrieron", "creyeron", "temieron", "celebraron",
  "decidió", "decidieron", "eligió", "eligieron", "abrió", "abrieron", "perdió", "perdieron", "dio", "dieron", "vio", "oyó",
]);
