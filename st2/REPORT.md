# BAtalaya BA 0.1 — stress test, round 2

Date: 2026-11-21 · scripts in `st2/` (Chromium via Playwright). Round 1 is in `st/REPORT.md`.

## What was run

| Test | Scope | Result |
|---|---|---|
| `full.js` — the whole pipeline | Facebook, Twitter, TikTok, Instagram, Reddit demos: every tab of every step before any analysis; then built-in text analysis, function classification and actor registry; every tab again; 99 sentences per demo with sentiment, emotion, topic, function and actor variables in chart, table and posts views; Data & mapping overrides (platform, column type); a created variable as a filter; Settings → Performance sampling; local time; PDF report; every tab in Spanish | every tab clean before and after the analyses, in both languages; 495 annotated sentences clean; report captured 22 cards, none blank |
| `claims2.js` — the README's "How it works" | platform, header, time/text/author columns and types on 26 exports and malformed files; nested JSON; Telegram reactions; CAP topics as names, codes, EN and ES; analyzer columns; Sentiment × topics | all claims hold (details below) |
| network audit | every request during a full session, including the Images tab | 0 requests leave the page |
| `big.js` — 300,000 posts of heavy text | 122 MB CSV through the real file picker | load 4.4 s · heap 0.5 GB → 0.9 GB after text analysis · sentence 0.08 s · keyword variable 4.1 s · Relate 6.5 s · full text analysis 27.7 s · no crash |
| regression | `test_regression.js` (329), `test_app.js` (42), round-1 `adv.js` (24) | all pass |

## Findings

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | High | The Filter's "is" splits the value on commas, so any value that holds a comma could not be selected — CAP topics such as "12 Law, crime & family" or "15 Banking, finance & commerce" matched 0 posts | Fixed: the whole value is tried first, then the comma-separated list (77 posts now match) |
| 2 | Medium | Number → groups labels used thousands separators ("≥ 1,354"), so filtering on a created bin matched 0 posts | Fixed: labels without separators ("≥ 1354") |
| 3 | Low | The responses loader called `onError` without checking it was given, so a caller without an error handler got "onError is not a function" instead of the real error | Fixed |
| 4 | Low | Landing help and two help texts named a script that was renamed (`social_sentiment_analyzer.py` → `atalaya_prep.py`) and a tab that is now "Sentiment × topics" | Fixed in both languages |
| 5 | Open | A file with 300 exact duplicate rows is analysed as 1,300 posts; nothing warns about duplicates | Open: needs a decision (warn, or drop duplicates on request) |
| 6 | Note | A file with no header row cannot be recognised as a platform (its columns have no names), so it is read as "generic"; the rows, the date, the text and the types are still found | By design |

## The README's claims, checked

- Delimiter (comma, semicolon, tab, pipe), BOM, Latin-1 and missing header row: all 26 files read with the right number of rows; the header row is inferred (no row lost on the header-less file).
- Platform: 25 of 26 identified as expected; the header-less file is "generic" (note 6).
- Time, text and author columns found on every platform export; types time, number, category, text, list, reactions, id, bool and empty all occur.
- Nested JSON flattened (`caption.hashtags`, `authorMeta.name`, `record.text`); Telegram reactions read as `👍:10 😡:3`.
- CAP topics given as English names, Spanish names and codes (3, 7, 12) normalised to five topics; analyzer columns (sentiment_score, valence, arousal, emotions) detected as "from the file" and compared on Sentiment × topics.
- Times: as written (UTC when zoned) or converted to local time.
- Privacy: no request leaves the page in a full session.
- Size: measured above; 300,000 posts worked on this machine. The README keeps the warning about 300–500k rows of heavy text because memory depends on the browser and the computer.
