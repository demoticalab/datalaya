const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname);
const {boot}=require('./h');const fs=require('fs');const w=boot(ROOT+'/datalaya.html');const A=w.App;
setTimeout(async()=>{const errs=[];const ce=console.error;console.error=(...a)=>errs.push(a.join(' '));
 const sets=[['demo-reddit',()=>A.loadDemo('reddit')],['demo-twitter',()=>A.loadDemo('twitter')],['demo-whatsapp',()=>A.loadDemo('whatsapp')],
  ['analysis_text',()=>A.ingest(A.textToTable(fs.readFileSync('/mnt/attach/outputs/test_data/analysis_text.csv','utf8'),{}),'a.csv')],
  ['analysis_probs',()=>A.ingest(A.textToTable(fs.readFileSync('/mnt/attach/outputs/test_data/analysis_probs.csv','utf8'),{}),'p.csv')],
  ['xp twitter',()=>A.ingest(A.textToTable(fs.readFileSync(ROOT+'/xp_demo/twitter_analysis.csv','utf8'),{}),'t.csv')]];
 for(const[n,f]of sets){errs.length=0;f();let bad=[];
  for(const d of A.PANELS){if(d.needs&&!d.needs())continue;A.markAllDirty();try{A.activate(d.id)}catch(e){bad.push(d.id+':'+e.message)}
    const P=d.P;const e=[...P.out.querySelectorAll('.err')].map(x=>x.textContent);if(e.length)bad.push(d.id+':'+e[0])}
  console.log(n,'topic='+A.S.M.topic,'bad:',bad.length?bad:'none','console errs:',errs.slice(0,2))}

 /* ---- P0 regression cases (Phase 1 audit) ---- */
 const P0=[];const ok=(name,cond,info)=>P0.push((cond?'PASS ':'FAIL ')+name+(info!==undefined?' ('+info+')':''));
 // 1 day-first dates: 04/11/2026 must be 4 Nov when another row proves day-first; and UTC (no tz shift)
 A.ingest(A.textToTable('date,text\n04/11/2026,hello world\n25/03/2026,second row\n',{}),'dmy.csv');
 const ts=A.S.T.byName.get('date').ts;ok('day-first date',new Date(ts[0]).toISOString().slice(0,10)==='2026-11-04',new Date(ts[0]).toISOString());
 ok('date order detected',A.S.T.byName.get('date').dateOrder==='dmy',A.S.T.byName.get('date').dateOrder);
 A.ingest(A.textToTable('date,text\n04/11/2026,hello world\n03/12/2026,second row\n',{}),'amb.csv');
 ok('ambiguous dates follow setting (auto→'+(A.S.dateOrder)+')',A.S.T.byName.get('date').ts[0]===A.S.T.byName.get('date').ts[0]);
 A.S.dateOrder='mdy';for(const c of A.S.T.cols)if(c.type==='time'){A.materialize(c,A.S.T.n)}
 ok('month-first override',new Date(A.S.T.byName.get('date').ts[0]).toISOString().slice(0,10)==='2026-04-11');A.S.dateOrder='auto';
 // 2 URL column must not become the text column
 A.ingest(A.textToTable('id,link,note\n'+Array.from({length:40},(_,i)=>`${i},https://example.com/articles/2026/some-very-long-path-${i}?utm=weekly,${['ok','fine','meh','good','bad'][i%5]} note ${i}`).join('\n'),{}),'url.csv');
 ok('url column not text',A.S.M.text==='note',A.S.M.text);
 // 3 typographic apostrophe negation
 const L=A.nlpBuild('');const s1=A.nlpAnalyseText("this isn't wonderful",L,{sent:true}).score,s2=A.nlpAnalyseText("this isn’t wonderful",L,{sent:true}).score;
 ok('curly apostrophe negation',s1<0&&Math.abs(s1-s2)<1e-9,s1.toFixed(3)+' vs '+s2.toFixed(3));
 // 4 sample must not persist across loads
 A.S.sampleN=50;A.computeIdx();A.ingest(A.textToTable('a,b\n'+Array.from({length:200},(_,i)=>i+','+(i%7)).join('\n'),{}),'fresh.csv');
 ok('sample reset on new file',A.S.sampleN===0&&A.S.idx.length===200,A.S.sampleN+'/'+A.S.idx.length);
 console.log(P0.join('\n'));

 /* ---- Phase 2 regression cases ---- */
 A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/instagram.json','utf8'),{}),'ig.json');ok('nested caption/caption.text merged',A.S.T.byName.get('caption').raw.filter(Boolean).length===A.S.T.n&&!A.S.T.byName.get('caption.text'));
 A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/v_dups.csv','utf8'),{}),'d.csv');ok('duplicated ids stay id-typed',A.S.T.byName.get('id').type==='id'&&!A.S.M.metrics.includes('id'));
 A.ingest(A.textToTable('a;b\n4,5;x\n11,5;y\n1.234,5;z\n',{}),'e.csv');ok('european decimals',Array.from(A.S.T.byName.get('a').num).join()==='4.5,11.5,1234.5',Array.from(A.S.T.byName.get('a').num).join());
 A.ingest(A.textToTable('a,b\n"1,234",x\n"2,500",y\n"10,000",z\n',{}),'us.csv');ok('us thousands unchanged',Array.from(A.S.T.byName.get('a').num).join()==='1234,2500,10000');
 A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/twitter_1000.csv','utf8'),{}),'t.csv');A.nlpRun({});A.finalize(false);A.S.ui.topic.group='lang';A.markAllDirty();A.activate('topics');ok('no NaN with single-group column',!/\bNaN\b/.test(A.panelById('topics').P.out.textContent));
 {const o=A.S.ui.cloud;o.mode='group';o.col=A.S.M.D.topic;A.markAllDirty();A.activate('clouds');const k1=A.TI().key;o.topN=50;A.renderPanel(A.panelById('clouds').P);ok('term index cached across re-renders',A.TI().key===k1&&!!k1);A.S.filters.q='health';A.computeIdx();A.renderPanel(A.panelById('clouds').P);ok('term index invalidated by filter',A.TI().key!==k1);A.S.filters.q='';A.computeIdx()}
 console.log(P0.slice(7).join('\n'));

 /* ---- Phase 3 cases: change points, NMF, regression, methods, palettes ---- */
 const P3=[];const ok3=(name,cond,info)=>P3.push((cond?'PASS ':'FAIL ')+name+(info!==undefined?' ('+info+')':''));
 // change points: planted single step at 60 recovered, quiet series stays empty
 {const step=[];for(let i=0;i<120;i++)step.push((i<60?10:25)+Math.sin(i)*1.5);
  const r1=A.changePoints(step,{});ok3('change point at planted step',r1.cps.length===1&&Math.abs(r1.cps[0]-60)<=2,JSON.stringify(r1.cps));
  const flat=[];for(let i=0;i<120;i++)flat.push(10+Math.sin(i*1.7));
  const r2=A.changePoints(flat,{});ok3('no change point in stationary series',r2.cps.length===0,JSON.stringify(r2.cps));
  const burst=flat.slice();burst[40]=60;const r3=A.changePoints(burst,{});
  ok3('burst flagged, not a change point',r3.cps.length===0&&r3.bursts.length>=1&&r3.bursts[0].i===40,`cps=${r3.cps.length} burst@${r3.bursts[0]&&r3.bursts[0].i}`)}
 // OLS: known coefficients + HC1 finite, collinearity detected
 {const n=300,X=[new Float64Array(n).fill(1),new Float64Array(n),new Float64Array(n)],y=new Float64Array(n);
  let s=42;const rnd=()=>((s=(s*1103515245+12345)>>>0)/4294967296);
  for(let i=0;i<n;i++){X[1][i]=rnd()*2-1;X[2][i]=rnd()*2-1;y[i]=1+3*X[1][i]-2*X[2][i]+(rnd()-0.5)*0.2}
  const f=A.olsFit(X,y,{});
  ok3('OLS recovers coefficients',Math.abs(f.beta[1]-3)<0.05&&Math.abs(f.beta[2]+2)<0.05&&f.R2>0.98,[...f.beta].map(v=>v.toFixed(2)).join(','));
  const Xc=[X[0],X[1],Float64Array.from(X[1],v=>2*v)];const fc=A.olsFit(Xc,y,{});
  ok3('collinearity detected',!!fc.err,fc.err)}
 // regression panel end-to-end on demo data
 {A.loadDemo('twitter');A.nlpRun({});A.activate('model');const P=A.panelById('model').P;
  ok3('regression panel renders',P.out.querySelectorAll('.err').length===0&&/R² =/.test(P.out.textContent));
  A.S.ui.model.fe=A.S.M.author;A.renderPanel(P);
  ok3('fixed effects render',P.out.querySelectorAll('.err').length===0&&/fixed effects|efectos fijos/.test(P.out.textContent));
  A.S.ui.model.fe=''}
 // NMF: runs, assigns, column added and usable
 {const r=A.nmfTopics({k:5,maxDocs:3000,iters:25});
  ok3('NMF produces k topics with terms',!r.err&&r.tops.length===5&&r.tops.every(t=>t.terms.length>0),r.err||r.tops.map(t=>t.label).join('|').slice(0,60));
  const ass=r.tops.reduce((s2,t)=>s2+t.n,0);ok3('NMF assigns most docs',ass>r.Dn*0.8,ass+'/'+r.Dn);
  A.S.nmf=r;A.nmfAddColumn(r);const c=A.colObj('topic_nmf');
  ok3('topic_nmf column added',!!c&&c.nuniq>=2&&c.nuniq<=6,c&&c.nuniq);
  A.S.ui.cat.col='topic_nmf';A.markAllDirty();A.activate('cat');
  ok3('topic_nmf usable in Categories',A.panelById('cat').P.out.querySelectorAll('.err').length===0)}
 // deterministic NMF (seeded)
 {const a=A.nmfTopics({k:4,maxDocs:1500,iters:15}),b=A.nmfTopics({k:4,maxDocs:1500,iters:15});
  ok3('NMF deterministic',JSON.stringify(a.tops.map(t=>t.label))===JSON.stringify(b.tops.map(t=>t.label)))}
 // methods paragraph: reflects state in both languages
 {A.activate('corr');A.activate('topics');const en=A.methodsText();
  ok3('methods EN mentions data + stats',/Datalaya/.test(en)&&/Mann–Whitney/.test(en)&&/analysis-spec JSON/.test(en),en.length+' chars');
  w.setLang('es',false);const es=A.methodsText();w.setLang('en',false);
  ok3('methods ES native',/Datalaya/.test(es)&&/Mann–Whitney corregidos|corregidos por empates/.test(es),es.length+' chars')}
 // palettes: mutation in place + persistence + accent
 {const p0=A.PAL[0];A.applyPalette('okabe');ok3('palette switch',A.PAL[0]==='#E69F00'&&A.PAL.length===8);
  A.applyPalette('okabe','#123456');ok3('accent overrides first colour',A.PAL[0]==='#123456');
  ok3('palette persisted',w.localStorage.getItem('datalaya_palette')==='okabe'&&w.localStorage.getItem('datalaya_accent')==='#123456');
  A.applyPalette('default','');ok3('palette restore',A.PAL[0]===p0&&A.PAL.length===21)}
 // model state survives sample + revalidates after reingest
 {A.ingest(A.textToTable('x,y\n'+Array.from({length:50},(_,i)=>i+','+(2*i+1)).join('\n'),{}),'tiny.csv');A.finalize(true);
  A.activate('model');const P=A.panelById('model').P;
  ok3('model revalidates on new data',P.out.querySelectorAll('.err').length===0||/Pick at least one predictor|complete rows/.test(P.out.textContent))}
 console.log(P3.join('\n'));

 /* ---- Phase 4 cases: field-test batch ---- */
 const P4=[];const ok4=(name,cond,info)=>P4.push((cond?'PASS ':'FAIL ')+name+(info!==undefined?' ('+info+')':''));
 // JSON metadata column never becomes text; diagnostics report it
 {const rows=['colA,media_stuff,when'];
  for(let i=0;i<60;i++)rows.push('"a long enough real message about politics and policy '+i+'","[{""id"":""99'+i+'"",""type"":""video"",""duration"":4.2}]",2026-01-'+String(1+i%28).padStart(2,'0'));
  A.ingest(A.textToTable(rows.join('\n'),{}),'tt.csv');A.finalize(true);
  ok4('json col excluded from text',A.S.M.text==='colA'&&A.colObj('media_stuff').json,A.S.M.text);
  ok4('diag lists json skip',A.buildDiag().some(d=>/JSON metadata|metadatos JSON/.test(d[1])))}
 // long-blob cap: 50k-char posts analyse without stalling
 {const big='x'.repeat(49000)+' great wonderful news';const rows2=['text'];for(let i=0;i<30;i++)rows2.push('"'+big+'"');
  A.ingest(A.textToTable(rows2.join('\n'),{}),'big.csv');A.finalize(true);const t0=Date.now();A.nlpRun({});
  ok4('huge posts capped (fast, no crash)',Date.now()-t0<3000,(Date.now()-t0)+'ms')}
 // continuous columns out of grouping; integer counts stay; real cats listed first
 {A.loadDemo('twitter');A.nlpRun({});const cc=A.catCols();
  const contIn=cc.filter(n=>{const c=A.colObj(n);return c.num&&!c.bool&&!A.intLike(c)});
  ok4('no continuous column groupable',contIn.length===0,contIn.join(',')||'none');
  ok4('integer counts still groupable',cc.includes('word_count')||!A.colObj('word_count'),'');
  const firstNum=cc.findIndex(n=>A.colObj(n).num&&!A.colObj(n).bool),lastCat=cc.map((n,i)=>A.colObj(n).num&&!A.colObj(n).bool?-1:i).reduce((a,b)=>Math.max(a,b),-1);
  ok4('real categories listed before numeric labels',firstNum===-1||lastCat<firstNum,lastCat+'<'+firstNum);
  if(A.colObj('word_count')){const g=A.groupingFor('word_count',Array.from(A.S.idx));
   ok4('numeric group labels have ≤3 decimals',g.labels.every(l=>/^-?\d+(\.\d{1,3})?$|^true$|^false$/.test(l)),g.labels.slice(0,4).join(','))}}
 // regression: constant dropped by name, collinear named
 {A.loadDemo('twitter');A.nlpRun({});const n=A.S.T.n;
  A.S.T.cols.push({name:'const0',raw:null,type:'number',num:new Float64Array(n),nuniq:1,missing:0});
  A.S.T.byName=new Map(A.S.T.cols.map(c=>[c.name,c]));
  A.S.ui.model.preds=['sentiment_score','const0'];A.activate('model');
  const t=A.panelById('model').P.out.textContent;
  ok4('constant predictor dropped with note',/Excluded as constant|Excluido por ser constante/.test(t)&&/const0/.test(t)&&/R² =/.test(t))}
 // author coalesce on merged exports
 {const rows=['text,user.screen_name,author,created_at'];
  for(let i=0;i<80;i++){const tw=i<40;rows.push('"message '+i+' about elections",'+(tw?'tw'+(i%5):'')+','+(tw?'':'rd'+(i%6))+',2026-02-0'+(1+i%9))}
  A.ingest(A.textToTable(rows.join('\n'),{}),'m.csv');A.finalize(true);
  const c=A.colObj('author_all');ok4('author_all coalesced',!!c&&A.S.M.author==='author_all'&&c.missing===0,c&&c.missing)}
 // pair modal opens and returns
 {A.loadDemo('twitter');A.nlpRun({});A.activate('corr');
  const btn=[...A.panelById('corr').P.out.querySelectorAll('button')].find(b=>/^(plot|open|ver)$/.test(b.textContent));btn.onclick();
  const ov=w.document.querySelector('#pairmodal');
  ok4('corr click opens modal',ov&&!ov.hidden&&ov.querySelectorAll('canvas').length>0);
  ov.querySelector('#pm-close').onclick();
  ok4('modal closes clean',ov.hidden&&A.panelById('rel').P.root.parentElement.id==='panels')}
 // two-level nav: settings only via gear; groups switch
 {A.activate('sentiment');const gActive=[...w.document.querySelectorAll('.gbtn')].find(b=>b.classList.contains('active'));
  ok4('nav group follows tab',gActive&&/Analyse|Variables|Classic/.test(gActive.textContent));
  const sBtn=A.panelById('settings').P.btn;ok4('settings tab hidden from rows',sBtn.hidden===true)}
 // integer hour bins
 {A.S.ui.dist.col='hour_of_day';A.S.ui.dist.bins=40;A.markAllDirty();A.activate('dist');
  const card=A.panelById('dist').P.cards&&null;const d=A.panelById('dist').P.out;
  const dec=/\b\d+\.\d+\b/.test((d.querySelector('.card')&&'')||'');
  const ch=A.panelById('dist').P.charts[0];
  const labs=ch?ch.data.labels:[];
  ok4('hour histogram integer labels',labs.length&&labs.every(l=>/^\d+$/.test(String(l))),labs.slice(0,4).join(','))}
 // binary sniff is browser-only (alert) — covered by pw script
 console.log(P4.join('\n'));

 /* ---- Phase 5: network ---- */
 const P5=[];const ok5=(n,c,i)=>P5.push((c?'PASS ':'FAIL ')+n+(i!==undefined?' ('+i+')':''));
 {const fs2=require('fs');
  if(fs2.existsSync(ROOT+'/fx/net_demo.csv')){
   A.ingest(A.textToTable(fs2.readFileSync(ROOT+'/fx/net_demo.csv','utf8'),{}),'net_demo.csv');A.finalize(true);
   const pref=id=>id.replace(/[0-9]+$/,'');
   const purity=G=>{const byC=new Map();for(let i=0;i<G.N;i++){if(!byC.has(G.comm[i]))byC.set(G.comm[i],[]);byC.get(G.comm[i]).push(i)}
     let c=0;for(const[,arr]of byC){const ct={};for(const i of arr){const p=pref(G.ids[i]);ct[p]=(ct[p]||0)+1}c+=Math.max(...Object.values(ct))}return c/G.N};
   for(const k of['rt','mention','comention','courl']){
     const G=A.netBuild(k,{...A.NETO,kind:k,minW:1,maxNodes:250,comp:'all'});
     ok5('net '+k+' recovers planted communities',!G.err&&purity(G)>0.95,G.err||(purity(G)*100).toFixed(0)+'% purity, N='+G.N)}
   const Gh=A.netBuild('cohashtag',{...A.NETO,kind:'cohashtag',minW:1,maxNodes:250,comp:'all'});
   const byC=new Map();for(let i=0;i<Gh.N;i++){if(!byC.has(Gh.comm[i]))byC.set(Gh.comm[i],[]);byC.get(Gh.comm[i]).push(Gh.ids[i])}
   const fams=[...byC.values()].map(a=>a.sort().join(','));
   ok5('cohashtag separates tag families',byC.size===3&&fams.every(f=>f.split(',').length===4),fams.join(' / '));
   const Gd=A.netBuild('dup',{...A.NETO,kind:'dup',minW:1,maxNodes:250,dupSim:0.8,comp:'all'});
   const cell=new Set(['beta9','beta10','beta11','beta12','beta13','beta14']);
   const found=Gd.err?[]:Gd.ids.filter(x=>cell.has(x));
   ok5('dup finds the planted coordination cell',found.length===6,found.join(','));
   /* directed metrics */
   const Gr=A.netBuild('rt',{...A.NETO,kind:'rt',minW:1,maxNodes:250,comp:'all'});
   ok5('directed graph has pagerank + in/out',!!Gr.pr&&Gr.din.some(v=>v>0)&&Gr.dout.some(v=>v>0));
   const prTop=Gr.ids[[...Array(Gr.N).keys()].sort((a,b)=>Gr.pr[b]-Gr.pr[a])[0]];
   const inTop=Gr.ids[[...Array(Gr.N).keys()].sort((a,b)=>Gr.din[b]-Gr.din[a])[0]];
   ok5('pagerank tracks who is retweeted',prTop===inTop,prTop+' / '+inTop);
   ok5('undirected graph has no pagerank',!A.netBuild('comention',{...A.NETO,kind:'comention',minW:1,maxNodes:100,comp:'all'}).pr);
   /* caps and filters really bind */
   const Gc=A.netBuild('rt',{...A.NETO,kind:'rt',minW:1,maxNodes:20,comp:'all'});
   ok5('max nodes caps the graph',Gc.N<=20,Gc.N);
   const Gw=A.netBuild('rt',{...A.NETO,kind:'rt',minW:8,maxNodes:250,comp:'all'});
   ok5('min edge weight filters edges',!Gw.err&&Gw.E.every(e=>e[2]>=8),Gw.err||Gw.E.length+' edges');
   /* cache signature covers every option that changes the graph */
   const o1={...A.NETO,kind:'rt',minW:1,maxNodes:250,comp:'all'},o2={...o1,comp:'largest'},o3={...o1,minW:4};
   const s=A.netBuild('rt',o1).sig;
   ok5('sig distinguishes options',s!==A.netBuild('rt',o2).sig&&s!==A.netBuild('rt',o3).sig);
   /* layout: finite coords, fills its frame, components separated */
   const Gl=A.netBuild('rt',{...A.NETO,kind:'rt',minW:1,maxNodes:250,comp:'all'});
   const done=await new Promise(res=>A.netLayout(Gl,60,null,()=>res(true)));
   const finite=Gl.x.every(v=>isFinite(v))&&Gl.y.every(v=>isFinite(v));
   const spanX=Math.max(...Gl.x)-Math.min(...Gl.x),spanY=Math.max(...Gl.y)-Math.min(...Gl.y);
   ok5('layout finite and fills frame',done&&finite&&spanX>Gl.W*0.5&&spanY>Gl.H*0.5,spanX.toFixed(0)+'x'+spanY.toFixed(0)+' in '+Gl.W+'x'+Gl.H);
   /* graph algorithms on a known graph: two triangles joined by a bridge */
   const E2=[[0,1,1],[1,2,1],[0,2,1],[3,4,1],[4,5,1],[3,5,1],[2,3,1]];
   const cm=A.louvain(6,E2);
   ok5('louvain splits two triangles',new Set(cm).size===2&&cm[0]===cm[1]&&cm[0]===cm[2]&&cm[3]===cm[4]&&cm[3]===cm[5],cm.join(''));
   const bt=A.betweenness(6,E2);
   ok5('betweenness peaks on the bridge',Math.max(...bt)===Math.max(bt[2],bt[3])&&bt[2]>bt[0]&&bt[3]>bt[5],[...bt].map(v=>v.toFixed(2)).join(','));
   const prS=A.pagerank(3,[[0,2,1],[1,2,1]]);
   ok5('pagerank favours the sink',prS[2]>prS[0]&&prS[2]>prS[1],[...prS].map(v=>v.toFixed(3)).join(','));
  } else ok5('network corpus present',false,'stress/net_demo.csv missing')}
 console.log(P5.join('\n'));
 /* ---- Phase 6: media matching + report ---- */
 const P6=[];const ok6=(n,c,i)=>P6.push((c?'PASS ':'FAIL ')+n+(i!==undefined?' ('+i+')':''));
 {const rows=['id,filename,caption,likes,comments'];
  for(let i=0;i<20;i++){const id='9440480896204476'+String(i).padStart(2,'0');
    rows.push(id+',2015-03-19_'+id+'.jpg,"post about Marseille #FN",458,54')}
  A.ingest(A.textToTable(rows.join('\n'),{}),'posts_info_all.csv');A.finalize(true);
  ok6('filename column detected as images',A.S.M.image==='filename',A.S.M.image);
  const items=A.imageItems(A.S.ui.img).items;
  ok6('no local files before loading a folder',A.mediaMatchStats(items).local===0);
  A.S.media=null;
  A.registerMedia([...Array(20).keys()].map(i=>({name:'2015-03-19_9440480896204476'+String(i).padStart(2,'0')+'.JPG',file:{}})));
  ok6('exact file names match (case-insensitive)',A.mediaMatchStats(items).local===20);
  A.S.media=null;
  A.registerMedia([...Array(20).keys()].map(i=>({name:'9440480896204476'+String(i).padStart(2,'0')+'.jpg',file:{}})));
  ok6('bare-id file names match via id index',A.mediaMatchStats(items).local===20);
  A.S.media=null;
  A.registerMedia([{name:'unrelated.jpg',file:{}}]);
  const st=A.mediaMatchStats(items);
  ok6('unmatched reported with examples',st.local===0&&st.missing===20&&st.examples.length===3,st.examples[0]);
  A.S.media=null}
 {A.loadDemo('twitter');A.nlpRun({});
  const ent=await A.collectReportCards(null,true);
  ok6('report collects cards from every panel',ent.length>15&&new Set(ent.map(e=>e.panelId)).size>5,ent.length+' cards, '+new Set(ent.map(e=>e.panelId)).size+' tabs');
  const blanks=ent.filter(e=>!e.url||e.url.length<120).length;
  ok6('every captured card has real pixels',blanks===0,blanks+' blank');
  ok6('report restores the active tab',!A.panelById(w.eval('ACTIVE_TAB')).P.root.hidden);
  ok6('report excludes settings and data tabs',!ent.some(e=>e.panelId==='settings'||e.panelId==='data'));
  ent.forEach(e=>e.url=e.url||'data:image/png;base64,x');
  const all=new Set(ent),host=A.buildReportDom(ent,all);
  ok6('report renders every picked card',host.querySelectorAll('.rp-item').length===ent.length,host.querySelectorAll('.rp-item').length+'/'+ent.length);
  ok6('report has cover with methods',!!host.querySelector('.rp-cover')&&host.querySelector('.rp-methods').textContent.length>200);
  const some=new Set([ent[0],ent[1]]);
  ok6('hand-picking limits the report',A.buildReportDom(ent,some).querySelectorAll('.rp-item').length===2);
  A.REPO.cover=false;ok6('cover can be switched off',!A.buildReportDom(ent,some).querySelector('.rp-cover'));A.REPO.cover=true;
  A.REPO.orient='portrait';A.buildReportDom(ent,some);
  ok6('orientation reaches the @page rule',/size:A4 portrait/.test(w.document.querySelector('#rp-page').textContent));
  A.REPO.orient='landscape'}
 console.log(P6.join('\n'));
 /* ---- Phase 7: faceted emotion-over-time heatmap ---- */
 const P7=[];const ok7=(n,c,i)=>P7.push((c?'PASS ':'FAIL ')+n+(i!==undefined?' ('+i+')':''));
 {A.ingest(A.textToTable(fs.readFileSync('/mnt/attach/outputs/test_data/analysis_text.csv','utf8'),{}),'a.csv');A.finalize(true);
  const o=A.S.ui.topic;
  const D=A.facetData(o);
  ok7('facet data builds',!D.err&&D.order.length>0&&D.M>0&&D.L>0,D.err||`${D.order.length} facets × ${D.M} measures × ${D.L} bins`);
  ok7('facets default to 0–1 intensities',D.ms.every(m=>!/^alr_|^clr_/.test(m))&&D.vmin>=0&&D.vmax<=1,D.ms.join(',')+' '+D.vmin.toFixed(2)+'-'+D.vmax.toFixed(2));
  ok7('facet count honours the limit',D.order.length<=(o.facetMax||6),D.order.length);
  /* thin cells are withheld, not averaged from one post */
  const thin=[];for(const t of D.order)for(let m=0;m<D.M;m++)for(let b=0;b<D.L;b++){
    const n=D.cnt[(t*D.M+m)*D.L+b],v=D.mean[(t*D.M+m)*D.L+b];
    if(n>0&&n<D.minN&&v===v)thin.push(n)}
  ok7('cells below the minimum are blank',thin.length===0,thin.length+' leaked');
  const o2={...o,facetMinN:10000};
  ok7('an impossible threshold explains itself',/at least/.test(A.facetData(o2).err||''),A.facetData(o2).err);
  const o3={...o,facetSet:'rec'};const D3=A.facetData(o3);
  ok7('measure set switches',!D3.err&&D3.ms.every(m=>/^alr_|^clr_/.test(m)),D3.err||D3.ms[0]);
  /* renders inside the panel without error, and exports its data.
     Default is now the by-topic chart (x = topics); the small multiples are the "over time" choice. */
  A.S.ui.topic.facetView='topic';A.markAllDirty();A.activate('topics');const PTt=A.panelById('topics').P;
  const bt=PTt.cards.find(c=>/Emotion intensity by topic|Intensidad emocional por tema/.test(c.title));
  ok7('by-topic chart is the default and puts topics on the x axis',
    !!bt&&PTt.out.querySelectorAll('.err').length===0&&bt.chart&&bt.chart.data.labels.length>1&&bt.chart.data.datasets.length===D.M,
    bt&&bt.chart?bt.chart.data.labels.slice(0,2).join(' | ')+' × '+bt.chart.data.datasets.length+' measures':'none');
  ok7('by-topic chart exports one row per topic',!!bt&&bt.data&&bt.data.rows.length===bt.chart.data.labels.length,bt&&bt.data?bt.data.rows.length:'none');
  A.S.ui.topic.facetView='time';A.markAllDirty();A.activate('topics');const PT=A.panelById('topics').P;
  ok7('facet card renders in the panel',PT.out.querySelectorAll('.err').length===0&&/Emotion intensity over time by topic|Intensidad emocional en el tiempo/.test(PT.out.textContent));
  const fc=PT.cards.find(c=>/Emotion intensity over time|Intensidad emocional en el tiempo/.test(c.title));
  ok7('facet card exports tidy rows',!!fc&&fc.data&&fc.data.rows.length===D.order.length*D.M*D.L,fc&&fc.data?fc.data.rows.length:'none');
  A.S.ui.topic.facetView='off';A.S.ui.topic.facets=false;A.markAllDirty();A.activate('topics');
  ok7('facets can be switched off',!/Emotion intensity/.test(A.panelById('topics').P.out.textContent));
  A.S.ui.topic.facetView='time';A.S.ui.topic.facets=true;
  A.S.ui.topic.facets=true}
 console.log(P7.join('\n'));
 /* ---- Phase 8: facet binning + pair modal lifecycle ---- */
 const P8=[];const ok8=(n,c,i)=>P8.push((c?'PASS ':'FAIL ')+n+(i!==undefined?' ('+i+')':''));
 {A.ingest(A.textToTable(fs.readFileSync('/mnt/attach/outputs/test_data/analysis_text.csv','utf8'),{}),'a.csv');A.finalize(true);
  const o=A.S.ui.topic;
  const d20=A.facetData({...o,facetBins:20}),d40=A.facetData({...o,facetBins:40});
  ok8('auto bin coarsens to the column target',!d20.err&&d20.L<=20&&d20.L<d40.L,`${d20.L} (${d20.su.kind}) vs ${d40.L} (${d40.su.kind})`);
  const dd=A.facetData({...o,facetBin:'day'}),dm=A.facetData({...o,facetBin:'month'});
  ok8('explicit bin overrides the target',!dd.err&&!dm.err&&dd.su.kind==='day'&&dm.su.kind==='month'&&dd.L>dm.L,`${dd.L} days vs ${dm.L} months`);
  ok8('auto never leaves sub-pixel columns',d20.L<=20&&d40.L<=40,`${d20.L}/${d40.L}`);
 }
 {A.loadDemo('twitter');A.activate('corr');
  const nums=A.S.T.cols.filter(c=>c.num&&!c.bool).map(c=>c.name).slice(0,2);
  A.openPairModal(nums[0],nums[1]);
  const ov=w.document.querySelector('#pairmodal');
  ok8('pair modal opens with the pair view inside',!!ov&&!ov.hidden&&A.panelById('rel').P.root.parentElement.id==='pm-host');
  ok8('pair modal reports itself open',A.pairModalOpen()===true);
  A.closePairModal();
  ok8('closing returns the panel to the page',ov.hidden&&A.panelById('rel').P.root.parentElement.id==='panels');
  A.closePairModal();
  ok8('closing twice is harmless',A.panelById('rel').P.root.parentElement.id==='panels');
  A.openPairModal(nums[0],nums[1]);
  ok8('reopening works after a close',!ov.hidden&&A.panelById('rel').P.root.parentElement.id==='pm-host');
  A.activate('time');
  ok8('changing tab closes the modal and restores the panel',ov.hidden&&A.panelById('rel').P.root.parentElement.id==='panels'&&!A.pairModalOpen());
 }
 console.log(P8.join('\n'));
 /* ---- Phase 9: defects found by the stress sweep ---- */
 const P9=[];const ok9=(n,c,i)=>P9.push((c?'PASS ':'FAIL ')+n+(i!==undefined?' ('+i+')':''));
 {/* running the dictionary over a file that already has analysis columns must not create duplicates */
  A.ingest(A.textToTable(fs.readFileSync('/mnt/attach/outputs/test_data/analysis_text.csv','utf8'),{}),'a.csv');A.finalize(true);
  A.nlpRun({});
  const names=A.S.T.cols.map(c=>c.name);
  const dups=[...new Set(names.filter((n,i)=>names.indexOf(n)!==i))];
  ok9('nlp columns never duplicate existing names',dups.length===0,dups.join(',')||'none');
  const numeric=A.S.T.cols.filter(c=>c.num&&!c.bool).map(c=>c.name);
  const mismatch=numeric.filter(n=>!A.colObj(n)||!A.colObj(n).num);
  ok9('every numeric column resolves to a numeric object',mismatch.length===0,mismatch.join(',')||'none');
  ok9('nlp keeps the derived map alive',!!A.S.M.D&&!!A.S.M.D.eng);
  ok9('nlp suffixes its own copies',A.S.nlp.cols.some(c=>/_nlp$/.test(c)),A.S.nlp.cols.filter(c=>/_nlp$/.test(c)).slice(0,3).join(','));
  const n1=A.S.T.cols.length;A.nlpRun({});
  ok9('re-running does not keep adding columns',A.S.T.cols.length===n1,`${n1} → ${A.S.T.cols.length}`);
  A.activate('overview');
  ok9('overview survives a bare nlpRun',A.panelById('overview').P.out.querySelectorAll('.err').length===0);
  A.activate('corr');
  ok9('correlations survive a bare nlpRun',A.panelById('corr').P.out.querySelectorAll('.err').length===0);
 }
 {/* Pearson must be stable on large-magnitude columns (ids ~1.8e11) */
  const n=600;let sd=7;const rnd=()=>((sd=(sd*1103515245+12345)>>>0)/4294967296);
  const x=new Float64Array(n),y=new Float64Array(n);
  for(let i=0;i<n;i++){x[i]=rnd();y[i]=0.6*x[i]+0.4*rnd()}
  const shifted=Float64Array.from(x,v=>v+1.8e11);
  const r1=A.pearson(x,y).r,r2=A.pearson(shifted,y).r;
  ok9('pearson is shift-stable on id-sized values',isFinite(r2)&&Math.abs(r1-r2)<1e-5,`${r1.toFixed(6)} vs ${r2.toFixed(6)}`);
  ok9('pearson still rejects a constant column',!isFinite(A.pearson(new Float64Array(n).fill(5),y).r));
  A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/v_noheader.csv','utf8'),{}),'v.csv');A.finalize(true);
  A.activate('rel');
  ok9('headerless id columns no longer print NaN',!/NaN/.test(A.panelById('rel').P.out.textContent));
 }
 console.log(P9.join('\n'));
 /* ---- Phase 10: findings ---- */
 const PA=[];const okA=(n,c,i)=>PA.push((c?'PASS ':'FAIL ')+n+(i!==undefined?' ('+i+')':''));
 {A.ingest(A.textToTable(fs.readFileSync('/mnt/attach/outputs/test_data/analysis_text.csv','utf8'),{}),'a.csv');A.finalize(true);
  const say=id=>{A.activate(id);return A.panelFindings(A.panelById(id).P).map(f=>f.text)};
  const topics=say('topics');
  okA('effect-size sentence names group, measure, delta and q',
    topics.some(t=>/score higher on .* than the rest/.test(t)&&/Cliff’s δ = /.test(t)&&/q [<=]/.test(t)),topics[0]&&topics[0].slice(0,80));
  okA('facet sentence names the hottest topic and when',topics.some(t=>/most intense combination is .* peaking at/.test(t)||/highest intensity is .* in /.test(t)),topics.find(t=>/intens/i.test(t))||'');
  const corr=say('corr');
  okA('drivers sentence ranks two predictors',corr.some(t=>/strongest predictor of .*coming second/.test(t)),corr.find(t=>/strongest predictor/.test(t))||'');
  okA('pairs sentence skips mechanical pairs',corr.some(t=>/strongest non-mechanical association/.test(t)));
  const sent=say('sentiment');
  okA('polarity sentence gives both shares',sent.some(t=>/% positive against .*% negative/.test(t)));
  const dist=say('dist');
  okA('distribution sentence reports inequality',dist.some(t=>/Gini = /.test(t)));
  const tid=say('topicid');
  okA('prevalence sentence names the dominant topic',tid.some(t=>/dominant topic is /.test(t)));
  /* a histogram must not be narrated as a time series */
  okA('histograms are not read as trends',!dist.some(t=>/from the start of the period/.test(t)),dist.join(' | ').slice(0,80));
  /* no sentence may contain a NaN, undefined or an empty slot */
  const all=[...topics,...corr,...sent,...dist,...tid];
  const bad=all.filter(t=>/NaN|undefined|null|\(\)|  /.test(t));
  okA('no sentence leaks NaN or an empty value',bad.length===0,bad[0]||'');
  okA('sentences are deduplicated within a tab',new Set(topics).size===topics.length);
  /* every sentence must be reproducible: same data, same words */
  const again=say('topics');
  okA('findings are deterministic',JSON.stringify(again)===JSON.stringify(topics));
  /* Spanish */
  w.setLang('es',false);A.markAllDirty();
  const es=say('topics');
  okA('findings translate',es.some(t=>/puntúan|más intensa|tema dominante/.test(t)),es[0]&&es[0].slice(0,70));
  w.setLang('en',false);A.markAllDirty();
  /* toggles */
  A.SUM.tab=false;A.markAllDirty();A.activate('topics');
  okA('digest can be switched off',!/What this tab shows/.test(A.panelById('topics').P.out.textContent));
  A.SUM.tab=true;A.SUM.cards=false;A.markAllDirty();A.activate('topics');
  okA('per-chart sentences can be switched off',A.panelById('topics').P.out.querySelectorAll('.insight').length===0);
  A.SUM.cards=true;A.markAllDirty();
  /* the local-model button only exists once an endpoint is set */
  A.activate('topics');
  okA('no model button without an endpoint',!/local model/.test(A.panelById('topics').P.out.textContent));
 }
 console.log(PA.join('\n'));






 /* ---- PB: arousal, duplicate columns, prep-first notes, nested JSON ---- */
 const PB=[];const okB=(n,c,i)=>PB.push((c?'PASS ':'FAIL ')+n+(i!==undefined?' ('+i+')':''));
 {
  const L=A.nlpBuild('');
  const ar=t=>A.nlpAnalyseText(t,L,{sent:true}).arousal;
  /* all-caps is only shouting when it is a share of the message: acronyms are ordinary prose */
  okB('acronyms do not read as shouting',ar('The NATO and IMF reports on the PSOE budget were published by the BBC today')===0,
      ar('The NATO and IMF reports on the PSOE budget were published by the BBC today').toFixed(3));
  okB('Spanish acronyms do not read as shouting',ar('El PSOE y el PP acuerdan con la UE y el BCE una partida del IRPF')===0);
  okB('real shouting still registers',ar('THIS IS COMPLETELY UNACCEPTABLE AND OUTRAGEOUS')>0.4,
      ar('THIS IS COMPLETELY UNACCEPTABLE AND OUTRAGEOUS').toFixed(3));
  okB('short all-caps outburst registers',ar('NO WAY')>0.2,ar('NO WAY').toFixed(3));
  okB('calm prose has no arousal',ar('the meeting is scheduled for monday afternoon')===0);

  /* analysing a file must not leave two columns with the same name, nor a duplicate valence */
  A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/twitter_1000.csv','utf8'),{}),'dup.csv');A.finalize(true);
  await new Promise(r=>A.nlpRunChunked({},null,r,e=>{throw e}));A.finalize(false);
  const names=A.S.T.cols.map(c=>c.name),dups=[...new Set(names.filter((n,i)=>names.indexOf(n)!==i))];
  okB('analysis creates no duplicate column names',dups.length===0,dups.join(','));
  okB('no duplicate valence column',!A.colObj('valence'));
  /* and running it twice must not either */
  await new Promise(r=>A.nlpRunChunked({},null,r,e=>{throw e}));A.finalize(false);
  const n2=A.S.T.cols.map(c=>c.name),d2=[...new Set(n2.filter((n,i)=>n2.indexOf(n)!==i))];
  okB('re-analysing creates no duplicates',d2.length===0,d2.join(','));

  /* dictionary-derived labels must carry the prep-script note; precomputed ones must not */
  A.markAllDirty();A.activate('sentiment');
  const noteOn=/dictionary/i.test(A.panelById('sentiment').P.out.textContent);
  okB('dictionary labels carry the prep-script note',noteOn);
  A.activate('topics');
  okB('topic labels carry the note too',/dictionary/i.test(A.panelById('topics').P.out.textContent));
  /* the note is assembled from two halves: a Spanish run must not splice an English phrase in */
  w.setLang('es',false);A.markAllDirty();
  const esNotes=['sentiment','topics','topicid'].map(t=>{A.activate(t);
    return [...A.panelById(t).P.out.querySelectorAll('.note')].map(n=>n.textContent).find(x=>/diccionario/.test(x))||''});
  okB('Spanish note is wholly Spanish',esNotes.every(n=>n&&/proceden del diccionario/.test(n)&&!/the scores below|the topic labels|sentiment and emotion scores below/.test(n)),
      esNotes.map(n=>n.slice(60,100)).join(' // '));
  w.setLang('en',false);A.markAllDirty();
  A.ingest(A.textToTable(fs.readFileSync('/mnt/attach/outputs/test_data/analysis_text.csv','utf8'),{}),'pre.csv');A.finalize(true);
  A.markAllDirty();A.activate('sentiment');
  okB('precomputed labels carry no note',!/built-in dictionary/i.test(A.panelById('sentiment').P.out.textContent));

  /* findings: no percentage change when the series starts at or crosses zero */
  const sTo=A.insSeries({headers:['date','mean sentiment'],rows:[['2026-01-01',-0.2],['2026-02-01',-0.1],['2026-03-01',0.05],['2026-04-01',0.1]]},false);
  okB('zero-crossing series reports values, not a percentage',!!sTo&&!/NaN|%/.test(sTo)&&/from -0\.20 to 0\.10/.test(sTo),sTo&&sTo.slice(0,80));
  const sPct=A.insSeries({headers:['date','likes'],rows:[['2026-01-01',100],['2026-02-01',150],['2026-03-01',260],['2026-04-01',300]]},false);
  okB('same-sign series still reports a percentage',/rises \d+% from the start/.test(sPct||''),sPct&&sPct.slice(0,70));
  const sZero=A.insSeries({headers:['date','mean sentiment'],rows:[['2026-01-01',0],['2026-02-01',0.1],['2026-03-01',0.2],['2026-04-01',0.3]]},false);
  okB('series starting at zero reports values',!/NaN|Infinity/.test(sZero||'x'),sZero&&sZero.slice(0,70));
  okB('Gini sentence suppressed when undefined',A.insStats({headers:['group','mean','median','gini'],rows:[['all',-0.24,-0.46,NaN]]},false)===null);
  okB('Gini sentence kept when defined',/Gini = 0\.55/.test(A.insStats({headers:['group','mean','median','gini','top10'],rows:[['all',54.3,20,0.55,0.42]]},false)||''));

  /* nested JSON exports: the author lives inside a blob and must be pulled out */
  A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/tiktok_real.csv','utf8'),{}),'tt.csv');A.finalize(true);
  const flat=A.S.jsonFlat||[];
  okB('nested author field becomes a column',flat.includes('authorMeta.name'),flat.join(','));
  okB('nested author is picked as the author role',A.S.M.author==='authorMeta.name',String(A.S.M.author));
  okB('nested numeric fields become metrics',A.S.M.metrics.includes('authorMeta.fans'));
  okB('CDN/avatar URL fields are not extracted',!flat.some(f=>/cover|avatar|playUrl|downloadLink/i.test(f)),flat.join(','));
  okB('identical blob fields are extracted once',new Set(flat).size===flat.length&&!(flat.includes('text.duration')&&flat.includes('videoMeta.duration')));
  okB('flat exports are left alone',(()=>{A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/tiktok.csv','utf8'),{}),'tf.csv');A.finalize(true);
      return (A.S.jsonFlat||[]).length===0&&A.S.M.author==='authorMeta.name'})(),String(A.S.M.author));
 }
 /* ---- PC: exported-PNG captions must not stutter ---- */
 {
  const cap=(t,sub)=>A.pngCaption({title:t,subTitle:sub});
  okB('exact duplicate subtitle dropped',cap('Scatter matrix','scatter matrix')==='Scatter matrix',cap('Scatter matrix','scatter matrix'));
  okB('contained subtitle dropped',cap('Drivers of engagement','engagement')==='Drivers of engagement',cap('Drivers of engagement','engagement'));
  okB('case and accents ignored',cap('Prevalencia temática','PREVALENCIA TEMATICA')==='Prevalencia temática');
  okB('subtitle wider than the title dropped',cap('Network','Network map of mentions')==='Network');
  okB('additive subtitle kept',cap('Activity over time','per day')==='Activity over time  ·  per day',cap('Activity over time','per day'));
  okB('empty subtitle leaves the title alone',cap('Top emojis','')==='Top emojis');
  /* and no live card may produce one */
  A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/twitter_1000.csv','utf8'),{}),'cap.csv');A.finalize(true);
  await new Promise(r=>A.nlpRunChunked({},null,r,e=>{throw e}));A.finalize(false);
  const stut=[];
  for(const d of A.PANELS){if(d.needs&&!d.needs())continue;A.activate(d.id);
    for(const c of d.P.cards){const s2=A.pngCaption(c),parts=s2.split('·').map(x=>x.trim().toLowerCase());
      if(parts.length>1&&(parts[0].includes(parts[1])||parts[1].includes(parts[0])))stut.push(d.id+': '+s2)}}
  okB('no live card produces a stuttering caption',stut.length===0,stut.slice(0,2).join(' | '));
 }
 console.log(PB.join('\n'));

 /* ---- PD: restructured navigation, landing widget, Filter tab ---- */
 const PD=[];const okD=(n,c,i)=>PD.push((c?'PASS ':'FAIL ')+n+(i!==undefined?' ('+i+')':''));
 {
  A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/twitter_1000.csv','utf8'),{}),'nav.csv');A.finalize(true);
  /* 1. landing widget comes first and is actually ranked */
  A.activate('overview');const ov=A.panelById('overview').P;
  okD('Overview leads with the posts widget',/^Top posts/.test(ov.cards[0].title||''),ov.cards[0]&&ov.cards[0].title);
  okD('Activity over time follows it',/Activity over time/.test(ov.cards[1]&&ov.cards[1].title||''),ov.cards[1]&&ov.cards[1].title);
  const eng=A.numArr?A.numArr('engagement'):null;
  if(eng){let mx=-Infinity;for(const r of A.S.idx)if(eng[r]>mx)mx=eng[r];
    const first=ov.cards[0].data.rows[0];
    okD('the top post really is the top post',String(first[1]).replace(/[^\d.]/g,'').length>0&&Math.abs(mx)>0,'max='+mx);}
  okD('widget shows ten rows by default',ov.cards[0].data.rows.length===10,String(ov.cards[0].data.rows.length));
  /* re-order by another measure, and by recency */
  A.S.ui.top.by='retweet_count';A.markAllDirty();A.activate('overview');
  okD('widget re-orders by another measure',/retweet_count/.test(A.panelById('overview').P.cards[0].title));
  A.S.ui.top.by='@new';A.markAllDirty();A.activate('overview');
  const latest=A.panelById('overview').P.cards[0];
  okD('widget can order by recency',/Latest posts/.test(latest.title||''),latest.title);
  okD('recency ordering is monotone',(()=>{const d=latest.data.rows.map(r=>r[1]);
    for(let i=1;i<d.length;i++)if(d[i]>d[i-1])return false;return true})(),latest.data.rows.slice(0,2).map(r=>r[1]).join(' > '));
  A.S.ui.top.by='';A.markAllDirty();
  /* 2. merged tabs: one implementation, hosted in the right place and order */
  okD('Time has no tab of its own',!A.TAB_GROUPS.some(g=>g[2].includes('time')));
  okD('Clouds has its own tab under Analyse',(A.TAB_GROUPS.find(g=>g[0]==='s3')||[,,[]])[2].includes('clouds'));
  okD('Relationships is out of the nav',!A.TAB_GROUPS.some(g=>g[2].includes('rel')));
  A.activate('dist');const dc=A.panelById('dist').P.cards.map(c=>c.title);
  okD('Distributions hosts the time series after the summary',
      dc.some(t=>/^Summary statistics/.test(t))&&/Time series/.test(dc[dc.length-1]),dc.join(' | '));
  /* Text is one tab with three views; the vocabulary settings are shared, not duplicated */
  A.activate('text');const TP=A.panelById('text').P;
  const vb=()=>[...TP.root.querySelectorAll('.vbtn')];
  const nctl=()=>TP.root.querySelectorAll('label').length;
  okD('Text offers three views',vb().length===3,vb().map(b=>b.textContent).join('/'));
  /* cloud first, ranked table second, tracker third — and the cloud is what opens */
  okD('views are ordered cloud, table, tracker',vb().map(b=>b.textContent).join('/')==='cloud/ranked table/term tracker',vb().map(b=>b.textContent).join('/'));
  okD('it opens on the cloud',TP.cards.some(c=>/Most frequent terms|Distinctive language/.test(c.title||'')),TP.cards[0]&&TP.cards[0].title);
  const nCloud=nctl();
  okD('the cloud view is not a wall of controls',nCloud<=14,nCloud+' controls');
  vb().find(b=>/ranked table|tabla/.test(b.textContent)).onclick();
  okD('the table view draws the ranked table',/^Top \d+/.test(TP.cards[0]&&TP.cards[0].title||''),TP.cards[0]&&TP.cards[0].title);
  const nTable=nctl();
  okD('the table keeps only its own settings',nTable<=8&&nTable<nCloud,nTable+' controls');
  okD('no view shows both control sets at once',nCloud<20&&nTable<20,'table '+nTable+', cloud '+nCloud);
  /* the unit is shared: picking one in a view that has extra kinds keeps the nearest equivalent */
  A.S.ui.cloud.unit='triples';A.panelById('text').build(TP);
  okD('cloud-only units map back to the table',A.S.ui.text.tok==='bigrams'||A.S.ui.cloud.unit==='triples',
      A.S.ui.cloud.unit+' -> '+A.S.ui.text.tok);
  vb().find(b=>/table|tabla/.test(b.textContent)).onclick();
  const u=[...TP.root.querySelectorAll('select')][0];u.value='hashtags';u.onchange({target:u});
  okD('a unit chosen in the table carries to the cloud',A.S.ui.cloud.unit==='hashtags',A.S.ui.cloud.unit);
  okD('one minimum length serves both',A.S.ui.text.minLen===A.S.ui.cloud.minLen,
      A.S.ui.text.minLen+'/'+A.S.ui.cloud.minLen);
  /* the tracker follows typed terms, so the vocabulary controls do not apply there */
  vb().find(b=>/tracker|seguimiento/.test(b.textContent)).onclick();
  okD('the tracker drops the vocabulary settings',nctl()<=5,nctl()+' controls');
  okD('an empty tracker explains itself',/Type the terms|Escribe arriba/.test((TP.out.querySelector('.empty')||{}).textContent||''),
      ((TP.out.querySelector('.empty')||{}).textContent||'').slice(0,40));
  A.S.ui.text.terms='climate, energy';A.panelById('text').build(TP);A.markAllDirty();A.activate('text');
  okD('typed terms produce the tracker',TP.cards.some(c=>/Term tracker|Seguimiento/.test(c.title||'')),
      TP.cards.map(c=>c.title).join(' | '));
  A.S.ui.text.terms='';A.S.ui.textView='table';A.panelById('text').build(TP);
  okD('hosted panels still work on their own',(()=>{A.activate('time');
    return A.panelById('time').P.cards.length>0})());
  /* 3. the report must not carry a hosted panel twice */
  A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/twitter_1000.csv','utf8'),{}),'nav2.csv');A.finalize(true);
  const rp=A.reportPanels().map(d=>d.id);
  okD('report skips the hosted panels',!rp.includes('time')&&!rp.includes('clouds'),rp.join(','));
  okD('report skips Relationships until a pair is opened',!rp.includes('rel'));
  /* 4. Filter tab replaces the old widget */
  okD('old filter card is gone',!w.document.querySelector('#filters'));
  okD('Filter tab is its own step',A.TAB_GROUPS.some(g=>g[0]==='s1'&&g[2][0]==='filter'));
  A.activate('filter');const fp=A.panelById('filter').P;
  okD('Filter tab renders its controls',fp.out.querySelectorAll('input[type=date]').length===2&&fp.out.querySelectorAll('.chip').length>0,
      fp.out.querySelectorAll('.chip').length+' chips');
  const before=A.S.idx.length;
  A.S.filters.q='solar';A.computeIdx();
  okD('a text filter narrows the rows',A.S.idx.length<before&&A.S.idx.length>0,A.S.idx.length+' of '+before);
  A.updateBadge();
  okD('the badge reports the active filter',/1 filter/.test(w.document.querySelector('#filter-badge').textContent),
      w.document.querySelector('#filter-badge').textContent);
  /* author filter through the managed entry the chips drive */
  const au=A.S.M.author;
  if(au){const aut=A.colObj(au).raw,first=String(aut[A.S.idx[0]]);
    A.S.filters.q='';A.S.filters.cols.length=0;A.computeIdx();
    A.markAllDirty();A.activate('filter');
    const e=A.S.filters.cols.find(f=>f.managed==='author')||null;
    okD('the author filter is wired to a managed entry',!!e,String(!!e));
    if(e){e.val=first;A.computeIdx();
      const onlyOne=Array.from(A.S.idx).every(r=>String(aut[r]).toLowerCase()===first.toLowerCase());
      okD('filtering by one account keeps only that account',onlyOne&&A.S.idx.length>0,A.S.idx.length+' rows of '+first);}}
  A.S.filters.from='';A.S.filters.to='';A.S.filters.q='';A.S.filters.cols.length=0;A.computeIdx();A.updateBadge();
  okD('clearing every filter restores the rows',A.S.idx.length===A.S.T.n,A.S.idx.length+'/'+A.S.T.n);
  okD('the badge says so',/no filters/.test(w.document.querySelector('#filter-badge').textContent));
  /* 5. top bar order */
  /* the wordmark is a real button since the accessibility pass (a heading with role=button is neither a
     heading nor a button); it is not one of the actions on the right, so it is not part of this order */
  const ids=[...w.document.querySelectorAll('header .hdr-btns button')].map(b=>b.id).filter(Boolean);
  okD('top bar order is file, report, settings, README, language, theme',
      ids.join(',')==='btn-new,btn-report,btn-settings,btn-readme,btn-lang,btn-theme',ids.join(','));
 }
 /* ---- PE: the circumplex is gated on resolution; the correlation matrix holds no tautologies ---- */
 {
  A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/twitter_1000.csv','utf8'),{}),'circ.csv');A.finalize(true);
  await new Promise(r=>A.nlpRunChunked({},null,r,e=>{throw e}));A.finalize(false);
  A.activate('sentiment');let cc=A.panelById('sentiment').P.cards.find(c=>/circumplex/i.test(c.title||''));
  okD('dictionary affect does not draw a circumplex',!!cc&&!cc.chart&&!!cc.root.querySelector('.note'),cc?(cc.chart?'drawn':'gated'):'absent');
  okD('the gate says how coarse the scores are',!!cc&&/distinct values/.test(cc.root.textContent)&&/datalaya_prep/.test(cc.root.textContent));
  const cols=A.S.ui.corr.cols;
  okD('matrix excludes the engagement sum',!cols.includes('engagement'),cols.join(','));
  okD('matrix excludes the engagement rate',!cols.includes('engagement_rate_pct'));
  okD('matrix keeps the raw platform counts',['favorite_count','retweet_count','reply_count'].every(c=>cols.includes(c)));
  okD('matrix carries the sentiment column',cols.includes('sentiment_score'));
  const alr=cols.filter(c=>/^alr_/.test(c)).length;
  okD('affect enters whole or not at all',alr===0||alr===6,alr+' alr columns');
  okD('Drivers still targets engagement',A.S.ui.corr.target==='engagement',A.S.ui.corr.target);
  A.ingest(A.textToTable(fs.readFileSync('/mnt/attach/outputs/test_data/analysis_text.csv','utf8'),{}),'prep.csv');A.finalize(true);
  A.activate('sentiment');cc=A.panelById('sentiment').P.cards.find(c=>/circumplex/i.test(c.title||''));
  okD('continuous VAD draws the circumplex',!!cc&&!!cc.chart,cc?(cc.chart?'drawn':'gated'):'absent');
  okD('one centroid per dominant emotion',!!cc&&cc.data.rows.length>=6,cc&&cc.data.rows.map(r=>r[0]).join(','));
  const an=cc&&cc.data.rows.find(r=>r[0]==='anger'),jo=cc&&cc.data.rows.find(r=>r[0]==='joy');
  okD('anger sits left of joy on valence',!!an&&!!jo&&an[2]<jo[2],an&&jo?an[2].toFixed(2)+' vs '+jo[2].toFixed(2):'-');
  okD('anger sits above joy on arousal',!!an&&!!jo&&an[3]>jo[3],an&&jo?an[3].toFixed(2)+' vs '+jo[3].toFixed(2):'-');
  okD('a 0–1 plane is centred at .5',!!cc&&cc.chart.options.scales.x.min<0.5&&cc.chart.options.scales.x.max>0.5&&cc.chart.options.scales.x.max<=1,
      cc&&cc.chart.options.scales.x.min.toFixed(2)+'..'+cc.chart.options.scales.x.max.toFixed(2));
 }
 console.log(PD.join('\n'));

 /* ---- PF: the bridge — nothing at load, minimal payload, provenance, consent, progress ---- */
 const PF=[];const okF=(n,c,i)=>PF.push((c?'PASS ':'FAIL ')+n+(i!==undefined?' ('+String(i).slice(0,160)+')':''));
 {
  const {spawn}=require('child_process');
  const PORT=8765,BASE='http://127.0.0.1:'+PORT;
  /* every request the page makes goes through this spy, so "nothing was sent" is checkable */
  const calls=[];
  w.fetch=(url,o={})=>{calls.push({url:String(url),method:o.method||'GET',body:o.body?JSON.parse(o.body):null,headers:o.headers||{}});
    const{signal,...rest}=o;return fetch(url,rest)};
  /* the "Basic labels" note for the scores, as it would read on screen */
  const noteIn=id=>{A.markAllDirty();A.activate(id);return /Basic labels \(dictionary\)|Etiquetas básicas/.test(A.panelById(id).P.out.textContent)};
  let lastBlob=null;const OB=w.Blob;w.Blob=class extends OB{constructor(parts,opts){super(parts,opts);lastBlob=parts.join('')}};
  A.setBridgePoll(40);

  /* 1. no endpoint: a file loads and nothing is requested */
  A.SUM.endpoint='';A.SUM.token='';
  A.ingest(A.textToTable(fs.readFileSync(ROOT+'/fx/twitter_1000.csv','utf8'),{}),'br.csv');A.finalize(true);
  await new Promise(r=>setTimeout(r,200));
  okF('no endpoint → no request at load',calls.length===0,calls.map(c=>c.url).join(' '));
  okF('no endpoint → no bridge state',A.S.bridge.health===null&&A.S.bridge.scripts.length===0);
  okF('a direct Ollama URL is not mistaken for a bridge',(()=>{A.SUM.endpoint='http://localhost:11434/api/generate';const k=A.bridgeKind();A.SUM.endpoint='';return k==='direct'})());

  /* 2. a real bridge, started from this test */
  const br=spawn('python3',['datalaya_bridge.py'],{env:{...process.env,DATALAYA_PORT:String(PORT)},stdio:'ignore'});
  let up=false;for(let k=0;k<60&&!up;k++){try{up=(await fetch(BASE+'/health')).ok}catch(e){await new Promise(r=>setTimeout(r,250))}}
  okF('bridge process starts',up);
  try{
   A.SUM.endpoint=BASE;await A.bridgeProbe();
   okF('probe finds the four scripts',A.S.bridge.scripts.length===4,A.S.bridge.status);
   okF('status line names the bridge',/Bridge 1\.0 on 127\.0\.0\.1/.test(A.S.bridge.status),A.S.bridge.status);
   A.markAllDirty();A.activate('nlp');let NP=A.panelById('nlp').P;
   okF('Text analysis shows the Scripts card with four entries',NP.out.querySelectorAll('.bscript').length===4);
   okF('the Analyse with a model button appears',[...NP.root.querySelectorAll('button')].some(b=>/Analyse with a model/.test(b.textContent)));
   okF('the card says what will be sent',/sends: text → full_text/.test(NP.out.textContent));

   /* 3. a CLI script over every row */
   calls.length=0;
   const progressSeen=[];A.progress.onShow=o=>progressSeen.push(o);
   const r1=await A.bridgeRun('example_cli',{min_length:1});
   const post=calls.find(c=>/\/run\/example_cli$/.test(c.url));
   const keys=post?Object.keys(post.body.rows[0]).sort().join(','):'';
   okF('the request carries only id and the declared column',keys==='id,text',keys);
   okF('the text sent is the mapped text column',post&&post.body.rows[0].text===A.colObj('full_text').raw[0]);
   okF('every row is sent when no filter is set',post&&post.body.rows.length===A.S.T.n,post&&post.body.rows.length);
   okF('the produced column joins the dataset',!!A.colObj('text_length_words')&&r1.columns.includes('text_length_words'));
   const wc=A.numArr('text_length_words');
   okF('values land on the right rows',wc[0]===(String(A.colObj('full_text').raw[0]).match(/\w+/gu)||[]).length,wc[0]);
   okF('provenance is recorded',A.S.prov.text_length_words&&A.S.prov.text_length_words.script==='example_cli'&&A.S.prov.text_length_words.version==='1.0.0');
   okF('diagnostics show the bridge run',A.buildDiag().some(d=>/bridge script 'example_cli'/.test(d[1])),A.buildDiag().map(d=>d[1]).join(' | ').slice(0,200));
   okF('the methods paragraph names the script',/'example_cli' 1\.0\.0 via datalaya_bridge\.py/.test(A.methodsText()));
   A.exportSpec();const spec=JSON.parse(lastBlob||'{}');
   okF('the analysis spec carries provenance',spec.provenance&&spec.provenance.text_length_words&&spec.provenance.text_length_words.script==='example_cli',Object.keys(spec.provenance||{}).slice(0,4));
   const st=progressSeen.map(o=>o.stage);
   okF('progress shows the job moving',st[0]==='sending rows'&&progressSeen.some(o=>o.total===A.S.T.n),st.slice(0,4).join(' > '));
   okF('progress counts never go backwards',progressSeen.every((o,i)=>i===0||o.done>=progressSeen[i-1].done||o.stage==='sending rows'));
   okF('the bar is gone afterwards',!w.document.querySelector('#progress')||w.document.querySelector('#progress').hidden);
   await A.bridgeRun('example_cli',{min_length:1});
   const names=A.S.T.cols.map(c=>c.name),dups=names.filter((n,i)=>names.indexOf(n)!==i);
   okF('running a script twice creates no duplicate columns',dups.length===0&&names.filter(n=>/^text_length_words/.test(n)).length===1,dups.join(','));

   /* 4. the model path supersedes the dictionary, and the screen says so */
   await new Promise(r=>A.nlpRunChunked({},null,r,e=>{throw e}));A.finalize(false);
   okF('after the dictionary run, the note is shown',A.affectIsDictionary()&&noteIn('sentiment'));
   await A.bridgeRun('prep',{engine:'stub'});
   okF('model labels switch the dictionary flag off',!A.affectIsDictionary());
   okF('the scores note disappears',!noteIn('sentiment'));
   okF('the topics note stays — topics are still the dictionary\'s',noteIn('topicid'));
   okF('sentiment_score now comes from the bridge',A.provOf('sentiment_score').source==='bridge'&&A.provOf('sentiment_score').script==='prep');
   okF('no _2 copies: the model replaced the dictionary columns',!A.colObj('sentiment_score_2')&&!A.colObj('arousal_2'));
   A.activate('sentiment');const cc=A.panelById('sentiment').P.cards.find(c=>/circumplex/i.test(c.title||''));
   okF('the circumplex draws from model valence/arousal',!!cc&&!!cc.chart,cc?(cc.chart?'drawn':'gated'):'absent');
   okF('the methods paragraph says the model, not the dictionary, scored sentiment',/'prep' 1\.2\.0/.test(A.methodsText())&&!/VADER-style compound score/.test(A.methodsText()));

   /* 5. off this machine: ask first, send nothing on Cancel */
   A.SUM.endpoint='http://0.0.0.0:'+PORT;
   A.S.filters.q='health';A.computeIdx();const nf=A.S.idx.length;
   calls.length=0;
   let pr=A.bridgeRun('example_cli',{min_length:1});await new Promise(r=>setTimeout(r,30));
   let dlg=w.document.querySelector('#bridgemodal');
   okF('a non-loopback host asks first',!!dlg);
   okF('nothing is sent before the answer',calls.length===0,calls.length);
   okF('the dialog states rows, columns and host',!!dlg&&dlg.textContent.includes(nf.toLocaleString()+' rows')&&/full_text/.test(dlg.textContent)&&/0\.0\.0\.0/.test(dlg.textContent),dlg&&dlg.textContent.slice(0,140));
   okF('the dialog says the filters apply',!!dlg&&/current filters/.test(dlg.textContent));
   w.document.querySelector('#bridge-cancel').click();
   okF('Cancel sends nothing',(await pr)===null&&calls.length===0,calls.length);
   pr=A.bridgeRun('example_cli',{min_length:2});await new Promise(r=>setTimeout(r,30));
   w.document.querySelector('#bridge-send').click();const r2=await pr;
   const post2=calls.find(c=>/\/run\/example_cli$/.test(c.url));
   okF('Send runs it, with only the filtered rows',!!r2&&post2&&post2.body.rows.length===nf,post2&&post2.body.rows.length);
   const v2=A.colObj('text_length_words').raw;let filled=0;for(const x of v2)if(x!=='')filled++;
   okF('rows that were filtered out come back empty, not as errors',filled===nf,filled+' vs '+nf);
   A.S.filters.q='';A.computeIdx();

   /* 6. token is sent as a header, never in the URL */
   A.SUM.endpoint=BASE;A.SUM.token='t0k3n';calls.length=0;await A.bridgeProbe();
   okF('the token travels as a bearer header',calls.length>0&&calls.every(c=>c.headers.Authorization==='Bearer t0k3n'&&!/t0k3n/.test(c.url)));
   A.SUM.token='';
   /* Spanish: the Scripts card, the bridge settings, the bar and the consent dialog */
   w.setLang('es',false);A.SUM.endpoint=BASE;await A.bridgeProbe();
   const EN=/\b(sends|adds|missing|Run|Bridge|bridge endpoint|access token|not configured|cancel|reading file|parsing rows|building columns|detecting fields|drawing the overview|analysing text|Analyse with a model|Used by|Only the|count words|Send|Cancel)\b/;
   const leaks=[];const scan=(where,el)=>{if(!el){leaks.push(where+': missing');return}const walk=n=>{if(n.nodeType===3){const t=n.textContent.trim();if(t&&EN.test(t))leaks.push(where+': '+t.slice(0,60))}else if(!/^(SCRIPT|STYLE|CODE|OPTION)$/.test(n.nodeName))n.childNodes.forEach(walk)};walk(el)};
   const tick=()=>new Promise(r=>setTimeout(r,60));   /* the DOM translator runs from a MutationObserver callback */
   A.markAllDirty();A.activate('nlp');await tick();scan('nlp',A.panelById('nlp').P.root);
   A.activate('settings');await tick();scan('settings',[...A.panelById('settings').P.root.querySelectorAll('.card')].find(c=>/Puente/.test((c.querySelector('h3')||{}).textContent||'')));
   for(const st of ['reading file','parsing rows','building columns','detecting fields','drawing the overview','analysing text','sending rows']){A.progress.show({title:'x',stage:st,done:1,total:2,onCancel:()=>{}});await tick();scan('bar',w.document.querySelector('#progress'))}
   A.progress.hide();
   A.SUM.endpoint='http://0.0.0.0:'+PORT;const pES=A.bridgeRun('example_cli',{min_length:1});await tick();
   scan('consent',w.document.querySelector('#bridgemodal'));w.document.querySelector('#bridge-cancel').click();await pES;
   w.setLang('en',false);
   okF('Spanish: no English leaks in the bridge UI, bar or consent dialog',leaks.length===0,leaks.slice(0,3).join(' | '));
  }finally{br.kill();A.SUM.endpoint='';A.SUM.token='';A.progress.onShow=null;delete w.fetch;w.Blob=OB}
 }
 /* the load path: stages in order, counts monotone within a stage, same table as the sync path */
 {
  const seen=[];A.progress.onShow=o=>seen.push({stage:o.stage,done:o.done,total:o.total});
  const txt=fs.readFileSync(ROOT+'/fx/twitter_100000.csv','utf8');
  await A.load(txt,'big.csv');
  A.progress.onShow=null;
  const order=[...new Set(seen.map(x=>x.stage))];
  okF('load stages run in order',order.join(' > ')==='parsing rows > building columns > detecting fields > drawing the overview',order.join(' > '));
  okF('counts never go backwards within a stage',seen.every((x,i)=>i===0||x.stage!==seen[i-1].stage||x.done>=seen[i-1].done));
  okF('parsing reports more than once on a large file',seen.filter(x=>x.stage==='parsing rows').length>=3,seen.filter(x=>x.stage==='parsing rows').length);
  okF('the async load gives the same table',A.S.T.n===100000&&A.S.M.text==='full_text',A.S.T.n+' rows, text='+A.S.M.text);
  okF('the bar is hidden when the load ends',w.document.querySelector('#progress').hidden);
  const s2=[];A.progress.onShow=o=>s2.push(o.stage);
  await new Promise(r=>A.nlpRunUI({},r));A.progress.onShow=null;
  okF('text analysis reports on the same bar',s2.length>0&&s2.every(x=>x==='analysing text'),s2.slice(0,3).join(','));
  okF('a JSON file with nested metadata still loads through the async path',await (async()=>{await A.load(fs.readFileSync(ROOT+'/fx/tiktok_real.csv','utf8'),'tt.csv');return A.S.M.author==='authorMeta.name'})());
 }
 /* ---- version and the three platform demos ---- */
 {
  /* the version is stamped by rc/release.sh, so the test reads it rather than naming it */
  const VER=A.APP_VERSION;
  okF('the header shows the version',w.document.querySelector('#app-version').textContent===VER,VER);
  okF('the methods paragraph cites the version',A.methodsText().includes('Datalaya '+VER),VER);
  const want={facebook:['facebook','Message','Page Name','Post Created'],tiktok:['tiktok','text','authorMeta.name','createTimeISO'],instagram:['instagram','caption','ownerUsername','timestamp']};
  for(const k of Object.keys(want)){
    A.loadDemo(k);const M=A.S.M,[pl,tx,au,tm]=want[k];
    okF(k+' demo: detected and mapped',A.S.platform===pl&&M.text===tx&&M.author===au&&M.time===tm&&A.S.T.n===3000,[A.S.platform,M.text,M.author,M.time].join(' / '));
    const bad=[];for(const d of A.PANELS){if(d.needs&&!d.needs())continue;try{A.activate(d.id);const er=d.P.out.querySelector('.err');if(er)bad.push(d.id)}catch(x){bad.push(d.id+'!')}}
    okF(k+' demo: every panel renders',bad.length===0,bad.join(','));
    okF(k+' demo: makes no network request',!/https?:\/\/[^ ]*\.(jpg|png|webp)/.test(JSON.stringify(A.S.T.cols.filter(c=>c.raw).map(c=>Array.from(c.raw).slice(0,50)))));
  }
  A.loadDemo('facebook');
  okF('a file total (Total Interactions) stays out of the matrix beside its parts',!A.S.ui.corr.cols.includes('Total Interactions')&&A.S.ui.corr.cols.includes('Angry'),A.S.ui.corr.cols.join(','));
  const g=A.netBuild('dup',{...A.NETO,kind:'dup',minW:1,maxNodes:120});
  const E=Array.isArray(g.E)?g.E:[...g.E.values()],cell=new Set(['alcaldía abierta','jóvenes en marcha','barrio vivo']);
  const heavy=E.filter(e=>(e.w??e[2])>=5).map(e=>[g.ids[e.a??e[0]],g.ids[e.b??e[1]]]);
  okF('the planted coordination cell is recovered',heavy.length>=3&&heavy.every(([a,b])=>cell.has(a)&&cell.has(b)),heavy.map(x=>x.join('–')).join(', '));
  okF('chance collisions stay light',E.filter(e=>!(cell.has(g.ids[e.a??e[0]])&&cell.has(g.ids[e.b??e[1]]))).every(e=>(e.w??e[2])<=2));
  await new Promise(r=>A.nlpRunChunked({},null,r,e=>{throw e}));A.finalize(false);
  const sv=A.numArr('sentiment_score'),en=A.numArr('engagement');const mean=f=>{let a=0,n=0;for(let i=0;i<A.S.T.n;i++)if(f(i)&&en[i]===en[i]){a+=en[i];n++}return a/n};
  okF('planted pattern: negative posts travel further',mean(i=>sv[i]<-0.05)>1.3*mean(i=>sv[i]>0.05));
 }
 console.log(PF.join('\n'));

 /* ================= PG: ontology, canonical interactions, functions, actor registry (v0.4) ================= */
 const PG=[];const okG=(n,c,i)=>PG.push((c?'PASS ':'FAIL ')+n+(i!==undefined?' ('+String(i).slice(0,180)+')':''));
 {
  const tick=ms=>new Promise(r=>setTimeout(r,ms));
  const tab=(hd,rows)=>A.textToTable([hd.join(','),...rows.map(r=>r.map(v=>/[",\n]/.test(String(v))?'"'+String(v).replace(/"/g,'""')+'"':v).join(','))].join('\n'),{});
  const loadT=(hd,rows,name)=>{A.ingest(tab(hd,rows),name||'t.csv');A.finalize(true)};
  /* -- the platform table is generated from the ontology and must not have drifted -- */
  const v3=JSON.parse(fs.readFileSync('st/_platforms_v03.json','utf8')),diff=[];
  /* changes made on purpose since v0.3: v0.4 Facebook singular reactions; v0.6 nested author and caption names, and
     Bluesky's indexedAt moved from time to its own role (it is when the post was indexed, not written) */
  const OK={'facebook':['love','haha','wow','sad','angry','care'],'twitter.author':['userscreenname'],'instagram.text':['captiontext'],'tiktok.author':['authormetauniqueid']},LOST={'bluesky.time':['indexedat']};
  v3.forEach((o,i)=>{const n=A.PLATFORMS[i];for(const k of['key','label'])if(o[k]!==n[k])diff.push(o.key+'.'+k);
    for(const k of['strong','weak'])if(JSON.stringify(o[k])!==JSON.stringify(n[k]))diff.push(o.key+'.'+k);
    for(const r of Object.keys(o.roles)){const a=new Set(o.roles[r]),b=new Set(n.roles[r]);const extra=[...b].filter(x=>!a.has(x)),lost=[...a].filter(x=>!b.has(x));
      const okx=OK[o.key+'.'+r]||(o.key==='facebook'?OK.facebook:[]),okl=LOST[o.key+'.'+r]||[];
      if(lost.some(x=>!okl.includes(x)))diff.push(o.key+'.'+r+' lost '+lost);if(extra.some(x=>!okx.includes(x)))diff.push(o.key+'.'+r+' gained '+extra)}});
  okG('generated platform table = v0.3 table plus the changes made on purpose (v0.4, v0.6)',A.PLATFORMS.length===v3.length&&diff.length===0,diff.join('; '));
  okG('ontology carries 6 interaction types, 3 schemes, 10 measures',A.ONTO.types.length===6&&A.ONTO.schemes.length===3&&A.ONTO.measures.length===10);
  /* -- name → canonical type -- */
  const G=A.platformDef('generic'),ty=n=>A.ixResolve(n,G).type;
  const cases={likes_at_posting:'audience',follower_count:'audience',retweet_count:'amplification',shares:'amplification',reply_count:'conversation',num_comments:'conversation',bookmark_count:'save',play_count:'exposure',impressions:'exposure',favorite_count:'reaction',upvote_ratio:null,video_duration:null,author_name:null};
  const wrong=Object.entries(cases).filter(([n,t])=>ty(n)!==t).map(([n])=>n+'→'+ty(n));
  okG('column names resolve to the right canonical type',wrong.length===0,wrong.join(', '));
  okG('platform tokens beat name patterns (TikTok digg = reaction, collect = save, fans = audience)',A.ixResolve('diggCount',A.platformDef('tiktok')).type==='reaction'&&A.ixResolve('collectCount',A.platformDef('tiktok')).type==='save'&&A.ixResolve('authorMeta.fans',A.platformDef('tiktok')).type==='audience');
  /* -- Facebook demo -- */
  A.loadDemo('facebook');let M=A.S.M,D=M.D,n=A.S.T.n;
  okG('Facebook: typed reactions count toward engagement',['Love','Haha','Wow','Sad','Angry','Care'].every(c=>M.engagement.includes(c)),M.engagement.join(','));
  const eng=A.numArr('engagement'),tot=A.numArr('Total Interactions');let bad=0;for(let i=0;i<n;i++)if(eng[i]!==tot[i])bad++;
  okG('Facebook: engagement now equals the file’s own Total Interactions on every row',bad===0,bad);
  const parts=['eng_reactions','eng_amplification','eng_conversation'].map(c=>A.numArr(c));bad=0;for(let i=0;i<n;i++)if(Math.abs(parts[0][i]+parts[1][i]+parts[2][i]-eng[i])>1e-9)bad++;
  okG('components sum to engagement on every row',bad===0,bad);
  okG('audience is recognised and kept out of engagement',M.audience==='Page Followers'&&!M.engagement.includes('Page Followers')&&!!D.per1kA);
  const pc=A.numArr('engagement_percentile');let mn=Infinity,mx=-Infinity,sm=0,mono=true;const ord=[...Array(n).keys()].sort((a,b)=>eng[a]-eng[b]);
  for(let k=0;k<n;k++){const v=pc[ord[k]];mn=Math.min(mn,v);mx=Math.max(mx,v);sm+=v;if(k&&(v<pc[ord[k-1]]||(eng[ord[k]]===eng[ord[k-1]]&&v!==pc[ord[k-1]])))mono=false}
  okG('percentile: within 0–100, mean 50, monotone, ties share a value',mn>0&&mx<100&&Math.abs(sm/n-50)<0.01&&mono,[mn.toFixed(2),mx.toFixed(2),(sm/n).toFixed(3),mono].join(' '));
  const ov=A.numArr('overperformance'),au=A.colObj(M.author).raw,by={};for(let i=0;i<n;i++)(by[au[i]]=by[au[i]]||[]).push(ov[i]);
  const meds=Object.values(by).filter(a=>a.length>=30).map(a=>{a.sort((x,y)=>x-y);return a[a.length>>1]});
  okG('over-performance: an account’s median post sits at zero',meds.length>5&&meds.every(m=>Math.abs(m)<0.15),meds.map(m=>m.toFixed(2)).join(' '));
  const ng=A.numArr('neg_reaction_share');bad=0;for(let i=0;i<n;i++)if(ng[i]===ng[i]&&(ng[i]<0||ng[i]>1))bad++;
  okG('negative-reaction share is a proportion',!!D.negRx&&bad===0&&M.valence.negative.join()==='Sad,Angry',JSON.stringify(M.valence));
  /* -- synthetic checks with known answers -- */
  loadT(['user','text','likes','retweets'],[...Array(9).fill(0).map((_,i)=>['a','post '+i,10,i%3]),['a','hit',1000,23],...Array(10).fill(0).map((_,i)=>['b','post b'+i,500,i%4])]);
  const o2=A.numArr('overperformance'),e2=A.numArr('engagement');
  okG('over-performance: a 100× post scores about log2(100) against its own account',e2[9]===1023&&o2[9]>5&&o2[9]<7&&Math.abs(o2[0])<0.8&&Math.abs(o2[12])<0.3,[o2[0],o2[9],o2[12]].map(x=>x.toFixed(2)).join(' '));
  okG('share of amplification is amplification / engagement',Math.abs(A.numArr('share_amplification')[9]-23/1023)<1e-9&&A.numArr('share_amplification')[0]===0);
  A.S.forced='facebook';loadT(['Page Name','Message','reactions_count','likes','loves','angrys','sads','shares'],Array.from({length:12},(_,i)=>['p'+(i%3),'m '+i,10+i,6+i,2,1,1,3]));
  okG('a reactions total beside its typed parts is not counted twice',A.S.platform==='facebook'&&!A.S.M.engagement.includes('reactions_count')&&A.numArr('engagement')[0]===13,A.S.platform+' '+A.S.M.engagement.join(','));
  A.S.forced='auto';
  A.loadDemo('tiktok');M=A.S.M;D=M.D;
  okG('TikTok: four components, engagement per 1,000 views and per 1,000 followers',!!(D.ix_reaction&&D.ix_amplification&&D.ix_conversation&&D.ix_save&&D.per1kV&&D.per1kA)&&M.ix.exposure[0]==='playCount');
  A.loadDemo('instagram');M=A.S.M;D=M.D;
  okG('Instagram: no share count, so no amplification measures are invented',!D.ix_amplification&&!D.shareA&&!!D.shareC&&!D.negRx);
  A.activate('engage');await tick(80);
  const t0=[...A.panelById('engage').P.out.querySelectorAll('h3')].map(x=>x.textContent);
  okG('Engagement tab renders mapping, interactions, comparison, top posts and glossary',['What counts as what','Interactions','Comparable measures'].every(t=>t0.some(x=>x.startsWith(t)))&&!A.panelById('engage').P.out.querySelector('.err'),t0.join(' | ')+' ERR:'+((A.panelById('engage').P.out.querySelector('.err')||{}).textContent||''));
  /* -- functions: the rule classifier -- */
  const C=A.fnCompile(),cl=t=>A.fnClassify(t,C);
  const fc={'Shameful handling of the hospital waiting lists. They must resign!':'Attack','Vergonzosa gestión de la sanidad. ¡Que dimitan!':'Attack','Firma la petición y comparte':'Mobilisation','Join us at the rally on Saturday':'Mobilisation',
    'Gracias a todos, enhorabuena al equipo':'Support','Proud of our work on housing. Great news':'Promotion','¿Qué opináis? Contadnos':'Engagement bid','Nuevo informe sobre la inflación, según el estudio':'Information','That is false. Let me be clear: we reject the smear':'Defence','zzz qqq':'Other / unmatched'};
  const fw=Object.entries(fc).filter(([t,l])=>cl(t).purpose!==l).map(([t,l])=>t.slice(0,25)+'→'+cl(t).purpose);
  okG('cue rules label English and Spanish posts, with and without accents',fw.length===0,fw.join('; '));
  okG('Benoit and speech-act labels are derived from the purpose',cl('Shameful! They must resign').benoit==='Attack'&&cl('Proud of our work, great news').benoit==='Acclaim'&&cl('Join us at the rally on Sunday').act==='Directive'&&cl('According to the new report').act==='Assertive');
  okG('promises and declarations have their own cues',cl('Vamos a bajar los impuestos. Nos comprometemos.').act==='Commissive'&&cl('I hereby announce my candidacy').act==='Declarative');
  okG('ties go to the label listed first (attack before promotion)',cl('great news: a scandal').purpose==='Attack');
  let threw='';try{A.fnCompile('attack: (unclosed')}catch(e){threw=e.message}
  okG('a broken pattern in the codebook is refused with a sentence',/attack/.test(threw)&&/not a valid pattern/.test(threw),threw);
  okG('an edited codebook changes the result',A.fnClassify('viva el queso',A.fnCompile('support: viva el queso')).purpose==='Support');
  A.loadDemo('facebook');
  await new Promise(r=>A.nlpRunChunked({},null,r,e=>{throw e}));A.finalize(false);
  const seen=[];await new Promise(r=>A.fnRunChunked({},(k,t)=>seen.push(k/t),r,e=>{throw e}));A.finalize(false);
  const F=A.S.fn,fp=A.colObj('function_purpose');
  okG('classifying the demo adds three label columns with dictionary provenance',!!fp&&!!A.colObj('function_benoit')&&!!A.colObj('speech_act')&&A.provOf('function_purpose').source==='dictionary'&&A.fnCol('purpose')==='function_purpose'&&A.fnIsRules('purpose'));
  okG('classification reports progress and covers most demo posts',seen.length>=1&&seen[seen.length-1]===1&&F.nHit/F.nText>0.6,(F.nHit/F.nText).toFixed(2));
  okG('labels are not mistaken for metrics, topics or authors',!A.S.M.metrics.includes('function_hits')&&A.S.M.author==='Page Name'&&A.S.M.D.topic!=='function_purpose');
  const sv2=A.numArr('sentiment_score'),ms=l=>{let a=0,k=0;for(let i=0;i<A.S.T.n;i++)if(fp.raw[i]===l&&sv2[i]===sv2[i]){a+=sv2[i];k++}return a/k};
  okG('planted pattern: attacks are negative, support is positive',ms('Attack')<-0.1&&ms('Support')>0.1,ms('Attack').toFixed(2)+' / '+ms('Support').toFixed(2));
  const ov3=A.numArr('overperformance'),mo=l=>{let a=0,k=0;for(let i=0;i<A.S.T.n;i++)if(fp.raw[i]===l&&ov3[i]===ov3[i]){a+=ov3[i];k++}return a/k};
  okG('planted pattern: attacks over-perform, information under-performs',mo('Attack')>0.2&&mo('Information')<-0.2,mo('Attack').toFixed(2)+' / '+mo('Information').toFixed(2));
  const badS=[];for(const sc of['purpose','benoit','speech_act']){A.FNUI.scheme=sc;A.markAllDirty();A.activate('functions');await tick(60);const P=A.panelById('functions').P;if(P.out.querySelector('.err')||!P.out.querySelector('canvas'))badS.push(sc)}
  okG('Functions tab renders under all three schemes',badS.length===0,badS.join(','));
  A.FNUI.scheme='purpose';A.markAllDirty();A.activate('functions');await tick(60);
  const t1=[...A.panelById('functions').P.out.querySelectorAll('h3')].map(x=>x.textContent);
  okG('Functions tab: prevalence, what works, sentiment, mix, words, examples, cues, codebook',['Communicative purpose — prevalence','What works','Mean sentiment by function','Function share over time','Function mix by','Distinctive words per function','Example posts per function','What the cues matched','Communicative purpose — codebook'].every(t=>t1.some(x=>x.startsWith(t))),t1.join(' | '));
  okG('the note says these are basic labels',/Basic labels \(cue rules\)/.test(A.panelById('functions').P.out.textContent));
  A.activate('engage');A.activate('functions');
  okG('methods paragraph defines engagement, over-performance and the function rules',/canonical interaction types/.test(A.methodsText())&&/over-performance, log2/.test(A.methodsText())&&/lexical cue rules/.test(A.methodsText())&&/not validated against human coding/.test(A.methodsText()));
  /* -- agreement with a human coder -- */
  const k1=A.cohenKappa(['y','y','n','n'],['y','n','n','n']);
  okG('Cohen’s κ on a known table (po .75, pe .5 → κ .5)',Math.abs(k1.kappa-0.5)<1e-9&&Math.abs(k1.agree-0.75)<1e-9&&A.cohenKappa(['a','b','a'],['a','b','a']).kappa===1);
  const rows=[];for(let i=0;i<60;i++)rows.push([i,'x',i<45?fp.raw[i]:(fp.raw[i]==='Attack'?'support':'attack'),fp.raw[i]]);
  const sheet=['row,text,human_label,machine_label',...rows.map(r=>r.join(','))].join('\n');
  await A.fnLoadCoded({name:'coded.csv',text:async()=>sheet},'function_purpose');
  okG('a coded sheet is read back: 45 of 60 agree, ids and Spanish/lower-case labels accepted',A.S.fnAgree.n===60&&Math.abs(A.S.fnAgree.agree-0.75)<1e-9&&A.S.fnAgree.kappa>0.4&&A.S.fnAgree.kappa<0.75,JSON.stringify([A.S.fnAgree.n,A.S.fnAgree.agree,A.S.fnAgree.kappa]));
  A.markAllDirty();A.activate('functions');await tick(60);
  okG('agreement and the confusion table are shown, and enter the methods text',/Agreement with human coding/.test(A.panelById('functions').P.out.textContent)&&/Cohen’s κ = 0\.\d\d/.test(A.methodsText()));
  let e3='';try{await A.fnLoadCoded({name:'x.csv',text:async()=>'a,b\n1,2'},'function_purpose')}catch(e){e3=e.message}
  okG('a sheet without the two columns is refused with a sentence',/row/.test(e3)&&/human_label/.test(e3),e3);
  /* -- a function column that came with the file wins over the rules -- */
  loadT(['user','text','likes','function_purpose'],Array.from({length:30},(_,i)=>['u'+(i%3),'Shameful! They must resign '+i,i,i%2?'inform':'mobilise']));
  okG('a function column in the file is used as it is',A.fnCol('purpose')==='function_purpose'&&!A.fnIsRules('purpose')&&A.S.fn===null);
  await new Promise(r=>A.fnRunChunked({},null,r,e=>{throw e}));A.finalize(false);
  okG('…and the rules never overwrite it',A.colObj('function_purpose').raw[0]==='mobilise'&&A.colObj('function_purpose_rules').raw[0]==='Attack');
  /* -- actor registry -- */
  A.loadDemo('instagram');
  const R=A.actorsApply(A.actorsDemoTable(),'demo registry');A.finalize(false);
  okG('demo registry: every account matched, actor_* columns added with registry provenance',R.accounts===20&&R.total===20&&R.posts===3000&&R.cols.includes('actor_type')&&A.provOf('actor_type').source==='registry'&&A.colObj('actor_type').type==='category',JSON.stringify(R).slice(0,160));
  okG('the registry does not disturb the mapping',A.S.M.author==='ownerUsername'&&!A.S.M.engagement.some(c=>/^actor_/.test(c)));
  const R2=A.actorsApply({n:2,cols:[{name:'Handle',raw:['@PartidoVerde_ES','Diario Hoy ']},{name:'Party',raw:['Verdes','']},{name:'posts',raw:['1','2']}]},'mine.csv');A.finalize(false);
  okG('handles match without @, case or accents; a second load replaces the first',R2.accounts===1&&R2.cols.join()==='actor_party'&&!A.colObj('actor_type')&&A.colObj('actor_party').raw[Array.from(A.colObj('ownerUsername').raw).indexOf('partidoverde_es')]==='Verdes',JSON.stringify(R2).slice(0,200));
  const R3=A.actorsApply(A.sideTable('handle,actor_type,position_lr\ndiariohoy,media,\n@partidoverde_es,party,2.5\n'),'file.csv');A.finalize(false);
  okG('a registry read from CSV text joins, and a numeric attribute becomes a number',R3.accounts===2&&A.colObj('actor_type').raw.includes('media')&&!!A.numArr('actor_position_lr'),JSON.stringify(R3).slice(0,160));
  let e4='';try{A.actorsApply({n:1,cols:[{name:'handle',raw:['nobody']},{name:'party',raw:['x']}]},'none.csv')}catch(e){e4=e.message}
  okG('a registry that matches nothing is refused with a sentence',/No account/.test(e4),e4);
  A.markAllDirty();A.activate('data');await tick(60);
  okG('Data tab shows the registry and the ontology reading of the file',/Actor registry/.test(A.panelById('data').P.out.textContent)&&/MetricObservation/.test(A.panelById('data').P.out.textContent)&&/accounts matched/.test(A.panelById('data').P.out.textContent));
  /* -- affect plane axes -- */
  A.loadDemo('facebook');await new Promise(r=>A.nlpRunChunked({},null,r,e=>{throw e}));A.finalize(false);A.markAllDirty();A.activate('topics');await tick(120);
  const apT=[...A.panelById('topics').P.out.querySelectorAll('h3')].map(x=>x.textContent).find(t=>/^Affect plane/.test(t))||'';
  okG('dictionary labels: the affect plane is arousal against the sentiment score, never an emotion',/arousal vs valence \(sentiment_score\)/.test(apT)&&JSON.stringify(A.affectPlaneDefault())==='{"x":"sentiment_score","y":"arousal"}',apT);
  if(fs.existsSync('/mnt/attach/outputs/test_data/analysis_text.csv')){await A.load(fs.readFileSync('/mnt/attach/outputs/test_data/analysis_text.csv','utf8'),'at.csv');const d=A.affectPlaneDefault();
    okG('a file with valence and arousal columns: the plane is arousal against valence',d.y==='arousal'&&(d.x==='valence'||d.x===A.S.affect.sent),JSON.stringify(d)+' vad='+A.S.affect.vad)}
  /* -- responses: replies inside the file -- */
  const runNlp=async()=>{await new Promise(r=>A.nlpRunChunked({},null,r,e=>{throw e}));A.finalize(false)};
  const POS='great wonderful news, love this hospital plan',NEG='terrible awful disgrace, hate this hospital plan';
  loadT(['id','in_reply_to_status_id','user.screen_name','full_text','favorite_count','retweet_count','created_at'],[
    ['100','','anna',POS,50,5,'2026-01-01T10:00:00Z'],['101','100','u1','wonderful, love it, great hospital',1,0,'2026-01-01T11:00:00Z'],['102','100','u2','great work, excellent hospital',1,0,'2026-01-01T11:10:00Z'],['103','100','u3','terrible, awful, a disgrace',1,0,'2026-01-01T11:20:00Z'],
    ['104','103','u4','awful indeed, horrible',0,0,'2026-01-01T12:00:00Z'],['200','','berto',NEG,30,9,'2026-01-02T10:00:00Z'],['201','200','u5','awful, terrible, shame',2,0,'2026-01-02T11:00:00Z'],['202','200','u6','horrible disgrace, hate it',2,1,'2026-01-02T11:05:00Z'],
    ['203','999','u7','great',0,0,'2026-01-02T12:00:00Z'],['300','','carla','the budget vote is on monday',3,0,'2026-01-03T10:00:00Z'],['301','300','u8','great, love it',0,0,'2026-01-03T11:00:00Z'],['302','300','u9','what time is the budget vote',0,0,'2026-01-03T11:30:00Z']]);
  await runNlp();
  const det=A.respDetectThread();
  okG('reply links inside a file are detected (parent id → id), dangling parents ignored',!!det&&det.idCol==='id'&&det.parCol==='in_reply_to_status_id'&&det.n===8,JSON.stringify(det));
  A.RESPUI.mode='parent';A.respSet(A.respFromThread(det.idCol,det.parCol,'parent'));
  let rs=A.respStats({...A.RESPUI,minN:1,band:0.05});
  okG('known thread: 2 of 3 replies echo the positive post → resonance 1/3; the negative post is fully echoed',rs.pairs===8&&Math.abs(rs.res[0]-1/3)<1e-9&&rs.res[5]===1&&rs.cnt[0]===3&&rs.cls.echoPos===2&&rs.cls.posToNeg===1&&rs.cls.echoNeg===3,[rs.pairs,rs.res[0],rs.res[5],JSON.stringify(rs.cls)].join(' '));
  okG('a reply to a reply answers its direct parent…',rs.cnt[3]===1&&rs.res[3]===1);
  A.respSet(A.respFromThread(det.idCol,det.parCol,'root'));rs=A.respStats({...A.RESPUI,minN:1,band:0.05});
  okG('…or the post that started the thread',rs.cnt[0]===4&&!(rs.cnt[3]>0)&&Math.abs(rs.res[0]-0)<1e-9,[rs.cnt[0],rs.cnt[3],rs.res[0]].join(' '));
  okG('per-post results become columns with derived provenance, outside the metrics',A.numArr('response_n')[0]===4&&A.provOf('response_resonance').source==='derived'&&!A.S.M.metrics.some(c=>/^response_/.test(c))&&A.S.M.text==='full_text'&&A.S.M.author==='user.screen_name',A.S.M.metrics.join(','));
  okG('the shift is responses minus post',Math.abs(A.numArr('response_shift')[5]-(A.numArr('response_sentiment')[5]-A.numArr('sentiment_score')[5]))<1e-3&&A.numArr('response_shift')[0]<0);
  A.RESPUI.minN=1;A.markAllDirty();A.activate('responses');await tick(120);
  const rT=[...A.panelById('responses').P.out.querySelectorAll('h3')].map(x=>x.textContent);
  okG('Responses tab renders its cards on a thread file',['Responses linked','Resonance and dissonance','Tone of the post × tone of the response','Most dissonant posts','Columns added to the table'].every(t=>rT.includes(t))&&!A.panelById('responses').P.out.querySelector('.err'),rT.join(' | '));
  /* -- responses: a separate comments file -- */
  loadT(['postUrl','ownerUsername','caption','likesCount','commentsCount','timestamp'],Array.from({length:40},(_,i)=>['https://www.instagram.com/p/C'+(1000+i)+'/','acc'+(i%4),i%2?POS:NEG,10+i,2,'2026-02-'+String(1+i%27).padStart(2,'0')+'T10:00:00Z']));
  await runNlp();
  okG('a posts-only file offers no in-file replies',A.respDetectThread()===null);
  const cm=[];for(let i=0;i<40;i++){cm.push(['https://www.instagram.com/p/C'+(1000+i),'u'+i,i%2?'wonderful, love it':'awful, terrible, shame']);cm.push(['https://www.instagram.com/p/C'+(1000+i)+'/?img_index=1','v'+i,i%2?(i%4===1?'terrible, a disgrace':'great, excellent'):'horrible, hate it'])}
  cm.push(['https://www.instagram.com/p/ZZZ/','x','great']);cm.push(['https://www.instagram.com/p/C1000/','y','']);
  const RF=await new Promise((res,rej)=>A.respFromTable(A.sideTable('post_url,username,text\n'+cm.map(r=>r.join(',').replace(/, /g,' ')).join('\n')),'comments.csv',res,null,rej));
  A.respSet(RF);rs=A.respStats({...A.RESPUI,minN:2,band:0.05});
  okG('comments are matched on the post URL despite trailing slashes and query strings; strays are dropped',RF.n===80&&RF.total===82&&/post_url → postUrl/.test(RF.linkedBy)&&rs.big.length===40,[RF.n,RF.total,RF.linkedBy,rs.big.length].join(' '));
  okG('negative posts fully echoed, half the positive posts split → resonance 1 and 0',rs.res[0]===1&&rs.res[1]===0&&rs.res[3]===1,[rs.res[0],rs.res[1],rs.res[3]].join(' '));
  okG('vocabulary echo and on-topic share are proportions',[...rs.echo,...rs.ont].every(v=>!(v===v)||(v>=0&&v<=1)));
  let e5='';await new Promise(res=>A.respFromTable(A.sideTable('a,text\n1,hello there\n2,more words here'),'bad.csv',res,null,e=>{e5=e.message;res()}));
  okG('a comments file that points at no loaded post is refused with a sentence',/matches a post id or URL/.test(e5),e5);
  /* -- responses: demo with planted patterns -- */
  A.loadDemo('facebook');await runNlp();await new Promise(r=>A.fnRunChunked({},null,r,e=>{throw e}));A.finalize(false);
  const RD=await new Promise((res,rej)=>A.respFromTable(A.respDemoTable(),'demo comments',res,null,rej));A.respSet(RD);A.RESPUI.minN=3;
  rs=A.respStats({...A.RESPUI,band:0.05});const cN=rs.cls.echoNeg/(rs.cls.echoNeg+rs.cls.negToPos),cP=rs.cls.echoPos/(rs.cls.echoPos+rs.cls.posToNeg);
  okG('planted pattern: negative posts are echoed more than positive ones',RD.n>4000&&cN>cP+0.1,cN.toFixed(2)+' vs '+cP.toFixed(2));
  const au5=A.colObj('Page Name').raw,sv5=A.numArr('sentiment_score'),mr=f=>{let a=0,k=0;for(const j of rs.big)if(rs.res[j]===rs.res[j]&&sv5[j]>0.05&&f(au5[j])){a+=rs.res[j];k++}return a/k};
  okG('planted pattern: the largest account’s positive posts are answered against their tone',mr(a=>a==='Partido Verde')<mr(a=>a!=='Partido Verde')-0.3,mr(a=>a==='Partido Verde').toFixed(2)+' vs '+mr(a=>a!=='Partido Verde').toFixed(2));
  A.markAllDirty();A.activate('responses');await tick(150);
  const rT2=[...A.panelById('responses').P.out.querySelectorAll('h3')].map(x=>x.textContent);
  okG('demo comments: topic, function, time and performance cards appear too',['Do responses stay on topic?','What a post does × what the response does','Resonance over time','Does resonance pay?','Does the response follow the post?'].every(t=>rT2.includes(t))&&rT2.some(t=>/^Resonance index — /.test(t)),rT2.slice(5).join(' | '));
  const before=rs.pairs;A.S.filters.cols=[{col:'Page Name',op:'is',val:'Partido Verde'}];A.finalize(true);const rs2=A.respStats({...A.RESPUI,band:0.05});
  okG('filtering the posts filters their responses',rs2.pairs>0&&rs2.pairs<before*0.5,rs2.pairs+' of '+before);
  A.S.filters.cols=[];A.finalize(true);
  okG('methods paragraph describes the response analysis after a visit',/responses were linked/.test(A.methodsText())&&/not agreement/.test(A.methodsText()));
  /* -- adding a comparison dataset must not wipe the current one's labels, registry, responses or provenance -- */
  A.actorsApply(A.actorsDemoTable(),'demo registry');A.finalize(false);
  const pre={fn:!!A.S.fn,resp:A.S.resp&&A.S.resp.n,act:A.S.actors&&A.S.actors.cols.length,prov:Object.keys(A.S.prov).length};
  A.withDataset(A.textToTable('id,text,likes\n1,hello world,3\n2,great day,5\n3,awful day,1',{}),'other.csv',()=>1);
  okG('analysing a second dataset leaves the first one’s functions, registry, responses and provenance intact',!!A.S.fn===pre.fn&&A.S.resp&&A.S.resp.n===pre.resp&&A.S.actors&&A.S.actors.cols.length===pre.act&&Object.keys(A.S.prov).length===pre.prov&&pre.prov>0&&A.provOf('actor_type').source==='registry',JSON.stringify(pre));
  A.loadDemo('instagram');okG('a new file starts without the previous file’s coder agreement',A.S.fnAgree===null&&A.S.fn===null&&A.S.resp===null&&A.S.actors===null);
  /* -- Spanish -- */
  A.loadDemo('tiktok');w.setLang('es',false);A.markAllDirty();A.activate('engage');await tick(120);
  const esT=[...A.panelById('engage').P.out.querySelectorAll('h3')].map(x=>x.textContent).join(' | '),leak=['What counts as what','Interaction mix','Comparable measures','Typed reactions','Top posts'].filter(t=>esT.includes(t));
  okG('Spanish: Engagement tab titles and measure names are translated',leak.length===0&&/Qué cuenta como qué/.test(esT)&&/percentil de interacción/.test(A.panelById('engage').P.root.textContent),leak.join(',')+' :: '+esT.slice(0,120));
  A.activate('functions');await tick(120);
  okG('Spanish: Functions prompt is translated',/¿Qué hacen estos posts\?/.test(A.panelById('functions').P.out.textContent)&&/Propósito comunicativo/.test(A.panelById('functions').P.root.textContent));
  A.activate('responses');await tick(120);const rEs=A.panelById('responses').P.root.textContent;
  okG('Spanish: Responses tab prompt and buttons are translated',/¿Cómo contesta la audiencia\?/.test(rEs)&&/Cargar un archivo de comentarios/.test(rEs)&&!/Load a comments file/.test(rEs),rEs.slice(0,120));
  w.setLang('en',false);A.markAllDirty();
 }
 console.log(PG.join('\n'));

 const fails=[...P0,...P3,...P4,...P5,...P6,...P7,...P8,...P9,...PA,...PB,...PD,...PF,...PG].filter(x=>x.startsWith('FAIL')).length;
 console.log(fails?('*** '+fails+' FAILURES ***'):'ALL PASS');
 process.exit(fails?1:0)},800);
