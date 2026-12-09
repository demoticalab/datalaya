const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:900}});
await pg.goto(`file://${ROOT}/datalaya.html`);await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(500);
for(const id of ['sentiment','topics']){await pg.evaluate(id=>activate(id),id);await pg.waitForTimeout(600);console.log(id,'::',(await pg.evaluate(()=>document.querySelector('section:not([hidden])').innerText)).slice(0,400).replace(/\n+/g,' | '))}
await b.close()})();
