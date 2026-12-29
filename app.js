(function(){
  'use strict';
  const C=HallKey,I=HallInspect,P=HallProject;
  const $=id=>document.getElementById(id);
  const put=(id,t)=>{$(id).textContent=t;};
  const on=(id,fn)=>$(id).addEventListener('click',fn);
  const el=(tag,t='',cls='')=>{const n=document.createElement(tag);n.textContent=t;n.className=cls;return n;};
  const val=id=>$(id).value;
  const set=(id,v)=>{$(id).value=String(v);};
  const frame=$('frame'),board=$('board'),list=$('list'),modal=$('modal'),content=$('dialogContent');
  const coords=['x','y','w','h'],names=['横坐标','纵坐标','宽度','高度'];
  const labels={shared:'共享',vacant:'未关联名册',unplaced:'未标位置',place:'设施',conflict:'冲突'};
  const placeHelp='选中后拖动或用方向键移动，按住 Shift 每次移 10 像素。底图上的文字不会随标记改变。';
  let session,report,saved,demo=false,adding=false,edited=false,raw=false,zoom=1,drag=null;
  let action,dialogId=0,requested=null;
  const m=()=>session.model;
  const selected=()=>m().boxes[session.selected];
  function status(text,error=false){
    put('status',text);$('status').parentElement.classList.toggle('error',error);
  }
  function showDirty(){
    const pending=adding||edited;
    const verify=m()!==saved&&m()===requested&&!pending;
    $('saved').hidden=!verify;
    put('dirty',pending?'位置草稿待处理':verify?'请核实下载':m()!==saved?'尚未另存':'');
    $('dirty').classList.toggle('pending',pending||m()!==saved);
    $('cancelEdit').hidden=!pending;
  }
  function ready(){
    if(modal.open||drag)return false;
    if(!adding&&!edited)return true;
    put('fieldMsg','请先保存或取消位置草稿。');
    $('cancelEdit').focus();
    return false;
  }
  function openDialog(title,nodes,confirm='',fn=null){
    dialogId++;action=fn;
    put('dialogTitle',title);put('error','');put('confirm',confirm);
    put('cancel',confirm?'取消':'关闭');
    $('confirm').hidden=!confirm;$('confirm').disabled=false;
    content.replaceChildren(...nodes);
    if(!modal.open)modal.showModal();
    modal.scrollTop=0;
    $('cancel').focus({preventScroll:true});
    return dialogId;
  }
  function close(){
    dialogId++;action=null;modal.close();content.replaceChildren();
  }
  on('cancel',close);
  modal.addEventListener('cancel',e=>{e.preventDefault();close();});
  on('confirm',async()=>{
    if(!action||$('confirm').disabled)return;
    const id=dialogId;
    put('error','');$('confirm').disabled=true;
    try{await action();}
    catch(err){
      if(id!==dialogId||!modal.open)return;
      put('error',err.message);$('error').scrollIntoView({block:'nearest'});
    }finally{if(id===dialogId)$('confirm').disabled=false;}
  });
  function apply(patch,selection,message,focus=false){
    const changed=session.change(patch,selection);
    adding=edited=false;
    render();
    status(changed?message:'内容没有变化。');
    if(focus)focusPin(true);
  }
  function download(data,type,filename){
    const url=URL.createObjectURL(new Blob([data],{type}));
    const a=el('a');a.href=url;a.download=filename;document.body.append(a);
    a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),40000);
  }
  function showPins(){
    $('pins').hidden=raw;
    $('bare').setAttribute('aria-pressed',String(raw));
    put('bare',raw?'显示标记':'查看原图');
    $('ghost').hidden=true;
    board.classList.toggle('placing',adding&&!raw);
    put('mapHint',raw?'原图模式，标记暂时隐藏。点击「显示标记」返回编辑。':
      adding?'点选底图设置新位置的左上角，或直接输入矩形坐标。橙色虚线是尚未保存的首格。':placeHelp);
    if(!raw)preview();
  }
  function position(n,b){
    const {width,height}=m();
    Object.assign(n.style,{left:b.x*100/width+'%',top:b.y*100/height+'%',
      width:b.w*100/width+'%',height:b.h*100/height+'%'});
  }
  function sizeText(){
    const width=board.clientWidth/m().width,height=board.clientHeight/m().height;
    for(const [i,pin] of [...$('pins').children].entries()){
      const b=m().boxes[i];
      pin.classList.toggle('tiny',b.w*width<5||b.h*height<5);
      const units=[...b.id].reduce((sum,ch)=>sum+(ch.codePointAt(0)<128?0.67:1.05),0);
      const fit=Math.floor(Math.min(16,0.72*b.h*height,(b.w*width-3)/units));
      pin.textContent=fit>=10?b.id:'';pin.style.fontSize=Math.max(10,fit)+'px';
    }
  }
  function center(n){
    if(!n||raw)return;
    frame.scrollLeft=n.offsetLeft+(n.offsetWidth-frame.clientWidth)/2;
    frame.scrollTop=n.offsetTop+(n.offsetHeight-frame.clientHeight)/2;
  }
  function focusPin(focus=false){
    const pin=$('pins').children[session.selected];
    if(pin&&!raw){
      if(focus)pin.focus({preventScroll:true});
      center(pin);
    }
  }
  function fitWidth(){
    const height=Math.max(1,parseFloat(getComputedStyle(frame).maxHeight)-1);
    return Math.min(frame.offsetWidth,height*m().width/m().height);
  }
  function scale(value){
    const base=fitWidth(),cap=Math.max(16,2**Math.ceil(Math.log2(6*m().width/base)));
    zoom=Math.max(1,Math.min(cap,value));
    board.style.width=base*zoom+'px';put('scale',zoom+'×');
    board.style.marginBlock=Math.max(0,(80-base*zoom*m().height/m().width)/2)+'px';
    $('minus').setAttribute('aria-disabled',String(zoom===1));
    $('plus').setAttribute('aria-disabled',String(zoom===cap));
    sizeText();
    if(adding&&!$('ghost').hidden)center($('ghost'));
    else focusPin();
  }
  function drawPins(){
    const pins=document.createDocumentFragment();
    m().boxes.forEach((b,index)=>{
      const n=el('button',b.id,'pin'+(b.label?' poi':'')+(report.flagged.has(index)?' clash':''));
      n.dataset.index=index;n.dataset.id=b.id;
      n.title=b.id+' · '+(b.label||report.roster.get(b.id)?.join('、')||'未关联名册');
      n.setAttribute('aria-label',n.title+(report.flagged.has(index)?' · 冲突':''));
      n.setAttribute('aria-pressed',String(!adding&&index===session.selected));
      n.tabIndex=adding?-1:0;
      position(n,b);pins.append(n);
    });
    $('pins').replaceChildren(pins);sizeText();showPins();
  }
  function showList(reveal=true){
    const rows=I.matches(report.rows,val('search'),val('filter'));
    put('matches',rows.length+' 项');
    const fragment=document.createDocumentFragment();let current;
    for(const r of rows){
      const n=el('button','','entry');
      n.dataset.index=r.index;n.dataset.id=r.id;
      const title=r.id+(report.byId.get(r.id)?.length>1?' · 位置 '+(r.index+1):'');
      n.append(el('b',title),el('span',[r.label,...r.names].filter(Boolean).join('、')||'未关联名册'));
      if(r.tags.length)n.append(el('small',r.tags.map(t=>labels[t]).join(' · ')));
      const active=r.index>=0&&!adding&&r.index===session.selected;
      if(active)current=n;
      n.setAttribute('aria-current',String(active));fragment.append(n);
    }
    if(!rows.length)fragment.append(el('p','暂无匹配项。','hint'));
    list.replaceChildren(fragment);
    if(!reveal){list.scrollTop=0;return;}
    revealEntry(current);
  }
  function revealEntry(current){
    if(current){
      const a=current.getBoundingClientRect(),b=list.getBoundingClientRect();
      if(a.top<b.top||a.bottom>b.bottom)list.scrollTop+=a.top-b.top-4;
    }
  }
  function clearFilter(){set('filter','all');set('search','');}
  function choose(index,fromList=false){
    if(!ready())return;
    raw=false;session.select(index);
    if(!fromList&&!list.querySelector('[data-index="'+index+'"]'))clearFilter();
    render();focusPin(true);
    status('选中 '+selected().id+'，可用方向键微调。');
    if(fromList&&window.innerWidth<=1180)$('map').scrollIntoView({block:'start'});
  }
  function showDetails(seed){
    const b=seed||selected();
    $('fields').hidden=!b;
    $('remove').hidden=adding;
    put('fieldMsg','');put('editTitle',adding?'标新位置':b?'当前位置':'位置编辑');
    put('apply',adding?'添加位置':'保存位置');
    const who=$('who');who.replaceChildren();
    if(!b){
      who.append(el('p','先点「＋ 标位置」，或在查找中选择一个待标的编号。'));
      put('tip','');return;
    }
    if(adding)who.append(el('p','点图设左上角，或填入下方坐标。'));
    else who.append(el('b',b.id+' · '+(b.label||'摊位')));
    const group=report.roster.get(b.id)||[];
    if(group.length){
      const box=el('div');
      for(const name of group)box.append(el('span',name));
      who.append(box);
    }else if(!b.label&&!adding)who.append(el('p','未关联名册'));
    if(!adding&&report.flagged.has(session.selected))who.append(el('p','有冲突，请查看复核。','danger'));
    set('identifier',b.id);set('label',b.label);set('type',b.label?'facility':'stall');
    for(const k of coords)set(k,b[k]);
    set('count',1);set('gap',0);set('direction','row');
    put('tip',adding?'编号区分大小写与前导零。设施请单独标注。':'改编号或移除位置会保留原名册。修改展示名请点「编辑名册」。');
    controls();
  }
  function controls(){
    const facility=val('type')==='facility';
    $('facility').hidden=!facility;$('label').required=facility;
    $('series').hidden=!adding||facility;
    showDirty();preview();
  }
  function geometry(){
    const b={};
    for(const [i,key] of coords.entries())b[key]=C.number(val(key),names[i],i<2?0:4);
    return b;
  }
  function preview(){
    const ghost=$('ghost');ghost.hidden=true;
    if(raw||(!adding&&!edited))return;
    try{
      const b=C.box({...geometry(),id:'X',label:''},m().width,m().height);
      position(ghost,b);ghost.hidden=false;
    }catch{/* Invalid form geometry is reported on submit. */}
  }
  function render(seed){
    report=I.inspect(m());
    put('title',m().title);put('summary',report.summary);put('dims',m().width+' × '+m().height);
    const issues=report.conflicts.length;
    put('review',issues?'复核 · '+issues+' 项冲突':'复核 · '+report.warnings.length+' 项提示');
    $('review').classList.toggle('stop',!!issues);
    $('undo').disabled=!session.past.length;$('redo').disabled=!session.future.length;
    $('locate').disabled=adding||!selected();
    $('demo').hidden=!demo;
    showDetails(seed);drawPins();showList();showDirty();
  }
  function adopt(data,example=false,initial=false){
    const index=example?data.model.boxes.findIndex(b=>b.id==='B03'):0;
    session=new P.Session(data.model,data.image,index);demo=example;
    saved=initial?session.model:null;requested=null;adding=edited=raw=false;drag=null;
    $('picture').src=session.image;
    board.style.aspectRatio=m().width+'/'+m().height;
    clearFilter();render();scale(1);frame.scrollTo(0,0);
  }
  function example(){
    const model=HallSample.market();return {model,image:HallSample.draw(model)};
  }

  function startAdd(id=''){
    if(!ready())return;
    adding=true;raw=false;
    const use=selected()&&!selected().label?selected():null;
    const seed={id,label:'',x:0,y:0,w:use?.w||Math.max(4,Math.round(m().width/12)),h:use?.h||Math.max(4,Math.round(m().height/12))};
    render(seed);
    status('正在添加位置。可以直接点图取坐标，或输入首格后批量标注。');
    $('identifier').focus();
  }
  function cancelEdit(){
    adding=edited=false;render();status('已取消草稿，没有更改已保存的位置。');
  }
  function record(){
    const seed={id:val('identifier'),...geometry(),label:val('type')==='stall'?'':C.publicText(val('label'),48,'设施名称')};
    const batch=adding&&!seed.label;
    const boxes=C.series(seed,batch?C.number(val('count'),'数量',1,100):1,
      batch?C.number(val('gap'),'间隔'):0,val('direction')==='column',m().width,m().height);
    const next=[...m().boxes],index=adding?next.length:session.selected;
    next.splice(index,adding?0:1,...boxes);
    raw=false;
    apply({boxes:next},index,'已保存 '+boxes.length+' 个位置。',true);
    if(report.conflicts.length)status('位置已保存。存在 '+report.conflicts.length+' 项冲突，解决后才能导出观众版。',true);
  }
  function remove(){
    if(!ready()||!selected())return;
    const i=session.selected,id=selected().id;
    const next=m().boxes.filter((b,index)=>index!==i);
    apply({boxes:next},Math.min(i,next.length-1),'已移除 '+id+' 的图上位置，名册未改变。可撤回。');
  }
  function movePin(destination){
    const index=session.selected;
    if(destination.x===selected().x&&destination.y===selected().y){
      status('位置未改变，标记不能越过底图。');focusPin(true);return;
    }
    const next=m().boxes.slice();next[index]=destination;
    apply({boxes:next},index,destination.id+' 已移动到 ('+destination.x+', '+destination.y+')。');
    const pin=$('pins').children[index];pin.focus({preventScroll:true});
    const rect=pin.getBoundingClientRect(),view=frame.getBoundingClientRect();
    if(rect.top<view.top||rect.bottom>view.bottom||rect.left<view.left||rect.right>view.right)center(pin);
  }
  function historyMove(forward){
    if(!ready())return;
    if(!(forward?session.redo():session.undo()))return;
    raw=false;render();focusPin();
    status((forward?'重做':'撤回')+'完成。请核对位置与名册。');
  }
  on('add',()=>startAdd());on('cancelEdit',cancelEdit);on('remove',remove);
  $('fields').addEventListener('input',()=>{edited=true;put('fieldMsg','');controls();});
  $('fields').addEventListener('submit',event=>{
    event.preventDefault();if(drag||modal.open)return;
    try{record();}catch(err){put('fieldMsg',err.message);}
  });
  on('undo',()=>historyMove(false));on('redo',()=>historyMove(true));
  on('plus',()=>scale(zoom*2));on('minus',()=>scale(zoom/2));on('fit',()=>{scale(1);frame.scrollTo(0,0);});
  on('locate',()=>{
    if(adding||!selected())return;
    raw=false;showPins();
    const min=Math.min(selected().w,selected().h);
    scale(Math.max(zoom,2**Math.ceil(Math.log2(46*m().width/(fitWidth()*min)))));
  });
  on('bare',()=>{raw=!raw;showPins();});
  on('goList',()=>$('search').focus());
  on('clear',()=>{clearFilter();showList(false);$('search').focus();});
  $('search').addEventListener('input',()=>showList(false));
  $('filter').addEventListener('change',()=>showList(false));
  on('list',e=>{
    const row=e.target.closest('.entry');if(!row)return;
    const i=Number(row.dataset.index);
    if(i<0)startAdd(row.dataset.id);else choose(i,true);
  });
  on('board',e=>{
    if(raw||drag)return;
    if(adding){
      const {x,y}=I.point(e.clientX,e.clientY,board.getBoundingClientRect(),m());
      set('x',x);set('y',y);put('fieldMsg','');preview();
      if($('ghost').hidden)put('fieldMsg','请检查坐标和宽高，首格必须完整落在底图内。');
      status('首格左上角 ('+x+', '+y+')。填写编号后点「添加位置」。');
      return;
    }
    const pin=e.target.closest('.pin');
    if(pin)choose(Number(pin.dataset.index));
  });
  $('pins').addEventListener('keydown',e=>{
    const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(!dir||e.altKey||e.metaKey||e.ctrlKey||e.target.dataset.index===undefined)return;
    e.preventDefault();
    if(!ready())return;
    const index=Number(e.target.dataset.index);
    if(index!==session.selected){choose(index);return;}
    const b=selected(),amount=e.shiftKey?10:1;
    movePin(I.move(b,b.x+dir[0]*amount,b.y+dir[1]*amount,m()));
  });
  const boardPoint=e=>I.point(e.clientX,e.clientY,board.getBoundingClientRect(),m());
  function cancelDrag(){
    if(!drag)return;
    const {pin,pointerId}=drag;drag=null;
    position(pin,selected());
    if(pin.hasPointerCapture(pointerId))pin.releasePointerCapture(pointerId);
  }
  $('pins').addEventListener('pointerdown',e=>{
    const pin=e.target.closest('.pin');
    if(!pin||e.button!==0||!e.isPrimary||drag||adding||edited||Number(pin.dataset.index)!==session.selected)return;
    drag={pin,pointerId:e.pointerId,origin:boardPoint(e),x:e.clientX,y:e.clientY};
    pin.setPointerCapture(e.pointerId);
  });
  $('pins').addEventListener('pointermove',e=>{
    if(!drag||drag.pointerId!==e.pointerId)return;
    if(!drag.next&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<3)return;
    const p=boardPoint(e),b=selected();
    drag.next=I.move(b,b.x+p.x-drag.origin.x,b.y+p.y-drag.origin.y,m());
    position(drag.pin,drag.next);
  });
  $('pins').addEventListener('pointerup',e=>{
    if(!drag||e.pointerId!==drag.pointerId)return;
    const next=drag.next;cancelDrag();
    if(next)movePin(next);
  });
  for(const kind of ['pointercancel','lostpointercapture'])$('pins').addEventListener(kind,e=>{
    if(drag?.pointerId===e.pointerId)cancelDrag();
  });
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&drag)cancelDrag();
  });
  window.addEventListener('blur',cancelDrag);
  window.addEventListener('resize',()=>{
    cancelDrag();scale(zoom);revealEntry(list.querySelector('[aria-current=true]'));
  });
  $('picture').addEventListener('load',sizeText);
  window.addEventListener('beforeunload',e=>{
    if(m()!==saved||adding||edited){e.preventDefault();e.returnValue=true;}
  });

  function detail(label,items,format,links=false,limit=Infinity){
    const group=el('details'),summary=el('summary',label+' · '+items.length),body=el('div');
    group.append(summary,body);
    const allowed=items.slice(0,limit);
    for(const entry of allowed){
      const pick=links&&entry.index!==undefined;
      const line=el(pick?'button':'p',format(entry));
      if(pick)line.addEventListener('click',()=>{close();choose(entry.index,true);});
      body.append(line);
    }
    if(items.length>limit)body.append(el('p','仅展示前 '+limit+' 项，查找中可筛选所有冲突位置。'));
    return group;
  }
  function findings(r,links=false){
    const notes=[];
    if(r.conflicts.length){
      const d=detail('阻止导出',r.conflicts,I.explain,links,80);
      d.open=true;d.classList.add('danger');notes.push(d);
    }
    for(const [kind,name] of [['unplaced','仅在名册中'],['vacant','未关联名册'],['shared','共享编号']]){
      const rows=r.warnings.filter(c=>c.kind===kind);
      if(rows.length)notes.push(detail(name,rows,I.explain,links));
    }
    return notes;
  }
  function review(){
    if(!ready())return;
    const notes=findings(report,true);
    openDialog('地图与名册复核',[el('p',report.summary),
      el('p',report.conflicts.length?'请修正冲突。可点击位置跳回地图。':'未发现阻止导出的冲突。'),
      ...notes,el('p','未标位置、未关联名册和共享编号是提示。未标位置仍会出现在观众查找中。','hint')]);
  }
  const person=p=>p.id+'　'+p.name;
  function roster(text){
    const label=el('label','两列名册 · 无表头'),input=el('textarea');
    input.id='rows';input.value=text;input.spellcheck=false;input.wrap='off';input.autocomplete='off';
    input.placeholder='A01\t公开展示名';label.append(input);
    const sep=el('button','插入制表符');
    sep.addEventListener('click',()=>{
      input.setRangeText('\t',input.selectionStart,input.selectionEnd,'end');input.focus();
    });
    openDialog('编辑公开名册',[
      el('p','从表格复制「编号」和「公开展示名」两列。每行一人，列间用制表符。共享摊位分行填写同一编号。'),
      el('p','仅粘贴可以公开的内容。请勿带入电话、报名资料或内部备注。','danger'),
      label,sep,el('p','此处会替换整份名册。留空可清空，下一步会先显示差异。','hint')
    ],'比较两版',()=>{
      const next=C.parse(input.value),r=I.inspect({...m(),people:next});
      const changes=C.diff(m().people,next),back=el('button','返回修改');
      const draft=input.value;
      back.addEventListener('click',()=>roster(draft));
      const counts='新增 '+changes.added.length+' · 撤下 '+changes.removed.length+' · 保留 '+changes.same.length;
      const notes=[el('p',counts),el('p','按编号与展示名共同匹配，换号计为撤下原记录和新增一条。地图坐标不会改变。','hint')];
      for(const [k,name] of [['removed','撤下'],['added','新增'],['same','保留']]){
        if(changes[k].length)notes.push(detail(name,changes[k],person));
      }
      if(!next.length)notes.push(el('p','新名单为空，将移除全部展示名。','danger'));
      notes.push(el('p','换版后 · '+r.summary),...findings(r),back);
      openDialog('换版前复核',notes,next.length?'替换名册':'确认清空名册',()=>{
        close();clearFilter();apply({people:next},session.selected,'已更新名册。'+counts+'。');
      });
    });
  }
  on('review',review);
  on('roster',()=>{if(ready())roster(m().people.map(p=>p.id+'\t'+p.name).join('\n'));});
  on('rename',()=>{
    if(!ready())return;
    const label=el('label','活动标题'),input=el('input');input.id='name';input.value=m().title;label.append(input);
    openDialog('修改标题',[label,el('p','最多 64 个字符单位。标题将显示在观众页，底图文字不变。','hint')],'保存标题',()=>{
      const title=C.publicText(input.value,64,'活动标题');
      close();apply({title},session.selected,'活动标题已保存。');
    });
    input.select();
  });

  function thumbnail(image){
    const img=el('img');img.alt='底图预览';img.src=image;return img;
  }
  function replacePreview(data,kind){
    const fresh=kind==='new',sample=kind==='demo';
    const label=el('label','新活动标题'),input=el('input');
    input.id='newTitle';input.placeholder='请输入活动标题';label.append(input);
    const {width,height}=data.model;
    const notes=[el('p',fresh?'将新建空白工程。即使图片尺寸相同，也不会沿用之前的坐标、名册或历史。':
      '将载入「'+data.model.title+'」。'+I.inspect(data.model).summary),
      thumbnail(data.image),el('p',width+' × '+height+' 像素。请核对图片方向和原有文字。','hint')];
    if(fresh)notes.push(label);
    notes.push(el('p','继续会替换当前工程并清空撤回记录。仍需保留时，请取消并先另存工程。','danger'));
    openDialog(fresh?'用底图新建':sample?'恢复模拟场地':'打开工程',notes,fresh?'新建工程':'替换当前工程',()=>{
      if(fresh)data.model.title=C.publicText(input.value,64,'活动标题');
      close();adopt(data,sample,!fresh);
      status(fresh?'新工程已创建。点「＋ 标位置」或「编辑名册」开始。':
        sample?'已恢复原创模拟场地。':'工程已打开，底图与位置已核验。');
    });
    if(fresh)input.focus();
  }
  function chooseFile(key,kind){
    const control=$(key);
    control.addEventListener('change',async()=>{
      const file=control.files[0];control.value='';
      if(!file||!ready())return;
      const id=openDialog('正在检查文件',[el('p','本机读取与校验中。关闭此窗口可放弃本次读入。')]);
      put('cancel','取消读取');
      try{
        let data;
        if(kind==='new'){
          const {image,width,height}=await HallImage.read(file);
          data={image,model:{title:'',width,height,boxes:[],people:[]}};
        }else data=await P.open(file);
        if(id!==dialogId||!modal.open)return;
        replacePreview(data,kind);
      }catch(err){
        if(id!==dialogId||!modal.open)return;
        openDialog('文件未载入',[el('p',err.message,'danger'),el('p','当前工程没有变化。')]);
      }
    });
  }
  chooseFile('imageFile','new');chooseFile('projectFile','project');
  on('newMap',()=>{if(ready())$('imageFile').click();});
  on('open',()=>{if(ready())$('projectFile').click();});
  on('reset',()=>{if(ready())replacePreview(example(),'demo');});
  on('save',async()=>{
    if(!ready())return;
    const model=m();
    $('save').disabled=true;
    try{
      const text=await session.project();
      if(m()!==model||!ready())return;
      download(text,'application/json;charset=utf-8','hallkey-project.json');
      requested=model;showDirty();
      status('已请求下载工程 JSON。关闭页面前请在下载目录确认文件已保存。');
    }catch(err){status(err.message,true);}
    finally{$('save').disabled=false;}
  });
  on('saved',()=>{
    if(requested!==m()||!ready())return;
    saved=m();showDirty();status('你已确认保存当前工程。之后的修改仍需重新另存。');
  });
  on('export',()=>{
    if(!ready())return;
    if(report.conflicts.length){review();return;}
    const check=el('input'),label=el('label');check.id='safe';check.type='checkbox';
    label.append(check,document.createTextNode('我已核对图片文字、标题、位置和展示名，确认有权分发且不含隐私。'));
    const notes=[el('p','「'+m().title+'」'),el('p',report.summary),
      el('p','观众文件将包含整张底图、标题、位置和全部展示名，含未标位置的记录。底图里的旧文字仍然可见。','danger'),
      thumbnail(session.image),...findings(report),
      detail('全部位置与展示名',report.rows,r=>r.id+'　'+(r.label||r.names.join('、')||'未关联名册')+(r.index<0?' · 未标位置':'')),
      label,el('p','只在本机生成 HTML。请自己打开检查，确认后再交给观众。','hint')];
    const id=openDialog('导出观众版',notes,'下载观众页',async()=>{
      if(!check.checked)throw Error('请先勾选，确认可公开分发。');
      const html=await HallVisitor.build(m(),session.image,HallNotice);
      if(dialogId!==id||!modal.open)return;
      close();download(html,'text/html;charset=utf-8','hallkey-visitor.html');
      status('已请求下载观众 HTML。请在下载目录打开并核对。工程需要另外保存。');
    });
  });
  on('help',()=>openDialog('第一次使用寻摊',[
    el('p','1　用自己的静态 PNG 或 JPEG 新建，上限 8 MiB。边长 64–6,144 像素，最多 12,582,912 像素。透明部分填白，请核对文字、方向与公开权限。'),
    el('p','2　点「＋ 标位置」后，点击底图设左上角，输入尺寸和编号。每格至少 4 × 4 像素。批量时可从 A01 开始，设置数量、间隔、方向。最多 400 个位置。'),
    el('p','3　从表格复制两列，不含表头，最多 2,000 条。左列是编号，右列为可公开展示名。区分大小写和前导零。设施只填名称。'),
    el('p','4　复核重号、叠框、未标位置及共用摊位。用方向键或拖动选中框微调。可撤回最近 40 步，打开另一工程或更换图片会清空历史。'),
    el('p','5　另存 JSON 供下次编辑。观众版是独立 HTML，包含整张图和当前名册。请在浏览器中打开，不依赖联网。'),
    el('p','场地图只供索引，无法代替现场标识、导航、安全检查或布展审批。','hint')
  ]));
  adopt(example(),true,true);
})();
