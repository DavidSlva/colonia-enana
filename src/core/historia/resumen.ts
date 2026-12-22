/**
 * Fase 8d (ficha V8D-5): lo de antes en la tarjeta del lugar, al elegir dónde fundar. Puro: lee la historia del mundo
 * (la misma que tendrá la partida con ese largo) y la celda elegida.
 */
import { CAUSA_TEXTO, TIPO_SITIO } from "../../content/historia";
import { ANTES_DE_LLEGAR } from "../../content/figuras";
import { puebloPropio, rencoresContraPropio, ruinasCerca, type HistoriaPrevia } from "./api";

/** Ruinas que se ven desde la colonia al llegar (la misma distancia que usa index.ts). */
const A_LA_VISTA = 5;

export interface ResumenAntes {
  anios: number;
  lineas: string[];
  ruinas: string[];
  rencores: string[];
}

export function resumenAntes(h: HistoriaPrevia, x: number, y: number): ResumenAntes {
  const caidos = h.pueblos.filter((p) => p.cae !== null).length;
  const lineas = [ANTES_DE_LLEGAR.resumen(h.anios, h.pueblos.length, caidos)];
  const propio = puebloPropio(h);
  if (propio && propio.cae !== null) lineas.push(ANTES_DE_LLEGAR.propio(propio.nombre, -propio.cae, CAUSA_TEXTO[propio.causa ?? "abandono"]));
  const cerca = ruinasCerca(h, x, y, A_LA_VISTA).sort(
    (a, b) => Math.max(Math.abs(a.x - x), Math.abs(a.y - y)) - Math.max(Math.abs(b.x - x), Math.abs(b.y - y)) || a.id - b.id,
  );
  lineas.push(ANTES_DE_LLEGAR.ruinas(cerca.length));
  const ruinas = cerca.slice(0, 3).map((s) => ANTES_DE_LLEGAR.ruina(s.nombre, TIPO_SITIO[s.tipo], h.pueblos[s.pueblo]?.nombre ?? "otros", -(s.cae ?? 0)));
  const rencores = rencoresContraPropio(h)
    .filter(({ r }) => r.peso >= 10)
    .slice(0, 2)
    .map(({ clan, r }) =>
      ANTES_DE_LLEGAR.rencor(h.pueblos.find((p) => p.clan === clan)?.nombre ?? "?", r.causa === "robo" ? "lo que se llevaron" : r.causa === "deuda" ? "una deuda sin pagar" : "la guerra", -r.anio),
    );
  return { anios: h.anios, lineas, ruinas, rencores };
}
