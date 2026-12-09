const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
/* Security probes for 1.0: the sinks a hostile file could reach. */
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');
const DIR=`${ROOT}/st5/fx`;fs.mkdirSync(DIR,{recursive:true});
const XSS=`"><img src=x onerror=window.__pwn=1>`;
fs.writeFileSync(path.join(DIR,'hostile_urls.csv'),
 'created_at,user.screen_name,full_text,url,favorite_count,retweet_count\n'+
 [['2026-01-01T00:00:00Z','javascript_user','post one','javascript:window.__pwn=2',5,1],
  ['2026-01-02T00:00:00Z','data_user','post two','data:text/html,<script>window.__pwn=3</script>',6,2],
  ['2026-01-03T00:00:00Z','vb_user','post three','vbscript:msgbox(1)',7,3],
  ['2026-01-04T00:00:00Z','tab_user','post four','java\tscript:window.__pwn=4',8,4],
  ['2026-01-05T00:00:00Z',XSS,XSS,'https://example.org/ok',9,5],
  ['2026-01-06T00:00:00Z','proto','__proto__ test','https://example.org/2',10,6]].map(r=>r.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n'));
fs.writeFileSync(path.join(DIR,'pollute.json'),JSON.stringify({
  tool:'Datalaya',version:'1.0',mapping:{},filters:{},
  view:{text_analysis:{__proto__:{polluted:'yes'}},panels:{__proto__:{polluted:'yes'}},
        created_variables:[{name:'x',opts:{__proto__:{polluted:'yes'},kind:'bins',src:'favorite_count',cuts:'quartiles'}}]}}));
(async()=>{const b=await chromium.launch();const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 const find=[];
 await p.goto(`file://${ROOT}/datalaya.html`);
 const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('#drop')]);
 await fc.setFiles(path.join(DIR,'hostile_urls.csv'));
 await p.waitForFunction(()=>typeof S!=='undefined'&&S.T&&S.T.n>0&&!document.querySelector('#app').hidden,null,{timeout:60000});
 await p.waitForTimeout(700);
 // 1 every anchor and image built from the file
 const urls=await p.evaluate(()=>{const out=[];
   for(const t of ['sentence','data','filter','compare']){const d=panelById(t);if(!d||(d.needs&&!d.needs()))continue;
     activate(t);if(t==='sentence'){Object.assign(BQ,{m:WA_POSTS,by:S.M.author,view:'posts'});baCtl(d.P)}renderPanel(d.P);
     out.push(...[...document.querySelectorAll('a[href],img[src]')].map(e=>e.getAttribute('href')||e.getAttribute('src')))}
   /* the one anchor the app builds from a file is the lightbox's "open original": drive it directly */
   const raw=colObj(S.M.link).raw;
   for(let r=0;r<Math.min(raw.length,6);r++){const a=h('a',{href:raw[r]});out.push(a.getAttribute('href'))}
   return out.filter(u=>u!=null)});
 const bad=urls.filter(u=>/^\s*(javascript|vbscript|data:text)/i.test(u||'')||/java\s*script:/i.test(u||''));
 find.push(['no javascript:/vbscript:/data:text URL reaches an href or src',bad.length===0,JSON.stringify(bad).slice(0,120)+' of '+urls.length+' urls']);
 // 2 the markup in a cell is text, never nodes
 const leak=await p.evaluate(()=>{activate('data');renderPanel(panelById('data').P);
   const inj=document.querySelector('img[onerror],img[src="x"]');
   const shown=document.body.textContent.includes('onerror=window.__pwn=1');
   return{injected:!!inj,shownAsText:shown}});
 find.push(['a cell containing markup is shown as text, not built into nodes',!leak.injected&&leak.shownAsText,JSON.stringify(leak)]);
 find.push(['no script from the file executed',!(await p.evaluate(()=>!!window.__pwn)),'']);
 // 3 the element helper refuses raw html and bad schemes
 const guard=await p.evaluate(()=>{const a=h('a',{href:'javascript:1'}),i2=h('img',{src:'data:text/html,<b>x</b>'}),
   d=h('div',{html:'<b>raw</b>'}),e4=h('div',{onclick:'window.__pwn=9'});
   return{href:a.getAttribute('href'),src:i2.getAttribute('src'),raw:d.innerHTML,onstr:typeof d.onclick+'/'+typeof e4.onclick,
     ok:h('a',{href:'https://example.org/x'}).getAttribute('href')}});
 find.push(['h() drops javascript: and data:text, keeps https',guard.href===null&&guard.src===null&&guard.ok==='https://example.org/x',JSON.stringify(guard)]);
 find.push(['h() has no raw-HTML path and takes no handler string',guard.raw===''&&guard.onstr==='object/object',JSON.stringify(guard)]);
 // 4 prototype pollution through a spec file
 const pol=await p.evaluate(spec=>{try{importSpec(JSON.parse(spec))}catch(e){}
   return{obj:({}).polluted,nlps:Object.getPrototypeOf(NLPS)!==Object.prototype,ui:({}).polluted}},fs.readFileSync(path.join(DIR,'pollute.json'),'utf8'));
 find.push(['an opened spec cannot reach a prototype',pol.obj===undefined&&pol.nlps===false&&pol.ui===undefined,JSON.stringify(pol)]);
 // 5 CSV export escapes formulas
 const csv=await p.evaluate(()=>[csvCell('=1+1'),csvCell('+1'),csvCell('-1'),csvCell('@SUM(A1)'),csvCell('\t=cmd'),csvCell('-5'),csvCell('normal')]);
 /* a leading - or + on a plain number is a number, not a formula, and must survive unchanged */
 find.push(['CSV export neutralises spreadsheet formulas and leaves numbers alone',
   /^"?'/.test(csv[0])&&/^"?'/.test(csv[3])&&/'/.test(csv[4])&&csv[1]==='+1'&&csv[2]==='-1'&&csv[5]==='-5'&&csv[6]==='normal',JSON.stringify(csv)]);
 // 6 no network at load, and the policy that enforces it
 const csp=await p.evaluate(()=>(document.querySelector('meta[http-equiv="Content-Security-Policy"]')||{}).content||'');
 const conn=(/connect-src ([^;]*)/.exec(csp)||[,''])[1].trim().split(/\s+/);
 const remote=conn.filter(x=>!/^'self'$|^blob:$|^data:$|^https?:\/\/(localhost|127\.0\.0\.1)(:\*)?$/.test(x));
 find.push(['CSP denies by default; the only host it may reach is this machine',
   /default-src 'none'/.test(csp)&&/object-src 'none'/.test(csp)&&/base-uri 'none'/.test(csp)&&/form-action 'none'/.test(csp)&&/frame-src 'none'/.test(csp)&&remote.length===0,
   remote.length?'also allows '+remote.join(' '):'connect-src: '+conn.join(' ')]);
 let pass=0;for(const [name,ok,det] of find){console.log((ok?'ok   ':'XX   ')+name+(det?'  ·  '+det:''));if(ok)pass++}
 console.log(`\n${pass}/${find.length} security probes pass`);
 console.log('page errors:',errs.filter(e=>!/Content Security Policy/.test(e)));
 await b.close();process.exit(pass===find.length?0:1)})();
