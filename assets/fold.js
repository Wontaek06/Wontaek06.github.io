// Intro animation: a one-letter amino acid sequence that folds into a
// three-helix bundle as the visitor scrolls. Drawn as a smooth backbone tube
// with a two-tone N→C gradient, in the manner of a structure figure.
// Plain 2D canvas, no libraries.
(function () {
  // letter: [three-letter code, English name, Korean name]
  var AA = {
    A: ['Ala', 'Alanine', '알라닌'], R: ['Arg', 'Arginine', '아르지닌'], N: ['Asn', 'Asparagine', '아스파라진'],
    D: ['Asp', 'Aspartate', '아스파르트산'], C: ['Cys', 'Cysteine', '시스테인'], Q: ['Gln', 'Glutamine', '글루타민'],
    E: ['Glu', 'Glutamate', '글루탐산'], G: ['Gly', 'Glycine', '글라이신'], H: ['His', 'Histidine', '히스티딘'],
    I: ['Ile', 'Isoleucine', '아이소류신'], L: ['Leu', 'Leucine', '류신'], K: ['Lys', 'Lysine', '라이신'],
    M: ['Met', 'Methionine', '메싸이오닌'], F: ['Phe', 'Phenylalanine', '페닐알라닌'], P: ['Pro', 'Proline', '프롤린'],
    S: ['Ser', 'Serine', '세린'], T: ['Thr', 'Threonine', '트레오닌'], W: ['Trp', 'Tryptophan', '트립토판'],
    Y: ['Tyr', 'Tyrosine', '타이로신'], V: ['Val', 'Valine', '발린'], O: ['Pyl', 'Pyrrolysine', '피롤라이신'],
    U: ['Sec', 'Selenocysteine', '셀레노시스테인'],
  };

  function normalize(pts) {
    var c = [0, 0, 0], i, m = 0;
    for (i = 0; i < pts.length; i++) { c[0] += pts[i][0]; c[1] += pts[i][1]; c[2] += pts[i][2]; }
    c = c.map(function (v) { return v / pts.length; });
    for (i = 0; i < pts.length; i++) {
      pts[i] = [pts[i][0] - c[0], pts[i][1] - c[1], pts[i][2] - c[2]];
      m = Math.max(m, Math.hypot(pts[i][0], pts[i][1], pts[i][2]));
    }
    return pts.map(function (p) { return [p[0] / m, p[1] / m, p[2] / m]; });
  }

  // Idealised alpha-helix geometry: 100° per residue, 1.5 Å rise, 2.3 Å radius.
  function buildFold(N) {
    var pts = [], i, k, a;
    var hr = 2.3, rise = 1.5, step = 100 * Math.PI / 180;
    if (N < 14) {
      for (i = 0; i < N; i++) { a = i * step; pts.push([hr * Math.cos(a), (i - (N - 1) / 2) * rise, hr * Math.sin(a)]); }
      return normalize(pts);
    }
    var nh = 3, loop = 3, base = Math.floor((N - loop * (nh - 1)) / nh);
    var lens = [base, base, N - loop * (nh - 1) - 2 * base], R = 5.4, helices = [];
    for (k = 0; k < nh; k++) {
      var th = 2 * Math.PI * k / nh, cx = R * Math.cos(th), cz = R * Math.sin(th);
      var dir = k % 2 === 0 ? 1 : -1, len = lens[k], y0 = -dir * (len - 1) * rise / 2, h = [];
      for (i = 0; i < len; i++) { a = i * step + k * 1.1; h.push([cx + hr * Math.cos(a), y0 + dir * i * rise, cz + hr * Math.sin(a)]); }
      helices.push({ pts: h, dir: dir });
    }
    for (k = 0; k < nh; k++) {
      pts = pts.concat(helices[k].pts);
      if (k < nh - 1) {
        var p = helices[k].pts[helices[k].pts.length - 1], q = helices[k + 1].pts[0], bulge = helices[k].dir * 3.6;
        for (i = 1; i <= loop; i++) {
          var u = i / (loop + 1);
          pts.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u + bulge * Math.sin(Math.PI * u), p[2] + (q[2] - p[2]) * u]);
        }
      }
    }
    return normalize(pts);
  }

  function rgb(s) {
    s = String(s).trim();
    var m = /^#([0-9a-f]{6})$/i.exec(s);
    if (m) { var n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
    m = /(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(s);
    return m ? [+m[1], +m[2], +m[3]] : [128, 128, 128];
  }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function css(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }
  // Catmull-Rom interpolation of one coordinate.
  function cr(a, b, c, d, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  }

  // Critically damped smoothing: no overshoot and no sudden starts. Returns [value, velocity].
  function damp(cur, tgt, vel, smooth, dt) {
    var om = 2 / smooth, x = om * dt, ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    var ch = cur - tgt, tmp = (vel + om * ch) * dt;
    return [tgt + (ch + tmp) * ex, (vel - om * tmp) * ex];
  }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function soft(x) { return x * x * x * (x * (x * 6 - 15) + 10); }   // eases in and out with zero acceleration at both ends

  function init(opts) {
    var canvas = opts.canvas, hero = opts.hero, tip = opts.tip;
    // parts: [{ residues: 'WONTAEKOH', label: function () { return 'Name'; } }, …]
    var seq = [], parts = [];
    (opts.parts || []).forEach(function (p) {
      var r = String(p.residues || '').toUpperCase().split('').filter(function (c) { return AA[c]; });
      if (!r.length) return;
      parts.push({ start: seq.length, len: r.length, label: p.label });
      seq = seq.concat(r);
    });
    if (!seq.length) { seq = 'PROTEIN'.split(''); parts = []; }
    var N = seq.length, folded = buildFold(N), SUB = 7;
    var STAGGER = 0.55;   // how far the C-terminus lags behind the N-terminus while folding
    var ctx = canvas.getContext('2d');
    var W = 0, H = 0, dpr = 1, unf = [], spacing = 30;
    var target = 0, e = 0, ev = 0, t0 = performance.now(), visible = true;
    var rotY = 0.6, rotX = -0.3, toY = 0.6, toX = -0.3, vY = 0, vX = 0, flick = 0;
    var dragging = false, lastX = 0, lastY = 0, lastMove = 0, pointer = null;
    var P = [], col = null, colTo = {}, spin = 0, spinSpeed = 0, lastT = 0, hov = [];
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (var h0 = 0; h0 < N; h0++) hov.push(0);

    var TONES = ['a', 'm', 'b', 'hi', 'bg', 'muted', 'rule'];
    function readColors() {
      var cs = getComputedStyle(document.documentElement);
      colTo.a = rgb(cs.getPropertyValue('--chain-a')); colTo.m = rgb(cs.getPropertyValue('--chain-m')); colTo.b = rgb(cs.getPropertyValue('--chain-b'));
      colTo.hi = rgb(cs.getPropertyValue('--chain-hi'));
      colTo.bg = rgb(cs.getPropertyValue('--bg'));
      colTo.muted = rgb(cs.getPropertyValue('--muted')); colTo.rule = rgb(cs.getPropertyValue('--line-strong'));
      if (!col) { col = {}; TONES.forEach(function (n) { col[n] = colTo[n].slice(); }); }
    }

    function resize() {
      var r = canvas.getBoundingClientRect();
      W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      var span = Math.min(W * 0.86, 1180);
      spacing = Math.max(24, Math.min(40, span / N));
      var perRow = Math.max(1, Math.min(N, Math.floor(span / spacing)));
      var rows = Math.ceil(N / perRow), gap = spacing * 2.2;
      unf = [];
      for (var i = 0; i < N; i++) {
        var row = Math.floor(i / perRow), c = i % perRow;
        if (row % 2) c = perRow - 1 - c;
        unf.push([(c - (perRow - 1) / 2) * spacing, (row - (rows - 1) / 2) * gap, row]);
      }
    }

    function progress() {
      var r = hero.getBoundingClientRect(), span = r.height - window.innerHeight;
      target = span > 0 ? Math.max(0, Math.min(1, -r.top / span)) : 1;
    }

    function frame(now) {
      if (!visible) { lastT = (now - t0) / 1000; requestAnimationFrame(frame); return; }
      var time = (now - t0) / 1000, dt = Math.max(0.001, Math.min(0.05, time - lastT)); lastT = time;
      var i, j, d;

      // Scroll position → fold progress, eased so that a wheel notch never jolts the structure.
      if (reduced) { e = target; ev = 0; }
      else { d = damp(e, target, ev, 0.5, dt); e = d[0]; ev = d[1]; if (Math.abs(target - e) < 0.0002 && Math.abs(ev) < 0.0005) { e = target; ev = 0; } }
      // Rotation follows the pointer with a little weight, then settles back into a slow turn.
      if (!dragging && Math.abs(flick) > 0.001) { toY += flick * dt; flick *= Math.exp(-dt / 0.45); }
      d = damp(rotY, toY, vY, 0.16, dt); rotY = d[0]; vY = d[1];
      d = damp(rotX, toX, vX, 0.16, dt); rotX = d[0]; vX = d[1];
      spinSpeed += ((reduced || dragging ? 0 : 0.1) - spinSpeed) * (1 - Math.exp(-dt / 0.9));
      spin += spinSpeed * dt;
      // Theme changes cross-fade instead of snapping.
      var cf = 1 - Math.exp(-dt / 0.16);
      TONES.forEach(function (n) { col[n] = mix(col[n], colTo[n], cf); });

      var k = soft(e), wide = W >= 900;
      var fx = wide ? W * 0.72 : W * 0.5, fy = wide ? H * 0.52 : H * 0.68;
      var scale = wide ? Math.min(W * 0.235, H * 0.39) : Math.min(W * 0.42, H * 0.2);
      var ux = W * 0.5, uy = wide ? H * 0.74 : H * 0.7;
      var ry = rotY + spin, cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rotX), sx = Math.sin(rotX);
      var intro = !reduced && time < 2.6;
      P.length = 0;
      for (i = 0; i < N; i++) {
        var p = folded[i], u0 = N > 1 ? i / (N - 1) : 0;
        // The chain folds from the N-terminus onward rather than all at once.
        var ki = soft(clamp01(e * (1 + STAGGER) - STAGGER * u0));
        var x1 = p[0] * cy + p[2] * sy, z1 = -p[0] * sy + p[2] * cy;
        var y2 = p[1] * cx - z1 * sx, z2 = p[1] * sx + z1 * cx;
        var persp = 1 / (1 - 0.22 * z2);
        var wob = reduced ? 0 : Math.sin(time * 0.75 + i * 0.42) * spacing * 0.055 * (1 - ki);
        var ap = intro ? clamp01((time - 0.25 - i * 0.024) / 0.9) : 1;   // letters arrive one after another on load
        ap = 1 - Math.pow(1 - ap, 3);
        hov[i] += ((pointer === i ? 1 : 0) - hov[i]) * (1 - Math.exp(-dt / 0.09));
        P.push({
          x: (ux + unf[i][0]) * (1 - ki) + (fx + x1 * scale * persp) * ki,
          y: (uy + unf[i][1] + wob + (1 - ap) * 9) * (1 - ki) + (fy + y2 * scale * persp) * ki,
          z: z2 * ki, k: ki, ap: ap,
          w: 1.25 * (1 - ki) + scale * 0.066 * persp * ki,             // tube width
          r: spacing * 0.36 * (1 - ki) + scale * 0.033 * persp * ki,   // residue marker radius (half the tube when folded)
        });
      }

      // Everything is depth-sorted: tube pieces and residue markers together.
      var items = [], segs = [];
      for (i = 0; i < N - 1; i++) {
        var a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], dd = P[Math.min(N - 1, i + 2)];
        var px = b.x, py = b.y, pz = b.z, pw = b.w;
        for (j = 1; j <= SUB; j++) {
          var t = j / SUB;
          var qx = cr(a.x, b.x, c.x, dd.x, t), qy = cr(a.y, b.y, c.y, dd.y, t), qz = b.z + (c.z - b.z) * t, qw = b.w + (c.w - b.w) * t;
          var sg = { s: 1, g: segs.length, x0: px, y0: py, x1: qx, y1: qy, w: (pw + qw) / 2, z: (pz + qz) / 2,
            u: (i + t - 0.5 / SUB) / (N - 1), k: b.k + (c.k - b.k) * (t - 0.5 / SUB), ap: Math.min(b.ap, c.ap), done: false };
          segs.push(sg); items.push(sg);
          px = qx; py = qy; pz = qz; pw = qw;
        }
      }
      for (i = 0; i < N; i++) items.push({ s: 0, i: i, z: P[i].z + 0.03, u: i / Math.max(1, N - 1) });
      items.sort(function (m, n) { return m.z - n.z; });

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

      // Annotation track under the unfolded sequence: what each stretch of letters spells.
      var fade = Math.pow(1 - clamp01(e / 0.22), 2) * (intro ? clamp01((time - 1.1) / 1.1) : 1);
      if (fade > 0.01) {
        ctx.globalAlpha = fade; ctx.lineWidth = 1; ctx.strokeStyle = css(col.rule); ctx.fillStyle = css(col.muted);
        ctx.font = '400 10.5px "IBM Plex Mono", ui-monospace, monospace';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '1.2px';
        var r0 = spacing * 0.36;
        parts.forEach(function (pt) {
          var text = pt.label ? String(pt.label() || '') : '';
          if (!text) return;
          var runs = {}, order = [];
          for (var q = pt.start; q < pt.start + pt.len; q++) {
            var rw = unf[q][2];
            if (!runs[rw]) { runs[rw] = { a: unf[q][0], b: unf[q][0], y: unf[q][1], n: 0 }; order.push(rw); }
            runs[rw].a = Math.min(runs[rw].a, unf[q][0]); runs[rw].b = Math.max(runs[rw].b, unf[q][0]); runs[rw].n++;
          }
          // A word that wraps onto two rows is bracketed on its longer stretch; a stray letter or two is left bare.
          var best = null;
          order.forEach(function (rw) { if (!best || runs[rw].n > best.n) best = runs[rw]; });
          order.forEach(function (rw) {
            var g = runs[rw]; if (g !== best && g.n < 3) return;
            var y = Math.round(uy + g.y + r0 + 11) + 0.5, x0 = ux + g.a - r0, x1 = ux + g.b + r0;
            ctx.beginPath(); ctx.moveTo(x0, y - 4); ctx.lineTo(x0, y); ctx.lineTo(x1, y); ctx.lineTo(x1, y - 4); ctx.stroke();
            if (g === best) ctx.fillText(text.toUpperCase(), (x0 + x1) / 2, y + 13);
          });
        });
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        ctx.globalAlpha = 1;
      }

      var bg = css(col.bg), HEAL = 4;
      function toneAt(u, z, kk) {
        var base = u < 0.5 ? mix(col.a, col.m, u * 2) : mix(col.m, col.b, (u - 0.5) * 2);
        var fog = kk * 0.6 * (1 - (z + 1) / 2);                   // the far side recedes into the page
        return mix(base, col.bg, Math.max(0, Math.min(0.8, fog)));
      }
      function core(g) {                                          // the coloured body of one tube piece
        var c = toneAt(g.u, g.z, g.k), dx = g.x1 - g.x0, dy = g.y1 - g.y0, len = Math.hypot(dx, dy) || 1;
        ctx.lineCap = 'round'; ctx.lineWidth = g.w;
        if (g.k > 0.03 && g.w > 3) {
          // Shade across the width as if lit from the upper left, so it reads as a round tube.
          var nx = -dy / len, ny = dx / len, d = nx * -0.6 + ny * -0.8;
          if (d < 0) { nx = -nx; ny = -ny; d = -d; }
          var mx = (g.x0 + g.x1) / 2, my = (g.y0 + g.y1) / 2, h = g.w / 2, amt = d * g.k;
          var gr = ctx.createLinearGradient(mx - nx * h, my - ny * h, mx + nx * h, my + ny * h);
          gr.addColorStop(0, css(mix(c, col.bg, 0.42 * amt)));
          gr.addColorStop(0.55, css(c));
          gr.addColorStop(1, css(mix(c, col.hi, 0.4 * amt)));
          ctx.strokeStyle = gr;
        } else ctx.strokeStyle = css(c);
        ctx.beginPath(); ctx.moveTo(g.x0, g.y0); ctx.lineTo(g.x1, g.y1); ctx.stroke();
      }
      for (j = 0; j < items.length; j++) {
        var it = items[j];
        if (it.s) {
          if (it.ap < 0.01) continue;
          ctx.globalAlpha = it.ap;
          // A page-coloured edge separates this piece from whatever lies behind it. Round ends keep that
          // edge unbroken around bends…
          ctx.lineCap = 'round'; ctx.strokeStyle = bg; ctx.lineWidth = it.w + (1 + 1.4 * it.k) * 2;
          ctx.beginPath(); ctx.moveTo(it.x0, it.y0); ctx.lineTo(it.x1, it.y1); ctx.stroke();
          // …but it must not nick the chain's own neighbours, so those that are already drawn are repainted.
          for (var q = HEAL; q >= 1; q--) {
            if (it.g - q >= 0 && segs[it.g - q].done && Math.floor((it.g - q) / SUB) >= Math.floor(it.g / SUB) - 1) core(segs[it.g - q]);
            if (it.g + q < segs.length && segs[it.g + q].done && Math.floor((it.g + q) / SUB) <= Math.floor(it.g / SUB) + 1) core(segs[it.g + q]);
          }
          core(it); it.done = true;
          ctx.globalAlpha = 1;
        } else {
          // Residue markers carry the letters while unfolded and melt into the tube as it folds.
          var s = P[it.i], hv = hov[it.i], show = Math.pow(1 - s.k, 2.4);   // letters let go early, so the chain in transit stays clean
          if ((show < 0.02 && hv < 0.02) || s.ap < 0.01) continue;
          var rr = s.r + (Math.max(s.r, 11) - s.r) * hv, tone = css(toneAt(it.u, s.z, s.k));
          var vis = s.ap * Math.max(hv, Math.min(1, show * 2.2));   // the marker itself dissolves into the tube
          ctx.globalAlpha = vis;
          ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(s.x, s.y, rr + (1 + 1.4 * s.k) * show + 2 * hv, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = tone; ctx.beginPath(); ctx.arc(s.x, s.y, rr, 0, Math.PI * 2); ctx.fill();
          if (rr > 7) {
            ctx.globalAlpha = vis * Math.max(hv, Math.min(1, show * 1.6));
            ctx.fillStyle = bg;
            ctx.font = '500 ' + Math.round(rr * 1.02) + 'px "IBM Plex Mono", ui-monospace, monospace';
            ctx.fillText(seq[it.i], s.x, s.y + rr * 0.05);
          }
          ctx.globalAlpha = 1;
        }
      }
      if (opts.onProgress) opts.onProgress(e);
      requestAnimationFrame(frame);
    }

    function pick(ev2) {
      var r = canvas.getBoundingClientRect(), x = ev2.clientX - r.left, y = ev2.clientY - r.top, best = null, bz = -9;
      for (var i = 0; i < P.length; i++) {
        if (Math.hypot(P[i].x - x, P[i].y - y) <= Math.max(P[i].r, 9) + 3 && P[i].z >= bz) { best = i; bz = P[i].z; }
      }
      pointer = best;
      if (best === null || dragging) { tip.style.opacity = 0; return; }
      var a = AA[seq[best]], ko = opts.getLang && opts.getLang() === 'ko';
      tip.textContent = seq[best] + (best + 1) + '  ' + a[0] + ' · ' + (ko ? a[2] : a[1]);
      tip.style.left = Math.min(W - 170, Math.max(8, x + 14)) + 'px';
      tip.style.top = Math.max(8, y - 36) + 'px';
      tip.style.opacity = 1;
    }

    canvas.addEventListener('pointerdown', function (ev2) {
      dragging = true; flick = 0; lastX = ev2.clientX; lastY = ev2.clientY; lastMove = performance.now();
      canvas.setPointerCapture(ev2.pointerId);
    });
    canvas.addEventListener('pointermove', function (ev2) {
      if (dragging) {
        var now = performance.now(), dx = ev2.clientX - lastX, dy = ev2.clientY - lastY, el = Math.max(8, now - lastMove) / 1000;
        toY += dx * 0.008;
        toX = Math.max(-1.1, Math.min(1.1, toX + dy * 0.008));
        flick = flick * 0.6 + Math.max(-3, Math.min(3, dx * 0.008 / el)) * 0.4;   // release speed, for a gentle coast
        lastX = ev2.clientX; lastY = ev2.clientY; lastMove = now;
      }
      pick(ev2);
    });
    ['pointerup', 'pointercancel'].forEach(function (n) {
      canvas.addEventListener(n, function () {
        if (dragging && performance.now() - lastMove > 120) flick = 0;
        dragging = false;
      });
    });
    canvas.addEventListener('pointerleave', function () { pointer = null; tip.style.opacity = 0; });
    window.addEventListener('scroll', progress, { passive: true });
    window.addEventListener('resize', function () { resize(); progress(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(hero);
    }
    readColors(); resize(); progress(); e = target;
    requestAnimationFrame(frame);
    return { refreshColors: readColors, count: N };
  }

  window.Fold = { init: init, AA: AA };
})();
