const {JSDOM}=require('jsdom');const fs=require('fs');const {createCanvas}=require('canvas');
exports.boot=function(file){
const html=fs.readFileSync(file||'cur.html','utf8');
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',
 beforeParse(w){w.ResizeObserver=class{observe(){}disconnect(){}unobserve(){}};
  w.HTMLCanvasElement.prototype.getContext=function(t){const el=this;if(!el._c||el._c.width!==el.width||el._c.height!==el.height){el._c=createCanvas(el.width||300,el.height||150);el._x=null}
  if(!el._x){const cx=el._c.getContext(t);el._x=new Proxy(cx,{get(o,p){if(p==='canvas')return el;const v=o[p];return typeof v==='function'?v.bind(o):v},set(o,p,v){o[p]=v;return true}})}return el._x};
  w.HTMLCanvasElement.prototype.toDataURL=function(){return this._c?this._c.toDataURL():'data:,'};
  w.alert=m=>console.log('ALERT',m);w.URL.createObjectURL=()=>'blob:x';
  w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},addEventListener(){}}))}});
const w=dom.window;w.addEventListener('error',e=>console.log('ERR',e.message));return w}
