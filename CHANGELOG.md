# Changelog

All notable changes to Datalaya. Dates are the day the build was packaged.

## 1.0 — 2026-12-08

### Changed
- **The application is now called Datalaya.** The name, the ontology, its namespace
  (`https://w3id.org/datalaya/…`), the helper scripts, the stored settings keys and every document
  follow. WAtalaya, the function engine it is built on, keeps its own name.
- **A plainer subtitle**: *Explore social media data in your browser — one HTML file, nothing
  uploaded*, in place of the figure of the watchtower. What the tool is, and why it is easy to get
  hold of, now come first.
- The README gained **“What Datalaya does not do, and what is yours to answer for”**: no warranty,
  automated labels as estimates rather than facts, what a platform export can and cannot support,
  where the duties of a data controller stay, the two things that reach the network, and the
  statement that none of this is legal, ethical or statistical advice. In English and Spanish.

### Security
- The one function that builds elements no longer accepts raw HTML at all, and it filters the
  attributes that fetch or navigate: an `href` or `src` is kept only when it is http(s), a blob, a
  `data:` image or a relative path, so a `javascript:` or `data:text/html` address in a file cannot
  become a live link. Handlers are accepted only as functions, never as a string of code.
- An opened analysis spec is stripped of `__proto__`, `constructor` and `prototype` keys before any
  of it is merged, closing a prototype-pollution path through `Object.assign`.
- Eight security probes were added to the release checks (`st5/sec.js`), alongside the ten hostile
  files already there: hostile URLs in every URL column, markup in cells, the element helper's
  guards, prototype pollution from a spec, spreadsheet-formula escaping on export, and the content
  security policy.



### Added
- **How many groups a chart draws is yours to set.** Charts used to cap themselves at what fits their
  shape (bars 25, mean bars 15, heatmaps 40), which silently hid accounts. “Groups shown” in Settings,
  and in every chart’s ⚙, replaces that with 10, 15, 25, 50, 100 or all of them. The subtitle still
  says when a chart is showing only the largest groups.
- **A ⚙ beside ⬇ PNG and ⬇ CSV on every chart.** Colour per series, fill opacity, line width, point
  size, grid lines, legend, value labels on the bars and the card’s height. A chart keeps its own
  appearance when it is redrawn. The same dialog carries the settings that belong to every chart:
  palette, accent colour and groups shown.
- **Compare, a new first tab under Relate.** The same sentence builder as Explore, with its own
  question, so moving between the steps does not overwrite either. Its suggestions relate one thing
  to another and lead with the account: views by account, dominant emotion by account,
  over-performance by account, sentiment by topic, engagement against text length, engagement by
  account × post type.
- **Functions compares groups.** “Mix by” is now “Compare by” and adds two cards: the chosen
  performance measure per group with a Kruskal–Wallis test, and a table of each group’s dominant
  function with how far it sits from the dataset average.
- **Emotion intensity by topic.** Topics on the x axis, one bar per emotion, mean intensity on y —
  the question a topic column is for. The small multiples over time are still there, as the second
  choice in “Emotion intensity chart”.

### Fixed
- **Word & phrase clouds had no tab.** The panel existed but was in no step; it is back under Analyse.



The first release prepared for people outside the project. No new analysis was added: this round
finished, hardened and documented what 0.6 already did.

### Added
- **Load spec.** An analysis spec written earlier can be applied to the same file again, bringing back
  the mapping, filters, created variables, column types, step options and the Explore query. Tested on
  the six demos: every card is reproduced cell for cell.
- **Content Security Policy.** The page declares that it may connect only to the local machine, so a
  defect or a tampered copy cannot send data anywhere.
- **Build stamp.** The methods paragraph, the PDF cover and the analysis spec name the version and the
  build date; `SHA256SUMS.txt` is published beside the file.
- **Data protection note** for ethics committees and data management plans.
- **Text alternatives.** Every chart carries a description for screen readers, and the data behind it
  are one button away.

### Changed
- **Student's t** for the p-values of the regression and for the 95% intervals of group means, instead
  of the normal approximation. Intervals are now drawn on the bars, not only shown on hover.
- **Pairwise Spearman**: each pair of columns is ranked on the rows where both have a value.
- **Engagement** counts a net score (Reddit's upvotes minus downvotes) as reactions with a floor of 0,
  matching the ontology's definition of the measure, which was made explicit in the same round.
- **Accessibility.** 0 axe-core violations on every step in both themes and both languages: the light
  theme's green now reaches 4.5:1 for text, the wordmark is a heading again, every control has a name,
  scroll regions take keyboard focus, and touch targets are at least 44 px on touch screens.
- **Phone layout.** The dataset bar folds to one line, the sub-tabs scroll sideways instead of wrapping,
  and the options of a step fold behind "Options", so the first result is on the first screen.
- **Regression predictors** are grouped, and predictors computed from the target are offered greyed out
  with the reason instead of silently inflating R².
- **Sampling** is announced on every step, not only in some chart subtitles.
- **CSV export** escapes only what a spreadsheet would execute (`=`, `+`, `-`, tab, carriage return, and
  `@name(`), so author handles survive a round trip.

- **Licence.** The application is released under the EUPL-1.2 (the ontology stays CC BY 4.0).
- **Subtitle.** "Explore social media data in your browser — one HTML file, nothing uploaded".

### Fixed
- A platform chosen by hand for one file was kept when another file was loaded.
- An analysis spec that created a variable from a derived column (engagement, over-performance) could
  not rebuild it, because derived columns did not exist yet when the spec was applied. All six demos
  now reproduce every card exactly.
- The parsing progress bar reported a number of steps that depended on how fast the machine was; it
  now reports at least eight times on a large file whatever the speed.
- The action column of the Variables tables had no header for screen readers.
- Telegram's zone-less local time was read in preference to its UTC epoch column.
- Times written without a zone were exported with a "Z" and shifted by "convert to my local time".
- Duplicate rows and repeated post ids are reported when a file is loaded.
- The findings card's buttons moved into its header; a weekly peak is described as a week.

## 0.6 — 2026-11-22

Renamed from BAtalaya to Datalaya; version aligned with the ontology.

- Rebuilt on **Datalaya ontology v0.6**: four modules, a corpus container, an identifier rule, linked-file
  schemas with join rules, and 25 cross-record validation rules.
- Comments files are joined to posts through the ontology's crosswalk.
- JSON-LD export follows the ontology's identifier rule.
- Steps renamed to 1 Filter · 2 Variables · 3 Analyse · 4 Relate; the earlier views stay available as
  "Classic tabs" behind a setting.

## 0.5 and earlier

Prototype rounds: the Explore sentence, created variables, the README, two stress-test rounds, the
Spanish interface, and the ontology from v0.3 to v0.5. See `st/REPORT.md` and `st2/REPORT.md`.
