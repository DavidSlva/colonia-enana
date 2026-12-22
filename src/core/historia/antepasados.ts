/**
 * Fase 8d: el relato de los antepasados en la tradición oral (ficha V8D-3). La 8a lo dejó fuera porque sumarlo el día 0
 * movía el azar de la tradición; aquí entra como relato "de antes" (`Story.a`), con id 0 y su propio flujo de azar
 * (`sim.stream("antepasados")`, ver lore/index.ts `relatoAntiguo`), así que el azar de los demás relatos no cambia.
 *
 * Lo llama HistoriaModule.alEmpezar (partida nueva con mundo, tick 0) si el propio pueblo se acabó.
 */
import type { Sim } from "../sim";
import { loreOf } from "../lore";
import { CAUSA_TEXTO, ANTES } from "../../content/historia";
import { RELATO_ANTEPASADOS, TONO_ANTEPASADOS } from "../../content/figuras";
import { puebloPropio, type HistoriaPrevia } from "./api";
import { hechoDe } from "./figuras";

/** Fidelidad con que lo saben los fundadores: ya pasó por muchas bocas (etapa "exagerado"). */
export const FIDELIDAD_ANTEPASADOS = 70;

/** El texto del relato (fiel), con la figura más notable del propio pueblo y su último lugar. */
export function textoAntepasados(h: HistoriaPrevia): { titulo: string; texto: string; mito: string; tono: "orgullo" | "pena" } | null {
  const propio = puebloPropio(h);
  if (!propio || propio.cae === null) return null;
  const figs = h.figuras.filter((f) => f.pueblo === propio.id && f.epiteto).sort((a, b) => b.muere - a.muere || a.id - b.id);
  const jefe = h.figuras.filter((f) => f.pueblo === propio.id && f.papel === "jefe").sort((a, b) => b.muere - a.muere || a.id - b.id);
  const f = figs[0] ?? jefe[0];
  let figura: string | null = null;
  if (f) {
    const hecho = hechoDe(h, f);
    figura = `${f.nombre}${f.epiteto ? `, ${f.epiteto}` : ""}${hecho ? `, que ${hecho}` : ""}`;
  }
  const ultimo = h.sitios.filter((s) => s.pueblo === propio.id).sort((a, b) => (b.cae ?? 0) - (a.cae ?? 0) || b.id - a.id)[0];
  return {
    titulo: ANTES.relatoTitulo(propio.nombre),
    texto: RELATO_ANTEPASADOS.texto(propio.nombre, figura, -propio.cae, CAUSA_TEXTO[propio.causa ?? "abandono"], ultimo ? ultimo.nombre : null),
    mito: ANTES.relatoMito(propio.nombre).replace(/^Dicen que /, "").replace(/\.$/, ""),
    tono: TONO_ANTEPASADOS(propio.causa),
  };
}

/** Suma el relato de los antepasados a la tradición (si hay tradición y el propio pueblo se acabó). */
export function sumarRelatoAntepasados(sim: Sim, h: HistoriaPrevia): boolean {
  const lore = loreOf(sim);
  const t = textoAntepasados(h);
  if (!lore || !t) return false;
  return !!lore.relatoAntiguo({ e: "antepasados", x: t.texto, ti: t.titulo, tono: t.tono, fid: FIDELIDAD_ANTEPASADOS, my: t.mito });
}
