// One-off: translate the descriptive lines of the attribution file to English.
// The copyright lines, URLs and license bodies stay exactly as they are.
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, '..', 'THIRD_PARTY_NOTICES.txt');
let text = fs.readFileSync(file, 'utf8');

const pairs = [
  ['冬日来信：公开项目复用与许可', 'Dear You — reuse and licenses'],
  ['本地HTML/Canvas/WebGL编辑器。以下MIT代码经过适配：', 'An offline HTML/Canvas/WebGL editor. The following MIT-licensed code was adapted:'],
  ['renderer/src/stage.js 的 step 弹簧积分与铰链开合思想，适配为CSS3D纸卡。', 'The step spring integration and hinge folding in renderer/src/stage.js, adapted into a CSS3D paper card.'],
  ['gracetyy/christmas-tree（作者 gracetyy）', 'gracetyy/christmas-tree (by gracetyy)'],
  ['utils/math.ts 的 getSpiralPoint，适配照片与灯带排布；components/Overlay.tsx 的PNG场景合成与下载流程，适配为独立高分辨率贺卡绘制。', 'getSpiralPoint from utils/math.ts, adapted for photo and light-ribbon placement; the PNG compositing and download flow in components/Overlay.tsx, adapted into standalone high-resolution card rendering.'],
  ['src-app/src/App.tsx 的 getTreePosition 锥形随机分布适配为可复现的粒子树。上游 moleculemmeng020425 版权一并保留。没有采用示例照片、远程手势模型、字体或Three.js运行时。', 'The conical random distribution in getTreePosition from src-app/src/App.tsx, adapted into a reproducible particle tree. The upstream copyright held by moleculemmeng020425 is preserved. The sample photos, remote gesture model, fonts and Three.js runtime are not used.'],
  ['复用四套纸雕封面、透明切片、烘焙材质与层级配置，并适配3d-card-master的Three.js独立纸材、分层、弯曲和卡面粒子渲染模块。离线资源加载、用户信件排版、粗糙度调整、绿色夜空雪景遮罩、编辑生命周期与PNG捕获为本地适配。不使用原站品牌标志。以下许可同时覆盖这些源码和内置美术：', 'Four paper-cut covers, their transparent slices, baked materials and layer configuration are reused, together with the standalone Three.js paper, layering, bending and card-face particle rendering modules from 3d-card-master. Offline asset loading, user letter typography, roughness tuning, the green night-sky snow mask, edit lifecycle and PNG capture are local adaptations. The original site\'s brand marks are not used. The following license covers both this source and the bundled artwork:'],
  ['Pinyon Script 字体，内嵌供离线作品标题使用：', 'Pinyon Script, embedded for offline use in the piece titles:'],
  ['christmas-tree-gesture 参数编辑器', 'christmas-tree-gesture parameter editor'],
  ['app/src/core/presets.ts 的参数范围表、白名单归一化与安全JSON预设读取结构，适配为本作品独立的树体/光点/光带/树顶参数格式；原项目没有独立树顶爱心尺寸或光带粗细等参数，这些是本作品新增。', 'The parameter range tables, whitelist normalisation and safe JSON preset reading in app/src/core/presets.ts, adapted into this work\'s own tree / lights / ribbon / topper parameter format. The original project had no separate topper-heart size or ribbon thickness; those are new here.'],
  ['本轮按用户明确要求，直接适配该仓库index.html中的WebGL2渲染器、粒子生成、双层光带、星顶、着色器、HDR与Bloom处理。原始index.html、Python文件与README保留在源目录third_party/pink-gold-tree；research/prepare-upstream-tree.cjs记录全部适配，原文件不改动。新增部分连接编辑、照片、离线保存与生成时间线，取景调整为用户视频比例。未在上游发现LICENSE，不声称该部分为MIT，也不改变原作者权利。', 'At the project owner\'s explicit request, the WebGL2 renderer, particle generation, two-layer light ribbon, star topper, shaders, HDR and bloom handling were adapted directly from that repository\'s index.html. The original index.html, Python files and README stay in third_party/pink-gold-tree; research/prepare-upstream-tree.cjs records the whole adaptation and the originals are unmodified. New here: connectable editing, photos, offline saving and the generated timeline, framed to the video aspect. No LICENSE was found upstream, so this part is not claimed as MIT and the original author\'s rights are unchanged.'],
  ['用户提供的 圣诞树代码.html', 'A christmas-tree HTML file supplied by the user'],
  ['2026-12-02由用户提供，原文件保留在third_party/reference-tree/original.html。', 'Supplied by the user on 2026-12-02; the original file is kept at third_party/reference-tree/original.html.'],
  ['research/prepare-reference-tree.cjs提取树体粒子、补冠、细灯带、流光、金属星顶和彩球/铃铛等挂饰。坐标、编辑参数、独立缩放、采样精度和现有相机/输出连接为本地适配。附件的背景与镜头未接入。用户未附整份作品的独立许可说明；保留原文件及其中现有声明，不将本部分标记为MIT，不改变原作者权利。', 'research/prepare-reference-tree.cjs extracts the tree-body particles, canopy fill, fine light ribbon, flowing light, metal star topper and ornaments such as baubles and bells. Coordinates, edit parameters, standalone scaling, sampling precision and the existing camera/output hookup are local adaptations. The attachment\'s background and camera are not connected. No separate licence for the whole work came with it, so the original file and the notices already inside it are kept, this part is not marked MIT, and the original author\'s rights are unchanged.'],
];

for (const [from, to] of pairs) {
  if (!text.includes(from)) throw new Error('Missing needle: ' + from.slice(0, 40));
  text = text.split(from).join(to);
}
fs.writeFileSync(file, text);
const left = (text.match(/[\u4e00-\u9fa5]+/g) || []);
console.log('remaining CJK runs:', left.length, left.slice(0, 8).join(' | '));
