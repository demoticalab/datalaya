#!/bin/sh
# Package Datalaya for release. Run from the repository root: sh rc/release.sh 1.0
#   rc/release.sh 1.0-rc1
set -e
V="${1:-1.0-rc1}"; D=$(date -u +%Y-%m-%d); OUT=rc/dist; mkdir -p "$OUT"
echo "== build $V ($D)"
python3 gen_onto.py >/dev/null
python3 splice_onto.py datalaya.html >/dev/null
python3 splice_ba.py >/dev/null
# stamp the version and the build date into the file itself
python3 - "$V" "$D" <<'PY'
import sys,re
v,d=sys.argv[1],sys.argv[2];p='datalaya.html';s=open(p,encoding='utf-8').read()
s=re.sub(r"APP_VERSION='[^']*'", "APP_VERSION='%s'"%v, s, count=1)
s=re.sub(r"const BUILD=\{date:'[^']*',commit:'[^']*'\}", "const BUILD={date:'%s',commit:''}"%d, s, count=1)
s=re.sub(r'(<span class="ver" id="app-version" title="Datalaya version">)[^<]*(</span>)', r'\g<1>%s\g<2>'%v, s, count=1)
open(p,'w',encoding='utf-8').write(s)
PY
node -e "const fs=require('fs');const s=fs.readFileSync('datalaya.html','utf8');const m=[...s.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]).sort((a,b)=>b.length-a.length)[0];fs.writeFileSync('/tmp/datalaya_big.js',m)"
node --check /tmp/datalaya_big.js
cp datalaya.html "$OUT/datalaya-$V.html"
echo "== checks"
node test_app.js      > "$OUT/test_app.txt"      2>&1 || true
node test_regression.js    > "$OUT/test_regression.txt"    2>&1 || true
node rc/w5_hostile.js > "$OUT/hostile.txt" 2>&1 || true
node st5/sec.js       > "$OUT/security.txt" 2>&1 || true
node rc/w3_a11y.js    > "$OUT/a11y.txt"    2>&1 || true
node rc/w6_spec.js    > "$OUT/spec.txt"    2>&1 || true
node rc/w4_apis.js    > "$OUT/apis.txt"    2>&1 || true
node rc/w4_browsers.js> "$OUT/browsers.txt" 2>&1 || true
node st3/cross.js     > "$OUT/cross_app.txt" 2>&1 || true
python3 st3/cross.py  > "$OUT/cross.txt"   2>&1 || true
node st2/full.js      > "$OUT/full.txt"    2>&1 || true
(cd ../onto6 && ./build.sh) > "$OUT/ontology_build.txt" 2>&1 || true
echo "== ontology and documents"
rm -rf "$OUT/ontology"; cp -r ../onto6/publish "$OUT/ontology"
mkdir -p "$OUT/docs"; cp rc/DATA_PROTECTION.md rc/release/CHANGELOG.md rc/release/CITATION.cff \
  rc/release/zenodo.json rc/release/USER_TEST.md rc/release/README.md rc/release/LICENSE \
  rc/release/ONTOLOGY_README.md "$OUT/docs/" 2>/dev/null || true
sed -i "s/PLACEHOLDER_DATE/$D/; s/1\.0-rc1/$V/" "$OUT/docs/CITATION.cff" 2>/dev/null || true
sed -i "s/\[BUILD DATE\]/$D/" "$OUT/docs/DATA_PROTECTION.md" 2>/dev/null || true
cp rc/release/pages_index.html "$OUT/index.html"
sed -i "s/datalaya-1\.0\.html/datalaya-$V.html/g" "$OUT/index.html"
echo "== hashes"
(cd "$OUT" && sha256sum "datalaya-$V.html" > SHA256SUMS.txt && cat SHA256SUMS.txt)
echo "== summary"
printf 'app checks : %s pass, %s fail\n' "$(grep -c '^PASS' "$OUT/test_app.txt" || true)" "$(grep -c '^FAIL' "$OUT/test_app.txt" || true)"
printf 'regression : %s pass, %s fail\n' "$(grep -c '^PASS' "$OUT/test_regression.txt" || true)" "$(grep -c '^FAIL' "$OUT/test_regression.txt" || true)"
printf 'a11y       : %s\n' "$(grep -o 'AXE violations:.*' "$OUT/a11y.txt" | head -1)"
printf 'spec       : %s\n' "$(grep -o 'round-trip:.*' "$OUT/spec.txt" | head -1)"
printf 'cross-check: %s\n' "$(grep -o '[0-9]* checks, [0-9]* differ' "$OUT/cross.txt" | tail -1)"
printf 'browsers   : %s engines ok, %s not installed here\n' "$(grep -c '"status":"ok"' "$OUT/browsers.txt" || echo 0)" "$(grep -c 'not installed' "$OUT/browsers.txt" || echo 0)"
printf 'pipeline   : %s findings\n' "$(grep -c '^FIND' "$OUT/full.txt" || true)"
printf 'security   : %s\n' "$(grep -o '[0-9]*/[0-9]* security probes pass' "$OUT/security.txt" | tail -1)"
echo "done: $OUT/datalaya-$V.html"
