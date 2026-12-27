/**
 * La guerra, parte 1: "Batalla de verdad en tu casa" (2026-12-26; decisión en docs/decisiones.md, anexo técnico de "La
 * guerra"). Los números del motor de batalla (`src/core/batalla/`). Los marcados [M] son puntos de partida del anexo
 * (medidos en la maqueta), para ajustar midiendo. El golpe, su grado y la herida NO están aquí: son los de
 * `guerra/formula.ts` (`fuerzaLuchador`, `gradoDe`, `herida`, `bajaDe`, `aguanteInicial`, `cede`), los de siempre.
 */
import type { DificultadId } from "./dificultad";

export const BATALLA = {
  /** Cada cuántos ticks se pega (todo golpe, aliento y ánimo pasa en el pulso). [M] */
  pulso: 10,
  /** Ticks por casilla. [M] */
  paso: 5,
  /**
   * Parte 2: nuestra fila cerrada anda más lento (ticks por casilla) cuando tiene al enemigo a `cierraDist` casillas o
   * menos (lejos marcha en columna, al paso de siempre). Con el mismo reloj de pasos: da 5 de cada 8. La de ellos, con la parte 3. [M]
   */
  pasoCerrada: 8,
  cierraDist: 8,
  /**
   * Un golpe por pulso con probabilidad fuerza × 1000 / golpeDiv (por mil). golpeDiv = `FORMULA.golpeCada` × pulsos por
   * hora (5): con todos trabados da los mismos golpes por hora que el lance de antes.
   */
  golpeDiv: 750,
  /** La guerra, parte 8: cuánto pesa cada punto de metal de la era de quien pega (y de armadura de quien recibe), en %. [M] */
  eraMetalPct: 5,
  /** Tope de la probabilidad de un golpe por pulso (por mil). */
  golpeTope: 900,
  /** Por la espalda o el costado (según el rumbo de su escuadra), y a quien huye. % [M] */
  flancoPct: 200,
  huyePct: 220,
  /** Fila cerrada: % de defensa por compañero pegado, hasta `vecinosMax`. [M] */
  vecinoPct: 15,
  vecinosMax: 2,
  /** Aliento 0..100: baja peleando, sube descansando; pega a (60 + 40 × aliento / 100) %. [M] */
  alientoBaja: 2,
  alientoSube: 3,
  /** Ánimo de la escuadra (en la escala del aguante de la fórmula: se rompe con `cede`). */
  cabo: 18,
  vecinoRompe: 14,
  vecinoRompeDist: 14,
  /** Sin enemigos a 4 casillas, sube este tanto por pulso (hasta el inicial). */
  respira: 2,
  respiraDist: 4,
  /** Ayudar al vecino: una escuadra libre a 9 o menos de otra suya que pelea va a ayudar (regla que no se salta). */
  ayudaDist: 9,
  /** A cuántas casillas va por un enemigo la escuadra que aguanta. */
  alcanceQuieta: 3,
  /** Tope de una batalla (desde que empieza) y del asalto a una puerta en pie, en ticks. */
  topeTicks: 900,
  puertaTicks: 100,
  /** Sin un golpe en tanto rato (o sin llegar a tocarse), se apartan: el choque queda parejo, como el lance sin golpes de antes. */
  calmaTicks: 150,
  sinContactoTicks: 400,
  /** Daño a la puerta por pulso: fuerza de los de ellos a 2 casillas de la puerta / este número (= fuerza / 20 por hora). */
  puertaDiv: 100,
  /** Unidades por lado como mucho; el resto de ellos espera en el campamento y entra cuando cae uno. */
  maxLado: 64,
  /** Escuadras: tamaño y cuántas como mucho (las nuestras; diseño: hasta 5 estandartes). */
  escuadraMax: 8,
  escuadrasNuestras: 5,
  /** Radio de la caja de la batalla (casillas) alrededor de su centro. */
  radio: 24,
  /** Ticks que dura el efecto de una trampa (un lance de antes). */
  trampaTicks: 50,
  // ---------------------------------------------------------------- parte 2: escuadras con el dedo
  /** La lanza pega desde la segunda fila (a 2 casillas, con la del medio libre de roca), a este %. [M] */
  lanzaPct: 80,
  /** La honda tira a `hondaAlcance` casillas (en su nivel, con la vista libre), un pulso de cada `hondaCada`, a este %. [M] */
  hondaAlcance: 6,
  hondaCada: 2,
  hondaPct: 60,
  /** La fila cerrada contra las piedras: su defensa × este % (los escudos juntos las paran). [M] */
  piedrasFilaPct: 160,
  /** Hostigar: los honderos se apartan si el enemigo está a tantas casillas o menos. [M] */
  hostigaDist: 3,
  /** El plan de los cabos en el campo: los honderos se paran tantas casillas detrás del puesto de los nuestros. [M] */
  hondaAtras: 3,
  /** Golpe (fila suelta que carga): su golpe × este %, sin la defensa de la fila. [M] */
  golpePct: 115,
  /** La primera vez que pega una escuadra que esperaba escondida: la de ellos pierde tanto ánimo. [M] */
  sorpresa: 30,
  /** Puntos de una ruta (la flecha, ya simplificada) y a cuántas casillas cuenta como llegado a cada punto. */
  rutaMax: 12,
  llegaDist: 2,
  // ---------------------------------------------------------------- parte 4: romper, cavar y quemar
  /**
   * Romper muros (Clásico y Desquiciado): los de ellos que no tienen camino hasta los nuestros (o hasta la boca o la
   * puerta) van por el muro que más los acerca y lo golpean. Cada paso suman su fuerza en ese muro; cada `muroDiv` de
   * fuerza junta le quita 1 de aguante (con tres golpeando, un muro de 40 cae en unas 4 horas). Cruzar un muro cuesta
   * en su campo lo que `muroCosto` casillas: prefieren rodear por poco antes que romper. [M]
   */
  muroDiv: 100,
  muroCosto: 8,
  /** Muros que entran en la batalla como mucho (los más cercanos a su centro). */
  murosMax: 256,
} as const;

/** Papel de una escuadra (diseño: escudos, lanzas, honderos, golpe; zapadores y cuidadores en la parte 4). */
export const enum Papel {
  Escudos = 0,
  Lanzas = 1,
  Honderos = 2,
  Golpe = 3,
  /** "Organizar en paz": tapan la puerta mientras la golpean. */
  Zapadores = 4,
  /** "Organizar en paz": se quedan atrás y sacan a los caídos. */
  Cuidadores = 5,
}
/** Cómo pelea una escuadra (las cuatro opciones del estandarte). */
export const enum Modo {
  Aguantar = 0,
  Empujar = 1,
  Hostigar = 2,
  Volver = 3,
}
/** Arma propia de una unidad para el motor: la lanza llega a la segunda fila, la honda tira de lejos. */
export const enum Tiro {
  Mano = 0,
  Lanza = 1,
  Honda = 2,
}

/** Lo que cambia por modo (diseño "La guerra", tabla "Según el modo"; decisión 2 aceptada por David). */
export interface BatallaDif {
  /** ¿Rompen lo nuestro? En Calmo no: la puerta o la barricada aguantan (calmo es el refugio). */
  rompe: boolean;
  /**
   * Parte 2: con cuántos caídos (% de la escuadra) vuelven solas nuestras escuadras si el jugador no lo cambia (el valor
   * que ponen los cabos). 100 = hasta que se rompan, como en la parte 1. En Calmo, con la mitad: es el refugio.
   */
  vuelveCabo: number;
  /** Parte 4: aguante de cada casilla de muro (en la escala de la puerta; 0 en Calmo: no rompen nada tuyo). [M] */
  muro: number;
}
export const BATALLA_DIF: Readonly<Record<DificultadId, BatallaDif>> = {
  calmo: { rompe: false, vuelveCabo: 50, muro: 0 },
  clasico: { rompe: true, vuelveCabo: 100, muro: 40 },
  caotico: { rompe: true, vuelveCabo: 100, muro: 30 },
};

export const BATALLA_TX = {
  /** La primera causa del choque: dónde es la batalla. */
  donde: { campo: "Se pelea en el campo, frente a la boca", boca: "Se pelea al pie de la boca", puerta: "Golpean la puerta de la boca" } as Record<string, string>,
  nuestrosHuyen: "Una de nuestras filas se rompió y corre adentro.",
  // Parte 2: las escuadras, sus papeles, el plan de los cabos y las órdenes (con la razón cuando no se cumplen).
  papel: ["Escudos", "Lanzas", "Honderos", "Golpe", "Zapadores", "Cuidadores"] as readonly string[],
  papelIcono: ["🛡", "🔱", "🪨", "🪓", "⛏", "🩹"] as readonly string[],
  modo: ["Aguantar", "Empujar", "Hostigar", "Volver"] as readonly string[],
  escuadra: (cabo: string) => `Escuadra de ${cabo}`,
  /** Lo que el cabo quiere hacer (la tarjeta lo muestra; con el plan de la postura). */
  proposito: (papel: number, modo: number, plan: number, ruta: boolean, espera: boolean): string => {
    if (espera) return "Esperan escondidos la señal";
    if (modo === 3) return "Vuelven adentro dando la cara";
    if (ruta) return modo === 1 ? "Van por el camino que marcaste y cargan" : "Van por el camino que marcaste y aguantan allí";
    if (papel === 5) return "Se quedan atrás y sacan a los caídos";
    if (papel === 4 && plan === 2) return "Tapan la puerta mientras la golpean";
    if (papel === 2) return modo === 2 ? "Tiran piedras desde atrás y se apartan si llegan" : "Tiran piedras desde donde están";
    if (plan === 0) return modo === 1 ? (papel === 1 ? "Salen detrás de los escudos y pinchan desde la segunda fila" : "Salen al paso y cargan") : "Aguantan en el campo";
    if (plan === 2) return "Esperan detrás de la puerta";
    return papel === 1 ? "Pinchan desde la segunda fila al pie de la boca" : "Tapan el pie de la boca";
  },
  planCabos: (n: number, honderos: number) =>
    `Los cabos arman ${n === 1 ? "una escuadra" : `${n} escuadras`}${honderos ? ` (${honderos === 1 ? "una de honderos atrás" : `${honderos} de honderos atrás`})` : ""}: arrastra un estandarte para mandarla por otro camino.`,
  repliega: (cabo: string, caidos: number) => `La escuadra de ${cabo} vuelve: ${caidos === 1 ? "cayó uno" : `cayeron ${caidos}`}, lo que aceptaban.`,
  sorpresa: (cabo: string) => `La escuadra de ${cabo} salió de donde esperaba y los tomó por sorpresa.`,
  causaHonda: (n: number) => `${n} con honda tiran desde atrás`,
  causaLanza: (n: number) => `${n} con lanza pinchan desde la segunda fila`,
  // Razones de una orden que no se cumple (a la vista, sin castigo).
  noBatalla: "Esa pelea ya terminó.",
  noEscuadra: "Esa escuadra ya no está en la pelea.",
  rotos: "Están rotos: corren y no oyen órdenes.",
  nadie: "De esa escuadra no queda nadie en pie.",
  roca: "Por ahí no se pasa: es roca.",
  lejos: "Eso queda lejos de la pelea.",
  soloHonda: "Hostigar es de los honderos.",
  sinHondas: "No tienen hondas: hace falta que la mitad lleve una.",
  llena: "Esa escuadra ya tiene ocho.",
  nadieEspera: "Nadie espera la señal.",
  // Parte 4: romper muros (en pasado y con su causa).
  muroCae: (quienes: string, lado: string) => `${quienes} rompieron el muro ${lado}: no tenían otro camino hasta nosotros.`,
  causaMuro: "Rompieron un muro para pasar",
  muroOtraVez: (n: number) => (n === 1 ? "Marcaron el muro que rompieron para levantarlo de nuevo." : `Marcaron los ${n} muros que rompieron para levantarlos de nuevo.`),
} as const;

// ---------------------------------------------------------------- parte 3: el enemigo piensa

/**
 * La guerra, parte 3: "El enemigo piensa" (decisión en `docs/decisiones.md`). Los planes del jefe de una hueste (no los
 * de las bestias): mirar antes (exploradores), ir todos juntos por la entrada más débil que conocen, sujetar de frente
 * y entrar por el costado a la vez, abrir paso rompiendo lo cerrado, cercar o irse. Fingir y cansar son de la parte 7.
 * Parte 4 (solo Desquiciado): cavar un túnel junto a una boca cerrada que aguanta mucho y quemar lo que arde afuera.
 */
export const enum PlanE {
  Tantear = 0,
  Masa = 1,
  DosFrentes = 2,
  AbrirPaso = 3,
  Cercar = 4,
  Irse = 5,
  Cavar = 6,
  Quemar = 7,
  /** Parte 7 (jefes con carácter): fingir que huyen para sacarnos de la fila (solo en la batalla del campo). */
  Fingir = 8,
}

export const PENSAR = {
  /** Lo que ve uno de ellos en la superficie (casillas, con la vista libre): de día y de noche. [M] */
  vistaDia: 12,
  vistaNoche: 6,
  /** Los exploradores dan la vuelta a la colonia en dos anillos alrededor de la boca (casillas), un punto cada tantas horas. [M] */
  anillos: [10, 18] as readonly number[],
  explHoras: 2,
  /** A cuántas casillas de uno de los nuestros (de la guardia o reclutado) el explorador se ve visto y escapa sin mirar. */
  espantaDist: 3,
  /** Inercia: el plan de ahora vale un 15 % más. */
  inerciaPct: 115,
  /** Caídos en una entrada que pesan contra volver a ella (por cada uno). */
  caenPeso: 12,
  trampaPeso: 15,
  /** En la batalla del campo: la escuadra que rodea va a tantas casillas al costado de nuestra fila, y espera a las demás hasta tanto (ticks). [M] */
  flancoDist: 7,
  flancoEspera: 150,
  /** Cada cuántos ticks miran las escuadras de ellos en la batalla (la capa de escuadra del anexo). */
  escuadraCada: 25,
  /** Se van de la batalla con la mitad de los suyos caída y viéndonos al menos 3 por cada 2 de ellos. */
  irseCaidosPct: 50,
  irseRazonPct: 150,
  /** Un grito como mucho cada tantos ticks. */
  gritoCada: 60,
  /** Tope de decisiones que se guardan por hueste (lo que se lee después). */
  decisionesMax: 24,
  /**
   * Parte 4, cavar (Desquiciado): horas de pico para abrir un túnel de dos casillas (la boca nueva arriba y su pie
   * abajo) junto a una boca cerrada. Cavan con ruido (lo rápido): se oye desde la primera hora, y esa es la señal. [M]
   */
  cavaHoras: 6,
  /** Huertos que recuerdan haber visto para quemar (los primeros que vieron). */
  quemaMax: 4,
} as const;

/** Lo que cambia por modo (diseño, tabla "Según el modo": cambia la calidad, no la fuerza). */
export interface PensarDif {
  planes: readonly PlanE[];
  /** Exploradores que salen ("mira la mitad" en Calmo). */
  exploradores: number;
  /** Cada cuántos ticks vuelve a pensar el jefe. */
  reaccion: number;
  /** Años que recuerda el pueblo lo que contaron los que volvieron (0: solo esta guerra). */
  memoriaAnios: number;
  /**
   * Cuánto les cuesta irse mientras tengan comida (se resta a "irse"). En Desquiciado son tercos: encerrarse sigue siendo
   * peligroso (David, "Dos respuestas"), no se van solo por vernos muchos. [M]
   */
  terco: number;
}
export const PENSAR_DIF: Readonly<Record<DificultadId, PensarDif>> = {
  calmo: { planes: [PlanE.Tantear, PlanE.Masa, PlanE.Irse], exploradores: 1, reaccion: 300, memoriaAnios: 0, terco: 0 },
  clasico: { planes: [PlanE.Tantear, PlanE.Masa, PlanE.DosFrentes, PlanE.AbrirPaso, PlanE.Cercar, PlanE.Irse], exploradores: 2, reaccion: 150, memoriaAnios: 10, terco: 20 },
  caotico: { planes: [PlanE.Tantear, PlanE.Masa, PlanE.DosFrentes, PlanE.AbrirPaso, PlanE.Cercar, PlanE.Irse, PlanE.Cavar, PlanE.Quemar, PlanE.Fingir], exploradores: 3, reaccion: 80, memoriaAnios: 60, terco: 50 },
};

/** Lado de una boca respecto de la principal, en palabras ("del norte"). */
const LADO = ["del norte", "del noreste", "del este", "del sureste", "del sur", "del suroeste", "del oeste", "del noroeste"];

export const PENSAR_TX = {
  plan: ["mirar antes", "ir todos juntos", "sujetar de frente y rodear", "romper lo cerrado", "cercar", "irse", "cavar al lado", "quemar lo de afuera", "fingir que huyen"] as readonly string[],
  lado: (s: number) => (s < 0 ? "principal" : LADO[s & 7]),
  /** Lo que grita su jefe al cambiar de plan (solo si es verdad: se vuelve a evaluar contra lo que saben en ese tick). */
  grito: (jefe: string, plan: number, donde: string): string => {
    const g = [
      "«¡Den la vuelta y miren por dónde entrar!»",
      `«¡Todos juntos a la boca ${donde}!»`,
      "«¡Ustedes los sujetan; los demás, conmigo por el costado!»",
      `«¡A romper la boca ${donde}!»`,
      "«Nadie entra ni sale: que se coman las piedras.»",
      "«¡Nos vamos! Esto no vale lo que cuesta.»",
      `«¡Esa puerta no cede: piquen al lado de la boca ${donde}!»`,
      "«¡Fuego a sus huertos! Que tengan hambre adentro.»",
      "«¡Atrás, atrás!»",
    ][plan];
    return `${jefe} grita: ${g}`;
  },
  gritoAgrupan: (jefe: string) => `${jefe} grita: «¡Ahora, todos a la vez!»`,
  gritoVuelven: (jefe: string) => `${jefe} grita: «¡A las tiendas!» Los suyos se retiran sin romperse.`,
  espantado: (quienes: string) => `Uno de ${quienes} rondaba mirando y escapó al vernos.`,
  /** Las razones (dos por decisión, con su puntaje real; la carta de después las dice). */
  razon: {
    sinMirar: (n: number) => `no habían mirado ${n === 1 ? "un lado" : `${n} lados`} de la colonia`,
    abierta: (d: string) => `vieron abierta la boca ${d}`,
    floja: (d: string, hp: number, max: number) => `la boca ${d} se veía floja (${hp} de ${max})`,
    caen: (d: string, n: number) => `en la boca ${d} les cayeron ${n}`,
    trampa: (d: string) => `en la boca ${d} les saltó una trampa`,
    comida: (h: number) => (h <= 0 ? "no les quedaba comida" : `les quedaba comida para ${Math.max(1, Math.round(h / 24))} ${Math.round(h / 24) <= 1 ? "día" : "días"}`),
    pocos: (nos: number, ellos: number) => `nos vieron ${nos} contra sus ${ellos}`,
    muchos: (nos: number, ellos: number) => `eran ${ellos} y solo vieron ${nos} de los nuestros`,
    cierra: "sabían que solemos cerrar la boca",
    sale: "sabían que solemos salir al paso",
    noRompen: "no podían romper lo cerrado",
    paciencia: "su jefe es paciente",
    nada: "no veían otra cosa que hacer",
    dura: (d: string, hp: number, max: number) => `la boca ${d} aguantaba mucho (${hp} de ${max})`,
    tapiada: (d: string) => `la boca ${d} estaba tapiada con muros`,
    huerto: "vieron huertos afuera, al alcance del fuego",
    encerrados: "nos vieron encerrados",
  },
  /** Lo que se lee después: por qué lo hicieron y en qué se equivocaron (solo lo que nosotros podemos saber). */
  despues: (quienes: string, hechos: string[], errores: string[]): string =>
    `Lo que hicieron ${quienes}: ${hechos.join("; ")}.${errores.length ? ` ${errores.join(" ")}` : ""}`,
  hecho: (plan: number, r: string) =>
    `${["miraron alrededor", "fueron todos juntos", "nos sujetaron de frente y rodearon", "rompieron lo cerrado", "nos cercaron", "se fueron", "cavaron un túnel", "quemaron lo de afuera", "fingieron que huían"][plan]} porque ${r}`,
  // Parte 4: cavar y quemar (en pasado y con su causa; el ruido del pico es la señal).
  cavan: (quienes: string, d: string) => `Se oyó picar la roca junto a la boca ${d}: ${quienes} empezaron a cavar para entrar.`,
  cavaron: (quienes: string, d: string) => `${quienes} abrieron un túnel junto a la boca ${d}, porque la puerta no cedía, y entraron por ahí.`,
  noCavan: (quienes: string, d: string, ninos = false) =>
    `${quienes} dejaron de cavar junto a la boca ${d}: ${ninos ? "debajo se oían nuestros niños" : "dieron con agua o con roca labrada"}.`,
  quemaCausa: (quienes: string) => `${quienes} le prendieron fuego para que pasáramos hambre adentro.`,
  noSabian: (d: string) => `No sabían de la boca ${d}.`,
  noSabianTrampa: (t: string) => `No sabían de ${t}.`,
  recuerdan: (quienes: string) => `${quienes} recuerdan la última guerra: vienen sabiendo por dónde entrar.`,
} as const;

/**
 * La guerra, parte 7: "Jefes con carácter y memoria" (decisión en `docs/decisiones.md`; diseño "La guerra", parte 7).
 * Cada hueste de un clan viene con su jefe: nombre en la lengua de su pueblo y un carácter que sale de su gente (la
 * cultura del clan) y de su historia (lo que su pueblo ya perdió contra nosotros). El carácter NUNCA cambia por lo que
 * pase (no hay jefes que asciendan ni rencores con una persona nuestra): lo que el jefe aprende son lecciones sobre
 * planes que le fallaron, y se acuerda de sus derrotas, solo si vuelve vivo a contarlo.
 */
export const enum Caracter {
  Arrojado = 0,
  Paciente = 1,
  Astuto = 2,
}

export const JEFES = {
  /** Peso de cada carácter al nacer el jefe (sobre 100 + lo que suma su pueblo). */
  pesoBase: 30,
  /** El rasgo que da el carácter va de `domina` a 100; los otros dos de esos tres, de 10 a 10 + `resto`. */
  domina: 70,
  resto: 50,
  /** Lo que su pueblo ya perdió contra nosotros (caídos que recuerda) empuja a elegir un jefe paciente: tantos puntos por caído, con tope. */
  caidoPaciente: 3,
  caidoTope: 30,
  /**
   * Cuánto pesa el carácter en cada plan (orden de `PlanE`: mirar, todos juntos, rodear, romper, cercar, irse, cavar,
   * quemar, fingir). Se suma al puntaje del plan: es lo que hace legible al jefe (el arrojado no espera, el paciente
   * cerca y cava, el astuto mira y rodea). [M]
   */
  peso: [
    [-15, 15, 0, 10, -20, -10, -10, 0, -30],
    [10, -10, -5, -5, 20, 0, 15, 0, -10],
    [15, -5, 15, 0, 0, 0, 5, 5, 20],
  ] as readonly (readonly number[])[],
  /** Un plan que le falló contra nosotros pierde tantos puntos por vez, con tope (lo que aprendió). */
  falloPeso: 12,
  falloTope: 36,
  /**
   * Fingir que huyen (solo en la batalla del campo y en los modos que lo traen; diseño: "solo jefes astutos con gente
   * disciplinada"): astucia mínima, lo que saben de que solemos salir (`hab[1]`), el ánimo que cuesta empezar y con qué
   * ánimo se vuelve huida de verdad. [M]
   */
  fingeAstucia: 65,
  fingeSale: 40,
  fingeCosto: 5,
  fingeQuiebra: 30,
  /** Empiezan a retroceder cuando alguno de los nuestros está a tantas casillas (o al primer golpe). [M] */
  fingeCerca: 4,
  /** Ánimo que recuperan al darse vuelta si alguien salió tras ellos (la trampa funcionó). [M] */
  fingeAnimo: 25,
  /** Retroceden hasta tantas casillas detrás de donde estaban; dan la vuelta cuando los nuestros salieron tras ellos tantas casillas, o pasado `fingeEspera` (menos que `BATALLA.calmaTicks`: si no, la batalla se calma antes). [M] */
  fingeDist: 8,
  fingeSacar: 3,
  fingeEspera: 100,
  /** Ánimo que pierden todas sus escuadras cuando cae su jefe. [M] */
  caeAnimo: 15,
} as const;

/**
 * Cabos que no siguen la huida fingida (cabo suelto de la parte 7). Cuando los de ellos empiezan a retroceder, cada
 * escuadra nuestra que empuja hace una tirada: la reconoce si sale menos que la suma de lo que sabe su cabo (lo vio él,
 * lo vio uno de los suyos, se contaba en la colonia), su oficio (nivel de Combate), lo que practicó con la milicia y la
 * orden de perseguir (sí resta, no suma), con tope. La que la reconoce frena (o, con orden de perseguir, la sigue sin
 * romper la fila y no se deja sorprender por la vuelta). Sin memoria ni práctica la tirada casi nunca sale: la primera
 * vez el astuto sigue siendo un peligro. [M]
 */
export const CABOS_FINGE = {
  vio: 60,
  suyo: 35,
  oyo: 15,
  /** Por nivel de Combate del cabo (0..20). */
  oficio: 1.5,
  /** Por grado de práctica de la escuadra (suma de las cuatro, 0..12), con tope. */
  practica: 3,
  practicaTope: 24,
  ordenNo: 25,
  ordenSi: -30,
  tope: 85,
  /** Cuántas personas recuerda la colonia que vieron el ardid (las más nuevas). */
  testigos: 64,
} as const;

/** Lo que se dice en la barra (en pasado y con su causa). `c`: el cabo. */
export const CABOS_FINGE_TX = {
  /** Causas, en el orden de `CausaCabo`: vio, suyo, orden, practica, oficio, oyo. */
  causa: [
    (c: string) => `${c} ya había visto ese ardid`,
    (c: string) => `uno de la escuadra de ${c} ya había visto ese ardid`,
    (c: string) => `${c} tenía orden de no perseguir`,
    (c: string) => `la escuadra de ${c} había practicado no romper la fila`,
    (c: string) => `${c} tiene oficio y no se fió de los que retrocedían con las armas en la mano`,
    (c: string) => `${c} había oído contar ese ardid en la colonia`,
  ] as readonly ((c: string) => string)[],
  frena: (causa: string) => `No los siguieron: ${causa}.`,
  cuidado: (c: string, causa: string) => `${c} y los suyos los siguieron como mandaba la orden, pero sin romper la fila: ${causa}.`,
  /** En la crónica, al terminar la batalla. */
  visto: (quienes: string, n: number) => `${quienes} fingieron huir delante de los nuestros: ${n === 1 ? "uno lo vio" : `${n} lo vieron`} y lo contarán.`,
} as const;

/** Lo que se dice del jefe (en pasado y con su causa). */
export const JEFES_TX = {
  caracter: ["arrojado", "paciente", "astuto"] as readonly string[],
  /** Lo que significa cada carácter, para el que lee: qué esperar de él. */
  queHace: ["no espera: va derecho a la boca", "sabe esperar: cerca, cava y mira antes", "busca otra entrada y sabe engañar"] as readonly string[],
  /** Al llegar: quién los guía y qué se sabe de él. */
  llega: (jefe: string, quienes: string, car: number, guerras: number, derrotas: number, muerto: string): string => {
    const quien = `Los guía ${jefe}, jefe de ${quienes}: dicen que es ${JEFES_TX.caracter[car]} (${JEFES_TX.queHace[car]}).`;
    if (muerto) return `${quien} El de antes, ${muerto}, no volvió de la última guerra contra nosotros.`;
    if (guerras <= 0) return quien;
    const d = derrotas <= 0 ? "y nunca perdió" : derrotas === guerras ? `y perdió ${derrotas === 1 ? "esa vez" : "todas"}` : `y perdió ${derrotas}`;
    return `${quien} Ya vino ${guerras === 1 ? "una vez" : `${guerras} veces`} ${d}.`;
  },
  /** Gritos propios de cada carácter (se agregan al del plan; solo si es verdad). */
  dice: [
    ["«¡Sin mirar atrás!»", "«¡El que dude, que se quede!»"],
    ["«Sin apuro: el tiempo es nuestro.»", "«Que esperen ellos.»"],
    ["«Que crean lo que quieran creer.»", "«Por donde no miran.»"],
  ] as readonly (readonly string[])[],
  // Fingir que huyen: la seña legible (retroceden en orden y sin soltar las armas), la vuelta y cómo sale.
  finge: (jefe: string) => `${jefe} grita: «¡Atrás, atrás!» Los suyos retroceden en orden y sin soltar las armas.`,
  fingeVuelta: (jefe: string) => `${jefe} grita: «¡Ahora! ¡Media vuelta!» Los que parecían huir se dan vuelta contra los que los seguían.`,
  fingeNadie: (jefe: string) => `${jefe} grita: «¡No muerden! ¡Adelante, todos!» Nadie salió tras ellos.`,
  fingeQuiebra: (jefe: string) => `El ardid de ${jefe} se deshizo: los suyos ya no fingen, huyen de verdad.`,
  /** Cabos que no siguen la huida fingida: el jefe ve que lo conocen (y lo anota). */
  fingeConocen: (jefe: string) => `${jefe} grita: «¡Nos conocen! ¡Adelante, todos!» Nadie salió tras ellos.`,
  /** Lo que se lee después (razones y errores nuevos). */
  razonCaracter: (car: number) => `su jefe es ${JEFES_TX.caracter[car]}`,
  razonFallo: (plan: string) => `ya les había fallado ${plan} contra nosotros`,
  errorFingeNadie: "Fingieron huir, pero nadie salió tras ellos.",
  errorFingeQuiebra: "Fingieron huir y terminaron huyendo de verdad.",
  errorFingeFrenan: "Fingieron huir, pero nuestros cabos ya conocían el ardid y no los siguieron.",
  bienFinge: (n: number) => `Fingieron huir: ${n === 1 ? "uno de los nuestros salió" : `${n} de los nuestros salieron`} tras ellos y se les dieron vuelta encima.`,
  /** El encabezado de lo que se lee después, con el jefe. */
  quien: (jefe: string, car: number, quienes: string) => `${quienes} (su jefe, ${jefe}, el ${JEFES_TX.caracter[car]})`,
  /** Lo que se recuerda de él al irse. */
  derrota: (jefe: string, n: number) => (n <= 1 ? `${jefe} se va derrotado.` : `${jefe} se va derrotado: ya perdió ${n} veces contra nosotros.`),
  vence: (jefe: string) => `${jefe} se va con lo que vino a buscar.`,
  cae: (jefe: string, quienes: string) => `${jefe}, el jefe de ${quienes}, cayó en la batalla.`,
  /** Nombre de respaldo (sin lengua en la partida). */
  silabas: ["Ur", "gal", "Bra", "dok", "Mo", "rin", "Tha", "rek", "Ga", "lum", "Dru", "bok"] as readonly string[],
} as const;
