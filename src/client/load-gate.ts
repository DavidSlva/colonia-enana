/**
 * El saber y la era al abrir una partida (REV5-01). El worker manda la foto de la partida cargada (con `saber` y `era`
 * completos, porque su feed se reinicia) y **después** el mensaje `loaded`. Como el worker no vuelve a mandarlos
 * mientras no cambien, la pantalla no puede borrarlos al recibir `loaded`.
 *
 * Mientras se espera la carga, lo que llega se guarda sin mostrar (puede ser de la partida vieja o de la nueva, y
 * mezclarlas daría avisos falsos de "aprendió" o "se perdió"). Con `loaded`, la pantalla se reinicia y aplica lo
 * último que llegó, que es de la partida nueva (los mensajes del worker llegan en orden). Si la carga falla, se aplica
 * como siempre (es de la partida que sigue).
 */
import type { EraView } from "../core/saber/api";
import type { SaberData } from "../core/protocol";

export interface SaberEraParts {
  saber?: SaberData | null;
  era?: EraView | null;
}

export class SaberEraLoadGate {
  private waiting = false;
  private staged: SaberEraParts = {};
  /** Lo último que llegó de cada parte (por si `loaded` llega sin `begin`: la foto previa ya es de la partida nueva). */
  private latest: SaberEraParts = {};

  /** Se pidió cargar una partida: desde ahora se guarda lo que llegue hasta `loaded` o el error. */
  begin(): void {
    this.waiting = true;
    this.staged = {};
  }

  get pending(): boolean {
    return this.waiting;
  }

  /** Lo que trae una foto: lo devuelve para aplicarlo ya, o lo guarda (y devuelve vacío) mientras se espera la carga. */
  take(m: SaberEraParts): SaberEraParts {
    const out: SaberEraParts = {};
    if (m.saber !== undefined) out.saber = m.saber;
    if (m.era !== undefined) out.era = m.era;
    Object.assign(this.latest, out);
    if (!this.waiting) return out;
    Object.assign(this.staged, out);
    return {};
  }

  /** Partida nueva: nada que reaplicar. */
  clear(): void {
    this.waiting = false;
    this.staged = {};
    this.latest = {};
  }

  /** Llegó `loaded` (o el error de la carga): lo guardado, para aplicarlo después de reiniciar la pantalla. */
  end(): SaberEraParts {
    const out = this.waiting ? this.staged : { ...this.latest };
    this.waiting = false;
    this.staged = {};
    return out;
  }
}
