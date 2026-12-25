/**
 * Fase 11 (eras 7 a 9: Vapor, Rayo y Estrellas Profundas), tramo 11·0: DATOS sin usar todavía (contrato en
 * src/core/industria/api.ts; "Fase 11: tramos paralelos y sus contratos" en docs/diseno.md).
 *
 *  - `SABER_INDUSTRIA`: los saberes de las eras 7 a 9 como `SaberFuturo` (con `requires` y `tramo`). src/content/saber.ts
 *    los suma al final de `SABER_FUTURO` con una línea. Nadie los indaga ni los sabe: cada tramo saca el suyo al abrirlo.
 *  - `INDUSTRIA_POR_DIFICULTAD`: la dificultad de lo que traen estas eras (aparte de dificultad.ts y de edades.ts, que
 *    trabajan otras ramas). "desquiciado" (id `caotico`) lee su columna.
 *  - `PASOS_INDUSTRIA`: las pruebas, formas y pregunta del paso a cada era (alternativa A del paso de era, decidida el
 *    24 de diciembre de 2026); 11h los lleva a `ERAS_DEF` cuando las eras entren en `ERAS`.
 * Ids, orden y números se guardan: agregar al final. Textos propios.
 */
import type { SaberFuturo } from "./saber";
import type { FormaDef } from "../core/edades/api";
import type { EraIndustria, MedidaIndustria } from "../core/industria/api";

export const SABER_INDUSTRIA: readonly SaberFuturo[] = [
  // ---- Era 7 · Vapor -------------------------------------------------------------------------
  { id: "bomba_fuego", name: "Bestia que respira", era: "vapor", unlocks: ["bomba_fuego"], requires: ["bomba_embolo", "horno_alto"], tramo: "11a",
    text: "El fuego bajo una olla cerrada empuja un balancín que saca el agua de la mina sin río ni viento.",
    vista: "El balancín enorme junto al pozo de la mina, que sube y baja con su humo negro (V1)." },
  { id: "valvula", name: "Olla que silba", era: "vapor", unlocks: ["valvula"], requires: ["bomba_fuego"], tramo: "11a",
    text: "Un peso sobre un agujero: la caldera silba antes de reventar y el fogonero baja el fuego.",
    vista: "El chorro blanco y el silbido de la caldera cuando la presión sube (V2)." },
  { id: "coque", name: "Hulla cocida", era: "vapor", unlocks: ["coque"], requires: ["carbon_lena", "horno_alto"], tramo: "11a",
    text: "La piedra negra cocida sin aire funde el hierro: el bosque deja de ser el límite.",
    vista: "Hornos de coque en fila con humo amarillo (V3)." },
  { id: "vagoneta_cable", name: "Mina que sube sola", era: "vapor", unlocks: ["vagoneta_cable"], requires: ["vias", "bomba_fuego"], tramo: "11a",
    text: "Un cable y un torno de vapor suben las vagonetas por rampas largas sin animales.",
    vista: "El torno de cable en la boca y las vagonetas que suben tiradas (V4)." },
  { id: "caldera", name: "Vapor que gira", era: "vapor", unlocks: ["caldera", "linea_vapor"], requires: ["valvula"], tramo: "11a",
    text: "El vapor no solo bombea: hace girar telares y martillos por una línea de vapor trazada.",
    vista: "La máquina de vapor con su volante y la línea de caños hasta los talleres." },
  { id: "vapor_roca", name: "Aliento de la roca", era: "vapor", unlocks: ["boca_vapor"], requires: ["bomba_fuego"], tramo: "11a",
    text: "Sobre una fumarola honda, la roca da vapor sin combustible; quien guarda la boca guarda el poder.",
    vista: "La boca de vapor tapada con su caperuza de hierro, siseando en lo hondo." },
  { id: "gran_rueda", name: "Rueda grande", era: "vapor", unlocks: ["gran_rueda"], requires: ["rueda_agua", "forja"], tramo: "11a",
    text: "Una rueda de hierro del alto de cinco enanos: el doble de fuerza, pero pide río crecido.",
    vista: "La gran rueda de hierro con sus palas, más lenta y más alta que la de madera." },
  { id: "chimenea_alta", name: "Chimenea que toca el cielo", era: "vapor", unlocks: ["chimenea_alta"], requires: ["coque"], tramo: "11b",
    text: "Una chimenea de ladrillo muy alta lleva el humo de las calderas lejos de las casas.",
    vista: "La torre de ladrillo con su penacho, que se ve desde todo el barrio." },
  { id: "pajaro_mina", name: "El pájaro que avisa", era: "vapor", unlocks: ["jaula_pajaro"], requires: ["coque"], tramo: "11b",
    text: "Un pajarillo enjaulado en la galería calla antes de que el gas haga daño.",
    vista: "La jaula colgada en la galería de hulla, con el pájaro que canta o calla." },
  { id: "filtro_arena", name: "Agua que pasa por arena", era: "vapor", unlocks: ["filtro_arena"], requires: ["acequia", "coque"], tramo: "11b",
    text: "El agua sucia del río pasa por capas de arena y llega limpia a la fuente.",
    vista: "Las piletas de arena junto a la fuente pública, con su agua clara." },
  { id: "plano_ciudad", name: "La ciudad trazada", era: "vapor", unlocks: ["barrios", "fuente_publica"], requires: ["calibre"], tramo: "11d",
    text: "La ciudad se piensa por barrios: cada uno con su uso y sus servicios.",
    vista: "Los barrios con nombre y color propio en la lente de la ciudad." },
  { id: "fabrica", name: "Casa de muchas manos", era: "vapor", unlocks: ["fabrica"], requires: ["caldera", "plano_ciudad"], tramo: "11d",
    text: "Muchos trabajan juntos bajo un patrón al ritmo de una máquina: más piezas, menos maestros.",
    vista: "La fábrica con su chimenea, el silbato del turno y la fila que entra." },
  { id: "tunel_vapor", name: "Camino que humea", era: "vapor", unlocks: ["tunel_vapor", "tren"], requires: ["vagoneta_cable", "caldera"], tramo: "11e",
    text: "Un túnel largo con vía y tren de vapor: las ciudades quedan a un cuarto de los días.",
    vista: "La boca del túnel con la estación y el tren que sale echando humo." },
  // ---- Era 8 · Rayo --------------------------------------------------------------------------
  { id: "dinamo", name: "Rayo atado", era: "rayo", unlocks: ["dinamo"], requires: ["caldera", "forja"], tramo: "11c",
    text: "Un imán que gira dentro del cobre da rayo: la fuerza de la red se vuelve luz.",
    vista: "La dinamo zumbando junto a la rueda o la caldera, con su chispa azul." },
  { id: "hilo_cobre", name: "Hilo que lleva el rayo", era: "rayo", unlocks: ["barrio_luz"], requires: ["dinamo"], tramo: "11c",
    text: "Un barrio entero se une a la red de un toque, con su caseta y su hilo.",
    vista: "La caseta del barrio con sus hilos y la luz que se enciende en cada casa." },
  { id: "acumulador", name: "Jarra de rayo", era: "rayo", unlocks: ["acumulador"], requires: ["dinamo"], tramo: "11c",
    text: "Jarras de metal y ácido guardan lo que sobra para la noche, perdiendo un poco cada día.",
    vista: "Las jarras en fila con su marca de lleno, que baja de a poco." },
  { id: "luz_blanca", name: "Luz sin fuego", era: "rayo", unlocks: ["lampara", "lamparas_cultivo"], requires: ["hilo_cobre"], tramo: "11c",
    text: "Lámparas que no humean: se trabaja de noche y crece el grano bajo tierra.",
    vista: "Las galerías de grano bajo la luz blanca y las lámparas en los talleres." },
  { id: "ventilacion", name: "Aire que empujan", era: "rayo", unlocks: ["ventilador"], requires: ["hilo_cobre"], tramo: "11c",
    text: "Ventiladores llevan el humo y el gas fuera de la mina honda.",
    vista: "Las aspas del ventilador girando en la boca de la galería." },
  { id: "represa_rayo", name: "Presa que alumbra", era: "rayo", unlocks: ["represa_dinamo"], requires: ["presa", "dinamo"], tramo: "11c",
    text: "La presa con dinamo da rayo parejo mientras el agua guardada alcance.",
    vista: "La presa con su casa de máquinas y el agua que sale espumando." },
  { id: "telegrafo", name: "Palabra que corre por el hilo", era: "rayo", unlocks: ["telegrafo"], requires: ["hilo_cobre", "tunel_vapor"], tramo: "11e",
    text: "Golpes cortos y largos por un hilo: las noticias llegan el mismo día y los precios se igualan.",
    vista: "La oficina del telégrafo junto a la estación, con su golpeteo." },
  // ---- Era 9 · Estrellas Profundas -----------------------------------------------------------
  { id: "agua_cerrada", name: "Agua que vuelve", era: "estrellas", unlocks: ["agua_cerrada"], requires: ["filtro_arena", "acumulador"], tramo: "11g",
    text: "Lo que se bebe se limpia y vuelve: la ciudad del núcleo vive de su agua guardada.",
    vista: "Los tanques de agua con su nivel a la vista y los caños que vuelven." },
  { id: "aire_fabricado", name: "Aire hecho a mano", era: "estrellas", unlocks: ["planta_aire", "sello"], requires: ["agua_cerrada", "ventilacion"], tramo: "11g",
    text: "Cuartos sellados con su planta de aire: se puede vivir donde la roca no respira.",
    vista: "La planta de aire burbujeando y las puertas selladas con su luz verde o roja." },
  { id: "tanque_cultivo", name: "Huerto en el tanque", era: "estrellas", unlocks: ["tanque_cultivo", "peces_tanque"], requires: ["luz_blanca", "agua_cerrada"], tramo: "11g",
    text: "Hongos, algas y peces crecen en tanques cerrados con agua y luz medidas.",
    vista: "Los tanques verdes con peces que pasan y algas que suben." },
  { id: "calor_nucleo", name: "Calor del corazón", era: "estrellas", unlocks: ["pozo_calor"], requires: ["vapor_roca", "dinamo"], tramo: "11g",
    text: "Un pozo hasta el calor de abajo da fuerza constante, si el pozo aguanta.",
    vista: "El pozo de calor con su resplandor rojo y la casa de máquinas encima." },
  { id: "sol_de_abajo", name: "El sol de abajo", era: "estrellas", unlocks: ["sol_de_abajo"], requires: ["calor_nucleo", "aire_fabricado"], tramo: "11g",
    text: "Una brasa encerrada que no se gasta: fuerza para toda una ciudad, y un peligro que se vigila.",
    vista: "La esfera encerrada que brilla en su sala, con sus guardias y su aviso." },
];

/** Dificultad de lo que traen las eras 7 a 9 (cada tramo lee solo sus campos). */
export interface IndustriaDificultad {
  /** 11a: daño del reventón de una caldera ("leve" solo quema; "grave" herida grave; "muerte" puede matar, con su cadena). */
  calderaDano: "leve" | "grave" | "muerte";
  /** 11a: en calmo, la caldera que se acerca al reventón trae carta además del silbido (la señal). */
  calderaCarta: boolean;
  /** 11a: % de óxido que gana por año una caldera sin cuidar. */
  oxidoAnioPct: number;
  /** 11b: % de los que beben agua sucia (sobre el umbral) que enferman por día. */
  sucioEnfermaPct: number;
  /** 11b: % de quien vive en un barrio con cielo negro que tose por estación. */
  humoTosPct: number;
  /** 11c: días de aviso de la tormenta que puede tumbar la red (viene del cielo: siempre avisa). */
  tormentaAvisoDias: number;
  /** 11c: si un bando descontento puede cortar la luz (sabotaje, con su causa en la sociedad). */
  sabotaje: boolean;
  /** 11e: % de los trenes que se atrasan cuando hay causa (nieve, derrumbe, guerra). */
  trenAtrasoPct: number;
  /** 11f: ganas de revuelta de una ciudad ocupada (% sobre lo de siempre). */
  revueltaGanasPct: number;
  /** 11f: días de los murmullos antes de que una ciudad ocupada se alce (es de otra gente: siempre avisa). */
  revueltaAvisoDias: number;
  /** 11g: si la falta de aire puede matar (calmo: desmayo y se despierta; clásico: va por la herida con plazo). */
  aireMata: boolean;
  /** 11g: días de aviso de que la planta de aire se cansa (piezas gastadas a la vista en su tarjeta). */
  aireAvisoDias: number;
  /** 11i: sucesos raros de las eras 7 a 9, por mil por día con causa cumplida. */
  rarezasPorMil: number;
  /** 11i: días mínimos entre dos (0: pueden llegar juntos). */
  rarezasSeparacion: number;
  /** 11i: largo máximo de una cadena. */
  cadenaMax: number;
}

export const INDUSTRIA_POR_DIFICULTAD: Readonly<Record<"calmo" | "clasico" | "caotico", IndustriaDificultad>> = {
  calmo: {
    calderaDano: "leve", calderaCarta: true, oxidoAnioPct: 5, sucioEnfermaPct: 2, humoTosPct: 5, tormentaAvisoDias: 5, sabotaje: false,
    trenAtrasoPct: 10, revueltaGanasPct: 60, revueltaAvisoDias: 20, aireMata: false, aireAvisoDias: 10, rarezasPorMil: 20,
    rarezasSeparacion: 20, cadenaMax: 2,
  },
  clasico: {
    calderaDano: "grave", calderaCarta: false, oxidoAnioPct: 10, sucioEnfermaPct: 5, humoTosPct: 15, tormentaAvisoDias: 3, sabotaje: true,
    trenAtrasoPct: 25, revueltaGanasPct: 100, revueltaAvisoDias: 10, aireMata: false, aireAvisoDias: 5, rarezasPorMil: 60,
    rarezasSeparacion: 6, cadenaMax: 4,
  },
  caotico: {
    calderaDano: "muerte", calderaCarta: false, oxidoAnioPct: 20, sucioEnfermaPct: 10, humoTosPct: 30, tormentaAvisoDias: 1, sabotaje: true,
    trenAtrasoPct: 45, revueltaGanasPct: 160, revueltaAvisoDias: 5, aireMata: true, aireAvisoDias: 2, rarezasPorMil: 140,
    rarezasSeparacion: 0, cadenaMax: 6,
  },
};

/** La columna de un nivel por su id ("desquiciado" lee la de "caotico"; lo desconocido, la de "clasico"). */
export function industriaDe(id: string | undefined): IndustriaDificultad {
  if (id === "calmo") return INDUSTRIA_POR_DIFICULTAD.calmo;
  if (id === "caotico" || id === "desquiciado") return INDUSTRIA_POR_DIFICULTAD.caotico;
  return INDUSTRIA_POR_DIFICULTAD.clasico;
}

/** El paso a una era de la fase 11 (como `PasoDeEra` de edades/api.ts, con pruebas que miden tramos de la fase 11). */
export interface PasoIndustria {
  pruebas: readonly { id: string; texto: string; medida: MedidaIndustria }[];
  formas: readonly FormaDef[];
  pregunta: { titulo: string; texto: string };
  abre: readonly string[];
  pierde: readonly string[];
}

/**
 * Las pruebas, formas y pregunta de cada era 7 a 9. Las crisis nombran plantillas `era7_*`, `era8_*`, `era9_*` que
 * todavía no existen (se saltan); las escribe 11h con la era real.
 */
export const PASOS_INDUSTRIA: Readonly<Record<EraIndustria, PasoIndustria>> = {
  vapor: {
    pruebas: [
      { id: "vapor_bestia", texto: "Una bestia que respira saca agua de la mina", medida: { k: "gancho", tramo: "11a" } },
      { id: "vapor_coque", texto: "Se funde con hulla cocida", medida: { k: "saber", ids: ["coque"], n: 1 } },
      { id: "vapor_ciudades", texto: "Ocho ciudades en el pueblo", medida: { k: "ciudades", n: 8 } },
      { id: "vapor_prensa", texto: "Lo impreso enseña en la ciudad", medida: { k: "saber", ids: ["prensa"], n: 1 } },
    ],
    formas: [
      { id: "vapor_patrones", nombre: "Las casas de los patrones", abre: "Fábricas: los talleres rinden un 30 % más", cuesta: "Los barrios obreros pierden ánimo (−5)",
        pierde: "Los maestros de gremio se van", crisis: [["era7_bestia"], ["era7_humo", "era7_patron"], ["era7_ciudad"]], caos: "era7_huelga" },
      { id: "vapor_gremios", nombre: "Las máquinas del gremio", abre: "Las máquinas son de los gremios: nadie pierde su oficio", cuesta: "Se hace un 20 % menos",
        pierde: "Los que querían ser patrones se van", crisis: [["era7_bestia"], ["era7_secreto"], ["era7_ciudad"]], caos: "era7_maquina_rota" },
      { id: "vapor_comun", nombre: "El fuego de todos", abre: "Las calderas son del pueblo: el humo se reparte y se decide en junta", cuesta: "Cada caldera nueva pide junta (10 días)",
        pierde: "El más rico se va con lo suyo", crisis: [["era7_humo"], ["era7_junta"], ["era7_ciudad"]], caos: "era7_junta_rota" },
    ],
    pregunta: { titulo: "¿Encendemos las calderas?", texto: "La bestia ya respira en la mina. Si el fuego mueve todo, ¿de quién serán las máquinas?" },
    abre: ["Calderas y líneas de vapor", "Humo industrial y chimeneas altas", "Túneles de vapor entre las ciudades", "La ciudad por barrios"],
    pierde: ["Los animales de la mina", "La noria de tiro como fuerza principal"],
  },
  rayo: {
    pruebas: [
      { id: "rayo_dinamo", texto: "Una dinamo da luz a un barrio", medida: { k: "gancho", tramo: "11c" } },
      { id: "rayo_telegrafo", texto: "El telégrafo une dos ciudades", medida: { k: "gancho", tramo: "11e" } },
      { id: "rayo_limpia", texto: "El agua de la fuente sale limpia todo un año", medida: { k: "gancho", tramo: "11b" } },
      { id: "rayo_gente", texto: "Quinientos en la ciudad mirada", medida: { k: "gente", enanos: 500, nacidos: 500 } },
    ],
    formas: [
      { id: "rayo_red_unica", nombre: "Una sola red", abre: "Toda la ciudad en una red: lo que sobra en un barrio alumbra otro", cuesta: "Un corte puede apagar todo de golpe",
        pierde: "Los barrios que tenían su rueda la pierden", crisis: [["era8_hilo"], ["era8_corte"], ["era8_barrios"]], caos: "era8_apagon" },
      { id: "rayo_barrios", nombre: "Cada barrio su luz", abre: "Cada barrio su dinamo: un corte no pasa de su barrio", cuesta: "Un 20 % más de máquinas",
        pierde: "Los barrios pobres quedan con menos luz", crisis: [["era8_hilo"], ["era8_envidia"], ["era8_barrios"]], caos: "era8_barrio_oscuro" },
    ],
    pregunta: { titulo: "¿Atamos el rayo?", texto: "La dinamo ya alumbra un barrio. ¿Una sola red para todos o cada barrio con la suya?" },
    abre: ["Electricidad por barrios y acumuladores", "Luz blanca y grano bajo tierra", "Telégrafo y precios del día", "Ventilación de la mina honda"],
    pierde: ["La lámpara de llama en los talleres", "Las noticias que tardaban"],
  },
  estrellas_profundas: {
    pruebas: [
      { id: "estrellas_agua", texto: "Un año de agua cerrada sin traer de fuera", medida: { k: "gancho", tramo: "11g" } },
      { id: "estrellas_aire", texto: "Un barrio sellado respira su propio aire", medida: { k: "gancho", tramo: "11g" } },
      { id: "estrellas_calor", texto: "Un pozo de calor da fuerza", medida: { k: "saber", ids: ["calor_nucleo"], n: 1 } },
    ],
    formas: [
      { id: "estrellas_nucleo", nombre: "La ciudad del corazón", abre: "Se vive en lo más hondo, cerca del calor: fuerza de sobra", cuesta: "Todo depende del aire fabricado",
        pierde: "La superficie queda para los que no bajan", crisis: [["era9_sello"], ["era9_aire"], ["era9_arriba"]], caos: "era9_sello_roto" },
      { id: "estrellas_cielo", nombre: "La ciudad que mira arriba", abre: "Torres hacia la superficie y el observatorio: el mundo se ve entero", cuesta: "El frío y el viento de arriba piden más calor",
        pierde: "Los templos hondos quedan sin fieles", crisis: [["era9_torre"], ["era9_frio"], ["era9_abajo"]], caos: "era9_torre_cae" },
    ],
    pregunta: { titulo: "¿Cerramos la ciudad?", texto: "El agua ya vuelve y el aire se hace a mano. ¿Bajamos al corazón de la roca o subimos a mirar el cielo?" },
    abre: ["Agua cerrada y aire fabricado", "Tanques de cultivo y de peces", "Calor del núcleo y el sol de abajo"],
    pierde: ["Depender del río y la lluvia"],
  },
};
