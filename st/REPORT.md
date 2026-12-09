# BAtalaya BA 0.1 — stress test

Date: 2026-11-20 · build tested: batalaya.html (BA 0.1) · tests in this folder, run with Node + Playwright (Chromium) and jsdom.

## What was run

| Test | Scope | Result |
|---|---|---|
| `sweep_ba.js` — every measure × every "by" (sampled) × split × chart/table/posts × mean/median/total | 22 files: 10 platform exports, 11 malformed CSVs (BOM, Latin-1, semicolon, euro decimals, duplicates, newlines in cells, no header, sparse, single column, mixed timestamps, URLs only), a topics file; plus the Facebook demo | 14,140 sentences drawn; 320 problem results in 9 files. After the fixes, the 10 affected inputs were run again (6,608 sentences): 0 problems |
| `adv.js` — hostile and edge input | markup in column names and values, 2-row file, no date/no text, constant and all-missing columns, 5,000-value category, CSV-formula cells, file that already has `post_type`/`post_kind`/`engagement`, every malformed formula/keyword/recode, state across files, EN→ES→EN, all rows filtered out, by = split, JSON-LD under filters | 24/24 after fixes (8 findings before) |
| `monkey.js` — random clicking | 1,600 actions over four demos: sentence selects, views, suggestions, chart clicks, selection bar, steps, sub-tabs | no page error, no error card |
| `oracle.js` — numbers vs pandas/scipy | means, medians, monthly totals, post-type counts, χ² and Kruskal–Wallis | means, medians, totals, counts identical; tests disagreed because they ran on the largest groups only — now stated |
| `perf.js` — 100,000 posts | Twitter and Reddit exports | load 2.0–3.1 s; any sentence 20–120 ms (posts view 0.8–1.5 s); new variable 0.5–1.7 s; Correlate 1.7–2.5 s; CSV export of all columns 1.3–1.5 s (30–47 MB) |
| `es_scan.js` — Spanish interface | Explore with every suggestion and view, Variables, new-variable forms | three English leftovers, fixed |
| `mobile.js` — iPhone 13 width | Explore, Variables, Correlate, README, Filter | Variables tables overflowed the page; fixed |
| regression | `test_regression.js` (329 checks), `test_app.js` (42) | all pass |

## Findings

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | High | Links, identifiers and near-unique labels (url, uri, permalink, shortCode, videoId, cid…) were offered as categories, so 130 sentences drew empty charts ("Too few posts per group") | Fixed: left out of the lists (URL columns, and categories with > 200 values covering > 90 % of rows) |
| 2 | High | A file that already has a `post_type` (or `post_kind`) column got a second column with the same name; the profile then read the wrong one | Fixed: the derived column takes a free name and the profile follows it |
| 3 | High | Statistical tests ran on the largest groups only (15 for means, 12 for mixes) without saying so: H = 1,130 on 15 accounts against 1,342 on all 20; χ² df 33 against 57 | Fixed: the subtitle states "tested on the 15 largest of 20 groups" |
| 4 | Medium | Numbers that never vary (e.g. mentions = 0 everywhere) were offered and produced "Pearson r = NaN" in 190 sentences | Fixed: left out of the lists |
| 5 | Medium | Variables created on one file were still listed after loading another | Fixed |
| 6 | Medium | Formula errors showed JavaScript's message ("Unexpected token ';'") | Fixed: a readable message in EN/ES |
| 7 | Medium | Formula could not use a column whose name contains brackets (`likes [total]`) | Fixed: longest-name match |
| 8 | Medium | Bins on a constant column made one group labelled "2 · ≥ 7"; on an all-missing column the message said "choose a numeric column" | Fixed: "every value falls in one group" / "this column has no numbers" |
| 9 | Low | A keyword that is only `*` matched every post | Fixed: refused |
| 10 | Low | By and Split could end up on the same column (via a state change), drawing a meaningless 100 % bar | Fixed: split is cleared |
| 11 | Low | Number-against-number sentences were titled "Mean per post of X by Y" | Fixed: "X against Y" |
| 12 | Low | Spanish leftovers: "against", "% of each group’s posts", "3-bin rolling mean" | Fixed |
| 13 | Low | Variables tables overflowed the page on phones | Fixed |
| 14 | Low | Demo text wrote ordinals as "the 1th, 2th, 3th" | Fixed |

## Checked and sound

- No markup from column names or values runs anywhere in the four steps (XSS fixture).
- CSV export neutralises cells that would start a spreadsheet formula (= @ + with text); numbers like +1 stay numbers.
- JSON-LD export follows the filters and parses as valid JSON.
- Every row filtered out: Explore, Variables and Correlate show an empty state, no error.
- Files without dates or text open on a valid sentence; post type is "other" when nothing describes it.
- Formulas are tokenised against a whitelist: `alert(1)`, `;`, unknown names are refused before anything is compiled.

## Still open

- Picking a group by clicking works on bars, not on time lines.
- Post-type values and the recipe of created variables stay in English inside the data.
- `post_kind` (original / reply / repost) only appears when an export carries reply or repost columns; none of the demos does.
- One inherited WAtalaya engine test expects the app to open on WAtalaya's Analyse tab; BAtalaya opens on Explore by design.
