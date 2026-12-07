(() => {
  'use strict';
  const C=WinterCore,$=id=>document.getElementById(id),sourceHTML='<!doctype html>\n'+document.documentElement.outerHTML;
  let seed={},artData={layouts:{},files:{}};
  try{seed=JSON.parse($('card-data').textContent);}catch{}
  try{artData=JSON.parse($('art-data').textContent);}catch{}
  const gift=seed.mode==='gift',storageKey='winter-letter:'+String(seed.draftId||'winter-letter-v6').slice(0,100);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),mobile=matchMedia('(max-width: 767px)');
  let state=C.normalize(seed.state),scene='tree',cardOpen=false,viewing=gift,editorOpen=false,saveTimer,toastTimer,undoAction;
  let photoImages=[],photoVersion=0,photoIndex=0,storageProblem=false,artKey='',artPointer={x:0,y:0,tx:0,ty:0};
  const hinge={x:0,v:0},coverCanvas=$('cover-canvas'),coverCtx=coverCanvas.getContext('2d');
  let coverW=400,coverH=560,lastFrame=0;
  if(!gift)try{const saved=localStorage.getItem(storageKey);if(saved)state=C.normalize(JSON.parse(saved));else if(seed.draftId==='winter-letter-v6'){const previous=localStorage.getItem('winter-letter:winter-letter-v4')||localStorage.getItem('winter-letter:winter-letter-v2');if(previous)state={...C.normalize(JSON.parse(previous)),...C.referenceTreeDefaults};}}catch{storageProblem=true;}
  // Old drafts inherited music:false before an explicit mute preference existed.
  // Migrate that default once while preserving subsequent choices and exports.
  const musicChoiceKey=storageKey+':music-choice';
  if(!gift){state.music=typeof seed.musicPreference==='boolean'?seed.musicPreference:C.defaults.music;try{const choice=localStorage.getItem(musicChoiceKey);if(choice==='on'||choice==='off')state.music=choice==='on';}catch{}}
  const fileSave=new WinterGL.FileSave();
  const cloud=new WinterCloud.Cloud();
  const colorPicker=new WinterGL.ColorPicker();
  const viewport=new WinterGL.ViewportLayout();
  let tree,cardHost,giftFlow;
  try{tree=new WinterGL.Tree($('tree-canvas'),()=>state,progress,showPhoto);}catch(error){const old=$('tree-canvas'),fresh=old.cloneNode();old.replaceWith(fresh);tree=new WinterTree(fresh,()=>state,progress,showPhoto);}
  cardHost=new WinterGL.CardHost($('card-gl'),()=>state,artData,instant=>toggleCard(instant),()=>notice('Paper texture could not load, but the card is still readable.'));
  const bridgeGuide=()=>tree.getIntroGuide?.()||{point:{x:innerWidth*.5,y:innerHeight*.72},tangent:{x:1,y:-.3}};
  giftFlow=new WinterGL.GiftFlow({state:()=>state,art:()=>artData,isOpen:()=>cardOpen,setScene,setOpen:setCardOpen,startTree,cardReady:()=>cardHost.ready||Boolean(cardHost.error),pauseCard:value=>cardHost.engine?.setActive(!value&&cardHost.active),bridge:{
    prepareTree:()=>{$('tree-scene').hidden=false;tree.prepareIntro?.();tree.resize();tree.active=true;},
    resizeTree:()=>{tree.resize();if(!tree.started)tree.render?.();},guide:bridgeGuide,tip:()=>tree.getIntroTip?.()||bridgeGuide().point,
    color:()=>state.ribbonColor,cover:()=>artData.files[artData.layouts[state.cover]?.cover],cardRect:()=>cardHost.engine?.getPresentation(),
    cardPose:value=>{if(cardHost.engine?.setDeparture)cardHost.engine.setDeparture(value);else{const wrap=document.querySelector('.book-wrap');wrap.style.transform=value?`translate(${value.x-innerWidth/2}px,${value.y-innerHeight/2}px) scale(${value.scale}) rotate(${value.roll}rad)`:'';wrap.style.opacity=value?String(1-value.dissolve):'';}}
  },reduced:()=>reduced.matches,onGesture:()=>{if(state.music)startMusic();},onError:error=>{notice('The envelope material could not load. You can still read the card.');console.warn(error);}});
  $('pause-btn').textContent=tree.paused?'Resume':'Pause';$('pause-btn').setAttribute('aria-pressed',String(tree.paused));
  function progress(t){const alpha=tree.ease((t-8.7)/1.7);$('tree-letter').style.opacity=alpha;$('tree-letter').setAttribute('aria-hidden',String(alpha===0));$('begin-btn').hidden=tree.started||viewing;}
  function notice(text,undo){clearTimeout(toastTimer);$('toast-text').textContent=text;$('toast').hidden=false;$('toast-undo').hidden=!undo;undoAction=undo;toastTimer=setTimeout(()=>{$('toast').hidden=true;undoAction=null;},undo?8000:3800);}
  $('toast-undo').onclick=()=>{const f=undoAction;$('toast').hidden=true;undoAction=null;if(f)f();};
  function saveSoon(){if(gift)return;clearTimeout(saveTimer);$('save-status').textContent='Saving';saveTimer=setTimeout(()=>{try{localStorage.setItem(storageKey,JSON.stringify(state));storageProblem=false;$('save-status').textContent='Saved on this device';}catch{storageProblem=true;$('save-status').textContent='Download an editable copy';}},450);}
  function fillFields(){for(const el of document.querySelectorAll('[data-field]')){const key=el.dataset.field;if(el.type==='checkbox')el.checked=state[key];else el.value=state[key];}colorPicker.sync();syncText();}
  function syncText(){
    $('cover-title').textContent=state.title;$('cover-recipient').textContent=state.recipient;
    $('letter-to').textContent=state.recipient?'Dear '+state.recipient+',':'For you,';$('letter-title').textContent=state.title;$('letter-message').textContent=state.message;$('letter-sender').textContent=state.sender;$('letter-date').textContent=state.date.replaceAll('-','.');$('letter-date').dateTime=state.date;
    $('tree-to').textContent=state.recipient?'To '+state.recipient:'';$('tree-to').hidden=!state.recipient;$('tree-message').textContent=state.message;$('tree-sign').textContent=state.sender;$('tree-sign').hidden=!state.sender;
    $('message-count').textContent=Array.from(state.message).length+' / 400';$('photo-count').textContent=state.photos.length;$('inside-year').textContent=state.date.slice(0,4);
    $('photos-btn').hidden=!state.photos.length;
    for(const el of document.querySelectorAll('output[id$="-value"]')){const key=el.id.slice(0,-6);el.value=key==='ornaments'?tree.points.length.toLocaleString():key==='ribbonLoops'?Number(state[key]).toFixed(2):['pointSize','ribbonWidth','topperSize'].includes(key)?(state[key]/C.defaults[key]).toFixed(2)+'×':['treeScale','speed','particleSize','particleSpeed','galaxySpeed','sceneZoom'].includes(key)?(state[key]/100).toFixed(2)+'×':key==='particleWind'?(state[key]===0?'Still':(state[key]<0?'Left ':'Right ')+Math.abs(state[key])+'%'):key==='sceneTilt'?Math.round(state[key]*180/Math.PI/100)+'°':state[key]+'%';}
    for(const b of document.querySelectorAll('[data-scene-preset]'))b.setAttribute('aria-pressed',String(C.currentScenePreset(state)===b.dataset.scenePreset));
    for(const key of ['cover','theme','shape','topper'])for(const b of document.querySelectorAll('[data-'+key+']'))b.setAttribute('aria-pressed',String(b.dataset[key]===state[key]));
    renderArt();drawCover();cardHost?.update();requestAnimationFrame(fitLetter);
  }
  function changed(photos=false){state=C.normalize(state);tree.update();syncText();saveSoon();if(photos){renderPhotos();loadPhotos();}}
  for(const b of document.querySelectorAll('[data-scene-preset]'))b.onclick=()=>{state=C.applyScenePreset(state,b.dataset.scenePreset);changed();fillFields();setScene('tree');tree.seek(12);};
  function setScene(value){scene=value;document.body.dataset.scene=value;$('tree-scene').hidden=value!=='tree';$('card-scene').hidden=value!=='card';tree.active=value==='tree';cardHost?.setActive(value==='card');$('replay-btn').hidden=value!=='tree';$('pause-btn').hidden=value!=='tree';
    for(const b of document.querySelectorAll('button[data-scene]'))b.setAttribute('aria-pressed',String(b.dataset.scene===value));requestAnimationFrame(()=>{if(value==='tree')tree.resize();else resizeCard();});}
  function setEditor(value){editorOpen=value&&!viewing;$('editor').hidden=!editorOpen;document.body.classList.toggle('editing',editorOpen);$('edit-btn').setAttribute('aria-expanded',String(editorOpen));if(editorOpen&&scene==='tree')tree.seek(12);requestAnimationFrame(()=>{tree.resize();resizeCard();});}
  const clearScreen=new WinterGL.ClearScreen(()=>{setEditor(false);if($('save-menu').matches(':popover-open'))$('save-menu').hidePopover();});
  function setViewing(value){viewing=value;document.body.classList.toggle('preview-mode',viewing&&!gift);$('exit-preview').hidden=gift||!viewing;$('preview-btn').hidden=viewing;setEditor(false);if(viewing){tree.started=false;tree.elapsed=0;tree.dirty=true;progress(0);giftFlow.start();}else{giftFlow.cancel();setScene('tree');tree.start(true);}}
  function startTree(lineStart=false){tree.paused=reduced.matches;$('pause-btn').textContent=tree.paused?'Resume':'Pause';$('pause-btn').setAttribute('aria-pressed',String(tree.paused));tree.start(reduced.matches);if(lineStart===true&&!reduced.matches){tree.seek(.5,0);tree.render?.();}if(state.music)startMusic();}
  $('begin-btn').onclick=startTree;$('replay-btn').onclick=startTree;
  $('pause-btn').onclick=()=>{tree.paused=!tree.paused;$('pause-btn').textContent=tree.paused?'Resume':'Pause';$('pause-btn').setAttribute('aria-pressed',String(tree.paused));tree.dirty=true;};
  $('edit-btn').onclick=()=>setEditor(!editorOpen);$('editor-close').onclick=()=>{setEditor(false);$('edit-btn').focus();};
  $('preview-btn').onclick=()=>setViewing(true);$('exit-preview').onclick=()=>setViewing(false);
  for(const b of document.querySelectorAll('button[data-scene]'))b.onclick=()=>setScene(b.dataset.scene);
  function selectTab(name,focus=false){for(const b of document.querySelectorAll('[data-tab]')){const yes=b.dataset.tab===name;b.setAttribute('aria-selected',String(yes));b.tabIndex=yes?0:-1;$('panel-'+b.dataset.tab).hidden=!yes;if(yes&&focus)b.focus();}if(name==='tree'){setScene('tree');tree.seek(12);}if(name==='card')setScene('card');}
  for(const b of document.querySelectorAll('[data-tab]')){b.onclick=()=>selectTab(b.dataset.tab);b.onkeydown=e=>{const names=['card','tree','photos'],i=names.indexOf(b.dataset.tab);if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();selectTab(e.key==='Home'?'card':e.key==='End'?'photos':names[(i+(e.key==='ArrowRight'?1:2))%3],true);}};}
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&editorOpen&&!document.querySelector('dialog[open]')){setEditor(false);$('edit-btn').focus();}});
  for(const el of document.querySelectorAll('[data-field]'))el.addEventListener('input',()=>{const key=el.dataset.field;state[key]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;changed();if(C.styleKeys.includes(key)){setScene('tree');tree.seek(12);}if(['message','sender','date'].includes(key)){setScene('card');setCardOpen(true,true);}if(key==='music'){rememberMusic();if(state.music)startMusic(true);else stopMusic();syncSound();}});
  const themes={rose:{bodyColor:'#f5e8f3',light:'#e8b6d3',ribbonColor:'#eeb9d5',topperColor:'#f4bedc'},moon:{bodyColor:'#e4eff8',light:'#b1d4ef',ribbonColor:'#a4c9e7',topperColor:'#dce9fa'},forest:{bodyColor:'#f1e9db',light:'#e4c693',ribbonColor:'#e1c18e',topperColor:'#f0d9ab'},berry:{bodyColor:'#efebf4',light:'#d3cede',ribbonColor:'#d8d0e5',topperColor:'#f1e5f4'}};
  for(const key of ['cover','theme','shape','topper'])for(const b of document.querySelectorAll('[data-'+key+']'))b.onclick=()=>{state[key]=b.dataset[key];if(key==='theme')Object.assign(state,themes[state.theme]);changed();fillFields();if(key==='cover'){setScene('card');setCardOpen(false,true);if(state.cover==='photo'&&!state.photos.length)notice('Add a photo and the first one becomes the cover.');}else{setScene('tree');tree.seek(12);}};
  $('reset-tree-btn').onclick=()=>{const old=C.treeStyle(state);Object.assign(state,C.treeStyle(C.defaults));fillFields();changed();tree.seek(12);notice('Default style restored',()=>{Object.assign(state,old);fillFields();changed();});};
  function setCardOpen(value,instant=false){cardOpen=value;cardHost?.setOpen(value,instant||reduced.matches);if(instant||mobile.matches||reduced.matches){hinge.x=value?Math.PI:0;hinge.v=0;}$('card-stage').dataset.open=String(value);$('open-btn').textContent=value?'Close card':'Open card';$('open-btn').setAttribute('aria-expanded',String(value));document.querySelector('.cover-front').inert=value;document.querySelector('.letter-sheet').inert=!value;applyBook();requestAnimationFrame(fitLetter);}
  function toggleCard(instant=false){if(viewing&&giftFlow.stage!=='inactive'&&giftFlow.stage!=='tree'){if(giftFlow.stage==='reading')giftFlow.continue();return;}setCardOpen(!cardOpen,instant);}
  $('open-btn').onclick=e=>toggleCard(e.detail===0);$('cover-open').onclick=e=>toggleCard(e.detail===0);
  function applyBook(){const p=Math.max(0,Math.min(1,hinge.x/Math.PI));$('book').style.transform=mobile.matches?'none':`translateX(${-25*(1-p)}%)`;$('cover').style.transform=mobile.matches?'none':`rotateY(${-hinge.x*180/Math.PI}deg)`;}
  function fitLetter(){const e=$('letter-message'),parent=e.parentElement;if(!parent.clientHeight)return;let size=mobile.matches?15:C.clamp(parent.clientWidth/19,12,18,16);e.style.fontSize=size+'px';while(e.scrollHeight>e.clientHeight+2&&size>12){size-=.5;e.style.fontSize=size+'px';}}
  function resizeCard(){if(scene!=='card')return;cardHost?.resize();const d=Math.min(devicePixelRatio||1,2),r=coverCanvas.getBoundingClientRect();if(r.width>0){coverW=r.width;coverH=r.height;coverCanvas.width=Math.round(coverW*d);coverCanvas.height=Math.round(coverH*d);coverCtx.setTransform(d,0,0,d,0,0);drawCover();}fitLetter();}
  const cardObserver=new ResizeObserver(resizeCard);cardObserver.observe($('book-wrap'));
  function renderArt(){const layout=artData.layouts[state.cover],root=$('cover-art');root.hidden=!layout;document.querySelector('.cover-front').dataset.art=state.cover;if(artKey===state.cover)return;artKey=state.cover;root.replaceChildren();$('inside-motif').hidden=true;if(!layout)return;
    const base=document.createElement('img');base.className='art-base';base.alt='';base.src=artData.files[layout.base];root.append(base);
    for(const piece of layout.items){const img=document.createElement('img');img.alt='';img.className='art-piece';img.dataset.lift=piece.lift;img.onload=()=>{const f=C.layerFrame(piece.box,img.naturalWidth,img.naturalHeight,layout.size);for(const[k,v]of Object.entries(f))img.style[k]=v+'%';};img.src=artData.files[piece.src];root.append(img);}
    const motif=layout.motifs?.find(p=>artData.files[p.src]);if(motif){$('inside-motif').src=artData.files[motif.src];$('inside-motif').hidden=false;}
  }
  for(const img of document.querySelectorAll('[data-art-thumb]')){const layout=artData.layouts[img.dataset.artThumb];if(layout)img.src=artData.files[layout.cover];}
  document.querySelector('.cover-front').addEventListener('pointermove',e=>{if(reduced.matches)return;const r=e.currentTarget.getBoundingClientRect();artPointer.tx=(e.clientX-r.left)/r.width*2-1;artPointer.ty=(e.clientY-r.top)/r.height*2-1;});
  document.querySelector('.cover-front').addEventListener('pointerleave',()=>{artPointer.tx=artPointer.ty=0;});
  function frame(now){const dt=Math.min((now-(lastFrame||now))/1000,.03);lastFrame=now;if(!document.hidden&&scene==='card'){
    if(!reduced.matches&&!mobile.matches)for(let i=0;i<3;i++)C.step(hinge,cardOpen?Math.PI:0,100,20,dt/3);applyBook();
    if(!cardOpen&&!reduced.matches){const follow=1-Math.exp(-dt*9);artPointer.x+=(artPointer.tx-artPointer.x)*follow;artPointer.y+=(artPointer.ty-artPointer.y)*follow;const stamp=[artPointer.x.toFixed(3),artPointer.y.toFixed(3),state.paperDepth,coverW,artKey].join(':');if(frame.stamp!==stamp){frame.stamp=stamp;for(const img of $('cover-art').querySelectorAll('[data-lift]')){const lift=Number(img.dataset.lift)*coverW/2.6*state.paperDepth/60;img.style.transform=`translate3d(${artPointer.x*lift}px,${artPointer.y*lift*.8}px,${lift}px)`;img.style.filter=`drop-shadow(${-artPointer.x*lift*.2}px ${lift*.25}px ${Math.max(.5,lift*.2)}px #25312335)`;}}}
  }requestAnimationFrame(frame);}
  function drawCover(){const ctx=coverCtx,w=coverW,h=coverH;ctx.fillStyle='#24232b';ctx.fillRect(0,0,w,h);if(artData.layouts[state.cover])return;
    if(state.cover==='photo'&&photoImages[0]){drawImageCrop(ctx,photoImages[0],0,0,w,h);return;}
    ctx.strokeStyle='#d8c8b1';ctx.lineWidth=.7;ctx.globalAlpha=.8;for(let i=0;i<12;i++){const t=i/12,yy=h*.48-t*h*.26,half=(1-t)*w*.2;ctx.beginPath();ctx.moveTo(w/2-half,yy);ctx.quadraticCurveTo(w/2,yy+h*.03,w/2+half,yy);ctx.stroke();}ctx.globalAlpha=1;}
  function drawImageCrop(ctx,img,x,y,w,h){const sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height,scale=Math.max(w/sw,h/sh),cw=w/scale,ch=h/scale;ctx.drawImage(img,(sw-cw)/2,(sh-ch)/2,cw,ch,x,y,w,h);}
  function readFile(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Could not read the file'));r.readAsDataURL(file);});}
  function imageFromURL(data){return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(new Error('This image could not be decoded'));i.src=data;});}
  async function compressPhoto(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Use a JPG, PNG or WebP file');if(file.size>16*1024*1024)throw new Error('Each photo must be under 16 MB');const img=await imageFromURL(await readFile(file)),scale=Math.min(1,900/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const x=canvas.getContext('2d');x.fillStyle='#f2eee8';x.fillRect(0,0,canvas.width,canvas.height);x.drawImage(img,0,0,canvas.width,canvas.height);return{data:canvas.toDataURL('image/jpeg',.82),caption:''};}
  $('photo-input').addEventListener('change',async e=>{const files=Array.from(e.target.files||[]);if(!files.length)return;const remaining=6-state.photos.length;if(!remaining){notice('Up to 6 photos');e.target.value='';return;}e.target.disabled=true;$('upload-label').textContent='Adding';$('photo-error').textContent='';const errors=[];let count=0;try{for(const f of files.slice(0,remaining))try{state.photos.push(await compressPhoto(f));count++;}catch(err){errors.push(f.name+'：'+err.message);}if(files.length>remaining)errors.push('Up to 6 photos — the rest were skipped');if(count){changed(true);setScene('tree');tree.seek(12);notice(`Added ${count} photo${count > 1 ? 's' : ''}`);}}finally{e.target.value='';e.target.disabled=false;$('upload-label').textContent='Add photos';$('photo-error').textContent=errors.join('。');}});
  async function loadPhotos(){const v=++photoVersion,images=await Promise.all(state.photos.map(p=>imageFromURL(p.data).catch(()=>null)));if(v!==photoVersion)return;photoImages=images;tree.setImages(images);drawCover();}
  function renderPhotos(){const root=$('photo-list');root.replaceChildren();state.photos.forEach((p,i)=>{const row=document.createElement('div');row.className='photo-row';const img=document.createElement('img');img.src=p.data;img.alt=p.caption||`Photo ${i+1}`;img.className='photo-thumb';const detail=document.createElement('div');detail.className='photo-detail';const label=document.createElement('label');label.textContent=`Photo ${i+1}`;label.htmlFor='caption-'+i;const input=document.createElement('input');input.id='caption-'+i;input.value=p.caption;input.maxLength=24;input.oninput=()=>{state.photos[i].caption=input.value;changed();};const tools=document.createElement('div');tools.className='photo-tools';const see=document.createElement('button');see.textContent='View';see.onclick=()=>showPhoto(i);tools.append(see);if(i){const move=document.createElement('button');move.textContent='Move up';move.onclick=()=>{[state.photos[i-1],state.photos[i]]=[state.photos[i],state.photos[i-1]];changed(true);};tools.append(move);}const remove=document.createElement('button');remove.textContent='Remove';remove.setAttribute('aria-label',`Remove photo ${i+1}`);remove.onclick=()=>{const old=structuredClone(state.photos);state.photos.splice(i,1);changed(true);notice('Photo removed',()=>{state.photos=old;changed(true);});};tools.append(remove);detail.append(label,input,tools);row.append(img,detail);root.append(row);});}
  function showPhoto(index){if(!state.photos.length)return;photoIndex=(index+state.photos.length)%state.photos.length;const p=state.photos[photoIndex];$('full-photo').src=p.data;$('full-photo').alt=p.caption||'Photo';$('full-caption').textContent=p.caption;$('photo-position').textContent=`${photoIndex+1} / ${state.photos.length}`;if(!$('photo-dialog').open)$('photo-dialog').showModal();}
  $('photo-close').onclick=()=>$('photo-dialog').close();$('photo-prev').onclick=()=>showPhoto(photoIndex-1);$('photo-next').onclick=()=>showPhoto(photoIndex+1);$('photo-dialog').addEventListener('keydown',e=>{if(e.key==='ArrowLeft')showPhoto(photoIndex-1);if(e.key==='ArrowRight')showPhoto(photoIndex+1);});
  $('photos-btn').onclick=()=>showPhoto(0);
  function download(blob,name){return fileSave.download(blob,name);}
  function filename(prefix,ext){return prefix+(state.recipient?'-'+state.recipient.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'').slice(0,24):'')+'.'+ext;}
  function exportHTML(mode){const doc=new DOMParser().parseFromString(sourceHTML,'text/html');doc.querySelectorAll('script:not([data-winter-source]),base').forEach(node=>node.remove());doc.getElementById('card-data').textContent=C.safeJSON({version:2,mode,draftId:'letter-'+Date.now().toString(36),musicPreference:state.music,state:C.normalize(state)});doc.title=state.title||'Christmas Card Maker';if(mode==='gift'){doc.body.dataset.scene='card';doc.body.classList.add('gift-mode','gift-running');doc.getElementById('tree-scene').hidden=true;doc.getElementById('card-scene').hidden=false;doc.getElementById('envelope-scene').hidden=false;const layout=artData.layouts[state.cover],files={};if(layout)for(const[key,value]of Object.entries(artData.files))if(key.startsWith('/assets/cards/'+state.cover+'/'))files[key]=value;doc.getElementById('art-data').textContent=C.safeJSON({layouts:layout?{[state.cover]:layout}:{},files});}return'<!doctype html>\n'+doc.documentElement.outerHTML;}
  function saveHTML(mode){try{const result=download(new Blob([exportHTML(mode)],{type:'text/html;charset=utf-8'}),filename(mode==='gift'?'Christmas card':'Christmas card (editable)','html'));notice(result.message);}catch{notice('Could not save, please try again');}}
  // Sending a card. The card becomes a link on the server; the editor itself
  // keeps working with no network, so every call here is allowed to fail softly.
  function renderAccount(){const button=$('account-btn'),out=$('account-out');if(!button)return;const signedIn=Boolean(cloud.user);button.textContent=signedIn?String(cloud.user.name||cloud.user.email||'Signed in').split(/[\s@]/)[0]:'Sign in';button.title=signedIn?(cloud.user.email||'Signed in'):'Sign in to send a card';if(out)out.hidden=!signedIn||gift;document.body.classList.toggle('signed-in',signedIn);}
  function openSignIn(){if(!cloud.available){notice('Signing in needs the deployed site, not a local file.');return;}const status=$('signin-status');if(status){status.textContent='';status.className='inline-error';}const demo=$('signin-demo');if(demo)demo.hidden=!cloud.demo;const form=$('signin-email-form'),off=$('signin-email-off');const email=Boolean(cloud.providers&&cloud.providers.email);if(form)form.hidden=!email;if(off)off.hidden=email;$('signin-dialog').showModal();}
  function cardInvite(url){return `I made you a Christmas card. Tap the wax seal: ${url}`;}
  // Sign-in happens in the middle of sending. Remember that the click on
  // "Send & save" already meant "send", so the share dialog opens by itself
  // when the browser comes back signed in instead of asking for a second click.
  // localStorage (not session) so an email link opened in a new tab still counts.
  const pendingSendKey='ccm-pending-send';
  function markPendingSend(){try{localStorage.setItem(pendingSendKey,String(Date.now()));}catch{}}
  function clearPendingSend(){try{localStorage.removeItem(pendingSendKey);}catch{}}
  function takePendingSend(){try{const at=Number(localStorage.getItem(pendingSendKey));clearPendingSend();return Boolean(at)&&Date.now()-at<15*60*1000;}catch{return false;}}
  function showLink(url){$('send-link').value=url;$('send-open').href=url;const text=cardInvite(url),subject=(state.title||'A Christmas card')+' for you';
    const wa=$('share-wa'),sms=$('share-sms'),mail=$('share-mail');
    if(wa)wa.href='https://wa.me/?text='+encodeURIComponent(text);
    if(sms)sms.href='sms:?&body='+encodeURIComponent(text);
    if(mail)mail.href='mailto:?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(text);
    if(navigator.share)$('send-share').hidden=false;$('send-dialog').showModal();}
  async function sendCard(){
    $('save-menu').hidePopover();
    if(!cloud.available){notice('Sending needs the deployed site, not a local file.');return;}
    // Sign-in leaves the page (full redirect for Google), so write the draft
    // now: the card that gets sent on the way back must be this one, not the
    // copy from before the last few keystrokes.
    if(!cloud.user){try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{}markPendingSend();openSignIn();return;}
    const button=$('send-btn'),label=button.innerHTML;button.disabled=true;button.textContent='Sending…';
    try{const result=await cloud.createCard(C.normalize(state));showLink(result.url);}
    catch(error){notice(error.message||'Could not send the card. Try again.');}
    finally{button.disabled=false;button.innerHTML=label;}
  }
  $('send-btn').onclick=sendCard;
  $('account-btn').onclick=()=>{if(cloud.user)notice('Signed in as '+cloud.user.email);else openSignIn();};
  $('account-out').onclick=()=>cloud.signOut();
  $('signin-close').onclick=()=>{clearPendingSend();$('signin-dialog').close();};
  $('signin-email-form').onsubmit=async event=>{
    event.preventDefault();const status=$('signin-status'),submit=$('signin-email-submit');status.className='inline-error';status.textContent='';submit.disabled=true;
    try{await cloud.requestEmailLink($('signin-email').value.trim());status.className='inline-error signin-ok';status.textContent='Check your inbox. The link works once and expires in 20 minutes.';}
    catch(error){status.textContent=error.message||'Could not send the email.';}
    finally{submit.disabled=false;}
  };
  $('send-copy').onclick=async()=>{const field=$('send-link');try{await navigator.clipboard.writeText(field.value);notice('Link copied');}catch{field.select();notice('Press Ctrl+C or Cmd+C to copy');}};
  $('copy-message').onclick=async()=>{const text=cardInvite($('send-link').value);try{await navigator.clipboard.writeText(text);notice('Message copied — paste it above the link');}catch{notice('Press Ctrl+C to copy the link instead');}};
  $('send-share').onclick=()=>navigator.share({title:state.title||'Christmas Card Maker',text:'I made you something.',url:$('send-link').value}).catch(()=>{});
  $('send-close').onclick=()=>$('send-dialog').close();
  $('export-style-btn').onclick=()=>{const payload={format:'winter-letter-tree',version:1,tree:C.treeStyle(state)};download(new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'}),'dear-you-tree-style.json');notice('Style download started');$('save-menu').hidePopover();};
  $('import-style').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;try{if(f.size>100000)throw new Error('That style file is too large');const style=C.parseStyle(await f.text());if(!style)throw new Error('That is not a tree style file from this site');const previous=C.treeStyle(state);Object.assign(state,style);fillFields();changed();setScene('tree');tree.seek(12);notice('Style imported',()=>{Object.assign(state,previous);fillFields();changed();});$('save-menu').hidePopover();}catch(err){notice(err.message);}finally{e.target.value='';}});
  function wrapText(ctx,text,width){const lines=[];for(const p of text.split('\n')){let line='';for(const ch of Array.from(p)){if(line&&ctx.measureText(line+ch).width>width){lines.push(line);line=ch;}else line+=ch;}lines.push(line);}return lines;}
  function textBlock(ctx,text,x,y,width,size,lineHeight,color,maxHeight=Infinity,font='"LetterHand","Segoe Script",cursive'){let lines;while(size>=11){ctx.font=`${size}px ${font}`;lines=wrapText(ctx,text,width);if(lines.length*size*lineHeight<=maxHeight)break;size--;}if(size<11)throw new Error('Text is long — save the card as HTML to keep every line');ctx.fillStyle=color;ctx.textAlign='left';ctx.textBaseline='top';lines.forEach((line,i)=>ctx.fillText(line,x,y+i*size*lineHeight));return lines.length*size*lineHeight;}
  async function savePNG(){const button=$('png-btn');button.disabled=true;button.textContent='Rendering';try{await document.fonts.ready;await loadPhotos();const c=document.createElement('canvas');let x;
    if(scene==='tree'){c.width=4000;c.height=2800;x=c.getContext('2d');tree.draw(x,c.width,c.height,{elapsed:12,clock:tree.clock,poster:true});x.font='156px ChristmasScript,cursive';x.fillStyle='#f7e4f0';x.textAlign='left';x.shadowColor='#e7b4d477';x.shadowBlur=10;x.fillText(document.querySelector('#tree-letter h1').textContent,c.width*.068,c.height*.192);x.shadowBlur=0;}
    else if(cardHost?.ready){const shot=cardHost.capture(cardOpen?4000:2800,cardOpen?2800:3920);c.width=shot.width;c.height=shot.height;x=c.getContext('2d');x.drawImage(shot,0,0);}
    else if(!cardOpen&&artData.layouts[state.cover]){c.width=1400;c.height=1960;x=c.getContext('2d');const img=await imageFromURL(artData.files[artData.layouts[state.cover].cover]);x.drawImage(img,0,0,c.width,c.height);textBlock(x,state.title,c.width*.12,c.height*.937,c.width*.76,37,1.35,state.cover==='gift-atelier'?'#f5e3c1':'#355347',c.height*.06);}
    else{c.width=2000;c.height=1400;x=c.getContext('2d');x.fillStyle='#faf9f7';x.fillRect(0,0,c.width,c.height);const layout=artData.layouts[state.cover];if(layout){const img=await imageFromURL(artData.files[layout.cover]);x.drawImage(img,150,130,785,1100);}x.fillStyle='#efede7';x.fillRect(1010,130,840,1100);let y=245;y+=textBlock(x,state.recipient?'Dear '+state.recipient+',':'For you,',1100,y,660,28,1.6,'#3e3a36')+30;y+=textBlock(x,state.title,1100,y,660,45,1.5,'#3e3a36')+38;textBlock(x,state.message,1100,y,660,30,1.8,'#3e3a36',1080-y);textBlock(x,state.sender,1100,1120,660,25,1.5,'#3e3a36');}
    button.textContent='Saving';const result=await fileSave.image(c,filename(scene==='tree'?'Christmas tree':'Christmas card','png'));notice(result.message);$('save-menu').hidePopover();
  }catch(err){notice(fileSave.errorMessage(err));}finally{button.disabled=false;button.innerHTML='Save image <span>'+fileSave.imageLabel()+'</span>';tree.dirty=true;}}
  $('png-btn').onclick=savePNG;
  let audio,audioGain,musicTimer,nextNote=0,noteIndex=0,musicVersion=0;
  const melody=[0,7,12,9,7,4,2,7,4,12,14,9,7,4,2,0];
  function syncSound(){const active=!!musicTimer&&audio?.state==='running',button=$('sound-btn');button.textContent=state.music?'Mute':'Sound';button.setAttribute('aria-pressed',String(state.music));button.dataset.playback=active?'playing':state.music?'waiting':'muted';button.title=active?'Turn the music off':state.music?'Music is on — it starts after your first tap. Click to turn it off.':'Turn the music on';}
  function rememberMusic(){try{localStorage.setItem(musicChoiceKey,state.music?'on':'off');}catch{}}
  function scheduleMusic(){if(!audio||!musicTimer)return;while(nextNote<audio.currentTime+.8){for(let h=0;h<2;h++){const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=261.63*Math.pow(2,melody[noteIndex%melody.length]/12)*(h?2:1);g.gain.setValueAtTime(0,nextNote);g.gain.linearRampToValueAtTime(h?.025:.10,nextNote+.015);g.gain.exponentialRampToValueAtTime(.0001,nextNote+2);o.connect(g);g.connect(audioGain);o.start(nextNote);o.stop(nextNote+2.05);}noteIndex++;nextNote+=.62;}}
  async function startMusic(fromGesture=false){if(!state.music||document.hidden||musicTimer&&audio?.state==='running')return;const version=musicVersion;try{const API=window.AudioContext||window.webkitAudioContext;if(!API)throw Error();if(!audio){audio=new API();audioGain=audio.createGain();audioGain.gain.value=0;audioGain.connect(audio.destination);audio.onstatechange=syncSound;}if(audio.state!=='running'){if(!fromGesture&&!navigator.userActivation?.isActive&&!navigator.userActivation?.hasBeenActive){syncSound();return;}await audio.resume();}if(version!==musicVersion||!state.music||document.hidden||audio.state!=='running'||musicTimer)return;audioGain.gain.setTargetAtTime(.5,audio.currentTime,.05);nextNote=audio.currentTime+.05;musicTimer=setInterval(scheduleMusic,300);scheduleMusic();syncSound();}catch{syncSound();if(fromGesture)notice('This browser cannot play the music');}}
  function stopMusic(){musicVersion++;if(musicTimer)clearInterval(musicTimer);musicTimer=null;if(audio&&audioGain)audioGain.gain.setTargetAtTime(0,audio.currentTime,.04);syncSound();}
  $('sound-btn').onclick=()=>{state.music=!state.music;rememberMusic();fillFields();saveSoon();if(state.music)startMusic(true);else stopMusic();syncSound();};
  document.addEventListener('click',event=>{if(!event.target.closest?.('#sound-btn,[data-field="music"]')&&state.music)startMusic(true);},{capture:true});
  document.addEventListener('visibilitychange',()=>{tree.last=0;lastFrame=0;if(document.hidden)stopMusic();else if(state.music)startMusic();});
  $('credits-btn').onclick=()=>$('credits-dialog').showModal();$('credits-close').onclick=()=>$('credits-dialog').close();try{$('license-text').textContent=JSON.parse($('license-data').textContent);}catch{}
  mobile.addEventListener('change',()=>{hinge.x=cardOpen?Math.PI:0;hinge.v=0;applyBook();tree.resize();resizeCard();});reduced.addEventListener('change',()=>{if(reduced.matches){tree.paused=true;if(tree.started)tree.seek(12);hinge.x=cardOpen?Math.PI:0;hinge.v=0;}});
  window.addEventListener('beforeunload',()=>{if(!gift)try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{}});
  document.body.classList.toggle('gift-mode',gift);if(gift){$('send-btn').hidden=true;$('export-style-btn').hidden=true;document.querySelector('.menu-file').hidden=true;if($('account-btn'))$('account-btn').hidden=true;if($('account-out'))$('account-out').hidden=true;
    // The recipient loop: one quiet line after the seal is broken, pointing back
    // at the maker and offering to pass the card on. Never before the reveal.
    const cta=$('gift-cta'),envelope=$('envelope-scene');
    if(cta){let shown=false;const reveal=()=>{if(shown)return;shown=true;cta.hidden=false;};
      if(envelope&&window.MutationObserver){const watch=new MutationObserver(()=>{if(envelope.hidden)reveal();});watch.observe(envelope,{attributes:true,attributeFilter:['hidden']});}
      setTimeout(reveal,9000);}
    const shareGift=$('gift-share');if(shareGift)shareGift.onclick=async()=>{if(navigator.share){try{await navigator.share({title:document.title,url:location.href});return;}catch{}}try{await navigator.clipboard.writeText(location.href);notice('Link copied — send it to someone');}catch{notice('Copy the address bar to pass this card on');}};
  }
  fillFields();renderPhotos();loadPhotos();setScene('tree');setCardOpen(false,true);if(gift)setViewing(true);$('save-status').textContent=storageProblem?'Download an editable copy':'Saved on this device';progress(0);requestAnimationFrame(frame);
  if(!gift)tree.start(true);
  syncSound();startMusic();
  if(!gift)cloud.me().then(()=>{renderAccount();if(cloud.user&&takePendingSend())sendCard();});
  Object.defineProperty(window,'WinterLetter',{value:{getState:()=>structuredClone(state),exportHTML,getStats:()=>({scene,editorOpen,open:cardOpen,viewing,giftFlow:giftFlow?.getStats(),paused:tree.paused,elapsed:tree.elapsed,save:fileSave.getStats(),music:{enabled:state.music,playing:!!musicTimer&&audio?.state==='running',context:audio?.state||'unavailable'},viewport:viewport.getStats(),photoCount:photoImages.filter(Boolean).length,storageProblem,pointCount:tree.points.length,treeRender:tree.getStats?.()||{renderer:'Canvas2D'},cardRender:cardHost?.getStats()}),seek:(t,clock)=>tree.seek(t,clock)},writable:false});
})();
