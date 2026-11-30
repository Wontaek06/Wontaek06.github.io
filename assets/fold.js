// Intro animation. At the top of the page the one-letter amino acid sequence is set as a listing: one
// labelled stretch per line in large letters, with the chain drawn as a thread beneath them. As the visitor
// scrolls, it folds into an antiparallel beta-sheet drawn in the manner of a structure figure: each labelled
// stretch becomes a strand (a flat, pleated ribbon arrow) and each unlabelled stretch the hairpin turn to
// the next strand. Every second strand runs right to left, so the letters do not ride on the ribbons; each
// word tightens into a label above its strand instead, which always reads left to right.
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

  var MONO = '"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  var NOTE = '"IBM Plex Mono", "Pretendard Variable", Pretendard, ui-monospace, sans-serif';   // captions: Hangul falls through to Pretendard
  var SAFE_TOP = 78, SAFE_BOTTOM = 58;   // kept clear for the floating bar and for the strip at the bottom, when the page does not say (opts.clear)
  var SUB = 6;                            // ribbon pieces per residue (a third of a residue is two pieces)
  var STAGGER = 1.6;                      // how far the C-terminus lags behind the N-terminus while folding
  var REST_Y = -0.2, REST_X = 0.22;       // resting pose: face-on, turned just enough for the pleat and the twist to read
  var SWAY_Y = 0.13, SWAY_X = 0.04;       // the slow sway around that pose
  var DRAG_Y = 1.0, DRAG_X = 0.6;         // how far a drag may turn it before it settles back
  var RIB = 0.24, HEAD = 0.41;            // half-width of a strand and of its arrowhead, in residue rises
  var NECK = 0.075, LEAD = 0.6;           // half-width at which a strand leaves a turn, and how far along it reaches full width
  var PLEAT = 0.07, TWIST = 0.065, CAM = 4.5, THREAD = 1.25;
  var EDGE_X = 0.45, EDGE_Y = HEAD * 1.25;  // what the ribbons and arrow tips add around the residue positions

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
  function ramp(a, b, x) { return soft(clamp01((x - a) / (b - a))); }

  // Which residues are strands and which are turns. A part with a label is one strand; when no part has a
  // label the chain is cut into strands of about eight residues joined by two-residue turns.
  function topology(parts, N) {
    var st = [], lines = [], sOf = [], wOf = [], lOf = [], k, i;
    parts.forEach(function (p) { if (p.named) st.push({ a: p.start, b: p.start + p.len - 1, part: p }); });
    if (!st.length) {
      var n = Math.max(1, Math.min(6, Math.round((N + 2) / 10))), body = N - 2 * (n - 1), at = 0;
      for (k = 0; k < n; k++) { var len = Math.floor(body / n) + (k < body % n ? 1 : 0); st.push({ a: at, b: at + len - 1, part: null }); at += len + 2; }
    }
    for (k = 0; k < st.length; k++) { st[k].wa = st[k].a; st[k].wb = st[k].b; }   // the word keeps every letter…
    for (k = 0; k < st.length - 1; k++) if (st[k].b + 1 === st[k + 1].a) {        // …but neighbours with nothing between them each lend a residue to the turn
      if (st[k].b - st[k].a >= 3) st[k].b--;
      if (st[k + 1].b - st[k + 1].a >= 3) st[k + 1].a++;
    }
    for (i = 0; i < N; i++) { sOf[i] = -1; wOf[i] = -1; }
    for (k = 0; k < st.length; k++) {
      // In the listing a line is one strand plus the turn that follows it. Every second line has to turn around to become its strand.
      lines.push({ a: k ? st[k].wa : 0, b: k < st.length - 1 ? st[k + 1].wa - 1 : N - 1, flip: k % 2 === 1, m: 0 });
      for (i = st[k].a; i <= st[k].b; i++) sOf[i] = k;
      for (i = st[k].wa; i <= st[k].wb; i++) wOf[i] = k;
      for (i = lines[k].a; i <= lines[k].b; i++) lOf[i] = k;
      st[k].hs = Math.max(st[k].a - 1 / 3, st[k].b - 1);   // where the arrowhead starts; its tip is a third of a residue past the last one
    }
    return { strands: st, lines: lines, sOf: sOf, wOf: wOf, lOf: lOf };
  }

  // Idealised antiparallel sheet in units of one residue rise (3.3 Å): strands D apart, running alternately
  // along +x and −x with paired residues in register, pleated in z and twisted as a whole. Turns arc outwards.
  function buildSheet(N, st, D) {
    var pts = [], wv = [], n = st.length, x0 = 0, k, i, j, s, dir;
    for (k = 0; k < n; k++) {
      s = st[k]; dir = k % 2 ? -1 : 1;
      for (j = 0; j <= s.b - s.a; j++) pts[s.a + j] = [x0 + dir * j, k * D, Math.abs(x0 + dir * j) % 2 ? -PLEAT : PLEAT];
      x0 += dir * (s.b - s.a);
      if (k < n - 1) {
        var T = st[k + 1].a - s.b - 1, bulge = 0.5 + 0.25 * T;
        for (j = 1; j <= T; j++) { var ph = Math.PI * j / (T + 1); pts[s.b + j] = [x0 + dir * bulge * Math.sin(ph), k * D + D / 2 * (1 - Math.cos(ph)), 0.3 * Math.sin(ph)]; }
      }
    }
    // loose ends before the first strand and after the last one
    for (i = st[0].a - 1, j = 1; i >= 0; i--, j++) pts[i] = [pts[st[0].a][0] - 0.9 * j, -0.12 * j * j, 0.1 * j];
    s = st[n - 1]; dir = (n - 1) % 2 ? -1 : 1;
    for (i = s.b + 1, j = 1; i < N; i++, j++) pts[i] = [pts[s.b][0] + dir * 0.9 * j, (n - 1) * D + 0.12 * j * j, 0.1 * j];
    var lo = [1e9, 1e9], hi = [-1e9, -1e9], rad = 0;
    for (i = 0; i < N; i++) for (j = 0; j < 2; j++) { lo[j] = Math.min(lo[j], pts[i][j]); hi[j] = Math.max(hi[j], pts[i][j]); }
    for (i = 0; i < N; i++) {
      var x = pts[i][0] - (lo[0] + hi[0]) / 2, y = pts[i][1] - (lo[1] + hi[1]) / 2, tz = TWIST * x, wl = Math.sqrt(1 + tz * tz);
      pts[i] = [x, y, pts[i][2] + tz * y];
      wv[i] = [0, 1 / wl, tz / wl];   // across the ribbon: towards the next strand, following the twist
      rad = Math.max(rad, Math.sqrt(x * x + y * y));
    }
    return { pts: pts, wv: wv, rad: rad + 1 };
  }

  // Half-extents of the sheet on screen per unit of scale, over every pose that the sway reaches.
  function extents(sh) {
    var ex = 0, ey = 0, cam = CAM * sh.rad, a, b, i;
    for (a = -2; a <= 2; a++) for (b = -1; b <= 1; b++) {
      var ry = REST_Y + a * SWAY_Y / 2, rx = REST_X + b * SWAY_X;
      var cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
      for (i = 0; i < sh.pts.length; i++) {
        var p = sh.pts[i], z1 = p[1] * sx + p[2] * cx, pp = cam / (cam - (-p[0] * sy + z1 * cy));
        ex = Math.max(ex, Math.abs((p[0] * cy + z1 * sy) * pp)); ey = Math.max(ey, Math.abs((p[1] * cx - p[2] * sx) * pp));
      }
    }
    return { x: ex + EDGE_X, y: ey + EDGE_Y };
  }

  function init(opts) {
    var canvas = opts.canvas, hero = opts.hero, tip = opts.tip, ctx = canvas.getContext('2d');
    var textEl = hero.querySelector ? hero.querySelector('.hero-text') : null;
    // parts: [{ residues: 'WONTAEKOH', label: function () { return 'Name'; } }, …]
    var seq = [], parts = [];
    function note(pt) { var t = pt && pt.label; return String((typeof t === 'function' ? t() : t) || '').trim(); }
    (opts.parts || []).forEach(function (p) {
      var r = String(p.residues || '').toUpperCase().split('').filter(function (c) { return AA[c]; });
      if (!r.length) return;
      parts.push({ start: seq.length, len: r.length, label: p.label, named: !!note(p) });
      seq = seq.concat(r);
    });
    if (!seq.length) { seq = 'PROTEIN'.split(''); parts = []; }
    var N = seq.length, NM = Math.max(1, N - 1), topo = topology(parts, N);
    var st = topo.strands, lines = topo.lines, NS = st.length, sOf = topo.sOf, wOf = topo.wOf, lOf = topo.lOf;
    var maxLine = 1, hasNote = false;
    lines.forEach(function (ln, k) { maxLine = Math.max(maxLine, ln.b - ln.a + 1); if (st[k].part) hasNote = true; });

    var W = 0, H = 0, dpr = 1, R = null, cx = 0, cyS = 0, S = 30, sheet = null, lim = null;
    var p = 30, f = 24, capF = 10.5, fL = 15, lp = 10, xl = 0, rows = [], U = [], showNote = true, gapL = 0.8;
    var target = 0, e = 0, ev = 0, eDrawn = -1, t0 = performance.now(), lastT = 0, visible = true, dirty = true, idle = 0;
    var dY = 0, dX = 0, toY = 0, toX = 0, vY = 0, vX = 0, settle = 1.1, relT = -9, swayW = 0, phase = 0;
    var dragging = false, lastX = 0, lastY = 0, pointer = null;
    var P = [], col = null, colTo = {}, hov = [], kr = [], arr = [], ap = [], notes = [], restX = [];
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (var h0 = 0; h0 < N; h0++) { hov.push(0); kr.push(0); arr.push(0); ap.push(1); P.push({ x: 0, y: 0, z: 0, rx: 0, ry: 0, lx: 0, ly: 0, lr: 0 }); }
    var introEnd = Math.max(2.6, 0.25 + N * 0.024 + 1);

    var TONES = ['a', 'm', 'b', 'hi', 'bg', 'ink', 'muted', 'faint', 'rule', 'accent'];
    function readColors() {
      var cs = getComputedStyle(document.documentElement);
      colTo.a = rgb(cs.getPropertyValue('--chain-a')); colTo.m = rgb(cs.getPropertyValue('--chain-m')); colTo.b = rgb(cs.getPropertyValue('--chain-b'));
      colTo.hi = rgb(cs.getPropertyValue('--chain-hi')); colTo.bg = rgb(cs.getPropertyValue('--bg')); colTo.ink = rgb(cs.getPropertyValue('--ink'));
      colTo.muted = rgb(cs.getPropertyValue('--muted')); colTo.faint = rgb(cs.getPropertyValue('--faint'));
      colTo.rule = rgb(cs.getPropertyValue('--line-strong')); colTo.accent = rgb(cs.getPropertyValue('--accent'));
      if (!col) { col = {}; TONES.forEach(function (n) { col[n] = colTo[n].slice(); }); }
    }

    // Everything is placed in the part of the hero that the text, the bar and the bottom strip leave free:
    // beside the text block on wide screens, below it on narrow ones.
    function lineH() { return (showNote ? 0.72 * capF + 0.34 * f : 0) + 1.22 * f + 3; }      // caption, letters, thread
    function listH() { return NS * lineH() + (NS - 1) * gapL * f; }
    function layout() {
      var r = canvas.getBoundingClientRect(), k, i;
      W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      var cw = Math.round(W * dpr), ch = Math.round(H * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      var gut = Math.max(20, Math.min(64, W * 0.05)), t = textEl ? textEl.getBoundingClientRect() : null;
      var keep = opts.clear ? opts.clear() : null, SAFE_T = keep && keep.top > 0 ? keep.top : SAFE_TOP, SAFE_B = keep && keep.bottom > 0 ? keep.bottom : SAFE_BOTTOM;
      var tR = t ? t.right - r.left : W * 0.5, tT = t ? t.top - r.top : SAFE_T, tB = t ? t.bottom - r.top : H * 0.45;
      var side = W >= 900 && W - gut - tR - 28 >= 240;
      R = side ? { x0: tR + 28, x1: W - gut, y0: SAFE_T + 14, y1: H - SAFE_B - 12 }
               : { x0: gut, x1: W - gut, y0: Math.max(SAFE_T, tB) + 16, y1: H - SAFE_B - 8 };
      var RW = Math.max(80, R.x1 - R.x0), RH = Math.max(60, R.y1 - R.y0);

      // the listing: as large as the width allows, then tightened until every line fits the height
      p = Math.max(8, Math.floor(Math.min(RW / (maxLine + 0.1), 36)));
      capF = W < 600 ? 10 : 10.5; showNote = hasNote; f = Math.min(0.92 * p, 27); gapL = 0.8;
      while (listH() > RH && gapL > 0.5) gapL -= 0.05;
      while (listH() > RH && f > 13) f -= 0.5;
      if (listH() > RH && showNote) { showNote = false; f = Math.min(0.92 * p, 27); while (listH() > RH && f > 9) f -= 0.5; }

      // the sheet: strands are spaced so that a label fits between two of them, then the whole is scaled to the free area
      S = 40;
      for (k = 0; k < 6; k++) {
        fL = Math.max(12.5, Math.min(17, 0.3 * S + 5));
        var D = Math.max(1.45, (2 * HEAD * S + 13 + 0.72 * fL) / (S * 0.94));
        sheet = buildSheet(N, st, D);
        var ex = extents(sheet), S2 = Math.max(5, Math.min(40, (RW - 30) / (2 * ex.x), (RH - fL - 12) / (2 * ex.y)));
        if (Math.abs(S2 - S) < 0.02) break;
        S = S2;
      }
      lp = 0.685 * fL;
      // Listing and sheet share the row that has to move least: the first strand forms where its line stands and
      // the lines below close up to it one after another (if the sheet is the taller of the two, the last row is
      // shared instead). Nothing ever has to pass through something that is still waiting.
      var lh = listH(), step = lineH() + gapL * f, cr0 = Math.cos(REST_X), sr0 = Math.sin(REST_X), sy = [], q;
      for (k = 0; k < NS; k++) {
        sy[k] = 0;
        for (i = st[k].a; i <= st[k].b; i++) { q = sheet.pts[i]; sy[k] += (q[1] * cr0 - q[2] * sr0) * S / (st[k].b - st[k].a + 1); }
      }
      var pin = sy[NS - 1] - sy[0] > (NS - 1) * step ? NS - 1 : 0, off = lineH() - 3 + pin * step - sy[pin];   // the sheet's centre, below the listing's top
      var top = Math.min(0, off - ex.y * S - fL - 8), bot = Math.max(lh, off + ex.y * S + 4);
      if (bot - top > RH) { off = (lh + fL + 4) / 2; top = Math.min(0, off - ex.y * S - fL - 8); bot = Math.max(lh, off + ex.y * S + 4); }   // no room for that: centre on centre
      cx = Math.round((R.x0 + R.x1) / 2);
      var cy = (R.y0 + R.y1) / 2;
      if (side && t) cy += ((tT + tB) / 2 - cy) * 0.6;          // beside the text the figure sits level with it rather than mid-screen
      cy = Math.max(R.y0 + (bot - top) / 2, Math.min(R.y1 - (bot - top) / 2, cy));
      var y = Math.round(cy - (top + bot) / 2), uc;
      cyS = y + off;
      lim = { x: (R.x1 - R.x0) / 2 - 15, t: cyS - R.y0 - fL - 8, b: R.y1 - cyS - 4 };   // how far the sheet may reach from its centre
      var cam = CAM * sheet.rad, cq = Math.cos(REST_Y), sq = Math.sin(REST_Y);
      for (i = 0; i < N; i++) { q = sheet.pts[i]; var z1 = q[1] * sr0 + q[2] * cr0; restX[i] = cx + (q[0] * cq + z1 * sq) * S * cam / (cam + q[0] * sq - z1 * cq); }
      xl = Math.round(cx - maxLine * p / 2);
      rows = [];
      for (k = 0; k < NS; k++) {
        var ty = y + k * step, base = Math.round(ty + lineH() - 3 - 0.52 * f);
        rows.push({ note: Math.round(ty + 0.72 * capF), base: base, chain: Math.round(base + 0.52 * f) });
        uc = [0, 0, 0];
        for (i = lines[k].a; i <= lines[k].b; i++) {
          U[i] = [xl + (i - lines[k].a + 0.5) * p - cx, rows[k].chain - cyS, 0];
          uc[0] += U[i][0] / (lines[k].b - lines[k].a + 1); uc[1] = U[i][1];
        }
        lines[k].uc = uc;
      }
      dirty = true;
    }

    function progress() {
      var r = hero.getBoundingClientRect(), span = r.height - window.innerHeight;
      target = span > 0 ? Math.max(0, Math.min(1, -r.top / span)) : 1;
    }

    function strandAt(sv, pad) {
      for (var k = 0; k < NS; k++) if (sv > st[k].a - 1 / 3 - (pad || 0) && sv < st[k].b + 1 / 3 + (pad || 0)) return k;
      return -1;
    }
    // Half-width of the ribbon along the chain: constant along a strand, then the arrowhead, nothing in the turns.
    function prof(sv) {
      var k = strandAt(sv); if (k < 0) return 0;
      var s = st[k], tipAt = s.b + 1 / 3, w = sv < s.hs ? RIB : HEAD * (tipAt - sv) / (tipAt - s.hs);
      // a strand that comes out of a turn widens from the turn's thickness over its first half residue, so the two join without a step
      if (s.a > 0 && sv < s.a - 1 / 3 + LEAD) w = Math.min(w, NECK + (RIB - NECK) * soft(clamp01((sv - (s.a - 1 / 3)) / LEAD)));
      return w;
    }
    // Captions are set like the small labels elsewhere on the page: spaced mono capitals; Korean a touch larger and unspaced.
    function hangul(text) { return /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/.test(text); }
    function noteStyle(text) {
      var ko = hangul(text);
      ctx.font = (ko ? '500 ' + (capF + 1) : '400 ' + capF) + 'px ' + NOTE;
      if ('letterSpacing' in ctx) ctx.letterSpacing = ko ? '0.2px' : (capF * 0.12).toFixed(2) + 'px';
    }

    // Where a label starts: flush with the left end of its strand. A right-to-left strand begins at the turn that
    // comes down from the strand above; a label longer than such a strand backs away from that turn instead of running into it.
    function labelX(k, lo, hi, lw, sc) {
      var x = lo - sc / 3 + (k && !(k % 2) ? 3 : 0);
      return k % 2 ? Math.min(x, hi - 6 - lw) : x;
    }
    function inR(x, lw) { return Math.max(R.x0, Math.min(R.x1 - lw, x)); }

    function frame(now) {
      requestAnimationFrame(frame);
      var time = (now - t0) / 1000, dt = Math.max(0.001, Math.min(0.05, time - lastT)); lastT = time;
      if (!visible || !sheet) return;
      var i, j, k, d, s, ln, moving = false;

      // Scroll position → fold progress, eased so that a wheel notch never jolts the structure.
      if (reduced) { e = target; ev = 0; }
      else { d = damp(e, target, ev, 0.5, dt); e = d[0]; ev = d[1]; if (Math.abs(target - e) < 0.0002 && Math.abs(ev) < 0.0005) { e = target; ev = 0; } }
      // A drag turns the sheet; once let go, it settles back into its resting pose, slowly.
      if (!dragging && time - relT > 0.35) { toY = 0; toX = 0; }
      settle += ((dragging ? 0.14 : 1.1) - settle) * (1 - Math.exp(-dt / 0.25));
      d = damp(dY, toY, vY, settle, dt); dY = d[0]; vY = d[1];
      d = damp(dX, toX, vX, settle, dt); dX = d[0]; vX = d[1];
      // No endless spin: a flat sheet seen edge-on cannot be read. It only sways a little around the resting pose.
      swayW += ((reduced || dragging ? 0 : 1) - swayW) * (1 - Math.exp(-dt / 1.2));
      phase += dt * swayW;
      var ry = REST_Y + dY + SWAY_Y * Math.sin(phase * 0.37), rx = REST_X + dX + SWAY_X * Math.sin(phase * 0.27 + 1.3);
      // Theme changes cross-fade instead of snapping.
      var cf = 1 - Math.exp(-dt / 0.16), hf = 1 - Math.exp(-dt / 0.09);
      TONES.forEach(function (n) {
        for (var q = 0; q < 3; q++) { var dv = colTo[n][q] - col[n][q]; if (Math.abs(dv) > 0.4) { col[n][q] += dv * cf; moving = true; } else col[n][q] = colTo[n][q]; }
      });
      for (i = 0; i < N; i++) { var hv = pointer === i ? 1 : 0; if (Math.abs(hv - hov[i]) > 0.004) { hov[i] += (hv - hov[i]) * hf; moving = true; } else hov[i] = hv; }
      for (k = 0; k < NS; k++) { var txt = st[k].part ? note(st[k].part) : ''; if (txt !== notes[k]) { notes[k] = txt; moving = true; } }
      // While the listing simply stands there (or, with reduced motion, the sheet), nothing needs repainting.
      var intro = !reduced && time < introEnd;
      var turned = Math.abs(dY) + Math.abs(dX) + Math.abs(vY) + Math.abs(vX) > 1e-4;
      if (!intro && !moving && !dirty && !dragging && e === eDrawn && (e === 0 || (reduced && !turned)) && ++idle % 60) return;
      dirty = false; eDrawn = e;

      // ── where every residue is ──
      var cyr = Math.cos(ry), syr = Math.sin(ry), cxr = Math.cos(rx), sxr = Math.sin(rx);
      // tilted about the strand axis first and turned about the vertical after, so that the strands stay level on the screen
      function turn(v, m) { var z1 = v[1] * sxr + v[2] * cxr; return [(v[0] * cyr + z1 * syr) * m, (v[1] * cxr - v[2] * sxr) * m, (-v[0] * syr + z1 * cyr) * m]; }
      var g = e * (1 + STAGGER), cam = CAM * sheet.rad * S, F = [], Wd = [], B = [], Qx = [], Qy = [], bw = [], mx = 0, y0 = 0, y1 = 0;
      for (i = 0; i < N; i++) {
        F[i] = turn(sheet.pts[i], S); Wd[i] = turn(sheet.wv[i], 1); d = cam / (cam - F[i][2]);
        mx = Math.max(mx, Math.abs(F[i][0] * d)); y0 = Math.min(y0, F[i][1] * d); y1 = Math.max(y1, F[i][1] * d);
      }
      // The layout leaves room for the sway. A drag can bring one edge much nearer, and so larger; then the
      // whole sheet draws back a little, so that it never reaches the text, the bar or the bottom strip.
      var fit = Math.min(1, lim.x / (mx + EDGE_X * S), lim.t / (EDGE_Y * S - y0), lim.b / (EDGE_Y * S + y1)), Sf = S * fit;
      for (i = 0; i < N; i++) {
        for (j = 0; j < 3; j++) F[i][j] *= fit;
        d = cam / (cam - F[i][2]); Qx[i] = cx + F[i][0] * d; Qy[i] = cyS + F[i][1] * d;
      }
      for (k = 0; k < NS; k++) {
        // A line is under way from the moment its first residue starts until its last one has landed.
        ln = lines[k]; ln.m = soft(clamp01((g - STAGGER * ln.a / NM) / (1 + STAGGER * (ln.b - ln.a) / NM)));
        ln.fc = [0, 0, 0];
        for (i = ln.a; i <= ln.b; i++) for (j = 0; j < 3; j++) ln.fc[j] += F[i][j] / (ln.b - ln.a + 1);
      }
      for (i = 0; i < N; i++) {
        var ki = soft(clamp01(g - STAGGER * i / NM)), Fi = F[i], Ui = U[i], bx, by, bz;
        ln = lines[lOf[i]];
        if (ln.flip) {
          // A line that becomes a right-to-left strand turns around as one piece, through the depth of the page:
          // a straight rod while it is seen end-on, which takes its shape and thickens into a ribbon once it has come around.
          var m = ln.m, th = Math.PI * m, c = Math.cos(th), sn = Math.sin(th), fc = ln.fc, uc = ln.uc, rf = ramp(0.5, 1, m);
          var qx = (Ui[0] - uc[0]) * (1 - m) - (Fi[0] - fc[0]) * m, qz = -(Fi[2] - fc[2]) * rf;
          bx = uc[0] + (fc[0] - uc[0]) * m + qx * c + qz * sn;
          by = Ui[1] + (fc[1] - Ui[1]) * m + (Fi[1] - fc[1]) * rf;
          bz = fc[2] * m - qx * sn + qz * c;
          arr[i] = m; kr[i] = Math.min(ki, ramp(0.45, 1, m));
        } else {
          // The others fold from the N-terminus onward rather than all at once.
          // (Up and down a line moves as one, like its letters, so that the two never cross.)
          bx = Ui[0] + (Fi[0] - Ui[0]) * ki; by = Ui[1] + (Fi[1] - Ui[1]) * ln.m; bz = Fi[2] * ki; arr[i] = kr[i] = ki;
        }
        ap[i] = intro ? 1 - Math.pow(1 - clamp01((time - 0.25 - i * 0.024) / 0.9), 3) : 1;   // letters arrive one after another on load
        B[i] = [bx, by + (1 - ap[i]) * 9 * (1 - arr[i]), bz];
        d = cam / (cam - bz);
        var Pi = P[i]; Pi.x = cx + B[i][0] * d; Pi.y = cyS + B[i][1] * d; Pi.z = bz; Pi.pp = d;
      }
      // In the listing the chain is not drawn from the end of one line to the start of the next; that bond appears as the lines meet.
      for (i = 0; i < N - 1; i++) bw[i] = lOf[i] === lOf[i + 1] ? 1 : ramp(0.6, 0.97, Math.min(arr[i], arr[i + 1]));

      // ── where every label is: above its strand and flush with the strand's left end, wherever the sway or a
      //    drag has carried that. It is set upright on the screen, so it can never mirror or run backwards. ──
      var lab = [];
      for (k = 0; k < NS; k++) {
        s = st[k];
        var text = notes[k] || '', L = s.wb - s.wa + 1, nw = 0;
        if (text && !hangul(text)) text = text.toUpperCase();
        var rlo = Math.min(restX[s.a], restX[s.b]), rhi = Math.max(restX[s.a], restX[s.b]), lw = L * lp, rx0;
        if (text) {
          // The caption goes where there is no room for it: wider than the free area, or (below the first strand)
          // only by pushing the label into the turn above. Judged in the resting pose, so that it cannot come and go.
          noteStyle(text); nw = ctx.measureText(text).width; lw += 0.6 * fL + nw; rx0 = labelX(k, rlo, rhi, lw, S);
          if (lw > R.x1 - R.x0 || (k && (rx0 < R.x0 - 1 || rx0 + lw > R.x1 + 1))) { nw = 0; lw = L * lp; }
        }
        rx0 = inR(labelX(k, rlo, rhi, lw, S), lw);
        var xa = Qx[s.a], xb = Qx[s.b], lo = Math.min(xa, xb), hi = Math.max(xa, xb), sl = hi - lo > 2 ? (Qy[s.b] - Qy[s.a]) / (xb - xa) * ramp(2, 12, hi - lo) : 0;
        var ax = inR(labelX(k, lo, hi, lw, Sf), lw);
        // it stands just clear of the ribbon, a little higher where the arrowhead lies under it
        var hx = Qx[Math.max(s.a, s.b - 1)], up = xb < xa ? 1 : ramp(-4, 10, ax + lw - hx);
        lab.push({ text: text, nw: nw, lw: lw, L: L, x: ax, r0: rx0, r1: rx0 + lw,
          y: Qy[s.a] + Math.min((Math.max(lo, Math.min(hi, ax)) - xa) * sl, (Math.max(lo, Math.min(hi, ax + lw)) - xa) * sl) - (RIB + (HEAD - RIB) * up) * Sf - 7 });
      }
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

      // ── the chain as a smooth curve: SUB points per residue, and a little past both ends for the blunt
      //    start of the first strand and the tip of the last arrow ──
      // A point between residues i0 and i0 + 1. The curve does not lean towards a neighbour on another line before that bond has closed.
      function along(i0, fr) {
        var i1 = Math.min(N - 1, i0 + 1), pb = B[i0], pc = B[i1], pa = i0 > 0 ? B[i0 - 1] : null, pd = i1 < N - 1 ? B[i1 + 1] : null, q = [0, 0, 0], n, av, dv;
        for (n = 0; n < 3; n++) {
          if (fr < 0 || fr > 1) { q[n] = pb[n] + (pc[n] - pb[n]) * fr; continue; }
          av = 2 * pb[n] - pc[n]; dv = 2 * pc[n] - pb[n];
          if (pa) av += (pa[n] - av) * bw[i0 - 1];
          if (pd) dv += (pd[n] - dv) * bw[i1];
          q[n] = cr(av, pb[n], pc[n], dv, fr);
        }
        return q;
      }
      var smp = [], T0 = -2, T1 = NM * SUB + 2, t;
      for (t = T0; t <= T1; t++) {
        var sv = t / SUB, i0 = Math.max(0, Math.min(NM - 1, Math.floor(sv))), i1 = Math.min(N - 1, i0 + 1), fr = sv - i0, fq = clamp01(fr), q = along(i0, fr);
        // While the bond from the line above is still closing, a strand keeps its blunt start in line with itself
        // (it would otherwise be drawn out towards that line) and the bond bends to meet it.
        var open = fr > 0 && fr < 1 && lOf[i0] !== lOf[i1] && sOf[i1] >= 0 && i1 < N - 1 ? 1 - bw[i0] : 0;
        if (open > 0) {
          var hold = Math.max(fr, 2 / 3), qh = hold > fr ? along(i0, hold) : q, wo = open * (hold > fr ? soft(fr * 1.5) : 1), sh0 = [0, 0, 0];
          for (j = 0; j < 3; j++) sh0[j] = (B[i1][j] + (B[i1][j] - B[i1 + 1][j]) * (1 - hold) - qh[j]) * wo;
          q = [q[0] + sh0[0], q[1] + sh0[1], q[2] + sh0[2]];
        }
        // a strand grows with its own residues, not with the turn beyond its end
        k = strandAt(sv, 0.01); var k0 = k < 0 ? kr[i0] : kr[Math.max(st[k].a, i0)], k1 = k < 0 ? kr[i1] : kr[Math.min(st[k].b, i1)];
        d = cam / (cam - q[2]);
        smp.push({ x: cx + q[0] * d, y: cyS + q[1] * d, q: q, pp: d, u: clamp01(sv / NM), k: k0 + (k1 - k0) * fq, ap: Math.min(ap[i0], ap[i1]), sh: 0,
          w: [Wd[i0][0] + (Wd[i1][0] - Wd[i0][0]) * fq, Wd[i0][1] + (Wd[i1][1] - Wd[i0][1]) * fq, Wd[i0][2] + (Wd[i1][2] - Wd[i0][2]) * fq] });
      }
      // Lit from the upper left: the pleat shows as soft light and shade alternating along each ribbon
      // (fainter on a small sheet, where strong banding would read as a twisted cord).
      var relief = 0.45 + 0.55 * clamp01((Sf - 16) / 20);
      for (t = 0; t < smp.length; t++) {
        var sm = smp[t], sk = strandAt((t + T0) / SUB, 0.01);
        if (sk < 0) continue;
        // (the direction of the ribbon is taken from within the strand, not from the turn that joins it at an angle)
        var qa = smp[t > 0 && strandAt((t - 1 + T0) / SUB, 0.01) === sk ? t - 1 : t].q, qb = smp[t < smp.length - 1 && strandAt((t + 1 + T0) / SUB, 0.01) === sk ? t + 1 : t].q, sd = sk % 2 ? -1 : 1;
        var tx = qb[0] - qa[0], ty = qb[1] - qa[1], tz = qb[2] - qa[2];
        var nx = (ty * sm.w[2] - tz * sm.w[1]) * sd, ny = (tz * sm.w[0] - tx * sm.w[2]) * sd, nz = (tx * sm.w[1] - ty * sm.w[0]) * sd, nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        var back = nz < 0; if (back) { nx = -nx; ny = -ny; nz = -nz; }
        sm.sh = ((nx * -0.5 + ny * -0.62) / nl * 0.5 * relief - (1 - nz / nl) * 0.22 - (back ? 0.1 : 0)) * sm.k;
      }
      // Pieces of ribbon (strands) and of thin tube (turns), and the residue markers, are depth-sorted together.
      var segs = [], items = [], tube = Math.max(2.6, 0.15 * Sf);
      for (t = T0; t < T1; t++) {
        var A = smp[t - T0], Z = smp[t + 1 - T0], mid = (t + 0.5) / SUB, h0s = prof(t / SUB + 1e-4), h1s = prof((t + 1) / SUB - 1e-4);
        var out = mid < 0 || mid > NM, ks = (A.k + Z.k) / 2, al = Math.min(A.ap, Z.ap), wide = h0s || h1s;
        // Pieces fade in from the page colour (not from transparency, which would show at every joint): the ends beyond
        // the chain with their strand, and the bond from one line to the next once the two have met.
        var on = ramp(0, 0.15, ks), fd = out ? on : Math.max(wide ? on : 0, bw[Math.max(0, Math.min(NM - 1, Math.floor(mid)))]), sg = null;
        if (al * fd <= 0.01) al = 0;
        if (al > 0.01 && wide) {
          var r0 = (0.35 + (h0s * Sf - 0.35) * A.k) * A.pp, r1 = (0.35 + (h1s * Sf - 0.35) * Z.k) * Z.pp;
          sg = { s: 2, A: A, Z: Z, ax: A.x + A.w[0] * r0, ay: A.y + A.w[1] * r0, bx: Z.x + Z.w[0] * r1, by: Z.y + Z.w[1] * r1, cx: Z.x - Z.w[0] * r1, cy: Z.y - Z.w[1] * r1, dx: A.x - A.w[0] * r0, dy: A.y - A.w[1] * r0 };
        } else if (al > 0.01 && !out) {
          sg = { s: 1, x0: A.x, y0: A.y, x1: Z.x, y1: Z.y, w: (THREAD + (tube - THREAD) * ks) * (A.pp + Z.pp) / 2 * (0.5 + 0.5 * fd) };
        }
        if (sg) { sg.g = segs.length; sg.z = (A.q[2] + Z.q[2]) / 2; sg.u = clamp01(mid / NM); sg.k = ks; sg.al = al; sg.fd = fd; sg.done = false; items.push(sg); }
        segs.push(sg);
      }
      for (i = 0; i < N; i++) items.push({ s: 0, i: i, z: B[i][2] + 0.5, u: i / NM });
      items.sort(function (m, n) { return m.z - n.z; });

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var bg = css(col.bg), zr = sheet.rad * Sf;
      function toneAt(u, z, kk) {
        var base = u < 0.5 ? mix(col.a, col.m, u * 2) : mix(col.m, col.b, (u - 0.5) * 2);
        return mix(base, col.bg, kk * 0.5 * clamp01(-z / zr));        // what lies behind recedes into the page
      }
      function lit(v, fd2) {
        var c = toneAt(v.u, v.q[2], v.k); c = v.sh > 0 ? mix(c, col.hi, Math.min(0.3, v.sh)) : mix(c, [0, 0, 0], Math.min(0.3, -v.sh));
        return css(fd2 < 1 ? mix(col.bg, c, fd2) : c);
      }

      // ── hydrogen bonds between paired residues: faint dashes, drawn first so that everything else lies over
      //    them, and left out where the label of the lower strand stands ──
      ctx.lineWidth = 1; ctx.strokeStyle = css(col.rule); ctx.lineCap = 'butt';
      if (ctx.setLineDash) ctx.setLineDash([1.5, 2.5]);
      for (k = 0; k < NS - 1; k++) {
        var sa = st[k], sb = st[k + 1], lb = lab[k + 1];
        for (j = 0; j <= Math.min(sa.b - sa.a, sb.b - sb.a); j += 2) {
          var ia = sa.b - j, ib = sb.a + j, pa2 = P[ia], pb2 = P[ib], hx = (restX[ia] + restX[ib]) / 2;   // judged in the resting pose, so that no dash comes and goes with the sway
          var hb = Math.pow(Math.min(kr[ia], kr[ib]), 4) * ramp(0.88, 1, Math.min(lines[k].m, lines[k + 1].m)) * ramp(6, 22, Math.max(lb.r0 - hx, hx - lb.r1));
          if (hb < 0.02) continue;
          var ea = RIB * Sf * pa2.pp + 2.5, eb = RIB * Sf * pb2.pp + 2.5;
          ctx.globalAlpha = hb;
          for (d = -1; d <= 1; d += 2) {
            var off = d * 0.13 * Sf;
            ctx.beginPath(); ctx.moveTo(pa2.x + off + Wd[ia][0] * ea, pa2.y + Wd[ia][1] * ea); ctx.lineTo(pb2.x + off - Wd[ib][0] * eb, pb2.y - Wd[ib][1] * eb); ctx.stroke();
          }
        }
      }
      if (ctx.setLineDash) ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      function core(sg2) {                                            // the coloured body of one piece
        var tone, paint;
        if (sg2.s === 2) {
          var A2 = sg2.A, Z2 = sg2.Z;
          if (sg2.k < 0.02 || Math.abs(Z2.x - A2.x) + Math.abs(Z2.y - A2.y) < 0.05) paint = lit(A2, sg2.fd);
          else { paint = ctx.createLinearGradient(A2.x, A2.y, Z2.x, Z2.y); paint.addColorStop(0, lit(A2, sg2.fd)); paint.addColorStop(1, lit(Z2, sg2.fd)); }
          ctx.fillStyle = ctx.strokeStyle = paint; ctx.lineWidth = 0.6; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(sg2.ax, sg2.ay); ctx.lineTo(sg2.bx, sg2.by); ctx.lineTo(sg2.cx, sg2.cy); ctx.lineTo(sg2.dx, sg2.dy); ctx.closePath();
          ctx.fill(); ctx.stroke();                                   // the hairline closes the seam to the next piece
          return;
        }
        tone = toneAt(sg2.u, sg2.z, sg2.k); if (sg2.fd < 1) tone = mix(col.bg, tone, sg2.fd);
        var dx = sg2.x1 - sg2.x0, dy = sg2.y1 - sg2.y0, len = Math.sqrt(dx * dx + dy * dy) || 1;
        ctx.lineCap = 'round'; ctx.lineWidth = sg2.w;
        if (sg2.k > 0.03 && sg2.w > 2.4) {
          // shaded across its width, so that a turn reads as a round tube
          var ux = -dy / len, uy = dx / len, dd = ux * -0.6 + uy * -0.8;
          if (dd < 0) { ux = -ux; uy = -uy; dd = -dd; }
          var mx = (sg2.x0 + sg2.x1) / 2, my = (sg2.y0 + sg2.y1) / 2, hh = sg2.w / 2, amt = dd * sg2.k;
          paint = ctx.createLinearGradient(mx - ux * hh, my - uy * hh, mx + ux * hh, my + uy * hh);
          paint.addColorStop(0, css(mix(tone, [0, 0, 0], 0.22 * amt))); paint.addColorStop(0.55, css(tone)); paint.addColorStop(1, css(mix(tone, col.hi, 0.36 * amt)));
          ctx.strokeStyle = paint;
        } else ctx.strokeStyle = css(tone);
        ctx.beginPath(); ctx.moveTo(sg2.x0, sg2.y0); ctx.lineTo(sg2.x1, sg2.y1); ctx.stroke();
      }
      var r0m = Math.max(2.2, Math.min(3.2, f * 0.12));
      for (j = 0; j < items.length; j++) {
        var it = items[j];
        if (it.s) {
          ctx.globalAlpha = it.al * it.fd;
          // A page-coloured edge separates this piece from whatever lies behind it…
          var halo = 1 + 1.4 * it.k;
          ctx.strokeStyle = bg;
          if (it.s === 2) {
            ctx.lineCap = 'butt'; ctx.lineWidth = halo * 2;
            ctx.beginPath(); ctx.moveTo(it.ax, it.ay); ctx.lineTo(it.bx, it.by); ctx.moveTo(it.dx, it.dy); ctx.lineTo(it.cx, it.cy); ctx.stroke();
          } else {
            ctx.lineCap = 'round'; ctx.lineWidth = it.w + halo * 2;
            ctx.beginPath(); ctx.moveTo(it.x0, it.y0); ctx.lineTo(it.x1, it.y1); ctx.stroke();
          }
          // …but it must not nick the chain's own neighbours, so those that are already drawn are repainted.
          for (var hq = it.s === 2 ? 1 : 3; hq >= 1; hq--) {
            if (segs[it.g - hq] && segs[it.g - hq].done) { ctx.globalAlpha = segs[it.g - hq].al; core(segs[it.g - hq]); }
            if (segs[it.g + hq] && segs[it.g + hq].done) { ctx.globalAlpha = segs[it.g + hq].al; core(segs[it.g + hq]); }
          }
          ctx.globalAlpha = it.al; core(it); it.done = true;
        } else {
          // Residue markers: a bead on the thread under each letter, which melts into the ribbon as the strand forms.
          var pm = P[it.i], lk = lines[lOf[it.i]], show = (1 - ramp(0.1, 0.6, kr[it.i])) * (lk.flip ? 1 - ramp(0.2, 0.48, lk.m) : 1) * ap[it.i];   // a line that turns around loses them before it is seen end-on
          if (show < 0.02) continue;
          var rm = r0m * (1 + 0.5 * hov[it.i]) * pm.pp;
          ctx.globalAlpha = show;
          ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(pm.x, pm.y, rm + 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = ctx.strokeStyle = css(toneAt(it.u, 0, 0));
          ctx.beginPath();
          if (wOf[it.i] >= 0) { ctx.arc(pm.x, pm.y, rm, 0, Math.PI * 2); ctx.fill(); }
          else { ctx.lineWidth = 1.2; ctx.arc(pm.x, pm.y, rm - 0.6, 0, Math.PI * 2); ctx.stroke(); }   // linker residues are drawn hollow
        }
      }
      ctx.globalAlpha = 1;

      // ── type ──
      ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
      var ink = css(col.ink), mute = css(col.muted), noteIn = intro ? clamp01((time - 1.1) / 1.1) : 1;
      for (k = 0; k < NS; k++) {
        s = st[k]; ln = lines[k]; lb = lab[k];
        var m2 = ln.m, row = rows[k], fs = f + (fL - f) * m2, endX = 0, endY = 0;
        // the word: its letters travel from the listing to the label and never change their order
        ctx.textAlign = 'center'; ctx.font = '500 ' + fs.toFixed(2) + 'px ' + MONO;
        for (j = 0; j < lb.L; j++) {
          i = s.wa + j;
          var x0 = xl + (i - ln.a + 0.5) * p, lx = x0 + (lb.x + (j + 0.5) * lp - x0) * m2, ly = row.base + (lb.y - row.base) * m2;
          if (!j) lb.w0 = lx;
          lb.w1 = endX = lx; endY = ly; ly += (1 - ap[i]) * 9 * (1 - m2);
          P[i].lx = lx; P[i].ly = ly - 0.35 * fs; P[i].lr = m2 < 0.5 ? 0.5 * p : 0;
          if (ap[i] < 0.01) continue;
          ctx.globalAlpha = ap[i];
          if (m2 > 0.02) { ctx.strokeStyle = bg; ctx.lineWidth = 4 * m2; ctx.strokeText(seq[i], lx, ly); }   // keeps the label clear of whatever lies behind it
          ctx.fillStyle = hov[i] > 0.01 ? css(mix(col.ink, col.accent, hov[i] * (1 - m2))) : ink;
          ctx.fillText(seq[i], lx, ly);
        }
        // its caption: above the word in the listing; in the label it follows the word, trailing it as the letters close up
        if (lb.text) {
          noteStyle(lb.text); ctx.textAlign = 'left'; ctx.fillStyle = mute;
          var a0 = showNote ? (1 - ramp(0, 0.22, m2)) * noteIn : 0, a1 = lb.nw ? ramp(0.5, 0.95, m2) : 0;
          if (a0 > 0.01) { ctx.globalAlpha = a0; ctx.fillText(lb.text, xl + (s.wa - ln.a + 0.5) * p - 0.3 * f, row.note); }
          if (a1 > 0.01) {
            var nx2 = Math.min(R.x1 - lb.nw, endX + 0.3 * fs + 0.6 * fL);
            ctx.globalAlpha = a1; ctx.strokeStyle = bg; ctx.lineWidth = 4;
            ctx.strokeText(lb.text, nx2, endY); ctx.fillText(lb.text, nx2, endY);
          }
          if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        }
      }
      // letters of the unlabelled stretches stay in the listing and fade as their turn forms, or sooner if the word beside them comes their way
      ctx.font = '400 ' + f.toFixed(2) + 'px ' + MONO; ctx.textAlign = 'center';
      for (i = 0; i < N; i++) {
        if (wOf[i] >= 0) continue;
        lb = lab[lOf[i]]; P[i].lx = xl + (i - lines[lOf[i]].a + 0.5) * p; P[i].ly = rows[lOf[i]].base - 0.35 * f + (1 - ap[i]) * 9;
        var la = ap[i] * (1 - ramp(0, 0.35, arr[i])) * ramp(0.45 * p, 0.85 * p, Math.max(P[i].lx - lb.w1, lb.w0 - P[i].lx));
        P[i].lr = la > 0.5 ? 0.5 * p : 0;
        if (la < 0.01) continue;
        ctx.globalAlpha = la; ctx.fillStyle = css(mix(col.faint, col.accent, hov[i]));
        ctx.fillText(seq[i], P[i].lx, rows[lOf[i]].base + (1 - ap[i]) * 9);
      }
      // N and C, as on a structure figure
      ctx.font = '400 10px ' + MONO; ctx.fillStyle = css(col.faint); ctx.textBaseline = 'middle';
      [[smp[0], smp[1], kr[0]], [smp[smp.length - 1], smp[smp.length - 2], kr[N - 1]]].forEach(function (en, q2) {
        var ddx = en[0].x - en[1].x, ddy = en[0].y - en[1].y, dl = Math.sqrt(ddx * ddx + ddy * ddy) || 1, al2 = ramp(0.55, 1, en[2]);
        if (al2 < 0.01) return;
        ctx.globalAlpha = al2; ctx.fillText(q2 ? 'C' : 'N', en[0].x + ddx / dl * 11, en[0].y + ddy / dl * 11 + 0.5);
      });
      ctx.textBaseline = 'alphabetic';
      // the residue under the pointer, once it has lost its letter to the label: a marker that names it
      for (i = 0; i < N; i++) {
        var hv2 = hov[i] * ramp(0.3, 0.7, arr[i]);
        if (hv2 < 0.02) continue;
        ctx.globalAlpha = hv2;
        ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(P[i].x, P[i].y, 11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = css(toneAt(i / NM, 0, 0)); ctx.lineWidth = 1.25; ctx.beginPath(); ctx.arc(P[i].x, P[i].y, 10, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = ink; ctx.font = '500 11.5px ' + MONO; ctx.fillText(seq[i], P[i].x, P[i].y + 4);
      }
      ctx.globalAlpha = 1;
      // what counts as "on" a residue: its bead, or its own stretch of ribbon
      for (i = 0; i < N; i++) { P[i].rx = Math.max(9, sOf[i] >= 0 ? (0.5 * Sf * P[i].pp + 1) * kr[i] : 0); P[i].ry = Math.max(9, (sOf[i] >= 0 ? RIB * Sf * kr[i] : 0) + 5); }
      if (opts.onProgress) opts.onProgress(e);
    }

    // The tooltip names the residue under the pointer: on the chain itself, or on its letter while that still stands in the listing.
    function pick(ev2) {
      var r = canvas.getBoundingClientRect(), x = ev2.clientX - r.left, y = ev2.clientY - r.top, best = null, bs = -1e9;
      for (var i = 0; i < N; i++) {
        var q = P[i], dd = Math.sqrt((q.x - x) * (q.x - x) + (q.y - y) * (q.y - y)), hit = Math.abs(q.x - x) <= q.rx && Math.abs(q.y - y) <= q.ry;
        if (!hit && q.lr && Math.abs(q.lx - x) <= q.lr && Math.abs(q.ly - y) <= f * 0.62) { hit = true; dd = Math.abs(q.lx - x); }
        if (hit && q.z * 0.05 - dd > bs) { best = i; bs = q.z * 0.05 - dd; }   // the nearest one; of two equally near, the one in front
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
      dragging = true; lastX = ev2.clientX; lastY = ev2.clientY;
      canvas.setPointerCapture(ev2.pointerId);
    });
    canvas.addEventListener('pointermove', function (ev2) {
      if (dragging) {
        var on = ramp(0.3, 0.7, e);   // only the folded sheet turns
        toY = Math.max(-DRAG_Y, Math.min(DRAG_Y, toY + (ev2.clientX - lastX) * 0.008 * on));
        toX = Math.max(-DRAG_X, Math.min(DRAG_X, toX + (ev2.clientY - lastY) * 0.006 * on));
        lastX = ev2.clientX; lastY = ev2.clientY;
      }
      pick(ev2);
    });
    ['pointerup', 'pointercancel'].forEach(function (n) {
      canvas.addEventListener(n, function () { if (dragging) relT = lastT; dragging = false; });
    });
    canvas.addEventListener('pointerleave', function () { pointer = null; tip.style.opacity = 0; });
    window.addEventListener('scroll', progress, { passive: true });
    window.addEventListener('resize', function () { layout(); progress(); });
    // the text block changes height with the language and when the fonts arrive; the figure makes room again
    if ('ResizeObserver' in window && textEl) new ResizeObserver(layout).observe(textEl);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(hero);
    }
    readColors(); layout(); progress(); e = target;
    requestAnimationFrame(frame);
    return { refreshColors: readColors, count: N };
  }

  window.Fold = { init: init, AA: AA };
})();
