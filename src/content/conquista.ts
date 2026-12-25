/**
 * Fase 11, tramo 11f (src/core/conquista): números y textos de la conquista ("La conquista" en docs/diseno.md, fase 11;
 * decisión "Fase 11, tramo 11f: la conquista" en docs/decisiones.md). Solo datos y frases propias (cimiento 3). Cartas
 * con los topes de siempre: título 32, texto 230, causa 120.
 *
 * LO DE GUSTO (pregunta 20 de "Preguntas abiertas para David", sus siete preguntas en "Preguntas para David (de gusto)"
 * de la fase 11): mientras David no conteste, vale la recomendación escrita, y cada una es un número o una palabra de
 * este archivo, así cambiarla es barato:
 *  1. La gente de la ciudad tomada SE QUEDA con su lengua, sus parientes y su rencor; las familias que quieren se van con
 *     su clan (`IRSE_PCT`; con 100 se irían todos y la ciudad quedaría vacía). Nadie es expulsado ni vendido.
 *  2. NO SE ARRASA: tomar o dejar. No hay ningún camino en el código que arrase o extermine (regla 4 de la fase 9).
 *  3. DESDE EL VAPOR: `ERA_CONQUISTA` (índice de `ERAS`; el Vapor es el 6). Antes, el vasallaje del Hierro de la 9a.
 *  4. EL CLAN SIN CIUDADES QUEDA COMO PUEBLO SIN TIERRA: `SIN_CIUDAD = "sin_tierra"` (su gente sigue en sus cohortes,
 *     guarda el rencor y puede recuperar su ciudad); con `"se_dispersa"` el clan se disolvería al perderla.
 */

/** 3 · Desde qué era se puede tomar una ciudad (índice de ERAS: 6 = Vapor, `ERA_INDICE_INDUSTRIA.vapor`). */
export const ERA_CONQUISTA = 6;

/** 4 · Qué pasa con el clan que pierde su única ciudad. */
export type SinCiudad = "sin_tierra" | "se_dispersa";
export const SIN_CIUDAD: SinCiudad = "sin_tierra";

/** 1 · % de su gente que se va con su clan al caer la ciudad (las familias que quieren), según cómo cayó. */
export const IRSE_PCT = { rendicion: 10, asalto: 25 } as const;

export const CONQUISTA = {
  /** Pedir la rendición: la aceptan si van perdiendo (quienGana de la 9a) y su peso de la guerra llega a esto... */
  rendicionPeso: 40,
  /** ...o si les ganamos al menos esta diferencia de choques. */
  rendicionChoques: 2,
  /** Días entre dos cartas de "¿Pedimos {ciudad}?" en la misma guerra (una estación). */
  ofertaDias: 15,
  /** Años de tregua de la paz que entrega la ciudad. */
  treguaAnios: 2,
  /** Tope de ciudades del pueblo en las eras 7 a 9 (= CIUDADES_TOPE_INDUSTRIA; las tomadas cuentan). */
  tope: 12,
  /** Guarnición por nivel (ninguna, poca, mucha): % de su gente que son guardias nuestros (ganasRevuelta cuenta hasta 20). */
  guarnicionPct: [0, 6, 14] as readonly number[],
  /** Nivel de guarnición con que queda la ciudad al caer. */
  guarnicionInicial: 1,
  /** Comida por guardia y por día que sale de lo nuestro (el tren la lleva). Sin comida, la guarnición vuelve. */
  racionGuardia: 1,
  /** Apego de la ocupada: base, y lo que resta "nos tomaron" (se gasta un punto por año: generaciones). */
  apegoBase: 50,
  tomaronAsalto: 30,
  tomaronRendicion: 15,
  /** Lo que resta que su clan siga vivo y sin tierra (los llama). */
  clanLosLlama: 10,
  /** Lo que suma cada año sin alzarse (hasta el tope). */
  paz: 2,
  pazMax: 20,
  /** Lo que resta cada revuelta perdida (un rencor más; se gasta un punto por año). */
  rencorRevuelta: 15,
  /** Movimiento del apego por día hacia su meta. */
  apegoPaso: 1,
  /** Bodas por año: una por cada tantos guardias (con al menos un guardia, una cada `bodasGuardias`). */
  bodasGuardias: 4,
  /** Parientes que cuentan las bodas que la 9a ya hizo con ese clan. */
  porBoda9a: 2,
  /** Revuelta: % de sus adultos que se alzan por cada punto de ganas sobre el umbral... (y siempre al menos este %). */
  alzanPct: 30,
  /** Fuerza por guardia: Combate y armas de la guarnición (gente del Vapor). */
  guardiaCombate: 8,
  guardiaArma: 12,
  guardiaArmadura: 6,
  lancesMax: 6,
  /** Tributo de la tomada por estación (piedra por cada 10 de su gente) mientras sus ganas sean bajas. */
  tributoPor10: 1,
  tributoGanasMax: 50,
  /** Los demás clanes lo ven: rencor contra nosotros ("codicia de tierra") y confianza que baja; más a sus parientes. */
  rencorOtros: 15,
  rencorParientes: 30,
  confianzaOtros: -10,
  confianzaParientes: -25,
  rencorClan: 60,
  /** Devolverla: confianza que sube con el clan. */
  devolverConfianza: 25,
} as const;

const plural = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;

export const CONQUISTA_TXT = {
  objetivo: "tomar su ciudad",
  ofertaTitulo: (c: string) => `¿Pedimos ${c}?`,
  ofertaTexto: (c: string, gana: string) =>
    `${gana} La Voz dice: "o nos entregan ${c}, o vamos por ella". Su gente se quedaría con nosotros, con su lengua y su rencor; las familias que quieran se irían con los suyos.`,
  ofertaCausa: (c: string, dias: number) => `La guerra con los ${c} lleva ${plural(dias, "día", "días")} y vamos ganando.`,
  opPedir: "Que nos la entreguen",
  opAsaltar: "Asaltarla",
  opNo: "No, solo la paz",
  noCabe: (n: number) => `El pueblo ya tiene ${n} ciudades: no cabe otra.`,
  rechazan: (c: string, frase: string) => `Los ${c} no entregan su ciudad: ${frase.charAt(0).toLowerCase()}${frase.slice(1)}`,
  clausula: (c: string) => `entregan ${c}`,
  cae: {
    titulo: (c: string) => `${c} cae`,
    texto: (c: string, como: string, quedan: number, van: number, g: number) =>
      `${c} es nuestra ${como}. Se quedan ${quedan}, con su lengua y su rencor; ${van} se van con los suyos. Quedan ${plural(g, "guardia nuestro", "guardias nuestros")}. En su plaza ponemos el mojón con nuestra marca.`,
    rendicion: "por los términos de paz",
    asalto: "por asalto",
    causa: (c: string) => `Los ${c} perdieron la guerra. Todos los clanes lo sabrán.`,
    cronica: (c: string, como: string, clan: string) => `${c} cae ${como}: la ciudad de los ${clan} queda ocupada por los nuestros.`,
    sinTierra: (clan: string) => `Los ${clan} quedan como pueblo sin tierra: viven entre otros y guardan el rencor.`,
    dispersa: (clan: string) => `Los ${clan}, sin su ciudad, se dispersan entre los demás clanes.`,
  },
  mundo: (clan: string, anio: number) => `por la ciudad de los ${clan} que tomaron (año ${anio})`,
  parte: {
    falta: (apego: number) => `Les falta apego (${apego} de 100)`,
    lengua: "Hablan otra lengua",
    anios: (a: number) => (a <= 0 ? "Es el primer año de la ocupación" : `Llevan ${plural(a, "año", "años")} ocupados: todavía es reciente`),
    guardia: (n: number, pct: number) => `La guarnición: ${plural(n, "guardia", "guardias")} (${pct} % de su gente)`,
    parientes: (n: number) => `Parientes entre los dos pueblos: ${n}`,
    dificultad: (pct: number) => `Cómo se toma la gente de fuera en esta partida (${pct} %)`,
  },
  apego: {
    base: "Lo de siempre de una ciudad de otro pueblo",
    tomaron: (asalto: boolean) => (asalto ? "Nos tomaron por la fuerza" : "Nos entregaron en los términos de paz"),
    llama: (clan: string) => `Los ${clan} siguen vivos y los llaman`,
    paz: (a: number) => `${plural(a, "año", "años")} sin alzarse`,
    rencor: "Una revuelta perdida",
  },
  hambreGuardia: (c: string) => `No hay comida para la guarnición de ${c}: los guardias vuelven a casa.`,
  murmura: {
    titulo: (c: string) => `En ${c} murmuran`,
    texto: (c: string, ganas: number, dias: number, tres: string) =>
      `Gente de ${c} se junta de noche (ganas de alzarse ${ganas}). Si nada cambia, en unos ${plural(dias, "día", "días")} se alzan. Pesa: ${tres}.`,
    causa: (c: string) => `Es gente de otro pueblo: siempre se sabe antes. Las causas están en la fila de ${c}.`,
    opGuardia: "Mandar más guarnición",
    opDevolver: "Devolverla a los suyos",
    opEsperar: "Esperar",
    calma: (c: string) => `En ${c} dejaron de murmurar.`,
    maxGuardia: (c: string) => `${c} ya tiene toda la guarnición que podemos mandar.`,
  },
  alza: {
    titulo: (c: string) => `${c} se alza`,
    gananEllos: (c: string, clan: string) => `${c} se alzó y la guarnición no pudo sostenerla: vuelve a ser de los ${clan}, que no lo olvidan.`,
    sinGuardia: (c: string, clan: string) => `${c} se alzó sin un solo guardia nuestro: vuelve a ser de los ${clan}, sin sangre.`,
    ganamos: (c: string) => `${c} se alzó y la guarnición la sostuvo. Sigue ocupada, con un rencor más.`,
    causa: (ganas: number) => `Sus ganas de alzarse llegaron a ${ganas} y nada las bajó en los días de los murmullos.`,
    cronica: (c: string, gana: boolean) => (gana ? `${c} se alzó y volvió a ser de los suyos.` : `${c} se alzó y la guarnición la sostuvo.`),
  },
  devuelta: {
    titulo: (c: string) => `${c} vuelve a los suyos`,
    texto: (c: string, clan: string) => `Devolvimos ${c} a los ${clan}. Se van los guardias y queda el mojón con nuestra marca.`,
    cronica: (c: string, clan: string) => `${c} vuelve a los ${clan} por las buenas.`,
  },
  tomada: {
    titulo: (c: string) => `${c} es nuestra`,
    texto: (c: string, anios: number) => `${plural(anios, "año", "años")} sin alzarse: ${c} ya es una ciudad nuestra, díscola. "Nos tomaron" se dirá allí por generaciones, y su habla se mezcla despacio con la nuestra.`,
    causa: (parientes: number) => `Pasaron los años de la ocupación sin revuelta; hay ${plural(parientes, "pariente", "parientes")} entre los dos pueblos.`,
    cronica: (c: string) => `${c} deja de ser ocupada: es nuestra.`,
  },
  tributo: (c: string, n: number) => `${c} manda ${n} de piedra este año de tributo.`,
  fila: {
    ocupada: (c: string, ganas: number, g: number) => `${c} · ocupada · ganas de alzarse ${ganas} · ${plural(g, "guardia", "guardias")}`,
    murmura: (c: string, ganas: number, dias: number) => `${c} · murmuran: se alzan en ${plural(dias, "día", "días")} (ganas ${ganas})`,
    tomada: (c: string) => `${c} · tomada · díscola`,
  },
} as const;
