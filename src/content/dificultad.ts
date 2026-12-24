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
   * Fase 8e (criaturas, C0; docs/diseno.md "Criaturas fantásticas", Integración → Dificultad). % de lo que hacen las
   * Grandes: más despiertas a la vez, apetitos y crías más seguido (calmo: duermen el doble).
   */
  bestiasPct: number;
  /** % de los días mínimos de la escalera de avisos; nunca baja de ESCALERA_PCT_MIN (criaturas/api.ts). */
  escaleraPct: number;
  /** ¿Una Grande puede matar en el acto? (calmo: no; deja heridos graves con fiebre). */
  grandeMata: boolean;
  /**
   * Escalones de la escalera de una Grande que usa esta dificultad (sin él, los cinco). Puerta abierta para la
   * propuesta "un juego desquiciado" (sin decidir): hoy `escalonesDe` exige los cinco.
   */
  escalera?: readonly import("../core/criaturas/api").Escalon[];
  /**
   * Enfermería (contrato EZ0; docs/diseno.md, "Cómo esto habilita la muerte", y pregunta abierta 17): ¿la herida de
   * muerte mata a quien nadie atendió a tiempo? Calmo nunca; caótico sí; clásico estuvo apagado hasta la pregunta 17.
   * David la contestó el 2026-12-24 ("Normal, deberian ser 24"): clásico ENCENDIDO, con 24 horas de aviso
   * (`muerteAvisoMin`). Lo lee E3 (`enfermeria/muerte.ts`): donde está apagado (calmo), la herida de muerte no mata ni entra en el tramo
   * "muerte" del triage (todo como antes); `ENFERMERIA_NULA` nunca mata.
   */
  muerteDesatencion: boolean;
  /**
   * Tramo E3 (src/core/enfermeria/muerte.ts; "Cómo esto habilita la muerte"). Horas que tienen que pasar como mínimo
   * desde el golpe (con su carta) antes de que una herida de muerte pueda matar (clásico 24: David, 2026-12-24, "Normal,
   * deberian ser 24"; `herida()` de guerra/formula.ts sube el plazo de la 9b/9d/C4 a este mínimo) y nunca se muere antes (tampoco "en el acto"): el aviso deja tiempo para salvarlo o despedirlo (cimiento 16).
   */
  muerteAvisoMin: number;
  /** E3: ¿un corte grave que nadie apretó en 2 horas pasa a herida de muerte (con su carta y su plazo)? Solo caótico. */
  desangra: boolean;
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
    bestiasPct: 50,
    escaleraPct: 150,
    grandeMata: false,
    muerteDesatencion: false,
    muerteAvisoMin: 24,
    desangra: false,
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
    bestiasPct: 100,
    escaleraPct: 100,
    grandeMata: true,
    muerteDesatencion: true, // pregunta 17, David (2026-12-24): "Normal, deberian ser 24"
    muerteAvisoMin: 24,
    desangra: false,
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
    bestiasPct: 200,
    escaleraPct: 100,
    grandeMata: true,
    muerteDesatencion: true,
    muerteAvisoMin: 6,
    desangra: true,
  },
];

export const DIFICULTAD_POR_DEFECTO: DificultadId = "clasico";

export function dificultadDe(id: string | undefined): Dificultad {
  return DIFICULTADES.find((d) => d.id === id) ?? DIFICULTADES.find((d) => d.id === DIFICULTAD_POR_DEFECTO)!;
}

/**
 * Fase 9a (src/core/guerra): los avisos y frenos de la guerra por dificultad (tabla "La dificultad" de la fase 9 en
 * docs/diseno.md). Todo número que avisa o frena está aquí para poder aflojarlo después sin reescribir el sistema (la
 * propuesta "un juego desquiciado" de docs/decisiones.md no está decidida: estos son los valores del diseño).
 */
export interface GuerraDificultad {
  /** % con que suben las ganas cada día hacia su meta (calmo: a la mitad). */
  subePct: number;
  /** % con que pesan la codicia y la ocasión en la meta (calmo casi nada; caótico el doble). */
  codiciaPct: number;
  ocasionPct: number;
  /** % con que crece el peso de la guerra (calmo rápido: paces pronto; caótico lento: guerras largas). */
  pesoPct: number;
  /** Días de juego entre "afilan hachas" y el primer golpe, como mínimo (también en DIAS_AVISO_MIN de guerra/api.ts). */
  avisoDias: number;
  /** ¿El clan sin lengua común ni trato llega sin enviado (solo con los 3 días de la hueste de la 8c)? */
  mudoSinEnviado: boolean;
  /** Días que espera la carta del enviado (la del juego elige sola a los 2 días; el clan declara si nadie responde). */
  esperaEnviado: number;
  /** Días como mínimo entre dos cartas de "recelo" del mismo clan. */
  receloCada: number;
}

export const GUERRA_POR_DIFICULTAD: Readonly<Record<DificultadId, GuerraDificultad>> = {
  calmo: { subePct: 50, codiciaPct: 25, ocasionPct: 50, pesoPct: 200, avisoDias: 15, mudoSinEnviado: false, esperaEnviado: 3, receloCada: 30 },
  clasico: { subePct: 100, codiciaPct: 100, ocasionPct: 100, pesoPct: 100, avisoDias: 10, mudoSinEnviado: false, esperaEnviado: 3, receloCada: 30 },
  caotico: { subePct: 100, codiciaPct: 200, ocasionPct: 200, pesoPct: 50, avisoDias: 6, mudoSinEnviado: true, esperaEnviado: 3, receloCada: 20 },
};

/**
 * Agregado del tramo 9g (sucesos raros de guerra, `src/content/rarezas3.ts`): el ritmo y los frenos por dificultad,
 * aparte para poder aflojarlos si se decide "un juego desquiciado" sin reescribir nada. Los mínimos de aviso de la
 * guerra no se tocan (siguen en `GUERRA_POR_DIFICULTAD`).
 *  - `ritmoPct`: multiplica la probabilidad de cada suceso (por día o por choque).
 *  - `entreDias`: días mínimos entre dos sucesos raros de guerra.
 *  - `senalDias`: días de señal antes de que alguien abra la tranca (lo que hace daño avisa antes).
 */
export interface RarezasGuerraDificultad {
  ritmoPct: number;
  entreDias: number;
  senalDias: number;
}
export const RAREZAS_GUERRA_POR_DIFICULTAD: Readonly<Record<DificultadId, RarezasGuerraDificultad>> = {
  calmo: { ritmoPct: 50, entreDias: 20, senalDias: 4 },
  clasico: { ritmoPct: 100, entreDias: 10, senalDias: 3 },
  caotico: { ritmoPct: 200, entreDias: 4, senalDias: 3 },
};
