const {chromium}=require('playwright');const fs=require('fs');const W=`${ROOT}/fx/`;
(async()=>{const b=await chromium.launch();const pg=await b.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.goto(`file://${ROOT}/datalaya.html`);
const man=JSON.parse(fs.readFileSync(W+'manifest.json','utf8'));const det=[],rows=[];
for(const m of man){if(/100000|10000/.test(m.name))continue;const p=`${ROOT}/fx/`+m.path;if(!fs.existsSync(p))continue;
  const t=fs.readFileSync(p,/latin1/.test(p)?'latin1':'utf8');let tr={};try{tr=JSON.parse(fs.readFileSync(p+'.truth.json','utf8'))}catch(e){}
  const g=await pg.evaluate(([t,f])=>{S.forced='auto';App.ingest(App.textToTable(t,{}),f);App.finalize(true);return{pl:S.platform,n:S.T.n,cols:S.T.cols.filter(c=>!c.derived).length,time:S.M.time,text:S.M.text,author:S.M.author,types:[...new Set(S.T.cols.filter(c=>!c.derived).map(c=>c.type))].join('/')}},[t,m.path.split('/').pop()]);
  rows.push(`${m.name.padEnd(16)} platform ${g.pl}${m.platform&&g.pl!==m.platform?' (expected '+m.platform+')':''} · n ${g.n}${tr.n&&tr.n!==g.n?' (expected '+tr.n+')':''} · time=${g.time} text=${g.text} author=${g.author} · types ${g.types}`);
  if(m.platform&&g.pl!==m.platform)det.push(m.name);if(tr.n&&tr.n!==g.n)det.push(m.name+' n')}
console.log(rows.join('\n'));console.log('MISMATCHES',det.join(', ')||'none');
// filter on a created bin and on a label with a comma
const r=await pg.evaluate(()=>{App.loadDemo('facebook');baMakeVar({kind:'bins',name:'eq',src:S.M.D.eng,cuts:'quartiles'});const v=[...new Set(colObj('eq').raw)].sort()[3];S.filters.cols=[{col:'eq',op:'is',val:v}];computeIdx();const n1=S.idx.length;
  App.nlpRun({});finalize(true);const law=[...new Set(colObj(S.M.D.topic).raw)].find(x=>/,/.test(x));S.filters.cols=[{col:S.M.D.topic,op:'is',val:law}];computeIdx();const n2=S.idx.length;S.filters.cols=[];computeIdx();return{v,n1,law,n2}});
console.log('filter',JSON.stringify(r));console.log('errors',errs.join('|'));await b.close()})();
