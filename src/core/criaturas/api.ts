/**
 * CONTRATO de la fase 8e ("Criaturas fantásticas", docs/diseno.md; decisiones "Criaturas fantásticas: el diseño
 * (fase 8e)" y "Fase 8e, tramo C0: el contrato de las criaturas" en docs/decisiones.md). Tramo C0: solo tipos,
 * constantes, nombres reservados y consultas puras. No hay estado ni sistema: nada de esto corre en una partida, así
 * que no cambia el `stateHash` de ninguna semilla ni el archivo guardado (lo prueba `api.test.ts`).
 *
 * Quién llena qué (tramos de "Tramos paralelos y sus contratos"):
 *  - C1 fauna fantástica (`criaturas/fauna.ts`, `criaturas/senales.ts`): enciende las 14 especies de `SPECIES`
 *    (índices 8 a 21) en `faunaPlan`, sus conductas y la escalera de la fauna. Bloque CRIATURAS_BLOB, flujo FLUJO_CRIATURAS.
 *  - C2 domar y criar (`criaturas/crianza.ts`): `Criado`, `LuchadoresHook`. Bloque CRIANZA_BLOB, flujo FLUJO_CRIANZA.
 *  - C3 las Grandes en la historia (`criaturas/grandes-gen.ts`, `historia/gen.ts` v2): `GrandeDef[]` y
 *    `HistoriaPrevia.bestias` (`BestiaPrevia`). Flujo FLUJO_HISTORIA_BESTIAS; sin bloque propio (va en "historia").
 *  - C4 las Grandes en la partida (`criaturas/grandes.ts`): `GrandeEstado`, la escalera, `AmenazaHook`, `CriaturasApi`.
 *    Bloque GRANDES_BLOB, flujo FLUJO_GRANDES.
 *  - C5 materiales, saber y oficios: `MaterialCriatura` en `MATERIALES` de content/formas.ts.
 *  - C6 vista: `CriaturasVista` (`Snapshot.criaturas`), con las fixtures de src/client/criaturas-fixtures.ts.
 *  - Magia y dioses (MD0..): `MagiaCriaturasHook` (nulo por defecto: MAGIA_CRIATURAS_NULA).
 *  - Fase 9: `AmenazaHook` y `LuchadoresHook` de su contrato (src/core/guerra/api.ts), reexportados abajo.
 *
 * Se guarda por índice todo lo que va en un arreglo `as const` (CUERPOS, PIELES…): agregar al final, nunca reordenar.
 * Si hace falta algo más, campo opcional al final y una línea en docs/decisiones.md.
 */
import type { Esfera } from "../../content/types";
import type { Dificultad } from "../../content/dificultad";
import { TICKS_PER_DAY } from "../calendar";
import type { AmenazaHook, LuchadoresHook } from "../guerra/api";

// ─── Nombres reservados (bloques, flujos, prefijos de crónica) ───────────────────────────────────────────────────

/** Bloques de guardado (cada tramo pone su FORMAT 1 al crearlo). Topes: 2 KB, 1 KB y 4 KB. */
export const CRIATURAS_BLOB = "criaturas";
export const CRIANZA_BLOB = "crianza";
export const GRANDES_BLOB = "grandes";
/** Flujos de azar (`sim.stream(nombre)`). Ninguno se pide en C0: pedir un flujo ya cambia la huella. */
export const FLUJO_CRIATURAS = "criaturas";
export const FLUJO_CRIANZA = "crianza";
export const FLUJO_GRANDES = "grandes";
/** De la historia previa: sale de la semilla del mundo, nunca de la partida (como "historia:*"). */
export const FLUJO_HISTORIA_BESTIAS = "historia:bestias";
/** Prefijos de `s` en los hechos `HechoTipo.Otro` de la crónica (ConsultaHechos.prefijo). */
export const PREFIJO_CRIATURA = "criatura:"; // fauna y crianza: "criatura:<especie>:<qué>"
export const PREFIJO_BESTIA = "bestia:"; // Grandes: "bestia:<escalón o acto>" ("bestia:ronda", "bestia:caceria"…)
/** Topes de las listas fijas del bloque "criaturas" (diseño, "Lo que cuesta"). */
export const NIDOS_MAX = 16;
export const VELOS_MAX = 32;
export const RASTROS_MAX = 64;
/** Grandes en el mundo (pasada por estación) y en el mapa local a la vez. */
export const GRANDES_MUNDO_MAX = 12;
export const GRANDES_LOCAL_MAX = 1;
/** Tamborileros fuera del nido a la vez (no cambia FAUNA_CAP). */
export const TAMBORILEROS_FUERA_MAX = 4;

// ─── Lo que las mueve: atrae, aleja, vínculo, capa ───────────────────────────────────────────────────────────────

/** Lo que la colonia hace y se ve, y atrae a una criatura (regla 1). Se guarda por índice. */
export const ESTIMULOS = [
  "ruido_cantera", // pico y cantera en su estrato
  "humo",
  "olor_despensa",
  "ganado",
  "luz_oscuro",
  "agua_desviada",
  "metal_fundido",
  "sangre", // caza en su territorio
  "pasto_alto",
  "sal",
  "carne_curada", // ahumadero o secadero de superficie
  "agua_honda",
  "agua_mismo_punto",
  "brillante_suelto",
  "verde_tierno", // huertos de superficie
  "moho",
  "polillas",
  "calor",
  "veta_abierta",
  "ruido", // cualquier golpe fuerte en lo hondo
  "combustible",
  "quietud",
  "profanar_santuario", // solo una sierva (magia)
] as const;
export type Estimulo = (typeof ESTIMULOS)[number];

/** Lo que la aleja (regla 1). Se guarda por índice. */
export const ALEJAS = [
  "fuego",
  "fuego_grande",
  "humo",
  "humo_amargo",
  "ruido",
  "ruido_cantera",
  "silencio",
  "agua_corre",
  "sal",
  "muda", // su propia muda guardada
  "caza",
  "sequedad",
  "roca_dura",
  "agua", // cuba o acequia
  "muro_sordo",
  "vaciar_charca",
] as const;
export type Aleja = (typeof ALEJAS)[number];

/** El vínculo que admite (regla 1). */
export const VINCULOS = ["cazar", "criar", "domar", "evitar", "apaciguar", "ahuyentar", "seguir", "trato", "convivir"] as const;
export type Vinculo = (typeof VINCULOS)[number];

/** Dónde vive por profundidad: superficie o las capas de cavernas (z 1–3, 4–6, 7+; por tercios con el marco de 64). */
export type Capa = "superficie" | "alta" | "media" | "honda";

/** Conducta propia (la corre C1 cada 10 ticks, solo por los animales con conducta). */
export const CONDUCTAS = [
  "ninguna",
  "paso", // manada que cruza por su ruta (bramador)
  "derriba", // piedras sueltas en celo (riscón)
  "bajo_nieve",
  "corro", // dice dónde hay agua (zahorillo)
  "embosca",
  "roba",
  "pasta_huertos",
  "luz", // luz viva (brasilla)
  "velos",
  "nido", // colonia que cava (tamborileros)
  "come_veta",
  "caza_ruido",
  "busca_calor",
  "de_paso", // llega, pasta lejos y se va (albadón)
] as const;
export type Conducta = (typeof CONDUCTAS)[number];

/** Rastros en el mapa (V2). Se guardan por índice en el bloque "criaturas". */
export const RASTROS = [
  "huellas",
  "muda",
  "presa", // animal a medio comer
  "raspadura",
  "tunel_nieve",
  "burbujas",
  "piedra_caliente",
  "polvo",
  "eco", // marca de sonido
  "tamborileo",
  "pasto_aplastado", // la ruta del paso
  "piedras_sueltas",
  "velo",
  "arboles_tumbados",
] as const;
export type RastroK = (typeof RASTROS)[number];

/**
 * Una señal de la escalera de la fauna (regla 2): lo que se ve (rastro, pensamiento o carta) y cuántos días antes del
 * primer daño como mínimo. `dias` no baja en ninguna dificultad (ver `diasMinimos`).
 */
export interface Senal {
  k: RastroK | "pensamiento" | "carta" | "rumor" | "tarjeta";
  dias: number;
  /** Id del texto (C1 lo pone en src/content/criaturas.ts). */
  texto: string;
}

/** Lo que deja: id de MaterialCriatura (o "carne", "cuero", "hueso" de siempre) y cuánto. */
export interface Deja {
  mat: string;
  n: number;
}

/** Lo que una especie es como criatura (tabla paralela a SPECIES: `CRIATURA[sp]` de src/content/criaturas.ts). */
export interface CriaturaDef {
  /** Índice en SPECIES (8..21; el garrón, 2, por su cría). */
  sp: number;
  capa: Capa;
  /** Biomas donde vive (ids de `Biome`); vacío = todos los abiertos (albadón) o lo dice la capa. */
  biomas: number[];
  /** Geologías donde vive o abunda (ids de `Geology`); vacío = cualquiera. */
  geologias: number[];
  /** Pide agua quieta (charca o cuenca de agua.ts). */
  agua: boolean;
  /** Era desde la que aparece (0 = Piedra Viva). */
  era: number;
  conducta: Conducta;
  atrae: Estimulo[];
  aleja: Aleja[];
  vinculos: Vinculo[];
  /** Escalera de señales antes del primer daño (vacía si no hace daño a personas). */
  senales: Senal[];
  deja: Deja[];
  /** Puede herir a una persona (sube la escalera). */
  hiere: boolean;
  /** Saberes que abren o mejoran el vínculo (ids de content/saber.ts; los agregan C2 y C5). */
  saberes: string[];
}

// ─── Las Grandes ─────────────────────────────────────────────────────────────────────────────────────────────────

/** La escalera de cinco escalones de una Grande (regla 2). */
export const ESCALONES = ["sabe", "desperto", "rastro", "ronda", "llegada"] as const;
export type Escalon = (typeof ESCALONES)[number];
/**
 * Días mínimos en cada escalón antes de poder pasar al siguiente (tabla "Contacto con la colonia"): despertó 10,
 * rastro 5, ronda 2. Desde "despertó" hasta la llegada hay al menos 17 días.
 */
export const ESCALON_MIN_DIAS: Readonly<Record<Escalon, number>> = { sabe: 0, desperto: 10, rastro: 5, ronda: 2, llegada: 0 };
/** Fauna fiera: al menos un día entre la primera señal y el primer ataque. */
export const FAUNA_AVISO_MIN_DIAS = 1;
/**
 * Piso de `Dificultad.escaleraPct`: los mínimos de los escalones que avisan no bajan en ninguna dificultad (diseño de
 * criaturas). Un juego desquiciado (2026-12-24) no baja los días: quita escalones con carta (`escalonesDe`).
 */
export const ESCALERA_PCT_MIN = 100;

/** Días mínimos de un escalón con la dificultad (× escaleraPct, nunca por debajo del piso). */
export function diasMinimos(e: Escalon, dif: Pick<Dificultad, "escaleraPct">): number {
  const pct = Math.max(ESCALERA_PCT_MIN, dif.escaleraPct);
  return Math.ceil((ESCALON_MIN_DIAS[e] * pct) / 100);
}

/** Ticks mínimos de un escalón (lo que C4 compara y la prueba 3 mide). */
export function ticksMinimos(e: Escalon, dif: Pick<Dificultad, "escaleraPct">): number {
  return diasMinimos(e, dif) * TICKS_PER_DAY;
}

/**
 * Los escalones que AVISAN con carta en la dificultad, en orden (un juego desquiciado, 2026-12-24: clásico sabe,
 * rastro y llegada; Desquiciado sabe y llegada; calmo los cinco). Los demás pasan igual en `grandes.ts`, sin carta y sin
 * sus días mínimos: su señal es el mundo (el rastro en el mapa, lo que se lleva de noche). "sabe" y "llegada" no se
 * quitan nunca (la carta de la llegada pausa); sin lista, los cinco.
 */
export function escalonesDe(dif: Pick<Dificultad, "escalera">): readonly Escalon[] {
  const l = dif.escalera;
  if (!l) return ESCALONES;
  return ESCALONES.filter((e) => e === "sabe" || e === "llegada" || l.includes(e));
}

export const CUERPOS = ["serpentina", "mole", "alada", "coraza", "gusano", "seis_patas", "raigambre", "cresta"] as const;
export type Cuerpo = (typeof CUERPOS)[number];
/** Piel o rasgo: cada uno cambia una decisión, no un número escondido. */
export const PIELES = [
  "pizarra",
  "muchos_ojos",
  "dormidora",
  "anfibia",
  "con_crias",
  "luz_propia",
  "cavadora",
  "trepadora",
  "olfato_sangre",
  "vieja",
] as const;
export type Piel = (typeof PIELES)[number];
/** Armas naturales: cada daño ya existe y se cura; ninguna contagia (regla 3). */
export const ARMAS = ["hiel", "polvo", "espinas", "cola", "abrazo", "chillido", "pisoton", "mordida"] as const;
export type Arma = (typeof ARMAS)[number];
export const GUARIDAS = ["risco", "charca", "caverna", "ruina", "bosque_viejo", "grieta"] as const;
export type Guarida = (typeof GUARIDAS)[number];
/** Apetito: siempre algo que la colonia hace y puede dejar de hacer. */
export const APETITOS = [
  "ruido_cantera",
  "humo",
  "olor_despensa",
  "ganado",
  "metal_fundido",
  "agua_desviada",
  "luz_oscuro",
  "sangre",
  "profanar_santuario", // solo de una sierva
] as const satisfies readonly Estimulo[];
export type Apetito = (typeof APETITOS)[number];
export const ALEJAS_GRANDE = ["fuego_grande", "humo_amargo", "silencio", "agua_corre", "sal", "muda"] as const satisfies readonly Aleja[];
export type AlejaGrande = (typeof ALEJAS_GRANDE)[number];
export const TAMANOS = ["grande", "enorme", "colosal"] as const;
export type Tamano = (typeof TAMANOS)[number];
/** Casillas de lado de cada tamaño (2 × 2, 3 × 3, 4 × 4). */
export const TAMANO_LADO: Readonly<Record<Tamano, number>> = { grande: 2, enorme: 3, colosal: 4 };
/** Por defecto "natural"; "obra" y "sierva" los decide la magia (ganchos con la magia y los dioses). */
export type OrigenGrande = "natural" | "obra" | "sierva";
/** Cuánto se sabe de una criatura (V3). */
export type Conocimiento = "nada" | "oida" | "vista" | "estudiada";
/** Grandes por mundo (más con salvajismo e historia larga); como mucho dos a 5 celdas o menos de un lugar fundable. */
export const GRANDES_POR_MUNDO: readonly [number, number] = [4, 10];
export const GRANDES_CERCA_MAX = 2;
export const GRANDES_CERCA_CELDAS = 5;

/** Un nombre de la Grande en la lengua de un pueblo (cada pueblo puede llamarla distinto). */
export interface NombreGrande {
  /** Pueblo de la historia (id en HistoriaPrevia.pueblos; −1 si se armó sin historia). */
  pueblo: number;
  nombre: string;
  glosa: string;
}

/** Una herida vieja que la leyenda cuenta ("le falta el ojo izquierdo": entrar por la izquierda). */
export interface HeridaVieja {
  texto: string;
  lado: "izquierda" | "derecha" | null;
  /** Figura que la hirió (id en HistoriaPrevia.figuras; −1 si no se sabe). */
  por: number;
  anio: number;
}

/** Una Grande tal como sale de la semilla y la historia (C3, pura). */
export interface GrandeDef {
  /** Índice en la lista de Grandes del mundo. */
  id: number;
  cuerpo: Cuerpo;
  piel: Piel;
  arma: Arma;
  guarida: Guarida;
  /** Uno o dos. */
  apetito: Apetito[];
  aleja: AlejaGrande;
  tamano: Tamano;
  /** El primero es el del pueblo que la sufrió primero. */
  nombres: NombreGrande[];
  /** En castellano, del cuerpo, el arma y la leyenda ("la que bebe el río"). */
  epiteto: string;
  /** Ids de sucesos de la historia previa (HistoriaPrevia.sucesos) que forman su leyenda. */
  leyenda: number[];
  /** Celda del mundo de su guarida y el sitio de la historia si es una ruina tomada (−1 si no). */
  x: number;
  y: number;
  sitio: number;
  /** Año en que llegó (negativo: antes de la fundación). */
  nace: number;
  herida?: HeridaVieja;
  origen: OrigenGrande;
  /** Dios del catálogo de la magia (id de espíritu), si es obra o sierva. */
  dios?: number;
  /** Don del catálogo `DONES` de la magia: ocupa el lugar del arma o se suma a ella. */
  don?: string;
}

/** Estado de vida en el mundo (una pasada por estación, a baja resolución). */
export type VidaGrande = "dormida" | "ronda" | "hambrienta" | "herida" | "vieja" | "muerta";

/** Una ofrenda dada a una Grande (la magia decide si llega a alguien: `MagiaCriaturasHook.ofrenda`). */
export interface Ofrenda {
  t: number;
  que: "ganado" | "carne" | "pieza";
  /** Especie del ganado, id de la pieza o raciones de carne. */
  id: number;
  n: number;
  /** Persona que la llevó (−1 si nadie con nombre). */
  quien: number;
}

/** Lo que cambia de una Grande en la partida (bloque "grandes", C4). */
export interface GrandeEstado {
  id: number;
  vida: VidaGrande;
  /** Tick hasta el que sigue así (dormida, herida); −1 sin plazo. */
  hasta: number;
  escalon: Escalon;
  /** Tick en que entró al escalón (para los mínimos). */
  desde: number;
  /** Celda del mundo donde está ahora y radio de su territorio en celdas. */
  x: number;
  y: number;
  radio: number;
  /** Estación saciada por una ofrenda: no sube la escalera hasta este tick. */
  saciada: number;
  ofrendas: number;
  /** Veces que entró al mapa de la colonia (la primera golpea cosas, no personas). */
  visitas: number;
  /** Crías en su nido (con_crias). */
  crias: number;
  /** Lo que la colonia sabe de ella, y si lo que sabe salió de un rumor ("dicen que"). */
  sabe: Conocimiento;
  dicen: boolean;
  /** Se guarda su muda (la aleja si su aleja es "muda"). */
  muda: boolean;
  /** Tick de su muerte (−1 viva) y quién dio el golpe (persona; −1 de vieja o fuera). */
  muere: number;
  mato: number;
}

/** La Grande tal como va en la historia previa (`HistoriaPrevia.bestias`, historia v2; C3). */
export interface BestiaPrevia {
  id: number;
  cuerpo: Cuerpo;
  piel: Piel;
  arma: Arma;
  guarida: Guarida;
  apetito: Apetito[];
  aleja: AlejaGrande;
  tamano: Tamano;
  nombres: NombreGrande[];
  epiteto: string;
  x: number;
  y: number;
  /** Sitio de la historia que hizo caer y donde vive (−1 si no). */
  sitio: number;
  /** Año en que llegó y en que murió (null si sigue viva al fundar). */
  nace: number;
  muere: number | null;
  /** Años dormida al empezar la partida (0 despierta). */
  duerme: number;
  herida?: HeridaVieja;
  origen?: OrigenGrande;
  /** Clan del mundo cuyo espíritu es su dios (`W.clans[dios].spirit`; C3: en la historia todavía no hay dioses de la colonia). */
  dios?: number;
  don?: string;
  /** C3: el nombre de su dios (el espíritu del clan), para leer la leyenda sin el mundo. */
  diosNombre?: string;
}

// ─── Lo criado (C2) y los materiales (C5) ────────────────────────────────────────────────────────────────────────

export type UsoCriado = "carga" | "leche" | "lana" | "luz" | "seda" | "guardian" | "arado" | "calor" | "pelea" | "ninguno";

/** Un animal criado (por ranura de `Fauna`): dueño, nombre y uso. */
export interface Criado {
  ranura: number;
  sp: number;
  /** Persona que lo cría (−1 si es de todos). */
  dueno: number;
  /** Nombre que le puso la colonia ("" si aún no tiene). */
  nombre: string;
  uso: UsoCriado;
  /** Arisco: se olvidó "Amansar" (no trabaja, no se va: carta para soltarlo). */
  arisco: boolean;
  /** Cría de Grande (id de la Grande madre; −1 si no). */
  madre: number;
  desde: number;
}

/** Afinidad mágica de un material (la lee la magia: Mezcla, marcas de guarda). `n`: cuántas mezclas o marcas da. */
export interface Esencia {
  de: Esfera;
  n: number;
}

/** Un material de criatura (tabla "Materiales de criatura"; C5 lo suma al final de MATERIALES). */
export interface MaterialCriatura {
  id: string;
  nombre: string;
  /** Especie de la que sale (índice de SPECIES) o −1 si es de una Grande. */
  sp: number;
  /** El uso que no tiene otro, en palabras (la causa en la tarjeta de la pieza). */
  uso: string;
  era: number;
  /** Siempre pieza con nombre (albadón, restos de una Grande). */
  conNombre: boolean;
  esencia?: Esencia;
}

// ─── Gancho con la magia y los dioses ────────────────────────────────────────────────────────────────────────────

/**
 * Lo que dice la carta de un don: una entrada del catálogo `DONES` de src/content/magia.ts (id, nombre, golpe, aviso,
 * remedio; cumple la escalera y el remedio) más si ocupa el lugar del arma. `GrandeDef.don` es su `id`.
 */
export interface DonVista {
  id: string;
  nombre: string;
  /** Su golpe en una frase, para la descripción y la carta (`DONES[esfera].golpe` de content/magia.ts). */
  golpe: string;
  /** Lo que se ve antes (el escalón de aviso propio del don) y el remedio que se aprende. */
  aviso: string;
  remedio: string;
  /** Ocupa el lugar del arma (si no, se suma a ella). */
  ocupaArma: boolean;
}

/** Quién murió: una Grande o un animal de la fauna. */
export type Muerto = { k: "grande"; id: number } | { k: "animal"; sp: number; ranura: number };

/** Dónde murió (para los muertos inquietos, el Mudado y los lugares de poder de la magia). */
export interface LugarDeMuerte {
  t: number;
  /** Ciudad (−1 si en el mundo, fuera de un mapa local), casilla del mapa local (−1 si no) y celda del mundo. */
  ciudad: number;
  casilla: number;
  x: number;
  y: number;
  /** Persona que dio el golpe (−1 si nadie). */
  por: number;
  causa: string;
}

/**
 * Las costuras de la magia en las criaturas (ganchos con la magia y los dioses). Nulo por defecto
 * (MAGIA_CRIATURAS_NULA): sin magia todo funciona igual con lo natural. Si el contrato de la magia (MD0) nombra
 * distinto, manda el suyo y este se adapta.
 */
export interface MagiaCriaturasHook {
  /** Lo que la carta dice del don de una Grande (null: sin don o la magia no lo conoce). */
  donDe(g: GrandeDef): DonVista | null;
  /** Esencia de un material (por defecto la de la tabla); `grande`: id si son restos de una Grande. */
  esencia(mat: string, grande?: number): Esencia | null;
  /** Avisa a la magia de una muerte (profanación de una sierva, muertos inquietos, el Mudado, lugares de poder). */
  alMorir(m: Muerto, lugar: LugarDeMuerte): void;
  /** Una ofrenda dada a una Grande: si es sierva, la magia decide si sube el favor de su dios. */
  ofrenda(grande: number, o: Ofrenda): void;
}

/** Sin magia: ningún don, la esencia de la tabla, nada al morir ni al ofrendar. */
export function magiaCriaturasNula(materiales: readonly MaterialCriatura[] = []): MagiaCriaturasHook {
  return {
    donDe: () => null,
    esencia: (mat) => materiales.find((m) => m.id === mat)?.esencia ?? null,
    alMorir: () => {},
    ofrenda: () => {},
  };
}
export const MAGIA_CRIATURAS_NULA: MagiaCriaturasHook = magiaCriaturasNula();

// ─── Ganchos con la fase 9 (de su contrato, src/core/guerra/api.ts, sin cambiarles el nombre) ───────────────────
// Las criaturas dan `AmenazaHook` (criaturas/grandes.ts, C4: la Grande en ronda o llegada como bando { k: "bestia" },
// con `Razon` "bestia" y el escalón) y `LuchadoresHook` (criaturas/crianza.ts, C2: `Luchador.criatura` = ranura).
// Los `Modificador` que devuelvan (foso, campana de hueso, brasilla en la boca) llevan siempre su `causa`.
export type { Razon, Objetivo, Luchador, GrupoResumido, AmenazaBestia, AmenazaHook, LuchadoresHook, Modificador } from "../guerra/api";
// ─── Lo que expone el módulo (`criaturasOf(sim)`, C4) ────────────────────────────────────────────────────────────

export interface CriaturasApi {
  amenaza: AmenazaHook;
  luchadores: LuchadoresHook;
  magia: MagiaCriaturasHook;
  /** Especies que cría un clan N2 según su bioma (para las huestes de la 9). */
  bestiasDeClan(clan: number): number[];
  /** Lo que suma a la confianza de un clan matar o apaciguar a la que lo asolaba (cuenta de favores, cimiento 22). */
  renombre(clan: number): { n: number; frase: string } | null;
  /** Lo dado a una Grande (para la magia y la tarjeta). */
  ofrendas(grande: number): readonly Ofrenda[];
  lugarDeMuerte(m: Muerto): LugarDeMuerte | null;
  /** Peligro "bestia" de una celda del mundo (territorio de una Grande despierta): ppm por día y su frase. */
  riesgoCelda(x: number, y: number): { ppm: number; frase: string } | null;
  vista(): CriaturasVista;
}

// ─── Lo que ve la pantalla (`Snapshot.criaturas`) ───────────────────────────────────────────────────────────────

/** Rastros del nivel visible, de a RASTRO_STRIDE: x, y, índice de RASTROS, especie (−1 Grande), días de viejo. */
export const RASTRO_STRIDE = 5;
/** Nidos del nivel visible, de a NIDO_STRIDE: x, y, especie, tamaño (0..2), criado (0/1). */
export const NIDO_STRIDE = 5;
/** Velos del nivel visible, de a VELO_STRIDE: x0, y0, x1, y1, roto (0/1). */
export const VELO_STRIDE = 5;

/** Un vínculo con su botón en la tarjeta (V1). */
export interface VinculoVista {
  v: Vinculo;
  boton: string;
  puede: boolean;
  /** Por qué no se puede todavía ("falta el saber Amansar"). */
  porque?: string;
}

/** Tarjeta de criatura (V1): solo lo que se sabe; null = "¿?". */
export interface CriaturaTarjeta {
  sp: number;
  nombre: string;
  sabe: Conocimiento;
  atrae: (string | null)[];
  aleja: (string | null)[];
  deja: string[];
  vinculos: VinculoVista[];
  /** Riesgo en palabras ("Se defiende si la acorralan"). */
  riesgo: string;
  criado?: { nombre: string; dueno: string; uso: UsoCriado; arisco: boolean };
}

/** Una Grande en la pantalla (tarjeta, Bestiario, mapa del mundo). */
export interface GrandeVista {
  id: number;
  /** Nombre en la lengua de quien cuenta, su traducción y los otros nombres. */
  nombre: string;
  glosa: string;
  epiteto: string;
  otros: { pueblo: string; nombre: string }[];
  cuerpo: Cuerpo;
  tamano: Tamano;
  /** Descripción armada ("Una serpentina enorme de piel de pizarra…"). */
  texto: string;
  escalon: Escalon;
  vida: VidaGrande;
  sabe: Conocimiento;
  /** Lo que se dice sale de un rumor: la carta dice "dicen que". */
  dicen: boolean;
  /** Lo que la trae y la aleja, si se sabe. */
  apetito: string | null;
  aleja: string | null;
  leyenda: { anio: number; texto: string }[];
  /** Guarida en el mapa del mundo si se sabe dónde, y el radio de su territorio si ronda. */
  guarida?: { x: number; y: number };
  radio?: number;
  /** Dios del que es obra o sierva, si se sabe ("Es sierva de Duru"). */
  dios?: string;
  /**
   * C6 (vista 3D, agregado opcional): piel y arma para armarla en 3D (`armarGrande` de src/tres/modelos/criaturas.ts)
   * y su herida vieja con el lado; sin ellos se arma solo con su cuerpo y tamaño. Los llena C4 desde su `GrandeDef`.
   */
  piel?: Piel;
  arma?: Arma;
  herida?: { texto: string; lado: "izquierda" | "derecha" | null };
  /** C6: si está en el mapa local, su esquina (x, y: la casilla de menor x e y de su lado × lado), su nivel y hacia dónde mira (radianes). */
  local?: { x: number; y: number; z: number; yaw: number };
}

/** Una entrada del Bestiario (V3): criatura de la fauna o Grande. */
export interface EntradaBestiario {
  sp: number; // −1 si es una Grande
  grande: number; // −1 si es fauna
  nombre: string;
  sabe: Conocimiento;
  linea: string;
  /** Primer hecho en la crónica (id) o −1. */
  hecho: number;
}

/** Lo que viaja en la foto (`Snapshot.criaturas`), solo cuando cambia. */
export interface CriaturasVista {
  bestiario: EntradaBestiario[];
  grandes: GrandeVista[];
  /** Del nivel visible (ver los STRIDE). */
  rastros: Int16Array;
  nidos: Int16Array;
  velos: Int16Array;
  /** Rumores de bestia en el mapa del mundo (V4), con su fidelidad 0..100. */
  rumores: { grande: number; x: number; y: number; f: number; linea: string }[];
  /** Para la tarjeta de elegir lugar (V5): la Grande cercana y su escalón ("duerme", "despierta"). */
  peligro?: { grande: number; linea: string };
  /** C4: sube cuando algo de lo que se ve cambia (la pantalla rearma solo entonces). */
  version?: number;
  /** 8e (C2): la crianza de los animales del nivel visible que se pueden criar o ya son criados (por ranura). */
  crianza?: CrianzaAnimal[];
  /** 8e (C2, vista en 3D, agregado opcional): corrales, velario, cintas, domas y "Armar velario". */
  crianzaMapa?: CrianzaMapa;
}

/** 8e (C2): el botón de crianza de un animal ("Criar" o "Soltar", con su porqué si no se puede) y, si es criado, lo suyo. */
export interface CrianzaAnimal {
  id: number;
  vinculo: VinculoVista;
  criado?: { nombre: string; dueno: string; uso: UsoCriado; arisco: boolean; porque: string };
}

/** C2 (vista de la crianza en 3D): lo que va en el mapa. Todo es chico (≤ 6 criados, un corral por nivel, un velario). */
export interface CrianzaMapa {
  /** Corrales de todos los niveles, de a 3: x, y, z. */
  corrales: number[];
  /** El velario: x, y, z, madejas que esperan (vacío si no hay). */
  velario: number[];
  /** Los criados: su ranura (`F_ID`), especie, persona del dueño (−1 de todos: cinta ocre), arisco (cinta gris) y días sin comer. */
  criados: { ranura: number; sp: number; persona: number; arisco: boolean; hambre: number }[];
  /** Domas en curso: ranura, especie, días hechos y días que pide (el cornamusgo, tres). */
  domas: { ranura: number; sp: number; dias: number; de: number }[];
  /** "Armar velario" donde está cada velatriz (sin velario) o brasilla criada del nivel visible, con su porqué si no se puede. */
  velarioAqui: { ranura: number; puede: boolean; porque?: string }[];
}

// ─── La orden del jugador ({ type: "criatura" }) ─────────────────────────────────────────────────────────────────

/** Lo que el jugador decide (cada cosa en tres toques o menos). Ninguna se aplica todavía: no hay manejador en C0. */
export type CriaturaAct =
  | "cazar" // un animal (id = ranura) o una especie
  | "criar" // una cría (id = ranura)
  | "soltar" // un criado arisco
  | "dejar"
  | "lindero" // línea x0,y0 → x1,y1 en z, o "no más hondo que z" (pos −1), o "no sacar agua de esa charca" (pos)
  | "quitar_lindero" // id = lindero
  | "ofrenda" // id = Grande, opcion = "ganado" | "carne" | "pieza"
  | "ahuyentar" // id = Grande, opcion = aleja
  | "caceria" // id = Grande (o ranura), quienes, opcion = dónde ("foso" | "boca" | "guarida")
  | "sellar" // nido o galería en pos
  | "quemar" // nido o velos en pos
  | "velario" // galería en pos
  | "cebo" // en pos
  | "toco" // el tocón de las ofrendas de los mañosos en pos
  | "sal" // piedra de sal en pos
  | "restos" // id = Grande muerta, opcion = "reliquia" | "pieza" | "venta" | "nunca"
  | "nido"; // id = Grande, opcion = "destruir" | "dejar" | "criar"

export interface CriaturaCommand {
  type: "criatura";
  act: CriaturaAct;
  id?: number;
  pos?: number;
  x0?: number;
  y0?: number;
  x1?: number;
  y1?: number;
  z?: number;
  quienes?: number[];
  opcion?: string;
}

/** Validación pura de la orden (la usa el worker antes de `sim.apply`): campos enteros y acto conocido. */
export const CRIATURA_ACTS: readonly CriaturaAct[] = [
  "cazar", "criar", "soltar", "dejar", "lindero", "quitar_lindero", "ofrenda", "ahuyentar", "caceria", "sellar",
  "quemar", "velario", "cebo", "toco", "sal", "restos", "nido",
];
export function ordenCriaturaValida(c: { act?: unknown; [k: string]: unknown }): c is Omit<CriaturaCommand, "type"> {
  if (typeof c.act !== "string" || !(CRIATURA_ACTS as readonly string[]).includes(c.act)) return false;
  for (const k of ["id", "pos", "x0", "y0", "x1", "y1", "z"] as const) if (c[k] !== undefined && !Number.isInteger(c[k])) return false;
  if (c.quienes !== undefined && (!Array.isArray(c.quienes) || c.quienes.length > 12 || !c.quienes.every(Number.isInteger))) return false;
  if (c.opcion !== undefined && (typeof c.opcion !== "string" || c.opcion.length > 24)) return false;
  return true;
}
