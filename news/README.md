# The Daily Brief — writer contract

The Daily Brief is **machine-written**: **the day's security news —
AI security and "regular" security — published every morning on the front
page.** A separate
process (not this repo's usual editors) owns the content. The only thing it
ever touches is:

```
news/news.json
```

Everything else in this folder is static chrome owned by the site. The front
page (`/`) renders the feed client-side from `assets/js/brief.js`; nothing
else needs to change when a new day is published. **For the step-by-step
runbook aimed at the writing agent, see `AGENT-INSTRUCTIONS.md`.**

---

## The file

```json
{
  "version": 3,
  "updated": "2026-10-11",
  "days": [
    {
      "date": "2026-10-11",
      "items": [
        {
          "category": "ai",
          "industry": [
            { "code": "52", "name": "Finance and Insurance" },
            { "code": "61", "name": "Educational Services" }
          ],
          "title": "Agent framework patches prompt-injection flaw exploited at a bank and a university",
          "tldr": "One punchy line, always visible under the title: the hook plus the single most important fact.",
          "source": "The Register",
          "url": "https://www.theregister.com/security/example-story/",
          "summary": "Two or three sentences on what actually happened and why it matters. Factual, no hype, no first-person.",
          "details": [
            "Key-fact bullets, one string each — timelines, versions, CVE ids, attribution, response steps.",
            "Keep each bullet one fact; the renderer shows them as a plain dash list inside the expandable box."
          ],
          "links": [
            { "label": "The Register — full write-up", "url": "https://www.theregister.com/security/example-story/" },
            { "label": "Vendor bulletin — advisory GHSA-xxxx", "url": "https://example.com/vendor-advisory/" }
          ]
        },
        {
          "category": "security",
          "title": "Ivanti patches VPN zero-day exploited in the wild",
          "tldr": "The collapsed view is exactly title + this line — so it should stand alone without the summary.",
          "source": "BleepingComputer",
          "url": "https://www.bleepingcomputer.com/news/security/example-story/",
          "summary": "Two or three sentences on what actually happened and why it matters. Factual, no hype, no first-person.",
          "details": ["One fact per string; omit details entirely for thin stories."],
          "links": [
            { "label": "BleepingComputer — original report", "url": "https://www.bleepingcomputer.com/news/security/example-story/" }
          ]
        }
      ]
    }
  ]
}
```

## What the page shows

Collapsed, each story card is: **category badge · source · industries ·
title (link) · TL;DR** — nothing else. The TL;DR is always shown in full,
never truncated. An item with no industries shows **Unspecified** in its meta
line. The title opens the story's **on-site page** (`/#/story/<date>/<n>`);
`url` and `links` are reached through **Sources** — in the card's
"Summary, key facts, sources +" accordion and on the story page. Everything
else — `summary`, `details` (labelled key facts) and `links` (a labelled
source list) — sits inside that accordion, collapsed by default. **Every
publisher link opens in a new tab** (`target="_blank" rel="noopener"`).

**Addresses**: each story lives at `/#/story/<date>/<n>`, where `<n>` is the
story's **1-based position in that day's `items` array** — derived from the
feed file itself, and the same numbering the old `#story-<date>-<n>` anchors
used (the old `/news/#story-…` addresses redirect). One edition is
`/#/day/<date>`. Reordering a day's items after publishing shifts that day's
story addresses (only stale external deep links care); adding a new day
never does. The industry filter lists all twenty NAICS sectors with counts
and has no "Unspecified" choice.

## Schema

| Field | Type | Rules |
|---|---|---|
| `version` | number | Always `3`. Bump only if the shape changes — and then update the renderer. |
| `updated` | string \| null | `YYYY-MM-DD` of the newest day, or `null` while the feed is empty. |
| `days` | array | **Newest day first.** Each entry is one calendar day. |
| `days[].date` | string | `YYYY-MM-DD`. One entry per date — never two. |
| `days[].items` | array | 0 or more stories. The renderer preserves your order within a day, so put the most important story first. |
| `items[].category` | string | `"ai"` = **AI security**: stories where AI is the target, the weapon or the incident — model breaches, prompt injection, AI-powered attacks, AI security policy. `"security"` = **"regular" security**: the rest of the wire — breaches, CVEs, ransomware, advisories, general cyber policy. A story spanning both gets the louder one. A pure AI story with no security angle does not belong in this feed. Anything else renders under a neutral "News" tag (it degrades, it doesn't disappear). |
| `items[].industry` | {`code`, `name`}[] | Optional. The top-level NAICS sectors (www.naics.com) of the story's **victims and targets** — each entry `{ "code": "52", "name": "Finance and Insurance" }`, both fields exactly as canonical. A vulnerability does **not** inherit the tool-maker's industry: a vLLM flaw exploited at a bank and a university is Finance and Insurance + Educational Services, not the developers' sector. The maker's industry appears only when the maker is itself the victim (their own tool turned on them). **Omit the field when none apply** — the page answers with an `Unspecified` pill (never write that string yourself). The full table and tagging rules live in `AGENT-INSTRUCTIONS.md` §Choosing industries; the checker validates codes and names against the same canonical map. |
| `items[].names` | string[] or {`name`, `type`}[] | Optional. The proper names the story is about or materially cites — tools, platforms, malware, attacker groups, operations, orgs, agencies, laws, people — in canonical casing ("Claude Code", not "claude code"). Each entry is a string, or `{ "name": "Lazarus Group", "type": "org" }` with `type` one of `tool, attack, operation, platform, org, agency, malware, law, person, other`. The word cloud counts these verbatim and prefers them over its automatic detection; omit the field when none apply. Full rules: `AGENT-INSTRUCTIONS.md` §Choosing names. |
| `items[].title` | string | The headline as summarised, ≤ ~120 characters. Plain text — never HTML or markdown. |
| `items[].tldr` | string | **One line, always visible** under the title in the collapsed view. Should stand alone: hook + the single most important fact. Plain text. |
| `items[].source` | string | Publication of the primary link, e.g. `"BleepingComputer"`. Plain text. |
| `items[].url` | string | **Absolute** `https://` URL of the primary story — shown under Sources (the title itself opens the story's on-site page). |
| `items[].summary` | string | 1–3 sentences, shown when the accordion opens. Plain text. No trailing "read more". |
| `items[].details` | string[] | Optional. The "Key facts" bullets — one fact per string (timelines, versions, CVE ids, attribution, response steps). Omit for thin stories. |
| `items[].links` | {`label`, `url`}[] | Optional. All sources for the story, primary one first — each rendered as a labelled link that opens in a new tab. `label` is `"Publication — short note"`; `url` must be absolute `https://`. |

The report you compile maps 1:1 onto this: story heading → `title`, **TL;DR**
→ `tldr`, **Summary** → `summary`, the **Key facts** bullets → `details`
(one string per bullet, markdown stripped), and the **Links** list →
`links` (`label` = the link's label text, `url` = the URL). `source` and
`url` come from the primary link.

Unknown extra fields are ignored by the renderer, so it is safe to add
metadata later without a version bump.

## The daily write, precisely

1. **Load** `news/news.json`.
2. **Prepend** today's day object `{ "date": "<today>", "items": [...] }`.
   If a day object with today's date already exists (a re-run), **replace**
   it — never duplicate a date.
3. **Trim**: drop day objects older than 90 days.
4. **Set** `updated` to today's `YYYY-MM-DD`.
5. **Write the whole file back** (it is a full-file rewrite, not an append).
6. **Validate**: `node scripts/check.mjs` must pass — it parses the feed and
   enforces the schema above, so run it before committing/pushing whatever
   transport you use.

That is the entire job. No HTML, no sitemap, no nav edits — the front page
and the checker both read this one file.

## Guarantees the renderer makes (so the writer doesn't have to)

- Feed content is inserted with escaping only — **markup in any string
  field is treated as text**, not HTML. Don't put entities or tags in the
  fields; they will show literally.
- `url` values that are not absolute `http(s)` links are dropped silently
  (and such items are skipped entirely, without renumbering the others).
- Days are re-sorted newest-first client-side, but keeping the file sorted is
  part of the contract anyway (the checker enforces it).
- Missing `source`, `summary`, `tldr`, `details` or `links` degrade gracefully
  (the accordion simply omits the missing sections). A missing/bad `title` or
  `url` is a contract violation (the checker catches it pre-push).
- Dates are parsed as calendar dates (no timezone slide).

## Local preview

```powershell
.\serve.ps1          # from the repo root, then open http://localhost:8080/
```

The page shows a "No briefings yet" state while `days` is empty — the
correct look until the first run. **The step-by-step runbook for whoever
writes the feed — human or agent — is `AGENT-INSTRUCTIONS.md`**; the rest
of this document is the design contract and the reasoning behind it.

## Design notes (why it is built this way)

- **One JSON file, not per-day HTML files**: the writer process stays a
  trivial read-modify-write of a single blob, the site stays a no-build
  static site, and GitHub Pages serves it as-is. At ~10 items/day the file
  is well under 200 KB at the 90-day cap — smaller than one article image.
- **Client-side render**: keeps the chrome in one place and lets filters /
  paging work without a server. The `<noscript>` fallback points at the raw
  JSON; this section is a reading convenience, not an archive of record.
- **The 90-day trim** is a writer responsibility, not a renderer one — the
  checker warns if the file outgrows it.
- **Deep dives are two-file.** A deep dive is long-form agent research, far
  too big for an expandable card, so the feed carries only a small card
  (`type: "deep-dive"` + `slug` + title/`tldr`/`source` — no body) under its
  day, and the full text lives in `news/deep-dives.json`: an append-only
  library (`version: 1`, `dives[]` with the full `tldr`/`summary`/
  `details`/`links`) that the 90-day trim never touches. The page
  `/#/dive/<slug>` renders the body client-side from that library under the
  same escaping-only safety rules (the old `/news/deep-dive/?s=<slug>`
  address redirects); a missing slug or file renders a readable error state
  with a way back. The checker cross-validates: every feed card's slug must
  exist in the library.
  **The deep-dive agent's runbook is `DEEP-DIVE-INSTRUCTIONS.md`.**

## Ideas deliberately left out (rough-out scope)

- RSS/Atom (`/news/rss.xml` the writer would also rewrite) — cheap to add
  later; the JSON already has everything an RSS generator needs.
- Per-item images, tags beyond the two, or per-day editorial notes.
- Search across the archive — 90 days is small enough to scroll.
