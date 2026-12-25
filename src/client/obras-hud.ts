// El ícono "obra sola" de la barra: queda en el bundle principal (obras-ui.ts, que lo reexporta, se carga con import()).

/**
 * Ícono "obra sola" de la barra (9 × 9 en arte, dibujado en SVG): un jergón visto de lado con una chispa encima,
 * vacío, a medias o lleno según el ajuste (0 preguntan todo, 1 lo básico solos, 2 hacen mucho).
 */
export function autonomiaIcon(nivel: number): string {
  const fill = nivel <= 0 ? 0 : nivel === 1 ? 4 : 8;
  return (
    `<svg class="au-ico" viewBox="0 0 9 9" width="18" height="18" aria-hidden="true" shape-rendering="crispEdges">` +
    `<rect x="0.5" y="4.5" width="8" height="3" fill="none" stroke="${nivel >= 3 ? "#ffd27a" : "#c9a55a"}"/>` +
    (fill ? `<rect x="1" y="5" width="${fill * 0.875}" height="2" fill="#c9a55a"/>` : "") +
    `<path d="M4.5 0.5 L5.5 2 L4.5 3.5 L3.5 2 Z" fill="${nivel >= 2 ? "#ffd27a" : nivel === 1 ? "#efe4c8" : "none"}" stroke="#efe4c8" stroke-width="0.6"/>` +
    `</svg>`
  );
}
