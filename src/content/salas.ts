/**
 * Salas equipadas y confort, parte 1: el comedor con mesa (diseño "Colonia Enana: salas equipadas y confort", aprobado
 * por David el 2026-12-25 con "Sí, las cinco"; decisión "Salas equipadas, parte 1" en docs/decisiones.md). Datos y
 * textos propios; el módulo es src/core/systems/salas.ts.
 *
 * Límites: línea de la tarjeta ≤ 80 letras; aviso de la barra ≤ 120; etiqueta de la ficha ≤ 40.
 */
import { SalaTipo } from "./cava";
import { Forma, FORMA_ANAQUEL, FORMA_ASIENTO, FORMA_CAMA, FORMA_LAMPARA, FORMA_TAJO, MAT_ARCILLA, MAT_BRONCE, MAT_COBRE, MAT_HIERRO, MAT_MADERA } from "./formas";

/**
 * Una cosa del equipo de una sala: la forma, cuántas, la piedra que lleva cada una y los ticks de tallarla (al 100 %).
 * Parte 2: lo que ya existe en el juego no se talla, se muda a su sala: `obj` es el tipo de objeto de `vista.ts` (las
 * vasijas, el banco de trabajo, la repisa, el rincón del curandero) y `cama`, las camas de curar de la enfermería. Su
 * nombre va en `nom` (no son formas de la sala).
 */
export interface EquipoDef {
  f: number;
  n: number;
  piedra: number;
  ticks: number;
  obj?: number;
  cama?: boolean;
  nom?: { nombre: string; plural: string; art: "el" | "la" };
  /**
   * Taller y despensa completos (2026-12-25): lo que se talla pero también cuenta si ya existe este objeto de vista.ts en
   * la sala (el tajo del taller vale lo mismo que el banco de piedra pulida de la elaboración, que se muda si está afuera).
   */
  tambien?: number;
  /**
   * Parte 5 ("Del Bronce en adelante", 2026-12-26): lo que solo entra cuando la colonia sabe hacer este escalón de la
   * forma (la vasija vidriada o de vidrio de la despensa). No cuenta para el equipo (pelado, sencillo, cuidado): falta
   * solo para estar "al día", como las camas de madera, y se hace con los cambios de la estación.
   */
  desde?: number;
}

/** Tipos de objeto de vista.ts que el equipo usa (los números de vista.ts; aquí sin importar el núcleo). */
export const OBJ_EQ = { vasijas: 3, estantes: 5, repisa: 9, banco: 11, cura: 21 } as const;

/**
 * El equipo corto de cada sala (tabla "Qué hace cómoda a cada sala"), en el orden en que se hace. Parte 1: el comedor
 * (mesa, una lámpara y dos bancos: cuatro piezas, el tope por sala; 5 piedras). Parte 2: el dormitorio (lámpara y
 * arcón de piedra: 3 piedras), el taller (lámpara tallada; el banco de trabajo y la repisa que ya hay se mudan), el
 * cuarto de curar (lámpara tallada; el rincón del curandero y una cama de curar se mudan) y la despensa (las vasijas se
 * mudan). En total, 10 piedras para las cinco salas (el diseño estimó unas 13).
 *
 * Taller y despensa completos (2026-12-25, decisión del mismo nombre): el banco del taller ya no espera a que alguien
 * sepa pulir la piedra: la sala talla un tajo de piedra (2 piedras; el banco pulido, si existe, cuenta igual y se muda),
 * y la repisa llega con el rincón. La despensa tiene su equipo propio, dos anaqueles de piedra (1 piedra cada uno), y
 * ya no espera a la alfarería: las vasijas y los estantes se mudan igual, pero no hacen falta. En total, 14 piedras.
 */
export const EQUIPO: Readonly<Partial<Record<number, readonly EquipoDef[]>>> = {
  [SalaTipo.Comedor]: [
    { f: Forma.Mesa, n: 1, piedra: 2, ticks: 360 },
    { f: FORMA_LAMPARA, n: 1, piedra: 1, ticks: 180 },
    { f: FORMA_ASIENTO, n: 2, piedra: 1, ticks: 180 },
  ],
  [SalaTipo.Dormir]: [
    { f: FORMA_LAMPARA, n: 1, piedra: 1, ticks: 180 },
    { f: Forma.Arcon, n: 1, piedra: 2, ticks: 300 },
  ],
  [SalaTipo.Taller]: [
    { f: FORMA_LAMPARA, n: 1, piedra: 1, ticks: 180 },
    { f: FORMA_TAJO, n: 1, piedra: 2, ticks: 300, tambien: OBJ_EQ.banco },
    { f: -1, n: 1, piedra: 0, ticks: 0, obj: OBJ_EQ.repisa, nom: { nombre: "repisa", plural: "repisas", art: "la" } },
  ],
  [SalaTipo.Curar]: [
    { f: FORMA_LAMPARA, n: 1, piedra: 1, ticks: 180 },
    { f: -1, n: 1, piedra: 0, ticks: 0, obj: OBJ_EQ.cura, nom: { nombre: "rincón del curandero", plural: "rincones del curandero", art: "el" } },
    { f: -1, n: 1, piedra: 0, ticks: 0, cama: true, nom: { nombre: "cama de curar", plural: "camas de curar", art: "la" } },
  ],
  [SalaTipo.Despensa]: [{ f: FORMA_ANAQUEL, n: 2, piedra: 1, ticks: 240 }],
};

/**
 * Parte 5 ("Del Bronce en adelante", 2026-12-26): lo que entra en la sala solo cuando la colonia sabe hacer su escalón
 * `desde` (la vasija vidriada o de vidrio de la despensa, que no rezuma). No es parte del equipo (pelado, sencillo,
 * cuidado no cambian): le falta solo para estar "al día", como las camas de madera, y se hace con los cambios de la
 * estación. Ocupa lugar como cualquier pieza (el tope de cuatro).
 */
export const EXTRA_SALA: Readonly<Partial<Record<number, readonly EquipoDef[]>>> = {
  [SalaTipo.Despensa]: [{ f: Forma.Vasija, n: 1, piedra: 0, ticks: 240, desde: 1 }],
};

/** Lo que se muda solo a la sala aunque no sea de su equipo (la despensa: los estantes y las vasijas, cuando las hay). */
export const MUDA_TAMBIEN: Readonly<Partial<Record<number, readonly number[]>>> = {
  [SalaTipo.Despensa]: [OBJ_EQ.estantes, OBJ_EQ.vasijas],
};
/** El nombre de lo que se muda sin ser del equipo (para la tarjeta y la ficha). */
export const NOM_MUDA: Readonly<Record<number, { nombre: string; plural: string; art: "el" | "la" }>> = {
  [OBJ_EQ.estantes]: { nombre: "estantes", plural: "estantes", art: "el" },
  [OBJ_EQ.vasijas]: { nombre: "fila de vasijas", plural: "filas de vasijas", art: "la" },
  [OBJ_EQ.banco]: { nombre: "banco de trabajo", plural: "bancos de trabajo", art: "el" },
};
/** % de lo que se pudre que deja de pudrirse con una despensa cuidada o digna (sus anaqueles; vista.ts lo suma). */
export const CONSERVA_ANAQUELES = 10;

/** Orden de las salas al equipar: primero el comedor, después el dormitorio; con heridos, el cuarto de curar adelante. */
export const ORDEN_SALAS: readonly number[] = [SalaTipo.Comedor, SalaTipo.Dormir, SalaTipo.Curar, SalaTipo.Taller, SalaTipo.Despensa];
/** Bajo esta limpieza (0 a 100, `Quehaceres.limpieza`) la sala está sucia: una molestia (baja un paso). */
export const SUCIA_BAJO = 50;
/** Máxima libertad: faceta (0 a 100) de imaginación desde la que alguien agrega algo suyo a su dormitorio. */
export const CARACTER_SUYO = 70;

/**
 * Las clases de material que este módulo hace: la piedra desde el principio; desde la parte 3 ("Mejorar hasta el
 * Asentamiento", 2026-12-25), la madera (con "Madera que encaja") y el barro cocido de la lámpara (con "Barro cocido");
 * desde la parte 5 ("Del Bronce en adelante", 2026-12-26), el metal (la lámpara de bronce, el tajo con sus piezas).
 */
export const CLASES_QUE_SE_HACEN: readonly string[] = ["piedra", "madera", "arcilla", "metal"];
/**
 * Parte 3: la leña que lleva cada pieza de madera (y la que cuece la lámpara de barro, que no gasta piedra). "Madera
 * pidiendo menos leña": los muebles de los oficios esperan más de 33 de leña guardada y las colonias juntan unas 20; las
 * salas piden solo la que sobra de LENA_RESERVA_SALAS (o de lo que guardan sus hogueras, si es más) más la pieza.
 */
export const LENA_PIEZA: Readonly<Record<number, number>> = {
  [Forma.Mesa]: 3,
  [Forma.Arcon]: 3,
  [FORMA_ASIENTO]: 1,
  [FORMA_ANAQUEL]: 1,
  [FORMA_LAMPARA]: 1,
  [FORMA_CAMA]: 2,
};
/**
 * Parte 5 ("Del Bronce en adelante", 2026-12-26): lo que lleva cada escalón que no es el de su clase de siempre (la
 * piedra lleva la de su equipo; la madera y el barro, LENA_PIEZA). `mat` es el material que guarda la pieza (−1: la
 * piedra que se elige al tallar); `bronce` y `hierro`, lingotes, solo de los que sobran (lo que piden las herramientas
 * y las armas va primero: ver `Salas.bronceSobra` y `Salas.hierroSobra`). La madera torneada gasta un poco más de
 * leña (lo que se va en virutas); la lámpara blanca, la piedra de su pie (el hilo y la luz los pone el Rayo).
 */
export interface CostoEscalon {
  mat: number;
  piedra?: number;
  lena?: number;
  bronce?: number;
  hierro?: number;
}
export const COSTO_ESCALON: Readonly<Record<number, Readonly<Record<number, CostoEscalon>>>> = {
  [Forma.Mesa]: { 2: { mat: MAT_MADERA, lena: 4 } },
  [FORMA_ASIENTO]: { 2: { mat: MAT_MADERA, lena: 2 } },
  [FORMA_CAMA]: { 2: { mat: MAT_MADERA, lena: 3 } },
  [Forma.Arcon]: { 2: { mat: MAT_MADERA, lena: 3, hierro: 1 } },
  [FORMA_LAMPARA]: { 2: { mat: MAT_BRONCE, bronce: 1 }, 3: { mat: MAT_COBRE, piedra: 2 } },
  [FORMA_TAJO]: { 1: { mat: MAT_BRONCE, piedra: 2, bronce: 1 }, 2: { mat: MAT_HIERRO, piedra: 2, hierro: 1 } },
  [Forma.Vasija]: { 1: { mat: MAT_ARCILLA, lena: 2 }, 2: { mat: MAT_ARCILLA, lena: 2 } },
};
/** Parte 5: % que deja de pudrirse además, con la vasija vidriada o de vidrio en la despensa cuidada (no rezuma). */
export const CONSERVA_VIDRIO = 5;

/** Parte 3: la leña que no se toca para las salas (las hogueras van primero). */
export const LENA_RESERVA_SALAS = 10;
/** Parte 3: cambios por estación por cada ADULTOS_POR_CAMBIOS adultos (dos por cada 20; al menos uno), y uno por sala. */
export const CAMBIOS_POR_ESTACION = 2, ADULTOS_POR_CAMBIOS = 20;
/** Tope de piezas por sala (freno del diseño). */
export const PIEZAS_POR_SALA = 4;
/** Adultos por cada pieza que se hace a la vez ("una pieza a la vez por cada cuatro adultos"). */
export const ADULTOS_POR_PIEZA = 4;
/** Ticks de dejar la pieza en su lugar, parado sobre la casilla. */
export const PONER_TICKS = 40;
/** Medio día esperando al mejor artesano: después talla el mejor de los que están libres. */
export const ESPERA_MEJOR = 600;
/** Cuánto espera la carta de "Preguntan todo" si se dice que no (una estación). */
export const NO_TICKS = 1200 * 15;
/** Grados de diferencia que hacen falta para cambiar una pieza por otra del mismo escalón ("dos grados mejor"). */
export const GRADOS_PARA_CAMBIAR = 2;

/** Textos de las salas equipadas. */
export const SALAS = {
  tramo: ["pelado", "sencillo", "cuidado", "digno"] as const,
  /** Lo que da cada tramo del comedor (la línea "Da"). */
  da: {
    comedor: ["Nada todavía: comen de pie.", "Nada todavía: le falta su equipo.", "Comen más contentos (+1).", "Comen mucho más contentos (+3)."] as const,
    dormir: ["Nada todavía: duermen a oscuras.", "Nada todavía: le falta su equipo.", "Despiertan más contentos (+2).", "Despiertan mucho más contentos (+5)."] as const,
    taller: ["Tallan como en cualquier rincón.", "Le falta su equipo para tallar mejor.", "Piezas mejores: el taller completo suma al tallar.", "Piezas mejores: el taller completo suma al tallar."] as const,
    curar: ["Curan como en cualquier rincón.", "Le falta su equipo para curar mejor.", "Atención mejor: luz, agua y cama a mano.", "Atención mejor: luz, agua y cama a mano."] as const,
    despensa: ["Nada todavía: la comida está en el suelo.", "Nada todavía: le faltan sus anaqueles.", "La comida dura más: en anaqueles, lejos del suelo.", "La comida dura más: en anaqueles, lejos del suelo."] as const,
  },
  tiene: "Tiene",
  faltaDigno: "Le falta para digno",
  faltaCuidado: "Le falta",
  daK: "Da",
  nada: "nada de su equipo",
  todo: "nada: está completo y es digno",
  /** "una mesa, dos bancos y una lámpara" */
  cuantos: (n: number, uno: string, varios: string, art: "el" | "la") => (n === 1 ? `${art === "la" ? "una" : "un"} ${uno}` : `${n === 2 ? "dos" : n === 3 ? "tres" : String(n)} ${varios}`),
  /** "mesa de granito, buena, de Hilda" */
  pieza: (nombre: string, mat: string, grado: string, autor: string) => `${nombre} de ${mat}${grado ? `, ${grado}` : ""}${autor ? `, de ${autor}` : ""}`,
  alDia: (que: string) => `cambiar ${que} por lo que ya saben hacer`,
  bello: "losas, paredes pulidas, un grabado o una pieza fina",
  molestia: {
    humo: "sacar el humo",
    agua: "secar la pared que rezuma",
    apretados: "más lugar: están muy apretados",
    tumba: "sacar la tumba",
    sucio: "barrerlo",
    gastado: "repasar lo gastado",
  },
  molestiaCausa: {
    humo: "humo",
    agua: "agua en la pared",
    apretados: "muy apretados",
    tumba: "una tumba adentro",
    sucio: "sucio",
    gastado: "descuido",
  },
  /** La causa del tramo en la tarjeta del cuarto ("−1 humo"). */
  causaEquipo: (tiene: number, total: number) => `equipo: ${tiene} de ${total}`,
  causaAlDia: "al día con lo que saben hacer",
  causaViejo: "con cosas de antes",
  causaBello: (que: string) => `bello: ${que}`,
  // La barra y la ficha.
  puesta: (que: string, sala: string, tramo: string) => `${que} ya está en ${sala}: queda ${tramo}.`,
  cambiada: (nueva: string, vieja: string) => `Cambian ${vieja} por ${nueva}; ${vieja.startsWith("el ") ? "el viejo" : "la vieja"} se desarma y vuelve la mitad de lo que llevó.`,
  /** Parte 3: lo viejo pasa a otra sala que no lo tiene o lo tiene peor. */
  cambiadaPasa: (nueva: string, vieja: string, sala: string) => `Cambian ${vieja} por ${nueva}; ${vieja.startsWith("el ") ? "el viejo" : "la vieja"} pasa ${sala.startsWith("el ") ? `al ${sala.slice(3)}` : `a ${sala}`}.`,
  /** Parte 3: la cama de madera debajo del jergón. */
  camaPuesta: (quien: string, sala: string) => `${quien} armó una cama de madera en ${sala}: el jergón ya no toca el suelo.`,
  camas: (n: number, total: number) => `camas de madera: ${n === 1 ? "una" : n} de ${total}`,
  faltaCamas: (n: number) => (n === 1 ? "una cama de madera" : `${n} camas de madera`),
  noMejor: (que: string) => `${que} no salió mejor que la que hay: la desarman y vuelve la mitad de lo que llevó.`,
  sinPiedra: (que: string) => `No alcanzó la piedra para ${que}: lo dejan para cuando sobre.`,
  sinLena: (que: string) => `No alcanzó la leña para ${que}: lo dejan para cuando sobre.`,
  /** Parte 5: el lingote ya se lo llevaron las herramientas. */
  sinMetal: (que: string) => `No sobró metal para ${que}: las herramientas van primero.`,
  /** Parte 5: "mesa de madera torneada, buena, de Hilda" (el escalón dice de qué es). */
  piezaEsc: (nombre: string, esc: string, grado: string, autor: string) => `${nombre} ${esc}${grado ? `, ${grado}` : ""}${autor ? `, de ${autor}` : ""}`,
  /** Parte 5: lo que solo entra cuando saben hacerlo (la vasija vidriada de la despensa). */
  faltaExtra: (que: string) => `hacer ${que}`,
  labelTallar: (w: boolean) => (w ? "Talla una pieza para una sala" : "Va a tallar una pieza para una sala"),
  labelLlevar: (w: boolean) => (w ? "Deja la pieza en su sala" : "Lleva una pieza a su sala"),
  /** "mesa de madera", "lámpara de barro cocido" (el nombre del escalón, parte 3). */
  conMaterial: (que: string, mat: string) => `${que} de ${mat}`,
  momento: (quien: string) => `${quien} deja la primera mesa en el comedor`,
  momentoNombre: "Primera mesa del comedor",
  // "Preguntan todo": una carta por sala, no por pieza.
  carta: {
    titulo: (sala: string) => `¿Equipan ${sala}?`,
    texto: (que: string, piedra: number) => `Quieren tallar ${que} en piedra, con lo que sobra de la reserva (${piedra} piedras). Lo harán de a una pieza.`,
    opciones: ["Sí, que lo equipen", "Todavía no"] as const,
    causa: (sala: string) => `${sala[0].toUpperCase()}${sala.slice(1)} está ${sala.startsWith("la ") ? "vacía" : "vacío"}: le falta su equipo.`,
    si: (sala: string) => `Van a equipar ${sala}.`,
    no: (sala: string) => `${sala[0].toUpperCase()}${sala.slice(1)} queda como está; lo vuelven a pedir en una estación.`,
  },
  /** La sala por su tipo, con artículo ("el comedor"). */
  el: {
    [SalaTipo.Comedor]: "el comedor",
    [SalaTipo.Dormir]: "el dormitorio",
    [SalaTipo.Taller]: "el taller",
    [SalaTipo.Curar]: "el cuarto de curar",
    [SalaTipo.Despensa]: "la despensa",
  } as Readonly<Partial<Record<number, string>>>,
  nombre: {
    [SalaTipo.Comedor]: "Comedor",
    [SalaTipo.Dormir]: "Dormitorio",
    [SalaTipo.Taller]: "Taller",
    [SalaTipo.Curar]: "Cuarto de curar",
    [SalaTipo.Despensa]: "Despensa",
  } as Readonly<Partial<Record<number, string>>>,
  /** Lo que queda afuera y se muda a su sala (parte 2). */
  mudada: (que: string, sala: string) => `${que} ya está en ${sala}.`,
  labelMudar: (w: boolean) => (w ? "Acomoda lo suyo en su sala" : "Lleva algo a su sala"),
  /** El rincón de tallado que se muda al taller con su lámpara. */
  rincon: { nombre: "rincón de tallado", art: "el" as const },
  /** Máxima libertad: alguien con carácter agrega algo suyo ("un arcón tallado"). */
  suyoPuesto: (quien: string, que: string) => `${quien} dejó ${que}, tallado a su gusto, en su dormitorio.`,
  suyoTarjeta: (quien: string) => `tallado a gusto de ${quien}`,
};

/** La fila "Equipar" de la hoja "Lo que falta". */
export const FALTA_EQUIPO = {
  causa: (sala: string, que: string) => `${sala[0].toUpperCase()}${sala.slice(1)} no tiene ${que}`,
  hacen: (que: string, n: number, total: number) => `Tallan ${que} (${n} de ${total})`,
  llevan: (que: string) => `Llevan ${que} a su sala`,
  mudan: (que: string) => `Mudan ${que} a su sala`,
  espera: "Esperan piedra que sobre de la reserva",
  pide: "Esperan tu sí (la carta de la sala)",
  nota: "«Lo básico solos» equipa el comedor y el dormitorio; «Preguntan todo» te pide el sí.",
};

/** El cuarto del comedor cavado (la tarjeta del cuarto: `Obras.cuarto`). */
export const CUARTO_COMEDOR = {
  nombre: "Comedor",
  porque: "La sala que cavaron para comer juntos.",
  efecto: "Comer aquí alegra; con su mesa y su luz, más.",
};

/**
 * Salas equipadas, parte 4 ("Perder y recordar", 2026-12-26; decisión 4 del diseño: lo que puede dañarse por modo).
 * Calmo: nada. Clásico: el fuego quema la madera (el fuego de caos/index.ts) y el agua se la lleva. Desquiciado: además
 * el fuego puede empezar en una lámpara, el agua apaga las lámparas, los que entran roban la mejor pieza y en una pelea
 * uno rompe el arcón del otro.
 */
export interface DanosSalas {
  aguaLleva: boolean;
  aguaApaga: boolean;
  /** La tirada por lámpara y hora junto a algo que arde, en diez milésimas (2: una vez cada unos 200 días por lámpara). */
  lamparaPorDiezMil: number;
  roban: boolean;
  pelea: boolean;
}
export const DANOS_SALAS: Readonly<Record<"calmo" | "clasico" | "caotico", DanosSalas>> = {
  calmo: { aguaLleva: false, aguaApaga: false, lamparaPorDiezMil: 0, roban: false, pelea: false },
  clasico: { aguaLleva: true, aguaApaga: false, lamparaPorDiezMil: 0, roban: false, pelea: false },
  caotico: { aguaLleva: true, aguaApaga: true, lamparaPorDiezMil: 2, roban: true, pelea: true },
};
/** Una lámpara que apagó el agua vuelve a arder cuando se seca (ticks: un día). */
export const LAMPARA_SECA_TICKS = 1200;

/** Los textos de la parte 4 (una sola voz: en pasado, sin cifras; ≤ 120 letras en la barra). */
export const PERDER = {
  quemada: (que: string, sala: string) => `El fuego quemó ${que} de ${sala}.`,
  anegada: (que: string, sala: string) => `El agua se llevó ${que} de ${sala}.`,
  apagada: (sala: string) => `El agua apagó la lámpara de ${sala}.`,
  robada: (quienes: string, que: string, sala: string) => `${quienes} se llevaron ${que} de ${sala}.`,
  rota: (quien: string, de: string, que: string) => `Después de la pelea, ${quien} rompió ${que} de ${de}.`,
  /** El fuego en una lámpara (la primera línea del "¿Por qué?" de caos). */
  lamparaCausa: (sala: string) => `La lámpara de ${sala} volcó su sebo encendido sobre lo que tenía al lado.`,
  /** Lo que el incendio quemó de las salas (la carta del fin del fuego). */
  quemadas: (n: number) => (n === 1 ? "una pieza de sala" : `${n === 2 ? "dos" : n === 3 ? "tres" : "varias"} piezas de sala`),
  hereda: (que: string, muerto: string, quien: string) => `${que} de ${muerto} pasó a ${quien}.`,
  heredaLleva: (que: string, muerto: string, quien: string) => `${que} de ${muerto} pasó a ${quien}, que lo llevó a su dormitorio.`,
  memoria: (que: string, muerto: string) => `${que} de ${muerto} quedó en la Gran Sala, en su memoria.`,
  guardada: (que: string, sala: string) => `${que} no se desarma: tiene su historia. La llevaron a ${sala}.`,
  envejece: (sala: string) => `${sala[0].toUpperCase()}${sala.slice(1)} ya no es ${sala.startsWith("la ") ? "digna" : "digno"} de los ancestros: saben hacer algo mejor que lo que tiene.`,
  /** La tarjeta de una pieza con historia. */
  heredada: (de: string) => `heredada de ${de}`,
  historia: "tiene su historia: no se desarma",
  // La crónica (en pasado, sin cifras).
  cronicaMesa: (quien: string) => `${quien} talló la primera mesa y la dejó en el comedor: desde entonces comieron sentados.`,
  cronicaDigna: (sala: string) => `${sala[0].toUpperCase()}${sala.slice(1)} quedó ${sala.startsWith("la ") ? "digna" : "digno"} de los ancestros: fue la primera sala así de la colonia.`,
  cronicaPerdida: (que: string, como: string) => `Se perdió ${que}: ${como}`,
  como: {
    fuego: "la quemó el fuego.",
    agua: "se la llevó el agua.",
    robo: "se la llevaron los de fuera.",
    pelea: "la rompieron en una pelea.",
  } as const,
};
