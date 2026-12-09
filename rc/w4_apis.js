const ROOT=process.env.DATALAYA_ROOT||require('path').resolve(__dirname,'..');
require('fs').mkdirSync(__dirname+'/out',{recursive:true});
/* WS4 — what the page asks of a browser. Playwright here ships Chromium only, so Firefox and WebKit are
   checked statically: every web API and CSS feature the page uses is listed against the version of each
   engine that first supported it. Anything newer than the stated baseline is reported. */
const fs=require('fs');const s=fs.readFileSync(`${ROOT}/datalaya.html`,'utf8');
const script=[...s.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).join('\n');
const css=[...s.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(x=>x[1]).join('\n');
/* first version of each engine that shipped the feature (MDN) */
const API=[
 ['structuredClone',/\bstructuredClone\(/,{chrome:98,firefox:94,safari:15.4}],
 ['Array.at',/\.at\(\s*-?\d/,{chrome:92,firefox:90,safari:15.4}],
 ['Object.hasOwn',/Object\.hasOwn\(/,{chrome:93,firefox:92,safari:15.4}],
 ['Array.findLast',/\.findLast\(/,{chrome:97,firefox:104,safari:15.4}],
 ['String.replaceAll',/\.replaceAll\(/,{chrome:85,firefox:77,safari:13.1}],
 ['Intl.ListFormat',/Intl\.ListFormat/,{chrome:72,firefox:78,safari:14.1}],
 ['requestIdleCallback',/requestIdleCallback/,{chrome:47,firefox:55,safari:'not supported (needs a fallback)'}],
 ['showSaveFilePicker',/showSaveFilePicker/,{chrome:86,firefox:'not supported',safari:'not supported'}],
 ['OffscreenCanvas',/OffscreenCanvas/,{chrome:69,firefox:105,safari:16.4}],
 ['ResizeObserver',/ResizeObserver/,{chrome:64,firefox:69,safari:13.1}],
 ['IntersectionObserver',/IntersectionObserver/,{chrome:51,firefox:55,safari:12.1}],
 ['clipboard.writeText',/clipboard\.writeText/,{chrome:66,firefox:63,safari:13.1}],
 ['BigInt',/\dn\b|BigInt\(/,{chrome:67,firefox:68,safari:14}],
 ['Promise.allSettled',/allSettled/,{chrome:76,firefox:71,safari:13}],
 ['WeakRef',/WeakRef/,{chrome:84,firefox:79,safari:14.1}],
 ['toSorted/toReversed',/\.toSorted\(|\.toReversed\(/,{chrome:110,firefox:115,safari:16}],
 ['RegExp lookbehind',/\(\?<[=!]/,{chrome:62,firefox:78,safari:16.4}],
 ['RegExp named groups',/\(\?<[A-Za-z]/,{chrome:64,firefox:78,safari:11.1}],
 ['Unicode property escapes',/\\p\{/,{chrome:64,firefox:78,safari:11.1}],
 ['Intl.Segmenter',/Intl\.Segmenter/,{chrome:87,firefox:125,safari:14.1}],
 ['dialog element',/<dialog|\.showModal\(/,{chrome:37,firefox:98,safari:15.4}],
 ['File System Access',/getFileHandle|createWritable/,{chrome:86,firefox:'not supported',safari:'not supported'}],
 ['webkitdirectory',/webkitdirectory/,{chrome:7,firefox:50,safari:11.1}],
 ['Web Worker',/new Worker\(/,{chrome:4,firefox:3.5,safari:4}],
 ['WebAssembly',/WebAssembly\./,{chrome:57,firefox:52,safari:11}],
];
const CSS=[
 ['color-mix()',/color-mix\(/,{chrome:111,firefox:113,safari:16.2}],
 [':has()',/:has\(/,{chrome:105,firefox:121,safari:15.4}],
 ['aspect-ratio',/aspect-ratio:/,{chrome:88,firefox:89,safari:15}],
 ['gap in flexbox',/gap:/,{chrome:84,firefox:63,safari:14.1}],
 ['inset',/\binset:/,{chrome:87,firefox:66,safari:14.1}],
 ['clamp()',/clamp\(/,{chrome:79,firefox:75,safari:13.1}],
 ['min()/max()',/[^a-z-](min|max)\(/,{chrome:79,firefox:75,safari:11.1}],
 ['custom properties',/var\(--/,{chrome:49,firefox:31,safari:9.1}],
 ['grid',/display:grid/,{chrome:57,firefox:52,safari:10.1}],
 ['scrollbar-width',/scrollbar-width:/,{chrome:121,firefox:64,safari:18.2}],
 ['accent-color',/accent-color:/,{chrome:93,firefox:92,safari:15.4}],
 ['text-wrap: balance',/text-wrap:\s*balance/,{chrome:114,firefox:121,safari:17.5}],
 ['@container',/@container/,{chrome:105,firefox:110,safari:16}],
 ['focus-visible',/:focus-visible/,{chrome:86,firefox:85,safari:15.4}],
 ['backdrop-filter',/backdrop-filter:/,{chrome:76,firefox:103,safari:9}],
 ['prefers-color-scheme',/prefers-color-scheme/,{chrome:76,firefox:67,safari:12.1}],
 ['pointer: coarse',/pointer:\s*coarse/,{chrome:41,firefox:64,safari:9}],
];
const BASE={chrome:111,firefox:115,safari:16.4};   // the baseline the README will state
const used=[],risky=[];
for(const [name,rx,sup] of API)if(rx.test(script))used.push([name,sup,'JS']);
for(const [name,rx,sup] of CSS)if(rx.test(css))used.push([name,sup,'CSS']);
for(const [name,sup,kind] of used){
  const bad=Object.entries(BASE).filter(([e,v])=>typeof sup[e]!=='number'||sup[e]>v);
  if(bad.length)risky.push([kind,name,bad.map(([e])=>e+': '+sup[e]).join(', ')])}
console.log(`features used: ${used.length}; above the baseline (Chrome ${BASE.chrome} / Firefox ${BASE.firefox} / Safari ${BASE.safari}): ${risky.length}`);
for(const r of risky)console.log('  !',r[0],r[1],'→',r[2]);
console.log('used:',used.map(u=>u[0]).join(', '));
fs.writeFileSync(__dirname+'/out/apis.json',JSON.stringify({baseline:BASE,used,risky},null,1));
