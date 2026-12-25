/**
 * Fase 6a ("Se acomodan solos"): la parte de la tarjeta de casilla que habla de una obra que la colonia hizo (o va a
 * hacer) sola, de una zona "No aquí" y de lo que espera tu sí; y el ajuste "¿Cuánto hacen solos?" (cimiento 13e) con su
 * ícono de la barra. Sin estado: HTML a partir de TileMsg.obra / TileMsg.noObras (systems/obras.ts).
 * Botones de 44 px: data-act="obra" con data-do="noaqui" | "permitir" | "si" | "no" | "mover" | "asino" |
 * "solos" (Demoler va con data-act="construir"); data-autonomia="0" | "1" | "2"; en el ajuste, data-solos="<tipo>" ("Que lo hagan solos").
 * Fase 6a-2: el cuarto deducido (cimiento 13d) con su nombre, su porqué y su efecto; Mover y Así no para todo lo que
 * hacen solos; con obra, la tarjeta se titula con la obra (REV6A-11, el título lo pone place-ui.ts).
 */
import type { ObraInfo, CuartoInfo, TallerInfo } from "../core/systems/obras";
import { AUTONOMIA, AUTONOMIA_TITULO, PIDEN, ASI_NO, SALA_TARJETA } from "../content/obras";
import { esc } from "./colony-ui";
import { autonomiaIcon } from "./obras-hud";
export { autonomiaIcon };

/** El título de la tarjeta de una casilla con obra (REV6A-11): la obra, no la casilla. */
export function obraTitulo(o: ObraInfo): string {
  return `${o.icono ?? "🛏"} ${esc(o.nombre)}`;
}

/** Qué dice la etiqueta de estado de la obra. */
function obraTag(o: ObraInfo): string {
  return o.pide ? "Te lo piden" : o.estado === "fantasma" ? "Lo harán solos" : o.estado === "en obra" ? "Lo están haciendo solos" : "Lo hicieron solos";
}

/**
 * Los cuartos que no son para dormir (su efecto se lee como "Para qué", no "Al dormir"): taller, cocina, despensa y
 * los de Z1 (E5): curar y aislar (`CuartoFn` de content/obras.ts).
 */
const PARA_QUE: ReadonlySet<number> = new Set([4, 6, 7, 8, 9, 10]);

/** El cuarto deducido: nombre, por qué se llama así y qué da dormir ahí (cimiento 13d). */
export function cuartoHtml(c: CuartoInfo): string {
  const q = c.calidad;
  const tramo = q ? ` <span class="tramo tramo-${q.tramo}">· ${esc(q.nombre)}</span>` : "";
  let h =
    `<div class="cuarto"><p class="cuarto-nombre">🚪 <b>${esc(c.nombre)}</b>${tramo}</p>` +
    `<ul class="family tile-facts"><li><span class="fk">¿Por qué?</span><span class="fv">${esc(c.porque)}</span></li>` +
    `<li><span class="fk">${PARA_QUE.has(c.fn) ? "Para qué" : "Al dormir"}</span><span class="fv">${esc(c.efecto)}</span></li>`;
  // Fase 6a, tramo 2: el tramo de calidad con lo que sumó y restó, lo que falta para subir y lo que da al despertar.
  if (q) {
    const extra = [q.sube, q.efecto].filter(Boolean).map(esc).join(" ");
    h += `<li><span class="fk">¿Por qué ${esc(q.nombre)}?</span><span class="fv">${q.causas.map(esc).join(" · ")}${extra ? `<br><small>${extra}</small>` : ""}</span></li>`;
  }
  return h + `</ul></div>`;
}

const TALLER_ICONO = ["🔨", "🍲"];

/** Fase 6a, tramo 2: el taller deducido (contrato de la 6g): su grado, lo que da al lugar y lo que le falta. */
export function tallerHtml(t: TallerInfo): string {
  const cls = t.falta.length === 0 ? "ok" : t.grado <= 1 ? "warn" : "";
  return (
    `<div class="taller"><p class="cuarto-nombre">${TALLER_ICONO[t.tipo] ?? "🔨"} <b>${esc(t.nombre)}</b></p>` +
    `<ul class="family tile-facts">` +
    (t.texto ? `<li><span class="fk">Dónde</span><span class="fv">${esc(t.texto)}</span></li>` : "") +
    `<li><span class="fk">Lugar</span><span class="fv">${esc(t.lugarTxt)}</span></li>` +
    `<li><span class="fk">Falta</span><span class="fv ${cls}">${esc(t.faltaTxt)}</span></li></ul></div>`
  );
}

/**
 * Tarjeta de la obra sola: para quién, cuándo, ¿Por qué? y ¿Por qué aquí?, el cuarto donde está; con Mover, Demoler
 * (el mismo del menú 🔨: un colono la desarma; si todavía es fantasma, se va al instante) y
 * No aquí (o Sí / Mover / No si espera tu sí) y, abajo, "Así no" para ese tipo de obra. El título (la obra) va arriba,
 * en `obraTitulo`; `conTitulo` lo repite aquí (cuando la casilla tiene su propio título).
 */
export function obraHtml(o: ObraInfo, conTitulo = false): string {
  let h = conTitulo ? `<h4>${obraTitulo(o)} <small>· ${obraTag(o)}</small></h4>` : `<p class="card-meta obra-tag">${obraTag(o)}</p>`;
  h += `<p class="card-text">${esc(o.para)}. ${esc(o.cuando)}</p>`;
  h += `<ul class="family tile-facts">`;
  h += `<li><span class="fk">¿Por qué?</span><span class="fv">${esc(o.causa)}</span></li>`;
  if (o.porque.length) h += `<li><span class="fk">¿Por qué aquí?</span><span class="fv">${o.porque.map(esc).join(" · ")}</span></li>`;
  h += `</ul>`;
  h += `<p class="hint">${esc(o.texto)}${o.nota ? ` ${esc(o.nota)}` : ""}</p>`;
  if (o.cuarto) h += cuartoHtml(o.cuarto);
  // Salas equipadas (systems/salas.ts): el tramo de la sala, lo que tiene, lo que le falta para digno y lo que da.
  if (o.sala) {
    const sa = o.sala;
    h +=
      `<div class="cuarto sala-eq"><p class="cuarto-nombre">🪑 <b>${esc(sa.titulo ?? o.nombre)}</b> <span class="tramo tramo-${sa.tramo}">· ${esc(sa.nombre)}</span></p>` +
      `<ul class="family tile-facts"><li><span class="fk">${SALA_TARJETA.tiene}</span><span class="fv">${sa.tiene.map(esc).join("<br>")}</span></li>` +
      `<li><span class="fk">${SALA_TARJETA.falta}</span><span class="fv">${sa.falta.length ? sa.falta.map(esc).join("<br>") : SALA_TARJETA.completo}</span></li>` +
      `<li><span class="fk">${SALA_TARJETA.da}</span><span class="fv">${esc(sa.da)}</span></li></ul></div>`;
  }
  const mover = o.mover || o.moverTxt ? `<button data-act="obra" data-do="mover">↔ Mover</button>` : "";
  if (o.pide)
    h +=
      `<div class="card-opts"><button data-act="obra" data-do="si">${o.mover ? "Sí" : PIDEN.si}</button>` +
      mover +
      `<button data-act="obra" data-do="no" class="secondary">${PIDEN.no}</button></div>`;
  else
    h +=
      `<div class="card-opts obra-opts">${mover}` +
      (o.sinQuitar ? "" : o.cava ? `<button data-act="obra" data-do="quitar" class="secondary">✕ Quitar</button>` : `<button data-act="construir" data-do="demoler" class="secondary">🗑 Demoler</button>`) +
      `<button data-act="obra" data-do="noaqui" class="secondary">⊘ No aquí</button></div>`;
  if (o.asiNo === "poner")
    h += `<div class="card-opts obra-asino"><button data-act="obra" data-do="asino" class="secondary">${esc(ASI_NO.boton)}<span class="opt-note">${esc(ASI_NO.ayuda(ASI_NO.plural[o.tipo ?? 0] ?? ""))}</span></button></div>`;
  else if (o.asiNo === "quitar")
    h += `<div class="card-opts obra-asino"><button data-act="obra" data-do="solos" class="secondary">${esc(ASI_NO.volver)}</button></div>`;
  return h;
}

/** Zona "No aquí": el porqué y Permitir. */
export function noObrasHtml(text: string): string {
  return `<p class="hint">⊘ ${esc(text)}</p><div class="card-opts"><button data-act="obra" data-do="permitir">Permitir</button></div>`;
}


/** El ajuste "¿Cuánto hacen solos?": tres botones de 44 px con su línea; el elegido, marcado; y lo que pasaste a pedido. */
export function autonomiaHtml(nivel: number, asiNo: number[] = []): string {
  let h = `<h3 class="au-title">${autonomiaIcon(nivel)} ${esc(AUTONOMIA_TITULO)}</h3><div class="au-opts">`;
  AUTONOMIA.forEach((a, i) => {
    h += `<button type="button" class="opt au-opt" data-autonomia="${i}" aria-pressed="${i === nivel}">${autonomiaIcon(i)}<span><b>${esc(a.nombre)}</b><small>${esc(a.linea)}</small></span></button>`;
  });
  h += `</div><p class="hint">La guerra, la era, las ciudades nuevas y las leyes las decides siempre tú.</p>`;
  if (asiNo.length) {
    h += `<h4>${esc(ASI_NO.lista)}</h4><ul class="family asino-list">`;
    for (const t of asiNo)
      h += `<li><span class="fk">${esc(cap(ASI_NO.plural[t] ?? ""))}</span><button type="button" class="link" data-solos="${t}">${esc(ASI_NO.volver)}</button></li>`;
    h += `</ul>`;
  }
  return h;
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** El pie de la primera carta de propuesta: el ajuste, con el nivel de ahora. */
export function autonomiaPie(nivel: number): string {
  return `<button type="button" class="link card-pie" data-autonomia-abrir="1">${autonomiaIcon(nivel)} ${esc(AUTONOMIA_TITULO)} <b>${esc(AUTONOMIA[nivel]?.nombre ?? "")}</b> ▸</button>`;
}
