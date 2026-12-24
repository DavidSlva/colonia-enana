/**
 * Fase 10, tramo 10d: `?demo=fuerza` → `demoFuerza(caso)` en la consola, para ver la barra de la red y la tarjeta de
 * una obra de fuerza sin jugar a mano (el dibujo de las máquinas en el mapa es de 10i). La partida chica de verdad corre
 * en `fuerza-demo.worker.ts`; aquí solo se pinta lo que devuelve, y sus botones mandan las órdenes de verdad a esa
 * partida. Casos: "taller", "sequia", "crecida", "mina". Se carga con `import()` desde `demos.ts`. No es parte del juego.
 */
import type { FuerzaDemoVista } from "./fuerza-demo.worker";

let worker: Worker | null = null;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function demoFuerza(caso = "taller"): Promise<string> {
  if (!worker) worker = new Worker(new URL("./fuerza-demo.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  return new Promise((ok) => {
    w.onmessage = (e: MessageEvent) => {
      pintar(e.data as FuerzaDemoVista);
      ok(caso);
    };
    w.postMessage({ caso });
  });
}

function pintar(v: FuerzaDemoVista): void {
  let el = document.getElementById("fuerza-demo");
  if (!el) {
    el = document.createElement("div");
    el.id = "fuerza-demo";
    el.style.cssText =
      "position:fixed;left:8px;right:8px;bottom:8px;max-width:420px;margin:0 auto;background:#221c17;color:#f0e6d6;border:1px solid #6b5a48;border-radius:10px;padding:12px;font:15px/1.35 system-ui,sans-serif;z-index:9999;box-shadow:0 4px 18px #0008";
    document.body.appendChild(el);
  }
  const t = v.tarjeta;
  const carta = v.carta;
  const btn = "min-height:44px;min-width:44px;padding:8px 12px;margin:6px 6px 0 0;border-radius:8px;border:1px solid #8a7660;background:#3a3029;color:#f0e6d6;font:inherit";
  const redes = v.redes.map((r) => `<div style="margin:4px 0"><b>⚙</b> ${esc(r.texto)}<div style="height:6px;background:#3a3029;border-radius:3px;margin-top:3px"><div style="height:6px;width:${r.pct}%;background:${r.pct >= 100 ? "#7fb069" : "#d9a441"};border-radius:3px"></div></div></div>`);
  el.innerHTML =
    (carta
      ? `<div style="border-left:4px solid #c8553d;padding-left:8px;margin-bottom:10px"><b>${esc(carta.title)}</b><div>${esc(carta.text)}</div>${carta.options.map((o, i) => `<button data-carta="${i}" style="${btn}">${esc(o)}</button>`).join("")}</div>`
      : "") +
    (t ? `<div style="font-size:17px;font-weight:600">${esc(t.titulo)}</div>${t.lineas.map((l) => `<div>${esc(l)}</div>`).join("")}` : "") +
    `<div style="margin-top:8px;opacity:.9">${redes.join("")}</div>` +
    (t ? t.botones.map((b) => `<button data-act="${b.act}" style="${btn}">${esc(b.label)}</button>`).join("") : "");
  const w = worker!;
  w.onmessage = (e: MessageEvent) => pintar(e.data as FuerzaDemoVista);
  el.querySelectorAll<HTMLButtonElement>("button[data-act]").forEach((b) => b.addEventListener("click", () => w.postMessage({ act: b.dataset.act })));
  el.querySelectorAll<HTMLButtonElement>("button[data-carta]").forEach((b) => b.addEventListener("click", () => carta && w.postMessage({ carta: carta.id, opcion: Number(b.dataset.carta) })));
}
