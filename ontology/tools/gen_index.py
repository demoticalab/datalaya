#!/usr/bin/env python3
"""One self-contained HTML reference for the ontology: every class, slot and enum with its description,
its IRI and where it comes from. Written without a site generator so the page can be published as it is."""
import sys, os, html
from linkml_runtime.utils.schemaview import SchemaView
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sv = SchemaView(os.path.join(H, 'schema', 'datalaya.yaml'))
V = sv.schema.version or '0.6'
e = html.escape
def mod(el):
    n = getattr(el, 'from_schema', '') or ''
    return n.rsplit('/', 1)[-1] if n else ''
def uri(el, kind):
    try: return sv.get_uri(el, expand=True)
    except Exception: return ''
out = [f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Datalaya ontology {e(V)}</title>
<style>
:root{{--bg:#fbfcfb;--surface:#fff;--border:#e2e8e4;--text:#16201a;--muted:#5b6b62;--accent:#0a7a3c}}
@media(prefers-color-scheme:dark){{:root{{--bg:#0a0f0c;--surface:#0f1611;--border:#1e2a22;--text:#e2e8f0;--muted:#8793a3;--accent:#25d366}}}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}}
.wrap{{max-width:60rem;margin:0 auto;padding:2rem 1rem 6rem}}
h1{{font-size:1.9rem;margin:0 0 .2rem}}h2{{margin:2.4rem 0 .6rem;font-size:1.3rem;border-bottom:1px solid var(--border);padding-bottom:.3rem}}
h3{{margin:1.4rem 0 .2rem;font-size:1.02rem}}
code,.iri{{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.85em}}
.sub{{color:var(--muted)}}.card{{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:.9rem 1.1rem;margin:.7rem 0}}
table{{border-collapse:collapse;width:100%;font-size:.9rem;margin-top:.5rem}}
th,td{{text-align:left;padding:.3rem .5rem;border-bottom:1px solid var(--border);vertical-align:top}}
th{{color:var(--muted);font-weight:600}}
.tag{{display:inline-block;font-size:.72rem;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);border:1px solid var(--border);border-radius:999px;padding:.05rem .5rem;margin-left:.4rem}}
a{{color:var(--accent)}}nav.toc{{columns:3;column-gap:1.4rem;font-size:.86rem}}
@media(max-width:680px){{nav.toc{{columns:1}}}}
</style></head><body><div class="wrap">
<h1>Datalaya ontology <span class="sub">{e(V)}</span></h1>
<p class="sub">{e(sv.schema.description or '')}</p>
<p class="sub">Namespace <code>https://w3id.org/datalaya/ontology/</code> · instances <code>https://w3id.org/datalaya/id/&lt;platform&gt;/&lt;type&gt;/&lt;native id&gt;</code><br>
Downloads: <a href="datalaya.ttl">OWL</a> · <a href="datalaya-shapes.ttl">SHACL shapes</a> · <a href="datalaya-rules.ttl">SHACL rules</a> ·
<a href="datalaya.schema.json">JSON Schema</a> · <a href="datalaya.context.jsonld">JSON-LD context</a> · <a href="datalaya_data.yaml">vocabulary and crosswalk</a>.
Generated from the LinkML source; the release that carries it is dated in its own record.</p>"""]
classes = {k: v for k, v in sv.all_classes().items()}
enums = sv.all_enums()
out.append('<h2>Classes</h2><nav class="toc">' + ' '.join(f'<a href="#c-{e(k)}">{e(k)}</a><br>' for k in sorted(classes)) + '</nav>')
for k in sorted(classes):
    c = classes[k]
    out.append(f'<div class="card" id="c-{e(k)}"><h3>{e(k)}<span class="tag">{e(mod(c))}</span>'
               + (f'<span class="tag">abstract</span>' if c.abstract else '')
               + (f'<span class="tag">tree root</span>' if c.tree_root else '') + '</h3>')
    if c.description: out.append(f'<p>{e(c.description)}</p>')
    out.append(f'<p class="sub iri">{e(uri(c,"class"))}' + (f' · is a {e(c.is_a)}' if c.is_a else '') + '</p>')
    rows = []
    for sn in sv.class_slots(k):
        s = sv.induced_slot(sn, k)
        card = ('required' if s.required else '') + (' multivalued' if s.multivalued else '')
        rows.append(f'<tr><td><code>{e(sn)}</code></td><td>{e(str(s.range or ""))}</td><td>{e(card.strip() or "optional")}</td><td>{e(s.description or "")}</td></tr>')
    if rows: out.append('<table><tr><th>slot</th><th>range</th><th></th><th>description</th></tr>' + ''.join(rows) + '</table>')
    out.append('</div>')
out.append('<h2>Enumerations</h2>')
for k in sorted(enums):
    en = enums[k]
    out.append(f'<div class="card" id="e-{e(k)}"><h3>{e(k)}<span class="tag">{e(mod(en))}</span></h3>')
    if en.description: out.append(f'<p>{e(en.description)}</p>')
    rows = [f'<tr><td><code>{e(pv)}</code></td><td>{e((v.description or ""))}</td></tr>' for pv, v in en.permissible_values.items()]
    out.append('<table><tr><th>value</th><th>description</th></tr>' + ''.join(rows) + '</table></div>')
out.append('</div></body></html>')
open(os.path.join(H, 'publish', V, 'index.html'), 'w', encoding='utf-8').write('\n'.join(out))
print('index.html', sum(len(x) for x in out), 'bytes;', len(classes), 'classes,', len(enums), 'enums')
