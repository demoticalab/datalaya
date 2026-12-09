import os
ROOT = os.environ.get('DATALAYA_ROOT') or os.path.dirname(os.path.abspath(__file__))
#!/usr/bin/env python3
"""Replace the Datalaya engine block in datalaya.html with datalaya_engine.js. The block in the page runs from the
engine's first line to the first `PANELS.push({id:'overview'` that follows it."""
p=ROOT+'/datalaya.html';s=open(p,encoding='utf-8').read();e=open(ROOT+'/datalaya_engine.js',encoding='utf-8').read().rstrip('\n')+'\n'
a=s.index('/* ═══════════════════════════ Datalaya');b=s.index("PANELS.push({id:'overview'",a)
s=s[:a]+e+s[b:];open(p,'w',encoding='utf-8').write(s);print('spliced',len(e))
