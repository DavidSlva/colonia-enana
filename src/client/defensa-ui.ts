/**
 * Fase 9, tramo 9b: el panel 🛡 Defensa (Menú → 🛡 Defensa). La guardia con su ajuste de tres niveles y lo que cuesta,
 * armar a todos, el techo suelto y anegar la vega (decisiones del jugador, cada una con lo que pierde), las obras de
 * defensa que la colonia puso sola (con Quitar y No aquí) y los que están a la puerta. Datos: `SlowInfo.defensa`
 * (src/core/defensa, `slow()`). Se carga con import() desde paneles.ts. Los botones dicen su acción con
 * `data-defensa`; main.ts manda la orden `{type: "defensa"}`.
 */
import type { DefensaSlow } from "../core/defensa";
import type { MiliciaVista } from "../core/milicia";
import { esc } from "./colony-ui";
import { MILICIA_TX, CampoMil } from "../content/milicia";

/** Las escuadras abiertas antes de volver a pintar (se conservan: `data-k` de cada `<details>`). */
function abiertas(): Set<string> {
  if (typeof document === "undefined") return new Set();
  return new Set(Array.from(document.querySelectorAll<HTMLElement>("#defensa-body details[open]"), (d) => d.dataset.k ?? ""));
}

/**
 * "Organizar en paz": una tarjeta por escuadra (cerrada, con su resumen; abierta, sus ajustes). Cada botón pasa al valor
 * siguiente y lo manda explícito (`data-defensa="mil" data-n data-p data-pos`); "(cabo)" marca lo que no tocaste.
 */
export function miliciaHtml(m: MiliciaVista, abiertasK = abiertas()): string {
  const T = MILICIA_TX;
  const h: string[] = [`<h3>${T.titulo}</h3><p class="def-costo">${esc(T.ayuda)}</p>`];
  const cabo = (v: number) => (v < 0 ? ` <span class="mil-cabo">${T.cabo}</span>` : "");
  const boton = (n: number, campo: number, sig: number, txt: string, mio: number, que = "") =>
    `<button type="button" class="def-dec mil${mio >= 0 ? " on" : ""}" data-defensa="mil" data-n="${n}" data-p="${campo}" data-pos="${sig}"><span>${txt}${cabo(mio)}</span>${que ? `<small>${esc(que)}</small>` : ""}</button>`;
  const nE = m.esc.length;
  m.esc.forEach((e, n) => {
    const pa = e.pa >= 0 ? e.pa : e.paCabo;
    const fo = e.fo >= 0 ? e.fo : e.foCabo;
    const pr = e.pr;
    const resumen = `${T.papelIcono[pa]} ${esc(T.escuadra(e.cabo))} <small>${e.gente.length} · ${esc(T.papel[pa])}${pr >= 0 ? ` · ${esc(T.practica[pr])}: ${T.grado(e.grados[pr])}` : ""}${e.lazos ? ` · ${T.lazos(e.lazos)}` : ""}</small>`;
    h.push(`<details class="mil-esc" data-k="${n}"${abiertasK.has(String(n)) ? " open" : ""}><summary>${resumen}</summary>`);
    h.push(boton(n, CampoMil.Papel, e.pa >= 5 ? -1 : e.pa + 1, `${T.papelIcono[pa]} ${esc(T.papel[pa])}`, e.pa, T.papelQue[pa]));
    const prTxt = pr >= 0 ? `${T.practica[pr]}: ${T.grado(e.grados[pr])}` : T.practicaSiempre;
    h.push(boton(n, CampoMil.Practica, pr >= 3 ? -1 : pr + 1, `🎯 ${esc(prTxt)}`, pr, pr >= 0 ? T.practicaQue[pr] : ""));
    const es = e.es >= 0 ? e.es : 0;
    h.push(boton(n, CampoMil.Espera, e.es < 0 ? 1 : e.es >= 2 ? -1 : e.es + 1, `⏳ ${esc(T.espera[es])}`, e.es, T.esperaQue[es]));
    h.push(boton(n, CampoMil.Forma, e.fo < 0 ? 1 - e.foCabo : -1, `▦ ${esc(T.forma[fo])}`, e.fo));
    if (pa !== 5) h.push(boton(n, CampoMil.Modo, e.mo >= (pa === 2 ? 2 : 1) ? -1 : e.mo + 1, `⚔ ${esc(e.mo >= 0 ? T.modo[e.mo] : T.modoCabo)}`, e.mo));
    h.push(boton(n, CampoMil.Sigue, e.si === 1 ? -1 : 1, `🏃 ${esc(T.sigue[e.si === 1 ? 1 : 0])}`, e.si, e.si === 1 ? T.sigueQue : ""));
    const vu = [25, 50, 100];
    const sigVu = e.vu < 0 ? 25 : vu.indexOf(e.vu) >= 2 || vu.indexOf(e.vu) < 0 ? -1 : vu[vu.indexOf(e.vu) + 1];
    h.push(boton(n, CampoMil.Vuelve, sigVu, `↩ ${esc(e.vu >= 0 ? T.vuelve(e.vu) : "Vuelven cuando lo diga el cabo")}`, e.vu));
    h.push(`<ul class="def-guardia">${e.gente
      .map((g) => {
        const dest = n + 1 < nE ? n + 1 : -1;
        return `<li>${esc(g.nombre)}${g.lazos ? ` <small>♥ ${g.lazos}</small>` : ""}<button type="button" data-defensa="mil" data-n="${dest}" data-p="${CampoMil.Pasa}" data-pos="${g.p}">${dest >= 0 ? T.pasaA(dest) : T.pasaCasa}</button></li>`;
      })
      .join("")}</ul>`);
    if (e.lazos) h.push(`<p class="def-costo">${esc(T.lazosQue)}</p>`);
    if (e.propia) h.push(`<button type="button" class="def-dec mil" data-defensa="mil" data-n="${n}" data-p="${CampoMil.Cabo}" data-pos="-1">${T.aLoDelCabo}</button>`);
    h.push(`</details>`);
  });
  if (m.casa.length)
    h.push(`<p><b>${T.quedan}</b> <small>${esc(T.quedanQue)}</small></p><ul class="def-guardia">${m.casa.map((g) => `<li>${esc(g.nombre)}<button type="button" data-defensa="mil" data-n="0" data-p="${CampoMil.Pasa}" data-pos="${g.p}">${T.vuelveEsc}</button></li>`).join("")}</ul>`);
  h.push(`<button type="button" class="def-dec${m.ninos ? " on" : ""}" data-defensa="mil" data-n="0" data-p="${CampoMil.Ninos}" data-pos="${m.ninos ? 0 : 1}">🧒 ${esc(T.ninos[m.ninos])}<small>${esc(T.ninosQue[m.ninos])}</small></button>`);
  h.push(`<p class="def-costo">${esc(m.costo)}</p>`);
  return h.join("");
}

export function defensaHtml(d: DefensaSlow | null | undefined): string {
  if (!d) return `<p>No hay nada que defender todavía.</p>`;
  const h: string[] = [];
  if (d.amenaza) h.push(`<p class="def-amenaza">⚠ ${esc(d.amenaza)}</p>`);
  for (const x of d.hostiles)
    h.push(`<p class="def-hostil">🏕 <b>${esc(x.nombre)}</b>: ${x.n}, ${esc(x.fase)}${x.postura ? ` (${esc(x.postura)})` : ""}${x.comida ? `; les queda comida para ${x.comida} día${x.comida === 1 ? "" : "s"}` : ""}.</p>`);
  h.push(`<h3>Guardia</h3><div class="def-niveles" role="radiogroup">`);
  d.niveles.forEach((n, i) =>
    h.push(`<button type="button" role="radio" aria-checked="${i === d.nivel}" class="${i === d.nivel ? "on" : ""}" data-defensa="nivel" data-n="${i}">${esc(n.nombre)}<small>${n.n}</small></button>`));
  h.push(`</div><p class="def-costo">${esc(d.costo.charAt(0).toUpperCase() + d.costo.slice(1))}${d.practica ? ". Practican unas horas por día." : ". En paz no practican."}</p>`);
  if (d.guardia.length)
    h.push(`<ul class="def-guardia">${d.guardia.map((g) => `<li>${esc(g.nombre)} <small>Combate ${g.combate}${g.secuela ? `, ${esc(g.secuela)}` : ""}</small><button type="button" data-defensa="guardia" data-p="${g.p}" aria-label="Sacar de la guardia">Sacar</button></li>`).join("")}</ul>`);
  if (d.milicia && d.milicia.esc.length) h.push(miliciaHtml(d.milicia));
  h.push(`<h3>Lo que decides tú</h3>`);
  h.push(`<button type="button" class="def-dec${d.armar ? " on" : ""}" data-defensa="armar" data-on="${d.armar ? 0 : 1}">🗡 Armar a todos: ${d.armar ? "sí" : "no"}<small>Cada adulto pelea con un palo aguzado; los niños quedan adentro.</small></button>`);
  if (d.techo) h.push(`<button type="button" class="def-dec" data-defensa="techo">🪨 Techo suelto en la galería<small>Cae una sola vez sobre los que entren; la galería se pierde.</small></button>`);
  if (d.vega) h.push(`<button type="button" class="def-dec" data-defensa="vega">🌊 Anegar la vega<small>Barro para el que venga un mes; se pierde la cosecha de arriba.</small></button>`);
  if (d.obras.length) {
    h.push(`<h3>Obras de defensa</h3><ul class="def-obras">`);
    for (const o of d.obras)
      h.push(`<li>${o.icono} ${esc(o.nombre)} <small>${esc(o.estado)}. ${esc(o.causa)}</small><span><button type="button" data-defensa="quitar" data-pos="${o.pos}">Quitar</button><button type="button" data-defensa="noaqui" data-pos="${o.pos}">No aquí</button></span></li>`);
    h.push(`</ul>`);
  }
  if (d.cautivos) h.push(`<p>Tenemos ${d.cautivos} cautivo${d.cautivos === 1 ? "" : "s"}, vigilados; vuelven con la paz.</p>`);
  if (d.fuerza.length) h.push(`<h3>Lo que ven de nosotros</h3><p class="def-fuerza">${d.fuerza.map(esc).join(" · ")}</p>`);
  return h.join("");
}
