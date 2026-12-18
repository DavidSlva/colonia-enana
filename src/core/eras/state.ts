/**
 * Estado guardado de las eras (bloque ERAS_BLOB de sim.saveHooks, entra en stateHash). Todo entero, en JSON.
 * Si cambia el formato, sube ERAS_FORMAT: una partida con otro formato empieza un estado nuevo en la era guardada (con
 * su historial) y los medidores vuelven a medirse desde ese día (AUD5-12).
 */
import { LoadError, NEWER_SAVE } from "../save";
export const ERAS_FORMAT = 1;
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
    if (o.f !== ERAS_FORMAT) {
      // Otro formato: se conserva lo que no depende de él (era e historial) y lo demás empieza de cero.
      if (Number.isInteger(o.era) && (o.era as number) >= 0 && (o.era as number) <= ERA_MAX) s.era = o.era as number;
      if (Array.isArray(o.history))
        s.history = (o.history as unknown[]).filter((h): h is { t: number; x: string } => !!h && typeof (h as { t: unknown }).t === "number" && typeof (h as { x: unknown }).x === "string");
      return s;
    }
    const self = s as unknown as Record<string, unknown>;
    for (const k of Object.keys(self)) {
      if (!(k in o)) continue;
      const v = o[k];
      if (typeof self[k] === "number" && (typeof v !== "number" || !Number.isFinite(v))) throw new Error(`Bloque de eras dañado (${k}).`);
      self[k] = v;
    }
    if (!Array.isArray(s.history) || !Array.isArray(s.trUsed)) throw new Error("Bloque de eras incompleto.");
    return s;
  }
}

