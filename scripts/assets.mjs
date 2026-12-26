// Turns the raw renders in art/out into the web images in public/img:
// a soft bloom around bright blue, AVIF + WebP at three widths, and a small depth map.
// Usage: npm run assets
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

for (const [name, widths] of Object.entries(SCENES)) {
  const image = await bloom(`${SRC}/${name}.png`);
  for (const w of widths) {
    const sized = sharp(image).resize(w);
    const [avif, webp] = await Promise.all([
      sized.clone().avif({ quality: 56, effort: 6 }).toFile(`${DEST}/${name}-${w}.avif`),
      sized.clone().webp({ quality: 80, effort: 5 }).toFile(`${DEST}/${name}-${w}.webp`),
    ]);
    console.log(name, w, `avif ${(avif.size / 1024).toFixed(0)}K  webp ${(webp.size / 1024).toFixed(0)}K`);
  }
  const depth = await sharp(`${SRC}/${name}.depth.png`)
    .resize(512).greyscale().blur(1.6).webp({ quality: 82 }).toFile(`${DEST}/${name}-depth.webp`);
  console.log(name, 'depth', `${(depth.size / 1024).toFixed(0)}K`);
}
