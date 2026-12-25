/**
 * CONTRATO de la fase 8 ("Historia previa y mundo exterior"). Lo escribe el tramo 8a (src/core/historia/gen.ts: la
 * simulación de los siglos de antes) y lo leen las demás partes:
 *  - 8b, ruinas y artefactos en el mapa local y el mundo (tiestos que enseñan, deudas viejas, pesas de telar, el
 *    lingote del río, ciudades viejas del propio pueblo que se reclaman con la 7b);
 *  - 8c, el mundo exterior (ejércitos y rumores que llegan con retraso, lo que el director suma de eso y la
 *    dificultad): usa `pueblos`, `rencores` y `clanDePueblo`/`puebloDeClan` para saber quién odia a quién y por qué;
 *  - 8d, figuras históricas y legado (linajes y la partida que empieza entre las ruinas de la anterior).
 * Si hace falta algo más se agrega como campo opcional (nunca renombrar) y se anota en docs/decisiones.md.
 *
 * Años: el año 0 es el de la fundación de la colonia; la historia previa va de `-anios` a `-1` (negativos).
 * "Hace N años" = -año. Celdas: las del mapa del mundo (world/gen.ts). Todo en enteros y determinista: sale solo
 * de la semilla del mundo (flujos "historia:*"), nunca de la partida.
 * Los ids son índices en sus listas. La partida guarda la historia entera (bloque "historia", ver index.ts), así
 * que cambiar el generador (subir HISTORIA_GEN_VERSION) no cambia el pasado de una partida guardada.
 */

/**
 * Versión del generador. Súbela si cambia lo que sale de una semilla y conserva la anterior (`generarHistoria(W, largo, v)`).
 * 1: la de la fase 8a. 2 (fase 8e, C3): las Grandes viven en la historia (`bestias`, sucesos "bestia_*", causa "bestia"
 * y resto "garras"); con v = 1 sale exactamente lo de antes. 3 (MD6, magia y dioses): los dioses de los pueblos
 * (`dioses`), con su propio azar ("historia:dioses") y después de todo lo demás: lo que sale con v = 3 es lo de la
 * v = 2 más `dioses` (la huella no cambia). Una historia v1 o v2 guardada los genera al cargar (`diosesDe`).
 */
export const HISTORIA_GEN_VERSION = 3;
export const HISTORIA_GEN_VERSIONS: readonly number[] = [1, 2, 3];
/** Bloque de guardado. */
export const HISTORIA_BLOB = "historia";

/** Cuánto pasado: corta 200–300 años, media 400–700 (la de siempre), larga 800–1000. */
export type Largo = "corta" | "media" | "larga";

/** Por qué cayó un lugar o un pueblo. */
export type CausaCaida = "guerra" | "hambre" | "peste" | "crecida" | "derrumbe" | "frio" | "abandono" | "bestia" | "fuego"; // "bestia": 8e, solo historia v2; "fuego": la caída de una partida (historia/caida.ts), nunca del generador

/** Qué era un lugar. */
export type TipoSitio = "aldea" | "fortaleza" | "mina" | "santuario";

/** Lo que queda en una ruina y se ve (la 8b lo pone en el mapa local; cada uno es exposición de un saber). */
export type Resto = "tiestos" | "escoria" | "pesas" | "muescas" | "huesos" | "muro" | "tumbas" | "hogar" | "garras"; // "garras": 8e (marcas en la piedra, huesos grandes)

export type SucesoK =
  | "nace" // un pueblo aparece (a)
  | "separa" // a se separa de b (a nace de b): migración
  | "funda" // a funda el lugar s
  | "guerra" // a declara la guerra a b (por la causa de `por`)
  | "batalla" // a vence a b en una batalla; f = héroe
  | "paz" // a y b hacen la paz
  | "cae" // el lugar s de a cae (causa; b si fue tomado)
  | "descubre" // a descubre `saber` (f = quien)
  | "olvida" // a pierde `saber` (al caer su último lugar que lo sabía)
  | "obra" // f de a hace el artefacto art
  | "roba" // a se lleva el artefacto art de b
  | "deuda" // a presta a b; queda en la tablilla art
  | "jefe" // f empieza a mandar en a
  | "extingue" // el pueblo a se acaba (causa)
  // Fase 8e (criaturas, C0; los genera la historia v2 de C3). `g` = la bestia (id en HistoriaPrevia.bestias).
  | "bestia_llega" // la bestia g llega a la celda (x, y)
  | "bestia_mata" // g mata a la figura f (o a gente de a)
  | "bestia_herida" // f de a hiere a g (HeridaVieja)
  | "bestia_duerme" // g se duerme
  | "bestia_muere"; // g muere (de vieja o a manos de f)

/** Un pueblo de la historia. Los que siguen vivos son los clanes del mundo (`clan` ≥ 0). */
export interface PuebloPrevio {
  id: number;
  /** Nombre en su lengua (el de su clan si vive) y su traducción. */
  nombre: string;
  glosa: string;
  /** Cultura de la lengua (idioma/): 0 = la colonia, c.id + 1 = el clan c, 200 + k = pueblos que ya no están. */
  cultura: number;
  /** Clan del mundo que es hoy (−1 si se acabó). */
  clan: number;
  /** El propio pueblo: los antepasados de la colonia. */
  propio: boolean;
  /** Pueblo del que se separó (−1 si es de los primeros). */
  padre: number;
  /** Año en que aparece y en que se acaba (null si sigue). */
  nace: number;
  cae: number | null;
  causa?: CausaCaida;
  /** Más gente que llegó a tener (suma de sus lugares). */
  pico: number;
  /** Primer lugar (su cuna). */
  x: number;
  y: number;
  belicoso: boolean;
  /** Saberes (ids de content/saber.ts) que sabía al final (o al acabarse). */
  saber: string[];
}

/** Un lugar habitado. Si `cae` no es null, hoy es una ruina. */
export interface SitioPrevio {
  id: number;
  nombre: string;
  glosa: string;
  pueblo: number;
  x: number;
  y: number;
  tipo: TipoSitio;
  funda: number;
  cae: number | null;
  causa?: CausaCaida;
  /** Pueblo que lo tomó (−1 si no fue la guerra). */
  por: number;
  /** Gente que llegó a tener. */
  pico: number;
  /** Lo que queda a la vista (solo en ruinas). */
  restos: Resto[];
  /** Artefactos que quedaron aquí (ids). */
  artefactos: number[];
  /** Saber que se perdió con este lugar (ids de saber): sus restos lo enseñan (exposición, 8b). */
  saber: string[];
  /** Ruina del propio pueblo: la 7b puede reclamarla (8b). */
  reclamable: boolean;
  /**
   * (Opcional, la colonia que cayó: historia/caida.ts) Lo que se sabe de su caída: la frase de cómo cayó (reemplaza a la
   * genérica de `caidaFrase`), la crónica del último año en líneas, cuántas tumbas dejó y si murieron o se fueron.
   */
  /** `relato` (2026-12-25): la caída contada como el último hilo de su crónica, si la había. */
  caida?: { frase: string; lineas: string[]; tumbas: number; como: "murieron" | "se_fueron"; fuego?: true; relato?: string };
}

export type PapelFigura = "jefe" | "heroe" | "sabio" | "artesano" | "fundador";

export interface FiguraPrevia {
  id: number;
  nombre: string;
  /** Epíteto en castellano ("la que trajo el barro"), si lo ganó. */
  epiteto?: string;
  pueblo: number;
  papel: PapelFigura;
  nace: number;
  muere: number;
  /** Figura de quien desciende (linaje; −1 si no se sabe). */
  padre: number;
}

/** Dónde está hoy un artefacto. */
export type LugarArtefacto = { k: "sitio"; id: number } | { k: "pueblo"; id: number } | { k: "rio"; x: number; y: number } | { k: "perdido" };

export interface ArtefactoPrevio {
  id: number;
  /** Nombre en la lengua de quien lo hizo y su traducción. */
  nombre: string;
  glosa: string;
  /** Forma (palabra en castellano: "vasija", "hacha pulida", "tablilla", "lingote", "manto"…). */
  forma: string;
  material: string;
  autor: number;
  pueblo: number;
  anio: number;
  donde: LugarArtefacto;
  /** Tablilla de deuda: quién debía a quién (ids de pueblo). */
  deuda?: { de: number; a: number };
  /** (Opcional, legado de una partida) La forma y el material de la elaboración, y si era pulida: la pieza vuelve igual. */
  fm?: number;
  mt?: number;
  pu?: boolean;
}

export interface SucesoPrevio {
  id: number;
  anio: number;
  k: SucesoK;
  /** Pueblo principal y el otro (−1 si no hay). */
  a: number;
  b: number;
  /** Figura, lugar y artefacto (−1 si no hay). */
  f: number;
  s: number;
  art: number;
  saber?: string;
  causa?: CausaCaida;
  /** Por qué hubo guerra: rencor viejo, codicia de la tierra, belicosos. */
  por?: "rencor" | "codicia" | "belicoso";
  /** Celda del mundo donde pasó. */
  x: number;
  y: number;
  /** 1 menor, 2 notable, 3 de los que se cuentan por generaciones. */
  i: 1 | 2 | 3;
  /** Fase 8e: la bestia de los sucesos "bestia_*" (id en HistoriaPrevia.bestias). */
  g?: number;
}

/** Rencor de un pueblo contra otro, con su causa. `peso` 0..100 al empezar la partida (ya gastado por los años). */
export interface RencorPrevio {
  de: number;
  contra: number;
  causa: "guerra" | "robo" | "deuda";
  anio: number;
  peso: number;
  /** El suceso que lo dejó. */
  suceso: number;
}

export interface SaberPerdidoPrevio {
  saber: string;
  pueblo: number;
  anio: number;
  /** Ruina que lo guarda (−1 si se perdió sin lugar). */
  sitio: number;
}

/** La salida del tramo 8a: el pasado de un mundo. */
export interface HistoriaPrevia {
  /** Versión del generador que la hizo. */
  v: number;
  seed: number;
  largo: Largo;
  /** Años simulados (de −anios a −1). */
  anios: number;
  pueblos: PuebloPrevio[];
  sitios: SitioPrevio[];
  figuras: FiguraPrevia[];
  artefactos: ArtefactoPrevio[];
  /** En orden de año. */
  sucesos: SucesoPrevio[];
  rencores: RencorPrevio[];
  perdido: SaberPerdidoPrevio[];
  /** Edades de la historia: tramos de años con lo que más pesó (8c puede tomar el tema de la última para el ánimo del mundo). */
  edades?: { desde: number; hasta: number; tema: "auge" | "guerras" | "peste" | "frio" | "sequia" }[];
  /**
   * Fase 8e (criaturas, C0): las Grandes de la historia (solo historia v2, C3). Sin él (v1), sus Grandes salen aparte,
   * por semilla (flujo "historia:bestias"), sin sitios caídos: solo rumor.
   */
  bestias?: import("../criaturas/api").BestiaPrevia[];
  /**
   * MD6 (magia y dioses): los dioses de los pueblos de la historia, uno por pueblo (el de un clan vivo es el espíritu
   * de su clan). Solo historia v3 (y el legado); sin él, `diosesDe` los genera de la semilla al cargar.
   */
  dioses?: DiosPrevio[];
}

/**
 * MD6: un hecho de la leyenda de un dios (aparte de `sucesos`, para que la huella de la historia no cambie): cuando le
 * alzaron un santuario ("templo"), cuando obró algo en una batalla o en un hallazgo ("milagro") y cuando otro pueblo
 * tomó su santuario ("profanacion": `otro` lo tomó). Importancia 2 (templo, milagro) o 3 (profanación).
 */
export interface HechoDiosPrevio {
  anio: number;
  k: "templo" | "milagro" | "profanacion";
  /** Pueblo que lo hizo (−1 si no hay) y sitio (−1 si no hay); `suceso`: el suceso de la historia que lo acompaña (−1). */
  otro: number;
  sitio: number;
  suceso: number;
  i: 2 | 3;
}

/**
 * MD6: el dios de un pueblo de la historia. `vive`: su pueblo sigue (es el espíritu del clan, con su nombre); si no,
 * es un dios olvidado y sus santuarios en ruinas guardan su altar caído. `memoria`: cómo cayó su pueblo y contra quién
 * guarda rencor (el que tomó su último santuario), para el dios olvidado que se vuelva a encender.
 */
export interface DiosPrevio {
  id: number;
  pueblo: number;
  nombre: string;
  /** Epíteto en castellano ("la Madre de las Vetas"). */
  epiteto: string;
  esfera: import("../../content/types").Esfera;
  /** Cómo lo imaginaban ("un topo ciego grande como una colina"). */
  forma: string;
  /** Sitios de tipo "santuario" de su pueblo (ids). */
  santuarios: number[];
  vive: boolean;
  memoria?: { causa: CausaCaida; contra: number; anio: number };
  hechos: HechoDiosPrevio[];
  /** Del legado: el dios de una partida anterior. */
  legado?: boolean;
}

// --- Consultas que usan las demás partes (puras) ---

/** Pueblo que es hoy el clan c del mundo (o undefined). */
export function puebloDeClan(h: HistoriaPrevia, clan: number): PuebloPrevio | undefined {
  return h.pueblos.find((p) => p.clan === clan);
}

/** Clan del mundo de un pueblo (−1 si se acabó). */
export function clanDePueblo(h: HistoriaPrevia, pueblo: number): number {
  return h.pueblos[pueblo]?.clan ?? -1;
}

/** El propio pueblo (los antepasados de la colonia). */
export function puebloPropio(h: HistoriaPrevia): PuebloPrevio | undefined {
  return h.pueblos.find((p) => p.propio);
}

/** Ruinas (lugares caídos) a `r` celdas o menos (distancia de Chebyshev, la de los días de camino). */
export function ruinasCerca(h: HistoriaPrevia, x: number, y: number, r: number): SitioPrevio[] {
  return h.sitios.filter((s) => s.cae !== null && Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) <= r);
}

/** Rencores entre dos clanes vivos del mundo, como [clan que guarda rencor, clan contra quien, rencor]. */
export function rencoresEntreClanes(h: HistoriaPrevia): { de: number; contra: number; r: RencorPrevio }[] {
  const out: { de: number; contra: number; r: RencorPrevio }[] = [];
  for (const r of h.rencores) {
    const a = h.pueblos[r.de]?.clan ?? -1;
    const b = h.pueblos[r.contra]?.clan ?? -1;
    if (a >= 0 && b >= 0) out.push({ de: a, contra: b, r });
  }
  return out;
}

/** Rencores de clanes vivos contra el propio pueblo (pasan a la colonia como agravio viejo). */
export function rencoresContraPropio(h: HistoriaPrevia): { clan: number; r: RencorPrevio }[] {
  const propio = puebloPropio(h);
  if (!propio) return [];
  return h.rencores.filter((r) => r.contra === propio.id && (h.pueblos[r.de]?.clan ?? -1) >= 0).map((r) => ({ clan: h.pueblos[r.de].clan, r }));
}

// --- Lo que la partida sabe del pasado (bloque "historia", index.ts) ---

/** Vista para la pantalla: el mapa del mundo marca las ruinas sabidas y la página "Lo que pasó antes". */
export interface HistoriaVista {
  anios: number;
  /** Ruinas sabidas: celda, nombre, de quién, cuándo y por qué cayó; `propio` si es del propio pueblo. */
  ruinas: { id: number; x: number; y: number; nombre: string; glosa: string; linea: string; propio: boolean; restos: string; saber: string[]; estudio?: number; dios?: string }[];
  /** Párrafos de la página, por siglos, con lo sabido. */
  siglos: { titulo: string; lineas: string[] }[];
  /** Pueblos que se conocen: nombre, estado ("vive: el clan X" o "cayó hace N años por…"). */
  pueblos: { nombre: string; glosa: string; linea: string; propio: boolean }[];
  rencores: string[];
  perdido: string[];
  figuras: string[];
  /** Cuántas cosas del pasado faltan por saber (sucesos notables y ruinas). */
  faltan: number;
  /** Lo sabido sobre el total, para la barra ("12 de 40"). */
  sabidos: number;
  total: number;
  /** (8b) Lo hallado: artefactos con su origen, en líneas. Estudio de cada ruina en `ruinas[].estudio` (−1: nadie la halló). */
  hallado?: string[];
  /** Fase 8d (V8D-2): por clan del mundo, las figuras que recuerda (solo de los clanes de los que se sabe algo). */
  recuerdan?: Record<number, string[]>;
  /** MD6: los dioses de los pueblos que se conocen, una línea cada uno, y lo que se cuenta de ellos. */
  dioses?: { nombre: string; linea: string; hechos: string[]; tinta: number; vive: boolean }[];
}
