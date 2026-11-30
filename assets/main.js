// Loads /content/*.yml and renders the page. To change what the site says,
// edit the files in /content — this file normally never needs touching.
(function () {
  var FILES = ['profile', 'experience', 'projects', 'awards', 'education', 'skills'];
  var DATA = {}, lang = 'en', fold = null;
  var $ = function (id) { return document.getElementById(id); };
  var ARROW = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10l6-6M5 4h5v5"/></svg>';
  var PAGE = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 1.5h4.6l2.4 2.4v8.6h-7zM8 1.6v2.5h2.4"/></svg>';

  // ───────── helpers ─────────
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // Text in the current language; falls back to the English field.
  function tx(o, f) { if (!o) return ''; var k = o[f + '_ko']; return String((lang === 'ko' && k) ? k : (o[f] == null ? '' : o[f])); }
  function ui(k) { return (window.I18N[lang] && window.I18N[lang][k]) || window.I18N.en[k] || k; }
  function list(v) { return Array.isArray(v) ? v : []; }
  function ym(s) {
    var m = /^(\d{4})(?:-(\d{1,2}))?/.exec(String(s == null ? '' : s).trim());
    return m ? { y: +m[1], m: m[2] ? +m[2] : null } : null;
  }
  function isPresent(s) { return /^(present|now|ongoing|현재|진행\s*중)$/i.test(String(s == null ? '' : s).trim()); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmt(s) {
    var d = ym(s); if (!d) return '';
    if (!d.m) return String(d.y);
    return lang === 'ko' ? d.y + '.' + ('0' + d.m).slice(-2) : MON[d.m - 1] + ' ' + d.y;
  }
  // A dated span. `openEnded`: an empty end means "still going" (jobs, schools);
  // otherwise an empty end means a single date (an award received once).
  function span(start, end, openEnded) {
    var ongoing = isPresent(end) || (openEnded && !ym(end));
    var A = fmt(start), B = ongoing ? ui('present') : fmt(end);
    var text = !B || A === B ? (A || B) : (A ? A + ' – ' + B : B);
    return { text: text, ongoing: ongoing };
  }
  // A logo or photo standing for an entry, shown under its date. PNG and SVG files are taken to be logos and shown whole
  // on a light tile; other images (photos) fill the tile. `logo_dark` is an optional version for the dark theme.
  function logoTile(x) {
    if (!x || !x.logo) return '';
    var photo = !/\.(svg|png)([?#]|$)/i.test(String(x.logo));
    return '<span class="logo' + (photo ? ' photo' : '') + (x.logo_dark ? ' has-dark' : '') + '"><img class="lg-l" src="' + esc(src(x.logo)) + '" alt="" loading="lazy">' +
      (x.logo_dark ? '<img class="lg-d" src="' + esc(src(x.logo_dark)) + '" alt="" loading="lazy">' : '') + '</span>';
  }
  function dateCell(sp, extra, x) {
    return '<div class="row-date mono"><span' + (sp.ongoing ? ' class="now"' : '') + '>' + esc(sp.text) + '</span>' + (extra || '') + logoTile(x) + '</div>';
  }
  function sortKey(s) { if (isPresent(s)) return 1e6; var d = ym(s); return d ? d.y * 12 + (d.m || 1) : 0; }
  function sorted(arr, endOf, startOf) {
    return list(arr).slice().sort(function (a, b) { return (sortKey(endOf(b)) - sortKey(endOf(a))) || (sortKey(startOf(b)) - sortKey(startOf(a))); });
  }
  function slug(p, i) { return p + '-' + i; }
  // Accept both "images/a.jpg" and "/images/a.jpg" so the site works under any address.
  function src(u) { u = String(u || ''); return /^(https?:|data:|mailto:)/.test(u) ? u : u.replace(/^\/+/, ''); }
  function paras(s) { return String(s).trim().split(/\n+/).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join(''); }
  function points(arr) {
    var out = list(arr).map(function (pt) { return '<li>' + esc(tx(pt, 'text')) + '</li>'; }).join('');
    return out ? '<ul class="pts">' + out + '</ul>' : '';
  }

  // Links to other pages and documents attached to an entry (a PDF, a poster, a certificate). Both open in a new tab.
  function docs(files, links) {
    var out = list(links).map(function (l) {
      if (!l || !l.url) return '';
      var name = tx(l, 'label') || String(l.url).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
      return '<li><a class="doc" href="' + esc(l.url) + '" target="_blank" rel="noopener"><span>' + esc(name) + '</span>' + ARROW + '</a></li>';
    }).join('') + list(files).map(function (d) {
      var to = d && (d.file || d.url); if (!to) return '';
      var name = tx(d, 'label') || decodeURIComponent(String(to).split(/[?#]/)[0].split('/').pop());
      return '<li><a class="doc" href="' + esc(src(to)) + '" target="_blank" rel="noopener">' + PAGE + '<span>' + esc(name) + '</span></a></li>';
    }).join('');
    return out ? '<ul class="docs">' + out + '</ul>' : '';
  }

  function gallery(images) {
    var show = DATA.profile.show_placeholders === true;
    var out = list(images).map(function (im) {
      var cap = esc(tx(im, 'caption'));
      if (im && im.src) {
        return '<figure class="shot"><button type="button" class="shot-btn" data-full="' + esc(src(im.src)) + '" data-cap="' + cap + '">' +
          '<img loading="lazy" src="' + esc(src(im.src)) + '" alt="' + cap + '"></button>' + (cap ? '<figcaption>' + cap + '</figcaption>' : '') + '</figure>';
      }
      if (!show) return '';
      return '<figure class="shot ph"><div class="ph-box"><span>' + esc(ui('image_pending')) + '</span></div>' +
        (cap ? '<figcaption>' + cap + '</figcaption>' : '') + '</figure>';
    }).join('');
    return out ? '<div class="gallery">' + out + '</div>' : '';
  }

  // ───────── sections ─────────
  function renderHero() {
    var p = DATA.profile;
    document.title = (p.name || 'Portfolio');
    $('heroName').textContent = tx(p, 'name');
    $('heroAffil').textContent = tx(p, 'affiliation');
    $('heroHeadline').textContent = tx(p, 'headline');
    var btns = [];
    if (p.resume) btns.push('<a class="btn primary" href="' + esc(src(p.resume)) + '" target="_blank" rel="noopener">' + esc(ui('resume')) + ARROW + '</a>');
    list(p.links).forEach(function (l) {
      if (l && l.url) btns.push('<a class="btn" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(tx(l, 'label')) + ARROW + '</a>');
    });
    $('heroLinks').innerHTML = btns.join('') + (p.email ? '<a class="btn" href="mailto:' + esc(p.email) + '">' + esc(ui('email')) + '</a>' : '');
    $('footLinks').innerHTML = btns.join('');
    $('footMail').innerHTML = p.email ? '<a class="foot-mail" href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '';
    $('footName').textContent = '© ' + new Date().getFullYear() + ' ' + tx(p, 'name');
  }

  function renderAbout() {
    var p = DATA.profile;
    var photo = p.photo ? '<img class="portrait" src="' + esc(src(p.photo)) + '" alt="' + esc(tx(p, 'name')) + '">' : '';
    var current = list(DATA.experience.items).filter(function (x) { return !ym(x.end); }).map(function (x) {
      return esc(tx(x, 'title')) + ', ' + esc(tx(x, 'lab') || tx(x, 'org'));
    });
    var facts = [];
    if (current.length) facts.push([ui('now'), current.join('<br>')]);
    var ints = list(p.interests).map(function (c) { return '<li>' + esc(tx(c, 'label')) + '</li>'; }).join('');
    if (ints) facts.push([ui('interests'), '<ul class="inline-list">' + ints + '</ul>']);
    if (p.location) facts.push([ui('based'), esc(tx(p, 'location'))]);
    $('aboutBody').innerHTML =
      '<div class="about"><div class="lead">' + paras(tx(p, 'about')) + '</div>' + photo + '</div>' +
      '<dl class="facts">' + facts.map(function (f) { return '<div><dt class="label">' + esc(f[0]) + '</dt><dd>' + f[1] + '</dd></div>'; }).join('') + '</dl>';
  }

  function renderResearch() {
    $('researchBody').innerHTML = '<div class="rows">' + sorted(DATA.experience.items, function (x) { return x.end || 'present'; }, function (x) { return x.start; }).map(function (x) {
      var i = DATA.experience.items.indexOf(x);
      var meta = [x.pi ? ui('pi') + ' ' + tx(x, 'pi') : '', tx(x, 'location')].filter(Boolean).join('  ·  ');
      return '<article class="row" id="' + slug('experience', i) + '">' + dateCell(span(x.start, x.end, true), '', x) +
        '<div class="row-main">' +
          '<h3>' + esc(tx(x, 'title')) + '</h3>' +
          '<p class="row-sub">' + esc([tx(x, 'lab'), tx(x, 'org')].filter(Boolean).join(', ')) + '</p>' +
          (meta ? '<p class="row-meta mono">' + esc(meta) + '</p>' : '') +
          (x.summary ? '<p class="prose">' + esc(tx(x, 'summary')) + '</p>' : '') +
          points(x.points) + docs(x.documents, x.links) + gallery(x.images) +
        '</div></article>';
    }).join('') + '</div>';
  }

  function renderProjects() {
    var when = function (x) { return x.start ? (x.end || x.start) : x.date; };
    $('projectsBody').innerHTML = '<div class="rows">' + sorted(DATA.projects.items, when, function (x) { return x.start || x.date; }).map(function (x) {
      var i = DATA.projects.items.indexOf(x);
      var tags = list((lang === 'ko' && list(x.tags_ko).length) ? x.tags_ko : x.tags).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
      return '<article class="row" id="' + slug('projects', i) + '">' + dateCell(x.start ? span(x.start, x.end, false) : span(x.date, '', false), '', x) +
        '<div class="row-main">' +
          '<h3>' + esc(tx(x, 'title')) + '</h3>' +
          (x.subtitle ? '<p class="row-sub">' + esc(tx(x, 'subtitle')) + '</p>' : '') +
          (x.summary ? '<p class="prose">' + esc(tx(x, 'summary')) + '</p>' : '') +
          points(x.points) +
          (x.award ? '<p class="row-note"><span class="label">' + esc(ui('recognized')) + '</span><span>' + esc(tx(x, 'award')) + '</span></p>' : '') +
          (tags ? '<ul class="tags">' + tags + '</ul>' : '') +
          docs(x.documents, x.links) + gallery(x.images) +
        '</div></article>';
    }).join('') + '</div>';
  }

  function renderAwards() {
    $('awardsBody').innerHTML = '<div class="rows">' + sorted(DATA.awards.items, function (x) { return x.date; }, function (x) { return x.date; }).map(function (x) {
      var i = DATA.awards.items.indexOf(x), cat = String(x.category || 'award');
      return '<article class="row" id="' + slug('awards', i) + '">' +
        dateCell(span(x.date, x.end, false), '<span class="kind">' + esc(ui('kind_' + cat)) + '</span>', x) +
        '<div class="row-main">' +
          '<h3>' + esc(tx(x, 'title')) + '</h3>' +
          '<p class="row-sub">' + esc(tx(x, 'issuer')) + '</p>' +
          (x.description ? '<p class="prose">' + esc(tx(x, 'description')) + '</p>' : '') +
          points(x.points) + docs(x.documents, x.links) + gallery(x.images) +
        '</div></article>';
    }).join('') + '</div>';
  }

  function renderEducation() {
    $('educationBody').innerHTML = '<div class="rows">' + sorted(DATA.education.items, function (x) { return x.end || 'present'; }, function (x) { return x.start; }).map(function (x) {
      var i = DATA.education.items.indexOf(x);
      return '<article class="row" id="' + slug('education', i) + '">' + dateCell(span(x.start, x.end, true), '', x) +
        '<div class="row-main"><h3>' + esc(tx(x, 'school')) + '</h3>' +
        '<p class="row-sub">' + esc(tx(x, 'degree')) + '</p>' + points(x.details) + docs(x.documents, x.links) + '</div></article>';
    }).join('') + '</div>';
  }

  function renderSkills() {
    var s = DATA.skills, rows = [];
    list(s.skills).forEach(function (g) {
      var its = (lang === 'ko' && list(g.items_ko).length) ? g.items_ko : g.items;
      rows.push([tx(g, 'group'), '<ul class="inline-list">' + list(its).map(function (it) { return '<li>' + esc(it) + '</li>'; }).join('') + '</ul>']);
    });
    var langs = list(s.languages).map(function (l) { return '<li><b>' + esc(tx(l, 'name')) + '</b><span>' + esc(tx(l, 'level')) + '</span></li>'; }).join('');
    if (langs) rows.push([ui('languages'), '<ul class="stack">' + langs + '</ul>']);
    var creds = sorted(s.credentials, function (x) { return x.date; }, function (x) { return x.date; }).map(function (c) {
      return '<li><b>' + esc(tx(c, 'title')) + '</b><span>' + esc([tx(c, 'issuer'), fmt(c.date)].filter(Boolean).join(' · ')) + '</span></li>';
    }).join('');
    if (creds) rows.push([ui('credentials'), '<ul class="stack">' + creds + '</ul>']);
    $('skillsBody').innerHTML = '<dl class="kv">' + rows.map(function (r) {
      return '<div><dt class="label">' + esc(r[0]) + '</dt><dd>' + r[1] + '</dd></div>';
    }).join('') + '</dl>';
  }

  // ───────── timeline drawn as a sequence alignment ─────────
  // One cell is one month. Each kind of entry is a track; an entry is a run of filled cells with its name beside it.
  // The view opens on the most recent three years and scrolls sideways (inside its own box) to earlier ones.
  var TL = { vis: 36, cw: 0, end: true };
  function renderTimeline() {
    var host = $('timelineBody'), now = new Date(), nowIdx = now.getFullYear() * 12 + now.getMonth(), rows = [];
    // Entries need a month to sit on a monthly grid; year-only entries are left out.
    // An entry can also opt out with `hide_from_timeline: true` in its content file.
    function add(kind, i, label, start, end, openEnded, cls, title, x) {
      if (x && (x.hide_from_timeline === true || x.timeline === false)) return;
      var A = ym(start); if (!A || !A.m) return;
      var s = A.y * 12 + A.m - 1, B = ym(end), e = s;
      if (isPresent(end) || (openEnded && !B)) e = nowIdx;
      else if (B) e = B.y * 12 + (B.m || 12) - 1;
      rows.push({ id: slug(kind, i), label: label, s: s, e: Math.max(s, e), cls: cls, title: title + ' · ' + span(start, end, openEnded).text });
    }
    list(DATA.experience.items).forEach(function (x, i) { add('experience', i, tx(x, 'short') || tx(x, 'title'), x.start, x.end, true, 'research', tx(x, 'title'), x); });
    list(DATA.projects.items).forEach(function (x, i) { if (x.start) add('projects', i, tx(x, 'short') || tx(x, 'title'), x.start, x.end, false, 'project', tx(x, 'title'), x); });
    list(DATA.awards.items).forEach(function (x, i) { add('awards', i, tx(x, 'short') || tx(x, 'title'), x.date, x.end, false, 'honor', tx(x, 'title'), x); });
    list(DATA.education.items).forEach(function (x, i) { add('education', i, tx(x, 'short') || tx(x, 'school'), x.start, x.end, true, 'education', tx(x, 'school'), x); });
    if (!rows.length) { host.innerHTML = ''; return; }
    var min = Math.min.apply(null, rows.map(function (r) { return r.s; }));
    var max = Math.max(nowIdx, Math.max.apply(null, rows.map(function (r) { return r.e; })));
    min = Math.floor(min / 12) * 12; max = Math.ceil((max + 1) / 12) * 12 - 1;
    var n = max - min + 1, c, counts = [];
    for (c = 0; c < n; c++) counts.push(0);
    rows.forEach(function (r) { for (c = r.s; c <= r.e; c++) counts[c - min]++; });
    rows.sort(function (a, b) { return (a.s - b.s) || (a.e - b.e); }).forEach(function (r, i) { r.i = i; });

    // ruler: a tick per month, the year at each January and the month number at each quarter
    var ruler = '';
    for (c = 0; c < n; c += 12) {
      ruler += '<span class="yr"><b>' + Math.floor((min + c) / 12) + '</b><span class="qs">' +
        [3, 6, 9].map(function (m) { return '<i style="--m:' + m + '">' + (m + 1) + '</i>'; }).join('') + '</span></span>';
    }
    var tracks = ['research', 'project', 'honor', 'education'].map(function (k) {
      var mine = rows.filter(function (r) { return r.cls === k; });
      if (!mine.length) return '';
      return '<div class="msa-row k-' + k + '"><span class="msa-label"><span>' + esc(ui('k_' + k)) + '</span></span><div class="msa-lane">' +
        mine.map(function (r) {
          return '<a class="blk" href="#' + r.id + '" title="' + esc(r.title) + '" style="--s:' + (r.s - min) + ';--n:' + (r.e - r.s + 1) + ';--i:' + r.i + '">' +
            '<i></i><b class="nm">' + esc(r.label) + '</b></a>';
        }).join('') + '</div></div>';
    }).join('');
    var top = Math.max.apply(null, counts) || 1, bars = '';
    for (c = 0; c < n; c++) bars += '<span class="m"><i style="height:' + Math.round(counts[c] / top * 100) + '%"></i></span>';
    var CH = function (d) { return '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; };

    host.innerHTML =
      '<div class="msa" style="--cols:' + n + '"><div class="msa-view" tabindex="0" role="group" aria-label="' + esc(ui('sec_timeline')) + '"><div class="msa-grid">' +
        '<div class="msa-row head"><span class="msa-label">' +
          '<button type="button" class="msa-nav" data-d="-1" aria-label="' + esc(ui('msa_prev')) + '">' + CH('M7.5 2.5 4 6l3.5 3.5') + '</button>' +
          '<button type="button" class="msa-nav" data-d="1" aria-label="' + esc(ui('msa_next')) + '">' + CH('M4.5 2.5 8 6l-3.5 3.5') + '</button>' +
        '</span><div class="msa-lane">' + ruler + '</div></div>' +
        tracks +
        '<div class="msa-row cons"><span class="msa-label"><span>' + esc(ui('msa_activity')) + '</span></span><div class="msa-lane"><span class="bars">' + bars + '</span></div></div>' +
      '</div></div></div>';

    var box = host.querySelector('.msa'), view = box.querySelector('.msa-view');
    view.addEventListener('scroll', edges, { passive: true });
    box.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('.msa-nav'); if (!b) return;
      var by = +b.getAttribute('data-d') * 12 * TL.cw;
      if (view.scrollBy) view.scrollBy({ left: by, behavior: reduced ? 'auto' : 'smooth' }); else view.scrollLeft += by;
    });
    fitTimeline(true);
  }
  // Sizes the grid so that exactly three years fit the width, then lays the names out:
  // a name sits just before its run of cells (as in an alignment), or after it when there is no room, on as few lines
  // per track as it takes for nothing to overlap. A name never straddles the left edge of the opening view, and stays on
  // the same side of it as its cells. `fresh` (first layout) also moves the view to the most recent months, and the view
  // stays there through later re-fits for as long as the reader has not scrolled away (TL.end, kept by edges()).
  function fitTimeline(fresh) {
    var box = $('timelineBody').querySelector('.msa'); if (!box) return;
    var view = box.querySelector('.msa-view'), n = +box.style.getPropertyValue('--cols');
    var atEnd = fresh === true || TL.end;
    // Three years fill the width whenever a month can be at least 6px wide (down to 320px screens); two below that.
    // The compact style is decided from the roomy measurement, then measured again, so repeated calls agree.
    var lw, W, vis, cw;
    var size = function () {
      var need = 0;
      box.style.setProperty('--lw', 'auto');
      Array.prototype.forEach.call(box.querySelectorAll('.msa-label'), function (l) { need = Math.max(need, l.scrollWidth); });
      lw = Math.ceil(need) + 2; W = view.clientWidth - lw;
      vis = Math.min(n, W / 36 >= 6 ? 36 : 24); cw = Math.max(4, Math.floor(W / vis));
    };
    box.classList.remove('tight'); size();
    if (cw < 14) { box.classList.add('tight'); size(); }
    lw = view.clientWidth - cw * vis;                 // the label column takes up the remainder, so whole cells fill the view
    TL.vis = vis; TL.cw = cw;
    box.style.setProperty('--lw', lw + 'px'); box.style.setProperty('--cw', cw + 'px');

    var total = n * cw, pad = 6, edge = total - vis * cw;
    Array.prototype.forEach.call(box.querySelectorAll('.msa-row:not(.head):not(.cons) .msa-lane'), function (lane) {
      var lines = [];                                  // per line: the [from, to] stretches already taken
      var free = function (r, a, b) { return !(lines[r] || []).some(function (t) { return a < t[1] + pad && b > t[0] - pad; }); };
      var items = Array.prototype.map.call(lane.querySelectorAll('.blk'), function (el) {
        var s = +el.style.getPropertyValue('--s'), len = +el.style.getPropertyValue('--n'), nm = el.querySelector('.nm');
        nm.className = 'nm r'; nm.style.maxWidth = '';
        return { el: el, nm: nm, x0: s * cw, x1: (s + len) * cw, w: nm.offsetWidth };
      }).sort(function (a, b) { return b.x0 - a.x0; });   // the most recent entries take the first line
      var tidy = function (a, b, it) {                // the name's own stretch [a, b] against the edge of the opening view
        return !(a < edge && b > edge) && !(it.x1 <= edge && b > edge) && !(it.x0 >= edge && a < edge);
      };
      items.forEach(function (it) {
        var left = it.x0 - it.w >= 0 ? [it.x0 - it.w, it.x1] : null, right = it.x1 + it.w <= total ? [it.x0, it.x1 + it.w] : null;
        var lt = left && tidy(left[0], it.x0, it), rt = right && tidy(it.x1, right[1], it), cut = 0;
        if (lt || rt) { if (!lt) left = null; if (!rt) right = null; }
        else {
          // No room on either side without crossing that edge: shorten the name to what fits on its cells' side of it
          // (it ends in an ellipsis), or leave it out when hardly anything would fit. The full name stays in the tooltip.
          left = right = null;
          if (it.x0 > edge && it.x0 - edge >= 44) { cut = it.x0 - edge; left = [edge, it.x1]; }
          else if (it.x1 <= edge && edge - it.x1 >= 44) { cut = edge - it.x1; right = [it.x0, edge]; }
        }
        var r = 0, side = '', take = null;
        for (;; r++) {
          if (left && free(r, left[0], left[1])) { side = 'l'; take = left; break; }
          if (right && free(r, right[0], right[1])) { side = 'r'; take = right; break; }
          if (!right && !left && free(r, it.x0, it.x1)) { side = 'h'; take = [it.x0, it.x1]; break; }
        }
        (lines[r] = lines[r] || []).push(take);
        it.nm.className = 'nm ' + side; it.el.style.setProperty('--r', r);
        if (cut && side !== 'h') it.nm.style.maxWidth = cut + 'px';
      });
      lane.style.setProperty('--rows', Math.max(1, lines.length));
    });
    if (atEnd) { view.scrollLeft = view.scrollWidth; TL.end = true; }
    edges();
  }
  // Whether there is more to see on either side: fades the edges and enables the arrows.
  function edges() {
    var box = $('timelineBody').querySelector('.msa'); if (!box) return;
    var view = box.querySelector('.msa-view'), maxLeft = view.scrollWidth - view.clientWidth;
    var l = view.scrollLeft > 2, r = view.scrollLeft < maxLeft - 2, nav = box.querySelectorAll('.msa-nav');
    box.classList.toggle('more-l', l); box.classList.toggle('more-r', r);
    if (nav[0]) nav[0].disabled = !l; if (nav[1]) nav[1].disabled = !r;
    TL.end = !r;
  }
  function fitNav() {
    var bar = $('domainMap'); bar.classList.remove('scrolls');
    bar.classList.toggle('scrolls', bar.scrollWidth > bar.clientWidth + 1);
  }

  // ───────── navigation drawn as a protein domain map ─────────
  function renderDomainMap() {
    var n = function (k) { return 2 + list(DATA[k].items).length; };
    var doms = [['about', 3], ['timeline', 3], ['research', n('experience')], ['projects', n('projects')], ['awards', n('awards')], ['education', n('education')], ['skills', 3]];
    var pos = 1;
    // The two ends of the chain lead to the two ends of the page: N to the top, C to the contact details.
    $('domainMap').innerHTML = '<div class="dm-track"><a class="dm-term mono" href="#hero" aria-label="' + esc(ui('to_top')) + '">N</a><div class="dm-chain">' +
      doms.map(function (d) {
        var len = d[1] * 20, a = pos, b = pos + len - 1; pos = b + 1 + 8;
        var head = document.querySelector('[data-range="' + d[0] + '"]');
        if (head) head.textContent = 'aa ' + a + '–' + b;
        return '<a class="dm" href="#' + d[0] + '" data-sec="' + d[0] + '" style="flex-grow:' + d[1] + '">' +
          '<span class="dm-range mono">' + a + '–' + b + '</span><span class="dm-name">' + esc(ui('nav_' + d[0])) + '</span></a>';
      }).join('') + '</div><a class="dm-term mono" href="#contact" aria-label="' + esc(ui('contact')) + '">C</a></div>';
    fitNav(); spy();
  }

  var spyObs = null;
  function spy() {
    if (spyObs) spyObs.disconnect();
    if (!('IntersectionObserver' in window)) return;
    spyObs = new IntersectionObserver(function (en) {
      en.forEach(function (x) {
        if (!x.isIntersecting) return;
        document.querySelectorAll('.dm').forEach(function (a) {
          var on = a.getAttribute('data-sec') === x.target.id;
          a.classList.toggle('active', on);
          var bar = $('domainMap');
          if (on && bar.scrollWidth > bar.clientWidth) {
            if (bar.scrollTo) bar.scrollTo({ left: a.offsetLeft - 48, behavior: reduced ? 'auto' : 'smooth' }); else bar.scrollLeft = a.offsetLeft - 48;
          }
        });
      });
    }, { rootMargin: '-35% 0px -60% 0px' });
    document.querySelectorAll('main .sec').forEach(function (s) { spyObs.observe(s); });
  }
  // Domains whose section the reader has reached: the backbone leading to them darkens.
  function readFrame() {
    var line = window.innerHeight * 0.4;
    Array.prototype.forEach.call(document.querySelectorAll('.dm'), function (a) {
      var s = $(a.getAttribute('data-sec'));
      a.classList.toggle('read', !!s && s.getBoundingClientRect().top < line);
    });
  }

  // ───────── motion: entries rise into place as they enter the screen ─────────
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var revealObs = null, firstPaint = true;
  function reveal() {
    var els = document.querySelectorAll('.sec-head, .lead, .portrait, .facts > div, .row, .msa, .kv > div, .foot-inner > *');
    var canWatch = 'IntersectionObserver' in window && !reduced;
    if (canWatch && !revealObs) {
      revealObs = new IntersectionObserver(function (en) {
        var n = 0;
        en.forEach(function (x) {
          // Wait until a little of the entry is showing; tall entries count once a good strip of them is.
          if (!x.isIntersecting || (x.intersectionRatio < 0.12 && x.intersectionRect.height < window.innerHeight * 0.2)) return;
          x.target.style.transitionDelay = (n++ * 70) + 'ms';   // entries arriving together follow one another
          x.target.classList.add('in'); revealObs.unobserve(x.target);
        });
      }, { threshold: [0, 0.03, 0.06, 0.12, 0.3, 0.6] });
    }
    Array.prototype.forEach.call(els, function (el) {
      if (el.classList.contains('rv')) return;
      el.classList.add('rv');
      // After a language switch, whatever is already on screen (or above it) simply stays visible.
      if (!canWatch || (!firstPaint && el.getBoundingClientRect().top < window.innerHeight)) el.classList.add('in', 'now');
      else revealObs.observe(el);
    });
    firstPaint = false;
  }
  // Swap language or theme with a short cross-fade where the browser supports it.
  function swap(fn) {
    if (!reduced && document.startViewTransition) { try { document.startViewTransition(fn); return; } catch (e) {} }
    fn();
  }

  // ───────── language / theme ─────────
  function applyStatic() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = ui(el.getAttribute('data-i18n')); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-lang]'), function (b) {
      var on = b.getAttribute('data-lang') === lang;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function renderAll() {
    applyStatic(); renderHero(); renderAbout(); renderTimeline(); renderResearch(); renderProjects();
    renderAwards(); renderEducation(); renderSkills(); renderDomainMap(); readFrame(); reveal();
  }
  function setLang(l) { lang = l; try { localStorage.setItem('lang', l); } catch (e) {} renderAll(); }
  function currentTheme() {
    var t = document.documentElement.getAttribute('data-theme');
    return t || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('theme', t); } catch (e) {}
    if (fold) fold.refreshColors();
  }

  // ───────── lightbox ─────────
  function lightbox() {
    var lb = $('lightbox'), img = lb.querySelector('img'), cap = lb.querySelector('figcaption');
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('.shot-btn');
      if (b) { img.src = b.getAttribute('data-full'); cap.textContent = b.getAttribute('data-cap') || ''; lb.classList.remove('out'); lb.hidden = false; return; }
      if (!lb.hidden && (ev.target === lb || ev.target.closest('.lb-close'))) close();
    });
    function close() {
      if (lb.hidden) return;
      if (reduced) { lb.hidden = true; return; }
      lb.classList.add('out');
      setTimeout(function () { lb.hidden = true; lb.classList.remove('out'); }, 260);
    }
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') close(); });
  }

  // ───────── start ─────────
  function start() {
    try { lang = localStorage.getItem('lang') || ''; } catch (e) { lang = ''; }
    if (lang !== 'en' && lang !== 'ko') lang = /^ko/i.test(navigator.language || '') ? 'ko' : 'en';

    Promise.all(FILES.map(function (f) {
      return fetch('content/' + f + '.yml', { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw new Error('content/' + f + '.yml — HTTP ' + r.status);
        return r.text();
      }).then(function (t) {
        try { DATA[f] = window.jsyaml.load(t) || {}; }
        catch (err) { throw new Error('content/' + f + '.yml — ' + (err.reason || err.message) + (err.mark ? ' (line ' + (err.mark.line + 1) + ')' : '')); }
      });
    })).then(function () {
      renderAll();
      var seq = DATA.profile.sequence;
      if (typeof seq === 'string') seq = [{ residues: seq }];
      fold = window.Fold.init({
        canvas: $('fold'), hero: $('hero'), tip: $('tip'),
        parts: list(seq).map(function (p) { return { residues: p.residues, label: function () { return tx(p, 'label'); } }; }),
        getLang: function () { return lang; },
        // What the figure must keep clear of, measured rather than assumed: the floating bar above it, and the strip
        // of labels and controls at the foot of the first screen.
        clear: function () {
          var bar = $('bar'), foot = document.querySelector('.hero-foot'), box = foot.offsetParent || $('hero');
          return { top: bar.offsetTop + bar.offsetHeight + 4, bottom: box.clientHeight - foot.offsetTop + 8 };
        },
        onProgress: function (e) {
          $('stageBar').style.width = (e * 100) + '%';
          $('stageA').classList.toggle('on', e < 0.5);
          $('stageB').classList.toggle('on', e >= 0.5);
          $('hintScroll').style.opacity = e < 0.06 ? 1 : 0;
          $('hintDrag').style.opacity = e > 0.92 ? 1 : 0;
          $('fold').style.cursor = e > 0.5 ? 'grab' : 'default';
        },
      });
      document.body.classList.add('ready');
    }).catch(function (err) {
      // A typo in a content file should say where it is, not leave a blank page.
      var box = $('loadError'); box.hidden = false;
      box.textContent = 'Content could not be loaded: ' + err.message;
    });

    // Language and theme controls appear twice (foot of the first screen, footer), so they are handled wherever they are.
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-lang], [data-theme-toggle]'); if (!b) return;
      var l = b.getAttribute('data-lang');
      if (l) { if (l !== lang && DATA.profile) swap(function () { setLang(l); }); return; }
      var t = currentTheme() === 'dark' ? 'light' : 'dark'; swap(function () { setTheme(t); });
    });
    window.addEventListener('scroll', readFrame, { passive: true });
    window.addEventListener('resize', function () { fitTimeline(); fitNav(); });
    // Web fonts arrive after the first layout and change every measured width, so measure again each time a batch lands.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitTimeline(); fitNav(); });
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { fitTimeline(); fitNav(); });
    lightbox();
  }
  start();
})();
