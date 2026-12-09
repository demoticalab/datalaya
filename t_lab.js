const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname);
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:900}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.goto(`file://${ROOT}/datalaya.html`);await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(600);
const tabs=async()=>pg.evaluate(()=>[...document.querySelectorAll('#tabs .tabrow')[1].querySelectorAll('button')].filter(b=>!b.hidden).map(b=>b.textContent).join(' · '));
console.log('EN:',await tabs());await pg.click('#btn-lang');await pg.waitForTimeout(500);console.log('ES:',await tabs());
await pg.screenshot({path:'/tmp/claude-0/-home-claude/2ecd6545-fc00-5959-837b-7f58d77b4741/scratchpad/lab.png',clip:{x:0,y:250,width:1440,height:120}});
console.log('errors',errs.join('|'));await b.close()})();
