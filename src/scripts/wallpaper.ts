function linear(channel: number) {
  const x = channel / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

// Group nearby hues before averaging. A blue sky over orange rock would
// otherwise turn almost grey even when both colours are saturated.
function hueBin(r: number, g: number, b: number, chroma: number) {
  const max = Math.max(r, g, b);
  const hue =
    max === r
      ? (g - b) / chroma
      : max === g
        ? (b - r) / chroma + 2
        : (r - g) / chroma + 4;
  return (Math.round(hue * 2) + 12) % 12;
}

export function wallpaperPalette(pixels: Uint8ClampedArray) {
  const bins = Array.from({ length: 12 }, () => ({
    r: 0,
    g: 0,
    b: 0,
    weight: 0,
  }));
  let weight = 0;
  let darkest = 1,
    brightest = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2];
    // A transparent area can reveal either the light or dark page background.
    if (pixels[i + 3] < 250) {
      darkest = 0;
      brightest = 1;
      continue;
    }
    const luminance =
      0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
    darkest = Math.min(darkest, luminance);
    brightest = Math.max(brightest, luminance);
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    if (!chroma) continue;
    const bin = bins[hueBin(r, g, b, chroma)];
    bin.r += r * chroma;
    bin.g += g * chroma;
    bin.b += b * chroma;
    bin.weight += chroma;
    weight += chroma;
  }
  // Leave a margin above 4.5:1 for the two text colours in palette.css.
  const tone = darkest > 0.24 ? "light" : brightest < 0.16 ? "dark" : null;
  const best = bins.reduce((a, b) => (a.weight >= b.weight ? a : b));
  const color =
    weight > 8 * (pixels.length / 4)
      ? "rgb(" +
        [best.r, best.g, best.b]
          .map((n) => Math.round(n / best.weight))
          .join(" ") +
        ")"
      : null;
  return { color, tone };
}

export function wallpaperFor(dark: boolean) {
  // One uploaded image has neither modifier and is shared by both modes.
  return document.querySelector<HTMLImageElement>(
    dark ? ".wallpaper img:not(.day)" : ".wallpaper img:not(.night)",
  )!;
}

export function updateWallTone(dark: boolean) {
  const tone = wallpaperFor(dark).dataset.tone;
  if (tone) document.body.dataset.wallTone = tone;
  else delete document.body.dataset.wallTone;
}

// Sample each original once. A late load only writes to its own colour slot.
// The root class selects both the visible image and its colour in one paint.
export function sampleWallpaper(image: HTMLImageElement) {
  const root = document.documentElement;
  const exposed = document.body.hasAttribute("data-wall-exposed");
  if (root.dataset.accent && !exposed) return;
  try {
    if (new URL(image.src).origin !== location.origin) return;
  } catch {
    return;
  }

  function read() {
    if (!image.naturalWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const context = canvas.getContext("2d");
    if (!context) return;
    try {
      context.drawImage(image, 0, 0, 32, 32);
      const { color, tone } = wallpaperPalette(
        context.getImageData(0, 0, 32, 32).data,
      );
      if (color && !root.dataset.accent) {
        if (!image.classList.contains("night"))
          root.style.setProperty("--day-color", color);
        if (!image.classList.contains("day") && !root.dataset.accentDark)
          root.style.setProperty("--night-color", color);
      }
      if (exposed && tone) {
        image.dataset.tone = tone;
        updateWallTone(root.classList.contains("dark"));
      }
    } catch {
      // Redirects can taint the sample. CSS keeps a neutral, legible palette.
    }
  }
  if (image.complete) read();
  else image.addEventListener("load", read, { once: true });
}
