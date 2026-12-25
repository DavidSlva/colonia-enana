/**
 * Tradición oral y espíritus de la roca (era 1): datos y gramáticas. Texto propio.
 *
 * El motor está en src/core/lore. Aquí solo hay datos:
 *  - ESFERAS: los dominios de los espíritus. Cada colonia reparte TODAS las esferas entre sus
 *    espíritus (así cualquier señal tiene un dueño).
 *  - Gramáticas de reemplazo para nombres, epítetos, formas y mitos de los espíritus.
 *  - SENALES: qué evento se lee como señal de qué esfera (sin magia: es lo que creen los enanos).
 *  - Frases con que los relatos se deforman al pasar de boca en boca.
 * Decisión y razones: docs/decisiones.md, "Fase 3: tradición oral y espíritus de la roca".
 */
import type { Esfera, Tono } from "./types";

export interface EsferaDef {
  id: Esfera;
  /** Con artículo, para frases: "la piedra". */
  label: string;
  /** Comienzos de epíteto (se completan con `epitetoFin`). */
  epiteto: readonly string[];
  epitetoFin: readonly string[];
  /** Cómo lo imaginan. */
  forma: readonly string[];
  /** Qué hizo en el principio (pasado, sin sujeto). */
  origen: readonly string[];
  /** La costumbre que dejó (presente, frase completa en minúscula). */
  costumbre: readonly string[];
}

export const ESFERAS_DEF: readonly EsferaDef[] = [
  {
    id: "piedra",
    label: "la piedra",
    epiteto: ["la Madre", "el Viejo", "la Guardiana", "el Mudo"],
    epitetoFin: ["de las Vetas", "de la Roca Dormida", "del Techo", "de las Lascas"],
    forma: ["un topo ciego grande como una colina", "una anciana con ojos de mica", "una voz que suena dentro de la pared"],
    origen: ["mordió la montaña para abrir la primera cueva", "guardó en la roca los huesos de los animales viejos", "enseñó a partir la piedra por su veta"],
    costumbre: ["nadie golpea una pared nueva sin pedir permiso", "se deja una lasca en cada esquina", "la primera piedra de cada sala no se usa"],
  },
  {
    id: "fuego",
    label: "el fuego",
    epiteto: ["la Brasa", "el Atizador", "la Abuela", "el Que No Duerme"],
    epitetoFin: ["del Hogar", "de la Ceniza", "de las Noches Largas", "de la Primera Chispa"],
    forma: ["una brasa que camina sobre patas de grillo", "una vieja que fuma en la oscuridad", "un zorro de humo"],
    origen: ["robó una chispa al rayo y la escondió en una piedra", "calentó a los primeros durante el invierno más largo", "le enseñó a la ceniza a guardar el calor"],
    costumbre: ["el fuego del clan nunca se deja apagar", "la primera ración de la olla va a las brasas", "no se escupe en el fuego"],
  },
  {
    id: "muerte",
    label: "la muerte",
    epiteto: ["la Callada", "el Barquero", "la Que Espera", "el Último"],
    epitetoFin: ["de los Pasillos", "de la Tumba Honda", "del Polvo", "de las Manos Frías"],
    forma: ["una figura de polvo que no deja huellas", "un murciélago blanco", "una mano que sale de la roca"],
    origen: ["llevó al primer muerto a un lugar donde no hay hambre", "contó a todos los enanos y se quedó con la cuenta", "cerró los ojos del primer anciano"],
    costumbre: ["a los muertos se los nombra tres veces", "nadie duerme con los pies hacia la tumba", "se guarda silencio al pasar por las tumbas"],
  },
  {
    id: "profundidad",
    label: "lo hondo",
    epiteto: ["el Hondo", "la Raíz", "el Que Llama", "la Garganta"],
    epitetoFin: ["de Abajo", "del Fondo", "de las Simas", "de la Roca Caliente"],
    forma: ["un gusano pálido que nada en la piedra", "un eco que contesta con otra voz", "un pozo con ojos"],
    origen: ["cavó hacia abajo hasta oír latir la montaña", "escondió lo mejor de la roca donde nadie llega", "llamó a los enanos desde abajo y ellos bajaron"],
    costumbre: ["se baja callado a los niveles nuevos", "nadie cava solo en lo hondo", "se marca con ceniza lo que nadie entiende"],
  },
  {
    id: "agua",
    label: "el agua",
    epiteto: ["la Fría", "el Que Gotea", "la Lavandera", "el Ahogador"],
    epitetoFin: ["de los Pozos", "de las Grietas", "del Río Negro", "de la Lluvia"],
    forma: ["un pez blanco que nada en la roca", "una mujer hecha de gotas", "un sapo viejo que nunca parpadea"],
    origen: ["lloró sobre la montaña hasta llenarla de grietas", "escondió un río debajo de cada nivel", "lavó la sangre de la primera pelea"],
    costumbre: ["se derrama un poco de agua antes de beber", "nadie cava hacia el sonido del agua sin avisar", "se agradece cada gotera"],
  },
  {
    id: "hongos",
    label: "los hongos",
    epiteto: ["la Sembradora", "el Musgoso", "la Paciente", "el Pálido"],
    epitetoFin: ["de los Huertos", "del Moho", "de la Humedad", "de las Sombras Tibias"],
    forma: ["una anciana con la espalda cubierta de musgo", "un hongo que habla de noche", "un tejón que huele a tierra mojada"],
    origen: ["escupió esporas en la oscuridad para que nadie pasara hambre", "durmió cien años y de su barba nacieron los huertos", "dio de comer a los primeros cuando no había nada"],
    costumbre: ["el primer hongo de cada huerto no se come", "se habla en voz baja en los huertos", "se devuelven los restos a la tierra"],
  },
  {
    id: "oscuridad",
    label: "la oscuridad",
    epiteto: ["la Sombra", "el Ciego", "la Velada", "el Que Mira"],
    epitetoFin: ["sin Luz", "de los Rincones", "de las Grietas", "de la Noche de Piedra"],
    forma: ["un gato sin ojos", "una capa negra sin nadie adentro", "un hueco que respira"],
    origen: ["se tragó la luz para que los enanos aprendieran a ver con las manos", "escondió los caminos y luego los devolvió", "cuidó a los primeros mientras dormían"],
    costumbre: ["se apaga la antorcha un momento antes de dormir", "nadie silba en la oscuridad", "se toca la pared al doblar cada esquina"],
  },
  {
    id: "cielo",
    label: "el cielo",
    epiteto: ["el Alto", "la Ventosa", "el Tronador", "la Lejana"],
    epitetoFin: ["de las Nubes", "de la Escarcha", "del Rayo", "de Arriba"],
    forma: ["un ave tan grande que tapa el sol", "un viento con dientes", "un ojo blanco detrás de las nubes"],
    origen: ["echó a los enanos de arriba por mirar demasiado", "mandó la escarcha para probar a los primeros", "partió una nube con un trueno y nació la lluvia"],
    costumbre: ["no se señala el rayo con el dedo", "se saluda al cielo al salir de la montaña", "nadie duerme arriba sin techo"],
  },
  {
    id: "montana",
    label: "la montaña",
    epiteto: ["el Gigante", "la Dormida", "el Que Tiembla", "la Espalda"],
    epitetoFin: ["del Mundo", "de Piedra", "de las Raíces", "de los Primeros Días"],
    forma: ["un gigante que duerme boca abajo", "una tortuga del tamaño del mundo", "un oso que se acomoda en sueños"],
    origen: ["se echó a dormir y su espalda se volvió montaña", "dejó que los enanos vivieran en su panza", "tembló de risa la primera vez que vio un enano"],
    costumbre: ["no se cava de noche para no despertarlo", "se le pide perdón después de cada temblor", "nadie salta en las galerías"],
  },
  {
    id: "sueno",
    label: "los sueños",
    epiteto: ["la Soñadora", "el Susurro", "la Tejedora", "el Que Visita"],
    epitetoFin: ["de las Almohadas", "de la Noche", "de los Recuerdos", "de los Ojos Cerrados"],
    forma: ["una polilla del tamaño de una mano", "un enano sin cara", "una voz que habla con la boca de los que duermen"],
    origen: ["cosió los recuerdos de los muertos en los sueños de los vivos", "les contó a los primeros dónde cavar", "robó una noche entera y la escondió en una piedra"],
    costumbre: ["los sueños se cuentan antes del desayuno", "se deja una piedra junto a la cabeza al dormir", "nadie despierta a quien habla dormido"],
  },
  // MD7: las esferas de las eras (no se reparten al nacer; cada una nace con su era: src/core/dioses/eras.ts).
  {
    id: "fragua",
    label: "la fragua",
    epiteto: ["el Herrero", "la Fundidora", "el Fuelle", "la Que Cuela"],
    epitetoFin: ["del Yunque", "de la Colada", "del Metal Rojo", "de la Escoria"],
    forma: ["un toro de bronce con los ojos encendidos", "un herrero de una sola mano", "una lengua de metal que corre"],
    origen: ["sacó el primer cobre de la piedra verde", "le enseñó al fuego a comerse la roca", "martilló la primera hoja hasta que cantó"],
    costumbre: ["el primer lingote no se cambia", "se le habla al horno antes de cerrarlo", "nadie escupe en el molde"],
  },
  {
    id: "juramento",
    label: "el juramento",
    epiteto: ["el Testigo", "la Atadora", "el Que Oye", "la Mano Alzada"],
    epitetoFin: ["de las Promesas", "del Pacto", "de la Palabra Dada", "de los Tratos"],
    forma: ["un ojo de piedra que nunca se cierra", "dos manos que se aprietan", "un cuervo que repite lo que oye"],
    origen: ["oyó la primera promesa y la guardó en una piedra", "ató a dos clanes con una cuerda que nadie ve", "castigó al primero que mintió"],
    costumbre: ["lo prometido se dice tres veces", "se jura con la mano sobre la piedra", "nadie promete con la boca llena"],
  },
  {
    id: "oficio",
    label: "el oficio",
    epiteto: ["el Maestro", "la Hilandera", "el Santo", "la Buena Mano"],
    epitetoFin: ["del Taller", "de las Herramientas", "del Gremio", "de las Obras"],
    forma: ["un martillo que trabaja solo", "una araña que teje hilos de oro", "un tejón con delantal de cuero"],
    origen: ["enseñó a los primeros a hacer las cosas bien y despacio", "guardó el secreto de cada oficio en una caja de piedra", "trabajó cien años en una sola pieza"],
    costumbre: ["el aprendiz besa la herramienta del maestro", "la primera pieza de cada uno se guarda", "nadie trabaja el día del santo"],
  },
  {
    id: "letra",
    label: "la letra",
    epiteto: ["el Escriba", "la Lectora", "el Que Borra", "la Tinta"],
    epitetoFin: ["de los Libros", "de las Hojas", "de las Runas", "de la Palabra Escrita"],
    forma: ["un pájaro hecho de hojas", "una mano manchada de tinta", "un búho que lee en la oscuridad"],
    origen: ["talló la primera runa para que los muertos no se olvidaran", "escondió todo lo sabido en un libro sin fin", "le enseñó a la piedra a hablar callada"],
    costumbre: ["no se pisa una hoja escrita", "lo escrito no se quema", "se lee en voz alta el primer día del año"],
  },
];

export const ESFERA_LABEL: Readonly<Record<Esfera, string>> = Object.fromEntries(ESFERAS_DEF.map((e) => [e.id, e.label])) as Record<Esfera, string>;

/** Sílabas para los nombres de los espíritus (2 o 3 sílabas). */
export const SILABAS = {
  inicio: ["b", "d", "g", "k", "m", "n", "r", "s", "t", "v", "z", "br", "dr", "gr", "kr", "tr", "", ""],
  vocal: ["a", "e", "i", "o", "u", "a", "o", "u", "au", "ei"],
  final: ["", "", "", "n", "r", "m", "k", "l", "s", "rn", "rd", "g"],
} as const;

export const TEMPERAMENTOS = [
  { id: "generoso", label: "Generoso", desc: "Agradece las ofrendas más de lo que se enoja." },
  { id: "celoso", label: "Celoso", desc: "Se ofende fácil y tarda en olvidar." },
  { id: "caprichoso", label: "Caprichoso", desc: "Nadie sabe qué le agrada." },
] as const;

/** Cuántos espíritus tiene una colonia de la era 1. */
export const NUM_ESPIRITUS = 3;

/**
 * Eventos que los enanos leen como señales de una esfera. Las buenas suben el favor del espíritu
 * (lo que creen de él) y las malas lo bajan. No hay magia: el favor solo cambia creencias y ánimo.
 */
export const SENALES: Readonly<Record<string, Esfera>> = {
  natural_setas_tras_lluvia: "hongos",
  natural_helada: "cielo",
  natural_otono_generoso: "hongos",
  natural_temblor: "montana",
  natural_rayo_seco: "cielo",
  natural_bandada: "cielo",
  subsuelo_derrumbe: "piedra",
  subsuelo_filtracion: "agua",
  subsuelo_crecida: "agua",
  subsuelo_veta_brillante: "piedra",
  subsuelo_aire_viciado: "profundidad",
  subsuelo_eco_hueco: "oscuridad",
  subsuelo_caverna_hallada: "profundidad",
  subsuelo_huesos_de_piedra: "muerte",
  subsuelo_geoda: "piedra",
  subsuelo_rio_oscuro: "agua",
  subsuelo_hongos_de_luz: "hongos",
  personal_pesadilla: "sueno",
  social_primer_entierro: "muerte",
  espiritu_rito_difuntos: "muerte",
  espiritu_sueno_revelado: "sueno",
};

/** Esfera que cada oficio siente más cerca (para elegir el espíritu al que reza cada enano). */
export const ESFERA_DE_OFICIO: Readonly<Record<string, Esfera>> = {
  mineria: "piedra",
  agricultura: "hongos",
  construccion: "montana",
  cocina: "fuego",
  artesania: "fuego",
  combate: "muerte",
  social: "sueno",
  medicina: "agua",
  pesca: "agua",
};

export const TONOS: readonly Tono[] = ["orgullo", "miedo", "pena", "asombro"];

/** Etapas de un relato según su fidelidad (0..100). */
export const ETAPAS = [
  { min: 75, label: "Fiel" },
  { min: 50, label: "Exagerado" },
  { min: 25, label: "Confuso" },
  { min: 0, label: "Mito" },
] as const;

/** Frase que se agrega cuando el relato se exagera. */
export const EXAGERACION: Readonly<Record<Tono, readonly string[]>> = {
  orgullo: ["Dicen que nadie lo había logrado antes.", "Cada vez que lo cuentan, la hazaña crece.", "Los viejos juran que lo vieron con sus ojos."],
  miedo: ["Dicen que la roca gritó antes.", "Cada vez que lo cuentan, fue peor.", "Lo cuentan para que los jóvenes no se confíen."],
  pena: ["Dicen que esa noche el fuego se apagó solo.", "Lo cuentan en voz baja.", "Nadie lo cuenta sin mirar al suelo."],
  asombro: ["Dicen que brillaba como brasa viva.", "Cada quien lo cuenta más grande.", "Algunos dicen que no fue la única vez."],
};

/** Con qué se reemplazan los nombres cuando el relato se confunde. */
export const ANONIMOS = ["alguien de los primeros", "un ancestro del clan", "alguien de la vieja familia"] as const;

/** Atribución al espíritu en la etapa confusa. */
export const ATRIBUCION = ["Dicen que fue cosa de {e}.", "Los devotos dicen que {e} lo quiso así.", "Algunos culpan a {e}."] as const;

/** Etapa de mito: el hecho ya es obra del espíritu. */
export const MITO: Readonly<Record<Tono, readonly string[]>> = {
  orgullo: ["{e} guió la mano de un ancestro y la colonia nunca lo olvidó", "{e} premió a los primeros por no rendirse"],
  miedo: ["{e} se enojó con los primeros y la montaña lo hizo saber", "{e} castigó a quien cavó sin pedir permiso"],
  pena: ["{e} se llevó a alguien de los primeros a lo hondo, y todavía lo cuida", "{e} lloró por los primeros muertos"],
  asombro: ["{e} les mostró a los primeros algo que nadie volvió a ver", "{e} abrió la roca para que los primeros miraran"],
};

/** Pensamiento al oír un relato por primera vez (etiqueta de 40 caracteres o menos). */
export const PENSAMIENTO_RELATO: Readonly<Record<Tono, { label: string; v: number }>> = {
  orgullo: { label: "Oyó una hazaña del clan", v: 3 },
  miedo: { label: "Oyó un relato que da miedo", v: -2 },
  pena: { label: "Oyó un relato triste del clan", v: -1 },
  asombro: { label: "Oyó un relato asombroso", v: 2 },
};

/** Valor (id de VALUES en people/data.ts) que enseña un relato muy contado, por tono. */
export const VALOR_DE_TONO: Readonly<Record<Tono, string>> = {
  orgullo: "trabajo",
  miedo: "tradicion",
  pena: "familia",
  asombro: "saber",
};

/** Ajustes por familia del hecho original (si no está, vale el del tono). Los mitos enseñan fe. */
export const VALOR_DE_FAMILIA: Readonly<Record<string, Partial<Record<Tono, string>>>> = {
  arrebato: { orgullo: "artesania", pena: "artesania" },
  natural: { orgullo: "naturaleza", asombro: "naturaleza" },
  social: { orgullo: "familia" },
  /** Fase 8d: el relato de los antepasados enseña la tradición. */
  antepasados: { orgullo: "tradicion", pena: "tradicion" },
};
