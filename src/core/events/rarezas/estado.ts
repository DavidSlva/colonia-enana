/**
 * Estado guardado de los sucesos raros (bloque "rarezas", JSON en enteros). Mapas como listas de pares en orden de
 * inserción, como el bloque "eventos". Si cambia el formato, sube RAREZAS_FORMAT: un bloque de otro formato empieza de
 * cero (la partida carga igual). Pesa menos de 4 KB en una colonia normal (unos 80 sucesos por siglo).
 */
export const RAREZAS_FORMAT = 1;
export const RAREZAS_BLOB = "rarezas";
const NEVER = -1_000_000_000;

/** Suceso en señal: espera su desenlace. */
export interface Activo {
  /** Detonante. */
  d: string;
  /** Tick de la señal y del desenlace. */
  t0: number;
  t1: number;
  /** Casilla del lugar (-1 = ninguna). */
  l: number;
  /** Personas por rol (a, b, c; -1 = ninguna). */
  a: number[];
  /** Carta de la señal y respuesta (-1 = nadie respondió todavía, 0 = prudente, 1 = nada). */
  card: number;
  r: number;
  /** Variables de texto ya resueltas (nivel, animal, edad…). */
  v: Record<string, string>;
  /** Cláusulas del "¿Por qué?" de la señal (verdaderas al empezar) y la probabilidad por año (en millonésimas). */
  w: string[];
  pm: number;
}

/** Carta de desenlace con decisión, a la espera. */
export interface Pendiente {
  card: number;
  d: string;
  o: string;
  a: number[];
  l: number;
  v: Record<string, string>;
}

/** Suceso raro ocurrido (la memoria de la partida). */
export interface Visto {
  /** Firma: detonante:desenlace. */
  f: string;
  t: number;
  /** Tick de la señal (si la hubo). */
  st?: number;
  /** Sello: 0 sin sello, 1 buena suerte, 2 mala suerte. */
  s: number;
  /** Protagonista. */
  a: number;
  /** Nombre del año (rarísimos y prodigios). */
  y?: string;
}

/** Gancho: algo que pasó y puede despertar después. */
export interface Gancho {
  k: string;
  p: number;
  l: number;
  t: number;
}

export class RarezasState {
  /** Cupo de rareza en días (60 = un punto). */
  cupo = 60;
  ultimo = NEVER;
  prodigio = NEVER;
  activos: Activo[] = [];
  pend: Pendiente[] = [];
  vistos: Visto[] = [];
  /** Persona → tick del último suceso raro que protagonizó. */
  personas = new Map<number, number>();
  ganchos: Gancho[] = [];
  /**
   * Agregado del tramo 9g: el estado de los sucesos raros de guerra (events/rarezas/guerra.ts lo arma y lo lee). Opaco
   * aquí; se guarda solo si existe, así un bloque sin guerra queda idéntico al de antes (mismo FORMAT, mismo hash).
   */
  g?: unknown;

  serialize(): ArrayBuffer {
    const o: Record<string, unknown> = { f: RAREZAS_FORMAT, cupo: this.cupo, ultimo: this.ultimo, prodigio: this.prodigio, activos: this.activos, pend: this.pend, vistos: this.vistos, personas: [...this.personas], ganchos: this.ganchos };
    if (this.g !== undefined) o.g = this.g;
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  /** Lee un bloque. Lanza Error si está dañado; con otro formato devuelve null (se empieza de cero). */
  static deserialize(buf: ArrayBuffer): RarezasState | null {
    let o: Record<string, unknown>;
    try {
      o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    } catch {
      throw new Error("Bloque de sucesos raros dañado.");
    }
    if (!o || typeof o !== "object") throw new Error("Bloque de sucesos raros dañado.");
    if (o.f !== RAREZAS_FORMAT) return null;
    const s = new RarezasState();
    s.cupo = Number(o.cupo) | 0;
    s.ultimo = Number(o.ultimo) | 0;
    s.prodigio = Number(o.prodigio) | 0;
    if (!Array.isArray(o.activos) || !Array.isArray(o.pend) || !Array.isArray(o.vistos) || !Array.isArray(o.personas) || !Array.isArray(o.ganchos))
      throw new Error("Bloque de sucesos raros incompleto.");
    s.activos = o.activos as Activo[];
    s.pend = o.pend as Pendiente[];
    s.vistos = o.vistos as Visto[];
    s.personas = new Map(o.personas as [number, number][]);
    s.ganchos = o.ganchos as Gancho[];
    if (o.g !== undefined) s.g = o.g;
    return s;
  }
}
