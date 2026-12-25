/**
 * Fase 11, tramo 11f: partidas armadas para las pruebas de la conquista. Mientras la era del Vapor no esté en `ERAS`
 * (11h), `darConquista` la abre a mano (queda en el bloque "conquista": guardar y seguir lo conserva).
 */
import type { Sim } from "../sim";
import { TICKS_PER_DAY } from "../calendar";
import { worldOf } from "../world";
import { guerraOf, type GuerraEst } from "../guerra";
import { conquistaOf, type Conquista } from ".";

/** Abre la conquista sin la era del Vapor. */
export function darConquista(sim: Sim): Conquista {
  const m = conquistaOf(sim);
  if (!m) throw new Error("La conquista no está instalada (sin mundo o sin exterior).");
  m.forzar();
  return m;
}

/** El clan vivo más cercano. */
export function clanCercano(sim: Sim): number {
  const w = worldOf(sim)!;
  return w.world.clans.filter((c) => !w.gone[c.id]).sort((a, b) => w.distance(a) - w.distance(b) || a.id - b.id)[0].id;
}

/**
 * Una guerra que el clan nos declaró por un agravio (la 9a la abre como si viniera de su enviado) y que vamos ganando:
 * `ganados` choques nuestros y `peso` de la guerra de su lado.
 */
export function guerraGanada(sim: Sim, clan: number, ganados = 3, peso = 60): GuerraEst {
  const rel = guerraOf(sim)!;
  const g = rel.guerraCon(clan) ?? rel.abrir(clan, { k: "agravio", frase: "Por el grano con uña negra del año 1", t: sim.tick, peso: 40 }, "cobrar");
  g.gan = [ganados, 0];
  g.choques = ganados;
  const nos = g.atacante.k === "colonia" ? 0 : 1;
  g.peso[1 - nos] = peso;
  return g;
}

/** Corre `n` días de la partida entera. */
export function dias(sim: Sim, n: number): void {
  for (let t = 0; t < n * TICKS_PER_DAY; t++) sim.step();
}

/**
 * Solo el módulo: corre `n` días de la conquista saltando el reloj (los demás sistemas no corren). Para medir años de
 * ocupación sin correr la partida entera; no sirve para comparar guardados.
 */
export function diasSolo(sim: Sim, n: number): void {
  const m = conquistaOf(sim)!;
  for (let d = 0; d < n; d++) {
    sim.tick += TICKS_PER_DAY;
    m.run();
  }
}

/** Corre de a un día hasta que aparece una carta de esa fuente (o hasta `max` días); su id o −1. */
export function hastaCarta(sim: Sim, src: string, max = 30): number {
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
