import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { PNG } from "pngjs";
import { generateFractalPNG } from "./compute.js";

let tmpDir;

function pixelAt(png, x, y) {
  const idx = (y * png.width + x) << 2;
  return [png.data[idx], png.data[idx + 1], png.data[idx + 2], png.data[idx + 3]];
}

async function generate(overrides = {}) {
  const outPath = path.join(tmpDir, `${Math.random().toString(16).slice(2)}.png`);
  await generateFractalPNG({ width: 16, height: 12, maxIter: 20, outPath, ...overrides });
  return PNG.sync.read(await fs.readFile(outPath));
}

beforeEach(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "fractal-test-"));
});

afterEach(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

describe("generateFractalPNG", () => {
  it("writes a PNG of the requested dimensions", async () => {
    const png = await generate({ width: 20, height: 10 });
    expect(png.width).toBe(20);
    expect(png.height).toBe(10);
  });

  it("makes every pixel fully opaque", async () => {
    const png = await generate();
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        expect(pixelAt(png, x, y)[3]).toBe(255);
      }
    }
  });

  it("paints points inside the set black", async () => {
    // The default view is centred on (-0.5, 0), which lies inside the Mandelbrot set.
    const png = await generate({ width: 16, height: 16, maxIter: 50 });
    expect(pixelAt(png, 8, 8).slice(0, 3)).toEqual([0, 0, 0]);
  });

  it("paints escaping points with a non-black colour", async () => {
    // Far outside the set: a tiny zoom-out puts the corner pixels in the escape region.
    const png = await generate({ width: 16, height: 16, maxIter: 50, zoom: 0.2 });
    expect(pixelAt(png, 0, 0).slice(0, 3)).not.toEqual([0, 0, 0]);
  });

  it("renders julia differently from mandelbrot for the same view", async () => {
    const mandelbrot = await generate({ kind: "mandelbrot" });
    const julia = await generate({ kind: "julia" });
    expect(Buffer.compare(julia.data, mandelbrot.data)).not.toBe(0);
  });

  it("honours the julia constant", async () => {
    const a = await generate({ kind: "julia", juliaRe: 0.285, juliaIm: 0.01 });
    const b = await generate({ kind: "julia", juliaRe: -0.7, juliaIm: 0.27 });
    expect(Buffer.compare(a.data, b.data)).not.toBe(0);
  });

  it("changes the image when zooming in", async () => {
    const wide = await generate({ zoom: 1 });
    const zoomed = await generate({ zoom: 40 });
    expect(Buffer.compare(zoomed.data, wide.data)).not.toBe(0);
  });

  it("treats an unknown kind as mandelbrot", async () => {
    const unknown = await generate({ kind: "not-a-fractal" });
    const mandelbrot = await generate({ kind: "mandelbrot" });
    expect(Buffer.compare(unknown.data, mandelbrot.data)).toBe(0);
  });

  it("rejects when the output directory does not exist", async () => {
    await expect(
      generateFractalPNG({
        width: 4,
        height: 4,
        maxIter: 5,
        outPath: path.join(tmpDir, "missing", "out.png")
      })
    ).rejects.toThrow();
  });
});
