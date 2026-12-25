/**
 * Textos base de la enfermería (src/core/enfermeria; docs/diseno.md, "Enfermería y zonas", reglas E1 a E11 y fichas
 * E-V1 a E-V9). Tramo EZ0: solo los textos; los usan E1 a E5. Textos propios. Topes: título 32, texto 230, causa 120,
 * opción 40 letras (LIMITES de content/types.ts). Variables entre llaves: {n} quien sufre, {c} quien cura, {d} qué
 * hirió, {x} lo que falta, {h} horas.
 */
import type { ClaseHerida, GradoAtencion, Mal, Tratamiento, TramoTriage } from "../core/enfermeria/api";

/** Nombre de cada clase de herida en la ficha de salud. */
export const CLASE_NOMBRE: Readonly<Record<ClaseHerida, string>> = {
  corte: "Corte",
  hueso: "Hueso roto",
  golpe: "Golpe",
  quemadura: "Quemadura",
  mordida: "Mordida",
  punta: "Punta clavada",
};

/** Lo que pide cada clase, dicho en la ficha ("Pide: coser"). */
export const CLASE_PIDE: Readonly<Record<ClaseHerida, string>> = {
  corte: "Pide coser",
  hueso: "Pide entablillar",
  golpe: "Pide reposo",
  quemadura: "Pide agua fría y musgo",
  mordida: "Pide lavarla bien: se pudre el doble",
  punta: "Pide sacar la punta",
};

/** Grado de la atención. */
export const GRADO_NOMBRE: Readonly<Record<GradoAtencion, string>> = {
  torpe: "torpe",
  sencilla: "sencilla",
  buena: "buena",
  maestro: "de maestro",
};

/** Lo que se hizo, en pasado ("Ovo le cosió la herida"). */
export const HECHO: Readonly<Record<Tratamiento, string>> = {
  lavar: "lavó",
  apretar: "apretó",
  coser: "cosió",
  entablillar: "entablilló",
  reposo: "dejó en reposo",
  musgo: "puso musgo",
  hervida: "lavó con agua hervida",
  sacar: "sacó la punta",
  amputar: "cortó",
  sangrar: "sangró",
};

/** Las causas de la atención (las dos que más pesaron) y lo que faltó (E5). */
export const CAUSA_ATENCION = {
  mano: "{c} tiene buena mano",
  manoPoca: "{c} sabe poco de curar",
  saber: "{c} sabe hacer lo que pedía",
  soloLava: "{c} solo supo lavar y apretar",
  cama: "la cama estaba limpia",
  agua: "había agua a mano",
  luz: "había buena luz",
  limpio: "el cuarto estaba limpio",
  remedio: "tenía remedio",
  cansado: "{c} estaba agotado",
  suerteMas: "le salió mejor que nunca",
  suerteMenos: "le tembló la mano",
} as const;

export const FALTO = {
  cama: "cama de curar",
  sucia: "una cama limpia",
  agua: "agua cerca",
  luz: "luz",
  limpio: "un lugar limpio",
  remedio: "remedio",
  saber: "alguien que supiera {x}",
} as const;

/** Línea de la tarjeta de la herida (E5): grado, dos causas y lo que faltó. */
export const LINEA_ATENCION = "Atención {g}: {a} y {b}; faltó {x}";
export const LINEA_ATENCION_NADA = "Atención {g}: {a} y {b}";
export const SIN_ATENDER = "Nadie la atendió todavía";
export const SIN_ATENDER_HOY = "Nadie la atendió hoy";

/** El riesgo en palabras (E-V9). Sin Mirar antes de tocar, solo `esta_mal`. */
export const RIESGO = {
  esta_mal: "Está mal",
  sana: "Va sanando",
  vigilar: "Hay que vigilarla",
  fiebre: "La fiebre puede llevárselo",
  noche: "Puede morir esta noche",
  horas: "Le quedan unas {h} horas",
} as const;

/** El tramo del triage, en la ficha ("Lo atiende Ovo después de Durna"). */
export const TRIAGE: Readonly<Record<TramoTriage, string>> & { lugar: string; primero: string; nadie: string; grupo: string } = {
  muerte: "Herida de muerte: primero",
  fiebre: "Con fiebre sin atender hoy",
  grave: "Grave sin atender",
  leve: "Leve: cuando haya tiempo",
  lugar: "Lo atiende {c} después de {n}",
  primero: "Primero a {n}",
  nadie: "No hay quien cure",
  grupo: "{k} heridos tras {d}: {c} atiende primero a {n}",
};

/** Nombre de las enfermedades (E11). */
export const MAL_NOMBRE: Readonly<Record<Mal, string>> = {
  tos: "Tos",
  charca: "Fiebre de charca",
  tripa: "Mal de tripa",
};

/** Por qué llegó cada mal (la causa que se lee después). */
export const MAL_CAUSA: Readonly<Record<Mal, string>> = {
  tos: "La trajo {d}; se pega en los cuartos llenos",
  charca: "Agua quieta cerca de las camas",
  tripa: "Comida podrida o agua sucia",
};

/** La carta de muerte por herida: qué lo hirió, qué se hizo, qué faltó y a quién se atendió antes. */
export const CARTA_MUERTE = {
  titulo: "Murió {n}",
  hirio: "Lo hirió {d}",
  hizo: "{c} le {h}",
  nadie: "Nadie llegó a atenderlo",
  falto: "Faltó {x}",
  antes: "{c} estaba con {n}, que vivió",
} as const;

/** La carta de la herida de muerte (lo que ayudaría, regla 10 de la guerra y la tabla de la muerte). */
export const CARTA_HERIDA_MUERTE = {
  titulo: "{n} está muy mal herido",
  texto: "Le quedan unas {h} horas. Llevarlo a una cama de curar y que lo atienda quien sepa curar puede salvarlo.",
} as const;

/** Momentos de primera vez (fichas E-V1 y E-V3). */
export const MOMENTO = {
  rincon: "{c} cuelga el primer musgo",
  cosida: "{c} cose su primera herida",
  tablilla: "{c} pone su primera tablilla",
} as const;

/** El pedido de la colonia (E3): fantasma con su causa. */
export const PIDE_RINCON = "{c} pidió un rincón para curar: {n} se hirió y no había dónde atenderlo";
/** La enfermería temprana (2026-12-24): pedido antes del primer herido. */
export const PIDE_RINCON_ANTES = "{c} pidió un rincón para curar: ya hay techo y comida, y mejor tenerlo listo antes del primer herido";

/** Nombres de los objetos y del cuarto (E-V1, E-V2, E-V7). */
export const NOMBRE = {
  rincon: "Rincón del curandero",
  cama: "Cama de curar",
  cuarto: "Cuarto de curar",
} as const;

// ─── Tramo E1 (2026-12-24): atender, llevar, el rincón y la cama de curar, la ficha de salud ────────────────────────

/** Etiquetas de los trabajos (la ficha: "Atendiendo a Brom"). */
export const TRABAJO = {
  atender: (n: string) => `Atendiendo a ${n}`,
  aAtender: (n: string) => `Va a atender a ${n}`,
  llevar: (n: string) => `Lleva a ${n} a la cama de curar`,
  aLlevar: (n: string) => `Va a buscar a ${n}`,
  armar: (que: string) => `Arma ${que}`,
  aArmar: (que: string) => `Va a armar ${que}`,
} as const;

/** Lo que dice la barra. */
export const DICE = {
  atendio: (c: string, n: string, g: string) => `${c} atendió a ${n}: atención ${g}.`,
  limpia: (n: string, c: string) => `La herida de ${n} sanó limpia: ${c} la atendió bien.`,
  limpiaSola: (n: string) => `La herida de ${n} sanó limpia.`,
  lleva: (c: string, n: string) => `${c} lleva a ${n} a la cama de curar.`,
  rincon: (c: string) => `${c} armó el rincón del curandero: cuelga el primer musgo.`,
  cama: (c: string) => `${c} tendió una cama de curar, con la manta clara.`,
  lavada: "Lavaron la manta de la cama de curar.",
  temprano: "Ya hay techo y comida: la colonia quiere un rincón para curar antes del primer herido.",
  primero: (n: string) => `Atenderán primero a ${n}.`,
  quitado: (que: string) => `Quitaron ${que}.`,
  noaqui: (que: string) => `⊘ Aquí no: ${que} irá a otro lado.`,
  asino: (que: string) => `Así no: ${que} se pedirá antes de armarse.`,
  solos: (que: string) => `${que} vuelve a armarse solo.`,
  sinLugar: (que: string) => `No hallan lugar para ${que}.`,
} as const;

/** Lo que se pide (E3) con su causa: el fantasma la dice en su tarjeta. */
export const PIDE_CAMA = "{c} pidió una cama de curar: {n} se hirió y no había dónde tenderlo";
export const PIDE_CAMA_ANTES = "{c} pidió una cama de curar junto al rincón, para tener dónde tender al primer herido";
export const QUE = { rincon: "el rincón del curandero", cama: "una cama de curar" } as const;

/** La tarjeta del rincón, de la cama y de su fantasma. */
export const TARJETA = {
  rincon: (quien: string, musgo: boolean) =>
    `Banco bajo con manojos colgados y un cubo de agua. Lo armó ${quien}. ${musgo ? "El musgo sirve para las heridas." : "Nadie recuerda cuál de los manojos sirve: el musgo sigue colgado."}`,
  cama: (quien: string, mancha: number, ocupa: string) =>
    `Jergón con manta clara y cabecera de dos piedras. Lo tendió ${quien}. ${mancha === 0 ? "La manta está limpia." : mancha >= 3 ? "La manta está muy manchada: la lavan cuando hay agua cerca." : "La manta tiene manchas."}${ocupa ? ` Ahí cura ${ocupa}.` : ""}`,
  fantasma: (que: string) => `Todavía no está: van a armar ${que} aquí.`,
  espera: "Espera tu sí para armarse.",
} as const;

/** El cuarto de curar deducido (tarjeta del cuarto en obras.ts). Porqué y efecto ≤ 120. */
export const CUARTO_CURAR = {
  nombre: "Cuarto de curar",
  porque: "Tiene una cama de curar y no hay camas de dormir, taller ni fuego adentro.",
  efecto: "Aquí se atiende mejor: cuentan la cama limpia, el agua a mano, la luz y que esté limpio.",
} as const;

/** Lo que falta a un cuarto de curar (E-V7), en palabras. */
export const FALTA_CUARTO = {
  limpias: "camas limpias",
  agua: "agua cerca",
  luz: "luz",
  limpio: "lejos de humo y tumbas",
} as const;

/** Lo que faltó, en la carta de muerte de la fiebre (cláusulas verdaderas del momento). */
export const FALTO_MUERTE = {
  nadie: "nadie la atendió durante la fiebre",
  torpe: (c: string, g: string, x: string) => `${c} la atendió, pero la atención fue ${g}${x ? `: faltó ${x}` : ""}`,
} as const;

/** La línea de la carta de la fiebre. */
export const FIEBRE_LINEA = {
  atiende: (c: string) => `${c} va a atenderla.`,
  atendida: (c: string, g: string) => `${c} ya la atendió (atención ${g}).`,
  nadie: "Todavía nadie la atiende.",
} as const;

/** La ficha de salud (E-V9). */
export const FICHA = {
  titulo: "Salud",
  grave: "Herida grave",
  leve: "Herida leve",
  fiebre: "Con fiebre",
  muerte: "Herida de muerte",
  atiende: (c: string) => `Lo atiende ${c}`,
  espera: (k: number) => (k === 0 ? "Es el próximo en la fila" : `Hay ${k} antes en la fila`),
  primeroHecho: "Lo atienden primero: lo pediste tú",
} as const;

// ─── Tramo E5 (2026-12-24): la pantalla de la enfermería ────────────────────────────────────────────────────────────

/** La ficha de salud completa (E-V9) y la lista de heridos (triage de un vistazo). */
export const SALUD = {
  atencion: (g: string) => `Atención ${g}`,
  sinAtencion: "Sin atender",
  hecho: (que: string) => `Lo que se hizo: ${que}`,
  falto: "Faltó",
  secuela: (s: string) => `Le va a quedar: ${s}`,
  plazo: (h: number) => (h <= 1 ? "Le queda menos de una hora" : `Le quedan unas ${h} horas`),
  pct: (p: number) => `${p} de cada 100`,
  lista: "🩹 Heridos",
  vacia: "No hay heridos.",
  reglaFila: "Primero el que puede morir, después la fiebre sin atender hoy, los graves y los leves. Puedes cambiar a quién primero.",
  ficha: "Ficha",
  atiende: (c: string) => `Lo atiende ${c}`,
  atendio: (c: string) => `Lo atendió ${c}`,
  proximo: "Es el próximo",
  antes: (k: number) => (k === 1 ? "Hay 1 antes" : `Hay ${k} antes`),
  nadieCura: "Nadie sabe curar: lo atenderán cuando alguien pueda",
  boton: (n: number) => `🩹 ${n}`,
  botonAyuda: (n: number) => (n === 1 ? "1 herido: ver la fila" : `${n} heridos: ver la fila`),
} as const;

/** El cuarto de curar en su tarjeta (E-V7): "Cuarto de curar · buena · 2 camas limpias de 2 · falta: agua cerca". */
export const CUARTO_CURAR_TARJETA = {
  grado: (g: string) => `Se atiende ${g}`,
  camas: (l: number, n: number) => (n === 1 ? (l ? "1 cama limpia" : "1 cama, manchada") : l === 1 ? `1 cama limpia de ${n}` : `${l} camas limpias de ${n}`),
  nadaFalta: "No le falta nada",
  falta: (x: string) => `Falta: ${x}`,
  tuyo: "Lo marcaste tú",
} as const;

// ─── Tramo E3 (2026-12-24): la muerte que decide la atención ─────────────────────────────────────────────────────────

/**
 * Las cláusulas de la causa de una muerte por herida (herida de muerte o fiebre), todas verdaderas en el momento: qué lo
 * hirió, qué se hizo (o que nadie llegó), qué faltó y a quién se atendió antes. Se unen con "; " en una sola frase que
 * va tras "murió de sus heridas." en la carta y queda en la ficha y la crónica ("¿Por qué?").
 */
export const MUERTE = {
  hirio: (d: string) => `Lo hirió ${d}`,
  nadie: (cuanto: string) => `nadie llegó a atenderlo en ${cuanto}`,
  atendio: (c: string, cuanto: string, hecho: string, g: string) => `${c} lo atendió a ${cuanto} (${hecho}; atención ${g})`,
  campo: (c: string, g: string) => `${c} lo atendió en el camino (atención ${g})`,
  campoNadie: "lejos de casa, nadie sabía curar",
  faltaba: (x: string) => `faltaba ${x}`,
  antes: (c: string, n: string) => `${c} estaba con ${n}`,
  sinCurandero: "nadie en la colonia sabía curar",
  sinCama: "no había cama de curar",
  /** El origen dicho en una sola palabra (la vuelta de la marcha, la hueste). */
  origenCorto: (o: string) => (o === "guerra" ? "Volvió herido de la guerra" : o === "hueste" ? "Lo hirió la hueste" : `Lo hirió ${o}`),
  // La fiebre (heridas.ts): la misma frase, con lo que pasó en la herida.
  fiebre: "la herida se le infectó y la fiebre no cedió",
  fiebreAtendio: (c: string, g: string) => `${c} la atendió durante la fiebre (atención ${g})`,
  fiebreAntes: (c: string, g: string) => `${c} la atendió al principio (atención ${g}), pero nadie durante la fiebre`,
  fiebreNadie: (cuanto: string) => `nadie la atendió en ${cuanto}`,
  sinHoguera: "no había una hoguera encendida",
  anciano: "A su edad, las heridas sanan mal.",
  /** "a las 3 horas", "en 9 horas", "en 3 días". */
  horas: (h: number) => (h === 1 ? "1 hora" : `${h} horas`),
  dias: (d: number) => (d === 1 ? "1 día" : `${d} días`),
} as const;

/** La carta del corte que se desangra (caótico, `Dificultad.desangra`): pasa a herida de muerte, con su aviso. */
export const DESANGRA = {
  titulo: (n: string) => `${n} se desangra`,
  texto: (nombre: string, h: number) =>
    `Nadie le apretó el corte a ${nombre} y no deja de sangrar. Le quedan unas ${h} horas: que lo atienda quien sea, aunque solo sepa lavar y apretar.`,
  causa: "Un corte grave que nadie apretó en dos horas.",
  dice: (n: string) => `${n} se desangra: nadie le apretó el corte.`,
  salvado: (n: string) => `${n} dejó de sangrar y vive, pero queda grave.`,
} as const;

/**
 * La carta de la mordida grave que nadie atendió (Desquiciado, `Dificultad.mordidaMata`; caos en tres, 2026-12-25): pasa a
 * herida de muerte, con su aviso. Título ≤ 32, texto ≤ 230, causa ≤ 120.
 */
export const MORDIDA_MUERTE = {
  titulo: (n: string) => `La mordida de ${n} empeora`,
  texto: (nombre: string, h: number) =>
    `Nadie le lavó ni le vendó la mordida a ${nombre}: se hinchó y le sube la fiebre. Le quedan unas ${h} horas: que lo atienda quien sea, aunque solo sepa lavar y apretar.`,
  causa: (h: number) => `Una mordida grave que nadie atendió en ${h} horas.`,
  dice: (n: string) => `La mordida de ${n} empeora: nadie se la lavó.`,
  salvado: (n: string) => `${n} pasó lo peor de la mordida y vive, pero queda grave.`,
} as const;

// ─── Tramo E2 (2026-12-24): tratamientos, saberes de curar y secuelas ────────────────────────────────────────────────

/** Lo que pedía y no se supo hacer (va en "faltó alguien que supiera {x}"). */
export const NO_SUPO: Readonly<Record<ClaseHerida, string>> = {
  corte: "coser el corte",
  hueso: "entablillar",
  golpe: "",
  quemadura: "curar la quemadura",
  mordida: "lavar la mordida",
  punta: "sacar la punta",
};

/** La barra, con los tratamientos nuevos. */
export const DICE_E2 = {
  musgo: (c: string, n: number) => `${c} juntó musgo de herida (${n} manojos en el rincón).`,
  tablilla: (c: string, n: string) => `${c} le puso una tablilla a ${n}.`,
  cosio: (c: string, n: string) => `${c} le cosió el corte a ${n}.`,
  derecho: (n: string) => `El hueso de ${n} soldó derecho: no cojea.`,
  muleta: (c: string, n: string) => `${c} talló una muleta para ${n}.`,
} as const;

/** Las secuelas que deja una herida según cómo se trató (E8), en la barra, la crónica y el pensamiento. */
export const SECUELA_E2 = {
  cojera: { dice: (n: string) => `${n} cojea: el hueso soldó torcido.`, pensamiento: "Cojea desde que se rompió el hueso" },
  mano: { dice: (n: string) => `${n} quedó con la mano torpe: la mordida se le pudrió.`, pensamiento: "La mano no le responde" },
  cara: { dice: (n: string) => `${n} lleva una cicatriz grande: nadie le cosió el corte.`, pensamiento: "Lleva una cicatriz grande" },
  ojo: { dice: (n: string) => `${n} perdió un ojo.`, pensamiento: "Le falta un ojo" },
} as const;

/** La ficha de salud con Mirar antes de tocar: qué necesita y cuánto riesgo (E-V9). */
export const MIRAR = {
  pct: (p: number) => `Riesgo: ${p} de cada 100`,
  sabe: (c: string) => `${c} sabe mirar la herida antes de tocarla`,
} as const;

/** Lo que dice la ficha de la secuela y de la muleta. */
export const FICHA_E2 = {
  conMuleta: (autor: string) => `Anda con la muleta que le talló ${autor}`,
  sinMuleta: "Cojea: todavía no tiene muleta",
} as const;

/** Momentos y crónica de las primeras veces que no son de un saber (la primera muleta). */
export const MOMENTO_E2 = {
  muleta: { nombre: "La primera muleta", tira: (c: string, n: string) => `${c} talla la primera muleta, para ${n}` },
} as const;

// ─── Tramo E6 (2026-12-25): la enfermería por era (src/core/enfermeria/eras.ts) ────────────────────────────────────────
// Reglas E4, E8 y E9 de "Enfermería y zonas" y fila E6 de "Fase 10: tramos paralelos y sus contratos" (docs/diseno.md);
// decisión "Enfermería E6: la medicina por era" (docs/decisiones.md). Textos propios.

/**
 * Los saberes de curar del Bronce, salidos de SABER_FUTURO (Bronce jugable ya abrió la era): Cuchillo limpio (sacar la
 * punta y amputar con carta, aprobado por David el 24 de diciembre), Sacar la sangre mala (saber equivocado y raro,
 * aprobado ese día), su desmentida "La sangre no se saca" y Pata de roble. `content/saber.ts` los suma al final de
 * DESCUBRIMIENTOS: como los demás del Bronce, no se indagan antes de su era y, sin tocarse, el bloque del saber no los
 * escribe. Ids y orden se guardan: agregar al final.
 */
export const SABER_CURAR_BRONCE: readonly import("../core/saber/api").DescubrimientoDef[] = [
  {
    id: "cuchillo_limpio",
    name: "Cuchillo limpio",
    domain: "salud",
    era: "bronce_runas",
    requires: [["agua_hervida"], ["fundicion"]],
    skill: "medicina",
    minLevel: 3,
    cost: 16,
    unlocks: ["sacar", "amputar"],
    text: "Un filo de metal pasado por el fuego: se saca la punta clavada y, si la fiebre no cede, se corta para salvar.",
    why: ["{n} vio que la punta de flecha que nadie sacó pudría la carne alrededor.", "{n} pasó el cuchillo de bronce por la brasa antes de abrir el absceso."],
    seVe: {
      vista: "Quien lo sabe saca la punta clavada (la ficha dice \"sacó la punta\"); con fiebre en un brazo o una pierna llega la carta de dos caminos con la cuenta de cada uno; el amputado anda con muleta o pata de roble.",
      donde: ["interfaz", "mapa"],
      pendiente: "El cuchillo de bronce en la mano del que corta y junto al rincón (vista 3D).",
    },
    ensena: "oficio",
    escrito: true,
    concepto: "filo que salva",
    primeraVez: "{n} saca la primera punta con el cuchillo limpio",
  },
  {
    id: "sangria",
    name: "Sacar la sangre mala",
    domain: "salud",
    era: "bronce_runas",
    requires: [["hierba_herida"], ["rito"]],
    skill: "medicina",
    minLevel: 1,
    cost: 10,
    unlocks: ["sangrar"],
    text: "Creen que la fiebre es sangre mala y la sacan con un corte: en verdad debilita al febril.",
    rare: true,
    why: ["{n} soñó que los espíritus de la roca pedían la sangre del que ardía.", "{n} vio que el febril dormía después de sangrar y creyó que sanaba."],
    seVe: {
      vista: "A los febriles se les saca sangre: la ficha dice \"sangró\" y que se la sacaron; la atención baja un grado y la barra lo cuenta.",
      donde: ["interfaz"],
      pendiente: "El cuenco con la sangre junto al febril (vista 3D).",
    },
    ensena: "oficio",
    concepto: "sangre mala",
    primeraVez: "{n} le saca la sangre mala a un febril",
  },
  {
    id: "sangre_no_se_saca",
    name: "La sangre no se saca",
    domain: "salud",
    era: "bronce_runas",
    requires: [["sangria"]],
    when: "sangrados_muertos>=3",
    skill: "medicina",
    minLevel: 6,
    cost: 10,
    unlocks: ["sangre_limpia"],
    text: "Un curandero que vio morir a los sangrados lo dice: la sangre no se saca. Nadie vuelve a sangrar al febril.",
    why: ["{n} contó a los sangrados que murieron y a los que no, y los números no mentían."],
    seVe: {
      vista: "La carta y la crónica dicen quién la desmintió y a quiénes vio morir; desde ese día la ficha ya no dice \"sangró\".",
      donde: ["interfaz"],
    },
    ensena: "oficio",
    escrito: true,
    concepto: "sangre que se queda",
    primeraVez: "{n} dice que la sangre no se saca",
  },
  {
    id: "pata_roble",
    name: "Pata de roble",
    domain: "salud",
    era: "bronce_runas",
    requires: [["carpinteria"]],
    skill: "artesania",
    minLevel: 3,
    cost: 14,
    unlocks: ["pata_roble"],
    text: "Una pierna de madera que encaja en el muñón: el cojo vuelve a andar sin muleta.",
    why: ["{n} talló una pata para la mesa coja y miró la pierna de su tío."],
    seVe: {
      vista: "El cojo anda con su pata de madera en lugar de la muleta; la barra y la crónica dicen quién se la talló.",
      donde: ["mapa", "interfaz"],
    },
    ensena: "oficio",
    escrito: true,
    concepto: "pierna de roble",
    primeraVez: "{n} talla la primera pata de roble",
  },
];

/** Los saberes de curar de las eras 4 a 6 que siguen en SABER_FUTURO (la rama de las eras jugables los moverá). */
export const SABER_CURAR_FUTURO: readonly string[] = ["mano_bronce", "casa_curar", "libro_cura"];

/** La clave que abre cada saber de E6 (`sim.saber.unlocked`). */
export const CLAVE_E6: Readonly<Record<string, string>> = {
  cuchillo_limpio: "amputar",
  sangria: "sangrar",
  sangre_no_se_saca: "sangre_limpia",
  pata_roble: "pata_roble",
  mano_bronce: "mano_bronce",
  casa_curar: "casa_curar",
  libro_cura: "libro_cura",
};

/** Números del tramo E6 (enteros). */
export const E6 = {
  /** Horas de fiebre sin ceder antes de la carta de cortar (E9). */
  ampEsperaHoras: 12,
  /** Riesgo de morir del corte: base − atención × atencion / 100, con piso (calmo: 0). */
  ampBase: 30,
  ampAtencion: 25,
  ampPiso: 3,
  /** Días de reposo tras cortar. */
  ampDias: 6,
  /** Puntos que la sangría le quita a la atención (un grado) y días más de convalecencia. */
  sangriaPena: 25,
  sangriaDias: 1,
  /** Sangrados muertos que hacen falta para la desmentida y medicina de quien la dice. */
  desmentidaMuertos: 3,
  desmentidaMedicina: 6,
  /** % del camino que adelanta haberlo visto (abre la línea de "La sangre no se saca"). */
  desmentidaExpone: 50,
  /** Leña de una pata de roble; lingotes de una mano de bronce. */
  pataLena: 2,
  manoLingote: 1,
  /** Casa de curar: jabón (pila), lo que suma al remedio, cuánto cuesta (leña para la ceniza y grasa de lo asado) y camas. */
  jabonMax: 6,
  jabonRemedio: 5,
  enanosPorCama: 8,
  /** El libro del que cura enseña un saber de curar cada tantos días. */
  libroDias: 5,
} as const;

/** La carta de cortar para salvar (E9). Topes: título 32, texto 230, causa 120, opción 40. */
export const AMPUTAR = {
  titulo: (n: string, pierna: boolean) => `¿Cortarle ${pierna ? "la pierna" : "la mano"} a ${n}?`,
  texto: (n: string, c: string, pierna: boolean, a: number, b: number) =>
    `La fiebre de ${n} no cede. ${c} sabe cortar con el cuchillo limpio. Si se corta: ${a} de cada 100 mueren, y queda sin ${pierna ? "la pierna" : "la mano"}. ` +
    (b > 0 ? `Si no: ${b} de cada 100 mueren de la fiebre.` : "Si no: la fiebre sigue, aunque aquí no mata."),
  opciones: ["Cortar", "No cortar"] as const,
  causa: "Una herida en un brazo o una pierna se pudrió y la fiebre no cede.",
  corto: (c: string, n: string, pierna: boolean) => `${c} le cortó ${pierna ? "la pierna" : "la mano"} a ${n}: la fiebre se fue con ella.`,
  murio: (c: string, pierna: boolean, g: string) =>
    `La fiebre no cedía y se eligió cortar: ${c} le cortó ${pierna ? "la pierna" : "la mano"} (atención ${g}), y no resistió el corte.`,
  noSe: (n: string) => `No se corta: ${n} pelea la fiebre como está.`,
  tarde: (n: string) => `Ya no hace falta cortar: la fiebre de ${n} pasó.`,
  sinQuien: (n: string) => `Nadie que sepa cortar puede atender a ${n} ahora.`,
  pensamiento: (pierna: boolean) => (pierna ? "Le cortaron la pierna" : "Le cortaron la mano"),
} as const;

/** La sangría (saber equivocado) y su desmentida. */
export const SANGRIA = {
  causa: (c: string) => `${c} le sacó sangre`,
  dice: (c: string, n: string) => `${c} le sacó la sangre mala a ${n}: dicen que así baja la fiebre.`,
  desmentida: {
    titulo: "La sangre no se saca",
    texto: (c: string, ns: string) => `${c} vio morir a los sangrados (${ns}) y lo dijo delante de todos: la sangre no se saca. Desde hoy nadie sangra al febril.`,
    causa: "Murieron tres a los que se les sacó sangre, y un curandero de mano larga contó por qué.",
    porque: (ns: string) => `Murieron sangrados: ${ns}.`,
  },
} as const;

/** Las prótesis (E8, E-V6) y la casa de curar y el libro (eras 4 a 6). */
export const PROTESIS = {
  pata: (c: string, n: string) => `${c} le talló a ${n} una pata de roble: vuelve a andar sin muleta.`,
  mano: (c: string, n: string) => `${c} coló para ${n} una mano de bronce: la mano vuelve a cargar.`,
  manoMomento: { nombre: "La primera mano de bronce", tira: (c: string, n: string) => `${c} cuela la primera mano de bronce, para ${n}` },
  jabon: (n: number) => `En la casa de curar ya se hace jabón de ceniza y grasa (${n} en la repisa).`,
  libro: (n: string, s: string) => `${n} aprendió «${s}» del libro del que cura, sin maestro.`,
} as const;
