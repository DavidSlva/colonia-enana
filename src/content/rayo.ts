/**
 * Fase 11, tramo 11c: el Rayo (docs/diseno.md, "Fase 11: tramos paralelos y sus contratos", fila 11c y ficha "Era 8 ·
 * Rayo"; decisión "Fase 11, tramo 11c: el rayo por barrios" de docs/decisiones.md). Números y textos del tramo; el
 * núcleo está en src/core/rayo/. Los números del contrato (DINAMO_PCT, ACUMULADOR_*, SOBRECARGA_AVISO_PCT) viven en
 * src/core/industria/api.ts; aquí van los del tramo.
 */

/** Los saberes del tramo (siguen en `SABER_FUTURO` hasta que 11h ponga las eras 7 a 9 en ERAS). */
export const SABERES_RAYO = ["dinamo", "hilo_cobre", "acumulador", "luz_blanca", "ventilacion", "represa_rayo"] as const;

/** Lo que el jugador pone (el orden se guarda: agregar al final). */
export const COSAS_RAYO = ["dinamo", "caseta", "acumulador", "lampara", "ventilador", "represa"] as const;
export type CosaRayo = (typeof COSAS_RAYO)[number];

export interface CosaRayoDef {
  nombre: string;
  /** Saber que la abre. */
  saber: (typeof SABERES_RAYO)[number];
  /** Piedra que cuesta (y el cobre que no se cuenta todavía: lo trae la caravana de la era). */
  piedra: number;
  /** Rayo que pide por hora mientras está encendida (la caseta: las casas del barrio). */
  pide: number;
  /** Tira de primera vez ({n}: quien la usa) y su línea de la crónica. */
  primera: string;
  cronica: string;
}

export const COSA_RAYO: Readonly<Record<CosaRayo, CosaRayoDef>> = {
  dinamo: { nombre: "Dinamo", saber: "dinamo", piedra: 20, pide: 0, primera: "La dinamo zumba junto a la rueda: la primera luz que no humea.", cronica: "La dinamo zumbó por primera vez y dio una luz que no humeaba." },
  caseta: { nombre: "Caseta del barrio", saber: "hilo_cobre", piedra: 10, pide: 20, primera: "Los hilos llegan al techo y la luz se enciende casa por casa.", cronica: "Se tendió el hilo de cobre y el barrio se encendió casa por casa." },
  acumulador: { nombre: "Jarras de rayo", saber: "acumulador", piedra: 15, pide: 0, primera: "Las jarras guardan lo que sobra del día para la noche.", cronica: "Las jarras de rayo guardaron la luz del día y la noche no fue oscura." },
  lampara: { nombre: "Lámpara blanca", saber: "luz_blanca", piedra: 4, pide: 5, primera: "Luz sin fuego: se trabaja de noche y no hay humo.", cronica: "Se encendió la primera lámpara sin fuego." },
  ventilador: { nombre: "Ventilador", saber: "ventilacion", piedra: 10, pide: 15, primera: "Las aspas empujan el aire: el humo sale de la galería sin cavar chimenea.", cronica: "Bajó el aire limpio a la galería: lo empujaban las aspas." },
  represa: { nombre: "Casa de máquinas de la presa", saber: "represa_rayo", piedra: 40, pide: 0, primera: "La presa alumbra: el agua guardada sale espumando y da rayo parejo.", cronica: "La presa alumbró la ciudad." },
};

/** Distancia (Chebyshev, en su nivel) de la dinamo a una fuente de una red de fuerza: "junto a la rueda". */
export const DINAMO_ALCANCE = 2;
/** La casa de máquinas de la presa: lo que da por hora mientras guarde agua, y cuánto puede guardar (en días de a 24 horas). */
export const REPRESA_DA = 100;
export const REPRESA_DIAS = 9;
/** El agua que entra por hora a la presa con la cuenca sobre el 90 % (2) o sobre la mitad (1); gasta 1 por hora al dar rayo. */
export const REPRESA_LLENA_PCT = 90;
export const REPRESA_MEDIA_PCT = 50;
/** Agua de la cuenca a esta distancia de la casa de máquinas (la ancla). */
export const REPRESA_ALCANCE = 2;

/** Horas de noche (las lámparas de arriba se encienden): desde las 20 hasta antes de las 6. */
export const NOCHE_DESDE = 20;
export const NOCHE_HASTA = 6;
/** Horas seguidas bajo el 80 % de la red tras las que el aviso de sobrecarga se olvida (otro episodio, otro aviso). */
export const AVISO_OLVIDA_H = 24;
export const AVISO_OLVIDA_PCT = 80;

/** La tormenta eléctrica: primavera y verano, un día de cada TORMENTA_CADA por una huella de la semilla (sin azar guardado). */
export const TORMENTA_CADA = 25;
/** Las horas de la tormenta (esa noche) y cuánto queda cortado el hilo si nadie protegió la red. */
export const TORMENTA_DESDE = 20;
export const TORMENTA_HASTA = 23;
export const TORMENTA_CORTE_H = 24;

/** El sabotaje: días de un bando con su barrio a oscuras (12 horas o más) mientras otro tiene luz. */
export const SABOTAJE_MURMURA_DIAS = 3;
export const SABOTAJE_DIAS = 5;
export const SABOTAJE_OSCURO_H = 12;
export const SABOTAJE_CORTE_H = 12;
export const SABOTAJE_PAUSA_DIAS = 30;

/** Lámpara de cultivo: un bancal a este alcance de una lámpara encendida rinde este % al cosechar. */
export const LAMPARA_CULTIVO_R = 3;
export const LAMPARA_CULTIVO_PCT = 125;
/** Humo por hora que saca un ventilador encendido de su cuarto (fuente negativa en aire.ts). */
export const VENTILA = 6;
/** Tope de cosas del rayo por ciudad (costo). */
export const COSAS_TOPE = 64;

export const CAUSAS_CORTE = ["sobrecarga", "tormenta", "sabotaje"] as const;

/** Los barrios de 64 × 64 (sin 11d, o fuera de sus barrios) se numeran desde aquí para no mezclarse con los ids de 11d. */
export const BARRIO_64 = 1000;
/** Nombre de un barrio: los de 11d por su número; los de 64 × 64, "el cuadro" con su número. */
const nb = (b: number) => (b >= BARRIO_64 ? `el cuadro ${b - BARRIO_64 + 1}` : `el barrio ${b + 1}`);
const Nb = (b: number) => nb(b).replace(/^el/, "El");

export const RAYO_TXT = {
  barrio: nb,
  Barrio: Nb,
  barra: (da: number, pide: number, guardado: number, cap: number, causa: string) =>
    `Rayo ${da}/${pide}${cap > 0 ? ` · guardado ${guardado}/${cap}` : ""}${causa ? `: ${causa}` : ""}`,
  causa: {
    sinFuerza: "la dinamo no tiene fuerza que convertir",
    rioBajo: "el río está bajo y la rueda da menos",
    presaSeca: "la presa se quedó sin agua guardada",
    protegida: "la red está protegida de la tormenta (solo las jarras)",
    apagados: (bs: string) => `a oscuras ${bs}`,
    cortado: (b: number, por: string) => `${nb(b)} sin luz por ${por}`,
  },
  por: { sobrecarga: "la sobrecarga", tormenta: "la tormenta", sabotaje: "el sabotaje" } as Record<string, string>,
  no: {
    saber: (n: string) => `Nadie sabe hacer ${n.toLowerCase()} todavía.`,
    piedra: (n: number) => `Hace falta ${n} de piedra.`,
    lugar: "No hay lugar libre ahí.",
    tope: "Ya hay demasiadas cosas del rayo en esta ciudad.",
    sinFuente: "La dinamo tiene que ir junto a una rueda, un molino o una caldera (a 2 casillas): aquí no hay fuerza que convertir.",
    sinAgua: "La casa de máquinas va junto al agua de una presa.",
    yaBarrio: "Ese barrio ya tiene su caseta.",
    sinCaseta: "Ese barrio no está conectado: primero su caseta.",
  },
  cartas: {
    sobrecarga: {
      titulo: "La red no da abasto",
      texto: (da: number, pide: number, b: string) =>
        `Los barrios piden ${pide} y la red da ${da}. Si sigue así, se apagará primero ${b}, el de menor prioridad. Se puede bajar lo que piden, poner jarras o más fuerza.`,
      causa: "Lo que piden los barrios pasó el 90 % de lo que da la red.",
    },
    tormenta: {
      titulo: "Viene una tormenta de rayos",
      texto: (dias: number) =>
        `El cielo se carga: en ${dias === 1 ? "un día" : `${dias} días`} habrá tormenta de rayos esa noche. Un rayo en el hilo deja sin luz a los barrios. Proteger la red es parar las dinamos esa noche: solo alumbran las jarras.`,
      opciones: ["Proteger la red", "Dejarla como está"],
      causa: "Se vio el cielo cargado: las tormentas de rayos vienen en primavera y verano.",
    },
    nocheSinLuz: {
      titulo: "La noche sin luz",
      texto: (bs: string) => `El rayo cayó en el hilo y ${bs} quedaron a oscuras hasta que se repare. Nadie había protegido la red.`,
      causa: "Tormenta avisada; la red no se protegió.",
    },
    sabotaje: {
      titulo: "Alguien cortó el hilo",
      texto: (bando: string, b: string, dias: number, oscuro: string) =>
        `${bando} cortaron el hilo de ${b}. Su barrio, ${oscuro}, llevaba ${dias} días a oscuras mientras otros tenían luz.`,
      causa: "Un bando con su barrio a oscuras, día tras día, mientras otro barrio tenía luz.",
    },
  },
  dicho: {
    protegida: "Esta noche paran las dinamos: la tormenta no encontrará el hilo vivo.",
    pasoTormenta: "Pasó la tormenta: la red estaba protegida y no se cortó nada.",
    murmuran: (bando: string, b: string) => `${bando} murmuran: ${b} sigue a oscuras mientras otros tienen luz.`,
    apagado: (b: string, causa: string) => `Se apagó ${b}: ${causa}.`,
    vacio: "Las jarras de rayo se vaciaron.",
  },
  cronica: {
    nocheSinLuz: (bs: string) => `La tormenta de rayos cortó el hilo: ${bs} pasaron la noche sin luz. Nadie había protegido la red.`,
    sabotaje: (bando: string, b: string) => `${bando} cortaron el hilo de ${b}: su barrio llevaba días a oscuras.`,
    primerCorte: (b: string) => `Se apagó ${b}: la red no daba para todos y era el de menor prioridad.`,
  },
  tarjeta: {
    dinamo: (rayo: number, causa: string) => `Da ${rayo} de rayo${causa ? ` (${causa})` : ""}.`,
    acumulador: (g: number, cap: number, pierde: number) => `Guarda ${g}/${cap}; pierde ${pierde} por día.`,
    caseta: (b: number, prio: number, luz: boolean, pide: number) =>
      `${Nb(b)} · prioridad ${prio} (${prio === 3 ? "lo último que se apaga" : prio === 0 ? "lo primero que se apaga" : "en medio"}) · ${luz ? "con luz" : "a oscuras"} · pide ${pide}.`,
    represa: (dias: number) => `Rayo parejo: alcanza para ${dias} ${dias === 1 ? "día" : "días"}.`,
    lampara: (luz: boolean) => (luz ? "Encendida." : "Apagada: su barrio no tiene luz o es de día."),
    ventilador: (luz: boolean) => (luz ? "Gira: saca el humo del cuarto." : "Quieta: sin luz no gira."),
  },
  prueba: { ok: "Una dinamo da luz a un barrio", falta: "Todavía ninguna dinamo alumbra un barrio" },
};
