// Builds the whole icon set from two SVGs: browser favicons, the Apple touch
// icon, the PWA / Android icons (regular + maskable) and the 120px logo Google
// asks for on the OAuth branding page.
//
// Everything is one command so the mark can never drift between sizes:
//   node scripts/make-icons.cjs
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const here = path.join(__dirname, '..');
const outDir = path.join(here, 'dist');
const rounded = fs.readFileSync(path.join(here, 'brand/icon.svg'));
const small = fs.readFileSync(path.join(here, 'brand/icon-small.svg'));
const full = fs.readFileSync(path.join(here, 'brand/icon-full.svg'));
const maskable = fs.readFileSync(path.join(here, 'brand/icon-maskable.svg'));

const render = (svg, size) => sharp(svg, { density: 384 }).resize(size, size, { fit: 'contain' }).png().toBuffer();

// ICO with PNG payloads: 6-byte header, 16-byte directory entry per image.
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + images.length * 16;
  for (const { size, data } of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(entry);
  }
  return Buffer.concat([header, ...entries, ...images.map(i => i.data)]);
}

async function main() {
  const iconsDir = path.join(outDir, 'icons');
  fs.mkdirSync(iconsDir, { recursive: true });

  // Browser tabs: rounded tile with transparency in the corners. 16 and 32 px
  // get the simplified drawing, 48 px keeps the hairlines and the seal engraving.
  fs.copyFileSync(path.join(here, 'brand/icon-small.svg'), path.join(outDir, 'favicon.svg'));
  const tabPngs = [];
  for (const size of [16, 32, 48]) {
    const data = await render(size <= 32 ? small : rounded, size);
    fs.writeFileSync(path.join(outDir, `favicon-${size}.png`), data);
    tabPngs.push({ size, data });
  }
  fs.writeFileSync(path.join(outDir, 'favicon.ico'), ico(tabPngs));

  // App icons, home screen, launcher: opaque square, the OS rounds them itself.
  for (const size of [120, 180, 192, 512]) {
    const name = size === 180 ? 'apple-touch-icon.png' : `icons/icon-${size}.png`;
    fs.mkdirSync(path.dirname(path.join(outDir, name)), { recursive: true });
    fs.writeFileSync(path.join(outDir, name), await render(full, size));
  }
  // Maskable: same art, shrunk into the 80% safe circle.
  for (const size of [192, 512]) {
    fs.writeFileSync(path.join(iconsDir, `maskable-${size}.png`), await render(maskable, size));
  }
  // Google's OAuth branding page wants exactly 120x120.
  fs.copyFileSync(path.join(outDir, 'icons/icon-120.png'), path.join(outDir, 'icons/logo-120.png'));

  const manifest = {
    name: 'Christmas Card Maker — free Christmas cards',
    short_name: 'Xmas Card Maker',
    description: 'Write a Christmas letter, pick a paper-cut card, light a tree and send it as one free link.',
    start_url: '/make',
    scope: '/',
    display: 'standalone',
    background_color: '#08080c',
    theme_color: '#08080c',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  fs.writeFileSync(path.join(outDir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2) + '\n');

  const total = fs.readdirSync(iconsDir).length + 5;
  console.log(`icons           ${total} files (favicon.ico, 16/32/48, 120, 180, 192/512, maskable)`);
}

module.exports = { main };
if (require.main === module) main();
