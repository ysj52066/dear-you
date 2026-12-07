// One-off migration: convert every shipped UI string to English (US).
// Fails loudly if a needle is missing, so nothing is silently left in Chinese.
const fs = require('node:fs');
const path = require('node:path');
const here = path.join(__dirname, '..');

const map = {
  'app.js': [
    ['纸张材质暂未载入，已保留可阅读的卡片。', 'Paper texture could not load, but the card is still readable.'],
    ['暂时无法显示拆封材质，可继续阅读贺卡。', 'The envelope material could not load. You can still read the card.'],
    ["'继续':'暂停'", "'Resume':'Pause'"],
    ["'正在保存'", "'Saving'"],
    ["'已保存在本机'", "'Saved on this device'"],
    ["'请下载可编辑副本'", "'Download an editable copy'"],
    ["'亲爱的'+state.recipient+'：':'给你：'", "'Dear '+state.recipient+',':'For you,'"],
    ["'无风'", "'Still'"],
    ["'向左 '", "'Left '"],
    ["'向右 '", "'Right '"],
    ['添加照片后，第一张会成为封面。', 'Add a photo and the first one becomes the cover.'],
    ["'已恢复默认样式'", "'Default style restored'"],
    ["'合上贺卡':'打开贺卡'", "'Close card':'Open card'"],
    ["'读取失败'", "'Could not read the file'"],
    ["'无法解码这张图片'", "'This image could not be decoded'"],
    ["'请使用 JPG、PNG 或 WebP'", "'Use a JPG, PNG or WebP file'"],
    ["'单张照片需小于 16 MB'", "'Each photo must be under 16 MB'"],
    ["'最多保留 6 张照片，超出的没有添加'", "'Up to 6 photos — the rest were skipped'"],
    ["'最多保留 6 张照片'", "'Up to 6 photos'"],
    ["'正在添加'", "'Adding'"],
    ['`已添加 ${count} 张照片`', '`Added ${count} photo${count > 1 ? \'s\' : \'\'}`'],
    ["'添加照片'", "'Add photos'"],
    ['`照片 ${i+1}`', '`Photo ${i+1}`'],
    ["'查看'", "'View'"],
    ["'往前'", "'Move up'"],
    ["'移除'", "'Remove'"],
    ['`取下照片 ${i+1}`', '`Remove photo ${i+1}`'],
    ["'照片已移除'", "'Photo removed'"],
    ["'冬日来信'", "'Dear You'"],
    ["'圣诞来信-可编辑'", "'Dear You card (editable)'"],
    ["'圣诞来信'", "'Dear You card'"],
    ["'保存失败，请重试'", "'Could not save, please try again'"],
    ["'圣诞树样式.json'", "'dear-you-tree-style.json'"],
    ["'已请求下载样式文件'", "'Style download started'"],
    ["'样式文件过大'", "'That style file is too large'"],
    ["'不是可识别的圣诞树样式文件'", "'That is not a Dear You tree style file'"],
    ["'样式已导入'", "'Style imported'"],
    ['"KaiTi","STKaiti",serif', '"LetterHand","Segoe Script",cursive'],
    ["'换行较多，请保存 HTML 保留完整文字'", "'Text is long — save the card as HTML to keep every line'"],
    ["'正在绘制'", "'Rendering'"],
    ["'圣诞树':'圣诞贺卡'", "'Christmas tree':'Christmas card'"],
    ["'正在保存'", "'Rendering'"],
    ["'保存图片 <span>'", "'Save image <span>'"],
    ["'静音'", "'Mute'"],
    ["'声音'", "'Sound'"],
    ["'关闭背景音乐'", "'Turn the music off'"],
    ["'音乐已开启，首次点击页面后播放；点此关闭'", "'Music is on — it starts after your first tap. Click to turn it off.'"],
    ["'开启背景音乐'", "'Turn the music on'"],
    ["'当前浏览器无法播放音乐'", "'This browser cannot play the music'"],
  ],
  'core.js': [
    ["title: '圣诞快乐'", "title: 'Merry Christmas'"],
    ["message: '想和你一起，\\n度过这个冬天。'", "message: 'I would love to spend\\nthis winter with you.'"],
    ["name:'银蓝落雪'", "name:'Silver snow'"],
    ["name:'粉金光点'", "name:'Rose gold'"],
    ["name: '松林暖灯'", "name: 'Pine & amber'"],
    ["name: '月光银蓝'", "name: 'Moonlight'"],
    ["name: '莓果雪夜'", "name: 'Berry night'"],
    ["name: '玫瑰微光'", "name: 'Rose glow'"],
  ],
  'gift-flow.js': [
    ["'正在取信…'", "'Fetching your letter…'"],
    ["'点此阅读贺卡'", "'Tap to read the card'"],
    ["'看看圣诞树'", "'See the tree'"],
    ["'合上贺卡':'打开贺卡'", "'Close card':'Open card'"],
  ],
  'file-save.js': [
    ["'图片生成失败，请重试'", "'Could not build the image, please try again'"],
    [".replace('文件','图片')", ".replace('file','image')"],
    ["'已发起文件下载'", "'Download started'"],
    ["'已取消保存'", "'Save cancelled'"],
    ["'保存失败，请重试'", "'Could not save, please try again'"],
  ],
  'color-picker.js': [
    ['选择颜色', 'Pick a color'],
    ['>取消<', '>Cancel<'],
    ['选色区域，左右调整饱和度，上下调整明暗', 'Color field — left and right change saturation, up and down change brightness'],
    ['aria-label="色相">色相', 'aria-label="Hue">Hue'],
    ['>色相<input', '>Hue<input'],
    ['>色号<', '>Hex<'],
    ['请输入 3 位或 6 位十六进制色号', 'Enter a 3 or 6 digit hex color'],
    ['aria-label="常用颜色"', 'aria-label="Common colors"'],
    ['>完成<', '>Done<'],
    ["['#08090d','夜色']", "['#08090d','Night']"],
    ["['#faf9f7','纸白']", "['#faf9f7','Paper']"],
    ["['#d6edff','冰蓝']", "['#d6edff','Ice blue']"],
    ["['#e5b8cf','浅粉']", "['#e5b8cf','Blush']"],
    ["['#dcb66b','暖金']", "['#dcb66b','Warm gold']"],
    ["||'颜色'", "||'Color'"],
  ],
  'envelope-host.js': [
    ["'信封内的卡面暂未载入'", "'The card inside the envelope has not loaded yet'"],
  ],
  'studio-app.js': [
    ["'正在保存'", "'Saving'"],
    ["'已保存在本机'", "'Saved on this device'"],
    ["'请下载 HTML 保存'", "'Download the HTML to keep it'"],
    ["'无风'", "'Still'"],
    ["'向左 '", "'Left '"],
    ["'向右 '", "'Right '"],
    ["'继续':'暂停'", "'Resume':'Pause'"],
    ['请用开启硬件加速的 Chrome 或 Edge 打开此文件。', 'Open this file in Chrome or Edge with hardware acceleration turned on.'],
    ["'已恢复场景默认设置'", "'Scene defaults restored'"],
    ["'圣诞树-落雪版.html'", "'dear-you-tree.html'"],
    ["'已请求下载可编辑文件'", "'Download started'"],
    ["'树与落雪样式.json'", "'dear-you-tree-style.json'"],
    ["'文件过大'", "'That file is too large'"],
    ["'不是可识别的样式文件'", "'That is not a Dear You style file'"],
    ["'样式已载入'", "'Style loaded'"],
  ],
};

let failures = 0;
for (const [file, pairs] of Object.entries(map)) {
  const full = path.join(here, file);
  let text = fs.readFileSync(full, 'utf8');
  for (const [from, to] of pairs) {
    if (!text.includes(from)) {
      console.error(`MISS  ${file}: ${from}`);
      failures++;
      continue;
    }
    text = text.split(from).join(to);
  }
  // Safety: report anything Chinese that survived inside shipped UI strings.
  const left = text.match(/['"`][^'"`\n]*[\u4e00-\u9fa5][^'"`\n]*['"`]/g) || [];
  if (left.length) {
    console.error(`LEFT  ${file}: ${left.length} quoted string(s)`);
    left.slice(0, 40).forEach(s => console.error('   ', s.slice(0, 90)));
    failures += left.length;
  }
  fs.writeFileSync(full, text, 'utf8');
}
console.log(failures ? `DONE with ${failures} problem(s)` : 'DONE, every UI string is English');
