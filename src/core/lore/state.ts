/**
 * Estado guardado de la tradición oral y los espíritus (bloque "tradicion" de sim.saveHooks).
 *
 * Todo es entero o texto y se serializa como JSON. Los mapas se guardan como listas de pares en orden
 * de inserción. Si cambia el formato, sube LORE_FORMAT (las partidas con otro formato no cargan).
 */
export const LORE_FORMAT = 1;

/** Espíritu de la roca (generado por semilla). */
export interface Spirit {
  /** Nombre. */
  n: string;
  /** Epíteto ("la Madre de las Vetas"). */
  ep: string;
  /** Cómo lo imaginan. */
  fo: string;
  /** Mito de origen (gramática). */
  mi: string;
  /** Esferas (índices de ESFERAS); la primera es la principal. */
  es: number[];
  /** Temperamento (índice de TEMPERAMENTOS). */
  te: number;
  /** Favor que la colonia le atribuye, -100..100. Solo creencia: no cambia el mundo. */
  fa: number;
  /** Señales leídas hasta hoy. */
  se: number;
  /** Última señal: id del evento y tick (-1 = ninguna). */
  ue: string;
  ut: number;
}

/** Relato de la tradición oral. */
export interface Story {
  id: number;
  /** Id del hecho de origen (plantilla de evento, hito, "muerte" o "mito"). */
  e: string;
  /** Familia del hecho de origen (o "muerte", "hito", "mito"). */
  fam: string;
  /** Tick del hecho. */
  t: number;
  /** Texto original (línea de crónica). */
  x: string;
  /** Título. */
  ti: string;
  /** Tono (índice de TONOS). */
  to: number;
  /** Importancia 2..3. */
  i: number;
  /** Espíritu al que se atribuye cuando se confunde. */
  s: number;
  /** Protagonistas. */
  p: number[];
  /** Quiénes lo saben (personas vivas) y con qué fidelidad cada uno (0..100), en paralelo. */
  k: number[];
  f: number[];
  /** Veces contado. */
  n: number;
  /** Valor que enseña (índice de VALUES, -1 = todavía ninguno) y cuántas veces empujó la cultura. */
  v: number;
  c: number;
  /** 1 = nació como mito (no se deforma: ya es mito). */
  m: number;
  /** Última vez que alguien lo contó (tick). */
  u: number;
  /** Fase 6d (sucesos raros): el mito propio en que se vuelve (si falta, el del tono). */
  my?: string;
  /**
   * Fase 8d: 1 = relato de antes de la colonia (el de los antepasados). Usa su propio flujo de azar
   * ("antepasados"), tiene id 0 y no cuenta para el tope de relatos: así no mueve el azar de la tradición.
   */
  a?: 1;
}

export class LoreState {
  spirits: Spirit[] = [];
  stories: Story[] = [];
  nextStory = 1;
  /** Relatos perdidos (nadie los recuerda) y los títulos de los últimos. */
  lost = 0;
  lostTitles: string[] = [];
  /** Devoción guardada (0..100) por persona; sin entrada vale la de base (rasgos y valores). */
  devotion = new Map<number, number>();
  /** Muertes de EventsState.deaths ya convertidas en relato (cuántas, en orden de inserción). */
  deathsSeen = 0;
  /** Último día procesado (1 = primero). */
  lastDay = 1;

  serialize(): ArrayBuffer {
    const o = {
      f: LORE_FORMAT,
      spirits: this.spirits,
      stories: this.stories,
      nextStory: this.nextStory,
      lost: this.lost,
      lostTitles: this.lostTitles,
      devotion: [...this.devotion],
      deathsSeen: this.deathsSeen,
      lastDay: this.lastDay,
    };
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  /** Lee un bloque guardado. Lanza Error si está dañado o es de otro formato. */
  static deserialize(buf: ArrayBuffer): LoreState {
    let o: Record<string, unknown>;
    try {
      o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    } catch {
      throw new Error("Bloque de tradición dañado.");
    }
    if (!o || o.f !== LORE_FORMAT) throw new Error(`Bloque de tradición de otro formato (${String(o?.f)}).`);
    if (!Array.isArray(o.spirits) || !Array.isArray(o.stories)) throw new Error("Bloque de tradición incompleto.");
    const s = new LoreState();
    const self = s as unknown as Record<string, unknown>;
    for (const k of Object.keys(o)) {
      if (k === "f") continue;
      const cur = self[k];
      if (cur instanceof Map) self[k] = new Map(o[k] as [unknown, unknown][]);
      else if (k in self) self[k] = o[k];
    }
    return s;
  }
}
