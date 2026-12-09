const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
/* Write a JSON-LD export of three demos, for the IRI check. */
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();
 fs.mkdirSync(`${ROOT}/ontology/st/out`,{recursive:true});
 for(const d of ['facebook','reddit','telegram']){
   const p=await b.newPage({acceptDownloads:true});
   await p.goto(`file://${ROOT}/datalaya.html`);await p.evaluate(x=>App.loadDemo(x),d);await p.waitForTimeout(700);
   const [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>baExportJsonLd())]);
   fs.copyFileSync(await dl.path(),`${ROOT}/ontology/st/out/export_`+d+'.jsonld');await p.close()}
 await b.close();console.log('exported 3 JSON-LD files')})();
