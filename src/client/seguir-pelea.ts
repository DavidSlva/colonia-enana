/**
 * Peleas, parte 6 (2026-12-26): el botón «Seguir la pelea». Regla de David: la cámara nunca se mueve sola. El botón
 * aparece mientras hay una pelea, un asalto o una llegada en curso; tocarlo lleva la vista allí una vez (main.ts,
 * `goTile`; en 3D el motor hace la transición corta de siempre, sin girar) y después la cámara sigue siendo del
 * jugador. Va en el bundle de la pantalla: solo lee la foto, nada más.
 */
import type { Snapshot } from "../core/protocol";
import type {} from "./asalto-vista";
import type {} from "./llegada-vista";

type Lugar = { x: number; y: number; z: number };

/** Dónde mirar la pelea en curso (o la demo de `?demo=pelea|llegada|asalto3d|grande`), o null si no hay ninguna. */
export function dondePelea(s: Snapshot | null): Lugar | null {
  if (!s) return null;
  const ch = s.guerra3d?.choque ?? s.guerra3d?.peleaFin;
  if (ch) return { x: ch.frente[0], y: ch.frente[1], z: ch.frente[2] };
  const a = s.asalto3d, pu = a?.puerta ?? a?.trampas[0];
  if (pu) return { x: pu.x, y: pu.y, z: pu.z };
  const ll = s.llegada3d;
  if (ll?.fase === "llegada") {
    const g = s.criaturas?.grandes.find((v) => v.id === ll.grande)?.local;
    return g ? { x: g.x + 1, y: g.y + 1, z: g.z } : { x: ll.borde[0], y: ll.borde[1], z: 0 };
  }
  const d = globalThis as { __peleaDemo?: Lugar; __llegadaDemo?: Lugar; __asaltoDemo?: Lugar };
  return d.__peleaDemo ?? d.__llegadaDemo ?? d.__asaltoDemo ?? null;
}
