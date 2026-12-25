/**
 * Eras jugables (2026-12-25, rama `eras-jugables`, fila 11h de "Fase 11: tramos paralelos y sus contratos"): las eras
 * 7 a 9 (Vapor, Rayo, Estrellas Profundas) como `EraDef` desde `PASOS_INDUSTRIA` (src/content/industria.ts), las
 * crisis `era7_*` a `era9_*` que nombran sus formas y lo que rompe cada forma a mitad del paso. src/content/eras.ts
 * las suma al final de `ERAS_DEF`, `EVENTOS_ERAS`, `MODIFICADORES`, `CRISIS_ETAPA` y `CAOS_TX`. Solo datos; no importa
 * eras.ts en tiempo de ejecución (eras.ts importa este archivo). Ids y orden se guardan. Textos propios.
 */
import type { EraDef } from "./eras";
import type { Medidor } from "../core/saber/api";
import { PASOS_INDUSTRIA } from "./industria";
import { armarCrisis, lim, type CaosDef, type CrisisArmadas, type CrisisDef } from "./eras-crisis";

const M5 = (v: number): Record<Medidor, number> => ({ energia: v, poblacion: v, conocimiento: v, instituciones: v, estabilidad: v });

/** Las eras 7 a 9 (índices 6 a 8 de `ERAS`). Desde el Vapor, la potencia de la red entra al medidor de energía. */
export const ERAS_DEF_7_9: readonly EraDef[] = [
  {
    id: "vapor",
    name: "Era del Vapor",
    text: "El fuego saca el agua, mueve las máquinas y llena los barrios de humo.",
    umbral: M5(80),
    piso: M5(30),
    metas: {
      diasComida: 60, enanosPorHoguera: 6, combustiblePorEnano: 8, aniosExcedente: 8, poblacion: 400, nacidos: 100,
      claves: { polvora_imprenta: 50, vapor: 50 }, maestros: 30, especialistasPct: 65, relatos: 28, saberInstitucional: 5, diasSinHambre: 50,
      potenciaPorEnano: 2,
    },
    salida: true,
    ...PASOS_INDUSTRIA.vapor,
  },
  {
    id: "rayo",
    name: "Era del Rayo",
    text: "El rayo atado alumbra los barrios, corre por el hilo y guarda la noche en jarras.",
    umbral: M5(80),
    piso: M5(30),
    metas: {
      diasComida: 60, enanosPorHoguera: 8, combustiblePorEnano: 8, aniosExcedente: 8, poblacion: 500, nacidos: 120,
      claves: { vapor: 50, rayo: 50 }, maestros: 34, especialistasPct: 70, relatos: 30, saberInstitucional: 5, diasSinHambre: 50,
      potenciaPorEnano: 3,
    },
    salida: true,
    ...PASOS_INDUSTRIA.rayo,
  },
  {
    id: "estrellas_profundas",
    name: "Era de las Estrellas Profundas",
    text: "Agua que vuelve, aire hecho a mano y el calor del corazón de la roca.",
    umbral: M5(80),
    piso: M5(30),
    metas: {
      diasComida: 60, enanosPorHoguera: 10, combustiblePorEnano: 8, aniosExcedente: 8, poblacion: 600, nacidos: 150,
      claves: { rayo: 50, estrellas_profundas: 50 }, maestros: 38, especialistasPct: 70, relatos: 32, saberInstitucional: 5, diasSinHambre: 50,
      potenciaPorEnano: 4,
    },
    // La última era de esta versión: no hay a dónde pasar.
    salida: false,
    ...PASOS_INDUSTRIA.estrellas_profundas,
  },
];

/** Las del paso al Vapor (formas patrones, gremios y fuego de todos). */
function CRISIS_VAPOR(): CrisisDef[] {
  return [
    {
      id: "era7_bestia",
      etapa: 1,
      actor: { elegir: "mas_habil", oficio: "mineria" },
      titulo: "La bestia que no para",
      texto: "La bomba de fuego saca el agua de la mina día y noche, pero come hulla sin parar. {a.nombre}, el fogonero, dice que si se apaga una noche la galería honda se anega.",
      causa: "Se eligió el vapor: la mina honda vive de una máquina que no puede dormir.",
      cronica: "La bestia que respiraba en la mina pidió hulla día y noche.",
      opciones: [
        { texto: "Dos fogoneros, por turnos", bandera: "era7_turnos_fuego", dias: 25, mods: [["energia", 6, "la bestia nunca para"], ["estabilidad", -4, "fogoneros de noche"]], resultado: "Dos fogoneros se turnan junto a la caldera. Duermen poco.", cronica: "Dos fogoneros se turnaron junto a la caldera y durmieron poco." },
        { texto: "Que pare de noche", bandera: "era7_para_noche", dias: 25, mods: [["energia", -6, "la mina se anega de noche"], ["estabilidad", 4, "noches tranquilas"]], resultado: "La bestia descansa de noche. Cada mañana hay que sacar el agua otra vez.", cronica: "La bestia descansó de noche y cada mañana hubo que sacar el agua otra vez." },
        { texto: "Más hulla, aunque cueste", bandera: "era7_mas_hulla", dias: 25, mods: [["energia", 8, "hulla de sobra"], ["poblacion", -4, "mineros en la hulla"]], mas: [{ tipo: "recurso", recurso: "comida", cantidad: -10 }], resultado: "Se pica hulla de sobra. Los mineros vuelven negros hasta los ojos.", cronica: "Se picó hulla de sobra y los mineros volvieron negros hasta los ojos." },
      ],
      grave: (r) => lim(15 + Math.min(25, r.specialists) + (r.fuel < r.pop ? 10 : 0)),
    },
    {
      id: "era7_humo",
      etapa: 2,
      actor: { elegir: "mas_viejo" },
      titulo: "El humo de los barrios",
      texto: "Las chimeneas tiñen de negro el barrio de abajo. {a.nombre} tose todas las noches y dice que el humo se queda donde viven los que no tienen voz.",
      causa: "Las calderas echan humo, y el humo baja donde nadie lo quiere.",
      cronica: "El humo de las calderas tiñó de negro el barrio de abajo.",
      opciones: [
        { texto: "Chimeneas más altas", bandera: "era7_chimeneas", dias: 30, mods: [["estabilidad", 6, "el humo se va arriba"], ["energia", -6, "ladrillo para chimeneas"]], mas: [{ tipo: "recurso", recurso: "piedra", cantidad: -15 }], resultado: "Las chimeneas suben. El humo se lo lleva el viento, a otra parte.", cronica: "Las chimeneas subieron y el viento se llevó el humo a otra parte." },
        { texto: "Calderas lejos de las casas", bandera: "era7_calderas_lejos", dias: 30, mods: [["estabilidad", 4, "las calderas, apartadas"], ["energia", -4, "caños largos"]], resultado: "Las calderas se mudan lejos. Los caños pierden algo de fuerza en el camino.", cronica: "Las calderas se mudaron lejos de las casas y los caños perdieron fuerza." },
        { texto: "El humo es trabajo", bandera: "era7_humo_trabajo", dias: 25, mods: [["energia", 6, "las calderas siguen"], ["estabilidad", -8, "el barrio tose"]], mas: [{ tipo: "tension", cambio: 4 }], resultado: "El humo se queda. En el barrio de abajo tosen y callan.", cronica: "El humo se quedó en el barrio de abajo, que tosió y calló." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.elders * 4) + Math.min(10, r.recentDeaths * 3)),
    },
    {
      id: "era7_patron",
      etapa: 2,
      actor: { elegir: "mas_habil", oficio: "artesania" },
      titulo: "El patrón y el silbato",
      texto: "El dueño de la fábrica alarga el turno con el silbato. {a.nombre} dice que ya no ven a sus hijos de día y que, si no se acorta, paran las máquinas.",
      causa: "Se eligieron las casas de los patrones: la máquina es de uno y el turno lo pone él.",
      cronica: "El patrón alargó el turno de la fábrica con el silbato.",
      opciones: [
        { texto: "Turno corto por ley", bandera: "era7_turno_corto", dias: 30, mods: [["estabilidad", 8, "el turno, por ley"], ["energia", -6, "la fábrica rinde menos"]], resultado: "El turno se acorta por ley. El patrón se queja en el consejo.", cronica: "El turno se acortó por ley y el patrón se quejó en el consejo." },
        { texto: "Lo que diga el patrón", bandera: "era7_patron_manda", dias: 25, mods: [["energia", 8, "la fábrica no para"], ["estabilidad", -10, "turnos largos"]], mas: [{ tipo: "tension", cambio: 5 }], resultado: "El silbato sigue sonando tarde. Los obreros llegan a casa a oscuras.", cronica: "El silbato siguió sonando tarde y los obreros volvieron a oscuras." },
        { texto: "Más paga, mismo turno", bandera: "era7_mas_paga", dias: 25, mods: [["estabilidad", 4, "más ración"], ["energia", -4, "lo que cuesta la paga"]], mas: [{ tipo: "recurso", recurso: "comida", cantidad: -15 }], resultado: "Los obreros cobran más. Siguen sin ver a sus hijos de día.", cronica: "Los obreros cobraron más y siguieron sin ver a sus hijos de día." },
      ],
      grave: (r) => lim(10 + Math.min(30, Math.max(0, -r.mood) * 2) + Math.min(15, r.specialists)),
    },
    {
      id: "era7_ciudad",
      etapa: 3,
      actor: { elegir: "mas_habil", oficio: "social" },
      titulo: "La ciudad que se queda atrás",
      texto: "Una de nuestras ciudades no tiene caldera ni camino de vapor. {a.nombre}, que viene de allá, dice que los suyos se sienten de otro siglo.",
      causa: "El vapor llega primero a la ciudad que manda; las otras esperan.",
      cronica: "Una de las ciudades se quedó sin caldera mientras las otras humeaban.",
      opciones: [
        { texto: "Una caldera para ellos", bandera: "era7_caldera_hija", dias: 30, mods: [["estabilidad", 6, "todas con su caldera"], ["energia", -6, "hierro para la otra ciudad"]], resultado: "Se manda una caldera con su fogonero. La ciudad lo celebra.", cronica: "Se mandó una caldera a la ciudad atrasada y la celebraron." },
        { texto: "Que vengan a trabajar aquí", bandera: "era7_vengan", dias: 25, mods: [["poblacion", 6, "vienen de la otra ciudad"], ["estabilidad", -4, "la otra se vacía"]], resultado: "Los jóvenes de la otra ciudad vienen a las fábricas. Allá quedan los viejos.", cronica: "Los jóvenes de la otra ciudad vinieron a las fábricas y allá quedaron los viejos." },
        { texto: "Ya les llegará", bandera: "era7_ya_llegara", dias: 25, mods: [["energia", 4, "el hierro se queda aquí"], ["instituciones", -6, "la otra ciudad, resentida"]], resultado: "La otra ciudad espera. Hablan mal de la que manda.", cronica: "La otra ciudad esperó su caldera y habló mal de la que mandaba." },
      ],
      grave: (r) => lim(10 + Math.min(40, (r.pueblo?.ciudades ?? 0) * 4)),
    },
    {
      id: "era7_secreto",
      etapa: 2,
      actor: { elegir: "mas_habil", oficio: "artesania" },
      titulo: "La caldera del gremio",
      texto: "El gremio de los caldereros no deja que nadie de afuera toque sus máquinas. {a.nombre} dice que si un extraño abre una válvula, revienta.",
      causa: "Se eligió que las máquinas sean del gremio: el gremio decide quién las toca.",
      cronica: "El gremio de los caldereros no dejó tocar sus máquinas a nadie de afuera.",
      opciones: [
        { texto: "Que el gremio decida", bandera: "era7_gremio_decide", dias: 30, mods: [["instituciones", 6, "el gremio cuida sus máquinas"], ["energia", -6, "pocas manos en las calderas"]], resultado: "Solo el gremio toca las calderas. Hay pocas encendidas, pero ninguna revienta.", cronica: "Solo el gremio tocó las calderas, y ninguna reventó." },
        { texto: "Una escuela de fogoneros", bandera: "era7_escuela_fuego", dias: 30, mods: [["conocimiento", 6, "se enseña el fuego"], ["instituciones", -4, "el gremio pierde su secreto"]], resultado: "Se abre una escuela de fogoneros. El gremio enseña con la boca torcida.", cronica: "Se abrió una escuela de fogoneros y el gremio enseñó de mala gana." },
        { texto: "Cualquiera que sepa", bandera: "era7_cualquiera", dias: 25, mods: [["energia", 6, "más calderas encendidas"], ["estabilidad", -6, "calderas en manos torpes"]], resultado: "Más calderas se encienden. Algunas silban más de la cuenta.", cronica: "Se encendieron más calderas, y algunas silbaron más de la cuenta." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.fragile * 8) + Math.min(10, r.specialists)),
    },
    {
      id: "era7_junta",
      etapa: 2,
      actor: { elegir: "mas_habil", oficio: "social" },
      titulo: "La junta del fuego",
      texto: "Cada caldera nueva pide junta, y la junta no se pone de acuerdo. {a.nombre} dice que llevan diez días discutiendo dónde va la próxima.",
      causa: "Se eligió el fuego de todos: lo de todos se decide entre todos.",
      cronica: "La junta del fuego pasó días discutiendo dónde iba la caldera nueva.",
      opciones: [
        { texto: "Que decida la mayoría", bandera: "era7_mayoria", dias: 25, mods: [["instituciones", 6, "la junta vota"], ["estabilidad", -4, "los que pierden"]], resultado: "Se vota. La caldera va donde dijo la mayoría; los otros murmuran.", cronica: "La junta votó y la caldera fue donde dijo la mayoría." },
        { texto: "Una caldera por barrio, por turno", bandera: "era7_por_turno", dias: 30, mods: [["estabilidad", 6, "a cada barrio su turno"], ["energia", -6, "calderas donde no rinden"]], resultado: "Cada barrio tiene su turno. Alguna caldera queda donde no hace falta.", cronica: "Cada barrio tuvo su turno de caldera, aunque alguna quedó donde no hacía falta." },
        { texto: "Que decida el que sabe", bandera: "era7_decide_sabio", dias: 25, mods: [["energia", 6, "la caldera donde rinde"], ["instituciones", -6, "la junta, saltada"]], resultado: "El mejor fogonero elige. La caldera rinde; la junta se siente saltada.", cronica: "Eligió el mejor fogonero, la caldera rindió y la junta se sintió saltada." },
      ],
      grave: (r) => lim(15 + Math.min(30, Math.floor(r.adults / 12))),
    },
  ];
}

/** Las del paso al Rayo (formas una sola red y cada barrio su luz). */
function CRISIS_RAYO(): CrisisDef[] {
  return [
    {
      id: "era8_hilo",
      etapa: 1,
      actor: { elegir: "mas_habil", oficio: "construccion" },
      titulo: "El hilo que muerde",
      texto: "Un aprendiz tocó el hilo de cobre y cayó al suelo temblando. {a.nombre}, que tiende los hilos, dice que hay que enseñar a todos dónde no se toca.",
      causa: "Se ató el rayo: el hilo lleva una fuerza que no se ve hasta que muerde.",
      cronica: "El hilo de cobre mordió a un aprendiz que lo tocó.",
      opciones: [
        { texto: "Hilos altos y forrados", bandera: "era8_forrados", dias: 30, mods: [["estabilidad", 6, "hilos que no muerden"], ["energia", -6, "cobre y brea para forrar"]], resultado: "Los hilos suben y se forran. Nadie más cae.", cronica: "Los hilos subieron, se forraron y nadie más cayó." },
        { texto: "Enseñar en la escuela", bandera: "era8_ensenar_hilo", dias: 30, mods: [["conocimiento", 6, "todos saben del hilo"], ["energia", -2, "horas de escuela"]], resultado: "Los niños aprenden dónde no se toca. Lo repiten en casa.", cronica: "Los niños aprendieron dónde no se tocaba el hilo y lo repitieron en casa." },
        { texto: "Que se cuiden solos", bandera: "era8_cuidense", dias: 25, mods: [["energia", 4, "el hilo, donde está"], ["estabilidad", -8, "miedo al hilo"]], resultado: "Los hilos quedan como están. La gente camina lejos de ellos.", cronica: "Los hilos quedaron como estaban y la gente caminó lejos de ellos." },
      ],
      grave: (r) => lim(15 + Math.min(20, Math.floor(r.adults / 15)) + Math.min(15, r.recentDeaths * 5)),
    },
    {
      id: "era8_corte",
      etapa: 2,
      actor: { elegir: "mas_habil", oficio: "artesania" },
      titulo: "La noche sin luz",
      texto: "La dinamo se paró y toda la ciudad quedó a oscuras de golpe. {a.nombre}, que la cuida, dice que con una sola red un solo fallo apaga a todos.",
      causa: "Se eligió una sola red: lo que sobra se reparte, y lo que falla, también.",
      cronica: "La dinamo se paró y toda la ciudad quedó a oscuras.",
      opciones: [
        { texto: "Una dinamo de reserva", bandera: "era8_reserva", dias: 30, mods: [["estabilidad", 6, "una dinamo de reserva"], ["energia", -6, "hierro y cobre de más"]], resultado: "Se arma una segunda dinamo que espera. La próxima vez, nadie lo nota.", cronica: "Se armó una dinamo de reserva y el siguiente fallo nadie lo notó." },
        { texto: "Jarras en cada casa", bandera: "era8_jarras", dias: 30, mods: [["energia", 4, "rayo guardado"], ["conocimiento", -2, "jarras que pierden"]], resultado: "Cada casa tiene su jarra. Si la red cae, alumbra una noche.", cronica: "Cada casa tuvo su jarra de rayo para la noche sin red." },
        { texto: "Velas por si acaso", bandera: "era8_velas", dias: 25, mods: [["estabilidad", 2, "velas en el cajón"], ["instituciones", -6, "la red no es de fiar"]], resultado: "Se guardan velas. La gente ya no confía del todo en la luz blanca.", cronica: "Se guardaron velas y la gente dejó de confiar del todo en la luz blanca." },
      ],
      grave: (r) => lim(20 + Math.min(30, Math.floor(r.pop / 20))),
    },
    {
      id: "era8_barrios",
      etapa: 3,
      actor: { elegir: "mas_viejo" },
      titulo: "La luz y la noche",
      texto: "Con la luz blanca se trabaja de noche, y {a.nombre} dice que ya nadie sabe cuándo es de día. Los viejos piden que la luz se apague a una hora.",
      causa: "La luz sin fuego borra la noche, y la costumbre del sueño con ella.",
      cronica: "Con la luz blanca se trabajó de noche y los viejos pidieron apagarla a una hora.",
      opciones: [
        { texto: "Se apaga a una hora", bandera: "era8_hora_apaga", dias: 30, mods: [["estabilidad", 6, "la noche vuelve"], ["energia", -6, "menos horas de taller"]], resultado: "A una hora se apaga todo. La ciudad duerme otra vez junta.", cronica: "A una hora se apagó la luz y la ciudad volvió a dormir junta." },
        { texto: "Cada cual decide", bandera: "era8_cada_cual", dias: 25, mods: [["energia", 4, "talleres de noche"], ["estabilidad", -4, "nadie duerme a la vez"]], resultado: "Cada casa apaga cuando quiere. Los vecinos se despiertan entre sí.", cronica: "Cada casa apagó cuando quiso y los vecinos se despertaron entre sí." },
        { texto: "Turnos de noche pagados", bandera: "era8_turno_noche", dias: 25, mods: [["energia", 6, "la noche trabaja"], ["poblacion", -4, "menos hijos con turnos de noche"]], mas: [{ tipo: "recurso", recurso: "comida", cantidad: -10 }], resultado: "Hay turnos de noche con ración extra. Las familias se ven poco.", cronica: "Hubo turnos de noche con ración extra y las familias se vieron poco." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.elders * 4)),
    },
    {
      id: "era8_envidia",
      etapa: 2,
      actor: { elegir: "mas_joven" },
      titulo: "El barrio que brilla",
      texto: "El barrio rico tiene dos dinamos y el de abajo una que apenas alcanza. {a.nombre} dice que desde su ventana se ve la luz de los otros toda la noche.",
      causa: "Se eligió que cada barrio tenga su luz: cada uno tiene la que puede pagar.",
      cronica: "El barrio de abajo miró toda la noche la luz del barrio rico.",
      opciones: [
        { texto: "Una dinamo más para abajo", bandera: "era8_dinamo_abajo", dias: 30, mods: [["estabilidad", 8, "luz para el barrio de abajo"], ["energia", -6, "hierro para la dinamo"]], resultado: "El barrio de abajo tiene su segunda dinamo. Se encienden todas las ventanas.", cronica: "El barrio de abajo tuvo su segunda dinamo y se encendieron todas sus ventanas." },
        { texto: "Que el rico comparta", bandera: "era8_comparte", dias: 25, mods: [["estabilidad", 4, "el rico comparte"], ["instituciones", -4, "el rico, ofendido"]], resultado: "Se tiende un hilo del barrio rico al de abajo. Al rico no le gusta.", cronica: "Se tendió un hilo del barrio rico al de abajo, y al rico no le gustó." },
        { texto: "Cada uno con lo suyo", bandera: "era8_lo_suyo", dias: 25, mods: [["instituciones", 4, "cada barrio, lo suyo"], ["estabilidad", -8, "la envidia crece"]], mas: [{ tipo: "tension", cambio: 5 }], resultado: "Nada cambia. En el barrio de abajo crece algo parecido al rencor.", cronica: "Nada cambió y en el barrio de abajo creció el rencor." },
      ],
      grave: (r) => lim(10 + Math.min(30, Math.max(0, -r.mood) * 2) + Math.min(15, Math.floor(r.adults / 20))),
    },
  ];
}

/** Las del paso a las Estrellas Profundas (formas la ciudad del corazón y la que mira arriba). */
function CRISIS_ESTRELLAS(): CrisisDef[] {
  return [
    {
      id: "era9_sello",
      etapa: 1,
      actor: { elegir: "mas_habil", oficio: "construccion" },
      titulo: "La puerta que no cierra",
      texto: "Una puerta sellada dejó escapar el aire una noche. {a.nombre}, que cuida los sellos, dice que si pasa en el barrio hondo no habrá tiempo de salir.",
      causa: "Se eligió vivir en lo hondo: el aire depende de puertas que no fallen.",
      cronica: "Una puerta sellada dejó escapar el aire de un barrio una noche.",
      opciones: [
        { texto: "Dos puertas en cada sello", bandera: "era9_dos_puertas", dias: 30, mods: [["estabilidad", 8, "doble puerta"], ["energia", -6, "hierro para las puertas"]], resultado: "Cada sello tiene dos puertas. Entrar tarda más; nadie se queda sin aire.", cronica: "Cada sello tuvo dos puertas y nadie se quedó sin aire." },
        { texto: "Guardias de los sellos", bandera: "era9_guardias", dias: 30, mods: [["instituciones", 6, "guardias del aire"], ["poblacion", -4, "manos en las puertas"]], resultado: "Hay quien mira cada puerta día y noche. Es un trabajo aburrido y vital.", cronica: "Hubo guardias mirando cada puerta día y noche." },
        { texto: "Seguir como está", bandera: "era9_como_esta", dias: 25, mods: [["energia", 4, "nadie gasta en puertas"], ["estabilidad", -10, "miedo a quedarse sin aire"]], resultado: "Nada cambia. La gente duerme con la puerta del cuarto entreabierta.", cronica: "Nada cambió y la gente durmió con la puerta entreabierta." },
      ],
      grave: (r) => lim(20 + Math.min(30, Math.floor(r.pop / 20))),
    },
    {
      id: "era9_aire",
      etapa: 2,
      actor: { elegir: "mas_habil", oficio: "artesania" },
      titulo: "La planta cansada",
      texto: "La planta de aire burbujea más despacio y {a.nombre} dice que se cansa. Hay que pararla para limpiarla, y mientras tanto el barrio respira lo que quede.",
      causa: "El aire hecho a mano sale de una planta que también necesita descanso.",
      cronica: "La planta de aire se cansó y hubo que pararla para limpiarla.",
      opciones: [
        { texto: "Sacar a todos mientras tanto", bandera: "era9_sacar", dias: 20, mods: [["estabilidad", 4, "nadie respira de menos"], ["energia", -8, "un barrio vacío"]], resultado: "El barrio se vacía un día entero. Se duerme apretados en otro lado.", cronica: "El barrio se vació un día y se durmió apretados en otro lado." },
        { texto: "Una segunda planta", bandera: "era9_segunda", dias: 30, mods: [["estabilidad", 6, "dos plantas de aire"], ["energia", -6, "lo que cuesta otra planta"]], resultado: "Se arma otra planta. Una descansa mientras la otra trabaja.", cronica: "Se armó otra planta de aire para que una descansara mientras la otra trabajaba." },
        { texto: "Limpiarla sin pararla", bandera: "era9_sin_parar", dias: 25, mods: [["energia", 4, "la planta no para"], ["estabilidad", -6, "limpiar con la planta andando"]], mas: [{ tipo: "herida", a: "a", gravedad: "leve" }], resultado: "{a.nombre} la limpia andando. Sale con las manos quemadas.", cronica: "{a.nombre} limpió la planta andando y salió con las manos quemadas." },
      ],
      grave: (r) => lim(15 + Math.min(25, r.specialists) + Math.min(10, r.fragile * 5)),
    },
    {
      id: "era9_arriba",
      etapa: 3,
      actor: { elegir: "mas_joven" },
      titulo: "Los que no han visto el cielo",
      texto: "{a.nombre} nació en el barrio hondo y nunca subió a la superficie. Dice que arriba es un cuento de viejos y que no piensa subir.",
      causa: "La ciudad del corazón vive tan hondo que la superficie se vuelve un cuento.",
      cronica: "Los jóvenes del barrio hondo dijeron que la superficie era un cuento de viejos.",
      opciones: [
        { texto: "Subir una vez al año", bandera: "era9_subir", dias: 30, mods: [["estabilidad", 6, "todos ven el cielo una vez"], ["energia", -4, "un día sin trabajo"]], resultado: "Una vez al año, toda la ciudad sube. Los niños lloran al ver el sol.", cronica: "Una vez al año la ciudad subió y los niños lloraron al ver el sol." },
        { texto: "Pintar el cielo en el techo", bandera: "era9_pintar", dias: 30, mods: [["conocimiento", 4, "el cielo pintado"], ["estabilidad", 2, "un techo que consuela"]], resultado: "Los techos se pintan de azul con estrellas. No es lo mismo, pero algo es.", cronica: "Los techos del barrio hondo se pintaron de azul con estrellas." },
        { texto: "Que se quede abajo", bandera: "era9_abajo_queda", dias: 25, mods: [["energia", 4, "nadie pierde tiempo subiendo"], ["instituciones", -6, "dos ciudades que no se hablan"]], resultado: "Los de abajo ya no suben. Arriba y abajo hablan cada vez menos.", cronica: "Los de abajo dejaron de subir y arriba y abajo se hablaron cada vez menos." },
      ],
      grave: (r) => lim(15 + Math.min(30, Math.floor(r.born / 10))),
    },
    {
      id: "era9_torre",
      etapa: 1,
      actor: { elegir: "mas_habil", oficio: "construccion" },
      titulo: "La torre que se mece",
      texto: "La torre hacia la superficie se mece con el viento de arriba. {a.nombre}, que la levantó, dice que aguanta, pero nadie quiere dormir en los pisos altos.",
      causa: "Se eligió mirar arriba: las torres suben donde el viento empuja.",
      cronica: "La torre hacia la superficie se meció con el viento de arriba.",
      opciones: [
        { texto: "Reforzarla con hierro", bandera: "era9_reforzar", dias: 30, mods: [["estabilidad", 6, "la torre, firme"], ["energia", -6, "hierro para la torre"]], resultado: "Se le ponen cinchas de hierro. Ya no se mece; cruje un poco.", cronica: "La torre se reforzó con cinchas de hierro y dejó de mecerse." },
        { texto: "Arriba solo de día", bandera: "era9_solo_dia", dias: 25, mods: [["estabilidad", 2, "nadie duerme arriba"], ["poblacion", -4, "menos lugar para vivir"]], resultado: "Los pisos altos quedan para trabajar de día. De noche se duerme abajo.", cronica: "Los pisos altos quedaron para el día y de noche se durmió abajo." },
        { texto: "Confiar en quien la hizo", bandera: "era9_confiar", dias: 25, mods: [["instituciones", 4, "se confía en el maestro"], ["estabilidad", -6, "miedo en los pisos altos"]], resultado: "{a.nombre} duerme en el piso más alto para dar el ejemplo. Pocos lo siguen.", cronica: "{a.nombre} durmió en el piso más alto para dar el ejemplo, y pocos lo siguieron." },
      ],
      grave: (r) => lim(15 + Math.min(30, Math.floor(r.pop / 25))),
    },
    {
      id: "era9_frio",
      etapa: 2,
      actor: { elegir: "mas_viejo" },
      titulo: "El frío de arriba",
      texto: "En las torres hace un frío que abajo nadie conocía. {a.nombre} dice que el calor del corazón no llega tan arriba y que los viejos se enferman.",
      causa: "Las torres miran el cielo, y el cielo es frío.",
      cronica: "El frío de las torres enfermó a los viejos que vivían arriba.",
      opciones: [
        { texto: "Subir el calor por caños", bandera: "era9_canos", dias: 30, mods: [["estabilidad", 6, "calor en las torres"], ["energia", -8, "calor que se pierde subiendo"]], resultado: "Caños de agua caliente suben por la torre. Abajo se nota la falta.", cronica: "Subieron caños de agua caliente por la torre y abajo se notó la falta." },
        { texto: "Los viejos, abajo", bandera: "era9_viejos_abajo", dias: 25, mods: [["estabilidad", 2, "los viejos, al calor"], ["instituciones", -4, "familias separadas"]], resultado: "Los viejos bajan a los barrios tibios. Las familias se ven menos.", cronica: "Los viejos bajaron a los barrios tibios y las familias se vieron menos." },
        { texto: "Más mantas", bandera: "era9_mantas", dias: 25, mods: [["energia", 2, "nadie gasta en caños"], ["estabilidad", -6, "frío en las torres"]], mas: [{ tipo: "animo", a: "a", etiqueta: "Pasa frío en la torre", valor: -6, dias: 10 }], resultado: "Se reparten mantas. {a.nombre} tirita igual.", cronica: "Se repartieron mantas y {a.nombre} tiritó igual." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.elders * 5)),
    },
    {
      id: "era9_abajo",
      etapa: 3,
      actor: { elegir: "mas_viejo" },
      titulo: "Los templos sin fieles",
      texto: "Los templos hondos quedan vacíos: todos suben a mirar el cielo. {a.nombre}, que cuida el más viejo, dice que los dioses de la roca no perdonan el olvido.",
      causa: "Se eligió mirar arriba: lo de abajo queda para pocos.",
      cronica: "Los templos hondos se quedaron vacíos mientras todos subían a mirar el cielo.",
      opciones: [
        { texto: "Un día al año abajo", bandera: "era9_dia_abajo", dias: 30, mods: [["instituciones", 6, "el rito se guarda"], ["energia", -4, "un día de bajada"]], resultado: "Un día al año toda la ciudad baja al templo viejo. Se llena otra vez.", cronica: "Un día al año la ciudad bajó al templo viejo y lo llenó otra vez." },
        { texto: "Llevar el templo arriba", bandera: "era9_templo_arriba", dias: 30, mods: [["estabilidad", 4, "el templo, cerca"], ["instituciones", -4, "el templo viejo, vacío"]], resultado: "Se levanta un templo en la torre. Los viejos dicen que no es lo mismo.", cronica: "Se levantó un templo en la torre, y los viejos dijeron que no era lo mismo." },
        { texto: "Que cada cual crea", bandera: "era9_cada_cree", dias: 25, mods: [["conocimiento", 4, "se mira el cielo"], ["instituciones", -6, "los ritos se olvidan"]], resultado: "Nadie obliga a nadie. Los templos hondos juntan polvo.", cronica: "Nadie obligó a nadie y los templos hondos juntaron polvo." },
      ],
      grave: (r) => lim(15 + Math.min(30, r.stories) + Math.min(10, r.elders * 2)),
    },
  ];
}

/** Las crisis armadas de los pasos 7 a 9: el número es el índice en `ERAS` de la era a la que se va. */
export const CRISIS_7_9: readonly CrisisArmadas[] = [armarCrisis(CRISIS_VAPOR(), 6), armarCrisis(CRISIS_RAYO(), 7), armarCrisis(CRISIS_ESTRELLAS(), 8)];

/** Lo que rompe cada forma de las eras 7 a 9 a mitad del paso. */
export const CAOS_7_9: Readonly<Record<string, CaosDef>> = {
  era7_huelga: {
    aviso: (n) => `${n} dice que los maestros de gremio no quieren ser obreros de nadie y que se irán si sigue así.`,
    titulo: "Los maestros se fueron",
    texto: (n, clan) => `${n} no quiso trabajar para un patrón y se fue a vivir con ${clan}, donde su oficio todavía vale.`,
    causa: "Se eligieron las casas de los patrones: los maestros de gremio pierden su oficio.",
    quien: { elegir: "mas_habil", oficio: "artesania" },
  },
  era7_maquina_rota: {
    aviso: (n) => `${n} quería tener su fábrica y dice que el gremio no lo deja; si sigue así, se irá.`,
    titulo: "El que quería ser patrón se fue",
    texto: (n, clan) => `${n} se cansó del gremio y se fue a levantar su fábrica con ${clan}.`,
    causa: "Se eligió que las máquinas sean del gremio: quien quería ser patrón se va.",
    quien: { elegir: "mas_habil", oficio: "social" },
  },
  era7_junta_rota: {
    aviso: (n) => `${n}, el más rico, dice que no va a pedir permiso a la junta por cada caldera; si sigue así, se irá.`,
    titulo: "El rico se fue",
    texto: (n, clan) => `${n} juntó lo suyo y se fue con ${clan}, donde nadie le pide junta.`,
    causa: "Se eligió el fuego de todos: el más rico no quiere pedir permiso.",
    quien: { elegir: "mas_habil", oficio: "social" },
  },
  era8_apagon: {
    aviso: (n) => `${n} dice que su barrio perdió su rueda por la red de todos y que, si sigue así, se irá.`,
    titulo: "El de la rueda se fue",
    texto: (n, clan) => `${n} no perdonó que le quitaran la rueda de su barrio y se fue con ${clan}.`,
    causa: "Se eligió una sola red: los barrios que tenían su rueda la pierden.",
    quien: { elegir: "mas_viejo" },
  },
  era8_barrio_oscuro: {
    aviso: (n) => `${n} dice que su barrio tiene menos luz que los otros y que se irá a donde la haya.`,
    titulo: "El del barrio oscuro se fue",
    texto: (n, clan) => `${n} se cansó de la poca luz de su barrio y se fue a vivir con ${clan}.`,
    causa: "Se eligió que cada barrio tenga su luz: los pobres quedan con menos.",
    quien: { elegir: "mas_joven" },
  },
  era9_sello_roto: {
    aviso: (n) => `${n} dice que no quiere vivir donde el aire depende de una puerta y que se irá arriba.`,
    titulo: "La que no quiso el sello se fue",
    texto: (n, clan) => `${n} no quiso respirar aire hecho a mano y se fue a vivir con ${clan}, bajo el cielo.`,
    causa: "Se eligió la ciudad del corazón: todo depende del aire fabricado.",
    quien: { elegir: "mas_joven" },
  },
  era9_torre_cae: {
    aviso: (n) => `${n} dice que los templos hondos quedaron sin fieles y que, si sigue así, se irá a servir a otra parte.`,
    titulo: "El del templo hondo se fue",
    texto: (n, clan) => `${n} juntó lo de su templo y se fue con ${clan}, donde los dioses de la roca tienen fieles.`,
    causa: "Se eligió mirar arriba: los templos hondos quedan sin fieles.",
    quien: { elegir: "mas_viejo" },
  },
};
