function toBlob(canvas,type){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not build the image, please try again')),type));}
export class FileSave {
  constructor(){this.last=null;const label=document.querySelector('#png-btn span');if(label)label.textContent='PNG';}
  imageLabel(){return 'PNG';}
  download(blob,name){
    const url=URL.createObjectURL(blob),anchor=document.createElement('a');
    anchor.href=url;anchor.download=name;document.body.append(anchor);
    try{anchor.click();}finally{anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
    this.last={kind:'file',channel:'browser-download',confirmed:false,bytes:blob.size};
    return {message:'Download started'};
  }
  async image(canvas,name){
    this.last={kind:'image',stage:'preparing'};
    const result=this.download(await toBlob(canvas,'image/png'),name);
    this.last={...this.last,kind:'image',format:'png',stage:'requested',width:canvas.width,height:canvas.height};
    return {message:result.message.replace('file','image')};
  }
  errorMessage(error){if(error?.name==='AbortError')return 'Save cancelled';return error?.message||'Could not save, please try again';}
  getStats(){return this.last?{...this.last}:null;}
}
