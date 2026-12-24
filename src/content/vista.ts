/**
 * Fase 6e, "Lo que se sabe se ve" (cimiento 19; "Descubrimientos que se ven" en docs/diseno.md): los textos de la
 * primera vez que se usa un saber, de la brasa dormida y de la tabla de muescas. Texto propio. Cada frase dice solo
 * lo que la simulación hizo de verdad (src/core/systems/vista.ts y stoneage.ts).
 *
 * Límites (los de las cartas): la tira, una línea de 60 letras como mucho con el nombre de pila; la crónica, 100 con el
 * nombre completo (la crónica lo vuelve tocable).
 */

/** La primera vez que se usa un descubrimiento: la tira de abajo y la línea de la crónica. Clave = id del saber. */
export const PRIMERA_VEZ: Readonly<Record<string, { tira: (a: string) => string; cronica: (a: string) => string }>> = {
  brasa_dormida: {
    tira: (a) => `${a} tapa la brasa: alumbra menos y las fieras se acercan`,
    cronica: (a) => `Esa noche ${a} tapó la brasa con ceniza y por primera vez una hoguera durmió hasta el alba.`,
  },
  muescas: {
    tira: (a) => `${a} marca la primera muesca de la cuenta`,
    cronica: (a) => `${a} clavó la tabla de muescas junto al fuego y marcó la primera: desde ese día se cuenta.`,
  },
  punta_endurecida: {
    tira: (a) => `${a} sale a cazar con la primera punta negra`,
    cronica: (a) => `${a} cazó por primera vez con una lanza de punta endurecida al fuego.`,
  },
  piedra_pulida: {
    tira: (a) => `${a} cava con el primer pico pulido`,
    cronica: (a) => `${a} cavó por primera vez con un pico de piedra pulida, que brilla y no se mella.`,
  },
  // Tajada 3: los objetos del saber (systems/vista.ts) y lo que se ve en el herido.
  ahumado: {
    tira: (a) => `${a} cuelga las primeras tiras sobre el humo`,
    cronica: (a) => `${a} armó la rejilla del ahumadero junto al fuego y colgó las primeras tiras al humo.`,
  },
  barro: {
    tira: (a) => `${a} saca del fuego la primera vasija cocida`,
    cronica: (a) => `${a} coció la primera vasija de barro en la brasa y guardó en ella lo crudo.`,
  },
  horno: {
    tira: (a) => `${a} cocina la primera tanda en el horno`,
    cronica: (a) => `${a} cocinó la primera tanda en el horno de barro: salió una ración más que en la brasa.`,
  },
  despensa: {
    tira: (a) => `${a} arma los estantes de la despensa`,
    cronica: (a) => `${a} armó estantes de piedra contra la roca fresca: la comida tiene su lugar.`,
  },
  consejo: {
    tira: (a) => `${a} zanja la primera pelea en el círculo`,
    cronica: (a) => `${a} juntó a los mayores en el círculo de piedras y la pelea se zanjó sin rencor.`,
  },
  rito: {
    tira: (a) => `${a} pone la primera piedra de rito sobre una tumba`,
    cronica: (a) => `${a} dejó sobre una tumba una piedra con el oficio del muerto: así se despide desde entonces.`,
  },
  hierba_herida: {
    tira: (a) => `${a} venda con musgo la primera herida`,
    cronica: (a) => `${a} vendó una herida grave con el musgo que limpia: la primera venda de la colonia.`,
  },
  // Fase 6b, agua viva (systems/agua.ts y agua-obras.ts).
  arpon: {
    tira: (a) => `${a} saca el primer pez con arpón de hueso`,
    cronica: (a) => `${a} pescó por primera vez con un arpón de hueso: la púa no dejó escapar al pez.`,
  },
  trenzado: {
    tira: (a) => `${a} tiende la primera nasa: pesca sola`,
    cronica: (a) => `${a} trenzó la primera nasa y la tendió en el agua: desde entonces hay peces sin nadie en la orilla.`,
  },
  galeria: {
    tira: (a) => `${a} saca el primer balde del pozo`,
    cronica: (a) => `${a} apuntaló el primer pozo hasta el agua de abajo y sacó el primer balde.`,
  },
  acequia: {
    tira: (a) => `El agua corre por la acequia de ${a}`,
    cronica: (a) => `${a} abrió la última piedra y el agua corrió por la primera acequia hasta los huertos.`,
  },
  // Fase 8e, tramo C5 (criaturas/oficios.ts).
  rastreo: {
    tira: (a) => `${a} lee un rastro: sabe de quién es`,
    cronica: (a) => `${a} leyó por primera vez un rastro hasta su dueño: desde entonces las fieras se ven venir.`,
  },
  trampa_foso: {
    tira: (a) => `${a} tapa el primer foso con ramas`,
    cronica: (a) => `${a} cavó el primer foso junto a la boca y lo tapó con ramas y estacas.`,
  },
  cera_sello: {
    tira: (a) => `${a} sella una vasija con cera`,
    cronica: (a) => `${a} selló por primera vez una vasija con cera de tambor: lo de adentro no se echa a perder.`,
  },
  // "Enfermería y zonas", tramo E2: los saberes de curar (fichas E-V3 y E-V4).
  hueso_derecho: {
    tira: (a) => `${a} pone su primera tablilla`,
    cronica: (a) => `${a} tiró del hueso roto hasta dejarlo derecho y lo ató entre dos varas: la primera tablilla de la colonia.`,
  },
  hilo_carne: {
    tira: (a) => `${a} cose su primera herida`,
    cronica: (a) => `${a} cerró un corte con la aguja de hueso y un tendón: la primera herida cosida de la colonia.`,
  },
  agua_hervida: {
    tira: (a) => `${a} lava una herida con agua hervida`,
    cronica: (a) => `${a} hirvió agua en la vasija, la dejó enfriar y lavó con ella una herida: no se pudrió.`,
  },
  mirar_antes: {
    tira: (a) => `${a} mira la herida antes de tocarla`,
    cronica: (a) => `${a} se sentó junto a un herido y, sin tocarlo, dijo qué pedía la herida y cuánto riesgo había.`,
  },
};

/** Los objetos del saber (systems/vista.ts) en su tarjeta de casilla y sus avisos. */
export const OBJETO = {
  ahumadero: {
    titulo: "🥓 Ahumadero",
    texto: (humea: boolean) =>
      humea
        ? "Rejilla con tiras colgadas sobre el humo de la hoguera: mientras humea, lo crudo guardado se pudre un cuarto menos."
        : "Sin una hoguera encendida cerca (o sin nadie que sepa ahumar) no humea: lo crudo se pudre como siempre.",
  },
  vasijas: {
    titulo: "🏺 Vasijas",
    texto: (n: number, cap: number, cubre: number) =>
      `${n} ${n === 1 ? "vasija tapada guarda" : "vasijas tapadas guardan"} hasta ${n * cap} de comida cruda (hoy cubren el ${cubre} %): lo que está adentro se pudre casi la mitad menos. Se rompen de a una.`,
    olvidado: "Nadie sabe ya cocer barro: las que quedan sirven hasta romperse.",
    rota: (quedan: number, sabe: boolean) =>
      `Se rompió una vasija de la despensa (quedan ${quedan})${sabe ? "; el alfarero cocerá otra." : "; nadie sabe hacer otra."}`,
    rotasTodas: (n: number) => `La roca cayó sobre las vasijas: se rompieron ${n}.`,
  },
  horno: {
    titulo: "🛖 Horno de barro",
    texto: (fuego: boolean) =>
      fuego
        ? "Cúpula de barro junto a la hoguera: la tanda que se cocina a su lado da una ración más."
        : "Frío: sin hoguera encendida cerca, la tanda sale como en la brasa.",
    // VIS6-02: el horno queda, pero sin el saber nadie recuerda usarlo (la ración de más pide "horno": stoneage.ts).
    olvidado: "Cúpula de barro junto a la hoguera, pero nadie recuerda usarla: la tanda sale como en la brasa.",
  },
  estantes: {
    titulo: "🗄 Despensa de roca",
    texto: "Estantes de piedra contra la roca, lejos del calor: mientras estén, lo crudo guardado se pudre un quinto menos.",
    // VIS6-02: sin el saber nadie ordena la despensa (systems/vista.ts `conserva`).
    olvidado: "Estantes de piedra contra la roca, pero nadie recuerda ordenar la despensa: lo crudo se pudre como antes.",
  },
  circulo: {
    titulo: "⭕ Círculo de los mayores",
    texto: "Aquí se sientan los mayores a zanjar las peleas: con el círculo, una discusión deja la mitad de rencor.",
    // VIS6-02: el rencor a la mitad pide el saber "consejo" (people.ts).
    olvidado: "Piedras en rueda donde se sentaban los mayores, pero nadie recuerda la ronda: una discusión deja todo su rencor.",
  },
  piedra: {
    titulo: "🪦 Piedra de rito",
    texto: (quien: string, oficio: string) => `Aquí descansa ${quien}. La piedra lleva la marca de su oficio: ${oficio}.`,
  },
  // Cabos de la fase 8 (sitio.ts, 2026-12-23): el montón de leña y la tumba sin piedra.
  lena: {
    titulo: "🪵 Montón de leña",
    texto: (n: number) => (n > 0 ? `Lo que arde, apilado junto al fuego: ${n} de combustible guardado.` : "El lugar de la leña, vacío: no queda combustible guardado."),
  },
  tumba: {
    titulo: "⚱ Tumba",
    texto: (quien: string) => `Aquí descansa ${quien}, bajo un montículo de tierra. Sin el rito no lleva piedra.`,
  },
  /** CAVA-03 (ficha 16b): la tumba del cementerio cavado (OBJ_TUMBA con n = 1). */
  tumbaCavada: {
    titulo: "⚱ Tumba cavada",
    texto: (quien: string) => `Aquí descansa ${quien}, en la roca del cementerio, bajo una losa con su piedrita.`,
  },
} as const;

/** El cazador que trae la presa (stoneage.ts). */
export const PRESA = {
  trae: (quien: string, art: string, animal: string, carne: number, extra: string) =>
    `${quien} cazó ${art} ${animal} y lo trae al fuego (+${carne} de comida${extra ? `, ${extra}` : ""}).`,
  perdida: (quien: string, animal: string) => `${quien} murió con la presa a cuestas: la carne del ${animal} se perdió.`,
} as const;

/** El arpón sin cuerda que se lleva un pez grande (agua.ts). */
export const ARPON_PERDIDO = (quien: string) =>
  `Un pez grande se llevó el arpón de ${quien}: sin cuerda no hubo cómo sujetarlo. Hará falta tallar otra punta.`;
/** VIS6-11: la pesca más grande que se recuerda (hecho de la crónica, como mucho uno por año). */
export const PEZ_GRANDE = (nombre: string, peces: number): string => `${nombre} sacó la pesca más grande que se recuerda: ${peces} peces de una vez.`;

/**
 * REV6C-03: un saber sabido cuyo objeto todavía no está en el mapa dice qué le falta (Libro y panel Saber). Hoy la
 * única condición es el fuego: la tabla, las vasijas, el ahumadero, el horno, los estantes y el círculo nacen junto a
 * la hoguera encendida más vieja (systems/vista.ts).
 */
export const FALTA_VERSE = {
  hoguera: "Todavía no se ve: falta una hoguera encendida.",
} as const;

/** Novedades del panel Saber. */
export const NOVEDADES = {
  titulo: "✦ Novedades",
  espera: "llega pronto",
} as const;

/** Cuando nadie en particular lo hizo (o ya no está): el sujeto de la frase. */
export const ALGUIEN = "Alguien";

/** Tarjeta de la hoguera: la brasa dormida (luz o leña). */
export const BRASA = {
  titulo: "De noche",
  duerme:
    "Duerme de noche: la brasa tapada con ceniza gasta la mitad, da calor y se asa en ella, pero alumbra solo 2 casillas y al corro que duerme alrededor: las fieras se acercan al resto.",
  vela:
    "Alumbra entera toda la noche: las fieras no entran a 5 casillas, pero gasta el doble que dormida.",
  ahora: "Ahora duerme: brasa roja bajo la ceniza.",
  noSabe: "Nadie sabe tapar la brasa: de noche arde entera y gasta lo mismo que de día.",
  dormir: "🌙 Que duerma",
  velar: "🔥 Luz toda la noche",
  todasDormir: "Todas duermen",
  todasVelar: "Todas con luz",
} as const;

/** Tarjeta de la tabla de muescas. */
export const TABLA = {
  titulo: "🪵 Tabla de muescas",
  texto: (dias: number) =>
    `Una muesca por cada día desde que se cuenta (${dias}). Con ella el almacén dice números exactos y para cuántos días alcanza la comida.`,
  olvidada: "Nadie sabe ya leer las muescas: la tabla sigue ahí, pero el almacén volvió a las palabras.",
} as const;

/**
 * Para cuántos días alcanza algo, en palabras (sin "Muescas de cuenta" la colonia no cuenta los días). Los avisos
 * siguen saliendo igual (cimiento 16): lo que se pierde es la precisión.
 */
export function diasEnPalabras(dias: number): string {
  if (!Number.isFinite(dias)) return "para mucho tiempo";
  if (dias < 1) return "ni para hoy";
  if (dias < 3) return "para un par de días";
  if (dias < 8) return "para unos días";
  if (dias < 15) return "para menos de una estación";
  if (dias < 30) return "para una estación o algo más";
  return "para mucho tiempo";
}

/** Cuánto del invierno cubre la comida, en palabras. */
export function inviernoEnPalabras(cubre: number, dias: number): string {
  const f = dias > 0 ? cubre / dias : 1;
  if (f >= 1) return "todo el invierno";
  if (f >= 0.75) return "casi todo el invierno";
  if (f >= 0.45) return "la mitad del invierno, más o menos";
  if (f >= 0.2) return "un pedazo del invierno";
  return "muy poco del invierno";
}

/**
 * Cuenta de las lunas (clave calendario): días hasta la primera helada, la del comienzo de la próxima estación que hiela
 * en este lugar (`cold` por estación, de clima.ts). 0 si ya hiela hoy; null si en este lugar no hiela nunca.
 */
export function heladaEnDias(tick: number, cold: readonly boolean[], ticksPerDay: number, daysPerSeason: number): number | null {
  const season = Math.floor(tick / (ticksPerDay * daysPerSeason)) % 4;
  if (cold[season]) return 0;
  const dayInSeason = Math.floor((tick % (ticksPerDay * daysPerSeason)) / ticksPerDay);
  for (let k = 1; k <= 4; k++) if (cold[(season + k) % 4]) return (k - 1) * daysPerSeason + (daysPerSeason - dayInSeason);
  return null;
}

/** Línea de la helada para el almacén (con la Cuenta de las lunas). */
export function heladaTexto(dias: number | null): string {
  if (dias === null) return "🌙 Por las lunas: en este lugar no hiela.";
  if (dias === 0) return "🌙 Por las lunas: ya es tiempo de helada.";
  return `🌙 Por las lunas: la primera helada llega en ${dias} ${dias === 1 ? "día" : "días"}.`;
}

/** Menú 🔨, Demoler sobre un objeto del saber: por qué no se puede llevar a otro lado. */
export const MUDAR_NO = {
  nada: "Aquí no hay nada que llevar.",
  piedra: "Es la piedra de una tumba: no se toca.",
  sinLugar: "No hay otro lugar libre junto al fuego para llevarlo.",
} as const;

/**
 * Fase 10, tramo 10a: el campo `primeraVez` de los saberes de las eras 3 a 6 ("{n}" = quien lo usa) llena su tira de
 * primera vez sin escribirla aquí; la crónica es la misma frase con el nombre completo.
 */
import { DESCUBRIMIENTOS } from "./saber";
for (const d of DESCUBRIMIENTOS) {
  const t = d.primeraVez;
  if (!t || PRIMERA_VEZ[d.id]) continue;
  (PRIMERA_VEZ as Record<string, { tira: (a: string) => string; cronica: (a: string) => string }>)[d.id] = {
    tira: (a) => t.replace("{n}", a),
    cronica: (a) => `${t.replace("{n}", a)}.`,
  };
}
