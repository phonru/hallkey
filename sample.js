(function(root){
  'use strict';
  function market(){
    const names=[
      '山有来信','桂花打字铺','不眠邮局','春日版画','温室手帐','白塔图书室','浪声唱片','十七号窗','手捏月亮','拾一照相馆',
      '小店下雨了','桂圆插画','海风装订','巷尾旧书','蓝调晒印','橄榄树下','木屿拼图','云雀画报','纸胶带旅社','蒲公英车站',
      '窗边好物','橡皮章摊','花园陶艺','平行散步','彩砖与盐','一枝野蕨','白鸽帆布','鲸鱼木作','布丁地图','快乐饭团',
      '弯月面包','茶山糖屋','即兴鼓社','微风乐团','港口咖啡','蜜桃冰饮','蓝罐果酱','青李汽水','猫头鹰饼干','野餐篮子',
      '河岸布艺','铁皮小屋','秋叶挂件','织雾手作','山谷针线','陶罐灯铺','耳边小花','蜡染作坊','夏至银饰','鱼鳞织物',
      '桥下剧团','远岛模型','南方木偶','星空影社','泡泡演出队','轻帆漫画','时光剪影','灯笼折纸','云朵气球'
    ];
    const boxes=[],people=[];
    for(const [r,y] of [102,226,298,424,496,620].entries()){
      for(let n=0;n<(r===5?9:10);n++){
        const id='ABCDEF'[r]+String(n+1).padStart(2,'0');
        boxes.push({id,x:64+n*105+(n>=5?42:0)+(r===5?50:0),y,w:87,h:58,label:''});
        people.push({id,name:names[people.length]});
      }
    }
    boxes.push({id:'P1',x:64,y:712,w:170,h:54,label:'服务台'},{id:'P2',x:960,y:712,w:170,h:54,label:'休息区'});
    for(const [id,extra] of Object.entries({B03:['青雨工作室','午后小报','旧物日记'],C07:['小鹿皮具','甜梦袜坊'],E01:['星期五手作'],F06:['色铅笔社']}))
      for(const name of extra)people.push({id,name});
    people.push({id:'G01',name:'日光小刊'},{id:'G02',name:'沿河摄影'});
    return {title:'初夏纸艺与手作市集',width:1200,height:800,boxes,people};
  }
  function draw(model){
    const canvas=document.createElement('canvas');canvas.width=model.width;canvas.height=model.height;
    const c=canvas.getContext('2d');
    const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    const line=(x1,y1,x2,y2,color,w=1)=>{
      c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=w;c.stroke();
    };
    const write=(text,x,y,size,color,bold=false)=>{
      c.fillStyle=color;c.textBaseline='middle';c.textAlign='center';c.font=(bold?'bold ':'')+size+'px system-ui,sans-serif';
      c.fillText(text,x,y);
    };
    rect(0,0,1200,800,'#f5f0df');rect(30,32,1140,750,'#fffdf7');
    for(let x=45;x<1170;x+=24)line(x,34,x,781,'#f4efdf');
    for(let y=37;y<780;y+=24)line(32,y,1169,y,'#f4efdf');
    for(const [x,y,w,h] of [[29,31,1142,6],[29,31,6,750],[1165,31,6,750],[29,776,466,6],[704,776,467,6]])rect(x,y,w,h,'#7c9688');
    for(const y of [189,391,587]){
      c.setLineDash([8,10]);line(80,y,1120,y,'#d6c8a5',2);c.setLineDash([]);
    }
    for(let i=0;i<5;i++){
      const x=75+262*i;
      for(const n of [-1,1]){
        c.beginPath();c.arc(x+n*8,63+n*3,13,0,2*Math.PI);c.fillStyle=n===1?'#97ba84':'#69875b';c.fill();
      }
    }
    rect(408,39,384,46,'#fffdf7');
    write('中 庭　·　手 作 市 集',600,62,23,'#325346',true);
    write('主  入  口',600,751,24,'#35584a',true);
    write('示意图',1036,792,13,'#57705e');
    for(const b of model.boxes){
      const {x,y,w,h}=b;
      rect(x-1,y-1,w+2,h+2,'#a7ad9c');rect(x,y,w,h,'#f6efd9');
      write(b.id,x+w/2,y+h/2,22,'#677469',true);
    }
    return canvas.toDataURL('image/png');
  }
  const api={market,draw};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.HallSample=api;
})(globalThis);
