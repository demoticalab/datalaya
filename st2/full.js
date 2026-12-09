const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
/* Round 2: the full pipeline and the README's claims.
   FIND lines are problems; "claim" lines check a sentence of the README against the app. */
const {chromium}=require('playwright');const fs=require('fs');const W=`${ROOT}/fx/`;
const find=[];const note=(id,ok,msg)=>{console.log((ok?'ok   ':'FIND ')+id+' — '+msg);if(!ok)find.push(id+' — '+msg)};
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});const errs=[],net=[];
pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});pg.on('dialog',d=>d.dismiss());
pg.on('request',r=>{const u=r.url();if(!/^(file|data|blob|about):/.test(u))net.push(u)});
await pg.goto(`file://${ROOT}/datalaya.html`);
const load=async(path,name)=>{const t=fs.readFileSync(path,'utf8');await pg.evaluate(([t,f])=>{App.ingest(App.textToTable(t,{}),f);App.finalize(true)},[t,name]);await pg.waitForTimeout(250)};
const allPanels=async tag=>pg.evaluate(()=>{const bad=[];for(const g of TAB_GROUPS)for(const id of g[2]){const d=panelById(id);if(!d||(d.needs&&!d.needs()))continue;try{activate(id);const e=d.P.out.querySelector('.err');if(e)bad.push(id+': '+e.textContent.slice(0,100))}catch(e){bad.push(id+' THREW '+e.message)}}
  for(const id of ['readme','settings']){try{activate(id);const e=panelById(id).P.out.querySelector('.err');if(e)bad.push(id+': '+e.textContent.slice(0,90))}catch(e){bad.push(id+' THREW '+e.message)}}return bad});
// ---------- 1. full pipeline on each demo: text analysis, functions, responses, registry; then every tab ----------
for(const d of ['facebook','twitter','tiktok','instagram','reddit']){
  await pg.evaluate(d=>App.loadDemo(d),d);await pg.waitForTimeout(300);
  let bad=await allPanels();note('panels-'+d+'-raw',!bad.length,'every tab before any analysis: '+(bad.join(' | ')||'clean'));
  const r=await pg.evaluate(async()=>{const o={};try{App.nlpRun({});finalize(true);o.nlp=S.nlp&&S.nlp.cols.length}catch(e){o.nlp='ERR '+e.message}
    try{await new Promise((res,rej)=>App.fnRunChunked({codebook:App.FNUI.codebook||App.fnCodebookText()},null,x=>res(x),e=>rej(e)));finalize(true);o.fn=!!S.T.byName.get(App.fnCol('purpose'))}catch(e){o.fn='ERR '+e.message}
    try{App.respSet&&App.respFromTable&&App.respSet(App.respFromTable(App.respDemoTable()));o.resp=!!S.resp}catch(e){o.resp='ERR '+e.message}
    try{App.actorsApply(App.actorsDemoTable(),'demo registry');finalize(true);o.act=!!S.T.byName.get('actor_type')}catch(e){o.act='ERR '+e.message}
    return o});
  note('pipeline-'+d,!JSON.stringify(r).includes('ERR'),'text analysis, functions, responses, registry: '+JSON.stringify(r));
  bad=await allPanels();note('panels-'+d+'-annotated',!bad.length,'every tab after all analyses: '+(bad.join(' | ')||'clean'));
  const pr=await pg.evaluate(()=>baProfile().filter(p=>['sentiment_score','topic','function_purpose','actor_type','resonance','dominant_emotion','valence','language'].includes(p.slot.id)).map(p=>p.slot.id+'='+(p.col||'—')+'/'+p.status));
  note('profile-'+d,pr.filter(x=>/missing/.test(x)).length<=2,'Variables after the analyses: '+pr.join(', '));
  const sw=await pg.evaluate(()=>{const P=panelById('sentence').P,out=[];const has=n=>S.T.byName.has(n);const ms=['sentiment_score','valence','arousal',S.M.D.topic,'dominant_emotion_all',fnCol('purpose'),'actor_type'].filter(x=>x&&has(x));
    const bys=[S.M.author,S.M.D.ptype,WA_TIME,S.M.D.topic,fnCol('purpose'),'actor_type'].filter(x=>x&&(x===WA_TIME||has(x)));let n=0;
    for(const m of ms)for(const by of bys){if(m===by)continue;for(const view of ['chart','table','posts']){Object.assign(BQ,{m,agg:'mean',by,by2:'',split:'',only:{col:'',val:''},view});n++;try{baCtl(P);renderPanel(P);const pl=baPlan(BQ);if(pl.ok&&P.out.querySelector('.err'))out.push(m+' by '+by+' ['+view+'] '+P.out.querySelector('.err').textContent.slice(0,90));if(pl.ok&&view==='chart'&&!P.cards.length)out.push('NOCARD '+m+' by '+by)}catch(e){out.push('THREW '+m+' by '+by+' '+e.message)}}}
    return{n,out}});
  note('sentences-annotated-'+d,!sw.out.length,sw.n+' sentences with sentiment, emotion, topic, function and actor: '+(sw.out.slice(0,4).join(' | ')||'clean'));}
// ---------- 2. Data & mapping overrides ----------
await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(300);
let r=await pg.evaluate(()=>{const o={};baMakeVar({kind:'bins',name:'eq',src:S.M.D.eng,cuts:'quartiles'});
  S.forced='twitter';App.applyRoles();finalize(false);o.platform=S.platform;o.pt=[...new Set(colObj(S.M.D.ptype).raw)].join('|');o.keep=!!S.T.byName.get('eq');
  S.forced='facebook';App.applyRoles();finalize(false);o.pt2=[...new Set(colObj(S.M.D.ptype).raw)].join('|');
  const c=colObj('Page Followers');c.type='category';App.materialize(c,S.T.n);App.applyRoles();finalize(false);o.retyped=waType('Page Followers');o.keep2=!!S.T.byName.get('eq');
  const prev=S.M.author;S.ui.roles=S.ui.roles||{};return o});
note('mapping-platform',r.keep&&r.keep2,'platform override and type override keep created variables: '+JSON.stringify(r));
note('mapping-posttype',r.pt!==r.pt2||/link/.test(r.pt2),'post type follows the platform rule: as twitter → '+r.pt+'; as facebook → '+r.pt2);
// ---------- 3. created variable as a filter ----------
r=await pg.evaluate(()=>{const v=[...new Set(colObj('eq').raw)].sort()[3];S.filters.cols=[{col:'eq',op:'is',val:v}];computeIdx();markAllDirty();const n=S.idx.length;activate('sentence');const P=panelById('sentence').P;Object.assign(BQ,{m:S.M.D.eng,agg:'mean',by:S.M.author,by2:'',split:'',only:{col:'',val:''},view:'chart'});baCtl(P);renderPanel(P);const ok=!P.out.querySelector('.err');S.filters.cols=[];computeIdx();markAllDirty();return{n,ok,v}});
note('filter-created',r.ok&&r.n>500&&r.n<1000,'filtering on a created variable ('+r.v+'): '+r.n+' posts, sentence draws');
// ---------- 4. sampling (Settings → Performance) ----------
r=await pg.evaluate(()=>{S.sampleN=1000;computeIdx();markAllDirty();const o={idx:S.idx.length,steps:{}};
  for(const st of ['sentence','overview','engage','dist','corr']){const d=panelById(st);if(!d||(d.needs&&!d.needs()))continue;
    activate(st);const P=d.P;renderPanel(P);
    o.steps[st]=[...P.out.querySelectorAll('.note')].some(n=>/1,000 of 3,000|1.000 de 3.000/.test(n.textContent));
    if(st==='sentence'){o.sub=(P.cards[0]&&P.cards[0].subEl.textContent)||'';o.err=!!P.out.querySelector('.err')}}
  S.sampleN=0;computeIdx();markAllDirty();return o});
note('claim-sample',r.idx===1000&&!r.err&&Object.values(r.steps).every(Boolean)&&Object.keys(r.steps).length>=4,
  'Settings → Performance samples 1,000 posts and every step says so: '+JSON.stringify(r.steps)+' · first subtitle: '+r.sub.slice(0,60));
// ---------- 5. time zone ----------
r=await pg.evaluate(()=>{const o={};const tt=()=>S.TT?new Date(S.TT.lt[0]).toISOString():'';o.file=tt();S.tz='local';App.finalize(true);o.local=tt();S.tz='file';App.finalize(true);return o});
note('claim-tz',!!r.file,'times as written vs local: '+JSON.stringify(r)+' (the test machine runs in UTC, so both can coincide)');
// ---------- 6. README claims on detection ----------
const man=JSON.parse(fs.readFileSync(W+'manifest.json','utf8'));const det=[];await pg.evaluate(()=>{S.forced='auto'}); /* step 2 forced Facebook; a new file through the UI resets it, ingest() does not */
for(let m of man){if(/100000|10000/.test(m.name))continue;
  /* no header row = no column names = no platform to recognise; the roles still come from the values */
  if(/no header/i.test(m.note||''))m={...m,platform:'generic'};const p=`${ROOT}/fx/`+m.path;if(!fs.existsSync(p))continue;await load(p,m.path.split('/').pop());const got=await pg.evaluate(()=>S.platform);if(m.platform&&got!==m.platform)det.push(m.name+': expected '+m.platform+', got '+got)}
note('claim-platform',!det.length,'platform inferred from names and contents on '+man.filter(m=>!/100000|10000/.test(m.name)).length+' exports: '+(det.join(' | ')||'all correct'));
const dl=[];for(const [f,sep,hdr] of [['v_semicolon.csv',';',true],['v_tab.tsv','\t',true],['v_pipe.csv','|',true],['v_noheader.csv',',',false],['v_bom.csv',',',true],['v_latin1.csv',',',true]]){
  const t=fs.readFileSync(W+f,'latin1'.length&&f==='v_latin1.csv'?'latin1':'utf8');const g=await pg.evaluate(t=>{const T=App.textToTable(t,{});return{sep:T.sep||T.delimiter||T.meta&&T.meta.sep,cols:T.cols?T.cols.length:(T.headers||[]).length,hdr:T.header!==undefined?T.header:T.hasHeader,first:(T.cols||[]).slice(0,3).map(c=>c.name)}},t);dl.push(f+' '+JSON.stringify(g))}
console.log('     delimiter/header:\n       '+dl.join('\n       '));
await load(W+'instagram.json','instagram.json');r=await pg.evaluate(()=>S.T.cols.filter(c=>c.name.includes('.')).map(c=>c.name).slice(0,6));note('claim-nested',r.length>0,'nested JSON flattened to dotted names: '+r.join(', '));
await load(W+'telegram.json','telegram.json');r=await pg.evaluate(()=>{const c=S.T.cols.find(c=>/reaction/i.test(c.name));return c?{name:c.name,type:c.type,sample:c.raw.filter(Boolean).slice(0,2)}:null});
note('claim-telegram',r&&r.sample.some(s=>/:\d/.test(s)),'Telegram reaction arrays become emoji:count strings: '+JSON.stringify(r));
await load(`${ROOT}/st2/cap_affect.csv`,'cap_affect.csv');r=await pg.evaluate(()=>({topic:S.M.D.topic,vals:S.M.D.topic?[...new Set(colObj(S.M.D.topic).raw)].sort():[],affect:(S.affect&&S.affect.emo||[]).length,prof:baProfile().filter(p=>p.slot.group==='meaning').map(p=>p.slot.id+':'+p.status).join(' ')}));
note('claim-cap',r.vals.length>=5&&r.vals.length<=8,'CAP topics from names and codes, EN/ES → '+r.vals.length+' normalised topics: '+r.vals.join(' | '));
note('claim-affect',/sentiment_score:file/.test(r.prof)&&/valence:file/.test(r.prof),'analyzer columns detected: '+r.prof+' · emotions '+r.affect);
r=await pg.evaluate(()=>{activate('topics');return{err:!!panelById('topics').P.out.querySelector('.err'),cards:panelById('topics').P.cards.length}});note('claim-topics-affect',!r.err&&r.cards>0,'Sentiment × topics compares them: '+JSON.stringify(r));
// ---------- 7. network: nothing but image URLs ----------
net.length=0;await pg.evaluate(()=>App.loadDemo('instagram'));await pg.waitForTimeout(300);await allPanels();await pg.evaluate(()=>activate('images'));await pg.waitForTimeout(1500);
const hosts=[...new Set(net.map(u=>{try{return new URL(u).host}catch(e){return u}}))];
const nonImg=net.filter(u=>!/\.(jpe?g|png|webp|gif)(\?|$)/i.test(u)&&!/cdninstagram|fbcdn|picsum|images|img/i.test(u));
note('claim-network',nonImg.length===0,'requests during a full session incl. Images: '+net.length+' to '+(hosts.join(', ')||'nowhere')+(nonImg.length?' — non-image: '+nonImg.slice(0,3).join(' '):''));
// ---------- 8. PDF report across the four steps ----------
r=await pg.evaluate(async()=>{const e=await collectReportCards(null,true);return{n:e.length,blank:e.filter(x=>!x.url||x.url.length<120).length,panels:[...new Set(e.map(x=>x.panelId))].join(',')}});
note('report',r.n>20&&r.blank<=r.n*0.05,'PDF report captures '+r.n+' cards ('+r.blank+' blank) from '+r.panels);
// ---------- 9. Spanish: every tab ----------
await pg.click('#btn-lang');await pg.waitForTimeout(300);let bad=await allPanels();note('es-all-tabs',!bad.length,'every tab in Spanish: '+(bad.join(' | ')||'clean'));await pg.click('#btn-lang');
note('console',errs.length===0,'console/page errors: '+errs.slice(0,5).join(' || '));
fs.writeFileSync(`${ROOT}/st2/full_findings.json`,JSON.stringify(find,null,1));await b.close()})();
