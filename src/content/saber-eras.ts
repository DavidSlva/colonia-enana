/**
 * Eras jugables (2026-12-25, rama `eras-jugables`; decisión "Eras jugables: del Hierro a las Estrellas Profundas" en
 * docs/decisiones.md): los saberes de las eras 4 a 6 (los de tramo 10b, 10c, 10d, 10e y 10g) y de las eras 7 a 9
 * (`SABER_INDUSTRIA` de src/content/industria.ts) salen de `SABER_FUTURO` y entran al final de `DESCUBRIMIENTOS`, con
 * el patrón de `SABER_BRONCE` (Bronce jugable): solo se indagan desde su era (`ERA_PUESTA` de saber/index.ts), salvo
 * lo que pide la prueba del paso a la era siguiente (`PIDE_EL_PASO`), que se indaga una era antes. Sin tocarse, el
 * bloque del saber no los escribe (D_LEGADO): una partida de antes del Bronce guarda lo mismo que antes.
 *
 * Los nombres, textos, lo que piden y lo que abren son los de `SABER_FUTURO` (un solo lugar: lo de abajo los copia
 * tal cual); aquí se agrega lo que la lista jugable necesita (dominio, oficio, nivel, costo, clave, cómo se enseña,
 * el concepto en la lengua y la chispa). Lo que se ve es el `vista` de la ficha, que cada tramo programó; lo que
 * falta del 3D lo dicen 10i y 11j. Ids y orden se guardan: agregar al final. Textos propios.
 */
import type { DescubrimientoDef, Dominio, EraId } from "../core/saber/api";
import type { SaberFuturo } from "./saber";
import { SABER_INDUSTRIA } from "./industria";

/** Los de las eras 4 a 6 tal como estaban en `SABER_FUTURO` (con `requires` y `tramo`). */
const FUTURO_4_6: readonly SaberFuturo[] = [
  {
    id: "hierro",
    name: "Esponja de hierro",
    era: "hierro",
    unlocks: ["horno_bajo", "esponja"],
    text: "El horno bajo da una esponja de hierro y escoria que hay que martillar. No pide estaño.",
    vista: "El horno bajo con la esponja roja y la escoria negra.",
    requires: ["fundicion"],
    tramo: "10g",
  },
  {
    id: "forja",
    name: "Golpe que limpia",
    era: "hierro",
    unlocks: ["herreria", "reparar_metal"],
    text: "La herrería: martillar la esponja hasta que sea hierro, y arreglar lo de metal.",
    vista: "El yunque, la fragua y el herrero con sus tenazas.",
    requires: ["hierro"],
    tramo: "10g",
  },
  {
    id: "carretilla",
    name: "Rueda sola",
    era: "hierro",
    unlocks: ["carretilla"],
    text: "Una rueda sola pasa por donde el carro no: galerías de uno y escaleras.",
    vista: "La carretilla vacía y cargada en las galerías estrechas.",
    requires: ["rueda", "forja"],
    tramo: "10b",
  },
  {
    id: "noria_tiro",
    name: "Noria de tiro",
    era: "hierro",
    unlocks: ["noria_tiro", "fuerza"],
    text: "Un animal que camina en redondo sube el agua y mueve una muela: la primera fuerza que no es de un enano.",
    vista: "La noria con su animal y los cangilones que suben.",
    requires: ["corral", "cigonal"],
    tramo: "10d",
  },
  {
    id: "rueda_agua",
    name: "Rueda del agua",
    era: "hierro",
    unlocks: ["rueda_agua", "fuerza"],
    text: "El río mueve la rueda mientras corre: más lenta en la sequía, quieta helada.",
    vista: "La rueda que gira en el río y la barra de fuerza de su red.",
    requires: ["noria_tiro", "forja"],
    tramo: "10d",
  },
  {
    id: "molino_agua",
    name: "Muela del río",
    era: "hierro",
    unlocks: ["molino"],
    text: "El molino muele por diez sin brazos, y tiene dueño.",
    vista: "El molino junto a la rueda, los sacos de harina y el molinero blanco.",
    requires: ["rueda_agua"],
    tramo: "10d",
  },
  {
    id: "martinete",
    name: "Martillo del río",
    era: "hierro",
    unlocks: ["martinete"],
    text: "Un martillo enorme que el río levanta: la herrería rinde el triple y nadie duerme cerca.",
    vista: "El martillo que sube y cae junto al río.",
    requires: ["rueda_agua", "forja"],
    tramo: "10d",
  },
  {
    id: "tornillo_agua",
    name: "Tornillo de agua",
    era: "hierro",
    unlocks: ["tornillo"],
    text: "Un tornillo dentro de un tubo sube el agua un nivel con la fuerza de la red.",
    vista: "El tubo inclinado que gira y el agua que sale arriba.",
    requires: ["rueda_agua"],
    tramo: "10d",
  },
  {
    id: "acueducto",
    name: "Acueducto",
    era: "hierro",
    unlocks: ["acueducto"],
    text: "Un canal en alto lleva el agua de un nivel a otro por encima de lo cavado.",
    vista: "El canal de piedra sobre arcos que cruza la galería.",
    requires: ["acequia", "forja"],
    tramo: "10d",
  },
  {
    id: "presa",
    name: "Presa de piedra",
    era: "hierro",
    unlocks: ["presa"],
    text: "Un muro que guarda el agua de la crecida para la sequía.",
    vista: "El muro de piedra con el agua quieta detrás y la orilla que sube y baja.",
    requires: ["acequia", "forja"],
    tramo: "10d",
  },
  {
    id: "molino_aspas",
    name: "Brazos del aire",
    era: "gremios",
    unlocks: ["molino_viento", "fuerza"],
    text: "El viento del día mueve las aspas: fuerza donde no hay río.",
    vista: "El molino de aspas en su montículo, que gira según el viento.",
    requires: ["molino_agua"],
    tramo: "10d",
  },
  {
    id: "fuelle_rueda",
    name: "Fuelle de rueda",
    era: "gremios",
    unlocks: ["fuelle_movido"],
    text: "El fuelle grande lo mueve la rueda: el horno alcanza más calor sin soplador.",
    vista: "El fuelle que sube y baja solo junto a la fragua.",
    requires: ["rueda_agua", "fuelle"],
    tramo: "10d",
  },
  {
    id: "horno_alto",
    name: "Horno que no duerme",
    era: "gremios",
    unlocks: ["horno_alto", "hierro_colado"],
    text: "Una torre que da mucho hierro colado y no se puede apagar.",
    vista: "La torre con su resplandor que no se apaga y los canales de colada.",
    requires: ["fuelle_rueda", "hierro"],
    tramo: "10g",
  },
  {
    id: "monte_rebrote",
    name: "Monte que rebrota",
    era: "gremios",
    unlocks: ["tala_turnos"],
    text: "Cortar el monte por parcelas y por turnos: menos leña por año, pero para siempre.",
    vista: "El bosque por parcelas: tocón, rebrote, monte joven y monte listo.",
    requires: ["carbon_lena"],
    tramo: "10g",
  },
  {
    id: "vias",
    name: "Perros de tablón",
    era: "gremios",
    unlocks: ["via", "vagoneta"],
    text: "Vías de tablones en la mina y vagonetas que van solas de la frente a la boca.",
    vista: "Las vías en las galerías y las vagonetas que ladran al pasar.",
    requires: ["carretilla", "galeria"],
    tramo: "10b",
  },
  {
    id: "compuerta",
    name: "Compuerta",
    era: "gremios",
    unlocks: ["compuerta"],
    text: "Una tabla que sube y baja decide qué huertos riegan en la sequía.",
    vista: "La tabla de la compuerta en la acequia.",
    requires: ["rueda_agua"],
    tramo: "10d",
  },
  {
    id: "papel",
    name: "Hoja de pulpa",
    era: "polvora",
    unlocks: ["papel"],
    text: "La hoja pesa poco y guarda mucho: un libro viaja a otra ciudad.",
    vista: "Las tinas de pulpa y las hojas colgadas junto al molino.",
    requires: ["tablillas", "molino_agua"],
    tramo: "10c",
  },
  {
    id: "prensa",
    name: "Letras sueltas",
    era: "polvora",
    unlocks: ["prensa", "libro"],
    text: "Los libros enseñan sin maestro y el saber casi no se pierde, salvo por fuego.",
    vista: "La prensa con el impresor, hojas en las paredes y libros en las casas.",
    requires: ["papel", "bronce"],
    tramo: "10c",
  },
  {
    id: "bomba_embolo",
    name: "Bomba de émbolo",
    era: "polvora",
    unlocks: ["bomba"],
    text: "Bombas de varillas sacan el agua de la mina mientras haya fuerza.",
    vista: "Las varillas largas que suben y bajan por el pozo de la mina.",
    requires: ["rueda_agua", "horno_alto"],
    tramo: "10d",
  },
  {
    id: "moneda",
    name: "Disco con marca",
    era: "hierro",
    unlocks: ["moneda", "ceca"],
    text: "La moneda de la colonia, con su nombre en nuestra lengua y su ley.",
    vista: "La ceca, las monedas con la marca y los mercaderes por su cuenta.",
    requires: ["balanza", "runas", "fundicion"],
    tramo: "10e",
  },
  {
    id: "peaje",
    name: "Lo que se declara",
    era: "hierro",
    unlocks: ["peaje"],
    text: "En el puente o el túnel propio se cobra lo que se declara.",
    vista: "El puesto del peaje junto al paso.",
    requires: ["moneda"],
    tramo: "10e",
  },
  {
    id: "gremio_mercante",
    name: "Los del camino largo",
    era: "gremios",
    unlocks: ["gremio_mercante"],
    text: "Los mercaderes se juntan en un gremio que pide y que tiene fuerza.",
    vista: "La casa del gremio mercante.",
    requires: ["moneda", "los_que_van"],
    tramo: "10e",
  },
  {
    id: "letra",
    name: "Palabra que paga",
    era: "gremios",
    unlocks: ["letra"],
    text: "Viaja la promesa, no el metal: lo que se paga en otra ciudad.",
    vista: "La letra sellada que lleva el mercader.",
    requires: ["moneda", "deuda_barro"],
    tramo: "10e",
  },
  {
    id: "casa_tratos",
    name: "Casa de tratos",
    era: "gremios",
    unlocks: ["casa_tratos"],
    text: "Una casa propia en tierra ajena, donde inverna el mercader.",
    vista: "La casa de tratos en el mapa del mundo.",
    requires: ["gremio_mercante"],
    tramo: "10e",
  },
  {
    id: "hoja_precios",
    name: "Hoja de precios",
    era: "polvora",
    unlocks: ["precios_impresos"],
    text: "Los precios de otras ciudades, impresos con su fecha.",
    vista: "La hoja de precios pegada en el mercado.",
    requires: ["prensa"],
    tramo: "10e",
  },
  {
    id: "tonel",
    name: "Duelas y aros",
    era: "hierro",
    unlocks: ["tonel"],
    text: "Toneles de duelas con aros de hierro: guardan y viajan.",
    vista: "Los toneles en la despensa y en los carros.",
    requires: ["carpinteria", "forja"],
    tramo: "10g",
  },
  {
    id: "soplado",
    name: "Aliento que da forma",
    era: "hierro",
    unlocks: ["vidrio_soplado"],
    text: "Soplar el vidrio por un tubo: botellas y vasos.",
    vista: "Las botellas en el estante del taller de vidrio.",
    requires: ["cuentas_vidrio", "fuelle"],
    tramo: "10g",
  },

  {
    id: "sello_gremio",
    name: "Sello de ley",
    era: "gremios",
    unlocks: ["sello"],
    text: "Lo que sale del gremio lleva su sello: quien lo compra sabe de dónde viene.",
    vista: "El sello en lo que sale del taller.",
    requires: ["pieza_prueba", "tablillas"],
    tramo: "10g",
  },
  {
    id: "gres",
    name: "Barro que suena",
    era: "gremios",
    unlocks: ["gres"],
    text: "El horno más caliente da una loza dura que suena al golpearla. Secreto del gremio.",
    vista: "La vajilla de gres en la mesa.",
    requires: ["vidriado", "fuelle_rueda"],
    tramo: "10g",
  },
  {
    id: "remiendo_oro",
    name: "Costura que brilla",
    era: "gremios",
    unlocks: ["remiendo_lucido"],
    text: "La pieza con nombre rota se remienda con metal, y queda más querida.",
    vista: "La pieza remendada con su costura brillante.",
    requires: ["pieza_prueba", "bronce"],
    tramo: "10g",
  },
  {
    id: "calibre",
    name: "Cien iguales",
    era: "polvora",
    unlocks: ["serie"],
    text: "Plantillas y calibres: cien piezas iguales.",
    vista: "Las filas de piezas iguales en el estante.",
    requires: ["prensa", "forja"],
    tramo: "10g",
  },
  // Fase 10, tramo 10g (src/core/gremios, src/content/gremios.ts): lo que faltaba de las eras 4 a 6 y no tenía saber
  // propio: el arado y el muro con almenas (Hierro), la mesa del oficio y el montón que calienta (Gremios), la academia
  // y el almanaque (Pólvora). Esperan aquí, como los demás, a que su era entre en ERAS.
  {
    id: "arado",
    name: "Reja que abre",
    era: "hierro",
    unlocks: ["arado"],
    text: "Una reja de hierro tirada por un animal abre el surco: un granjero lleva el doble de tierra de arriba.",
    vista: "Los surcos rectos del arado en los campos de superficie y el animal con su yugo.",
    requires: ["forja", "corral"],
    tramo: "10g",
  },
  {
    id: "almenas",
    name: "Dientes del muro",
    era: "hierro",
    unlocks: ["almenas"],
    text: "Un muro de mampuesto con dientes y una torre en la boca: quien defiende tira desde arriba.",
    vista: "El muro con almenas y la torre cuadrada en la boca más usada (W18).",
    requires: ["forja"],
    tramo: "10g",
  },
  {
    id: "gremio",
    name: "La mesa del oficio",
    era: "gremios",
    unlocks: ["gremio"],
    text: "Los del mismo oficio se juntan en una mesa: eligen quién enseña, sellan lo que sale y guardan sus secretos.",
    vista: "La enseña del gremio sobre el barrio de talleres y su mesa con los nombres tallados.",
    requires: ["pieza_prueba"],
    tramo: "10g",
  },
  {
    id: "monton_calienta",
    name: "Montón que calienta",
    era: "gremios",
    unlocks: ["compost"],
    text: "Lo podrido, el estiércol y el rastrojo apilados se calientan solos y en una estación son tierra nueva para las camas.",
    vista: "Los montones humeantes junto a los huertos.",
    requires: ["corral"],
    tramo: "10g",
  },
  {
    id: "academia",
    name: "Casa de los que preguntan",
    era: "polvora",
    unlocks: ["academia"],
    text: "Los que más saben se juntan a enseñar y a discutir: el saber pasa más rápido y sin pedir permiso al gremio.",
    vista: "La casa de la academia con sus mesas largas y las hojas colgadas.",
    requires: ["gremio", "prensa"],
    tramo: "10g",
  },
  {
    id: "almanaque",
    name: "La hoja de las estaciones",
    era: "polvora",
    unlocks: ["almanaque"],
    text: "Impreso, el ojo del mejor granjero llega a todos: cuándo sembrar, qué peste mirar, cuándo descansa la tierra.",
    vista: "El almanaque colgado en la despensa.",
    requires: ["prensa", "monton_calienta"],
    tramo: "10g",
  },
];

type Ensena = NonNullable<DescubrimientoDef["ensena"]>;
/** [dominio, oficio, nivel, costo, cómo se enseña, concepto, chispa, clave] */
type Extra = [Dominio, string, number, number, Ensena, string, string, boolean?];

const ERA_DE: Readonly<Record<string, EraId>> = {
  hierro: "hierro_reinos", gremios: "gremios", polvora: "polvora_imprenta", vapor: "vapor", rayo: "rayo", estrellas: "estrellas_profundas",
};

/**
 * Lo que agrega la lista jugable. "taller" de la ficha va como "oficio" donde ningún módulo llama a `saber.ayudar`
 * (como hizo el Bronce jugable con allanar y cigoñal); "secreto" y "comun" se enseñan como "oficio" en el saber y su
 * tramo hace lo suyo (el gremio guarda el secreto).
 */
const EXTRA: Readonly<Record<string, Extra>> = {
  // --- Era del Hierro y los Reinos
  hierro: ["materiales", "artesania", 6, 34, "oficio", "esponja roja", "{n} dejó la mena roja toda la noche en el horno bajo y a la mañana había una esponja que sangraba escoria.", true],
  forja: ["materiales", "artesania", 6, 32, "oficio", "golpe que limpia", "{n} golpeó la esponja caliente para sacarle la escoria y vio que el hierro se juntaba.", true],
  carretilla: ["transporte", "construccion", 5, 26, "oficio", "rueda sola", "{n} le sacó una rueda al carro roto y siguió empujando la mitad que quedaba."],
  noria_tiro: ["energia", "agricultura", 5, 30, "oficio", "rueda que bebe", "{n} ató el animal a la palanca del pozo y lo hizo dar vueltas."],
  rueda_agua: ["energia", "construccion", 6, 36, "oficio", "rueda del río", "{n} vio que el río hacía girar la noria sin animal y le quitó el yugo.", true],
  molino_agua: ["subsistencia", "construccion", 6, 32, "oficio", "piedra del río", "{n} unió la muela a la rueda del agua con un eje de roble."],
  martinete: ["materiales", "artesania", 6, 32, "oficio", "martillo del río", "{n} puso una leva en el eje de la rueda y el martillo empezó a caer solo."],
  tornillo_agua: ["energia", "construccion", 6, 28, "oficio", "agua que trepa", "{n} enrolló una tabla alrededor de un tronco hueco y el agua subió girando."],
  acueducto: ["construccion", "construccion", 7, 34, "oficio", "río de piedra", "{n} vio la acequia caerse por la ladera y le levantó arcos debajo."],
  presa: ["construccion", "construccion", 7, 36, "oficio", "muro que guarda", "{n} amontonó piedra en el arroyo para la sequía y el agua se quedó quieta detrás."],
  moneda: ["instituciones", "social", 6, 32, "oficio", "disco con marca", "{n} se cansó de pesar el cobre en cada trato y marcó discos que pesaban lo mismo.", true],
  peaje: ["instituciones", "social", 6, 24, "oficio", "lo que se declara", "{n} se sentó en el paso y pidió a cada carro que dijera lo que llevaba."],
  tonel: ["materiales", "artesania", 5, 28, "oficio", "duelas y aros", "{n} ciñó unas tablas curvas con un aro de hierro y no se escapó ni una gota."],
  soplado: ["materiales", "artesania", 7, 34, "secreto", "aliento que da forma", "{n} sopló por un caño en el vidrio blando y se hinchó como una burbuja."],
  arado: ["subsistencia", "agricultura", 5, 28, "comun", "reja que abre", "{n} le puso una punta de hierro al palo de cavar y lo hizo tirar por el animal."],
  almenas: ["guerra", "construccion", 6, 30, "comun", "dientes del muro", "{n} dejó huecos en lo alto del muro para mirar sin asomarse."],
  // --- Era de los Gremios
  molino_aspas: ["energia", "construccion", 7, 38, "oficio", "brazos del aire", "{n} vio la tela tendida tirar del palo con el viento y le puso brazos.", true],
  fuelle_rueda: ["energia", "artesania", 7, 34, "oficio", "fuelle que sopla solo", "{n} ató el fuelle al eje de la rueda para no soplar más con los brazos."],
  horno_alto: ["materiales", "artesania", 8, 44, "secreto", "horno que no duerme", "{n} subió el horno más alto que una casa y el hierro salió líquido.", true],
  monte_rebrote: ["subsistencia", "agricultura", 6, 32, "comun", "monte que rebrota", "{n} vio que el tocón cortado echaba varas nuevas y dejó crecer esa parcela.", true],
  vias: ["transporte", "construccion", 7, 36, "oficio", "perros de tablón", "{n} puso tablas paralelas en la galería y la vagoneta dejó de trabarse."],
  compuerta: ["construccion", "agricultura", 6, 26, "oficio", "tabla que manda", "{n} cerró la acequia con una tabla y el agua esperó donde se le dijo."],
  gremio_mercante: ["instituciones", "social", 7, 36, "oficio", "los del camino largo", "{n} juntó a los que siempre viajaban para que se cuidaran entre ellos."],
  letra: ["instituciones", "social", 7, 32, "oficio", "palabra que paga", "{n} le dio al mercader una tablilla sellada en vez del metal, y la otra ciudad pagó."],
  casa_tratos: ["instituciones", "social", 8, 38, "oficio", "casa de tratos", "{n} alquiló una casa en la otra ciudad para no tratar más en la calle."],
  sello_gremio: ["instituciones", "artesania", 6, 30, "comun", "sello de ley", "{n} marcó lo que salía bien del taller para que nadie lo confundiera."],
  gres: ["materiales", "artesania", 7, 34, "secreto", "barro que suena", "{n} coció el barro más fuerte que nunca y la vasija sonó como una campana."],
  remiendo_oro: ["materiales", "artesania", 7, 30, "oficio", "costura que brilla", "{n} no quiso tirar el cuenco roto y cosió las mitades con bronce."],
  gremio: ["instituciones", "social", 6, 34, "comun", "la mesa del oficio", "{n} juntó a los que hacían lo mismo en una mesa para que nadie trabajara mal.", true],
  monton_calienta: ["subsistencia", "agricultura", 5, 28, "comun", "montón que calienta", "{n} metió la mano en el montón de restos y estaba tibio por dentro."],
  // --- Era de la Pólvora y la Imprenta
  papel: ["pensamiento", "artesania", 7, 40, "oficio", "hoja de pulpa", "{n} dejó trapos en el agua del molino y salió una pasta que secó en hojas.", true],
  prensa: ["pensamiento", "artesania", 8, 46, "oficio", "letras sueltas", "{n} talló letras sueltas en bronce y las apretó contra la hoja.", true],
  bomba_embolo: ["energia", "mineria", 8, 40, "oficio", "brazo que saca", "{n} unió la bomba al eje de la rueda con varillas largas hasta el fondo del pozo."],
  hoja_precios: ["instituciones", "social", 7, 30, "oficio", "hoja de precios", "{n} imprimió lo que valía todo en cada ciudad y lo pegó en el mercado."],
  calibre: ["materiales", "artesania", 8, 40, "oficio", "cien iguales", "{n} hizo una plantilla de hierro y todas las piezas salieron iguales."],
  academia: ["pensamiento", "social", 8, 44, "comun", "casa de los que preguntan", "{n} juntó a los que preguntaban en una casa con mesas largas y hojas.", true],
  almanaque: ["subsistencia", "agricultura", 7, 34, "comun", "hoja de las estaciones", "{n} imprimió lo que sabía el mejor granjero para que lo supieran todos."],
  // --- Era del Vapor
  bomba_fuego: ["energia", "mineria", 8, 48, "oficio", "bestia que respira", "{n} vio la tapa de la olla saltar con el vapor y le puso un brazo que bombeaba.", true],
  valvula: ["energia", "artesania", 8, 44, "oficio", "olla que silba", "{n} oyó silbar la caldera antes de que reventara y le dejó una salida.", true],
  coque: ["materiales", "mineria", 8, 46, "oficio", "hulla cocida", "{n} coció la piedra negra como la leña dormida y ardió más limpia.", true],
  vagoneta_cable: ["transporte", "mineria", 8, 44, "oficio", "mina que sube sola", "{n} ató la vagoneta a un cable y la máquina la subió por la galería."],
  caldera: ["energia", "artesania", 9, 52, "oficio", "vapor que gira", "{n} hizo que el vapor empujara una rueda en vez de una bomba.", true],
  vapor_roca: ["energia", "mineria", 9, 48, "oficio", "aliento de la roca", "{n} tapó una grieta que echaba vapor y la tapa empezó a temblar."],
  gran_rueda: ["energia", "construccion", 8, 44, "oficio", "rueda grande", "{n} hizo la rueda de hierro el doble de alta que la de madera."],
  chimenea_alta: ["construccion", "construccion", 8, 40, "oficio", "chimenea que toca el cielo", "{n} subió la chimenea tan alto que el humo se fue con el viento."],
  pajaro_mina: ["salud", "mineria", 7, 34, "comun", "el pájaro que avisa", "{n} vio callar al pájaro que había bajado en el bolsillo y salió corriendo."],
  filtro_arena: ["salud", "agricultura", 8, 40, "oficio", "agua que pasa por arena", "{n} vio que el agua salía clara del otro lado del banco de arena."],
  plano_ciudad: ["instituciones", "construccion", 8, 44, "oficio", "la ciudad trazada", "{n} dibujó la ciudad entera en una hoja y le dio a cada barrio su color."],
  fabrica: ["instituciones", "artesania", 9, 50, "oficio", "casa de muchas manos", "{n} juntó a todos los talleres bajo un techo alrededor de una sola máquina."],
  tunel_vapor: ["transporte", "construccion", 9, 52, "oficio", "camino que humea", "{n} hizo correr la vagoneta de cable hasta la otra ciudad con su propia caldera."],
  // --- Era del Rayo
  dinamo: ["energia", "artesania", 9, 54, "oficio", "rayo atado", "{n} hizo girar un imán dentro de un rollo de cobre y saltó una chispa.", true],
  hilo_cobre: ["energia", "construccion", 9, 50, "oficio", "hilo que lleva el rayo", "{n} tendió un hilo de cobre de la dinamo a la casa y la lámpara se encendió.", true],
  acumulador: ["energia", "artesania", 9, 48, "oficio", "jarra de rayo", "{n} guardó el rayo de la noche en jarras para la mañana."],
  luz_blanca: ["energia", "artesania", 9, 48, "oficio", "luz blanca", "{n} vio un hilo fino ponerse blanco con el rayo sin quemarse."],
  ventilacion: ["salud", "mineria", 9, 46, "oficio", "viento hecho a mano", "{n} puso aspas en la dinamo al revés y el aire empezó a correr por la galería."],
  represa_rayo: ["energia", "construccion", 10, 52, "oficio", "presa que alumbra", "{n} puso la dinamo al pie de la presa y el agua empezó a dar luz."],
  telegrafo: ["instituciones", "social", 9, 52, "oficio", "hilo que habla", "{n} cortó y abrió el rayo en el hilo largo y en la otra ciudad la aguja saltó.", true],
  // --- Era de las Estrellas Profundas
  agua_cerrada: ["subsistencia", "agricultura", 10, 58, "oficio", "agua que vuelve", "{n} filtró el agua usada tantas veces que no hizo falta traer más.", true],
  aire_fabricado: ["salud", "artesania", 10, 62, "oficio", "aire hecho a mano", "{n} vio burbujas salir del agua con el rayo y la llama creció encima.", true],
  tanque_cultivo: ["subsistencia", "agricultura", 10, 56, "oficio", "huerto en el agua", "{n} puso las raíces en el agua con luz blanca y crecieron sin tierra."],
  calor_nucleo: ["energia", "mineria", 10, 60, "oficio", "calor del corazón", "{n} bajó un caño hasta la roca que quema y el agua subió hirviendo.", true],
  sol_de_abajo: ["energia", "artesania", 11, 60, "oficio", "sol de abajo", "{n} juntó el calor de lo hondo y la luz blanca en un cuarto que parecía de día."],
};

const PENDIENTE = "Su modelo en la vista 3D y su tarjeta completa, si todavía faltan (los de la vista de las eras).";

/**
 * Claves de la ficha que ningún sistema lee con `unlocked`: su tramo mira el saber por su id (`sabe(id)` con las listas
 * `SABERES_*` y el campo `saber` de las tablas de src/content). En la lista jugable no se ponen (AUD5-09: toda clave la
 * lee alguien); si no queda ninguna, la clave es el id del saber, que es lo que su tramo lee.
 */
const CLAVES_SIN_LECTOR: ReadonlySet<string> = new Set([
  "horno_bajo", "esponja", "herreria", "reparar_metal", "molino_viento", "fuelle_movido", "tala_turnos", "ceca", "vidrio_soplado",
  "remiendo_lucido", "serie", "compost", "vagoneta_cable", "linea_vapor", "jaula_pajaro", "fuente_publica", "barrio_luz",
  "lamparas_cultivo", "represa_dinamo", "agua_cerrada", "peces_tanque",
]);

/**
 * Lo que pide, en saberes jugables: lo que todavía está en `SABER_FUTURO` (las cuentas de vidrio y el barro que no bebe
 * del 10a, que nadie abrió) se cambia por lo que eso pide, hasta llegar a saberes que existen.
 */
function pide(f: SaberFuturo, futuro: ReadonlyMap<string, SaberFuturo>): string[][] {
  const out: string[] = [];
  const ver = (r: string, d: number): void => {
    const g = futuro.get(r);
    if (!g || d > 4) {
      if (!out.includes(r)) out.push(r);
      return;
    }
    for (const q of g.requires ?? []) ver(q, d + 1);
  };
  for (const r of f.requires ?? []) ver(r, 0);
  return out.map((r) => [r]);
}

function abrir(f: SaberFuturo, futuro: ReadonlyMap<string, SaberFuturo>): DescubrimientoDef {
  const x = EXTRA[f.id];
  if (!x) throw new Error(`saber-eras: falta lo de ${f.id}`);
  const [domain, skill, minLevel, cost, ensena, concepto, why, key] = x;
  const claves = f.unlocks.filter((k) => !CLAVES_SIN_LECTOR.has(k));
  return {
    id: f.id,
    name: f.name,
    domain,
    era: ERA_DE[f.era],
    requires: pide(f, futuro),
    skill,
    minLevel,
    cost,
    unlocks: claves.length ? claves : [f.id],
    text: f.text,
    ...(key ? { key: true } : {}),
    why: [why],
    seVe: { vista: f.vista.replace(/\s*\([A-Z]\d+\)/g, ""), donde: ["mapa", "interfaz"], pendiente: PENDIENTE },
    ensena,
    concepto,
  };
}

/** Los del 10a que siguen en `SABER_FUTURO` y alguno de aquí pide (con lo que piden ellos). */
const FUTURO_10A: ReadonlyMap<string, SaberFuturo> = new Map([
  ["cuentas_vidrio", { id: "cuentas_vidrio", name: "", era: "bronce", unlocks: [], text: "", vista: "", requires: ["fundicion"] }],
  ["vidriado", { id: "vidriado", name: "", era: "bronce", unlocks: [], text: "", vista: "", requires: ["horno"] }],
]);

/** Eras 4 a 6 (Hierro, Gremios, Pólvora), en el orden en que estaban en `SABER_FUTURO`. */
export const SABER_ERAS_4_6: readonly DescubrimientoDef[] = FUTURO_4_6.map((f) => abrir(f, FUTURO_10A));
/** Eras 7 a 9 (Vapor, Rayo, Estrellas Profundas), en el orden de `SABER_INDUSTRIA`. */
export const SABER_ERAS_7_9: readonly DescubrimientoDef[] = SABER_INDUSTRIA.map((f) => abrir(f, FUTURO_10A));
/** Todos los ids (para `FUERA_DE_HISTORIA` y las pruebas). */
export const IDS_SABER_ERAS: readonly string[] = [...FUTURO_4_6, ...SABER_INDUSTRIA].map((f) => f.id);

/**
 * Lo que pide cada prueba del paso a la era siguiente, indagable una era antes (como `PIDE_LA_FUNDICION` del Bronce
 * jugable: ninguna prueba pide algo que solo se aprende después de cruzarla). Del Bronce al Hierro, la esponja y la
 * rueda del agua (con la noria y la forja que piden); a los Gremios, la mesa del oficio (o veinte tablillas); a la
 * Pólvora, papel, prensa y academia; al Vapor, la bomba de fuego y la hulla cocida; al Rayo, la dinamo con su hilo y
 * el telégrafo; a las Estrellas, el agua cerrada, el aire hecho a mano y el calor del núcleo.
 */
export const PIDE_EL_PASO: readonly string[] = [
  "hierro", "forja", "noria_tiro", "rueda_agua",
  "gremio",
  "papel", "prensa", "academia",
  "bomba_fuego", "coque",
  "dinamo", "hilo_cobre", "telegrafo",
  "agua_cerrada", "aire_fabricado", "calor_nucleo",
];
