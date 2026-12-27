/**
 * La guerra, parte 5: la batalla en su tierra como ESCENA (src/core/escena): el segundo mapa que la pantalla mira
 * mientras la colonia sigue corriendo en la misma `Sim`. Solo lee el asalto de la campaña (`Campana.asaltoEn`): no se
 * guarda, no entra en `stateHash` y mirarla no cambia nada. La gente a la vista son las unidades de la batalla del nivel
 * que se mira (los nuestros con su nombre y reclutados; los de ellos, de su ciudad).
 */
import type { Sim } from "../sim";
import type { GameMap } from "../map";
import { Activity } from "../agents";
import { AGENT_STRIDE, A_X, A_Y, A_ACT, A_ID, A_PERSON, A_MOOD, A_FLAGS, A_GEAR, MOOD_UNKNOWN, FLAG_DRAFTED, HEARTH_LIT, MANO_ARMA } from "../protocol";
import { Tile } from "../map";
import type { Escena, CasaEscena, GenteEscena, FotoEscena } from "../escena";
import { campanaOf } from "../campana";
import { worldOf } from "../world";
import { EstadoCasa } from "../vecinos/levantar";
import { PERSONA_VECINA } from "../vecinos/visita";
import { ASALTO_TX } from "../../content/asalto";
import { Est } from "./motor";

export class EscenaAsalto implements Escena {
  readonly id: string;
  readonly nombre: string;
  readonly mapa: GameMap;
  readonly muros: Uint8Array;
  readonly casas: CasaEscena[];
  readonly gente: GenteEscena;
  /** El nivel que se mira (la sala honda es el 1): solo esa gente va en la foto (`porNivel`). */
  z = 0;
  readonly porNivel = true;
  private readonly hogueras: Int16Array;

  constructor(
    private readonly sim: Sim,
    readonly clan: number,
  ) {
    const r = campanaOf(sim)!.asaltoEn(clan)!;
    this.id = `asalto:${clan}`;
    this.nombre = worldOf(sim)?.world.clans[clan]?.name ?? "";
    this.mapa = r.ma.map;
    this.muros = r.ma.muros;
    const m = this.mapa, L = m.w;
    this.casas = r.ma.plano.casas.map((c) => {
      const adentro: number[] = [];
      for (let j = 1; j < 4; j++) for (let i = 1; i < 4; i++) adentro.push((c.y + j) * L + c.x + i);
      return { puerta: c.puerta, adentro, viven: c.estado === EstadoCasa.Viva ? c.viven : 0 };
    });
    const n = r.a.b.lado.length;
    this.gente = { n: 0, pos: new Int32Array(n), act: new Uint8Array(n), flags: new Uint16Array(n) };
    const hs: number[] = [];
    for (const i of [r.ma.plano.plaza, r.ma.plano.taller]) if (i >= 0 && m.tiles[i] === Tile.Hearth) hs.push(i % L, (i / L) | 0, HEARTH_LIT);
    this.hogueras = Int16Array.from(hs);
    this.paso();
  }

  private get asalto() {
    return campanaOf(this.sim)?.asaltoEn(this.clan) ?? null;
  }

  /** La batalla corre en la campaña: esto solo copia dónde está cada uno. */
  paso(): void {
    const r = this.asalto;
    const g = this.gente;
    g.n = 0;
    if (!r) return;
    const b = r.a.b;
    for (let u = 0; u < b.lado.length && g.n < g.pos.length; u++) {
      const s = b.st[u];
      if (s === Est.Fuera) continue;
      g.pos[g.n] = b.pos[u];
      g.act[g.n] = s === Est.Caido ? Activity.Dead : s === Est.Huye ? Activity.Walking : Activity.Working;
      g.flags[g.n] = b.lado[u] === 0 ? FLAG_DRAFTED : 0;
      g.n++;
    }
  }

  foto(): FotoEscena {
    const r = this.asalto;
    if (!r) return { agentes: new Int16Array(0), hogueras: this.hogueras.slice() };
    const b = r.a.b, m = this.mapa, L = m.w;
    const out: number[] = [];
    for (let u = 0; u < b.lado.length; u++) {
      const s = b.st[u];
      if (s === Est.Fuera || m.zOf(b.pos[u]) !== this.z) continue;
      const o = out.length;
      out.length += AGENT_STRIDE;
      out.fill(0, o);
      const p = b.pos[u] % (L * m.h);
      out[o + A_X] = p % L;
      out[o + A_Y] = (p / L) | 0;
      out[o + A_ACT] = s === Est.Caido ? Activity.Dead : s === Est.Huye ? Activity.Walking : Activity.Working;
      out[o + A_ID] = u;
      out[o + A_PERSON] = b.lado[u] === 0 ? b.lp[u] : PERSONA_VECINA + this.clan * 64 + (u % 64);
      out[o + A_MOOD] = MOOD_UNKNOWN;
      out[o + A_FLAGS] = b.lado[u] === 0 ? FLAG_DRAFTED : 0;
      out[o + A_GEAR] = b.lado[u] === 0 ? MANO_ARMA.lanzaGuerra : MANO_ARMA.maza;
    }
    return { agentes: Int16Array.from(out), hogueras: this.z === 0 ? this.hogueras.slice() : new Int16Array(0) };
  }

  tocar(x: number, y: number, z = 0): string | null {
    const r = this.asalto;
    if (!r) return null;
    const b = r.a.b, m = this.mapa;
    if (x < 0 || y < 0 || x >= m.w || y >= m.h || z < 0 || z >= m.d) return null;
    const p = m.idx(x, y, z);
    for (let u = 0; u < b.lado.length; u++)
      if (b.pos[u] === p && b.st[u] !== Est.Fuera) return b.lado[u] === 0 ? ASALTO_TX.nuestro((this.sim.names[b.lp[u]] ?? "Alguien").split(" ")[0]) : ASALTO_TX.deEllos(this.nombre);
    if (r.ma.refugio.includes(p)) return ASALTO_TX.refugio(r.a.ref);
    return null;
  }
}
