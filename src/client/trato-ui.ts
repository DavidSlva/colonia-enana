/**
 * Fase 7c, tramos 0 y 1, "Tratos": la carta de trato (Damos / Recibimos, la barra de balance y "¿Por qué este precio?"),
 * la parte "Para tratar" del almacén (reservas, lo apartado y la lista Nunca) y la tarjeta de la piedra del trato.
 * Solo dibuja; main.ts manda las órdenes. Ficha 4 y 5 de "Comercio" en docs/diseno.md.
 *
 * Un trato en tres toques o menos: el aviso o 📜 abre la carta (1), Aceptar (2). "Otra propuesta" rota entre las tres
 * armadas sin cerrar la carta.
 */
import type { UICard, SlowInfo } from "../core/protocol";
import type { TratoView, TratoLineaView, TratoSlow } from "../core/comercio";
import { NUNCA, NUNCA_FIJO, PIEDRA } from "../content/comercio";
import { formatDate } from "../core/calendar";
import { esc } from "./colony-ui";

export interface TratoHandlers {
  choose(option: number): void;
  otra(): void;
  person(): void;
  world(clan: number): void;
}

/** Posición de la marca en la barra (0 = a su favor, 100 = a nuestro favor) según D / R en porcentaje. */
export function barraPos(ratio: number): number {
  return Math.max(0, Math.min(100, Math.round(((140 - ratio) * 100) / 70)));
}

const linea = (l: TratoLineaView, lado: "d" | "r", i: number) =>
  `<button class="tr-l" data-l="${lado}${i}" aria-expanded="false"><span class="tr-i">${l.icono}</span><span class="tr-t">${esc(l.texto)}${l.marca ? ` <span class="tr-m">${esc(l.marca)}</span>` : ""}</span><b class="tr-v">${l.valor}</b></button>`;

/** El HTML de la carta de trato (puro: lo prueba trato-ui.test.ts). */
export function tratoCardHtml(card: UICard, t: TratoView, index: number, total: number, ageDays: number): string {
  const pos = barraPos(t.ratio);
  return (
    `<p class="card-meta"><span class="card-grav">TRATO</span> · ${esc(formatDate(card.tick))}${ageDays >= 1 ? ` · <b>${ageDays === 1 ? "de ayer" : `de hace ${ageDays} días`}</b>` : ""}${total > 1 ? ` · carta ${index + 1} de ${total}` : ""}</p>` +
    `<h2>🐂 ${esc(card.title)}</h2>` +
    `<p class="tr-clan"><span class="tr-cara" title="${esc(t.cara)}">${t.caraIcono}</span> <span>${esc(t.confianza)} · ${esc(t.cuenta)}</span><button class="link" data-world-clan="${t.clanId}" aria-label="Ver a los ${esc(t.clan)} en el mapa">🗺</button></p>` +
    `<p class="tr-voz"><button class="link person">👤 ${esc(t.voz.nombre.split(" ")[0])}</button> trata${t.voz.nivel ? ` (nivel ${t.voz.nivel})` : ""} · ${esc(t.voz.mandato)} · <span class="tr-var">${t.opciones > 1 ? `propuesta ${t.k + 1}: ` : ""}${esc(t.variante)}</span></p>` +
    `<div class="tr-cols"><div><h4>Damos</h4>${t.damos.map((l, i) => linea(l, "d", i)).join("")}</div><div><h4>Recibimos</h4>${t.recibimos.map((l, i) => linea(l, "r", i)).join("")}</div></div>` +
    `<button class="tr-bar" aria-expanded="false" aria-label="Balanza: ${esc(t.balanza)}"><span class="tr-track"><i style="left:${pos}%"></i></span><span class="tr-marks"><span>a su favor</span><span>parejo</span><span>a nuestro favor</span></span></button>` +
    `<p class="tr-efecto">${esc(t.efecto)}</p>` +
    (t.aviso ? `<p class="tr-aviso">🚫 ${esc(t.aviso)}</p>` : "") +
    (t.mudo ? `<p class="tr-primera">${esc(card.text)}</p>` : "") +
    (t.primera ? `<p class="tr-primera">${esc(t.primera)}</p>` : "") +
    `<div class="tr-why" hidden></div>` +
    // Tramo 1: en el depósito mudo los botones dicen lo que se hace ("Dejar lo nuestro" / "No dejar nada").
    `<div class="card-opts tr-opts"><button data-opt="1" class="tr-ok">${esc(card.options[1] ?? "Aceptar")}</button>${t.opciones > 1 ? `<button data-otra="1">Otra propuesta</button>` : ""}<button data-opt="0">${esc(card.options[0] ?? "No por ahora")}</button></div>`
  );
}

/** La carta de trato (Aceptar, Otra propuesta, No por ahora; tocar una línea abre su "¿Por qué este precio?"). */
export function renderTrato(el: HTMLElement, card: UICard, t: TratoView, h: TratoHandlers, index: number, total: number, ageDays: number): void {
  const key = `trato|${card.id}|${t.k}|${t.D}|${t.R}|${index}|${total}|${ageDays}`;
  if (el.dataset.key === key && el.isConnected && el.childElementCount) return;
  el.dataset.key = key;
  el.dataset.gravity = card.gravity ?? "buena";
  el.innerHTML = tratoCardHtml(card, t, index, total, ageDays);
  const why = el.querySelector<HTMLElement>(".tr-why")!;
  let open = "";
  const show = (id: string, html: string, btn: HTMLElement) => {
    el.querySelectorAll("[aria-expanded]").forEach((b) => b.setAttribute("aria-expanded", "false"));
    if (open === id) {
      open = "";
      why.hidden = true;
      return;
    }
    open = id;
    btn.setAttribute("aria-expanded", "true");
    why.innerHTML = html;
    why.hidden = false;
  };
  el.querySelectorAll<HTMLButtonElement>(".tr-l").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.dataset.l!;
      const l = (id[0] === "d" ? t.damos : t.recibimos)[Number(id.slice(1))];
      show(id, `<h4>¿Por qué este precio? · ${esc(l.texto)}</h4><ul>${l.porque.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`, b);
    }),
  );
  const bar = el.querySelector<HTMLButtonElement>(".tr-bar")!;
  bar.addEventListener("click", () =>
    show(
      "bar",
      `<h4>Lo que piden · ${esc(t.balanza)}</h4><ul>${t.pide.map((p) => `<li>${esc(p)}</li>`).join("")}<li>Lo que damos vale ${t.D} para ellos y lo que recibimos, ${t.R}: tiene que llegar al ${t.meta} %.</li></ul>`,
      bar,
    ),
  );
  el.querySelector(".person")?.addEventListener("click", h.person);
  el.querySelector<HTMLButtonElement>("[data-world-clan]")?.addEventListener("click", () => h.world(t.clanId));
  el.querySelector("[data-otra]")?.addEventListener("click", h.otra);
  el.querySelectorAll<HTMLButtonElement>("[data-opt]").forEach((b) => b.addEventListener("click", () => h.choose(Number(b.dataset.opt))));
}

/** "Para tratar" del almacén: lo apartado sobre la reserva, por qué la reserva y la lista Nunca con su candado. */
export function tratoStoreHtml(t: TratoSlow | null | undefined): string {
  if (!t) return "";
  const filas = t.reservas
    .map(
      (r) =>
        `<li><button class="tr-nunca" data-nunca="${r.cat}" aria-pressed="${r.nunca}"><span class="si">${r.nunca ? "🔒" : r.icono}</span>` +
        `<span class="sl"><b>${esc(r.titulo)}</b><small>Reserva: ${esc(r.porque)}</small></span>` +
        `<b class="sv">${r.nunca ? "nunca" : r.apartado ? `${r.apartado} para tratar` : "—"}</b></button></li>`,
    )
    .join("");
  const fijo = NUNCA_FIJO.map((n) => `<li><span class="si">🔒</span><span class="sl"><b>${esc(n.titulo)}</b><small>${esc(n.porque)}</small></span></li>`).join("");
  return `<h4>Para tratar</h4><p class="hint">${esc(NUNCA.hint)}</p><ul class="store tr-store">${filas}</ul><h4>${esc(NUNCA.titulo)}</h4><ul class="store tr-store">${fijo}</ul>`;
}

/** Engancha los botones del candado (poner o sacar de Nunca). */
export function bindTratoStore(el: HTMLElement, t: TratoSlow | null | undefined, send: (cat: number, on: boolean, titulo: string) => void): void {
  el.querySelectorAll<HTMLButtonElement>("[data-nunca]").forEach((b) =>
    b.addEventListener("click", () => {
      const cat = Number(b.dataset.nunca);
      const r = t?.reservas.find((q) => q.cat === cat);
      if (r) send(cat, !r.nunca, r.titulo);
    }),
  );
}

/** ¿La casilla tocada es la piedra del trato? */
export function piedraEn(slow: SlowInfo | null | undefined, x: number, y: number, z: number): boolean {
  const p = slow?.trato?.piedra;
  return !!p && p.x === x && p.y === y && p.z === z;
}

/** Tarjeta de la piedra del trato: qué es, por qué ahí, quién acampa y Tratar / Mover / No aquí. */
export function piedraCardHtml(t: TratoSlow): string {
  const p = t.piedra!;
  const ac = t.acampan;
  let h = `<h2>🪨 ${esc(PIEDRA.titulo)}</h2>`;
  if (p.nombre) h += `<p class="card-meta">${esc(p.nombre)} · «${esc(p.gloss)}»</p>`;
  h += `<p class="card-text">${esc(p.estado ? PIEDRA.hecha : PIEDRA.fantasma(ac[0]?.nombre ?? null))}</p><p class="hint">${esc(PIEDRA.porque)}</p>`;
  const opts: string[] = [];
  for (const a of ac) {
    if (a.card >= 0) opts.push(`<button data-tr-card="${a.card}">Ver el trato con los ${esc(a.nombre)}</button>`);
    else if (a.puedeTratar) opts.push(`<button data-tr-nueva="${a.clan}">Tratar otra vez con los ${esc(a.nombre)}</button>`);
  }
  opts.push(`<button data-tr-mover="1">Mover</button>`, `<button data-tr-noaqui="1">No aquí</button>`);
  return h + `<div class="card-opts">${opts.join("")}</div>`;
}
