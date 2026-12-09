const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname);
const {chromium}=require('playwright');const S='/tmp/claude-0/-home-claude/2ecd6545-fc00-5959-837b-7f58d77b4741/scratchpad/bt_';
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:1000}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await pg.goto(`file://${ROOT}/datalaya.html`);await pg.evaluate(()=>{try{localStorage.clear()}catch(e){}});
for(const d of ['facebook','twitter','tiktok','reddit','instagram','whatsapp']){
  await pg.evaluate(d=>App.loadDemo(d),d);await pg.waitForTimeout(700);
  const r=await pg.evaluate(()=>{const c=colObj('post_type'),m={};if(c)for(const v of c.raw)m[v]=(m[v]||0)+1;return{tab:ACTIVE_TAB,pt:m,rx:baReactions().map(x=>x.kind.id).join(','),prof:baProfile().filter(p=>p.status!=='missing').length}});
  console.log('  ',d,JSON.stringify(r));ok(r.tab==='sentence','opens on Analyse ('+d+')');ok(Object.keys(r.pt).length>=1,'post type derived ('+d+')');
  // every suggestion draws without error
  const sug=await pg.evaluate(()=>baSuggestions().map(s=>s[0]));let bad=[];
  for(const s of sug){const res=await pg.evaluate(s=>{const B=baSuggestions().find(x=>x[0]===s)[1];Object.assign(BQ,{m:WA_POSTS,agg:'mean',by:'',by2:'',split:'',only:{col:'',val:''},view:'chart'},B);const P=panelById('sentence').P;baCtl(P);renderPanel(P);
      return {err:!!P.out.querySelector('.err'),cards:P.cards.length,empty:P.out.querySelector('.empty')?P.out.querySelector('.empty').textContent:''}},s);
    if(res.err||!res.cards)bad.push(s+':'+res.empty)}
  ok(!bad.length,`${sug.length} suggestions draw (${d})`+(bad.length?' — '+bad.join(' | '):''));
  // every view of every measure type
  const vb=await pg.evaluate(()=>{const P=panelById('sentence').P,out=[];const cat=baCatalog();const num=cat.find(v=>v.type==='number'),ca=cat.find(v=>v.type==='category'&&v.name[0]!=='@');
    const qs=[{m:WA_POSTS,by:S.TT?WA_TIME:ca.name},{m:num&&num.name,agg:'median',by:ca&&ca.name},{m:num&&num.name,agg:'sum',by:S.TT?WA_TIME:ca.name},{m:ca&&ca.name,by:S.TT?WA_TIME:ca.name}];
    for(const q of qs)for(const view of ['chart','table','posts']){if(!q.m||!q.by)continue;Object.assign(BQ,{agg:'mean',by2:'',split:'',only:{col:'',val:''}},q,{view});baCtl(P);renderPanel(P);
      if(P.out.querySelector('.err'))out.push(JSON.stringify(q)+view)}return out});
  ok(!vb.length,'chart/table/posts views ('+d+')'+(vb.length?' — '+vb.join(' | '):''));}
// interaction on facebook: click a bar → selection → keep as filter
await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(600);
await pg.evaluate(()=>{Object.assign(BQ,{m:WA_POSTS,by:S.M.author,by2:'',split:'',only:{col:'',val:''},view:'chart'});const P=panelById('sentence').P;baCtl(P);renderPanel(P)});await pg.waitForTimeout(500);
const box=await pg.locator('section:not([hidden]) canvas').first().boundingBox();
await pg.mouse.click(box.x+box.width*0.35,box.y+box.height*0.12);await pg.waitForTimeout(300);
const sel=await pg.evaluate(()=>BQ.sel);ok(!!sel,'click on a bar selects a group: '+JSON.stringify(sel));
if(sel){await pg.locator('.ba-selbar button',{hasText:'keep as filter'}).click();await pg.waitForTimeout(400);ok(await pg.evaluate(()=>BQ.only.val)===sel.val,'keep as filter sets only');
  ok(await pg.locator('button',{hasText:'back'}).count()>0,'back is offered');}
// steps
ok(await pg.evaluate(()=>TAB_GROUPS.slice(0,4).map(g=>g[0]+':'+g[2].join('+')).join(' '))==='s1:filter s2:vars s3:sentence+nlp+sentiment+topicid+topics+functions+clouds+responses+data s4:compare+corr+model','four steps: Filter · Variables · Analyse(+analyses, with the word clouds) · Relate(Compare first)');
ok(await pg.evaluate(()=>!panelById('page')&&!panelById('load')),'no Load or Visualise step');
// new variables, each kind
const nv=await pg.evaluate(()=>{const out={};const T=()=>S.T;
  const tryMake=o=>{try{const c=baMakeVar(o);return c.name+':'+waType(c.name)}catch(e){return 'ERR '+e.message}};
  out.formula=tryMake({kind:'formula',name:'neg_share',expr:'([Sad]+[Angry]) / ([Likes]+[Love]+[Sad]+[Angry]+1)'});
  out.bins=tryMake({kind:'bins',name:'eng_q',src:S.M.D.eng,cuts:'quartiles'});
  out.custom=tryMake({kind:'bins',name:'eng_c',src:S.M.D.eng,cuts:'100, 1000'});
  out.kw=tryMake({kind:'keywords',name:'vivienda_kw',text:S.M.text,rules:'housing: rent*, housing, vivienda*\nclimate: clima*, climate'});
  out.recode=tryMake({kind:'recode',name:'pt2',src:'post_type',recode:'photo, video = visual\nlink = link',keep:true});
  out.bad=tryMake({kind:'formula',name:'x',expr:'alert(1)'});
  out.bad2=tryMake({kind:'formula',name:'y',expr:'[Likes]; fetch(1)'});
  const q=colObj('eng_q');out.qdist=[...new Set(q.raw)].sort().join(' | ');
  out.kwd=Object.entries(colObj('vivienda_kw').raw.reduce((m,v)=>(m[v]=(m[v]||0)+1,m),{})).map(x=>x.join('=')).join(',');
  out.inCatalog=['neg_share','eng_q','vivienda_kw','pt2'].every(n=>baCatalog().some(v=>v.name===n&&v.group==='created'));
  out.survivesFinalize=(finalize(true),!!S.T.byName.get('neg_share'));
  return out});
console.log('   ',JSON.stringify(nv));
ok(nv.formula==='neg_share:number','formula variable');ok(nv.bins==='eng_q:category'&&nv.qdist.split('|').length===4,'quartile bins: '+nv.qdist);ok(nv.custom==='eng_c:category','custom cut points');
ok(nv.kw==='vivienda_kw:category','keyword variable: '+nv.kwd);ok(nv.recode==='pt2:category','recode');ok(/^ERR/.test(nv.bad)&&/^ERR/.test(nv.bad2),'formula rejects code: '+nv.bad+' / '+nv.bad2);
ok(nv.inCatalog,'new variables listed as “Created here”');ok(nv.survivesFinalize,'new variables survive a recompute');
// a sentence with a created variable
ok(await pg.evaluate(()=>{Object.assign(BQ,{m:'neg_share',agg:'mean',by:'eng_q',by2:'',split:'',only:{col:'',val:''},view:'chart'});const P=panelById('sentence').P;baCtl(P);renderPanel(P);return !P.out.querySelector('.err')&&P.cards.length>0}),'sentence uses created variables');
// UI path: Variables → new variable card
await pg.evaluate(()=>activate('vars'));await pg.waitForTimeout(500);
await pg.locator('.ba-view',{hasText:'formula'}).click();await pg.waitForTimeout(200);
await pg.locator('textarea.ba-ta').fill('log1p([engagement])');await pg.locator('section:not([hidden]) input[placeholder="variable_name"]').fill('log_eng');await pg.waitForTimeout(450);
await pg.locator('button',{hasText:'Add to the dataset'}).click();await pg.waitForTimeout(600);
ok(await pg.evaluate(()=>!!S.T.byName.get('log_eng')&&ACTIVE_TAB==='vars'),'new variable from the Variables screen');
// CSV export
{const [dl]=await Promise.all([pg.waitForEvent('download'),pg.evaluate(()=>baExportCsv(false))]);const txt=require('fs').readFileSync(await dl.path(),'utf8').replace(/^﻿/,'');const lines=txt.split(/\r?\n/).filter(Boolean);const hd=lines[0];
 ok(lines.length===3001&&/log_eng/.test(hd)&&/post_type/.test(hd)&&/engagement/.test(hd)&&/Page Name/.test(hd),'CSV export: '+(lines.length-1)+' rows, '+hd.split(',').length+' columns incl. file, derived and created')}
// Correlate tab draws
ok(await pg.evaluate(()=>{activate('corr');const P=panelById('corr').P;return !P.out.querySelector('.err')&&P.out.querySelectorAll('canvas').length>0}),'Correlate step draws');
// JSON-LD export
const [dl]=await Promise.all([pg.waitForEvent('download'),pg.evaluate(()=>{activate('vars');baExportJsonLd()})]);const fp=await dl.path();const j=JSON.parse(require('fs').readFileSync(fp,'utf8'));
ok(j['@graph'].length===3000&&j['@graph'][0].post_type&&j['@graph'][0].reactions&&j['@graph'][0].reactions.length>=7,'JSON-LD export: '+j['@graph'].length+' posts, keys '+Object.keys(j['@graph'][0]).join(','));
const g0=j['@graph'][0];ok(/^atlid:facebook\/post\/facebook-row\d+$|^atlid:facebook\/post\/[^\s]+$/.test(g0['@id'])&&g0.platform==='atl:platform/facebook'&&g0.reactions.every(r=>/^atl:reaction\//.test(r.reaction_kind)&&('count' in r||'net_count' in r||'ratio' in r)),'JSON-LD follows the v0.6 IRI rule: '+g0['@id']+' · '+JSON.stringify(g0.reactions[0]));
// v0.6: a comments file is joined through the ontology's crosswalk (linked_file_schemas), orphans counted
{const fs=require('fs');const posts=fs.readFileSync(`${ROOT}/fx/twitter_1000.csv`,'utf8'),com=fs.readFileSync(`${ROOT}/fx/twitter_comments.csv`,'utf8');
 const r=await pg.evaluate(async([posts,com])=>{App.ingest(App.textToTable(posts,{}),'twitter_1000.csv');App.finalize(false);
   const t=App.sideTable(com);return await new Promise((res,rej)=>App.respFromTable(t,'twitter_comments.csv',R=>res({by:R.linkedBy,n:R.n,orph:R.orphans,total:R.total}),null,e=>res({err:e.message})))},[posts,com]);
 ok(r.by&&/comments_generic/.test(r.by)&&r.n>=1900&&r.orph>=1,'comments file joined by the crosswalk: '+JSON.stringify(r));
 // duplicate rows are flagged
 const lines=posts.trim().split('\n'),dup=lines.concat(lines.slice(1,51)).join('\n');
 const w=await pg.evaluate(t=>{App.ingest(App.textToTable(t,{}),'dup.csv');App.finalize(false);return App.buildDiag().filter(d=>d[0]==='warn').map(d=>d[1])},dup);
 ok(w.some(m=>/^50 rows repeat another row exactly/.test(m)),'50 repeated rows are flagged: '+(w.find(m=>/repeat/.test(m))||'none'));
 const lines2=lines.slice(0,51).concat(lines.slice(1,11).map(l=>l.replace(/,(\d+),(\d+),/,(m,a,b)=>','+(+a+1)+','+b+','))).join('\n');
 const w2=await pg.evaluate(t=>{App.ingest(App.textToTable(t,{}),'dup2.csv');App.finalize(false);return App.buildDiag().filter(d=>d[0]==='warn').map(d=>d[1])},lines2);
 ok(w2.some(m=>/^10 rows have a post id/.test(m)),'the same post id observed twice is flagged: '+(w2.find(m=>/post id/.test(m))||'none'));}
// round 3: fixes found by the cross-check and the UX walk
{const fs=require('fs');const load=async f=>{await pg.evaluate(()=>{const b=document.querySelector('#btn-new');if(b&&!b.hidden)b.click()});await pg.waitForTimeout(200);
   const [fc]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#drop')]);await fc.setFiles(f);await pg.waitForFunction(f=>S.fileName===f.split('/').pop()&&!document.querySelector('#app').hidden,f,{timeout:30000});await pg.waitForTimeout(300)};
 await load(`${ROOT}/fx/twitter_1000.csv`);await pg.evaluate(()=>{S.forced='facebook';App.applyRoles();App.finalize(false)});
 await load(`${ROOT}/fx/reddit_1000.csv`);ok(await pg.evaluate(()=>S.platform)==='reddit','a platform chosen for one file is not carried to the next');
 await load(`${ROOT}/fx/telegram.json`);ok(await pg.evaluate(()=>S.M.time)==='date_unixtime','Telegram: the epoch column wins over the zone-less date');
 await load(`${ROOT}/fx/generic.csv`);ok(await pg.evaluate(()=>S.M.author)==='who','generic file: author found by the ontology’s fallback name patterns');
 await load(`${ROOT}/fx/facebook_demo.csv`);
 const [d2]=await Promise.all([pg.waitForEvent('download'),pg.evaluate(()=>baExportCsv(true))]);const row=fs.readFileSync(await d2.path(),'utf8').split('\n')[1];
 ok(/,2026-09-15 19:19:03,/.test(row),'zone-less times are exported as written, not as UTC: '+row.slice(0,60));
 ok(await pg.evaluate(()=>Math.abs(App.tq975(5)-2.5706)<1e-3&&Math.abs(App.tq975(30)-2.0423)<1e-3),'95% intervals use Student’s t');
 const m=await pg.evaluate(()=>{activate('model');S.ui.model=Object.assign(modelDefaults(),{preds:['text_length','word_count','engagement_z']});const P=panelById('model').P;renderPanel(P);return [...P.out.querySelectorAll('.note')].map(n=>n.textContent).join(' | ')});
 ok(/computed from the target: engagement_z/.test(m)&&/text_length & word_count/.test(m),'regression warns about circular and twin predictors');
 ok(await pg.evaluate(()=>modelDefaults().preds.join(','))!=='text_length,word_count','default predictors are not two measures of the same thing: '+await pg.evaluate(()=>modelDefaults().preds.join(',')));}
// release candidate: statistics, binary refusal, CSV policy, CSP
{const fs=require('fs');
 ok(await pg.evaluate(()=>Math.abs(App.tSf2(2.5,10)-0.031446844236)<1e-10&&Math.abs(App.tSf2(1.96,30)-0.059342312896)<1e-10),'Student t p-values match the reference to 1e-10');
 ok(await pg.evaluate(()=>Math.abs(App.tq975(1)-12.706204736)<1e-8&&Math.abs(App.tq975(5)-2.570581836)<1e-8),'t quantiles are exact for small groups');
 // Spearman over the rows a pair shares, not over whole columns
 const sp=await pg.evaluate(()=>{const a=Float64Array.from([1,2,3,4,5,6,7,8]),b=Float64Array.from([8,7,NaN,5,4,3,2,1]);
   const[ra,rb]=App.ranksPair(a,b);return{ra:Array.from(ra),rb:Array.from(rb)}});
 ok((sp.ra[2]==null||Number.isNaN(sp.ra[2]))&&sp.ra[3]===3&&sp.rb[3]===5&&sp.rb[0]===7,'pairwise ranks skip the rows the other column is missing: '+JSON.stringify(sp.ra));
 // a column that never varies leaves its diagonal blank
 await pg.evaluate(()=>{const b=document.querySelector('#btn-new');if(b&&!b.hidden)b.click()});
 const [fc2]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#drop')]);await fc2.setFiles(`${ROOT}/rc/fx/ties.csv`);
 await pg.waitForFunction(()=>S.fileName==='ties.csv'&&!document.querySelector('#app').hidden,null,{timeout:30000});
 const dg=await pg.evaluate(()=>{const c=['reply_count','favorite_count'].filter(x=>numArr(x));const r=corrData(c,'pearson');return[r.R[0],r.R[3]]});
 ok(dg[0]!==dg[0]&&dg[1]===1,'a constant column leaves the diagonal blank, a varying one shows 1: '+JSON.stringify(dg));
 // @handles survive the CSV export; a function call is still neutralised
 await pg.evaluate(()=>{const b=document.querySelector('#btn-new');if(b&&!b.hidden)b.click();App.loadDemo('twitter')});
 await pg.waitForFunction(()=>S.T&&S.T.n>0&&!document.querySelector('#app').hidden,null,{timeout:30000});
 const [d4]=await Promise.all([pg.waitForEvent('download'),pg.evaluate(()=>baExportCsv(true))]);
 const csv=fs.readFileSync(await d4.path(),'utf8');
 const h=(csv.match(/@[a-z]+[0-9]*/)||[''])[0];
 ok(h&&csv.includes(','+h+',')&&!csv.includes(",'"+h),'an @handle is exported unchanged ('+h+')');
 ok(await pg.evaluate(()=>[["=1+1","'=1+1"],["@SUM(1:9)","'@SUM(1:9)"],["@alpha","@alpha"],["-5","-5"],["+34 600","'+34 600"]]
    .every(([i,o])=>csvCell(i)===o)),'CSV policy: formulas escaped, handles and numbers untouched');
 // a PNG named .csv is refused
 await pg.evaluate(()=>{const b=document.querySelector('#btn-new');if(b&&!b.hidden)b.click()});
 let asked=null;pg.once('dialog',d=>{asked=d.message();d.dismiss()});
 const [fc5]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#drop')]);await fc5.setFiles(`${ROOT}/rc/fx/binary.csv`);
 await pg.waitForTimeout(900);
 ok(asked&&/PNG image/.test(asked)&&await pg.evaluate(()=>document.querySelector('#app').hidden),'a PNG named .csv is refused with a plain message');
 // the policy blocks any connection that is not loopback
 ok(await pg.evaluate(async()=>{try{await fetch('https://example.com/');return false}catch(e){return true}}),'Content-Security-Policy blocks a connection to any other host');}
// 1.0: what the reader asked for in December
{await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(900);
 const g=await pg.evaluate(()=>{const r={};const run=()=>{activate('sentence');const P=panelById('sentence').P;
   Object.assign(BQ,{m:S.M.D.eng,agg:'mean',by:S.M.author,by2:'',split:'',only:{col:'',val:''},view:'chart'});baCtl(P);renderPanel(P);
   return{rows:P.cards[0].data.rows.length,sub:P.cards[0].subEl.textContent}};
  S.ui.maxGroups='auto';r.auto=run();S.ui.maxGroups='all';r.all=run();S.ui.maxGroups='10';r.ten=run();S.ui.maxGroups='auto';return r});
 ok(g.auto.rows===15&&g.all.rows===20&&g.ten.rows===10&&/15 largest of 20/.test(g.auto.sub)&&!/largest of/.test(g.all.sub),
   'groups shown: auto 15, all 20, ten 10 — and the subtitle says when a chart is truncated: '+JSON.stringify([g.auto.rows,g.all.rows,g.ten.rows]));
 // the ⚙ next to PNG and CSV, and what it changes
 await pg.evaluate(()=>{activate('sentence');renderPanel(panelById('sentence').P)});
 const btns=await pg.evaluate(()=>[...document.querySelectorAll('section:not([hidden]) .card .cbtns button')].map(b=>b.textContent.trim()));
 ok(btns.slice(0,3).join(' ')==='⬇ PNG ⬇ CSV ⚙','every chart offers PNG, CSV and appearance: '+btns.slice(0,3).join(' '));
 await pg.click('section:not([hidden]) .card .cbtns button:nth-child(3)');await pg.waitForTimeout(300);
 ok(await pg.locator('#csmodal').count()===1,'the ⚙ opens the appearance dialog');
 const styled=await pg.evaluate(()=>{const P=panelById('sentence').P,c=P.cards[0];
   CARD_STYLE.set(c.key,{colors:['#ff0000'],opacity:.5,legend:false,grid:false,values:true,height:420});
   renderPanel(P);const c2=panelById('sentence').P.cards[0];
   return{bg:String(c2.chart.data.datasets[0].backgroundColor),border:c2.chart.data.datasets[0].borderColor,
     legend:c2.chart.options.plugins.legend.display,h:c2.wrap.style.height}});
 ok(styled.border==='#ff0000'&&/^rgba\(255,0,0,0?\.5\)$/.test(styled.bg)&&styled.legend===false&&styled.h==='420px',
   'a chart keeps its own colour, opacity, legend and height across a redraw: '+JSON.stringify(styled));
 await pg.evaluate(()=>{CARD_STYLE.clear();renderPanel(panelById('sentence').P)});
 await pg.evaluate(()=>{const m=document.querySelector('#csmodal');if(m)m.remove()});
 // word clouds are back under Analyse; Compare leads Relate
 ok(await pg.evaluate(()=>TAB_GROUPS.find(g2=>g2[0]==='s3')[2].includes('clouds')),'word clouds have a tab under Analyse again');
 const rel=await pg.evaluate(()=>{activate('compare');const P=panelById('compare').P;
   return{q:P.q===RQ,cards:P.cards.map(c=>c.title),sug:[...P.ctl.querySelectorAll('.ba-sug button')].map(b=>b.textContent),
     sentence:!!P.ctl.querySelector('.ba-sent'),views:[...P.ctl.querySelectorAll('.ba-view')].map(b=>b.textContent)}});
 ok(rel.sentence&&rel.views.join(',')==='chart,table,posts'&&rel.cards.length>0,'Relate opens with the same sentence builder and the three views');
 ok(rel.sug.some(s=>/by account/i.test(s))&&rel.sug.length>=6,'Relate suggests per-account comparisons: '+rel.sug.slice(0,3).join(' · '));
 ok(await pg.evaluate(()=>{const before=JSON.stringify(BQ);activate('compare');RQ.by='';RQ.m=WA_POSTS;baCtl(panelById('compare').P);return JSON.stringify(BQ)===before}),
   'Compare keeps its own question: Explore is untouched');}
console.log('errors:',errs.join(' || '));await b.close()})();
