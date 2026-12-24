/**
 * "Magia y dioses", MD5: las diez tintas de los dioses (0..9, `tintaDe(nombre)` de core/dioses/api.ts). Una sola
 * tabla para el panel 🗿, las cartas y la vista 3D (src/tres/modelos/dioses.ts): el mismo dios tiene el mismo color en
 * todas partes. No chocan con el ámbar de la doctrina ni con el violeta del cisma (los bordes de la sociedad).
 */
export const TINTAS_DIOS = ["#e0a458", "#c9a0dc", "#7fc8f8", "#9fd88f", "#f28f6b", "#d8c27a", "#8fb8de", "#e6a0b4", "#b0d0a0", "#c8b0f0"] as const;

/** La tinta n como 0xRRGGBB (para la vista 3D). */
export function tintaHex(n: number): number {
  return parseInt(TINTAS_DIOS[((n % 10) + 10) % 10].slice(1), 16);
}
