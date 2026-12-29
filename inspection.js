(function(root){
  'use strict';
  const C=root.HallKey||require('./core.js');
  function inspect(m){
    const report=C.review(m),{roster,byId,conflicts,warnings}=report;
    const flagged=new Set();
    for(const c of conflicts){
      if(c.index!==undefined)flagged.add(c.index);
      if(c.other!==undefined)flagged.add(c.other);
      if(c.ids)for(const i of c.ids)flagged.add(i);
    }
    const rows=m.boxes.map((b,i)=>{
      const names=roster.get(b.id)||[];
      const tags=[];
      if(names.length>1)tags.push('shared');
      if(flagged.has(i))tags.push('conflict');
      if(b.label)tags.push('place');
      else if(!names.length)tags.push('vacant');
      return {id:b.id,index:i,names,label:b.label,tags};
    });
    for(const [id,names] of roster)if(!byId.has(id))
      rows.push({id,index:-1,names,label:'',tags:names.length>1?['unplaced','shared']:['unplaced']});
    const summary=m.boxes.length+' 个位置 · '+m.people.length+' 条展示记录 · '+
      warnings.filter(r=>r.kind==='shared').length+' 个共享编号 · '+
      warnings.filter(r=>r.kind==='unplaced').length+' 个编号尚未标图';
    return {...report,flagged,rows,summary};
  }
  function matches(rows,search,tag){
    const normalize=s=>s.trim().normalize('NFKC').toLowerCase();
    const key=normalize(search);
    const result=rows.filter(r=>(tag==='all'||r.tags.includes(tag))&&
      (!key||[r.id,r.label,...r.names].some(s=>normalize(s).includes(key))));
    const rank=r=>r.id===search.trim()?0:normalize(r.id)===key?1:2;
    if(key)result.sort((a,b)=>rank(a)-rank(b));
    return result;
  }
  function explain(c){
    switch(c.kind){
      case 'empty':return '地图为空，请至少标一个位置。';
      case 'overlap':return c.id+'（位置 '+(c.index+1)+'）与 '+c.otherId+'（位置 '+(c.other+1)+'）重叠';
      case 'facility':return c.id+' 既是设施又有关联展示名';
      case 'duplicate':return c.id+' 在位置 '+c.ids.map(i=>i+1).join('、')+' 重复';
      case 'shared':return c.id+' 有 '+c.count+' 条展示记录';
      case 'unplaced':return c.id+' 在名册中，尚未标位置';
      case 'vacant':return c.id+' 已标位置，未关联展示名';
    }
  }
  function point(x,y,board,m){
    return {x:Math.round((x-board.left)*m.width/board.width),y:Math.round((y-board.top)*m.height/board.height)};
  }
  function move(box,x,y,m){
    return {...box,x:Math.max(0,Math.min(x,m.width-box.w)),y:Math.max(0,Math.min(y,m.height-box.h))};
  }
  const api={inspect,matches,explain,point,move};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.HallInspect=api;
})(globalThis);
