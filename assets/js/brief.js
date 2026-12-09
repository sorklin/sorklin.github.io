/* The Sorklin Group, "Option D". Vanilla JavaScript: no framework, no build step.
   Reads the two feed files written by the publishing process and never modifies them.
   See docs/BEHAVIOUR.md for the rules each section implements. */
'use strict';

/* ================= 1. Settings ================= */
const NEWS_URL = '/news/news.json';
const DIVES_URL = '/news/deep-dives.json';
const RIBBON_SIZE = 7;      // date cards visible at once; also the arrow step
const RESULT_PAGE = 25;     // search / industry results per "Show more results"
const DIVE_PAGE = 10;       // deep dives per "Show N more"
const PANEL_DIVES = 6;      // newest deep dives in the panel under the cards
const CLOUD_SIZE = 60;      // words in the word cloud
const SECTORS = [
  ['11', 'Agriculture, Forestry, Fishing and Hunting'], ['21', 'Mining'], ['22', 'Utilities'], ['23', 'Construction'],
  ['31-33', 'Manufacturing'], ['42', 'Wholesale Trade'], ['44-45', 'Retail Trade'], ['48-49', 'Transportation and Warehousing'],
  ['51', 'Information'], ['52', 'Finance and Insurance'], ['53', 'Real Estate Rental and Leasing'],
  ['54', 'Professional, Scientific, and Technical Services'], ['55', 'Management of Companies and Enterprises'],
  ['56', 'Administrative and Support and Waste Management and Remediation Services'], ['61', 'Educational Services'],
  ['62', 'Health Care and Social Assistance'], ['71', 'Arts, Entertainment, and Recreation'],
  ['72', 'Accommodation and Food Services'], ['81', 'Other Services (except Public Administration)'],
  ['92', 'Public Administration']
];

/* ================= 2. State ================= */
const state = {
  days: [], dives: [], loaded: false, failed: false,
  day: null,          // selected edition 'YYYY-MM-DD' (null = newest)
  ribbonOffset: null, // index of the left-most date card (null = follow the selected day)
  topic: 'all',       // 'all' | 'sec' | 'ai'
  sector: 'all',      // industry code or 'all'
  q: '',              // search text
  deep: false,        // true = deep dive list
  open: {},           // open card accordions, keyed 'date#n'
  resultLimit: RESULT_PAGE,
  diveLimit: DIVE_PAGE,
  cloud: false,
  briefScroll: 0,     // restored when returning from a story or deep dive
  found: {},          // open findings on the deep dive page
  sourcesOpen: false
};

/* ================= 3. Helpers ================= */
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const noon = iso => new Date(iso + 'T12:00:00');   // noon avoids time-zone date shifts
const shortDate = iso => noon(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const longDate = iso => noon(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const monthName = iso => noon(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const topicName = item => item.category === 'ai' ? 'AI security' : item.category === 'security' ? 'Security' : 'News';
const industryLine = item => item.industry.map(c => c.name).join(' · ') || 'Unspecified';

/* ================= 4. Feed parsing =================
   Same acceptance rules as the previous site's news.js, so the publishing process needs no change. */
const isHttp = u => /^https?:\/\//i.test(String(u || ''));
const isSlug = s => /^[a-z0-9][a-z0-9-]*$/.test(s);
const str = v => String(v == null ? '' : v).trim();

function uniqueNames(list) {
  const seen = {};
  return list.filter(x => x.name && !seen[x.name.toLowerCase()] && (seen[x.name.toLowerCase()] = true));
}
function parseIndustries(v) {
  if (!Array.isArray(v)) return [];
  return uniqueNames(v.map(e => typeof e === 'string' ? { code: '', name: e.trim() } : { code: str(e && e.code), name: str(e && e.name) }))
    .filter(x => x.name.toLowerCase() !== 'unspecified');
}
function parseCommon(it) {
  return {
    title: str(it.title) || '(untitled)',
    source: str(it.source),
    tldr: str(it.tldr),
    summary: str(it.summary).replace(/\s*→ \[Full details\]\([^)]*\)/g, ''),
    details: (Array.isArray(it.details) ? it.details : []).map(str).filter(Boolean),
    links: (Array.isArray(it.links) ? it.links : []).filter(l => l && isHttp(l.url)).map(l => ({ label: str(l.label) || l.url, url: String(l.url) })),
    industry: parseIndustries(it.industry),
    names: Array.isArray(it.names) ? it.names.map(n => str(typeof n === 'string' ? n : n && n.name)).filter(Boolean) : [],
    category: it.category === 'ai' || it.category === 'security' ? it.category : 'news'
  };
}
/* news.json: { version, updated, days: [ { date: 'YYYY-MM-DD', items: [...] } ] } */
function parseNews(raw) {
  if (!raw || !Array.isArray(raw.days)) throw new Error('news.json has no days array');
  const seen = {};
  const days = raw.days.map((day, i) => {
    const date = str(day && day.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('day ' + i + ' has a bad date: ' + date);
    if (seen[date]) throw new Error('duplicate day ' + date);
    seen[date] = true;
    const items = [];
    (Array.isArray(day.items) ? day.items : []).forEach((it, j) => {
      it = it || {};
      const dive = it.type === 'deep-dive';
      const slug = str(it.slug);
      if (dive ? !isSlug(slug) : !isHttp(it.url)) return;   // skipped items do not renumber the others
      const item = Object.assign(parseCommon(it), { dive, slug, url: isHttp(it.url) ? it.url : '', date, n: j + 1 });
      /* `links` is optional in the writer contract: fall back to the story's own `url` so the source is never lost */
      if (!dive && !item.links.length) item.links = [{ label: item.source || item.url, url: item.url }];
      items.push(item);
    });
    return { date, items };
  });
  return days.sort((a, b) => b.date.localeCompare(a.date));          // newest first
}
/* deep-dives.json: { version, dives: [ { slug, date, ... } ] } */
function parseDives(raw) {
  if (!raw || !Array.isArray(raw.dives)) throw new Error('deep-dives.json has no dives array');
  return raw.dives
    .filter(d => d && isSlug(str(d.slug)) && /^\d{4}-\d{2}-\d{2}$/.test(str(d.date)))
    .map(d => Object.assign(parseCommon(d), { dive: true, slug: str(d.slug), date: str(d.date) }))
    .reverse()                                                        // later in the file = newer
    .sort((a, b) => b.date.localeCompare(a.date));
}
/* A deep-dive card inside news.json carries only a teaser; swap in the full record when it exists. */
const resolve = item => {
  if (!item.dive) return item;
  const full = state.dives.find(d => d.slug === item.slug);
  return full ? Object.assign({}, full, { date: item.date, n: item.n }) : item;
};

/* "Label: the rest" -> small grey label + sentence */
function splitFact(text) {
  let depth = 0;
  for (let i = 0; i < text.length && i <= 90; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth--;
    else if (!depth && i > 0 && text.startsWith(': ', i)) {
      let rest = text.slice(i + 2);
      const word = (rest.match(/^[a-z]+(?=[\s,;-])/) || [''])[0];
      if (word && !['npm', 'curl', 'sudo', 'nginx', 'systemd'].includes(word)) rest = rest[0].toUpperCase() + rest.slice(1);
      return { label: text.slice(0, i), text: rest };
    }
  }
  return { label: '', text };
}
const factItem = t => { const f = splitFact(t); return '<li>' + (f.label ? '<span class="fact-label">' + esc(f.label) + '</span>' : '') + esc(f.text) + '</li>'; };

/* Deep dive findings: optional CONFIRMED / REPORTED / UNVERIFIED prefix -> certainty marks + heading */
function parseFinding(text) {
  let depth = 0, cut = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth--;
    else if (!depth && (text.startsWith(' — ', i) || text.startsWith(': ', i))) { cut = i; break; }
  }
  const prefix = cut > 0 ? text.slice(0, cut) : '';
  const tiered = /^(CONFIRMED|REPORTED|UNVERIFIED)/.test(prefix);
  const rest = tiered ? text.slice(cut).replace(/^( — |: )/, '').replace(/^single source[^—:]*— /i, '') : text;
  let heading = rest.split(/: |\. (?![a-z])/)[0];
  if (heading.length > 110) heading = heading.slice(0, 110).replace(/\s+\S*$/, '') + '…';
  return {
    heading: heading.charAt(0).toUpperCase() + heading.slice(1),
    marks: ['Confirmed', 'Reported', 'Unverified'].filter(m => tiered && prefix.includes(m.toUpperCase()))
  };
}
/* Break a long summary into paragraphs of roughly 450+ characters, at sentence ends */
function paragraphs(summary) {
  const out = [];
  let cur = '';
  (summary || '').split(/(?<=[.!?]["”]?) (?=[A-Z"“])/).forEach(p => {
    cur += (cur ? ' ' : '') + p;
    if (cur.length > 450) { out.push(cur); cur = ''; }
  });
  if (cur) out.push(cur);
  return out;
}

/* ================= 5. Selecting what the front page shows ================= */
function searchRegex() {
  const q = state.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return q ? new RegExp('(^|[^A-Za-z0-9])' + q, 'i') : null;       // matches at the start of a word
}
const haystack = i => [i.title, i.tldr, i.summary, i.source, ...i.details, ...i.links.map(l => l.label)].join(' ');
const inSector = i => state.sector === 'all' || i.industry.some(c => c.code === state.sector);
const TOPIC = { sec: 'security', ai: 'ai' };
const inTopic = i => state.topic === 'all' || i.category === TOPIC[state.topic];

function select() {
  const re = searchRegex();
  const wide = !!re || state.sector !== 'all';      // "wide" = look across every day
  const day = state.days.find(d => d.date === state.day) || state.days[0];
  /* every story and dive card in the feed, plus dives that have aged out of news.json, newest first */
  const everything = () => {
    const feed = state.days.flatMap(d => d.items.map(resolve));
    const listed = new Set(feed.filter(i => i.dive).map(i => i.slug));
    return feed.concat(state.dives.filter(d => !listed.has(d.slug))).sort((a, b) => b.date.localeCompare(a.date));
  };
  const pool = state.deep ? state.dives : wide ? everything() : day ? day.items.map(resolve) : [];
  const matched = pool.filter(i => inSector(i) && (!re || re.test(haystack(i))));
  const hits = matched.filter(inTopic);
  const limit = state.deep ? state.diveLimit : wide ? state.resultLimit : hits.length;
  /* industry counts: whole archive (or all dives), narrowed by the search text only */
  const countBase = (state.deep ? state.dives : everything()).filter(i => !re || re.test(haystack(i)));
  return { re, wide, day, matched, hits, shown: hits.slice(0, limit), countBase };
}
function sectorName() {
  const found = SECTORS.find(s => s[0] === state.sector);
  return found ? found[1] : 'Industry results';
}

/* ================= 6. Rendering the front page ================= */
function renderBrief() {
  if (!state.loaded) {
    $('status').textContent = state.failed ? 'The feed could not be loaded.' : 'Loading the briefing…';
    $('status').hidden = false;
    return;
  }
  const v = select();
  const date = v.day ? v.day.date : '';

  $('heading').textContent = state.deep ? 'Deep dives' : v.re ? 'Search results' : v.wide ? sectorName() : date ? longDate(date) : 'The Daily Brief';
  $('subheading').textContent = state.deep ? plural(v.hits.length, 'piece', 'pieces') + ' by Sorklin Research, newest first.'
    : v.re ? plural(v.hits.length, 'match', 'matches') + (state.sector === 'all' ? '' : ' in ' + sectorName()) + ' across ' + state.days.length + ' days.'
    : v.wide ? plural(v.hits.length, 'story', 'stories') + ' across ' + state.days.length + ' days, newest first.'
    : 'The Daily Brief: ' + plural(v.day ? v.day.items.length : 0, 'story', 'stories') + ' in AI and security.';

  renderRibbon(v);

  const count = t => v.matched.filter(i => !t || i.category === TOPIC[t]).length;
  $('tabs').innerHTML = [['all', 'All ' + count()], ['sec', 'Security ' + count('sec')], ['ai', 'AI security ' + count('ai')], ['dive', 'Deep dive ' + state.dives.length]]
    .map(([id, label]) => '<button type="button" class="tab" data-tab="' + id + '" aria-pressed="' + (id === 'dive' ? state.deep : state.topic === id) + '">' + label + '</button>').join('');

  $('industry').innerHTML = [['all', 'All industries']].concat(SECTORS).map(([code, name]) => {
    const n = code === 'all' ? v.countBase.length : v.countBase.filter(i => i.industry.some(c => c.code === code)).length;
    return '<option value="' + code + '">' + esc(name) + (n ? ' (' + n + ')' : '') + '</option>';   // no number when zero
  }).join('');
  $('industry').value = state.sector;

  $('jump').innerHTML = state.days.map(d => '<option value="' + d.date + '">' + esc(shortDate(d.date).replace(',', '')) + ' · ' + d.items.length + '</option>').join('');
  $('jump').value = date;
  if ($('search').value !== state.q) $('search').value = state.q;

  $('status').hidden = v.hits.length > 0;
  $('status').textContent = state.days.length || state.deep ? 'Nothing matches these filters.' : 'No briefings yet.';
  renderCards(v);

  $('more').hidden = v.hits.length <= v.shown.length;
  $('more').textContent = state.deep ? 'Show ' + Math.min(DIVE_PAGE, v.hits.length - v.shown.length) + ' more' : 'Show more results';

  renderEditions(v);
  $('cloud').hidden = !state.cloud;
  $('cloud-toggle').setAttribute('aria-expanded', state.cloud);
}

/* Date cards: RIBBON_SIZE editions, newest on the LEFT */
function ribbonOffsets(v) {
  const index = Math.max(state.days.findIndex(d => v.day && d.date === v.day.date), 0);
  const last = Math.max(state.days.length - RIBBON_SIZE, 0);
  const auto = index < RIBBON_SIZE ? 0 : Math.min(index - 3, last);   // an old day sits mid-ribbon
  return { off: state.ribbonOffset === null ? auto : Math.min(state.ribbonOffset, last), last };
}
function renderRibbon(v) {
  const { off, last } = ribbonOffsets(v);
  $('ribbon').innerHTML = state.days.slice(off, off + RIBBON_SIZE).map(d => {
    const on = !v.wide && !state.deep && v.day && d.date === v.day.date;
    return '<button type="button" class="day-card" data-day="' + d.date + '" aria-pressed="' + !!on + '"><b>' + esc(shortDate(d.date)) + '</b><span>' + plural(d.items.length, 'story', 'stories') + '</span></button>';
  }).join('');
  $('later').hidden = off <= 0;       // left arrow: newer dates
  $('earlier').hidden = off >= last;  // right arrow: older dates
}

function cardHtml(item, number, showDate) {
  const key = item.date + '#' + (item.n || item.slug);
  const open = !item.dive && !!state.open[key];
  const href = item.dive ? '#/dive/' + item.slug : '#/story/' + item.date + '/' + item.n;
  let html = '<article class="card' + (item.dive ? ' dive' : '') + '">'
    + '<div class="card-num ' + (item.dive ? 'numd' : 'num') + '">' + number + '</div><div class="card-body">'
    + '<div class="card-meta"><span class="card-topic">' + (item.dive ? 'Deep dive · ' : '') + topicName(item) + '</span><span>' + esc(item.source) + '</span><span>' + esc(industryLine(item)) + '</span>'
    + (showDate ? '<span>' + esc(shortDate(item.date)) + '</span>' : '') + '</div>'
    + '<h2><a href="' + href + '">' + esc(item.title) + '</a></h2>'
    + '<p class="card-tldr">' + esc(item.tldr) + '</p>';
  if (item.dive) return html + '<a class="textbtn" href="' + href + '">Open deep dive →</a></div></article>';
  html += '<button type="button" class="textbtn" data-toggle="' + key + '" aria-expanded="' + open + '">' + (open ? 'Close −' : 'Summary, key facts, sources +') + '</button>';
  if (open) {
    html += '<div class="accordion">' + (item.summary ? '<h3>Summary</h3><p>' + esc(item.summary) + '</p>' : '')
      + (item.details.length ? '<h3>Key facts</h3><ul class="facts">' + item.details.map(factItem).join('') + '</ul>' : '')
      + '<h3>Sources</h3><div class="source-links">' + item.links.map(l => '<a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + ' ↗</a>').join('') + '</div></div>';
  }
  return html + '</div></article>';
}
function renderCards(v) {
  let month = '';
  $('cards').innerHTML = v.shown.map((item, k) => {
    let head = '';
    if (state.deep && monthName(item.date) !== month) { month = monthName(item.date); head = '<h2 class="month">' + esc(month) + '</h2>'; }
    /* in one day's view the number is the position in the file; in lists it counts from 1 */
    return head + cardHtml(item, v.wide || state.deep ? k + 1 : item.n, v.wide || state.deep);
  }).join('');
  const keys = v.shown.filter(i => !i.dive).map(i => i.date + '#' + i.n);
  $('open-all').textContent = keys.length && keys.every(k => state.open[k]) ? 'Close all' : 'Open all';
  $('open-all').dataset.keys = keys.join(',');
}
/* Previous / next edition links under the cards (single-day view only) */
function renderEditions(v) {
  const el = $('editions');
  el.hidden = v.wide || state.deep;
  if (el.hidden || !v.day) return;
  const i = state.days.findIndex(d => d.date === v.day.date);
  const older = state.days[i + 1], newer = state.days[i - 1];
  const label = d => longDate(d.date) + ' · ' + plural(d.items.length, 'story', 'stories');
  el.innerHTML = (older ? '<a class="textbtn" href="#/day/' + older.date + '" data-top>← ' + esc(label(older)) + '</a>' : '<span class="end">Oldest edition</span>')
    + (newer ? '<a class="textbtn" href="#/day/' + newer.date + '" data-top>' + esc(label(newer)) + ' →</a>' : '<span class="end">Latest edition</span>');
}
function renderPanel() {
  $('dive-grid').innerHTML = state.dives.slice(0, PANEL_DIVES).map(d =>
    '<a href="#/dive/' + d.slug + '"><span class="when">' + esc(shortDate(d.date)) + '</span><span class="title">' + esc(d.title) + '</span></a>').join('');
  $('dive-all').textContent = 'All deep dives (' + state.dives.length + ') →';
}

/* Word cloud: names mentioned by the most stories (detection lives in brief-cloud.js), A to Z, sized by count */
function renderCloud() {
  const top = cloudTopNames(state.days, CLOUD_SIZE);
  const max = top.length ? top[0][1] : 1, min = top.length ? top[top.length - 1][1] : 0;
  $('cloud').innerHTML = top.slice().sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase())).map(([w, n]) => {
    const size = max === min ? 27 : Math.round(12 + 15 * (n - min) / (max - min));   // 12px to 27px
    return '<button type="button" data-word="' + esc(w) + '" title="' + plural(n, 'story', 'stories') + '" style="font-size:' + size + 'px">' + esc(w) + '</button>';
  }).join('');
}

/* ================= 7. Story and deep dive pages ================= */
function articleShell(meta, title, tldr, industries, main, side) {
  return '<div class="wrap"><div class="article-head"><button type="button" class="textbtn" data-back>← Back to the brief</button>'
    + '<span class="meta">' + esc(meta) + '</span><h1>' + esc(title) + '</h1><p>' + esc(tldr) + '</p><span class="meta">' + esc(industries) + '</span></div>'
    + '<div class="article-cols"><main class="article-main">' + main + '</main><aside class="article-side">' + side + '</aside></div></div>';
}
/* "On this page" lists only the sections that exist */
const toc = sections => '<nav class="toc" aria-label="On this page"><h2>On this page</h2>' + sections.filter(Boolean).map(([id, label]) => '<button type="button" data-jump="' + id + '">' + label + '</button>').join('') + '</nav>';
const sourceList = links => '<ol class="sources">' + links.map(l => '<li><a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + ' ↗</a></li>').join('') + '</ol>';
const missing = text => '<div class="wrap"><p class="status">' + text + '</p><a class="textbtn" href="#/">← Back to the brief</a></div>';

function renderStory(date, n) {
  const day = state.days.find(d => d.date === date);
  const item = day && day.items.find(i => i.n === n && !i.dive);
  if (!item) { $('view-article').innerHTML = missing(state.loaded ? 'That story is no longer in the feed.' : 'Loading…'); return; }
  const main = (item.summary ? '<h2 id="overview">Overview</h2>' + paragraphs(item.summary).map(p => '<p>' + esc(p) + '</p>').join('') : '')
    + (item.details.length ? '<h2 id="findings">Key facts</h2><ul class="fact-list">' + item.details.map(factItem).join('') + '</ul>' : '')
    + '<h2 id="sources">Sources</h2>' + sourceList(item.links);     // outside links appear only here
  const sections = [item.summary && ['overview', 'Overview'], item.details.length && ['findings', 'Key facts'], ['sources', 'Sources']];
  $('view-article').innerHTML = articleShell(topicName(item) + ' · ' + longDate(date) + ' · ' + item.source, item.title, item.tldr, industryLine(item), main, toc(sections));
}
function renderDive(slug) {
  const d = state.dives.find(x => x.slug === slug);
  if (!d) { $('view-article').innerHTML = missing(state.loaded ? 'That deep dive is not available yet.' : 'Loading…'); return; }
  const every = d.details.length > 0 && d.details.every((t, k) => state.found[k]);
  const findings = d.details.map((t, k) => {
    const f = parseFinding(t), open = !!state.found[k];
    return '<div class="finding"><button type="button" data-finding="' + k + '" aria-expanded="' + open + '"><span class="head"><span class="title">' + esc(f.heading) + '</span><span class="marks">'
      + f.marks.map(m => '<span class="mark ' + m.toLowerCase() + '"><i aria-hidden="true"></i>' + m + '</span>').join('') + '</span></span><span class="sign" aria-hidden="true">' + (open ? '−' : '+') + '</span></button>'
      + (open ? '<p>' + esc(t) + '</p>' : '') + '</div>';
  }).join('');
  const main = '<h2 id="overview">Overview</h2>' + paragraphs(d.summary).map(p => '<p>' + esc(p) + '</p>').join('')
    + '<h2 id="findings">Key findings</h2><button type="button" class="textbtn" data-findings-all>' + (every ? 'Close all' : 'Open all ' + d.details.length) + '</button>' + findings
    + '<h2 id="sources">Sources</h2><button type="button" class="textbtn" data-sources aria-expanded="' + state.sourcesOpen + '">' + (state.sourcesOpen ? 'Hide sources −' : 'Show all ' + d.links.length + ' sources +') + '</button>'
    + (state.sourcesOpen ? sourceList(d.links) : '');
  const legend = '<div class="legend"><h2>How sure is it?</h2>' + ['Confirmed', 'Reported', 'Unverified'].map(m => '<span class="mark ' + m.toLowerCase() + '"><i aria-hidden="true"></i>' + m + '</span>').join('') + '</div>';
  $('view-article').innerHTML = articleShell('Deep dive · ' + topicName(d) + ' · ' + longDate(d.date) + ' · ' + d.source, d.title, d.tldr, industryLine(d), main, toc([['overview', 'Overview'], ['findings', 'Key findings'], ['sources', 'Sources']]) + legend);
}

/* ================= 8. Routing (hash based, works on any static host) =================
   #/  #/day/YYYY-MM-DD  #/dives  #/story/YYYY-MM-DD/N  #/dive/slug  #/about  #/projects */
let route = { name: '', parts: [] };
let visited = false;                 // true once the visitor has moved within the site

function parseRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return { name: parts[0] || 'brief', parts };
}
function show(view) {
  ['brief', 'article', 'about', 'projects'].forEach(v => { $('view-' + v).hidden = v !== view; });
}
function applyRoute() {
  const prev = route.name;
  if (prev === 'brief' || prev === 'day' || prev === 'dives') state.briefScroll = state.lastScroll || 0;
  route = parseRoute();
  const { name, parts } = route;
  const about = name === 'about' || name === 'projects';
  if (about) $('nav-about').setAttribute('aria-current', 'page'); else $('nav-about').removeAttribute('aria-current');

  if (name === 'story' || name === 'dive') {
    state.found = {}; state.sourcesOpen = false;
    show('article');
    if (name === 'story') renderStory(parts[1], Number(parts[2])); else renderDive(parts[1]);
    window.scrollTo(0, 0);
  } else if (about) {
    show(name);
    window.scrollTo(0, 0);
    if (name === 'about') typeTerminal();
  } else {
    show('brief');
    state.deep = name === 'dives';
    if (name === 'day') state.day = parts[1];
    if (name === 'brief') state.day = null;                 // '#/' always means the newest edition
    renderBrief();
    window.scrollTo(0, prev === 'story' || prev === 'dive' ? state.briefScroll : 0);
  }
  updateToTop();
}

/* ================= 9. Events ================= */
/* Change filters and redraw, keeping the address bar in step without re-routing */
function update(changes) {
  Object.assign(state, changes);
  const hash = state.deep ? '#/dives' : state.day && state.days[0] && state.day !== state.days[0].date ? '#/day/' + state.day : '#/';
  if (location.hash !== hash) history.replaceState(null, '', hash);
  route = parseRoute();
  renderBrief();
}
const pickDay = (date, offset) => update({ day: date, ribbonOffset: offset, q: '', sector: 'all', deep: false, topic: 'all', open: {} });
const fresh = { ribbonOffset: null, q: '', sector: 'all', topic: 'all', resultLimit: RESULT_PAGE };

function step(direction) {
  const { off, last } = ribbonOffsets(select());
  update({ ribbonOffset: Math.min(Math.max(off + direction * RIBBON_SIZE, 0), last) });
}

document.addEventListener('click', e => {
  const t = e.target.closest('a, button');
  if (!t) return;
  const d = t.dataset;
  if (d.nav === 'today') Object.assign(state, fresh, { day: null, deep: false, open: {} });
  if (d.nav === 'dives') Object.assign(state, fresh, { deep: true, diveLimit: DIVE_PAGE });
  if (d.nav && t.getAttribute('href') === (location.hash || '#/')) { e.preventDefault(); applyRoute(); window.scrollTo(0, 0); return; }
  if (d.tab === 'dive') update({ deep: !state.deep, topic: 'all', resultLimit: RESULT_PAGE, diveLimit: DIVE_PAGE });
  else if (d.tab) update({ topic: d.tab, resultLimit: RESULT_PAGE, diveLimit: DIVE_PAGE });
  else if (d.day) pickDay(d.day, ribbonOffsets(select()).off);   // ribbon stays where it is
  else if (d.word) update({ q: d.word, deep: false, topic: 'all', resultLimit: RESULT_PAGE });  // industry is kept
  else if (d.toggle) { state.open[d.toggle] = !state.open[d.toggle]; renderBrief(); }
  else if (t.hasAttribute('data-top')) Object.assign(state, { ribbonOffset: null, open: {} });
  else if (t.hasAttribute('data-back')) { if (visited) history.back(); else location.hash = '#/'; }
  else if (d.jump) $(d.jump).scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
  else if (d.finding !== undefined) { state.found[d.finding] = !state.found[d.finding]; renderDive(route.parts[1]); }
  else if (t.hasAttribute('data-findings-all')) {
    const dive = state.dives.find(x => x.slug === route.parts[1]);
    const every = dive.details.every((x, k) => state.found[k]);
    state.found = every ? {} : Object.fromEntries(dive.details.map((x, k) => [k, true]));
    renderDive(route.parts[1]);
  }
  else if (t.hasAttribute('data-sources')) { state.sourcesOpen = !state.sourcesOpen; renderDive(route.parts[1]); }
});
$('later').addEventListener('click', () => step(-1));
$('earlier').addEventListener('click', () => step(1));
$('industry').addEventListener('change', e => update({ sector: e.target.value, resultLimit: RESULT_PAGE, diveLimit: DIVE_PAGE }));
$('search').addEventListener('input', e => update({ q: e.target.value, resultLimit: RESULT_PAGE, diveLimit: DIVE_PAGE }));
$('jump').addEventListener('change', e => pickDay(e.target.value, null));
$('open-all').addEventListener('click', () => {
  const keys = $('open-all').dataset.keys.split(',').filter(Boolean);
  const every = keys.length && keys.every(k => state.open[k]);
  state.open = every ? {} : Object.fromEntries(keys.map(k => [k, true]));
  renderBrief();
});
$('cloud-toggle').addEventListener('click', () => { state.cloud = !state.cloud; renderBrief(); });
$('more').addEventListener('click', () => {
  if (state.deep) state.diveLimit += DIVE_PAGE; else state.resultLimit += RESULT_PAGE;
  renderBrief();
});
$('theme').addEventListener('click', () => {
  const sig = document.body.classList.toggle('sig');
  document.body.classList.toggle('pin', !sig);
  $('theme').textContent = sig ? 'Switch to pinned style' : 'Switch to Signal colours';
});

/* Back to top: only on pages taller than the window, and only after scrolling 300px */
function updateToTop() {
  $('to-top').hidden = !(document.documentElement.scrollHeight > innerHeight + 40 && scrollY > 300);
}
$('to-top').addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }));
addEventListener('scroll', () => { if (!$('view-brief').hidden) state.lastScroll = scrollY; updateToTop(); }, { passive: true });
addEventListener('resize', updateToTop);
addEventListener('hashchange', () => { visited = true; applyRoute(); });

/* ================= 10. Motion: name scramble and typing terminal ================= */
function scrambleName() {
  if (reducedMotion()) return;
  const word = 'Sorklin', glyphs = 'abcdeghknorsuxz023456789#$%&=*+', total = 26;
  let frame = 0;
  const tick = () => {
    frame++;
    const done = Math.floor(frame / total * word.length);
    $('brand-word').textContent = word.split('').map((c, i) => i < done ? c : glyphs[Math.floor(Math.random() * glyphs.length)]).join('');
    if (frame < total) setTimeout(tick, 45);
  };
  setTimeout(tick, 250);
}
let typeTimer;
const TERMINAL = Array.from(document.querySelectorAll('#terminal [data-line]'), el => ({ el, html: el.innerHTML, command: el.classList.contains('cmd') ? el.textContent : null }));
const caret = '<span class="caret" aria-hidden="true"></span>';
/* line = line being worked on, chars = characters typed so far on a command line */
function drawTerminal(line, chars) {
  TERMINAL.forEach((row, k) => {
    row.el.style.visibility = k <= line ? 'visible' : 'hidden';
    if (row.command !== null) {
      const n = line > k ? row.command.length : line === k ? chars : 0;
      row.el.style.visibility = 'visible';
      row.el.innerHTML = esc(row.command.slice(0, n)) + (line === k ? caret : '') + '<span class="pending">' + esc(row.command.slice(n)) + '</span>';
    } else row.el.innerHTML = row.html + (line >= TERMINAL.length && k === TERMINAL.length - 1 ? caret : '');
  });
}
function typeTerminal() {
  clearTimeout(typeTimer);
  if (reducedMotion()) return;
  const play = (line, chars) => {
    drawTerminal(line, chars);
    if (line >= TERMINAL.length) return;
    const command = TERMINAL[line].command;
    if (command && chars < command.length) typeTimer = setTimeout(() => play(line, chars + 1), 26 + Math.random() * 34);
    else typeTimer = setTimeout(() => play(line + 1, TERMINAL[line + 1] && TERMINAL[line + 1].command ? 2 : 0), command ? 380 : 220);
  };
  play(0, 2);   // the "$ " prompt is already there
}

/* ================= 11. Start ================= */
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrambleName();
applyRoute();
/* no-store: the feed changes daily and static hosts cache aggressively */
const load = url => fetch(url, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(url + ' HTTP ' + r.status); return r.json(); });
/* the deep dive file is optional: if it fails, the daily news still shows */
Promise.all([load(NEWS_URL).then(parseNews), load(DIVES_URL).then(parseDives).catch(err => { console.error(err); return []; })])
  .then(([days, dives]) => {
    Object.assign(state, { days, dives, loaded: true });
    renderPanel();
    renderCloud();
    applyRoute();
  })
  .catch(err => { console.error(err); state.failed = true; renderBrief(); });
