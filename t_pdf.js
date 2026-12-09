const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname);
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:1000}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.goto(`file://${ROOT}/datalaya.html`);await pg.evaluate(()=>{try{localStorage.clear()}catch(e){}});await pg.evaluate(()=>App.loadDemo('instagram'));await pg.waitForTimeout(600);
await pg.evaluate(()=>{BA_PAGE=[];Object.assign(BQ,{m:S.M.D.eng,agg:'median',by:S.M.D.ptype,by2:'',split:'',only:{col:'',val:''},view:'chart'});baPin(BQ);Object.assign(BQ,{m:S.M.D.ptype,by:S.M.author});baPin(BQ);Object.assign(BQ,{m:WA_POSTS,by:WA_TIME,split:S.M.D.ptype});baPin(BQ);activate('page')});
await pg.waitForTimeout(800);await pg.locator('section:not([hidden]) .ctlbar .ba-pin').click();
for(let i=0;i<40;i++){await pg.waitForTimeout(300);const t=await pg.evaluate(()=>{const m=document.querySelector('#rpmodal');return m?m.innerText:''});if(/tarjetas seleccionadas|cards selected/.test(t))break}
const t=await pg.evaluate(()=>document.querySelector('#rpmodal').innerText);console.log(t.split('\n').slice(-12).join(' | '));
await pg.evaluate(()=>{const e=[...document.querySelectorAll('#rpmodal input[type=checkbox]')].length;return e});
await pg.screenshot({path:'/tmp/claude-0/-home-claude/2ecd6545-fc00-5959-837b-7f58d77b4741/scratchpad/ba_ig_page.png',fullPage:true});
console.log('errors',errs.join('|'));await b.close()})();
