/**
 * Vista 3D: el registro que usa el motor. Toma `MODELOS` de `modelos.ts` (rama `tres-modelos`) si existe, y completa
 * con los del prototipo (`prototipo.ts`) cuya `clave` no esté ("colono", "animal", "hoguera"). Lo busca con
 * `import.meta.glob`, así que crear `modelos.ts` basta (ver api.ts).
 */
import type { Modelo3D } from "./api";
import { MODELOS_PROTOTIPO } from "./prototipo";

const suyos = import.meta.glob<{ MODELOS?: Modelo3D[] }>("./modelos.ts", { eager: true });
const propios: Modelo3D[] = Object.values(suyos)[0]?.MODELOS ?? [];
const claves = new Set(propios.map((m) => m.clave));

export const MODELOS: Modelo3D[] = [...propios, ...MODELOS_PROTOTIPO.filter((m) => !claves.has(m.clave))];
/** true si los modelos vienen de `modelos.ts` (para el registro de diagnóstico y el bench). */
export const MODELOS_PROPIOS = propios.length > 0;
