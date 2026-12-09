const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
require('fs').mkdirSync(`${ROOT}/st/out`,{recursive:true});
/* Adversarial checks in Chromium: hostile names, edge files, variable creation abuse, exports,
   state across files and languages, the sentence UI. Prints FINDING lines. */
const {chromium}=require('playwright');const fs=require('fs');const F=`${ROOT}/st/fx/`;
const find=[];const note=(id,ok,msg)=>{console.log((ok?'ok   ':'FIND ')+id+' — '+msg);if(!ok)find.push(id+' — '+msg)};
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});const errs=[],dialogs=[];
pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});pg.on('dialog',d=>{dialogs.push(d.message());d.dismiss()});
await pg.goto(`file://${ROOT}/datalaya.html`);
const load=async f=>{const t=fs.readFileSync(F+f,'utf8');await pg.evaluate(([t,f])=>{App.ingest(App.textToTable(t,{}),f);App.finalize(true)},[t,f]);await pg.waitForTimeout(300)};
const errN=()=>errs.length;
// 1 XSS through names and values, in every new screen
await load('xss.csv');
for(const id of ['vars','sentence','filter','corr']){await pg.evaluate(id=>activate(id),id);await pg.waitForTimeout(300)}
await pg.evaluate(()=>{const cat=baCatalog();const c=cat.find(v=>/svg/.test(v.name))||cat.find(v=>v.type==='category');Object.assign(BQ,{m:'@posts',by:c.name,split:'',only:{col:c.name,val:''},view:'table'});const P=panelById('sentence').P;baCtl(P);renderPanel(P);BQ.view='posts';baCtl(P);renderPanel(P);BQ.sel={col:c.name,val:'<i>a</i>'};baCtl(P)});
await pg.waitForTimeout(400);
note('xss',!(await pg.evaluate(()=>window.__x)),'markup in column names and values never runs ('+(await pg.evaluate(()=>window.__x))+')');
note('xss-dom',(await pg.evaluate(()=>document.querySelectorAll('section img[src="x"], section svg[onload]').length))===0,'no injected elements in the page');
// 2 tiny file
await load('tiny.csv');let r=await pg.evaluate(()=>{const P=panelById('sentence').P;renderPanel(P);const out=[];for(const s of baSuggestions()){Object.assign(BQ,{m:'@posts',agg:'mean',by:'',by2:'',split:'',only:{col:'',val:''},view:'chart'},s[1]);baCtl(P);renderPanel(P);if(P.out.querySelector('.err'))out.push(s[0])}activate('vars');activate('corr');return{out,vErr:!!panelById('vars').P.out.querySelector('.err'),cErr:!!panelById('corr').P.out.querySelector('.err')}});
note('tiny',!r.out.length&&!r.vErr&&!r.cErr,'2-row file: suggestions/Variables/Correlate draw ('+JSON.stringify(r)+')');
// 3 no date no text
await load('nodate.csv');r=await pg.evaluate(()=>({tab:ACTIVE_TAB,by:BQ.by,plan:baPlan(BQ),err:!!panelById('sentence').P.out.querySelector('.err'),pt:(colObj('post_type')||{}).nuniq,txtbtn:document.querySelectorAll('#tabs button').length}));
note('nodate',r.plan.ok&&!r.err,'file with no dates and no text opens on a valid sentence: '+JSON.stringify(r.plan).slice(0,120)+' by='+r.by);
note('nodate-pt',!r.pt||r.pt<=1,'post type without text or type column: '+r.pt+' value(s) — '+(await pg.evaluate(()=>JSON.stringify([...new Set(colObj('post_type')?colObj('post_type').raw:[])]))));
// 4 constant & all-missing
await load('const.csv');r=await pg.evaluate(()=>{const o=[];const t=(x)=>{try{return baMakeVar(x).name}catch(e){return 'ERR '+e.message}};
  o.push(t({kind:'bins',name:'cq',src:'constant',cuts:'quartiles'}));o.push(t({kind:'bins',name:'mq',src:'allmissing',cuts:'quartiles'}));o.push(t({kind:'formula',name:'dz',expr:'[likes]/[constant]-[likes]/0'}));
  const dz=colObj('dz');o.push('dz uniq '+(dz?dz.nuniq+' miss '+dz.missing:'-'));const cq=colObj('cq');o.push('cq '+(cq?[...new Set(cq.raw)].join('|'):'-'));
  Object.assign(BQ,{m:'constant',agg:'mean',by:'account',by2:'',split:'',only:{col:'',val:''},view:'chart'});const P=panelById('sentence').P;baCtl(P);renderPanel(P);o.push('constErr '+!!P.out.querySelector('.err'));return o});
note('const',!/ERR/.test(r[0])||/cut/.test(r[0]),'bins on a constant column: '+r.join(' · '));
// 5 big category, CSV injection, bracket names
await load('bigcat.csv');r=await pg.evaluate(()=>{const cat=baCatalog();const u=cat.find(v=>v.name==='user');const t0=performance.now();activate('sentence');const P=panelById('sentence').P;
  Object.assign(BQ,{m:'@posts',by:'user',by2:'',split:'',only:{col:'user',val:''},view:'chart'});baCtl(P);renderPanel(P);const ms=performance.now()-t0;
  const opts=P.ctl.querySelectorAll('option').length;let f1;try{f1=baMakeVar({kind:'formula',name:'lt',expr:'[likes [total]]*2'}).name}catch(e){f1='ERR '+e.message}
  return{inCat:!!u,ms:Math.round(ms),opts,f1}});
note('bigcat',!r.inCat||r.opts<2000,'5,000-value category in the lists: listed='+r.inCat+', options in the sentence='+r.opts+', render '+r.ms+'ms');
note('bracket',!/^ERR/.test(r.f1),'formula on a column whose name has brackets: '+r.f1);
let [dl]=await Promise.all([pg.waitForEvent('download'),pg.evaluate(()=>baExportCsv(true))]);let txt=fs.readFileSync(await dl.path(),'utf8');
const inj=txt.split('\n').filter(l=>/(^|,)"?(=|@|\+[^0-9])/.test(l)).length;note('csv-inject',inj===0,'CSV export neutralises formula-like cells ('+inj+' lines start a cell with = + @)');
note('csv-newline',true,'(see newline fixture in sweep)');
// 6 collisions with derived names
await load('collide.csv');r=await pg.evaluate(()=>({cols:S.T.cols.map(c=>c.name).filter(n=>/post_type|post_kind|^engagement/.test(n)),pt:[...new Set(colObj('post_type').raw)].slice(0,6),byName:S.T.byName.get('post_type').derived,eng:S.M.D.eng}));
note('collide-pt',r.cols.filter(n=>n==='post_type').length===1,'a file that already has post_type: columns '+JSON.stringify(r.cols)+' values '+JSON.stringify(r.pt)+' (byName→derived='+r.byName+')');
r=await pg.evaluate(()=>{try{return baMakeVar({kind:'formula',name:'topic_confidence',expr:'[likes]+1'}).name}catch(e){return 'ERR '+e.message}});
r=await pg.evaluate(()=>{try{return baMakeVar({kind:'formula',name:'hour_of_day',expr:'[likes]+1'}).name}catch(e){return 'ERR '+e.message}});
note('collide-derived',/^ERR/.test(r),'a new variable may not take a derived name (hour_of_day): '+r);
r=await pg.evaluate(()=>{try{return baMakeVar({kind:'formula',name:'   ',expr:'[likes]+1'}).name}catch(e){return 'ERR '+e.message}});note('name-blank',/^ERR/.test(r),'blank name refused: '+r);
r=await pg.evaluate(()=>{const o=[];for(const ex of ['','(([likes]','[likes]+','[nope]','[text]*2','2^[likes]','max([likes],3)','[likes]^0.5']){try{const c=baMakeVar({kind:'formula',name:'f'+o.length,expr:ex});o.push(ex+' → ok '+c.nuniq)}catch(e){o.push(ex+' → '+e.message)}}return o});
note('formula-edge',r.every(x=>!/SyntaxError|Unexpected|undefined/.test(x)),'formula edge cases: '+r.join(' | '));
r=await pg.evaluate(()=>{const o=[];for(const rules of ['a: (x','b: ., *','c: [a-z]+','d:','x y z','e: c++, $$']){try{const c=baMakeVar({kind:'keywords',name:'k'+o.length,text:S.M.text,rules});o.push(rules+' → ok '+JSON.stringify([...new Set(c.raw)]))}catch(e){o.push(rules+' → '+e.message)}}return o});
note('keywords-edge',r.every(x=>!/SyntaxError|Invalid regular/.test(x)),'keyword rules with regex characters: '+r.join(' | '));
r=await pg.evaluate(()=>{try{const c=baMakeVar({kind:'recode',name:'rc',src:'author',recode:'u1 = a = b\nu2,u3=grupo',keep:false});return JSON.stringify([...new Set(c.raw)])}catch(e){return 'ERR '+e.message}});
note('recode-eq',/a = b|a=b/.test(r)||/ERR/.test(r),'recode with “=” in the new value: '+r);
// 7 state across files
await load('neg.csv');r=await pg.evaluate(()=>({uv:S.userVars.map(v=>v.name),card:(()=>{activate('vars');return panelById('vars').P.out.textContent.includes('rc (')})(),bq:BQ.m}));
note('state-uservars',!r.uv.length&&!r.card,'created variables from the previous file are not listed for a new file: '+JSON.stringify(r));
// 8 language round trip
await pg.evaluate(()=>{activate('sentence')});await pg.click('#btn-lang');await pg.waitForTimeout(400);await pg.click('#btn-lang');await pg.waitForTimeout(400);
r=await pg.evaluate(()=>({lang:LANG.cur,t:document.querySelector('#tabs').textContent}));note('lang-roundtrip',/Filter/.test(r.t)&&r.lang==='en','EN → ES → EN nav: '+r.t.slice(0,80));
// 9 filters that exclude every row
r=await pg.evaluate(()=>{S.filters.q='zzzqqqnotfound';computeIdx();markAllDirty();const o=[];for(const id of ['sentence','vars','corr']){activate(id);const P=panelById(id).P;o.push(id+':'+(P.out.querySelector('.err')?'ERR':'ok')+':'+P.out.textContent.slice(0,40))}
  const c=baExportCsv;S.filters.q='';computeIdx();markAllDirty();return o});
note('filter-empty',r.every(x=>/:ok:/.test(x)),'every row filtered out: '+r.join(' | '));
// 10 the Only control when its column changes; By = Split; By2 with time dims
r=await pg.evaluate(()=>{const P=panelById('sentence').P;activate('sentence');const o=[];
  Object.assign(BQ,{m:'@posts',agg:'mean',by:'@weekday',by2:'@hour',split:'',only:{col:'account',val:'a1'},view:'chart'});baCtl(P);renderPanel(P);o.push('wd×hr '+(P.out.querySelector('.err')?'ERR':P.cards.length));
  Object.assign(BQ,{by:'account',by2:'',split:'account'});baCtl(P);renderPanel(P);o.push('by=split '+(P.out.querySelector('.err')?'ERR':P.cards.length)+' '+baPlan(BQ).draw);
  Object.assign(BQ,{m:'score',agg:'sum',by:'@month',split:'',only:{col:'',val:''}});baCtl(P);renderPanel(P);o.push('sum by month '+(P.out.querySelector('.err')?'ERR':P.cards.length));
  return o});
note('combos',r.every(x=>!/ERR/.test(x)),r.join(' | '));
note('by-equals-split',!/by=split 1 100% stacked/.test(r[1]),'By and Split on the same column: '+r[1]);
// 11 JSON-LD with filters, is valid
[dl]=await Promise.all([pg.waitForEvent('download'),pg.evaluate(()=>{S.filters.q='t 1';computeIdx();baExportJsonLd()})]);txt=fs.readFileSync(await dl.path(),'utf8');let j;try{j=JSON.parse(txt)}catch(e){}
note('jsonld',j&&j['@graph'].length===await pg.evaluate(()=>S.idx.length),'JSON-LD follows the filters: '+(j?j['@graph'].length:'invalid')+' records');
await pg.evaluate(()=>{S.filters.q='';computeIdx();markAllDirty()});
note('console',errs.length===0,'console/page errors: '+errs.slice(0,6).join(' || '));
note('dialogs',dialogs.length===0,'alerts: '+dialogs.slice(0,4).join(' || '));
fs.writeFileSync(`${ROOT}/st/out/_adv.json`,JSON.stringify(find,null,1));await b.close()})();
