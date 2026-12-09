const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
/* WS6 — does a spec bring the same figures back? For each demo: set a state that is not the default
   (mapping, filter, created variable, column type, Explore query, regression), record every card on
   every step, export the spec, open a fresh page, load the same demo and apply the spec, then compare
   every card's data cell by cell. */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const DEMOS=['facebook','twitter','reddit','tiktok','instagram','whatsapp'];
const STEPS=['sentence','overview','engage','dist','cat','corr','model','data'];
const snap=async pg=>await pg.evaluate(steps=>{const out={};
  for(const st of steps){const d=panelById(st);if(!d||(d.needs&&!d.needs()))continue;
    activate(st);const P=d.P;renderPanel(P);
    out[st]=P.cards.map(c=>({t:c.title,d:c.data?{h:c.data.headers,r:c.data.rows.slice(0,40)}:null}))}
  out._rows=S.idx.length;out._map={time:S.M.time,author:S.M.author,text:S.M.text,metrics:S.M.metrics,engagement:S.M.engagement};
  out._vars=(S.userVars||[]).map(v=>v.name);out._filters=JSON.parse(JSON.stringify(S.filters));
  return out},STEPS);
(async()=>{const b=await chromium.launch();const rows=[];
 for(const demo of DEMOS){
  const pg=await b.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});const errs=[];
  pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto(`file://${ROOT}/datalaya.html`);
  await pg.evaluate(d=>App.loadDemo(d),demo);await pg.waitForTimeout(800);
  const set=await pg.evaluate(()=>{const o={};
    const cats=catCols(),nums=numericCols();
    if(S.M.author){S.filters.cols=[{col:S.M.author,op:'is not',val:String(colObj(S.M.author).raw[0])}];o.filter=S.filters.cols[0]}
    try{App.baMakeVar?App.baMakeVar({kind:'bins',name:'rc_q4',src:(S.M.D&&S.M.D.eng)||nums[0],cuts:'quartiles'})
         :baMakeVar({kind:'bins',name:'rc_q4',src:(S.M.D&&S.M.D.eng)||nums[0],cuts:'quartiles'});o.var='rc_q4'}catch(e){o.varErr=e.message}
    const t=S.T.cols.find(c=>!c.derived&&c.type==='category'&&c.nuniq>20);if(t){App.retypeColumn(t.name,'text');o.retyped=t.name}
    Object.assign(BQ,{m:(S.M.D&&S.M.D.eng)||nums[0],agg:'median',by:cats[0]||'',by2:'',split:'',view:'table',bin:'month'});o.bq={m:BQ.m,agg:BQ.agg,by:BQ.by,view:BQ.view,bin:BQ.bin};
    S.ui.model=Object.assign(modelDefaults(),{logy:false,std:false,topK:5});
    S.sampleN=0;App.finalize(true);activate('sentence');return o});
  const before=await snap(pg);
  const [dl]=await Promise.all([pg.waitForEvent('download'),pg.evaluate(()=>App.exportSpec())]);
  const spec=JSON.parse(fs.readFileSync(await dl.path(),'utf8'));
  await pg.close();
  const pg2=await b.newPage({viewport:{width:1440,height:1000}});const errs2=[];
  pg2.on('pageerror',e=>errs2.push(e.message));
  await pg2.goto(`file://${ROOT}/datalaya.html`);
  await pg2.evaluate(d=>App.loadDemo(d),demo);await pg2.waitForTimeout(800);
  let notes=[];try{notes=await pg2.evaluate(sp=>App.importSpec(sp),spec)}catch(e){notes=['THREW: '+e.message.slice(0,120)]}
  await pg2.waitForTimeout(400);
  const after=await snap(pg2);
  const diffs=[];
  if(before._rows!==after._rows)diffs.push(`rows ${before._rows} vs ${after._rows}`);
  if(JSON.stringify(before._vars)!==JSON.stringify(after._vars))diffs.push(`variables ${before._vars} vs ${after._vars}`);
  if(JSON.stringify(before._map)!==JSON.stringify(after._map))diffs.push('mapping differs');
  for(const st of Object.keys(before)){
    if(st.startsWith('_'))continue;
    const A=before[st],B=after[st]||[];
    if(A.length!==B.length){diffs.push(`${st}: ${A.length} cards vs ${B.length}`);continue}
    for(let i=0;i<A.length;i++){
      if(A[i].t!==B[i].t){diffs.push(`${st}#${i} title "${A[i].t}" vs "${B[i].t}"`);continue}
      if(JSON.stringify(A[i].d)!==JSON.stringify(B[i].d))diffs.push(`${st} "${A[i].t}" data`)}}
  const nCards=Object.entries(before).filter(([k,v])=>!k.startsWith('_')).reduce((a,[,x])=>a+x.length,0);
  rows.push({demo,set,notes,cards:nCards,diffs:diffs.slice(0,6),errs:[...errs,...errs2].slice(0,2)});
  console.log(`${demo}: ${nCards} cards, ${diffs.length} differ ${diffs.slice(0,3).join(' | ')} ${notes.length?'notes: '+notes.join(' '):''}`);
  await pg2.close()}
 fs.writeFileSync(path.join(__dirname,'out','spec_roundtrip.json'),JSON.stringify(rows,null,1));
 const bad=rows.filter(r=>r.diffs.length||r.errs.length);
 console.log(`\nround-trip: ${rows.length-bad.length}/${rows.length} demos reproduce every card exactly`);
 await b.close()})();
