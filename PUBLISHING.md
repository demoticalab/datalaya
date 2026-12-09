# Publishing Datalaya

Everything in this repository is ready to push. What is left needs an account, not a decision.

## 1. Create the repository and push

On GitHub, create an empty repository `demoticalab/datalaya` — **no** README, licence or .gitignore,
so the first push is not a merge. Then, from a clone of the bundle (`git clone datalaya.bundle
datalaya`) or from this folder:

```sh
git remote add origin https://github.com/demoticalab/datalaya.git
git branch -M main
git push -u origin main
```

Set the description and the site in **Settings → General**:

> Explore social media data in your browser — one HTML file, nothing uploaded
> https://demoticalab.github.io/datalaya/

and add topics: `social-media-analysis`, `computational-social-science`, `linkml`, `ontology`,
`offline-first`, `single-file`, `research-software`, `political-communication`.

## 2. Turn on the page

**Settings → Pages → Source: GitHub Actions.** The `pages` workflow then assembles the site from the
repository on every push to `main` and serves it at `https://demoticalab.github.io/datalaya/`. The
site is built from `site/index.html`, `datalaya.html` and `ontology/publish/`, so the file people
download and the file the site serves can never drift apart.

## 3. Cut the release

```sh
git tag -a v1.0 -m "Datalaya 1.0"
git push origin v1.0
```

The `release` workflow builds the package, runs the checks that gate a release, and attaches the
application, its checksum and the ontology to a GitHub release.

## 4. Archive it for a DOI

Sign in to [Zenodo](https://zenodo.org) with GitHub, and under **Zenodo → GitHub** switch
`demoticalab/datalaya` on. Zenodo then watches for releases. Because the switch must be on *before*
the release it archives, either turn it on before step 3, or make a `v1.0.1` tag afterwards.

`.zenodo.json` supplies the metadata. Zenodo gives two DOIs: one for version 1.0 and a concept DOI
that always resolves to the newest version — cite the concept DOI in the README, the version DOI in
a paper.

Then put the DOI where it belongs:

- `README.md`, in the citation block and as a badge
- `CITATION.cff`, as a top-level `doi:` field
- `docs/RELEASE_REPORT.md`, where it says the DOI is pending

## 5. Your ORCID

`CITATION.cff` has a commented `orcid:` line waiting under the author. Uncommenting it makes the
citation resolvable, and Zenodo links the deposit to your ORCID record.

## 6. Make the ontology IRIs resolve

The ontology identifies itself with `https://w3id.org/datalaya/...`, which does not resolve yet.
`ontology/w3id-htaccess` is the redirect file, written and ready, with `PLACEHOLDER_HOST` where the
host goes. Once Pages is live, that host is `demoticalab.github.io/datalaya/ontology`:

```sh
sed -i 's|PLACEHOLDER_HOST|demoticalab.github.io/datalaya/ontology|' ontology/w3id-htaccess
```

Then fork [perma-id/w3id.org](https://github.com/perma-id/w3id.org), add the file as
`datalaya/.htaccess`, and open a pull request. It is usually merged within a few days. Until then the
IRIs are correct identifiers that do not yet dereference, which breaks nothing.

## 7. The user test

`docs/USER_TEST.md` has five tasks and what to measure. Five researchers, two working in Spanish,
none of whom has seen the application. It is the one claim in the release report that rests on no
evidence yet.
