/**
 * Fase 11, tramo 11d: barrios y servicios (la ciudad como unidad). Textos y tablas; el núcleo está en
 * src/core/barrios/; el contrato en src/core/industria/api.ts (BARRIO_LADO, SERVICIOS, `servicioLlega`, `BarriosHook`);
 * la fila 11d de "Fase 11: tramos paralelos y sus contratos" en docs/diseno.md; la decisión "Fase 11, tramo 11d:
 * barrios y servicios" en docs/decisiones.md. Ids y orden se guardan: agregar al final. Textos propios. Topes: título 32,
 * texto 230, causa 120, opción 40 (LIMITES de content/types.ts).
 */
import type { Servicio, UsoBarrio } from "../core/industria/api";

/** Los saberes de este tramo (los que da una partida armada y los que abren el módulo). */
export const SABERES_BARRIOS = ["plano_ciudad", "fabrica"] as const;

/** Usos de un barrio, en el orden en que se guardan (índice en el bloque). */
export const USOS_BARRIO: readonly UsoBarrio[] = ["vivienda", "talleres", "almacenes", "fabricas", "mixto"];

/** Lo que pesa en el plan de la ciudad cada destino de obra (dormir, trabajar, guardar, comer). */
export type DestinoBarrio = "dormir" | "trabajar" | "guardar" | "comer";

export interface UsoDef {
  nombre: string;
  icono: string;
  /** Color de la lente de la ciudad (0xRRGGBB). */
  color: number;
  ayuda: string;
  /**
   * Puntos que el plan de la ciudad suma o resta al sitio de lo que se pone solo en el barrio. Dormir donde el plan no
   * lo quiere resta −400: más que todo lo que puede sumar una cama (fuego, abrigo, bajo tierra, cerca del ancla), así que
   * solo se duerme ahí si no queda ningún otro sitio (el plan decide; la colonia no queda sin cama).
   */
  puntos: Readonly<Record<DestinoBarrio, number>>;
  /** Los servicios que el barrio echa de menos si le faltan ("lo que falta en el barrio"). */
  pide: readonly Servicio[];
}

export const USO_DEF: Readonly<Record<UsoBarrio, UsoDef>> = {
  vivienda: { nombre: "Vivienda", icono: "🏠", color: 0x6a8fc0, ayuda: "Aquí se duerme y se cría", puntos: { dormir: 60, comer: 20, trabajar: -60, guardar: 0 }, pide: ["agua", "calor", "curar", "escuela", "orden", "luz"] },
  talleres: { nombre: "Talleres", icono: "⚒", color: 0xa0784a, ayuda: "Bancos y oficios; nadie duerme entre virutas", puntos: { dormir: -400, comer: 0, trabajar: 60, guardar: 0 }, pide: ["agua", "orden", "luz"] },
  almacenes: { nombre: "Almacenes", icono: "🏺", color: 0xb0a060, ayuda: "Estantes y vasijas: lo que se guarda", puntos: { dormir: -400, comer: 0, trabajar: -30, guardar: 60 }, pide: ["orden"] },
  fabricas: { nombre: "Fábricas", icono: "🏭", color: 0x8a5a5a, ayuda: "Casas de muchas manos, con su humo y su ruido", puntos: { dormir: -400, comer: 0, trabajar: 40, guardar: 0 }, pide: ["agua", "curar", "orden", "luz"] },
  mixto: { nombre: "Mixto", icono: "◈", color: 0x8a9a7a, ayuda: "Un poco de todo, como siempre", puntos: { dormir: 20, comer: 20, trabajar: 20, guardar: 20 }, pide: ["agua", "curar", "orden"] },
};

/** Cómo se nombra cada servicio en la tarjeta. */
export const SERVICIO_NOMBRE: Readonly<Record<Servicio, string>> = {
  agua: "agua de la fuente",
  luz: "luz",
  calor: "un fuego que caliente",
  curar: "dónde curar",
  escuela: "escuela",
  orden: "guardia",
};

/** Las obras de este tramo (objetos 105 a 107), en el orden en que se guardan. */
export const OBRAS_BARRIO = ["fuente", "escuela", "fabrica"] as const;
export type ObraBarrioK = (typeof OBRAS_BARRIO)[number];

export const OBRA_BARRIO: Readonly<Record<ObraBarrioK, { nombre: string; piedra: number; ticks: number; primera: string; cronica: string }>> = {
  fuente: { nombre: "Fuente pública", piedra: 20, ticks: 900, primera: "El agua corre en la fuente del barrio", cronica: "{n} terminó la fuente del {b}: el agua llegó a la plaza." },
  escuela: { nombre: "Escuela", piedra: 30, ticks: 1200, primera: "Los niños del barrio entran a la escuela", cronica: "{n} terminó la escuela del {b}; los niños ya no aprenden solo en la galería." },
  fabrica: { nombre: "Fábrica", piedra: 60, ticks: 2400, primera: "Sonó el primer silbato", cronica: "Sonó el primer silbato en el {b}: la fábrica abrió sus puertas." },
};

/** Las formas de la era 7 que cambian a la fábrica (ids de `PASOS_INDUSTRIA.vapor.formas`). */
export const FORMA_PATRONES = "vapor_patrones", FORMA_GREMIOS = "vapor_gremios", FORMA_COMUN = "vapor_comun";
/** % de lo que rinde la fábrica según la forma (patrones +30 %, gremios −20 %). */
export const FABRICA_PCT: Readonly<Record<string, number>> = { [FORMA_PATRONES]: 130, [FORMA_GREMIOS]: 80, [FORMA_COMUN]: 100 };

/** Lo que pide el patrón (o el gremio, o la junta) según la forma: cada pedido dice lo que cuesta. */
export const PEDIDOS = ["turno", "manos", "pan", "ajuste", "junta"] as const;
export type PedidoK = (typeof PEDIDOS)[number];
export const PEDIDOS_DE_FORMA: Readonly<Record<string, readonly PedidoK[]>> = {
  [FORMA_PATRONES]: ["turno", "manos", "pan"],
  [FORMA_GREMIOS]: ["ajuste", "manos"],
  [FORMA_COMUN]: ["junta", "turno"],
};

const pl = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

export const BARRIOS_TXT = {
  /** "Barrio Durvak (el Fuego Hondo)". */
  nombre: (w: string) => `Barrio ${w}`,
  tarjeta: {
    titulo: (w: string) => `Barrio ${w}`,
    dice: (es: string) => `En la lengua: ${es}`,
    uso: (u: string, p: number) => `${u} · prioridad ${p}`,
    tiene: (s: string) => `Tiene: ${s}`,
    falta: (s: string) => `Le falta: ${s}`,
    nadaFalta: "No le falta nada de lo que pide su uso",
    gente: (n: number) => `Duermen aquí: ${pl(n, "enano", "enanos")}`,
    fabrica: (manos: number, hoy: number, causa: string) => `Fábrica: ${pl(manos, "mano", "manos")}, ${pl(hoy, "pieza", "piezas")} por día (${causa})`,
  },
  no: {
    noSabe: "Nadie sabe trazar la ciudad todavía",
    fuera: "Fuera del mapa",
    grande: (l: number) => `Un barrio mide como mucho ${l} por ${l}`,
    chico: "Un barrio mide al menos 4 por 4",
    pisa: "Ahí ya hay otro barrio",
    tope: (n: number) => `Ya hay ${n} barrios: quita uno antes`,
    noHay: "Ese barrio ya no existe",
    piedra: (n: number) => `Falta piedra: hacen falta ${n}`,
    sinLugar: "No hay suelo libre en el barrio para levantarla",
  },
  dicho: {
    trazado: (w: string, u: string) => `Se trazó el Barrio ${w}, de ${u.toLowerCase()}.`,
    quitado: (w: string) => `El Barrio ${w} ya no está en el plan; lo hecho queda.`,
    hecha: (n: string, k: string) => `${n} terminó la ${k.toLowerCase()}.`,
    fantasmaQuitado: (k: string) => `Se quitó la ${k.toLowerCase()} que iban a levantar.`,
  },
  cartas: {
    fuente: {
      titulo: "Una fuente para el barrio",
      texto: (w: string, n: number, p: number) => `En el Barrio ${w} duermen ${n} y no hay fuente: van lejos por agua. Proponen levantar una fuente pública en la plaza (${p} de piedra).`,
      causa: (w: string) => `El Barrio ${w} no tiene agua de la fuente a su alcance`,
      si: "Sí, levantarla",
      no: "Ahora no",
    },
    escuela: {
      titulo: "Una escuela para los niños",
      texto: (w: string, n: number, p: number) => `En el Barrio ${w} hay ${n} niños y ninguna escuela cerca. Proponen levantar una (${p} de piedra): aprenderán leyendo, no solo mirando.`,
      causa: (w: string) => `El Barrio ${w} tiene niños y ninguna escuela a su alcance`,
      si: "Sí, levantarla",
      no: "Ahora no",
    },
    fabrica: {
      titulo: "Piden una fábrica",
      texto: (quien: string, w: string, p: number, pct: number, vapor: boolean) =>
        `${quien} pide levantar una fábrica en el Barrio ${w}: muchas manos al ritmo de una máquina (${p} de piedra). Rendirá al ${pct} %${vapor ? "" : "; sin vapor, a pulso, la mitad"}.`,
      causa: (w: string) => `El Barrio ${w} es de fábricas y no tiene ninguna`,
      si: "Sí, que la levanten",
      no: "No",
    },
    pedido: {
      titulo: (k: PedidoK) => (k === "junta" ? "La fábrica pide junta" : k === "ajuste" ? "El gremio pide ajustar la máquina" : "El patrón pide"),
      texto: (k: PedidoK, quien: string, w: string, costo: string) => `${PEDIDO_TXT[k].pide(quien, w)} Cuesta: ${costo}`,
      causa: (k: PedidoK, w: string) => `La fábrica del Barrio ${w} quiere ${PEDIDO_TXT[k].quiere}`,
      si: "Sí",
      no: "No",
    },
  },
  /** El hecho para los sucesos raros y la crónica (`publicarIndustria`, prefijo "ind:"). */
  sinServicio: (w: string, s: string) => `El Barrio ${w} no tiene ${s}`,
  patron: (k: PedidoK, w: string) => `La fábrica del Barrio ${w} pidió ${PEDIDO_TXT[k].quiere}`,
  cronicaBarrio: (w: string, es: string, u: string) => `Se trazó la ciudad: el Barrio ${w} (${es}), de ${u.toLowerCase()}.`,
  primeraBarrio: (w: string) => `Se trazó la ciudad: el Barrio ${w}`,
  plan: (w: string, u: string) => `Según el plan de la ciudad: Barrio ${w}, de ${u.toLowerCase()}`,
  causaFabrica: { vapor: "con vapor", pulso: "a pulso, sin vapor", turno: "turno largo", junta: "parada por la junta" },
} as const;

/** Cada pedido: lo que dice, lo que quiere y lo que cuesta (para la carta). */
export const PEDIDO_TXT: Readonly<Record<PedidoK, { pide: (quien: string, w: string) => string; quiere: string; costo: (n: number) => string }>> = {
  turno: { pide: (q, w) => `${q} quiere alargar el turno en la fábrica del Barrio ${w}: un 30 % más de piezas.`, quiere: "un turno largo", costo: (n) => `la fábrica come ${n} raciones más por día esta estación.` },
  manos: { pide: (q, w) => `${q} quiere seis manos más para la fábrica del Barrio ${w}.`, quiere: "más manos", costo: (n) => `${n} raciones por día que esas manos ya no juntan.` },
  pan: { pide: (q, w) => `${q} quiere bajar el pan de los que trabajan en la fábrica del Barrio ${w}.`, quiere: "bajar el pan", costo: (n) => `${n} con el estómago medio vacío y de mal humor; se ahorra comida.` },
  ajuste: { pide: (q, w) => `El gremio, por boca de ${q}, quiere ajustar la máquina del Barrio ${w}: rendirá un 10 % más para siempre.`, quiere: "ajustar la máquina", costo: (n) => `${n} de piedra.` },
  junta: { pide: (q, w) => `${q} llama a junta: ¿se agranda la fábrica del Barrio ${w} con seis manos más?`, quiere: "una junta", costo: (n) => `la fábrica para ${n} días mientras se decide.` },
};
