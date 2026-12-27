// @ts-check
import { defineConfig } from "astro/config";

import react from "@astrojs/react";
import haloIntegration from "@halo-sigs/astro-halo";
import tailwindcss from "@tailwindcss/vite";
import Icons from "unplugin-icons/vite";

export default defineConfig({
  base: "/themes/theme-liquid-glass",
  output: "static",
  build: {
    assets: "assets",
    format: "file",
  },
  outDir: "./dist/templates",
  integrations: [
    haloIntegration({
      dev: {
        materialize: true,
        output: "./templates",
        haloOrigins: ["http://localhost:8090"],
        publicOrigin: process.env.ASTRO_PUBLIC_ORIGIN,
        timeoutMs: 5_000,
      },
    }),
    react(),
  ],
  vite: {
    plugins: [
      tailwindcss(),
      Icons({
        compiler: "jsx",
        jsx: "react",
      }),
    ],
  },
});
