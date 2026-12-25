/**
 * Z2, solo con `?demo=zonas`: zonas de ejemplo para revisar la tira, la capa, los postes, la tarjeta, el relleno del
 * cuarto y el rectángulo con ✓ ✕ sin el núcleo (Z1). Las órdenes se aplican a esta vista en `zonas-vista.ts`
 * (`aplicarOrden`). En la consola:
 *  - `demoZonas()`: cinco zonas de suelo en la superficie (la Cantera, con su aviso), junto al primer colono (una con dos rectángulos).
 *  - `demoZonas("cuarto")`: además, el cuarto de 7 × 5 de `?demo=construir` un nivel abajo, para tocarlo.
 *  - `zonaEjemplo()`: la vista de ejemplo de ahora.
 */
import type { Snapshot, ToSim } from "../core/protocol";
import { AGENT_STRIDE, A_X, A_Y } from "../core/protocol";
import type { ZonaVista, ZonasView } from "../core/zonas/api";
import { ZV, posteDe } from "./zonas-vista";
import { CANTERA_ZONA } from "../content/zonas";

export function zonasDeEjemplo(ax: number, ay: number, w: number, h: number): ZonasView {
  const rec = (x0: number, y0: number, x1: number, y1: number) => ({ x0: Math.max(0, ax + x0), y0: Math.max(0, ay + y0), x1: Math.min(w - 1, ax + x1), y1: Math.min(h - 1, ay + y1) });
  const z = (id: number, k: ZonaVista["k"], rects: ZonaVista["rects"]): ZonaVista => ({ id, k, cuarto: false, z: 0, rects, poste: posteDe(rects, w, h, 0), deducido: "", falta: [] });
  return {
    version: 1,
    zonas: [
      z(1, "huerto", [rec(3, -6, 8, -2)]),
      z(2, "noaqui", [rec(-10, -5, -5, -1)]),
      z(3, "nopasar", [rec(-3, 4, 2, 6)]),
      z(4, "adentro", [rec(4, 2, 8, 4), rec(6, 5, 8, 7)]),
      { ...z(5, "cantera", [rec(-4, -11, 2, -8)]), falta: [CANTERA_ZONA.aviso("camino")] },
    ],
  };
}

export function instalarDemoZonas(c: { send(m: ToSim): void; snap(): Snapshot | null }): void {
  const w = window as unknown as Record<string, unknown>;
  w.demoZonas = (caso = "superficie") => {
    const s = c.snap();
    if (!s) return;
    let ax = Math.floor(s.w / 2), ay = Math.floor(s.h / 2);
    if (s.agents.length >= AGENT_STRIDE) { ax = s.agents[A_X]; ay = s.agents[A_Y]; }
    ZV.demo = zonasDeEjemplo(ax, ay, s.w, s.h);
    ZV.version++;
    if (caso === "cuarto") c.send({ type: "demo_construir" });
  };
  w.zonaEjemplo = () => ZV.demo;
}
