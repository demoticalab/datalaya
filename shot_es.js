const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname);
const {chromium}=require('playwright');const S='/tmp/claude-0/-home-claude/2ecd6545-fc00-5959-837b-7f58d77b4741/scratchpad/bes_';
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:1000}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.goto(`file://${ROOT}/datalaya.html`);await pg.evaluate(()=>{try{localStorage.clear()}catch(e){}});await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(700);
await pg.click('#btn-lang');await pg.waitForTimeout(600);
await pg.locator('.ba-sug button').nth(2).click();await pg.waitForTimeout(800);await pg.screenshot({path:S+'analyse.png'});
await pg.evaluate(()=>activate('vars'));await pg.waitForTimeout(700);await pg.screenshot({path:S+'vars.png',fullPage:true});
console.log('errors',errs.join('|'));await b.close()})();
