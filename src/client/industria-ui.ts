/**
 * Fase 11, tramo 11j: lo de las eras 7 a 9 en la pantalla ("Ficha 11j · Vista 3D y pantalla de las eras 7 a 9" de
 * docs/diseno.md). Lee `TileMsg.industria` y `Snapshot.industria` (los arma `industria-vista.ts` en el worker) y dibuja:
 *  - en la tarjeta de casilla, la obra de vapor, rayo, sellado, humo o barrio con su título, sus líneas y sus botones de
 *    48 px; la barra del rayo (con la causa en palabras); el humo y el agua de la casilla; el barrio con su uso, su
 *    prioridad, lo que le falta y el botón de la lente;
 *  - la lente de la ciudad (`#dlg-ciudad`, se arma aquí): cada barrio con su uso (se cambia de un toque), su prioridad
 *    (− y +), lo que le falta y Quitar; "✚ Trazar un barrio" con el uso elegido (la herramienta de main.ts); la barra
 *    del rayo; las líneas del tren y las ciudades tomadas.
 * Va en `paneles.ts` (con `import()`, fuera del bundle de la pantalla). Manda las órdenes `vapor`, `rayo`, `sellado`,
 * `sucio` y `barrios` del contrato de cada tramo.
 */
import type { IndustriaCiudad, IndustriaTarjeta, Snapshot, ToSim } from "../core/protocol";
import { USOS_BARRIO } from "../core/protocol";
import { esc } from "./colony-ui";
import { colorBarra } from "./edades-ui";

const CSS = `
.ind-card .ind-barra { height: 14px; border-radius: 7px; background: #3a3530; overflow: hidden; margin: 6px 0 2px; }
.ind-card .ind-barra > i { display: block; height: 100%; border-radius: 7px; }
.ind-card .ind-red { font-size: 14px; margin: 0 0 4px; }
.ind-card .card-opts button, #dlg-ciudad button { min-height: 48px; min-width: 48px; }
.ind-card h4, #dlg-ciudad h4 { margin: 10px 0 4px; font-size: 16px; }
.ind-card ul, #dlg-ciudad ul { margin: 2px 0 6px; padding-left: 18px; }
#dlg-ciudad { max-width: min(96vw, 520px); }
#dlg-ciudad .ciu-barrio { border-top: 1px solid #4a443c; padding: 6px 0; }
#dlg-ciudad .ciu-fila { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 4px 0; }
#dlg-ciudad .ciu-uso { display: inline-block; width: 14px; height: 14px; border-radius: 3px; vertical-align: -2px; margin-right: 4px; }
#dlg-ciudad .ciu-prio { min-width: 2.2em; text-align: center; font-weight: bold; }
#dlg-ciudad .ciu-falta { color: #e0a080; font-size: 14px; }
#dlg-ciudad .ciu-usos button[aria-pressed="true"] { outline: 2px solid #e8d8a8; }
`;
let estilo = false;
function ponerEstilo(): void {
  if (estilo || typeof document === "undefined") return;
  estilo = true;
  const s = document.createElement("style");
  s.textContent = CSS;
  document.head.appendChild(s);
}

/** Nombre y color de cada uso (`USOS_BARRIO`; los colores son los de la lente en 3D, `COLOR_USO` de industria.ts). */
export const USO_VISTA = [
  { nombre: "Vivienda", icono: "🏠", color: "#6a8fc0" },
  { nombre: "Talleres", icono: "🔨", color: "#a0784a" },
  { nombre: "Almacenes", icono: "📦", color: "#b0a060" },
  { nombre: "Fábricas", icono: "🏭", color: "#8a5a5a" },
  { nombre: "Mixto", icono: "🏘", color: "#8aa070" },
] as const;
const PRIORIDAD = ["la última", "baja", "normal", "alta"];

function barra(pct: number, texto: string): string {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return `<div class="ind-barra" role="meter" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.max(4, p)}%;background:${colorBarra(p)}"></i></div><p class="ind-red">${esc(texto)}</p>`;
}

/** El HTML de lo de las eras 7 a 9 de la casilla ("" si no hay nada). */
export function industriaTarjetaHtml(t: IndustriaTarjeta | undefined): string {
  if (!t) return "";
  ponerEstilo();
  let h = "";
  const o = t.obra;
  if (o) {
    h += `<h4>${esc(o.titulo)}</h4>`;
    if (t.red) h += barra(t.red.pct, t.red.texto);
    for (const l of o.lineas) h += `<p>${esc(l)}</p>`;
    if (o.botones.length) h += `<div class="card-opts">${o.botones.map((b) => `<button data-act="ind" data-de="${o.de}" data-do="${esc(b.act)}" data-pos="${o.pos}">${esc(b.label)}</button>`).join("")}</div>`;
  } else if (t.red) h += barra(t.red.pct, t.red.texto);
  if (t.sucio?.length) h += t.sucio.map((l) => `<p>${esc(l)}</p>`).join("");
  const b = t.barrio;
  if (b) {
    h += `<h4>🏙 ${esc(b.nombre)}</h4><p class="hint">${esc(b.es)}</p>`;
    h += `<p>${esc(b.uso)} · prioridad ${esc(PRIORIDAD[b.prioridad] ?? String(b.prioridad))} · ${b.gente} ${b.gente === 1 ? "vive" : "viven"} aquí.</p>`;
    if (b.falta.length) h += `<p class="ciu-falta">Le falta: ${b.falta.map(esc).join(", ")}.</p>`;
    h += `<div class="card-opts"><button data-act="ind-lente">🏙 La ciudad</button></div>`;
  }
  return h ? `<div class="ind-card">${h}</div>` : "";
}

/** La orden de un botón de la tarjeta (`de` = el tramo de la obra). */
export function ordenIndustria(de: string, act: string, pos: number): ToSim | null {
  if (!Number.isInteger(pos)) return null;
  if (de === "vapor" && (act === "quitar" || act === "valvula" || act === "limpiar" || act === "tapa")) return { type: "vapor", act, pos };
  if (de === "rayo") {
    if (act === "quitar") return { type: "rayo", act, pos };
    const m = /^prio:(\d):(-?\d+)$/.exec(act);
    if (m) return { type: "rayo", act: "prioridad", barrio: Number(m[2]), prioridad: Number(m[1]) };
  }
  if (de === "sellado") {
    if (act === "quitar" || act === "abrir" || act === "cerrar" || act === "piezas") return { type: "sellado", act, pos };
    if (act === "sol:0" || act === "sol:1") return { type: "sellado", act: "sol", pos, on: act === "sol:1" };
    if (act.startsWith("cultivo:")) return { type: "sellado", act: "cultivo", pos, c: act.slice(8) } as ToSim;
  }
  if (de === "sucio" && act === "quitar") return { type: "sucio", act: "quitar", i: pos };
  if (de === "barrios" && act === "quitar_obra") return { type: "barrios", act: "quitar_obra", pos };
  return null;
}

/** Engancha los botones de la tarjeta: manda la orden y cierra; "La ciudad" abre la lente. */
export function enlazarIndustria(raiz: ParentNode, send: (m: ToSim) => void, cerrar: () => void, lente: () => void): void {
  raiz.querySelectorAll<HTMLButtonElement>('[data-act="ind"]').forEach((b) =>
    b.addEventListener("click", () => {
      const o = ordenIndustria(b.dataset.de ?? "", b.dataset.do ?? "", Number(b.dataset.pos));
      if (!o) return;
      send(o);
      cerrar();
    }),
  );
  raiz.querySelector<HTMLButtonElement>('[data-act="ind-lente"]')?.addEventListener("click", () => {
    cerrar();
    lente();
  });
}

// ------------------------------------------------------------------ la lente de la ciudad

/** El HTML de la lente: barrios, barra del rayo, tren y tomadas. `usoTrazo` es el uso elegido para el próximo trazo. */
export function lenteHtml(ind: Snapshot["industria"] | undefined, usoTrazo: number): string {
  ponerEstilo();
  const c: IndustriaCiudad = ind?.ciudad ?? { barrios: [], tren: [], tomadas: [] };
  let h = `<div class="ind-card">`;
  const r = ind?.redRayo;
  if (r && r.pide > 0) {
    h += `<h4>⚡ El rayo</h4>` + barra(Math.min(100, (r.da * 100) / r.pide), `Da ${r.da} de ${r.pide} · guardado ${r.guardado}${r.causa ? `. ${r.causa}` : ""}`);
  }
  h += `<h4>Barrios</h4>`;
  if (!c.barrios.length) h += `<p class="hint">Todavía no hay barrios: trázalos con un rectángulo sobre el mapa.</p>`;
  for (const b of c.barrios) {
    const u = USO_VISTA[b.uso] ?? USO_VISTA[4];
    h += `<div class="ciu-barrio"><b><span class="ciu-uso" style="background:${u.color}"></span>${esc(b.nombre)}</b> <span class="hint">${esc(b.es)} · ${b.gente} ${b.gente === 1 ? "vive" : "viven"}</span>`;
    if (b.falta.length) h += `<div class="ciu-falta">Le falta: ${b.falta.map(esc).join(", ")}.</div>`;
    h += `<div class="ciu-fila"><button data-ciu="uso" data-id="${b.id}" data-uso="${(b.uso + 1) % USOS_BARRIO.length}" aria-label="Cambiar el uso">${u.icono} ${esc(u.nombre)}</button>`;
    h += `<span>Prioridad</span><button data-ciu="prio" data-id="${b.id}" data-n="${Math.max(0, b.prioridad - 1)}" aria-label="Bajar la prioridad"${b.prioridad <= 0 ? " disabled" : ""}>−</button>`;
    h += `<span class="ciu-prio" title="${esc(PRIORIDAD[b.prioridad] ?? "")}">${b.prioridad}</span>`;
    h += `<button data-ciu="prio" data-id="${b.id}" data-n="${Math.min(3, b.prioridad + 1)}" aria-label="Subir la prioridad"${b.prioridad >= 3 ? " disabled" : ""}>+</button>`;
    h += `<button data-ciu="quitar" data-id="${b.id}">✕ Quitar</button></div></div>`;
  }
  h += `<div class="ciu-fila ciu-usos">${USO_VISTA.map((u, k) => `<button data-ciu="elegir" data-uso="${k}" aria-pressed="${k === usoTrazo}">${u.icono}</button>`).join("")}</div>`;
  h += `<div class="ciu-fila"><button data-ciu="trazar">✚ Trazar un barrio (${esc(USO_VISTA[usoTrazo]?.nombre ?? "")})</button></div>`;
  if (c.tren.length) h += `<h4>🚂 El tren</h4><ul>${c.tren.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`;
  if (c.tomadas.length) {
    h += `<h4>⚑ Ciudades tomadas</h4><ul>${c.tomadas.map((t) =>
      `<li>${esc(t.nombre)}: ${t.estatuto === "tomada" ? "ya es nuestra" : `ocupada, ganas de alzarse ${t.ganas} %, ${t.guardias} de guardia${t.murmura >= 0 ? `, murmuran (${t.murmura} días)` : ""}`}</li>`).join("")}</ul>`;
  }
  h += `<div class="ciu-fila"><button data-ciu="cerrar">Cerrar</button></div></div>`;
  return h;
}

/** La orden de un botón de la lente (null si no manda nada). */
export function ordenLente(que: string, id: number, n: number): ToSim | null {
  if (!Number.isInteger(id)) return null;
  if (que === "uso" && USOS_BARRIO[n]) return { type: "barrios", act: "uso", id, uso: USOS_BARRIO[n] };
  if (que === "prio" && n >= 0 && n <= 3) return { type: "barrios", act: "prioridad", id, n };
  if (que === "quitar") return { type: "barrios", act: "quitar", id };
  return null;
}

let dlg: HTMLDialogElement | null = null;
let usoTrazo = 0;

/** El uso elegido para el próximo trazo ("vivienda"…). */
export function usoDelTrazo(): (typeof USOS_BARRIO)[number] {
  return USOS_BARRIO[usoTrazo] ?? "vivienda";
}

/**
 * Abre (o rearma, si ya está abierta) la lente de la ciudad. `onLente(true/false)` le dice a main.ts que tiña los
 * barrios en 3D; `trazar()` toma la herramienta del barrio.
 */
export function abrirLenteCiudad(ind: Snapshot["industria"] | undefined, send: (m: ToSim) => void, onLente: (on: boolean) => void, trazar: () => void): void {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "dlg-ciudad";
    dlg.className = "panel"; // como los paneles de index.html (cabecera con ✕ y cuerpo)
    dlg.innerHTML = `<div class="panel-head"><h2>🏙 La ciudad</h2><button class="close" aria-label="Cerrar">✕</button></div><div class="panel-body"></div>`;
    document.body.appendChild(dlg);
    dlg.querySelector(".close")!.addEventListener("click", () => dlg!.close());
    dlg.addEventListener("close", () => onLente(false));
  }
  const d = dlg;
  d.querySelector(".panel-body")!.innerHTML = lenteHtml(ind, usoTrazo);
  d.querySelectorAll<HTMLButtonElement>("[data-ciu]").forEach((b) =>
    b.addEventListener("click", () => {
      const que = b.dataset.ciu ?? "";
      if (que === "cerrar") return d.close();
      if (que === "elegir") {
        usoTrazo = Number(b.dataset.uso) || 0;
        return abrirLenteCiudad(ind, send, onLente, trazar);
      }
      if (que === "trazar") {
        d.close();
        return trazar();
      }
      const o = ordenLente(que, Number(b.dataset.id), Number(que === "uso" ? b.dataset.uso : b.dataset.n));
      if (o) send(o);
    }),
  );
  if (!d.open) d.showModal();
  onLente(true);
}

/** Rearma la lente con la foto nueva si está abierta (main.ts la llama cuando llega `Snapshot.industria`). */
export function refrescarLente(ind: Snapshot["industria"] | undefined, send: (m: ToSim) => void, onLente: (on: boolean) => void, trazar: () => void): void {
  if (dlg?.open) abrirLenteCiudad(ind, send, onLente, trazar);
}
