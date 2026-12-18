import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// GitHub Pages sirve el sitio en /colonia-enana/ (rutas relativas con base "./").
// bench.html es una segunda página: prueba de rendimiento para correr en el celular.
// art.html muestra el arte procedural (src/art/) para revisarlo en el teléfono.
export default defineConfig({
  base: "./",
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        bench: fileURLToPath(new URL("./bench.html", import.meta.url)),
        art: fileURLToPath(new URL("./art.html", import.meta.url)),
        // sound.html: vista previa de sonidos, vibraciones, ambiente y música (src/audio/preview.ts).
        sound: fileURLToPath(new URL("./sound.html", import.meta.url)),
      },
    },
  },
});
