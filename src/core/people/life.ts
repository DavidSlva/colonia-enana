/**
 * Ciclo de vida (fase 3): etapas, fertilidad, vejez, crianza y nombres de los recién nacidos.
 * Solo datos y funciones puras con enteros; el estado vive en People (people.ts).
 * Decisión del 2026-12-18 en docs/decisiones.md ("Fase 3: nacimientos, muertes y generaciones").
 */
import { TICKS_PER_DAY, TICKS_PER_YEAR, TICKS_PER_SEASON } from "../calendar";

/** Etapas de la vida. El número se usa en la API (lifeStage). */
export const enum Stage {
  Nino = 0,
  Adulto = 1,
  Anciano = 2,
}

/** Edad (años) a la que se es adulto, como los enanos de Dwarf Fortress. */
export const ADULT_AGE = 12;
/** Desde esta edad un niño ayuda en tareas livianas (recolectar, cultivar). Antes solo juega y aprende. */
export const CHILD_WORK_AGE = 6;
/** Edad desde la que se es anciano: trabaja más lento y enseña mejor. */
export const ELDER_AGE = 75;
/**
 * La niñez corre más rápido que el calendario (RimWorld usa ×4 por defecto hasta los 13): con ×3, un niño
 * nacido en la colonia es adulto a los 4 años del calendario. Después, un año de edad = un año del calendario.
 */
export const CHILD_GROWTH = 3;
/** Ticks del calendario que tarda un recién nacido en llegar a adulto. */
export const CHILDHOOD_TICKS = (ADULT_AGE * TICKS_PER_YEAR) / CHILD_GROWTH;

/** Velocidad de trabajo (%) de un niño que ayuda y de un anciano. */
export const CHILD_SPEED_PCT = 60;
export const ELDER_SPEED_PCT = 80;

// --- Sexo (solo para el embarazo) ---
export const enum Sex {
  Mujer = 0,
  Hombre = 1,
}

// --- Embarazo y nacimientos ---
/** El embarazo dura una estación (15 días). */
export const GESTATION_TICKS = TICKS_PER_SEASON;
/** Tras un parto, un año de crianza sin nuevo embarazo. */
export const BIRTH_SPACING_TICKS = TICKS_PER_YEAR;
/**
 * Probabilidad base de concebir por pareja y día, en partes por millón. Con 13 300 la espera media es de 75 días
 * (1,25 años): sumados la estación de embarazo y el año de crianza, una pareja joven con comida y lugar tiene un hijo
 * cada ~2,5 años de juego. Antes 6000 (~4 años); David pidió hijos más seguidos (decisión "La población crece
 * despacio", 2026-12-26). La comida guardada y el lugar excavado siguen frenando igual (foodFactor, spaceFactor).
 */
export const CONCEIVE_PPM_PER_DAY = 13300;
/** Fertilidad (%) según edad y sexo. */
export function fertility(age: number, sex: number): number {
  if (age < 16) return 0;
  if (sex === Sex.Mujer) {
    if (age <= 35) return 100;
    if (age >= 60) return 0;
    return Math.trunc(((60 - age) * 100) / 25);
  }
  if (age <= 50) return 100;
  if (age >= 90) return 0;
  return Math.trunc(((90 - age) * 100) / 40);
}

// --- Control de población (comida y lugar) ---
/** Con menos días de comida por cabeza no se busca tener hijos; desde FOOD_DAYS_FULL, la fertilidad es plena. */
export const FOOD_DAYS_MIN = 2;
const FOOD_DAYS_FULL = 8;
/** Lugar: el campamento inicial alcanza para HOUSING_BASE enanos; cada SPACE_PER_DWARF casillas excavadas bajo tierra, uno más. */
const HOUSING_BASE = 10;
const SPACE_PER_DWARF = 8;
/**
 * Enanos detallados (N0) como máximo (decisión de escala: 500 en un teléfono de gama media). Los que nacen
 * con el cupo lleno quedan en N1; cuando se libera lugar (con DETAIL_HYSTERESIS de margen), los N1 suben a N0.
 */
export const DETAIL_CAP = 500;
export const DETAIL_HYSTERESIS = 10;

/** % de fertilidad por comida guardada: 0 bajo FOOD_DAYS_MIN días por cabeza, 100 desde FOOD_DAYS_FULL. */
export function foodFactor(food: number, alive: number): number {
  if (alive <= 0) return 0;
  const tenths = Math.trunc((food * 10) / alive); // décimas de día por cabeza (1 comida por día)
  if (tenths < FOOD_DAYS_MIN * 10) return 0;
  if (tenths >= FOOD_DAYS_FULL * 10) return 100;
  return Math.trunc(((tenths - FOOD_DAYS_MIN * 10) * 100) / ((FOOD_DAYS_FULL - FOOD_DAYS_MIN) * 10));
}

/** Cuántos enanos caben según el lugar excavado. */
export function housingFor(space: number): number {
  return HOUSING_BASE + Math.trunc(space / SPACE_PER_DWARF);
}

/** % de fertilidad por lugar: baja en el último cuarto del cupo y es 0 al llenarlo. */
export function spaceFactor(pop: number, housing: number): number {
  if (pop >= housing) return 0;
  const ramp = Math.max(4, Math.trunc(housing / 4));
  return Math.min(100, Math.trunc(((housing - pop) * 100) / ramp));
}

// --- Vejez ---
/** Desde esta edad hay riesgo de morir de viejo; crece con el cuadrado de los años de más. */
const OLD_AGE_FROM = 65;
/** A esta edad la muerte es segura. */
export const MAX_AGE = 140;
/**
 * Probabilidad de morir de viejo en un día, en partes por millón. k(a − 65)² por año con k ≈ 4,85·10⁻⁵:
 * mediana de vida ≈ 100 años, 88 % llega a 85, ~1 % pasa de 130.
 */
export function oldAgePpmPerDay(age: number): number {
  if (age >= MAX_AGE) return 1_000_000;
  if (age <= OLD_AGE_FROM) return 0;
  const d = age - OLD_AGE_FROM;
  return Math.trunc((d * d * 808) / 1000);
}

// --- Crianza ---
/** Cada cuántos ticks aprenden los niños de los adultos cercanos. */
export const TEACH_PERIOD = 200;
/** Distancia (Chebyshev, mismo nivel) a la que un adulto enseña. */
export const TEACH_RANGE = 8;
/** Un niño se aleja como mucho esto de quien lo cuida antes de ir a buscarlo. */
export const FOLLOW_RANGE = 5;
/** Un niño no aprende un oficio por encima de (nivel del maestro − TEACH_GAP). */
export const TEACH_GAP = 1;

// --- Cortejo ---
/** Edad mínima para formar pareja por cortejo. */
export const ROMANCE_MIN_AGE = 18;
/** Opinión mutua mínima para cortejar, y diferencia de edad máxima. */
export const ROMANCE_OPINION = 30;
export const ROMANCE_AGE_GAP = 30;
/** Probabilidad diaria (ppm) con la opinión mínima, y cuánto sube por punto de opinión de más. */
export const ROMANCE_PPM = 2000;
export const ROMANCE_PPM_PER_POINT = 300;

// --- Duelo ---
/** Quien pierde a su pareja guarda luto un año antes de volver a emparejarse. */
export const MOURNING_TICKS = TICKS_PER_YEAR;

/** Con más vivos que esto, nacimientos y muertes de viejo solo van al registro (sin carta). */
export const CARD_POP_LIMIT = 40;

/**
 * Pasada de vida: cada persona, una vez por día, pero escalonada (AUD3 #5): el sistema corre cada LIFE_PERIOD
 * ticks y cada pasada mira a 1 de cada LIFE_SLICES personas (p % LIFE_SLICES). Con 10 000 personas, la pasada
 * de una vez costaba 5 ms en el servidor (de 15 a 25 en el teléfono).
 */
export const LIFE_SLICES = 24;
export const LIFE_PERIOD = TICKS_PER_DAY / LIFE_SLICES;

// --- Nombres (propios del juego) ---
/** Nombres de los fundadores (sim.ts) con su sexo, para asignarlo sin azar. */
export const FOUNDER_SEX: Readonly<Record<string, number>> = {
  Brunilda: Sex.Mujer,
  Erza: Sex.Mujer,
  Mirta: Sex.Mujer,
  Ruda: Sex.Mujer,
  Hilda: Sex.Mujer,
  Selma: Sex.Mujer,
  Tórvalo: Sex.Hombre,
  Gundo: Sex.Hombre,
  Olaf: Sex.Hombre,
  Bastián: Sex.Hombre,
  Doran: Sex.Hombre,
  Ivar: Sex.Hombre,
};

export const NAMES_F: readonly string[] = [
  "Albra", "Berta", "Cilda", "Dagna", "Edra", "Frida", "Gerda", "Halda", "Ilsa", "Jorna",
  "Karla", "Lunda", "Magra", "Nelda", "Orla", "Petra", "Quira", "Runa", "Sigra", "Tilda",
  "Ulda", "Vera", "Wenda", "Yrsa", "Zelda", "Amba", "Brena", "Corla", "Dita", "Elva",
  "Fenra", "Grisa", "Hela", "Isra", "Kelda", "Lisbet", "Marga", "Nora", "Osra", "Rilda",
];
export const NAMES_M: readonly string[] = [
  "Adal", "Borin", "Corvo", "Dagur", "Egil", "Fendo", "Garmo", "Halvar", "Ingo", "Jorund",
  "Kálor", "Lodur", "Magnar", "Norbo", "Orvar", "Pelmo", "Ragnar", "Sorlo", "Tormo", "Ulvar",
  "Valdo", "Wodo", "Yngo", "Zalmo", "Arno", "Brando", "Coldo", "Durin", "Elmo", "Faldo",
  "Gaspar", "Hodo", "Ilmo", "Kardo", "Lauro", "Morto", "Nardo", "Olgar", "Rurik", "Sedo",
];

/** Apellidos de los clanes vecinos: los recién llegados (forasteros y migrantes) traen el suyo. */
export const MIGRANT_SURNAMES: readonly string[] = [
  "Peñasco", "Grisalba", "Hondonada", "Lajadura", "Fragua", "Cardo", "Escarcha", "Pedernal", "Roblehondo", "Guijarro",
];
/** Edad de los recién llegados: adultos jóvenes (MIGRANT_AGE_MIN … MIGRANT_AGE_MIN + MIGRANT_AGE_SPAN − 1). */
export const MIGRANT_AGE_MIN = 18;
export const MIGRANT_AGE_SPAN = 18;
/**
 * Edad de los fundadores: FOUNDER_AGE_MIN + dos tiradas de 0 … FOUNDER_AGE_DRAW − 1 (18 a 56 años, media 37). Antes era
 * 20 + dos de 0 … 27 (20 a 74, media 47): la mitad de las expediciones llegaba sin ninguna mujer de menos de 36 y nadie
 * tenía hijos en años (decisión "La colonia no crecía" del 2026-12-18).
 */
export const FOUNDER_AGE_MIN = 18;
export const FOUNDER_AGE_DRAW = 20;
/** Edad hasta la que un adulto sin pareja cuenta como "sin pareja posible" (sin_pareja, para el director). */
export const LONELY_MAX_AGE = 45;

const ROMAN = ["", "", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

/** Apellido de una persona ("Hilda Musgo II" → "Musgo"). */
export function surnameOf(name: string): string {
  const parts = name.split(" ");
  return parts.length >= 2 ? parts[1] : "Hondo";
}

/**
 * Nombre sin repetir para un recién nacido: nombre de pila elegido desde `start` (azar del llamador) y el
 * apellido heredado. Si todas las combinaciones están usadas, agrega un ordinal ("Runa Musgo II").
 */
export function uniqueName(
  first: readonly string[],
  start: number,
  surname: string,
  used: ReadonlySet<string>,
  livingFirst?: ReadonlySet<string>,
): string {
  // Primero, un nombre de pila que no lleve nadie vivo (REV-P2: tres "Hilda" a la vez confunden).
  if (livingFirst)
    for (let k = 0; k < first.length; k++) {
      const f = first[(start + k) % first.length];
      const n = `${f} ${surname}`;
      if (!livingFirst.has(f) && !used.has(n)) return n;
    }
  for (let k = 0; k < first.length; k++) {
    const n = `${first[(start + k) % first.length]} ${surname}`;
    if (!used.has(n)) return n;
  }
  for (let ord = 2; ; ord++) {
    for (let k = 0; k < first.length; k++) {
      const n = `${first[(start + k) % first.length]} ${surname} ${ROMAN[ord] ?? String(ord)}`;
      if (!used.has(n)) return n;
    }
  }
}
