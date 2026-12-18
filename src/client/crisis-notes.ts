/**
 * Lo que pesa cada opción de una crisis de la transición (REV5-07): una línea corta debajo de la opción con su efecto
 * sobre los medidores y los días ("🔥 −10 energía · 15 días"), sacada de MODIFICADORES (src/content/eras.ts), y un
 * aviso si dejaría un medidor bajo el umbral ("⚠ la energía quedaría en 53/60"). Pura: la usa el worker al armar la
 * carta (UICard.optionNotes) y se prueba en Node.
 */
import { EVENTOS_ERAS, MODIFICADORES } from "../content/eras";
import type { Medidor, MedidorView } from "../core/saber/api";

const ICON: Record<Medidor, string> = { energia: "🔥", poblacion: "👥", conocimiento: "💭", instituciones: "⚖", estabilidad: "🛡" };
const NAME: Record<Medidor, string> = { energia: "energía", poblacion: "población", conocimiento: "conocimiento", instituciones: "instituciones", estabilidad: "estabilidad" };

const signed = (v: number) => `${v > 0 ? "+" : "−"}${Math.abs(Math.round(v))}`;

/**
 * Notas de las opciones de la carta `source` (id de la plantilla de crisis), o undefined si no es una crisis de la era.
 * `meters`: los medidores de ahora, para el aviso de umbral (sin ellos, solo el efecto).
 */
export function crisisOptionNotes(source: string | undefined, nOptions: number, meters?: readonly MedidorView[]): string[] | undefined {
  if (!source) return undefined;
  const t = EVENTOS_ERAS.find((e) => e.id === source);
  if (!t?.opciones || t.opciones.length !== nOptions) return undefined;
  return t.opciones.map((o) => {
    const parts: string[] = [];
    const mood: string[] = [];
    const warn: string[] = [];
    for (const e of o.efectos ?? []) {
      if (e.tipo === "bandera" && e.valor !== false) {
        // Los medidores de una misma decisión comparten los días: "🔥 +8 energía, 🛡 −4 estabilidad · 15 días".
        const same: string[] = [];
        for (const m of MODIFICADORES) {
          if (m.bandera !== e.nombre) continue;
          same.push(`${ICON[m.medidor]} ${signed(m.valor)} ${NAME[m.medidor]}`);
          const now = meters?.find((x) => x.id === m.medidor);
          if (now && m.valor < 0 && now.value + m.valor < now.threshold)
            warn.push(`⚠ ${NAME[m.medidor]} quedaría en ${Math.max(0, Math.round(now.value + m.valor))}/${now.threshold}`);
        }
        if (same.length) parts.push(`${same.join(", ")}${e.dias ? ` · ${e.dias} días` : ""}`);
      } else if (e.tipo === "animo" && e.valor) {
        mood.push(`${e.valor > 0 ? "🙂" : "😞"} ánimo ${signed(e.valor)}${e.dias ? ` · ${e.dias} días` : ""}`);
      }
    }
    return [...parts, ...mood, ...warn].join(" · ");
  });
}
