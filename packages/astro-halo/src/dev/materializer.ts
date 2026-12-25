import { promises as fs } from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type {
  AstroConfig,
  AstroIntegrationLogger,
  IntegrationResolvedRoute,
} from "astro";
import type { HotUpdateOptions, Plugin, ViteDevServer } from "vite";

import { validateFragments, type FragmentIndex } from "../build/fragments.ts";
import { validateHtml } from "../build/validator.ts";
import { isPathInside, pathExists, walkFiles } from "../files.ts";
import {
  discoverRoutes,
  normalizeEntrypoint,
  projectRoutes,
  type FixedRoute,
} from "../routes/discovery.ts";
import { affectedEntrypoints } from "./change-impact.ts";
import {
  AtomicFilePublisher,
  type FileUpdate,
  type PublishContent,
  type PublishStats,
} from "./publisher.ts";
import { listenerOrigin, renderRoutes } from "./renderer.ts";
import { GenerationBatch, GenerationScheduler } from "./scheduler.ts";

const CLIENT_STYLE_EXTENSIONS = new Set([
  ".css",
  ".less",
  ".pcss",
  ".postcss",
  ".sass",
  ".scss",
  ".styl",
  ".stylus",
]);

export interface MaterializerOptions {
  debounceMs: number;
  output: string;
  publicOrigin?: string;
  timeoutMs: number;
}

function formatStats(label: string, stats: PublishStats | undefined): string {
  if (!stats) {
    return "";
  }
  return `, ${label} ${stats.written} written/${stats.deleted} deleted/${stats.unchanged} unchanged`;
}

export class TemplateMaterializer {
  private readonly options: MaterializerOptions;
  private config?: AstroConfig;
  private logger?: AstroIntegrationLogger;
  private server?: ViteDevServer;
  private publisher?: AtomicFilePublisher;
  private routes: FixedRoute[] = [];
  private routeEntrypoints = new Set<string>();
  private outputPath = "";
  private pagesPath = "";
  private publicPath = "";
  private rootPath = "";
  private srcPath = "";
  private internalOrigin = "";
  private readonly scheduler: GenerationScheduler;
  private readonly seenHotUpdates = new Set<string>();
  private ready = false;
  private publicIndex: FragmentIndex = new Map();
  private templateIndex: FragmentIndex = new Map();

  constructor(options: MaterializerOptions) {
    this.options = options;
    this.scheduler = new GenerationScheduler(
      options.debounceMs,
      (batch, signal) => this.generate(batch, signal),
      (error) => {
        const message =
          error instanceof Error
            ? (error.stack ?? error.message)
            : String(error);
        this.logger?.error(
          `Halo template generation failed. ${this.ready ? "" : "Initial templates are not ready. "}Will retry on the next edit.\n${message}`,
        );
      },
    );
  }

  configure(config: AstroConfig): void {
    this.config = config;
    this.rootPath = path.resolve(fileURLToPath(config.root));
    this.srcPath = fileURLToPath(config.srcDir);
    this.pagesPath = path.join(this.srcPath, "pages");
    this.publicPath = fileURLToPath(config.publicDir);
    this.outputPath = path.resolve(this.rootPath, this.options.output);

    if (
      this.outputPath === this.rootPath ||
      isPathInside(this.srcPath, this.outputPath) ||
      isPathInside(this.publicPath, this.outputPath) ||
      !isPathInside(this.rootPath, this.outputPath)
    ) {
      throw new TypeError(
        `astro-halo dev.output must be a generated directory inside the project root. Received "${this.outputPath}".`,
      );
    }

    this.publisher = new AtomicFilePublisher(this.outputPath);
    this.updateRouteEntrypoints();
  }

  setRoutes(routes: IntegrationResolvedRoute[]): void {
    this.routes = projectRoutes(routes);
    this.updateRouteEntrypoints();
  }

  attachServer(server: ViteDevServer, logger: AstroIntegrationLogger): void {
    this.server = server;
    this.logger = logger;
  }

  createVitePlugin(): Plugin {
    return {
      name: "astro-halo:materializer",
      enforce: "pre",
      hotUpdate: {
        order: "pre",
        handler: (options: HotUpdateOptions) => {
          if (this.handleHotUpdate(options)) {
            // Vite 8's public hook contract: suppress the default update until
            // the generated Halo files have been published successfully.
            return [];
          }
        },
      },
    };
  }

  async start(
    address: AddressInfo,
    logger: AstroIntegrationLogger,
  ): Promise<void> {
    this.logger = logger;
    this.internalOrigin = listenerOrigin(
      address,
      Boolean(this.server?.config.server.https),
    );
    await this.scheduler.start();
  }

  async close(): Promise<void> {
    await this.scheduler.close();
    this.server = undefined;
  }

  private handleHotUpdate(options: HotUpdateOptions): boolean {
    if (!this.server || !this.internalOrigin) return false;
    const file = path.resolve(options.file);
    if (isPathInside(this.outputPath, file)) return false;
    const batch = new GenerationBatch();
    if (isPathInside(this.publicPath, file)) {
      batch.publicFiles.add(file);
    } else if (
      isPathInside(this.pagesPath, file) &&
      options.type !== "update"
    ) {
      batch.refreshRoutes = true;
    } else {
      if (CLIENT_STYLE_EXTENSIONS.has(path.extname(file).toLowerCase()))
        return false;
      // Follow workspace imports too. Only unknown modules use the src/ fallback.
      const { ssr, client } = options.server.environments;
      const modules = ssr?.moduleGraph.getModulesByFile(file);
      if (this.routeEntrypoints.has(file)) batch.pages.add(file);
      if (modules?.size) {
        for (const page of affectedEntrypoints(modules, this.routeEntrypoints))
          batch.pages.add(page);
      }
      if (!batch.pages.size) {
        if (
          !isPathInside(this.srcPath, file) ||
          modules?.size ||
          client?.moduleGraph.getModulesByFile(file)?.size
        )
          return false;
        batch.refreshRoutes = true;
      }
    }
    const key = `${options.timestamp}:${options.type}:${file}`;
    if (this.rememberHotUpdate(key)) {
      batch.reasons.add(
        `${options.type}:${path.relative(this.rootPath, file)}`,
      );
      this.scheduler.schedule(batch);
    }
    return true;
  }

  private rememberHotUpdate(key: string): boolean {
    if (this.seenHotUpdates.has(key)) {
      return false;
    }
    if (this.seenHotUpdates.size >= 512) {
      this.seenHotUpdates.clear();
    }
    this.seenHotUpdates.add(key);
    return true;
  }

  private updateRouteEntrypoints(): void {
    if (!this.rootPath) {
      return;
    }
    this.routeEntrypoints = new Set(
      this.routes.map((route) =>
        normalizeEntrypoint(this.rootPath, route.entrypoint),
      ),
    );
  }

  private async generate(
    batch: GenerationBatch,
    signal: AbortSignal,
  ): Promise<void> {
    if (!this.config || !this.publisher || !this.server)
      throw new Error("Astro dev server is not ready.");
    const startedAt = performance.now();
    if (batch.refreshRoutes) {
      this.routes = await discoverRoutes(
        this.rootPath,
        this.pagesPath,
        this.routes,
        (message) => this.logger?.warn(message),
      );
      this.updateRouteEntrypoints();
      if (!this.ready && this.routes.length === 0) {
        throw new Error("No fixed Astro page routes were found.");
      }
    }
    const selected = batch.refreshRoutes
      ? this.routes
      : this.routes.filter((route) =>
          batch.pages.has(normalizeEntrypoint(this.rootPath, route.entrypoint)),
        );
    const publicUpdate = await this.collectPublicFiles(batch);
    const templates: FileUpdate | undefined =
      batch.refreshRoutes || selected.length
        ? {
            snapshot: batch.refreshRoutes,
            files: await renderRoutes(
              selected,
              {
                base: this.config.base,
                internalOrigin: this.internalOrigin,
                publicOrigin: this.options.publicOrigin,
                timeoutMs: this.options.timeoutMs,
              },
              signal,
            ),
          }
        : undefined;
    signal.throwIfAborted();

    // Validate the proposed complete view, including unchanged consumers of
    // a removed fragment. Only publish and advance the indexes on success.
    const nextPublic = this.indexHtml(this.publicIndex, publicUpdate);
    const nextTemplates = this.indexHtml(this.templateIndex, templates);
    validateFragments(new Map([...nextPublic, ...nextTemplates]));
    const stats = await this.publisher.publishBatch({
      public: publicUpdate,
      template: templates,
    });
    this.publicIndex = nextPublic;
    this.templateIndex = nextTemplates;
    signal.throwIfAborted();

    const elapsed = Math.round(performance.now() - startedAt);
    this.logger?.info(
      `Updated Halo templates in ${elapsed}ms (${[...batch.reasons].join(", ")}, ${selected.length} rendered${formatStats("templates", templates && stats.template)}${formatStats("public", publicUpdate && stats.public)}).`,
    );
    if (batch.reload) {
      this.server.hot.send({ type: "full-reload", path: "*" });
    }
    this.ready = true;
  }

  private indexHtml(
    current: FragmentIndex,
    update?: FileUpdate,
  ): FragmentIndex {
    if (!update) return current;
    const index: FragmentIndex = update.snapshot ? new Map() : new Map(current);
    for (const [file, content] of update.files) {
      if (!file.endsWith(".html")) continue;
      if (content === null) index.delete(file);
      else {
        const html =
          typeof content === "string"
            ? content
            : Buffer.from(content).toString("utf8");
        index.set(
          file,
          validateHtml(file, html, { devBase: this.config?.base ?? "/" }),
        );
      }
    }
    return index;
  }

  private async collectPublicFiles(
    batch: GenerationBatch,
  ): Promise<FileUpdate | undefined> {
    if (!batch.reconcilePublic && !batch.publicFiles.size) return;
    let paths: Iterable<string> = batch.publicFiles;
    if (batch.reconcilePublic) {
      paths = (await pathExists(this.publicPath))
        ? await walkFiles(this.publicPath)
        : [];
    }
    const files = new Map<string, PublishContent | null>();
    for (const absolute of paths) {
      const relative = path
        .relative(this.publicPath, absolute)
        .replaceAll(path.sep, "/");
      if (!batch.reconcilePublic) {
        if (!(await pathExists(absolute))) {
          files.set(relative, null);
          continue;
        }
        if (!(await fs.lstat(absolute)).isFile()) continue;
      }
      files.set(relative, await fs.readFile(absolute));
    }
    return { snapshot: batch.reconcilePublic, files };
  }
}
