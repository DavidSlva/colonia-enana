/**
 * CONTRATO de la fase 5 ("Conocimiento y primera transición") entre sus tres partes:
 *  - El saber (src/core/saber/): descubrimientos como datos, portadores, enseñanza, pérdida y líneas de indagación.
 *  - Las eras (src/core/eras/): los cinco medidores, la transición con su crisis, el legado y el retroceso.
 *  - La pantalla (src/client/saber-ui.ts, eras-ui.ts y saber-data.ts, que arma los datos en el worker).
 * Las vistas y las órdenes que cruzan de una parte a otra se definen aquí. Los cambios se anotan en docs/decisiones.md.
 *
 * Todo en enteros. Los ids se guardan en partidas: agregar al final, nunca reordenar ni reutilizar.
 */

import { ERAS_FUTURAS } from "../edades/api";
import { ERAS_INDUSTRIA } from "../industria/api";

/** Dominios del saber (docs/diseno.md, "Dominios"). */
export const DOMINIOS = ["subsistencia", "materiales", "energia", "construccion", "salud", "transporte", "guerra", "instituciones", "pensamiento", "arcano"] as const;
export type Dominio = (typeof DOMINIOS)[number];

/**
 * Eras, en orden. Las tres primeras desde la fase 5 y el Bronce jugable; crecen al final con las eras 4 a 6
 * (`ERAS_FUTURAS` de edades/api.ts, tramo 10g) y las 7 a 9 (`ERAS_INDUSTRIA` de industria/api.ts, tramo 11h), rama
 * `eras-jugables` (2026-12-25). Se guardan por índice: nunca se reordenan.
 */
export const ERAS = ["piedra_viva", "asentamiento", "bronce_runas", ...ERAS_FUTURAS, ...ERAS_INDUSTRIA] as const;
export type EraId = (typeof ERAS)[number];

/**
 * Un descubrimiento es un DATO (src/content/saber.ts), no código. Los efectos se nombran con `unlocks`
 * (cadenas que los sistemas consultan con `Saber.has`/`Saber.unlocked`), así el contenido crece sin tocar sistemas.
 */
export interface DescubrimientoDef {
  id: string; // "fuego_guardado", "hongo_sembrado"…
  name: string; // propio, nada copiado
  domain: Dominio;
  era: EraId; // era a la que pertenece (para el medidor de conocimiento)
  /** Saber previo: lista de grupos; cada grupo es "cualquiera de estos". Todos los grupos deben cumplirse. */
  requires: string[][];
  /** Condición material/social, con la misma gramática de condiciones del motor de eventos (src/core/events/conditions.ts). */
  when?: string;
  /** Oficio que da la chispa (SKILLS de people/api.ts) y nivel mínimo del enano que tenga la idea. */
  skill: string;
  minLevel: number;
  /** Costo base en "días de indagación" de un enano asignado; crece con los ya sabidos del dominio. */
  cost: number;
  /** Qué abre: claves que los sistemas consultan ("huerto_cultivado", "ceramica", "almacen"…). */
  unlocks: string[];
  /** Frase corta de qué cambia, para la carta y el panel (pantalla chica). */
  text: string;
  /** Raro: solo aparece como línea si se da una situación (ruina, desastre, arrebato creador). */
  rare?: boolean;
  /** Clave del medidor de conocimiento: true si cuenta como "descubrimiento clave" de su era. */
  key?: boolean;
  // --- Campos opcionales agregados por el agente del saber (docs/decisiones.md, "Fase 5: el saber") ---
  /** Saber común: lo aprende todo el clan de los adultos (también los niños) y lo traen los migrantes adultos. */
  common?: boolean;
  /** Solo Piedra Viva: cuántos fundadores lo saben al empezar (los de mejor oficio). Sin él y sin `common`, 3. */
  founders?: number;
  /** Frases de la chispa ({n} = quien tuvo la idea). La pantalla recibe la elegida en LineaView.why. */
  why?: string[];
  /** Riesgo de indagarlo, en una frase ("puede quemar el taller"), para LineaView.risk. */
  risk?: string;
  /**
   * Fase 6e (cimiento 19, "lo que se descubre se ve"): qué se ve en el mapa o la interfaz por saber esto, o por qué
   * todavía no. Solo datos: el núcleo no lo lee. La prueba de contenido (content.test.ts) cuenta la deuda de vista.
   */
  seVe?: SeVe;
  // --- Fase 10, tramo 10·0 (regla 2 de "Eras futuras"; contrato en src/core/edades/api.ts). Solo tipos: hasta que 10a
  // los lea, nadie los usa y ningún saber de hoy los lleva. ---
  /** Cómo pasa de una persona a otra: "comun", "oficio" (la enseñanza de hoy), "taller" (ayudando) o "secreto" (gremio). */
  ensena?: "comun" | "oficio" | "taller" | "secreto";
  /** Si se puede guardar en una tablilla o un libro: sin portadores queda dormido, no olvidado (10c). */
  escrito?: boolean;
  /** La condición para que SIRVA (no para saberlo), con la gramática de `when`; si falta, "no sirve todavía" con su causa. */
  sirve?: string;
  /** La idea con la que la lengua de la colonia lo nombra ("tronco que camina"). */
  concepto?: string;
  /** Texto de la tira del momento ({n} = quien lo usa por primera vez), ≤ 60 caracteres. */
  primeraVez?: string;
}

/** Lo que se ve de un descubrimiento (fase 6e). Ver "Descubrimientos que se ven" en docs/diseno.md. */
export interface SeVe {
  /** Lo que se ve HOY en el juego, implementado (una frase, verdadera). Sin esto, el descubrimiento es deuda de vista. */
  vista?: string;
  /** Dónde se ve: lo que llevan los enanos, algo en el mapa, o un dato o panel de la interfaz. */
  donde?: ("mano" | "mapa" | "interfaz")[];
  /** Manos del arte que lo muestran (HAND_NAMES de src/art/dwarf.ts): la prueba comprueba que existan. */
  manos?: string[];
  /** Lo que falta para verse (o para verse entero) y qué parte de la fase 6e (u otra) lo trae. Obligatorio sin `vista`. */
  pendiente?: string;
  /**
   * (VIS6-04) Deuda escondida: el efecto que sigue siendo un número sin vista aunque el saber tenga `vista` ("se excava
   * un 15 % más rápido y nada lo muestra"). seve.test.ts la cuenta con su propio tope, que solo puede bajar.
   */
  invisible?: string;
}

/** Estado de un descubrimiento en la colonia. */
export const enum SaberEstado {
  Desconocido = 0,
  Indagando = 1, // hay una línea abierta y quizás alguien trabajando
  Sabido = 2, // al menos un portador vivo (o un registro, desde la escritura)
  Olvidado = 3, // se supo y se perdió: vuelve a aparecer como línea, más barato ("recuerdo")
}

/** Vista para la pantalla de un descubrimiento sabido u olvidado. */
export interface SaberView {
  id: string;
  name: string;
  domain: Dominio;
  state: SaberEstado;
  text: string;
  /** Portadores vivos: dominan y pueden enseñar. */
  carriers: { id: number; name: string; teacher: boolean; person?: number; age?: number }[];
  /** Aprendices en curso. */
  learners: { id: number; name: string; pct: number; person?: number; teacher?: string }[];
  /** Riesgo de perderlo: 0 = seguro (3+ portadores o aprendices), 1 = frágil (2), 2 = en peligro (1 portador viejo o solo). */
  risk: 0 | 1 | 2;
  /** Frase del riesgo: "Solo lo sabe Hilda, que tiene 71 años." */
  riskText?: string;
  // --- Opcionales (agente del saber). En carriers/learners, `id` es el id de COLONO (el que llevan las órdenes) ---
  /** Era del descubrimiento y si es clave para el medidor de conocimiento. */
  era?: EraId;
  key?: boolean;
  /** Total de portadores y aprendices vivos (las listas muestran como mucho 6; con N1 puede haber miles). */
  carrierCount?: number;
  learnerCount?: number;
  /** Qué deja de funcionar si se pierde ("Sin él no se arman hogueras nuevas."), solo para los que habilitan algo. */
  lossText?: string;
  // --- Fase 10, tramo 10a (los campos nuevos de DescubrimientoDef) ---
  /** Se sabe pero no sirve todavía: la causa ("no hay estaño"). */
  noSirve?: string;
  /** El nombre en la lengua de la colonia con su concepto ("Durvak, «leña dormida»"). */
  lengua?: string;
  /** Se aprende ayudando a un portador en su obra, no de maestro y aprendiz. */
  taller?: boolean;
}

/** Línea de indagación abierta (de 2 a 4 a la vez, como en Stellaris). */
export interface LineaView {
  id: string; // id del descubrimiento al que apunta
  name: string;
  domain: Dominio;
  text: string;
  /** Por qué está abierta: "Hilda vio el barro endurecerse junto al fuego." */
  why: string;
  /** 0..100. */
  progress: number;
  /** Enano asignado (o null) y una frase de su chance ("curiosa, artesana 6: buena mano"). */
  assigned: { id: number; name: string; note: string; person?: number } | null;
  /** Días estimados con el asignado actual (null si nadie). */
  etaDays: number | null;
  /** Riesgo de la indagación, si lo hay ("puede quemar el taller"). */
  risk?: string;
  /** Recuerdo: ya se supo y se perdió (más barato). */
  recovery?: boolean;
  // --- Opcionales (agente del saber) ---
  /** Raro: salió por una situación (profundidad, ruina, desastre). */
  rare?: boolean;
  /**
   * REV5-05: sin nadie asignado, quien tuvo la idea (`slowBy`) indaga solo, más despacio: días estimados a ese ritmo.
   * Solo cuando `assigned` es null. La pantalla puede mostrar "Sin asignar: Hilda lo termina sola en ~30 días".
   */
  idleEtaDays?: number;
  slowBy?: string;
}

/**
 * Quien podría indagar una línea (SaberModule.candidates, AUD5-05): `id` = colono, `person` = persona, la nota de su
 * chance, los días que tardaría (los mismos que la carta de la línea si se lo asigna) y, si ya indaga otra, cuál.
 */
export interface SaberCandidate {
  id: number;
  person: number;
  name: string;
  note: string;
  etaDays: number;
  busy?: string;
}

/** Los cinco medidores de la sociedad (docs/diseno.md, "Cómo ocurre una transición"), 0..100 frente al umbral. */
export const MEDIDORES = ["energia", "poblacion", "conocimiento", "instituciones", "estabilidad"] as const;
export type Medidor = (typeof MEDIDORES)[number];

export interface MedidorView {
  id: Medidor;
  label: string;
  value: number; // valor de 0..100 normalizado a esta era
  threshold: number; // umbral para salir de la era actual
  floor: number; // por debajo de esto mucho tiempo: retroceso
  /**
   * Qué lo mueve, en frases cortas, de mayor a menor ("+18 hogueras encendidas", "−10 dos muertes este mes").
   * REV5-03: las partes que se pueden llenar van siempre, aunque valgan 0, con `max` (lo que suman llenas) y lo que
   * hay frente a la meta en la etiqueta ("nacidos en la colonia (0 de 2)", valor 0, max 30): lo que falta es
   * `max - value`. Las que no tienen `max` son ajustes (decisiones, muertes, crisis).
   */
  reasons: { label: string; value: number; max?: number; nota?: string }[];
}

export const enum EraFase {
  Estable = 0,
  Transicion = 1, // todos los medidores pasaron el umbral: corre el período, con crisis por etapas
  Retroceso = 2, // por debajo del piso: cuenta atrás hacia la era anterior
}

export interface EraView {
  era: EraId;
  eraName: string; // "Era de la Piedra Viva"
  phase: EraFase;
  /** Transición o retroceso: días transcurridos y totales, y la etapa de crisis actual (1..3). */
  progressDays?: number;
  totalDays?: number;
  stage?: number;
  stageText?: string; // "Primera crisis: el hambre de los que ya no cazan"
  /**
   * REV5-07: en la transición, si algún medidor está bajo el umbral, los días que quedan para recuperarlo antes de
   * que el cambio fracase (la cuenta de `flaquea`) y cuáles están bajo el umbral (ids).
   */
  weakDaysLeft?: number;
  under?: Medidor[];
  meters: MedidorView[];
  /** Legado de la última transición: "Edad Dorada: el saber se conservó" / "Edad Oscura: …". */
  legacy?: { kind: "dorada" | "oscura" | "normal"; text: string };
  /** Historial corto: "Año 12: entró en la Era del Asentamiento", "Año 30: volvió a la Piedra Viva". */
  history: { tick: number; text: string }[];
  // --- El paso de era con sentido (24 de diciembre de 2026; PasoDeEra de src/core/edades/api.ts) ---
  /** Era a la que se pasaría (nombre) y los hechos que pide, ✓/✗ con su línea. Sin era siguiente jugable, sin esto. */
  next?: { era: EraId; name: string; salida: boolean };
  pruebas?: { id: string; texto: string; ok: boolean; linea: string }[];
  /** Salud que pide el paso: cada medidor sobre este piso (el de la era siguiente). */
  pisoPaso?: number;
  /** Dónde está la pregunta: faltan hechos, la salud no alcanza, la carta espera, dijeron "Todavía no", en el paso, sin salida. */
  paso?: { estado: "faltan" | "salud" | "carta" | "no" | "paso" | "sin_salida" | "enfria"; texto: string };
  /** La forma de la era actual, la elegida para el paso en curso y lo que abre, cuesta y pierde. */
  forma?: { id: string; nombre: string; abre: string; cuesta: string; pierde: string };
  elegida?: { id: string; nombre: string; abre: string; cuesta: string; pierde: string };
  /** Lo que abre y deja la era actual (para la carta de llegada), y quién nos mira ahora. */
  abre?: string[];
  pierde?: string[];
  nosMiran?: string;
}

/** API que el saber expone a eras, eventos y sistemas (implementada en src/core/saber/index.ts). */
export interface SaberApi {
  /** ¿La colonia sabe esto ahora (algún portador vivo)? */
  has(id: string): boolean;
  /** ¿Algún descubrimiento sabido abre esta clave? */
  unlocked(key: string): boolean;
  /** Descubrimientos clave sabidos de una era y total de clave de esa era. */
  keyCount(era: EraId): { known: number; total: number };
  /** Total sabidos, y cuántos se perdieron alguna vez. */
  counts(): { known: number; lost: number };
  /** Vistas para la pantalla. */
  views(): { known: SaberView[]; lines: LineaView[] };
  /** Pérdida forzada (crisis, incendio, retroceso): olvida `n` descubrimientos de la era dada, los más frágiles primero. Devuelve ids. */
  forget(era: EraId, n: number): string[];
  // --- Opcionales (agente del saber) ---
  /** Ids de lo que sabe una persona (PersonId), para la ficha. */
  personKnows?(person: number): string[];
  /** Descubrimientos sabidos de una era (clave o no) y total de la era. */
  eraCount?(era: EraId): { known: number; total: number };
  /** Ids de los sabidos en peligro (riesgo 2), para avisos y el medidor de estabilidad. */
  atRisk?(): string[];
  /** Nombre de la línea que indaga una persona (PersonId), o null: para la tarea del colono ("Indagando …"). */
  inquiryOf?(person: number): string | null;
}

/** API de las eras (implementada en src/core/eras/index.ts). */
export interface ErasApi {
  current(): EraId;
  view(): EraView;
  /**
   * La forma de la era actual ("surcos", "comun", "mayores"…; "" en la Piedra Viva o si no tiene). Paso de era con
   * sentido (2026-12-24): los sistemas leen esto (o `formaDe(sim)` de eras/forma.ts) en vez de un número de era.
   */
  forma(): string;
}

/** Nombres de los bloques de guardado (sim.saveHooks) y de los flujos de azar. */
export const SABER_BLOB = "saber";
export const ERAS_BLOB = "eras";
export const SABER_STREAM = "saber";
export const ERAS_STREAM = "eras";

/**
 * Órdenes nuevas (se agregan a `Command` en src/core/sim.ts y a PlayerCommand en protocol.ts):
 *  - { type: "inquiry_assign"; line: string; agent: number }   // asignar un enano a una línea (agent -1 = nadie)
 *  - { type: "inquiry_teach"; saber: string; teacher: number; learner: number } // pedir que enseñe a alguien
 * Las define el agente del saber.
 */
export type SaberCommand =
  | { type: "inquiry_assign"; line: string; agent: number }
  | { type: "inquiry_teach"; saber: string; teacher: number; learner: number };

/** En `Snapshot` (protocol.ts) se agregan, opcionales: `saber?: { known: SaberView[]; lines: LineaView[] }` y `era?: EraView`. */
