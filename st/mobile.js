const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
const {chromium,devices}=require('playwright');(async()=>{const b=await chromium.launch();const c=await b.newContext({...devices['iPhone 13']});const pg=await c.newPage();
await pg.goto(`file://${ROOT}/datalaya.html`);await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(600);const out=[];
for(const id of ['sentence','vars','corr','readme','filter']){await pg.evaluate(id=>activate(id),id);await pg.waitForTimeout(400);
 const r=await pg.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,wide:[...document.querySelectorAll('section:not([hidden]) *')].filter(e=>e.getBoundingClientRect().right>document.documentElement.clientWidth+2).slice(0,3).map(e=>e.tagName+'.'+e.className)}));out.push(id+' '+JSON.stringify(r))}
await pg.evaluate(()=>activate('sentence'));await pg.screenshot({path:'/tmp/claude-0/-home-claude/2ecd6545-fc00-5959-837b-7f58d77b4741/scratchpad/mob.png'});
console.log(out.join('\n'));await b.close()})();
