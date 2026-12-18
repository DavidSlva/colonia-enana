/**
 * Fauna de la Era de la Piedra Viva: especies propias (datos) y animales en estructura de arreglos (SoA).
 *
 * Pocas decenas de animales (FAUNA_CAP ranuras fijas, sin crecer): cada uno es un índice. La lógica
 * (moverse, huir, acechar, atacar, migrar, criar) está en stoneage.ts; aquí solo los datos.
 * Decisión del 2026-12-18 en docs/decisiones.md ("Fauna y caza, fuego y piedra tallada").
 */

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
];
export const NUM_SPECIES = SPECIES.length;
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
  /** Trabajo de caza (id del tablero) o -1. No se guarda: se recrea. */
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
