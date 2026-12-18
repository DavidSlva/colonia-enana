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
