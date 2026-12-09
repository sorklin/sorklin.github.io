/* Word cloud name detection, copied unchanged from the previous site's assets/js/news.js
   (buildCloud and its helpers). Only the wrapper function is new: it returns data instead of drawing. */
'use strict';

var CLOUD_TOKEN = /[A-Za-z0-9][A-Za-z0-9'’&-]*(?:\.[A-Za-z0-9][A-Za-z0-9'’&-]*)*/g;
var CLOUD_STOP = {
  // standard English function words
  a: 1, about: 1, above: 1, after: 1, again: 1, against: 1, all: 1, an: 1, and: 1,
  any: 1, are: 1, as: 1, at: 1, be: 1, because: 1, been: 1, before: 1, being: 1,
  below: 1, between: 1, both: 1, but: 1, by: 1, can: 1, did: 1, do: 1, does: 1,
  doing: 1, down: 1, during: 1, each: 1, few: 1, for: 1, from: 1, further: 1,
  had: 1, has: 1, have: 1, having: 1, he: 1, her: 1, here: 1, hers: 1, him: 1,
  his: 1, how: 1, if: 1, in: 1, into: 1, is: 1, it: 1, its: 1, itself: 1, just: 1,
  me: 1, more: 1, most: 1, my: 1, no: 1, nor: 1, not: 1, now: 1, of: 1, off: 1,
  on: 1, once: 1, only: 1, or: 1, other: 1, our: 1, ours: 1, out: 1, over: 1,
  own: 1, same: 1, she: 1, should: 1, so: 1, some: 1, such: 1, than: 1, that: 1,
  the: 1, their: 1, theirs: 1, them: 1, then: 1, there: 1, these: 1, they: 1,
  this: 1, those: 1, through: 1, to: 1, too: 1, under: 1, until: 1, up: 1, very: 1,
  was: 1, we: 1, were: 1, what: 1, when: 1, where: 1, which: 1, while: 1, who: 1,
  whom: 1, why: 1, will: 1, with: 1, would: 1, you: 1, your: 1, yours: 1,
  // news-wire filler: no topic signal in this archive
  says: 1, said: 1, say: 1, new: 1, amid: 1, per: 1, via: 1, also: 1, among: 1,
  according: 1, report: 1, reports: 1, reported: 1, latest: 1, week: 1, update: 1,
  one: 1, two: 1, three: 1, first: 1, back: 1, still: 1, may: 1, might: 1, must: 1,
  get: 1, got: 1, make: 1, made: 1, use: 1, used: 1, using: 1,
  // house-bullet boilerplate: the CONFIRMED/REPORTED/UNVERIFIED prefixes and
  // the verbs every timeline bullet leans on — noise at cloud scale
  confirmed: 1, unverified: 1, unconfirmed: 1, returned: 1, exposed: 1,
  affected: 1, found: 1, including: 1, single: 1, hours: 1, across: 1,
  company: 1, utc: 1, gmt: 1, since: 1, published: 1, accessed: 1,
  // calendar words: deep-dive timelines date everything, prose style is
  // "From Oct 28" — none of it is a name
  jan: 1, feb: 1, mar: 1, apr: 1, jun: 1, jul: 1, aug: 1, sep: 1, sept: 1,
  oct: 1, nov: 1, dec: 1, january: 1, february: 1, march: 1, april: 1, june: 1,
  july: 1, august: 1, september: 1, october: 1, november: 1, december: 1,
  monday: 1, tuesday: 1, wednesday: 1, thursday: 1, friday: 1, saturday: 1,
  sunday: 1,
  // class words & jargon: capitalized constantly, still not names
  security: 1, group: 1, information: 1, secrets: 1, framework: 1,
  ransomware: 1, patch: 1, actions: 1, requests: 1, critical: 1,
  enterprise: 1, research: 1, cyber: 1, online: 1, ledger: 1, pro: 1,
  technology: 1, cvss: 1, ips: 1, node: 1, independent: 1, irregular: 1,
  inference: 1, rce: 1, ai: 1, api: 1, url: 1, uri: 1, ip: 1, ids: 1,
  iam: 1, sso: 1, mfa: 1, vpn: 1, rss: 1, html: 1, css: 1, js: 1, json: 1,
  llm: 1, nlp: 1, ceo: 1, cto: 1, ciso: 1, cio: 1, cfo: 1, tl: 1, dr: 1,
  eg: 1, ie: 1, vs: 1, etc: 1,
  // demonyms & compass adjectives: attributes of actors, not actors
  chinese: 1, korean: 1, japanese: 1, russian: 1, american: 1, british: 1,
  israeli: 1, iranian: 1, ukrainian: 1, european: 1, german: 1, french: 1,
  indian: 1, north: 1, south: 1,
  // clocks & units: timestamps and measurements, not names
  am: 1, pm: 1, et: 1, pt: 1, edt: 1, cdt: 1, pdt: 1, mst: 1, jst: 1,
  post: 1, hf: 1,
  // more words that pass every case test and are still not names
  c2: 1, cli: 1, vps: 1, cve: 1, go: 1, act: 1, brief: 1, daily: 1,
  advanced: 1, system: 1, id: 1, ioc: 1, iocs: 1, put: 1,
  ci: 1, cd: 1, saas: 1, active: 1, actively: 1, state: 1, super: 1
};
// Words that compose names ("Active Cyber Defense", "Department of
// Justice", "TRM Labs"): they may sit INSIDE a run as connectors, but a
// run may neither start nor end with them — trailing ones are trimmed —
// and they can never be a name by themselves.
var CLOUD_CONNECT = {
  the: 1, of: 1, for: 1, de: 1, von: 1, van: 1,
  cyber: 1, security: 1, group: 1, defense: 1, defence: 1, labs: 1,
  information: 1, technology: 1, research: 1, agency: 1, agencies: 1,
  center: 1, centre: 1, institute: 1, department: 1, division: 1,
  national: 1, federal: 1, intelligence: 1, threat: 1, task: 1, force: 1,
  team: 1, network: 1, networks: 1, systems: 1, solutions: 1, software: 1
};
// Names pinned into the cloud regardless of the word-level rules — a
// stoplisted word ("super") would otherwise dissolve the run. Key: the
// lowercase phrase the counting matches; value: the canonical display
// casing. The case-true rule still applies: lowercase prose never counts.
var CLOUD_PINNED = {
  "super intelligence force": "Super Intelligence Force"
};

function cloudStrip(t) {
  return t.replace(/[’']s$/, "").replace(/^[-'’]+|[-'’]+$/g, "");
}

function cloudNameLike(t) {
  if (t.length < 2 || !/[A-Z]/.test(t)) return false;
  var low = t.toLowerCase();
  if (CLOUD_STOP[low] || CLOUD_CONNECT[low]) return false;
  // "Chinese-language", "AI-agent": a hyphenated token headed by a
  // stoplisted word is an adjective, not a name.
  var head = low.split("-")[0];
  return !(low.indexOf("-") > -1 && CLOUD_STOP[head]);
}

function cloudIsAllCaps(t) {
  return /^[A-Z0-9&.-]+$/.test(t) && /[A-Z]/.test(t);
}

// Record one candidate run: the key is the lowercase join (it must match
// the search and the active highlight), the surface casing is voted on.
function cloudNominate(pool, parts) {
  var key = parts.map(cloudStrip).join(" ").toLowerCase();
  if (!/[a-z]/.test(key)) return; // digits only — no name
  var surf = parts.map(cloudStrip).join(" ");
  if (!pool[key]) pool[key] = { disp: {}, singles: parts.length === 1 };
  pool[key].disp[surf] = (pool[key].disp[surf] || 0) + 1;
}

// One sentence's tokens: adjacent name-like tokens form a run; connective
// words may sit inside a run ("Department of Justice") and digits may
// extend one ("Unit 42") — neither may start a run, and trailing
// connectors are trimmed on flush. A lone capitalized word is only
// evidence mid-sentence; ALL-CAPS is evidence anywhere. Breakers (the
// stoplist) end a run unconditionally.
function cloudScanTokens(pool, toks, atSentenceStart) {
  var run = [], runAtStart = atSentenceStart;
  var flush = function () {
    if (run.length) {
      while (run.length && !cloudNameLike(run[run.length - 1]) &&
             !/^[0-9][0-9.-]*$/.test(run[run.length - 1])) run.pop();
      if (run.length) {
        if (run.length >= 2) cloudNominate(pool, run);
        else if (!runAtStart || cloudIsAllCaps(run[0])) cloudNominate(pool, run);
      }
      run = [];
    }
  };
  for (var i = 0; i < toks.length; i++) {
    var t = cloudStrip(toks[i]);
    if (!t) { flush(); continue; }
    if (cloudNameLike(t)) { run.push(t); continue; }
    var low = t.toLowerCase();
    if (CLOUD_STOP[low]) { flush(); runAtStart = false; continue; }
    if (CLOUD_CONNECT[low] && run.length) { run.push(t); continue; }
    if (/^[0-9][0-9.-]*$/.test(t) && run.length) { run.push(t); continue; }
    flush();
    runAtStart = false;
  }
  flush();
}

// Prose pass. A short capitalized phrase before the first colon is the
// writer's bullet label ("Customer guidance: …") — never a name; the text
// after the colon reads as a fresh sentence. All-caps inside a label
// still counts (KEV timing:, RCE checklist:).
function cloudScanProse(pool, text) {
  var chunks = String(text || "").match(/[^.!?…\n]+[.!?…]*/g) || [];
  for (var c = 0; c < chunks.length; c++) {
    var ch = chunks[c];
    var colon = ch.indexOf(":");
    if (colon > -1) {
      var labelToks = ch.slice(0, colon).match(CLOUD_TOKEN) || [];
      if (labelToks.length <= 6) {
        for (var l = 0; l < labelToks.length; l++) {
          var lt = cloudStrip(labelToks[l]);
          if (cloudIsAllCaps(lt) && lt.length > 1 && !CLOUD_STOP[lt.toLowerCase()])
            cloudNominate(pool, [lt]);
        }
        ch = ch.slice(colon + 1);
      }
    }
    var sents = ch.match(/[^.!?…]+[.!?…]*/g) || [ch];
    for (var i = 0; i < sents.length; i++) {
      // Commas, semicolons, slashes, dashes and spaced hyphens separate
      // names as surely as periods do — "OpenAI/Anthropic" is two names,
      // not one run. Only the first segment counts as sentence-initial.
      var parts = sents[i].split(/[,;\/—–]+|\s-\s/);
      for (var s = 0; s < parts.length; s++)
        cloudScanTokens(pool, parts[s].match(CLOUD_TOKEN) || [], s === 0);
    }
  }
}

/* -> [[displayName, storyCount], ...] : the `limit` names mentioned by the most stories */
function cloudTopNames(days, limit) {
  var state = { days: days };
  var i, j;
  var pool = {};
  for (var pinned in CLOUD_PINNED)
    pool[pinned] = { disp: {}, singles: false, pinned: CLOUD_PINNED[pinned] };
  var nominate = function (parts) { cloudNominate(pool, parts); };
  for (var i = 0; i < state.days.length; i++)
    for (var j = 0; j < state.days[i].items.length; j++) {
      var it = state.days[i].items[j];
      if (it.names.length) {
        // Writer-vouched names join the pool directly — canonical casing
        // straight from the list, counted per story in pass 2 below.
        for (var m = 0; m < it.names.length; m++) {
          var nk = it.names[m].toLowerCase();
          if (!pool[nk]) pool[nk] = { disp: {}, singles: it.names[m].indexOf(" ") === -1 };
          pool[nk].disp[it.names[m]] = (pool[nk].disp[it.names[m]] || 0) + 1;
        }
        continue;
      }
      cloudScanProse(pool, it.tldr);
      cloudScanProse(pool, it.summary);
      for (var k = 0; k < it.details.length; k++) cloudScanProse(pool, it.details[k]);
    }
  // Pass 2 — mentions per story: a name counts once per story that
  // contains it, so a story repeating a name thirty times cannot dominate
  // the sizes and the "N stories" tooltip is exact. Prose counts
  // longest-match runs; titles count proven single-token names only.
  var stories = {};
  for (i = 0; i < state.days.length; i++)
    for (j = 0; j < state.days[i].items.length; j++) {
      var item = state.days[i].items[j];
      var seen = {};
      var mark = function (key) {
        if (!seen[key]) { seen[key] = 1; stories[key] = (stories[key] || 0) + 1; }
      };
      if (item.names.length) {
        // Writer-tagged story: the names list is the whole truth for it —
        // no prose counting, or the detector would fight the writer.
        for (k = 0; k < item.names.length; k++) mark(item.names[k].toLowerCase());
        continue;
      }
      var fields = [item.tldr, item.summary];
      for (k = 0; k < item.details.length; k++) fields.push(item.details[k]);
      for (k = 0; k < fields.length; k++) {
        var chunks = String(fields[k] || "").match(/[^.!?…\n]+[.!?…]*/g) || [];
        for (var c = 0; c < chunks.length; c++) {
          var raws = chunks[c].match(CLOUD_TOKEN) || [];
          var toks = [], caps = [];
          for (var r = 0; r < raws.length; r++) {
            var st = cloudStrip(raws[r]);
            if (st) { toks.push(st); caps.push(/[A-Z]/.test(st) || /^[0-9]/.test(st)); }
          }
          var p = 0;
          while (p < toks.length) {
            var hit = 0;
            for (var len = Math.min(4, toks.length - p); len >= 1; len--) {
              // A name key only counts where the text actually spells it
              // with a capital (or a number): "state AI laws" must not
              // count toward the State that "Michigan State University"
              // proved. Every matched token needs its own uppercase.
              var okCaps = true;
              for (var q = 0; q < len; q++) if (!caps[p + q]) { okCaps = false; break; }
              if (!okCaps) continue;
              var key = toks.slice(p, p + len).join(" ").toLowerCase();
              if (pool[key]) { mark(key); hit = len; break; }
            }
            p += hit || 1;
          }
        }
      }
      var titleToks = String(item.title || "").match(CLOUD_TOKEN) || [];
      for (r = 0; r < titleToks.length; r++) {
        var tk = cloudStrip(titleToks[r]).toLowerCase();
        if (pool[tk] && pool[tk].singles) mark(tk);
      }
    }
  var names = Object.keys(stories);
  names.sort(function (a, b) { return stories[b] - stories[a] || (a < b ? -1 : a > b ? 1 : 0); });
  return names.slice(0, limit).map(function (key) {
    var disp = key, best = -1, votes = pool[key].disp;
    for (var surf in votes) if (votes[surf] > best) { best = votes[surf]; disp = surf; }
    if (pool[key].pinned) disp = pool[key].pinned;
    return [disp, stories[key]];
  });
}
