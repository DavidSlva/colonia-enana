/**
 * Sucesos raros con criaturas (fase 8e, tramo C5; docs/diseno.md, "Criaturas fantásticas", "Integración": "Sucesos raros
 * (6d)"). Mismo formato y reglas que src/content/rarezas.ts; el motor los junta al final de `RAREZAS`.
 *
 * Cada uno nace de un GANCHO que deja src/core/criaturas/oficios.ts cuando el estado real lo muestra (una vez por día):
 *  - "cr_velo": un velo de velatriz entero en una galería (fauna fantástica, C1); casilla del velo.
 *  - "cr_cachorro": la colonia cría un cachorro de garrón (crianza, C2); persona: quien lo cría; casilla: su corral.
 *  - "cr_rezagado": el bramador viejo que se quedó atrás del paso (C1); casilla: donde pasta.
 *  - "cr_tocon": el tocón de las ofrendas de los mañosos (C1); tick: cuando se puso.
 *  - "cr_campana": la campana de hueso colgada junto a la boca (C5, desde el Bronce).
 * Así la causa se lee como cadena ("Hace 12 días que un velo cuelga en la galería…" → lo que pasó), y la cláusula es
 * verdadera porque el gancho se quita cuando la causa ya no está. Nada de esto mata (decisión de David del 23 de
 * diciembre: las muertes esperan a la enfermería): lo que hace daño tiene señal antes y solo deja heridas leves.
 *
 * Los ids se guardan en las partidas y en la crónica: no se renombran. Textos propios (cimiento 3).
 */
import type { FiltroActor } from "./types";
import type { Detonante, MarcaRara } from "./rarezas";

/** MarcaRara.Grietas (sin importar el valor: rarezas.ts importa este archivo). */
const GRIETAS = 3 as MarcaRara;

const ADULTO: FiltroActor = { edad: { op: ">=", v: 12 } };
const NINO: FiltroActor = { edad: { op: "<", v: 12 }, disponible: false };

/** Claves de gancho que deja criaturas/oficios.ts (agregar al final). */
export const GANCHOS_CRIATURA = ["cr_velo", "cr_cachorro", "cr_rezagado", "cr_tocon", "cr_campana"] as const;
export type GanchoCriatura = (typeof GANCHOS_CRIATURA)[number];

export const RAREZAS_CRIATURAS: readonly Detonante[] = [
  {
    id: "velo_dormitorio",
    nombre: "La velatriz del dormitorio",
    familia: "animal",
    grado: "raro",
    eras: [1, 2, 3],
    tasa: 40,
    causas: [{ si: { gancho: "cr_velo", dias: 2 }, t: "Hace {v} días que un velo de velatriz cuelga entero en una galería." }],
    gancho: "cr_velo",
    lugar: "gancho",
    lugarTexto: "Fue en la galería del nivel {nivel}, la del velo.",
    actores: [{ rol: "a", filtro: ADULTO, t: "{a.nombre} dormía cerca de esa galería.", preferir: [{ edad: { op: "<", v: 20 } }, { rasgo: { id: "curiosidad", es: "alto" } }] }],
    desenlaces: [
      {
        id: "seda_entera",
        requiere: [{ si: { saber: "velario", tiene: true }, t: "La colonia sabe armar un velario." }],
        gravedad: "buena",
        titulo: "La velatriz del dormitorio",
        texto: "{a.nombre} despierta con un velo blanco tendido sobre su cama y una velatriz quieta en el techo. No grita: llama a quien sabe de velarios, que enrolla la seda entera sin romperla.",
        efectos: [
          { tipo: "rz_materia", mat: "seda_velo", n: 2 },
          { tipo: "animo", a: "a", etiqueta: "Durmió bajo un velo de seda", valor: 5, dias: 8 },
        ],
        cronica: "{a.nombre} despertó bajo un velo de velatriz y no gritó: la seda se juntó entera.",
        importancia: 2,
        tono: "asombro",
        mito: "a quien duerme quieto las velatrices le tejen el sueño con hilo que no se pudre",
      },
      {
        id: "velo_quemado",
        gravedad: "neutra",
        titulo: "La velatriz del dormitorio",
        texto: "{a.nombre} despierta con un velo blanco tendido sobre su cama y una velatriz quieta en el techo. Los mayores queman el velo con una tea; la velatriz se va por la grieta.",
        efectos: [{ tipo: "animo", a: "a", etiqueta: "Despertó bajo un velo de velatriz", valor: -3, dias: 4 }],
        cronica: "Una velatriz tendió su velo sobre la cama de {a.nombre}; los mayores lo quemaron con una tea.",
        importancia: 2,
        tono: "miedo",
        mito: "hubo una noche en que lo blanco bajó del techo a mirar dormir a los enanos",
      },
    ],
  },
  {
    id: "cachorro_sigue",
    nombre: "El cachorro que sigue a un niño",
    familia: "animal",
    grado: "poco_comun",
    eras: [1, 2, 3],
    tasa: 60,
    causas: [{ si: { gancho: "cr_cachorro", dias: 4 }, t: "Hace {v} días que la colonia cría un cachorro de garrón." }],
    gancho: "cr_cachorro",
    lugar: "gancho",
    lugarTexto: "Pasó junto al corral del nivel {nivel}.",
    actores: [{ rol: "a", filtro: NINO, t: "{a.nombre} es de los más chicos de la colonia." }],
    desenlaces: [
      {
        id: "lo_sigue",
        gravedad: "buena",
        titulo: "El cachorro que sigue a un niño",
        texto: "El cachorro de garrón ya no se queda en el corral: sigue a {a.nombre} a todas partes, se echa a sus pies cuando come y gruñe a quien le levanta la voz. Desde entonces le dicen {epiteto}.",
        efectos: [
          { tipo: "rz_epiteto", a: "a" },
          { tipo: "animo", a: "a", etiqueta: "El cachorro lo sigue a todas partes", valor: 6, dias: 12 },
        ],
        cronica: "El cachorro de garrón eligió a {a.nombre} y lo seguía a todas partes; le dicen {epiteto}.",
        importancia: 2,
        tono: "orgullo",
        mito: "la fiera del invierno elige a un niño de cada generación y lo cuida hasta que crece",
      },
      {
        id: "aprende_amansar",
        requiere: [{ si: { saber: "amansar", tiene: true }, t: "La colonia sabe amansar." }],
        gravedad: "buena",
        titulo: "Lo que enseñó el cachorro",
        texto: "{a.nombre} pasa las tardes en el corral con el cachorro de garrón. Aprende sola lo que nadie le enseñó: a quedarse quieta, a dar de comer de la mano sin soltar.",
        efectos: [
          { tipo: "experiencia", a: "a", oficio: "agricultura", xp: 40 },
          { tipo: "animo", a: "a", etiqueta: "Aprendió del cachorro", valor: 4, dias: 8 },
        ],
        cronica: "{a.nombre} aprendió a amansar mirando al cachorro de garrón del corral.",
        importancia: 2,
        tono: "orgullo",
        mito: "los que amansan aprendieron primero de una cría, no de un maestro",
      },
    ],
  },
  {
    id: "rezagado_fuego",
    nombre: "El bramador que no siguió",
    familia: "animal",
    grado: "raro",
    eras: [1, 2, 3],
    tasa: 50,
    causas: [{ si: { gancho: "cr_rezagado", dias: 1 }, t: "Hace {v} días que un bramador viejo se quedó atrás de la manada." }],
    gancho: "cr_rezagado",
    lugar: "gancho",
    lugarTexto: "Pastaba solo junto a la ruta del paso.",
    actores: [{ rol: "a", filtro: ADULTO, t: "{a.nombre} fue quien salió a verlo.", preferir: [{ edad: { op: ">=", v: 50 } }, { rasgo: { id: "calidez", es: "alto" } }] }],
    desenlaces: [
      {
        id: "junto_al_fuego",
        gravedad: "buena",
        titulo: "El bramador que no siguió",
        texto: "Al caer la noche el bramador viejo deja la ruta y se echa junto a la hoguera, con la crin sobre los ojos. {a.nombre} le habla hasta que se duerme. Nadie lo caza esa noche.",
        efectos: [
          { tipo: "animo", a: "a", etiqueta: "Pasó la noche con el bramador viejo", valor: 5, dias: 8 },
          { tipo: "animo", a: "otros", etiqueta: "Un bramador durmió junto al fuego", valor: 2, dias: 4 },
        ],
        cronica: "El bramador que no siguió a la manada durmió una noche junto al fuego, y {a.nombre} le habló.",
        importancia: 2,
        tono: "asombro",
        mito: "el bramador que se queda atrás viene a morir donde hay fuego, porque recuerda cuando su manada era gente",
      },
      {
        id: "volvio_a_la_ruta",
        gravedad: "neutra",
        titulo: "El bramador que no siguió",
        texto: "{a.nombre} ve al bramador viejo mirar hacia donde se fue la manada una tarde entera, sin pastar. Al alba el pasto de la ruta está pisado otra vez: se fue detrás, solo.",
        efectos: [{ tipo: "animo", a: "a", etiqueta: "Vio irse al bramador viejo", valor: -2, dias: 4 }],
        cronica: "El bramador viejo que se había quedado se fue solo detrás de la manada; {a.nombre} lo vio irse.",
        importancia: 2,
        tono: "pena",
        mito: "ningún bramador muere lejos de su ruta: el último siempre alcanza a los otros",
      },
    ],
  },
  {
    id: "tocon_ajeno",
    nombre: "Lo que dejaron en el tocón",
    familia: "hallazgo",
    grado: "raro",
    eras: [1, 2, 3],
    tasa: 40,
    causas: [{ si: { gancho: "cr_tocon", dias: 20 }, t: "Hace {v} días que la colonia deja baratijas en el tocón de los mañosos." }],
    gancho: "cr_tocon",
    lugar: "gancho",
    lugarTexto: "Fue en el tocón de las ofrendas, en la superficie.",
    actores: [{ rol: "a", filtro: ADULTO, t: "{a.nombre} pasó por el tocón al alba.", preferir: [{ rasgo: { id: "curiosidad", es: "alto" } }] }],
    desenlaces: [
      {
        id: "cuenta_ajena",
        gravedad: "buena",
        titulo: "Lo que dejaron en el tocón",
        texto: "Entre las semillas del tocón hay una cuenta de hueso tallada con un dibujo que nadie de la colonia sabe hacer. {a.nombre} la guarda: alguien, lejos, se la dio a los mañosos, y los mañosos nos la dieron a nosotros.",
        efectos: [
          { tipo: "artefacto", a: "a" },
          { tipo: "animo", a: "a", etiqueta: "Halló una cuenta de otras manos", valor: 5, dias: 8 },
        ],
        cronica: "Los mañosos dejaron en el tocón una cuenta tallada por otras manos; la guarda {a.nombre}.",
        importancia: 2,
        tono: "asombro",
        mito: "los mañosos llevan cosas de un pueblo a otro, y así los pueblos se conocen sin verse",
      },
      {
        id: "semillas_negras",
        gravedad: "buena",
        titulo: "Lo que dejaron en el tocón",
        texto: "En el tocón hay un puñado de semillas negras y brillantes, de un fruto que no crece aquí. {a.nombre} las prueba con cuidado: son dulces y llenan.",
        efectos: [
          { tipo: "recurso", recurso: "comida", cantidad: 6 },
          { tipo: "animo", a: "a", etiqueta: "Probó las semillas del tocón", valor: 3, dias: 5 },
        ],
        cronica: "Los mañosos dejaron en el tocón semillas negras de un fruto de lejos; {a.nombre} las probó primero.",
        importancia: 2,
        tono: "asombro",
        mito: "el tocón de los mañosos devuelve más de lo que se le da, si nadie mira",
      },
    ],
  },
  {
    id: "campana_sola",
    nombre: "La campana que sonó sola",
    familia: "subsuelo",
    grado: "raro",
    eras: [1, 2, 3],
    tasa: 40,
    causas: [
      { si: { gancho: "cr_campana", dias: 10 }, t: "Hace {v} días que la campana de hueso cuelga junto a la boca." },
      { si: { c: { m: "sala_mayor", op: ">=", v: 25 } }, t: "La sala más grande bajo tierra tiene {v} casillas sin columna." },
    ],
    gancho: "cr_campana",
    lugar: "sala",
    lugarTexto: "Es la sala grande del nivel {nivel}.",
    actores: [{ rol: "a", filtro: ADULTO, t: "{a.nombre} trabajaba en la sala cuando sonó.", preferir: [{ oficio: { id: "mineria", min: 3 } }] }],
    senal: {
      dias: [3, 4],
      titulo: "La campana de hueso suena sola",
      texto: "Sin viento y sin nadie cerca, la campana de hueso de la boca suena. Los que saben dicen que el oyelejos oía venir la roca: algo se mueve en la sala grande del nivel {nivel}.",
      marca: GRIETAS,
      opciones: [
        {
          texto: "Sacar a todos de la sala",
          efectos: [{ tipo: "rz_desmarcar" }],
          resultado: "Nadie trabaja en la sala del nivel {nivel} hasta que la campana calle.",
          cronica: "Cuando sonó la campana de hueso, la colonia salió de la sala grande del nivel {nivel}.",
        },
        {
          texto: "Seguir trabajando",
          efectos: [],
          resultado: "Siguen trabajando en la sala: una campana no manda.",
          cronica: "Sonó la campana de hueso y la colonia siguió trabajando en la sala grande.",
        },
      ],
    },
    desenlaces: [
      {
        id: "calla",
        requiere: [{ si: { respuesta: "prudente" }, t: "Se sacó a todos de la sala cuando sonó la campana." }],
        gravedad: "neutra",
        titulo: "La campana calló",
        texto: "Tres días vacía la sala, y la campana calla. Al volver, {a.nombre} encuentra una grieta nueva de pared a pared y polvo fresco en el suelo: le ponen una columna antes de seguir.",
        efectos: [{ tipo: "animo", a: "todos", etiqueta: "La campana de hueso avisó a tiempo", valor: 3, dias: 6 }],
        cronica: "La campana de hueso sonó sola y la colonia dejó la sala grande; al volver había una grieta nueva.",
        importancia: 2,
        tono: "orgullo",
        mito: "el hueso del que oye lejos sigue oyendo después de muerto, y avisa a quien lo cuelga",
      },
      {
        id: "cayo_el_techo",
        requiere: [{ si: { respuesta: "nada" }, t: "Se siguió trabajando en la sala después de que sonó." }],
        gravedad: "mala",
        danio: true,
        titulo: "Cayó el techo de la sala",
        texto: "Al tercer día de sonar la campana, el techo de la sala grande se viene abajo. {a.nombre} y los que estaban cerca salen entre el polvo con golpes; nadie quedó debajo.",
        efectos: [
          { tipo: "mapa", cambio: "derrumbe", radio: 2 },
          { tipo: "herida", a: "a", gravedad: "leve" },
        ],
        cronica: "La campana de hueso sonó tres días y nadie dejó la sala: cayó el techo y {a.nombre} salió con golpes.",
        importancia: 2,
        tono: "miedo",
        mito: "cuando la campana de hueso suena, la roca ya decidió: solo queda irse",
      },
    ],
  },
];
