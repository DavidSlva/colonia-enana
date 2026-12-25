/**
 * CONTRATO de la enfermería (docs/diseno.md, "Enfermería y zonas"; decisión "Enfermería y zonas (diseño y tramos)" en
 * docs/decisiones.md). Tramo EZ0: solo tipos, constantes, la enfermería nula y unas cuentas puras (reglas E5, E6 y la
 * tabla "Cómo esto habilita la muerte"). No hay estado de juego ni sistema: nada de esto se ejecuta en una partida
 * todavía, así que no cambia el `stateHash` de ninguna semilla.
 *
 * Quién implementa qué (cada tramo en su rama y sus archivos; tabla "Tramos paralelos y sus contratos"):
 *  - E1 (`enfermeria/index.ts`, `atencion.ts`, `triage.ts`): atender y llevar, cuarto de curar, calidad de la atención,
 *    infección y fiebre por atención, triage, ficha de salud. Bloque ENFERMERIA_BLOB, flujo FLUJO_ENFERMERIA. Pone su
 *    `EnfermeriaHook` en `st.enfermeria` (systems/state.ts) y llena `EnfermeriaView` (`Snapshot.enfermeria`).
 *  - E2 (`tratar.ts`): clases de herida (`Injury.k`), tratamientos, secuelas (`secuelaDe`).
 *  - E3 (`muerte.ts`): `desenlace` de la herida de muerte con la tabla de dificultad (`muerteDesatencion`).
 *  - E4 (`males.ts`): enfermedades (`Mal`), contagio por cuarto y Aislar.
 *  - E5: lee `EnfermeriaView`.
 *  - 9b (guerra): al vencer una herida de muerte llama `st.enfermeria.desenlace(...)`. Con `ENFERMERIA_NULA` nadie
 *    muere por ella, en ninguna dificultad (lo que pidió David: no morir antes de que exista la enfermería).
 *
 * Si hace falta algo más se agrega como campo opcional (nunca renombrar) y se anota en docs/decisiones.md.
 * Todo en enteros.
 */

// ─── Nombres reservados (bloque de guardado y flujo de azar) ────────────────────────────────────────────────────────

/** Bloque de guardado de la enfermería (JSON compacto, FORMAT 1; E4 lo sube a FORMAT 2). Lo escribe E1. */
export const ENFERMERIA_BLOB = "enfermeria";
export const BLOQUES_ENFERMERIA = [ENFERMERIA_BLOB] as const;
/**
 * Flujo de `sim.stream` de la enfermería (suerte chica de la atención, contagio). La fiebre sigue en "heridas" para que,
 * sin enfermería, nada cambie. Pedir un flujo lo crea y lo guarda (entra en el hash): solo desde el sistema que lo usa.
 */
export const FLUJO_ENFERMERIA = "enfermeria";
export const FLUJOS_ENFERMERIA = [FLUJO_ENFERMERIA] as const;

// ─── Heridas y tratamientos (E7) ────────────────────────────────────────────────────────────────────────────────────

/** Clase de una herida (`Injury.k`): corte, hueso roto, golpe, quemadura, mordida, flecha o punta. */
export type ClaseHerida = "corte" | "hueso" | "golpe" | "quemadura" | "mordida" | "punta";
export const CLASES_HERIDA: readonly ClaseHerida[] = ["corte", "hueso", "golpe", "quemadura", "mordida", "punta"];

/** Lo que hace quien atiende. "lavar" y "apretar" no piden saber; "sangrar" es el saber equivocado (E6 por era). */
export type Tratamiento = "lavar" | "apretar" | "coser" | "entablillar" | "reposo" | "musgo" | "hervida" | "sacar" | "amputar" | "sangrar";
export const TRATAMIENTOS: readonly Tratamiento[] = ["lavar", "apretar", "coser", "entablillar", "reposo", "musgo", "hervida", "sacar", "amputar", "sangrar"];

/** Lo que pide cada clase (E7): sin eso, la atención pierde los puntos de saber. */
export const PIDE: Readonly<Record<ClaseHerida, Tratamiento>> = {
  corte: "coser",
  hueso: "entablillar",
  golpe: "reposo",
  quemadura: "musgo",
  mordida: "lavar",
  punta: "sacar",
};

/** Una mordida sin lavar se complica el doble (E7): factor en % sobre `empeoraPct`. */
export const MORDIDA_COMPLICA_PCT = 200;
/**
 * La Hierba de la herida sobre el % de complicarse de una herida grave (fase 5: "−10 complicaciones"). Caos en tres
 * (2026-12-25, solo Desquiciado, `Dificultad.hierbaEnProporcion`): resta la mitad, como mucho los mismos 10 puntos, así la
 * herida grave de un adulto (6 %) se complica todavía un 3 % (antes, 0) y la de un anciano no queda más a salvo que antes.
 */
export const HIERBA_HERIDA = { puntos: 10, proporcionPct: 50 } as const;
export function conHierba(base: number, proporcion: boolean): number {
  if (!proporcion) return Math.max(0, base - HIERBA_HERIDA.puntos);
  return Math.max(0, base - Math.min(HIERBA_HERIDA.puntos, Math.floor((base * HIERBA_HERIDA.proporcionPct) / 100)));
}
/** Un hueso sin tablilla tarda el doble en sanar (E7), en %. */
export const HUESO_SIN_TABLILLA_PCT = 200;

// ─── La calidad de la atención (E5) ─────────────────────────────────────────────────────────────────────────────────

export type GradoAtencion = "torpe" | "sencilla" | "buena" | "maestro";
/** Grados con su piso (incluido): torpe < 30, sencilla 30–54, buena 55–79, de maestro ≥ 80. */
export const GRADOS_ATENCION: readonly { g: GradoAtencion; desde: number }[] = [
  { g: "torpe", desde: 0 },
  { g: "sencilla", desde: 30 },
  { g: "buena", desde: 55 },
  { g: "maestro", desde: 80 },
];
export function gradoDe(puntos: number): GradoAtencion {
  let g: GradoAtencion = "torpe";
  for (const x of GRADOS_ATENCION) if (puntos >= x.desde) g = x.g;
  return g;
}

/** Topes de cada parte de la cuenta (E5). */
export const PUNTOS = {
  /** Mano: medicina × 4, tope 40. */
  manoPorNivel: 4,
  mano: 40,
  /** Saber: 15 si sabe lo que la herida pide; 5 si solo lava y aprieta. */
  saber: 15,
  saberSolo: 5,
  /** Lugar: cama de curar 10, agua a mano 5, luz 5, limpio 5. */
  cama: 10,
  agua: 5,
  luz: 5,
  limpio: 5,
  lugar: 25,
  /** Remedio: nada 0, musgo 10, agua hervida +5, ungüento 15, jabón +5; tope 20. Su calidad suma o resta 2. */
  musgo: 10,
  hervida: 5,
  unguento: 15,
  jabon: 5,
  remedio: 20,
  remedioGrado: 2,
  /** Ánimo y cansancio: −10 como mucho. */
  animo: -10,
  /** Suerte chica: ±8, que mueve como mucho un grado (y se dice). */
  suerte: 8,
} as const;

/** Las partes de una atención, ya en puntos (quien las calcula es E1; aquí solo se suman con sus topes). */
export interface PartesAtencion {
  mano: number;
  saber: number;
  lugar: number;
  remedio: number;
  animo: number;
  suerte: number;
}

const tope = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x | 0));

/**
 * Suma las partes con sus topes, de 0 a 100. La suerte chica (±8) mueve como mucho un grado: los grados del medio
 * miden 25 puntos, así que nunca salta dos (lo comprueba la prueba del contrato).
 */
export function sumarAtencion(p: PartesAtencion): number {
  const base = tope(p.mano, 0, PUNTOS.mano) + tope(p.saber, 0, PUNTOS.saber) + tope(p.lugar, 0, PUNTOS.lugar) + tope(p.remedio, 0, PUNTOS.remedio) + tope(p.animo, PUNTOS.animo, 0);
  return tope(base + tope(p.suerte, -PUNTOS.suerte, PUNTOS.suerte), 0, 100);
}

/**
 * Una atención hecha (la última de la herida activa). `quien`: persona que atendió; `dia`: día de juego; `causas`: las
 * dos que más pesaron, en palabras ("Ovo sabe coser", "la cama estaba limpia"); `falto`: la que faltó ("agua cerca";
 * "" si no faltó nada); `hecho`: lo que se hizo, en pasado ("cosió", "entablilló", "lavó").
 */
export interface Atencion {
  quien: number;
  dia: number;
  puntos: number;
  grado: GradoAtencion;
  causas: string[];
  falto: string;
  hecho: string[];
  /** Tratamientos aplicados (para E2 y las secuelas). Opcional. */
  trat?: Tratamiento[];
}

// ─── Riesgos con la atención (E6 y la tabla de la muerte) ───────────────────────────────────────────────────────────

/** ¿Se complica? `empeoraPct` de hoy × (100 − atención) / 100. Sin atención (null) da `empeoraPct` tal cual. */
export function riesgoComplica(empeoraPct: number, atencion: number | null): number {
  if (atencion === null) return empeoraPct;
  return Math.floor((empeoraPct * (100 - tope(atencion, 0, 100))) / 100);
}

/** Riesgo base de la fiebre y lo que suma el anciano (los de `feverRisk` de hoy). */
export const FIEBRE = { base: 45, atencion: 35, anciano: 15 } as const;
/** ¿Mata la fiebre? 45 − atención × 35 / 100 + anciano 15, con el piso de la dificultad (10 clásico, 20 caótico). */
export function riesgoFiebre(atencion: number, anciano: boolean, piso: number): number {
  const r = FIEBRE.base - Math.floor((tope(atencion, 0, 100) * FIEBRE.atencion) / 100) + (anciano ? FIEBRE.anciano : 0);
  return Math.max(piso, r);
}

/** Herida de muerte atendida a tiempo: 60 − atención × 50 / 100, piso 5. Sin atender al vencer el plazo: muere. */
export const HERIDA_MUERTE = { base: 60, atencion: 50, piso: 5 } as const;
export function riesgoHeridaMuerte(atencion: number): number {
  return Math.max(HERIDA_MUERTE.piso, HERIDA_MUERTE.base - Math.floor((tope(atencion, 0, 100) * HERIDA_MUERTE.atencion) / 100));
}

// ─── El gancho ──────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Lo que la enfermería decide al vencer una herida de muerte. `secuela`: la que queda si vive (null: ninguna); `causa`:
 * cláusulas verdaderas en palabras (qué lo hirió, qué se hizo, qué faltó, a quién se atendió antes), para la carta.
 */
export interface Desenlace {
  muere: boolean;
  secuela: string | null;
  causa: string[];
  /**
   * E3: la causa entera en una frase, lista para ir tras "murió de sus heridas." en la carta, la ficha y la crónica
   * ("Lo hirió X en el choque; nadie llegó a atenderlo en 9 horas; no había cama de curar."). Con ella, `causa` lleva
   * las mismas cláusulas sin la primera (qué lo hirió, que quien llama ya dice). Opcional: la nula no la da.
   */
  porque?: string;
}

export interface EnfermeriaHook {
  /** La última atención de la herida activa de `persona`; null = nadie la atendió (o no hay herida). */
  atencion(persona: number): Atencion | null;
  /**
   * Lo llama la 9b al vencer la herida de muerte de `persona`: `de` es qué la hirió (`Golpe.de`), `horasPasadas` las
   * horas desde el golpe y `propuesta` la secuela que la 9b propone (si propone una). Nunca toca el estado del azar
   * fuera de FLUJO_ENFERMERIA.
   */
  desenlace(persona: number, de: string, horasPasadas: number, propuesta?: string, acompanan?: readonly number[], enLance?: boolean): Desenlace;
  /**
   * E3 (opcional): la 9b y las Grandes avisan al dar una herida de muerte a `persona` en el mapa, con el tick en que
   * vence su plazo. Desde ahí va primera en el triage (tramo "muerte", el de menos horas antes) hasta que la atiendan.
   * `acompanan` de `desenlace`: quienes estaban con ella lejos del mapa (la marcha de la 9d), por si alguno sabe curar.
   */
  deMuerte?(persona: number, de: string, hasta: number): void;
  /** La 9b propone una secuela ("cojera", "mano torpe", "cicatriz"); la enfermería decide cuál queda. */
  secuelaDe(persona: number, propuesta: string): string;
  /**
   * E4 (opcional): `persona` enferma de `mal` por `causa` (frase que se lee: "La trajo la caravana de los Durnak"). Lo
   * llaman las criaturas, el exterior, las caravanas y los sucesos raros. false si no prendió (ya enfermo, inmune, la
   * mitad de la colonia ya está enferma o no está en el mapa).
   */
  enfermar?(persona: number, mal: Mal, causa: string): boolean;
}

/**
 * Sin enfermería: nadie fue atendido, la herida de muerte NO mata (en ninguna dificultad) y queda la secuela que se
 * propuso. Es lo que dan `st.enfermeria` por defecto y el juego de hoy.
 */
export const ENFERMERIA_NULA: EnfermeriaHook = Object.freeze({
  atencion: () => null,
  desenlace: (_p: number, _de: string, _h: number, propuesta?: string): Desenlace => ({ muere: false, secuela: propuesta ?? null, causa: [] }),
  secuelaDe: (_p: number, propuesta: string) => propuesta,
});

// ─── Triage (E10) ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Tramos del triage, en orden: de muerte (menos horas primero), con fiebre sin atender hoy, graves sin atender, leves. */
export type TramoTriage = "muerte" | "fiebre" | "grave" | "leve";
export const ORDEN_TRIAGE: readonly TramoTriage[] = ["muerte", "fiebre", "grave", "leve"];
/** Con más heridos que esto, la carta se agrupa. */
export const TRIAGE_AGRUPA = 6;

// ─── Enfermedades (E11, tramo E4) ───────────────────────────────────────────────────────────────────────────────────

export type Mal = "tos" | "charca" | "tripa";
export const MALES: readonly Mal[] = ["tos", "charca", "tripa"];

// ─── Lo que ve la pantalla (Snapshot.enfermeria) ────────────────────────────────────────────────────────────────────

/** Un herido o enfermo en la ficha de salud y en la cola (E-V9). */
export interface HeridoVista {
  persona: number;
  nombre: string;
  /** 0 leve, 1 grave, 2 de muerte (como `Grado` de la guerra). */
  gravedad: 0 | 1 | 2;
  clase: ClaseHerida | null;
  mal: Mal | null;
  /** Grado de la última atención (null: nadie atendió). */
  grado: GradoAtencion | null;
  causas: string[];
  falto: string;
  /** Riesgo en palabras ("puede morir esta noche"); `pct` solo con Mirar antes de tocar (−1 si no se sabe). */
  riesgo: string;
  pct: number;
  tramo: TramoTriage;
  /** Lugar en la cola (0 = el próximo) y quién lo atiende (−1 nadie todavía). */
  lugar: number;
  atiende: number;
  /** El jugador pidió "Primero a". */
  primero: boolean;
  /** Ticks que le quedan a una herida de muerte (−1 si no es de muerte). */
  quedan: number;
  /** E1: el nombre de quien lo atiende ahora (o de quien lo atendió la última vez), para la ficha. */
  atiendeNombre?: string;
  /** E5 (huecos opcionales que la ficha muestra si vienen): lo que se hizo en la última atención ("cosió", "lavó"). */
  hecho?: string[];
  /** E5: la secuela que va a quedar (E2, "cojera"), o la que ya quedó. */
  secuela?: string;
  /** E5: el plazo en horas de juego de la herida de muerte (E3; si falta, se usa `quedan`). */
  plazoHoras?: number;
  /** E2: con Mirar antes de tocar, lo que la herida pide y no se le hizo todavía ("Pide coser"). */
  pide?: string;
  /** E4: el mal que tiene (si tiene uno), con su causa y cómo va. */
  enfermo?: EnfermoVista;
  /** E4: no tiene herida, solo el mal (la ficha muestra solo el bloque del mal). */
  soloMal?: boolean;
}

/** Un cuarto de curar (E-V7). `llave`: la casilla llave del cuarto; `falta`: las condiciones que no cumple. */
export interface CuartoCurarVista {
  llave: number;
  camas: number;
  limpias: number;
  grado: GradoAtencion;
  falta: string[];
  delJugador: boolean;
}

export interface EnfermeriaView {
  /** Sube cuando algo cambia (la pantalla rearma solo entonces). */
  version: number;
  heridos: HeridoVista[];
  cuartos: CuartoCurarVista[];
  /** E2: las secuelas que dejó la enfermería, para el 3D: [agente, tipo de `tres/modelos/secuelas.ts`, …]. */
  secuelas?: number[];
}

// ─── Enfermedades (E4, 2026-12-24): lo que ve la ficha y el riesgo de morir ─────────────────────────────────────────

/** Cómo va un mal: 0 con síntomas (tose), 1 agravado (guarda cama), 2 sanando. */
export type FaseMal = 0 | 1 | 2;

/** El bloque del mal en la ficha de salud (ficha E4). */
export interface EnfermoVista {
  mal: Mal;
  /** La causa en una frase ("La trajo la caravana que volvió de los Durnak"). */
  causa: string;
  fase: FaseMal;
  /** Cómo va, en palabras ("Tose; si no se cuida, puede agravarse en 1 día"). */
  como: string;
  /** ¿Se pega? (la tos, mientras no sana). */
  contagia: boolean;
  /** Dónde está aislado ("" si no). */
  aislado: string;
  /** ¿Se puede pedir "Aislar a {n}"? (contagioso, no aislado y hay dónde). Si no hay dónde, `sinDonde` lo dice. */
  puedeAislar: boolean;
  sinDonde?: string;
  /** Lo pidió el jugador (para "Dejar de aislar"). */
  pedido: boolean;
}

/** Morir de un mal agravado (solo el débil y solo donde la dificultad mata, E3): 40 − atención × 35 / 100, piso 5. */
export const MAL_MUERTE = { base: 40, atencion: 35, piso: 5 } as const;
export function riesgoMal(atencion: number | null): number {
  if (atencion === null) return MAL_MUERTE.base;
  return Math.max(MAL_MUERTE.piso, MAL_MUERTE.base - Math.floor((tope(atencion, 0, 100) * MAL_MUERTE.atencion) / 100));
}
