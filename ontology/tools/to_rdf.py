"""JSON (a Corpus, or the DatalayaData vocabulary) -> RDF, following the schema's own IRIs: class_uri,
slot_uri, prefixes. Class-ranged values are IRIs, inlined objects blank nodes, enums literals (as gen-shacl
expects), uri-ranged values IRIs. Kept small and dependency-light so the stress test can run on 300k triples."""
import json, sys, os, re
from urllib.parse import quote
from rdflib import Graph, URIRef, Literal, BNode
from rdflib.namespace import RDF, XSD
from linkml_runtime.utils.schemaview import SchemaView
HERE = os.path.dirname(os.path.abspath(__file__))
SV = SchemaView(os.path.join(HERE, '..', 'schema', 'datalaya.yaml'))
PFX = {k: v.prefix_reference for k, v in SV.all_schema(imports=True)[0].prefixes.items()}
for s in SV.all_schema(imports=True):
    for k, v in s.prefixes.items(): PFX.setdefault(k, v.prefix_reference)
ATL = PFX['atl']
DT = {'datetime': XSD.dateTime, 'float': XSD.float, 'integer': XSD.integer, 'boolean': XSD.boolean, 'date': XSD.date, 'double': XSD.double}
CLASSES = set(SV.all_classes()); ENUMS = set(SV.all_enums())
_cache = {}
def iri(c):
    c = str(c)
    if c.startswith(('http://', 'https://', 'at://')): return URIRef(c)
    p, sep, l = c.partition(':')
    if sep and p in PFX: return URIRef(PFX[p] + quote(l, safe="/:@!$&'()*+,;=-._~%"))
    return URIRef(ATL + quote(c, safe="/:@!$&'()*+,;=-._~%"))
# Vocabulary records have bare ids in datalaya_data.yaml ("twitter", "like", "purpose"). Ids are unique only
# within a type (a measure and a profile attribute are both "overperformance"; every scheme has an "other"),
# so their IRIs carry the type: <ontology>/<type>/<id>, and a label's IRI its scheme too.
VOCAB = {'Platform': 'platform/', 'ReactionKindDef': 'reaction/', 'ComparableMeasure': 'measure/', 'CodingScheme': 'scheme/',
         'ProfileSlot': 'profile/', 'ExportSchema': 'export/', 'LinkedFileSchema': 'linked/', 'PostTypeDef': 'posttype/', 'Scale': 'scale/'}
def ref(x, rng, ctx=None):
    x = str(x)
    if rng in VOCAB and ':' not in x: return URIRef(ATL + VOCAB[rng] + quote(x, safe='-._~'))
    if rng == 'CodeLabel' and ':' not in x: return URIRef(ATL + 'label/' + (ctx or '_') + '/' + quote(x, safe='-._~'))
    return iri(x)
def curi(cls):
    u = SV.get_class(cls).class_uri
    return iri(u) if u else URIRef(ATL + cls)
def slot(cls, name):
    k = (cls, name)
    if k not in _cache:
        try: s = SV.induced_slot(name, cls)
        except Exception: s = None
        if s is None: _cache[k] = None
        else:
            u = s.slot_uri
            _cache[k] = (iri(u) if u and not u.startswith('atl:') else URIRef(ATL + name), s.range, bool(s.inlined or s.inlined_as_list))
    return _cache[k]
def subclass_of_actor(obj):
    # Actor is abstract: decide Person/Organization from the fields present
    return 'Organization' if any(k in obj for k in ('org_type', 'founded_year', 'dissolved_year', 'parent_organization')) else 'Person'
def emit(g, obj, cls, ctx=None):
    if cls == 'Actor': cls = obj.get('@type') or subclass_of_actor(obj)
    node = ref(obj['id'], cls, ctx) if 'id' in obj and SV.induced_slot('id', cls) and SV.induced_slot('id', cls).identifier else BNode()
    if cls == 'CodingScheme': ctx = str(obj['id'])
    for a in [cls] + SV.class_ancestors(cls)[1:]:     # types made explicit, so shapes need no RDFS inference
        if a != cls and SV.get_class(a).mixin: continue
        g.add((node, RDF.type, curi(a)))
    for k, v in obj.items():
        if k in ('id', '@type'): continue
        s = slot(cls, k)
        if s is None: g.add((node, URIRef(ATL + k), Literal(str(v)))); continue   # unknown key: kept, so closed shapes report it
        p, rng, inl = s
        for x in (v if isinstance(v, list) else [v]):
            if isinstance(x, dict): g.add((node, p, emit(g, x, rng, ctx)))
            elif rng in CLASSES: g.add((node, p, ref(x, rng, ctx)))
            elif rng in ENUMS: g.add((node, p, Literal(str(x))))
            elif rng == 'uri': g.add((node, p, URIRef(str(x)) if re.match(r'^[a-z][a-z0-9+.-]*:', str(x)) else Literal(str(x))))   # a relative address is not an IRI
            elif rng in DT:
                if rng in ('float', 'double') and isinstance(x, (int, float)) and not isinstance(x, bool): x = float(x)
                g.add((node, p, Literal(x, datatype=DT[rng])))
            else: g.add((node, p, Literal(str(x))))
    return node
def vocab_graph(path=os.path.join(HERE, '..', 'datalaya_data.yaml')):
    import yaml
    g = Graph(); emit(g, yaml.safe_load(open(path, encoding='utf-8')), 'DatalayaData'); return g
if __name__ == '__main__':
    g = Graph(); emit(g, json.load(open(sys.argv[1], encoding='utf-8')), 'Corpus')
    if '--with-vocab' in sys.argv: g += vocab_graph()
    g.serialize(sys.argv[2], format='nt' if sys.argv[2].endswith('.nt') else 'turtle', encoding='utf-8'); print(len(g), 'triples')
