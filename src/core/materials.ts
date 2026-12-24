/**
 * Materiales del mapa local (fase 4, decisión "Mapa local según el lugar" en docs/decisiones.md).
 *
 * Cada casilla tiene un tipo (Tile: roca, tierra, mineral…) y además un material (`GameMap.mats`, un byte): qué
 * piedra, qué mena, qué tierra o qué cubre el suelo. El tipo decide qué se puede hacer con la casilla; el material
 * ajusta cuánto cuesta (dureza → tiempo de excavar) y qué da (mineral, combustible, gemas). Al excavar, la casilla
 * queda abierta pero conserva el material: el suelo de una sala de granito sigue siendo de granito (para el arte).
 * Salvo las plantas leñosas: un árbol o matorral talado (o tapado) deja la cubierta del bioma (GameMap.setTile).
 *
 * Material 0 (`Mat.None`) es "sin material": se comporta como las fases 1 a 3 (dureza 100 %, mineral 1).
 *
 * Los ids se guardan con la partida: agregar al final, nunca reordenar.
 */

export const enum Mat {
  None = 0,
  // Piedras (Tile.Rock y el suelo excavado en ellas).
  Arenisca = 1,
  Lutita = 2,
  Conglomerado = 3,
  Caliza = 4,
  Dolomia = 5,
  Toba = 6,
  Granito = 7,
  Basalto = 8,
  Obsidiana = 9,
  Diorita = 10,
  Pizarra = 11,
  Marmol = 12,
  Gneis = 13,
  Esquisto = 14,
  Cuarcita = 15,
  // Menas (Tile.Ore).
  Cobre = 16,
  Estano = 17,
  Hierro = 18,
  Plata = 19,
  Hulla = 20,
  Cuarzo = 21,
  Ambar = 22,
  // Tierras (Tile.Soil).
  TierraNegra = 23,
  Arcilla = 24,
  Arena = 25,
  Turba = 26,
  Grava = 27,
  Barro = 28,
  // Cubierta del suelo de la superficie (Tile.Open en z = 0).
  Hierba = 29,
  Nieve = 30,
  Pedregal = 31,
  Hojarasca = 32,
  // Plantas leñosas de la superficie (Tile.Soil en z = 0: se talan como se excava la tierra y dan combustible).
  Arbol = 33,
  Matorral = 34,
  // Comida silvestre (Tile.Fungus).
  SetaCaverna = 35,
  Bayas = 36,
  Liquen = 37,
  CardoDulce = 38,
  TierraHelada = 39, // tierra (Tile.Soil) de la tundra, no comida: quedó aquí porque los ids no se reordenan
  HongoLadera = 40,
  // Fase 8b: lo que queda de los de antes (ruinas en el mapa local, worldgen.ts). Muros: Tile.Rock; restos: suelo abierto.
  Mampuesto = 41,
  Tiestos = 42,
  Escoria = 43,
  Pesas = 44,
  Muescas = 45,
  Huesos = 46,
  Tumba = 47,
  Ceniza = 48,
  // Fase 8e (C3): lo que deja una Grande en el lugar que hizo caer (solo en ruinas de historias v2).
  Garras = 49,
  // Fase 10, tramo 10·0 (contrato en src/core/edades/api.ts): menas y rocas de las eras 3 a 6. Ningún generador las
  // pone todavía: la veta gris y la piedra imán las pone 10a/10g; la roca de brasa, 10f sobre el Mar de Brasa.
  CobreGris = 50,
  RocaBrasa = 51,
  PiedraIman = 52,
}

export type MatKind = "ninguno" | "roca" | "mineral" | "gema" | "carbon" | "tierra" | "cubierta" | "planta" | "comida" | "resto";

export interface MaterialDef {
  /** Nombre para el jugador (minúsculas salvo nombre propio; se usa en frases). */
  name: string;
  kind: MatKind;
  /** Dureza en % del tiempo base de excavar de su tipo de casilla (100 = como siempre). */
  hardness: number;
  /** Mineral que da al excavarla (solo menas). */
  ore: number;
  /** Combustible extra que da al excavarla (además del de la tierra y los hongos). */
  fuel: number;
  /** Frase corta para la ficha de la casilla. */
  desc: string;
}

const D = (name: string, kind: MatKind, hardness: number, desc: string, ore = 0, fuel = 0): MaterialDef => ({ name, kind, hardness, ore, fuel, desc });

/** Por id de Mat. */
export const MATERIAL_DEFS: readonly MaterialDef[] = [
  D("", "ninguno", 100, "", 1),
  D("arenisca", "roca", 70, "Piedra de granos de arena apretados. Se pica rápido."),
  D("lutita", "roca", 75, "Barro antiguo hecho piedra, en lajas finas."),
  D("conglomerado", "roca", 90, "Cantos rodados pegados por el tiempo."),
  D("caliza", "roca", 75, "Piedra blanda y clara; el agua la come y deja cuevas."),
  D("dolomía", "roca", 95, "Pariente dura de la caliza, de brillo perlado."),
  D("toba", "roca", 60, "Piedra porosa y liviana, llena de huecos."),
  D("granito", "roca", 140, "Piedra moteada y durísima. Cuesta, pero no se cae."),
  D("basalto", "roca", 130, "Piedra negra de los fuegos viejos de la tierra."),
  D("obsidiana", "roca", 115, "Vidrio negro de la montaña. Corta como un cuchillo."),
  D("diorita", "roca", 150, "Piedra sal y pimienta, la más dura de todas."),
  D("pizarra", "roca", 90, "Se abre en láminas lisas y oscuras."),
  D("mármol veteado", "roca", 105, "Piedra clara con vetas, la que los enanos más admiran."),
  D("gneis", "roca", 115, "Piedra a franjas, retorcida por el peso de la montaña."),
  D("esquisto", "roca", 85, "Piedra que brilla en escamas y se desgrana."),
  D("cuarcita", "roca", 135, "Arena vuelta piedra por el calor: dura y blanca."),
  D("cobre", "mineral", 100, "Mena verde de cobre.", 1),
  D("estaño", "mineral", 100, "Mena oscura y pesada de estaño.", 1),
  D("hierro", "mineral", 110, "Mena rojiza de hierro.", 1),
  D("plata", "mineral", 100, "Mena gris que brilla al partirla.", 1),
  D("hulla", "carbon", 70, "Piedra negra que arde. No es mineral, pero da mucho fuego.", 0, 4),
  D("cuarzo ahumado", "gema", 100, "Cristales oscuros en una grieta. Una gema.", 1),
  D("ámbar", "gema", 80, "Resina de árboles viejos hecha piedra. Una gema.", 1),
  D("tierra negra", "tierra", 100, "Tierra oscura y fértil."),
  D("arcilla roja", "tierra", 110, "Tierra pegajosa que se moldea."),
  D("arena", "tierra", 60, "Arena suelta: se cava enseguida."),
  D("turba", "tierra", 90, "Tierra de raíces podridas. Arde.", 0, 1),
  D("grava", "tierra", 130, "Piedritas sueltas y tierra dura."),
  D("barro", "tierra", 80, "Tierra empapada."),
  D("hierba", "cubierta", 100, "Pasto de la ladera."),
  D("nieve", "cubierta", 100, "Nieve apretada sobre la tierra helada."),
  D("pedregal", "cubierta", 100, "Suelo de piedras sueltas."),
  D("hojarasca", "cubierta", 100, "Hojas húmedas que nunca terminan de caer."),
  D("árbol", "planta", 200, "Un árbol. Talarlo da leña para el fuego.", 0, 3),
  D("matorral", "planta", 70, "Arbustos secos: un poco de leña.", 0, 1),
  D("setas de caverna", "comida", 100, "Setas grandes que crecen en la oscuridad húmeda de las cavernas."),
  D("bayas", "comida", 100, "Arbustos con bayas comestibles."),
  D("liquen", "comida", 100, "Liquen comestible que crece sobre la piedra fría."),
  D("cardo dulce", "comida", 100, "Planta espinosa de pulpa dulce: aguanta la sequía."),
  D("tierra helada", "tierra", 160, "Tierra que nunca se deshiela del todo. Cuesta picarla."),
  D("hongos de ladera", "comida", 100, "Hongos silvestres de la ladera."),
  D("mampuesto viejo", "roca", 55, "Piedras puestas a mano por los de antes: un muro caído. Se desarma fácil."),
  D("tiestos", "resto", 100, "Pedazos de vasijas de los de antes: dicen cómo cocían el barro."),
  D("escoria", "resto", 100, "Escoria negra y vidriosa: aquí se fundió algo."),
  D("pesas de telar", "resto", 100, "Pesas de barro con agujero: colgaban los hilos de un telar."),
  D("palos con muescas", "resto", 100, "Palos con muescas en fila: alguien contaba algo."),
  D("huesos", "resto", 100, "Huesos viejos, blanqueados por los años."),
  D("tumba vieja", "resto", 100, "Una losa plana sobre un muerto de los de antes."),
  D("ceniza de un hogar", "resto", 100, "Un hogar frío: piedras ennegrecidas y ceniza apretada."),
  D("marcas de garras", "resto", 100, "Surcos hondos en la piedra y un hueso más largo que un enano: aquí pasó una Grande."),
  D("cobre gris", "mineral", 100, "Veta gris de cobre que huele a ajo al fundirla: el metal sale duro y el humo enferma.", 1),
  D("roca de brasa", "roca", 170, "Roca negra y tibia que cruje: debajo, la piedra corre como agua."),
  D("piedra imán", "mineral", 115, "Mena negra de hierro que atrae a las agujas.", 1),
];

export const NUM_MATERIALS = MATERIAL_DEFS.length;

/** Nombre del material (vacío si no tiene). */
export function materialName(mat: number): string {
  return MATERIAL_DEFS[mat]?.name ?? "";
}

/** Tiempo de excavar ajustado por dureza (entero, al menos 1 si la base no es 0). */
export function hardDigTime(base: number, mat: number): number {
  if (base <= 0 || mat === 0) return base;
  const h = MATERIAL_DEFS[mat]?.hardness ?? 100;
  return Math.max(1, Math.floor((base * h + 50) / 100));
}
