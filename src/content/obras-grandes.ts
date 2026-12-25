/**
 * El catálogo de las obras grandes (autonomía, tramo 6 "La obra larga"; diseño "Enanos que trabajan solos
 * (autonomía)" de docs/diseno.md; decisión "Autonomía, tramo 6" en docs/decisiones.md). Son DATOS: el ejecutor común
 * (src/core/systems/obras-grandes.ts) no sabe de ninguna obra en particular, lee esta lista y llama a lo que ya existe.
 *
 * CONTRATO (para el tramo 7, Máxima libertad, y los que sigan):
 *  - Agregar una obra es agregar una entrada a `OBRAS_GRANDES` (al final: el índice no se guarda, se guarda el `id`).
 *  - `nivel` es el valor de "¿Cuánto hacen solos?" desde el que entra: 2 (`Autonomia.Mucho`) es la obra larga y lo que
 *    embellece (caminos, plaza, casas; decisión de David del 2026-12-25); el tramo 7 suma el valor 3 (Máxima libertad)
 *    al final de `Autonomia` y sus obras grandes (muro de piedra, muralla, templo) llevan `nivel: 3`.
 *  - `sitio` nombra una regla de `SITIOS` del ejecutor y cada orden de una etapa, un ejecutor de `ORDENES`. Si una obra
 *    necesita algo que no existe (una muralla, un pozo, un camino), se agrega ahí una regla o un ejecutor con nombre que
 *    llame al módulo de siempre (construir, designate, agua, carros, defensa, fuerza, gremios, metal, barrios, vapor,
 *    rayo); el resto del motor no cambia.
 *  - `dias`: el costo en días de trabajo de un enano (chica 10, mediana 40, grande 150 o más). Se reparte entre las
 *    casillas de sus etapas por el peso de cada orden (`PESO_ORDEN`); cavar va a su ritmo y se descuenta.
 *  - Una etapa cuyo `saber` falta al empezar la obra no entra en ella (cada etapa ya sirve sola).
 *  - Textos: nombre ≤ 28, causa ≤ 120 (la barra en una línea).
 */
import { SalaTipo } from "./cava";

/** Lo que empuja a alguien a querer una obra (tabla "Quién la empuja y dónde la pone" del diseño). */
export type MotivoObra = "orgullo" | "curiosidad" | "oficio" | "fe" | "miedo" | "duelo" | "familia";

/**
 * Quién la pide: los rasgos (`F` de people/data.ts, por nombre) que la empujan; el adulto con más de ellos la pide y
 * los que pasan del umbral la apoyan.
 */
export type QuienPide = readonly ("estetica" | "imaginacion" | "vanidad" | "ambicion" | "curiosidad" | "aventura" | "orden" | "piedad" | "valentia" | "ansiedad" | "sociabilidad" | "empatia")[];

/** Órdenes que sabe ejecutar el motor (claves de `ORDENES` de systems/obras-grandes.ts). */
export type OrdenObra = "cavar" | "columna" | "suelo" | "pulir" | "grabar" | "muro";

/** Reglas de sitio que sabe evaluar el motor (claves de `SITIOS`). */
export type SitioObra = "salas" | "pie_bajada" | "frente" | "plaza" | "caminos" | "casa" | "muralla" | "templo" | "hito";

export interface EtapaObra {
  nombre: string;
  ordenes: readonly OrdenObra[];
  /** Saber que pide (id de src/content/saber.ts); sin él la etapa no entra en la obra. */
  saber?: string;
}

export interface ObraGrandeDef {
  id: string;
  nombre: string;
  /** Era desde la que se propone (índice de ERAS) y, si la tiene, hasta la que (la de "distinta en cada era"). */
  era: number;
  eraHasta?: number;
  /** Saber que la abre, o el que la cierra ("antes del saber"). */
  saber?: string;
  antesDe?: string;
  motivo: MotivoObra;
  pide: QuienPide;
  sitio: SitioObra;
  /** Para "cavar": el tipo de sala que pide a la cava. */
  sala?: SalaTipo;
  etapas: readonly EtapaObra[];
  /** Costo en días de trabajo de un enano. */
  dias: number;
  /** Desde qué nivel de "¿Cuánto hacen solos?" entra (2: Hacen mucho, la obra larga; 3: Máxima libertad). */
  nivel: number;
  /** Una sola por era (la Gran Sala): hecha, no se vuelve a proponer en la misma era. */
  unaPorEra?: boolean;
  /** Lo que dice la carta de quien la quiere y la barra al empezar (≤ 120). */
  porque: string;
  /** `dias` es por cada sala del sitio ("Terminar las salas": decisión de David del 25 dic, más lento). */
  porSala?: boolean;
  /** "muralla": casillas de margen alrededor de lo de arriba y largo de cada paso abierto (tramo 7). */
  margen?: number;
  paso?: number;
  /** Cuántas como mucho: una por cada `porAdultos` adultos (las casas). */
  porAdultos?: number;
  /** "hito": lado del bloque de muro (la torre 2, el monumento 1), con un anillo de losas alrededor. */
  lado?: number;
  /** Solo la abre alguien con carácter (una ocurrencia del tramo 8, `ObrasGrandes.pedirObra`), nunca la estación. */
  soloPedida?: boolean;
}

/** Peso por casilla de cada orden (cuánto del costo se lleva una casilla); cavar va aparte (su ritmo de siempre). */
export const PESO_ORDEN: Readonly<Record<OrdenObra, number>> = { cavar: 0, columna: 3, suelo: 1, pulir: 1, grabar: 2, muro: 3 };

export const OBRAS_GRANDES: readonly ObraGrandeDef[] = [
  {
    id: "terminar_salas",
    nombre: "Terminar las salas",
    era: 0,
    motivo: "orgullo",
    pide: ["estetica", "imaginacion"],
    sitio: "salas",
    etapas: [
      { nombre: "losas", ordenes: ["suelo"] },
      { nombre: "pulido", ordenes: ["pulir"], saber: "piedra_pulida" },
      { nombre: "grabado", ordenes: ["grabar"], saber: "piedra_pulida" },
    ],
    dias: 80,
    porSala: true,
    nivel: 2,
    porque: "Las salas siguen en roca viva: con losas y paredes pulidas serían de verdad nuestras.",
  },
  {
    id: "gran_sala",
    nombre: "La Gran Sala",
    era: 0,
    motivo: "orgullo",
    pide: ["vanidad", "ambicion"],
    sitio: "pie_bajada",
    sala: SalaTipo.GranSala,
    etapas: [
      { nombre: "base", ordenes: ["cavar"] },
      { nombre: "cuerpo", ordenes: ["columna", "suelo"] },
      { nombre: "terminaciones", ordenes: ["pulir"], saber: "piedra_pulida" },
      { nombre: "grabado", ordenes: ["grabar"], saber: "piedra_pulida" },
    ],
    dias: 150,
    nivel: 2,
    unaPorEra: true,
    porque: "No hay un lugar donde quepamos todos: una sala grande, con columnas, para juntarnos.",
  },
  {
    id: "galeria",
    nombre: "Galería de exploración",
    era: 0,
    motivo: "curiosidad",
    pide: ["curiosidad", "aventura"],
    sitio: "frente",
    sala: SalaTipo.Galeria,
    etapas: [
      { nombre: "base", ordenes: ["cavar"] },
      { nombre: "suelo", ordenes: ["suelo"] },
    ],
    dias: 10,
    nivel: 2,
    porque: "Nadie sabe qué hay más allá de la roca: un pasillo angosto para ir a ver.",
  },
  // Lo que embellece el asentamiento (decisión de David del 25 dic: "que se preocupen de dejar bonito, con caminos,
  // estilo ciudades"): sin era, desde "Hacen mucho".
  {
    id: "caminos",
    nombre: "Caminos de losas",
    era: 0,
    motivo: "orgullo",
    pide: ["orden", "estetica"],
    sitio: "caminos",
    etapas: [{ nombre: "losas", ordenes: ["suelo"] }],
    dias: 10,
    nivel: 2,
    porque: "Vamos y venimos por roca suelta: un camino de losas que una las salas, el fuego y el agua.",
  },
  {
    id: "plaza",
    nombre: "La plaza",
    era: 0,
    motivo: "orgullo",
    pide: ["sociabilidad", "vanidad"],
    sitio: "plaza",
    etapas: [{ nombre: "losas", ordenes: ["suelo"] }],
    dias: 40,
    nivel: 2,
    unaPorEra: true,
    porque: "Nos juntamos alrededor del fuego sobre el barro: una plaza de losas, donde todos pasan.",
  },
  {
    id: "casa",
    nombre: "Una casa de piedra",
    era: 0,
    motivo: "familia",
    pide: ["empatia", "sociabilidad"],
    sitio: "casa",
    etapas: [
      { nombre: "muros", ordenes: ["muro"] },
      { nombre: "losas", ordenes: ["suelo"] },
    ],
    dias: 40,
    nivel: 2,
    porAdultos: 3,
    porque: "Los suyos duermen todos juntos: una casa de piedra cerca del fuego, con su puerta.",
  },
  // Máxima libertad (tramo 7): las grandes, solo en el nivel 3.
  {
    id: "muro_piedra",
    nombre: "El muro de piedra",
    era: 0,
    eraHasta: 0,
    motivo: "miedo",
    pide: ["ansiedad", "valentia"],
    sitio: "muralla",
    etapas: [{ nombre: "muro", ordenes: ["muro"] }],
    dias: 150,
    nivel: 3,
    unaPorEra: true,
    margen: 4,
    paso: 2,
    porque: "Afuera cualquiera llega hasta el fuego: un muro de piedra alrededor, con pasos abiertos.",
  },
  {
    id: "muralla",
    nombre: "La muralla con puertas",
    era: 1,
    motivo: "miedo",
    pide: ["ansiedad", "valentia"],
    sitio: "muralla",
    etapas: [{ nombre: "muralla", ordenes: ["muro"] }],
    dias: 150,
    nivel: 3,
    unaPorEra: true,
    margen: 7,
    paso: 1,
    porque: "El pueblo creció y no se defiende: una muralla que lo rodee, con una puerta por lado.",
  },
  {
    id: "templo",
    nombre: "El templo",
    era: 0,
    motivo: "fe",
    pide: ["piedad"],
    sitio: "templo",
    sala: SalaTipo.Templo,
    etapas: [
      { nombre: "base", ordenes: ["cavar"] },
      { nombre: "cuerpo", ordenes: ["suelo"] },
      { nombre: "terminaciones", ordenes: ["pulir"], saber: "piedra_pulida" },
      { nombre: "grabado", ordenes: ["grabar"], saber: "piedra_pulida" },
    ],
    dias: 150,
    nivel: 3,
    unaPorEra: true,
    porque: "No hay un lugar para lo que creemos: un templo hondo, lejos del ruido de todos los días.",
  },
  // Las que pide alguien con carácter (ocurrencias del tramo 8, `OCURRENCIAS_OBRA_GRANDE`), solo en Máxima libertad.
  {
    id: "torre",
    nombre: "La torre del paso",
    era: 0,
    motivo: "miedo",
    pide: ["valentia"],
    sitio: "hito",
    etapas: [
      { nombre: "torre", ordenes: ["muro"] },
      { nombre: "pie", ordenes: ["suelo"] },
    ],
    dias: 40,
    nivel: 3,
    lado: 2,
    soloPedida: true,
    porque: "Desde abajo no se ve quién viene: una torre de piedra junto al paso, para vigilar.",
  },
  {
    id: "monumento",
    nombre: "El monumento",
    era: 0,
    motivo: "orgullo",
    pide: ["vanidad"],
    sitio: "hito",
    etapas: [
      { nombre: "piedra", ordenes: ["muro"] },
      { nombre: "pie", ordenes: ["suelo"] },
    ],
    dias: 40,
    nivel: 3,
    lado: 1,
    soloPedida: true,
    porque: "Que se acuerden de nosotros: una piedra alta con un pie de losas, donde todos la vean.",
  },
];

export const obraGrandeDef = (id: string): ObraGrandeDef | undefined => OBRAS_GRANDES.find((d) => d.id === id);

/** Textos del motor (la carta, la barra, la tarjeta y la crónica). Límites: barra en una línea, causa ≤ 120. */
export const OBRA_LARGA = {
  carta: {
    titulo: "¿En qué ponemos las manos libres?",
    texto: (n: number) =>
      `No falta nada urgente y sobran manos. ${n === 1 ? "Hay una obra" : `Hay ${n} obras`} que alguien quiere empezar esta estación. Si no eliges, eligen ellos.`,
    opcion: (nombre: string, quien: string, mas: number) => `${nombre}: la quiere ${quien}${mas > 0 ? ` y ${mas === 1 ? "uno más" : `${mas} más`}` : ""}`,
    causa: "Cada estación, lo que sobra de manos va a una obra larga que la colonia propone.",
  },
  cantera: (nombre: string) => `${nombre} pide piedra que sobre: una cantera chica.`,
  elegida: (nombre: string) => `Esta estación las manos libres van primero a: ${nombre}.`,
  empiezan: (nombre: string, quien: string, porque: string) => `Empiezan ${nombre.charAt(0).toLowerCase()}${nombre.slice(1)} (la pidió ${quien}): ${porque.charAt(0).toLowerCase()}${porque.slice(1)}`,
  etapa: (nombre: string, etapa: string) => `${nombre}: terminaron ${etapa === "base" ? "la base" : `la etapa de ${etapa}`}.`,
  /** Tramo 7: las de Máxima libertad eligen solas (sin carta) y avisan un día antes. */
  eligen: (nombre: string, quien: string) => `Eligieron solos: esta estación las manos libres van primero a ${nombre.charAt(0).toLowerCase()}${nombre.slice(1)} (la quiere ${quien}).`,
  manana: (nombre: string, quien: string, porque: string) => `Mañana empiezan ${nombre.charAt(0).toLowerCase()}${nombre.slice(1)} (la quiere ${quien}): ${porque.charAt(0).toLowerCase()}${porque.slice(1)}`,
  terminada: (nombre: string, lengua: string) => `Terminaron ${nombre.charAt(0).toLowerCase()}${nombre.slice(1)}${lengua ? `; la llaman «${lengua}»` : ""}.`,
  cerrada: (nombre: string, por: string) => `Dejan ${nombre.charAt(0).toLowerCase()}${nombre.slice(1)}: ${por}.`,
  por: {
    piedra: "no queda piedra que sobre",
    llegan: "en 3 días nadie pudo avanzarla",
    quitada: "la quitaste",
    sitio: "ya no hay dónde hacerla",
    cava: "la sala no se pudo cavar",
    encierra: "el muro dejaría a alguien sin salida",
  },
  cronica: (nombre: string, lengua: string, quien: string) => `La colonia terminó ${nombre.charAt(0).toLowerCase()}${nombre.slice(1)}${lengua ? `, «${lengua}»` : ""}, que había pedido ${quien}.`,
  tarjeta: {
    titulo: (nombre: string) => `🧱 ${nombre}`,
    para: "Para todos",
    texto: "Obra larga: la colonia la hace sola con las manos que sobran. ✕ Quitar la cierra (lo hecho queda) y ⊘ No aquí veda el lugar.",
    causa: (quien: string, porque: string) => `La pidió ${quien}: ${porque.charAt(0).toLowerCase()}${porque.slice(1)}`,
    cuando: (etapa: number, de: number, nombre: string, pct: number) => `Etapa ${etapa} de ${de} (${nombre}): ${pct} % hecho.`,
    espera: "Espera: la comida y el agua van primero.",
    manana: "Lo punteado es el plano: mañana empiezan.",
    libertad: "Obra grande: la colonia la eligió y la hace sola (Máxima libertad). ✕ Quitar la cierra (lo hecho queda) y ⊘ No aquí veda el lugar.",
  },
};
