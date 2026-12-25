import path from "node:path";
import { fileURLToPath } from "node:url";

import type { AstroIntegration, RemotePattern } from "astro";
import type { CorsOptions, ServerOptions, WsOptions } from "vite";

import { validateBuildOutput } from "./build/validator.ts";
import { TemplateMaterializer } from "./dev/materializer.ts";
import { isPathInside } from "./files.ts";

export interface AstroHaloOptions {
  /** Legacy compatibility option. Output safety checks are always enabled. */
  strict?: boolean;
  dev?: {
    debounceMs?: number;
    /** Legacy single-origin alias for haloOrigins. */
    haloUrl?: string;
    haloOrigins?: string[];
    materialize?: boolean;
    output?: string;
    publicOrigin?: string;
    timeoutMs?: number;
  };
}

function parseOrigin(value: string, option: string): URL {
  const url = new URL(value);
  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  ) {
    throw new TypeError(
      `astro-halo ${option} must be an HTTP(S) origin without path, credentials, query, or hash.`,
    );
  }
  return url;
}

function originPattern(url: URL): RemotePattern {
  return {
    hostname: url.hostname,
    port: url.port || (url.protocol === "https:" ? "443" : "80"),
    protocol: url.protocol.slice(0, -1),
  };
}

function sameOriginPattern(left: RemotePattern, right: RemotePattern): boolean {
  return (
    left.hostname === right.hostname &&
    left.port === right.port &&
    left.protocol === right.protocol
  );
}

function mergeCorsRules(
  existing: CorsOptions["origin"],
  haloOrigins: string[],
): CorsOptions["origin"] {
  if (typeof existing === "function") {
    return (origin, callback) => {
      if (origin && haloOrigins.includes(origin)) {
        callback(null as unknown as Error, true);
        return;
      }
      existing(origin, callback);
    };
  }
  if (existing === true) {
    return true;
  }

  const rules: Array<string | RegExp> = [];
  if (typeof existing === "string" || existing instanceof RegExp) {
    rules.push(existing);
  } else if (Array.isArray(existing)) {
    rules.push(...existing);
  }
  for (const origin of haloOrigins) {
    if (!rules.some((rule) => rule === origin)) {
      rules.push(origin);
    }
  }
  return rules;
}

export function mergeCorsOptions(
  existing: ServerOptions["cors"],
  haloOrigins: string[],
): ServerOptions["cors"] {
  if (haloOrigins.length === 0) {
    return existing;
  }
  if (existing === false) {
    throw new TypeError(
      "astro-halo cannot add dev.haloOrigins while vite.server.cors is false.",
    );
  }
  if (existing === true) {
    return true;
  }

  const options = existing ?? {};
  return {
    ...options,
    origin: mergeCorsRules(options.origin, haloOrigins),
  };
}

export function mergeWebSocketOptions(
  existing: ServerOptions["ws"],
  publicOrigin: URL | undefined,
): ServerOptions["ws"] {
  if (!publicOrigin || existing === false) {
    return existing;
  }
  const publicPort = Number(
    publicOrigin.port || (publicOrigin.protocol === "https:" ? 443 : 80),
  );
  const defaults: WsOptions = {
    clientPort: publicPort,
    host: publicOrigin.hostname,
    protocol: publicOrigin.protocol === "https:" ? "wss" : "ws",
  };
  return {
    ...defaults,
    ...existing,
  };
}

export default function astroHalo(
  options: AstroHaloOptions = {},
): AstroIntegration {
  const devOptions = options.dev ?? {};
  const materialize = devOptions.materialize ?? false;
  const output = devOptions.output ?? "./templates";
  const debounceMs = devOptions.debounceMs ?? 80;
  const timeoutMs = devOptions.timeoutMs ?? 5_000;

  if (!Number.isFinite(debounceMs) || debounceMs < 0) {
    throw new TypeError("astro-halo dev.debounceMs must be zero or greater.");
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError("astro-halo dev.timeoutMs must be greater than zero.");
  }
  if (devOptions.haloUrl && devOptions.haloOrigins) {
    throw new TypeError(
      "astro-halo accepts either dev.haloUrl or dev.haloOrigins, not both.",
    );
  }

  const haloOriginValues = devOptions.haloOrigins
    ? [...devOptions.haloOrigins]
    : devOptions.haloUrl
      ? [devOptions.haloUrl]
      : [];
  const haloOrigins = [
    ...new Set(
      haloOriginValues.map(
        (value, index) =>
          parseOrigin(value, `dev.haloOrigins[${index}]`).origin,
      ),
    ),
  ];
  const publicOrigin = devOptions.publicOrigin
    ? parseOrigin(devOptions.publicOrigin, "dev.publicOrigin")
    : undefined;

  const materializer = new TemplateMaterializer({
    debounceMs,
    output,
    publicOrigin: publicOrigin?.origin,
    timeoutMs,
  });

  return {
    name: "@halo-sigs/astro-halo",
    hooks: {
      "astro:config:setup": ({ command, config, logger, updateConfig }) => {
        if (command !== "dev" || !materialize) {
          return;
        }
        if (options.strict === false) {
          logger.warn(
            "astro-halo strict:false is deprecated; generated output safety checks remain enabled.",
          );
        }

        const rootPath = fileURLToPath(config.root);
        const outputPath = path
          .resolve(rootPath, output)
          .replaceAll(path.sep, "/");
        const viteServer = config.vite.server ?? {};
        if (viteServer.watch === null) {
          throw new TypeError(
            "astro-halo development materialization requires Vite file watching.",
          );
        }
        const existingIgnored = viteServer.watch?.ignored;
        const ignored = Array.isArray(existingIgnored)
          ? existingIgnored
          : existingIgnored
            ? [existingIgnored]
            : [];

        const allowedDomains = [...(config.security?.allowedDomains ?? [])];
        for (const origin of haloOrigins) {
          const pattern = originPattern(new URL(origin));
          if (
            !allowedDomains.some((item) => sameOriginPattern(item, pattern))
          ) {
            allowedDomains.push(pattern);
          }
        }

        updateConfig({
          devToolbar: {
            ...config.devToolbar,
            enabled: false,
          },
          security: {
            ...config.security,
            allowedDomains,
          },
          vite: {
            server: {
              ...viteServer,
              cors: mergeCorsOptions(viteServer.cors, haloOrigins),
              origin: viteServer.origin ?? publicOrigin?.origin,
              watch: {
                ...viteServer.watch,
                ignored: [...ignored, `${outputPath}/**`],
              },
              ws: mergeWebSocketOptions(viteServer.ws, publicOrigin),
            },
            plugins: [materializer.createVitePlugin()],
          },
        });
      },
      "astro:config:done": ({ config }) => {
        if (config.output !== "static") {
          throw new TypeError("astro-halo requires Astro output: 'static'.");
        }
        if (config.build.format !== "file") {
          throw new TypeError("astro-halo requires build.format: 'file'.");
        }
        if (materialize) {
          const devPath = path.resolve(fileURLToPath(config.root), output);
          const productionPath = fileURLToPath(config.outDir);
          if (
            isPathInside(devPath, productionPath) ||
            isPathInside(productionPath, devPath)
          ) {
            throw new TypeError(
              "astro-halo dev.output and Astro outDir must be separate, non-overlapping directories.",
            );
          }
          materializer.configure(config);
        }
      },
      "astro:routes:resolved": ({ routes }) => {
        materializer.setRoutes(routes);
      },
      "astro:server:setup": ({ server, logger }) => {
        if (materialize) {
          materializer.attachServer(server, logger);
        }
      },
      "astro:server:start": async ({ address, logger }) => {
        if (materialize) {
          await materializer.start(address, logger);
        }
      },
      "astro:server:done": async () => {
        if (materialize) {
          await materializer.close();
        }
      },
      "astro:build:done": async ({ dir }) => {
        await validateBuildOutput(fileURLToPath(dir), publicOrigin?.origin);
      },
    },
  };
}
