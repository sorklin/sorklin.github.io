/* Threat actors — directory, routing and dossier rendering.
   Plain vanilla JavaScript, no build step. Fetches /news/threat-actors.json (the
   generated dossier feed) and renders the browse view and the #/actor/<id> pages. */
'use strict';

(function () {
  // Filled by ingest() once the feed has been fetched. The collections are
  // mutated in place so the exported references stay current.
  const actors = [];
  const byId = new Map();
  const categories = [];
  const catIndex = new Map();
  const stats = { total: 0, dossiers: 0, longTail: 0, stubs: 0, categories: 0 };
  const meta = { version: null, updated: '', lastUpdated: '', generatedFrom: '' };

  /* ---------- small DOM helpers ---------- */
  function h(tag, props, ...children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [key, value] of Object.entries(props)) {
        if (value == null || value === false) continue;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key === 'on') {
          for (const [ev, fn] of Object.entries(value)) node.addEventListener(ev, fn);
        } else if (value === true) node.setAttribute(key, '');
        else if (key in node) {
          try { node[key] = value; } catch { node.setAttribute(key, value); }
        } else node.setAttribute(key, String(value));
      }
    }
    appendChildren(node, children);
    return node;
  }
  function appendChildren(node, children) {
    for (const child of children) {
      if (child == null || child === false) continue;
      if (Array.isArray(child)) appendChildren(node, child);
      else if (child instanceof Node) node.append(child);
      else node.append(document.createTextNode(String(child)));
    }
  }
  const $ = (id) => document.getElementById(id);
  const str = (v) => String(v == null ? '' : v).trim();
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const isHttp = (u) => /^https?:\/\//i.test(String(u || ''));

  /* ---------- labels ---------- */
  const CATEGORY_LABELS = {
    'ransomware majors': 'Ransomware majors',
    'China-nexus + DPRK': 'China-nexus + DPRK',
    'ransomware tail + data-theft extortion': 'Ransomware tail + data-theft extortion',
    'Russia + Iran + other-state + hacktivist': 'Russia + Iran + other-state + hacktivist',
    'financial + Com-tier + other eCrime': 'Financial + Com-tier + other eCrime',
    'long-tail micro brands (tracker-only evidence)': 'Long-tail micro brands',
  };
  const CATEGORY_SHORT = {
    'ransomware tail + data-theft extortion': 'Ransomware tail + data theft',
    'Russia + Iran + other-state + hacktivist': 'Russia, Iran & other state',
    'long-tail micro brands (tracker-only evidence)': 'Long-tail micro brands',
  };
  const ENTRY_LABELS = {
    dossier: 'Dossier',
    'long-tail': 'Long-tail',
    'cross-reference stub': 'Cross-reference',
  };
  const CLAIM_LABELS = {
    'vendor-attributed': 'Vendor attributed',
    'self-claim': 'Self-claimed',
    'ecosystem-inferred': 'Ecosystem inferred',
  };
  const categoryLabel = (key) => CATEGORY_LABELS[key] || key || 'Uncategorised';
  const categoryShort = (key) => CATEGORY_SHORT[key] || categoryLabel(key);
  const entryLabel = (key) => ENTRY_LABELS[key] || (key ? key.charAt(0).toUpperCase() + key.slice(1) : '');
  const claimLabel = (key) => CLAIM_LABELS[key] || (key ? String(key).replace(/[-_]/g, ' ') : '');

  /* ---------- date / text helpers ---------- */
  function fmtDate(iso) {
    const s = str(iso);
    if (!s) return '';
    const d = new Date(s.slice(0, 10) + 'T12:00:00');
    if (isNaN(d.getTime())) return s;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  const DAY_MS = 86400000;
  const UPDATED_LABELS = {
    1: 'in the last day',
    7: 'in the last 7 days',
    14: 'in the last 14 days',
    30: 'in the last 30 days',
    90: 'in the last 90 days',
    older: 'more than 90 days ago',
  };
  function actorLastUpdated(actor) {
    return str(actor && (actor.last_updated || actor.compiled));
  }
  function dateUTC(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(iso).slice(0, 10));
    return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  }
  function daysSince(iso) {
    const then = dateUTC(iso);
    if (!Number.isFinite(then)) return null;
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.floor((today - then) / DAY_MS);
  }
  function matchesUpdated(actor, value) {
    if (value === 'all') return true;
    const days = daysSince(actorLastUpdated(actor));
    if (days == null) return false;
    if (value === 'older') return days >= 90;
    const daysWindow = Number(value);
    // The window is today plus the preceding N−1 days; a future date is kept.
    return Number.isFinite(daysWindow) && days < daysWindow;
  }
  function plainText(md) {
    return String(md == null ? '' : md)
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*\n]+)\*/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/^\s*\d+\.\s+/gm, '')
      .replace(/^\s*\|.*\|\s*$/gm, (row) => row.replace(/\|/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
  }
  function truncate(text, limit) {
    const s = str(text);
    if (s.length <= limit) return s;
    const cut = s.slice(0, limit);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    if (end > limit * 0.55) return cut.slice(0, end + 1);
    const space = cut.lastIndexOf(' ');
    return (space > 0 ? cut.slice(0, space) : cut).replace(/[.,;:\s]+$/, '') + '…';
  }
  function excerptOf(actor, limit = 210) {
    const md = actor.profile_md || actor.summary_md || '';
    const blocks = String(md).split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    const first = blocks.find((b) => !/^#{1,6}\s/.test(b) && !/^\|/.test(b) && !/^---/.test(b)) || blocks[0] || '';
    return truncate(plainText(first), limit);
  }
  function stripAliasLabel(md) {
    const text = str(md);
    const nl = text.indexOf('\n');
    const first = nl >= 0 ? text.slice(0, nl) : text;
    const m = /^(.*?)(?:::|\.:)\s*(.*)$/.exec(first);
    if (m) return m[2] + (nl >= 0 ? '\n' + text.slice(nl + 1) : '');
    return text;
  }

  /* ---------- markdown (the small subset the dossiers use) ---------- */
  const extern = (href) => ({ href, external: true });
  function resolveMdLink(rawUrl) {
    const u = str(rawUrl);
    if (/^https?:\/\//i.test(u)) return extern(u);
    if (/^mailto:/i.test(u)) return extern(u);
    if (/^#\//.test(u)) return { href: u, external: false };
    if (/\.md$/i.test(u)) {
      const id = u.split('/').pop().replace(/\.md$/i, '');
      if (byId.has(id)) return { href: actorHref(id), external: false };
    }
    return null;
  }
  const INLINE = /\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\n]+)\*|~~([^~]+)~~/g;
  function appendInline(parent, text) {
    const s = String(text == null ? '' : text);
    let last = 0;
    let m;
    // A fresh regex per call: appendInline recurses for bold/italic spans, and a
    // shared global regex would have its lastIndex reset by the inner call.
    const re = new RegExp(INLINE.source, 'g');
    while ((m = re.exec(s))) {
      if (m.index > last) parent.append(document.createTextNode(s.slice(last, m.index)));
      if (m[1] !== undefined) {
        const label = m[1];
        const resolved = resolveMdLink(m[2]);
        if (resolved) {
          const a = h('a', { href: resolved.href }, label);
          if (resolved.external) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
          parent.append(a);
        } else {
          appendInline(parent, label);
        }
      } else if (m[3] !== undefined) {
        parent.append(h('code', null, m[3]));
      } else if (m[4] !== undefined) {
        const strong = document.createElement('strong');
        appendInline(strong, m[4]);
        parent.append(strong);
      } else if (m[5] !== undefined) {
        const em = document.createElement('em');
        appendInline(em, m[5]);
        parent.append(em);
      } else if (m[6] !== undefined) {
        const del = document.createElement('s');
        appendInline(del, m[6]);
        parent.append(del);
      }
      last = m.index + m[0].length;
    }
    if (last < s.length) parent.append(document.createTextNode(s.slice(last)));
  }
  function splitTableRow(line) {
    const s = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return s.split('|').map((c) => c.trim());
  }
  const isTableSeparator = (line) => /^\s*\|?\s*:?-{3,}/.test(line);
  const leading = (line) => (line.match(/^\s*/) || [''])[0].replace(/\t/g, '  ').length;
  const LIST_RE = /^(\s*)([-*+]|\d+\.)\s+(.*)$/;

  function parseList(lines, start, baseIndent) {
    const ordered = /^\s*\d+\.\s+/.test(lines[start]);
    const list = document.createElement(ordered ? 'ol' : 'ul');
    const items = [];
    let i = start;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) break;
      const indent = leading(line);
      const m = LIST_RE.exec(line);
      if (!m || indent < baseIndent) break;
      if (indent > baseIndent) {
        if (!items.length) break;
        const nested = parseList(lines, i, indent);
        items[items.length - 1].children.push(nested.el);
        i = nested.next;
        continue;
      }
      items.push({ text: m[3], children: [] });
      i++;
      // Continuation lines (and a wrapped link/bold span) belong to this item.
      while (i < lines.length && lines[i].trim()) {
        const next = lines[i];
        if (LIST_RE.test(next)) break;
        if (leading(next) > baseIndent) {
          items[items.length - 1].text += ' ' + next.trim();
          i++;
        } else break;
      }
    }
    for (const item of items) {
      const li = document.createElement('li');
      appendInline(li, item.text);
      for (const child of item.children) li.append(child);
      list.append(li);
    }
    return { el: list, next: i };
  }
  function startsBlock(lines, i) {
    const line = lines[i];
    return /^\s{0,3}#{1,6}\s+/.test(line)
      || /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)
      || /^\s*(?:[-*+]|\d+\.)\s+/.test(line)
      || /^\s*>\s?/.test(line)
      || (/^\s*\|/.test(line) && i + 1 < lines.length && isTableSeparator(lines[i + 1]));
  }
  function mdToFragment(md) {
    const frag = document.createDocumentFragment();
    const lines = String(md == null ? '' : md).replace(/\r\n?/g, '\n').split('\n');
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }
      if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        frag.append(h('hr'));
        i++;
        continue;
      }
      const heading = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      if (heading) {
        const level = Math.min(Math.max(heading[1].length, 2), 4);
        const el = document.createElement('h' + level);
        appendInline(el, heading[2]);
        frag.append(el);
        i++;
        continue;
      }
      if (/^\s*\|/.test(line) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
        const wrap = h('div', { class: 'ta-table-wrap' });
        const table = document.createElement('table');
        const thead = document.createElement('thead');
        const headTr = document.createElement('tr');
        for (const cell of splitTableRow(line)) {
          const th = document.createElement('th');
          appendInline(th, cell);
          headTr.append(th);
        }
        thead.append(headTr);
        table.append(thead);
        i += 2;
        const tbody = document.createElement('tbody');
        while (i < lines.length && /^\s*\|/.test(lines[i]) && !isTableSeparator(lines[i])) {
          const tr = document.createElement('tr');
          for (const cell of splitTableRow(lines[i])) {
            const td = document.createElement('td');
            appendInline(td, cell);
            tr.append(td);
          }
          tbody.append(tr);
          i++;
        }
        table.append(tbody);
        wrap.append(table);
        frag.append(wrap);
        continue;
      }
      if (LIST_RE.test(line)) {
        const parsed = parseList(lines, i, leading(line));
        frag.append(parsed.el);
        i = parsed.next;
        continue;
      }
      if (/^\s*>\s?/.test(line)) {
        const quote = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          quote.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        const bq = document.createElement('blockquote');
        appendChildren(bq, [mdToFragment(quote.join('\n'))]);
        frag.append(bq);
        continue;
      }
      if (startsBlock(lines, i)) {
        // Defensive: a block starter we didn't handle (should not happen) — render one line.
        const p = document.createElement('p');
        appendInline(p, line.trim());
        frag.append(p);
        i++;
        continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) {
        para.push(lines[i].trim());
        i++;
      }
      const p = document.createElement('p');
      appendInline(p, para.join(' '));
      frag.append(p);
    }
    return frag;
  }

  /* ---------- normalise the data ---------- */
  function makeActor(a, index) {
    const actor = Object.assign({}, a, {
      _index: index,
      _profile: str(a.profile_md),
      _summary: str(a.summary_md),
      _economics: str(a.economics_md),
      _alias: str(a.alias_map_md),
      _status: str(a.status_md),
      _events: Array.isArray(a.events) ? a.events : [],
      _attack: Array.isArray(a.attack) ? a.attack : [],
      _disputed: Array.isArray(a.disputed) ? a.disputed : [],
      _sources: Array.isArray(a.sources) ? a.sources.filter((s) => s && isHttp(s.url)) : [],
      _industry: Array.isArray(a.industry) ? a.industry.filter((x) => x && x.name) : [],
      _unmapped: Array.isArray(a.industry_unmapped) ? a.industry_unmapped : [],
      _stories: Array.isArray(a.story_links) ? a.story_links : [],
    });
    actor._lastUpdated = actorLastUpdated(actor);
    actor._excerpt = excerptOf(actor, 210);
    return actor;
  }
  function ingest(raw) {
    const rawActors = Array.isArray(raw && raw.actors) ? raw.actors : [];
    actors.length = 0;
    actors.push(...rawActors.map(makeActor));
    byId.clear();
    for (const a of actors) byId.set(a.id, a);

    // Category list in first-appearance order, with counts.
    const catCounts = new Map();
    for (const a of actors) catCounts.set(a.category, (catCounts.get(a.category) || 0) + 1);
    categories.length = 0;
    [...catCounts.keys()].forEach((key, i) => {
      categories.push({ key, i, label: categoryLabel(key), short: categoryShort(key), count: catCounts.get(key) });
    });
    catIndex.clear();
    for (const c of categories) catIndex.set(c.key, c.i);

    // One lowercase blob per actor for the search boxes.
    for (const a of actors) {
      const bits = [a.name, a.id, a.roster_row, categoryLabel(a.category), entryLabel(a.entry_type),
        a._lastUpdated, a._profile, a._summary, a._economics, a._alias, a._status];
      for (const ev of a._events) bits.push(ev.title, ev.text_md, ev.claim_type, ev.claim_note);
      for (const t of a._attack) bits.push(t.technique, t.technique_id, t.technique_id_note, t.reasoning_md);
      for (const s of a._sources) bits.push(s.label);
      for (const ind of a._industry) bits.push(ind.name);
      for (const u of a._unmapped) bits.push(u);
      for (const l of a._stories) bits.push(l.title, l.matched);
      a._search = plainText(bits.filter(Boolean).join(' ')).toLowerCase();
    }
    Object.assign(stats, {
      total: actors.length,
      dossiers: actors.filter((a) => a.entry_type === 'dossier').length,
      longTail: actors.filter((a) => a.entry_type === 'long-tail').length,
      stubs: actors.filter((a) => a.entry_type === 'cross-reference stub').length,
      categories: categories.length,
    });
    const dates = actors.map((a) => a._lastUpdated).filter(Boolean).sort();
    const maxActorDate = dates.length ? dates[dates.length - 1] : '';
    Object.assign(meta, {
      version: raw ? raw.version : null,
      updated: (raw && raw.updated) || maxActorDate,
      lastUpdated: (raw && raw.last_updated) || (raw && raw.updated) || maxActorDate,
      generatedFrom: raw ? raw.generated_from : '',
    });
  }

  function fillStats(root = document) {
    const values = { total: stats.total, dossiers: stats.dossiers, longTail: stats.longTail, stubs: stats.stubs, categories: stats.categories };
    root.querySelectorAll('[data-stat]').forEach((el) => {
      const v = values[el.getAttribute('data-stat')];
      if (v != null) el.textContent = String(v);
    });
    const setMeta = (key, value) => {
      if (!value) return;
      root.querySelectorAll(`[data-meta="${key}"]`).forEach((el) => {
        el.textContent = fmtDate(value);
        if (el.tagName === 'TIME') el.setAttribute('datetime', value);
      });
    };
    setMeta('updated', meta.updated);
    setMeta('lastUpdated', meta.lastUpdated);
  }
  function matches(actor, query) {
    const terms = String(query || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
    return terms.every((term) => actor._search.includes(term));
  }
  function actorHref(id) { return '#/actor/' + encodeURIComponent(id); }
  function parseActorRoute(hash) {
    const m = /^#\/actor\/(.+)$/.exec(hash == null ? location.hash : hash);
    if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch { return null; }
  }
  function clearActorHash() {
    if (!parseActorRoute()) return;
    // replaceState keeps the back button clean on http(s). Browsers can refuse
    // it on file:// (opaque origin), where the mockups also run, so fall back
    // to clearing the fragment directly.
    try {
      history.replaceState(null, '', location.pathname + location.search);
    } catch {
      try { location.hash = ''; } catch { /* nothing left to do */ }
    }
  }

  /* ---------- dossier pieces ---------- */
  function entryBadge(actor) {
    const cls = actor.entry_type === 'long-tail' ? 'badge dev' : 'badge';
    return h('span', { class: cls }, entryLabel(actor.entry_type));
  }
  function metaLine(actor) {
    const bits = [];
    if (actor.roster_row) bits.push('Roster ' + actor.roster_row);
    if (actor._lastUpdated) bits.push('Last updated ' + fmtDate(actor._lastUpdated));
    if (actor.compiled && actor.compiled !== actor._lastUpdated) bits.push('Compiled ' + fmtDate(actor.compiled));
    if (actor._events.length) bits.push(plural(actor._events.length, 'timeline entry', 'timeline entries'));
    if (actor._attack.length) bits.push(plural(actor._attack.length, 'ATT&CK technique', 'ATT&CK techniques'));
    if (actor._sources.length) bits.push(plural(actor._sources.length, 'source', 'sources'));
    return bits.join(' · ');
  }
  function srcLink(s) {
    if (!s || !isHttp(s.url)) return null;
    return h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, (s.label || s.url) + ' ↗');
  }
  function inlineSources(list) {
    const wrap = h('div', { class: 'ta-inline-links' });
    const valid = (Array.isArray(list) ? list : []).filter((s) => s && isHttp(s.url));
    valid.forEach((s, i) => {
      if (i) wrap.append(h('span', { class: 'ta-sep', 'aria-hidden': 'true' }, ' · '));
      wrap.append(srcLink(s));
    });
    return valid.length ? wrap : null;
  }
  function sourcesList(list) {
    const ol = h('ol', { class: 'sources' });
    list.forEach((s) => {
      const link = srcLink(s);
      if (link) ol.append(h('li', null, link));
    });
    return ol;
  }
  function sourcesSection(actor) {
    const section = h('section', { class: 'ta-section ta-sources' });
    section.append(h('h2', null, 'Sources ', h('span', { class: 'ta-count' }, actor._sources.length)));
    if (!actor._sources.length) {
      section.append(h('p', { class: 'text-s text-muted' }, 'No source links in the snapshot.'));
      return section;
    }
    if (actor._sources.length <= 10) {
      section.append(sourcesList(actor._sources));
    } else {
      const details = h('details', { class: 'ta-sources-details' });
      details.append(h('summary', null, 'Show all ' + plural(actor._sources.length, 'source', 'sources')));
      details.append(sourcesList(actor._sources));
      section.append(details);
    }
    return section;
  }
  function eventsSection(actor) {
    const section = h('section', { class: 'ta-section ta-events' });
    section.append(h('h2', null, 'Timeline ', h('span', { class: 'ta-count' }, actor._events.length)));
    const list = h('div', { class: 'ta-event-list' });
    for (const ev of actor._events) {
      const headBits = [];
      if (ev.group) headBits.push(h('span', { class: 'ta-event-group' }, ev.group));
      if (ev.claim_type) headBits.push(h('span', { class: 'ta-claim' }, claimLabel(ev.claim_type)));
      const article = h('article', { class: 'ta-event' });
      if (headBits.length) article.append(h('div', { class: 'ta-event-head' }, headBits));
      if (ev.title) article.append(h('h3', null, ev.title));
      if (ev.text_md) article.append(h('div', { class: 'ta-prose ta-event-text' }, mdToFragment(ev.text_md)));
      if (ev.claim_note) article.append(h('p', { class: 'ta-event-note' }, h('strong', null, 'Attribution: '), ev.claim_note));
      const links = inlineSources(ev.sources);
      if (links) article.append(links);
      list.append(article);
    }
    section.append(list);
    return section;
  }
  function attackSection(actor) {
    const section = h('section', { class: 'ta-section ta-attack' });
    section.append(h('h2', null, 'ATT&CK techniques ', h('span', { class: 'ta-count' }, actor._attack.length)));
    const list = h('div', { class: 'ta-tech-list' });
    for (const t of actor._attack) {
      const conf = Number(t.confidence);
      const hasConf = Number.isFinite(conf);
      const summary = h('summary', null,
        h('span', { class: 'ta-tech-id' }, t.technique_id || '—'),
        h('span', { class: 'ta-tech-name' }, t.technique || 'Unnamed technique'),
        hasConf ? h('span', { class: 'ta-tech-conf' },
          h('progress', { max: 100, value: Math.max(0, Math.min(100, conf)), 'aria-label': 'Confidence in this technique' }),
          Math.round(conf) + '%'
        ) : null
      );
      const hasBody = !!(t.reasoning_md || t.technique_id_note || (t.sources && t.sources.length));
      if (hasBody) {
        const details = h('details', { class: 'ta-tech' }, summary);
        const body = h('div', { class: 'ta-tech-body' });
        if (t.technique_id_note) body.append(h('p', { class: 'ta-note' }, 'ID note: ' + t.technique_id_note));
        if (t.reasoning_md) body.append(h('div', { class: 'ta-prose' }, mdToFragment(t.reasoning_md)));
        const links = inlineSources(t.sources);
        if (links) body.append(links);
        details.append(body);
        list.append(details);
      } else {
        list.append(h('div', { class: 'ta-tech ta-tech-static' }, summary));
      }
    }
    section.append(list);
    return section;
  }
  function disputedSection(actor) {
    const section = h('section', { class: 'ta-section ta-disputed' });
    section.append(h('h2', null, 'Disputed & unresolved ', h('span', { class: 'ta-count' }, actor._disputed.length)));
    const ul = h('ul', { class: 'ta-disputes' });
    for (const d of actor._disputed) {
      const li = document.createElement('li');
      if (d.text_md) li.append(h('div', { class: 'ta-prose' }, mdToFragment(d.text_md)));
      const links = inlineSources(d.sources);
      if (links) li.append(links);
      ul.append(li);
    }
    section.append(ul);
    return section;
  }
  function sideNode(actor) {
    const side = h('aside', { class: 'article-side ta-side' });
    const facts = h('div', { class: 'ta-side-block' });
    facts.append(h('h2', null, 'Quick facts'));
    const dl = h('dl', { class: 'ta-facts' });
    const fact = (label, value) => { dl.append(h('dt', null, label), h('dd', null, value)); };
    fact('Category', categoryLabel(actor.category));
    fact('Roster row', actor.roster_row || '—');
    fact('Entry type', entryLabel(actor.entry_type));
    if (actor._lastUpdated) fact('Last updated', fmtDate(actor._lastUpdated));
    if (actor.compiled && actor.compiled !== actor._lastUpdated) fact('Compiled', fmtDate(actor.compiled));
    fact('Timeline', actor._events.length ? plural(actor._events.length, 'entry', 'entries') : 'None');
    fact('ATT&CK', actor._attack.length ? plural(actor._attack.length, 'technique', 'techniques') : 'None');
    fact('Sources', String(actor._sources.length));
    facts.append(dl);
    side.append(facts);

    if (actor._industry.length || actor._unmapped.length) {
      const block = h('div', { class: 'ta-side-block' });
      block.append(h('h2', null, 'Industries'));
      if (actor._industry.length) {
        const chips = h('div', { class: 'ta-chips' });
        for (const ind of actor._industry) chips.append(h('span', { class: 'ta-chip' }, ind.name));
        block.append(chips);
      }
      if (actor._unmapped.length) {
        const chips = h('div', { class: 'ta-chips ta-chips-unmapped' });
        for (const u of actor._unmapped) chips.append(h('span', { class: 'ta-chip' }, 'Unmapped: ' + u));
        block.append(chips);
      }
      side.append(block);
    }

    if (actor._stories.length) {
      const block = h('div', { class: 'ta-side-block' });
      block.append(h('h2', null, 'In the brief'));
      const ul = h('ul', { class: 'ta-story-list' });
      for (const l of actor._stories) {
        let href = '';
        if (l.feed === 'deep-dive' && l.slug) href = '/#/dive/' + encodeURIComponent(l.slug);
        else if (isHttp(l.url)) href = l.url;
        if (!href) continue;
        const external = isHttp(href);
        const a = h('a', { href }, l.title || l.slug || l.url);
        if (external) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        const when = l.date ? fmtDate(l.date) : '';
        ul.append(h('li', null,
          when ? h('span', { class: 'ta-story-when' }, when) : null,
          a
        ));
      }
      block.append(ul);
      side.append(block);
    }
    return side;
  }

  function mountDetail(container, actor, opts = {}) {
    container.replaceChildren();
    if (opts.back) {
      container.append(h('a', { class: 'ta-back', href: opts.back }, opts.backLabel || '← All threat actors'));
    }
    const head = h('header', { class: 'article-head ta-detail-head' },
      h('div', { class: 'ta-head-row' }, h('span', { class: 'eyebrow' }, categoryLabel(actor.category)), entryBadge(actor)),
      h('h1', null, actor.name),
      actor._excerpt ? h('p', { class: 'ta-detail-lede' }, actor._excerpt) : null,
      h('p', { class: 'meta' }, metaLine(actor))
    );
    container.append(head);

    const cols = h('div', { class: 'article-cols' });
    const main = h('article', { class: 'article-main ta-prose ta-detail-main' });

    if (actor._profile) {
      main.append(h('div', { class: 'ta-prose' }, mdToFragment(actor._profile)));
    } else if (actor._summary) {
      main.append(h('h2', null, 'Summary'));
      main.append(h('div', { class: 'ta-prose' }, mdToFragment(actor._summary)));
    }
    if (actor._alias) {
      main.append(h('h2', null, 'Aliases & cluster map'));
      main.append(h('div', { class: 'ta-prose' }, mdToFragment(stripAliasLabel(actor._alias))));
    }
    if (actor._events.length) main.append(eventsSection(actor));
    if (actor._attack.length) main.append(attackSection(actor));
    if (actor._disputed.length) main.append(disputedSection(actor));
    if (actor._economics) main.append(h('div', { class: 'ta-prose' }, mdToFragment(actor._economics)));
    if (actor._status) {
      main.append(h('h2', null, 'Status'));
      main.append(h('div', { class: 'ta-prose' }, mdToFragment(actor._status)));
    }
    main.append(sourcesSection(actor));

    cols.append(main, sideNode(actor));
    container.append(cols);
  }

  /* ---------- page chrome ---------- */
  function initChrome() {
    const theme = $('theme');
    if (theme) {
      theme.addEventListener('click', () => {
        const sig = document.body.classList.toggle('sig');
        document.body.classList.toggle('pin', !sig);
        theme.textContent = sig ? 'Switch to pinned style' : 'Switch to Signal colours';
      });
    }
    const toTop = $('to-top');
    if (toTop) {
      const update = () => {
        toTop.hidden = !(document.documentElement.scrollHeight > innerHeight + 40 && scrollY > 300);
      };
      addEventListener('scroll', update, { passive: true });
      addEventListener('resize', update);
      toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }));
      update();
    }
  }

  const TA = {
    actors, byId, categories, catIndex, stats, meta, ingest,
    categoryLabel, categoryShort, entryLabel, claimLabel,
    h, $, str, plural, fmtDate, plainText, truncate, excerptOf,
    mdToFragment, mountDetail, matches, actorHref, parseActorRoute, clearActorHash,
    fillStats, entryBadge, srcLink, initChrome, reducedMotion,
  };



  /* ---------- directory view (the Option A layout) ---------- */
  const state = { cat: 'all', q: '', sort: 'name', updated: 'all' };
  const BASE_TITLE = document.title;
  let browseScroll = 0;
  let currentActorId = null;

  function sortedActors() {
    let list = TA.actors.filter((a) => (state.cat === 'all' || a.category === state.cat)
      && matchesUpdated(a, state.updated)
      && TA.matches(a, state.q));
    const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    const sorters = {
      name: byName,
      category: (a, b) => ((TA.catIndex.get(a.category) ?? 0) - (TA.catIndex.get(b.category) ?? 0)) || byName(a, b),
      sources: (a, b) => (b._sources.length - a._sources.length) || byName(a, b),
      events: (a, b) => (b._events.length - a._events.length) || byName(a, b),
      updated: (a, b) => (b._lastUpdated || '').localeCompare(a._lastUpdated || '') || byName(a, b),
    };
    return list.slice().sort(sorters[state.sort] || byName);
  }

  function cardNode(a) {
    const cat = String(TA.catIndex.get(a.category) ?? 0);
    return h('a', { class: 'ta-card', href: TA.actorHref(a.id), 'data-cat': cat, 'data-type': a.entry_type || '' },
      h('div', { class: 'ta-card-top' },
        h('span', { class: 'ta-card-roster' }, a.roster_row ? 'Roster ' + a.roster_row : ''),
        TA.entryBadge(a)
      ),
      h('h2', null, a.name),
      h('span', { class: 'ta-card-cat' }, TA.categoryShort(a.category)),
      a._excerpt ? h('p', { class: 'ta-card-excerpt' }, a._excerpt) : null,
      a._lastUpdated ? h('span', { class: 'ta-card-updated' },
        'Last updated ',
        h('time', { datetime: a._lastUpdated }, TA.fmtDate(a._lastUpdated))
      ) : null,
      h('div', { class: 'ta-card-meta' },
        a._events.length ? h('span', null, TA.plural(a._events.length, 'event', 'events')) : null,
        a._attack.length ? h('span', null, TA.plural(a._attack.length, 'technique', 'techniques')) : null,
        h('span', null, TA.plural(a._sources.length, 'source', 'sources'))
      )
    );
  }

  function renderTabs() {
    const tabs = $('category-tabs');
    tabs.replaceChildren();
    tabs.append(h('button', { type: 'button', class: 'tab', 'data-cat': 'all', 'aria-pressed': String(state.cat === 'all') },
      'All actors ', h('span', { class: 'ta-tab-count' }, TA.stats.total)));
    for (const cat of TA.categories) {
      tabs.append(h('button', { type: 'button', class: 'tab', 'data-cat': cat.key, 'aria-pressed': String(state.cat === cat.key) },
        cat.short + ' ', h('span', { class: 'ta-tab-count' }, cat.count)));
    }
  }

  function renderGrid() {
    const list = sortedActors();
    $('grid').replaceChildren(...list.map(cardNode));
    const bits = [];
    if (state.cat !== 'all') bits.push(`in ${TA.categoryLabel(state.cat)}`);
    if (state.updated !== 'all') bits.push(`updated ${UPDATED_LABELS[state.updated] || `in the last ${state.updated} days`}`);
    if (state.q) bits.push(`matching “${state.q}”`);
    const filtered = bits.length > 0;
    let label = filtered
      ? `Showing ${list.length} of ${TA.stats.total} ${list.length === 1 ? 'actor' : 'actors'}`
      : TA.plural(TA.stats.total, 'actor', 'actors');
    if (bits.length) label += ' ' + bits.join(' · ');
    $('count').textContent = label;
    const empty = $('empty');
    empty.hidden = list.length > 0;
    if (!list.length) empty.textContent = 'No actors match those filters. Try a different search, category, or update window.';
    $('category-tabs').querySelectorAll('button[data-cat]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-cat') === state.cat));
    });
  }

  function resetBrowseView() {
    $('view-browse').hidden = false;
    $('view-detail').hidden = true;
    document.title = BASE_TITLE;
  }

  function applyRoute() {
    const id = TA.parseActorRoute();
    if (!id) {
      const wasDetail = currentActorId !== null;
      currentActorId = null;
      resetBrowseView();
      if (wasDetail) window.scrollTo(0, browseScroll);
      return;
    }
    const actor = TA.byId.get(id);
    if (!actor) {
      TA.clearActorHash();
      const wasDetail = currentActorId !== null;
      currentActorId = null;
      resetBrowseView();
      if (wasDetail) window.scrollTo(0, browseScroll);
      return;
    }
    if (currentActorId === null) browseScroll = scrollY;
    currentActorId = id;
    $('view-browse').hidden = true;
    $('view-detail').hidden = false;
    const detail = $('detail');
    TA.mountDetail(detail, actor, { back: '#/', backLabel: '← All threat actors' });
    const title = detail.querySelector('h1');
    if (title) title.id = 'detail-title';
    document.title = actor.name + ' · ' + BASE_TITLE;
    window.scrollTo(0, 0);
  }

  function bindControls() {
    $('category-tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-cat]');
      if (!btn) return;
      state.cat = btn.getAttribute('data-cat');
      renderGrid();
    });
    $('search').addEventListener('input', (e) => {
      state.q = e.target.value;
      renderGrid();
    });
    $('sort').addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderGrid();
    });
    $('updated').addEventListener('change', (e) => {
      state.updated = e.target.value;
      renderGrid();
    });
    $('clear').addEventListener('click', () => {
      state.cat = 'all';
      state.q = '';
      state.sort = 'name';
      state.updated = 'all';
      $('search').value = '';
      $('sort').value = 'name';
      $('updated').value = 'all';
      renderGrid();
    });
    window.addEventListener('hashchange', applyRoute);
  }

  async function init() {
    initChrome();
    try {
      const res = await fetch('/news/threat-actors.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const raw = await res.json();
      ingest(raw);
      if (!TA.actors.length) throw new Error('The feed contains no actors.');
      fillStats();
      renderTabs();
      renderGrid();
      bindControls();
      applyRoute();
    } catch (err) {
      console.error('Threat actors feed:', err);
      $('count').textContent = 'The threat actor feed could not be loaded.';
      const empty = $('empty');
      empty.hidden = false;
      empty.textContent = 'Could not load /news/threat-actors.json. Try again in a moment.';
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
