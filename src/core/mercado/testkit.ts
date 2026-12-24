/**
 * Fase 10, tramo 10e: partidas armadas para las pruebas (y la demo) de la moneda, los mercaderes y la liga. Mientras
 * los saberes de 10e sigan en `SABER_FUTURO` y la era no pase del Bronce (su paso está en revisión), lo que abre cada
 * parte se da a mano con `dar` (queda en el bloque "mercado", así que guardar y seguir lo conserva).
 */
import type { Sim } from "../sim";
import { TICKS_PER_DAY, TICKS_PER_SEASON } from "../calendar";
import { worldOf } from "../world";
import { mercadoOf, type ClaveMercado } from ".";

/** La colonia sabe estas claves (testkit). */
export function darMercado(sim: Sim, ...ks: ClaveMercado[]): void {
  const m = mercadoOf(sim);
  if (!m) throw new Error("sin mercado");
  m.dar(...ks);
}

/** Corre `n` días. */
export function dias(sim: Sim, n: number): void {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
}

/** Corre hasta el día siguiente al comienzo de la próxima estación (la pasada de la estación ya corrió). */
export function proximaEstacion(sim: Sim): void {
  const fin = (Math.floor(sim.tick / TICKS_PER_SEASON) + 1) * TICKS_PER_SEASON + TICKS_PER_DAY;
  while (sim.tick < fin) sim.step();
}

/** Corre de a un día hasta que aparece una carta de esa fuente (o hasta `max` días); su id o −1. */
export function hastaCarta(sim: Sim, src: string, max = 60): number {
  for (let d = 0; d <= max; d++) {
    const k = sim.cards.find((c) => c.source === src);
    if (k) return k.id;
    dias(sim, 1);
  }
  return -1;
}

/** Elige en la carta la opción que empieza con `texto`. */
export function elegir(sim: Sim, card: number, texto: string): void {
  const k = sim.cards.find((c) => c.id === card);
  if (!k) throw new Error(`sin carta ${card}`);
  const i = k.options.findIndex((o) => o.startsWith(texto));
  if (i < 0) throw new Error(`la carta "${k.title}" no tiene "${texto}": ${k.options.join(" / ")}`);
  sim.apply({ type: "choose", card, option: i });
}

/** Todos los clanes confían lo bastante para aceptar la moneda y ya trataron una vez (miran la moneda). */
export function clanesAmigos(sim: Sim, confianza = 30): void {
  const w = worldOf(sim);
  if (!w) return;
  for (const c of w.world.clans) {
    w.relation[c.id] = confianza;
    if (w.trades[c.id] === 0) w.trades[c.id] = 1;
  }
}
