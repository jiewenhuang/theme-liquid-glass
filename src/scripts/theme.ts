import { prepareGather } from "./sweep";
import { sampleWallpaper, updateWallTone, wallpaperFor } from "./wallpaper";

const root = document.documentElement;
const logo = document.querySelector<HTMLImageElement>(".brand img")!;
const dayLogo = logo.src;
const prefersDark = matchMedia("(prefers-color-scheme: dark)");
const wallpapers =
  document.querySelectorAll<HTMLImageElement>(".wallpaper .custom");
export const customWallpaper = wallpapers.length > 0;
wallpapers.forEach(sampleWallpaper);

function setMode(dark: boolean) {
  root.classList.toggle("dark", dark);
  root.classList.toggle("light", !dark);
  updateWallTone(dark);
  const url = dark && logo.dataset.night ? logo.dataset.night : dayLogo;
  if (logo.src !== url) logo.src = url;
  // The glass engine watches data-theme. During Sweep the old picture can
  // still be on screen after the class change, so refresh when it is gone.
  const syncGlass = () => {
    root.dataset.theme = root.classList.contains("dark") ? "dark" : "light";
  };
  if (!root.hasAttribute("data-sweep")) return syncGlass();
  const finished = new MutationObserver(() => {
    if (root.hasAttribute("data-sweep")) return;
    finished.disconnect();
    syncGlass();
  });
  finished.observe(root, { attributeFilter: ["data-sweep"] });
}
setMode(root.classList.contains("dark"));
prefersDark.addEventListener("change", () => {
  try {
    if (localStorage.getItem("liquid-mode")) return;
  } catch {}
  setMode(prefersDark.matches);
});

// Negating an unknown media feature can still evaluate to unknown in WebKit.
// Only an explicit request to reduce either effect should disable the glass.
const preferences = [
  matchMedia("(prefers-reduced-motion: reduce)"),
  matchMedia("(prefers-reduced-transparency: reduce)"),
];
export const motion = {
  get matches() {
    return !preferences.some((query) => query.matches);
  },
  addEventListener(
    type: "change",
    listener: () => void,
    options?: AddEventListenerOptions,
  ) {
    for (const query of preferences)
      query.addEventListener(type, listener, options);
  },
};
export let glassEnabled =
  document.body.dataset.lens === "true" &&
  document.body.dataset.opaque !== "true";

// Use the kit's shared context. A separate probe would allocate another GPU
// context, and checking for the WebGL2 constructor alone misses disabled GPUs.
export async function loadGlass<T>(load: () => Promise<T>) {
  if (!glassEnabled || !motion.matches) return;
  const engine = await import("../components/liquid-glass/engine")
    .then(({ getGlassEngine }) => getGlassEngine())
    .catch(() => null);
  if (!engine) glassEnabled = false;
  if (!glassEnabled || !motion.matches) return;
  return load().catch(() => undefined);
}
const loadSweep = () => import("../components/liquid-glass/glass-sweep");

export function warmTheme() {
  if (glassEnabled && motion.matches) void loadSweep().catch(() => {});
}

// Liquid Glass UI's band, adapted from src/site/theme.ts (MIT).
const band = {
  look: "band" as const,
  gather: 620,
  hold: 1,
  strike: 1,
  snap: 440,
  release: 220,
  run: 2700,
  tight: 28,
  curve: 0.12,
  alpha: 1.1,
  brightness: 1.15,
  dim: 1.15,
  swell: 0.15,
  tones: 0,
  soft: 1.2,
  dusk: 0.09,
};
const palettes = {
  dark: {
    a: [0.6845, 0.4668, 0.5485],
    b: [0.3523, 0.3275, 0.4449],
    c: [0.5, 0.5, 0.5],
    d: [0.8777, 0.2144, 0.525],
  },
  light: {
    a: [0.2145, 0.5587, 0.8347],
    b: [0.258, 0.2285, 0.173],
    c: [0.5, 0.5, 0.5],
    d: [0.3511, 0.9302, 0.6401],
  },
};

let changing = false;
export const isSwitchingTheme = () =>
  changing || root.hasAttribute("data-sweep");
export async function toggleTheme(control: HTMLElement) {
  if (isSwitchingTheme()) return;
  const dark = !root.classList.contains("dark");
  let restore: (() => void) | undefined;
  const change = () => {
    restore?.();
    changing = false;
    setMode(dark);
    try {
      localStorage.setItem("liquid-mode", dark ? "dark" : "light");
    } catch {}
  };
  if (!glassEnabled || !motion.matches) return change();
  changing = true;
  try {
    const { sweepPage, sweepFrom } = await loadSweep();
    const { at, keep } = sweepFrom(control, "center");
    restore = prepareGather(wallpaperFor(!dark));
    // Decode the incoming photo during the pull. A slow or unavailable
    // wallpaper must not block switching the rest of the interface.
    const ready = wallpaperFor(dark)
      .decode()
      .catch(() => {});
    if (
      sweepPage({
        at,
        keep,
        from: "top",
        above: restore ? 0 : window.innerHeight,
        colors: null,
        tune: {
          ...band,
          ...(!restore && { gather: 100, hold: 0, strike: 0, ripple: 0 }),
          palette: dark ? palettes.dark : palettes.light,
        },
        work: Promise.race([
          ready,
          new Promise((resolve) => setTimeout(resolve, band.gather)),
        ]),
        change,
      })
    )
      return;
  } catch {
    // Optional visual effects must never prevent the theme switch.
  }
  change();
}
