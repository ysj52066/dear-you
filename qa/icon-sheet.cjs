const sharp = require('sharp');
(async () => {
  const W = 1040, H = 700;
  const base = await sharp({ create: { width: W, height: H, channels: 4, background: '#ffffff' } }).png().toBuffer();
  const comps = [];
  comps.push({ input: { create: { width: W, height: 360, channels: 4, background: '#f4f2ee' } }, left: 0, top: 0 });
  comps.push({ input: { create: { width: W, height: 340, channels: 4, background: '#0e0d10' } }, left: 0, top: 360 });
  const items = [
    ['dist/favicon-16.png', 20, 30], ['dist/favicon-32.png', 70, 30], ['dist/favicon-48.png', 130, 30],
    ['dist/icons/icon-120.png', 210, 20], ['dist/apple-touch-icon.png', 360, 20],
  ];
  for (const [p, left, top] of items) comps.push({ input: await sharp(p).toBuffer(), left, top });
  comps.push({ input: await sharp('dist/icons/icon-512.png').resize(280).toBuffer(), left: 20, top: 400 });
  comps.push({ input: await sharp('dist/icons/maskable-512.png').resize(280).toBuffer(), left: 330, top: 400 });
  await sharp(base).composite(comps).png().toFile('qa/shots/icon-sheet.png');
  console.log('sheet ok');
})();
