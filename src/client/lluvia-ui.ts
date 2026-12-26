/**
 * Sequías, parte 1: la lluvia que termina una sequía, encima de la vista (2D o 3D). Una capa sin toques con rayas que
 * caen (CSS); con "reducir movimiento", solo un velo azulado. Se carga con import() desde main.ts la primera vez que
 * la foto trae `lluvia`.
 */
let capa: HTMLDivElement | null = null;

function crear(): HTMLDivElement {
  const st = document.createElement("style");
  st.textContent = `
#lluvia{position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;transition:opacity 1.5s ease;
background:linear-gradient(rgba(70,90,120,.18),rgba(70,90,120,.18)),
repeating-linear-gradient(105deg,transparent 0 14px,rgba(190,215,255,.35) 14px 15px,transparent 15px 38px);
background-size:100% 100%,160px 160px;animation:lluvia-cae .45s linear infinite}
#lluvia.ve{opacity:1}
@keyframes lluvia-cae{from{background-position:0 0,0 0}to{background-position:0 0,-40px 160px}}
@media (prefers-reduced-motion:reduce){#lluvia{animation:none;background:rgba(70,90,120,.2)}}`;
  document.head.appendChild(st);
  const d = document.createElement("div");
  d.id = "lluvia";
  d.setAttribute("aria-hidden", "true");
  document.body.appendChild(d);
  return d;
}

/** Muestra u oculta la lluvia (con un fundido). */
export function lluvia(on: boolean): void {
  if (!on && !capa) return;
  capa ??= crear();
  capa.classList.toggle("ve", on);
}
