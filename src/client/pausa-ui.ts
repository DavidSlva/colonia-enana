/**
 * El ajuste "¿Cuándo paran el juego?" (decisión "Solo lo importante pausa"), debajo de "¿Cuánto hacen solos?" en el
 * panel de autonomía y en Menú → Sonido y avisos. Dos botones de 44 px o más: data-pausa-modo="importante" | "todo".
 */
import type { PauseMode } from "../core/autopause";
import { PAUSA_MODOS, PAUSA_PIE, PAUSA_TITULO } from "../content/pausa";
import { esc } from "./colony-ui";

export function pausaHtml(modo: PauseMode): string {
  let h = `<h3 class="au-title">${esc(PAUSA_TITULO)}</h3><div class="au-opts">`;
  for (const m of PAUSA_MODOS)
    h += `<button type="button" class="opt au-opt" data-pausa-modo="${m.modo}" aria-pressed="${m.modo === modo}"><span><strong>${esc(m.nombre)}</strong><small>${esc(m.linea)}</small></span></button>`;
  return h + `</div><p class="hint">${esc(PAUSA_PIE)}</p>`;
}
