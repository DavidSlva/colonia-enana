/**
 * El triage (tramo E1; regla E10 de "Enfermería y zonas" en docs/diseno.md): una regla fija que se dice, y un toque
 * para cambiarla. Puro: ordena la fila de heridos que esperan atención.
 *
 * Orden: lo que pidió el jugador ("Primero a {n}") va delante; después (1) de muerte, el de menos horas primero; (2) con
 * fiebre sin atender hoy; (3) graves sin atender; (4) leves. Empates: niños, quien porta un saber que nadie más sabe y,
 * por último, el orden del mapa de heridas (inserción: determinista).
 */
import { ORDEN_TRIAGE, type TramoTriage } from "./api";

export interface EnFila {
  persona: number;
  tramo: TramoTriage;
  /** Horas que le quedan a una herida de muerte (−1 si no es de muerte). */
  horas: number;
  nino: boolean;
  saberUnico: boolean;
  /** Orden del mapa de heridas (0 el primero). */
  orden: number;
  primero: boolean;
  /** E4: espera atención por un mal (no por una herida). */
  mal?: boolean;
}

export function ordenarFila(fila: EnFila[]): EnFila[] {
  const t = (x: EnFila) => ORDEN_TRIAGE.indexOf(x.tramo);
  return fila.slice().sort(
    (a, b) =>
      +b.primero - +a.primero ||
      t(a) - t(b) ||
      (a.tramo === "muerte" ? a.horas - b.horas : 0) ||
      +b.nino - +a.nino ||
      +b.saberUnico - +a.saberUnico ||
      a.orden - b.orden,
  );
}
