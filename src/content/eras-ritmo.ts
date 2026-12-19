// El ritmo de las eras, aparte de content/eras.ts (que lo reexporta) para que la barra de la pantalla lo use sin
// arrastrar las cartas de crisis al bundle principal.
/** Ritmo de las eras (decisión "Fase 5"). Días de juego (1 día = 1200 ticks; 1 año = 60 días). */
export const RITMO_ERAS = {
  /** Días seguidos con todos los medidores sobre el umbral para que empiece la transición. */
  sostener: 5,
  /** Duración de la transición (dos estaciones) y día en que empieza cada etapa de crisis. */
  transicionDias: 30,
  etapas: [2, 12, 22] as readonly number[],
  /** Días seguidos con algún medidor bajo el umbral, durante la transición, para que fracase. */
  flaquea: 6,
  /** Tras un fracaso, días antes de poder intentarlo de nuevo. */
  enfriamiento: 30,
  /** Días seguidos con algún medidor bajo el piso para que empiece la cuenta atrás; día del primer aviso. */
  bajoPiso: 10,
  avisoBajoPiso: 3,
  /** Cuenta atrás del retroceso; días seguidos sobre el piso que la cancelan. */
  retroceso: 30,
  recupera: 5,
  /** Legado: días extra (dorada) o menos (oscura) de cuenta atrás en la era nueva. */
  graciaDorada: 10,
  graciaOscura: -5,
  /** Muertes recientes (no de vejez) que cuentan para la estabilidad: ventana en días. */
  ventanaMuertes: 30,
} as const;
