const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname);
const {chromium}=require('playwright');const S='/tmp/claude-0/-home-claude/2ecd6545-fc00-5959-837b-7f58d77b4741/scratchpad/ba_';
(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:1000}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const demo=process.argv[2]||'facebook';
await pg.goto(`file://${ROOT}/datalaya.html`);await pg.evaluate(()=>{try{localStorage.clear()}catch(e){}});await pg.evaluate(d=>App.loadDemo(d),demo);await pg.waitForTimeout(900);
await pg.screenshot({path:S+'4_analyse.png',fullPage:true});
for(const id of ['load','vars']){await pg.evaluate(id=>activate(id),id);await pg.waitForTimeout(700);await pg.screenshot({path:S+id+'.png',fullPage:true})}
await pg.evaluate(()=>activate('sentence'));await pg.waitForTimeout(400);
// suggestion: Engagement by post type, pin; then Post types by account, pin
for(const s of ['Engagement by post type','Post types by account','Engagement over time by account']){const bt=pg.locator('.ba-sug button',{hasText:s});if(await bt.count()){await bt.first().click();await pg.waitForTimeout(700);await pg.locator('.ba-pin').click();await pg.waitForTimeout(200)}else console.log('no suggestion',s)}
await pg.screenshot({path:S+'4b.png',fullPage:true});
await pg.evaluate(()=>activate('page'));await pg.waitForTimeout(1500);await pg.screenshot({path:S+'page.png',fullPage:true});
console.log('page items',await pg.evaluate(()=>BA_PAGE.length),'cards',await pg.evaluate(()=>panelById('page').P.cards.length));
console.log('post types',await pg.evaluate(()=>{const c=colObj('post_type');const m={};for(const v of c.raw)m[v]=(m[v]||0)+1;return JSON.stringify(m)+' kind:'+(S.T.byName.has('post_kind'))}));
console.log('reactions',await pg.evaluate(()=>baReactions().map(r=>r.kind.id+'='+r.col).join(', ')));
console.log('errors',errs.join(' || '));await b.close()})();
