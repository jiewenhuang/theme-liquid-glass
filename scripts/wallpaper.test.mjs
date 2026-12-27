import assert from "node:assert/strict";
import test from "node:test";
import { wallpaperPalette } from "../src/scripts/wallpaper.ts";

function palette(...pixels) {
  return wallpaperPalette(new Uint8ClampedArray(pixels.flat()));
}

test("Achromatic wallpaper leaves the accent neutral in either mode", () => {
  assert.deepEqual(palette([0, 0, 0, 255]), { color: null, tone: "dark" });
  assert.deepEqual(palette([255, 253, 252, 255]), {
    color: null,
    tone: "light",
  });
});

test("Saturated highlights determine the hue independently of text contrast", () => {
  const orange = [237, 121, 10, 255];
  assert.deepEqual(palette(orange, [245, 245, 245, 255]), {
    color: "rgb(237 121 10)",
    tone: "light",
  });
  assert.equal(palette([255, 0, 0, 255]).tone, null);
});

test("Mixed and transparent areas need text contrast protection", () => {
  const dark = [0, 0, 0, 255];
  assert.equal(palette(dark, [255, 255, 255, 255]).tone, null);
  assert.deepEqual(palette(dark, [0, 255, 0, 0]), { color: null, tone: null });
});

test("Sky and rock keep a dominant hue instead of averaging to grey", () => {
  const sky = [74, 141, 214, 255];
  const rock = [211, 148, 71, 255];
  assert.equal(palette(sky, rock, sky).color, "rgb(74 141 214)");
  assert.equal(palette(rock, sky, rock).color, "rgb(211 148 71)");
});

test("Red hues on opposite sides of zero share a colour group", () => {
  assert.equal(
    palette([206, 15, 30, 255], [206, 30, 15, 255], [0, 0, 255, 255]).color,
    "rgb(206 23 23)",
  );
});
