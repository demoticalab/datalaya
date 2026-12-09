"""Reason over the OWL output with HermiT: the TBox alone, then the TBox with a slice of the base corpus."""
import json, sys, os, time, copy
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from rdflib import Graph
import to_rdf
H = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(H, 'out')
from owlready2 import get_ontology, sync_reasoner, default_world, World, OwlReadyInconsistentOntologyError
def reason(g, name):
    p = os.path.join(OUT, name + '.owl'); g.serialize(p, format='xml')
    w = World(); onto = w.get_ontology('file://' + p).load(); t = time.time()
    try:
        sync_reasoner(w, infer_property_values=False, debug=0); r = 'consistent'
    except OwlReadyInconsistentOntologyError as e: r = 'INCONSISTENT'
    except Exception as e: r = 'ERROR ' + str(e).splitlines()[-1][:300]
    print(f'{name}: {r} ({time.time()-t:.1f}s, {len(g)} triples, {len(list(w.classes()))} classes)')
    return r
tbox = Graph().parse(os.path.join(H, '..', 'datalaya.owl.ttl'))
reason(tbox, 'tbox')
b = json.load(open(os.path.join(OUT, 'base.json'), encoding='utf-8'))
small = {k: v for k, v in b.items() if k not in ('posts', 'annotations')}
small['posts'] = b['posts'][:60]; ids = {p['id'] for p in small['posts']}
small['posts'] = [p for p in small['posts'] if all(p.get(k) in (None, *ids) for k in ('in_reply_to', 'thread_root', 'quote_of'))]
small['annotations'] = [a for a in b['annotations'] if a['post'] in ids][:80]
g = Graph(); to_rdf.emit(g, small, 'Corpus'); g += to_rdf.vocab_graph()
from rdflib import Literal
from rdflib.namespace import XSD
for s_, p_, o_ in list(g):   # as in the published OWL: dates read as midnight UTC date-times
    if isinstance(o_, Literal) and o_.datatype == XSD.date: g.remove((s_, p_, o_)); g.add((s_, p_, Literal(str(o_) + 'T00:00:00Z', datatype=XSD.dateTime)))
reason(tbox + g, 'tbox_plus_abox')

# a deliberately contradictory ABox: one node typed as both a post and an account, with a property
# whose domain says post and whose range is a post on an account
bad = Graph(); from rdflib import URIRef
from rdflib.namespace import RDF
x = URIRef('https://w3id.org/datalaya/id/twitter/post/1')
bad.add((x, RDF.type, URIRef('http://schema.org/SocialMediaPosting'))); bad.add((x, RDF.type, URIRef('http://rdfs.org/sioc/ns#UserAccount')))
reason(tbox + bad, 'post_and_account')
