/**
 * Lo que viaja de la crónica a la pantalla (fase 6). Corre en el worker (y con `?demo=cronica`, en el worker de la
 * partida de ejemplo, cronica-demo.worker.ts). Todo bajo pedido: nada de la crónica va en la foto. Las páginas se
 * cortan en MAX_LIMIT y el relato no se rearma si la `version` de la crónica no cambió.
 */
import { HechoTipo, type ConsultaHechos, type CronicaApi } from "../core/cronica/api";
import type { CronicaReq, FromSim } from "../core/protocol";
import { MAX_LIMIT } from "./cronica-ui";

/** Ajusta una consulta que llega de la pantalla: límites y desplazamiento acotados, sin campos raros. */
export function sanitize(q: ConsultaHechos | undefined): ConsultaHechos {
  const o: ConsultaHechos = {};
  if (!q || typeof q !== "object") return { limit: 25, offset: 0 };
  if (Number.isInteger(q.person)) o.person = q.person;
  if (Array.isArray(q.kinds)) o.kinds = q.kinds.filter((k) => Number.isInteger(k) && k >= 0 && k <= HechoTipo.Otro);
  if (Number.isFinite(q.fromTick)) o.fromTick = q.fromTick;
  if (Number.isFinite(q.toTick)) o.toTick = q.toTick;
  if (q.minImportance === 2 || q.minImportance === 3) o.minImportance = q.minImportance;
  // REV6-05: fin de la partida y resumen al volver piden la selección del núcleo (lo más significativo, sin repetir).
  if (q.seleccion === "fin" || q.seleccion === "resumen") o.seleccion = q.seleccion;
  // Varias ciudades: solo los hechos de una (0 = la principal).
  if (Number.isInteger(q.city) && q.city! >= 0) o.city = q.city;
  if (typeof q.prefijo === "string" && q.prefijo.length <= 32) o.prefijo = q.prefijo;
  o.order = q.order === "cronologico" ? "cronologico" : "nuevos";
  o.limit = Math.max(1, Math.min(MAX_LIMIT, Number.isFinite(q.limit) ? Math.floor(q.limit!) : 25));
  o.offset = Math.max(0, Number.isFinite(q.offset) ? Math.floor(q.offset!) : 0);
  return o;
}

/**
 * Responde un pedido de la pantalla. Un pedido con `v` igual a la versión actual (la pantalla ya lo tiene) no se
 * responde (null): así el lector abierto puede preguntar cada tanto sin que se rearme nada.
 */
export function answerCronica(api: CronicaApi, msg: CronicaReq): FromSim | null {
  const v = api.version();
  // AUD6-12: el relato y las leyendas solo se rearman si cambió algo legible (no con cada hecho menor).
  const vRelato = api.notableVersion?.() ?? v;
  switch (msg.type) {
    case "cronica": {
      const q = sanitize(msg.q);
      if (msg.v === v && (q.offset ?? 0) === 0) return null;
      return { type: "cronica", q, facts: api.facts(q), total: api.count(q), v, tag: msg.tag };
    }
    case "relato": {
      if (msg.v === vRelato) return null;
      const chapters = api.chapters();
      const want = msg.chapter === null ? null : msg.chapter < 0 ? (chapters[chapters.length - 1]?.id ?? null) : msg.chapter;
      const view = want !== null && chapters.some((c) => c.id === want) ? api.relato(want) : null;
      return { type: "relato", view, chapters, v: vRelato };
    }
    case "biografia":
      if (!Number.isInteger(msg.person)) return null;
      if (msg.v === v) return null;
      return { type: "biografia", person: msg.person, view: api.biography(msg.person), v };
    case "mitos":
      if (msg.v === vRelato) return null;
      return { type: "mitos", list: api.myths(), v: vRelato };
  }
}
