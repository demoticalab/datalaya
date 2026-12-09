import json, sys, os
sys.path.insert(0, 'tools'); sys.argv=['x']
from rdflib import Graph, Literal
from rdflib.namespace import XSD, RDF
import to_rdf
exec(open('st/owl_check.py').read().split("tbox = Graph()")[0])
tbox = Graph().parse('datalaya.owl.ttl')
def fix(g):
    for s_, p_, o_ in list(g):
        if isinstance(o_, Literal) and o_.datatype == XSD.date: g.remove((s_, p_, o_)); g.add((s_, p_, Literal(str(o_) + 'T00:00:00Z', datatype=XSD.dateTime)))
    return g
V = fix(to_rdf.vocab_graph())
import yaml
D = yaml.safe_load(open('datalaya_data.yaml'))
for k in D:
    g = Graph(); to_rdf.emit(g, {k: D[k]}, 'DatalayaData'); reason(tbox + fix(g), 'vocab_' + k)
