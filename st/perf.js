const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.goto(`file://${ROOT}/datalaya.html`);
for(const f of ['twitter_100000.csv','reddit_100000.csv']){
const t=fs.readFileSync(`${ROOT}/fx/`+f,'utf8');
const r=await pg.evaluate(async([t,f])=>{const T={};let s=performance.now();App.ingest(App.textToTable(t,{}),f);App.finalize(true);T.load=performance.now()-s;
  const P=panelById('sentence').P;const run=(o)=>{Object.assign(BQ,{agg:'mean',by2:'',split:'',only:{col:'',val:''},view:'chart'},o);const s=performance.now();baCtl(P);renderPanel(P);return Math.round(performance.now()-s)};
  T.posts_time=run({m:'@posts',by:WA_TIME});T.eng_author=run({m:S.M.D.eng,by:S.M.author});T.eng_ptype_split=run({m:S.M.D.eng,by:WA_TIME,split:S.M.D.ptype});T.median_author=run({m:S.M.D.eng,agg:'median',by:S.M.author});
  T.posts_view=run({m:S.M.D.eng,by:S.M.author,view:'posts'});T.table=run({m:'@posts',by:WA_TIME,view:'table'});
  s=performance.now();activate('vars');T.vars=performance.now()-s;
  s=performance.now();baMakeVar({kind:'formula',name:'lg',expr:'log1p([engagement])'});T.newvar_formula=performance.now()-s;
  s=performance.now();baMakeVar({kind:'keywords',name:'kw',text:S.M.text,rules:'a: climate, clima*\nb: vote*, elección'});T.newvar_kw=performance.now()-s;
  s=performance.now();activate('corr');T.corr=performance.now()-s;
  s=performance.now();const cat=baCatalog();T.catalog=performance.now()-s;
  for(const k in T)T[k]=Math.round(T[k]);T.n=S.T.n;return T},[t,f]);
const s=Date.now();const [dl]=await Promise.all([pg.waitForEvent('download'),pg.evaluate(()=>baExportCsv(true))]);r.csv=Date.now()-s;r.csvMB=(fs.statSync(await dl.path()).size/1e6).toFixed(1);
console.log(f,JSON.stringify(r))}
console.log('errors',errs.join('|'));await b.close()})();
