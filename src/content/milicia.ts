/**
 * La guerra, "Organizar en paz" (decisión en `docs/decisiones.md`; diseño "La guerra", lista "Lo que podrás
 * organizar"). Números y textos de la milicia en paz (`src/core/milicia/`): el papel de cada escuadra, lo que practican,
 * dónde esperan, cómo se paran y pelean, cuándo vuelven, quién cuida y quién se queda, y quién va con quién. Todo parte
 * con lo que ponen los cabos (−1 en cada ajuste); el jugador cambia solo lo que le importa. Los marcados [M] son
 * puntos de partida, ajustados con `scripts/medir-batalla.ts`.
 */

/** Lo que practica una escuadra (−1: lo de siempre, pelear; la guardia gana Combate como antes). */
export const enum Practica {
  Cerrar = 0,
  Tirar = 1,
  Relevo = 2,
  Callados = 3,
}
/** Dónde esperan mientras hay una amenaza a la vista. */
export const enum Espera {
  Reserva = 0,
  Puesto = 1,
  Ronda = 2,
}
/** Campos de la orden `{type:"defensa", act:"mil", n: escuadra, p: campo, pos: valor}`. */
export const enum CampoMil {
  Papel = 0,
  Practica = 1,
  Espera = 2,
  Forma = 3,
  Modo = 4,
  Sigue = 5,
  Vuelve = 6,
  /** `pos`: la persona; `n`: la escuadra adonde va (−1: se queda en casa). */
  Pasa = 7,
  /** `pos`: 0 adentro (como siempre), 1 al fondo. */
  Ninos = 8,
  /** Devuelve todos los ajustes de la escuadra `n` a lo de su cabo. */
  Cabo = 9,
}

export const MILICIA = {
  /** Horas por día que se lleva la práctica elegida (se suman a las de la guardia, si practica). [M] */
  practicaHoras: 2,
  /** Días de práctica (con la mitad de la escuadra presente) para llegar a cada grado 1, 2 y 3. [M] */
  gradoDias: [6, 16, 32] as readonly number[],
  /** Cada tantos días, lo que no se practica pierde un día de lo ganado. */
  olvidoDias: 10,
  /** Por grado: cerrar la fila suma defensa por compañero pegado (% del golpe), tirar juntos suma a la honda (%),
   *  relevarse sube el piso del aliento (%) y andar callados agranda la sorpresa (ánimo de ellos). [M] */
  cerrarPct: 4,
  tirarPct: 10,
  relevoPct: 6,
  calladosPct: 10,
  /** Quién va con quién: ánimo que suma cada lazo (pareja, familia, amistad) dentro de la escuadra, hasta el tope; y lo
   *  que pierde la escuadra por cada lazo de quien cae. [M] */
  lazoSosten: 3,
  lazoSostenMax: 12,
  lazoDuele: 5,
  /** Zapadores: frente a la puerta, tapan el daño con su fuerza × este % (se resta de lo que se junta). [M] */
  zapaPct: 40,
  /** Cuidadores en pie: cada caído nuestro le cuesta a su escuadra este % del ánimo de siempre. [M] */
  cuidaPct: 60,
  /** Ronda: radio (casillas) del anillo que recorren arriba alrededor de la boca, con cuatro puntos. */
  rondaRadio: 6,
  /** Hasta cuántas escuadras y de cuántos (lo mismo que en la batalla). */
  escuadras: 5,
  tamMax: 8,
} as const;

export const MILICIA_TX = {
  titulo: "Escuadras",
  ayuda: "Lo puso el cabo salvo lo que cambies tú. Toca un ajuste para pasar al siguiente.",
  sinGuardia: "Nadie hace guardia todavía: con más adultos, más guardia o «Armar a todos», los cabos arman escuadras.",
  escuadra: (cabo: string) => `Escuadra de ${cabo}`,
  /** Papeles: los cuatro de la batalla más zapadores y cuidadores (mismo orden que `Papel`). */
  papel: ["Escudos", "Lanzas", "Honderos", "Golpe", "Zapadores", "Cuidadores"] as readonly string[],
  papelIcono: ["🛡", "🔱", "🪨", "🪓", "⛏", "🩹"] as readonly string[],
  papelQue: [
    "Fila cerrada al frente; toman rodela.",
    "Pinchan desde la segunda fila; toman lanza.",
    "Tiran piedras de lejos; toman honda.",
    "Cargan sueltos y pegan fuerte; toman maza.",
    "Tapan la puerta mientras la golpean; toman maza.",
    "Se quedan atrás y sacan a los caídos: cada caído duele menos.",
  ] as readonly string[],
  practica: ["Cerrar la fila", "Tirar juntos", "Relevarse", "Andar callados"] as readonly string[],
  practicaQue: [
    "Cada grado, la fila cerrada para más golpes.",
    "Cada grado, las piedras dan más.",
    "Cada grado, se cansan menos al pelear.",
    "Cada grado, salir de donde esperan asusta más.",
  ] as readonly string[],
  practicaSiempre: "Lo de siempre: pelear",
  espera: ["En reserva, trabajando", "De puesto en la boca", "De ronda arriba"] as readonly string[],
  esperaQue: [
    "Siguen con su trabajo hasta que haga falta.",
    "Con una hueste a la vista, esperan al pie de la boca (no trabajan).",
    "Con una hueste a la vista, dan vueltas arriba: espantan a los que miran (no trabajan).",
  ] as readonly string[],
  forma: ["Suelta", "Fila cerrada"] as readonly string[],
  modo: ["Aguantan", "Empujan", "Hostigan"] as readonly string[],
  modoCabo: "Según la pelea",
  sigue: ["No persiguen", "Persiguen al que huye"] as readonly string[],
  sigueQue: "Persiguiendo caen más de ellos, pero la fila se desarma.",
  vuelve: (pct: number) => (pct >= 100 ? "Hasta romperse" : pct >= 50 ? "Con la mitad caída" : "Con un cuarto caído"),
  ninos: ["Los niños, adentro (como siempre)", "Los niños, al fondo"] as readonly string[],
  ninosQue: [
    "Bajan a la zona Adentro o al pie de la boca.",
    "Lo más lejos de las bocas: a salvo de la pelea, pero ya no frenan a los que cavan.",
  ] as readonly string[],
  cabo: "(cabo)",
  aLoDelCabo: "↺ Lo del cabo",
  grado: (g: number) => ["sin práctica", "algo", "bien", "muy bien"][Math.max(0, Math.min(3, g))],
  lazos: (n: number) => (n === 1 ? "1 lazo" : `${n} lazos`),
  lazosQue: "Amigos y parientes juntos se sostienen, pero si cae uno, les duele a todos.",
  pasaA: (n: number) => `→ ${n + 1}`,
  pasaCasa: "→ casa",
  quedan: "Se quedan en casa",
  quedanQue: "No salen al campo; si entran a la casa, pelean.",
  vuelveEsc: "→ escuadra",
  costo: (horas: number, gente: number) =>
    horas > 0 ? `La práctica se lleva unas ${horas} horas de trabajo por día (${gente === 1 ? "1 persona" : `${gente} personas`}).` : "Sin práctica propia: solo la de la guardia.",
  // Barra y carta (en pasado, con su causa).
  practicaron: (q: string, que: string, g: number) => `La escuadra de ${q} ya practica ${que.toLowerCase()}: ${["", "algo", "bien", "muy bien"][g]}.`,
  descanso: (que: string) => `Practica con su escuadra: ${que.toLowerCase()}`,
  dePuesto: "De puesto en la boca",
  deRonda: "De ronda arriba",
  sinHondas: "No tienen hondas: los cabos los dejan como escudos hasta que la mitad lleve una.",
  ninosFondo: "Los niños bajaron al fondo, lejos de las bocas.",
} as const;

/** El modo que pone el jugador, en el orden de `Modo` (aguantar, empujar, hostigar). */
export const MODOS_MIL = 3;
