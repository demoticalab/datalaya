const {boot}=require('../h');const w=boot('datalaya.html');const E=s=>w.eval(s);E("App.loadDemo('facebook')");
console.log(E(`(()=>{const cat=baCatalog(),out=new Map();const ms=[{name:'@posts',type:'count'},...cat.filter(v=>v.type!=='text')];
 for(const m of ms)for(const b of cat){if(b.name===m.name)continue;const p=baPlan({m:m.name,agg:'mean',by:b.name,by2:'',split:'',only:{col:'',val:''}});
  if(!p.ok&&/not available/.test(p.msg)){const k=m.type+' by '+b.type;out.set(k,(out.get(k)||0)+1)}}return JSON.stringify([...out])})()`));
console.log(E(`JSON.stringify(baCatalog().filter(v=>v.type==='category').map(v=>v.name+':'+colObj(v.name)?.nuniq+(colObj(v.name)?.url?':url':'')))`));
