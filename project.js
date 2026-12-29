(function(root){
  'use strict';
  const core=root.HallKey||require('./core.js');
  const {MAX,validate}=core;
  const version='hallkey/1',limit=40;
  const sizeMessage='工程超过 24 MiB，请先缩小底图';
  function verifyImage(image){
    if(typeof image!=='string'||image.length>MAX.image||!image.startsWith('data:image/png;base64,'))
      throw Error('工程需要内嵌的 PNG 底图');
  }
  // Detect accidental substitution of a different same-size picture in JSON.
  // This is not proof of authorship or a verification of the map's accuracy.
  async function imageDigest(image){
    const bytes=new TextEncoder().encode(image);
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function stringify(model,image){
    verifyImage(image);
    const text=JSON.stringify({version,model:validate(model),image,imageDigest:await imageDigest(image)});
    if(new TextEncoder().encode(text).length>MAX.project)throw Error(sizeMessage);
    return text;
  }
  async function open(file,images=root.HallImage){
    if(!file||!file.size)throw Error('请打开非空工程 JSON');
    if(file.size>MAX.project)throw Error(sizeMessage);
    let data;
    try{
      const content=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      data=JSON.parse(content);
    }catch{throw Error('无法读取工程，请提供 UTF-8 编码的 JSON');}
    if(data?.version!==version||Object.keys(data).length!==4||!['model','image','imageDigest'].every(k=>Object.hasOwn(data,k)))
      throw Error('工程版本或字段不受支持');
    const model=validate(data.model);
    verifyImage(data.image);
    if(data.imageDigest!==await imageDigest(data.image))throw Error('工程底图校验不符，可能已被更换。请打开原工程或用底图新建。');
    const {image}=await images.restore(data.image,model.width,model.height);
    return {model,image};
  }
  function snapshot(model,selection){
    const m=validate(model);
    for(const rows of [m.boxes,m.people]){
      for(const item of rows)Object.freeze(item);
      Object.freeze(rows);
    }
    return {model:Object.freeze(m),selection:m.boxes[selection]?selection:-1};
  }
  // Undo entries never own a picture. Opening any image starts a fresh session,
  // even when a new floor plan has precisely the same pixel dimensions.
  class Session{
    constructor(model,image,index=0){
      verifyImage(image);
      Object.defineProperty(this,'image',{value:image});
      this.current=snapshot(model,index);
      this.past=[];this.future=[];
    }
    get model(){return this.current.model;}
    get selected(){return this.current.selection;}
    select(index){this.current.selection=this.model.boxes[index]?index:-1;}
    change(patch,index=this.selected){
      if(Object.keys(patch).some(k=>!['title','boxes','people'].includes(k)))throw Error('换图请新建工程');
      const next=snapshot({...this.model,...patch},index);
      if(JSON.stringify(this.model)===JSON.stringify(next.model)){this.select(index);return false;}
      this.past.push(this.current);
      if(this.past.length>limit)this.past.shift();
      this.current=next;this.future=[];
      return true;
    }
    undo(){
      if(!this.past.length)return false;
      this.future.push(this.current);this.current=this.past.pop();return true;
    }
    redo(){
      if(!this.future.length)return false;
      this.past.push(this.current);this.current=this.future.pop();return true;
    }
    project(){return stringify(this.model,this.image);}
  }
  const api={Session,open,stringify};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.HallProject=api;
})(globalThis);
