const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname);
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const pg=await b.newPage();
for(const d of ['facebook','twitter','tiktok','reddit','whatsapp','telegram','instagram','youtube','bluesky','mastodon']){
await pg.goto(`file://${ROOT}/datalaya.html`);const r=await pg.evaluate(d=>{try{App.loadDemo(d)}catch(e){return 'no demo'}
 return S.platform+' | '+S.T.cols.filter(c=>!c.derived).map(c=>c.name+(c.num?'#':'')+(c.type==='category'&&c.nuniq<12?'{'+[...new Set(c.raw.slice(0,400))].slice(0,8).join('/')+'}':'')).join(', ')},d);console.log(d,'→',r)}
await b.close()})();
