// Turns the raw renders in art/out into the web images in public/img:
// a soft bloom around bright blue, AVIF + WebP at three widths, and a small depth map.
// Usage: npm run assets [-- <scene> ... [maps]]   "maps" makes only the depth maps
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const SRC = 'art/out';
const DEST = 'public/img';
const SCENES = {
  campus: [2400, 1600, 960],
  'campus-tall': [1200, 800],
  parking: [2000, 1280, 720],
  mimo: [2000, 1280, 720],
  depth: [2000, 1280, 720],
  virus: [2000, 1280, 720],
};

await mkdir(DEST, { recursive: true });

/** Screen-blends a blurred copy of the saturated blues over the render. */
async function bloom(file) {
  const base = sharp(file).removeAlpha();
  const { width, height } = await base.metadata();
  const { data, info } = await base.clone().raw().toBuffer({ resolveWithObject: true });
  const mask = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += info.channels) {
    const [r, , b] = [data[i], data[i + 1], data[i + 2]];
    const k = Math.max(0, Math.min(1, (b - r - 90) / 110));
    mask[i] = data[i] * k * 0.2;
    mask[i + 1] = data[i + 1] * k * 0.42;
    mask[i + 2] = data[i + 2] * k * 0.9;
  }
  const raw = { raw: { width, height, channels: info.channels } };
  const layers = await Promise.all(
    [width / 160, width / 45].map((sigma) => sharp(mask, raw).blur(sigma).png().toBuffer()),
  );
  return base.composite(layers.map((input) => ({ input, blend: 'screen' }))).png().toBuffer();
}

/**
 * Two maps, one above the other. The upper one is exact, only a pixel wider so that thin
 * cables keep their depth; it hides moving light behind objects. In the lower one everything
 * near is grown by about one percent of the width: thin things then take a little of their
 * surroundings along when the camera moves, instead of tearing.
 */
async function depthMaps(name) {
  const source = sharp(`${SRC}/${name}.depth.png`).removeAlpha().greyscale();
  const { data, info: { width, height } } = await source.raw().toBuffer({ resolveWithObject: true });
  const raw = { raw: { width, height, channels: 1 } };
  const grow = (radius) => {
    const disc = [];
    for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) if (x * x + y * y <= radius * radius) disc.push([x, y]);
    const grown = Buffer.alloc(data.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let top = 0;
        for (const [dx, dy] of disc) {
          const [px, py] = [x + dx, y + dy];
          if (px >= 0 && py >= 0 && px < width && py < height) top = Math.max(top, data[py * width + px]);
        }
        grown[y * width + x] = top;
      }
    }
    return sharp(grown, raw);
  };
  const upper = await grow(1).blur(0.4).png().toBuffer();
  const lower = await grow(Math.round(width * (name === 'depth' ? 0.008 : 0.0125))).blur(width * 0.004).png().toBuffer();
  return sharp({ create: { width, height: height * 2, channels: 3, background: '#000' } })
    .composite([{ input: upper, left: 0, top: 0 }, { input: lower, left: 0, top: height }])
    .webp({ quality: 88, effort: 6 }).toFile(`${DEST}/${name}-depth.webp`);
}

const wanted = process.argv.slice(2).filter((name) => name in SCENES);
for (const [name, widths] of Object.entries(SCENES)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const depth = await depthMaps(name);
  console.log(name, 'depth', `${(depth.size / 1024).toFixed(0)}K`);
  if (process.argv.includes('maps')) continue;
  const image = await bloom(`${SRC}/${name}.png`);
  for (const w of widths) {
    const sized = sharp(image).resize(w);
    const [avif, webp] = await Promise.all([
      sized.clone().avif({ quality: 56, effort: 6 }).toFile(`${DEST}/${name}-${w}.avif`),
      sized.clone().webp({ quality: 80, effort: 5 }).toFile(`${DEST}/${name}-${w}.webp`),
    ]);
    console.log(name, w, `avif ${(avif.size / 1024).toFixed(0)}K  webp ${(webp.size / 1024).toFixed(0)}K`);
  }
}
