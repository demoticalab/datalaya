#!/usr/bin/env python3
"""Put the generated i18n_data.js into the app: replaces the single `const I18N={...};` line, nothing
else. Run it after gen_i18n.py, the way splice_onto.py follows gen_onto.py and splice_ba.py follows an
edit to datalaya_engine.js."""
import sys, os

here = os.path.dirname(os.path.abspath(__file__))
target = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, 'datalaya.html')
gen = open(os.path.join(here, 'i18n_data.js'), encoding='utf-8').read().strip()
assert gen.startswith('const I18N={') and gen.endswith('};'), 'i18n_data.js is not the expected one-line block'

L = open(target, encoding='utf-8').read().split('\n')
ix = [i for i, l in enumerate(L) if l.startswith('const I18N={')]
assert len(ix) == 1, 'expected one I18N line in %s, found %d' % (target, len(ix))
L[ix[0]] = gen
open(target, 'w', encoding='utf-8').write('\n'.join(L))
print('spliced i18n into', os.path.basename(target), '(%d bytes)' % len(gen))
