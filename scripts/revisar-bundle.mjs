// CIE6-04: el bundle de la pantalla (dist/assets/main-*.js) no lleva el núcleo de la simulación (src/core), que corre
// en el worker. Falla el build si main-*.js contiene un texto propio del núcleo o de las demos, o si pasa del tope.
// Regla (CLAUDE.md, Desarrollo): lo que no se ve al arrancar se carga con import() (src/client/paneles.ts, demos.ts,
// world-ui.ts, elab-ui.ts…). El 2026-12-19 el bundle bajó de 299,5 KB a ~200 KB y el tope, de 300 a 260 KB: el margen
// es para lo que de verdad dibuja el primer cuadro; un panel nuevo va a paneles.ts, no sube el tope.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const dir = "dist/assets";
const TOPE_KB = 260;
// Textos que solo existen en src/core (etiquetas de trabajos del agua y de los huertos; bundle-1: la tabla de especies
// de core/systems/fauna.ts, que entraba por las tarjetas de stone-ui.ts y ahora va con los paneles).
const DEL_NUCLEO = ["Cavando el pozo", "Rehaciendo la cama del bancal", "Rumiante de patas finas"];
// bundle-1 (2026-12-26): textos de módulos grandes que no dibujan el primer cuadro y entraban por un import estático
// (content/formas.ts por content/comercio.ts). Si vuelven, la parte que usa main.ts va a un *-hud.ts.
const DE_PANELES = ["obsidiana escogida"];
// Textos que solo existen en las demos (src/client/demos.ts, cargado con import() solo con `?demo=`).
const DE_DEMOS = ["demoConstruir", "demoSociedad"];
// Vista 3D (2026-12-23): three va solo en el motor (src/tres/motor.ts), que src/client/vista3d.ts carga con import();
// nunca en el bundle de la pantalla.
const DE_TRES = ["WebGLRenderer", "three.module"];
const mains = readdirSync(dir).filter((f) => /^main-.*\.js$/.test(f));
if (!mains.length) {
  console.error("revisar-bundle: no hay dist/assets/main-*.js");
  process.exit(1);
}
let mal = false;
for (const f of mains) {
  const p = join(dir, f);
  const txt = readFileSync(p, "utf8");
  const kb = statSync(p).size / 1000;
  for (const t of DEL_NUCLEO)
    if (txt.includes(t)) {
      console.error(`revisar-bundle: ${f} lleva código del núcleo ("${t}"): algo de la pantalla importa src/core sin import().`);
      mal = true;
    }
  for (const t of DE_DEMOS)
    if (txt.includes(t)) {
      console.error(`revisar-bundle: ${f} lleva código de las demos ("${t}"): van en src/client/demos.ts, cargado con import().`);
      mal = true;
    }
  for (const t of DE_PANELES)
    if (txt.includes(t)) {
      console.error(`revisar-bundle: ${f} lleva un módulo de los paneles ("${t}"): lo que usa main.ts va a un *-hud.ts.`);
      mal = true;
    }
  for (const t of DE_TRES)
    if (txt.includes(t)) {
      console.error(`revisar-bundle: ${f} lleva three ("${t}"): el motor 3D se carga con import() (src/client/vista3d.ts).`);
      mal = true;
    }
  if (kb > TOPE_KB) {
    console.error(`revisar-bundle: ${f} pesa ${kb.toFixed(1)} KB (tope ${TOPE_KB} KB).`);
    mal = true;
  }
  if (!mal) console.log(`revisar-bundle: ${f} ${kb.toFixed(1)} KB, sin núcleo.`);
}
process.exit(mal ? 1 : 0);
