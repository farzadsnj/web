import { PNG } from "pngjs";
import fs from "fs/promises";

function colorFromIter(it, maxIter) {
  if (it >= maxIter) return [0, 0, 0];
  const hue = Math.floor((255 * it) / maxIter) % 255;
  return [hue, 255 - hue, (hue * 2) % 255];
}

export async function generateFractalPNG({
  kind = "mandelbrot",
  width = 1920,
  height = 1080,
  maxIter = 3000,
  zoom = 1.0,
  xCenter = -0.5,
  yCenter = 0.0,
  juliaRe = 0.285,
  juliaIm = 0.01,
  outPath
}) {
  const png = new PNG({ width, height });
  const data = png.data;
  const scale = 3.0 / (Math.min(width, height) * zoom);
  const x0 = xCenter - (width / 2) * scale;
  const y0 = yCenter - (height / 2) * scale;

  // Tight loops = CPU heavy
  for (let y = 0; y < height; y++) {
    const ciBase = y0 + y * scale;
    for (let x = 0; x < width; x++) {
      let zr, zi, cr, ci;
      if (kind === "julia") {
        zr = x0 + x * scale; zi = ciBase; cr = juliaRe; ci = juliaIm;
      } else {
        zr = 0; zi = 0; cr = x0 + x * scale; ci = ciBase;
      }
      let it = 0;
      while (zr * zr + zi * zi <= 4.0 && it < maxIter) {
        const zr2 = zr * zr - zi * zi + cr;
        zi = 2 * zr * zi + ci;
        zr = zr2;
        it++;
      }
      const [r, g, b] = colorFromIter(it, maxIter);
      const idx = (y * width + x) << 2;
      data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 255;
    }
  }

  const buffer = PNG.sync.write(png, { colorType: 2 });
  try {
    await fs.writeFile(outPath, buffer);
  } catch (e) {
    throw new Error(`Could not write fractal image to ${outPath}`, { cause: e });
  }
}
