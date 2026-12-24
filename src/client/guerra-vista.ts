/**
 * Fase 9, tramo 9f (worker): arma `Snapshot.guerra3d`, lo de la guerra que la pantalla ve en cada foto. Solo lee.
 *  - EL ENVIADO (W11): el que trae la razón camina solo desde el borde del lado de su clan hasta la piedra del trato (o
 *    hasta el fuego de la colonia) durante las horas antes de su carta, y espera allí mientras la carta está abierta.
 *  - LA PRENDA (W12): cada joven de otro pueblo que vive aquí, con cuánto se parece ya su ropa a la nuestra (lo hecho
 *    del plazo).
 *  - EL CHOQUE: el que está en curso en la ciudad mirada (`defensaOf(sim).choqueVivo`), con los golpes del último
 *    lance y las causas, para el aviso de arriba y las marcas de la vista 3D.
 * Barato: unas decenas de cuentas por foto y nada si no hay guerra.
 */
import type { Sim } from "../core/sim";
import type { ChoqueVista, GuerraTres } from "../core/protocol";
import { guerraOf } from "../core/guerra";
import { defensaOf } from "../core/defensa";
import { comercioOf } from "../core/comercio";
import { obrasOf } from "../core/systems/obras";
import { worldOf } from "../core/world";
import { TICKS_PER_DAY } from "../core/calendar";
import { FORMULA } from "../core/guerra/formula";

/** Horas de juego que se lo ve caminar antes de que llegue su carta. */
export const ENVIADO_CAMINO = (TICKS_PER_DAY / 24) * 8;

const pct = (ag: number) => Math.max(0, Math.min(100, Math.round((100 * (ag - FORMULA.aguanteRoto)) / (FORMULA.aguanteMax - FORMULA.aguanteRoto))));

export function guerraTres(sim: Sim): GuerraTres | undefined {
  const rel = guerraOf(sim);
  const def = defensaOf(sim);
  if (!rel && !def) return undefined;
  const now = sim.tick;
  const m = sim.map;
  const out: GuerraTres = { enviados: [], prendas: [], choque: null };
  if (rel) {
    const w = worldOf(sim);
    for (const v of rel.enviados) {
      const abierta = v.card >= 0 && sim.cards.some((k) => k.id === v.card);
      if (!abierta && (now < v.llega - ENVIADO_CAMINO || v.card >= 0)) continue;
      const a = destino(sim);
      if (!a) continue;
      const cl = w?.world.clans[v.c];
      let dx = cl && w ? Math.sign(cl.x - w.x) : 1, dy = cl && w ? Math.sign(cl.y - w.y) : 0;
      if (!dx && !dy) dx = 1;
      const de: [number, number] = [Math.max(0, Math.min(m.w - 1, (m.w >> 1) + dx * (m.w >> 1))), Math.max(0, Math.min(m.h - 1, (m.h >> 1) + dy * (m.h >> 1)))];
      const p = abierta ? 1 : Math.max(0, Math.min(1, (now - (v.llega - ENVIADO_CAMINO)) / ENVIADO_CAMINO));
      out.enviados.push({ clan: v.c, nombre: rel.nombre(v.c), de, a, p });
    }
    for (const p of rel.prendas) {
      if (p.nuestra) continue;
      const largo = Math.max(1, p.hasta - p.desde);
      out.prendas.push({ persona: p.persona, clan: p.c, mezcla: Math.max(0, Math.min(1, (now - p.desde) / largo)) });
    }
  }
  const cv = def?.choqueVivo;
  const h = cv ? def!.hostiles.find((x) => x.id === cv.h) : undefined;
  if (cv && h) {
    const P = m.w * m.h;
    const fr = cv.donde === "campo" ? h.frente : cv.boca;
    const ult = cv.golpes.filter((g) => g.lance === cv.lance);
    const golpes: ChoqueVista["golpes"] = ult.slice(-8).map((g) => ({
      a: g.a,
      bando: g.bando,
      grado: g.grado,
      nombre: g.bando === 0 && g.persona >= 0 ? (sim.names[g.persona] ?? "Alguien") : h.nombre,
      de: g.de,
    }));
    const clave = `${cv.h}:${cv.lance}:${cv.golpes.length}:${cv.caidos.length}:${cv.ag[0]}:${cv.ag[1]}:${h.grupo.n}`;
    out.choque = {
      clave,
      donde: cv.donde,
      lance: cv.lance,
      max: cv.max,
      ellos: { nombre: h.nombre, clan: h.bando.k === "clan" ? h.bando.clan & 7 : 7, n: h.grupo.n, bajas: h.bajas, bestia: h.bestia },
      aguante: [pct(cv.ag[0]), pct(cv.ag[1])],
      nos: cv.nos.slice(),
      caidos: cv.caidos.slice(),
      frente: fr >= 0 && fr < m.size ? [m.xOf(fr), m.yOf(fr), Math.floor(fr / P)] : [m.w >> 1, m.h >> 1, 0],
      golpes,
      causas: cv.causas.slice(0, 4),
    };
  }
  return out.enviados.length || out.prendas.length || out.choque ? out : undefined;
}

/** Adónde va el enviado: la piedra del trato, o junto al fuego de la colonia si está en la superficie. */
function destino(sim: Sim): [number, number] | null {
  const m = sim.map;
  const pi = comercioOf(sim)?.piedra;
  if (pi && m.zOf(pi.pos) === 0) return [m.xOf(pi.pos), m.yOf(pi.pos) + 1];
  const an = obrasOf(sim)?.ancla().pos ?? -1;
  if (an >= 0 && m.zOf(an) === 0) return [m.xOf(an) + 2, m.yOf(an)];
  return [m.w >> 1, m.h >> 1];
}
