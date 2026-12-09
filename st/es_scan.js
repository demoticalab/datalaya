const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const pg=await b.newPage({viewport:{width:1440,height:1000}});
await pg.goto(`file://${ROOT}/datalaya.html`);await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(500);await pg.click('#btn-lang');await pg.waitForTimeout(400);
const EN=/\b(the|of|by|and|with|from|split|only|share|over|mean|median|total|which|this|these|every|each|group|groups|per|against|coloured|missing|derived|file|column|source|choose|none|rows?)\b/gi;
const hits=new Map();
const scan=async tag=>{const t=await pg.evaluate(()=>{const s=document.querySelector('section:not([hidden])');const w=document.createTreeWalker(s,NodeFilter.SHOW_TEXT);const o=[];while(w.nextNode()){const x=w.currentNode;const p=x.parentElement;if(!p||p.closest('.mono,code,td.mono,.ba-chip,option'))continue;const v=x.textContent.trim();if(v)o.push(v)}return o});
  for(const line of t){const m=line.match(EN);if(m&&!/^[A-Za-z_.]+$/.test(line))hits.set(line.slice(0,110),tag)}};
await pg.evaluate(()=>activate('sentence'));await scan('explore');
for(const i of [0,1,2,3,4,5,6,7,8,9,10]){const s=pg.locator('.ba-sug button').nth(i);if(!(await s.count()))break;await s.click();await pg.waitForTimeout(250);await scan('sug'+i)}
for(const v of ['tabla','posts']){await pg.locator('.ba-view',{hasText:v}).first().click();await pg.waitForTimeout(250);await scan('view '+v)}
await pg.evaluate(()=>activate('vars'));await pg.waitForTimeout(300);await scan('vars');
for(const k of ['fórmula','número → grupos','recodificar']){await pg.locator('.ba-view',{hasText:k}).click();await pg.waitForTimeout(200);await scan('newvar '+k)}
await pg.evaluate(()=>{try{baMakeVar({kind:'formula',name:'x1',expr:'log1p([engagement])'})}catch(e){}});await pg.waitForTimeout(300);await scan('after create');
console.log([...hits].map(([l,t])=>t+' :: '+l).join('\n'));await b.close()})();
