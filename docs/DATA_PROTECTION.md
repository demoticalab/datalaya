# Datalaya 1.0 — data protection note

*For ethics committees, data protection officers and data management plans. Version 1.0,
[BUILD DATE]. This note describes the software. It does not assess any particular study: the
researcher remains responsible for the lawfulness of the data they load into it.*

## 1. What Datalaya is

Datalaya is a single HTML file that analyses social-media exports. It is opened in a web browser,
from a local disk or from a web address, and it runs entirely inside that browser tab. It is not a
service, it has no accounts, no server component and no database.

## 2. Where processing happens

**On the researcher's own computer, in the browser, and nowhere else.** The file the researcher
chooses is read by the browser's file API. Parsing, statistics, sentiment and topic analysis,
charts, tables and the PDF report are all computed in the page. No copy of the data is sent
anywhere, and the application has no address to send it to.

This is enforced technically, not only by policy. The page declares a Content Security Policy that
permits network connections **only to the local machine** (`localhost`, `127.0.0.1`). A connection to
any other host is refused by the browser itself, so a defect or a tampered copy of the file cannot
transmit the data. Submitting forms and changing the document's base address are also forbidden.

Two exceptions exist, both under the researcher's control, both off unless chosen:

| Feature | What leaves the browser | Who receives it |
|---|---|---|
| **Images tab** | The image addresses already present in the loaded data are requested, so the pictures can be displayed | The platform's own image servers (the same servers the browser would contact when viewing the post) |
| **Local model bridge** (Settings) | The text of posts, sent for classification | A program the researcher runs; by default only on their own machine |

The bridge is restricted to the local machine by default. Configuring it to reach another machine
requires an explicit confirmation in the interface **and** editing the Content Security Policy line
in the HTML file, because the browser would otherwise refuse the connection. The authentication
token is never placed in a web address, and the bridge is specified not to log post text.

## 3. What is stored, and for how long

| Where | What | Lifetime |
|---|---|---|
| Browser memory | The loaded dataset and everything derived from it | Until the tab is closed or another file is loaded |
| Browser local storage | Interface preferences only: theme, language, chart palette, font. **No research data.** | Until the browser's site data is cleared |
| Disk | Only files the researcher explicitly exports: CSV, PNG, the PDF report, the JSON-LD export, the analysis specification | Under the researcher's control |

Nothing is retained by the software, by its authors or by any third party. There is no log, no
analytics, no crash reporting, no update check and no licence check.

## 4. Roles under the GDPR

- The **researcher or their institution is the controller** for the personal data in the exports they
  load, and for deciding the lawful basis, the information given to data subjects and the retention
  period.
- Datalaya's authors are **not processors**: they receive no data, have no access to it and provide no
  service. The software is distributed as a file, like a statistical package.
- Because processing happens on the controller's own equipment, with no transmission, there is **no
  international transfer** and **no processor contract (art. 28)** required for the use of this tool.

Points to cover in the study's own documentation, which Datalaya cannot answer for the researcher:

- **Lawful basis.** For academic research on public political communication, the usual basis is public
  interest (art. 6(1)(e)) combined with the research safeguards of art. 89 and the applicable national
  provision. In Spain, the Ley Orgánica 3/2018, disposición adicional decimoséptima.
- **Special categories (art. 9).** Political opinions are special-category data. Posts by political
  accounts about their own positions are manifestly made public by the data subject (art. 9(2)(e));
  opinions inferred about private individuals are not, and need the research exception of art. 9(2)(j)
  with the safeguards of art. 89.
- **Information to data subjects (art. 14).** Research may rely on the disproportionate-effort
  exemption, documented in the study record, usually with a public privacy notice.
- **Data minimisation.** Datalaya's Filter step and the "download these rows" export make it easy to keep
  only the subset a study needs. Private individuals' handles can be pseudonymised before loading.
- **Retention.** Define it in the data management plan and record it in the ontology's `DataAccess`
  record if the corpus is published.

## 5. Private spaces and consent

Posts from private groups and channels (closed Facebook groups, Telegram groups, WhatsApp channels)
are not public data. Datalaya's ontology records the terms on which such data were obtained — access
type, legal basis, ethics approval, scope of consent, retention date — and its validation rules
**refuse** a dataset that contains posts from a private community without those terms. Document them
when the corpus is deposited.

## 6. Platform terms and the Digital Services Act

Datalaya reads files; it does not scrape. How the export was obtained is governed by the platform's
terms, by the researcher-access provisions of the Digital Services Act (Regulation (EU) 2022/2065,
art. 40) where they apply, and by the institution's own rules. The software neither requires nor
encourages any particular route.

## 7. Security

| Property | How |
|---|---|
| No data exfiltration | Content Security Policy restricting connections to the local machine; verified by a network audit of a full session (zero requests) |
| No code execution from data | Every value from a file is inserted as text, never as markup; tested with 13 classes of injection payload across text, author, URL, title, column-name, nested-JSON-key and reaction fields |
| Safe spreadsheet exports | Cells beginning with `=`, `+`, `-`, `@`, tab or carriage return are prefixed so a spreadsheet treats them as text, preventing formula and DDE injection |
| Binary files refused | Images, archives, databases, Office files and executables are detected and refused with a plain message instead of being read as rows |
| No persistence of content | Only interface preferences are written to browser storage |
| Verifiable distribution | Each release is published with a SHA-256 checksum; the file is plain text and can be read in full |

## 8. Accessibility

The interface targets WCAG 2.2 AA (see the release report for the audit and any exceptions).

## 9. Checklist for a data management plan

- [ ] Software: Datalaya 1.0, single-file browser application, [DOI], EUPL-1.2.
- [ ] Processing location: researcher's own computer; no transmission.
- [ ] Controller: [institution]. No processor involved.
- [ ] Lawful basis: [art. 6(1)(e) + art. 89 / consent / other]; special categories: [art. 9(2)(e)/(j)].
- [ ] Source of data: [platform export / researcher access programme / donation]; terms recorded.
- [ ] Minimisation: [filters applied, pseudonymisation before loading].
- [ ] Retention of the corpus and of derived files: [date]; Datalaya itself retains nothing.
- [ ] Outputs deposited: [figures, tables, analysis specification, JSON-LD corpus].
