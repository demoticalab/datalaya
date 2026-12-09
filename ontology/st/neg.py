"""Negative tests: each case corrupts the clean base corpus in one way and records which validator catches it.
Cases 1–21 are the v0.5 cases, rewritten for v0.6 shapes where the shape changed; 22 onwards are new.
A case is caught when the JSON Schema reports an error or SHACL (generated shapes + rules) a violation;
the base itself must pass both."""
import json, copy, sys, os, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
import js_check, shacl_check, to_rdf
from rdflib import Graph
H = os.path.dirname(os.path.abspath(__file__))
BASE = json.load(open(os.path.join(H, 'out', 'base.json'), encoding='utf-8'))
VOCAB = to_rdf.vocab_graph()

def posts(d, **kw):
    return [p for p in d['posts'] if all((p.get(k) == v) if v is not True else (k in p) for k, v in kw.items())]
def tw(d, i): return posts(d, platform='twitter', post_kind=None)[i] if False else [p for p in d['posts'] if p['platform'] == 'twitter' and 'post_kind' not in p][i]
def reply(d, i=0): return [p for p in d['posts'] if p.get('post_kind') == 'reply' and 'in_reply_to' in p][i]
def nested(d): return next(p for p in d['posts'] if p.get('in_reply_to', '').startswith('twitter:post/9'))
def obs(p, kind=None): return next(o for o in p['observations'] if kind is None or o['reaction_kind'] == kind)
def acc(d, aid): return next(a for a in d['accounts'] if a['id'] == aid)
def ann(d, dim): return next(a for a in d['annotations'] if a['dimension'] == dim)
def rd(d, i=0): return [p for p in d['posts'] if p['platform'] == 'reddit'][i]
def fb(d, i=0): return [p for p in d['posts'] if p['platform'] == 'facebook'][i]
def setp(o, **kw): o.update(kw)
def pop(o, *ks): [o.pop(k) for k in ks]

CASES = [
 # ── v0.5 cases
 ('neg_count', 'a negative count', lambda d: setp(obs(tw(d, 0)), count=-5)),
 ('fractional_count', 'a count of 3.7', lambda d: setp(obs(tw(d, 0)), count=3.7)),
 ('post_without_account', 'a post with no account', lambda d: pop(tw(d, 1), 'account')),
 ('account_unknown', 'a post whose account is not in the corpus', lambda d: setp(tw(d, 1), account='twitter:account/nobody')),
 ('reply_to_missing_post', 'a reply to a post not in the corpus', lambda d: setp(reply(d), in_reply_to='twitter:post/404')),
 ('reply_before_parent', 'a reply dated before its post', lambda d: setp(reply(d), posted_at='2020-01-01T00:00:00Z')),
 ('duplicate_post_id', 'the same post read twice', lambda d: d['posts'].append(copy.deepcopy(tw(d, 2)))),
 ('sentiment_out_of_range', 'a sentiment score of 7', lambda d: setp(ann(d, 'sentiment'), score=7.0)),
 ('annotation_without_provenance', 'an annotation with no provenance', lambda d: pop(ann(d, 'topic' if False else 'function'), 'provenance')),
 ('annotation_points_to_other_post', 'an annotation inside one post naming another (v0.6: annotations live outside posts)',
  lambda d: setp(tw(d, 3), annotations=[{'post': tw(d, 4)['id'], 'dimension': 'topic', 'label': 'health', 'provenance': {'method': 'model'}}])),
 ('observation_points_to_other_post', 'a count inside one post naming another (v0.6: counts have no post slot)',
  lambda d: setp(obs(tw(d, 5)), post=tw(d, 6)['id'])),
 ('label_not_in_scheme', 'a label its scheme does not have', lambda d: setp(ann(d, 'function'), label='nonsense')),
 ('reply_and_repost_at_once', 'a reply that is also a repost', lambda d: setp(reply(d), repost_of=tw(d, 8)['id'])),
 ('self_reply', 'a post replying to itself', lambda d: setp(reply(d), in_reply_to=reply(d)['id'])),
 ('reply_marked_original', 'a reply marked original', lambda d: setp(reply(d), post_kind='original')),
 ('unknown_platform', 'a post on an unknown platform', lambda d: setp(tw(d, 13), platform='myspace')),
 ('audience_counted_on_post', 'followers recorded as a count on a post',
  lambda d: tw(d, 14)['observations'].append({'interaction_type': 'audience', 'reaction_kind': 'follower', 'count': 1000000, 'observed_at': '2026-11-20T00:00:00Z'})),
 ('unknown_interaction_type', 'an interaction type that does not exist',
  lambda d: tw(d, 15)['observations'].append({'interaction_type': 'hug', 'reaction_kind': 'like', 'count': 1, 'observed_at': '2026-11-20T00:00:00Z'})),
 ('text_length_wrong', 'text_length that is not the text\'s length', lambda d: setp(tw(d, 16), text_length=99999)),
 ('membership_ends_before_start', 'a membership that ends before it starts', lambda d: setp(next(a for a in d['actors'] if 'memberships' in a)['memberships'][0], end_date='2010-01-01')),
 ('position_outside_scale', 'a placement of 42 on a 0–10 scale', lambda d: setp(d['actors'][0]['positions'][0], position_value=42.0)),
 # ── new in v0.6
 ('zoneless_time', 'a time without a time zone', lambda d: setp(tw(d, 17), posted_at='2026-03-01T10:00:00')),
 ('relative_url', 'a relative URL', lambda d: setp(rd(d), url='/r/x/0')),
 ('kind_not_offered', 'a Facebook Angry on a Twitter post', lambda d: tw(d, 18)['observations'].append({'interaction_type': 'reaction', 'reaction_kind': 'angry', 'count': 3, 'observed_at': '2026-11-20T00:00:00Z'})),
 ('kind_type_mismatch', 'a like counted as amplification', lambda d: setp(obs(tw(d, 19), 'like'), interaction_type='amplification')),
 ('measure_type_mismatch', 'a like given as a net count', lambda d: (setp(obs(tw(d, 20), 'like'), net_count=obs(tw(d, 20), 'like').pop('count')))),
 ('ratio_out_of_range', 'an upvote ratio of 1.7', lambda d: setp(obs(rd(d, 1), 'upvote_ratio'), ratio=1.7)),
 ('platform_mismatch', 'a Twitter post by a Reddit account', lambda d: setp(tw(d, 21), account=rd(d)['account'])),
 ('thread_root_wrong', 'a nested reply rooted in another post', lambda d: setp(nested(d), thread_root=tw(d, 40)['id'])),
 ('thread_root_missing', 'a reply with no thread_root', lambda d: pop(reply(d, 3), 'thread_root')),
 ('orphan_with_link', 'an orphan that still points to a post', lambda d: setp(reply(d, 4), link_status='orphan')),
 ('same_native_id_two_iris', 'one account under two IRIs', lambda d: d['accounts'].append({**copy.deepcopy(acc(d, tw(d, 0)['account'])), 'id': tw(d, 0)['account'] + '-dup'})),
 ('private_without_access', 'a post in a private group with no access terms', lambda d: pop(next(c for c in d['communities'] if c.get('visibility') == 'private'), 'data_access')),
 ('span_past_text', 'an annotated span past the end of the text', lambda d: setp(ann(d, 'toxicity'), span_end=100000)),
 ('quoted_text_mismatch', 'quoted_text that is not the text at the span', lambda d: setp(ann(d, 'toxicity'), quoted_text='something else')),
 ('range_inverted', 'ad spend 199–100', lambda d: setp(fb(d, 1)['ad_info']['spend'], lower=199, upper=100)),
 ('version_before_post', 'an edit dated before the post', lambda d: setp(next(p for p in d['posts'] if 'versions' in p)['versions'][0], edited_at='2001-01-01T00:00:00Z')),
 ('name_overlap', 'two handles claiming the same moment', lambda d: setp(next(a for a in d['accounts'] if any(n.get('source') for n in a.get('names', [])))['names'][0], valid_to='2026-06-01T00:00:00Z')),
 ('poll_total_wrong', 'poll total that is not the sum of its options', lambda d: setp(fb(d, 0)['poll'], total_votes=999)),
 ('event_annotation_without_event', 'an event annotation naming no event', lambda d: pop(ann(d, 'event'), 'about_event')),
 ('coauthor_is_author', 'the author listed as co-author', lambda d: setp(tw(d, 22), co_authors=[tw(d, 22)['account']])),
 ('id_without_type', 'a post IRI that breaks the IRI rule', lambda d: setp(tw(d, 23), id='twitter:180000000099')),
 ('language_not_bcp47', 'language "English"', lambda d: setp(tw(d, 24), language='English')),
 ('run_scheme_mismatch', 'an annotation whose scheme differs from its run\'s', lambda d: setp(next(a for a in d['annotations'] if a.get('coding_run')), scheme='benoit', label='attack')),
 ('observation_without_time', 'a count with no observation time', lambda d: pop(obs(tw(d, 25)), 'observed_at')),
 ('negative_audience', 'a negative follower count', lambda d: setp(next(a for a in d['accounts'] if a.get('audience'))['audience'][0], count=-3)),
 ('annotation_of_missing_post', 'an annotation of a post not in the corpus', lambda d: setp(ann(d, 'sentiment'), post='twitter:post/404')),
 ('currency_not_iso', 'currency "euros"', lambda d: setp(fb(d, 1)['ad_info'], currency='euros')),
 ('orphan_without_native_id', 'an orphan that keeps no id of its parent', lambda d: (lambda p: (setp(p, link_status='orphan', in_reply_to_native_id='x'), pop(p, 'in_reply_to', 'thread_root'), pop(p, 'in_reply_to_native_id')))(reply(d, 5))),
]

def run(cases=CASES):
    res = []
    for k, desc, f in cases:
        d = copy.deepcopy(BASE); f(d)
        js = js_check.check(d)
        g = Graph(); to_rdf.emit(g, d, 'Corpus'); g += VOCAB
        ok, sh, _ = shacl_check.check(g)
        res.append({'case': k, 'what': desc, 'json_schema': dict(js), 'shacl': dict(sh), 'caught': bool(js) or not ok})
        print(f"{'CAUGHT' if res[-1]['caught'] else 'missed':6} {k:34} JS={sum(js.values()):3} SHACL={dict(sh)}", flush=True)
    return res

if __name__ == '__main__':
    t = time.time()
    g = Graph(); to_rdf.emit(g, BASE, 'Corpus'); g += VOCAB
    ok, sh, _ = shacl_check.check(g); js = js_check.check(BASE)
    print('base:', 'valid' if not js else dict(js), '|', 'conforms' if ok else dict(sh))
    assert ok and not js
    r = run()
    json.dump(r, open(os.path.join(H, 'out', 'neg_results.json'), 'w'), indent=1, ensure_ascii=False)
    print(f"{sum(x['caught'] for x in r)}/{len(r)} caught; v0.5 cases {sum(x['caught'] for x in r[:21])}/21; new {sum(x['caught'] for x in r[21:])}/{len(r)-21}  ({time.time()-t:.0f}s)")
