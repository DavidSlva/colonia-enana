/**
 * Fase 6b, agua viva (segunda parte) en la pantalla: lo que se ve en el mapa (puestos de pesca, nasas, pozos, acequias,
 * la gota de "Detrás hay agua", la vega avisada, el limo y la grieta de una filtración) y lo que dice la tarjeta de la
 * casilla, con sus botones. Sin estado: dibuja y arma HTML con lo que manda el worker (Snapshot.aguaObj, TileMsg.agua;
 * el núcleo en src/core/systems/agua-obras.ts).
 *
 * Los botones llevan data-act="agua" y data-do = nasa | pozo | picar | tapar | canal (la acequia se quita con el 🗑 Demoler de la tarjeta), con data-on
 * ("1" poner, "0" quitar). main.ts los conecta.
 */
import type { AguaTileInfo } from "../core/systems/agua-obras";
import { esc } from "./colony-ui";

/** Tipos de objeto (iguales a AguaObj de agua-obras.ts; const enum no cruza al cliente sin importar el núcleo). */
const PUESTO = 1, NASA = 2, POZO = 3, ACEQUIA = 4, GOTA = 5, VEGA = 6, LIMO = 7, GRIETA = 8;
/** Fase 6b-3 (AireObj de aire.ts y los nuevos de AguaObj): chimenea, cisterna, velo de humo, pluma, caída, sumidero. */
const CHIMENEA = 9, CISTERNA = 10, HUMO = 11, PLUMA = 12, CAIDA = 13, SUMIDERO = 14;
/** Rumbos de a 45° (0 = este, en el sentido del reloj en la pantalla). */
const RUMBO: readonly [number, number][] = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]];

/** Las líneas y botones del agua en la tarjeta de una casilla. */
export function aguaTileHtml(a: AguaTileInfo): string {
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
    if (n.state === "puesta") h += `<p class="hint">🪤 Nasa tendida: pesca sola, un pez por día mientras haya peces de sobra${n.fish ? ` · tiene ${n.fish} ${n.fish === 1 ? "pez" : "peces"}` : ""}.</p><div class="card-opts">${btn("nasa", "Levantar la nasa", false)}</div>`;
    else if (n.state === "obra") h += `<p class="hint">🪤 Van a tender una nasa aquí.</p><div class="card-opts">${btn("nasa", "No tenderla", false)}</div>`;
    else if (n.can) h += `<p class="hint">🪤 Una nasa pesca sola, sin nadie en la orilla, y deja la mitad de los peces; alguien va a vaciarla.</p><div class="card-opts">${btn("nasa", "🪤 Tender una nasa")}</div>`;
    else if (n.why) h += `<p class="hint">🪤 ${esc(n.why)}</p>`;
  }
  if (a.pozo) {
    const p = a.pozo;
    const lv = `${p.depth} ${p.depth === 1 ? "nivel" : "niveles"}`;
    if (p.state === "obra") h += `<p class="hint">🪣 Pozo en obra: ${p.done ?? 0} de ${lv} cavados.</p><div class="card-opts">${btn("pozo", "Dejar el pozo", false)}</div>`;
    else if (p.state === "agua") h += `<p class="card-text">🪣 Pozo de ${lv}: se bebe de él y riega los huertos pegados. Saca de ${esc(p.basin ?? "el agua de abajo")}.</p>`;
    else if (p.state === "seco") h += `<p class="card-text warn">🪣 Pozo seco: el agua de abajo se secó o ya no está.</p>`;
    else if (p.can) h += `<p class="hint">🪣 Aquí hay agua a ${lv}: pozo de ~${p.days} ${p.days === 1 ? "día" : "días"} de trabajo. Se bebe de él y riega los huertos pegados.</p><div class="card-opts">${btn("pozo", "🪣 Cavar un pozo")}</div>`;
    else h += `<p class="hint">🪣 Hay agua a ${lv}. ${esc(p.why)}</p>`;
  }
  if (a.acequia) h += `<p class="${a.acequia.state === "seca" ? "card-text warn" : "hint"}">〰 ${esc(a.acequia.text)}</p>`; // quitarla: el 🗑 Demoler de la tarjeta (place-ui.ts), uno solo
  if (a.canalDesde) h += `<p class="hint">〰 Desde esta orilla se puede trazar una acequia.</p><div class="card-opts">${btn("canal", "〰 Trazar acequia")}</div>`;
  if (a.vega) h += `<p class="hint">🌾 ${esc(a.vega)}</p>`;
  // Fase 6b-3: desagüe, cisterna, humo del cuarto y chimenea.
  if (a.desague) h += `<p class="hint">🕳 ${esc(a.desague.text)}</p>${a.desague.can ? `<div class="card-opts">${btn("desague", "🕳 Cavar un desagüe")}</div>` : ""}`;
  if (a.cisterna) h += `<p class="${a.cisterna.state === "agua" && (a.cisterna.pct ?? 0) === 0 ? "card-text warn" : "card-text"}">🏺 ${esc(a.cisterna.text)}</p>`;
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

/**
 * Dibuja los objetos del agua (de a cuatro: tipo, x, y, estado) en el rectángulo visible [tx0, tx1) × [ty0, ty1).
 * ts = lado de la casilla en px del canvas; (ox, oy) = esquina de la casilla 0,0.
 */
export function drawAguaObj(ctx: CanvasRenderingContext2D, o: Int16Array, ts: number, ox: number, oy: number, tx0: number, ty0: number, tx1: number, ty1: number, time: number): void {
  const lw = Math.max(1, ts / 14);
  for (let k = 0; k + 3 < o.length; k += 4) {
    const tipo = o[k], x = o[k + 1], y = o[k + 2], e = o[k + 3];
    if (x < tx0 || x >= tx1 || y < ty0 || y >= ty1) continue;
    const px = ox + x * ts, py = oy + y * ts, cx = px + ts / 2, cy = py + ts / 2;
    ctx.save();
    ctx.lineWidth = lw;
    switch (tipo) {
      case PUESTO: {
        // Estaca en la orilla con un sedal y un corcho rojo que flota.
        ctx.strokeStyle = "#5a3d22";
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.18, py + ts * 0.85);
        ctx.lineTo(px + ts * 0.3, py + ts * 0.2);
        ctx.stroke();
        ctx.strokeStyle = "rgba(240, 240, 230, 0.7)";
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.3, py + ts * 0.2);
        ctx.quadraticCurveTo(px + ts * 0.6, py + ts * 0.3, px + ts * 0.65, py + ts * 0.6);
        ctx.stroke();
        ctx.fillStyle = "#d94a3a";
        ctx.beginPath();
        ctx.arc(px + ts * 0.65, py + ts * 0.62 + Math.sin(time / 300) * ts * 0.03, Math.max(1.5, ts * 0.09), 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case NASA: {
        // Cesto de mimbre en forma de embudo, medio hundido; con peces, un brillo plateado dentro.
        ctx.globalAlpha = e === 0 ? 0.45 : 1;
        ctx.fillStyle = "#a9824a";
        ctx.strokeStyle = "#5e4422";
        ctx.beginPath();
        ctx.ellipse(cx, cy, ts * 0.32, ts * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        for (let j = -2; j <= 2; j++) {
          ctx.moveTo(cx + j * ts * 0.1, cy - ts * 0.17);
          ctx.lineTo(cx + j * ts * 0.06, cy + ts * 0.17);
        }
        ctx.stroke();
        ctx.fillStyle = "#3a2a14";
        ctx.beginPath();
        ctx.ellipse(cx - ts * 0.22, cy, ts * 0.07, ts * 0.11, 0, 0, Math.PI * 2);
        ctx.fill();
        if (e === 2) {
          ctx.fillStyle = "#dfe8ee";
          ctx.fillRect(cx, cy - ts * 0.04, ts * 0.14, ts * 0.06);
        }
        break;
      }
      case POZO: {
        // Brocal de piedra con el agua oscura adentro (en obra: el hueco y piedras sueltas; seco: barro).
        ctx.globalAlpha = e === 0 ? 0.6 : 1;
        ctx.fillStyle = "#8d8a84";
        ctx.beginPath();
        ctx.arc(cx, cy, ts * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#4e4b47";
        ctx.stroke();
        ctx.fillStyle = e === 1 ? "#1f4f78" : e === 2 ? "#6b5236" : "#1b1714";
        ctx.beginPath();
        ctx.arc(cx, cy, ts * 0.24, 0, Math.PI * 2);
        ctx.fill();
        if (e === 1) {
          ctx.fillStyle = "rgba(190, 225, 255, 0.6)";
          ctx.fillRect(cx - ts * 0.1, cy - ts * 0.05 + Math.sin(time / 500) * ts * 0.02, ts * 0.12, Math.max(1, ts * 0.04));
        }
        break;
      }
      case ACEQUIA: {
        // Canal de piedra: dos bordes grises y el agua en el medio, unido a la casilla anterior (o a la orilla).
        const st = e & 7, dir = e >> 3;
        const w = ts * 0.34;
        const seg = (x0: number, y0: number, x1: number, y1: number) => {
          // Tramos que se tocan de punta a punta (sin redondear): el borde de uno no pisa el agua del anterior.
          ctx.lineCap = dir ? "butt" : "round";
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          // VIS6-08: un borde oscuro de 1 px a cada lado, para que en gris el canal no se pierda en el pasto claro.
          ctx.strokeStyle = "#24211d";
          ctx.lineWidth = w + lw * 4;
          ctx.stroke();
          ctx.strokeStyle = "#7c7870";
          ctx.lineWidth = w + lw * 2;
          ctx.stroke();
          ctx.strokeStyle = st === 1 ? "#3d86c6" : st === 2 ? "#6b5236" : st === 3 ? "#5a4026" : "#2a2420";
          ctx.lineWidth = w;
          ctx.stroke();
        };
        ctx.globalAlpha = st === 0 ? 0.5 : 1;
        const fx = dir === 1 ? px : dir === 2 ? px + ts : cx;
        const fy = dir === 3 ? py : dir === 4 ? py + ts : cy;
        // Desde el centro de la casilla anterior (o de la orilla): el cauce se ve seguido, sin cortes entre casillas.
        if (dir) seg(2 * fx - cx, 2 * fy - cy, cx, cy);
        else seg(cx - ts * 0.01, cy, cx + ts * 0.01, cy);
        if (st === 1) {
          // Brillo que corre por el agua.
          ctx.fillStyle = "rgba(200, 232, 255, 0.7)";
          const f = ((time / 600) % 1) * 0.6 + 0.2;
          ctx.fillRect(fx + (cx - fx) * f - lw, fy + (cy - fy) * f - lw, lw * 2, lw * 2);
        }
        break;
      }
      case GOTA: {
        // La gota de "Detrás hay agua": azul, sobre la roca que no se marcó (estado 0); más chica y en la esquina
        // sobre la marca de picar ya confirmada con "Picar igual" (estado 1).
        const k = e === 1 ? 0.5 : 1;
        const gx = e === 1 ? px + ts * 0.72 : cx;
        const gy = e === 1 ? py + ts * 0.02 : py;
        ctx.fillStyle = "rgba(70, 150, 230, 0.9)";
        ctx.strokeStyle = "#f2f6ff";
        ctx.beginPath();
        ctx.moveTo(gx, gy + ts * 0.18 * k);
        ctx.quadraticCurveTo(gx + ts * 0.3 * k, gy + ts * 0.65 * k, gx, gy + ts * 0.82 * k);
        ctx.quadraticCurveTo(gx - ts * 0.3 * k, gy + ts * 0.65 * k, gx, gy + ts * 0.18 * k);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case VEGA: {
        // La vega avisada: rayas azules que laten (la crecida llega).
        const a = 0.45 + 0.2 * Math.sin(time / 400);
        ctx.strokeStyle = `rgba(80, 160, 230, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(px, py + ts * 0.35);
        ctx.lineTo(px + ts, py + ts * 0.25);
        ctx.moveTo(px, py + ts * 0.75);
        ctx.lineTo(px + ts, py + ts * 0.65);
        ctx.stroke();
        break;
      }
      case LIMO: {
        // Limo: manchas pardo oscuro, húmedas.
        ctx.fillStyle = "rgba(70, 50, 30, 0.35)";
        ctx.fillRect(px + ts * 0.1, py + ts * 0.55, ts * 0.45, ts * 0.2);
        ctx.fillRect(px + ts * 0.45, py + ts * 0.2, ts * 0.4, ts * 0.18);
        break;
      }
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
          ctx.quadraticCurveTo(cx + ts * 0.25 * Math.sin(k * 6.28), cy - ts * 0.35, cx - ts * 0.05, cy - ts * 0.7);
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
          ctx.fillRect(px + ts * 0.3, py + ts * (0.78 - f), ts * 0.2, Math.max(1, ts * 0.04));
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
          ctx.ellipse(cx + Math.cos(k) * ts * 0.18, cy + Math.sin(k) * ts * 0.12, ts * 0.32, ts * 0.18, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case PLUMA: {
        // Pluma de humo de la superficie: tres bocanadas que suben y se tuercen hacia donde sopla el viento.
        const [dx, dy] = RUMBO[(e >> 2) & 7];
        const n = e & 3;
        for (let j = 0; j < 3; j++) {
          const f = ((time / 1500 + j / 3) % 1);
          const r = ts * (0.12 + 0.16 * f) * (n >= 2 ? 1.3 : 1);
          ctx.fillStyle = `rgba(200, 198, 192, ${(0.55 * (1 - f)).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(cx + dx * f * ts * 1.1, cy - f * ts * 0.9 + dy * f * ts * 0.5, r, 0, Math.PI * 2);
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
          ctx.fillRect(cx - lw, py + ((time / 300) % 1) * ts * 0.45, lw * 2, lw * 2);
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
      case GRIETA: {
        // La grieta: una raya quebrada blanca y salpicaduras (al taparla, piedras).
        ctx.strokeStyle = "rgba(235, 245, 255, 0.9)";
        ctx.lineWidth = Math.max(1, ts / 10);
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.25, py + ts * 0.2);
        ctx.lineTo(px + ts * 0.45, py + ts * 0.45);
        ctx.lineTo(px + ts * 0.35, py + ts * 0.6);
        ctx.lineTo(px + ts * 0.7, py + ts * 0.85);
        ctx.stroke();
        if (e === 1) {
          ctx.fillStyle = "#8d8a84";
          ctx.fillRect(px + ts * 0.55, py + ts * 0.15, ts * 0.22, ts * 0.18);
          ctx.fillRect(px + ts * 0.15, py + ts * 0.65, ts * 0.2, ts * 0.16);
        }
        break;
      }
    }
    ctx.restore();
  }
}

/** Las casillas del trazo en L de una acequia (primero a lo ancho, después a lo alto), para la vista previa. */
export function canalCells(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const out: [number, number][] = [];
  const sx = x1 >= x0 ? 1 : -1, sy = y1 >= y0 ? 1 : -1;
  for (let x = x0; x !== x1 + sx; x += sx) out.push([x, y0]);
  for (let y = y0 + sy; y !== y1 + sy; y += sy) out.push([x1, y]);
  return out;
}
