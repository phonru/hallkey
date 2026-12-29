'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const P=require('../project.js'),S=require('../sample.js'),C=require('../core.js');
const pic='data:image/png;base64,QUJD';
const market=()=>new P.Session(S.market(),pic,12);
test('project format saves exactly the current image, geometry and public list',async()=>{
  const s=market(),old=s.model;
  s.change({people:[{id:'A01',name:'白熊'}]},0);
  const text=await s.project();
  a.doesNotMatch(text,/旧物日记|past|future|selected|filename/);
  let checked=false;
  const result=await P.open(new Blob([text]),{restore:async(image,w,h)=>{
    a.equal(image,pic);a.equal(w,1200);a.equal(h,800);
    checked=true;return {image:pic+'AA=='};
  }});
  a.ok(checked);a.deepEqual(result.model,s.model);a.notEqual(result.image,pic);
  a.ok(s.undo());a.deepEqual(s.model,old);a.equal(s.selected,12);
  a.ok(s.redo());a.deepEqual(s.model,result.model);a.equal(s.selected,0);
});
test('rejected edits leave redo intact and images outside the history',()=>{
  const s=market();s.change({title:'新年集市'});s.undo();
  a.throws(()=>s.change({image:pic}));a.throws(()=>s.change({width:1200}));
  a.throws(()=>s.change({boxes:[{...s.model.boxes[0],x:1200}]}));
  a.throws(()=>{s.model.people.length=0;});a.throws(()=>{s.image=pic+'AA==';});
  a.equal(s.change({title:s.model.title}),false);a.ok(s.redo());
  s.undo();s.change({title:'夜市'});a.ok(!s.redo());
  const fresh=new P.Session({...s.model,people:[],boxes:[]},pic);
  a.equal(fresh.selected,-1);a.ok(!fresh.undo());a.equal(fresh.model.people.length,0);
  for(let i=0;i<52;i++)s.change({title:'第 '+i+' 场'});
  a.equal(s.past.length,40);
});
test('reject unknown versions, extra fields, invalid UTF-8 and broken images before adoption',async()=>{
  const data=JSON.parse(await market().project());
  const file=o=>new Blob([JSON.stringify(o)]);
  const noImage={restore:async()=>{throw Error('未通过图像校验');}};
  for(const patch of [{version:2},{extra:'x'},{model:{...data.model,height:64}},{image:'bad'}])
    await a.rejects(P.open(file({...data,...patch}),noImage),err=>!err.message.includes('未通过图像校验'));
  await a.rejects(P.open(file(data),noImage),/未通过图像校验/);
  await a.rejects(P.open(file({...data,image:pic+'AAAA'}),noImage),/工程底图校验不符/);
  await a.rejects(P.open(new Blob([new Uint8Array([0xff])])),/UTF-8/);
  await a.rejects(P.open({size:C.MAX.project+1}),/24 MiB/);
  await a.rejects(P.open(new Blob([])),/非空/);
});
