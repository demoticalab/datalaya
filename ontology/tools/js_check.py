"""Validate a Corpus JSON against the generated JSON Schema; group errors by schema path."""
import json, sys, os, collections
from jsonschema import Draft7Validator
from jsonschema.validators import validator_for
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
S = json.load(open(os.path.join(H, 'datalaya.schema.json')))
V = validator_for(S)(S)
def check(doc):
    out = collections.Counter()
    for e in V.iter_errors(doc):
        where = '/'.join(str(p) for p in e.relative_schema_path if not str(p).isdigit())[-80:]
        out[f'{e.validator}: {where}'] += 1
    return out
if __name__ == '__main__':
    print(dict(check(json.load(open(sys.argv[1], encoding='utf-8')))) or 'valid')
