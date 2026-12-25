/**
 * Fase 10, tramo 10i: lo de las eras en la tarjeta de casilla ("Ficha 10i · Vista 3D y pantalla de las eras" de
 * docs/diseno.md). Lee `TileMsg.edades` (lo arma `edades-vista.ts` en el worker) y dibuja:
 *  - la obra de fuerza con su título, sus líneas, la barra de su red (verde si da lo que se pide, ámbar si falta, con
 *    la causa en palabras) y sus botones (Sacar, Reponer, velas, compuerta, Quitar) de 48 px;
 *  - el camino o el montón de la casilla y los vehículos que hay;
 *  - el panel del mercado al tocar la balanza, el puesto, el peaje o la ceca: la moneda y su ley, los mercaderes que
 *    llegaron, las deudas en barro, el peaje, los precios y lo que corre por los caminos.
 * Va en `paneles.ts` (con `import()`, fuera del bundle de la pantalla). Manda `{type:"fuerza", act, pos}`.
 */
import type { EdadesTarjeta, ToSim } from "../core/protocol";
import { esc } from "./colony-ui";

const CSS = `
.edad-card .edad-barra { height: 14px; border-radius: 7px; background: #3a3530; overflow: hidden; margin: 6px 0 2px; }
.edad-card .edad-barra > i { display: block; height: 100%; border-radius: 7px; }
.edad-card .edad-red { font-size: 14px; margin: 0 0 4px; }
.edad-card .card-opts button { min-height: 48px; }
.edad-card h4 { margin: 10px 0 4px; font-size: 16px; }
.edad-card ul { margin: 2px 0 6px; padding-left: 18px; }
.edad-card .edad-moneda { font-size: 15px; }
`;
let estilo = false;
function ponerEstilo(): void {
  if (estilo || typeof document === "undefined") return;
  estilo = true;
  const s = document.createElement("style");
  s.textContent = CSS;
  document.head.appendChild(s);
}

/** Verde con lo que se pide, ámbar si falta poco, rojo ladrillo si falta mucho (siempre con la causa al lado). */
export function colorBarra(pct: number): string {
  return pct >= 100 ? "#6fae4a" : pct >= 50 ? "#d9a23a" : "#c0603a";
}

const PEAJE: Record<string, string> = { justo: "Se cobra lo justo.", de_mas: "Se cobra de más: los mercaderes rodean." };

/** El HTML de lo de las eras de la casilla ("" si no hay nada). */
export function edadesTarjetaHtml(e: EdadesTarjeta | undefined): string {
  if (!e) return "";
  ponerEstilo();
  let h = "";
  const o = e.obra;
  if (o) {
    h += `<h4>${esc(o.titulo)}</h4>`;
    if (o.red) {
      const pct = Math.max(0, Math.min(100, o.red.pct));
      h += `<div class="edad-barra" role="meter" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.max(4, pct)}%;background:${colorBarra(pct)}"></i></div>`;
      h += `<p class="edad-red">${esc(o.red.texto)}</p>`;
    }
    for (const l of o.lineas) h += `<p>${esc(l)}</p>`;
    if (o.botones.length) h += `<div class="card-opts">${o.botones.map((b) => `<button data-act="edad-fuerza" data-do="${esc(b.act)}" data-pos="${o.pos}">${esc(b.label)}</button>`).join("")}</div>`;
  }
  if (e.camino) h += `<p>${esc(e.camino)}</p>`;
  if (e.vehiculos?.length) h += `<ul>${e.vehiculos.map((v) => `<li>${esc(v)}</li>`).join("")}</ul>`;
  const m = e.mercado;
  if (m) {
    h += `<h4>⚖ El mercado</h4>`;
    if (m.moneda) {
      const ley = m.moneda.ley;
      h += `<p class="edad-moneda">Moneda: <b>${esc(m.moneda.nombre)}</b> de ${esc(m.moneda.metal)}, ley ${ley} %${m.liviana ? ` (liviana: piden ${m.umbral} %)` : ""}. En la caja: ${m.monedas}.</p>`;
    } else h += `<p class="hint">Todavía sin moneda propia: se cambia al peso.</p>`;
    if (m.peaje) h += `<p>${PEAJE[m.peaje] ?? ""}</p>`;
    if (m.mercaderes.length) h += `<p>Llegaron: ${m.mercaderes.slice(-4).map((x) => `${esc(x.nombre)} (${esc(x.clan)})`).join(", ")}.</p>`;
    if (m.deudas.length) h += `<p>Deudas en barro:</p><ul>${m.deudas.map((d) => `<li>${esc(d.clan)}: ${d.n}, hace ${d.dias} días</li>`).join("")}</ul>`;
    if (m.precios.length) h += `<p>Precios:</p><ul>${m.precios.slice(0, 6).map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`;
    if (m.flujos.length) h += `<p>Por los caminos:</p><ul>${m.flujos.slice(0, 4).map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`;
  }
  return h ? `<div class="edad-card">${h}</div>` : "";
}

/** La orden de un botón de la obra de fuerza (`velas:0`/`velas:1` → velas con `on`). */
export function ordenEdad(act: string, pos: number): ToSim | null {
  if (!Number.isInteger(pos)) return null;
  if (act === "velas:0" || act === "velas:1") return { type: "fuerza", act: "velas", pos, on: act === "velas:1" } as ToSim;
  if (act === "sacar" || act === "reponer" || act === "compuerta" || act === "quitar") return { type: "fuerza", act, pos } as ToSim;
  return null;
}

/** Engancha los botones de la tarjeta: manda la orden y cierra. */
export function enlazarEdades(raiz: ParentNode, send: (m: ToSim) => void, cerrar: () => void): void {
  raiz.querySelectorAll<HTMLButtonElement>('[data-act="edad-fuerza"]').forEach((b) =>
    b.addEventListener("click", () => {
      const o = ordenEdad(b.dataset.do ?? "", Number(b.dataset.pos));
      if (!o) return;
      send(o);
      cerrar();
    }),
  );
}
