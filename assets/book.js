// "View as a book": the notes of outside.html bound in a ring binder, drawn in 3D (three.js, assets/vendor).
// The cover is a stiff board that swings open around the spine; a page bends like paper as it is dragged over,
// and each note starts on a page of its own with a coloured tab at the edge that jumps there.
// What it shows comes from content/outside.yml through outside.js; this file normally never needs touching.
import * as T from './vendor/three.min.js';

// ───────── sizes (one page is 1 wide) ─────────
const W = 1, H = 4 / 3;              // a page: 3 by 4
const TW = 0.075, TH = 0.15;          // a tab sticking out of the edge
const SW = W + TW;                    // a sheet with the room for its tab
const EPS = 0.0055;                   // the thickness of one sheet in the stacks
const CW = W + 0.045, CH = H + 0.07;  // the boards are a little larger than the pages
const CT = 0.022;                     // board thickness
const NX = 36, NZ = 14;               // how finely a sheet bends
const PX = 760;                       // texture pixels per page width (×2 on screens that can take it)
const PAPER = ['#eeebe4', '#e7eaec', '#e9ebe3', '#efe8e6', '#e6e8ef'];
const TABS = ['#86642f', '#4d6587', '#5e7458', '#8a5a52', '#6b5f86'];

const ease = (t) => 1 - Math.pow(1 - t, 3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function loadImg(u) {
  return new Promise((done) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => done(im); im.onerror = () => done(null);
    im.src = u;
  });
}

// a small deterministic random, so a page is laid out the same way every time it is opened
function rnd(seed) { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

export function openBook(opts) {
  const { posts, lang, ui, src, when, title, name, onClose } = opts;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scale = Math.min(2, window.devicePixelRatio || 1) > 1.4 ? 1.35 : 1;
  const px = Math.round(PX * scale);

  // ───────── the overlay ─────────
  const box = document.createElement('div');
  box.className = 'book';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', ui('book'));
  box.innerHTML = '<div class="book-top"><p class="book-t"></p><button type="button" class="book-x" aria-label="' + ui('close') + '">×</button></div>' +
    '<div class="book-stage"></div><p class="book-hint mono"></p>';
  box.querySelector('.book-t').textContent = title;
  document.body.appendChild(box);
  const stage = box.querySelector('.book-stage'), hint = box.querySelector('.book-hint');
  hint.textContent = ui('book_open');
  const root = document.documentElement, bar = window.innerWidth - root.clientWidth;
  root.style.overflow = 'hidden'; if (bar > 0) root.style.paddingRight = bar + 'px';

  // ───────── three.js scene ─────────
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  stage.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(28, 1, 0.1, 50);
  const EL = 62 * Math.PI / 180;          // looking down at the book, a little from the front
  scene.add(new T.HemisphereLight(0xffffff, 0x8a8f99, 1.55));
  const sun = new T.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-1.6, 4.2, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 0.5, far: 10 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; sun.shadow.radius = 5;
  scene.add(sun);
  const ground = new T.Mesh(new T.PlaneGeometry(12, 12), new T.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -CT - 0.002; ground.receiveShadow = true;
  scene.add(ground);

  const dark = (root.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  if (dark) ground.material.opacity = 0.5;

  // ───────── pages: which picture goes on which side of which sheet ─────────
  // A note starts on a right-hand page (the front of a sheet, which carries its tab): its title, date and place and its
  // first picture; the rest follow two to a page. Where a note would end on a right-hand page, one of its pages takes a
  // single picture instead, so the next note can again start on the right.
  const sides = [];                 // in reading order: front of sheet 1, back of sheet 1, front of sheet 2, …
  posts.forEach((x, k) => {
    const items = x.media.slice(1), first = x.media[0];
    let groups = [];
    for (let i = 0; i < items.length; i += 2) groups.push(items.slice(i, i + 2));
    if ((1 + groups.length) % 2 === 1) {
      // split the last pair into two single pages, or add a quiet page at the end of a note with nothing more
      const j = groups.map((g) => g.length).lastIndexOf(2);
      if (j >= 0) groups.splice(j, 1, [groups[j][0]], [groups[j][1]]); else groups.push([]);
    }
    sides.push({ kind: 'open', post: x, k, items: first ? [first] : [] });
    groups.forEach((g) => sides.push({ kind: 'pics', post: x, k, items: g }));
  });
  if (!sides.length) sides.push({ kind: 'pics', post: null, k: 0, items: [] }, { kind: 'pics', post: null, k: 0, items: [] });
  const nSheets = Math.ceil(sides.length / 2);

  // ───────── drawing a page ─────────
  function noise(ctx, w, h, a) {
    const n = document.createElement('canvas'); n.width = n.height = 128;
    const c = n.getContext('2d'), d = c.createImageData(128, 128);
    for (let i = 0; i < d.data.length; i += 4) { const v = 120 + Math.random() * 135; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255 * a; }
    c.putImageData(d, 0, 0);
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = ctx.createPattern(n, 'repeat'); ctx.fillRect(0, 0, w, h); ctx.restore();
  }
  const font = (w, s) => w + ' ' + s + 'px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
  const RINGS = [-0.36, 0, 0.36];   // where the rings stand along the spine (fractions of the page height from the middle)

  // a picture set like a print: white border, a soft shadow, a strip of tape; at (cx, cy), w wide, turned by rot
  function print(ctx, im, cx, cy, w, rot, r, tape, cap) {
    const b = Math.max(6, w * 0.035), iw = w - 2 * b, ih = iw / r, h = ih + 2 * b;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.shadowColor = 'rgba(20,22,26,0.32)'; ctx.shadowBlur = w * 0.045; ctx.shadowOffsetX = w * 0.008; ctx.shadowOffsetY = w * 0.018;
    ctx.fillStyle = '#fbfaf7'; ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.shadowColor = 'transparent';
    if (im) ctx.drawImage(im, -iw / 2, -ih / 2, iw, ih); else { ctx.fillStyle = '#d9dbdf'; ctx.fillRect(-iw / 2, -ih / 2, iw, ih); }
    if (tape) {
      ctx.rotate(tape.rot);
      ctx.fillStyle = 'rgba(232,222,196,0.72)';
      ctx.fillRect(-w * 0.16 + tape.dx * w, -h / 2 - w * 0.045, w * 0.32, w * 0.09);
    }
    ctx.restore();
    if (cap) {
      ctx.save(); ctx.fillStyle = '#6b707a'; ctx.font = font(500, Math.round(px * 0.033)); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(cap, cx, cy + h / 2 + px * 0.03); ctx.restore();
    }
    return h;
  }

  // one side of a sheet, drawn as it is read (spine on the left for a right-hand page, on the right for a left-hand one)
  function drawSide(sd, right, num, tabK) {
    const cw = Math.round(px * SW), ch = Math.round(px * H), pw = px * W;
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const ctx = cv.getContext('2d');
    const x0 = right ? 0 : cw - pw;        // where the page itself starts in the picture (the rest is room for a tab)
    const spineX = right ? x0 : x0 + pw;
    ctx.save(); ctx.translate(x0, 0);
    ctx.fillStyle = PAPER[(sd && sd.post ? sd.k : 0) % PAPER.length]; ctx.fillRect(0, 0, pw, ch);
    noise(ctx, pw, ch, 0.05);
    // the fold near the rings is a shade darker
    const g = ctx.createLinearGradient(right ? 0 : pw, 0, right ? pw * 0.14 : pw * 0.86, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, pw, ch);
    ctx.restore();
    // holes for the rings: cut through, so what is below shows
    ctx.save(); ctx.globalCompositeOperation = 'destination-out';
    RINGS.forEach((f) => { ctx.beginPath(); ctx.arc(spineX + (right ? 1 : -1) * px * 0.05, ch / 2 + f * ch, px * 0.017, 0, Math.PI * 2); ctx.fill(); });
    ctx.restore();
    // the tab: on the front of the first sheet of a note, at the outer edge, in that note's colour and number
    if (tabK != null) {
      const ty = px * (0.1 + tabK * (TH + 0.035)), th = px * TH, tx = right ? x0 + pw : 0, tw = px * TW;
      ctx.save();
      ctx.fillStyle = TABS[tabK % TABS.length];
      ctx.beginPath();
      if (right) { ctx.moveTo(tx - 2, ty); ctx.lineTo(tx + tw - 8, ty); ctx.quadraticCurveTo(tx + tw, ty, tx + tw, ty + 8); ctx.lineTo(tx + tw, ty + th - 8); ctx.quadraticCurveTo(tx + tw, ty + th, tx + tw - 8, ty + th); ctx.lineTo(tx - 2, ty + th); }
      else { ctx.moveTo(tx + tw + 2, ty); ctx.lineTo(tx + 8, ty); ctx.quadraticCurveTo(tx, ty, tx, ty + 8); ctx.lineTo(tx, ty + th - 8); ctx.quadraticCurveTo(tx, ty + th, tx + 8, ty + th); ctx.lineTo(tx + tw + 2, ty + th); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.font = font(600, Math.round(px * 0.03)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.translate(tx + tw / 2, ty + th / 2); ctx.rotate(right ? Math.PI / 2 : -Math.PI / 2);
      ctx.fillText(String(tabK + 1).padStart(2, '0'), 0, 1);
      ctx.restore();
    }
    if (!sd) return cv;
    // what is on the page
    ctx.save(); ctx.translate(x0, 0);
    const R = rnd(num * 7 + 3), m = pw * 0.12, inner = pw * 0.09;   // margins: the side by the rings gets more
    const left = right ? m + inner * 0.6 : m, width = pw - m - left - (right ? 0 : inner * 0.6);
    let top = ch * 0.1;
    if (sd.kind === 'open' && sd.post) {
      const x = sd.post, d = when(x.date), t = opts.tx(x, 'title').trim(), pl = opts.tx(x, 'place').trim(), body = opts.tx(x, 'text').trim();
      ctx.fillStyle = '#7b808a'; ctx.font = font(500, Math.round(px * 0.036)); ctx.textBaseline = 'alphabetic';
      ctx.fillText(String(sd.k + 1).padStart(2, '0') + (d ? '   ' + d : ''), left, top);
      top += px * 0.09;
      ctx.fillStyle = '#16181c'; ctx.font = font(650, Math.round(px * 0.064));
      top = wrap(ctx, t, left, top, width, px * 0.08);
      if (pl) { ctx.fillStyle = '#6b707a'; ctx.font = font(500, Math.round(px * 0.036)); top = wrap(ctx, pl, left, top + px * 0.012, width, px * 0.045); }
      if (body) { ctx.fillStyle = '#3c4048'; ctx.font = font(400, Math.round(px * 0.032)); top = wrap(ctx, body, left, top + px * 0.04, width, px * 0.052); }
      ctx.fillStyle = 'rgba(22,24,28,0.18)'; ctx.fillRect(left, top + px * 0.025, px * 0.06, Math.max(1, px * 0.002));
      top += px * 0.1;
    }
    const items = sd.items.filter((it) => it._img !== undefined);
    const free = ch - top - ch * 0.08;
    if (items.length === 1) {
      const it = items[0], r = it._r, cap = it._cap;
      let w = Math.min(width * 0.94, (free - (cap ? px * 0.07 : 0)) * r * 0.94);
      const h = w / r;
      print(ctx, it._img, left + width / 2 + (R() - 0.5) * width * 0.06, top + (free - (cap ? px * 0.07 : 0)) / 2, w, (R() - 0.5) * 0.06, r, { rot: (R() - 0.5) * 0.12, dx: (R() - 0.5) * 0.2 }, cap);
    } else if (items.length === 2) {
      const [a, b] = items;
      if (a._r < 1.1 && b._r < 1.1) {
        // two upright pictures, overlapping a little: one high on the left, one low on the right
        const w = Math.min(width * 0.6, free * 0.62 * Math.min(a._r, b._r));
        print(ctx, a._img, left + w * 0.5, top + w / a._r * 0.5 + free * 0.01, w, -0.035 - R() * 0.02, a._r, { rot: 0.06, dx: 0.05 }, a._cap);
        print(ctx, b._img, left + width - w * 0.5, top + free - w / b._r * 0.5 - (b._cap ? px * 0.06 : 0) - free * 0.01, w, 0.03 + R() * 0.02, b._r, { rot: -0.08, dx: -0.06 }, b._cap);
      } else {
        // otherwise one above the other
        const half = free / 2, w1 = Math.min(width * 0.86, half * a._r * 0.9), w2 = Math.min(width * 0.86, half * b._r * 0.9);
        print(ctx, a._img, left + w1 / 2 + width * 0.02, top + half / 2, w1, -0.03, a._r, { rot: 0.05, dx: 0 }, a._cap);
        print(ctx, b._img, left + width - w2 / 2 - width * 0.02, top + half + half / 2, w2, 0.025, b._r, { rot: -0.05, dx: 0.1 }, b._cap);
      }
    }
    // the page number, small, at the outer foot
    ctx.fillStyle = '#9aa0a8'; ctx.font = font(500, Math.round(px * 0.03)); ctx.textBaseline = 'alphabetic';
    ctx.textAlign = right ? 'right' : 'left';
    ctx.fillText(String(num), right ? pw - m * 0.6 : m * 0.6, ch - px * 0.05);
    ctx.restore();
    return cv;
  }
  function wrap(ctx, text, x, y, w, lh) {
    if (!text) return y;
    const words = lang === 'ko' ? text.split(/(\s+)/) : text.split(/(\s+)/);
    let line = '';
    words.forEach((wd) => {
      const t = line + wd;
      if (ctx.measureText(t).width > w && line.trim()) { ctx.fillText(line.trim(), x, y); y += lh; line = wd.trimStart(); }
      else line = t;
    });
    if (line.trim()) { ctx.fillText(line.trim(), x, y); y += lh; }
    return y;
  }

  // the boards: dark cloth, the title stamped in bronze on the front
  function drawCover(front) {
    const cw = Math.round(px * CW), ch = Math.round(px * CH);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = front ? '#1b1d21' : '#202227'; ctx.fillRect(0, 0, cw, ch);
    noise(ctx, cw, ch, 0.16);
    if (front) {
      const g = ctx.createLinearGradient(0, 0, cw, ch);
      g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
      const lx = cw * 0.16;
      ctx.fillStyle = '#c8ab7c'; ctx.textBaseline = 'alphabetic';
      ctx.font = font(600, Math.round(px * 0.085));
      ctx.fillText(title, lx, ch * 0.3);
      ctx.fillStyle = 'rgba(200,171,124,0.75)'; ctx.font = font(500, Math.round(px * 0.034));
      ctx.fillText(name, lx, ch * 0.3 + px * 0.075);
      ctx.fillStyle = 'rgba(200,171,124,0.45)'; ctx.fillRect(lx, ch * 0.3 - px * 0.16, px * 0.07, Math.max(1.5, px * 0.003));
      // a deeper band along the spine side, as a binder's board is creased there
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(px * 0.07, 0, Math.max(2, px * 0.004), ch);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(cw - px * 0.07, 0, Math.max(2, px * 0.004), ch);
    }
    return cv;
  }

  // a picture turned left to right (the back of a sheet, the inside of the board), so it reads the right way once turned over
  function flip(cv) {
    const m = document.createElement('canvas'); m.width = cv.width; m.height = cv.height;
    const c = m.getContext('2d'); c.translate(cv.width, 0); c.scale(-1, 1); c.drawImage(cv, 0, 0);
    return m;
  }
  function tex(cv) {
    const t = new T.CanvasTexture(cv);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }

  // ───────── the sheets ─────────
  // A sheet turns around the spine (the z axis) by an angle th: 0 lies on the right, π on the left. While it moves,
  // it bends: the angle grows along the sheet, more toward the corner that is held, and each row is laid out by
  // walking along it, so the paper keeps its length.
  function sheetGeometry() {
    const g = new T.BufferGeometry(), n = (NX + 1) * (NZ + 1);
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
    for (let k = 0; k <= NZ; k++) for (let j = 0; j <= NX; j++) {
      const i = k * (NX + 1) + j;
      uv[i * 2] = j / NX; uv[i * 2 + 1] = 1 - k / NZ;
    }
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NX; j++) {
      const a = k * (NX + 1) + j, b = a + 1, c = a + NX + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
  const sheets = [];
  const book = new T.Group(); scene.add(book);

  // the stacks: where a sheet rests on the right and on the left
  const restR = (i) => 0.003 + (nSheets - i) * EPS;  // sheet i (1…n) on the right, the first on top
  const restL = (i) => 0.003 + i * EPS;              // and on the left, the last turned on top
  function pivotY(i, th) { const f = (1 - Math.cos(th)) / 2; return restR(i) * (1 - f) + restL(i) * f + Math.sin(th) * 0.012; }

  function shape(s) {
    const p = s.geo.attributes.position.array, th = s.th, py = pivotY(s.i, th);
    const lift = Math.sin(th);
    for (let k = 0; k <= NZ; k++) {
      const z = -H / 2 + (k / NZ) * H;
      // the held corner leads: rows near it bend more
      const near = 1 - Math.abs(z - s.gz) / H;
      const B = s.bend * lift * (0.45 + 0.55 * near);
      let x = 0, y = 0;
      for (let j = 0; j <= NX; j++) {
        const sj = (j / NX) * SW, i = (k * (NX + 1) + j) * 3;
        if (j > 0) {
          const sm = ((j - 0.5) / NX) * SW, t = sm / SW;
          const a = clamp(th + B * t * t, 0, Math.PI);
          const ds = SW / NX; x += ds * Math.cos(a); y += ds * Math.sin(a);
        }
        p[i] = x; p[i + 1] = py + y; p[i + 2] = z;
      }
    }
    s.geo.attributes.position.needsUpdate = true;
    s.geo.computeVertexNormals();
    s.geo.computeBoundingSphere();
  }

  // ───────── the boards and the rings ─────────
  // the boards are pushed a little back in depth, so their edges never show through the sheets lying just above them
  const sink = { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 };
  const coverMat = (map) => new T.MeshStandardMaterial(Object.assign({ map, roughness: 0.82, metalness: 0.05 }, sink));
  const edgeMat = new T.MeshStandardMaterial(Object.assign({ color: 0x15171a, roughness: 0.9 }, sink));
  const front = new T.Group(); book.add(front);
  let frontBox;
  const back = new T.Mesh(new T.BoxGeometry(CW, CT, CH), [edgeMat, edgeMat, edgeMat, edgeMat, edgeMat, edgeMat]);
  back.position.set(CW / 2, -CT / 2, 0); back.receiveShadow = true;
  book.add(back);
  const spine = new T.Mesh(new T.BoxGeometry(0.11, CT * 0.9, CH), edgeMat);
  spine.position.set(0, -CT * 0.45 - 0.001, 0); spine.receiveShadow = true;
  book.add(spine);
  // The book's own shadow on the ground is painted (a soft dark patch under each half), not cast: boards casting onto
  // the sheets just above them leave dashed streaks along their edges.
  function softShadow() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 320;
    const x = c.getContext('2d'); x.filter = 'blur(14px)'; x.fillStyle = 'rgba(0,0,0,1)'; x.fillRect(56, 56, 144, 208);   // fades to nothing well inside its edges
    const t = new T.CanvasTexture(c); return t;
  }
  const shTex = softShadow();
  const shade = [1, -1].map((side) => {
    const m = new T.Mesh(new T.PlaneGeometry(CW * 1.6, CH * 1.45), new T.MeshBasicMaterial({ map: shTex, transparent: true, opacity: dark ? 0.75 : 0.32, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(side * CW / 2 + 0.05, -CT - 0.004, 0.06); m.renderOrder = -1;
    scene.add(m); return m;
  });
  const ringMat = new T.MeshStandardMaterial({ color: 0xc5c9cf, roughness: 0.28, metalness: 0.85 });
  // the rings stand through the holes of every sheet; their tops reach just above the stack, under the closed cover
  const ringR = 0.05, stackTop = 0.003 + nSheets * EPS, ringY = stackTop * 0.5, ringTop = ringY + ringR + 0.0065;
  RINGS.forEach((f) => {
    const r = new T.Mesh(new T.TorusGeometry(ringR, 0.0065, 10, 40, Math.PI), ringMat);
    r.position.set(0, ringY, f * H); r.castShadow = true;
    book.add(r);
  });
  const coverState = { th: 0, i: 0 };
  function placeCover() {
    const th = coverState.th, f = (1 - Math.cos(th)) / 2;
    const yr = Math.max(stackTop, ringTop) + 0.003, yl = 0.0;
    front.position.set(0, yr * (1 - f) + yl * f + Math.sin(th) * 0.03, 0);
    front.rotation.z = th;
    shade[1].material.opacity = (dark ? 0.75 : 0.32) * clamp(th / Math.PI * 1.6 - 0.3, 0, 1);
  }

  // ───────── interaction state ─────────
  // turned: how many leaves (the cover counts as the first) lie on the left
  let turned = 0;
  const leaves = [coverState];    // leaves[0] is the cover, leaves[1…] the sheets
  const anims = new Set();
  function leafTh(i) { return leaves[i].th; }
  function setLeaf(i, th, bend, gz) {
    const L = leaves[i]; L.th = th;
    // only a leaf in the air throws a shadow: those lying in the stacks would only darken one another in streaks
    const up = th > 0.002 && th < Math.PI - 0.002;
    if (i === 0) { placeCover(); if (frontBox) frontBox.castShadow = up; }
    else { L.bend = bend || 0; if (gz != null) L.gz = gz; shape(L); L.meshes.forEach((m) => { m.castShadow = up; }); }
  }

  // the camera: on the closed book it looks at the cover alone, on the open book at the whole spread
  let view = { w: 1, h: 1 };
  const PAD_T = 60, PAD_B = 48;      // the title line above and the hint below: the book is centred in what is between
  function fit(open) {
    const aspect = view.w / view.h, vh = 2 * Math.tan(camera.fov * Math.PI / 360);
    const span = open ? 2 * (SW + 0.04) : SW + 0.12;          // across
    const deep = CH * Math.sin(EL) + 0.16;                     // from the far edge to the near one, as seen
    const usable = Math.max(0.3, (view.h - PAD_T - PAD_B) / view.h);
    const d = Math.max(span / (vh * aspect * 0.92), deep / (vh * usable * 0.94));
    return { cx: open ? 0 : (SW - 0.06) / 2, d };
  }
  // On a screen held upright a whole spread would be small: there the camera comes close to one page at a time
  // (focus: 1 the right-hand page, -1 the left) and glides to the other one, as the reader moves on.
  let focus = 1, cam = null, lastT = 0;
  const narrow = () => view.w / view.h < 0.85;
  function camTarget() {
    const f = clamp(coverState.th / Math.PI, 0, 1), e = f * f * (3 - 2 * f), c = fit(false);
    let o = fit(true);
    if (narrow()) o = { cx: focus * (W / 2 + 0.03), d: c.d };
    return { cx: c.cx + (o.cx - c.cx) * e, d: c.d + (o.d - c.d) * e };
  }
  function placeCamera(now) {
    const t = camTarget();
    if (!cam || !now) cam = { cx: t.cx, d: t.d };
    else {
      const k = 1 - Math.exp(-Math.min(64, now - (lastT || now)) / 150);
      cam.cx += (t.cx - cam.cx) * k; cam.d += (t.d - cam.d) * k;
    }
    lastT = now || 0;
    camera.position.set(cam.cx, cam.d * Math.sin(EL), cam.d * Math.cos(EL));
    camera.lookAt(cam.cx, 0, 0);
    return Math.abs(t.cx - cam.cx) + Math.abs(t.d - cam.d) > 0.0005;
  }
  function resize() {
    const r = stage.getBoundingClientRect();
    view = { w: Math.max(1, r.width), h: Math.max(1, r.height) };
    renderer.setSize(view.w, view.h, false);
    camera.aspect = view.w / view.h;
    camera.setViewOffset(view.w, view.h, 0, -(PAD_T - PAD_B) / 2, view.w, view.h);
    camera.updateProjectionMatrix();
    placeCamera(); draw();
  }

  let raf = 0;
  function draw() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    anims.forEach((a) => {
      const t = clamp((now - a.t0) / a.dur, 0, 1), e = ease(t);
      const th = a.from + (a.to - a.from) * e;
      // a sheet let go keeps some of its bend and lets it out as it lands
      setLeaf(a.i, th, a.bend * (1 - e), a.gz);
      if (t >= 1) { anims.delete(a); setLeaf(a.i, a.to, 0, a.gz); if (a.done) a.done(); }
    });
    const gliding = placeCamera(now);
    renderer.render(scene, camera);
    if (anims.size || dragging || gliding) draw(); else lastT = 0;
  }
  function turn(i, to, bend, gz, delay) {
    anims.forEach((a) => { if (a.i === i) anims.delete(a); });
    const from = leafTh(i), span = Math.abs(to - from) / Math.PI;
    if (span < 0.001) { setLeaf(i, to, 0, gz); draw(); return; }
    const a = { i, from, to, bend: bend == null ? (to > from ? 0.9 : -0.9) * (i === 0 ? 0 : 1) : bend, gz: gz == null ? H * 0.32 : gz, t0: performance.now() + (delay || 0), dur: reduced ? 1 : 380 + 520 * span };
    anims.add(a); draw();
  }
  function setTurned(n, dir) {
    turned = clamp(n, 0, leaves.length);
    // turning on, read the left-hand page first (the inside of the cover has nothing to read); turning back, the right
    focus = dir > 0 && turned >= 2 ? -1 : 1;
    hint.textContent = turned === 0 ? ui('book_open') : ui('book_turn');
  }
  function forward() { if (turned < leaves.length) { turn(turned, Math.PI); setTurned(turned + 1, 1); } }
  function backward() { if (turned > 0) { turn(turned - 1, 0); setTurned(turned - 1, -1); } }
  // a step on: on an upright screen first to the other page of the spread, then over the leaf
  function next() { if (narrow() && focus === -1 && turned < leaves.length + 1) { focus = 1; draw(); } else forward(); }
  function prev() { if (narrow() && focus === 1 && turned >= 2) { focus = -1; draw(); } else backward(); }
  // a tab: turn every leaf between here and there, one shortly after another
  function jump(to) {
    to = clamp(to, 0, leaves.length);
    if (to > turned) for (let i = turned, d = 0; i < to; i++, d += 70) turn(i, Math.PI, null, null, d);
    else for (let i = turned - 1, d = 0; i >= to; i--, d += 70) turn(i, 0, null, null, d);
    setTurned(to, -1);
  }

  // ───────── pointer ─────────
  const ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
  function onBook(ev) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
  }
  // the tabs that show: on the right, those of notes not yet reached; on the left, those already passed
  function tabAt(p) {
    for (let k = 0; k < tabSheets.length; k++) {
      const sh = tabSheets[k], z0 = -H / 2 + (0.1 + k * (TH + 0.035)), z1 = z0 + TH;
      if (p.z < z0 - 0.02 || p.z > z1 + 0.02) continue;
      const onLeft = sh <= turned - 1;
      if (!onLeft && p.x > W - 0.01 && p.x < SW + 0.03) return sh;
      if (onLeft && p.x < -W + 0.01 && p.x > -SW - 0.03) return sh;
    }
    return -1;
  }
  let dragging = null;
  canvas.addEventListener('pointerdown', (ev) => {
    if (dragging || anims.size > 2) return;
    const p = onBook(ev); if (!p) return;
    if (Math.abs(p.z) > CH / 2 + 0.05 || Math.abs(p.x) > SW + 0.05) return;
    const tab = tabAt(p);
    if (tab >= 0) { dragging = { tab, sx: ev.clientX, sy: ev.clientY, moved: false, id: ev.pointerId }; canvas.setPointerCapture(ev.pointerId); return; }
    const fwd = p.x >= 0 || turned === 0;
    if (fwd && turned >= leaves.length) return;
    if (!fwd && turned === 0) return;
    const i = fwd ? turned : turned - 1;
    anims.forEach((a) => { if (a.i === i) anims.delete(a); });
    dragging = { i, fwd, x0: fwd ? Math.max(Math.abs(p.x), 0.38) : -Math.max(Math.abs(p.x), 0.38), gz: clamp(p.z, -H / 2, H / 2), sx: ev.clientX, sy: ev.clientY, moved: false, last: [], id: ev.pointerId };
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener('pointermove', (ev) => {
    const D = dragging; if (!D || ev.pointerId !== D.id) return;
    if (!D.moved && Math.hypot(ev.clientX - D.sx, ev.clientY - D.sy) < 6) return;
    D.moved = true;
    if (D.tab != null) return;
    const p = onBook(ev); if (!p) return;
    // the edge goes where the finger goes
    let th = Math.acos(clamp(p.x / Math.abs(D.x0), -1, 1));
    if (!D.fwd) th = Math.acos(clamp(p.x / Math.abs(D.x0), -1, 1));
    D.th = th;
    D.last.push({ t: performance.now(), th }); if (D.last.length > 6) D.last.shift();
    setLeaf(D.i, th, D.i === 0 ? 0 : (D.fwd ? 1.1 : -1.1), D.gz);
    if (D.fwd && turned === D.i && th > 0.02) { /* still counted as on the right until let go */ }
    draw();
  });
  function release(ev) {
    const D = dragging; if (!D || ev.pointerId !== D.id) return;
    dragging = null;
    try { canvas.releasePointerCapture(ev.pointerId); } catch (e) {}
    if (D.tab != null) { if (!D.moved) jump(D.tab); return; }
    if (!D.moved) {
      if (narrow()) { const r = canvas.getBoundingClientRect(); if (ev.clientX - r.left > r.width / 2) next(); else prev(); }
      else if (D.fwd) forward(); else backward();
      return;
    }
    // how it was moving when let go decides where it lands, then how far it got
    let v = 0;
    if (D.last.length > 1) { const a = D.last[0], b = D.last[D.last.length - 1]; v = (b.th - a.th) / Math.max(16, b.t - a.t); }
    const th = D.th || 0;
    let over = th > Math.PI / 2;
    if (Math.abs(v) > 0.0025) over = v > 0;
    if (over) { turn(D.i, Math.PI, D.i === 0 ? 0 : 1.1 * Math.sin(th), D.gz); if (D.fwd) setTurned(D.i + 1, 1); }
    else { turn(D.i, 0, D.i === 0 ? 0 : 1.1 * Math.sin(th) * (D.fwd ? 1 : -1), D.gz); if (!D.fwd) setTurned(D.i, -1); }
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  function key(ev) {
    if (ev.key === 'Escape') close();
    else if (ev.key === 'ArrowRight') next();
    else if (ev.key === 'ArrowLeft') prev();
  }
  document.addEventListener('keydown', key);
  // the Back button closes the book, as it closes a picture opened large
  let stepped = false;
  try { history.pushState({ book: 1 }, ''); stepped = true; } catch (e) {}
  function pop() { stepped = false; close(); }
  window.addEventListener('popstate', pop);
  box.querySelector('.book-x').addEventListener('click', () => close());
  const ro = new ResizeObserver(resize); ro.observe(stage);

  let closed = false;
  function close() {
    if (closed) return; closed = true;
    document.removeEventListener('keydown', key); ro.disconnect();
    window.removeEventListener('popstate', pop);
    if (stepped) { stepped = false; try { history.back(); } catch (e) {} }
    box.classList.add('out');
    setTimeout(() => {
      cancelAnimationFrame(raf);
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { if (x.map) x.map.dispose(); x.dispose(); }); });
      renderer.dispose(); box.remove();
      root.style.overflow = ''; root.style.paddingRight = '';
      if (onClose) onClose();
    }, reduced ? 0 : 280);
  }

  // ───────── build: fonts and pictures first, then the pages ─────────
  const tabSheets = [];   // leaf index of the first sheet of each note
  const all = [];
  posts.forEach((x) => x.media.forEach((it) => all.push(it)));
  const texts = [title, name].concat(posts.map((x) => [opts.tx(x, 'title'), opts.tx(x, 'place'), opts.tx(x, 'text'), when(x.date)].join(' ')),
    all.map((it) => opts.tx(it, 'place') + opts.tx(it, 'caption'))).join(' ') + '0123456789';
  const fontsReady = document.fonts && document.fonts.load ? Promise.all([600, 650, 500, 400].map((w) => document.fonts.load(font(w, 40), texts).catch(() => {}))) : Promise.resolve();
  const ready = Promise.all([fontsReady].concat(all.map((it) => loadImg(src(it.src || it.poster || '')).then((im) => {
    it._img = im; it._r = im ? im.naturalWidth / im.naturalHeight : 3 / 4;
    const cap = (opts.tx(it, 'caption') || opts.tx(it, 'place') || '').trim(); it._cap = cap;
  }))));
  ready.then(() => {
    if (closed) return;
    frontBox = new T.Mesh(new T.BoxGeometry(CW, CT, CH), [edgeMat, edgeMat, coverMat(tex(drawCover(true))), coverMat(tex(flip(drawCover(false)))), edgeMat, edgeMat]);
    frontBox.position.set(CW / 2 - 0.01, CT / 2, 0);
    frontBox.castShadow = false; frontBox.receiveShadow = true;
    front.add(frontBox);
    // the inside of the front board is seen from above once turned (upside down along x): mirror it so it reads well
    let num = 1;
    for (let s = 0; s < nSheets; s++) {
      const fs = sides[s * 2], bs = sides[s * 2 + 1];
      const tabK = fs && fs.kind === 'open' ? fs.k : null;
      if (tabK != null) tabSheets.push(s + 1);
      const fm = new T.MeshStandardMaterial({ map: tex(drawSide(fs, true, num++, tabK)), roughness: 0.92, metalness: 0, side: T.FrontSide, alphaTest: 0.5, transparent: false });
      const bm = new T.MeshStandardMaterial({ map: tex(flip(drawSide(bs, false, num++, tabK))), roughness: 0.92, metalness: 0, side: T.BackSide, alphaTest: 0.5 });
      const geo = sheetGeometry();
      const mf = new T.Mesh(geo, fm), mb = new T.Mesh(geo, bm);
      [mf, mb].forEach((m) => { m.castShadow = false; m.receiveShadow = true; book.add(m); });
      const L = { i: s + 1, th: 0, bend: 0, gz: H * 0.32, geo, meshes: [mf, mb] };
      leaves.push(L); sheets.push(L);
      shape(L);
    }
    placeCover(); resize();
    box.classList.add('on');
    // the book opens itself a little, once, so it is plain that the cover moves
    if (!reduced) setTimeout(() => { if (!closed && turned === 0 && !dragging) { turn(0, 0.5, 0, 0); setTimeout(() => { if (!closed && turned === 0 && !dragging) turn(0, 0, 0, 0); }, 620); } }, 700);
  });
  return { close };
}
