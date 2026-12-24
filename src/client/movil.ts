/**
 * El celular con menos botones encima del mapa (2026-12-24; decisión "El celular sin botones de cámara" en
 * docs/decisiones.md y ficha "La pantalla del celular" en docs/diseno.md). Solo actúa con la consulta MOVIL (dedo y
 * menos de 1200 px); en PC no cambia nada (pc.ts y la columna siguen igual).
 *
 * - La columna de la izquierda se pliega en un botón (#b-lateral, "Colonia") con el ícono y el tono de la era (y su
 *   estado cuando se mueve: cerca, transición, retroceso) y el aviso del Saber; al tocarlo se despliega Era, Colonos, Trabajo, Saber y Pueblo. Cartas y Heridos no se pliegan:
 *   salen solos cuando hay alguno (style.css).
 * - La barra de niveles queda en ▲ ▼ y además se desliza: arrastrar el dedo en vertical sobre ella sube o baja un
 *   nivel cada `PASO_NIVEL` px (sin soltar), como la regla de profundidad de los juegos de colonia en PC.
 * - La tira de los gestos: una sola vez por equipo, corta y con ✕ (enseña lo que antes hacían los botones).
 */
import { MOVIL } from "./vista3d";

/** Px de arrastre vertical sobre la barra de niveles por cada nivel. */
export const PASO_NIVEL = 28;
const CLAVE_TIRA = "colonia-enana:gestos-movil-1";

export interface MovilCtx {
  viewZ(): number;
  setZ(z: number): void;
}

export const esMovil = (): boolean => typeof matchMedia === "function" && matchMedia(MOVIL).matches;

const $ = (id: string) => document.getElementById(id);

/** Niveles que mueve un arrastre vertical de `dy` px (hacia abajo baja: +1). */
export function nivelesPorArrastre(dy: number, paso = PASO_NIVEL): number {
  return Math.trunc(dy / paso);
}

export function instalarMovil(c: MovilCtx): void {
  plegarColumna();
  deslizarNiveles(c);
}

function plegarColumna(): void {
  const side = $("sidebar"), btn = $("b-lateral") as HTMLButtonElement | null;
  if (!side || !btn) return;
  const icon = $("lat-icon")!, sub = $("lat-sub")!, badge = $("lat-badge")!;
  const abrir = (on: boolean) => {
    side.classList.toggle("abierta", on);
    btn.setAttribute("aria-expanded", String(on));
  };
  btn.addEventListener("click", () => abrir(!side.classList.contains("abierta")));
  // Elegir algo de adentro pliega la columna (el panel se abre igual: el clic sigue a su botón).
  side.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (b && b !== btn) abrir(false);
  });
  // Tocar el mapa también la pliega.
  for (const id of ["game", "game3d"]) $(id)?.addEventListener("pointerdown", () => abrir(false));

  // El botón copia la era y el aviso del Saber (sin tocar main.ts: mira la columna).
  let clave = "";
  const copiar = () => {
    const era = $("b-era"), saber = $("saber-badge");
    const conEra = !!era && !era.hidden;
    const i = conEra ? ($("era-icon")?.textContent || "🪨") : "👥";
    // "Colonia" dice qué hay adentro; cuando la era se mueve (cerca, transición, retroceso, piso) va su estado.
    const s = conEra && /cerca|transicion|retroceso|piso/.test(era!.className) ? ($("era-sub")?.textContent || "Colonia") : "Colonia";
    const n = saber && !saber.hidden ? Number(saber.textContent) || 0 : 0;
    const peligro = !!saber && !saber.hidden && saber.classList.contains("danger");
    const tono = conEra ? era!.className : "";
    const k = `${i}|${s}|${n}|${peligro}|${tono}`;
    if (k === clave) return;
    clave = k;
    icon.textContent = i;
    sub.textContent = s;
    badge.hidden = n === 0;
    badge.textContent = String(n);
    badge.classList.toggle("danger", peligro);
    btn.dataset.tono = tono;
  };
  new MutationObserver(copiar).observe(side, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden", "class"] });
  copiar();
}

function deslizarNiveles(c: MovilCtx): void {
  const bar = $("zbar");
  if (!bar) return;
  let y0 = 0, z0 = 0, id = -1, movido = false;
  bar.addEventListener("pointerdown", (e) => {
    if (!esMovil()) return;
    id = e.pointerId; y0 = e.clientY; z0 = c.viewZ(); movido = false;
  });
  bar.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    const d = nivelesPorArrastre(e.clientY - y0);
    if (!d && !movido) return;
    if (!movido) { movido = true; try { bar.setPointerCapture(id); } catch { /* sin captura */ } }
    const z = Math.max(0, z0 + d);
    if (z !== c.viewZ()) c.setZ(z);
  });
  const fin = (e: PointerEvent) => { if (e.pointerId === id) id = -1; };
  bar.addEventListener("pointerup", fin);
  bar.addEventListener("pointercancel", fin);
  // Un arrastre no es además un toque en ▲ o ▼.
  bar.addEventListener("click", (e) => { if (movido) { e.stopImmediatePropagation(); e.preventDefault(); movido = false; } }, { capture: true });
}

/**
 * La tira de los gestos: true si se mostró (una vez por equipo, solo en el celular). Se cierra con ✕ o sola a los 25 s.
 * `en3D`: con la vista 3D (girar, inclinar y volver a la vista); en 2D solo mover, acercar y el nivel.
 */
export function tiraGestos(en3D: boolean): boolean {
  if (!esMovil()) return false;
  try {
    if (localStorage.getItem(CLAVE_TIRA)) return false;
    localStorage.setItem(CLAVE_TIRA, "1");
  } catch { return false; }
  const t = document.createElement("div");
  t.id = "tira-gestos";
  t.setAttribute("role", "status");
  t.innerHTML = `<p><b>Con los dedos:</b> uno mueve el mapa; dos acercan${en3D ? ", giran (tuerce los dedos) e inclinan (los dos hacia arriba o abajo). Dos toques con dos dedos vuelven a la vista de siempre" : ""}. `
    + `El nivel: ▲ ▼ o desliza el dedo sobre ellos.</p><button type="button" aria-label="Cerrar">✕</button>`;
  const cerrar = () => { t.remove(); document.body.classList.remove("tira-gestos-on"); };
  t.querySelector("button")!.addEventListener("click", cerrar);
  window.setTimeout(cerrar, 25_000);
  document.body.appendChild(t);
  document.body.classList.add("tira-gestos-on");
  return true;
}
