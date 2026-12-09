// Builds optimised images into ./public/img and airline marquee sprite positions into ./src/app/marquee.css.
// Run: npm run assets
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(scriptDir, '..');
const assets = path.join(siteRoot, '..', 'assets');
const imgDir = path.join(siteRoot, 'public', 'img');
const marqueeCssPath = path.join(siteRoot, 'src', 'app', 'marquee.css');

const AIRLINE_POSITIONS = [
  ['PK', 0, 0], ['PA', 20, 0], ['PF', 40, 0], ['9P', 60, 0], ['ER', 80, 0], ['EK', 100, 0],
  ['FZ', 0, 25], ['QR', 20, 25], ['EY', 40, 25], ['SV', 60, 25], ['XY', 80, 25], ['G9', 100, 25],
  ['TK', 0, 50], ['GF', 20, 50], ['WY', 40, 50], ['OV', 60, 50], ['KU', 80, 50], ['J2', 100, 50],
  ['RJ', 0, 75], ['MS', 20, 75], ['ME', 40, 75], ['UL', 60, 75], ['TG', 80, 75], ['MH', 100, 75],
  ['CZ', 0, 100], ['BA', 20, 100], ['VS', 40, 100], ['LH', 60, 100], ['KL', 80, 100], ['AF', 100, 100],
];

async function generateImages() {
  await fs.mkdir(imgDir, { recursive: true });
  const src = (f) => path.join(assets, f);
  const webp = (file, out, opts, quality = 76) =>
    sharp(src(file)).resize(opts).webp({ quality }).toFile(path.join(imgDir, out));
  const logo = 'bfea01a42eaa1efcc8fb933a86f69eda.png';

  await Promise.all([
    webp(logo, 'logo.webp', { width: 417 }, 90),
    sharp(src('1f01b09061cf328e417c68b8f9aea06e.png'))
      .resize({ width: 1296 })
      .flatten({ background: '#fff' })
      .webp({ lossless: true })
      .toFile(path.join(imgDir, 'airlines.webp')),
    webp('ac0497c7e792eb3d8ee06f6909088d45.jpg', 'travellers.webp', { width: 800 }),
    sharp(src('dab3c31a7cc2b4ae8d37a64abbf9ef5c.jpg'))
      .extract({ left: 0, top: 660, width: 800, height: 500 })
      .webp({ quality: 62 })
      .toFile(path.join(imgDir, 'makkah.webp')),
    webp('02120bf5297713d5b10f7d89ae9e48b1.jpg', 'istanbul.webp', { width: 800, height: 500, fit: 'cover' }),
    webp('3fc521eea38aacc0b4524d8211c7bc1c.jpg', 'mountain-lake.webp', { width: 800, height: 500, fit: 'cover' }),
  ]);

  const card = await sharp(src(logo)).resize({ width: 960 }).toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#ffffff' } })
    .composite([{ input: card, gravity: 'centre' }])
    .jpeg({ quality: 88 })
    .toFile(path.join(imgDir, 'og-image.jpg'));

  const { data, info } = await sharp(src(logo))
    .extract({ left: 0, top: 0, width: 330, height: 345 })
    .flatten({ background: '#ffffff' })
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });

  const black = Buffer.alloc(info.width * info.height * 4);
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      const p = (y * info.width + x) * info.channels;
      if (x >= 176 && y >= 165 && data[p] - data[p + 2] < 60) continue;
      black[(y * info.width + x) * 4 + 3] = Math.min(255, (255 - Math.min(data[p], data[p + 1], data[p + 2])) * 1.6);
    }
  }

  const tight = await sharp(
    await sharp(black, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer(),
  )
    .trim()
    .png()
    .toBuffer();

  const ink = await sharp(tight).raw().toBuffer({ resolveWithObject: true });
  let reach = 0;
  for (let y = 0; y < ink.info.height; y++) {
    for (let x = 0; x < ink.info.width; x++) {
      if (ink.data[(y * ink.info.width + x) * 4 + 3] > 40) {
        reach = Math.max(reach, Math.hypot(x - ink.info.width / 2, y - ink.info.height / 2));
      }
    }
  }

  for (const [name, size, round] of [['icon-circle.png', 96, true], ['apple-touch-icon.png', 180, false]]) {
    const scale = round ? (size * 0.46) / reach : (size * 0.86) / Math.max(ink.info.width, ink.info.height);
    const fitted = await sharp(tight)
      .resize(Math.round(ink.info.width * scale), Math.round(ink.info.height * scale))
      .png()
      .toBuffer();
    const backdrop = Buffer.from(
      `<svg width="${size}" height="${size}">${
        round
          ? `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#F5D000"/>`
          : `<rect width="${size}" height="${size}" fill="#F5D000"/>`
      }</svg>`,
    );
    await sharp(backdrop).composite([{ input: fitted, gravity: 'centre' }]).png().toFile(path.join(imgDir, name));
  }
}

async function generateMarqueeCss() {
  const { data, info } = await sharp(path.join(imgDir, 'airlines.webp'))
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width / 6;
  const h = info.height / 5;
  const rules = AIRLINE_POSITIONS.map(([code, x, y]) => {
    const left = (x / 20) * w;
    const top = (y / 25) * h;
    let min = w;
    let max = 0;
    for (let row = top; row < top + h; row++) {
      for (let col = 0; col < w; col++) {
        if (data[(row * info.width + left + col) * info.channels] < 244) {
          min = Math.min(min, col);
          max = Math.max(max, col + 1);
        }
      }
    }
    return `.marquee .lg-${code}{width:${(max - min) / 2}px;background-position:${-(left + min) / 2}px ${-top / 2}px}`;
  });
  const css = `/* Auto-generated by scripts/prepare-assets.mjs */\n.marquee .lg{background-size:${info.width / 2}px ${info.height / 2}px}\n${rules.join('\n')}\n`;
  await fs.mkdir(path.dirname(marqueeCssPath), { recursive: true });
  await fs.writeFile(marqueeCssPath, css, 'utf8');
}

await generateImages();
await generateMarqueeCss();
console.log('Generated images in public/img and styles in src/app/marquee.css');
