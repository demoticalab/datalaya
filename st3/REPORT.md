# Atalaya 0.6: stress test, round 3

Date: 2026-11-22. Scripts in `st3/` (Chromium via Playwright, Python with pandas, scipy and statsmodels). Rounds 1 and 2
are in `st/REPORT.md` and `st2/REPORT.md`.

## What was run

| Test | Scope | Result |
|---|---|---|
| `cross.js` + `cross.py`: independent recomputation | 12 exports loaded through the real file picker. 284 checks on what the app reports: roles, post types, engagement, means and their 95% intervals, medians, totals, rows, monthly/weekly/daily bins, a filtered mean, Pearson and Spearman matrices, OLS coefficients, HC1 robust SEs, R² and p-values, over-performance, quartile groups and duplicate counts. Each is recomputed with pandas/scipy/statsmodels, and roles, post types and engagement are also compared with the ontology's own converter (a second, independent reading of the crosswalk) | 27 differences on the first run; after the fixes 280/284 agree. The other 4 are by design (below). |
| `tz.js`: time zones | Facebook (times without a zone) and Twitter (UTC) opened in browsers set to UTC, Madrid and Los Angeles; "as written" vs "local" mode; CSV export | 2 faults found, both fixed |
| `ux.js`: UX/UI walk | Every step and sub-tab on desktop (dark, light, Spanish) and phone. Probes for horizontal overflow, controls without an accessible name, small targets, clipped labels, tab order, time to first chart | 6 faults fixed; 11 recommendations (below) |
| Earlier rounds, rerun | `st2/full.js` (whole pipeline, every tab, README claims), `st/monkey.js` (1,600 random actions), `st/es_scan.js`, `st/mobile.js`, `st2/big.js` (300,000 posts) | 1 regression found (platform override, fixed); 1 regression on phones (header overflow, fixed) |
| Regression suites | `test_app.js` (53, of which 7 new), `test_regression.js` (329) | all pass |

## Findings

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | High | A platform chosen in the summary bar was kept when another file was loaded: a Reddit file opened after overriding a Twitter file to "Twitter" was read as Twitter (wrong roles, wrong reaction kinds, wrong post types). | Fixed: "Load another file" resets the platform to what the landing page says (auto unless chosen there). |
| 2 | Medium | Telegram: the app used `date`, which is the exporting computer's local time without a zone, instead of `date_unixtime`, which is UTC. In the test file they disagree on 999 of 1,000 rows. | Fixed: when two columns can be the time, one with a zone or an epoch wins (the crosswalk's rule). |
| 3 | Medium | Times written without a zone were exported with a "Z" (CSV, filtered rows, data table), which relabels a wall-clock time as UTC. "Convert to my local time" also shifted them by the browser's offset (+1/+2 h in Madrid, −7/−8 h in Los Angeles), though they carry no instant to convert. | Fixed: each time column records whether it has a zone. Zone-less times are exported as written and never converted. The JSON-LD export says the zone was assumed. |
| 4 | Medium | 95% intervals used 1.96 whatever the group size, so they were too narrow for small groups: 2.2× too narrow at n = 3, 1.3× at n = 6. The mean chart's title promised intervals but drew none; they were only in the tooltip. | Fixed: Student's t (tabled to 30 df, then within 1e-6). Interval whiskers drawn on every mean bar. |
| 5 | Medium | Regression defaults were `text_length` + `word_count` (r ≈ 0.99), so the default finding ("engagement falls with text length"; word count n.s.) was an artefact of splitting one effect. Predictors computed from the target (engagement_z, percentile, baseline, over-performance, components) were offered without warning: R² = 1.000. | Fixed: defaults skip twins and constants. A warning names any predictor computed from the target, and any pair that measures the same thing. |
| 6 | Medium | Phone: the header buttons overflowed the screen by 71 px. This was a regression from adding README. | Fixed: they wrap. |
| 7 | Low | Over-performance used the upper of the two middle values as the dataset median when the number of posts is even, so it differed from the ontology's baseline spec by up to 0.007 (log2). | Fixed: equals the spec on all 12 files. |
| 8 | Low (definition) | Reddit's score (upvotes − downvotes) entered engagement with its sign; the ontology's engagement measure left net scores out. The two disagreed on every Reddit and generic row. | Fixed in both: a net score counts as reactions, floored at 0. The measure's definition in the ontology now says so. App and ontology agree on every row of every file. |
| 9 | Low | Generic files: an author column named `who` was not found; the ontology's fallback name patterns were not used by the app. | Fixed: the app reads them from the ontology. |
| 10 | Low | Weekly series: "the peak is 2026-08-03" named a day for what is a week. | Fixed: "the week of 2026-08-03". |
| 11 | Low | "Refresh charts" shown on Filter and Variables, which have no charts. | Fixed. |
| 12 | Low | The app opened dark whatever the system setting. | Fixed: follows the system's light/dark setting until the theme is toggled. |
| 13 | Low | Summary-bar selects were unstyled (bright native controls in the dark theme). | Fixed. |
| 14 | Low | Accessibility: 9 selects on Explore (4 on most tabs) had no accessible name; screen readers announce "combo box". | Fixed on every step; Data & mapping's per-column table still has 16 (open). |
| 15 | Low | README: paragraphs ran together, and the lead words ("Private by design.", "Size.") were not set apart. | Fixed. |
| 16 | Low | The comments loader threw "done is not a function" when called without a callback. | Fixed. |

**Differences left, by design.**
- TikTok scraper file: the app keeps the 12 repeated rows and warns about them, while the ontology converter merges them (412 vs 400 posts).
- WhatsApp file with no header row: the app names its columns `timestamp`, `message` and so on, while the converter names them `column1`, `column2` and so on.

**What agrees exactly.**
- Means, medians, totals and row counts by group.
- Monthly, weekly (Monday) and daily bins, identical in UTC, Madrid and Los Angeles browsers.
- Filtered means.
- Pearson (|Δr| < 1e-14) and Spearman matrices.
- OLS coefficients, HC1 robust SEs, R² and p-values against statsmodels (|Δ| < 1e-13).
- Engagement per post against the ontology's measure.
- Post types and roles against the ontology's converter.
- Duplicate counts.

**Notes for the methods section.**
- p-values in Regression are normal-based. With the 30-row minimum the difference from t is negligible.
- Spearman ranks each column once and then pairs complete rows. This equals pairwise Spearman when no values are missing (true for all 12 test files). With missing values it can differ slightly; ranking within each pair would be exact.

**Performance (300,000 posts, 122 MB).**

| Step | Round 2 | Round 3 |
|---|---|---|
| Load | 4.4 s | 6.3 s |
| Full text analysis | 27.7 s | 35.4 s |
| Memory at the end | 0.9 GB | 1.1 GB |

The new duplicate check accounts for 0.4 s of the load time. Code that did not change also ran 20–30% slower, so most of the rest is this machine. The README now gives ranges (4–6 s, 30–35 s, about 1 GB).

## UX/UI: open recommendations

1. **Summary bar.** On a phone it takes a full screen before any content. Collapse it to one line ("Facebook · 3,000 posts · Post Created · Page Name · Message · edit") that opens the mapping.
2. **"reactions —".** This field confuses users on platforms with typed reactions (Facebook's Like/Love/…), where it shows a dash. Rename it "emoji reactions column", or hide it when there is none.
3. **Small targets.** 30–90 controls per view are under 28 px tall; touch needs about 44 px. Enlarge at least the step bar, the sub-tabs, the suggestion chips and the view switch on narrow screens.
4. **"Classic tabs".** It still sits in the step bar as a fifth group. Move it into Settings ("show classic tabs").
5. **Empty-state controls.** Sentiment, Topics and Sentiment × topics show their options before there is anything to compare. Show only the call to action until the analysis has run.
6. **Regression predictors.** 40 flat chips. Group them (file counts · text features · time · engagement measures), and grey out the ones computed from the target, which now only get a warning.
7. **Sampling.** When Settings → Performance analyses a sample, not every chart says so (mean bars don't). Show a banner across the steps: "sample of 1,000 of 3,000 posts".
8. **Mean bars.** The chart uses half the width and silently shows the 15 largest of 20 groups. Use the full width and say "15 of 20 groups shown".
9. **"WHAT THIS TAB SHOWS".** It ends in a large empty box holding only "copy". Put copy in the card header.
10. **Insights.** These treat `author_posts` as a "predictor of engagement" ("posts with more author_posts…"). It is an account-level count, so phrase it as account activity or leave it out of driver insights.
11. **Landing.** The demo cards, the most useful thing on a first visit, sit below the parsing options and the paste box. Put them first and fold the options under "file options".

## Subtitle

The current one is "social media data analysis on your own machine · load any export · platform & fields auto-detected · nothing is uploaded". It has four clauses and 108 characters, and wraps to three lines on a phone. The landing page already shows the second and third clauses. Options:

| | English | Spanish |
|---|---|---|
| A (recommended) | Social media analysis that stays on your computer | Análisis de redes sociales que no sale de tu ordenador |
| B | From any platform export to findings, in your browser | De cualquier exportación a resultados, en tu navegador |
| C | A watchtower over public conversation, private by design | Una atalaya sobre la conversación pública, privada por diseño |
| D | Open, reproducible analysis of political communication online | Análisis abierto y reproducible de la comunicación política en redes |
| E | Read the platforms. Keep the data. | Lee las plataformas. Quédate con los datos. |
