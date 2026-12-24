/**
 * Fase 8e, tramo C6: lo que viaja de las criaturas a la pantalla (`Snapshot.criaturas`), armado en el worker con la
 * API del núcleo y mandado solo cuando cambia (como las zonas). Hoy lo llena la fauna fantástica de C1
 * (`faunaFantasticaOf(sim)`: rastros, nidos y velos del nivel visible y el Bestiario de la fauna vista); las Grandes,
 * sus rumores, sus rastros y el peligro del lugar los suma C4 (`criaturasOf(sim).vistaNivel(z)`). Sin DOM.
 * C2: `crianza` (Criar / Soltar y lo del criado, `crianzaOf(sim).vistaAnimales(z)`) y, para el 3D, `crianzaMapa`
 * (corrales, velario, cintas, domas y "Armar velario", `vistaMapa(z)`, solo desde que la crianza se activó).
 */
import type { Sim } from "../core/sim";
import type { CriaturasVista } from "../core/criaturas/api";
import { faunaFantasticaOf } from "../core/criaturas/fauna";
import { criaturasOf } from "../core/criaturas/grandes";
import { crianzaOf } from "../core/criaturas/crianza";

export class CriaturasFeed {
  private clave = "";
  /** La vista del nivel z si cambió desde la última vez (undefined si no cambió o no hay criaturas ni crianza). */
  foto(sim: Sim, z: number): CriaturasVista | undefined {
    const ff = faunaFantasticaOf(sim);
    // 8e (C2): el botón Criar / Soltar y lo del criado (también sin mundo: el garrón vive en todas partes).
    const cr = crianzaOf(sim);
    const crianza = cr?.vistaAnimales(z) ?? [];
    // C2, vista en 3D: corrales, velario, cintas y domas (o "Armar velario" junto a una velatriz o una brasilla criada).
    const mapa = cr ? cr.vistaMapa(z) : undefined;
    const conMapa = !!mapa && (cr!.activa || mapa.velarioAqui.length > 0);
    const cc = (crianza.length ? JSON.stringify(crianza) : "") + (conMapa ? JSON.stringify(mapa) : "");
    const extra = { ...(crianza.length ? { crianza } : {}), ...(conMapa ? { crianzaMapa: mapa } : {}) };
    // C4: con Grandes, su vista ya trae lo de C1 (bestiario, rastros, nidos, velos) más las Grandes; sube `version`
    // cuando algo de ellas cambia (y una vez por día, por lo de C1).
    const gr = criaturasOf(sim);
    if (gr) {
      const c = `g|${z}|${gr.version}|${Math.floor(sim.tick / 1200)}|${cc}`;
      if (c === this.clave) return undefined;
      this.clave = c;
      return { ...gr.vistaNivel(z), ...extra };
    }
    if (!ff && !cc) return undefined;
    const vacio = new Int16Array(0);
    const n = ff ? ff.vistaNivel(z) : { rastros: vacio, nidos: vacio, velos: vacio };
    const bestiario = ff ? ff.bestiario() : [];
    const clave = `${z}|${n.rastros.join(",")}|${n.nidos.join(",")}|${n.velos.join(",")}|${bestiario.map((e) => e.sp).join(",")}|${cc}`;
    if (clave === this.clave) return undefined;
    this.clave = clave;
    return {
      bestiario, grandes: [], rastros: n.rastros, nidos: n.nidos, velos: n.velos, rumores: [],
      ...extra,
    };
  }
  /** Al empezar o cargar otra partida. */
  olvidar(): void {
    this.clave = "";
  }
}
