# Datalaya 1.0 — release report

Date: 2026-12-08. Everything below is reproduced by `sh rc/release.sh 1.0` (about 50 minutes) and
recorded in `rc/dist/checks/`. The three stress-test rounds behind this release are in `st/REPORT.md`,
`st2/REPORT.md` and `st3/REPORT.md`; `CHANGELOG.md` has the history.

## What this release is

| | |
|---|---|
| Name and version | Datalaya 1.0, on the Datalaya ontology v0.6 |
| Subtitle | *Explore social media data in your browser — one HTML file, nothing uploaded* · *Explora datos de redes sociales en tu navegador — un archivo HTML, sin subir nada* |
| Licence | Application **EUPL-1.2**; ontology **CC BY 4.0**; bundled Chart.js 4.4.1 and @kurkle/color stay MIT |
| Publication | GitHub repository and GitHub Pages, archived at Zenodo for a DOI |
| Author | Paolo Gerbaudo, Universidad Complutense de Madrid |
| What it is | One HTML file, opened from disk. It reads social-media exports from eleven platforms, normalises them through the ontology, and produces descriptive statistics, non-parametric tests, correlations and regressions, sentiment, topic and function analysis, and a citable report. Nothing is uploaded. |

The application was called Atalaya through its release candidates. The rename to Datalaya covers the
name, the ontology and its namespace, the helper scripts, the stored settings keys and every document.
WAtalaya, the function engine underneath, keeps its own name. In the Spanish subtitle *atalaya* stays
as it is: there it is the common noun, not the product.

## Checks, as run on the final build

| Check | Result |
|---|---|
| Application tests (`test_app.js`) | 69 pass, 0 fail |
| Regression suite (`test_regression.js`) | 331 pass, 0 fail |
| Independent recomputation (`st3/cross.py`, pandas · scipy · statsmodels · the ontology's own converter) | 404 checks, 400 agree, 4 differ by design |
| Whole-pipeline run over every fixture and both languages (`st2/full.js`) | no findings |
| Analysis-spec round trip (`rc/w6_spec.js`) | 6/6 demos reproduce every card exactly |
| Accessibility (`rc/w3_a11y.js`, axe-core) | 0 violations; 0 serious or critical |
| Hostile input (`rc/w5_hostile.js`) | no finding over 10 files |
| Security probes (`st5/sec.js`) | 8/8 pass |
| Browsers and devices (`rc/w4_browsers.js`) | 5 configurations pass; 4 could not run here |
| Web-feature baseline (`rc/w4_apis.js`) | 15 features used; 1 above the baseline, cosmetic with a fallback |
| Ontology build and validation (`onto6/build.sh`) | 5 schema files lint clean; vocabulary valid against JSON Schema, SHACL and the 25 rules |

**The four differences by design.** A TikTok scraper file repeats 12 rows: the application keeps them
and warns, the ontology's converter merges them (412 posts against 400), which also shifts the
engagement comparison on that one file. A WhatsApp export with no header row gets column names from
the application (`timestamp`, `message`) and positional ones from the converter (`column1`, `column2`).
The application shows the researcher what is in the file; the converter writes a corpus.

## Security

The threat the application actually faces is a hostile **file**: a researcher opens an export that
someone else produced, from a scraper, a colleague or a platform. Nothing in it may become code, and
nothing in it may reach the network. The audit followed the data from the file to every place it can
end up on the page.

**What was found and fixed in this round**

| Finding | Severity | Fix |
|---|---|---|
| The one function that builds elements supported a `html` property that assigned `innerHTML`. No call site used it, but the path was there for the next one. | Latent | Removed. The helper now has no raw-HTML path at all. |
| That same helper set any attribute it was given, so a future call passing a URL from a file into `href` or `src` would have accepted `javascript:` or `data:text/html`. The two existing call sites each guarded themselves; nothing enforced it centrally. | Latent | URL-bearing attributes now pass through one check: http(s), `blob:`, a `data:` image or a relative path. Anything else is dropped. Event handlers are accepted only as functions, never as a string. |
| An opened analysis spec is `JSON.parse`d and merged with `Object.assign`, which runs an own `__proto__` key through the prototype setter. A crafted spec could change an internal object's prototype. | Real, low | The spec is stripped of `__proto__`, `constructor` and `prototype` keys, at every depth, before anything is read from it. |

**What was already sound, and was confirmed**

- Text from a file never becomes markup: every cell goes through `createTextNode`. The one place that
  renders light markup (chart tooltips) parses into an inert document and rebuilds from an allow-list
  of six tags, keeping no attributes.
- A post's link is created only when it is an ordinary `http(s)` address, and carries
  `rel="noopener noreferrer"`. An image is shown only from `http(s)`, a `data:` image or a file the
  user loaded; requests carry `referrerpolicy="no-referrer"`.
- CSV export prefixes any cell a spreadsheet would read as a formula (`=`, `+`, `-`, `@`, tab) with an
  apostrophe, while leaving plain negative numbers alone. Export file names are reduced to
  `[A-Za-z0-9_-]`.
- Every `JSON.parse` is inside a `try`, and the values read back from browser storage are type-checked
  before use.
- The formula compiler for created variables accepts only digits, operators and bracketed column
  references; a column name never reaches the generated function.
- The page declares `default-src 'none'`, with `object-src`, `frame-src`, `form-action` and `base-uri`
  all `'none'`, and a `connect-src` that permits only this machine. A full session makes no request.
  The CSP is what makes the bridge safe by construction: an endpoint pointing anywhere else is refused
  by the browser, not by a check that could be bypassed.
- Ten hostile files (markup, formulas, enormous cells, control characters, malformed JSON, deep
  nesting, binary content) draw every tab without a finding.

**What remains, and why it is left**

- A regular expression typed by the user in the search filter, or written into a codebook they load,
  can be made to backtrack and hang the tab. It costs the person their own tab and reaches nothing
  else; detecting catastrophic patterns reliably is harder than the problem.
- Showing images fetches them from the platform that hosts them, which tells that platform that
  someone is looking. It is off until asked for, no referrer is sent, and the About section says so.
- The page uses `'unsafe-inline'` and `'unsafe-eval'` in `script-src`: a single-file application is
  inline by definition, and created variables compile a formula. With no remote script allowed and no
  path from file data to code, this widens nothing in practice.

## What is left for you

1. **ORCID** — `CITATION.cff` has a commented line ready; Zenodo takes it from the deposit form.
2. **Repository name** — `PLACEHOLDER_GH_OWNER` in `CITATION.cff`, `zenodo.json` and the README builds
   `https://github.com/<owner>/datalaya` and `https://<owner>.github.io/datalaya/`.
3. **The DOI** — create the Zenodo deposit from `zenodo.json`, then put the DOI into the README and
   `CITATION.cff` (`PLACEHOLDER_DOI`).
4. **The w3id pull request** — `ontology/w3id-htaccess` is ready; submit it to `perma-id/w3id.org`
   with the host that serves `publish/`. Until then the ontology IRIs are correct identifiers that do
   not yet resolve.
5. **Firefox and WebKit** — they cannot be installed in the build environment. Run
   `npx playwright install firefox webkit` where the network allows it and then
   `node rc/w4_browsers.js`; the CI workflow already does this on GitHub's runners.
6. **The user test** — `USER_TEST.md` has the five tasks and the measurements. Five researchers, two
   in Spanish, none of whom has seen the application.

Items 1 to 3 block the citable release. Items 4 to 6 can follow it.
