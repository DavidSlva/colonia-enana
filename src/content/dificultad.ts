/**
 * Fase 8: los niveles de dificultad (docs/diseno.md, "Fase 8: mundo exterior y director", regla 7; decisión "Fase 8:
 * mundo exterior, rumores, huestes y dificultad"). Se eligen al crear la partida y se guardan con ella (bloque
 * "exterior"). Solo datos: lo importan el núcleo (worker) y la pantalla de elegir lugar (world-ui.ts, que se carga con
 * import()).
 *
 * "Un juego desquiciado" (David, 2026-12-24: "Sí, a las 3 y aumenta lo de los sucesos raros"; decisión "El juego
 * desquiciado: clásico sin frenos de calma y Desquiciado", docs/decisiones.md): clásico pasa a ser el juego desquiciado
 * (frenos aflojados, avisos solo para lo invisible); el tercer nivel se muestra "Desquiciado" (sin respiros ni red,
 * Montaña Hambrienta, muertes sin aviso con su causa después); calmo queda como el refugio de antes. Los ids no
 * cambian ("calmo" | "clasico" | "caotico") para no romper las partidas guardadas.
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
   * Los avisos que "un juego desquiciado" afloja (decidido el 2026-12-24; cimiento 16: el aviso antes es para lo que
   * no se ve; lo que nace de algo a la vista tiene su señal en el mundo). Calmo los conserva todos.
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
   * Escalones de la escalera de una Grande que AVISAN con carta (sin él, los cinco). Los que faltan pasan igual, sin
   * carta y sin sus días mínimos (su señal es el mundo: el rastro en el mapa, lo que se lleva de noche); "sabe" y
   * "llegada" están siempre (`escalonesDe` de criaturas/api.ts). Clásico: sabe, rastro y llegada; Desquiciado: sabe y
   * llegada (decisión del 2026-12-24).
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
  /**
   * Un juego desquiciado (2026-12-24). ¿La primera visita de una Grande puede herir a quien esté en su camino (herida
   * grave con fiebre, nunca la muerte en el acto)? Calmo: no (como antes, solo desde la segunda visita).
   */
  primeraVisitaHiere: boolean;
  /**
   * ¿Se puede morir en el lance (el golpe "en el acto" de guerra/formula.ts), sin el plazo de `muerteAvisoMin`? Solo
   * Desquiciado, y solo si la carta del choque lo dijo antes (la postura de la 9b, la marcha de la 9d, la gran cacería).
   * Pregunta 2 de la propuesta: "muertes sin aviso solo en Desquiciado"; en clásico la muerte pasa siempre por la
   * herida con plazo o la fiebre.
   */
  muerteEnLance: boolean;
  /**
   * Caos en tres (David, 2026-12-25, "Vamos con las 3"). ¿Una mordida grave que nadie lavó ni atendió en
   * `MORDIDA_HORAS` (enfermeria/muerte.ts) pasa a herida de muerte con su carta y su plazo, como el corte que se desangra?
   * Solo Desquiciado.
   */
  mordidaMata: boolean;
  /**
   * Caos en tres: ¿la Hierba de la herida resta en proporción (la mitad del riesgo de complicarse) en lugar de 10 puntos
   * fijos? Con 10 fijos, una herida grave de un adulto (6 %) nunca se complicaba. Solo Desquiciado.
   */
  hierbaEnProporcion: boolean;
  /**
   * Caos en tres (David, 2026-12-25, "Sí, me interesa que tambien pueda matar"): ¿un mal agravado que NADIE atendió puede
   * matar también a un adulto sano (no solo al débil)? Misma vía (`Muertes.desenlaceMal`), con su aviso en la carta del
   * agravado. Solo Desquiciado.
   */
  malMataSano: boolean;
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
    primeraVisitaHiere: false,
    muerteEnLance: false,
    mordidaMata: false,
    hierbaEnProporcion: false,
    malMataSano: false,
  },
  {
    id: "clasico",
    nombre: "Clásico",
    icono: "⚒",
    lema: "Pasa lo inesperado: golpes que se juntan y cadenas que se encienden. Todo dice por qué, después.",
    ritmo: "viejo_martillo",
    dureza: "cronica",
    mundoPct: 100,
    huestePct: 100,
    codicia: true,
    diasPorCelda: 2,
    tomaPct: 33,
    hiere: true,
    rumorMenos: 0,
    saberPiso: 0,
    diosAvisoDias: 3,
    diosCastigoPct: 100,
    diosOlvidoPct: 100,
    diosActosPct: 100,
    maldicionLinaje: false,
    desbordePct: 100,
    antojosAnio: 1,
    avisoCastigo: true, // el enojo de un dios no se ve: su castigo avisa (lo invisible, cimiento 16)
    cartaMaldicion: true,
    cartaHondura: false, // la barra de hondura de la ficha es la señal
    avisoLinaje: true,
    desbordeMata: false, // en clásico se muere solo por herida con plazo o fiebre
    bestiasPct: 100,
    escaleraPct: 100,
    escalera: ["sabe", "rastro", "llegada"],
    grandeMata: true,
    muerteDesatencion: true, // pregunta 17, David (2026-12-24): "Normal, deberian ser 24"
    muerteAvisoMin: 24,
    desangra: false,
    primeraVisitaHiere: true,
    muerteEnLance: false,
    mordidaMata: false,
    hierbaEnProporcion: false,
    malMataSano: false,
  },
  {
    id: "caotico",
    nombre: "Desquiciado",
    icono: "🌀",
    lema: "Sin respiro ni red: todo puede pasar junto y se muere sin aviso. La causa se lee después.",
    ritmo: "hueso_loco",
    dureza: "polvo_y_ceniza",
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
    avisoCastigo: false, // el castigo puede llegar sin carta: la ofensa pendiente se ve en el panel 🗿
    cartaMaldicion: false,
    cartaHondura: false,
    avisoLinaje: false,
    desbordeMata: false,
    bestiasPct: 200,
    escaleraPct: 100,
    escalera: ["sabe", "llegada"],
    grandeMata: true,
    muerteDesatencion: true,
    muerteAvisoMin: 6,
    desangra: true,
    primeraVisitaHiere: true,
    muerteEnLance: true,
    mordidaMata: true,
    hierbaEnProporcion: true,
    malMataSano: true,
  },
];

export const DIFICULTAD_POR_DEFECTO: DificultadId = "clasico";

export function dificultadDe(id: string | undefined): Dificultad {
  return DIFICULTADES.find((d) => d.id === id) ?? DIFICULTADES.find((d) => d.id === DIFICULTAD_POR_DEFECTO)!;
}

/**
 * La dificultad que corresponde a la dureza del director (lo que guarda el bloque "eventos"): refugio → calmo,
 * crónica → clásico, Montaña Hambrienta → Desquiciado. "leyenda" era la dureza del caótico hasta el 2026-12-24: las
 * partidas guardadas con ella siguen siendo del tercer nivel. Una dureza desconocida es clásico.
 */
export function dificultadDeDureza(dureza: string | undefined): DificultadId {
  if (dureza === "leyenda") return "caotico";
  return DIFICULTADES.find((d) => d.dureza === dureza)?.id ?? DIFICULTAD_POR_DEFECTO;
}

/**
 * Los frenos del director por dificultad ("un juego desquiciado", apartado C de la propuesta, decidido el 2026-12-24).
 * Calmo es el director de antes; clásico los afloja; Desquiciado los quita. Lo lee src/core/events/director.ts.
 *  - `tensionSinAmenazas` / `tensionSoloBuenas`: tensión (0..100) desde la que no salen amenazas / tampoco malas
 *    (C1; 101 = nunca).
 *  - `separacionPct`: % de la separación mínima del ritmo entre malas y entre amenazas (C1; 0 = pueden llegar juntas).
 *  - `dados`: cada pasada tira un factor de 50 a 150 % sobre el presupuesto de amenaza (C1, como el narrador al azar de
 *    RimWorld: a veces llega lo que la colonia "no podía pagar", a veces nada).
 *  - `espiralPct`: % del peso de los eventos personales y sociales malos con el ánimo medio bajo −25 (C2; 0 = cortan,
 *    como antes; 100 = no existe el freno).
 *  - `setas`: la red de setas de los días de red de la dureza (C3): solo en calmo.
 *  - `hambreFrena`: en una hambruna (o sin comida para el invierno) no llega nadie (C3). La respuesta sola de una carta
 *    es en las tres la que menos comida cuesta (la prudente: no recibir una boca más en plena hambruna).
 *  - `eraFrenaMalas` / `eraFrenaAmenazas`: durante la crisis de cambio de era no salen malas / amenazas (C4).
 *  - `agruparHoras`: dos golpes que pausan en menos de estas horas van en una sola pausa: el segundo sale como
 *    "Mala noche: …" y no vuelve a parar el juego ("Solo lo importante pausa", meta de 6 pausas por hora).
 */
export interface DirectorDificultad {
  tensionSinAmenazas: number;
  tensionSoloBuenas: number;
  separacionPct: number;
  dados: boolean;
  espiralPct: number;
  setas: boolean;
  hambreFrena: boolean;
  eraFrenaMalas: boolean;
  eraFrenaAmenazas: boolean;
  agruparHoras: number;
}

export const DIRECTOR_POR_DIFICULTAD: Readonly<Record<DificultadId, DirectorDificultad>> = {
  calmo: { tensionSinAmenazas: 40, tensionSoloBuenas: 60, separacionPct: 100, dados: false, espiralPct: 0, setas: true, hambreFrena: true, eraFrenaMalas: true, eraFrenaAmenazas: true, agruparHoras: 0 },
  clasico: { tensionSinAmenazas: 70, tensionSoloBuenas: 85, separacionPct: 50, dados: true, espiralPct: 50, setas: false, hambreFrena: false, eraFrenaMalas: false, eraFrenaAmenazas: true, agruparHoras: 6 },
  caotico: { tensionSinAmenazas: 101, tensionSoloBuenas: 101, separacionPct: 0, dados: true, espiralPct: 100, setas: false, hambreFrena: false, eraFrenaMalas: false, eraFrenaAmenazas: false, agruparHoras: 6 },
};

/**
 * Fase 9a (src/core/guerra): los avisos y frenos de la guerra por dificultad (tabla "La dificultad" de la fase 9 en
 * docs/diseno.md). Todo número que avisa o frena está aquí. Un juego desquiciado (2026-12-24): el enviado sigue siendo
 * la regla (es diplomacia), pero en clásico también el clan mudo da su golpe de mano sin enviado (chico y con su agravio
 * legible), como ya pasaba en Desquiciado.
 */
export interface GuerraDificultad {
  /** % con que suben las ganas cada día hacia su meta (calmo: a la mitad). */
  subePct: number;
  /** % con que pesan la codicia y la ocasión en la meta (calmo casi nada; caótico el doble). */
  codiciaPct: number;
  /**
   * Tope de la codicia por lo que vieron, en puntos antes de `codiciaPct` (riqueza / `GANAS.riquezaPorPunto`). Caos en
   * tres (David, 2026-12-25): Desquiciado 40 (antes 20, como los otros), así una colonia rica sigue dando ganas al crecer y
   * la guerra llega; calmo y clásico, 20 (`GANAS.riquezaMax`).
   */
  riquezaMax: number;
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
  /**
   * Sequías, parte 4: cuándo el hambre de un clan por la sequía suma a sus ganas de guerra. 0 nunca (calmo: piden y
   * cambian); 1 si además hay agravio, sangre o rencor (negarle comida es un agravio); 2 también si es belicoso.
   */
  hambreVecino: 0 | 1 | 2;
}

export const GUERRA_POR_DIFICULTAD: Readonly<Record<DificultadId, GuerraDificultad>> = {
  calmo: { subePct: 50, codiciaPct: 25, riquezaMax: 20, ocasionPct: 50, pesoPct: 200, avisoDias: 15, mudoSinEnviado: false, esperaEnviado: 3, receloCada: 30, hambreVecino: 0 },
  clasico: { subePct: 100, codiciaPct: 100, riquezaMax: 20, ocasionPct: 100, pesoPct: 100, avisoDias: 10, mudoSinEnviado: true, esperaEnviado: 3, receloCada: 30, hambreVecino: 1 },
  caotico: { subePct: 100, codiciaPct: 200, riquezaMax: 40, ocasionPct: 200, pesoPct: 50, avisoDias: 6, mudoSinEnviado: true, esperaEnviado: 3, receloCada: 20, hambreVecino: 2 },
};

/**
 * Agregado del tramo 9g (sucesos raros de guerra, `src/content/rarezas3.ts`): el ritmo y los frenos por dificultad.
 * Un juego desquiciado (2026-12-24): el doble en clásico y el cuádruple en Desquiciado, más juntos; la señal antes de
 * la tranca abierta no se toca (lo que hace daño avisa). Los mínimos de aviso de la guerra siguen en
 * `GUERRA_POR_DIFICULTAD`.
 *  - `ritmoPct`: multiplica la probabilidad de cada suceso por día (los de un choque guardan la suya: ya suben con los
 *    choques).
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
  clasico: { ritmoPct: 200, entreDias: 5, senalDias: 3 },
  caotico: { ritmoPct: 400, entreDias: 2, senalDias: 3 },
};
