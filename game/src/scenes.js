// The six postcards. Every scene is drawn from scratch with canvas shapes in an
// 800x600 picture space; nothing is loaded. draw(p, alt, t) paints the picture:
// alt=false is the original, alt=true is the copy, and each level's diffs list
// gives the exact centre (and a generous click radius) of every place where the
// two paintings disagree. t is seconds, for gentle ambient motion that is
// identical on both sides (drifting clouds, twinkling stars, falling snow), so
// it can never fake or hide a difference.

export const W = 800;
export const H = 600;

/** Deterministic little random source, so texture is the same on both sides. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A tiny painter: short names for the shapes the scenes are built from. */
export class Painter {
  constructor(g) { this.g = g; }
  fill(c) { this.g.fillStyle = c; return this; }
  alpha(a) { this.g.globalAlpha = a; return this; }
  r(x, y, w, h, c) { const g = this.g; g.fillStyle = c; g.fillRect(x, y, w, h); return this; }
  rr(x, y, w, h, rad, c) {
    const g = this.g; g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, rad); g.fill(); return this;
  }
  c(x, y, rad, c) {
    const g = this.g; g.fillStyle = c; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); return this;
  }
  e(x, y, rx, ry, c, rot = 0) {
    const g = this.g; g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); return this;
  }
  poly(pts, c) {
    const g = this.g; g.fillStyle = c; g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath(); g.fill(); return this;
  }
  tri(x1, y1, x2, y2, x3, y3, c) { return this.poly([[x1, y1], [x2, y2], [x3, y3]], c); }
  line(x1, y1, x2, y2, c, w = 2) {
    const g = this.g; g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); return this;
  }
  arc(x, y, rad, a0, a1, c, w = 2) {
    const g = this.g; g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.arc(x, y, rad, a0, a1); g.stroke(); return this;
  }
  ring(x, y, rad, c, w = 3) { return this.arc(x, y, rad, 0, Math.PI * 2, c, w); }
  txt(s, x, y, size, c, font = 'Georgia, serif', align = 'center', weight = '700') {
    const g = this.g; g.fillStyle = c; g.font = `${weight} ${size}px ${font}`;
    g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); return this;
  }
  grad(x0, y0, x1, y1, stops) {
    const gr = this.g.createLinearGradient(x0, y0, x1, y1);
    for (const [at, c] of stops) gr.addColorStop(at, c);
    return gr;
  }
  star(x, y, rad, c, points = 5, rot = -Math.PI / 2) {
    const pts = [];
    for (let i = 0; i < points * 2; i++) {
      const a = rot + (i * Math.PI) / points;
      const rr = i % 2 === 0 ? rad : rad * 0.45;
      pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
    }
    return this.poly(pts, c);
  }
  heart(x, y, s, c) {
    const g = this.g; g.fillStyle = c; g.beginPath();
    g.moveTo(x, y + s * 0.9);
    g.bezierCurveTo(x - s * 1.5, y, x - s * 0.8, y - s * 1.1, x, y - s * 0.35);
    g.bezierCurveTo(x + s * 0.8, y - s * 1.1, x + s * 1.5, y, x, y + s * 0.9);
    g.fill(); return this;
  }
  cloud(x, y, s, c = '#ffffff') {
    this.e(x, y, 46 * s, 20 * s, c).e(x - 34 * s, y + 6 * s, 32 * s, 15 * s, c)
      .e(x + 36 * s, y + 6 * s, 34 * s, 16 * s, c).e(x + 2 * s, y - 13 * s, 30 * s, 17 * s, c);
    return this;
  }
  bird(x, y, s, c) {
    this.arc(x - 9 * s, y, 9 * s, Math.PI * 1.15, Math.PI * 1.95, c, 2.4 * s)
      .arc(x + 9 * s, y, 9 * s, Math.PI * 1.05, Math.PI * 1.85, c, 2.4 * s);
    return this;
  }
  tree(x, y, s, greens = ['#4d8f4a', '#5da354', '#6fb463']) {
    this.poly([[x - 9 * s, y], [x + 9 * s, y], [x + 5 * s, y - 95 * s], [x - 5 * s, y - 95 * s]], '#7a5230');
    const blobs = [[0, -150, 62], [-48, -118, 44], [48, -118, 44], [-24, -172, 42], [26, -174, 40], [0, -118, 48]];
    blobs.forEach(([dx, dy, rad], i) => this.c(x + dx * s, y + dy * s, rad * s, greens[i % greens.length]));
    return this;
  }
  pine(x, y, s, c = '#2e5d4b', snow = null) {
    this.r(x - 5 * s, y - 26 * s, 10 * s, 26 * s, '#6b4630');
    for (let i = 0; i < 3; i++) {
      const w = (58 - i * 14) * s, top = y - (150 - i * 38) * s, bot = y - (52 + i * 34) * s;
      this.tri(x - w, bot, x + w, bot, x, top, c);
      if (snow) this.tri(x - w * 0.55, bot - (bot - top) * 0.45, x + w * 0.55, bot - (bot - top) * 0.45, x, top, snow);
    }
    return this;
  }
  window(x, y, w, h, glass, frame = '#fff6e6', mullion = true) {
    this.rr(x - 4, y - 4, w + 8, h + 8, 5, frame).r(x, y, w, h, glass);
    if (mullion) {
      this.r(x + w / 2 - 2, y, 4, h, frame).r(x, y + h / 2 - 2, w, 4, frame);
    }
    this.alpha(0.35).poly([[x + 6, y + h - 8], [x + w * 0.45, y + 6], [x + w * 0.68, y + 6], [x + w * 0.3, y + h - 8]], '#ffffff').alpha(1);
    return this;
  }
  lamp(x, y, s, lit, post = '#3c4a4a') {
    if (lit) this.alpha(0.28).c(x, y - 118 * s, 42 * s, '#ffd98a').alpha(1);
    this.r(x - 3 * s, y - 112 * s, 6 * s, 112 * s, post)
      .poly([[x - 13 * s, y - 112 * s], [x + 13 * s, y - 112 * s], [x + 9 * s, y - 140 * s], [x - 9 * s, y - 140 * s]], post)
      .c(x, y - 124 * s, 8.5 * s, lit ? '#ffe9a8' : '#b9c4c4')
      .tri(x - 16 * s, y - 140 * s, x + 16 * s, y - 140 * s, x, y - 154 * s, post)
      .rr(x - 11 * s, y - 6 * s, 22 * s, 7 * s, 3, post);
    return this;
  }
  cat(x, y, s, body = '#e8913a', flip = 1) {
    // Sitting cat, side on: haunch, chest, head, ears, curled tail.
    this.e(x, y - 16 * s, 26 * s, 19 * s, body)
      .e(x + 16 * flip * s, y - 34 * s, 15 * s, 24 * s, body)
      .c(x + 24 * flip * s, y - 62 * s, 15 * s, body)
      .tri(x + 12 * flip * s, y - 72 * s, x + 18 * flip * s, y - 90 * s, x + 24 * flip * s, y - 74 * s, body)
      .tri(x + 26 * flip * s, y - 75 * s, x + 34 * flip * s, y - 90 * s, x + 37 * flip * s, y - 70 * s, body)
      .arc(x - 24 * flip * s, y - 8 * s, 17 * s, Math.PI * 0.9, Math.PI * 1.9, body, 7 * s)
      .c(x + 29 * flip * s, y - 64 * s, 2.4 * s, '#33302a')
      .line(x + 34 * flip * s, y - 56 * s, x + 46 * flip * s, y - 58 * s, '#fff6e6', 1.6 * s)
      .line(x + 34 * flip * s, y - 53 * s, x + 45 * flip * s, y - 50 * s, '#fff6e6', 1.6 * s);
    return this;
  }
  flower(x, y, s, petal, centre = '#f6c945') {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      this.e(x + Math.cos(a) * 9 * s, y + Math.sin(a) * 9 * s, 8 * s, 5.5 * s, petal, a);
    }
    this.c(x, y, 5.5 * s, centre);
    return this;
  }
}

/* ------------------------------------------------------------------ level 1 */
function drawCafe(p, alt, t) {
  const A = alt;
  p.r(0, 0, W, H, p.grad(0, 0, 0, 470, [[0, '#a8dcf2'], [0.7, '#d8f0e8'], [1, '#fdf3d8']]));
  // Sun (diff 5: in the copy it has put its sunglasses on)
  const sx = 92, sy = 78;
  p.alpha(0.35).c(sx, sy, 56, '#ffe9a0').alpha(1).c(sx, sy, 38, '#ffd94d');
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + t * 0.05;
    p.line(sx + Math.cos(a) * 46, sy + Math.sin(a) * 46, sx + Math.cos(a) * 58, sy + Math.sin(a) * 58, '#f6b73c', 5);
  }
  p.c(sx - 13, sy - 6, 4, '#8a5a1d').c(sx + 13, sy - 6, 4, '#8a5a1d')
    .arc(sx, sy + 6, 15, Math.PI * 0.15, Math.PI * 0.85, '#8a5a1d', 3.5)
    .c(sx - 24, sy + 8, 7, '#ffb08a').c(sx + 24, sy + 8, 7, '#ffb08a');
  if (A) {
    p.rr(sx - 34, sy - 17, 30, 20, 8, '#2b2b33').rr(sx + 4, sy - 17, 30, 20, 8, '#2b2b33')
      .r(sx - 5, sy - 12, 10, 5, '#2b2b33')
      .alpha(0.5).line(sx - 28, sy - 13, sx - 14, sy + 1, '#ffffff', 4).line(sx + 10, sy - 13, sx + 24, sy + 1, '#ffffff', 4).alpha(1);
  }
  const drift = (t * 6) % 900;
  p.alpha(0.95).cloud(((210 + drift) % 900) - 60, 66, 0.9).cloud(((560 + drift * 0.7) % 900) - 60, 44, 0.65).alpha(1);
  p.bird(300, 96, 1, '#4a6b7a').bird(352, 76, 0.8, '#4a6b7a').bird(660, 70, 0.9, '#4a6b7a');

  // Distant rooftops
  p.poly([[300, 210], [380, 150], [460, 210], [460, 470], [300, 470]], '#f2d8b8');
  p.poly([[288, 214], [380, 142], [472, 214], [448, 214], [380, 162], [312, 214]], '#c97b5a');

  // Left building: the café
  p.r(36, 168, 300, 304, '#fdf0d5').r(36, 168, 300, 14, '#f3ddba');
  p.poly([[22, 172], [186, 104], [350, 172]], '#b6543a');
  p.poly([[22, 172], [186, 104], [350, 172], [330, 172], [186, 118], [42, 172]], '#cf6a49');
  p.r(282, 108, 26, 52, '#c98a6a').r(276, 100, 38, 12, '#a86a4e');
  p.window(66, 198, 62, 78, '#bfe3ec').window(240, 198, 62, 78, '#bfe3ec');
  // Curtains + flower boxes upstairs
  for (const wx of [66, 240]) {
    p.poly([[wx, 198], [wx + 20, 198], [wx + 12, 252], [wx, 262]], '#e88ca0')
      .poly([[wx + 62, 198], [wx + 42, 198], [wx + 50, 252], [wx + 62, 262]], '#e88ca0')
      .rr(wx - 4, 280, 70, 16, 4, '#8a5a3a');
    const rand = rng(wx);
    for (let i = 0; i < 7; i++) p.flower(wx + 6 + i * 9, 278 - rand() * 5, 0.55, ['#e45a7a', '#f2a03d', '#c95fd0'][i % 3]);
  }
  // Sign
  p.rr(96, 300 - 46, 180, 38, 8, '#7a4a2b').rr(102, 260, 168, 26, 6, '#8f5a35')
    .txt('MAPLE CAFÉ', 186, 274, 21, '#ffe9c4');
  // Awning (diff 1: coral stripes become teal)
  const stripe = A ? '#1f7a72' : '#e05a3a';
  for (let i = 0; i < 10; i++) {
    const x = 52 + i * 27;
    p.poly([[x, 296], [x + 27, 296], [x + 31, 330], [x - 4, 330]], i % 2 ? '#fff6e6' : stripe);
    p.e(x + 13.5, 330, 15.5, 8, i % 2 ? '#fff6e6' : stripe);
  }
  // Café window and door
  p.window(66, 344, 128, 104, '#cfe9e2');
  p.alpha(0.85).c(112, 392, 17, '#f2c14e').r(96, 408, 32, 8, '#b6543a')
    .c(158, 402, 11, '#e88ca0').alpha(1);
  p.rr(228, 340, 66, 132, 6, '#1f7a72').window(240, 354, 42, 56, '#cfe9e2', '#fff6e6', false)
    .c(284, 424, 5, '#f2c14e');
  // Chalkboard
  p.poly([[318, 472], [330, 408], [356, 408], [362, 472]], '#5a4632')
    .poly([[324, 462], [333, 416], [350, 416], [354, 462]], '#33514a')
    .txt('~', 341, 434, 20, '#fff6e6').txt('☕', 341, 452, 15, '#fff6e6');

  // Right building: blue house with a clock (diff 3: the clock tells another time)
  p.r(486, 150, 286, 322, '#bcd9e8').r(486, 150, 286, 14, '#a3c8de');
  p.poly([[470, 154], [629, 84], [788, 154]], '#5a7a9a');
  p.poly([[470, 154], [629, 84], [788, 154], [766, 154], [629, 100], [492, 154]], '#6d90b0');
  p.window(516, 196, 56, 72, '#dff2f7').window(686, 196, 56, 72, '#dff2f7')
    .window(516, 316, 56, 72, '#dff2f7').window(686, 316, 56, 72, '#dff2f7');
  for (const wx of [516, 686]) {
    p.rr(wx - 4, 272, 64, 15, 4, '#8a5a3a');
    for (let i = 0; i < 6; i++) p.flower(wx + 5 + i * 10, 270, 0.5, ['#f2a03d', '#e45a7a'][i % 2]);
  }
  p.rr(604, 392, 58, 80, 26, '#7a4a2b').c(650, 436, 4.5, '#f2c14e')
    .ring(633, 414, 15, '#4d8f4a', 7);
  for (let i = 0; i < 5; i++) { const a = i * 1.26; p.c(633 + Math.cos(a) * 15, 414 + Math.sin(a) * 15, 4, '#e45a7a'); }
  // Clock
  p.c(629, 228, 40, '#fff6e6').ring(629, 228, 40, '#7a4a2b', 6);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    p.c(629 + Math.cos(a) * 31, 228 + Math.sin(a) * 31, i % 3 === 0 ? 3.4 : 1.8, '#7a4a2b');
  }
  const hourA = A ? -Math.PI / 2 + (7.17 / 12) * Math.PI * 2 : -Math.PI / 2 + (10.17 / 12) * Math.PI * 2;
  const minA = -Math.PI / 2 + (10 / 60) * Math.PI * 2;
  p.line(629, 228, 629 + Math.cos(hourA) * 19, 228 + Math.sin(hourA) * 19, '#2b2118', 5)
    .line(629, 228, 629 + Math.cos(minA) * 28, 228 + Math.sin(minA) * 28, '#2b2118', 3.5)
    .c(629, 228, 4, '#c4502e');

  // Tree and bench in the middle (diff 2: the cat on the bench has wandered off)
  p.tree(408, 478, 1.06);
  const randA = rng(7);
  for (let i = 0; i < 9; i++) p.c(408 + (randA() - 0.5) * 170, 478 - 120 - randA() * 110, 6, '#e05a3a');
  p.r(352, 440, 112, 9, '#8a5a3a').r(352, 458, 112, 8, '#8a5a3a')
    .r(358, 449, 8, 26, '#6b4630').r(450, 449, 8, 26, '#6b4630')
    .r(352, 424, 112, 7, '#9a6a44').r(356, 431, 6, 12, '#6b4630').r(454, 431, 6, 12, '#6b4630');
  if (!A) p.cat(398, 441, 0.82, '#5a5a66', 1);
  p.lamp(322, 486, 0.92, false);

  // Bunting from café roof to tree to blue house
  const bunt = (x0, y0, x1, y1, sag) => {
    const cols = ['#e05a3a', '#f2c14e', '#1f7a72', '#e88ca0', '#5a90c9'];
    let px = x0, py = y0;
    for (let i = 1; i <= 24; i++) {
      const f = i / 24, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f + Math.sin(f * Math.PI) * sag;
      p.line(px, py, x, y, '#7a6a55', 1.8); px = x; py = y;
    }
    for (let i = 0; i < 7; i++) {
      const f = (i + 0.5) / 7, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f + Math.sin(f * Math.PI) * sag;
      p.tri(x - 11, y, x + 11, y, x, y + 24, cols[i % cols.length]);
    }
  };
  bunt(120, 128, 408, 268, 34);
  bunt(408, 268, 700, 122, 34);

  // Sidewalk, street, cobbles
  p.r(0, 472, W, 34, '#e8dcc4').r(0, 502, W, 5, '#c9b48c');
  p.r(0, 507, W, 93, '#b8a88e');
  const randC = rng(31);
  for (let i = 0; i < 90; i++) {
    p.e(randC() * W, 516 + randC() * 78, 17 + randC() * 14, 6 + randC() * 4, randC() > 0.5 ? '#c2b198' : '#ab9a7e');
  }
  p.alpha(0.5);
  for (let i = 0; i < 6; i++) p.r(40 + i * 132, 552, 64, 8, '#fdf3d8');
  p.alpha(1);

  // Café tables
  for (const tx of [118, 262]) {
    p.e(tx, 492, 40, 9, 'rgba(90,60,30,0.18)');
    p.r(tx - 3, 458, 6, 34, '#6b4630').e(tx, 458, 34, 10, '#e2cfa9').e(tx, 455, 34, 10, '#fff6e6');
    p.rr(tx - 16, 440, 13, 11, 3, '#e05a3a').rr(tx + 8, 442, 11, 9, 3, '#1f7a72');
    p.arc(tx - 10, 434, 5, Math.PI * 1.1, Math.PI * 1.9, 'rgba(255,255,255,0.85)', 2.4);
    p.rr(tx - 52, 462, 26, 6, 3, '#8a5a3a').r(tx - 50, 468, 5, 22, '#6b4630').r(tx - 32, 468, 5, 22, '#6b4630');
    p.rr(tx + 28, 462, 26, 6, 3, '#8a5a3a').r(tx + 31, 468, 5, 22, '#6b4630').r(tx + 47, 468, 5, 22, '#6b4630');
  }
  // Planters
  for (const px of [52, 452, 742]) {
    p.poly([[px - 20, 472], [px + 20, 472], [px + 15, 500], [px - 15, 500]], '#b6543a');
    p.c(px - 12, 464, 13, '#5da354').c(px + 12, 464, 13, '#4d8f4a').c(px, 454, 15, '#6fb463');
    p.flower(px - 10, 458, 0.6, '#e45a7a').flower(px + 11, 462, 0.6, '#f2c14e');
  }

  // Bicycle leaning by the blue house (diff 4: repainted blue in the copy)
  const bike = A ? '#2e6fb0' : '#c0392b';
  const bx = 702, by = 502;
  p.e(bx + 6, by + 6, 78, 9, 'rgba(90,60,30,0.18)');
  p.ring(bx - 46, by - 26, 27, '#3a3a42', 4).ring(bx + 52, by - 26, 27, '#3a3a42', 4)
    .c(bx - 46, by - 26, 4, '#3a3a42').c(bx + 52, by - 26, 4, '#3a3a42');
  for (const wx of [bx - 46, bx + 52]) for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4;
    p.line(wx - Math.cos(a) * 25, by - 26 - Math.sin(a) * 25, wx + Math.cos(a) * 25, by - 26 + Math.sin(a) * 25, 'rgba(90,90,100,0.55)', 1.6);
  }
  p.line(bx - 46, by - 26, bx - 8, by - 72, bike, 5).line(bx - 8, by - 72, bx + 38, by - 76, bike, 5)
    .line(bx + 38, by - 76, bx + 52, by - 26, bike, 5).line(bx - 8, by - 72, bx + 6, by - 30, bike, 5)
    .line(bx + 6, by - 30, bx + 38, by - 76, bike, 5).line(bx + 6, by - 30, bx - 46, by - 26, bike, 4)
    .line(bx - 8, by - 72, bx - 12, by - 84, '#3a3a42', 4).rr(bx - 26, by - 90, 28, 8, 4, '#6b4630')
    .line(bx + 38, by - 76, bx + 44, by - 92, '#3a3a42', 4)
    .arc(bx + 44, by - 92, 11, Math.PI * 0.9, Math.PI * 1.9, '#3a3a42', 4)
    .poly([[bx + 44, by - 78], [bx + 76, by - 78], [bx + 70, by - 56], [bx + 50, by - 56]], '#c99a5a');
  p.flower(bx + 56, by - 82, 0.7, '#e45a7a').flower(bx + 68, by - 84, 0.65, '#f2c14e').c(bx + 62, by - 76, 8, '#5da354');
}

/* ------------------------------------------------------------------ level 2 */
function drawPicnic(p, alt, t) {
  const A = alt;
  p.r(0, 0, W, H, p.grad(0, 0, 0, 420, [[0, '#9fd8f0'], [1, '#eaf7dc']]));
  p.alpha(0.35).c(712, 72, 52, '#ffe9a0').alpha(1).c(712, 72, 34, '#ffd94d');
  const drift = (t * 5) % 900;
  p.cloud(((150 + drift) % 900) - 60, 62, 0.85).cloud(((480 + drift * 0.6) % 900) - 60, 96, 0.6);
  p.bird(240, 120, 0.9, '#4a6b7a').bird(300, 100, 0.7, '#4a6b7a');

  // Hills and meadow
  p.e(120, 430, 420, 150, '#a8d88a').e(700, 440, 430, 160, '#97cf7c');
  p.r(0, 428, W, 172, '#8fce74');
  const randG = rng(53);
  for (let i = 0; i < 130; i++) {
    const x = randG() * W, y = 436 + randG() * 156;
    p.line(x, y, x + 2, y - 7 - randG() * 6, randG() > 0.5 ? '#7ab862' : '#a5dd8e', 2);
  }
  // Back fence
  for (let x = 8; x < W; x += 46) p.rr(x, 372, 9, 52, 3, '#c9a876');
  p.r(0, 386, W, 7, '#b89468').r(0, 406, W, 7, '#b89468');
  // Distant trees
  p.tree(660, 392, 0.62).tree(96, 396, 0.5, ['#5da354', '#6fb463', '#4d8f4a']);

  // Willow, left, with a swing
  p.poly([[128, 470], [156, 470], [148, 300], [136, 300]], '#7a5230');
  p.line(142, 320, 84, 250, '#7a5230', 13).line(142, 310, 208, 244, '#7a5230', 12);
  const randW = rng(11);
  for (let i = 0; i < 46; i++) {
    const x = 42 + randW() * 210, len = 120 + randW() * 130;
    const sway = Math.sin(t * 0.9 + x * 0.05) * 4;
    p.line(x, 208 + randW() * 40, x + sway, 208 + len, i % 3 ? '#6fb463' : '#8fce74', 5);
  }
  p.c(142, 216, 74, '#5da354').c(84, 248, 48, '#6fb463').c(204, 246, 50, '#4d8f4a').c(142, 178, 52, '#6fb463');
  const swingA = Math.sin(t * 1.1) * 0.06;
  const swx = 218 + Math.sin(swingA) * 120, swy = 252 + Math.cos(swingA) * 120;
  p.line(218, 252, swx - 20, swy, '#8a7458', 2.5).line(218, 252, swx + 20, swy, '#8a7458', 2.5)
    .rr(swx - 26, swy, 52, 8, 3, '#a8763e');

  // Kite (diff 1: red kite, purple in the copy)
  const kx = 548 + Math.sin(t * 0.7) * 7, ky = 112 + Math.cos(t * 0.9) * 6;
  const kite = A ? '#8e44ad' : '#e0452e';
  p.line(kx, ky + 58, 452, 372, 'rgba(90,80,70,0.6)', 1.6);
  p.poly([[kx, ky - 52], [kx + 38, ky], [kx, ky + 58], [kx - 38, ky]], kite)
    .poly([[kx, ky - 52], [kx + 38, ky], [kx, ky]], 'rgba(255,255,255,0.28)')
    .poly([[kx - 38, ky], [kx, ky + 58], [kx, ky]], 'rgba(0,0,0,0.14)')
    .line(kx - 38, ky, kx + 38, ky, 'rgba(255,255,255,0.7)', 2.5)
    .line(kx, ky - 52, kx, ky + 58, 'rgba(255,255,255,0.7)', 2.5)
    .star(kx, ky, 13, '#ffd94d');
  for (let i = 0; i < 4; i++) {
    const fx = kx - 8 - i * 16 + Math.sin(t * 2 + i) * 4, fy = ky + 72 + i * 24;
    p.tri(fx - 10, fy, fx + 4, fy + 6, fx - 6, fy + 13, ['#f2c14e', '#1f7a72', '#e88ca0', '#5a90c9'][i]);
  }

  // Pond, bottom right, with ducks (diff 2: one duckling has paddled away)
  p.e(648, 522, 168, 62, '#7fc8e8').e(648, 516, 150, 52, '#93d4f0');
  p.alpha(0.55);
  for (let i = 0; i < 7; i++) {
    const y = 492 + i * 11, off = Math.sin(t * 1.4 + i * 1.7) * 8;
    p.arc(560 + off + (i % 3) * 60, y, 20, Math.PI * 0.15, Math.PI * 0.85, '#ffffff', 2.4);
  }
  p.alpha(1);
  const duck = (x, y, s, body) => {
    p.e(x, y, 26 * s, 15 * s, body).c(x + 22 * s, y - 13 * s, 11 * s, body)
      .poly([[x + 30 * s, y - 15 * s], [x + 44 * s, y - 11 * s], [x + 30 * s, y - 7 * s]], '#f28c28')
      .c(x + 25 * s, y - 16 * s, 2.4 * s, '#2b2118')
      .poly([[x - 24 * s, y - 4 * s], [x - 38 * s, y - 14 * s], [x - 20 * s, y + 4 * s]], body)
      .e(x - 2 * s, y - 3 * s, 15 * s, 8 * s, 'rgba(0,0,0,0.13)');
  };
  const bob = Math.sin(t * 1.8) * 2;
  duck(596, 500 + bob, 1, '#ffffff');
  duck(650, 530 - bob, 0.62, '#ffd94d');
  duck(700, 512 + bob * 0.7, 0.62, '#ffd94d');
  if (!A) duck(738, 540 - bob * 0.5, 0.62, '#ffd94d');
  // Reeds and lilies
  for (const rx of [496, 512, 782]) {
    for (let i = 0; i < 4; i++) p.line(rx + i * 6, 540, rx + i * 6 + Math.sin(t + i) * 3, 486 - i * 5, '#4d8f4a', 3.5);
    p.rr(rx + 4, 472, 7, 22, 3, '#8a5a3a');
  }
  p.e(560, 552, 20, 8, '#5da354').flower(560, 546, 0.7, '#e88ca0');
  p.e(730, 486, 17, 7, '#5da354');

  // Sunflowers, right (diff 6: the tall one is missing in the copy)
  const sunflower = (x, y, s) => {
    p.line(x, y, x, y - 74 * s, '#4d8f4a', 5 * s)
      .e(x - 14 * s, y - 34 * s, 15 * s, 7 * s, '#5da354', -0.6)
      .e(x + 14 * s, y - 48 * s, 15 * s, 7 * s, '#5da354', 0.6);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      p.e(x + Math.cos(a) * 17 * s, y - 84 * s + Math.sin(a) * 17 * s, 12 * s, 6 * s, '#f6c945', a);
    }
    p.c(x, y - 84 * s, 14 * s, '#7a4a2b');
    const rr2 = rng(x);
    for (let i = 0; i < 9; i++) p.c(x + (rr2() - 0.5) * 18 * s, y - 84 * s + (rr2() - 0.5) * 18 * s, 2 * s, '#5a3620');
  };
  sunflower(452, 452, 0.8);
  if (!A) sunflower(742, 448, 1.05);
  sunflower(700, 458, 0.72);

  // Picnic blanket (diff 3: red checks become blue)
  const check = A ? '#2e6fb0' : '#d94f3d';
  p.poly([[268, 512], [520, 512], [566, 580], [222, 580]], '#fff6e6');
  p.g.save();
  p.g.beginPath();
  p.g.moveTo(268, 512); p.g.lineTo(520, 512); p.g.lineTo(566, 580); p.g.lineTo(222, 580); p.g.closePath(); p.g.clip();
  for (let i = 0; i < 8; i++) p.r(222 + i * 44, 506, 22, 80, check);
  p.alpha(0.55);
  for (let i = 0; i < 3; i++) p.r(216, 514 + i * 24, 360, 12, check);
  p.alpha(1);
  p.g.restore();
  p.poly([[268, 512], [520, 512], [566, 580], [222, 580]], 'rgba(0,0,0,0)');
  // Basket, cake, jug, plates, book
  p.e(330, 520, 52, 10, 'rgba(60,90,40,0.20)');
  p.poly([[292, 486], [368, 486], [358, 524], [302, 524]], '#c99a5a')
    .rr(288, 476, 84, 14, 6, '#a8763e')
    .arc(330, 478, 30, Math.PI, Math.PI * 2, '#a8763e', 6);
  for (let i = 0; i < 4; i++) p.line(300 + i * 18, 490, 304 + i * 17, 522, 'rgba(122,82,48,0.6)', 3);
  p.e(424, 534, 44, 12, '#ffffff').rr(396, 502, 56, 30, 5, '#fdf0d5').rr(396, 502, 56, 11, 5, '#e88ca0');
  for (let i = 0; i < 4; i++) p.c(406 + i * 13, 498, 6, '#c0392b').line(406 + i * 13, 493, 410 + i * 13, 486, '#4d8f4a', 2);
  p.poly([[486, 492], [512, 492], [518, 530], [480, 530]], 'rgba(255,255,255,0.75)')
    .poly([[486, 506], [513, 506], [518, 530], [480, 530]], '#f6d94d')
    .c(496, 518, 7, '#f2c14e').c(507, 524, 6, '#f2c14e')
    .arc(516, 508, 11, -Math.PI / 2, Math.PI / 2, 'rgba(255,255,255,0.9)', 4);
  p.e(356, 552, 24, 8, '#ffffff').e(356, 550, 15, 5, '#f2d8a0');
  p.e(470, 556, 24, 8, '#ffffff').c(462, 553, 6, '#e05a3a').c(476, 555, 6, '#e05a3a').c(469, 548, 6, '#f28c28');
  p.poly([[262, 548], [300, 540], [306, 562], [268, 570]], '#1f7a72')
    .poly([[266, 550], [298, 543], [302, 560], [270, 567]], '#fff6e6')
    .line(272, 553, 296, 548, '#b8a88e', 2).line(273, 558, 297, 553, '#b8a88e', 2);
  // Straw hat
  p.e(528, 560, 34, 10, '#f2d8a0').e(528, 552, 19, 11, '#eec987').arc(528, 554, 19, Math.PI * 0.05, Math.PI * 0.95, '#e05a3a', 5);

  // Dog (diff 4: its bandana changes colour)
  const dx = 168, dy = 540;
  p.e(dx + 8, dy + 8, 62, 10, 'rgba(60,90,40,0.22)');
  p.e(dx, dy - 26, 46, 27, '#e8c39a').e(dx - 34, dy - 34, 20, 17, '#e8c39a')
    .c(dx + 44, dy - 52, 24, '#f0d0aa')
    .e(dx + 30, dy - 66, 10, 20, '#b07a45', 0.5)
    .e(dx + 62, dy - 44, 15, 10, '#f7e3c4').c(dx + 74, dy - 48, 5, '#3a2e26')
    .c(dx + 50, dy - 58, 3.4, '#2b2118').arc(dx + 60, dy - 38, 8, Math.PI * 0.1, Math.PI * 0.7, '#8a5a3a', 2.5)
    .e(dx + 58, dy - 30, 7, 11, '#e88ca0', 0.3);
  p.poly([[dx + 22, dy - 44], [dx + 48, dy - 36], [dx + 30, dy - 12]], A ? '#8e44ad' : '#1f7a72');
  p.r(dx - 34, dy - 14, 13, 24, '#e8c39a').r(dx + 22, dy - 14, 13, 24, '#e8c39a')
    .e(dx - 28, dy + 11, 11, 6, '#f0d0aa').e(dx + 29, dy + 11, 11, 6, '#f0d0aa');
  const wag = Math.sin(t * 6) * 0.25;
  p.line(dx - 48, dy - 40, dx - 48 - Math.cos(wag) * 34, dy - 40 - 26 - Math.sin(wag) * 20, '#e8c39a', 11);
  p.c(dx - 8, dy - 34, 13, '#c99a6a');

  // Balloons tied to the basket (diff 5: one balloon has floated off)
  const balloon = (x, y, c) => {
    p.line(330, 476, x, y + 34, 'rgba(90,80,70,0.65)', 1.6);
    p.e(x, y, 25, 31, c).tri(x - 5, y + 30, x + 5, y + 30, x, y + 38, c)
      .alpha(0.45).e(x - 9, y - 12, 7, 13, '#ffffff', -0.4).alpha(1);
  };
  const bb = Math.sin(t * 1.3) * 4;
  balloon(268, 392 + bb, '#e0452e');
  balloon(316, 362 - bb, '#f2c14e');
  if (!A) balloon(362, 396 + bb * 0.7, '#1f9a8f');

  // Foreground flowers and butterflies
  const randF = rng(97);
  const cols = ['#e45a7a', '#f2a03d', '#c95fd0', '#ffffff', '#5a90c9'];
  for (let i = 0; i < 42; i++) {
    const x = randF() * W, y = 452 + randF() * 140;
    if (x > 210 && x < 580 && y > 500) continue;
    if (x > 80 && x < 270 && y > 465) continue;
    if (x > 480 && y > 460) continue;
    p.flower(x, y, 0.55 + randF() * 0.4, cols[i % cols.length]);
  }
  const butterfly = (x, y, c) => {
    const flap = 0.45 + Math.abs(Math.sin(t * 9 + x)) * 0.55;
    p.e(x - 11 * flap, y, 12 * flap, 8, c, -0.5).e(x + 11 * flap, y, 12 * flap, 8, c, 0.5)
      .e(x, y + 2, 3, 9, '#3a2e26');
  };
  butterfly(392 + Math.sin(t * 0.8) * 26, 330 + Math.cos(t * 1.1) * 14, '#c95fd0');
  butterfly(120 + Math.cos(t * 0.6) * 20, 356 + Math.sin(t * 1.3) * 12, '#f28c28');
}

/* ------------------------------------------------------------------ level 3 */
function drawHarbor(p, alt, t) {
  const A = alt;
  p.r(0, 0, W, 372, p.grad(0, 0, 0, 372, [[0, '#2c3e70'], [0.45, '#7a5a8e'], [0.78, '#e88a5a'], [1, '#f7c873']]));
  // Stars fading in up top
  const randS = rng(1234);
  for (let i = 0; i < 70; i++) {
    const x = randS() * W, y = randS() * 190;
    p.alpha((0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + i * 2.1))) * (1 - y / 230))
      .c(x, y, randS() > 0.85 ? 2.2 : 1.3, '#fff6e6');
  }
  p.alpha(1);
  // Moon (diff 1: crescent in the original, full in the copy)
  p.alpha(0.25).c(684, 88, 52, '#fdf3d8').alpha(1).c(684, 88, 34, '#fdf3d8');
  p.c(672, 78, 6, '#e8dcc0').c(694, 98, 4.5, '#e8dcc0').c(690, 72, 3.5, '#e8dcc0');
  if (!A) p.c(702, 76, 30, '#4a4a7e');
  p.cloud(180, 70, 0.8, 'rgba(90,80,130,0.55)').cloud(470, 52, 0.6, 'rgba(90,80,130,0.45)');
  // Gulls (diff 6: one gull is missing in the copy)
  p.bird(330, 128, 1.05, '#f7e8d8').bird(392, 104, 0.85, '#f7e8d8');
  if (!A) p.bird(286, 92, 0.75, '#f7e8d8');
  p.bird(560, 150, 0.8, '#f7e8d8');

  // Far headland and shore houses, right (diff 4: one window has gone dark)
  p.poly([[520, 372], [620, 300], [800, 322], [800, 372]], '#4a4468');
  const house = (x, y, w, h, wall, roof, litWindows) => {
    p.r(x, y, w, h, wall).poly([[x - 6, y], [x + w / 2, y - h * 0.55], [x + w + 6, y]], roof);
    litWindows.forEach((lit, i) => {
      const wx = x + 10 + (i % 2) * (w - 34), wy = y + 12 + Math.floor(i / 2) * 30;
      if (lit) p.alpha(0.3).c(wx + 8, wy + 10, 17, '#ffd98a').alpha(1);
      p.r(wx, wy, 16, 20, lit ? '#ffd98a' : '#3c3c58');
      p.r(wx + 7, wy, 2.5, 20, 'rgba(60,45,40,0.7)').r(wx, wy + 9, 16, 2.5, 'rgba(60,45,40,0.7)');
    });
  };
  house(618, 282, 72, 66, '#8a6a72', '#5a3e4e', [true, true, true, A ? false : true]);
  house(706, 300, 62, 52, '#7a7a92', '#4a4468', [true, false, true, true]);
  house(556, 306, 52, 46, '#96705e', '#63424e', [true, true]);

  // Sea
  p.r(0, 372, W, 228, p.grad(0, 372, 0, 600, [[0, '#e8a06a'], [0.25, '#7a6a9e'], [1, '#2e4470']]));
  const randW2 = rng(77);
  for (let i = 0; i < 60; i++) {
    const y = 384 + randW2() * 200, x = randW2() * W, len = 14 + randW2() * 34;
    const shimmer = 0.16 + 0.3 * Math.abs(Math.sin(t * 2 + i * 1.3));
    p.alpha(shimmer).line(x, y, x + len, y, y < 450 ? '#ffd9a0' : '#a8c8e8', 2.4);
  }
  p.alpha(1);
  // Sun path on the water
  p.alpha(0.20).poly([[330, 372], [470, 372], [530, 600], [270, 600]], '#ffd98a').alpha(1);

  // Lighthouse on its rocks (diff 2: red bands become teal)
  p.poly([[30, 470], [90, 402], [210, 402], [258, 470], [258, 520], [30, 520]], '#4a4258');
  p.poly([[60, 470], [110, 420], [180, 424], [216, 470]], '#5d5470');
  p.alpha(0.5);
  for (let i = 0; i < 8; i++) p.arc(52 + i * 28, 492 + (i % 2) * 12, 15, Math.PI * 1.1, Math.PI * 1.9, '#ffffff', 3);
  p.alpha(1);
  const band = A ? '#1f7a72' : '#d94f3d';
  const lhX = 144;
  // Beam, sweeping gently, identical both sides
  const beamA = Math.sin(t * 0.45) * 0.16;
  p.g.save();
  p.g.translate(lhX, 140); p.g.rotate(beamA);
  p.alpha(0.16).poly([[0, 0], [430, -58], [430, 66]], '#ffeeb8').alpha(1);
  p.g.restore();
  for (let i = 0; i < 5; i++) {
    const y0 = 402 - i * 44, w0 = 44 - i * 3.4, w1 = 44 - (i + 1) * 3.4;
    p.poly([[lhX - w0, y0], [lhX + w0, y0], [lhX + w1, y0 - 44], [lhX - w1, y0 - 44]], i % 2 ? band : '#fff6e6');
  }
  p.rr(lhX - 13, 356, 26, 44, 12, '#4a3a30').c(lhX + 7, 380, 3.5, '#f2c14e');
  p.window(lhX - 11, 272, 22, 30, '#ffd98a', '#4a3a30', false);
  p.r(lhX - 34, 176, 68, 10, '#3c3448');
  for (let i = 0; i < 7; i++) p.r(lhX - 32 + i * 10, 158, 3, 20, '#3c3448');
  p.alpha(0.4).c(lhX, 140, 44, '#ffeeb8').alpha(1)
    .rr(lhX - 20, 118, 40, 42, 5, '#ffe9a8').r(lhX - 20, 118, 40, 8, '#3c3448')
    .poly([[lhX - 27, 120], [lhX + 27, 120], [lhX, 92]], '#c4502e').c(lhX, 88, 6, '#c4502e');

  // Sailboat (diff 3: the star on the sail becomes a heart)
  const boatBob = Math.sin(t * 1.2) * 3, bx = 402, by = 438 + boatBob;
  p.e(bx, by + 34, 86, 10, 'rgba(20,30,60,0.35)');
  p.line(bx, by - 128, bx, by + 6, '#6b4630', 5);
  p.poly([[bx + 7, by - 124], [bx + 7, by - 16], [bx + 76, by - 16]], '#fff6e6');
  p.poly([[bx - 7, by - 112], [bx - 7, by - 16], [bx - 58, by - 16]], '#f7e3c4');
  p.line(bx + 7, by - 124, bx + 76, by - 16, 'rgba(160,130,100,0.5)', 2);
  if (A) p.heart(bx + 32, by - 66, 17, '#d94f3d');
  else p.star(bx + 32, by - 66, 21, '#d94f3d');
  p.tri(bx, by - 128, bx + 34, by - 119, bx, by - 109, '#1f7a72');
  p.poly([[bx - 78, by], [bx + 84, by], [bx + 58, by + 30], [bx - 52, by + 30]], '#8a4a34');
  p.r(bx - 78, by - 6, 162, 9, '#a85f42');
  p.c(bx - 30, by - 16, 11, '#f2c49a').poly([[bx - 44, by - 8], [bx - 16, by - 8], [bx - 20, by + 4], [bx - 40, by + 4]], '#f2c14e')
    .arc(bx - 30, by - 20, 12, Math.PI, Math.PI * 2, '#c4502e', 6);

  // Fishing boat, right
  const fx = 618, fy = 466 + Math.cos(t * 1.05) * 2.5;
  p.e(fx, fy + 30, 78, 9, 'rgba(20,30,60,0.35)');
  p.poly([[fx - 72, fy], [fx + 76, fy], [fx + 52, fy + 28], [fx - 48, fy + 28]], '#2e6f6a');
  p.r(fx - 72, fy - 7, 148, 9, '#3a8a84');
  p.rr(fx - 34, fy - 44, 52, 38, 4, '#fff6e6').window(fx - 26, fy - 36, 20, 20, '#ffd98a', '#8a6a55', false)
    .window(fx + 2, fy - 36, 12, 20, '#bfe3ec', '#8a6a55', false)
    .poly([[fx - 40, fy - 44], [fx + 24, fy - 44], [fx + 14, fy - 56], [fx - 30, fy - 56]], '#c4502e');
  p.line(fx + 34, fy - 6, fx + 34, fy - 74, '#6b4630', 4)
    .line(fx + 34, fy - 74, fx + 66, fy - 40, 'rgba(240,230,210,0.7)', 1.8);
  p.alpha(0.35).c(fx + 34, fy - 80, 20, '#ffd98a').alpha(1).c(fx + 34, fy - 80, 6, '#ffe9a8');
  for (let i = 0; i < 3; i++) p.ring(fx - 52 + i * 4, fy + 8 + i * 2, 9 - i * 2, '#e8dcc4', 2.5);

  // Buoy (diff 5: red buoy, yellow in the copy)
  const buoy = A ? '#f2c14e' : '#d94f3d';
  const uy = 512 + Math.sin(t * 1.6 + 2) * 3;
  p.e(520, uy + 26, 34, 7, 'rgba(20,30,60,0.3)');
  p.poly([[496, uy + 22], [544, uy + 22], [532, uy - 12], [508, uy - 12]], buoy)
    .r(502, uy + 2, 36, 9, '#fff6e6')
    .r(516, uy - 30, 8, 20, '#3c3448').c(520, uy - 36, 7, '#ffe9a8');
  p.alpha(0.3).c(520, uy - 36, 18, '#ffeeb8').alpha(1);

  // Dock in the foreground with crates and a lantern (diff 7: lantern unlit in the copy)
  p.poly([[0, 600], [0, 548], [330, 530], [330, 600]], '#6b4a34');
  for (let i = 0; i < 7; i++) p.line(0, 552 + i * 8, 330, 534 + i * 8, 'rgba(40,25,15,0.45)', 2.5);
  for (let i = 0; i < 5; i++) p.line(20 + i * 72, 546 - i * 1, 20 + i * 72, 600, 'rgba(40,25,15,0.35)', 2.5);
  p.r(36, 556, 16, 44, '#54382a').r(268, 542, 16, 58, '#54382a');
  const crate = (x, y, s) => {
    p.r(x, y, 54 * s, 40 * s, '#a8763e').r(x, y, 54 * s, 8 * s, '#8a5f30')
      .line(x, y + 40 * s, x + 54 * s, y, 'rgba(90,60,30,0.65)', 4 * s)
      .line(x, y, x + 54 * s, y + 40 * s, 'rgba(90,60,30,0.65)', 4 * s);
  };
  crate(88, 502, 1); crate(146, 514, 0.85); crate(104, 464, 0.8);
  // Fish in the top crate
  p.e(118, 462, 15, 7, '#a8c8d8', -0.4).tri(104, 468, 94, 458, 96, 472, '#8ab4c8').c(126, 459, 2.2, '#2b2118');
  p.e(140, 466, 13, 6, '#bcd9e8', 0.3).tri(128, 470, 119, 462, 120, 474, '#8ab4c8');
  // Barrels
  for (const [bxx, byy] of [[212, 496], [248, 508]]) {
    p.poly([[bxx - 19, byy], [bxx + 19, byy], [bxx + 23, byy + 26], [bxx + 17, byy + 48], [bxx - 17, byy + 48], [bxx - 23, byy + 26]], '#8a5f30')
      .arc(bxx, byy + 13, 22, Math.PI * 0.08, Math.PI * 0.92, '#54382a', 4)
      .arc(bxx, byy + 36, 21, Math.PI * 0.08, Math.PI * 0.92, '#54382a', 4)
      .e(bxx, byy, 19, 6, '#a8763e');
  }
  p.lamp(300, 540, 1.05, !A, '#2e2a3a');
  // Rope coil and a gull on a post
  for (let i = 0; i < 3; i++) p.e(52, 548 - i * 5, 26 - i * 6, 8 - i * 1.5, '#c9a876');
  p.r(700, 520, 14, 80, '#54382a').r(692, 512, 30, 10, '#6b4a34');
  p.e(707, 500, 20, 12, '#ffffff').c(724, 488, 9, '#ffffff')
    .poly([[731, 486], [746, 490], [731, 494]], '#f28c28').c(726, 486, 2, '#2b2118')
    .e(702, 498, 13, 7, '#d8dee6', -0.3).line(704, 511, 704, 520, '#f28c28', 2.5).line(712, 511, 712, 520, '#f28c28', 2.5);
}

/* ------------------------------------------------------------------ level 4 */
function drawBookshop(p, alt, t) {
  const A = alt;
  p.r(0, 0, W, H, p.grad(0, 0, 0, 600, [[0, '#4a5d54'], [1, '#37483f']]));
  // Wallpaper diamonds
  p.alpha(0.10);
  for (let x = 20; x < W; x += 44) for (let y = 18; y < 470; y += 44) {
    p.poly([[x, y - 9], [x + 9, y], [x, y + 9], [x - 9, y]], '#ffe9c4');
  }
  p.alpha(1);
  // Floor
  p.r(0, 478, W, 122, '#7a5230');
  for (let i = 0; i < 9; i++) p.line(0, 490 + i * 14, W, 490 + i * 14, 'rgba(50,32,18,0.5)', 2.5);
  for (let i = 0; i < 12; i++) p.line(i * 72 + (i % 2) * 30, 478, i * 72 - 26 + (i % 2) * 30, 600, 'rgba(50,32,18,0.35)', 2.5);

  const bookColors = ['#a63d2e', '#2e6f6a', '#c98a2e', '#5a4a8e', '#7a9a4a', '#b05a7a', '#3a6ea8', '#8a5a3a', '#c4502e', '#4a7a5a'];
  const shelf = (x, y, w, rows, seed, special) => {
    p.r(x - 8, y - 10, w + 16, rows * 86 + 26, '#5a3d26');
    p.r(x - 8, y - 10, w + 16, 12, '#6e4c30');
    const rand = rng(seed);
    for (let row = 0; row < rows; row++) {
      const shelfY = y + row * 86;
      p.r(x, shelfY, w, 76, '#4a3220');
      let bx = x + 6;
      while (bx < x + w - 18) {
        const bw = 13 + rand() * 13, bh = 52 + rand() * 20;
        const isSpecial = special && row === special.row && bx >= special.at && !special.done;
        if (isSpecial) special.done = true;
        // Diff 2 lives here: one gold book turns green in the copy.
        const col = isSpecial ? (A ? '#3f7a3a' : '#e9b83b') : bookColors[Math.floor(rand() * bookColors.length)];
        const lean = rand() > 0.92 ? 0.16 : 0;
        p.g.save();
        p.g.translate(bx + bw / 2, shelfY + 76);
        p.g.rotate(lean);
        p.r(-bw / 2, -bh, bw, bh, col);
        p.r(-bw / 2 + 2.5, -bh + 7, bw - 5, 3, 'rgba(255,240,210,0.75)');
        p.r(-bw / 2 + 2.5, -16, bw - 5, 3, 'rgba(255,240,210,0.55)');
        if (isSpecial) p.star(0, -bh / 2, 7, A ? '#ffe9c4' : '#7a4a2b');
        p.g.restore();
        bx += bw + 2.5 + (rand() > 0.9 ? 14 : 0);
      }
      p.r(x - 4, shelfY + 76, w + 8, 10, '#6e4c30');
    }
  };
  shelf(34, 66, 208, 4, 41, null);
  const special = { row: 1, at: 636, done: false };
  shelf(558, 66, 208, 4, 97, special);

  // Rolling ladder against the left shelves (diff 7: it has rolled sideways)
  const ladX = A ? 196 : 172;
  p.line(ladX, 478, ladX + 44, 128, '#a8763e', 8).line(ladX + 40, 478, ladX + 84, 128, '#a8763e', 8);
  for (let i = 0; i < 8; i++) {
    const f = i / 7, y = 452 - f * 300;
    p.line(ladX + 4 + f * 42, y, ladX + 44 + f * 42, y, '#c99a5a', 6);
  }
  p.c(ladX + 2, 486, 9, '#3a2e26').c(ladX + 42, 486, 9, '#3a2e26');

  // Arched window, centre (diff 6: the moon outside has vanished)
  p.poly([[322, 392], [322, 190], [478, 190], [478, 392]], '#2c3e5e');
  p.g.save();
  p.g.beginPath();
  p.g.moveTo(322, 392); p.g.lineTo(322, 196);
  p.g.arc(400, 196, 78, Math.PI, 0);
  p.g.lineTo(478, 392); p.g.closePath(); p.g.clip();
  p.r(318, 110, 164, 286, p.grad(0, 110, 0, 392, [[0, '#1e2c4e'], [1, '#4a5a8e']]));
  const randSt = rng(555);
  for (let i = 0; i < 42; i++) {
    p.alpha(0.4 + 0.6 * Math.abs(Math.sin(t * 1.7 + i * 1.9))).c(326 + randSt() * 148, 122 + randSt() * 230, 1.6, '#fff6e6');
  }
  p.alpha(1);
  if (!A) {
    p.alpha(0.3).c(438, 176, 34, '#fdf3d8').alpha(1).c(438, 176, 21, '#fdf3d8').c(450, 168, 17, '#2a3a63');
  }
  p.poly([[318, 392], [368, 322], [420, 356], [458, 330], [482, 392]], '#22304e');
  p.pine(352, 386, 0.55, '#1c2a44').pine(452, 390, 0.45, '#1c2a44');
  p.g.restore();
  p.arc(400, 196, 80, Math.PI, 0, '#e8dcc4', 9)
    .line(322, 196, 322, 392, '#e8dcc4', 9).line(478, 196, 478, 392, '#e8dcc4', 9)
    .line(400, 118, 400, 392, '#e8dcc4', 6).line(322, 290, 478, 290, '#e8dcc4', 6)
    .r(308, 388, 184, 14, '#6e4c30');
  // Curtains
  for (const [cx, flip] of [[322, 1], [478, -1]]) {
    p.poly([[cx, 128], [cx + 40 * flip, 140], [cx + 30 * flip, 300], [cx + 44 * flip, 392], [cx, 392]], '#8e3b4a');
    p.poly([[cx + 12 * flip, 136], [cx + 24 * flip, 142], [cx + 18 * flip, 300], [cx + 26 * flip, 392], [cx + 12 * flip, 392]], 'rgba(0,0,0,0.18)');
    p.r(cx - 4, 300, 52, 9, '#c98a2e');
  }
  p.line(300, 124, 500, 124, '#c98a2e', 5).c(298, 124, 8, '#c98a2e').c(502, 124, 8, '#c98a2e');
  // Plant on the sill
  p.poly([[356, 362], [388, 362], [382, 390], [362, 390]], '#b6543a');
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.42;
    p.e(372 + Math.cos(a) * 22, 356 + Math.sin(a) * 22, 16, 7, i % 2 ? '#5da354' : '#4d8f4a', a);
  }

  // Clock above the window (diff 1: it tells a different time in the copy)
  p.c(400, 66, 37, '#fdf3d8').ring(400, 66, 37, '#6e4c30', 7);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    p.c(400 + Math.cos(a) * 28, 66 + Math.sin(a) * 28, i % 3 === 0 ? 3 : 1.6, '#6e4c30');
  }
  const hA = -Math.PI / 2 + ((A ? 4.66 : 8.66) / 12) * Math.PI * 2;
  const mA = -Math.PI / 2 + (40 / 60) * Math.PI * 2;
  p.line(400, 66, 400 + Math.cos(hA) * 17, 66 + Math.sin(hA) * 17, '#2b2118', 5)
    .line(400, 66, 400 + Math.cos(mA) * 25, 66 + Math.sin(mA) * 25, '#2b2118', 3.5)
    .c(400, 66, 4, '#c4502e');

  // Rug
  p.e(400, 542, 238, 46, '#8e3b4a').e(400, 542, 214, 38, '#a84a5a').e(400, 542, 186, 31, '#8e3b4a');
  p.poly([[400, 518], [448, 542], [400, 566], [352, 542]], '#e9b83b');
  p.poly([[400, 530], [424, 542], [400, 554], [376, 542]], '#fdf3d8');
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    p.c(400 + Math.cos(a) * 200, 542 + Math.sin(a) * 34, 4, '#e9b83b');
  }

  // Armchair with a sleeping cat (diff 3: the cat has moved elsewhere)
  const ax = 318, ay = 512;
  p.e(ax + 6, ay + 16, 86, 13, 'rgba(30,20,12,0.35)');
  p.rr(ax - 62, ay - 118, 124, 118, 34, '#7a4a5e');
  p.rr(ax - 50, ay - 106, 100, 96, 26, '#8e5a70');
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) p.c(ax - 34 + i * 23, ay - 88 + j * 28, 3.4, 'rgba(60,30,45,0.55)');
  p.rr(ax - 76, ay - 62, 34, 72, 15, '#7a4a5e').rr(ax + 42, ay - 62, 34, 72, 15, '#7a4a5e');
  p.rr(ax - 48, ay - 34, 96, 36, 13, '#9a6a80');
  p.r(ax - 58, ay + 8, 12, 18, '#5a3d26').r(ax + 46, ay + 8, 12, 18, '#5a3d26');
  if (!A) {
    const cy = ay - 30;
    p.e(ax - 4, cy, 40, 17, '#e8913a').c(ax + 30, cy - 8, 15, '#e8913a')
      .tri(ax + 19, cy - 18, ax + 23, cy - 32, ax + 30, cy - 19, '#e8913a')
      .tri(ax + 33, cy - 20, ax + 40, cy - 32, ax + 43, cy - 17, '#e8913a')
      .arc(ax + 33, cy - 9, 5, Math.PI * 0.1, Math.PI * 0.9, '#7a4a2b', 2.2);
    for (let i = 0; i < 3; i++) p.arc(ax - 24 + i * 16, cy - 8, 9, Math.PI * 1.15, Math.PI * 1.75, '#c96f28', 3.5);
    const tailFlick = Math.sin(t * 1.4) * 5;
    p.arc(ax - 42, cy + 4, 16, Math.PI * 0.7, Math.PI * 1.75, '#e8913a', 7);
    p.c(ax - 54, cy - 12 + tailFlick * 0.3, 5, '#c96f28');
    p.txt('z', ax + 52, cy - 34 + Math.sin(t * 1.2) * 3, 17, 'rgba(255,240,210,0.85)');
    p.txt('z', ax + 64, cy - 50 + Math.sin(t * 1.2 + 1) * 3, 23, 'rgba(255,240,210,0.65)');
  }

  // Side table with a teacup (diff 5: the cup is gone in the copy)
  const tx2 = 448;
  p.e(tx2, 528, 42, 8, 'rgba(30,20,12,0.3)');
  p.r(tx2 - 4, 462, 8, 62, '#5a3d26').e(tx2, 526, 30, 7, '#5a3d26').e(tx2, 460, 44, 10, '#6e4c30');
  p.poly([[tx2 - 30, 452], [tx2 + 2, 446], [tx2 + 6, 458], [tx2 - 26, 463]], '#2e6f6a')
    .poly([[tx2 - 27, 452], [tx2, 447], [tx2 + 3, 457], [tx2 - 24, 461]], '#fff6e6');
  if (!A) {
    p.e(tx2 + 24, 456, 15, 4.5, '#fff6e6')
      .poly([[tx2 + 12, 440], [tx2 + 36, 440], [tx2 + 32, 454], [tx2 + 16, 454]], '#e88ca0')
      .arc(tx2 + 38, 447, 6, -Math.PI / 2, Math.PI / 2, '#e88ca0', 3.5);
    const steam = Math.sin(t * 2.2) * 2.5;
    p.arc(tx2 + 20 + steam, 430, 6, Math.PI * 1.05, Math.PI * 1.95, 'rgba(255,255,255,0.75)', 2.6)
      .arc(tx2 + 29 - steam, 422, 5, Math.PI * 1.05, Math.PI * 1.95, 'rgba(255,255,255,0.55)', 2.4);
  }

  // Floor lamp (diff 4: switched off in the copy)
  const lx = 522;
  if (!A) p.alpha(0.30).c(lx, 356, 76, '#ffd98a').alpha(1);
  p.e(lx, 528, 30, 7, 'rgba(30,20,12,0.3)').r(lx - 3, 372, 6, 152, '#8a6a3a').e(lx, 526, 24, 6, '#8a6a3a');
  p.poly([[lx - 34, 374], [lx + 34, 374], [lx + 22, 322], [lx - 22, 322]], A ? '#b8a88e' : '#f2c14e');
  p.poly([[lx - 34, 374], [lx + 34, 374], [lx + 30, 360], [lx - 30, 360]], A ? '#a08a6e' : '#e0a83a');

  // Globe (diff 8: its oceans turn purple in the copy)
  const gx = 664, gy = 448;
  p.e(gx, 532, 46, 8, 'rgba(30,20,12,0.3)');
  p.poly([[gx - 34, 530], [gx + 34, 530], [gx + 10, 492], [gx - 10, 492]], '#5a3d26');
  p.arc(gx, gy, 52, Math.PI * 0.62, Math.PI * 1.72, '#c98a2e', 5);
  p.c(gx, gy, 46, A ? '#7a5aa8' : '#3a8ea8');
  p.g.save();
  p.g.beginPath(); p.g.arc(gx, gy, 46, 0, Math.PI * 2); p.g.clip();
  p.e(gx - 18, gy - 16, 24, 15, '#7ab862', -0.4).e(gx + 20, gy + 8, 19, 13, '#8fce74', 0.5)
    .e(gx - 6, gy + 26, 15, 10, '#e8d88a', 0.2).e(gx + 26, gy - 26, 12, 8, '#7ab862', 0.3);
  p.alpha(0.25);
  for (let i = -2; i <= 2; i++) p.e(gx, gy + i * 17, 46, 7, '#ffffff');
  p.alpha(1);
  p.g.restore();
  p.ring(gx, gy, 46, 'rgba(90,61,38,0.55)', 2.5);
  p.line(gx - 20, gy - 50, gx + 20, gy + 50, 'rgba(201,138,46,0.0)', 1);

  // Stack of books and reading glasses, foreground left
  const stackCols = ['#a63d2e', '#2e6f6a', '#c98a2e'];
  stackCols.forEach((c, i) => {
    p.rr(86 + (i % 2) * 8, 512 - i * 21, 92 - i * 8, 20, 3, c)
      .r(92 + (i % 2) * 8, 517 - i * 21, 80 - i * 8, 10, '#fff6e6');
  });
  p.ring(112, 462, 13, '#3a2e26', 3).ring(142, 462, 13, '#3a2e26', 3).line(125, 462, 129, 462, '#3a2e26', 3);
  // Pendant light
  p.line(150, 0, 150, 34, '#2e2a26', 3);
  p.alpha(0.22).c(150, 58, 46, '#ffd98a').alpha(1)
    .poly([[124, 62], [176, 62], [162, 34], [138, 34]], '#2e6f6a').c(150, 66, 8, '#ffe9a8');
}

/* ------------------------------------------------------------------ level 5 */
function drawMarket(p, alt, t) {
  const A = alt;
  p.r(0, 0, W, H, p.grad(0, 0, 0, 600, [[0, '#1c2447'], [0.55, '#33355e'], [1, '#4a3a5e']]));
  const randS = rng(2024);
  for (let i = 0; i < 80; i++) {
    p.alpha(0.3 + 0.7 * Math.abs(Math.sin(t * 1.6 + i * 1.7))).c(randS() * W, randS() * 210, 1.4, '#fff6e6');
  }
  p.alpha(1);
  // Buildings behind, with lit windows (diff 9: one window goes dark)
  const randB = rng(88);
  let bx = -10;
  const buildings = [];
  while (bx < W) {
    const bw = 78 + randB() * 60, bh = 150 + randB() * 110;
    buildings.push([bx, 372 - bh, bw, bh]);
    bx += bw + 6;
  }
  buildings.forEach(([x, y, w, h], bi) => {
    p.r(x, y, w, h, bi % 2 ? '#262c4e' : '#2e3358');
    const randWin = rng(300 + bi);
    for (let row = 0, wy = y + 16; wy < 356; row++, wy += 34) {
      for (let col = 0, wx = x + 12; wx < x + w - 16; col++, wx += 28) {
        const lit = randWin() > 0.45;
        // The marked window: top-right building, first window of its second row.
        const isMarked = bi === buildings.length - 1 && row === 1 && col === 0;
        p.r(wx, wy, 15, 20, isMarked ? (A ? '#232842' : '#ffd98a') : lit ? 'rgba(255,217,138,0.85)' : '#232842');
      }
    }
  });
  // Moon
  p.alpha(0.22).c(84, 66, 44, '#fdf3d8').alpha(1).c(84, 66, 27, '#fdf3d8').c(96, 58, 22, '#232a52');

  // String lights zig-zagging overhead (diff 6: one bulb has changed colour)
  const strings = [
    [[-10, 118], [270, 66], [540, 122], [810, 70]],
    [[-10, 196], [300, 140], [580, 198], [810, 146]],
  ];
  const bulbCols = ['#ffd98a', '#ffb08a', '#ffeeb8', '#ffc4d6'];
  strings.forEach((pts, si) => {
    for (let seg = 0; seg < pts.length - 1; seg++) {
      const [x0, y0] = pts[seg], [x1, y1] = pts[seg + 1];
      let px = x0, py = y0;
      for (let i = 1; i <= 20; i++) {
        const f = i / 20, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f + Math.sin(f * Math.PI) * 26;
        p.line(px, py, x, y, 'rgba(20,18,40,0.8)', 2); px = x; py = y;
      }
      for (let i = 0; i < 9; i++) {
        const f = (i + 0.5) / 9;
        const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f + Math.sin(f * Math.PI) * 26;
        const isMarked = si === 0 && seg === 0 && i === 6;
        const col = isMarked ? (A ? '#3ec6e0' : '#ffd98a') : bulbCols[(i + seg + si) % bulbCols.length];
        const glow = 0.20 + 0.08 * Math.sin(t * 3 + i * 1.3 + seg);
        p.alpha(glow).c(x, y + 9, 15, col).alpha(1)
          .r(x - 2, y, 4, 6, '#2e2a3a').c(x, y + 11, 5.5, col);
      }
    }
  });

  // The big central lantern (diff 1: red in the original, gold in the copy)
  const sway = Math.sin(t * 0.9) * 5;
  p.line(400, 96, 400 + sway, 138, 'rgba(20,18,40,0.85)', 2.5);
  const bigLantern = A ? '#f2b83b' : '#d94f3d';
  p.alpha(0.30).c(400 + sway, 186, 74, bigLantern).alpha(1);
  p.e(400 + sway, 186, 46, 50, bigLantern);
  for (let i = -2; i <= 2; i++) p.e(400 + sway, 186, Math.abs(i) * 17 + 6, 50, 'rgba(0,0,0,0)');
  for (let i = -2; i <= 2; i++) {
    p.arc(400 + sway + i * 17, 186, 50, Math.PI * 0.32, Math.PI * 0.68, 'rgba(120,40,20,0.45)', 2);
    p.arc(400 + sway + i * 17, 186, 50, Math.PI * 1.32, Math.PI * 1.68, 'rgba(120,40,20,0.45)', 2);
  }
  p.txt('福', 400 + sway, 188, 40, '#ffe9c4');
  p.rr(400 + sway - 18, 132, 36, 10, 3, '#7a4a2b').rr(400 + sway - 18, 230, 36, 10, 3, '#7a4a2b');
  for (let i = 0; i < 7; i++) p.line(400 + sway - 12 + i * 4, 240, 400 + sway - 12 + i * 4, 264, '#e9b83b', 2.4);
  // Smaller lanterns flanking it
  const lantern = (x, y, s, col) => {
    const sw = Math.sin(t * 0.9 + x * 0.02) * 3;
    p.line(x, y - 64 * s, x + sw, y - 30 * s, 'rgba(20,18,40,0.85)', 2);
    p.alpha(0.26).c(x + sw, y, 40 * s, col).alpha(1).e(x + sw, y, 26 * s, 30 * s, col);
    p.arc(x + sw, y, 30 * s, Math.PI * 0.3, Math.PI * 0.7, 'rgba(120,40,20,0.4)', 2);
    p.arc(x + sw, y, 30 * s, Math.PI * 1.3, Math.PI * 1.7, 'rgba(120,40,20,0.4)', 2);
    p.rr(x + sw - 11 * s, y - 34 * s, 22 * s, 7 * s, 2, '#7a4a2b')
      .rr(x + sw - 11 * s, y + 27 * s, 22 * s, 7 * s, 2, '#7a4a2b');
    for (let i = 0; i < 5; i++) p.line(x + sw - 7 * s + i * 3.5 * s, y + 34 * s, x + sw - 7 * s + i * 3.5 * s, y + 50 * s, '#e9b83b', 2);
  };
  lantern(150, 206, 1, '#f28c28');
  lantern(652, 206, 1, '#e88ca0');
  lantern(268, 238, 0.72, '#3ec6b8');
  lantern(534, 238, 0.72, '#f2c14e');

  // Ground
  p.r(0, 512, W, 88, '#3a3358');
  const randP = rng(64);
  for (let i = 0; i < 46; i++) p.e(randP() * W, 522 + randP() * 70, 22 + randP() * 20, 6, 'rgba(255,233,196,0.07)');

  const stall = (x, canopyA, canopyB, signDraw) => {
    // Counter and posts
    p.r(x + 8, 300, 9, 216, '#6b4a34').r(x + 203, 300, 9, 216, '#6b4a34');
    p.r(x, 430, 220, 86, '#7a5238').r(x, 430, 220, 12, '#8f6444');
    for (let i = 0; i < 6; i++) p.line(x + 12 + i * 38, 446, x + 12 + i * 38, 512, 'rgba(50,32,18,0.45)', 3);
    // Canopy
    for (let i = 0; i < 8; i++) {
      const cx = x - 14 + i * 31;
      p.poly([[cx, 316], [cx + 31, 316], [cx + 24, 262], [cx + 7, 262]], i % 2 ? canopyB : canopyA);
      p.e(cx + 15.5, 316, 16.5, 9, i % 2 ? canopyB : canopyA);
    }
    p.r(x + 2, 254, 216, 10, '#5a3d26');
    // Hanging sign
    p.line(x + 92, 264, x + 92, 282, '#2e2a3a', 2.5).line(x + 128, 264, x + 128, 282, '#2e2a3a', 2.5);
    p.rr(x + 72, 282, 76, 54, 8, '#fdf3d8').rr(x + 72, 282, 76, 54, 8, 'rgba(0,0,0,0)');
    p.ring(x + 110, 309, 24, '#c4502e', 3);
    signDraw(x + 110, 309);
  };

  // Left stall: noodles (diff 2: its canopy stripes change colour;
  // diff 8: the steam over the pot is gone in the copy)
  stall(28, A ? '#2e8e7a' : '#c4502e', '#fdf3d8', (x, y) => {
    p.arc(x, y + 2, 17, Math.PI * 0.05, Math.PI * 0.95, '#c4502e', 5)
      .line(x - 19, y + 2, x + 19, y + 2, '#c4502e', 4)
      .line(x + 4, y - 4, x + 20, y - 20, '#7a4a2b', 3.5)
      .line(x + 11, y - 2, x + 25, y - 15, '#7a4a2b', 3.5);
  });
  // Steamer baskets and pot
  for (let i = 0; i < 3; i++) p.e(96, 424 - i * 17, 40, 11, '#d8b078').e(96, 418 - i * 17, 40, 10, '#e8c48e');
  p.e(96, 368, 34, 12, '#c99a5a');
  for (let i = 0; i < 5; i++) p.c(76 + i * 10, 364 - (i % 2) * 4, 7, '#fff6e6');
  p.poly([[168, 430], [236, 430], [228, 388], [176, 388]], '#8a94a4').e(202, 388, 27, 8, '#aab4c2')
    .e(202, 386, 21, 6, '#e8a06a');
  if (!A) {
    for (let i = 0; i < 4; i++) {
      const rise = ((t * 20 + i * 24) % 78);
      const px2 = 190 + (i % 2) * 22 + Math.sin(t * 2 + i * 2.1) * 5;
      p.alpha(0.85 * (1 - rise / 92))
        .c(px2, 374 - rise, 8 + rise * 0.14, '#ffffff')
        .c(px2 + 9, 368 - rise, 6 + rise * 0.11, '#ffffff');
    }
    p.alpha(1);
  }
  // Bowls and jars on the counter
  for (let i = 0; i < 3; i++) {
    p.arc(56 + i * 34, 452, 14, Math.PI * 0.05, Math.PI * 0.95, ['#3ec6b8', '#e88ca0', '#f2c14e'][i], 6);
  }
  p.rr(196, 448, 18, 26, 4, '#c0392b').rr(220, 454, 14, 20, 4, '#2e8e7a');

  // Right stall: fruit (diff 3: oranges become lemons;
  // diff 4: the fish on its sign becomes a star)
  stall(552, '#7a4a8e', '#fdf3d8', (x, y) => {
    if (A) p.star(x, y, 19, '#7a4a8e');
    else {
      p.e(x - 3, y, 19, 10, '#2e8e7a')
        .tri(x + 13, y, x + 26, y - 11, x + 26, y + 11, '#2e8e7a')
        .c(x - 12, y - 3, 2.6, '#fdf3d8')
        .arc(x - 4, y, 9, Math.PI * 1.3, Math.PI * 1.7, '#1f6a5c', 2.5);
    }
  });
  const fruitPile = (x, y, col, leafCol) => {
    const rows = [5, 4, 3];
    rows.forEach((n, row) => {
      for (let i = 0; i < n; i++) {
        const fx2 = x + (i - (n - 1) / 2) * 25, fy2 = y - row * 20;
        p.c(fx2, fy2, 13.5, col).alpha(0.4).c(fx2 - 4, fy2 - 5, 4, '#ffffff').alpha(1)
          .e(fx2 + 4, fy2 - 13, 6, 3.5, leafCol, -0.5);
      }
    });
    p.poly([[x - 66, y + 14], [x + 66, y + 14], [x + 56, y + 34], [x - 56, y + 34]], '#a8763e');
  };
  fruitPile(636, 404, A ? '#f2d13b' : '#f28c28', '#4d8f4a');
  // Melons and apples beside it
  for (let i = 0; i < 3; i++) {
    p.e(730 + (i % 2) * 30, 418 - Math.floor(i / 2) * 26, 21, 16, '#3f7a4a');
    p.arc(730 + (i % 2) * 30, 418 - Math.floor(i / 2) * 26, 15, Math.PI * 0.4, Math.PI * 0.6, '#2e5d38', 3);
  }
  for (let i = 0; i < 4; i++) p.c(576 + i * 19, 462 - (i % 2) * 8, 10, '#d94f3d').line(576 + i * 19, 453 - (i % 2) * 8, 578 + i * 19, 446 - (i % 2) * 8, '#6b4630', 2.5);
  p.rr(700, 452, 62, 30, 5, '#8a5f30');
  for (let i = 0; i < 3; i++) p.c(716 + i * 17, 450, 9, '#c95fd0');

  // Middle stall, further back: toys and pinwheels
  p.r(330, 452, 140, 64, '#6e4c30').r(330, 452, 140, 10, '#7f5a3a');
  for (let i = 0; i < 6; i++) {
    const cx = 318 + i * 28;
    p.poly([[cx, 372], [cx + 28, 372], [cx + 22, 330], [cx + 6, 330]], i % 2 ? '#fdf3d8' : '#2e8e7a');
    p.e(cx + 14, 372, 15, 8, i % 2 ? '#fdf3d8' : '#2e8e7a');
  }
  p.r(336, 322, 128, 9, '#5a3d26').r(340, 372, 8, 84, '#6b4a34').r(452, 372, 8, 84, '#6b4a34');
  const pinwheel = (x, y, s, cols) => {
    p.line(x, y, x, y + 52 * s, '#c9a876', 3);
    const rot = t * 2.4 + x;
    for (let i = 0; i < 4; i++) {
      const a = rot + (i * Math.PI) / 2;
      p.tri(x, y, x + Math.cos(a) * 22 * s, y + Math.sin(a) * 22 * s,
        x + Math.cos(a + 0.7) * 15 * s, y + Math.sin(a + 0.7) * 15 * s, cols[i % cols.length]);
    }
    p.c(x, y, 4 * s, '#fdf3d8');
  };
  pinwheel(366, 404, 1, ['#e0452e', '#f2c14e', '#3ec6b8', '#e88ca0']);
  pinwheel(436, 398, 0.85, ['#7a4a8e', '#f28c28', '#5a90c9', '#f2d13b']);
  for (let i = 0; i < 4; i++) p.c(352 + i * 32, 444, 11, ['#e0452e', '#f2c14e', '#3ec6b8', '#e88ca0'][i]);

  // People strolling (diff 5: the middle figure's hat changes colour)
  const person = (x, y, s, coat, skin, hatCol) => {
    p.e(x, y + 4, 30 * s, 7 * s, 'rgba(10,10,30,0.4)');
    p.poly([[x - 20 * s, y], [x + 20 * s, y], [x + 14 * s, y - 62 * s], [x - 14 * s, y - 62 * s]], coat);
    p.line(x - 15 * s, y - 56 * s, x - 27 * s, y - 24 * s, coat, 10 * s)
      .line(x + 15 * s, y - 56 * s, x + 27 * s, y - 24 * s, coat, 10 * s);
    p.c(x, y - 78 * s, 15 * s, skin);
    p.e(x, y - 88 * s, 24 * s, 6 * s, hatCol).e(x, y - 94 * s, 14 * s, 10 * s, hatCol);
    p.r(x - 13 * s, y - 2 * s, 10 * s, 8 * s, '#2e2a3a').r(x + 4 * s, y - 2 * s, 10 * s, 8 * s, '#2e2a3a');
  };
  person(286, 566, 1.02, '#3a6ea8', '#f2c49a', '#c4502e');
  person(400, 578, 1.12, '#c94f6a', '#e8b088', A ? '#3ec6b8' : '#f2c14e');
  person(514, 566, 1.02, '#4a7a5a', '#c98a5e', '#7a4a8e');
  // A child holding a lantern
  p.poly([[452, 578], [478, 578], [472, 534], [458, 534]], '#f2a03d')
    .c(465, 520, 12, '#f2c49a').e(465, 510, 15, 7, '#2e2a3a')
    .line(472, 540, 492, 552, '#f2a03d', 8);
  lantern(498, 572, 0.42, '#d94f3d');

  // Cat on a crate, bottom left (diff 7: it has slipped away in the copy)
  p.r(36, 536, 74, 52, '#8a5f30');
  p.line(36, 588, 110, 536, 'rgba(60,38,20,0.6)', 5).line(36, 536, 110, 588, 'rgba(60,38,20,0.6)', 5);
  p.r(36, 536, 74, 10, '#a8763e');
  if (!A) p.cat(70, 538, 0.86, '#3a3a46', 1);
  // Sacks and jars bottom right
  p.e(716, 566, 34, 26, '#c9a876').e(716, 544, 20, 12, '#b89468');
  p.poly([[756, 588], [788, 588], [782, 540], [762, 540]], '#7a9a8e').e(772, 540, 11, 5, '#5d7a6e');
}

/* ------------------------------------------------------------------ level 6 */
function drawVillage(p, alt, t) {
  const A = alt;
  p.r(0, 0, W, H, p.grad(0, 0, 0, 430, [[0, '#8fb8dd'], [0.55, '#c8ddef'], [0.85, '#f7d9b8'], [1, '#fdeeda']]));
  // Low sun, just risen
  p.alpha(0.4).c(660, 150, 66, '#ffe9c4').alpha(1).c(660, 150, 36, '#ffdf9e');
  p.cloud(170, 74, 0.85, 'rgba(255,246,235,0.95)').cloud(460, 52, 0.6, 'rgba(255,246,235,0.9)');
  p.bird(300, 104, 0.85, '#5a7a92').bird(352, 88, 0.7, '#5a7a92');

  // Mountains (diff 9: the little flag on the far peak changes colour)
  p.poly([[-20, 360], [150, 128], [320, 360]], '#8aa8c4');
  p.poly([[150, 128], [196, 196], [172, 210], [150, 188], [126, 212], [104, 196]], '#ffffff');
  p.poly([[220, 360], [420, 168], [620, 360]], '#7a9cbc');
  p.poly([[420, 168], [462, 226], [438, 238], [420, 218], [400, 240], [378, 226]], '#ffffff');
  p.poly([[520, 360], [700, 210], [820, 360]], '#93b2cc');
  p.poly([[700, 210], [734, 258], [714, 268], [700, 252], [684, 270], [666, 258]], '#ffffff');
  p.line(150, 128, 150, 100, '#5a4632', 3.5)
    .poly([[150, 100], [178, 107], [150, 115]], A ? '#2e8e7a' : '#d94f3d');

  // Pine forest band
  const randF2 = rng(4242);
  for (let x = -14; x < W + 20; x += 34) {
    const s = 0.62 + randF2() * 0.4;
    p.pine(x + randF2() * 12, 404 + randF2() * 16, s, randF2() > 0.5 ? '#38624e' : '#2e5546', 'rgba(255,255,255,0.85)');
  }
  // Snowfield
  p.r(0, 400, W, 200, p.grad(0, 400, 0, 600, [[0, '#f4f8fc'], [1, '#dde9f4']]));
  p.e(160, 470, 260, 44, 'rgba(190,214,236,0.5)').e(660, 500, 280, 50, 'rgba(190,214,236,0.45)');
  // Path of trodden snow
  p.poly([[356, 600], [428, 600], [412, 470], [380, 470]], 'rgba(198,220,240,0.75)');
  // Footprints (diff 10: two prints are missing in the copy)
  const prints = [[388, 578], [404, 556], [390, 534], [406, 514], [394, 496]];
  prints.forEach(([x, y], i) => {
    if (A && i >= 3) return;
    p.e(x, y, 6, 10, 'rgba(150,180,210,0.85)', i % 2 ? 0.25 : -0.25);
  });

  const cabin = (x, y, w, h, wall, roofCol, windows, doorCol) => {
    p.e(x + w / 2, y + h + 8, w * 0.62, 12, 'rgba(150,180,210,0.45)');
    p.r(x, y, w, h, wall);
    for (let i = 1; i < 5; i++) p.line(x, y + (h / 5) * i, x + w, y + (h / 5) * i, 'rgba(90,60,35,0.35)', 3);
    p.poly([[x - 16, y + 4], [x + w / 2, y - h * 0.62], [x + w + 16, y + 4]], roofCol);
    p.poly([[x - 16, y + 4], [x + w / 2, y - h * 0.62], [x + w + 16, y + 4], [x + w - 2, y + 4],
      [x + w / 2, y - h * 0.62 + 15], [x + 2, y + 4]], '#ffffff');
    windows.forEach(([wx, wy, lit]) => {
      if (lit) p.alpha(0.32).c(wx + 15, wy + 17, 30, '#ffd98a').alpha(1);
      p.window(wx, wy, 30, 34, lit ? '#ffd98a' : '#9fc4de', '#fff6e6');
    });
    p.rr(x + w / 2 - 17, y + h - 62, 34, 62, 14, doorCol).c(x + w / 2 + 9, y + h - 30, 3.5, '#f2c14e');
    return [x + w / 2, y + h - 62];
  };
  // Left cabin (diff 2: one window has gone dark; diff 3: no chimney smoke)
  cabin(86, 356, 168, 112, '#a8763e', '#7a4a34',
    [[104, 386, !A], [196, 386, true]], '#6e3b2e');
  p.r(214, 288, 24, 44, '#8a5a4a').r(208, 282, 36, 10, '#ffffff');
  if (!A) {
    for (let i = 0; i < 4; i++) {
      const rise = ((t * 14 + i * 30) % 96);
      p.alpha(0.78 * (1 - rise / 110))
        .c(226 + Math.sin(t * 1.1 + i * 1.8) * 7 + rise * 0.16, 272 - rise, 10 + rise * 0.19, '#b9c9da');
    }
    p.alpha(1);
  }
  // Wood pile beside it
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 4 - (row === 2 ? 1 : 0); i++) {
      const lx2 = 44 + i * 21 + row * 9, ly2 = 462 - row * 18;
      p.c(lx2, ly2, 10, '#c99a5a').ring(lx2, ly2, 6, '#a8763e', 2).c(lx2, ly2, 2, '#8a5f30');
    }
  }
  p.e(66, 434, 46, 9, '#ffffff');

  // Centre cabin (diff 8: the wreath on its door is gone in the copy)
  const [doorX, doorY] = cabin(322, 384, 150, 104, '#b07a4a', '#6e4232',
    [[340, 412, true], [420, 412, true]], '#2e6f6a');
  if (!A) {
    p.ring(doorX, doorY + 20, 13, '#2e6b46', 7);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      p.c(doorX + Math.cos(a) * 13, doorY + 20 + Math.sin(a) * 13, 3.2, '#d94f3d');
    }
    p.tri(doorX - 8, doorY + 34, doorX, doorY + 30, doorX - 3, doorY + 42, '#d94f3d')
      .tri(doorX + 8, doorY + 34, doorX, doorY + 30, doorX + 3, doorY + 42, '#d94f3d');
  }
  p.r(432, 322, 22, 40, '#8a5a4a').r(426, 316, 34, 10, '#ffffff');
  for (let i = 0; i < 3; i++) {
    const rise = ((t * 13 + i * 34 + 40) % 92);
    p.alpha(0.7 * (1 - rise / 106)).c(443 + Math.sin(t + i * 2) * 6 + rise * 0.14, 306 - rise, 9 + rise * 0.18, '#b9c9da');
  }
  p.alpha(1);

  // Right cabin (diff 6: one icicle fewer under its eaves)
  cabin(586, 368, 172, 108, '#9a6a42', '#75452f',
    [[606, 398, true], [696, 398, true]], '#7a3b4a');
  for (let i = 0; i < 6; i++) {
    if (A && i === 4) continue;
    const ix = 592 + i * 33;
    p.poly([[ix, 374], [ix + 9, 374], [ix + 4.5, 374 + 20 + (i % 3) * 7]], 'rgba(190,226,248,0.95)');
  }
  p.r(624, 302, 23, 42, '#8a5a4a').r(618, 296, 35, 10, '#ffffff');

  // Decorated pine between the cabins (diff 4: one bauble changes colour)
  p.pine(528, 492, 1.28, '#2e6b46', 'rgba(255,255,255,0.9)');
  const baubles = [
    [528, 348, '#f2c14e'], [512, 376, '#d94f3d'], [546, 380, '#3ec6e0'],
    [500, 406, '#e88ca0'], [528, 404, A ? '#3ec6e0' : '#d94f3d'], [556, 408, '#f2c14e'],
  ];
  baubles.forEach(([x, y, c]) => {
    p.alpha(0.35).c(x, y, 13, c).alpha(1).c(x, y, 7, c).alpha(0.6).c(x - 2.5, y - 2.5, 2.2, '#ffffff').alpha(1);
  });
  p.star(528, 294, 15, '#f6c945');

  // Fence with a robin (diff 7: the robin has flown off in the copy)
  for (let x = 18; x < 300; x += 40) {
    p.rr(x, 492, 9, 46, 3, '#8a6a4e').e(x + 4.5, 492, 8, 5, '#ffffff');
  }
  p.r(12, 504, 292, 7, '#7a5c42').r(12, 522, 292, 7, '#7a5c42');
  p.alpha(0.85).r(12, 500, 292, 5, '#ffffff').alpha(1);
  if (!A) {
    const rx = 128, ry = 492;
    p.e(rx, ry - 12, 17, 13, '#8a6a55').e(rx + 8, ry - 10, 10, 10, '#d94f3d')
      .c(rx + 13, ry - 20, 8, '#8a6a55').e(rx + 15, ry - 17, 6, 6, '#d94f3d')
      .poly([[rx + 20, ry - 21], [rx + 31, ry - 18], [rx + 20, ry - 15]], '#3a2e26')
      .c(rx + 15, ry - 22, 1.9, '#2b2118')
      .poly([[rx - 14, ry - 14], [rx - 30, ry - 4], [rx - 12, ry - 4]], '#6e5240')
      .line(rx + 2, ry, rx + 2, ry + 6, '#3a2e26', 2).line(rx + 9, ry, rx + 9, ry + 6, '#3a2e26', 2);
  }

  // Snowman (diff 1: its scarf changes colour)
  const mx = 664, my = 540;
  p.e(mx, my + 6, 56, 11, 'rgba(150,180,210,0.5)');
  p.c(mx, my - 26, 38, '#ffffff').c(mx, my - 82, 27, '#ffffff').c(mx, my - 126, 20, '#ffffff');
  p.alpha(0.35).e(mx + 14, my - 18, 22, 30, '#c8ddef').e(mx + 10, my - 76, 15, 20, '#c8ddef').alpha(1);
  p.c(mx - 7, my - 132, 2.8, '#2b2118').c(mx + 7, my - 132, 2.8, '#2b2118')
    .poly([[mx, my - 128], [mx + 26, my - 123], [mx, my - 119]], '#f28c28')
    .arc(mx, my - 118, 9, Math.PI * 0.15, Math.PI * 0.8, '#8aa8c4', 2.5)
    .c(mx - 13, my - 120, 5, '#ffc4d6').c(mx + 13, my - 120, 5, '#ffc4d6');
  const scarf = A ? '#2e8e7a' : '#d94f3d';
  p.rr(mx - 21, my - 110, 42, 13, 6, scarf)
    .poly([[mx + 8, my - 100], [mx + 24, my - 100], [mx + 20, my - 62], [mx + 6, my - 66]], scarf);
  for (let i = 0; i < 3; i++) p.line(mx + 8 + i * 5, my - 64, mx + 8 + i * 5, my - 56, scarf, 2.6);
  p.c(mx, my - 84, 4, '#2b2118').c(mx, my - 66, 4, '#2b2118').c(mx, my - 36, 4.5, '#2b2118');
  p.line(mx - 24, my - 88, mx - 62, my - 118, '#7a5230', 5)
    .line(mx - 52, my - 110, mx - 66, my - 128, '#7a5230', 3.5)
    .line(mx + 24, my - 88, mx + 60, my - 112, '#7a5230', 5)
    .line(mx + 50, my - 105, mx + 68, my - 118, '#7a5230', 3.5);
  p.rr(mx - 17, my - 152, 34, 7, 3, '#3a3a46').rr(mx - 12, my - 176, 24, 26, 3, '#3a3a46')
    .r(mx - 12, my - 158, 24, 7, '#d94f3d');

  // Sled with a present (diff 5: the present is gone in the copy)
  const sdx = 500, sdy = 548;
  p.e(sdx + 10, sdy + 22, 74, 9, 'rgba(150,180,210,0.5)');
  p.arc(sdx - 58, sdy + 8, 16, Math.PI * 0.9, Math.PI * 1.75, '#8a5a3a', 5)
    .line(sdx - 58, sdy + 20, sdx + 66, sdy + 20, '#8a5a3a', 5)
    .line(sdx - 58, sdy + 20, sdx - 66, sdy - 4, '#8a5a3a', 4);
  for (let i = 0; i < 4; i++) p.rr(sdx - 52 + i * 6, sdy - 2 - i * 0, 108, 7, 3, i % 2 ? '#a8763e' : '#b98a52');
  p.r(sdx - 40, sdy + 5, 7, 14, '#7a5230').r(sdx + 40, sdy + 5, 7, 14, '#7a5230');
  if (!A) {
    p.rr(sdx - 6, sdy - 40, 46, 38, 4, '#c94f6a')
      .r(sdx + 13, sdy - 40, 8, 38, '#f2c14e').r(sdx - 6, sdy - 24, 46, 7, '#f2c14e')
      .e(sdx + 8, sdy - 46, 10, 6, '#f2c14e', -0.5).e(sdx + 26, sdy - 46, 10, 6, '#f2c14e', 0.5);
  }
  // Lantern post (diff 10 is the footprints; this lamp is scenery, lit both sides)
  p.lamp(764, 548, 1.0, true, '#3c4a5a');
  p.lamp(36, 560, 0.9, true, '#3c4a5a');

  // Falling snow, identical on both sides
  const randSnow = rng(31337);
  p.alpha(0.9);
  for (let i = 0; i < 90; i++) {
    const baseX = randSnow() * W, speed = 26 + randSnow() * 40, size = 1.6 + randSnow() * 2.6;
    const y = (randSnow() * H + t * speed) % H;
    const x = baseX + Math.sin(t * 0.9 + i * 1.7) * 12;
    p.c(x, y, size, '#ffffff');
  }
  p.alpha(1);
}

/* ------------------------------------------------------------------ levels */
export const LEVELS = [
  {
    name: 'Morning on Maple Lane',
    sub: 'five things are not quite as they were',
    time: 120,
    draw: drawCafe,
    diffs: [
      { x: 186, y: 312, r: 62, label: 'The café awning changed colour' },
      { x: 398, y: 412, r: 44, label: 'The cat left its bench' },
      { x: 629, y: 228, r: 46, label: 'The clock tells a different time' },
      { x: 708, y: 462, r: 62, label: 'The bicycle was repainted' },
      { x: 92, y: 78, r: 50, label: 'The sun put its sunglasses on' },
    ],
  },
  {
    name: 'Picnic in Willow Park',
    sub: 'six small changes among the sandwiches',
    time: 130,
    draw: drawPicnic,
    diffs: [
      { x: 548, y: 112, r: 52, label: 'The kite changed colour' },
      { x: 738, y: 532, r: 42, label: 'A duckling paddled away' },
      { x: 394, y: 546, r: 64, label: 'The blanket checks changed colour' },
      { x: 204, y: 512, r: 44, label: 'The dog got a new bandana' },
      { x: 362, y: 396, r: 46, label: 'A balloon floated off' },
      { x: 742, y: 364, r: 52, label: 'The tall sunflower is missing' },
    ],
  },
  {
    name: 'Harbor Lights at Dusk',
    sub: 'seven changes before the boats come in',
    time: 140,
    draw: drawHarbor,
    diffs: [
      { x: 684, y: 88, r: 48, label: 'The moon filled itself in' },
      { x: 144, y: 292, r: 62, label: 'The lighthouse bands changed colour' },
      { x: 434, y: 372, r: 50, label: 'The sail emblem changed' },
      { x: 674, y: 334, r: 42, label: 'A shore-house window went dark' },
      { x: 520, y: 500, r: 46, label: 'The buoy was repainted' },
      { x: 286, y: 92, r: 42, label: 'A gull flew away' },
      { x: 300, y: 414, r: 50, label: 'The dock lantern went out' },
    ],
  },
  {
    name: 'The Old Bookshop',
    sub: 'eight quiet changes among the shelves',
    time: 150,
    draw: drawBookshop,
    diffs: [
      { x: 400, y: 66, r: 46, label: 'The clock tells a different time' },
      { x: 674, y: 194, r: 44, label: 'A gold book turned green' },
      { x: 314, y: 478, r: 54, label: 'The cat left the armchair' },
      { x: 522, y: 348, r: 52, label: 'The reading lamp was switched off' },
      { x: 472, y: 442, r: 42, label: 'The teacup was taken away' },
      { x: 438, y: 176, r: 46, label: 'The moon vanished from the window' },
      { x: 214, y: 310, r: 58, label: 'The ladder rolled sideways' },
      { x: 664, y: 448, r: 54, label: 'The globe\u2019s oceans turned purple' },
    ],
  },
  {
    name: 'Night Market',
    sub: 'nine changes in the lantern light',
    time: 160,
    draw: drawMarket,
    diffs: [
      { x: 400, y: 186, r: 62, label: 'The great lantern changed colour' },
      { x: 138, y: 290, r: 64, label: 'The noodle stall canopy changed' },
      { x: 636, y: 386, r: 60, label: 'The oranges became lemons' },
      { x: 662, y: 309, r: 46, label: 'The sign\u2019s fish became a star' },
      { x: 400, y: 474, r: 48, label: 'A hat changed colour' },
      { x: 192, y: 108, r: 42, label: 'One string-light bulb changed colour' },
      { x: 72, y: 500, r: 50, label: 'The cat left its crate' },
      { x: 202, y: 352, r: 50, label: 'The steam stopped rising' },
      { x: 731, y: 224, r: 44, label: 'A window above the market went dark' },
    ],
  },
  {
    name: 'Snowy Village, First Light',
    sub: 'ten subtle changes in the snow',
    time: 180,
    draw: drawVillage,
    diffs: [
      { x: 664, y: 452, r: 52, label: 'The snowman\u2019s scarf changed colour' },
      { x: 119, y: 403, r: 44, label: 'A cabin window went dark' },
      { x: 226, y: 232, r: 54, label: 'The chimney smoke stopped' },
      { x: 528, y: 404, r: 42, label: 'A bauble changed colour' },
      { x: 517, y: 526, r: 50, label: 'The present left the sled' },
      { x: 728, y: 388, r: 46, label: 'An icicle fell' },
      { x: 128, y: 476, r: 46, label: 'The robin flew away' },
      { x: 397, y: 446, r: 44, label: 'The wreath left the door' },
      { x: 162, y: 108, r: 44, label: 'The peak flag changed colour' },
      { x: 400, y: 505, r: 48, label: 'Two footprints are missing' },
    ],
  },
];
