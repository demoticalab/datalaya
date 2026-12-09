/* ═══════════════════════════ Datalaya ═══════════════════════════
   Four steps — Filter · Variables · Analyse · Relate — on top of the WAtalaya engine.
   1. The post ontology (ONTO.post, from ontology/datalaya_data.yaml v0.6) organises the variables:
      every attribute of a post has a group, a source and, when missing, the analysis that adds it.
      Post type and original/reply are derived here from the platform's own columns. New variables
      (formula, bins, keywords, recode) join the dataset, and the dataset exports as CSV.
   2. A question is a sentence — Show [summary of a measure] by [variable] · split by · only — and the
      chart and test follow from the variable types. */

const tokN=s=>String(s==null?'':s).toLowerCase().replace(/[^a-z0-9]/g,'');
const POST=(typeof ONTO!=='undefined'&&ONTO.post)||{reactions:[],types:[],typeRules:{},profile:[]};
/* ontology terms carry their own Spanish name: use it, not the general dictionary (where 'share' means a proportion) */
const onName=o=>typeof insEs==='function'&&insEs()&&o.name_es?o.name_es:o.name;
const postTypeName=id=>{const t=POST.types.find(x=>x.id===id);return t?t.name:id};
const BA_GROUPS=[['identity','Identity'],['content','Content'],['reactions','Reactions'],['performance','Performance'],['meaning','Meaning'],['actor','Actor'],['responses','Responses'],['created','Created here'],['other','Other columns']];
/* the ontology's Spanish names go to the translator, so labels and post types read in Spanish */
try{for(const t of POST.types)if(t.name_es&&I18N.ex[t.name]===undefined)I18N.ex[t.name]=t.name_es;
  for(const k of POST.reactions)if(k.name_es&&I18N.ex[k.name]===undefined)I18N.ex[k.name]=k.name_es;
  for(const s of POST.profile)if(s.name_es&&I18N.ex[s.name]===undefined)I18N.ex[s.name]=s.name_es}catch(e){}

/* ---------- derivations from the ontology: post type, original or reply ---------- */
function baTruthy(v){const s=tokN(v);return s==='true'||s==='1'||s==='yes'||s==='si'}
function baDerivePost(T,n,M,D){
  const byTok=new Map();for(const c of T.cols)if(!c.derived&&!byTok.has(tokN(c.name)))byTok.set(tokN(c.name),c);
  const rule=POST.typeRules[S.platform]||POST.typeRules.generic||{cols:[],map:{},flags:[],def:null,url:true},gen=POST.typeRules.generic||{map:{}};
  const tcol=rule.cols.map(t=>byTok.get(t)).find(Boolean)||null,flags=rule.flags.map(([t,ty])=>[byTok.get(t),ty]).filter(f=>f[0]);
  const text=M.text&&colObj(M.text)?colObj(M.text).raw:null,url=/https?:\/\/|www\./i;
  const out=new Array(n),unk=new Map();let fromCol=0;
  for(let i=0;i<n;i++){let ty=null;
    if(tcol){const v=tokN(tcol.raw?tcol.raw[i]:tcol.num?tcol.num[i]:'');if(v){ty=rule.map[v]||gen.map[v]||null;if(!ty)unk.set(v,(unk.get(v)||0)+1);else fromCol++}}
    if(!ty)for(const[c,t]of flags){const v=c.raw?c.raw[i]:c.num?c.num[i]:'';if(baTruthy(v)){ty=t;break}}
    if(!ty&&rule.def)ty=rule.def;
    if(!ty&&text){const t=text[i]||'';ty=rule.url&&url.test(t)?'link':t.trim()?'text_only':(rule.empty||'other')}
    out[i]=postTypeName(ty||'other')}
  const uniq=b=>{let nm=b,k=2;while(T.byName.has(nm))nm=b+'_'+k++;return nm};
  const c={name:uniq('post_type'),type:'category',raw:out,derived:true,desc:'post type (ontology v0.6: post_type_rules)'};fin(c,n);T.cols.push(c);T.byName.set(c.name,c);D.ptype=c.name;
  S.postTypeInfo={column:tcol?tcol.name:null,flags:flags.map(f=>f[0].name),def:rule.def||null,url:!!rule.url,unknown:[...unk.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6),fromCol};
  /* original, reply, repost, quote: from the columns that say so; nothing found → not added */
  const pick=ts=>ts.map(t=>byTok.get(t)).find(Boolean)||null;
  const rep=pick(['inreplytostatusid','inreplytostatusidstr','inreplytoid','inreplytouserid','replytomessageid','replyto','inreplyto','parentid']);
  const rt=pick(['retweetedstatusid','retweetedstatus','isretweet','isrepost','repostof']),qt=pick(['quotedstatusid','quotedstatus','isquote','isquotestatus']);
  if(rep||rt||qt||text){const k=new Array(n);let any=0;
    for(let i=0;i<n;i++){const has=c=>{if(!c)return false;const v=c.raw?c.raw[i]:c.num?c.num[i]:'';return c.bool||/^is/.test(tokN(c.name))?baTruthy(v):(v!==''&&v!=null&&v===v&&tokN(v)!=='0'&&tokN(v)!=='false'&&tokN(v)!=='nan')};
      let v='original';if(has(rt)||(text&&/^RT @/.test(text[i]||'')))v='repost';else if(has(qt))v='quote';else if(has(rep))v='reply';if(v!=='original')any++;k[i]=v}
    if(any){const c2={name:uniq('post_kind'),type:'category',raw:k,derived:true,desc:'original, reply, repost or quote'};fin(c2,n);T.cols.push(c2);T.byName.set(c2.name,c2);D.pkind=c2.name}}}

/* every reaction kind found in the file, with its column */
function baReactions(){const out=[],used=new Set();if(!S.T)return out;
  for(const k of POST.reactions){for(const c of S.T.cols){if(c.derived||!c.num||used.has(c.name))continue;const t=tokN(c.name);
      if(k.column_tokens.includes(t)||k.column_tokens.some(x=>x.length>=5&&t.endsWith(x))){out.push({kind:k,col:c.name});used.add(c.name);break}}}
  return out}
function baReactionOf(col){return baReactions().find(r=>r.col===col)||null}

/* each attribute of the post profile resolved against the file */
function baProfile(){const T=S.T,M=S.M,out=[];if(!T)return out;
  const byTok=new Map();for(const c of T.cols)if(!byTok.has(tokN(c.name)))byTok.set(tokN(c.name),c.name);
  for(const s of POST.profile){let col=null,status='missing',value=null;
    if(s.source_kind==='reaction')continue;
    if(s.source_kind==='role'){const r=s.sources[0];if(r==='platform'){value=(platformDef(S.platform)||{}).label||S.platform;col=byTok.get('platform')||null;status=col?'file':'detected'}
      else{col=M[r]||null;status=col?'file':'missing'}}
    else if(s.source_kind==='column'){col=s.sources.map(t=>byTok.get(tokN(t))).find(Boolean)||null;if(col)status=colObj(col).derived?'derived':'file'}
    else{col=s.id==='post_type'&&M.D&&M.D.ptype?M.D.ptype:s.id==='post_kind'?(M.D&&M.D.pkind)||null:s.sources.map(x=>T.byName.has(x)?x:null).find(Boolean)||null;
      if(!col&&s.id.startsWith('function_')&&typeof fnCol==='function'){const f=fnCol(s.id.replace('function_',''));if(f&&T.byName.has(f))col=f}
      if(!col&&s.id==='topic'&&M.D&&M.D.topic)col=M.D.topic;
      if(!col&&s.id==='resonance'&&S.resp&&S.resp.cols)col=(S.resp.cols.find(c=>/^response_resonance/.test(c))||null);
      if(col){const p=provOf(col),c=colObj(col);status=s.source_kind==='derived'?'derived':(p&&p.source&&p.source!=='file'?p.source:(c&&c.derived?'derived':'file'))}}
    out.push({slot:s,col,status,value})}
  return out}

/* the variables a sentence can use, labelled and grouped by the ontology */
let BA_CAT=null;
function baCatalog(){const key=S.rev+'|'+S.T.cols.length+'|'+S.fileName+'|'+(typeof LANG!=='undefined'?LANG.cur:'');if(BA_CAT&&BA_CAT.key===key)return BA_CAT.v;const v=baCatalog0();BA_CAT={key,v};return v}
function baCatalog0(){const prof=baProfile(),rx=baReactions(),bySlot=new Map(),out=[];
  for(const p of prof)if(p.col)bySlot.set(p.col,p.slot);
  const seen=new Set();
  const n=S.T.n;
  for(const v of waVars()){if(v.name===WA_POSTS||seen.has(v.name))continue;seen.add(v.name);
    const cc=v.name[0]==='@'?null:colObj(v.name);
    /* left out: links and near-unique labels (ids, permalinks), which group nothing; and numbers that never vary */
    if(cc&&v.type==='category'&&(cc.url||(cc.nuniq>200&&cc.nuniq>0.9*n)))continue;
    if(cc&&v.type==='number'&&cc.nuniq!=null&&cc.nuniq<2)continue;
    let grp='other',label=null;const sl=bySlot.get(v.name),r=rx.find(x=>x.col===v.name);
    const co=colObj(v.name);
    if(co&&co.user){grp='created'}
    else if(v.name===WA_TIME){grp='identity';label=tx('date')}
    else if(v.name[0]==='@'){grp='identity';label=waLabel(v.name)}
    else if(r){grp='reactions';label=onName(r.kind)}
    else if(sl){grp=sl.group;label=onName(sl)}
    out.push({name:v.name,type:v.type,group:grp,label:label||waLabel(v.name),raw:v.name})}
  return out}
const baVarLabel=n=>{if(n===WA_POSTS)return tx('posts');const v=baCatalog().find(x=>x.name===n);return v?v.label:waLabel(n)};

/* ---------- the sentence ---------- */
const BQ={m:WA_POSTS,agg:'mean',by:'',by2:'',split:'',only:{col:'',val:''},bin:'auto',view:'chart',file:null,sel:null,prev:null};
const BA_AGG=[['mean','mean per post'],['median','median per post'],['sum','total']];
function baDefaults(){if(BQ.file===S.fileName)return;S.userVars=[];Object.assign(BQ,{m:WA_POSTS,agg:'mean',by:S.TT?WA_TIME:(S.M.author||''),by2:'',split:'',only:{col:'',val:''},bin:'auto',view:'chart',file:S.fileName,sel:null,prev:null})}
const baT=n=>n===WA_POSTS?'count':waType(n);
/* what will be drawn and computed — and the WAtalaya question it becomes */
function baPlan(B){if(B.split&&(B.split===B.by||B.split===B.by2))B.split='';const m=B.m,tm=baT(m),tb=baT(B.by),t2=baT(B.by2),ts=baT(B.split),agg=tm==='category'?'pct':B.agg;
  const no=msg=>({ok:false,msg}),ok=(kind,draw,stat,x)=>({ok:true,kind,draw,stat,...(x||{})});
  if(!B.by)return no('Choose what to show the measure by.');
  if(B.split&&ts!=='category')return no('Split by takes a category (platform, party, account type…).');
  if(B.by2&&(tb!=='category'||t2!=='category'))return no('A second “by” needs two categories: it draws a heatmap.');
  if(tm==='text')return no('Text is read, not summarised: choose “posts” and use the Posts view.');
  if(tm==='count'){
    if(tb==='time')return ok('wa','posts over time','peak and trend',{q:{fn:'evolve',what:WA_POSTS,by:WA_TIME,split:B.split}});
    if(tb==='category')return B.by2?ok('heat','heatmap of posts','count per cell'):B.split?ok('wa','100% stacked bars','χ² and Cramér’s V',{q:{fn:'compose',what:B.split,by:B.by}})
      :ok('wa','bars, most frequent first','share of posts',{q:{fn:'compare',what:WA_POSTS,by:B.by}});
    if(tb==='number')return ok('wa','histogram','median and quartiles',{q:{fn:'distribute',what:B.by,split:B.split}});
    if(tb==='text')return ok('wa','most frequent words','share of posts using each word',{q:{fn:'distribute',what:B.by}})}
  if(tm==='number'){
    if(tb==='time')return ok('series',agg==='sum'?'total over time':agg==='median'?'median over time':'mean over time','trend from start to end');
    if(tb==='category'){if(B.by2||B.split)return ok('heat','heatmap','value per cell');
      return agg==='mean'?ok('wa','means with 95% interval','Kruskal–Wallis',{q:{fn:'compare',what:m,by:B.by}}):ok('catagg',agg==='sum'?'total per group':'median per group','Kruskal–Wallis')}
    if(tb==='number')return ok('wa','scatter, one point per post','Pearson and Spearman correlation',{q:{fn:'relate',what:m,by:B.by,split:B.split},note:'Two numbers are not summarised: each post is a point.'})}
  if(tm==='category'){
    if(tb==='time')return ok('wa','share of each value over time','change in share',{q:{fn:'compose',what:m,by:WA_TIME}});
    if(tb==='category')return ok('wa','100% stacked bars','χ² and Cramér’s V',{q:{fn:'compose',what:m,by:B.by}});
    if(tb==='number')return ok('wa','histogram','median and quartiles',{q:{fn:'distribute',what:B.by,split:m}})}
  return no('This combination is not available yet.')}
function baSentenceText(B){const es=insEs(),L=baVarLabel,tm=baT(B.m);
  if(tm==='number'&&baT(B.by)==='number'){const s2=L(B.m)+' '+tx('against')+' '+L(B.by)+(B.split?', '+tx('coloured by')+' '+L(B.split):'')+(B.only&&B.only.col&&B.only.val!==''?', '+tx('only')+' '+L(B.only.col)+' = '+B.only.val:'');return s2.charAt(0).toUpperCase()+s2.slice(1)}
  let s=tm==='count'?tx('Posts'):tm==='category'?tx('% of posts by')+' '+L(B.m):tx(BA_AGG.find(a=>a[0]===B.agg)[1])+' '+tx('of')+' '+L(B.m);
  s+=' '+tx('by')+' '+(B.by===WA_TIME?(B.bin==='auto'?tx('date'):tx(B.bin)):L(B.by))+(B.by2?' × '+L(B.by2):'');
  if(B.split)s+=', '+tx('split by')+' '+L(B.split);if(B.only&&B.only.col&&B.only.val!=='')s+=', '+tx('only')+' '+L(B.only.col)+' = '+B.only.val;
  return s.charAt(0).toUpperCase()+s.slice(1)}
/* draw one sentence into P.out */
function baDraw(P,B){const plan=baPlan(B);if(!plan.ok){noData(P,tx(plan.msg));return plan}
  const keep=S.idx,rows=waRows({only:B.only});if(!rows.length){noData(P,tx('No posts match Only.'));return plan}
  const L=baVarLabel,title=baSentenceText(B),n0=P.cards.length;
  S.idx=rows;try{
    if(B.view==='posts'){baPosts(P,B);return plan}
    switch(plan.kind){
      case'wa':waDraw(P,{...plan.q,bin:B.bin,only:{}},waPlan(plan.q));break;
      case'series':/* per-post summaries of small groups jump from bin to bin: a 3-bin rolling mean when split */
        cardTimeSeries(P,{bin:B.bin,kind:'line',stack:false,share:false,split:B.split||'',topK:B.split?6:8,roll:B.split&&B.agg!=='sum'?3:1,cum:false,log:false,dual:false,series:[{col:B.m,how:B.agg}]},{title,height:340,...(B.split?{splitLabel:L(B.split)}:{labels:[tx(BA_AGG.find(a=>a[0]===B.agg)[1])+' — '+L(B.m)]})});break;
      case'heat':{const cd=B.by2||B.split;cardHeat(P,{rd:B.by,cd,val:baT(B.m)==='count'?'(rows)':B.m,how:baT(B.m)==='count'?'count':B.agg,norm:'none'},{title,height:Math.min(620,Math.max(300,waGroups(B.by,S.idx,40).G*26+90))});break}
      case'catagg':{const g=waGroups(B.by,S.idx,25),v=numArr(B.m),gArr=new Int32Array(S.T.n).fill(-1);for(let k=0;k<g.rows.length;k++)if(g.gid[k]>=0)gArr[g.rows[k]]=g.gid[k];
        let kw=null;try{kw=kruskal(v,gArr,g.G)}catch(e){}
        const c=cardCategory(P,{col:B.by,title:L(B.by),metric:B.m,how:B.agg,topK:25,minRows:1,asc:false,orient:'h'},B.by[0]==='@'?g:null,{span:2,height:Math.max(300,Math.min(25,g.G)*22+90)});
        if(c&&c.subEl&&kw&&kw.p===kw.p)c.subEl.textContent+=` · Kruskal–Wallis H=${kw.H.toFixed(1)}, p=${kw.p<1e-4?kw.p.toExponential(1):kw.p.toFixed(4)}`+waShown(g);break}}
    /* the first card carries the sentence as its title, unless the researcher renamed it */
    const mine=P.cards.slice(n0),c0=mine[0];if(mine.length===1&&c0&&c0.titleEl&&!CARD_TITLES.has(cardTitleKey(P,c0.autoTitle))){c0.title=title;c0.titleEl.textContent=title}
    if(B.view==='table')baAsTable(P);
    baClickable(P,B);
  }finally{S.idx=keep}
  return plan}
/* the posts behind the sentence: distinctive words per group when grouped by a category, else the posts */
function baPosts(P,B){const tb=baT(B.by);
  if(S.M.text&&tb==='category'&&B.by[0]!=='@'){const q={fn:'read',what:S.M.text,by:B.by};waDraw(P,q,waPlan(q));return}
  const m=baT(B.m)==='number'?B.m:'@new';const c=cardTopPosts(P,{by:m,n:20,desc:true});if(!c&&!P.cards.length)noData(P,tx('This file has no text column.'))}
/* each chart card shown as its numbers */
function baAsTable(P){for(const c of P.cards){if(!c.data||!c.data.headers)continue;
  const tb=h('table',{class:'ba-table'},h('thead',{},h('tr',{},c.data.headers.map(x=>h('th',{},String(x))))),
    h('tbody',{},c.data.rows.slice(0,400).map(r=>h('tr',{},r.map(v=>h('td',{},typeof v==='number'?fmt(v):String(v??'')))))));
  if(c.wrap)c.wrap.replaceWith(h('div',{class:'ba-tablewrap'},tb));}}
/* a click on a bar picks that group: read its posts, or keep it as a filter */
function baClickable(P,B){const col=baT(B.by)==='category'&&B.by[0]!=='@'?B.by:baT(B.split)==='category'?B.split:null;if(!col)return;
  const c=colObj(col);if(!c||!c.raw)return;const vals=[...new Set(Array.from(S.idx,r=>String(c.raw[r])))];
  for(const ch of P.charts){if(!ch||!ch.config||ch.config.type!=='bar')continue;
    ch.options.onHover=(e,els)=>{e.native&&e.native.target&&(e.native.target.style.cursor=els.length?'pointer':'default')};
    ch.options.onClick=(e,els)=>{if(!els.length)return;let lab=String(ch.data.labels[els[0].index]).replace(/\s*\(n=[\d,.\s]+\)$/,'');
      let v=vals.find(x=>x===lab)||vals.find(x=>lab.endsWith('…')&&x.startsWith(lab.slice(0,-1)));
      if(v==null&&ch.data.datasets.length>1&&col===B.split){const ds=ch.data.datasets[els[0].datasetIndex];v=vals.find(x=>x===String(ds.label))}
      if(v==null)return;BQ.sel={col,val:v};const def=panelById('sentence');baCtl(def.P)}}}

/* ---------- step 2: Variables, organised by the post ontology ---------- */
const BA_STATUS={detected:'detected',file:'from the file',derived:'derived',dictionary:'dictionary',model:'model',human:'coded file',registry:'registry',missing:'missing'};
const BA_ADD={nlp:'Text analysis',topicid:'Topics',functions:'Functions',responses:'Responses',data:'Data & mapping'};
function baVarsPanel(P){const es=insEs(),prof=baProfile(),rx=baReactions();
  const row=(name,col,status,type,act)=>h('tr',{class:status==='missing'?'ba-miss':''},
    h('td',{},h('b',{},name)),h('td',{class:'mono'},col||'—'),
    h('td',{},h('span',{class:'ba-st ba-st-'+(status==='missing'?'miss':status==='file'?'file':'add')},tx(BA_STATUS[status]||status))),
    h('td',{class:'sub'},type||''),h('td',{},act||''));
  const goAnalyse=col=>h('button',{class:'mini',onclick:()=>{BQ.m=baT(col)==='number'||baT(col)==='category'?col:WA_POSTS;if(BQ.m===WA_POSTS)BQ.by=col;BQ.view='chart';activate('sentence')}},tx('analyse')+' →');
  const groups=BA_GROUPS.filter(g=>g[0]!=='other'&&g[0]!=='created');
  for(const[gid,glabel]of groups){const trs=[];
    if(gid==='reactions'){
      if(!rx.length)trs.push(h('tr',{},h('td',{colspan:5,class:'sub'},tx('No reaction column recognised in this file.'))));
      for(const r of rx)trs.push(row(onName(r.kind),r.col,'file',tx(r.kind.interaction_type)+(r.kind.reaction_valence?' · '+tx(r.kind.reaction_valence):''),goAnalyse(r.col)))}
    for(const p of prof.filter(x=>x.slot.group===gid)){const s=p.slot;
      const act=p.status==='missing'?(s.add_via&&panelById(s.add_via)?h('button',{class:'mini ba-add',onclick:()=>activate(s.add_via)},'+ '+tx(BA_ADD[s.add_via]||s.add_via)):null)
        :p.col?goAnalyse(p.col):h('span',{class:'sub'},p.value||'');
      trs.push(row(onName(s),p.col||(p.value?'':null),p.status,p.col?tx(waType(p.col)||''):'',act))}
    if(!trs.length)continue;
    P.out.append(h('div',{class:'card span2 ba-group'},h('h3',{},tx(glabel)),
      gid==='content'&&S.postTypeInfo?h('div',{class:'sub'},baTypeNote()):null,
      gid==='reactions'?h('div',{class:'sub'},tx('Every kind of audience act is a separate amount: reactions, amplification, conversation and saves are never shares of one whole.')):null,
      h('table',{class:'ba-vt'},h('thead',{},h('tr',{},[tx('attribute'),tx('column'),tx('source'),tx('type'),tx('what to do')].map((x,i)=>h('th',i===4?{class:'sr-only'}:{},x)))),h('tbody',{},trs))))}
  /* columns the ontology does not name */
  const named=new Set([...prof.map(p=>p.col),...rx.map(r=>r.col)].filter(Boolean));
  const rest=S.T.cols.filter(c=>!c.derived&&!c.user&&!named.has(c.name)&&waType(c.name)&&waType(c.name)!=='text');
  if(rest.length)P.out.append(h('div',{class:'card span2 ba-group'},h('h3',{},tx('Other columns')),h('div',{class:'sub'},tx('In the file but not named by the post ontology. They can still be used in a sentence.')),
    h('div',{class:'ba-chips'},rest.map(c=>h('span',{class:'ba-chip'},c.name,h('small',{},' '+tx(waType(c.name))))))));
  P.out.append(baNewVarCard(P));
  P.out.append(h('div',{class:'card span2'},h('h3',{},tx('Export')),
    h('div',{class:'sub'},tx('Every column — from the file, derived and created here — as CSV; or the posts as JSON-LD records of the Datalaya ontology (PostProfile, v0.6), with the column each attribute came from.')),
    h('div',{class:'ctlbar'},h('button',{class:'btn',onclick:()=>baExportCsv(false)},'⤓ '+tx('Dataset as CSV (filtered rows)')),h('button',{class:'btn',onclick:()=>baExportCsv(true)},'⤓ '+tx('Dataset as CSV (all rows)')),h('button',{class:'btn',onclick:baExportJsonLd},'⤓ '+tx('Posts as JSON-LD')),
      h('button',{class:'btn ba-next',onclick:()=>activate('sentence')},tx('Next: Explore')+' →'))))}
function baTypeNote(){const i=S.postTypeInfo,es=insEs(),c=colObj(S.M.D&&S.M.D.ptype),cnt=new Map();if(c)for(const r of S.idx){const v=c.raw[r];cnt.set(v,(cnt.get(v)||0)+1)}
  const dist=[...cnt.entries()].sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${tx(k)} ${(100*v/Math.max(1,S.idx.length)).toFixed(0)}%`).join(' · ');
  const how=i.column?(es?`Tipo de post leído de «${i.column}»`:`Post type read from “${i.column}”`):i.def?(es?`Tipo de post por defecto de la plataforma: ${tx(postTypeName(i.def))}`:`Post type: the platform’s default, ${postTypeName(i.def)}`)
    :(es?'Sin columna de tipo: solo texto, o enlace cuando el texto lleva una URL':'No type column: text only, or link when the text carries a URL');
  const unk=i.unknown.length?(es?' · valores sin regla: ':' · values with no rule: ')+i.unknown.map(u=>u[0]).join(', '):'';
  return how+(dist?' — '+dist:'')+unk}
/* JSON-LD in the shape of the ontology (v0.6): one atl:PostProfile per row, its IRI by the ontology's rule
   https://w3id.org/datalaya/id/<platform>/post/<native id> (or <file>-row<n> when the file has no id column),
   counts as count, net_count or ratio as the reaction kind's measure type says, kinds and platform as IRIs. */
function baExportJsonLd(){const prof=baProfile(),rx=baReactions(),plat=S.platform||'generic',n0=Math.min(S.idx.length,50000);
  const val=(col,r)=>{const c=colObj(col);if(!c)return null;if(c.ts){const t=c.ts[r];return t===t?new Date(t).toISOString():null}if(c.num){const v=c.num[r];return v===v?v:null}const v=c.raw[r];return v===''||v==null?null:v};
  const P=platformDef(plat)||{},strip=P.id_strip_prefixes||[],enc=x=>encodeURIComponent(String(x)).replace(/%3A/gi,':').replace(/%40/g,'@');
  const nid=v=>{v=String(v).trim();for(const s of strip)if(v.startsWith(s))return v.slice(s.length);return v};
  const stem=(S.fileName||'posts').replace(/\.[a-z0-9]+$/i,'').replace(/[^A-Za-z0-9._-]+/g,'_'),seen=new Map(),graph=[];let dup=0;
  for(let k=0;k<n0;k++){const r=S.idx[k],o={'@type':'atl:PostProfile',platform:'atl:platform/'+plat};
    for(const p of prof){if(p.slot.id==='platform')continue;if(p.col){const v=val(p.col,r);if(v!=null)o[p.slot.id]=v}}
    const native=o.id!=null?nid(o.id):null;o['@id']='atlid:'+plat+'/post/'+(native!=null?enc(native):enc(stem)+'-row'+r);delete o.id;
    if(native!=null)o.native_id=native;
    if(seen.has(o['@id'])){dup++;continue}seen.set(o['@id'],1);
    const rs=[];for(const x of rx){const v=val(x.col,r);if(v==null)continue;const mt=x.kind.measure_type||'count',e={reaction_kind:'atl:reaction/'+x.kind.id,native_name:x.col};
      if(mt==='ratio'){if(v<0||v>1)continue;e.ratio=v}else if(mt==='net_count')e.net_count=Math.round(v);else{if(v<0||v!==Math.floor(v))continue;e.count=v}rs.push(e)}
    if(rs.length)o.reactions=rs;graph.push(o)}
  const doc={'@context':{atl:'https://w3id.org/datalaya/ontology/',atlid:'https://w3id.org/datalaya/id/',schema:'http://schema.org/','@vocab':'https://w3id.org/datalaya/ontology/',
      posted_at:{'@id':'schema:datePublished','@type':'http://www.w3.org/2001/XMLSchema#dateTime'},text:'schema:text',url:{'@id':'schema:url','@type':'@id'},
      platform:{'@type':'@id'},reaction_kind:{'@type':'@id'}},
    'atl:ontologyVersion':ONTO.version,'atl:source':S.fileName||'','atl:rowsMergedAsDuplicates':dup,
    ...(colObj(S.M.time)&&colObj(S.M.time).zoned===false?{'atl:timeZoneAssumed':'UTC (the file’s times carry no zone; they are exported as written)'}:{}),
    'atl:provenance':prof.filter(p=>p.col).map(p=>({attribute:p.slot.id,column:p.col,method:p.status})),'@graph':graph};
  downloadBlob(stem+'_posts.jsonld',new Blob([JSON.stringify(doc,null,1)],{type:'application/ld+json'}))}

/* ---------- new variables: formula, bins, keywords, recode ----------
   A new variable is added to the dataset as if it had come in the file (so filters, the sentence,
   every tab and the CSV export see it) and remembers its recipe, which goes into the CSV's
   companion note and the methods paragraph. */
const BA_NEW={kind:'formula',name:'',expr:'',src:'',cuts:'quartiles',text:'',rules:'',recode:'',msg:''};
S.userVars=S.userVars||[];
function baNumNames(){return S.T.cols.filter(c=>c.num&&!c.ts).map(c=>c.name)}
/* a formula over columns: [Column name] or a bare name, + - * / ^ ( ), numbers, and a few functions.
   It is tokenised against that whitelist and only then compiled, so nothing else can run. */
const BA_FN={log:'Math.log',log10:'Math.log10',log1p:'Math.log1p',sqrt:'Math.sqrt',abs:'Math.abs',round:'Math.round',min:'Math.min',max:'Math.max',exp:'Math.exp'};
function baCompile(expr){const cols=[],names=baNumNames(),src=String(expr);let out='',i=0;
  const colIx=n=>{let k=cols.indexOf(n);if(k<0){cols.push(n);k=cols.length-1}return `c${k}[r]`};
  while(i<src.length){const ch=src[i];
    if(/\s/.test(ch)){i++;continue}
    if(ch==='['){/* the longest column name that fits, so a name may itself hold brackets: [likes [total]] */
      const n=names.filter(x=>src.startsWith('['+x+']',i)).sort((a,b)=>b.length-a.length)[0];
      if(n==null){const j=src.indexOf(']',i);throw new Error(j<0?'Unclosed [':`No numeric column “${src.slice(i+1,j)}”`)}
      out+=colIx(n);i+=n.length+2;continue}
    if(/[0-9.]/.test(ch)){const m=/^[0-9]*\.?[0-9]+(e[+-]?[0-9]+)?/i.exec(src.slice(i));if(!m)throw new Error('Bad number');out+=m[0];i+=m[0].length;continue}
    if(/[A-Za-z_]/.test(ch)){const m=/^[A-Za-z_][A-Za-z0-9_.]*/.exec(src.slice(i))[0];i+=m.length;
      if(BA_FN[m]){out+=BA_FN[m];continue}if(names.includes(m)){out+=colIx(m);continue}throw new Error(`Unknown name “${m}” (write column names in [brackets])`)}
    if('+-*/(),'.includes(ch)){out+=ch;i++;continue}
    if(ch==='^'){out+='**';i++;continue}
    throw new Error(`Character “${ch}” is not allowed`)}
  if(!cols.length)throw new Error('The formula uses no column');
  let f;try{f=new Function(...cols.map((_,k)=>'c'+k),'r','return ('+out+');')}
  catch(e){throw new Error(insEs()?'La fórmula está incompleta o mal escrita: revisa los paréntesis y los operadores.':'The formula is incomplete or malformed: check the brackets and the operators.')}
  return{cols,run:r=>{const v=f(...cols.map(n=>numArr(n)),r);return typeof v==='number'&&isFinite(v)?v:NaN}}}
function baMakeVar(o){const T=S.T,n=T.n,es=insEs();let name=(o.name||'').trim();
  if(!name)throw new Error(es?'Ponle un nombre.':'Give it a name.');if(T.byName.has(name))throw new Error(es?`Ya hay una variable «${name}».`:`There is already a variable called “${name}”.`);
  const raw=new Array(n);let recipe='';
  if(o.kind==='formula'){const f=baCompile(o.expr);for(let r=0;r<n;r++){const v=f.run(r);raw[r]=v===v?String(+v.toPrecision(12)):''}recipe=`formula: ${o.expr}`}
  else if(o.kind==='bins'){const a=numArr(o.src);if(!a)throw new Error(es?'Elige una columna numérica.':'Choose a numeric column.');
    let cuts;const v=[];for(let r=0;r<n;r++)if(a[r]===a[r])v.push(a[r]);v.sort((x,y)=>x-y);
    if(!v.length)throw new Error(es?'Esta columna no tiene números.':'This column has no numbers.');const q=p=>v[Math.min(v.length-1,Math.floor(p*v.length))];
    if(o.cuts==='terciles')cuts=[q(1/3),q(2/3)];else if(o.cuts==='quartiles')cuts=[q(.25),q(.5),q(.75)];else if(o.cuts==='median')cuts=[q(.5)];
    else cuts=String(o.cuts).split(/[,;\s]+/).map(Number).filter(x=>isFinite(x)).sort((x,y)=>x-y);
    cuts=[...new Set(cuts)];if(!cuts.length)throw new Error(es?'Sin puntos de corte.':'No cut points.');
    /* no thousands separator in the labels: the filter reads commas as “or” */
    const fp=x=>String(+(+x).toPrecision(6)),lab=k=>k===0?`< ${fp(cuts[0])}`:k===cuts.length?`≥ ${fp(cuts[k-1])}`:`${fp(cuts[k-1])} – ${fp(cuts[k])}`,pad=k=>String(k+1)+' · ';
    const used=new Set();for(let r=0;r<n;r++){const x=a[r];if(x!==x){raw[r]='';continue}let k=0;while(k<cuts.length&&x>=cuts[k])k++;raw[r]=pad(k)+lab(k);used.add(k)}
    if(used.size<2)throw new Error(es?'Todos los valores caen en un solo grupo (¿columna constante?): elige otros puntos de corte.':'Every value falls in one group (a constant column?): choose other cut points.');recipe=`bins of ${o.src}: ${o.cuts==='custom'?cuts.join(', '):o.cuts} (${cuts.map(fmt).join(', ')})`}
  else if(o.kind==='keywords'){const tc=o.text||S.M.text;const t=tc&&colObj(tc);if(!t||!t.raw)throw new Error(es?'Elige una columna de texto.':'Choose a text column.');
    const rules=String(o.rules).split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{const k=l.indexOf(':');if(k<1)throw new Error((es?'Cada línea: etiqueta: palabra, palabra — falla en ':'Each line: label: word, word — fails at ')+`“${l}”`);
      const ws=l.slice(k+1).split(',').map(w=>deacc(w.trim().toLowerCase())).filter(w=>w.replace(/\*/g,'').length>0);
      if(!ws.length)throw new Error((insEs()?'Sin palabras para la etiqueta ':'No words for the label ')+`“${l.slice(0,k).trim()}”`);return{label:l.slice(0,k).trim(),re:new RegExp('(^|[^\\p{L}\\p{N}])('+ws.map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\\\*/g,'\\p{L}*')).join('|')+')(?![\\p{L}\\p{N}])','u')}});
    if(!rules.length)throw new Error(es?'Escribe al menos una regla.':'Write at least one rule.');
    const other=es?'ninguna':'none';for(let r=0;r<n;r++){const x=deacc(String(t.raw[r]||'').toLowerCase());const m=rules.find(R=>R.re.test(x));raw[r]=m?m.label:other}
    recipe=`keywords in ${tc}: `+String(o.rules).split('\n').filter(l=>l.trim()).join(' | ')}
  else if(o.kind==='recode'){const c=colObj(o.src);if(!c||!c.raw)throw new Error(es?'Elige una categoría.':'Choose a category.');
    const map=new Map();for(const l of String(o.recode).split('\n')){const k=l.indexOf('=');if(k<1)continue;for(const from of l.slice(0,k).split(','))map.set(from.trim().toLowerCase(),l.slice(k+1).trim())}
    if(!map.size)throw new Error(es?'Escribe al menos una línea «valor = nuevo valor».':'Write at least one line “value = new value”.');
    for(let r=0;r<n;r++){const v=String(c.raw[r]);const m=map.get(v.trim().toLowerCase());raw[r]=m!=null?m:(o.keep?v:(es?'otro':'other'))}recipe=`recode of ${o.src}: `+[...map.entries()].map(([a,b])=>a+'→'+b).join(', ')}
  const c=buildColumn(name,raw,n);c.user=true;c.desc=recipe;T.cols.push(c);T.byName.set(name,c);
  S.userVars.push({name,kind:o.kind,recipe,opts:{...o,name}});(S.prov||(S.prov={}))[name]={source:'derived',method:'derived',agent:'researcher',version:recipe};
  BA_CAT=null;finalize(true);return c}
function baNewVarCard(P){const o=BA_NEW,es=insEs(),upd=()=>{P.dirty=true;rerender(P)};
  const nums=baNumNames(),cats=S.T.cols.filter(c=>c.raw&&!c.num&&(c.type==='category'||c.type==='list')&&c.nuniq>1).map(c=>c.name),texts=S.T.cols.filter(c=>c.type==='text').map(c=>c.name);
  const kinds=[['formula','formula'],['bins','number → groups'],['keywords','text → label by keywords'],['recode','recode a category']];
  const ta=(v,on,rows,ph)=>{const t=h('textarea',{rows:rows||4,placeholder:ph||'',spellcheck:'false',class:'ba-ta'});t.value=v||'';t.oninput=()=>on(t.value);return t};
  let body;
  if(o.kind==='formula')body=[h('div',{class:'sub'},tx('Columns in [brackets]; + − × ÷ ^ ( ) and log, log1p, sqrt, abs, round, min, max. Example:')+' ',h('code',{},nums.length>1?`([${nums[1]}] + 1) / ([${nums[0]}] + 1)`:'log1p([engagement])')),
    ta(o.expr,v=>{o.expr=v},2,'log1p([engagement])'),h('div',{class:'ba-chips'},nums.slice(0,40).map(n=>h('button',{class:'ba-chip',onclick:()=>{o.expr=(o.expr||'')+`[${n}]`;upd()}},n)))];
  else if(o.kind==='bins')body=[h('div',{class:'ctlbar'},selectCtl(tx('number'),nums,o.src||nums[0],v=>{o.src=v}),
      selectCtl(tx('groups'),[['median',tx('2 · at the median')],['terciles',tx('3 · terciles')],['quartiles',tx('4 · quartiles')],['custom',tx('my own cut points')]],o.cuts,v=>{o.cuts=v;upd()}),
      o.cuts==='custom'||/^[\d.,;\s-]+$/.test(o.cuts)?textCtl(tx('cut points'),/^[\d.,;\s-]+$/.test(o.cuts)?o.cuts:'',`0, 100, 1000`,v=>{o.cuts=v||'custom'},180):null)];
  else if(o.kind==='keywords')body=[h('div',{class:'ctlbar'},selectCtl(tx('text'),texts,o.text||S.M.text||texts[0],v=>{o.text=v})),
    h('div',{class:'sub'},tx('One line per label: label: word, word. The first label that matches wins; * at the end of a word matches any ending.')),
    ta(o.rules,v=>{o.rules=v},5,es?'vivienda: alquiler, vivienda*, desahucio*\nclima: clima*, emisiones, calor':'housing: rent, housing, evict*\nclimate: climate, emissions, heatwave')];
  else body=[h('div',{class:'ctlbar'},selectCtl(tx('category'),cats,o.src||cats[0],v=>{o.src=v;upd()}),checkCtl(tx('keep values not listed'),o.keep!==false,v=>{o.keep=v})),
    h('div',{class:'sub'},tx('One line per new value: old value, old value = new value.')),
    ta(o.recode,v=>{o.recode=v},5,(()=>{const c=colObj(o.src||cats[0]);if(!c)return'';const u=[...new Set(c.raw.slice(0,2000))].filter(Boolean).slice(0,3);return u.length>1?`${u[0]}, ${u[1]} = ${es?'grupo A':'group A'}`:''})())];
  const made=S.userVars.length?h('div',{class:'sub',style:'margin-top:.5rem'},h('b',{},tx('Created')+': '),S.userVars.map(v=>v.name+' ('+v.recipe+')').join(' · ')):null;
  return h('div',{class:'card span2'},h('h3',{},tx('New variable')),
    h('div',{class:'sub'},tx('Added to the dataset: it appears in every list, in the filters and in the CSV export.')),
    h('div',{class:'ba-line',style:'margin:.6rem 0'},kinds.map(([k,l])=>h('button',{class:'ba-view'+(o.kind===k?' on':''),onclick:()=>{o.kind=k;o.msg='';upd()}},tx(l)))),
    ...body,
    h('div',{class:'ctlbar'},textCtl(tx('name'),o.name,es?'nombre_de_la_variable':'variable_name',v=>{o.name=v},200),
      h('button',{class:'btn ba-next',onclick:()=>{try{if(o.kind==='bins'&&!o.src)o.src=nums[0];if(o.kind==='recode'&&!o.src)o.src=cats[0];
        const c=baMakeVar(o);o.msg=(es?'Añadida: ':'Added: ')+c.name+' ('+tx(waType(c.name)||'')+')';o.name='';activate('vars')}catch(e){o.msg='⚠ '+e.message;upd()}}},'＋ '+tx('Add to the dataset')),
      o.msg?h('span',{class:o.msg[0]==='⚠'?'ba-warn':'sub'},o.msg):null),made)}
/* the dataset as CSV: the rows after the filters, every column — from the file, derived, added */
function baExportCsv(all){const T=S.T,rows=all?Array.from({length:T.n},(_,i)=>i):Array.from(S.idx);
  const cols=T.cols.filter(c=>!(c.derived&&/^(alr|clr)_/.test(c.name)));
  const val=(c,r)=>{if(c.ts)return tsOut(c,c.ts[r]);if(c.derived&&c.num){const v=c.num[r];return v===v?+v.toPrecision(10):''}return c.raw?c.raw[r]??'':c.num?(c.num[r]===c.num[r]?c.num[r]:''):''};
  downloadCsv((S.fileName||'data').replace(/\.[a-z0-9]+$/i,'')+(all?'_all':'_filtered')+'_variables',cols.map(c=>c.name),rows.map(r=>cols.map(c=>val(c,r))))}

/* ---------- step 3: Analyse, the sentence ---------- */
function baSuggestions(){const D=S.M.D||{},M=S.M,out=[],add=(label,b)=>out.push([label,b]),T=!!S.TT,rx=baReactions();
  if(T)add('Posts over time',{m:WA_POSTS,by:WA_TIME});
  if(D.ptype)add('Posts by post type',{m:WA_POSTS,by:D.ptype});
  if(D.eng&&D.ptype)add('Engagement by post type',{m:D.eng,agg:'mean',by:D.ptype});
  if(D.eng&&M.author)add('Engagement by account',{m:D.eng,agg:'mean',by:M.author});
  if(M.author&&D.ptype)add('Post types by account',{m:D.ptype,by:M.author});
  if(D.eng&&M.author&&T)add('Engagement over time by account',{m:D.eng,agg:'mean',by:WA_TIME,split:M.author});
  const ang=rx.find(r=>r.kind.id==='angry');if(ang&&M.author)add('Angry reactions by account',{m:ang.col,agg:'mean',by:M.author});
  const cm=rx.find(r=>r.kind.id==='comment');if(cm&&T)add('Comments over time',{m:cm.col,agg:'sum',by:WA_TIME});
  if(D.over&&D.ptype)add('What works: over-performance by post type',{m:D.over,agg:'mean',by:D.ptype});
  const sent=S.T.byName.has('sentiment_score')?'sentiment_score':null;if(sent&&D.topic)add('Sentiment by topic',{m:sent,agg:'mean',by:D.topic});
  if(T)add('When they post (weekday)',{m:WA_POSTS,by:'@weekday'});
  if(D.len&&D.eng)add('Engagement and text length',{m:D.eng,by:D.len});
  return out}
function baChip(opts,val,on,cls){const sel=h('select',{class:'ba-sel '+(cls||''),onchange:()=>on(sel.value)},opts);sel.value=val;return sel}
function baVarOpts(filter,withNone,withPosts){const cat=baCatalog().filter(filter),es=insEs(),o=[];
  if(withNone)o.push(h('option',{value:''},'—'));if(withPosts)o.push(h('option',{value:WA_POSTS},tx('posts')));
  for(const[g,gl]of BA_GROUPS){const vs=cat.filter(v=>v.group===g);if(!vs.length)continue;
    o.push(h('optgroup',{label:tx(gl)},vs.map(v=>h('option',{value:v.name},v.label+(v.label!==v.raw&&v.raw[0]!=='@'?'  ('+v.raw+')':'')))))}
  return o}
function baCtl(P){const B=P.q||BQ,es=insEs(),sugOf=P.sug||baSuggestions,upd=()=>{B.sel=null;baCtl(P);rerender(P)};P.ctl.innerHTML='';
  const tm=baT(B.m),okBy=v=>v.type!=='text'||tm==='count',isCat=v=>v.type==='category';
  const words=[];
  words.push(h('span',{class:'ba-w'},tx('Show')));
  if(tm==='number')words.push(baChip(BA_AGG.map(([v,l])=>h('option',{value:v},tx(l))),B.agg,v=>{B.agg=v;upd()}),h('span',{class:'ba-w'},tx('of')));
  if(tm==='category')words.push(h('span',{class:'ba-w'},tx('% of posts by')));
  words.push(baChip(baVarOpts(v=>v.type==='number'||v.type==='category',false,true),B.m,v=>{B.m=v;if(B.by===v)B.by=S.TT?WA_TIME:'';upd()},'ba-main'));
  words.push(h('span',{class:'ba-w'},tx('by')));
  words.push(baChip(baVarOpts(v=>okBy(v)&&v.name!==B.m),B.by,v=>{B.by=v;if(baT(v)!=='category')B.by2='';upd()},'ba-main'));
  if(B.by===WA_TIME)words.push(baChip(BINS.map(b=>h('option',{value:b},b==='auto'?tx('auto'):tx(b))),B.bin,v=>{B.bin=v;upd()}));
  if(baT(B.by)==='category')words.push(h('span',{class:'ba-w ba-q'},'×'),baChip(baVarOpts(v=>isCat(v)&&v.name!==B.by,true),B.by2,v=>{B.by2=v;upd()}));
  const line2=[h('span',{class:'ba-w'},tx('split by')),baChip(baVarOpts(v=>isCat(v)&&v.name[0]!=='@'&&v.name!==B.by,true),B.split,v=>{B.split=v;upd()}),
    h('span',{class:'ba-w'},tx('only'))];
  const oc=B.only.col,ocol=oc&&colObj(oc);
  line2.push(baChip(baVarOpts(v=>isCat(v)&&v.name[0]!=='@',true),oc,v=>{B.only={col:v,val:''};upd()}));
  if(ocol&&ocol.raw){const cnt=new Map();for(const r of S.idx){const x=String(ocol.raw[r]);cnt.set(x,(cnt.get(x)||0)+1)}
    const vals=[...cnt.entries()].sort((a,b)=>b[1]-a[1]).slice(0,300);
    line2.push(h('span',{class:'ba-w'},'='),baChip([h('option',{value:''},'—'),...vals.map(([x,n])=>h('option',{value:x},`${trunc(x,40)} (${n})`))],B.only.val,v=>{B.only.val=v;upd()}))}
  const plan=baPlan(B);
  const views=[['chart','chart'],['table','table'],['posts','posts']].map(([v,l])=>h('button',{class:'ba-view'+(B.view===v?' on':''),onclick:()=>{B.view=v;upd()}},tx(l)));
  const selBar=B.sel?h('div',{class:'ba-selbar'},h('b',{},baVarLabel(B.sel.col)+' = '+B.sel.val),
    h('button',{class:'mini',onclick:()=>{B.prev=JSON.parse(JSON.stringify({...B,sel:null,prev:null}));B.only={col:B.sel.col,val:B.sel.val};B.view='posts';upd()}},tx('read its posts')),
    h('button',{class:'mini',onclick:()=>{B.prev=JSON.parse(JSON.stringify({...B,sel:null,prev:null}));B.only={col:B.sel.col,val:B.sel.val};if(B.split===B.sel.col)B.split='';if(B.by===B.sel.col&&B.by2)B.by=B.by2,B.by2='';upd()}},tx('keep as filter')),
    h('button',{class:'mini',onclick:()=>{B.sel=null;baCtl(P)}},'✕')):null;
  P.ctl.append(h('div',{class:'ba-sent'},h('div',{class:'ba-line'},words),h('div',{class:'ba-line'},line2),
    h('div',{class:'ba-plan'},plan.ok?[h('b',{},tx('Datalaya draws')+': '),tx(plan.draw),' · ',h('b',{},tx('and computes')+': '),tx(plan.stat),plan.note?h('span',{class:'sub'},' — '+tx(plan.note)):null]:h('span',{class:'ba-warn'},tx(plan.msg))),
    h('div',{class:'ba-line'},h('span',{class:'ba-w sub'},tx('View')),views,
      B.prev?h('button',{class:'mini',onclick:()=>{const p=B.prev;Object.assign(B,p,{prev:null,sel:null});upd()}},'← '+tx('back')):null,
      h('span',{style:'flex:1'}),
      null),
    selBar,
    h('div',{class:'ba-sug'},h('span',{class:'ba-w sub'},tx('Suggestions')),sugOf().map(([l,b])=>h('button',{class:'mini',onclick:()=>{Object.assign(B,{m:WA_POSTS,agg:'mean',by:'',by2:'',split:'',only:{col:'',val:''},view:'chart',prev:null},b);upd()}},tx(l))))))}

/* ---------- README: the guide, in the top navigation ---------- */
const BA_README={
en:[
 ['h','What Datalaya is'],
 ['p','A single HTML file that analyses social-media exports on your own computer. Nothing is uploaded: the file is read in the browser, and the app makes no network request unless you connect a local model bridge in Settings. Datalaya is built on the WAtalaya function engine and the Datalaya ontology v0.6; the version and build date are beside the name at the top of the page.'],
 ['h','How it works'],
 ['p','Delimiter, header row and column types (time, number, category, text, list, emoji-reactions) are inferred from the column names and contents; the platform is recognised from the column names alone, so a file saved without a header row is read as a generic table — the roles are still found from the values. You can correct every guess on the Data & mapping tab (under Analyse): choose the platform, the time/author/text columns, which numeric columns are metrics, and override any column type.'],
 ['p','Nested JSON is flattened (user.screen_name); Telegram-style reaction arrays become emoji:count strings. Topic labels from the 21 Comparative Agendas Project major topics (names or codes, EN/ES) and the sentiment/emotion/VAD columns written by datalaya_prep.py (formerly social_sentiment_analyzer.py) are detected automatically and compared on the Sentiment × topics tab. Times are read as written in the file (UTC if a zone is given) unless you switch to local time in Settings.'],
 ['p','Private by design. Everything — parsing, statistics, the built-in sentiment/topic analysis — runs in your browser; nothing is uploaded. The only network access is the Images tab (under Classic tabs) fetching image URLs found in your data, and, only if you connect one in Settings, the local model bridge.'],
 ['p','Size. It all lives in one browser tab: comfortable to ~100k rows, sluggish beyond, with a memory-crash risk around 300–500k rows of heavy text — use Settings → Performance & sampling to analyse a random sample of a very large file. Measured in Chromium on a laptop-class machine: 300,000 posts of 25–60 words (a 122 MB CSV) load in 4–6 s; a sentence redraws in under 0.1 s; the full built-in text analysis takes 30–35 s and the tab then uses about 1 GB of memory.'],
 ['h','The four steps'],
 ['ol',['Filter — dates, text search and column conditions. Every later step uses only the rows that pass.',
        'Variables — what the file says about each post, organised by the post ontology; create new variables; export the dataset.',
        'Analyse — Explore (ask a question as a sentence), Text analysis, Sentiment, Topics, Sentiment × topics, Functions, Word & phrase clouds, Responses and Data & mapping.',
        'Relate — Compare (the same sentence, pointed at how two things line up), Correlations (every pair of numeric variables, the scatter-plot matrix, the strongest associations) and Regression (what predicts a chosen outcome, several variables at once).']],
 ['p','“Load another file” in the header loads a new export. The earlier tabs (Overview, Engagement, Network…) remain under “Classic tabs”. This guide is always one click away: “? README”, next to Settings.'],
 ['h','Explore: a question is a sentence'],
 ['p','Show [summary] of [measure] by [variable] · split by [category] · only [category = value]. Only the first two pieces are required. The chart and the statistic follow from the types of the variables:'],
 ['t',[['The sentence','Draws','Computes'],
   ['posts by date','activity over time','peak and trend'],['posts by category','bars, most frequent first','share of posts'],
   ['posts by number','histogram (log axis if skewed)','median and quartiles'],['mean of a number by category','means with 95% interval','Kruskal–Wallis'],
   ['median or total of a number by category','bars per group','Kruskal–Wallis'],['a number by date','line (one per group if split)','trend from start to end'],
   ['posts by category, split by another','100% stacked bars','χ² and Cramér’s V'],['% of posts by a category','composition, by group or over time','χ² or change in share'],
   ['a number by two categories (×)','heatmap','value per cell'],['a number against a number','scatter, one point per post','Pearson and Spearman']]],
 ['ul',['Views: chart, table (the numbers behind the chart) or posts (the posts themselves; distinctive words per group when grouped by a category).',
        'Click a bar to pick its group: read its posts or keep it as a filter; “back” returns to the previous sentence.',
        'Suggestions fill the sentence with common questions. Click any chart title to rename it. “↻ Refresh charts” redraws the tab.',
        'Proportions only where the whole is fixed: “% of posts”. Reactions, shares and comments are amounts and are compared as amounts.']],
 ['h','Variables and the post ontology'],
 ['p','Each post is described in seven groups — identity, content, reactions, performance, meaning, actor, responses. Each attribute says where it comes from: from the file (with its column), derived (computed by the app), added by an analysis (dictionary, model, coded file, registry), or missing, with a button to the analysis that adds it.'],
 ['ul',['Post type (text only, photo, album, video, short video, live, link, poll…) is read from the platform’s type column, its flag columns and its default; a link in a text-only post makes it a link post where the platform rule says so.',
        'Reaction kinds are recognised one by one (like, love, care, haha, wow, sad, angry, upvote, repost, quote, forward, comment, save, view…), each with its interaction type and valence.',
        'Links, identifiers and near-unique labels are left out of the lists, because they group nothing; so are numbers that never vary.']],
 ['p','New variable — four kinds, added to the dataset as if they came in the file:'],
 ['ul',['Formula: columns in [brackets], + − × ÷ ^ ( ), log, log1p, sqrt, abs, round, min, max. Example: ([Sad]+[Angry]) / ([Likes]+1).',
        'Number → groups: at the median, terciles, quartiles, or your own cut points (0, 100, 1000).',
        'Text → label by keywords: one line per label, “label: word, word*”; the first label that matches wins.',
        'Recode a category: one line per new value, “old, old = new”.']],
 ['p','Export: the dataset as CSV (filtered or all rows; every column from the file, derived and created), or the posts as JSON-LD records of the ontology (PostProfile) with the column each attribute came from. Cells that would start a spreadsheet formula are neutralised.'],
 ['h','Reading the statistics'],
 ['ul',['Differences between groups are tested (Kruskal–Wallis for numbers, χ² with Cramér’s V for categories). When p ≥ 0.05 the finding says the difference is within chance; a Cramér’s V below 0.1 is called weak.',
        'Trends compare the average of the first and the last fifth of the period.',
        'All results are associations within this export, not causal effects nor population estimates. Engagement depends on audience size and platform: use over-performance or engagement percentile to compare accounts of different size.']],
 ['h','Local AI (Settings → bridge)'],
 ['p','Run datalaya_bridge.py from the lab package and, for language models, Ollama (ollama pull llama3.1). In Settings enter http://127.0.0.1:8000 and test the connection. Then: Functions → “Classify with a model”, Text analysis → “Analyse with a model” (transformer sentiment and emotion), and findings rewritten by the local model. Only the columns a script declares are sent; a non-local address asks for consent every time; post text is never written to the bridge’s logs.'],
 ['h','Reports'],
 ['p','“PDF report” in the header renders every tab, lets you untick cards and prints with a cover and the methods paragraph. “Analysis spec (JSON)” records the file, mapping, filters and settings so the analysis can be repeated.'],
 ['h','Formats and platforms'],
 ['p','CSV, TSV, JSON, JSONL/NDJSON from Twitter/X, Reddit, YouTube, Instagram, TikTok, Facebook, Telegram, WhatsApp channels, Mastodon and Bluesky, or any table with a date, a text and an account column. The platform and the role of each column are detected and can be corrected in the summary bar.'],
 ['h','Known limits of this prototype'],
 ['ul',['Clicking to pick a group works on bar charts, not yet on time lines.',
        'Post types and created-variable recipes keep their English names inside the data.',
        'Original / reply / repost is filled only when the export carries reply or repost columns.',
        'The ontology v0.6 is built in; WAtalaya still embeds v0.4.']],
 ['h','What Datalaya does not do, and what is yours to answer for'],
 ['p','No warranty. Datalaya is published under the EUPL-1.2, which, like every free-software licence, provides it as it is, with no warranty and no liability. It has been tested hard, and it will still be wrong somewhere. Check any number before you publish it: every chart exports the rows it was drawn from, and the analysis spec repeats the whole analysis.'],
 ['p','Labels are estimates, not facts. Sentiment, emotion, topic and function come from word lists and rules, or from a local model if you connect one. They mistake irony, sarcasm, quotation and insider slang; they are weaker on short posts, on mixed languages and on anything other than English and Spanish; and a dictionary built for one corpus travels badly to another. Treat them as measurements with a method attached: say in your write-up how they were produced, and hand-code a sample to see how far they agree before you rest an argument on them.'],
 ['p','The numbers describe one file. A platform export is not a random sample of anything: it is what one tool could collect on one day under one set of rules. Counts of reactions and views are produced by ranking systems that change without notice and differ between platforms, so a difference between accounts or periods can come from the platform rather than from the public. A test here tells you about these rows, nothing more, and a correlation is not a cause.'],
 ['p','The duties stay with you. Nothing is uploaded, but reading the file does not make you its author: the lawful basis, the ethics approval, data minimisation, how long you keep it and the terms you accepted when you collected it remain your responsibility, and more so for posts by people who are not public figures. Private groups and messages need the consent of their members. The data-protection note shipped with the release is written for an ethics committee and says what is processed and where.'],
 ['p','Two things reach the network. Both only at your request: showing images fetches them from the platform that hosts them, which tells that platform someone is looking, though no address of yours is sent with the request. The bridge sends the text of the posts you choose to the address you set in Settings, which the page will only accept on this machine. Nothing else can leave: the page declares a policy that forbids every other connection.'],
 ['p','This is not advice. It is not legal, ethical or statistical advice, and no substitute for a statistician or a data-protection officer. A file from someone else is untrusted input: Datalaya treats it as text and never as code, escapes spreadsheet formulas on export and refuses any address in a file that is not an ordinary web link, but open files you have reason to trust and keep your browser current.'],
 ['h','Licence and how to cite'],
 ['p','Datalaya is free software under the EUPL-1.2, the European Union Public Licence: use it, change it and pass it on, keeping the same licence and the credit. The ontology is CC BY 4.0. Chart.js, the only bundled library, is MIT. If Datalaya contributed to a publication, cite the version and the build date shown beside the name above, or copy the methods paragraph from Settings, which names them for you.']],
es:[
 ['h','Qué es Datalaya'],
 ['p','Un único archivo HTML que analiza exportaciones de redes sociales en tu propio ordenador. No se sube nada: el archivo se lee en el navegador y la aplicación no hace ninguna petición de red salvo que conectes en Ajustes un puente con un modelo local. Datalaya está construido sobre el motor de funciones de WAtalaya y la ontología de Datalaya v0.6; la versión y la fecha de compilación están junto al nombre, arriba.'],
 ['h','Cómo funciona'],
 ['p','El delimitador, la fila de cabecera y el tipo de cada columna (tiempo, número, categoría, texto, lista, reacciones con emoji) se deducen de los nombres y del contenido de las columnas; la plataforma se reconoce solo por los nombres, así que un archivo guardado sin fila de cabecera se lee como tabla genérica — los papeles se siguen deduciendo de los valores. Puedes corregir cada deducción en la pestaña Datos y mapeo (dentro de Analizar): elegir la plataforma, las columnas de tiempo, autor y texto, qué columnas numéricas son métricas, y cambiar el tipo de cualquier columna.'],
 ['p','El JSON anidado se aplana (user.screen_name); las listas de reacciones al estilo de Telegram se convierten en cadenas emoji:recuento. Las etiquetas de tema de los 21 temas principales del Comparative Agendas Project (nombres o códigos, en inglés o español) y las columnas de sentimiento, emoción y VAD que escribe datalaya_prep.py (antes social_sentiment_analyzer.py) se detectan solas y se comparan en la pestaña Sentimiento × temas. Las horas se leen tal como están en el archivo (UTC si indican zona) salvo que en Ajustes elijas la hora local.'],
 ['p','Privado por diseño. Todo —la lectura del archivo, la estadística, el análisis de sentimiento y temas integrado— se hace en tu navegador; no se sube nada. El único acceso a la red es la pestaña Imágenes (en Pestañas clásicas), que descarga las URL de imágenes que haya en tus datos, y, solo si lo conectas en Ajustes, el puente con el modelo local.'],
 ['p','Tamaño. Todo vive en una pestaña del navegador: va cómodo hasta unas 100.000 filas, lento por encima, y con riesgo de quedarse sin memoria hacia las 300.000–500.000 filas de texto largo. Para un archivo muy grande, usa Ajustes → Rendimiento y muestreo para analizar una muestra aleatoria. Medido en Chromium en un equipo de tipo portátil: 300.000 posts de 25 a 60 palabras (un CSV de 122 MB) se cargan en 4–6 s; una frase se vuelve a dibujar en menos de 0,1 s; el análisis de texto integrado completo tarda 30–35 s y la pestaña pasa a usar alrededor de 1 GB de memoria.'],
 ['h','Los cuatro pasos'],
 ['ol',['Filtrar — fechas, búsqueda en el texto y condiciones sobre columnas. Todos los pasos siguientes usan solo las filas que pasan.',
        'Variables — lo que el archivo dice de cada post, ordenado según la ontología del post; crear variables nuevas; exportar el conjunto de datos.',
        'Analizar — Explorar (hacer una pregunta en forma de frase), Análisis de texto, Sentimiento, Temas, Sentimiento × temas, Funciones, Nubes de palabras y frases, Respuestas y Datos y mapeo.',
        'Relacionar — Comparar (la misma frase, dirigida a cómo se relacionan dos cosas), Correlaciones (todos los pares de variables numéricas, la matriz de dispersión, las asociaciones más fuertes) y Regresión (qué predice un resultado elegido, con varias variables a la vez).']],
 ['p','«Cargar otro archivo», en la cabecera, carga una exportación nueva. Las pestañas de antes (Resumen, Interacción, Red…) siguen en «Pestañas clásicas». Esta guía está siempre a un clic: «? Léeme», junto a Ajustes.'],
 ['h','Explorar: una pregunta es una frase'],
 ['p','Mostrar [resumen] de [medida] según [variable] · separado por [categoría] · solo [categoría = valor]. Solo las dos primeras piezas son obligatorias. El gráfico y la prueba salen del tipo de las variables:'],
 ['t',[['La frase','Dibuja','Calcula'],
   ['posts según fecha','actividad en el tiempo','pico y tendencia'],['posts según categoría','barras, de más a menos','proporción de posts'],
   ['posts según número','histograma (logarítmico si está sesgado)','mediana y cuartiles'],['media de un número según categoría','medias con intervalo del 95 %','Kruskal–Wallis'],
   ['mediana o total de un número según categoría','barras por grupo','Kruskal–Wallis'],['un número según fecha','línea (una por grupo si se separa)','tendencia del principio al final'],
   ['posts según categoría, separado por otra','barras apiladas al 100 %','χ² y V de Cramér'],['% de posts por una categoría','composición, por grupo o en el tiempo','χ² o cambio de proporción'],
   ['un número según dos categorías (×)','mapa de calor','valor por celda'],['un número frente a otro número','dispersión, un punto por post','Pearson y Spearman']]],
 ['ul',['Vistas: gráfico, tabla (los números del gráfico) o posts (los propios posts; palabras distintivas por grupo cuando se agrupa por una categoría).',
        'Pulsa una barra para elegir su grupo: leer sus posts o usarlo como filtro; «volver» recupera la frase anterior.',
        'Las sugerencias rellenan la frase con preguntas habituales. Pulsa el título de un gráfico para cambiarlo. «↻ Actualizar gráficos» vuelve a dibujar la pestaña.',
        'Proporciones solo donde el total es fijo: «% de posts». Reacciones, compartidos y comentarios son cantidades y se comparan como cantidades.']],
 ['h','Variables y la ontología del post'],
 ['p','Cada post se describe en siete grupos: identidad, contenido, reacciones, rendimiento, significado, actor y respuestas. Cada atributo dice de dónde sale: del archivo (con su columna), derivado (calculado por la aplicación), añadido por un análisis (diccionario, modelo, archivo codificado, registro) o falta, con un botón al análisis que lo añade.'],
 ['ul',['El tipo de post (solo texto, foto, álbum, vídeo, vídeo corto, directo, enlace, encuesta…) se lee de la columna de tipo de la plataforma, de sus columnas de marca y de su valor por defecto; un enlace en un post de solo texto lo convierte en enlace cuando la regla de la plataforma lo dice.',
        'Las reacciones se reconocen una a una (me gusta, me encanta, me importa, me divierte, me asombra, me entristece, me enoja, voto a favor, republicación, cita, reenvío, comentario, guardado, visualización…), cada una con su tipo de interacción y su valencia.',
        'Los enlaces, los identificadores y las etiquetas casi únicas quedan fuera de las listas, porque no agrupan nada; también los números que nunca varían.']],
 ['p','Nueva variable — cuatro tipos, que se añaden al conjunto de datos como si vinieran en el archivo:'],
 ['ul',['Fórmula: columnas entre [corchetes], + − × ÷ ^ ( ), log, log1p, sqrt, abs, round, min, max. Ejemplo: ([Sad]+[Angry]) / ([Likes]+1).',
        'Número → grupos: en la mediana, terciles, cuartiles o tus propios puntos de corte (0, 100, 1000).',
        'Texto → etiqueta por palabras clave: una línea por etiqueta, «etiqueta: palabra, palabra*»; gana la primera que coincide.',
        'Recodificar una categoría: una línea por valor nuevo, «antiguo, antiguo = nuevo».']],
 ['p','Exportar: el conjunto de datos en CSV (filas filtradas o todas; todas las columnas del archivo, derivadas y creadas) o los posts como registros JSON-LD de la ontología (PostProfile), con la columna de la que sale cada atributo. Las celdas que empezarían una fórmula de hoja de cálculo se neutralizan.'],
 ['h','Cómo leer la estadística'],
 ['ul',['Las diferencias entre grupos se contrastan (Kruskal–Wallis para números, χ² con V de Cramér para categorías). Si p ≥ 0,05 el hallazgo dice que la diferencia cabe dentro del azar; una V de Cramér menor que 0,1 se llama débil.',
        'Las tendencias comparan la media de la primera y la última quinta parte del periodo.',
        'Todos los resultados son asociaciones dentro de esta exportación, no efectos causales ni estimaciones de población. La interacción depende del tamaño de la audiencia y de la plataforma: usa el sobrerrendimiento o el percentil de interacción para comparar cuentas de distinto tamaño.']],
 ['h','IA local (Ajustes → puente)'],
 ['p','Ejecuta datalaya_bridge.py del paquete del laboratorio y, para los modelos de lenguaje, Ollama (ollama pull llama3.1). En Ajustes escribe http://127.0.0.1:8000 y prueba la conexión. Después: Funciones → «Clasificar con un modelo», Análisis de texto → «Analizar con un modelo» (sentimiento y emoción con transformers) y hallazgos redactados por el modelo local. Solo se envían las columnas que declara cada script; una dirección que no es local pide consentimiento cada vez; el texto de los posts nunca se escribe en los registros del puente.'],
 ['h','Informes'],
 ['p','«Informe PDF», en la cabecera, dibuja todas las pestañas, deja desmarcar tarjetas e imprime con portada y párrafo de métodos. «Especificación del análisis (JSON)» guarda el archivo, el mapeo, los filtros y los ajustes para poder repetir el análisis.'],
 ['h','Formatos y plataformas'],
 ['p','CSV, TSV, JSON, JSONL/NDJSON de Twitter/X, Reddit, YouTube, Instagram, TikTok, Facebook, Telegram, canales de WhatsApp, Mastodon y Bluesky, o cualquier tabla con una fecha, un texto y una cuenta. La plataforma y el papel de cada columna se detectan y se pueden corregir en la barra de resumen.'],
 ['h','Límites conocidos del prototipo'],
 ['ul',['Pulsar para elegir un grupo funciona en los gráficos de barras, aún no en las líneas de tiempo.',
        'Los tipos de post y la receta de las variables creadas conservan sus nombres en inglés dentro de los datos.',
        'Original / respuesta / republicación solo se rellena cuando la exportación trae columnas de respuesta o republicación.',
        'La ontología v0.6 está integrada; WAtalaya sigue con la v0.4.']],
 ['h','Lo que Datalaya no hace, y de qué respondes tú'],
 ['p','Sin garantía. Datalaya se publica con licencia EUPL-1.2 que, como toda licencia de software libre, lo entrega tal cual, sin garantía ni responsabilidad. Se ha probado a fondo y aun así fallará en algún punto. Comprueba cualquier cifra antes de publicarla: cada gráfico exporta las filas con las que se dibujó y la especificación de análisis repite el análisis entero.'],
 ['p','Las etiquetas son estimaciones. No son hechos: sentimiento, emoción, tema y función salen de listas de palabras y reglas, o de un modelo local si conectas uno. Confunden la ironía, el sarcasmo, la cita y la jerga; funcionan peor en publicaciones cortas, en textos con varias lenguas y en idiomas distintos del inglés y el español; y un diccionario hecho para un corpus viaja mal a otro. Trátalas como medidas con un método detrás: explica en tu texto cómo se produjeron y codifica a mano una muestra para ver cuánto coinciden antes de apoyar un argumento en ellas.'],
 ['p','Los números describen un archivo. Una exportación de plataforma no es una muestra aleatoria de nada: es lo que una herramienta pudo recoger un día con unas reglas concretas. Los recuentos de reacciones y visualizaciones los produce un sistema de recomendación que cambia sin avisar y que difiere entre plataformas, así que una diferencia entre cuentas o entre periodos puede venir de la plataforma y no del público. Una prueba aquí habla de estas filas y de nada más, y una correlación no es una causa.'],
 ['p','Los deberes siguen siendo tuyos. No se sube nada, pero leer el archivo no te convierte en su autor: la base jurídica, la aprobación ética, la minimización, el tiempo que los conservas y las condiciones que aceptaste al recogerlos siguen siendo tu responsabilidad, y más aún con publicaciones de personas que no son figuras públicas. Los grupos y mensajes privados necesitan el consentimiento de sus miembros. La nota de protección de datos que acompaña a la publicación está escrita para un comité de ética y dice qué se trata y dónde.'],
 ['p','Dos cosas salen a la red. Solo si tú lo pides: mostrar imágenes las descarga de la plataforma que las aloja, lo que le indica que alguien está mirando, aunque no se envía ninguna dirección tuya con la petición. El puente manda el texto de las publicaciones que elijas a la dirección que configures en Ajustes, que la página solo acepta si está en este mismo ordenador. Nada más puede salir: la página declara una política que prohíbe cualquier otra conexión.'],
 ['p','Esto no es asesoramiento. Ni jurídico, ni ético, ni estadístico, y no sustituye a un estadístico ni a un delegado de protección de datos. Un archivo ajeno es entrada no confiable: Datalaya lo trata como texto y nunca como código, neutraliza las fórmulas de hoja de cálculo al exportar y rechaza cualquier dirección de un archivo que no sea un enlace web corriente, pero abre archivos de los que te fíes y mantén el navegador al día.'],
 ['h','Licencia y cómo citar'],
 ['p','Datalaya es software libre con licencia EUPL-1.2, la Licencia Pública de la Unión Europea: puedes usarla, modificarla y redistribuirla manteniendo la misma licencia y la atribución. La ontología es CC BY 4.0. Chart.js, la única biblioteca incluida, es MIT. Si Datalaya ha contribuido a una publicación, cita la versión y la fecha de compilación que aparecen junto al nombre, o copia el párrafo de métodos de Ajustes, que ya las incluye.']]};
function baReadme(P){const L=BA_README[insEs()?'es':'en'];const box=h('div',{class:'card span2 ba-readme','data-notr':'1'});
  box.append(h('h3',{},'README · Datalaya '+APP_VERSION));
  for(const[k,v]of L){if(k==='h')box.append(h('h4',{},v));else if(k==='p'){const m=/^([^.:]{2,32}\.)\s/.exec(v);box.append(m?h('p',{},h('b',{},m[1]),' '+v.slice(m[1].length+1)):h('p',{},v))}
    else if(k==='ul'||k==='ol')box.append(h(k,{},v.map(x=>h('li',{},x))));
    else if(k==='t')box.append(h('table',{class:'ba-vt'},h('thead',{},h('tr',{},v[0].map(x=>h('th',{},x)))),h('tbody',{},v.slice(1).map(r=>h('tr',{},r.map(x=>h('td',{},x)))))))}
  P.out.append(box)}

/* ---------- panels ---------- */
PANELS.push({id:'vars',label:'Variables',build(P){},render(P){baVarsPanel(P)}});
PANELS.push({id:'readme',label:'README',build(P){},render(P){baReadme(P)}});
PANELS.push({id:'sentence',label:'Explore',build(P){P.q=BQ;baDefaults();baCtl(P)},render(P){P.q=BQ;baDefaults();if(BQ.file!==S.fileName)baCtl(P);baDraw(P,BQ)}});

/* ---------- Relate › Compare: the same sentence, pointed at relationships ----------
   Explore asks what a measure looks like; Compare asks how two things line up — one measure across
   accounts, two measures against each other, a measure across accounts split by topic. It keeps its
   own question so moving between the two steps does not overwrite either. */
const RQ={m:WA_POSTS,agg:'mean',by:'',by2:'',split:'',only:{col:'',val:''},bin:'auto',view:'chart',file:null,sel:null,prev:null};
function rqDefaults(){if(RQ.file===S.fileName)return;const D=S.M.D||{},M=S.M;
  Object.assign(RQ,{m:D.eng||M.metrics[0]||WA_POSTS,agg:'mean',by:M.author||D.ptype||'',by2:'',split:'',only:{col:'',val:''},bin:'auto',view:'chart',file:S.fileName,sel:null,prev:null})}
/* suggestions here always relate one thing to another, and lead with the account */
function relSuggestions(){const D=S.M.D||{},M=S.M,out=[],add=(l,b)=>out.push([l,b]),rx=baReactions(),has=n=>n&&colObj(n);
  const A=M.author,T=!!S.TT,sent=S.T.byName.has('sentiment_score')?'sentiment_score':null,dom=(S.affect&&S.affect.domEmo)||null;
  const views=(M.views&&M.views[0])||rx.find(r=>r.kind.interaction_type==='exposure');
  if(views&&A)add('Views by account',{m:views.col||views,agg:'mean',by:A});
  if(dom&&A)add('Dominant emotion by account',{m:dom,by:A});
  if(D.eng&&A)add('Engagement by account',{m:D.eng,agg:'mean',by:A});
  if(D.over&&A)add('Over-performance by account',{m:D.over,agg:'mean',by:A});
  if(sent&&A)add('Sentiment by account',{m:sent,agg:'mean',by:A});
  if(D.topic&&A)add('Topics by account',{m:D.topic,by:A});
  if(D.ptype&&A)add('Post types by account',{m:D.ptype,by:A});
  if(D.eng&&D.topic)add('Engagement by topic',{m:D.eng,agg:'mean',by:D.topic});
  if(sent&&D.topic)add('Sentiment by topic',{m:sent,agg:'mean',by:D.topic});
  if(D.eng&&D.len)add('Engagement against text length',{m:D.eng,agg:'mean',by:D.len});
  if(D.eng&&A&&D.ptype)add('Engagement by account × post type',{m:D.eng,agg:'mean',by:A,by2:D.ptype});
  if(D.eng&&A&&T)add('Engagement over time by account',{m:D.eng,agg:'mean',by:WA_TIME,split:A});
  const ang=rx.find(r=>r.kind.id==='angry');if(ang&&A)add('Angry reactions by account',{m:ang.col,agg:'mean',by:A});
  const cm=rx.find(r=>r.kind.id==='comment');if(cm&&A)add('Comments per post by account',{m:cm.col,agg:'mean',by:A});
  if(has('author_posts')&&D.eng)add('Engagement against how much the account posts',{m:D.eng,agg:'mean',by:'author_posts'});
  return out}
PANELS.push({id:'compare',label:'Compare',
  build(P){P.q=RQ;P.sug=relSuggestions;baDefaults();rqDefaults();baCtl(P)},
  render(P){P.q=RQ;P.sug=relSuggestions;baDefaults();rqDefaults();if(RQ.file!==S.fileName)baCtl(P);
    P.out.append(h('div',{class:'note',style:'grid-column:1/-1'},tx('Compare asks how two things line up: a measure across accounts, two measures against each other, one group against another. Correlations and Regression, next to this tab, test the same relationships on every numeric column at once.')));
    baDraw(P,RQ)}});
