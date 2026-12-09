"""Build the base corpus the negative tests mutate, and the larger one the competency questions run on.

Base: a slice of the converted exports (Twitter posts with their comments, Reddit, Facebook, Telegram, WhatsApp)
plus a synthetic analysis layer the exports cannot supply: actors, parties and their placements, an event,
two coding runs over the same posts, annotations (function, sentiment, a span, an event), a private community
with its access terms, a poll, an ad with ranges, an edited post and a renamed account."""
import json, random, copy, sys, os
random.seed(6)
H = os.path.dirname(os.path.abspath(__file__))
ALL = json.load(open(os.path.join(H, 'out', 'all.json'), encoding='utf-8'))
PURPOSE = ['attack', 'defend', 'mobilise', 'support', 'promote', 'engage', 'inform']

def slice_corpus(n_tw=150, n_rd=40, n_fb=40, n_tg=20, n_wa=10, cq=False):
    P = ALL['posts']
    tw = [p for p in P if p['platform'] == 'twitter' and p.get('post_kind') != 'reply'][:n_tw]
    ids = {p['id'] for p in tw}
    when = {p['id']: p['posted_at'] for p in P}
    # the comments file has comments dated before their post (rule_reply_before_parent finds them in the full corpus);
    # the base must be clean, so those threads are left out of it
    com = [p for p in P if (p.get('thread_root') in ids or p.get('in_reply_to') in ids) and p['posted_at'] >= when.get(p.get('in_reply_to'), '')]
    while True:   # drop replies whose parent was dropped, down the thread
        cid = {p['id'] for p in com}; keep = [p for p in com if p['in_reply_to'] in ids or p['in_reply_to'] in cid]
        if len(keep) == len(com): break
        com = keep
    keep = lambda pl, n: [p for p in P if p['platform'] == pl][:n]
    posts = tw + com + keep('reddit', n_rd) + keep('facebook', n_fb) + keep('telegram', n_tg) + keep('whatsapp', n_wa)
    if cq: posts += keep('tiktok', 400) + keep('youtube', 300) + keep('bluesky', 300)
    posts = copy.deepcopy(posts); byid = {p['id']: p for p in posts}; tw = [byid[p['id']] for p in tw]
    acc = {p['account'] for p in posts}; coms = {p.get('posted_in') for p in posts}
    kinds = {o['reaction_kind'] for p in posts for o in p.get('observations', [])}
    files = {'twitter_1000.csv', 'twitter_comments.csv', 'reddit_1000.csv', 'facebook_demo.csv', 'telegram.json', 'whatsapp.tsv'}
    if cq: files |= {'tiktok.csv', 'youtube.csv', 'bluesky.ndjson'}
    c = {'id': 'atlid:corpus/base', 'name': 'base corpus for negative tests',
         'collections': copy.deepcopy([k for k in ALL['collections'] if k['source_file'] in files]),
         'accounts': copy.deepcopy([a for a in ALL['accounts'] if a['id'] in acc]),
         'communities': copy.deepcopy([x for x in ALL.get('communities', []) if x['id'] in coms]),
         'posts': posts,
         'reaction_kinds': copy.deepcopy([k for k in ALL.get('reaction_kinds', []) if k['id'] in kinds])}
    for a in c['accounts']:   # audience observations must point to posts that are in the slice
        if 'audience' in a:
            pid = {p['id'] for p in posts}
            a['audience'] = [x for x in a['audience'] if x.get('observed_with') in pid] or None
            if not a['audience']: a.pop('audience')
    return c, tw

def analysis_layer(c, tw):
    parties = [('wd:Q100', 'Party Red'), ('wd:Q200', 'Party Blue'), ('wd:Q300', 'Party Green')]
    actors = [{'id': q, 'name': n, 'org_type': 'party', 'country': 'ES',
               'positions': [{'actor': q, 'scale': 'ches_lrgen', 'position_value': v, 'source': 'CHES 2024', 'assessed_on': '2024-06-01'}]}
              for (q, n), v in zip(parties, (2.5, 7.0, 4.0))]
    tw_accounts = sorted({p['account'] for p in tw})
    for i, a in enumerate(tw_accounts):
        per = f'wd:Q9{i:04d}'; party = parties[i % 3][0]
        actors.append({'id': per, 'name': f'Person {i}', 'role': 'member of parliament',
                       'memberships': [{'member': per, 'organization': party, 'start_date': '2019-01-01', 'end_date': '2027-12-31' if i % 7 else '2026-03-01'}]
                                      + ([{'member': per, 'organization': parties[(i + 1) % 3][0], 'start_date': '2026-03-02'}] if i % 7 == 0 else []),
                       'accounts': [a]})
        acc = next(x for x in c['accounts'] if x['id'] == a); acc['operated_by'] = per; acc['operated_from'] = '2019-01-01'
    c['actors'] = actors
    c['events'] = [{'id': 'wd:Q5000', 'name': 'Election debate', 'event_type': 'debate', 'start_date': '2026-03-10', 'end_date': '2026-03-10'}]
    c['coding_runs'] = [
        {'id': 'atlid:run/purpose-model', 'name': 'purpose, llama 3.1 8B', 'scheme': 'purpose', 'method': 'model', 'model': 'llama3.1:8b', 'version': 'BA 0.1', 'produced_on': '2026-11-20'},
        {'id': 'atlid:run/purpose-coder-b', 'name': 'purpose, coder B', 'scheme': 'purpose', 'method': 'human', 'agent': 'coder B', 'produced_on': '2026-11-21'}]
    ann = []
    for i, p in enumerate(tw):
        lab = random.choice(PURPOSE)
        a = {'post': p['id'], 'dimension': 'function', 'scheme': 'purpose', 'label': lab, 'coding_run': 'atlid:run/purpose-model',
             'confidence': round(random.uniform(.5, 1), 2), 'provenance': {'method': 'model', 'model': 'llama3.1:8b', 'host': 'local', 'produced_on': '2026-11-20'}}
        if lab == 'attack': a['target'] = parties[i % 3][0]
        ann.append(a)
        if i < 80:   # coder B agrees about seven times in ten
            lb = lab if random.random() < .7 else random.choice(PURPOSE)
            ann.append({'post': p['id'], 'dimension': 'function', 'scheme': 'purpose', 'label': lb, 'coding_run': 'atlid:run/purpose-coder-b',
                        'provenance': {'method': 'human', 'agent': 'coder B', 'produced_on': '2026-11-21'}})
        ann.append({'post': p['id'], 'dimension': 'sentiment', 'score': round(random.uniform(-1, 1), 2),
                    'provenance': {'method': 'dictionary', 'agent': 'datalaya-nlp', 'version': 'BA 0.1', 'produced_on': '2026-11-20'}})
        if '2026-03-08' <= p['posted_at'][:10] <= '2026-03-12':
            ann.append({'post': p['id'], 'dimension': 'event', 'about_event': 'wd:Q5000', 'provenance': {'method': 'human', 'agent': 'coder A', 'produced_on': '2026-11-21'}})
    for p in c['posts']:
        if p.get('post_kind') == 'reply' and p.get('text') and p.get('thread_root'):
            ann.append({'post': p['id'], 'dimension': 'sentiment', 'score': round(random.uniform(-1, 1), 2),
                        'provenance': {'method': 'dictionary', 'agent': 'datalaya-nlp', 'version': 'BA 0.1', 'produced_on': '2026-11-20'}})
    sp = next(p for p in tw if len(p.get('text', '')) > 30)
    t = sp['text']; ann.append({'post': sp['id'], 'dimension': 'toxicity', 'label': 'insult', 'span_start': 0, 'span_end': 10, 'quoted_text': t[0:10],
                                'provenance': {'method': 'human', 'agent': 'coder A', 'produced_on': '2026-11-21'}})
    c['annotations'] = ann
    # a private Telegram group with its access terms; one Telegram post was made in it
    c.setdefault('communities', []).append({'id': 'telegram:community/neighbourhood-group', 'native_id': 'neighbourhood-group', 'platform': 'telegram',
        'name': 'Neighbourhood group', 'community_type': 'group', 'visibility': 'private',
        'data_access': {'access_type': 'member_consent', 'legal_basis': 'GDPR art. 6(1)(a) and art. 9(2)(a)', 'ethics_approval': 'UCM CE 2026/041',
                        'consent_scope': 'messages from 2026, pseudonymised, for this study only', 'retention_until': '2029-12-31'}})
    tg = next(p for p in c['posts'] if p['platform'] == 'telegram'); tg['posted_in'] = 'telegram:community/neighbourhood-group'
    # a poll, an ad, an edited post, a renamed account
    fb = [p for p in c['posts'] if p['platform'] == 'facebook']
    fb[0]['poll'] = {'options': [{'option_label': 'Yes', 'votes': 120}, {'option_label': 'No', 'votes': 80}], 'total_votes': 200, 'closes_at': '2026-12-01T00:00:00Z'}
    fb[1]['ad_info'] = {'ad_library_id': '1234567890', 'funded_by': fb[1]['account'].split('/')[-1], 'spend': {'lower': 100, 'upper': 199},
                        'impressions': {'lower': 10000, 'upper': 14999}, 'currency': 'EUR', 'started_at': '2026-09-01T00:00:00Z', 'ended_at': '2026-09-15T00:00:00Z'}
    fb[1]['is_ad'] = True
    ed = tw[3]; ed['versions'] = [{'text': ed.get('text', '') + ' (edited)', 'edited_at': ed['posted_at'][:11] + '23:59:00Z', 'observed_at': '2026-11-20T00:00:00Z'}]
    ra = next(a for a in c['accounts'] if a['id'] == tw[5]['account'])
    ra['names'] = [{'handle': ra['handle'] + '_old', 'valid_from': '2024-01-01T00:00:00Z', 'valid_to': '2025-12-31T23:59:59Z', 'source': 'Wayback Machine'},
                   {'handle': ra['handle'], 'valid_from': '2026-01-01T00:00:00Z'}]
    # a deleted post, a live broadcast, a collaboration
    tw[6]['availability'] = 'deleted_by_author'; tw[6]['availability_observed_at'] = '2026-11-20T00:00:00Z'
    tw[7]['post_type'] = 'live'; tw[7]['live_viewers_peak'] = 4210
    other = next(a for a in sorted({p['account'] for p in tw}) if a != tw[8]['account']); tw[8]['co_authors'] = [other]
    # topics from a keyword dictionary (stand-in for the app's CAP topic step)
    TOPIC = [('education', r'school|teacher|educa|classroom|universit'), ('health', r'health|doctor|hospital|sanidad|vaccin'),
             ('immigration', r'immigra|migra|border|asylum|refugee|frontera'), ('environment', r'climate|wildfire|flood|energy|solar|emission|river'),
             ('macroeconomics', r'gdp|inflation|rates|bank|budget|recession|tax')]
    import re
    for p in tw:
        lab = next((t for t, rx in TOPIC if re.search(rx, p.get('text', ''), re.I)), 'other')
        ann.append({'post': p['id'], 'dimension': 'topic', 'label': lab, 'provenance': {'method': 'dictionary', 'agent': 'datalaya-cap', 'version': 'BA 0.1', 'produced_on': '2026-11-20'}})
    # quotes and reposts between posts in the corpus. A repost's counts, as Twitter API v1 exports them, are the original's.
    for i in range(10, min(40, len(tw)), 3):
        q, o = tw[i], tw[i - 5]
        if q['posted_at'] > o['posted_at'] and q['account'] != o['account']: q['post_kind'] = 'quote'; q['quote_of'] = o['id']
    for i in range(41, min(70, len(tw)), 4):
        r, o = tw[i], tw[i - 7]
        if r['posted_at'] > o['posted_at'] and r['account'] != o['account'] and 'post_kind' not in r:
            r['post_kind'] = 'repost'; r['repost_of'] = o['id']
            for ob in r.get('observations', []): ob['counted_on'] = 'original_post'
    return c

if __name__ == '__main__':
    c, tw = slice_corpus(); c = analysis_layer(c, tw)
    json.dump(c, open(os.path.join(H, 'out', 'base.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('base:', len(c['posts']), 'posts', len(c['annotations']), 'annotations')
    c, tw = slice_corpus(n_tw=1000, n_rd=1000, n_fb=3000, n_tg=1000, n_wa=1000, cq=True); c = analysis_layer(c, tw); c['id'] = 'atlid:corpus/cq'
    json.dump(c, open(os.path.join(H, 'out', 'cq.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('cq:', len(c['posts']), 'posts', len(c['annotations']), 'annotations')
