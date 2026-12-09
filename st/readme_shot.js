const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:1000}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.goto(`file://${ROOT}/datalaya.html`);await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(500);
await pg.locator('#tabs .gbtn',{hasText:'README'}).click();await pg.waitForTimeout(500);
await pg.screenshot({path:'/tmp/claude-0/-home-claude/2ecd6545-fc00-5959-837b-7f58d77b4741/scratchpad/readme_en.png',fullPage:true});
await pg.click('#btn-lang');await pg.waitForTimeout(500);
await pg.screenshot({path:'/tmp/claude-0/-home-claude/2ecd6545-fc00-5959-837b-7f58d77b4741/scratchpad/readme_es.png',fullPage:true});
console.log(await pg.evaluate(()=>({nav:document.querySelector('#tabs .tabrow').textContent,h:document.querySelector('section:not([hidden]) h4').textContent,find:!!document.querySelector('section:not([hidden]) .findings, section:not([hidden]) .ins-box')})));
console.log('errors',errs.join('|'));await b.close()})();
