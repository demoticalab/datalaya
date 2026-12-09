const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:1100}});const e=[];p.on('pageerror',x=>e.push(x.message));
await p.goto(`file://${ROOT}/datalaya.html`);
const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('#drop')]);await fc.setFiles(process.argv[2]||`${ROOT}/st2/cap_affect.csv`);
await p.waitForFunction(()=>typeof S!=='undefined'&&S.T&&S.T.n>0&&!document.querySelector('#app').hidden,null,{timeout:60000});
await p.waitForTimeout(600);
for(const t of (process.argv[3]||'topics,functions,clouds,compare').split(',')){
  await p.evaluate(t=>activate(t),t);await p.waitForTimeout(1200);
  const r=await p.evaluate(t=>{const P=panelById(t).P;return{cards:P.cards.map(c=>c.title),err:[...P.out.querySelectorAll('.err,.empty')].map(x=>x.textContent.slice(0,90))}},t);
  console.log(t,JSON.stringify(r));
  await p.screenshot({path:'st4/shots/'+t+'.png',fullPage:false});}
console.log('errors',e);await b.close()})();
