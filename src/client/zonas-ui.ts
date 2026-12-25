/**
 * Z2: las zonas del jugador en la pantalla (docs/diseno.md, "Enfermería y zonas", "Con el dedo y con el ratón";
 * decisión "Zonas en pantalla y en 3D (Z2)"). Se carga con import() desde main.ts al abrir 🔨 → 🗺 Zonas (o cuando la
 * foto ya trae zonas, para dibujar sus postes en el 2D).
 *
 * - Tira de cinco botones (Cuarto, Huerto, Aquí no, No pasar, Adentro) sobre la barra; mientras está abierta, la capa
 *   se ve (suelo teñido y nombres).
 * - Cuarto: un toque en el suelo de un cuarto cerrado lo tiñe entero (la regla de `obras.geometria`) y abre la hoja
 *   "¿Para qué es este cuarto?" con seis botones; si no es un cuarto cerrado, la hoja lo dice y ofrece marcar un
 *   rectángulo. Un dedo arrastra la cámara (no marca nada).
 * - Las cuatro de suelo: un dedo arrastra un rectángulo sobre el nivel del corte; al soltar queda en vista previa con
 *   ✓ y ✕ junto a su esquina (el pulgar tapa el dibujo: se confirma después de mirar). Empezar el arrastre dentro de
 *   una zona de la misma clase le suma el rectángulo. Dos dedos mueven la cámara y cancelan (motor.ts, input.ts).
 *   Con el ratón: arrastrar y soltar confirma; Mayús suma a la zona donde empieza; Ctrl resta de ella.
 * - Un toque sobre una zona abre su tarjeta: Mover, Agrandar, Recortar y Quitar (y También abajo en Adentro y No
 *   pasar; Cambiar y Quitar en un destino de cuarto). Nunca se pinta casilla por casilla: lo más fino es un 1 × 1.
 * - Teclado (PC): N abre y cierra la tira (Z ya inclina la cámara 3D), 1–5 eligen, Supr quita la zona bajo el
 *   cursor, Intro confirma y Esc cancela.
 *
 * Manda las órdenes `OrdenZona` del contrato (zonas/api.ts) y lee `Snapshot.zonas`. Con `?demo=zonas` las aplica a
 * la vista de ejemplo (zonas-vista.ts, `aplicarOrden`). La cámara nunca se mueve sola.
 */
import type { Snapshot, TileMsg } from "../core/protocol";
import type { Destino, OrdenZona, Rect, ZonaK, ZonaVista } from "../core/zonas/api";
import { DESTINOS, ZONAS_K } from "../core/zonas/api";
import { DESTINO_DEF, ZONA_DEF, ZONAS_LINEA, ZONAS_UI } from "../content/zonas";
import { type Camera, screenToTile, tileToScreen } from "./camera";
import type { Tool } from "./input";
import { ZONAS2D } from "./render";
import {
  ZV, agrandar, defDe, mover, normal, rellenarCuarto, aplicarOrden, tomarVista, vistaActual, zonaEn, type PreviaZona,
} from "./zonas-vista";

export interface ZonasCtx {
  snap(): Snapshot | null;
  viewZ(): number;
  tool(): Tool;
  setTool(t: Tool): void;
  send(m: OrdenZona | { type: "query"; what: "tile"; x: number; y: number; z: number }): void;
  toast(t: string): void;
  redibujar(): void;
  /** El motor 3D, si el mapa se dibuja en 3D. */
  vista3D(): { casillaEn(cx: number, cy: number): { x: number; y: number } | null; aPantalla(X: number, Y: number, Z: number): { x: number; y: number } | null } | null;
  cam: Camera;
  canvas: HTMLCanvasElement;
  canvas3D: HTMLCanvasElement;
  demo: boolean;
  sonar(tipo: "tap" | "denied"): void;
}

type Clase = "cuarto" | ZonaK;
const CLASES: readonly Clase[] = ["cuarto", ...ZONAS_K];
type Accion = { tipo: "mover" | "agrandar" | "recortar"; id: number } | null;
interface Pendiente { orden: OrdenZona; previa: PreviaZona; texto: string }

let C: ZonasCtx | null = null;
let clase: Clase = "cuarto";
let accion: Accion = null;
let pend: Pendiente | null = null;
let hoja: { x: number; y: number; z: number; llave: number; cerrado: boolean; deducido: string } | null = null;
let tarjeta = -1;
let pedido: { x: number; y: number; z: number } | null = null;
let eligeRect = false;
/** Lo del último puntero (sobre la página): ratón o dedo, Mayús y Ctrl. */
const mods = { raton: false, shift: false, ctrl: false, x: -1, y: -1 };
let raf = 0;
const TACTIL = matchMedia("(pointer: coarse)").matches;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
const rgba = (c: number, a: number) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
const colorClase = (k: Clase) => (k === "cuarto" ? 0xe8b04a : ZONA_DEF[k].color);

// ------------------------------------------------------------------ lo que main.ts llama

export function instalar(ctx: ZonasCtx): void {
  if (C) return;
  C = ctx;
  estilos();
  armarDom();
  ZONAS2D.f = dibujar2D;
  addEventListener("pointerdown", (e) => {
    mods.raton = e.pointerType === "mouse";
    mods.shift = e.shiftKey;
    mods.ctrl = e.ctrlKey || e.metaKey;
  }, true);
  addEventListener("pointermove", (e) => { mods.x = e.clientX; mods.y = e.clientY; }, { passive: true });
  addEventListener("keydown", tecla);
  addEventListener("resize", () => ubicar());
}

/** La tira 🗺 Zonas: abrir (elige la herramienta) o cerrar. */
export function abrir(on = !ZV.abierta): void {
  if (!C) return;
  ZV.abierta = on;
  $("zonas-tira")!.hidden = !on;
  if (on) {
    if (C.tool() !== "zona") C.setTool("zona");
    pintarTira();
    ubicar();
    bucle();
  } else {
    cancelarTodo();
    if (C.tool() === "zona") C.setTool("select");
  }
  cambio();
}

/** Cada foto: guarda la vista de las zonas (y con `?demo=zonas` le pone la de ejemplo, para el 3D). */
export function foto(s: Snapshot): void {
  if (C?.demo && ZV.demo) s.zonas = ZV.demo;
  else if (tomarVista(s.zonas)) cambio();
  if (tarjeta >= 0 && !vistaActual()?.zonas.some((z) => z.id === tarjeta)) cerrarTarjeta();
}

/** ¿Arrastrar marca (true) o mueve la cámara (false)? */
export function arrastra(): boolean {
  return ZV.abierta && (accion !== null || clase !== "cuarto");
}
/** Mover y agrandar dibujan su vista previa: el rectángulo del arrastre no se muestra. */
export function ocultaRect(): boolean {
  return accion?.tipo === "mover" || accion?.tipo === "agrandar";
}

/** El rectángulo en curso (el arrastre del 2D o del 3D; x0, y0 es donde empezó). */
export function previa(r: Rect | null): void {
  if (!r) {
    if (!pend) ZV.previa = null;
    return cambio();
  }
  if (pend) cancelarPend();
  const p = calcular(r);
  ZV.previa = "previa" in p ? p.previa : null;
  cambio();
}

/** Al soltar el arrastre. Un 1 × 1 sin acción es un toque. */
export function confirmar(r: Rect): void {
  if (!C) return;
  if (!accion && r.x0 === r.x1 && r.y0 === r.y1) return toque(r.x0, r.y0, C.viewZ());
  const p = calcular(r);
  if ("error" in p) {
    ZV.previa = null;
    C.sonar("denied");
    C.toast(p.error);
    return cambio();
  }
  if (mods.raton) {
    ZV.previa = null;
    mandar(p.orden, p.texto);
  } else {
    pend = p;
    ZV.previa = p.previa;
    pintarOk();
  }
  cambio();
}

/** Un toque en el mapa con la herramienta de zonas. */
export function toque(x: number, y: number, z: number): void {
  if (!C) return;
  const s = C.snap();
  if (!s) return;
  if (pend) { cancelarPend(); return; }
  if (hoja) { cerrarHoja(); return; }
  const zo = zonaEn(vistaActual(), x, y, z);
  if (accion) {
    // Un toque con una acción pendiente: "un toque confirma" en mover (sin arrastre no hay a dónde: se cancela).
    accion = null;
    pintarTira();
    return cambio();
  }
  if (zo && (clase !== "cuarto" || zo.cuarto || tarjeta >= 0)) return abrirTarjeta(zo.id);
  if (tarjeta >= 0) cerrarTarjeta();
  if (clase === "cuarto") return tocarCuarto(x, y, z);
  // Un toque en el suelo libre: un rectángulo de 1 × 1.
  confirmarUno({ x0: x, y0: y, x1: x, y1: y });
}

/** La respuesta del worker a la casilla pedida para la hoja (lo deducido hoy). true si era de las zonas. */
export function alTile(t: TileMsg): boolean {
  const q = pedido;
  if (!q || q.x !== t.x || q.y !== t.y || q.z !== t.z) return false;
  pedido = null;
  if (!hoja || hoja.x !== t.x || hoja.y !== t.y) return true;
  const c = t.cuarto ?? t.obra?.cuarto;
  if (c) {
    hoja.deducido = c.nombre;
    if (c.tiles?.length && ZV.cuarto) ZV.cuarto.tiles = c.tiles.map((i) => i % (C!.snap()!.w * C!.snap()!.h));
  }
  pintarHoja();
  cambio();
  return true;
}

// ------------------------------------------------------------------ cuentas

function calcular(r: Rect): Pendiente | { error: string } {
  const s = C!.snap()!, z = C!.viewZ(), v = vistaActual();
  const n = normal(r, s.w, s.h);
  if (!n) return { error: "Fuera del mapa" };
  if (accion) {
    const zo = v?.zonas.find((q) => q.id === accion!.id);
    if (!zo) return { error: "Esa zona ya no está" };
    const col = defDe(zo.k).color, nom = defDe(zo.k).nombre;
    if (accion.tipo === "mover") {
      const dx = r.x1 - r.x0, dy = r.y1 - r.y0;
      return { orden: { type: "zona", act: "mover", id: zo.id, dx, dy }, previa: { z: zo.z, rects: mover(zo.rects, dx, dy, s.w, s.h), color: col }, texto: `${nom}: movida` };
    }
    if (accion.tipo === "agrandar") {
      const ag = agrandar(zo.rects, r)!;
      const rects = zo.rects.map((q, k) => (k === ag.idx ? ag.a : q));
      return { orden: { type: "zona", act: "agrandar", id: zo.id, rect: ag.idx, a: ag.a }, previa: { z: zo.z, rects, color: col }, texto: `${nom}: agrandada` };
    }
    return { orden: { type: "zona", act: "recortar", id: zo.id, rect: n }, previa: { z: zo.z, rects: [n], color: col, resta: true }, texto: `${nom}: recortada` };
  }
  if (clase === "cuarto") return { error: "Cuarto: toca el suelo de un cuarto" };
  const en = zonaEn(v, r.x0, r.y0, z);
  if (mods.raton && mods.ctrl) {
    if (!en || en.cuarto) return { error: "Ctrl resta: empieza el arrastre dentro de una zona" };
    return { orden: { type: "zona", act: "recortar", id: en.id, rect: n }, previa: { z, rects: [n], color: defDe(en.k).color, resta: true }, texto: `${defDe(en.k).nombre}: recortada` };
  }
  const suma = en && !en.cuarto && (mods.raton ? mods.shift : en.k === clase) ? en : null;
  if (suma) {
    const k = suma.k as ZonaK;
    return { orden: { type: "zona", act: "poner", k, z, rect: n, id: suma.id }, previa: { z, rects: [n], color: ZONA_DEF[k].color }, texto: `${ZONA_DEF[k].icono} ${ZONA_DEF[k].nombre}: un rectángulo más` };
  }
  const k = clase;
  return { orden: { type: "zona", act: "poner", k, z, rect: n }, previa: { z, rects: [n], color: ZONA_DEF[k].color }, texto: `${ZONA_DEF[k].icono} ${ZONA_DEF[k].nombre} marcada` };
}

function confirmarUno(r: Rect): void {
  const p = calcular(r);
  if ("error" in p) { C!.toast(p.error); return; }
  if (mods.raton) mandar(p.orden, p.texto);
  else {
    pend = p;
    ZV.previa = p.previa;
    pintarOk();
  }
  cambio();
}

function mandar(o: OrdenZona, texto: string): void {
  const c = C!;
  c.sonar("tap");
  if (c.demo) {
    const s = c.snap()!;
    const r = aplicarOrden(ZV.demo ?? { version: 0, zonas: [] }, o, {
      w: s.w, h: s.h, dia: 0,
      cuartoDe: (llave) => {
        const p = llave % (s.w * s.h), cu = rellenarCuarto(s.tiles, s.w, s.h, p % s.w, Math.floor(p / s.w), c.viewZ());
        return cu.cerrado ? { tiles: cu.tiles, deducido: hoja?.deducido || `cuarto de ${cu.tiles.length} casillas` } : null;
      },
    });
    if (typeof r === "string") { c.sonar("denied"); c.toast(r); return; }
    ZV.demo = r;
    ZV.version++;
  } else c.send(o);
  c.toast(texto);
  if (accion) { accion = null; pintarTira(); }
}

// ------------------------------------------------------------------ cuarto de un toque y su hoja

function tocarCuarto(x: number, y: number, z: number): void {
  const c = C!, s = c.snap()!;
  if (s.z !== z) return;
  const cu = rellenarCuarto(s.tiles, s.w, s.h, x, y, z);
  const llave = (z * s.h + y) * s.w + x;
  hoja = { x, y, z, llave, cerrado: cu.cerrado, deducido: "" };
  ZV.cuarto = cu.cerrado ? { z, tiles: cu.tiles, color: 0xe8b04a } : null;
  if (cu.cerrado) {
    pedido = { x, y, z };
    c.send({ type: "query", what: "tile", x, y, z });
  }
  c.sonar(cu.cerrado ? "tap" : "denied");
  pintarHoja();
  cambio();
}

function pintarHoja(): void {
  const el = $("zonas-hoja")!;
  if (!hoja) { el.hidden = true; return; }
  const v = vistaActual();
  const ya = v?.zonas.find((q) => q.cuarto && q.z === hoja!.z && q.rects.some((r) => r.x0 <= hoja!.x && hoja!.x <= r.x1 && r.y0 <= hoja!.y && hoja!.y <= r.y1));
  if (!hoja.cerrado) {
    el.innerHTML = `<p>${esc(ZONAS_UI.abierto)}</p><div class="zn-fila"><button data-z="rect">▭ ${esc(ZONAS_UI.marcar)}</button><button data-z="x" aria-label="Cerrar">✕</button></div>`;
  } else {
    const hoy = ya?.deducido || hoja.deducido || "un cuarto cerrado"; // con destino, la casilla dice el destino: lo deducido viene en la vista (Z1)
    el.innerHTML = `<h3>${esc(ZONAS_UI.pregunta)}</h3><div class="zn-dest">${DESTINOS.map((d) => {
      const df = DESTINO_DEF[d];
      return `<button data-d="${d}" class="${ya?.k === d ? "active" : ""}" style="--c:${hex(df.color)}"><span>${df.icono}</span>${esc(df.nombre)}</button>`;
    }).join("")}</div><p class="zn-hoy">${esc(ZONAS_UI.hoy.replace("{d}", hoy))}</p><div class="zn-fila">${ya ? `<button data-z="quitar">${esc(ZONAS_UI.quitar)}</button>` : ""}<button data-z="x" aria-label="Cerrar">✕</button></div>`;
  }
  el.hidden = false;
  el.querySelectorAll<HTMLButtonElement>("[data-d]").forEach((b) => b.addEventListener("click", () => {
    const d = b.dataset.d as Destino;
    const h = hoja!;
    cerrarHoja();
    mandar({ type: "zona", act: "destino", llave: h.llave, d }, `${DESTINO_DEF[d].icono} Este cuarto es para ${DESTINO_DEF[d].nombre.toLowerCase()}`);
    cambio();
  }));
  el.querySelectorAll<HTMLButtonElement>("[data-z]").forEach((b) => b.addEventListener("click", () => {
    const a = b.dataset.z, h = hoja!;
    cerrarHoja();
    if (a === "quitar") mandar({ type: "zona", act: "destino", llave: h.llave, d: null }, "El cuarto vuelve a lo que deducen");
    if (a === "rect") { eligeRect = true; pintarTira(); }
    cambio();
  }));
  ubicar();
}

function cerrarHoja(): void {
  hoja = null;
  pedido = null;
  ZV.cuarto = null;
  $("zonas-hoja")!.hidden = true;
  cambio();
}

// ------------------------------------------------------------------ tarjeta de una zona

function abrirTarjeta(id: number): void {
  tarjeta = id;
  ZV.elegida = id;
  pintarTarjeta();
  C!.sonar("tap");
  cambio();
}

function cerrarTarjeta(): void {
  tarjeta = -1;
  ZV.elegida = -1;
  $("zonas-tarjeta")!.hidden = true;
  cambio();
}

function pintarTarjeta(): void {
  const el = $("zonas-tarjeta")!;
  const zo = vistaActual()?.zonas.find((q) => q.id === tarjeta);
  if (!zo) { el.hidden = true; return; }
  const df = defDe(zo.k);
  const linea = zo.cuarto
    ? (zo.falta.length ? ZONAS_LINEA.falta.replace("{x}", zo.falta.join(", ")) : ZONAS_LINEA.tuya).replace("{d}", `Cuarto para ${df.nombre.toLowerCase()}`)
    : ZONAS_LINEA.tuya.replace("{d}", df.nombre) + (zo.falta.length ? ` · ${zo.falta.join(" · ")}` : "");
  const tam = zo.rects.reduce((a, r) => a + (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1), 0);
  const bot = (a: string, t: string) => `<button data-a="${a}">${esc(t)}</button>`;
  const botones = zo.cuarto
    ? bot("cambiar", "Cambiar") + bot("quitar", ZONAS_UI.quitar)
    : bot("mover", ZONAS_UI.mover) + bot("agrandar", ZONAS_UI.agrandar) + bot("recortar", ZONAS_UI.recortar) + bot("quitar", ZONAS_UI.quitar)
      + (zo.k === "adentro" || zo.k === "nopasar" ? bot("abajo", ZONAS_UI.abajo) : "");
  el.innerHTML = `<div class="zn-cab" style="--c:${hex(df.color)}"><b>${df.icono} ${esc(df.nombre)}</b><button data-a="x" aria-label="Cerrar">✕</button></div>`
    + `<p>${esc(linea)}</p><p class="zn-ayuda">${esc(df.ayuda)} · ${tam} casillas${zo.cuarto && zo.deducido ? ` · hoy: ${esc(zo.deducido)}` : ""}</p><div class="zn-acc">${botones}</div>`;
  el.hidden = false;
  el.querySelectorAll<HTMLButtonElement>("[data-a]").forEach((b) => b.addEventListener("click", () => accionTarjeta(zo, b.dataset.a!)));
  ubicar();
}

function accionTarjeta(zo: ZonaVista, a: string): void {
  const df = defDe(zo.k);
  if (a === "x") return cerrarTarjeta();
  if (a === "quitar") { cerrarTarjeta(); return mandar({ type: "zona", act: "quitar", id: zo.id }, `${df.nombre}: quitada`); }
  if (a === "abajo") { cerrarTarjeta(); return mandar({ type: "zona", act: "abajo", id: zo.id }, `${df.nombre}: también en el nivel de abajo`); }
  if (a === "cambiar") {
    const s = C!.snap()!, p = zo.poste % (s.w * s.h);
    cerrarTarjeta();
    clase = "cuarto";
    pintarTira();
    return tocarCuarto(p % s.w, Math.floor(p / s.w), zo.z);
  }
  if (a === "mover" || a === "agrandar" || a === "recortar") {
    cerrarTarjeta();
    accion = { tipo: a, id: zo.id };
    ZV.elegida = zo.id;
    pintarTira();
    cambio();
  }
}

// ------------------------------------------------------------------ ✓ ✕

function cancelarPend(): void {
  pend = null;
  ZV.previa = null;
  $("zonas-ok")!.hidden = true;
  cambio();
}

function aceptarPend(): void {
  const p = pend;
  if (!p) return;
  pend = null;
  ZV.previa = null;
  $("zonas-ok")!.hidden = true;
  mandar(p.orden, p.texto);
  cambio();
}

function pintarOk(): void {
  $("zonas-ok")!.hidden = !pend;
  ubicar();
}

function cancelarTodo(): void {
  pend = null;
  accion = null;
  eligeRect = false;
  ZV.previa = null;
  $("zonas-ok")!.hidden = true;
  cerrarHoja();
  cerrarTarjeta();
}

// ------------------------------------------------------------------ teclado

function tecla(e: KeyboardEvent): void {
  if (!C || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) || document.querySelector("dialog[open]:not(.columna)")) return;
  if (e.key === "n" || e.key === "N") { abrir(); return; }
  if (!ZV.abierta) return;
  const k = Number(e.key);
  if (k >= 1 && k <= 5) { elegir(CLASES[k - 1]); return; }
  if (e.key === "Enter" && pend) { e.preventDefault(); aceptarPend(); return; }
  if (e.key === "Escape") {
    if (pend) cancelarPend();
    else if (hoja) cerrarHoja();
    else if (tarjeta >= 0) cerrarTarjeta();
    else if (accion) { accion = null; pintarTira(); cambio(); }
    else abrir(false);
    return;
  }
  if (e.key === "Delete" || e.key === "Supr") {
    const p = bajoCursor();
    const zo = p && zonaEn(vistaActual(), p.x, p.y, C.viewZ());
    if (zo) mandar({ type: "zona", act: "quitar", id: zo.id }, `${defDe(zo.k).nombre}: quitada`);
  }
}

function bajoCursor(): { x: number; y: number } | null {
  const c = C!;
  if (mods.x < 0) return null;
  const v = c.vista3D();
  if (v) return v.casillaEn(mods.x, mods.y);
  const r = c.canvas.getBoundingClientRect(), t = screenToTile(c.cam, mods.x - r.left, mods.y - r.top);
  return { x: Math.floor(t.x), y: Math.floor(t.y) };
}

function elegir(k: Clase): void {
  clase = k;
  accion = null;
  eligeRect = false;
  if (pend) cancelarPend();
  if (hoja) cerrarHoja();
  C!.sonar("tap");
  pintarTira();
}

// ------------------------------------------------------------------ DOM: tira, hoja, tarjeta, ✓ ✕, nombres

function armarDom(): void {
  const div = (id: string, cls = "") => {
    const d = document.createElement("div");
    d.id = id;
    if (cls) d.className = cls;
    d.hidden = true;
    document.body.appendChild(d);
    return d;
  };
  const tira = div("zonas-tira", "zn-panel");
  tira.innerHTML = `<p id="zonas-ayuda"></p><div class="zn-botones">${CLASES.map((k, i) => {
    const d = k === "cuarto" ? { icono: "🚪", nombre: ZONAS_UI.cuarto } : ZONA_DEF[k];
    return `<button data-k="${k}" title="${i + 1}" style="--c:${hex(colorClase(k))}"><span>${d.icono}</span>${esc(d.nombre)}</button>`;
  }).join("")}<button data-k="x" class="zn-cerrar" aria-label="Cerrar zonas" title="N / Esc">✕</button></div>`;
  tira.querySelectorAll<HTMLButtonElement>("[data-k]").forEach((b) => b.addEventListener("click", () => (b.dataset.k === "x" ? abrir(false) : elegir(b.dataset.k as Clase))));
  div("zonas-hoja", "zn-panel");
  div("zonas-tarjeta", "zn-panel");
  const ok = div("zonas-ok");
  ok.innerHTML = `<button data-ok="1" aria-label="Confirmar">${ZONAS_UI.confirmar}</button><button data-ok="0" aria-label="Cancelar">${ZONAS_UI.cancelar}</button>`;
  ok.querySelector('[data-ok="1"]')!.addEventListener("click", aceptarPend);
  ok.querySelector('[data-ok="0"]')!.addEventListener("click", cancelarPend);
  const nom = div("zonas-nombres");
  nom.hidden = false;
}

function pintarTira(): void {
  const tira = $("zonas-tira");
  if (!tira) return;
  tira.querySelectorAll<HTMLButtonElement>("[data-k]").forEach((b) => {
    b.classList.toggle("active", b.dataset.k === clase && !accion);
    b.classList.toggle("zn-late", eligeRect && b.dataset.k !== "cuarto" && b.dataset.k !== "x");
  });
  const zo = accion && vistaActual()?.zonas.find((q) => q.id === accion!.id);
  const nom = zo ? defDe(zo.k).nombre : "";
  $("zonas-ayuda")!.textContent = accion
    ? accion.tipo === "mover" ? `${nom}: arrastra desde la zona hasta donde va` : accion.tipo === "agrandar" ? `${nom}: arrastra una esquina hasta donde llega` : `${nom}: arrastra lo que se quita`
    : eligeRect ? "Elige Huerto, Aquí no, No pasar, Adentro o Cantera y arrastra un rectángulo"
      : clase === "cuarto" ? "Toca el suelo de un cuarto cerrado: ¿para qué es?"
        : `${ZONA_DEF[clase].ayuda}. ${TACTIL ? "Arrastra un rectángulo; dos dedos mueven la vista" : "Arrastra (Mayús suma, Ctrl resta)"}`;
}

/** Coloca la tira sobre la barra (o a su derecha si está de costado), la hoja y la tarjeta sobre la tira y ✓ ✕. */
function ubicar(): void {
  const tira = $("zonas-tira"), tools = $("tools");
  if (!tira || !tools) return;
  const tr = tools.getBoundingClientRect();
  const costado = getComputedStyle(tools).flexDirection === "column";
  const abajo = costado ? 12 : Math.round(innerHeight - tr.top + 8);
  const izq = costado ? Math.round(tr.right + 8) : 8;
  for (const el of [tira, $("zonas-hoja")!, $("zonas-tarjeta")!]) {
    el.style.left = `${izq}px`;
    el.style.right = costado ? "auto" : "8px";
  }
  tira.style.bottom = `${abajo}px`;
  const sobre = abajo + (tira.hidden ? 0 : tira.offsetHeight + 8);
  $("zonas-hoja")!.style.bottom = `${sobre}px`;
  $("zonas-tarjeta")!.style.bottom = `${sobre}px`;
  ubicarOk();
}

function ubicarOk(): void {
  const ok = $("zonas-ok");
  if (!ok || ok.hidden || !pend) return;
  const p = pend.previa;
  let x1 = -Infinity, y1 = -Infinity;
  for (const r of p.rects) { x1 = Math.max(x1, r.x1); y1 = Math.max(y1, r.y1); }
  const q = aPantalla(x1 + 1, y1 + 1, p.z);
  if (!q) return;
  const w = ok.offsetWidth || 112, h = ok.offsetHeight || 52;
  const top = Math.max(8, Math.min(innerHeight - h - 8, q.y + 8));
  const left = Math.max(8, Math.min(innerWidth - w - 8, q.x + 8));
  ok.style.left = `${Math.round(left)}px`;
  ok.style.top = `${Math.round(top)}px`;
}

/** De la casilla (esquina x, y del nivel z) a la pantalla, en px de cliente. */
function aPantalla(x: number, y: number, z: number): { x: number; y: number } | null {
  const c = C!, v = c.vista3D();
  if (v) return v.aPantalla(x, -z, y);
  const r = c.canvas.getBoundingClientRect(), t = tileToScreen(c.cam, x, y);
  return { x: r.left + t.x, y: r.top + t.y };
}

/** Los nombres de las zonas en 3D (HTML, 12 px, siempre de cara): solo con la capa abierta. */
function nombres3D(): void {
  const el = $("zonas-nombres")!, c = C!, v = c.vista3D(), vi = vistaActual();
  if (!v || !ZV.abierta || !vi) { if (el.childElementCount) el.innerHTML = ""; return; }
  const z = c.viewZ();
  const lista = vi.zonas.filter((q) => q.z === z && q.rects.length);
  while (el.childElementCount < lista.length) el.appendChild(document.createElement("span"));
  while (el.childElementCount > lista.length) el.lastElementChild!.remove();
  lista.forEach((zo, k) => {
    const sp = el.children[k] as HTMLElement;
    const r = zo.rects[0], df = defDe(zo.k);
    const txt = `${df.icono} ${zo.cuarto ? `Para ${df.nombre.toLowerCase()}` : df.nombre}`;
    if (sp.textContent !== txt) sp.textContent = txt;
    sp.style.color = hex(df.color);
    const q = v.aPantalla(r.x0 + 0.1, -z + 0.05, r.y0 + 0.1);
    sp.hidden = !q;
    if (q) sp.style.transform = `translate(${Math.round(q.x)}px, ${Math.round(q.y)}px)`;
  });
}

function bucle(): void {
  cancelAnimationFrame(raf);
  const paso = () => {
    if (!C) return;
    if (ZV.abierta && C.tool() !== "zona") { abrir(false); }
    if (!ZV.abierta) { nombres3D(); return; }
    ubicarOk();
    nombres3D();
    raf = requestAnimationFrame(paso);
  };
  raf = requestAnimationFrame(paso);
}

function cambio(): void {
  ZV.version++;
  C?.redibujar();
}

// ------------------------------------------------------------------ 2D de respaldo

function dibujar2D(ctx: CanvasRenderingContext2D, ts: number, ox: number, oy: number, tx0: number, ty0: number, tx1: number, ty1: number, far: boolean): void {
  const c = C;
  if (!c) return;
  const z = c.viewZ(), v = vistaActual();
  const fuera = (r: Rect) => r.x1 < tx0 || r.y1 < ty0 || r.x0 > tx1 || r.y0 > ty1;
  const caja = (r: Rect) => [ox + r.x0 * ts, oy + r.y0 * ts, (r.x1 - r.x0 + 1) * ts, (r.y1 - r.y0 + 1) * ts] as const;
  ctx.save();
  if (v) {
    const s = c.snap();
    for (const zo of v.zonas) {
      if (zo.z !== z) continue;
      const col = defDe(zo.k).color;
      for (const r of zo.rects) {
        if (fuera(r)) continue;
        const [px, py, w, h] = caja(r);
        if (ZV.abierta) {
          ctx.fillStyle = rgba(col, 0.18);
          ctx.fillRect(px, py, w, h);
          ctx.strokeStyle = rgba(col, 0.95);
          ctx.lineWidth = zo.id === ZV.elegida ? 3 : 1.5;
          ctx.strokeRect(px + 0.5, py + 0.5, w - 1, h - 1);
        }
        if (zo.k === "nopasar") {
          // Las piedras rojas del borde: siempre a la vista.
          ctx.strokeStyle = rgba(0x9a4a3c, 0.95);
          ctx.lineWidth = Math.max(2, ts / 6);
          ctx.setLineDash([Math.max(2, ts / 4), Math.max(2, ts / 4)]);
          ctx.strokeRect(px + ts * 0.12, py + ts * 0.12, w - ts * 0.24, h - ts * 0.24);
          ctx.setLineDash([]);
        }
      }
      // El poste: estaca y tablilla del color, en la esquina de su casilla.
      if (zo.poste >= 0 && s && ts >= 8) {
        const p = zo.poste % (s.w * s.h), x = p % s.w, y = Math.floor(p / s.w);
        if (x >= tx0 && x <= tx1 && y >= ty0 && y <= ty1) {
          const px = ox + x * ts, py = oy + y * ts;
          ctx.fillStyle = "#6e4a2c";
          ctx.fillRect(px + ts * 0.18, py + ts * 0.12, Math.max(1.5, ts * 0.07), ts * 0.42);
          ctx.fillStyle = hex(col);
          ctx.fillRect(px + ts * 0.06, py + ts * 0.06, ts * 0.3, ts * 0.2);
          ctx.strokeStyle = "#2a1d12";
          ctx.lineWidth = 1;
          ctx.strokeRect(px + ts * 0.06, py + ts * 0.06, ts * 0.3, ts * 0.2);
        }
      }
      if (ZV.abierta && !far && zo.rects[0] && !fuera(zo.rects[0])) {
        const df = defDe(zo.k), r = zo.rects[0];
        const txt = `${df.icono} ${zo.cuarto ? `Para ${df.nombre.toLowerCase()}` : df.nombre}`;
        ctx.font = "600 12px system-ui, sans-serif";
        ctx.textBaseline = "top";
        const px = ox + r.x0 * ts + 4, py = oy + r.y0 * ts + (ts >= 16 ? 4 : -16);
        const w = ctx.measureText(txt).width;
        ctx.fillStyle = "rgba(20,16,12,.7)";
        ctx.fillRect(px - 2, py - 2, w + 4, 16);
        ctx.fillStyle = hex(df.color);
        ctx.fillText(txt, px, py);
      }
    }
  }
  const pv = ZV.previa;
  if (pv && pv.z === z) {
    const col = pv.resta ? 0xd0604a : pv.color;
    for (const r of pv.rects) {
      const [px, py, w, h] = caja(r);
      ctx.fillStyle = rgba(col, 0.45);
      ctx.fillRect(px, py, w, h);
      ctx.strokeStyle = rgba(col, 1);
      ctx.lineWidth = 2;
      if (pv.resta) ctx.setLineDash([4, 3]);
      ctx.strokeRect(px + 1, py + 1, w - 2, h - 2);
      ctx.setLineDash([]);
    }
  }
  const cu = ZV.cuarto, s = c.snap();
  if (cu && cu.z === z && s) {
    ctx.fillStyle = rgba(cu.color, 0.35);
    for (const t of cu.tiles) ctx.fillRect(ox + (t % s.w) * ts, oy + Math.floor(t / s.w) * ts, ts, ts);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ estilos (aquí, para no cargar style.css)

function estilos(): void {
  const st = document.createElement("style");
  st.textContent = `
.zn-panel { position: fixed; z-index: 7; background: rgba(27, 23, 18, .97); border-radius: 14px; padding: 8px; box-shadow: 0 4px 18px rgba(0,0,0,.45); max-width: 560px; margin: 0 auto; font-size: 13px; }
.zn-panel[hidden], #zonas-ok[hidden] { display: none; }
.zn-panel p { margin: 2px 4px 6px; line-height: 1.3; }
#zonas-ayuda { font-size: 12px; opacity: .9; min-height: 16px; }
.zn-botones { display: flex; gap: 4px; }
.zn-botones button { flex: 1; min-width: 0; min-height: 52px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; font-size: 12px; padding: 2px; border-bottom: 3px solid var(--c); }
.zn-botones button span { font-size: 18px; line-height: 1; }
.zn-botones .zn-cerrar { flex: 0 0 48px; border-bottom: 0; font-size: 18px; }
.zn-botones button.active { background: #5a4630; color: var(--text); outline: 2px solid var(--c); outline-offset: -2px; }
@keyframes zn-late { 50% { filter: brightness(1.6); } }
.zn-late { animation: zn-late 0.9s ease-in-out 3; }
#zonas-hoja h3 { margin: 2px 4px 8px; font-size: 15px; }
.zn-dest { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.zn-dest button { min-height: 52px; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 13px; border-bottom: 3px solid var(--c); }
.zn-dest button span { font-size: 18px; }
.zn-dest button.active { outline: 2px solid var(--c); outline-offset: -2px; background: #5a4630; color: var(--text); }
.zn-hoy { opacity: .85; font-size: 12px; margin-top: 8px !important; }
.zn-fila { display: flex; gap: 6px; justify-content: flex-end; }
.zn-fila button { min-height: 48px; padding: 0 14px; }
.zn-cab { display: flex; align-items: center; justify-content: space-between; border-left: 4px solid var(--c); padding-left: 8px; font-size: 15px; }
.zn-cab button { width: 48px; }
.zn-ayuda { font-size: 12px; opacity: .8; }
.zn-acc { display: flex; flex-wrap: wrap; gap: 6px; }
.zn-acc button { flex: 1 1 22%; min-height: 48px; padding: 0 6px; font-size: 13px; }
#zonas-ok { position: fixed; z-index: 7; display: flex; gap: 8px; }
#zonas-ok button { width: 52px; height: 52px; font-size: 22px; font-weight: 700; box-shadow: 0 2px 10px rgba(0,0,0,.5); }
#zonas-ok [data-ok="1"] { background: #4f8a3a; }
#zonas-ok [data-ok="0"] { background: #8a3a2e; }
#zonas-nombres { position: fixed; inset: 0; pointer-events: none; z-index: 2; }
#zonas-nombres span { position: absolute; left: 0; top: 0; font: 600 12px system-ui, sans-serif; background: rgba(20,16,12,.7); padding: 1px 4px; border-radius: 4px; white-space: nowrap; }
`;
  document.head.appendChild(st);
}
