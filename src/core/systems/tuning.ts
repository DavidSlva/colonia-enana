/**
 * Constantes de ajuste de los sistemas. La simulación corre a 10 Hz:
 * 10 ticks = 1 s, 600 ticks = 1 min de juego.
 */
import { TICKS_PER_DAY, TICKS_PER_YEAR } from "../calendar";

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

// --- N1: la cuadrilla (systems/n1.ts; decisión "N1 real y barato") ---
/** Paso de los N1: cada tick se mueve 1 de cada N1_MOVE_STRIDE (cada N1 da un paso cada N1_MOVE_STRIDE ticks). */
export const N1_MOVE_STRIDE = 8;
/** Radio (casillas) del paseo de un N1 alrededor de un frente de trabajo reciente o de donde está. */
export const N1_WANDER_RADIUS = 5;
/** % de las veces que un N1 sin destino elige uno (si no, se queda quieto ese turno). */
export const N1_WANDER_PERCENT = 35;
/** Pasada de trabajo agregado de la cuadrilla (ticks). */
export const N1_WORK_PERIOD = 50;
/** Rendimiento de un N1 adulto frente a un N0 (%): sin caminos ni búsquedas, pero tampoco tiene oficio fino. */
export const N1_EFFORT_PCT = 50;
/** Manos por frente: cuántos N1 trabajan a la vez sobre un mismo trabajo del tablero. */
export const N1_HANDS_PER_FRONT = 2;
/** Frentes (trabajos del tablero tomados por la cuadrilla a la vez) como máximo. */
export const N1_MAX_FRONTS = 32;
/** Trabajos del tablero que mira una pasada como máximo para abrir frentes. */
export const N1_JOB_SCAN = 96;
/**
 * Recolección menuda de los N1 que no están en un frente (raíces, bichos, hongos sueltos): milésimas de ración
 * por N1 y por día, según la estación (primavera, verano, otoño, invierno). Un N1 come 1 ración por día: la
 * cuadrilla cubre como mucho la mitad de lo que come y en invierno depende del almacén.
 */
export const N1_GATHER_MILLI: readonly number[] = [500, 500, 300, 0];
/** Subidas por importancia: cada N1_SWAP_PERIOD ticks se mira 1/N1_SWAP_SLICES de los N1 y se sube a 1 como mucho. */
export const N1_SWAP_PERIOD = 150;
export const N1_SWAP_SLICES = 8;
/** Mínimo de ticks en un nivel antes de cambiar por importancia (histéresis): 2 días. */
export const N1_MIN_TIER_TICKS = 2 * 1200;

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
/**
 * Fase 6c, tramo 2 (PERF-MAPA-01): la asignación corre en cada tick con la quinta parte del trabajo de antes (antes:
 * una pasada cada 5 ticks con 128 colonos, 16 búsquedas y 18 000 nodos). Los colonos de una ventana de ASSIGN_WINDOW
 * ticks se reparten entre sus ticks, así que cada uno se visita tan seguido como antes; el pico de un tick con muchos
 * ociosos baja de 18 000 nodos (más una búsqueda) a 3 600 (más una búsqueda).
 */
export const ASSIGN_PERIOD = 1;
/** Ticks de la ventana en la que se examinan ASSIGN_SCAN colonos (round-robin). */
export const ASSIGN_WINDOW = 5;
/** Colonos examinados por ventana de ASSIGN_WINDOW ticks (round-robin). */
export const ASSIGN_SCAN = 128;
/** Búsquedas `nearest` como máximo por tick. */
export const ASSIGN_SEARCHES = 4;
/** Nodos máximos de cada búsqueda `nearest`. */
export const ASSIGN_MAX_NODES = 3000;
/**
 * Nodos expandidos como máximo por tick (suma de todas las búsquedas). Acota el pico de un tick con muchos
 * ociosos; los que no alcanzan se atienden en el tick siguiente.
 */
export const ASSIGN_NODE_BUDGET = 3600;
/**
 * Sondeos con `reachable` (y camino completo) cuando `nearest` no encuentra nada cerca: uno cada
 * ASSIGN_PROBE_EVERY ticks, y solo si el tick no gastó ya su presupuesto de nodos.
 */
export const ASSIGN_PROBE_EVERY = 5;
/** Espera base de un colono que no encontró trabajo (se duplica, hasta ×8). */
export const AGENT_BACKOFF_TICKS = 20;
/** Probabilidad (en %) de deambular en cada visita de asignación sin trabajo. */
export const WANDER_PERCENT = 15;

// --- Huertos ---
/** En invierno, los huertos de la superficie (z = 0) producen 1 de cada tantas pasadas; los de abajo, siempre. */
export const FARM_WINTER_SURFACE_EVERY = 2;
/**
 * Un huerto bajo tierra con agua (charca, acuífero, río) a esta distancia o menos (Chebyshev, mismo nivel) rinde
 * entero en cualquier lugar; sin agua cerca, rinde lo que diga la humedad de la roca (clima.ts `dryFarmPct`).
 */
export const FARM_WATER_RADIUS = 3;
export const FUNGUS_FOOD = 3;

// --- Huertos vivos (fase 6f, huertos.ts; cimiento 20 y ECON-01) ---
/** Casillas como mucho por bancal (si se dibuja más, se parte). */
export const BANCAL_MAX = 16;
/** Casillas por tanda de siembra o de cosecha (un trabajo). */
export const TANDA = 4;
/** Ticks de trabajo (a velocidad 100 %) por casilla al sembrar, cosechar, escardar y rehacer la cama; regar, por bancal. */
export const SEMBRAR_TICKS = 60;
export const COSECHAR_TICKS = 70;
export const ESCARDAR_TICKS = 15;
export const CAMA_TICKS = 40;
export const REGAR_TICKS = 300;
/** Cada cuántos días sin escardar se escarda; desde cuántos hay maleza (75 %) y mucha maleza (50 %). */
export const ESCARDA_CADA = 3;
export const MALEZA_JUSTA = 6;
export const MALEZA_MAL = 12;
/** Días que dura un riego a mano (el bancal seco crece al 75 % mientras tanto). */
export const RIEGO_DURA = 3;
/**
 * Riego a mano (fase 6f, regla 6 del diseño: "llevar agua en vasija desde la cuenca"): solo hay agua para llevar si
 * hay agua viva a REGAR_LEJOS casillas o menos del bancal, en su nivel; cada casilla de distancia suma
 * REGAR_POR_CASILLA ticks al riego (ida y vuelta con la vasija llena).
 */
export const REGAR_LEJOS = 24;
export const REGAR_POR_CASILLA = 10;
/** Cosechas que da una cama nueva antes de gastarse. */
export const CAMA_COSECHAS = 4;
/** Días maduro sin cosechar hasta que se pasa (rinde la mitad) y hasta que se pudre en la cama. */
export const PASADO_DIAS = 3;
export const PERDIDO_DIAS = 6;
/** Casillas que siembra una de semilla; semilla con la que llega la expedición; reserva (% de una siembra entera). */
export const SEMILLA_CASILLAS = 2;
export const SEMILLA_INICIAL = 12;
export const SEMILLA_RESERVA_PCT = 150;
/** Riesgo (0..100) desde el que una peste puede empezar (en señal). */
export const RIESGO_UMBRAL = 60;
/** Casillas que un granjero cuida bien (para el aviso de que faltan manos). */
export const CASILLAS_POR_GRANJERO = 14;
/**
 * Días de comida por cabeza desde los que la colonia no vuelve a sembrar un bancal cosechado (ECON-01, decisión
 * "La despensa llena: no se siembra más"). Lo que ya crece sigue, así que la despensa pasa un poco de esto.
 */
export const DESPENSA_LLENA_DIAS = 30;

// --- Recolección de hongos silvestres (REV2-01, forage.ts) ---
/** Cada cuántos ticks se revisa si hace falta recolectar. */
export const FORAGE_PERIOD = 50;
/**
 * Se recolecta mientras la comida (más lo que darán las recolecciones ya abiertas) no llegue a
 * FORAGE_TARGET_DAYS días de comida para los vivos (cada enano come 1 por día). La colonia sin huerto vive
 * así al filo: siempre con menos de 3 días de comida.
 */
export const FORAGE_TARGET_DAYS = 1.5;
/**
 * Economía estacional (decisión "Economía de las estaciones" en docs/decisiones.md): días de comida que la
 * recolección busca tener según la estación (primavera, verano, otoño, invierno). En verano y otoño los
 * enanos acopian para el frío, pero solo una parte: lo que la recolección sola junta no alcanza para todo el
 * invierno, y la carta "Se acerca el invierno" lo avisa con tiempo. Se usa en lugar de FORAGE_TARGET_DAYS.
 */
export const FORAGE_TARGET_BY_SEASON: readonly number[] = [1.5, 5, 8, 1.5];
/**
 * Autonomía, tramo 1 (decisión "Destrabar: la comida no traba la cava" en docs/decisiones.md): la colonia deja de cavar
 * sus salas con la comida por debajo de HUNT_FOOD_DAYS días, como antes, pero nunca por encima de lo que la recolección
 * busca tener en la estación menos este margen (`cavaFoodDays` en cava.ts). En primavera e invierno la recolección para
 * en 1,5 días: con el freno en 3, la colonia sin huerto vivía por debajo del freno y no cavaba nunca. El margen es lo
 * que tarda una recolección en volver con lo juntado: más abajo es que la recolección no da abasto (invierno, ladera
 * pelada) y ahí la comida va primero. En verano y otoño (5 y 8 días) el freno sigue en 3.
 */
export const CAVA_FOOD_MARGIN = 0.25;
/** Ticks seguidos en que nadie alcanza una marca tuya de excavar antes de quitarla (2 días). */
export const TUYA_SIN_LLEGAR_TICKS = 2 * TICKS_PER_DAY;
/** Con la comida por debajo de FORAGE_URGENT_DAYS días, recolectar pasa a prioridad 1 para quien la tenga activada. */
export const FORAGE_URGENT_DAYS = 0.5;
/** Recolecciones abiertas a la vez como máximo: 1 por cada FORAGE_JOBS_PER colonos vivos (al menos 1). */
export const FORAGE_JOBS_PER = 3;
/** Ticks de trabajo (a velocidad 100 %) para recolectar una casilla de hongos silvestres. */
export const FORAGE_TICKS = 60;
/**
 * Comida por casilla de hongos de la SUPERFICIE recolectada según la estación (primavera, verano, otoño,
 * invierno). En invierno los hongos de la ladera están helados: no se recolectan (como las plantas que el
 * frío mata en RimWorld o las que no están en temporada en Dwarf Fortress).
 */
export const FORAGE_YIELD: readonly number[] = [2, 2, 1, 0];
/** Comida por casilla de hongos de cueva (z ≥ 1): bajo la roca no hay estaciones. */
export const FORAGE_CAVE_YIELD = 2;
/** Comida de una casilla de hongos de la superficie excavada (marcada) en invierno: helados, rinden poco. */
export const FUNGUS_FOOD_FROZEN = 1;
/**
 * Rebrote de los hongos silvestres de la superficie: una vez por día, si hay menos de WILD_CAP_PCT % de la
 * superficie con hongos, brotan WILD_REGROW_PCT[estación] % de ese tope (mínimo 1 si el porcentaje no es 0).
 * En un mapa de 64×64 el tope es 163 casillas y brotan ~8 por día en primavera y verano (~16 de comida):
 * la ladera mantiene unos 10–15 enanos mientras hace calor, nunca en invierno.
 */
export const WILD_CAP_PCT = 4;
export const WILD_REGROW_PCT: readonly number[] = [5, 5, 2, 0];
/** Intentos de sorteo de casilla por cada brote (las casillas no aptas se saltan). */
export const WILD_REGROW_TRIES = 8;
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

// --- Era de la Piedra Viva: fauna, caza, fuego y piedra tallada (stoneage.ts, fauna.ts) ---
/** Cada cuántos ticks se mueve la fauna (un paso por animal como mucho: los enanos son más rápidos). */
export const FAUNA_MOVE_PERIOD = 5;
/** Cada cuántos ticks se revisan las cazas (crear, seguir a la presa, replanificar al cazador). */
export const HUNT_PERIOD = 10;
/** Cada cuántos ticks corre la vida de la fauna (migraciones, llegadas, crías, apariciones en cavernas). */
export const FAUNA_LIFE_PERIOD = 300;
/** Animales vivos como máximo en el mapa (ranuras fijas). */
export const FAUNA_CAP = 48;
/** Probabilidad (en %) de cría por especie y pasada de vida, si hay al menos dos adultos y no está llena. */
export const FAUNA_BREED_PCT = 6;
/** Probabilidad (en %) por pasada de vida de que llegue una manada de una especie de la estación que falta. */
export const FAUNA_ARRIVE_PCT = 12;
/** Ticks que tarda una cría en ser adulta (rinde la mitad mientras tanto). */
export const FAUNA_GROWN_TICKS = 6 * 1200;
/** Las fieras no aparecen antes de este día (primeros minutos tranquilos). */
export const FAUNA_DANGER_FROM_DAY = 10;
/** Ticks entre dos ataques de la misma fiera. */
export const FAUNA_ATTACK_COOLDOWN = 150;
/** Probabilidad (en %) de que un ataque de fiera hiera (si no, el enano lo esquiva). */
export const FAUNA_ATTACK_HIT_PCT = 45;
/** Probabilidad (en %) de que una herida de fiera sea grave. */
export const FAUNA_GRAVE_PCT = 25;
/** Caza "cuando falta comida": se caza si la comida no llega a tantos días para los vivos. */
export const HUNT_FOOD_DAYS = 3;
/** Ticks de trabajo de un intento de caza (acercarse, apuntar y lanzar). */
export const HUNT_TICKS = 30;
/** Probabilidad base (en %) de acertar; +2 por nivel de combate, +15 con herramienta; tope 95. */
export const HUNT_HIT_BASE = 50;
/** Probabilidad (en %) de que la presa mansa responda a un fallo o golpe con una coz (herida leve). */
export const HUNT_KICK_PCT = 4;
/** Probabilidad (en %) de que una fiera responda a cada intento de caza con un ataque. */
export const HUNT_REVENGE_PCT = 35;
/** Cazas que pueden replanificar su camino por pasada. */
export const HUNT_REPATHS = 4;

/** Hogueras como máximo. */
export const MAX_HEARTHS = 32;
/** Piedra que cuesta una hoguera (un círculo de piedras). */
export const HEARTH_COST = 3;
/**
 * Piedra por casilla de bancal (fase 6f: 2; una casilla ya no alimenta a 8 sino a un tercio de enano). Vive aquí (y
 * no en sim.ts, que la reexporta) para que la pantalla y los textos la lean sin traer el núcleo (REV6C-02).
 */
export const FARM_COST = 2;
/** Un costo de piedra en palabras ("dos piedras"), para los textos que lo dicen. */
export function piedrasEnPalabras(n: number): string {
  const w = ["cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"][n] ?? String(n);
  return `${w} ${n === 1 ? "piedra" : "piedras"}`;
}
/** Cada cuántos ticks se revisan las hogueras (combustible, frío, incendio, cocinar y tallar). */
export const FIRE_PERIOD = 100;
/** Ticks que dura encendida una unidad de combustible (2 por día y hoguera). */
export const FUEL_TICKS = 600;
/** Combustible por casilla de tierra (raíces y turba) o de hongos (tallos) excavada o recolectada. */
export const FUEL_PER_DIG = 1;
/**
 * Juntar tallos secos de un huerto (AUD3-02): combustible que da cada tanda y ticks de trabajo. Una tanda
 * mantiene una hoguera día y medio.
 */
export const FUEL_PER_STALKS = 3;
export const STALKS_TICKS = 60;
/** Se juntan tallos mientras el combustible (guardado y en camino) no llegue a tantos días por hoguera. */
export const FUEL_TARGET_DAYS = 3;
/** Radio (Chebyshev, mismo nivel) de la luz y el calor de una hoguera. */
export const HEARTH_RADIUS = 5;
/**
 * Brasa dormida (fase 6e, saber "Brasa dormida", clave fuego_lento): de noche (la segunda mitad del día) la hoguera
 * tapada con ceniza gasta EMBER_BURN_PCT % del fuego y alumbra solo EMBER_RADIUS casillas (las fieras se acercan),
 * pero sigue dando calor y se puede asar en ella. Media noche a la mitad = un cuarto menos por día, lo mismo que
 * daba antes el "+1/3 por carga" invisible.
 */
export const EMBER_RADIUS = 2;
export const EMBER_BURN_PCT = 50;
/** ¿Es de noche? El día del juego empieza al amanecer y anochece a la mitad (la luz de render.ts y "Anochece"). */
/**
 * Soplar la brasa (fase 6e, tajada 3): al amanecer la brasa que durmió sigue dormida hasta que alguien despierto pasa a
 * SOPLO_R casillas o menos y la sopla (la pose dura SOPLO_TICKS).
 */
export const SOPLO_R = 3;
export const SOPLO_TICKS = 40;
export const isNightTick = (tick: number): boolean => tick % TICKS_PER_DAY >= TICKS_PER_DAY / 2;
/** En invierno pasa frío quien está en los niveles 0..COLD_MAX_Z sin una hoguera cerca (más hondo, la roca abriga). */
export const COLD_MAX_Z = 2;
/**
 * La roca somera hiela (decisión "El lugar vuelve a apretar", 2026-12-24): en una tierra de helada larga (`Climate.rocaHiela`), el bancal de los
 * niveles 1..COLD_MAX_Z sin una hoguera encendida cerca crece a este % en las estaciones que hiela.
 */
// 25 → 50 (decisión "La barba vuelve a aguantar lo árido", 2026-12-24): con la simple que no sabe de la helada, la mitad
// ya aprieta donde avisa la tarjeta, y la colonia que sí la lee (ECON-01, la adaptada) no queda corta.
export const HELADA_SOMERA_PCT = 50;
/** Cada cuántos ticks se reparte el frío o el calor del fuego en invierno. */
export const COLD_PERIOD = 600;
/** Probabilidad (en milésimas por pasada) de que una hoguera con hongos o huerto pegados suelte chispas. */
export const FIRE_RISK_PERMILLE = 3;
/** Comida cruda que usa una tanda de cocina y raciones cocinadas que da (+1 con cocina ≥ COOK_SKILL_BONUS). */
export const COOK_RAW = 2;
export const COOK_YIELD = 3;
export const COOK_SKILL_BONUS = 8;
export const COOK_TICKS = 60;
/** Se cocina mientras las raciones cocinadas no lleguen a tantos días para los vivos. */
export const COOK_TARGET_DAYS = 2;
/** Tallar una herramienta: piedra que gasta (o 1 piedra y 1 hueso) y ticks de trabajo. */
export const TOOL_STONE = 2;
export const CARVE_TICKS = 80;
/** Herramientas que se buscan tener (en uso y guardadas): 1 por cada TOOLS_PER colonos vivos. */
export const TOOLS_PER = 2;
/** Duración de una herramienta: pasadas de necesidades (10 ticks) trabajando con ella (unos 2 días de trabajo). */
export const TOOL_DURABILITY = 240;
/** Velocidad extra (en %) al excavar y cazar con herramienta. */
export const TOOL_SPEED_PCT = 30;

// --- Aviso del invierno (seasons.ts) ---
/** Día del verano en que se hace la cuenta del invierno (carta "Se acerca el invierno" si no alcanza). */
export const WINTER_WARN_SUMMER_DAY = 6;
/** Día del otoño del recordatorio, si todavía no alcanza. */
export const WINTER_WARN_AUTUMN_DAY = 6;
/** Se avisa si lo previsto cubre menos de este porcentaje del invierno. */
export const WINTER_WARN_COVER_PCT = 100;
/**
 * Día de la primavera en que, donde el verano es seco (clima.ts `drought`), sale la cuenta de la sequía (REV4-03):
 * cuántos días alcanza la comida con la ladera seca. Antes del día 12, con margen para plantar un huerto.
 */
export const DROUGHT_WARN_SPRING_DAY = 6;
/**
 * Sequías, parte 1 (src/core/sequia; diseño "Sequías con historia", aprobado por David el 2026-12-26): en una sequía el
 * agua de un bancal (huertos.ts `waterPct`, arriba y abajo) no pasa de TOPE_SEQUIA_PCT: casi no crece, y el riego a mano
 * o la barba no lo levantan. Con un río o un acuífero a mano (agua.ts `fuenteDurable`) aprieta menos: TOPE_SEQUIA_RIO_PCT,
 * o TOPE_SEQUIA_RIO_SECO_PCT en un lugar seco (lluvia < 25), donde un año así golpea más.
 */
export const TOPE_SEQUIA_PCT = 10;
export const TOPE_SEQUIA_RIO_PCT = 50;
export const TOPE_SEQUIA_RIO_SECO_PCT = 25;

// --- Obras solas (fase 6a, systems/obras.ts; los textos y los datos de cada obra en src/content/obras.ts) ---
/** Noches seguidas fuera de un lugar propio (de alguien del hogar) que disparan la obra. "2 de las últimas 3". */
export const NOCHES_SUELO = 2;
/** Radio (Chebyshev, casillas) del mapa de interés alrededor del ancla. */
export const OBRAS_RADIO = 10;
/** Candidatas que se guardan por día (las mejores). */
export const K_CANDIDATAS = 32;
/** Tope de obras solas nuevas por día: OBRAS_DIA_BASE + 1 por cada OBRAS_DIA_POR N0. */
export const OBRAS_DIA_BASE = 6;
export const OBRAS_DIA_POR = 10;
/** El fantasma se ve un día antes de empezar. */
export const FANTASMA_TICKS = TICKS_PER_DAY;
/** Cada cuántos ticks se validan las obras y se empiezan las que ya cumplieron su día de fantasma. */
export const OBRAS_VALIDAR_PERIOD = 50;
/** Una obra quitada no vuelve a esa casilla en un año. */
export const VETO_TICKS = TICKS_PER_YEAR;
/** "No aquí": zona de (2·NOAQUI_R+1)² casillas del nivel. */
export const NOAQUI_R = 2;
/** Fatiga extra que se recupera por pasada durmiendo en el lugar propio (SLEEP_RECOVERY es 4). */
export const DESCANSO_EXTRA = 0;
/** Nodos del camino hasta el lugar propio (si no alcanza, duerme donde está). */
export const CAMA_NODOS = 6000;
/**
 * Caminos al lugar propio por tick (AUD6A-02): cuando media colonia se cansa a la vez, los demás esperan a la pasada
 * siguiente de necesidades (NEEDS_PERIOD ticks), con sueño pero todavía despiertos.
 */
export const CAMA_CAMINOS_TICK = 8;
/** Herramientas talladas en el borde del fuego que hacen pedir un rincón de tallado propio (la primera carta). */
export const TALLADO_PIDE = 3;
/** Rechazado el rincón de tallado ("No"), no se vuelve a pedir en este tiempo. */
export const TALLADO_NO_TICKS = TICKS_PER_YEAR;
/** Pesos de las reglas de sitio de las obras (enteros). */
export const OB_P_DIST = 12; // por casilla de cercanía al ancla
export const OB_P_FUEGO = 70; // dentro de la luz de una hoguera encendida
export const OB_P_ABRIGO = 14; // por vecina sólida (8 vecinas)
export const OB_P_AGUA = 40; // sin agua a 3 casillas o menos
export const OB_P_BAJO = 60; // rincón bajo tierra
export const OB_P_PASO = 20; // lejos de una escalera

// ---------------------------------------------------------------- menú 🔨 Construir (systems/construir.ts)
/** Piedra (del material elegido) por muro. Excavarlo o demolerlo devuelve 1: la mitad, como el resto de lo demolido. */
export const MURO_COST = 2;
/** Ticks de trabajo: levantar un muro, pulir una pared o un suelo, y demoler (por tipo de cosa). */
export const MURO_TICKS = 50;
export const PULIR_TICKS = 80;
export const DEMOLER_TICKS = 30;
/** Piedra (del material elegido) por losa de suelo. Demolerla devuelve 1 (la mitad, hacia arriba). */
export const SUELO_COST = 1;
/** Ticks de trabajo: enlosar una casilla y grabar una pared o un suelo pulidos (lo más lento del menú: es arte). */
export const SUELO_TICKS = 40;
export const GRABAR_TICKS = 160;
/** Puntos de calidad que suman los grabados de un cuarto: uno por grabado, hasta este tope. */
export const GRABADOS_TOPE = 2;
