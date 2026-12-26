/**
 * Ciudades vecinas, parte 1, solo con `?demo=vecinos` (sin consola): en una partida con mundo (si no la hay, una de demo
 * en un lugar del mapa) el clan más cercano se quiebra, el segundo llega a una era más que la colonia, el tercero cae
 * (carta si está a 12 celdas o menos) y una familia del clan vivo más cercano a su ruina sale a poblar. Las noticias se
 * saben ya (los rumores en la crónica, los hitos en la ficha del clan). Se abre el mapa del mundo; la partida de la demo
 * no se autoguarda (worker.ts): al recargar vuelve la tuya.
 */
import type { Sim } from "../core/sim";
import { worldOf } from "../core/world";
import { cellDistance } from "../core/world/eval";
import { vecinosOf, ADELANTO, ERA_MAX, QUIEBRA_QUITA } from "../core/vecinos";
import {
  Hito,
  RUMOR_CIUDAD,
  CAUSA_CIUDAD,
  eraCiudad,
} from "../content/vecinos";

export function demoVecinos(sim: Sim): string {
  const v = vecinosOf(sim);
  const w = worldOf(sim);
  if (!v || !w)
    return "Sin mundo no hay ciudades vecinas: funda una colonia en un lugar del mapa.";
  v.verTodo = true;
  const vivos = w.world.clans
    .filter((c) => !w.gone[c.id])
    .sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id);
  if (vivos.length < 4) return "Quedan muy pocos clanes para la demo.";
  const [a, b, c] = vivos;
  // 1. La quiebra del más cercano.
  const fa = v.fichas[a.id];
  fa.c = 55;
  fa.q = sim.tick;
  w.quitarPct(a.id, QUIEBRA_QUITA);
  v.hito(a.id, Hito.Quiebra);
  v.contar(
    a.id,
    RUMOR_CIUDAD.quiebra(a.name),
    CAUSA_CIUDAD.quiebra(CAUSA_CIUDAD.golpeCosecha),
    true,
  );
  // 2. El segundo sube una era y nos adelanta (en calmo también: es la demo).
  const fb = v.fichas[b.id];
  fb.e = Math.min(
    ERA_MAX,
    Math.max(fb.e + 1, v.eraColonia() + Math.max(1, ADELANTO[v.modo])),
  );
  fb.a = 0;
  v.hito(b.id, Hito.SubeEra);
  v.contar(
    b.id,
    RUMOR_CIUDAD.era(b.name, eraCiudad(fb.e)),
    CAUSA_CIUDAD.eraContacto,
    true,
  );
  // 3. El tercero cae y una familia del vivo más cercano a su ruina sale a poblarla.
  v.caer(c.id);
  const dc = (k: { x: number; y: number }) => cellDistance(k.x, k.y, c.x, c.y);
  const padre = w.world.clans
    .filter((k) => !w.gone[k.id])
    .sort((x, y) => dc(x) - dc(y) || x.id - y.id)[0];
  if (padre) {
    v.fichas[padre.id].e = Math.max(1, v.fichas[padre.id].e);
    v.hija(padre.id, c.id);
  }
  return `Demo de las ciudades vecinas: los ${a.name} se quebraron, los ${b.name} llegaron a la ${eraCiudad(fb.e)} y cayeron los ${c.name}. Mira el mapa del mundo.`;
}
