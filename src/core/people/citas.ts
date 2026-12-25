/**
 * "Que la gente cite lo que vivió" (idea 6 de "Juegos que arman su propia historia", aprobada por David el 25 de
 * diciembre de 2026; decisión "Las cartas entre dos citan lo que vivieron" en docs/decisiones.md).
 *
 * Una carta entre dos personas (pelea, pleito, disputa, rabieta, furia, ocurrencia en disputa, pareja nueva, las del
 * director con dos actores) cambia su causa general por UNA cita real de lo que pasó entre esas dos: la más pesada y,
 * entre las que pesan igual, la más reciente. Sin historia entre ellos, la carta queda como estaba.
 *
 * Reglas:
 *  - No agrega cartas ni pausas, y no cambia la partida: la cita viaja en `EventCard.cita`, que `stateHash` deja fuera
 *    (src/core/hash.ts) y que la pantalla pone en lugar de `cause`/`porque` (src/client/worker.ts, `uiCard`). Se
 *    guarda con la carta, así que guardar y seguir muestra lo mismo.
 *  - No usa azar ni escribe estado: solo lee la crónica (hechos con sus dos actores) y los recuerdos largos de people/.
 *  - Lo de este mismo tick no cuenta: es la carta misma (o su hecho en la crónica).
 *
 * `citaEntre` es la única búsqueda y se puede reemplazar entera: cuando la crónica guarde la causa y los participantes
 * de cada hecho (rama `historia-hilos`), basta con cambiar esta función.
 */
import type { Sim } from "../sim";
import { HechoTipo } from "../cronica/api";
import type { HechoStore } from "../cronica/store";
import { dateOf, SEASONS } from "../calendar";
import { thoughtDef } from "./data";

/** Una cita: el texto ya escrito, cuándo pasó y cuánto pesa (1 a 3). */
export interface Cita {
  texto: string;
  t: number;
  peso: 1 | 2 | 3;
  fuente: "cronica" | "recuerdo";
}

/** Lo que la pantalla muestra en lugar de la causa general (EventCard.cita). */
export interface CitaCarta {
  cause: string;
  porque?: string[];
}

/** Largo máximo de lo citado de la crónica (los textos viejos pueden ser largos). */
export const CITA_MAX = 180;

/** Columnas de recuerdos largos de people/ que lee la búsqueda (las mismas que guarda People). */
interface RecuerdosLargos {
  count: number;
  memT: Uint16Array;
  memTick: Int32Array;
  memOther: Int32Array;
}
const MAX_MEMORIES = 8; // = people.ts MAX_MEMORIES (no se importa people.ts para no cerrar un ciclo de imports)

const first = (s: string | undefined): string => (s ?? "").split(" ")[0] || "Alguien";

function fecha(t: number): string {
  const d = dateOf(t);
  return `el día ${d.day} de ${SEASONS[d.season]}${d.year > 1 ? ` del año ${d.year}` : ""}`;
}

function corto(s: string): string {
  const x = s.trim();
  return x.length <= CITA_MAX ? x : `${x.slice(0, CITA_MAX - 1).replace(/\s+\S*$/, "")}…`;
}

/** Texto de un hecho de la crónica entre a y b, o null si no tiene uno que se pueda citar. */
function textoHecho(sim: Sim, st: HechoStore, r: number): string | null {
  const x = st.getStr(st.x[r]);
  if (x) return corto(x);
  if (st.k[r] === HechoTipo.Pareja) {
    const a = first(sim.names[st.a[r]]), b = first(sim.names[st.b[r]]);
    return `${a} y ${b} se hicieron pareja.`;
  }
  return null;
}

/**
 * LA BÚSQUEDA (reemplazable): la cita más pesada entre a y b anterior a `antesDe` y, entre las que pesan igual, la más
 * reciente (a igual tick, la crónica antes que un recuerdo). null si no hay historia entre ellos. No se citan los
 * nacimientos ni los sucesos raros (sus personas son testigos o piezas, no dos que se cruzaron).
 */
export function citaEntre(sim: Sim, a: number, b: number, antesDe = sim.tick): Cita | null {
  if (a < 0 || b < 0 || a === b) return null;
  let best: Cita | null = null;
  const mejor = (c: Cita) => {
    if (!best || c.peso > best.peso || (c.peso === best.peso && (c.t > best.t || (c.t === best.t && c.fuente === "cronica" && best.fuente !== "cronica")))) best = c;
  };
  // 1. La crónica: hechos con los dos como actores (en cualquier orden). Los nacimientos no se citan (son la familia).
  const st = (sim.cronica as unknown as { store?: HechoStore } | null)?.store;
  if (st) {
    const rows = st.rowsOf(a);
    for (let k = rows.length - 1; k >= 0; k--) {
      const r = rows[k];
      if (st.t[r] >= antesDe) continue;
      if (!((st.a[r] === a && st.b[r] === b) || (st.a[r] === b && st.b[r] === a))) continue;
      if (st.k[r] === HechoTipo.Nacimiento) continue;
      // Los sucesos raros nombran testigos ("Lo vio Ulvar"): no es algo que pasó entre los dos.
      if (st.getStr(st.s[r])?.startsWith("rareza:")) continue;
      const texto = textoHecho(sim, st, r);
      if (!texto) continue;
      mejor({ texto: `Entre los dos queda lo ${fecha(st.t[r]).replace(/^el /, "del ")}: ${texto}`, t: st.t[r], peso: Math.min(3, Math.max(1, st.i[r])) as 1 | 2 | 3, fuente: "cronica" });
    }
  }
  // 2. Los recuerdos largos de cada uno sobre el otro ("Los insultos de Olaf", "Las charlas con Mirta").
  const pe = sim.people as unknown as RecuerdosLargos | null;
  if (pe?.memT) {
    for (const [p, o] of [[a, b], [b, a]] as const) {
      if (p >= pe.count) continue;
      for (let k = 0; k < MAX_MEMORIES; k++) {
        const i = p * MAX_MEMORIES + k;
        if (pe.memT[i] === 0 || pe.memOther[i] !== o + 1 || pe.memTick[i] >= antesDe) continue;
        const def = thoughtDef(pe.memT[i] - 1);
        // Sin la familia de sangre: "el día en que nació Valdo" no es algo que pasó entre los dos.
        if (!def.memory || def.id.startsWith("nacio_")) continue;
        const m = def.memory.replace("{o}", first(sim.names[o]));
        const peso = Math.abs(def.mood) >= 20 ? 3 : Math.abs(def.mood) >= 10 ? 2 : 1;
        mejor({ texto: `${first(sim.names[p])} no olvida ${m[0].toLowerCase()}${m.slice(1)} (${fecha(pe.memTick[i])}).`, t: pe.memTick[i], peso, fuente: "recuerdo" });
      }
    }
  }
  return best;
}

/**
 * La causa de una carta entre a y b con su cita, para `addCard({ ...conCita(...) })`. `reemplaza`: la causa es la
 * general ("nadie lo armó", la línea del modo) y la cita va en su lugar (con `porque`, en el lugar de la última pieza);
 * si no, la causa es real y la cita va después. Sin historia devuelve {} (la carta queda igual que hoy).
 */
export function conCita(sim: Sim, a: number, b: number, cause: string | undefined, porque: readonly string[] | undefined, reemplaza: boolean): { cita?: CitaCarta } {
  const c = citaEntre(sim, a, b);
  if (!c) return {};
  if (porque && porque.length) {
    const p = reemplaza ? [...porque.slice(0, -1), c.texto] : [...porque, c.texto];
    return { cita: { cause: p.join(" "), porque: p } };
  }
  return { cita: { cause: reemplaza || !cause ? c.texto : `${cause} ${c.texto}` } };
}
