# The Sorklin Group — www.sorklin.com

The personal site of **Brendan Fitzpatrick**, CISSP, CRISC: VP of Product Management and Quantification
Modeling at [Axio](https://axio.com/), and product owner of the Axio quantification capability. The site covers
cyber risk quantification, security assessment, and the AI projects that keep getting built on the side.

A vanity site, deliberately: nothing here asks for a sale. The Axio relationship is disclosed in plain
language on the About view of the front page — a disclosure, not a joke.

No framework, no build step, no dependencies. Plain HTML + CSS + vanilla JS, committed straight to
`sorklin/sorklin.github.io` and served by GitHub Pages at **https://www.sorklin.com** (via `CNAME`).

---

## Run it locally

**Visitors never run any of this.** A browser tab is the entire requirement: the emulator is
WebAssembly running *in the page*, so Windows, macOS, Linux, Android and iPad all play it straight
off the published site — nothing to install, nothing to execute. The servers below exist only for
whoever is hosting a preview on their own machine, and they are per-OS: `serve.ps1` / `serve.cmd`
are Windows conveniences (PowerShell and `.cmd` don't exist on macOS/Linux — that is fine, they are
never downloaded by a visitor); on a Mac or any other OS, use the Node server instead: `node serve.mjs`.

**No Node on this Windows machine? Use PowerShell — it ships with Windows.** Nothing to install.

Double-click **`serve.cmd`**, or from PowerShell in this folder:

```
powershell -ExecutionPolicy Bypass -File .\serve.ps1
```

It opens <http://localhost:8080/> in your browser. `-Port 9000` for another port, `-NoOpen` to keep
the browser shut. `Ctrl-C` (or closing the window) stops it. Rolling Thunder loads from the committed
build in `projects/rthunder/play/assets/` — nothing extra to point at. To preview a *different* build
without staging it over the committed one:

```
.\serve.ps1 -Assets D:\work\rthunder\app
```

### Other devices on the network

Both servers bind **every interface**, so a phone, a tablet or another PC on the same network can
open the site — and play Rolling Thunder — at `http://<this-pc's-LAN-IP>:8080/`. The exact URLs are
printed at startup.

- `serve.mjs` (Node) can always do this; no admin rights involved.
- `serve.ps1` can too, but Windows (http.sys) lets a standard account bind `localhost` and nothing
  else. If the all-interfaces bind is refused it falls back to localhost-only and prints the
  one-time fix, run as Administrator once:
  `netsh http add urlacl url=http://+:8080/ user=DOMAIN\user`
- If a device still cannot connect, it is the Windows Firewall prompt — allow the port
  (`New-NetFirewallRule -DisplayName 'Sorklin site' -Direction Inbound -LocalPort 8080 -Protocol TCP -Action Allow`).
- `-LocalOnly` restores the old localhost-only behaviour.

Why a server at all: every page references its stylesheets from the **root** (`/assets/css/brief.css`
on the front page, `/assets/css/site.css` on the chrome pages), which is exactly right for
`www.sorklin.com` (the site sits at the domain root). Double-clicking `index.html` cannot
resolve that — on `file://` a leading `/` means your drive root, so you get an unstyled page. A local
server only has to answer root-absolute URLs the way the real domain does.

`serve.ps1` serves `index.html` for directories, sends `application/wasm` (Python's `http.server`
does **not**, and the emulator cares), never caches HTML, and returns the styled `404.html`. Both
servers ship in the repo so anyone can run the project after a clone; GitHub Pages also serving them
as static files is harmless.

### If you have Node

`node serve.mjs` does the same job (port as first argument; `--assets <dir>` and `--build <dir>`
for the game). Node is *only* ever dev tooling here — also used by `scripts/check.mjs` and
`scripts/package-rthunder.mjs`. One command if you want the whole toolkit:

```
winget install OpenJS.NodeJS.LTS
```

Close and reopen PowerShell afterwards so `node` is on the path.

---

## Check it before you push

Optional, and it needs Node — if you have no Node, skip this and go straight to pushing. The site is
static; nothing here is required for GitHub Pages to serve it.

```
node scripts/check.mjs
```

Verifies every required file exists, every internal `href`/`src` resolves, tags balance, JS parses,
the CNAME is right, and that nothing from the old Webflow export crept back in. Exits non-zero on errors.
Worth running as a pre-push habit; it takes about half a second.

The two warnings it will always print are on purpose: `projects/rthunder/play/probe.html` is a vendored
developer diagnostic and needs neither a viewport nor a description, and the committed 55 MB
`rthunder.wasm` triggers GitHub's own "over 50 MB" push nag (it is accepted; the hard limit is 100 MB).

---

## Structure

```
index.html                     the front site: Daily Brief + About + Projects on one page (hash routes)
assets/css/brief.css           all styling for index.html
assets/js/brief.js             feed parsing, rendering, filters, paging, routing, motion
assets/js/brief-cloud.js       word-cloud name detection for the brief
threat-actors/index.html       threat-actor directory + #/actor/<id> dossier pages
assets/css/threat-actors.css   styling for the /threat-actors/ page
assets/js/threat-actors.js     threat-actor feed loader, directory, routing, markdown rendering
news/threat-actors.json        generated threat-actor dossier feed — never hand-edit
news/index.html                redirect stub (old news page, incl. #story- / #day- anchors)
news/deep-dive/index.html      redirect stub (old /news/deep-dive/?s=<slug> links)
about/index.html               redirect stub (→ /#/about)
projects/index.html            redirect stub (→ /#/projects)
cyber-risk-quant/index.html    redirect stub (→ /#/about; archived pages live in git history)
cyber-security/index.html      redirect stub (→ /#/about)
news/news.json                 the feed file — written daily by a separate process
news/deep-dives.json           the deep-dive library (append-only full bodies)
news/README.md                 the writer contract for that process (schema, rules)
news/AGENT-INSTRUCTIONS.md     the step-by-step runbook for the writing agent
news/DEEP-DIVE-INSTRUCTIONS.md the runbook for the deep-dive agent
projects/dnd-shop/index.html   D&D Item Ledger (vendored single-file app)
projects/dnd-shop/README.md    the ledger's own manual, vendored from the dnd project
projects/rthunder/index.html   Rolling Thunder project page
projects/rthunder/BUILD-NOTES.md   how the MAME→WebAssembly build was made (vendored)
projects/rthunder/play/        the actual game page (patched upstream build)
projects/rthunder/play/assets/ the committed build: wasm core, ROM set, EmulatorJS fallback
projects/sorkgpt/index.html    SorkGPT stub (sidebar, thread, composer, settings drawer)
404.html                       GitHub Pages 404
assets/css/{site,chat}.css     design system (chrome pages) and chat chrome
assets/js/{site,chat}.js       chrome-page behaviour and the chat client
assets/img/favicon.svg         mark
assets/img/linkedin.svg        LinkedIn glyph (verified simple-icons path; also inlined in the pages)
scripts/                       check.mjs, package-rthunder.mjs
serve.ps1 + serve.cmd          local preview server (PowerShell — no installs needed)
serve.mjs                      the same server for when Node is installed
robots.txt · sitemap.xml       crawler instructions
```

The pre-refresh pages (multi-page brief, standalone quantification/security sections) are archived in
git history — `git show pre-refresh:index.html` (or the tag itself) gets them back.

The nav and footer are **duplicated HTML in the chrome pages** (`projects/rthunder/`,
`projects/sorkgpt/`, `404.html` — `grep -l "nav-links" */index.html 404.html` finds them). This is a
static site with no templating and no build step; injecting them with JavaScript would give search
engines and no-JS visitors an empty page. The front page (`index.html`) and the threat-actors page
carry their own nav and footer inline — change a menu item in both, and in the chrome pages that
still show it.

---

## The Daily Brief (the front page)

A **machine-written** daily brief of AI and security news, one entry per day,
each entry a list of short summaries linked to the original publishers. The
daily writer process — whatever builds it, on whatever schedule — touches
exactly one file: `news/news.json`. **Full contract: `news/README.md`**
(schema, ordering, the 90-day trim, validation). `node scripts/check.mjs`
validates the feed shape, so a malformed daily write is caught before a push,
not on the page.

Design in one paragraph: the writer prepends a day object to `news/news.json`,
the renderer (`assets/js/brief.js`) fetches it client-side (`cache: 'no-store'`)
and builds the page with `textContent`-safe escaping only (a hostile/malformed
feed cannot inject markup). The front page **is** the brief: the newest day is
the landing view, date cards page back through the editions, and search /
industry / topic filters look across every day. Story addresses are hash
routes — `/#/story/<date>/<n>` for a story, `/#/dive/<slug>` for a deep dive,
`/#/day/<date>` for one edition — and the old `/news/…` addresses redirect to
them. Publisher links open in a new tab and appear only under **Sources**
(and in a card's accordion); the title always opens the on-site page.

---

## Threat actors

`/threat-actors/` is the directory page over `news/threat-actors.json` (generated from the dossier
project, never hand-edited). `assets/js/threat-actors.js` fetches the feed
(`cache: 'no-store'`), renders the searchable/filterable card directory, and turns each card into
`/threat-actors/#/actor/<id>` using the same `article-head` / `article-cols` layout as a deep dive.
Markdown in the dossier fields is rendered to DOM nodes (links open in a new tab; internal `*.md`
cross-links map to another actor in the directory). The hero, cards and dossier pages show each
actor's `last_updated` date; the directory also has an Updated filter (last 1/7/14/30/90 days or
older than 90 days) and a last-updated sort. The page uses the front page's `brief.css` plus
`assets/css/threat-actors.css`; its header/footer are duplicated from `index.html` with a
"Threat actors" nav item. `scripts/check.mjs` validates the feed shape (section 5e).

---

## Publishing

Everything here is already in the working tree. From Windows, in this folder:

```
git status
git add -A
git commit -m "Redesign: static rewrite of the Sorklin Group site"
git push
```

GitHub Pages serves the push within a minute or two (Settings → Pages → Branch: `main` / root).
`CNAME` keeps `www.sorklin.com`; make sure your DNS `CNAME` record still points at
`sorklin.github.io` and "Enforce HTTPS" is on.

### Things deliberately left for you

1. **A public email, if you ever want one.** LinkedIn is the contact channel: a link in the front page's
    nav, and the buttons on the About view. No contact form, no dead mailbox, no scraped address. The work
    address is deliberately unpublished. (The old `/about/` page carried a `TODO: a public email?` marker;
    it is archived in git history via the `pre-refresh` tag if a personal address should ever sit beside
    the badge.)
2. **Corporate mode on the chrome pages.** The Rolling Thunder page's footer toggle hides every joke and
    swaps in board-safe copy (`data-joke` / `data-corp` pairs, persisted in localStorage). The rule:
    **a joke that carries a fact needs a `data-corp` twin**, or corporate mode deletes the fact along with
    the punchline. Pure aphorism may stand alone. The refreshed front page has no toggle by design.
3. **The employer disclosure.** The plain-language Axio disclosure sits in the About view of `index.html`
    ("Plainly stated, because it should be…"), outside any joke toggle on purpose. If the role changes,
    edit it — and the `<title>`/`description` tags.
4. **The old Webflow site.** Removed from the working tree in this change (`static/`, `storage/`,
   `.DS_Store`, the old `index.html`). It stays in git history — `git show 671cdc6:index.html` gets the
   last version back if you ever want a screenshot of it.

---

## Rolling Thunder

The play page is real: MAME 0.277's Namco System 86 driver compiled to WebAssembly, ROM mounted in the
in-memory filesystem, save states and DIP switches working. **And the build ships with the site**:
`projects/rthunder/play/assets/` holds the whole payload — the 56 MB `rthunder.wasm`, the glue and
bitmap font, the ROM set, and the EmulatorJS fallback runtime — committed next to the page. The site
is self-contained: GitHub Pages serves the game to anyone, the local servers serve it to the LAN, and
the page CRC-verifies every file against `manifest.json` before it will boot one (a silently truncated
download otherwise shows up as a black canvas and a very bad afternoon).

At boot the page resolves assets in this order:

1. `./assets/` next to the page — the committed copy (the normal path, works on every host)
2. `?remote=1`, or `RT_REMOTE_BASE` at the top of `projects/rthunder/play/index.html` — any origin that
   sends `Access-Control-Allow-Origin: *` (handy for testing a different build without staging it)

Re-staging after a rebuild of the core:

```
node scripts/package-rthunder.mjs --install-local --src D:\work\rthunder\app
```

That walks the source app folder, copies `wasm/`, `roms/` (including the 0.37b15-named legacy zip),
`emulatorjs/` and the boot probe into `play/assets/`, and rewrites `manifest.json` with size + CRC32
per file. Commit the result and push — the site is playable everywhere again.

### Why the build lives in the repo now

It used not to: the payload lived outside the site, because a website repo seemed the wrong place for
56 MB, and the plan was a private build repo fronted by a token-holding Cloudflare Worker — a browser
cannot read a private repo's raw URLs at all (`raw.githubusercontent.com` 403s the CORS preflight for
an `Authorization` header, verified 2026-09-28, so a token can never be attached from the page).
Shipping the files here deletes the whole dance: one repo, one push, playable on any client. The
arcade ROM's copyright belongs to its owner; it is included so the project runs — that decision is
this site owner's, and the emulator itself is home-grown.

### Known limits of this copy

- `?verify=1` POSTs to the upstream `app/server.js`, which Pages doesn't have.
- `probe.html` is a development page for the original folder; it will 404 its own fetch here.

---

## SorkGPT (stub, honestly labelled)

The interface is finished: sessions in localStorage, streaming render, markdown-lite, settings drawer,
connection tester, copy buttons, keyboard send. The **wire to Sork-o-Tron 6000 is not built**, and the page says
so in a banner rather than pretending.

It already speaks the OpenAI-compatible protocol — `POST <base>/v1/chat/completions` with SSE streaming,
plus a `/v1/models` probe in Settings. Point the Base URL at something real and the demo brain steps aside.

### TODO before this is useful

1. **An endpoint the browser may talk to.** Sork-o-Tron 6000 lives on the LAN and won't answer cross-origin
   requests from `www.sorklin.com`; exposing it directly would put an unauthenticated GPU on the internet.
   Put a small authenticating proxy in front and point the page at that.
2. **The family gate.** Access control belongs on that proxy, not in this file — anything a browser holds,
   a curious twelve-year-old can read. Options: a cookie issued by the proxy after a shared secret,
   Cloudflare Access in front of it, or HTTP Basic over TLS. Settings typed into the drawer persist in that
   browser's `localStorage` — fine for your household, not a security boundary.
3. **Model list.** `MODEL_HINTS` at the top of `assets/js/chat.js`. Free text on purpose, so this is
   cosmetic — but Sork-o-Tron 6000 should answer to something short.

---

## Conventions, if you add a page

- A new section of the brief/About/Projects site is a **view inside `index.html`** with a hash route
  (`#/…`) — see `assets/js/brief.js` §8. A standalone page (like the chrome pages) copies the `<head>`
  block and the nav/footer from `projects/rthunder/index.html`; run `node scripts/check.mjs`
  afterwards — it will catch a broken link or an unbalanced `<div>` immediately.
- Colours, spacing and fonts are CSS custom properties: at the top of `assets/css/brief.css` for the
  front page, `assets/css/site.css` for the chrome pages. Don't hardcode hex.
- Anything animated must sit inside `@media (prefers-reduced-motion: reduce)` handling — `brief.css`
  turns the front page's three animations off that way.
- On the chrome pages, humour is a `data-joke` span with a `data-corp` sibling. Joke optional, sibling
  required if the sentence matters — corporate mode would otherwise delete the fact along with the punchline.
