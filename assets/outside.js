// The page of photos and short clips from outside the lab (outside.html). What it shows is in content/outside.yml;
// this file normally never needs touching. It shares the look, the language and the theme with the main page.
(function () {
  var DATA = {}, lang = 'en', token = 0, shown = [], bookOpen = null;
  var $ = function (id) { return document.getElementById(id); };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function tx(o, f) { if (!o) return ''; var k = o[f + '_ko']; return String((lang === 'ko' && k) ? k : (o[f] == null ? '' : o[f])); }
  function ui(k) { return (window.I18N[lang] && window.I18N[lang][k]) || window.I18N.en[k] || k; }
  function list(v) { return Array.isArray(v) ? v : []; }
  function src(u) { u = String(u || '').trim(); return /^(https?:|data:)/.test(u) ? u : u.replace(/^\/+/, ''); }

  function load(name, optional) {
    return fetch('content/' + name + '.yml', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok && optional) return '';
      if (!r.ok) throw new Error('content/' + name + '.yml — HTTP ' + r.status);
      return r.text();
    }).then(function (t) {
      if (!window.jsyaml) throw new Error('assets/js-yaml.min.js did not load. Please reload the page.');
      try { var d = window.jsyaml.load(t); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; }
      catch (err) { throw new Error('content/' + name + '.yml — ' + (err.reason || err.message) + (err.mark ? ' (line ' + (err.mark.line + 1) + ')' : '')); }
    });
  }

  // The shape (width over height) of a picture or clip, before the page is drawn, so that nothing moves as they arrive.
  // A clip is measured by its first-frame picture (poster) when it has one. Whatever is slow is given 4 seconds.
  var shapes = {};
  function probe(it) {
    var key = it.video ? it.video : it.src, pic = it.src || it.poster;
    if (!key) return Promise.resolve();
    return new Promise(function (done) {
      var t = setTimeout(done, 4000), el;
      function got(w, h) { if (w > 0 && h > 0) shapes[key] = w / h; clearTimeout(t); done(); }
      if (pic) { el = new Image(); el.onload = function () { got(el.naturalWidth, el.naturalHeight); }; el.onerror = function () { clearTimeout(t); done(); }; el.src = src(pic); }
      else { el = document.createElement('video'); el.preload = 'metadata'; el.muted = true; el.onloadedmetadata = function () { got(el.videoWidth, el.videoHeight); }; el.onerror = function () { clearTimeout(t); done(); }; el.src = src(it.video); }
    });
  }

  // "2026-07" → "Jul 2026" / "2026.07", as dates are written on the rest of the site; a bare year stays a year; anything else is shown as written
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function when(d) {
    var m = String(d == null ? '' : d).trim().match(/^(\d{4})(?:[-.\/](\d{1,2}))?$/);
    if (!m) return String(d == null ? '' : d).trim();
    if (!m[2] || +m[2] < 1 || +m[2] > 12) return m[1];
    return lang === 'ko' ? m[1] + '.' + ('0' + (+m[2])).slice(-2) : MON[+m[2] - 1] + ' ' + m[1];
  }

  function figure(it) {
    var cap = esc(tx(it, 'caption')), note = esc(tx(it, 'note')), meta = esc(it._meta != null ? it._meta : [tx(it, 'place').trim(), when(it.date)].filter(Boolean).join(' · ')), r = shapes[it.video || it.src] || (it.video ? 16 / 9 : 4 / 3);
    var shown = it._meta != null ? (it._head ? meta : '') : meta, text = (cap || note || shown) ? '<figcaption>' + (cap ? '<span class="cap-t">' + cap + '</span>' : '') + (shown ? '<span class="cap-m">' + shown + '</span>' : '') + (note ? '<span class="cap-n">' + note + '</span>' : '') + '</figcaption>' : '';
    var media;
    if (it.video) {
      media = '<video muted loop playsinline preload="metadata"' + (it.poster ? ' poster="' + esc(src(it.poster)) + '"' : '') + ' src="' + esc(src(it.video)) + '" aria-label="' + (cap || esc(ui('video'))) + '"></video>';
    } else media = '<img loading="lazy" src="' + esc(src(it.src)) + '" alt="' + cap + '">';
    return '<figure class="o-fig"' + (it._id ? ' id="' + esc(it._id) + '"' : '') + ' style="--r:' + r.toFixed(4) + '"><button type="button" class="shot-btn" data-kind="' + (it.video ? 'video' : 'image') + '" data-full="' + esc(src(it.video || it.src)) + '"' +
      (it.poster ? ' data-poster="' + esc(src(it.poster)) + '"' : '') + ' data-cap="' + cap + '" data-meta="' + meta + '" data-note="' + note + '"' + (it._g != null ? ' data-group="' + it._g + '" data-text="' + esc(it._text || '') + '"' : '') + (it.video ? ' aria-label="' + (cap || esc(ui('video'))) + '"' : '') + '>' + media + '</button>' + text + '</figure>';
  }

  // Pictures keep their own shape and are set in lines like words in a justified paragraph: every picture of a line
  // has the same height, and every line fills the width. Of all the ways to divide the pictures (in their order) over
  // lines, the one whose lines come closest to a comfortable height is kept. A note of a single picture keeps it
  // about the size of the pictures in other notes and leaves the rest of the width.
  var GAP = 12;
  function lay(g) {
    var figs = [].slice.call(g.children), n = figs.length, W = g.getBoundingClientRect().width - 0.5, best = null;
    if (!n || W < 60) return;
    var gap = W < 600 ? 8 : GAP, H = W < 800 ? Math.max(140, W * 0.42) : 240;
    var rs = figs.map(function (f) { return parseFloat(f.style.getPropertyValue('--r')) || 4 / 3; });
    function line(a, b) {
      var sum = 0, q, h, fill = true;
      for (q = a; q <= b; q++) sum += rs[q];
      h = (W - (b - a) * gap) / sum;
      // a single picture stands about as large as the pictures of other notes: upright, one column wide (half the
      // width on a phone, a third on a wide screen); lying, the comfortable line height
      if (n === 1) {
        var col = W < 600 ? (W - gap) / 2 : (W - 2 * gap) / 3;
        h = Math.min(h, rs[0] < 1 ? col / rs[0] : H); fill = false;
      }
      return { a: a, b: b, h: h, fill: fill, cost: Math.pow(Math.log(h / H), 2) * (h > H ? 1.4 : 1) + 0.04 };
    }
    (function go(a, lines, cost) {
      if (best && cost >= best.cost) return;
      if (a === n) { best = { lines: lines, cost: cost }; return; }
      for (var b = Math.min(n - 1, a + 5); b >= a; b--) { var ln = line(a, b); go(b + 1, lines.concat([ln]), cost + ln.cost); }
    })(0, [], 0);
    g.style.columnGap = gap + 'px'; g.style.rowGap = gap + 'px';
    best.lines.forEach(function (ln) {
      var used = 0, w, i, k = ln.b - ln.a + 1, free = W - (k - 1) * gap;
      for (i = ln.a; i <= ln.b; i++) {
        // the last of a full line takes what is left, so the line ends exactly at the edge
        w = ln.fill && i === ln.b ? Math.floor((free - used) * 100) / 100 : Math.floor(rs[i] * ln.h * 100) / 100;
        used += w;
        figs[i].style.width = w + 'px';
        figs[i].style.marginRight = i === ln.b && !ln.fill ? Math.max(0, free - used - 1).toFixed(2) + 'px' : '';
      }
    });
  }
  var rowWatch = 'ResizeObserver' in window ? new ResizeObserver(function (es) { es.forEach(function (e) { lay(e.target); }); }) : null;
  function layAll() {
    if (rowWatch) rowWatch.disconnect();
    [].forEach.call(document.querySelectorAll('.o-rows'), function (g) { lay(g); if (rowWatch) rowWatch.observe(g); });
  }
  if (!rowWatch) window.addEventListener('resize', layAll);

  // clips play while they are on screen, and only then
  var seen = null;
  function watchClips() {
    var vs = [].slice.call(document.querySelectorAll('.o-fig video'));
    if (seen) seen.disconnect();
    if (reduced || !('IntersectionObserver' in window)) return;
    seen = new IntersectionObserver(function (es) {
      es.forEach(function (e) { var v = e.target; if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause(); });
    }, { threshold: 0.25 });
    vs.forEach(function (v) { seen.observe(v); });
  }

  function render() {
    var p = DATA.profile || {}, o = DATA.outside || {}, mine = ++token;
    document.documentElement.lang = lang;
    document.title = ui('sec_outside') + ' · ' + tx(p, 'name');
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = ui(el.getAttribute('data-i18n')); });
    [].forEach.call(document.querySelectorAll('[data-lang]'), function (b) { var on = b.getAttribute('data-lang') === lang; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    ['backTop', 'backBottom'].forEach(function (id) { $(id).innerHTML = '<span aria-hidden="true">←</span> ' + esc(ui('back')); });
    $('oIntro').innerHTML = esc(tx(o, 'intro').trim()).replace(/\n+/g, '<br>');
    $('oIntro').hidden = !tx(o, 'intro').trim();
    $('footName').textContent = '© ' + new Date().getFullYear() + ' ' + tx(p, 'name') + '. All rights reserved.';
    // notes, newest first: those with a date by date, then those without, in the order they are written
    var key = function (x) { var m = String(x.date == null ? '' : x.date).trim().match(/^(\d{4})(?:[-.\/](\d{1,2}))?/); return m ? +m[1] * 12 + (+m[2] || 1) : -1; };
    var posts = list(o.posts).filter(function (x) { return x && typeof x === 'object'; })
      .map(function (x, i) { x.media = list(x.media).filter(function (it) { return it && typeof it === 'object' && (it.src || it.video); }); return { x: x, i: i, k: key(x) }; })
      .sort(function (p, q) { return (q.k - p.k) || (p.i - q.i); })
      .map(function (p) { return p.x; });
    shown = posts;
    $('oBook').innerHTML = esc(ui('book')) + ' <span aria-hidden="true">→</span>';
    $('oBook').hidden = !posts.some(function (x) { return x.media.length; });
    var media = [];
    posts.forEach(function (x) { media = media.concat(x.media); });
    return Promise.all(media.map(probe)).then(function () {
      if (mine !== token) return;
      // grouped by year (a large year above), then one set per note: a small line with its title and date, and its
      // pictures and clips in lines that fill the width; sets are divided by a rule. Pressing one opens the set large.
      var years = [], out = '';
      posts.forEach(function (x, i) {
        var m = String(x.date == null ? '' : x.date).trim().match(/^(\d{4})/), y = m ? m[1] : '';
        if (!years.length || years[years.length - 1].y !== y) years.push({ y: y, sets: [] });
        years[years.length - 1].sets.push({ x: x, i: i });
      });
      years.forEach(function (Y) {
        out += '<section class="o-year">' + (Y.y ? '<h2 class="o-year-h">' + esc(Y.y) + '</h2>' : '');
        Y.sets.forEach(function (S) {
          var x = S.x, i = S.i, title = tx(x, 'title').trim(), place = tx(x, 'place').trim();
          var head = [when(x.date), title, place].filter(Boolean).join(' · ');
          var items = x.media.map(function (it) {
            var c = {}; for (var k in it) c[k] = it[k];
            c._meta = [head, tx(it, 'place').trim()].filter(Boolean).join(' · '); c._head = false; c._g = i; c._text = String(tx(x, 'text')).trim();
            return c;
          });
          out += '<section class="o-set" id="' + esc(String(x.id || 'note-' + (posts.length - i))) + '">' +
            '<p class="o-set-h">' + (title ? '<span class="o-set-t">' + esc(title) + '</span>' : '') + (x.date ? '<span class="o-set-d mono">' + esc(when(x.date)) + '</span>' : '') + '</p>' +
            (items.length ? '<div class="o-rows">' + items.map(figure).join('') + '</div>' : '') + '</section>';
        });
        out += '</section>';
      });
      $('oMain').innerHTML = '<section class="sec o-all"><div class="sec-body">' + (posts.length ? out : '<p class="o-empty">' + esc(ui('empty')) + '</p>') + '</div></section>';
      layAll(); watchClips();
      if (!render.placed) { render.placed = true; var id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) {} var t = id && $(id); if (t) t.scrollIntoView(); }
    });
  }

  function currentTheme() { return document.documentElement.getAttribute('data-theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); }
  function swap(fn) { if (!reduced && document.startViewTransition) { try { document.startViewTransition(fn); return; } catch (e) {} } fn(); }

  // ───────── a picture or clip opened large ─────────
  // The page behind stays where it is, Escape and the Back button close it (opening adds one step to the history).
  function lightbox() {
    var lb = $('lightbox'), img = lb.querySelector('img'), vid = lb.querySelector('video'), cap = lb.querySelector('figcaption'), x = lb.querySelector('.lb-close');
    var shown = false, from = null, onStep = false, timer = 0;
    function hold(on) { var root = document.documentElement, bar = window.innerWidth - root.clientWidth; root.style.overflow = on ? 'hidden' : ''; root.style.paddingRight = on && bar > 0 ? bar + 'px' : ''; }
    var prev = lb.querySelector('.lb-prev'), next = lb.querySelector('.lb-next'), dots = lb.querySelector('.lb-dots'), set = [], at = 0;
    // the pictures and clips of the same note open together: swipe, the arrows or the arrow keys move between them
    function show(k) {
      if (!set.length) return;
      at = (k + set.length) % set.length;
      open(set[at], true);
    }
    function open(b, within) {
      if (!within) {
        var g = b.getAttribute('data-group');
        set = g == null ? [b] : [].slice.call(document.querySelectorAll('.shot-btn[data-group="' + g + '"]'));
        at = Math.max(0, set.indexOf(b));
      }
      var many = set.length > 1;
      prev.hidden = next.hidden = !many;
      prev.setAttribute('aria-label', ui('prev')); next.setAttribute('aria-label', ui('next'));
      dots.innerHTML = many ? set.map(function (_, i) { return '<i' + (i === at ? ' class="on"' : '') + '></i>'; }).join('') : '';
      dots.hidden = !many;
      var t = b.getAttribute('data-cap') || '', n = b.getAttribute('data-note') || '', mt = b.getAttribute('data-meta') || '', clip = b.getAttribute('data-kind') === 'video';
      if (b.getAttribute('data-text')) n = [n, b.getAttribute('data-text')].filter(Boolean).join('\n');
      clearTimeout(timer);
      if (!shown) { shown = true; from = b; hold(true); try { history.pushState({ lb: 1 }, ''); onStep = true; } catch (e) {} }
      lb.setAttribute('data-kind', clip ? 'video' : 'image');
      if (clip) { img.removeAttribute('src'); vid.poster = b.getAttribute('data-poster') || ''; vid.src = b.getAttribute('data-full'); vid.muted = true; var p = vid.play(); if (p && p.catch) p.catch(function () {}); }
      else { vid.pause(); vid.removeAttribute('src'); img.src = b.getAttribute('data-full'); img.alt = t; }
      cap.innerHTML = (t ? '<span class="cap-t">' + esc(t) + '</span>' : '') + (mt ? '<span class="cap-m">' + esc(mt) + '</span>' : '') + (n ? '<span class="cap-n">' + esc(n).replace(/\n+/g, '<br>') + '</span>' : '');
      lb.classList.remove('out'); lb.hidden = false;
      try { x.focus({ preventScroll: true }); } catch (e) {}
    }
    function hide() {
      if (!shown) return;
      shown = false; hold(false); vid.pause();
      try { if (from && document.contains(from)) from.focus({ preventScroll: true }); } catch (e) {}
      if (reduced) { lb.hidden = true; return; }
      lb.classList.add('out'); clearTimeout(timer);
      timer = setTimeout(function () { lb.hidden = true; lb.classList.remove('out'); }, 260);
    }
    function close() { if (!shown) return; var stepped = false; try { stepped = !!(history.state && history.state.lb); } catch (e) {} hide(); if (stepped) { try { history.back(); } catch (e) {} } }
    document.addEventListener('click', function (ev) { var b = ev.target.closest && ev.target.closest('.shot-btn'); if (b) open(b); });
    lb.addEventListener('click', function (ev) {
      if (ev.target.closest && ev.target.closest('.lb-prev')) { show(at - 1); return; }
      if (ev.target.closest && ev.target.closest('.lb-next')) { show(at + 1); return; }
      if (ev.target === lb || (ev.target.closest && ev.target.closest('.lb-close'))) close();
    });
    var sx = null, sy = 0;
    lb.addEventListener('touchstart', function (ev) { if (ev.touches.length === 1) { sx = ev.touches[0].clientX; sy = ev.touches[0].clientY; } else sx = null; }, { passive: true });
    lb.addEventListener('touchend', function (ev) {
      if (sx == null || set.length < 2) return;
      var t = ev.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy; sx = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) show(at + (dx < 0 ? 1 : -1));
    }, { passive: true });
    window.addEventListener('popstate', function (ev) { onStep = !!(ev.state && ev.state.lb); if (!onStep) hide(); else if (!shown) { try { history.back(); } catch (e) {} } });
    document.addEventListener('keydown', function (ev) {
      if (!shown) return;
      if (ev.key === 'Escape') close();
      else if (ev.key === 'ArrowRight' && set.length > 1) show(at + 1);
      else if (ev.key === 'ArrowLeft' && set.length > 1) show(at - 1);
      else if (ev.key === 'Tab') { ev.preventDefault(); try { x.focus({ preventScroll: true }); } catch (e) {} }
    });
    try { if (history.state && history.state.lb) history.back(); } catch (e) {}
  }

  // ───────── the same notes, bound as a book (assets/book.js, loaded only when asked for) ─────────
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('#oBook'); if (!b || bookOpen) return;
    bookOpen = true; b.setAttribute('aria-busy', 'true');
    import(new URL('assets/book.js', location.href).href).then(function (m) {
      b.removeAttribute('aria-busy');
      bookOpen = m.openBook({
        posts: shown.filter(function (x) { return x.media.length; }), lang: lang, ui: ui, src: src, when: when, tx: tx,
        title: window.I18N.en.sec_outside,     // stamped on the cover, in English in both languages
        stickers: (DATA.outside || {}).stickers || [], name: tx(DATA.profile || {}, 'name'),
        onClose: function () { bookOpen = null; try { b.focus({ preventScroll: true }); } catch (e) {} }
      });
    }).catch(function () { b.removeAttribute('aria-busy'); bookOpen = null; });
  });

  try { lang = localStorage.getItem('lang') || ''; } catch (e) { lang = ''; }
  if (lang !== 'en' && lang !== 'ko') lang = /^ko/i.test(navigator.language || '') ? 'ko' : 'en';
  Promise.all([load('profile'), load('outside', true)]).then(function (r) {
    DATA.profile = r[0]; DATA.outside = r[1];
    if (!window.I18N) throw new Error('assets/i18n.js did not load. Please reload the page.');
    return render();
  }).then(function () { lightbox(); }).catch(function (err) {
    var box = $('loadError'); box.hidden = false; box.textContent = 'Content could not be loaded: ' + err.message;
  });
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-lang], [data-theme-toggle]'); if (!b) return;
    var l = b.getAttribute('data-lang');
    if (l) { if (l !== lang && DATA.profile) swap(function () { lang = l; try { localStorage.setItem('lang', l); } catch (e) {} render(); }); return; }
    var t = currentTheme() === 'dark' ? 'light' : 'dark'; swap(function () { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('theme', t); } catch (e) {} });
  });
})();
