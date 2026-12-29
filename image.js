(function(root){
  'use strict';
  const {MAX,dimensions}=root.HallKey||require('./core.js');
  const PNG='image/png',JPEG='image/jpeg',PREFIX='data:image/png;base64,';
  const damaged='底图格式不支持或文件已损坏，请使用完整的静态 PNG 或 JPEG';
  const animation='只接受单帧底图，请先将动画或多图文件另存为静态 PNG 或 JPEG';
  const mismatch='底图尺寸与声明不符，请检查工程或重新导出底图';
  const tooLarge='工程底图编码后超过 16 MiB，请先缩小底图或减少颜色';
  function check(ok,message=damaged){if(!ok)throw Error(message);}

  // Check each chunk boundary. A text or compressed payload may contain
  // the letters "acTL" without being an animation control chunk.
  function png(view){
    check(view.byteLength>=33&&view.getUint32(4)===0x0d0a1a0a);
    check(view.getUint32(8)===13&&view.getUint32(12)===0x49484452); // IHDR
    const width=view.getUint32(16),height=view.getUint32(20);
    dimensions(width,height);
    const depths={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]};
    check(depths[view.getUint8(25)]?.includes(view.getUint8(24)));
    check(view.getUint16(26)===0&&view.getUint8(28)<=1);
    let dataSize=0;
    for(let p=33;p+12<=view.byteLength;){
      const size=view.getUint32(p),tag=view.getUint32(p+4);
      p+=12+size;
      check(p<=view.byteLength&&tag!==0x49484452);
      // acTL, fcTL, fdAT
      check(tag!==0x6163544c&&tag!==0x6663544c&&tag!==0x66644154,animation);
      if(tag===0x49444154)dataSize+=size; // IDAT
      if(tag===0x49454e44){ // IEND
        check(size===0&&dataSize>0&&p===view.byteLength);
        return {width,height,type:PNG};
      }
    }
    throw Error(damaged);
  }

  function jpeg(bytes,view){
    let p=2,width,height,components,scan=false,hasScan=false;
    while(p<bytes.length){
      if(scan){
        // Inside entropy-coded data, FF 00 is a literal FF. Restart
        // markers continue this scan. Progressive images can have many scans.
        p=bytes.indexOf(0xff,p);
        check(p>=0);
      }
      check(bytes[p++]===0xff);
      while(bytes[p]===0xff)p++;
      const mark=bytes[p++];
      if(scan&&(mark===0||mark>=0xd0&&mark<=0xd7))continue;
      scan=false;
      if(mark===0xd9){
        check(hasScan&&p===bytes.length);
        return {width,height,type:JPEG};
      }
      check(p+2<=bytes.length&&mark>=0xc0&&!(mark>=0xd0&&mark<=0xd8));
      const size=view.getUint16(p);
      check(size>=2&&p+size<=bytes.length);
      if(mark>=0xc0&&mark<=0xc2){ // Baseline, extended or progressive DCT
        check(!width&&size>=8&&bytes[p+2]===8);
        height=view.getUint16(p+3);
        width=view.getUint16(p+5);
        dimensions(width,height);
        components=bytes[p+7];
        check([1,3,4].includes(components)&&size===8+3*components);
      }else if(mark===0xda){ // SOS
        check(width&&size>=6&&bytes[p+2]>0&&bytes[p+2]<=components&&size===6+2*bytes[p+2]);
        scan=hasScan=true;
      }else{
        // Do not accept other frame types, late declarations of height
        // (DNL), or multi-picture files identified by the MPF APP2 header.
        check(mark===0xc4||mark===0xdb||mark===0xdd||mark===0xfe||mark>=0xe0&&mark<=0xef);
        check(mark!==0xe2||size<6||view.getUint32(p+2)!==0x4d504600,animation);
      }
      p+=size;
    }
    throw Error(damaged);
  }

  function probe(bytes){
    check(bytes instanceof Uint8Array&&bytes.length>=4);
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(view.getUint32(0)===0x89504e47)return png(view);
    if(view.getUint16(0)===0xffd8)return jpeg(bytes,view);
    throw Error(damaged);
  }

  async function encode(canvas){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,PNG));
    check(blob&&blob.type===PNG&&blob.size>0,'无法生成 PNG，请缩小底图后重试');
    check(PREFIX.length+4*Math.ceil(blob.size/3)<=MAX.image,tooLarge);
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=reader.onabort=()=>reject(Error('无法读取生成的 PNG'));
      reader.readAsDataURL(blob);
    });
  }

  async function normalize(bytes,expected){
    const info=probe(bytes);
    if(expected){
      check(info.type===PNG,'工程底图必须是 PNG');
      check(info.width===expected.width&&info.height===expected.height,mismatch);
    }
    let bitmap,canvas;
    try{
      try{
        bitmap=await createImageBitmap(new Blob([bytes],{type:info.type}));
      }catch{throw Error('浏览器无法解码底图，请另存为静态 PNG 或 JPEG 后重试');}
      const {width,height}=bitmap;
      dimensions(width,height);
      // The browser may apply EXIF orientation to the original photo.
      check(width===info.width&&height===info.height||
        !expected&&width===info.height&&height===info.width,mismatch);
      canvas=document.createElement('canvas');
      canvas.width=width;
      canvas.height=height;
      const ctx=canvas.getContext('2d',{alpha:false});
      check(ctx,'浏览器无法创建画布，请缩小底图后重试');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,width,height);
      ctx.drawImage(bitmap,0,0);
      const image=await encode(canvas);
      check(image.startsWith(PREFIX)&&image.length<=MAX.image,tooLarge);
      return {width,height,image};
    }finally{
      bitmap?.close();
      if(canvas)canvas.width=0;
    }
  }

  async function read(file){
    check(file instanceof Blob&&file.size>0,'请选择本地 PNG 或 JPEG 底图');
    check(file.size<=MAX.file,'底图文件超过 8 MiB');
    let buffer;
    try{buffer=await file.arrayBuffer();}
    catch{throw Error('无法读取本地底图，请重新选择文件');}
    check(buffer.byteLength===file.size);
    return normalize(new Uint8Array(buffer));
  }

  async function restore(dataUrl,width,height){
    dimensions(width,height);
    const invalid='工程底图必须是内嵌的 Base64 PNG';
    check(typeof dataUrl==='string'&&dataUrl.startsWith(PREFIX),invalid);
    check(dataUrl.length<=MAX.image,tooLarge);
    const payload=dataUrl.slice(PREFIX.length);
    let binary;
    try{binary=atob(payload);}catch{throw Error(invalid);}
    check(binary.length&&btoa(binary)===payload,invalid);
    const bytes=new Uint8Array(binary.length);
    for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
    return normalize(bytes,{width,height});
  }

  const api={probe,read,restore};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.HallImage=api;
})(globalThis);
