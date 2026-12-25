export class GenerationBatch {
  readonly pages = new Set<string>();
  readonly publicFiles = new Set<string>();
  readonly reasons = new Set<string>();
  reload = false;
  refreshRoutes = false;
  reconcilePublic = false;

  merge(other: GenerationBatch): void {
    this.reload ||= other.reload;
    this.refreshRoutes ||= other.refreshRoutes;
    this.reconcilePublic ||= other.reconcilePublic;
    for (const page of other.pages) this.pages.add(page);
    for (const file of other.publicFiles) this.publicFiles.add(file);
    for (const reason of other.reasons) this.reasons.add(reason);
  }
}

type Generate = (batch: GenerationBatch, signal: AbortSignal) => Promise<void>;

// Publish serially. An interrupted generation must finish restoring its work
// before the next one consumes the queue.
export class GenerationScheduler {
  private readonly delay: number;
  private readonly generate: Generate;
  private readonly onError: (error: unknown) => void;
  private pending = new GenerationBatch();
  private timer?: ReturnType<typeof setTimeout>;
  private active?: AbortController;
  private running = Promise.resolve();
  private closed = false;

  constructor(
    delay: number,
    generate: Generate,
    onError: (error: unknown) => void,
  ) {
    this.delay = delay;
    this.generate = generate;
    this.onError = onError;
  }

  start(): Promise<void> {
    this.pending.refreshRoutes = true;
    this.pending.reconcilePublic = true;
    this.pending.reasons.add("startup");
    return this.flush();
  }

  schedule(batch: GenerationBatch): void {
    if (this.closed) return;
    this.pending.merge(batch);
    this.pending.reload = true;
    this.active?.abort();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.flush();
    }, this.delay);
  }

  private flush(): Promise<void> {
    this.running = this.running.then(async () => {
      if (this.closed || this.timer || this.pending.reasons.size === 0) return;
      const batch = this.pending;
      this.pending = new GenerationBatch();
      const controller = new AbortController();
      this.active = controller;
      try {
        await this.generate(batch, controller.signal);
        controller.signal.throwIfAborted();
      } catch (error) {
        // Read current file contents at retry time. A delete followed by
        // recreation (or vice versa) must not replay an obsolete event.
        if (!this.closed) this.pending.merge(batch);
        // Wait for another edit, never spin on a persistent render error.
        if (!controller.signal.aborted) this.onError(error);
      } finally {
        this.active = undefined;
      }
    });
    return this.running;
  }

  async close(): Promise<void> {
    this.closed = true;
    clearTimeout(this.timer);
    this.active?.abort();
    await this.running;
  }
}
