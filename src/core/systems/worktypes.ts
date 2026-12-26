/**
 * Tipos de trabajo → oficios de SKILLS (src/core/people/api.ts).
 *  - Excavar y tallar escaleras → minería.
 *  - Enterrar un cadáver (cavar su tumba) → construcción.
 *  - Recolectar hongos silvestres (automático cuando falta comida, forage.ts) → agricultura.
 *  - Juntar tallos secos de los huertos para el fuego (JOB_FUEL, automático cuando baja el combustible) → agricultura.
 *  - Sembrar, cosechar, escardar, rehacer la cama y regar a mano los bancales (huertos.ts, fase 6f) → agricultura.
 *  - Pescar en un puesto y tender o vaciar la nasa (JOB_FISH, JOB_NASA) → pesca (oficio propio desde el 25 de diciembre
 *    de 2026; antes, agricultura).
 *  - Cazar (JOB_HUNT) → combate; cocinar (JOB_COOK) → cocina; tallar herramientas (JOB_CARVE) → artesanía.
 *  - Acarrear: todavía no existe.
 */
import { SKILLS, type SkillName } from "../people/api";
import { Mark } from "../map";

export const NUM_SKILLS = SKILLS.length;
export const skillIndex = (s: SkillName): number => SKILLS.indexOf(s);
export const SKILL_MINERIA = skillIndex("mineria");
export const SKILL_AGRICULTURA = skillIndex("agricultura");
export const SKILL_CONSTRUCCION = skillIndex("construccion");
export const SKILL_COCINA = skillIndex("cocina");
export const SKILL_ARTESANIA = skillIndex("artesania");
export const SKILL_COMBATE = skillIndex("combate");
/** La pesca por su cuenta (2026-12-25): oficio propio; antes pescar era agricultura. */
export const SKILL_PESCA = skillIndex("pesca");

/**
 * Tipo de trabajo que no sale de una marca del mapa: enterrar el cadáver que yace en la casilla.
 * Comparte `JobBoard.kind` con las marcas (Mark.Dig, Mark.Stair), así que no puede coincidir con
 * ningún valor de Mark.
 */
export const JOB_BURY = 16;

/**
 * Tipo de trabajo sin marca: recolectar los hongos silvestres de la casilla (REV2-01). Lo crea el
 * sistema de recolección (forage.ts) cuando la comida de la colonia baja; tampoco coincide con Mark.
 */
export const JOB_FORAGE = 17;

/**
 * Trabajos de la Era de la Piedra Viva (stoneage.ts; decisión 2026-12-18 "Fauna y caza, fuego y piedra tallada").
 * Sin marca: los crea y valida su propio sistema. Ninguno coincide con Mark.
 *  - JOB_HUNT: cazar el animal que está en la casilla (el trabajo sigue al animal). Combate. Se trabaja a distancia.
 *  - JOB_COOK: cocinar en el puesto junto a una hoguera encendida. Cocina. Se trabaja parado en la casilla.
 *  - JOB_CARVE: tallar una herramienta de piedra en el puesto junto a una hoguera. Artesanía. Parado en la casilla.
 */
export const JOB_HUNT = 18;
export const JOB_COOK = 19;
export const JOB_CARVE = 20;
/**
 * Juntar tallos secos (AUD3-02): cortar los tallos viejos de un huerto para el fuego. Agricultura. Se trabaja
 * parado sobre el huerto (es caminable). Lo crea el fuego de stoneage.ts cuando baja el combustible.
 */
export const JOB_FUEL = 21;
/**
 * Pescar a mano (fase 6b, systems/agua.ts): en un puesto marcado en el agua, parado en la orilla. Oficio: pesca (antes,
 * agricultura). Lo crea y valida el agua.
 */
export const JOB_FISH = 22;
/**
 * Obras solas (fase 6a, systems/obras.ts): tender un jergón (parado sobre la casilla) y cavar un rincón para dormir
 * (desde la galería, como excavar). Construcción. Los crea y valida el módulo de obras.
 */
export const JOB_JERGON = 23;
export const JOB_NICHO = 24;
/** Armar el rincón de tallado que se aceptó con su carta (fase 6a): parado sobre la casilla. Construcción. */
export const JOB_TALLADO = 25;
/**
 * Agua viva, segunda parte (fase 6b, systems/agua-obras.ts). Números altos a propósito: otras fases agregan trabajos
 * desde el 26 en paralelo. Los crea y valida el agua; se trabajan desde una casilla vecina.
 *  - JOB_NASA: tender la nasa en el agua y, después, vaciarla. Agricultura (como pescar).
 *  - JOB_POZO: cavar un nivel del pozo. Minería.
 *  - JOB_ACEQUIA: cavar una casilla de la acequia. Minería.
 *  - JOB_TAPAR: echar piedra y barro donde entra el agua de una filtración. Construcción.
 */
export const JOB_NASA = 40;
export const JOB_POZO = 41;
export const JOB_ACEQUIA = 42;
export const JOB_TAPAR = 43;
/**
 * Huertos vivos (fase 6f, systems/huertos.ts): las rutinas del granjero sobre un bancal, paradas sobre una casilla del
 * bancal (los huertos son caminables). Agricultura. Los crea y valida el módulo de huertos.
 */
export const JOB_SEMBRAR = 26;
export const JOB_COSECHAR = 27;
export const JOB_ESCARDAR = 28;
export const JOB_CAMA = 29;
export const JOB_REGAR = 30;
/** ¿Es una rutina del huerto? */
/**
 * Fase 6g, tramo 1 (src/core/elaboracion): cocer una tanda de vasijas en la fosa de cocción, parado sobre ella.
 * Artesanía. Lo crea y valida la elaboración.
 */
export const JOB_COCER = 44;
export const isFarmJob = (kind: number): boolean => kind >= JOB_SEMBRAR && kind <= JOB_REGAR;
/**
 * Cabos de la fase 8 (historia/ruinas.ts, 2026-12-23): ir a mirar una ruina cercana de la que se sabe (lo contaron al
 * llegar). Lo crea y lo da la ruina al más curioso que esté libre; se trabaja desde una vecina. Combate (como cazar:
 * salir lejos). Número alto: 60 a 62 son de aire y agua-obras.
 */
export const JOB_EXPLORAR = 63;
/**
 * Enfermería, tramo E1 (src/core/enfermeria, 2026-12-24): atender a un herido (medicina; se trabaja desde una vecina de
 * la casilla del herido), llevar a un herido grave a la cama de curar (lo da la enfermería a quien acompaña; desde una
 * vecina) y armar el rincón del curandero o una cama de curar (construcción, parado sobre la casilla). Números altos
 * para no chocar con los tramos en paralelo. Los crea y valida la enfermería.
 */
export const JOB_ATENDER = 70;
export const JOB_LLEVAR = 71;
export const JOB_ARMAR_CURA = 72;
export const SKILL_MEDICINA = skillIndex("medicina");
/** Distancia (Chebyshev, mismo nivel) desde la que se puede cazar: lanza o piedra con honda. */
export const HUNT_RANGE = 3;

/**
 * Trabajo cuyo tiempo, fin y etiqueta define un módulo (JobBoard.custom[kind]). validateJobs no lo toca:
 * su módulo lo valida y lo cancela.
 */
export interface CustomJob {
  /** Ticks de trabajo a velocidad 100 %. */
  ticks: number;
  /** Ticks según la casilla del trabajo (huertos: según el tamaño del bancal); si falta, `ticks`. */
  time?(target: number): number;
  /** Termina el trabajo `id` (ya quitado del tablero) en la casilla `target`, hecho por el colono `a`. */
  complete(id: number, target: number, a: number): void;
  /** Etiqueta para la ficha: trabajando o caminando hacia el trabajo. */
  label(working: boolean): string;
  /** Etiqueta según la casilla (los quehaceres: dónde barre y por qué); si falta, `label`. */
  labelAt?(working: boolean, target: number): string;
  /** La cuadrilla N1 (n1.ts) también lo toma (sin esto, solo los N0: cazar, cocinar y lo de un módulo). */
  n1?: boolean;
}

/** ¿El trabajo se hace parado sobre su casilla (entierro, cocinar, tallar)? */
export function worksOnTile(kind: number): boolean {
  if (kind >= JOB_ALLANAR && kind <= JOB_ARREGLAR) return true; // 10b: carros y caminos, parados sobre la casilla
  if (kind >= JOB_ASENTAR && kind <= JOB_AFILAR) return true; // obras sin piedra (cuidados.ts)
  return kind === JOB_TALLAR_PIEZA || kind === JOB_PONER_PIEZA || kind === JOB_BURY || kind === JOB_BARRER || kind === JOB_ORDENAR || kind === JOB_COOK || kind === JOB_CARVE || kind === JOB_COCER || kind === JOB_FUEL || kind === JOB_JERGON || kind === JOB_TALLADO || kind === JOB_ARMAR_CURA || isFarmJob(kind);
}

/** ¿El trabajo sale de una marca del mapa (Mark.Dig … Mark.Grabar) y depende de ella? */
export function isMarkJob(kind: number): boolean {
  return kind >= Mark.Dig && kind <= Mark.Grabar;
}

/**
 * Menú 🔨 (systems/construir.ts): Demoler y Pulir se trabajan desde una vecina o parados sobre la casilla si es
 * caminable (una escalera en un pozo angosto, un suelo). El muro, siempre desde una vecina (no se levanta donde se pisa).
 */
export function onOrBeside(kind: number): boolean {
  return kind === Mark.Quitar || kind === Mark.Pulir || kind === Mark.Suelo || kind === Mark.Grabar;
}

/** Oficio de un tipo de trabajo (marca del mapa o JOB_BURY). */
export function skillOfMark(mark: Mark | number): number {
  if (mark >= JOB_ALLANAR && mark <= JOB_ARREGLAR) return SKILL_CONSTRUCCION; // 10b: carros y caminos
  if (mark === Mark.Quitar || mark === Mark.Muro || mark === Mark.Suelo) return SKILL_CONSTRUCCION;
  if (mark === Mark.Pulir || mark === Mark.Grabar) return SKILL_ARTESANIA;
  if (mark === JOB_ATENDER) return SKILL_MEDICINA;
  if (mark === JOB_LLEVAR || mark === JOB_ARMAR_CURA) return SKILL_CONSTRUCCION;
  if (mark === JOB_DEFENSA) return SKILL_CONSTRUCCION;
  if (mark === JOB_BARRER || mark === JOB_ORDENAR) return SKILL_CONSTRUCCION; // los quehaceres: cuidar lo hecho
  if (mark >= JOB_ASENTAR && mark <= JOB_AFILAR) return SKILL_CONSTRUCCION; // obras sin piedra (cuidados.ts)
  if (mark === JOB_RENOVAR) return SKILL_CONSTRUCCION; // renovar lo viejo (renovar.ts)
  if (mark === JOB_CARBONERA) return SKILL_CONSTRUCCION; // 10a: cuidar la carbonera
  if (mark === JOB_FUNDIR || mark === JOB_SOPLAR) return SKILL_ARTESANIA; // 10a: fundir y soplar el fuelle
  if (mark === JOB_FUERZA) return SKILL_CONSTRUCCION;
  if (mark === JOB_HORNO_BAJO || mark === JOB_FORJA) return SKILL_ARTESANIA; // 10g: horno bajo y yunque
  if (mark === JOB_OBRA_GREMIO) return SKILL_CONSTRUCCION; // 10g: torre del horno, muro con almenas
  if (mark === JOB_CIGONAL) return SKILL_AGRICULTURA;
  if (mark === JOB_BURY || mark === JOB_JERGON || mark === JOB_NICHO || mark === JOB_TALLADO || mark === JOB_TAPAR) return SKILL_CONSTRUCCION;
  if (mark === JOB_FISH || mark === JOB_NASA) return SKILL_PESCA; // la pesca por su cuenta (2026-12-25)
  if (mark === JOB_FORAGE || mark === JOB_FUEL || isFarmJob(mark)) return SKILL_AGRICULTURA;
  if (mark === JOB_HUNT || mark === JOB_EXPLORAR) return SKILL_COMBATE;
  if (mark === JOB_AMANSAR || mark === JOB_CUIDAR) return SKILL_AGRICULTURA; // 8e (C2): criar es oficio de campo
  if (mark === JOB_COOK) return SKILL_COCINA;
  if (mark === JOB_CARVE || mark === JOB_COCER || mark === JOB_TALLAR_PIEZA) return SKILL_ARTESANIA;
  if (mark === JOB_PONER_PIEZA) return SKILL_CONSTRUCCION;
  return SKILL_MINERIA;
}

/**
 * Oficios que tienen al menos un tipo de trabajo hoy. La interfaz muestra botones de prioridad solo
 * para estos (decisión 2026-12-18 en docs/decisiones.md); al agregar un trabajo de otro oficio, hay que
 * sumarlo aquí y su columna aparece sola.
 */
export const ACTIVE_SKILLS: readonly number[] = [SKILL_MINERIA, SKILL_AGRICULTURA, SKILL_PESCA, SKILL_CONSTRUCCION, SKILL_COCINA, SKILL_ARTESANIA, SKILL_COMBATE, SKILL_MEDICINA];

/**
 * Fase 8e, tramo C2 (criaturas/crianza.ts): domar y criar. Agricultura (el cuidado de los animales es oficio de campo).
 * Números altos para no chocar con los que agregan otros tramos en paralelo. Los crea y valida la crianza.
 *  - JOB_AMANSAR: junto al animal quieto que se amansa (el cornamusgo, un día de comida por vez).
 *  - JOB_CUIDAR: en la casa de los criados (corral, galería o velario): darles de comer, ordeñar, juntar la seda.
 */
export const JOB_AMANSAR = 76;
export const JOB_CUIDAR = 77;

/**
 * Fase 9, tramo 9b (src/core/defensa): levantar una obra de defensa (puerta de la boca, mojón del vigía, zanja de
 * puntas, humo en la boca, poste de golpes, estandarte, piedra de los caídos, puntales del techo suelto). Construcción;
 * se trabaja desde una vecina. Número alto a propósito (los demás tramos agregan trabajos en paralelo).
 */
export const JOB_DEFENSA = 80;

/**
 * Las cadenas (src/core/caos/esquivar.ts, Ficha 19b): apagar una casilla que arde, desde una vecina, con el agua del
 * odre, de un cántaro o de una charca cercana. Lo crea y lo da caos a quien tiene con qué. Número alto (los demás
 * tramos agregan trabajos en paralelo).
 */
export const JOB_APAGAR = 88;
/**
 * Fase 10, tramo 10a (src/core/metal): cuidar la carbonera (construcción, desde una vecina), fundir en el horno y pisar
 * el fuelle (artesanía, desde una vecina). Números altos para no chocar con los tramos en paralelo. Los crea y valida
 * el metal. El fuego contra la roca usa la marca `Mark.FuegoRoca` (24) como trabajo (minería).
 */
export const JOB_CARBONERA = 90;
export const JOB_FUNDIR = 91;
export const JOB_SOPLAR = 92;
/**
 * 10a: el trabajo de la marca "Fuego contra la roca" (`Mark.FuegoRoca`, 24) no puede usar el número de la marca: el 24
 * ya es `JOB_NICHO`. El barrido de marcas y las órdenes directas lo traducen con `jobDeMarca`.
 */
export const JOB_FUEGO_ROCA = 93;
export function jobDeMarca(mk: number): number {
  return mk === Mark.FuegoRoca ? JOB_FUEGO_ROCA : mk;
}

/**
 * Fase 10, tramo 10d (src/core/fuerza): levantar, sacar, volver a poner o arreglar una obra de fuerza (rueda, molino,
 * noria…) o una casilla de un trazo (ejes, acueducto, presa): construcción, desde una vecina. Tirar del cigoñal por la
 * mañana: campo. Números altos para no chocar con los otros tramos de la fase 10, que agregan trabajos en paralelo.
 */
export const JOB_FUERZA = 110;
export const JOB_CIGONAL = 111;

/**
 * Fase 10, tramo 10b (src/core/carros): allanar una casilla de camino, tender tablones, hacer una rampa de carro,
 * tender vía, llevar un carro (engancharlo, cargarlo o descargarlo, parado junto a él), hacer un vehículo y arreglar su
 * rueda. Construcción; parados sobre la casilla. Números altos (120 a 129) para no chocar con los demás tramos.
 */
export const JOB_ALLANAR = 120;
export const JOB_TABLONES = 121;
export const JOB_RAMPA = 122;
export const JOB_VIA = 123;
export const JOB_CARRO = 124;
export const JOB_HACER_CARRO = 125;
export const JOB_ARREGLAR = 126;

/**
 * Fase 10, tramo 10g (src/core/gremios): cargar el horno bajo y martillar en el yunque (artesanía, desde una vecina),
 * poner la carga de polvo que truena (minería, desde una vecina) y levantar una obra del tramo (la torre del horno que
 * no duerme, el muro con almenas: construcción). Números altos (130 a 133) para no chocar con los otros tramos.
 */
export const JOB_HORNO_BAJO = 130;
export const JOB_FORJA = 131;
export const JOB_CARGA = 132;
export const JOB_OBRA_GREMIO = 133;

/**
 * Zona de cantera (src/core/zonas/cantera.ts; decisión "Zona de cantera" del 2026-12-25): llevar la piedra picada en tu
 * zona de cantera a la despensa o al montón más cercano (minería, desde una vecina). Lo crea y lo valida la zona de
 * cantera para quien picó la roca. Número alto (los demás tramos agregan trabajos en paralelo).
 */
export const JOB_ACARREO = 150;

/**
 * Salas equipadas, parte 1 (systems/salas.ts, 2026-12-25): tallar una pieza de sala (mesa, banco, lámpara) en su
 * puesto, parado sobre la casilla (artesanía), y llevarla a su sala y dejarla, parado sobre la casilla donde queda
 * (construcción). Números altos para no chocar con los demás tramos (140 a 143 son de la fase 11).
 */
export const JOB_TALLAR_PIEZA = 156;
export const JOB_PONER_PIEZA = 157;

/**
 * Los quehaceres (systems/quehaceres.ts; decisión "Trabajo diario: dos canteras y los quehaceres" del 2026-12-25):
 * barrer una casilla de sala o de losa con polvo y ordenar el almacén. Obras (construcción: cuidar lo hecho); parados
 * sobre la casilla. Los crea y valida el módulo de los quehaceres. Números altos (los demás agregan en paralelo).
 */
export const JOB_BARRER = 165;
export const JOB_ORDENAR = 166;

/**
 * Obras sin piedra (systems/cuidados.ts; decisión "Obras sin piedra" del 2026-12-25): asentar una losa o apisonar el
 * suelo gastado, repasar una pieza de sala, mullir un jergón y repasar el filo de la herramienta propia. Obras
 * (construcción: cuidar lo hecho); parados sobre la casilla. Números altos (los demás agregan en paralelo).
 */
export const JOB_ASENTAR = 175;
export const JOB_REPASAR = 176;
export const JOB_MULLIR = 177;
export const JOB_AFILAR = 178;

/**
 * Muros de verdad, parte 5 (systems/renovar.ts, 2026-12-26): renovar un muro o una losa vieja al estilo de la era de
 * la colonia (obras; un muro desde una vecina, una losa desde una vecina). Lo crea y valida la renovación.
 */
export const JOB_RENOVAR = 185;
