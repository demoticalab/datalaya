"""The ten competency questions of the v0.5 review, asked of a v0.6 knowledge graph: the converted exports
(Twitter with its comments file, Reddit, Facebook, Telegram, WhatsApp, TikTok, YouTube, Bluesky) plus the
synthetic analysis layer of make_base.py. Each question is one SPARQL query in v0.6 terms; where SPARQL 1.1
cannot do the arithmetic (median, logarithm, kappa) the query returns the rows and Python finishes the sum
the ontology's own data describes."""
import json, sys, os, time, math, statistics, collections
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
from rdflib import Graph
import pyoxigraph as ox
import to_rdf
H = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(H, 'out')
t0 = time.time()
g = Graph(); to_rdf.emit(g, json.load(open(os.path.join(OUT, 'cq.json'), encoding='utf-8')), 'Corpus'); g += to_rdf.vocab_graph()
nt = g.serialize(format='nt', encoding='utf-8')
open(os.path.join(OUT, 'cq.nt'), 'wb').write(nt)          # kept for inspection
st = ox.Store(); st.bulk_load(nt, format=ox.RdfFormat.N_TRIPLES)   # from memory: a path round trip
                                                                   # dropped triples on some builds
if len(st) != len(g):
    sys.exit('the store lost %d of the graph\'s %d triples while loading' % (len(g) - len(st), len(g)))
print(f'{len(g)} triples ({time.time()-t0:.1f}s)')
PRE = """PREFIX atl:<https://w3id.org/datalaya/ontology/> PREFIX schema:<http://schema.org/> PREFIX xsd:<http://www.w3.org/2001/XMLSchema#>
PREFIX sioc:<http://rdfs.org/sioc/ns#> PREFIX popolo:<http://www.popoloproject.com/ns#> PREFIX oa:<http://www.w3.org/ns/oa#> PREFIX dcterms:<http://purl.org/dc/terms/>
PREFIX wd:<http://www.wikidata.org/entity/> PREFIX r:<https://w3id.org/datalaya/ontology/reaction/> PREFIX m:<https://w3id.org/datalaya/ontology/measure/> """
def q(s):
    t = time.time(); rows = [[(v.value if hasattr(v, 'value') else str(v)) if v is not None else None for v in r] for r in st.query(PRE + s)]
    return rows, time.time() - t
# engagement of a post, as the measure 'engagement' defines it: every act, never exposure or audience, own counts only
ENG = """{ SELECT ?p (SUM(?n) AS ?eng) WHERE { ?p atl:observations ?o . ?o atl:count ?n ; atl:interaction_type ?it ; atl:reaction_kind ?k .
  FILTER(?it IN ("reaction","amplification","conversation","save") && ?k != r:total_reactions)
  FILTER NOT EXISTS { ?o atl:counted_on "original_post" } } GROUP BY ?p }"""
R = {}
def show(k, verdict, rows, t, note=''):
    R[k] = {'verdict': verdict, 'rows': len(rows), 'sample': rows[:4], 'seconds': round(t, 2), 'note': note}
    print(f'\n{k}  [{verdict}]  {len(rows)} rows, {t:.2f}s  {note}')
    for r in rows[:4]: print('   ', r)

# CQ1 — engagement against the account's own baseline, as BaselineSpec says
spec, t1 = q("""SELECT ?stat ?scope ?w ?log WHERE { m:overperformance atl:baseline ?b . ?b atl:statistic ?stat ; atl:baseline_scope ?scope ; atl:shrinkage_weight ?w ; atl:log_scale ?log }""")
rows, t2 = q(f"""SELECT ?p ?a ?eng WHERE {{ ?p atl:account ?a . {ENG} FILTER NOT EXISTS {{ ?p atl:in_reply_to ?x }} }}""")
if not spec:
    d = lambda s: [list(r) for r in st.query(PRE + s)][:6]
    sys.exit('CQ1: the store answers nothing for m:overperformance atl:baseline.\n'
             '  graph %d triples, store %d\n'
             '  any atl:baseline: %r\n'
             '  predicates of m:overperformance: %r\n'
             '  measures the store knows: %r'
             % (len(g), len(st),
                d('SELECT ?s ?o WHERE { ?s atl:baseline ?o }'),
                d('SELECT ?p ?o WHERE { m:overperformance ?p ?o }'),
                d('SELECT DISTINCT ?s WHERE { ?s a atl:ComparableMeasure }')))
stat, scope, w, log = spec[0]; w = float(w); f = (lambda x: math.log1p(x)) if log in ('true', True) else (lambda x: x)
by = collections.defaultdict(list)
for p, a, e in rows: by[a].append((p, float(e)))
ds = statistics.median(f(e) for _, e in sum(by.values(), [])); out = []
for a, ps in by.items():
    vals = [f(e) for _, e in ps]; n = len(vals); base = (statistics.median(vals) * n + ds * w) / (n + w)
    base_raw = math.expm1(base) if log in ('true', True) else base
    for p, e in ps: out.append((round(math.log2((e + 1) / (base_raw + 1)), 2), p, a, int(e)))
out.sort(reverse=True)
show('CQ1 over-performance against own baseline', 'yes', out, t1 + t2, f'spec read from the data: {stat} over {scope}, log={log}, shrinkage {w}; SPARQL has no median or log, Python applies the spec')

# CQ2 — reactions by kind and valence per platform
rows, t = q("""SELECT ?pl ?k ?val (SUM(?n) AS ?total) WHERE { ?p atl:platform ?pl ; atl:observations ?o . ?o atl:reaction_kind ?k ; atl:count ?n ; atl:interaction_type "reaction" .
  OPTIONAL { ?k atl:reaction_valence ?v0 } BIND(COALESCE(?v0, "none") AS ?val) } GROUP BY ?pl ?k ?val ORDER BY ?pl DESC(?total)""")
show('CQ2 reactions by kind and valence per platform', 'yes', rows, t, 'emoji reactions are kinds of their own (emoji_1f44d…)')

# CQ3 — posts by format and topic per month
rows, t = q("""SELECT ?month ?type ?topic (COUNT(DISTINCT ?p) AS ?n) WHERE { ?p schema:datePublished ?d ; atl:post_type ?type . ?a a oa:Annotation ; atl:post ?p ; atl:dimension "topic" ; atl:label ?topic .
  BIND(SUBSTR(STR(?d), 1, 7) AS ?month) } GROUP BY ?month ?type ?topic ORDER BY ?month DESC(?n)""")
show('CQ3 posts by format and topic over time', 'yes', rows, t)

# CQ4 — posts about an event, and how they did
rows, t = q(f"""SELECT ?p ?a ?d ?eng ?who WHERE {{ ?ann atl:post ?p ; atl:dimension "event" ; atl:about_event wd:Q5000 ; atl:provenance ?pv . ?pv atl:agent ?who .
  ?p atl:account ?a ; schema:datePublished ?d . OPTIONAL {{ {ENG} }} }} ORDER BY DESC(?eng)""")
show('CQ4 posts about an event', 'yes', rows, t, 'post→event is an annotation (about_event), so who decided it is recorded')

# CQ5 — who quotes or reposts whom, and whose counts are whose
rows, t = q("""SELECT ?kind ?from ?to (COUNT(*) AS ?n) (SUM(?own) AS ?own_counts) (SUM(?orig) AS ?counts_of_original) WHERE {
  { ?p atl:quote_of ?o BIND("quote" AS ?kind) } UNION { ?p atl:repost_of ?o BIND("repost" AS ?kind) }
  ?p atl:account ?from . ?o atl:account ?to .
  OPTIONAL { SELECT ?p (SUM(IF(EXISTS { ?ob atl:counted_on "original_post" }, 0, ?c)) AS ?own) (SUM(IF(EXISTS { ?ob atl:counted_on "original_post" }, ?c, 0)) AS ?orig)
             WHERE { ?p atl:observations ?ob . ?ob atl:count ?c } GROUP BY ?p } } GROUP BY ?kind ?from ?to ORDER BY DESC(?n)""")
show('CQ5 who quotes or reposts whom, and whose counts are whose', 'yes', rows, t, 'counted_on keeps a repost from claiming the original\'s numbers')

# CQ6 — the full thread of a post, in one hop, and how the comments' tone compares with the post's
rows, t = q("""SELECT ?root (COUNT(DISTINCT ?c) AS ?comments) (SUM(IF(EXISTS { ?c atl:in_reply_to ?root }, 0, 1)) AS ?nested)
  (AVG(?cs) AS ?comment_tone) (SAMPLE(?ps) AS ?post_tone) WHERE { ?c atl:thread_root ?root .
  OPTIONAL { ?ca atl:post ?c ; atl:dimension "sentiment" ; atl:score ?cs } OPTIONAL { ?pa atl:post ?root ; atl:dimension "sentiment" ; atl:score ?ps } }
  GROUP BY ?root ORDER BY DESC(?comments)""")
orph, t2 = q("""SELECT (COUNT(*) AS ?n) WHERE { ?c atl:link_status "orphan" }""")
show('CQ6 full reply thread of a post', 'yes', rows, t + t2, f'thread_root reaches nested replies in one step; {orph[0][0]} orphan comment(s) kept and flagged')

# CQ7 — agreement between two coders
rows, t = q("""SELECT ?p ?la ?lb WHERE { ?a atl:post ?p ; atl:coding_run <https://w3id.org/datalaya/id/run/purpose-model> ; atl:label ?la .
  ?b atl:post ?p ; atl:coding_run <https://w3id.org/datalaya/id/run/purpose-coder-b> ; atl:label ?lb }""")
n = len(rows); po = sum(a == b for _, a, b in rows) / n
ca = collections.Counter(a for _, a, _ in rows); cb = collections.Counter(b for _, _, b in rows)
pe = sum(ca[k] * cb[k] for k in set(ca) | set(cb)) / n / n; kappa = (po - pe) / (1 - pe)
show('CQ7 agreement between two coders', 'yes', [(n, round(po, 3), round(kappa, 3))], t, 'pairs, percent agreement, Cohen\'s kappa (kappa in Python)')

# CQ8 — an account's handle at a date, and accounts that changed handle
rows, t = q("""SELECT ?a ?h ?from ?to WHERE { ?a atl:names ?n . ?n atl:handle ?h ; atl:valid_from ?from . OPTIONAL { ?n atl:valid_to ?to }
  FILTER(?from <= "2025-06-01T00:00:00Z"^^xsd:dateTime && (!BOUND(?to) || ?to >= "2025-06-01T00:00:00Z"^^xsd:dateTime)) }""")
show('CQ8 an account\'s name on a given date', 'yes', rows, t, 'AccountName periods; the converter also writes one when an account id appears under two handles')

# CQ9 — engagement relative to the audience at the time of the post
rows, t = q(f"""SELECT ?p ?eng ?aud (1000 * ?eng / ?aud AS ?per_1k) WHERE {{ ?acc atl:audience ?ao . ?ao atl:observed_with ?p ; atl:count ?aud . FILTER(?aud > 0) {ENG} }} ORDER BY DESC(?per_1k)""")
show('CQ9 engagement per 1,000 followers at the time', 'yes', rows, t, 'followers per post kept as AudienceObservation tied to the post')

# CQ10 — what access terms cover data from private spaces
rows, t = q("""SELECT ?c ?type ?basis ?ethics ?until (COUNT(?p) AS ?posts) WHERE { ?c atl:visibility "private" ; atl:data_access ?d . ?d atl:access_type ?type ; atl:legal_basis ?basis ; atl:ethics_approval ?ethics ; atl:retention_until ?until .
  OPTIONAL { ?p atl:posted_in ?c } } GROUP BY ?c ?type ?basis ?ethics ?until""")
show('CQ10 consent and access terms for private data', 'yes', rows, t, 'and rule_private_needs_access refuses private posts without terms')

# extra — party at the time of the post (memberships are dated; one in seven people switches party in March 2026)
rows, t = q("""SELECT ?party (COUNT(DISTINCT ?p) AS ?posts) WHERE { ?p atl:account ?a ; schema:datePublished ?d . ?a atl:operated_by ?per . ?per atl:memberships ?m .
  ?m atl:organization ?party ; atl:start_date ?s . OPTIONAL { ?m atl:end_date ?e } FILTER(xsd:date(SUBSTR(STR(?d),1,10)) >= ?s && (!BOUND(?e) || xsd:date(SUBSTR(STR(?d),1,10)) <= ?e)) } GROUP BY ?party""")
show('extra: posts by party at the time of posting', 'yes', rows, t)
json.dump(R, open(os.path.join(OUT, 'cq_results.json'), 'w'), indent=1, ensure_ascii=False, default=str)
