/**
 * Fase 6e, tajada 3: lo que otros módulos le preguntan a los objetos del saber (systems/vista.ts) sin importarlo (así
 * no se arman ciclos de imports con people/, events/ ni lugar.ts). vista.ts los pone al instalarse; sin vista.ts
 * (pruebas viejas sin registerSystems) no hay ganchos y cada módulo vuelve a su regla anterior.
 */
export interface VistaGanchos {
  /**
   * Cuánto (%) se deja de pudrir lo crudo guardado por lo que hay en el mapa: vasijas que lo cubren, ahumadero que
   * humea y estantes de la despensa. `raw`: comida cruda guardada.
   */
  conserva(raw: number): number;
  /** Casilla del círculo de la Ronda de los mayores, o -1 si no hay. */
  circulo(): number;
  /** Un entierro en `pos` (persona enterrada, colono que cavó): con el rito, la tumba lleva su piedra. ¿Llevó piedra? */
  tumba(pos: number, person: number, digger: number): boolean;
  /** La primera vez que se usa un saber (Vista.usar). */
  usar(id: string, agent: number, pos: number): void;
  /**
   * ¿Hay un objeto del saber en la casilla? (la tabla no: se muda sola). Lo pregunta lo que cambia una casilla de suelo
   * sin que nadie lo decida, como las setas de la lluvia (events/mapfx.ts): un objeto pisado que deja de estar sobre
   * suelo se pierde.
   */
  hayObjeto(i: number): boolean;
}

const ganchos = new WeakMap<object, VistaGanchos>();

export function vistaGanchos(sim: object): VistaGanchos | undefined {
  return ganchos.get(sim);
}

export function ponerVistaGanchos(sim: object, g: VistaGanchos): void {
  ganchos.set(sim, g);
}
