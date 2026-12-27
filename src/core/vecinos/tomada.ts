/**
 * La guerra, parte 5 (David): la ciudad tomada desde el Vapor también se visita. La conquista (11f) solo existe desde
 * `ERA_CONQUISTA` (el Vapor), así que una ciudad con estatuto de conquista ya es de esa era; se mira como cualquier
 * otra (`visitaDe`), sin caravana: es nuestra. Solo lee el gancho de la industria (sin importar la conquista).
 */
import type { Sim } from "../sim";
import { estatutoConquista } from "../industria/api";

/** El id de la ciudad tomada de un clan (el mismo que `CIUDAD_TOMADA_BASE` de `conquista/`; lo vigila su prueba). */
export const TOMADA_BASE = 3_000_000;

/** ¿La ciudad del clan `c` es nuestra (ocupada o tomada) y se puede entrar a mirarla? */
export const tomadaVisitable = (sim: Sim, c: number): boolean => estatutoConquista(sim, TOMADA_BASE + c) !== null;
