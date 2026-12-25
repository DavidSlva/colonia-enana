/**
 * Fase 7b: el panel 🏘 Pueblo (docs/diseno.md, fichas V2 y V6 a V9 de la 7b). Una fila por ciudad (nombre y su
 * traducción, gente, comida, si duerme y desde cuándo; en las hijas, el apego con su cara) con "Ir a mirar" en las
 * dormidas. Tocar la fila de otra ciudad la abre: el "¿Por qué?" de su apego, sus perillas (encargo, tributo,
 * gobernador), lo que pide, y los envíos desde la ciudad que miras (de una vez, cada estación y mudar una familia).
 * Abajo: las caravanas en camino, la historia del pueblo y "Fundar una aldea". Para 384 px y toques de 44 px.
 * Solo arma el DOM con lo que manda el worker (PuebloView): no trae el núcleo.
 */
import type { PuebloView, CiudadFila } from "../core/ciudades";
import type { Command } from "../core/sim";
import type { TierraVista } from "../core/protocol";
import { MARCO_TXT } from "../content/marco";

export interface PuebloAcciones {
  ir(id: number): void;
  fundar(x: number, y: number): void;
  /** Tramo 2: una orden del pueblo (envío, fijo, mudanza, perillas). */
  orden?(cmd: Extract<Command, { type: "ciudad" }>): void;
  /** Fase 6c-3, tajada 3: tomar tierra al este o al sur. */
  tierra?(lado: "este" | "sur"): void;
}

/** La sección "Tierra" (6c-3, tajada 3): el tamaño del valle y un botón por lado, gris con su causa si no se puede. */
function tierraHtml(t: TierraVista | undefined): string {
  if (!t) return "";
  const lado = (l: "este" | "sur", no: string) =>
    `<button type="button" class="pb-btn" data-tierra="${l}"${no ? " disabled" : ""}>${esc(MARCO_TXT.tierraBoton(l))}</button>`;
  const causa = t.pct >= 0 ? MARCO_TXT.tierraMidiendo(t.pct) : t.este && t.este === t.sur ? t.este : [t.este, t.sur].filter(Boolean).join(" ");
  return (
    `<h3 class="pb-h">🗺 ${esc(MARCO_TXT.tierraTitulo)}</h3><p class="hint">${esc(MARCO_TXT.tierraMide(t.w, t.h))}</p>` +
    (t.pct >= 0 ? "" : `<div class="pb-btns">${lado("este", t.este)}${lado("sur", t.sur)}</div>`) +
    (causa ? `<p class="hint pb-causa">${esc(causa)}</p>` : "")
  );
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Caras del apego por tramo (fiel, tibia, díscola, a punto de irse). */
const CARA: Record<string, string> = { fiel: "😊", tibia: "😐", discola: "😠", ruptura: "💢" };
const TRAMO: Record<string, string> = { fiel: "fiel", tibia: "tibia", discola: "díscola", ruptura: "habla de irse" };
const ENCARGOS = ["Libre", "Granero", "Cantera", "Mina", "Frontera"];
const TRIBUTOS = ["Nada", "Poco", "Mucho"];
/** Lo que manda cada botón de envío. */
const ENVIO_COMIDA = 20;
const ENVIO_PIEDRA = 10;

/** Fila abierta (se recuerda entre redibujos). */
let abierta: number | null = null;

function detalle(c: CiudadFila, v: PuebloView): string {
  const aqui = v.ciudades.find((x) => x.estado === "aqui");
  const partes: string[] = [];
  if (c.apego !== undefined) {
    const causas = (c.causas ?? []).map((k) => `<li class="${k.v < 0 ? "pb-menos" : "pb-mas"}">${k.v > 0 ? "+" : "−"}${Math.abs(k.v)} ${esc(k.label)}</li>`).join("");
    partes.push(`<div class="pb-sec"><b>¿Por qué ${c.apego}?</b> <small>(de 100: fiel desde 60, tibia pide, díscola retiene)</small><ul class="pb-causas">${causas || "<li>Nada en contra ni a favor.</li>"}</ul></div>`);
    if (c.pide) partes.push(`<p class="pb-pide">📜 Pide ${esc(c.pide)}: la carta llega con el mensajero.</p>`);
    const seg = (act: "encargo" | "tributo", ops: string[], cur: number) =>
      `<div class="pb-seg" role="group">${ops.map((o, k) => `<button type="button" class="pb-op${k === cur ? " on" : ""}" aria-pressed="${k === cur}" data-act="${act}" data-id="${c.id}" data-n="${k}">${esc(o)}</button>`).join("")}</div>`;
    partes.push(`<div class="pb-sec"><b>Encargo</b>${seg("encargo", ENCARGOS, c.encargo ?? 0)}</div>`);
    partes.push(`<div class="pb-sec"><b>Tributo a la principal</b>${seg("tributo", TRIBUTOS, c.tributo ?? 0)}</div>`);
    const nom = c.nombrados ?? [];
    const k = c.gobernador ? nom.indexOf(c.gobernador) : -1;
    const sig = nom.length > 1 ? (k + 1) % nom.length : -1;
    partes.push(
      `<div class="pb-sec pb-gob"><span><b>Gobernador:</b> ${esc(c.gobernador ?? "nadie")}</span>` +
        (sig >= 0 ? `<button type="button" class="pb-btn" data-act="gobernador" data-id="${c.id}" data-n="${sig}">Que gobierne ${esc(nom[sig].split(" ")[0])}</button>` : "") +
        `</div>`,
    );
  }
  if (c.estado !== "aqui" && aqui) {
    const env = (comida: number, piedra: number, txt: string) => `<button type="button" class="pb-btn" data-act="envio" data-id="${aqui.id}" data-a="${c.id}" data-c="${comida}" data-p="${piedra}">${txt}</button>`;
    const mud = c.mudanza;
    partes.push(
      `<div class="pb-sec"><b>Desde ${esc(aqui.nombre)}</b><div class="pb-btns">` +
        env(ENVIO_COMIDA, 0, `Mandar ${ENVIO_COMIDA} 🍄`) +
        env(0, ENVIO_PIEDRA, `Mandar ${ENVIO_PIEDRA} 🪨`) +
        `<button type="button" class="pb-btn" data-act="fijo" data-id="${aqui.id}" data-a="${c.id}" data-c="${ENVIO_COMIDA}" data-p="0">${ENVIO_COMIDA} 🍄 cada estación</button>` +
        (mud?.ok ? `<button type="button" class="pb-btn" data-act="mudanza" data-id="${aqui.id}" data-a="${c.id}">Mudar una familia</button>` : "") +
        // Fase 7c, tramo 2: "Ir a tratar" (caravana propia; gris con su causa si no se puede).
        (c.trato ? `<button type="button" class="pb-btn" data-act="trato" data-id="${aqui.id}" data-a="${c.id}"${c.trato.ok ? "" : " disabled"}>🐂 Ir a tratar</button>` : "") +
        `</div>${mud && !mud.ok ? `<small class="pb-no2">Mudanza: ${esc(mud.causa)}</small>` : ""}${c.trato && !c.trato.ok ? `<small class="pb-no2">Ir a tratar: ${esc(c.trato.causa)}</small>` : ""}</div>`,
    );
    partes.push(`<div class="pb-sec"><div class="pb-btns"><button type="button" class="pb-btn" data-act="fijo" data-id="${c.id}" data-a="${aqui.id}" data-c="${ENVIO_COMIDA}" data-p="0">Que mande ${ENVIO_COMIDA} 🍄 cada estación</button></div></div>`);
  }
  if (c.fijos?.length)
    partes.push(
      `<div class="pb-sec"><b>Envíos de cada estación</b>` +
        c.fijos.map((f, n) => `<div class="pb-fijo"><span>A ${esc(f.a)}: ${f.comida ? `${f.comida} 🍄` : ""}${f.piedra ? ` ${f.piedra} 🪨` : ""}</span><button type="button" class="pb-x" aria-label="Quitar" data-act="quitar_fijo" data-id="${c.id}" data-n="${n}">✕</button></div>`).join("") +
        `</div>`,
    );
  return partes.length ? `<div class="pb-det">${partes.join("")}</div>` : "";
}

function enchufarTierra(body: HTMLElement, on: PuebloAcciones): void {
  body.querySelectorAll<HTMLButtonElement>("[data-tierra]").forEach((b) =>
    b.addEventListener("click", () => {
      const l = b.dataset.tierra;
      if (l === "este" || l === "sur") on.tierra?.(l);
    }),
  );
}

export function renderPueblo(body: HTMLElement, v: PuebloView | null, on: PuebloAcciones, tierra?: TierraVista): void {
  if (!v) {
    body.innerHTML = `<p class="hint">Esta partida no tiene pueblo.</p>` + tierraHtml(tierra);
    enchufarTierra(body, on);
    return;
  }
  const varias = v.ciudades.filter((c) => c.estado !== "camino").length > 1;
  const filas = v.ciudades
    .map((c) => {
      const ico = c.estado === "aqui" ? "👁" : c.estado === "dormida" ? "💤" : "🚶";
      const gl = c.glosa ? ` <small class="pb-glosa">«${esc(c.glosa)}»</small>` : "";
      const dial = c.dialecto ? ` <small class="pb-glosa">(se dicen ${esc(c.dialecto)})</small>` : "";
      const btn =
        c.estado === "dormida"
          ? c.puedeIr
            ? `<button type="button" class="pb-ir" data-ir="${c.id}">Ir a mirar</button>`
            : `<small class="pb-no">${esc(c.porQueNo ?? "")}</small>`
          : "";
      const apego = c.apego !== undefined && c.tramo ? `<span class="pb-apego pb-t-${c.tramo}" title="Apego">${CARA[c.tramo]} ${c.apego} ${TRAMO[c.tramo]}</span>` : "";
      const abre = varias && c.estado !== "camino";
      const det = abre && abierta === c.id ? detalle(c, v) : "";
      return (
        `<div class="pb-fila pb-${c.estado}${abre ? " pb-abre" : ""}"${abre ? ` data-abre="${c.id}" role="button" tabindex="0" aria-expanded="${abierta === c.id}"` : ""}><span class="pb-ico" aria-hidden="true">${ico}</span>` +
        `<div class="pb-txt"><b>${esc(c.nombre)}</b>${gl}${dial}<small>👥 ${c.gente} · 🍄 ${c.comida} · ${esc(c.linea)}</small>${apego}${c.indep ? `<small class="pb-indep">${esc(c.indep)}</small>` : ""}</div>${btn}</div>` +
        det
      );
    })
    .join("");
  const car = v.caravanas?.length ? `<h3 class="pb-h">🐂 En camino</h3><ul class="pb-lineas">${v.caravanas.map((c) => `<li>${esc(c.linea)}</li>`).join("")}</ul>` : "";
  const cron = v.cronica?.length ? `<h3 class="pb-h">📖 Historia del pueblo</h3><ul class="pb-lineas">${v.cronica.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : "";
  const f = v.fundar;
  const fundar = f.ok
    ? f.lugares.length
      ? f.lugares
          .map((l) => `<button type="button" class="pb-lugar" data-x="${l.x}" data-y="${l.y}"><b>Fundar en ${esc(l.lugar)}</b><small>${esc(l.linea)}</small></button>`)
          .join("")
      : `<p class="hint">No hay un lugar habitable cerca.</p>`
    : `<p class="hint pb-causa">${esc(f.causa)}</p>`;
  body.innerHTML =
    `<div class="pb-lista">${filas}</div>` +
    (varias ? `<p class="hint pb-ayuda">Toca una ciudad para ver su apego, sus perillas y mandarle cosas.</p>` : "") +
    // Fase 9e: las hijas que se fueron (son clanes vecinos).
    (v.idas?.length ? `<h3 class="pb-h">🏳 Se fueron</h3><ul class="pb-lineas">${v.idas.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : "") +
    car +
    cron +
    `<h3 class="pb-h">🏕 Fundar una aldea <small>(${v.ciudades.filter((c) => c.estado !== "camino").length} de ${v.tope})</small></h3>` +
    (f.ok ? `<p class="hint">${esc(f.causa)} Al tocar un lugar llega la carta con quién va y qué lleva.</p>` : "") +
    fundar +
    tierraHtml(tierra);
  enchufarTierra(body, on);
  body.querySelectorAll<HTMLButtonElement>("[data-ir]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      on.ir(Number(b.dataset.ir));
    }),
  );
  body.querySelectorAll<HTMLButtonElement>(".pb-lugar").forEach((b) => b.addEventListener("click", () => on.fundar(Number(b.dataset.x), Number(b.dataset.y))));
  body.querySelectorAll<HTMLElement>("[data-abre]").forEach((el) => {
    const toggle = () => {
      const id = Number(el.dataset.abre);
      abierta = abierta === id ? null : id;
      renderPueblo(body, v, on, tierra);
    };
    el.addEventListener("click", toggle);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") toggle();
    });
  });
  body.querySelectorAll<HTMLButtonElement>("[data-act]").forEach((b) =>
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const d = b.dataset;
      const id = Number(d.id);
      const act = d.act!;
      if (!on.orden) return;
      if (act === "envio" || act === "fijo") on.orden({ type: "ciudad", act, id, a: Number(d.a), comida: Number(d.c), piedra: Number(d.p) });
      else if (act === "mudanza" || act === "trato") on.orden({ type: "ciudad", act, id, a: Number(d.a) });
      else if (act === "encargo" || act === "tributo" || act === "gobernador" || act === "quitar_fijo") on.orden({ type: "ciudad", act, id, n: Number(d.n) });
    }),
  );
}
