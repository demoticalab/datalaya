#!/usr/bin/env python3
"""Put the generated onto_data.js into the app: replaces the two generated lines, nothing else."""
import sys,os
here=os.path.dirname(os.path.abspath(__file__)); target=sys.argv[1] if len(sys.argv)>1 else os.path.join(here,'at.html')
gen={l.split('=')[0]:l for l in open(os.path.join(here,'onto_data.js'),encoding='utf-8').read().split('\n') if l.startswith('const ')}
L=open(target,encoding='utf-8').read().split('\n')
for k in ('const PLATFORMS','const ONTO'):
    ix=[i for i,l in enumerate(L) if l.startswith(k+'=')]; assert len(ix)==1,(k,len(ix)); L[ix[0]]=gen[k]
open(target,'w',encoding='utf-8').write('\n'.join(L)); print('spliced into',target)
