#!/usr/bin/env python3
"""
datalaya_prep.py — transformer pre-processing for Datalaya
=========================================================

Reads a social-media export (CSV / TSV / JSON / JSONL), runs transformer-based
sentiment and emotion classification over the text column, and writes a CSV with
the analysis columns Datalaya recognises natively (sentiment_score, negative/
neutral/positive_prob, the six Ekman emotions, emotion_neutral, alr_*,
dominant_emotion_all, emotion_max_prob, valence, arousal, nlp_lang, empty_text).

valence and arousal (0–1) are derived, not separately measured: valence rescales the sentiment
score; arousal is the emotion probabilities projected onto fixed category centroids on Russell's
circumplex. They exist so Datalaya's affect circumplex can draw from model output.

Load the output file in Datalaya: every tab works identically, but the labels
come from transformers instead of the built-in dictionary (better handling of
sarcasm, slang, irony; publication-grade accuracy).

Install (once):
    pip install pandas numpy transformers torch
    # GPU strongly recommended for >50k rows; Apple Silicon: torch with MPS works.

Typical use:
    python datalaya_prep.py tweets.csv
    python datalaya_prep.py export.jsonl --text-col full_text -o tweets_analysed.csv
    python datalaya_prep.py posts.csv --no-emotion            # sentiment only (faster)
    python datalaya_prep.py posts.csv --sample 500            # quick trial run
    python datalaya_prep.py posts.csv --engine stub           # pipeline test, no models

Default models (both tweet-tuned, EN+ES):
  sentiment: cardiffnlp/twitter-xlm-roberta-base-sentiment   (multilingual, 3-class)
  emotion:   pysentimiento/robertuito-emotion-analysis       (Spanish; for English
             corpora pass e.g. --emotion-model j-hartmann/emotion-english-distilroberta-base)
Any HuggingFace text-classification model works: labels are read from the model
config and mapped by name (negative/neutral/positive; anger/disgust/fear/joy/
sadness/surprise/others), so you can swap in whatever your field trusts.
"""
import argparse, json, math, os, re, sys, hashlib

# ---------------------------------------------------------------- I/O --------
def read_table(path, records_key=None):
    import pandas as pd
    low = path.lower()
    if low.endswith(('.jsonl', '.ndjson')):
        rows = []
        with open(path, encoding='utf-8', errors='replace') as f:
            for line in f:
                line = line.strip()
                if line:
                    try: rows.append(json.loads(line))
                    except json.JSONDecodeError: pass
        return pd.json_normalize(rows)
    if low.endswith('.json'):
        with open(path, encoding='utf-8', errors='replace') as f:
            data = json.load(f)
        if isinstance(data, dict):
            key = records_key or next((k for k in ('messages','data','items','records','posts','results')
                                       if isinstance(data.get(k), list)), None)
            if key is None:
                sys.exit(f"JSON object has no obvious records list — pass --records-key "
                         f"(top-level keys: {list(data)[:12]})")
            data = data[key]
        return pd.json_normalize(data)
    sep = '\t' if low.endswith(('.tsv', '.tab')) else None
    return pd.read_csv(path, sep=sep, engine='python', dtype=str, keep_default_na=False,
                       on_bad_lines='skip')

TEXT_HINTS = re.compile(r'(full_?text|selftext|^text$|^body$|message|caption|^content$|'
                        r'description|title|tweet|post_?text|rawcontent)', re.I)
URLISH = re.compile(r'^(https?://|www\.)', re.I)

def pick_text_col(df):
    best, score = None, -1.0
    for c in df.columns:
        s = df[c].astype(str)
        sample = s.head(500)
        if not len(sample): continue
        urlish = sample.str.match(URLISH).mean()
        if urlish > 0.5: continue
        avg = sample.str.len().mean()
        sc = avg + (500 if TEXT_HINTS.search(str(c)) else 0)
        if sc > score: best, score = c, sc
    return best

# ------------------------------------------------- language (stopword) -------
EN_STOP = set('the of and to a in is that it for on with as was at by this be are from or an have not but what all were when we there can'.split())
ES_STOP = set('de la que el en y a los del se las por un para con no una su al es lo como más pero sus le ya o fue este sí porque esta son'.split())
WORD_RE = re.compile(r"[a-záéíóúüñ']+", re.I)

def detect_lang(text):
    words = WORD_RE.findall(text.lower())[:60]
    if not words: return 'und'
    en = sum(w in EN_STOP for w in words); es = sum(w in ES_STOP for w in words)
    if en == es == 0: return 'und'
    return 'en' if en > es else 'es' if es > en else 'und'

# ------------------------------------------------------- engines -------------
SENT_MAP = {'negative':'negative_prob','neg':'negative_prob','label_0':'negative_prob',
            'neutral':'neutral_prob','neu':'neutral_prob','label_1':'neutral_prob',
            'positive':'positive_prob','pos':'positive_prob','label_2':'positive_prob'}
EKMAN = ['anger','disgust','fear','joy','sadness','surprise']
EMO_MAP = {**{e: e for e in EKMAN},
           'others':'emotion_neutral','other':'emotion_neutral','neutral':'emotion_neutral',
           'happiness':'joy','sad':'sadness','angry':'anger','love':'joy','optimism':'joy'}

class HFClassifier:
    def __init__(self, model_name, device, max_length):
        from transformers import AutoTokenizer, AutoModelForSequenceClassification
        import torch
        self.torch = torch
        self.tok = AutoTokenizer.from_pretrained(model_name)
        self.model = AutoModelForSequenceClassification.from_pretrained(model_name)
        self.model.eval().to(device)
        self.device, self.max_length = device, max_length
        self.labels = [self.model.config.id2label[i].lower()
                       for i in range(self.model.config.num_labels)]
    def predict(self, texts):
        t = self.torch
        enc = self.tok(texts, truncation=True, max_length=self.max_length,
                       padding=True, return_tensors='pt').to(self.device)
        with t.no_grad():
            probs = t.softmax(self.model(**enc).logits, dim=-1).cpu().numpy()
        return probs  # (n, num_labels)

class StubClassifier:
    """Deterministic pseudo-probabilities keyed on the text hash — for testing the
    pipeline end to end without downloading any model. NOT real analysis."""
    def __init__(self, labels): self.labels = labels
    def predict(self, texts):
        import numpy as np
        out = []
        for txt in texts:
            hsh = hashlib.md5(txt.encode('utf-8', 'ignore')).digest()
            raw = [hsh[i] + 1 for i in range(len(self.labels))]
            s = sum(raw); out.append([v / s for v in raw])
        return np.asarray(out)

def pick_device(arg):
    if arg != 'auto': return arg
    try:
        import torch
        if torch.cuda.is_available(): return 'cuda'
        if getattr(torch.backends, 'mps', None) and torch.backends.mps.is_available(): return 'mps'
    except Exception: pass
    return 'cpu'

# ------------------------------------------------------- core ---------------
# Approximate arousal of each emotion category on Russell's circumplex (0 = calm, 1 = excited).
# Arousal is projected from the emotion probabilities onto these fixed centroids, so it is a
# dimensional *summary* of the categorical model, not a separate measurement — and it is
# documented as such wherever it is reported.
AROUSAL_CENTROID = {'anger': .80, 'fear': .80, 'surprise': .80, 'joy': .60,
                    'disgust': .55, 'sadness': .25, 'emotion_neutral': .30}

def analyse(df, tcol, engine='transformers', sentiment_model='cardiffnlp/twitter-xlm-roberta-base-sentiment',
            emotion_model='pysentimiento/robertuito-emotion-analysis', no_emotion=False, batch=32,
            max_length=128, device='auto', progress=None, log=print):
    """Add Datalaya's analysis columns to df (in place) and return it.

    Shared by the command line (main) and the bridge script (scripts/prep/run.py), so a file
    prepared either way carries identical columns. `progress(done, total, stage)` is called as
    batches complete; `log` receives one-line status messages. Raises ValueError with a plain
    sentence when a model's labels cannot be mapped — the bridge shows it verbatim."""
    import numpy as np
    n = len(df)
    pre = set(df.columns)          # columns the caller brought; never overwritten
    texts = df[tcol].astype(str).fillna('')
    empty = texts.str.strip().eq('')
    df['empty_text'] = empty.astype(int)
    df['nlp_lang'] = [('' if e else detect_lang(t)) for t, e in zip(texts, empty)]

    dev = pick_device(device)
    if engine == 'transformers':
        log(f"device: {dev} · loading {sentiment_model} …")
        sent = HFClassifier(sentiment_model, dev, max_length)
        emo = None
        if not no_emotion:
            log(f"loading {emotion_model} …")
            emo = HFClassifier(emotion_model, dev, max_length)
    else:
        sent = StubClassifier(['negative', 'neutral', 'positive'])
        emo = None if no_emotion else StubClassifier(EKMAN + ['others'])

    todo = [i for i, e in enumerate(empty) if not e]
    txt_list = texts.tolist()
    passes = 1 if emo is None else 2

    def run(clf, name, k):
        probs = np.full((n, len(clf.labels)), np.nan)
        for s0 in range(0, len(todo), batch):
            idx = todo[s0:s0 + batch]
            probs[idx] = clf.predict([txt_list[i][:2000] for i in idx])
            done = s0 + len(idx)
            if progress:
                progress(k * len(todo) + done, passes * len(todo), name)
        return probs

    # ---- sentiment ----
    sp = run(sent, 'sentiment', 0)
    cols = {}
    for j, lab in enumerate(sent.labels):
        tgt = SENT_MAP.get(lab)
        if tgt: cols[tgt] = sp[:, j]
    missing = {'negative_prob', 'positive_prob'} - set(cols)
    if missing:
        raise ValueError(f"Sentiment model labels {sent.labels} could not be mapped "
                         f"(need negative/neutral/positive) — missing {sorted(missing)}")
    cols.setdefault('neutral_prob', 1 - cols['negative_prob'] - cols['positive_prob'])
    cols['sentiment_score'] = cols['positive_prob'] - cols['negative_prob']
    for k, v in cols.items(): df[k] = np.round(v, 5)

    # ---- emotion ----
    if emo is not None:
        ep = run(emo, 'emotion', 1)
        acc = {}
        for j, lab in enumerate(emo.labels):
            tgt = EMO_MAP.get(lab)
            if tgt is None:
                log(f"note: emotion label {lab!r} has no Ekman mapping — skipped")
                continue
            acc[tgt] = acc.get(tgt, 0) + ep[:, j]
        present = [e for e in EKMAN if e in acc]
        if not present:
            raise ValueError(f"Emotion model labels {emo.labels} could not be mapped to Ekman emotions")
        for e in present: df[e] = np.round(acc[e], 5)
        if 'emotion_neutral' in acc: df['emotion_neutral'] = np.round(acc['emotion_neutral'], 5)
        mat = np.vstack([acc[e] for e in present] +
                        ([acc['emotion_neutral']] if 'emotion_neutral' in acc else [])).T
        names = present + (['emotion_neutral'] if 'emotion_neutral' in acc else [])
        arg = np.nanargmax(np.where(np.isnan(mat), -1, mat), axis=1)
        dom = np.array([names[a] if not np.isnan(mat[i]).all() else '' for i, a in enumerate(arg)])
        dom[np.array(empty)] = ''
        dom = np.where(dom == 'emotion_neutral', 'neutral', dom)
        df['dominant_emotion_all'] = dom
        df['emotion_max_prob'] = np.round(np.nanmax(np.where(np.isnan(mat), 0, mat), axis=1), 5)
        if 'emotion_neutral' in acc:
            base = np.clip(acc['emotion_neutral'], 1e-6, None)
            for e in present:
                df['alr_' + e] = np.round(np.log(np.clip(acc[e], 1e-6, None) / base), 5)
        # ---- valence / arousal on 0–1, for the circumplex ----
        # valence rescales the sentiment score; arousal is the probability-weighted mean of the
        # category centroids above (renormalised over the categories the model actually has)
        w = np.vstack([acc[k] for k in names]).T
        a = np.array([AROUSAL_CENTROID.get(k, .5) for k in names])
        tot = np.nansum(w, axis=1)
        aro = np.where(tot > 0, np.nansum(w * a, axis=1) / np.where(tot > 0, tot, 1), np.nan)
        val = (cols['sentiment_score'] + 1) / 2
        aro[np.array(empty)] = np.nan
        val = np.where(np.array(empty), np.nan, val)
        for nm, v in (('valence', val), ('arousal', aro)):
            if nm in pre:
                log(f"note: the input already has a {nm!r} column — left as it is, not overwritten")
                continue
            df[nm] = np.round(v, 5)
    df.attrs['model'] = ('stub (deterministic noise, not analysis)' if engine == 'stub' else
                         sentiment_model + ('' if no_emotion else ' + ' + emotion_model))
    return df

# ---------------------------------------------------------------- main -------
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('input')
    ap.add_argument('-o', '--out', help='output CSV (default: <input>_analysed.csv)')
    ap.add_argument('--text-col', help='text column (default: auto-detect)')
    ap.add_argument('--records-key', help='key of the records list in a JSON object')
    ap.add_argument('--sentiment-model', default='cardiffnlp/twitter-xlm-roberta-base-sentiment')
    ap.add_argument('--emotion-model', default='pysentimiento/robertuito-emotion-analysis')
    ap.add_argument('--no-emotion', action='store_true', help='skip emotion classification')
    ap.add_argument('--batch', type=int, default=32)
    ap.add_argument('--max-length', type=int, default=128)
    ap.add_argument('--device', default='auto', help='auto | cuda | mps | cpu')
    ap.add_argument('--sample', type=int, help='analyse only the first N rows (trial runs)')
    ap.add_argument('--engine', choices=['transformers', 'stub'], default='transformers')
    args = ap.parse_args()

    import numpy as np, pandas as pd
    df = read_table(args.input, args.records_key)
    if args.sample: df = df.head(args.sample).copy()
    n = len(df)
    tcol = args.text_col or pick_text_col(df)
    if not tcol or tcol not in df.columns:
        sys.exit(f"Could not find the text column — pass --text-col (columns: {list(df.columns)[:20]})")
    texts = df[tcol].astype(str).fillna('')
    print(f"{n:,} rows · text column: {tcol!r} · engine: {args.engine}")

    def bar(done, total, stage):
        if done % (args.batch * 20) < args.batch or done == total:
            print(f"\r{stage}: {done:,}/{total:,} ({done / max(1, total) * 100:.0f}%)", end='', flush=True)
    try:
        analyse(df, tcol, engine=args.engine, sentiment_model=args.sentiment_model,
                emotion_model=args.emotion_model, no_emotion=args.no_emotion, batch=args.batch,
                max_length=args.max_length, device=args.device, progress=bar)
    except ValueError as e:
        sys.exit(str(e))
    print()

    out = args.out or re.sub(r'\.[a-z0-9]+$', '', args.input, flags=re.I) + '_analysed.csv'
    df.to_csv(out, index=False)
    kept = [c for c in df.columns if c in
            ('sentiment_score','negative_prob','neutral_prob','positive_prob',
             'dominant_emotion_all','emotion_max_prob','nlp_lang','empty_text')
            or c in EKMAN or c.startswith('alr_') or c in ('emotion_neutral', 'valence', 'arousal')]
    print(f"\nwrote {out} ({n:,} rows; added: {', '.join(kept)})")
    print("Open it in Datalaya — the analysis columns are recognised automatically "
          "(platform detection, topics and every tab work as usual).")
    if args.engine == 'stub':
        print("⚠ stub engine: the scores are deterministic noise for pipeline testing, not analysis.")

if __name__ == '__main__':
    main()
