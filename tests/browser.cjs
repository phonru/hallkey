'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {browserTest}=require('../tools/browser.cjs');
const root=path.resolve(__dirname,'..'),tmp=path.join(root,'.studio','hallkey-qa');
fs.mkdirSync(tmp,{recursive:true});
const source=path.resolve(process.argv[2]||path.join(root,'releases','hallkey-1.0.0.html'));
const original=fs.readFileSync(source),copy=path.join(tmp,'editor.html');fs.writeFileSync(copy,original);
browserTest(copy,async(page,context)=>{
  await context.setOffline(true);
  const q=s=>page.locator(s),text=s=>q(s).innerText(),click=s=>q(s).click(),fill=(s,t)=>q(s).fill(t);
  const choose=(s,v)=>q(s).selectOption(v),key=k=>page.keyboard.press(k);
  const shot=name=>page.screenshot({path:path.join(tmp,name+'.png'),fullPage:true});
  const pin=id=>'.pin[data-id="'+id+'"]',entry=id=>'.entry[data-id="'+id+'"]';
  const width=async(w,h=900)=>{
    await page.setViewportSize({width:w,height:h});
    const sizes=await page.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,
      ...Array.from(document.querySelectorAll('dialog[open],.panel'),d=>d.scrollWidth-d.clientWidth)]);
    a.ok(sizes.every(n=>n<=1),'overflow '+w+' '+sizes);
  };
  async function download(id){
    const [d]=await Promise.all([page.waitForEvent('download',{timeout:6000}),click(id)]);
    a.equal(await d.failure(),null);return fs.readFileSync(await d.path(),'utf8');
  }
  const project=async()=>JSON.parse(await download('#save'));
  await q('#picture').evaluate(img=>img.decode());
  a.equal(await q('.pin').count(),61);a.equal(await q('.entry').count(),63);
  a.equal(await q('#who span').count(),4);a.match(await text('#summary'),/68 条/);
  await width(1440);await shot('desk');await width(1180);await width(830);
  await width(390);
  await page.waitForFunction(()=>document.querySelector('.pin[aria-pressed=true]').textContent==='B03');
  a.ok(await q('.entry[aria-current=true]').evaluate(n=>{
    const a=n.getBoundingClientRect(),b=n.parentElement.getBoundingClientRect();
    return a.top>=b.top&&a.bottom<=b.bottom;
  }));
  await shot('mobile');await width(320);
  for(const id of ['#review','#help','#export','#roster','#rename']){
    await click(id);await width(320);await key('Escape');
  }
  await width(1380);
  const first=await project();
  await fill('#search','午后小报');a.equal(await q('.entry').count(),1);
  await q(entry('B03')).press('Enter');a.equal(await q('#who span').count(),4);
  await key('ArrowRight');a.equal(await q('#x').inputValue(),'275');
  await key('Shift+ArrowDown');a.equal(await q('#y').inputValue(),'236');
  await click('#undo');a.equal(await q('#y').inputValue(),'226');
  await click('#redo');a.equal(await q('#y').inputValue(),'236');
  await click('#undo');await click('#undo');
  a.deepEqual((await project()).model,first.model);
  await click('#clear');await choose('#filter','unplaced');a.equal(await q('.entry').count(),2);
  await click(entry('G02'));a.equal(await q('#identifier').inputValue(),'G02');
  await click('#cancelEdit');await click('#clear');await click('#bare');a.equal(await q('.pin:visible').count(),0);
  await click('#bare');await click('#plus');await click('#fit');await click(pin('A01'));
  const rect=await q(pin('A01')).boundingBox();
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
  await page.mouse.down();await page.mouse.move(rect.x+rect.width/2+5,rect.y+rect.height/2+5,{steps:5});await page.mouse.up();
  a.ok(Number(await q('#x').inputValue())>64);await click('#undo');
  a.deepEqual((await project()).model,first.model);
  const setFile=(target,filename,mimeType,body)=>q(target).setInputFiles({name:filename,mimeType,buffer:Buffer.from(body)});
  const openProject=data=>setFile('#projectFile','confidential-project.json','application/json',JSON.stringify(data));
  const waitDialog=title=>q('#dialogTitle').filter({hasText:title}).waitFor();
  const fields=async values=>{for(const [k,v] of Object.entries(values))await fill('#'+k,String(v));};
  const enterRoster=async value=>{await click('#roster');await fill('#rows',value);await click('#confirm');};
  const acceptRoster=async value=>{await enterRoster(value);await waitDialog('换版前复核');await click('#confirm');};
  await fill('#x','1114');await click('#apply');a.match(await text('#fieldMsg'),/超出底图/);
  await click('#save');a.match(await text('#fieldMsg'),/草稿/);
  await click('#cancelEdit');
  await fill('#identifier','A02');await click('#apply');
  a.equal(await q('.clash').count(),2);await click('#export');await waitDialog('地图与名册复核');
  a.match(await text('#dialogContent'),/重复/);a.equal(await q('#safe').count(),0);await click('#cancel');
  await click('#undo');await fill('#x','83');await click('#apply');
  a.equal(await q('.clash').count(),2);await click('#review');a.match(await text('#dialogContent'),/重叠/);
  await q('#dialogContent details button').first().click();await click('#undo');
  await click('#remove');a.equal(await q('.pin').count(),60);
  a.match(await text(entry('A01')),/未标位置/);await click('#undo');a.equal(await q('.pin').count(),61);
  await enterRoster('A01\t不能带\t额外列');a.match(await text('#error'),/两列/);await click('#cancel');
  const revised='B03\t海风装订\nB03\t星河小组\nG01\t一行无位置\nG06\t拾贝';
  await enterRoster(revised);await waitDialog('换版前复核');
  a.match(await text('#dialogContent'),/新增 3 · 撤下 67 · 保留 1/);
  a.match(await text('#dialogContent'),/未关联名册 · 58/);
  a.match(await text('#dialogContent'),/仅在名册中 · 2/);
  await key('Escape');a.deepEqual((await project()).model,first.model);
  await acceptRoster(revised);
  const changed=await project();a.equal(changed.model.people.length,4);a.deepEqual(changed.model.boxes,first.model.boxes);
  a.ok(await q('#saved').isVisible());a.match(await text('#dirty'),/核实下载/);
  await click('#saved');a.equal(await text('#dirty'),'');
  await click('#undo');a.deepEqual((await project()).model,first.model);
  await click('#redo');a.deepEqual((await project()).model,changed.model);
  await acceptRoster('P1\t错误关联');await click('#export');a.match(await text('#dialogContent'),/既是设施/);
  await click('#cancel');await click('#undo');
  await acceptRoster('');a.equal((await project()).model.people.length,0);await click('#undo');
  await click('#export');await click('#confirm');a.match(await text('#error'),/勾选/);
  await click('#safe');const visitor=await download('#confirm');
  a.doesNotMatch(visitor,/旧物日记|午后小报|青雨工作室|星空影社|confidential-project|hallkey-project/);
  a.match(visitor,/星河小组/);
  const guestFile=path.join(tmp,'export.html');fs.writeFileSync(guestFile,visitor);
  const guest=await context.newPage();await guest.goto(pathToFileURL(guestFile).href);
  const g=s=>guest.locator(s);
  await g('#plan').evaluate(img=>img.decode());a.equal(await g('.pin').count(),61);
  await g('#search').fill('星河');a.deepEqual(await g('#card span').allTextContents(),['海风装订','星河小组']);
  await g('#search').fill('拾贝');a.match(await g('#card h2').innerText(),/暂无图上位置/);
  await g(pin('P1')).click();a.equal(await g('#card p').innerText(),'服务台');
  await guest.close();
  await openProject({...first,model:{...first.model,width:1201}});await waitDialog('文件未载入');
  a.match(await text('#dialogContent'),/底图尺寸/);await click('#cancel');
  await openProject({...first,model:{...first.model,boxes:[{...first.model.boxes[0],x:1199}]}});
  await waitDialog('文件未载入');a.match(await text('#dialogContent'),/超出/);await click('#cancel');
  await setFile('#imageFile','broken.png','image/png',[1,2,3,4]);await waitDialog('文件未载入');
  await click('#cancel');a.deepEqual((await project()).model,changed.model);
  await openProject(first);await waitDialog('打开工程');await key('Escape');
  a.deepEqual((await project()).model,changed.model);
  await openProject(first);await waitDialog('打开工程');await click('#confirm');
  a.deepEqual((await project()).model,first.model);a.ok(await q('#undo').isDisabled());
  const jpg=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=1200;c.height=800;
    const ctx=c.getContext('2d');ctx.fillStyle='#eadfc9';ctx.fillRect(0,0,1200,800);
    ctx.fillStyle='#204467';ctx.fillRect(75,35,1000,660);
    return c.toDataURL('image/jpeg').split(',')[1];
  });
  const upload=()=>setFile('#imageFile','private_name.jpeg','image/jpeg',Buffer.from(jpg,'base64'));
  await upload();await waitDialog('用底图新建');await click('#confirm');a.match(await text('#error'),/标题/);
  await fill('#newTitle','试验场地');await click('#confirm');
  const empty=await project();
  a.equal(empty.model.width,1200);a.equal(empty.model.height,800);
  a.ok(empty.image.startsWith('data:image/png;base64,'));a.notEqual(empty.image,first.image);
  await openProject({...first,image:empty.image});await waitDialog('文件未载入');
  a.match(await text('#dialogContent'),/工程底图校验不符/);await click('#cancel');
  a.equal(empty.model.people.length,0);a.equal(empty.model.boxes.length,0);
  a.ok(await q('#undo').isDisabled());a.ok(await q('#redo').isDisabled());
  await click('#export');a.match(await text('#dialogContent'),/地图为空/);await click('#cancel');
  await click('#add');await clickBoard();
  async function clickBoard(){
    const b=await q('#board').boundingBox();
    await q('#board').click({position:{x:b.width*0.2,y:b.height*0.25}});
    a.ok(Math.abs(Number(await q('#x').inputValue())-240)<=2);
    a.ok(Math.abs(Number(await q('#y').inputValue())-200)<=2);
  }
  await fields({identifier:'008',x:1020,y:740,w:56,h:60,count:3,gap:7});await click('#apply');
  a.match(await text('#fieldMsg'),/超出/);a.equal(await q('.pin').count(),0);
  await fill('#gap','6');await click('#apply');
  const batch=await project();a.deepEqual(batch.model.boxes.map(b=>[b.id,b.x]),[['008',1020],['009',1082],['010',1144]]);
  await click('#undo');a.equal(await q('.pin').count(),0);await click('#redo');a.equal(await q('.pin').count(),3);
  await click('#add');await fields({identifier:'P1',x:10,y:10,w:80,h:50});
  await choose('#type','facility');await fill('#label','回收台');await click('#apply');a.match(await text('#who'),/回收台/);
  await click('#add');await fields({identifier:'北001',x:90,y:10,w:80,h:50,count:3,gap:4});
  await choose('#direction','column');await click('#apply');
  a.deepEqual((await project()).model.boxes.slice(-3).map(b=>b.y),[10,64,118]);
  await click('#rename');await fill('#name','小场地 <试用>');await click('#confirm');a.equal(await text('#title'),'小场地 <试用>');
  await acceptRoster('008\t白鲸\n009\t白鲸\n010\t新摊\n010\t共享');
  const next=await project();a.doesNotMatch(JSON.stringify(next),/private_name|青雨工作室/);
  await setFile('#imageFile','sample.png','image/png',Buffer.from(first.image.split(',')[1],'base64'));
  await waitDialog('用底图新建');await fill('#newTitle','新图');await click('#confirm');
  a.equal(await q('.pin').count(),0);a.ok(await q('#undo').isDisabled());
  await openProject(next);await waitDialog('打开工程');await click('#confirm');
  a.deepEqual((await project()).model,next.model);a.ok(await q('#undo').isDisabled());
  await page.evaluate(()=>{
    const original=File.prototype.arrayBuffer,read=HallImage.read;
    HallImage.read=async file=>{
      try{return await read(file);}
      finally{window.readDone=true;}
    };
    File.prototype.arrayBuffer=function(){
      File.prototype.arrayBuffer=original;
      return new Promise(resolve=>{window.releaseRead=()=>resolve(original.call(this));});
    };
  });
  await upload();await waitDialog('正在检查文件');await page.waitForFunction(()=>typeof window.releaseRead==='function');
  await click('#cancel');await click('#rename');await fill('#name','后来修改');await click('#confirm');
  await page.evaluate(()=>window.releaseRead());
  await page.waitForFunction(()=>window.readDone===true);
  a.ok(!await q('#modal').isVisible());a.equal(await text('#title'),'后来修改');
  a.deepEqual((await project()).model.boxes,next.model.boxes);
  console.log('PASS roster delta, removals, blocked issues, public export, project reopen, JPEG/PNG swaps, batch placement and cancellation');
  const generate=async(width,height,full)=>{
    const body=await page.evaluate(async({width,height,full})=>{
      const c=document.createElement('canvas');c.width=width;c.height=height;
      const context=c.getContext('2d');context.fillStyle='#075a4a';context.fillRect(0,0,2,2);
      const image=c.toDataURL();
      const boxes=[],people=[];
      for(let i=0;i<(full?400:1);i++){
        const id='N'+String(i+1).padStart(3,'0');
        const x=full?i%20*60:width-4,y=full?Math.floor(i/20)*40:height-4;
        boxes.push({id,x,y,w:full?60:4,h:full?40:4,label:''});
        for(let j=1;j<=5;j++)people.push({id,name:'模拟摊主 '+id+'-'+j});
      }
      const model={title:'边界演示',width,height,boxes,people};
      return HallProject.stringify(model,image);
    },{width,height,full});
    await openProject(JSON.parse(body));await waitDialog('打开工程');await click('#confirm');
    await q('#picture').evaluate(el=>el.decode());
    await click('#fit');
    a.ok(await q('#frame').evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1));
  };
  const onMap=async tab=>tab.evaluate(()=>{
    const b=document.querySelector('.pin[aria-pressed=true]').getBoundingClientRect();
    const f=document.querySelector('#frame').getBoundingClientRect();
    return b.width>=23&&b.height>=23&&b.left>=f.left-1&&b.top>=f.top-1&&b.bottom<=f.bottom+1&&b.right<=f.right+1;
  });
  const checkGuest=async full=>{
    await click('#export');await click('#safe');const html=await download('#confirm');
    const file=path.join(tmp,full?'full.html':'narrow.html');fs.writeFileSync(file,html);
    const g=await context.newPage();await g.setViewportSize({width:320,height:800});
    await g.goto(pathToFileURL(file).href);await g.locator('#plan').evaluate(el=>el.decode());
    a.ok(await g.locator('#frame').evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1));
    if(full){
      a.equal(await g.locator('.pin').count(),400);a.match(await g.locator('#count').innerText(),/2000 条/);
      await g.locator('#search').fill('模拟摊主 N400-5');
      a.equal(await g.locator('#card span').count(),5);
      a.equal(await g.locator('.pin[aria-pressed=true]').getAttribute('data-id'),'N400');
    }
    await g.locator('#locate').click();a.ok(await onMap(g),'visitor zoom to selected');
    await g.close();
  };
  await width(320);await generate(64,6144,false);await click('#locate');
  a.ok(await onMap(page),'tall map zoom to selected');await checkGuest(false);
  await generate(6144,64,false);await click('#locate');
  a.ok(await onMap(page),'wide map zoom to selected');await checkGuest(false);
  await width(1400);await generate(1200,800,true);
  a.equal(await q('.pin').count(),400);a.match(await text('#summary'),/2000 条/);
  await fill('#search','N400-5');await click(entry('N400'));a.equal(await q('#who span').count(),5);
  await click('#locate');a.ok(await onMap(page));
  const max=await project();a.equal(max.model.people.length,2000);a.equal(max.model.boxes.length,400);
  await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=1200;c.height=800;
    const ctx=c.getContext('2d');ctx.drawImage(document.querySelector('#picture'),0,0);
    if(!ctx.getImageData(10,10,1,1).data.every(x=>x===255))throw Error('transparent pixels should become opaque white');
  });
  await checkGuest(true);
  await click('#add');await fields({identifier:'N401',x:0,y:0,w:4,h:4});await click('#apply');
  a.match(await text('#fieldMsg'),/400/);await click('#cancelEdit');
  await click('#roster');await fill('#rows',await q('#rows').inputValue()+'\nN401\t超出上限');
  await click('#confirm');a.match(await text('#error'),/2,000/);await click('#cancel');
  a.deepEqual((await project()).model,max.model);
  console.log('PASS 400 positions, 2000 entries, transparent PNG flattened, extreme portrait and landscape to 4px targets');
  a.deepEqual(fs.readFileSync(source),original);
  console.log('PASS isolated editor, mobile, keyboard, filters, drag and history');
}).catch(e=>{console.error(e);process.exitCode=1;});
