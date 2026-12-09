# Datalaya

**Explore social media data in your browser — one HTML file, nothing uploaded.**
*Explora datos de redes sociales en tu navegador — un archivo HTML, sin subir nada.*

### → [demoticalab.github.io/datalaya](https://demoticalab.github.io/datalaya/)

Open that link and the application is already running. To keep it, save the page, or download
[`index.html`](index.html) and double-click it: no installation, no account, no server, no internet
connection.

Drop in an export from X, Reddit, YouTube, Instagram, TikTok, Facebook, Telegram, WhatsApp, Mastodon,
Bluesky, LinkedIn — or any table — and Datalaya works out what the columns mean and gives you
descriptive statistics, the test that fits the shape of the data, correlations and regressions,
sentiment, emotion, topics and communicative functions, and a report you can cite. The file is parsed
in the tab and never leaves it: the page declares a content security policy that permits connections
only to your own machine, so a defect in the code could not upload your data even if it tried.

Interface in English and Spanish. The **?** button in the page opens the full manual, including what
the tool does not do and what remains your responsibility as a researcher.

### How to cite

> Gerbaudo, P. (2026). *Datalaya: explore social media data in your browser* (version 1.0)
> [Computer software]. Universidad Complutense de Madrid.

### What is behind it

The application is one generated file. Its sources — the analysis engine, the Spanish strings, the
LinkML ontology of social-media data that normalises eleven platforms into one vocabulary, the
optional local-model bridge, and the check suites (69 application checks, 331 regression checks, 404
numbers recomputed against pandas, scipy and statsmodels, accessibility, hostile input, security
probes, three browser engines) — are on the [`source`](../../tree/source) branch, with their own
README and continuous integration.

### Licence

[EUPL-1.2](LICENSE) (`SPDX-License-Identifier: EUPL-1.2`). The ontology is CC BY 4.0. Chart.js, the
only bundled library, is MIT. Published as it is, with no warranty.
