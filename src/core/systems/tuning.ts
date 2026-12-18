/**
 * Constantes de ajuste de los sistemas. La simulación corre a 10 Hz:
 * 10 ticks = 1 s, 600 ticks = 1 min de juego.
 */

// --- Necesidades (N0, sistema cada NEEDS_PERIOD ticks) ---
export const NEEDS_PERIOD = 10;
/** Hambre a partir de la cual el colono come (si hay comida). +1 por pasada → ~1200 ticks (~2 min). */
export const HUNGER_EAT = 120;
/** Por encima del umbral el hambre sube +1 cada STARVE_SLOWDOWN pasadas: 135 × 20 ticks ≈ 4,5 min más hasta morir. */
export const STARVE_SLOWDOWN = 2;
/** Ticks que dura comer (el colono queda quieto). */
export const EAT_TICKS = 30;
/** Fatiga a partir de la cual duerme donde está. +1 por pasada → ~2000 ticks (~3,3 min) despierto. */
export const FATIGUE_SLEEP = 200;
/** Fatiga que se recupera por pasada al dormir → ~500 ticks (~50 s) de sueño. */
export const SLEEP_RECOVERY = 4;

// --- Necesidades N1 (marcador de posición) ---
/** Los N1 se procesan 4 veces menos seguido, con incrementos 4 veces mayores. */
export const SIMPLE_NEEDS_PERIOD = 40;
export const SIMPLE_NEEDS_SCALE = SIMPLE_NEEDS_PERIOD / NEEDS_PERIOD;

// --- Trabajos ---
/** Ticks extra para excavar y dejar escalera sobre una casilla sólida. */
export const STAIR_EXTRA_TICKS = 10;
/** Ticks para tallar una escalera sobre suelo abierto. */
export const STAIR_BUILD_TICKS = 20;
/** Fracciones del mapa en que se reparte el barrido de marcas (1 fracción por tick). */
export const MARK_SCAN_SLICES = 10;
/** Cada cuántos ticks se validan los trabajos existentes contra sus marcas. */
export const JOB_VALIDATE_PERIOD = 10;
/** Espera base tras fallar un trabajo inalcanzable (se duplica, hasta ×16). */
export const JOB_BACKOFF_TICKS = 100;

// --- Asignación ---
export const ASSIGN_PERIOD = 5;
/** Colonos examinados por pasada (round-robin). */
export const ASSIGN_SCAN = 128;
/** Búsquedas `nearest` como máximo por pasada. */
export const ASSIGN_SEARCHES = 16;
/** Nodos máximos de cada búsqueda `nearest`. */
export const ASSIGN_MAX_NODES = 3000;
/**
 * Nodos expandidos como máximo por pasada de asignación (suma de todas las búsquedas). Acota el
 * pico de un tick con muchos ociosos; los que no alcanzan se atienden en la pasada siguiente.
 */
export const ASSIGN_NODE_BUDGET = 18000;
/** Sondeos con `reachable` (y camino completo) por pasada cuando `nearest` no encuentra nada cerca. */
export const ASSIGN_PROBES = 1;
/** Espera base de un colono que no encontró trabajo (se duplica, hasta ×8). */
export const AGENT_BACKOFF_TICKS = 20;
/** Probabilidad (en %) de deambular en cada visita de asignación sin trabajo. */
export const WANDER_PERCENT = 15;

// --- Huertos ---
export const FARM_PERIOD = 150;
/** Fracciones del mapa en que se reparte el conteo de huertos (una por pasada de FARM_COUNT_PERIOD). */
export const FARM_COUNT_SLICES = 15;
export const FARM_COUNT_PERIOD = 10;
export const FARM_YIELD = 1;
export const FUNGUS_FOOD = 3;

// --- Recolección de hongos silvestres (REV2-01, forage.ts) ---
/** Cada cuántos ticks se revisa si hace falta recolectar. */
export const FORAGE_PERIOD = 50;
/**
 * Se recolecta mientras la comida (más lo que darán las recolecciones ya abiertas) no llegue a
 * FORAGE_TARGET_DAYS días de comida para los vivos (cada enano come 1 por día). La colonia sin huerto vive
 * así al filo: siempre con menos de 3 días de comida.
 */
export const FORAGE_TARGET_DAYS = 1.5;
/** Con la comida por debajo de FORAGE_URGENT_DAYS días, recolectar pasa a prioridad 1 para quien la tenga activada. */
export const FORAGE_URGENT_DAYS = 0.5;
/** Recolecciones abiertas a la vez como máximo: 1 por cada FORAGE_JOBS_PER colonos vivos (al menos 1). */
export const FORAGE_JOBS_PER = 3;
/** Ticks de trabajo (a velocidad 100 %) para recolectar una casilla de hongos silvestres. */
export const FORAGE_TICKS = 60;
/** Comida por casilla recolectada según la estación (primavera, verano, otoño, invierno). */
export const FORAGE_YIELD: readonly number[] = [2, 2, 1, 1];
/** Con agricultura a este nivel o más, cada recolección da 1 de comida más. */
export const FORAGE_SKILL_BONUS_LEVEL = 8;
/** Nodos como máximo de la búsqueda de hongos silvestres desde un colono. */
export const FORAGE_SEARCH_NODES = 6000;
/** Días mínimos entre dos avisos de "salen a recolectar" en el registro. */
export const FORAGE_SAY_DAYS = 3;

// --- Prioridades de trabajo (fase 2) ---
/** Prioridad por defecto de cada oficio (1 = máxima … 4 = mínima, 0 = desactivado). */
export const DEFAULT_PRIORITY = 3;
/** Prioridad inicial de los mejores oficios de cada colono. */
export const BEST_SKILL_PRIORITY = 2;
/** Cuántos oficios como máximo empiezan en BEST_SKILL_PRIORITY. */
export const BEST_SKILL_COUNT = 2;
/** Un oficio cuenta entre los mejores si su nivel está a lo sumo a esta distancia del mejor. */
export const BEST_SKILL_MARGIN = 2;

// --- Velocidad y experiencia ---
/** Unidades de progreso por tick a velocidad 100%: el trabajo termina en workTime × WORK_UNIT. */
export const WORK_UNIT = 100;
/** Experiencia por pasada de necesidades (NEEDS_PERIOD ticks) trabajando: 1 por tick de trabajo. */
export const WORK_XP_PER_PASS = 10;

// --- Reclutados ---
/** Un reclutado solo come con hambre crítica (desde aquí, sin pasar por HUNGER_EAT). */
export const DRAFTED_HUNGER_EAT = 200;
/** Un reclutado solo duerme cuando se desploma de cansancio (fatiga al máximo). */
export const DRAFTED_FATIGUE_SLEEP = 255;

// --- Pensamientos ---
/** Con hambre y sin comida se repite "sin_comida" cada tantos puntos de hambre (≈ 1 min de juego). */
export const NO_FOOD_THOUGHT_EVERY = 30;
