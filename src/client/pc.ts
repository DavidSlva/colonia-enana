/**
 * Vista 3D, tramo 3 (2026-12-24): jugar bien en PC sin romper el celular. Ficha "Vista 3D, tramo 3" de
 * docs/diseno.md; decisión "Vista 3D, tramo 3: atajos, al pasar el ratón y la columna".
 *
 * - Atajos de teclado (pausa, velocidades, herramientas, menú 🔨, Esc, la hoja Atajos con "?"). Los de la cámara 3D
 *   los lee el motor (src/tres/motor.ts); aquí, los del 2D de respaldo (WASD/flechas mueven, R/F cambian de nivel).
 * - Al pasar el ratón: una línea corta junto al puntero con lo que hay debajo (colono, animal, hoguera u objeto, o la
 *   casilla). Sale de la última foto; nada se pide al worker. Solo con ratón (pointerType "mouse").
 * - Pantalla ancha (≥ 1200 px): la ficha y la tarjeta (#dlg-thing) van en una columna a la derecha que no tapa el
 *   mapa (el CSS acomoda lo demás con `body.pc-col`); la tarjeta se abre sin velo (show() en vez de showModal()).
 *
 * main.ts lo carga con import() solo con ratón, pantalla ancha o al apretar la primera tecla: en el celular no llega.
 */
import { AGENT_STRIDE, A_ID, A_X, A_Y, FA_DANGEROUS, type ColonistSummary, type Snapshot } from "../core/protocol";
import { SPECIES } from "../core/systems/fauna";
import { MATERIAL_DEFS } from "../core/materials";
import { TILE_INFO } from "../core/map";
import { pan, clampCamera, screenToTile, type Camera } from "./camera";
import type { Tool } from "./input";
import { animalNear, hearthAt } from "./stone-hud";
import { esc } from "./colony-ui";
import type { Vista3D } from "../tres/motor";

export interface PcCtx {
  snap(): Snapshot | null;
  colonos(): ColonistSummary[];
  viewZ(): number;
  setZ(z: number): void;
  tool(): Tool;
  /** Elegir herramienta (con el "por qué no" de pickTool). */
  herramienta(t: Tool): void;
  menuConstruir(on: boolean): void;
  menuAbierto(): boolean;
  pausar(): void;
  /** 0 = 1×, 1 = 2×, 2 = 4×, 3 = ⏩. */
  velocidad(i: number): void;
  /** El motor 3D si el mapa se dibuja en 3D. */
  vista3D(): Vista3D | null;
  cam: Camera;
  canvas: HTMLCanvasElement;
  canvas3D: HTMLCanvasElement;
  redibujar(): void;
  fichaAbierta(): boolean;
  cerrarFicha(): void;
  /** La tarjeta de casilla, animal u hoguera (va en la columna en pantalla ancha). */
  tarjeta: HTMLDialogElement;
}

let C: PcCtx | null = null;
let ANCHO: MediaQueryList = { matches: false } as MediaQueryList; // se arma en instalar() (las pruebas no tienen DOM)
const $ = (id: string) => document.getElementById(id);

/** Las teclas de la hoja Atajos, en el orden en que se leen. */
export const ATAJOS: readonly (readonly [string, string])[] = [
  ["Espacio", "pausa o sigue"],
  ["1 · 2 · 3 · 4", "velocidad 1×, 2×, 4× y ⏩ hasta que pase algo"],
  ["C", "⛏ Excavar"],
  ["B", "🔨 menú Construir"],
  ["L · M · U · P", "🪜 Escalera · 🧱 Muro · ▦ Suelo · ✨ Pulir"],
  ["H · Y · O", "🌱 Huerto · 〰 Acequia · 🔥 Hoguera"],
  ["Retroceso", "✖ Cancelar marcas"],
  ["N", "🗺 Zonas (1 a 5 eligen)"],
  ["Esc", "soltar la herramienta, cancelar el rectángulo, cerrar el menú, la tarjeta o la ficha"],
  ["R · F  (RePág · AvPág)", "subir y bajar de nivel"],
  ["W A S D  o flechas", "mover la vista"],
  ["Q · E", "girar la vista"],
  ["Z · X  (T · G)", "inclinar: más desde arriba · más rasante"],
  ["+ · −", "acercar y alejar"],
  ["Inicio", "restaurar la vista"],
  ["Ratón", "izquierdo arrastra: mover (o marcar con una herramienta) · derecho: girar e inclinar · rueda: acercar"],
  ["?", "esta hoja"],
];
export const HERRAMIENTA: Record<string, Tool> = { c: "dig", l: "stair", m: "wall", u: "floor", p: "polish", h: "farm", y: "canal", o: "hearth", backspace: "cancel" };
const TITULO: Partial<Record<Tool, string>> = { select: "Esc", dig: "C", cancel: "Retroceso", stair: "L", wall: "M", floor: "U", polish: "P", farm: "H", canal: "Y", hearth: "O" };

export function instalar(ctx: PcCtx): void {
  if (C) return;
  C = ctx;
  ANCHO = matchMedia("(min-width: 1200px)");
  addEventListener("keydown", tecla);
  addEventListener("keyup", (e) => teclas.delete(e.key.toLowerCase()));
  addEventListener("blur", () => teclas.clear());
  for (const cv of [ctx.canvas, ctx.canvas3D]) {
    cv.addEventListener("pointermove", movio);
    cv.addEventListener("pointerleave", ocultarLinea);
  }
  // En la captura de la ventana: el motor 3D se queda con el botón de una herramienta (stopImmediatePropagation).
  addEventListener("pointerdown", ocultarLinea, true);
  // Los rótulos de los botones dicen su tecla (solo se ven con el ratón encima).
  document.querySelectorAll<HTMLButtonElement>("#tools button[data-tool], #build-menu button[data-tool]").forEach((b) => {
    const k = TITULO[b.dataset.tool as Tool];
    if (k) b.title = `${b.textContent?.trim() ?? ""} (${k})`;
  });
  $("b-build")?.setAttribute("title", "Construir (B)");
  $("pause")?.setAttribute("title", "Pausa (Espacio)");
  $("speed")?.setAttribute("title", "Velocidad (1, 2, 3, 4)");
  $("z-up")?.setAttribute("title", "Subir un nivel (R)");
  $("z-down")?.setAttribute("title", "Bajar un nivel (F)");
  columna(ctx.tarjeta);
  (globalThis as { pc?: unknown }).pc = { queHay, costo }; // para medir desde la consola, como juego()
  ANCHO.addEventListener("change", ponerColumna);
  ponerColumna();
}

// ------------------------------------------------------------------ teclado

const teclas = new Set<string>();
let bucle = 0;

function ocupado(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return e.ctrlKey || e.metaKey || e.altKey || !!(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable));
}
/** Un diálogo modal (los de la columna no cuentan: el mapa sigue jugándose). */
const modal = () => !!document.querySelector("dialog[open]:not(.columna)");
const zonasAbierta = () => { const z = $("zonas-tira"); return !!z && !z.hidden; };
const mundo = () => { const w = $("world-screen"); return !!w && !w.hidden; };

export function tecla(e: KeyboardEvent): void {
  const c = C!;
  if (ocupado(e)) return;
  if (e.key === "?") {
    e.preventDefault();
    return atajos();
  }
  if (modal() || mundo() || !c.snap()) return;
  const k = e.key.toLowerCase();
  if (k === " " || k === "spacebar") {
    e.preventDefault();
    // Un botón con el foco (el último tocado) se activaría al soltar la tecla: se le quita el foco.
    const a = document.activeElement as HTMLElement | null;
    if (a && a !== document.body && a.tagName === "BUTTON") a.blur();
    if (!e.repeat) c.pausar();
    return;
  }
  if (e.repeat) return;
  if (!zonasAbierta() && k >= "1" && k <= "4" && k.length === 1) return c.velocidad(Number(k) - 1);
  if (k === "escape") {
    if (zonasAbierta()) return; // la tira de zonas atiende su Esc
    const v = c.vista3D();
    if (v?.cancelarArrastre()) return;
    if (c.menuAbierto()) return c.menuConstruir(false);
    if (c.tool() !== "select") return c.herramienta("select");
    if (c.tarjeta.open) return c.tarjeta.close();
    if (c.fichaAbierta()) return c.cerrarFicha();
    return;
  }
  if (k === "b") return c.menuConstruir(!c.menuAbierto());
  const t = HERRAMIENTA[k];
  if (t) {
    if (k === "backspace") e.preventDefault();
    return c.herramienta(c.tool() === t ? "select" : t); // la misma tecla la suelta
  }
  // El 2D de respaldo: WASD y flechas mueven el mapa, R/F (RePág/AvPág) cambian de nivel. En 3D lo hace el motor.
  if (c.vista3D()) return;
  if (k === "r" || k === "pageup") { e.preventDefault(); return c.setZ(c.viewZ() - 1); }
  if (k === "f" || k === "pagedown") { e.preventDefault(); return c.setZ(c.viewZ() + 1); }
  if (/^(w|a|s|d|arrowup|arrowdown|arrowleft|arrowright)$/.test(k)) {
    if (k.startsWith("arrow")) e.preventDefault();
    teclas.add(k);
    if (!bucle) { ultimo = performance.now(); bucle = requestAnimationFrame(mover2D); }
  }
}

let ultimo = 0;
/** 2D: mientras se aprietan, WASD/flechas mueven el mapa (al soltar, se queda). */
function mover2D(now: number): void {
  const c = C!;
  const dt = Math.min(0.05, (now - ultimo) / 1000);
  ultimo = now;
  const T = teclas;
  const der = (T.has("d") || T.has("arrowright") ? 1 : 0) - (T.has("a") || T.has("arrowleft") ? 1 : 0);
  const ade = (T.has("w") || T.has("arrowup") ? 1 : 0) - (T.has("s") || T.has("arrowdown") ? 1 : 0);
  if ((!der && !ade) || c.vista3D() || modal()) { bucle = 0; return; }
  const px = 900 * dt;
  pan(c.cam, -der * px, ade * px);
  const s = c.snap();
  if (s) clampCamera(c.cam, s.w, s.h);
  c.redibujar();
  bucle = requestAnimationFrame(mover2D);
}

// ------------------------------------------------------------------ hoja Atajos

function atajos(): void {
  let d = $("dlg-atajos") as HTMLDialogElement | null;
  if (!d) {
    d = document.createElement("dialog");
    d.id = "dlg-atajos";
    d.className = "panel";
    d.setAttribute("aria-label", "Atajos de teclado");
    d.innerHTML = `<div class="panel-head"><h2>⌨ Atajos</h2><button class="close" aria-label="Cerrar">✕</button></div>
      <p class="hint">La cámara solo se mueve mientras aprietas una tecla o arrastras: nada la mueve sola.</p>
      <div class="panel-body"><dl class="atajos">${ATAJOS.map(([k, t]) => `<dt>${esc(k)}</dt><dd>${esc(t)}</dd>`).join("")}</dl></div>`;
    document.body.append(d);
    const dd = d;
    d.querySelector(".close")!.addEventListener("click", () => dd.close());
  }
  if (d.open) d.close();
  else d.showModal();
}

// ------------------------------------------------------------------ columna (pantalla ancha)

/** En pantalla ancha, `showModal()` de la tarjeta la abre en la columna, sin velo y sin parar el mapa. */
function columna(d: HTMLDialogElement): void {
  const orig = d.showModal.bind(d);
  d.showModal = () => {
    if (ANCHO.matches) {
      d.classList.add("columna");
      if (!d.open) d.show();
    } else {
      d.classList.remove("columna");
      if (!d.open) orig();
    }
  };
}

function ponerColumna(): void {
  const c = C!;
  const ancho = ANCHO.matches;
  document.body.classList.toggle("pc-col", ancho);
  let col = $("pc-columna");
  if (ancho && !col) {
    col = document.createElement("aside");
    col.id = "pc-columna";
    col.setAttribute("aria-label", "Columna");
    col.innerHTML = `<p class="pc-vacio">Haz clic en un colono, un animal o una casilla: su ficha o su tarjeta se abre aquí, sin tapar el mapa.</p>
      <p id="pc-debajo" class="pc-debajo"></p>
      <button id="pc-atajos" class="wide-btn">⌨ Atajos (?)</button>`;
    document.body.append(col);
    $("pc-atajos")!.addEventListener("click", atajos);
  }
  // Al cruzar el ancho con la tarjeta abierta, se cierra (se abre de nuevo como corresponde con el próximo clic).
  const d = c.tarjeta;
  if (d.open && d.classList.contains("columna") !== ancho) d.close();
  if (!ancho) d.classList.remove("columna");
  dispatchEvent(new Event("resize")); // el mapa (2D y 3D) mide de nuevo su ancho
}

// ------------------------------------------------------------------ al pasar el ratón

let px = -1, py = -1, pend = 0, ultimaT = 0;
const ESPERA_MS = 125; // como mucho 8 por segundo
let linea: HTMLElement | null = null;
/** Lo que costó armar la última línea (ms), para medir (`juego()` no lo necesita). */
export const costo = { n: 0, total: 0, max: 0 };

function movio(e: PointerEvent): void {
  if (e.pointerType !== "mouse" || e.buttons) return ocultarLinea();
  px = e.clientX;
  py = e.clientY;
  if (pend) return;
  const falta = Math.max(0, ESPERA_MS - (performance.now() - ultimaT));
  pend = window.setTimeout(() => { pend = 0; pintar(); }, falta);
}

function ocultarLinea(): void {
  px = -1;
  if (linea) linea.hidden = true;
  const deb = $("pc-debajo");
  if (deb) deb.textContent = "";
}

function pintar(): void {
  if (px < 0) return;
  ultimaT = performance.now();
  const t0 = performance.now();
  const txt = queHay(px, py);
  const ms = performance.now() - t0;
  costo.n++; costo.total += ms; costo.max = Math.max(costo.max, ms);
  linea ??= Object.assign(document.createElement("div"), { id: "pc-linea", role: "status" });
  if (!linea.isConnected) document.body.append(linea);
  if (!txt) { linea.hidden = true; return; }
  linea.textContent = txt;
  linea.hidden = false;
  const w = linea.offsetWidth, h = linea.offsetHeight;
  linea.style.left = `${Math.round(Math.min(innerWidth - w - 8, px + 16))}px`;
  linea.style.top = `${Math.round(py + 22 + h > innerHeight - 8 ? py - h - 10 : py + 22)}px`;
  const deb = $("pc-debajo");
  if (deb) deb.textContent = txt;
}

const OBJETO: Record<number, string> = {
  1: "tabla de muescas", 2: "ahumadero", 3: "vasijas", 4: "horno", 5: "estantes de la despensa", 6: "círculo de los mayores",
  7: "piedra del rito", 8: "fosa de cocción", 9: "repisa de herramientas", 10: "tiestos", 11: "banco de trabajo", 12: "lascas",
  13: "tina de curtir", 14: "telar", 15: "mueble", 16: "nicho", 19: "montón de leña", 20: "tumba", 21: "rincón del curandero",
  40: "estante de armas", 41: "foso", 42: "campana",
};
const MARCA: Record<number, string> = { 1: "excavar", 2: "escalera", 3: "demoler", 4: "pulir", 5: "muro", 6: "suelo", 7: "grabar" };

/** La línea de lo que hay bajo el punto de la pantalla (px de cliente), o "" si nada. */
export function queHay(cx: number, cy: number): string {
  const c = C!;
  const s = c.snap();
  if (!s) return "";
  const z = c.viewZ();
  const v = c.vista3D();
  let x: number, y: number, agente: number | null = null, fx: number, fy: number;
  if (v) {
    // Sin rayos contra las mallas (costaban ~4 ms en una GPU de software): la casilla del plano del corte y el colono
    // cuya cabeza cae a menos de 22 px del puntero.
    const t = v.casillaEn(cx, cy);
    if (!t) return "";
    x = t.x; y = t.y; fx = x + 0.5; fy = y + 0.5;
    const ag = s.agents;
    let bd = 22 * 22;
    for (let k = 0; k < ag.length; k += AGENT_STRIDE) {
      const q = v.aPantalla(ag[k + A_X] + 0.5, -z + 0.45, ag[k + A_Y] + 0.5);
      if (!q) continue;
      const d = (q.x - cx) ** 2 + (q.y - cy) ** 2;
      if (d <= bd) { bd = d; agente = ag[k + A_ID]; }
    }
  } else {
    const r = c.canvas.getBoundingClientRect();
    const t = screenToTile(c.cam, cx - r.left, cy - r.top);
    fx = t.x; fy = t.y; x = Math.floor(t.x); y = Math.floor(t.y);
    const ag = s.agents;
    let bd = 0.6 * 0.6;
    for (let k = 0; k < ag.length; k += AGENT_STRIDE) {
      const dx = ag[k + A_X] + 0.5 - fx, dy = ag[k + A_Y] + 0.5 - fy, d = dx * dx + dy * dy;
      if (d <= bd) { bd = d; agente = ag[k + A_ID]; }
    }
  }
  if (x < 0 || y < 0 || x >= s.w || y >= s.h) return "";
  if (agente !== null) {
    const p = c.colonos().find((k) => k.agent === agente);
    if (p) return [p.name, p.dead ? "difunto" : p.task, p.drafted ? "reclutado" : "", `nivel ${p.z}`].filter(Boolean).join(" · ");
  }
  const an = animalNear(s, fx, fy, 0.7);
  if (an) return `${SPECIES[an.species]?.name ?? "animal"}${an.flags & FA_DANGEROUS ? ", peligroso" : ""}`;
  const fu = hearthAt(s, x, y);
  if (fu) return `hoguera ${fu.lit ? (fu.dozing ? "en brasas" : "encendida") : "apagada"}`;
  const vo = s.vista;
  if (vo) for (let k = 0; k + 3 < vo.length; k += 4) if (vo[k + 1] === x && vo[k + 2] === y && OBJETO[vo[k]]) return OBJETO[vo[k]];
  const i = y * s.w + x;
  const tile = s.tiles[i];
  const partes = [TILE_INFO[tile]?.name ?? "casilla"];
  if (mats && mats.length === s.tiles.length && TILE_INFO[tile]?.solid) {
    const m = MATERIAL_DEFS[mats[i]]?.name;
    if (m && m !== partes[0]) partes.push(m);
  }
  const mk = MARCA[s.marks[i]];
  if (mk) partes.push(`marcada: ${mk}`);
  return partes.join(" · ");
}

/** Teclas que lee el motor 3D (src/tres/motor.ts) y la tira de zonas: los atajos nuevos no las pisan. */
export const TECLAS_DE_OTROS = ["w", "a", "s", "d", "q", "e", "z", "x", "t", "g", "r", "f", "n", "+", "-", "=", "_", "<", ">", "home", "pageup", "pagedown", "delete", "enter"];

let mats: Uint8Array | null = null;
let matsZ = -1;
/** Cada foto: guarda los materiales del nivel visible (llegan solo cuando cambian). */
export function foto(s: Snapshot): void {
  if (s.mats) { mats = s.mats; matsZ = s.z; }
  else if (s.z !== matsZ) mats = null;
  if (px >= 0 && linea && !linea.hidden && !pend && performance.now() - ultimaT > 400) pintar(); // lo que se mueve bajo el ratón quieto
}
