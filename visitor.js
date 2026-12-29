(function(root){
  'use strict';
  const markup='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'sha256-@HASH@\'; base-uri \'none\'; form-action \'none\'">'+
    '<title>寻摊 · 离线场地图</title><style>@CSS@</style></head><body>'+
    '<header><div class="wrap between"><div class="brand"><b>寻摊</b><span>观众版</span></div><span>离线场地图</span></div></header>'+
    '<main class="wrap"><h1 id="title"></h1><p class="note" id="count"></p><div class="columns">'+
    '<section id="index"><label for="search">搜索编号或展示名</label><input type="search" id="search" autocomplete="off" maxlength="90" placeholder="输入摊位、设施或展示名">'+
    '<div class="between"><select id="category" aria-label="筛选"><option value="all">全部</option><option value="shared">共享摊位</option><option value="facility">公共地点</option><option value="missing">暂无图上位置</option></select><small id="matches" role="status"></small></div>'+
    '<div id="list"></div><button id="clear">清除筛选</button></section>'+
    '<div class="area"><section id="card" tabindex="-1" aria-label="当前地点" aria-live="polite"></section>'+
    '<section class="map"><div class="between"><h2>场地示意</h2><div class="tools"><button id="locate">放大选中</button><button id="out" aria-label="缩小">−</button><button id="fit">全图</button><button id="in" aria-label="放大">＋</button></div></div>'+
    '<div id="frame" tabindex="0" aria-label="地图滚动区域"><div id="board"><img alt="活动场地底图" id="plan"><div id="markers"></div></div></div>'+
    '<p class="note">点选编号查看所有展示名。橙色为选中位置，虚线框为公共地点。标记太小时请从列表定位，再按 ＋ 放大。</p></section></div></div>'+
    '<footer>图上位置仅供索引，请以现场标识为准。<button id="license">查看器许可</button></footer></main>'+
    '<dialog id="legal"><button id="close">关闭</button><p>本许可适用于查看器软件。图像与名单权利归其各自权利人。</p><pre id="notice"></pre></dialog>';
  const css=[
    '*{box-sizing:border-box}body{margin:0;background:#f4f4eb;color:#193e34;font:15px/1.58 system-ui,"Microsoft YaHei",sans-serif}',
    'h1,h2,p{margin:0}h1{font-size:28px;margin-top:19px;overflow-wrap:anywhere}h2{font-size:18px}',
    'button,input,select{font:inherit;border:1px solid #b8ccc0;color:inherit;border-radius:7px;padding:7px 12px;background:white;min-width:0}button,select{cursor:pointer}button:hover{background:#e3eee1}button:disabled{opacity:.45}',
    ':focus-visible{outline:3px solid #2b78bf;outline-offset:2px}.wrap{width:min(94%,1340px);margin:auto}.between,.tools,.brand,footer{display:flex;align-items:center;gap:9px;flex-wrap:wrap}.between,footer{justify-content:space-between}',
    'header{background:#143f36;color:white;padding:15px 0;font-size:13px}.brand b{font-size:23px;font-weight:750;letter-spacing:.13em}.brand span{background:#fee398;color:#3e4117;border-radius:5px;padding:2px 8px}',
    '.note,small,footer{color:#51685e;font-size:13px}.columns{display:grid;grid-template-columns:minmax(285px,.77fr) minmax(0,2fr);gap:16px;align-items:start;margin-top:16px}',
    'section{background:#fffefa;border:1px solid #d4dfd4;border-radius:14px;padding:17px;min-width:0}#search{width:100%;margin:7px 0 10px}#category{font-size:13px}#list{max-height:64vh;overflow:auto;margin:13px -5px 9px;padding:3px 5px}',
    '.item{display:grid;grid-template-columns:minmax(60px,24%) 1fr;align-items:baseline;gap:10px;text-align:left;width:100%;margin-bottom:6px;overflow-wrap:anywhere;background:white;color:#344b42;font-size:14px;padding:10px 9px;border-color:#d8e2d6}',
    '.item b{color:#164a3b;font:650 16px Consolas,monospace}.item[aria-current=true]{border-color:#af441f;background:#fff1db;box-shadow:inset 3px 0 #be5424}#clear,footer button{font-size:13px}',
    '.area{display:grid;gap:12px;min-width:0}#card{scroll-margin:12px;background:#17493b;color:white}#card h2{font-size:22px;color:#ffe0a2;overflow-wrap:anywhere}#card span{display:inline-block;overflow-wrap:anywhere;max-width:100%;border-radius:7px;background:#29584b;padding:6px 11px;margin:7px 6px 0 0}#card p{margin-top:5px}#card button{background:transparent;color:white;border-color:#9ab6a3;font-size:13px}',
    '#frame{margin:14px 0 10px;overflow:auto;max-height:70vh;min-height:80px;background:#e9e9d7;border-radius:6px}#board{position:relative;width:100%;margin-inline:auto}#plan{width:100%;display:block}#markers{position:absolute;inset:0}',
    '.pin{position:absolute;display:grid;place-items:center;background:#167255df;border:1px solid #134f3e;color:white;padding:0;font:700 14px/1 Consolas,monospace;border-radius:3px;white-space:nowrap;overflow:hidden}',
    '.pin.poi{background:#fff7dd;color:#305448;border:2px dashed #417967}.pin[aria-pressed=true]{background:#d85c29;color:white;box-shadow:inset 0 0 0 2px #ffed9a;z-index:2}.pin:hover{background:#103c31;color:white}.pin:focus-visible{z-index:3}#in,#out{font-size:18px;padding:4px 13px}',
    '.pin.tiny{border:0}footer{padding:18px 0 26px}dialog{width:min(92%,650px);max-height:80dvh;border:none;border-radius:12px;padding:20px}pre{white-space:pre-wrap;overflow-wrap:anywhere}dialog::backdrop{background:#162d24a8}',
    '.pin[aria-pressed=true]{outline:2px solid #963811;outline-offset:2px;background:#b2461c}.pin:focus-visible{outline:3px solid #2b78bf}button[aria-disabled=true]{opacity:.46;cursor:default}#card{max-height:44vh;overflow:auto}',
    '@media(max-width:830px){.columns{grid-template-columns:minmax(0,1fr);gap:10px}section{padding:12px}#list{max-height:180px}h1{font-size:23px}#card h2{font-size:19px}.map .note{font-size:12px}input{font-size:16px}}'
  ].join('\n');
  function run(){
    'use strict';
    const $=id=>document.getElementById(id);
    const put=(k,t)=>{$(k).textContent=t;};
    const {title,picture,items,notice}=JSON.parse($('publicData').textContent);
    const positions=items.filter(x=>x.x!==undefined);
    const normalize=s=>s.normalize('NFKC').toLowerCase().trim();
    const terms=items.map(r=>[r.id,r.label||'',...r.names].map(normalize));
    const pins=new Map(),buttons=new Map();
    let current=items.find(x=>x.x!==undefined&&x.names.length>1)||positions[0],zoom=1;
    const on=(key,f)=>$(key).addEventListener('click',f);
    const el=(tag,t,cls='')=>{const x=document.createElement(tag);x.textContent=t;x.className=cls;return x;};
    const what=r=>r.label||r.names.join('、')||'未关联名单';
    const place=r=>r.x===undefined?'暂无图上位置':r.label?'公共地点':r.names.length>1?'共享摊位':'摊位';
    document.title=title+' · 寻摊';put('title',title);put('notice',notice);
    put('count',positions.length+' 个图上位置 · '+items.reduce((n,x)=>n+x.names.length,0)+' 条展示记录 · '+items.filter(x=>x.x===undefined).length+' 个编号尚未标位置');
    $('plan').src=picture;
    const board=$('board'),frame=$('frame');
    function fitWidth(){
      const img=$('plan'),maxHeight=Math.max(1,parseFloat(getComputedStyle(frame).maxHeight)-1);
      return Math.min(frame.offsetWidth,maxHeight*img.naturalWidth/img.naturalHeight);
    }
    function resize(){
      const img=$('plan');
      $('locate').disabled=!pins.has(current)||!img.naturalWidth;
      if(!img.naturalWidth)return;
      const base=fitWidth(),cap=Math.max(16,2**Math.ceil(Math.log2(6*img.naturalWidth/base)));
      zoom=Math.min(zoom,cap);board.style.width=base*zoom+'px';
      board.style.marginBlock=Math.max(0,(80-base*zoom*img.naturalHeight/img.naturalWidth)/2)+'px';
      $('out').setAttribute('aria-disabled',String(zoom===1));$('in').setAttribute('aria-disabled',String(zoom===cap));
      const w=board.clientWidth,h=board.clientHeight;
      for(const [r,b] of pins){
        b.classList.toggle('tiny',r.w*w<5||r.h*h<5);
        const units=[...r.id].reduce((sum,ch)=>sum+(ch.codePointAt(0)<128?0.67:1.05),0);
        const fit=Math.floor(Math.min(16,0.72*r.h*h,(r.w*w-3)/units));
        b.textContent=fit>=10?r.id:'';b.style.fontSize=Math.max(10,fit)+'px';
      }
      const hit=pins.get(current);
      if(!hit)return;
      frame.scrollLeft=hit.offsetLeft+(hit.offsetWidth-frame.clientWidth)/2;
      frame.scrollTop=hit.offsetTop+(hit.offsetHeight-frame.clientHeight)/2;
    }
    function render(scroll=false){
      for(const [r,b] of pins)b.setAttribute('aria-pressed',String(current===r));
      for(const [r,b] of buttons)b.setAttribute('aria-current',String(current===r));
      const card=$('card');card.replaceChildren();card.scrollTop=0;
      const back=el('button','返回查找');
      back.addEventListener('click',()=>{(buttons.get(current)||$('search')).focus();});
      const row=el('div','','between');
      row.append(el('h2',current?current.id+' · '+place(current):'没有匹配的地点'),back);card.append(row);
      if(current){
        if(current.label)card.append(el('p',current.label));
        else if(!current.names.length)card.append(el('p','此编号未关联名单。'));
        for(const name of current.names)card.append(el('span',name));
      }
      const rowButton=buttons.get(current),list=$('list');
      if(rowButton){
        const rect=rowButton.getBoundingClientRect(),pane=list.getBoundingClientRect();
        if(rect.top<pane.top||rect.bottom>pane.bottom)list.scrollTop+=rect.top-pane.top-4;
      }
      resize();
      if(scroll){card.focus({preventScroll:true});card.scrollIntoView({block:'nearest'});}
    }
    function filter(selectFirst=true){
      const key=normalize($('search').value),type=$('category').value;
      const rows=items.filter((r,i)=>(!key||terms[i].some(t=>t.includes(key)))&&
        (type==='all'||type==='shared'&&r.names.length>1||type==='facility'&&r.label||type==='missing'&&r.x===undefined));
      const exact=$('search').value.trim();
      const rank=r=>r.id===exact?0:normalize(r.id)===key?1:2;
      if(key)rows.sort((a,b)=>rank(a)-rank(b));
      if(selectFirst)current=rows[0]||null;
      buttons.clear();$('list').replaceChildren();
      for(const r of rows){
        const b=el('button','','item');b.dataset.id=r.id;
        const text=el('span',what(r));
        if(r.x===undefined)text.append(el('small',' · 暂无图上位置'));
        b.append(el('b',r.id),text);b.addEventListener('click',()=>{current=r;render(true);});
        buttons.set(r,b);$('list').append(b);
      }
      put('matches',rows.length+' 个编号');
      if(!rows.length)$('list').append(el('p','未找到。请试试其他字词。'));
      $('list').scrollTop=0;render();
    }
    function clear(){ $('search').value='';$('category').value='all'; }
    for(const r of positions){
      const b=el('button',r.id,'pin'+(r.label?' poi':''));
      b.dataset.id=r.id;b.setAttribute('aria-label',r.id+' · '+what(r));b.title=r.id+' · '+place(r);
      for(const [field,k] of [['left','x'],['top','y'],['width','w'],['height','h']])b.style[field]=(100*r[k])+'%';
      b.addEventListener('click',()=>{
        current=r;
        if(!buttons.has(r)){clear();filter(false);}
        render(true);
      });
      $('markers').append(b);pins.set(r,b);
    }
    on('locate',()=>{
      if(!pins.has(current))return;
      const min=Math.min(current.w,current.h*$('plan').naturalHeight/$('plan').naturalWidth);
      zoom=Math.max(zoom,2**Math.ceil(Math.log2(46/(fitWidth()*min))));
      resize();
    });
    on('in',()=>{zoom*=2;resize();});
    on('out',()=>{zoom=Math.max(1,zoom/2);resize();});
    on('fit',()=>{zoom=1;resize();frame.scrollTop=0;frame.scrollLeft=0;});
    on('clear',()=>{clear();filter();$('search').focus();});
    $('search').addEventListener('input',()=>filter());
    $('category').addEventListener('change',()=>filter());
    on('license',()=>$('legal').showModal());on('close',()=>$('legal').close());
    window.addEventListener('resize',()=>{
      resize();
      const row=buttons.get(current),pane=$('list');
      if(row){
        const a=row.getBoundingClientRect(),b=pane.getBoundingClientRect();
        if(a.top<b.top||a.bottom>b.bottom)pane.scrollTop+=a.top-b.top-4;
      }
    });
    $('plan').addEventListener('load',resize);filter(false);
    if($('plan').complete)resize();
  }
  function payload(m,picture,notice){
    const core=typeof module==='object'&&module.exports?require('./core.js'):root.HallKey;
    const items=core.directory(m).map(r=>r.x===undefined?r:
      {...r,x:r.x/m.width,y:r.y/m.height,w:r.w/m.width,h:r.h/m.height});
    requireData(picture,core.MAX.image);
    return {title:m.title,picture,items,notice};
  }
  function requireData(image,limit){
    if(typeof image!=='string'||image.length>limit||!image.startsWith('data:image/png;base64,')||/[^A-Za-z0-9+/=]/.test(image.slice(22)))
      throw Error('请使用已核验的 PNG 底图');
  }
  async function build(m,picture,notice){
    // Only current public fields. The inert JSON is escaped before insertion.
    const json=JSON.stringify(payload(m,picture,notice)).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
    const script='('+run.toString().replace(/\r\n?/g,'\n')+')();';
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(script));
    const sha=btoa(String.fromCharCode(...new Uint8Array(hash))),end='</scr'+'ipt>';
    return markup.replace('@CSS@',css).replace('@HASH@',sha)+'<script type="application/json" id="publicData">'+json+end+
      '<script>'+script+end+'</body></html>';
  }
  const api={payload,build};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.HallVisitor=api;
})(globalThis);
