/**
 * Fase 11, tramo 11g: las Estrellas Profundas (src/core/sellado). Números y textos propios del tramo: obras, cultivos
 * de tanque, calor por cuarto, avisos por dificultad y lo que dicen las cartas y las tarjetas. Los números de fondo
 * (alientos, planta, algas, umbrales, reciclado, fuerza) son los del contrato (src/core/industria/api.ts).
 */

export const SABERES_SELLADO = ["agua_cerrada", "aire_fabricado", "tanque_cultivo", "calor_nucleo", "sol_de_abajo"] as const;
export type SaberSellado = (typeof SABERES_SELLADO)[number];

/** Obras del tramo, en este orden (se guarda el índice). */
export const OBRAS_SELLADO = ["sello", "planta_aire", "tanque_agua", "tanque_cultivo", "pozo_calor", "sol_de_abajo"] as const;
export type ObraSelladoK = (typeof OBRAS_SELLADO)[number];

export interface ObraSelladoDef {
  nombre: string;
  saber: SaberSellado;
  piedra: number;
  /** Ticks del trabajo de levantarla. */
  ticks: number;
  /** Lo que se ve la primera vez (momento; {n}: quien la levantó) y lo que queda en la crónica. */
  primera: string;
  cronica: string;
}

export const OBRA_SELLADO: Readonly<Record<ObraSelladoK, ObraSelladoDef>> = {
  sello: {
    nombre: "Puerta sellada", saber: "aire_fabricado", piedra: 6, ticks: 300,
    primera: "{n} encajó la primera puerta sellada: la luz de la jamba se puso verde.",
    cronica: "{n} cerró la primera puerta que guarda el aire.",
  },
  planta_aire: {
    nombre: "Planta de aire", saber: "aire_fabricado", piedra: 20, ticks: 600,
    primera: "La planta de aire de {n} burbujeó por primera vez.",
    cronica: "Respiraron un aire que nadie había respirado antes.",
  },
  tanque_agua: {
    nombre: "Tanque de agua", saber: "agua_cerrada", piedra: 12, ticks: 400,
    primera: "{n} terminó el primer tanque de agua: el agua que se bebe vuelve a él.",
    cronica: "El agua empezó a volver al tanque de {n}.",
  },
  tanque_cultivo: {
    nombre: "Tanque de cultivo", saber: "tanque_cultivo", piedra: 10, ticks: 400,
    primera: "En el tanque verde de {n} subió lo primero que se sembró.",
    cronica: "Creció algo vivo en un tanque cerrado.",
  },
  pozo_calor: {
    nombre: "Pozo de calor", saber: "calor_nucleo", piedra: 40, ticks: 900,
    primera: "El pozo de {n} llegó a la roca que respira calor: el resplandor rojo subió por la boca.",
    cronica: "El corazón de la montaña nos da su calor.",
  },
  sol_de_abajo: {
    nombre: "El sol de abajo", saber: "sol_de_abajo", piedra: 60, ticks: 1200,
    primera: "Encendieron el sol de abajo: la esfera encerrada brilló en su sala.",
    cronica: "Encendimos el sol de abajo.",
  },
};
/** Tope de obras del tramo por ciudad (costo). */
export const OBRAS_SELLADO_TOPE = 64;

/** Cultivos del tanque: lo que da por día a pleno, si pide luz blanca y si da aire (las algas, TANQUE_ALGAS_DA). */
export const CULTIVOS_TANQUE = ["algas", "hongos", "peces"] as const;
export type CultivoTanque = (typeof CULTIVOS_TANQUE)[number];
export const CULTIVO_TANQUE: Readonly<Record<CultivoTanque, { nombre: string; comida: number; luz: boolean; aire: boolean; saber: string }>> = {
  algas: { nombre: "algas", comida: 2, luz: true, aire: true, saber: "tanque_cultivo" },
  hongos: { nombre: "hongos", comida: 4, luz: false, aire: false, saber: "tanque_cultivo" },
  peces: { nombre: "peces", comida: 6, luz: true, aire: false, saber: "tanque_cultivo" },
};
/** Días con el agua limpia hasta que unas algas enfermas sanan solas. */
export const TANQUE_SANA_DIAS = 3;

/** Unidades de agua de un tanque lleno; cada enano bebe tantas por día del agua cerrada de su cuarto. */
export const TANQUE_AGUA_CAP = 100;
export const BEBE_DIA = 1;
/** Lo que repone por día y por tanque una fuente a mano (agua viva a REPONE_R casillas, en su nivel o el de abajo). */
export const REPONE_DIA = 10;
export const REPONE_R = 6;
/** El tanque bajo este % es la señal ("el tanque baja") y se publica `agua_cerrada:baja`. */
export const AGUA_BAJA_PCT = 25;

/** Un cuarto sellado tiene como mucho tantas casillas (un barrio de 64 × 64). */
export const SELLADO_MAX = 4096;
/** Mezcla por hora (en %) con el aire de afuera: alguien pasa por la puerta / la puerta quedó abierta. */
export const MEZCLA_PASO = 5;
export const MEZCLA_ABIERTA = 50;
/** Horas que una puerta queda abierta en la fiesta si nadie la cierra. */
export const FIESTA_H = 8;

/** La planta de aire se gasta: tantas horas de trabajo hasta pararse (el doble de rápido si va forzada). */
export const PLANTA_VIDA_H = 24 * 60;

/** Calor por cuarto (0..100) y sus palabras. */
export const CALOR_TIBIO = 25;
export const CALOR_CALIENTE = 50;
export const CALOR_SOFOCANTE = 75;
export const CALOR_POZO = 40;
export const CALOR_POZO_SUBE = 40;
export const CALOR_SOL = 30;
export const CALOR_DESBORDE = 100;
export const CALOR_VENTILADOR = 30;
/** Lo que pone la roca de cada capa honda (sin capa: 0). */
export const CALOR_CAPA: Readonly<Record<string, number>> = { caverna_honda: 10, roca_honda: 20, mar_de_brasa: 60, fundido: 80 };
/** Aire de afuera por capa honda (%): la roca honda casi no respira; junto a la brasa, nada. El resto, 100. */
export const AFUERA_CAPA: Readonly<Record<string, number>> = { roca_honda: 30, mar_de_brasa: 0, fundido: 0 };
export function palabraCalor(c: number): string {
  return c >= CALOR_SOFOCANTE ? "sofocante" : c >= CALOR_CALIENTE ? "caliente" : c >= CALOR_TIBIO ? "tibio" : "fresco";
}
/** El pozo "se cava de más" si algo abierto a POZO_R casillas llega a tantos niveles del Mar de Brasa. */
export const POZO_R = 6;
export const POZO_MAR_NIVELES = 2;
/** Días que la sala del sol desbordado queda sofocante. */
export const DESBORDE_DIAS = 5;

/** Avisos (días) por dificultad: el calor que sube (invisible) y el sol de abajo sin guardia o sin sello. */
export const SELLADO_AVISO: Readonly<Record<"calmo" | "clasico" | "caotico", { calor: number; sol: number }>> = {
  calmo: { calor: 8, sol: 6 },
  clasico: { calor: 5, sol: 3 },
  caotico: { calor: 3, sol: 1 },
};
export function avisoDe(id: string | undefined): { calor: number; sol: number } {
  return id === "calmo" ? SELLADO_AVISO.calmo : id === "caotico" || id === "desquiciado" ? SELLADO_AVISO.caotico : SELLADO_AVISO.clasico;
}

/** Días seguidos de las pruebas del paso a la era 9: un año de agua cerrada; diez días de aire propio. */
export const PRUEBA_AGUA_DIAS = 60;
export const PRUEBA_AIRE_DIAS = 10;

export const SELLADO_TXT = {
  no: {
    saber: (n: string) => `Todavía no saben hacer: ${n}.`,
    suelo: "Hace falta suelo cavado y libre.",
    ocupado: "Ahí ya hay algo.",
    piedra: (n: number) => `Hacen falta ${n} de piedra.`,
    tope: (n: number) => `No caben más de ${n} obras así.`,
    hondo: "En este mapa no hay roca honda: el pozo de calor espera a lo hondo (la 6c-3).",
    pocoHondo: "El pozo no llega al calor: hay que bajarlo hasta la roca honda.",
    muyHondo: "Ahí la roca ya es brasa: el pozo no aguanta.",
    sinSello: "El sol de abajo pide un cuarto sellado.",
    nada: "Ahí no hay nada del aire cerrado.",
  },
  dicho: {
    puesta: (n: string) => `${n}: queda marcado para levantar.`,
    hecha: (q: string, n: string) => `${q} terminó: ${n}.`,
    quitada: (n: string) => `Se desarmó: ${n}.`,
    cultivo: (c: string) => `El tanque se siembra con ${c}.`,
    abierta: (q: string) => `${q} dejó la puerta sellada abierta.`,
    cerrada: "Cerraron la puerta sellada.",
    guardia: (q: string) => `${q} hace guardia junto al sol de abajo.`,
    aireBajo: (c: string) => `En ${c} la llama baja: el aire se acaba.`,
    aguaBaja: (c: string) => `El tanque de ${c} baja.`,
    piezas: (q: string) => `${q} cambió las piezas de la planta de aire.`,
    sol: (on: boolean) => (on ? "Encendieron el sol de abajo." : "Apagaron el sol de abajo."),
  },
  cuarto: (z: number, n: number) => `el cuarto sellado del nivel ${z} (${n} casillas)`,
  noCierra: "El cuarto no cierra: hay otra salida, una escalera o es más grande que un barrio.",
  causa: {
    fiesta: (q: string) => `en la fiesta ${q} dejó la puerta sellada abierta`,
    abierta: (q: string) => `${q} dejó la puerta sellada abierta`,
    gente: (n: number, da: number) => `son ${n} a respirar y el cuarto fabrica ${da} por hora`,
    tanque: "las algas del tanque enfermaron",
    tanqueSucio: "el agua que repone el tanque viene sucia",
    tanqueSeco: "el tanque de algas se quedó sin agua",
    aguaSinFuente: (d: number) => `el agua cerrada pierde ${d} por día y nada la repone`,
    pozo: "cavaron de más junto al pozo de calor, hacia el Mar de Brasa",
    desmayo: "le faltó el aire en el cuarto sellado",
  },
  cartas: {
    aireBajo: {
      titulo: "El aire se acaba",
      texto: (c: string, pct: number, porque: string) => `En ${c} queda ${pct} % de aire: ${porque}. La llama de las lámparas baja.`,
      causa: "El cuarto sellado gasta más aire del que fabrica.",
    },
    planta: {
      titulo: "La planta de aire se cansa",
      texto: (d: number) => `Las piezas de la planta de aire están gastadas: se parará en unos ${d} días. ¿Las cambian?`,
      causa: "La planta se gasta con las horas de trabajo (más rápido si va forzada); por dentro no se ve.",
      ops: ["Cambiar las piezas", "Que siga así"],
    },
    calor: {
      titulo: "El calor sube",
      texto: (d: number) => `Cavaron de más junto al pozo de calor, hacia el Mar de Brasa: en unos ${d} días el cuarto del pozo será un horno.`,
      causa: "La roca junto a la brasa sube el calor del pozo (no se ve: siempre avisa).",
      ops: ["Bajar el pozo a la mitad", "Dejarlo"],
    },
    sol: {
      titulo: "El sol de abajo sin vigilar",
      texto: (porque: string, d: number) => `${porque}. En ${d} días puede desbordarse. ¿Lo apagan (se pierde su fuerza) o arriesgan?`,
      causa: "El sol de abajo pide guardia y un cuarto sellado.",
      ops: ["Apagarlo", "Arriesgar"],
      sinGuardia: "Nadie hace guardia junto al sol de abajo",
      sinSello: "La sala del sol de abajo ya no está sellada",
    },
    desborda: {
      titulo: "El sol de abajo se desbordó",
      texto: (porque: string) => `${porque}, y el sol de abajo se desbordó: la sala quedó sofocante y la esfera, apagada.`,
      causa: "Se arriesgó con el sol de abajo sin guardia o sin sello.",
    },
  },
  tarjeta: {
    aire: (pct: number, c: string) => `Aire ${pct} % (${c}).`,
    fabrica: (da: number, gasta: number) => `Fabrica ${da} por hora; respiran ${gasta}.`,
    puerta: (abierta: boolean, verde: boolean, quien: string) =>
      abierta ? `Puerta abierta${quien ? `: la dejó ${quien}` : ""}.` : verde ? "Luz verde: cerrada y con aire." : "Luz roja: el aire del cuarto está bajo.",
    agua: (u: number, cap: number) => `Agua ${u}/${cap}.`,
    alcanza: (d: number | null) => (d === null ? "Lo que se pierde se repone." : `Alcanza para ${d} días sin reponer.`),
    sinCuarto: "No está en un cuarto sellado: es un aljibe más.",
    planta: (pct: number, dias: number) => `Trabaja al ${pct} %. Piezas: se para en unos ${dias} días.`,
    plantaParada: "Parada: hay que cambiarle las piezas.",
    sinMedidor: "Nadie mide la fuerza todavía (sin vapor ni rayo): va a pleno.",
    crece: (c: string, pct: number, falta: string) => (pct >= 100 ? `Crecen ${c} al 100 %.` : `Crecen ${c} al ${pct} %: ${falta}.`),
    enfermo: "Las algas están enfermas: no dan aire y gastan uno por hora.",
    calor: (p: string) => `Calor: ${p}.`,
    pozo: (da: number, baja: boolean) => `Da ${da} a la red${baja ? " (bajado a la mitad)" : ""}.`,
    sol: (on: boolean, guardia: string) => (on ? `Encendido: da 600. Guardia: ${guardia || "nadie"}.` : "Apagado."),
  },
  falta: {
    sinRed: "no hay red de rayo que dé luz blanca (llega con la era del Rayo)",
    oscuro: "el barrio está a oscuras",
    agua: "le falta agua",
    calor: "el cuarto está sofocante",
    enfermo: "las algas están enfermas",
    algas: "a los peces les faltan algas que comer",
  },
  cronica: {
    desmayo: (q: string) => `A ${q} le faltó el aire en el cuarto sellado.`,
    asfixia: (q: string) => `${q} se ahogó en el cuarto sellado.`,
  },
};
