/**
 * Vista 3D: las piezas fundidas en el terreno que usa el worker del mallado. Toma `PIEZAS` de `piezas.ts` (rama
 * `tres-modelos`) si existe; si no, ninguna (el mallador dibuja sus formas por defecto: árbol, mata, peñasco, planta,
 * bancal, escalera y aro de la hoguera). Sin three: corre en el worker.
 */
import type { PiezaMalla } from "./api";

const suyas = import.meta.glob<{ PIEZAS?: PiezaMalla[] }>("./piezas.ts", { eager: true });
export const PIEZAS: readonly PiezaMalla[] = Object.values(suyas)[0]?.PIEZAS ?? [];
