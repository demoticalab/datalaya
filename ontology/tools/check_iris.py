#!/usr/bin/env python3
"""Every IRI the app's JSON-LD export emits must be a term the published ontology defines, or a record
identifier that follows the rule. Reads a JSON-LD file (or the ones in st/out) and checks each one."""
import json, sys, re, os
from rdflib import Graph
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
g = Graph().parse(os.path.join(H, 'publish', '0.6', 'datalaya.ttl'))
terms = {str(s) for s in set(g.subjects())} | {str(o) for o in set(g.objects()) if str(o).startswith('https://w3id.org/datalaya/ontology/')}
ONT = 'https://w3id.org/datalaya/ontology/'
ID = re.compile(r'^https://w3id\.org/datalaya/id/[a-z0-9_]+/(post|account|community|collection|corpus|run)/[^\s]+$')
VOCAB = re.compile(r'^' + re.escape(ONT) + r'(platform|reaction|measure|scheme|profile|export|linked|posttype|scale|label)/[^\s]+$')
def check(path):
    doc = json.load(open(path, encoding='utf-8'))
    ctx = doc.get('@context', {})
    pre = {k: v for k, v in ctx.items() if isinstance(v, str) and v.endswith(('/', '#'))}
    found, bad = set(), []
    def walk(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k in ('@id', '@type') or k.endswith('_kind') or k in ('platform', 'reaction_kind'):
                    for s in ([v] if isinstance(v, str) else []):
                        p, _, rest = s.partition(':')
                        iri = pre[p] + rest if p in pre else s
                        if iri.startswith('https://w3id.org/datalaya/'): found.add(iri)
                walk(v)
        elif isinstance(x, list):
            for y in x: walk(y)
    walk(doc)
    for iri in sorted(found):
        if iri in terms or VOCAB.match(iri) or ID.match(iri): continue
        bad.append(iri)
    return found, bad
tot = 0; bad_all = []
for p in sys.argv[1:]:
    f, b = check(p); tot += len(f); bad_all += b
    print(f'{os.path.basename(p)}: {len(f)} Datalaya IRIs, {len(b)} unresolvable')
    for x in b[:6]: print('   !', x)
print(f'total {tot} IRIs, {len(bad_all)} unresolvable')
sys.exit(1 if bad_all else 0)
