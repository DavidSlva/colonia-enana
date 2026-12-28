// Las demos de la pantalla (`?demo=…`), fuera del bundle principal: main.ts carga este archivo con import() solo si
// la dirección pide una demo, y cada una deja en la consola sus funciones para revisar y sacar capturas.
// `?demo=saber` y `?demo=cronica` siguen en main.ts (se meten en el flujo de los datos; sus datos ya van aparte).
import type { Snapshot, ToSim } from "../core/protocol";
import { AGENT_STRIDE, A_X, A_Y } from "../core/protocol";
import type { Camera } from "./camera";

export interface DemoCtx {
  send(m: ToSim): void;
  snap(): Snapshot | null;
  cam: Camera;
  goTile(x: number, y: number, z: number): void;
  /** Abre la tarjeta de una casilla (como tocarla con 👆 Elegir). */
  verTarjeta(x: number, y: number, z: number): void;
  /** Abre la ficha de un enano por su agente. */
  verEnano(agente: number): void;
  /** Antes de cambiar de ciudad (el saber y la era esperan a la partida nueva). */
  cargaCiudad(): void;
  /** Abre el mapa del mundo. */
  verMundo?(): void;
}

export function instalarDemos(demo: string, c: DemoCtx): void {
  const w = window as unknown as Record<string, unknown>;
  const { send, cam } = c;
  switch (demo) {
    // 8e (C6): demoCriaturas() pone la vista de ejemplo (src/client/criaturas-fixtures.ts) alrededor de la cámara:
    // rastros, un nido, velos y las dos Grandes en el mapa local; abre el Bestiario con verBestiario().
    case "criaturas":
      void import("./criaturas-fixtures").then(({ DEMO_CRIATURAS }) => {
        w.demoCriaturas = () => {
          const s = c.snap();
          if (!s) return;
          const cx = Math.round(cam.cx), cy = Math.round(cam.cy);
          const mover = (a: Int16Array, stride: number, pares: number[]) => {
            const o = Int16Array.from(a);
            for (let k = 0; k + stride <= o.length; k += stride) for (const j of pares) o[k + j] += j % 2 === 0 ? cx - 26 : cy - 24;
            return o;
          };
          const v = {
            ...DEMO_CRIATURAS,
            rastros: mover(DEMO_CRIATURAS.rastros, 5, [0, 1]),
            nidos: mover(DEMO_CRIATURAS.nidos, 5, [0, 1]),
            velos: mover(DEMO_CRIATURAS.velos, 5, [0, 1, 2, 3]),
            grandes: DEMO_CRIATURAS.grandes.map((g, i) => ({
              ...g, piel: i === 0 ? ("pizarra" as const) : ("cavadora" as const), arma: i === 0 ? ("hiel" as const) : ("cola" as const),
              herida: i === 1 ? { texto: "le falta la pinza izquierda", lado: "izquierda" as const } : undefined,
              local: { x: cx + (i === 0 ? 1 : -5), y: cy + (i === 0 ? 2 : -4), z: s.z, yaw: i === 0 ? 2.4 : 0.6 },
            })),
          };
          (w.ponerCriaturas as (x: unknown) => void)(v);
        };
        w.verBestiario = () => {
          (document.getElementById("m-chronicle") as HTMLButtonElement | null)?.click();
          setTimeout(() => (document.querySelector('[data-rtab="bestiario"]') as HTMLButtonElement | null)?.click(), 300);
        };
      });
      break;
    // Fase 6e: demoVista(noche) para revisar la brasa, la tabla, la tira y el Libro.
    case "vista":
      w.demoVista = (night = true) => {
        send({ type: "demo_vista", night });
        // Cámara sobre la primera hoguera del nivel, de cerca.
        const h = c.snap()?.hearths;
        if (h && h.length >= 3) {
          cam.cx = h[0] + 0.5;
          cam.cy = h[1] + 0.5;
          cam.tile = 40;
        }
      };
      break;
    // Fase 6b: demoAgua(caso) ("obras", "aviso", "crecida", "dia", "pesca" o "pesca2") para revisar el agua.
    case "agua":
      w.demoAgua = (caso: string) => send({ type: "demo_agua", caso });
      break;
    // Fase 6a: demoObras(caso) (casos en src/client/obras-demo.ts); verCasilla(x, y, z, tarjeta) lleva la cámara a
    // una casilla (la del anuncio del caso, en juego().slow) y con `tarjeta` además abre su tarjeta.
    case "obras":
      w.demoObras = (caso: string) => send({ type: "demo_obras", caso });
      w.verCasilla = (x: number, y: number, z: number, tarjeta?: boolean) => {
        c.goTile(x, y, z);
        if (tarjeta && c.snap()) c.verTarjeta(x, y, z);
      };
      break;
    // CAVA-02/03 (ficha 16b): demoCava("mover" | "comedor" | "cementerio" | "salas" | "perder") juega hasta el caso y lleva la cámara;
    // verCasilla(x, y, z, tarjeta) como en las obras.
    // Las cadenas (Ficha 19 y 19b): demoCaos("fuego" | "ceniza" | "apagar") prende un huerto junto a la colonia y lleva la cámara.
    case "caos":
      w.demoCaos = (caso: string) => send({ type: "demo_caos", caso });
      break;
    case "cava":
      w.demoCava = (caso: string) => send({ type: "demo_cava", caso });
      {
        // Salas, parte 5: con `?demo=cava&caso=bronce` (o cualquier caso) corre solo en cuanto hay partida, para probarlo
        // en el celular sin consola.
        const caso = new URLSearchParams(location.search).get("caso");
        if (caso) {
          const id = setInterval(() => {
            if (!c.snap()) return;
            clearInterval(id);
            send({ type: "demo_cava", caso });
          }, 500);
        }
      }
      w.verCasilla = (x: number, y: number, z: number, tarjeta?: boolean) => {
        c.goTile(x, y, z);
        if (tarjeta && c.snap()) c.verTarjeta(x, y, z);
      };
      break;
    // Fase 6f: demoHuertos(): diez bancales en estados distintos en el nivel 1, con la cámara encima
    // (src/client/huertos-demo.ts); verBancal(k) abre la tarjeta del bancal k (0 a 9). CIE6-04: huertos-demo arrastra
    // el núcleo de la simulación, que no va en el bundle de la pantalla (scripts/revisar-bundle.mjs).
    case "huertos":
      void import("./huertos-demo").then(({ demoHuertosAt }) => {
        const at = () => {
          const s = c.snap();
          return s ? demoHuertosAt(s.w, s.h) : null;
        };
        w.demoHuertos = () => {
          send({ type: "demo_huertos" });
          const a = at();
          if (a) {
            c.goTile(a.x + 7, a.y + 2, a.z);
            cam.tile = 40;
          }
        };
        w.verBancal = (k: number) => {
          const a = at();
          if (!a) return;
          c.verTarjeta(a.x + 1 + (k % 5) * 3, a.y + 1 + Math.floor(k / 5) * 3, a.z);
        };
      });
      break;
    // Fase 6g: demoHecho(): picos de materiales y grados distintos, la repisa, la fosa, las vasijas y los tiestos
    // (src/client/hecho-demo.ts, en el worker). verCasilla(x, y, z) abre una tarjeta, verEnano(agente) la ficha y
    // acercar(t) la cámara (las manos se leen desde unos 64 px por casilla).
    case "hecho":
      w.demoHecho = () => send({ type: "demo_hecho" });
      w.verCasilla = (x: number, y: number, z: number) => c.verTarjeta(x, y, z);
      w.verEnano = (a: number) => c.verEnano(a);
      w.acercar = (t: number) => {
        cam.tile = t;
      };
      break;
    // Fase 7b: demoPueblo("carta" | "aldea"): la principal lista para fundar o ya con su aldea; 7c tramo 2: "caravana".
    case "pueblo":
      w.demoPueblo = (caso = "aldea") => {
        c.cargaCiudad();
        send({ type: "demo_pueblo", caso });
      };
      break;
    // Fase 7c: demoTrato(): llegan comerciantes ya, con algo apartado para tratar.
    case "trato":
      w.demoTrato = () => send({ type: "demo_trato" });
      break;
    // Fase 8: demoExterior(): después de fundar en un mundo, rumores, guerras y una hueste en marcha.
    case "exterior":
      w.demoExterior = () => send({ type: "demo_exterior" });
      break;
    // Fase 9, tramo 9d: demoCampana(): después de fundar, una guerra del mundo con su hueste y los nuestros marchando.
    case "campana":
      w.demoCampana = () => send({ type: "demo_campana" });
      break;
    // Fase 6d: demoRareza(caso) ("gas", "iman" o el id de un detonante).
    case "rarezas":
      w.demoRareza = (caso: string) => send({ type: "demo_rareza", caso });
      break;
    // Menú 🔨, tramo 2: demoConstruir() (un cuarto con losas…) o demoConstruir("muros") (un pueblo arriba con casas,
    // muralla, torre y monumento: muros de verdad, parte 1). Menú 🔨, tramo 2: demoConstruir() (un cuarto con losas, paredes pulidas y grabados; src/client/construir-demo.ts)
    // y verCasilla(x, y, z) para abrir la tarjeta de una casilla.
    case "construir":
      w.demoConstruir = (caso?: string) => send({ type: "demo_construir", caso });
      w.verCasilla = (x: number, y: number, z: number) => c.verTarjeta(x, y, z);
      break;
    // Muros, parte 2 ("Casas con techo y puerta"): `?demo=casas&era=0|1`, sin consola: en cuanto hay partida, cinco
    // casas alrededor de una plaza junto al primer colono (era 0 Piedra Viva, 1 Asentamiento; solo cambia el dibujo),
    // con uno adentro de cada una. Al acercar la cámara, el techo de la casa mirada se abre. La demo no se autoguarda:
    // al recargar sin `?demo` vuelve tu partida. demoCasas(era) la vuelve a poner. Parte 3 ("Pisos y caminos"): con
    // `&pisos=1`, caminos de losas de cinco piedras de cada puerta a la plaza y una sala enlosada dos niveles abajo.
    // Parte 5: `era=0..5` (Bronce 2, Hierro 3, Gremios 4; de la Pólvora, el más cercano), `&noche=1` (la vista a una
    // hora de noche fija: ventanas encendidas; la lee el motor) `&renovar=1` (casas viejas que se renuevan al darle ▶) y `&muralla=1` (muralla con su paso, torre y monumento).
    case "casas": {
      const q = new URLSearchParams(location.search);
      // Parte 6: `&familias=1`, cada casa con las camas de su familia (piel y camas de madera) y cada uno en la suya.
      const era = Number(q.get("era") ?? 0) || 0, pisos = q.get("pisos") === "1", renovar = q.get("renovar") === "1", muralla = q.get("muralla") === "1", familias = q.get("familias") === "1";
      w.demoCasas = (e = era, p = pisos) => send({ type: "demo_construir", caso: "casas", era: e, pisos: p, renovar, muralla, familias });
      const t0 = Date.now();
      const esperar = () => (c.snap() ? send({ type: "demo_construir", caso: "casas", era, pisos, renovar, muralla, familias }) : Date.now() - t0 < 600_000 && setTimeout(esperar, 500));
      esperar();
      break;
    }
    // Muros, parte 4 ("Salas bajo tierra"): `?demo=salas3d`, sin consola: en cuanto hay partida, dos niveles abajo del
    // primer colono, un pasillo de roca viva y cuatro salas con su marco (roca viva, pulida y grabada, a medias, y una
    // partida por un muro levantado). La demo no se autoguarda. demoSalas3d() la vuelve a poner.
    case "salas3d": {
      w.demoSalas3d = () => send({ type: "demo_construir", caso: "salas3d" });
      const t0 = Date.now();
      const esperar = () => (c.snap() ? send({ type: "demo_construir", caso: "salas3d" }) : Date.now() - t0 < 600_000 && setTimeout(esperar, 500));
      esperar();
      break;
    }
    // Fase 7, tramo 2: demoSociedad(): doctrina, cisma, ritos, ronda en un pozo y un pleito.
    case "sociedad":
      w.demoSociedad = () => send({ type: "demo_sociedad" });
      break;
    // La colonia que cae: demoCaida() tumba la colonia (fuego, heridas y hambre) para ver la pantalla de la caída.
    // Sequías, parte 1: demoSequia(dias = 3) empieza una sequía que dura esos días (la carta, los bancales al 10 % y la
    // lluvia que se ve al terminar); demoSequia("lluvia") la termina ya. Parte 2: demoSequia("irse") (media ración, un
    // grupo que se va y, con la lluvia, los que vuelven). Sin consola, por enlace: `?demo=sequia&caso=sequia` o
    // `&caso=irse` empieza el caso apenas hay partida (la de la demo no se autoguarda: al recargar vuelve la tuya).
    // Parte 3: `&caso=region` (al clan vecino también se le seca la cosecha: pide comida y llega su gente a pedir refugio).
    case "sequia": {
      const enviar = (d?: number | string) =>
        send(d === "lluvia" ? { type: "demo_sequia", lluvia: true } : typeof d === "string" ? { type: "demo_sequia", caso: d } : { type: "demo_sequia", dias: typeof d === "number" ? d : 3 });
      w.demoSequia = enviar;
      const caso = new URLSearchParams(location.search).get("caso");
      if (caso) {
        const t0 = Date.now();
        const esperar = () => (c.snap() ? enviar(caso) : Date.now() - t0 < 600_000 && setTimeout(esperar, 500));
        esperar();
      }
      break;
    }
    // Ciudades vecinas, parte 1: `?demo=vecinos`, sin consola: apenas hay partida (con mundo; si no, una de demo) un
    // vecino se quiebra, otro nos adelanta una era, otro cae y una familia puebla su ruina; se abre el mapa del mundo.
    // La partida de la demo no se autoguarda.
    case "vecinos": {
      const t0 = Date.now();
      const esperar = () =>
        c.snap() ? (send({ type: "demo_vecinos" }), setTimeout(() => c.verMundo?.(), 1500)) : Date.now() - t0 < 600_000 && setTimeout(esperar, 500);
      esperar();
      break;
    }
    // Ciudades vecinas, partes 2 a 4: `?demo=ciudad&era=0..3&estado=viva|crisis|ruina|rota&honda=1&nuestros=1`, sin consola: apenas hay partida (con
    // mundo; si no, una de demo que no se autoguarda) se entra a mirar la ciudad del clan más cercano, sin caravana.
    case "ciudad": {
      const q = new URLSearchParams(location.search);
      const era = Number(q.get("era") ?? 1);
      const estado = q.get("estado") ?? "viva";
      const honda = q.get("honda") === "1"; // parte 3: entra mirando la sala honda
      const nuestros = q.get("nuestros") === "1"; // parte 4: los nuestros allá y oficios que no sabemos
      const recuerdo = q.get("recuerdo") === "1"; // el recuerdo: la vimos antes de que cambiara (estado) y se abre
      const caravana = q.get("caravana") === "1"; // cabo de las ruinas: con `estado=ruina`, una caravana nuestra llega a las ruinas
      const t0 = Date.now();
      const esperar = () => (c.snap() ? send({ type: "demo_ciudad", era, estado, honda, nuestros, recuerdo, caravana }) : Date.now() - t0 < 600_000 && setTimeout(esperar, 500));
      esperar();
      break;
    }
    // La guerra, parte 1 ("Batalla en casa"): `?demo=batalla&caso=campo|boca|puerta|escuadras|piensa|rodean` (partes 2 y 3; `jefe` de la parte 7; `era&era=N&ellos=M` de la parte 8), sin consola: una partida de demo
    // con una hueste que ya acampó y la batalla de verdad empezada (no se autoguarda). demoBatalla(caso) la repite.
    case "batalla": {
      const qb = new URLSearchParams(location.search);
      let caso = qb.get("caso") ?? "campo";
      // La guerra, parte 8: `&caso=era&era=N` (y `&ellos=M`, su era; sin él, la misma) o `&caso=era-puerta` (contra la boca cerrada).
      if (caso === "era" || caso === "era-puerta") caso = `${caso}:${Number(qb.get("era") ?? 3) | 0}:${Number(qb.get("ellos") ?? qb.get("era") ?? 3) | 0}`;
      w.demoBatalla = (k = caso) => send({ type: "demo_batalla", caso: k });
      const t0 = Date.now();
      const esperar = () => (c.snap() ? send({ type: "demo_batalla", caso }) : Date.now() - t0 < 600_000 && setTimeout(esperar, 500));
      esperar();
      break;
    }
    case "caida":
      w.demoCaida = (caso?: string) => send({ type: "demo_caida", caso });
      break;
    // Fase 9a: demoGuerra("afilan" | "enviado" | "paz"): la escalada con el clan más cercano.
    case "guerra":
      w.demoGuerra = (caso?: string) => send({ type: "demo_guerra", caso });
      break;
    // Enfermería E5: demoEnfermeria() hiere de verdad a cuatro con un curandero y corre hasta que alguien atiende;
    // demoEnfermeria("armado") se detiene apenas están el rincón y la cama (src/client/enfermeria-demo.ts).
    case "enfermeria":
      w.demoEnfermeria = (caso?: string) => send({ type: "demo_enfermeria", caso });
      // verTarjetaE5(x, y): abre la tarjeta de una casilla del nivel mirado (el rincón, la cama de curar) sin mover la cámara.
      w.verTarjetaE5 = (x: number, y: number) => c.verTarjeta(x, y, c.snap()?.z ?? 0);
      break;
    // 8e, tramo C2 (vista de la crianza): demoCrianza() / demoCrianza("sin_velario"): corral, criados, doma y velario
    // de verdad (src/client/crianza-demo.ts).
    case "crianza":
      w.demoCrianza = (caso?: string) => send({ type: "demo_crianza", caso });
      break;
    // Fase 10, tramo 10a: demoMetal() / demoMetal("azul" | "negro"): el Bronce a mano con carbonera y horno
    // (src/client/metal-demo.ts); verCasilla(x, y, z, tarjeta) como en las obras.
    case "metal":
      w.demoMetal = (caso?: string) => send({ type: "demo_metal", caso });
      w.verCasilla = (x: number, y: number, z: number, tarjeta?: boolean) => {
        c.goTile(x, y, z);
        if (tarjeta && c.snap()) c.verTarjeta(x, y, z);
      };
      break;
    // Z2: demoZonas() / demoZonas("cuarto"): zonas de ejemplo sin el núcleo (src/client/zonas-demo.ts).
    case "zonas":
      void import("./zonas-demo").then((m) => m.instalarDemoZonas(c));
      break;    // "Magia y dioses", MD5: demoDioses() / demoDioses("cielo"): un dios despierto de verdad con luz, avatar, marcas,
    // lugar de poder, quienes usan lo arcano y un desborde (src/client/dioses-demo.ts). La cámara no se mueve sola:
    // verAltar() la lleva al primer altar de la foto (o verAltar(x, y, z)).
    case "dioses":
      w.demoDioses = (caso?: string) => send({ type: "demo_dioses", caso });
      w.verAltar = (x?: number, y?: number, z?: number) => {
        const s = c.snap();
        if (x !== undefined && y !== undefined) return c.goTile(x, y, z ?? s?.z ?? 0);
        const al = s?.tres?.dioses?.altares;
        if (!s || !al?.length) return "Sin altar a la vista.";
        const i = al[0], pl = s.w * s.h;
        c.goTile(i % s.w, Math.floor((i % pl) / s.w), Math.floor(i / pl));
      };
      break;
    // Fase 10, tramo 10d: demoFuerza("taller" | "sequia" | "crecida" | "mina"): la barra de la red y la tarjeta de una
    // obra de fuerza sobre una partida chica armada en la pantalla (src/client/fuerza-demo.ts, con import()).
    case "fuerza":
      void import("./fuerza-demo").then(({ demoFuerza }) => {
        w.demoFuerza = demoFuerza;
      });
      break;
    // Fase 10, tramo 10b: demoCarros() / demoCarros("carro" | "juguete" | "cuna"): rueda, carro, cantera y la carta del
    // caso, de verdad (src/client/carros-demo.ts).
    case "carros":
      w.demoCarros = (caso?: string) => send({ type: "demo_carros", caso });
      break;
    // Fase 10, tramo 10i: demoEdades() / demoEdades("noche"): una muestra de cada cosa de las eras junto al fuego, de
    // verdad (src/client/edades-demo.ts), para ver su modelo 3D y tocar su tarjeta.
    case "edades":
      w.demoEdades = (caso?: string) => send({ type: "demo_edades", caso });
      w.verCasilla = (x: number, y: number, z: number) => c.verTarjeta(x, y, z);
      // verEdades() lleva la cámara a la primera obra de fuerza (o a la primera cosa de las eras) de la foto.
      w.verEdades = () => {
        const s = c.snap(), e = s?.edades;
        const i = e?.maquinas?.[0] ?? e?.vehiculos?.[2] ?? e?.caminos?.[0];
        if (!s || i === undefined) return "Nada de las eras a la vista.";
        const pl = s.w * s.h;
        c.goTile(i % s.w, Math.floor((i % pl) / s.w) + 2, Math.floor(i / pl));
      };
      break;
    // Fase 11, tramo 11j: demoIndustria() / demoIndustria("noche"): una muestra de cada cosa de las eras 7 a 9 junto al
    // fuego (src/client/industria-demo.ts), para ver su modelo 3D, la barra del rayo, la lente y tocar su tarjeta.
    // Peleas, parte 1 ("Golpes que se ven"): una pelea de ejemplo en la vista 3D, sola, sin consola. Cinco de los
    // nuestros (lanza, maza, hacha, espada, a mano) contra uno de ellos, lance tras lance, con bloqueos, esquivas,
    // heridas, una caída y la huida. Solo vista (`globalThis.__peleaDemo`, src/tres/modelos/pelea.ts): no toca la
    // partida ni se guarda. En la dirección: `&vel=4` (como a 4x), `&cortas=1` (peleas cortas), `&quieta=1` (la misma
    // escena sin moverse, para medir). peleaDemo() la vuelve a poner frente a la cámara.
    // Peleas, parte 3 ("La llegada"): `?demo=llegada&cual=0..7`, una Grande que llega junto a cuatro enanos, sola y sin
    // consola: tiembla el suelo seis veces cada vez más fuerte (polvo, piedritas, pájaros que se van, los enanos se
    // paran a mirar), sale de la tierra, ruge y cada uno reacciona por su valentía (se planta, mira, retrocede, se
    // cubre). Ciclo de 22 s. Solo vista (`globalThis.__llegadaDemo`, src/tres/modelos/llegada.ts). `&quieta=1`: la
    // misma escena sin nada de esto (para medir). llegadaDemo() la vuelve a poner frente a la cámara.
    // Peleas, parte 4 ("Asaltos y trampas"): `?demo=asalto3d&caso=puerta|barricada|zanja|humo|techo|huida`, un asalto de
    // ejemplo frente a una boca, solo y sin consola: el ariete contra la puerta (o la barricada) hasta que cede, la zanja
    // que se abre bajo los primeros, el humo que los hace toser, el techo que se viene abajo y la huida con las armas
    // tiradas. Solo vista (`globalThis.__asaltoDemo`, src/tres/modelos/asalto.ts). `&quieta=1`: la misma escena como hoy.
    // Peleas, parte 5 ("Caza, fieras chicas y riñas"): `?demo=caza&caso=caza|honda|fiera|ganado|rina`, solo y sin
    // consola: el cazador que acecha agachado, apunta y tira (la presa cae y la carga, o queda herida y huye), la fiera
    // que acecha y salta sobre un enano, el ganado que se espanta y el garrón criado que ladra, y la riña con quien los
    // separa. Solo vista (`globalThis.__cazaDemo`, src/tres/modelos/caza.ts); `&vel=2|4` la velocidad, `&quieta=1` la
    // misma escena sin nada de esto (para medir).
    // Peleas, parte 7 ("Huellas y fama"): `?demo=huellas`, sin consola: un choque y una gran cacería de ejemplo que
    // envejecen un día por segundo (la Grande tendida, sus huesos, el pasto revuelto, las armas rotas y la marca que se
    // borra). `&dia=N` la deja quieta en el día N, `&restos=reliquia|pieza|venta|nunca`, `&cual=0..7` el cuerpo. Solo
    // vista (`globalThis.__huellasDemo`, src/tres/modelos/huellas.ts).
    // Peleas, parte 8 ("Miedo de verdad"): `?demo=miedo`, sin consola: los cinco de `?demo=pelea` contra uno; cae el de
    // la hoja, el de las manos vacías se hiela y se cubre (y recibe un golpe sin esquivar) y el de la maza huye hacia
    // atrás. Ciclos de 25 s. Solo vista (`globalThis.__peleaDemo` con `miedo`): no toca la partida ni se guarda.
    case "miedo":
    case "huellas":
    case "caza":
    case "asalto3d":
    case "llegada":
    case "grande":
    case "pelea": {
      const q = new URLSearchParams(location.search);
      // Peleas, parte 2: `?demo=grande&cual=0..7` muestra una de las ocho Grandes sola (anda, mira, ruge, ataca, recibe,
      // cae y se levanta); con `&pelea=1`, contra los cinco de `?demo=pelea`. La piel y el arma, las de la propuesta.
      const GRANDE_DEMO = 900000; // = DEMO_GRANDE de tres/modelos/criaturas.ts (no se importa: three no entra aquí)
      const PIEL_ARMA: [string, string][] = [["anfibia", "mordida"], ["pizarra", "pisoton"], ["olfato_sangre", "chillido"], ["cavadora", "mordida"], ["con_crias", "mordida"], ["luz_propia", "espinas"], ["dormidora", "abrazo"], ["muchos_ojos", "espinas"]];
      const cual = ((Number(q.get("cual")) | 0) % 8 + 8) % 8, conPelea = demo === "pelea" || demo === "miedo" || q.get("pelea") === "1";
      const poner = (mover: boolean): boolean => {
        const s = c.snap();
        if (!s || !s.tiles?.length) return false;
        const libre = (x: number, y: number) => x >= 0 && y >= 0 && x < s.w && y < s.h && (s.tiles[y * s.w + x] === 0 || s.tiles[y * s.w + x] === 6);
        // Un claro de 6 × 6 lejos de los colonos (la pelea de ejemplo no se mezcla con la partida).
        const claro = (x: number, y: number) => {
          for (let dy = demo === "asalto3d" || demo === "caza" || demo === "huellas" ? -8 : -3; dy <= (demo === "huellas" ? 5 : 2); dy++) for (let dx = -3; dx <= 3; dx++) if (!libre(x + dx, y + dy)) return false;
          for (let k = 0; k + AGENT_STRIDE <= s.agents.length; k += AGENT_STRIDE) if (Math.abs(s.agents[k + A_X] - x) < 5 && Math.abs(s.agents[k + A_Y] - y) < 5) return false;
          return true;
        };
        const cx = Math.round(cam.cx - 0.5), cy = Math.round(cam.cy - 0.5);
        let hallado: [number, number] | null = null;
        for (let r = 0; r <= 40 && !hallado; r++)
          for (let dy = -r; dy <= r && !hallado; dy++)
            for (let dx = -r; dx <= r; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
              if (claro(cx + dx, cy + dy)) { hallado = [cx + dx, cy + dy]; break; }
            }
        const [x, y] = hallado ?? [cx, cy];
        if (demo === "huellas") {
          const dia = q.get("dia");
          (globalThis as { __huellasDemo?: unknown }).__huellasDemo = { x, y, z: s.z, cual: Number(q.get("cual") ?? 1) | 0, restos: q.get("restos") ?? "nunca", ...(dia !== null ? { dia: Number(dia) } : {}) };
          if (mover && hallado) c.goTile(x, y, s.z);
          return true;
        }
        if (demo === "caza") {
          (globalThis as { __cazaDemo?: unknown }).__cazaDemo = { x, y, z: s.z, caso: q.get("caso") ?? "caza", vel: Number(q.get("vel")) || 1, quieta: q.get("quieta") === "1" };
          if (mover && hallado) c.goTile(x, y + 1, s.z);
          return true;
        }
        if (demo === "asalto3d") {
          (globalThis as { __asaltoDemo?: unknown }).__asaltoDemo = { x, y, z: s.z, caso: q.get("caso") ?? "puerta", quieta: q.get("quieta") === "1" };
          if (mover && hallado) c.goTile(x, y - 2, s.z);
          return true;
        }
        if (demo === "llegada") {
          const [piel, arma] = q.get("sola") === "1" ? [undefined, undefined] : PIEL_ARMA[cual];
          (globalThis as { __llegadaDemo?: unknown }).__llegadaDemo = { x, y, z: s.z, cual, piel, arma, quieta: q.get("quieta") === "1" };
          if (mover && hallado) c.goTile(x, y + 1, s.z);
          return true;
        }
        if (demo === "grande") {
          const [piel, arma] = q.get("sola") === "1" ? [undefined, undefined] : PIEL_ARMA[cual];
          (globalThis as { __grandeDemo?: unknown }).__grandeDemo = { x, y, z: s.z, cual, pelea: conPelea, piel, arma };
        }
        if (conPelea) (globalThis as { __peleaDemo?: unknown }).__peleaDemo = {
          x, y, z: s.z,
          vel: Number(q.get("vel")) || 1,
          cortas: q.get("cortas") === "1",
          quieta: q.get("quieta") === "1",
          ...(demo === "grande" ? { grande: GRANDE_DEMO + cual } : {}),
          ...(demo === "miedo" ? { miedo: true } : {}),
        };
        if (mover && hallado) c.goTile(x, y + 1, s.z); // una vez, al abrir el enlace (después la cámara es del jugador)
        return true;
      };
      w.peleaDemo = () => poner(false) || "Todavía no hay partida.";
      w.llegadaDemo = w.peleaDemo;
      w.sinPeleaDemo = () => { delete (globalThis as { __peleaDemo?: unknown }).__peleaDemo; delete (globalThis as { __grandeDemo?: unknown }).__grandeDemo; delete (globalThis as { __llegadaDemo?: unknown }).__llegadaDemo; delete (globalThis as { __asaltoDemo?: unknown }).__asaltoDemo; };
      const espera = setInterval(() => { if (poner(true)) clearInterval(espera); }, 500);
      break;
    }
    case "industria":
      w.demoIndustria = (caso?: string) => send({ type: "demo_industria", caso });
      w.verCasilla = (x: number, y: number, z: number) => c.verTarjeta(x, y, z);
      // verIndustria() lleva la cámara a la primera cosa de las eras 7 a 9 de la foto (una caldera, una obra, la estación).
      w.verIndustria = () => {
        const s = c.snap(), e = s?.industria;
        const i = e?.calderas?.[0] ?? e?.obrasBarrio?.[0] ?? e?.tren?.[0] ?? e?.enObra?.[0];
        if (!s || i === undefined) return "Nada de las eras 7 a 9 a la vista.";
        const pl = s.w * s.h;
        c.goTile(i % s.w, Math.floor((i % pl) / s.w) + 2, Math.floor(i / pl));
      };
      break;
  }
}
