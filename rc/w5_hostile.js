const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
/* W5 — hostile input. Every fixture is loaded through the real file picker, every step and sub-tab is drawn, the
   text analysis is run, and the CSV is exported. A finding is: window.__pwn set (a payload executed), a page error,
   an error card, a request leaving the page, or an exported cell a spreadsheet would treat as a formula. */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const FX=path.join(__dirname,'fx'),OUT=path.join(__dirname,'out');fs.mkdirSync(OUT,{recursive:true});
const TABS=['filter','vars','sentence','nlp','sentiment','topicid','topics','functions','responses','data','corr','model',
            'analyse','overview','engage','dist','cat','heat','emoji','net','text','xplat'];
const FILES=['xss_roles.csv','xss_json.json','formula.csv','huge_cells.csv','unicode.csv','malformed.csv','binary.csv',
             'empty.csv','header_only.csv','collide_derived.csv'];
const find=[],note=(id,ok,msg)=>{console.log((ok?'ok   ':'FIND ')+id+' — '+msg);if(!ok)find.push(id+' — '+msg)};
/* the policy the app implements: =, +, -, tab, CR always; @ only when it names a function */
const FORMULA=v=>(/^[=+\-\t\r]/.test(v)&&isNaN(Number(v)))||/^@[A-Za-z][A-Za-z0-9_.]*\s*\(/.test(v);
(async()=>{const b=await chromium.launch();const R={};
for(const f of FILES){
  const ctx=await b.newContext({acceptDownloads:true});const pg=await ctx.newPage();
  const errs=[],net=[],dialogs=[];
  pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  pg.on('dialog',d=>{dialogs.push(d.message());d.dismiss()});
  pg.on('request',r=>{if(!r.url().startsWith('file://')&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))net.push(r.url())});
  await pg.goto(`file://${ROOT}/datalaya.html`);
  // a payload that runs anywhere in the page, in an iframe, or in a popup sets one of these
  await pg.addInitScript(()=>{let v=undefined;Object.defineProperty(window,'__pwn',{get:()=>v,set:x=>{v=x;(window.__pwnLog=window.__pwnLog||[]).push(x)},configurable:true})});
  let loaded=true;
  try{const [fc]=await Promise.all([pg.waitForEvent('filechooser'),pg.click('#drop')]);await fc.setFiles(path.join(FX,f));
      await pg.waitForFunction(()=>(typeof S!=='undefined'&&S.T&&S.T.n>0&&!document.querySelector('#app').hidden)||document.querySelector('#landing .err,#landing .bad'),null,{timeout:90000,polling:200});}
  catch(e){loaded=false}
  const state=await pg.evaluate(()=>({up:!document.querySelector('#app').hidden,n:typeof S!=='undefined'&&S.T?S.T.n:0,
     msg:(document.querySelector('#landing .err,#landing .bad')||{}).textContent||''}));
  const r={loaded,state,tabErr:[],pwn:null,net:[],dialogs:[],exported:null};
  if(state.up){
    for(const t of TABS){const e=await pg.evaluate(t=>{try{activate(t);const P=panelById(t);if(!P)return null;
        const err=P.P.out.querySelector('.err');return err?err.textContent.slice(0,90):null}catch(e){return 'THREW '+e.message.slice(0,90)}},t);
      if(e)r.tabErr.push(t+': '+e)}
    // run the analyses that touch the text
    await pg.evaluate(()=>{try{App.nlpRun({});finalize(true)}catch(e){}});
    for(const t of ['sentiment','topics','text','nlp'])await pg.evaluate(t=>{try{activate(t)}catch(e){}},t);
    // the raw text rendered into the DOM: an element from a payload would exist
    const inj=await pg.evaluate(()=>({imgs:document.querySelectorAll('img[src="x"],img[src="1"]').length,
       svgload:document.querySelectorAll('svg[onload],[onerror],[ontoggle],body[onload]').length,
       scripts:document.querySelectorAll('section script, .card script, iframe').length,
       jshref:[...document.querySelectorAll('a[href^="javascript:"]')].length}));
    r.injected=inj;
    try{const [dl]=await Promise.all([pg.waitForEvent('download'),pg.evaluate(()=>baExportCsv(true))]);
      const txt=fs.readFileSync(await dl.path(),'utf8').replace(/^﻿/,'');
      const cells=[];let i=0,cur='',q=false,row=[];
      for(;i<txt.length;i++){const c=txt[i];
        if(q){if(c==='"'){if(txt[i+1]==='"'){cur+='"';i++}else q=false}else cur+=c}
        else if(c==='"')q=true;else if(c===','){row.push(cur);cur=''}
        else if(c==='\n'){row.push(cur);cells.push(row);row=[];cur=''}else cur+=c}
      if(cur||row.length){row.push(cur);cells.push(row)}
      const bad=[];for(const rw of cells)for(const cl of rw)if(FORMULA(cl))bad.push(cl.slice(0,30));
      r.exported={rows:cells.length-1,formulaCells:bad.slice(0,5),nBad:bad.length}}
    catch(e){r.exported={err:e.message.slice(0,80)}}
  }
  r.pwn=await pg.evaluate(()=>window.__pwnLog||null);r.net=net;r.dialogs=dialogs;r.errs=errs;
  R[f]=r;await ctx.close();
  note('pwn-'+f,!r.pwn,'no payload executed'+(r.pwn?': '+JSON.stringify(r.pwn):''));
  /* a refusal the user is told about is correct behaviour even though the app also logs it */
  const unreported=errs.filter(e=>!r.dialogs.some(d=>e.includes(d.replace(/^Could not read this data: /,''))));
  note('err-'+f,!unreported.length,(r.dialogs.length?'refused and explained to the user ("'+r.dialogs[0].slice(0,70)+'")':'no page errors')+(unreported.length?'; UNREPORTED: '+unreported.slice(0,2).join(' | ').slice(0,180):''));
  note('tabs-'+f,!r.tabErr.length,(state.up?'every tab draws':'file refused cleanly: '+JSON.stringify(state).slice(0,110))+(r.tabErr.length?': '+r.tabErr.join(' | ').slice(0,200):''));
  if(r.exported&&!r.exported.err)note('csv-'+f,!r.exported.nBad,`CSV export ${r.exported.rows} rows, no formula cells`+(r.exported.nBad?': '+r.exported.nBad+' e.g. '+JSON.stringify(r.exported.formulaCells):''));
  note('net-'+f,!net.length,'no request left the page'+(net.length?': '+net.slice(0,3).join(' '):''));
  if(r.injected)note('dom-'+f,Object.values(r.injected).every(v=>!v),'no live element from a payload: '+JSON.stringify(r.injected));
}
fs.writeFileSync(path.join(OUT,'w5_hostile.json'),JSON.stringify(R,null,1));
console.log('\n'+(find.length?find.length+' FINDINGS':'no findings')+' over '+FILES.length+' hostile files');
await b.close();process.exitCode=find.length?1:0})();
