/**
 * Fase 8e, tramo C0: las criaturas fantásticas como datos (docs/diseno.md, "Criaturas fantásticas": "El bestiario
 * base" y "Materiales de criatura"). `CRIATURA[sp]` es la tabla paralela a `SPECIES` (systems/fauna.ts) con lo que
 * SpeciesDef no tiene: dónde vive por capa, qué la atrae, qué la aleja, el vínculo, las señales y lo que deja.
 * Las de antes de la 8e no tienen entrada (null), salvo el garrón, que suma su cría (ficha 15).
 * Nada de esto corre todavía: lo leen C1 (fauna), C2 (crianza) y C5 (materiales). Textos propios.
 * Los ids de los textos de `senales` los escribe C1 en este archivo (al final).
 */
import { Biome, Geology } from "../core/world/site";
import type { CriaturaDef, MaterialCriatura } from "../core/criaturas/api";
import {
  NUM_SPECIES, SP_GARRON, SP_BRAMADOR, SP_RISCON, SP_ESCARCHON, SP_ZAHORILLO, SP_BOCALODO, SP_MANOSO, SP_CORNAMUSGO,
  SP_BRASILLA, SP_VELATRIZ, SP_TAMBORILERO, SP_RUMIAPIEDRA, SP_OYELEJOS, SP_ASCUANA, SP_ALBADON,
} from "../core/systems/fauna";

const ABIERTOS = [Biome.Bosque, Biome.Pradera, Biome.Tundra, Biome.Desierto, Biome.Pantano, Biome.Montaña];

const DEFS: CriaturaDef[] = [
  {
    sp: SP_GARRON, capa: "superficie", biomas: [], geologias: [], agua: false, era: 0, conducta: "ninguna",
    atrae: ["ganado", "carne_curada"], aleja: ["fuego"], vinculos: ["cazar", "criar"],
    senales: [{ k: "huellas", dias: 1, texto: "garron_huellas" }],
    deja: [{ mat: "carne", n: 3 }, { mat: "cuero", n: 2 }], hiere: true, saberes: ["amansar"],
  },
  {
    sp: SP_BRAMADOR, capa: "superficie", biomas: [Biome.Pradera, Biome.Bosque, Biome.Tundra], geologias: [], agua: false, era: 0, conducta: "paso",
    atrae: ["pasto_alto"], aleja: ["fuego"], vinculos: ["cazar", "criar"],
    senales: [{ k: "pensamiento", dias: 3, texto: "bramador_tiembla" }, { k: "polvo", dias: 1, texto: "bramador_polvo" }, { k: "pasto_aplastado", dias: 1, texto: "bramador_ruta" }],
    deja: [{ mat: "carne", n: 12 }, { mat: "cuero_grueso", n: 3 }, { mat: "cuerno_arco", n: 1 }], hiere: true, saberes: ["amansar"],
  },
  {
    sp: SP_RISCON, capa: "superficie", biomas: [Biome.Montaña, Biome.Tundra], geologias: [], agua: false, era: 0, conducta: "derriba",
    atrae: ["sal"], aleja: ["ruido_cantera"], vinculos: ["cazar", "criar"],
    senales: [{ k: "piedras_sueltas", dias: 2, texto: "riscon_piedras" }, { k: "tarjeta", dias: 2, texto: "riscon_celo" }],
    deja: [{ mat: "cuerno_capas", n: 1 }, { mat: "lana", n: 2 }, { mat: "carne", n: 4 }], hiere: false, saberes: ["amansar"],
  },
  {
    sp: SP_ESCARCHON, capa: "superficie", biomas: [Biome.Tundra, Biome.Montaña], geologias: [], agua: false, era: 0, conducta: "bajo_nieve",
    atrae: ["carne_curada"], aleja: ["fuego", "ruido"], vinculos: ["cazar", "evitar"],
    senales: [{ k: "tunel_nieve", dias: 1, texto: "escarchon_tunel" }, { k: "huellas", dias: 1, texto: "escarchon_huellas" }],
    deja: [{ mat: "piel_blanca", n: 2 }, { mat: "grasa", n: 2 }], hiere: true, saberes: [],
  },
  {
    sp: SP_ZAHORILLO, capa: "superficie", biomas: [Biome.Desierto, Biome.Pradera], geologias: [], agua: false, era: 0, conducta: "corro",
    atrae: ["agua_honda"], aleja: ["caza"], vinculos: ["seguir"],
    senales: [], deja: [{ mat: "pluma", n: 1 }], hiere: false, saberes: ["seguir_zahorillo"],
  },
  {
    sp: SP_BOCALODO, capa: "superficie", biomas: [Biome.Pantano, Biome.Selva], geologias: [], agua: true, era: 0, conducta: "embosca",
    atrae: ["agua_mismo_punto"], aleja: ["agua_corre", "vaciar_charca"], vinculos: ["cazar", "ahuyentar", "evitar"],
    senales: [{ k: "burbujas", dias: 1, texto: "bocalodo_burbujas" }, { k: "pensamiento", dias: 1, texto: "bocalodo_no_volvio" }],
    deja: [{ mat: "escama_placa", n: 2 }, { mat: "hiel", n: 1 }], hiere: true, saberes: ["arpon"],
  },
  {
    sp: SP_MANOSO, capa: "superficie", biomas: [Biome.Selva, Biome.Bosque], geologias: [], agua: false, era: 0, conducta: "roba",
    atrae: ["brillante_suelto"], aleja: ["humo"], vinculos: ["trato", "cazar"],
    senales: [], deja: [{ mat: "cuero", n: 1 }], hiere: false, saberes: [],
  },
  {
    sp: SP_CORNAMUSGO, capa: "superficie", biomas: [Biome.Bosque, Biome.Pantano], geologias: [], agua: false, era: 0, conducta: "pasta_huertos",
    atrae: ["verde_tierno"], aleja: ["humo_amargo"], vinculos: ["domar", "cazar", "ahuyentar"],
    senales: [{ k: "tarjeta", dias: 2, texto: "cornamusgo_viene" }],
    deja: [{ mat: "musgo_vivo", n: 2 }, { mat: "cuerno_raiz", n: 1 }, { mat: "carne", n: 14 }], hiere: true, saberes: ["amansar"],
  },
  {
    sp: SP_BRASILLA, capa: "alta", biomas: [], geologias: [Geology.Caliza], agua: false, era: 0, conducta: "luz",
    atrae: ["moho"], aleja: ["fuego"], vinculos: ["criar"],
    senales: [], deja: [], hiere: false, saberes: ["amansar", "hongo_luz"],
  },
  {
    sp: SP_VELATRIZ, capa: "alta", biomas: [], geologias: [Geology.Caliza], agua: true, era: 0, conducta: "velos",
    atrae: ["polillas"], aleja: ["humo", "sequedad"], vinculos: ["criar", "ahuyentar"],
    senales: [{ k: "velo", dias: 1, texto: "velatriz_velo" }],
    deja: [{ mat: "seda_velo", n: 1 }], hiere: true, saberes: ["velario"],
  },
  {
    sp: SP_TAMBORILERO, capa: "media", biomas: [], geologias: [Geology.Sedimentaria, Geology.Caliza], agua: false, era: 1, conducta: "nido",
    atrae: ["calor"], aleja: ["roca_dura", "humo"], vinculos: ["convivir", "ahuyentar", "cazar"],
    senales: [{ k: "tamborileo", dias: 5, texto: "tamborilero_golpe" }, { k: "polvo", dias: 1, texto: "tamborilero_polvillo" }],
    deja: [{ mat: "cera_tambor", n: 2 }, { mat: "quitina", n: 1 }], hiere: true, saberes: ["cera_sello"],
  },
  {
    sp: SP_RUMIAPIEDRA, capa: "media", biomas: [], geologias: [Geology.Ignea, Geology.Metamorfica], agua: false, era: 1, conducta: "come_veta",
    atrae: ["veta_abierta"], aleja: ["ruido_cantera"], vinculos: ["criar", "evitar"],
    senales: [{ k: "raspadura", dias: 1, texto: "rumiapiedra_raspa" }],
    deja: [{ mat: "gastrolito", n: 2 }, { mat: "piel_lajas", n: 1 }, { mat: "carne", n: 4 }], hiere: false, saberes: ["amansar"],
  },
  {
    sp: SP_OYELEJOS, capa: "honda", biomas: [], geologias: [], agua: false, era: 2, conducta: "caza_ruido",
    atrae: ["ruido", "ruido_cantera"], aleja: ["silencio", "muro_sordo"], vinculos: ["evitar", "cazar"],
    senales: [{ k: "eco", dias: 2, texto: "oyelejos_eco" }, { k: "pensamiento", dias: 2, texto: "oyelejos_responde" }],
    deja: [{ mat: "hueso_suena", n: 1 }], hiere: true, saberes: ["trampa_foso", "campana_hueso"],
  },
  {
    sp: SP_ASCUANA, capa: "honda", biomas: [], geologias: [], agua: false, era: 2, conducta: "busca_calor",
    atrae: ["calor", "combustible"], aleja: ["agua"], vinculos: ["cazar", "criar", "ahuyentar"],
    senales: [{ k: "piedra_caliente", dias: 1, texto: "ascuana_rastro" }],
    deja: [{ mat: "escama_no_arde", n: 1 }], hiere: true, saberes: [],
  },
  {
    sp: SP_ALBADON, capa: "superficie", biomas: ABIERTOS, geologias: [], agua: false, era: 0, conducta: "de_paso",
    atrae: ["pasto_alto", "quietud"], aleja: ["humo", "ruido"], vinculos: ["evitar", "cazar", "apaciguar"],
    senales: [{ k: "rumor", dias: 10, texto: "albadon_rumor" }, { k: "carta", dias: 0, texto: "albadon_llega" }],
    deja: [{ mat: "cuerno_espiral", n: 1 }, { mat: "crin_blanca", n: 1 }, { mat: "carne", n: 20 }], hiere: true, saberes: ["trato_bestias"],
  },
];

/** Por índice de especie (SPECIES): null si la especie no es criatura de la 8e. */
export const CRIATURA: readonly (CriaturaDef | null)[] = Array.from({ length: NUM_SPECIES }, (_, sp) => DEFS.find((d) => d.sp === sp) ?? null);

/** Materiales de criatura (tabla "Materiales de criatura"; C5 los suma al final de MATERIALES de content/formas.ts). */
export const MATERIALES_CRIATURA: readonly MaterialCriatura[] = [
  { id: "seda_velo", nombre: "seda de velo", sp: SP_VELATRIZ, uso: "no se pudre: cuerda, red y tela fina", era: 0, conNombre: false },
  { id: "cera_tambor", nombre: "cera de tambor", sp: SP_TAMBORILERO, uso: "sella vasijas: la comida dura el doble; velas sin humo", era: 1, conNombre: false },
  { id: "quitina", nombre: "quitina", sp: SP_TAMBORILERO, uso: "placas duras que protegen", era: 1, conNombre: false },
  { id: "cuerno_capas", nombre: "cuerno en capas", sp: SP_RISCON, uso: "se parte en láminas: hojas de raspar y peines", era: 0, conNombre: false },
  { id: "cuerno_arco", nombre: "cuerno en arco", sp: SP_BRAMADOR, uso: "mangos y arcos", era: 0, conNombre: false },
  { id: "cuerno_raiz", nombre: "cuerno de raíz", sp: SP_CORNAMUSGO, uso: "mangos", era: 0, conNombre: false },
  { id: "piel_blanca", nombre: "piel blanca", sp: SP_ESCARCHON, uso: "el mejor abrigo de invierno", era: 0, conNombre: false },
  { id: "escama_placa", nombre: "escama en placa", sp: SP_BOCALODO, uso: "armadura", era: 1, conNombre: false },
  { id: "hiel", nombre: "hiel de bocalodo", sp: SP_BOCALODO, uso: "acelera el curtido de la tina", era: 1, conNombre: false },
  { id: "gastrolito", nombre: "gastrolito", sp: SP_RUMIAPIEDRA, uso: "cuentas y pesas del telar", era: 1, conNombre: false, esencia: { de: "piedra", n: 1 } },
  { id: "hueso_suena", nombre: "hueso que suena", sp: SP_OYELEJOS, uso: "la campana de hueso: suena cuando algo grande se acerca", era: 2, conNombre: false, esencia: { de: "profundidad", n: 1 } },
  { id: "escama_no_arde", nombre: "escama que no arde", sp: SP_ASCUANA, uso: "crisol que no se raja y guante de fragua", era: 2, conNombre: false, esencia: { de: "fuego", n: 1 } },
  { id: "musgo_vivo", nombre: "musgo vivo", sp: SP_CORNAMUSGO, uso: "cama de hongos nueva para los huertos de abajo", era: 0, conNombre: false },
  { id: "pluma", nombre: "pluma de zahorillo", sp: SP_ZAHORILLO, uso: "adorno y emplumado de flechas", era: 2, conNombre: false },
  { id: "cuerno_espiral", nombre: "cuerno espiral", sp: SP_ALBADON, uso: "siempre pieza con nombre", era: 0, conNombre: true, esencia: { de: "cielo", n: 2 } },
  { id: "crin_blanca", nombre: "crin blanca", sp: SP_ALBADON, uso: "siempre pieza con nombre", era: 0, conNombre: true, esencia: { de: "cielo", n: 1 } },
  { id: "restos_grande", nombre: "restos de una Grande", sp: -1, uso: "hueso colosal, diente, pinza, piel, escama o hiel: piezas con nombre", era: 0, conNombre: true, esencia: { de: "sueno", n: 2 } },
];

// ─── Tramo C1: textos de la fauna fantástica (señales, conductas, cartas y "¿Por qué?") ─────────────────────────────
// Los usa src/core/criaturas/fauna.ts. Cada función recibe lo que el estado real sabe (nombre de quien vio, dirección,
// nivel) y devuelve la frase: nada se inventa que la partida no tenga.

/** Las señales de la escalera (`Senal.texto` de DEFS): lo que alguien ve o siente, con su nombre. */
export const SENAL_TEXTO: Readonly<Record<string, (quien: string, donde: string) => string>> = {
  garron_huellas: (q, d) => `${q} vio huellas de garrón ${d}.`,
  bramador_tiembla: (q) => `${q} siente que la tierra tiembla de lejos: viene el paso de los bramadores.`,
  bramador_polvo: (_q, d) => `Polvo en el horizonte ${d}: mañana pasan los bramadores.`,
  bramador_ruta: () => "El pasto aplastado marca la ruta del paso de los bramadores.",
  riscon_piedras: (q, d) => `${q} vio piedras sueltas arriba ${d}: los riscones en celo las topan.`,
  riscon_celo: () => "Balidos en los riscos: los riscones andan en celo.",
  escarchon_tunel: (q, d) => `${q} vio montículos en hilera bajo la nieve ${d}: algo cava hacia aquí.`,
  escarchon_huellas: (q, d) => `${q} vio huellas anchas como palas ${d}: un escarchón.`,
  bocalodo_burbujas: (q, d) => `${q} vio burbujas y ondas en la charca ${d}: algo vive en esa agua.`,
  bocalodo_no_volvio: (q) => `${q} cuenta que el corzuelo que bebía en la charca no volvió del agua.`,
  cornamusgo_viene: (q, d) => `${q} vio un montículo de musgo que se mueve ${d}: un cornamusgo viene hacia los huertos.`,
  velatriz_velo: (q, d) => `${q} vio un velo blanco tendido de pared a pared ${d}.`,
  tamborilero_golpe: (q, d) => `${q} oye algo que golpea dentro de la pared ${d}: tic, tic, tic.`,
  tamborilero_polvillo: (q, d) => `${q} vio polvillo en el suelo de la galería ${d}: cavan cerca.`,
  rumiapiedra_raspa: (q, d) => `${q} vio raspaduras en la veta ${d}: algo come la piedra.`,
  oyelejos_eco: (q, d) => `${q} oye que algo responde al pico ${d}, abajo en lo hondo.`,
  oyelejos_responde: (q) => `${q} oye garfios en la roca: lo que responde al pico se acerca.`,
  ascuana_rastro: (q, d) => `${q} vio piedra caliente que humea ${d}: algo busca el calor.`,
  albadon_rumor: () => "Los que vienen de lejos cuentan que vieron un albadón cruzando el río.",
  albadon_llega: () => "Llegó un albadón.",
};

/** Lo que dice el "¿Por qué?" de cada criatura: qué la trajo y qué la habría alejado (regla 1 y 7). */
export const PORQUE: Readonly<Record<string, { trae: string; aleja: string }>> = {
  bramador: { trae: "La manada sigue el pasto alto de su ruta, la misma cada año.", aleja: "Una línea de fuego en la ruta la desvía a la ruta vecina." },
  riscon: { trae: "Los riscones en celo topan las piedras sueltas de los riscos; la sal los atrae.", aleja: "El ruido de la cantera los aleja; una piedra de sal lejos de la boca los lleva lejos." },
  escarchon: { trae: "Lo trae el olor de la carne y la comida al fuego de la superficie en invierno.", aleja: "El fuego y el ruido lo alejan; un cebo de carne vieja lejos lo saca de la nieve." },
  zahorillo: { trae: "Se juntan donde hay agua honda bajo la arena.", aleja: "Si se los caza, se van una estación." },
  bocalodo: { trae: "Lo trae que se saque agua siempre del mismo punto de la charca.", aleja: "Un pozo en vez de la charca, o vaciarla, lo aleja." },
  manoso: { trae: "Los trae lo brillante y lo suelto que queda afuera.", aleja: "El humo de una hoguera los aleja; un tocón con baratijas los vuelve tratables." },
  cornamusgo: { trae: "Lo trae lo verde tierno de los huertos de la superficie.", aleja: "El humo de una hoguera junto al huerto lo espanta." },
  brasilla: { trae: "La trae el moho de lo húmedo.", aleja: "El fuego la aleja." },
  velatriz: { trae: "La traen las polillas, que siguen la luz.", aleja: "El humo y lo seco la alejan: quemar los velos la echa." },
  tamborilero: { trae: "Cavan hacia el calor de las hogueras de su capa.", aleja: "No cavan la roca dura: un muro de piedra dura los frena. El humo en el nido los echa." },
  rumiapiedra: { trae: "La trae la veta abierta que nadie trabaja.", aleja: "El ruido del pico en la veta la aleja." },
  oyelejos: { trae: "Lo trae el ruido: el pico en lo hondo.", aleja: "El silencio lo aleja: cavar con pausas o dejar la galería." },
  ascuana: { trae: "La trae el calor de los fuegos de lo hondo.", aleja: "El agua la aleja." },
  albadon: { trae: "Lo trae el pasto alto y la quietud.", aleja: "El humo y el ruido lo alejan; nunca ataca si no lo atacan." },
};

/** Textos de las conductas y las cartas de la fauna fantástica (C1). */
export const FAUNA_CRIATURAS = {
  vista: (plural: string, donde: string) => `Se vieron ${plural} ${donde}.`,
  pasoCarta: {
    title: "Viene el paso de los bramadores",
    text: (n: number, ruta: string) =>
      `Mañana una manada de unos ${n} bramadores cruzará ${ruta}. Pisotean lo que hay en su ruta: huertos de arriba y lo que quede afuera. Una hoguera encendida junto a la ruta los desvía.`,
  },
  pasoLlega: (n: number) => `La manada de bramadores cruza la ladera: unos ${n}, como una ola parda.`,
  pasoDesvio: "La línea de fuego desvió a la manada a la ruta vecina.",
  pasoFin: (n: number) => `Pasaron los bramadores: unos ${n}.`,
  pasoNoVino: "Ese año no vinieron los bramadores: el pasto del sur ardió y tomaron otro camino.",
  rezagado: "Un bramador viejo se quedó atrás de la manada: pace solo junto a la ruta.",
  pisoteo: (quien: string) => `Un bramador de la manada pisoteó a ${quien} en la ruta del paso.`,
  pisoteoHuerto: "La manada pisoteó un huerto de la superficie que estaba en su ruta.",
  piedraCae: "Rodaron piedras desde los riscos junto a la boca: se juntaron para la colonia.",
  piedraHiere: (quien: string) => `Una piedra topada por los riscones golpeó a ${quien}.`,
  salLleva: "Los riscones lamen la piedra de sal, lejos de la boca.",
  corro: (donde: string) => `Al alba los zahorillos se juntan en corro ${donde}: dicen que abajo hay agua.`,
  zahorillosSeVan: "Los zahorillos se fueron: cazar a uno espantó a la bandada por una estación.",
  chillidos: "Chillidos en los árboles: una tropa de mañosos anda cerca.",
  robo: (que: string) => `Los mañosos se llevaron ${que} que estaba afuera.`,
  tocoDeja: "En el tocón de las ofrendas, los mañosos dejaron frutos y semillas de la selva.",
  tocoPuesto: "Se dejó una ofrenda de baratijas en un tocón para los mañosos.",
  cornamusgoCome: "El cornamusgo se comió parte de un huerto de la superficie.",
  cornamusgoHumo: "El humo junto al huerto espantó al cornamusgo.",
  enredado: (quien: string) => `${quien} quedó enredado en un velo de velatriz: pierde medio día soltándose.`,
  enredadoCarta: {
    title: "Enredado en un velo",
    text: (quien: string) =>
      `${quien} entró en un velo blanco tendido de pared a pared y quedó enredado. No está herido, pero pierde medio día. Las velatrices tejen donde hay polillas; el humo y lo seco las alejan.`,
  },
  veloQuema: "Se quemaron los velos de las velatrices.",
  nidoAbrePaso: {
    title: "Los tamborileros abrieron paso",
    text: (z: number) =>
      `Los túneles de los tamborileros cortaron la pared de una galería del nivel ${z}. Los escarabajos no atacan, pero el susto queda. Un muro de piedra dura frena sus túneles; el humo en el nido los echa.`,
  },
  nidoFrenado: "Los tamborileros toparon con roca dura: el muro los frenó.",
  nidoQuemado: "El humo echó a los tamborileros de su nido.",
  vetaComida: (donde: string) => `Una rumiapiedra comió de la veta ${donde}: se llevó el mineral.`,
  ruidoSeVa: "Lo que respondía al pico se fue: el silencio lo alejó.",
  hornoCaliente: "El fuego de lo hondo no se enfría: una ascuana duerme junto a él.",
  albadonRumor: "Los que vienen de lejos cuentan que vieron un albadón cruzando el río. Puede que pase por aquí.",
  albadonCarta: {
    title: "Pasa un albadón",
    text:
      "Un albadón, blanco hueso y altísimo, pasta lejos de la colonia. Se irá en unos días. Si se lo caza, cuerno y crin para una pieza que se contará siempre. Si se defiende, heridas graves: es más rápido que nadie.",
    options: ["Dejarlo pasar", "Cazarlo"],
  },
  albadonSeVa: "El albadón se fue como llegó.",
  defiende: (by: string, quien: string) => `${by} se defendió de ${quien}.`,
  cronica: {
    vista: (plural: string) => `Se vieron por primera vez ${plural} cerca de la colonia.`,
    paso: (n: number) => `El paso de los bramadores: unos ${n} cruzaron la ladera.`,
    noVino: "Ese año no vinieron los bramadores.",
    corro: "El corro de los zahorillos señaló el agua honda.",
    tocon: "La colonia dejó baratijas en un tocón para los mañosos: el tocón de los mañosos.",
    tocoDeja: "Los mañosos dejaron frutos en el tocón: devolvieron la cuenta.",
    abrePaso: (z: number) => `Los tamborileros abrieron paso a una galería del nivel ${z}.`,
    muro: "El muro de los tambores: la roca dura frenó a los tamborileros.",
    albadon: "El año del albadón: pasó uno blanco hueso por la ladera.",
    albadonCazado: (quien: string) => `${quien} cazó al albadón: el cuerno y la crin se contarán siempre.`,
    caza: (quien: string, nombre: string) => `${quien} cazó ${nombre}.`,
  },
};

// ─── Tramo C2: domar y criar (src/core/criaturas/crianza.ts) ──────────────────────────────────────────────────────
// Lo que cada especie criable pide y da. Nada se cría sin decidirlo el jugador ("Criar" en la tarjeta del animal);
// lo cotidiano (darles de comer, ordeñar, juntar la seda, llevarlos de noche al corral) lo hacen los cuidadores solos.

/** Cómo se consigue el animal criado. */
export type ComoSeCria =
  | "el" // el mismo animal (brasilla)
  | "cria" // una cría del grupo: la colonia la aparta junto a un adulto (riscón, rumiapiedra) o una cría que ya anda (garrón)
  | "rezagado" // el rezagado del paso (bramador)
  | "paciencia" // un adulto, con comida varios días seguidos (cornamusgo)
  | "velario"; // vienen solas al velario (velatriz)

export interface CrianzaDef {
  sp: number;
  uso: import("../core/criaturas/api").UsoCriado;
  como: ComoSeCria;
  /** Saber que pide (clave de `unlocks`); "" si ninguno. */
  saber: string;
  /** Era desde la que se puede (0 Piedra Viva, 1 Asentamiento, 2 Bronce). El saber (Amansar, Velario: del
   * Asentamiento) es la puerta de casi todos; la era solo frena lo que no tiene saber propio (la ascuana del Bronce). */
  era: number;
  /** Comida por cada 2 días (0: se arregla sola), y si solo en invierno. Piedra en vez de comida (rumiapiedra). */
  come: number;
  soloInvierno: boolean;
  piedra: boolean;
  /** Días de doma (paciencia) y comida por día de doma. */
  domaDias: number;
  /** Años que vive criado (su muerte de viejo va a la crónica). */
  vida: number;
  /** Pelea con la colonia (LuchadoresHook de la fase 9): fuerza 0..10. */
  pelea: number;
  /** Era en que se monta (pregunta 11c sin confirmar: la recomendación del diseño, desde el Bronce). −1: no se monta. */
  montura: number;
  /** Lo que da cada estación (material de criatura) y cuánto. */
  daEstacion: string;
}

const CRIANZA_DEFS: CrianzaDef[] = [
  { sp: SP_GARRON, uso: "guardian", como: "cria", saber: "amansar", era: 0, come: 1, soloInvierno: false, piedra: false, domaDias: 1, vida: 12, pelea: 4, montura: -1, daEstacion: "" },
  { sp: SP_BRAMADOR, uso: "carga", como: "rezagado", saber: "amansar", era: 0, come: 2, soloInvierno: true, piedra: false, domaDias: 1, vida: 20, pelea: 3, montura: 2, daEstacion: "" },
  { sp: SP_RISCON, uso: "leche", como: "cria", saber: "amansar", era: 0, come: 1, soloInvierno: true, piedra: false, domaDias: 1, vida: 15, pelea: 2, montura: 2, daEstacion: "lana" },
  { sp: SP_CORNAMUSGO, uso: "arado", como: "paciencia", saber: "amansar", era: 0, come: 1, soloInvierno: false, piedra: false, domaDias: 3, vida: 60, pelea: 0, montura: -1, daEstacion: "musgo_vivo" },
  { sp: SP_BRASILLA, uso: "luz", como: "el", saber: "", era: 0, come: 0, soloInvierno: false, piedra: false, domaDias: 1, vida: 8, pelea: 0, montura: -1, daEstacion: "" },
  { sp: SP_VELATRIZ, uso: "seda", como: "velario", saber: "velario", era: 0, come: 0, soloInvierno: false, piedra: false, domaDias: 1, vida: 6, pelea: 0, montura: -1, daEstacion: "" },
  { sp: SP_RUMIAPIEDRA, uso: "carga", como: "cria", saber: "amansar", era: 0, come: 1, soloInvierno: false, piedra: true, domaDias: 1, vida: 40, pelea: 0, montura: -1, daEstacion: "gastrolito" },
  { sp: SP_ASCUANA, uso: "calor", como: "el", saber: "amansar", era: 2, come: 0, soloInvierno: false, piedra: false, domaDias: 1, vida: 30, pelea: 0, montura: -1, daEstacion: "" },
];
/** Por índice de especie: null si no se cría. */
export const CRIANZA: readonly (CrianzaDef | null)[] = Array.from({ length: NUM_SPECIES }, (_, sp) => CRIANZA_DEFS.find((d) => d.sp === sp) ?? null);

const ERA_NOMBRE = ["la Piedra Viva", "el Asentamiento", "el Bronce", "el Hierro"];
const SABER_NOMBRE: Record<string, string> = { amansar: "Amansar", velario: "Velario" };

/** Textos de la crianza (C2). Cada función recibe lo que el estado real sabe. */
export const CRIANZA_TEXTO = {
  /** Lo que hace cada uso, para la tarjeta y el "¿Por qué?". */
  uso: {
    guardian: "Guarda el corral: ninguna fiera ataca a quien está cerca de él, y ladra cuando una se acerca.",
    carga: "Tira de la narria: quien construye en su nivel avanza un décimo más rápido.",
    leche: "Da leche cada día que se lo ordeña, menos en invierno; lana cada estación.",
    arado: "Deja musgo vivo cada estación: se guarda para rehacer las camas de hongos.",
    luz: "Es luz viva: el tragaluz y lo que huye de la luz no se acercan a su galería, sin quemar leña.",
    seda: "Teje en el velario: cada pocos días hay seda de velo para juntar.",
    calor: "Mantiene el calor del fuego.",
    pelea: "Sale a pelear con la colonia.",
    ninguno: "",
    lana: "Da lana cada estación.",
  } as Record<string, string>,
  come: (n: number, invierno: boolean, piedra: boolean) =>
    n <= 0 ? "Se arregla sola: no pide comida." : `${piedra ? "Come piedra" : "Come"}: ${n} ${piedra ? "de piedra" : "de comida"} cada dos días${invierno ? ", solo en invierno" : ""}.`,
  noSePuede: {
    especie: "No se deja criar.",
    era: (era: number) => `Todavía no: se cría desde ${ERA_NOMBRE[era] ?? "una era más tarde"}.`,
    saber: (s: string) => `Falta quien sepa ${SABER_NOMBRE[s] ?? s}.`,
    tope: "Ya hay tantos criados como se pueden cuidar.",
    cria: "Hace falta una cría: esta ya es adulta.",
    rezagado: "Solo el que se queda atrás de la manada se deja amansar.",
    velario: "Las velatrices se crían en un velario: hay que armarlo primero.",
    yaEs: "Ya es de la colonia.",
    enDoma: "Ya la están amansando.",
    fiera: "Está demasiado brava para acercarse.",
  },
  boton: { criar: "Criar", soltar: "Soltar", velario: "Armar velario" },
  pedido: (nombre: string) => `Alguien irá a amansar ${nombre}: queda quieto mientras tanto.`,
  domaDia: (quien: string, dia: number, de: number) => `${quien} le dio de comer al cornamusgo: día ${dia} de ${de}.`,
  domaFalla: (nombre: string) => `${nombre} se fue antes de que lo amansaran.`,
  criado: (quien: string, que: string, nombre: string, glosa: string) => `${quien} crió ${que}: la colonia lo llama ${nombre}${glosa ? ` («${glosa}»)` : ""}.`,
  lleva: (quien: string, nombre: string, a: string) => `${quien} lleva a ${nombre} ${a}.`,
  aCorral: "al corral",
  aGaleria: "a su galería",
  aVelario: "al velario",
  corral: (donde: string) => `Los criados ya tienen corral, ${donde}: un cerco de piedras junto al fuego.`,
  hambre: (nombre: string) => `${nombre} tiene hambre en el corral: nadie le dio de comer hoy.`,
  seEscapa: {
    title: (nombre: string) => `Se escapó ${nombre}`,
    text: (nombre: string, que: string) => `${nombre}, ${que} de la colonia, pasó tres días sin que nadie le diera de comer y se fue al monte.`,
    cause: "Nadie le dio de comer en tres días: los criados piden su ración y la mano que la lleva.",
  },
  ladra: (nombre: string, fiera: string) => `${nombre} ladra: ${fiera} se acerca al corral y se queda lejos.`,
  leche: (n: number) => `Se ordeñó a los riscones: +${n} de comida.`,
  da: (nombre: string, que: string) => `${nombre} dejó ${que}.`,
  seda: (n: number) => `Se juntó la seda del velario: ${n} ${n === 1 ? "madeja" : "madejas"}.`,
  velario: {
    puesto: "Se armó un velario: una galería cerrada con luz, para que las velatrices tejan.",
    sinLuz: "Un velario necesita luz para las polillas: una brasilla criada cerca o saber de hongos de luz.",
    lugar: "El velario va en una galería bajo tierra.",
    llega: (nombre: string) => `Una velatriz se quedó en el velario. La colonia la llama ${nombre}.`,
  },
  cria: (madre: string, nombre: string) => `Nació una cría en el corral, de ${madre}: se llama ${nombre}.`,
  viejo: (nombre: string, que: string, anios: number) => `Murió de viejo ${nombre}, ${que} de la colonia, a los ${anios} años.`,
  arisco: {
    title: "Los criados se volvieron ariscos",
    text: (n: number) =>
      `Ya nadie sabe amansar: ${n === 1 ? "el criado ya no se deja" : `los ${n} criados ya no se dejan`} llevar ni trabajar. No se van, pero no sirven. Se pueden soltar o esperar a que alguien vuelva a saber.`,
    cause: "Se olvidó el saber Amansar: murió o se fue quien lo sabía y no lo enseñó.",
    options: ["Esperar", "Soltarlos"],
  },
  amansa: "Alguien volvió a saber amansar: los criados dejan de ser ariscos.",
  suelto: (nombre: string) => `Se soltó a ${nombre}: vuelve al monte.`,
  criaGarron: {
    title: "Quedó una cría de garrón",
    text: (quien: string) =>
      `Junto a la garrona que cazó ${quien} quedó una cría que no sabe cazar sola. Criada en el corral, sería un guardián: ninguna fiera ataca a quien está cerca de ella. Cuesta comida cada dos días y la mano que la cuide.`,
    options: ["Dejarla", "Criarla"],
    cause: "Se cazó a su madre; alguien sabe amansar.",
  },
  primera: {
    title: (que: string) => `Primera vez: ${que} criada`,
    text: (que: string, nombre: string, uso: string) => `La colonia crió por primera vez ${que}: ${nombre}. ${uso}`,
  },
  porque: {
    criado: (quien: string, cuando: string) => `Lo crió ${quien} ${cuando}.`,
    deTodos: "Es de todos: quien lo crió ya no está.",
    arisco: "Está arisco: ya nadie sabe amansar.",
    hambre: (d: number) => `Lleva ${d} ${d === 1 ? "día" : "días"} sin comer.`,
  },
  cronica: {
    criado: (quien: string, que: string, nombre: string) => `${quien} crió ${que} y la colonia lo llamó ${nombre}.`,
    primera: (que: string, nombre: string) => `La colonia crió por primera vez ${que}: ${nombre}.`,
    velario: "La colonia armó su primer velario: la galería donde tejen las velatrices.",
    viejo: (nombre: string, que: string, anios: number) => `Murió de viejo ${nombre}, ${que} de la colonia, a los ${anios} años.`,
    escapo: (nombre: string) => `${nombre} se escapó del corral: nadie le daba de comer.`,
    cria: (nombre: string) => `Nació ${nombre} en el corral.`,
    suelto: (nombre: string) => `Se soltó a ${nombre}.`,
    ariscos: "Se olvidó cómo amansar: los criados se volvieron ariscos.",
  },
  /** El corro con "Seguir al zahorillo": se sabe la hondura. */
  corroSabe: (donde: string, z: number) => `Al alba los zahorillos se juntan en corro ${donde}: abajo hay agua, a ${z} niveles. Ahí conviene el pozo.`,
  /** C2, vista: lo que dice la tarjeta de la velatriz cuando ya hay velario. */
  vista: {
    llegaSola: "Llega sola al velario: se queda una por día, si hay lugar.",
    otroNivel: "El velario está en otro nivel: solo llegan las de su nivel.",
  },
  /** Nombres de respaldo si la partida no tiene lengua (pruebas sin idioma). */
  nombres: ["Tolo", "Brin", "Muska", "Arre", "Lumbre", "Pizca", "Garra", "Tizne", "Mocho", "Hebra", "Ceniza", "Trueno"],
};

// ─── Fase 8e, tramo C5: lo que se hace con lo que dejan las criaturas (src/core/criaturas/oficios.ts) ─────────────

const unUna = (s: string) => (/a$|ión$/.test(s.split(" ")[0]) ? "una" : "un");

export const OFICIOS_CRIATURA_TEXTO = {
  /** La caza trae materia de criatura. */
  caza: (quien: string, lista: string) => `${quien} trae de la caza ${lista}.`,
  /** Rastreo: el rastro nuevo de una fiera, leído. */
  rastro: (quien: string, especie: string) => `${quien} leyó un rastro fresco: es de ${unUna(especie)} ${especie}. Se la ve venir.`,
  lana: "La lana del riscón va al huso: dos ovillos más.",
  seda: "La seda de velo se trenza en cuerda: no se pudre.",
  musgo: "El musgo vivo del cornamusgo va a los bancales: la tierra se rehace sola.",
  pesas: "Los gastrolitos pulidos cuelgan del telar como pesas: se gasta menos hilo.",
  hiel: "Un poco de hiel de bocalodo en la tina: el cuero sale dos días antes.",
  cera: "Se juntó cera del muro de los tamborileros, ya quieto.",
  sello: (n: number) => `Se sellaron ${n === 1 ? "una vasija" : `${n} vasijas`} con cera de tambor.`,
  foso: "Se cavó un foso junto a la boca y se tapó con ramas: hay fieras cerca.",
  campana: "Se colgó la campana de hueso junto a la boca.",
  /** Las causas en la carta del choque (siempre con su porqué). */
  causaFoso: "Cayeron en el foso tapado junto a la boca",
  causaCampana: "La campana de hueso sonó antes de que llegaran",
  causaBrasilla: (nombre: string) => `La luz viva de ${nombre} alumbra la boca de noche`,
  /** Tarjetas de los objetos y la línea de las vasijas. */
  tarjetaFoso: {
    titulo: "Foso tapado",
    texto: (n: number, sabe: boolean) =>
      `Un hoyo hondo con estacas, tapado con ramas junto a la boca. ${n === 0 ? "Nadie cayó todavía" : `Cayeron ${n === 1 ? "una vez" : `${n} veces`}`}: lo que entra sin mirar, cae.${sabe ? "" : " Ya nadie sabe tapar fosos: las ramas no se cambian y no sirve."}`,
  },
  tarjetaCampana: {
    titulo: "Campana de hueso",
    texto: (sono: boolean) => `Huesos de oyelejos colgados de un poste junto a la boca. ${sono ? "Hoy sonó: algo grande anda cerca." : "Está quieta."} Suena sola antes de que llegue lo que se acerca.`,
  },
  vasijas: (n: number) => `${n === 1 ? "Una va sellada" : `${n} van selladas`} con cera de tambor: guardan más.`,
};
