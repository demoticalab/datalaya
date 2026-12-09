# Datalaya

**Explore social media data in your browser — one HTML file, nothing uploaded.**
*Explora datos de redes sociales en tu navegador — un archivo HTML, sin subir nada.*

Datalaya is one HTML file. Open it in a browser, drop in an export from Twitter/X, Reddit, YouTube,
Instagram, TikTok, Facebook, Telegram, WhatsApp, Mastodon, Bluesky — or any table — and it reads the
file, works out what the columns mean, and gives you descriptive statistics, tests, correlations,
regressions, sentiment and topic analysis, and a report you can cite. The data never leave the tab.

[![checks](https://github.com/PLACEHOLDER_GH_OWNER/datalaya/actions/workflows/checks.yml/badge.svg)](https://github.com/PLACEHOLDER_GH_OWNER/datalaya/actions/workflows/checks.yml)
[![licence: EUPL-1.2](https://img.shields.io/badge/licence-EUPL--1.2-blue.svg)](LICENSE)
[![ontology: CC BY 4.0](https://img.shields.io/badge/ontology-CC%20BY%204.0-blue.svg)](LICENSE-ONTOLOGY)

- **Get it:** the [latest release](https://github.com/PLACEHOLDER_GH_OWNER/datalaya/releases/latest),
  or `datalaya.html` from this repository. One file, about 1.2 MB.
- **Verify:** `sha256sum -c SHA256SUMS.txt` against the checksum in the release.
- **Open:** double-click it. No installation, no account, no server, no internet connection.
- **Try it first:** <https://PLACEHOLDER_GH_OWNER.github.io/datalaya/>
- **Interface:** English and Spanish.

## Why one file

A study has to be reproducible years later, by someone who does not have your laptop. A single HTML
file with no dependencies can be deposited in a repository, attached to a paper, and opened long after
the services it reads have changed. Nothing can expire, nothing phones home, and there is no version of
the pipeline to reconstruct: the file *is* the pipeline.

## Privacy

Everything — parsing, statistics, the built-in sentiment and topic analysis, the charts, the PDF — runs
in your browser. The page declares a Content Security Policy that permits network connections **only to
your own machine**, so even a defect in the code could not send your data to a server. Two things reach
the network, both off unless you choose them: the Images tab, which fetches image addresses found in
your data, and the optional bridge to a language model running on your own computer.

For ethics committees and data management plans, see [`docs/DATA_PROTECTION.md`](docs/DATA_PROTECTION.md).

## What it does

| Step | |
|---|---|
| **1 Filter** | Dates, text search and column filters; the row count is always in view. |
| **2 Variables** | Every attribute of a post, where it came from, and how to add what is missing. Create new variables with a formula, bins, keywords or a recode; export as CSV. |
| **3 Analyse** | Explore builds one sentence — *median engagement by account, per month* — and draws it. Then text analysis, sentiment, topics, sentiment × topics, communicative functions, and the audience's replies. |
| **4 Relate** | Correlations (Pearson and Spearman, pairwise) and regression (OLS, robust standard errors, fixed effects, log targets, categorical predictors). |

Results carry what they rest on: group sizes, confidence intervals, the test used and its p-value,
and a sentence that says what the numbers show. The PDF report collects the figures with a methods
paragraph you can paste into a paper.

## Reproducing an analysis

Every step writes to an **analysis spec**: a JSON file holding the mapping, the filters, the created
variables, the options of every step and the methods used. Share it with the data file and anyone can
press *⬆ load spec* and get the same figures. This is tested: the six built-in demos reproduce every
card exactly after a reload.

## The ontology

Platforms name the same things differently — a like, a digg, a favourite, an upvote. Datalaya normalises
them through the **Datalaya ontology** (v0.6), written in LinkML, with OWL, SHACL and JSON Schema
generated from it: <https://w3id.org/datalaya/ontology>. The app's field detection is generated from the
ontology's crosswalk, so adding an export format is a few lines of data, not code. The JSON-LD export
writes posts as ontology records with resolvable identifiers.

## Size and speed

Comfortable to about 100,000 rows; usable to 300,000. A 300,000-row file loads in 4–6 seconds; the full
built-in text analysis takes 30–35 seconds and the tab then uses about 1 GB of memory. Beyond roughly
500,000 rows of heavy text a browser tab can run out of memory — use *Settings → Performance* to
analyse a random sample, which every step then says it is doing.

## Browsers

Chrome, Edge and other Chromium browsers from version 111; Firefox from 115; Safari from 16.4. Tested
here in Chromium on desktop, phone and tablet; Firefox and WebKit were checked by auditing every web
platform feature the page uses against the versions that first supported them. Run the suites yourself
with `npm test` after `npx playwright install firefox webkit`.

## Accessibility

Keyboard operable throughout, with a visible focus ring; every control has a name; charts carry a text
description and the table behind them is one button away; touch targets are at least 44 px on touch
screens; text meets WCAG 2.2 AA contrast in both themes. axe-core reports no violations on any step, in
either theme, in either language. If you meet a barrier, that is a bug — please report it.

## Citing

If Datalaya contributed to a publication, please cite the software and the ontology. `CITATION.cff`
holds the machine-readable form; the archived release has a DOI.

> Gerbaudo, P. (2026). *Datalaya: explore social media data in your browser*
> (version 1.0) [Computer software]. Zenodo. PLACEHOLDER_DOI

> Gerbaudo, P. (2026). *Datalaya ontology* (version 0.6). <https://w3id.org/datalaya/ontology>

In the methods section, the application writes the paragraph for you: *Settings → methods text*, or the
first page of the PDF report. It names the version and the build date, so a figure can be traced to the
exact file that drew it.

## Working on it

```sh
git clone https://github.com/PLACEHOLDER_GH_OWNER/datalaya.git
cd datalaya
npm install                     # jsdom and playwright, for the checks only
npm run fixtures                # regenerates the test files too large to store here
npm test                        # 69 application checks, then 331 regression checks
```

`datalaya.html` is the application and the thing you ship, but three of its blocks are generated and
spliced in, so edit the source and rebuild rather than editing those blocks in the page:

| What | Source | Rebuild with |
|---|---|---|
| The analysis engine | `datalaya_engine.js` | `python3 splice_ba.py` |
| Platforms, roles, reactions, measures | `ontology/datalaya_data.yaml` | `python3 gen_onto.py && python3 splice_onto.py datalaya.html` |
| Spanish strings | `tr1.py` … `tr11.py` | `python3 gen_i18n.py && python3 splice_i18n.py` |

`npm run build` does all three. **The ontology is the source of truth** for platforms, roles, reaction
kinds and measures: change the YAML and regenerate it, never the generated table in the page.

Every user-facing string must exist in English and Spanish, no new JavaScript dependency may be added,
and the page must make no network request when it loads. The checks enforce the last one.

### The repository

```
datalaya.html          the application: open it, ship it, this is the product
datalaya_engine.js     the analysis engine, spliced into the page
tr*.py gen_* splice_*  the Spanish strings and the three generators
datalaya_bridge.py     optional local-model bridge (loopback only), with scripts/
ontology/              the LinkML ontology: schema, build, tools, and what w3id serves
fx/ xp_demo/           the fixture corpus the checks read
test_app.js            69 checks of the application's behaviour
test_regression.js     331 checks that nothing already working has broken
st/ st2/ st3/ st4/ st5/  the five stress-test rounds, each with its REPORT.md
rc/                    release machinery: hostile input, accessibility, browsers, packaging
docs/                  data-protection note, release report, ontology readme, user test
site/                  the page published at GitHub Pages
```

## Licence

The application is under the **EUPL-1.2** (`SPDX-License-Identifier: EUPL-1.2`); the ontology —
everything under `ontology/` — is under **CC BY 4.0** (`CC-BY-4.0`). `NOTICE` carries the copyright
notice and the third-party components.

The EUPL is the European Union Public Licence: a copyleft licence published by the European
Commission in all 23 official languages, and compatible with the GPL, the AGPL, the MPL and the EPL,
so a derivative may be distributed under any of those. The ontology is deliberately more permissive,
so that a project under any licence can reuse and extend the vocabulary.

## Security

A hostile file is the threat this application faces: an export produced by someone else, by a scraper,
or by a platform. Nothing in a file becomes code and nothing in it reaches the network. Cell text is
inserted as text, never as markup; the one place that renders light markup parses it into an inert
document and rebuilds it from an allow-list of six tags; links and image addresses are accepted only
when they are ordinary web addresses, `blob:` or a `data:` image; an opened analysis spec is stripped
of prototype keys before it is read; CSV export neutralises cells a spreadsheet would run as a
formula; and the content security policy forbids every connection but the one to your own machine.
The audit, what it found and what it deliberately leaves, is in [`docs/RELEASE_REPORT.md`](docs/RELEASE_REPORT.md). If you find
something, please report it rather than publishing it first.

## What is not finished

Known limits, in the open:

- The crosswalk is tested on the export formats we have. A format we have not seen falls back to
  guessing from column names and values, and says so.
- The built-in sentiment and topic analysis is dictionary-based: transparent and editable, but coarser
  than a transformer. Validate it on the sample the Text analysis tab shows before interpreting it.
- Firefox and WebKit are checked statically (every web feature the file uses against the browser
  baseline), not by running the suites: those engines cannot be installed in the build environment.
  One cosmetic feature, `scrollbar-width`, is newer than the baseline; it only hides a scrollbar and
  has a WebKit fallback, so an older Safari shows a scrollbar where a newer one does not.
- The user test with researchers outside the project has not been run yet (`docs/USER_TEST.md`).
- A regular expression you type into the search filter can be made to backtrack and hang the tab. It
  costs you that tab and nothing else, but the application does not stop you writing one.

## What a release contains

Every tagged version is built by `.github/workflows/release.yml` and attached to a GitHub release:
the application (`datalaya-1.0.html`), its `SHA256SUMS.txt`, and the ontology as OWL, SHACL and JSON
Schema. The same build also publishes the page at GitHub Pages, so the file people download and the
file the site serves are one artefact. `sh rc/release.sh 1.0` does it locally and writes every check's
output to `rc/dist/checks/`.

- The user test with five researchers (`docs/USER_TEST.md`) has not been run.
- Firefox and WebKit run in CI but could not be installed in the environment 1.0 was built in.
- The archived DOI is minted by Zenodo from the GitHub release, once the repository is linked there.

