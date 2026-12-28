/**
 * Ciudades vecinas, parte 2 ("Entrar a mirar"), la pantalla: se carga con import() desde main.ts la primera vez que la
 * foto trae `visita` (la caravana llegó a un clan). Pocos botones (celular):
 *  - al llegar, un cartel: "Los nuestros llegaron a los X" con «Entrar a mirar» y «Seguir» (se aparta hasta otra visita);
 *  - mirando, una barra arriba (clan, era y días que quedan) con un solo «Volver»; el último día, «Que se queden un día
 *    más»; si en casa algo pausó el juego, «Volver a casa» se marca. Las herramientas de la colonia se ocultan
 *    (`body.mirando`): en otra ciudad no se dan órdenes;
 *  - tocar una casa o a alguien da una línea (`VisitaView.toque` de la foto) en una cajita que se va sola.
 * La cámara no se mueve sola: solo cambia de mapa al entrar o al volver (src/tres/motor.ts, `cambiarMapa`).
 * Parte 3: la barra de niveles (#zbar) queda a la vista mirando: baja a la sala honda de la ciudad (el worker atiende
 * `view` para la escena, no para la colonia). Ningún botón nuevo.
 * El recuerdo («Ver el recuerdo» en la ficha del clan): la misma barra con "Así la vimos el año…" y «Volver», sin
 * quedarse; la vista va apagada (`body.recuerdo`: un tinte sobre el canvas).
 */
import type { Snapshot, ToSim, VisitaView } from "../core/protocol";
import { VISITA } from "../content/visita";

type Send = (m: ToSim) => void;

let raiz: HTMLDivElement | null = null;
let cartel: HTMLDivElement;
let barra: HTMLDivElement;
let texto: HTMLSpanElement;
let bVolver: HTMLButtonElement;
let bQuedar: HTMLButtonElement;
let caja: HTMLDivElement;
let cajaT = 0;
/** El cartel apartado con «Seguir» (clan) hasta que la caravana se vaya. */
let apartado = -1;
let ultima: VisitaView | undefined;
let enviar: Send = () => {};
let gente = 60;

function crear(): void {
  const st = document.createElement("style");
  st.textContent = `
#visita{position:fixed;left:0;right:0;top:0;z-index:30;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:6px;padding-top:calc(env(safe-area-inset-top) + 76px)}
#visita [hidden]{display:none!important}
#visita .v-caja,#visita .v-cartel,#visita .v-barra{pointer-events:auto;background:rgba(28,22,17,.92);color:#f3e6cf;border:1px solid #6b5640;border-radius:10px;box-shadow:0 2px 10px rgba(0,0,0,.4);font-size:15px}
#visita .v-cartel{padding:10px 12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;max-width:94vw}
#visita .v-barra{padding:6px 8px 6px 12px;display:flex;gap:8px;align-items:center;max-width:96vw}
#visita button{min-height:40px;padding:0 14px;border-radius:8px;border:1px solid #8a6f50;background:#4a3a2a;color:#fff;font-size:15px}
#visita button.v-si{background:#7a5a2a}
#visita button.v-aviso{background:#a8322b;border-color:#e07a6a}
#visita .v-caja{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 16px);transform:translateX(-50%);padding:10px 14px;max-width:92vw}
body.recuerdo #game,body.recuerdo #game3d{filter:grayscale(.65) sepia(.3) brightness(.82)}
body.mirando #tools,body.mirando #build-menu,body.mirando #sidebar,body.mirando #pending,body.mirando #goals,body.mirando #hint,body.mirando #tip,body.mirando #seguir-pelea,body.mirando #heridos{display:none!important}`;
  document.head.appendChild(st);
  raiz = document.createElement("div");
  raiz.id = "visita";
  cartel = document.createElement("div");
  cartel.className = "v-cartel";
  cartel.hidden = true;
  barra = document.createElement("div");
  barra.className = "v-barra";
  barra.hidden = true;
  texto = document.createElement("span");
  bQuedar = document.createElement("button");
  bQuedar.type = "button";
  bQuedar.textContent = VISITA.quedar;
  bQuedar.addEventListener("click", () => enviar({ type: "visita", act: "quedar" }));
  bVolver = document.createElement("button");
  bVolver.type = "button";
  bVolver.className = "v-si";
  bVolver.addEventListener("click", () => enviar({ type: "visita", act: "salir" }));
  barra.append(texto, bQuedar, bVolver);
  caja = document.createElement("div");
  caja.className = "v-caja";
  caja.hidden = true;
  caja.setAttribute("role", "status");
  raiz.append(cartel, barra, caja);
  document.body.appendChild(raiz);
  // «Entrar a mirar» de la ficha del clan (world-ui.ts): el botón solo sale con la caravana allá, cuando esto ya cargó.
  document.getElementById("w-card")?.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("[data-mirar]");
    if (!b) return;
    entrar(Number(b.dataset.mirar));
    document.getElementById("w-close")?.click(); // cierra el mundo como siempre
  });
}

function ponerCartel(v: VisitaView): void {
  cartel.replaceChildren();
  const t = document.createElement("span");
  t.textContent = v.guerra ? v.guerra.titulo : VISITA.llegaron(v.nombre);
  const si = document.createElement("button");
  si.type = "button";
  si.className = "v-si";
  si.textContent = v.guerra ? v.guerra.si : VISITA.entrar;
  si.addEventListener("click", () => {
    cartel.hidden = true;
    enviar({ type: "visita", act: "entrar", clan: v.clan, max: gente });
  });
  const no = document.createElement("button");
  no.type = "button";
  no.textContent = v.guerra ? v.guerra.no : VISITA.seguir;
  no.addEventListener("click", () => {
    apartado = v.clan;
    cartel.hidden = true;
  });
  cartel.append(t, si, no);
}

/** Entrar a mirar con la gente a la vista de esta calidad. */
function entrar(clan: number): void {
  cartel.hidden = true;
  enviar({ type: "visita", act: "entrar", clan, max: gente });
}

/** Un toque en el mapa mientras se mira: solo pregunta (otra ciudad). */
export function tocar(x: number, y: number): void {
  enviar({ type: "visita", act: "tocar", x, y });
}

/**
 * Cada foto (solo si trae `visita` o se estaba mirando). `baja`: calidad baja o mínima del 3D (menos gente a la vista).
 */
export function visitaFoto(m: Snapshot, send: Send, baja: boolean): void {
  enviar = send;
  gente = baja ? 40 : 60;
  if (!raiz) crear();
  const v = m.visita;
  const mirando = !!v?.mirando;
  document.body.classList.toggle("mirando", mirando);
  // El recuerdo: la ciudad como la vimos, apagada (un tinte sobre la vista; la escena ya viene quieta).
  document.body.classList.toggle("recuerdo", mirando && !!v?.recuerdo);
  if (!v) apartado = -1;
  if (v?.toque) toque(v.toque);
  // El cartel de la llegada (una vez por visita; «Seguir» lo aparta).
  if (v && !mirando && v.clan !== apartado) {
    if (cartel.hidden || ultima?.clan !== v.clan || ultima.mirando || !!ultima.guerra !== !!v.guerra) ponerCartel(v);
    cartel.hidden = false;
  } else cartel.hidden = true;
  barra.hidden = !mirando;
  if (mirando) {
    texto.textContent = v!.recuerdo ? v!.recuerdo : v!.guerra ? v!.guerra.barra : v!.quedan > 0 ? VISITA.barra(v!.nombre, v!.era, v!.quedan) : VISITA.barraDemo(v!.nombre, v!.era);
    bQuedar.hidden = !(v!.puedeQuedar && v!.quedan <= 1);
    if (m.autoPause) {
      bVolver.classList.add("v-aviso");
      toque(VISITA.enCasa);
    }
    bVolver.textContent = bVolver.classList.contains("v-aviso") ? VISITA.volverCasa : VISITA.volver;
  } else {
    bVolver.classList.remove("v-aviso");
    if (!v) caja.hidden = true;
  }
  ultima = v;
}

/** La línea de un toque en la ciudad mirada (se va sola a los 4 s). */
function toque(t: string): void {
  if (!raiz) crear();
  caja.textContent = t;
  caja.hidden = false;
  clearTimeout(cajaT);
  cajaT = window.setTimeout(() => (caja.hidden = true), 4000);
}
