const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
/* Round 3 — cross-check, app side. Each fixture is loaded through the real file picker in a fresh page; the app's
   own numbers are written to out/<name>.json and its CSV export (all rows, every column incl. derived) to
   out/<name>_app.csv, for cross.py to recompute independently. */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const OUT=path.join(__dirname,'out');fs.mkdirSync(OUT,{recursive:true});
const RC=`${ROOT}/rc/fx/`;
const FX=[['missing',RC+'missing.csv'],['tiny_groups',RC+'tiny_groups.csv'],['ties',RC+'ties.csv'],['negative_const',RC+'negative_const.csv'],['big100k',RC+'big100k.csv'],
  ['facebook',`${ROOT}/fx/facebook_demo.csv`],['twitter',`${ROOT}/fx/twitter_1000.csv`],['reddit',`${ROOT}/fx/reddit_1000.csv`],
  ['youtube',`${ROOT}/fx/youtube.csv`],['tiktok_real',`${ROOT}/fx/tiktok_real.csv`],['tiktok',`${ROOT}/fx/tiktok.csv`],['instagram',`${ROOT}/fx/instagram.json`],
  ['telegram',`${ROOT}/fx/telegram.json`],['mastodon',`${ROOT}/fx/mastodon.csv`],['bluesky',`${ROOT}/fx/bluesky.ndjson`],['whatsapp',`${ROOT}/fx/whatsapp.tsv`],['generic',`${ROOT}/fx/generic.csv`]];
(async()=>{const b=await chromium.launch();const summary=[];
for(const [name,file] of FX){const pg=await b.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await pg.goto(`file://${ROOT}/datalaya.html`);const t0=Date.now();
  const [fc]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#drop')]);await fc.setFiles(file);
  await pg.waitForFunction(()=>typeof S!=='undefined'&&S.T&&S.T.n>0&&!document.querySelector('#app').hidden,null,{timeout:120000,polling:200});await pg.waitForTimeout(400);
  const R=await pg.evaluate(()=>{const M=S.M,D=M.D||{},out={};
    out.platform=S.platform;out.n=S.T.n;out.roles={time:M.time,text:M.text,author:M.author,metrics:M.metrics,views:M.views,audience:M.audience,ix:M.ix};out.eng=D.eng;
    out.diag=buildDiag().map(d=>d[0]+': '+d[1]);out.dup=(({rows,ids,col})=>({rows,ids,col}))(dupInfo());
    out.tz=SET&&SET.localTime;out.cols=S.T.cols.map(c=>({name:c.name,type:waType(c.name),derived:!!c.derived}));
    const q=o=>{Object.assign(BQ,{agg:'mean',by2:'',split:'',only:{col:'',val:''},view:'table',bin:'month'},o);const P=panelById('sentence').P;baCtl(P);renderPanel(P);
      const err=P.out.querySelector('.err');return{q:o,err:err?err.textContent:null,sentence:(P.out.querySelector('.ba-sentence')||{}).textContent||null,cards:P.cards.map(c=>({title:c.title,data:c.data}))}};
    out.Q={};const pt=colObj('post_type')?'post_type':null;
    if(D.eng&&M.author)out.Q.mean_eng_by_author=q({m:D.eng,agg:'mean',by:M.author});
    if(D.eng&&pt)out.Q.median_eng_by_type=q({m:D.eng,agg:'median',by:pt});
    if(D.eng&&S.TT)out.Q.sum_eng_by_month=q({m:D.eng,agg:'sum',by:WA_TIME,bin:'month'});
    if(S.TT)out.Q.posts_by_week=q({m:WA_POSTS,by:WA_TIME,bin:'week'});
    if(S.TT)out.Q.posts_by_day=q({m:WA_POSTS,by:WA_TIME,bin:'day'});
    if(pt&&M.author)out.Q.type_mix_by_author=q({m:pt,by:M.author});
    if(D.eng&&M.author&&pt){const top=(()=>{const raw=colObj(M.author).raw,c=new Map();for(const v of raw)c.set(v,(c.get(v)||0)+1);return[...c].sort((a,b)=>b[1]-a[1])[0][0]})();
      out.Q.filtered=q({m:D.eng,agg:'mean',by:pt,only:{col:M.author,val:top}});out.Q.filtered.top=top}
    // correlations as the Relate step computes them
    const cols=corrDefaultCols(M).filter(c=>numArr(c));out.corr={cols};
    for(const m of ['pearson','spearman']){const r=corrData(cols,m);out.corr[m]=Array.from(r.R);out.corr[m+'_n']=Array.from(r.N)}
    // regression as the Relate step fits it
    const o=modelValidate(modelDefaults());const d=buildDesign(o);
    if(d&&!d.err){const f=olsFit(d.cols,d.y,{names:d.names});out.model={o,names:d.names,n:d.y.length,beta:Array.from(f.beta||[]),se:Array.from(f.se||[]),p:Array.from(f.p||[]),R2:f.R2,err:f.err||null,dropped:d.dropped||[]}}
    else out.model={o,err:d&&d.err};
    // a quartile variable
    if(D.eng){try{const c=baMakeVar({kind:'bins',name:'eng_q4',src:D.eng,cuts:'quartiles'});const cnt={};for(const v of c.raw)cnt[v]=(cnt[v]||0)+1;out.bins=cnt}catch(e){out.bins='ERR '+e.message}}
    return out});
  R.loadMs=Date.now()-t0;
  const [dl]=await Promise.all([pg.waitForEvent('download'),pg.evaluate(()=>baExportCsv(true))]);fs.copyFileSync(await dl.path(),path.join(OUT,name+'_app.csv'));
  R.errors=errs;fs.writeFileSync(path.join(OUT,name+'.json'),JSON.stringify(R));
  summary.push([name,R.platform,R.n,R.roles.time,R.roles.text,R.roles.author,R.eng,'model:'+(R.model.err||R.model.names.length),errs.length]);
  console.log(JSON.stringify(summary[summary.length-1]));await pg.close()}
await b.close()})();
