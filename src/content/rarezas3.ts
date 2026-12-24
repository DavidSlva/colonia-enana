/**
 * Fase 9, tramo 9g: SUCESOS RAROS DE GUERRA (docs/diseno.md, "Fase 9: guerra y diplomacia", "Sucesos raros de guerra";
 * decisión "Fase 9, tramo 9g" en docs/decisiones.md). Tercer catálogo de sucesos raros, aparte de rarezas.ts y
 * rarezas2.ts para no chocar con ellos: lo lee src/core/events/rarezas/guerra.ts, que arma cada suceso con piezas que
 * ya existen en la partida (la hueste que marcha, el vigía, la prenda, el forastero, el choque que terminó parejo, el
 * caído que curamos, el dios despierto, la manada que cruza) y cuenta su CADENA de eslabones en el "¿Por qué?".
 *
 * Reglas (las de los sucesos raros, cimientos 12, 15 y 16):
 *  - Sin su causa no puede pasar; cada cláusula del "¿Por qué?" se vuelve a evaluar en las pruebas contra el estado.
 *  - Lo que hace daño a uno de los nuestros llega después de una señal (`abre_la_puerta`) o es la consecuencia de un
 *    choque que ya tuvo su aviso (`el_que_huyo`). Nadie muere por un suceso de este catálogo.
 *  - Un suceso puede dejar un ESLABÓN (lo guarda el motor) que otro suceso, o las ganas de guerra de un clan, leen
 *    después: el que huyó vuelve; al que no dejamos volver les cuenta por dónde entrar; el espía cuenta lo que vio.
 *  - Los ids se guardan en las partidas y en la crónica: no se renombran. Textos propios (cimiento 3). Topes: título
 *    32, texto 230, cláusula 120, opción 40, resultado 120, crónica 100.
 *
 * La probabilidad es POR DÍA mientras la causa está (en cienmilésimas) o POR CHOQUE (en %), y la multiplica el ritmo
 * de la dificultad (`RAREZAS_GUERRA_POR_DIFICULTAD` en dificultad.ts): así se puede aflojar sin reescribir nada.
 */
import type { Grado } from "./rarezas";
import type { Tono } from "./types";

export type CuandoGuerra = "dia" | "choque";

export interface SucesoGuerraDef {
  id: string;
  /** Nombre del suceso (≤ 32). */
  nombre: string;
  grado: Grado;
  cuando: CuandoGuerra;
  /** Por día (cienmilésimas) mientras se da la causa, o por choque (%). */
  prob: number;
  /** Años en que el mismo suceso no vuelve en la partida. */
  anios: number;
  /** Cuán raro es, en palabras (la línea de la carta; nunca miente sobre `prob`). */
  linea: string;
  tono: Tono;
  /** En qué se vuelve en la tradición oral ("En los tiempos de antes, …"). */
  mito: string;
}

export const RAREZAS_GUERRA: readonly SucesoGuerraDef[] = [
  {
    id: "hueste_nieve",
    nombre: "La hueste en la nieve",
    grado: "raro",
    cuando: "dia",
    prob: 3000,
    anios: 2,
    linea: "Le pasa a una de cada cinco huestes que cruzan la montaña o la tundra en invierno.",
    tono: "pena",
    mito: "una hueste entera se volvió nieve en un paso, y el paso todavía cuenta sus nombres",
  },
  {
    id: "cuerno_solo",
    nombre: "El cuerno que sonó solo",
    grado: "poco_comun",
    cuando: "dia",
    prob: 800,
    anios: 1,
    linea: "Pasa en uno de cada cinco meses de amenaza con un vigía cansado.",
    tono: "miedo",
    mito: "un vigía sopló el cuerno para nada, y la vez que era verdad nadie le creyó",
  },
  {
    id: "prenda_queda",
    nombre: "La prenda que no quiso volver",
    grado: "raro",
    cuando: "dia",
    prob: 4000,
    anios: 3,
    linea: "Le pasa a una de cada tres prendas que se hicieron una vida aquí.",
    tono: "asombro",
    mito: "una prenda de paz echó raíces y su pueblo no supo si enojarse o alegrarse",
  },
  {
    id: "forastero_pregunta",
    nombre: "El forastero que pregunta mucho",
    grado: "raro",
    cuando: "dia",
    prob: 300,
    anios: 6,
    linea: "Pasa una vez cada pocos años con un clan que nos mira mal y uno de los suyos entre nosotros.",
    tono: "miedo",
    mito: "un forastero contaba los sacos de noche, y lo que contó lo oyó otro pueblo",
  },
  {
    id: "batalla_de_dos",
    nombre: "La batalla que ganaron los dos",
    grado: "raro",
    cuando: "choque",
    prob: 60,
    anios: 4,
    linea: "Pasa en más de la mitad de los choques que terminan sin que nadie ceda.",
    tono: "orgullo",
    mito: "hubo una batalla que los dos pueblos cantan como suya, y por eso ninguno la olvida",
  },
  {
    id: "el_que_huyo",
    nombre: "El que huyó",
    grado: "poco_comun",
    cuando: "choque",
    prob: 30,
    anios: 3,
    linea: "Pasa en uno de cada tres choques perdidos con un guardia temeroso en el frente.",
    tono: "pena",
    mito: "un guardia corrió hacia el monte en vez de hacia la boca, y el monte se lo quedó un tiempo",
  },
  {
    id: "el_que_volvio",
    nombre: "El que volvió",
    grado: "poco_comun",
    cuando: "dia",
    prob: 2500,
    anios: 0,
    linea: "Casi todos los que huyen y siguen vivos vuelven antes de un año.",
    tono: "pena",
    mito: "el que huyó volvió flaco, y la boca tuvo que decidir si era de los suyos",
  },
  {
    id: "caido_curado",
    nombre: "El caído que curamos",
    grado: "poco_comun",
    cuando: "dia",
    prob: 600,
    anios: 0,
    linea: "Uno de cada tres grupos de caídos que se curan vuelve a saber de nosotros.",
    tono: "asombro",
    mito: "curaron a un enemigo caído y años después supieron qué había hecho con esa vida",
  },
  {
    id: "abre_la_puerta",
    nombre: "El que abre la puerta",
    grado: "rarisimo",
    cuando: "dia",
    prob: 1500,
    anios: 20,
    linea: "Pasa una vez en muchas vidas: hace falta un asedio y alguien con el corazón partido adentro.",
    tono: "miedo",
    mito: "alguien abrió la tranca de noche, y desde entonces la tranca la cuidan dos",
  },
  {
    id: "manada_campamento",
    nombre: "La manada y el campamento",
    grado: "rarisimo",
    cuando: "dia",
    prob: 20000,
    anios: 20,
    linea: "Pasa casi nunca: una hueste tiene que acampar en la ruta del paso el día en que cruza la manada.",
    tono: "asombro",
    mito: "una manada de bramadores pasó por encima de un campamento enemigo, y la tierra eligió bando",
  },
  {
    id: "dios_en_la_boca",
    nombre: "El dios en la boca",
    grado: "raro",
    cuando: "dia",
    prob: 2000,
    anios: 10,
    linea: "Pasa en uno de cada diez asedios contra una colonia con un dios despierto y fuerte.",
    tono: "asombro",
    mito: "los sitiadores vieron la señal del dios sobre la boca y algunos no quisieron pelear contra él",
  },
];

export const RAREZA_GUERRA_DE: ReadonlyMap<string, SucesoGuerraDef> = new Map(RAREZAS_GUERRA.map((d) => [d.id, d]));

/** Biomas donde la nieve se come a una hueste en invierno (ids de world/site.ts: Tundra 2, Montaña 5). */
export const BIOMAS_NIEVE: readonly number[] = [2, 5];
export const BIOMA_NOMBRE: Readonly<Record<number, string>> = { 2: "la tundra", 5: "la montaña" };

/** Números de las piezas (umbrales y lo que se pierde). */
export const RG = {
  /** Cabezas mínimas para que la nieve tenga de dónde comer. */
  nieveMin: 6,
  /** Las ganas de un clan que mira mal (recelo) para que su forastero sea un espía. */
  ganasMinEspia: 30,
  /** Trato (habilidad social) desde el que la voz del trato nota al espía. */
  tratoNota: 5,
  /** Estrés del vigía (0..100) o ansiedad (rasgo) desde el que el cuerno suena solo. */
  estresVigia: 60,
  ansiedadVigia: 75,
  /** Valentía (rasgo, 0..100) hasta la que un guardia puede huir. */
  valentiaHuye: 35,
  /** Días fuera antes de que el que huyó pueda volver. */
  diasFuera: 40,
  /** Días desde que se curó a los caídos hasta que alguno vuelve. */
  diasCaido: 120,
  /** Días de plazo de una prenda en que se ve si se quiere quedar. */
  diasPrenda: 10,
  /** Ánimo hasta el que alguien de sangre enemiga ronda la tranca. */
  animoTraidor: 0,
  /** Poder del dios despierto (0..100) desde el que los sitiadores lo temen. */
  poderDios: 40,
  /** Casillas entre el campamento y el carril de la manada. */
  carrilManada: 6,
  /** Partes de las ganas que dejan los eslabones: puntos y años que duran. */
  ganasNieve: -18,
  aniosNieve: 1,
  ganasEspia: 10,
  aniosEspia: 1,
  ganasEspiaFalso: -8,
  ganasDesterrado: 8,
  aniosDesterrado: 2,
  ganasGuia: 6,
  aniosGuia: 1,
  ganasBatalla: 6,
  aniosBatalla: 3,
  /** Regalo del caído que vuelve. */
  regaloPiedra: 30,
  regaloMineral: 10,
  /** Confianza que suma la prenda que se queda (si nos quieren) o el caído que vuelve. */
  lazoPrenda: 5,
  lazoCaido: 5,
  /** Agravio (confianza que resta) si la prenda se queda y no nos quieren. */
  agravioPrenda: 6,
} as const;

const anio = (y: number) => `año ${y}`;

/** Textos (funciones con lo medido; cimiento 3: propios). */
export const TX = {
  // ------------------------------------------------------------------ la hueste en la nieve
  nieve: {
    causaInvierno: (dia: number) => `Es invierno (día ${dia}) y la nieve tapa los pasos.`,
    causaHueste: (a: string, n: number, b: string) => `La hueste de los ${a} (unos ${n}) marchaba contra los ${b}.`,
    causaBioma: (bioma: string) => `Cruzaba ${bioma}, donde el invierno no perdona.`,
    titulo: "La hueste en la nieve",
    mitad: (a: string, perdidos: number, quedan: number) =>
      `Llega el rumor: la hueste de los ${a} se metió en la nieve del paso y dejó a ${perdidos} enterrados. Sigue con ${quedan}, flacos y sin ganas de pelear.`,
    casi: (a: string, perdidos: number, quedan: number) =>
      `Llega el rumor: la nieve se tragó a la hueste de los ${a}. Murieron ${perdidos} en el paso; los ${quedan} que quedan apenas caminan.`,
    cronica: (a: string, perdidos: number) => `La nieve se tragó a ${perdidos} de la hueste de los ${a} en un paso de invierno.`,
    parte: (perdidos: number, y: number) => `Perdieron a ${perdidos} en la nieve del ${anio(y)}: no quieren otra marcha`,
  },
  // ------------------------------------------------------------------ el cuerno que sonó solo
  cuerno: {
    causaVigia: "Hay un vigía en el mojón de la boca.",
    causaAmenaza: (a: string) => `Hay amenaza: ${a}.`,
    causaEstres: (n: string, e: number) => `${n} hace la guardia con el estrés en ${e} de 100.`,
    causaAnsioso: (n: string) => `${n} es de los que viven esperando la próxima desgracia.`,
    causaNadie: "No hay ningún enemigo a la vista.",
    causaAntes: (n: string, y: number) => `${n} ya sopló el cuerno para nada en el ${anio(y)}.`,
    causaVerdad: (c: string) => `Esta vez los ${c} sí están entrando por el borde.`,
    tituloFalsa: "El cuerno que sonó solo",
    falsa: (n: string) =>
      `De noche suena el cuerno del mojón. Todos corren a la boca con lo que tienen a mano… y no hay nadie. ${n} jura que vio sombras moverse en el monte.`,
    tituloNadie: "La segunda vez",
    nadie: (n: string) => `Otra noche, otro cuerno. Esta vez casi nadie se levanta: «es ${n} otra vez». ${n} se queda solo en el mojón, mirando el monte.`,
    tituloVerdad: "El cuerno que nadie oyó",
    verdad: (n: string, c: string) =>
      `${n} sopla el cuerno con todo el aire que tiene. Nadie se mueve: ya sonó para nada antes. Cuando alguien se asoma, los ${c} ya cruzan el borde.`,
    animoFalsa: "Corrimos a la boca por nada",
    animoVigia: "Nadie le cree al cuerno",
    animoVerdad: "No le creímos al cuerno",
    cronicaFalsa: (n: string) => `${n} sopló el cuerno de noche y no había nadie.`,
    cronicaNadie: (n: string) => `${n} sopló el cuerno otra vez y casi nadie se levantó.`,
    cronicaVerdad: (n: string, c: string) => `Nadie le creyó a ${n} la noche en que los ${c} llegaron de verdad.`,
  },
  // ------------------------------------------------------------------ la prenda que no quiso volver
  prenda: {
    causaPlazo: (n: string, c: string, dias: number) => `${n} vive con nosotros como prenda de los ${c}; el plazo vence en ${dias} días.`,
    causaPareja: (n: string, q: string) => `${n} tiene pareja aquí: ${q}.`,
    causaAmigo: (n: string, q: string) => `${n} tiene aquí una amistad que no quiere dejar: ${q}.`,
    titulo: "La prenda que no quiso volver",
    texto: (n: string, c: string, reaccion: string) =>
      `El plazo de ${n} se termina y los ${c} lo esperan. ${n} pide quedarse: dice que su casa ya es esta. ${reaccion}`,
    reaccionLazo: (c: string) => `Los ${c} nos tienen confianza: lo tomarían como un lazo.`,
    reaccionAgravio: (c: string) => `Los ${c} desconfían de nosotros: lo tomarían como un agravio.`,
    quedarse: "Que se quede",
    volver: "Que vuelva con los suyos",
    resQuedaLazo: (n: string, c: string) => `${n} se queda. Los ${c} mandan decir que ahora tienen un pariente aquí.`,
    resQuedaAgravio: (n: string, c: string) => `${n} se queda. Los ${c} dicen que les robamos a uno de los suyos.`,
    resVuelve: (n: string) => `${n} se despide en la boca. Le cuesta irse.`,
    cronicaQueda: (n: string, c: string) => `${n}, prenda de los ${c}, pidió quedarse y se quedó.`,
    cronicaVuelve: (n: string, c: string) => `${n}, prenda de los ${c}, quería quedarse, pero volvió con los suyos.`,
    animoPareja: (n: string) => `${n} tuvo que irse`,
    agravio: (n: string, y: number) => `Se nos quedó ${n}, su prenda, en el ${anio(y)}`,
  },
  // ------------------------------------------------------------------ el forastero que pregunta mucho
  espia: {
    causaGanas: (c: string, g: number) => `Los ${c} nos miran mal: sus ganas de guerra están en ${g}.`,
    causaSuyo: (n: string, c: string) => `${n} es de los ${c} y vive entre nosotros.`,
    causaSolo: (n: string) => `${n} no tiene pareja ni hijos aquí.`,
    causaVoz: (v: string, s: number) => `${v} tiene buen trato (${s}) y se fija en quién pregunta qué.`,
    causaSinVoz: (s: number) => `Nadie tiene trato para notarlo: el mejor llega a ${s}.`,
    tituloNota: "El forastero que pregunta mucho",
    nota: (n: string, v: string) =>
      `${n} pregunta cuántos sacos hay, por dónde se baja y cuántos saben pelear. ${v} lo nota: no es curiosidad, es una cuenta. ¿Qué hacemos con él?`,
    echar: "Que se vaya",
    mentir: "Contarle mentiras",
    resEchar: (n: string) => `${n} se va sin despedirse. Lo que contó, lo cuenta a medias.`,
    resMentir: (n: string) => `Le muestran almacenes vacíos y gente flaca. ${n} se va contento con su cuenta.`,
    tituloSeFue: "El forastero se fue",
    seFue: (n: string, c: string) => `${n} se fue una mañana sin despedirse, rumbo a los ${c}. Después alguien recuerda cuántas preguntas hacía: los sacos, la boca, los guardias.`,
    cronicaSeFue: (n: string, c: string) => `${n} se fue con los ${c} y les contó lo que guardamos.`,
    cronicaEchar: (n: string) => `Echamos a ${n}, que preguntaba demasiado.`,
    cronicaMentir: (n: string) => `A ${n}, el espía, le contamos que no teníamos nada.`,
    parte: (n: string, y: number) => `Su espía ${n} les contó lo que guardamos (${anio(y)})`,
    parteFalso: (n: string, y: number) => `Su espía ${n} les dijo que no tenemos nada (${anio(y)})`,
  },
  // ------------------------------------------------------------------ la batalla que ganaron los dos
  dos: {
    causaParejo: (b: string, l: number) => `En ${b} nadie cedió en ${l} lances.`,
    causaGolpes: (nos: number, ellos: number) => `Hubo golpes de los dos lados: ${nos} nuestros y ${ellos} suyos.`,
    titulo: "La batalla que ganaron los dos",
    texto: (b: string, c: string) =>
      `Nadie cedió en ${b}. Esa noche, junto al fuego, ya se cuenta como victoria nuestra. Llega el rumor de que los ${c} la cantan igual: como suya.`,
    animo: (b: string) => `Ganamos en ${b}`,
    cronica: (b: string, c: string) => `Nosotros y los ${c} contamos ${b} como victoria propia.`,
    parte: (b: string, y: number) => `Cuentan como suya ${b} (${anio(y)})`,
  },
  // ------------------------------------------------------------------ el que huyó y el que volvió
  huyo: {
    causaCede: (b: string) => `En ${b} los nuestros cedieron.`,
    causaGuardia: (n: string) => `${n} estaba en la guardia, en el frente.`,
    causaMiedo: (n: string, v: number) => `${n} es temeroso (valentía ${v} de 100).`,
    titulo: (n: string) => `${n} huyó`,
    texto: (n: string, ep: string) =>
      `Cuando el frente se rompió, ${n} no corrió a la boca: corrió al monte. No volvió con los demás. Ya le dicen ${ep}.`,
    cronica: (n: string, b: string) => `${n} huyó al monte en ${b}.`,
    animo: "Huyó del choque",
    animoPareja: (n: string) => `${n} huyó y no volvió`,
  },
  volvio: {
    causaHuyo: (n: string, b: string, dias: number) => `Hace ${dias} días, ${n} huyó al monte en ${b}.`,
    causaVivo: (n: string) => `${n} sigue vivo afuera.`,
    titulo: "El que volvió",
    texto: (n: string, quienes: number) =>
      `${n} aparece en la boca con la ropa rota y cara de hambre. Pide entrar. ${quienes === 0 ? "Si entra, nadie de los que pelearon estaba para verlo" : quienes === 1 ? "Si entra, uno de los que pelearon le va a guardar rencor" : `Si entra, ${quienes} de los que pelearon le van a guardar rencor`}; si no, se irá a buscar otro techo.`,
    recibir: "Recibirlo",
    cerrar: "Cerrarle la puerta",
    resRecibir: (n: string) => `${n} entra. Algunos le dan la espalda.`,
    resCerrar: (n: string) => `${n} se queda mirando la boca y se va. Dicen que hacia el monte de los enemigos.`,
    cronicaRecibir: (n: string) => `${n} volvió del monte después de huir, y le abrimos la boca.`,
    cronicaCerrar: (n: string) => `${n}, el que huyó, volvió y le cerramos la puerta.`,
    animo: "Volví y nadie me mira",
    animoPareja: (n: string) => `A ${n} le cerraron la puerta`,
    parte: (n: string) => `${n}, al que no dejamos volver, les cuenta por dónde entrar`,
  },
  // ------------------------------------------------------------------ el caído que curamos
  caido: {
    causaCurados: (n: number, c: string, y: number) => `En el ${anio(y)} curamos a ${n} caídos de los ${c} y los devolvimos.`,
    causaPaz: (c: string, g: number) => `Hoy los ${c} no están en guerra con nosotros (ganas ${g}).`,
    causaGuerra: (c: string) => `Hoy los ${c} están en guerra con nosotros.`,
    causaGanas: (c: string, g: number) => `Los ${c} afilan hachas: sus ganas están en ${g}.`,
    tituloRegalo: "El caído que curamos",
    regalo: (q: string, c: string, piedra: number, mineral: number) =>
      `${q}, de los ${c}, llega con un fardo: ${piedra} de piedra y ${mineral} de mineral. Dice que es de uno que estaba caído en el campo y que alguien de aquí le cosió la pierna.`,
    tituloGuia: "El caído que los guía",
    guia: (q: string, c: string) =>
      `Llega el rumor de que a los ${c} los guía ${q}, uno de los caídos que curamos. Conoce la boca: la vio por dentro mientras lo curábamos.`,
    animoGuia: "Curamos al que ahora los guía",
    cronicaRegalo: (q: string, c: string) => `${q}, un caído de los ${c} que curamos, volvió con un regalo.`,
    cronicaGuia: (q: string, c: string) => `${q}, un caído que curamos, guía ahora a los ${c}.`,
    parteGuia: (q: string, y: number) => `Los guía ${q}, que curamos y conoce la boca (${anio(y)})`,
  },
  // ------------------------------------------------------------------ el que abre la puerta
  puerta: {
    causaAsedio: (c: string) => `Los ${c} asedian la boca cerrada.`,
    causaSangre: (n: string, c: string) => `${n} es de sangre ${c}: su gente está del otro lado de la tranca.`,
    causaAnimo: (n: string, a: number) => `${n} anda con el ánimo por el suelo (${a}).`,
    tituloSenal: "Alguien ronda la tranca",
    senal: (n: string) =>
      `Dos noches seguidas ven a ${n} junto a la tranca de la boca, sin hacer nada, mirando la madera. De día casi no habla.`,
    vigilar: "Que alguien no le quite el ojo",
    dejar: "Dejarlo tranquilo",
    resVigilar: (n: string) => `Desde hoy alguien duerme junto a la tranca. ${n} lo ve y no dice nada.`,
    resDejar: (n: string) => `Nadie le dice nada a ${n}.`,
    tituloParado: "La mano en la tranca",
    parado: (n: string) => `Una noche ${n} pone las manos en la tranca y alguien le habla bajito. ${n} llora, suelta la madera y se va a dormir.`,
    tituloAbrio: "El que abrió la puerta",
    abrio: (n: string, c: string) => `De noche, ${n} saca la tranca de la boca y sale. Al alba la boca está abierta y los ${c} lo saben.`,
    tituloSeFueron: "Ya no hay tranca que abrir",
    seFueron: (n: string) => `Los sitiadores se fueron antes. ${n} deja de rondar la boca y vuelve, poco a poco, a la mesa de todos.`,
    cronicaParado: (n: string) => `${n} casi abre la tranca de la boca de noche.`,
    cronicaAbrio: (n: string, c: string) => `${n} abrió la tranca de noche y se fue con los ${c}.`,
    cronicaSeFueron: (n: string) => `${n} rondó la tranca durante el asedio, pero no la abrió.`,
    vigilado: "Me vigilan como a un enemigo",
  },
  // ------------------------------------------------------------------ la manada y el campamento
  manada: {
    causaPaso: (n: number) => `La manada de bramadores (${n}) cruza el valle por su ruta de cada año.`,
    causaCamp: (c: string) => `Los ${c} acamparon en la ruta del paso.`,
    titulo: "La manada y el campamento",
    texto: (c: string, perdidos: number) =>
      `La tierra tiembla y el polvo sube: la manada pasa por encima del campamento de los ${c}. Corren, gritan, pierden la comida. ${perdidos} no se levantan para pelear.`,
    cronica: (c: string, perdidos: number) => `La manada de bramadores pisó el campamento de los ${c}: ${perdidos} quedaron fuera.`,
  },
  // ------------------------------------------------------------------ el dios en la boca
  dios: {
    causaDios: (d: string, y: number, p: number) => `${d} está despierto desde el ${anio(y)} y su poder llega a ${p}.`,
    causaCamp: (c: string) => `Los ${c} acampan frente a la boca.`,
    titulo: "El dios en la boca",
    texto: (d: string, c: string, se: number) =>
      `De noche, sobre la boca, se ve la señal de ${d}. En el campamento de los ${c} se discute a gritos; al alba faltan ${se}: no quieren pelear contra un dios despierto.`,
    cronica: (d: string, c: string, se: number) => `${se} de los ${c} se fueron de noche al ver la señal de ${d}.`,
  },
} as const;

// ------------------------------------------------------------------ nombres de batalla, epítetos y el capítulo

/**
 * El nombre de una batalla en la lengua de la colonia: el LUGAR (dónde fue) y lo que PASÓ (cuándo, cómo terminó),
 * cada uno con su significado del léxico y su forma en castellano. Se elige por el estado del choque, no al azar.
 */
export const BATALLA = {
  lugar: {
    puerta: { sig: "puerta", es: "la Puerta" },
    boca: { sig: "grieta", es: "la Boca" },
    campo: { sig: "valle", es: "el Campo" },
  },
  pasa: {
    invierno: { sig: "frio", es: "del Frío" },
    parejo: { sig: "eco", es: "del Eco" },
    ganamos: { sig: "valiente", es: "de los Valientes" },
    perdimos: { sig: "ceniza", es: "de la Ceniza" },
    sangre: { sig: "sangre", es: "de la Sangre" },
    hambre: { sig: "hambre", es: "del Hambre" },
    noche: { sig: "sombra", es: "de las Sombras" },
  },
  cronica: (nombre: string, es: string, c: string) => `El choque con los ${c} quedó con su nombre: ${nombre}, ${es}.`,
} as const;

export const EPITETO = {
  heroe: (n: string, ep: string, b: string) => `A ${n} le dicen ${ep} desde ${b}.`,
  animoHeroe: "Me nombran por el choque",
  cobarde: (n: string, ep: string) => `A ${n} le dicen ${ep}.`,
} as const;

export const CAPITULO = {
  /** La guerra contada como un capítulo: la causa, los choques, cómo terminó. ≤ 230 (se arma por partes). */
  texto: (c: string, y0: number, y1: number, razon: string, choques: number, batallas: string, fin: string) =>
    `La guerra con los ${c} (años ${y0} a ${y1}). Empezó ${razon}. ${choques ? `Hubo ${choques} choque${choques === 1 ? "" : "s"}${batallas ? `: ${batallas}` : ""}` : "No hubo choques"}. ${fin}`,
  terminos: (lineas: string) => `Terminó con términos: ${lineas}.`,
  blanca: "Terminó en paz blanca: ninguno quería seguir.",
} as const;
