// El chip del invierno de la barra: queda en el bundle principal (lore-ui.ts, que lo reexporta, se carga con import()).
import type { WinterOutlook } from "../core/systems/seasons";
import { inviernoEnPalabras } from "../content/vista";

/**
 * Texto corto del invierno para el HUD: "❄ 8/15" (días de invierno cubiertos), o "" si no hace falta. `coldWinter`
 * false (el invierno no hiela en este lugar): sin aviso de invierno (REV6C-09); la falta de comida la avisa Pendientes.
 */
export function winterChip(w: WinterOutlook | null | undefined, season: number, cuenta = true, coldWinter = true): { text: string; warn: boolean; label: string } | null {
  if (!w || w.mouths <= 0 || !coldWinter) return null;
  // Solo cuando importa (poca información a la vez): desde el verano, si la comida no alcanza para el invierno.
  // Si alcanza, la cuenta queda en el almacén.
  if (season === 0 || w.enough) return null;
  const cover = Math.floor(Math.min(w.coverDays, w.winterDays));
  // Fase 6e: sin "Muescas de cuenta" el aviso sale igual (cimiento 16), pero sin el número de días.
  if (!cuenta) return { text: "❄ falta", warn: true, label: `Invierno: la comida cubrirá ${inviernoEnPalabras(cover, w.winterDays)}` };
  const label = `Invierno: la comida alcanza para ${cover} de ${w.winterDays} días`;
  return { text: `❄${cover}/${w.winterDays}`, warn: !w.enough, label };
}
