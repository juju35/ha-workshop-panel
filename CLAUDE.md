# Repository guide for agents

## Commits
- Write every commit message in **English**, following **Conventional Commits**:
  `type(scope): subject` — types: `feat`, `fix`, `chore`, `docs`, `style`, `refactor`,
  `perf`, `test`, `build`, `ci`, `revert`. Subject in imperative mood, lower case,
  no trailing period, ≤ 72 chars.
- Author identity must be **juju35** (`juju35 <julienstephan29@gmail.com>`), never an assistant identity.
- Messages are checked by **commitlint** (Conventional Commits) via the pre-commit
  `commit-msg` hook; run `pre-commit install` once so the hook is active locally.
- **External contributions**: add the contributor as a commit **co-author** (their GitHub
  noreply address) **only** when they supplied a patch/PR or a translation — never for a
  mere idea or feature issue.
- Keep history clean and linear: small, focused commits, one logical change each.
- `main` is protected by a ruleset: **squash-merge only**, the commit message is the PR
  **title + description** (not the commit list, so the screenshots bot's commits never
  reach `main`); tags follow a `v*` ruleset.

## Before opening a PR — run the checks locally
CI mirrors these; running them first avoids round-trips:
```sh
npm ci && node scripts/build-frontend.mjs   # assembles the frontend files (not committed) the checks below read
pre-commit run -a
vulture custom_components .vulture_whitelist.py --min-confidence 60
npx --yes jscpd@5.4.2 .
pytest
node --test test/*.test.mjs
pytest test/browser   # Chromium and WebKit; needs playwright and pillow
```

## Releasing — how it works here
**No merge publishes a release**, a `feat` or a `fix` included: a release is started by hand only, with the Release
workflow (`gh workflow run release.yml`), when the maintainer asks for it. It publishes the version of `main` if it
has no tag yet. The notes
gather the CHANGELOG sections of every version since the previous tag.
`release-notes.sh` opens them with a call for support (Buy Me a Coffee, a star): never write these in the CHANGELOG.
**Never create a tag by hand.**

The `Version consistency` check (validate.yml) requires the **same version in every place**,
or the release fails.

## Bumping the version
This is an **INTEGRATION WITH A PANEL** repo. A bump is complete only when **every** file below
carries the new version, updated together in one commit:
1. `CHANGELOG.md` → add a "## X.Y.Z - YYYY-MM-DD" section at the top (`### Features` | `Fixes` | `Performance` | `Maintenance`).
2. `custom_components/workshop/manifest.json` → `"version": "X.Y.Z"`.
3. `custom_components/workshop/const.py` → `VERSION: Final = "X.Y.Z"`.
4. `src/workshop-panel/constants.js` → `WORKSHOP_PANEL_VERSION = "X.Y.Z"` (checked by validate.yml and by the « Read version » step of release.yml: a mismatch makes the release fail).
- Bump rule: `fix` → patch, `feat` → minor, breaking change → major.
- **Bump only when what users install changes** (shipped code, translations, assets of the
  release). CI, workflows, tests, screenshots, README, lint config, CLAUDE.md: no bump, no
  CHANGELOG entry, no version in the title (e.g. `ci: …`, `docs: …`, `test: …`, `chore: …`).
- A change that waits for the next version goes under `## Unreleased` at the top of the changelog, without a
  bump; the next bump turns that heading into its own `## X.Y.Z - YYYY-MM-DD` section.
- A bumping PR/commit title carries the version in parentheses, e.g. `feat: new option (X.Y.Z)`.

## README layout
- Header order: H1, then the badge row, then the repo's **own logo** centered under the badges —
  `<p align="center"><img src=".../custom_components/workshop/brand/icon.png" width="120"></p>`.
- Keep the call for support under the logo (the Buy Me a Coffee button and a star, short): the Marketplace hides the badge row.
- **Brand logos**: right after the own logo, a centered `<p align="center">` row of the
  vendor logo(s) this integration targets
  (`images/*.png|svg`), each linking to the brand site where relevant.
- Keep image `width`/`height` bounded so it doesn't render oversized (HACS/Marketplace).
- The README is consumed by the **homeassistant-projects** showcase site at build — keep its
  structure intact. Keep the **Marketplace** install section (badge/button, "Settings →
  Marketplace → Add from link", `/local/community/` resources) and the **Buy Me a Coffee**
  link; the public description must not mention the author's city.

## Supported integrations
The panel builds on other Home Assistant integrations (Bambu Lab, OctoPrint, Moonraker, PrusaLink, Creality, Snapmaker,
Elegoo, Anycubic, FlashForge, UltiMaker, Prusa Connect, Dremel, xTool, AC Infinity, Spoolman, Filament Manager, SpoolTracker): keep the `## Supported integrations` section (title
verbatim) with a link to each. A newly supported integration goes in `KNOWN_INTEGRATIONS` (const.py), the README table
and the « no machine » text of the panel.

## Source layout
- `custom_components/workshop/`: `machines.py` (finding the machines, the roles of their entities, their state),
  `materials.py` (loaded spools and stock), `history.py` (jobs, costs, machine hours, upkeep tasks), `manager.py`
  (evaluation every 30 s and on state changes, automations, notifications, the view sent to the panel), `websocket.py`
  (the panel's commands), `panel.py` (sidebar panel and badge), `sensor.py`, `texts.py` (notification texts, 22 languages).
- The panel is split into ES modules in `src/workshop-panel/` (entry `index.js`), assembled by `scripts/build-frontend.mjs`
  into `custom_components/workshop/frontend/workshop-panel.js` (not committed). Modules by role: constants, language,
  format, drawings (`drawings-data.js` is generated: the printers come from ha-3d-printer-card's code, the other machines
  are drawn for this panel), header (the frame), header-scenes (one scene per tab, from the view), header-parts (their shapes), styles, panel, cards, one module per tab, register. Each tab is a class whose methods
  `register.js` copies onto `WorkshopPanel.prototype`. Top-level names are unique across modules (one scope once assembled).
- The sidebar badge `custom_components/workshop/frontend/workshop-badge.js` stays hand-written.
- Translations: one file per language in `src/workshop-panel/i18n/<lang>.js`, gathered by `i18n/strings.js`; the
  release splits them (`split-frontend.mjs`, see below).
- Charter: calm tiles (10 px), state colours, outlined buttons (never filled), 90 px illustrated top bar folding into a
  compact bar with icon pills on scroll, transparent page background, light and dark; check WebKit.
- The release adds a `.gz` next to each JavaScript file: Home Assistant serves it in the file's place. Replacing a file of an
  installed release by hand means removing its `.gz` too.
- The release minifies the frontend with `scripts/minify.mjs` (esbuild) before the zip; sources, tests and screenshots keep the readable files.
- **Only English is in the panel once released**, each other language is its own file (`scripts/split-frontend.mjs`). The panel is defined at once, never after its language file (Home Assistant would lose its values), and draws itself again in `languageLoaded()`: a text kept from an earlier drawing must be made again there.

## Translations
- English is the source. Keep every language in sync when a user-facing string changes.
- Languages to keep in sync: en, fr, de, es, it, nl, pt, pl, sr, sr-Latn, ro, da, sv, bg, ru, uk, hu, sk, cs, sl, lv, el (no Irish or Maltese).
- Integration strings: `custom_components/workshop/translations/*.json` (all languages).
- Card UI strings are split per language by `scripts/i18n-split.mjs`; the non-English outputs are generated — **do not hand-edit them**; a CI check fails if the split is stale.

## Screenshots — do not edit or commit them by hand
The Screenshots workflow regenerates them on the PR branch and commits them as the
`juju35-screenshots[bot]` GitHub App, so the PR checks re-run on that commit by themselves.
Comparison is exact. They are English, with light/dark twins, neutral/mock data, and never
real family names. **One GIF per distinct animation/state/variant** (not one per repo).
No capture that serves no purpose: every file in `screenshots/` is shown in the README, and the README shows only captures the scripts render — `scripts/check_screenshots.py` (pre-commit hook `screenshots-used`, run in CI) fails otherwise. A capture no longer shown is removed from the screenshot list and deleted; a new one is added to the README with its twin. Tests on `screenshots/` flag only orphan files, never a capture just listed and not rendered yet (the workflow commits it after the first push).

## Cards — UX & rendering
- Check rendering under **WebKit/Safari** (a `subgrid`-at-`:hover` bug has bitten before).
- New card or visual rework: **propose design options to choose from** before implementing.
- Visual editor: a mini-card's editor also exposes the **full-card options its expanded view
  uses** (README marks them "both"); complex options (lists/objects) stay **YAML-only**,
  flagged in the README.

## Conventions
- Prefer YAML over UI configuration; keep configurations minimal; test iteratively.
- Keep `ha-*` repos **independent**: no shared/factored code across repos — duplication is fine.
- English-only README and screenshots; mock/neutral data in any published screenshot.
- Call it the **Marketplace** (Home Assistant 2026.11), not HACS, in docs, issue comments
  and user replies.
- Reply to GitHub issues in the **language of the issue / reporter**, not French by default.
