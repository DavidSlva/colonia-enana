// Lo del saber que la pantalla necesita al arrancar (botón Saber, Pendientes, avisos, Libro de inventos): queda en
// el bundle principal. El panel del saber (saber-ui.ts, que lo reexporta) se carga con import().
import type { Dominio } from "../core/saber/api";
import type { SaberData, SaberUI, PendingItem } from "../core/protocol";

/** Estados del contrato (SaberEstado es `const enum` en el núcleo; aquí sus valores). */
export const SABIDO = 2;
export const OLVIDADO = 3;

/** Dominio: ícono + palabra (se distingue sin color). */
export const DOMINIO: Record<Dominio, { icon: string; label: string }> = {
  subsistencia: { icon: "🌾", label: "Subsistencia" },
  materiales: { icon: "🪨", label: "Materiales" },
  energia: { icon: "🔥", label: "Energía" },
  construccion: { icon: "🧱", label: "Construcción" },
  salud: { icon: "🌿", label: "Salud" },
  transporte: { icon: "🛷", label: "Transporte" },
  guerra: { icon: "🗡", label: "Guerra" },
  instituciones: { icon: "⚖", label: "Instituciones" },
  pensamiento: { icon: "💭", label: "Pensamiento" },
  arcano: { icon: "✶", label: "Lo arcano" },
};
const count = (s: SaberUI) => (s.carrierCount ?? s.carriers.length) + (s.learnerCount ?? s.learners.length);

/** Lo sabido, de lo más frágil a lo más seguro (a igual riesgo, menos portadores primero), y lo olvidado aparte. */
export function sortKnown(known: readonly SaberUI[]): { sabido: SaberUI[]; olvidado: SaberUI[] } {
  const sabido = known
    .filter((s) => s.state !== OLVIDADO)
    .sort((a, b) => b.risk - a.risk || count(a) - count(b) || a.name.localeCompare(b.name));
  const olvidado = known.filter((s) => s.state === OLVIDADO).sort((a, b) => a.name.localeCompare(b.name));
  return { sabido, olvidado };
}

/** Frase del riesgo: la del núcleo, o una armada con los portadores ("Solo lo sabe Hilda."). */
export function riskPhrase(s: SaberUI): string {
  if (s.riskText) return s.riskText;
  const n = s.carrierCount ?? s.carriers.length;
  if (n === 0) return "Nadie lo domina: se perderá si nadie lo aprende.";
  if (n === 1) return `Solo lo sabe ${s.carriers[0].name}.`;
  if (s.risk === 1) return `Lo saben ${s.carriers.map((c) => c.name).join(" y ")}.`;
  return `Lo saben ${n} enanos.`;
}

/** ¿Hay novedades que ya salieron y el jugador no vio? (`visto`: el tick de la última que vio). */
export function novedadesSinVer(data: SaberData | null, visto: number): boolean {
  return !!data?.novedades?.some((n) => !n.espera && n.tick > visto);
}

/** El tick de la novedad más nueva que ya salió (para marcarlas vistas al abrir el panel). */
export function novedadMasNueva(data: SaberData | null): number {
  let t = -1;
  for (const n of data?.novedades ?? []) if (!n.espera) t = Math.max(t, n.tick);
  return t;
}

/** Número y tono del botón Saber: saberes en peligro (rojo) o líneas sin nadie (ámbar). */
export function saberBadge(data: SaberData | null): { n: number; tone: "" | "warn" | "danger" } {
  if (!data) return { n: 0, tone: "" };
  const danger = data.known.filter((s) => s.state !== OLVIDADO && s.risk === 2).length;
  if (danger) return { n: danger, tone: "danger" };
  const idle = data.lines.filter((l) => !l.assigned).length;
  return idle ? { n: idle, tone: "warn" } : { n: 0, tone: "" };
}

/** Las ideas sin nadie no van a Pendientes antes de este día: los primeros días mandan la llegada y el encargo (REV5-14). */
export const SABER_IDLE_FROM_DAY = 10;

/** Avisos para Pendientes: un saber en peligro (rango 6) y líneas sin nadie asignado (rango 7, desde el día 10). */
export function saberPending(data: SaberData | null, day?: number): PendingItem[] {
  if (!data) return [];
  const out: PendingItem[] = [];
  const danger = sortKnown(data.known).sabido.filter((s) => s.risk === 2);
  if (danger.length === 1) out.push({ rank: 6, key: `sp:${danger[0].id}`, icon: "🕯", text: `${danger[0].name}: ${riskPhrase(danger[0])}`, action: { kind: "saber" } });
  else if (danger.length > 1) out.push({ rank: 6, key: "sp", icon: "🕯", text: `${danger.length} saberes en peligro de perderse`, action: { kind: "saber" } });
  const idle = day !== undefined && day < SABER_IDLE_FROM_DAY ? [] : data.lines.filter((l) => !l.assigned);
  if (idle.length === 1) out.push({ rank: 7, key: `sl:${idle[0].id}`, icon: "💭", text: `Nadie indaga «${idle[0].name}»`, action: { kind: "saber", line: idle[0].id } });
  else if (idle.length > 1) out.push({ rank: 7, key: "sl", icon: "💭", text: `${idle.length} ideas sin nadie que las indague`, action: { kind: "saber" } });
  return out;
}

/** Cambios para avisar al jugador: descubrimientos nuevos y saberes perdidos (por id, entre dos vistas). */
export function saberChanges(prev: SaberData | null, next: SaberData | null): { found: SaberUI[]; lost: SaberUI[] } {
  if (!prev || !next) return { found: [], lost: [] };
  const before = new Map(prev.known.map((s) => [s.id, s.state]));
  const found: SaberUI[] = [];
  const lost: SaberUI[] = [];
  for (const s of next.known) {
    const was = before.get(s.id);
    if (s.state === SABIDO && was !== SABIDO) found.push(s);
    else if (s.state === OLVIDADO && was === SABIDO) lost.push(s);
  }
  return { found, lost };
}

/** Líneas que el jugador todavía no vio en el panel (las nuevas no van al registro: se marcan aquí). */
export function unseenLines(data: SaberData | null, seen: ReadonlySet<string>): string[] {
  return data ? data.lines.filter((l) => !seen.has(l.id)).map((l) => l.id) : [];
}
