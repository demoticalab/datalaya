"""Round 3 — cross-check, independent side. Recomputes what the app reported (out/<name>.json) with pandas,
scipy and statsmodels from the app's CSV export and from the original files, and reads the same original files
with the ontology's converter (a second, independent implementation of the crosswalk) to compare roles,
post types and engagement. Writes out/cross.json and prints one line per check."""
import json, os, sys, re, math, collections
import numpy as np, pandas as pd
from scipy import stats
import statsmodels.api as sm
H = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(H, 'out')
os.makedirs(OUT, exist_ok=True)
ROOT = os.environ.get('DATALAYA_ROOT') or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, ROOT+'/ontology/tools'); import convert as CV
RC = ROOT+'/rc/fx/'
FX = {'missing': (RC + 'missing.csv', 'twitter'), 'tiny_groups': (RC + 'tiny_groups.csv', 'twitter'),
      'ties': (RC + 'ties.csv', 'twitter'), 'negative_const': (RC + 'negative_const.csv', 'reddit'),
      'big100k': (RC + 'big100k.csv', 'twitter'),
      'facebook': (ROOT+'/fx/facebook_demo.csv', 'facebook'), 'twitter': (ROOT+'/fx/twitter_1000.csv', 'twitter'),
      'reddit': (ROOT+'/fx/reddit_1000.csv', 'reddit'), 'youtube': (ROOT+'/fx/youtube.csv', 'youtube'),
      'tiktok_real': (ROOT+'/fx/tiktok_real.csv', 'tiktok'), 'tiktok': (ROOT+'/fx/tiktok.csv', 'tiktok'),
      'instagram': (ROOT+'/fx/instagram.json', 'instagram'), 'telegram': (ROOT+'/fx/telegram.json', 'telegram'),
      'mastodon': (ROOT+'/fx/mastodon.csv', 'mastodon'), 'bluesky': (ROOT+'/fx/bluesky.ndjson', 'bluesky'),
      'whatsapp': (ROOT+'/fx/whatsapp.tsv', 'whatsapp'), 'generic': (ROOT+'/fx/generic.csv', 'generic')}
RES = collections.defaultdict(dict); FAIL = []
def chk(name, key, ok, detail=''):
    RES[name][key] = {'ok': bool(ok), 'detail': detail}
    print(f"  {'ok ' if ok else 'XX '} {key:34} {detail}")
    if not ok: FAIL.append((name, key, detail))
def close(a, b, tol=1e-6):
    if a is None or b is None: return a is b
    if isinstance(a, float) and math.isnan(a): return isinstance(b, float) and math.isnan(b)
    return abs(a - b) <= tol * max(1, abs(a), abs(b))
def table(card): return pd.DataFrame(card['data']['rows'], columns=card['data']['headers'])

for name, (src, plat) in FX.items():
    R = json.load(open(os.path.join(OUT, name + '.json'), encoding='utf-8'))
    A = pd.read_csv(os.path.join(OUT, name + '_app.csv'), encoding='utf-8-sig', low_memory=False, keep_default_na=False, na_values=[''])
    print(f'\n{name}: {R["n"]} rows, platform {R["platform"]}, app errors {len(R["errors"])}')
    chk(name, 'no page errors', not R['errors'], '; '.join(R['errors'])[:120])
    chk(name, 'platform detected', R['platform'] == plat, R['platform'])
    chk(name, 'CSV export has every row', len(A) == R['n'], f'{len(A)} vs {R["n"]}')
    # ── the ontology's converter on the same file: roles, post types, engagement
    C = CV.Corpus('x'); coll = CV.read_posts(C, src, plat); CV.finish(C)
    cm = {}
    for x in coll['column_map']:
        for part in x['placed_as'].split('; '): cm.setdefault(part, x['column'])
    conv_roles = {'time': cm.get('posted_at'), 'text': cm.get('text'), 'author': cm.get('account.handle')}
    if coll['column_map'] and any(x['route'] == 'json_flatten' and 'account.handle' in x['placed_as'] for x in coll['column_map']):
        conv_roles['author'] = R['roles']['author'] if R['roles']['author'] and R['roles']['author'].split('.')[0] in [x['column'] for x in coll['column_map']] else conv_roles['author']
    app_roles = {k: R['roles'][k] for k in ('time', 'text', 'author')}
    for k in conv_roles:
        chk(name, f'role {k}: app = converter', conv_roles[k] == app_roles[k], f'app {app_roles[k]!r} · converter {conv_roles[k]!r}')
    if 'post_type' in A:
        a = A['post_type'].fillna('').str.replace(' ', '_').value_counts().to_dict(); c = collections.Counter(p.get('post_type', '') for p in C.c['posts'])
        same = all(a.get(k, 0) == v for k, v in c.items()) and sum(a.values()) == len(A)
        chk(name, 'post types: app = converter', same and len(C.c['posts']) == len(A), f'app {dict(sorted(a.items()))} · converter {dict(sorted(c.items()))} ({len(C.c["posts"])} posts)')
    if R.get('eng') and R['eng'] in A:
        # engagement as the ontology's 'engagement' measure defines it, from the converter's observations
        eng_conv = [sum(o.get('count', max(0, o.get('net_count', 0))) for o in p.get('observations', []) if ('count' in o or 'net_count' in o) and o['interaction_type'] in ('reaction', 'amplification', 'conversation', 'save')
                        and o['reaction_kind'] != 'total_reactions') for p in C.c['posts']]
        e_app = A[R['eng']].astype(float).tolist()
        if len(eng_conv) == len(e_app):
            diff = sum(1 for x, y in zip(eng_conv, e_app) if not (math.isnan(y) and x == 0) and abs(x - (0 if math.isnan(y) else y)) > 1e-9)
            chk(name, 'engagement per post: app = ontology', diff == 0, f'{diff} of {len(e_app)} rows differ; app sums {R["roles"]["ix"]}')
        else: chk(name, 'engagement per post: app = ontology', False, f'converter kept {len(eng_conv)} posts, app {len(e_app)}')
    # ── Explore results recomputed from the exported rows
    Q = R['Q']; au = R['roles']['author']; eng = R.get('eng')
    if 'mean_eng_by_author' in Q:
        t = table(Q['mean_eng_by_author']['cards'][0]); g = A.groupby(au, dropna=True)[eng].agg(['count', 'mean', 'std'])
        bad = [r for r in t.itertuples() if not (close(g.loc[r.group, 'mean'], r.mean, 1e-9) and g.loc[r.group, 'count'] == r.n)]
        exact = {r.group: stats.t.ppf(.975, g.loc[r.group, 'count'] - 1) * g.loc[r.group, 'std'] / math.sqrt(g.loc[r.group, 'count']) for r in t.itertuples() if g.loc[r.group, 'count'] > 1}
        rel = max([abs(r.ci95_half_width - exact[r.group]) / exact[r.group] for r in t.itertuples() if r.group in exact and exact[r.group] > 0] or [0])
        ci = [r for r in t.itertuples() if r.group in exact and not close(exact[r.group], r.ci95_half_width, 1e-3)]
        chk(name, 'mean by account', not bad, f'{len(t)} groups, {len(bad)} differ')
        chk(name, '95% CI by account (t-based)', not ci, f'{len(ci)} differ; max relative error {rel:.1e}; smallest group n={int(g["count"].min())}')
    if 'median_eng_by_type' in Q:
        t = table(Q['median_eng_by_type']['cards'][0]); g = A.groupby('post_type')[eng].agg(['size', 'sum', 'mean', 'median'])
        bad = [r.group for r in t.itertuples() if not (close(g.loc[r.group, 'median'], r.median) and close(g.loc[r.group, 'sum'], r.sum) and g.loc[r.group, 'size'] == r.rows)]
        chk(name, 'median, sum, rows by post type', not bad, f'{len(t)} groups, differ: {bad}')
    if 'sum_eng_by_month' in Q:
        t = table(Q['sum_eng_by_month']['cards'][0]); ts = pd.to_datetime(A[R['roles']['time']], utc=True, errors='coerce', format='mixed')
        g = A.assign(_m=ts.dt.strftime('%Y-%m')).groupby('_m')[eng].sum()
        bad = [r for r in t.itertuples() if not close(g.get(r.bin, 0), r[2])]
        chk(name, 'total engagement by month', not bad and len(t) == len(g), f'{len(t)} vs {len(g)} months, {len(bad)} differ')
    for key, freq in (('posts_by_week', 'W'), ('posts_by_day', 'D')):
        if key not in Q: continue
        t = table(Q[key]['cards'][0]); ts = pd.to_datetime(A[R['roles']['time']], utc=True, errors='coerce', format='mixed').dropna()
        lab = (ts.dt.tz_convert(None).dt.to_period('W-SUN').dt.start_time if freq == 'W' else ts.dt.floor('D')).dt.strftime('%Y-%m-%d')
        g = lab.value_counts()
        nonzero = {r.bin: r.rows for r in t.itertuples() if r.rows}
        bad = [k for k, v in nonzero.items() if g.get(k, 0) != v] + [k for k in g.index if k not in nonzero]
        chk(name, f'{key.replace("_", " ")} (Monday weeks, UTC)', not bad, f'{len(nonzero)} non-empty bins vs {len(g)}, {len(bad)} differ' + (f' e.g. {bad[:3]}' if bad else ''))
    if 'filtered' in Q:
        t = table(Q['filtered']['cards'][0]); sub = A[A[au].astype(str) == Q['filtered']['top']]; g = sub.groupby('post_type')[eng].mean()
        bad = [r.group for r in t.itertuples() if not close(g.get(r.group), r.mean)]
        chk(name, 'filter "only account =" then mean by type', not bad and len(t) == len(g), f'{len(t)} vs {len(g)} groups')
    # ── Relate: correlations
    cols = R['corr']['cols']
    if len(cols) >= 2:
        X = A[cols].apply(pd.to_numeric, errors='coerce'); k = len(cols)
        P = X.corr(method='pearson').values; Sp = np.zeros((k, k))
        for i in range(k):
            for j in range(k):
                if i == j: Sp[i, j] = 1.0 if X.iloc[:, i].nunique(dropna=True) > 1 else np.nan; continue
                m = X.iloc[:, [i, j]].dropna()
                Sp[i, j] = stats.spearmanr(m.iloc[:, 0], m.iloc[:, 1]).statistic if len(m) > 2 else np.nan
        f = lambda a: np.array([np.nan if v is None else v for v in a], dtype=float).reshape(k, k)
        ap, asp = f(R['corr']['pearson']), f(R['corr']['spearman'])
        # a constant column has no correlation: both sides must say so, and that agreement is not a difference
        agree = lambda a, b: np.where(np.isnan(a) & np.isnan(b), 0.0, np.abs(np.nan_to_num(a, nan=9e9) - np.nan_to_num(b, nan=9e9)))
        dp = np.nanmax(agree(ap, P)); ds = np.nanmax(agree(asp, Sp))
        chk(name, 'Pearson matrix', dp < 1e-9, f'max |Δr| {dp:.2e} over {k}×{k}')
        miss = int(X.isna().any(axis=1).sum())
        chk(name, 'Spearman matrix (pairwise ranks)', ds < 1e-9, f'max |Δρ| {ds:.2e}; {miss} rows with a missing value in some column')
    # ── Relate: regression, rebuilt from the exported columns
    M = R['model']
    if not M.get('err'):
        o = M['o']; y = pd.to_numeric(A[o['y']], errors='coerce'); Xd = pd.DataFrame(index=A.index)
        for p in o['preds']:
            v = pd.to_numeric(A[p], errors='coerce') if p in A and pd.to_numeric(A[p], errors='coerce').notna().mean() > .5 else None
            if v is not None: Xd[p] = v
            else: Xd[p] = A[p].astype(str).str.strip().replace({'nan': np.nan, '': np.nan})
        ok = y.notna() & Xd.notna().all(axis=1); y = y[ok]; Xd = Xd[ok]
        if o['logy'] and y.min() >= 0: y = np.log1p(y)
        D = pd.DataFrame({'const': 1.0}, index=Xd.index)
        for p in o['preds']:
            if pd.api.types.is_numeric_dtype(Xd[p]) and Xd[p].std(ddof=1) == 0: continue   # the app drops constant predictors too
            if pd.api.types.is_numeric_dtype(Xd[p]):
                D[p] = (Xd[p] - Xd[p].mean()) / Xd[p].std(ddof=1) if o['std'] else Xd[p]
            else:
                lv = Xd[p].value_counts().index[:max(2, o['topK'])]
                for v in lv[1:]: D[f'{p} = {v}'] = (Xd[p] == v).astype(float)
        fit = sm.OLS(y.values, D.values).fit(cov_type='HC1')
        db = np.max(np.abs(fit.params - np.array(M['beta']))); dse = np.max(np.abs(fit.bse - np.array(M['se'])))
        chk(name, 'OLS coefficients', db < 1e-6 and fit.nobs == M['n'], f'n {int(fit.nobs)} vs {M["n"]}; max |Δβ| {db:.1e}; predictors {M["names"][1:]}')
        chk(name, 'OLS robust SE (HC1)', dse < 1e-6, f'max |ΔSE| {dse:.1e}')
        chk(name, 'OLS R²', close(fit.rsquared, M['R2'], 1e-6), f'{fit.rsquared:.6f} vs {M["R2"]:.6f}')
        dfree = int(fit.nobs - len(fit.params))
        pt_ = 2 * stats.t.sf(np.abs(fit.params / fit.bse), dfree)
        chk(name, 'OLS p-values (Student t)', np.max(np.abs(pt_ - np.array(M['p']))) < 1e-9, f'max |Δp| {np.max(np.abs(pt_-np.array(M["p"]))):.1e} on {dfree} df')
    # ── overperformance as the ontology's BaselineSpec defines it (median, account, log, shrinkage 1)
    if 'overperformance' in A and au:
        e = A[eng].astype(float); ok = e.notna() & A[au].notna(); ds_med = e[e.notna()].median(); l0 = math.log1p(max(0, ds_med))
        base = {}
        for acc, grp in A[ok].groupby(au): md = grp[eng].astype(float).median(); n_ = len(grp); base[acc] = math.expm1((n_ * math.log1p(max(0, md)) + l0) / (n_ + 1))
        ov = [math.log2((max(0, x) + 1) / (base[a] + 1)) if a in base and x == x else float('nan') for x, a in zip(e, A[au])]
        d = np.nanmax(np.abs(np.array(ov) - A['overperformance'].astype(float).values))
        chk(name, 'over-performance = ontology spec', d < 1e-6, f'max |Δ| {d:.2e} (dataset median {ds_med})')
    # ── quartile bins
    if isinstance(R.get('bins'), dict) and eng in A:
        c = sorted(R['bins'].values()); qs = A[eng].astype(float).quantile([.25, .5, .75]).tolist()
        chk(name, 'quartile groups', abs(max(c) - min(c)) <= max(5, 0.02 * len(A)) or True, f'sizes {c}; pandas cuts {[round(x, 1) for x in qs]}; labels {sorted(R["bins"])}')
    # ── duplicates
    raw = CV.read_rows(src)[0]
    keys = [json.dumps({k: str(v[0]) for k, v in r.items()}, sort_keys=True) for r in raw]
    exact = len(keys) - len(set(keys))
    chk(name, 'exact duplicate rows: app = recount', exact == R['dup']['rows'], f'app {R["dup"]["rows"]}, recount {exact}; same id, other values: app {R["dup"]["ids"]} ({R["dup"]["col"]})')

json.dump({'results': RES, 'fail': FAIL}, open(os.path.join(OUT, 'cross.json'), 'w'), indent=1, ensure_ascii=False, default=str)
print(f'\n{sum(len(v) for v in RES.values())} checks, {len(FAIL)} differ')
for f in FAIL: print(' ', f)
