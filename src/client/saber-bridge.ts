/**
 * Puente del worker con el saber y las eras de la fase 5 (src/core/saber/index.ts y src/core/eras/index.ts), que se
 * escriben en paralelo con la pantalla. Se cargan con import.meta.glob: si el archivo todavía no existe, el puente
 * devuelve null y la pantalla oculta el panel Saber y el indicador de era. Cuando existan, se toman sus accesores
 * `saberOf(sim)` y `erasOf(sim)` (la convención de loreOf/eventsOf); si se llaman distinto, se busca la primera función
 * exportada "…Of(sim)" que devuelva un objeto con la forma del contrato (SaberApi: views; ErasApi: view y current).
 * Al integrar se puede reemplazar por imports directos sin cambiar el resto del worker.
 */
import type { Sim } from "../core/sim";
import type { SaberApi, ErasApi } from "../core/saber/api";

type Mod = Record<string, unknown>;
const saberMods = import.meta.glob<Mod>("../core/saber/index.ts", { eager: true });
const erasMods = import.meta.glob<Mod>("../core/eras/index.ts", { eager: true });

type Getter<T> = (sim: Sim) => T | undefined;

function finder<T>(mods: Record<string, Mod>, preferred: string, ok: (x: unknown) => x is T): Getter<T> | null {
  const mod = Object.values(mods)[0];
  if (!mod) return null;
  let fns = Object.entries(mod).filter(([k, v]) => typeof v === "function" && /Of$/.test(k)) as [string, (s: Sim) => unknown][];
  // Con el accesor esperado no se prueba ningún otro.
  if (fns.some(([k]) => k === preferred)) fns = fns.filter(([k]) => k === preferred);
  let chosen: ((s: Sim) => unknown) | null = null;
  return (sim) => {
    if (chosen) {
      const r = chosen(sim);
      return ok(r) ? r : undefined;
    }
    for (const [, f] of fns) {
      let r: unknown;
      try {
        r = f(sim);
      } catch {
        continue;
      }
      if (ok(r)) {
        chosen = f;
        return r;
      }
    }
    return undefined;
  };
}

const isSaber = (x: unknown): x is SaberApi => !!x && typeof (x as SaberApi).views === "function";
const isEras = (x: unknown): x is ErasApi => !!x && typeof (x as ErasApi).view === "function" && typeof (x as ErasApi).current === "function";

const saberGet = finder(saberMods, "saberOf", isSaber);
const erasGet = finder(erasMods, "erasOf", isEras);

/** API del saber de la partida, o null si el módulo no existe o no está instalado en esta Sim. */
export function saberApi(sim: Sim): SaberApi | null {
  return saberGet?.(sim) ?? null;
}
export function erasApi(sim: Sim): ErasApi | null {
  return erasGet?.(sim) ?? null;
}
