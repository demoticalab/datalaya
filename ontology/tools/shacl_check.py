"""Validate RDF with the generated shapes (pyshacl, types made explicit by to_rdf so no inference is needed) and
the cross-record rules in datalaya.rules.shacl.ttl. The rules are SHACL-SPARQL constraints; pyshacl runs them once
per focus node, which is slow on large graphs, so here each rule's SELECT is run once over the whole graph in
Oxigraph with $this left free — the same results, grouped by rule name."""
import sys, collections, os, re
from pyshacl import validate
from rdflib import Graph, Namespace
from rdflib.namespace import RDF
import pyoxigraph as ox
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SH = Namespace('http://www.w3.org/ns/shacl#')
_C = {}
def shapes():
    if not _C:
        _C['core'] = Graph().parse(os.path.join(H, 'datalaya.shacl.ttl'))
        rules = Graph().parse(os.path.join(H, 'datalaya.rules.shacl.ttl')); _C['rules'] = []
        pre = ''.join(f'PREFIX {rules.value(d, SH.prefix)}: <{rules.value(d, SH.namespace)}> ' for d in rules.objects(None, SH.declare))
        for shape in rules.subjects(RDF.type, SH.NodeShape):
            targets = list(rules.objects(shape, SH.targetClass))
            for c in rules.objects(shape, SH.sparql):
                q = str(rules.value(c, SH.select)).replace('$this', '?this')
                tgt = ' UNION '.join(f'{{ ?this a <{t}> }}' for t in targets)
                q = re.sub(r'WHERE\s*\{', 'WHERE { ' + tgt + ' ', q, count=1)
                _C['rules'].append((str(rules.value(c, SH.name)), pre + q))
    return _C
def check(g, core=True):
    C = shapes(); out = collections.Counter(); examples = {}
    if core:
        conforms, rg, txt = validate(g, shacl_graph=C['core'], inference='none', allow_warnings=True)
        if not hasattr(rg, 'subjects'): raise RuntimeError(txt)
        for r in rg.subjects(RDF.type, SH.ValidationResult):
            src = rg.value(r, SH.sourceShape); comp = str(rg.value(r, SH.sourceConstraintComponent)).rsplit('#', 1)[-1].replace('ConstraintComponent', '')
            path = C['core'].value(src, SH.path) if src is not None else None
            k = 'shape:' + ((str(path).rsplit('/', 1)[-1].rsplit('#', 1)[-1] + ':') if path else '') + comp
            out[k] += 1; examples.setdefault(k, str(rg.value(r, SH.resultMessage))[:160])
    st = ox.Store(); st.bulk_load(g.serialize(format='nt', encoding='utf-8'), format=ox.RdfFormat.N_TRIPLES)
    for name, q in C['rules']:
        n = sum(1 for _ in st.query(q))
        if n: out['rule:' + name] += n
    return (not out), out, examples
if __name__ == '__main__':
    g = Graph()
    for f in sys.argv[1:]: g.parse(f)
    ok, o, ex = check(g); print('conforms' if ok else dict(o))
    for k, v in ex.items(): print(' ', k, '→', v)
