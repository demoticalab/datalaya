#!/bin/sh
# Build the v0.6 artefacts from the LinkML sources and check them. Run from this folder.
set -e
cd schema
for f in datalaya_core datalaya_analysis datalaya_crosswalk datalaya_profile datalaya; do
  printf '%-18s ' $f; linkml-lint --config .linkmllint.yaml $f.yaml | tail -1
done
gen-json-schema --include-range-class-descendants datalaya.yaml > ../datalaya.schema.json 2>/dev/null
gen-shacl datalaya.yaml > ../datalaya.shacl.ttl 2>/dev/null
# OWL 2 DL as reasoners read it: no xsd:date, no pattern facet on dateTime, XSD-style patterns (tools/owl_post.py).
gen-owl datalaya.yaml 2>/dev/null | python3 ../tools/owl_post.py > ../datalaya.owl.ttl
printf 'vocabulary (JSON Schema/LinkML) '; linkml-validate -s datalaya.yaml -C DatalayaData ../datalaya_data.yaml | tail -1
cd ..
python3 -c "import sys;sys.path.insert(0,'tools');import to_rdf as R, shacl_check as S;c,o,_=S.check(R.vocab_graph());print('vocabulary (SHACL + rules)', 'conforms' if c else dict(o))"

# ---- publish/ : exactly what is served at w3id.org/datalaya ------------------------------------
V=$(python3 -c "import yaml;print(yaml.safe_load(open('schema/datalaya.yaml'))['version'])")
mkdir -p "publish/$V"
cp datalaya.owl.ttl         "publish/$V/datalaya.ttl"
cp datalaya.shacl.ttl       "publish/$V/datalaya-shapes.ttl"
cp datalaya.rules.shacl.ttl "publish/$V/datalaya-rules.ttl"
cp datalaya.schema.json     "publish/$V/datalaya.schema.json"
cp datalaya_data.yaml       "publish/$V/datalaya_data.yaml"
python3 tools/gen_index.py > /dev/null
printf 'published          %s\n' "$(ls publish/$V | tr '\n' ' ')"
