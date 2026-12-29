'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {browserTest}=require('../tools/browser.cjs');
const root=path.resolve(__dirname,'..'),tmp=path.join(root,'.studio','hallkey-qa');
fs.mkdirSync(tmp,{recursive:true});
const demo=path.join(tmp,'sample.html'),guide=path.join(tmp,'audience.html'),numbers=path.join(tmp,'numbers.html');
fs.writeFileSync(demo,'<!doctype html><meta charset="utf-8"><title>QA</title>');
browserTest(demo,async(page,context)=>{
  for(const file of ['core','sample','notice','visitor','image'])await page.addScriptTag({path:path.join(__dirname,'../'+file+'.js')});
  const html=await page.evaluate(async()=>{
    const m=HallSample.market(),raw=HallSample.draw(m);
    const pic=await HallImage.restore(raw,m.width,m.height);
    return HallVisitor.build(m,pic.image,HallNotice);
  });
  const numberHtml=await page.evaluate(async()=>{
    const sample=HallSample.market(),image=HallSample.draw(sample);
    const ids=['01','1','A10','A1','a1'];
    const boxes=ids.map((id,i)=>({...sample.boxes[i],id}));
    return HallVisitor.build({...sample,boxes,people:[]},image,HallNotice);
  });
  fs.writeFileSync(numbers,numberHtml);fs.writeFileSync(guide,html);await context.setOffline(true);
  await page.goto(pathToFileURL(guide).href);
  const q=s=>page.locator(s),click=s=>q(s).click(),text=s=>q(s).innerText();
  await q('#plan').evaluate(img=>img.decode());a.equal(await q('.pin').count(),61);
  a.equal(await q('.item').count(),63);a.equal(await q('#card span').count(),4);
  const selectedInView=()=>page.evaluate(()=>{
    const item=document.querySelector('.item[aria-current=true]').getBoundingClientRect();
    const panel=document.querySelector('#list').getBoundingClientRect();
    return item.top>=panel.top&&item.bottom<=panel.bottom;
  });
  a.ok(await selectedInView());
  await page.screenshot({path:path.join(tmp,'guest.png'),fullPage:true});
  const data=JSON.parse(await q('#publicData').textContent());
  for(const item of data.items){
    const judge=async()=>{
      a.deepEqual(await q('#card span').allTextContents(),item.names);
      a.match(await text('#card h2'),new RegExp(item.id));
      if(!item.x&&item.x!==0)a.match(await text('#card h2'),/暂无图上位置/);
      if(item.label)a.match(await text('#card p'),new RegExp(item.label));
    };
    await click('.item[data-id="'+item.id+'"]');await judge();
    if(item.x!==undefined){await click('.pin[data-id="'+item.id+'"]');await judge();}
  }
  await q('#search').fill('午后小报');a.equal(await q('.item').count(),1);a.equal(await q('#card span').count(),4);
  await q('#search').fill('沿河摄影');a.match(await text('#card h2'),/暂无图上位置/);
  await click('#clear');await click('#in');await click('.pin[data-id=B03]');a.equal(await q('#card span').count(),4);
  await click('#fit');await page.setViewportSize({width:320,height:760});
  a.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await q('#search').fill('青雨工作室');await q('#search').press('Enter');
  await q('.item').press('Enter');a.equal(await page.evaluate(()=>document.activeElement.id),'card');
  await q('#card button').press('Enter');a.ok(await q('.item').evaluate(el=>el===document.activeElement));
  await q('#in').press('Enter');await q('#in').press('Enter');
  const selected=q('.pin[aria-pressed=true]');
  a.equal(await selected.innerText(),'B03');a.ok((await selected.boundingBox()).width>=44);
  await selected.press('Enter');a.equal(await q('#card span').count(),4);
  await q('#clear').press('Enter');await click('.pin[data-id=F06]');a.ok(await selectedInView());
  await click('#license');a.match(await text('#notice'),/LicenseRef-MITNC-1.0/);
  await page.goto(pathToFileURL(numbers).href);
  for(const id of ['01','1','A10','A1','a1']){
    await q('#search').fill(id);
    a.equal(await q('.pin[aria-pressed=true]').getAttribute('data-id'),id);
    a.equal(await q('.item').first().getAttribute('data-id'),id);
  }
  console.log('PASS self-contained viewer, 61 positions both directions, 68 records, 320px, offline');
}).catch(e=>{console.error(e);process.exitCode=1;});
