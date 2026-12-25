/**
 * Vista 3D, modelos: las zonas del jugador (Z2; docs/diseno.md, "Enfermería y zonas", "Cómo se ven en 3D", ficha
 * E-V10). Lee `Snapshot.zonas` (o la vista de ejemplo de `?demo=zonas`) y el estado de la capa de
 * `client/zonas-vista.ts` (sin three, compartido con la pantalla).
 *  - Capa cerrada: solo el poste de cada zona (estaca baja con la tablilla del color de la zona y su ícono tallado) en
 *    la boca del cuarto o en la esquina del rectángulo; "No pasar" lleva siempre su borde de piedras rojo apagado.
 *  - Capa abierta (tira 🗺 Zonas): el suelo teñido y un borde fino del color, lleno (lo marcó el jugador; lo del plano,
 *    que deduce la colonia, va tenue y a trazos en senales.ts). La zona de la tarjeta abierta, con el borde más alto.
 *  - Vista previa: el rectángulo en curso o el que espera ✓ ✕ y el cuarto a punto de rellenarse, en su color.
 * Los nombres (12 px, de cara a la cámara) son HTML: los pone zonas-ui.ts.
 */
import type { Emitir, FotoModelos, Modelo3D } from "./api";
import { juego, ruidoCasilla, pared } from "./comun";
import { ZV, defDe, esDestino, tomarVista, vistaActual } from "../../client/zonas-vista";
import type { Rect } from "../../core/zonas/api";

const PI = Math.PI;
const MADERA = 0x6e4a2c, TALLA = 0x2a1d12, ROJO_APAGADO = 0x9a4a3c, RESTA = 0xd0604a;

/** La vista previa, más clara que la zona (se lee sobre la hierba y la roca). */
const claro = (c: number) => (((((c >> 16) & 255) * 0.45 + 140) << 16) | ((((c >> 8) & 255) * 0.45 + 140) << 8) | ((c & 255) * 0.45 + 140)) >>> 0;

const J = juego(31, 256, {
  estaca: [(k) => k.cil(0.03, 0.035, 0.5, MADERA, { lados: k.alto ? 6 : 4 })],
  tablilla: [(k) => k.caja(0.3, 0.2, 0.035, 0xffffff, { y: 0.5, ao: false, vari: 0 }), { colorPorInstancia: true }],
  // Íconos tallados (en la cara de la tablilla): hoja (huerto), aspa (aquí no), punta (no pasar), techo (adentro),
  // cruz de dos varas (curar) y un punto (los demás destinos).
  icoHoja: [(k) => k.bola(0.05, TALLA, { y: 0.5, z: 0.02, s: [0.6, 1.2, 0.3], ao: false })],
  icoAspa: [(k) => {
    k.caja(0.16, 0.025, 0.01, TALLA, { y: 0.5, z: 0.02, rz: PI / 4, ao: false, vari: 0 });
    k.caja(0.16, 0.025, 0.01, TALLA, { y: 0.5, z: 0.02, rz: -PI / 4, ao: false, vari: 0 });
  }],
  icoPunta: [(k) => k.cono(0.06, 0.12, TALLA, { y: 0.44, z: 0.02, lados: 3, s: [1, 1, 0.2], ao: false })],
  icoTecho: [(k) => {
    k.caja(0.1, 0.025, 0.01, TALLA, { x: -0.035, y: 0.52, z: 0.02, rz: PI / 5, ao: false, vari: 0 });
    k.caja(0.1, 0.025, 0.01, TALLA, { x: 0.035, y: 0.52, z: 0.02, rz: -PI / 5, ao: false, vari: 0 });
  }],
  // La cruz de curar va encima de la estaca, de varas (se ve de lejos).
  icoCruz: [(k) => {
    k.caja(0.035, 0.26, 0.035, 0xe8e0cc, { y: 0.62, vari: 0.04 });
    k.caja(0.2, 0.035, 0.035, 0xe8e0cc, { y: 0.68, vari: 0.04 });
  }],
  icoPunto: [(k) => k.bola(0.035, TALLA, { y: 0.5, z: 0.02, s: [1, 1, 0.3], ao: false })],
  // Zona de cantera: un pico tallado (mango y cabeza curva).
  icoPico: [(k) => {
    k.caja(0.025, 0.15, 0.01, TALLA, { y: 0.47, z: 0.02, ao: false, vari: 0 });
    k.caja(0.15, 0.025, 0.01, TALLA, { y: 0.545, z: 0.02, rz: 0.12, ao: false, vari: 0 });
  }],
  // Zona de cantera: la tapa de cada casilla de roca de la zona, teñida (se ve sobre la roca que van a picar).
  tapa: [(k) => k.losa(1, 1, 0xffffff, { ao: false, vari: 0 }), { mat: "tenue", colorPorInstancia: true, sombra: false, max: 2048 }],
  // El suelo y su borde (escalados al rectángulo: una instancia por rectángulo, cuatro barras por rectángulo).
  suelo: [(k) => k.losa(1, 1, 0xffffff, { ao: false, vari: 0 }), { mat: "tenue", colorPorInstancia: true, sombra: false, max: 1024 }],
  barra: [(k) => k.caja(1, 0.01, 0.05, 0xffffff, { ao: false, vari: 0 }), { colorPorInstancia: true, sombra: false, max: 4096 }],
  previa: [(k) => k.losa(1, 1, 0xffffff, { ao: false, vari: 0 }), { mat: "fantasma", colorPorInstancia: true, sombra: false, max: 1024 }],
  // "No pasar": piedras pintadas en el borde, siempre a la vista.
  piedra: [(k) => k.bola(0.07, ROJO_APAGADO, { y: 0.03, s: [1.2, 0.6, 1], det: k.alto ? 1 : 0 }), { sombra: false, max: 4096 }],
});
const I = J.I;
export const PARTES_ZONAS = J.nombres;

const ICONO: Record<string, number> = { huerto: I.icoHoja, noaqui: I.icoAspa, nopasar: I.icoPunta, adentro: I.icoTecho, curar: I.icoCruz, cantera: I.icoPico };

/** Zona de cantera: la roca de la zona, teñida encima (la tapa del corte), casilla por casilla hasta el tope de la parte. */
function rocaTenida(emitir: Emitir, m: FotoModelos["mapa"], z: number, r: Rect, Y: number, col: number): void {
  for (let y = r.y0; y <= r.y1; y++)
    for (let x = r.x0; x <= r.x1; x++)
      if (pared(m, x, y, z)) emitir(I.tapa, x + 0.5, Y + 1.02, y + 0.5, 0, 1, col);
}

function suelo(emitir: Emitir, p: number, r: Rect, Y: number, col: number): void {
  const w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1;
  emitir(p, r.x0 + w / 2, Y + 0.025, r.y0 + h / 2, 0, [w, 1, h], col);
}

function borde(emitir: Emitir, r: Rect, Y: number, col: number, alto = 1): void {
  const w = r.x1 - r.x0 + 1, h = r.y1 - r.y0 + 1, cx = r.x0 + w / 2, cz = r.y0 + h / 2;
  const y = Y + 0.03;
  emitir(I.barra, cx, y, r.y0 + 0.025, 0, [w, alto, 1], col);
  emitir(I.barra, cx, y, r.y1 + 0.975, 0, [w, alto, 1], col);
  emitir(I.barra, r.x0 + 0.025, y, cz, PI / 2, [h, alto, 1], col);
  emitir(I.barra, r.x1 + 0.975, y, cz, PI / 2, [h, alto, 1], col);
}

/** Las piedras rojas de "No pasar": una por casilla del borde (a lo largo, por dentro). */
function piedras(emitir: Emitir, r: Rect, Y: number): void {
  const pon = (x: number, y: number, ox: number, oz: number) =>
    emitir(I.piedra, x + 0.5 + ox, Y, y + 0.5 + oz, ruidoCasilla(x, y, 7) * PI, 0.8 + ruidoCasilla(x, y, 8) * 0.4);
  for (let x = r.x0; x <= r.x1; x++) {
    pon(x, r.y0, 0, -0.38);
    if (r.y1 !== r.y0) pon(x, r.y1, 0, 0.38);
  }
  for (let y = r.y0 + 1; y < r.y1; y++) {
    pon(r.x0, y, -0.38, 0);
    if (r.x1 !== r.x0) pon(r.x1, y, 0.38, 0);
  }
}

export const zonas: Modelo3D = {
  clave: "zonas",
  partes: J.partes,
  instancias(f: FotoModelos, emitir: Emitir) {
    tomarVista(f.snap.zonas);
    const v = vistaActual();
    const m = f.mapa, z = f.corte, Y = -z;
    if (v)
      for (const zo of v.zonas) {
        if (zo.z !== z) continue;
        const col = defDe(zo.k).color;
        if (ZV.abierta) {
          const alto = zo.id === ZV.elegida ? 4 : 1;
          for (const r of zo.rects) {
            suelo(emitir, I.suelo, r, Y, col);
            borde(emitir, r, Y, col, alto);
            if (zo.k === "cantera") rocaTenida(emitir, m, z, r, Y, col);
          }
        }
        if (zo.k === "nopasar") for (const r of zo.rects) piedras(emitir, r, Y);
        if (zo.poste >= 0) {
          const px = zo.poste % m.w, py = Math.floor(zo.poste / m.w) % m.h;
          // La estaca en la esquina de la casilla (no tapa el paso), de cara a +Z.
          const X = px + 0.22, Z = py + 0.22;
          emitir(I.estaca, X, Y, Z, 0);
          emitir(I.tablilla, X, Y, Z, 0, 1, col);
          const ico = ICONO[zo.k] ?? (esDestino(zo.k) ? I.icoPunto : I.icoPunto);
          emitir(ico, X, Y, Z, 0);
        }
      }
    const pv = ZV.previa;
    if (pv && pv.z === z)
      for (const r of pv.rects) {
        const col = pv.resta ? RESTA : claro(pv.color);
        suelo(emitir, I.previa, r, Y + 0.005, col);
        borde(emitir, r, Y + 0.005, pv.resta ? RESTA : pv.color, 3);
      }
    const cu = ZV.cuarto;
    if (cu && cu.z === z)
      for (const t of cu.tiles) emitir(I.previa, (t % m.w) + 0.5, Y + 0.03, Math.floor(t / m.w) + 0.5, 0, 1, cu.color);
  },
};
