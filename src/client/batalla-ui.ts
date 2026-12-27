/**
 * La guerra, parte 2 ("Escuadras con el dedo", decisión en `docs/decisiones.md`): lo que se ve y se toca de nuestras
 * escuadras durante una batalla. Se carga con `import()` desde main.ts solo cuando llega `Snapshot.batalla` (fuera del
 * bundle principal).
 *
 * - Un estandarte por escuadra sobre sus cabezas (su color y el ícono de su papel). Arrastrarlo con un dedo dibuja el
 *   camino; al soltar, la escuadra va por ahí (orden `ruta`). El estandarte se toma antes que la cámara (en captura,
 *   en `window`); un segundo dedo cancela el arrastre y los dos pasan a la cámara (`controls.tomar`). Hasta `HOLGURA`
 *   px es un toque: abre las cuatro opciones (Aguantar, Empujar, Hostigar, Volver) y ⋯ la hoja.
 * - Mientras se arrastra, el tiempo va lento (3 ticks por segundo) y vuelve a la velocidad de antes al soltar.
 * - La barra de abajo cambia por las cartas de las escuadras (ánimo y cuántos quedan), ¡Ahora! (si alguna espera la
 *   señal) y ¡Atrás!. La hoja de una escuadra: papel, cuándo vuelven, esperar la señal, que siga el cabo y quién va
 *   con quién (pasar a uno a otra escuadra).
 * - La cámara nunca se mueve sola. Si no tocas nada, los cabos siguen su plan.
 * - Parte 3: las escuadras de ellos que los nuestros ven llevan un estandarte rojo oscuro que no se toca (fila cerrada o
 *   sueltos, cuántos se ven, si vuelven a sus tiendas o huyen) y el último grito de su jefe va arriba un rato. La que
 *   rodea sin que nadie la vea no sale.
 */
import type { BatallaVista, Snapshot, ToSim } from "../core/protocol";
import type { EscuadraVista } from "../core/batalla/escuadras";
import { BATALLA_TX } from "../content/batalla";
import { type Camera, screenToTile, tileToScreen } from "./camera";

/** Lo que pide de main.ts. */
export interface BatallaCtx {
  send(o: ToSim): void;
  vista3D(): {
    casillaEn(cx: number, cy: number): { x: number; y: number } | null;
    aPantalla(X: number, Y: number, Z: number): { x: number; y: number } | null;
    controls?: { tomar(id: number, x: number, y: number): void };
  } | null;
  cam: Camera;
  canvas: HTMLCanvasElement;
  canvas3D: HTMLCanvasElement;
  viewZ(): number;
  toast(t: string): void;
  /** El tiempo lento mientras se ordena (true) y de vuelta a la velocidad elegida (false). */
  lento(on: boolean): void;
  sonar(t: "tap" | "no"): void;
}

/** Colores de las escuadras (orden entre las nuestras). */
const COLORES = ["#d9a441", "#4f9fd9", "#c8553d", "#6fbf73", "#b07cd8"];
const HOLGURA = 8;
const MARGEN = 10;
const MODO_ICONO = ["✋", "⚔", "🎯", "↩"];
const VUELVE = [
  { pct: 100, t: "Nunca (hasta romperse)" },
  { pct: 50, t: "Con la mitad caída" },
  { pct: 25, t: "Con un cuarto caído" },
];

let C: BatallaCtx | null = null;
let ult: BatallaVista | null = null;
let capa: HTMLDivElement | null = null;
let svg: SVGSVGElement | null = null;
let barra: HTMLDivElement | null = null;
let menu: HTMLDivElement | null = null;
let hoja: HTMLDialogElement | null = null;
let hojaQ = -1;
let barraClave = "";
let raf = 0;
const banderas = new Map<number, HTMLDivElement>();
/** Parte 3: los estandartes de ellos (no se tocan) y el grito de su jefe. */
const suyas = new Map<number, HTMLDivElement>();
let gritoEl: HTMLDivElement | null = null;
/** El arrastre de un estandarte en curso. */
let arr: { id: number; q: number; sx: number; sy: number; libre: boolean; pts: [number, number, number][] } | null = null;
/** Escuadra del menú de cuatro opciones abierto (−1 ninguno). */
let menuQ = -1;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;

export function instalar(ctx: BatallaCtx): void {
  if (C) return;
  C = ctx;
  estilo();
  // En captura y en window: el estandarte se toma antes que el motor 3D, la cámara y los gestos del 2D.
  addEventListener("pointerdown", abajo, { capture: true });
  addEventListener("pointermove", mueve, { capture: true });
  addEventListener("pointerup", (e) => arriba(e, false), { capture: true });
  addEventListener("pointercancel", (e) => arriba(e, true), { capture: true });
}

/** Cada foto: muestra u oculta todo y pone al día la barra y la hoja. */
export function foto(s: Snapshot): void {
  if (!C) return;
  const b = s.batalla ?? null;
  if (b && !ult) montar();
  ult = b;
  if (!b) return desmontar();
  dibujarBarra();
  if (hoja?.open) dibujarHoja();
}

// ------------------------------------------------------------------ montar y desmontar

function montar(): void {
  capa = document.createElement("div");
  capa.id = "batalla-capa";
  svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.id = "batalla-rutas";
  capa.appendChild(svg);
  document.body.appendChild(capa);
  barra = document.createElement("div");
  barra.id = "batalla-barra";
  barra.addEventListener("click", alBarra);
  document.body.appendChild(barra);
  document.body.classList.add("en-batalla");
  barraClave = "";
  const loop = () => {
    raf = requestAnimationFrame(loop);
    posicionar();
  };
  raf = requestAnimationFrame(loop);
}

function desmontar(): void {
  if (!capa) return;
  cancelAnimationFrame(raf);
  if (arr) soltarArrastre();
  cerrarMenu();
  hoja?.close();
  capa.remove();
  barra?.remove();
  capa = barra = gritoEl = null;
  svg = null;
  banderas.clear();
  suyas.clear();
  document.body.classList.remove("en-batalla");
}

// ------------------------------------------------------------------ proyección

function aPantalla(x: number, y: number, z: number, alto: number): { x: number; y: number } | null {
  const c = C!, v = c.vista3D();
  if (v) return v.aPantalla(x + 0.5, -z + alto, y + 0.5);
  const r = c.canvas.getBoundingClientRect(), t = tileToScreen(c.cam, x + 0.5, y + 0.5);
  return { x: r.left + t.x, y: r.top + t.y - alto * c.cam.tile * 0.6 };
}

function casillaEn(px: number, py: number): { x: number; y: number } | null {
  const c = C!, v = c.vista3D();
  if (v) return v.casillaEn(px, py);
  const r = c.canvas.getBoundingClientRect(), t = screenToTile(c.cam, px - r.left, py - r.top);
  return { x: Math.floor(t.x), y: Math.floor(t.y) };
}

const escuadra = (q: number): EscuadraVista | undefined => ult?.escuadras.find((e) => e.i === q);

/** Pone los estandartes y las rutas donde caen hoy en la pantalla (la cámara la mueve el jugador). */
function posicionar(): void {
  if (!capa || !ult || !svg) return;
  const vivos = new Set<number>();
  let lineas = "";
  for (const q of ult.escuadras) {
    vivos.add(q.i);
    let el = banderas.get(q.i);
    if (!el) {
      el = document.createElement("div");
      el.className = "estandarte";
      capa.appendChild(el);
      banderas.set(q.i, el);
    }
    const col = COLORES[q.color % COLORES.length];
    const txt = `${BATALLA_TX.papelIcono[q.pa] ?? "🛡"}${q.esp ? "⏳" : q.mo === 3 ? "↩" : ""}`;
    if (el.dataset.t !== txt || el.dataset.c !== col) {
      el.dataset.t = txt;
      el.dataset.c = col;
      el.innerHTML = `<span class="asta"></span><span class="tela" style="background-color:${col}">${txt}</span>`;
    }
    eraClase(el, ult.er?.[0]);
    el.classList.toggle("rota", q.rota);
    el.classList.toggle("mando", q.ma);
    const p = aPantalla(q.x, q.y, q.z, 1.8);
    if (!p) {
      el.hidden = true;
      continue;
    }
    el.hidden = false;
    el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    // La ruta que le queda (y el camino que se está dibujando).
    const pts = arr && arr.q === q.i && arr.libre ? arr.pts : q.ruta;
    if (pts.length) {
      const a = aPantalla(q.x, q.y, q.z, 0.1);
      const ps = [a, ...pts.map(([x, y, z]) => aPantalla(x, y, z, 0.1))].filter((v): v is { x: number; y: number } => !!v);
      if (ps.length > 1) lineas += `<polyline points="${ps.map((v) => `${Math.round(v.x)},${Math.round(v.y)}`).join(" ")}" stroke="${col}" />`;
      if (!(arr && arr.q === q.i))
        for (const [x, y, z] of q.puestos) {
          const v = aPantalla(x, y, z, 0.1);
          if (v) lineas += `<circle cx="${Math.round(v.x)}" cy="${Math.round(v.y)}" r="4" fill="${col}" />`;
        }
    }
  }
  for (const [i, el] of banderas) if (!vivos.has(i)) (el.remove(), banderas.delete(i));
  if (svg.innerHTML !== lineas) svg.innerHTML = lineas;
  ellos();
  if (menu && menuQ >= 0) {
    const q = escuadra(menuQ), el = banderas.get(menuQ);
    if (!q || q.rota || !el || el.hidden) cerrarMenu();
    else {
      menu.style.transform = el.style.transform;
      // Cerca de arriba, las opciones van debajo del estandarte.
      menu.classList.toggle("abajo", el.getBoundingClientRect().top < 200);
    }
  }
}

/** Parte 3: los estandartes de ellos donde caen hoy y el grito de su jefe (solo se ven; el dedo pasa de largo). */
function ellos(): void {
  if (!capa || !ult) return;
  const vivas = new Set<number>();
  for (const q of ult.ellos ?? []) {
    vivas.add(q.i);
    let el = suyas.get(q.i);
    if (!el) {
      el = document.createElement("div");
      el.className = "estandarte suyo";
      capa.appendChild(el);
      suyas.set(q.i, el);
    }
    const txt = `${q.huye ? "💨" : q.mo === 3 ? "↩" : q.fo ? "⛨" : "⚔"}${q.n}`;
    if (el.dataset.t !== txt) {
      el.dataset.t = txt;
      el.innerHTML = `<span class="asta"></span><span class="tela">${txt}</span>`;
    }
    eraClase(el, ult.er?.[1]);
    const p = aPantalla(q.x, q.y, q.z, 1.8);
    el.hidden = !p;
    if (p) el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
  }
  for (const [i, el] of suyas) if (!vivas.has(i)) (el.remove(), suyas.delete(i));
  const g = ult.grito ?? "";
  if (g && !gritoEl) {
    gritoEl = document.createElement("div");
    gritoEl.id = "batalla-grito";
    capa.appendChild(gritoEl);
  }
  if (gritoEl) {
    if (gritoEl.textContent !== g) gritoEl.textContent = g;
    gritoEl.hidden = !g;
  }
}

/**
 * La guerra, parte 8 (vista): el estandarte con el estilo de la era de su lado (`BatallaVista.er`; sin era, el de
 * siempre). Piedra Viva: la piel atada al palo; Asentamiento: la tela colgada del travesaño con flecos; Bronce: el disco
 * de bronce en lo alto; Hierro: la tela cuadrada con remate dorado; Gremios: el gallardete de dos puntas; Pólvora: la
 * bandera grande con el aspa; Vapor: la bandera con fleco dorado y moharra; Rayo: la bandera con su franja y el asta de
 * metal; Estrellas Profundas: la tela que brilla.
 */
function eraClase(el: HTMLElement, era: number | undefined): void {
  const k = era === undefined || era < 0 ? "" : `era-${Math.min(8, era)}`;
  if (el.dataset.era === k) return;
  if (el.dataset.era) el.classList.remove(el.dataset.era);
  if (k) el.classList.add(k);
  el.dataset.era = k;
}

// ------------------------------------------------------------------ el dedo en el estandarte

/** La escuadra cuyo estandarte (la tela y el asta, con margen para el dedo) está bajo el dedo (−1 si ninguna). */
function bajoDedo(x: number, y: number): number {
  let mejor = -1, md = Infinity;
  for (const [i, el] of banderas) {
    if (el.hidden) continue;
    const tela = el.querySelector(".tela");
    if (!tela) continue;
    const r = tela.getBoundingClientRect(), b = el.getBoundingClientRect();
    // De la tela al pie del asta, con `MARGEN` px alrededor (al menos 44 px para el dedo).
    const x0 = Math.min(r.left, b.left) - MARGEN, x1 = Math.max(r.right, b.left) + MARGEN;
    const y0 = r.top - MARGEN, y1 = b.top + MARGEN / 2;
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d < md) (md = d), (mejor = i);
  }
  return mejor;
}

function sobreMapa(e: PointerEvent): boolean {
  const t = e.target as Element | null;
  return !!t && (t === C!.canvas || t === C!.canvas3D || (!!capa && capa.contains(t)));
}

function abajo(e: PointerEvent): void {
  if (!C || !ult) return;
  if (arr) {
    if (e.pointerId === arr.id) return;
    // Un segundo dedo: el arrastre se cancela y los dos pasan a la cámara (el primero, desde donde está).
    const a = arr;
    soltarArrastre();
    C.vista3D()?.controls?.tomar(a.id, a.sx, a.sy);
    return;
  }
  if (!sobreMapa(e) || document.querySelector("dialog[open]:not(.columna)")) return;
  const q = bajoDedo(e.clientX, e.clientY);
  if (q < 0) return;
  const esc = escuadra(q);
  if (!esc) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  if (esc.rota) {
    C.toast(BATALLA_TX.rotos);
    C.sonar("no");
    return;
  }
  arr = { id: e.pointerId, q, sx: e.clientX, sy: e.clientY, libre: false, pts: [] };
}

function mueve(e: PointerEvent): void {
  const a = arr;
  if (!a || e.pointerId !== a.id || !C) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  if (!a.libre) {
    if (Math.hypot(e.clientX - a.sx, e.clientY - a.sy) <= HOLGURA) return;
    a.libre = true;
    cerrarMenu();
    C.lento(true);
  }
  a.sx = e.clientX;
  a.sy = e.clientY;
  const t = casillaEn(e.clientX, e.clientY);
  if (!t) return;
  const z = C.vista3D() ? C.viewZ() : (escuadra(a.q)?.z ?? C.viewZ());
  const u = a.pts[a.pts.length - 1];
  if (!u || u[0] !== t.x || u[1] !== t.y) a.pts.push([t.x, t.y, z]);
}

function arriba(e: PointerEvent, cancelado: boolean): void {
  const a = arr;
  if (!a || e.pointerId !== a.id || !C || !ult) return;
  e.stopImmediatePropagation();
  const fueToque = !a.libre;
  const pts = a.pts;
  soltarArrastre();
  if (cancelado) return;
  if (fueToque) return abrirMenu(a.q);
  if (!pts.length) return;
  mandar({ act: "ruta", b: ult.id, q: a.q, pts: simplificar(pts).flat() });
}

function soltarArrastre(): void {
  if (arr?.libre) C?.lento(false);
  arr = null;
}

/** El camino del dedo en hasta `rutaMax` puntos (las esquinas primero; el último siempre). */
function simplificar(pts: [number, number, number][]): [number, number, number][] {
  if (pts.length <= 2) return pts;
  const out: [number, number, number][] = [];
  let dir = "";
  for (let k = 1; k < pts.length; k++) {
    const d = `${Math.sign(pts[k][0] - pts[k - 1][0])},${Math.sign(pts[k][1] - pts[k - 1][1])}`;
    if (d !== dir && k > 1) out.push(pts[k - 1]);
    dir = d;
  }
  out.push(pts[pts.length - 1]);
  const MAX = 12;
  if (out.length <= MAX) return out;
  const r: [number, number, number][] = [];
  for (let k = 0; k < MAX; k++) r.push(out[Math.round((k * (out.length - 1)) / (MAX - 1))]);
  return r;
}

function mandar(o: Extract<ToSim, { type: "batalla" }>["o"]): void {
  C!.send({ type: "batalla", o });
  C!.sonar("tap");
}

// ------------------------------------------------------------------ las cuatro opciones del estandarte

function abrirMenu(q: number): void {
  const esc = escuadra(q);
  if (!esc || !C) return;
  cerrarMenu();
  menuQ = q;
  menu = document.createElement("div");
  menu.id = "batalla-menu";
  const hon = esc.pa === 2;
  menu.innerHTML =
    BATALLA_TX.modo.map((t, k) => `<button data-m="${k}" class="${esc.mo === k ? "activo" : ""}${k === 2 && !hon ? " apagado" : ""}" aria-label="${t}"><span>${MODO_ICONO[k]}</span>${t}</button>`).join("") +
    `<button data-m="hoja" aria-label="Más"><span>⋯</span>Más</button>`;
  menu.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-m]");
    if (!b || !ult) return;
    e.stopPropagation();
    const m = b.dataset.m!;
    cerrarMenu();
    if (m === "hoja") return abrirHoja(q);
    const k = Number(m);
    if (k === 2 && !hon) {
      C!.toast(BATALLA_TX.soloHonda);
      C!.sonar("no");
      return;
    }
    mandar({ act: "modo", b: ult.id, q, m: k });
  });
  document.body.appendChild(menu); // encima del cartel del choque
  // Tocar fuera lo cierra (sin tragarse el toque).
  setTimeout(() => addEventListener("pointerdown", fueraMenu, { capture: true }), 0);
  posicionar();
}

function fueraMenu(e: PointerEvent): void {
  if (menu && menu.contains(e.target as Node)) return;
  cerrarMenu();
}

function cerrarMenu(): void {
  removeEventListener("pointerdown", fueraMenu, { capture: true });
  menu?.remove();
  menu = null;
  menuQ = -1;
}

// ------------------------------------------------------------------ la barra de las escuadras

function dibujarBarra(): void {
  if (!barra || !ult) return;
  const k = JSON.stringify(ult.escuadras.map((q) => [q.i, q.n, q.n0, Math.round((q.animo * 10) / Math.max(1, q.animo0)), q.mo, q.esp, q.rota, q.pa, q.cabo])) + ult.esperan;
  if (k === barraClave) return;
  barraClave = k;
  const cartas = ult.escuadras
    .map((q) => {
      const col = COLORES[q.color % COLORES.length];
      const pct = Math.max(0, Math.min(100, Math.round((q.animo * 100) / Math.max(1, q.animo0))));
      return `<button class="carta${q.rota ? " rota" : ""}" data-q="${q.i}" style="border-color:${col}" aria-label="${esc(BATALLA_TX.escuadra(q.cabo))}">
        <span class="ico">${BATALLA_TX.papelIcono[q.pa] ?? "🛡"}${q.esp ? "⏳" : q.mo !== 0 ? MODO_ICONO[q.mo] : ""}</span>
        <span class="nom">${esc(q.cabo)}</span><span class="n">${q.n}/${q.n0}</span>
        <span class="animo"><i style="width:${pct}%;background:${col}"></i></span></button>`;
    })
    .join("");
  barra.innerHTML = `<div class="cartas">${cartas}</div>${ult.esperan ? `<button class="orden ahora" data-o="senal">¡Ahora!</button>` : ""}<button class="orden atras" data-o="atras">¡Atrás!</button>`;
}

function alBarra(e: MouseEvent): void {
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-q],[data-o]");
  if (!t || !ult) return;
  if (t.dataset.o === "senal") return mandar({ act: "senal", b: ult.id });
  if (t.dataset.o === "atras") return mandar({ act: "atras", b: ult.id });
  abrirHoja(Number(t.dataset.q));
}

// ------------------------------------------------------------------ la hoja de una escuadra

function abrirHoja(q: number): void {
  if (!hoja) {
    hoja = document.createElement("dialog");
    hoja.id = "dlg-escuadra";
    hoja.className = "panel";
    hoja.addEventListener("click", alHoja);
    hoja.addEventListener("close", () => (hojaQ = -1));
    document.body.appendChild(hoja);
  }
  hojaQ = q;
  dibujarHoja();
  if (!hoja.open) hoja.showModal();
  C?.sonar("tap");
}

function dibujarHoja(): void {
  if (!hoja || !ult) return;
  const q = escuadra(hojaQ);
  if (!q) {
    hoja.close();
    return;
  }
  const col = COLORES[q.color % COLORES.length];
  const otras = ult.escuadras.filter((o) => o.i !== q.i && !o.rota);
  const papeles = BATALLA_TX.papel.map((t, k) => `<button data-p="${k}" class="${q.pa === k ? "activo" : ""}">${BATALLA_TX.papelIcono[k]} ${t}</button>`).join("");
  const vuelve = VUELVE.map((v) => `<button data-v="${v.pct}" class="${q.vu === v.pct ? "activo" : ""}">${v.t}</button>`).join("");
  const gente = q.gente
    .map((g) => `<li><span>${esc(g.nombre)}${g.ti === 1 ? " 🔱" : g.ti === 2 ? " 🪨" : ""}</span>${otras.map((o) => `<button class="pasa" data-u="${g.u}" data-a="${o.i}" style="border-color:${COLORES[o.color % COLORES.length]}" aria-label="Pasar a la escuadra de ${esc(o.cabo)}">→ ${esc(o.cabo)}</button>`).join("")}</li>`)
    .join("");
  hoja.innerHTML = `<div class="panel-head" style="border-bottom:3px solid ${col}"><h2>${esc(BATALLA_TX.escuadra(q.cabo))}</h2><button class="close" data-h="cerrar" aria-label="Cerrar">✕</button></div>
    <div class="panel-body"><p class="prop">${esc(q.prop)}. ${q.ma ? "La mandas tú." : "Sigue el plan de su cabo."}</p>
    <h3>Papel</h3><div class="fila">${papeles}</div>
    <h3>¿Cuándo vuelven?</h3><div class="fila">${vuelve}</div>
    <h3>La señal</h3><div class="fila"><button data-h="espera" class="${q.esp ? "activo" : ""}">⏳ Esperan la señal</button>${q.ma ? `<button data-h="suelta">Que siga el cabo</button>` : ""}</div>
    <h3>Quién va (${q.n})</h3><ul class="gente">${gente}</ul></div>`;
}

function alHoja(e: MouseEvent): void {
  const t = e.target as HTMLElement;
  if (t === hoja) return hoja!.close(); // toque en el fondo
  const b = t.closest<HTMLElement>("button");
  if (!b || !ult || hojaQ < 0) return;
  const q = hojaQ, id = ult.id;
  if (b.dataset.h === "cerrar") return hoja!.close();
  if (b.dataset.p) return mandar({ act: "papel", b: id, q, p: Number(b.dataset.p) });
  if (b.dataset.v) return mandar({ act: "vuelve", b: id, q, pct: Number(b.dataset.v) });
  if (b.dataset.h === "espera") return mandar({ act: "espera", b: id, q, on: !escuadra(q)?.esp });
  if (b.dataset.h === "suelta") return mandar({ act: "suelta", b: id, q });
  if (b.dataset.u) return mandar({ act: "pasa", b: id, u: Number(b.dataset.u), q: Number(b.dataset.a) });
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// ------------------------------------------------------------------ estilo (aquí: fuera del CSS del bundle)

function estilo(): void {
  if ($("batalla-estilo")) return;
  const st = document.createElement("style");
  st.id = "batalla-estilo";
  st.textContent = `
#batalla-capa { position: fixed; inset: 0; pointer-events: none; z-index: 2; }
#batalla-rutas { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
#batalla-rutas polyline { fill: none; stroke-width: 4; stroke-dasharray: 8 6; stroke-linecap: round; opacity: .9; }
.estandarte { position: absolute; left: 0; top: 0; width: 0; height: 0; }
.estandarte .asta { position: absolute; left: -1px; top: -40px; width: 3px; height: 40px; background: #3b2a1a; }
.estandarte .tela { position: absolute; left: 2px; top: -40px; min-width: 30px; height: 26px; padding: 0 4px; border-radius: 2px 8px 8px 2px; font-size: 17px; line-height: 26px; text-align: center; box-shadow: 0 1px 4px #0009; border: 2px solid #fff6; }
.estandarte.mando .tela { border-color: #fff; }
.estandarte.rota { opacity: .45; }
.estandarte.suyo .asta { background: #1a1010; }
.estandarte.suyo .tela { background-color: #6b1e1e; color: #f3e6d0; font-size: 14px; border-color: #0006; }
.estandarte .asta::before { content: none; position: absolute; }
.estandarte.era-0 .tela { border-radius: 45% 60% 50% 40% / 55% 40% 60% 45%; border-style: dashed; filter: saturate(.7) sepia(.25); }
.estandarte.era-0 .asta { background: #5a4026; width: 4px; }
.estandarte.era-1 .tela { top: -36px; border-radius: 0 0 3px 3px; border-width: 3px 2px 4px; border-style: solid solid dotted; border-color: #3b2a1a #fff6 #f3e6d0aa; }
.estandarte.era-1 .asta::before { content: ""; left: -1px; top: -1px; width: 38px; height: 3px; background: #3b2a1a; }
.estandarte.era-2 .tela { top: -32px; border-radius: 10px; }
.estandarte.era-2 .asta { top: -48px; height: 48px; }
.estandarte.era-2 .asta::before { content: ""; left: -6px; top: -12px; width: 15px; height: 15px; border-radius: 50%; background: radial-gradient(circle at 40% 35%, #f6d98a, #a8742c 70%); border: 1px solid #5a3a10; }
.estandarte.era-3 .tela { left: -15px; top: -36px; border-radius: 0; border-width: 3px 2px 2px; border-top-color: #c8a040; }
.estandarte.era-3 .asta { top: -46px; height: 46px; }
.estandarte.era-3 .asta::before { content: ""; left: -4px; top: -9px; width: 11px; height: 9px; border-radius: 50% 50% 2px 2px; background: #d8b048; }
.estandarte.era-4 .tela { border-radius: 0; padding-right: 14px; clip-path: polygon(0 0, 100% 0, 80% 50%, 100% 100%, 0 100%); }
.estandarte.era-5 .tela { min-width: 40px; height: 30px; top: -42px; line-height: 30px; border-radius: 0; background-image: linear-gradient(45deg, transparent 43%, #fff7 43% 57%, transparent 57%), linear-gradient(-45deg, transparent 43%, #fff7 43% 57%, transparent 57%); }
.estandarte.era-5 .asta { top: -46px; height: 46px; }
.estandarte.era-6 .tela { border-radius: 0; border-bottom: 4px double #d8b040; }
.estandarte.era-6 .asta { top: -46px; height: 46px; }
.estandarte.era-6 .asta::before { content: ""; left: -3px; top: -8px; border: 4px solid transparent; border-bottom: 8px solid #c8c8c0; border-top: 0; }
.estandarte.era-7 .tela { border-radius: 1px; background-image: linear-gradient(transparent 68%, #0005 68% 84%, transparent 84%); }
.estandarte.era-7 .asta { background: #8a9096; width: 2px; }
.estandarte.era-8 .tela { border-radius: 4px; border-color: #bfeaff; box-shadow: 0 0 9px #8fd8ff, inset 0 0 6px #fff5; }
.estandarte.era-8 .asta { background: linear-gradient(#cfe8f4, #6a7a88); }
#batalla-grito { position: absolute; left: 50%; top: calc(var(--sat, 0px) + 56px); transform: translateX(-50%); max-width: min(92vw, 520px); padding: 6px 10px; border-radius: 8px; background: #2a1414e6; color: #f3e6d0; font-size: 14px; text-align: center; }
#batalla-menu { position: fixed; left: 0; top: 0; width: 0; height: 0; z-index: 5; }
#batalla-menu button { position: absolute; width: 56px; height: 52px; margin: -26px 0 0 -28px; border-radius: 12px; background: #1d1813ee; color: #f3e6d0; border: 2px solid #8a6a3a; font-size: 11px; display: flex; flex-direction: column; align-items: center; justify-content: center; }
#batalla-menu button span { font-size: 20px; line-height: 1; }
#batalla-menu button.activo { border-color: #ffd27a; background: #4a3720ee; }
#batalla-menu button.apagado { opacity: .5; }
#batalla-menu button:nth-child(1) { transform: translate(-62px, -96px); }
#batalla-menu button:nth-child(2) { transform: translate(0, -118px); }
#batalla-menu button:nth-child(3) { transform: translate(62px, -96px); }
#batalla-menu button:nth-child(4) { transform: translate(-62px, -38px); }
#batalla-menu button:nth-child(5) { transform: translate(62px, -38px); }
#batalla-menu.abajo button:nth-child(1) { transform: translate(-62px, 50px); }
#batalla-menu.abajo button:nth-child(2) { transform: translate(0, 72px); }
#batalla-menu.abajo button:nth-child(3) { transform: translate(62px, 50px); }
#batalla-menu.abajo button:nth-child(4) { transform: translate(-62px, -8px); }
#batalla-menu.abajo button:nth-child(5) { transform: translate(62px, -8px); }
body.en-batalla #tools { display: none; }
#batalla-barra { position: fixed; left: 0; right: 0; bottom: 0; z-index: 3; display: flex; gap: 6px; padding: 6px calc(var(--sar, 0px) + 6px) calc(var(--sab, 0px) + 6px) calc(var(--sal, 0px) + 6px); background: var(--panel, #1d1813); align-items: stretch; }
#batalla-barra .cartas { flex: 1; display: flex; gap: 4px; overflow-x: auto; }
#batalla-barra .carta { flex: 0 0 auto; min-width: 64px; min-height: 56px; display: grid; grid-template-columns: auto auto; gap: 0 4px; align-items: center; padding: 3px 5px; border: 2px solid; border-radius: 8px; font-size: 12px; text-align: left; }
#batalla-barra .carta.rota { opacity: .5; }
#batalla-barra .carta .ico { font-size: 16px; }
#batalla-barra .carta .nom { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 56px; }
#batalla-barra .carta .animo { grid-column: 1 / 3; height: 4px; background: #0006; border-radius: 2px; overflow: hidden; }
#batalla-barra .carta .animo i { display: block; height: 100%; }
#batalla-barra .orden { flex: 0 0 auto; min-width: 56px; min-height: 56px; font-weight: 700; border-radius: 8px; }
#batalla-barra .ahora { background: #2f6a2f; color: #fff; }
#batalla-barra .atras { background: #6a2f2f; color: #fff; }
#dlg-escuadra h3 { font-size: 13px; margin: 10px 0 4px; opacity: .85; }
#dlg-escuadra .prop { margin: 0 0 4px; font-size: 14px; }
#dlg-escuadra .fila { display: flex; flex-wrap: wrap; gap: 6px; }
#dlg-escuadra .fila button { min-height: 44px; padding: 0 10px; }
#dlg-escuadra button.activo { outline: 2px solid #ffd27a; }
#dlg-escuadra .gente { list-style: none; padding: 0; margin: 0; }
#dlg-escuadra .gente li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 3px 0; border-bottom: 1px solid #fff2; font-size: 14px; }
#dlg-escuadra .gente li span { flex: 1 0 100px; }
#dlg-escuadra .pasa { min-height: 44px; padding: 0 8px; border: 2px solid; font-size: 12px; }
`;
  document.head.appendChild(st);
}
