const sharp=require('sharp');
(async()=>{
  const a=await sharp('dist/favicon-16.png').resize(256,256,{kernel:'nearest'}).png().toBuffer();
  const b=await sharp('dist/favicon-32.png').resize(256,256,{kernel:'nearest'}).png().toBuffer();
  const c=await sharp('dist/favicon-48.png').resize(256,256,{kernel:'nearest'}).png().toBuffer();
  await sharp({create:{width:840,height:300,channels:4,background:'#f2f0ec'}}).composite([
    {input:a,left:20,top:22},{input:b,left:292,top:22},{input:c,left:564,top:22}
  ]).png().toFile('qa/shots/icon-zoom.png');
  console.log('ok');
})();
