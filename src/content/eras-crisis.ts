/**
 * Eras jugables (2026-12-25, rama `eras-jugables`): cómo se escriben las crisis del paso de las eras 4 a 9 sin repetir
 * a mano lo que ya dice cada opción. Una crisis es un dato (`CrisisDef`): sus tres opciones nombran su bandera, los
 * días y lo que pesa en cada medidor; `armarCrisis` arma de ahí la plantilla del motor de eventos (la misma forma que
 * las `era3_crisis_*` del Bronce jugable), los `MODIFICADORES`, la etapa (`CRISIS_ETAPA`) y su gravedad (lo que lee
 * `crisisSeverity` de src/core/eras/index.ts). Lo que la forma rompe a mitad del paso va en `CaosDef` (el texto de
 * `CAOS_TX` y quién se va). Solo datos y funciones puras; las listas viven en src/content/eras.ts (eras 4 a 6) y
 * src/content/eras-industria.ts (eras 7 a 9). Los ids se guardan en partidas: no se renombran.
 */
import type { Efecto, EventoPlantilla, Oficio } from "./types";
import type { Medidor } from "../core/saber/api";
import type { RawState } from "../core/eras/meters";
import type { MetasEra, Modificador } from "./eras";

/** Lo que pesa una opción en un medidor: [medidor, valor, etiqueta]. */
export type Mod = readonly [Medidor, number, string];

export interface OpcionCrisis {
  texto: string;
  /** La bandera que pone (con sus días) y lo que pesa mientras dura. */
  bandera: string;
  dias: number;
  mods: readonly Mod[];
  /** Otros efectos (recurso, ánimo, pausa, tensión…). */
  mas?: readonly Efecto[];
  resultado: string;
  /** En pasado (la crónica). */
  cronica: string;
}

/** Quién es {a} en la carta: el más hábil en un oficio, el más viejo o el más joven. */
export type ActorCrisis = { elegir: "mas_habil"; oficio: Oficio } | { elegir: "mas_viejo" } | { elegir: "mas_joven" };

export interface CrisisDef {
  id: string;
  /** Etapa (1..3) en la que encaja mejor: el comienzo material, la tensión social, el choque de costumbres. */
  etapa: 1 | 2 | 3;
  actor: ActorCrisis;
  titulo: string;
  texto: string;
  causa: string;
  cronica: string;
  opciones: readonly [OpcionCrisis, OpcionCrisis, OpcionCrisis];
  /** Cuánto aprieta según el estado (0..60 después de acotar). */
  grave: (r: RawState, g: MetasEra) => number;
}

/** Lo que una forma rompe a mitad del paso: los textos de `CAOS_TX` y quién se va. */
export interface CaosDef {
  aviso: (n: string) => string;
  /** Termina en "se fue" o "se fueron" (en calmo, el aviso lo cambia por ": murmuran"). */
  titulo: string;
  texto: (n: string, clan: string) => string;
  causa: string;
  quien: ActorCrisis;
}

export interface CrisisArmadas {
  plantillas: EventoPlantilla[];
  modificadores: Modificador[];
  etapas: Record<string, number>;
  gravedad: Record<string, (r: RawState, g: MetasEra) => number>;
}

/** Arma las plantillas de un paso: `era` es el índice de `ERAS` de la era a la que se va (el número de era del director en la transición). */
export function armarCrisis(defs: readonly CrisisDef[], era: number): CrisisArmadas {
  const out: CrisisArmadas = { plantillas: [], modificadores: [], etapas: {}, gravedad: {} };
  for (const c of defs) {
    const a = c.actor;
    out.plantillas.push({
      id: c.id,
      familia: "social",
      gravedad: "mala",
      eras: [era],
      peso: 1,
      soloEncadenado: true,
      condiciones: [],
      enfriamiento: 0,
      costo: 0,
      importancia: 2,
      actores: [a.elegir === "mas_habil" ? { rol: "a", filtro: { disponible: false }, elegir: "mas_habil", oficioClave: a.oficio } : { rol: "a", filtro: { disponible: false }, elegir: a.elegir }],
      titulo: c.titulo,
      texto: c.texto,
      causa: c.causa,
      cronica: c.cronica,
      opciones: c.opciones.map((o) => ({
        texto: o.texto,
        efectos: [...(o.mas ?? []), { tipo: "bandera", nombre: o.bandera, valor: true, dias: o.dias }],
        resultado: o.resultado,
        cronica: o.cronica,
      })),
    });
    for (const o of c.opciones) for (const [medidor, valor, etiqueta] of o.mods) out.modificadores.push({ bandera: o.bandera, medidor, valor, etiqueta });
    out.etapas[c.id] = c.etapa;
    out.gravedad[c.id] = c.grave;
  }
  return out;
}

/** Acota la gravedad (0..60) como `crisisSeverity`. */
export const lim = (v: number): number => Math.max(0, Math.min(60, Math.floor(v)));
/** Días de comida guardada por enano que faltan para la meta de la era, de 0 a `peso`. */
export const faltaComida = (r: RawState, g: MetasEra, peso: number): number => Math.max(0, ((g.diasComida - r.food / Math.max(1, r.pop)) * peso) / Math.max(1, g.diasComida));
