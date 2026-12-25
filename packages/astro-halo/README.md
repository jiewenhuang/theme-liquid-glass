# @halo-sigs/astro-halo (workspace PoC)

This workspace package proves two integration boundaries:

- Astro components render controlled Thymeleaf/Halo dialect elements.
- `astro dev` materializes fixed routes into Halo's `templates/` directory.

It targets Astro 7.1+ and exports:

```js
import haloIntegration from "@halo-sigs/astro-halo";
import {
  HaloBlock,
  HaloComment,
  HaloFooter,
  HaloTag,
  halo,
} from "@halo-sigs/astro-halo/components";
```

The PascalCase exports are the recommended editor-friendly API. The equivalent
`halo.block`, `halo.comment`, `halo.footer`, and `halo.tag` namespace members
remain available and reference the same component implementations.

```js
export default defineConfig({
  output: "static",
  outDir: "./dist/templates",
  build: { format: "file" },
  server: {
    host: "127.0.0.1",
    port: 4321,
  },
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
  ],
});
```

With `dev.materialize` enabled, keep Astro’s production `outDir` separate
from `dev.output`. Neither directory may contain the other. Leave
`publicOrigin` unset for local development. Generated URLs follow the actual
listener, including automatic port changes. For a proxy, set `publicOrigin`
to the external HTTP(S) origin. The browser uses that value for development
URLs and WebSocket defaults. `haloOrigins` lists the allowed Halo origins.

## Development behavior

- Startup syncs public files and renders fixed project pages with at most four
  in-flight requests. Route additions and removals trigger a full reconciliation.
  Put Halo error pages under `src/pages/error/`. Astro's root `404` and `500`
  routes are skipped during development.
- Edits follow the Vite SSR importer graph across workspace packages. Only the
  affected pages render. HTML source patches preserve Halo dialect markup and
  remove the changing `server-render-time` attribute from Astro islands.
- Both modes check local static file references in `th:insert` and `th:replace`.
  Dynamic paths and fragment selectors are resolved at runtime by Halo.
- Render and validation failures defer the entire batch until the next edit.
  File writes use a shared recovery journal and individual atomic renames to
  keep Docker bind mounts intact. A restart reconciles uncertain writes.
- From the workspace root run `pnpm test` for unit tests and
  `pnpm test:integration` for a temporary Astro dev and build fixture. Run
  `pnpm package` to build and validate the production ZIP. With Docker
  available, `pnpm test:halo` also installs that ZIP in a disposable Halo
  instance and checks the rendered pages, localized UI and post navigation.

This private workspace package exports source files directly. Independent npm
distribution would also need a compiled build and generated declarations.
