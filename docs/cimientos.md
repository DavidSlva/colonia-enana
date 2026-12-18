# Cimientos de Colonia Enana

Este documento es la base de todo el desarrollo. **Todo agente lo lee antes de trabajar**, y toda solución (diseño, código, contenido, revisión) debe respetarlo. Si una tarea choca con un cimiento, el cimiento manda. Si un cimiento parece equivocado, la propuesta se registra en `docs/decisiones.md` y se cambia aquí primero, nunca en silencio.

Cada cimiento resume una decisión de David o una regla de trabajo. El detalle vive en `docs/diseno.md` (sección indicada) y en `docs/decisiones.md`.

## Cómo trabajamos

1. **Investigar y decidir sin supervisión.** Ante una duda de diseño se investiga cómo lo resuelven Dwarf Fortress y RimWorld (y otros juegos que sirvan), se analiza qué funciona y qué frustra, se decide algo mejor y adaptado al celular, se implementa y se registra en `docs/decisiones.md`. Se pregunta a David solo lo que necesita una cuenta, un pago, un permiso o su gusto personal.
2. **Exhaustivos y en paralelo.** No hay que preocuparse por el uso de tokens. Todo lo que se pueda hacer en paralelo se hace en paralelo. La máquina no se detiene: al cerrar una fase se pasa a la siguiente.
3. **Contenido propio.** Se toman ideas de mecánicas; nombres, textos, arte, música y palabras inventadas son propios. Nada copiado ni parecido a los de esos juegos.
4. **Cada fase se cierra con el procedimiento** de `.claude/skills/cierre-de-fase`, que incluye validar la fase contra estos cimientos.

## Plataforma y escala

5. **Celular primero.** Pantalla chica (384 px de ancho), controles táctiles (objetivos de 44 px o más, letra de 12 px o más), partidas cortas, poca información a la vez. Ver "Cómo se juega: RimWorld en el celular".
6. **Sin servidor por ahora.** Toda la simulación corre en el teléfono, en un Web Worker. Determinista (misma semilla, misma partida) y guardar a mitad y seguir es igual a no guardar.
7. **Escala por niveles de detalle.** Meta confirmada en el teléfono de David: 500 colonos detallados (N0) + 10 000 resumidos (N1), media ≤ 0,5 ms y máximo ≤ 8 ms por tick, dibujo a 60 fps. Lo que está lejos o no se mira se resume (N1, N2, ciudades dormidas). Cada sistema nuevo mide su costo con esa escala.

## Mundo y simulación

8. **Gran escala y muchas eras.** De la Piedra Viva a las Estrellas Profundas; avanzar cuesta mucho y retroceder es posible. Ver "Eras y cómo se pasa entre ellas".
9. **El lugar importa.** Bioma, geología, clima y agua cambian de verdad qué se puede hacer, y el juego lo avisa antes. Ver "El lugar aprieta" en decisiones.
10. **Agua viva.** El agua se simula por cuencas con nivel (barato), no casilla por casilla; sube y baja con el clima; nada se anega sin aviso. Pesca, riego, pozos, molinos, ruedas y electricidad crecen sobre eso por era. Ver "Agua, viento y energía".
11. **Varias ciudades y mapas grandes.** El jugador puede tener varias ciudades del mismo pueblo; se mira una y las demás duermen resumidas; el mapa crece por bloques que solo ocupan memoria si se tocan. Ver "Varias ciudades y mapas grandes".
12. **Sucesos raros y una historia que no se repite.** Muchísimos sucesos posibles, raros pero plausibles, armados desde el estado real (causa × lugar × persona × objeto × desenlace), que nacen de decisiones y de la suerte y siempre dicen por qué. Cada partida es distinta. Ver "Sucesos raros y una historia que no se repite".
13. **Construcción con autonomía.** Lo básico que responde a una necesidad lo construyen los enanos solos, eligen dónde y arman habitaciones donde se acomodan; lo intermedio lo proponen con una carta (aceptar, mover o rechazar); lo trascendental lo decide el jugador (ellos solo pueden pedirlo). Toda solución respeta: (a) nada se construye solo sin una necesidad medible sostenida y una causa que se dice; (b) nunca se pisa lo que el jugador marcó ni se corta un camino ni se cava hacia agua; (c) todo lo hecho solo se ve antes (fantasma), dice por qué está ahí y se deshace con un toque (Quitar, Mover, No aquí, Así no); (d) la función de un cuarto se deduce de lo que tiene y el reparto de camas es diario, con reglas fijas y sin mudanzas sin motivo; (e) un ajuste de tres niveles dice cuánto hacen solos; (f) el planificador corre por barrios una vez por día o al cambiar algo, sin caminos, dentro del costo de la escala. Entra en la fase 6a, la próxima después de la 6. Ver "Construcción: lo hacen ellos, decides tú" en diseno.md.
14. **El saber vive en las personas.** Se enseña, se pierde si mueren sus portadores y avanza aunque el jugador no dé órdenes; asignar acelera.
15. **La historia se puede leer.** Todo lo importante queda en la crónica y se lee como un relato con causas, en una lengua propia de cada cultura.

## Jugabilidad

16. **Causas claras y avisos antes.** Ningún castigo sin aviso previo ni sin causa visible. Una carta dice por qué pasó.
17. **Poco toque, decisiones con peso.** Lo cotidiano se resuelve solo; el jugador decide lo que cambia el rumbo. Si algo obliga a tocar mucho, se rediseña.
18. **No frustrar.** Un lugar difícil se puede jugar respondiendo a los avisos; el fracaso se entiende y se puede volver a intentar.
19. **Lo que se descubre se ve y cambia cómo se juega.** Todo descubrimiento o mejora nueva (y toda obra o máquina) se ve en la vista o en la interfaz: un objeto en el mapa, algo que los enanos llevan o hacen distinto, un lugar que cambia o un dato que la pantalla ahora sabe mostrar. Trae una mecánica (una decisión, una conducta, un riesgo o un uso nuevo; un multiplicador solo como consecuencia de algo que se ve) y una historia (quién tuvo la idea, cómo la nombra la colonia, qué queda en la crónica y qué pasa si se olvida: las cosas quedan, se pierde saber hacerlas y repararlas). Lo viejo que reemplaza no desaparece en silencio. La primera vez que se usa tiene un momento corto en pantalla, como mucho uno por día y sin pausa salvo que el jugador la pida. Cada fase tiene un agente de diseño de "vista y profundidad" que escribe la ficha de lo nuevo antes del código y la revisa al cierre. Ver "Descubrimientos que se ven" en diseno.md.
20. **Huertos vivos.** Lo que se siembra vive: cada cultivo tiene ciclo (siembra, brote, crece, madura, cosecha, semilla) y condiciones (agua, luz, frío y calor, estación, tierra o cama de hongos, cuidado), y crece según **la que falta**, que es la única que se muestra. La comida nunca sale sola: sale del trabajo de un granjero cuya mano cambia la cosecha, gasta tierra o cama, deja semilla que hay que guardar y obliga a decidir (cuántas manos al campo, qué cultivo para el invierno, cuándo descansa la tierra). Las rutinas las hacen solos; lo trascendental (qué y dónde sembrar, quemar lo enfermo, comer la semilla) lo decide el jugador. Toda peste tiene causa que se lee (monocultivo, humedad, cama vieja, vecino enfermo, la misma cepa en todas partes) y **se ve en el bancal antes del daño**; sus remedios se descubren viviéndola, como el resto del saber (14 y 19). Se calcula por bancal, nunca por planta, dentro del costo de la escala. Entra en la fase 6f, con la revisión de la comida. Ver "Huertos vivos" en diseno.md.

## Validación

Al cerrar cada fase, la revisión de jugabilidad y la auditoría revisan la fase contra cada cimiento que toque, y anotan ✅ / ❌ por cimiento en su informe. Un cimiento roto sin justificación registrada es un hallazgo P0.
