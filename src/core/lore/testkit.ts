/**
 * Escenario de tradición para pruebas: relatos de cada tono y estado, creyentes y escépticos.
 * Lo usan events.test.ts (cada plantilla puede dispararse) y lore.test.ts. No lo usa el juego.
 */
import type { Sim } from "../sim";
import { People } from "../people";
import { chronicle } from "../events/director";
import type { EventsCtx } from "../events/ctx";
import { loreOf } from ".";

/**
 * Con 8 colonos (personas 0..7): tres relatos que sabe toda la colonia (dos de orgullo, uno de miedo),
 * uno con dos versiones (deformado) y uno que solo sabe la persona 3 (en peligro). Personas 0..3
 * creyentes y 4..7 escépticas; todos de 40 años.
 */
export function seedLoreScenario(sim: Sim, ctx: EventsCtx): void {
  const lore = loreOf(sim)!;
  ctx.metrics.refresh(true);
  chronicle(ctx, "Brina encontró una veta en el nivel 2.", 3, "subsuelo_veta_brillante", [0]);
  chronicle(ctx, "Un otoño generoso llenó las despensas.", 3, "natural_otono_generoso", [1]);
  chronicle(ctx, "Se derrumbó la sala grande.", 3, "subsuelo_derrumbe", [2]);
  chronicle(ctx, "La colonia descubrió la gran caverna.", 3, "subsuelo_caverna_hallada", [3]);
  const st = lore.st.stories;
  const deformed = st[st.length - 1];
  deformed.f[1] = 40;
  chronicle(ctx, "Una helada arrasó la superficie.", 3, "natural_helada", [3]);
  const danger = st[st.length - 1];
  danger.k = [3];
  danger.f = [80];
  lore.touch();
  for (let p = 0; p < 8; p++) lore.setDevotion(p, p < 4 ? 80 : 5);
  const people = sim.people;
  if (people instanceof People) for (let p = 0; p < 8; p++) people.age0[p] = 40;
}
