#!/usr/bin/env python3
"""One-off: v0.5 datalaya_data.yaml -> v0.6. After this runs, ontology/datalaya_data.yaml is the source of truth."""
import yaml, io, re, sys
import os
ROOT = os.environ.get('DATALAYA_ROOT') or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SRC = sys.argv[1] if len(sys.argv) > 1 else ROOT+'/ontology/datalaya_data.yaml'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'datalaya_data.yaml'
d = yaml.safe_load(open(SRC, encoding='utf-8'))

URL_BASE = {'twitter': 'https://x.com', 'reddit': 'https://www.reddit.com', 'youtube': 'https://www.youtube.com',
            'instagram': 'https://www.instagram.com', 'tiktok': 'https://www.tiktok.com', 'facebook': 'https://www.facebook.com',
            'telegram': 'https://t.me', 'bluesky': 'https://bsky.app'}
for p in d['platforms']:
    if p['id'] in URL_BASE: p['url_base'] = URL_BASE[p['id']]

# new roles per export (tokens are normalised: a–z 0–9 only)
NEW = {
 'twitter': dict(post_id='id idstr tweetid restid', link='url tweeturl', account_id='userid useridstr authorid', parent_id='inreplytostatusid inreplytostatusidstr inreplytotweetid',
                 thread_id='conversationid', quote_of_id='quotedstatusid quotedstatusidstr quotedtweetid', repost_of_id='retweetedstatusid retweetedtweetid',
                 hashtag_list='hashtags entitieshashtags', lang='lang', media_link='mediaurl mediaurls'),
 'reddit': dict(post_id='id', link='permalink', account_id='authorfullname', community='subreddit subredditnameprefixed', headline='title',
                parent_id='parentid', thread_id='linkid', lang='lang'),
 'youtube': dict(post_id='videoid id', link='url videourl', account_id='channelid', secondary_text='description', category='categoryid',
                 lang='defaultaudiolanguage defaultlanguage', hashtag_list='tags', media_meta='duration'),
 'instagram': dict(post_id='id pk', short_code='shortcode code', link='url posturl', account_id='ownerid', media_link='displayurl videourl imageurl',
                   hashtag_list='hashtags captionhashtags', lang='lang'),
 'tiktok': dict(post_id='id awemeid', link='webvideourl shareurl', account_id='authormetaid authorid', media_link='mediaurls videometadownloadaddr',
                media_meta='videometa videometaduration', hashtag_list='hashtags', ad_flag='isad', sound='musicmetamusicname musicname', lang='textlanguage'),
 'facebook': dict(post_id='facebookid postid id', link='url link finallink posturl', account_id='userid pageid', category='pagecategory',
                  secondary_text='description linktext imagetext', declared_total='totalinteractions', ad_flag='sponsorid', lang='lang'),
 'telegram': dict(post_id='id messageid', account_id='fromid', parent_id='replytomessageid', emoji_reactions='reactions', link='link'),
 'mastodon': dict(post_id='id', link='url uri', account_id='accountid', parent_id='inreplytoid', repost_of_id='reblogid', lang='language', hashtag_list='tags'),
 'bluesky': dict(post_id='uri', cid='cid', account_id='authordid', indexed='indexedat', lang='recordlangs langs',
                 parent_id='recordreplyparenturi', thread_id='recordreplyrooturi', quote_of_id='recordembedrecorduri'),
 'whatsapp': dict(emoji_reactions='reactions'),
 'generic': dict(),
}
EXTRA = {
 'twitter': dict(default_timezone='UTC'),
 'reddit': dict(default_timezone='UTC', url_base='https://www.reddit.com', id_strip_prefixes=['t3_', 't1_']),
 'youtube': dict(default_timezone='UTC', url_template='https://www.youtube.com/watch?v={post_id}'),
 'instagram': dict(default_timezone='UTC', url_template='https://www.instagram.com/p/{short_code}/'),
 'tiktok': dict(default_timezone='UTC'),
 'facebook': dict(default_timezone='UTC'),
 'telegram': dict(account_from_file=True),
 'mastodon': dict(default_timezone='UTC'),
 'bluesky': dict(default_timezone='UTC', url_template='https://bsky.app/profile/{account_id}/post/{post_id_tail}'),
 'whatsapp': dict(account_from_file=True),
}
ORDER = ['time', 'main_text', 'author', 'metrics', 'engagement', 'views', 'post_id', 'link', 'account_id', 'community', 'headline', 'secondary_text',
         'lang', 'parent_id', 'thread_id', 'quote_of_id', 'repost_of_id', 'hashtag_list', 'media_link', 'media_meta', 'short_code', 'indexed', 'cid',
         'category', 'ad_flag', 'declared_total', 'sound', 'emoji_reactions']
for e in d['export_schemas']:
    p = e['platform']; rc = e['role_columns']
    rc['main_text'] = rc.pop('text')
    if p == 'twitter': rc['author'] = rc['author'] + ['userscreenname', 'username']
    if p == 'bluesky': rc['time'] = [t for t in rc['time'] if t != 'indexedat']
    if p == 'tiktok': rc['author'] = list(dict.fromkeys(rc['author'] + ['authormetauniqueid']))
    if p == 'instagram': rc['main_text'] = rc['main_text'] + ['captiontext']
    for k, v in NEW[p].items(): rc[k] = v.split()
    e['role_columns'] = {k: rc[k] for k in ORDER if k in rc}
    ic = e.get('interaction_columns') or {}
    if 'audience' in ic: ic['followers'] = ic.pop('audience')
    for k, v in EXTRA.get(p, {}).items(): e[k] = v

# reaction kinds: the kind stays in the core, its column names move to reaction_columns
rcols = []
for k in d['reaction_kinds']:
    toks = k.pop('column_tokens', [])
    k['measure_type'] = 'net_count' if k['id'] == 'score' else 'count'
    rcols.append({'reaction_kind': k['id'], 'column_tokens': toks})
d['reaction_kinds'].insert([x['id'] for x in d['reaction_kinds']].index('score') + 1,
    {'id': 'upvote_ratio', 'name': 'upvote ratio', 'name_es': 'proporción de votos a favor', 'interaction_type': 'reaction', 'measure_type': 'ratio',
     'offered_on': ['reddit'], 'description': 'Share of votes that are upvotes, 0–1. A ratio, not a count: never summed into engagement.'})
rcols.insert([x['reaction_kind'] for x in rcols].index('score') + 1, {'reaction_kind': 'upvote_ratio', 'column_tokens': ['upvoteratio']})
d['reaction_columns'] = rcols

# overperformance's baseline as data
for m in d['measures']:
    if m['id'] == 'overperformance':
        m['baseline'] = {'of_measure': 'engagement', 'statistic': 'median', 'baseline_scope': 'account', 'shrinkage_weight': 1.0, 'log_scale': True}

d['scales'] = [
 {'id': 'ches_lrgen', 'name': 'CHES left–right (general)', 'scale_min': 0, 'scale_max': 10, 'source': 'Chapel Hill Expert Survey'},
 {'id': 'ches_galtan', 'name': 'CHES GAL–TAN', 'scale_min': 0, 'scale_max': 10, 'source': 'Chapel Hill Expert Survey'},
 {'id': 'ches_eu_position', 'name': 'CHES position on European integration', 'scale_min': 1, 'scale_max': 7, 'source': 'Chapel Hill Expert Survey'},
 {'id': 'marpor_rile', 'name': 'Manifesto Project right–left (rile)', 'scale_min': -100, 'scale_max': 100, 'source': 'Manifesto Project (MARPOR)'},
]

d['fallback_role_patterns'] = {
 'time': ['^when$', 'date', 'time', 'created', 'posted', 'published'],
 'main_text': ['^what$', 'text', 'message', 'body', 'content', 'caption', '^post$', 'tweet'],
 'author': ['^who$', 'author', 'user', 'account', 'handle', 'sender', '^from$', 'screenname', 'channel'],
 'post_id': ['^id$', 'postid', 'messageid', 'statusid'],
 'link': ['url$', 'link$', 'permalink'],
 'lang': ['^lang'],
 'community': ['group', 'subreddit', 'forum', 'community'],
}
d['content_rules'] = [
 {'role_name': 'time', 'value_pattern': r'^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$|^1[0-9]{9}([0-9]{3})?$', 'min_share': 0.9,
  'description': 'ISO dates and times, or Unix epochs in seconds or milliseconds from 2001 on.'},
 {'role_name': 'link', 'value_pattern': r'^https?://\S+$', 'min_share': 0.9, 'description': 'Absolute web addresses.'},
 {'role_name': 'emoji_reactions', 'value_pattern': r'^(\S{1,8}:\d+\s*)+$', 'min_share': 0.9, 'description': 'Emoji with counts, as in WhatsApp and Telegram exports (👍:65 ❤️:26).'},
 {'role_name': 'main_text', 'value_pattern': r'\S+\s+\S+\s+\S+', 'min_share': 0.8, 'description': 'Three or more words; the column with the longest values wins.'},
 {'role_name': 'count', 'value_pattern': r'^\d+$', 'min_share': 1.0, 'description': 'Whole numbers: a count of unknown kind, kept as unplaced unless its name says more.'},
]

C = lambda **k: {k2: v.split() for k2, v in k.items()}
d['linked_file_schemas'] = [
 {'id': 'comments_generic', 'file_kind': 'comments', 'tool': 'any comments export',
  'description': 'Comments in their own file, each with the id (or address) of the post it answers and, for nested replies, the id of the comment it answers.',
  'signature_strong': ['commentid', 'parentcommentid'], 'signature_weak': ['postid', 'videoid', 'awemeid', 'mediaid', 'likecount'],
  'role_columns': C(comment_id='commentid cid replyid', post_id='postid videoid tweetid awemeid mediaid parentpostid submissionid',
                    parent_id='parentcommentid inreplytocommentid replytocommentid replyto', author='author username authorname user screenname commenter authordisplayname',
                    account_id='authorid userid authorchannelid', time='createdat publishedat timestamp date createtime', main_text='text body comment content message textdisplay textoriginal',
                    post_url='posturl videourl'),
  'interaction_columns': C(reaction='likecount likes diggcount', conversation='replycount totalreplycount'),
  'join': {'key_role': 'post_id', 'match_order': ['exact_id', 'url_tail'], 'orphan_policy': 'keep_flagged'}},
 {'id': 'reddit_comments', 'file_kind': 'comments', 'platform': 'reddit', 'tool': 'Pushshift, PRAW, Arctic Shift',
  'description': 'Reddit comments: link_id is the submission (t3_), parent_id the submission or another comment (t1_).',
  'signature_strong': ['linkid', 'parentid', 'body'], 'signature_weak': ['score', 'author', 'createdutc', 'subreddit'],
  'role_columns': C(comment_id='id', post_id='linkid', parent_id='parentid', author='author', account_id='authorfullname', time='createdutc created',
                    main_text='body', post_url='permalink', community='subreddit'),
  'interaction_columns': C(reaction='score ups'),
  'join': {'key_role': 'post_id', 'match_order': ['exact_id'], 'strip_prefixes': ['t3_', 't1_'], 'orphan_policy': 'keep_flagged'}},
 {'id': 'youtube_comments', 'file_kind': 'comments', 'platform': 'youtube', 'tool': 'YouTube Data Tools, YouTube Data API',
  'description': 'YouTube comments and replies: replies name the top-level comment they answer.',
  'signature_strong': ['isreplyto', 'authorchannelid', 'textdisplay'], 'signature_weak': ['videoid', 'likecount', 'publishedat'],
  'role_columns': C(comment_id='id commentid', post_id='videoid', parent_id='isreplyto parentid', author='authorname authordisplayname',
                    account_id='authorchannelid', time='publishedat', main_text='text textdisplay textoriginal'),
  'interaction_columns': C(reaction='likecount', conversation='replycount totalreplycount'),
  'join': {'key_role': 'post_id', 'match_order': ['exact_id', 'url_tail'], 'orphan_policy': 'keep_flagged'}},
 {'id': 'actor_registry', 'file_kind': 'actor_registry', 'tool': 'hand-made',
  'description': 'One row per account: handle, the actor behind it, party and kind of actor.',
  'signature_strong': ['party', 'actortype'], 'signature_weak': ['handle', 'wikidata', 'name'],
  'role_columns': C(author='handle account username screenname pagename', actor_id='wikidata qid wikidataid', actor_name='actor name actorname',
                    party_name='party', actor_kind='actortype type kind'),
  'join': {'key_role': 'author', 'match_order': ['handle'], 'orphan_policy': 'drop_counted'}},
 {'id': 'annotations_file', 'file_kind': 'annotations', 'tool': 'a coder, another tool',
  'description': 'Labels or scores for posts, one row per post and dimension, with who produced them.',
  'signature_strong': ['dimension', 'coder'], 'signature_weak': ['postid', 'label', 'score'],
  'role_columns': C(post_id='postid id', annotation_dimension='dimension', annotation_label='label code category', annotation_score='score value',
                    coder='coder annotator rater model'),
  'join': {'key_role': 'post_id', 'match_order': ['exact_id', 'url_tail'], 'orphan_policy': 'drop_counted'}},
 {'id': 'media_file', 'file_kind': 'media', 'tool': 'any media downloader',
  'description': 'Media files of posts.', 'signature_strong': ['mediaurl', 'mediatype'], 'signature_weak': ['postid'],
  'role_columns': C(post_id='postid id', media_link='mediaurl url file', media_meta='mediatype duration'),
  'join': {'key_role': 'post_id', 'match_order': ['exact_id', 'url_tail'], 'orphan_policy': 'drop_counted'}},
]

KEYS = ['platforms', 'export_schemas', 'linked_file_schemas', 'fallback_patterns', 'fallback_role_patterns', 'content_rules', 'measures',
        'coding_schemes', 'scales', 'reaction_kinds', 'reaction_columns', 'post_types', 'post_type_rules', 'post_profile']
fp = d['fallback_patterns']; fp['followers'] = fp.pop('audience'); d['fallback_patterns'] = {'followers': fp.pop('followers'), **fp}
assert set(d) <= set(KEYS) | {'actors', 'events'}, set(d) - set(KEYS)

class Dumper(yaml.SafeDumper): pass
def str_rep(dumper, s):
    return dumper.represent_scalar('tag:yaml.org,2002:str', s, style='"' if (len(s) > 60 or any(c in s for c in ':#{}[],&*!|>%@`\'"') or s.strip() != s) else None)
Dumper.add_representer(str, str_rep)
def list_rep(dumper, l):
    flow = all(not isinstance(x, (dict, list)) for x in l)
    return dumper.represent_sequence('tag:yaml.org,2002:seq', l, flow_style=flow)
Dumper.add_representer(list, list_rep)
HEAD = {
 'platforms': '# ── core vocabulary: platforms',
 'export_schemas': '# ── crosswalk: how each tool writes each platform. Column tokens are normalised: lower case, a–z 0–9 only;\n#    nested fields (and cells holding a JSON object) are flattened first, so user.screen_name is userscreenname.',
 'linked_file_schemas': '# ── crosswalk: files joined to posts (comments, actor registries, coded annotations, media) and their join rules',
 'fallback_patterns': '# ── crosswalk: for files no schema recognises. Regular expressions on the normalised column name,\n#    checked in order ("likes at posting" is followers, not a reaction).',
 'fallback_role_patterns': None, 'content_rules': '# ── crosswalk: guesses from values, for files with no header row; recorded with their confidence',
 'measures': '# ── analysis: platform-independent measures of how a post performed',
 'coding_schemes': '# ── analysis: vocabularies for what a post is doing, with their cue phrases',
 'scales': '# ── core: scales actors are placed on',
 'reaction_kinds': '# ── core: every kind of audience act, normalised across platforms (what a like *is*)',
 'reaction_columns': '# ── crosswalk: which column names hold each kind (how exports *write* it)',
 'post_types': '# ── core: the formats a post can take', 'post_type_rules': '# ── crosswalk: how each export tells a post\'s format',
 'post_profile': '# ── profile: the attributes of a post as the app shows them, with their source and how to add them'}
out = io.StringIO()
out.write('# Datalaya ontology — reference vocabulary and crosswalk (v0.6). Conforms to datalaya.yaml, class DatalayaData.\n'
          '# The app is generated from this file: edit here, then run gen_onto.py.\n')
for k in KEYS:
    if k not in d: continue
    if HEAD.get(k): out.write('\n' + HEAD[k] + '\n')
    out.write(yaml.dump({k: d[k]}, Dumper=Dumper, allow_unicode=True, sort_keys=False, width=4096, default_flow_style=False))
open(OUT, 'w', encoding='utf-8').write(out.getvalue())
print(OUT, len(out.getvalue().splitlines()), 'lines')
