// "View as a book": the notes of outside.html bound in a metal ring binder, drawn in 3D (three.js, assets/vendor).
// The cover swings open around the spine, a page bends like paper as it is dragged over, each note starts on a page of
// its own with a coloured tab that jumps there, and a keyring on a chain hangs from a ring on the cover and swings.
// What it shows comes from content/outside.yml through outside.js; this file normally never needs touching.
//
// Axes: x runs right from the spine, z runs down the page, y rises from the table towards the reader. One page is 1 wide.
import * as T from './vendor/three.min.js';

// ───────── sizes ─────────
const W = 1, H = 4 / 3;               // a page: 3 by 4
const TW = 0.085, TH = 0.15;           // a tab sticking out of the edge
const SW = W + TW;                    // a sheet with the room for its tab
const GUT = 0.032;                    // from the middle of the spine to the edge of a sheet
const CW = GUT + W + 0.024, CH = H + 0.05;   // the boards are a little larger than the pages
const CT = 0.03;                      // board thickness
const NX = 40, NZ = 16;               // how finely a sheet bends
const RINGS = [-0.33, -0.235, -0.14, 0.14, 0.235, 0.33];   // the rings along the spine (fractions of the page height)
const RR = 0.052;                     // ring radius
const HOOK = { x: 0.132, z: -0.35 };   // the ring through the cover that carries the keyring; two more stand below it
// the pages: left and right cards in turn, the first with faint squares, so the pictures bring the colour; scraps are the
// colours of the loose cards under them. ink is the colour of the words, as r,g,b
const PAGE = { cards: ['#e9eaec', '#e9e5de'], grid: '96,122,158', ink: '30,31,34', scraps: ['#d3cdbd', '#b3c2c8'] };
// the title on the cover
const COVER = { family: '"Bricolage Grotesque"', weight: 700, size: 0.09, track: -0.02 };
// the title at the head of each note, and the owner's name
const TITLE = { family: '"Book Title"', weight: 600, size: 0.086, track: -0.03 };
const TABS = ['#4c6877', '#c7c2b2', '#cfdcdc', '#839191', '#e7e5cd'];
const onTab = (c) => (parseInt(c.slice(1, 3), 16) < 110 ? '#f4f5f3' : '#1e1f22');      // the number on it
const PI = Math.PI;
// the acrylic charm: its picture (assets/keyring), and the outline of the clear acrylic left around it. Both are measured
// from the hole for the ring, y upwards, in parts of the charm's height; art gives the picture's left, top, right, bottom.
const CHARM = {
  img: './keyring/dalgu.png', size: 0.188, thick: 0.0125, hole: 0.0215,
  art: [-0.56,-0.021,0.275,-0.946],
  outline: [-0.002,0.051,-0.041,0.029,-0.062,-0.012,-0.09,-0.049,-0.131,-0.069,-0.177,-0.074,-0.223,-0.082,-0.258,-0.111,-0.274,-0.154,-0.282,-0.2,-0.296,-0.244,-0.307,-0.289,-0.317,-0.334,-0.339,-0.374,-0.383,-0.385,-0.429,-0.379,-0.474,-0.387,-0.517,-0.405,-0.555,-0.432,-0.58,-0.47,-0.586,-0.516,-0.571,-0.559,-0.541,-0.594,-0.503,-0.622,-0.463,-0.643,-0.417,-0.652,-0.371,-0.65,-0.324,-0.65,-0.279,-0.661,-0.244,-0.69,-0.237,-0.735,-0.261,-0.773,-0.299,-0.8,-0.335,-0.829,-0.359,-0.868,-0.348,-0.911,-0.308,-0.933,-0.262,-0.935,-0.216,-0.93,-0.17,-0.936,-0.129,-0.958,-0.085,-0.971,-0.04,-0.965,0.005,-0.953,0.051,-0.961,0.097,-0.967,0.14,-0.951,0.168,-0.915,0.182,-0.871,0.207,-0.832,0.23,-0.792,0.24,-0.747,0.255,-0.703,0.268,-0.659,0.26,-0.614,0.26,-0.568,0.282,-0.527,0.299,-0.484,0.303,-0.438,0.299,-0.392,0.295,-0.346,0.29,-0.3,0.282,-0.254,0.275,-0.208,0.271,-0.162,0.25,-0.121,0.211,-0.098,0.165,-0.089,0.121,-0.075,0.085,-0.047,0.064,-0.006,0.039,0.033]
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

function loadImg(u) {
  return new Promise((done) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => done(im); im.onerror = () => done(null);
    im.src = u;
  });
}
// a small deterministic random, so a page is laid out the same way every time it is opened
function rnd(seed) { let s = (seed * 9301 + 49297) % 233280; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }
function sheet2d(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return [c, c.getContext('2d')]; }
const font = (w, s) => w + ' ' + Math.round(s) + 'px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';

const titleFont = (s) => TITLE.weight + ' ' + Math.round(s) + 'px ' + TITLE.family + ', "Apple SD Gothic Neo", sans-serif';
const coverFont = (s) => COVER.weight + ' ' + Math.round(s) + 'px ' + COVER.family + ', "Pretendard Variable", Pretendard, sans-serif';
const track = (c, v) => { if ('letterSpacing' in c) c.letterSpacing = v.toFixed(2) + 'px'; };

// a critically damped spring, stepped exactly: s = [value, speed]
function spring(s, goal, w, dt) {
  const x = s[0] - goal, e = Math.exp(-w * dt), k = (s[1] + w * x) * dt;
  s[0] = goal + (x + k) * e; s[1] = (s[1] - w * k) * e;
}

// ───────── surfaces drawn once ─────────
// fine grain for paper, cloth and sprayed metal
function grain(size, lo, hi, fibres, seed) {
  const [c, x] = sheet2d(size, size), d = x.createImageData(size, size), R = rnd(seed);
  for (let i = 0; i < d.data.length; i += 4) { const v = lo + R() * (hi - lo); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  for (let i = 0; i < fibres; i++) {
    const a = R() * PI * 2, l = 4 + R() * 14, px = R() * size, py = R() * size;
    x.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)'; x.lineWidth = 0.6 + R() * 0.7;
    x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + R() * 3, py + Math.sin(a) * l * 0.5 + R() * 3, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
  }
  return c;
}
// hairlines running across, as on brushed aluminium
function hairlines(ctx, w, h, seed, n, a) {
  const R = rnd(seed);
  for (let i = 0; i < n; i++) {
    const y = R() * h, l = w * (0.15 + R() * 1.1), x = R() * (w + l) - l, s = 0.35 + R() * R() * 1.3;
    const g = ctx.createLinearGradient(x, 0, x + l, 0), c = R() < 0.5 ? '255,255,255' : '0,0,0', o = a * (0.3 + R() * 0.7);
    g.addColorStop(0, 'rgba(' + c + ',0)'); g.addColorStop(0.3, 'rgba(' + c + ',' + o + ')'); g.addColorStop(0.7, 'rgba(' + c + ',' + o + ')'); g.addColorStop(1, 'rgba(' + c + ',0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, l, s);
  }
}

// ───────── the studio the metal reflects: soft boxes around the table ─────────
function studio(renderer, dark) {
  const s = new T.Scene(), made = [];
  const add = (geo, color, k, side) => {
    const m = new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), side: side || T.DoubleSide });
    const o = new T.Mesh(geo, m); made.push(o); s.add(o); return o;
  };
  add(new T.SphereGeometry(20, 24, 16), 0xc6c6c8, dark ? 0.2 : 0.42, T.BackSide);
  const box = (x, y, z, w, h, k, c) => { const o = add(new T.PlaneGeometry(w, h), c || 0xffffff, k); o.position.set(x, y, z); o.lookAt(0, 0, 0); };
  box(-5, 7, -4, 5, 4, 6.5);        // the key, high on the left
  box(1.5, 8, -3.6, 3.4, 1.5, 4.2);           // a long one overhead: the sheen on the cover
  box(7, 3.2, 1, 0.9, 7, 9);        // a strip on the right for bright edges
  box(-7, 2, 3, 0.6, 5, 6);                   // and a thin one on the left
  box(0, 4, 8, 7, 2, 1.6);          // a weak fill from the reader's side
  const g = new T.PMREMGenerator(renderer), rt = g.fromScene(s, 0.012);
  g.dispose(); made.forEach((o) => { o.geometry.dispose(); o.material.dispose(); });
  return rt;
}

export function openBook(opts) {
  const { posts, lang, ui, src, when, title, name, onClose } = opts;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;
  const dark = (root.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const px = small ? 840 : 1080;        // texture pixels per page width
  // On a screen held upright a spread would be small, so there the book is bound with one page to a sheet: it lies still and
  // every page comes up in the same place. Turning the screen binds it again the other way.
  const onePage = () => window.innerWidth / window.innerHeight < 0.85, single = onePage();

  // ───────── the overlay ─────────
  const box = document.createElement('div');
  box.className = 'book' + (dark ? ' dark' : '');
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', ui('book'));
  box.innerHTML = '<div class="book-top"><p class="book-hint"></p></div><div class="book-stage"></div>' +
    '<div class="book-bar" role="group"><button type="button" class="book-turnb" aria-pressed="true"></button><button type="button" class="book-spin" aria-pressed="false"></button></div>' +
    '<button type="button" class="book-x" aria-label="' + ui('close') + '">×</button>';
  document.body.appendChild(box);
  const stage = box.querySelector('.book-stage'), hint = box.querySelector('.book-hint'), spinB = box.querySelector('.book-spin'), turnB = box.querySelector('.book-turnb');
  hint.textContent = ui('book_open'); turnB.textContent = ui('book_mode'); spinB.textContent = ui('book_spin');
  const bar = window.innerWidth - root.clientWidth;
  root.style.overflow = 'hidden'; if (bar > 0) root.style.paddingRight = bar + 'px';

  // ───────── scene, camera, light ─────────
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  // drawn finer than an ordinary screen shows, so small print and stickers stay crisp; eased off if the machine cannot keep up
  let ratio = clamp((window.devicePixelRatio || 1) * 1.5, 1.5, 2), slow = 0;
  renderer.setPixelRatio(ratio);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  stage.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';

  const scene = new T.Scene();
  const env = studio(renderer, dark);
  scene.environment = env.texture;
  const ENV = dark ? 0.8 : 0.9; scene.environmentIntensity = ENV;
  const camera = new T.PerspectiveCamera(13, 1, 1, 60);
  const EL = 86 * PI / 180;               // almost straight above, a little from the reader's side
  const sun = new T.DirectionalLight(0xffffff, 1.95);
  sun.position.set(-2.6, 5.2, -2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: 2, far: 10 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.009; sun.shadow.radius = dark ? 7 : 3.5;
  scene.add(sun);
  const TABLE = -CT - 0.05;               // the table lies a little below the book
  const GROUND = dark ? 0.55 : 0.2;
  const ground = new T.Mesh(new T.PlaneGeometry(14, 14), new T.ShadowMaterial({ opacity: GROUND }));
  ground.rotation.x = -PI / 2; ground.position.y = TABLE; ground.receiveShadow = true;
  scene.add(ground);
  const book = new T.Group(); scene.add(book);

  function tex(cv, data) {
    const t = new T.CanvasTexture(cv);
    t.colorSpace = data ? T.NoColorSpace : T.SRGBColorSpace;
    t.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  function tile(cv, rx, ry) { const t = tex(cv, true); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); return t; }
  const paperGrain = grain(256, 104, 150, 260, 5);
  const paperBump = tile(paperGrain, 4, 5);
  const steel = new T.MeshStandardMaterial({ color: 0xdadada, metalness: 1, roughness: 0.2 });
  const satin = new T.MeshStandardMaterial({ color: 0xacacac, metalness: 1, roughness: 0.36 });
  const darkMetal = new T.MeshStandardMaterial({ color: 0x3e3e3f, metalness: 1, roughness: 0.42 });

  // ───────── pages: which picture goes on which side of which sheet ─────────
  // A note starts on a right-hand page (the front of a sheet, which carries its tab): its title, date and place and its
  // first picture; the rest follow two to a page. Where a note would end on a right-hand page, one of its pages takes a
  // single picture instead, so the next note can again start on the right.
  const sides = [];                 // in reading order: front of sheet 1, back of sheet 1, front of sheet 2, …
  posts.forEach((x, k) => {
    const items = x.media.slice(1), first = x.media[0];
    const groups = [];
    for (let i = 0; i < items.length; i += 2) groups.push(items.slice(i, i + 2));
    if ((1 + groups.length) % 2 === 1) {
      // split the last pair into two single pages, or add a quiet page at the end of a note with nothing more
      const j = groups.map((g) => g.length).lastIndexOf(2);
      if (j >= 0) groups.splice(j, 1, [groups[j][0]], [groups[j][1]]); else groups.push([]);
    }
    sides.push({ kind: 'open', post: x, k, items: first ? [first] : [] });
    groups.forEach((g) => sides.push({ kind: 'pics', post: x, k, items: g }));
  });
  // stickers: each note's own go onto its pages in turn, at most two to a page; those of the whole book inside the cover
  const stickers = [];
  const sticker = (x) => { const o = { src: x && x.src ? x.src : x, size: (x && +x.size) || 1, at: x && Array.isArray(x.at) ? x.at : null }; stickers.push(o); return o; };
  posts.forEach((x, k) => {
    const mine = sides.filter((sd) => sd.k === k), list = Array.isArray(x.stickers) ? x.stickers.filter(Boolean).slice(0, mine.length * 2) : [];
    // a picture's own stickers lie beside that picture
    mine.forEach((sd) => { sd.stickers = []; sd.beside = sd.items.map((it) => [].concat(it.stickers || []).filter(Boolean).slice(0, 2).map(sticker)); });
    // pages with the most free room first
    const order = mine.slice().sort((a, b) => b.items.length - a.items.length);
    list.forEach((y, i) => order[i % order.length].stickers.push(sticker(y)));
  });
  const coverStickers = (opts.stickers || []).filter(Boolean).slice(0, 4).map(sticker);
  if (!sides.length) sides.push({ kind: 'pics', post: null, k: 0, items: [] }, { kind: 'pics', post: null, k: 0, items: [] });
  sides.forEach((sd, i) => { sd.n = i + 1; });       // its place in reading order, whichever way the book is bound
  if (single) {
    const fronts = [{ kind: 'inside', n: 0, k: 0, items: [] }].concat(sides.filter((sd) => sd.kind === 'open' || sd.items.length || !sd.post));
    sides.splice(0, sides.length, ...fronts.flatMap((sd) => [sd, { kind: 'back', n: sd.n, post: null, k: sd.k, items: [] }]));
  }
  const nSheets = Math.ceil(sides.length / 2);
  const EPS = clamp((single ? 0.1 : 0.075) / nSheets, 0.003, 0.014);     // from one sheet to the next in a stack: room for the prints on it

  // ───────── drawing a page: the card, the words, and the shade under whatever is stuck on it ─────────
  function wrap(ctx, text, x, y, w, lh) {
    if (!text) return y;
    let line = '';
    text.split(/(\s+)/).forEach((wd) => {
      const t = line + wd;
      if (ctx.measureText(t).width > w && line.trim()) { ctx.fillText(line.trim(), x, y); y += lh; line = wd.trimStart(); }
      else line = t;
    });
    if (line.trim()) { ctx.fillText(line.trim(), x, y); y += lh; }
    return y;
  }
  // where a print lies on the page (centre, width and tilt in pixels of the picture), and what holds it
  function place(ctx, out, it, cx, cy, w, rot, layer, hold) {
    const b = Math.max(6, w * 0.026), h = (w - 2 * b) / it._r + 2 * b;
    const at = (u, v) => ({ cx: (cx + u * w * Math.cos(rot) - v * h * Math.sin(rot)) / px, cz: (cy + u * w * Math.sin(rot) + v * h * Math.cos(rot)) / px - H / 2 });
    out.push({ kind: 'print', it, layer, cx: cx / px, cz: cy / px - H / 2, w: w / px, h: h / px, rot, b: b / w });
    if (hold) out.push(Object.assign({ kind: hold.kind, layer: layer + 0.5, rot: rot + (hold.rot || 0) }, HOLD[hold.kind], at(hold.u, hold.v)));
    if (it._cap) {
      ctx.save(); ctx.fillStyle = 'rgba(' + PAGE.ink + ',0.7)'; ctx.font = font(500, px * 0.03); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(it._cap, cx, cy + h / 2 + px * 0.034); ctx.restore();
    }
  }
  // where stickers go: [x, y, size] in parts of the page, on the ground the pictures leave free
  const SPOTS = {
    pics2: { r: [[0.3, 0.83, 0.3], [0.8, 0.2, 0.22]], l: [[0.23, 0.83, 0.3], [0.73, 0.2, 0.22]] },
    one: { r: [[0.17, 0.9, 0.2], [0.89, 0.47, 0.18]], l: [[0.82, 0.9, 0.2], [0.13, 0.12, 0.18]] },
    inside: { l: [[0.72, 0.25, 0.26], [0.27, 0.85, 0.28], [0.3, 0.16, 0.22], [0.74, 0.88, 0.22]] }
  };
  // and those that belong to a picture: for the first picture of a page, then for the second
  const BESIDE = {
    pics2: { r: [[[0.8, 0.2, 0.22], [0.86, 0.41, 0.17]], [[0.27, 0.84, 0.24], [0.16, 0.66, 0.17]]], l: [[[0.73, 0.2, 0.22], [0.8, 0.41, 0.17]], [[0.2, 0.84, 0.24], [0.13, 0.66, 0.17]]] },
    one: { r: [[[0.2, 0.86, 0.32], [0.87, 0.2, 0.27]]], l: [[[0.79, 0.85, 0.36], [0.13, 0.2, 0.34]]] },
    // under a picture wider than it is tall there is more room
    wide: { r: [[[0.8, 0.825, 0.4], [0.26, 0.9, 0.26]]], l: [[[0.2, 0.825, 0.4], [0.74, 0.9, 0.26]]] }
  };
  function putStickers(out, list, spots, seed) {
    const R = rnd(seed * 13 + 5);
    (list || []).forEach((t, i) => {
      if (!t._img || !spots[i]) return;
      const [X, Y, z] = spots[i], [x, y] = t.at || [X, Y], q = t._img.naturalWidth / t._img.naturalHeight, d = z * t.size, w = q > 1 ? d : d * q;
      out.push({ kind: 'sticker', t, layer: 2.4, cx: x, cz: y * H - H / 2, w, h: w / q, rot: (R() - 0.5) * 0.36 });
    });
  }
  // cut out with a white edge, and the shade of that same outline
  const FINE = 2.6;                      // stickers are small, so they get more pixels than the page
  function stickerTextures(o) {
    const b = px * 0.0095 * FINE / 1.5, m = Math.ceil(b * 3), w = Math.round(o.w * px * FINE), h = Math.round(o.h * px * FINE), W2 = w + 2 * m, H2 = h + 2 * m;
    const [a, x] = sheet2d(W2, H2), e = b * 1.5; x.imageSmoothingQuality = 'high'; x.drawImage(o.t._img, m, m, w, h);
    const [sil, y] = sheet2d(W2, H2); y.drawImage(a, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#fbfbfa'; y.fillRect(0, 0, W2, H2);
    const [c, z] = sheet2d(W2, H2); for (let i = 0; i < 40; i++) z.drawImage(sil, Math.cos(i / 40 * 2 * PI) * e, Math.sin(i / 40 * 2 * PI) * e);
    const [d, v] = sheet2d(W2, H2); v.filter = 'blur(' + e * 0.45 + 'px) brightness(0)'; v.globalAlpha = 0.6; v.drawImage(c, e * 0.25, e * 0.4);
    z.drawImage(a, 0, 0);
    return { map: tex(c), shade: tex(d), w: W2 / px / FINE, h: H2 / px / FINE };
  }
  // inside the cover: a clear sleeve on the first card, and in it a label with the owner's name
  function drawInside(ctx, out, pw, ch) {
    const x = pw * 0.1, y = ch * 0.1, w = pw * 0.76, h = ch * 0.8;
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = px * 0.003; ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(80,90,104,0.2)'; ctx.lineWidth = px * 0.0015; ctx.strokeRect(x - px * 0.003, y - px * 0.003, w + px * 0.006, h + px * 0.006);
    out.push({ kind: 'scrap', list: true, layer: 0, cx: 0.52, cz: 0.8 - H / 2, w: 0.56, h: 0.68, rot: -0.03 });
    out.push({ kind: 'label', layer: 1, cx: 0.45, cz: 0.55 - H / 2, w: 0.52, h: 0.34, rot: 0.025 });
    out.push(Object.assign({ kind: 'foil', layer: 1.5, cx: 0.27, cz: 0.4 - H / 2, rot: -0.32 }, HOLD.foil));
    putStickers(out, coverStickers, SPOTS.inside.l, 1);
  }
  function labelTexture(o) {
    const w = px * o.w, h = px * o.h, [c, x] = sheet2d(w, h);
    x.fillStyle = '#f6f5f2'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'soft-light'; x.fillStyle = x.createPattern(paperGrain, 'repeat'); x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over';
    x.fillStyle = 'rgb(30,31,34)'; let s = px * 0.07; x.font = titleFont(s); track(x, TITLE.track * s); s *= Math.min(1, w * 0.78 / x.measureText(name).width); x.font = titleFont(s); track(x, TITLE.track * s);
    x.textBaseline = 'alphabetic'; x.fillText(name, w * 0.1, h * 0.86); x.fillRect(w * 0.1, h * 0.93, w * 0.8, px * 0.002);
    return tex(c);
  }
  const HOLD = { foil: { w: 0.21, h: 0.078 }, wire: { w: 0.05, h: 0.15 } };
  // a loose card lying under the pictures
  const scrap = (out, cx, cz, w, h, rot) => out.push({ kind: 'scrap', layer: 0, cx, cz: cz - H / 2, w, h, rot });
  function drawSide(sd, right, num, tabK) {
    const pw = px * W, ch = Math.round(px * H), out = [];
    const [cv, ctx] = sheet2d(px * SW, ch), cw = cv.width;
    const x0 = right ? 0 : cw - pw;      // where the page itself starts in the picture (the rest is room for a tab)
    const spineX = right ? 0 : cw, inward = right ? 1 : -1, r = px * 0.016;
    ctx.save(); ctx.translate(x0, 0);
    // the card, its outer corners rounded
    ctx.beginPath();
    if (right) ctx.roundRect(0, 0, pw, ch, [0, r, r, 0]); else ctx.roundRect(0, 0, pw, ch, [r, 0, 0, r]);
    ctx.clip();
    const card = (right ? 1 : 0) % PAGE.cards.length;
    ctx.fillStyle = PAGE.cards[card]; ctx.fillRect(0, 0, pw, ch);
    if (PAGE.grid && !right) {
      const q = px * 0.03; ctx.fillStyle = 'rgba(' + PAGE.grid + ',0.16)';
      for (let a = q; a < pw; a += q) ctx.fillRect(a, 0, 1.4, ch);
      for (let a = q; a < ch; a += q) ctx.fillRect(0, a, pw, 1.4);
    }
    ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.55; ctx.fillStyle = ctx.createPattern(paperGrain, 'repeat'); ctx.fillRect(0, 0, pw, ch);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    // it falls away into the fold, with a scored line where it bends
    const g = ctx.createLinearGradient(right ? 0 : pw, 0, right ? pw * 0.12 : pw * 0.88, 0);
    g.addColorStop(0, 'rgba(28,28,34,0.3)'); g.addColorStop(0.25, 'rgba(28,28,34,0.13)'); g.addColorStop(1, 'rgba(28,28,34,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, pw, ch);
    ctx.restore();

    if (sd && sd.kind === 'inside') { ctx.save(); ctx.translate(x0, 0); drawInside(ctx, out, pw, ch); ctx.restore(); } else if (sd) {
      ctx.save(); ctx.translate(x0, 0);
      const R = rnd(num * 7 + 3), m = pw * 0.1, inner = pw * 0.13;     // the side by the rings gets more room
      const left = right ? inner : m, width = pw - m - inner;
      let top = ch * (sd.kind === 'open' ? 0.105 : 0.04);
      if (sd.kind === 'open' && sd.post) {
        const x = sd.post, d = when(x.date), t = opts.tx(x, 'title').trim(), pl = opts.tx(x, 'place').trim(), body = opts.tx(x, 'text').trim();
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = 'rgba(' + PAGE.ink + ',0.62)'; ctx.font = font(500, px * 0.034);
        if (d) ctx.fillText(d, left, top + px * 0.01);
        top += px * 0.09;
        ctx.fillStyle = 'rgb(' + PAGE.ink + ')'; ctx.font = titleFont(px * 0.068 * TITLE.size / 0.092); track(ctx, TITLE.track * px * 0.068);
        top = wrap(ctx, t, left, top, width, px * 0.084); track(ctx, 0);
        ctx.fillStyle = 'rgba(' + PAGE.ink + ',0.68)';
        if (pl) { ctx.font = font(500, px * 0.034); top = wrap(ctx, pl, left, top + px * 0.008, width, px * 0.045); }
        if (body) { ctx.fillStyle = 'rgba(' + PAGE.ink + ',0.86)'; ctx.font = font(400, px * 0.032); top = wrap(ctx, body, left, top + px * 0.03, width, px * 0.052); }
        top -= px * 0.012;
      }
      const items = sd.items, open = sd.kind === 'open', free = ch - top - ch * 0.04, capH = (it) => (it._cap ? px * 0.075 : 0);
      const out1 = right ? 1 : -1, mx = pw / 2 + out1 * pw * 0.02;       // the middle of what shows beside the rings
      if (items.length === 1) {
        const it = items[0], room = free - capH(it), w = Math.min(pw * 0.8, room * it._r * 0.95), rot = (R() < 0.5 ? -1 : 1) * (0.014 + R() * 0.014);
        const hh = w / it._r / px, cy = (top + room / 2) / px;
        // the loose card under it sticks out past the page, unless a tab is there
        const sy = cy + hh * 0.5 - (it._cap ? 0.3 : 0.22), far = sy - 0.27 > tabTop(posts.length - 1) + TH ? 1 : W - 0.27;
        scrap(out, clamp(mx / px + out1 * (w / px * 0.5 - 0.12), W - far, far), sy, 0.46, 0.5, -rot * 3 - out1 * 0.05);
        place(ctx, out, it, mx - out1 * pw * 0.015, top + room / 2, w, rot, 1, { kind: 'foil', u: (it.tape === 'low' ? 1 : -1) * out1 * 0.34, v: it.tape === 'low' ? 0.485 : -0.485, rot: -out1 * 0.32 });
      } else if (items.length === 2) {
        const [a, b] = items;
        if (a._r < 1.1 && b._r < 1.1) {
          // two upright pictures, the second lying over a corner of the first: one high on the left, one low on the right
          const x0 = pw * (right ? 0.105 : 0.045), x1 = pw * (right ? 0.965 : 0.895), wa = Math.min(pw * 0.56, free * 0.66 * a._r), wb = Math.min(pw * 0.5, free * 0.62 * b._r);
          const ya = ch * 0.045 + wa / a._r / 2, yb = ch * 0.965 - wb / b._r / 2 - capH(b);
          scrap(out, x1 / px - 0.21, 0.42, 0.4, 0.52, 0.05 + R() * 0.03);
          place(ctx, out, a, x0 + wa / 2, ya, wa, -0.022 - R() * 0.014, 1, { kind: 'wire', u: 0.3, v: -0.46, rot: 0.06 });
          place(ctx, out, b, x1 - wb / 2, yb, wb, 0.02 + R() * 0.014, 2, { kind: 'foil', u: 0.3, v: -0.49, rot: 0.24 });
        } else {
          // otherwise one above the other
          const half = free / 2, w1 = Math.min(pw * 0.84, half * a._r * 1.02), w2 = Math.min(pw * 0.84, half * b._r * 1.02);
          place(ctx, out, a, pw * (right ? 0.1 : 0.05) + w1 / 2, top + half * 0.49, w1, -0.022, 1, { kind: 'foil', u: -0.36, v: -0.48, rot: -0.3 });
          place(ctx, out, b, pw * (right ? 0.96 : 0.9) - w2 / 2, top + half * 1.5, w2, 0.02, 2, { kind: 'wire', u: 0.32, v: -0.46, rot: 0.05 });
        }
      }
      if (sd.beside) sd.beside.forEach((l, i) => putStickers(out, l, BESIDE[items.length === 2 ? 'pics2' : items[0] && items[0]._r > 1 ? 'wide' : 'one'][right ? 'r' : 'l'][i], num + i));
      if (sd.stickers) putStickers(out, sd.stickers, SPOTS[items.length === 2 ? 'pics2' : 'one'][right ? 'r' : 'l'], num);
      ctx.restore();
    }
    // the tab: at the outer edge of the first sheet of a note, in that note's colour and number
    if (tabK != null) {
      const ty = px * tabTop(tabK), th = px * TH, tw = px * TW + 4, rr = px * 0.016;
      ctx.save(); ctx.translate(right ? pw - 4 : 0, ty);
      ctx.beginPath(); ctx.roundRect(0, 0, tw, th, right ? [0, rr, rr, 0] : [rr, 0, 0, rr]); ctx.fillStyle = TABS[tabK % TABS.length]; ctx.fill(); ctx.clip();
      const s = ctx.createLinearGradient(right ? 0 : tw, 0, right ? tw : 0, 0);
      s.addColorStop(0, 'rgba(0,0,0,0.2)'); s.addColorStop(0.22, 'rgba(0,0,0,0)'); s.addColorStop(0.8, 'rgba(255,255,255,0.1)'); s.addColorStop(1, 'rgba(255,255,255,0.28)');
      ctx.fillStyle = s; ctx.fillRect(0, 0, tw, th);
      ctx.fillStyle = onTab(TABS[tabK % TABS.length]); ctx.font = font(650, px * 0.029); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.translate(tw * (right ? 0.64 : 0.36), th / 2); ctx.rotate(right ? PI / 2 : -PI / 2);
      ctx.fillText(String(tabK + 1).padStart(2, '0'), 0, 1);
      ctx.restore();
    }
    // punched holes, each with a pressed rim: cut through, so what is below shows
    RINGS.forEach((f) => {
      const hx = spineX + inward * px * (RR - GUT), hy = ch / 2 + f * ch;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = px * 0.003; ctx.beginPath(); ctx.arc(hx, hy, px * 0.0145, 0, 7); ctx.stroke();
      ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(hx, hy, px * 0.013, 0, 7); ctx.fill(); ctx.restore();
    });
    return { cv, out };
  }
  const tabTop = (k) => 0.1 + k * (TH + 0.03);
  // a picture turned left to right (the back of a sheet), so it reads the right way once turned over
  function flip(cv) { const [m, c] = sheet2d(cv.width, cv.height); c.translate(cv.width, 0); c.scale(-1, 1); c.drawImage(cv, 0, 0); return m; }

  // ───────── a sheet ─────────
  // It turns around the spine: 0 lies on the right, π on the left. The spine end stands at the angle th and the outer
  // edge at te; between them the angle runs over smoothly, and each row is laid out by walking along it, so the paper
  // keeps its length. Everything stuck on it (prints, tape, clips) is laid over the bent surface the same way.
  function sheetGeometry() {
    const g = new T.BufferGeometry(), n = (NX + 1) * (NZ + 1);
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
    for (let k = 0; k <= NZ; k++) for (let j = 0; j <= NX; j++) { const i = k * (NX + 1) + j; uv[i * 2] = j / NX; uv[i * 2 + 1] = 1 - k / NZ; }
    for (let k = 0; k < NZ; k++) for (let j = 0; j < NX; j++) { const a = k * (NX + 1) + j, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
  const restR = (i) => 0.004 + (nSheets - i) * EPS, restL = (i) => 0.004 + i * EPS;     // on the left there is the card inside the cover as well
  const stackTop = 0.004 + nSheets * EPS;
  const along = [];                    // how the angle runs over from the spine end to the edge
  for (let j = 1; j <= NX; j++) { const t = (j - 0.5) / NX; along.push(Math.pow(t, 1.35)); }
  function shape(s) {
    const g = s.geo, p = g.attributes.position.array, nr = g.attributes.normal.array, th = s.th[0], te = s.te[0], mid = (th + te) / 2;
    const f = (1 - Math.cos(clamp(mid, 0, PI))) / 2, y0 = lerp(restR(s.i), restL(s.i), f), ds = SW / NX;
    for (let k = 0; k <= NZ; k++) {
      const z = -H / 2 + (k / NZ) * H + s.jz, near = 1 - Math.abs(z - s.gz) / H, d = (te - th) * (0.62 + 0.38 * near);
      const a0 = clamp(th, 0, PI);
      let x = (GUT + s.jx) * Math.cos(a0), y = y0 + GUT * Math.sin(a0) * 0.6, i = k * (NX + 1) * 3;
      p[i] = x; p[i + 1] = y; p[i + 2] = z;
      for (let j = 1; j <= NX; j++) {
        const a = clamp(th + d * along[j - 1], 0, PI);
        x += ds * Math.cos(a); y += ds * Math.sin(a); i += 3;
        p[i] = x; p[i + 1] = y; p[i + 2] = z;
      }
    }
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
    s.on.forEach((o) => drape(o, p, nr));
    g.computeBoundingSphere();
  }
  // lay a flat thing (a along, b down, c up from the paper) over the bent sheet
  function drape(o, p, nr) {
    const q = o.geo.attributes.position.array, base = o.base, row = NX + 1;
    for (let i = 0; i < base.length; i += 3) {
      const u = base[i] / SW * NX, v = (base[i + 1] + H / 2) / H * NZ, c = base[i + 2];
      const j = clamp(Math.floor(u), 0, NX - 1), k = clamp(Math.floor(v), 0, NZ - 1), fu = u - j, fv = v - k;   // beyond an edge this carries on straight
      const A = (k * row + j) * 3, B = A + 3, C = A + row * 3, D = C + 3;
      const wa = (1 - fu) * (1 - fv), wb = fu * (1 - fv), wc = (1 - fu) * fv, wd = fu * fv;
      for (let e = 0; e < 3; e++) q[i + e] = p[A + e] * wa + p[B + e] * wb + p[C + e] * wc + p[D + e] * wd + c * (nr[A + e] * wa + nr[B + e] * wb + nr[C + e] * wc + nr[D + e] * wd);
    }
    o.geo.attributes.position.needsUpdate = true;
    o.geo.computeVertexNormals();
    o.geo.computeBoundingSphere();
  }
  // put a geometry drawn in page coordinates onto one side of a sheet
  function stick(s, geo, mat, side, cx, cz, rot, over) {
    const p = geo.attributes.position.array, base = new Float32Array(p.length), c = Math.cos(rot), n = Math.sin(rot);
    for (let i = 0; i < p.length; i += 3) {
      const x = cx + p[i] * c - p[i + 1] * n, z = cz + p[i] * n + p[i + 1] * c;
      base[i] = side > 0 ? x : W - x; base[i + 1] = z; base[i + 2] = p[i + 2] * side;
    }
    const mesh = new T.Mesh(geo, mat); mesh.receiveShadow = true; book.add(mesh);
    const o = { geo, base, mesh, side, over }; s.on.push(o); return o;
  }
  // a print: flat in the middle, its corners lifting very slightly
  const LAYER = EPS * 0.2;               // one thing stuck over another
  function printGeometry(w, h, seed, layer) {
    const g = new T.PlaneGeometry(w, h, 18, 12), p = g.attributes.position.array, R = rnd(seed), q = [R(), R(), R(), R()], top = EPS * 0.16;
    for (let i = 0; i < p.length; i += 3) {
      const u = p[i] / w + 0.5, v = 0.5 - p[i + 1] / h, k = q[(u > 0.5 ? 1 : 0) + (v > 0.5 ? 2 : 0)];
      const d = Math.pow(Math.abs(u - 0.5) * 2, 3) * Math.pow(Math.abs(v - 0.5) * 2, 3);
      p[i + 1] = -p[i + 1];
      p[i + 2] = LAYER * (0.5 + layer) + top * d * (0.35 + 0.65 * k);
    }
    return g;
  }
  function printTexture(o, sheet, side) {
    const im = o.it._img, w = Math.min(px * o.w, 1000), h = w * o.h / o.w, b = o.b * w, [c, x] = sheet2d(w, h);
    x.fillStyle = '#fbfbfa'; x.fillRect(0, 0, w, h);
    if (im) { x.imageSmoothingQuality = 'high'; x.drawImage(im, b, b, w - 2 * b, h - 2 * b); } else { x.fillStyle = '#c9ccd2'; x.fillRect(b, b, w - 2 * b, h - 2 * b); }
    x.strokeStyle = 'rgba(0,0,0,0.16)'; x.lineWidth = 1; x.strokeRect(b, b, w - 2 * b, h - 2 * b);
    x.strokeStyle = 'rgba(0,0,0,0.12)'; x.lineWidth = 2; x.strokeRect(0, 0, w, h);
    const t = tex(c);
    if (o.it.video) clips.push({ it: o.it, x, t, b, w: w - 2 * b, h: h - 2 * b, sheet, side, el: null, on: false, shown: -1 });
    return t;
  }

  // ───────── clips: they play, without sound, in their print while its page lies open, and hold still while a page turns ─────────
  const clips = [];
  function playClips() {
    if (reduced) return false;
    const calm = leaves.every((l) => l.still) && !dragging && !closed;
    let any = false;
    clips.forEach((c) => {
      const open = calm && (c.side > 0 ? c.sheet === turned : c.sheet === turned - 1) && turned > 0;
      if (open && !c.el) {
        const v = c.el = document.createElement('video');
        v.muted = v.loop = v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = src(c.it.video);
      }
      if (open !== c.on) { c.on = open; if (open) { const q = c.el.play(); if (q) q.catch(() => {}); } else if (c.el) c.el.pause(); }
      if (!open) return;
      any = true;
      const v = c.el;
      if (v.readyState >= 2 && v.currentTime !== c.shown) { c.shown = v.currentTime; c.x.drawImage(v, c.b, c.b, c.w, c.h); c.t.needsUpdate = true; }
    });
    return any;
  }
  // a flat piece at one height, facing up from the page
  function flat(w, h, nx, ny, c) {
    const g = new T.PlaneGeometry(w, h, nx, ny), p = g.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) { p[i + 1] = -p[i + 1]; p[i + 2] = c; }
    return g;
  }
  // the soft shade a stuck thing leaves on whatever lies under it
  const shadeTex = (() => {
    const [c, x] = sheet2d(256, 256);
    [[14, 0.5], [5, 0.6]].forEach(([b, o]) => { x.filter = 'blur(' + b + 'px)'; x.fillStyle = 'rgba(12,13,18,' + o + ')'; x.fillRect(32, 32, 192, 192); });
    return tex(c);
  })();
  const shadeMat = new T.MeshBasicMaterial({ map: shadeTex, transparent: true, depthWrite: false, side: T.FrontSide, toneMapped: false });     // not seen from behind
  function shadeUnder(L, o, side, k) {
    const off = 0.007 * k;                        // the blurred border is a sixth of the picture on each side
    const pad = 0.05 * k, w = o.w + 2 * pad, h = o.h + 2 * pad, mid = (len, n) => Array.from({ length: n }, (_, i) => lerp(2 * pad, len - 2 * pad, (i + 1) / (n + 1))), g = flat(w, h, 20, 14, LAYER * (0.2 + o.layer)), uv = g.attributes.uv;
    // stretch the middle, keep the border the same width all round
    const remap = (t, len) => { const d = t * len, e = 2 * pad; return d < e ? d / e / 4 : d > len - e ? 1 - (len - d) / e / 4 : 0.25 + (d - e) / (len - 2 * e) * 0.5; };
    const p = g.attributes.position, ex = [0, pad, 2 * pad], xs = ex.concat(mid(w, 15), ex.map((q) => w - q).reverse()), ys = ex.concat(mid(h, 9), ex.map((q) => h - q).reverse());
    for (let r0 = 0; r0 <= 14; r0++) for (let q = 0; q <= 20; q++) { const i = r0 * 21 + q; p.setXY(i, xs[q] - w / 2, ys[r0] - h / 2); uv.setXY(i, remap(xs[q] / w, w), 1 - remap(ys[r0] / h, h)); }
    // only a frame along the edges: the middle is never seen, and on a bent page it could come through the print
    const ix = []; for (let r0 = 0; r0 < 14; r0++) for (let q = 0; q < 20; q++) if (r0 < 2 || r0 > 11 || q < 2 || q > 17) { const a = r0 * 21 + q; ix.push(a, a + 21, a + 1, a + 21, a + 22, a + 1); }
    g.setIndex(ix);
    const S = stick(L, g, shadeMat, side, o.cx + off, o.cz + off * 1.4, o.rot, false); S.mesh.receiveShadow = false; S.quiet = true;
  }
  // silver tape, torn at both ends and a little crumpled
  function foilTexture(seed) {
    const w = 420, h = 156, [c, x] = sheet2d(w, h), R = rnd(seed + 31);
    x.beginPath(); x.moveTo(6, 1);
    x.lineTo(w - 6, 1); for (let y = 1; y < h; y += 7) x.lineTo(w - 2 - R() * 9, y); x.lineTo(w - 6, h - 1);
    x.lineTo(6, h - 1); for (let y = h - 1; y > 0; y -= 7) x.lineTo(2 + R() * 9, y); x.closePath(); x.clip();
    const g = x.createLinearGradient(0, 0, w, h * 0.7); [[0, '#c9cac9'], [0.3, '#b3b4b4'], [0.5, '#cfd0cf'], [0.75, '#a9abab'], [1, '#c2c3c2']].forEach(([q, v]) => g.addColorStop(q, v));
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'soft-light'; x.fillStyle = x.createPattern(paperGrain, 'repeat'); x.fillRect(0, 0, w, h); x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 26; i++) {               // creases
      const a = R() * w, b = R() * h, d = (R() - 0.5) * 90, e = (R() - 0.5) * 60; x.lineWidth = 0.7 + R() * 1.4;
      x.strokeStyle = 'rgba(255,255,255,' + (0.15 + R() * 0.3) + ')'; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + d * 0.5 + 6, b + e * 0.5 - 5, a + d, b + e); x.stroke();
      x.strokeStyle = 'rgba(40,42,46,' + (0.08 + R() * 0.16) + ')'; x.beginPath(); x.moveTo(a + 1, b + 1.6); x.quadraticCurveTo(a + d * 0.5 + 7, b + e * 0.5 - 3, a + d + 1, b + e + 1.6); x.stroke();
    }
    for (let i = 0; i < 500; i++) { const y = h * (0.45 + R() * 0.5); x.fillStyle = 'rgba(38,40,44,' + R() * 0.2 + ')'; x.fillRect(R() * w, y, 1 + R() * 5, 0.8 + R()); }     // rubbed
    x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 2; x.strokeRect(0, 1, w, h - 2);
    return tex(c);
  }
  // a loose card, torn along the foot
  function scrapTexture(o, seed, hue) {
    const w = Math.round(px * o.w), h = Math.round(px * o.h), [c, x] = sheet2d(w, h), R = rnd(seed + 77);
    x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w, h - 14); let y = h - 10;
    for (let a = w; a > 0; a -= 5) { y = clamp(y + (R() - 0.5) * 6, h - 20, h - 2); x.lineTo(a, y); }
    x.closePath(); x.clip();
    x.fillStyle = PAGE.scraps[hue % PAGE.scraps.length]; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'soft-light'; x.fillStyle = x.createPattern(paperGrain, 'repeat'); x.fillRect(0, 0, w, h);
    if (o.list) { x.globalCompositeOperation = 'source-over'; contents(x, w, h); }
    return tex(c);
  }
  // the notes in the book, each with the number and colour of its tab, on the part of the card the label leaves free
  function contents(x, w, h) {
    const y0 = h * 0.45, y1 = h * 0.93, n = posts.length, row = Math.min(px * 0.098, (y1 - y0) / Math.max(1, n)), m = w * 0.09, chip = Math.min(px * 0.046, row * 0.7);
    x.textBaseline = 'middle';
    posts.forEach((t, k) => {
      const y = y0 + ((y1 - y0) - row * n) * 0.35 + row * (k + 0.5), wide = chip * 1.45;
      x.beginPath(); x.roundRect(m, y - chip / 2, wide, chip, px * 0.006); x.fillStyle = TABS[k % TABS.length]; x.fill();
      x.fillStyle = onTab(TABS[k % TABS.length]); x.textAlign = 'center'; x.font = font(650, chip * 0.62); x.fillText(String(k + 1).padStart(2, '0'), m + wide / 2, y + 1);
      x.textAlign = 'left'; x.fillStyle = 'rgb(' + PAGE.ink + ')';
      const tl = opts.tx(t, 'title').trim(), left = m + wide + px * 0.022, room = w - left - m * 0.6; let s = Math.min(px * 0.042, row * 0.6);
      x.font = font(620, s); s *= Math.min(1, room / Math.max(1, x.measureText(tl).width)); x.font = font(620, s); x.fillText(tl, left, y + 1);
    });
  }
  // a paper clip: one wire, bent round three times; along b, its closed end up
  function wireGeometry() {
    const P = [], arc = (cx, cy, r, a, b) => { for (let i = 0; i <= 10; i++) { const t = a + (b - a) * i / 10; P.push(new T.Vector3(cx + r * Math.cos(t), cy + r * Math.sin(t), 0)); } };
    P.push(new T.Vector3(0.012, -0.03, 0));
    arc(0, 0.045, 0.012, 0, PI); arc(0.0035, -0.052, 0.0155, PI, 2 * PI); arc(0.0, 0.056, 0.019, 0, PI); P.push(new T.Vector3(-0.019, -0.02, 0));
    const c = new T.CatmullRomCurve3(P, false, 'centripetal'), g = new T.TubeGeometry(c, 130, 0.0028, 8, false), p = g.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) p[i + 2] = LAYER * 3.4 + p[i + 2] * 0.6;
    return g;
  }
  // a bulldog clip gripping the top of a sheet: a folded steel jaw and a flat handle with a hole standing above the page
  const JAW = { w: 0.2, h: 0.115 };
  function clipOn(L, cx, side) {
    const lay = LAYER * 3.5, top = -H / 2, jaw = flat(JAW.w, JAW.h, 1, 14, 0), p = jaw.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) { const v = p[i + 1] / JAW.h + 0.5, e = Math.min(v, 1 - v) * JAW.h; p[i + 2] = lay + (e < 0.012 ? 0.002 * Math.sin(e / 0.012 * PI) : 0) + 0.0005; }
    const [c, x] = sheet2d(8, 128), g = x.createLinearGradient(0, 0, 0, 128);
    [[0, '#8d8f90'], [0.05, '#ffffff'], [0.11, '#8f9192'], [0.15, '#c4c5c4'], [0.5, '#cdcecd'], [0.86, '#bdbebd'], [0.9, '#f8f8f8'], [0.96, '#a7a9a9'], [1, '#6e7071']].forEach(([q, v]) => g.addColorStop(q, v));
    x.fillStyle = g; x.fillRect(0, 0, 8, 128);
    shadeUnder(L, { cx, cz: top + JAW.h / 2 - 0.012, w: JAW.w, h: JAW.h, rot: 0, layer: 2.9 }, side, 0.7);
    stick(L, jaw, new T.MeshStandardMaterial({ map: tex(c), roughness: 0.42, metalness: 0.25, side: T.DoubleSide }), side, cx, top + JAW.h / 2 - 0.012, 0, true);
    const s = new T.Shape(), a = 0.036, b = 0.027, hh = 0.105;
    s.moveTo(-a, 0); s.lineTo(a, 0); s.lineTo(b, hh - b); s.absarc(0, hh - b, b, 0, PI); s.lineTo(-a, 0);
    const hole = new T.Path(); hole.absarc(0, hh - b, 0.0125, 0, PI * 2, true); s.holes.push(hole);
    const hg = new T.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: true, bevelSize: 0.0016, bevelThickness: 0.0016, bevelOffset: -0.0016, bevelSegments: 2, curveSegments: 16 }), hp = hg.attributes.position.array;
    for (let i = 0; i < hp.length; i += 3) { hp[i + 1] = -hp[i + 1]; hp[i + 2] = lay * 0.5 + 0.0036 - hp[i + 2]; }
    stick(L, hg, white, side, cx, top - 0.01, 0, true);
  }
  function stickAll(L, out, side) {
    out.forEach((o, q) => {
      const seed = L.i * 10 + (side > 0 ? 0 : 5) + q;
      if (o.kind === 'sticker') {
        const t = stickerTextures(o), n = LAYER * (0.4 + o.layer);
        const S = stick(L, flat(t.w, t.h, 10, 10, n - LAYER * 0.3), new T.MeshBasicMaterial({ map: t.shade, transparent: true, depthWrite: false, side: T.FrontSide, toneMapped: false }), side, o.cx, o.cz, o.rot); S.quiet = true; S.mesh.receiveShadow = false;
        stick(L, flat(t.w, t.h, 10, 10, n), new T.MeshStandardMaterial({ map: t.map, roughness: 0.32, metalness: 0, envMapIntensity: 0.6, alphaTest: 0.5, alphaToCoverage: true, side: T.DoubleSide }), side, o.cx, o.cz, o.rot);
        return;
      }
      if (o.kind !== 'wire') shadeUnder(L, o, side, o.kind === 'foil' ? 0.45 : 1);
      if (o.kind === 'print') stick(L, printGeometry(o.w, o.h, seed, o.layer), new T.MeshStandardMaterial({ map: printTexture(o, L.i, side), roughness: 0.36, metalness: 0, envMapIntensity: 0.6, side: T.DoubleSide }), side, o.cx, o.cz, o.rot, true);
      else if (o.kind === 'scrap') stick(L, flat(o.w, o.h, 18, 16, LAYER * 0.6), new T.MeshStandardMaterial({ map: scrapTexture(o, seed, single ? L.i : seed), roughness: 0.9, metalness: 0, alphaTest: 0.5, side: T.DoubleSide }), side, o.cx, o.cz, o.rot, true);
      else if (o.kind === 'foil') stick(L, flat(o.w, o.h, 8, 4, LAYER * (0.7 + o.layer)), new T.MeshStandardMaterial({ map: foilTexture(seed), roughness: 0.4, metalness: 0.3, alphaTest: 0.5, side: T.DoubleSide }), side, o.cx, o.cz, o.rot);
      else if (o.kind === 'label') stick(L, printGeometry(o.w, o.h, seed, o.layer), new T.MeshStandardMaterial({ map: labelTexture(o), roughness: 0.8, metalness: 0, side: T.DoubleSide }), side, o.cx, o.cz, o.rot);
      else stick(L, wireGeometry(), steel, side, o.cx, o.cz, o.rot);
    });
  }
  const white = new T.MeshStandardMaterial({ color: dark ? 0xe9e9e8 : 0xc4c6c7, roughness: 0.38, metalness: 0, side: T.DoubleSide });

  // ───────── the binder: brushed metal boards, cloth inside, hinges, rings ─────────
  function plate(w, h, r, t, bevel) {
    const s = new T.Shape(), a = -w / 2, b = -h / 2;
    s.moveTo(a + r, b); s.lineTo(a + w - r, b); s.absarc(a + w - r, b + r, r, -PI / 2, 0); s.lineTo(a + w, b + h - r); s.absarc(a + w - r, b + h - r, r, 0, PI / 2);
    s.lineTo(a + r, b + h); s.absarc(a + r, b + h - r, r, PI / 2, PI); s.lineTo(a, b + r); s.absarc(a + r, b + r, r, PI, PI * 1.5);
    const g = new T.ExtrudeGeometry(s, { depth: t - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 10 });
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    g.rotateX(-PI / 2); g.translate(0, bevel, 0);       // lies flat, its underside at y = 0
    return g;
  }
  function screw(parent, x, y, z, r, turnBy) {
    const cup = new T.Mesh(new T.CylinderGeometry(r * 1.35, r * 1.35, 0.002, 28), new T.MeshStandardMaterial({ color: 0x0c0d0f, metalness: 0.6, roughness: 0.6 }));
    cup.position.set(x, y, z); parent.add(cup);
    const head = new T.Mesh(new T.SphereGeometry(r, 24, 8, 0, PI * 2, 0, PI / 2), steel); head.scale.y = 0.32; head.position.set(x, y + 0.001, z); parent.add(head);
    const slot = new T.Mesh(new T.BoxGeometry(r * 1.5, r * 0.18, r * 0.26), darkMetal); slot.position.set(x, y + r * 0.3, z); slot.rotation.y = turnBy; parent.add(slot);
  }
  const boardMid = CW / 2 - 0.012;
  const front = new T.Group(); book.add(front);
  let frontBox, sheen, inside;
  function buildBoards() {
    const w = Math.round(px * CW), h = Math.round(px * CH), k = px;
    // colour: grey aluminium with hairlines, the title cut into it
    const [c, x] = sheet2d(w, h);
    x.fillStyle = '#626467'; x.fillRect(0, 0, w, h); hairlines(x, w, h, 11, 15000, 0.13);
    // relief and gloss: height in red (bump reads it), roughness in green, metal in blue
    const [d, y] = sheet2d(w, h);
    y.fillStyle = 'rgb(128,108,255)'; y.fillRect(0, 0, w, h); hairlines(y, w, h, 12, 9000, 0.09);
    // a groove along the hinge side and a fine line around the edge
    const gx = w * (HOOK.x - 0.002) / CW;
    [[x, 'rgba(0,0,0,0.6)', 'rgba(255,255,255,0.2)'], [y, 'rgb(40,150,255)', 'rgb(170,80,255)']].forEach(([q, a, b]) => {
      q.fillStyle = a; q.fillRect(gx, 0, k * 0.004, h); q.fillStyle = b; q.fillRect(gx + k * 0.004, 0, k * 0.0016, h);
      q.strokeStyle = a; q.lineWidth = k * 0.0018; q.beginPath(); q.roundRect(k * 0.018, k * 0.018, w - k * 0.036, h - k * 0.036, k * 0.02); q.stroke();
    });
    const orm = tex(d, true);
    // the broad sheen that slides over the metal as it tilts
    const [sc, z] = sheet2d(256, 256), sg = z.createLinearGradient(20, 0, 110, 256);
    [[0, 0.5], [0.22, 0.4], [0.42, 0.2], [0.58, 0.07], [0.74, 0.13], [1, 0.05]].forEach(([q, v]) => { const n = Math.round(v * 255); sg.addColorStop(q, 'rgb(' + n + ',' + n + ',' + n + ')'); });
    z.fillStyle = sg; z.fillRect(0, 0, 256, 256);
    sheen = tile(sc, 0.9, 0.9); sheen.wrapS = sheen.wrapT = T.MirroredRepeatWrapping;
    const metal = new T.MeshPhysicalMaterial({ map: tex(c), metalness: 1, roughness: 0.95, roughnessMap: orm, bumpMap: orm, bumpScale: 1.1, anisotropy: 0.7, anisotropyRotation: PI / 2, emissive: 0xffffff, emissiveIntensity: 0.3, emissiveMap: sheen, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
    const rim = new T.MeshStandardMaterial({ color: 0xa2a2a3, metalness: 1, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
    const geo = plate(CW, CH, 0.03, CT, 0.005);
    frontBox = new T.Mesh(geo, [metal, rim]); frontBox.position.set(boardMid, 0, 0); frontBox.receiveShadow = true; front.add(frontBox);
    // the name plate: sunk a little, held by four screws, the title cut into it
    const PW = 0.69, PH = 0.158, PT = 0.0065, pcx = HOOK.x + 0.075 + PW / 2, pcz = -CH / 2 + 0.215;
    const [nc, n1] = sheet2d(k * PW, k * PH); n1.fillStyle = '#4b4d50'; n1.fillRect(0, 0, nc.width, nc.height); hairlines(n1, nc.width, nc.height, 21, 2200, 0.13);
    n1.strokeStyle = 'rgba(0,0,0,0.4)'; n1.lineWidth = k * 0.002; n1.beginPath(); n1.roundRect(k * 0.007, k * 0.007, nc.width - k * 0.014, nc.height - k * 0.014, k * 0.012); n1.stroke();
    const np = new T.Mesh(plate(PW, PH, 0.016, PT, 0.0022), [new T.MeshStandardMaterial({ map: tex(nc), metalness: 1, roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.16, emissiveMap: sheen }), new T.MeshStandardMaterial({ color: 0x6d6f72, metalness: 1, roughness: 0.35 })]);
    np.position.set(pcx, CT, pcz); np.receiveShadow = true; front.add(np);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => screw(front, pcx + a * (PW / 2 - 0.022), CT + PT, pcz + b * (PH / 2 - 0.022), 0.0062, i * 1.1));
    const [ec, e] = sheet2d(k * PW, k * PH); e.textBaseline = 'alphabetic'; e.textAlign = 'center';
    let big = k * COVER.size; e.font = coverFont(big); track(e, COVER.track * big);
    big *= Math.min(1, (ec.width * 0.84) / e.measureText(title).width); e.font = coverFont(big); track(e, COVER.track * big);
    const mt = e.measureText(title), ty = ec.height / 2 + (mt.actualBoundingBoxAscent - mt.actualBoundingBoxDescent) / 2, tx = ec.width / 2 + COVER.track * big / 2;
    e.fillStyle = 'rgba(255,255,255,0.34)'; e.fillText(title, tx + k * 0.0012, ty + k * 0.0026); e.fillStyle = '#0c0d0e'; e.fillText(title, tx, ty);
    const cutText = new T.Mesh(new T.PlaneGeometry(PW, PH), new T.MeshStandardMaterial({ map: tex(ec), transparent: true, depthWrite: false, roughness: 0.9, envMapIntensity: 0.25, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    cutText.rotation.x = -PI / 2; cutText.position.set(pcx, CT + PT + 0.0005, pcz); cutText.receiveShadow = true; front.add(cutText);
    // the back board is the same plate turned over; what is put on it stands on its outer face
    const rear = new T.Group(); rear.rotation.x = PI; book.add(rear);
    const back = new T.Mesh(geo, [metal, rim]); back.position.set(boardMid, 0, 0); back.receiveShadow = back.castShadow = true; rear.add(back);
    // a dark lining on the inside of both boards
    const lining = new T.MeshStandardMaterial({ color: 0x4b4e52, roughness: 0.8, metalness: 0.2, bumpMap: tile(paperGrain, 7, 9), bumpScale: 0.6 });
    const lg = plate(CW - 0.02, CH - 0.02, 0.02, 0.0016, 0.0005);
    const li = new T.Mesh(lg, lining); li.rotation.x = PI; li.position.set(boardMid + 0.006, 0.0004, 0); li.receiveShadow = true; front.add(li);
    const lb = new T.Mesh(lg, lining); lb.position.set(boardMid + 0.006, -0.0004, 0); lb.receiveShadow = true; book.add(lb);
    // hardware on the cover: a screw at each corner, two hinges at the spine
    [[0.045, -1], [0.045, 1], [CW - 0.07, -1], [CW - 0.07, 1]].forEach(([a, s], i) => [front, rear].forEach((g) => screw(g, a, CT, s * (CH / 2 - 0.048), 0.0095, 0.5 + i * 1.3)));
    const dot = new T.MeshStandardMaterial({ color: 0x3a3b3d, metalness: 0.8, roughness: 0.5 });
    [front, rear].forEach((side) => [HOOK.z, -HOOK.z].forEach((z) => {
      const pm = new T.Mesh(plate(0.078, 0.128, 0.004, 0.005, 0.0012), satin); pm.position.set(0.016, CT, z); pm.castShadow = pm.receiveShadow = true; side.add(pm);
      [[0.012, -0.04], [0.04, -0.04], [0.012, 0.04], [0.04, 0.04]].forEach(([a, b]) => { const d0 = new T.Mesh(new T.CylinderGeometry(0.0075, 0.0075, 0.001, 20), dot); d0.position.set(a, CT + 0.0052, z + b); side.add(d0); });
      const b = new T.Mesh(new T.CylinderGeometry(0.0085, 0.0085, 0.128, 20), satin); b.rotation.x = PI / 2; b.position.set(-0.026, CT - 0.004, z); b.castShadow = true; side.add(b);
    }));
    // an elastic cord from the upper ring to a catch at the far edge
    const catchZ = 0.045, cz1 = new T.Mesh(plate(0.042, 0.135, 0.004, 0.005, 0.0012), satin); cz1.position.set(CW - 0.03, CT, catchZ); cz1.receiveShadow = true; front.add(cz1);
    [-0.047, 0.047].forEach((b) => { const d0 = new T.Mesh(new T.CylinderGeometry(0.0062, 0.0062, 0.001, 20), dot); d0.position.set(CW - 0.034, CT + 0.0052, catchZ + b); front.add(d0); });
    const cordAt = (t) => new T.Vector3(lerp(HOOK.x + 0.012, CW - 0.018, t), CT + 0.011 + 0.012 * Math.pow(1 - t, 4), lerp(HOOK.z + 0.004, catchZ, t) - 0.036 * Math.sin(PI * t));
    const cord = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => cordAt(i / 11))), 60, 0.0042, 10, false), new T.MeshStandardMaterial({ color: 0xb9bbbd, roughness: 0.6, metalness: 0.1 })); cord.castShadow = true; front.add(cord);
    const crimpA = cordAt(0.09), crimpB = cordAt(0.13), crimp = new T.Mesh(new T.CylinderGeometry(0.0068, 0.0068, crimpA.distanceTo(crimpB), 16), satin);
    crimp.position.copy(crimpA).lerp(crimpB, 0.5); crimp.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), crimpB.clone().sub(crimpA).normalize()); crimp.castShadow = true; front.add(crimp);
    // the spine plate, the rings standing on it
    const sp = new T.Mesh(plate(0.1, CH, 0.012, 0.012, 0.004), new T.MeshStandardMaterial({ color: 0x3b3e42, metalness: 0.7, roughness: 0.5 })); sp.position.set(0, -0.0125, 0); sp.receiveShadow = true; book.add(sp);
    const rg = new T.TorusGeometry(RR, 0.0062, 14, 40, PI);
    RINGS.forEach((f) => {
      const r = new T.Mesh(rg, steel); r.position.set(0, 0.012, f * H); r.castShadow = true; book.add(r);
      const j = new T.Mesh(new T.CylinderGeometry(0.0078, 0.0078, 0.004, 16), steel); j.rotation.z = PI / 2; j.position.set(0, 0.012 + RR, f * H); book.add(j);
    });
    // three rings standing through slots in the cover, on the groove; the upper one carries the keyring
    const slot = new T.MeshStandardMaterial({ color: 0x060606, roughness: 0.9 }), arc = new T.TorusGeometry(0.034, 0.0062, 14, 36, PI);
    [HOOK.z, 0, -HOOK.z].forEach((z) => {
      const h = new T.Mesh(plate(0.098, 0.03, 0.0148, 0.0016, 0.0004), slot); h.position.set(HOOK.x, CT, z); h.receiveShadow = true; front.add(h);
      const a = new T.Mesh(arc, steel); a.position.set(HOOK.x, CT - 0.004, z); a.castShadow = true; front.add(a);
    });
  }

  // ───────── the soft dark patch the book leaves on the table ─────────
  const patches = [1, -1].map((side) => {
    const [c, x] = sheet2d(256, 320); x.filter = 'blur(16px)'; x.fillStyle = '#000'; x.fillRect(60, 60, 136, 200);
    const t = new T.CanvasTexture(c);
    const m = new T.Mesh(new T.PlaneGeometry(CW * 1.78, CH * 1.5), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
    m.rotation.x = -PI / 2; m.position.set(side * CW / 2 + 0.03, TABLE - 0.002, 0.045); m.renderOrder = -1; scene.add(m);
    return m;
  });
  const DEEP = dark ? 0.85 : 0.42;

  // ───────── the keyring: a chain, a split ring and an acrylic charm and a small bell, each free to swing and turn ─────────
  // Points joined by lengths (Verlet). Down is down the page and slightly
  // into the cover, which they lie against and are carried round by when it opens.
  const closedY = Math.max(stackTop, 0.012 + RR + 0.008) + 0.004;
  const key = (() => {
    const g = new T.Group(); scene.add(g);
    const LINKS = 3, PITCH = 0.0255, SR = 0.031;
    const pts = [], sticks = [];
    let artMat = null, shine = null;
    const point = (x, y, z, m) => { const p = { x, y, z, px: x, py: y, pz: z, w: m ? 1 / m : 0 }; pts.push(p); return p; };
    const join = (a, b, l) => { sticks.push({ a, b, l: l == null ? Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) : l }); };
    const x0 = HOOK.x, z0 = HOOK.z + 0.004, y0 = closedY + CT + 0.024, low = new T.Vector3(), out = new T.Vector3();
    const chain = [point(x0, y0, z0, 0)];
    for (let i = 1; i <= LINKS; i++) { chain.push(point(x0, y0, z0 + i * PITCH, 0.5)); join(chain[i - 1], chain[i], PITCH); }
    const hub = point(x0, y0, z0 + LINKS * PITCH + SR, 0.8); join(chain[LINKS], hub, SR);
    // the oval links, every other one turned a quarter
    const oval = new T.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => { const a = i / 24 * PI * 2, s = Math.sin(a); return new T.Vector3(Math.cos(a) * 0.0088, Math.sign(s) * 0.0075 + s * 0.0088, 0); }), true);
    const links = new T.InstancedMesh(new T.TubeGeometry(oval, 40, 0.003, 10, true), steel, LINKS); links.castShadow = true; links.frustumCulled = false; g.add(links);
    // the split ring: two turns of flat wire
    const coil = new T.CatmullRomCurve3(Array.from({ length: 65 }, (_, i) => { const a = i / 64 * PI * 4; return new T.Vector3(Math.cos(a) * SR, Math.sin(a) * SR, (i / 64 - 0.5) * 0.0062); }));
    const ring = new T.Mesh(new T.TubeGeometry(coil, 160, 0.0032, 10, false), steel); ring.castShadow = true; g.add(ring);

    const charm = (at, len, r, mass, build) => {
      const c = { at, len, r, spin: [0, 0], node: new T.Group(), hang: null, tip: null };
      c.hang = point(x0 + Math.sin(at) * SR, y0 + 0.004, hub.z + Math.cos(at) * SR, 0.25); join(hub, c.hang, SR);
      c.tip = point(c.hang.x, y0 + 0.004, c.hang.z + len, mass); join(c.hang, c.tip, len);
      const loop = new T.Mesh(new T.TorusGeometry(0.0105, 0.0022, 10, 28), steel); loop.rotation.y = PI / 2; loop.position.y = -0.006; c.node.add(loop);
      build(c.node); c.node.traverse((o) => { if (o.isMesh) o.castShadow = !o.userData.clear; }); g.add(c.node); return c;
    };
    // reflections add light and leave the canvas as see-through as it was
    const LIGHT = { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };
    const add = (n, geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); n.add(m); return m; };
    const charms = [
      // the acrylic charm: a picture printed inside clear acrylic, cut a little outside its outline
      charm(0, 0.13, 0.05, 2.2, (n) => {
        const k = CHARM.size, t = CHARM.thick, hang = -0.0155, pts2 = [];
        for (let i = 0; i < CHARM.outline.length; i += 2) pts2.push(new T.Vector2(CHARM.outline[i] * k, CHARM.outline[i + 1] * k));
        const sh = new T.Shape(); sh.moveTo(pts2[0].x, pts2[0].y); sh.splineThru(pts2.slice(1).concat(pts2[0]));
        const hole = new T.Path(); hole.absarc(0, 0, CHARM.hole * k, 0, PI * 2, true); sh.holes.push(hole);
        const g2 = new T.ExtrudeGeometry(sh, { depth: t - 0.003, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelOffset: -0.0015, bevelSegments: 3, curveSegments: 3 });
        g2.translate(0, 0, -t / 2 + 0.0015);
        const clear = (o) => new T.MeshPhysicalMaterial(Object.assign({ transparent: true, depthWrite: false, metalness: 0, roughness: 0.42, specularIntensity: 0.22 }, o));
        const body = add(n, g2, [clear({ color: 0xdfeaf5, opacity: dark ? 0.2 : 0.26, specularIntensity: 0 }), clear({ color: dark ? 0xe9f3ff : 0x9db4ca, opacity: dark ? 0.62 : 0.55, side: T.DoubleSide, specularIntensity: 1, envMapIntensity: 1.7 })], 0, hang, 0);
        const [gc, gx] = sheet2d(128, 128), gg = gx.createLinearGradient(0, 20, 128, 108);
        [[0, 0], [0.36, 0], [0.42, 0.5], [0.52, 0.5], [0.56, 0], [0.61, 0], [0.63, 0.35], [0.66, 0.35], [0.68, 0], [1, 0]].forEach(([q, v]) => gg.addColorStop(q, 'rgb(' + [v, v, v].map((a) => Math.round(a * 255)).join() + ')'));
        gx.fillStyle = gg; gx.fillRect(0, 0, 128, 128); shine = tile(gc, 2.6, 2.6);
        const glare = clear({ color: 0x000000, ...LIGHT, envMapIntensity: dark ? 1.1 : 0.6, emissive: 0xffffff, emissiveMap: shine, emissiveIntensity: 0.1 });
        const gloss = add(n, g2, [glare, clear({ color: 0x000000, ...LIGHT })], 0, hang, 0);
        body.renderOrder = 2; gloss.renderOrder = 3; body.userData.clear = gloss.userData.clear = true;
        const [l, tp, rt, bt] = CHARM.art, art = new T.PlaneGeometry((rt - l) * k, (tp - bt) * k);
        artMat = new T.MeshStandardMaterial({ roughness: 0.5, metalness: 0, side: T.DoubleSide, alphaTest: 0.4, alphaToCoverage: true });
        add(n, art, artMat, (l + rt) / 2 * k, hang + (tp + bt) / 2 * k, 0);
      }),
      // a small bell
      charm(-1.25, 0.034, 0.019, 0.7, (inner) => {
        const n = new T.Group(); n.scale.setScalar(0.6); inner.add(n);
        const pr = [[0.0001, 0.032], [0.006, 0.0315], [0.013, 0.029], [0.02, 0.0235], [0.0255, 0.0145], [0.0283, 0.005], [0.0288, 0.0022], [0.0308, 0.0016], [0.0308, -0.0016], [0.0288, -0.0022], [0.0283, -0.005], [0.0255, -0.0145], [0.02, -0.0235], [0.013, -0.029], [0.006, -0.0315], [0.0001, -0.032]];
        add(n, new T.LatheGeometry(pr.map(([a, b]) => new T.Vector2(a, b)).reverse(), 48), steel, 0, -0.05, 0);
        const ink = new T.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.8, metalness: 0.2 });
        [0, PI / 2].forEach((a) => { const s = add(n, new T.TorusGeometry(0.0302, 0.0021, 8, 40, PI * 0.8), ink, 0, -0.05, 0); s.rotation.set(0, a, PI * 1.1); });
        [0, 1, 2, 3].forEach((i) => add(n, new T.SphereGeometry(0.0046, 14, 10), ink, Math.cos(i * PI / 2) * 0.0262, -0.05 - 0.0142, Math.sin(i * PI / 2) * 0.0262));
        add(n, new T.CylinderGeometry(0.0036, 0.005, 0.006, 16), steel, 0, -0.0165, 0);
      })
    ];
    // with the cover laid open the keyring is behind it
    const hidden = () => cover.still && cover.th[0] > 3 && !(orb.on || turnedOff() > 0.01);
    const G = 7.5, down = [0, -0.3 * G, G];
    const lift = new Map(pts.map((p) => [p, 0.011]));      // how far each stays off the metal
    lift.set(charms[1].tip, 0.021);
    let held = null, live = 1;
    const at = new T.Vector3();
    function step(dt) {
      if (hidden()) { live = 0; return; }
      const root0 = pts[0]; at.set(x0, CT + 0.024, z0); front.localToWorld(at);
      low.set(0, CT, 0); front.localToWorld(low); out.set(0, 1, 0).transformDirection(front.matrixWorld);
      // a charm that turns edge-on stands off the metal by its own width
      const wide = Math.abs(Math.sin(charms[0].spin[0])) * 0.1; lift.set(charms[0].tip, 0.013 + wide); lift.set(charms[0].hang, 0.013 + wide * 0.5);
      root0.px = root0.x = at.x; root0.py = root0.y = at.y; root0.pz = root0.z = at.z;
      const keep = Math.exp(-1.05 * dt);
      let e = 0;
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i], vx = (p.x - p.px) * keep, vy = (p.y - p.py) * keep, vz = (p.z - p.pz) * keep;
        p.px = p.x; p.py = p.y; p.pz = p.z;
        p.x += vx + (down[0] + swing) * dt * dt; p.y += vy + down[1] * dt * dt; p.z += vz + down[2] * dt * dt;
        e = Math.max(e, (vx * vx + vy * vy + vz * vz) / (dt * dt));
      }
      if (held) { const p = held.p, k = 1 - Math.exp(-38 * dt); p.x += (held.x - p.x) * k; p.y += (closedY + CT + 0.05 - p.y) * k; p.z += (held.z - p.z) * k; }
      for (let n = 0; n < 10; n++) {
        for (const s of sticks) {
          const a = s.a, b = s.b, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1e-6, w = a.w + b.w, k = (l - s.l) / l / w;
          a.x += dx * k * a.w; a.y += dy * k * a.w; a.z += dz * k * a.w; b.x -= dx * k * b.w; b.y -= dy * k * b.w; b.z -= dz * k * b.w;
        }
        // the charms keep their places on the ring loosely, and cannot pass through one another
        for (let i = 0; i < charms.length; i++) for (let j = i + 1; j < charms.length; j++) {
          aside(charms[j].hang, charms[i].hang, 0.044); near(charms[i].tip, charms[j].tip, charms[i].r + charms[j].r, charms[i], charms[j], n);
        }
        for (let i = 1; i < pts.length; i++) {
          const p = pts[i], d = (p.x - low.x) * out.x + (p.y - low.y) * out.y + (p.z - low.z) * out.z - lift.get(p);
          if (d < 0) { p.x -= out.x * d; p.y -= out.y * d; p.z -= out.z * d; }
        }
      }
      charms.forEach((c, i) => {
        // each turns on its own loop: carried round by the swing, and wound back
        const vx = (c.tip.x - c.tip.px) / dt; c.spin[1] += (vx * (i % 2 ? -9 : 13) - c.spin[0] * 46 - c.spin[1] * 2.4) * dt; c.spin[0] += c.spin[1] * dt;
        e = Math.max(e, c.spin[1] * c.spin[1] * 0.0004);
      });
      live = held ? 1 : e;
    }
    // the bell's loop keeps to the side of the ring, clear of the charm's
    function aside(p, q, l) { const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 1e-6; if (d >= l) return; const k = (l - d) / d / (p.w + q.w); p.x += dx * k * p.w; p.z += dz * k * p.w; q.x -= dx * k * q.w; q.z -= dz * k * q.w; }
    function near(a, b, l, ca, cb, n) {
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6;
      if (d >= l) return;
      const k = (l - d) / d * 0.5; a.x -= dx * k; a.y -= dy * k * 0.4; a.z -= dz * k; b.x += dx * k; b.y += dy * k * 0.4; b.z += dz * k;
      if (ca && n === 0) { const hit = (l - d) * 260; ca.spin[1] -= hit; cb.spin[1] += hit; }     // a knock sets them turning
    }
    const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), M = new T.Matrix4(), P = new T.Vector3(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1);
    // a frame hanging from a to b, facing up as far as it can, turned by an angle about its own length
    function frameOf(a, b, turnBy) {
      Y.set(a.x - b.x, a.y - b.y, a.z - b.z).normalize(); X.crossVectors(Y, out).normalize(); Z.crossVectors(X, Y);
      const c = Math.cos(turnBy), s = Math.sin(turnBy), x = X.clone().multiplyScalar(c).addScaledVector(Z, s); Z.multiplyScalar(c).addScaledVector(X, -s); X.copy(x);
      M.makeBasis(X, Y, Z); return q.setFromRotationMatrix(M);
    }
    function pose() {
      g.visible = !hidden();
      if (!g.visible) return;
      for (let i = 0; i < LINKS; i++) {
        const a = chain[i], b = chain[i + 1]; frameOf(a, b, i % 2 ? 1.25 : 0.32); P.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
        links.setMatrixAt(i, M.compose(P, q, one));
      }
      links.instanceMatrix.needsUpdate = true;
      ring.quaternion.copy(frameOf(chain[LINKS], hub, 0.35)); ring.position.set(hub.x, hub.y, hub.z);
      charms.forEach((c, i) => { c.node.quaternion.copy(frameOf(c.hang, c.tip, c.spin[0] + i * 0.5)); c.node.position.set(c.hang.x, c.hang.y, c.hang.z); });
      slide();
    }
    // the glare on the acrylic slides as it swings and turns
    function slide() { const c = charms[0]; shine.offset.set(0.1 + (c.tip.x - c.hang.x) * 3 + c.spin[0] * 0.6, 0.55); }
    // what lies under the pointer, if anything: a charm, or the ring
    function find(p, reach) {
      let best = null, d = reach;
      charms.map((c) => c.tip).concat(hub).forEach((q) => { const l = Math.hypot(p.x - q.x, p.z - q.z); if (l < d) { d = l; best = q; } });
      return best;
    }
    function push(p, vx, vz) { p.px -= vx; p.pz -= vz; live = 1; }
    function knock(k) { charms.forEach((c, i) => { push(c.tip, k * (0.6 + i * 0.35) * 0.0045, -Math.abs(k) * 0.0022); c.spin[1] += k * (i % 2 ? -5 : 6); }); push(hub, k * 0.002, 0); }
    // carried along when the book is turned in the hand
    let swing = 0;
    function sway(a) { if (!orb.on || hidden()) return; swing = clamp(-a * 0.016, -3, 3); if (Math.abs(swing) > 0.05) live = Math.max(live, 0.01); }
    const paint = (im) => { if (im) { artMat.map = artMat.emissiveMap = tex(im); artMat.emissive.set(0xffffff); artMat.emissiveIntensity = 0.06; artMat.needsUpdate = true; } };
    return { paint, sway, step, pose, find, push, knock, hold: (h) => { held = h; if (h) live = 1; }, held: () => held, busy: () => live > 0.00006, wake: () => { live = 1; } };
  })();

  // ───────── leaves ─────────
  // turned: how many leaves (the cover counts as the first) lie on the left. A leaf let go runs to its goal on a slow
  // spring (ph); the spine end and the edge follow it on quick ones, the edge first on the way up and last on the way down.
  let turned = 0;
  const cover = { i: 0, goal: 0, ph: [0, 0], th: [0, 0], te: [0, 0], still: true };
  const leaves = [cover], sheets = [];
  const tilt = { x: [0, 0], z: [0, 0], gx: 0, gz: 0 };     // the whole book gives a little under the hand
  function placeCover() {
    const th = clamp(cover.th[0], 0, PI), f = (1 - Math.cos(th)) / 2;
    front.position.set(0, closedY * (1 - f) + Math.sin(th) * 0.02, 0);
    front.rotation.z = th;
    if (sheen) sheen.offset.set(0.04 + th * 0.3 + tilt.z[0] * 1.8, 0.06 + th * 0.25 + tilt.x[0] * 1.8);
    if (frontBox) frontBox.castShadow = th > 0.01 && th < PI - 0.01;
    patches[0].material.opacity = DEEP; patches[1].material.opacity = DEEP * smooth(th / PI * 1.7 - 0.7);
  }
  // what is covered by other sheets need not be drawn: only the clips and tabs that stick out show from below
  function show() {
    const flying = leaves.filter((l) => l.i && !l.still).map((l) => l.i);
    const lo = Math.min(turned, ...flying), hi = Math.max(turned + 1, ...flying.map((i) => i + 1));
    const closed = cover.still && turned === 0;
    if (inside) inside.visible = !(leaves[1].still && turned > 1) && !closed;
    sheets.forEach((s) => {
      const near = !closed && s.i >= lo - 1 && s.i <= hi;
      s.on.forEach((o) => { if (!o.over) o.mesh.visible = near; });
      s.meshes.forEach((m) => { m.castShadow = !s.still; }); s.on.forEach((o) => { o.mesh.castShadow = !o.quiet && !s.still; });
    });
  }

  function stepLeaf(L, dt) {
    if (L.fan) {
      const [a, b] = L.fan, v = L.th[1]; spring(L.th, a, L.i ? 6.2 : 5.2, dt); spring(L.te, b, L.i ? 5.4 : 5.2, dt);
      L.rest = Math.abs(L.th[0] - a) + Math.abs(L.te[0] - b) + Math.abs(L.th[1]) + Math.abs(L.te[1]) < 0.0015;
      if (!L.rest) L.dirty = true;
      return (L.th[1] - v) * 0.3;
    }
    if (L.still) return 0;
    let tth, tte, k;
    if (L.drag != null) {
      const a = L.drag;
      if (L.i === 0) { tth = tte = a; k = 15; } else { tte = a; tth = a - 0.8 * Math.sin(a) * (1 - 0.35 * a / PI); k = 20; }
      L.ph[0] = (L.th[0] + L.te[0]) / 2; L.ph[1] = (L.th[1] + L.te[1]) / 2;
    } else {
      if (L.wait > 0) { L.wait -= dt; return 0; }
      // the pull builds up rather than starting at once
      L.pull = lerp(L.goal, L.pull, Math.exp(-(L.i ? 9 : 6.5) * dt));
      spring(L.ph, L.pull, L.i ? 7.4 : 5.2, dt);
      const a = clamp(L.ph[0], 0, PI), dir = L.goal > PI / 2 ? 1 : -1;
      if (L.i === 0) { tth = tte = a; k = 18; }
      else { const s2 = Math.sin(2 * a) * dir * 0.62; tte = a + s2; tth = a - s2 * 0.72; k = 17; }
    }
    const v0 = L.th[1] + L.te[1];
    spring(L.th, tth, k, dt); spring(L.te, tte, k * 0.9, dt);
    if (L.drag == null) {
      const off = Math.max(Math.abs(L.th[0] - L.goal), Math.abs(L.te[0] - L.goal)), sp = Math.max(Math.abs(L.th[1]), Math.abs(L.te[1]));
      // it lands: the binder feels it, and so does the keyring
      if (!L.landed && off < 0.06) { L.landed = true; const w = L.i ? 0.32 : 1; tilt.z[1] += (L.goal > 1 ? 1 : -1) * 0.05 * w; tilt.x[1] += 0.03 * w; key.knock((L.goal > 1 ? -1 : 1) * w); }
      if (off < 0.0012 && sp < 0.01) { L.th = [L.goal, 0]; L.te = [L.goal, 0]; L.ph = [L.goal, 0]; L.still = true; L.dirty = true; }
    }
    L.dirty = true;
    return (L.th[1] + L.te[1] - v0);
  }
  // Held open to be looked at from every side: the sheets stand up from the rings one behind another, each bowed outwards by
  // its own weight, the two at the place it was opened to nearest the middle.
  function fan(on) {
    if (!on) { leaves.forEach((L) => { if (L.fan) { L.fan = null; const g = L.i < turned ? PI : 0; L.still = false; L.goal = g; L.ph = [(L.th[0] + L.te[0]) / 2, 0]; L.pull = L.ph[0]; L.drag = null; L.wait = 0; L.landed = true; if (reduced) go(L.i, g); } }); wake(); return; }
    const n = leaves.length;
    leaves.forEach((L) => {
      const right = L.i >= turned, k = right ? L.i - turned : turned - 1 - L.i, m = right ? n - turned : turned - 1;
      let a = 0, b = 0;
      if (L.i) {
        // from the middle outwards, flatter and flatter
        const t = (k + 0.55) / (m + 0.35), up = 1.32 * Math.pow(1 - t, 0.85) + 0.16, bow = 0.62 * Math.sin(Math.min(1, up / 1.1) * PI / 2);
        a = up + bow * 0.42; b = Math.max(0.05 + 0.03 * (m - k), up - bow * 0.8);
      }
      L.fan = right ? [a, b] : [PI - a, PI - b]; L.still = false; L.rest = false; L.drag = null; L.goal = right ? 0 : PI;
      if (reduced) { L.th = [L.fan[0], 0]; L.te = [L.fan[1], 0]; L.dirty = true; }
    });
    wake();
  }
  function go(i, goal, delay) {
    const L = leaves[i];
    if (orb.on) return;
    if (L.still && Math.abs(L.th[0] - goal) < 0.001) return;
    L.goal = goal; L.pull = L.still ? L.ph[0] : lerp(L.ph[0], goal, 0.35); L.drag = null; L.still = false; L.landed = false; L.wait = delay || 0;
    if (reduced) { L.th = [goal, 0]; L.te = [goal, 0]; L.ph = [goal, 0]; L.still = true; L.dirty = true; }
    wake();
  }

  // ───────── camera ─────────
  let view = { w: 1, h: 1 };
  const padT = () => (view.h < 520 ? 52 : 84), PAD_B = 62;     // the title and the hint above
    const cam = { x: [0, 0], z: [0, 0], d: [0, 0], set: false };
  // On the closed book the camera looks at the cover, on the open one at the whole spread, or, bound one page to a sheet, at
  // the right-hand page, which is just where the cover was.
  // Looked at from any side: orb.a is how far round (about the length of the page), orb.b how far up or down. The light goes
  // round with the reader, as if the book were turned in the hand, and the table is left out while it is off its face.
  const orb = { on: false, a: [0, 0], b: [0, 0], ga: 0, gb: 0, back: true, far: [0, 0] };
  const SUN = sun.position.clone(), qo = new T.Quaternion(), qa = new T.Quaternion(), qb = new T.Quaternion(), AX = new T.Vector3(1, 0, 0), AZ = new T.Vector3(0, 0, 1);
  const turnedOff = () => Math.abs(orb.a[0]) + Math.abs(orb.b[0]);
  function stepOrb(dt) {
    const k = orb.back ? 5 : 13, va = orb.a[1];
    spring(orb.a, orb.ga, k, dt); spring(orb.b, orb.gb, k, dt); spring(orb.far, orb.on ? 1 : 0, 5, dt);
    key.sway((orb.a[1] - va) / dt);
    if (orb.back && Math.abs(orb.a[0]) + Math.abs(orb.b[0]) + Math.abs(orb.a[1]) + Math.abs(orb.b[1]) < 0.0006) orb.a = [0, 0], orb.b = [0, 0];
    return Math.abs(orb.a[0] - orb.ga) + Math.abs(orb.b[0] - orb.gb) + Math.abs(orb.a[1]) + Math.abs(orb.b[1]) + Math.abs(orb.far[1]) > 0.0006;
  }
  // back to the front, the short way round
  function face() { const full = 2 * PI, n = Math.round(orb.a[0] / full) * full; orb.a[0] -= n; orb.ga = orb.gb = 0; orb.back = true; wake(); }
  function spin(on) {
    if (orb.on === on) return;
    if (on) {
      dragging = null; key.hold(null);
      // shut, or open at an end, it is opened near the middle for the while
      orb.was = turned; const mid = 1 + Math.ceil(nSheets / 2);
      if (nSheets > 1) { if (turned < 2) turned = mid; else if (turned >= leaves.length) turned = leaves.length - 1; }
      orb.on = true; fan(true); orb.back = true; orb.ga = -0.36; orb.gb = 0.34;
    } else {
      orb.on = false; if (orb.was < 2) turned = orb.was; fan(false); face();
    }
    box.classList.toggle('spin', on); spinB.setAttribute('aria-pressed', on ? 'true' : 'false'); turnB.setAttribute('aria-pressed', on ? 'false' : 'true');
    say(); wake();
  }
  function camGoal() {
    camera.fov = lerp(13, 24, orb.far[0]);        // closer, so what stands up comes forward
    const vh = 2 * Math.tan(13 * PI / 360), aspect = view.w / view.h, use = (view.h - padT() - PAD_B) / view.h;
    const deep = (CH + 0.2) * Math.sin(EL) + 0.05, e = smooth(cover.th[0] / PI);
    const dist = (span) => Math.max(span / (vh * aspect * (aspect < 0.85 ? 0.955 : 0.9)), deep / (vh * use * 0.965));
    // from the spine to the tabs at the far edge
    const l = 0.075, r = GUT + SW + 0.02, one = dist(l + r + 0.03), mid = (r - l) / 2;
    const c = { x: single ? mid : CW / 2 + 0.012, d: one };
    const o = single && !orb.on ? { x: mid, d: one } : { x: 0, d: dist((2 * r + 0.06) * (orb.on && aspect < 0.85 ? 0.88 : 1)) };
    return { x: lerp(c.x, o.x, e), z: 0.012, d: lerp(c.d, o.d, e) };
  }
  function stepCam(dt) {
    const g = camGoal();
    if (!cam.set || reduced) { cam.x = [g.x, 0]; cam.z = [g.z, 0]; cam.d = [g.d, 0]; cam.set = true; return false; }
    spring(cam.x, g.x, 5.2, dt); spring(cam.z, g.z, 5.2, dt); spring(cam.d, g.d, 5.2, dt);
    return Math.abs(cam.x[0] - g.x) + Math.abs(cam.d[0] - g.d) + Math.abs(cam.x[1]) + Math.abs(cam.d[1]) > 0.0012;
  }
  function placeCam() {
    const d = cam.d[0] * Math.tan(13 * PI / 360) / Math.tan(camera.fov * PI / 360);      // the size on screen holds while the lens changes
    qo.multiplyQuaternions(qa.setFromAxisAngle(AZ, orb.a[0]), qb.setFromAxisAngle(AX, orb.b[0]));
    const mid = orb.far[0] * 0.3, D = d * (1 + 0.1 * orb.far[0]);
    camera.position.set(0, D * Math.sin(EL), D * Math.cos(EL)).applyQuaternion(qo); camera.position.x += cam.x[0]; camera.position.y += mid; camera.position.z += cam.z[0];
    camera.up.set(0, 0, -1).applyQuaternion(qo);
    camera.lookAt(cam.x[0], mid, cam.z[0]);
    camera.near = D * 0.5; camera.far = D * 1.6; camera.updateProjectionMatrix();
    sun.position.copy(SUN).applyQuaternion(qo); scene.environmentRotation.setFromQuaternion(qo);
    const off = 1 - smooth(turnedOff() * 3.2); scene.environmentIntensity = ENV * (1.7 - 0.7 * off); ground.material.opacity = GROUND * off; ground.visible = off > 0.01;
    patches.forEach((m) => { m.material.opacity *= off; m.visible = off > 0.01; });
  }
  function resize() {
    const r = stage.getBoundingClientRect();
    view = { w: Math.max(1, r.width), h: Math.max(1, r.height) };
    renderer.setSize(view.w, view.h, false);
    camera.aspect = view.w / view.h;
    camera.setViewOffset(view.w, view.h, 0, -(padT() - PAD_B) / 2, view.w, view.h);
    cam.set = false; wake();
    clearTimeout(turnedScreen);
    if (ready && onePage() !== single) turnedScreen = setTimeout(rebind, 260);
  }
  // the screen was turned: bind the book the other way and open it at the page that was being read
  let turnedScreen = 0;
  function rebind() {
    if (closed || onePage() === single) return;
    const i = (turned - 1) * 2 - (single ? 0 : 1), at = turned === 0 ? -1 : i < 0 ? 0 : (sides[i] || sides[sides.length - 1]).n;      // of a spread, the left-hand page
    close(true);
    openBook(Object.assign({}, opts, { again: { at, stepped, handle } }));
  }

  // ───────── the clock: runs only while something moves ─────────
  let raf = 0, last = 0, ready = false, hello = -1;
  const DT = 1 / 240;
  let left = 0;
  function wake() { if (!raf && ready) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    const lap = last ? now - last : 0;
    const dt = last ? Math.min(0.04, Math.max(0, (now - last) / 1000)) : 1 / 60; last = now;
    left += dt;
    let moving = false, n = 0;
    // once, just after it opens, the cover lifts a little, so it is plain that it moves
    if (hello >= 0) { hello += dt; moving = true; if (hello > 0.95 && !cover.nudged) { cover.nudged = true; if (turned === 0 && !dragging) go(0, 0.42); } if (hello > 1.6) { hello = -1; if (turned === 0 && !dragging) go(0, 0); } }
    while (left >= DT && n++ < 12) {
      left -= DT;
      let kick = 0;
      leaves.forEach((L) => { const a = stepLeaf(L, DT); kick += a * (L.i ? 0.12 : 0.5); if (!L.still && !(L.fan && L.rest)) moving = true; });
      tilt.z[1] += kick * 0.02;
      spring(tilt.x, tilt.gx, 6, DT); spring(tilt.z, tilt.gz, 6, DT);
      placeCover(); book.rotation.set(tilt.x[0], 0, tilt.z[0]); book.updateMatrixWorld();
      if (stepOrb(DT)) moving = true;
      if (stepCam(DT)) moving = true;
      key.step(DT);
    }
    if (Math.abs(tilt.x[1]) + Math.abs(tilt.z[1]) + Math.abs(tilt.x[0] - tilt.gx) + Math.abs(tilt.z[0] - tilt.gz) > 0.0004) moving = true;
    leaves.forEach((L) => { if (L.dirty) { L.dirty = false; if (L.i) shape(L); } });
    placeCover(); show(); placeCam(); key.pose();
    const playing = playClips();
    renderer.render(scene, camera);
    if (lap > 0 && lap < 200 && moving) { slow = lerp(slow, lap, 0.06); if (slow > 27 && ratio > 1) { ratio = Math.max(1, ratio - 0.25); slow = 0; renderer.setPixelRatio(ratio); } }
    if (playing || moving || dragging || key.busy()) wake(); else { last = 0; left = 0; }
  }

  // ───────── turning ─────────
  function say() { hint.textContent = ui(orb.on ? 'book_free' : turned === 0 ? 'book_open' : 'book_turn'); }
  // one page to a sheet, the last one stays: there is nothing to read behind it
  const end = () => leaves.length - (single ? 1 : 0);
  function setTurned(n) {
    turned = clamp(n, 0, end());
    say(); wake();
  }
  function forward() { if (orb.on) { if (turned < leaves.length - 1) { orb.was = ++turned; fan(true); } return; } if (turned < end()) { go(turned, PI); setTurned(turned + 1); } }
  function backward() { if (orb.on) { if (turned > 2) { orb.was = --turned; fan(true); } return; } if (turned > 0) { go(turned - 1, 0); setTurned(turned - 1); } }
  // a tab: turn every leaf between here and there, one shortly after another
  function jump(to) {
    to = clamp(to, 0, end());
    if (to > turned) for (let i = turned, d = 0; i < to; i++, d += 0.11) go(i, PI, d);
    else for (let i = turned - 1, d = 0; i >= to; i--, d += 0.11) go(i, 0, d);
    setTurned(to);
  }

  // ───────── pointer ─────────
  const ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
  function at(ev, y) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); plane.constant = -(y || 0);
    return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : { x: 0, z: 0 };
  }
  // the tabs that show: on the right, those of notes not yet reached; on the left, those already passed
  const tabSheets = [];   // leaf index of the first sheet of each note
  function tabAt(p) {
    if (turned === 0 && !(p.x > CW)) return -1;
    for (let k = 0; k < tabSheets.length; k++) {
      const z0 = -H / 2 + tabTop(k);
      if (p.z < z0 - 0.012 || p.z > z0 + TH + 0.012) continue;
      const x = tabSheets[k] <= turned - 1 ? -p.x : p.x;
      if (x > GUT + W - 0.01 && x < GUT + SW + 0.03) return tabSheets[k];
    }
    return -1;
  }
  // the angle of the edge at which the held point of a leaf comes under the finger
  function angleFor(D, ev) {
    const p = at(ev, D.y), i = D.i;
    if (i === 0) { const c = clamp(p.x / D.s, -1, 1); D.y = Math.sqrt(1 - c * c) * D.s * 0.9; return Math.acos(c); }
    let lo = 0, hi = PI, y = 0;
    for (let n = 0; n < 16; n++) {
      const a = (lo + hi) / 2, th = a - 0.8 * Math.sin(a) * (1 - 0.35 * a / PI);
      let x = GUT * Math.cos(th); y = 0;
      const m = Math.max(4, Math.round(NX * D.s / SW));
      for (let j = 0; j < m; j++) { const q = clamp(th + (a - th) * along[j], 0, PI); x += SW / NX * Math.cos(q); y += SW / NX * Math.sin(q); }
      if (x > p.x) lo = a; else hi = a;
    }
    D.y = y * 0.9;
    return (lo + hi) / 2;
  }
  let dragging = null, over = null;
  const KEYY = closedY + CT + 0.02;        // the height at which the keyring lies on the closed cover
  canvas.addEventListener('pointerdown', (ev) => {
    if (dragging || !ready) return;
    if (orb.on) { dragging = { id: ev.pointerId, orbit: true, sx: ev.clientX, sy: ev.clientY, moved: false }; grab(ev); return; }
    const p = at(ev), base = { id: ev.pointerId, sx: ev.clientX, sy: ev.clientY, moved: false };
    const shut = cover.th[0] < 0.2, k = at(ev, KEYY), charm = shut && key.find(k, ev.pointerType === 'mouse' ? 0.07 : 0.095);
    if (charm) { dragging = Object.assign(base, { charm }); key.hold({ p: charm, x: k.x, z: k.z }); }
    else {
      if (Math.abs(p.z) > CH / 2 + 0.06 || Math.abs(p.x) > GUT + SW + 0.05) return;
      const tab = tabAt(p);
      if (tab >= 0) dragging = Object.assign(base, { tab });
      else {
        const fwd = p.x >= 0 || turned === 0;
        if (!(single && turned) && (fwd ? turned >= end() : turned === 0)) return;
        const i = fwd ? turned : turned - 1;
        dragging = Object.assign(base, { i, fwd, s: clamp(Math.abs(p.x) - (i ? GUT : 0), 0.36, i ? W : CW), y: 0, gz: clamp(p.z, -H / 2, H / 2) });
      }
    }
    grab(ev);
  });
  function grab(ev) { try { canvas.setPointerCapture(ev.pointerId); } catch (e) {} orb.lx = ev.clientX; orb.ly = ev.clientY; orb.t = ev.timeStamp; orb.va = orb.vb = 0; wake(); }
  // the book follows the finger; let go, it runs on a little and settles
  const UP = 1.35;
  function orbit(ev) {
    const k = 2.9 / Math.min(view.w, view.h * 1.1), da = (ev.clientX - orb.lx) * k, db = -(ev.clientY - orb.ly) * k, dt = Math.max(8, ev.timeStamp - orb.t) / 1000, m = Math.exp(-dt * 22);
    orb.back = false; orb.ga += da; orb.gb = clamp(orb.gb + db, -UP, UP);
    orb.va = lerp(da / dt, orb.va, m); orb.vb = lerp(db / dt, orb.vb, m); orb.lx = ev.clientX; orb.ly = ev.clientY; orb.t = ev.timeStamp;
  }
  canvas.addEventListener('pointermove', (ev) => {
    if (!ready) return;
    const D = dragging, p = at(ev);
    if (!D) {
      if (ev.pointerType !== 'mouse' || reduced || orb.on) return;
      // the book leans very slightly towards the pointer, and a charm brushed in passing swings
      const r = canvas.getBoundingClientRect();
      tilt.gz = -((ev.clientX - r.left) / r.width - 0.5) * 0.07; tilt.gx = ((ev.clientY - r.top) / r.height - 0.5) * 0.06;
      const k = at(ev, KEYY);
      if (over && turned === 0) { const c = key.find(k, 0.06); if (c) key.push(c, clamp((k.x - over.x) * 0.05, -0.004, 0.004), clamp((k.z - over.z) * 0.05, -0.004, 0.004)); }
      over = k; canvas.style.cursor = Math.abs(p.z) < CH / 2 ? '' : 'default';
      wake(); return;
    }
    if (ev.pointerId !== D.id) return;
    if (D.charm) { const k = at(ev, KEYY); key.hold({ p: D.charm, x: k.x, z: k.z }); D.moved = true; wake(); return; }
    if (!D.moved && Math.hypot(ev.clientX - D.sx, ev.clientY - D.sy) < 6) return;
    if (D.orbit) { D.moved = true; orbit(ev); wake(); return; }
    // one page to a sheet: the way the finger sets off says which leaf it takes. The one before lies out of sight on the
    // left, so it is drawn in by how far the finger has gone
    if (!D.moved && single && turned && D.tab == null) {
      D.fwd = ev.clientX < D.sx; D.i = D.fwd ? turned : turned - 1; D.none = D.fwd && turned >= end(); D.draw = !D.fwd;
    }
    D.moved = true;
    if (D.tab != null || D.none) return;
    const L = leaves[D.i]; L.still = false; L.wait = 0; L.landed = false; L.drag = D.draw ? PI * (1 - smooth((ev.clientX - D.sx) / (view.w * 0.8))) : angleFor(D, ev);
    if (D.i) L.gz += (D.gz - L.gz) * 0.3;
    wake();
  });
  function release(ev) {
    const D = dragging; if (!D || ev.pointerId !== D.id) return;
    dragging = null;
    try { canvas.releasePointerCapture(ev.pointerId); } catch (e) {}
    if (D.orbit) {
      if (D.moved) { const run = Math.exp(-Math.max(0, ev.timeStamp - orb.t) / 60) * (reduced ? 0 : 0.22); orb.ga += clamp(orb.va, -14, 14) * run; orb.gb = clamp(orb.gb + clamp(orb.vb, -14, 14) * run, -UP, UP); }
      else spin(false);        // a tap: back to the pages
      wake(); return;
    }
    if (D.charm) { key.hold(null); wake(); return; }
    if (D.tab != null) { if (!D.moved) jump(D.tab); return; }
    if (!D.moved) {
      if (single && turned) { const r = canvas.getBoundingClientRect(); if (ev.clientX - r.left > r.width / 2) forward(); else backward(); }
      else if (D.fwd) forward(); else backward();
      return;
    }
    const way = D.sx - ev.clientX;
    if (D.none) return;
    // how it was moving when let go decides where it lands, then how far it was drawn or got
    const L = leaves[D.i], v = (L.th[1] + L.te[1]) / 2, far = Math.abs(way) > view.w * 0.14 && (way > 0) === D.fwd;
    const on = Math.abs(v) > 1.4 ? v > 0 : far ? D.fwd : L.te[0] > PI / 2;
    go(D.i, on ? PI : 0); L.pull = lerp(L.ph[0], L.goal, 0.5);
    if (on && D.fwd) setTurned(D.i + 1); else if (!on && !D.fwd) setTurned(D.i);
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release); canvas.addEventListener('lostpointercapture', release);
  canvas.addEventListener('pointerleave', () => { over = null; if (!dragging) { tilt.gx = tilt.gz = 0; wake(); } });

  function onKey(ev) {
    if (ev.key === 'Escape') close();
    else if (ev.key === 'ArrowRight') forward();
    else if (ev.key === 'ArrowLeft') backward();
  }
  document.addEventListener('keydown', onKey);
  // the Back button closes the book, as it closes a picture opened large
  let stepped = false;
  if (opts.again) stepped = opts.again.stepped; else try { history.pushState({ book: 1 }, ''); stepped = true; } catch (e) {}
  function pop() { stepped = false; close(); }
  window.addEventListener('popstate', pop);
  box.querySelector('.book-x').addEventListener('click', () => close());
  spinB.addEventListener('click', () => { if (ready) spin(true); }); turnB.addEventListener('click', () => { if (ready) spin(false); });
  const ro = new ResizeObserver(resize); ro.observe(stage);

  let closed = false;
  const handle = opts.again ? opts.again.handle : {};
  function close(again) {
    if (closed) return; closed = true; clearTimeout(turnedScreen);
    document.removeEventListener('keydown', onKey); ro.disconnect();
    window.removeEventListener('popstate', pop);
    if (stepped && again !== true) { stepped = false; try { history.back(); } catch (e) {} }
    box.classList.add('out');
    setTimeout(() => {
      ready = false; cancelAnimationFrame(raf);
      clips.forEach((c) => { if (c.el) { c.el.pause(); c.el.removeAttribute('src'); c.el.load(); } });
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { ['map', 'bumpMap', 'roughnessMap', 'emissiveMap'].forEach((k) => { if (x[k]) x[k].dispose(); }); x.dispose(); }); });
      env.dispose(); renderer.dispose(); renderer.forceContextLoss(); box.remove();
      if (again === true) return;
      root.style.overflow = ''; root.style.paddingRight = '';
      if (onClose) onClose();
    }, reduced ? 0 : 280);
  }

  // ───────── build: fonts and pictures first, then the pages ─────────
  const all = [];
  posts.forEach((x) => x.media.forEach((it) => all.push(it)));
  const texts = [title, name].concat(posts.map((x) => [opts.tx(x, 'title'), opts.tx(x, 'place'), opts.tx(x, 'text'), when(x.date)].join(' ')),
    all.map((it) => opts.tx(it, 'place') + opts.tx(it, 'caption'))).join(' ') + '0123456789';
  const fontsReady = document.fonts && document.fonts.load ? Promise.all([680, 650, 620, 500, 400].map((w) => font(w, 40)).concat(titleFont(40), coverFont(40)).map((f) => document.fonts.load(f, texts).catch(() => {}))) : Promise.resolve();
  const charmReady = loadImg(new URL(CHARM.img, import.meta.url).href).then(key.paint);
  const stickersReady = stickers.map((t) => loadImg(src(t.src)).then((im) => { t._img = im; }));
  Promise.all([fontsReady, charmReady].concat(stickersReady, all.map((it) => loadImg(src(it.src || it.poster || '')).then((im) => {
    it._img = im; it._r = im ? im.naturalWidth / im.naturalHeight : 3 / 4;
    it._cap = (opts.tx(it, 'caption') || opts.tx(it, 'place') || '').trim();
  })))).then(() => {
    if (closed) return;
    buildBoards();
    let num = 2;
    // the card inside the cover, drawn like the back of a sheet and fixed to the board
    {
      const d = drawSide({ kind: single ? 'back' : 'inside', k: 0, items: [] }, false, 1, null), geo = sheetGeometry(), was = new Set(book.children);
      const L = { i: nSheets, th: [0, 0], te: [0, 0], gz: 0, jx: 0, jz: 0, on: [], geo };
      const m = new T.Mesh(geo, new T.MeshStandardMaterial({ map: tex(flip(d.cv)), bumpMap: paperBump, bumpScale: 0.5, roughness: 0.88, metalness: 0, side: T.BackSide, alphaTest: 0.5, alphaToCoverage: true })); m.receiveShadow = true; book.add(m);
      stickAll(Object.assign(L, { i: 0 }), d.out, -1); L.i = nSheets; shape(L);
      inside = new T.Group(); inside.position.y = -0.0065; book.children.filter((o) => !was.has(o)).forEach((o) => inside.add(o)); front.add(inside);
    }
    for (let s = 0; s < nSheets; s++) {
      const fs = sides[s * 2], bs = sides[s * 2 + 1], tabK = fs && fs.kind === 'open' && fs.post ? fs.k : null;
      if (tabK != null) tabSheets.push(s + 1);
      const f = drawSide(fs, true, num++, tabK), b = drawSide(bs, false, num++, tabK), geo = sheetGeometry();
      const mat = (cv, side) => new T.MeshStandardMaterial({ map: tex(cv), bumpMap: paperBump, bumpScale: 0.5, roughness: 0.88, metalness: 0, side, alphaTest: 0.5, alphaToCoverage: true });
      const L = { i: s + 1, goal: 0, ph: [0, 0], th: [0, 0], te: [0, 0], gz: H * 0.3, jx: ((s * 7) % 5 - 2) * 0.0016, jz: ((s * 3) % 5 - 2) * 0.0016, still: true, geo, on: [], meshes: [new T.Mesh(geo, mat(f.cv, T.FrontSide)), new T.Mesh(geo, mat(flip(b.cv), T.BackSide))] };
      L.meshes.forEach((m) => { m.receiveShadow = true; book.add(m); });
      stickAll(L, f.out, 1); stickAll(L, b.out, -1);
      // every other sheet has a clip on its top edge, which shows on both of its sides
      if (s % 2 === 1 || nSheets === 1) { const cx = tabK != null ? 0.76 : 0.42; clipOn(L, cx, 1); clipOn(L, W - cx, -1); }
      leaves.push(L); sheets.push(L);
      shape(L);
    }
    ready = true;
    resize();
    // send every picture to the graphics card now, so the first turn of a page does not stutter
    scene.traverse((o) => { const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { if (x.map && renderer.initTexture) renderer.initTexture(x.map); }); });
    if (opts.again) {
      let to = 0; sides.forEach((sd, i) => { if (sd.n <= opts.again.at && (sd.n || i % 2 === 0)) to = single ? (i >> 1) + 1 : ((i + 1) >> 1) + 1; });
      if (opts.again.at === 0) to = 1;
      if (to) jump(to);
    } else if (!reduced) { hello = 0; tilt.x[0] = 0.06; tilt.z[0] = -0.035; key.knock(0.75); }
    box.classList.add('on');
  });
  handle.close = close;
  return handle;
}
