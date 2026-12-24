/**
 * Estado guardado de las eras (bloque ERAS_BLOB de sim.saveHooks, entra en stateHash). Todo entero, en JSON.
 * Si cambia el formato, sube ERAS_FORMAT: una partida con otro formato empieza un estado nuevo en la era guardada (con
 * su historial) y los medidores vuelven a medirse desde ese día (AUD5-12).
 */
import { LoadError, NEWER_SAVE } from "../save";
/**
 * 2 (24 de diciembre de 2026, el paso de era con sentido): hechos, fuego, la pregunta, "Todavía no", la forma elegida
 * y las formas de cada era. Un bloque del formato 1 carga entero (lo nuevo empieza vacío) y, si ya estaba en el
 * Asentamiento, recibe la forma por defecto (`FORMA_POR_DEFECTO`, la pone el módulo con `migrada`).
 */
export const ERAS_FORMAT = 2;
export const NEVER = -1_000_000_000;
/** Índice más alto de era (ERAS en saber/api.ts tiene tres). */
const ERA_MAX = 2;

export class ErasState {
  /** Índice en ERAS (0 = Piedra Viva). */
  era = 0;
  /** EraFase: 0 estable, 1 transición, 2 retroceso. */
  phase = 0;
  /** Último día procesado (1 = primero). */
  lastDay = 0;
  /** Días seguidos con todos los medidores sobre el umbral. */
  sustain = 0;
  /** Tick desde el que se puede volver a intentar la transición (tras un fracaso). */
  coolUntil = NEVER;
  /** Última carta de "medidores en alto" y de "el cambio flaquea" (para no repetirlas si oscilan). */
  umbralCardAt = NEVER;
  weakCardAt = NEVER;

  // --- Transición ---
  trStart = NEVER;
  /** Etapa de crisis en curso (0 = ninguna todavía, 1..3). */
  trStage = 0;
  /** Crisis ya disparadas (bit por etapa) y sus ids. */
  trFired = 0;
  trUsed: string[] = [];
  /** Días seguidos con algún medidor bajo el umbral (durante la transición) y si ya se avisó. */
  trWeak = 0;
  trWarned = 0;
  /** Suma y días de estabilidad durante la transición (promedio para el legado). */
  trStabSum = 0;
  trDays = 0;
  /** Saber perdido (counts().lost) y valor del medidor de conocimiento al empezar. */
  trLost0 = 0;
  trKnow0 = 0;

  // --- Retroceso ---
  /** Días seguidos con algún medidor bajo el piso; si ya se avisó. */
  below = 0;
  belowWarned = 0;
  retroStart = NEVER;
  /** Días seguidos sobre el piso durante la cuenta atrás; aviso de la mitad dado. */
  retroOk = 0;
  retroHalf = 0;
  /** Días de más (o de menos) de cuenta atrás que da el legado de esta era. */
  grace = 0;

  /** Legado de la última transición: 0 ninguno, 1 dorada, 2 normal, 3 oscura; y su frase. */
  legacy = 0;
  legacyText = "";
  /** Historial corto: tick y texto. */
  history: { t: number; x: string }[] = [];

  // --- El paso de era con sentido (FORMAT 2). `sustain` y `umbralCardAt` quedan del formato 1 y ya no se usan. ---
  /** Ids de las pruebas de la era siguiente ya cumplidas (quedan: son hechos). */
  hechos: string[] = [];
  /** Hoguera que se mide para "el fuego en el mismo lugar" (casilla o -1) y días encendida. */
  fuegoPos = -1;
  fuegoDias = 0;
  /** Carta de la pregunta abierta (id de la carta, -1 si no hay) y tick en que se hizo. */
  pideCard = -1;
  pideAt = NEVER;
  /** Persona que pidió el paso (-1). */
  pideQuien = -1;
  /** Veces que se dijo "Todavía no"; desde cuándo; cuándo se vuelve a preguntar; cuándo se paga el próximo precio y si ya se avisó. */
  noVeces = 0;
  noDesde = NEVER;
  noProx = NEVER;
  noPrecio = NEVER;
  noAviso = 0;
  /** Persona que avisó que se iría (calmo) o -1. */
  noQuien = -1;
  /** Escalones de armas que ganaron los clanes vecinos que se asentaron sin nosotros. */
  vecinos = 0;
  /** Forma elegida para el paso en curso ("" si no hay). */
  elegida = "";
  /** Lo que rompe la forma a mitad del paso: 0 nada, 1 avisado (calmo), 2 hecho; y quiénes (personas). */
  caos = 0;
  caosQuien: number[] = [];
  /** Jóvenes que se fueron por "Todavía no" (tope PRECIO_NO.seVanTope). */
  seVan = 0;
  /** Adultos en el mapa al empezar el paso (si quedan menos del PASO_PARTE_PCT %, el clan se partió). */
  trAdultos = 0;
  /** Forma de cada era alcanzada (índice = era; la Piedra Viva no tiene: ""). */
  formas: string[] = [""];
  /** 1 si vino de un bloque sin formas y hay que contarlo en la historia al primer día. */
  migrada = 0;

  serialize(): ArrayBuffer {
    const o: Record<string, unknown> = { f: ERAS_FORMAT };
    for (const k of Object.keys(this)) o[k] = (this as unknown as Record<string, unknown>)[k];
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  /** Lee un bloque guardado. Lanza Error si está dañado; con otro formato, un estado nuevo en la era guardada. */
  static deserialize(buf: ArrayBuffer): ErasState {
    let o: Record<string, unknown>;
    try {
      o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    } catch {
      throw new Error("Bloque de eras dañado.");
    }
    if (!o || typeof o !== "object") throw new Error("Bloque de eras dañado.");
    if (typeof o.f === "number" && o.f > ERAS_FORMAT) throw new LoadError(NEWER_SAVE, `eras: formato ${o.f}, este usa el ${ERAS_FORMAT}`);
    const s = new ErasState();
    // El formato 1 es el 2 sin lo del paso con sentido: se lee entero y lo nuevo queda vacío.
    if (o.f !== ERAS_FORMAT && o.f !== 1) {
      // Otro formato: se conserva lo que no depende de él (era e historial) y lo demás empieza de cero.
      if (Number.isInteger(o.era) && (o.era as number) >= 0 && (o.era as number) <= ERA_MAX) s.era = o.era as number;
      if (Array.isArray(o.history))
        s.history = (o.history as unknown[]).filter((h): h is { t: number; x: string } => !!h && typeof (h as { t: unknown }).t === "number" && typeof (h as { x: unknown }).x === "string");
      s.migrar();
      return s;
    }
    const self = s as unknown as Record<string, unknown>;
    for (const k of Object.keys(self)) {
      if (!(k in o)) continue;
      const v = o[k];
      if (typeof self[k] === "number" && (typeof v !== "number" || !Number.isFinite(v))) throw new Error(`Bloque de eras dañado (${k}).`);
      self[k] = v;
    }
    if (!Array.isArray(s.history) || !Array.isArray(s.trUsed) || !Array.isArray(s.hechos) || !Array.isArray(s.formas) || !Array.isArray(s.caosQuien))
      throw new Error("Bloque de eras incompleto.");
    if (typeof s.elegida !== "string") throw new Error("Bloque de eras dañado (elegida).");
    if (o.f === 1) s.migrar();
    return s;
  }

  /** Bloque sin formas (formato 1 o anterior): la era alcanzada recibe su forma por defecto al primer día. */
  migrar(): void {
    if (this.formas.length < this.era + 1) {
      while (this.formas.length < this.era + 1) this.formas.push("");
      if (this.era > 0) this.migrada = 1;
    }
  }
}

