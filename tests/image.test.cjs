'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {probe,read,restore}=require('../image.js');
const {MAX}=require('../core.js');

// Structural fragments for preflight only. Payload and CRC bytes are
// placeholders. No browser codec or real image file is involved here.
const bytes=(...values)=>Buffer.from(values);
const word=n=>bytes(n>>>8,n);
const uint=n=>bytes(n>>>24,n>>>16,n>>>8,n);
const join=(...parts)=>Buffer.concat(parts);
function chunk(name,data=bytes()){
  return join(uint(data.length),Buffer.from(name),data,uint(0));
}
function png(width=960,height=640,...extras){
  return join(bytes(137,80,78,71,13,10,26,10),
    chunk('IHDR',join(uint(width),uint(height),bytes(8,6,0,0,0))),
    ...extras,chunk('IDAT',bytes(11)),chunk('IEND'));
}
const segment=(tag,data)=>join(bytes(255,tag),word(2+data.length),data);
const frame=(tag,w,h)=>segment(tag,join(bytes(8),word(h),word(w),bytes(1,1,17,0)));
const sos=segment(0xda,bytes(1,1,0,0,63,0));
function jpeg(w=800,h=600,tag=0xc0,...extra){
  return join(bytes(255,216),segment(0xe1,bytes(255,192,0,1)),frame(tag,w,h),sos,
    bytes(1,255,0,2,255,208,3),...extra,bytes(255,217));
}

test('PNG dimensions and nonzero offsets, text which mentions acTL',()=>{
  const fragment=png(64,64,chunk('tEXt',Buffer.from('note\0acTL')));
  const view=new Uint8Array(join(bytes(1,2),fragment,bytes(0))).subarray(2,-1);
  assert.deepEqual(probe(view),{width:64,height:64,type:'image/png'});
  assert.deepEqual(probe(png(6144,2048)),{width:6144,height:2048,type:'image/png'});
});
test('JPEG marker lengths, stuffed bytes, restart markers and multiple scans',()=>{
  assert.deepEqual(probe(jpeg()),{width:800,height:600,type:'image/jpeg'});
  assert.deepEqual(probe(jpeg(200,400,0xc2,sos,bytes(127))),
    {width:200,height:400,type:'image/jpeg'});
});
test('both formats enforce the edge and area limits before decoding',()=>{
  for(const make of [png,jpeg]){
    for(const [w,h] of [[63,200],[100,0],[6145,64],[64,6145],[4096,3073]]){
      assert.throws(()=>probe(make(w,h)),/像素/);
    }
  }
  assert.throws(()=>probe(png(0xffffffff,100)),/像素/);
});
test('animation chunks, multipicture JPEG and duplicate headers are rejected',()=>{
  for(const name of ['acTL','fcTL','fdAT']){
    assert.throws(()=>probe(png(640,480,chunk(name,bytes(0)))),/单帧/);
  }
  assert.throws(()=>probe(jpeg(640,480,0xc0,segment(0xe2,Buffer.from('MPF\0')))),/单帧/);
  assert.throws(()=>probe(jpeg(640,480,0xc0,frame(0xc0,100,100))));
  assert.throws(()=>probe(png(640,480,chunk('IHDR'))));
  for(const file of [png(),jpeg()])assert.throws(()=>probe(join(file,file)));
});
test('reject other formats, truncated files and invalid segment lengths',()=>{
  for(const input of [null,'data:',Buffer.from('GIF89a'),Buffer.from('<svg/>'),bytes(255,216,255,224,0,1)]){
    assert.throws(()=>probe(input),/底图/);
  }
  for(const file of [png(),jpeg()]){
    for(let i=0;i<file.length;i++)assert.throws(()=>probe(file.subarray(0,i)),/底图/);
  }
  const broken=png();
  broken.writeUInt32BE(0xffffffff,33);
  assert.throws(()=>probe(broken),/底图/);
});
test('restore refuses external data, incorrect encoding, wrong type and dimensions before decoding',async()=>{
  const prefix='data:image/png;base64,';
  const payload=png().toString('base64');
  for(const url of ['https://invalid.example/image.png','data:image/jpeg;base64,'+payload,prefix+'%',prefix+payload+'\n']){
    await assert.rejects(restore(url,960,640),/Base64/);
  }
  await assert.rejects(restore(prefix+payload,640,960),/尺寸/);
  await assert.rejects(restore(prefix+jpeg().toString('base64'),800,600),/PNG/);
  await assert.rejects(restore(prefix+'A'.repeat(MAX.image),960,640),/16 MiB/);
});
test('local files are size checked before reading and MIME alone cannot establish the type',async()=>{
  class Oversized extends Blob {
    get size(){return MAX.file+1;}
    arrayBuffer(){throw Error('unreachable');}
  }
  await assert.rejects(read(new Oversized()),/8 MiB/);
  await assert.rejects(read(new Blob(['<svg/>'],{type:'image/png'})),/底图格式/);
});
