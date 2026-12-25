/**
 * El catálogo de las obras grandes (autonomía, tramo 6 "La obra larga"; diseño "Enanos que trabajan solos
 * (autonomía)" de docs/diseno.md; decisión "Autonomía, tramo 6" en docs/decisiones.md). Son DATOS: el ejecutor común
 * (src/core/systems/obras-grandes.ts) no sabe de ninguna obra en particular, lee esta lista y llama a lo que ya existe.
 *
 * CONTRATO (para el tramo 7, Máxima libertad, y los que sigan):
 *  - Agregar una obra es agregar una entrada a `OBRAS_GRANDES` (al final: el índice no se guarda, se guarda el `id`).
 *  - `nivel` es el valor de "¿Cuánto hacen solos?" desde el que entra: 2 (`Autonomia.Mucho`) es la obra larga; el
 *    tramo 7 suma el valor 3 (Máxima libertad) al final de `Autonomia` y sus entradas llevan `nivel: 3`.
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
export type QuienPide = readonly ("estetica" | "imaginacion" | "vanidad" | "ambicion" | "curiosidad" | "aventura" | "orden" | "piedad" | "valentia")[];

/** Órdenes que sabe ejecutar el motor (claves de `ORDENES` de systems/obras-grandes.ts). */
export type OrdenObra = "cavar" | "columna" | "suelo" | "pulir" | "grabar";

/** Reglas de sitio que sabe evaluar el motor (claves de `SITIOS`). */
export type SitioObra = "salas" | "pie_bajada" | "frente";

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
}

/** Peso por casilla de cada orden (cuánto del costo se lleva una casilla); cavar va aparte (su ritmo de siempre). */
export const PESO_ORDEN: Readonly<Record<OrdenObra, number>> = { cavar: 0, columna: 3, suelo: 1, pulir: 1, grabar: 2 };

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
    dias: 40,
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
  terminada: (nombre: string, lengua: string) => `Terminaron ${nombre.charAt(0).toLowerCase()}${nombre.slice(1)}${lengua ? `; la llaman «${lengua}»` : ""}.`,
  cerrada: (nombre: string, por: string) => `Dejan ${nombre.charAt(0).toLowerCase()}${nombre.slice(1)}: ${por}.`,
  por: {
    piedra: "no queda piedra que sobre",
    llegan: "en 3 días nadie pudo avanzarla",
    quitada: "la quitaste",
    sitio: "ya no hay dónde hacerla",
    cava: "la sala no se pudo cavar",
  },
  cronica: (nombre: string, lengua: string, quien: string) => `La colonia terminó ${nombre.charAt(0).toLowerCase()}${nombre.slice(1)}${lengua ? `, «${lengua}»` : ""}, que había pedido ${quien}.`,
  tarjeta: {
    titulo: (nombre: string) => `🧱 ${nombre}`,
    para: "Para todos",
    texto: "Obra larga: la colonia la hace sola con las manos que sobran. ✕ Quitar la cierra (lo hecho queda) y ⊘ No aquí veda el lugar.",
    causa: (quien: string, porque: string) => `La pidió ${quien}: ${porque.charAt(0).toLowerCase()}${porque.slice(1)}`,
    cuando: (etapa: number, de: number, nombre: string, pct: number) => `Etapa ${etapa} de ${de} (${nombre}): ${pct} % hecho.`,
    espera: "Espera: la comida y el agua van primero.",
  },
};
