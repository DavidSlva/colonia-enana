/**
 * Vista 3D: el REGISTRO de los modelos (contrato en api.ts). El motor lo encuentra con `import.meta.glob`.
 *  - `MODELOS`: los instanciados (colonos, animales, hogueras, humo, objetos, obras, agua, huertos, construcción y
 *    señales). Cada uno lee su capa de la foto y emite sus partes.
 *  - `PIEZAS`: las que se funden en la malla del terreno (árbol, matorral, plantas, peñasco, ruinas, escalera, aro de
 *    la hoguera, marco del bancal). Viven en piezas.ts, sin three: el worker del mallado puede importar solo ese
 *    archivo (`./modelos/piezas`) para no cargar three.
 * El inventario (qué cosa 2D dibuja cada uno, con una muestra para la galería y las pruebas) está en inventario.ts.
 */
import type { Modelo3D, PiezaMalla } from "./api";
import { colono } from "./colono";
import { fauna } from "./fauna";
import { hoguera, humo } from "./fuego";
import { objetos } from "./objetos";
import { obras } from "./obras";
import { agua } from "./agua";
import { huertos } from "./huertos";
import { construir } from "./construir";
import { senales } from "./senales";
import { defensa } from "./defensa";
import { PIEZAS_MALLA } from "./piezas";
import { muroLevantado } from "./muros";
import { sueloLosas } from "./pisos";
import { marcoSala } from "./paredes";

import { techos } from "./techos";

/** Muros, parte 2: el techo de las casas (se abre al acercar la cámara; techos.ts). */
export const MODELOS: Modelo3D[] = [colono, fauna, hoguera, objetos, obras, agua, huertos, construir, senales, humo, defensa, techos];
/** Muros de verdad (parte 1): el muro levantado va primero (si no, la roca de arriba sería un peñasco). Parte 3: el suelo de losas. */
export const PIEZAS: PiezaMalla[] = [muroLevantado, marcoSala, sueloLosas, ...PIEZAS_MALLA];

export { nivelAgua } from "./agua";

// Fase 9, tramo 9c: el estante de armas (src/tres/modelos/armas.ts; las armas en la mano van en colono.ts).
import { armas } from "./armas";
MODELOS.push(armas);

// Z2 (zonas en pantalla y en 3D): postes, suelo teñido y vista previa de las zonas del jugador (src/tres/modelos/zonas.ts).
import { zonas } from "./zonas";
MODELOS.push(zonas);

// Fase 9, tramo 9f: las secuelas (muleta, parche, mano vendada, cicatriz; las comparte la enfermería) y las marcas del
// choque que se lee de un vistazo (aro de los nuestros, rombo de ellos, quién cae). El enviado y la prenda, en colono.ts.
import { secuelas } from "./secuelas";
import { guerra } from "./guerra";
MODELOS.push(secuelas, guerra);

// 8e, tramo C6: rastros, nidos, velos y las Grandes armadas por piezas (src/tres/modelos/criaturas.ts).
import { criaturas } from "./criaturas";
MODELOS.push(criaturas);

// Enfermería E5: el rincón del curandero, la cama de curar y la manta tendida (src/tres/modelos/enfermeria.ts; el cuidado
// de cada colono, arrodillado, al hombro, acostado, venda, tablilla y fiebre, son partes al final de colono.ts).
import { enfermeria } from "./enfermeria";
MODELOS.push(enfermeria);

// 8e, tramo C2 (vista de la crianza): el corral, el velario, la doma en curso y la luz viva (src/tres/modelos/crianza.ts;
// la cinta del criado con el color de su dueño la pone fauna.ts con `colorCinta`).
import { crianza } from "./crianza";
MODELOS.push(crianza);

// 8e, tramo C5: el foso junto a la boca y la campana de hueso (src/tres/modelos/criaturas-oficios.ts).
import { criaturasOficios } from "./criaturas-oficios";
MODELOS.push(criaturasOficios);

// "Magia y dioses", MD5: altares, santuario, luz y señal del dios, avatar, marcas, lugares de poder, la vela y el desborde
// (src/tres/modelos/dioses.ts; las poses de quien ruega, vela o graba son partes al final de colono.ts: `fuenteArcano`).
import { dioses } from "./dioses";
MODELOS.push(dioses);

// Las cadenas entre sistemas (src/core/caos, D1; Ficha 19): el fuego que se propaga, su humo negro y la ceniza
// (src/tres/modelos/caos.ts; lee `Snapshot.incendio`).
import { caos } from "./caos";
MODELOS.push(caos);
// 8e, tramo C5e: los trofeos colgados sobre la repisa (src/tres/modelos/trofeos.ts, `Snapshot.trofeos3d`).
import { trofeos } from "./trofeos";
MODELOS.push(trofeos);
// Fase 10, tramo 10i: lo de las eras 3 a 6 que ya existe en el núcleo: torno, carbonera con sus humos, horno de
// fundir, molde, fuelle, escorial, piedra rúnica, archivo, las obras de la fuerza con sus trazos, los vehículos con sus
// caminos y el puesto del mercado (src/tres/modelos/edades.ts; las manos y sus poses, al final de colono.ts).
import { edades } from "./edades";
MODELOS.push(edades);

// Fase 11, tramo 11j: lo de las eras 7 a 9 (vapor, humo, rayo, barrios, tren, sellado).
import { industria } from "./industria";
MODELOS.push(industria);

// Peleas, parte 3 ("La llegada"): el polvo de los temblores, los pájaros que se van y la onda del rugido de una Grande
// (src/tres/modelos/llegada.ts; los gestos de los enanos van en colono.ts y la Grande que sale, en criaturas.ts).
import { llegada } from "./llegada";
MODELOS.push(llegada);
// Peleas, parte 4 ("Asaltos y trampas"): el ariete, astillas, piedras y terrones, humo y polvo, y lo que sueltan los que
// huyen (src/tres/modelos/asalto.ts; la puerta, las estacas, los puntales y los de ellos van en defensa.ts).
import { asalto } from "./asalto";
MODELOS.push(asalto);
// Peleas, parte 5 ("Caza, fieras chicas y riñas", 2026-12-26): la lanza y la piedra en vuelo y el polvo del golpe
// (src/tres/modelos/caza.ts; las poses van en colono.ts y los gestos de los animales en fauna.ts).
import { caza } from "./caza";
MODELOS.push(caza);
// Peleas, parte 7 ("Huellas y fama", 2026-12-26): el pasto revuelto, las armas rotas, la marca que se borra y los huesos
// de la Grande (src/tres/modelos/huellas.ts; la Grande tendida la dibuja criaturas.ts con su cuerpo caído).
import { huellas } from "./huellas";
MODELOS.push(huellas);
