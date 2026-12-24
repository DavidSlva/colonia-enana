/**
 * Fase 9, tramo 9d: el choque resumido (regla 12 de "Fase 9: guerra y diplomacia" en docs/diseno.md). Lo que no pasa
 * en la ciudad mirada (los que marchan, dos clanes entre sí, una ciudad dormida asediada) se resuelve con LA MISMA
 * fórmula del contrato (`resolverResumido` de src/core/guerra/formula.ts), por grupos en vez de por luchadores: los
 * clanes por sus cohortes N2 y la era, la ciudad dormida por su resumen. Los nuestros siguen siendo personas con
 * nombre (`Luchador`), así los golpes caen sobre alguien con su causa.
 *
 * Puro salvo por lo que lee (personas, armas por `ArmasHook`): no escribe la partida y saca el azar del `Azar` que
 * recibe (el flujo "campana" lo pide quien llama, solo cuando hay un choque).
 */
import { fuerzaLuchador, resolverResumido, type Azar } from "../guerra/formula";
import { armasDe, type ChoqueEntrada, type ChoqueResultado, type GanchosGuerra, type GrupoResumido, type Luchador, type Lugar, type BandoId, type Objetivo, type Modificador } from "../guerra/api";
import type { DificultadId } from "../../content/dificultad";
import { CAMPANA } from "../../content/campana";
import type { Resumen } from "../ciudades/dormida";
import { PASO_TX } from "../../content/eras";

/** Índice de Combate en SKILLS (people/data). */
export const COMBATE = 5;

/** Lo mínimo de People que hace falta para armar a un luchador (People y sus dobles de prueba lo cumplen). */
export interface PersonasLee {
  skillLevel(p: number, skill: number): number;
  mood(p: number): number;
}

export const lugarAbierto = (): Lugar => ({ muro: 0, puerta: 0, ancho: 0, altura: false, noche: false, trampas: [] });

/** Un luchador nuestro con nombre: Combate, armas (ArmasHook, si 9c está) y ánimo, con su causa en palabras. */
export function luchadorDe(pe: PersonasLee, g: GanchosGuerra, p: number, nombre: string, a: number): Luchador {
  const arm = a >= 0 ? armasDe(g, a) : { arma: 0, armadura: 0, causa: "sin armas" };
  const combate = Math.max(0, Math.min(20, pe.skillLevel(p, COMBATE) | 0));
  const animo = Math.max(-100, Math.min(100, Math.trunc(pe.mood(p))));
  return { agente: a >= 0 ? a : -1 - p, persona: p, combate, arma: arm.arma, armadura: arm.armadura, animo, causa: `${nombre}: Combate ${combate}, ${arm.causa}` };
}

/** Fuerza por cabeza de un luchador de un clan N2 (era de la colonia como medida de su hierro). */
export function fuerzaClan(belicoso: boolean, era: number): number {
  return fuerzaLuchador({
    agente: -1,
    persona: -1,
    combate: CAMPANA.clanCombate + (belicoso ? CAMPANA.clanBelicoso : 0),
    arma: CAMPANA.clanArma + CAMPANA.clanArmaPorEra * Math.max(0, era),
    armadura: CAMPANA.clanArmadura,
    animo: 0,
    causa: "",
  });
}

/** Un grupo de un clan: `n` cabezas sin nombre con su fuerza y la causa ("unos 25 de los Rok, belicosos"). */
export function grupoClan(n: number, nombre: string, belicoso: boolean, era: number): GrupoResumido {
  const k = Math.max(0, n | 0);
  return { n: k, fuerza: k * fuerzaClan(belicoso, era), aguante: 0, nombrados: [], causa: `unos ${k} de los ${nombre}${belicoso ? ", belicosos" : ""}${era > 0 ? `, ${PASO_TX.armados(era)}` : ""}` };
}

/**
 * Cuántos defienden su tierra de los adultos de un clan cuando llegan `llegan` (los que salen al paso: hasta
 * `alPaso` décimos por cada uno que llega, y nunca más que `defiendenPct` % de sus adultos).
 */
export function defensores(adultos: number, llegan: number): number {
  const todos = Math.floor((adultos * CAMPANA.defiendenPct) / 100);
  const alPaso = Math.max(CAMPANA.defiendenMin, Math.floor((Math.max(0, llegan) * CAMPANA.alPaso) / 10));
  return Math.max(Math.min(adultos, CAMPANA.defiendenMin), Math.min(todos, alPaso));
}

/** Cuántos van en la hueste de un clan. */
export function hueste(adultos: number): number {
  return Math.max(Math.min(adultos, CAMPANA.huesteMin), Math.min(CAMPANA.huesteMax, Math.floor((adultos * CAMPANA.huestePct) / 100)));
}

/**
 * Una ciudad dormida por su resumen: la parte de su gente que defiende (más con el encargo frontera) y su boca angosta.
 * Los adultos se estiman en dos tercios de su gente (el resumen no guarda edades).
 */
export function grupoDormida(r: Resumen, frontera: boolean, nombre: string): GrupoResumido {
  const adultos = Math.floor((Math.max(0, r.pop) * 2) / 3);
  const n = Math.max(Math.min(adultos, 2), Math.floor((adultos * (frontera ? CAMPANA.dormidaFronteraPct : CAMPANA.dormidaPct)) / 100));
  const per = fuerzaLuchador({ agente: -1, persona: -1, combate: CAMPANA.dormidaCombate + (frontera ? 2 : 0), arma: 2, armadura: 1, animo: 0, causa: "" });
  return { n, fuerza: n * per, aguante: 0, nombrados: [], causa: `los de ${nombre}` };
}

export const lugarDormida = (): Lugar => ({ muro: 0, puerta: 0, ancho: CAMPANA.dormidaAncho, altura: false, noche: false, trampas: [] });

/** Los nuestros más un grupo que pelea con ellos (el aliado que socorremos): sus golpes sin nombre caen en el aliado. */
export function conAliados(nuestros: Luchador[], aliados: GrupoResumido | null): Luchador[] | GrupoResumido {
  if (!aliados || aliados.n <= 0) return nuestros;
  let f = 0;
  for (const l of nuestros) f += fuerzaLuchador(l);
  return { n: nuestros.length + aliados.n, fuerza: f + aliados.fuerza, aguante: 0, nombrados: nuestros, causa: aliados.causa };
}

/** Fuerza total de un lado (para la carta: "Somos 8, fuerza 230"). */
export function fuerzaDe(g: Luchador[] | GrupoResumido): number {
  if (!Array.isArray(g)) return g.fuerza;
  let f = 0;
  for (const l of g) f += fuerzaLuchador(l);
  return f;
}

export interface Cuenta {
  leve: number;
  grave: number;
  muerte: number;
  /** Golpes de muerte en los sin nombre de un grupo (bajas del clan o de la ciudad dormida). */
  muerteSinNombre: number;
  graveSinNombre: number;
}

/** Cuántos golpes recibió el lado `lado`, por grado. */
export function contar(res: ChoqueResultado, lado: 0 | 1): Cuenta {
  const c: Cuenta = { leve: 0, grave: 0, muerte: 0, muerteSinNombre: 0, graveSinNombre: 0 };
  for (const g of res.golpes) {
    if (g.bando !== lado) continue;
    if (g.grado === "leve") c.leve++;
    else if (g.grado === "grave") {
      c.grave++;
      if (g.persona < 0) c.graveSinNombre++;
    } else {
      c.muerte++;
      if (g.persona < 0) c.muerteSinNombre++;
    }
  }
  return c;
}

/** El choque resumido: la entrada armada y la fórmula del contrato (sin magia: sus ganchos los agrega quien la tenga). */
export function chocar(
  rng: Azar,
  o: { guerra: number; atacante: BandoId; defensor: BandoId; nuestros: Luchador[] | GrupoResumido; ellos: Luchador[] | GrupoResumido; lugar: Lugar; defiende: 0 | 1 },
  dificultad: DificultadId,
  maxLances: number,
  mods: readonly Modificador[] = [],
): { entrada: ChoqueEntrada; res: ChoqueResultado } {
  const entrada: ChoqueEntrada = { guerra: o.guerra, atacante: o.atacante, defensor: o.defensor, nuestros: o.nuestros, ellos: o.ellos, lugar: o.lugar, postura: "salir", defiende: o.defiende };
  const res = resolverResumido(rng, entrada, { dificultad, mods, maxLances });
  return { entrada, res };
}

/** Un objetivo con botín: cobrar y escarmentar (el doble). */
export function botinPor(objetivo: Objetivo, vuelven: number): { piedra: number; mineral: number } {
  const k = objetivo === "escarmentar" ? 2 : objetivo === "cobrar" ? 1 : 0;
  return { piedra: k * vuelven * CAMPANA.botinPiedra, mineral: k * vuelven * CAMPANA.botinMineral };
}
