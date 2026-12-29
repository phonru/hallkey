'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const I=require('../inspection.js'),S=require('../sample.js');
test('literal booth codes are listed before padded, partial or case-insensitive matches',()=>{
  const rows=I.inspect({...S.market(),boxes:[],people:['01','1','A10','A1','a1'].map(id=>({id,name:'甲'}))}).rows;
  for(const id of ['01','1','A10','A1','a1'])a.equal(I.matches(rows,' '+id+' ','all')[0].id,id);
  a.equal(I.matches(rows,'1','all').length,5);
});
test('filter by person, normalized number, facility and missing position separately',()=>{
  const r=I.inspect(S.market());
  a.equal(I.matches(r.rows,' b０3 ','shared')[0].names.length,4);
  a.equal(I.matches(r.rows,'午后','all')[0].id,'B03');
  a.equal(I.matches(r.rows,'服务','place')[0].id,'P1');
  a.deepEqual(I.matches(r.rows,'','unplaced').map(x=>x.id),['G01','G02']);
  a.equal(I.matches(r.rows,'','conflict').length,0);
});
test('each implicated position remains selectable even when numbers match',()=>{
  const m=S.market();m.boxes[1].id='A01';m.boxes[2].id='A01';
  m.boxes[3].x=m.boxes[2].x+86;
  const r=I.inspect(m);
  a.deepEqual(I.matches(r.rows,'','conflict').map(x=>x.index),[0,1,2,3]);
  a.ok(r.conflicts.every(c=>I.explain(c).includes(c.id)));
  a.equal(I.matches(r.rows,'A03','unplaced').length,1);
});
test('scaled pointer coordinates, boundary clamping and end alignment',()=>{
  const m=S.market(),b=m.boxes[0];
  const p=I.point(525,400,{left:-75,top:0,width:1800,height:1200},m);
  a.deepEqual(p,{x:400,y:267});
  const next=I.move(b,-5,1600,m);
  a.equal(next.x,0);a.equal(next.y+b.h,m.height);a.notEqual(next,b);
});
