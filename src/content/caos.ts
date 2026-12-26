/**
 * Las cadenas entre sistemas (apartado D de "Un juego desquiciado"; docs/diseno.md, "Las cadenas entre sistemas", y la
 * decisión "2026-12-24 · Cadenas entre sistemas" en docs/decisiones.md). Los números de cada dificultad (por su id
 * interno: "caotico" es el Desquiciado) y los textos. Solo datos: lo importa src/core/caos.
 */
import { cuantos, enLetras } from "./voz";
import type { DificultadId } from "./dificultad";

export interface CaosDif {
  /** D1: el fuego se propaga por lo que arde (sin esto, la hoguera quema sus ocho vecinas como siempre). */
  fuego: boolean;
  /** % de que una casilla encendida prenda a una vecina que arde, por hora. */
  propagaPct: number;
  /** Viento (0..3) desde el que la llama salta dos casillas a favor del viento. */
  vientoSalta: number;
  /** % de prender lo que arde justo encima (z − 1). */
  arribaPct: number;
  /** ‰ por hora de que una hoguera encendida prenda lo que arde pegado (leña, cama, mueble, repisa, despensa). */
  chispaPermille: number;
  /** Horas que arde cada casilla. */
  ardeHoras: number;
  /** % de que una tanda de agua de quien va a apagar (odre, cántaro o charca) apague su casilla (0 = nadie va a apagar). */
  apagaPct: number;
  /** Cuántos van a apagar a la vez como mucho (trabajo de apagar, Ficha 19b). */
  apagadores: number;
  /** Ticks de trabajo de una tanda de agua (a velocidad 100 %; con cántaro, la mitad). */
  apagaTicks: number;
  /** % de las tandas que dejan una quemadura leve a quien apaga (una por incendio). */
  apagaQuemaPct: number;
  /** Humo que suma cada casilla encendida bajo tierra a su cuarto, por hora. */
  humoIncendio: number;
  /** Humo del cuarto desde el que ahoga (mata) a quien duerme; 0 = nunca (la herida grave sigue con su fiebre). */
  humoMata: number;
  /** % de lo crudo de la despensa que se quema cuando el fuego llega a ella. */
  despensaQuemaPct: number;

  /** D2: % de las rabietas que hacen algo al mundo (0 = solo gritan, como antes). */
  rabietaPct: number;
  /** % de los golpes de una rabieta que dejan herida grave. */
  golpeGravePct: number;
  /** % de que la rabieta de quien cumple la furia sea la furia (0 = no hay furia). */
  furiaPct: number;
  /** % de que el golpe de la furia mate en el acto (solo en el desquiciado). */
  furiaMataPct: number;

  /** D3: días seguidos con agua a 2 casillas de la despensa hasta que se pudre (0 = no). */
  podridaDias: number;
  /** % de lo crudo que se pudre de golpe. */
  podridaPct: number;
  /** Días que dura el olor. */
  olorDias: number;

  /** D5: generosidad (0..100) desde la que nadie roba (roba quien tiene menos o igual); −1 = no hay robo. */
  roboGenerosidad: number;
  /** % por día de que alguien que cumple robe. */
  roboPct: number;

  /** D8: sueltos como mucho (0 = las crías del corral lleno no nacen). */
  sueltosMax: number;
  /** Estaciones en que crían los sueltos y nace la cría suelta (0 primavera … 3 invierno). */
  sueltosEstaciones: readonly number[];
  /** Sueltos por ración diaria que comen de la despensa (1 = uno por ración; 2 = una cada dos). */
  sueltosPorRacion: number;
}

const NADA: CaosDif = {
  fuego: false, propagaPct: 0, vientoSalta: 99, arribaPct: 0, chispaPermille: 0, ardeHoras: 3, apagaPct: 0, apagadores: 0, apagaTicks: 30, apagaQuemaPct: 0, humoIncendio: 0, humoMata: 0, despensaQuemaPct: 0,
  rabietaPct: 0, golpeGravePct: 0, furiaPct: 0, furiaMataPct: 0,
  podridaDias: 0, podridaPct: 0, olorDias: 0,
  roboGenerosidad: -1, roboPct: 0,
  sueltosMax: 0, sueltosEstaciones: [], sueltosPorRacion: 2,
};

export const CAOS: Readonly<Record<DificultadId, CaosDif>> = {
  calmo: NADA,
  clasico: {
    fuego: true, propagaPct: 40, vientoSalta: 2, arribaPct: 20, chispaPermille: 2, ardeHoras: 3, apagaPct: 60, apagadores: 3, apagaTicks: 30, apagaQuemaPct: 20, humoIncendio: 8, humoMata: 0, despensaQuemaPct: 30,
    rabietaPct: 70, golpeGravePct: 10, furiaPct: 30, furiaMataPct: 0,
    podridaDias: 3, podridaPct: 10, olorDias: 5,
    roboGenerosidad: 30, roboPct: 30,
    sueltosMax: 10, sueltosEstaciones: [0], sueltosPorRacion: 2,
  },
  caotico: {
    fuego: true, propagaPct: 60, vientoSalta: 1, arribaPct: 35, chispaPermille: 5, ardeHoras: 4, apagaPct: 45, apagadores: 2, apagaTicks: 40, apagaQuemaPct: 35, humoIncendio: 12, humoMata: 90, despensaQuemaPct: 50,
    rabietaPct: 100, golpeGravePct: 25, furiaPct: 70, furiaMataPct: 35,
    podridaDias: 2, podridaPct: 25, olorDias: 8,
    roboGenerosidad: 45, roboPct: 60,
    sueltosMax: 24, sueltosEstaciones: [0, 2], sueltosPorRacion: 1,
  },
};

/** Lo que pide la furia en quien entra en rabieta: cólera, estrés (0..100) y opinión del odiado. */
export const FURIA = { colera: 70, estres: 90, odio: -40 } as const;
/** Hasta dónde mira la rabieta lo que tiene a mano (casillas, mismo nivel). */
export const RABIETA_R = { pieza: 3, golpe: 2, bancal: 5, corral: 6, testigo: 6 } as const;
/** Escasez para el robo: comida por boca por debajo de esto. Hambre (0..255) desde la que roba. Lo que se lleva como mucho. */
export const ROBO = { porBoca: 2, hambre: 120, max: 6 } as const;

// ------------------------------------------------------------------ textos

const lista = (xs: readonly string[]): string => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);
const plural = (n: number, uno: string, varios: string): string => `${n} ${n === 1 ? uno : varios}`;

export const CAOS_TEXTO = {
  lista,
  plural,
  rumbo: ["el este", "el sureste", "el sur", "el suroeste", "el oeste", "el noroeste", "el norte", "el noreste"] as const,
  viento: ["sin viento", "con brisa", "con viento", "con viento fuerte"] as const,
  fuego: {
    que: {
      huerto: "el huerto",
      hongos: "los hongos",
      lena: "el montón de leña",
      cama: "un jergón",
      mueble: "un mueble de madera",
      repisa: "la repisa",
      despensa: "la despensa",
      sala: "una pieza de madera de una sala",
    } as Record<string, string>,
    empieza: (que: string) => `¡Fuego en ${que}!`,
    empiezaTexto: (que: string, donde: string, viento: string) =>
      `Prendió ${que}${donde ? ` ${donde}` : ""}. El fuego va por lo que arde: huerto, hongos, leña, camas, muebles y la despensa. ${viento}. Lo apaga quien tenga agua a mano.`,
    chispaCausa: (que: string) => `La hoguera estaba pegada a ${que} y soltó chispas.`,
    hogueraCausa: "La hoguera estaba pegada a hongos o a un huerto y soltó chispas.",
    vientoCausa: (v: string, r: string) => `Hoy sopla ${v} hacia ${r}: la llama salta a favor del viento.`,
    fin: "El fuego se apagó",
    finTexto: (quemado: string, heridos: string, apago: string) =>
      `Se quemó ${quemado || "poco"}.${heridos ? ` ${heridos}` : ""}${apago ? ` ${apago}` : " Se apagó solo: no le quedó qué quemar."} La ceniza va a la cama de los bancales.`,
    apago: (quien: string, con: string) => `Lo apagó ${quien} con ${con}.`,
    conCharca: "agua de la charca",
    conOdre: "el agua de su odre",
    conCantaro: "un cántaro de la charca",
    apagaron: (quienes: string, con: string) => `Lo apagaron ${quienes} con ${con}.`,
    quemoApagando: (n: string) => `${n} se quemó apagando el fuego.`,
    quemoApagandoOrigen: "Se quemó apagando el fuego.",
    atrapado: (n: string) => `${n} quedó atrapado junto a la llama.`,
    atrapadoOrigen: "Quedó atrapado junto a la llama.",
    dejaron: (quienes: string, varios: boolean) => `${quienes} ${varios ? "dejaron" : "dejó"} lo que hacía${varios ? "n" : ""}: estaba junto al fuego.`,
    vaApagar: "Va a apagar el fuego",
    apaga: "Apaga el fuego",
    llegoA: (que: string) => `La llama llegó a ${que}.`,
    subio: "Subió al nivel de arriba por lo que ardía encima.",
    humo: (cuarto: string) => `El humo del incendio llenó ${cuarto}.`,
    herido: (n: string, dormia: boolean) => `${n} ${dormia ? "dormía en el humo y salió malherido" : "respiró el humo y salió herido"}.`,
    heridoOrigen: (dormia: boolean) => (dormia ? "Lo ahogó el humo del incendio mientras dormía." : "Respiró el humo del incendio."),
    quemado: (n: string) => `${n} se quemó junto a la llama.`,
    ahogado: (n: string) => `${n} murió ahogado por el humo mientras dormía.`,
    ahogadoPorque: (cuarto: string, empezo: string) => `Dormía en ${cuarto} cuando el humo del incendio lo llenó. ${empezo}`,
    cronica: (empezo: string, quemado: string) => `Hubo un incendio: empezó en ${empezo} y quemó ${quemado || "poco"}.`,
    // Sin cifras del sistema en lo narrado (voz.test): las cuentas van en letras con `cuantos` y `enLetras`.
    leña: (n: number) => (n === 1 ? "un poco de leña" : `${enLetras(n)} de leña`),
    comida: (n: number) => (n === 1 ? "un poco de comida" : `${enLetras(n)} de comida`),
    camas: (n: number) => cuantos(n, "jergón", "jergones"),
    muebles: (n: number) => cuantos(n, "mueble", "muebles"),
    piezas: (n: number) => cuantos(n, "pieza de la repisa", "piezas de la repisa", true),
    huerto: (n: number) => cuantos(n, "casilla de huerto", "casillas de huerto", true),
    hongos: (n: number) => cuantos(n, "casilla de hongos", "casillas de hongos", true),
  },
  crisis: {
    rompe: (n: string, pieza: string) => `${n}, en plena rabieta, rompió ${pieza}.`,
    pega: (n: string, otro: string) => `${n}, en plena rabieta, le pegó a ${otro}.`,
    pisa: (n: string) => `${n}, en plena rabieta, pisoteó un bancal: perdió la mitad de lo crecido.`,
    corral: (n: string, criado: string) => `${n}, en plena rabieta, abrió el corral: ${criado} se fue.`,
    origenGolpe: (n: string) => `Lo golpeó ${n} en una rabieta.`,
    rotaTitulo: (pieza: string) => `Rompió ${pieza}`,
    rotaTexto: (n: string, pieza: string, autor: string) =>
      `${n} estaba en plena rabieta y rompió ${pieza}${autor ? `, la obra de ${autor}: le duele como una pérdida` : ""}.`,
    graveTitulo: (n: string) => `${n} quedó malherido`,
    graveTexto: (quien: string, otro: string) => `${quien}, en plena rabieta, golpeó a ${otro} y lo dejó malherido. Si la herida se complica, la fiebre avisa.`,
    rabietaCausa: (n: string, pesa: string) => `${n} estaba en rabieta${pesa ? `: lo que más le pesaba, ${pesa}` : ""}.`,
    estaba: (otro: string) => `${otro} estaba a su lado.`,
    nocheTitulo: (cosa: string) => `La noche de las ${cosa} rotas`,
    noche: (cosa: string, n: number) => `La noche de las ${cosa} rotas: las rabietas rompieron ${n} piezas en un día.`,
    furiaTitulo: (n: string) => `La furia de ${n}`,
    furiaTexto: (n: string, otro: string) => `${n} perdió el juicio y va a buscar a ${otro}. Sepáralos o deja que pase: la furia dura medio día.`,
    furiaCausa: (n: string, otro: string, _op: number) => `${n} tiene mal genio, estaba al borde y no soporta a ${otro}.`,
    furiaGolpe: (n: string, otro: string) => `${n}, en su furia, alcanzó a ${otro} y lo dejó malherido.`,
    furiaOrigen: (n: string) => `Lo golpeó ${n} en su furia.`,
    furiaMata: (n: string, otro: string) => `${n}, en su furia, mató a ${otro}.`,
    furiaMataPorque: (n: string) => `Lo mató ${n} en su furia: lo odiaba y estaba fuera de sí.`,
    furiaNada: (n: string, otro: string) => `A ${n} se le pasó la furia sin alcanzar a ${otro}.`,
    cronicaFuria: (n: string, otro: string, mato: boolean) => `${n}, en su furia, ${mato ? "mató" : "hirió de gravedad"} a ${otro}.`,
  },
  comida: {
    titulo: "Se pudrió la comida de la despensa",
    texto: (n: number, dias: number, bestia: string) =>
      `Se pudrieron ${n} de comida: la despensa lleva ${dias} días con agua a dos casillas. El olor llama a las moscas de los bancales${bestia ? ` y ${bestia}` : ""}. Muevan los estantes lejos del agua.`,
    causa: (dias: number) => `La despensa tiene agua a dos casillas: ${dias} días de humedad pudrieron lo crudo.`,
    moscas: "Lo podrido va a los bancales: sube la mosquilla.",
    bestiaHozador: "un hozador que sale de la grieta a comer",
    bestiaGarron: "un garrón hambriento",
    escarchon: "El escarchón huele lo podrido.",
    come: (n: number, quien: string) => `${quien} se comió ${n} de la despensa.`,
    tarjeta: (dias: number) => `Huele a podrido: ${dias === 1 ? "un día más" : `${dias} días más`}.`,
    cronica: (n: number) => `Se pudrieron ${n} de comida en la despensa húmeda y el olor trajo bichos.`,
  },
  robo: {
    titulo: (n: string) => `${n} robó de la despensa`,
    texto: (n: string, cuanto: number, testigo: string) =>
      `${n} tenía hambre y se llevó ${cuanto} ${cuanto === 1 ? "ración" : "raciones"} de la despensa común${testigo ? `; lo vio ${testigo}` : ""}. La colonia lo sabe. ¿Qué hacen con ${n}?`,
    causa: (porBoca: string, _gen: number) => `Hay ${porBoca} de comida por boca y le cuesta compartir: el hambre pudo más.`,
    opciones: ["Perdonarlo", "Castigarlo"] as const,
    perdonado: (n: string) => `Perdonaron a ${n}; los avaros se lo guardan.`,
    castigado: (n: string) => `Castigaron a ${n}: una semana con la vergüenza.`,
    cronica: (n: string, cuanto: number) => `${n} robó ${cuantos(cuanto, "ración", "raciones", true)} de la despensa en tiempo de hambre.`,
  },
  sueltos: {
    titulo: "Las crías nacen sueltas",
    texto: (cria: string, sp: string) =>
      `El corral ya tiene seis criados: ${cria} nació suelta y se queda por aquí. Los sueltos se cruzan y comen de la despensa; cazarlos (política de caza de ${sp}) los frena.`,
    causa: "Nadie los aparta ni los castra, y el corral está lleno.",
    estacion: (n: number, come: number) => `Hay ${plural(n, "animal suelto", "animales sueltos")}: comen ${come} de la despensa por día.`,
    cronica: (sp: string) => `Las ${sp} criadas empezaron a nacer sueltas: el corral estaba lleno.`,
  },
};
