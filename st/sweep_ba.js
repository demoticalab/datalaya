/* Combinatorial sweep of the BAtalaya sentence on one file: every measure × every "by" (sampled),
   with and without a split, three views. Flags: thrown errors, error cards, empty output where a
   plan said ok, junk text (NaN/undefined/[object), and slow renders. */
const {boot}=require('../h');const fs=require('fs');const path=require('path');
const file=process.argv[2],maxBy=+process.argv[3]||14;
const w=boot('datalaya.html');const A=w.App;const E=s=>w.eval(s);
const t0=Date.now();
if(file==='demo')E("App.loadDemo('"+(process.argv[4]||'facebook')+"')");
else{A.ingest(A.textToTable(fs.readFileSync(file,'utf8'),{}),path.basename(file));A.finalize(true)}
const loadMs=Date.now()-t0;
const P=E("panelById('sentence').P");
const cat=E("baCatalog()").map(v=>({name:v.name,type:v.type}));
const meas=['@posts',...cat.filter(v=>v.type==='number').slice(0,8).map(v=>v.name),...cat.filter(v=>v.type==='category').slice(0,6).map(v=>v.name),...cat.filter(v=>v.type==='text').slice(0,1).map(v=>v.name)];
const bys=cat.filter(v=>v.type!=='text').slice(0,maxBy).map(v=>v.name).concat(cat.filter(v=>v.type==='text').slice(0,1).map(v=>v.name));
const splitC=cat.find(v=>v.type==='category'&&v.name[0]!=='@');
const issues=[],slow=[];let runs=0,okPlans=0,refused=new Map();
const junk=/\bNaN\b|undefined|\[object|Infinity/;
for(const m of meas)for(const by of bys){if(by===m)continue;
  for(const split of ['',splitC?splitC.name:''])for(const view of ['chart','table','posts']){
    if(split&&view!=='chart')continue;
    for(const agg of (cat.find(v=>v.name===m&&v.type==='number')?['mean','median','sum']:['mean'])){if(agg!=='mean'&&(split||view!=='chart'))continue;
    const B={m,agg,by,by2:'',split:split===by?'':split,only:{col:'',val:''},bin:'auto',view};
    w.__B=B;const s=Date.now();let r;
    try{r=E(`(()=>{Object.assign(BQ,__B,{sel:null,prev:null,file:S.fileName});const P=panelById('sentence').P;baCtl(P);renderPanel(P);
      const plan=baPlan(BQ);return{plan:plan.ok?plan.kind:'NO:'+plan.msg,err:(P.out.querySelector('.err')||{}).textContent||'',cards:P.cards.length,
        empty:[...P.out.querySelectorAll('.empty')].map(e=>e.textContent).join(' / '),
        text:[...P.out.querySelectorAll('h3,.sub,.ins,.note')].map(e=>e.textContent).join(' ¦ ')+' ¦ '+P.ctl.textContent}})()`)}
    catch(e){issues.push(`THREW ${JSON.stringify(B)} ${e.message}`);continue}
    const ms=Date.now()-s;runs++;if(ms>2500)slow.push(`${ms}ms ${m} by ${by} ${view} ${split}`);
    if(r.plan.startsWith('NO:')){refused.set(r.plan,(refused.get(r.plan)||0)+1);continue}okPlans++;
    if(r.err)issues.push(`ERRCARD ${m}|${agg} by ${by}${split?' split '+split:''} [${view}] ${r.err.slice(0,140)}`);
    else if(!r.cards&&view!=='posts'&&!r.empty)issues.push(`NOCARD ${m}|${agg} by ${by}${split?' split '+split:''} [${view}]`);
    else if(r.empty&&view==='chart')issues.push(`EMPTY ${m}|${agg} by ${by}${split?' split '+split:''} [${view}] ${r.empty.slice(0,120)}`);
    const jm=junk.exec(r.text);if(jm)issues.push(`JUNK "${jm[0]}" ${m}|${agg} by ${by}${split?' split '+split:''} [${view}] …${r.text.slice(Math.max(0,jm.index-80),jm.index+40).replace(/\s+/g,' ')}…`)}}}
const out={file:path.basename(file==='demo'?'demo_'+(process.argv[4]||'facebook'):file),loadMs,n:E('S.T.n'),vars:cat.length,runs,okPlans,refused:Object.fromEntries(refused),issues:[...new Set(issues)],slow};
console.log(JSON.stringify(out,null,1));
