// Loads /content/*.yml and renders the page. To change what the site says,
// edit the files in /content — this file normally never needs touching.
(function () {
  var FILES = ['profile', 'experience', 'publications', 'projects', 'awards', 'education', 'skills', 'outside'];
  var OPTIONAL = { publications: true, outside: true };              // a file the site can do without: missing, it counts as empty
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
    // a full date written without quotes (2026-02-28) is read from the file as a date, not as text
    if (Object.prototype.toString.call(s) === '[object Date]' && !isNaN(s)) return { y: s.getUTCFullYear(), m: s.getUTCMonth() + 1 };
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
    var k = Number(x.logo_scale);
    return '<span class="logo' + (photo ? ' photo' : '') + (x.logo_dark ? ' has-dark' : '') + '"' + (k > 0 ? ' data-k="' + Math.max(0.3, Math.min(1.2, k)) + '"' : '') + '><img class="lg-l" src="' + esc(src(x.logo)) + '" alt="" loading="lazy">' +
      (x.logo_dark ? '<img class="lg-d" src="' + esc(src(x.logo_dark)) + '" alt="" loading="lazy">' : '') + '</span>';
  }
  // Logos differ in how heavy they look: a long wordmark is a thin line of ink across the tile, a round emblem fills it,
  // and a solid dark one weighs more than a pale one of the same size. Each logo is measured once it has loaded (how
  // much of the tile its ink covers, counting dark and strongly coloured ink for more) and the heavy ones are drawn
  // smaller, so that all the tiles look alike in weight. `logo_scale` in the content file sets the size by hand. The
  // size is kept on the picture itself, since a tile may hold two (a light and a dark version) that weigh differently.
  function weighLogo(im) {
    var tile = im.closest('.logo'), N = 48, c, g, d, i, a, hi, lo, lum, ink = 0;
    if (!tile || tile.classList.contains('photo') || !im.naturalWidth || !im.naturalHeight) return;
    if (tile.getAttribute('data-k')) { tile.style.setProperty('--k', tile.getAttribute('data-k')); return; }
    var r = im.naturalWidth / im.naturalHeight, w = r >= 1 ? N : N * r, h = r >= 1 ? N / r : N;
    try {
      c = document.createElement('canvas'); c.width = c.height = N; g = c.getContext('2d');
      g.drawImage(im, (N - w) / 2, (N - h) / 2, w, h); d = g.getImageData(0, 0, N, N).data;
    } catch (e) { return; }
    for (i = 0; i < d.length; i += 4) {
      a = d[i + 3] / 255; hi = Math.max(d[i], d[i + 1], d[i + 2]); lo = Math.min(d[i], d[i + 1], d[i + 2]);
      lum = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      ink += a * Math.max(1 - lum, 0.75 * (hi - lo) / 255);
    }
    ink /= N * N;
    im.style.setProperty('--k', Math.max(0.58, Math.min(1, Math.sqrt(LOGO_INK / Math.max(ink, 0.001)))).toFixed(3));
  }
  var LOGO_INK = 0.15;
  function dateCell(sp, extra, x) {
    // the logo comes first so that on a phone it can stand at the right of the date line; on a wide screen it is shown last
    return '<div class="row-date mono">' + logoTile(x) + '<span' + (sp.ongoing ? ' class="now"' : '') + '>' + esc(sp.text) + '</span>' + (extra || '') + '</div>';
  }
  function sortKey(s) { if (isPresent(s)) return 1e6; var d = ym(s); return d ? d.y * 12 + (d.m || 1) : 0; }
  function sorted(arr, endOf, startOf) {
    return list(arr).slice().sort(function (a, b) { return (sortKey(endOf(b)) - sortKey(endOf(a))) || (sortKey(startOf(b)) - sortKey(startOf(a))); });
  }
  function slug(p, i) { return p + '-' + i; }
  // The project an award came from, by the name written in the award's `project` field: any of the project's names
  // (short or full, English or Korean) will do, ignoring case and spaces. -1 when it names none.
  function linkedProject(a) {
    var key = function (v) { return String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase(); }, want = key(a && a.project);
    if (!want) return -1;
    var items = list(DATA.projects && DATA.projects.items);
    for (var i = 0; i < items.length; i++) {
      if (['short', 'short_ko', 'title', 'title_ko'].some(function (f) { return key(items[i][f]) === want; })) return i;
    }
    return -1;
  }
  function awardsOf(pi) { return list(DATA.awards.items).filter(function (a) { return linkedProject(a) === pi; }); }
  // Accept both "images/a.jpg" and "/images/a.jpg" so the site works under any address.
  function src(u) { u = String(u || ''); return /^(https?:|data:|mailto:)/.test(u) ? u : u.replace(/^\/+/, ''); }
  // Korean: a particle is not left to start a line by itself after a closing bracket ("…(LLPS)" / "에 …")
  function glue(s) { return String(s).replace(/([)\]」』”’])(?=[가-힣])/g, '$1\u2060'); }
  // English, where the words are set flush at both sides: the last word of a paragraph is not left on a line by
  // itself. Where the browser does not see to that (style.css, from 1040px), it takes the word before it along.
  function tail(h) { return lang === 'en' ? h.replace(/(^|\s)((?:&#?\w+;|\S){1,24}) ((?:&#?\w+;|\S){1,24})$/, '$1<span class="tail">$2 $3</span>') : h; }     // whole words only, and not very long ones: they could not share a line
  function paras(s) { return String(s).trim().split(/\n+/).map(function (p) { return '<p>' + esc(glue(p)) + '</p>'; }).join(''); }
  // the paragraph of an entry: a line break in the text starts a new paragraph
  function prose(s) { return String(s).trim().split(/\n+/).map(function (p) { return '<p class="prose">' + tail(esc(glue(p.trim()))) + '</p>'; }).join(''); }
  function points(arr) {
    var out = list(arr).map(function (pt) { var t = tx(pt, 'text').trim(); return t ? '<li>' + tail(esc(glue(t))) + '</li>' : ''; }).join('');
    return out ? '<ul class="pts">' + out + '</ul>' : '';
  }

  function fileName(to) { var n = String(to).split(/[?#]/)[0].split('/').pop(); try { return decodeURIComponent(n); } catch (e) { return n; } }
  // The word for a kind of entry ("Award", "Poster"); a kind the site has no word for is shown as it was written.
  function kindWord(pre, v) { var k = pre + String(v).trim().toLowerCase(), w = ui(k); return w === k ? String(v) : w; }
  // Links to other pages and documents attached to an entry (a PDF, a poster, a certificate). Both open in a new tab.
  function docs(files, links) {
    var out = list(links).map(function (l) {
      var to = tx(l, 'url');           // url_ko, when given, is used on the Korean page
      if (!to) return '';
      var name = tx(l, 'label') || to.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
      return '<li><a class="doc" href="' + esc(to) + '" target="_blank" rel="noopener"><span>' + esc(name) + '</span>' + ARROW + '</a></li>';
    }).join('') + list(files).map(function (d) {
      var to = d && (d.file || d.url); if (!to) return '';
      var name = tx(d, 'label') || fileName(to);
      return '<li><a class="doc" href="' + esc(src(to)) + '" target="_blank" rel="noopener">' + PAGE + '<span>' + esc(name) + '</span></a></li>';
    }).join('');
    return out ? '<ul class="docs">' + out + '</ul>' : '';
  }

  // Pictures of one entry are set in lines, like words in a justified paragraph: the pictures of a line are all the same
  // height, each as wide as its own shape makes it, and together they fill the line from edge to edge. Nothing is
  // cropped (only a picture more than twice as tall as wide, or the other way round, is cut back to that, unless it
  // is marked `whole: true`). How the pictures are divided over lines, and how tall each line is, is worked out from
  // the width there is (layGallery); the shape of a picture is known once it has loaded.
  var shapes = {}, GAP = 12, shapeSave = 0;
  // The shapes learnt on an earlier visit are kept in the browser, so that a page opened again, or reloaded, is laid
  // out right the first time. Each is still read again in the background, in case a picture has been replaced.
  try {
    (function (o) { Object.keys(o || {}).forEach(function (f) { if (o[f] > 0.05 && o[f] < 20) shapes[f] = +o[f]; }); })(JSON.parse(localStorage.getItem('shapes') || '{}'));
  } catch (e) {}
  function keepShapes() { clearTimeout(shapeSave); shapeSave = setTimeout(function () { try { localStorage.setItem('shapes', JSON.stringify(shapes)); } catch (e) {} }, 500); }
  function shapeFor(fig) {
    var im = fig.querySelector('img'), r = im ? shapes[im.getAttribute('src')] : 0;
    if (!r) return 4 / 3;
    // a tall picture with a description under it is cut a little, so that the words have room
    return fig.getAttribute('data-whole') === '1' ? r : Math.max(fig.querySelector('.cap-n') ? 0.72 : 0.5, Math.min(2.6, r));
  }
  function layGallery(g) {
    var figs = [].slice.call(g.children), n = figs.length, W = g.getBoundingClientRect().width - 0.5, i, k;
    if (!n || W < 60) return;
    var rs = figs.map(shapeFor), most = Math.min(260, Math.max(200, 0.78 * W)), best = null;
    // pictures with a line of description under them stand a little larger, and never too narrow to read it
    var noted = g.classList.contains('noted'), LINE = noted ? 172 : 150;
    var least = figs.map(function (f) { return f.querySelector('.cap-n') ? Math.min(150, 0.44 * W) : 84; });
    // one line of the pictures a..b: its height when it fills the width, cut back when that would be far too tall
    // (few pictures on a wide page), and how good that is
    function line(a, b) {
      var sum = 0, q, h, cost;
      for (q = a; q <= b; q++) sum += rs[q];
      h = (W - (b - a) * GAP) / sum;
      // a picture alone on its line may fill the width when it is not a tall one
      var cap = b > a ? most * 1.2 : (rs[a] >= 0.95 ? Math.max(most, Math.min(W / rs[a], 1.02 * W)) : most);
      if (h > cap) { h = most; cost = Math.pow(Math.log(h / LINE), 2) + 2 * (1 - (sum * h + (b - a) * GAP) / W); }
      else cost = Math.pow(Math.log(h / LINE), 2) * (h < LINE ? 1.6 : 1);
      for (q = a; q <= b; q++) if (rs[q] * h < least[q]) cost += 2 * Math.pow((least[q] - rs[q] * h) / least[q], 2);   // a picture too narrow for its caption
      return { a: a, b: b, h: h, cost: cost + 0.02 };
    }
    // every way of dividing the pictures over lines, in their order (an entry has a handful of pictures at most)
    (function go(a, lines, cost) {
      if (best && cost >= best.cost) return;
      if (a === n) { best = { lines: lines, cost: cost }; return; }
      for (var b = Math.min(n - 1, a + 7); b >= a; b--) { var ln = line(a, b); go(b + 1, lines.concat([ln]), cost + ln.cost); }
    })(0, [], 0);
    best.lines.forEach(function (ln) {
      var used = 0, w;
      for (i = ln.a; i <= ln.b; i++) {
        w = Math.floor(rs[i] * ln.h * 100) / 100; used += w;
        figs[i].style.width = w + 'px'; figs[i].style.setProperty('--h', ln.h.toFixed(2) + 'px');
        // a line that does not fill the width keeps the next picture off it
        figs[i].style.marginRight = i === ln.b ? Math.max(0, W - used - (ln.b - ln.a) * GAP - 1).toFixed(2) + 'px' : '';
      }
    });
    g.classList.add('set');
  }
  var galleryWatch = 'ResizeObserver' in window ? new ResizeObserver(function (es) { es.forEach(function (e) { layGallery(e.target); }); }) : null;
  function layGalleries() {
    if (galleryWatch) galleryWatch.disconnect();
    [].forEach.call(document.querySelectorAll('.gallery'), function (g) { layGallery(g); if (galleryWatch) galleryWatch.observe(g); });
  }
  if (!galleryWatch) window.addEventListener('resize', layGalleries);
  // The shape of a picture, once known, goes to every place the picture stands: a gallery lays its lines again, a
  // certificate that is wider than tall takes the wider sheet. When that changes the height of something above what
  // the reader is looking at, the page is moved by the same amount, so that nothing slides under their eyes (the
  // browser does this itself most of the time, but not while an entry is still easing into place).
  var lastScroll = 0, ownY = null;   // ownY: where the page's own last move left it, so that move is not taken for the reader's
  window.addEventListener('scroll', function () {
    if (ownY !== null && Math.abs(window.scrollY - ownY) < 1) { ownY = null; return; }
    ownY = null; lastScroll = Date.now();
  }, { passive: true });
  function jump(y) {                 // move the page at once, without the eased scroll that links use
    try { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, y); }
    ownY = window.scrollY;
  }
  function settle(el, change) {
    var row = el.closest('.row') || el, above = el.getBoundingClientRect().bottom < 0, h0 = row.offsetHeight, y0 = window.scrollY, d;
    change();
    d = row.offsetHeight - h0;
    if (above && d && window.scrollY === y0 && Date.now() - lastScroll > 150) jump(y0 + d);
  }
  function shapeKnown(file, r) {
    if (!(r > 0)) return;
    var fresh = shapes[file] !== r;
    shapes[file] = r; if (fresh) keepShapes();
    [].forEach.call(document.querySelectorAll('.shot img, .cert img, .out-fig img'), function (im) {
      if (im.getAttribute('src') !== file) return;
      var strip = im.closest('.out-strip');
      if (strip) { var of = im.closest('.out-fig'); if (fresh) settle(strip, function () { of.style.setProperty('--r', r.toFixed(4)); }); return; }
      var fig = im.closest('.shot'), cert = fig ? null : im.closest('.cert');
      if (cert) { if (cert.classList.contains('wide') !== (r > 1.05)) settle(cert, function () { cert.classList.toggle('wide', r > 1.05); }); return; }
      if (!fig) return;
      fig.classList.toggle('tall', r < (fig.querySelector('.cap-n') ? 0.72 : 0.5));
      if (fresh && fig.parentNode) settle(fig.parentNode, function () { layGallery(fig.parentNode); });
    });
  }
  // Pictures are fetched only as the reader nears them, so their shapes would be learnt late, and each one would move
  // the page as it arrived. So the shapes are asked for ahead of time: the start of every picture file is read in the
  // background, only as far as the line that states its size, and the transfer is then cut off (a few thousand bytes a
  // picture, where the whole set runs to megabytes). JPEG and PNG state their size near the start; any other kind of
  // file is left to be measured when it is shown.
  function sizeIn(b) {   // width / height from the first bytes of a file; 0 = not reached yet, -1 = not a kind this reads
    if (b.length < 24) return 0;
    if (b[0] === 0x89 && b[1] === 0x50) return (((b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19]) >>> 0) / ((((b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23]) >>> 0) || 1);
    if (b[0] !== 0xFF || b[1] !== 0xD8) return -1;
    for (var i = 2, m, len, r, turned = false; i + 9 < b.length; i += 2 + len) {
      if (b[i] !== 0xFF) return -1;
      m = b[i + 1]; len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) { r = ((b[i + 7] << 8) | b[i + 8]) / (((b[i + 5] << 8) | b[i + 6]) || 1); return turned ? 1 / r : r; }
      if (len < 2) return -1;
      // a photo straight from a phone is often stored on its side, with a note (Exif) saying which way up to show it
      if (m === 0xE1 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66 && b[i + 8] === 0 && b[i + 9] === 0) {
        if (i + 2 + len > b.length) return 0;
        turned = turnedIn(b, i + 10, i + 2 + len);
      }
    }
    return 0;
  }
  function turnedIn(b, t, end) {   // does the Exif note starting at t say the picture is shown turned a quarter?
    if (t + 8 > end) return false;
    var le = b[t] === 0x49;
    var u16 = function (p) { return le ? b[p] | (b[p + 1] << 8) : (b[p] << 8) | b[p + 1]; };
    var u32 = function (p) { return (le ? b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24) : (b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0; };
    var dir = t + u32(t + 4), n, k, e, v;
    if (dir + 2 > end) return false;
    for (n = u16(dir), k = 0; k < n; k++) {
      e = dir + 2 + 12 * k; if (e + 12 > end) return false;
      if (u16(e) === 0x0112) { v = u16(e + 8); return v >= 5 && v <= 8; }
    }
    return false;
  }
  var probing = {};
  function learnShapes() {
    if (!window.fetch || !window.AbortController || !window.Uint8Array) return;
    [].forEach.call(document.querySelectorAll('.shot img, .cert img, .out-fig img'), function (im) {
      var file = im.getAttribute('src'), stop = new AbortController(), buf = new Uint8Array(0);
      if (!file || probing[file]) return;
      probing[file] = 1;
      fetch(file, { signal: stop.signal }).then(function (res) {
        if (!res.ok || !res.body || !res.body.getReader) { stop.abort(); return; }
        var rd = res.body.getReader();
        return (function next() {
          return rd.read().then(function (part) {
            if (part.value) { var all = new Uint8Array(buf.length + part.value.length); all.set(buf); all.set(part.value, buf.length); buf = all; }
            var r = sizeIn(buf);
            if (r > 0) shapeKnown(file, r);
            if (r !== 0 || part.done || buf.length > 400000) { stop.abort(); return; }
            return next();
          });
        })();
      }).catch(function () {});
    });
  }
  document.addEventListener('load', function (ev) {
    var im = ev.target;
    if (!im || im.tagName !== 'IMG' || !im.closest || !im.naturalHeight) return;
    if (im.closest('.shot') || im.closest('.cert') || im.closest('.out-fig')) shapeKnown(im.getAttribute('src'), im.naturalWidth / im.naturalHeight);
    else if (im.closest('.logo')) weighLogo(im);
  }, true);
  function gallery(images) {
    var show = DATA.profile.show_placeholders === true;
    var out = list(images).map(function (im) {
      var cap = esc(tx(im, 'caption')), note = esc(tx(im, 'note'));
      var text = (cap || note) ? '<figcaption>' + (cap ? '<span class="cap-t">' + cap + '</span>' : '') + (note ? '<span class="cap-n">' + note + '</span>' : '') + '</figcaption>' : '';
      if (im && im.src) {
        return '<figure class="shot' + (im.sheet === true ? ' sheet' : '') + '"' + (im.whole === true ? ' data-whole="1"' : '') + '><button type="button" class="shot-btn" data-full="' + esc(src(im.src)) + '" data-cap="' + cap + '" data-note="' + note + '">' +
          '<img loading="lazy" src="' + esc(src(im.src)) + '" alt="' + cap + '"></button>' + text + '</figure>';
      }
      if (!show) return '';
      return '<figure class="shot ph"><div class="ph-box"><span>' + esc(ui('image_pending')) + '</span></div>' + text + '</figure>';
    }).join('');
    var noted = list(images).some(function (im) { return im && (im.note || im.note_ko); });
    return out ? '<div class="gallery' + (noted ? ' noted' : '') + '">' + out + '</div>' : '';
  }
  // The certificate of an award: a small sheet beside the text, which opens large like any other picture. It stands
  // beside the text only when it is the entry's one picture; an entry with photos takes it as the last of its photos,
  // so that the text is not hemmed in by a logo, a certificate and a line of photos all at once.
  function certBeside(x) { return !!(x && x.certificate) && !list(x.images).some(function (im) { return im && im.src; }); }
  function withCertificate(x) {
    if (!x || !x.certificate || certBeside(x)) return x ? x.images : [];
    var cap = tx(x, 'certificate_caption') || ui('certificate'), nt = tx(x, 'certificate_note');
    return list(x.images).concat([{ src: x.certificate, caption: cap, caption_ko: cap, note: nt, note_ko: nt, whole: true, sheet: true }]);
  }
  function certificate(x) {
    if (!certBeside(x)) return '';
    var cap = esc(tx(x, 'certificate_caption') || ui('certificate'));
    return '<figure class="cert"><button type="button" class="shot-btn" data-full="' + esc(src(x.certificate)) + '" data-cap="' + cap + '" data-note="' + esc(tx(x, 'certificate_note')) + '" aria-label="' + cap + '">' +
      '<img loading="lazy" src="' + esc(src(x.certificate)) + '" alt="' + cap + '"></button></figure>';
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
      if (tx(l, 'url')) btns.push('<a class="btn" href="' + esc(tx(l, 'url')) + '" target="_blank" rel="noopener">' + esc(tx(l, 'label')) + ARROW + '</a>');
    });
    $('heroLinks').innerHTML = btns.join('') + (p.email ? '<a class="btn" href="mailto:' + esc(p.email) + '">' + esc(ui('email')) + '</a>' : '');
    $('footLinks').innerHTML = btns.join('');
    $('footMail').innerHTML = p.email ? '<a class="foot-mail" href="mailto:' + esc(p.email) + '">' + esc(p.email) + '</a>' : '';
    $('footName').textContent = '© ' + new Date().getFullYear() + ' ' + tx(p, 'name') + '. All rights reserved.';
  }

  // "Outside the lab": a strip of three photos with a link to the page that has them all (outside.html). The three are
  // the pictures marked `strip: true` in content/outside.yml, or else the first three photos.
  function renderOutside() {
    var o = DATA.outside || {}, pick = [], sec = $('outside');
    // only the pictures marked strip (chosen in the CMS), newest note first, at most three; each a link to its note
    // on the page of its own (ids as outside.js gives them). None marked: the title and its link stand alone.
    var posts = list(o.posts).filter(function (x) { return x && typeof x === 'object'; })
      .map(function (x, i) { return { x: x, i: i, k: sortKey(x.date) }; })
      .sort(function (p, q) { return (q.k - p.k) || (p.i - q.i); });
    posts.forEach(function (p, n) {
      list(p.x.media).forEach(function (it) {
        if (it && typeof it === 'object' && it.strip === true && (it.thumb || it.src || it.video) && pick.length < 3)
          pick.push({ f: it.thumb || it.src || '', v: !it.thumb && !it.src ? it.video : '', poster: it.poster || '', t: tx(it, 'caption') || tx(p.x, 'title'), id: String(p.x.id || 'note-' + (posts.length - n)) });
      });
    });
    sec.hidden = false;
    $('outsideMore').innerHTML = esc(ui('more')) + ' <span aria-hidden="true">→</span>';
    $('outsideNote').innerHTML = esc(tx(o, 'intro').trim()).replace(/\n+/g, '<br>');
    $('outsideNote').hidden = !tx(o, 'intro').trim();
    $('outsideBody').hidden = !pick.length;
    $('outsideBody').innerHTML = !pick.length ? '' : '<div class="out-strip">' + pick.map(function (p) {
      var pic = p.v ? '<video muted loop playsinline preload="metadata"' + (p.poster ? ' poster="' + esc(src(p.poster)) + '"' : '') + ' src="' + esc(src(p.v)) + '" aria-label="' + esc(p.t) + '"></video>'
        : '<img loading="lazy" src="' + esc(src(p.f)) + '" alt="' + esc(p.t) + '">';
      return '<a class="out-fig" href="outside.html#' + encodeURIComponent(p.id) + '">' + pic + '</a>';
    }).join('') + '</div>';
    // a clip in the strip plays, muted and looping, only while it is on screen (and not at all when motion is reduced)
    var clips = [].slice.call($('outsideBody').querySelectorAll('video'));
    if (renderOutside.seen) renderOutside.seen.disconnect();
    if (clips.length && 'IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      renderOutside.seen = new IntersectionObserver(function (es) {
        es.forEach(function (e) { var v = e.target; if (e.isIntersecting) { var q = v.play(); if (q && q.catch) q.catch(function () {}); } else v.pause(); });
      }, { threshold: 0.25 });
      clips.forEach(function (v) { renderOutside.seen.observe(v); });
    }
  }

  function renderAbout() {
    var p = DATA.profile;
    var photo = p.photo ? '<span class="portrait-box"><img class="portrait" src="' + esc(src(p.photo)) + '" alt="' + esc(tx(p, 'name')) + '"></span>' : '';
    var current = list(DATA.experience.items).filter(function (x) { return !ym(x.end); }).map(function (x) {
      return esc(tx(x, 'title')) + ', ' + esc(tx(x, 'lab') || tx(x, 'org'));
    });
    var facts = [];
    if (current.length) facts.push([ui('now'), current.join('<br>')]);
    var ints = list(p.interests).map(function (c) { var t = (typeof c === 'string' ? c : tx(c, 'label')).trim(); return t ? '<li>' + esc(t) + '</li>' : ''; }).join('');
    if (ints) facts.push([ui('interests'), '<ul class="inline-list">' + ints + '</ul>']);
    if (p.location) facts.push([ui('based'), esc(tx(p, 'location'))]);
    // the opening statement stands beside the portrait; what follows runs below it at full width on a phone
    var about = String(tx(p, 'about')).trim().split(/\n+/).filter(Boolean).map(function (t) { return '<p>' + esc(t) + '</p>'; });
    $('aboutBody').innerHTML =
      '<div class="about' + (photo ? ' has-photo' : '') + '">' + photo + '<div class="lead lead-first">' + (about[0] || '') + '</div>' +
        (about.length > 1 ? '<div class="lead lead-rest">' + about.slice(1).join('') + '</div>' : '') + '</div>' +
      '<dl class="facts">' + facts.map(function (f) { return '<div><dt class="label">' + esc(f[0]) + '</dt><dd>' + f[1] + '</dd></div>'; }).join('') + '</dl>';
  }

  // On a phone the portrait stands beside the opening statement alone, and the two must be the same height or one of
  // them stands in a band of empty space. The portrait keeps an upright shape (about 4 wide to 5 tall), so the pair is
  // fitted from both sides: every size of the statement's type and every width of the portrait within their ranges
  // is tried, and the pair whose statement comes closest to the height of a 4:5 portrait of that width is kept. The
  // portrait's box then takes the statement's height exactly (style.css).
  // how uneven the lines of a block of words are: 0 when all but the last are one length, towards 1 as one falls short
  function ragged(el) {
    var r = document.createRange(), by = {}, ws = [], k;
    r.selectNodeContents(el);
    [].forEach.call(r.getClientRects(), function (q) { if (q.width < 1) return; k = Math.round(q.top); by[k] = by[k] ? [Math.min(by[k][0], q.left), Math.max(by[k][1], q.right)] : [q.left, q.right]; });
    Object.keys(by).sort(function (a, b) { return a - b; }).forEach(function (t) { ws.push(by[t][1] - by[t][0]); });
    ws.pop();
    return ws.length > 1 ? 1 - Math.min.apply(null, ws) / Math.max.apply(null, ws) : 0;
  }
  function fitAbout() {
    var box = document.querySelector('.about.has-photo'), st = box && box.querySelector('.lead-first'), best = null, f, w, h, c;
    if (!box || !st) return;
    box.style.removeProperty('--lf'); box.style.removeProperty('--pw');
    if (!window.matchMedia('(max-width: 559px)').matches) return;
    var W = box.getBoundingClientRect().width;
    for (f = 17; f <= 26; f++) for (w = 92; w <= 132; w += 4) {
      box.style.setProperty('--lf', f + 'px'); box.style.setProperty('--pw', w + 'px');
      h = st.getBoundingClientRect().height;
      // closeness to 4:5 first; then a type size near the usual one, a column of words that keeps most of the width,
      // and lines of about one length (a line ending far short of the others leaves a notch beside the portrait)
      c = Math.abs(Math.log(h / (1.25 * w))) + 0.012 * Math.abs(f - 22) + 1.5 * Math.max(0, 0.62 - (W - w - 18) / W) + 0.6 * ragged(st);
      if (!best || c < best.c) best = { c: c, f: f, w: w };
    }
    box.style.setProperty('--lf', best.f + 'px'); box.style.setProperty('--pw', best.w + 'px');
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
          (x.summary ? prose(tx(x, 'summary')) : '') +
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
          // the name the work was entered under, word for word (only in the language it was written for)
          (tx(x, 'official').trim() ? '<p class="row-note row-official"><span class="label">' + esc(ui('official')) + '</span><span>' + esc(tx(x, 'official').trim()) + '</span></p>' : '') +
          (x.summary ? prose(tx(x, 'summary')) : '') +
          points(x.points) +
          (function () {
            // 관련 수상: what the project says, or else the awards linked to it
            var t = x.award ? tx(x, 'award') : awardsOf(i).map(function (a) { return tx(a, 'title'); }).join(' · ');
            return t ? '<p class="row-note"><span class="label">' + esc(ui('recognized')) + '</span><span>' + esc(t) + '</span></p>' : '';
          })() +
          (tags ? '<ul class="tags">' + tags + '</ul>' : '') +
          docs(x.documents, x.links) + gallery(x.images) +
        '</div></article>';
    }).join('') + '</div>';
  }

  // Papers and conference presentations. The section, and its place in the menu, show only once there is an entry.
  function renderPublications() {
    var items = list(DATA.publications && DATA.publications.items), sec = $('publications');
    sec.hidden = !items.length;
    if (!items.length) { $('publicationsBody').innerHTML = ''; return; }
    // the site owner's own name in the author list stands out
    var me = [DATA.profile.name, DATA.profile.name_ko].map(function (v) { return String(v || '').trim(); }).filter(Boolean);
    var authors = function (s) {
      var out = esc(s);
      me.forEach(function (m) { out = out.split(esc(m)).join('<strong>' + esc(m) + '</strong>'); });
      return out;
    };
    $('publicationsBody').innerHTML = '<div class="rows">' + sorted(items, function (x) { return x.date; }, function (x) { return x.date; }).map(function (x) {
      var i = items.indexOf(x), kind = String(x.kind || 'paper');
      var links = list(x.links).concat(x.url ? [{ label: ui('pub_open'), url: x.url }] : []);
      return '<article class="row" id="' + slug('publications', i) + '">' +
        dateCell(span(x.date, '', false), '<span class="kind">' + esc(kindWord('pub_', kind)) + '</span>', x) +
        '<div class="row-main">' +
          '<h3>' + esc(tx(x, 'title')) + '</h3>' +
          (x.authors ? '<p class="row-sub pub-authors">' + authors(tx(x, 'authors')) + '</p>' : '') +
          (x.venue ? '<p class="row-meta pub-venue">' + esc(tx(x, 'venue')) + '</p>' : '') +
          (x.summary ? prose(tx(x, 'summary')) : '') +
          docs(x.documents, links) +
        '</div></article>';
    }).join('') + '</div>';
  }

  function renderAwards() {
    $('awardsBody').innerHTML = '<div class="rows">' + sorted(DATA.awards.items, function (x) { return x.date; }, function (x) { return x.date; }).map(function (x) {
      var i = DATA.awards.items.indexOf(x), cat = String(x.category || 'award');
      return '<article class="row" id="' + slug('awards', i) + '">' +
        dateCell(span(x.date, x.end, false), '<span class="kind">' + esc(kindWord('kind_', cat)) + '</span>', x) +
        '<div class="row-main">' +
          '<div class="row-top' + (certBeside(x) ? ' has-cert' : '') + '">' +
            '<h3>' + esc(tx(x, 'title')) + '</h3>' +
            '<p class="row-sub">' + esc(tx(x, 'issuer')) + '</p>' +
            (certBeside(x) ? '<div class="row-body">' + certificate(x) : '') +
            (x.description ? '<div class="row-text">' + prose(tx(x, 'description')) + '</div>' : '') +
            (certBeside(x) ? '</div>' : '') +
          '</div>' +
          points(x.points) + docs(x.documents, x.links) + gallery(withCertificate(x)) +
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
  // The view opens on the most recent three years (two on a tablet, one on a phone) and scrolls sideways, inside its
  // own box, to earlier ones.
  var TL = { vis: 36, cw: 0, end: true };
  function renderTimeline() {
    var host = $('timelineBody'), now = new Date(), nowIdx = now.getFullYear() * 12 + now.getMonth(), rows = [];
    // Entries need a month to sit on a monthly grid; year-only entries are left out.
    // An entry can also opt out with `hide_from_timeline: true` in its content file.
    var month = function (v) { var d = ym(v); return d && d.m ? d.y * 12 + d.m - 1 : null; };
    function add(kind, i, label, start, end, openEnded, cls, title, x, marks) {
      if (x && (x.hide_from_timeline === true || x.timeline === false)) return false;
      var A = ym(start); if (!A || !A.m) return false;
      var s = A.y * 12 + A.m - 1, B = ym(end), e = s;
      if (isPresent(end) || (openEnded && !B)) e = nowIdx;
      else if (B) e = B.y * 12 + (B.m || 12) - 1;
      marks = list(marks);
      // an award that came after the project ended stretches the project's run to it
      marks.forEach(function (m) { e = Math.max(e, m.m); });
      rows.push({ id: slug(kind, i), label: label, s: s, e: Math.max(s, e), cls: cls, marks: marks,
        title: title + ' · ' + span(start, end, openEnded).text + marks.map(function (m) { return '\n' + m.title; }).join('') });
      return true;
    }
    list(DATA.experience.items).forEach(function (x, i) { add('experience', i, tx(x, 'short') || tx(x, 'title'), x.start, x.end, true, 'research', tx(x, 'title'), x); });
    // An award linked to a project (its `project` field) is drawn on that project's run, in the award's month, instead
    // of on the awards track. One whose project is not on the timeline stays on the awards track.
    var onProject = {};
    list(DATA.projects.items).forEach(function (x, i) {
      if (!x.start) return;
      var marks = [];
      awardsOf(i).forEach(function (a) {
        var m = month(a.date); if (m == null) return;
        marks.push({ m: m, a: a, label: tx(a, 'short') || tx(a, 'title'), title: tx(a, 'title') + ' · ' + fmt(a.date) });
      });
      if (add('projects', i, tx(x, 'short') || tx(x, 'title'), x.start, x.end, false, 'project', tx(x, 'title'), x, marks)) marks.forEach(function (k) { onProject[DATA.awards.items.indexOf(k.a)] = true; });
    });
    list(DATA.awards.items).forEach(function (x, i) { if (!onProject[i]) add('awards', i, tx(x, 'short') || tx(x, 'title'), x.date, x.end, false, 'honor', tx(x, 'title'), x); });
    list(DATA.education.items).forEach(function (x, i) { add('education', i, tx(x, 'short') || tx(x, 'school'), x.start, x.end, true, 'education', tx(x, 'school'), x); });
    if (!rows.length) { host.innerHTML = ''; return; }
    var min = Math.min.apply(null, rows.map(function (r) { return r.s; }));
    var max = Math.max(nowIdx, Math.max.apply(null, rows.map(function (r) { return r.e; })));
    min = Math.floor(min / 12) * 12; max = Math.ceil((max + 1) / 12) * 12 - 1;
    var n = max - min + 1, c;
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
            '<i></i>' + list(r.marks).map(function (m) { return '<em class="aw" style="--m:' + (m.m - r.s) + '"></em>'; }).join('') +
            '<span class="rail"><b class="nm">' + esc(r.label) +
            list(r.marks).map(function (m) { return '<span class="aw-nm">' + esc(m.label) + '</span>'; }).join('') + '</b></span></a>';
        }).join('') + '</div></div>';
    }).join('');
    var CH = function (d) { return '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; };

    host.innerHTML =
      '<div class="msa" style="--cols:' + n + '"><div class="msa-view" tabindex="0" role="group" aria-label="' + esc(ui('sec_timeline')) + '"><div class="msa-grid">' +
        '<div class="msa-row head"><span class="msa-label">' +
          '<button type="button" class="msa-nav" data-d="-1" aria-label="' + esc(ui('msa_prev')) + '">' + CH('M7.5 2.5 4 6l3.5 3.5') + '</button>' +
          '<button type="button" class="msa-nav" data-d="1" aria-label="' + esc(ui('msa_next')) + '">' + CH('M4.5 2.5 8 6l-3.5 3.5') + '</button>' +
        '</span><div class="msa-lane">' + ruler + '</div></div>' +
        tracks +
      '</div></div></div>' +
      '<p class="msa-hint">' + esc(ui('msa_hint')) + '</p>';

    var box = host.querySelector('.msa'), view = box.querySelector('.msa-view');
    view.addEventListener('scroll', edges, { passive: true });
    box.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('.msa-nav'); if (!b) return;
      // The arrows stop a whole number of years back from the most recent view. A second press while the view is
      // still gliding counts from where it is heading, not from where it has got to.
      var step = 12 * TL.cw, max = view.scrollWidth - view.clientWidth, t = Date.now();
      var from = TL.to != null && t - TL.at < 700 ? TL.to : view.scrollLeft, k = (max - from) / step;
      k = +b.getAttribute('data-d') < 0 ? Math.floor(k + 0.02) + 1 : Math.ceil(k - 0.02) - 1;
      TL.to = Math.max(0, Math.min(max, max - k * step)); TL.at = t;
      clearTimeout(TL.settle); TL.settle = setTimeout(names, 760);      // once the glide is over, only what is in view counts
      if (view.scrollTo) view.scrollTo({ left: TL.to, behavior: reduced ? 'auto' : 'smooth' }); else view.scrollLeft = TL.to;
    });
    fitTimeline(true);
  }
  // Sizes the grid so that a whole number of years fits the width, then lays the names out. A name stands beside its
  // run of cells: just before it (as in an alignment) or just after it, on as few lines per track as it takes for
  // nothing to overlap. The view shows one to three years of a longer record, so beside its cells is not always in
  // view. Each name takes the side on which it shows at more of the views that the arrows stop at, and an entry whose
  // name would be missing from a view that shows a good part of it (a long entry, or a one-year view on a phone) has
  // its name on a line of its own above its cells instead, where it follows the view. `fresh` (first layout) also
  // moves the view to the most recent months, and the view stays there through later re-fits for as long as the
  // reader has not scrolled away (TL.end, kept by edges()).
  var STICK = 18;                                     // a name stands at least this far inside the view, clear of the fade at its edge
  function fitTimeline(fresh) {
    var box = $('timelineBody').querySelector('.msa'); if (!box) return;
    var view = box.querySelector('.msa-view'), n = +box.style.getPropertyValue('--cols');
    var atEnd = fresh === true || TL.end;
    // The opening view holds three years on a wide screen, two on a tablet and one on a phone.
    // The compact style is decided from the roomy measurement, then measured again, so repeated calls agree.
    var lw, W, vis, cw;
    var size = function () {
      var need = 0;
      box.style.setProperty('--lw', 'auto');
      Array.prototype.forEach.call(box.querySelectorAll('.msa-label'), function (l) { need = Math.max(need, l.scrollWidth); });
      lw = Math.ceil(need) + 2; W = view.clientWidth - lw;
      vis = Math.min(n, view.clientWidth >= 760 ? 36 : view.clientWidth >= 520 ? 24 : 12); cw = Math.max(4, Math.floor(W / vis));
    };
    box.classList.remove('tight'); size();
    if (cw < 14) { box.classList.add('tight'); size(); }
    lw = view.clientWidth - cw * vis;                 // the label column takes up the remainder, so whole cells fill the view
    var total = n * cw, pad = 6, edge = total - vis * cw, stops = [], q;
    for (q = edge; q > 0; q -= 12 * cw) stops.push(q);
    stops.push(0);                                    // where the view's left edge is at each stop of the arrows
    TL.vis = vis; TL.cw = cw; TL.total = total; TL.items = []; TL.lanes = []; TL.to = null;
    box.style.setProperty('--lw', lw + 'px'); box.style.setProperty('--cw', cw + 'px');

    Array.prototype.forEach.call(box.querySelectorAll('.msa-row:not(.head) .msa-lane'), function (lane) {
      var lines = [];                                  // per line: the [from, to] stretches already taken
      var free = function (r, a, b) { return !(lines[r] || []).some(function (t) { return a < t[1] + pad && b > t[0] - pad; }); };
      var items = Array.prototype.map.call(lane.querySelectorAll('.blk'), function (el) {
        var s = +el.style.getPropertyValue('--s'), len = +el.style.getPropertyValue('--n'), nm = el.querySelector('.nm'), rail = nm.parentNode;
        // a name longer than the view could ever show ends in an ellipsis (the whole of it stays in the tooltip)
        nm.style.maxWidth = Math.max(40, vis * cw - 2 * STICK - cw) + 'px';
        nm.classList.remove('bare');
        rail.className = 'rail a'; var wa = nm.offsetWidth;                       // its width above the cells, and beside them
        rail.className = 'rail';
        return { el: el, nm: nm, rail: rail, x0: s * cw, x1: (s + len) * cw, wa: wa, wb: nm.offsetWidth, w: 0, now: null };
      }).sort(function (a, b) { return b.x0 - a.x0; });   // the most recent entries take the first line
      // Where a name may stand: 'l' before its cells, 'r' after them, or on the line above them, 'a' from the entry's
      // first cell on or 'e' ending over its last (for a name longer than its entry).
      var place = function (it, side) {
        it.side = side; it.w = side === 'a' || side === 'e' ? it.wa : it.wb;
        it.a0 = side === 'e' ? it.x1 - it.w : it.x0; it.a1 = side === 'a' ? Math.max(it.x1, it.x0 + it.w) : it.x1;
      };
      // How a name fares there, over the stops at which some of the entry shows: nothing where the name shows, a
      // little where it does not while only a few of the entry's cells do, a lot where it does not while four or more
      // of them, or the whole entry, do. The opening view counts double.
      var fare = function (it, side) {
        var c = 0;
        place(it, side);
        if (side === 'l' ? it.x0 - it.w < 0 : side === 'r' ? it.x1 + it.w > total : it.a0 < 0 || it.a1 > total) return 1e6;
        stops.forEach(function (vL, k) {
          var seen = Math.min(it.x1, vL + vis * cw) - Math.max(it.x0, vL);
          if (seen < cw - 1) return;
          c += (k ? 1 : 2) * (nameAt(it, vL) ? 0 : seen >= Math.min(4 * cw, it.x1 - it.x0) - 1 ? 100 : 1.5);
        });
        return c;
      };
      var choose = function (it) {
        var ca = 1e6, ce = 1e6;
        it.cl = fare(it, 'l'); it.cr = fare(it, 'r'); it.up = '';
        if (Math.min(it.cl, it.cr) >= 100) { ca = fare(it, 'a'); if (it.wa > it.x1 - it.x0) ce = fare(it, 'e'); }
        if (Math.min(ca, ce) < Math.min(it.cl, it.cr)) it.up = ce < ca ? 'e' : 'a';
        return Math.min(it.cl, it.cr, ca, ce);
      };
      items.forEach(function (it) {
        // A project with an award has the award's short name after its own. Where the two together find no place
        // that shows them, the project's name stands alone (the award's month keeps its colour on the cells).
        // The same where the two together would be cut short with an ellipsis on a narrow screen.
        if (choose(it) < 100 && it.nm.scrollWidth <= it.nm.clientWidth + 1 || !it.nm.querySelector('.aw-nm')) return;
        it.nm.classList.add('bare');
        it.rail.className = 'rail a'; it.wa = it.nm.offsetWidth; it.rail.className = 'rail'; it.wb = it.nm.offsetWidth;
        choose(it);
      });
      // the entries with their names above them take their two lines first, then the others fill in around them
      var placed = [];
      items.filter(function (it) { return it.up; }).concat(items.filter(function (it) { return !it.up; })).forEach(function (it) {
        var r = 0, side = '';
        if (it.up) {
          side = it.up; place(it, side);
          while (!(free(r, it.a0, it.a1) && free(r + 1, it.x0, it.x1))) r++;
          (lines[r] = lines[r] || []).push([it.a0, it.a1]); r++;
          (lines[r] = lines[r] || []).push([it.x0, it.x1]);
        } else {
          var first = it.cr < it.cl ? 'r' : 'l', second = first === 'l' ? 'r' : 'l';
          var take = { l: [Math.max(0, it.x0 - it.wb), it.x1], r: [it.x0, Math.min(total, it.x1 + it.wb)] }, cost = { l: it.cl, r: it.cr };
          if (cost[first] < 1e6) for (;; r++) {
            if (free(r, take[first][0], take[first][1])) { side = first; break; }
            // the other side, to save a line, when the name fares nearly as well there
            if (cost[second] <= cost[first] + 2 && free(r, take[second][0], take[second][1])) { side = second; break; }
          } else for (;; r++) if (free(r, it.x0, it.x1)) break;       // a name that can stand nowhere is left out; it stays in the tooltip
          (lines[r] = lines[r] || []).push(side ? take[side] : [it.x0, it.x1]);
          if (side) place(it, side);
        }
        it.el.style.setProperty('--r', r); it.el.style.setProperty('--nw', it.wb + 'px'); it.el.style.setProperty('--ax', (side ? (it.a1 - it.a0) - (it.x1 - it.x0) : 0) + 'px');
        it.rail.className = 'rail ' + (side || 'h');
        if (side) TL.items.push(it);
        // for packLines(): the entry's line, and whether its name has the line above
        placed.push({ it: it, el: it.el, r: r, up: side === 'a' || side === 'e' });
      });
      lane.style.setProperty('--rows', Math.max(1, lines.length));
      TL.lanes.push({ lane: lane, items: placed, key: '' });
    });
    if (atEnd) { view.scrollLeft = view.scrollWidth; TL.end = true; }
    edges();
  }
  // Whether an entry's name shows while the view's left edge is at vL (both counted from the first month's cell):
  // the whole of it has to be in view, clear of the fade at the view's edges. Beside its cells it stands in one place.
  // Above them it starts over the entry's first cell and keeps to the view's left edge once that cell has gone out of
  // view, for as long as what is left of the entry is as long as the name.
  function nameAt(it, vL) {
    var cw = TL.cw, vR = vL + TL.vis * cw, e = 0.5;
    if (it.x1 <= vL + e || it.x0 >= vR - e) return '';
    if (it.side === 'l') return it.x0 - it.w >= Math.max(0, vL + STICK) - e ? 'b' : '';
    if (it.side === 'r') return it.x1 + it.w <= Math.min(TL.total, vR - STICK) + e ? 'b' : '';
    return Math.max(it.a0, vL + STICK) + it.w <= Math.min(it.a1, vR - STICK) + e ? 'b' : '';
  }
  // A track is laid out on as many lines as its busiest years need, which leaves lines empty in quieter years. Only the
  // lines with something in view are kept open; the others close up, so a track is never taller than what it shows.
  // While the arrows glide the view, what is in view at either end of the glide counts, so lines do not come and go
  // on the way.
  function packLines(vL) {
    var w = TL.vis * TL.cw, ranges = [[vL, vL + w]];
    if (TL.to != null && Date.now() - TL.at < 700) ranges.push([TL.to, TL.to + w]);
    list(TL.lanes).forEach(function (L) {
      var used = {};
      L.items.forEach(function (x) {
        // in view: some of its cells, or its name beside them where the name shows
        var cells = ranges.some(function (g) { return x.it.x1 > g[0] + 1 && x.it.x0 < g[1] - 1; });
        var beside = !x.up && x.it.rail.className.indexOf('rail h') < 0 && ranges.some(function (g) { return nameAt(x.it, g[0]); });
        if (!cells && !beside) return;
        used[x.r] = true;
        // the line above, for a name there, only where the name shows
        if (x.up && ranges.some(function (g) { return nameAt(x.it, g[0]); })) used[x.r - 1] = true;
      });
      var at = {}, k = 0, r, top = 0;
      L.items.forEach(function (x) { top = Math.max(top, x.r); });
      for (r = 0; r <= top; r++) { at[r] = k; if (used[r]) k++; }
      var key = Object.keys(used).sort().join(',');
      if (key === L.key) return;
      L.key = key;
      // An entry out of view is hidden where it is; one coming into view takes its line before it shows, so it never
      // slides in over another. Entries already in view glide to their new lines.
      var coming = [];
      L.items.forEach(function (x) {
        var inView = !!used[x.r], was = !x.el.classList.contains('away');
        if (!inView) { x.el.classList.add('away'); return; }
        if (!was) coming.push(x.el);
        x.el.style.setProperty('--r', at[x.r]);
      });
      if (coming.length) { void L.lane.offsetHeight; coming.forEach(function (el) { el.classList.remove('away'); }); }
      L.lane.style.setProperty('--rows', Math.max(1, k));
    });
  }
  // Shows and hides the names for the view as it is now.
  function names() {
    var box = $('timelineBody').querySelector('.msa'); if (!box || !TL.items) return;
    var vL = box.querySelector('.msa-view').scrollLeft;
    packLines(vL);
    TL.items.forEach(function (it) {
      var at = nameAt(it, vL);
      if (at === it.now) return;
      it.now = at; it.rail.classList.toggle('off', !at);
    });
  }
  // Whether there is more to see on either side: fades the edges and enables the arrows.
  function edges() {
    var box = $('timelineBody').querySelector('.msa'); if (!box) return;
    var view = box.querySelector('.msa-view'), maxLeft = view.scrollWidth - view.clientWidth;
    var l = view.scrollLeft > 2, r = view.scrollLeft < maxLeft - 2, nav = box.querySelectorAll('.msa-nav');
    box.classList.toggle('more-l', l); box.classList.toggle('more-r', r);
    if (nav[0]) nav[0].disabled = !l; if (nav[1]) nav[1].disabled = !r;
    TL.end = !r;
    names();
  }
  // The bar's ends fade only where there is more of the menu to scroll to.
  function barEnds() {
    var bar = $('domainMap'), max = bar.scrollWidth - bar.clientWidth;
    bar.classList.toggle('at-start', bar.scrollLeft <= 1); bar.classList.toggle('at-end', bar.scrollLeft >= max - 1);
  }
  // On narrow screens the language and theme boxes share the top line with the affiliation when both fit there; when
  // the affiliation is too long for that, or the text is set very large, the boxes keep a line to themselves above it
  // (see .ctl-row in style.css). The intro reads where the text stands, so it is laid out again when this changes.
  function fitHeroTop() {
    var hero = $('hero'), eb = $('heroAffil'), ctl = document.querySelector('.hero-ctl'), rg = document.createRange();
    rg.selectNodeContents(eb);
    var ink = rg.getBoundingClientRect(), fits = ink.width > 0 ? ink.right + 16 <= ctl.getBoundingClientRect().left : true;
    if (fits === hero.classList.contains('ctl-row')) return;
    hero.classList.toggle('ctl-row', fits);
    if (fold) fold.relayout();
  }
  function fitNav() {
    var bar = $('domainMap'), at = bar.scrollLeft;
    bar.classList.remove('scrolls');
    bar.classList.toggle('scrolls', bar.scrollWidth > bar.clientWidth + 1);
    bar.scrollLeft = at;                              // measuring it without its padding must not move it
    barEnds();
    // The bar is pulled up over the foot of the intro by exactly its own height (see .bar in style.css).
    var h = $('bar').offsetHeight;
    if (h) document.documentElement.style.setProperty('--bar-box', h + 'px');
  }

  // ───────── navigation drawn as a protein domain map ─────────
  function renderDomainMap() {
    var n = function (k) { return 2 + list(DATA[k] && DATA[k].items).length; };
    var doms = [['about', 3], ['timeline', 3], ['research', n('experience')], ['publications', n('publications')], ['projects', n('projects')], ['awards', n('awards')], ['education', n('education')], ['skills', 3]];
    // Publications has a place in the menu only once it has an entry.
    if (!list(DATA.publications && DATA.publications.items).length) doms = doms.filter(function (d) { return d[0] !== 'publications'; });
    // The two ends of the chain lead to the two ends of the page: N to the top, C to the contact details.
    $('domainMap').innerHTML = '<div class="dm-track"><a class="dm-term mono" href="#hero" aria-label="' + esc(ui('to_top')) + '">N</a><div class="dm-chain">' +
      doms.map(function (d) {
        return '<a class="dm" href="#' + d[0] + '" data-sec="' + d[0] + '" style="flex-grow:' + d[1] + '"><span class="dm-name">' + esc(ui('nav_' + d[0])) + '</span></a>';
      }).join('') + '</div><a class="dm-term mono" href="#contact" aria-label="' + esc(ui('contact')) + '">C</a></div>';
    fitNav(); spy(true);
  }

  // The section under the reading line lights its place in the menu. This is worked out from the scroll position, not
  // with an IntersectionObserver: inside a frame served from another site (a preview, an embed) an observer's margins
  // are ignored, and the highlight then drifted away from what was on screen.
  var spyAt = null;
  function drawn(el) { return !el.hidden && el.getClientRects().length > 0; }     // not hidden by the attribute, nor by a style
  function spy(again) {
    var line = window.innerHeight * 0.38, at = '';
    // A section that is not drawn, or has no place in the menu (the puzzle at the foot), leaves the one before it lit.
    Array.prototype.forEach.call(document.querySelectorAll('main .sec'), function (s) {
      if (drawn(s) && s.getBoundingClientRect().top <= line && document.querySelector('.dm[data-sec="' + s.id + '"]')) at = s.id;
    });
    if (at === spyAt && !again) return;
    spyAt = at;
    Array.prototype.forEach.call(document.querySelectorAll('.dm'), function (a) {
      var on = a.getAttribute('data-sec') === at, bar = $('domainMap');
      a.classList.toggle('active', on);
      if (on && bar.scrollWidth > bar.clientWidth) {
        if (bar.scrollTo) bar.scrollTo({ left: a.offsetLeft - 48, behavior: reduced ? 'auto' : 'smooth' }); else bar.scrollLeft = a.offsetLeft - 48;
      }
    });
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
    var els = document.querySelectorAll('.sec-head, .lead, .portrait, .facts > div, .row, .msa, .kv > div, .out-fig, .foot-inner > *');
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
  // Where the words of an entry are set flush at both sides (style.css, from 1040px), the last line of a paragraph
  // keeps its natural end. When that end falls just short of the right line, within a twelfth of the width, the
  // last line is set flush as well, so that it does not stop a few letters before the line everything else ends on.
  function fitLines() {
    var els = [].slice.call(document.querySelectorAll('.row .prose, .row .pts li')), gaps;
    els.forEach(function (el) { el.style.textAlignLast = ''; });
    gaps = els.map(function (el) {
      var cs = getComputedStyle(el), r, q, box;
      if (cs.textAlign !== 'justify' || !document.createRange) return null;
      r = document.createRange(); r.selectNodeContents(el); q = r.getClientRects(); if (!q.length) return null;
      box = el.getBoundingClientRect();
      return { gap: box.right - (parseFloat(cs.paddingRight) || 0) - q[q.length - 1].right, width: box.width };
    });
    els.forEach(function (el, i) { var g = gaps[i]; if (g && g.gap > 0.5 && g.gap <= g.width * 0.08) el.style.textAlignLast = 'justify'; });
  }
  function renderAll() {
    applyStatic(); renderHero(); fitHeroTop(); renderNote(); renderAbout(); fitAbout(); renderTimeline(); renderResearch(); renderPublications(); renderProjects();
    renderAwards(); renderEducation(); renderSkills(); renderOutside(); renderDomainMap(); Object.keys(shapes).forEach(function (f) { shapeKnown(f, shapes[f]); }); layGalleries(); learnShapes(); readFrame(); reveal(); fitLines(); awaitFonts();
  }
  // Web fonts arrive after the first layout and change every measured width. The text has just been written, so ask
  // for the fonts it needs and measure again when they are there (not every browser announces late fonts by itself).
  function refit() { fitHeroTop(); fitTimeline(); fitNav(); fitAbout(); fitLines(); keep(); }
  function awaitFonts() {
    var F = document.fonts, t, sans = '"Pretendard Variable"', mono = '"IBM Plex Mono"';
    if (!F || !F.load || !window.Promise) return;
    try {
      t = (document.body.textContent || '').slice(0, 20000);
      Promise.all([F.load('400 16px ' + sans, t), F.load('600 16px ' + sans, t), F.load('400 12px ' + mono, t), F.load('500 12px ' + mono, t)]).then(refit, function () {});
    } catch (e) {}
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

  // ───────── the note on the folded structure ─────────
  // The (i) in the line at the foot of the first screen and the note it opens say how the folded structure was made.
  // Both come from the profile, and both show only while the intro draws the fold that the structure file gave: they
  // describe that file, so they must not stand beside the drawn schematic.
  var noteTimer = 0;
  function renderNote() {
    var p = DATA.profile || {}, btn = $('noteBtn');
    var label = tx(p, 'structure_note').trim(), about = tx(p, 'structure_about').trim();
    var rows = list(p.structure_details).filter(function (r) { return r && tx(r, 'label').trim() && tx(r, 'value').trim(); });
    var show = !!(fold && fold.real && label);
    btn.hidden = !show;
    if (!show) { closeNote(true); return; }
    var plain = !about && !rows.length;                        // nothing more to say: the words alone, without the (i)
    btn.classList.toggle('plain', plain); btn.disabled = plain;
    if (plain) closeNote(true);
    $('noteLabel').textContent = label;
    $('noteTitle').textContent = ui('note_title');
    $('noteClose').setAttribute('aria-label', ui('close'));
    $('noteBody').innerHTML = about ? paras(about) : '';
    $('noteFacts').innerHTML = rows.map(function (r) { return '<div><dt class="label">' + esc(tx(r, 'label').trim()) + '</dt><dd>' + esc(tx(r, 'value').trim()) + '</dd></div>'; }).join('');
    $('noteFacts').hidden = !rows.length;
    if (!$('foldNote').hidden) placeNote();
  }
  // The note rests just above the line at the foot and may grow up to the controls at the top; beyond that it scrolls.
  function placeNote() {
    var box = $('foldNote'), host = box.parentNode, foot = document.querySelector('.hero-foot'), ctl = document.querySelector('.hero-ctl');
    var bottom = host.clientHeight - foot.offsetTop + 8, top = ctl.offsetTop + ctl.offsetHeight + 10;
    box.style.bottom = bottom + 'px';
    $('noteScroll').style.maxHeight = Math.max(96, host.clientHeight - bottom - top) + 'px';
  }
  function openNote() {
    var box = $('foldNote');
    clearTimeout(noteTimer);
    box.hidden = false; placeNote(); $('noteScroll').scrollTop = 0;
    box.getBoundingClientRect();                               // so that the opening is a transition, not a jump
    box.classList.add('open'); $('noteBtn').setAttribute('aria-expanded', 'true');
  }
  function closeNote(atOnce) {
    var box = $('foldNote');
    if (box.hidden || (!atOnce && !box.classList.contains('open'))) return;   // not there, or already on its way out
    box.classList.remove('open'); $('noteBtn').setAttribute('aria-expanded', 'false');
    clearTimeout(noteTimer);
    if (atOnce) box.hidden = true; else noteTimer = setTimeout(function () { box.hidden = true; }, 460);
  }
  function note() {
    var box = $('foldNote'), btn = $('noteBtn');
    btn.addEventListener('click', function () {
      if (btn.getAttribute('aria-expanded') === 'true') closeNote(); else { openNote(); box.focus({ preventScroll: true }); }
    });
    $('noteClose').addEventListener('click', function () { closeNote(); btn.focus({ preventScroll: true }); });
    // A press anywhere else puts the note away; the language and theme boxes are left out, so it can be read in the other language.
    document.addEventListener('pointerdown', function (ev) {
      var t = ev.target;
      if (box.hidden || !box.classList.contains('open') || box.contains(t) || btn.contains(t) || (t.closest && t.closest('[data-lang], [data-theme-toggle]'))) return;
      closeNote();
    }, true);
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' || box.hidden || !box.classList.contains('open')) return;
      var inside = box.contains(document.activeElement);
      closeNote(); if (inside) btn.focus({ preventScroll: true });
    });
    window.addEventListener('resize', function () { if (!box.hidden) placeNote(); });
  }

  // ───────── lightbox ─────────
  // A picture opened large covers the page. While it is open the page behind stays where it is, the keyboard stays
  // with the picture, and the Back button (the usual way to leave a full-screen picture on a phone) closes it rather
  // than leaving the site: opening adds one step to the browser's history, and closing takes that step back.
  function lightbox() {
    var lb = $('lightbox'), img = lb.querySelector('img'), cap = lb.querySelector('figcaption'), x = lb.querySelector('.lb-close');
    var shown = false, from = null, last = null, timer = 0, quiet = false, onStep = false, spotTop = 0, run = 0, home = '', boot = false, wide = 0, turned = 0;
    // Where the picture's own thumbnail stands on the screen, kept up to date while the picture is open (pictures
    // above may still be arriving): closing leaves the thumbnail exactly there. A phone turned on its side lays the
    // whole page out again, and the thumbnail would be left thousands of pixels away; for a moment after a turn it is
    // brought back instead to where it stood, as far as the new screen has room for that.
    function mark(ev) {
      var q, want;
      if (!(shown && from && document.contains(from))) return;
      if (ev && ev.type === 'resize' && window.innerWidth !== wide) { wide = window.innerWidth; turned = Date.now(); }
      q = from.getBoundingClientRect();
      if (Date.now() - turned > 1200) { spotTop = q.top; return; }
      want = Math.max(72, Math.min(spotTop, window.innerHeight - q.height - 16));
      if (Math.abs(q.top - want) > 1) jump(window.scrollY + q.top - want);
      spotTop = from.getBoundingClientRect().top;
    }
    function hold(on) {
      var root = document.documentElement, bar = window.innerWidth - root.clientWidth;
      root.style.overflow = on ? 'hidden' : '';
      root.style.paddingRight = on && bar > 0 ? bar + 'px' : '';     // the room a scrollbar took, so nothing shifts sideways
    }
    // no ring round what the page itself focused after a tap or a mouse click; the first key pressed brings it back
    function still(on) { quiet = on; x.classList.toggle('quiet', on); if (last) last.classList.toggle('quiet', on); }
    function open(b, soft, stepped) {      // stepped: reached with the Forward button, so the step in the history is already there
      var t = b.getAttribute('data-cap') || '', nt = b.getAttribute('data-note') || '';
      clearTimeout(timer);
      if (!shown) {
        if (last) last.classList.remove('quiet');
        shown = true; from = last = b; spotTop = b.getBoundingClientRect().top; home = location.href; wide = window.innerWidth; turned = 0; hold(true);
        if (!stepped) { try { history.scrollRestoration = 'manual'; history.pushState({ lb: 1, src: b.getAttribute('data-full') }, ''); onStep = true; } catch (e) {} }
      }
      img.src = b.getAttribute('data-full');
      cap.innerHTML = (t ? '<span class="cap-t">' + esc(t) + '</span>' : '') + (nt ? '<span class="cap-n">' + esc(nt) + '</span>' : '');
      lb.classList.remove('out'); lb.hidden = false;
      still(!!soft);
      try { x.focus({ preventScroll: true }); } catch (e) {}
    }
    function hide() {
      if (!shown) return;
      shown = false; hold(false);
      try { if (from && from.focus && document.contains(from)) from.focus({ preventScroll: true }); } catch (e) {}
      from = null;
      if (reduced) { lb.hidden = true; return; }
      lb.classList.add('out');
      clearTimeout(timer);
      timer = setTimeout(function () { lb.hidden = true; lb.classList.remove('out'); }, 260);
    }
    function close() {
      if (!shown) return;
      var stepped = false; try { stepped = !!(history.state && history.state.lb); } catch (e) {}
      mark(); hide();
      if (stepped) { try { history.back(); } catch (e) {} }
    }
    // The step back that closes a picture must leave the page where it is. With "#research" in the address a browser
    // may take that step as a move to the section again, so for a moment any such move is undone: the thumbnail is
    // held where it stood. That ends at once when the reader does anything, or takes another step through the history.
    function stay() {
      var el = last, top = spotTop, t0 = Date.now(), n = 0, id = ++run;
      (function tick() {
        var d;
        if (shown || id !== run) return;
        if (n === 1) { try { history.scrollRestoration = 'auto'; } catch (e) {} }     // the step is taken: this entry restores its place as any other again
        if (lastInput <= t0 && ++n < 45 && el && document.contains(el)) {
          d = el.getBoundingClientRect().top - top;
          if (Math.abs(d) > 1) jump(window.scrollY + d);
          requestAnimationFrame(tick);
        } else { try { history.scrollRestoration = 'auto'; } catch (e) {} }
      })();
    }
    // An address that was left with a picture open, and not by the one step back that closes it (two steps at once
    // from the Back button's list, or Back twice before the page had drawn again), is still marked as one the browser
    // must not move. When the reader comes to it again the page is put where it stood, and the mark is taken off.
    function mend(only) {              // only: only the mark is to go (the step back made as the page loads; its place is kept elsewhere)
      var el = last, t = null, id = '';
      if (only) { /* nothing to move */ }
      else if (location.href === home && el && document.contains(el)) jump(window.scrollY + el.getBoundingClientRect().top - spotTop);
      else {
        try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) {}
        t = id && id !== 'hero' ? document.getElementById(id) : null;
        if (t) follow(t, function () { return placeOf(t); }, true);
      }
      requestAnimationFrame(function () { requestAnimationFrame(function () { try { if (!shown) history.scrollRestoration = 'auto'; } catch (e) {} }); });
    }
    window.addEventListener('scroll', mark, { passive: true });
    window.addEventListener('resize', mark);
    if (window.ResizeObserver) { try { new ResizeObserver(mark).observe($('main')); } catch (e) {} }
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('.shot-btn');
      if (b) open(b, ev.detail > 0);
    });
    // on the box itself: phones on iOS do not pass a tap on a plain area up to the document
    lb.addEventListener('click', function (ev) { if (ev.target === lb || (ev.target.closest && ev.target.closest('.lb-close'))) close(); });
    window.addEventListener('popstate', function (ev) {
      var was = onStep, st = ev.state, b = null, sr = ''; onStep = !!(st && st.lb);
      run++;                             // any step through the history ends the holding still that followed an earlier one
      if (!onStep) {
        hide();
        try { sr = history.scrollRestoration; } catch (e) {}
        if (was && location.href === home) stay();          // the one step back that closes a picture
        else if (sr === 'manual') mend(boot);
        boot = false;
        return;
      }
      if (shown) return;
      // Forward after a picture was closed shows it again; after a reload, or a visit elsewhere, the step names its picture
      if (last && document.contains(last)) b = last;
      else if (st.src) [].some.call(document.querySelectorAll('.shot-btn'), function (k) { if (k.getAttribute('data-full') === st.src) b = k; return !!b; });
      if (b) open(b, true, true);
      else { try { history.back(); } catch (e) {} }                      // nothing to show: not a step to stop on
    });
    document.addEventListener('keydown', function (ev) {
      if (quiet) still(false);
      // a key held down must not close what it has just opened, and open it again
      if (ev.repeat && ev.key === 'Enter' && (shown || (ev.target.closest && ev.target.closest('.shot-btn')))) { ev.preventDefault(); return; }
      if (!shown) return;
      if (ev.key === 'Escape') close();
      else if (ev.key === 'Tab') { ev.preventDefault(); try { x.focus({ preventScroll: true }); } catch (e) {} }
    });
    // The box stops a finger from scrolling the page behind it. Once the reader has pinched in to read small print,
    // one finger has to move the enlarged view again.
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { lb.style.touchAction = window.visualViewport.scale > 1.01 ? 'pan-x pan-y pinch-zoom' : ''; });
    // a step left over from a picture that was open when the page was reloaded: go back off it, so that the next Back
    // leaves the page as the reader expects
    try {
      if (history.state && history.state.lb) {
        boot = true; history.back();
        setTimeout(function () { try { if (!shown) history.scrollRestoration = 'auto'; } catch (e) {} }, 1200);
      }
    } catch (e) {}
  }

  // ───────── keeping a place ─────────
  // The sections are filled in only once the content files have come, so the browser's own move to "#awards", or back
  // to where the reader was before a reload, is made on an empty page and misses. Both are made again here when the
  // page is drawn. And for a few seconds after any jump the fonts and picture shapes still arriving can move the
  // target away; the jump is then put right. That is done only as far as the target itself has moved: a page that
  // stands further off than that has been moved by the reader (Back, a tap on the status bar, find in page), and
  // is left alone.
  var pin = null, lastInput = 0, again = 0;
  function topOf(el) { var y = 0; while (el) { y += el.offsetTop; el = el.offsetParent; } return y; }
  function placeOf(el) {         // where the page stands when a link to `el` has been followed
    var pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0, mar = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    return topOf(el) - pad - mar;
  }
  function keep() {
    if (!pin) return;
    if (Date.now() - pin.at > 9000 || !document.contains(pin.el)) { pin = null; return; }
    // How far the target, or the end of the page, has moved of late: every move there and back is counted, not only
    // what is left of them. Text that closes up as a font lands and pictures that then open it again can leave the
    // page a long way off although the target is nearly where it was (the browser holds the page steady through one
    // of the two and not the other, or stops it at the page's end). "Of late" is since the page was last looked at
    // here, and the moment before that as well: the page may pass through a shape that is never seen here.
    var y = spot(pin), h = document.documentElement.scrollHeight, now = Date.now(), d = Math.max(Math.abs(y - pin.y), Math.abs(h - pin.h)), gap, ended;
    pin.moves = pin.moves.filter(function (m) { return m[0] > Math.min(pin.seen, now - 800); });
    if (d > 0.5) pin.moves.push([now, d]);
    pin.y = y; pin.h = h;
    // An eased jump (a link followed) has yet to start, or is still on its way: it is left to finish. A jump made at
    // once (arriving at an address, a reload) is put right at once; the page moving then is the browser holding it
    // steady, not the jump.
    if (pin.eased && (Date.now() - pin.at < 250 || Date.now() - lastScroll < 160)) {
      clearTimeout(again); again = setTimeout(keep, 200);
      return;
    }
    gap = Math.abs(window.scrollY - y);
    pin.seen = now;
    // Near the end of the page and a little short of the target, while the page is still settling (things have moved
    // of late, or it was loading a moment ago): the page was stopped by its end while it was shorter for a moment (a
    // font landing, the puzzle measuring itself just after), often between two looks from here, so that the moves seen
    // above do not account for it, or nothing is seen to have moved at all. It is put right however little or much it
    // is short. Once the page has come to rest this no longer holds, and a move is the reader's again.
    ended = (settling() || pin.moves.length > 0) && y - window.scrollY > 1 && y - window.scrollY <= 200 && y >= h - window.innerHeight - 200;
    // further off than all that moving accounts for: the reader's doing
    if (!ended && gap > pin.moves.reduce(function (sum, m) { return sum + m[1]; }, 0) + 20) { pin = null; return; }
    if (gap > 20 || ended) jump(y);
  }
  // the page itself, or a font for it, is still on its way, or was a moment ago
  var busyAt = 0;
  function settling() {
    if (document.readyState !== 'complete' || (document.fonts && document.fonts.status === 'loading')) busyAt = Date.now();
    return Date.now() - busyAt < 1500;
  }
  // A batch of fonts has landed: everything is measured again, and the place is looked at twice more, when what follows
  // a landing (pictures opening, the puzzle measuring itself) has happened.
  function landed() { busyAt = Date.now(); refit(); setTimeout(soon, 150); setTimeout(soon, 600); }
  // A look by the clock, but not while the page is on its way somewhere: that is a move of the reader's that no input
  // announced (a tap on the status bar, find in page), and a look would take its first steps for the page's own
  // shifting and undo them. The next look finds it far off and lets it be.
  function soon() {
    var p = pin, s, y;
    if (!p) return;
    s = window.scrollY; y = spot(p);
    requestAnimationFrame(function () {
      var ds = window.scrollY - s;
      if (pin === p && !(Math.abs(ds) > 2 && Math.abs(ds - (spot(p) - y)) > 2)) keep();    // still, or moving only as the target does
    });
  }
  function spot(p) { return Math.max(0, Math.min(p.place(), document.documentElement.scrollHeight - window.innerHeight)); }
  function follow(el, place, now) {
    var p = pin = { el: el, place: place, at: Date.now(), eased: !now, moves: [], seen: Date.now(), h: document.documentElement.scrollHeight };
    p.y = spot(p);                 // where the browser's own move, or the one made here, is about to leave the page
    if (now) jump(p.y);
    // (a place gone to at once is not looked at while the page is on its way somewhere else: see soon())
    [300, 800, 1500, 2500, 4000, 6000, 8500].forEach(function (ms) { setTimeout(function () { if (pin === p) (now ? soon : keep)(); }, ms); });
  }
  // (touchmove as well: a finger may have come down before the page was drawn, and its touchstart before the keeping began)
  ['wheel', 'touchstart', 'touchmove', 'keydown', 'mousedown'].forEach(function (t) { window.addEventListener(t, function () { lastInput = Date.now(); pin = null; }, { passive: true }); });
  // a reader who has moved the page while the content was still on its way is not taken anywhere when it comes
  var arrived = false, movedEarly = false;
  window.addEventListener('scroll', function () { if (!arrived && lastInput) movedEarly = true; }, { passive: true });
  if (window.ResizeObserver) { try { new ResizeObserver(function () { fitLines(); keep(); }).observe($('main')); } catch (e) {} }
  // Back or Forward to another address: the page goes where the browser takes it
  function unpin() { var id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) {} if (pin && pin.el.id !== id) pin = null; }
  window.addEventListener('popstate', unpin);
  window.addEventListener('hashchange', unpin);
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[href^="#"]'), el = null;
    if (!a || ev.defaultPrevented || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;     // with a key held the link opens elsewhere
    try { el = document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))); } catch (e) {}
    if (el) follow(el, function () { return placeOf(el); });
  });
  // Kept when the page is left and also whenever it goes out of sight: a phone may drop a hidden tab without a word.
  function savePlace() {
    try {
      var c = document.querySelectorAll('#main .sec, #main .row[id], #contact'), at = null, i;
      for (i = 0; i < c.length; i++) if (drawn(c[i]) && c[i].id && c[i].getBoundingClientRect().top <= 96) at = c[i];
      sessionStorage.setItem('place', JSON.stringify(at ? { id: at.id, d: Math.round(topOf(at) - window.scrollY) } : { y: Math.round(window.scrollY) }));
    } catch (e) {}
  }
  window.addEventListener('pagehide', savePlace);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') savePlace(); });
  function arrive() {
    var nav = null, saved = null, id = '', el, kind = '';
    arrived = true;
    if (movedEarly) return;
    try { nav = performance.getEntriesByType('navigation')[0]; } catch (e) {}
    kind = nav ? nav.type : '';
    if (!kind) { try { kind = ['navigate', 'reload', 'back_forward'][performance.navigation.type] || ''; } catch (e) {} }     // browsers from before 2021
    try { saved = JSON.parse(sessionStorage.getItem('place') || 'null'); } catch (e) {}
    if ((kind === 'reload' || kind === 'back_forward') && saved) {
      el = saved.id ? document.getElementById(String(saved.id)) : null;
      if (el && isFinite(saved.d)) follow(el, function () { return topOf(el) - saved.d; }, true);
      else if (saved.y > 0) jump(saved.y);
      return;
    }
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) {}
    el = id && id !== 'hero' ? document.getElementById(id) : null;
    if (el) follow(el, function () { return placeOf(el); }, true);
  }

  // ───────── start ─────────
  // A content file as read, with the slips of a hand edit put right so that one of them cannot blank the page: an
  // empty line in a list is dropped, a bullet or a photo written as plain text is taken as its text or its file,
  // and a kind written with a capital is read as the kind it means.
  function tidy(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return {};
    ['items', 'skills', 'languages', 'credentials'].forEach(function (k) {
      if (!Array.isArray(d[k])) return;
      d[k] = d[k].filter(function (x) { return x && typeof x === 'object' && !Array.isArray(x); });
      d[k].forEach(function (x) {
        var full = function (v) { return v != null && (typeof v !== 'string' || v.trim() !== ''); };
        // a list written as one plain line is a list of one
        ['points', 'details', 'images', 'tags', 'tags_ko', 'items', 'items_ko'].forEach(function (p) { if (typeof x[p] === 'string' || typeof x[p] === 'number') x[p] = [x[p]]; });
        ['points', 'details'].forEach(function (p) {
          if (Array.isArray(x[p])) x[p] = x[p].filter(full).map(function (v) { return typeof v === 'object' ? v : { text: String(v) }; });
        });
        ['images', 'documents', 'links', 'tags', 'tags_ko', 'items', 'items_ko'].forEach(function (p) { if (Array.isArray(x[p])) x[p] = x[p].filter(full); });
        if (Array.isArray(x.images)) x.images = x.images.map(function (v) { return typeof v === 'object' ? v : { src: String(v) }; });
        ['category', 'kind'].forEach(function (p) { if (typeof x[p] === 'string' && window.I18N.en[(p === 'kind' ? 'pub_' : 'kind_') + x[p].trim().toLowerCase()]) x[p] = x[p].trim().toLowerCase(); });
      });
    });
    return d;
  }
  function start() {
    try { lang = localStorage.getItem('lang') || ''; } catch (e) { lang = ''; }
    if (lang !== 'en' && lang !== 'ko') lang = /^ko/i.test(navigator.language || '') ? 'ko' : 'en';

    // The structure file for the intro, when the profile names one. Without it, or when it cannot be read, or when
    // it is slow to come, the intro draws its own fold: the page does not wait long for a decoration. It is asked
    // for as soon as the profile is read, alongside the other content files.
    var structure = '';
    function structureFile() {
      var file = DATA.profile.structure;
      file = typeof file === 'string' ? file.trim() : '';
      if (!file) return '';
      var stop = window.AbortController ? new AbortController() : null, timer;
      var late = new Promise(function (done) { timer = setTimeout(function () { if (stop) stop.abort(); done(''); }, 4000); });
      var got;
      try {
        got = fetch(src(file), { cache: 'no-cache', signal: stop ? stop.signal : undefined })
          .then(function (r) { return r.ok ? r.text() : ''; })
          .catch(function () { return ''; });
      } catch (err) { got = ''; }
      return Promise.race([got, late]).then(function (t) { clearTimeout(timer); return t; });
    }

    Promise.all(FILES.map(function (f) {
      return fetch('content/' + f + '.yml', { cache: 'no-cache' }).then(function (r) {
        if (!r.ok && OPTIONAL[f]) return '';
        if (!r.ok) throw new Error('content/' + f + '.yml — HTTP ' + r.status);
        return r.text();
      }).then(function (t) {
        if (!window.jsyaml) throw new Error('assets/js-yaml.min.js did not load. Please reload the page.');
        if (!window.I18N) throw new Error('assets/i18n.js did not load. Please reload the page.');
        try { DATA[f] = tidy(window.jsyaml.load(t)); }
        catch (err) { throw new Error('content/' + f + '.yml — ' + (err.reason || err.message) + (err.mark ? ' (line ' + (err.mark.line + 1) + ')' : '')); }
        if (f === 'profile') structure = structureFile();
      });
    })).then(function () {
      return structure;
    }).then(function (structure) {
      renderAll();
      var seq = DATA.profile.sequence;
      if (typeof seq === 'string') seq = [{ residues: seq }];
      fold = window.Fold.init({
        canvas: $('fold'), hero: $('hero'), tip: $('tip'), structure: structure,
        parts: list(seq).filter(Boolean).map(function (p) { return { residues: p.residues, label: function () { return tx(p, 'label'); }, named: !!(String(p.label || '').trim() || String(p.label_ko || '').trim()) }; }),
        getLang: function () { return lang; },
        // What the figure must keep clear of, measured rather than assumed: the language and theme boxes at the top
        // right, and at the foot the "sequence — structure" line with the navigation bar resting under it.
        clear: function () {
          var ctl = document.querySelector('.hero-ctl'), foot = document.querySelector('.hero-foot'), box = foot.offsetParent;
          return { top: ctl.offsetTop + ctl.offsetHeight + 4, bottom: box ? box.clientHeight - foot.offsetTop + 2 : 0 };
        },
        onProgress: function (e, drawn) {
          var folded = e > 0.92 && drawn;                      // the folded figure is there to be turned and asked about
          $('stageBar').style.width = (e * 100) + '%';
          $('stageA').classList.toggle('on', e < 0.5);
          $('stageB').classList.toggle('on', e >= 0.5);
          $('hintScroll').style.opacity = e < 0.06 ? 1 : 0;
          $('hintFold').style.opacity = folded ? 1 : 0;
          $('hintFold').classList.toggle('on', folded);
          if (e < 0.9 || !drawn) closeNote();
          $('fold').style.cursor = e > 0.5 ? 'grab' : 'default';
        },
      });
      renderNote();
      document.body.classList.add('ready');
      arrive();
      // Only now are links followed with an eased scroll (style.css, html.eased). Until here the browser's own move
      // on a reload, back to where it remembers the page, was made at once: an eased one would still be on its way,
      // on a page that was shorter, and would carry the page off again after the jump just made.
      document.documentElement.classList.add('eased');
    }).catch(function (err) {
      // A typo in a content file should say where it is, not leave a blank page.
      var box = $('loadError'); box.hidden = false;
      box.textContent = 'Content could not be loaded: ' + err.message;
    });

    // Language and theme controls: handled wherever they are in the page.
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-lang], [data-theme-toggle]'); if (!b) return;
      var l = b.getAttribute('data-lang');
      if (l) { if (l !== lang && DATA.profile) swap(function () { setLang(l); }); return; }
      var t = currentTheme() === 'dark' ? 'light' : 'dark'; swap(function () { setTheme(t); });
    });
    window.addEventListener('scroll', readFrame, { passive: true });
    window.addEventListener('scroll', function () { spy(); }, { passive: true });
    window.addEventListener('resize', function () { spy(); });
    $('domainMap').addEventListener('scroll', barEnds, { passive: true });
    window.addEventListener('resize', function () { fitHeroTop(); fitTimeline(); fitNav(); fitAbout(); fitLines(); });
    // Web fonts arrive after the first layout and change every measured width, so measure again each time a batch lands.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(landed);
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', landed);
    lightbox(); note();
  }
  start();
})();
