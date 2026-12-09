#!/usr/bin/env python3
"""The two fixtures that are too large to keep in the repository.

rc/fx/huge.csv    ~290 MB, 1.73 M rows of a generic export: how the parser behaves when the file is
                  far larger than the tab it is opened in. Used by rc/w5_hostile.js.
fx/twitter_100000.csv  ~12 MB, 100 k rows of an X export: the load-progress and async-load checks in
                  test_regression.js, which assert exactly 100 000 rows.
st2/big300k.csv   ~115 MB, 300 k rows of an X export with Spanish campaign text: the timing run in
                  st2/big.js, which measures parse, finalize and first draw.

Both are deterministic: the same seed gives the same bytes, so a timing run is comparable between
machines. Run it from the repository root, or from anywhere — the paths are worked out from this file.
"""
import os, random, sys

H = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(H)
FX = os.path.join(H, 'fx')


def huge(path, rows=1734105):
    """One long row repeated: the point is the byte count, not the variety."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    body = ('2026-01-05 10:00,user7,"' + 'palabra ' * 18 + '",42\n')
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write('when,who,what,likes\n')
        chunk = body * 1000
        for _ in range(rows // 1000):
            f.write(chunk)
        f.write(body * (rows % 1000))


def big300k(path, rows=300000):
    """An X export with campaign vocabulary, so the text analysis has something to do."""
    random.seed(7)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    words = ['migración', 'sanidad', 'impuestos', 'jóvenes', 'alquiler', 'educación', 'energía',
             'pensiones', 'guerra', 'derechos', 'empleo', 'vivienda', 'corrupción', 'libertad',
             'futuro', 'crisis', 'reforma', 'presupuesto', 'inflación', 'campaña']
    users = ['cuenta%02d' % i for i in range(40)]
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write('created_at,full_text,user.screen_name,favorite_count,retweet_count,reply_count\n')
        out = []
        for i in range(rows):
            t = '2026-%02d-%02dT%02d:%02d:00Z' % (1 + i % 3, 1 + i % 28, i % 24, i % 60)
            text = ' '.join(random.choice(words) for _ in range(random.randint(20, 52)))
            out.append('%s,%s,%s,%d,%d,%d\n' % (t, text, random.choice(users),
                                                random.randint(0, 5000), random.randint(0, 900),
                                                random.randint(0, 300)))
            if len(out) == 20000:
                f.write(''.join(out)); out = []
        f.write(''.join(out))


def twitter_100k(path, rows=100000):
    """The same columns as fx/twitter_1000.csv, so field detection lands on full_text."""
    random.seed(11)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    words = ['policy', 'campaign', 'housing', 'health', 'climate', 'jobs', 'rights', 'budget',
             'election', 'reform', 'energy', 'schools', 'transport', 'wages', 'tax', 'care']
    users = ['calm_%02d' % i for i in range(30)] + ['loud_%02d' % i for i in range(30)]
    langs = ['en'] * 7 + ['es', 'fr', 'de']
    with open(path, 'w', encoding='utf-8', newline='') as f:
        f.write('id,created_at,full_text,user.screen_name,favorite_count,retweet_count,'
                'reply_count,impression_count,lang,hashtags\n')
        out = []
        for i in range(rows):
            t = '2026-%02d-%02dT%02d:%02d:00Z' % (1 + i % 6, 1 + i % 28, i % 24, i % 60)
            text = ' '.join(random.choice(words) for _ in range(random.randint(6, 22)))
            out.append('%d,%s,"%s",%s,%d,%d,%d,%d,%s,\n' % (
                180000000000 + i, t, text, random.choice(users), random.randint(0, 900),
                random.randint(0, 300), random.randint(0, 120), random.randint(100, 40000),
                random.choice(langs)))
            if len(out) == 20000:
                f.write(''.join(out)); out = []
        f.write(''.join(out))


if __name__ == '__main__':
    want = sys.argv[1:] or ['twitter100k']
    if 'huge' in want:
        p = os.path.join(FX, 'huge.csv'); huge(p)
        print('rc/fx/huge.csv      %.0f MB' % (os.path.getsize(p) / 1e6))
    if 'twitter100k' in want:
        p = os.path.join(ROOT, 'fx', 'twitter_100000.csv'); twitter_100k(p)
        print('fx/twitter_100000.csv   %.0f MB' % (os.path.getsize(p) / 1e6))
    if 'big300k' in want:
        p = os.path.join(ROOT, 'st2', 'big300k.csv'); big300k(p)
        print('st2/big300k.csv     %.0f MB' % (os.path.getsize(p) / 1e6))
