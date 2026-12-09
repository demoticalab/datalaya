const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
require('fs').mkdirSync(__dirname+'/out',{recursive:true});
/* Round 3 — time zones. The same two files (Facebook: times without a zone; Twitter: times in UTC) opened in browsers
   set to UTC, Madrid and Los Angeles. In "as written" mode every number must be the same everywhere; "local" mode
   may move zoned times only; exports must not relabel zone-less times as UTC. */
const {chromium}=require('playwright');const fs=require('fs');
const FILES=[['facebook',`${ROOT}/fx/facebook_demo.csv`],['twitter',`${ROOT}/fx/twitter_1000.csv`]];
(async()=>{const b=await chromium.launch();const R={};
for(const tz of ['UTC','Europe/Madrid','America/Los_Angeles'])for(const[name,f]of FILES){
  const c=await b.newContext({timezoneId:tz,acceptDownloads:true});const pg=await c.newPage();await pg.goto(`file://${ROOT}/datalaya.html`);
  const [fc]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#drop')]);await fc.setFiles(f);
  await pg.waitForFunction(()=>typeof S!=='undefined'&&S.T&&S.T.n>0&&!document.querySelector('#app').hidden,null,{timeout:60000});
  const get=()=>pg.evaluate(()=>{const T=S.TT,hr=new Array(24).fill(0);for(let i=0;i<S.T.n;i++)if(T.ok[i])hr[T.hour[i]]++;
    const c=colObj(S.M.time);return{hour:hr.join(','),first:new Date(T.lt[0]).toISOString(),zoned:c.zoned,raw0:c.raw[0]}});
  const file=await get();
  const [dl]=await Promise.all([pg.waitForEvent('download'),pg.evaluate(()=>baExportCsv(true))]);const csv=fs.readFileSync(await dl.path(),'utf8').split('\n')[1];
  await pg.evaluate(()=>{S.tz='local';App.finalize(true)});const local=await get();
  R[tz+' '+name]={file,local,csvRow:csv.slice(0,80)};await c.close()}
const out=[];for(const name of ['facebook','twitter']){const u=R['UTC '+name];
  for(const tz of ['Europe/Madrid','America/Los_Angeles']){const x=R[tz+' '+name];
    out.push(`${name} ${tz}: as-written identical to UTC browser: ${x.file.hour===u.file.hour&&x.file.first===u.file.first} · local mode moves times: ${x.local.hour!==x.file.hour} (zoned=${x.file.zoned}) · export ${JSON.stringify(x.csvRow.split(',').slice(0,2))}`)}}
console.log(out.join('\n'));fs.writeFileSync(__dirname+'/out/tz.json',JSON.stringify(R,null,1));await b.close()})();
