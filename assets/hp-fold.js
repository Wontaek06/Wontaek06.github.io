// A folding mini-game: fold an HP chain by hand on a square lattice.
//
// The HP model (Lau & Dill, Macromolecules 22, 3986, 1989): each residue is H (hydrophobic) or P (polar) and sits on a
// point of a square lattice; chain neighbours sit on neighbouring points and no point is used twice. Two H on
// neighbouring points that are not chain neighbours make one H–H contact, and E = −(contacts). For every chain below,
// the best contact count and how many folds reach it were found by exhaustive enumeration (rotations and reflections
// counted once).
//
// Self-contained: the page needs <section id="hp" style="display:none"> with a .sec-head holding h2[data-hp="title"] and
// p[data-hp="note"], and a <div id="hpBody"> for the puzzle. The section is shown once this script is ready. Text follows
// <html lang>, colours follow the site's tokens, so light and dark need nothing extra.
(function () {
  'use strict';
  var host = document.getElementById('hpBody');
  var probe = document.createElement('canvas');
  if (!host || !probe.getContext || !probe.getContext('2d')) return;
  var section = host.closest ? host.closest('section') : host.parentNode;
  var headEl = section && section.querySelector('.sec-head');

  // ───────── chains (checked by exhaustive enumeration) ─────────
  // opt: every optimal fold as moves from residue 1 with the first move to the right (U is up on screen; the mirror
  // image swaps U and D). total: all folds of that length, rotations and reflections counted once.
  var CHAINS = [
    // the tutorial: the finger leads it to its one best fold, bead by bead, wrapping two H round the first
    { seq: 'HPPHPH', best: 2, total: 36, opt: ['RULLD'] },
    { seq: 'HPPHPHPH', best: 3, total: 272, opt: ['RULLDDR'] },
    { seq: 'HPPHPPHPPH', best: 4, total: 2034, opt: ['RULULDLDR'] },
    { seq: 'HPPHPHPPHHPHH', best: 6, total: 40617, opt: ['RULULULDDDRU'] },
    { seq: 'HHPPHPHPPHPPHPHH', best: 7, total: 802075, opt: ['RURDRDRDLDLULUR'] },
    // the benchmark reads the same backwards: its two optimal folds are one shape traced from either end
    { seq: 'HPHPPHHPHPPHPHHPPHPH', best: 9, total: 41889578, opt: ['RUULDLULULDDRDLDRRU', 'RUULDLULLDRDRDLDRRU'] },
  ];
  var TUT = 0;
  var MV = { R: [1, 0], L: [-1, 0], U: [0, -1], D: [0, 1] };
  function walk(moves, flip) {
    var out = [[0, 0]], x = 0, y = 0;
    for (var i = 0; i < moves.length; i++) { var d = MV[moves.charAt(i)]; x += d[0]; y += flip ? -d[1] : d[1]; out.push([x, y]); }
    return out;
  }
  function start() { return [[0, 0], [1, 0]]; }
  CHAINS.forEach(function (c) {
    // residue 1 sits on the middle row; its column is moved so that the optimal fold (either mirror image) is centred
    var x0 = 0, x1 = 0;
    c.opt.forEach(function (m) { walk(m).forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }); });
    c.shift = Math.round((x0 + x1) / 2);
    c.path = start(); c.state = 'draw'; c.revealed = false; c.solved = false;
  });

  // ───────── text ─────────
  // a line of phrases: it wraps between them, never inside one
  function ln() { return '<span class="hp-ln">' + Array.prototype.map.call(arguments, function (x) { return '<span class="hp-nw">' + x + '</span>'; }).join(' ') + '</span>'; }
  var NB = ' ', HH = '<span class="hp-nw">H–H</span>';
  var TEXT = {
    en: {
      title: '<span class="hp-nw">Up for a round</span> <span class="hp-nw">of folding?</span>',
      // the rule, then what counts: each line wraps between its two phrases, never inside one
      note: '<span class="hp-nw">Hydrophobic (H) in,</span> <span class="hp-nw">polar (P) out.</span> <span class="hp-goal"><span class="hp-nw">The more H–H contacts,</span> <span class="hp-nw">the more stable the fold.</span></span>',
      // the line under the board while a chain is drawn: how to read the beads, then how to move (by key on keyboard focus)
      how: '<span class="hp-ln"><span class="hp-nw">Filled beads are H,</span> <span class="hp-nw">hollow ones P.</span></span>',
      drag: '<span class="hp-ln"><span class="hp-nw">Drag from the last bead,</span> <span class="hp-nw">dot to dot.</span></span>',
      keys: '<span class="hp-ln"><span class="hp-nw">Arrow keys add</span> <span class="hp-nw">one bead at a time.</span></span>',
      // the tutorial, move by move (i): what to do, by drag or by key (k, on keyboard focus), and what it does; d is the
      // way the bead goes
      tut: function (i, d, k) {
        var w = { U: 'up', D: 'down', L: 'left', R: 'right' }[d];
        return [
          k ? ln('Press the', w + ' arrow.') : ln('Drag the last bead', w + ' one dot.'),
          k ? ln('Press the ' + w + ' arrow', 'and the two H touch.') : ln('Drag it ' + w, 'and the two H touch.'),
          ln('That makes one', 'H–H contact.') + ' ' + (k ? ln('Keep P outside:', 'the ' + w + ' arrow again.') : ln('Keep P outside:', w + ' once more.')),
          k ? ln('Press the ' + w + ' arrow', 'and the last H', 'touches the first.') : ln('Drag it ' + w, 'and the last H', 'touches the first.'),
        ][i];
      },
      // the way back from a bead put anywhere else
      tUndo: '<span class="hp-ln"><span class="hp-nw">Press undo</span> <span class="hp-nw">and try again.</span></span>',
      kUndo: '<span class="hp-ln"><span class="hp-nw">Backspace</span> <span class="hp-nw">takes it back.</span></span>',
      // a chain run into a dead end before its last bead: the whole line says so, and how to get out
      stuck: '<span class="hp-ln"><span class="hp-nw">Nowhere left to go.</span> <span class="hp-nw">Undo a few beads.</span></span>',
      kStuck: '<span class="hp-ln"><span class="hp-nw">Nowhere left to go.</span> <span class="hp-nw">Backspace</span> <span class="hp-nw">takes beads back.</span></span>',
      // the counter names itself; where that leaves no room beside the lengths, the short form
      cnt: 'Contacts', of: function (b) { return '<i>of</i> ' + b; }, cntShort: 'H–H',
      model: 'HP model · Lau' + NB + '&' + NB + 'Dill,' + NB + '1989',
      about: 'Square lattice, one residue per site, no site used twice. N marks where the chain starts (its <span class="hp-nw">N-terminus</span>), C where it ends (its <span class="hp-nw">C-terminus</span>). Two H on neighboring sites that are not neighbors in the chain make one <span class="hp-nw">H–H</span> contact; <span class="hp-nw">E = −(contacts)</span>. Every fold of each chain was enumerated to find its maximum. The 20-residue chain is a standard benchmark.',
      // a verdict says why: the most H–H contacts are the most stable fold (E = −contacts), the same on every chain. Short
      // enough for the row beside the buttons on a narrow phone; where it must break, it breaks between its phrases
      solved: function () { return ['Most ' + HH + ' contacts,', 'so the most stable fold.']; },
      short: function (d) { return ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][d] + ' ' + HH + ' ' + (d === 1 ? 'contact' : 'contacts') + ' short.'; },
      shown: function (c) { return ['The most stable fold', 'has ' + c.best + NB + HH + (c.best === 1 ? ' contact.' : ' contacts.')]; },
      reveal: 'Show the best fold', next: 'Next', undo: 'Undo',
      lengths: 'Chain length',
      len: function (c, s) { return (c === CHAINS[TUT] ? 'Tutorial, chain of ' : 'Chain of ') + c.seq.length + ' beads' + (s ? ', solved' : ''); },
      board: 'Square lattice. Arrow keys place the next bead; Backspace takes one back; Home starts over.',
      desc: function (c) { return 'Sequence ' + c.seq.split('').join(' ') + ', ' + c.seq.length + ' beads. Fold it so the H beads touch: ' + c.best + (c.best === 1 ? ' contact' : ' contacts') + ' at best.'; },
      placed: function (r, n, L) { return r + ', ' + n + ' of ' + L + '.'; },
      back: function (n, L) { return n + ' of ' + L + '.'; },
      left: function (e, b) { return 'Contacts: ' + e + ' of ' + b + '.'; },
      blocked: 'Blocked.',
      count: function (e, b) { return 'H–H contacts: ' + e + ' of ' + b; },
      contact: function (e, b) { return 'Contact. ' + e + ' of ' + b + '.'; },
    },
    ko: {
      title: '<span class="hp-nw">단백질 접기 한 판</span> <span class="hp-nw">하실래요?</span>',
      note: '<span class="hp-nw">소수성(H)은 안으로,</span> <span class="hp-nw">극성(P)은 밖으로.</span> <span class="hp-goal"><span class="hp-nw">H끼리 많이 맞닿을수록</span> <span class="hp-nw">구조가 안정해져요.</span></span>',
      how: '<span class="hp-ln"><span class="hp-nw">속이 찬 구슬은 H,</span> <span class="hp-nw">빈 구슬은 P.</span></span>',
      drag: '<span class="hp-ln"><span class="hp-nw">맨 끝 구슬을 끌어</span> <span class="hp-nw">점을 따라 이어 보세요.</span></span>',
      keys: '<span class="hp-ln"><span class="hp-nw">방향키로 한 칸씩</span> <span class="hp-nw">이어 보세요.</span></span>',
      tut: function (i, d, k) {
        var w = { U: '위로', D: '아래로', L: '왼쪽으로', R: '오른쪽으로' }[d], kw = { U: '위쪽', D: '아래쪽', L: '왼쪽', R: '오른쪽' }[d] + ' 방향키를';
        return [
          k ? ln(kw, '눌러 보세요.') : ln('맨 끝 구슬을', w + ' 끌어 보세요.'),
          k ? ln(kw + ' 누르면', '소수성 H 둘이 맞닿아요.') : ln(w + ' 끌면', '소수성 H 둘이 맞닿아요.'),
          ln('소수성 접촉이', '하나 생겼어요.') + ' ' + (k ? ln('P는 바깥쪽에 두고', kw + ' 한 번 더.') : ln('P는 바깥쪽에 두고', w + ' 한 칸 더.')),
          k ? ln(kw + ' 누르면', '마지막 H도 첫 H와 맞닿아요.') : ln(w + ' 끌면', '마지막 H도 첫 H와 맞닿아요.'),
        ][i];
      },
      tUndo: '<span class="hp-ln"><span class="hp-nw">되돌리기를 눌러</span> <span class="hp-nw">다시 해 보세요.</span></span>',
      kUndo: '<span class="hp-ln"><span class="hp-nw">Backspace 키로</span> <span class="hp-nw">되돌려 보세요.</span></span>',
      stuck: '<span class="hp-ln"><span class="hp-nw">더 놓을 자리가 없어요.</span> <span class="hp-nw">몇 칸 되돌려 보세요.</span></span>',
      kStuck: '<span class="hp-ln"><span class="hp-nw">더 놓을 자리가 없어요.</span> <span class="hp-nw">Backspace 키로</span> <span class="hp-nw">몇 칸 되돌려 보세요.</span></span>',
      cnt: '접촉', of: function (b) { return '/ <i>최대</i> ' + b; }, cntShort: '접촉',
      model: 'HP 모델 · Lau' + NB + '&' + NB + 'Dill,' + NB + '1989',
      about: '잔기는 정사각 격자의 점에 하나씩 놓이고, 두 잔기가 한 점에 겹칠 수는 없습니다. N은 사슬이 시작하는 <span class="hp-nw">N-말단,</span> C는 끝나는 <span class="hp-nw">C-말단입니다.</span> 사슬에서 이웃하지 않은 두 H가 격자에서 맞닿으면 소수성 접촉 하나로 세고, 에너지는 <span class="hp-nw">E = −(접촉 수)</span>입니다. 사슬마다 최대 접촉 수는 가능한 구조를 빠짐없이 따져 구했습니다. 잔기 20개 사슬은 표준 벤치마크 서열입니다.',
      solved: function () { return ['소수성 접촉이 최대라서', '가장 안정적인 구조예요.']; },
      short: function (d) { return ['소수성 접촉이', d + '개 모자라요.']; },
      shown: function (c) { return ['가장 안정적인 구조는', '소수성 접촉이' + NB + c.best + '개예요.']; },
      reveal: '최적 구조 보기', next: '다음', undo: '되돌리기',
      lengths: '사슬 길이',
      len: function (c, s) { return (c === CHAINS[TUT] ? '따라 하기, ' : '') + '구슬 ' + c.seq.length + '개 사슬' + (s ? ', 최적 구조 찾음' : ''); },
      board: '정사각 격자. 방향키로 다음 구슬을 놓고, Backspace 키로 하나씩 되돌리고, Home 키로 처음부터 다시 시작해요.',
      desc: function (c) { return '서열 ' + c.seq.split('').join(' ') + ', 구슬 ' + c.seq.length + '개. H끼리 맞닿게 접어 보세요. 접촉은 최대 ' + c.best + '개예요.'; },
      placed: function (r, n, L) { return r + ', ' + L + '개 중 ' + n + '번째.'; },
      back: function (n, L) { return L + '개 중 ' + n + '번째까지.'; },
      left: function (e, b) { return '접촉 ' + b + '개 중 ' + e + '개.'; },
      blocked: '놓을 수 없어요.',
      count: function (e, b) { return '소수성 접촉 ' + b + '개 중 ' + e + '개'; },
      contact: function (e, b) { return '접촉 ' + b + '개 중 ' + e + '개.'; },
    },
  };
  // authors, then the journal: a reference that has to wrap breaks between the two
  var REFS = [
    ['Lau & Dill,', 'Macromolecules 22, 3986 (1989)', 'https://doi.org/10.1021/ma00200a030'],
    ['Unger & Moult,', 'J. Mol. Biol. 231, 75 (1993)', 'https://doi.org/10.1006/jmbi.1993.1258'],
  ];
  function nb(str) { return str.replace(/&/g, '&amp;').replace(/ /g, '&nbsp;'); }
  function lang() { return (document.documentElement.lang || '').toLowerCase().indexOf('ko') === 0 ? 'ko' : 'en'; }
  function T() { return TEXT[lang()]; }
  // Pretendard's ss05/ss06 (set on the body) draw U+2212 circled; a span with its own feature list draws it plain.
  function minus(str) { return str.replace(/−/g, '<span class="hp-m">−</span>'); }

  // ───────── style ─────────
  var css = [
    '.hp-model { margin-top: 12px; }',
    '.hp-model summary { display: inline-block; list-style: none; cursor: pointer; font-family: var(--mono); font-size: 11px; line-height: 1.5; letter-spacing: 0.03em; color: var(--faint); font-feature-settings: "ss04"; transition: color 0.4s var(--ease-io); }',
    '.hp-model summary::-webkit-details-marker { display: none; }',
    // the sign is drawn, not read: the summary already says whether it is open (plain content first, for older Safari)
    '.hp-model summary::after { content: "\\00a0+"; content: "\\00a0+" / ""; }',
    '.hp-model[open] summary::after { content: "\\00a0\\2212"; content: "\\00a0\\2212" / ""; }',
    '.hp-model summary:hover { color: var(--ink); }',
    '.hp-about { margin-top: 10px; max-width: 34em; font-size: 13px; line-height: 1.6; color: var(--muted); text-wrap: pretty; }',
    '.hp-m { font-feature-settings: "tnum"; }',
    '.hp-nw { white-space: nowrap; }',
    '.hp-refs { margin-top: 8px; font-family: var(--mono); font-size: 11px; line-height: 1.6; letter-spacing: 0.01em; font-feature-settings: "ss04"; }',
    '.hp-refs a { display: block; width: fit-content; max-width: 100%; padding-left: 1.2em; text-indent: -1.2em; overflow-wrap: anywhere; color: var(--faint); transition: color 0.4s var(--ease-io); }',
    '.hp-refs a:focus-visible { outline-offset: 1px; }',
    '.hp-refs a:hover { color: var(--ink); text-decoration: underline; text-underline-offset: 3px; }',
    '.hp { position: relative; border-top: 1px solid var(--ink); }',
    // not risen: seen at the start it only fades in where it stands (see begin())
    '.hp.rv.still { transform: none; transition-property: opacity; }',
    // lengths and counter
    // centred, not baseline: on a phone that scales its fonts the text stays in the middle of the row
    // with very large text the counter moves under the lengths instead of running into them
    '.hp-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; min-height: 24px; margin-top: 14px; }',
    '.hp-lens { display: flex; align-items: baseline; min-width: 0; margin: 0 -12px; }',
    '.hp-lens button { position: relative; margin: -10px 0; padding: 10px 12px; font-family: var(--mono); font-size: 12px; line-height: 2; color: var(--faint); font-feature-settings: "ss04"; transition: color 0.4s var(--ease-io); }',
    '.hp-lens button + button::before { content: "\\00b7"; position: absolute; left: 0; top: 10px; transform: translateX(-50%); color: var(--line-strong); pointer-events: none; }',
    '.hp-lens button:hover { color: var(--ink); }',
    '.hp button, .hp-model summary, .hp-refs a { -webkit-tap-highlight-color: transparent; }',
    // keyboard focus rings the number, not the whole 44 px hit area (which would sit on the rule above)
    '.hp-lens button:focus-visible { outline: none; }',
    '.hp-lens button:focus-visible span { outline: 1.5px solid var(--accent); outline-offset: 2px; border-radius: 4px; }',
    '.hp-lens button.solved { color: var(--accent); }',
    '.hp-lens button[aria-pressed="true"] { color: var(--ink); font-weight: 500; }',
    '.hp-lens button[aria-pressed="true"].solved { color: var(--accent); }',
    '.hp[data-s="solved"] .hp-lens button[aria-pressed="true"].solved { transition-delay: 0.4s; }',
    '.hp-lens button span { position: relative; }',
    '.hp-lens button[aria-pressed="true"] span::after { content: ""; position: absolute; left: 0; right: 0; bottom: -6px; height: 1px; background: currentColor; }',
    '.hp-count { display: flex; align-items: baseline; gap: 7px; font-family: var(--mono); font-feature-settings: "ss04", "tnum"; white-space: nowrap; transition: opacity 0.45s var(--ease); }',
    '.hp-count > *, .hp-count i { font-style: normal; transition: color 0.3s var(--ease-io); }',
    '.hp-count i { font-size: 11px; font-style: normal; letter-spacing: 0.02em; color: var(--faint); }',
    '.hp-count b { font-size: 13px; font-weight: 500; color: var(--ink); }',
    '.hp-count span { font-size: 13px; color: var(--faint); }',
    '.hp[data-s="solved"] .hp-count > *, .hp[data-s="solved"] .hp-count i { color: var(--accent); transition: color 0.4s var(--ease-io) 0.2s; }',
    // sequence with its contact map
    '.hp-seq { margin-top: 10px; transition: opacity 0.45s var(--ease); }',
    '.hp-arcs { display: block; overflow: visible; }',
    '.hp-arcs path { fill: none; stroke: var(--accent); stroke-width: 1; transition: stroke-dashoffset 0.32s var(--ease), opacity 0.15s var(--ease-io); }',
    '.hp-arcs path.gh { opacity: 0.3; }',
    '.hp-arcs path.out { opacity: 0; }',
    '.hp-letters { display: flex; height: 18px; align-items: center; font-family: var(--mono); font-size: 12px; line-height: 18px; font-feature-settings: "ss04"; white-space: nowrap; }',
    '.hp.wide .hp-letters { font-size: 13px; }',
    '.hp-letters i { flex: none; position: relative; text-align: center; font-style: normal; transition: opacity 0.3s var(--ease-io), color 0.3s var(--ease-io); }',
    '.hp-letters i.h { color: var(--ink); font-weight: 500; }',
    '.hp-letters i.p { color: var(--muted); }',
    // residues still to place: H dims, P drops to the faint grey (never both, which would make it unreadable)
    '.hp-letters i.h.un { opacity: 0.5; }',
    '.hp-letters i.p.un { color: var(--faint); }',
    '.hp-letters i.nx::after { content: ""; position: absolute; left: 50%; width: 0.62em; margin-left: -0.31em; bottom: -1px; height: 1.5px; background: var(--accent); }',
    // board
    '.hp-board { position: relative; margin-top: 30px; }',
    '.hp.wide .hp-board { margin-top: 36px; }',
    // keyboard focus shows on the board itself (a bronze ring on the end of the chain), not as a box around it
    '.hp-board canvas:focus-visible { outline: none; }',
    '.hp-board canvas { display: block; touch-action: pan-y pinch-zoom; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; transition: opacity 0.45s var(--ease); }',
    // verdict
    // the line on how to play and the verdict share one row: the line while the chain is drawn, the verdict once it is judged
    '.hp-foot { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; min-height: 34px; margin-top: 30px; transition: opacity 0.45s var(--ease); }',
    '.hp-verdict { grid-area: 1 / 1; }',
    // the line keeps clear of the undo button at all times, so it never rewraps when the button comes or goes
    '.hp-how { grid-area: 1 / 1 / 2 / 3; min-width: 0; box-sizing: border-box; padding: max(0px, calc((34px - 1.6em) / 2)) 50px 0 0; font-size: 13.5px; line-height: 1.6; color: var(--muted); text-wrap: pretty; pointer-events: none; opacity: 0; transition: opacity 0.3s var(--ease-io); }',
    '.hp-how.on { opacity: 1; transition: opacity 0.6s var(--ease) 0.3s; }',
    '.hp-goal { display: block; text-wrap: balance; }',
    '.hp.wide .hp-foot { margin-top: 36px; }',
    '.hp-verdict { min-width: 0; padding-top: max(0px, calc((34px - 1.45em) / 2)); font-size: 15px; line-height: 1.45; letter-spacing: -0.01em; color: var(--ink); font-feature-settings: "tnum"; text-wrap: pretty; opacity: 0; transform: translateY(6px); transition: opacity 0.3s var(--ease-io), transform 0.3s var(--ease-io), color 0.3s var(--ease-io); }',
    '.hp-verdict.on { opacity: 1; transform: none; transition: opacity 0.6s var(--ease), transform 0.6s var(--ease), color 0.3s var(--ease-io); }',
    '.hp[data-s="solved"] .hp-verdict.on { transition-delay: 0.4s, 0.4s, 0s; }',
    '.hp-verdict.dim { color: var(--muted); }',
    // a button on its way out leaves the row at once, so the verdict has the whole width
    // a button on its way out is placed against the whole row, so it keeps its size and label while it fades
    '.hp-tools { grid-area: 1 / 2; display: flex; align-items: center; gap: 12px; margin-left: 12px; }',
    '.hp-act { opacity: 0; visibility: hidden; transition: opacity 0.3s var(--ease-io), visibility 0s linear 0.3s, border-color 0.45s var(--ease-io); }',
    '.hp-act:not(.on) { position: absolute; right: 46px; top: 0; width: max-content; pointer-events: none; }',
    // undo: one bead back per press; held, it keeps going back
    '.hp-undo { width: 34px; padding: 0; justify-content: center; opacity: 0; visibility: hidden; touch-action: manipulation; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; transition: opacity 0.3s var(--ease-io), visibility 0s linear 0.3s, border-color 0.45s var(--ease-io); }',
    '.hp-undo:not(.on) { position: absolute; right: 0; top: 0; pointer-events: none; }',
    '.hp-undo.on { opacity: 1; visibility: visible; transition: opacity 0.45s var(--ease), visibility 0s, border-color 0.45s var(--ease-io); }',
    '.hp .hp-undo.on:focus-visible { transition: none; }',
    '.doc.hp-undo svg { width: 15px; height: 15px; transition: color 0.45s var(--ease-io); }',
    '@media (hover: hover) { .hp .hp-undo:hover svg { color: var(--ink); } }',
    '@media (hover: none) { .hp .hp-act:hover, .hp .hp-undo:hover { border-color: var(--line-strong); } .hp .hp-act:hover span + svg { transform: none; } }',
    '.hp .hp-act:active, .hp .hp-undo:active { border-color: var(--ink); }',
    // the keyboard ring stays clear of the button beside it
    '.hp .hp-act:focus-visible, .hp .hp-undo:focus-visible { outline-offset: 2px; }',
    '.hp-act.on { opacity: 1; visibility: visible; transition: opacity 0.45s var(--ease) 0.15s, visibility 0s, border-color 0.45s var(--ease-io); }',
    '.hp[data-s="solved"] .hp-act.on { transition-delay: 0.8s, 0s, 0s; }',
    '.hp .hp-act.on:focus-visible { transition: none; }',          // reached by Tab during its fade-in: show it at once
    '.hp-ln { display: inline-block; }',
    '@media (hover: hover) { .hp-act:hover span + svg { transform: translateX(2px); } }',
    '.hp.hp-now .hp-verdict, .hp.hp-now .hp-how, .hp.hp-now .hp-act, .hp.hp-now .hp-undo, .hp.hp-now .hp-count > *, .hp.hp-now .hp-count i, .hp.hp-now .hp-lens button { transition: none !important; }',
    '.hp.swap .hp-board canvas, .hp.swap .hp-seq, .hp.swap .hp-count, .hp.swap .hp-foot { opacity: 0; transition: opacity 0.25s var(--ease-io); }',
    // the tutorial's finger: a soft disc in the ink colour, moved and faded frame by frame (never in the way of a touch)
    // (out of the layout while it is not shown: an invisible box left where it was would still widen the page)
    '.hp-finger { display: none; position: absolute; left: 0; top: 0; border-radius: 50%; pointer-events: none; opacity: 0; }',
    '.hp-finger::before, .hp-finger::after { content: ""; position: absolute; top: 0; right: 0; bottom: 0; left: 0; border-radius: 50%; box-sizing: border-box; }',
    '.hp-finger::before { background: var(--ink); opacity: 0.14; }',
    '.hp-finger::after { border: 1.5px solid var(--ink); opacity: 0.22; }',
    '.hp .hp-undo.cue { border-color: var(--ink); }',
    '.hp-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }',
    '@media (max-width: 359px) { .hp-lens { margin: 0 -9px; } .hp-lens button { padding: 10px 9px; } }',
    '@media (max-width: 379px) { .hp-tools { gap: 10px; margin-left: 9px; } .hp-act:not(.on) { right: 44px; } }',
    // on paper the board is fitted to the text column (the screen's width in pixels means nothing there)
    '@media print { .hp-board canvas { width: 100% !important; height: auto !important; margin: 0 !important; } .hp-finger { display: none !important; } }',
  ].join('\n');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // ───────── markup ─────────
  var UNDO = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3 3 6l3 3"/><path d="M3 6h6.5a3.5 3.5 0 0 1 0 7H7"/></svg>';
  var ARROW = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
  var SVGNS = 'http://www.w3.org/2000/svg';
  host.innerHTML =
    '<div class="hp">' +
      '<div class="hp-top"><div class="hp-lens" role="group"></div><div class="hp-count" role="img"><i></i><b></b><span></span></div></div>' +
      '<div class="hp-seq" aria-hidden="true"><svg class="hp-arcs" xmlns="' + SVGNS + '"></svg><div class="hp-letters"></div></div>' +
      '<div class="hp-board"><canvas tabindex="0" role="application" aria-describedby="hpDesc"></canvas></div>' +
      '<div class="hp-foot"><p class="hp-how" aria-hidden="true"></p><p class="hp-verdict"></p><div class="hp-tools"><button type="button" class="doc hp-act" tabindex="-1" aria-hidden="true"></button><button type="button" class="doc hp-undo" tabindex="-1" aria-hidden="true">' + UNDO + '</button></div></div>' +
      '<p class="hp-sr hp-desc" id="hpDesc"></p><p class="hp-sr hp-live" aria-live="polite"></p>' +
      '<i class="hp-finger" aria-hidden="true"></i>' +
    '</div>';
  var root = host.firstChild;
  function q(sel) { return root.querySelector(sel); }
  var elLens = q('.hp-lens'), elCount = q('.hp-count'), elArcs = q('.hp-arcs'), elLetters = q('.hp-letters'), elBoard = q('.hp-board');
  var cv = q('canvas'), ctx = cv.getContext('2d'), elHow = q('.hp-how'), elVerdict = q('.hp-verdict'), elAct = q('.hp-act'), elUndo = q('.hp-undo'), elLive = q('.hp-live'), elDesc = q('.hp-desc'), elFinger = q('.hp-finger');
  var elSummary = null, elAbout = null;
  if (headEl) {
    var det = document.createElement('details'); det.className = 'hp-model';
    det.innerHTML = '<summary></summary><p class="hp-about"></p><p class="hp-refs">' +
      REFS.map(function (r) { return '<a href="' + r[2] + '" target="_blank" rel="noopener">' + nb(r[0]) + ' ' + nb(r[1]) + '</a>'; }).join('') + '</p>';
    headEl.appendChild(det);
    elSummary = det.querySelector('summary'); elAbout = det.querySelector('.hp-about');
  }
  elLens.innerHTML = CHAINS.map(function (c, i) { return '<button type="button" data-i="' + i + '"><span>' + c.seq.length + '</span></button>'; }).join('');

  // ───────── saved state: only the lengths solved, the length of the chain left open, and whether a bead was ever placed ─────────
  var KEY = 'hp-fold';
  var saved = (function () { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } })();
  // a save from before the tutorial (no v) counted the removed six-bead chain, HPHPPH, as 6: that is not the tutorial
  (Array.isArray(saved.solved) ? saved.solved : []).forEach(function (len) { CHAINS.forEach(function (c, i) { if (c.seq.length === len && (i !== TUT || saved.v >= 2)) c.solved = true; }); });
  var cur = Math.max(0, CHAINS.map(function (c) { return c.seq.length; }).indexOf(saved.last));   // anything else: the first chain
  var pend = -1;   // a chain chosen while the board fades out
  var everPlaced = !!saved.placed;
  function persist() {
    var o = { v: 2, solved: CHAINS.filter(function (c) { return c.solved; }).map(function (c) { return c.seq.length; }), last: CHAINS[pend >= 0 ? pend : cur].seq.length, placed: everPlaced };
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  }
  function C() { return CHAINS[cur]; }

  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function now() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function ease(x) { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); }
  function easeIO(x) { x = Math.max(0, Math.min(1, x)); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  var TAU = Math.PI * 2;

  // ───────── geometry ─────────
  // An odd number of lattice columns fills the text column, the outer ones exactly on its edges; always 7 rows.
  var ROWS = 7, MID = 3;
  var W = 0, wide = false, cols = 9, s = 40, R = 11, mH = 17, mV = 17, CW = 0, CH = 0, ox = 4;
  var cw = 15, sh = 0, Z = 24, FR = 16, dprNow = 1;
  function size() {
    var w = elBoard.clientWidth;
    if (!w) return false;
    var nw = w >= 600, iv = Math.max(8, 2 * Math.round(w / (nw ? 54 : 44) / 2));
    // a short screen (a phone on its side): more, closer columns, so that the board and the row under it fit below a
    // site's top bar (about 160 px for both); the dots come no closer than about 28 px. Measured only with a new width,
    // so a phone's toolbar coming and going does not change the board.
    var vh = window.innerHeight || 0, sMax = Math.max(28, (vh - 160) / 6);
    if (vh && w / iv > sMax) iv = 2 * Math.ceil(w / sMax / 2);
    W = w; wide = nw; cols = iv + 1; s = W / iv;
    R = Math.max(9.5, Math.min(15, 0.27 * s));
    mH = Math.ceil(R + 6); mV = mH;
    FR = Math.round(Math.max(18, Math.min(26, 0.5 * s)));     // about a fingertip, twice a bead
    elFinger.style.width = elFinger.style.height = 2 * FR + 'px'; elFinger.style.margin = (-FR) + 'px 0 0 ' + (-FR) + 'px';
    CW = W + 2 * mH; CH = 6 * s + 2 * mV;
    var dpr = dprNow = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr);
    cv.style.width = CW + 'px'; cv.style.height = CH + 'px';
    cv.style.margin = (-mV) + 'px ' + (-mH) + 'px';
    root.classList.toggle('wide', wide);
    setOrigin(); layoutSeq();
    return true;
  }
  function centre() { return (cols - 1) / 2 - C().shift; }
  function setOrigin() {
    var c = C(), x0 = 1e9, x1 = -1e9;
    (ghost ? ghost.path : c.path).forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); });
    ox = centre();
    if (ox + x0 < 0) ox = -x0;                          // after a resize, keep a chain built on a wider board in view
    if (ox + x1 > cols - 1) ox = Math.max(-x0, cols - 1 - x1);
    // ...and its head on a column that takes beads, so it can still grow: as far as the whole chain stays in view, or, for
    // a chain wider than the board, at the cost of its far end
    var hx = c.path[c.path.length - 1][0], a0 = wide ? 0 : 1, a1 = cols - (wide ? 1 : 2), fits = x1 - x0 <= cols - 1;
    if (ox + hx < a0) ox = fits ? Math.min(a0 - hx, cols - 1 - x1) : a0 - hx;
    else if (ox + hx > a1) ox = fits ? Math.max(a1 - hx, -x0) : a1 - hx;
  }
  function px(x) { return mH + (ox + x) * s; }
  function py(y) { return mV + (MID + y) * s; }
  // On a phone the outer columns stay drawn on the text edges but take no beads: a stroke from there would start inside
  // the system's edge-swipe (back) zone. Every optimum fits the columns in between.
  function fitsAt(o, path) {
    var a0 = wide ? 0 : 1, a1 = cols - (wide ? 1 : 2);
    for (var i = 0; i < path.length; i++) { var a = o + path[i][0], b = MID + path[i][1]; if (a < a0 || a > a1 || b < 0 || b > ROWS - 1) return false; }
    return true;
  }
  function inBoard(x, y) { return fitsAt(ox, [[x, y]]); }
  // after a resize moved the board off centre, it goes back to the centre as soon as the chain fits there
  function recentre() {
    var d = centre();
    if (ox === d || ghost || g || !fitsAt(d, C().path)) return;
    ox = d; kick();
  }

  // ───────── model ─────────
  function occ(path, x, y) { for (var i = 0; i < path.length; i++) if (path[i][0] === x && path[i][1] === y) return i; return -1; }
  function contactsOf(seq, path) {
    var out = [];
    for (var i = 0; i < path.length; i++) {
      if (seq.charAt(i) !== 'H') continue;
      for (var j = i + 3; j < path.length; j += 2) {      // on a square lattice only residues an odd number apart can touch
        if (seq.charAt(j) === 'H' && Math.abs(path[i][0] - path[j][0]) + Math.abs(path[i][1] - path[j][1]) === 1) out.push([i, j]);
      }
    }
    return out;
  }
  function canPlace(x, y) {
    var c = C(), path = c.path, h = path[path.length - 1];
    // (a head that a resize left on an outer column, its chain too wide to move it in, can still grow there)
    var ok = inBoard(x, y) || (!inBoard(h[0], h[1]) && ox + x >= 0 && ox + x <= cols - 1 && MID + y >= 0 && MID + y <= ROWS - 1);
    return path.length < c.seq.length && Math.abs(h[0] - x) + Math.abs(h[1] - y) === 1 && occ(path, x, y) < 0 && ok;
  }
  function freeNbrs() {
    var c = C(), path = c.path, h = path[path.length - 1], out = [];
    if (path.length >= c.seq.length) return out;
    [[1, 0], [0, -1], [-1, 0], [0, 1]].forEach(function (d) { if (canPlace(h[0] + d[0], h[1] + d[1])) out.push([h[0] + d[0], h[1] + d[1]]); });
    return out;
  }
  // the free points next to bead k, for a bead held still before it is moved
  function openAround(k) {
    var path = C().path, h = path[k], out = [];
    [[1, 0], [0, -1], [-1, 0], [0, 1]].forEach(function (d) { var x = h[0] + d[0], y = h[1] + d[1]; if (occ(path, x, y) < 0 && inBoard(x, y)) out.push([x, y]); });
    return out;
  }

  // ───────── editing ─────────
  // ghost: while a bead in the middle is grabbed, the chain as it was. The beads after the grabbed one show at 30% until
  // the finger follows them (they come back) or leaves their path (they drop). Letting go with a ghost restores it all.
  var ghost = null, anim = [], gone = [], clost = [], restoring = null;
  var pv = null, pvBack = null;         // the next bead pulled out of the head toward the finger
  function edited() {
    var c = C();
    clearTimeout(judgeTimer);
    if (c.state !== 'draw') { c.state = 'draw'; stateChanged(); }
  }
  function pushBead(p, from) {
    var c = C(), n = c.path.length, h = c.path[n - 1];
    c.path.push(p);
    anim[n] = reduced ? null : { from: from || [h[0], h[1]], t: now() };
  }
  function place(x, y) {
    var c = C();
    if (c.state === 'revealing' || !canPlace(x, y)) return false;
    var n = c.path.length, h = c.path[n - 1], from = null;
    if (pv && pv.n === n && h[0] + pv.dir[0] === x && h[1] + pv.dir[1] === y) from = [h[0] + pv.dir[0] * pv.amt, h[1] + pv.dir[1] * pv.amt];
    edited();
    if (ghost) { var gq = ghost.path[n]; if (!gq || gq[0] !== x || gq[1] !== y) dropGhost(n); }
    pushBead([x, y], from);
    pv = null;
    if (ghost && ghost.path.length === c.path.length) ghost = null;
    if (!everPlaced) { everPlaced = true; persist(); }
    afterEdit();
    return true;
  }
  function retract() {
    var c = C(), n = c.path.length;
    if (c.state === 'revealing' || n <= 2) return false;
    edited();
    var dq = drawnLat(n - 1, now());
    c.path.pop(); anim.length = c.path.length; pv = null;
    if (!ghost) gone.push({ q: dq, to: c.path[n - 2].slice(), r: c.seq.charAt(n - 1), t: now(), d: reduced ? 0 : 140, al: 1 });
    afterEdit();
    return true;
  }
  function home() {
    var c = C(), n = c.path.length;
    if (c.state === 'revealing' || n <= 2) return;
    edited(); ghost = null; pv = null;
    var t = now();
    for (var i = n - 1; i >= 2; i--) gone.push({ q: c.path[i].slice(), prev: c.path[i - 1].slice(), r: c.seq.charAt(i), t: t + (n - 1 - i) * 18, d: reduced ? 0 : 220, al: 1 });
    c.path.length = 2; anim.length = 2;
    afterEdit();
  }
  function cutForGrab(k) {
    var c = C();
    if (k >= c.path.length - 1) return;
    var was = c.state;
    edited();
    // on a touch screen the tail is already showing as a ghost (it dimmed when the hold took), so no fade-in
    ghost = { path: c.path.map(function (p) { return p.slice(); }), t: now() - (g && g.type === 'touch' ? 150 : 0), state: was };
    c.path.length = k + 1; anim.length = k + 1;
    afterEdit();
  }
  function dropGhost(n) {
    var c = C(), t = now();
    for (var i = n; i < ghost.path.length; i++) gone.push({ q: ghost.path[i].slice(), prev: ghost.path[i - 1].slice(), r: c.seq.charAt(i), t: t, d: reduced ? 0 : 200, al: 0.3 });
    ghost = null;
  }
  function restoreGhost() {
    if (!ghost) return false;
    var c = C(), was = ghost, n = c.path.length;
    ghost = null;
    if (n < was.path.length) {
      c.path = was.path;
      for (var i = n; i < c.path.length; i++) anim[i] = null;
      restoring = reduced ? null : { from: n, t: now() };
      if (was.state !== 'draw' && was.state !== 'revealing') { c.state = was.state; stateChanged(true); }
    }
    afterEdit(true);
    return true;
  }

  // After every change: contacts (born, kept as ghosts, or lost), the contact map, the counter, the sequence.
  var cborn = {}, prevReal = {}, prevGhost = {}, prevPos = [], bornText = '';
  function ghostContacts() {
    if (!ghost) return [];
    var n = C().path.length;
    return contactsOf(C().seq, ghost.path).filter(function (k) { return k[1] >= n; });
  }
  function afterEdit(quiet) {
    var c = C(), t = now(), real = contactsOf(c.seq, c.path), gh = ghostContacts();
    var realIds = {}, ghIds = {}, fresh = {}, born = 0;
    gh.forEach(function (k) { ghIds[k[0] + '-' + k[1]] = 1; });
    real.forEach(function (k) {
      var id = k[0] + '-' + k[1]; realIds[id] = 1;
      if (prevReal[id]) return;
      if (prevGhost[id] || quiet === true) cborn[id] = 1;
      else { cborn[id] = reduced ? 1 : t; fresh[id] = 1; born++; }
    });
    function lose(ids, al, d) {
      Object.keys(ids).forEach(function (id) {
        if (realIds[id] || ghIds[id]) return;
        var ij = id.split('-'), a = prevPos[+ij[0]], b = prevPos[+ij[1]];
        if (a && b && !reduced) clost.push({ a: a, b: b, t: t, d: d, al: al });
        delete cborn[id];
      });
    }
    lose(prevReal, 1, 150); lose(prevGhost, 0.3, 200);
    prevReal = realIds; prevGhost = ghIds;
    prevPos = (ghost ? ghost.path : c.path).map(function (p) { return p.slice(); });
    renderArcs(realIds, ghIds, fresh);
    counter(real.length); howRefresh(); showHow(); showUndo();
    updSeq(); guideSync();
    bornText = born && !quiet ? T().contact(real.length, c.best) : '';
    if (bornText) { buzz(8); if (lastType !== 'key') live(bornText); }   // a key's own line carries it
    kick();
  }

  // A complete chain is judged 300 ms after the finger lifts (or the last key or tap), never mid-drag.
  var judgeTimer = 0;
  function judgeSoon() { clearTimeout(judgeTimer); judgeTimer = setTimeout(judge, 300); }
  function rejudge() { var c = C(); if (c.state === 'draw' && c.path.length === c.seq.length) judgeSoon(); }
  function judge() {
    var c = C();
    if (g && g.mode !== 'tap') { judgeSoon(); return; }  // a finger that may still change the chain is down: look again once it lifts
    if (pend >= 0 || c.state !== 'draw' || c.path.length < c.seq.length) return;
    var e = contactsOf(c.seq, c.path).length;
    if (e >= c.best) {
      c.state = c.revealed ? 'shown' : 'solved';       // the best fold drawn again after it was shown is not a solve
      if (!c.revealed && !c.solved) { c.solved = true; persist(); }
    } else c.state = 'short';
    stateChanged();
    live(elVerdict.textContent);
  }

  // ───────── the best fold: the optimum sharing the longest start with the visitor's chain takes over from there ─────────
  var revTimer = 0;
  function reveal() {
    var c = C();
    if (c.state === 'revealing') return;
    endGesture(); ghost = null; pv = null; pvBack = null;
    var best = null, bl = -1;
    c.opt.forEach(function (m) {
      [false, true].forEach(function (f) {
        var w = walk(m, f), l = 0;
        while (l < c.path.length && w[l][0] === c.path[l][0] && w[l][1] === c.path[l][1]) l++;
        if (l > bl) { bl = l; best = w; }
      });
    });
    if (!fitsAt(ox, best)) ox = centre();             // a board moved off centre by a resize: the best fold is drawn centred
    var keep = Math.max(2, bl), steps = [], i;
    for (i = c.path.length - 1; i >= keep; i--) steps.push(-1);
    for (i = keep; i < best.length; i++) steps.push(best[i]);
    c.revealed = true; c.state = 'revealing'; stateChanged();
    clearTimeout(revTimer);
    var k = 0, t0 = now();
    function apply(stp) {
      var n = c.path.length;
      if (stp === -1) {
        var dq = drawnLat(n - 1, now());
        c.path.pop(); anim.length = c.path.length;
        if (!reduced) gone.push({ q: dq, to: c.path[n - 2].slice(), r: c.seq.charAt(n - 1), t: now(), d: 140, al: 1 });
      } else pushBead(stp.slice());
      afterEdit('reveal');
    }
    (function next() {
      if (C() !== c || c.state !== 'revealing') return;
      if (reduced) { while (k < steps.length) apply(steps[k++]); }
      if (k >= steps.length) {
        if (!reduced && now() - t0 < 320) { revTimer = setTimeout(next, 320 - (now() - t0)); return; }
        c.state = 'shown'; stateChanged(); live(elVerdict.textContent); return;
      }
      var stp = steps[k++];
      apply(stp);
      revTimer = setTimeout(next, stp === -1 ? 60 : 70);
    })();
  }

  // ───────── status: lengths, counter, sequence, verdict ─────────
  function lens() {
    var tx = T(), sel = pend >= 0 ? pend : cur;
    elLens.setAttribute('aria-label', tx.lengths);
    Array.prototype.forEach.call(elLens.children, function (b, i) {
      var c = CHAINS[i];
      b.setAttribute('aria-pressed', i === sel ? 'true' : 'false');
      b.classList.toggle('solved', c.solved);
      b.setAttribute('aria-label', tx.len(c, c.solved));
    });
  }
  var compact = false;
  function counter(e) {
    var c = C(), tx = T();
    if (e == null) e = contactsOf(c.seq, c.path).length;
    elCount.children[0].textContent = compact ? tx.cntShort : tx.cnt;
    elCount.children[1].textContent = e;
    // written only when it changes: a new "of" would take the solved colour at once instead of fading with the rest
    var sp = elCount.children[2], w = compact ? '/ ' + c.best : tx.of(c.best);
    if (sp.innerHTML !== w) sp.innerHTML = w;
    elCount.setAttribute('aria-label', tx.count(e, c.best));
  }
  // the full counter, unless it would come within 20 px of the last length or drop under the lengths (narrow screen,
  // large text). It is tried in a row held at its height, so the page never changes length while it is measured.
  function fitCount() {
    var top = elCount.parentNode, h = top.getBoundingClientRect().height;
    if (h) top.style.height = h + 'px';
    compact = false; counter();
    var a = elLens.lastElementChild.firstChild.getBoundingClientRect(), b = elCount.getBoundingClientRect();
    if (a.width && (b.left - a.right < 20 || b.top > a.bottom)) { compact = true; counter(); }
    top.style.height = '';
  }
  function buildSeq() {
    var c = C();
    elLetters.innerHTML = c.seq.split('').map(function (r) { return '<i class="' + (r === 'H' ? 'h' : 'p') + '">' + r + '</i>'; }).join('');
    while (elArcs.firstChild) elArcs.removeChild(elArcs.firstChild);
    arcEls = {};
    layoutSeq();
  }
  function layoutSeq() {
    var c = C(), L = c.seq.length, fs = parseFloat(getComputedStyle(elLetters).fontSize) || (wide ? 13 : 12);
    cw = Math.max(8, Math.min(wide ? 18 : 15, Math.floor(W / L)));
    sh = Math.max(0, (cw - 0.6 * fs) / 2);     // the first letter's left edge sits on the column edge
    Z = wide ? 30 : 24;
    elLetters.style.marginLeft = (-sh) + 'px';
    Array.prototype.forEach.call(elLetters.children, function (el) { el.style.width = cw + 'px'; });
    elArcs.setAttribute('width', Math.max(1, W)); elArcs.setAttribute('height', Z);
    elArcs.style.width = Math.max(1, W) + 'px'; elArcs.style.height = Z + 'px';
    Object.keys(arcEls).forEach(function (id) { arcEls[id].setAttribute('d', arcD(id)); });
  }
  function updSeq() {
    var c = C(), n = c.path.length;
    Array.prototype.forEach.call(elLetters.children, function (el, i) {
      el.classList.toggle('un', i > n || (i === n && c.state === 'revealing'));
      el.classList.toggle('nx', i === n && n < c.seq.length && c.state !== 'revealing');
    });
  }
  // the contact map: one arc over the letters per contact; long-range contacts arch over short ones
  var arcEls = {};
  function arcD(id) {
    var ij = id.split('-'), i = +ij[0], j = +ij[1], L = C().seq.length;
    var x1 = i * cw + cw / 2 - sh, x2 = j * cw + cw / 2 - sh, h = Math.min(Z - 0.5, Math.max(6, Z * Math.sqrt((j - i) / (L - 1))));
    var y = Z - 0.5;
    return 'M' + x1.toFixed(2) + ' ' + y + 'A' + ((x2 - x1) / 2).toFixed(2) + ' ' + h.toFixed(2) + ' 0 0 1 ' + x2.toFixed(2) + ' ' + y;
  }
  function renderArcs(realIds, ghIds, fresh) {
    var want = {};
    Object.keys(realIds).forEach(function (id) { want[id] = 'r'; });
    Object.keys(ghIds).forEach(function (id) { if (!want[id]) want[id] = 'g'; });
    Object.keys(arcEls).forEach(function (id) {
      if (want[id]) return;
      var el = arcEls[id]; delete arcEls[id];
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 220);
    });
    Object.keys(want).forEach(function (id) {
      var el = arcEls[id];
      if (!el) {
        el = document.createElementNS(SVGNS, 'path');
        el.setAttribute('d', arcD(id));
        elArcs.appendChild(el); arcEls[id] = el;
        if (fresh[id]) drawIn(el);
      }
      el.classList.toggle('gh', want[id] === 'g');
    });
  }
  function drawIn(el) {
    var L = 0;
    try { L = el.getTotalLength(); } catch (e) {}
    if (!L) return;
    el.style.transition = 'none';
    el.style.strokeDasharray = L + ' ' + L; el.style.strokeDashoffset = String(L);
    el.getBoundingClientRect();
    el.style.transition = '';
    el.style.strokeDashoffset = '0';
    setTimeout(function () { el.style.strokeDasharray = ''; el.style.strokeDashoffset = ''; }, 420);
  }

  // a verdict comes as phrases: where it has to, it breaks between them (inside one only when a phrase alone is too wide);
  // the button beside it says Next or offers the best fold
  function verdictHtml(v) { return [].concat(v).map(function (x) { return '<span class="hp-ln">' + x + '</span>'; }).join(' '); }
  function actHtml(act, tx) { return act === 'next' ? '<span>' + tx.next + '</span>' + ARROW : act === 'reveal' ? '<span>' + tx.reveal + '</span>' : ''; }
  var nowTimer = 0, actFrom = 0;
  function stateChanged(quick) {
    var c = C(), tx = T(), e = contactsOf(c.seq, c.path).length;
    if (quick) { root.classList.add('hp-now'); clearTimeout(nowTimer); nowTimer = setTimeout(function () { root.classList.remove('hp-now'); }, 60); }
    root.setAttribute('data-s', c.state);
    var v = '', act = '', dim = false, last = cur === CHAINS.length - 1;
    if (c.state === 'solved') { v = tx.solved(c); act = last ? '' : 'next'; }
    else if (c.state === 'short') { v = tx.short(c.best - e); act = 'reveal'; dim = true; }
    else if (c.state === 'shown') { v = tx.shown(c); act = last ? '' : 'next'; dim = true; }
    if (v) { elVerdict.innerHTML = verdictHtml(v); elVerdict.classList.toggle('dim', dim); }
    elVerdict.classList.toggle('on', !!v);
    elVerdict.setAttribute('aria-hidden', v ? 'false' : 'true');   // a verdict fading out is not read again
    elDesc.textContent = tx.desc(c);
    if (!act && document.activeElement === elAct) cv.focus({ preventScroll: true });   // focus never stays on a button that goes
    if (act) elAct.innerHTML = actHtml(act, tx);
    if (act && act !== elAct.getAttribute('data-act')) actFrom = quick ? 0 : now() + (reduced ? 300 : c.state === 'solved' ? 900 : 400);
    elAct.setAttribute('data-act', act);
    elAct.classList.toggle('on', !!act);
    elAct.tabIndex = act ? 0 : -1;
    elAct.setAttribute('aria-hidden', act ? 'false' : 'true');
    setLat(c.state === 'solved' ? 0.4 : 1, quick);
    counter(e); lens(); updSeq(); howRefresh(); showHow(); showUndo(); guideSync();
    kick();
  }
  // shown exactly while the open chain is drawn and unfinished; it leaves when the last bead lands, before the verdict comes
  var howKeys = false, howSwap = 0;
  function showHow() { var c = C(); elHow.classList.toggle('on', !howSwap && c.state === 'draw' && c.path.length < c.seq.length && pend < 0); }
  function showUndo() {
    var c = C(), on = c.path.length > 2 && c.state !== 'revealing' && pend < 0;
    if (!on && document.activeElement === elUndo) cv.focus({ preventScroll: true });   // focus never stays on a button that goes
    elUndo.classList.toggle('on', on);
    elUndo.tabIndex = on ? 0 : -1;
    elUndo.setAttribute('aria-hidden', on ? 'false' : 'true');
  }
  // the second sentence: how to move (by key on keyboard focus); on the tutorial, the move the finger shows and what it
  // does (the first move after how the beads read, the later ones on their own)
  var howHtml = '';
  // a chain run into a dead end before its last bead (on the tutorial the finger's own line says what to do)
  function stuck() { var c = C(); return c.state === 'draw' && pend < 0 && c.path.length < c.seq.length && !freeNbrs().length; }
  function howWant() {
    var tx = T(), m = guideMove(), k = howKeys;
    if (!m && stuck()) return k ? tx.kStuck : tx.stuck;
    if (m && m.kind === 'drag') return tutLine(tx, m.from - 1, m.dir, k);
    return tx.how + ' ' + (!m ? (k ? tx.keys : tx.drag) : (k ? tx.kUndo : tx.tUndo));
  }
  function tutLine(tx, i, d, k) { return (i ? '' : tx.how + ' ') + tx.tut(i, d, k); }
  function howText() { howHtml = howWant(); elHow.innerHTML = howHtml; }
  // the row under the board keeps the height of the tallest thing it can show: every line (the tutorial's lines differ
  // in length) and every verdict of every chain, each in the row it comes in (beside Next, the reveal button or no
  // button, and the undo). So the foot and the page below never move when the line changes or a verdict comes, and
  // the height is the same from chain to chain. Measured again on a new width, text size, language or font.
  // All of it is measured in a copy of the row, made and taken away again before anything is drawn: the page itself
  // never changes length while it is measured (a page standing at its very end that shortens for a moment is pulled
  // up by the browser and stays there).
  function howFit() {
    var tx = T(), h = 0, list = [], most = 0;
    var all = ['drag', 'keys', 'tUndo', 'kUndo'].map(function (k) { return tx.how + ' ' + tx[k]; }).concat([tx.stuck, tx.kStuck]);
    [false, true].forEach(function (f) {                  // the tutorial's lines, along its fold or the mirror image
      var w = walk(CHAINS[TUT].opt[0], f);
      for (var i = 0; i + 2 < w.length; i++) [false, true].forEach(function (k) { all.push(tutLine(tx, i, dirOf(w[i + 1], w[i + 2]), k)); });
    });
    CHAINS.forEach(function (c, i) { var nx = i === CHAINS.length - 1 ? '' : 'next'; list.push([tx.solved(c), nx], [tx.shown(c), nx]); most = Math.max(most, c.best); });
    for (var d = 1; d <= most; d++) list.push([tx.short(d), 'reveal']);
    var foot = elHow.parentNode, f = document.createElement('div');
    f.className = 'hp-foot'; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:absolute;left:0;right:0;top:0;margin:0;visibility:hidden;pointer-events:none';
    f.innerHTML = '<p class="hp-how"></p><p class="hp-verdict"></p><div class="hp-tools"><button type="button" class="doc hp-act" tabindex="-1"></button><button type="button" class="doc hp-undo on" tabindex="-1">' + UNDO + '</button></div>';
    var fh = f.querySelector('.hp-how'), fv = f.querySelector('.hp-verdict'), fa = f.querySelector('.hp-act');
    foot.appendChild(f);
    all.forEach(function (x) { fh.innerHTML = x; h = Math.max(h, fh.getBoundingClientRect().height); });
    fh.innerHTML = '';
    list.forEach(function (x) {
      fv.innerHTML = verdictHtml(x[0]); fa.innerHTML = actHtml(x[1], tx); fa.classList.toggle('on', !!x[1]);
      h = Math.max(h, f.getBoundingClientRect().height);
    });
    foot.removeChild(f);
    if (h) elHow.style.minHeight = (Math.ceil(h * 10 - 1e-6) / 10).toFixed(1) + 'px';   // rounded up, never down
  }
  // a new line never shows in mid-fade: the line fades out, changes once it is gone, and fades back in if it still belongs
  function howRefresh() {
    if (howSwap || howWant() === howHtml) return;
    elHow.classList.remove('on');
    howSwap = setTimeout(function () { howSwap = 0; howText(); showHow(); }, reduced ? 0 : 300);
  }
  // keyboard focus on the board turns the second sentence to the keys (and the finger to a pale bead)
  function howMode() {
    var k = keyMode();
    if (k === howKeys) return;
    howKeys = k;
    howRefresh(); guideSync();
  }
  function texts() {
    var tx = T();
    if (headEl) {
      var h = headEl.querySelector('[data-hp="title"]'), n = headEl.querySelector('[data-hp="note"]');
      if (h) h.innerHTML = tx.title;
      if (n) n.innerHTML = tx.note;
    }
    if (elSummary) elSummary.textContent = tx.model;
    if (elAbout) elAbout.innerHTML = minus(tx.about);
    cv.setAttribute('aria-label', tx.board);
    elUndo.title = tx.undo;
    if (!howSwap) howText();
    stateChanged(true);
    fitCount(); howFit();
  }
  var liveTimer = 0;
  function live(text) {
    clearTimeout(liveTimer);
    elLive.textContent = '';
    liveTimer = setTimeout(function () {
      elLive.textContent = text;
      liveTimer = setTimeout(function () { elLive.textContent = ''; }, 3000);   // said once, then gone from the page
    }, 30);
  }
  var lastType = 'mouse';
  function buzz(ms) { if (!reduced && lastType === 'touch' && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } }

  // ───────── switching chains: board, sequence and counter fade out (250 ms) and back in (450 ms) ─────────
  var swapTimer = 0;
  function choose(i, focusBoard) {
    // the open chain chosen again does nothing, except the tutorial once it is done: it starts over, to be followed again
    if (i < 0 || i >= CHAINS.length || (i === (pend >= 0 ? pend : cur) && !(i === TUT && pend < 0 && C().state !== 'draw'))) return;
    endGesture(); clearTimeout(revTimer);
    if (C().state === 'revealing') C().state = 'shown';
    if (pend < 0) judge();                              // a chain finished a moment ago is judged before it is left
    clearTimeout(judgeTimer);
    if (i === cur && pend < 0) live(T().back(2, C().seq.length));   // the done tutorial starting over is said, as Home says it
    pend = i; lens(); persist(); guideSync();
    root.classList.add('swap');
    clearTimeout(swapTimer);
    swapTimer = setTimeout(function () {
      cur = pend; pend = -1;
      var c = C();
      // a revealed chain starts fresh, and so does the tutorial once it is done (to be followed again)
      if (c.revealed || (cur === TUT && c.state !== 'draw')) { c.path = start(); c.state = 'draw'; c.revealed = false; }
      ghost = null; pv = null; pvBack = null; anim = []; gone = []; clost = []; restoring = null; cborn = {}; hover = null;
      setOrigin(); buildSeq();
      prevReal = {}; prevGhost = {};
      contactsOf(c.seq, c.path).forEach(function (k) { var id = k[0] + '-' + k[1]; cborn[id] = 1; prevReal[id] = 1; });
      prevPos = c.path.map(function (p) { return p.slice(); });
      renderArcs(prevReal, {}, {});
      stateChanged(true); rejudge();
      root.classList.remove('swap');
      if (focusBoard) cv.focus();
      guideSync(900);
    }, reduced ? 0 : 250);
  }

  // ───────── colours ─────────
  var K = {};
  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    ['bg', 'ink', 'muted', 'faint', 'line-strong', 'accent'].forEach(function (k) { K[k] = cs.getPropertyValue('--' + k).trim() || '#888'; });
  }
  var MONO = '"IBM Plex Mono", ui-monospace, monospace';

  // ───────── drawing (on demand; nothing runs while nothing changes) ─────────
  var lat = { from: 1, to: 1, t: 0, d: 1 };
  function latNow(t) { var k = (t - lat.t) / lat.d; return k <= 0 ? lat.from : k >= 1 ? lat.to : lat.from + (lat.to - lat.from) * easeIO(k); }
  function setLat(to, quick) {
    var t = now();
    if (quick || reduced) { lat = { from: to, to: to, t: t, d: 1 }; return; }
    if (to === lat.to) return;
    var v = latNow(t);
    lat = to < 1 ? { from: v, to: to, t: t + 200, d: 900 } : { from: v, to: to, t: t, d: 300 };
  }
  var flashT = -1e9;
  var raf = 0;
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame() { raf = 0; if (draw(now())) raf = requestAnimationFrame(frame); }

  // a bead's lattice position as drawn (a new bead settles onto its point in 120 ms)
  function drawnLat(i, t) {
    var c = C(), p = c.path[i], a = anim[i];
    if (!p) return [0, 0];
    if (!a) return p.slice();
    var k = (t - a.t) / 120;
    if (k >= 1) { anim[i] = null; return p.slice(); }
    var e = ease(k);
    return [a.from[0] + (p[0] - a.from[0]) * e, a.from[1] + (p[1] - a.from[1]) * e];
  }

  function draw(t) {
    var c = C(), path = c.path, n = path.length, L = c.seq.length, busy = false, i;
    if (!CW) return false;
    var sc = cv.width / CW;
    ctx.setTransform(sc, 0, 0, sc, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var taken = {};
    (ghost ? ghost.path : path).forEach(function (p) { taken[(ox + p[0]) + ',' + (MID + p[1])] = 1; });
    path.forEach(function (p) { taken[(ox + p[0]) + ',' + (MID + p[1])] = 1; });

    // lattice: dots only, none under a bead or a ghost; at the optimum they step back to 40%
    var la = latNow(t); if (t < lat.t + lat.d) busy = true;
    ctx.fillStyle = K['line-strong']; ctx.globalAlpha = la;
    var dr = wide ? 1.4 : 1.2;
    ctx.beginPath();
    for (var a = 0; a < cols; a++) for (var b = 0; b < ROWS; b++) {
      if (taken[a + ',' + b]) continue;
      var X = mH + a * s, Y = mV + b * s;
      ctx.moveTo(X + dr, Y); ctx.arc(X, Y, dr, 0, TAU);
    }
    ctx.fill();
    ctx.globalAlpha = 1;

    // A bead held still on a touch screen (the grab has taken, the finger has not moved yet) shows the beads after it as
    // the ghost they become once the finger moves: the signal that the hold took, where the finger does not cover it.
    var held = g && g.type === 'touch' && g.mode === 'grab' && !g.moved && g.k < n - 1 ? g.k : -1, full = held >= 0 ? held : n - 1;
    // where the chain can go next (from the held bead while there is one)
    var growing = c.state === 'draw' && n < L;
    var hints = held >= 0 ? openAround(held) : growing ? freeNbrs() : [];
    if (hints.length) {
      ctx.fillStyle = K.muted; ctx.beginPath();
      hints.forEach(function (p) { var X = px(p[0]), Y = py(p[1]); ctx.moveTo(X + 2.2, Y); ctx.arc(X, Y, 2.2, 0, TAU); });
      ctx.fill();
    }

    // drawn positions of the chain
    var P = [];
    for (i = 0; i < n; i++) { var dl = drawnLat(i, t); if (anim[i]) busy = true; P.push({ x: px(dl[0]), y: py(dl[1]) }); }
    var bw = wide ? 2 : 1.75;

    // the old chain while a middle bead is grabbed
    var ga = 0;
    if (ghost) {
      ga = 0.3 * (reduced ? 1 : ease((t - ghost.t) / 150)); if (t - ghost.t < 150) busy = true;
      for (i = n; i < ghost.path.length; i++) {
        var gp = ghost.path[i], gprev = i === n ? P[n - 1] : { x: px(ghost.path[i - 1][0]), y: py(ghost.path[i - 1][1]) };
        bond(gprev.x, gprev.y, px(gp[0]), py(gp[1]), ga, bw);
      }
      for (i = n; i < ghost.path.length; i++) bead(px(ghost.path[i][0]), py(ghost.path[i][1]), c.seq.charAt(i), ga, true);
    }

    // beads taken away: back into the bead before them, or fading where they were
    gone = gone.filter(function (g0) {
      var k = g0.d ? (t - g0.t) / g0.d : 1;
      if (k >= 1) return false;
      busy = true;
      var e = ease(Math.max(0, k)), x = g0.q[0], y = g0.q[1];
      if (g0.to) { x += (g0.to[0] - x) * e; y += (g0.to[1] - y) * e; }
      var al = g0.al * (1 - e), from = g0.to || g0.prev;
      if (from) bond(px(from[0]), py(from[1]), px(x), py(y), al, bw);
      bead(px(x), py(y), g0.r, al, g0.al < 1);
      return true;
    });

    // bonds (after a held bead: at ghost strength)
    ctx.strokeStyle = K.muted; ctx.lineWidth = bw; ctx.globalAlpha = 1;
    ctx.beginPath();
    for (i = 0; i <= full; i++) { if (i === 0) ctx.moveTo(P[i].x, P[i].y); else ctx.lineTo(P[i].x, P[i].y); }
    ctx.stroke();
    for (i = full + 1; i < n; i++) bond(P[i - 1].x, P[i - 1].y, P[i].x, P[i].y, 0.3, bw);

    // the next bead pulled out of the head toward the finger (45%), sliding back in when let go
    var head = P[n - 1], pull = null;
    if (pv && pv.n === n && g && n < L) pull = { dir: pv.dir, amt: pv.amt };
    else if (pvBack && pvBack.n === n && n < L) {
      var kb = (t - pvBack.t) / 120;
      if (kb >= 1) pvBack = null; else { pull = { dir: pvBack.dir, amt: pvBack.amt * (1 - ease(kb)) }; busy = true; }
    }
    if (pull && pull.amt > 0.02) {
      var qx = head.x + pull.dir[0] * pull.amt * s, qy = head.y + pull.dir[1] * pull.amt * s;
      bond(head.x, head.y, qx, qy, 0.45, bw);
      bead(qx, qy, c.seq.charAt(n), 0.45, true);
    }
    // the next bead under the mouse; otherwise, on the tutorial, the move the finger shows
    var hv = hover && !g && growing && canPlace(hover[0], hover[1]);
    if (hv) {
      bond(head.x, head.y, px(hover[0]), py(hover[1]), 0.3, bw);
      bead(px(hover[0]), py(hover[1]), c.seq.charAt(n), 0.3, true);
    }
    busy = drawGuide(t, P, bw, hv) || busy;

    // contacts: three bronze dashes in the gap between two H, drawn outward from the middle
    ctx.strokeStyle = K.accent; ctx.lineWidth = 2; ctx.lineCap = 'butt';
    contactsOf(c.seq, path).forEach(function (k) {
      var b0 = cborn[k[0] + '-' + k[1]] || 1, pr = b0 === 1 ? 1 : ease((t - b0) / 220);
      if (pr < 1) busy = true;
      dashes(P[k[0]], P[k[1]], pr, k[1] > full ? 0.3 : 1);
    });
    if (ghost) ghostContacts().forEach(function (k) {
      var A = k[0] < n ? P[k[0]] : { x: px(ghost.path[k[0]][0]), y: py(ghost.path[k[0]][1]) };
      dashes(A, { x: px(ghost.path[k[1]][0]), y: py(ghost.path[k[1]][1]) }, 1, ga);
    });
    clost = clost.filter(function (l) {
      var k = (t - l.t) / l.d;
      if (k >= 1) return false;
      busy = true;
      dashes({ x: px(l.a[0]), y: py(l.a[1]) }, { x: px(l.b[0]), y: py(l.b[1]) }, 1, l.al * (1 - k));
      return true;
    });
    ctx.lineCap = 'round';

    // beads
    for (i = 0; i < n; i++) {
      var al = 1;
      if (restoring && i >= restoring.from) {
        var kr = (t - restoring.t) / 150;
        if (kr >= 1) restoring = null; else { al = 0.3 + 0.7 * ease(kr); busy = true; }
      }
      if (i > full) al = 0.3;
      bead(P[i].x, P[i].y, c.seq.charAt(i), al, i > full);
    }

    // the head's ring (on the grabbed bead while it is held still)
    // (a short fold keeps it on its end bead: drag from there to take beads back and try again)
    var ringAt = -1, kf = keyFocus();
    if (g && g.mode === 'grab' && !g.moved) ringAt = Math.min(g.k, n - 1);
    else if (growing || c.state === 'short' || (g && (g.mode === 'draw' || g.mode === 'grab')) || kf) ringAt = n - 1;
    if (ringAt >= 0 && (c.state !== 'revealing' || kf)) {
      var fk = (t - flashT) / 600, ra = 0.35;
      if (fk < 1) { ra = 0.35 + 0.45 * Math.sin(Math.PI * Math.max(0, fk)); busy = true; }
      // keyboard focus: the ring at full strength in bronze, as wide as the site's own focus outline
      ctx.globalAlpha = kf ? 1 : ra;
      ctx.strokeStyle = kf ? K.accent : K.ink; ctx.lineWidth = kf ? 1.5 : 1;
      // the ring opens where the bead's contacts leave it (6 px of arc), so their dashes pass through instead of crossing it
      var rr = R + 4.5, gw = 3 / rr, gaps = [], cx0 = P[ringAt].x, cy0 = P[ringAt].y;
      contactsOf(c.seq, path).forEach(function (k) {
        var o = k[0] === ringAt ? k[1] : k[1] === ringAt ? k[0] : -1;
        if (o >= 0) gaps.push(Math.atan2(P[o].y - cy0, P[o].x - cx0));
      });
      ctx.beginPath();
      if (!gaps.length) ctx.arc(cx0, cy0, rr, 0, TAU);
      else {
        gaps.sort(function (a, b) { return a - b; });
        gaps.forEach(function (a, j) {
          var b = (j + 1 < gaps.length ? gaps[j + 1] : gaps[0] + TAU) - gw;
          ctx.moveTo(cx0 + rr * Math.cos(a + gw), cy0 + rr * Math.sin(a + gw)); ctx.arc(cx0, cy0, rr, a + gw, b);
        });
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // N and C, on the diagonal into the emptiest lattice square next to the end bead
    ctx.font = '400 9.5px ' + MONO; ctx.fillStyle = K.faint; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    label('N', 0, P, taken);
    if (n === L && n - 1 <= full) label('C', n - 1, P, taken);   // a held bead's tail previews the ghost, which has no C
    return busy;
  }
  function bond(x1, y1, x2, y2, al, w) {
    var dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
    if (al <= 0.01 || d < 2 * R + 0.5) return;
    var ux = dx / d, uy = dy / d;
    ctx.globalAlpha = al; ctx.strokeStyle = K.muted; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1 + ux * R, y1 + uy * R); ctx.lineTo(x2 - ux * R, y2 - uy * R); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // H: a solid ink disc. P: the page colour inside a muted ring. Shape, not colour, tells them apart.
  // A faint bead (ghost, pull, guide) first clears the lattice under it, so it reads as a pale bead and not as a target.
  function bead(x, y, r, al, clear) {
    if (al <= 0.01) return;
    if (clear && al < 1) { ctx.globalAlpha = Math.min(1, al / 0.3); ctx.fillStyle = K.bg; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = al;
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU);
    if (r === 'H') { ctx.fillStyle = K.ink; ctx.fill(); }
    else {
      ctx.fillStyle = K.bg; ctx.fill();
      ctx.strokeStyle = K.muted; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, R - 0.75, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function dashes(A, B, pr, al) {
    var dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
    if (d < 1 || al <= 0.01) return;
    var ux = dx / d, uy = dy / d, mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, u = (d - 2 * R - 4) / 5;
    if (u < 0.6) return;
    var e = pr * 2.5 * u;
    ctx.globalAlpha = al; ctx.beginPath();
    [-2, 0, 2].forEach(function (o) {
      var a0 = Math.max(o * u - u / 2, -e), a1 = Math.min(o * u + u / 2, e);
      if (a1 > a0) { ctx.moveTo(mx + ux * a0, my + uy * a0); ctx.lineTo(mx + ux * a1, my + uy * a1); }
    });
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  function label(ch, i, P, taken) {
    var p = C().path[i];
    if (!p || !P[i]) return;
    var a = ox + p[0], b = MID + p[1], best = null, bn = 9;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (d) {
      var a2 = a + d[0], b2 = b + d[1];
      if (a2 < 0 || a2 > cols - 1 || b2 < 0 || b2 > ROWS - 1) return;
      var k = (taken[a2 + ',' + b] ? 1 : 0) + (taken[a + ',' + b2] ? 1 : 0) + (taken[a2 + ',' + b2] ? 1 : 0);
      if (k < bn) { bn = k; best = d; }
    });
    if (!best) return;
    var o = (R + 13) / Math.SQRT2;       // clear of the ring an end bead can wear
    ctx.fillText(ch, P[i].x + best[0] * o, P[i].y + best[1] * o + 0.5);
  }
  function keyFocus() { try { return document.activeElement === cv && cv.matches(':focus-visible'); } catch (e) { return false; } }
  function keyMode() { try { var a = document.activeElement; return (a === cv || a === elUndo || a === elAct) && a.matches(':focus-visible'); } catch (e) { return false; } }

  // ───────── the tutorial: a finger shows the next move and waits for the visitor to make it ─────────
  // Each time the tutorial is open: press the end bead and drag it up a dot, then left (the two H touch), left again (the
  // P stays outside), and down (the last H touches the first): its one best fold. A bead put anywhere else: the finger
  // presses the undo. The finger shows while the board is in view
  // and nothing is pressed, again and again with a pause between; it steps aside for a touch and comes back after it.
  // Under reduced motion or keyboard focus a pale bead marks the next move instead, with no finger.
  var gd = null, gdTimer = 0, gdNext = '', inView = false, fingerOn = false, fingerPark = 0;
  var GD_DRAG = 2600, GD_DRAG_LOOP = 4300, GD_TAP = 1400, GD_TAP_LOOP = 3200;
  // the move the tutorial needs next, along its fold (or the mirror image); null when there is none to show
  function guideMove() {
    var c = C(), p = c.path, n = p.length;
    if (cur !== TUT || pend >= 0) return null;
    if (c.state === 'short') return { kind: 'undo' };
    if (c.state !== 'draw' || n >= c.seq.length) return null;
    for (var f = 0; f < 2; f++) {                         // up first: on every board the first chain has room above
      var w = walk(c.opt[0], f === 1), ok = true;
      for (var i = 0; i < n && ok; i++) ok = w[i][0] === p[i][0] && w[i][1] === p[i][1];
      if (ok && canPlace(w[n][0], w[n][1])) return { kind: 'drag', from: n - 1, to: w[n].slice(), dir: dirOf(w[n - 1], w[n]) };
    }
    return { kind: 'undo' };
  }
  function dirOf(a, b) { return b[0] > a[0] ? 'R' : b[0] < a[0] ? 'L' : b[1] < a[1] ? 'U' : 'D'; }
  function guideKey(m) { return m ? m.kind + (m.to ? ':' + m.to.join(',') : '') : ''; }
  // a finger (or the mouse) busy on the board: the guide steps aside until it lets go
  function handBusy() { return !!g && (g.type === 'mouse' || g.mode === 'draw' || g.mode === 'grab'); }
  function guideOff() {
    clearTimeout(gdTimer); gdTimer = 0; gdNext = '';
    if (gd) { gd = null; kick(); }
    fingerOff();
  }
  // brings the guide up to date: wait (delay ms, or 700) before a finger appears; a delay given restarts it
  function guideSync(delay) {
    var m = guideMove(), still = reduced || howKeys, key = guideKey(m) + (still ? '/s' : '');
    if (!m || handBusy() || (!still && !inView)) { guideOff(); return; }
    if (delay == null && ((gd && guideKey(gd) + (gd.still ? '/s' : '') === key) || (gdTimer && gdNext === key))) return;
    guideOff();
    if (still) { m.still = true; gd = m; kick(); return; }
    gdNext = key;
    gdTimer = setTimeout(function () {
      gdTimer = 0; gdNext = '';
      var m2 = guideMove();
      if (!m2 || guideKey(m2) !== guideKey(m) || handBusy() || !inView || reduced || howKeys) { guideSync(); return; }
      gd = m2; guideLoop();
    }, delay == null ? 700 : delay);
  }
  function guideLoop() {
    if (!gd || gd.still) return;
    gd.t0 = now(); kick();
    gdTimer = setTimeout(guideLoop, gd.kind === 'undo' ? GD_TAP_LOOP : GD_DRAG_LOOP);
  }
  // any real input: the finger steps aside at once and comes back after a pause, if the move is still to make
  function noteInput() { guideSync(1600); }
  // x, y: where on the screen (the finger is placed inside the puzzle, whose top border it clears)
  function fingerAt(x, y, k, al) {
    var rr = root.getBoundingClientRect();
    x -= rr.left + root.clientLeft; y -= rr.top + root.clientTop;
    if (!fingerOn) { clearTimeout(fingerPark); elFinger.style.display = 'block'; elFinger.style.transition = 'none'; fingerOn = true; }
    elFinger.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + k.toFixed(3) + ')';
    elFinger.style.opacity = Math.max(0, Math.min(1, al)).toFixed(3);
  }
  function fingerOff() {
    elUndo.classList.remove('cue');
    if (!fingerOn) return;
    fingerOn = false;
    elFinger.style.transition = 'opacity 0.15s ease-out';
    elFinger.style.opacity = '0';
    // faded, it leaves the layout (where it last was may be off a screen turned since)
    clearTimeout(fingerPark);
    fingerPark = setTimeout(function () { if (!fingerOn) { elFinger.style.display = ''; elFinger.style.transform = ''; } }, 200);
  }
  // the contact a move makes, drawn from the gap's middle outward as the bead arrives
  function guideContacts(m, B, pr, al, P) {
    var c = C(), after = c.path.concat([m.to]), j = after.length - 1;
    ctx.strokeStyle = K.accent; ctx.lineWidth = 2; ctx.lineCap = 'butt';
    contactsOf(c.seq, after).forEach(function (k) { if (k[1] === j) dashes(P[k[0]], B, pr, al); });
    ctx.lineCap = 'round';
  }
  function drawGuide(t, P, bw, hv) {
    var m = gd, c = C();
    if (!m || hv) { fingerOff(); return false; }
    if (m.kind === 'drag') {
      var A = P[m.from], B = { x: px(m.to[0]), y: py(m.to[1]) }, r = c.seq.charAt(m.from + 1);
      if (!A) { fingerOff(); return false; }
      if (m.still) {
        bond(A.x, A.y, B.x, B.y, 0.3, bw); bead(B.x, B.y, r, 0.3, true);
        guideContacts(m, B, 1, 0.3, P);
        return false;
      }
      var k = t - m.t0;
      if (k >= GD_DRAG) { fingerOff(); return false; }
      // down on the end bead (0.38 s), pressed (0.24 s), dragged to the point (0.9 s), held (0.2 s), lifted (0.4 s)
      var u = k < 620 ? 0 : easeIO((k - 620) / 900), fx = A.x + (B.x - A.x) * u, fy = A.y + (B.y - A.y) * u;
      var fa = k < 380 ? ease(k / 380) : k < 1720 ? 1 : 1 - ease((k - 1720) / 400);
      var fs = k < 380 ? 1.18 - 0.18 * ease(k / 380) : k < 1720 ? 1 - 0.12 * ease((k - 380) / 180) : 0.88 + 0.24 * ease((k - 1720) / 400);
      // the bead it pulls out of the end bead, at the strength of a real pull; it stays a moment where it landed
      var ga = k < 620 ? 0 : k < 2000 ? 0.45 : 0.45 * (1 - ease((k - 2000) / 600));
      if (ga > 0.01 && u > 0.02) {
        bond(A.x, A.y, fx, fy, ga, bw); bead(fx, fy, r, ga, true);
        if (k > 1450) guideContacts(m, { x: fx, y: fy }, ease((k - 1450) / 220), ga, P);
      }
      var cr = cv.getBoundingClientRect();
      fingerAt(cr.left + fx, cr.top + fy, fs, fa);
      return true;
    }
    // the way back: the finger presses the undo (the button answers as it would to a real press)
    if (m.still || !elUndo.classList.contains('on')) { fingerOff(); return false; }
    var k2 = t - m.t0;
    if (k2 >= GD_TAP) { fingerOff(); return false; }
    var ur = elUndo.getBoundingClientRect();
    var fa2 = k2 < 350 ? ease(k2 / 350) : k2 < 980 ? 1 : 1 - ease((k2 - 980) / 400);
    var fs2 = k2 < 350 ? 1.18 - 0.18 * ease(k2 / 350) : k2 < 450 ? 1 : k2 < 800 ? 1 - 0.14 * ease((k2 - 450) / 180) : k2 < 980 ? 0.86 + 0.14 * ease((k2 - 800) / 180) : 1 + 0.12 * ease((k2 - 980) / 400);
    elUndo.classList.toggle('cue', k2 >= 450 && k2 < 800);
    fingerAt(ur.left + ur.width / 2, ur.top + ur.height / 2, fs2, fa2);
    return true;
  }

  // ───────── input ─────────
  // Touch: a touch that starts on the head of an unfinished chain draws at once (and the page does not scroll); any
  // other bead but residue 1 is grabbed after a still 300 ms hold; a quick tap on a free point next to the head places a
  // bead there; everything else scrolls the page. Mouse: press the head or any other bead and drag, or click a free point.
  var g = null, hover = null;
  function local(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * (CW / r.width), y: (e.clientY - r.top) * (CH / r.height) }; }
  function toLat(pt) { return { x: (pt.x - mH) / s - ox, y: (pt.y - mV) / s - MID }; }
  function dpx(pt, p) { return Math.hypot(pt.x - px(p[0]), pt.y - py(p[1])); }
  // where a touch is on the glass (CSS px at zoom 1): on a zoomed-in page the board moves along under a panning finger,
  // so only this shows that the finger has moved
  function glass(e) { var v = window.visualViewport; return v ? { x: (e.clientX - v.offsetLeft) * v.scale, y: (e.clientY - v.offsetTop) * v.scale } : { x: e.clientX, y: e.clientY }; }
  function classify(pt) {
    var c = C(), path = c.path, n = path.length;
    if (c.state === 'revealing' || pend >= 0) return { kind: 'none' };
    if ((n < c.seq.length || c.state === 'short') && dpx(pt, path[n - 1]) <= 0.5 * s) return { kind: 'head' };
    var k = -1, bd = R + 6;
    for (var i = 0; i < n; i++) { var d = dpx(pt, path[i]); if (d <= bd) { bd = d; k = i; } }
    if (k >= 0) return { kind: 'bead', k: k };
    var f = toLat(pt), nb = null, nd = 0.42;
    freeNbrs().forEach(function (p) { var d = Math.hypot(f.x - p[0], f.y - p[1]); if (d < nd) { nd = d; nb = p; } });
    if (nb) return { kind: 'nbr', q: nb };
    return { kind: 'empty' };
  }
  function flash() { var c = C(); if ((c.state === 'draw' && c.path.length < c.seq.length) || c.state === 'short') { flashT = now(); kick(); } }

  // the finger's path, walked in small steps; a lattice point is taken within 0.42 spacing of it
  function dragMove(pt) {
    if (!g.moved) {
      if (Math.hypot(pt.x - g.x0, pt.y - g.y0) < 6) { pull(pt); kick(); return; }
      g.moved = true;
      if (g.mode === 'grab' && g.k < C().path.length - 1) cutForGrab(g.k);
    }
    follow(g.last, pt);
    g.last = pt;
    pull(pt);
    kick();
  }
  function follow(a, b) {
    var d = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.max(1, Math.ceil(d / (s * 0.2)));
    for (var i = 1; i <= steps; i++) toward(toLat({ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps }));
  }
  function toward(f) {
    var c = C();
    for (var guard = 0; guard < 24; guard++) {
      var path = c.path, n = path.length, h = path[n - 1];
      if (n > 2 && Math.hypot(f.x - path[n - 2][0], f.y - path[n - 2][1]) < 0.42) { retract(); continue; }   // back over the previous bead
      var rx = Math.round(f.x), ry = Math.round(f.y);
      if (Math.hypot(f.x - rx, f.y - ry) >= 0.42) return;          // between points: only the pull shows
      if (rx === h[0] && ry === h[1]) return;
      var dx = rx - h[0], dy = ry - h[1];
      if (Math.abs(dx) + Math.abs(dy) === 1) { if (!place(rx, ry)) return; continue; }
      // a fast swipe skipped points: walk one at a time, the larger offset first, else the other one
      var ax = Math.abs(dx) !== Math.abs(dy) ? Math.abs(dx) > Math.abs(dy) : Math.abs(f.x - h[0]) >= Math.abs(f.y - h[1]);
      var p1 = ax ? [h[0] + Math.sign(dx), h[1]] : [h[0], h[1] + Math.sign(dy)];
      var p2 = ax ? [h[0], h[1] + Math.sign(dy)] : [h[0] + Math.sign(dx), h[1]];
      var other = ax ? Math.abs(f.y - h[1]) : Math.abs(f.x - h[0]);
      if ((ax ? dx : dy) !== 0 && place(p1[0], p1[1])) continue;
      if (other > 0.3 && (ax ? dy : dx) !== 0 && place(p2[0], p2[1])) continue;
      return;
    }
  }
  function pull(pt) {
    var c = C(), n = c.path.length, h = c.path[n - 1];
    pv = null;
    if (!g || (g.mode !== 'draw' && g.mode !== 'grab') || n >= c.seq.length || (g.mode === 'grab' && !g.moved && g.k < n - 1)) return;
    var f = toLat(pt), dx = f.x - h[0], dy = f.y - h[1], ax = Math.abs(dx) >= Math.abs(dy);
    var dir = ax ? [Math.sign(dx), 0] : [0, Math.sign(dy)], amt = Math.min(1, ax ? Math.abs(dx) : Math.abs(dy));
    if (amt < 0.08 || !canPlace(h[0] + dir[0], h[1] + dir[1])) return;
    pv = { dir: dir, amt: amt, n: n };
  }
  function release() {
    if (!g) return;
    clearTimeout(g.timer);
    var c = C();
    if (pv && pv.n === c.path.length && !reduced) pvBack = { dir: pv.dir, amt: pv.amt, n: pv.n, t: now() };
    pv = null;
    g = null;
    cv.style.cursor = '';
    restoreGhost();
    recentre();
    judgeSoon();
    guideSync(1000);
    kick();
  }
  function endGesture() { if (g) { clearTimeout(g.timer); g = null; pv = null; restoreGhost(); guideSync(1000); kick(); } }

  // touch
  function touchOf(list, id) { for (var i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i]; return null; }
  // every touch that lands on the board, with when and where: one that has sat still for over 300 ms is a resting
  // thumb, not half of a pinch, whether or not the puzzle took it
  var seen = {};
  cv.addEventListener('touchstart', function (ev) {
    lastType = 'touch';
    penSeen(ev);
    var t0 = now(), down = {};
    Array.prototype.forEach.call(ev.touches, function (u) { down[u.identifier] = 1; });
    Object.keys(seen).forEach(function (id) { if (!down[id]) delete seen[id]; });
    Array.prototype.forEach.call(ev.changedTouches, function (u) { seen[u.identifier] = { t: t0, x: u.clientX, y: u.clientY }; });
    function still(u) { var o = u && seen[u.identifier]; return !!o && t0 - o.t > 300 && Math.hypot(u.clientX - o.x, u.clientY - o.y) <= 12; }
    if (g) {
      if (g.type !== 'touch') return;
      // a second finger ends the stroke, unless the first one has been resting still on the board
      if (g.moved || (g.mode !== 'tap' && g.mode !== 'grab') || !still(touchOf(ev.touches, g.id))) { secondFinger(); return; }
      if (g.mode === 'grab') release(); else { clearTimeout(g.timer); g = null; }
    }
    // only fingers on the board count (a thumb resting on the page beside it does not), and a touch that only stops a
    // fling does nothing else
    var on = Array.prototype.filter.call(ev.targetTouches, function (u) { return !still(u); });
    if (on.length > 1 || !ev.cancelable) return;
    var t = ev.changedTouches[0], pt = local(t), w = classify(pt), n = C().path.length;
    if (w.kind === 'none') return;
    g = { type: 'touch', id: t.identifier, x0: pt.x, y0: pt.y, gl: glass(t), last: pt, t0: now(), w: w, moved: false, k: -1, timer: 0, others: {} };
    Array.prototype.forEach.call(ev.touches, function (u) { if (u.identifier !== t.identifier) g.others[u.identifier] = [u.clientX, u.clientY]; });
    // only what acts on the puzzle counts as playing (and sends the tutorial's finger aside); a scroll that starts here does not
    if (w.kind === 'head') { ev.preventDefault(); g.mode = 'draw'; g.k = n - 1; noteInput(); }
    else if (w.kind === 'bead' && w.k >= 1) {
      g.mode = 'hold'; g.k = w.k;
      g.timer = setTimeout(function () { if (g && g.mode === 'hold') { g.mode = 'grab'; noteInput(); buzz(8); kick(); } }, 300);
    } else g.mode = 'tap';
    kick();
  }, { passive: false });
  function secondFinger() {
    if (g.mode === 'draw' || g.mode === 'grab') release();
    else { clearTimeout(g.timer); g = null; rejudge(); kick(); }
  }
  function onMove(ev) {
    if (!g || g.type !== 'touch') return;
    for (var i = 0; i < ev.touches.length; i++) {                   // another finger that lands or moves (a pinch) ends the stroke; one resting still does not
      var u = ev.touches[i], o = g.others[u.identifier];
      if (u.identifier === g.id) continue;
      if (!o) { g.others[u.identifier] = [u.clientX, u.clientY]; continue; }
      if (Math.hypot(u.clientX - o[0], u.clientY - o[1]) > 12) { secondFinger(); return; }
    }
    var t = touchOf(ev.changedTouches, g.id); if (!t) return;
    var pt = local(t);
    if (g.mode === 'tap' || g.mode === 'hold') {
      var q = glass(t);
      if (Math.hypot(pt.x - g.x0, pt.y - g.y0) > 8 || Math.hypot(q.x - g.gl.x, q.y - g.gl.y) > 8) { clearTimeout(g.timer); g = null; rejudge(); kick(); }   // a scroll
      return;
    }
    if (ev.cancelable) ev.preventDefault();
    dragMove(pt);
  }
  function onEnd(ev) {
    if (!g || g.type !== 'touch') return;
    var t = touchOf(ev.changedTouches, g.id); if (!t) return;
    if (g.mode === 'draw' || g.mode === 'grab') { if (ev.cancelable) ev.preventDefault(); release(); return; }
    var w = g.w, tap = ev.type === 'touchend' && now() - g.t0 <= (w.kind === 'nbr' ? 600 : 300);   // a free point has no hold meaning
    clearTimeout(g.timer); g = null;
    if (tap) noteInput();
    if (tap && w.kind === 'nbr') { place(w.q[0], w.q[1]); recentre(); }
    else if (tap && w.kind === 'empty') flash();
    rejudge();
    kick();
  }
  // Registered once, on the board itself (touch events keep going to the element a touch began on): the board is a
  // blocking touch region from the first touch, which a listener added during the touch is not on every browser.
  cv.addEventListener('touchmove', onMove, { passive: false });
  cv.addEventListener('touchend', onEnd, { passive: false });
  cv.addEventListener('touchcancel', onEnd, { passive: false });
  cv.addEventListener('contextmenu', function (ev) { if (g || lastType === 'touch') ev.preventDefault(); });

  // mouse, and a pen that sends no touch events (a drawing tablet, a laptop's pen). A phone's or a tablet's stylus sends
  // touch events too, and those then have it: a pen's press is held back until the pen moves or lifts, and a touch that
  // starts at the same spot meanwhile (or just before) hands the pen to the touch handlers for good.
  var penWait = null, penTouch = false, touchAt = { t: -1e9, x: 0, y: 0 };
  function mouseLike(ev) { return ev.pointerType === 'mouse' || (ev.pointerType === 'pen' && !penTouch); }
  function penSeen(ev) {
    var u = ev.changedTouches[0];
    if (!u) return;
    touchAt = { t: now(), x: u.clientX, y: u.clientY };
    if (penWait && Math.hypot(u.clientX - penWait.clientX, u.clientY - penWait.clientY) < 24) { penWait = null; penTouch = true; }
  }
  cv.addEventListener('pointerdown', function (ev) {
    if (!mouseLike(ev) || ev.button !== 0 || g) return;
    if (ev.pointerType === 'pen') {
      if (now() - touchAt.t < 300 && Math.hypot(ev.clientX - touchAt.x, ev.clientY - touchAt.y) < 24) { penTouch = true; return; }
      penWait = { pointerId: ev.pointerId, clientX: ev.clientX, clientY: ev.clientY };
      return;
    }
    press(ev);
  });
  // the held-back press goes ahead where the pen came down, as it moves or lifts (unless a touch has taken the pen)
  function penGo(ev) {
    if (!penWait || ev.pointerId !== penWait.pointerId) return;
    var d = penWait; penWait = null;
    if (!penTouch && !g) press(d);
  }
  function press(ev) {
    lastType = 'mouse';
    var pt = local(ev), w = classify(pt);
    noteInput();
    if (w.kind === 'head') g = { mode: 'draw', k: C().path.length - 1 };
    else if (w.kind === 'bead' && w.k >= 1) g = { mode: 'grab', k: w.k };
    else if (w.kind === 'nbr') { place(w.q[0], w.q[1]); g = { mode: 'draw', k: C().path.length - 1 }; }
    else { if (w.kind === 'empty') flash(); return; }
    g.type = 'mouse'; g.id = ev.pointerId; g.x0 = pt.x; g.y0 = pt.y; g.last = pt; g.t0 = now(); g.moved = false; g.timer = 0;
    hover = null;
    try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
    cv.style.cursor = 'grabbing';
    kick();
  }
  cv.addEventListener('pointermove', function (ev) {
    penGo(ev);
    if (!mouseLike(ev)) return;
    var pt = local(ev);
    if (!g) {
      var w = classify(pt);
      hover = w.kind === 'nbr' ? w.q : null;
      cv.style.cursor = w.kind === 'head' || (w.kind === 'bead' && w.k >= 1) ? 'grab' : w.kind === 'nbr' ? 'pointer' : '';
      kick();
      return;
    }
    if (g.type === 'mouse' && g.id === ev.pointerId) dragMove(pt);
  });
  function mouseUp(ev) { if (mouseLike(ev) && g && g.type === 'mouse' && g.id === ev.pointerId) release(); }
  cv.addEventListener('pointerup', function (ev) { penGo(ev); mouseUp(ev); });
  cv.addEventListener('pointercancel', function (ev) { if (penWait && ev.pointerId === penWait.pointerId) penWait = null; mouseUp(ev); });
  cv.addEventListener('pointerleave', function (ev) { if (mouseLike(ev) && !g && hover) { hover = null; kick(); } });

  // keyboard: arrows place the next bead (toward the previous one: take one back), Backspace takes one back, Home starts over
  function boardKey(ev) {
    // any key can turn on the keyboard ring without a change of focus (a click on the board, then Enter): look again
    howModeSoon(); kick();
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;              // browser and system shortcuts pass through
    var D = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (!D && ev.key !== 'Backspace' && ev.key !== 'Home') return;
    ev.preventDefault();
    lastType = 'key'; noteInput(); howMode();
    var c = C(), tx = T(), L = c.seq.length;
    if (g || pend >= 0 || c.state === 'revealing') return;
    // each key says what it did, for a screen reader: the residue placed and how far the chain has got, or that it is blocked
    bornText = '';
    // a step back says how far the chain now reaches, and the contacts left when it took some away
    var e0 = contactsOf(c.seq, c.path).length;
    function back() { var e1 = contactsOf(c.seq, c.path).length; live(tx.back(c.path.length, L) + (e1 < e0 ? ' ' + tx.left(e1, c.best) : '')); }
    if (D) {
      var p = c.path, h = p[p.length - 1], x = h[0] + D[0], y = h[1] + D[1];
      if (p.length > 2 && x === p[p.length - 2][0] && y === p[p.length - 2][1]) { retract(); back(); }
      else if (place(x, y)) live(tx.placed(c.seq.charAt(c.path.length - 1), c.path.length, L) + (bornText ? ' ' + bornText : ''));
      else live(tx.blocked);
    } else if (ev.key === 'Backspace') { retract(); back(); }
    else { home(); back(); }
    recentre();
    judgeSoon();
  }
  cv.addEventListener('keydown', boardKey);
  var modeTimer = 0;
  function howModeSoon() { clearTimeout(modeTimer); modeTimer = setTimeout(howMode, 0); }
  cv.addEventListener('focus', function () { howModeSoon(); kick(); });
  cv.addEventListener('blur', function () { howModeSoon(); kick(); });
  [elAct, elUndo].forEach(function (b) {
    b.addEventListener('focus', howModeSoon); b.addEventListener('blur', howModeSoon);
    // a key can turn on the keyboard ring without a change of focus (a click on the button, then Enter): look again.
    // While a chain is drawn, arrows, Backspace and Home go to the board, as the line promises; Enter and Space stay
    // with the button.
    b.addEventListener('keydown', function (ev) {
      howModeSoon();
      if (ev.altKey || ev.ctrlKey || ev.metaKey || !/^(Arrow(Up|Down|Left|Right)|Backspace|Home)$/.test(ev.key) || (C().state !== 'draw' && pend < 0)) return;   // (while the chains switch the board takes them, and lets them go)
      ev.preventDefault();
      cv.focus({ preventScroll: true });
      boardKey(ev);
    });
  });

  var actGap = false, actTap = -1e9, actDid = -1e9, actWas = '';
  elAct.addEventListener('pointerdown', function (ev) { actGap = ev.pointerType !== 'mouse' && ev.clientX > elAct.getBoundingClientRect().right; });
  elAct.addEventListener('click', function (ev) {
    // the chains are switching: the button is on its way out (a tap here still belongs to the run that switched them)
    if (pend >= 0) { if (ev.detail !== 0 && now() - actTap < 450) actTap = now(); actGap = false; return; }
    var a = elAct.getAttribute('data-act'), byKey = ev.detail === 0;
    if (!byKey) {
      var t = now();
      // the second (third…) tap of a quick run of taps, or one meant for what the button was a moment ago
      if (t - actTap < 450 || (t - actDid < 650 && a !== actWas)) { actTap = t; actGap = false; return; }
      if (t < actFrom || actGap) { actGap = false; return; }           // a button still fading in, or a touch in the gap beside the undo
      actTap = actDid = t; actWas = a;
    }
    noteInput();
    if (a === 'next') choose(cur + 1, byKey);
    else if (a === 'reveal') { if (byKey) cv.focus(); reveal(); }
  });
  // undo: a press takes one bead back (a verdict goes with it); held for half a second, it keeps going, about nine a second
  function undo() {
    var c = C(), tx = T();
    if (g || pend >= 0 || c.state === 'revealing' || c.path.length <= 2) return false;
    var e0 = contactsOf(c.seq, c.path).length;
    noteInput(); retract(); recentre();
    var e1 = contactsOf(c.seq, c.path).length;
    live(tx.back(c.path.length, c.seq.length) + (e1 < e0 ? ' ' + tx.left(e1, c.best) : ''));
    return c.path.length > 2;
  }
  var undoT = 0, undoHeld = false, undoAt = null, undoQuiet = 0, undoType = '', scrolledAt = -1e9;
  // the page moving under a finger means the finger stopped a fling
  window.addEventListener('scroll', function () { scrolledAt = now(); }, { passive: true });
  function undoStop() { clearTimeout(undoT); undoT = 0; undoAt = null; }
  // a finger resting on the board (still, not drawing) never blocks the undo: dropped when it has rested min ms
  function dropRest(min) {
    if (!g || g.type !== 'touch' || now() - g.t0 <= min) return;
    if (g.mode === 'tap' || g.mode === 'hold') { clearTimeout(g.timer); g = null; kick(); }
    else if (g.mode === 'grab' && !g.moved) release();
  }
  function undoRepeat() { clearTimeout(undoT); undoHeld = true; if (undoType === 'touch') dropRest(0); undoT = undo() ? setTimeout(undoRepeat, 110) : 0; }
  elUndo.addEventListener('pointerdown', function (ev) {
    undoType = ev.pointerType;
    if (ev.button !== 0 || ev.ctrlKey) return;                      // a pen's side button, a Mac's Ctrl+click: not a press
    if (ev.pointerType === 'touch') dropRest(300);                   // a thumb resting on the board
    undoStop(); undoHeld = false; undoQuiet = 0; undoAt = { x: ev.clientX, y: ev.clientY };
    if (ev.pointerType !== 'mouse' && now() - scrolledAt < 120) return;   // a touch that stops a fling does nothing else
    undoT = setTimeout(undoRepeat, 500);
  });
  // a finger or pen that starts to scroll or slides away ends the hold at once (the browser cancels the touch a little
  // later); a mouse ends it by leaving the button
  elUndo.addEventListener('pointermove', function (ev) { if (undoAt && ev.pointerType !== 'mouse' && Math.hypot(ev.clientX - undoAt.x, ev.clientY - undoAt.y) > 6) undoStop(); });
  // a touch that stops a fling also comes uncancelable while it is on the button (the listener must not be passive:
  // with only passive listeners every touch here comes uncancelable). A touch that lands just beside the button, and
  // that the browser hands to it, comes uncancelable too, and is a press like any other.
  elUndo.addEventListener('touchstart', function (ev) {
    var r = elUndo.getBoundingClientRect(), a = undoAt;
    if (!ev.cancelable && a && (now() - scrolledAt < 120 || (a.x >= r.left && a.x <= r.right && a.y >= r.top && a.y <= r.bottom))) undoStop();
  }, { passive: false });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { elUndo.addEventListener(t, function () { if (undoHeld) undoQuiet = now() + 400; undoStop(); }); });
  // a phone may call a finger's press a long press before the half second is up, and then sends no click: the repeat
  // starts there. A right-click keeps the browser's menu.
  elUndo.addEventListener('contextmenu', function (ev) {
    if (undoType === 'mouse') return;
    ev.preventDefault();
    if (undoT && !undoHeld && undoType === 'touch' && !ev.ctrlKey) undoRepeat();
  });
  // the click that ends a hold is not one more step; a click from a key always is
  elUndo.addEventListener('click', function (ev) { if (ev.detail !== 0 && now() < undoQuiet) return; undo(); });
  elLens.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('button[data-i]');
    if (!b) return;
    noteInput();
    choose(+b.getAttribute('data-i'));
  });

  // ───────── start ─────────
  readColors();
  // Unseen and unrisen from its very first style: a class added once it was drawn would start a fade-out under the
  // hidden section, and the fade-in would then start part-way through. begin() gives the rise back where it belongs.
  var watch = typeof window.IntersectionObserver === 'function';
  if (watch && !reduced) { root.classList.add('rv'); root.classList.add('still'); }
  if (section) section.style.display = '';
  size();
  buildSeq();
  contactsOf(C().seq, C().path).forEach(function (k) { cborn[k[0] + '-' + k[1]] = 1; });
  texts();
  kick();
  var SEEN = 0.06;                                        // how much of the puzzle shows before it counts as seen
  var RISE = 16;                                          // how far below its place .rv holds it (the site's style.css)
  // the puzzle comes into view (and its finger starts) once the page is there
  function begin() {
    if (section) section.style.visibility = '';
    if (watch) {
      if (!reduced) {
        // It is seen, and fades in, once SEEN of it shows. Seen at the observer's first count (a reload, or a link that
        // lands on it or below it), it only fades in where it stands, as the page's entries in sight then simply appear.
        // It does not rise, and its transform never changes: while a block at the top of the screen moves the browser
        // does not hold the page steady, and the fonts that land just then would leave a page that stood at its end
        // short of it. Not seen at that count it is given its rise then, at once and unseen, and rises into place when
        // it comes into view: below the screen or its top peeking in at the foot (the browser's place is above it),
        // wholly above, or its foot peeking in at the head under the bar (the browser takes its place below the bar's
        // scroll padding, never in that strip). Not when the rise itself would carry it to SEEN: it would come in at
        // once, unseen under the bar, with no entrance left for when it is scrolled up to. The count decides, not a
        // measure taken here: the page can still move before it (fonts landing), and the two would disagree. In a frame
        // the observer counts against the whole window, which may cut the frame, so "not seen" must hold on the page's
        // own screen too (within a pixel of the count, against the screen's smaller height, so a page not in a frame
        // decides as the count does). An observer may hand over more than one entry at a time (a reload that lands
        // while the page is still short gives "out" and then "in"): the last one holds.
        var io = new IntersectionObserver(function (en) {
          var e = en[en.length - 1], b = e.boundingClientRect, vh = document.documentElement.clientHeight || window.innerHeight;
          if (e.isIntersecting) { root.classList.add('in'); io.disconnect(); }
          else if (root.classList.contains('still') && (b.top > 0 || b.bottom + RISE < SEEN * b.height) &&
                   Math.min(b.bottom, vh) - Math.max(b.top, 0) < SEEN * b.height + 1) {
            root.style.transition = 'none'; root.classList.remove('still'); void root.offsetWidth; root.style.transition = '';
          }
        }, { threshold: SEEN });
        io.observe(root);
      }
      new IntersectionObserver(function (en) {
        var v = en[en.length - 1].intersectionRatio >= 0.6;
        if (v === inView) return;
        inView = v;
        guideSync(v ? 900 : undefined);
      }, { threshold: [0, 0.6] }).observe(cv);
    } else inView = true;
    guideSync(900);
  }
  // On a page that fills itself in and says so (body.ready, or #loadError when that fails), the puzzle waits unseen,
  // its place kept, until the page is there and in its language; if the page fails, the puzzle goes too.
  var errBox = document.getElementById('loadError'), body = document.body;
  if (!section || !errBox || !body || body.classList.contains('ready') || typeof window.MutationObserver !== 'function') begin();
  else if (!errBox.hidden) section.style.display = 'none';
  else {
    section.style.visibility = 'hidden';
    var wait = new MutationObserver(function () {
      if (body.classList.contains('ready')) { wait.disconnect(); begin(); }
      else if (!errBox.hidden) { wait.disconnect(); section.style.display = 'none'; section.style.visibility = ''; }
    });
    wait.observe(body, { attributes: true, attributeFilter: ['class'] });
    wait.observe(errBox, { attributes: true, attributeFilter: ['hidden'] });
  }
  // a width change ends a stroke first (its points were measured on the old lattice)
  function resized() { if (g) { endGesture(); rejudge(); } size(); kick(); }
  // ...and the counter is fitted again when the row or the lengths change width (a new width, or larger text)
  var lensW = 0, rowW = 0, elTop = q('.hp-top');
  function refit() { var a = elLens.offsetWidth, b = elTop.clientWidth; if (a !== lensW || b !== rowW) { lensW = a; rowW = b; fitCount(); howFit(); } }
  if (typeof window.ResizeObserver === 'function') {
    var ro = new ResizeObserver(function () { var w = elBoard.clientWidth; if (w && Math.abs(w - W) > 0.5) resized(); refit(); });
    ro.observe(elBoard); ro.observe(elLens);
  } else window.addEventListener('resize', function () { resized(); refit(); });
  // a browser zoom changes the pixel density, though not always the board's width: drawn again for it
  window.addEventListener('resize', function () { if (W && Math.min(3, window.devicePixelRatio || 1) !== dprNow) resized(); });
  if (typeof window.MutationObserver === 'function') new MutationObserver(function (list) {
    list.forEach(function (m) {
      if (m.attributeName === 'lang') texts();
      if (m.attributeName === 'data-theme') { readColors(); kick(); }
    });
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'data-theme'] });
  var mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { readColors(); kick(); });
  // On paper the page puts on its print colours (light, whatever the screen's theme) and no frame is drawn, so the board
  // is drawn there and then: before printing with the colours its style sheets give for print (the page's own values
  // still hold at that point), and again once the print colours are on; the screen's come back after.
  function printColors() {
    var out = null;
    function scan(list, inPrint) {
      Array.prototype.forEach.call(list || [], function (r) {
        if (r.cssRules && r.media) { scan(r.cssRules, inPrint || /(^|,)\s*(only\s+)?print\b/i.test(r.media.mediaText)); return; }
        if (!inPrint || !r.style || !/:root/.test(r.selectorText || '')) return;
        ['bg', 'ink', 'muted', 'faint', 'line-strong', 'accent'].forEach(function (k) { var v = r.style.getPropertyValue('--' + k).trim(); if (v) { out = out || {}; out[k] = v; } });
      });
    }
    Array.prototype.forEach.call(document.styleSheets || [], function (sh) { try { scan(sh.cssRules, false); } catch (e) {} });   // (another site's sheet cannot be read)
    return out;
  }
  window.addEventListener('beforeprint', function () {
    var p = printColors();
    readColors();
    if (p) Object.keys(p).forEach(function (k) { K[k] = p[k]; });
    draw(now());
  });
  window.addEventListener('afterprint', function () { readColors(); kick(); });
  var mp = window.matchMedia && window.matchMedia('print');
  if (mp && mp.addEventListener) mp.addEventListener('change', function () { readColors(); if (mp.matches) draw(now()); else kick(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitCount(); howFit(); kick(); });
  // fonts that arrive later (the Korean font comes in many small files, each fetched when its letters are first laid
  // out) change what was measured: measure again once a batch has landed
  var fontTimer = 0;
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () {
    clearTimeout(fontTimer);
    fontTimer = setTimeout(function () { fitCount(); howFit(); kick(); }, 60);
  });
})();
