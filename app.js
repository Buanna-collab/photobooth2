/* ============================================================
   Jepret Booth — photobooth online (tanpa server, semua di browser)
   Frame digambar lewat canvas, jadi gampang ditambah di array FRAMES.
   ============================================================ */
(() => {
'use strict';

const S = 2; // skala hasil akhir (2x biar tajam)
const $ = (s, r = document) => r.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UI_FONT = 'Fredoka, system-ui, sans-serif';

/* ---------------- Layout ---------------- */
function grid({ key, name, cols, rows, sw, sh, m, gap, top, bottom }) {
  const W = m * 2 + cols * sw + (cols - 1) * gap;
  const H = top + rows * sh + (rows - 1) * gap + bottom;
  const slots = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) slots.push({ x: m + c * (sw + gap), y: top + r * (sh + gap), w: sw, h: sh });
  return { key, name, W, H, slots, count: slots.length, ar: sw / sh, footerY: top + rows * sh + (rows - 1) * gap + bottom / 2 };
}
const LAYOUTS = {
  strip4: grid({ key: 'strip4', name: 'Strip 4 foto', cols: 1, rows: 4, sw: 500, sh: 375, m: 50, gap: 22, top: 56, bottom: 200 }),
  strip3: grid({ key: 'strip3', name: 'Strip 3 foto', cols: 1, rows: 3, sw: 500, sh: 375, m: 50, gap: 22, top: 56, bottom: 200 }),
  grid4:  grid({ key: 'grid4',  name: 'Grid 2×2',     cols: 2, rows: 2, sw: 430, sh: 430, m: 50, gap: 26, top: 56, bottom: 190 }),
  solo:   grid({ key: 'solo',   name: '1 foto besar', cols: 1, rows: 1, sw: 620, sh: 540, m: 50, gap: 0,  top: 50, bottom: 190 }),
};

/* ---------------- Filter ---------------- */
const FILTERS = {
  normal:  { name: 'Normal',  css: 'none' },
  bw:      { name: 'Hitam putih', css: 'grayscale(1) contrast(1.1)' },
  warm:    { name: 'Hangat',  css: 'sepia(.3) saturate(1.35) brightness(1.05)' },
  vintage: { name: 'Jadul',   css: 'sepia(.55) contrast(.92) brightness(1.05) saturate(.9)' },
  soft:    { name: 'Lembut',  css: 'brightness(1.1) contrast(.9) saturate(1.15)' },
  cool:    { name: 'Dingin',  css: 'hue-rotate(-12deg) saturate(1.1) brightness(1.04)' },
};
const CAN_FILTER = (() => { try { return 'filter' in CanvasRenderingContext2D.prototype; } catch { return false; } })();

/* ---------------- Gambar dasar ---------------- */
function rrPath(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function grad(c, x0, y0, x1, y1, stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; }
function rng(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function heart(c, x, y, s, fill, stroke, rot = 0, lw = 4) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s / 24, s / 24);
  c.beginPath(); c.moveTo(0, 9); c.bezierCurveTo(-20, -4, -11, -17, 0, -6); c.bezierCurveTo(11, -17, 20, -4, 0, 9); c.closePath();
  if (stroke) { c.lineWidth = lw; c.lineJoin = 'round'; c.strokeStyle = stroke; c.stroke(); }
  c.fillStyle = fill; c.fill(); c.restore();
}
function sparkle(c, x, y, r, fill) {
  c.save(); c.translate(x, y); c.beginPath(); c.moveTo(0, -r);
  c.quadraticCurveTo(r * .12, -r * .12, r, 0); c.quadraticCurveTo(r * .12, r * .12, 0, r);
  c.quadraticCurveTo(-r * .12, r * .12, -r, 0); c.quadraticCurveTo(-r * .12, -r * .12, 0, -r);
  c.fillStyle = fill; c.fill(); c.restore();
}
function star(c, x, y, r, fill, rot = 0, stroke, lw = 3) {
  c.save(); c.translate(x, y); c.rotate(rot); c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .46 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.closePath(); if (stroke) { c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
  c.fillStyle = fill; c.fill(); c.restore();
}
function daisy(c, x, y, r, petal = '#fff', center = '#ffb300', rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.fillStyle = petal; c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 1.5;
  for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); c.beginPath(); c.ellipse(r * .56, 0, r * .46, r * .22, 0, 0, 7); c.fill(); c.stroke(); }
  c.fillStyle = center; c.beginPath(); c.arc(0, 0, r * .3, 0, 7); c.fill(); c.restore();
}
function cherry(c, x, y, s, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.strokeStyle = '#2f8a3a'; c.lineWidth = s * .08; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-s * .3, s * .22); c.quadraticCurveTo(-s * .2, -s * .35, s * .05, -s * .58); c.stroke();
  c.beginPath(); c.moveTo(s * .3, s * .3); c.quadraticCurveTo(s * .25, -s * .3, s * .05, -s * .58); c.stroke();
  c.fillStyle = '#4fbf5a'; c.beginPath(); c.ellipse(s * .26, -s * .56, s * .24, s * .1, -.35, 0, 7); c.fill();
  [[-.3, .38], [.3, .46]].forEach(([dx, dy]) => {
    c.fillStyle = '#e02446'; c.beginPath(); c.arc(s * dx, s * dy, s * .3, 0, 7); c.fill();
    c.lineWidth = s * .04; c.strokeStyle = '#8f0f27'; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.arc(s * dx - s * .1, s * dy - s * .1, s * .07, 0, 7); c.fill();
  });
  c.restore();
}
function pixHeart(c, x, y, u, color) {
  const g = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
  c.fillStyle = color; g.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'X') c.fillRect(x + i * u, y + j * u, u, u); }));
}


function lantern(c, x, y, s) {
  c.save(); c.strokeStyle = '#d9a21b'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, y - s * .95); c.stroke();
  c.translate(x, y); c.fillStyle = '#d9a21b'; rrPath(c, -s * .28, -s * .95, s * .56, s * .2, 3); c.fill();
  c.fillStyle = '#ffcf4a'; c.beginPath(); c.moveTo(-s * .2, -s * .75); c.quadraticCurveTo(-s * .62, -s * .1, -s * .2, s * .5); c.lineTo(s * .2, s * .5); c.quadraticCurveTo(s * .62, -s * .1, s * .2, -s * .75); c.closePath(); c.fill();
  c.lineWidth = 2; c.stroke(); c.fillStyle = '#d9a21b'; rrPath(c, -s * .26, s * .5, s * .52, s * .16, 3); c.fill();
  c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-s * .12, -s * .15, s * .07, s * .3, 0, 0, 7); c.fill(); c.restore();
}
function crescent(c, x, y, r, fill) {
  const o = document.createElement('canvas'); o.width = o.height = Math.ceil(r * 8); const k = o.getContext('2d'); k.scale(4, 4);
  k.fillStyle = fill; k.beginPath(); k.arc(r, r, r, 0, 7); k.fill();
  k.globalCompositeOperation = 'destination-out'; k.beginPath(); k.arc(r * 1.45, r * .75, r * .82, 0, 7); k.fill();
  c.drawImage(o, x - r, y - r, r * 2, r * 2);
}
function balloon(c, x, y, r, col) {
  c.save(); c.strokeStyle = 'rgba(60,40,90,.45)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y + r * 1.2); c.bezierCurveTo(x - 7, y + r * 1.8, x + 7, y + r * 2.2, x, y + r * 2.8); c.stroke();
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r * .82, r, 0, 0, 7); c.fill();
  c.beginPath(); c.moveTo(x, y + r * .98); c.lineTo(x - r * .15, y + r * 1.28); c.lineTo(x + r * .15, y + r * 1.28); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(x - r * .3, y - r * .35, r * .14, r * .28, .5, 0, 7); c.fill(); c.restore();
}
function blossom(c, x, y, r, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = '#ffc2d9'; c.strokeStyle = '#ff8fb8'; c.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) { c.rotate(Math.PI * 2 / 5); c.beginPath(); c.ellipse(r * .5, 0, r * .52, r * .34, 0, 0, 7); c.fill(); c.stroke(); }
  c.fillStyle = '#ff6f9f'; c.beginPath(); c.arc(0, 0, r * .2, 0, 7); c.fill(); c.restore();
}
function planet(c, x, y, r, c1, c2, ring) {
  const half = (a, b) => { c.save(); c.strokeStyle = ring; c.lineWidth = r * .2; c.beginPath(); c.ellipse(x, y, r * 1.75, r * .5, -.35, a, b); c.stroke(); c.restore(); };
  if (ring) half(Math.PI, Math.PI * 2);
  c.fillStyle = grad(c, x - r, y - r, x + r, y + r, [[0, c1], [1, c2]]); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  if (ring) half(0, Math.PI);
}
function burst(c, x, y, r, col) {
  c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2.2; c.lineCap = 'round';
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, ca = Math.cos(a), sa = Math.sin(a);
    c.beginPath(); c.moveTo(x + ca * r * .35, y + sa * r * .35); c.lineTo(x + ca * r * .78, y + sa * r * .78); c.stroke();
    c.beginPath(); c.arc(x + ca * r, y + sa * r, 2.2, 0, 7); c.fill(); }
  c.restore();
}
function pixDiamond(c, x, y, u) {
  const g = ['..X..', '.XXX.', 'XXXXX', '.XXX.', '..X..'];
  g.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'X') { c.fillStyle = (i + j === 3 || (i === 2 && j === 1)) ? '#d9fbff' : (j > 2 ? '#2fb7cc' : '#5ef0ff'); c.fillRect(x + i * u, y + j * u, u, u); } }));
}
function cloud(c, x, y, s) { c.fillStyle = 'rgba(255,255,255,.92)'; [[0, 0, 1], [-.9, .25, .7], [.9, .25, .75], [.35, -.35, .7]].forEach(([dx, dy, k]) => { c.beginPath(); c.arc(x + dx * s, y + dy * s, s * .6 * k, 0, 7); c.fill(); }); }

/* sebar dekorasi di area kosong (di luar slot foto & kotak teks) */
function scatter(c, L, seed, n, fn) {
  const r = rng(seed); const pad = 14;
  const cap = { x: L.W * .1, y: L.footerY - 58, w: L.W * .8, h: 116 };
  let placed = 0, tries = 0;
  while (placed < n && tries < n * 60) {
    tries++;
    const x = r() * L.W, y = r() * L.H;
    if (L.slots.some((s) => x > s.x - pad && x < s.x + s.w + pad && y > s.y - pad && y < s.y + s.h + pad)) continue;
    if (x > cap.x && x < cap.x + cap.w && y > cap.y && y < cap.y + cap.h) continue;
    fn(x, y, r, placed); placed++;
  }
}

/* ---------------- Frame (semua orisinal) ---------------- */
const FRAMES = [
  { id: 'pinkpop', name: 'Pink Pop', tag: 'Kawaii', tagColor: '#ffb3d1', caption: 'photobooth', capFont: 'Pacifico, cursive', ink: '#d62a76',
    slot: { border: '#fff', bw: 8, r: 18, shadow: 'rgba(214,42,118,.3)' },
    back(c, L) {
      c.fillStyle = grad(c, 0, 0, L.W * .4, L.H, [[0, '#ffdcec'], [1, '#ffaecf']]); c.fillRect(0, 0, L.W, L.H);
      c.fillStyle = 'rgba(255,255,255,.45)';
      for (let y = 18, row = 0; y < L.H; y += 34, row++) for (let x = (row % 2) * 17 + 8; x < L.W; x += 34) { c.beginPath(); c.arc(x, y, 4.5, 0, 7); c.fill(); }
      scatter(c, L, 11, 40, (x, y, r) => { const s = 14 + r() * 18; if (r() > .35) heart(c, x, y, s, r() > .5 ? '#fff' : '#ff82ae', null, (r() - .5) * .8); else sparkle(c, x, y, s * .7, '#fff'); });
    },
    front(c, L) { L.slots.forEach((s, i) => { const left = i % 2 === 0; heart(c, left ? s.x + 8 : s.x + s.w - 8, s.y + 2, 40, '#ff4f93', '#fff', left ? -.35 : .35, 5); }); } },

  { id: 'retrofilm', name: 'Retro Film', tag: 'Jadul', tagColor: '#ffe08a', caption: 'photobooth', upper: true, capFont: '"Courier New", Courier, monospace', capWeight: 700, ink: '#f1e4c3',
    slot: { border: '#f1e4c3', bw: 3, r: 3 },
    back(c, L) {
      c.fillStyle = '#161313'; c.fillRect(0, 0, L.W, L.H);
      c.fillStyle = '#f1e4c3';
      for (let y = 16; y < L.H - 10; y += 46) { rrPath(c, 15, y, 18, 26, 5); c.fill(); rrPath(c, L.W - 33, y, 18, 26, 5); c.fill(); }
      c.strokeStyle = 'rgba(241,228,195,.18)'; c.lineWidth = 2; c.strokeRect(44, 6, L.W - 88, L.H - 12);
    },
    front(c, L) { c.font = `700 13px "Courier New", monospace`; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = '#ff9d2e';
      L.slots.forEach((s, i) => c.fillText(`▸ ${i + 1}A`, s.x + s.w - 2, s.y + s.h + 12)); } },

  { id: 'y2k', name: 'Y2K Chrome', tag: 'Y2K', tagColor: '#cdbcff', caption: 'y2k baby', capFont: 'Pacifico, cursive', ink: '#5a3fd1',
    slot: { border: '#fff', bw: 6, r: 26, outline: { color: '#7a5cff', w: 3 }, shadow: 'rgba(90,63,209,.3)' },
    back(c, L) {
      c.fillStyle = grad(c, 0, 0, L.W, L.H, [[0, '#cbb8ff'], [.5, '#91c7ff'], [1, '#ffcdee']]); c.fillRect(0, 0, L.W, L.H);
      scatter(c, L, 5, 12, (x, y, r) => { const rad = 12 + r() * 20; c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, rad, 0, 7); c.stroke(); c.fillStyle = 'rgba(255,255,255,.22)'; c.fill(); });
      scatter(c, L, 6, 30, (x, y, r) => {
        const s = 10 + r() * 20;
        if (r() > .45) sparkle(c, x, y, s, '#fff');
        else { star(c, x, y, s * .8, grad(c, x - s, y - s, x + s, y + s, [[0, '#fff'], [.5, '#b9c4ff'], [1, '#fff']]), r() * 2, '#7a5cff', 2.5); }
      });
    },
    front(c, L) { L.slots.forEach((s, i) => sparkle(c, i % 2 ? s.x + 6 : s.x + s.w - 6, s.y + 4, 24, '#fff')); } },

  { id: 'pixelmint', name: 'Pixel Mint', tag: 'Gamer', tagColor: '#9ff0c6', caption: 'player 1', capFont: '"Pixelify Sans", monospace', capWeight: 700, ink: '#1f3a2a', capDy: -34,
    slot: { border: '#1f3a2a', bw: 8, r: 0 },
    back(c, L) {
      c.fillStyle = '#c8f2d6'; c.fillRect(0, 0, L.W, L.H);
      c.fillStyle = '#d6f8e1'; for (let y = 0; y < L.H; y += 24) for (let x = ((y / 24) % 2) * 24; x < L.W; x += 48) c.fillRect(x, y, 24, 24);
      scatter(c, L, 3, 22, (x, y, r) => { if (y > L.H - 110) return; const u = r() > .5 ? 3 : 4; pixHeart(c, Math.round(x / 4) * 4, Math.round(y / 4) * 4, u, r() > .5 ? '#ff5a7a' : '#fff'); });
      const gy = L.H - 78; const r2 = rng(9);
      c.fillStyle = '#8a5a2b'; c.fillRect(0, gy, L.W, 78);
      for (let y = gy + 14; y < L.H; y += 12) for (let x = 0; x < L.W; x += 12) { const v = r2(); if (v < .25) { c.fillStyle = '#6f4520'; c.fillRect(x, y, 12, 12); } else if (v > .85) { c.fillStyle = '#a97440'; c.fillRect(x, y, 12, 12); } }
      c.fillStyle = '#5dbb3f'; c.fillRect(0, gy, L.W, 16); c.fillStyle = '#7ddb55'; c.fillRect(0, gy, L.W, 5);
      for (let x = 0; x < L.W; x += 12) if (r2() > .55) { c.fillStyle = '#5dbb3f'; c.fillRect(x, gy + 16, 12, 6); }
    } },

  { id: 'gingham', name: 'Cherry Gingham', tag: 'Piknik', tagColor: '#ffb0bb', caption: 'cherry cute', capFont: 'Pacifico, cursive', ink: '#b3122f',
    slot: { border: '#fff', bw: 10, r: 8, outline: { color: '#e02446', w: 3 }, shadow: 'rgba(120,10,30,.25)' },
    back(c, L) {
      c.fillStyle = '#fff'; c.fillRect(0, 0, L.W, L.H); c.fillStyle = 'rgba(224,36,70,.32)';
      for (let x = 0; x < L.W; x += 28) c.fillRect(x, 0, 14, L.H);
      for (let y = 0; y < L.H; y += 28) c.fillRect(0, y, L.W, 14);
      scatter(c, L, 21, 22, (x, y, r) => cherry(c, x, y, 26 + r() * 16, (r() - .5) * .9));
      rrPath(c, L.W * .08, L.footerY - 56, L.W * .84, 112, 56); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = '#e02446'; c.stroke();
    },
    front(c, L) { L.slots.forEach((s, i) => cherry(c, i % 2 ? s.x + 14 : s.x + s.w - 14, s.y + 4, 40, i % 2 ? -.4 : .4)); } },

  { id: 'daisy', name: 'Sunny Daisy', tag: 'Ceria', tagColor: '#ffe27a', caption: 'happy day', capFont: 'Pacifico, cursive', ink: '#6b3f00',
    slot: { border: '#fff', bw: 8, r: 24, shadow: 'rgba(120,80,0,.28)' },
    back(c, L) {
      c.fillStyle = grad(c, 0, 0, 0, L.H, [[0, '#ffeb99'], [1, '#ffc93a']]); c.fillRect(0, 0, L.W, L.H);
      scatter(c, L, 8, 26, (x, y, r) => daisy(c, x, y, 14 + r() * 22, '#fff', r() > .5 ? '#ff9f1c' : '#e8590c', r() * 3));
    },
    front(c, L) { L.slots.forEach((s, i) => daisy(c, i % 2 ? s.x + 6 : s.x + s.w - 6, s.y + 4, 30, '#fff', '#ff9f1c', i)); } },

  { id: 'midnight', name: 'Midnight Stars', tag: 'Malam', tagColor: '#b7c2ff', caption: 'good night', capFont: 'Pacifico, cursive', ink: '#ffe9a8', glow: 'rgba(255,233,168,.75)',
    slot: { border: '#ffe9a8', bw: 4, r: 14, shadow: 'rgba(255,233,168,.55)' },
    back(c, L) {
      c.fillStyle = grad(c, 0, 0, 0, L.H, [[0, '#0b1035'], [1, '#2b1d63']]); c.fillRect(0, 0, L.W, L.H);
      scatter(c, L, 14, 70, (x, y, r) => { c.fillStyle = `rgba(255,255,255,${.35 + r() * .6})`; c.beginPath(); c.arc(x, y, .8 + r() * 2.2, 0, 7); c.fill(); });
      scatter(c, L, 15, 14, (x, y, r) => sparkle(c, x, y, 8 + r() * 12, r() > .4 ? '#ffe9a8' : '#fff'));
      const mx = L.W - 78, my = L.H - 62, mr = 30;
      c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(mx, my, mr, 0, 7); c.fill();
      c.fillStyle = '#2b1d63'; c.beginPath(); c.arc(mx + mr * .5, my - mr * .25, mr * .85, 0, 7); c.fill();
    } },

  { id: 'cream', name: 'Cream Polaroid', tag: 'Minimalis', tagColor: '#e8dcc3', caption: 'good memories', capFont: 'Pacifico, cursive', ink: '#4a3b2a',
    slot: { border: '#fff', bw: 10, r: 2, shadow: 'rgba(60,40,10,.35)' },
    back(c, L) {
      c.fillStyle = '#f6efe2'; c.fillRect(0, 0, L.W, L.H);
      const r = rng(2); c.fillStyle = 'rgba(120,90,50,.09)'; for (let i = 0; i < 500; i++) { c.beginPath(); c.arc(r() * L.W, r() * L.H, .6 + r() * 1.4, 0, 7); c.fill(); }
      scatter(c, L, 31, 10, (x, y, rr) => { c.strokeStyle = 'rgba(74,59,42,.35)'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 8, y); c.lineTo(x + 8, y); c.moveTo(x, y - 8); c.lineTo(x, y + 8); c.stroke(); });
    },
    front(c, L) { L.slots.forEach((s) => [[-1, -.55], [1, .55]].forEach(([d, a]) => {
      c.save(); c.translate(d < 0 ? s.x + 10 : s.x + s.w - 10, s.y - 4); c.rotate(a); c.fillStyle = 'rgba(255,208,90,.82)'; c.fillRect(-34, -11, 68, 22);
      c.strokeStyle = 'rgba(0,0,0,.1)'; c.lineWidth = 1; c.strokeRect(-34, -11, 68, 22); c.restore(); })); } },

  /* ===== FRAME BERTEMA ===== */
  { id: 'islami', cat: 'tema', name: 'Ramadan Nuansa', tag: 'Islami', tagColor: '#9fe7c9', caption: 'barakallah', capFont: 'Pacifico, cursive', ink: '#f8e08e', capDy: -26,
    slot: { border: '#f5c542', bw: 5, r: 16, shadow: 'rgba(245,197,66,.4)' },
    back(c, L) {
      c.fillStyle = grad(c, 0, 0, L.W * .3, L.H, [[0, '#0f6b57'], [1, '#083a31']]); c.fillRect(0, 0, L.W, L.H);
      for (let y = 30, row = 0; y < L.H; y += 64, row++) for (let x = (row % 2) * 32 + 16; x < L.W; x += 64) star(c, x, y, 20, 'rgba(245,197,66,.07)', Math.PI / 8);
      scatter(c, L, 4, 26, (x, y, r) => { if (y > L.H - 60) return; if (r() > .5) star(c, x, y, 5 + r() * 6, '#f5c542', r() * 2); else sparkle(c, x, y, 6 + r() * 8, '#fff3b0'); });
      crescent(c, L.W / 2 - 8, 28, 17, '#f5c542'); star(c, L.W / 2 + 18, 22, 6, '#f5c542');
      lantern(c, 26, 96, 17); lantern(c, L.W - 26, 74, 14);
      c.fillStyle = '#06302a'; c.fillRect(0, L.H - 40, L.W, 40);
      [[.22, 44], [.78, 44], [.37, 26], [.63, 26]].forEach(([k, r]) => { const x = L.W * k; c.beginPath(); c.arc(x, L.H - 40, r, Math.PI, 0); c.fill(); c.fillRect(x - 1.5, L.H - 40 - r - 14, 3, 14); });
      [34, L.W - 34].forEach((x) => { c.fillRect(x - 7, L.H - 150, 14, 112); c.fillRect(x - 11, L.H - 112, 22, 6); c.beginPath(); c.moveTo(x - 9, L.H - 150); c.lineTo(x, L.H - 176); c.lineTo(x + 9, L.H - 150); c.fill(); });
      c.fillStyle = '#ffd86b'; [[.22, 24], [.78, 24], [.5, 22]].forEach(([k, d]) => c.fillRect(L.W * k - 3, L.H - d - 8, 6, 9));
    },
    front(c, L) { L.slots.forEach((s, i) => star(c, i % 2 ? s.x + 6 : s.x + s.w - 6, s.y + 4, 14, '#f5c542', .3, '#fff3b0', 2)); } },

  { id: 'kelas', cat: 'tema', name: 'Kelas XII', tag: 'Sekolah', tagColor: '#bde5c8', caption: 'kelas XII', capFont: 'Pacifico, cursive', ink: '#fffdf2',
    slot: { border: 'rgba(255,255,255,.96)', bw: 6, r: 4, shadow: 'rgba(0,0,0,.4)' },
    back(c, L) {
      c.fillStyle = grad(c, 0, 0, L.W, L.H, [[0, '#35604a'], [1, '#26443a']]); c.fillRect(0, 0, L.W, L.H);
      const r0 = rng(77); for (let i = 0; i < 14; i++) { c.fillStyle = 'rgba(255,255,255,.04)'; c.beginPath(); c.ellipse(r0() * L.W, r0() * L.H, 40 + r0() * 90, 10 + r0() * 30, r0() * 3, 0, 7); c.fill(); }
      c.lineCap = 'round';
      scatter(c, L, 13, 34, (x, y, r, i) => {
        const t = i % 5, sz = 10 + r() * 12, rot = (r() - .5) * .7, ch = 'rgba(255,255,255,.8)';
        if (t === 0) star(c, x, y, sz, 'rgba(0,0,0,0)', rot, ch, 2.4);
        else if (t === 1) heart(c, x, y, sz * 1.4, 'rgba(0,0,0,0)', ch, rot, 2.4);
        else if (t === 2) { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = ch; c.font = `${sz * 1.9}px Pacifico, cursive`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('A+', 0, 0); c.restore(); }
        else if (t === 3) { c.strokeStyle = ch; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x - sz * .6, y); c.lineTo(x + sz * .6, y); c.moveTo(x, y - sz * .6); c.lineTo(x, y + sz * .6); c.stroke(); }
        else { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = ch; c.font = `700 ${sz * 1.2}px Pacifico, cursive`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('XII', 0, 0); c.restore(); }
      });
      c.fillStyle = '#b9794a'; rrPath(c, 30, L.H - 36, L.W - 60, 11, 4); c.fill();
      c.fillStyle = '#fff'; c.fillRect(L.W * .6, L.H - 41, 26, 6); c.fillStyle = '#ffd6e8'; c.fillRect(L.W * .6 + 34, L.H - 41, 18, 6);
      c.strokeStyle = '#a56a3b'; c.lineWidth = 14; c.strokeRect(7, 7, L.W - 14, L.H - 14);
      c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 3; c.strokeRect(15, 15, L.W - 30, L.H - 30);
    } },

  { id: 'blok', cat: 'tema', name: 'Blok Squad', tag: 'Mabar', tagColor: '#9fb0c9', caption: 'server squad', capFont: '"Pixelify Sans", monospace', capWeight: 700, ink: '#7ff3ff', glow: 'rgba(94,240,255,.6)', capDy: -12,
    slot: { border: '#15171b', bw: 8, r: 0, outline: { color: '#8a8f99', w: 3 } },
    back(c, L) {
      c.fillStyle = '#3a3d44'; c.fillRect(0, 0, L.W, L.H); const r0 = rng(5), u = 16;
      for (let y = 0; y < L.H; y += u) for (let x = 0; x < L.W; x += u) { const v = r0(); if (v < .3) { c.fillStyle = '#33363c'; c.fillRect(x, y, u, u); } else if (v > .78) { c.fillStyle = '#454951'; c.fillRect(x, y, u, u); } }
      scatter(c, L, 9, 18, (x, y) => { if (y > L.H - 40) return; pixDiamond(c, Math.round(x / 5) * 5, Math.round(y / 5) * 5, 5); });
      c.fillStyle = '#1a1b1f'; c.fillRect(0, L.H - 26, L.W, 26);
      for (let x = 0; x < L.W; x += 13) { c.fillStyle = r0() > .5 ? '#2a2c32' : '#111214'; c.fillRect(x, L.H - 26 + (r0() > .5 ? 0 : 13), 13, 13); }
    } },

  { id: 'ultah', cat: 'tema', name: 'Birthday Party', tag: 'Ulang tahun', tagColor: '#ffc9e6', caption: 'happy birthday', capFont: 'Pacifico, cursive', ink: '#8a3ffc',
    slot: { border: '#fff', bw: 8, r: 20, shadow: 'rgba(138,63,252,.28)' },
    back(c, L) {
      c.fillStyle = grad(c, 0, 0, L.W * .5, L.H, [[0, '#ffe0f0'], [1, '#d8ccff']]); c.fillRect(0, 0, L.W, L.H);
      const cols = ['#ff6fa5', '#ffd23f', '#5ee6b0', '#6ec1ff', '#b69cff'];
      scatter(c, L, 71, 110, (x, y, r) => { c.save(); c.translate(x, y); c.rotate(r() * 6); c.fillStyle = cols[(r() * 5) | 0]; c.fillRect(-4, -2, 8 + r() * 4, 4); c.restore(); });
      c.strokeStyle = '#8a5a8f'; c.lineWidth = 2; c.beginPath();
      for (let x = 0; x <= L.W; x += 8) { const y = 14 + Math.sin(x / L.W * Math.PI) * 10; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
      for (let i = 0, x = 22; x < L.W - 16; x += 40, i++) { const y = 14 + Math.sin(x / L.W * Math.PI) * 10; c.fillStyle = cols[i % 5]; c.beginPath(); c.moveTo(x - 15, y); c.lineTo(x + 15, y); c.lineTo(x, y + 28); c.closePath(); c.fill(); }
      scatter(c, L, 72, 8, (x, y, r) => { if (y < 70) return; balloon(c, x, y, 16 + r() * 10, cols[(r() * 5) | 0]); });
    },
    front(c, L) { const cols = ['#ff6fa5', '#ffd23f', '#6ec1ff', '#5ee6b0']; L.slots.forEach((s, i) => balloon(c, i % 2 ? s.x + 2 : s.x + s.w - 2, s.y + 10, 20, cols[i % 4])); } },

  { id: 'newyear', cat: 'tema', name: 'New Year Sparkle', tag: 'Tahun Baru', tagColor: '#ffe27a', caption: 'happy new year', capFont: 'Pacifico, cursive', ink: '#ffd95a', glow: 'rgba(255,217,90,.7)',
    slot: { border: '#ffd95a', bw: 4, r: 12, shadow: 'rgba(255,217,90,.5)' },
    back(c, L) {
      c.fillStyle = grad(c, 0, 0, 0, L.H, [[0, '#0a0a2a'], [1, '#2f1056']]); c.fillRect(0, 0, L.W, L.H);
      const bc = ['#ffd95a', '#ff8fd0', '#7be7ff'];
      scatter(c, L, 41, 9, (x, y, r, i) => burst(c, x, y, 20 + r() * 20, bc[i % 3]));
      scatter(c, L, 42, 80, (x, y, r) => { c.fillStyle = r() > .5 ? '#ffd95a' : '#fff'; c.globalAlpha = .5 + r() * .5; c.fillRect(x, y, 2 + r() * 3, 2 + r() * 3); c.globalAlpha = 1; });
      scatter(c, L, 43, 14, (x, y, r) => sparkle(c, x, y, 6 + r() * 10, '#fff'));
    },
    front(c, L) { L.slots.forEach((s, i) => sparkle(c, i % 2 ? s.x + 4 : s.x + s.w - 4, s.y + 4, 22, '#fff')); } },

  { id: 'sakura', name: 'Sakura Dream', tag: 'Jepang', tagColor: '#ffc2d9', caption: 'sakura days', capFont: 'Pacifico, cursive', ink: '#c2417a',
    slot: { border: '#fff', bw: 8, r: 22, shadow: 'rgba(255,120,170,.32)' },
    back(c, L) {
      c.fillStyle = grad(c, 0, 0, L.W * .3, L.H, [[0, '#fff7fb'], [1, '#ffd5e6']]); c.fillRect(0, 0, L.W, L.H);
      scatter(c, L, 51, 46, (x, y, r) => { c.save(); c.translate(x, y); c.rotate(r() * 6); c.fillStyle = r() > .5 ? '#ffc2d9' : '#ffdbe8'; c.beginPath(); c.ellipse(0, 0, 5 + r() * 5, 3 + r() * 3, 0, 0, 7); c.fill(); c.restore(); });
      scatter(c, L, 52, 9, (x, y, r) => blossom(c, x, y, 11 + r() * 9, r() * 6));
      c.strokeStyle = '#7b4a3a'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-10, 66); c.bezierCurveTo(70, 18, 160, 52, L.W * .56, 14); c.stroke();
      c.lineWidth = 4; c.beginPath(); c.moveTo(L.W * .3, 36); c.quadraticCurveTo(L.W * .36, 54, L.W * .44, 52); c.stroke();
      [[.04, 56, 14], [.12, 36, 17], [.22, 30, 13], [.3, 38, 16], [.42, 24, 15], [.5, 18, 13], [.45, 52, 12]].forEach(([k, y, r], i) => blossom(c, L.W * k, y, r, i));
    } },

  { id: 'space', name: 'Space Cadet', tag: 'Antariksa', tagColor: '#cbb8ff', caption: 'to the moon', capFont: 'Pacifico, cursive', ink: '#ffd6f6', glow: 'rgba(255,150,230,.6)',
    slot: { border: '#fff', bw: 5, r: 16, outline: { color: '#7a5cff', w: 3 }, shadow: 'rgba(122,92,255,.5)' },
    back(c, L) {
      c.fillStyle = grad(c, 0, 0, L.W * .4, L.H, [[0, '#12062b'], [1, '#3a1d80']]); c.fillRect(0, 0, L.W, L.H);
      scatter(c, L, 61, 90, (x, y, r) => { c.fillStyle = `rgba(255,255,255,${.4 + r() * .6})`; c.beginPath(); c.arc(x, y, .8 + r() * 1.8, 0, 7); c.fill(); });
      const P = [['#ffb86b', '#ff6f61', '#ffe0b0'], ['#6ec1ff', '#3b6bff', null], ['#ff9ad5', '#b05cff', '#ffe0f4'], ['#7ef0c4', '#2fa8a0', null]];
      scatter(c, L, 62, 4, (x, y, r, i) => planet(c, x, y, 16 + r() * 12, P[i % 4][0], P[i % 4][1], P[i % 4][2]));
      scatter(c, L, 63, 10, (x, y, r) => sparkle(c, x, y, 6 + r() * 9, r() > .5 ? '#ffe9a8' : '#fff'));
      const sx = L.W * .78, sy = 34, g = c.createLinearGradient(sx, sy, sx - 110, sy + 36); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.strokeStyle = g; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx - 110, sy + 36); c.stroke(); star(c, sx, sy, 9, '#ffe9a8', .2);
    } },

  { id: 'pantai', name: 'Summer Beach', tag: 'Pantai', tagColor: '#9fe3ff', caption: 'summer vibes', capFont: 'Pacifico, cursive', ink: '#7a4a1a', capDy: 12,
    slot: { border: '#fff', bw: 8, r: 14, shadow: 'rgba(0,80,120,.3)' },
    back(c, L) {
      c.fillStyle = grad(c, 0, 0, 0, L.H, [[0, '#74d8ff'], [.7, '#c9f1ff'], [1, '#e9fbff']]); c.fillRect(0, 0, L.W, L.H);
      c.strokeStyle = '#ffd93d'; c.lineWidth = 3; c.lineCap = 'round';
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(L.W - 50 + Math.cos(a) * 22, 26 + Math.sin(a) * 22); c.lineTo(L.W - 50 + Math.cos(a) * 30, 26 + Math.sin(a) * 30); c.stroke(); }
      c.fillStyle = '#ffd93d'; c.beginPath(); c.arc(L.W - 50, 26, 16, 0, 7); c.fill();
      scatter(c, L, 81, 6, (x, y, r) => { if (y > L.H - 200) return; cloud(c, x, y, 10 + r() * 8); });
      const sea = L.H - 172; c.fillStyle = '#31b8f0'; c.fillRect(0, sea, L.W, 50);
      c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 2.5;
      [8, 24, 40].forEach((dy) => { c.beginPath(); for (let x = 0; x <= L.W; x += 6) { const y = sea + dy + Math.sin(x / 18 + dy) * 3; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); });
      const top = L.H - 126; c.beginPath(); c.moveTo(0, L.H); c.lineTo(0, top);
      for (let x = 0; x < L.W; x += 36) c.quadraticCurveTo(x + 18, top - 14, x + 36, top);
      c.lineTo(L.W, L.H); c.closePath(); c.fillStyle = '#f6dca2'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#fff'; c.stroke();
      star(c, 58, L.H - 26, 13, '#ff8a5b', .4, '#e0623a', 2); star(c, L.W - 62, L.H - 34, 11, '#ff8a5b', -.3, '#e0623a', 2);
      c.fillStyle = '#ffd6c2'; c.beginPath(); c.ellipse(L.W - 120, L.H - 22, 11, 8, .3, 0, 7); c.fill();
    } },
];

/* ---------------- Render komposisi ---------------- */
const PH = [['#ffe1ec', '#ffc2d9'], ['#e1f0ff', '#bfdcff'], ['#fff3c9', '#ffe08a'], ['#e3ffe9', '#b6f0c6']];

function drawSlot(c, s, f, img, i, o) {
  const sl = f.slot;
  c.save();
  if (sl.shadow) { c.shadowColor = sl.shadow; c.shadowBlur = 16; c.shadowOffsetY = 5; }
  const b = sl.bw;
  rrPath(c, s.x - b, s.y - b, s.w + b * 2, s.h + b * 2, sl.r + b); c.fillStyle = sl.border; c.fill();
  c.restore();
  if (sl.outline) { c.save(); rrPath(c, s.x - b - sl.outline.w / 2, s.y - b - sl.outline.w / 2, s.w + 2 * b + sl.outline.w, s.h + 2 * b + sl.outline.w, sl.r + b + 2); c.lineWidth = sl.outline.w; c.strokeStyle = sl.outline.color; c.stroke(); c.restore(); }
  c.save(); rrPath(c, s.x, s.y, s.w, s.h, sl.r); c.clip();
  if (img) c.drawImage(img, s.x, s.y, s.w, s.h);
  else {
    c.fillStyle = grad(c, s.x, s.y, s.x + s.w, s.y + s.h, [[0, PH[i % 4][0]], [1, PH[i % 4][1]]]); c.fillRect(s.x, s.y, s.w, s.h);
    const cx = s.x + s.w / 2, cy = s.y + s.h / 2, r = Math.min(s.w, s.h) * .22;
    if (o.smile) {
      c.fillStyle = 'rgba(70,45,90,.5)'; c.beginPath(); c.arc(cx - r * .5, cy - r * .2, r * .1, 0, 7); c.arc(cx + r * .5, cy - r * .2, r * .1, 0, 7); c.fill();
      c.strokeStyle = 'rgba(70,45,90,.5)'; c.lineWidth = r * .1; c.lineCap = 'round'; c.beginPath(); c.arc(cx, cy + r * .02, r * .55, .15 * Math.PI, .85 * Math.PI); c.stroke();
    } else {
      c.fillStyle = 'rgba(70,45,90,.4)'; c.font = `700 ${r * 1.6}px ${UI_FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(i + 1), cx, cy);
    }
  }
  c.restore();
}

function drawCaption(c, L, f, o) {
  const raw = (o.caption && o.caption.trim()) || f.caption; const text = f.upper ? raw.toUpperCase() : raw;
  let size = Math.min(64, L.W * .09) * (f.capScale || 1);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = f.ink;
  const font = (n) => `${f.capWeight || 400} ${n}px ${f.capFont}`;
  c.font = font(size); const maxW = L.W * .76;
  while (c.measureText(text).width > maxW && size > 16) { size -= 2; c.font = font(size); }
  const y = L.footerY + (f.capDy || 0); const dy = o.date ? -size * .26 : 0;
  c.save(); if (f.glow) { c.shadowColor = f.glow; c.shadowBlur = 16; }
  c.fillText(text, L.W / 2, y + dy); c.restore();
  if (o.date) { c.font = `600 ${Math.max(18, size * .36)}px ${UI_FONT}`; c.globalAlpha = .85; c.fillText(o.dateText || '', L.W / 2, y + size * .55); c.globalAlpha = 1; }
}

function render(canvas, L, f, shots, o = {}) {
  const sc = o.scale || S;
  canvas.width = Math.round(L.W * sc); canvas.height = Math.round(L.H * sc);
  const c = canvas.getContext('2d'); c.setTransform(sc, 0, 0, sc, 0, 0); c.clearRect(0, 0, L.W, L.H);
  f.back(c, L);
  L.slots.forEach((s, i) => drawSlot(c, s, f, shots[i], i, o));
  if (f.front) f.front(c, L);
  drawCaption(c, L, f, o);
}

/* ---------------- State ---------------- */
const state = { cat: 'all', layout: 'strip4', frame: 'pinkpop', shots: [], filter: 'normal', timer: 3, facing: 'user', caption: '', showDate: true,
  running: false, abort: false, stream: null, mirror: true, activeShot: -1 };
const getL = () => LAYOUTS[state.layout];
const getF = () => FRAMES.find((f) => f.id === state.frame);
const dateText = () => new Date().toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.');
const renderOpts = (scale, smile) => ({ scale, smile, caption: state.caption, date: state.showDate, dateText: dateText() });

/* ---------------- UI helpers ---------------- */
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800); }
function show(id) {
  $$('.screen').forEach((s) => s.classList.toggle('is-active', s.id === id));
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

/* ---------------- Home: tab + galeri ---------------- */
function buildTabs() {
  const box = $('#layoutTabs'); box.innerHTML = '';
  Object.values(LAYOUTS).forEach((L) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tab'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(L.key === state.layout));
    const rects = L.slots.map((s) => `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="30"/>`).join('');
    b.innerHTML = `<svg viewBox="0 0 ${L.W} ${L.H}" aria-hidden="true">${rects}</svg><span>${L.name}</span>`;
    b.addEventListener('click', () => { state.layout = L.key; buildTabs(); buildGallery(); });
    box.appendChild(b);
  });
}
function buildCats() {
  const box = $('#catBar'); box.innerHTML = '';
  [['all', 'Semua'], ['lucu', 'Lucu & unik'], ['tema', 'Tema spesial']].forEach(([k, n]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = n; b.setAttribute('aria-pressed', String(state.cat === k));
    b.addEventListener('click', () => { state.cat = k; buildCats(); buildGallery(); }); box.appendChild(b);
  });
}
function buildGallery() {
  const box = $('#gallery'); box.innerHTML = ''; const L = getL();
  FRAMES.filter((f) => state.cat === 'all' || (f.cat || 'lucu') === state.cat).forEach((f, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fcard'; b.style.animationDelay = `${i * 45}ms`;
    b.setAttribute('aria-label', `Pakai frame ${f.name}`);
    b.innerHTML = `<span class="fcard__art"><canvas></canvas></span><span class="fcard__name">${f.name}</span><span class="fcard__tag" style="--c:${f.tagColor}">${f.tag}</span>`;
    render(b.querySelector('canvas'), L, f, [], { scale: 300 / L.W, smile: true, date: false });
    b.addEventListener('click', () => { state.frame = f.id; openBooth(true); });
    box.appendChild(b);
  });
}
function buildHero() {
  const L = LAYOUTS.strip4;
  [['#heroA', 'pinkpop'], ['#heroB', 'retrofilm'], ['#heroC', 'daisy']].forEach(([sel, id]) => render($(sel), L, FRAMES.find((f) => f.id === id), [], { scale: 260 / L.W, smile: true, date: false }));
}

/* ---------------- Kamera ---------------- */
const video = $('#video');
function setCamMsg(title, text, showRetry = true) { $('#camMsgTitle').textContent = title; $('#camMsgText').textContent = text; $('#retryCam').hidden = !showRetry; $('#camMsg').hidden = false; $('#startBtn').disabled = true; }
function stopCamera() { if (state.stream) { state.stream.getTracks().forEach((t) => t.stop()); state.stream = null; } video.srcObject = null; }
async function startCamera() {
  stopCamera(); $('#camMsg').hidden = true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { setCamMsg('Kamera tidak didukung', 'Buka lewat alamat https:// atau pakai browser terbaru. Kamu tetap bisa memakai foto dari galeri.', false); return; }
  try {
    state.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: state.facing, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
    video.srcObject = state.stream; await video.play().catch(() => {});
    state.mirror = state.facing === 'user'; video.classList.toggle('mirror', state.mirror);
    $('#startBtn').disabled = false;
  } catch (e) {
    const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
    setCamMsg(denied ? 'Izin kamera ditolak' : 'Kamera tidak bisa dibuka', denied ? 'Ketuk ikon gembok di address bar, izinkan Kamera, lalu tekan Coba lagi. Atau pakai tombol "Dari galeri".' : 'Pastikan kamera tidak dipakai aplikasi lain, lalu coba lagi. Atau pakai tombol "Dari galeri".');
  }
}

function coverCanvas(src, sw, sh, w, h, mirror, filter) {
  const c = document.createElement('canvas'); c.width = Math.round(w * S); c.height = Math.round(h * S);
  const x = c.getContext('2d'); const tr = c.width / c.height, sr = sw / sh; let cw, ch, cx, cy;
  if (sr > tr) { ch = sh; cw = sh * tr; cx = (sw - cw) / 2; cy = 0; } else { cw = sw; ch = sw / tr; cx = 0; cy = (sh - ch) / 2; }
  if (CAN_FILTER && filter && filter !== 'none') x.filter = filter;
  if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); }
  x.drawImage(src, cx, cy, cw, ch, 0, 0, c.width, c.height);
  return c;
}
const grabFrame = (slot) => coverCanvas(video, video.videoWidth, video.videoHeight, slot.w, slot.h, state.mirror, FILTERS[state.filter].css);

/* ---------------- Booth ---------------- */
function openBooth(fresh) {
  const L = getL(), f = getF();
  if (fresh) { state.shots = Array(L.count).fill(null); state.caption = ''; state.activeShot = -1; }
  $('#boothFrameName').textContent = f.name; $('#boothLayoutName').textContent = L.name;
  $('#camView').style.setProperty('--ar', String(L.ar));
  $('#shotBadge').textContent = 'Siap foto'; $('#count').textContent = '';
  $('#filterRow').hidden = !CAN_FILTER;
  buildThumbs(); updateLive(); show('booth'); startCamera();
}
function buildThumbs() {
  const box = $('#thumbs'); box.innerHTML = ''; const L = getL();
  L.slots.forEach((s, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'thumb'; b.style.setProperty('--ar', String(L.ar)); b.setAttribute('aria-label', `Ulangi foto ${i + 1}`);
    b.innerHTML = `<canvas></canvas><span class="thumb__n">${i + 1}</span>`;
    b.addEventListener('click', () => retake(i)); box.appendChild(b);
  });
}
function updateLive() {
  const L = getL(), f = getF();
  render($('#liveCanvas'), L, f, state.shots, renderOpts(380 / L.W, false));
  $$('#thumbs .thumb').forEach((b, i) => {
    const cv = b.querySelector('canvas'), img = state.shots[i];
    b.classList.toggle('is-full', !!img); b.classList.toggle('is-active', i === state.activeShot);
    if (img) { cv.width = 160; cv.height = Math.round(160 / L.ar); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); } else { cv.width = 1; cv.height = 1; }
  });
  $('#toResult').disabled = !state.shots.every(Boolean);
  $('#toResult').classList.toggle('btn--primary', state.shots.every(Boolean));
}
function setRunUI(on) {
  $('#startBtn').hidden = on; $('#stopBtn').hidden = !on;
  ['#flipBtn', '#uploadInput', '#toResult'].forEach((s) => { const el = $(s); if (el) el.disabled = on || (s === '#toResult' && !state.shots.every(Boolean)); });
  $$('#thumbs .thumb').forEach((b) => (b.disabled = on)); $$('#timerSeg button, #filterChips button').forEach((b) => (b.disabled = on));
}
async function countdown(n) {
  const cd = $('#count');
  for (let i = n; i > 0; i--) {
    if (state.abort) { cd.textContent = ''; return false; }
    cd.textContent = i; cd.classList.remove('pop'); void cd.offsetWidth; cd.classList.add('pop');
    await sleep(1000);
  }
  cd.textContent = ''; return !state.abort;
}
function flash() { const f = $('#flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
async function shoot(i) {
  state.activeShot = i; updateLive();
  if (!(await countdown(state.timer))) { state.activeShot = -1; updateLive(); return false; }
  flash(); state.shots[i] = grabFrame(getL().slots[i]); state.activeShot = -1; updateLive(); return true;
}
async function startAll() {
  if (state.running || !state.stream) return;
  const L = getL(); state.running = true; state.abort = false; state.shots = Array(L.count).fill(null); updateLive(); setRunUI(true);
  let ok = true;
  for (let i = 0; i < L.count; i++) {
    $('#shotBadge').textContent = `Foto ${i + 1} dari ${L.count}`;
    if (!(ok = await shoot(i))) break;
    if (i < L.count - 1) { $('#shotBadge').textContent = 'Ganti gaya! ✨'; await sleep(1100); }
  }
  state.running = false; setRunUI(false);
  if (ok) { $('#shotBadge').textContent = 'Selesai!'; await sleep(500); goResult(); } else $('#shotBadge').textContent = 'Dihentikan';
}
async function retake(i) {
  if (state.running || !state.stream) { if (!state.stream) toast('Kamera belum aktif. Pakai "Dari galeri" untuk ganti foto.'); return; }
  state.running = true; state.abort = false; setRunUI(true); $('#shotBadge').textContent = `Ulang foto ${i + 1}`;
  const ok = await shoot(i); state.running = false; setRunUI(false); $('#shotBadge').textContent = ok ? 'Siap foto' : 'Dibatalkan';
}

/* upload dari galeri */
function loadImage(file) { return new Promise((res, rej) => { const url = URL.createObjectURL(file); const im = new Image(); im.onload = () => { res(im); setTimeout(() => URL.revokeObjectURL(url), 3000); }; im.onerror = () => rej(new Error('img')); im.src = url; }); }
async function fromFiles(files) {
  const L = getL(); const list = [...files].filter((f) => f.type.startsWith('image/')).slice(0, L.count);
  if (!list.length) return toast('Pilih file gambar ya');
  try {
    state.shots = Array(L.count).fill(null);
    for (let i = 0; i < list.length; i++) { const im = await loadImage(list[i]); state.shots[i] = coverCanvas(im, im.naturalWidth, im.naturalHeight, L.slots[i].w, L.slots[i].h, false, FILTERS[state.filter].css); }
    updateLive();
    if (state.shots.every(Boolean)) goResult(); else toast(`Baru ${list.length} dari ${L.count} foto. Ketuk kotak kosong atau pilih lagi.`);
  } catch { toast('Gambar tidak bisa dibaca'); }
}

/* ---------------- Hasil ---------------- */
function goResult() {
  stopCamera(); state.abort = true; show('result');
  $('#capInput').value = state.caption; $('#capInput').placeholder = getF().caption; $('#dateToggle').checked = state.showDate;
  renderResult(); buildSwap();
}
function renderResult() { render($('#resultCanvas'), getL(), getF(), state.shots, renderOpts(S, false)); }
function buildSwap() {
  const row = $('#swapRow'); row.innerHTML = ''; const L = getL();
  FRAMES.forEach((f) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'swap__item'; b.setAttribute('aria-label', f.name); b.title = f.name; b.setAttribute('aria-pressed', String(f.id === state.frame));
    const cv = document.createElement('canvas'); b.appendChild(cv);
    render(cv, L, f, state.shots, { scale: 170 / L.W, date: false, caption: state.caption });
    b.addEventListener('click', () => { state.frame = f.id; $('#capInput').placeholder = f.caption; renderResult(); $$('#swapRow .swap__item').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
    row.appendChild(b);
  });
}
function download() {
  $('#resultCanvas').toBlob((blob) => {
    if (!blob) return toast('Gagal membuat gambar');
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `jepret-booth-${state.frame}-${Date.now()}.png`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Foto tersimpan! 🎉');
  }, 'image/png');
}
async function share() {
  $('#resultCanvas').toBlob(async (blob) => {
    try { await navigator.share({ files: [new File([blob], 'jepret-booth.png', { type: 'image/png' })], title: 'Foto Jepret Booth' }); }
    catch (e) { if (e && e.name !== 'AbortError') toast('Gagal membagikan'); }
  }, 'image/png');
}

/* ---------------- Event ---------------- */
function bind() {
  $('#logoLink').addEventListener('click', (e) => { e.preventDefault(); stopCamera(); state.abort = true; show('home'); });
  $('#ctaBtn').addEventListener('click', (e) => { e.preventDefault(); $('#picker').scrollIntoView({ behavior: 'smooth' }); });
  $('#backHome').addEventListener('click', () => { state.abort = true; stopCamera(); show('home'); });
  $('#backBooth').addEventListener('click', () => { state.shots = Array(getL().count).fill(null); openBooth(false); });
  $('#againBtn').addEventListener('click', () => { state.shots = Array(getL().count).fill(null); openBooth(false); });
  $('#startBtn').addEventListener('click', startAll);
  $('#stopBtn').addEventListener('click', () => { state.abort = true; });
  $('#flipBtn').addEventListener('click', () => { state.facing = state.facing === 'user' ? 'environment' : 'user'; startCamera(); });
  $('#retryCam').addEventListener('click', startCamera);
  $('#toResult').addEventListener('click', goResult);
  $('#uploadInput').addEventListener('change', (e) => { const f = e.target.files; if (f && f.length) fromFiles(f); e.target.value = ''; });
  $('#timerSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.timer = +b.dataset.t; $$('#timerSeg button').forEach((x) => x.classList.toggle('is-on', x === b)); });
  const fc = $('#filterChips');
  Object.entries(FILTERS).forEach(([k, f]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = f.name; b.dataset.k = k; b.setAttribute('aria-pressed', String(k === state.filter)); fc.appendChild(b); });
  fc.addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; state.filter = b.dataset.k; video.style.filter = FILTERS[state.filter].css; $$('.chip', fc).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
  $('#dlBtn').addEventListener('click', download);
  $('#shareBtn').hidden = !(navigator.canShare && (() => { try { return navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] }); } catch { return false; } })());
  $('#shareBtn').addEventListener('click', share);
  $('#capInput').addEventListener('input', (e) => { state.caption = e.target.value; renderResult(); });
  $('#dateToggle').addEventListener('change', (e) => { state.showDate = e.target.checked; renderResult(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && $('#booth').classList.contains('is-active') && !state.running) stopCamera(); else if (!document.hidden && $('#booth').classList.contains('is-active') && !state.stream && $('#camMsg').hidden) startCamera(); });
}

/* ---------------- Init ---------------- */
function paintAll() { buildHero(); buildGallery(); }
bind(); buildTabs(); buildCats(); paintAll();
// gambar ulang setelah font Google (Pacifico, Pixelify Sans) selesai dimuat
Promise.race([
  Promise.all(['400 40px Pacifico', '700 40px "Pixelify Sans"', '600 30px Fredoka'].map((f) => document.fonts.load(f).catch(() => []))),
  sleep(3500),
]).then(() => { paintAll(); if ($('#result').classList.contains('is-active')) { renderResult(); buildSwap(); } if ($('#booth').classList.contains('is-active')) updateLive(); });
})();
