/**
 * "Magia y dioses", MD3: lo mínimo de la pantalla para que las maldiciones y las reliquias se lean ("Ficha de vista
 * MD3" de docs/diseno.md): la franja de la ficha ("☾ Maldito: El Desvelado", por qué y cómo se levanta) y la sección
 * del panel 🗿 (reliquias con "Sacar", "Proponer una reliquia" y los malditos). La franja de la tarjeta la arma el
 * núcleo (`Dioses.tarjeta`); el 3D es de MD5 (`DiosesFoto.malditos`, `reliquias`). Los botones llevan `data-reliquia`
 * con la orden en JSON: main.ts la manda tal cual. Se carga con `import()` (por people-ui y dioses-ui).
 */
import type { PersonMsg, PantheonMsg } from "../core/protocol";
import { MALDICIONES_MD3 } from "../content/dioses";
import { esc } from "./colony-ui";

const dato = (o: unknown) => esc(JSON.stringify(o));

/** La franja de la ficha. */
export function maldicionFichaHtml(m: NonNullable<PersonMsg["maldicion"]>): string {
  const P = MALDICIONES_MD3.panel;
  let h = `<div class="magia-ficha maldicion-ficha"><b>☾ ${esc(m.titulo)}</b>`;
  h += `<p class="hint">${esc(m.porque)}</p>`;
  h += `<p class="hint">${esc(P.levanta)}: ${esc(m.levantar)}</p>`;
  if (m.sabida || m.apartado) h += `<p class="hint warn">${esc([m.sabida ? P.sabe : "", m.apartado ? P.apartado : ""].filter(Boolean).join(" · "))}</p>`;
  return h + `</div>`;
}

/** La sección del panel 🗿: reliquias (con Sacar), Proponer una reliquia y los malditos. */
export function maldicionesPanelHtml(p: PantheonMsg): string {
  const v = p.maldiciones;
  if (!v) return "";
  const P = MALDICIONES_MD3.panel;
  let h = `<section class="magia-panel maldiciones-panel">`;
  if (v.reliquias.length) {
    h += `<h4>✦ ${esc(P.reliquias)}</h4><ul class="dios-lista">`;
    for (const r of v.reliquias)
      h += `<li class="reliquia">${esc(r.nombre)} · ${esc(r.diosNombre)} <small>(${esc(P.poder)})</small> <button class="magia-btn" data-reliquia="${dato({ type: "reliquia", act: "sacar", pieza: r.nid })}">${esc(P.sacar)}</button></li>`;
    h += `</ul>`;
  }
  for (const d of v.proponer) h += `<button class="magia-btn" data-reliquia="${dato({ type: "reliquia", act: "proponer", dios: d.dios })}">${esc(P.proponer)} · ${esc(d.nombre)}</button>`;
  if (v.malditos.length) {
    h += `<h4>☾ ${esc(P.malditos)}</h4><ul class="dios-lista">`;
    for (const m of v.malditos)
      h += `<li class="warn"><b>${esc(m.nombre)}</b>: ${esc(m.mal)} (${esc(m.dios)}). ${esc(m.causa)} <small>${esc(P.levanta)}: ${esc(m.levantar)}${m.sabida ? ` · ${esc(P.sabe)}` : ""}${m.apartado ? ` · ${esc(P.apartado)}` : ""}</small></li>`;
    h += `</ul>`;
  }
  return h + `</section>`;
}
