"""Make gen-owl's output OWL 2 DL as reasoners read it:
 · xsd:date is not in the OWL 2 datatype map: published as xsd:dateTime;
 · OWL 2 allows no pattern facet on xsd:dateTime: those restrictions become plain xsd:dateTime
   (the time-zone pattern is enforced by SHACL and JSON Schema);
 · gen-owl writes a float range with bounds as xsd:float ∩ (xsd:integer ≥ a) ∩ (xsd:integer ≤ b); float and integer
   value spaces are disjoint in OWL 2, so the intersection is empty and every float value makes the data inconsistent:
   the bounds are put on the range's own datatype;
 · gen-owl drops disjoint_with: the schema's disjointness is written as owl:disjointWith;
 · XSD patterns are anchored and use no ^ $; HermiT's regex engine has no \\d \\s \\S shorthands: they are spelled out."""
import sys, re
from rdflib import Graph, URIRef, BNode
from rdflib.namespace import RDF, OWL, XSD, RDFS
from rdflib.collection import Collection
g = Graph().parse(data=sys.stdin.read(), format='turtle')
for s, p, o in list(g):
    if o == XSD.date: g.remove((s, p, o)); g.add((s, p, XSD.dateTime))
    if s == XSD.date: g.remove((s, p, o)); g.add((XSD.dateTime, p, o))
def spell(rx):
    rx = rx[1:] if rx.startswith('^') else rx
    rx = rx[:-1] if rx.endswith('$') and not rx.endswith('\\$') else rx
    return rx.replace('\\d', '[0-9]').replace('[^\\s]', '[^ \\t\\n\\r]').replace('\\S', '[^ \\t\\n\\r]').replace('\\s', '[ \\t\\n\\r]')
from rdflib import Literal
for dnode in list(g.subjects(OWL.intersectionOf, None)):
    members = list(Collection(g, g.value(dnode, OWL.intersectionOf)))
    base = next((m for m in members if isinstance(m, URIRef)), None)
    if base is None: continue
    for m in members:
        if isinstance(m, BNode) and g.value(m, OWL.onDatatype) not in (None, base):
            g.set((m, OWL.onDatatype, base))
            for f in Collection(g, g.value(m, OWL.withRestrictions)):
                for fp, fo in list(g.predicate_objects(f)):
                    if isinstance(fo, Literal) and fp != XSD.pattern: g.set((f, fp, Literal(str(float(fo)) if base in (XSD.float, XSD.double, XSD.decimal) else str(fo), datatype=base)))
for r in list(g.subjects(OWL.onDatatype, None)):
    dt = g.value(r, OWL.onDatatype); lst = g.value(r, OWL.withRestrictions)
    facets = list(Collection(g, lst)) if lst else []
    if dt == XSD.dateTime:
        for s, p in list(g.subject_predicates(r)): g.remove((s, p, r)); g.add((s, p, XSD.dateTime))
        for f in facets: g.remove((f, None, None))
        g.remove((r, None, None))
        continue
    for f in facets:
        pat = g.value(f, XSD.pattern)
        if pat is not None: g.set((f, XSD.pattern, type(pat)(spell(str(pat)))))
import os
from linkml_runtime.utils.schemaview import SchemaView
sv = SchemaView(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'schema', 'datalaya.yaml'))
def cu(c): return URIRef(sv.expand_curie(sv.get_class(c).class_uri) if sv.get_class(c).class_uri else sv.expand_curie('atl:' + c))
for c in sv.all_classes():
    for d in sv.get_class(c).disjoint_with or []: g.add((cu(c), OWL.disjointWith, cu(d)))
sys.stdout.write(g.serialize(format='turtle'))
