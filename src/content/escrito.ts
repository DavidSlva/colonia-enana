/**
 * Fase 10, tramo 10c, "La palabra que queda" (B11, B12, P1 y P2 de "Eras futuras" en docs/diseno.md): números y
 * textos del escrito. El núcleo está en src/core/escrito. Textos propios; las fichas de vista, en docs/diseno.md
 * ("Ficha de vista 10c").
 */

/** Días entre una tablilla y la siguiente (un escriba, un archivo). */
export const TABLILLA_DIAS = 2;
/** Tope de tablillas del archivo (una por saber; el resto, la cuenta del almacén, no se guarda). */
export const TABLILLAS_TOPE = 64;
/** Radio (Chebyshev, mismo nivel) donde el agua moja el archivo: una filtración o un charco que llega cerca. */
export const ARCHIVO_HUMEDO_R = 2;
/** Días mojado antes de que se borre la primera tablilla cruda (el aviso sale el primer día). */
export const HUMEDAD_DIAS = 3;
/** Piedras con runas que se tallan como mucho (las de las tumbas; la primera aparte). */
export const PIEDRAS_RUNICAS_TOPE = 24;
/** Días entre un libro y el siguiente (P2, con la imprenta). */
export const LIBRO_DIAS = 4;
/**
 * Lo que avanza por día quien lee un libro sin maestro (%): la mitad (`LIBRO_ENSENA_PCT` del contrato) de un maestro
 * común, que enseña de 12 a 50 por día y casi siempre unos 20 (`teachRate` de saber/index.ts).
 */
export const MAESTRO_COMUN = 20;

/**
 * Saberes de hoy que caben en una tablilla (los que llevan `escrito: true` también). Lo que se aprende con las manos
 * (tallar, cazar, trenzar, la mano de cada oficio) no cabe en el barro: se enseña mirando, como siempre. Lo arcano,
 * tampoco. Agregar al final.
 */
export const ESCRITO_DE_HOY: ReadonlySet<string> = new Set([
  "surco", "acequia", "ahumado", "barro", "horno", "despensa", "hierba_herida", "muescas", "rito", "consejo",
  "cuenta_lunas", "hongo_luz", "curtido", "huso", "telar", "carpinteria", "cera_sello", "hueso_derecho", "hilo_carne",
  "agua_hervida", "mirar_antes",
]);

export const ESCRITO_TXT = {
  // --- la piedra con runas (B11)
  momentoPiedra: (n: string, dice: string) => `${n} talla la primera piedra con runas: dice ${dice}`.slice(0, 60),
  piedraPrimera: (n: string, dice: string) => `${n} talló la primera piedra con runas; dice «${dice}», y desde entonces quien sabe leer la lee.`,
  piedraTumba: (n: string, muerto: string) => `${n} talló una piedra con runas para la tumba de ${muerto}.`,
  tarjetaPiedra: { titulo: "Piedra con runas" },
  tarjetaPiedraTexto: (dice: string, autor: string, leen: number) =>
    `Dice «${dice}». La talló ${autor}. ${leen > 0 ? `${leen === 1 ? "Una persona sabe" : `${leen} saben`} leerla.` : "Ya nadie sabe leerla: las marcas quedan."}`,
  // --- el archivo y las tablillas (B12)
  tarjetaArchivo: { titulo: "Archivo" },
  archivoVacio: "Estantes para tablillas de barro. Todavía no hay ninguna: espera a quien sepa escribir.",
  archivoTexto: (crudas: number, cocidas: number, libros: number) =>
    `Guarda ${crudas + cocidas === 1 ? "una tablilla" : `${crudas + cocidas} tablillas`} (${cocidas} cocidas, ${crudas} crudas)${libros ? ` y ${libros === 1 ? "un libro" : `${libros} libros`}` : ""}.`,
  archivoLista: (items: string[]) => (items.length ? ` Dicen: ${items.join("; ")}.` : ""),
  archivoHumedo: (dias: number) => ` Está húmedo: el agua llega a ${dias <= 1 ? "un paso" : `${dias} pasos`}; lo crudo se borra.`,
  archivoSinLector: " Nadie vivo sabe leer runas: lo escrito espera.",
  tablillaDe: (saber: string, autor: string, cocida: boolean) => `${saber.toLowerCase()} (${cocida ? "cocida" : "cruda"}, de ${autor})`,
  momentoTablilla: (n: string) => `${n} guarda la primera tablilla en el archivo`.slice(0, 60),
  desdeEscrito: (n: string, saber: string) => `Desde aquí, lo escrito: ${n} guardó en el archivo la primera tablilla, la de ${saber.toLowerCase()}.`,
  escribio: (n: string, saber: string) => `${n} escribió en barro ${saber.toLowerCase()}.`,
  cocida: (saber: string) => `Se coció en el horno la tablilla de ${saber.toLowerCase()}: ya no la borra el agua.`,
  // --- la humedad (aviso antes, cimiento 16)
  avisoHumedo: {
    titulo: "El archivo se moja",
    texto: (crudas: number, dias: number) =>
      `El agua llegó cerca del archivo y el barro crudo se ablanda. Si sigue así, en ${dias} días empieza a borrarse ${crudas === 1 ? "la tablilla cruda" : `una de las ${crudas} tablillas crudas`}. Cocerlas en el horno las salva; mover el archivo (🔨 Demoler sobre él) lo lleva a otro lugar.`,
    causa: "Hay agua a dos pasos o menos del archivo (una filtración, un charco o la orilla).",
  },
  borrada: {
    titulo: "Se borró una tablilla",
    texto: (saber: string, autor: string, queda: boolean) =>
      `El agua deshizo la tablilla cruda de ${saber.toLowerCase()} que había escrito ${autor}. ${queda ? "Mientras alguien lo sepa, se puede volver a escribir." : "Nadie vivo lo sabe: si se olvida, ya no duerme en el archivo."}`,
    causa: "La tablilla era de barro crudo y el archivo estuvo mojado varios días seguidos.",
  },
  // --- el saber dormido (B12, DORMIDO_RECORDAR_PCT)
  fuenteDormido: (autor: string, k: "tablilla" | "libro") => `Está escrito en ${k === "libro" ? "un libro" : "la tablilla"} de ${autor}, en el archivo.`,
  dormido: {
    titulo: (saber: string) => `Duerme en el archivo: ${saber}`,
    texto: (saber: string, autor: string, lector: string) =>
      `Murió el último que sabía ${saber.toLowerCase()}, pero está escrito en el archivo, en la tablilla de ${autor}. ${lector} sabe leer runas: recordarlo cuesta la cuarta parte del esfuerzo (sin lo escrito, la mitad).`,
    causa: "Quedó sin portadores vivos, y su tablilla sigue en el archivo.",
  },
  dormidoSinLector: {
    titulo: (saber: string) => `Duerme sin quien lo lea: ${saber}`,
    texto: (saber: string) =>
      `${saber} quedó escrito en el archivo, pero nadie vivo sabe leer runas. En cuanto alguien vuelva a leer, se recuerda a la cuarta parte del esfuerzo.`,
    causa: "Sin portadores vivos y sin nadie que lea las runas.",
  },
  cronicaDormido: (saber: string, autor: string) => `Murió el último que sabía ${saber.toLowerCase()}, pero quedó escrito: la tablilla de ${autor} lo guardaba.`,
  // --- el libro (P2, LIBRO_ENSENA_PCT)
  momentoLibro: (n: string) => `${n} saca el primer libro de la prensa`.slice(0, 60),
  primerLibro: (n: string, saber: string) => `${n} imprimió el primer libro, el de ${saber.toLowerCase()}: desde aquí el saber se aprende sin maestro.`,
  aprendioLibro: (n: string, saber: string) => `${n} aprendió ${saber.toLowerCase()} de un libro, sin maestro.`,
  // --- la prueba "escrito" del paso al Bronce (PASO_BRONCE de content/eras.ts: "Una tablilla o veinte muescas")
  prueba: {
    tablillas: (n: number) => `${n === 1 ? "Una tablilla guardada" : `${n} tablillas guardadas`} en el archivo.`,
    muescas: (n: number, lee: string) => `${n} muescas en la tabla, y ${lee} las sabe leer.`,
    falta: (partes: string[]) => `Falta ${partes.join(", o ")}.`,
    sinTablilla: (sabe: boolean, archivo: boolean) =>
      sabe ? (archivo ? "que el escriba termine la primera tablilla" : "que alguien abra el archivo junto al fuego") : "una tablilla (nadie sabe «Barro que recuerda»: pide «Muesca que habla» y el barro)",
    sinMuescas: (n: number, lee: boolean, faltaGente: number) =>
      `veinte muescas que alguien lea (hoy ${n} en la tabla${lee ? "" : `; nadie sabe «Muesca que habla»${faltaGente > 0 ? `, que pide ${faltaGente} almas más` : ""}`})`,
  },
} as const;

/** Muescas de la tabla que valen como "lo escrito" si alguien sabe leer runas (prueba del paso al Bronce). */
export const PRUEBA_MUESCAS = 20;

/**
 * La voz de la crónica después de lo escrito (B11: "antes, relatos que se deforman; después, registro con fechas").
 * Reemplaza las aperturas del año desde el año de la primera tablilla (src/core/cronica/texto.ts). Sin "Al año" ni
 * "Pasó el invierno": cada año lo escrito nombra su número.
 */
export const ANIO_ESCRITO = [
  "Lo escrito del año {anio}: ",
  "En las tablillas del año {anio}: ",
  "Año {anio}, según el archivo: ",
  "Dice el barro del año {anio}: ",
] as const;
