/**
 * Textos de la hoja "Lo que falta" (autonomía, tramo 4; systems/autonomia.ts arma la vista, src/client/falta-ui.ts la
 * dibuja). Decisión "Autonomía, tramo 4" en docs/decisiones.md. Una línea por cosa: la causa ≤ 80, lo que hacen ≤ 80.
 */
import type { FilaId } from "../core/systems/cava";

export const FALTA_TITULO = "Lo que falta";

/** Ícono, nombre de la fila y cómo se nombra en el pie ("Camas, agua y defensa: bien"). */
export const FILA: Readonly<Record<FilaId, { icono: string; nombre: string; bien: string }>> = {
  comer: { icono: "🍄", nombre: "Comer", bien: "comida" },
  beber: { icono: "💧", nombre: "Beber", bien: "agua" },
  dormir: { icono: "🛏", nombre: "Dormir", bien: "camas" },
  piedra: { icono: "🪨", nombre: "Materiales", bien: "piedra" },
  defensa: { icono: "🛡", nombre: "Defensa", bien: "defensa" },
  crecer: { icono: "⛏", nombre: "Crecer", bien: "lugar para crecer" },
  cuidar: { icono: "🕯", nombre: "Cuidar", bien: "heridos y muertos" },
  // Autonomía, tramo 6: la obra larga (no entra en el pie "…: bien": no es una necesidad).
  obra: { icono: "🧱", nombre: "Obra larga", bien: "obra larga" },
  // Salas equipadas, parte 1 (systems/salas.ts): equipar las salas cavadas (no entra en el pie: no es una necesidad).
  equipar: { icono: "🪑", nombre: "Equipar", bien: "salas equipadas" },
};

const nivel = (z: number) => (z === 0 ? "la superficie" : `el nivel −${z}`);
const s = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export const FALTA = {
  causa: {
    obra: "Lo que sobra de manos, en la obra que eligieron esta estación",
    comida: (dias: number, meta: number) => `Hay para ${s(dias, "día", "días")} (quieren ${meta})`,
    huertos: (rinde: number, vivos: number) => `Los huertos dan ${rinde.toFixed(1).replace(".", ",")} al día en invierno y son ${vivos}`,
    comidaBien: (dias: number) => `Hay para ${s(dias, "día", "días")}`,
    piedra: (hay: number, falta: number) => `Piedra: ${hay} de ${falta}`,
    sinCama: (n: number) => `${s(n, "duerme", "duermen")} sin cama`,
    sed: (n: number, vivos: number) => `${n} de ${vivos} tienen sed`,
    amenaza: (quien: string) => `Se sabe de ${quien}`,
  },
  hacen: {
    cavan: (el: string, z: number, h: number, t: number) => `Cavan ${el} en ${nivel(z)} (${h} de ${t})`,
    bajan: (z: number) => `Bajan al nivel −${z + 1}`,
    juntan: "Juntan, cazan o pescan",
    columnas: (h: number, t: number) => `Levantan las columnas (${h} de ${t})`,
    manana: (el: string) => `Mañana empiezan ${el}`,
    quieta: (el: string, h: number, t: number) => `Quedó así: ${el} (${h} de ${t})`,
    jergones: (n: number) => `Tienden ${s(n, "cama", "camas")}`,
    mas: (n: number) => ` y ${n} más`,
    defensa: "Preparan la defensa solos",
    obra: (nombre: string, etapa: string, pct: number) => `${nombre}: ${etapa} (${pct} %)`,
  },
  nota: {
    mucho: "Con «Hacen mucho» lo hacen solos.",
    agua: "El camino al agua lo abres tú (💧 en Pendientes).",
    defensa: "Defenderse lo hacen siempre solos; la guardia tiene su propio ajuste.",
    parada: "Parada: queda como está hasta que la sueltes.",
    nadie: "Nadie trabaja en esto ahora.",
  },
  manos: (n: number) => s(n, "mano", "manos"),
  bien: "bien",
  todoBien: "No falta nada.",
  boton: { ver: "Ver", primero: "Primero", parar: "Parar", soltar: "Soltar" },
  toast: {
    parar: (f: string) => `${f}: parada. Lo que ya hicieron queda.`,
    soltar: (f: string) => `${f}: siguen donde quedó.`,
    primero: (f: string) => `${f}: va primero.`,
  },
};
