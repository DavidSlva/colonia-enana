/**
 * Contrato de la fase 4 entre el mundo (src/core/world/) y el mapa local (src/core/worldgen.ts).
 *
 * El mundo elige un lugar y lo describe con `SiteParams`; el generador local lo usa para
 * construir la montaña. Sin mundo (pruebas, partidas viejas) se usa `DEFAULT_SITE`, que
 * reproduce la montaña templada de siempre.
 *
 * Todo en enteros para que el determinismo no dependa de flotantes.
 */

/** Biomas de la superficie. Los ids se guardan: agregar al final, nunca reordenar. */
export const enum Biome {
  Bosque = 0, // templado y húmedo
  Pradera = 1, // templado y seco
  Tundra = 2, // frío
  Desierto = 3, // cálido y seco
  Pantano = 4, // húmedo y bajo
  Montaña = 5, // alto y rocoso
  Selva = 6, // cálido y húmedo
}

/** Perfil geológico de la roca del lugar. Los ids se guardan: agregar al final. */
export const enum Geology {
  Sedimentaria = 0, // capas blandas, poco mineral, mucha tierra arriba
  Ignea = 1, // roca dura, mineral metálico, poca tierra
  Metamorfica = 2, // mezcla, gemas y vetas
  Caliza = 3, // blanda, muchas cuevas y agua subterránea
}

export interface SiteParams {
  /** Semilla del lugar (derivada de la del mundo y de la celda elegida). */
  seed: number;
  biome: Biome;
  geology: Geology;
  /** Temperatura media anual, en grados enteros (−20..35). */
  temperature: number;
  /** Lluvia, 0..100. */
  rainfall: number;
  /** Altura, 0..100 (0 = llano bajo, 100 = cumbre). */
  elevation: number;
  /** Niveles (z) donde hay un estrato de cavernas abiertas; puede estar vacío. */
  cavernDepths: number[];
  /** Hay agua en la superficie (río o lago). */
  surfaceWater: boolean;
  /** Abundancia de vida (fauna y flora de la superficie), 0..100. */
  life: number;
  /** Peligro de la zona (fieras, clanes hostiles cerca), 0..100. */
  danger: number;
  /** Celda del mundo elegida, o −1 sin mundo. */
  worldX: number;
  worldY: number;
  /** (Opcional, fase 4) Semilla del mundo del que sale el lugar: con ella se rehace el mundo al cargar. */
  worldSeed?: number;
  /** (Opcional, fase 4) Nombre de la región ("Bosque Callado"), para los textos de llegada. */
  placeName?: string;
  /** (Opcional, fase 8d) Largo de la historia previa elegido al fundar; sin él, "media". */
  historiaLargo?: "corta" | "larga";
  /**
   * (Opcional, fase 8b) Ruinas de la historia previa que se dibujan en el mapa local (worldgen.ts, LOCAL_GEN_VERSION 3).
   * Las pone `conRuinas` (historia/ruinas.ts) al empezar la partida o fundar una ciudad; sin ellas, el mapa de siempre.
   */
  ruinas?: RuinaLocal[];
}

/**
 * Una ruina en el mapa local (fase 8b): el sitio de la historia previa (`s`, id en HistoriaPrevia.sitios), su tipo,
 * la causa de su caída, los restos que se ven, dónde está respecto de la colonia (en celdas del mundo, −5..5), su
 * tamaño (1..3, según la gente que tuvo) y si es del propio pueblo.
 */
export interface RuinaLocal {
  s: number;
  t: "aldea" | "fortaleza" | "mina" | "santuario";
  c: "guerra" | "hambre" | "peste" | "crecida" | "derrumbe" | "frio" | "abandono" | "bestia" | "fuego";
  r: ("tiestos" | "escoria" | "pesas" | "muescas" | "huesos" | "muro" | "tumbas" | "hogar" | "garras")[];
  dx: number;
  dy: number;
  n: number;
  p: boolean;
  /** La colonia que cayó (historia/caida.ts): hubo fuego en su último año aunque cayera por otra cosa (ceniza en el suelo). */
  q?: true;
}

/** La montaña templada de las fases 1 a 3. */
export const DEFAULT_SITE: SiteParams = {
  seed: 0,
  biome: Biome.Bosque,
  geology: Geology.Metamorfica,
  temperature: 10,
  rainfall: 55,
  elevation: 50,
  cavernDepths: [],
  surfaceWater: false,
  life: 50,
  danger: 30,
  worldX: -1,
  worldY: -1,
};

/**
 * Humedad de la roca del lugar, 0..3 (el aspecto 💧 de la tarjeta; decisión "El lugar aprieta" en docs/decisiones.md):
 * decide cuánto rinden los huertos de abajo que no tienen agua cerca (`DRY_FARM_PCT`). Un río o lago en la superficie
 * empapa la roca (3); la lluvia la humedece (2 desde 45); la caliza guarda el agua aunque llueva poco.
 */
export function waterLevel(site: SiteParams): number {
  if (site.surfaceWater) return 3;
  if (site.rainfall >= 45 || (site.geology === Geology.Caliza && site.rainfall >= 25)) return 2;
  if (site.rainfall >= 25) return 1;
  return 0;
}

/**
 * Fase 6b-3 (regla 9 de "Agua, viento y energía"): viento del lugar, 0..3 (calma, brisa, ventoso, vendaval). Sube
 * con la altura y en las tierras abiertas (pradera, desierto, tundra, montaña); baja bajo el árbol (bosque, selva,
 * pantano). Es el mismo número que muestra la tarjeta de elegir lugar (🌬) y el que usa el tiro de las chimeneas
 * (`systems/aire.ts`), que lo mueve uno arriba o abajo cada día.
 */
export function windLevel(site: SiteParams): number {
  let w = site.elevation >= 70 ? 2 : site.elevation >= 35 ? 1 : 0;
  const b = site.biome;
  if (b === Biome.Pradera || b === Biome.Desierto || b === Biome.Tundra || b === Biome.Montaña) w++;
  else if (b === Biome.Selva || b === Biome.Pantano || b === Biome.Bosque) w--;
  return Math.max(0, Math.min(3, w));
}

/** % que rinde un huerto bajo tierra SIN agua a FARM_WATER_RADIUS casillas, según `waterLevel` (0..3). */
export const DRY_FARM_PCT: readonly number[] = [25, 50, 100, 100];
