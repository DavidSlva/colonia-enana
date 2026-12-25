/**
 * Estado guardado de los dioses (MD1, bloque "dioses", JSON, FORMAT 1). Ver dioses/index.ts.
 *
 * El bloque existe solo desde que hay algo que guardar (un espíritu que junta días para despertar o un dios ya
 * despierto): mientras tanto la partida es la de antes (prueba T2). Todo en enteros; días de la partida (1 = primero).
 */
import { DIOSES_FORMAT, type ActoK, type DiosEstado, type Eslabon, type Ofensa, type Voto } from "./api";

/** Una ofensa pendiente con su id (para la carta del aviso), cuántas veces se repitió y si se pidió arreglarla. */
export interface OfensaG extends Ofensa {
  id: number;
  n: number;
  arreglo?: boolean;
  /** La carta del aviso (-1 sin carta). */
  card: number;
}

/** Lo que se guarda de un dios: el contrato (`DiosEstado`) más lo que necesita la escalera. */
export interface DiosG extends DiosEstado {
  ofensas: OfensaG[];
  votos: Voto[];
  /** Lo último que dio y lo último que cobró (frases para el panel). */
  dio: string;
  cobro: string;
  /** Día desde el que tiene menos de DUERME_CREYENTES creyentes (-1 = tiene). */
  pocos: number;
  /** Último día de una señal con carta, de un antojo y el año de los antojos contados. */
  senal: number;
  antojoAnio: number;
  antojos: number;
  /** Día en que anduvo su avatar (-1 = nunca) y tick hasta el que se ve. */
  avatar: number;
  avatarHasta: number;
  /** Lo que su favor bajó hoy por ofensas (tope por día) y el día. */
  caida: number;
  caidaDia: number;
  /** Ya tuvo templo (para el avatar de la primera consagración). */
  templo: boolean;
  /** Último día de su súplica (carta) y de su último ruego respondido. */
  suplica: number;
}

/** Algo que obra unos días: lo leen los ganchos de `st.arcano` y la vista (luces). */
export interface EfectoG {
  /** "derrumbe" | "cuenca" | "aviso" | "esconde" | "luz". */
  k: string;
  dios: number;
  hasta: number;
  /** Casilla (luz, -1 = ninguna) y esfera (índice de ESFERAS) para la luz. */
  i: number;
  e: number;
  /** Causa en palabras ("La montaña quieta de Bruma"). */
  causa: string;
}

/** Una carta de los dioses esperando respuesta. */
export interface PendG {
  card: number;
  tipo: "aviso" | "suplica";
  dios: number;
  of: number;
}

/** Un acto en el registro (para el "¿Por qué?" y las pruebas T3, T10 y T11). Tope ACTOS_LOG. */
export interface ActoG {
  dia: number;
  dios: number;
  k: ActoK | "despierta" | "duerme" | "ofensa" | "expiacion";
  que: string;
  cadena: Eslabon[];
}

export const ACTOS_LOG = 60;

export interface StatsDioses {
  despertares: number;
  dormidos: number;
  ofensas: number;
  avisos: number;
  castigos: number;
  expiaciones: number;
  favores: number;
  milagros: number;
  senales: number;
  antojos: number;
  celos: number;
  dobleFilo: number;
  partido: number;
  avatares: number;
  votosRotos: number;
  votosCumplidos: number;
}

export function statsVacias(): StatsDioses {
  return {
    despertares: 0, dormidos: 0, ofensas: 0, avisos: 0, castigos: 0, expiaciones: 0, favores: 0, milagros: 0, senales: 0,
    antojos: 0, celos: 0, dobleFilo: 0, partido: 0, avatares: 0, votosRotos: 0, votosCumplidos: 0,
  };
}

export class DiosesEstado {
  dioses: DiosG[] = [];
  /** Espíritus que juntan días para despertar: [espíritu, días juntados, último día de súplica (-1)]. */
  racha: [number, number, number][] = [];
  pend: PendG[] = [];
  efectos: EfectoG[] = [];
  actos: ActoG[] = [];
  nextId = 1;
  /** Hubo hoguera encendida ayer (-1 = no se sabe). */
  fuegoAyer = -1;
  /** Difuntos ya contados como ofensa (sin tumba). */
  muertos: number[] = [];
  /** Fieles del credo apartado la última vez (para los celos: quien se pasa de credo). */
  apartados: number[] = [];
  /** Cartas de la sociedad en las que un dios ya tomó partido (o decidió no hacerlo). */
  vistas: number[] = [];
  /** Altares profanados que se ven en ruinas un tiempo: casilla, tinta, hasta (tick). */
  profanados: [number, number, number][] = [];
  /** Ganas de guerra por fe contra la colonia (MD3/MD6 las llenan; las lee `FeHook.ganas`): clan, puntos, frase. */
  feClanes: [number, number, string][] = [];
  /** Última vez que se cavó solo en lo hondo y de noche (día), y quién. */
  hondo: [number, number] = [-1, -1];
  noche: [number, number] = [-1, -1];
  /** Día del último sueño a la intemperie visto. */
  intemperie = -1;
  /** Era vista por última vez (para el avatar del paso de era). */
  era = -1;
  stats: StatsDioses = statsVacias();
  /**
   * MD7 (FORMAT 2): los espíritus de las eras nacidos: [esfera (índice de ESFERAS), espíritu, día en que nació, días
   * seguidos con todo junto para despertar]. Vacía: el bloque se escribe como FORMAT 1, igual que antes de MD7.
   */
  nacidos: [number, number, number, number][] = [];

  vacio(): boolean {
    return this.dioses.length === 0 && this.racha.length === 0 && this.nacidos.length === 0;
  }

  serialize(): ArrayBuffer {
    const o = { f: this.nacidos.length ? DIOSES_FORMAT : 1, ...this } as unknown as Record<string, unknown>;
    if (!this.nacidos.length) delete o.nacidos;
    return new TextEncoder().encode(JSON.stringify(o)).buffer as ArrayBuffer;
  }

  static deserialize(buf: ArrayBuffer): DiosesEstado {
    let o: Record<string, unknown>;
    try {
      o = JSON.parse(new TextDecoder().decode(new Uint8Array(buf)));
    } catch {
      throw new Error("Bloque de los dioses dañado.");
    }
    if (!o || (o.f !== 1 && o.f !== DIOSES_FORMAT)) throw new Error(`Bloque de los dioses de otro formato (${String(o?.f)}).`);
    const s = new DiosesEstado();
    const self = s as unknown as Record<string, unknown>;
    for (const k of Object.keys(o)) if (k !== "f" && k in self) self[k] = o[k];
    s.stats = { ...statsVacias(), ...(o.stats as Partial<StatsDioses>) };
    return s;
  }
}
