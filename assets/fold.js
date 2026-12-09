// Intro animation: a one-letter amino acid sequence, drawn as a chain of beads, that folds into its structure
// as the visitor scrolls.
//  - Unfolded, the chain is a coil in space, seen from the front. Every labelled stretch (a "word") lies on the
//    near side of a turn: whole, on one line, read left to right and drawn at full size. Every unlabelled stretch
//    is a linker: at the end of a line it carries the chain away from the reader, round the far side of the turn
//    and down to the start of the next line, in beads that get smaller and dimmer the further back they are. The
//    far side sways a little against the near side, as things at different depths do. So the whole chain is one
//    unbroken path, however many lines the screen calls for.
//  - Folded, the chain is drawn as a smooth backbone tube with a two-tone N→C gradient, in the manner of a
//    structure figure. The fold itself is a real one when the page hands over a structure file for this very
//    sequence (opts.structure: PDB or mmCIF text; see readStructure and buildReal): the tube then follows the
//    file's C-alpha trace, helices where the file has them. Without such a file the fold is a drawn one
//    (buildFold): every labelled stretch is one helix and every linker the loop between two helices, all
//    right-handed, with the geometry of a real alpha-helix (1.5 Å rise and about 100° per residue, 2.3 Å radius).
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
  // where the page sets the text beside the figure rather than above it (the same widths as style.css)
  var WIDE = '(min-width: 1000px), (min-width: 560px) and (max-height: 500px)';
  var ASIDE = '(min-width: 800px) and (max-width: 999px) and (min-height: 501px)';   // where html.aside may set the text beside the figure
  var BIG = '(min-width: 1000px) and (min-height: 501px)';   // where html.hold may keep the text on top
  var H1_MAX = 116, HEAD_MAX = 19;        // the largest the name and the line under it grow to there (style.css, .hero-text h1, .hero-headline)
  var H1_STACK = 54;                      // …and the largest the name grows to with the text on top (style.css, under 1000px)
  var HEAD_STACK = 16;                   // …and the line under it there (style.css, .hero-headline under 1000px)
  var LEAD = 1.1;                         // the gap between the text and the lines under it, in bead spacings
  var SAFE_TOP = 56, SAFE_BOTTOM = 140;   // kept clear at the top and the foot of the first screen when the page does not say (opts.clear)
  var SUB = 6;                            // tube pieces per residue (an even number)
  var STAGGER = 0.55;                     // how far the C-terminus lags behind the N-terminus while folding
  var REST_X = -0.3, TILT_MIN = -0.72, TILT_MAX = 0.12;   // resting tilt, and how far a drag may tip the bundle
  var PERSP = 0.22;
  var TUBE = 0.092, FACE = 0.34;          // folded tube width (of the figure's scale), and how much the far side of a helix dims
  var TUBE_A = 1.26;                      // that width in ångström, for a fold that comes with real distances (a structure file)
  // The tube's shading, from its edge inwards: [width, shift towards the light], both as parts of the tube's width.
  // The last number is the tone: below 0 towards black, above 0 towards the highlight colour.
  var BAND = [[1, 0, -0.26], [0.86, 0.035, -0.1], [0.68, 0.085, 0.02], [0.46, 0.145, 0.14], [0.24, 0.2, 0.28]];
  var LIGHT = [-0.6, -0.8], DARK = [0, 0, 0];
  var SP_MAX = 38, spCap = 38, R_MIN = 8.6;           // widest bead spacing; beads keep this radius when the spacing gets tight
  // A linker's beads, where the chain runs behind the words: how much smaller they are at the back, and how far
  // their colour falls back towards the page.
  var DEEP = 0.48, DIM = 0.52;
  var LS = 0.62, JOIN = 0.86, DIN = 0.9;  // a linker between two words on one line: bead spacing, gap to a word (both in word-bead spacings), depth
  var SAG = 0.42;                         // …and how far it hangs below the line at its middle, in bead radii
  var ARCH = 0.035;                       // how far a line of words rises at its middle, as a part of its length: the near side of a turn, seen from below
  var CAP = 17;                           // height kept under a line for its captions
  var ZD = 6;                             // how far behind the words the far side of a turn lies, in bead spacings
  var SWAY = 0.07, NOD = 0.014, LOOK = 0.04;   // how far the view drifts sideways and up and down (radians), and how much further a pointer takes it
  var ARCW = 8;                           // how many more tube pieces a turn gets than a straight stretch of the same length

  function rgb(s) {
    s = String(s).trim();
    var m = /^#([0-9a-f]{6})$/i.exec(s);
    if (m) { var n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
    m = /(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(s);
    return m ? [+m[1], +m[2], +m[3]] : [128, 128, 128];
  }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function css(c) { return 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')'; }
  // Critically damped smoothing: no overshoot and no sudden starts. Returns [value, velocity].
  function damp(cur, tgt, vel, smooth, dt) {
    var om = 2 / smooth, x = om * dt, ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    var ch = cur - tgt, tmp = (vel + om * ch) * dt;
    return [tgt + (ch + tmp) * ex, (vel - om * tmp) * ex];
  }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function soft(x) { return x * x * x * (x * (x * 6 - 15) + 10); }   // eases in and out with zero acceleration at both ends
  function ramp(a, b, x) { return soft(clamp01((x - a) / (b - a))); }
  function wrap(a) { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; }

  // ───────── the fold ─────────
  // Which residues are helix and which are loop. A labelled part of four or more residues is a helix; everything
  // else is loop. With no labels at all the chain is cut into equal helices joined by three-residue loops.
  function elements(parts, N) {
    var ss = [], i, k;
    for (i = 0; i < N; i++) ss.push(0);
    var named = parts.filter(function (p) { return p.named && p.len >= 4; });
    if (named.length) named.forEach(function (p) { for (i = p.start; i < p.start + p.len; i++) ss[i] = 1; });
    else if (N < 14) for (i = 0; i < N; i++) ss[i] = 1;
    else {
      var nh = N <= 50 ? 3 : N <= 84 ? 4 : 5, loop = 3, body = N - loop * (nh - 1), base = Math.floor(body / nh), at = 0;
      for (k = 0; k < nh; k++) {
        var len = base + (k >= nh - (body - base * nh) ? 1 : 0);
        for (i = at; i < at + len; i++) ss[i] = 1;
        at += len + loop;
      }
    }
    // two helices that touch (no loop residue between two labelled parts) each give one residue to the loop
    for (k = 0; k < parts.length - 1; k++) {
      var e0 = parts[k].start + parts[k].len - 1;
      if (ss[e0] && ss[e0 + 1] && parts[k].named && parts[k + 1].named) { ss[e0] = 0; ss[e0 + 1] = 0; }
    }
    var hs = [];
    for (i = 0; i < N; i++) if (ss[i] && (i === 0 || !ss[i - 1])) { for (k = i; k < N && ss[k]; k++); hs.push({ a: i, n: k - i }); }
    if (!hs.length) hs.push({ a: 0, n: N });
    return hs;
  }

  // The folded backbone as a continuous curve: at(s) for any s between 0 and N-1 (s is the residue index).
  function buildFold(parts, N) {
    var HR = 2.3, RISE = 1.5, STEP = 100 * Math.PI / 180, D = 9.6, TAIL = 3.3;
    var hs = elements(parts, N), nh = hs.length, k, i;
    // Where the helices stand, seen from above. Up to four stand in a ring (a pair, a triangle, a square). Five to seven
    // pack the way real bundles do, the longest in the middle and the others around it, each 9.6 Å from its neighbours.
    var R = nh === 1 ? 0 : nh === 2 ? D / 2 : D / (2 * Math.sin(Math.PI / nh)), th;
    if (nh >= 5 && nh <= 7) {
      var mid = 0, placed = 0;
      for (k = 1; k < nh; k++) if (hs[k].n > hs[mid].n) mid = k;
      th = 0;
      for (k = 0; k < nh; k++) {
        if (k === mid) { hs[k].cx = 0; hs[k].cz = 0; continue; }
        if (placed++) th += (k - 1 === mid && nh < 7 ? 2 : 1) * Math.PI / 3;   // the chain crosses the middle to the far side
        hs[k].cx = D * Math.cos(th); hs[k].cz = D * Math.sin(th);
      }
    } else for (k = 0; k < nh; k++) { th = 2 * Math.PI * k / nh + 0.5; hs[k].cx = R * Math.cos(th); hs[k].cz = R * Math.sin(th); }
    for (k = 0; k < nh; k++) hs[k].dir = k % 2 === 0 ? 1 : -1;
    // Where a loop leaves one helix and meets the next, both helices run along the line that joins their axes, so the
    // chain passes from one to the other in a single smooth S. That fixes the angle at which each helix starts and ends.
    for (k = 0; k < nh - 1; k++) {
      var tq = Math.atan2(hs[k + 1].cz - hs[k].cz, hs[k + 1].cx - hs[k].cx);
      hs[k].ae = tq - hs[k].dir * Math.PI / 2; hs[k + 1].as = tq + hs[k].dir * Math.PI / 2;
    }
    for (k = 0; k < nh; k++) {
      var h = hs[k];
      if (h.as != null && h.ae != null) {
        // The twist that such a helix needs between its two ends is met by letting it end a residue earlier or later
        // and spreading what little is left over its residues (a few degrees each at most).
        var best = null, opts2 = [h.n, h.n - 1, h.n + 1, h.n - 2];
        opts2.forEach(function (n) {
          if (n < 4) return;
          if (n > h.n && (k === nh - 1 || hs[k + 1].a - (h.a + n) < 2)) return;
          var err = wrap(h.dir * (h.ae - h.as) - STEP * (n - 1));
          if (!best || Math.abs(err) < Math.abs(best.err) - 0.02) best = { n: n, err: err };
        });
        // (a helix of two or three residues has no such choice: it keeps its length and takes what twist it can)
        if (!best) best = { n: h.n, err: Math.max(-0.5, Math.min(0.5, wrap(h.dir * (h.ae - h.as) - STEP * (h.n - 1)) / Math.max(1, h.n - 1))) * (h.n - 1) };
        h.n = best.n; h.st = STEP + (h.n > 1 ? best.err / (h.n - 1) : 0); h.a0 = h.as;
      } else if (h.ae != null) { h.st = STEP; h.a0 = h.ae - h.dir * STEP * (h.n - 1); }
      else { h.st = STEP; h.a0 = h.as != null ? h.as : 0; }
      h.b = h.a + h.n - 1;
    }
    // Each helix starts at the height where the one before it ended, so that a loop is a short turn back. Helices of
    // different lengths would then pile up at one end, so each also moves a little way towards the middle of the bundle.
    var lvl = 0, low = 0, high = 0, SHIFT = 4.5;
    for (k = 0; k < nh; k++) { hs[k].y0 = lvl; lvl += hs[k].dir * (hs[k].n - 1) * RISE; low = Math.min(low, lvl); high = Math.max(high, lvl); }
    for (k = 0; k < nh; k++) {
      var off = (low + high) / 2 - (hs[k].y0 + hs[k].dir * (hs[k].n - 1) * RISE / 2);
      hs[k].y0 += Math.max(-SHIFT, Math.min(SHIFT, off));
    }
    // a point of a helix; the fourth and fifth numbers say which way that point faces out from the helix's own axis
    function hel(h, j) {
      var a = h.a0 + h.dir * h.st * j;
      return [h.cx + HR * Math.cos(a), h.y0 + h.dir * RISE * j, h.cz + HR * Math.sin(a), Math.cos(a), Math.sin(a)];
    }
    function tan(h, j) {
      var a = h.a0 + h.dir * h.st * j, t = [-HR * h.dir * h.st * Math.sin(a), h.dir * RISE, HR * h.dir * h.st * Math.cos(a)];
      var m = Math.hypot(t[0], t[1], t[2]);
      return [t[0] / m, t[1] / m, t[2] / m];
    }
    // loops: cubic curves that leave and arrive along the helices' own directions
    var loops = [];
    for (k = 0; k < nh - 1; k++) {
      var p0 = hel(hs[k], hs[k].n - 1), p1 = hel(hs[k + 1], 0), t0 = tan(hs[k], hs[k].n - 1), t1 = tan(hs[k + 1], 0);
      var nl = hs[k + 1].a - hs[k].b - 1, arm = Math.max(0.4 * Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), 0.75 * nl, 2.4);
      loops.push([p0, [p0[0] + t0[0] * arm, p0[1] + t0[1] * arm, p0[2] + t0[2] * arm], [p1[0] - t1[0] * arm, p1[1] - t1[1] * arm, p1[2] - t1[2] * arm], p1]);
    }
    function bez(B, u) {
      var v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
      var w = Math.abs(1 - 2 * u), g = w * w * w;               // a loop faces no way in particular, except where it leaves a helix
      return [a * B[0][0] + b * B[1][0] + c * B[2][0] + d * B[3][0], a * B[0][1] + b * B[1][1] + c * B[2][1] + d * B[3][1], a * B[0][2] + b * B[1][2] + c * B[2][2] + d * B[3][2],
        g * (u < 0.5 ? B[0][3] : B[3][3]), g * (u < 0.5 ? B[0][4] : B[3][4])];
    }
    // A loop is covered at an even pace: `far` holds, for each loop, how far along the curve each of LT + 1 evenly
    // spaced parameter values lies, and even() turns a part of the loop's length back into a parameter value. (Left
    // to the curve's own parameter the samples crowd together wherever it slows down, and a tube drawn from pieces
    // shorter than a pixel shows every one of them.)
    var LT = 48, far0 = loops.map(function (B) {
      var t = [0], was = bez(B, 0), j, q;
      for (j = 1; j <= LT; j++) { q = bez(B, j / LT); t.push(t[j - 1] + Math.hypot(q[0] - was[0], q[1] - was[1], q[2] - was[2])); was = q; }
      return t;
    });
    function even(k2, f) {
      var t = far0[k2], want = f * t[LT], j = 1;
      while (j < LT && t[j] < want) j++;
      return (j - 1 + (want - t[j - 1]) / ((t[j] - t[j - 1]) || 1)) / LT;
    }
    function raw(s) {
      var first = hs[0], last = hs[nh - 1], p, t, q;
      if (s < first.a) { p = hel(first, 0); t = tan(first, 0); q = (first.a - s) * TAIL; return [p[0] - t[0] * q, p[1] - t[1] * q, p[2] - t[2] * q, 0, 0]; }
      if (s > last.b) { p = hel(last, last.n - 1); t = tan(last, last.n - 1); q = (s - last.b) * TAIL; return [p[0] + t[0] * q, p[1] + t[1] * q, p[2] + t[2] * q, 0, 0]; }
      for (var k2 = 0; k2 < nh; k2++) {
        if (s <= hs[k2].b) return hel(hs[k2], s - hs[k2].a);
        if (s < hs[k2 + 1].a) return bez(loops[k2], even(k2, (s - hs[k2].b) / (hs[k2 + 1].a - hs[k2].b)));
      }
      return hel(last, last.n - 1);
    }
    // dense samples, centred and scaled so that the farthest point is at distance 1
    var M = (N - 1) * SUB + 1, F = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], m, c, far = 0;
    for (m = 0; m < M; m++) { var q0 = raw(m / SUB); F.push(q0); for (c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], q0[c]); hi[c] = Math.max(hi[c], q0[c]); } }
    if (N === 1) F = [[0, 0, 0, 0, 0]];
    for (m = 0; m < F.length; m++) { for (c = 0; c < 3; c++) F[m][c] -= (lo[c] + hi[c]) / 2; far = Math.max(far, Math.hypot(F[m][0], F[m][1], F[m][2])); }
    for (m = 0; m < F.length; m++) for (c = 0; c < 3; c++) F[m][c] /= far || 1;
    var rc = reaches(F, TUBE);
    return { F: F, ex: rc.ex, ey: rc.ey, left: rc.left, up: rc.up, helices: hs, tube: TUBE };
  }
  // How far a fold reaches on screen, whichever way it is turned (it spins about the vertical and tips within limits)
  // …and how far each sample can stand to the left of the fold's centre and above it (`left`, `up`).
  function reaches(F, tube) {
    var ex = 0, ey = 0, left = [], up = [], m;
    for (m = 0; m < F.length; m++) { left.push(0); up.push(0); }
    for (var ty = 0; ty < 36; ty++) {
      var cy = Math.cos(ty * Math.PI / 18), sy = Math.sin(ty * Math.PI / 18);
      for (var tx = TILT_MIN; tx <= TILT_MAX + 0.001; tx += (TILT_MAX - TILT_MIN) / 4) {
        var cx = Math.cos(tx), sx = Math.sin(tx);
        for (m = 0; m < F.length; m++) {
          var x1 = F[m][0] * cy + F[m][2] * sy, z1 = -F[m][0] * sy + F[m][2] * cy, y2 = F[m][1] * cx - z1 * sx, z2 = F[m][1] * sx + z1 * cx, pp = 1 / (1 - PERSP * z2);
          ex = Math.max(ex, Math.abs(x1 * pp) + tube / 2); ey = Math.max(ey, Math.abs(y2 * pp) + tube / 2);
          left[m] = Math.max(left[m], Math.abs(x1 * pp) + tube / 2); up[m] = Math.max(up[m], -y2 * pp + tube / 2);
        }
      }
    }
    return { ex: ex, ey: ey, left: left, up: up };
  }

  // ───────── a fold from a structure file ─────────
  // The fold can be a real one: the C-alpha trace of a structure file (PDB or mmCIF: a prediction, or the last frame
  // of a simulation) for the very sequence that is shown. readStructure takes the first chain of the first model:
  // its residues, where their C-alpha atoms are, and which of them are helix (the file's own HELIX records; without
  // any, the stretches where the trace has the shape of an alpha-helix).
  var THREE = {
    ALA: 'A', ARG: 'R', ASN: 'N', ASP: 'D', CYS: 'C', GLN: 'Q', GLU: 'E', GLY: 'G', HIS: 'H', ILE: 'I', LEU: 'L', LYS: 'K',
    MET: 'M', PHE: 'F', PRO: 'P', SER: 'S', THR: 'T', TRP: 'W', TYR: 'Y', VAL: 'V', PYL: 'O', SEC: 'U', MSE: 'M',
    HID: 'H', HIE: 'H', HIP: 'H', HSD: 'H', HSE: 'H', HSP: 'H', CYX: 'C', CYM: 'C', ASH: 'D', GLH: 'E', LYN: 'K',
  };
  function readStructure(text) {
    var seq = [], ca = [], num = [], hel = [], lines = String(text || '').split(/\r?\n/), i, ln, res, key, last = null, ch, chain = null, done = false;
    if (/^[ \t]*_atom_site\./m.test(text)) {
      var cols = [], model = null, tk, mdl;
      var get = function (n) { var c = cols.indexOf(n); return c < 0 || tk[c] == null ? '' : tk[c].replace(/^['"]|['"]$/g, ''); };
      for (i = 0; i < lines.length; i++) {
        ln = lines[i];
        if (/^\s*_atom_site\.\S+\s*$/.test(ln)) { cols.push(ln.trim().slice(11)); continue; }
        if (!cols.length) continue;
        if (!ln.trim() || /^\s*(#|_|loop_|data_)/.test(ln)) { if (seq.length) break; cols = []; continue; }
        tk = ln.match(/'[^']*'|"[^"]*"|\S+/g) || [];
        if (tk.length < cols.length || (get('label_atom_id') || get('auth_atom_id')) !== 'CA') continue;
        res = (get('label_comp_id') || get('auth_comp_id')).toUpperCase();
        if (!THREE[res]) continue;
        ch = get('label_asym_id') || get('auth_asym_id'); mdl = get('pdbx_PDB_model_num');
        if (chain === null) { chain = ch; model = mdl; }
        if (ch !== chain || mdl !== model) continue;
        key = get('label_seq_id') + '|' + get('auth_seq_id') + '|' + get('pdbx_PDB_ins_code');
        if (key === last && /\d/.test(key) && !/^[.?]?$/.test(get('label_alt_id'))) continue;   // a residue given in alternate positions: the first of them
        last = key;
        seq.push(THREE[res]); ca.push([parseFloat(get('Cartn_x')), parseFloat(get('Cartn_y')), parseFloat(get('Cartn_z'))]);
      }
    } else {
      for (i = 0; i < lines.length; i++) {
        ln = lines[i]; var rec = ln.slice(0, 6);
        if (rec === 'HELIX ') { hel.push([ln.charAt(19), parseInt(ln.slice(21, 25), 10), parseInt(ln.slice(33, 37), 10)]); continue; }
        if ((rec === 'ENDMDL' || rec.slice(0, 3) === 'TER') && seq.length) { done = true; continue; }
        if (done || (rec !== 'ATOM  ' && rec !== 'HETATM') || ln.slice(12, 16).trim() !== 'CA') continue;
        res = ln.slice(17, 20).trim().toUpperCase();
        if (!THREE[res]) continue;
        ch = ln.charAt(21);
        if (chain === null) chain = ch;
        if (ch !== chain) { done = true; continue; }
        key = ln.slice(22, 27);
        if (key === last && ln.charAt(16) !== ' ') continue;      // a residue given in alternate positions: the first of them
        last = key;
        seq.push(THREE[res]); num.push(parseInt(ln.slice(22, 26), 10));
        ca.push([parseFloat(ln.slice(30, 38)), parseFloat(ln.slice(38, 46)), parseFloat(ln.slice(46, 54))]);
      }
    }
    // every coordinate a number, and one a structure could have (no file is trusted to hold sensible numbers)
    for (i = 0; i < ca.length; i++) if (!(Math.abs(ca[i][0]) < 1e6 && Math.abs(ca[i][1]) < 1e6 && Math.abs(ca[i][2]) < 1e6)) return null;
    if (ca.length < 4) return null;
    var helix = null;
    hel = hel.filter(function (h) { return (h[0] === chain || h[0] === ' ' || chain === ' ') && h[2] >= h[1]; });
    if (hel.length && hel.length * num.length <= 5e7) {
      helix = ca.map(function () { return 0; });
      hel.forEach(function (h) { for (i = 0; i < num.length; i++) if (num[i] >= h[1] && num[i] <= h[2]) helix[i] = 1; });
      if (helix.indexOf(1) < 0) helix = null;                     // records that name none of this chain's residues say nothing about it
    }
    return { seq: seq.join(''), ca: ca, helix: helix || helixByShape(ca) };
  }
  // Is the structure one of this sequence? Residue for residue; lysine and cysteine may stand for the pyrrolysine (O)
  // and selenocysteine (U) that structure tools do not take.
  function fits(st, seq) {
    if (!st || st.seq.length !== seq.length) return false;
    for (var i = 0; i < seq.length; i++) {
      var a = seq[i], b = st.seq.charAt(i);
      if (a !== b && !(a === 'O' && b === 'K') && !(a === 'U' && b === 'C')) return false;
    }
    return true;
  }
  // Helix from the C-alpha trace alone: five residues in a row are helix where they stand to one another as they do
  // in an alpha-helix (5.5 Å two apart, 5.2 Å three apart, 6.2 Å four apart, and a right-handed turn of about 50°).
  function helixByShape(ca) {
    var n = ca.length, h = [], i, k;
    function d(a, b) { return Math.hypot(ca[a][0] - ca[b][0], ca[a][1] - ca[b][1], ca[a][2] - ca[b][2]); }
    function turn(a) {                                         // the dihedral angle of four residues in a row, in degrees
      var p = ca[a], q = ca[a + 1], r = ca[a + 2], s = ca[a + 3];
      var b1 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], b2 = [r[0] - q[0], r[1] - q[1], r[2] - q[2]], b3 = [s[0] - r[0], s[1] - r[1], s[2] - r[2]];
      var n1 = cross(b1, b2), n2 = cross(b2, b3), l2 = Math.hypot(b2[0], b2[1], b2[2]);
      return Math.atan2(l2 * (b1[0] * n2[0] + b1[1] * n2[1] + b1[2] * n2[2]), n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2]) * 180 / Math.PI;
    }
    for (i = 0; i < n; i++) h.push(0);
    for (i = 0; i + 4 < n; i++) {
      var d2 = d(i, i + 2), d2b = d(i + 2, i + 4), d3 = d(i, i + 3), d3b = d(i + 1, i + 4), d4 = d(i, i + 4), t1 = turn(i), t2 = turn(i + 1);
      if (d2 > 4.7 && d2 < 6.1 && d2b > 4.7 && d2b < 6.1 && d3 > 4.2 && d3 < 6.2 && d3b > 4.2 && d3b < 6.2 && d4 > 5.2 && d4 < 7.3 && t1 > 25 && t1 < 85 && t2 > 25 && t2 < 85)
        for (k = i; k <= i + 4; k++) h[k] = 1;
    }
    // The residue at each end of such a stretch only leads into the helix; and what is left under four residues is a turn, not a helix.
    var out = h.slice();
    for (i = 0; i < n; i++) if (h[i] && !(h[i - 1] && h[i + 1])) out[i] = 0;
    for (i = 0; i < n; i++) if (out[i] && !out[i - 1]) { for (k = i; k < n && out[k]; k++); if (k - i < 4) for (; i < k; i++) out[i] = 0; i = k; }
    return out;
  }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  // The backbone of such a structure as a continuous curve, sampled like buildFold's. Helices follow the C-alpha
  // atoms themselves, so they keep the turn and the handedness they have in the file; everything else follows a
  // smoothed path between them, as in a structure figure. The structure is stood on end (its longest dimension
  // upright, the N-terminus towards the top) and is never mirrored on screen. The canvas draws y downwards, so its
  // axes (x right, y down, z towards the reader) are a left-handed set: the third axis is taken reversed for that.
  function buildReal(st) {
    var ca = st.ca, N = ca.length, i, j, c, m, mean = [0, 0, 0], C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (i = 0; i < N; i++) for (c = 0; c < 3; c++) mean[c] += ca[i][c] / N;
    for (i = 0; i < N; i++) for (c = 0; c < 3; c++) for (j = 0; j < 3; j++) C[c][j] += (ca[i][c] - mean[c]) * (ca[i][j] - mean[j]);
    // principal axes (Jacobi rotations on the 3 × 3 matrix of second moments)
    var V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], sweep, p, q;
    for (sweep = 0; sweep < 24; sweep++) for (p = 0; p < 2; p++) for (q = p + 1; q < 3; q++) {
      if (Math.abs(C[p][q]) < 1e-12) continue;
      var th = 0.5 * Math.atan2(2 * C[p][q], C[q][q] - C[p][p]), co = Math.cos(th), si = Math.sin(th), a, b;
      for (j = 0; j < 3; j++) { a = C[j][p]; b = C[j][q]; C[j][p] = co * a - si * b; C[j][q] = si * a + co * b; }
      for (j = 0; j < 3; j++) { a = C[p][j]; b = C[q][j]; C[p][j] = co * a - si * b; C[q][j] = si * a + co * b; }
      for (j = 0; j < 3; j++) { a = V[j][p]; b = V[j][q]; V[j][p] = co * a - si * b; V[j][q] = si * a + co * b; }
    }
    var ord = [0, 1, 2].sort(function (u, v) { return C[v][v] - C[u][u]; });
    // The figure's own axes: x to the right, y DOWN the screen (as the canvas counts), z towards the reader. Seen by
    // the reader that is a left-handed set, so the structure's axes are taken in the matching order (z = y × x):
    // with z = x × y every helix would come out as its mirror image.
    var ay = [V[0][ord[0]], V[1][ord[0]], V[2][ord[0]]], ax = [V[0][ord[1]], V[1][ord[1]], V[2][ord[1]]], az = cross(ay, ax);
    var P = ca.map(function (r) { var v = [r[0] - mean[0], r[1] - mean[1], r[2] - mean[2]]; return [v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2], v[0] * ay[0] + v[1] * ay[1] + v[2] * ay[2], v[0] * az[0] + v[1] * az[1] + v[2] * az[2]]; });
    var top = 0;
    for (i = 0; i < N; i++) top += P[i][1] * (i < N / 2 ? 1 : -1);
    if (top > 0) P.forEach(function (r) { r[0] = -r[0]; r[1] = -r[1]; });     // half a turn about the line of sight
    // …and of the two sides it can then show first, always the same one, however the file happens to be turned
    var lean = 0;
    for (i = 0; i < N; i++) lean += P[i][0] * (i < N / 2 ? 1 : -1);
    if (lean < 0) P.forEach(function (r) { r[0] = -r[0]; r[2] = -r[2]; });    // half a turn about the vertical
    // how much of a helix each residue is: 1 inside one, 0 outside, a half at its two ends
    var hw = [];
    for (i = 0; i < N; i++) hw.push(st.helix[i] ? (st.helix[i - 1] && st.helix[i + 1] ? 1 : 0.5) : 0);
    function pt(k) { return k < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1], 2 * P[0][2] - P[1][2]] : k > N - 1 ? [2 * P[N - 1][0] - P[N - 2][0], 2 * P[N - 1][1] - P[N - 2][1], 2 * P[N - 1][2] - P[N - 2][2]] : P[k]; }
    function at(s) {
      var i0 = Math.min(N - 2, Math.floor(s)), f = s - i0, f2 = f * f, f3 = f2 * f, p0 = pt(i0 - 1), p1 = pt(i0), p2 = pt(i0 + 1), p3 = pt(i0 + 2);
      var h = hw[i0] + (hw[i0 + 1] - hw[i0]) * f2 * (3 - 2 * f), out = [], k, thru, near;
      for (k = 0; k < 3; k++) {
        thru = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * f3);   // through the atoms
        near = ((1 - f) * (1 - f) * (1 - f) * p0[k] + (3 * f3 - 6 * f2 + 4) * p1[k] + (-3 * f3 + 3 * f2 + 3 * f + 1) * p2[k] + f3 * p3[k]) / 6;                // smoothed
        out.push(near + (thru - near) * h);
      }
      out.push(h);
      return out;
    }
    var M = (N - 1) * SUB + 1, F = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], far = 0;
    for (m = 0; m < M; m++) { var q0 = at(m / SUB); F.push(q0); for (c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], q0[c]); hi[c] = Math.max(hi[c], q0[c]); } }
    // which way each point of a helix faces out from the helix's own axis: away from where the curve bends to
    var face = [];
    for (m = 0; m < M; m++) {
      var u = F[Math.max(0, m - SUB)], w = F[Math.min(M - 1, m + SUB)], o = [2 * F[m][0] - u[0] - w[0], 2 * F[m][1] - u[1] - w[1], 2 * F[m][2] - u[2] - w[2]], l = Math.hypot(o[0], o[1], o[2]) || 1, hh = F[m][3];
      face.push([o[0] / l * hh, o[2] / l * hh, o[1] / l * hh]);
    }
    for (m = 0; m < M; m++) { for (c = 0; c < 3; c++) F[m][c] -= (lo[c] + hi[c]) / 2; far = Math.max(far, Math.hypot(F[m][0], F[m][1], F[m][2])); }
    for (m = 0; m < M; m++) { for (c = 0; c < 3; c++) F[m][c] /= far || 1; F[m][3] = face[m][0]; F[m][4] = face[m][1]; F[m][5] = face[m][2]; }
    var hs = [];
    for (i = 0; i < N; i++) if (st.helix[i] && !st.helix[i - 1]) { for (j = i; j < N && st.helix[j]; j++); hs.push({ a: i, n: j - i }); }
    // the tube is as thick, measured against the chain itself, as in the drawn fold (about 1.3 Å), within what still reads on a small screen
    var tube = Math.max(0.05, Math.min(0.105, TUBE_A / (far || 1))), rc = reaches(F, tube);
    return { F: F, ex: rc.ex, ey: rc.ey, left: rc.left, up: rc.up, helices: hs, tube: tube, real: true, size: far };
  }

  function init(opts) {
    var canvas = opts.canvas, hero = opts.hero, tip = opts.tip, ctx = canvas.getContext('2d');
    var textEl = hero.querySelector ? hero.querySelector('.hero-text') : null;
    // parts: [{ residues: 'WONTAEKOH', label: function () { return 'Name'; }, named: true }, …]
    // (`named` says whether the part is a word at all; without it, a part is a word when its label is not empty now)
    var seq = [], parts = [];
    function note(pt) { var t = pt && pt.label; return String((typeof t === 'function' ? t() : t) || '').trim(); }
    (opts.parts || []).forEach(function (p) {
      var r = String(p.residues || '').toUpperCase().split('').filter(function (c) { return AA[c]; });
      if (!r.length) return;
      parts.push({ start: seq.length, len: r.length, label: p.label, named: p.named != null ? !!p.named : !!note(p) });
      seq = seq.concat(r);
    });
    if (!seq.length) { seq = 'PROTEIN'.split(''); parts = []; }
    // The fold: the structure file's, when there is one and it is a structure of this very sequence; otherwise the
    // drawn one (one helix to a word).
    // Whatever the file holds, it cannot break the page: anything that is not a chain with a sensible extent is passed over.
    var N = seq.length, NM = Math.max(1, N - 1), fold = null;
    try {
      var given = opts.structure ? readStructure(opts.structure) : null;
      if (fits(given, seq)) fold = buildReal(given);
      if (fold && !(fold.size > 1 && fold.size < 4 * N && isFinite(fold.ex + fold.ey))) fold = null;
    } catch (err) { fold = null; }
    if (!fold) fold = buildFold(parts, N);
    var F = fold.F, M = F.length, tube = fold.tube;
    // Words and linkers. A labelled part is a word; an unlabelled part is a linker (with no labels at all, every
    // part is a word). `pre` is how many linker residues come between a word and the word before it.
    var hasNote = parts.some(function (p) { return p.named; });
    var words = [], lead = 0, trail = 0;
    (function () {
      var gap = 0;
      parts.forEach(function (p) {
        if (!p.named && hasNote) { gap += p.len; return; }
        if (!words.length) lead = gap;
        words.push({ a: p.start, n: p.len, pre: words.length ? gap : 0 });
        gap = 0;
      });
      trail = gap;
      if (!words.length) words.push({ a: 0, n: N, pre: 0 });
    })();
    var nWords = words.length, WORD = [];
    words.forEach(function (w) { for (var i = w.a; i < w.a + w.n; i++) WORD[i] = true; });

    var W = 0, H = 0, dpr = 1, unf = [], capLim = [], UX = [], UY = [], UD = [], UZ = [], spacing = 30, rb = 10, showNote = true, rim = [], rimM = 0, fx = 0, fy = 0, scale = 100, cramped = false;
    var target = 0, e = 0, ev = 0, t0 = performance.now(), visible = true;
    var rotY = 0.6, rotX = REST_X, toY = 0.6, toX = REST_X, vY = 0, vX = 0, flick = 0;
    var dragging = false, lastX = 0, lastY = 0, lastMove = 0, pointer = null, over = false, mouse = false, overX = 0, overY = 0;
    var lookX = 0, lookY = 0, lookVX = 0, lookVY = 0;
    var P = [], Q = [], OX = [], OY = [], HX = [], HY = [], HOX = [], HOY = [], BENT = [], FS = [], TURN = [], col = null, colTo = {}, spin = 0, spinSpeed = 0, lastT = 0, hov = [];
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

    // ───────── layout: everything is placed in what the text, the top strip and the foot of the screen leave free ─────────
    function beadR(sp) { return Math.max(0.36 * sp, Math.min(R_MIN, 0.47 * sp)); }
    // The measures of a layout at one bead spacing. A line's return path is the far side of a turn of the coil
    // (see loopPath): `rho` is the radius of the short bend at each of its ends, `pitch` the distance from one
    // line to the next. With captions the pitch leaves room for them between a line and the path under it.
    function geo(sp, notes) {
      var r = beadR(sp), rs = r * (1 - DEEP), rho = Math.max(rs + 2, 0.55 * sp);
      var pitch = notes ? 2 * r + CAP + 2 * rs + 0.75 * sp : Math.max(2 * (r + rs + 5), 1.9 * sp);
      return { r: r, rs: rs, rho: rho, pitch: pitch, padL: Math.max(r, rho + 0.8 * r), padR: Math.max(r, rho + 0.8 * r) };
    }
    // from a word's last bead to the next word's first on the same line, in bead spacings
    function inl(pre) { return pre ? 2 * JOIN + LS * (pre - 1) : 1; }
    // a line holding words i..j: from its first bead to its last, in bead spacings
    function rowLen(i, j) {
      var u = 0, k;
      for (k = i; k <= j; k++) u += words[k].n - 1 + (k > i ? inl(words[k].pre) : 0);
      if (i === 0 && lead) u += JOIN + LS * (lead - 1);
      if (j === nWords - 1 && trail) u += JOIN + LS * (trail - 1);
      return u;
    }
    // The best way to set the words on n lines: the one whose longest line is shortest.
    function pack(n) {
      var best = null;
      (function go(i, left, rows, longest) {
        if (best && longest >= best.longest) return;
        if (left === 1) {                                              // the last line takes all that is left
          var lg = Math.max(longest, rowLen(i, nWords - 1));
          if (!best || lg < best.longest) best = { longest: lg, rows: rows.concat([[i, nWords - 1]]) };
          return;
        }
        for (var j = i; j <= nWords - left; j++) go(j + 1, left - 1, rows.concat([[i, j]]), Math.max(longest, rowLen(i, j)));
      })(0, n, [], 0);
      return best;
    }
    // n lines in a region: the widest bead spacing at which every line, with its turns, fits the width and all the
    // lines fit the height. Null when that spacing would be under minSp (unless `force`, which then closes the lines up).
    function fit(reg, n, minSp, notes, force) {
      if (n > nWords) return null;
      var rw = reg.x1 - reg.x0, rh = reg.y1 - reg.y0, pk = pack(n), i, q, g, sp = spCap, h;
      if (!pk) return null;
      var lens = pk.rows.map(function (x) { return rowLen(x[0], x[1]); });
      function room(g2) {
        var lim = spCap;
        for (i = 0; i < n; i++) if (lens[i] > 0) lim = Math.min(lim, (rw - (n > 1 ? g2.padL : g2.r) - (i < n - 1 ? g2.padR : g2.r)) / lens[i]);
        return lim;
      }
      for (q = 0; q < 6; q++) sp = Math.max(4, room(geo(sp, notes)));
      if (room(geo(sp, notes)) < sp - 0.001) {                // the widest spacing at which the lines fit the width, exactly
        var a0 = 4, b0 = sp;
        for (q = 0; q < 30; q++) { var c0 = (a0 + b0) / 2; if (room(geo(c0, notes)) >= c0) a0 = c0; else b0 = c0; }
        sp = a0;
      }
      // too tall at the spacing the width allows: the largest spacing whose lines fit the height (found exactly, so
      // that the letters change smoothly with the size of the window, never in steps that go up and down)
      var lead = reg.lead || 0, tall = function (v) { var g2 = geo(v, notes); return (n - 1) * g2.pitch + 2 * g2.r + (notes ? CAP : 0) + lead * v; };
      if (!force && tall(sp) > rh && sp > minSp) {
        var lo = minSp, hi = sp;
        if (tall(lo) > rh) sp = lo;
        else { for (q = 0; q < 30; q++) { var mid = (lo + hi) / 2; if (tall(mid) <= rh) lo = mid; else hi = mid; } sp = lo; }
      }
      g = geo(sp, notes); h = (n - 1) * g.pitch + 2 * g.r + (notes ? CAP : 0);
      if (lead) { rh -= lead * sp; reg = { x0: reg.x0, x1: reg.x1, y0: reg.y0 + lead * sp, y1: reg.y1 }; }
      if (force && h > rh && n > 1) {
        var k = Math.max((rh - 2 * g.r) / (n - 1), 2 * g.r + 2) / g.pitch;
        if (k < 1) { g.pitch *= k; h = (n - 1) * g.pitch + 2 * g.r; }
      } else if (h > rh + 0.01 || sp < minSp - 0.01) return null;
      return { reg: reg, rows: pk.rows, lens: lens, sp: sp, g: g, h: h, notes: notes };
    }
    // The path from the end of one line (xe, y) round to the start of the next (xs, y + pitch): the far side of one
    // turn of a coil that stands upright and is seen from the front and a little from below. Seen from above, the
    // turn is an ellipse whose near side is the line of words; from the front, its far side is a long arc that
    // falls away from the end of the line, steeply at first, passes behind what is written under the line and comes
    // in behind the start of the next line. A short bend at each end takes the chain out of one line and into the
    // next without a corner. The path is a polyline with, at each point, how far back it lies (z, 0 to 1), the
    // length so far (l) and the same weighted so that the bends count for more (w).
    function loopPath(xe, y, xs, g) {
      var pts = [], k, a, nF = 8, nA = 44, rho = Math.min(g.rho, g.pitch / 2.6);
      var x1 = xe + rho, y1 = y + rho, x2 = xs - rho, y2 = y + g.pitch - rho;       // where the long arc starts and ends
      var cx = (x1 + x2) / 2, A = (x1 - x2) / 2, drop = y2 - y1, sag = 0.9 * drop / Math.PI;
      for (k = 0; k <= nF; k++) { a = -Math.PI / 2 + Math.PI / 2 * k / nF; pts.push({ x: xe + rho * Math.cos(a), y: y1 + rho * Math.sin(a), z: 0, arc: k > 0 }); }
      for (k = 1; k <= nA; k++) { a = Math.PI * k / nA; pts.push({ x: cx + A * Math.cos(a), y: y1 + sag * Math.sin(a) + drop * a / Math.PI, z: Math.sin(a), arc: k <= 9 || k > nA - 9 }); }
      for (k = 1; k <= nF; k++) { a = Math.PI - Math.PI / 2 * k / nF; pts.push({ x: xs + rho * Math.cos(a), y: y2 + rho * Math.sin(a), z: 0, arc: true }); }
      pts[0].l = pts[0].w = 0;
      for (k = 1; k < pts.length; k++) {
        var d = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
        pts[k].l = pts[k - 1].l + d; pts[k].w = pts[k - 1].w + d * (pts[k].arc ? ARCW : 1);
      }
      return { pts: pts, len: pts[pts.length - 1].l, bend: Math.PI * rho / 2 };
    }
    // a point of such a path, by length (key 'l') or by weighted length (key 'w'): [x, y, depth, l, w, z]
    // (depth is what the beads show of z: how much smaller and dimmer they are. A linker's beads are small all the
    // way, and smallest where the turn is furthest back.)
    function onPath(path, key, v) {
      var pts = path.pts, k = 1, t, l, z;
      while (k < pts.length - 1 && pts[k][key] < v) k++;
      t = clamp01((v - pts[k - 1][key]) / ((pts[k][key] - pts[k - 1][key]) || 1));
      l = pts[k - 1].l + (pts[k].l - pts[k - 1].l) * t; z = pts[k - 1].z + (pts[k].z - pts[k - 1].z) * t;
      return [pts[k - 1].x + (pts[k].x - pts[k - 1].x) * t, pts[k - 1].y + (pts[k].y - pts[k - 1].y) * t,
        soft(clamp01(l / (1.5 * path.bend))) * soft(clamp01((path.len - l) / (1.5 * path.bend))) * (0.6 + 0.4 * z), l, pts[k - 1].w + (pts[k].w - pts[k - 1].w) * t, z];
    }
    // the text block's children as they will stand once settled (the text slides into place as the page opens):
    // [right, bottom] of what is written in each, from the top down, in the canvas's own coordinates, and whether it is
    // the name or comes after it
    // how tall a line's letters are (from the top of the highest to the foot of the lowest the font allows), per pixel
    // of its size, in el's font; 0 where the browser cannot say
    var mctx = null;
    function letterRatio(el) {
      try {
        var cs = getComputedStyle(el), m;
        if (!mctx) mctx = document.createElement('canvas').getContext('2d');
        mctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' 100px ' + cs.fontFamily;
        m = mctx.measureText('Hg');
        return m.fontBoundingBoxAscent > 0 ? (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 100 : 0;
      } catch (e) { return 0; }
    }
    function settled() {
      var r = canvas.getBoundingClientRect(), rg = document.createRange(), out = [], i, el, kr, bx, op, opr, seen = 0;
      for (i = 0; i < textEl.children.length; i++) {
        el = textEl.children[i]; rg.selectNodeContents(el); kr = rg.getBoundingClientRect();
        if (!kr.width || !kr.height) continue;
        bx = el.getBoundingClientRect(); op = el.offsetParent; opr = op ? op.getBoundingClientRect() : null;
        seen = el.tagName === 'H1' ? 2 : seen ? 1 : 0;
        out.push([kr.right - r.left - (opr ? bx.left - (opr.left + op.clientLeft + el.offsetLeft) : 0),
          kr.bottom - r.top - (opr ? bx.top - (opr.top + op.clientTop + el.offsetTop) : 0), seen, el,
          opr ? opr.top + op.clientTop + el.offsetTop - r.top : bx.top - r.top]);
      }
      return out;
    }
    // ───────── a change of layout: one picture turns into the other ─────────
    // When the window changes size the chain follows it at once, as long as its layout changes no more than the window
    // does (dragging its edge). Where it changes more (the chain moving from under the text to beside it, or back; the
    // text growing or shrinking with it), the text and the chain move from what is drawn to their new places together,
    // over TW seconds, setting off gently and settling gently: the chain changes its shape on the way and the text its
    // place and size, so that the one picture turns into the other. Nothing is hidden on the way and nothing passes over
    // the text: the chain goes round it (see plan). `tw` holds where the two set off from, where they go, and when.
    var tw = null, TW = 1, noteA = 1, capW = 0;
    function snap() {
      return { x: UX.slice(), y: UY.slice(), d: UD.slice(), z: UZ.slice(), u: unf.map(function (a) { return a.slice(); }),
        sp: spacing, rb: rb, sc: scale, fx: fx, fy: fy, cl: capLim.slice(), nt: noteA, cw: capW };
    }
    // The text block, part by part (each button on its own), as the page lays it out: where it stands (l, t), how large
    // it is (s: a line's letters, a button's height) and where what it writes lies in it (k: a box [left, top, right,
    // bottom] for each of its lines, or the button), in the canvas's own coordinates. Read with nothing moved (see layout).
    var txtLast = null, txtSig = null;
    function txtRead() {
      var out = [], rg = document.createRange(), base = canvas.offsetParent;
      if (!textEl || !base) return out;
      [].forEach.call(textEl.children, function (el) {
        var kids = el.children.length && [].every.call(el.children, function (c) { return /^(A|BUTTON)$/.test(c.tagName); });
        (kids ? [].slice.call(el.children) : [el]).forEach(function (c) {
          var l = -canvas.offsetLeft, t = -canvas.offsetTop, n = c, b, k, s;
          while (n && n !== base) { l += n.offsetLeft; t += n.offsetTop; n = n.offsetParent; }
          if (!n || !c.offsetHeight) return;
          b = c.getBoundingClientRect();
          if (kids) { s = c.offsetHeight; k = [[0, 0, b.width, b.height]]; }
          else {
            rg.selectNodeContents(c); k = [];
            [].forEach.call(rg.getClientRects(), function (q) {
              if (!q.width || !q.height) return;
              var x0 = q.left - b.left, y0 = q.top - b.top, x1 = q.right - b.left, y1 = q.bottom - b.top, j;
              for (j = 0; j < k.length; j++) if (y0 < k[j][3] - 1 && y1 > k[j][1] + 1) break;   // the same line
              if (j < k.length) k[j] = [Math.min(k[j][0], x0), Math.min(k[j][1], y0), Math.max(k[j][2], x1), Math.max(k[j][3], y1)];
              else k.push([x0, y0, x1, y1]);
            });
            if (!k.length) return;
            s = parseFloat(getComputedStyle(c).fontSize) || 16;
          }
          out.push({ el: c, l: l, t: t, s: s, k: k });
        });
      });
      return out;
    }
    // the text as drawn at the part f (0 to 1) of its way from tw.ta to tw.tb: each part moved and scaled from where
    // the page lays it out (`at`); and so set on the page (with no transition of its own while it moves)
    function txtAt(f) {
      return tw.tb.map(function (b) {
        var a = b, i;
        for (i = 0; i < tw.ta.length; i++) if (tw.ta[i].el === b.el) a = tw.ta[i];
        return { el: b.el, l: a.l + (b.l - a.l) * f, t: a.t + (b.t - a.t) * f, s: a.s + (b.s - a.s) * f, at: b };
      });
    }
    function txtSet(list) {
      list.forEach(function (d) {
        var b = d.at, k = d.s / b.s, x = d.l - b.l, y = d.t - b.t;
        d.el.style.transform = Math.abs(x) < 0.01 && Math.abs(y) < 0.01 && Math.abs(k - 1) < 1e-4 ? '' :
          'translate(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px) scale(' + k.toFixed(5) + ')';
      });
    }
    // (while it moves, the part's own transitions of its place, and when it fades in, of its opacity, are set aside; its
    // fading in as the page opens goes on)
    function txtHold(list, on, fade) {
      list.forEach(function (d) {
        var st = d.el.style;
        st.transform = '';
        if (!on) { st.transformOrigin = ''; st.transitionProperty = ''; st.opacity = ''; return; }
        st.transformOrigin = '0 0';
        if (!st.transitionProperty) st.transitionProperty = getComputedStyle(d.el).transitionProperty.split(/\s*,\s*/)
          .filter(function (x) { return x !== 'transform' && x !== 'all' && !(fade && x === 'opacity'); }).join(', ') || 'none';
      });
    }
    function txtFade(list, a) { list.forEach(function (d) { d.el.style.opacity = a < 0.999 ? a.toFixed(3) : ''; }); }
    // the boxes of what the text writes, as drawn so: [left, top, right, bottom], a line at a time
    function txtBoxes(list) {
      var out = [];
      list.forEach(function (d) { var b = d.at, k = d.s / b.s; b.k.forEach(function (q) { out.push([d.l + q[0] * k, d.t + q[1] * k, d.l + q[2] * k, d.t + q[3] * k]); }); });
      return out;
    }
    // Text and chain move together, or one of them a little ahead of the other: MOVES says when the chain starts and
    // ends, and when the text does, as parts of TW. Where the text grows, the chain would rather make room for it
    // first; where it shrinks, the chain would rather follow it into the room it leaves (LATE: how much the plan minds
    // each way, for text that grows, keeps its size, shrinks).
    // When what the text says changes (the other language) it is not moved from where it was, which was other words: it
    // stands where it will be at once, and the chain moves away from it. Where the chain would still be in its way at
    // first, the new words come in only once the chain is clear of them (FADE: when the chain moves and when they come in).
    var MOVES = [[0, 1, 0, 1], [0, 0.75, 0.25, 1], [0.25, 1, 0, 0.75], [0, 0.6, 0.4, 1], [0.4, 1, 0, 0.6]], FADE = [0, 0.6, 0.45, 1];
    var LATE = [[1, 0, 3, 1, 4], [0, 1, 1, 2, 2], [1, 3, 0, 4, 1]];
    // [the chain's part of its way, the text's part of its way, how much of the text shows] at the moment k
    function phase(k) {
      var mv = tw.fade ? FADE : MOVES[tw.o], c = soft(clamp01((k - mv[0]) / (mv[1] - mv[0]))), f = soft(clamp01((k - mv[2]) / (mv[3] - mv[2])));
      return tw.fade ? [c, 1, f] : [c, f, 1];
    }
    // Each point of the chain goes from where it was drawn to its new place along the curve
    //     going up:   x = ax + dx·(1 − (1 − t)^p),  y = ay + dy·t^p              (across first, then up)
    //     going down: x = ax + dx·t^p,              y = ay + dy·(1 − (1 − t)^p)  (down first, then across)
    // (p = 1 is the straight way, and the larger p, the squarer the corner it turns), at an even pace along it.
    var gx = 0, gy = 0, PMAX = 7, GAP = 8, KS = 24;
    function along(ax, ay, dx, dy, p, tab, o, c) {
      var t = p > 1.001 ? pace(tab, o, c) : c, f = 1 - Math.pow(1 - t, p), g = Math.pow(t, p);
      if (dy < 0) { gx = ax + dx * f; gy = ay + dy * g; } else { gx = ax + dx * g; gy = ay + dy * f; }
    }
    function table(tab, o, dx, dy, p) { if (dy < 0) lengths(tab, o, dx, dy, p); else lengths(tab, o, dy, dx, p); }
    // The plan: of the ways in MOVES, the one that keeps every residue clear of what is written (by GAP more than its
    // radius at every moment, and the captions under the words too) with the gentlest curves; each residue gets the
    // smallest p that does, and its neighbours nearly the same, so that the chain moves as one piece. As the window
    // keeps changing on the way, the curves are worked out again for the new places (the way, `only`, kept): they
    // change as little as the places do.
    function plan(only) {
      var a = tw.a, b = tw.b, best = null, o, i, j, n, lo, hi, mid, w, cap = tw.cap = [], grows = 0, late;
      parts.forEach(function (pt) { if (note(pt)) for (i = pt.start; i < pt.start + pt.len; i++) cap[i] = true; });
      tw.tb.forEach(function (d) { for (var q = 0; q < tw.ta.length; q++) if (tw.ta[q].el === d.el) grows += d.s / tw.ta[q].s - 1; });
      late = LATE[grows > 0.05 ? 0 : grows < -0.05 ? 2 : 1];
      var shows = a.nt > 0.01 || b.nt > 0.01;
      function clearOf(i, p, bx, cs, rr, sp) {
        var ax = a.u[i][0], ay = a.u[i][1], dx = b.u[i][0] - ax, dy = b.u[i][1] - ay, j2, c, q, r, y0, y1, h;
        if (p > 1.001) table(rt, 0, dx, dy, p);
        for (j2 = 0; j2 < cs.length; j2++) {
          along(ax, ay, dx, dy, p, rt, 0, cs[j2]); r = rr[j2];
          for (c = 0; c < bx[j2].length; c++) {
            q = bx[j2][c];
            if (gx > q[0] - r && gx < q[2] + r && gy > q[1] - r && gy < q[3] + r) return false;
            if (shows && cap[i]) {                             // the caption under it
              y0 = gy + r - GAP + 5; y1 = y0 + 14; h = sp[j2] / 2 + 4;
              if (gx > q[0] - h && gx < q[2] + h && y1 > q[1] - 4 && y0 < q[3] + 4) return false;
            }
          }
        }
        return true;
      }
      var o0 = only == null ? 0 : only, o1 = only == null && !tw.fade ? MOVES.length : o0 + 1;
      for (o = o0; o < o1; o++) {
        var bx = [], cs = [], rr = [], sp = [], pr = [], cost = late[o], fails = 0;
        tw.o = o;
        for (j = 1; j < KS; j++) {
          var ph = phase(j / KS);
          cs.push(ph[0]); rr.push(a.rb + (b.rb - a.rb) * ph[0] + GAP); sp.push(a.sp + (b.sp - a.sp) * ph[0]); bx.push(ph[2] > 0.02 ? txtBoxes(txtAt(ph[1])) : []);
        }
        for (i = 0; i < N; i++) {
          if (clearOf(i, 1, bx, cs, rr, sp)) { pr.push(1); continue; }
          if (!clearOf(i, PMAX, bx, cs, rr, sp)) { pr.push(PMAX); fails++; continue; }
          lo = 1; hi = PMAX;
          for (n = 0; n < 10; n++) { mid = (lo + hi) / 2; if (clearOf(i, mid, bx, cs, rr, sp)) hi = mid; else lo = mid; }
          pr.push(hi); cost += hi - 1;
        }
        cost += 100 * fails;
        if (!best || cost < best.cost) best = { o: o, p: pr, cost: cost, fails: fails };
      }
      // neighbours of a residue that swings wide swing a little less wide each
      w = best.p;
      for (i = 1; i < N; i++) w[i] = Math.max(w[i], 1 + (w[i - 1] - 1) * 0.85);
      for (i = N - 2; i >= 0; i--) w[i] = Math.max(w[i], 1 + (w[i + 1] - 1) * 0.85);
      tw.o = best.o; tw.fails = best.fails; tw.pm = [];
      for (n = 0; n < M; n++) { var s2 = n / SUB, i0 = Math.min(N - 1, Math.floor(s2)), i1 = Math.min(N - 1, i0 + 1); tw.pm.push(w[i0] + (w[i1] - w[i0]) * (s2 - i0)); }
      tables();
    }
    function tables() {                                      // how far along its curve each point is at each t
      var a = tw.a, b = tw.b, m;
      tw.tab = tw.tab || [];
      for (m = 0; m < M; m++) if (tw.pm[m] > 1.001) table(tw.tab, m * RS, b.x[m] - a.x[m], b.y[m] - a.y[m], tw.pm[m]);
    }
    // draw the state k (0 to 1) of the way from tw.a to tw.b, and set the text as it stands then
    function glide(k) {
      var a = tw.a, b = tw.b, ph = phase(k), c = ph[0], m, i, l = function (p, q) { return p + (q - p) * c; };
      for (m = 0; m < M; m++) {
        along(a.x[m], a.y[m], b.x[m] - a.x[m], b.y[m] - a.y[m], tw.pm[m], tw.tab, m * RS, c);
        UX[m] = gx; UY[m] = gy; UD[m] = l(a.d[m], b.d[m]); UZ[m] = l(a.z[m], b.z[m]);
      }
      spacing = l(a.sp, b.sp); rb = l(a.rb, b.rb); scale = l(a.sc, b.sc); fx = l(a.fx, b.fx); fy = l(a.fy, b.fy);
      noteA = l(a.nt, b.nt); showNote = noteA > 0.01; capW = l(a.cw, b.cw);
      // What the plan has not foreseen (the window still changing on the way) cannot bring the chain onto the text
      // either: a point that would come nearer to what is written than its radius and a little more (or its caption,
      // under it) is held at that distance, on the side it is nearest.
      var bx = ph[2] > 0.02 ? txtBoxes(txtAt(ph[1])) : [], j, q, x, y, r0, cp, dl, dr, du, dd, mn;
      if (bx.length) for (m = 0; m < M; m++) {
        r0 = rb * (1 - DEEP * UD[m]) + 4; cp = showNote && tw.cap[Math.round(m / SUB)] ? 19 : 0;
        for (j = 0; j < bx.length; j++) {
          q = bx[j]; x = UX[m]; y = UY[m];
          if (x <= q[0] - r0 || x >= q[2] + r0 || y <= q[1] - r0 - cp || y >= q[3] + r0) continue;
          dl = x - q[0] + r0; dr = q[2] + r0 - x; du = y - q[1] + r0 + cp; dd = q[3] + r0 - y; mn = Math.min(dl, dr, du, dd);
          if (mn === dl) UX[m] = q[0] - r0; else if (mn === dr) UX[m] = q[2] + r0; else if (mn === du) UY[m] = q[1] - r0 - cp; else UY[m] = q[3] + r0;
        }
      }
      for (i = 0; i < N; i++) unf[i] = [UX[Math.min(M - 1, i * SUB)], UY[Math.min(M - 1, i * SUB)]];
      // where the captions keep left of the chain's way down, as it stands from each line's last residue
      capLim = [];
      words.forEach(function (wd) {
        var e2 = wd.a + wd.n - 1, la = a.cl[wd.a], lb = b.cl[wd.a], ra, rb2;
        if (la == null && lb == null) return;
        ra = la == null ? lb - b.u[e2][0] : la - a.u[e2][0]; rb2 = lb == null ? ra : lb - b.u[e2][0];
        capLim[wd.a] = unf[e2][0] + l(ra, rb2);
      });
      txtSet(txtAt(ph[1])); if (tw.fade) txtFade(tw.tb, ph[2]);
    }
    // The layout last aimed at, and the window it was for. A change of layout that is no more than the window's own
    // change of size (dragging its edge) is followed at once; a jump of the chain or of the text is a change of picture
    // (above). One under way takes up each new aim as the window keeps changing.
    var last = null;
    function centre(st) { var x = 0, y = 0, m; for (m = 0; m < M; m++) { x += st.x[m]; y += st.y[m]; } return [x / M, y / M]; }
    // (a window that changes its size all at once rather than by being dragged, turned or made full screen, is a change
    // of picture whenever the chain moves)
    function drag(a, b) { var dw = Math.hypot(b.w - a.w, b.h - a.h); return dw > 120 ? 0 : dw; }
    function jumps(a, b) {
      var ca = centre(a.s), cb = centre(b.s), dw = drag(a, b);
      return Math.hypot(cb[0] - ca[0], cb[1] - ca[1]) > 30 + 0.6 * dw || Math.abs(b.s.sp - a.s.sp) > 2.5 + 0.15 * dw ||
        // the folded bundle moving from beside the text to under it, or back (a tall window)
        Math.hypot(b.s.fx - a.s.fx, b.s.fy - a.s.fy) > 30 + 0.6 * dw || Math.abs(b.s.sc - a.s.sc) > 0.08 * a.s.sc + 0.6 * dw;
    }
    function txtJumps(a, b, lim) {
      var i, j, p;
      if (!a) return false;
      for (i = 0; i < b.length; i++) {
        for (p = null, j = 0; j < a.length; j++) if (a[j].el === b[i].el) p = a[j];
        if (p && (Math.hypot(b[i].l - p.l, b[i].t - p.t) > lim || Math.abs(b[i].s / p.s - 1) > 0.1)) return true;
      }
      return false;
    }
    // Just past the width where the page sets the text beside the figure, a window too low for that keeps the text on
    // top a little longer (html.hold, style.css): the figure is laid out both ways and the text goes beside it only
    // once that gives its letters at least the size they have under it. So widening a window never makes them smaller.
    // A wide window lower than 561px closes its text up (style.css); the letters there are never larger than with the
    // text as a taller window sets it (html.tall, measured for a moment), so that growing taller never shrinks them.
    var most = Infinity;
    // Where the text block stood at the last layout. The page can move it without changing its size (a class that
    // sets it higher, a style the browser applies a moment late), which the size watch below does not see: each
    // frame looks, and lays the figure out again if it has moved.
    var textAt = '';
    function textPos() { return textEl ? textEl.offsetLeft + ',' + textEl.offsetTop + ',' + textEl.offsetWidth + ',' + textEl.offsetHeight : ''; }
    function layout() {
      var shown = !reduced && UX.length === M && unf.length === N ? snap() : null, now = performance.now(), kt = 0;
      // the text as drawn now (while it moves, it is measured with nothing moved and then set where it was)
      var drawn = txtLast;
      if (tw) { kt = clamp01((now - tw.t) / 1000 / TW); drawn = txtAt(phase(kt)[1]); txtHold(tw.tb, true, tw.fade); }
      var root = document.documentElement, big = textEl && window.matchMedia && matchMedia(BIG).matches;
      var low = big && matchMedia('(max-height: 560px)').matches;
      root.classList.remove('hold'); root.classList.remove('tall'); root.classList.remove('aside'); most = Infinity;
      if (low) { root.classList.add('tall'); place(); most = spacing; root.classList.remove('tall'); }
      place();
      if (big) {
        var beside = spacing, cap = most;
        most = Infinity; root.classList.add('hold'); place();
        if (spacing <= beside + 0.05) { root.classList.remove('hold'); most = cap; place(); }
      }
      // From 800 to 999px wide the text stands on top, unless the figure beside it gets larger letters (html.aside,
      // style.css): a short window, such as a laptop set to a large display scale
      if (textEl && window.matchMedia && matchMedia(ASIDE).matches) {
        // (never larger than with the text as from 1000px up, html.wide, measured for a moment: so that the letters do
        // not get smaller as the window widens past 999px)
        var stacked = spacing;
        root.classList.add('wide'); place(); most = spacing; root.classList.remove('wide');
        root.classList.add('aside'); place();
        if (spacing <= stacked + 0.05) { root.classList.remove('aside'); most = Infinity; place(); }
      }
      textAt = textPos();
      var read = txtRead(), was = last, wasTxt = txtLast, sig = textEl ? textEl.textContent : '', said = txtSig !== null && sig !== txtSig;
      txtSig = sig;
      txtLast = read;
      if (!UX.length) return;
      last = { s: snap(), w: W, h: H };
      // before the first letters have arrived (see `go` below) nothing is seen yet: the figure is simply set anew
      if (!shown || !was || now < t0 + 250) { if (tw) txtHold(tw.tb, false); tw = null; }
      else if (said || !(tw && tw.fade) && (jumps(was, last) || txtJumps(wasTxt, read, 30 + 0.6 * drag(was, last)))) {
        if (tw) txtHold(tw.tb, false);
        tw = { a: shown, b: last.s, t: now, ta: (said ? read : drawn || read).map(function (d) { return { el: d.el, l: d.l, t: d.t, s: d.s }; }), tb: read };
        plan();
        if (said && tw.fails) { tw.fade = true; plan(); }
        txtHold(read, true, tw.fade); glide(0);
      } else if (tw) { tw.b = last.s; tw.tb = read; txtHold(read, true, tw.fade); plan(tw.fade ? null : tw.o); glide(kt); }
    }
    function place() {
      var r = canvas.getBoundingClientRect(), i, k;
      if (r.width < 2 || r.height < 2) return;                 // not on screen yet: keep what there is
      W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      var cw = Math.round(W * dpr), ch = Math.round(H * dpr);
      // A tall tablet held upright has room for larger beads than the widest spacing a laptop's screen gets: the cap
      // grows with the height (from 1100px) and comes in with the width (600 to 800px), so it only ever grows with the window.
      spCap = SP_MAX + Math.min(12, Math.max(0, (H - 1100) * 0.06)) * clamp01((W - 600) / 200);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      var t = textEl ? textEl.getBoundingClientRect() : null, edge = Math.max(20, Math.min(64, W * 0.05));
      // the frame is the text's own left edge, mirrored on the right; the narrowest phones give the figure a little more
      // (from 360px down to 348px a little at a time, so that the room across only ever grows with the window)
      var base = t ? Math.max(edge, t.left - r.left) : edge, gut = Math.min(base, Math.max(14, 14 + (W - 348) / 2));
      var keep = opts.clear ? opts.clear() : null, ST = keep && keep.top > 0 ? keep.top : SAFE_TOP, SB = keep && keep.bottom > 0 ? keep.bottom : SAFE_BOTTOM;
      var tR = t ? t.right - r.left : W * 0.5, tT = t ? t.top - r.top : ST, tB = t ? t.bottom - r.top : H * 0.45;
      // Where the page sets the text beside the figure (style.css), the folded figure has its own area there and may
      // reach a little past the frame, towards the edge of a wide screen
      var held = document.documentElement.classList.contains('hold');
      var aside = document.documentElement.classList.contains('aside'), wideT = document.documentElement.classList.contains('wide');
      var wideCss = aside || wideT || (!window.matchMedia || matchMedia(WIDE).matches) && !held;
      var right = W - gut + Math.min(100, gut - edge), sideCss = right - tR - 28 >= 200 && wideCss;
      var band = { x0: gut, x1: W - gut, y0: Math.max(ST, tB) + 26, y1: H - SB - 8 };

      // The unfolded chain. Every word has a line of its own wherever that fits, so that every linker crosses from
      // one line to the next and all of them look alike. It stands under the text (with a gap above it that grows with
      // the letters, LEAD), or, where the page sets the text beside the figure, beside it: beside all of it, or under
      // one of its lines and beside the shorter ones below, wherever its letters are largest. Only where five lines fit
      // nowhere do words share a line, or the captions go.
      // Making the window larger, wider or taller, must never make the letters smaller. But the name and the line under
      // it grow with the width (style.css, .hero-text h1 and .hero-headline, up to their largest sizes) and push what
      // follows them down, and a phone's text stands a little higher than a tablet's (style.css, under 600px). So the
      // letters are sized as though all of that had happened already (`grown`), and the lines then stand in the room
      // there really is. (The text's spacing grows with the height of the window more slowly than the window does.)
      var ink = textEl ? settled() : [], grow = 0, tL = t ? t.left - r.left : gut, el2, mx, fs;
      var tallWide = wideCss && !held && (wideT || matchMedia('(min-width: 1000px) and (min-height: 561px)').matches || document.documentElement.classList.contains('tall'));
      var h1Max = tallWide ? H1_MAX : matchMedia('(min-width: 560px) and (max-height: 420px)').matches ? 0 : H1_STACK;
      var reals = ink.map(function (a) { return a.slice(); });
      // A line of letters is as tall as its size, and so is what it writes from the top of its box down: both scale
      // with the letters from the box's top (and from the text's left edge across). What follows moves down by as
      // much as the box grows.
      for (k = 0; k < ink.length; k++) {
        el2 = ink[k][3]; mx = el2.tagName === 'H1' ? h1Max : el2.classList.contains('hero-headline') ? (tallWide ? HEAD_MAX : aside ? HEAD_STACK : 0) : 0;
        fs = mx ? parseFloat(getComputedStyle(el2).fontSize) : 0;
        if (fs && mx >= fs) {
          var bh = el2.getBoundingClientRect().height, lr = parseFloat(getComputedStyle(el2).lineHeight) / fs, cr = letterRatio(el2);
          // its last line's letters at the largest size: the browser measures them in whole pixels, and those
          // would make the letters of the figure step up and down as the window widens; the font's own measures do not
          ink[k][1] = cr && lr ? ink[k][4] + grow + bh * mx / fs - (lr - cr) / 2 * mx : ink[k][4] + grow + (ink[k][1] - ink[k][4]) * mx / fs;
          ink[k][0] = tL + (ink[k][0] - tL) * mx / fs;
          grow += (mx / fs - 1) * bh;
        } else ink[k][1] += grow;
      }
      // and a screen taller than it is wide sets the text higher, the less so the wider it gets (style.css, .hero-text):
      // sized as though it already stood as low as it ever does
      if (wideCss && !held && t && (W >= 1000 || wideT)) grow += Math.max(0, Math.min(Math.max(0.15 * H, 100), 172) - (t.top - r.top));
      var hero = document.getElementById('hero');
      if (!wideCss && W < 600) grow += (hero && hero.classList.contains('ctl-row') ? 10 : 18) * clamp01((H - 620) / 80);
      // From 600px the navigation bar is 4px taller (style.css, .bar), and the line at the foot stands on it.
      var lift = W < 600 ? 4 : 0;
      // fit the lines in the grown area and stand them in the real one
      function cand(real, grown, minSp) {
        var c = fit({ x0: grown.x0, x1: grown.x1, y0: grown.y0, y1: grown.y1 - lift, lead: grown.lead }, nWords, minSp, hasNote);
        if (c) { c.src = real; c.reg = real.lead ? { x0: real.x0, x1: real.x1, y0: real.y0 + real.lead * c.sp, y1: real.y1 } : real; }
        return c;
      }
      // a layout set at a smaller spacing than its own largest (in the same area; `src` is that area before its gap)
      function at(c, sp) {
        var src = c.src || c.reg;
        c.sp = sp; c.g = geo(sp, c.notes); c.h = (c.rows.length - 1) * c.g.pitch + 2 * c.g.r + (c.notes ? CAP : 0);
        c.reg = src.lead ? { x0: src.x0, x1: src.x1, y0: src.y0 + src.lead * sp, y1: src.y1 } : src;
      }
      // the furthest right anything is written in the text block from its k-th part down
      function rightmost(a, k0) { var m = -1e9, j; for (j = k0; j < a.length; j++) m = Math.max(m, a[j][0]); return m; }
      var L = null, kind = '', y1s = H - SB - 10;
      function better(c, nm) { if (c && (!L || c.sp > L.sp)) { L = c; kind = nm; } }
      var under = function (dy) { return { x0: gut, x1: W - gut, y0: Math.max(ST, tB + dy), y1: H - SB - 8, lead: LEAD }; };
      var figBox = { x0: tR + 28, x1: right, y0: ST + 10, y1: y1s };
      if (sideCss) {
        // (sized as though the text reached as far right as it ever does, style.css .hero-text: just past 1240px its
        // right edge moves right faster than the window widens)
        better(cand(figBox, { x0: Math.max(tR, tL + 640) + 28, x1: right, y0: ST + 10, y1: y1s }, 21), 'fig');
        for (k = 0; k < ink.length - 1; k++)
          better(cand({ x0: rightmost(reals, k + 1) + 48, x1: right, y0: reals[k][1] + 28, y1: y1s }, { x0: rightmost(ink, k + 1) + 48, x1: right, y0: ink[k][1] + 28, y1: y1s }, 21), 'name' + k);
        better(cand(under(0), under(grow), 21), 'under');
      } else better(cand(under(0), under(grow), 15), 'under');
      if (!L) {
        // Five lines fit nowhere (a low screen). Then lines may hold more than one word, and the captions may go: the
        // words stand where their letters are largest, but never larger than the least the layouts above allow (`capSp`),
        // so that the letters still only grow as the window does, also where it becomes large enough for those.
        var capSp = sideCss ? 21 : 15, alts = [], best2 = 0;
        var alt = function (real, grown, n, notes, minSp) {
          var c = fit({ x0: grown.x0, x1: grown.x1, y0: grown.y0, y1: grown.y1 - lift, lead: grown.lead }, n, minSp, notes);
          if (c) { c.src = real; alts.push(c); best2 = Math.max(best2, c.sp); }
        };
        var pick = function () {
          var want = Math.min(capSp, best2), j;
          for (j = 0; j < alts.length && !L; j++) if (alts[j].sp >= want - 0.01) L = alts[j];   // the first of them, in that order, that gets there
          if (L) { at(L, want); kind = 'alt'; }
        };
        if (sideCss) {
          // A phone on its side. Under the text in fewer lines only at the size the layouts above ask for; otherwise
          // beside the text, where the folded figure stands, in as many lines as give the largest letters: with the
          // captions wherever they fit at all, and only then without them.
          var bandG = { x0: band.x0, x1: band.x1, y0: Math.max(ST, tB + grow) + 26, y1: band.y1 };
          alt(band, bandG, nWords, hasNote, 21);
          for (k = 1; k <= Math.min(nWords, 4); k++) alt(band, bandG, k, hasNote, 21);
          for (k = nWords; k >= 1; k--) alt(figBox, figBox, k, hasNote, 15);
          pick();
          if (!L && hasNote) { for (k = nWords; k >= 1; k--) alt(figBox, figBox, k, false, 13); pick(); }
        } else {
          // a word to a line, with captions or without them, before words share a line
          alt(under(0), under(grow), nWords, hasNote, 8);
          if (hasNote) alt(under(0), under(grow), nWords, false, 8);
          for (k = nWords - 1; k >= 1; k--) alt(under(0), under(grow), k, hasNote, 8);
          if (hasNote) for (k = nWords - 1; k >= 1; k--) alt(under(0), under(grow), k, false, 8);
          pick();
        }
      }
      // nothing fits: one word to a line, as large as the width allows
      if (!L) { L = fit(sideCss ? figBox : under(0), nWords, 0, false, true); kind = 'forced'; }
      if (L.sp > most) at(L, most);
      // the figure's own area: beside the text where the chain is, or where the page sets the text beside it; otherwise below it
      // On a tall screen that sets the text beside the figure (a large tablet held upright) the lines stand under the
      // text, and so does the folded bundle wherever that makes it larger than beside the text: it then fills the
      // height under the text rather than standing in a narrow strip at the top beside it. (Sized as though the text
      // had grown as far as it does, so that widening the window never makes the bundle smaller.)
      var side = sideCss, belowFig = { x0: gut, x1: W - gut, y0: Math.max(ST, tB) + 14, y1: H - SB - 8 };
      if (side && kind === 'under' && fold && foldScale(figBox, true, 0) < foldScale(belowFig, false, grow)) side = false;
      var fig = side ? figBox : belowFig;
      // a screen so low that the text leaves no room under it shows the text alone
      cramped = !side && (fig.y1 - fig.y0 < 60 || kind === 'forced' && L.h > fig.y1 - fig.y0 + 0.5);
      if (fig.y1 - fig.y0 < 60) fig.y1 = fig.y0 + 60;
      var g = L.g, n = L.rows.length;
      // height that is left over goes between the lines: the far side of each turn then falls further on its way back
      if (n > 1) { var more = Math.min(0.7 * (L.reg.y1 - L.reg.y0 - L.h) / (n - 1), 0.9 * L.sp); if (more > 0) { g.pitch += more; L.h += more * (n - 1); } }
      // …and into the rise of the lines themselves, which is never more than the room between two lines can spare
      var rise = n > 1 ? 0.22 * (g.pitch - 2 * g.r - 2 * g.rs - (L.notes ? CAP : 0)) : 0.5 * g.r, top = Math.max(0, Math.min(rise, ARCH * L.lens[0] * L.sp, L.reg.y1 - L.reg.y0 - L.h));
      spacing = L.sp; rb = g.r; showNote = L.notes; noteA = showNote ? 1 : 0; capW = W;
      // On its way from the lines under the text to the figure beside it, the chain goes round the text rather than
      // across it (see ways). `rim` is the text's outline as seen from below and from the right: for each thing in the
      // text block that reaches further right than everything under it, the right and bottom edges of what is written there.
      rim = []; rimM = rb + 12;
      if (side && L.reg === band && textEl) {
        var rg = document.createRange(), reach = -1e9, el, kr, bx, op, opr, kx, ky;
        for (i = textEl.children.length - 1; i >= 0; i--) {
          el = textEl.children[i]; rg.selectNodeContents(el); kr = rg.getBoundingClientRect();
          if (!kr.width || !kr.height) continue;
          // where it will stand once it has settled: the text slides into place as the page opens, and this may be measured meanwhile
          bx = el.getBoundingClientRect(); op = el.offsetParent; opr = op ? op.getBoundingClientRect() : null;
          kx = kr.right - r.left - (opr ? bx.left - (opr.left + op.clientLeft + el.offsetLeft) : 0);
          ky = kr.bottom - r.top - (opr ? bx.top - (opr.top + op.clientTop + el.offsetTop) : 0);
          if (kx <= reach) continue;
          reach = kx;
          rim.unshift([Math.min(reach, fig.x0 - 2 - rimM), ky]);
        }
      }
      var padL = n > 1 ? g.padL : g.r, wide = 0;
      L.lens.forEach(function (len, ri) { wide = Math.max(wide, padL + len * spacing + (ri < n - 1 ? g.padR : g.r)); });
      var x0 = (L.reg === band ? L.reg.x0 : (L.reg.x0 + L.reg.x1) / 2 - wide / 2) + padL, y0 = Math.max(L.reg.y0 + rb, (L.reg.y0 + L.reg.y1) / 2 - (L.h + top) / 2 + rb) + top;
      // every residue's place, how small and dim it is drawn (dep: 0 a word, towards 1 the far side of a turn) and how
      // far back it lies (zr, likewise)
      var dep = [], zr = [], loops = [], hang;
      unf = []; capLim = [];
      for (i = 0; i < N; i++) zr.push(0);
      L.rows.forEach(function (rw2, ri) {
        var y = y0 + ri * g.pitch, x = x0, w, kk, up;
        if (ri === 0 && lead) { for (i = 0; i < lead; i++) { unf[i] = [x, y]; dep[i] = DIN; x += LS * spacing; } x += (JOIN - LS) * spacing; }
        for (kk = rw2[0]; kk <= rw2[1]; kk++) {
          w = words[kk];
          if (kk > rw2[0]) {
            // a linker between two words on one line hangs back between them, like a loop of a garland
            if (w.pre) { x += JOIN * spacing; for (i = w.a - w.pre; i < w.a; i++) { hang = Math.sin(Math.PI * (i - w.a + w.pre + 1) / (w.pre + 1)); unf[i] = [x, y + SAG * rb * hang]; dep[i] = DIN * (0.78 + 0.22 * hang); zr[i] = 0.5 * hang; x += LS * spacing; } x += (JOIN - LS) * spacing; }
            else x += spacing;
          }
          for (i = w.a; i < w.a + w.n; i++) { unf[i] = [x, y]; dep[i] = 0; x += spacing; }
          x -= spacing;
        }
        // the line is the near side of a turn: it rises a little towards its middle
        up = Math.max(0, Math.min(ri === 0 ? top : rise, ARCH * (x - x0)));
        for (i = ri === 0 ? 0 : words[rw2[0]].a; i < w.a + w.n; i++) { hang = x > x0 ? (2 * unf[i][0] - x0 - x) / (x - x0) : 0; unf[i][1] -= up * (1 - hang * hang); }
        if (ri === n - 1) { if (trail) { x += JOIN * spacing; for (i = N - trail; i < N; i++) { unf[i] = [x, y]; dep[i] = DIN; x += LS * spacing; } } return; }
        // the linker that ends this line: its residues stand at even distances along the way round to the next line
        // (a linker of very many residues would stand them closer than that; then it keeps a word's distance at its ends)
        var nx = words[rw2[1] + 1], A = w.a + w.n - 1, path = loopPath(x, y, x0, g), pt, at = [0];
        var ends = nx.pre > 1 ? Math.min(Math.max(path.len / (nx.pre + 1), JOIN * spacing), path.len / 3) : path.len / 2;
        for (i = 1; i <= nx.pre; i++) {
          at[i] = nx.pre > 1 ? ends + (path.len - 2 * ends) * (i - 1) / (nx.pre - 1) : ends;
          pt = onPath(path, 'l', at[i]); unf[A + i] = [pt[0], pt[1]]; dep[A + i] = pt[2]; zr[A + i] = pt[5];
        }
        // What is written under this line keeps to the left of where the path has fallen clear of it (capLim, for
        // each word of the line), with room for the path's sway.
        var clear = y + g.r + CAP + g.r * (1 - 0.7 * DEEP) + 3, lim = x;
        for (i = 0; i < path.pts.length; i++) if (path.pts[i].y >= clear) { lim = path.pts[i].x; break; }
        for (kk = rw2[0]; kk <= rw2[1]; kk++) capLim[words[kk].a] = lim - 0.5 * spacing - 4;
        at.push(path.len);
        for (i = A; i < nx.a; i++) loops[i] = { path: path, from: A, at: at };
      });
      // …and every sample of the backbone between them
      UX = []; UY = []; UD = []; UZ = [];
      for (var m = 0; m < M; m++) {
        var s = m / SUB, i0 = Math.min(N - 1, Math.floor(s)), i1 = Math.min(N - 1, i0 + 1), f = s - i0, lp = loops[i0], q;
        if (lp && i1 > i0) {
          // along a loop the samples crowd into the turns, so that the turns stay round
          var wa = onPath(lp.path, 'l', lp.at[i0 - lp.from])[4], wb = onPath(lp.path, 'l', lp.at[i0 - lp.from + 1])[4];
          q = onPath(lp.path, 'w', wa + (wb - wa) * f);
          UX.push(q[0]); UY.push(q[1]); UD.push(q[2]); UZ.push(q[5]);
        } else {
          UX.push(unf[i0][0] + (unf[i1][0] - unf[i0][0]) * f); UY.push(unf[i0][1] + (unf[i1][1] - unf[i0][1]) * f); UD.push(dep[i0] + (dep[i1] - dep[i0]) * f); UZ.push(zr[i0] + (zr[i1] - zr[i0]) * f);
        }
      }

      // the folded bundle: as large as its area allows, whichever way it is turned
      scale = foldScale(fig, side, side ? 0 : grow);
      fx = (fig.x0 + fig.x1) / 2; fy = (fig.y0 + fig.y1) / 2;
      var half = scale * fold.ey + 6;
      if (side && t) fy += ((tT + tB) / 2 - fy) * 0.45;        // beside the text the bundle sits nearer its level than mid-screen
      fy = Math.max(fig.y0 + half, Math.min(fig.y1 - half, fy));
      ways();
      // how large the bundle can be in an area (beside the text or under it), with its top `dy` lower than it is
      function foldScale(a, sd, dy) {
        // (under the text on a screen that would set it beside the figure, the bundle may take a little more of the height)
        var cap = sd ? Math.min(W * 0.235, H * 0.39) : Math.min(W * 0.42, H * (sideCss ? 0.26 : 0.22 + 0.04 * clamp01((W - 600) / 200) * clamp01((H - 1000) / 200)));
        return Math.max(24, Math.min(cap, (a.x1 - a.x0) / 2 / fold.ex - 6 / fold.ex, (a.y1 - a.y0 - dy) / 2 / fold.ey - 6 / fold.ey));
      }
    }

    // ───────── the way round the text ─────────
    // Folding, a point of the chain goes from its place on the lines to its place in the fold. Its place in the fold is
    // the bundle's centre plus where it stands in the bundle, and the two are treated apart: the point travels from the
    // line to the centre, and what it adds of its place in the bundle grows evenly as it goes, so the structure takes
    // shape at its true proportions all the way. Where the text stands between a line and the figure, the way to the
    // centre is not straight: it leaves along the line and rises as it nears the figure, on the curve
    //     x = ux + (fx − ux)·(1 − (1 − t)^p),   y = uy + (fy − uy)·t^p
    // (p = 1 is the straight way, and the larger p, the squarer the corner it turns), which the point covers at an even
    // pace. Each residue gets the smallest p that keeps it outside every corner of the text's outline (`rim`), however
    // the bundle happens to be turned. Neighbours get nearly the same way, so the chain stays in one piece and nothing
    // piles up at a corner. All of it is worked out when the layout changes; a frame only looks it up.
    var RN = 16, RS = RN + 1, RP = [], RT = [], RG = [], rt = [];
    function lengths(tab, o, dx, dy, p) {                    // how far along the curve each of RN + 1 evenly spaced t lies
      var wx = 0, wy = 0, j, t, x, y;
      tab[o] = 0;
      for (j = 1; j <= RN; j++) {
        t = j / RN; x = dx * (1 - Math.pow(1 - t, p)); y = dy * Math.pow(t, p);
        tab[o + j] = tab[o + j - 1] + Math.hypot(x - wx, y - wy); wx = x; wy = y;
      }
    }
    function pace(tab, o, k) {                               // the t at the part k of the curve's length
      var want = k * tab[o + RN], j = 1;
      while (j < RN && tab[o + j] < want) j++;
      return (j - 1 + (want - tab[o + j - 1]) / ((tab[o + j] - tab[o + j - 1]) || 1)) / RN;
    }
    // does a residue on the way p stay outside the text's outline, at its furthest reach to the upper left (wl, wu)?
    // (q: how late it moves out to its place in the bundle; 1 is evenly)
    function clears(ux, uy, dx, dy, wl, wu, p, q) {
      var j, c, k, t, x, y, g;
      lengths(rt, 0, dx, dy, p);
      for (j = 1; j < 28; j++) {
        k = j / 28; t = p > 1 ? pace(rt, 0, k) : k; g = q > 1 ? Math.pow(k, q) : k;
        x = ux + dx * (1 - Math.pow(1 - t, p)) - g * wl; y = uy + dy * Math.pow(t, p) - g * wu;
        for (c = 0; c < rim.length; c++) if (x < rim[c][0] + rimM && y < rim[c][1] + rimM) return false;
      }
      return true;
    }
    function ways() {
      var i, m, n, lo, hi, mid, pr = [], gr = [];
      RP = []; RT = []; RG = [];
      if (!rim.length) return;
      for (i = 0; i < N; i++) {
        var m0 = i * SUB, ux = UX[m0], uy = UY[m0], dx = fx - ux, dy = fy - uy, wl = 0, wu = 0;
        for (m = Math.max(0, m0 - SUB); m <= Math.min(M - 1, m0 + SUB); m++) { wl = Math.max(wl, fold.left[m]); wu = Math.max(wu, fold.up[m]); }
        wl *= scale; wu *= scale;
        gr.push(1);
        if (clears(ux, uy, dx, dy, wl, wu, 1, 1)) { pr.push(1); continue; }
        lo = 1; hi = 8;
        if (clears(ux, uy, dx, dy, wl, wu, hi, 1)) {
          for (n = 0; n < 13; n++) { mid = (lo + hi) / 2; if (clears(ux, uy, dx, dy, wl, wu, mid, 1)) hi = mid; else lo = mid; }
          pr.push(hi); continue;
        }
        // Far under the text even the squarest corner is not enough, because the residue is already on its way out to
        // its place in the bundle while it passes below the text: it moves out later, as late as it takes.
        pr.push(8); lo = 1; hi = 5;
        if (clears(ux, uy, dx, dy, wl, wu, 8, hi)) for (n = 0; n < 13; n++) { mid = (lo + hi) / 2; if (clears(ux, uy, dx, dy, wl, wu, 8, mid)) hi = mid; else lo = mid; }
        gr[i] = hi;
      }
      // neighbours of a residue that swings wide swing a little less wide each, so that beads next to each other
      // keep apart on the way (a wider swing always clears what a narrower one clears)
      for (i = 1; i < N; i++) { pr[i] = Math.max(pr[i], 1 + (pr[i - 1] - 1) * 0.85); gr[i] = Math.max(gr[i], 1 + (gr[i - 1] - 1) * 0.85); }
      for (i = N - 2; i >= 0; i--) { pr[i] = Math.max(pr[i], 1 + (pr[i + 1] - 1) * 0.85); gr[i] = Math.max(gr[i], 1 + (gr[i + 1] - 1) * 0.85); }
      for (m = 0; m < M; m++) {
        var s = m / SUB, i0 = Math.min(N - 1, Math.floor(s)), i1 = Math.min(N - 1, i0 + 1), p = pr[i0] + (pr[i1] - pr[i0]) * (s - i0);
        RP.push(p); RG.push(gr[i0] + (gr[i1] - gr[i0]) * (s - i0));
        if (p > 1) lengths(RT, m * RS, fx - UX[m], fy - UY[m], p);
      }
    }

    function progress() {
      var r = hero.getBoundingClientRect(), span = r.height - window.innerHeight;
      target = span > 0 ? Math.max(0, Math.min(1, -r.top / span)) : 1;
    }

    // Captions are set like the small labels elsewhere on the page: spaced mono capitals; Korean a touch larger and unspaced.
    function noteStyle(text) {
      var ko = /[ᄀ-ᇿ㄰-㆏가-힣]/.test(text);
      ctx.font = (ko ? '500 11.5' : '400 10.5') + 'px ' + NOTE;
      if ('letterSpacing' in ctx) ctx.letterSpacing = ko ? '0.2px' : '1.2px';
    }

    function frame(now) {
      if (!visible) { lastT = (now - t0) / 1000; requestAnimationFrame(frame); return; }
      if (textEl && textPos() !== textAt) layout();
      var time = (now - t0) / 1000, dt = Math.max(0.001, Math.min(0.05, time - lastT)); lastT = time;
      var i, j, d, m;
      if (!UX.length) { requestAnimationFrame(frame); return; }   // nothing has been laid out yet
      if (tw) { var kt = clamp01((performance.now() - tw.t) / 1000 / TW); glide(kt); if (kt >= 1) { txtHold(tw.tb, false); tw = null; } }

      // Scroll position → fold progress, eased so that a wheel notch never jolts the structure.
      if (reduced) { e = target; ev = 0; }
      else { d = damp(e, target, ev, 0.5, dt); e = d[0]; ev = d[1]; if (Math.abs(target - e) < 0.0002 && Math.abs(ev) < 0.0005) { e = target; ev = 0; } }
      // Rotation follows the pointer with a little weight, then settles back into a slow turn.
      if (!dragging && Math.abs(flick) > 0.001) { toY += flick * dt; flick *= Math.exp(-dt / 0.45); }
      if (!dragging) toX += (REST_X - toX) * (1 - Math.exp(-dt / 1.6));
      d = damp(rotY, toY, vY, 0.16, dt); rotY = d[0]; vY = d[1];
      d = damp(rotX, toX, vX, 0.16, dt); rotX = d[0]; vX = d[1];
      spinSpeed += ((reduced || dragging ? 0 : 0.1) - spinSpeed) * (1 - Math.exp(-dt / 0.9));
      spin += spinSpeed * dt;
      // Theme changes cross-fade instead of snapping.
      var cf = 1 - Math.exp(-dt / 0.16);
      TONES.forEach(function (n) { col[n] = mix(col[n], colTo[n], cf); });

      // The unfolded coil is seen from a point that drifts slowly from side to side (and, under a mouse, leans towards
      // it): what lies further back shifts more than what is near, and the words, which are nearest, stay where they are.
      var lookTo = over && mouse && !dragging;
      d = damp(lookX, lookTo ? LOOK * Math.max(-1, Math.min(1, (overX - W / 2) / (W / 2))) : 0, lookVX, 0.6, dt); lookX = d[0]; lookVX = d[1];
      d = damp(lookY, lookTo ? 0.4 * LOOK * Math.max(-1, Math.min(1, (overY - H / 2) / (H / 2))) : 0, lookVY, 0.6, dt); lookY = d[0]; lookVY = d[1];
      var swx = reduced ? 0 : ZD * spacing * (SWAY * Math.sin(time * 0.45) + lookX), swy = reduced ? 0 : ZD * spacing * (NOD * Math.sin(time * 0.31 + 1.3) + lookY);
      var ry = rotY + spin, cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rotX), sx = Math.sin(rotX);
      var intro = !reduced && time < 2.6;
      // every sample of the backbone: where it is on the line, where it is in the fold, and how far between the two
      Q.length = 0;
      for (m = 0; m < M; m++) {
        var s = m / SUB, i0 = Math.min(N - 1, Math.floor(s)), i1 = Math.min(N - 1, i0 + 1), f = s - i0, p = F[m];
        var ki = soft(clamp01(e * (1 + STAGGER) - STAGGER * s / NM));     // the chain folds from the N-terminus onward rather than all at once
        var x1 = p[0] * cy + p[2] * sy, z1 = -p[0] * sy + p[2] * cy;
        var y2 = p[1] * cx - z1 * sx, z2 = p[1] * sx + z1 * cx, persp = 1 / (1 - PERSP * z2);
        var wob = reduced ? 0 : Math.sin(time * 0.75 + s * 0.42) * spacing * 0.045 * (1 - ki) * (1 - 0.6 * UD[m]);
        var ap = intro ? clamp01((time - 0.25 - s * Math.min(0.024, 1.4 / NM)) / 0.9) : 1;   // letters arrive one after another on load
        ap = 1 - Math.pow(1 - ap, 3);
        var ux = UX[m], uy = UY[m], ud = UD[m] * (1 - ki);
        // from its place on the line to the bundle's centre (round the text, where that is in the way: see ways), and
        // with it, growing evenly, where it stands in the bundle
        // Where the way is long (a wide screen) the residues set off slowly: the N-terminus, which goes first, would
        // otherwise run into the ones ahead of it while their letters still show. kp is how far it has come, in place
        // and in size; ki still says how much of a bead it is and how much of a tube.
        var kp = RP.length ? ki * ki : ki;
        var qx = ux, qy = uy, pw = RP[m] || 1, tt, kg = RG[m] > 1 ? Math.pow(kp, RG[m]) : kp;
        if (kp >= 1) { qx = fx; qy = fy; }
        else if (kp > 0) {
          if (pw > 1) { tt = pace(RT, m * RS, kp); qx = ux + (fx - ux) * (1 - Math.pow(1 - tt, pw)); qy = uy + (fy - uy) * Math.pow(tt, pw); }
          else { qx = ux + (fx - ux) * kp; qy = uy + (fy - uy) * kp; }
        }
        qx += x1 * scale * persp * kg + UZ[m] * swx * (1 - ki); qy += y2 * scale * persp * kg + (wob + (1 - ap) * 9 + UZ[m] * swy) * (1 - ki);
        Q.push({
          x: qx,
          y: qy,
          z: z2 * kp - 0.02 * ud, z2: z2 * kp, k: ki, g: kp, ap: ap, pp: persp, d: ud,
          f: (p[5] || 0) * sx + (-p[3] * sy + p[4] * cy) * cx,          // +1 on the side of its helix that faces the reader, -1 on the far side
          w: 1.25 * (1 - 0.3 * ud) * (1 - ki) + scale * tube * persp * kp,   // tube width
        });
      }
      // Which way the highlight is pushed at each point of the tube: towards the light, less whatever part of that lies
      // along the tube itself (so the highlight never slides along it). FS says how much of the tube's direction lies in
      // the plane of the screen: small where it turns towards or away from the reader.
      OX.length = OY.length = FS.length = TURN.length = 0;
      for (m = 0; m < M; m++) {
        var qa = Q[Math.max(0, m - 1)], qb = Q[Math.min(M - 1, m + 1)], tx = qb.x - qa.x, ty = qb.y - qa.y;
        var tl = Math.hypot(tx, ty, (qb.z - qa.z) * scale) || 1, td = (tx * LIGHT[0] + ty * LIGHT[1]) / (tl * tl);
        OX.push(LIGHT[0] - tx * td); OY.push(LIGHT[1] - ty * td); FS.push(Math.hypot(tx, ty) / tl);
        // where the tube doubles back on screen within one step, the two arms are drawn as two tubes meeting in a ball
        var q1 = Q[m], ax = q1.x - qa.x, ay = q1.y - qa.y, bx = qb.x - q1.x, by = qb.y - q1.y;
        TURN.push(m > 0 && m < M - 1 && ax * bx + ay * by < 0.3 * Math.hypot(ax, ay) * Math.hypot(bx, by));
      }
      // half-way from each sample to the next (place, and highlight offset): where the pieces of the tube's curve meet.
      // BENT: the curve round this sample leaves the straight line between those points by more than 0.45px; where
      // it does not, a straight line is drawn, which looks the same and costs less.
      HX.length = HY.length = HOX.length = HOY.length = BENT.length = 0;
      for (m = 0; m < M - 1; m++) { HX.push((Q[m].x + Q[m + 1].x) / 2); HY.push((Q[m].y + Q[m + 1].y) / 2); HOX.push((OX[m] + OX[m + 1]) / 2); HOY.push((OY[m] + OY[m + 1]) / 2); }
      for (m = 0; m < M; m++) {
        var qp = Q[m > 0 ? m - 1 : 0], qn = Q[m < M - 1 ? m + 1 : M - 1], d2x = qp.x - 2 * Q[m].x + qn.x, d2y = qp.y - 2 * Q[m].y + qn.y;
        BENT.push(d2x * d2x + d2y * d2y > 12.96);
      }
      P.length = 0;
      for (i = 0; i < N; i++) {
        var q = Q[Math.min(M - 1, i * SUB)];
        hov[i] += ((pointer === i ? 1 : 0) - hov[i]) * (1 - Math.exp(-dt / 0.09));
        P.push({ x: q.x, y: q.y, z: q.z, k: q.k, ap: q.ap, d: q.d, r: rb * (1 - DEEP * UD[Math.min(M - 1, i * SUB)]) * (1 - q.k) + scale * tube / 2 * q.pp * q.g });   // residue marker (half the tube when folded)
      }

      function toneAt(u, z, kk2, face, deep) {
        var base = u < 0.5 ? mix(col.a, col.m, u * 2) : mix(col.m, col.b, (u - 0.5) * 2);
        // the far side of the bundle recedes into the page, and so, a little, does the far side of each helix:
        // that is what makes a coil read as a coil
        var fog = kk2 * (0.5 * (1 - (z + 1) / 2) + FACE * (1 - (face || 0)) / 2) + DIM * (deep || 0);
        return mix(base, col.bg, Math.max(0, Math.min(0.8, fog)));
      }

      // Everything is depth-sorted: tube pieces and residue markers together.
      var items = [], segs = [];
      for (m = 0; m < M - 1; m++) {
        var a = Q[m], b = Q[m + 1], kk = (a.k + b.k) / 2, al = Math.min(a.ap, b.ap);
        var sg = { s: 1, g: m, x0: a.x, y0: a.y, x1: b.x, y1: b.y, len: Math.hypot(b.x - a.x, b.y - a.y), w: (a.w + b.w) / 2, z: (a.z + b.z) / 2, u: (m + 0.5) / (M - 1), k: kk, ap: al };
        var tone = toneAt(sg.u, (a.z2 + b.z2) / 2, kk, (a.f + b.f) / 2, (a.d + b.d) / 2);
        sg.thin = kk < 0.015 || sg.w <= 3; sg.tight = Math.min(FS[m], FS[m + 1]) < 0.66;
        // a round tube lit from the upper left: from a darker edge through the body colour to a highlight
        sg.c = sg.thin ? [css(tone)] : BAND.map(function (bd) { return css(bd[2] < 0 ? mix(tone, DARK, -bd[2] * kk) : mix(tone, col.hi, bd[2] * kk)); });
        segs.push(sg); items.push(sg);
      }
      // A marker lies over the stretch of tube it sits on, as far as its own radius reaches: a piece of that stretch
      // drawn after the marker would leave its cut end showing on it.
      for (i = 0; i < N; i++) {
        var zb = P[i].z, mm = i * SUB, far;
        for (m = mm, far = 0; m < M - 1 && far < P[i].r && m < mm + 24; m++) { if (segs[m].z > zb) zb = segs[m].z; far += segs[m].len; }
        for (m = mm - 1, far = 0; m >= 0 && far < P[i].r && m > mm - 25; m--) { if (segs[m].z > zb) zb = segs[m].z; far += segs[m].len; }
        items.push({ s: 0, i: i, z: zb + 0.03, u: i / NM });
      }
      items.sort(function (m2, n2) { return m2.z - n2.z; });

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (cramped) { if (opts.onProgress) opts.onProgress(e, false); requestAnimationFrame(frame); return; }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

      // Annotation track under the unfolded sequence: what each stretch of letters spells.
      var fade = Math.pow(1 - clamp01(e / 0.22), 2) * (intro ? clamp01((time - 1.1) / 1.1) : 1);
      if (showNote && fade * noteA > 0.01) {
        ctx.fillStyle = css(col.muted);
        parts.forEach(function (pt) {
          var text = note(pt);
          if (!text) return;
          // the caption sits under the middle of its word, or further left where the chain comes down behind the
          // right end of the line; it follows the line's own rise
          var i0 = pt.start, i1 = pt.start + pt.len - 1, xa = unf[i0][0] - rb, xb = unf[i1][0] + rb, k;
          noteStyle(text);
          var tw = ctx.measureText(text.toUpperCase()).width / 2, mid = (xa + xb) / 2;
          if (capLim[pt.start] != null) mid = Math.max(Math.min(mid, capLim[pt.start] - tw), xa + tw);
          mid = Math.max(tw + 4, Math.min(capW - tw - 4, mid));   // on the screen (while the picture changes, as it was and as it will be)
          for (k = i0; k < i1 && unf[k + 1][0] < mid; k++);
          var ym = k < i1 ? unf[k][1] + (unf[k + 1][1] - unf[k][1]) * clamp01((mid - unf[k][0]) / ((unf[k + 1][0] - unf[k][0]) || 1)) : unf[i1][1];
          ctx.globalAlpha = fade * noteA;
          ctx.fillText(text.toUpperCase(), mid, Math.round(ym + rb + 12));
        });
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        ctx.globalAlpha = 1;
      }

      var bg = css(col.bg);
      // One piece of the tube is stroked together with what lies within `ext` px of it along the tube, before it and
      // after it, with round corners. Consecutive pieces then lie over each other exactly, whatever order the depth
      // sort draws them in, and the tube comes out as one smooth surface around every bend. Each layer of the shading
      // reaches a little further than the layer under it, so that no layer's cut end is left showing. The reach is
      // counted in pixels, not in pieces: where the tube runs towards the reader its pieces are a fraction of a pixel
      // long on screen, and strokes that end so close together leave a hairline at every joint. Where it bends tightly
      // on screen and overlaps itself, the reach is about the tube's own width, which repaints whatever the piece's
      // page-coloured edge has cut into.
      function reach(g, nb) { return nb && !nb.thin && nb.ap > 0.9; }
      function stroke(g, width, sh, tint, ext, edge) {
        var lo = g.g, hi = g.g + 1, tl = 0, th = 0, endLo = false, endHi = false, acc, len, n;
        // the run stops, with a round end, at a free end of the tube and wherever the tube doubles back on itself on screen
        // (the page-coloured edge gets no round end where the tube goes on as a thin link: it would cut the link off)
        for (acc = 0, n = 0; n < 64; n++) {
          if (TURN[lo] || !reach(g, segs[lo - 1])) { endLo = !(edge && !TURN[lo] && segs[lo - 1]); break; }
          len = segs[lo - 1].len;
          if (acc + len >= ext) { tl = (ext - acc) / (len || 1); break; }
          acc += len; lo--;
        }
        for (acc = 0, n = 0; n < 64; n++) {
          if (TURN[hi] || !reach(g, segs[hi])) { endHi = !(edge && !TURN[hi] && segs[hi]); break; }
          len = segs[hi].len;
          if (acc + len >= ext) { th = (ext - acc) / (len || 1); break; }
          acc += len; hi++;
        }
        // The run is drawn as its part of the smooth curve that the samples outline, the same one the thin links
        // follow, so a tight turn with few samples on it stays round at any thickness. Round sample n the curve goes
        // from half-way to the sample before it to half-way to the one after; us and ue say where on it the run starts and ends.
        var us = lo - tl, ue = hi + th, ns = Math.floor(us + 0.5), ne = Math.floor(ue + 0.5);
        ctx.strokeStyle = tint; ctx.lineWidth = width;
        ctx.beginPath();
        if (ns === ne) part(ns, us - ns + 0.5, ue - ne + 0.5, sh, true);
        else {
          part(ns, us - ns + 0.5, 1, sh, true);
          for (n = ns + 1; n < ne; n++) {
            if (BENT[n]) ctx.quadraticCurveTo(Q[n].x + OX[n] * sh, Q[n].y + OY[n] * sh, HX[n] + HOX[n] * sh, HY[n] + HOY[n] * sh);
            else ctx.lineTo(HX[n] + HOX[n] * sh, HY[n] + HOY[n] * sh);
          }
          part(ne, 0, ue - ne + 0.5, sh, false);
        }
        ctx.stroke();
        if (endLo || endHi) {
          ctx.fillStyle = tint; ctx.beginPath();
          if (endLo) { part(lo, 0.5, 0.5, sh, true, true); ctx.arc(px, py, width / 2, 0, Math.PI * 2); }
          if (endHi) { part(hi, 0.5, 0.5, sh, true, true); ctx.moveTo(px + width / 2, py); ctx.arc(px, py, width / 2, 0, Math.PI * 2); }
          ctx.fill();
        }
      }
      // the stretch t0..t1 of the curve round sample n, added to the path (dry: only work out where it ends, in px and py)
      var px = 0, py = 0;
      function part(n, t0, t1, sh, first, dry) {
        var bx = Q[n].x + OX[n] * sh, by = Q[n].y + OY[n] * sh, ax = bx, ay = by, cx2 = bx, cy2 = by;
        if (n > 0) { ax = HX[n - 1] + HOX[n - 1] * sh; ay = HY[n - 1] + HOY[n - 1] * sh; }
        if (n < M - 1) { cx2 = HX[n] + HOX[n] * sh; cy2 = HY[n] + HOY[n] * sh; }
        var u0 = 1 - t0, u1 = 1 - t1, w;
        if (first && !dry) ctx.moveTo(u0 * u0 * ax + 2 * u0 * t0 * bx + t0 * t0 * cx2, u0 * u0 * ay + 2 * u0 * t0 * by + t0 * t0 * cy2);
        px = u1 * u1 * ax + 2 * u1 * t1 * bx + t1 * t1 * cx2; py = u1 * u1 * ay + 2 * u1 * t1 * by + t1 * t1 * cy2;
        if (dry) return;
        if (!BENT[n]) { ctx.lineTo(px, py); return; }
        w = u0 * t1 + t0 * u1;
        ctx.quadraticCurveTo(u0 * u1 * ax + w * bx + t0 * t1 * cx2, u0 * u1 * ay + w * by + t0 * t1 * cy2, px, py);
      }
      ctx.lineJoin = 'round';
      for (j = 0; j < items.length; j++) {
        var it = items[j];
        if (it.s) {
          if (it.ap < 0.01) continue;
          ctx.globalAlpha = it.ap;
          if (it.thin) {
            // A thin link between two beads. It is drawn as its part of the smooth curve that the samples outline
            // (it meets its neighbours without a corner), so a turn stays round however few samples fall on it.
            ctx.lineCap = 'round'; ctx.strokeStyle = it.c[0]; ctx.lineWidth = it.w;
            var m0 = it.g, qa = Q[m0], qb = Q[m0 + 1], qp = Q[m0 - 1] || qa, qn = Q[m0 + 2] || qb, hx = (qa.x + qb.x) / 2, hy = (qa.y + qb.y) / 2;
            ctx.beginPath(); ctx.moveTo((qp.x + 6 * qa.x + qb.x) / 8, (qp.y + 6 * qa.y + qb.y) / 8);
            ctx.quadraticCurveTo((qa.x + hx) / 2, (qa.y + hy) / 2, hx, hy);
            ctx.quadraticCurveTo((hx + qb.x) / 2, (hy + qb.y) / 2, (qa.x + 6 * qb.x + qn.x) / 8, (qa.y + 6 * qb.y + qn.y) / 8);
            ctx.stroke();
          } else {
            ctx.lineCap = 'butt';
            stroke(it, it.w + (1 + 1.4 * it.k) * 2, 0, bg, Math.max(0.3 * it.len, 1.5), true);    // a page-coloured edge separates the tube from whatever lies behind it
            for (var bn = 0; bn < BAND.length; bn++) stroke(it, it.w * BAND[bn][0], it.w * BAND[bn][1], it.c[bn], Math.max((0.4 + 0.12 * bn) * it.len, 2.6 + 1.3 * bn, it.tight ? 0.9 * it.w + 1.3 * bn : 0));
          }
          ctx.globalAlpha = 1;
        } else {
          // Residue markers carry the letters while unfolded and melt into the tube as it folds.
          var sM = P[it.i], hv = hov[it.i], show = Math.pow(1 - sM.k, 2.4);   // letters let go early, so the chain in transit stays clean
          if ((show < 0.02 && hv < 0.02) || sM.ap < 0.01) continue;
          var rr = sM.r + (Math.max(sM.r, 11) - sM.r) * hv, tone2 = css(toneAt(it.u, sM.z, sM.k, 0, sM.d * (1 - hv)));
          var vis = sM.ap * Math.max(hv, Math.min(1, show * 2.2));   // the marker itself dissolves into the tube
          ctx.globalAlpha = vis;
          ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(sM.x, sM.y, rr + (1 + 1.4 * sM.k) * show + 2 * hv, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = tone2; ctx.beginPath(); ctx.arc(sM.x, sM.y, rr, 0, Math.PI * 2); ctx.fill();
          // A word's letters always show in full, however small the screen makes the beads; a linker's only where
          // its beads are large enough to read (they are when the pointer is on them).
          var lt = WORD[it.i] ? 1 : clamp01((rr - 5.6) / 1.6);
          if (lt > 0) {
            ctx.globalAlpha = vis * Math.max(hv, Math.min(1, show * 1.6)) * lt;
            ctx.fillStyle = bg;
            ctx.font = '500 ' + (rr * 1.16).toFixed(1) + 'px ' + MONO;
            ctx.fillText(seq[it.i], sM.x, sM.y + rr * 0.055);
          }
          ctx.globalAlpha = 1;
        }
      }
      if (over && !dragging) pick();                              // the picture moves under a pointer at rest, too
      if (opts.onProgress) opts.onProgress(e, true);          // how far the fold has come, and that the figure is drawn
      requestAnimationFrame(frame);
    }

    // The residue under the pointer: the nearest of those it is on; in the fold, where they lie over each other, the one in front.
    function pick() {
      var x = overX, y = overY, best = null, bs = 1e9, i, d, hit, sc;
      if (over && !cramped) for (i = 0; i < P.length; i++) {
        hit = Math.max(P[i].r, 9) + 3; d = Math.hypot(P[i].x - x, P[i].y - y);
        if (d > hit) continue;
        sc = d / hit - 3 * P[i].z * P[i].k;
        if (sc < bs) { best = i; bs = sc; }
      }
      pointer = best;
      if (best === null || dragging) { tip.style.opacity = 0; return; }
      var a = AA[seq[best]], ko = opts.getLang && opts.getLang() === 'ko', text = seq[best] + (best + 1) + '  ' + a[0] + ' · ' + (ko ? a[2] : a[1]);
      if (tip.textContent !== text) tip.textContent = text;
      tip.style.left = Math.min(W - 170, Math.max(8, x + 14)) + 'px';
      tip.style.top = Math.max(8, y - 36) + 'px';
      tip.style.opacity = 1;
    }
    function point(ev2) { var r = canvas.getBoundingClientRect(); over = true; mouse = ev2.pointerType === 'mouse'; overX = ev2.clientX - r.left; overY = ev2.clientY - r.top; pick(); }

    canvas.addEventListener('pointerdown', function (ev2) {
      dragging = true; flick = 0; lastX = ev2.clientX; lastY = ev2.clientY; lastMove = performance.now();
      canvas.setPointerCapture(ev2.pointerId);
    });
    canvas.addEventListener('pointermove', function (ev2) {
      if (dragging) {
        var now = performance.now(), dx = ev2.clientX - lastX, dy = ev2.clientY - lastY, el = Math.max(8, now - lastMove) / 1000;
        toY += dx * 0.008;
        toX = Math.max(TILT_MIN, Math.min(TILT_MAX, toX + dy * 0.008));
        flick = flick * 0.6 + Math.max(-3, Math.min(3, dx * 0.008 / el)) * 0.4;   // release speed, for a gentle coast
        lastX = ev2.clientX; lastY = ev2.clientY; lastMove = now;
      }
      point(ev2);
    });
    ['pointerup', 'pointercancel'].forEach(function (n) {
      canvas.addEventListener(n, function () {
        if (dragging && performance.now() - lastMove > 120) flick = 0;
        dragging = false;
      });
    });
    canvas.addEventListener('pointerleave', function () { over = false; pointer = null; tip.style.opacity = 0; });
    window.addEventListener('scroll', progress, { passive: true });
    window.addEventListener('resize', function () { layout(); progress(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(hero);
    }
    // The text block changes size with the language and when the web fonts arrive; the figure makes room each time.
    if ('ResizeObserver' in window) { var ro = new ResizeObserver(layout); if (textEl) ro.observe(textEl); ro.observe(canvas); }
    // …and fonts that arrive late can change the length of its lines without changing its size
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { layout(); });
    // the page's colours also follow the system's light/dark setting, which can change while the page is open
    var scheme = window.matchMedia('(prefers-color-scheme: dark)'), again = function () { requestAnimationFrame(readColors); };
    if (scheme.addEventListener) scheme.addEventListener('change', again); else if (scheme.addListener) scheme.addListener(again);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
    // The letters arrive once the web fonts have (or 1.2 s on, whichever is first): the text they stand round is then
    // measured as it stays, and the first picture seen is the right one. Until then the figure is set anew each time
    // the text changes (layout, above); a font that lands later still moves it, gliding.
    if (!reduced && document.fonts && document.fonts.status === 'loading') {
      t0 = performance.now() + 1e5;
      var go = function () {
        if (t0 <= performance.now()) return;
        requestAnimationFrame(function () { requestAnimationFrame(function () { if (t0 > performance.now()) { layout(); t0 = performance.now(); } }); });
      };
      if (document.fonts.ready) document.fonts.ready.then(go);
      setTimeout(go, 1200);
    }
    readColors(); layout(); progress(); e = target;
    requestAnimationFrame(frame);
    return { refreshColors: readColors, count: N, relayout: layout, real: !!fold.real, helices: fold.helices };
  }

  window.Fold = { init: init, AA: AA, readStructure: readStructure };
})();
