(function(root){
  'use strict';
  const MAX={file:8*1048576,image:16*1048576,project:24*1048576,boxes:400,people:2000,edge:6144,pixels:12582912};
  function requireThat(ok,message){if(!ok)throw Error(message);}
  const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  const integer=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
  function publicText(s,max,title){
    requireThat(typeof s==='string'&&s.length&&s.length<=max&&s===s.trim()&&
      !/[\p{Cc}\p{Cf}\p{Cs}\p{Zp}\p{Zl}\p{Default_Ignorable_Code_Point}\u2800]/u.test(s),
      title+'需为 1–'+max+' 个字符单位，不能有首尾空白、换行或隐藏字符');
    return s;
  }
  function id(v,label='编号'){
    requireThat(typeof v==='string'&&!/\p{Default_Ignorable_Code_Point}/u.test(v)&&/^[\p{L}\p{N}][\p{L}\p{N}._-]{0,19}$/u.test(v),
      label+'需为 1–20 个字母、汉字、数字、点、短横线或下划线，首位须为字母、汉字或数字');
    return v;
  }
  function dimensions(w,h){
    requireThat(integer(w,64,MAX.edge)&&integer(h,64,MAX.edge)&&w*h<=MAX.pixels,
      '底图边长须为 64–6,144 像素，且像素总数不超过 12,582,912');
  }
  function number(value,name,minimum=0,maximum=MAX.edge){
    requireThat(typeof value==='string'&&/^\d{1,5}$/.test(value)&&integer(Number(value),minimum,maximum),
      name+'应为 '+minimum+'–'+maximum+' 的整数');
    return Number(value);
  }
  function box(r,width,height){
    requireThat(exact(r,['id','x','y','w','h','label']),'位置字段不完整或有未知字段');
    id(r.id);if(r.label!=='')publicText(r.label,48,'设施名称');
    requireThat(integer(r.x,0,width)&&integer(r.y,0,height)&&integer(r.w,4,width)&&integer(r.h,4,height),
      r.id+' 坐标需为非负整数，宽高至少 4 像素');
    requireThat(r.x+r.w<=width&&r.y+r.h<=height,r.id+' 超出底图范围');
    return {...r};
  }
  const pair=r=>JSON.stringify([r.id,r.name]);
  function people(rows){
    requireThat(Array.isArray(rows)&&rows.length<=MAX.people,'最多 2,000 个展示项');
    const seen=new Map();
    return rows.map((r,i)=>{
      const label='第 '+(i+1)+' 项';
      requireThat(exact(r,['id','name']),label+' 字段须为编号和展示名');
      id(r.id,label+'编号');publicText(r.name,80,label+'展示名');
      const key=pair(r);
      requireThat(!seen.has(key),label+' 与第 '+seen.get(key)+' 项的编号和名称都相同');
      seen.set(key,i+1);return {id:r.id,name:r.name};
    });
  }
  function parse(text){
    requireThat(typeof text==='string'&&text.length<=384000,'粘贴文本超过 384,000 个字符单位');
    const rows=[];
    const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
    requireThat(lines.length<=3000,'名册物理行数超过 3,000');
    for(const [idx,line] of lines.entries()){
      if(line==='')continue;
      const parts=line.split('\t');
      requireThat(parts.length===2,'第 '+(idx+1)+' 行需恰有两列，列间用制表符。请勿粘贴私人报名资料');
      const [key,name]=parts;
      requireThat(!name.startsWith('"')||name.length>1&&name.endsWith('"'),
        '第 '+(idx+1)+' 行可能含跨行引号。每条展示名必须在同一行内，请去掉单元格换行');
      id(key,'第 '+(idx+1)+' 行编号');publicText(name,80,'第 '+(idx+1)+' 行展示名');
      rows.push({id:key,name});
    }
    return people(rows);
  }
  function diff(previous,next){
    const was=new Set(previous.map(pair)),now=new Set(next.map(pair));
    return {added:next.filter(x=>!was.has(pair(x))),removed:previous.filter(x=>!now.has(pair(x))),same:next.filter(x=>was.has(pair(x)))};
  }
  function series(seed,count,space,vertical,width,height){
    requireThat(integer(count,1,100)&&integer(space,0,MAX.edge)&&typeof vertical==='boolean','一排 1–100 个，间隔为非负整数');
    const first=box(seed,width,height);
    if(count===1)return [first];
    requireThat(!first.label,'设施请单独标注');
    const match=/^(.*?)([0-9]+)$/.exec(first.id);
    requireThat(match,'批量编号必须以数字结尾');
    const [,prefix,suffix]=match;
    return Array.from({length:count},(_,i)=>{
      const key=prefix+String(BigInt(suffix)+BigInt(i)).padStart(suffix.length,'0');
      return box({...first,id:key,x:first.x+(vertical?0:i*(first.w+space)),
        y:first.y+(vertical?i*(first.h+space):0)},width,height);
    });
  }
  function validate(model){
    requireThat(exact(model,['title','width','height','boxes','people']),'工程字段异常');
    const {title,width,height,boxes}=model;
    publicText(title,64,'活动标题');dimensions(width,height);
    requireThat(Array.isArray(boxes)&&boxes.length<=MAX.boxes,'地图上最多 400 个位置');
    return {title,width,height,boxes:boxes.map(b=>box(b,width,height)),people:people(model.people)};
  }
  function overlap(a,b){
    return Math.max(a.x,b.x)<Math.min(a.x+a.w,b.x+b.w)&&Math.max(a.y,b.y)<Math.min(a.y+a.h,b.y+b.h);
  }
  function review(model){
    const {boxes,people}=validate(model),byId=new Map(),roster=new Map(),conflicts=[],warnings=[];
    const add=(map,key,value)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(value);};
    for(const p of people)add(roster,p.id,p.name);
    for(const [i,b] of boxes.entries()){
      add(byId,b.id,i);
      if(b.label&&roster.has(b.id))conflicts.push({kind:'facility',index:i,id:b.id});
      for(let j=0;j<i;j++)if(overlap(b,boxes[j]))conflicts.push({kind:'overlap',index:i,other:j,id:b.id,otherId:boxes[j].id});
    }
    for(const [id,ids] of byId){
      if(ids.length>1)conflicts.push({kind:'duplicate',index:ids[0],ids,id});
      if(!roster.has(id)&&!boxes[ids[0]].label)warnings.push({kind:'vacant',index:ids[0],id});
    }
    for(const [id,names] of roster){
      if(!byId.has(id))warnings.push({kind:'unplaced',id});
      if(names.length>1)warnings.push({kind:'shared',id,count:names.length});
    }
    if(!boxes.length)conflicts.push({kind:'empty'});
    return {byId,roster,conflicts,warnings};
  }
  function directory(model){
    const {byId,roster,conflicts}=review(model);
    requireThat(conflicts.length===0,'请先排除叠框、重复编号或设施关联冲突，并至少标一个位置');
    const result=model.boxes.map(({id,x,y,w,h,label})=>({id,x,y,w,h,label,names:roster.get(id)||[]}));
    for(const [id,names] of roster)if(!byId.has(id))result.push({id,names});
    return result;
  }
  const api={MAX,dimensions,id,number,publicText,box,validate,parse,people,diff,series,overlap,review,directory};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.HallKey=api;
})(globalThis);
