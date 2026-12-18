/**
 * Lo que comparten las pruebas de los sucesos raros (rarezas.test.ts y rarezas.slow.test.ts): el verificador del
 * "¿Por qué?". Solo lo importan las pruebas.
 */
import { matches } from "../conditions";
import { lineaRareza, type RegistroCarta, type Rarezas } from ".";

/** Comprueba cada cláusula contra el estado en el momento en que se arma la carta. Devuelve las mentiras. */
export function verificador(rz: Rarezas, out: string[], cartas: RegistroCarta[]): void {
  rz.onCarta = (r) => {
    cartas.push(r);
    const ctx = rz.ctx;
    for (const c of r.clausulas) {
      if (c.req && !rz.evaluar(c.req, r.actores, r.respuesta)) out.push(`${r.det}/${r.des}: falsa «${c.texto}»`);
      if (c.req && c.v !== undefined && c.v !== rz.medir(c.req)) out.push(`${r.det}/${r.des}: medida vieja «${c.texto}»`);
      if (c.v !== undefined && c.v !== "" && !c.texto.includes(c.v)) out.push(`${r.det}/${r.des}: no dice lo medido «${c.texto}»`);
      if (c.rol && c.filtro) {
        const p = r.actores[{ a: 0, b: 1, c: 2 }[c.rol]];
        const ag = ctx.agentOf(p);
        if (p < 0 || ag < 0 || !matches(ctx, p, ag, { ...c.filtro, disponible: false }, r.actores)) out.push(`${r.det}: la persona no calza «${c.texto}»`);
      }
      if (c.texto.includes("{") || c.texto.includes("undefined")) out.push(`${r.det}: variable suelta «${c.texto}»`);
    }
    if (!r.senal && r.linea !== lineaRareza(r.pm)) out.push(`${r.det}: línea de rareza distinta`);
  };
}

