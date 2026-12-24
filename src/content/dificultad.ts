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
  /**
   * "Magia y dioses" (MD0; docs/diseno.md, "Integración con lo existente", Dificultad, y "Lo desquiciado", punto 5).
   * Los usan MD1 a MD4; hasta entonces nada los lee.
   */
  /** Días de aviso antes de un castigo divino. */
  diosAvisoDias: number;
  /** % de la fuerza del castigo. */
  diosCastigoPct: number;
  /** % de lo rápido que se olvida una ofensa. */
  diosOlvidoPct: number;
  /** % de la frecuencia de señales, favores y avatares. */
  diosActosPct: number;
  /** ¿Una maldición puede pasar a los hijos (con su aviso al nacer)? */
  maldicionLinaje: boolean;
  /** % del riesgo de desborde de la magia. */
  desbordePct: number;
  /** Antojos del dios caprichoso por año. */
  antojosAnio: number;
  /**
   * Los avisos que la propuesta "un juego desquiciado" (docs/decisiones.md, no decidida) podría aflojar. Hoy todos
   * valen en los tres niveles (cimientos 16 y 18): si David la acepta, se cambia el valor aquí y no el código.
   *  - avisoCastigo: carta de aviso con sus días antes de un castigo (si no: el castigo puede llegar sin carta, solo
   *    con una ofensa pendiente que ya se veía en el panel).
   *  - cartaMaldicion: carta de la maldición en el momento (si no: el jugador se entera cuando la colonia lo ve).
   *  - cartaHondura: carta del riesgo de hondura antes de una orden arcana (si no: basta la barra de la ficha).
   *  - avisoLinaje: aviso al nacer un hijo con maldición de linaje.
   *  - desbordeMata: un desborde puede matar, con su causa después (si no: como mucho hiere).
   * La señal en el lugar antes de una muerte divina y el aviso en la tarjeta antes de una orden que ofende no son
   * parámetros: se mantienen siempre (recomendación del diseño).
   */
  avisoCastigo: boolean;
  cartaMaldicion: boolean;
  cartaHondura: boolean;
  avisoLinaje: boolean;
  desbordeMata: boolean;
  /**
   * Enfermería (contrato EZ0; docs/diseno.md, "Cómo esto habilita la muerte", y pregunta abierta 17): ¿la herida de
   * muerte mata a quien nadie atendió a tiempo? Calmo nunca; caótico sí; clásico APAGADO hasta que David responda la
   * pregunta 17 (si dice que sí, se cambia aquí y no el código). Lo lee E3; hoy nada (y `ENFERMERIA_NULA` no mata).
   */
  muerteDesatencion: boolean;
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
    diosAvisoDias: 5,
    diosCastigoPct: 50,
    diosOlvidoPct: 200,
    diosActosPct: 80,
    maldicionLinaje: false,
    desbordePct: 50,
    antojosAnio: 1,
    avisoCastigo: true,
    cartaMaldicion: true,
    cartaHondura: true,
    avisoLinaje: true,
    desbordeMata: false,
    muerteDesatencion: false,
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
    diosAvisoDias: 3,
    diosCastigoPct: 100,
    diosOlvidoPct: 100,
    diosActosPct: 100,
    maldicionLinaje: false,
    desbordePct: 100,
    antojosAnio: 1,
    avisoCastigo: true,
    cartaMaldicion: true,
    cartaHondura: true,
    avisoLinaje: true,
    desbordeMata: false,
    muerteDesatencion: false,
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
    diosAvisoDias: 2,
    diosCastigoPct: 130,
    diosOlvidoPct: 70,
    diosActosPct: 160,
    maldicionLinaje: true,
    desbordePct: 200,
    antojosAnio: 2,
    avisoCastigo: true,
    cartaMaldicion: true,
    cartaHondura: true,
    avisoLinaje: true,
    desbordeMata: false,
    muerteDesatencion: true,
  },
];

export const DIFICULTAD_POR_DEFECTO: DificultadId = "clasico";

export function dificultadDe(id: string | undefined): Dificultad {
  return DIFICULTADES.find((d) => d.id === id) ?? DIFICULTADES.find((d) => d.id === DIFICULTAD_POR_DEFECTO)!;
}
