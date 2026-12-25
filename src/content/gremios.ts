/**
 * Fase 10, tramo 10g (src/core/gremios): números y textos de las eras 4 a 6 en el núcleo: el hierro (horno bajo,
 * esponja, herrería, temple), el horno que no duerme, el monte de turnos, los gremios con sus secretos, la academia,
 * los oficios de "Elaboración" E15 a E21, el muro con almenas, el polvo que truena, el arado, el montón que calienta y
 * el almanaque. Ficha 10g de docs/diseno.md; decisión "Fase 10, tramo 10g" de docs/decisiones.md. Textos propios.
 * Ids y orden se guardan: agregar al final.
 */

export type Ensena = "comun" | "oficio" | "taller" | "secreto";

/** Los saberes del tramo (en SABER_FUTURO hasta que su era entre en ERAS), con cómo se enseñan y su oficio. */
export interface SaberGremioDef {
  id: string;
  ensena: Ensena;
  /** Índice del gremio que lo guarda (GREMIOS), o -1. */
  gremio: number;
  /** El momento de la primera vez ("{n}" = quien lo usa). */
  primera: string;
}

export const SABERES_GREMIOS_DEF: readonly SaberGremioDef[] = [
  { id: "hierro", ensena: "taller", gremio: 0, primera: "{n} rompe el horno: sale la primera esponja de hierro" },
  { id: "forja", ensena: "oficio", gremio: 0, primera: "{n} martilla la esponja: el primer hierro limpio" },
  { id: "agua_que_endurece", ensena: "secreto", gremio: 0, primera: "{n} prueba la hoja templada contra la roca: no se mella" },
  { id: "horno_alto", ensena: "secreto", gremio: 0, primera: "Se enciende el horno que no duerme: no se apagará en años" },
  { id: "monte_rebrote", ensena: "comun", gremio: -1, primera: "{n} corta la primera parcela del monte de turnos" },
  { id: "tonel", ensena: "oficio", gremio: 1, primera: "{n} cierra el primer tonel" },
  { id: "soplado", ensena: "secreto", gremio: 1, primera: "{n} sopla la primera botella" },
  { id: "sello_gremio", ensena: "comun", gremio: -1, primera: "El gremio sella su primera tanda" },
  { id: "gres", ensena: "secreto", gremio: 1, primera: "{n} hace sonar la primera vasija de gres" },
  { id: "remiendo_oro", ensena: "oficio", gremio: 1, primera: "{n} cose con bronce lo que se había roto" },
  { id: "calibre", ensena: "taller", gremio: 0, primera: "{n} hace la primera tanda de cien iguales" },
  { id: "polvo_que_truena", ensena: "oficio", gremio: -1, primera: "{n} enciende la mecha: la roca se abre de un golpe" },
  { id: "arado", ensena: "comun", gremio: -1, primera: "{n} abre el primer surco con la reja de hierro" },
  { id: "almenas", ensena: "comun", gremio: -1, primera: "Se levanta el muro con almenas en la boca" },
  { id: "gremio", ensena: "comun", gremio: -1, primera: "Se reúne la primera mesa del oficio" },
  { id: "monton_calienta", ensena: "comun", gremio: 2, primera: "{n} da vuelta el primer montón que humea" },
  { id: "academia", ensena: "comun", gremio: -1, primera: "Se abre la casa de los que preguntan" },
  { id: "almanaque", ensena: "comun", gremio: -1, primera: "Se cuelga el primer almanaque en la despensa" },
];
export const SABERES_GREMIOS: readonly string[] = SABERES_GREMIOS_DEF.map((s) => s.id);
export const SABER_GREMIO = new Map(SABERES_GREMIOS_DEF.map((s) => [s.id, s]));

/** Los gremios posibles: nombre, oficio que los junta (índice de habilidad por nombre) y sus saberes. */
export interface GremioDef {
  id: string;
  nombre: string;
  /** "los herreros" (para las cartas). */
  los: string;
  skill: "artesania" | "agricultura";
}
export const GREMIOS: readonly GremioDef[] = [
  { id: "yunque", nombre: "El gremio del yunque", los: "los herreros", skill: "artesania" },
  { id: "horno", nombre: "El gremio del horno que canta", los: "los del barro y el vidrio", skill: "artesania" },
  { id: "huerta", nombre: "El gremio de la huerta", los: "los hortelanos", skill: "agricultura" },
];

// ------------------------------------------------------------------ números

/** El horno bajo: mena de hierro y leña por tanda (la leña dormida que pide la ficha va como el doble de leña). */
export const BAJO_MENA = 3;
export const BAJO_LENA = 6;
/** Piedra que se rehace de la boca del horno en cada tanda (se rompe al sacar la esponja). */
export const BAJO_PIEDRA = 1;
export const BAJO_TICKS = 240;
/** Herrería: martillar una esponja (un lingote de hierro), refinar dos de colado en uno, templar dos en uno de acero. */
export const FORJA_TICKS = 160;
export const TEMPLE_TICKS = 360;
/** Lingotes de hierro guardados antes de templar (lo común primero). */
export const TEMPLE_DESDE = 3;
/** Reserva: esponjas y lingotes que la colonia quiere tener (por cada tantos enanos). */
export const HIERRO_CADA = 3;
export const HIERRO_MAX = 12;
/** Leña que se deja siempre para la hoguera (ni el horno bajo ni el alto la tocan). */
export const LENA_RESERVA = 20;

/** El horno que no duerme: leña cada `ALTO_LENA_CADA_H` horas y una colada de hierro colado cada `ALTO_COLADA_H` con mena. */
export const ALTO_LENA_CADA_H = 2;
export const ALTO_COLADA_H = 4;
/** Sin fuelle movido por una red de fuerza, va a la mitad (cada el doble de horas). */
export const ALTO_SIN_FUELLE_X = 2;
/** Piedra para levantar la torre y horas de trabajo. */
export const ALTO_PIEDRA = 30;
export const ALTO_TICKS = 600;
/** Árboles que se marcan por día cuando el horno tiene hambre. */
export const TALA_DIA = 4;
/** El bosque raleado: % de los árboles que había al encender que ya cayeron. */
export const RALEADO_PCT = 30;
/** Radio en el que se busca qué talar alrededor del horno. */
export const TALA_R = 30;

/** Monte de turnos: parcelas (franjas), edades (0 tocón, 1 rebrote, 2 monte joven, 3 listo), tope de casillas. */
export const MONTE_PARCELAS = 4;
export const MONTE_LISTO = 3;
export const MONTE_MAX = 600;
export const MONTE_MIN_ARBOLES = 4;

/** Gremios: portadores para pedir la mesa; enseñar cada tantos días; tope de portadores por saber. */
export const GREMIO_MIN = 3;
export const ENSENA_DIAS = 5;
export const ENSENA_TOPE = 8;
/** Días que el gremio queda en contra de quien habla después de que le abrieron el secreto. */
export const AGRAVIO_DIAS = 60;
/** Academia: adultos con un oficio a este nivel para pedirla; con ella se enseña cada `ENSENA_DIAS / 2`. */
export const ACADEMIA_SABIOS = 3;
export const ACADEMIA_NIVEL = 8;

/** Oficios de la elaboración: reserva por adultos y lo que gasta cada pieza (leña, piedra, hierro cada N). */
export const TONEL_CADA = 4;
export const TONEL_LENA = 3;
export const TONEL_AROS_CADA = 4;
export const TONEL_GUARDA = 20;
export const BOTELLA_CADA = 5;
export const BOTELLA_LENA = 3;
export const GRES_CADA = 4;
export const GRES_LENA = 4;
export const GRES_PIEDRA = 1;
/** % que deja de pudrirse por lo que guardan los toneles (sobre lo que cubren), cada botella y cada pieza de gres. */
export const CONSERVA_TONEL = 20;
export const CONSERVA_BOTELLA = 1;
export const CONSERVA_GRES = 1;
export const CONSERVA_MAX = 30;

/** Muro con almenas: piedra y trabajo. */
export const ALMENAS_PIEDRA = 20;
export const ALMENAS_TICKS = 900;
/** Academia: piedra para su casa (la carta la pide). */
export const ACADEMIA_PIEDRA = 15;

/** Polvo que truena: casillas por carga, leña (carbón) por carga, horas de nube, horas de aviso de derrumbe por nivel. */
export const CARGA_MAX = 12;
export const CARGA_LENA = 2;
export const CARGA_TICKS = 200;
export const NUBE_H = 6;
export const HUMO_NUBE = 10;
export const DERRUMBE_AVISO_H: Readonly<Record<"calmo" | "clasico" | "caotico", number>> = { calmo: 24, clasico: 8, caotico: 3 };
/** Piedra para apuntalar la galería nueva. Casillas que caen si nadie la apuntala (las más anchas, sin nadie debajo). */
export const APUNTALAR_PIEDRA = 4;
export const DERRUMBE_CASILLAS = 2;
/** Una galería abierta de golpe cruje si deja un hueco de este ancho o más (casillas abiertas con 3 o más vecinas abiertas). */
export const CRUJE_DESDE = 1;

/** Huertos: el arado (con animal) hace sembrar y escardar arriba en la mitad; el almanaque pone la mano a este nivel. */
export const ALMANAQUE_NIVEL = 6;
/** Montón que calienta: materia para las camas por montón y por estación; un montón cada tantos enanos. */
export const COMPOST_MATERIA = 12;
export const COMPOST_CADA = 10;

// ------------------------------------------------------------------ textos

export const GREMIOS_TXT = {
  bajo: {
    titulo: "Horno bajo",
    label: (w: boolean) => (w ? "Cargando el horno bajo" : "Va al horno bajo"),
    tanda: (n: string) => `${n} rompe la boca del horno bajo: sale una esponja de hierro, negra y roja.`,
    sinMena: "El horno bajo espera: falta mena de hierro (la piedra roja).",
    sinLena: "El horno bajo espera: falta leña sin tocar la de la hoguera.",
    texto: (esp: number, mena: number, nadie: boolean) =>
      `Esponjas: ${esp}. Mena de hierro a mano: ${mena}.${nadie ? " Nadie sabe ya cargarlo: queda como chimenea rota." : ""}`,
    cronica: (n: string) => `${n} sacó del horno bajo un hierro feo que nadie quería. Después lo quisieron todos.`,
  },
  forja: {
    titulo: "Herrería",
    label: (w: boolean) => (w ? "Martillando en el yunque" : "Va a la herrería"),
    martillo: (n: string) => `${n} martilla la esponja hasta que suelta la escoria: un lingote de hierro.`,
    refina: (n: string) => `${n} refina el hierro colado en el yunque: ya no se quiebra.`,
    temple: (n: string) => `${n} hunde el hierro rojo en el balde: acero de filo duro.`,
    texto: (esp: number, hie: number, ace: number, col: number) => `Esponjas: ${esp}. Hierro: ${hie}. Acero: ${ace}. Hierro colado: ${col}.`,
    sinForja: "La esponja no sirve sin martillar: nadie sabe el golpe que limpia.",
    extra: (nombre: string) => `De ${nombre}: dura más que el bronce y se repara en el yunque.`,
  },
  alto: {
    titulo: "El horno que no duerme",
    label: (w: boolean) => (w ? "Levantando la torre del horno" : "Va a la torre del horno"),
    puesto: "Se levanta la torre del horno. Cuando esté, ustedes deciden encenderla: no se apaga sola.",
    hecho: "La torre del horno está lista. Encenderla es decisión de ustedes.",
    enciende: "El horno que no duerme está encendido. Va a pedir leña día y noche: no se apaga sin que ustedes lo decidan.",
    hambre: "El horno que no duerme tiene hambre: no hay leña sin tocar la de la hoguera. Sigue encendido y se marcan árboles.",
    hambreMonte: "El horno tiene hambre y el monte de turnos no tiene parcela lista: espera la próxima.",
    colada: "Corre el hierro colado por los canales del horno.",
    noApagaSolo: "El horno no se apaga solo: si quieren apagarlo, ustedes lo deciden (y lo arruina).",
    carta: {
      titulo: "¿Apagar el horno?",
      texto: (dias: number) => `Lleva ${dias} días encendido. Si se apaga, el hierro se pega por dentro y la torre queda arruinada: habría que levantar otra.`,
      opciones: ["Dejarlo arder", "Apagarlo (lo arruina)"] as const,
      porque: "El horno que no duerme no se puede parar sin romperlo: así se decidió al encenderlo.",
    },
    apagado: (dias: number) => `Se apagó el horno que no duerme después de ${dias} días. La torre queda arruinada.`,
    cronicaApagado: (dias: number) => `El horno ardió ${dias} días y se apagó por decisión de la colonia. Su torre quedó como ruina.`,
    cronicaEnciende: "Se encendió el horno que no duerme.",
    raleado: (pct: number) => `El horno se come el bosque: ya cayó el ${pct} % de los árboles que había al encenderlo.`,
    cronicaRaleado: (pct: number) => `El horno se comió el ${pct} % del bosque. Sin monte de turnos, no vuelve.`,
    texto: (est: string, dias: number, lena: string, col: number) => `${est}${dias > 0 ? ` hace ${dias} días` : ""}. ${lena} Hierro colado: ${col}.`,
    estados: ["Torre en obra", "Fría, sin encender", "Encendido", "Arruinado: se apagó"] as const,
    conFuelle: "El fuelle de rueda sopla: va a pleno.",
    sinFuelle: "Sin fuelle de rueda soplan a brazo: va a la mitad.",
    noSaben: "Nadie sabe el secreto del horno que no duerme.",
    yaHay: "Ya hay una torre de horno.",
    sinPiedra: (n: number) => `Hace falta ${n} de piedra para la torre.`,
  },
  monte: {
    trazado: (n: number, a: number) => `Monte de turnos trazado: ${n} casillas y ${a} árboles en 4 parcelas. Se corta una por vez y rebrota.`,
    pocos: "Ahí casi no hay árboles: el monte de turnos se traza sobre el bosque.",
    noSaben: "Nadie sabe cómo hacer que el monte rebrote.",
    grande: (n: number) => `El monte de turnos llega a ${n} casillas como mucho.`,
    corta: (k: number) => `Se corta la parcela ${k + 1} del monte de turnos; las otras quedan.`,
    rebrota: (k: number) => `Rebrota la parcela ${k + 1} del monte: ya hay monte joven.`,
    cronica: (n: string) => `${n} cortó la primera parcela del monte de turnos.`,
    edades: ["tocón", "rebrote", "monte joven", "monte listo"] as const,
    quitado: "Se quitó el monte de turnos: el bosque queda libre para talar.",
  },
  gremio: {
    carta: {
      titulo: (los: string) => `${los.charAt(0).toUpperCase()}${los.slice(1)} quieren su mesa`,
      texto: (los: string, n: number, quien: string) => `${quien} habla por ${n} de ${los}: quieren juntarse en gremio, elegir quién enseña y guardar lo suyo.`,
      opciones: ["Que se junten", "Todavía no"] as const,
      porque: (los: string, n: number) => `Hay ${n} de ${los} que saben lo mismo y trabajan juntos.`,
    },
    nace: (nombre: string) => `Nace ${nombre}.`,
    cronica: (nombre: string, nombres: string) => `Nació ${nombre}, con ${nombres}.`,
    secreto: {
      titulo: "El gremio cierra el taller",
      texto: (nombre: string, saber: string, n: number) => `${nombre} guarda «${saber}»: solo lo enseña a los suyos. Hoy lo saben ${n}.`,
      opciones: ["Respetar el gremio", "Abrir el secreto", "Aprendices por ley"] as const,
      porque: (saber: string) => `«${saber}» se enseña solo dentro del gremio; si mueren los que lo saben, se pierde.`,
    },
    abierto: (saber: string, nombre: string) => `Se abrió el secreto de «${saber}»: ${nombre} queda resentido con quien habla.`,
    respetado: (saber: string) => `«${saber}» queda en el gremio.`,
    ley: (saber: string) => `Por ley, el gremio toma un aprendiz de afuera cada estación para «${saber}».`,
    aprendio: (n: string, saber: string, de: string) => `${n} aprendió «${saber}» de ${de}.`,
    perdido: (saber: string, n: string) => `Murió ${n}, el último que sabía «${saber}»: lo hecho queda, pero nadie lo rehace.`,
    cronicaPerdido: (saber: string, n: string) => `El secreto de «${saber}» murió con ${n}.`,
    bandoPorque: (nombre: string, abierto: boolean) => (abierto ? `${nombre}: les abrieron el secreto sin su permiso.` : `${nombre}: los del mismo oficio, que guardan lo suyo.`),
  },
  academia: {
    carta: {
      titulo: "La casa de los que preguntan",
      texto: (n: number) => `${n} de los que más saben quieren una casa para enseñar a cualquiera y discutir. Pide ${ACADEMIA_PIEDRA} de piedra.`,
      opciones: ["Abrir la academia", "Todavía no"] as const,
      porque: "Saben de la academia y hay quien enseñe.",
    },
    abre: "Se abre la academia: el saber pasa más rápido y sin pedir permiso al gremio.",
    cronica: "Se abrió la academia, la casa de los que preguntan.",
  },
  oficios: {
    tonel: (n: string, k: number) => `${n} cierra un tonel (${k} en la despensa).`,
    sinAros: "El tonelero espera: no hay hierro para los aros.",
    botella: (n: string, k: number) => `${n} sopla una botella (${k} guardadas).`,
    gres: (n: string, k: number) => `${n} saca del horno una vasija de gres que suena (${k}).`,
    gresSinFuelle: "El gres pide el calor de un fuelle de rueda: sin red de fuerza, no sirve todavía.",
    sello: (nombre: string, n: number) => `${nombre} sella lo que sale de su taller (${n} tandas selladas).`,
    remiendo: "Las piezas con nombre que se rompan se pueden remendar con bronce: vuelven con su historia.",
    calibre: "Con calibre y plantilla, lo común sale parejo.",
    conserva: (pct: number) => `Toneles, botellas y gres guardan: lo crudo se pudre ${pct} % menos.`,
  },
  almenas: {
    carta: {
      titulo: "Dientes para el muro de la boca",
      texto: (quien: string) => `${quien} propone levantar un muro con almenas y torre en la boca más usada: los honderos tiran desde arriba. Pide ${ALMENAS_PIEDRA} de piedra.`,
      opciones: ["Levantarlo", "No"] as const,
      porque: "Saben hacer almenas y la boca más usada no tiene muro.",
    },
    label: (w: boolean) => (w ? "Levantando el muro con almenas" : "Va al muro de la boca"),
    hecho: (n: string) => `${n} pone la última almena: la boca tiene muro y torre.`,
    sinPiedra: "No alcanza la piedra para el muro con almenas.",
  },
  carga: {
    label: (w: boolean) => (w ? "Cargando el agujero con polvo" : "Va a poner la carga"),
    puesta: (n: number) => `Carga marcada en ${n} casillas de roca. Al estallar, la roca alrededor puede quedar floja: se avisa.`,
    noSaben: "Nadie sabe hacer el polvo que truena.",
    noRoca: "La carga se pone en roca: ahí no hay qué abrir.",
    grande: (n: number) => `Una carga abre ${n} casillas como mucho.`,
    sinLena: "Falta leña para el polvo (carbón con salitre y azufre).",
    truena: (n: string, k: number) => `¡Truena! ${n} encendió la mecha: se abren ${k} casillas de golpe y una nube llena la galería.`,
    cronica: (n: string, k: number) => `${n} abrió ${k} casillas de roca con polvo que truena.`,
    aviso: {
      titulo: "La roca cruje tras la carga",
      texto: (h: number) => `La galería nueva quedó ancha y la roca de arriba cruje. Si nadie la apuntala, en unas ${h} horas se viene abajo una parte.`,
      opciones: ["Apuntalar (piedra)", "Dejar que caiga, sin nadie debajo"] as const,
      porque: "El polvo abrió un hueco ancho sin postes: la roca de arriba quedó floja.",
    },
    apuntalada: "Se apuntaló la galería nueva: ya no cruje.",
    cae: (k: number) => `Se vino abajo parte de la galería nueva: ${k} casillas se llenaron de piedra. Nadie estaba debajo.`,
    sinPiedra: "No hay piedra para apuntalar.",
  },
  huerto: {
    arado: "Con la reja y el animal, se siembra y escarda arriba en la mitad del tiempo.",
    aradoSinAnimal: "El arado espera un animal de carga o de arado que tire.",
    compost: (n: number) => `Los montones que calientan dan ${n} de tierra nueva para las camas.`,
    almanaque: "El almanaque pone a todos a sembrar como un granjero de oficio.",
  },
  pruebas: {
    hierro: (n: number) => (n > 0 ? `${n} ${n === 1 ? "esponja" : "esponjas"} de hierro` : "Todavía no salió hierro del horno bajo"),
    estano: "La ruta del estaño se cortó: el hierro es la salida",
    gremio: (n: string) => `Formado ${n}`,
    sinGremio: "Ningún gremio formado todavía",
    academia: "La academia está abierta",
    sinAcademia: "No hay academia",
    bosque: (pct: number) => `El bosque empieza a faltar (${pct} % cortado)`,
    bosqueOido: "El bosque ya se raleó",
    sinBosque: "El bosque todavía alcanza",
  },
  ordenes: {
    nada: "No hay nada del tramo que hacer ahí.",
  },
} as const;
