/**
 * Sucesos raros (fase 6d, primer tramo; diseño en docs/diseno.md, "Sucesos raros y una historia que no se repite", y
 * decisión del 18 de diciembre de 2026). El motor (src/core/events/rarezas/) no escoge una plantilla: ARMA el suceso con
 * piezas que ya existen en la partida (causa × lugar × persona × objeto × desenlace).
 *
 * Reglas del formato:
 *  - Cada detonante dice su causa como CLÁUSULAS: una condición sobre el estado (`si`) y su frase (`t`). La carta las
 *    junta en el "¿Por qué?" y las pruebas las vuelven a evaluar contra el estado: ninguna puede mentir. `{v}` es lo
 *    que el motor midió para esa condición (casillas cavadas, lluvia, días…).
 *  - `tasa`: veces por siglo en un lugar así, con la exposición en su base (100 %). La exposición (`exp`) la multiplica
 *    entre ×0,25 y ×4: sin la condición no puede pasar; con más exposición, pasa más.
 *  - Lo que hace daño (`danio`) llega siempre después de una SEÑAL de al menos un día, que se ve en el mapa y en una
 *    carta con su decisión (cimiento 16). La primera opción de la señal es la prudente (la que se elige sola).
 *  - Firma = detonante × desenlace. Una firma no se repite en la partida salvo los peligros físicos (`peligro`), que
 *    citan al anterior. Entre desenlaces posibles sale uno al azar, y el que cumple más condiciones pesa más.
 *  - Los ids se guardan en las partidas y en la crónica: no se renombran.
 *  - Textos y nombres propios (cimiento 3). Límites: título 32, texto 230, cláusula 120, opción 40, crónica 100.
 */
import type { Condicion, Efecto, FiltroActor, Gravedad, Op, Rol, Tono, Esfera, Actor } from "./types";
import { RAREZAS_TRAMO2 } from "./rarezas2";
import { RAREZAS_CRIATURAS } from "./rarezas-criaturas";
import type { DificultadId } from "./dificultad";

export type Grado = "poco_comun" | "raro" | "rarisimo" | "prodigio";
export type Familia = "natural" | "subsuelo" | "animal" | "salud" | "social" | "hallazgo" | "prodigio";
export type GeologiaId = "sedimentaria" | "ignea" | "metamorfica" | "caliza";
/** Materiales que se cuentan al cavar (sim.mined). */
export type MineralId = "hulla" | "hierro" | "ambar" | "cobre" | "caliza";

/** Condición sobre el estado real. `c` reutiliza las condiciones de las cartas de siempre. */
export type Req =
  | { c: Condicion }
  /** Casillas cavadas en ese material desde el inicio (sim.mined). */
  | { minado: MineralId; min: number }
  | { geologia: GeologiaId[] }
  | { lluvia: Op; v: number }
  | { temperatura: Op; v: number }
  /** Hay río o lago en la superficie. */
  | { aguaSuperficie: true }
  /** El lugar tiene cavernas y la colonia ya bajó a su nivel. */
  | { cavernaAlcanzada: true }
  /** Combustible acopiado (leña) de al menos tanto. */
  | { combustible: number }
  /** Hay (o no hay) una hoguera encendida. */
  | { hoguera: boolean }
  /** No queda nada cocido: lo que se come, se come crudo. */
  | { sinCocido: true }
  /** Hoy hiela y empezó a helar hace `dias` días o menos (después de una estación sin helada). */
  | { inicioHelada: number }
  /** Raciones guardadas por colono, al menos. */
  | { comidaPorColono: number }
  /** Un animal manso de la superficie anda vivo por el mapa. */
  | { animalManso: true }
  /** La colonia sabe (o no) un descubrimiento (id de src/content/saber.ts). */
  | { saber: string; tiene: boolean }
  /** Hay un gancho vivo de esa clase con al menos `dias` días. */
  | { gancho: string; dias: number }
  /** El actor de ese rol existe y cumple el filtro (solo en desenlaces). */
  | { actor: Rol; filtro: FiltroActor }
  /** Respuesta a la señal (solo en desenlaces de detonantes con señal). */
  | { respuesta: "prudente" | "nada" };

export interface Clausula {
  si: Req;
  /** Frase del "¿Por qué?" (≤ 120). `{v}` = lo medido; admite las variables de rol del detonante. */
  t: string;
}

/** Dónde pasa: el motor busca una casilla que calce (si no hay, el suceso no sale). */
export type LugarTipo =
  | "veta_hulla"
  | "veta_hierro"
  | "veta_ambar"
  | "galeria" // casilla cavada bajo tierra
  | "galeria_alta" // casilla cavada en los niveles 1 y 2
  | "caverna" // casilla abierta en el nivel de cavernas
  | "hoguera"
  | "sala" // la sala grande bajo tierra
  | "huerto_hueco" // huerto con una galería abierta debajo
  | "boca" // la entrada de la colonia en la superficie
  | "gancho"; // el lugar del gancho que exige el detonante

export interface ActorRaro extends Actor {
  /** Frase del "¿Por qué?" sobre esta persona (≤ 120). */
  t: string;
  /** Como en Valve: entre los candidatos gana quien cumple más de estos filtros. */
  preferir?: FiltroActor[];
  /** Si no hay nadie, el rol queda vacío y el suceso sale igual. */
  opcional?: boolean;
}

/** Efectos propios del motor de sucesos raros (además de los de las cartas). */
export type EfectoRaro =
  | Efecto
  /** Quita las marcas de cavar a 3 casillas del lugar o menos (dejar de cavar ahí). */
  | { tipo: "rz_desmarcar" }
  /** El huerto del lugar cae a la galería de abajo (queda suelo abierto). */
  | { tipo: "rz_hundir" }
  /** El animal manso del suceso se va; con `comer`, se carnea (su carne va al almacén). */
  | { tipo: "rz_animal"; comer: boolean }
  /** Deja un gancho (quién, dónde, cuándo) que otros detonantes pueden despertar. */
  | { tipo: "rz_gancho"; k: string }
  | { tipo: "rz_soltarGancho"; k: string }
  /** La persona gana un epíteto en la lengua de la colonia. */
  | { tipo: "rz_epiteto"; a: Rol }
  /** Los creyentes lo leen como señal del espíritu de esa esfera. */
  | { tipo: "rz_senal"; esfera: Esfera; g: Gravedad }
  /** Hiere a quien esté a 2 casillas del lugar o menos (fuera de los actores). */
  | { tipo: "rz_heridaLugar"; gravedad: "leve" | "grave" }
  /** Lleva a la persona al lugar (se perdió ahí) y la deja sin trabajar esos días. */
  | { tipo: "rz_llevar"; a: Rol; dias: number; motivo: string }
  /** 8e (C5): se junta materia de criatura (id de MATERIALES_CRIATURA): la seda de un velo, la cera de un muro. */
  | { tipo: "rz_materia"; mat: string; n: number };

export interface OpcionRara {
  texto: string;
  requiere?: Condicion[];
  efectos: EfectoRaro[];
  /** Línea en presente para el registro y en pasado para la crónica. */
  resultado: string;
  cronica: string;
}

export interface Senal {
  /** Días de señal antes del desenlace (mín., máx.; al menos 1). */
  dias: [number, number];
  titulo: string;
  texto: string;
  /** Lo que se ve en el mapa durante la señal. */
  marca: MarcaRara;
  /** Lo que pasa al empezar la señal (sin daño: alguien se pierde, deja de trabajar…). */
  alEmpezar?: EfectoRaro[];
  /** La primera es la prudente (la que se elige sola si nadie responde). La última, "no hacer nada". */
  opciones: [OpcionRara, OpcionRara];
}

/** Marcas que se dibujan en el mapa (el número se guarda y viaja a la pantalla: agregar al final). */
export const enum MarcaRara {
  Gas = 1,
  Perdido = 2,
  Grietas = 3,
  Moho = 4,
  Carne = 5,
}

export interface Desenlace {
  id: string;
  /** Condiciones extra (cada una suma peso al elegir el desenlace); cada una es una cláusula más del "¿Por qué?". */
  requiere?: Clausula[];
  gravedad: Gravedad;
  /** Hace daño (herida, enfermedad, pérdida): exige señal antes. */
  danio?: boolean;
  titulo: string;
  texto: string;
  efectos?: EfectoRaro[];
  /** Una decisión en el desenlace (como las cartas de siempre). */
  opciones?: OpcionRara[];
  cronica: string;
  importancia: 2 | 3;
  /** Tono del relato que deja en la tradición oral. */
  tono: Tono;
  /** El mito en que se vuelve con las generaciones (se lee "En los tiempos de antes, …"). */
  mito: string;
}

export interface Detonante {
  id: string;
  /** Nombre para la lista de rarezas y los relatos (≤ 32). */
  nombre: string;
  familia: Familia;
  grado: Grado;
  eras: number[];
  /** Veces por siglo en un lugar así con la exposición en su base. */
  tasa: number;
  exp?: { m: Medida; base: number };
  /** Peligro físico con exposición real: no lo frena el presupuesto de rareza (sí la señal). */
  peligro?: boolean;
  causas: Clausula[];
  lugar: LugarTipo;
  /** Frase del lugar para el "¿Por qué?" ({nivel}, {animal}). */
  lugarTexto: string;
  /** Gancho que exige (`lugar: "gancho"` usa su casilla). */
  gancho?: string;
  actores: ActorRaro[];
  senal?: Senal;
  desenlaces: Desenlace[];
  /** Rarísimos y prodigios: el año toma nombre en la lengua (dos significados del léxico) y su forma en castellano. */
  anio?: { sig: [string, string]; es: string };
}

/** Medidas de exposición (las mide el motor con contadores que ya existen). */
export type Medida = "hulla" | "hierro" | "ambar" | "excavadas" | "combustible" | "comida_colono" | "sala" | "poblacion";

/** Grados: costo en el presupuesto de rareza (en días: se llena un punto, 60, por año; tope 120) y palabra. */
export const GRADOS: Readonly<Record<Grado, { costo: number; nombre: string }>> = {
  poco_comun: { costo: 30, nombre: "Poco común" },
  raro: { costo: 60, nombre: "Raro" },
  rarisimo: { costo: 120, nombre: "Rarísimo" },
  prodigio: { costo: 120, nombre: "Prodigio" },
};

export const PRESUPUESTO = {
  /**
   * Ritmo de todo el catálogo (%), sobre la `tasa` de cada detonante. DREV-01 (19-12-2026): 150 con el tramo 1 (16
   * detonantes), para llegar a cerca de 2 sucesos por década. 4 con el segundo lote (31 detonantes, 19-12-2026): con
   * 150 (y aun con 80) casi todo detonante posible salía en los 30 años de la prueba (3,2–3,5 por década, sobre la
   * banda de 0,5 a 2) y salía temprano, con las mismas piezas en todas las semillas. Con 4, cada detonante posible
   * sale en una parte de las partidas y en cualquier momento: cada partida ve un subconjunto distinto del catálogo.
   * El carácter del lugar (×0,01 a ×12) y la exposición (×0,25 a ×4) siguen mandando sobre cuáles.
   */
  ritmo: 4,
  /** Días de cupo que se ganan por día y tope (un punto = 60). */
  porDia: 1,
  tope: 120,
  /** Días mínimos entre dos sucesos raros cualesquiera. */
  entreSucesos: 12,
  /**
   * Días mínimos desde el último suceso raro (cualquiera, peligro incluido) hasta el siguiente CURIOSO (lo que no es
   * peligro físico). FX3 (24-12-2026): el cupo de un punto por año casi no frenaba (salen unos 2 por década, uno cada
   * 5 años), y con 12 días entre sucesos las semillas con mucha exposición juntaban racimos y empujaban el promedio al
   * borde de la banda (2,05 por década en 100 semillas). Como el respiro de los narradores de RimWorld entre sucesos:
   * después de algo raro, la colonia vive un tiempo lo de siempre. Los peligros no esperan esto (frenarlos sería
   * mentir sobre la causa); siguen con `entreSucesos` y la separación de golpes del director. 180 días = 3 años.
   */
  diasEntreCuriosos: 180,
  /** Años en que el mismo detonante no vuelve (salvo los peligros físicos): una generación. La novedad manda. */
  aniosPorDetonante: 30,
  /**
   * Años en que el mismo PELIGRO físico no vuelve (DREV-01, 19-12-2026): sin esto, una veta de hulla abierta daba gas
   * cada pocas semanas (44 sucesos raros en 30 años en una semilla del desierto, todos el mismo). El peligro sigue sin
   * gastar cupo y vuelve si la causa sigue; cuando vuelve, cita al anterior.
   */
  aniosPorPeligro: 3,
  /** Años en que nadie protagoniza otro suceso raro (salvo por cadena). */
  aniosPorPersona: 10,
  /** Un prodigio como mucho por década. */
  aniosEntreProdigios: 10,
  /** Ganchos vivos como mucho; el peso baja este % por año (los más débiles se olvidan). */
  maxGanchos: 64,
  ganchoPorAnio: 5,
  /** Por debajo de esta probabilidad por año (%), la carta lleva sello de suerte. */
  suertePctAnio: 5,
} as const;

/**
 * Un juego desquiciado (C5; David, 2026-12-24: "aumenta lo de los sucesos raros"). Lo que cambia del presupuesto por
 * dificultad; lo demás de `PRESUPUESTO` vale en las tres. Calmo es el presupuesto de antes (con la espera de 3 años de
 * lo curioso, FX3). En clásico y Desquiciado:
 *  - `ritmo`: ×4 en clásico (16) y ×8 en Desquiciado (32) sobre el 4 de antes;
 *  - `entreSucesos`: 4 días entre dos sucesos raros cualesquiera (12 en calmo);
 *  - `diasEntreCuriosos`: 0 (la espera de 3 años de lo curioso desaparece: se puso para el tope viejo de 2 por década);
 *  - `aniosPorPersona`: 2 años en que nadie protagoniza otro (10 en calmo);
 *  - `aniosPorDetonante`: años antes de que el mismo detonante (no peligro) vuelva, con otro desenlace (30 en calmo).
 *    Medido: con 30 años, el ritmo ×4 no pasaba de 2,1 por década en clásico porque cada lugar tiene una docena de
 *    detonantes posibles y en 30 años salían todos una vez (el catálogo se agotaba). Las firmas siguen sin repetirse:
 *    vuelve el detonante, con un desenlace que no salió.
 *  - `aniosPorPeligro`: años antes de que el mismo peligro vuelva (3 en calmo). Los peligros sí repiten firma (citan
 *    al anterior): son lo que sigue pasando cuando el catálogo de lo curioso ya salió.
 *  - `cadenaPct` y `cadenaDias`: CADENAS. Durante `cadenaDias` después de un suceso raro, los detonantes de su misma
 *    familia o de su mismo lugar tienen la exposición × `cadenaPct` / 100 (0: sin cadenas). La carta lo dice en su
 *    "¿Por qué?" ("Hace N días pasó «…», y eso lo hizo más probable"). Los ganchos de siempre (`rz_gancho`) siguen
 *    despertando a sus detonantes.
 * La meta de cada dificultad (sucesos por década) está en docs/diseno.md, "Sucesos raros", y la miden
 * `huella.slow.test.ts` (clásico) y `rarezas.slow.test.ts`.
 */
export interface PresupuestoDificultad {
  ritmo: number;
  entreSucesos: number;
  diasEntreCuriosos: number;
  aniosPorPersona: number;
  aniosPorDetonante: number;
  aniosPorPeligro: number;
  cadenaPct: number;
  cadenaDias: number;
}
export const PRESUPUESTO_POR_DIFICULTAD: Readonly<Record<DificultadId, PresupuestoDificultad>> = {
  calmo: { ritmo: PRESUPUESTO.ritmo, entreSucesos: PRESUPUESTO.entreSucesos, diasEntreCuriosos: PRESUPUESTO.diasEntreCuriosos, aniosPorPersona: PRESUPUESTO.aniosPorPersona, aniosPorDetonante: PRESUPUESTO.aniosPorDetonante, aniosPorPeligro: PRESUPUESTO.aniosPorPeligro, cadenaPct: 0, cadenaDias: 0 },
  clasico: { ritmo: 16, entreSucesos: 4, diasEntreCuriosos: 0, aniosPorPersona: 2, aniosPorDetonante: 6, aniosPorPeligro: 2, cadenaPct: 200, cadenaDias: 60 },
  caotico: { ritmo: 32, entreSucesos: 4, diasEntreCuriosos: 0, aniosPorPersona: 2, aniosPorDetonante: 2, aniosPorPeligro: 1, cadenaPct: 300, cadenaDias: 90 },
};

/** La cláusula de la cadena en el "¿Por qué?". */
export const CADENA_TEXTO = (dias: number, nombre: string) => `Hace ${dias} ${dias === 1 ? "día" : "días"} pasó «${nombre}», y eso lo hizo más probable.`;

const ADULTO: FiltroActor = { edad: { op: ">=", v: 12 } };
const NINO: FiltroActor = { edad: { op: "<", v: 12 }, disponible: false };

const TRAMO1: readonly Detonante[] = [
  // ------------------------------------------------------------------ Piedra Viva
  {
    id: "madera_brilla",
    nombre: "La madera que brilla",
    familia: "natural",
    grado: "poco_comun",
    eras: [1, 2],
    tasa: 70,
    exp: { m: "combustible", base: 30 },
    causas: [
      { si: { c: { estacion: ["otoño"] } }, t: "Es otoño: la leña se moja y se pudre por dentro." },
      { si: { lluvia: ">=", v: 50 }, t: "Aquí llueve mucho (lluvia {v} de 100)." },
      { si: { combustible: 20 }, t: "Hay {v} cargas de leña apiladas desde hace días." },
    ],
    lugar: "hoguera",
    lugarTexto: "La leña está apilada junto a la hoguera.",
    actores: [{ rol: "a", filtro: ADULTO, t: "{a.nombre} fue por leña de noche.", preferir: [{ rasgo: { id: "imaginacion", es: "alto" } }, { rasgo: { id: "curiosidad", es: "alto" } }] }],
    desenlaces: [
      {
        id: "fuego_frio",
        requiere: [{ si: { actor: "a", filtro: { creyente: true } }, t: "{a.nombre} cree en los espíritus." }],
        gravedad: "buena",
        titulo: "El fuego frío",
        texto: "De noche, la leña vieja brilla con una luz verde que no quema. {a.nombre} despierta a todos: dice que en la madera vive un fuego que duerme.",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Vio el fuego frío de la leña", valor: 6, dias: 6 },
          { tipo: "devocion", a: "todos", cambio: 4 },
          { tipo: "rz_senal", esfera: "hongos", g: "buena" },
        ],
        cronica: "{a.nombre} vio arder la leña podrida con un fuego frío y verde.",
        importancia: 2,
        tono: "asombro",
        mito: "la madera guardaba un fuego que no quema, y quien lo miraba soñaba con raíces",
      },
      {
        id: "hilos_que_alumbran",
        requiere: [{ si: { actor: "a", filtro: { creyente: false } }, t: "{a.nombre} no cree en espíritus: quiso ver de cerca." }],
        gravedad: "buena",
        titulo: "Los hilos que alumbran",
        texto: "La leña vieja brilla verde en la oscuridad. {a.nombre} raspa la corteza y encuentra hilos blancos de hongo: son ellos los que dan la luz.",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Encontró el hongo que alumbra", valor: 5, dias: 6 },
          { tipo: "experiencia", a: "a", oficio: "agricultura", xp: 60 },
        ],
        cronica: "{a.nombre} descubrió que lo que brillaba en la leña era un hongo.",
        importancia: 2,
        tono: "asombro",
        mito: "una abuela aprendió que los hongos guardan la luz que la roca les roba al día",
      },
      {
        id: "luz_en_la_lena",
        gravedad: "buena",
        titulo: "La madera que brilla",
        texto: "La leña apilada brilla de noche con una luz verde y quieta. {a.nombre} trae a los demás a mirarla; nadie se anima a tocarla.",
        efectos: [{ tipo: "animo", a: "todos", etiqueta: "Vio brillar la leña de noche", valor: 2, dias: 4 }],
        cronica: "Una noche de otoño la leña apilada brilló verde y la colonia salió a mirarla.",
        importancia: 2,
        tono: "asombro",
        mito: "hubo un otoño en que la leña brillaba sola, y nadie tuvo frío",
      },
    ],
  },
  {
    id: "invierno_trono",
    nombre: "El invierno que tronó",
    familia: "natural",
    grado: "raro",
    eras: [1, 2],
    tasa: 35,
    exp: { m: "excavadas", base: 60 },
    causas: [
      { si: { inicioHelada: 4 }, t: "Empezó a helar hace {v} días, de golpe." },
      { si: { lluvia: ">=", v: 45 }, t: "La roca venía empapada: aquí llueve {v} de 100." },
      { si: { c: { m: "casillas_excavadas", op: ">=", v: 20 } }, t: "Hay {v} casillas cavadas bajo tierra, algunas cerca de la superficie." },
    ],
    lugar: "galeria_alta",
    lugarTexto: "Pasó en la galería del nivel {nivel}, a poca roca del hielo.",
    actores: [
      { rol: "a", filtro: ADULTO, t: "{a.nombre} dormía cerca.", preferir: [{ rasgo: { id: "valentia", es: "bajo" } }, { rasgo: { id: "ansiedad", es: "alto" } }, { miedo: "oscuridad" }] },
      { rol: "b", filtro: { ...ADULTO, sabeRelatos: 2 }, t: "{b.nombre} sabe relatos viejos.", opcional: true },
    ],
    desenlaces: [
      {
        id: "lo_explico",
        requiere: [{ si: { actor: "b", filtro: { sabeRelatos: 2 } }, t: "{b.nombre} sabe relatos viejos y los contó esa noche." }],
        gravedad: "neutra",
        titulo: "La roca que tronó",
        texto: "De noche, un estallido seco sacude la galería y cae polvo. {a.nombre} grita; {b.nombre} cuenta que la roca truena cuando el hielo la aprieta, y todos se vuelven a dormir.",
        efectos: [
          { tipo: "animo", a: "todos", etiqueta: "Le perdieron el miedo al trueno", valor: 2, dias: 4 },
          { tipo: "experiencia", a: "b", oficio: "social", xp: 40 },
        ],
        cronica: "Una noche helada la roca tronó; {b.nombre} explicó el trueno y calmó a todos.",
        importancia: 2,
        tono: "orgullo",
        mito: "la montaña da golpes cuando tiene frío, y los viejos saben escucharla",
      },
      {
        id: "galeria_temida",
        requiere: [{ si: { actor: "a", filtro: { rasgo: { id: "valentia", es: "bajo" } } }, t: "{a.nombre} es de los que se asustan." }],
        gravedad: "neutra",
        titulo: "La galería que tronó",
        texto: "De noche, un estallido seco sacude la galería. Cae polvo y nada más, pero {a.nombre} jura que la roca quiso aplastarle y no vuelve a dormir ahí.",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Oyó tronar la roca de noche", valor: -6, dias: 6 },
          { tipo: "rz_gancho", k: "galeria_temida" },
        ],
        cronica: "Una noche helada la roca tronó y {a.nombre} no quiso volver a dormir en esa galería.",
        importancia: 2,
        tono: "miedo",
        mito: "la montaña da golpes cuando tiene frío y avisa a quien duerme cerca de su piel",
      },
      {
        id: "trueno_seco",
        gravedad: "neutra",
        titulo: "El invierno que tronó",
        texto: "Un estallido seco, como un hachazo en la roca, despierta a la colonia. Cae polvo del techo de la galería; al alba no hay ni una grieta.",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Oyó tronar la roca de noche", valor: -3, dias: 4 },
          { tipo: "rz_gancho", k: "galeria_temida" },
        ],
        cronica: "Una noche helada la roca tronó en la galería y no se rompió nada.",
        importancia: 2,
        tono: "asombro",
        mito: "el primer invierno la montaña habló con un solo golpe",
      },
    ],
  },
  {
    id: "animal_al_fuego",
    nombre: "El animal que buscó el fuego",
    familia: "animal",
    grado: "poco_comun",
    eras: [1, 2],
    tasa: 50,
    causas: [
      { si: { c: { hiela: true } }, t: "Hiela afuera." },
      { si: { animalManso: true }, t: "Un {v} anda solo cerca de la colonia." },
      { si: { hoguera: true }, t: "La hoguera está encendida y da calor." },
    ],
    lugar: "hoguera",
    lugarTexto: "Se echó junto a la hoguera.",
    actores: [{ rol: "a", filtro: NINO, t: "{a.nombre} es de los niños de la colonia.", preferir: [{ rasgo: { id: "empatia", es: "alto" } }, { rasgo: { id: "curiosidad", es: "alto" } }] }],
    desenlaces: [
      {
        id: "se_queda",
        requiere: [{ si: { actor: "a", filtro: { rasgo: { id: "empatia", es: "alto" } } }, t: "{a.nombre} sufre con lo que sufre otro." }],
        gravedad: "buena",
        titulo: "El {animal} que se quedó",
        texto: "Un {animal} tiritando se echa junto a la hoguera y no huye. {a.nombre} le lleva agua y le pone nombre. ¿Qué hacen con él?",
        opciones: [
          {
            texto: "Que lo cuide {a.nombre}",
            efectos: [
              { tipo: "animo", a: "a", etiqueta: "Cuida a su animal", valor: 10, dias: 12 },
              { tipo: "animo", a: "otros", etiqueta: "Un animal manso en la colonia", valor: 2, dias: 6 },
              { tipo: "rz_epiteto", a: "a" },
              { tipo: "rz_gancho", k: "animal_cuidado" },
            ],
            resultado: "{a.nombre} cuida al {animal}; ya le dicen {epiteto}.",
            cronica: "{a.nombre} cuidó al {animal} que buscó el fuego y le quedó el nombre de {epiteto}.",
          },
          {
            texto: "Comerlo",
            efectos: [
              { tipo: "rz_animal", comer: true },
              { tipo: "animo", a: "a", etiqueta: "Se comieron su animal", valor: -8, dias: 8 },
            ],
            resultado: "El {animal} da {cantidad} raciones. {a.nombre} no prueba bocado.",
            cronica: "La colonia se comió al {animal} que buscó el fuego; {a.nombre} lloró días.",
          },
        ],
        cronica: "En la helada, un {animal} se echó junto a la hoguera y {a.nombre} no se le despegó.",
        importancia: 2,
        tono: "asombro",
        mito: "en el invierno más largo un animal pidió fuego y un niño se lo dio",
      },
      {
        id: "se_va_al_alba",
        gravedad: "neutra",
        titulo: "El animal que buscó el fuego",
        texto: "Un {animal} tiritando se echa toda la noche junto a la hoguera. {a.nombre} lo mira sin moverse. Al alba se levanta y se va hacia el hielo.",
        efectos: [{ tipo: "animo", a: "a", etiqueta: "Durmió cerca de un animal salvaje", valor: 4, dias: 6 }],
        cronica: "En la helada, un {animal} durmió junto a la hoguera y al alba se fue.",
        importancia: 2,
        tono: "asombro",
        mito: "los animales del hielo saben dónde duerme el fuego de los enanos",
      },
    ],
  },
  {
    id: "nino_caverna",
    nombre: "Lo que trajo de la caverna",
    familia: "hallazgo",
    grado: "raro",
    eras: [1, 2],
    tasa: 40,
    causas: [{ si: { cavernaAlcanzada: true }, t: "La colonia ya se abrió paso a la caverna del nivel {v}." }],
    lugar: "caverna",
    lugarTexto: "Se metió en la caverna del nivel {nivel}.",
    actores: [{ rol: "a", filtro: { edad: { op: ">=", v: 5 }, disponible: false }, t: "{a.nombre} tiene {a.edad} años y quiere saber qué hay más abajo.", preferir: [{ rasgo: { id: "curiosidad", es: "alto" } }, { rasgo: { id: "aventura", es: "alto" } }, { edad: { op: "<", v: 12 } }] }],
    senal: {
      dias: [3, 3],
      titulo: "{a.nombre} no volvió",
      texto: "{a.nombre} no volvió a dormir. Lo vieron bajar a la caverna con una antorcha. Si nadie lo busca, puede pasar días de frío allá abajo.",
      marca: MarcaRara.Perdido,
      alEmpezar: [{ tipo: "rz_llevar", a: "a", dias: 3, motivo: "Perdido en la caverna" }],
      opciones: [
        {
          texto: "Salir a buscarlo",
          efectos: [{ tipo: "animo", a: "otros", etiqueta: "Buscan a {a.nombre} en la caverna", valor: -2, dias: 3 }],
          resultado: "Bajan con antorchas a buscar a {a.nombre}.",
          cronica: "La colonia bajó con antorchas a buscar a {a.nombre} en la caverna.",
        },
        { texto: "Esperar a que vuelva", efectos: [], resultado: "Nadie baja: dicen que ya volverá.", cronica: "Nadie bajó a buscar a {a.nombre}." },
      ],
    },
    desenlaces: [
      {
        id: "perlas",
        requiere: [
          { si: { geologia: ["caliza"] }, t: "La roca de aquí es caliza: el agua deja perlas en las cuevas." },
          { si: { respuesta: "prudente" }, t: "Lo buscaron y lo encontraron a tiempo." },
        ],
        gravedad: "buena",
        titulo: "Las perlas de la caverna",
        texto: "Encuentran a {a.nombre} junto a un lago escondido, con las manos llenas de perlas de piedra que el agua hizo gota a gota. Vuelve contando del lago que nadie había visto.",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Encontró el lago escondido", valor: 8, dias: 8 },
          { tipo: "animo", a: "otros", etiqueta: "Vio las perlas de la caverna", valor: 3, dias: 5 },
          { tipo: "rz_gancho", k: "lago_escondido" },
        ],
        cronica: "{a.nombre} se perdió en la caverna y volvió con perlas de piedra y la noticia de un lago escondido.",
        importancia: 2,
        tono: "asombro",
        mito: "bajo la montaña hay un lago donde la piedra pone huevos",
      },
      {
        id: "hueso_grande",
        requiere: [
          { si: { geologia: ["sedimentaria"] }, t: "La roca de aquí es sedimentaria: sus capas guardan huesos viejos." },
          { si: { respuesta: "prudente" }, t: "Lo buscaron y lo encontraron a tiempo." },
        ],
        gravedad: "buena",
        titulo: "El hueso de la caverna",
        texto: "Encuentran a {a.nombre} tirando de un hueso más largo que una lanza, metido en la pared de la caverna. Nadie sabe de qué bestia es.",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Encontró el hueso de la bestia", valor: 8, dias: 8 },
          { tipo: "animo", a: "otros", etiqueta: "Vio el hueso de la caverna", valor: 2, dias: 5 },
        ],
        cronica: "{a.nombre} se perdió en la caverna y volvió con un hueso más largo que una lanza.",
        importancia: 2,
        tono: "asombro",
        mito: "en lo hondo duerme una bestia de antes del fuego, y un niño le robó un hueso",
      },
      {
        id: "encontrado",
        requiere: [{ si: { respuesta: "prudente" }, t: "Lo buscaron y lo encontraron a tiempo." }],
        gravedad: "buena",
        titulo: "Lo que trajo de la caverna",
        texto: "Encuentran a {a.nombre} dormido junto a un charco, con una piedra que brilla en la mano. Cuenta de pasillos que bajan y bajan.",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Volvió de la caverna con su piedra", valor: 5, dias: 6 },
          { tipo: "animo", a: "otros", etiqueta: "Encontraron a {a.nombre}", valor: 2, dias: 3 },
        ],
        cronica: "{a.nombre} se perdió en la caverna y lo encontraron dormido, con una piedra que brillaba.",
        importancia: 2,
        tono: "asombro",
        mito: "la caverna devuelve a los niños que entran con una pregunta",
      },
      {
        id: "tres_noches",
        requiere: [{ si: { respuesta: "nada" }, t: "Nadie bajó a buscarlo." }],
        gravedad: "mala",
        danio: true,
        titulo: "Tres noches en la caverna",
        texto: "{a.nombre} vuelve solo al cuarto día, helado y con hambre, cojeando. Trae una piedra que brilla y no quiere hablar de lo que vio.",
        efectos: [
          { tipo: "herida", a: "a", gravedad: "leve" },
          { tipo: "animo", a: "a", etiqueta: "Pasó tres noches en la caverna", valor: -8, dias: 10 },
        ],
        cronica: "{a.nombre} pasó tres noches en la caverna y volvió herido, sin querer contar.",
        importancia: 2,
        tono: "miedo",
        mito: "la caverna se queda tres noches con quien entra sin permiso",
      },
    ],
  },
  {
    id: "gas_veta",
    nombre: "El aire dulce de la veta",
    familia: "subsuelo",
    grado: "raro",
    eras: [1, 2],
    tasa: 30,
    exp: { m: "hulla", base: 8 },
    peligro: true,
    causas: [
      { si: { minado: "hulla", min: 4 }, t: "Se cavaron {v} casillas en hulla, que suda un aire que arde." },
      { si: { c: { m: "profundidad_max", op: ">=", v: 1 } }, t: "La galería está bajo tierra (hasta el nivel {v}): el aire no corre." },
    ],
    lugar: "veta_hulla",
    lugarTexto: "En la galería de hulla del nivel {nivel}.",
    actores: [{ rol: "a", filtro: ADULTO, elegir: "mas_habil", oficioClave: "mineria", t: "{a.nombre} es quien más cava ahí." }],
    senal: {
      dias: [3, 4],
      titulo: "Huele dulce en la veta",
      texto: "En la galería de hulla huele a fruta podrida y la llama de las antorchas se estira azul. {a.nombre} dice que la roca suda. Si siguen cavando con fuego, puede arder.",
      marca: MarcaRara.Gas,
      opciones: [
        {
          texto: "Dejar de cavar ahí y ventilar",
          efectos: [{ tipo: "rz_desmarcar" }],
          resultado: "Se deja de cavar en la veta hasta que se vaya el olor.",
          cronica: "Se dejó de cavar en la veta de hulla para que se fuera el aire dulce.",
        },
        { texto: "Seguir cavando", efectos: [], resultado: "Se sigue cavando en la veta, con las antorchas.", cronica: "Se siguió cavando en la veta de hulla con antorchas." },
      ],
    },
    desenlaces: [
      {
        id: "ventilada",
        requiere: [{ si: { respuesta: "prudente" }, t: "Se dejó de cavar ahí a tiempo." }],
        gravedad: "neutra",
        titulo: "La veta respiró",
        texto: "Con los días el olor dulce se va y la llama vuelve a ser amarilla. {a.nombre} dice que la hulla ya soltó lo que guardaba.",
        cronica: "La colonia dejó respirar la veta de hulla y el aire dulce se fue sin herir a nadie.",
        importancia: 2,
        tono: "orgullo",
        mito: "la hulla respira un aliento dulce y los primeros supieron esperar a que se le fuera",
      },
      {
        id: "llamarada",
        requiere: [{ si: { respuesta: "nada" }, t: "Se siguió cavando con antorchas." }],
        gravedad: "amenaza",
        danio: true,
        titulo: "La veta se encendió",
        texto: "Un soplo de fuego azul recorre la galería de hulla. {a.nombre} sale con la barba quemada; los que estaban cerca, tosiendo.",
        efectos: [
          { tipo: "herida", a: "a", gravedad: "grave" },
          { tipo: "rz_heridaLugar", gravedad: "leve" },
          { tipo: "animo", a: "todos", etiqueta: "La veta de hulla se encendió", valor: -4, dias: 6 },
        ],
        cronica: "El aire dulce de la veta se encendió y quemó a {a.nombre}.",
        importancia: 3,
        tono: "miedo",
        mito: "la hulla respira un aliento dulce, y quien lo enciende despierta al fuego de abajo",
      },
    ],
  },
  {
    id: "piedra_iman",
    nombre: "La piedra que llama",
    familia: "hallazgo",
    grado: "poco_comun",
    eras: [1, 2],
    tasa: 20,
    exp: { m: "hierro", base: 10 },
    causas: [{ si: { minado: "hierro", min: 2 }, t: "Se cavaron {v} casillas de mena de hierro." }],
    lugar: "veta_hierro",
    lugarTexto: "Salió de la veta de hierro del nivel {nivel}.",
    actores: [{ rol: "a", filtro: ADULTO, elegir: "mas_habil", oficioClave: "mineria", t: "{a.nombre} es quien más cava ahí.", preferir: [{ rasgo: { id: "curiosidad", es: "alto" } }] }],
    desenlaces: [
      {
        id: "aguja",
        requiere: [{ si: { actor: "a", filtro: { rasgo: { id: "curiosidad", es: "alto" } } }, t: "{a.nombre} es curioso: no deja nada sin tocar." }],
        gravedad: "buena",
        titulo: "La piedra que llama",
        texto: "{a.nombre} saca una piedra negra a la que se le pegan las lascas como pulgas. Pasa la tarde probando: siempre gira hacia el mismo lado.",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Jugó con la piedra que llama", valor: 6, dias: 6 },
          { tipo: "experiencia", a: "a", oficio: "mineria", xp: 80 },
        ],
        cronica: "{a.nombre} encontró una piedra negra que llama a las otras y siempre mira al mismo lado.",
        importancia: 2,
        tono: "asombro",
        mito: "hay piedras que se buscan entre ellas como hermanas perdidas",
      },
      {
        id: "piedra_viva",
        requiere: [{ si: { actor: "a", filtro: { creyente: true } }, t: "{a.nombre} cree en los espíritus de la roca." }],
        gravedad: "buena",
        titulo: "La piedra viva",
        texto: "{a.nombre} saca una piedra negra que tira de las lascas como si las quisiera. La pone en el altar: dice que la roca está viva y que eligió a la colonia.",
        efectos: [
          { tipo: "devocion", a: "todos", cambio: 3 },
          { tipo: "rz_senal", esfera: "piedra", g: "buena" },
        ],
        cronica: "{a.nombre} encontró una piedra que atrae a las otras y la colonia la tomó por piedra viva.",
        importancia: 2,
        tono: "asombro",
        mito: "la roca eligió a la colonia y le dio una piedra con voluntad",
      },
      {
        id: "lascas_pegadas",
        gravedad: "neutra",
        titulo: "La piedra que llama",
        texto: "En la veta sale una piedra negra a la que se le pegan las lascas. {a.nombre} la pasa de mano en mano: nadie sabe explicarlo.",
        efectos: [{ tipo: "animo", a: "todos", etiqueta: "Vio la piedra que llama", valor: 2, dias: 4 }],
        cronica: "En la veta de hierro salió una piedra negra que atrae a las otras.",
        importancia: 2,
        tono: "asombro",
        mito: "una piedra negra llamaba a las demás, y nadie supo nunca qué les decía",
      },
    ],
  },
  {
    id: "bicho_ambar",
    nombre: "El bicho en la piedra de miel",
    familia: "hallazgo",
    grado: "raro",
    eras: [1, 2],
    tasa: 40,
    exp: { m: "ambar", base: 6 },
    causas: [{ si: { minado: "ambar", min: 1 }, t: "Se sacaron {v} casillas de ámbar, la piedra de miel." }],
    lugar: "veta_ambar",
    lugarTexto: "Salió de la veta de ámbar del nivel {nivel}.",
    actores: [{ rol: "a", filtro: ADULTO, t: "{a.nombre} la pulió.", preferir: [{ rasgo: { id: "estetica", es: "alto" } }, { rasgo: { id: "imaginacion", es: "alto" } }] }],
    desenlaces: [
      {
        id: "colgante",
        requiere: [{ si: { actor: "a", filtro: { rasgo: { id: "estetica", es: "alto" } } }, t: "A {a.nombre} la belleza le cambia el día." }],
        gravedad: "buena",
        titulo: "El bicho en la piedra de miel",
        texto: "{a.nombre} pule la piedra de miel: adentro hay un bicho con alas, quieto desde antes de los abuelos. Se la cuelga al cuello y no se la saca más.",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Lleva el bicho de ámbar al cuello", valor: 10, dias: 15 },
          { tipo: "animo", a: "otros", etiqueta: "Vio el bicho en la piedra de miel", valor: 2, dias: 4 },
        ],
        cronica: "{a.nombre} encontró un bicho con alas dentro del ámbar y lo llevó colgado del cuello.",
        importancia: 2,
        tono: "asombro",
        mito: "la miel de la montaña atrapa a los que vuelan, para que nadie olvide el aire de antes",
      },
      {
        id: "alma_presa",
        requiere: [{ si: { actor: "a", filtro: { creyente: true } }, t: "{a.nombre} cree que las almas se quedan en la piedra." }],
        gravedad: "neutra",
        titulo: "El alma en la piedra de miel",
        texto: "Dentro del ámbar hay un bicho con alas. {a.nombre} dice que es un alma que la montaña no dejó ir, y lo entierra con un canto.",
        efectos: [
          { tipo: "devocion", a: "todos", cambio: 2 },
          { tipo: "rz_senal", esfera: "muerte", g: "neutra" },
        ],
        cronica: "{a.nombre} enterró con un canto el bicho que encontró dentro del ámbar.",
        importancia: 2,
        tono: "asombro",
        mito: "la montaña guarda almas chicas en piedras de miel",
      },
      {
        id: "miel_de_piedra",
        gravedad: "buena",
        titulo: "El bicho en la piedra de miel",
        texto: "En la veta de ámbar sale una piedra con un bicho adentro, con las alas abiertas. Pasa de mano en mano toda la noche.",
        efectos: [{ tipo: "animo", a: "todos", etiqueta: "Vio el bicho en la piedra de miel", valor: 2, dias: 4 }],
        cronica: "En la veta de ámbar salió una piedra con un bicho alado adentro.",
        importancia: 2,
        tono: "asombro",
        mito: "una vez la montaña devolvió un bicho que se había tragado hacía mil inviernos",
      },
    ],
  },
  {
    id: "hueso_gigante",
    nombre: "El hueso más largo que un enano",
    familia: "hallazgo",
    grado: "raro",
    eras: [1, 2],
    tasa: 25,
    exp: { m: "excavadas", base: 120 },
    causas: [
      { si: { geologia: ["sedimentaria", "caliza"] }, t: "La roca de aquí es {v}, de capas que guardan lo que murió hace mucho." },
      { si: { c: { m: "casillas_excavadas", op: ">=", v: 60 } }, t: "Se cavaron {v} casillas bajo tierra." },
    ],
    lugar: "galeria",
    lugarTexto: "Apareció en la pared de la galería del nivel {nivel}.",
    actores: [{ rol: "a", filtro: ADULTO, elegir: "mas_habil", oficioClave: "mineria", t: "{a.nombre} lo sacó a golpe de pico." }],
    desenlaces: [
      {
        id: "bestia_dormida",
        requiere: [{ si: { actor: "a", filtro: { creyente: true } }, t: "{a.nombre} cree en los espíritus." }],
        gravedad: "neutra",
        titulo: "El hueso de la bestia dormida",
        texto: "En la pared sale un hueso más largo que un enano. {a.nombre} deja el pico: dice que es de una bestia dormida y que hay que dejarla en paz.",
        efectos: [
          { tipo: "animo", a: "todos", etiqueta: "Hay una bestia dormida en la roca", valor: -2, dias: 6 },
          { tipo: "devocion", a: "todos", cambio: 3 },
          { tipo: "rz_gancho", k: "hueso_bestia" },
        ],
        cronica: "{a.nombre} sacó un hueso enorme de la roca y dijo que era de una bestia dormida.",
        importancia: 2,
        tono: "miedo",
        mito: "en la roca duerme una bestia de antes del fuego, y si se la despierta la montaña tiembla",
      },
      {
        id: "animal_de_antes",
        requiere: [{ si: { actor: "a", filtro: { creyente: false } }, t: "{a.nombre} no cree en espíritus." }],
        gravedad: "buena",
        titulo: "El animal de antes",
        texto: "En la pared sale un hueso más largo que un enano, hecho piedra. {a.nombre} lo limpia entero y lo cuelga en la sala: \"un animal de antes, más grande que todos\".",
        efectos: [
          { tipo: "animo", a: "todos", etiqueta: "Vio el hueso del animal de antes", valor: 3, dias: 6 },
          { tipo: "experiencia", a: "a", oficio: "mineria", xp: 60 },
        ],
        cronica: "{a.nombre} sacó entero un hueso de piedra de un animal de antes y lo colgó en la sala.",
        importancia: 2,
        tono: "asombro",
        mito: "antes de los enanos caminaban bestias tan altas que su sombra era la noche",
      },
      {
        id: "hueso_en_la_pared",
        gravedad: "neutra",
        titulo: "El hueso más largo que un enano",
        texto: "En la pared de la galería asoma un hueso hecho piedra, más largo que un enano. {a.nombre} lo deja donde está; todos bajan a verlo.",
        efectos: [{ tipo: "animo", a: "todos", etiqueta: "Vio el hueso de la pared", valor: 1, dias: 4 }],
        cronica: "En la pared de una galería apareció un hueso de piedra más largo que un enano.",
        importancia: 2,
        tono: "asombro",
        mito: "en las paredes hondas quedaron los huesos de los primeros habitantes de la montaña",
      },
    ],
  },
  {
    id: "carne_verde",
    nombre: "La carne que no vio el fuego",
    familia: "salud",
    grado: "raro",
    eras: [1, 2],
    tasa: 35,
    exp: { m: "poblacion", base: 12 },
    causas: [
      { si: { hoguera: false }, t: "No hay ninguna hoguera encendida." },
      { si: { sinCocido: true }, t: "No queda nada cocido: se come crudo lo que hay guardado." },
      { si: { c: { m: "comida", op: ">=", v: 10 } }, t: "Hay {v} raciones guardadas, y algunas llevan días." },
    ],
    lugar: "boca",
    lugarTexto: "La carne estaba con lo guardado, junto a la entrada.",
    actores: [{ rol: "a", filtro: ADULTO, t: "{a.nombre} fue quien la vio primero.", preferir: [{ oficio: { id: "cocina", min: 2 } }] }],
    senal: {
      dias: [3, 3],
      titulo: "La carne huele agria",
      texto: "{a.nombre} avisa que la carne cruda guardada huele agria y tiene manchas verdes. Si se come así, puede enfermar a quien la coma.",
      marca: MarcaRara.Carne,
      opciones: [
        {
          texto: "Tirar la carne dudosa (−8 comida)",
          efectos: [{ tipo: "recurso", recurso: "comida", cantidad: -8 }],
          resultado: "Se tira la carne con manchas.",
          cronica: "Se tiró la carne con manchas verdes.",
        },
        { texto: "Comerla igual", efectos: [], resultado: "Se come la carne igual: no está el clan para tirar comida.", cronica: "Se comió la carne con manchas." },
      ],
    },
    desenlaces: [
      {
        id: "tirada",
        requiere: [{ si: { respuesta: "prudente" }, t: "Se tiró la carne con manchas." }],
        gravedad: "neutra",
        titulo: "La carne tirada",
        texto: "Se pierden unas raciones, pero nadie enferma. {a.nombre} dice que desde ahora la carne pasa por el fuego aunque sea un rato.",
        cronica: "Se tiró la carne que no vio el fuego y nadie enfermó.",
        importancia: 2,
        tono: "orgullo",
        mito: "los primeros aprendieron que la carne que no ve el fuego guarda el frío de la muerte",
      },
      {
        id: "empacho",
        requiere: [{ si: { respuesta: "nada" }, t: "Se comió la carne con manchas." }],
        gravedad: "mala",
        danio: true,
        titulo: "La carne que enfermó",
        texto: "Los que comieron de la carne con manchas pasan la noche con fiebre y retorcijones. {a.nombre} no puede ni pararse.",
        efectos: [
          { tipo: "pausa", a: "a", dias: 2, motivo: "Enfermo por la carne mala" },
          { tipo: "mal", a: "a", mal: "tripa", causa: "Comió de la carne cruda con manchas verdes" },
          { tipo: "animo", a: "todos", etiqueta: "Comió carne mala", valor: -4, dias: 3 },
        ],
        cronica: "La carne cruda con manchas enfermó a medio clan; {a.nombre} pasó dos días sin pararse.",
        importancia: 2,
        tono: "miedo",
        mito: "la carne que no vio el fuego guarda el frío de la muerte",
      },
    ],
  },
  {
    id: "sala_canta",
    nombre: "La sala que canta",
    familia: "natural",
    grado: "poco_comun",
    eras: [1, 2],
    tasa: 3,
    exp: { m: "sala", base: 200 },
    causas: [{ si: { c: { m: "sala_mayor", op: ">=", v: 30 } }, t: "La sala grande tiene {v} casillas abiertas: la roca devuelve la voz." }],
    lugar: "sala",
    lugarTexto: "Pasó en la sala grande del nivel {nivel}.",
    actores: [{ rol: "a", filtro: ADULTO, t: "{a.nombre} canta mientras trabaja.", preferir: [{ rasgo: { id: "sociabilidad", es: "alto" } }, { rasgo: { id: "alegria", es: "alto" } }, { rasgo: { id: "humor", es: "alto" } }] }],
    desenlaces: [
      {
        id: "eco_que_contesta",
        requiere: [{ si: { actor: "a", filtro: { creyente: true } }, t: "{a.nombre} cree en los espíritus." }],
        gravedad: "buena",
        titulo: "La sala que contesta",
        texto: "{a.nombre} canta y la sala le devuelve la voz tres veces, cada una más grave. Dice que la montaña le contestó, y todos bajan a cantarle.",
        efectos: [
          { tipo: "devocion", a: "todos", cambio: 3 },
          { tipo: "animo", a: "todos", etiqueta: "Le cantaron a la montaña", valor: 3, dias: 5 },
          { tipo: "rz_senal", esfera: "montana", g: "buena" },
        ],
        cronica: "{a.nombre} cantó en la sala grande y la montaña le contestó con su eco.",
        importancia: 2,
        tono: "asombro",
        mito: "la montaña aprendió a cantar escuchando a los primeros",
      },
      {
        id: "canto_de_sala",
        gravedad: "buena",
        titulo: "La sala que canta",
        texto: "{a.nombre} descubre que en la sala grande la voz suena como diez. Esa noche la colonia entera canta allí hasta quedarse sin voz.",
        efectos: [
          { tipo: "animo", a: "todos", etiqueta: "Cantaron en la sala que contesta", valor: 4, dias: 5 },
          { tipo: "experiencia", a: "a", oficio: "social", xp: 40 },
        ],
        cronica: "{a.nombre} descubrió que la sala grande canta, y la colonia cantó allí toda la noche.",
        importancia: 2,
        tono: "orgullo",
        mito: "los primeros cavaron una sala para que la montaña tuviera dónde cantar",
      },
    ],
  },
  {
    id: "noche_temida",
    nombre: "La noche en la galería temida",
    familia: "social",
    grado: "poco_comun",
    eras: [1, 2],
    tasa: 120,
    causas: [{ si: { gancho: "galeria_temida", dias: 30 }, t: "Hace {v} días que nadie duerme en la galería que tronó." }],
    gancho: "galeria_temida",
    lugar: "gancho",
    lugarTexto: "Es la galería del nivel {nivel}, la que tronó.",
    actores: [{ rol: "a", filtro: { ...ADULTO, rasgo: { id: "valentia", es: "alto" } }, t: "{a.nombre} no le tiene miedo a nada." }],
    desenlaces: [
      {
        id: "durmio_alli",
        gravedad: "buena",
        titulo: "La noche en la galería temida",
        texto: "{a.nombre} lleva su manta a la galería que tronó y duerme allí sola toda la noche. Al alba sale bostezando: \"la roca ronca, nada más\". Desde ese día le dicen {epiteto}.",
        efectos: [
          { tipo: "rz_epiteto", a: "a" },
          { tipo: "rz_soltarGancho", k: "galeria_temida" },
          { tipo: "animo", a: "a", etiqueta: "Durmió donde nadie se animaba", valor: 8, dias: 10 },
          { tipo: "animo", a: "otros", etiqueta: "La galería ya no da miedo", valor: 2, dias: 5 },
        ],
        cronica: "{a.nombre} durmió en la galería que tronó y le quitó el miedo a la colonia; le dicen {epiteto}.",
        importancia: 2,
        tono: "orgullo",
        mito: "quien duerme donde la roca tronó gana el sueño de la montaña",
      },
    ],
  },
  {
    id: "cielo_verde",
    nombre: "El cielo verde",
    familia: "prodigio",
    grado: "prodigio",
    eras: [1, 2],
    tasa: 8,
    causas: [
      { si: { temperatura: "<=", v: 0 }, t: "Este lugar es muy frío (temperatura media {v} °)." },
      { si: { c: { estacion: ["invierno"] } }, t: "Es invierno: las noches son largas y limpias." },
    ],
    lugar: "boca",
    lugarTexto: "Se vio desde la entrada de la colonia.",
    actores: [{ rol: "a", filtro: ADULTO, t: "{a.nombre} fue quien salió a mirar primero.", preferir: [{ creyente: true }, { rasgo: { id: "imaginacion", es: "alto" } }] }],
    desenlaces: [
      {
        id: "baile_de_espiritus",
        requiere: [{ si: { actor: "a", filtro: { creyente: true } }, t: "{a.nombre} cree en los espíritus." }],
        gravedad: "buena",
        titulo: "El cielo verde",
        texto: "Una noche el cielo se llena de cintas verdes que ondean sin viento. {a.nombre} cae de rodillas: dice que son los espíritus bailando sobre la montaña.",
        efectos: [
          { tipo: "devocion", a: "todos", cambio: 6 },
          { tipo: "animo", a: "todos", etiqueta: "Vio bailar el cielo de verde", valor: 5, dias: 8 },
          { tipo: "rz_senal", esfera: "cielo", g: "buena" },
        ],
        cronica: "El cielo se llenó de cintas verdes y {a.nombre} dijo que bailaban los espíritus.",
        importancia: 3,
        tono: "asombro",
        mito: "una noche el cielo se abrió en cintas verdes y los espíritus bajaron a mirar a los enanos",
      },
      {
        id: "cintas_verdes",
        gravedad: "buena",
        titulo: "El cielo verde",
        texto: "Una noche el cielo se llena de cintas verdes que ondean sin viento. Nadie duerme: la colonia entera mira hacia arriba hasta el alba.",
        efectos: [{ tipo: "animo", a: "todos", etiqueta: "Vio arder el cielo de verde", valor: 5, dias: 8 }],
        cronica: "Una noche de invierno el cielo se llenó de cintas verdes y la colonia no durmió.",
        importancia: 3,
        tono: "asombro",
        mito: "hubo una noche en que el cielo ardió verde sin quemar nada",
      },
    ],
    anio: { sig: ["luz", "frio"], es: "el Año de la Luz Fría" },
  },
  {
    id: "lluvia_sapos",
    nombre: "La lluvia de sapitos",
    familia: "prodigio",
    grado: "prodigio",
    eras: [1, 2],
    tasa: 6,
    causas: [
      { si: { aguaSuperficie: true }, t: "Hay un río o un lago cerca, y la tormenta pasó por encima." },
      { si: { c: { estacion: ["primavera", "verano"] } }, t: "Es tiempo de tormentas." },
      { si: { lluvia: ">=", v: 40 }, t: "Aquí llueve {v} de 100." },
    ],
    lugar: "boca",
    lugarTexto: "Llovieron sobre la entrada de la colonia.",
    actores: [{ rol: "a", filtro: ADULTO, t: "{a.nombre} estaba afuera cuando empezó.", preferir: [{ creyente: true }] }],
    desenlaces: [
      {
        id: "regalo_del_agua",
        requiere: [{ si: { actor: "a", filtro: { creyente: true } }, t: "{a.nombre} cree en los espíritus." }],
        gravedad: "buena",
        titulo: "La lluvia de sapitos",
        texto: "Con la tormenta caen del cielo cientos de sapitos vivos que saltan por la ladera. {a.nombre} dice que es un regalo del agua y se juntan para la olla.",
        efectos: [
          { tipo: "recurso", recurso: "comida", cantidad: 6 },
          { tipo: "devocion", a: "todos", cambio: 4 },
          { tipo: "rz_senal", esfera: "agua", g: "buena" },
        ],
        cronica: "Llovieron sapitos del cielo y {a.nombre} dijo que eran un regalo del agua.",
        importancia: 3,
        tono: "asombro",
        mito: "el agua del cielo bajó con hijos y se los dejó a los enanos para el hambre",
      },
      {
        id: "sapos_del_cielo",
        gravedad: "buena",
        titulo: "La lluvia de sapitos",
        texto: "Con la tormenta caen del cielo cientos de sapitos vivos. {a.nombre} los junta con las manos, riéndose: el viento los habrá sacado del lago.",
        efectos: [
          { tipo: "recurso", recurso: "comida", cantidad: 6 },
          { tipo: "animo", a: "todos", etiqueta: "Vio llover sapitos", valor: 4, dias: 6 },
        ],
        cronica: "Una tormenta trajo una lluvia de sapitos vivos sobre la colonia.",
        importancia: 3,
        tono: "asombro",
        mito: "una tormenta se llevó un lago entero y lo devolvió en sapitos",
      },
    ],
    anio: { sig: ["agua", "vida"], es: "el Año del Agua Viva" },
  },
  {
    id: "huerto_hundido",
    nombre: "El huerto que se hundió",
    familia: "subsuelo",
    grado: "raro",
    eras: [1, 2],
    tasa: 40,
    peligro: true,
    causas: [{ si: { geologia: ["caliza"] }, t: "La roca de aquí es caliza: el agua la come por dentro." }],
    lugar: "huerto_hueco",
    lugarTexto: "Debajo del huerto del nivel {nivel} hay una galería abierta.",
    actores: [{ rol: "a", filtro: ADULTO, elegir: "mas_habil", oficioClave: "agricultura", t: "{a.nombre} es quien cuida ese huerto." }],
    senal: {
      dias: [3, 4],
      titulo: "Grietas en el huerto",
      texto: "El suelo del huerto se agrieta y los charcos desaparecen de un día para otro. {a.nombre} dice que abajo algo cede. Si nadie apuntala, puede caer.",
      marca: MarcaRara.Grietas,
      opciones: [
        {
          texto: "Apuntalar desde abajo (−8 piedra)",
          requiere: [{ m: "piedra", op: ">=", v: 8 }],
          efectos: [{ tipo: "recurso", recurso: "piedra", cantidad: -8 }],
          resultado: "Se apuntala el huerto con piedra desde la galería de abajo.",
          cronica: "Se apuntaló con piedra el huerto agrietado.",
        },
        { texto: "Dejarlo así", efectos: [], resultado: "Se deja el huerto como está.", cronica: "Se dejó el huerto agrietado como estaba." },
      ],
    },
    desenlaces: [
      {
        id: "apuntalado",
        requiere: [{ si: { respuesta: "prudente" }, t: "Se apuntaló a tiempo." }],
        gravedad: "neutra",
        titulo: "El huerto que no cayó",
        texto: "Las grietas dejan de crecer. {a.nombre} riega con cuidado y el huerto sigue dando, sobre sus puntales de piedra.",
        cronica: "El huerto agrietado no cayó: los puntales de piedra lo sostuvieron.",
        importancia: 2,
        tono: "orgullo",
        mito: "los primeros sostuvieron la tierra con piedra para que no bajara a ver lo que cavaban",
      },
      {
        id: "se_hundio",
        requiere: [{ si: { respuesta: "nada" }, t: "Nadie apuntaló el huerto." }],
        gravedad: "mala",
        danio: true,
        titulo: "El huerto que se hundió",
        texto: "Con un crujido largo, el huerto cae a la galería de abajo con su tierra y sus hongos. {a.nombre} mira el agujero sin decir nada.",
        efectos: [
          { tipo: "rz_hundir" },
          { tipo: "rz_heridaLugar", gravedad: "leve" },
          { tipo: "animo", a: "a", etiqueta: "Se le hundió el huerto", valor: -6, dias: 6 },
          { tipo: "rz_gancho", k: "pozo_natural" },
        ],
        cronica: "El huerto de {a.nombre} se hundió en la galería de abajo.",
        importancia: 2,
        tono: "miedo",
        mito: "la tierra de arriba quiso bajar a ver lo que cavaban los enanos",
      },
    ],
  },
  // ------------------------------------------------------------------ Asentamiento
  {
    id: "grano_baila",
    nombre: "El grano que hace bailar",
    familia: "salud",
    grado: "raro",
    eras: [2],
    tasa: 45,
    exp: { m: "comida_colono", base: 20 },
    causas: [
      { si: { comidaPorColono: 12 }, t: "Hay {v} raciones guardadas por cabeza: lo de abajo lleva mucho." },
      { si: { lluvia: ">=", v: 50 }, t: "El aire es húmedo (lluvia {v} de 100) y lo guardado se moja." },
      { si: { saber: "barro", tiene: false }, t: "Nadie sabe hacer vasijas de barro que cierren." },
    ],
    lugar: "boca",
    lugarTexto: "Estaba en lo guardado, junto a la entrada.",
    actores: [
      { rol: "a", filtro: ADULTO, t: "{a.nombre} comió de lo más viejo.", preferir: [{ rasgo: { id: "orden", es: "bajo" } }] },
      { rol: "b", filtro: { ...ADULTO, oficio: { id: "medicina", min: 2 } }, t: "{b.nombre} sabe de curar.", opcional: true },
    ],
    senal: {
      dias: [3, 3],
      titulo: "Manchas negras en lo guardado",
      texto: "En lo más viejo de la reserva hay granos y hongos con manchas negras como uñas. Si se sigue comiendo, puede enfermar a quien lo coma.",
      marca: MarcaRara.Moho,
      opciones: [
        {
          texto: "Quemar lo viejo (−15 comida)",
          efectos: [{ tipo: "recurso", recurso: "comida", cantidad: -15 }],
          resultado: "Se quema lo más viejo de la reserva.",
          cronica: "Se quemó lo más viejo de la reserva, el de las manchas negras.",
        },
        { texto: "Seguir comiéndolo", efectos: [], resultado: "Se sigue comiendo de lo viejo.", cronica: "Se siguió comiendo de lo viejo con manchas." },
      ],
    },
    desenlaces: [
      {
        id: "quemado",
        requiere: [{ si: { respuesta: "prudente" }, t: "Se quemó lo viejo a tiempo." }],
        gravedad: "neutra",
        titulo: "Lo viejo al fuego",
        texto: "El humo de la reserva quemada huele a pan y a tierra. Nadie enferma. {a.nombre} dice que nunca más comerá de abajo sin mirar.",
        cronica: "Se quemó el grano con manchas negras y nadie enfermó.",
        importancia: 2,
        tono: "orgullo",
        mito: "los primeros quemaron el grano que soñaba, para no soñar ellos",
      },
      {
        id: "baile_y_causa",
        requiere: [
          { si: { respuesta: "nada" }, t: "Se siguió comiendo de lo viejo." },
          { si: { actor: "b", filtro: { oficio: { id: "medicina", min: 2 } } }, t: "{b.nombre} sabe de curar y buscó la causa." },
        ],
        gravedad: "mala",
        danio: true,
        titulo: "El grano que hace bailar",
        texto: "{a.nombre} baila dos días sin poder parar y ve cosas en las paredes. {b.nombre} huele la reserva y da con la causa: \"no se come lo que se guarda mojado\".",
        efectos: [
          { tipo: "pausa", a: "a", dias: 2, motivo: "Baila y ve cosas" },
          { tipo: "animo", a: "otros", etiqueta: "Vio bailar a {a.nombre} sin parar", valor: -3, dias: 4 },
          { tipo: "experiencia", a: "b", oficio: "medicina", xp: 80 },
          { tipo: "bandera", nombre: "regla_grano_seco", valor: true },
        ],
        cronica: "El grano mojado hizo bailar a {a.nombre}; {b.nombre} halló la causa y nació la regla del grano seco.",
        importancia: 2,
        tono: "miedo",
        mito: "el grano mojado guarda un espíritu que hace bailar a quien lo come",
      },
      {
        id: "baile",
        requiere: [{ si: { respuesta: "nada" }, t: "Se siguió comiendo de lo viejo." }],
        gravedad: "mala",
        danio: true,
        titulo: "El grano que hace bailar",
        texto: "{a.nombre} baila dos días sin poder parar y dice ver gente en las paredes. Nadie sabe por qué; algunos dicen que es un castigo.",
        efectos: [
          { tipo: "pausa", a: "a", dias: 2, motivo: "Baila y ve cosas" },
          { tipo: "animo", a: "otros", etiqueta: "Vio bailar a {a.nombre} sin parar", valor: -4, dias: 4 },
        ],
        cronica: "El grano mojado hizo bailar a {a.nombre} dos días y nadie supo por qué.",
        importancia: 2,
        tono: "miedo",
        mito: "el grano mojado guarda un espíritu que hace bailar a quien lo come",
      },
    ],
  },
  {
    id: "oyen_pasos",
    nombre: "Los que oyen pasos",
    familia: "social",
    grado: "raro",
    eras: [2],
    tasa: 35,
    causas: [{ si: { c: { m: "poblacion", op: ">=", v: 12 } }, t: "La colonia ya es de {v}: no todos se conocen bien." }],
    lugar: "boca",
    lugarTexto: "Dicen que los pasos se oyen cerca de la entrada.",
    actores: [
      { rol: "a", filtro: { ...ADULTO, animo: { op: "<", v: -20 } }, t: "{a.nombre} anda muy triste." },
      { rol: "b", filtro: { ...ADULTO, rasgo: { id: "empatia", es: "alto" }, relacion: { con: "a", tipo: "cualquiera" } }, t: "{b.nombre}, muy compasivo, le cree todo." },
      { rol: "c", filtro: { ...ADULTO, relacion: { con: "a", tipo: "rencor" } }, t: "Entre {a.nombre} y {c.nombre} hay rencor." },
    ],
    desenlaces: [
      {
        id: "acusan",
        gravedad: "mala",
        titulo: "Los que oyen pasos",
        texto: "{a.nombre} y {b.nombre} juran que alguien les roba de noche: oyen pasos, falta comida. Los dos señalan a {c.nombre}. ¿Qué se hace?",
        opciones: [
          {
            texto: "Poner guardia una noche",
            efectos: [{ tipo: "animo", a: "a", etiqueta: "La guardia no vio a nadie", valor: 3, dias: 4 }],
            resultado: "La guardia no ve a nadie; {a.nombre} y {b.nombre} se calman.",
            cronica: "Se puso guardia una noche y no se vio a nadie; {a.nombre} y {b.nombre} se calmaron.",
          },
          {
            texto: "Separarlos unos días",
            efectos: [
              { tipo: "pausa", a: "a", dias: 2, motivo: "Descansa lejos de todos" },
              { tipo: "animo", a: "a", etiqueta: "Lo apartaron unos días", valor: 2, dias: 4 },
            ],
            resultado: "{a.nombre} descansa apartado y deja de oír pasos.",
            cronica: "Se apartó a {a.nombre} unos días y dejó de oír pasos.",
          },
          {
            texto: "Castigar a {c.nombre}",
            efectos: [
              { tipo: "relacion", a: "c", b: "a", cambio: -30 },
              { tipo: "animo", a: "c", etiqueta: "Lo castigaron sin pruebas", valor: -10, dias: 12 },
              { tipo: "rz_gancho", k: "castigo_injusto" },
            ],
            resultado: "Se castiga a {c.nombre}. Los pasos se siguen oyendo.",
            cronica: "Se castigó a {c.nombre} sin pruebas, y los pasos se siguieron oyendo.",
          },
        ],
        cronica: "{a.nombre} y {b.nombre} oyeron pasos de noche y culparon a {c.nombre}.",
        importancia: 2,
        tono: "miedo",
        mito: "hay pasos que solo oyen los que están tristes",
      },
    ],
  },
];

/** El catálogo entero: el primer lote (aquí) y el segundo (rarezas2.ts). El orden decide la tajada del día de cada uno. */
export const RAREZAS: readonly Detonante[] = [...TRAMO1, ...RAREZAS_TRAMO2, ...RAREZAS_CRIATURAS]; // 8e (C5): las criaturas al final

export const RAREZA_DE: ReadonlyMap<string, Detonante> = new Map(RAREZAS.map((d) => [d.id, d]));

/** Palabras de la probabilidad para la línea de rareza ("Algo así pasa una vez cada 40 años en un lugar como este"). */
export const ANIOS_REDONDOS = [5, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 300, 500] as const;

export const SELLO = {
  buena: "✦ Buena suerte: la causa estaba, pero pudo no pasar.",
  mala: "✖ Mala suerte: la causa estaba, pero pudo no pasar.",
  visto: "Se veía venir: la causa pesaba mucho.",
} as const;

/**
 * El testigo (DREV-01, decisión del 19-12-2026): quién de los suyos vio el suceso. Es una pieza más (causa × lugar ×
 * persona × testigo × desenlace): va al final de la crónica y de la carta ("Lo vio Ada, su hija.") y el suceso entra en
 * la biografía del testigo. `nadie`: peso de que nadie lo viera frente a cada candidato.
 */
export const TESTIGO = {
  nadie: 1,
  /** La carta no pasa de su límite de texto: si no cabe, el testigo queda solo en la crónica. */
  textoMax: 230,
  frase: (nombre: string, rel: string) => `Lo vio ${nombre}, ${rel}.`,
  rel: {
    pareja: (_f: boolean) => "su pareja",
    hijo: (f: boolean) => (f ? "su hija" : "su hijo"),
    padre: (f: boolean) => (f ? "su madre" : "su padre"),
    hermano: (f: boolean) => (f ? "su hermana" : "su hermano"),
    familia: (_f: boolean) => "de su familia",
    amigo: (f: boolean) => (f ? "su amiga" : "su amigo"),
    rencor: (_f: boolean, protagonistaFem: boolean) => `que no ${protagonistaFem ? "la" : "lo"} quiere bien`,
  },
} as const;
