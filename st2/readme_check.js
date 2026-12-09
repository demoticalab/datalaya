const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:1000}});
await pg.goto(`file://${ROOT}/datalaya.html`);await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(400);await pg.click('#btn-readme');await pg.waitForTimeout(300);
const en=await pg.evaluate(()=>[...document.querySelectorAll('.ba-readme h4')].map(x=>x.textContent).join(' · '));await pg.click('#btn-lang');await pg.waitForTimeout(400);
const es=await pg.evaluate(()=>[...document.querySelectorAll('.ba-readme h4')].map(x=>x.textContent).join(' · '));
const el=pg.locator('.ba-readme');await el.screenshot({path:'/tmp/claude-0/-home-claude/2ecd6545-fc00-5959-837b-7f58d77b4741/scratchpad/readme_how.png',clip:undefined});console.log(en+'\n'+es);await b.close()})();
