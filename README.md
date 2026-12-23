# Benchline — a shared electronic lab notebook

A multi-user electronic lab notebook (ELN) for research groups: dated entries built from
text, data tables, checklists, figures and links to a shared library of protocols and
safety data sheets. Two people can type in the same table at the same time; whatever one
person is editing is locked for the other and shows their name.

**[Live demo →](https://liuweisu.github.io/benchline/)** (runs entirely in your browser,
nothing is uploaded; use the bar at the bottom to switch between owner, editor, reviewer
and spectator)

![The front page and an open entry](docs/screenshots/02-entry.png)

## Why

Commercial ELNs such as LabArchives and eLabJournal do the job but feel dated, and the
parts that matter day to day — a figure next to the table it came from, the protocol
version you actually followed, who signed off — are often several clicks apart. Benchline
is a working prototype of a nicer one, written to find out how far a single-page app can
get: live co-editing, roles that are enforced rather than hidden, and an entry template
that matches how an experiment is actually written up.

## What it does

**Entries.** Each entry has a page title, the experiment name, the dagdeel, the author and
the date, then blocks you add in any order: text, data tables, checklists, images and
files, and links into the library.

**Experiment template.** A new entry can start from a report structure — introduction and
theory, materials & methods (with the safety sheets linked), raw results, results,
discussion and recommendations, conclusion — with a hint in each box of what belongs there.

**Live co-editing.** Edits appear for everyone as they happen. The cell, column or text box
someone else has focused is locked and labelled with their name, so two people can fill the
same table without overwriting each other. Faces of everyone currently on the page are in
the top bar.

**Roles.** Owner, editor, reviewer and spectator. Reviewers can read everything, leave
review notes and witness signed entries, but cannot change content or upload. Spectators
read only. The roles are enforced by per-path access rules on the data store, not by hiding
buttons.

**Signing and witnessing.** Signing freezes an entry; a second person witnesses it. Every
change lands in a per-entry activity log.

**Shared library.** Folders of protocols, safety data sheets, SOPs, reagent records and
equipment notes, as written documents, uploaded files or web links. An entry links to them,
and every library item shows the entries that use it.

| | |
|---|---|
| ![Data table and library links](docs/screenshots/03-table-and-links.png) | ![A library protocol and where it is used](docs/screenshots/04-library.png) |

## How it works

One self-contained HTML file: no build step, no framework, no dependencies. The app talks
to four services through `claude.use(name)`:

| | |
|---|---|
| `db` | document store with live snapshots |
| `user` | who is viewing, and their role |
| `room` | presence of other people on the page |
| `assets` | uploaded images and files |

**Data model.** `notebooks` → `entries` → `blocks` → `rows`, plus `folders`/`docs` for the
library, `reviews` for notes and witnessing, and `log` for the activity trail. Rows and
blocks are separate documents so that two people editing different rows never write to the
same document.

**Concurrent cell edits.** A cell write is `update({c: {[columnId]: value}})` — a merge of
one field, not a whole-row write — so simultaneous edits to different cells of one row
merge instead of overwriting. Writes are debounced and chained per document, one in flight
at a time.

**Rendering without losing your cursor.** A snapshot does not rebuild the page. The block
structure is hashed; if the hash is unchanged, only values are patched, and the focused
field and any field with a pending save are skipped. That is what keeps typing smooth while
someone else edits the same entry.

**Locks.** Each editable field has a lock key (`cl:rowId:colId`, `tx:blockId`, …). Presence
carries the key you are in; everyone else's keys are marked read-only and tagged with that
person's name and colour.

### The demo build

`app/index.html` is the app as it runs on the Claude artifact platform, which provides the
four services above. `docs/` is the same file plus `demo-backend.js`, a ~200-line stand-in
that implements those services in one browser on top of `localStorage`, with seeded demo
content and a role switcher. That is what GitHub Pages serves. The stand-in is not part of
the app: the app file is byte-for-byte the one that runs on the platform.

## Running it

```bash
git clone https://github.com/liuweisu/benchline.git
cd benchline/docs
python3 -m http.server 8000     # then open http://localhost:8000
```

CI parses every inline script and the demo seed on each push (`.github/workflows/ci.yml`).

## What this prototype is not

- Not validated for GxP or 21 CFR Part 11. Signing and witnessing are modelled, but there
  is no qualified audit trail, no password re-authentication at signing and no retention
  policy.
- Access is per page, not per notebook: notebook members are a label on the notebook, while
  who can open the notebook is decided by the platform's sharing settings.
- Presence and locks are advisory. A lock is released when the other person's browser says
  so, so a tab that dies holds no lock, and two people who defeat the interface can still
  write to the same field; last write wins.
- Uploads accept PNG, JPG, GIF, WebP, SVG, PDF, CSV, TSV, TXT, MD, JSON, MP4 and WebM.
  Microscopy TIFF and phone HEIC have to be converted first.
- The demo build keeps everything in one browser. Nothing is shared between visitors, and
  clearing site data clears the notebook.

## Licence

MIT — see [LICENSE](LICENSE). The demo content (protocols, safety summaries, results) is
synthetic and written for the demo; the safety summaries are illustrative and are not
official safety data sheets.
