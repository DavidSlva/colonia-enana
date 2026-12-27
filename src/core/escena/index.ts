/**
 * La ESCENA: dos mapas a la vez (compartida entre "Ciudades vecinas" parte 2 en adelante y "La guerra" parte 5; contrato
 * en el anexo "Lo que una ciudad vecina entrega para una batalla", sección "Lo compartido: dos mapas a la vez"). Se
 * programa una sola vez: aquí.
 *
 * La colonia sigue siendo la ÚNICA `Sim`: corre igual mientras se mira otra cosa (nada de dormirla con `irA`, que salta
 * días y guarda la partida entera). La otra ciudad es una `Escena`: un `GameMap` propio, sus casas y su gente, con el
 * reloj de la colonia (`paso(tick)` recibe el tick de la partida). La pantalla mira una u otra (`Snapshot.mapa`).
 *
 * Reglas para quien la use:
 *  - La escena NO es estado de la partida: no se guarda, no entra en `stateHash` ni toca la `Sim` (guardar y seguir da
 *    lo mismo mirando o sin mirar). Lo que deba quedar (que la vimos, lo roto por una guerra) lo anota su dueño en su
 *    propio bloque, por sus funciones (la ficha de la ciudad: `vecinos/`).
 *  - Pura y determinista: misma entrada y mismo tick, misma escena y misma foto. Sin `Math.random`, sin flujos de la
 *    partida: el azar sale de su semilla. Por eso al cargar una partida se puede rehacer de cero.
 *  - Barata: `paso` corre en el worker en cada tick de la colonia mientras se mira (presupuesto: 0,3 ms en el teléfono).
 *    En paz la gente camina rutas fijas que dependen solo del tick; en guerra la moverá el motor de `batalla/`.
 *  - Las casillas son las de siempre (`Tile`, materiales de `materials.ts`): la malla 3D y el 2D la dibujan sin saber
 *    que es otra ciudad. Los muros levantados van aparte (`muros`), con el mismo valor que la foto 3D (1 + era).
 *
 * El worker (src/client/worker.ts) guarda a lo sumo una escena mirada; `src/client/escena-foto.ts` arma con ella los
 * campos de mapa de la foto (casillas, gente, bloques 3D) y la pantalla cambia de mapa cuando cambia `Snapshot.mapa`
 * (cada mapa con su cámara: la cámara nunca se mueve sola).
 */
import type { GameMap } from "../map";

/** Una casa de la escena (lo que la guerra llama `casas` en `PlazaDeGuerra`). */
export interface CasaEscena {
  /** Casilla de la puerta (nivel 0). */
  puerta: number;
  /** Casillas de adentro (nivel 0). */
  adentro: readonly number[];
  /** Cuántos viven (0: vacía o caída). */
  viven: number;
}

/** La gente que se ve, en arreglos planos (tope chico: 60 en paz). `pos` −1 = adentro (no se ve). */
export interface GenteEscena {
  n: number;
  pos: Int32Array;
  /** Activity de agents.ts (Idle o Walking en paz). */
  act: Uint8Array;
  /** Bits FLAG_* de protocol.ts (niño, anciano). */
  flags: Uint16Array;
}

/** Lo que la pantalla dibuja de la escena además de las casillas. */
export interface FotoEscena {
  /** Gente visible: AGENT_STRIDE valores cada uno (como `Snapshot.agents`). */
  agentes: Int16Array;
  /** Hogueras: x, y, estado (como `Snapshot.hearths`). */
  hogueras: Int16Array;
}

export interface Escena {
  /** Identidad estable ("ciudad:3"): la pantalla guarda la cámara por mapa con ella. */
  readonly id: string;
  /** Cómo se dice ("los Peñahonda"). */
  readonly nombre: string;
  readonly mapa: GameMap;
  /** Muros levantados del nivel 0: valor de la foto 3D (1 + era) por casilla, 0 sin muro. */
  readonly muros: Uint8Array;
  readonly casas: readonly CasaEscena[];
  readonly gente: GenteEscena;
  /** Avanza al tick de la partida (puede saltar ticks: la posición sale del tick, no de la cuenta de pasos). */
  paso(tick: number): void;
  foto(): FotoEscena;
  /**
   * La guerra, parte 5: la gente de la foto es la del nivel `z` (la batalla también pelea en la sala honda). Sin esto
   * (la visita en paz), la gente está solo arriba.
   */
  readonly porNivel?: boolean;
  z?: number;
  /** Qué hay en (x, y) del nivel z (0 si no se dice), en una línea (una casa, alguien); null si nada. */
  tocar(x: number, y: number, z?: number): string | null;
}
