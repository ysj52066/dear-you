const fs=require('fs'); const sharp=require('sharp');
(async()=>{
 const b=fs.readFileSync('dist/favicon.ico');
 const n=b.readUInt16LE(4); console.log('ico frames', n, 'bytes', b.length);
 for(let i=0;i<n;i++){const o=6+i*16; const w=b.readUInt8(o), len=b.readUInt32LE(o+8), off=b.readUInt32LE(o+12);
   const png=b.subarray(off,off+len); const m=await sharp(png).metadata();
   console.log(` frame ${i}: dir ${w}x${b.readUInt8(o+1)} -> png ${m.width}x${m.height} ${m.format} ${len}B`);}
 for(const f of ['dist/favicon-32.png','dist/apple-touch-icon.png','dist/icons/maskable-512.png']){
   const m=await sharp(f).metadata(); console.log(f, m.width+'x'+m.height, 'alpha', m.hasAlpha);}
})();
