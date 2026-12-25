/**
 * Textos de los hilos del Relato y de la caída (mejoras 1 y 3 de "pulir la historia", aprobadas por David el
 * 2026-12-25; src/core/cronica/hilos.ts). Voz de alguien viejo junto al fuego: en pasado, sin números de sistema y sin
 * felicitar ni retar a nadie. Marcas como las de src/content/cronica.ts ({a}, {b}, {lista}, {n}…) más:
 *   {quien}   el nombre del hilo (la bestia, el clan, la persona);  {veces} "una vez", "siete veces";  {cuando} "el verano del año 11"
 * Cada lista tiene varias formas: el armador elige sin repetir la última.
 */

// ------------------------------------------------------------------ lo de antes del capítulo

/** La bestia (o fiera con nombre) ya había venido antes de este capítulo. */
export const H_BESTIA_ANTES = [
  "{Quien} ya había entrado {veces} en la colonia.",
  "Para entonces, {quien} ya conocía el camino: había venido {veces}.",
  "No era la primera vez que {quien} bajaba a la colonia: llevaba {veces}.",
] as const;
/** Con un clan había historia de antes. */
export const H_CLAN_ANTES = [
  "Con los {quien} ya había historia.",
  "Los {quien} no eran desconocidos: ya se los había visto antes.",
] as const;
/** Una misma desgracia que ya había pasado. */
export const H_DESGRACIA_ANTES = ["No era la primera vez: ya había pasado {veces}.", "Ya había pasado antes, {veces}."] as const;

// ------------------------------------------------------------------ lo que se repite dentro del hilo

/** La bestia volvió sin que pasara nada que contar. */
export const H_BESTIA_VUELVE = [
  "{Quien} volvió a entrar {veces} más.",
  "Entró {veces} más.",
  "Después volvió {veces}.",
] as const;
/** Lo mismo otra vez dentro de un hilo. */
export const H_OTRA_VEZ = ["Volvió a pasar {veces} más.", "Pasó {veces} más.", "Y se repitió {veces} más."] as const;

// ------------------------------------------------------------------ cómo termina un hilo

export const H_BESTIA_VOLVERIA = ["{Quien} volvería.", "Pero {quien} iba a volver.", "No fue la última vez que se vio a {quien}."] as const;
export const H_BESTIA_SIGUE = ["{Quien} seguía rondando la montaña.", "Nadie sabía cuándo volvería {quien}.", "{Quien} todavía andaba cerca."] as const;
export const H_BESTIA_FIN = ["Después de eso, {quien} no volvió.", "No se la volvió a ver cerca de la colonia.", "Y {quien} no bajó más."] as const;

export const H_HAMBRE_SIGUE = ["El hambre todavía no terminaba.", "La despensa seguía vacía."] as const;

export const H_CLAN_SIGUE = ["Con los {quien}, la cuenta quedó abierta.", "Lo de los {quien} no terminó ahí.", "Los {quien} volverían a aparecer."] as const;
export const H_CLAN_FIN = ["Con los {quien} no hubo más que contar.", "Después, de los {quien} no se supo más."] as const;

export const H_DESGRACIA_SIGUE = ["Y volvería a pasar.", "No sería la última vez.", "Eso todavía no había terminado."] as const;
export const H_DESGRACIA_FIN = ["Después de eso, no volvió a pasar.", "Fue la última vez."] as const;

export const H_PERSONA_SIGUE = ["La historia de {quien} seguía.", "De {quien} todavía se iba a hablar.", "Lo de {quien} no terminó ahí."] as const;
export const H_PERSONA_FIN = ["De eso no se habló más.", "Y ahí quedó la cosa."] as const;

export const H_SOCIEDAD_SIGUE = ["Lo que se discutía entonces seguía sin cerrarse.", "Esa discusión iba a seguir."] as const;
export const H_SOCIEDAD_FIN = ["Después de eso, nadie volvió a discutirlo.", "Y así quedó."] as const;

/** Conector delante de la causa guardada con el hecho (vacío: la causa va como frase propia). */
export const H_CAUSA = ["", "", "Se supo por qué: ", "La causa: "] as const;

/** Delante de lo que pasó en los días siguientes a una muerte del hilo (la herencia, el rito, el saber perdido). */
export const H_DESPUES = ["{Dias} después, ", "A los {dias}, ", "Pasados {dias}, "] as const;

// ------------------------------------------------------------------ la línea del final del capítulo

/** Lo que salió del Relato (nacimientos, saberes, obras comunes), en una línea. {partes} ya unidas. */
export const H_LINEA_FINAL = ["En esos años también {partes}.", "Además, {partes}.", "Y en esos años {partes}."] as const;
/** Mientras tanto: antes de lo demás de cada año, después de los hilos. */
export const H_MIENTRAS = ["Mientras tanto, ", "Aparte de eso, ", "Lo demás de esos años: "] as const;

// ------------------------------------------------------------------ la caída (mejora 3)

/** De dónde venían: {pueblo} y {causa} ("el hambre"). */
export const H_ORIGEN = ["Venían de los {pueblo}, un pueblo que se acabó por {causa}.", "Eran lo que quedó de los {pueblo}, que se acabaron por {causa}."] as const;
/** Con la misma causa que se llevó a los antepasados. */
export const H_ORIGEN_OTRA_VEZ = ["{Cuando} volvió a pasar.", "{Cuando}, les pasó lo mismo."] as const;
/** Lo que se decidió en el último año. {x} es la decisión, ya escrita. */
export const H_DECIDIO = ["", "Se decidió así: ", "Lo que se eligió entonces: "] as const;
/** Quién cayó primero: uno solo o varios el mismo día. */
export const H_PRIMERO = ["{A} fue {el_primero} en caer, {cuando}.", "{Cuando}, cayó {a}, {el_primero} de todos."] as const;
export const H_PRIMEROS = ["{Lista} cayeron el mismo día, {cuando}.", "{Cuando}, cayeron {lista}, todos el mismo día."] as const;
/** Los que siguieron: {lista} y cuántos. */
export const H_SIGUIERON = ["Después cayeron {lista}.", "Detrás fueron {lista}.", "Siguieron {lista}."] as const;
export const H_QUEDABAN = ["Al final quedaban {n}.", "Quedaron {n}, y después ni eso."] as const;
/** El último o la última. */
export const H_ULTIMO = ["{A} fue {el_ultimo}.", "{El_ultimo_may} fue {a}.", "{A} fue {el_ultimo} en apagarse."] as const;
/** Qué queda en pie: {tumbas} y, si hay, {obras}. */
export const H_QUEDA = ["En la montaña quedaron {tumbas}.", "Lo que quedó en pie: {tumbas}."] as const;
export const H_QUEDA_OBRAS = ["En la montaña quedaron {tumbas} y {obras}.", "Lo que quedó en pie: {tumbas} y {obras}."] as const;
/** Cierre de todo. */
export const H_FIN = ["Con {el_ultimo} se apagó el fuego. La montaña guarda sus nombres.", "No quedó nadie. Solo la piedra recuerda."] as const;
/** Qué pasó en el último año, por lo que más pesó (las claves son las de las causas de muerte). */
export const H_CAIDA_CAUSA: Readonly<Record<string, readonly string[]>> = {
  hambre: ["Se terminó la comida.", "La despensa se vació y no volvió a llenarse."],
  sed: ["Se acabó el agua.", "El agua dejó de alcanzar."],
  frío: ["El frío entró en la roca y no salió."],
  enfermedad: ["Una enfermedad pasó de uno a otro."],
  "sus heridas": ["Las heridas fueron más que los que podían curarlas."],
  otra: ["Se fueron apagando, uno tras otro."],
};

/** Los muertos de una hambruna, juntos en una frase ({lista}: nombres y "N más"). */
export const H_HAMBRE_MUERTOS = ["El hambre se llevó a {lista}.", "Murieron de hambre {lista}.", "Uno tras otro, el hambre se llevó a {lista}."] as const;
/** Los saberes que se fueron con un muerto, juntos ({a}: el muerto; {saberes}: la lista). */
export const H_SABERES_IDOS = ["Con {a} se fueron {saberes}.", "Con {a} bajo tierra, el clan olvidó {saberes}.", "Nadie supo ya lo que {a} sabía: {saberes}."] as const;
/** Las llegadas de un clan que no se cuentan una por una ({n}: cuántas más). */
export const H_CLAN_LLEGAN = ["Después llegaron {n} más de los {quien}.", "De los {quien} vinieron {n} más.", "Siguieron llegando: {n} más de los {quien}."] as const;
