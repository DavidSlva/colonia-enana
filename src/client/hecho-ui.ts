/**
 * Fase 6g, tramo 3: la pestaña "Hecho a mano" del almacén (ficha §"Ver lo que hay" de "Elaboración"). Una fila por
 * familia (herramientas, recipientes, ropa, muebles) con su ícono, cuántas hay, una barra chica de calidades (cinco
 * tramos con su color) y la reserva ("14 de 20") con su ajuste de tres niveles; tocar la fila abre sus formas con su
 * cuenta y las piezas con nombre. Abajo, lo del taller (cuero, ovillos, telas, mantas). Va en `paneles.ts` (cargado
 * con import()). Solo arma HTML y engancha los chips: los datos llegan en la foto lenta (`slow.hecho`).
 */
import type { HechoVista } from "../core/elaboracion";
import { OFICIOS, GRADOS } from "../content/formas";
import { esc } from "./colony-ui";
import { RESERVA_TXT } from "./elab-ui";

/** Colores de los cinco tramos de calidad (tosco, común, bueno, fino, de maestro u obra), legibles en gris. */
const COLOR_GRADO = ["#6e5a4a", "#9a948a", "#7aa05a", "#5a8ac8", "#e6c25a"] as const;
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** "2 finos", "3 comunes", "1 de maestro". */
const plural = (n: number, g: number) => (n === 1 || g === 4 ? GRADOS[g].nombre : g === 1 ? "comunes" : `${GRADOS[g].nombre}s`);
/** Las familias abiertas: el almacén se redibuja con cada foto y no debe cerrar lo que el jugador abrió. */
const abiertas = new Set<number>();

export function hechoStoreHtml(h: HechoVista | null | undefined): string {
  if (!h) return "";
  const filas: string[] = [];
  for (const f of h.familias) {
    if (f.n === 0 && !f.reserva) continue;
    const barra = f.n
      ? `<span class="hecho-barra" aria-hidden="true">${f.grados
          .map((n, g) => (n ? `<span style="flex:${n};background:${COLOR_GRADO[g]}"></span>` : ""))
          .join("")}</span>`
      : "";
    const grados = f.grados.map((n, g) => (n ? `${n} ${plural(n, g)}` : "")).filter(Boolean).join(" · ");
    const res = f.reserva ? `<span class="hecho-res">${esc(OFICIOS.reservaDe(f.reserva.hay, f.reserva.pide))}</span>` : "";
    let cuerpo = "";
    if (f.formas.length) cuerpo += `<p class="hint">${f.formas.map((x) => `${x.n} ${esc(x.nombre)}`).join(" · ")}</p>`;
    if (grados) cuerpo += `<p class="hint">${esc(grados)}</p>`;
    if (f.nombres.length)
      cuerpo += `<p class="hint"><b>${esc(OFICIOS.conNombre)}</b></p>${f.nombres
        .map((p) => `<p class="hint">✦ <b>${esc(p.w)}</b>${p.g && p.g !== p.w ? ` <i>(${esc(p.g)})</i>` : ""}: ${esc(p.pieza)}${p.de ? `, de ${esc(p.de)}` : ""}</p>`)
        .join("")}`;
    if (f.reserva) {
      cuerpo += `<div class="card-opts reserva-chip" role="group" aria-label="Cuántas guardar">`;
      for (let n = 0; n < 3; n++)
        cuerpo += `<button data-act="reserva" data-fam="${f.fam}" data-nivel="${n}"${n === f.reserva.nivel ? ' class="on" aria-pressed="true"' : ' class="secondary" aria-pressed="false"'}>${esc(cap(RESERVA_TXT[n]))}</button>`;
      cuerpo += `</div>`;
    }
    if (!cuerpo) cuerpo = `<p class="hint">${esc(OFICIOS.sinPiezas)}</p>`;
    filas.push(
      `<details class="hecho-fila" data-fam="${f.fam}"${abiertas.has(f.fam) ? " open" : ""}><summary><span class="hecho-nom">${esc(OFICIOS.familia[f.fam] ?? "")}</span><b>${f.n}</b>${barra}${res}</summary>${cuerpo}</details>`,
    );
  }
  let html = `<h4>${esc(OFICIOS.hechoTitulo)}</h4>`;
  html += filas.length ? filas.join("") : `<p class="hint">${esc(OFICIOS.sinPiezas)}</p>`;
  if (h.oficios.length) html += `<p class="hint"><b>${esc(OFICIOS.oficiosTitulo)}:</b> ${h.oficios.map(esc).join(" · ")}</p>`;
  if (h.estilo) html += `<p class="hint">${esc(h.estilo)}</p>`;
  return `<div class="store-place hecho-store">${html}</div>`;
}

/** Engancha los chips de la reserva de la pestaña (el mismo mensaje que la tarjeta de la repisa). */
export function bindHechoStore(el: HTMLElement, cb: (fam: number, nivel: number) => void): void {
  el.querySelectorAll<HTMLDetailsElement>(".hecho-fila").forEach((d) =>
    d.addEventListener("toggle", () => {
      const fam = Number(d.dataset.fam);
      if (d.open) abiertas.add(fam);
      else abiertas.delete(fam);
    }),
  );
  el.querySelectorAll<HTMLButtonElement>('.hecho-store [data-act="reserva"]').forEach((b) =>
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      cb(Number(b.dataset.fam), Number(b.dataset.nivel));
    }),
  );
}
