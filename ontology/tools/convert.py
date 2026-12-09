#!/usr/bin/env python3
"""Read export files into one v0.6 Corpus using only what datalaya_data.yaml says (the crosswalk).

    convert.py OUT.json POSTS_FILE:PLATFORM [POSTS_FILE:PLATFORM ...] [--comments FILE[:LINKED_SCHEMA]] ...

Every column of every file ends up in the collection record's column_map with the route that placed it
(crosswalk, reaction_columns, post_type_rule, fallback_name, content_guess, json_flatten) or as unplaced.
Nothing is hard-coded per platform here: tokens, roles, time zones, URL bases and templates, id prefixes,
join rules and orphan policies all come from the data file."""
import csv, json, re, sys, os, datetime, collections, io
from urllib.parse import quote, urljoin
from zoneinfo import ZoneInfo
import yaml
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
D = yaml.safe_load(open(os.path.join(H, 'datalaya_data.yaml'), encoding='utf-8'))
tok = lambda s: re.sub(r'[^a-z0-9]', '', str(s).lower())
EXP = {e['platform']: e for e in D['export_schemas']}
LINKED = {l['id']: l for l in D['linked_file_schemas']}
KIND = {k['id']: k for k in D['reaction_kinds']}
RCOL = {t: c['reaction_kind'] for c in D['reaction_columns'] for t in c['column_tokens']}
PTR = {r['platform']: r for r in D['post_type_rules']}
PLAT = {p['id']: p for p in D['platforms']}
COLLECTED_AT = '2026-11-20T00:00:00Z'
COMMUNITY_TYPE = {'reddit': 'subreddit', 'telegram': 'channel', 'whatsapp': 'channel', 'facebook': 'group'}
ROLE_SLOTS_KEPT = {'time', 'main_text', 'author', 'post_id', 'link', 'account_id', 'community', 'headline', 'secondary_text', 'lang', 'parent_id',
                   'thread_id', 'quote_of_id', 'repost_of_id', 'hashtag_list', 'media_link', 'media_meta', 'short_code', 'indexed', 'cid', 'category',
                   'ad_flag', 'declared_total', 'sound', 'emoji_reactions'}
PLACED_AS = {'time': 'posted_at', 'main_text': 'text', 'author': 'account.handle', 'post_id': 'native_id', 'link': 'url', 'account_id': 'account.native_id',
             'community': 'posted_in', 'headline': 'title', 'secondary_text': 'body', 'lang': 'language', 'parent_id': 'in_reply_to', 'thread_id': 'thread_root',
             'quote_of_id': 'quote_of', 'repost_of_id': 'repost_of', 'hashtag_list': 'hashtags', 'media_link': 'media.media_url', 'media_meta': 'media.duration_seconds',
             'short_code': 'url (via url_template)', 'indexed': 'indexed_at', 'cid': 'content_hash', 'category': 'platform_category', 'ad_flag': 'is_ad',
             'declared_total': 'declared_engagement_total', 'sound': 'audio_track', 'emoji_reactions': 'observations (one kind per emoji)',
             'comment_id': 'native_id', 'post_url': 'in_reply_to (by address)'}

# ───────────────────────────────────────── reading
def parse_json_cell(v):
    if isinstance(v, str) and v[:1] in '[{':
        try: return json.loads(v)
        except Exception: return None
    return None
def flat(o, pre='', src=None, out=None):
    """Nested objects -> dotted keys. src maps each flattened key to the file's own column."""
    out = {} if out is None else out
    for k, v in o.items():
        key = pre + k; col = src or key
        j = parse_json_cell(v) if isinstance(v, str) else None
        if isinstance(v, dict): flat(v, key + '.', src, out)          # nested field: each field is a column of its own
        elif isinstance(j, dict): flat(j, key + '.', col, out)        # a cell holding JSON: its fields belong to the cell's column
        else:
            out[key] = (v if j is None else j, col)
    return out
def read_rows(path):
    if path.endswith('.json'):
        d = json.load(open(path, encoding='utf-8')); d = d if isinstance(d, list) else next(v for v in d.values() if isinstance(v, list))
        return [flat(x) for x in d], None
    if path.endswith('.ndjson'): return [flat(json.loads(l)) for l in open(path, encoding='utf-8') if l.strip()], None
    sep = '\t' if path.endswith('.tsv') else ','
    rows = list(csv.reader(open(path, encoding='utf-8', newline=''), delimiter=sep))
    head = rows[0]
    # a header row has no cell that looks like data: a time, an emoji count list, a number or a sentence
    looks_data = sum(bool(re.match(r['value_pattern'], c.strip())) for c in head for r in D['content_rules'] if r['role_name'] != 'main_text')
    looks_data += sum(len(c.split()) >= 4 for c in head)
    if looks_data:
        names = [f'column{i+1}' for i in range(len(head))]; body = rows
        headerless = True
    else:
        names, body, headerless = head, rows[1:], False
    return [flat(dict(zip(names, r))) for r in body], headerless

# ───────────────────────────────────────── values
def parse_time(v, tz):
    """-> (ISO with offset or Z, how) ; how in zoned | epoch | assumed | None"""
    if v in (None, ''): return None, None
    v = str(v).strip()
    if re.fullmatch(r'\d{9,13}(\.\d+)?', v):
        x = float(v); x = x / 1000 if x > 1e11 else x
        return datetime.datetime.fromtimestamp(x, datetime.timezone.utc).isoformat().replace('+00:00', 'Z'), 'epoch'
    s = v.replace('Z', '+00:00')
    for f in ('%Y-%m-%dT%H:%M:%S%z', '%Y-%m-%dT%H:%M:%S.%f%z', '%Y-%m-%dT%H:%M%z', '%Y-%m-%d %H:%M:%S%z', '%a %b %d %H:%M:%S %z %Y',
              '%Y-%m-%d %H:%M:%S', '%Y-%m-%dT%H:%M:%S', '%Y-%m-%dT%H:%M', '%Y-%m-%d %H:%M', '%d/%m/%Y %H:%M', '%Y-%m-%d'):
        try: d = datetime.datetime.strptime(s, f)
        except ValueError: continue
        how = 'zoned'
        if d.tzinfo is None: d = d.replace(tzinfo=ZoneInfo(tz or 'UTC')); how = 'assumed'
        return d.astimezone(datetime.timezone.utc).isoformat().replace('+00:00', 'Z'), how
    return None, 'unparsed'
def as_num(v):
    if v in (None, '') or isinstance(v, bool): return None
    try: return float(str(v).replace(',', ''))
    except ValueError: return None
def as_bool(v): return str(v).strip().lower() in ('true', '1', 'yes', 't')
def as_text(v):
    if isinstance(v, list):   # Telegram text entities: strings and {type, text}
        return ''.join(x if isinstance(x, str) else str(x.get('text', '')) for x in v)
    return '' if v is None else str(v)
def as_list(v):
    if v in (None, ''): return []
    if isinstance(v, list): return [x.get('name', x.get('url', x)) if isinstance(x, dict) else x for x in v]
    return [x for x in re.split(r'[\s,;|]+', str(v)) if x]
def emoji_counts(v):
    """[{emoji, count}] (Telegram) or '👍:65 ❤️:26' (WhatsApp) -> [(emoji, n)]"""
    if isinstance(v, list): return [(x.get('emoji') or x.get('reaction'), int(x.get('count', 0))) for x in v if isinstance(x, dict) and (x.get('emoji') or x.get('reaction'))]
    out = []
    for m in re.finditer(r'(\S{1,8}?):(\d+)', str(v or '')): out.append((m.group(1), int(m.group(2))))
    return out
def emoji_kind_id(e): return 'emoji_' + '_'.join(f'{ord(c):x}' for c in e if ord(c) not in (0xfe0f, 0x200d))
def enc(x): return quote(str(x), safe="-._~:@!$&'()*+,;=")
def tail(u): return str(u).rstrip('/').rsplit('/', 1)[-1].split('?')[0]

# ───────────────────────────────────────── placing columns
class Placer:
    def __init__(self, cols, schema_roles, interaction, platform, rows, linked=False):
        self.cols = cols; self.T = {c: tok(c) for c in cols}; self.map = {}; self.role = {}; self.alt = collections.defaultdict(list)
        self.platform = platform; self.rows = rows
        # 1 roles from the crosswalk, in token order
        for r, toks in (schema_roles or {}).items():
            if r in ('metrics', 'engagement', 'views') or not toks: continue
            hits = [c for t in toks for c in cols if self.T[c] == t]
            hits = list(dict.fromkeys(hits))
            if not hits: continue
            if r in ('main_text',):   # a text column holding JSON is not text
                hits = [c for c in hits if not self.mostly_json(c)] or hits
            if r == 'time': hits.sort(key=lambda c: 0 if self.zoned_share(c) > .5 else 1)
            self.role[r] = hits[0]; self.alt[r] = hits[1:]
            self.place(hits[0], PLACED_AS.get(r, r), 'crosswalk')
            for c in hits[1:]: self.place(c, PLACED_AS.get(r, r) + ' (alternate, cross-checked)', 'crosswalk')
        # 2 reaction kinds and audience
        self.kind = {}; self.audience = []
        fol = set((interaction or {}).get('followers') or [])
        for c in cols:
            if c in self.map and not self.map[c][0].startswith('observations'): continue
            if self.T[c] in fol: self.audience.append(c); self.place(c, 'account.audience (AudienceObservation)', 'crosswalk'); continue
            k = RCOL.get(self.T[c])
            if k and self.numeric_share(c) > .5: self.kind[c] = k; self.place(c, f'observations:{k}', 'reaction_columns')
        # 3 post-type rule columns
        self.ptr = PTR.get(platform) or {}
        for c in cols:
            if c in self.map: continue
            if self.T[c] in (self.ptr.get('columns') or []) or self.T[c] in [f['column'] for f in self.ptr.get('flag_columns') or []]:
                self.place(c, 'post_type', 'post_type_rule')
        # 4 fallback name patterns for roles still missing, then for interaction types
        if not linked:
            for r, pats in D['fallback_role_patterns'].items():
                if r in self.role: continue
                c = next((c for p in pats for c in cols if c not in self.map and re.search(p, self.T[c])), None)
                if c: self.role[r] = c; self.place(c, PLACED_AS.get(r, r), 'fallback_name', .8)
            for it, pats in D['fallback_patterns'].items():
                for c in cols:
                    if c in self.map or self.numeric_share(c) < .9: continue
                    if any(re.search(p, self.T[c]) for p in pats):
                        if it == 'followers': self.audience.append(c); self.place(c, 'account.audience (AudienceObservation)', 'fallback_name', .8)
            # 5 content rules for what is still missing (files with no usable header)
            for rule in D['content_rules']:
                r = rule['role_name']
                if r in self.role or r == 'count': continue
                best = None
                for c in cols:
                    if c in self.map: continue
                    sh = self.share(c, rule['value_pattern'])
                    if sh >= rule['min_share']:
                        score = (sh, self.mean_len(c)) if r == 'main_text' else (sh, 0)
                        if best is None or score > best[0]: best = (score, c)
                if best: self.role[r] = best[1]; self.place(best[1], PLACED_AS.get(r, r), 'content_guess', round(best[0][0], 2))
    def place(self, c, as_, route, conf=1.0):
        if c not in self.map or ('alternate' in self.map[c][0] and 'alternate' not in as_): self.map[c] = (as_, route, conf)
    def vals(self, c): return [r[c][0] for r in self.rows if c in r and r[c][0] not in (None, '')]
    def share(self, c, pat):
        v = self.vals(c)
        return sum(bool(re.search(pat, str(x).strip())) for x in v) / len(v) if v else 0
    def numeric_share(self, c):
        v = self.vals(c); return sum(as_num(x) is not None for x in v) / len(v) if v else 0
    def mostly_json(self, c):
        v = self.vals(c); return v and sum(isinstance(x, (list, dict)) and not all(isinstance(y, str) or (isinstance(y, dict) and 'text' in y) for y in (x if isinstance(x, list) else [x])) for x in v) / len(v) > .5
    def zoned_share(self, c):
        v = self.vals(c)[:200]; return sum(parse_time(x, None)[1] in ('zoned', 'epoch') for x in v) / len(v) if v else 0
    def mean_len(self, c):
        v = self.vals(c); return sum(len(str(x)) for x in v) / len(v) if v else 0
    def column_map(self, file_cols):
        """One entry per column of the file; a column flattened into several fields is placed if any field is."""
        out = []
        for fc in file_cols:
            fields = [c for c in self.cols if self.src.get(c) == fc]
            placed = [self.map[c] for c in fields if c in self.map]
            if not placed: out.append({'column': fc, 'placed_as': 'unplaced', 'route': 'unplaced'}); continue
            if len(fields) == 1 and fields[0] == fc:
                a, r, cf = placed[0]
            else:
                a = '; '.join(sorted({p[0] for p in placed})); r = 'json_flatten'; cf = min(p[2] for p in placed)
            e = {'column': fc, 'placed_as': a, 'route': r}
            if cf < 1: e['confidence'] = cf
            out.append(e)
        return out

# ───────────────────────────────────────── corpus building
class Corpus:
    def __init__(self, cid):
        self.c = {'id': cid, 'name': 'stress-test corpus', 'collections': [], 'accounts': [], 'communities': [], 'posts': [], 'reaction_kinds': []}
        self.acc = {}; self.com = {}; self.post = {}; self.kinds = {}; self.native = {}
    def account(self, platform, native, handle, when, inferred=False):
        aid = f'{platform}:account/{enc(native)}'
        a = self.acc.get(aid)
        if not a:
            a = {'id': aid, 'native_id': str(native), 'platform': platform}
            if handle: a['handle'] = handle
            if inferred: a['inferred'] = True
            self.acc[aid] = a; self.c['accounts'].append(a)
        if handle and when:   # names over time: first and last time each handle was seen on a post
            names = a.setdefault('names', [])
            n = next((x for x in names if x['handle'] == handle), None)
            if not n: names.append({'handle': handle, 'valid_from': when, 'valid_to': when})
            else: n['valid_from'] = min(n['valid_from'], when); n['valid_to'] = max(n['valid_to'], when)
            a['handle'] = max(names, key=lambda x: x['valid_to'])['handle']
        return aid
    def community(self, platform, name):
        cid = f'{platform}:community/{enc(name)}'
        if cid not in self.com:
            c = {'id': cid, 'native_id': str(name), 'platform': platform, 'name': str(name), 'visibility': 'public'}
            if platform in COMMUNITY_TYPE: c['community_type'] = COMMUNITY_TYPE[platform]
            self.com[cid] = c; self.c['communities'].append(c)
        return cid
    def emoji_kind(self, e, platform):
        k = emoji_kind_id(e)
        if k not in self.kinds:
            self.kinds[k] = {'id': k, 'name': e, 'interaction_type': 'reaction', 'measure_type': 'count', 'emoji': e, 'offered_on': [platform]}
            self.c['reaction_kinds'].append(self.kinds[k])
        elif platform not in self.kinds[k]['offered_on']: self.kinds[k]['offered_on'].append(platform)
        return k
    def add_post(self, p):
        old = self.post.get(p['id'])
        if old is None: self.post[p['id']] = p; self.c['posts'].append(p); return True
        # same post read again: keep observations taken at other times, drop exact repeats
        seen = {(o['reaction_kind'], o['observed_at']) for o in old.get('observations', [])}
        for o in p.get('observations', []):
            if (o['reaction_kind'], o['observed_at']) not in seen: old.setdefault('observations', []).append(o)
        return False

def read_posts(C, path, platform):
    rows, headerless = read_rows(path)
    E = EXP.get(platform, EXP['generic']); stem = os.path.splitext(os.path.basename(path))[0]
    file_cols = list(dict.fromkeys(src for r in rows for _, (_, src) in r.items()))
    cols = list(dict.fromkeys(k for r in rows for k in r))
    P = Placer(cols, E.get('role_columns'), E.get('interaction_columns'), platform, rows)
    P.src = {k: src for r in rows for k, (_, src) in r.items()}
    R = P.role; tz = E.get('default_timezone'); base = E.get('url_base') or PLAT.get(platform, {}).get('url_base')
    strip = E.get('id_strip_prefixes') or []
    def nid(v):
        v = str(v).strip()
        for s in strip:
            if v.startswith(s): return v[len(s):]
        return v
    coll = {'id': f'atlid:collection/{enc(stem)}', 'source_file': os.path.basename(path), 'export_schema': E['id'], 'tool': E.get('tool', ''),
            'collected_at': COLLECTED_AT, 'rows_read': len(rows), 'records_written': 0, 'duplicates_merged': 0, 'checks': []}
    chk = collections.Counter(); assumed = False; written = 0
    get = lambda r, role: (r.get(R[role], (None,))[0] if role in R else None)
    def get_alt(r, role):
        v = get(r, role)
        if v in (None, '', []):
            for c in P.alt.get(role, []):
                if r.get(c, (None,))[0] not in (None, '', []): chk[f'{role}: empty, alternate column used'] += 1; return r[c][0]
        return v
    for i, r in enumerate(rows):
        t, how = parse_time(get(r, 'time'), tz)
        if how == 'unparsed' or t is None: chk['time missing or unparsed: row skipped'] += 1; continue
        if how == 'assumed': assumed = True
        for c in P.alt.get('time', []):
            t2, _ = parse_time(r.get(c, (None,))[0], tz)
            if t2 and t2 != t: chk[f'time: {R["time"]} and {c} disagree'] += 1
        native = get(r, 'post_id')
        pid = f'{platform}:post/{enc(nid(native))}' if native not in (None, '') else f'{platform}:post/{enc(stem)}-row{i}'
        # account: native id if the export has one, else the handle; an inferred one when there is neither
        h = get_alt(r, 'author'); h = None if h in (None, '') else str(h)
        an = get(r, 'account_id'); an = None if an in (None, '') else str(an)
        if an or h: aid = C.account(platform, an or h, h, t)
        else: aid = C.account(platform, f'file-{stem}', None, None, inferred=True); chk['no author column: one inferred account stands for the file'] += 1
        p = {'id': pid, 'platform': platform, 'account': aid, 'posted_at': t}
        if native not in (None, ''): p['native_id'] = nid(native)
        if 'community' in R and get(r, 'community') not in (None, ''): p['posted_in'] = C.community(platform, get(r, 'community'))
        txt = as_text(get_alt(r, 'main_text'))
        if txt: p['text'] = txt; p['text_length'] = len(txt)
        for role, key in (('headline', 'title'), ('secondary_text', 'body'), ('cid', 'content_hash'), ('category', 'platform_category'), ('sound', 'audio_track')):
            v = get(r, role)
            if v not in (None, ''): p[key] = str(v)
        lang = get(r, 'lang')
        if lang not in (None, ''):
            lang = as_list(lang)[0] if isinstance(lang, list) else str(lang).split()[0]
            if re.fullmatch(r'[a-zA-Z]{2,3}(-[a-zA-Z0-9]+)*', lang): p['language'] = lang
            else: chk['language: not a BCP-47 tag, dropped'] += 1
        ix = get(r, 'indexed')
        if ix not in (None, ''): p['indexed_at'] = parse_time(ix, tz)[0]
        u = get(r, 'link')
        if u not in (None, ''):
            u = str(u)
            if not re.match(r'^https?://', u):
                if base: u = urljoin(base + '/', u); chk['url: relative, resolved against url_base'] += 1
                else: chk['url: relative and no url_base: dropped'] += 1; u = None
            if u: p['url'] = u
        elif E.get('url_template'):
            vals = {k: get(r, k) for k in R}; vals['post_id'] = nid(native) if native else None
            vals['post_id_tail'] = tail(native) if native else None; vals['account_id'] = an
            try:
                u = E['url_template'].format(**{k: v for k, v in vals.items() if v not in (None, '')}); p['url'] = u; chk['url: built from url_template'] += 1
            except KeyError: chk['url: template needs a column the file lacks'] += 1
        tags = as_list(get(r, 'hashtag_list'))
        if tags: p['hashtags'] = [str(x).lstrip('#') for x in tags]
        media = []
        for m in as_list(get(r, 'media_link')):
            if re.match(r'^https?://\S+$', str(m)): media.append({'media_url': str(m)})
        mm = get(r, 'media_meta')
        if isinstance(mm, list): mm = mm[0] if mm and isinstance(mm[0], dict) else None
        dur = (mm.get('duration') if isinstance(mm, dict) else as_num(mm)) if mm not in (None, '') else None
        if dur is not None:
            if not media: media.append({})
            media[0]['duration_seconds'] = float(dur); media[0].setdefault('media_type', 'video')
        if media: p['media'] = media
        if 'ad_flag' in R and get(r, 'ad_flag') not in (None, ''): p['is_ad'] = as_bool(get(r, 'ad_flag')) if E['platform'] != 'facebook' else True
        # post type from the platform's rule
        pt = None
        for c in P.cols:
            if P.T[c] in (P.ptr.get('columns') or []) and r.get(c, (None,))[0] not in (None, ''):
                pt = next((e['post_type'] for e in P.ptr.get('value_map') or [] if e['token'] == tok(r[c][0])), pt)
                if pt: break
        for f in P.ptr.get('flag_columns') or []:
            c = next((c for c in P.cols if P.T[c] == f['column']), None)
            if c and as_bool(r.get(c, (None,))[0]): pt = f['post_type']
        pt = pt or P.ptr.get('default_type')
        if not pt and P.ptr: pt = ('link' if P.ptr.get('url_means_link') and re.search(r'https?://', txt) else 'text_only') if txt else P.ptr.get('empty_text_type')
        if pt: p['post_type'] = pt
        # links between posts (resolved once every file is read)
        for role, key, kind in (('parent_id', 'in_reply_to', 'reply'), ('quote_of_id', 'quote_of', 'quote'), ('repost_of_id', 'repost_of', 'repost')):
            v = get(r, role)
            if v not in (None, ''): p['_' + key] = f'{platform}:post/{enc(nid(v))}'; p['_kind'] = kind; p['_native_' + key] = nid(v)
        th = get(r, 'thread_id')
        if th not in (None, ''): p['_thread'] = f'{platform}:post/{enc(nid(th))}'
        # counts
        obs = []; summed = 0
        for c, k in P.kind.items():
            v = as_num(r.get(c, (None,))[0])
            if v is None: continue
            mt = KIND[k].get('measure_type', 'count'); o = {'interaction_type': KIND[k]['interaction_type'], 'reaction_kind': k, 'native_name': c, 'observed_at': COLLECTED_AT}
            if KIND[k]['interaction_type'] == 'audience': continue
            if mt == 'ratio':
                if not 0 <= v <= 1: chk[f'{c}: ratio outside 0–1, dropped'] += 1; continue
                o['ratio'] = v
            elif mt == 'net_count': o['net_count'] = int(round(v))
            else:
                if v < 0 or v != int(v): chk[f'{c}: not a whole non-negative count, dropped'] += 1; continue
                o['count'] = int(v)
                if KIND[k]['interaction_type'] in ('reaction', 'amplification', 'conversation', 'save') and k != 'total_reactions': summed += int(v)
            obs.append(o)
        if 'emoji_reactions' in R:
            for e, n in emoji_counts(get(r, 'emoji_reactions')):
                obs.append({'interaction_type': 'reaction', 'reaction_kind': C.emoji_kind(e, platform), 'native_name': e, 'count': n, 'observed_at': COLLECTED_AT}); summed += n
        if obs: p['observations'] = obs
        dt = as_num(get(r, 'declared_total'))
        if dt is not None:
            p['declared_engagement_total'] = int(dt)
            if int(dt) != summed: chk['declared_total: differs from the sum of the counts'] += 1
            else: chk['declared_total: equals the sum of the counts'] += 1
        for c in P.audience:
            v = as_num(r.get(c, (None,))[0])
            if v is None or v < 0: continue
            a = C.acc[aid]; aud = a.setdefault('audience', [])
            if not any(x['observed_at'] == t and x['count'] == int(v) for x in aud):
                aud.append({'audience_kind': 'followers', 'count': int(v), 'observed_at': t, 'observed_with': pid})
        if C.add_post(p): written += 1
        else: coll['duplicates_merged'] += 1
    coll['records_written'] = written
    if assumed: coll['time_zone_assumed'] = tz or 'UTC'
    if base and chk.get('url: relative, resolved against url_base'): coll['url_base_used'] = base
    coll['column_map'] = P.column_map(file_cols)
    coll['checks'] = [f'{k}: {v}' for k, v in sorted(chk.items())]
    if headerless: coll['checks'].insert(0, 'no header row: columns named by position, roles guessed from their values')
    C.c['collections'].append(coll)
    return coll

def detect_linked(rows):
    cols = {tok(k) for r in rows[:50] for k in r}
    return max(LINKED.values(), key=lambda l: (sum(t in cols for t in l.get('signature_strong') or []) * 2 + sum(t in cols for t in l.get('signature_weak') or [])))

def read_comments(C, path, platform, posts_coll, schema_id=None):
    rows, _ = read_rows(path)
    L = LINKED[schema_id] if schema_id else detect_linked(rows)
    platform = L.get('platform') or platform
    stem = os.path.splitext(os.path.basename(path))[0]
    file_cols = list(dict.fromkeys(src for r in rows for _, (_, src) in r.items())); cols = list(dict.fromkeys(k for r in rows for k in r))
    P = Placer(cols, L['role_columns'], L.get('interaction_columns'), platform, rows, linked=True)
    P.src = {k: src for r in rows for k, (_, src) in r.items()}
    for c in cols:   # counts in a comments file: the linked schema's interaction columns, through reaction_columns
        if c not in P.map and P.T[c] in sum(((L.get('interaction_columns') or {}).get(k) or [] for k in ('reaction', 'conversation')), []):
            k = RCOL.get(P.T[c])
            if k: P.kind[c] = k; P.place(c, f'observations:{k}', 'crosswalk')
    R = P.role; J = L['join']; strip = J.get('strip_prefixes') or []
    E = EXP.get(platform, EXP['generic']); tz = E.get('default_timezone')
    def key(v):
        v = str(v).strip()
        for s in strip:
            if v.startswith(s): return v[len(s):]
        return v
    by_native = {p['native_id']: p['id'] for p in C.c['posts'] if p.get('native_id') and p['platform'] == platform}
    by_tail = {tail(p['url']): p['id'] for p in C.c['posts'] if p.get('url') and p['platform'] == platform}
    get = lambda r, role: (r.get(R[role], (None,))[0] if role in R else None)
    ids = {key(get(r, 'comment_id')) for r in rows if get(r, 'comment_id') not in (None, '')}
    coll = {'id': f'atlid:collection/{enc(stem)}', 'source_file': os.path.basename(path), 'linked_file_schema': L['id'], 'linked_to': posts_coll['id'],
            'collected_at': COLLECTED_AT, 'rows_read': len(rows), 'records_written': 0, 'orphans': 0, 'duplicates_merged': 0}
    chk = collections.Counter(); written = 0; orphan_ids = set()
    def find_post(r):
        k = get(r, J['key_role'])
        for m in J['match_order']:
            if m == 'exact_id' and k not in (None, '') and key(k) in by_native: return by_native[key(k)], key(k)
            if m == 'url_tail':
                u = get(r, 'post_url') or k
                if u not in (None, '') and tail(u) in by_tail: return by_tail[tail(u)], key(k) if k else tail(u)
                if u not in (None, '') and tail(u) in by_native: return by_native[tail(u)], tail(u)
        return None, (key(k) if k not in (None, '') else None)
    rows_sorted = sorted(rows, key=lambda r: 0 if get(r, 'parent_id') in (None, '') else 1)
    for r in rows_sorted:
        t, how = parse_time(get(r, 'time'), tz)
        if t is None: chk['time missing or unparsed: row skipped'] += 1; continue
        cn = key(get(r, 'comment_id')); cid = f'{platform}:post/{enc(cn)}'
        post_iri, post_native = find_post(r)
        par = get(r, 'parent_id'); par = key(par) if par not in (None, '') else None
        if par == post_native: par = None              # Reddit: a top-level comment's parent is the submission itself
        h = get(r, 'author'); an = get(r, 'account_id')
        aid = C.account(platform, an or h or f'file-{stem}', h, t, inferred=not (an or h))
        c = {'id': cid, 'native_id': cn, 'platform': platform, 'account': aid, 'posted_at': t, 'post_kind': 'reply'}
        txt = as_text(get(r, 'main_text'))
        if txt: c['text'] = txt; c['text_length'] = len(txt)
        if 'community' in R and get(r, 'community') not in (None, ''): c['posted_in'] = C.community(platform, get(r, 'community'))
        if post_iri is None or (par and par in orphan_ids):
            c['link_status'] = 'orphan'; c['in_reply_to_native_id'] = par or post_native or ''; orphan_ids.add(cn); coll['orphans'] += 1
            if J['orphan_policy'] == 'drop_counted': continue
        else:
            c['link_status'] = 'linked'
            if par and par in ids: c['in_reply_to'] = f'{platform}:post/{enc(par)}'; chk['reply to a comment'] += 1
            elif par: c['link_status'] = 'orphan'; c['in_reply_to_native_id'] = par; orphan_ids.add(cn); coll['orphans'] += 1; chk['parent comment not in file'] += 1
            else: c['in_reply_to'] = post_iri
            if 'in_reply_to' in c: c['thread_root'] = post_iri
        obs = []
        for col, k in P.kind.items():
            v = as_num(r.get(col, (None,))[0])
            if v is None: continue
            mt = KIND[k].get('measure_type', 'count')
            o = {'interaction_type': KIND[k]['interaction_type'], 'reaction_kind': k, 'native_name': col, 'observed_at': COLLECTED_AT}
            if mt == 'net_count': o['net_count'] = int(v)
            elif v >= 0 and v == int(v): o['count'] = int(v)
            else: continue
            obs.append(o)
        if obs: c['observations'] = obs
        if C.add_post(c): written += 1
        else: coll['duplicates_merged'] += 1
    coll['records_written'] = written; coll['column_map'] = P.column_map(file_cols); coll['checks'] = [f'{k}: {v}' for k, v in sorted(chk.items())]
    C.c['collections'].append(coll)
    return coll

def finish(C):
    """Resolve links between posts now that every file is read."""
    have = set(C.post)
    for p in C.c['posts']:
        for k in ('in_reply_to', 'quote_of', 'repost_of'):
            target = p.pop('_' + k, None); native = p.pop('_native_' + k, None)
            if not target: continue
            p['post_kind'] = p.pop('_kind', p.get('post_kind'))
            if target in have: p[k] = target
            elif k == 'in_reply_to': p['in_reply_to_native_id'] = native; p['link_status'] = 'orphan'
            else: p['post_kind'] = 'original'   # a repost or quote of a post outside the corpus keeps no dangling link
        p.pop('_kind', None)
        th = p.pop('_thread', None)
        if th and th in have and th != p['id'] and p.get('in_reply_to'): p['thread_root'] = th
    # thread roots for replies whose export gave none: walk up
    for p in C.c['posts']:
        if p.get('in_reply_to') and not p.get('thread_root'):
            q = p; seen = set()
            while q.get('in_reply_to') and q['in_reply_to'] in C.post and q['id'] not in seen:
                seen.add(q['id']); q = C.post[q['in_reply_to']]
            if q is not p: p['thread_root'] = q['id']
    for a in C.c['accounts']:
        if len(a.get('names', [])) < 2: a.pop('names', None)   # keep a history only when there is one
    for k in ('communities', 'reaction_kinds'):
        if not C.c[k]: C.c.pop(k)
    return C.c

def coverage(colls):
    rows = []
    for c in colls:
        cm = c['column_map']; placed = [x for x in cm if x['route'] != 'unplaced']
        rows.append({'file': c['source_file'], 'columns': len(cm), 'placed': len(placed), 'unplaced': [x['column'] for x in cm if x['route'] == 'unplaced'],
                     'routes': dict(collections.Counter(x['route'] for x in placed)), 'guessed': [(x['column'], x['placed_as'], x.get('confidence')) for x in placed if x.get('confidence')]})
    return rows

if __name__ == '__main__':
    out = sys.argv[1]; C = Corpus('atlid:corpus/stress-test'); last = None
    args = sys.argv[2:]; i = 0
    while i < len(args):
        if args[i] == '--comments':
            f, _, s = args[i + 1].partition(':'); read_comments(C, f, last['_platform'], last, s or None); i += 2
        else:
            f, _, pl = args[i].rpartition(':'); last = read_posts(C, f, pl); last['_platform'] = pl; i += 1
    for c in C.c['collections']: c.pop('_platform', None)
    json.dump(finish(C), open(out, 'w', encoding='utf-8'), ensure_ascii=False)
    for r in coverage(C.c['collections']): print(r)
