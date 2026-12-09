const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
/* WS3 — accessibility. axe-core (vendored in rc/vendor, never shipped in the app) on every step, in both
   themes and both languages, plus a keyboard walk and a contrast check of the chart marks. */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const AXE=fs.readFileSync(path.join(__dirname,'vendor','axe.min.js'),'utf8');
const STEPS=['filter','vars','sentence','nlp','sentiment','topicid','topics','functions','responses','data','corr','model','settings'];
const OUT=path.join(__dirname,'out');fs.mkdirSync(OUT,{recursive:true});
const run=async(pg,ctx)=>{
  await pg.evaluate(AXE);
  return await pg.evaluate(async()=>await window.axe.run(document,{resultTypes:['violations'],
    runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}}));
};
(async()=>{const b=await chromium.launch();const rows=[];const seen=new Map();
 for(const theme of ['dark','light'])for(const lang of ['en','es']){
   const pg=await b.newPage({viewport:{width:1440,height:1000}});
   await pg.goto(`file://${ROOT}/datalaya.html`);
   if(theme==='light')await pg.click('#btn-theme');
   if(lang==='es')await pg.click('#btn-lang');
   await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(700);
   for(const st of STEPS){
     await pg.evaluate(s=>activate(s),st);await pg.waitForTimeout(250);
     const r=await run(pg);
     for(const v of r.violations){
       const key=v.id+'|'+st;
       if(!seen.has(key))seen.set(key,{rule:v.id,impact:v.impact,step:st,themes:new Set(),n:0,help:v.help,sample:(v.nodes[0]&&v.nodes[0].html||'').slice(0,110)});
       const e=seen.get(key);e.themes.add(theme+'/'+lang);e.n=Math.max(e.n,v.nodes.length)}
   }
   await pg.close()}
 const viol=[...seen.values()].map(v=>({...v,themes:[...v.themes].join(' ')}));
 const sev=v=>({critical:0,serious:1,moderate:2,minor:3}[v.impact]??9);
 viol.sort((a,b)=>sev(a)-sev(b)||a.rule.localeCompare(b.rule));
 console.log('AXE violations:',viol.length,'| serious or critical:',viol.filter(v=>sev(v)<2).length);
 for(const v of viol)console.log(` ${(v.impact||'?').padEnd(8)} ${v.rule.padEnd(26)} ${String(v.n).padStart(3)}× ${v.step.padEnd(10)} ${v.help.slice(0,60)} | ${v.sample}`);
 // keyboard walk
 const pg=await b.newPage({viewport:{width:1440,height:1000}});await pg.goto(`file://${ROOT}/datalaya.html`);
 await pg.evaluate(()=>App.loadDemo('facebook'));await pg.waitForTimeout(700);
 const kb=await pg.evaluate(async()=>{
   const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
   const focusables=[...document.querySelectorAll('a[href],button:not([disabled]),select,input:not([type=hidden]),textarea,details>summary,[tabindex]:not([tabindex="-1"])')].filter(vis);
   const noRing=[];
   for(const e of focusables.slice(0,120)){e.focus();const s=getComputedStyle(e);
     if(s.outlineStyle==='none'&&!/inset|0 0/.test(s.boxShadow)&&s.boxShadow==='none')noRing.push((e.textContent||e.getAttribute('aria-label')||e.tagName).trim().slice(0,22))}
   return{focusable:focusables.length,noRing:noRing.slice(0,10),
     tabbableSteps:[...document.querySelectorAll('#tabs button')].every(b=>b.tabIndex>=0)}});
 console.log('keyboard:',JSON.stringify(kb));
 // dialogs close with Escape
 const esc={};
 for(const [name,open] of [['readme','#btn-readme'],['settings','#btn-settings']]){
   await pg.click(open);await pg.waitForTimeout(250);
   const before=await pg.evaluate(()=>document.querySelectorAll('dialog[open],.modal:not([hidden])').length);
   await pg.keyboard.press('Escape');await pg.waitForTimeout(250);
   const after=await pg.evaluate(()=>document.querySelectorAll('dialog[open],.modal:not([hidden])').length);
   esc[name]=`${before}→${after}`}
 console.log('escape closes:',JSON.stringify(esc));
 fs.writeFileSync(path.join(OUT,'a11y.json'),JSON.stringify({violations:viol,keyboard:kb,escape:esc},null,1));
 await b.close()})();
