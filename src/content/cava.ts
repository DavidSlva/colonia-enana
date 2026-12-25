/**
 * Textos de la colonia que cava sola (systems/cava.ts; ficha 16 de "Construcción: lo hacen ellos, decides tú" en
 * docs/diseno.md; decisión "La colonia baja y abre sus salas", 2026-12-24). Respetan los límites de siempre: la barra
 * en una línea, la causa ≤ 120.
 */

/** Tipos de sala (se guardan por número: agregar al final). */
export const enum SalaTipo {
  Escalera = 1,
  Dormir = 2,
  Despensa = 3,
  Taller = 4,
  Curar = 5,
  /** CAVA-03 (ficha 16b): donde se come. */
  Comedor = 6,
  /** CAVA-03: el cementerio cavado, apartado. */
  Cementerio = 7,
  /** Autonomía, tramo 2: columnas que sostienen un techo ancho (no se cava: se levantan sobre el suelo). */
  Columnas = 8,
  /** Autonomía, tramo 3: la sala donde plantan para comer (se cava y se siembra su suelo). */
  Huerto = 9,
  /** Autonomía, tramo 3: la cantera, roca que se pica solo por la piedra. */
  Cantera = 10,
  /** Autonomía, tramo 6: la Gran Sala de la obra larga (systems/obras-grandes.ts): 9 × 7, mira el vano y no el tope de 24. */
  GranSala = 11,
  /** Autonomía, tramo 6: la galería de exploración, un pasillo de una casilla de ancho con roca alrededor. */
  Galeria = 12,
  /** Autonomía, tramo 7: el templo de Máxima libertad (systems/obras-grandes.ts): 7 × 5, lejos de la bajada y del ruido. */
  Templo = 13,
}

/** Nombre de la sala (la tarjeta) y "el dormitorio" (la barra: "Vamos a abrir el dormitorio aquí"). */
export const SALA_NOMBRE: Readonly<Record<number, string>> = {
  1: "Bajada al nivel de abajo",
  2: "Dormitorio bajo la roca",
  3: "Despensa bajo la roca",
  4: "Taller bajo la roca",
  5: "Cuarto de curar",
  6: "Comedor bajo la roca",
  7: "Cementerio bajo la roca",
  8: "Columnas para el techo",
  9: "Sala del huerto",
  10: "Cantera",
  11: "Gran Sala",
  12: "Galería de exploración",
  13: "Templo bajo la roca",
};
export const SALA_EL: Readonly<Record<number, string>> = {
  1: "la bajada",
  2: "el dormitorio",
  3: "la despensa",
  4: "el taller",
  5: "el cuarto de curar",
  6: "el comedor",
  7: "el cementerio",
  8: "las columnas",
  9: "la sala del huerto",
  10: "la cantera",
  11: "la Gran Sala",
  12: "la galería",
  13: "el templo",
};
/** Para "Así no": qué deja de hacerse solo. */
export const SALA_PLURAL: Readonly<Record<number, string>> = {
  1: "bajadas",
  2: "dormitorios",
  3: "despensas",
  4: "talleres",
  5: "cuartos de curar",
  6: "comedores",
  7: "cementerios",
  8: "columnas",
  9: "salas de huerto",
  10: "canteras",
  11: "grandes salas",
  12: "galerías",
  13: "templos",
};
/** El tipo de sala como lo lee el plano (`planoHook(tipo, i)`). */
export const SALA_PLANO: Readonly<Record<number, string>> = {
  1: "",
  2: "dormir",
  3: "despensa",
  4: "taller",
  5: "curar",
  6: "comedor",
  7: "tumba",
  8: "",
  9: "huerto",
  10: "",
  11: "",
  12: "",
  13: "",
};

/** Por qué ahí (las dos que más pesaron, en la tarjeta). Se guardan por número: agregar al final. */
export const enum SalaRegla {
  Ninguna = 0,
  CercaBajada = 1,
  Plano = 2,
  Seco = 3,
  LejosTaller = 4,
  CercaNucleo = 5,
  Paso = 6,
  RocaSana = 7,
  /** CAVA-02: la moviste tú. */
  Jugador = 8,
  /** CAVA-03: el cementerio, lejos de donde duermen y comen. */
  Apartado = 9,
  /** Autonomía, tramo 2: las columnas, donde el techo queda más lejos de toda pared. */
  Vano = 10,
  /** Autonomía, tramo 3: la bajada y la sala del huerto, debajo de la roca que hiela. */
  SinHelada = 11,
  /** Autonomía, tramo 3: la sala del huerto, con agua a 3 casillas (sin pasar la regla de las 2). */
  AguaCerca = 12,
  /** Zona de cantera (zonas/cantera.ts): la cantera va en la zona que marcaste tú, lejos de la escalera si quieres. */
  Zona = 13,
}
export const SALA_REGLA: readonly string[] = [
  "",
  "A pocos pasos de la bajada",
  "Según el plano de la colonia",
  "Lejos del agua: seco",
  "Lejos del ruido de los talleres",
  "Cerca del fuego del centro",
  "Sobre el eje de paso del plano",
  "Roca sana alrededor, sin agua encima",
  "Donde la pusiste tú",
  "Apartado de donde duermen y comen",
  "Donde el techo queda más lejos de toda pared",
  "Debajo de la roca que hiela: el huerto crece entero",
  "Con agua cerca: el huerto crece entero",
  "En tu zona de cantera",
];

/** La causa después de dos puntos, con minúscula. */
const min = (c: string) => (c ? c[0].toLowerCase() + c.slice(1) : c);

export const CAVA = {
  /** La barra al poner el fantasma: "Vamos a abrir el dormitorio aquí: 7 de 7 duermen a la intemperie." */
  vamos: (t: number, causa: string) =>
    t === 1 ? `Vamos a bajar aquí: ${min(causa)}` : t === 8 ? `Vamos a levantar columnas aquí: ${min(causa)}` : `Vamos a abrir ${SALA_EL[t] ?? "una sala"} aquí: ${min(causa)}`,
  /** La primera bajada con su dormitorio, en una sola línea. */
  vamosPrimera: (causa: string) => `Vamos a bajar y abrir el dormitorio aquí: ${min(causa)}`,
  /** Con "Preguntan todo" o "Así no": la sala espera tu sí. */
  piden: (t: number, causa: string) => `Quieren ${t === 8 ? "levantar" : "abrir"} ${SALA_EL[t] ?? "una sala"} aquí (toca lo punteado para decir sí): ${min(causa)}`,
  hecha: (t: number) => (t === 1 ? "Ya hay bajada al nivel de abajo." : t === 8 ? "Levantaron las columnas: el techo ya tiene dónde apoyarse." : `Abrieron ${SALA_EL[t] ?? "la sala"} bajo la roca.`),
  muda: (quien: string) => `${quien} se muda al dormitorio bajo la roca: allí no llueve ni entran las fieras.`,
  mudan: (n: number) => `${n} se mudan al dormitorio bajo la roca: allí no llueve ni entran las fieras.`,
  pausa: "Paran de cavar sus salas: primero la comida y el agua.",
  esperan: "Tus excavaciones ocupan todas las manos: sus salas esperan.",
  quitada: (t: number) => `Quitaron ${SALA_EL[t] ?? "la sala"}: no ${t === 8 ? "las pondrán" : "cavarán"} ahí en un año.`,
  dejan: (t: number, por: string) => `Dejan de ${t === 8 ? "levantar" : "cavar"} ${SALA_EL[t] ?? "la sala"}: ${por}.`,
  porJugador: "lo marcaste tú",
  porAgua: "apareció agua cerca",
  porBorrado: "borraste su marca",
  si: "Sí: la empiezan en un rato.",
  asiNo: (t: number) => `Ya no ${t === 8 ? "levantan" : "abren"} ${SALA_PLURAL[t] ?? "salas"} solos: te ${t === 8 ? "las" : "los"} pedirán y esperarán tu sí.`,
  solos: (t: number) => `Vuelven a ${t === 8 ? "levantar" : "abrir"} ${SALA_PLURAL[t] ?? "salas"} solos.`,
  /** Causas (≤ 120). */
  causa: {
    arriba: (n: number, de: number) => `${n === de ? `Los ${n}` : `${n} de ${de}`} duermen a la intemperie, sin roca encima.`,
    lleno: (n: number) => `${n === 1 ? "Uno duerme" : `${n} duermen`} arriba: el dormitorio de abajo ya está lleno.`,
    despensa: (n: number) => `La comida (${n}) se guarda al raso: bajo la roca está fresca y a salvo.`,
    taller: (n: number) => (n > 0 ? `Tallaron ${n} herramientas al borde del fuego, sin un lugar para el oficio.` : "Ya son muchos y no hay un lugar para el oficio."),
    curar: "Hay heridos y nadie tiene un cuarto seco donde curarlos.",
    hondo: "El nivel de abajo ya no da más salas secas: bajan uno más.",
    /** Autonomía, tramo 2: un vano sin apoyo cerca de la colonia (la cava pone columnas). */
    vano: (n: number) => `Un techo de ${n} casillas queda lejos de toda pared: sin columnas puede caer.`,
  },
  /** La tarjeta. */
  tarjeta: {
    para: "Para todos",
    cuandoFantasma: "Empiezan en un día: lo punteado es lo que van a cavar.",
    cuandoPide: "Espera tu sí.",
    cuandoCavando: (hechas: number, de: number) => `Cavando: ${hechas} de ${de} casillas.`,
    cuandoEspera: "Esperan: tus excavaciones o la comida van primero.",
    hecha: "Ya está abierta.",
    texto: "La colonia la cava sola siguiendo el plano. ✕ Quitar la deshace (lo cavado queda como hueco), ⊘ No aquí veda el lugar y Así no hace que te la pidan.",
  },
  /** Crónica: la primera bajada y la primera sala. */
  cronicaBajada: "La colonia talló sola su primera bajada hacia la roca.",
  cronicaSala: (t: number) => `La colonia abrió sola ${SALA_EL[t] ?? "su primera sala"} bajo la roca: empezó a vivir abajo.`,
};

/** CAVA-02 y CAVA-03 (ficha 16b, 2026-12-24): Mover una sala, el comedor y el cementerio cavados. */
export const CAVA2 = {
  /** Lo que dice la barra al tocar ↔ Mover. */
  moverAyuda: (t: number) => `↔ Toca dónde abrir ${SALA_EL[t] ?? "la sala"} (junto a lo ya cavado).`,
  /** La tira de la prueba. */
  aquiSi: (n: number) => `Aquí sí: ${n} casillas de roca sana, con su puerta al pasillo.`,
  aquiNo: (por: string) => `Aquí no: ${por}.`,
  abrir: "✓ Abrir aquí",
  cancelar: "✕ Cancelar",
  movida: (t: number) => `Movieron ${SALA_EL[t] ?? "la sala"}: la cavan donde dijiste.`,
  noMover: {
    bajada: "La bajada no se mueve: quítala y la buscan en otra parte.",
    empezada: "Ya empezaron a picarla: quítala y la buscan en otra parte.",
  },
  /** Lo que bloquea, en palabras (la primera regla que falla). */
  por: {
    roca: "ahí no hay roca para cavar",
    agua: "hay agua a menos de 3 casillas: nunca cavan hacia el agua",
    tuyo: "ahí marcaste algo tú (o es Aquí no)",
    pulido: "hay piedra pulida, un muro o una losa",
    obra: "hay una obra o un objeto",
    otra: "ahí ya van a cavar otra sala",
    anillo: "se abriría a otro hueco: la sala necesita roca alrededor y una sola puerta",
    puerta: "no hay pasillo cavado al lado para su puerta",
    grande: "juntaría más de 24 casillas de suelo en el nivel y se derrumbaría",
    borde: "está pegado al borde del mapa",
    apartado: "las tumbas van apartadas: queda muy cerca de donde duermen o comen",
    nivel: "en la superficie no: las salas van bajo la roca",
  },
  causa: {
    comedor: (n: number) => `Ayer comieron ${n} veces de pie, donde los agarró el hambre: no hay un lugar para comer juntos.`,
    comedorMas: (pop: number) => `Ya son ${pop}: el comedor de abajo no da abasto.`,
    tumbas: (n: number) => `${n === 1 ? "Hay una tumba" : `Hay ${n} tumbas`} al raso: los difuntos piden un lugar apartado bajo la roca.`,
    muerto: "Hay un muerto sin sepultura y ningún lugar apartado para él.",
    lleno: "El cementerio de abajo ya no tiene lugar.",
  },
  /** La tarjeta de lo ya abierto. */
  comedorHoy: (n: number) => (n === 0 ? "Ya está abierto. Hoy nadie comió aquí todavía." : `Ya está abierto: hoy comieron aquí ${n === 1 ? "una vez" : `${n} veces`}.`),
  cementerioHoy: (n: number, de: number) =>
    n === 0 ? `Ya está abierto: caben ${de} tumbas y nadie descansa aquí todavía.` : `Ya está abierto: ${n === 1 ? "una tumba ocupada" : `${n} tumbas ocupadas`} de ${de}.`,
  textoHecha: "La colonia la abrió sola siguiendo el plano. ✕ Quitar hace que dejen de usarla (lo cavado queda), ⊘ No aquí veda el lugar.",
  /** Salas equipadas, parte 2: la tarjeta de un dormitorio, un taller, un cuarto de curar o una despensa (sin Quitar). */
  textoEquipada: "La colonia la abrió sola siguiendo el plano y la equipa con lo que sobra. ⊘ No aquí veda el lugar.",
  quitadaHecha: (t: number) => `Dejan de usar ${SALA_EL[t] ?? "la sala"}: lo cavado queda como hueco.`,
  /** Lo que se dice al bajar a comer, una vez (la primera). */
  primeraComida: (quien: string) => `${quien} baja a comer al comedor: bajo la roca y con los suyos.`,
};

/** Autonomía, tramo 2 ("Columnas que sostienen"): la tarjeta de las columnas que la colonia levanta sola. */
export const CAVA_COL = {
  cuandoFantasma: "Empiezan en un día: lo punteado son las columnas.",
  cuando: (hechas: number, de: number) => `Levantando: ${hechas} de ${de} columnas.`,
  cuandoPiedra: (falta: number) => `Esperan piedra: cada columna lleva ${falta} 🪨.`,
  texto: "La colonia las levanta sola donde el techo queda lejos de toda pared. ✕ Quitar las deshace (lo levantado queda), ⊘ No aquí veda el lugar y Así no hace que te las pidan.",
  porSuelta: "ahí ya no queda suelo libre alrededor",
  faltaPiedra: "Las columnas esperan piedra: excava roca o deja de gastarla.",
};

/**
 * Autonomía, tramo 1 ("Destrabar", docs/diseno.md "Enanos que trabajan solos"): lo que marcaste y nadie alcanza no frena
 * a la colonia, y a los 2 días se quita con su causa (≤ 160).
 */
export const CAVA_TUYAS = {
  quitadas: (n: number, z: number) =>
    `Se quitó lo que marcaste para cavar en ${z === 0 ? "la superficie" : `el nivel −${z}`} (${n} ${n === 1 ? "casilla" : "casillas"}): en 2 días nadie pudo llegar. Falta una escalera o un paso.`,
};

/** Autonomía, tramo 3 ("Comer y sacar piedra solos"): las causas de la sala del huerto y la cantera (≤ 120). */
export const CAVA3 = {
  causa: {
    comida: (dias: number) => `Hay comida para ${dias === 1 ? "un día" : `${dias} días`} y ningún lugar bajo la roca donde plantar.`,
    huertos: "Los huertos dan menos de lo que comen y no queda suelo donde plantar.",
    sinHelada: "La roca de arriba hiela en otoño e invierno: bajan uno más para que el huerto crezca entero.",
    abrir: "Para bajar debajo de la roca que hiela hace falta abrir el nivel: la piedra queda para los huertos.",
    piedra: (hay: number, falta: number) => `Hay ${hay} 🪨 y hacen falta ${falta} para los huertos, las hogueras y las herramientas.`,
  },
  /** La barra al plantar solos. */
  plantan: (n: number, donde: string, causa: string) => `Plantan ${n === 1 ? "una casilla" : `${n} casillas`} de huerto ${donde}: ${causa}`,
  enSala: "en la sala del huerto",
  arriba: "al sol, junto al fuego",
  porComida: (dias: number) => `hay comida para ${dias === 1 ? "un día" : `${dias} días`}.`,
  porHuertos: "los huertos dan menos de lo que comen.",
  /** La sala que esperaba al freno de la comida sin picar nada y le guardaba el sitio a la del huerto (o la cantera). */
  porComer: "hay hambre y su lugar hace falta para comer; la vuelven a pedir cuando haya comida",
};
