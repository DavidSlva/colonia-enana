/**
 * Lápida de un difunto y su lugar en la lista de colonos (REV3-03). Los parientes vivos abren su ficha
 * (data-agent); los muertos, su lápida (data-grave). La causa de fondo ("¿por qué?") va entera.
 */
import { dateOf, SEASONS } from "../core/calendar";
import type { GraveMsg, GraveSummary } from "../core/protocol";
import type { KinRef } from "../core/people/api";
import { esc } from "./colony-ui";

function when(tick: number): string {
  const d = dateOf(tick);
  return `día ${d.day} de ${SEASONS[d.season]} del año ${d.year}`;
}

function kinBtn(k: KinRef, kin: Record<number, number>): string {
  const a = kin[k.id];
  if (a !== undefined) return `<button class="link kin" data-agent="${a}">${esc(k.name)}</button>`;
  if (k.dead) return `<button class="link kin" data-grave="${k.id}">${esc(k.name)} †</button>`;
  return `<span class="kin plain">${esc(k.name)}</span>`;
}

export function renderGrave(el: HTMLElement, m: GraveMsg): void {
  const rows: string[] = [];
  const row = (k: string, v: string) => rows.push(`<li><span class="fk">${k}</span><span class="fv">${v}</span></li>`);
  const parents = [m.mother, m.father].filter((x): x is KinRef => !!x);
  row("Padres", parents.length ? parents.map((p) => kinBtn(p, m.kin)).join(" ") : `<span class="kin plain">Del clan fundador</span>`);
  if (m.partners.length) row("Pareja", m.partners.map((p) => kinBtn(p, m.kin)).join(" "));
  row("Hijos", m.children.length ? m.children.map((p) => kinBtn(p, m.kin)).join(" ") : `<span class="kin plain">—</span>`);
  row("Generación", m.generation === 0 ? "Fundadores (0)" : `${m.generation}.ª del clan`);
  const born = m.born > 0 ? `Nació el ${when(m.born)}. ` : "";
  el.innerHTML =
    `<div class="grave"><p class="grave-name">🪦 <b>${esc(m.name)}</b></p>` +
    `<p>${born}Murió de ${esc(m.death.cause)} el ${when(m.death.tick)}, a los ${m.age} años.</p>` +
    (m.death.why ? `<p class="grave-why"><b>¿Por qué?</b> ${esc(m.death.why)}</p>` : "") +
    `</div><ul class="family">${rows.join("")}</ul>` +
    (m.stories.length ? `<h4>Relatos que lo nombran</h4><ul class="sum-list">${m.stories.map((s) => `<li>«${esc(s)}»</li>`).join("")}</ul>` : "");
}

/** Filas de los difuntos para la lista de colonos (los que ya no tienen cuerpo en el mapa). */
export function graveRows(list: readonly GraveSummary[], onPick: (person: number) => void): HTMLElement[] {
  return list.map((g) => {
    const b = document.createElement("button");
    b.className = "colonist dead";
    const d = dateOf(g.tick);
    b.innerHTML =
      `<span class="mood">🪦</span>` +
      `<span class="who"><b>${esc(g.name)}</b><small>Murió de ${esc(g.cause)} a los ${g.age} años · año ${d.year}</small></span>` +
      `<span class="lvl">†</span>`;
    b.addEventListener("click", () => onPick(g.person));
    return b;
  });
}

/**
 * Fin de un capítulo (REV4-12): las causas cuentan todas las muertes de la partida (los difuntos del worker; el
 * registro guarda solo las últimas 8 líneas) y la crónica no muestra encargos ni hitos "cumplidos" después de la
 * última muerte (con 0 vivos no hay nada que cumplir). `log` va del más nuevo al más viejo.
 */
export function chapterSummary(list: GraveSummary[], log: string[]): { causes: [string, number][]; total: number; chronicle: string[] } {
  const causes = new Map<string, number>();
  if (list.length) for (const g of list) causes.set(g.cause, (causes.get(g.cause) ?? 0) + 1);
  else
    for (const l of log) {
      const m = l.match(/murió de (.+?)\.?$/);
      if (m) causes.set(m[1], (causes.get(m[1]) ?? 0) + 1);
    }
  let total = 0;
  for (const n of causes.values()) total += n;
  const lastDeath = log.findIndex((l) => /murió de /.test(l));
  const chronicle = log.filter((l, i) => !(lastDeath >= 0 && i < lastDeath && /^(Encargo|Hito) cumplido/.test(l))).slice(0, 4);
  return { causes: [...causes].sort((a, b) => b[1] - a[1]), total, chronicle };
}
