/**
 * Enfermería E5: la pantalla de la enfermería que no es la ficha (la franja Salud está en people-ui.ts).
 *  - LA LISTA DE HERIDOS (🩹, triage de un vistazo): en el orden de la fila, cada herido con el color de su tramo, su
 *    herida, la atención que tuvo y quién lo atiende o cuántos hay antes; "Primero a {n}" y "Ficha" (abre la ficha: la
 *    cámara no se mueve). Botones de 44 px o más: data-primero="persona", data-ficha="persona".
 *  - EL CUARTO DE CURAR en la tarjeta de casilla (E-V7): grado, camas limpias y lo que le falta.
 * Sin estado: HTML a partir de `Snapshot.enfermeria` (E1) y `TileMsg.cuartoCurar`. Se carga con import() (paneles.ts).
 */
import type { EnfermeriaView, HeridoVista, CuartoCurarVista } from "../core/enfermeria/api";
import { CLASE_NOMBRE, FICHA, GRADO_NOMBRE, TRIAGE, SALUD, CUARTO_CURAR_TARJETA, MAL_NOMBRE } from "../content/enfermeria";
import { esc } from "./colony-ui";
import { TICKS_PER_DAY } from "../core/calendar";

const primer = (n: string) => n.split(" ")[0] ?? n;

/** Lo que tiene, en pocas palabras: "Herida grave · Hueso roto". */
export function queTiene(v: HeridoVista): string {
  const herida = v.tramo === "muerte" ? FICHA.muerte : v.tramo === "fiebre" ? FICHA.fiebre : v.gravedad >= 1 ? FICHA.grave : FICHA.leve;
  // E4: quien solo tiene un mal dice el mal; herido y enfermo, las dos cosas.
  const que = v.mal ? (v.soloMal || v.enfermo === undefined ? MAL_NOMBRE[v.mal] : `${herida} · ${MAL_NOMBRE[v.mal]}`) : herida;
  return v.clase ? `${que} · ${CLASE_NOMBRE[v.clase]}` : que;
}

/** En qué va: quién lo atiende, si lo pediste primero, o cuántos hay antes. */
function enQueVa(v: HeridoVista): string {
  if (v.atiende >= 0 && v.atiendeNombre) return SALUD.atiende(v.atiendeNombre);
  if (v.primero) return FICHA.primeroHecho;
  if (v.lugar === 0) return SALUD.proximo;
  if (v.lugar > 0) return SALUD.antes(v.lugar);
  return v.grado && v.atiendeNombre ? SALUD.atendio(v.atiendeNombre) : SALUD.nadieCura;
}

/** Los heridos en el orden de la fila (los que no están en ella, al final). */
export function ordenHeridos(hs: readonly HeridoVista[]): HeridoVista[] {
  const k = (v: HeridoVista) => (v.lugar >= 0 ? v.lugar : 1000 + v.persona);
  return [...hs].sort((a, b) => (a.primero !== b.primero ? (a.primero ? -1 : 1) : k(a) - k(b)));
}

/** La lista de heridos del triage, de un vistazo. */
export function heridosHtml(v: EnfermeriaView | undefined): string {
  const hs = v ? ordenHeridos(v.heridos) : [];
  if (!hs.length) return `<p class="hint">${esc(SALUD.vacia)}</p>`;
  let h = `<p class="hint">${esc(SALUD.reglaFila)}</p><ul class="heridos">`;
  for (const x of hs) {
    const horas = x.plazoHoras ?? (x.quedan >= 0 ? Math.round(x.quedan / (TICKS_PER_DAY / 24)) : -1);
    const riesgo = x.tramo === "muerte" && horas >= 0 ? SALUD.plazo(horas) : x.riesgo;
    const at = x.grado ? SALUD.atencion(GRADO_NOMBRE[x.grado]) : SALUD.sinAtencion;
    h +=
      `<li class="herido tramo-${x.tramo}"><div class="herido-txt"><b>${esc(x.nombre)}</b>` +
      `<span>${esc(queTiene(x))}</span>` +
      `<span><i class="grado ${x.grado ? `grado-${x.grado}` : "grado-nada"}">${esc(at)}</i> ${esc(riesgo)}</span>` +
      `<small>${x.grado && x.atiende < 0 ? "" : `${esc(TRIAGE[x.tramo])} · `}${esc(enQueVa(x))}</small></div><div class="herido-btns">`;
    if (x.lugar > 0 && !x.primero && x.atiende < 0) h += `<button type="button" data-primero="${x.persona}">${esc(TRIAGE.primero.replace("{n}", primer(x.nombre)))}</button>`;
    h += `<button type="button" class="secondary" data-ficha="${x.persona}">${esc(SALUD.ficha)}</button></div></li>`;
  }
  return h + `</ul>`;
}

/** El cuarto de curar en la tarjeta de su casilla (E-V7). */
export function cuartoCurarHtml(c: CuartoCurarVista): string {
  const T = CUARTO_CURAR_TARJETA;
  const partes = [T.grado(GRADO_NOMBRE[c.grado]), T.camas(c.limpias, c.camas)];
  if (c.delJugador) partes.push(T.tuyo);
  const falta = c.falta.length ? T.falta(c.falta.join(", ")) : T.nadaFalta;
  return `<ul class="family tile-facts cuarto-curar"><li><span class="fk">🩹 Curar</span><span class="fv">${esc(partes.join(" · "))}</span></li>` +
    `<li><span class="fk">Lugar</span><span class="fv ${c.falta.length ? "warn" : "ok"}">${esc(falta)}</span></li></ul>`;
}
