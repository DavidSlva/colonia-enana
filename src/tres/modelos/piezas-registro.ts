/**
 * Vista 3D: las piezas fundidas en el terreno que usa el worker del mallado. Toma `PIEZAS` de `piezas.ts` (rama
 * `tres-modelos`) si existe; si no, ninguna (el mallador dibuja sus formas por defecto: árbol, mata, peñasco, planta,
 * bancal, escalera y aro de la hoguera). Sin three: corre en el worker.
 */
import type { PiezaMalla } from "./api";
import { muroLevantado } from "./muros";
import { sueloLosas } from "./pisos";
import { marcoSala } from "./paredes";

const suyas = import.meta.glob<{ PIEZAS?: PiezaMalla[] }>("./piezas.ts", { eager: true });
/**
 * Muros de verdad, parte 1 (2026-12-26): el muro levantado de arriba va siempre (los peñascos de la roca natural
 * siguen con la forma por defecto del mallador). Ojo: `piezas.ts` exporta `PIEZAS_MALLA`, no `PIEZAS`, así que el
 * resto de las piezas de `piezas.ts` no llega hoy al worker (solo a la galería y a las pruebas, por `modelos.ts`).
 */
export const PIEZAS: readonly PiezaMalla[] = [muroLevantado, marcoSala, sueloLosas, ...(Object.values(suyas)[0]?.PIEZAS ?? [])];
