/**
 * Fase 6g, tramo 1 ("Hecho a mano"): la tarjeta de una pieza (en la ficha de la persona) y la de los objetos de la
 * elaboración (repisa, fosa, tiestos, vasijas) con el chip de la reserva en tres niveles. Solo arma HTML: los datos
 * los arma el worker con src/core/elaboracion (`piezaVista`, `tarjeta`).
 */
import type { ElabCard, PiezaCard } from "../core/protocol";
// Sin importar src/content/formas.ts: sus textos del núcleo engordaban el bundle de la pantalla (tope de CIE6-04).
// Los mismos que ELAB.reserva y ENCARGO_LLENO (una prueba de elab-ui lo comprueba).
export const RESERVA_TXT = ["poco", "lo justo", "de sobra"] as const;
export const ENCARGO_LLENO = "Ya hay tres encargos: espera a que terminen uno.";
import { esc } from "./colony-ui";
// Tramo 3: el odre al cinto, la chispa de la mano encendida y el pozal se dibujan desde aquí (cargado aparte).
import "./hecho-aparte";

/** Colores de los cuatro tramos (nuevo, usado, gastado, por romperse). */
const TRAMO_COLOR = ["#7fd36b", "#b8d36b", "#e8b04a", "#e0533d"] as const;

/** Barra de cuatro tramos: lo que le queda, con las tres marcas de los cortes (75, 40 y 15 %). */
export function tramosBar(pct: number, tramo: number): string {
  const p = Math.max(0, Math.min(100, pct));
  return `<span class="tramos" role="img" aria-label="Le queda ${p} %"><span class="tramos-fill" style="width:${p}%;background:${TRAMO_COLOR[tramo] ?? TRAMO_COLOR[0]}"></span><i style="left:15%"></i><i style="left:40%"></i><i style="left:75%"></i></span>`;
}

/** La marca del autor (tramo 2, E9): el glifo de 5 × 5 en un SVG chico (25 bits, fila por fila). */
export function marcaSvg(bits: number): string {
  let r = "";
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if ((bits >> (y * 5 + x)) & 1) r += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  return `<svg class="marca" viewBox="-0.5 -0.5 6 6" width="22" height="22" role="img" aria-label="Marca del autor"><rect x="-0.5" y="-0.5" width="6" height="6" fill="#3a2f25"/><g fill="#e8d3a8">${r}</g></svg>`;
}

/** "🛠 Lleva: …" plegado; abierto, las tres líneas de la tarjeta y la barra (y, del tramo 2, dueño, marca y estilo; el nombre ya va en «Lleva»). */
export function piezaHtml(p: PiezaCard): string {
  return (
    `<details class="fold pieza" data-sid="pieza"><summary>🛠 ${esc(p.lleva)}</summary>` +
    (p.dueno ? `<p class="hint">${esc(p.dueno)}</p>` : "") +
    `<p class="card-text pieza-l1">${esc(p.l1)}</p>` +
    `<div class="row"><span>Le queda</span>${tramosBar(p.pct, p.tramo)}<b>${p.pct} %</b></div>` +
    `<p class="card-text pieza-porque">${esc(p.porque)}</p>` +
    `<p class="hint pieza-hecho">${p.marca ? marcaSvg(p.marca) + " " : ""}${esc(p.hecho)}</p>` +
    (p.estilo ? `<p class="hint pieza-estilo">${esc(p.estilo)}</p>` : "") +
    (p.extra ? `<p class="hint">${esc(p.extra)}</p>` : "") +
    `</details>`
  );
}

/** Tramo 2: el cinto (odre), lo puesto (abrigo) y el título del oficio, para la ficha. */
export function manos2Html(m: { cinto?: string; ropa?: string; titulo?: string; mano?: string } | undefined): string {
  if (!m) return "";
  let h = "";
  if (m.mano) h += `<p class="card-text">${esc(m.mano)}</p>`;
  if (m.titulo) h += `<p class="card-text">🏅 ${esc(m.titulo)}</p>`;
  if (m.ropa) h += `<p class="hint">🧥 ${esc(m.ropa)}</p>`;
  if (m.cinto) h += `<p class="hint">💧 ${esc(m.cinto)}</p>`;
  return h;
}

/** La tarjeta de la repisa, la fosa, los tiestos o las vasijas, con el chip de la reserva (data-act="reserva"). */
export function elabCardHtml(c: ElabCard): string {
  let h = `<h4>${esc(c.titulo)}</h4>`;
  for (const l of c.lineas) h += `<p class="card-text">${esc(l)}</p>`;
  if (c.aviso) h += `<p class="card-text warn">${esc(c.aviso)}</p>`;
  if (c.mejor) h += `<p class="hint">${esc(c.mejor)}</p>`;
  const r = c.reserva;
  if (r) {
    h += `<p class="hint">Cuántas guardar:</p><div class="card-opts reserva-chip" role="group" aria-label="Cuántas guardar">`;
    for (let n = 0; n < 3; n++)
      h += `<button data-act="reserva" data-fam="${r.fam}" data-nivel="${n}"${n === r.nivel ? ' class="on" aria-pressed="true"' : ' class="secondary" aria-pressed="false"'}>${esc(cap(RESERVA_TXT[n]))}</button>`;
    h += `</div><p class="hint">${esc(r.porque)}</p>`;
  }
  // Fase 9, tramo 9c: "Armar a todos" (lo decide el jugador), con lo que cuesta dicho antes.
  const ar = c.armar;
  if (ar) h += `<div class="card-opts"><button data-act="armar" data-on="${ar.on ? 0 : 1}" class="${ar.on ? "secondary" : ""}" aria-pressed="${ar.on}">${ar.on ? "Que solo se arme la guardia" : "⚔ Armar a todos"}</button></div><p class="hint">${esc(ar.porque)}</p>`;
  if (c.encargos?.length) {
    h += `<p class="hint">Encargos:</p>`;
    c.encargos.forEach((e, i) => (h += `<div class="encargo" style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span>${esc(e)}</span><button class="secondary" data-act="encargo-quitar" data-i="${i}" aria-label="Quitar el encargo">✖</button></div>`));
  }
  const q = c.encargar;
  if (q && q.formas.length) h += encargarHtml(q);
  return h;
}

/**
 * El "Encargar" de tres toques (S5): forma → material → para quién. Cada paso aparece al tocar el anterior (lo cablea
 * `cablearEncargo`); "Para la reserva" lo deja en la repisa; para alguien, se hace con lo mejor y le alegra.
 */
function encargarHtml(q: NonNullable<ElabCard["encargar"]>): string {
  if (q.lleno) return `<p class="hint">${esc(ENCARGO_LLENO)}</p>`;
  let h = `<details class="fold encargar"><summary>✋ Encargar una pieza</summary><div class="card-opts enc-paso" data-paso="0">`;
  for (const f of q.formas) h += `<button class="secondary" data-enc-f="${f.f}">${esc(cap(f.nombre))}${f.falta > 0 ? ` · faltan ${f.falta}` : ""}</button>`;
  h += `</div><div class="card-opts enc-paso" data-paso="1" hidden style="display:none"><button class="secondary" data-enc-m="-1">La de siempre</button>`;
  for (const m of q.mats) h += `<button class="secondary" data-enc-m="${m.m}" data-rara="${m.rara ? 1 : 0}">${esc(cap(m.nombre))}${m.rara ? " · rara" : ""} (${m.n})</button>`;
  h += `</div><div class="card-opts enc-paso" data-paso="2" hidden style="display:none"><button class="secondary" data-enc-p="-1">Para la reserva</button>`;
  for (const p of q.personas) h += `<button class="secondary" data-enc-p="${p.pid}">Para ${esc(p.nombre)}</button>`;
  return h + `</div></details>`;
}

/** Cablea el "Encargar" y el ✖ de los encargos en la tarjeta ya puesta. `send` manda la orden "encargo". */
export function cablearEncargo(root: HTMLElement, send: (o: { f: number; mat: number; para: number; mejor: boolean; quitar?: number }) => void, listo: (txt: string) => void): void {
  let f = -1, mat = -1, rara = false;
  const paso = (n: number) =>
    root.querySelectorAll<HTMLElement>(".enc-paso").forEach((d) => {
      d.hidden = Number(d.dataset.paso) !== n;
      d.style.display = d.hidden ? "none" : ""; // .card-opts pone display: flex y le gana a [hidden]
    });
  root.querySelectorAll<HTMLButtonElement>("[data-enc-f]").forEach((b) => b.addEventListener("click", () => ((f = Number(b.dataset.encF)), paso(1))));
  root.querySelectorAll<HTMLButtonElement>("[data-enc-m]").forEach((b) => b.addEventListener("click", () => ((mat = Number(b.dataset.encM)), (rara = b.dataset.rara === "1"), paso(2))));
  root.querySelectorAll<HTMLButtonElement>("[data-enc-p]").forEach((b) =>
    b.addEventListener("click", () => {
      const para = Number(b.dataset.encP);
      if (f < 0) return;
      send({ f, mat, para, mejor: para >= 0 || rara });
      listo("✋ Encargado: lo hacen antes que lo de la reserva.");
    }),
  );
  root.querySelectorAll<HTMLButtonElement>('[data-act="encargo-quitar"]').forEach((b) =>
    b.addEventListener("click", () => {
      send({ f: 0, mat: 0, para: -1, mejor: false, quitar: Number(b.dataset.i) });
      listo("✖ Se quitó el encargo.");
    }),
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
