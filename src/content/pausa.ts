/**
 * Textos del ajuste "¿Cuándo paran el juego?" (decisión "Solo lo importante pausa", 2026-12-18), que vive junto a
 * "¿Cuánto hacen solos?" en el panel de autonomía. Qué pausa en cada modo: src/core/autopause.ts.
 */
import type { PauseMode } from "../core/autopause";

export const PAUSA_TITULO = "¿Cuándo paran el juego?";

export const PAUSA_MODOS: readonly { modo: PauseMode; nombre: string; linea: string }[] = [
  {
    modo: "importante",
    nombre: "Solo lo importante",
    linea: "Paran por peligro de muerte, derrumbes y ataques, la última comida o agua y la era. Lo demás se elige solo y queda en Pendientes.",
  },
  {
    modo: "todo",
    nombre: "Preguntar todo",
    linea: "Paran también con cada carta con opciones, cada carta mala, cada crisis y cada muerte.",
  },
];

/** Debajo de los dos botones. */
export const PAUSA_PIE = "Una carta que no para el juego espera en Pendientes: si no respondes en dos días, se elige la opción que dice la carta.";
