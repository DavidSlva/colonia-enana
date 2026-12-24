/**
 * La pantalla de la caída (ficha "La caída y la ruina que queda" en docs/diseno.md): reemplaza al cuerpo de "Fin de un
 * capítulo" cuando la partida tiene mundo. Dice quién quedó al final, el último año en orden (cada eslabón con su icono,
 * cuándo, cuántos hechos y cuántos murieron), lo que más pesó, lo que queda en el mundo (la ruina con su causa, las piezas
 * con nombre, las tumbas y el altar) y que la próxima partida en este mundo la encontrará. Se carga con import() por
 * paneles.ts (no está en el primer cuadro). Pura: arma HTML.
 */
import type { Caida } from "../core/historia/caida";
import { CAIDA, ESLABON, PESO } from "../content/caida";
import { TIPO_SITIO } from "../content/historia";
import { esc } from "./colony-ui";

/** El cuerpo de la pantalla de la caída. */
export function caidaHtml(c: Caida): string {
  const fueron = c.como === "se_fueron";
  const cab =
    `<p class="card-meta">Año ${c.anio}</p>` +
    `<h2 class="caida-t">${esc(fueron ? CAIDA.tituloIda(c.nombre) : CAIDA.titulo(c.nombre))}</h2>` +
    (c.glosa ? `<p class="caida-glosa">«${esc(c.glosa)}»</p>` : "") +
    `<p class="card-text">${esc(fueron ? CAIDA.seFueron(c.nombre, c.vivos) : CAIDA.nadie(c.nombre))}` +
    (c.ultimo ? ` ${esc(CAIDA.ultimo(c.ultimo.nombre, c.ultimo.causa))}` : "") +
    `</p>`;
  const cadena = c.cadena.length
    ? `<ol class="caida-cadena">${c.cadena
        .map((e, i) => {
          const ic = ESLABON[e.k];
          const fuerte = e.k === c.principal ? " caida-fuerte" : "";
          return (
            `<li class="caida-es${fuerte}"><span class="caida-ico" aria-hidden="true">${ic.ico}</span>` +
            `<span class="caida-li"><b>${esc(ic.nombre)}</b> ${esc(c.lineas[i] ?? "")}` +
            (e.x ? `<small>«${esc(e.x)}»</small>` : "") +
            `</span></li>`
          );
        })
        .join("")}</ol>`
    : `<p class="hint">${esc(CAIDA.sinCadena)}</p>`;
  const pr = c.cadena.find((e) => e.k === c.principal);
  const peso = pr ? `<h4>${esc(CAIDA.pesoTitulo)}</h4><p class="card-text">${esc(CAIDA.peso(PESO[pr.k][0].toUpperCase() + PESO[pr.k].slice(1), pr.m, c.muertosAnio))}</p>` : "";
  const tipo = TIPO_SITIO[c.legado.sitios[0]?.tipo ?? "aldea"];
  const queda: string[] = [CAIDA.queda(tipo, c.frase)];
  if (c.piezas.length) queda.push(CAIDA.piezas(c.piezas.length));
  if (c.tumbas) queda.push(CAIDA.tumbas(c.tumbas));
  if (c.altares) queda.push(CAIDA.altar(c.altares));
  const piezas = c.piezas.length
    ? `<ul class="sum-list caida-piezas">${c.piezas
        .slice(0, 4)
        .map((p) => `<li><b>${esc(p.nombre)}</b> «${esc(p.glosa)}», ${esc(p.que)} de ${esc(p.autor)}</li>`)
        .join("")}</ul>`
    : "";
  return (
    cab +
    `<h4>${esc(CAIDA.cadenaTitulo)}</h4>` +
    cadena +
    peso +
    `<h4>${esc(CAIDA.quedaTitulo)}</h4><p class="card-text">${queda.map(esc).join(" ")}</p>` +
    piezas +
    `<p class="card-text caida-otra">🏚 ${esc(CAIDA.otraPartida)}</p><p class="hint">${esc(CAIDA.otraHint)}</p>`
  );
}
