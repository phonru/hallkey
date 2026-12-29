'use strict';
const test=require('node:test'),a=require('node:assert/strict'),V=require('../visitor.js'),S=require('../sample.js');
const {createHash}=require('node:crypto');
require('../notice.js');
const pic='data:image/png;base64,iVBORw0KGgo=';
test('payload omits editor metadata and only current display names are represented',()=>{
  const m=S.market();
  const p=V.payload(m,pic,HallNotice);a.equal(p.items.length,63);
  a.deepEqual(Object.keys(p).sort(),['items','notice','picture','title']);
  a.equal(p.items[0].x,m.boxes[0].x/1200);a.equal(p.items[0].y,m.boxes[0].y/800);
  a.equal(p.items[0].names.length,1);
  const old=m.people.pop();a.doesNotMatch(JSON.stringify(V.payload(m,pic,HallNotice)),new RegExp(old.name));
  a.throws(()=>V.payload({...m,secret:'editor only'},pic,HallNotice));
  a.throws(()=>V.payload(m,'https://example.invalid/img.png',HallNotice));
});
test('untrusted titles and names remain inert, CSP matches executable code exactly',async()=>{
  const m=S.market();m.title='</script><script>example</script>';m.people[0].name='<img src=x>';
  const html=await V.build(m,pic,HallNotice);
  const elements=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
  a.equal(elements.length,2);a.ok(elements[1][1]==='');
  const p=JSON.parse(elements[0][2]);a.equal(p.title,m.title);a.equal(p.items[0].names[0],m.people[0].name);
  a.doesNotMatch(html,/<img src=x>/);a.match(p.notice,/LicenseRef-MITNC-1\.0/);
  const digest=createHash('sha256').update(elements[1][2]).digest('base64');
  a.ok(html.includes("script-src 'sha256-"+digest+"'"));a.ok(html.includes("default-src 'none'"));
});
test('a conflicting map cannot produce an audience document',async()=>{
  const m=S.market();m.boxes.push(m.boxes[0]);await a.rejects(V.build(m,pic,HallNotice));
});
