// CIE6-04: el bundle de la pantalla (dist/assets/main-*.js) no lleva el núcleo de la simulación (src/core), que corre
// en el worker. Falla el build si main-*.js contiene un texto propio del núcleo o si pasa del tope de tamaño.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const dir = "dist/assets";
const TOPE_KB = 300;
// Textos que solo existen en src/core (etiquetas de trabajos del agua y de los huertos).
const DEL_NUCLEO = ["Cavando el pozo", "Rehaciendo la cama del bancal"];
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
  if (kb > TOPE_KB) {
    console.error(`revisar-bundle: ${f} pesa ${kb.toFixed(1)} KB (tope ${TOPE_KB} KB).`);
    mal = true;
  }
  if (!mal) console.log(`revisar-bundle: ${f} ${kb.toFixed(1)} KB, sin núcleo.`);
}
process.exit(mal ? 1 : 0);
