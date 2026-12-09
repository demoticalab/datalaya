/* Phase 1 check: every function × the variable types it accepts, on the three social demos — the plan, the
   card drawn, no error; and refusals for combinations that make no sense. */
const {boot}=require('./h');const w=boot('datalaya.html');const A=w.App;const run=f=>new Promise((r,j)=>f(r,j));const tick=ms=>new Promise(r=>setTimeout(r,ms));
const out=[];const ok=(n,c,i)=>out.push((c?'PASS ':'FAIL ')+n+(i!==undefined&&!c?' ('+String(i).slice(0,200)+')':''));
setTimeout(async()=>{
 for(const k of ['facebook','tiktok','twitter']){A.loadDemo(k);if(A.S.M.text){await run((r,j)=>A.nlpRunChunked({},null,r,j));A.finalize(false);await run((r,j)=>A.fnRunChunked({},null,r,j));A.finalize(false)}
  const M=A.S.M,D=M.D,sent=A.S.affect&&A.S.affect.sent,topic=D.topic,fc=A.fnCol('purpose');
  const Q=[['distribute',{what:A.WA_TIME}],['distribute',{what:D.eng}],['distribute',{what:M.author}],['distribute',{what:M.text}],['distribute',{what:'@weekday'}],['distribute',{what:D.eng,split:(A.waVars().find(v=>v.type==='category'&&v.name[0]!=='@'&&v.name!==M.author&&A.colObj(v.name).nuniq<=8)||{}).name}],
   ['compare',{what:D.eng,by:M.author}],['compare',{what:A.WA_POSTS,by:'@weekday'}],['compare',{what:sent,by:topic}],['compare',{what:fc,by:M.author}],['compare',{what:D.eng,by:A.WA_TIME}],['compare',{what:D.eng,by:D.len}],['compare',{what:D.eng,by:'@weekday',split:M.author}],['compare',{what:M.text,by:fc}],['compare',{what:fc,by:'@weekday'}],
   ['evolve',{what:A.WA_POSTS}],['evolve',{what:sent}],['evolve',{what:topic}],['evolve',{what:D.eng,split:fc}],
   ['relate',{what:D.eng,by:D.len}],['relate',{what:sent,by:D.len,split:fc}],
   ['compose',{what:fc}],['compose',{what:fc,by:A.WA_TIME}],['compose',{what:topic,by:M.author}],
   ['read',{what:M.text,by:fc}],['read',{}],['connect',{}]];
  for(const[fn,v]of Q){const q={fn,what:'',by:'',split:'',only:{col:'',val:''},bin:'auto',...v};if(Object.values(v).some(x=>x==null||x==='')){ok(`${k} ${fn} ${JSON.stringify(v)} — variable missing in this demo`,true);continue}
   const pl=A.waPlan(q);Object.assign(A.WAQ,q,{file:A.S.fileName});A.markAllDirty();A.activate('analyse');await tick(30);const P=A.panelById('analyse').P;
   const err=P.out.querySelector('.err'),cards=P.cards.length;
   ok(`${k} ${fn} ${JSON.stringify(v)} → ${pl.ok?pl.kind+(pl.via?' (via '+pl.via+')':''):'REFUSED: '+pl.msg} · cards ${cards}`,pl.ok&&!err&&(cards>0||pl.kind==='network'),err&&err.textContent)}
  /* Only */
  const before=A.S.idx.length;Object.assign(A.WAQ,{fn:'distribute',what:A.WA_TIME,by:'',split:'',only:{col:M.author,val:String(A.colObj(M.author).raw[0])}});A.markAllDirty();A.activate('analyse');await tick(30);
  ok(`${k} Only restricts the rows and restores them afterwards`,A.waRows(A.WAQ).length<before&&A.S.idx.length===before);
  A.WAQ.only={col:'',val:''}}
 /* refusals */
 A.loadDemo('facebook');const D=A.S.M.D;
 for(const[q,why]of [[{fn:'relate',what:A.S.M.author,by:D.eng},'relate a category'],[{fn:'compare',what:D.eng},'compare with no By'],[{fn:'distribute',what:''},'nothing in What'],[{fn:'compose',what:D.eng},'compose a number'],[{fn:'distribute',what:D.eng,split:D.len},'split by a number']])
  ok('refuses '+why+' with a sentence',!A.waPlan(q).ok&&A.waPlan(q).msg.length>10,JSON.stringify(A.waPlan(q)));
 ok('the date and the number of posts are always offered as variables',A.waVars().some(v=>v.name===A.WA_TIME)&&A.waVars().some(v=>v.name===A.WA_POSTS));
 ok('suggestions all resolve to a valid plan',A.waSuggestions().length>=6&&A.waSuggestions().every(([l,q])=>A.waPlan(q).ok),A.waSuggestions().map(x=>x[0]).join(' | '));
 {const w2=boot('datalaya.html');await tick(300);w2.App.loadDemo('instagram');await tick(50);ok('WAtalaya opens on Analyse after loading a file',w2.eval('ACTIVE_TAB')==='analyse'&&!w2.App.panelById('analyse').P.root.hidden&&w2.App.panelById('analyse').P.cards.length>0,w2.eval('ACTIVE_TAB'))}
 console.log(out.join('\n'));const f=out.filter(x=>x.startsWith('FAIL')).length;console.log(f?`*** ${f} FAILURES ***`:'ALL PASS ('+out.length+')');process.exit(0)},400);
