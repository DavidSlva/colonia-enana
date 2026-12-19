/**
 * Fase 6b-3: lo del agua y del aire que se carga aparte, con import() dinámico desde agua-ui.ts (el bundle de la
 * pantalla tiene tope): la tarjeta del agua de una casilla, las pistas de 🌫 Chimenea y 🏺 Cisterna, y el dibujo de
 * lo nuevo (chimenea, cisterna, velo de humo, pluma de la superficie, caída de una acequia que baja de nivel y
 * sumidero de un desagüe). Tipos: AireObj de src/core/systems/aire.ts y AguaObj de agua-obras.ts.
 */
import type { AguaTileInfo } from "../core/systems/agua-obras";
import { esc } from "./colony-ui";

const CHIMENEA = 9,
  CISTERNA = 10,
  HUMO = 11,
  PLUMA = 12,
  CAIDA = 13,
  SUMIDERO = 14;
/** Las pistas de las herramientas 🌫 Chimenea y 🏺 Cisterna del menú Construir. */
export const AIRE_HINT: Record<"chimney" | "cistern", string> = {
  chimney: "🌫 Toca el suelo de un cuarto bajo tierra (o su hoguera): abren un tiro angosto hasta el cielo que saca el humo. Con viento, tira más.",
  cistern: "🏺 Toca suelo libre de la superficie: una cisterna de barro cocido junta la lluvia para beber donde no hay agua cerca.",
};

/** Las líneas y botones del agua en la tarjeta de una casilla. */
export function aguaTarjeta(a: AguaTileInfo): string {
  let h = "";
  const btn = (act: string, label: string, on = true) => `<button data-act="agua" data-do="${act}" data-on="${on ? 1 : 0}">${label}</button>`;
  if (a.aviso) {
    const warn = a.aviso.riesgo !== "orilla";
    h += `<p class="card-text${warn ? " warn" : ""}">💧 ${esc(a.aviso.text)}</p>`;
    if (warn && a.aviso.confirmada) h += `<p class="hint">Ya se confirmó picarla: al cavarla, el agua entrará.</p>`;
    else if (warn && a.aviso.confirmable) h += `<p class="hint">Picar desde ⛏ no la marca: espera tu confirmación.</p><div class="card-opts">${btn("picar", "⛏ Picar igual")}</div>`;
  }
  if (a.grieta) {
    h += `<p class="card-text warn">🌊 ${esc(a.grieta.text)}</p>`;
    if (a.grieta.tapar) h += `<div class="card-opts">${btn("tapar", "🧱 Tapar la grieta")}</div>`;
  }
  if (a.nasa) {
    const n = a.nasa;
    if (n.state === "puesta") h += `<p class="hint">🪤 Nasa tendida: pesca sola, un pez por día mientras haya peces de sobra${n.fish ? ` · tiene ${n.fish} ${n.fish === 1 ? "pez" : "peces"}` : ""}.</p>${n.tramo ? `<p class="hint">${esc(n.tramo)}</p>` : ""}<div class="card-opts">${btn("nasa", "Levantar la nasa", false)}</div>`;
    else if (n.state === "obra") h += `<p class="hint">🪤 Van a tender una nasa aquí.</p><div class="card-opts">${btn("nasa", "No tenderla", false)}</div>`;
    else if (n.can) h += `<p class="hint">🪤 Una nasa pesca sola, sin nadie en la orilla, y deja la mitad de los peces; alguien va a vaciarla.</p><div class="card-opts">${btn("nasa", "🪤 Tender una nasa")}</div>`;
    else if (n.why) h += `<p class="hint">🪤 ${esc(n.why)}</p>`;
  }
  if (a.pozo) {
    const p = a.pozo;
    const lv = `${p.depth} ${p.depth === 1 ? "nivel" : "niveles"}`;
    if (p.state === "obra") h += `<p class="hint">🪣 Pozo en obra: ${p.done ?? 0} de ${lv} cavados.</p><div class="card-opts">${btn("pozo", "Dejar el pozo", false)}</div>`;
    else if (p.state === "agua") h += `<p class="card-text">🪣 Pozo de ${lv}: se bebe de él y riega los huertos pegados. Saca de ${esc(p.basin ?? "el agua de abajo")}.</p>${p.pozal ? `<p class="hint">🪣 ${esc(p.pozal)}</p>` : ""}`;
    else if (p.state === "seco") h += `<p class="card-text warn">🪣 Pozo seco: el agua de abajo se secó o ya no está.</p>`;
    else if (p.can) h += `<p class="hint">🪣 Aquí hay agua a ${lv}: pozo de ~${p.days} ${p.days === 1 ? "día" : "días"} de trabajo. Se bebe de él y riega los huertos pegados.</p><div class="card-opts">${btn("pozo", "🪣 Cavar un pozo")}</div>`;
    else h += `<p class="hint">🪣 Hay agua a ${lv}. ${esc(p.why)}</p>`;
  }
  if (a.acequia) h += `<p class="${a.acequia.state === "seca" ? "card-text warn" : "hint"}">〰 ${esc(a.acequia.text)}</p>`; // quitarla: el 🗑 Demoler de la tarjeta (place-ui.ts), uno solo
  if (a.canalDesde) h += `<p class="hint">〰 Desde esta orilla se puede trazar una acequia.</p><div class="card-opts">${btn("canal", "〰 Trazar acequia")}</div>`;
  if (a.vega) h += `<p class="hint">🌾 ${esc(a.vega)}</p>`;
  h += aireTileHtml(a, btn); // fase 6b-3: desagüe, cisterna, humo y chimenea
  return h;
}

/** Las líneas y botones de la 6b-3 en la tarjeta de una casilla (desagüe, cisterna, humo del cuarto, chimenea). */
function aireTileHtml(
  a: AguaTileInfo,
  btn: (act: string, label: string, on?: boolean) => string,
): string {
  let h = "";
  if (a.desague)
    h += `<p class="hint">🕳 ${esc(a.desague.text)}</p>${a.desague.can ? `<div class="card-opts">${btn("desague", "🕳 Cavar un desagüe")}</div>` : ""}`;
  if (a.cisterna)
    h += `<p class="${a.cisterna.state === "agua" && (a.cisterna.pct ?? 0) === 0 ? "card-text warn" : "card-text"}">🏺 ${esc(a.cisterna.text)}</p>`;
  if (a.aire?.humo) {
    const hu = a.aire.humo;
    h += `<p class="card-text${hu.nivel >= 2 ? " warn" : ""}">🌫 ${esc(hu.text)}</p><p class="hint">${esc(hu.efecto)}</p>`;
  }
  if (a.aire?.chimenea) {
    const c = a.aire.chimenea;
    h += `<p class="card-text">🌫 ${esc(c.text)}</p>${c.porque ? `<p class="hint">${esc(c.porque)}</p>` : ""}`;
  }
  return h;
}

/** Rumbos de a 45° (0 = este, en el sentido del reloj en la pantalla). */
const RUMBO: readonly [number, number][] = [
  [1, 0],
  [0.7, 0.7],
  [0, 1],
  [-0.7, 0.7],
  [-1, 0],
  [-0.7, -0.7],
  [0, -1],
  [0.7, -0.7],
];

export function drawAireObj(
  ctx: CanvasRenderingContext2D,
  tipo: number,
  x: number,
  y: number,
  e: number,
  px: number,
  py: number,
  cx: number,
  cy: number,
  ts: number,
  lw: number,
  time: number,
): void {
  switch (tipo) {
    case CHIMENEA: {
      // Boca redonda de piedra en el techo (anillo gris con el hueco oscuro); tirando, un hilo de humo que sube.
      ctx.globalAlpha = e === 0 ? 0.5 : 1;
      ctx.fillStyle = "#9a958c";
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#57534d";
      ctx.stroke();
      ctx.fillStyle = "#14110f";
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.2, 0, Math.PI * 2);
      ctx.fill();
      if (e === 2) {
        ctx.strokeStyle = "rgba(215, 215, 210, 0.75)";
        ctx.lineWidth = Math.max(1, ts / 9);
        ctx.beginPath();
        const k = (time / 700) % 1;
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(
          cx + ts * 0.25 * Math.sin(k * 6.28),
          cy - ts * 0.35,
          cx - ts * 0.05,
          cy - ts * 0.7,
        );
        ctx.stroke();
      }
      break;
    }
    case CISTERNA: {
      // Pozo cuadrado de barro cocido (rojizo); adentro el agua sube y baja: vacía (fondo seco), a medias, llena.
      ctx.globalAlpha = e === 0 ? 0.5 : 1;
      ctx.fillStyle = "#b0683c";
      ctx.fillRect(px + ts * 0.12, py + ts * 0.12, ts * 0.76, ts * 0.76);
      ctx.strokeStyle = "#6e3c1e";
      ctx.strokeRect(px + ts * 0.12, py + ts * 0.12, ts * 0.76, ts * 0.76);
      ctx.fillStyle = "#3b2a1c";
      ctx.fillRect(px + ts * 0.24, py + ts * 0.24, ts * 0.52, ts * 0.52);
      if (e >= 2) {
        const f = e === 3 ? 0.52 : 0.26;
        ctx.fillStyle = "#2f6fa6";
        ctx.fillRect(px + ts * 0.24, py + ts * (0.76 - f), ts * 0.52, ts * f);
        ctx.fillStyle = "rgba(200, 232, 255, 0.6)";
        ctx.fillRect(
          px + ts * 0.3,
          py + ts * (0.78 - f),
          ts * 0.2,
          Math.max(1, ts * 0.04),
        );
      } else if (e === 1) {
        ctx.fillStyle = "#6b5236";
        ctx.fillRect(px + ts * 0.3, py + ts * 0.62, ts * 0.4, ts * 0.08);
      }
      break;
    }
    case HUMO: {
      // Velo gris ligero sobre el cuarto (tres grosores) con una voluta que se mueve: se lee sin tapar el suelo.
      const a = e >= 3 ? 0.42 : e === 2 ? 0.28 : 0.14;
      ctx.fillStyle = `rgba(150, 146, 140, ${a})`;
      ctx.fillRect(px, py, ts, ts);
      if (e >= 2 && ((x * 7 + y * 13) & 3) === 0) {
        const k = ((time / 2400 + (x * 0.37 + y * 0.21)) % 1) * Math.PI * 2;
        ctx.fillStyle = `rgba(205, 202, 196, ${(a * 0.9).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(
          cx + Math.cos(k) * ts * 0.18,
          cy + Math.sin(k) * ts * 0.12,
          ts * 0.32,
          ts * 0.18,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      break;
    }
    case PLUMA: {
      // Pluma de humo de la superficie: tres bocanadas que suben y se tuercen hacia donde sopla el viento.
      const [dx, dy] = RUMBO[(e >> 2) & 7];
      const n = e & 3;
      for (let j = 0; j < 3; j++) {
        const f = (time / 1500 + j / 3) % 1;
        const r = ts * (0.12 + 0.16 * f) * (n >= 2 ? 1.3 : 1);
        ctx.fillStyle = `rgba(200, 198, 192, ${(0.55 * (1 - f)).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(
          cx + dx * f * ts * 1.1,
          cy - f * ts * 0.9 + dy * f * ts * 0.5,
          r,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      break;
    }
    case CAIDA: {
      // La caída de una acequia que baja de nivel: un chorro azul que entra desde arriba de la casilla.
      ctx.strokeStyle = e === 1 ? "#5aa6e0" : "#6b5236";
      ctx.lineWidth = Math.max(2, ts / 6);
      ctx.beginPath();
      ctx.moveTo(cx, py + ts * 0.05);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      if (e === 1) {
        ctx.fillStyle = "rgba(200, 232, 255, 0.8)";
        ctx.fillRect(
          cx - lw,
          py + ((time / 300) % 1) * ts * 0.45,
          lw * 2,
          lw * 2,
        );
      }
      break;
    }
    case SUMIDERO: {
      // Desagüe: hoyo oscuro con una rejilla de piedra; tragando, un remolino azul.
      ctx.globalAlpha = e === 0 ? 0.55 : 1;
      ctx.fillStyle = "#16120f";
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#8d8a84";
      ctx.beginPath();
      ctx.moveTo(cx - ts * 0.3, cy);
      ctx.lineTo(cx + ts * 0.3, cy);
      ctx.moveTo(cx, cy - ts * 0.3);
      ctx.lineTo(cx, cy + ts * 0.3);
      ctx.stroke();
      if (e === 1) {
        ctx.strokeStyle = "rgba(90, 166, 224, 0.9)";
        ctx.beginPath();
        ctx.arc(cx, cy, ts * 0.18, time / 200, time / 200 + 4);
        ctx.stroke();
      }
      break;
    }
  }
}
