'use strict';
const test=require('node:test'),a=require('node:assert/strict'),C=require('../core.js'),S=require('../sample.js');
const stall=(id,x=0,y=0)=>({id,x,y,w:80,h:40,label:''});
test('invisible letters cannot distinguish otherwise identical codes',()=>{
  for(const blank of ['\u3164','\u115f','\uffa0']){
    a.throws(()=>C.parse(blank+'\t甲'));
    a.throws(()=>C.box(stall('A'+blank),600,400));
  }
});
const venue=(boxes,people=[])=>({title:'纸灯市集',width:600,height:400,boxes,people});
test('all 61 drawn places and 68 names survive, including two names with no marked area',()=>{
  const m=S.market(),r=C.review(m),v=C.directory(m);
  a.equal(m.people.length,68);a.equal(m.boxes.length,61);a.equal(v.length,63);
  a.deepEqual(r.conflicts,[]);
  a.deepEqual(r.warnings.filter(x=>x.kind==='shared').map(x=>x.count),[4,3,2,2]);
  a.deepEqual(r.warnings.filter(x=>x.kind==='unplaced').map(x=>x.id),['G01','G02']);
  a.equal(v.filter(x=>x.label).length,2);a.ok(!r.warnings.some(x=>x.kind==='vacant'));
  a.equal(v.filter(x=>x.names.length).length,61);
  for(const p of m.people)a.ok(v.find(x=>x.id===p.id).names.includes(p.name));
  a.equal(v.reduce((sum,x)=>sum+x.names.length,0)-v.filter(x=>x.names.length).length,7);
});
test('six boxes can still be missing a number, only an exact map can be issued',()=>{
  const boxes=C.series(stall('A01'),6,2,false,600,400);
  const m=venue(boxes,boxes.map((s,i)=>({id:s.id,name:'摊主'+i})));
  boxes[5].id='A05';const r=C.review(m);
  a.equal(r.byId.size,5);a.equal(r.conflicts[0].kind,'duplicate');a.equal(r.warnings[0].id,'A06');
  a.throws(()=>C.directory(m));
  boxes[5].id='A06';a.equal(C.directory(m).length,6);
});
test('touching sides and corner coordinates are valid, overlapping area is a conflict',()=>{
  const base=stall('A',520,360);a.deepEqual(C.box(base,600,400),base);
  for(const patch of [{x:521},{y:361},{x:-1},{x:0.75},{w:0},{h:3}])a.throws(()=>C.box({...base,...patch},600,400));
  a.equal(C.overlap(base,stall('B',440,360)),false);a.equal(C.overlap(base,stall('B',440,320)),false);
  const m=venue([base,stall('B',441,321)]);a.throws(()=>C.directory(m));
  a.equal(C.review(m).conflicts[0].kind,'overlap');
});
test('series preserves numeric precision, zero padding and independent geometry',()=>{
  const base=stall('008');
  const r=C.series(base,4,3,true,600,400);
  a.deepEqual(r.map(s=>s.id),['008','009','010','011']);a.deepEqual(r.map(s=>s.y),[0,43,86,129]);
  a.deepEqual(C.series(stall('卸货099'),2,0,false,600,400).map(x=>x.id),['卸货099','卸货100']);
  a.equal(C.series(stall('9007199254740992'),2,0,false,600,400)[1].id,'9007199254740993');
  a.throws(()=>C.series(base,9,0,false,600,400));a.throws(()=>C.series(stall('A'),2,1,false,600,400));
  a.equal(base.id,'008');
});
test('one group can use multiple sites, facilities stay separate and reserving a booth is explicit',()=>{
  const rows=C.parse('\uFEFF1\t风筝社\r\n01\t风筝社\n01\t陶艺社');
  const v=venue([stall('1'),stall('01',80),{...stall('P1',160),label:'服务台'},stall('1A',240)],rows);
  a.equal(C.directory(v)[1].names.length,2);
  a.deepEqual(C.review(v).warnings.map(x=>x.kind),['vacant','shared']);
  v.people.push({id:'P1',name:'礼品摊'});a.equal(C.review(v).conflicts[0].kind,'facility');a.throws(()=>C.directory(v));
});
test('next edition diff is by number and display name, removed names do not survive delivery',()=>{
  const old=C.parse('A\t去年甲\nA\t撤下的旧摊\nB\t今年迁位');
  const next=C.parse('A\t去年甲\nA\t新增乙\nC\t今年迁位');
  const save=JSON.stringify(old);
  const delta=C.diff(old,next);a.deepEqual([delta.same.length,delta.added.length,delta.removed.length],[1,2,2]);
  const map=venue([stall('A'),stall('B',160)],next);
  a.doesNotMatch(JSON.stringify(C.directory(map)),/撤下的旧摊/);
  a.equal(JSON.stringify(old),save);
});
test('no private columns or arbitrary properties in the approved data format',()=>{
  a.throws(()=>C.parse('A1\t"Rose\nA2\tBob"'),/跨行/);
  a.equal(C.parse('A1\t"Rose"')[0].name,'"Rose"');
  for(const text of ['A\t甲\t不可公开','A\t甲\nA\t甲','A\t','名字','A\t甲\u200B','\t甲','A \t甲','A\t甲 ','A\t'+('x'.repeat(81))])a.throws(()=>C.parse(text));
  a.throws(()=>C.validate({...S.market(),extra:true}));a.throws(()=>C.people([{id:'1',name:'1',phone:'1'}]));
  a.throws(()=>C.directory(venue([])));a.throws(()=>C.dimensions(6144,6144));
  a.throws(()=>C.number('1e2','宽度'));
});
