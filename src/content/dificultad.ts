/**
 * Fase 8: los niveles de dificultad (docs/diseno.md, "Fase 8: mundo exterior y director", regla 7; decisión "Fase 8:
 * mundo exterior, rumores, huestes y dificultad"). Se eligen al crear la partida y se guardan con ella (bloque
 * "exterior"). Clásico es exactamente lo de antes: el ritmo y la dureza por defecto del director.
 * Solo datos: lo importan el núcleo (worker) y la pantalla de elegir lugar (world-ui.ts, que se carga con import()).
 */
export type DificultadId = "calmo" | "clasico" | "caotico";

export interface Dificultad {
  id: DificultadId;
  nombre: string;
  icono: string;
  /** Una línea para la pantalla de nueva partida. */
  lema: string;
  /** Ritmo y dureza del director (ids de src/content/director.ts). */
  ritmo: string;
  dureza: string;
  /** % de la probabilidad de las guerras, pestes y hambrunas de fuera. */
  mundoPct: number;
  /** % de la probabilidad de que una hueste con motivo se ponga en marcha. */
  huestePct: number;
  /** ¿La codicia basta para una hueste? (si no, solo el agravio). */
  codicia: boolean;
  /** Días de marcha de la hueste por celda del mundo. */
  diasPorCelda: number;
  /** % de la piedra y el mineral que se llevan si no se les da nada. */
  tomaPct: number;
  /** ¿Quien les cierra el paso puede quedar herido (leve)? */
  hiere: boolean;
  /** Puntos que se restan a la fidelidad de los rumores. */
  rumorMenos: number;
  /** % del camino que queda recordado al olvidarse un saber (0: se pierde del todo; 50: semi-recordado). */
  saberPiso: number;
}

export const DIFICULTADES: readonly Dificultad[] = [
  {
    id: "calmo",
    nombre: "Calmo",
    icono: "🌿",
    lema: "Golpes espaciados; solo vienen por un agravio y lo olvidado queda a medias.",
    ritmo: "madre_musgo",
    dureza: "refugio",
    mundoPct: 50,
    huestePct: 60,
    codicia: false,
    diasPorCelda: 3,
    tomaPct: 20,
    hiere: false,
    rumorMenos: 0,
    saberPiso: 50,
  },
  {
    id: "clasico",
    nombre: "Clásico",
    icono: "⚒",
    lema: "Duro pero justo: golpe y respiro. Lo pensado para el juego.",
    ritmo: "viejo_martillo",
    dureza: "cronica",
    mundoPct: 100,
    huestePct: 100,
    codicia: true,
    diasPorCelda: 2,
    tomaPct: 33,
    hiere: false,
    rumorMenos: 0,
    saberPiso: 0,
  },
  {
    id: "caotico",
    nombre: "Caótico",
    icono: "🎲",
    lema: "Sin ciclo: el mundo se revuelve, los rumores mienten más y nadie avisa dos veces.",
    ritmo: "hueso_loco",
    dureza: "leyenda",
    mundoPct: 160,
    huestePct: 160,
    codicia: true,
    diasPorCelda: 2,
    tomaPct: 50,
    hiere: true,
    rumorMenos: 10,
    saberPiso: 0,
  },
];

export const DIFICULTAD_POR_DEFECTO: DificultadId = "clasico";

export function dificultadDe(id: string | undefined): Dificultad {
  return DIFICULTADES.find((d) => d.id === id) ?? DIFICULTADES.find((d) => d.id === DIFICULTAD_POR_DEFECTO)!;
}
