#!/usr/bin/env python3
"""Fixtures that exercise the statistics: missing values, tiny groups, heavy ties, negative values,
zero-variance columns, and a 100,000-row file."""
import os, random, datetime
H = os.path.dirname(os.path.abspath(__file__)); FX = os.path.join(H, 'fx'); os.makedirs(FX, exist_ok=True)
random.seed(7)
T0 = datetime.datetime(2026, 1, 1, 8, 0, tzinfo=datetime.timezone.utc)
def when(i, step=37): return (T0 + datetime.timedelta(minutes=i * step)).strftime('%Y-%m-%dT%H:%M:%SZ')

# 1 missing values: every numeric column has holes, in different rows, so pairwise-complete sets differ per pair
hd = 'created_at,user.screen_name,full_text,favorite_count,retweet_count,reply_count,quote_count,impression_count'
rows = []
for i in range(600):
    vals = [i % 97 + 1, i % 53, i % 31, i % 17, (i % 23) * 100]
    out = []
    for j, v in enumerate(vals):
        out.append('' if (i + j * 7) % 11 == 0 else str(v))      # ~9% missing, offset per column
    rows.append(f'{when(i)},@u{i%9},"post {i} about housing and schools",' + ','.join(out))
open(os.path.join(FX, 'missing.csv'), 'w').write(hd + '\n' + '\n'.join(rows) + '\n')

# 2 tiny groups: accounts with 2, 3, 4 and 5 posts (t vs 1.96 matters most here), plus one with a single post
rows = []
i = 0
for acc, n in [('@two', 2), ('@three', 3), ('@four', 4), ('@five', 5), ('@one', 1), ('@big', 40)]:
    for k in range(n):
        rows.append(f'{when(i)},{acc},"post {i} on the budget",{random.randint(0,500)},{random.randint(0,90)},{k},{k%3},{random.randint(100,9000)}')
        i += 1
open(os.path.join(FX, 'tiny_groups.csv'), 'w').write(hd + '\n' + '\n'.join(rows) + '\n')

# 3 heavy ties: Spearman's tie correction and median behaviour
rows = []
for i in range(400):
    rows.append(f'{when(i)},@u{i%4},"post {i} identical wording",{(i%3)*10},{(i%2)*5},{7},{i%2},{1000}')
open(os.path.join(FX, 'ties.csv'), 'w').write(hd + '\n' + '\n'.join(rows) + '\n')

# 4 negative values and zero variance: a Reddit-style export with negative scores and two constant columns
hd2 = 'created_utc,author,selftext,title,subreddit,score,num_comments,upvote_ratio,const_zero,const_five'
rows = []
for i in range(500):
    sc = random.randint(-200, 900)
    rows.append(f'{int((T0+datetime.timedelta(minutes=i*41)).timestamp())},u{i%7},"body {i}","title {i}",politics,{sc},{i%40},{round(random.uniform(0,1),2)},0,5')
open(os.path.join(FX, 'negative_const.csv'), 'w').write(hd2 + '\n' + '\n'.join(rows) + '\n')

# 5 a 100,000-row file, with skew and a few missing values, to time the exact Spearman path
rows = []
for i in range(100000):
    fav = int(abs(random.gauss(0, 1)) ** 3 * 50)
    rows.append(f'{when(i,3)},@u{i%120},"post {i} about {"housing" if i%2 else "climate"} and the vote",'
                f'{fav},{fav//7},{i%19},{i%5},{"" if i%997==0 else fav*13+5}')
open(os.path.join(FX, 'big100k.csv'), 'w').write(hd + '\n' + '\n'.join(rows) + '\n')
for f in ('missing.csv', 'tiny_groups.csv', 'ties.csv', 'negative_const.csv', 'big100k.csv'):
    print(f, round(os.path.getsize(os.path.join(FX, f)) / 1024), 'kB')
