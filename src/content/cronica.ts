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
  "La familia de {b} creció: nació {a}.",
  "Hubo una cuna nueva en la colonia: {a}, {hijo} de {b}.",
  "{a} llegó para {b}{p}.",
  "Se oyó llorar a {a}, {hijo} de {b}, por primera vez.",
] as const;

/** Nacimientos contados de a varios (un año con dos a cuatro). {lista} son nombres (siempre más de uno); {n} cuántos. */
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

/**
 * Lo que nació o murió en un año cuando el registro ya fundió esos hechos menores (no queda el nombre): varias
 * maneras, para que un capítulo de años largos no diga diez veces "Nació una criatura." (AUD6-02).
 */
export const F_NACIO_SIN_NOMBRE = [
  "Nació una criatura.",
  "Hubo una cuna más en la colonia.",
  "La colonia sumó un recién nacido.",
  "Se oyó llorar a un recién nacido bajo la roca.",
] as const;
export const F_NACIERON_SIN_NOMBRE = ["Nacieron {n} criaturas.", "Hubo {n} cunas nuevas.", "La colonia sumó {n} recién nacidos."] as const;
export const F_MURIO_SIN_NOMBRE = ["Murió uno.", "Hubo una tumba más.", "La colonia despidió a uno de los suyos."] as const;
export const F_MURIERON_SIN_NOMBRE = ["Murieron {n}.", "Hubo {n} tumbas nuevas.", "La colonia despidió a {n} de los suyos."] as const;

/** Muertes, por causa (las claves son las de DEATH_CAUSES). */
export const F_MUERTE: Readonly<Record<string, readonly string[]>> = {
  vejez: [
    "{a} murió {viejo}, a los {edad} años.",
    "Se apagó {a}, que había vivido {edad} años.",
    "{a} cerró los ojos por última vez a los {edad} años.",
    "A los {edad} años, {a} se durmió y no despertó.",
    "Con {edad} años a cuestas, {a} se fue en paz.",
    "La vejez se llevó a {a}, a los {edad} años.",
    "Murió {a}, {viejo} y en paz, a los {edad} años.",
    "{a} llegó a los {edad} años, y ahí se le acabó el camino.",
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
  frío: [
    "{a} murió de frío.",
    "El frío se llevó a {a}.",
    "{a} se quedó a la intemperie y el frío no perdonó.",
    "A {a} {lo} heló el invierno, a los {edad} años.",
    "{a} pasó el invierno lejos del fuego y no vio la primavera.",
    "La helada encontró a {a} sin abrigo.",
  ],
  enfermedad: ["Una enfermedad se llevó a {a}.", "{a} murió {enfermo}, a los {edad} años.", "{a} cayó enfermo y no se levantó."],
  sed: [
    "{a} murió de sed.",
    "La sed se llevó a {a}.",
    "{a} no encontró agua a tiempo y murió de sed, a los {edad} años.",
    "A {a} {lo} secó la sed, lejos de toda charca.",
    "{a} buscó agua hasta el final y no la halló.",
  ],
  "falta de aire": [
    "{a} murió sin aire, en un cuarto sellado.",
    "Al cuarto sellado se le acabó el aire, y a {a} con él.",
    "{a} se durmió en el aire viejo y no despertó, a los {edad} años.",
  ],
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
  "{a} eligió a {b} para compartir el camino.",
  "{a} y {b} se juntaron, y ya no se separaron.",
  "{a} y {b} empezaron a dormir bajo la misma manta.",
  // 2026-12-24: en un siglo hay unas treinta parejas; con cinco frases una salía 8 veces en 385 (más del 2 %).
  "{a} y {b} se buscaron, y se quedaron juntos.",
  "Entre {a} y {b} nació algo que duró.",
  "Desde entonces {a} y {b} compartieron el mismo rincón.",
] as const;
export const F_PAREJAS_VARIAS = ["Se formaron parejas nuevas: {lista}.", "Hubo amores nuevos: {lista}."] as const;

/** Llegadas de quien se queda. */
export const F_LLEGADA = [
  "{a} llegó del clan {clan} y se quedó.",
  "{a}, del clan {clan}, pidió un lugar junto al fuego.",
  "Del clan {clan} vino {a}, y se quedó para siempre.",
] as const;
export const F_LLEGADA_SIN_CLAN = [
  "{a} llegó siguiendo el humo y se quedó.",
  "Un día apareció {a} en la ladera y se quedó.",
  "{a} llegó de lejos, sin clan que {lo} reclamara, y encontró lugar junto al fuego.",
  "Golpeó la roca {a}, que venía con lo puesto; le abrieron.",
  "{a} subió por el valle buscando gente, y aquí se quedó.",
] as const;
/**
 * Las mismas cuando al llegar no había ninguna hoguera encendida (cimiento 16: nadie llega "siguiendo el humo" de un
 * fuego que no existe). Mismo largo y orden que las de arriba: solo cambian las que hablan de fuego.
 */
export const F_LLEGADA_SIN_FUEGO = [
  "{a} llegó del clan {clan} y se quedó.",
  "{a}, del clan {clan}, pidió un lugar entre los de la colonia.",
  "Del clan {clan} vino {a}, y se quedó para siempre.",
] as const;
export const F_LLEGADA_SIN_CLAN_SIN_FUEGO = [
  "{a} vio gente trabajando la roca, subió y se quedó.",
  "Un día apareció {a} en la ladera y se quedó.",
  "{a} llegó de lejos, sin clan que {lo} reclamara, y encontró lugar entre los de la colonia.",
  "Golpeó la roca {a}, que venía con lo puesto; le abrieron.",
  "{a} subió por el valle buscando gente, y aquí se quedó.",
] as const;
export const F_LLEGADA_GRUPO = [
  "Del clan {clan} llegaron {lista}, y la colonia les hizo lugar.",
  "Llegaron {lista}, del clan {clan}, buscando dónde vivir.",
  "{lista} vinieron del clan {clan} y se quedaron.",
] as const;
export const F_VISITA = ["Pasaron {n} {quienes} del clan {clan}.", "Unos {quienes} del clan {clan} pararon en la colonia."] as const;
/** Uno solo de paso ("Una sola voz": no "Pasaron 1 viajeros"). */
export const F_VISITA_UNO = ["Pasó por la colonia uno de los {quienes} del clan {clan}."] as const;
export const F_VISITA_SE_VAN = ["Los {quienes} del clan {clan} siguieron su camino."] as const;

/** Saber. {porque} es la chispa ("Hilda vio humear un tronco…"). */
export const F_DESCUBRIMIENTO = [
  "{a} descubrió un saber nuevo: {saber}.",
  "Fue {a} quien dio con algo nuevo: {saber}.",
  "{a} encontró la manera, y el clan ganó un saber: {saber}.",
  "Gracias a {a}, el clan aprendió algo que no sabía: {saber}.",
] as const;
/** La chispa fue de {b} y quien terminó la línea fue {a} (REV6-01): se nombra a los dos con su papel. */
export const F_DESCUBRIMIENTO_DOS = [
  "{porque} {a} siguió esa idea hasta dar con un saber nuevo: {saber}.",
  "{porque} La idea fue de {b}; quien la llevó al final fue {a}: {saber}.",
  "{porque} {a} tomó la idea de {b} y la llevó hasta el final: {saber}.",
  "{porque} Fue {a} quien convirtió esa idea en un saber: {saber}.",
] as const;
export const F_DESCUBRIMIENTO_PORQUE = [
  "{porque} De ahí sacó {a} un saber nuevo: {saber}.",
  "{porque} Así fue como {a} dio con un saber nuevo: {saber}.",
  "{porque} De esa chispa sacó {a}, al final, un saber nuevo: {saber}.",
  "{porque} Lo pensó unos días, y así nació un saber nuevo: {saber}.",
  "{porque} Desde entonces el clan tiene un saber más: {saber}.",
  "{porque} Lo que {a} aprendió ese día tiene nombre: {saber}.",
] as const;
/**
 * Los saberes nuevos de un capítulo que pasaron el tope de frases propias (SABERES_POR_CAPITULO en cronica/texto.ts),
 * juntos al final. {lista}: los saberes; {n}: cuántos, en letras; {con}: "; los trajeron A, B y C" o "".
 */
export const F_SABERES_JUNTOS = [
  "En esos años el clan sumó además {n} saberes: {lista}{con}.",
  "No fueron los únicos hallazgos: llegaron también {lista}{con}.",
  "La lista de lo aprendido siguió creciendo con {lista}{con}.",
  "Hubo más saberes nuevos en esos años: {lista}{con}.",
] as const;
export const F_SABERES_JUNTOS_UNO = ["Hubo todavía otro saber nuevo en esos años: {lista}{con}.", "Y aún llegó un saber más: {lista}{con}."] as const;
export const F_RECUERDO = ["{a} recordó un saber que el clan había olvidado: {saber}.", "{a} volvió a dar con algo perdido hacía tiempo: {saber}."] as const;
/** Sin una muerte justo antes (REV6-06: no se inventa la causa; para eso está F_SABER_PERDIDO_TRAS). */
export const F_SABER_PERDIDO = [
  "El clan perdió un saber, {saber}: ya nadie quedaba que lo supiera.",
  "Se olvidó un saber del clan: {saber}.",
  "Nadie volvió a practicarlo, y el clan olvidó un saber: {saber}.",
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
  "A {a} {lo} trajeron {malherido} después de cruzarse con {fiera}.",
  "Hubo que cargar a {a} hasta la colonia: {fiera} {lo} había dejado {malherido}.",
  "{a} volvió {malherido}, con las marcas de {fiera} en el cuerpo.",
] as const;
/** Ataques menores del año, de a varias personas distintas ({lista}: siempre más de una). */
export const F_ATAQUES_VARIOS = [
  "Las fieras hirieron a {lista}.",
  "{Lista} salieron heridos de un zarpazo.",
  "Lejos del fuego, las fieras alcanzaron a {lista}.",
  "{Lista} volvieron con marcas de garras.",
  "Las fieras rondaron cerca, y {lista} lo pagaron con heridas.",
] as const;
/** Lo mismo con una sola persona ({veces}: "", " dos veces"…). */
export const F_ATAQUES_UNO = [
  "Las fieras hirieron a {a}{veces}.",
  "{a} volvió con marcas de garras{veces}.",
  "Las fieras rondaron cerca, y {a} lo pagó con heridas.",
  "Un zarpazo alcanzó a {a}{veces}.",
  "Lejos del fuego, una fiera alcanzó a {a}{veces}.",
  "Las garras de una fiera dejaron su marca en {a}{veces}.",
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
export const F_ELECCION = ["", "", "Se decidió así: ", "La colonia resolvió: "] as const;

/** La segunda vez de algo en el mismo capítulo (AUD6-02). */
export const OTRA_VEZ = ["Otra vez, ", "De nuevo, ", "Volvió a pasar: ", "Una vez más, "] as const;
/**
 * Lo que se repitió más en un capítulo, en una frase al final (AUD6-02). {que}: lo que pasó (ver REPETIDO), {veces}:
 * "dos veces", "tres veces"; {con}: "; les tocó a A, B y C" o "".
 */
export const F_REPETIDO = [
  "Además, {que} {veces} más{con}.",
  "En esos años, {que} otras {veces}{con}.",
  "No fue la única vez: {que} {veces} más{con}.",
  "Y {que} {veces} más{con}.",
] as const;
/** Lo que ya es costumbre en la colonia, todo junto ({lista}: "los viejos contaron sus relatos (52 veces)"…). */
export const F_HABITUAL = ["Y lo de siempre siguió pasando: {lista}.", "Lo de cada año no faltó: {lista}.", "La vida de todos los días siguió igual: {lista}."] as const;
export const F_REPETIDO_UNA = ["Además, {que} una vez más{con}.", "Y {que} otra vez{con}."] as const;
/** Qué pasó, por plantilla del director, para juntar las repeticiones (en pasado, sin punto). Si falta, se arma de la crónica de la plantilla. */
export const REPETIDO: Readonly<Record<string, string>> = {
  subsuelo_derrumbe: "la sala grande se derrumbó",
  natural_temblor: "la montaña tembló",
  personal_amistad_de_pico: "nacieron amistades cavando",
  espiritu_ofrenda_pedida: "los espíritus pidieron ofrendas",
  personal_pesadilla: "alguien soñó que la roca respiraba",
  tradicion_relato_al_fuego: "los viejos contaron sus relatos",
  // Cimiento 16: las plantillas con texto `sinFuego` no se resumen con su crónica de fuego (pudo no haberlo).
  social_noche_de_cuentos: "se contaron cuentos del viejo clan",
  social_consejo_del_rumbo: "la colonia se juntó a elegir su rumbo",
  tradicion_relato_en_peligro: "un relato estuvo a punto de perderse",
  personal_figura_tallada: "salió una figura nueva de la piedra",
  espiritu_sueno_revelado: "alguien soñó con los espíritus",
  personal_mano_aplastada: "una piedra aplastó una mano",
  natural_setas_tras_lluvia: "la lluvia trajo setas",
  asent_lindes: "dos vecinos se disputaron un surco",
  asent_lo_guardado: "se volvió a discutir de quién es lo guardado",
  arrebato_vision: "alguien quiso tallar la cara de un espíritu",
  // "Una sola voz" (2026-12-25): las que llevan un nivel, para no decir "en el nivel algo".
  subsuelo_filtracion: "el agua se filtró en las galerías",
  subsuelo_crecida: "la crecida inundó un nivel",
  subsuelo_caverna_hallada: "la colonia descubrió otra caverna",
  enc_bajar_un_nivel: "la colonia bajó un nivel más",
};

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
  "Entonces, ",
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
export const ANIO_TRANQUILO = [
  "El año {anio} pasó sin grandes sobresaltos.",
  "El año {anio} fue de trabajo callado.",
  "Del año {anio} no se cuenta nada: se cavó, se comió y se durmió.",
  "En el año {anio} no pasó nada que valga una historia.",
  "El año {anio} fue de los que se olvidan, y así está bien.",
] as const;

/** Apertura del primer capítulo. {lista}: fundadores; {n} cuántos. */
export const FUNDACION = [
  "En la primavera del año 1, {n} enanos llegaron a {lugar} y encendieron el primer fuego.",
  "Fueron {n} los que subieron a {lugar} con lo puesto y una brasa guardada.",
  "La historia empieza cuando {n} enanos eligieron {lugar} para vivir.",
] as const;
export const FUNDADORES = ["Entre ellos estaban {lista}.", "Eran {lista}, y otros que la memoria no guardó tanto.", "Iban, entre otros, {lista}."] as const;

/** Apertura de los demás capítulos. */
export const APERTURA_ERA = ["Con la {era} empezó otro tiempo.", "La colonia había entrado en la {era}, y ya nada era igual.", "Empezaba la {era}."] as const;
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
/** Capítulo que empieza con la crisis de una era: "difíciles" solo si hubo hambre, muertes violentas o pérdidas. */
export const T_CRISIS = ["Los años difíciles", "El tiempo de las discusiones", "La prueba"] as const;
export const T_CRISIS_CALMA = ["El tiempo de las discusiones", "La prueba", "Antes del cambio"] as const;
export const T_PERSONA = ["Los años de {a}", "En tiempos de {a}", "La época de {a}"] as const;
export const T_TRANQUILO = ["Años de trabajo", "La paciencia de la piedra", "Tiempos callados", "Entre cosechas"] as const;

/** Resumen de una línea para el índice (los años ya van en la línea de arriba: REV6-15). */
export const RESUMEN = "{clave}";
export const RESUMEN_EN_CURSO = "{clave}";

/** Mitos. */
export const MITO_MARCO = [
  "Cuentan los viejos que {texto_min}",
  "Así se cuenta junto al fuego: {texto_min}",
  "Dicen que {texto_min}",
  "Los que lo oyeron de sus abuelos lo cuentan así: {texto_min}",
] as const;
/** Colonia joven (menos de MITO_JOVEN_ANIOS): todavía no hay viejos ni abuelos que lo cuenten. */
export const MITO_MARCO_JOVEN = ["Ya se cuenta que {texto_min}", "Junto al fuego ya se dice que {texto_min}", "Dicen que {texto_min}"] as const;
export const MITO_JOVEN_ANIOS = 10;
export const MITO_QUIEN = [
  "Hoy lo cuentan {n}; quien mejor lo sabe es {a}.",
  "Lo saben {n} en la colonia, y nadie lo cuenta como {a}.",
] as const;
export const MITO_QUIEN_UNO = ["Ya solo lo cuenta {a}.", "Lo sabe {a}, y nadie más."] as const;
export const MITO_NADIE = ["Ya casi nadie lo cuenta."] as const;
/** {lo}: "lo" o "la", según el espíritu (REV6-08). */
export const MITO_ESPIRITU = ["Se {lo} imaginan como {forma}.", "Quien dice haber{lo} visto habla de {forma}.", "{Lo} pintan como {forma}."] as const;

/** Biografías. */
export const BIO_NACIO = ["{a} nació en la colonia, {hijo} de {b}{p}, en {fecha}.", "{a} vino al mundo en {fecha}; {su_madre} era {b}{y_padre_bio}."] as const;
export const BIO_FUNDADOR = ["{a} fue de los que fundaron la colonia: llegó con {edad_lleg} años.", "{a} llegó con la expedición que fundó la colonia, a los {edad_lleg} años."] as const;
export const BIO_LLEGO = ["{a} llegó a la colonia en {fecha}, con {edad_lleg} años{de_clan}.", "{a} no nació aquí: llegó en {fecha}{de_clan}, a los {edad_lleg} años."] as const;
export const BIO_CARACTER = ["Se {lo} recuerda {rasgos}.", "Era {rasgos}.", "Quienes {lo} conocieron {lo} describen {rasgos}."] as const;
export const BIO_OFICIO = ["Se ganó el respeto como {oficio}.", "Hacía de {oficio}, y lo hacía bien.", "En la colonia se {lo} conocía como {oficio}."] as const;
/** Para quien vive (REV6-11): en presente. */
export const BIO_CARACTER_VIVO = ["Es {rasgos}.", "Quienes {lo} conocen {lo} describen {rasgos}.", "Tiene fama de {rasgos}."] as const;
export const BIO_OFICIO_VIVO = ["Se está ganando el respeto como {oficio}.", "Hace de {oficio}, y lo hace bien.", "En la colonia se {lo} conoce como {oficio}."] as const;
/** Apertura de los hechos de un año en la biografía (REV6-11). */
export const BIO_ANIO = ["En el año {anio}, ", "Para el año {anio}, ", "Ya en el año {anio}, ", "Durante el año {anio}, "] as const;
export const BIO_ANIO_SIGUIENTE = ["Al año siguiente, ", "Un año después, "] as const;
export const BIO_ANIO_PRIMERO = ["Su primer año en la colonia, ", "Ese primer año, "] as const;
export const BIO_MISMO_ANIO = ["Ese mismo año, ", "Poco después, ", "", "Más tarde, "] as const;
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
  pesca: ["pescador", "pescadora"],
};
/** Lo mismo que ya se contó volvió a pasar (al final de la frase): {n} "otra vez", "tres veces más". */
export const BIO_REPITE = [", y pasó {n}.", ", y no fue la única vez: pasó {n}."] as const;
export const BIO_PAREJA = ["En {fecha}, se unió a {b}.", "Compartió el fuego con {b} desde {fecha}."] as const;
export const BIO_HIJOS = ["Tuvo {n} {hijos}: {lista}.", "Dejó {n} {hijos}: {lista}."] as const;
/** {edad} ya trae "años" ("un año", "menos de un año": `edadEnAnios` de voz.ts). */
export const BIO_VIVE = ["Hoy tiene {edad} y sigue en la colonia.", "Vive todavía, con {edad}."] as const;
export const BIO_MURIO = ["Murió de {causa} en {fecha}, a los {edad} años.", "Su vida terminó en {fecha}: murió de {causa} a los {edad} años."] as const;
export const BIO_RELATOS = ["De {el_ella} se cuenta {lista}.", "Su nombre vive en {lista}."] as const;

/** Palabras del texto corrido que pueden ir en minúscula detrás de un conector. */
export const MINUSCULA = new Set([
  "el", "la", "los", "las", "un", "una", "unos", "unas", "se", "en", "ya", "nació", "nacieron", "murió", "murieron", "hubo",
  "llegó", "llegaron", "pasaron", "pasó", "fue", "fueron", "todo", "durante", "con", "desde", "empezó", "vinieron", "del",
  "lejos", "al", "así", "sin", "gracias", "a", "de", "cuando", "otra", "otro", "apareció", "unos", "ese", "esa", "hoy",
  "alguien", "nadie", "algo", "tras", "después", "poco", "más", "por", "entre", "aquel", "aquella", "las", "lo", "le",
  "dicen", "cuentan", "contaron", "hiela", "llegué", "encontraron", "descubrieron", "creyeron", "temieron", "celebraron",
  "decidió", "decidieron", "eligió", "eligieron", "abrió", "abrieron", "perdió", "perdieron", "dio", "dieron", "vio", "oyó",
]);
