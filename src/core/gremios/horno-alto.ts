/**
 * Fase 10, tramo 10g: el hierro (fichas H1 "Esponja de hierro", H2 "Herrería que limpia", H3 "Agua que endurece" y G3
 * "El horno que no duerme" de docs/diseno.md).
 *
 *  - HORNO BAJO (H1, `OBJ_EDADES.hornoBajo`, ensena taller): junto a la hoguera más vieja; una tanda (`JOB_HORNO_BAJO`)
 *    toma mena de hierro (lo picado de `Mat.Hierro`) y leña (la que sobra de la hoguera) y da una esponja. Quien carga
 *    sin saber ayuda a quien sabe y aprende a las `TALLER_VECES` tandas. La esponja sin herrería "no sirve todavía".
 *  - YUNQUE (H2 y H3, `OBJ_EDADES.yunque`, `JOB_FORJA`): martilla una esponja en un lingote de hierro, refina dos de hierro
 *    colado en uno y, con el secreto del temple, dos de hierro en uno de acero. Las herramientas de hierro y acero las
 *    toma la elaboración por `encadenarMetal` (antes que el bronce).
 *  - HORNO ALTO (G3, `OBJ_EDADES.hornoAlto`, ensena secreto): la torre la levanta una orden; ENCENDERLO es decisión del
 *    jugador y APAGARLO también (carta "¿Apagar el horno?" con "Dejarlo arder" por defecto: apagarlo lo arruina, decisión
 *    de David). Encendido, come leña cada pocas horas y da hierro colado con mena; si no hay leña sigue encendido, avisa y
 *    se marcan árboles: del monte de turnos si lo hay (monte.ts), si no los más cercanos, y el bosque se ralea
 *    (`bosque:raleado` al RALEADO_PCT). Sin fuelle de rueda (una red de 10d) va a la mitad.
 *
 * Nada al azar. Costo: una pasada por hora de unas pocas cuentas; la tala libre recorre un cuadrado de TALA_R una vez
 * por día y solo con hambre; contar el bosque, una vez por día con el horno encendido.
 */
import type { Gremios } from "./index";
import { Mark, TILE_INFO } from "../map";
import { Mat } from "../materials";
import { TICKS_PER_DAY } from "../calendar";
import { vistaOf, OBJ_YUNQUE, OBJ_HORNO_BAJO, OBJ_HORNO_ALTO, type Objeto } from "../systems/vista";
import { JOB_HORNO_BAJO, JOB_FORJA, JOB_OBRA_GREMIO } from "../systems/worktypes";
import { TALLER_VECES, ganchosEdades } from "../edades/api";
import { MAT_HIERRO, MAT_ACERO, MAT_HIERRO_COLADO, MATERIALES, Forma } from "../../content/formas";
import {
  BAJO_MENA, BAJO_LENA, BAJO_PIEDRA, FORJA_TICKS, TEMPLE_TICKS, TEMPLE_DESDE, HIERRO_CADA, HIERRO_MAX, LENA_RESERVA,
  ALTO_LENA_CADA_H, ALTO_COLADA_H, ALTO_SIN_FUELLE_X, ALTO_PIEDRA, TALA_DIA, RALEADO_PCT, TALA_R, GREMIOS_TXT as T,
} from "../../content/gremios";
import { talarMonte, esArbol, enMonte } from "./monte";

/** Estados de la torre del horno alto (el número del objeto en la vista). */
export const enum Alto {
  Nada = -1,
  Obra = 0,
  Fria = 1,
  Encendido = 2,
  Arruinado = 3,
}

/** Formas que pueden ser de hierro o acero (las mismas que el bronce de 10a). */
const DE_HIERRO = new Set<number>([Forma.Pico, Forma.Azada, Forma.Hoz, Forma.Lanza]);
const MAT_10G = new Set<number>([MAT_HIERRO, MAT_ACERO, MAT_HIERRO_COLADO]);

// ---------------------------------------------------------------- horno bajo y yunque

/** Lo que la colonia quiere tener de hierro (esponjas más lingotes). */
export function reservaHierro(g: Gremios): number {
  return Math.min(HIERRO_MAX, Math.max(2, Math.ceil(g.adultos().length / HIERRO_CADA)));
}

/** Pone el horno bajo (y el yunque con la forja). Una vez por día. */
export function hierroDia(g: Gremios): void {
  const vi = vistaOf(g.sim);
  if (!vi) return;
  if (g.sabe("hierro") && !vi.objeto(OBJ_HORNO_BAJO)) vi.ponerCerca(OBJ_HORNO_BAJO, 3, 7, true);
  if (g.sabe("forja") && !vi.objeto(OBJ_YUNQUE)) {
    const hb = vi.objeto(OBJ_HORNO_BAJO);
    vi.ponerCerca(OBJ_YUNQUE, 1, 3, false, hb?.pos);
  }
}

/** Una vez por hora: pide la tanda del horno bajo y el trabajo del yunque si hay con qué. */
export function hierroHora(g: Gremios): void {
  const vi = vistaOf(g.sim);
  if (!vi) return;
  const jobs = g.st.jobs;
  const hb = vi.objeto(OBJ_HORNO_BAJO);
  if (hb && jobs.jobAt[hb.pos] < 0 && g.portadores("hierro") > 0) {
    const quiere = g.esponjas + g.hierro < reservaHierro(g);
    if (quiere && g.mena() >= BAJO_MENA && g.lena() >= LENA_RESERVA + BAJO_LENA) jobs.create(hb.pos, JOB_HORNO_BAJO);
    else if (quiere && g.mena() < BAJO_MENA && g.unaVez("bajo_sin_mena")) g.sim.say(T.bajo.sinMena);
  }
  const yu = vi.objeto(OBJ_YUNQUE);
  if (yu && jobs.jobAt[yu.pos] < 0 && g.sabe("forja") && queForja(g) !== null) jobs.create(yu.pos, JOB_FORJA);
}

/** Lo que haría hoy el yunque: martillar, refinar, templar o nada. */
export function queForja(g: Gremios): "martillo" | "refina" | "temple" | null {
  if (g.esponjas > 0) return "martillo";
  if (g.colado >= 2) return "refina";
  if (g.sabe("agua_que_endurece") && g.hierro >= TEMPLE_DESDE + 2) return "temple";
  return null;
}

export function forjaTicks(g: Gremios): number {
  return queForja(g) === "temple" ? TEMPLE_TICKS : FORJA_TICKS;
}

/** Termina una tanda del horno bajo (la cargó el colono `a`). */
export function bajoTerminar(g: Gremios, t: number, a: number): void {
  const sim = g.sim;
  const p = sim.agents.nameId[a];
  const vi = vistaOf(sim);
  const o = vi?.objeto(OBJ_HORNO_BAJO);
  if (!o || o.pos !== t) return;
  if (g.portadores("hierro") === 0) {
    if (g.unaVez("bajo_nadie")) sim.say(T.bajo.texto(g.esponjas, g.mena(), true));
    return;
  }
  if (g.mena() < BAJO_MENA || !g.gastarLena(BAJO_LENA)) return;
  g.menaUsada += BAJO_MENA;
  if (sim.stock.stone >= BAJO_PIEDRA) sim.stock.stone -= BAJO_PIEDRA;
  g.esponjas++;
  g.hechas++;
  vi!.ponerN(o, 2);
  // Taller: quien cargó sin saber ayudó a quien sabe; a las TALLER_VECES tandas lo sabe.
  if (p >= 0 && !g.esPortador("hierro", p)) {
    const n = (g.ayudas.get(p) ?? 0) + 1;
    g.ayudas.set(p, n);
    if (n >= TALLER_VECES) {
      g.ayudas.delete(p);
      g.aprender("hierro", p, -1);
    }
  }
  if (g.unaVez("bajo_primera")) {
    sim.say(T.bajo.tanda(g.nombre(p)));
    g.cronica("hierro", T.bajo.cronica(g.nombreCompleto(p)), p, 2);
  }
  g.primeraVez("hierro", p, t);
  g.sellar(0);
  g.version++;
}

/** Termina el trabajo del yunque (lo hizo el colono `a`). */
export function forjaTerminar(g: Gremios, t: number, a: number): void {
  const sim = g.sim;
  const p = sim.agents.nameId[a];
  const o = vistaOf(sim)?.objeto(OBJ_YUNQUE);
  if (!o || o.pos !== t || g.portadores("forja") === 0) return;
  const que = queForja(g);
  if (que === "martillo") {
    g.esponjas--;
    g.hierro++;
    if (g.unaVez("forja_primera")) sim.say(T.forja.martillo(g.nombre(p)));
    g.primeraVez("forja", p, t);
  } else if (que === "refina") {
    g.colado -= 2;
    g.hierro++;
    if (g.unaVez("forja_refina")) sim.say(T.forja.refina(g.nombre(p)));
  } else if (que === "temple") {
    g.hierro -= 2;
    g.acero++;
    if (g.unaVez("forja_temple")) sim.say(T.forja.temple(g.nombre(p)));
    g.primeraVez("agua_que_endurece", p, t);
  }
  if (que) g.sellar(0);
  g.version++;
}

/** Las herramientas de hierro y acero para la elaboración (encadenadas delante del bronce de 10a). */
export function metalPropio(g: Gremios) {
  return {
    tomar: (f: number): number => {
      if (!DE_HIERRO.has(f)) return -1;
      if (g.acero > 0) {
        g.acero--;
        g.version++;
        return MAT_ACERO;
      }
      // Se guardan dos de hierro para el temple cuando se sabe (lo común primero, pero el acero también hace falta).
      if (g.hierro > (g.sabe("agua_que_endurece") ? TEMPLE_DESDE : 0)) {
        g.hierro--;
        g.version++;
        return MAT_HIERRO;
      }
      return -1;
    },
    refundir: (mat: number): void => {
      // La rota vuelve a la herrería: media de lingote (dos rotas, un lingote).
      g.mitades++;
      if (g.mitades >= 2) {
        g.mitades -= 2;
        if (mat === MAT_ACERO) g.acero++;
        else g.hierro++;
      }
      g.version++;
    },
    extra: (mat: number): string | null => (MAT_10G.has(mat) ? T.forja.extra(MATERIALES[mat].nombre) : null),
    esMetal: (mat: number): boolean => MAT_10G.has(mat),
  };
}

export function hierroTarjeta(g: Gremios, o: Objeto): { titulo: string; texto: string } | null {
  if (o.t === OBJ_HORNO_BAJO) return { titulo: T.bajo.titulo, texto: T.bajo.texto(g.esponjas, g.mena(), g.portadores("hierro") === 0) + (g.sabe("forja") ? "" : ` ${T.forja.sinForja}`) };
  if (o.t === OBJ_YUNQUE) return { titulo: T.forja.titulo, texto: T.forja.texto(g.esponjas, g.hierro, g.acero, g.colado) };
  if (o.t === OBJ_HORNO_ALTO) return { titulo: T.alto.titulo, texto: altoTexto(g) };
  return null;
}

// ---------------------------------------------------------------- el horno que no duerme

/** ¿Sopla un fuelle de rueda? (hay una red de fuerza de 10d con algo que da). */
export function conFuelle(g: Gremios): boolean {
  const f = ganchosEdades(g.sim).fuerza;
  return !!f && f.redes().some((r) => r.da > 0 && r.pct > 0);
}

/** Levantar la torre (orden del jugador). Causa si no se puede. */
export function altoPoner(g: Gremios): string | null {
  const sim = g.sim;
  if (!g.sabe("horno_alto")) return T.alto.noSaben;
  if (g.alto.est !== Alto.Nada && g.alto.est !== Alto.Arruinado) return T.alto.yaHay;
  if (sim.stock.stone < ALTO_PIEDRA) return T.alto.sinPiedra(ALTO_PIEDRA);
  const vi = vistaOf(sim);
  if (!vi) return T.ordenes.nada;
  // La torre arruinada queda como ruina: la nueva va a otro lado.
  const nuevo = vi.ponerCerca(OBJ_HORNO_ALTO, 4, 10, true);
  if (!nuevo) return T.ordenes.nada;
  sim.stock.stone -= ALTO_PIEDRA;
  g.alto = { ...g.alto, est: Alto.Obra, pos: nuevo.pos, desde: -1, horas: 0, hambre: 0 };
  vi.ponerN(nuevo, Alto.Obra);
  g.st.jobs.create(nuevo.pos, JOB_OBRA_GREMIO);
  sim.say(T.alto.puesto);
  g.version++;
  return null;
}

/** La torre terminada (trabajo de construcción). */
export function altoHecho(g: Gremios): void {
  g.alto.est = Alto.Fria;
  const o = g.objetoAlto();
  if (o) vistaOf(g.sim)!.ponerN(o, Alto.Fria);
  g.sim.say(T.alto.hecho);
  g.version++;
}

/** Encender (orden del jugador): desde ahora no se apaga sin otra orden. */
export function altoEncender(g: Gremios): string | null {
  if (g.alto.est !== Alto.Fria) return T.alto.estados[Math.max(0, g.alto.est)];
  const sim = g.sim;
  g.alto.est = Alto.Encendido;
  g.alto.desde = sim.tick;
  g.alto.horas = 0;
  g.alto.arboles0 = contarArboles(g);
  g.alto.raleado = 0;
  const o = g.objetoAlto();
  if (o) vistaOf(sim)!.ponerN(o, Alto.Encendido);
  sim.say(T.alto.enciende);
  g.cronica("horno_alto", T.alto.cronicaEnciende, -1, 2);
  g.primeraVez("horno_alto", -1, g.alto.pos);
  g.version++;
  return null;
}

/** Pedir apagarlo: la carta (por defecto, dejarlo arder). */
export function altoPedirApagar(g: Gremios): void {
  if (g.alto.est !== Alto.Encendido || g.cartas.apagar >= 0) return;
  const dias = altoDias(g);
  g.cartas.apagar = g.sim.addCard({
    title: T.alto.carta.titulo,
    text: T.alto.carta.texto(dias),
    options: [...T.alto.carta.opciones],
    gravity: "neutra",
    cause: T.alto.carta.porque,
    source: "edad:gremios:apagar",
    lugar: g.alto.pos,
    auto: 0,
  });
}

/** La respuesta de la carta. Solo "Apagarlo" lo apaga: queda arruinado. */
export function altoElegir(g: Gremios, option: number): void {
  g.cartas.apagar = -1;
  if (option !== 1 || g.alto.est !== Alto.Encendido) return;
  const dias = altoDias(g);
  g.alto.est = Alto.Arruinado;
  const o = g.objetoAlto();
  if (o) vistaOf(g.sim)!.ponerN(o, Alto.Arruinado);
  g.sim.say(T.alto.apagado(dias));
  g.cronica("horno_alto:apagado", T.alto.cronicaApagado(dias), -1, 2);
  g.publicar("horno_alto:apagado", -1, g.alto.pos, T.alto.apagado(dias));
  g.version++;
}

export function altoDias(g: Gremios): number {
  return g.alto.desde >= 0 ? Math.floor((g.sim.tick - g.alto.desde) / TICKS_PER_DAY) : 0;
}

/** Una vez por hora con el horno encendido: come leña y, con mena, cuela hierro. Nunca se apaga solo. */
export function altoHora(g: Gremios): void {
  const a = g.alto;
  if (a.est !== Alto.Encendido) return;
  a.horas++;
  const x = conFuelle(g) ? 1 : ALTO_SIN_FUELLE_X;
  if (a.horas % (ALTO_LENA_CADA_H * x) === 0) {
    if (g.lena() > LENA_RESERVA) {
      g.gastarLena(1);
      a.hambre = 0;
    } else {
      if (a.hambre === 0) g.sim.say(g.monte ? T.alto.hambreMonte : T.alto.hambre);
      a.hambre++;
    }
  }
  if (a.hambre === 0 && a.horas % (ALTO_COLADA_H * x) === 0 && g.mena() >= 1) {
    g.menaUsada++;
    g.colado++;
    if (g.unaVez("alto_colada")) g.sim.say(T.alto.colada);
    g.version++;
  }
}

/** Una vez por día con el horno encendido: si tiene hambre, se marcan árboles; se cuenta cuánto bosque cayó. */
export function altoDia(g: Gremios): void {
  const a = g.alto;
  if (a.est !== Alto.Encendido) return;
  if (a.hambre > 0) {
    if (g.monte) talarMonte(g, TALA_DIA);
    else talarLibre(g, TALA_DIA);
  }
  if (a.arboles0 > 0 && !a.raleado) {
    const pct = Math.floor(((a.arboles0 - contarArboles(g)) * 100) / a.arboles0);
    if (pct >= RALEADO_PCT) {
      a.raleado = 1;
      g.sim.say(T.alto.raleado(pct));
      g.cronica("bosque:raleado", T.alto.cronicaRaleado(pct), -1, 2);
      g.publicar("bosque:raleado", -1, a.pos, T.alto.raleado(pct));
      g.version++;
    }
  }
}

/** Cuántos árboles en pie hay en la superficie (fuera del monte de turnos: el monte rebrota). */
export function contarArboles(g: Gremios): number {
  const m = g.sim.map;
  const P = m.w * m.h;
  let n = 0;
  for (let i = 0; i < P; i++) if (m.mats[i] === Mat.Arbol && TILE_INFO[m.tiles[i]].solid && !enMonte(g, i)) n++;
  return n;
}

/** Sin monte de turnos: marca los árboles más cercanos al horno (en la superficie, sobre él). */
export function talarLibre(g: Gremios, n: number): number {
  const m = g.sim.map;
  const pos = g.alto.pos;
  const cx = m.xOf(pos), cy = m.yOf(pos);
  let marcados = 0;
  for (let r = 1; r <= TALA_R && marcados < n; r++) {
    for (let dy = -r; dy <= r && marcados < n; dy++)
      for (let dx = -r; dx <= r && marcados < n; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue;
        const i = m.idx(x, y, 0);
        if (!esArbol(g, i) || enMonte(g, i)) continue;
        if (m.marks[i] === Mark.Dig) {
          marcados++;
          continue;
        }
        if (m.marks[i] !== Mark.None) continue;
        m.setMark(i, Mark.Dig);
        marcados++;
      }
  }
  return marcados;
}

function altoTexto(g: Gremios): string {
  const a = g.alto;
  const est = T.alto.estados[Math.max(0, a.est)];
  const lena = a.est === Alto.Encendido ? `${a.hambre > 0 ? T.alto.hambre : conFuelle(g) ? T.alto.conFuelle : T.alto.sinFuelle} ${T.alto.noApagaSolo}` : "";
  return T.alto.texto(est, a.est === Alto.Encendido ? altoDias(g) : 0, lena, g.colado);
}

