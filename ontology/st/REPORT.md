# Datalaya ontology v0.6 — stress test

Same fixtures and same questions as the v0.5 stress test, rerun on v0.6. Everything below is reproduced by
`sh st/run_all.sh` (about ten minutes); the log of the run this report is from is `st/out/run_all.log`.

## Targets and results

| Target set after v0.5 | v0.5 | v0.6 |
|---|---|---|
| Broken datasets caught | 1/21 by JSON Schema, ~6/21 by SHACL | **21/21** of the v0.5 cases, plus **28/28** new ones |
| Columns of the test exports placed | 84/119 (71%) | **118/122 (96.7%)**; the four extra columns are fields nested JSON now exposes |
| Competency questions expressible | 3 yes, 2 partial, 5 no | **10/10** answered on a 505,000-triple graph, each query under 0.4 s |
| Linter, recommended rules (descriptions) | 132 problems | **0**, in all five schema files |
| OWL accepted by a reasoner | only after hand-editing; floats unsatisfiable (see below) | **consistent** TBox, and consistent with data; contradictions are detected |

## 1 Structure

v0.5 was one file (29 classes, 150 slots, 11 enums). v0.6 has four modules and an entry point (49 classes, 300
slots, 26 enums):

- **core**: actors, accounts and `AccountName` periods, platforms, `Community`, posts (comments are posts with
  `thread_root`), `PostVersion`, `MediaObject`, `Poll`, `AdInfo` with `NumericRange`, `MetricObservation`,
  `AudienceObservation`, `DataAccess`, `Event`, `Scale`. Reaction kinds keep only what a kind *is*.
- **analysis**: `Annotation` (spans, confidence, `about_event`, `coding_run`), `Provenance`, `CodingRun`, schemes,
  measures with a structured `BaselineSpec`.
- **crosswalk**: export schemas with 40 roles, `LinkedFileSchema` with `JoinRule`, `ReactionColumns` (the column
  names of each kind, moved here from the kind), post-type rules, fallback name patterns, content rules.
- **profile**: `PostProfile`, now `atl:PostProfile`, so its shape no longer merges with `Post`'s.
- **entry point**: `Corpus` (one study, validated as one document), `Collection` (one file as read, with a column
  map saying where each column went, by which route, how sure), `DatalayaData` (the vocabulary).

## 2 Reading real files with the crosswalk alone

`tools/convert.py` reads the twelve v0.5 test exports and the comments file into one corpus. It contains no
platform-specific code: tokens, time zones, URL bases and templates, id prefixes, join rules and orphan policies
all come from `datalaya_data.yaml`. Result: 15,380 posts (of which 1,980 comments), 2,505 accounts, 3 communities,
3 emoji kinds minted from Telegram and WhatsApp reactions. The corpus is valid under the JSON Schema; under SHACL
and the rules it has one kind of violation, and it is a real defect of the test data (below).

| File | Placed | How |
|---|---|---|
| twitter_1000.csv | 10/10 | `user.screen_name` and `hashtags` now have roles |
| twitter_comments.csv | 7/7 | joined by `comments_generic`: 1,979 linked, 921 of them replies to comments, 1 orphan kept and flagged |
| reddit_1000.csv | 10/10 | `subreddit` → community, `title` → title, `upvote_ratio` → a ratio observation; 1,000 relative permalinks resolved against `url_base` |
| youtube.csv | 9/9 | `description` → body, `categoryId` → platform category; URLs built from `url_template` |
| tiktok.csv | 9/9 | |
| instagram.json | 11/11 | URL from `shortCode`; `isVideo` → post type; nested caption fields |
| telegram.json | 11/11 | `from_id` → account id; the epoch column preferred over the zone-less one; per-emoji reactions |
| mastodon.csv | 9/9 | |
| bluesky.ndjson | 11/11 | `author.did` → account id, `cid` → content hash, `indexedAt` → indexed_at; URLs built from the DID and record key |
| whatsapp.tsv | 3/3 | no header row: time, text and emoji counts guessed from the values (route `content_guess`) |
| generic.csv | 4/4 | `when`, `who`, `what` by fallback name patterns, confidence 0.8 |
| facebook_demo.csv | 16/16 | `Type` → post type, `Total Interactions` kept and checked: equals the sum of the counts on all 3,000 rows; `Page Followers` → audience at the time of each post |
| tiktok_real.csv | 17/19 | JSON cells flattened (author, music, video duration); 12 rows the scraper repeated were merged. Unplaced: `text` (a scraper artefact holding media JSON) and `effectStickers` |

**Caveat.** These are the same files v0.5 was tested on, and tokens were added for columns they contain, so the
96.7% measures reach on known formats. What generalises to unseen files is the fallback layer (name patterns and
content rules), and its placements are recorded as guesses with a confidence.

**What reading found in the data**, recorded in each collection's `checks`:
- 49 comments dated before the post they answer (the comments file was generated with fixed times); found by
  `rule_reply_before_parent` on the full corpus.
- Telegram's `date` and `date_unixtime` disagree on 999 of 1,000 rows; TikTok's `createTime` and `createTimeISO`
  on all 412. With two time columns, the one with an offset or epoch is used and the disagreement reported.
- Facebook and WhatsApp times carry no time zone: `time_zone_assumed: UTC` is written on the collection.

## 3 Broken data

A clean base corpus (608 posts with their comments, 890 annotations, actors, parties and placements, two coding
runs, a private community, a poll, an ad, an edited post, a renamed account, quotes and reposts) passes both
validators. Each case corrupts it one way.

- **The 21 v0.5 cases: all caught.** Eight are caught by the JSON Schema, eleven by the generated shapes, thirteen
  by the rules; ten by the rules alone. Two
  can no longer be written as before. Annotations now live outside posts and name their post once, and counts
  have no post slot, so "an annotation or count inside one post that names another" is rejected by both
  validators as an unknown field. A duplicated post is caught as two observations of the same kind at the same
  time on one post. In RDF the duplicate merges, and this rule is what stops its counts being summed twice.
- **28 new cases: all caught.** Times without a zone, relative URLs, kinds a platform does not offer, kind and
  type mismatches, a net count on a counting kind, a ratio above 1, platform mismatches, wrong or missing thread
  roots, inconsistent orphans, one account under two IRIs, private posts without access terms, spans past the
  text, quoted text that does not match its span, inverted ranges, edits before the post, overlapping handle
  periods, poll totals, event annotations without an event, co-author = author, IRIs that break the rule,
  non-BCP-47 languages, scheme/run mismatches, missing observation times, negative audiences, annotations of
  missing posts, non-ISO currencies.

| Caught by | Cases |
|---|---|
| JSON Schema | 16 of 49 (types, minimums, patterns, required fields, unknown fields) |
| Generated SHACL shapes | 20 of 49 (the same, plus references to records that are not there) |
| The rules (`datalaya.rules.shacl.ttl`, 25 SPARQL constraints) | 32 of 49; 29 of them caught by nothing else |

The rules are SHACL-SPARQL. pyshacl runs them once per focus node, which took minutes on the full corpus, so
`tools/shacl_check.py` runs each rule's query once over the whole graph in Oxigraph. Same results; the full corpus
(622,430 triples) validates in about 2.5 minutes, the base in about 7 seconds.

## 4 OWL

The OWL that gen-owl writes was not usable by a reasoner, and three of the reasons were silent in v0.5:

1. `xsd:date` is not in the OWL 2 datatype map (known in v0.5).
2. **Every bounded float range was unsatisfiable.** gen-owl writes a slot like `sentiment_score` (float, −1…1) as
   `xsd:float ∩ (xsd:integer ≥ −1) ∩ (xsd:integer ≤ 1)`. Float and integer value spaces are disjoint in OWL 2, so
   the intersection is empty: any sentiment, valence, arousal or similarity value made the data inconsistent. v0.5
   is built the same way (checked on its `sentiment_score`); its TBox looked consistent only because it was never
   reasoned over with data.
3. gen-owl drops `disjoint_with`, so a node typed as both a post and an account was accepted.
4. Regex facets: XSD patterns are anchored and HermiT's engine has no `\d`, `\s`; and OWL 2 allows no pattern
   facet on `xsd:dateTime`.

`tools/owl_post.py` fixes all four in the build. HermiT: TBox consistent (1.5 s); TBox with a slice of the base
corpus and the vocabulary consistent (22 s); a node typed post and account inconsistent, as it should be.

## 5 Competency questions

On a 9,884-post corpus (Twitter with comments, Reddit, Facebook, Telegram, WhatsApp, TikTok, YouTube, Bluesky)
with the synthetic analysis layer: 505,254 triples, loaded in 14 s. Where SPARQL 1.1 cannot do the arithmetic
(median, logarithm, kappa), the query returns the rows and Python finishes the sum the ontology's own data
describes.

| Question | v0.5 | v0.6 |
|---|---|---|
| 1 Engagement against the account's own baseline | partial | yes: `BaselineSpec` is read from the data and applied |
| 2 Reactions by kind and valence per platform | yes | yes; emoji reactions are kinds of their own |
| 3 Posts by format and topic over time | yes | yes |
| 4 Posts about an event | partial | yes: `about_event` on an annotation, so who decided is recorded |
| 5 Who quotes or reposts whom, and whose counts are whose | no | yes: `quote_of`, `repost_of`, `counted_on` |
| 6 Full reply thread of a post | yes (by recursion) | yes, in one step through `thread_root` |
| 7 Agreement between two coders | no | yes: 80 pairs, 78.7% agreement, κ = 0.75 |
| 8 An account's handle on a date | no | yes: `AccountName` periods |
| 9 Engagement relative to the audience at the time | no | yes: 3,000 Facebook posts with followers at posting |
| 10 Access terms for private data | no | yes: `DataAccess` on the community; a rule refuses private posts without terms |
| extra: posts by party at the time of posting | — | yes: dated memberships, including party switches |

The answers to 4, 5, 7, 8 and 10 rest partly on synthetic records (annotations, runs, the renamed account, the
private group), since no test export carries them. What the test shows is that the ontology can hold them and
answer from them, not what the answers are for real data.

## 6 What is still open

- **Generalisation.** The crosswalk has only been tested on known formats. A held-out set of exports from other
  tools (4CAT, Junkipedia, Meta Content Library, Zeeschuimer) would measure it honestly.
- **Rules run outside pyshacl.** The rules are standard SHACL-SPARQL, but at scale they need the Oxigraph runner
  in `tools/`. A SHACL engine with a real query planner (TopBraid, Jena) would avoid that.
- **Quotes and reposts of posts outside the corpus** lose their link: the converter sets them back to original.
  Keeping the native id, as orphans do, would be more faithful.
- **Vocabulary IRIs** carry their type (`…/reaction/like`). LinkML's own RDF dumper does not know that rule, so
  RDF should be produced with `tools/to_rdf.py`, or the data file's ids should become typed CURIEs.
- **Timezones.** CrowdTangle exports use the exporting user's setting. `default_timezone` per export is a guess
  that should be confirmed per dataset.
