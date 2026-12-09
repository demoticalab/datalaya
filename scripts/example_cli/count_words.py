"""Example lab script: reads a CSV with `id` and `text`, writes `id` and `text_length_words`.
Runs on its own too:  python count_words.py --in posts.csv --out counts.csv
Printing `PROGRESS done/total stage` lines lets the bridge show a moving progress bar."""
import argparse, csv, re, sys

ap = argparse.ArgumentParser()
ap.add_argument("--in", dest="inp", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--min-length", type=int, default=1)
a = ap.parse_args()

csv.field_size_limit(sys.maxsize)
with open(a.inp, newline="", encoding="utf-8") as f:
    rows = list(csv.DictReader(f))
word = re.compile(r"\w+", re.UNICODE)
with open(a.out, "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["id", "text_length_words"])
    for i, r in enumerate(rows, 1):
        n = sum(1 for t in word.findall(r.get("text", "")) if len(t) >= a.min_length)
        w.writerow([r["id"], n])
        if i % 500 == 0 or i == len(rows):
            print(f"PROGRESS {i}/{len(rows)} counting words", flush=True)
