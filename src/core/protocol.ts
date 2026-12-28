/** Mensajes entre la pantalla (hilo principal) y la simulación (Web Worker). */
import type { ThirstInfo } from "./systems/agua";
import type { AguaTileInfo } from "./systems/agua-obras";
import type { ObraInfo, ObrasSlow, CuartoInfo, TallerInfo } from "./systems/obras";
import type { ConstruirTile, PiedraView, PreviaConstruir, ActConstruir } from "./systems/construir";
import type { Mark } from "./map";
import type { Command } from "./sim";
import type { PersonCard, EventCard, KinRef } from "./people/api";
import type { SociedadView, PersonaSociedad, SociedadTile } from "./sociedad";
import type { PlanoTile } from "./systems/plano";
import type { AutoPauseSettings } from "./autopause";
import type { GoalView } from "./events/goals";
import type { StoryView, SpiritView } from "./lore";
import type { WinterOutlook } from "./systems/seasons";
import type { BancalView } from "./systems/huertos";
import type { WorldView, SiteEval, SiteSuggestion } from "./world";
import type { TratoView, TratoSlow } from "./comercio";
import type { HechoVista } from "./elaboracion";
import type { PuebloView } from "./ciudades";
import type { DificultadId } from "../content/dificultad";
import type { GuerraView } from "./guerra/api";
import type { SaberView, LineaView, EraView, SaberCommand } from "./saber/api";
import type { BiografiaView, CapituloView, ConsultaHechos, HechoView, MitoView, RelatoView } from "./cronica/api";
import type { EdadesFoto } from "./edades/api";
import type { FaltaVista } from "./systems/autonomia";

/** Ticks por segundo a velocidad 1x. */
export const BASE_TPS = 10;

/**
 * Órdenes que la pantalla reenvía tal cual a Sim.apply. Las del saber (fase 5: "inquiry_assign", "inquiry_teach")
 * vienen del contrato src/core/saber/api.ts.
 */
export type PlayerCommand =
  | Extract<
      Command,
      { type: "priority" | "order" | "draft" | "move" | "choose" | "read_card" | "discard_goal" | "hunt" | "hunt_species" | "hearth" | "fish" | "water_path" | "obra" | "brasa" | "autonomia" | "falta" | "trato" | "agua" | "canal" | "bancal" | "reserva" | "construir" | "sociedad" | "encargo" | "aire" | "plano" | "campana" }
    >
  /** Enfermería E1 (src/core/enfermeria): "Primero a {n}" y Quitar, No aquí, Así no… del rincón y la cama de curar. */
  | Extract<Command, { type: "enfermeria" }>
  | SaberCommand
  /** Fase 9a (src/core/guerra): comprar la paz, pedirla, ofrecer una prenda o una boda (lo valida guerra/index.ts). */
  | Extract<Command, { type: "guerra" }>
  /** Fase 8e (criaturas, contrato C0): sin manejador todavía; el worker la reenvía cuando un tramo la atienda. */
  | import("./criaturas/api").CriaturaCommand
  /** "Enfermería y zonas", Z1 (src/core/zonas): las órdenes de zonas y destinos (las valida `ordenZonaValida`). */
  | import("./zonas/api").OrdenZona
  /** Fase 9, tramo 9b: el panel 🛡 Defensa. */
  | Extract<Command, { type: "defensa" }>
  /** La guerra, parte 2: las órdenes a las escuadras (las valida el núcleo: `ordenar` de batalla/escuadras.ts). */
  | Extract<Command, { type: "batalla" }>
  /** "Magia y dioses", MD2: el ajuste de lo arcano, borrar una marca, "Que vele". */
  | Extract<Command, { type: "magia" }>
  /** "Magia y dioses", MD3: proponer una reliquia, pedir sacarla (la carta del aviso). */
  | Extract<Command, { type: "reliquia" }>;

export type ToSim =
  /**
   * Partida nueva. `world`: el lugar elegido en la pantalla del mundo (MUNDO-01): semilla del mundo y celda.
   * Sin `world`, la montaña templada de siempre (DEFAULT_SITE).
   */
  | { type: "new"; seed: number; world?: WorldPick; dificultad?: DificultadId }
  /** Pantalla de elegir lugar (MUNDO-01): genera el mundo de esa semilla y responde "world" (purpose "choose"). */
  | { type: "world"; seed: number }
  /** Evaluación de una celda del mundo en pantalla (el de elegir lugar o el de la partida): responde "site". */
  | { type: "site"; x: number; y: number }
  /** Carga una partida. `tag` vuelve en "loaded" o "error" ("boot" al arrancar, "import" al importar). */
  | { type: "load"; data: ArrayBuffer; tag?: string }
  /**
   * Solo `?demo=vista` (fase 6e, para revisar la pantalla): la colonia sabe tapar la brasa, contar y las lunas, y todos
   * saben todo; la partida corre hasta `night` (de noche) o el próximo amanecer. Lo concedido no se guarda (la hoguera con leña que pone si no hay, sí).
   */
  | { type: "demo_vista"; night: boolean }
  /** Fase 6a, `?demo=obras`: "fantasma" (todos piden lugar ya), "tallado" (alguien pide su rincón) o "dia" (avanza un día). */
  | { type: "demo_obras"; caso: string }
  /** CAVA-02/03: solo con `?demo=cava` (client/cava-demo.ts): juega hasta el caso y responde "demo_agua" con dónde mirar. */
  | { type: "demo_cava"; caso: string }
  /** Las cadenas (Ficha 19): solo con `?demo=caos` (client/caos-demo.ts): prende un huerto y responde "demo_agua". */
  | { type: "demo_caos"; caso: string }
  /** Fase 7c, `?demo=trato`: llegan comerciantes del clan más cercano ya, con algo apartado para tratar. */
  | { type: "demo_trato" }
  /** Fase 8, `?demo=exterior`: rumores, guerras y una hueste en marcha en la partida con mundo (src/client/exterior-demo.ts). */
  | { type: "demo_exterior" }
  /** Fase 9, tramo 9d, `?demo=campana`: una hueste del mundo, una ruta cortada y los nuestros marchando (src/client/campana-demo.ts). */
  | { type: "demo_campana" }
  /** Fase 6b, `?demo=agua`: "obras" (nasa, pozo y acequia), "aviso" (picar bajo el agua), "crecida" o "dia". */
  | { type: "demo_agua"; caso: string }
  /**
   * Fase 6d, `?demo=rarezas`: fuerza un suceso raro para revisar la pantalla. "gas" y "iman" cavan antes una casilla
   * de hulla o de hierro en el nivel 1 junto a la colonia (su causa); cualquier otro id se fuerza si su causa ya está.
   */
  | { type: "demo_rareza"; caso: string }
  /** Fase 6f, `?demo=huertos`: diez bancales de 2×2 en estados distintos en el nivel 1 (src/client/huertos-demo.ts). */
  | { type: "demo_huertos" }
  /** 8e, tramo C2 (vista de la crianza), `?demo=crianza`: corral, criados, doma y velario de verdad (src/client/crianza-demo.ts). */
  | { type: "demo_crianza"; caso?: string }
  | { type: "demo_hecho" }
  /**
   * Solo con `?demo=construir` (main.ts): un cuarto con losas, paredes pulidas y grabados (construir-demo.ts); con
   * caso "muros", un pueblo arriba con casas, muralla, torre y monumento (muros de verdad, parte 1); caso "casas", cinco
   * casas con techo y puerta (parte 2; `era`: la del dibujo, solo vista).
   */
  | { type: "demo_construir"; caso?: string; era?: number; pisos?: boolean; renovar?: boolean; muralla?: boolean; familias?: boolean }
  /** Pide una copia binaria de la partida. `tag` vuelve en la respuesta para saber quién la pidió. */
  | { type: "save"; tag?: string }
  /**
   * Fase 7b (src/core/ciudades): "pueblo" pide la lista de ciudades (responde "pueblo"); "ciudad_exp" propone una
   * expedición a la celda (x, y) del mundo (sale la carta); "ciudad_ir" va a mirar la ciudad `id`: la de ahora corre
   * hasta el alba, se duerme y la otra despierta (responde "loaded" con tag "ciudad" y la lista nueva).
   */
  | { type: "pueblo" }
  /** Solo con `?demo=pueblo`: "carta" (la carta de la expedición) o "aldea" (la aldea fundada, lista para ir a mirar). */
  | { type: "demo_pueblo"; caso: string }
  /** Fase 7, tramo 2: solo con `?demo=sociedad` (main.ts): doctrina, cisma, ritos, ronda en un pozo y un pleito. */
  | { type: "demo_sociedad" }
  | { type: "ciudad_exp"; x: number; y: number }
  | { type: "ciudad_ir"; id: number }
  /** Fase 7b, tramo 2: una orden del pueblo (envío, fijo, mudanza, perillas); responde "pueblo" con la lista nueva. */
  | { type: "ciudad_orden"; cmd: Extract<Command, { type: "ciudad" }> }
  | { type: "pause"; paused: boolean }
  /** Fase 6c-3, tajada 3: tomar una franja de tierra al este o al sur (src/core/marco). */
  | { type: "tierra"; lado: "este" | "sur" }
  | { type: "speed"; ticksPerSecond: number }
  /** ⏩ "Hasta que pase algo" (EXP-05): corre a FAST_FORWARD_X y vuelve a pausa ante cualquier novedad o tras 2 días. */
  | { type: "fastforward"; on: boolean }
  /**
   * Pide datos que no viajan en cada foto: los hitos de la era, la tradición oral, el panteón o los difuntos
   * (responde "hitos", "tradition", "pantheon" o "graves"). La crónica va por CronicaReq.
   */
  | { type: "query"; what: "hitos" | "tradition" | "pantheon" | "graves" }
  /** Autonomía, tramo 4: la hoja "Lo que falta" (responde "falta"). No cambia la partida. */
  | { type: "query"; what: "falta" }
  /** Fase 7, tramo 1: quién habla por todos, su respaldo, la ronda del agua, los bandos y lo suyo (responde "sociedad"). */
  | { type: "query"; what: "sociedad" }
  /** Mapa del mundo durante la partida (MUNDO-02): responde "world" (purpose "game"), o "world" con view null sin mundo. */
  | { type: "query"; what: "world" }
  /** Lápida de un difunto (REV3-03): responde "grave". */
  | { type: "query"; what: "grave"; person: number }
  /** Fase 5: quiénes podrían indagar una línea, por chance (responde "candidates"). */
  | { type: "query"; what: "candidates"; line: string }
  /**
   * Menú 🔨: vista previa de Demoler, Pulir o Muro sobre un rectángulo (cuántas casillas, qué confirmar y por qué no).
   * Responde "construir_previa". No cambia la partida.
   */
  | { type: "query"; what: "construir"; act: ActConstruir; x0: number; y0: number; x1: number; y1: number; z: number; mat?: number }
  /** CAVA-02: la prueba de Mover una sala (`pos`) a `to`: si cabe y qué bloquea. Responde "cava_previa". No cambia la partida. */
  | { type: "query"; what: "cava_mover"; pos: number; to: number }
  /** Qué es una casilla (MAPA-02, LUGAR-02): material, dureza, qué da y, si es huerto, cuánto rinde. Responde "tile". */
  | { type: "query"; what: "tile"; x: number; y: number; z: number }
  /**
   * LUGAR-01: la herramienta 🌱 está elegida (on) o no. Mientras está, la foto trae `farmWater` del nivel visible
   * cuando cambia (otro nivel, el mapa o el pedido).
   */
  | { type: "farmwater"; on: boolean }
  | { type: "view"; z: number }
  | { type: "designate"; x0: number; y0: number; x1: number; y1: number; z: number; mark: Mark; wet?: boolean }
  /** Huertos en un rectángulo (cada casilla cuesta piedra; se plantan mientras alcance). */
  | { type: "farm"; x0: number; y0: number; x1: number; y1: number; z: number }
  | PlayerCommand
  /** Preferencias de pausa automática del jugador (se guardan en localStorage, no en la partida). */
  | { type: "autopause"; settings: AutoPauseSettings }
  /** Abre (agent) o cierra (null) la ficha de un colono: el worker responde con "person" ~2 veces por segundo. */
  | { type: "inspect"; agent: number | null }
  | CronicaReq
  /** Fase 8d: el pasado del mundo de elegir lugar con ese largo, resumido para la celda (responde "antes"). */
  | { type: "antes"; x: number; y: number; largo: "corta" | "media" | "larga" }
  /**
   * Vista 3D: con on, cada foto trae los colonos de todos los niveles y `tres` (TresFoto). Tramo 2: `z0`–`z1` son los
   * niveles que la pantalla quiere al día (los visibles ± 1) y `cx`, `cy` el centro de la vista (lo cercano va primero);
   * se puede mandar otra vez con on para cambiarlos sin volver a empezar.
   */
  | { type: "tres"; on: boolean; z0?: number; z1?: number; cx?: number; cy?: number }
  /**
   * Ciudades vecinas, parte 2 (src/core/escena, src/client/escena-foto.ts): entrar a mirar la ciudad del clan donde está
   * nuestra caravana, volver, "que se queden un día más" y tocar una casilla de la ciudad mirada. `max`: gente a la vista
   * (40 en calidad baja). Nada de esto se guarda ni toca la partida salvo `quedar` (orden del trato).
   */
  | { type: "visita"; act: "entrar" | "salir" | "quedar" | "tocar" | "recuerdo"; clan?: number; x?: number; y?: number; max?: number }
  /** Fase 9a, `?demo=guerra`: la escalada con el clan más cercano ("afilan", "enviado" o "paz"; src/client/guerra-demo.ts). */
  | { type: "demo_guerra"; caso?: string }
  /**
   * La colonia que cae (historia/caida.ts): "pedir" responde "caida" con la caída de la partida terminada (o null si no
   * terminó: `puede` dice si se puede dejar); "dejar" hace que los vivos se vayan; "mundo" deja las caídas guardadas
   * de un mundo para la próxima historia de ese mundo (elegir lugar, lo de antes y la partida nueva).
   */
  | { type: "caida_pedir" }
  | { type: "caida_dejar" }
  | { type: "caida_mundo"; seed: number; caidas: unknown[] }
  /** `?demo=caida`: tumba la colonia de verdad (src/client/caida-demo.ts). */
  | { type: "demo_caida"; caso?: string }
  /** Sequías, parte 1, `?demo=sequia`: una sequía ya de `dias` días (o "lluvia": que llueva ahora). */
  /** `caso` (por enlace, `?demo=sequia&caso=…`): "sequia" o "irse"; la partida de la demo no se autoguarda. */
  | { type: "demo_sequia"; dias?: number; lluvia?: boolean; caso?: string }
  | { type: "demo_vecinos" }
  /** Ciudades vecinas, parte 2 (`?demo=ciudad`): la ciudad del clan más cercano, de la era y el estado pedidos. */
  | { type: "demo_ciudad"; era?: number; estado?: string; honda?: boolean; nuestros?: boolean; recuerdo?: boolean; caravana?: boolean }
  | { type: "demo_batalla"; caso: string }
  /** Enfermería E5, `?demo=enfermeria`: cuatro heridos de verdad con un curandero (src/client/enfermeria-demo.ts). */
  | { type: "demo_enfermeria"; caso?: string }
  /** Fase 10, tramo 10a, solo con `?demo=metal` (src/client/metal-demo.ts). */
  | { type: "demo_metal"; caso?: string }
  /** Fase 9, tramo 9c (src/core/elaboracion/armas.ts): "Armar a todos" (lo decide el jugador) o que solo se arme la guardia. */
  | { type: "armar"; on: boolean }
  /** "Magia y dioses", MD5, `?demo=dioses`: un dios despierto de verdad con todo lo que se ve en 3D (src/client/dioses-demo.ts). */
  | { type: "demo_dioses"; caso?: string }
  /** Fase 10, tramo 10b (src/core/carros): trazar un camino, vía o rampa en L, o quitarlo (lo valida el núcleo). */
  | import("./carros").OrdenCarros
  /** 10b, solo con `?demo=carros`: juega hasta el caso (src/client/carros-demo.ts) y responde "demo_agua" con dónde mirar. */
  | { type: "demo_carros"; caso?: string }
  /** Fase 10, tramo 10i: las órdenes de una obra de fuerza desde su tarjeta (quitar, sacar la rueda, velas, compuerta; las valida src/core/fuerza). */
  | import("./fuerza").OrdenFuerza
  /** 10i, solo con `?demo=edades`: una muestra de cada cosa de las eras junto al fuego (src/client/edades-demo.ts). */
  | { type: "demo_edades"; caso?: string }
  /** Fase 11, tramo 11j: las órdenes de las eras 7 a 9 desde la tarjeta y la lente de la ciudad (las valida cada tramo). */
  | import("./vapor/index").OrdenVapor
  | import("./sucio/index").OrdenSucio
  | import("./rayo/index").OrdenRayo
  | import("./barrios/index").OrdenBarrios
  | import("./sellado/index").OrdenSellado
  /** 11j, solo con `?demo=industria`: una muestra de cada cosa de las eras 7 a 9 junto al fuego (src/client/industria-demo.ts). */
  | { type: "demo_industria"; caso?: string };

/**
 * Fase 6, la crónica (contrato en src/core/cronica/api.ts). Todo bajo pedido y paginado (a lo sumo 50 hechos por
 * respuesta). `v`: la versión de la crónica que la pantalla ya tiene; si no cambió, el worker no responde (no rearma).
 *  - "cronica": hechos del registro (responde "cronica"); `tag` vuelve en la respuesta ("resumen" al volver).
 *  - "relato": capítulo (`chapter`: id, -1 el último, null solo el índice). Responde "relato" con el índice.
 *  - "biografia": la vida de una persona (ficha y lápida). "mitos": las leyendas.
 */
export type CronicaReq =
  | { type: "cronica"; q: ConsultaHechos; v?: number; tag?: string }
  | { type: "relato"; chapter: number | null; v?: number }
  | { type: "biografia"; person: number; v?: number }
  | { type: "mitos"; v?: number };

export type CronicaMsg =
  | { type: "cronica"; q: ConsultaHechos; facts: HechoView[]; total: number; v: number; tag?: string }
  | { type: "relato"; view: RelatoView | null; chapters: CapituloView[]; v: number }
  | { type: "biografia"; person: number; view: BiografiaView; v: number }
  | { type: "mitos"; list: MitoView[]; v: number };

/** Lugar elegido en el mundo: semilla del mundo y celda. */
export interface WorldPick {
  seed: number;
  x: number;
  y: number;
  /** Fase 8d: largo de la historia previa (sin él, media). */
  largo?: "corta" | "media" | "larga";
}

/** Datos de un clan que solo tiene sentido durante la partida: quiénes de la colonia vinieron de él. */
export interface ClanMembers {
  /** Nombres de los colonos vivos que llegaron de cada clan (por id de clan). */
  [clan: number]: string[];
}

/**
 * Mapa del mundo para la pantalla (MUNDO-01 y MUNDO-02). La vista (WorldView) es compacta: cinco arreglos de
 * 40 × 56 bytes (se transfieren) más los nombres de regiones, ríos y clanes.
 */
export interface WorldMsg {
  type: "world";
  /** "choose": elegir lugar antes de fundar; "game": el mundo de la partida en curso. */
  purpose: "choose" | "game";
  view: WorldView | null;
  /** Tres sugerencias (solo al elegir) con su evaluación ya hecha: tocar una no espera al worker. */
  suggestions: (SiteSuggestion & { eval: SiteEval })[];
  /** En la partida: la evaluación de la celda de la colonia y quiénes llegaron de cada clan. */
  colony?: SiteEval | null;
  members?: ClanMembers;
  /** En la partida: tick actual (para "se van en N días"). */
  tick?: number;
}

/** Multiplicador de ⏩ "Hasta que pase algo". */
export const FAST_FORWARD_X = 8;
/** Ticks máximos de un ⏩ (2 días de juego). */
export const FAST_FORWARD_MAX_TICKS = 2400;

/** Algo que pide atención para la cola "Pendientes" (EXP-04), ya con su rango (1 = lo más urgente). */
export type PendingAction =
  | { kind: "card"; id: number }
  | { kind: "person"; agent: number }
  | { kind: "farm" }
  | { kind: "level"; z: number; x: number; y: number }
  | { kind: "work" }
  | { kind: "dig" }
  | { kind: "goals" }
  /** Hoja de almacén (hogueras sin combustible). */
  | { kind: "store" }
  /** Fase 5: panel del Saber (con la línea a la vista, si la hay). */
  | { kind: "saber"; line?: string }
  /** Fase 5: panel de la era (retroceso en curso, medidor bajo el piso). */
  | { kind: "era" }
  /** Fase 6b: "Abrir camino al agua" (orden water_path). */
  | { kind: "water_path" }
  /** Cartas que se eligieron solas (opción por defecto) y todavía no se miraron: al tocar, se dicen y se olvidan. */
  | { kind: "defaults" };
export interface PendingItem {
  rank: number;
  /** Clave estable (para saber si es nuevo). */
  key: string;
  icon: string;
  text: string;
  action: PendingAction;
}

/** Datos lentos (~2 por segundo) que el worker agrega para la cola de pendientes, las pistas y los encargos. */
export interface SlowInfo {
  /** Encargos a la vista (hasta 3), por urgencia. */
  goals: GoalView[];
  /** ¿Se puede descartar un encargo hoy? */
  canDiscard: boolean;
  /** Métricas de la colonia (src/content/types.ts, Metrica). */
  metrics: Record<string, number>;
  /** Colonos con herida grave (agente y nombre). */
  /** `fem`: es mujer (REV6C-09: "herida grave"). */
  injured: { agent: number; name: string; fem?: boolean }[];
  /** Colonos sin nada que hacer desde hace más de medio día. */
  idle: { agent: number; name: string }[];
  /** Trabajos sin reclamar (0 = no hay nada marcado que hacer). */
  openJobs: number;
  /** Niveles con marcas que nadie alcanza (z y una casilla marcada para centrar la cámara). */
  unreachable: { z: number; x: number; y: number }[];
  /** Menú 🔨: la piedra en reserva por material (de la más abundante a la menos), para elegir el material del muro. */
  piedras?: PiedraView[];
  /** Era de la Piedra Viva (systems/stoneage.ts): almacén propio, hogueras y política de caza. Null sin el módulo. */
  stone?: StoneInfo | null;
  /** La cuenta del invierno (systems/seasons.ts, winterOutlookOf). Null sin el módulo de sistemas. */
  winter?: WinterOutlook | null;
  /** Crecimiento de la colonia (People.growthStatus): cupo por lugar, factores de comida y lugar, y la causa. */
  growth?: GrowthInfo | null;
  /** MAPA-03: casillas excavadas por material (solo los que tienen nombre), de más a menos. */
  mined?: { name: string; kind: string; n: number }[];
  /** MAPA-04: clima del lugar en palabras ("frío: otoño helado e invierno largo"). */
  climate?: string;
  /** Nombre del lugar (región del mundo), si la partida tiene mundo. */
  place?: string;
  /** Lo que el lugar aprieta (systems/lugar.ts): comida que se pudre hoy y huertos secos. */
  pressure?: PlacePressure | null;
  /** MAPA-04: estaciones en que hiela en este lugar (primavera, verano, otoño, invierno). */
  cold?: boolean[];
  /** MAPA-05: lo hondo que la colonia ya alcanzó (cavernas abiertas y el nivel del acuífero). */
  deep?: DeepInfo | null;
  /** LUGAR-04: fieras que rondan (todos los niveles) y heridos graves por ellas que todavía sanan. */
  danger?: DangerInfo | null;
  /** REV4-11: visitantes acampados en la ladera (superficie, z = 0) mientras dura la visita. */
  visitors?: VisitorCamp[];
  /** Fase 6b: enanos con sed (systems/agua.ts, thirstView). Null si nadie tiene sed. */
  thirst?: ThirstInfo | null;
  /** Fase 6a: obras solas en marcha (contador de la barra) y el pendiente "no hay sitio" con su causa. */
  obras?: ObrasSlow | null;
  /**
   * Fase 6e, el saber que revela: `cuenta` = alguien sabe "Muescas de cuenta" (el almacén da números y días exactos;
   * sin ella, palabras); `brasa` = alguien sabe "Brasa dormida" (la tarjeta de la hoguera ofrece luz o leña); `lunas` =
   * alguien sabe "Cuenta de las lunas" (el almacén dice en cuántos días llega la primera helada).
   */
  saberVe?: { cuenta: boolean; brasa: boolean; lunas: boolean; pulir?: boolean };
  /** Fase 7c: la piedra del trato, las reservas, lo apartado para tratar y la lista Nunca (null sin comercio). */
  trato?: TratoSlow | null;
  /** Fase 6g, tramo 3: la pestaña "Hecho a mano" del almacén (null sin elaboración). */
  hecho?: HechoVista | null;
  /** Fase 9, tramo 9b: el panel 🛡 Defensa (guardia, obras de defensa, hostiles; src/core/defensa). */
  defensa?: import("./defensa").DefensaSlow | null;
}

/** REV4-11: campamento de una visita en el mapa local: la tienda y una casilla por figura (pares x, y). */
export interface VisitorCamp {
  clan: number;
  name: string;
  kind: "comerciantes" | "viajeros";
  /** Carta de la visita, o −1 si ya se respondió (tocar abre entonces el clan en el mapa del mundo). */
  card: number;
  tent: [number, number];
  people: number[];
  /**
   * Fase 7c: la manta junto a la piedra del trato (casilla) con lo que traen (categorías de src/content/comercio.ts),
   * y cuándo llegaron y se van (ticks): la pantalla los hace entrar caminando desde el borde y salir.
   */
  manta?: [number, number];
  goods?: number[];
  arrived?: number;
  leaves?: number;
  /** Borde del mapa por el que llegan (casilla). */
  from?: [number, number];
  /** Fase 7c, tramo 1: depósito mudo (otra lengua): no se los ve; en la tienda, solo el humo de su fogata. */
  mudo?: boolean;
}

/** MAPA-05: estratos hondos del lugar y si la colonia ya llegó. */
export interface DeepInfo {
  /** Niveles con cavernas a los que un colono vivo ya puede llegar caminando. */
  cavernsOpen: number[];
  /** Nivel del acuífero (roca empapada), o -1 si este lugar no tiene. */
  aquiferZ: number;
  /** Nivel más hondo que alcanza un colono vivo (por escaleras). */
  reachedZ: number;
}

/** LUGAR-04: el peligro del lugar en la partida. */
export interface DangerInfo {
  /** Fieras vivas en todo el mapa, por especie (solo las que hay). */
  beasts: { name: string; n: number }[];
  total: number;
  /** Colonos con una herida grave de fiera que todavía no sana. */
  hurt: number;
  /** Peligro del lugar, 0..100 (el del mundo). */
  level: number;
}

/** Qué es una casilla (MAPA-02) y, si es huerto o suelo libre, cuánto rendiría (LUGAR-02). */
export interface TileMsg {
  type: "tile";
  /** Fase 10, tramo 10i: lo de las eras en la casilla (obra de fuerza con su barra, camino, vehículos, mercado). */
  edades?: EdadesTarjeta;
  /** Fase 11, tramo 11j: lo de las eras 7 a 9 en la casilla (la obra con sus botones, la barra del rayo, humo, agua, barrio). */
  industria?: IndustriaTarjeta;
  x: number;
  y: number;
  z: number;
  tile: number;
  /** Tipo en palabras: "roca", "huerto"… */
  kind: string;
  /** Material ("granito"; vacío si no tiene) y su frase. */
  mat: string;
  desc: string;
  /** Excavarla: % del tiempo de la piedra común y la palabra ("lenta"); null si no se excava. */
  dig: { pct: number; label: string } | null;
  /** Lo que da al excavarla, en líneas cortas con ícono. */
  gives: string[];
  /** Huerto (o suelo donde se puede plantar): comida por día ahora, la de un huerto entero y por qué rinde menos. */
  farm?: FarmTileInfo;
  /** Fase 6f: el bancal de la casilla (tres líneas, ¿Por qué?, Cultivo ▾, Dejar vacío) y su casilla de referencia. */
  bancal?: BancalView & { pos: number };
  /** Fase 6b: si es agua, su cuenca (estado, días hasta secarse, peces, quién la usa, puesto de pesca). */
  water?: WaterTileInfo;
  /** Fase 6b: roca o tierra pegada al agua (aviso antes de picarla). */
  besideWater?: boolean;
  /** Fase 6b, segunda parte: agua detrás (filtración), nasa, pozo, acequia, vega y limo (systems/agua-obras.ts). */
  agua?: AguaTileInfo;
  /** Fase 6a: la obra que la colonia hizo (o va a hacer) sola en la casilla: para quién, por qué y por qué ahí. */
  obra?: ObraInfo;
  /** Fase 6a-2: el cuarto deducido de una casilla de suelo sin obra (cimiento 13d). */
  cuarto?: CuartoInfo;
  /** Fase 6a, tramo 2: el taller deducido de la casilla (el puesto o el cuarto que lo tiene): grado, lugar y lo que falta. */
  taller?: TallerInfo;
  /** Fase 6a: la casilla está en una zona "No aquí" (el texto de la tarjeta). */
  noObras?: string;
  /** Fase 6e, tajada 3: el objeto del saber de la casilla (tabla, ahumadero, vasijas, horno, estantes, círculo, piedra). */
  objeto?: { titulo: string; texto: string };
  /**
   * Fase 6g: la tarjeta de un objeto de la elaboración (repisa, fosa, tiestos, vasijas): líneas, aviso, la mejor pieza
   * y el chip de la reserva en tres niveles (orden "reserva" con `fam` y `nivel`).
   */
  elab?: ElabCard;
  /** Menú 🔨: si se puede demoler o pulir (o por qué no), qué marca tiene y si es un muro hecho (su material). */
  construir?: ConstruirTile;
  /** Fase 7, tramo 2: la piedra del habla, el lugar del rito, lo disputado, los turnos del pozo, o "Aquí el rito". */
  sociedad?: SociedadTile;
  /** Fase 8b: la casilla es de una ruina de los de antes (nombre, qué fue y cuánto se estudió). */
  ruina?: string;
  /** Ficha 15 (systems/plano.ts): la zona del plano de la colonia de la casilla (la pantalla la muestra con la capa 🗺). */
  plano?: PlanoTile;
  /** "Magia y dioses" (MD1): lo que ofendería a un dios despierto tocar esta casilla (antes del toque), o ausente. */
  dios?: string;
  /** Enfermería E1: el rincón del curandero, una cama de curar o lo pedido, con lo que se puede hacer (orden "enfermeria"). */
  enfermeria?: { titulo: string; texto: string; acciones: string[]; k: number };
  /** Enfermería E5 (ficha E-V7): el cuarto de curar de la casilla con su grado, camas limpias y lo que le falta. */
  cuartoCurar?: import("./enfermeria/api").CuartoCurarVista;
  /** "Magia y dioses", MD2: las marcas y el lugar de poder de la casilla, en líneas; `marca` si hay una que se puede borrar. */
  magia?: { lineas: string[]; marca: boolean; pos: number; /** MD4: la olla silba (botón Apartar). */ apartar?: boolean; /** MD4: nombre del muerto con quien se puede hablar (botón). */ hablar?: string };
}

/** Respuesta a la vista previa del menú 🔨 (query "construir"): el rectángulo pedido y lo que pasaría. */
export interface ConstruirPreviaMsg extends PreviaConstruir {
  type: "construir_previa";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z: number;
}

/** La cuenca de una casilla de agua, para su tarjeta (systems/agua.ts, BasinInfo). */
export interface WaterTileInfo {
  kind: string;
  state: "llena" | "baja" | "seca";
  pct: number;
  dryInDays: number | null;
  fish: string | null;
  drinkers: number;
  farms: number;
  post: boolean;
  canFish: boolean;
  noFish: string;
  endless: boolean;
  /** La pesca por su cuenta (systems/pesca-sola.ts): puesto que eligieron ellos, fantasma, orilla cansada o vedada. */
  sola?: import("./systems/agua").PuestoSoloInfo;
}

export interface FarmTileInfo {
  /** ¿Ya es huerto? (si no, es suelo libre donde se podría plantar). */
  planted: boolean;
  /** Comida por día ahora (estación actual) y la de un huerto con agua cerca en una estación buena. */
  perDay: number;
  full: number;
  /** % del año, en promedio. */
  yearPct: number;
  /** Agua a `radius` casillas o menos. */
  water: boolean;
  radius: number;
  /** % que rinde sin agua en este lugar (100 = da igual). */
  dryPct: number;
  /** Estación actual y lo que le hace a este huerto (vacío si nada). */
  season: string;
  seasonNote: string;
}

/** Presión del lugar para el almacén y las pistas (decisión "El lugar aprieta"). */
export interface PlacePressure {
  /** Comida cruda que se pudre hoy y su ritmo ("1,5 %" por día; "0,5 %" con la helada). */
  spoilPerDay: number;
  spoilPct: string;
  /** Ahora hiela (casi nada se pudre). */
  frozen: boolean;
  /** Huertos y cuántos son secos (sin agua a `waterRadius` casillas); qué % rinde uno seco aquí. */
  farms: number;
  farmsDry: number;
  dryFarmPct: number;
  waterRadius: number;
  /**
   * CIE6-03: la fila 🌱 (lo que más les falta a los bancales y lo que crecen lejos del agua: huertos.ts `lineaLugar`) y
   * lo que crece un bancal lejos del agua ("lejos, al 25 % (al 75 % regado a mano o con barba de roca)"; "" si no importa).
   */
  farmsLine?: string;
  farLine?: string;
  /** Fase 6f: la semilla guardada ("bollo 14, barba 3") y si faltan manos para los bancales (la línea, o vacío). */
  seed?: string;
  hands?: string;
}

/** Crecimiento de la colonia para el almacén (F3-VIDA-03). */
export interface GrowthInfo {
  alive: number;
  /** Cupo de familias por lugar excavado. */
  housing: number;
  /** REV6C-11: lugares de dormir hechos (jergones, corro y nichos), lo que dice "Lugar para". Sin obras: ausente. */
  camas?: number;
  /** Factores 0..100 de comida y lugar para los embarazos. */
  food: number;
  space: number;
  /** Por qué no pueden nacer niños (comida, lugar o nadie en edad de formar familia), o null. */
  reason: string | null;
  /** La misma causa, corta, para Pendientes (null si no hay). */
  short?: string | null;
}

/** Carta de evento tal como la ve la pantalla: con el espíritu al que los devotos atribuyen el hecho, si lo hay. */
export type UICard = EventCard & {
  spirit?: string;
  spiritBelievers?: number;
  /** Visitas del mundo (MUNDO-03): el clan del que vienen, su relación y a cuántos días vive. */
  clan?: { id: number; name: string; relation: string; distance: number; region: string };
  /** Crisis de la era (REV5-07): una línea por opción con su efecto en los medidores y si dejaría alguno bajo el umbral. */
  optionNotes?: string[];
  /** Fase 6a: dónde está la obra que propone la carta (para "Ver dónde") y el ajuste al pie (nivel actual). */
  donde?: { x: number; y: number; z: number };
  autonomia?: number;
  /** Fase 7c: la carta de trato (Damos / Recibimos, balanza, "¿Por qué este precio?"). */
  trato?: TratoView;
  /**
   * Carta con opciones: la que se elige sola si nadie responde (índice visible) y hasta qué tick se puede responder
   * (decisión "Solo lo importante pausa": la carta no pausa, espera en Pendientes y lo dice).
   */
  porDefecto?: number;
  vence?: number;
};

/** Almacén y estado de la edad de piedra, para la hoja de almacén, la tarjeta de animal y las pistas. */
export interface StoneInfo {
  hide: number;
  bone: number;
  fuel: number;
  /** Herramientas guardadas y en uso. */
  tools: number;
  toolsInUse: number;
  /** Raciones cocinadas (ya incluidas en stock.food). */
  cooked: number;
  /** Hogueras en todo el mapa y cuántas están encendidas. */
  hearths: number;
  hearthsLit: number;
  /** Política de caza por especie (0 nunca, 1 si falta comida, 2 siempre), en el orden de SPECIES. */
  policy: number[];
  /** Animales vivos por especie (todos los niveles). */
  animals: number[];
  /** Colonos vivos en los niveles fríos (0..COLD_MAX_Z), para la pista del invierno. */
  coldLevels: number;
}

/** Animales del nivel visible en `Snapshot.fauna` (Int16, FAUNA_STRIDE valores por animal). */
export const FAUNA_STRIDE = 5;
export const F_ID = 0, F_SPECIES = 1, F_X = 2, F_Y = 3, F_FLAGS = 4;
/** Bits de F_FLAGS. HUNTED = se va a cazar (marca del jugador, defensa o política); MARKED = marca del jugador. */
export const FA_DANGEROUS = 1, FA_HUNTED = 2, FA_YOUNG = 4, FA_STALK = 8, FA_FLEE = 16, FA_MARKED = 32, FA_DEFENSE = 64, FA_LEAVING = 128;
/** Fase 8e (C2): el animal es un criado de la colonia (o se lo está amansando): la vista lo dibuja con su marca. */
export const FA_CRIADO = 256;

/** Datos por colono visible en `Snapshot.agents` (Int16, AGENT_STRIDE valores por colono). */
export const AGENT_STRIDE = 9;
/**
 * Desplazamientos dentro de cada bloque de AGENT_STRIDE. A_GEAR (fase 6g): la mano completa, `gearKey` de
 * src/art/dwarf.ts (mano 6 bits, tinte 4, brillo 2, tramo 2, remendada 1; 15 bits, sin tocar el signo).
 */
export const A_X = 0, A_Y = 1, A_ACT = 2, A_HUNGER = 3, A_ID = 4, A_PERSON = 5, A_MOOD = 6, A_FLAGS = 7, A_GEAR = 8;
/** Valor de A_MOOD cuando el ánimo no se conoce (sin módulo de personas). */
export const MOOD_UNKNOWN = -32768;
/** Bits de A_FLAGS. */
export const FLAG_DRAFTED = 1, FLAG_BREAK = 2;
/** Etapa de la vida en A_FLAGS (F3-VIDA-02): niño (sprite chico, sin barba) y anciano (barba canosa). Ninguno = adulto. */
export const FLAG_CHILD = 4, FLAG_ELDER = 8;
/**
 * Fase 6e (cimiento 19): lo que lleva en la mano iba en 4 bits de A_FLAGS desde FLAG_HAND_SHIFT. Desde la 6g va en
 * A_GEAR y estos bits quedan libres (CIE6-16); `handFlags`/`handOfFlags` siguen para las pruebas y las fotos viejas.
 */
export const FLAG_HAND_SHIFT = 4, FLAG_HAND_MASK = 0xf;
/**
 * Fase 6e: duerme en su lugar (jergón o rincón de la fase 6a, systems/obras.ts `camaDe`): pose con manta y almohada.
 * Sin este bit, quien duerme lo hace acurrucado en la piedra.
 */
export const FLAG_BED = 0x100;
/**
 * Fase 6e, tajada 3: la mano tiene 5 bits (17 manos): los 4 de abajo en FLAG_HAND_SHIFT y el quinto en FLAG_HAND_HI.
 * Usar `handFlags` y `handOfFlags`. FLAG_VENDA: herido grave con la venda de musgo (Hierba de la herida).
 */
export const FLAG_HAND_HI = 0x1000, FLAG_VENDA = 0x2000;
/** Fase 6g, tramo 2: lleva abrigo de piel (capa parda sobre los hombros). */
export const FLAG_ABRIGO = 0x4000;
/** Fase 6g, tramo 3: lleva el odre al cinto (2 px pardos en la cintura; client/hecho-aparte.ts). */
export const FLAG_ODRE = 0x8000;
/** Fase 6g, tramo 3: bit de A_GEAR (fuera de `gearKey`, que usa 15) con la mano encendida: chispa dorada en la mano. */
export const GEAR_CHISPA = 0x8000;
/** Fase 6g, tramo 3: aprendiz formal (pose de alcanzar: un brazo estirado) y niño que juega a hacer (juguete en la mano). */
export const FLAG_APRENDIZ = 0x200, FLAG_JUGUETE = 0x400;
/**
 * Arreglos f7 (deuda de dibujo de la 6g, tramo 3; ficha G31): quien hila hoy y descansa (pose de hilar con el huso) y
 * quien hizo un mueble hoy y descansa (la azuela en la mano). FLAG_AZUELA usa un bit de la mano vieja, libre desde la
 * 6g (CIE6-16: la mano va en A_GEAR). Los dibuja client/hecho-aparte.ts.
 */
export const FLAG_HILA = 0x800, FLAG_AZUELA = 0x10;
export const handFlags = (h: number): number => ((h & FLAG_HAND_MASK) << FLAG_HAND_SHIFT) | (h & 16 ? FLAG_HAND_HI : 0);
export const handOfFlags = (f: number): number => ((f >> FLAG_HAND_SHIFT) & FLAG_HAND_MASK) | (f & FLAG_HAND_HI ? 16 : 0);
/** Bits del tercer valor de `Snapshot.hearths` (fase 6e): encendida, dormida ahora (brasa) y con luz toda la noche. */
export const HEARTH_LIT = 1, HEARTH_DOZING = 2, HEARTH_VELA = 4;
/** Fase 6a (AUD6A-03): el radio de la luz de una hoguera va en los bits de arriba del estado (estado >> HEARTH_R_SHIFT). */
export const HEARTH_R_SHIFT = 4;

/** Resumen de un colono para la lista, las prioridades y las alertas (se manda ~2 veces por segundo). */
export interface ColonistSummary {
  agent: number;
  person: number;
  name: string;
  /** -100..100, o null si no hay módulo de personas. */
  mood: number | null;
  task: string;
  drafted: boolean;
  inBreak: boolean;
  dead: boolean;
  x: number;
  y: number;
  z: number;
  /** Prioridad por oficio (orden de SKILLS): 0 = no lo hace, 1..4. */
  priorities: number[];
  /** Etapa de la vida (PeopleAPI.lifeStage): 0 niño, 1 adulto, 2 anciano. Falta sin módulo de personas. */
  stage?: number;
  /** Edad en años, si se conoce. */
  age?: number;
  /** Nivel por oficio (orden de SKILLS), 0..20: la tabla de prioridades lo muestra en cada casilla. Solo lee. */
  levels?: number[];
  /** Pasión por oficio (orden de SKILLS): 0 ninguna, 1 menor (🔥), 2 mayor (🔥🔥). */
  passion?: number[];
}

/**
 * Hecho puntual para sonido, vibración y efectos, con posición en el mapa (todos los niveles).
 * Sale de SimEvent (src/core/sim.ts); el worker resuelve posiciones y nombres.
 */
export type GameEvent =
  | { type: "dig"; x: number; y: number; z: number; tile: number; ore: boolean }
  | { type: "levelup"; x: number; y: number; z: number; name: string; skill: string; level: number }
  | { type: "crisis"; x: number; y: number; z: number; name: string; kind: string }
  | { type: "crisis.end"; x: number; y: number; z: number; name: string }
  | { type: "death"; x: number; y: number; z: number; name: string; cause: string }
  /** Nació alguien en la colonia (SimEvent "birth"): nombre, padres y generación. */
  | { type: "birth"; x: number; y: number; z: number; name: string; parents: string; gen: number }
  /** Una carta con opciones venció sin respuesta y se eligió la opción por defecto (sin lugar: x, y, z en 0). */
  | { type: "default_choice"; x: number; y: number; z: number; title: string; option: string; until: number };

/** Ciudades vecinas, parte 2: la ciudad que se mira (o la caravana que llegó y se puede entrar), en cada foto. */
export interface VisitaView {
  clan: number;
  nombre: string;
  era: string;
  /** true: la foto es de esa ciudad (no de la colonia). */
  mirando: boolean;
  /** Días que les quedan allá contando hoy (0 en la demo: sin caravana). */
  quedan: number;
  puedeQuedar: boolean;
  /** Lo que dice el último toque en la ciudad mirada (una sola foto). */
  toque?: string;
  /** La guerra, parte 5: un asalto en su ciudad (el cartel y la barra dicen la batalla, no la visita). */
  guerra?: { titulo: string; barra: string; si: string; no: string };
  /** El recuerdo: se mira la ciudad como la vimos ("Así la vimos el año…"): quieta, apagada, sin quedarse. */
  recuerdo?: string;
}

export interface Snapshot {
  type: "snapshot";
  tick: number;
  /**
   * Ciudades vecinas, parte 2 (la escena, src/core/escena): el mapa que trae esta foto, si no es el de la colonia
   * ("ciudad:3"). La pantalla cambia de mapa (y de cámara, una por mapa) cuando cambia.
   */
  mapa?: string;
  visita?: VisitaView;
  w: number;
  h: number;
  d: number;
  z: number;
  /** Casillas y marcas del nivel z visible (copias; se transfieren). */
  tiles: Uint8Array;
  marks: Uint8Array;
  /** Casillas de los niveles z-1 y z+1 (vacíos si no existen), para escaleras y la pista del nivel de abajo. */
  above: Uint8Array;
  below: Uint8Array;
  /** Colonos en el nivel visible: AGENT_STRIDE valores por colono (ver A_*). */
  agents: Int16Array;
  alive: number;
  stock: { stone: number; ore: number; food: number };
  log: string[];
  simMs: number; // tiempo medio de simulación por tick (ms)
  paused: boolean;
  ticksPerSecond: number;
  /** Lista de colonos y cartas pendientes: solo en algunas fotos (~2 por segundo); si falta, vale la anterior. */
  colonists?: ColonistSummary[];
  cards?: UICard[];
  /** Hechos desde la foto anterior. El worker siempre lo manda; si está, SnapshotWatcher no deduce esos hechos. */
  events?: GameEvent[];
  /** Semilla de la partida ("Otra colonia en esta montaña" la reutiliza). */
  seed?: number;
  /** Lugar del mundo de la partida (fase 4), o null sin mundo: "Otra colonia en esta montaña" lo reutiliza. */
  world?: (WorldPick & { place: string }) | null;
  /** Colonos con hambre crítica (todos los niveles). */
  hungry?: number;
  /** La simulación se pausó (o frenó a 1×) sola en esta foto: por qué y qué carta abrir. */
  autoPause?: { pause: boolean; reason: string; openCard: number | null; slowDown: boolean; card?: UICard };
  /** ⏩ activo. */
  fastForward?: boolean;
  /** Datos para pendientes, pistas y encargos: solo en las fotos lentas (como `colonists`). */
  slow?: SlowInfo;
  /** Encargos o hitos cumplidos desde la foto anterior (títulos). */
  goalsDone?: { id: string; titulo: string; clase: "encargo" | "hito" }[];
  /** Casillas con recolección automática pendiente en el nivel visible (x, y alternados). Sin marca en el mapa. */
  forage?: Int16Array;
  /** Sequías, parte 1: llueve la lluvia que terminó una sequía (la pantalla la dibuja mientras venga). */
  lluvia?: boolean;
  /** Animales del nivel visible (FAUNA_STRIDE valores por animal, ver F_* y FA_*). */
  fauna?: Int16Array;
  /**
   * Material de cada casilla del nivel visible (GameMap.mats, MAPA-01). Solo viene cuando cambió (otro nivel o el mapa
   * cambió); si falta, vale el anterior.
   */
  mats?: Uint8Array;
  /** Hogueras del nivel visible: x, y, estado (bits HEARTH_LIT, HEARTH_DOZING, HEARTH_VELA), de a tres. */
  hearths?: Int16Array;
  /**
   * Fase 6e (systems/vista.ts): objetos del nivel visible que muestran un saber, de a cuatro: tipo, x, y, n.
   * Tipo 1 = tabla de muescas (n = muescas marcadas); tajada 3: 2 ahumadero (n = 1 si humea), 3 vasijas (n = cuántas),
   * 4 horno (n = 1 con fuego), 5 estantes de la despensa, 6 círculo de los mayores, 7 piedra de rito (n = oficio).
   */
  vista?: Int16Array;
  /** Fase 6g, tramo 3: el motivo de la cultura de la colonia (índice de MOTIVOS), para dibujar su estilo. */
  estilo?: number;
  /**
   * Fase 6d (sucesos raros, src/core/events/rarezas): señales en curso del nivel visible, de a tres: x, y, marca
   * (MarcaRara de src/content/rarezas.ts: 1 gas, 2 alguien perdido, 3 grietas, 4 moho, 5 carne). Viajan en cada foto.
   */
  rarezas?: Int16Array;
  /** Fase 6e: el último momento de primera vez (solo viene cuando cambia; la pantalla muestra la tira una vez). */
  momento?: MomentoMsg;
  /**
   * Fase 6a (systems/obras.ts): obras solas del nivel visible, de a cuatro: x, y, tipo (ObraTipo: 1 jergón, 2 rincón) y
   * estado (0 fantasma, 1 en obra, 2 hecha).
   */
  obras?: Int16Array;
  /** Fase 6a: casillas "No aquí" del nivel visible (x, y alternados). */
  noObras?: Int16Array;
  /**
   * Fase 5: el saber de la colonia (lo sabido, lo olvidado y las líneas de indagación). Solo viene en las fotos lentas
   * y cuando cambió; si falta, vale el anterior. `null` = la partida no tiene el módulo del saber.
   */
  saber?: SaberData | null;
  /** Fase 5: la era, sus cinco medidores, la transición o el retroceso. Como `saber`: solo cuando cambia. */
  era?: EraView | null;
  /**
   * Fase 7b: el botón 🏘 Pueblo. `n`: ciudades (con la expedición en camino); `nombre`: la que miras; `abre`: se
   * muestra (desde el Asentamiento o con más de una ciudad). Sin el módulo, falta.
   */
  pueblo?: { n: number; nombre: string; abre: boolean };
  /**
   * LUGAR-01: casillas del nivel visible con agua a FARM_WATER_RADIUS o menos (1/0), mientras la herramienta 🌱 está
   * elegida y el lugar tiene huertos secos (dryFarmPct < 100). Solo viene cuando cambia; vacío = sin máscara.
   */
  farmWater?: Uint8Array;
  /**
   * Fase 6b ("Agua viva", systems/agua.ts): estado de cada casilla del nivel visible (0 = no es agua, 1 = llena,
   * 2 = baja, 3 = seca). Solo viene cuando cambia (otro nivel, una cuenca o el agua del mapa); si falta, vale el anterior.
   */
  waterState?: Uint8Array;
  /**
   * Fase 6b, segunda parte (systems/agua-obras.ts, AguaObj): objetos del agua del nivel visible, de a cuatro: tipo, x, y,
   * estado (puesto de pesca, nasa, pozo, acequia, gota de "Detrás hay agua", vega avisada, limo, grieta). Solo viene
   * cuando cambia; si falta, vale el anterior.
   */
  aguaObj?: Int16Array;
  /**
   * Menú 🔨 (systems/construir.ts, `acabadosNivel`): acabados del nivel visible, de a cuatro: x, y, bits (1 pulida,
   * 2 losa, 4 grabado) y material de la losa. Solo cuando cambia.
   */
  pulidas?: Int16Array;
  /** Fase 7, tramo 2 (src/core/sociedad `nivel`): marcas de la sociedad del nivel visible, de a cuatro. Solo cuando cambia. */
  sociedad?: Int16Array;
  /**
   * Ficha 15 (systems/plano.ts `nivel`): el plano de la colonia en el nivel visible: [nx, ny, enNivel, P, R] y por zona
   * [x0, y0, tipo, flags]. Solo cuando cambia.
   */
  plano?: Int16Array;
  /**
   * Fase 6f ("Huertos vivos", systems/huertos.ts `plots`): por casilla de bancal del nivel visible, x, y, aspecto
   * (LOOK_*), % y lo que falta (PLOT_STRIDE valores). Solo viene cuando cambia; si falta, vale el anterior.
   */
  plots?: Int32Array;
  /** Fase 6f: el semillero del nivel visible (x, y, llenado 0..2), o vacío si no hay. Como `plots`. */
  semillero?: Int32Array;
  /**
   * Arreglos f7 (ficha G31; elaboracion/oficios.ts `oficiosNivel`): lo de los oficios del nivel visible, de a tres:
   * x, y y tipo (17 la manta sobre una cama, 18 las tablas secándose junto al banco). Viene en cada foto (son pocas).
   */
  oficios?: Int16Array;
  /** Prototipo 3D (tres.html): solo si la pantalla mandó "tres" (TresFoto). */
  tres?: TresFoto;
  /** Fase 9 (contrato en guerra/api.ts): guerra y paz para el panel ⚔ (lo llenan 9a y 9b; lo dibuja 9f). */
  guerra?: GuerraView;
  /** Fase 8e (criaturas, contrato C0): bestiario, Grandes, rastros, nidos y velos. Solo cuando cambia; nadie lo llena aún. */
  criaturas?: import("./criaturas/api").CriaturasVista;
  /** Enfermería y zonas (contrato EZ0, zonas/api.ts): las zonas y destinos del jugador (lo llena Z1; lo dibuja Z2). */
  zonas?: import("./zonas/api").ZonasView;
  /** Enfermería y zonas (contrato EZ0, enfermeria/api.ts): heridos, cola y cuartos de curar (lo llena E1; lo dibuja E5). */
  enfermeria?: import("./enfermeria/api").EnfermeriaView;
  /**
   * Fase 9, tramo 9b (`defensaOf(sim).capa(z)`): lo de la defensa en el nivel visible, de a seis valores (tipo, x, y,
   * a, b, c; tipos DEF_* de src/core/defensa): puerta, vigía, zanja, humo, techo suelto, poste de golpes, estandarte,
   * piedra de los caídos, tiendas y fogata del campamento enemigo, enemigos, y por agente la guardia (escudo y casco),
   * los caídos y las secuelas. Solo viene si hay algo.
   */
  defensa?: Int16Array;
  /**
   * Fase 9, tramo 9f (src/client/guerra-vista.ts, en cada foto, solo si hay algo): el enviado que camina a la piedra
   * con su vara (W11), las prendas de otro pueblo que viven aquí (W12) y el choque en curso para que se lea de un
   * vistazo (quién pelea, quién cae y por qué). Lo dibujan src/tres/modelos/guerra.ts y el aviso del choque.
   */
  guerra3d?: GuerraTres;
  /**
   * La guerra, parte 2 (solo durante una batalla): nuestras escuadras con su papel, modo, ruta y gente, para los
   * estandartes y el panel de escuadras (src/client/batalla-ui.ts). Lo arma `Defensa.vistaBatalla()`.
   */
  batalla?: BatallaVista;
  /**
   * Enfermería E5 (src/client/enfermeria-vista.ts, en cada foto mientras haya enfermería): las camas de curar con su
   * mancha y el cuidado de cada colono (acostado, al hombro, arrodillado, venda, tablilla, fiebre). Lo dibujan
   * src/tres/modelos/enfermeria.ts y las partes de la enfermería al final de colono.ts.
   */
  enfermeria3d?: EnfermeriaTres;
  /**
   * Fase 8e, tramo C5c (src/core/criaturas/piezas.ts, `piezasCriaturaFoto`, en cada foto, solo si alguien lleva una):
   * de a dos, agente y bits PC_*: el abrigo de piel blanca y las placas de la rodela y del casco. Lo dibuja colono.ts.
   */
  piezasCriatura3d?: Int32Array;
  /**
   * Las cadenas (src/core/caos, D1; Ficha 19), en cada foto solo mientras haya fuego o ceniza: de a cinco
   * [x, y, z, tipo (1 fuego, 2 ceniza), fuerza 0..3]. Lo dibujan src/tres/modelos/caos.ts y render.ts.
   */
  incendio?: Int16Array;
  /**
   * Fase 8e, tramo C5e (src/core/criaturas/piezas.ts, `trofeosFoto`, en cada foto, solo si hay trofeos en la repisa del
   * nivel que se mira): de a cuatro, x e y de la repisa, la forma del trofeo (bits TRO_*) y sus raspaduras (0 a 3).
   * Lo dibuja src/tres/modelos/trofeos.ts, colgados en la pared sobre la repisa.
   */
  trofeos3d?: Int32Array;
  /**
   * Fase 10, tramo 10·0 (contrato en src/core/edades/api.ts): lo que la vista 3D (10i) dibuja de las eras 3 a 6
   * (carboneras, vehículos, máquinas y redes de fuerza, el Mar de Brasa). La arma src/client/edades-vista.ts (10i) y
   * viaja SOLO CUANDO CAMBIA (si falta, vale la última; `{}` borra todo). Lo agregado por 10i, en `EdadesPantalla`.
   */
  edades?: EdadesFoto & EdadesPantalla;
  /**
   * Fase 11, tramo 11j (Ficha 11j de docs/diseno.md): lo que la vista 3D dibuja de las eras 7 a 9 (`IndustriaFoto` del
   * contrato y `IndustriaPantalla`). La arma src/client/industria-vista.ts y viaja SOLO CUANDO CAMBIA (si falta, vale
   * la última; `{}` borra todo).
   */
  industria?: import("./industria/api").IndustriaFoto & IndustriaPantalla;
}

/**
 * El saber tal como lo ve la pantalla (fase 5). Las vistas son las del contrato (src/core/saber/api.ts); el worker
 * agrega el colono (`agent`) de cada portador, aprendiz y asignado, para abrir su ficha y mandar órdenes.
 */
export interface SaberData {
  known: SaberUI[];
  lines: LineaUI[];
  /** Fase 6e: el Libro de inventos (una página por saber sabido u olvidado), si hay crónica o primeras veces. */
  libro?: LibroPagina[];
  /** Fase 6e, tajada 3: Novedades (las primeras veces, de la más nueva a la más vieja; `espera`: todavía no salió). */
  novedades?: NovedadMsg[];
}

/** Fase 6e, tajada 3: una novedad del panel Saber. */
export interface NovedadMsg {
  id: string;
  name: string;
  text: string;
  tick: number;
  x: number;
  y: number;
  z: number;
  espera: boolean;
}

/** Fase 6e: la primera vez que se usó un descubrimiento, para la tira, el brillo y "Ver". */
export interface MomentoMsg {
  seq: number;
  id: string;
  name: string;
  text: string;
  tick: number;
  x: number;
  y: number;
  z: number;
  agent: number;
}

/** Fase 6e: una página del Libro de inventos. */
export interface LibroPagina {
  id: string;
  name: string;
  /** 2 sabido, 3 olvidado. */
  state: number;
  /** El nombre en la lengua de la colonia y su traducción (si hay lengua). */
  word?: string;
  gloss?: string;
  /** Quién tuvo la idea y quién la terminó (nombres), el año y la chispa. Sin ellos: lo sabían los fundadores. */
  idea?: string;
  hecho?: string;
  year?: number;
  why?: string;
  /** Lo que dejó en la crónica: la primera vez que se usó ("Día 3 de otoño, año 4: …"). */
  primera?: string;
  /** Lo que se ve de él hoy (seVe.vista). */
  vista?: string;
  /** Fase 6g, tramo 3: "Primer objeto: …, de Orla, año 3. Hay 11 vasijas; la mejor, fina, de Bruni." */
  objeto?: string;
  /** REV6C-03: lo que le falta para verse ("Todavía no se ve: falta una hoguera encendida."). */
  falta?: string;
  /** Portadores vivos. */
  carriers: number;
  /** Año en que se olvidó (si está olvidado). */
  lostYear?: number;
}
export type SaberUI = SaberView & {
  /** REV6C-03: lo que le falta a su objeto para verse (como en el Libro). */
  falta?: string;
  /** Colono de cada portador y aprendiz (mismo orden que `carriers` y `learners`); −1 si no tiene. */
  carrierAgents?: number[];
  learnerAgents?: number[];
};
export type LineaUI = LineaView & {
  /** Colono del asignado (para la orden inquiry_assign), o −1. */
  assignedAgent?: number;
};

/** Quien podría indagar una línea (fase 5), de más a menos rápido: la lista del núcleo (SaberModule.candidates). */
export interface Candidate {
  agent: number;
  name: string;
  /** "curiosa, Artesanía 6: buena mano". */
  note: string;
  /** La línea que ya indaga, si alguna (la dejaría). */
  busy?: string;
  /** Días que tardaría si lo indaga (los mismos que mostraría la carta de la línea). */
  etaDays: number;
}

/** Ficha de un colono inspeccionado. */
export interface PersonMsg {
  type: "person";
  agent: number;
  card: PersonCard;
  priorities: number[];
  drafted: boolean;
  task: string;
  /** Murió: la ficha no ofrece órdenes y `task` dice la causa. */
  dead?: boolean;
  /** Relatos que sabe, su versión (F3-TRAD-01). */
  stories?: StoryView[];
  /** Su creencia ("Cree en Rigro"), o null sin espíritus. */
  belief?: { devocion: number; etiqueta: string; espiritu: string; espirituId: number } | null;
  /** Persona → colono, para abrir la ficha de padres, pareja e hijos desde la suya (solo los que tienen colono). */
  kin?: Record<number, number>;
  /** Migrante (MUNDO-03): el clan del mundo del que llegó (id y apellido), o null si es fundador o nació aquí. */
  origin?: { clan: number; name: string } | null;
  /** Fase 5: saberes que porta o aprende (lo arma el worker, saber-data.ts). */
  saberes?: { id: string; name: string; role: "porta" | "aprende"; pct?: number; only: boolean; risk: 0 | 1 | 2 }[];
  /** Fase 6a: su lugar para dormir, en una frase ("Duerme en su jergón, junto al fuego, con Ovo"), y su casilla (o -1). */
  lugar?: { text: string; x: number; y: number; z: number } | null;
  /** Fase 7, tramo 1 (src/core/sociedad): si habla por todos, lo suyo, su bando y sus agravios. */
  sociedad?: PersonaSociedad;
  /** Fase 6g: la pieza que lleva (G1): la línea "Lleva…", su tarjeta de tres líneas y la barra de cuatro tramos. */
  lleva?: PiezaCard | null;
  /** Fase 6g, tramo 2: lo que lleva en el cinto (odre) y puesto (abrigo), y el título de su oficio. */
  manos2?: { cinto?: string; ropa?: string; titulo?: string; mano?: string };
  /** Fase 8d (V8D-1): de qué figura del pasado desciende ("Nieta de …, que fundó …"), o null. */
  linaje?: string | null;
  /** Enfermería E1: la ficha de salud (herida, quién la atendió y cómo, riesgo, lugar en la fila) o ausente si está sano. */
  salud?: import("./enfermeria/api").HeridoVista;
  /** "Magia y dioses", MD2: el don, la hondura con su causa, lo arcano que sabe y si se le puede pedir que vele. */
  magia?: import("./magia").MagiaFicha;
  /** "Magia y dioses", MD3: "Maldito: {nombre}", por qué y cómo se levanta; ausente si no. */
  maldicion?: import("./dioses/maldiciones").MaldicionFicha;
}

/** Fase 6g: la tarjeta de una pieza (src/core/elaboracion `piezaVista`). */
export interface PiezaCard {
  l1: string;
  porque: string;
  hecho: string;
  lleva: string;
  pct: number;
  tramo: number;
  atadas: number;
  grado: number;
  /** Tramo 2: nombre en la lengua, dueño, marca del autor (25 bits, 5 × 5), estilo y lo demás (resina). */
  nombre?: string;
  dueno?: string;
  marca?: number;
  estilo?: string;
  extra?: string;
}

/** Fase 6g: la tarjeta de un objeto de la elaboración (src/core/elaboracion `tarjeta`). */
export interface ElabCard {
  titulo: string;
  lineas: string[];
  aviso: string;
  reserva?: { fam: number; nivel: number; porque: string };
  /** Fase 9, tramo 9c: el estante de armas ofrece "Armar a todos" (orden "armar"), con lo que cuesta. */
  armar?: { on: boolean; porque: string };
  mejor?: string;
  /** Tramo 2: los encargos abiertos y el "Encargar" de tres toques (forma, material, para quién). */
  encargos?: string[];
  encargar?: {
    formas: { f: number; nombre: string; falta: number }[];
    mats: { m: number; nombre: string; n: number; rara: boolean }[];
    personas: { pid: number; nombre: string }[];
    lleno: boolean;
  };
}

/** Tradición de la colonia (Menú → Tradición). */
export interface TraditionMsg {
  type: "tradition";
  relatos: StoryView[];
  perdidos: number;
  ultimosPerdidos: string[];
}

/** Panteón de la colonia (Menú → Espíritus). */
export interface PantheonMsg {
  type: "pantheon";
  espiritus: SpiritView[];
  creyentes: number;
  escepticos: number;
  /** "Magia y dioses" (MD1): los dioses despiertos y lo que les falta a los que juntan días; sin dioses, ausente. */
  dioses?: DiosesPanel;
  /** "Magia y dioses", MD2: lo arcano (ajuste, quienes lo usan, marcas, lugares), solo desde el primer uso. */
  magia?: import("./magia").MagiaPanel;
  /** "Magia y dioses", MD3: malditos, reliquias y a quién se le puede proponer una; ausente sin nada de eso. */
  maldiciones?: import("./dioses/maldiciones").MaldicionesPanel;
}

type DiosesVistaP = import("./dioses/api").DiosesVista;

/** MD1: lo que muestra el panel "Dioses y espíritus" (src/client/dioses-ui.ts). */
export interface DiosesPanel extends DiosesVistaP {
  /** Nombre de quien reza por todos ("" = nadie). */
  rezaNombre: string;
  /** Los espíritus de un credo que todavía no despiertan y lo que les falta. */
  faltas: { espiritu: number; nombre: string; falta: string[]; dias: number }[];
}

/** Un difunto en la lista de colonos (REV3-03): sigue ahí después del entierro. */
export interface GraveSummary {
  person: number;
  name: string;
  cause: string;
  /** Tick de la muerte. */
  tick: number;
  age: number;
}

/** Lápida de un difunto (REV3-03): fechas, causa con su causa de fondo, linaje y relatos que lo nombran. */
export interface GraveMsg {
  type: "grave";
  person: number;
  name: string;
  age: number;
  /** Tick de nacimiento (negativo o 0 para los fundadores, que llegaron ya grandes). */
  born: number;
  death: { cause: string; tick: number; text: string; why?: string };
  mother: KinRef | null;
  father: KinRef | null;
  partners: KinRef[];
  children: KinRef[];
  generation: number;
  /** Títulos de los relatos vivos que lo nombran. */
  stories: string[];
  /** Persona → colono de los parientes vivos (abren su ficha); los muertos abren su lápida. */
  kin: Record<number, number>;
}

/**
 * Una línea del registro de diagnóstico (src/client/registro.ts) que arma el worker: carga y guardado, ticks lentos
 * con su sistema, cartas, eras, muertes, nacimientos y llegadas, errores. `cuando`: la fecha de la partida.
 */
export interface DiagLine {
  n: "info" | "aviso" | "error";
  tema: string;
  texto: string;
  cuando?: string;
}

export type FromSim =
  | Snapshot
  | { type: "diag"; lines: DiagLine[] }
  /** Ciudades vecinas, parte 2: lo que dice el toque en la ciudad mirada (una línea). */
  | PersonMsg
  | { type: "saved"; data: ArrayBuffer; tag?: string }
  | { type: "loaded"; tag?: string }
  /** Asalto a cabos: una demo armó su partida nueva (la era que fija no es un cambio de era: sin cartel). */
  | { type: "demo_nueva" }
  | { type: "graves"; list: GraveSummary[] }
  | GraveMsg
  | { type: "hitos"; list: GoalView[] }
  | TraditionMsg
  | PantheonMsg
  /** Fase 7, tramo 1 (Menú → Quién habla); view null sin el módulo. */
  | { type: "sociedad"; view: SociedadView | null }
  /** Autonomía, tramo 4: la hoja "Lo que falta"; null sin el módulo. */
  | { type: "falta"; vista: FaltaVista | null }
  | WorldMsg
  | { type: "site"; eval: SiteEval }
  /** Fase 7b: la lista de ciudades del pueblo y si se puede fundar (respuesta a "pueblo", "ciudad_exp" y "ciudad_ir"). */
  | { type: "pueblo"; view: PuebloView | null; tierra?: TierraVista }
  | { type: "candidates"; line: string; list: Candidate[] }
  | TileMsg
  | ConstruirPreviaMsg
  | CavaPreviaMsg
  | CronicaMsg
  /** Respuesta a demo_agua: dónde mirar. */
  | { type: "demo_agua"; look: [number, number, number] | null }
  | { type: "error"; message: string; tag?: string }
  /** Fase 8d: lo de antes en la tarjeta del lugar (respuesta a "antes"). */
  | { type: "antes"; x: number; y: number; largo: "corta" | "media" | "larga"; resumen: import("./historia/resumen").ResumenAntes }
  /**
   * La colonia que cae (historia/caida.ts): una caída de la partida (la de todos, la de los que se fueron o la de una
   * ciudad). La pantalla la guarda por mundo para la próxima partida; `fin`: la partida terminó (pantalla de la caída).
   */
  | { type: "caida"; caida: import("./historia/caida").Caida; fin: boolean; dejar?: { ok: boolean; causa: string } };

/** Fase 6f (systems/huertos.ts `plots`). */
/** Lo que la pantalla dibuja: por casilla de huerto del nivel (x, y, aspecto, %, falta). */
export const PLOT_STRIDE = 5;
/** Bits del aspecto (Snapshot.plots): etapa (3), cultivo (2), peste (2), etapa de la peste (2), cama, maleza (2), sembrada, centro. */
export const LOOK_STAGE = 0,
  LOOK_CROP = 3,
  LOOK_PEST = 5,
  LOOK_PSTAGE = 7,
  LOOK_BED = 9,
  LOOK_WEED = 11,
  LOOK_SOWN = 13,
  LOOK_CENTER = 14;

/**
 * Ficha G32 (la ropa del oficio): bits de A_FLAGS de la mano vieja, libres desde la 6g (CIE6-16; 0x10 es FLAG_AZUELA).
 * Quien cuida la tina de curtir lleva el delantal (FLAG_CURTE); el abrigo de cuero curtido trae abarcas (FLAG_ABARCAS);
 * el abrigo es de tela (FLAG_TELA, con FLAG_ABRIGO). Los dibuja client/hecho-aparte.ts.
 */
export const FLAG_CURTE = 0x20, FLAG_ABARCAS = 0x40, FLAG_TELA = 0x80;

/**
 * Prototipo 3D (tres.html, src/tres/): lo que viaja en cada foto mientras la pantalla 3D lo pidió (ToSim "tres").
 * Bloques de TRES_B×TRES_B casillas de un nivel que cambiaron desde la foto anterior (todos la primera vez): id del
 * bloque (z·bw·bh + by·bw + bx) y, por cada uno, sus TRES_B² casillas, materiales y marcas seguidos. Con "tres" la
 * foto trae aquí los colonos de los niveles pedidos (`agents`) y el nivel de cada uno (`agentZ`), en el mismo orden.
 */
export const TRES_B = 16;
/** Muros, parte 3: en `TresFoto.muros`, los valores desde aquí son losas (TRES_LOSA + era); los de abajo, muros (1 + era). */
export const TRES_LOSA = 128;
/**
 * Muros, parte 4 ("Salas bajo tierra"): bits de más en `TresFoto.muros`. En una casilla abierta, TRES_MARCO es la boca
 * de una sala de la colonia (marco de madera; con o sin losa: la losa queda en TRES_LOSA + era, era < 64). En una roca
 * o mena bajo tierra, TRES_PULIDA (pared pulida, con zócalo y cornisa) y TRES_GRABADA (con su friso grabado); el muro
 * levantado sigue en 1 + era (era < 64) en los seis bits de abajo.
 */
export const TRES_MARCO = 64;
export const TRES_PULIDA = 64;
export const TRES_GRABADA = 128;
/** Los seis bits de abajo: la era (+ 1) del muro levantado o de la losa. */
export const TRES_ERA = 63;
export interface TresFoto {
  /** Tramo 2: ids en 32 bits (mapas grandes) y solo de los niveles pedidos (ToSim "tres" z0–z1). */
  bloques: Uint32Array;
  tiles: Uint8Array;
  mats: Uint8Array;
  marks: Uint8Array;
  /**
   * Muros de verdad, parte 1 (2026-12-26): por casilla de los mismos bloques, 0 si no es un muro levantado por la
   * colonia (`Construir.muros`) y 1 + su estilo si lo es (estilo 0 = Piedra Viva; la era de cada muro llega con la
   * parte 5). Ausente si ningún bloque de la foto tiene muros (entonces valen 0).
   * Muros, parte 3 ("Pisos y caminos"): en un suelo de losas (`Construir.losas`, casilla abierta) vale TRES_LOSA + la
   * era con que se dibuja la losa (lajas, losas o adoquín). El material de la losa ya viaja en `mats`.
   */
  muros?: Uint8Array;
  /** Tramo 2: los colonos de los niveles pedidos (como `Snapshot.agents`, que sigue siendo solo del nivel visible). */
  agents: Int16Array;
  /** El nivel de cada colono de `agents`, en el mismo orden. */
  agentZ: Uint8Array;
  /** Animales y hogueras de cada nivel (como `Snapshot.fauna` y `Snapshot.hearths`), índice = z. */
  fauna: Int16Array[];
  hearths: Int16Array[];
  /** Bloques de los niveles pedidos que siguen sin mandar (llegan en las fotos siguientes). */
  pendientes: number;
  /** ms que tomó armar esto en el worker. */
  ms: number;
  /** "Magia y dioses" (MD5): altares, luces y avatar de los niveles pedidos. Ausente hasta MD1/MD5. */
  dioses?: import("./dioses/api").DiosesFoto;
  /** "Magia y dioses" (MD2 → MD5): marcas, lugares de poder y quienes usan lo arcano de los niveles pedidos. */
  magia?: import("./magia").MagiaFoto;
}

/**
 * Fase 9, tramo 9c (src/core/elaboracion/armas.ts; fichas W1–W3 y W17): cuando el colono se arma, A_GEAR lleva un
 * ARMA en vez de una herramienta. La mano va de 32 en adelante (el 2D las dibuja como la mano vacía: HAND_COUNT es 20);
 * los bits 6–9 son el tinte del arma, 10–11 el escudo (0 nada, 1 mimbre o fibra, 2 piel o cuero, 3 bronce), 12–13 el
 * casco (0 nada, 1 piel, 2 cuero curtido, 3 metal) y 14 si el arma está gastada. 32 = sin arma pero con escudo o casco.
 */
export const MANO_ARMA = { soloArmadura: 32, honda: 33, maza: 34, lanzaGuerra: 35, hacha: 36, hoja: 37 } as const;
export const MANO_ARMA_DESDE = 32, MANO_ARMA_HASTA = 37;
export const gearArma = (mano: number, tinte: number, escudo: number, casco: number, gastada: boolean): number =>
  (mano & 63) | ((tinte & 15) << 6) | ((escudo & 3) << 10) | ((casco & 3) << 12) | (gastada ? 1 << 14 : 0);
export const escudoDeGear = (g: number): number => ((g & 63) >= MANO_ARMA_DESDE ? (g >> 10) & 3 : 0);
export const cascoDeGear = (g: number): number => ((g & 63) >= MANO_ARMA_DESDE ? (g >> 12) & 3 : 0);

/** Fase 9, tramo 9f: lo de la guerra que ve la pantalla en cada foto (`Snapshot.guerra3d`; lo arma src/client/guerra-vista.ts). */
export interface GuerraTres {
  /** Enviados (W11): del borde (`de`) a la piedra del trato (`a`); `p` lo hecho del camino (1 = esperando la respuesta). */
  enviados: { clan: number; nombre: string; de: [number, number]; a: [number, number]; p: number }[];
  /** Prendas de otro pueblo que viven aquí (W12): persona, clan y cuánto se parece ya su ropa a la nuestra (0..1). */
  prendas: { persona: number; clan: number; mezcla: number }[];
  choque: ChoqueVista | null;
  /**
   * Peleas, parte 1 (2026-12-26): el choque que acaba de terminar, unos ticks más (el último lance entero y la huida),
   * para que la vista 3D dibuje el golpe que lo decidió. El aviso de arriba usa solo `choque`. Solo vista: no se guarda.
   */
  peleaFin?: ChoqueVista & { fin: "nosotros" | "ellos" | null };
}

/** Peleas, parte 1: con qué pega quien da el golpe (la vista elige el movimiento: estocada, mazazo, hachazo…). */
export type ArmaGolpe = "lanza" | "maza" | "hacha" | "espada" | "honda" | "punos" | "garra" | "mordida";
/** Peleas, parte 1: dónde da el golpe (sale de la clase de la herida, como la venda de la enfermería). */
export type SitioGolpe = "cabeza" | "brazo" | "torso" | "pierna";

/** Un choque en la ciudad mirada, para leerlo de un vistazo (aviso arriba y marcas en 3D). */
export interface ChoqueVista {
  /** Para rearmar el aviso solo si cambió. */
  clave: string;
  donde: "campo" | "boca" | "puerta";
  lance: number;
  max: number;
  /** Los de enfrente: nombre ("los Rok"), clan (para el color; 7 sin clan), cuántos quedan de pie y cuántos cayeron. */
  ellos: { nombre: string; clan: number; n: number; bajas: number; bestia: boolean; /** Peleas, parte 2 (2026-12-26): la Grande que pelea (su id), para dibujar su cuerpo y no el bulto. Solo vista. */ grande?: number };
  /** Aguante de cada lado (0..100: a 0 cede). */
  aguante: [number, number];
  /** Los nuestros en el frente (agentes) y los que cayeron (agentes). */
  nos: number[];
  caidos: number[];
  /** Dónde está el frente (casilla x, y, z). */
  frente: [number, number, number];
  /** Los golpes del último lance (los nuestros con nombre; los suyos, con quién los dio). */
  golpes: {
    a: number; bando: 0 | 1; grado: "leve" | "grave" | "muerte"; nombre: string; de: string;
    /**
     * Peleas, parte 1 (solo vista, no cambia la partida): el nuestro que lo da (bando 1; −1 si es de ellos), el
     * enemigo dibujado que lo da (bando 0) o lo recibe (bando 1, si no cae; −1 si no hay), el arma de quien pega y dónde
     * da. La simulación no guarda quién pegó: se elige entre los que pelean con un hash fijo del lance y el golpe.
     */
    deAg: number; ix: number; arma: ArmaGolpe; sitio: SitioGolpe;
    /** La guerra, parte 1: el tick del golpe en la batalla de verdad (la vista lo hace tocar ahí, no repartido). */
    t?: number;
  }[];
  /** Peleas, parte 1: tick en que empezó el lance (los golpes se reparten en la hora que sigue). */
  inicio: number;
  /** Peleas, parte 1: cuántos de ellos cayeron en este lance (los que la vista tumba durante el lance). */
  bajasLance: number;
  /** Por qué va como va: las causas del primer lance (fuerza, lugar, trampas, armas). */
  causas: string[];
  /**
   * Peleas, parte 8 ("Miedo de verdad", solo Clásico y Desquiciado): los nuestros que se helaron en este lance (no pegan
   * ni esquivan: se cubren) y los que huyeron en él (corren hacia la colonia). Agentes. Sin miedo, no viene.
   */
  miedo?: { helados: number[]; huyen: number[] };
}

/**
 * Enfermería E5: lo que la vista 3D dibuja de la enfermería (`Snapshot.enfermeria3d`; lo arma src/client/enfermeria-vista.ts).
 * `camas`, de a ENF3_CAMA: x, y, z, mancha (0 limpia … 3 muy manchada), ocupada (0/1) y tendida (1: la lavaron hoy y la
 * manta se seca al lado). `cuidado`, de a ENF3_CUIDADO: agente, bits CUI_* y el otro agente (quien lo lleva o a quien
 * lleva; −1). `musgo`: 1 si la colonia sabe la Hierba de la herida (los manojos del rincón, verdes; si no, secos).
 */
export interface EnfermeriaTres {
  camas: number[];
  cuidado: number[];
  musgo: number;
  /** E4: la cortina en la boca de cada lugar de aislar ocupado (de a 3: x, y, z). Solo si hay aislados. */
  cortinas?: number[];
}
export const ENF3_CAMA = 6, ENF3_CUIDADO = 3;
/** La pose del cuidado (bits 0–2 de CUI): arrodillado atendiendo, cargando al hombro, acostado, llevado al hombro. */
export const CUI_POSE = 7, CUI_ARRODILLA = 1, CUI_CARGA = 2, CUI_ACOSTADO = 3, CUI_CARGADO = 4;
/** Lo que tiene en la mano quien atiende (bits 3–4): 1 cuenco (lavar), 2 hilo (coser), 3 dos varas (entablillar). */
export const CUI_MANO_SHIFT = 3, CUI_MANO_CUENCO = 1, CUI_MANO_HILO = 2, CUI_MANO_VARAS = 3;
/** Lo que se ve en el herido. */
export const CUI_VENDA_CABEZA = 32, CUI_VENDA_BRAZO = 64, CUI_VENDA_PIERNA = 128, CUI_TABLILLA_BRAZO = 256, CUI_TABLILLA_PIERNA = 512,
  CUI_CABESTRILLO = 1024, CUI_FIEBRE = 2048, CUI_EN_CAMA = 4096;
/** E4 (males.ts): tose (soplos al toser) y lleva la manta parda sobre los hombros (con un mal, mientras no sana). */
export const CUI_TOS = 8192, CUI_MANTA = 16384;

/**
 * Fase 8e, tramo C5c: bits de `Snapshot.piezasCriatura3d`. PC_ABRIGO_BLANCO: el abrigo de piel blanca de escarchón; la
 * placa de la rodela (bits 1–2) y del casco (bits 3–4): 1 quitina, 2 escama en placa (`placaVista` de content/formas.ts).
 */
export const PC_ABRIGO_BLANCO = 1, PC_RODELA_SHIFT = 1, PC_CASCO_SHIFT = 3, PC_PLACA = 3;

/** CAVA-02 (ficha 16b): la prueba de Mover una sala (query "cava_mover"): si cabe, sus casillas (x, y) del nivel z. */
export interface CavaPreviaMsg {
  type: "cava_previa";
  pos: number;
  to: number;
  ok: boolean;
  z: number;
  /** x, y alternados (vacío si no cabe). */
  celdas: number[];
  texto: string;
  /** Donde está hoy la sala (x, y alternados, nivel `antesZ`): su fantasma se esconde mientras se prueba otro sitio. */
  antes: number[];
  antesZ: number;
}

/**
 * Fase 8e, tramo C5e: la forma de un trofeo en `Snapshot.trofeos3d`. Bits 0–1: TRO_CUERNO, TRO_CRIN o TRO_GRANDE. Para
 * los restos de una Grande: su cuerpo (bits 2–4, índice de CUERPOS), su piel (5–8, índice de PIELES + 1; 0 sin) y su
 * arma (9–12, índice de ARMAS + 1; 0 sin) de src/core/criaturas/api.ts, su tamaño (13–14) y el lado de su herida vieja
 * (15–16: 0 ninguna, 1 izquierda, 2 derecha).
 */
export const TRO_CUERNO = 0, TRO_CRIN = 1, TRO_GRANDE = 2, TRO_TIPO = 3;
export const TRO_CUERPO_SHIFT = 2, TRO_PIEL_SHIFT = 5, TRO_ARMA_SHIFT = 9, TRO_TAMANO_SHIFT = 13, TRO_HERIDA_SHIFT = 15;
export const TROFEO_STRIDE = 4;

/**
 * Fase 10, tramo 10i (Ficha 10i de docs/diseno.md): lo que `Snapshot.edades` agrega al `EdadesFoto` del contrato. Lo
 * arma src/client/edades-vista.ts en el worker (solo lee) y lo dibuja src/tres/modelos/edades.ts.
 */
export interface EdadesPantalla {
  /** 10e: de a dos, casilla y objeto (`OBJ_EDADES` 81 balanza, 82 puesto, 83 peaje, 84 ceca), junto al fuego más viejo. */
  mercado?: Int32Array;
  /** 10c: de a cuatro, casilla del archivo, tablillas crudas, cocidas y libros. */
  archivo?: Int32Array;
  /** De a dos, agente y pose de las manos (`POSE_EDAD`): quien sopla, palea, martilla o empuja, a la vista. */
  poses?: Int32Array;
}
/** Poses de las manos de las eras (`EdadesPantalla.poses`): las dibuja colono.ts. */
export const POSE_EDAD = { soplar: 1, palear: 2, martillar: 3, empujar: 4 } as const;
/** Fase 10, tramo 10i: la tarjeta de lo de las eras en una casilla (`TileMsg.edades`), la pinta src/client/edades-ui.ts. */
export interface EdadesTarjeta {
  /** La obra de fuerza (src/core/fuerza `tarjeta`) con la barra de su red (`pct` 0..100, `texto` "Fuerza 60/100: …"). */
  obra?: { titulo: string; lineas: string[]; botones: { act: string; label: string }[]; red: { texto: string; pct: number } | null; pos: number };
  /** El piso de carro de la casilla y los vehículos que hay en ella. */
  camino?: string;
  vehiculos?: string[];
  /** El mercado (al tocar la balanza, el puesto, el peaje o la ceca): `MercadoVista` de src/core/mercado. */
  mercado?: import("./mercado").MercadoVista & { umbral: number };
}

/**
 * Fase 11, tramo 11j (Ficha 11j de docs/diseno.md): lo que `Snapshot.industria` agrega al `IndustriaFoto` del
 * contrato. Lo arma src/client/industria-vista.ts en el worker (solo lee) y lo dibuja src/tres/modelos/industria.ts.
 * Casillas como índice del mapa (i = (z·h + y)·w + x); rectángulos en x, y de la superficie (valen en todo nivel).
 */
export interface IndustriaPantalla {
  /** 11a y 11g: de a dos, casilla y objeto (`OBJ_INDUSTRIA`) de lo que todavía está en obra (el andamio). */
  enObra?: Int32Array;
  /** 11a: la línea de vapor, de a dos: casilla, hecha (0/1). */
  lineaVapor?: Int32Array;
  /** 11b: el velo de humo, de a cinco: x0, y0, x1, y1 del barrio y su humo 0..100. */
  velos?: Int32Array;
  /** 11b: chimeneas altas (de a dos: casilla, hecha), filtros (casilla), jaulas (casilla, calla) y cuencas (casilla, suciedad). */
  chimeneas?: Int32Array;
  filtros?: Int32Array;
  jaulas?: Int32Array;
  cuencas?: Int32Array;
  /** 11c: los barrios con red, de a seis: x0, y0, x1, y1, luz (0/1) y prioridad. */
  oscuros?: Int32Array;
  /** 11d: las obras de barrio, de a tres: casilla, objeto (105 fábrica, 106 fuente, 107 escuela), fantasma (0/1). */
  obrasBarrio?: Int32Array;
  /** 11d: los barrios trazados, de a seis: x0, y0, x1, y1, uso (índice de `USOS_BARRIO`) y lo que falta (bits de `SERVICIOS`). */
  rects?: Int32Array;
  /** 11e: de a dos, casilla y objeto (108 estación, 109 telégrafo, 110 boca del túnel), junto al fuego más viejo. */
  tren?: Int32Array;
  /** De a dos, agente y pose (`POSE_INDUSTRIA`): el fogonero que palea, mira el manómetro o golpea la llave; quien cierra la puerta. */
  poses?: Int32Array;
  /** Lo pone la pantalla (no el worker) mientras la lente de la ciudad está abierta: el 3D tiñe cada barrio. */
  lente?: number;
  /** La lente de la ciudad: cada barrio con su uso, prioridad, gente y lo que le falta; las líneas del tren; las tomadas. */
  ciudad?: IndustriaCiudad;
}
/** Usos de un barrio en el orden de `IndustriaPantalla.rects` (los de `UsoBarrio` del contrato). */
export const USOS_BARRIO = ["vivienda", "talleres", "almacenes", "fabricas", "mixto"] as const;
/** Poses de las manos de las eras 7 a 9 (palear es la de la 10i). */
export const POSE_INDUSTRIA = { palear: 2, manometro: 5, llave: 6, puerta: 7 } as const;
/** Fase 11, tramo 11j: la tarjeta de lo de las eras 7 a 9 en una casilla (`TileMsg.industria`), la pinta src/client/industria-ui.ts. */
export interface IndustriaTarjeta {
  /** La obra de la casilla: de qué tramo es (para mandar la orden), título, líneas y botones (`act` del tramo). */
  obra?: { de: "vapor" | "rayo" | "sellado" | "sucio" | "barrios"; titulo: string; lineas: string[]; botones: { act: string; label: string }[]; pos: number };
  /** La barra de la red del rayo (`texto` "Rayo 160/200 · …", `pct` lo que se cubre de lo pedido). */
  red?: { texto: string; pct: number };
  /** El humo del barrio, el agua sucia y el gas de la galería (`Sucio.tarjeta`). */
  sucio?: string[];
  /** El barrio de la casilla (11d). */
  barrio?: { id: number; nombre: string; es: string; uso: string; prioridad: number; falta: string[]; gente: number };
}

/** 11j: lo que lista la lente de la ciudad (viaja con `Snapshot.industria`, solo cuando cambia). */
export interface IndustriaCiudad {
  barrios: { id: number; nombre: string; es: string; uso: number; prioridad: number; gente: number; falta: string[] }[];
  tren: string[];
  tomadas: { nombre: string; estatuto: "ocupada" | "tomada"; ganas: number; murmura: number; guardias: number }[];
}

/** Fase 6c-3, tajada 3: la tierra del valle en el panel 🏘 Pueblo (tamaño, por qué no de cada lado, avance de la franja o −1). */
export interface TierraVista {
  w: number;
  h: number;
  este: string;
  sur: string;
  pct: number;
}

/** La guerra, parte 2: lo que la pantalla sabe de la batalla en curso (`Snapshot.batalla`). */
export interface BatallaVista {
  id: number;
  plan: number;
  esperan: boolean;
  escuadras: import("./batalla/escuadras").EscuadraVista[];
  /** La guerra, parte 3: las escuadras de ellos que los nuestros ven (no se tocan) y el último grito de su jefe. */
  ellos?: import("./batalla/escuadras").EscuadraEllos[];
  grito?: string;
  /**
   * La guerra, parte 8, la vista (2026-12-27; solo lectura): la era de cada lado, [nuestra, de ellos] (−1: sin era, la
   * de antes), para el estandarte y lo que lleva cada uno en 3D. Sin el módulo de las eras no viene.
   */
  er?: [number, number];
  /**
   * Lo que pelea cada uno, de a `KIT_STRIDE`: clave (el agente que dibuja la vista; los de ellos sin cuerpo de agente,
   * −1 − su ranura), lado (0 nuestro, 1 de ellos), papel de su escuadra (+ 8 si es el cabo) y su tiro (`Tiro`). Solo
   * con `er`; los caídos no van.
   */
  kit?: number[];
}
export const KIT_STRIDE = 4;
