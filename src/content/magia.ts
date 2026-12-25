/**
 * "Magia y dioses" (tramo MD0): el contenido de la magia. Técnicas de las cinco fuentes, marcas, lugares de poder,
 * brebajes, maldiciones, desbordes y el catálogo de dones por esfera que piden las criaturas (`donDe` de
 * `MagiaCriaturasHook`). Solo datos; los usan MD2, MD3 y MD4. Fichas M1 a M5 en docs/diseno.md, "La magia: fuentes,
 * mecánica y precio". Los ids de `saber` son los descubrimientos que MD2 y MD4 agregan al final de content/saber.ts.
 */
import type { Esfera } from "./types";
import type { AjusteArcano, BrebajeK, DesbordeK, Escuela, LugarPoderK, MarcaK, TecnicaDef } from "../core/magia/api";
import type { MaldicionK } from "../core/dioses/api";

/** Las técnicas (fichas M1 a M5). `hondura`: lo que sube por uso. */
export const TECNICAS: readonly TecnicaDef[] = [
  { id: "ruego", escuela: "ruego", saber: "palabra_que_pide", hondura: 15, tope: "Uno por estación y dios, con poder 30 y favor 0 o más.", riesgo: "Si el dios está molesto, pedir lo ofende más.", seVe: "Brazos alzados en el altar y una columna de luz del color del dios." },
  { id: "suplica", escuela: "ruego", saber: "palabra_que_pide", hondura: 40, tope: "Un milagro por dios cada diez años, con poder 60.", riesgo: "Deja un voto grande; romperlo es ofensa grave.", seVe: "La columna de luz se abre y cae como partículas de la esfera.", jugador: true },
  { id: "marca_firmeza", escuela: "marca", saber: "marca_tallada", hondura: 10, tope: "En cinco casillas el techo no se derrumba; se gasta en cuatro tramos.", riesgo: "Puede invertirse: pega la roca y cierra un pasillo.", seVe: "Surco ocre que brilla en la pared." },
  { id: "marca_frescor", escuela: "marca", saber: "marca_tallada", hondura: 10, tope: "Lo guardado se pudre a la mitad, nunca menos que en la vasija.", riesgo: "Puede invertirse: hiela lo guardado y se pierde un tercio.", seVe: "Surco azul en la despensa." },
  { id: "marca_guarda", escuela: "marca", saber: "runas_sostienen", hondura: 10, tope: "Una fiera o bestia no cruza el umbral sin romperla, y romperla avisa.", riesgo: "Puede invertirse: encierra a los de adentro.", seVe: "Surco rojo en el umbral." },
  { id: "marca_calma", escuela: "marca", saber: "runas_sostienen", hondura: 10, tope: "Sin pesadillas de sucesos en el dormitorio.", riesgo: "Puede invertirse: nadie despierta a tiempo.", seVe: "Surco violeta en el dormitorio." },
  { id: "marca_hallazgo", escuela: "marca", saber: "runas_sostienen", hondura: 10, tope: "La veta más cercana a ocho casillas se ve.", riesgo: "Puede mostrar una veta que no existe.", seVe: "Surco dorado en la mina." },
  { id: "velar", escuela: "vigilia", saber: "velar", hondura: 20, tope: "Una noche en el lugar: su línea de indagación avanza un día.", riesgo: "Un lugar velado mucho se cansa una estación.", seVe: "Sentado en el lugar, con un halo que crece con la noche." },
  { id: "vigilia_larga", escuela: "vigilia", saber: "velar", hondura: 50, tope: "Una visión por estación, o un tercio de una línea.", riesgo: "Con hondura alta puede quedarse dos días en la visión.", seVe: "El halo se vuelve columna y el lugar enciende su partícula.", jugador: true },
  { id: "unguento", escuela: "mezcla", saber: "olla_que_cura", hondura: 5, tope: "Una herida baja un tramo; no cura a nadie de muerte.", riesgo: "Mal hecho, enferma un día.", seVe: "Vasija humeante sobre el fuego." },
  { id: "brebaje", escuela: "mezcla", saber: "olla_que_cura", hondura: 10, tope: "Unos días de efecto; pide material de criatura.", riesgo: "Tomado seguido, lo piden una estación.", seVe: "Frascos de color en la repisa." },
  { id: "callada", escuela: "callada", saber: "dicen_los_callados", hondura: 60, tope: "Un saber perdido vuelve a medias, o lo que el muerto quiso dejar.", riesgo: "Envejece dos años; los demás dioses se ofenden.", seVe: "Niebla fría y el muerto translúcido sentado frente a quien habla.", jugador: true },
];

/** Las cinco marcas: nombre (≤ título), color de su surco, lo que cuesta y su vuelta cuando se invierten (≤ causa). */
export const MARCAS_DEF: Readonly<Record<MarcaK, { nombre: string; color: string; cuesta: string; invertida: string }>> = {
  firmeza: { nombre: "Marca de firmeza", color: "ocre", cuesta: "ocre", invertida: "La marca de firmeza pegó la roca y el pasillo se cerró." },
  frescor: { nombre: "Marca de frescor", color: "azul", cuesta: "ceniza de hueso", invertida: "La marca de frescor heló la despensa: se perdió un tercio." },
  guarda: { nombre: "Marca de guarda", color: "rojo", cuesta: "esencia de una Grande", invertida: "La marca de guarda encerró a los de adentro." },
  calma: { nombre: "Marca de calma", color: "violeta", cuesta: "ceniza de hueso", invertida: "La marca de calma no dejó despertar a nadie a tiempo." },
  hallazgo: { nombre: "Marca de hallazgo", color: "dorado", cuesta: "ocre", invertida: "La marca de hallazgo mostró una veta que no existe." },
};

/** Los lugares de poder (≤ título el nombre; ≤ causa la línea de la tarjeta). */
export const LUGARES_DEF: Readonly<Record<LugarPoderK, { nombre: string; particula: string; texto: string }>> = {
  veta_canta: { nombre: "La veta que canta", particula: "polvo dorado", texto: "Una veta que zumba cuando nadie pica." },
  agua_honda: { nombre: "El agua honda", particula: "vapor", texto: "Agua quieta que no tiene fondo a la vista." },
  piedra_rayo: { nombre: "La piedra del rayo", particula: "chispas", texto: "Una piedra negra que el rayo buscó más de una vez." },
  grieta_respira: { nombre: "La grieta que respira", particula: "neblina", texto: "Una grieta que suelta aire tibio y lo vuelve a tomar." },
};

/** Los brebajes de la Mezcla, con la esfera de la esencia que piden (≤ título, ≤ causa). */
export const BREBAJES_DEF: Readonly<Record<BrebajeK, { nombre: string; esencia: readonly Esfera[]; efecto: string }>> = {
  unguento: { nombre: "Ungüento", esencia: ["hongos", "agua"], efecto: "Una herida baja un tramo." },
  ojo: { nombre: "Brebaje del ojo", esencia: ["oscuridad", "profundidad"], efecto: "Ve en lo oscuro cinco días: cava lo hondo sin antorcha." },
  aguante: { nombre: "Brebaje del aguante", esencia: ["montana", "fuego", "cielo"], efecto: "Frío y fatiga no le pesan tres días." },
  sueno_hondo: { nombre: "Sueño hondo", esencia: ["sueno"], efecto: "Descansa dos noches en una." },
};

/** El catálogo de dones por esfera para las criaturas (`donDe`): nombre (≤ título), su golpe, su aviso y su remedio (≤ causa). */
export const DONES: Readonly<Record<Esfera, { id: string; nombre: string; golpe: string; aviso: string; remedio: string }>> = {
  piedra: { id: "piel_roca", nombre: "Piel de roca", golpe: "Los golpes rebotan en su piel.", aviso: "Se oye roca contra roca cuando anda.", remedio: "Lanzas con punta endurecida en las junturas." },
  fuego: { id: "aliento_brasa", nombre: "Aliento de brasa", golpe: "Escupe brasas que prenden lo que arde.", aviso: "Huele a humo antes de verla.", remedio: "Agua a mano y nada que arda en su camino." },
  muerte: { id: "mirada_hiela", nombre: "Mirada que hiela", golpe: "Quien la mira se queda quieto de miedo.", aviso: "Los animales se callan cerca.", remedio: "Ir de a muchos y no mirarla a los ojos." },
  profundidad: { id: "olor_hondo", nombre: "Olor de lo hondo", golpe: "Su olor hace perder el camino.", aviso: "El aire huele a piedra mojada.", remedio: "Marcar el camino con muescas." },
  agua: { id: "arrastre", nombre: "Arrastre", golpe: "Arrastra al agua a quien atrapa.", aviso: "El agua se mueve sin viento.", remedio: "No acercarse a la orilla sola." },
  hongos: { id: "esporas_duermen", nombre: "Esporas que adormecen", golpe: "Suelta esporas que dan sueño.", aviso: "Brillo de esporas en el aire.", remedio: "Paños mojados en la boca." },
  oscuridad: { id: "sombra", nombre: "Esconderse en la sombra", golpe: "Desaparece en lo oscuro y vuelve por detrás.", aviso: "Las antorchas parpadean.", remedio: "Mucha luz donde pasa." },
  cielo: { id: "vuelo_corto", nombre: "Vuelo corto", golpe: "Salta por encima de los muros bajos.", aviso: "Una sombra pasa por el suelo.", remedio: "Techos y muros altos en las bocas." },
  montana: { id: "temblor_pisa", nombre: "Temblor al pisar", golpe: "Donde pisa, la roca tiembla.", aviso: "El polvo cae del techo.", remedio: "Galerías anchas y puntales." },
  sueno: { id: "sueno_llama", nombre: "Sueño que llama", golpe: "Llama en sueños y alguien sale a buscarla.", aviso: "Varios sueñan lo mismo.", remedio: "Que alguien vele de noche." },
  // MD7: las esferas de las eras.
  fragua: { id: "piel_metal", nombre: "Piel de metal", golpe: "Su cuero es duro como una hoja martillada.", aviso: "Suena a campana cuando choca.", remedio: "Mazas, no filos." },
  juramento: { id: "voz_ata", nombre: "Voz que ata", golpe: "Lo que dice cerca de alguien lo deja quieto.", aviso: "Repite lo que oye.", remedio: "Taparse los oídos con cera." },
  oficio: { id: "mano_hace", nombre: "Mano que hace", golpe: "Arma trampas con lo que encuentra.", aviso: "Aparecen nudos y palos atados.", remedio: "Revisar el camino antes de pasar." },
  letra: { id: "marca_borra", nombre: "Marca que borra", golpe: "Donde pasa, las marcas y las runas se borran.", aviso: "Las runas se ven gastadas.", remedio: "Grabar hondo y vigilar los umbrales." },
};

/** Las maldiciones (MD3): nombre (≤ título), lo que hace y cómo se ve (≤ causa), cómo se levanta (≤ texto). */
export const MALDICIONES_DEF: Readonly<Record<MaldicionK, { nombre: string; efecto: string; seVe: string; levantar: string }>> = {
  desvelado: { nombre: "El Desvelado", efecto: "No duerme ni sueña; trabaja de noche y quienes duermen cerca descansan peor.", seVe: "Ojos sin párpado caído, siempre de pie.", levantar: "Devolver lo robado, rehacer el altar con el rito, peregrinar al santuario o una súplica con voto." },
  seco: { nombre: "El Seco", efecto: "Lo que cocina se agria y el bancal que cuida no crece.", seVe: "Manos grises.", levantar: "Devolver lo robado, rehacer el altar con el rito, peregrinar al santuario o una súplica con voto." },
  mudado: { nombre: "El Mudado", efecto: "En las noches de la señal de su dios se vuelve una criatura de su esfera.", seVe: "Desaparece en las noches de la señal.", levantar: "Devolver lo robado, rehacer el altar con el rito, peregrinar al santuario o una súplica con voto." },
};

/** Desbordes por fuente (≤ causa). La carta dice después qué pesó: "Hondura 72, mano torpe, el lugar cansado". */
export const DESBORDES: Readonly<Record<Escuela, readonly { k: DesbordeK; texto: string }[]>> = {
  ruego: [
    { k: "otro_dios", texto: "Respondió {otro}, que nadie llamó, y ahora quiere su parte." },
    { k: "de_mas", texto: "{dios} respondió de más: llovió tres días en vez de uno." },
    { k: "mirando", texto: "{dios} se quedó mirando: señales sin parar una estación." },
  ],
  marca: [{ k: "invertida", texto: "La marca de {a.nombre} se dio vuelta." }],
  vigilia: [
    { k: "vision_compartida", texto: "Toda la colonia soñó lo mismo que {a.nombre}." },
    { k: "saber_torcido", texto: "{a.nombre} volvió sabiendo algo que nadie entiende." },
    { k: "lugar_despierta", texto: "{lugar} despertó y ya no es lo que era." },
  ],
  mezcla: [
    { k: "estalla", texto: "La vasija de {a.nombre} estalló en la cocina." },
    { k: "muda", texto: "El brebaje mudó a {a.nombre}: los demás lo miran distinto." },
    { k: "plaga", texto: "La hiel de la mezcla atrajo a otras de su especie." },
  ],
  callada: [
    { k: "no_se_va", texto: "{b.nombre} no se fue: se queda junto a su tumba y habla de noche." },
    { k: "de_mas_muerto", texto: "{b.nombre} dijo de más, y lo que dijo abre un pleito." },
    { k: "otro_muerto", texto: "Contestó otro muerto, uno que nadie llamó." },
  ],
};

/** El ajuste "¿Cuánto usan lo arcano?" (≤ opción la etiqueta, ≤ causa la línea). */
export const AJUSTE_ARCANO: Readonly<Record<AjusteArcano, { label: string; texto: string }>> = {
  nada: { label: "Nada", texto: "Nadie usa lo arcano por su cuenta." },
  siempre: { label: "Lo de siempre", texto: "Lo cotidiano lo hacen solos, sin pasar de lo hondo que aguantan." },
  aprieta: { label: "Cuando aprieta", texto: "Solo en una crisis, con menos riesgo de desborde y menos efecto." },
};

/** Textos de la hondura (≤ causa; ≤ etiquetaAnimo el pensamiento). */
export const HONDURA_TEXTOS = {
  barra: "Hondura",
  pesa: "Le pesa lo hondo",
  riesgo: "Hondura {n}: puede perder la cabeza (1 de cada 4).",
  descansa: "Descansar en cama la baja.",
} as const;

/**
 * MD2 · Ruego, Marcas y Vigilia (docs/diseno.md, "Ficha de vista MD2"): los textos que usa `src/core/magia/`. Títulos
 * ≤ 32, textos ≤ 230, causas ≤ 120, opciones ≤ 40, crónica ≤ 100 y pensamientos ≤ 40 (LIMITES).
 */
export const MAGIA_MD2 = {
  /** La ficha: el don, la hondura y su causa. */
  ficha: {
    titulo: "Lo arcano",
    don: "Don {n}",
    conDon: "tiene don",
    sinDon: "poco don",
    hondura: "Hondura {n}",
    sabe: "Sabe: {lista}",
    velar: "Que vele",
    causaRuego: "Rogó a {dios} hace {d} días.",
    causaMarca: "Grabó o repasó {n} marcas esta semana.",
    causaVela: "Veló en {lugar} hace {d} días.",
    causaLarga: "Veló una noche larga hace {d} días.",
    descansa: "Descansar en cama la baja 5 por noche.",
  },
  /** Las exposiciones: lo que abre cada línea de lo arcano (el "¿Por qué?" de la línea, ≤ causa). */
  expone: {
    palabra_que_pide: "{dios} despertó: {a.nombre} quiere saber cómo pedirle.",
    velar: "{a.nombre} oyó a {lugar} y no se pudo ir.",
    marca_tallada: "{a.nombre} grabó la piedra y el surco siguió tibio.",
  },
  /** Ruego. */
  ruego: {
    cronica: "{a.nombre} le pidió {favor} a {dios}, y {dios} respondió.",
    primera: "Primer ruego respondido",
    primeraTexto: "Una columna de luz sobre el altar: {dios} escuchó a {a.nombre}.",
    noResponde: "{dios} no responde a {a.nombre}: {porque}",
    porqueMolesto: "está molesto.",
    porqueOfensa: "hay una ofensa sin expiar.",
    porquePoder: "no tiene poder para eso.",
    porqueEstacion: "ya dio un favor esta estación.",
  },
  /** Marcas. */
  marca: {
    proponeTitulo: "Proponen una marca",
    propone: "{a.nombre} propone una {marca} {donde}: {porque} Cuesta {cuesta}.",
    dondeFirmeza: "en la sala grande",
    dondeFrescor: "en la despensa",
    dondeGuarda: "en la boca",
    dondeCalma: "en el dormitorio",
    dondeHallazgo: "en la mina",
    porqueFirmeza: "ahí cae el techo cuando tiembla.",
    porqueFrescor: "lo crudo se echa a perder.",
    porqueGuarda: "por ahí entran las fieras.",
    porqueCalma: "ahí se duerme mal.",
    porqueHallazgo: "se cava sin saber hacia dónde.",
    si: "Grabarla",
    noAqui: "Aquí no",
    no: "Ahora no",
    falta: "No hay {cuesta} para la marca: espera.",
    grabada: "{a.nombre} grabó una {marca}.",
    cronica: "{a.nombre} grabó una {marca}.",
    primera: "La primera marca",
    primeraTexto: "El surco se enciende de un trazo: {a.nombre} grabó una {marca}.",
    repaso: "{a.nombre} repasó la {marca}.",
    gastandoTitulo: "Una marca se gasta",
    gastando: "La {marca} se está gastando y nadie sabe repasarla: se apagará en {d} días.",
    muerta: "La {marca} se apagó: queda el surco oscuro.",
    sostuvo: "La sostenía la {marca} de {a.nombre}.",
    sostuvoCronica: "No cayó el techo: lo sostenía la marca de {a.nombre}.",
    firma: "Marcada por {a.nombre}, año {anio}",
    tramo: "Tramo {n} de 4",
    tarjetaInvertida: "Late al revés: {que}",
    borrar: "🧽 Borrar la marca",
    borrada: "Se borró la marca: queda el surco.",
    hallazgo: "La marca de hallazgo muestra una veta a {d} pasos.",
  },
  /** Vigilia. */
  vigilia: {
    velo: "{a.nombre} veló en {lugar}.",
    avanza: "{a.nombre} veló en {lugar}: su indagación avanzó un día.",
    cansado: "{lugar} está cansado: rinde la mitad esta estación.",
    antes: "Antes velaban aquí.",
    hallado: "Hallado",
    escondido: "Nadie lo halló todavía",
    apagado: "Se apagó: ya no habla.",
    pedirTitulo: "Que vele {a.nombre}",
    pedir: "{a.nombre} velaría toda la noche en {lugar}. Sale con hondura {h}.",
    riesgo: " Puede quedarse en la visión dos días.",
    loca: " Puede perder la cabeza (1 de cada 4).",
    porLinea: "Por la indagación",
    porVision: "Que vea lo que hay",
    porDios: "Por {dios}",
    no: "No",
    linea: "{a.nombre} veló por «{linea}»: avanzó un tercio.",
    vision: "{a.nombre} vio en la vigilia {que}.",
    visionLugar: "dónde habla {lugar}",
    visionVeta: "una veta a {d} pasos",
    visionNada: "solo oscuridad",
    despertar: "{a.nombre} veló por {dios}: le faltan diez días menos para despertar.",
    quedo: "{a.nombre} se quedó en la visión: vuelve en dos días.",
    loco: "{a.nombre} salió de la vigilia sin saber quién era.",
    primera: "La primera visión",
    primeraTexto: "El halo crece y el lugar se enciende: {a.nombre} vio {que}.",
    nombra: "La colonia lo llama {nombre}.",
  },
  /** Desbordes: la carta y lo que pesó ("Hondura 72, mano torpe, el lugar cansado"). */
  desborde: {
    titulo: "Lo arcano se desbordó",
    senalTitulo: "Una marca late al revés",
    pesoHondura: "hondura {n}",
    manoTorpe: "mano torpe",
    manoFirme: "mano firme",
    cansado: "el lugar cansado",
    caotico: "un tiempo revuelto",
    pesaron: "Pesó: {lista}.",
    otroVoto: "lo que le debemos por responder",
    deMasExtra: "{dios} dio de más: {que}",
    mirando: "No duermen: {dios} mira",
    senalFirmeza: "La {marca} de {a.nombre} late al revés y la roca cruje: en {d} días pegará el pasillo. Se puede borrar.",
    senalFrescor: "Escarcha en la despensa: la {marca} de {a.nombre} late al revés. En {d} días helará lo guardado. Se puede borrar.",
    senalOtra: "La {marca} de {a.nombre} late al revés: en {d} días se dará vuelta. Se puede borrar.",
    pego: "La {marca} pegó la roca: se cerró una casilla del pasillo (se cava de nuevo).",
    helo: "La {marca} heló la despensa: se perdieron {n} de comida, y lo que queda dura.",
    encerro: "La {marca} encerró a los de adentro una noche.",
    nadie: "La {marca} no dejó despertar a nadie a tiempo.",
    vetaFalsa: "La {marca} mostró una veta que no existe: se cavó en vano.",
    soñaron: "Soñamos lo mismo",
    soñaronTexto: "Toda la colonia soñó lo que vio {a.nombre} en {lugar}; hoy lo cuentan en vez de trabajar.",
    torcido: "Sabe algo que nadie entiende",
    torcidoTexto: "{a.nombre} volvió de {lugar} sabiendo algo de {oficio} que nadie entiende; la primera vez le sale mal.",
    despierta: "{lugar} despertó: ahora es {nuevo}.",
    apaga: "{lugar} despertó y se apagó para siempre.",
    encerrados: "Encerrados por la marca",
    sinVeta: "Cavó en vano",
  },
  /** El ajuste "¿Cuánto usan lo arcano?" en el panel 🗿. */
  ajuste: { titulo: "¿Cuánto usan lo arcano?", lanzadores: "Quienes lo usan", marcas: "Marcas", lugares: "Lugares de poder" },
  pesa: "Le pesa lo hondo",
} as const;

/**
 * MD4 · la Mezcla y la Callada (docs/diseno.md, fichas M4 y M5 y "Ficha de vista MD4"): los textos que usan
 * `src/core/magia/mezcla.ts` y `callada.ts`. Títulos ≤ 32, textos ≤ 230, causas ≤ 120, opciones ≤ 40, crónica ≤ 100 y
 * pensamientos ≤ 40 (LIMITES).
 */
export const MAGIA_MD4 = {
  expone: {
    olla: "{a.nombre} vio {material} junto al fuego y quiso saber qué cura.",
    callada: "{dios} le habló en sueños a {a.nombre} de lo que dicen los muertos.",
  },
  mezcla: {
    grado: ["mal hecho", "común", "bueno", "fino", "de maestro"],
    unguento: "{a.nombre} coció un ungüento {grado} con {material}.",
    usado: "{a.nombre} puso el ungüento de {b.nombre} en la herida.",
    cronica: "{a.nombre} coció {brebaje} {grado} con {material}.",
    cronicaCriatura: "{a.nombre} coció {brebaje} con {material} del {especie}.",
    primera: "La primera mezcla",
    primeraTexto: "Sube un humo de color: {a.nombre} coció {brebaje}.",
    tarjeta: "{brebaje}: {n} vasijas ({lista}).",
    silba: "La olla silba: puede estallar mañana.",
    apartar: "🧯 Apartar la olla",
    apartada: "Apartaron la olla de {a.nombre}: se perdió lo que cocía.",
    pedirTitulo: "Un brebaje para {a.nombre}",
    pedir: "{b.nombre} cocería {brebaje} para {a.nombre} con {material}: {efecto} Se espera {grado} por su mano. Mal hecho, enferma un día.",
    pedirPide: " Ya tomó uno hace poco: si toma otro, lo pedirá una estación.",
    si: "Que lo tome",
    no: "No",
    tomo: "{a.nombre} tomó {brebaje} {grado}.",
    malHecho: "{brebaje} salió mal: {a.nombre} pasa el día enfermo.",
    enfermo: "Le cayó mal el brebaje",
    pide: "Pide el brebaje",
    obra: "🫙 {brebaje}: {d} días más ({grado}, lo hizo {b.nombre}).",
    pideFicha: "Pide el brebaje (hasta el día {d}).",
    avisoPide: "Si toma otro antes del día {d}, lo pedirá una estación.",
    mudado: "Ojos que no se cierran (lo mudó un brebaje).",
    darle: "🫙 Darle un brebaje",
    calienta: "Lo calienta el brebaje",
    durmio: "Durmió hondo dos noches en una",
    ve: "Ve en lo oscuro",
    causa: "Coció {brebaje} hace {d} días.",
  },
  callada: {
    tumba: "Aquí descansa {b.nombre} (murió el año {anio}).",
    sabia: "Sabía {lista}, que se perdió.",
    nada: "No sabía nada que se perdiera.",
    yaHablo: "Ya habló este año: no contesta otra vez.",
    hablar: "🕯 Hablar con {b.nombre}",
    titulo: "Hablar con {b.nombre}",
    texto: "{a.nombre} hablaría con {b.nombre} en su tumba. Hondura {antes} → {despues}; envejece dos años. {ofende} Los que lo saben se asustan.",
    ofende: "Se ofenden {lista} (−15).",
    ofendeSalvo: "Se ofenden {lista} (−15); {muerte}, no.",
    nadieOfende: "Ningún dios despierto se ofende.",
    opSaber: "Que devuelva «{saber}»",
    opDejar: "Qué quiso dejar",
    opVio: "Qué vio",
    no: "No",
    volvio: "{a.nombre} habló con {b.nombre} en su tumba: volvió «{saber}», a medias.",
    dejo: "{b.nombre} dijo que {cosa} era de {c.nombre}: se cerró el pleito.",
    vioVeta: "{b.nombre} contó de una veta a {d} pasos de su tumba.",
    vioLugar: "{b.nombre} contó dónde habla {lugar}.",
    vioNada: "{b.nombre} no vio nada que no sepamos.",
    cronica: "{a.nombre} habló con {b.nombre} en su tumba: {que}",
    primera: "La primera Callada",
    primeraTexto: "Niebla fría sobre la tumba: {a.nombre} habla con {b.nombre}.",
    miedo: "Teme a los callados",
    bando: "Ya son {n} los que temen a los callados.",
    envejecio: "Habló con los muertos: envejeció {n} años.",
    medias: "Sabe a medias: {lista} (se lo dijo un muerto): enseña a la mitad.",
    noSeVa: "Habla de noche junto a su tumba",
    deMas: "Lo que dijo el muerto",
    causa: "Habló con {b.nombre} en su tumba hace {d} días.",
  },
  desborde: {
    silbaTitulo: "La olla silba",
    silba: "La olla de {a.nombre} silba y se hincha: mañana puede estallar. Se puede apartar (se pierde lo que cuece).",
    estalla: "La olla de {a.nombre} estalló junto al fuego: se quemó las manos.",
    muda: "{brebaje} mudó a {a.nombre}: sus ojos no se cierran una estación y los demás lo miran distinto.",
    plaga: "Huele a {material}: algo lo olió y se acerca al fuego.",
    noSeVa: "{b.nombre} no se fue: se queda junto a su tumba y de noche habla. Nadie duerme bien cerca.",
    deMas: "{b.nombre} dijo de más: que {c.nombre} le debía algo a {d.nombre}. Ahora se miran mal.",
    otroMuerto: "Contestó {c.nombre}, que nadie llamó: volvió «{saber}», a medias.",
    otroNada: "Contestó {c.nombre}, que nadie llamó, y habló de cosas que nadie entiende.",
  },
} as const;

/**
 * Fase 8e, tramo C5e: la raspadura de un trofeo para un brebaje (magia/mezcla.ts con criaturas/piezas.ts). El precio se
 * dice en la carta antes de decidir; al rasparlo, la crónica (≤ 100) y lo que siente su dueño.
 */
export const MAGIA_TROFEO = {
  /** Se suma a la carta del brebaje (con el resto, ≤ 230). */
  pedir: (dueno: string) => (dueno ? ` Lo raspan: queda marcado y a ${dueno} le dolerá.` : " Lo raspan: queda marcado para siempre."),
  cronica: (quien: string, trofeo: string, brebaje: string) => `${quien} raspó ${trofeo} para ${brebaje}.`,
  duele: "Rasparon su trofeo",
};
