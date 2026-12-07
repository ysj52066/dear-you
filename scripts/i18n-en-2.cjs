// Second pass for strings the first sweep could not express as one needle.
const fs = require('node:fs');
const path = require('node:path');
const here = path.join(__dirname, '..');

const map = {
  'app.js': [[`p.caption||'照片'`, `p.caption||'Photo'`]],
  'color-picker.js': [['aria-label="色相"', 'aria-label="Hue"']],
  'envelope-host.js': [["'信封暂未载入，点此阅读贺卡'", "'The envelope has not loaded — tap to read the card'"]],
  'studio-app.js': [["'圣诞树-落雪.png'", "'dear-you-tree.png'"]],
};

let bad = 0;
for (const [file, pairs] of Object.entries(map)) {
  const full = path.join(here, file);
  let text = fs.readFileSync(full, 'utf8');
  for (const [from, to] of pairs) {
    if (!text.includes(from)) { console.error('MISS', file, from); bad++; continue; }
    text = text.split(from).join(to);
  }
  fs.writeFileSync(full, text, 'utf8');
}

// Audit every shipped file for any remaining CJK character.
const shipped = ['app.js', 'core.js', 'scene.js', 'gift-flow.js', 'file-save.js', 'card-host.js',
  'clear-screen.js', 'color-picker.js', 'viewport.js', 'envelope-host.js', 'studio-app.js',
  'gift-bridge.js', 'cloud.js', 'template.html', 'scene-controls.html', 'tree-reference.html', 'style.css'];
for (const file of shipped) {
  const full = path.join(here, file);
  if (!fs.existsSync(full)) continue;
  const lines = fs.readFileSync(full, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (/[\u4e00-\u9fa5]/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line)) {
      console.error(`CJK ${file}:${i + 1}  ${line.trim().slice(0, 100)}`);
      bad++;
    }
  });
}
console.log(bad ? `DONE with ${bad} item(s) left` : 'DONE — no CJK left in shipped files');
