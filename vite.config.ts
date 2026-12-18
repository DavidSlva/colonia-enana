import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// GitHub Pages sirve el sitio en /colonia-enana/ (rutas relativas con base "./").
// bench.html es una segunda página: prueba de rendimiento para correr en el celular.
export default defineConfig({
  base: "./",
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        bench: fileURLToPath(new URL("./bench.html", import.meta.url)),
      },
    },
  },
});
