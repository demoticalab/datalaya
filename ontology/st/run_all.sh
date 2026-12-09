#!/bin/sh
# The whole v0.6 stress test, from the LinkML sources to the competency questions. Run from the ontology folder.
set -e
echo "== build and lint";            ./build.sh
echo "== read the test exports";     sh st/run_convert.sh && cat st/out/coverage.txt
echo "== the converted corpus: JSON Schema"; python3 tools/js_check.py st/out/all.json
echo "== the converted corpus: SHACL + rules"; python3 tools/to_rdf.py st/out/all.json st/out/all.nt --with-vocab && python3 tools/shacl_check.py st/out/all.nt 2>/dev/null
echo "== base corpus and negative tests"; python3 st/make_base.py && python3 st/neg.py 2>/dev/null | grep -v -E "^(Failed|Traceback|  File|ValueError|    )"
echo "== OWL reasoning (HermiT)";    python3 st/owl_check.py 2>/dev/null | grep -E "consistent|INCONSISTENT|ERROR"
echo "== competency questions";      python3 st/cq.py 2>/dev/null
