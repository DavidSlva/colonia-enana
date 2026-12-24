/**
 * Fauna de la Era de la Piedra Viva: especies propias (datos) y animales en estructura de arreglos (SoA).
 *
 * Pocas decenas de animales (FAUNA_CAP ranuras fijas, sin crecer): cada uno es un índice. La lógica
 * (moverse, huir, acechar, atacar, migrar, criar) está en stoneage.ts; aquí solo los datos.
 * Decisión del 2026-12-18 en docs/decisiones.md ("Fauna y caza, fuego y piedra tallada"); fauna por lugar en
 * "Mapa local según el lugar" (fase 4).
 */
import { Biome, Geology, waterLevel, type SiteParams } from "../world/site";

/** Estado de un animal. */
export const enum Beast {
  Wander = 0, // deambula
  Flee = 1, // huye de un enano cercano
  Stalk = 2, // fiera que acecha a un enano
  Leave = 3, // se va del mapa (migración de fin de estación)
}

export interface SpeciesDef {
  id: string;
  /** Nombre en singular y plural (minúsculas, para frases). */
  name: string;
  plural: string;
  /** Vive en cavernas (bajo tierra, desde minZ) o en la superficie (z = 0). */
  cave: boolean;
  minZ: number;
  /** Fiera: acecha y ataca a los enanos. */
  dangerous: boolean;
  hp: number;
  /** Lo que da al cazarla (una cría da la mitad, redondeado hacia arriba). */
  meat: number;
  hide: number;
  bone: number;
  /** Máximo de animales de la especie en el mapa. */
  cap: number;
  /** Tamaño de la manada que llega (mín, máx). */
  herd: readonly [number, number];
  /** Estaciones en que está en el mapa (primavera, verano, otoño, invierno). Las de caverna, todas. */
  seasons: readonly [boolean, boolean, boolean, boolean];
  /** Radio de huida (0 = no huye) y de acecho (0 = no acecha). */
  flee: number;
  aggro: number;
  /** Evita la luz de las hogueras (no entra en su radio). */
  shy: boolean;
  /** % de pasadas de movimiento en que deambula un paso. */
  roam: number;
  /** Frase corta para la ficha del animal. */
  desc: string;
}

/**
 * Especies. El orden se guarda (índice en la partida): agregar al final, nunca reordenar.
 * Nombres y criaturas propios del juego.
 */
export const SPECIES: readonly SpeciesDef[] = [
  {
    id: "corzuelo",
    name: "corzuelo",
    plural: "corzuelos",
    cave: false,
    minZ: 0,
    dangerous: false,
    hp: 3,
    meat: 4,
    hide: 1,
    bone: 1,
    cap: 10,
    herd: [3, 5],
    seasons: [true, true, true, false],
    flee: 4,
    aggro: 0,
    shy: false,
    roam: 30,
    desc: "Rumiante de patas finas que pace en manada. Llega en primavera y se va antes de la nieve.",
  },
  {
    id: "hozador",
    name: "hozador",
    plural: "hozadores",
    cave: true,
    minZ: 1,
    dangerous: false,
    hp: 2,
    meat: 2,
    hide: 0,
    bone: 1,
    cap: 6,
    herd: [1, 2],
    seasons: [true, true, true, true],
    flee: 3,
    aggro: 0,
    shy: false,
    roam: 25,
    desc: "Bicho de hocico duro que sale de las grietas de los túneles. Manso y sabroso.",
  },
  {
    id: "garron",
    name: "garrón",
    plural: "garrones",
    cave: false,
    minZ: 0,
    dangerous: true,
    hp: 6,
    meat: 3,
    hide: 2,
    bone: 2,
    cap: 3,
    herd: [1, 2],
    seasons: [false, false, false, true],
    flee: 0,
    aggro: 6,
    shy: true,
    roam: 35,
    desc: "Fiera de pelaje gris que baja con el hambre del invierno. Le teme al fuego.",
  },
  {
    id: "tragaluz",
    name: "tragaluz",
    plural: "tragaluces",
    cave: true,
    minZ: 3,
    dangerous: true,
    hp: 4,
    meat: 1,
    hide: 0,
    bone: 2,
    cap: 3,
    herd: [1, 1],
    seasons: [true, true, true, true],
    flee: 0,
    aggro: 5,
    shy: true,
    roam: 20,
    desc: "Reptador pálido de lo hondo. Caza en la oscuridad y huye de la luz.",
  },
  // --- Fase 4: fauna según el lugar (ver faunaPlan). ---
  {
    id: "lanudo",
    name: "lanudo",
    plural: "lanudos",
    cave: false,
    minZ: 0,
    dangerous: false,
    hp: 5,
    meat: 6,
    hide: 2,
    bone: 2,
    cap: 6,
    herd: [2, 4],
    seasons: [true, true, true, true],
    flee: 3,
    aggro: 0,
    shy: false,
    roam: 20,
    desc: "Rumiante pesado de lana espesa. No se va con el frío: escarba la nieve para comer liquen.",
  },
  {
    id: "saltarena",
    name: "saltarena",
    plural: "saltarenas",
    cave: false,
    minZ: 0,
    dangerous: false,
    hp: 2,
    meat: 2,
    hide: 1,
    bone: 0,
    cap: 6,
    herd: [2, 3],
    seasons: [true, true, true, true],
    flee: 5,
    aggro: 0,
    shy: false,
    roam: 40,
    desc: "Bicho flaco de patas largas que salta entre las dunas. Rápido y asustadizo.",
  },
  {
    id: "ojoverde",
    name: "ojoverde",
    plural: "ojoverdes",
    cave: false,
    minZ: 0,
    dangerous: true,
    hp: 5,
    meat: 3,
    hide: 2,
    bone: 1,
    cap: 2,
    herd: [1, 1],
    seasons: [true, true, true, true],
    flee: 0,
    aggro: 5,
    shy: true,
    roam: 25,
    desc: "Fiera manchada que acecha entre la espesura húmeda. Solo se le ven los ojos. Le teme al fuego.",
  },
  {
    id: "trotahongo",
    name: "trotahongo",
    plural: "trotahongos",
    cave: true,
    minZ: 1,
    dangerous: false,
    hp: 3,
    meat: 3,
    hide: 1,
    bone: 1,
    cap: 6,
    herd: [1, 2],
    seasons: [true, true, true, true],
    flee: 3,
    aggro: 0,
    shy: true,
    roam: 25,
    desc: "Bestia ciega de las cavernas que pace setas. Vive en los estratos abiertos de lo hondo.",
  },  // --- Fase 8e, tramo C0 (docs/diseno.md, "Criaturas fantásticas", el bestiario base): índices 8 a 21 en este orden.
  // Solo datos: faunaPlan les da tope 0 hasta que el tramo C1 las encienda. Lo nuevo (atrae, aleja, vínculo, señales,
  // capa) va en la tabla paralela CRIATURA[sp] de src/content/criaturas.ts, para no cambiar SpeciesDef.
  {
    id: "bramador",
    name: "bramador",
    plural: "bramadores",
    cave: false,
    minZ: 0,
    dangerous: false,
    hp: 14,
    meat: 12,
    hide: 3,
    bone: 2,
    cap: 30,
    herd: [12, 30],
    seasons: [true, true, true, false],
    flee: 3,
    aggro: 0,
    shy: false,
    roam: 35,
    desc: "Lomo en joroba y crin oscura como cortina. La manada cruza el mapa una vez al año por su ruta.",
  },
  {
    id: "riscon",
    name: "riscón",
    plural: "riscones",
    cave: false,
    minZ: 0,
    dangerous: false,
    hp: 6,
    meat: 4,
    hide: 2,
    bone: 2,
    cap: 6,
    herd: [2, 4],
    seasons: [true, true, true, true],
    flee: 4,
    aggro: 0,
    shy: false,
    roam: 30,
    desc: "Bajo y ancho, de cuernos en capas como pizarra. Trepa los riscos y lame la sal.",
  },
  {
    id: "escarchon",
    name: "escarchón",
    plural: "escarchones",
    cave: false,
    minZ: 0,
    dangerous: true,
    hp: 7,
    meat: 3,
    hide: 2,
    bone: 1,
    cap: 2,
    herd: [1, 1],
    seasons: [false, false, false, true],
    flee: 0,
    aggro: 5,
    shy: true,
    roam: 30,
    desc: "Caza bajo la nieve: solo se ve un bulto que avanza. Sale junto a lo que huele a carne.",
  },
  {
    id: "zahorillo",
    name: "zahorillo",
    plural: "zahorillos",
    cave: false,
    minZ: 0,
    dangerous: false,
    hp: 1,
    meat: 1,
    hide: 0,
    bone: 0,
    cap: 12,
    herd: [6, 12],
    seasons: [true, true, true, true],
    flee: 6,
    aggro: 0,
    shy: false,
    roam: 45,
    desc: "Pájaro de pico curvo que se posa en corro al alba donde hay agua honda.",
  },
  {
    id: "bocalodo",
    name: "bocalodo",
    plural: "bocalodos",
    cave: false,
    minZ: 0,
    dangerous: true,
    hp: 8,
    meat: 4,
    hide: 2,
    bone: 2,
    cap: 1,
    herd: [1, 1],
    seasons: [true, true, true, true],
    flee: 0,
    aggro: 3,
    shy: false,
    roam: 5,
    desc: "Dos ojos y una fila de escamas a ras de la charca. Embosca a lo que bebe siempre en el mismo sitio.",
  },
  {
    id: "manoso",
    name: "mañoso",
    plural: "mañosos",
    cave: false,
    minZ: 0,
    dangerous: false,
    hp: 2,
    meat: 1,
    hide: 1,
    bone: 0,
    cap: 8,
    herd: [4, 8],
    seasons: [true, true, true, true],
    flee: 5,
    aggro: 0,
    shy: false,
    roam: 40,
    desc: "Trepador de cola en espiral y ojos con anillos. Se lleva lo que brilla y está suelto.",
  },
  {
    id: "cornamusgo",
    name: "cornamusgo",
    plural: "cornamusgos",
    cave: false,
    minZ: 0,
    dangerous: false,
    hp: 24,
    meat: 14,
    hide: 3,
    bone: 4,
    cap: 2,
    herd: [1, 1],
    seasons: [true, true, true, true],
    flee: 0,
    aggro: 0,
    shy: false,
    roam: 6,
    desc: "Lomo cubierto de musgo y helechos, cuernos como raíces. Quieto parece un montículo.",
  },
  {
    id: "brasilla",
    name: "brasilla",
    plural: "brasillas",
    cave: true,
    minZ: 1,
    dangerous: false,
    hp: 1,
    meat: 0,
    hide: 0,
    bone: 0,
    cap: 8,
    herd: [1, 3],
    seasons: [true, true, true, true],
    flee: 3,
    aggro: 0,
    shy: false,
    roam: 30,
    desc: "Lagartija oscura con puntos de luz fría en el lomo. Come polillas y mohos.",
  },
  {
    id: "velatriz",
    name: "velatriz",
    plural: "velatrices",
    cave: true,
    minZ: 1,
    dangerous: false,
    hp: 4,
    meat: 1,
    hide: 0,
    bone: 1,
    cap: 4,
    herd: [1, 2],
    seasons: [true, true, true, true],
    flee: 0,
    aggro: 0,
    shy: false,
    roam: 10,
    desc: "Seis patas finas y altas, color hueso. Tiende velos blancos de pared a pared.",
  },
  {
    id: "tamborilero",
    name: "tamborilero",
    plural: "tamborileros",
    cave: true,
    minZ: 4,
    dangerous: false,
    hp: 5,
    meat: 1,
    hide: 1,
    bone: 1,
    cap: 4,
    herd: [1, 4],
    seasons: [true, true, true, true],
    flee: 0,
    aggro: 0,
    shy: false,
    roam: 20,
    desc: "Escarabajo del tamaño de un perro con un cuerno que golpea la roca. Vive en un nido de cera.",
  },
  {
    id: "rumiapiedra",
    name: "rumiapiedra",
    plural: "rumiapiedras",
    cave: true,
    minZ: 4,
    dangerous: false,
    hp: 10,
    meat: 4,
    hide: 2,
    bone: 2,
    cap: 2,
    herd: [1, 1],
    seasons: [true, true, true, true],
    flee: 2,
    aggro: 0,
    shy: false,
    roam: 10,
    desc: "Bulto lento de piel en lajas, sin ojos. Come la roca blanda de las vetas abiertas.",
  },
  {
    id: "oyelejos",
    name: "oyelejos",
    plural: "oyelejos",
    cave: true,
    minZ: 7,
    dangerous: true,
    hp: 12,
    meat: 5,
    hide: 2,
    bone: 3,
    cap: 1,
    herd: [1, 1],
    seasons: [true, true, true, true],
    flee: 0,
    aggro: 8,
    shy: false,
    roam: 20,
    desc: "Cazador ciego de abanicos de piel como orejas. Va hacia lo que golpea la roca.",
  },
  {
    id: "ascuana",
    name: "ascuana",
    plural: "ascuanas",
    cave: true,
    minZ: 7,
    dangerous: true,
    hp: 6,
    meat: 2,
    hide: 1,
    bone: 1,
    cap: 2,
    herd: [1, 1],
    seasons: [true, true, true, true],
    flee: 0,
    aggro: 3,
    shy: false,
    roam: 15,
    desc: "Salamandra negra con grietas que brillan como brasa. Busca hornos y fraguas.",
  },
  {
    id: "albadon",
    name: "albadón",
    plural: "albadones",
    cave: false,
    minZ: 0,
    dangerous: false,
    hp: 30,
    meat: 20,
    hide: 4,
    bone: 4,
    cap: 1,
    herd: [1, 1],
    seasons: [true, true, true, true],
    flee: 8,
    aggro: 0,
    shy: false,
    roam: 8,
    desc: "Altísimo, blanco hueso, de un solo cuerno en espiral. Pasa lejos y se va; nunca ataca si no lo atacan.",
  },
];
export const NUM_SPECIES = SPECIES.length;

/** Índices de especie (los de SPECIES). */
export const SP_CORZUELO = 0, SP_HOZADOR = 1, SP_GARRON = 2, SP_TRAGALUZ = 3, SP_LANUDO = 4, SP_SALTARENA = 5, SP_OJOVERDE = 6, SP_TROTAHONGO = 7;

/** Qué fauna hay en un lugar: tope por especie (0 = no vive allí), % de llegada por pasada y presa principal. */
export interface FaunaPlan {
  caps: number[];
  arrivePct: number;
  /** Especie de presa que pasta cerca al llegar la expedición (la que la estrategia caza). */
  grazer: number;
  /** Niveles de cavernas abiertas (los animales de caverna salen allí; si no hay, en lo excavado). */
  caverns: number[];
}

/**
 * Plan de fauna del lugar (fase 4). Por bioma, las especies y sus topes de base; la vida del lugar escala a las
 * presas y el peligro a las fieras. Con DEFAULT_SITE da los topes de la fase 3 ([10, 6, 3, 3], sin las nuevas).
 * Los estratos de cavernas traen fauna de lo hondo (trotahongos y más tragaluces).
 */
export function faunaPlan(site: SiteParams, arrivePct: number, depth: number, salvaje = SALVAJE_SIN_MUNDO): FaunaPlan {
  // [corzuelo, hozador, garrón, tragaluz, lanudo, saltarena, ojoverde, trotahongo]
  const BY_BIOME: Record<number, number[]> = {
    [Biome.Bosque]: [10, 6, 3, 3, 0, 0, 0, 0],
    [Biome.Pradera]: [14, 6, 3, 3, 0, 0, 0, 0],
    [Biome.Tundra]: [0, 4, 4, 3, 8, 0, 0, 0],
    [Biome.Desierto]: [0, 4, 0, 3, 0, 6, 0, 0],
    [Biome.Pantano]: [6, 6, 0, 3, 0, 0, 2, 0],
    [Biome.Montaña]: [4, 6, 3, 3, 5, 0, 0, 0],
    [Biome.Selva]: [8, 6, 0, 3, 0, 0, 3, 0],
  };
  const base = (BY_BIOME[site.biome] ?? BY_BIOME[Biome.Bosque]).slice();
  for (let sp = base.length; sp < NUM_SPECIES; sp++) base.push(0);
  criaturasDelLugar(site, depth, base); // 8e (C1): las criaturas fantásticas, por bioma, capa, geología y agua
  const caverns = site.cavernDepths.filter((z) => z >= 1 && z < depth);
  if (caverns.length > 0) {
    base[SP_TROTAHONGO] = 4 + 2 * caverns.length;
    base[SP_TRAGALUZ] += caverns.length;
  }
  const lifeK = (site.life + 50) / 100;
  const dangerK = (site.danger + 30) / 60;
  // 8e (C1): el salvajismo de la celda del mundo (World.savagery, 0..100) escala a las criaturas (no a las de antes).
  const salvajeK = (Math.max(0, Math.min(100, salvaje)) + 50) / 100;
  const caps = base.map((c, sp) => {
    if (c === 0) return 0;
    const def = SPECIES[sp];
    const k = (def.dangerous ? dangerK : def.cave ? 1 : lifeK) * (sp >= NUM_SPECIES_BASE ? salvajeK : 1);
    const cap = Math.max(def.dangerous ? 0 : 1, Math.round(c * k));
    return sp >= NUM_SPECIES_BASE ? Math.min(def.cap, cap) : cap;
  });
  let grazer = SP_CORZUELO;
  for (const sp of [SP_CORZUELO, SP_LANUDO, SP_SALTARENA]) if (caps[sp] > caps[grazer]) grazer = sp;
  return { caps, arrivePct: Math.max(2, Math.round((arrivePct * (site.life + 50)) / 100)), grazer, caverns };
}
/** Ranura libre en `Fauna.species`. */
export const NO_SPECIES = 255;

/** Animales en arreglos tipados de capacidad fija. */
export class Fauna {
  readonly species: Uint8Array;
  readonly pos: Int32Array;
  readonly hp: Uint8Array;
  readonly state: Uint8Array;
  /** Tick desde el que la fiera puede volver a atacar. */
  readonly cd: Int32Array;
  /** Tick de nacimiento (o llegada, para los adultos). */
  readonly born: Int32Array;
  /** 1 = marcado para cazar por el jugador; 2 = marcado por defensa (atacó a alguien). */
  readonly mark: Uint8Array;
  /** Trabajo de caza (id del tablero) o -1. Va en el bloque "vivo" (src/core/vivo.ts). */
  readonly job: Int32Array;
  /** Animales vivos. */
  live = 0;

  constructor(readonly cap: number) {
    this.species = new Uint8Array(cap).fill(NO_SPECIES);
    this.pos = new Int32Array(cap);
    this.hp = new Uint8Array(cap);
    this.state = new Uint8Array(cap);
    this.cd = new Int32Array(cap);
    this.born = new Int32Array(cap);
    this.mark = new Uint8Array(cap);
    this.job = new Int32Array(cap).fill(-1);
  }

  /** Agrega un animal en la primera ranura libre; -1 si no hay. */
  add(species: number, pos: number, born: number, hp = SPECIES[species].hp): number {
    for (let k = 0; k < this.cap; k++) {
      if (this.species[k] !== NO_SPECIES) continue;
      this.species[k] = species;
      this.pos[k] = pos;
      this.hp[k] = hp;
      this.state[k] = Beast.Wander;
      this.cd[k] = 0;
      this.born[k] = born;
      this.mark[k] = 0;
      this.job[k] = -1;
      this.live++;
      return k;
    }
    return -1;
  }

  remove(k: number): void {
    if (this.species[k] === NO_SPECIES) return;
    this.species[k] = NO_SPECIES;
    this.job[k] = -1;
    this.mark[k] = 0;
    this.live--;
  }

  alive(k: number): boolean {
    return k >= 0 && k < this.cap && this.species[k] !== NO_SPECIES;
  }

  /** Animales vivos de una especie. */
  countOf(species: number): number {
    let n = 0;
    for (let k = 0; k < this.cap; k++) if (this.species[k] === species) n++;
    return n;
  }
}

// --- Fase 8e, tramo C0: índices de las criaturas fantásticas (docs/diseno.md, "El bestiario base"). ---
/** Especies de antes de la fase 8e (las que tienen dibujo 2D: el 2D quedó congelado, cimiento 5). */
export const NUM_SPECIES_BASE = 8;
export const SP_BRAMADOR = 8, SP_RISCON = 9, SP_ESCARCHON = 10, SP_ZAHORILLO = 11, SP_BOCALODO = 12, SP_MANOSO = 13, SP_CORNAMUSGO = 14;
export const SP_BRASILLA = 15, SP_VELATRIZ = 16, SP_TAMBORILERO = 17, SP_RUMIAPIEDRA = 18, SP_OYELEJOS = 19, SP_ASCUANA = 20, SP_ALBADON = 21;

// --- Fase 8e, tramo C1: dónde vive cada criatura fantástica (docs/diseno.md, "El bestiario base"). ---

/** Salvajismo que se supone sin mundo (pruebas, partidas viejas): el medio. */
export const SALVAJE_SIN_MUNDO = 50;
/** Capas de cavernas (diseño: alta z 1 a 3, media 4 a 6, honda 7 en adelante). */
export const CAPA_ALTA_Z = 1, CAPA_MEDIA_Z = 4, CAPA_HONDA_Z = 7;
/** Capa de una profundidad (0 superficie, 1 alta, 2 media, 3 honda). */
export function capaDeZ(z: number): number {
  return z <= 0 ? 0 : z < CAPA_MEDIA_Z ? 1 : z < CAPA_HONDA_Z ? 2 : 3;
}

/**
 * Tope base de cada criatura según el lugar (antes de escalar por vida, peligro y salvajismo). Datos de "El bestiario
 * base" (la tabla paralela CRIATURA[sp] de src/content/criaturas.ts dice lo mismo en palabras; fauna.test.ts lo
 * compara). Las de superficie, por bioma y con su condición (frío, seco, agua quieta); las de caverna, por capa y
 * geología, y solo si el mapa llega a su capa.
 */
function criaturasDelLugar(site: SiteParams, depth: number, base: number[]): void {
  const b = site.biome;
  const g = site.geology;
  const agua = waterLevel(site);
  const pon = (sp: number, n: number) => {
    if (n > 0 && SPECIES[sp].minZ < depth) base[sp] = n;
  };
  // Superficie.
  pon(SP_BRAMADOR, b === Biome.Pradera || b === Biome.Bosque || b === Biome.Tundra ? BRAMADOR_VISIBLES : 0);
  pon(SP_RISCON, b === Biome.Montaña ? 5 : b === Biome.Tundra && site.elevation >= 50 ? 3 : 0);
  pon(SP_ESCARCHON, (b === Biome.Tundra || b === Biome.Montaña) && site.temperature <= 5 ? (b === Biome.Tundra ? 2 : 1) : 0);
  pon(SP_ZAHORILLO, (b === Biome.Desierto || b === Biome.Pradera) && site.rainfall <= 40 ? (b === Biome.Desierto ? 12 : 10) : 0);
  pon(SP_BOCALODO, (b === Biome.Pantano || b === Biome.Selva) && agua >= 2 ? 1 : 0);
  pon(SP_MANOSO, b === Biome.Selva ? 8 : b === Biome.Bosque ? 6 : 0);
  pon(SP_CORNAMUSGO, b === Biome.Pantano ? 2 : b === Biome.Bosque ? 1 : 0);
  pon(SP_ALBADON, b === Biome.Selva ? 0 : 1);
  // Capa alta.
  pon(SP_BRASILLA, g === Geology.Caliza ? 6 : 3);
  pon(SP_VELATRIZ, g === Geology.Caliza && agua >= 1 ? 3 : agua >= 2 ? 1 : 0);
  // Capa media.
  pon(SP_TAMBORILERO, g === Geology.Sedimentaria || g === Geology.Caliza ? 4 : 0);
  pon(SP_RUMIAPIEDRA, g === Geology.Ignea || g === Geology.Metamorfica ? 2 : 0);
  // Capa honda.
  pon(SP_OYELEJOS, 1);
  pon(SP_ASCUANA, 2);
}
/** Bramadores a la vista a la vez (la manada de 12 a 30 es un grupo: el resto se cuenta, no ocupa ranuras). */
export const BRAMADOR_VISIBLES = 6;
