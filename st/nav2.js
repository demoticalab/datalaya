const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:900}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.goto(`file://${ROOT}/datalaya.html`);
for(const d of ['facebook','twitter','reddit']){await pg.evaluate(d=>App.loadDemo(d),d);await pg.waitForTimeout(500);
const sub=await pg.evaluate(()=>{activate('sentence');return [...document.querySelectorAll('#tabs .tabrow')[1].querySelectorAll('button')].filter(b=>!b.hidden).map(b=>b.textContent).join(' · ')});
const r=await pg.evaluate(()=>['sentiment','topics'].map(id=>{activate(id);const P=panelById(id).P;return id+':'+(P.out.querySelector('.err')?'ERR':P.cards.length+' cards')+':'+ACTIVE_GROUP}));
console.log(d,'|',sub,'|',r.join(' '))}
await pg.click('#btn-lang');await pg.waitForTimeout(400);console.log('ES |',await pg.evaluate(()=>[...document.querySelectorAll('#tabs .tabrow')[1].querySelectorAll('button')].filter(b=>!b.hidden).map(b=>b.textContent).join(' · ')));
console.log('errors',errs.join('|'));await b.close()})();
