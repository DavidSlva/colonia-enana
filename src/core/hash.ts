import type { Sim } from "./sim";

/** Huella del estado de la simulación (FNV-1a de 32 bits), para pruebas de determinismo. */
export function stateHash(sim: Sim): number {
  let h = 0x811c9dc5;
  const mix = (v: number) => {
    h ^= v & 0xff;
    h = Math.imul(h, 0x01000193);
    h ^= (v >>> 8) & 0xff;
    h = Math.imul(h, 0x01000193);
    h ^= (v >>> 16) & 0xff;
    h = Math.imul(h, 0x01000193);
    h ^= v >>> 24;
    h = Math.imul(h, 0x01000193);
  };
  const arr = (a: ArrayLike<number>, n = a.length) => {
    for (let i = 0; i < n; i++) mix(a[i] | 0);
  };
  mix(sim.tick);
  arr(sim.map.tiles);
  arr(sim.map.marks);
  arr(sim.map.mats);
  const ag = sim.agents;
  mix(ag.count);
  mix(ag.alive);
  for (const a of [ag.tier, ag.activity, ag.pos, ag.hunger, ag.fatigue, ag.job, ag.progress, ag.nameId]) arr(a, ag.count);
  mix(sim.stock.stone);
  mix(sim.stock.ore);
  mix(sim.stock.food);
  for (const [name, r] of [...sim.rngs].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    for (let i = 0; i < name.length; i++) mix(name.charCodeAt(i));
    arr(r.s);
  }
  // Personas (rasgos, ánimo, recuerdos, relaciones…), si el módulo está instalado.
  const ser = (sim.people as unknown as { serialize?: () => ArrayBuffer } | null)?.serialize;
  if (ser) arr(new Uint8Array(ser.call(sim.people)));
  // Bloques de TODOS los módulos registrados en saveHooks (sistemas, eventos, piedra, tradición y los que vengan),
  // por nombre, salvo "personas", que ya entró arriba (AUD3-04: sin lista fija, un módulo nuevo no puede quedar
  // fuera de la huella). Más las cartas pendientes (AUD2-02).
  for (const k of [...sim.saveHooks.keys()].sort()) {
    if (k === "personas") continue;
    for (let i = 0; i < k.length; i++) mix(k.charCodeAt(i));
    arr(new Uint8Array(sim.saveHooks.get(k)!()));
  }
  // La cita de las cartas entre dos (people/citas.ts) es texto de pantalla: no entra (la huella es la de antes).
  const cards = new TextEncoder().encode(JSON.stringify(sim.cards, (k, v) => (k === "cita" ? undefined : v)));
  mix(sim.nextCardId);
  arr(cards);
  return h >>> 0;
}
