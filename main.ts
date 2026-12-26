// Hamster vs. Croissant: The Wordless Rescue
// One wordless comedy picture, drawn offline by a dependency-free software
// rasteriser + PNG encoder written here. Output: /output/entry.png
// (override with ENTRY_OUT), 1024x1024, absolutely no text in the image.
//
// The gag, left to right: a tiny hamster door glows at the far end of the
// kitchen counter; a very small hamster in a red headband leans back at
// forty degrees, feet skidding, hauling on a rope tied round the horn of a
// croissant roughly nine times its size. Crumbs and floury pawprints trail
// behind the pastry from the plate it escaped. Sweat, gritted teeth and
// puffed cheeks do all the talking.

import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// Render at 2x and box-downsample for clean anti-aliased edges.
const S = 2, W = 1024 * S, H = 1024 * S;
const px = new Uint8Array(W * H * 3);

type RGB = [number, number, number];
const C = {
  wallTop: [252, 231, 198] as RGB, wallBot: [244, 199, 152] as RGB,
  tile: [214, 226, 205] as RGB, tileLine: [188, 204, 180] as RGB,
  counterTop: [196, 138, 86] as RGB, counterBot: [158, 102, 58] as RGB,
  counterFront: [128, 80, 44] as RGB, woodLine: [140, 92, 52] as RGB,
  ink: [58, 38, 28] as RGB, cream: [255, 246, 226] as RGB,
  crustHi: [244, 178, 92] as RGB, crust: [222, 138, 58] as RGB,
  crustDark: [176, 96, 36] as RGB, crustDeep: [138, 68, 26] as RGB,
  flake: [252, 214, 150] as RGB,
  fur: [232, 150, 76] as RGB, furDark: [198, 112, 48] as RGB,
  belly: [255, 240, 214] as RGB, pink: [244, 164, 158] as RGB,
  red: [206, 52, 52] as RGB, redDark: [164, 36, 42] as RGB,
  rope: [150, 116, 72] as RGB, ropeDark: [112, 84, 48] as RGB,
  sweat: [110, 190, 238] as RGB, shadow: [96, 54, 30] as RGB,
  sage: [110, 146, 104] as RGB, sageDark: [82, 116, 78] as RGB,
  jam: [176, 44, 62] as RGB, glass: [226, 238, 240] as RGB,
  glow: [255, 214, 130] as RGB, doorWood: [146, 96, 56] as RGB,
};

function blend(x: number, y: number, c: RGB, a = 1) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = px[i] * (1 - a) + c[0] * a;
  px[i + 1] = px[i + 1] * (1 - a) + c[1] * a;
  px[i + 2] = px[i + 2] * (1 - a) + c[2] * a;
}
const mix = (a: RGB, b: RGB, t: number): RGB =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function vGradient(y0: number, y1: number, top: RGB, bot: RGB) {
  for (let y = Math.floor(y0 * S); y < y1 * S; y++) {
    const t = (y / S - y0) / Math.max(1, y1 - y0);
    const c = mix(top, bot, t);
    for (let x = 0; x < W; x++) blend(x, y, c);
  }
}
// Rotated ellipse with optional vertical shading (light from upper left).
function rellipse(cx: number, cy: number, rx: number, ry: number, rot: number,
                  c: RGB, a = 1, shadeTo?: RGB) {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const R = Math.max(rx, ry) * S;
  for (let y = Math.floor(cy * S - R); y <= cy * S + R; y++)
    for (let x = Math.floor(cx * S - R); x <= cx * S + R; x++) {
      const dx = x / S - cx, dy = y / S - cy;
      const u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry;
      const d = u * u + v * v;
      if (d <= 1) {
        let col = c;
        if (shadeTo) col = mix(c, shadeTo, Math.max(0, Math.min(1, (v + 1) / 2)) * 0.85);
        blend(x, y, col, a);
      }
    }
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1, shadeTo?: RGB) {
  rellipse(cx, cy, rx, ry, 0, c, a, shadeTo);
}
function circle(cx: number, cy: number, r: number, c: RGB, a = 1) { ellipse(cx, cy, r, r, c, a); }
function ring(cx: number, cy: number, rx: number, ry: number, thick: number, c: RGB, a = 1) {
  const R = (Math.max(rx, ry) + thick) * S;
  for (let y = Math.floor(cy * S - R); y <= cy * S + R; y++)
    for (let x = Math.floor(cx * S - R); x <= cx * S + R; x++) {
      const d = Math.hypot((x / S - cx) / rx, (y / S - cy) / ry);
      if (Math.abs(d - 1) * Math.min(rx, ry) <= thick / 2) blend(x, y, c, a);
    }
}
type Pt = [number, number];
function poly(pts: Pt[], c: RGB, a = 1) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs) * S)), x1 = Math.min(W - 1, Math.ceil(Math.max(...xs) * S));
  const y0 = Math.max(0, Math.floor(Math.min(...ys) * S)), y1 = Math.min(H - 1, Math.ceil(Math.max(...ys) * S));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const lx = x / S, ly = y / S;
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > ly) !== (yj > ly) && lx < ((xj - xi) * (ly - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) blend(x, y, c, a);
  }
}
function line(x0: number, y0: number, x1: number, y1: number, thick: number, c: RGB, a = 1) {
  const r = thick / 2, len2 = (x1 - x0) ** 2 + (y1 - y0) ** 2 || 1;
  for (let y = Math.floor((Math.min(y0, y1) - r) * S); y <= (Math.max(y0, y1) + r) * S; y++)
    for (let x = Math.floor((Math.min(x0, x1) - r) * S); x <= (Math.max(x0, x1) + r) * S; x++) {
      const lx = x / S, ly = y / S;
      const t = Math.max(0, Math.min(1, ((lx - x0) * (x1 - x0) + (ly - y0) * (y1 - y0)) / len2));
      if (Math.hypot(lx - (x0 + t * (x1 - x0)), ly - (y0 + t * (y1 - y0))) <= r) blend(x, y, c, a);
    }
}
function bezier(p0: Pt, p1: Pt, p2: Pt, thick: number, c: RGB, a = 1) {
  let prev = p0;
  for (let i = 1; i <= 40; i++) {
    const t = i / 40, u = 1 - t;
    const p: Pt = [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
                   u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]];
    line(prev[0], prev[1], p[0], p[1], thick, c, a);
    prev = p;
  }
}
function rect(x: number, y: number, w: number, h: number, c: RGB, a = 1) {
  poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c, a);
}
function rrect(x: number, y: number, w: number, h: number, r: number, c: RGB, a = 1) {
  rect(x + r, y, w - 2 * r, h, c, a); rect(x, y + r, w, h - 2 * r, c, a);
  for (const [cx, cy] of [[x + r, y + r], [x + w - r, y + r], [x + r, y + h - r], [x + w - r, y + h - r]] as Pt[])
    circle(cx, cy, r, c, a);
}
function arc(cx: number, cy: number, r: number, a0: number, a1: number, thick: number, c: RGB, alpha = 1) {
  let prev: Pt = [cx + r * Math.cos(a0), cy + r * Math.sin(a0)];
  const steps = 48;
  for (let i = 1; i <= steps; i++) {
    const t = a0 + (a1 - a0) * i / steps;
    const p: Pt = [cx + r * Math.cos(t), cy + r * Math.sin(t)];
    line(prev[0], prev[1], p[0], p[1], thick, c, alpha);
    prev = p;
  }
}

// Deterministic pseudo-random for crumbs / flour specks.
let seed = 20261226;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

// ---------- backdrop: warm wall, tiled backsplash, morning window ----------
vGradient(0, 1024, C.wallTop, C.wallBot);
// backsplash tiles
rect(0, 392, 1024, 258, C.tile);
for (let y = 392; y <= 650; y += 43) line(0, y, 1024, y, 3, C.tileLine, 0.8);
for (let row = 0; row < 6; row++)
  for (let x = (row % 2) * 64; x <= 1024; x += 128)
    line(x, 392 + row * 43, x, 392 + (row + 1) * 43, 3, C.tileLine, 0.8);
rect(0, 392, 1024, 10, [240, 226, 196]);
// window, upper left: morning sun, the rescue's deadline light
rrect(56, 48, 300, 300, 18, [146, 96, 56]);
rrect(76, 68, 260, 260, 12, [255, 238, 190]);
circle(150, 140, 44, [255, 196, 84]);
circle(150, 140, 34, [255, 220, 130]);
ellipse(258, 128, 62, 24, [255, 250, 236], 0.9);
ellipse(292, 142, 44, 18, [255, 250, 236], 0.9);
line(206, 68, 206, 328, 12, [146, 96, 56]);
line(76, 198, 336, 198, 12, [146, 96, 56]);
poly([[76, 328], [336, 328], [560, 650], [180, 650]], [255, 236, 180], 0.20); // light spill
// shelf upper right with two jam jars (scale cue, kept quiet)
rect(700, 150, 280, 16, [146, 96, 56]);
for (const [jx, jc] of [[748, C.jam], [846, [232, 150, 52]]] as [number, RGB][]) {
  rrect(jx, 82, 58, 68, 10, C.glass, 0.85);
  rrect(jx + 6, 104, 46, 40, 8, jc);
  rect(jx + 4, 74, 50, 14, C.redDark);
}
// hanging plant from shelf end
line(952, 166, 952, 210, 5, C.sageDark);
ellipse(952, 228, 34, 26, [176, 92, 52]);
for (const [lx, ly, lr] of [[924, 262, 0.7], [952, 282, 0], [980, 262, -0.7], [936, 300, 0.4], [968, 300, -0.4]] as [number, number, number][])
  rellipse(lx, ly, 13, 30, lr, C.sage);

// pendant lamp, centre top: the cozy kitchen's warm heart
line(512, 0, 512, 92, 6, [110, 76, 50]);
poly([[512, 84], [446, 168], [578, 168]], [70, 110, 104]);
poly([[512, 84], [446, 168], [512, 168]], [88, 132, 124]);
ellipse(512, 168, 66, 13, [255, 226, 160]);
circle(512, 178, 17, [255, 240, 196]);
poly([[462, 182], [562, 182], [660, 520], [364, 520]], [255, 232, 176], 0.13);

// ---------- counter ----------
vGradient(650, 940, C.counterTop, C.counterBot);
for (let i = 0; i < 7; i++) { // butcher-block planks in perspective
  const y = 668 + i * 42;
  line(0, y, 1024, y, 4, C.woodLine, 0.55);
}
for (let i = -4; i <= 8; i++) line(512 + i * 110, 650, 512 + i * 175, 940, 4, C.woodLine, 0.35);
rect(0, 940, 1024, 84, C.counterFront);
line(0, 940, 1024, 940, 8, [104, 62, 34]);
// checkered tea towel over the counter edge, bottom right
for (let r = 0; r < 4; r++) for (let col = 0; col < 4; col++)
  rect(836 + col * 34, 940 + r * 21, 34, 21, (r + col) % 2 ? C.cream : [198, 74, 66]);

// ---------- destination: tiny hamster door, far left ----------
ellipse(96, 688, 92, 20, C.shadow, 0.35);
poly([[30, 690], [30, 560], [96, 496], [162, 560], [162, 690]], C.doorWood); // little house front
poly([[18, 566], [96, 488], [174, 566], [156, 566], [96, 506], [36, 566]], C.redDark); // roof
poly([[58, 690], [58, 600], [96, 562], [134, 600], [134, 690]], C.glow); // warm doorway
poly([[68, 690], [68, 608], [96, 578], [124, 608], [124, 690]], [255, 226, 160]);
circle(96, 640, 7, C.doorWood); // knob shadow-side
ellipse(96, 700, 62, 13, C.red); // welcome mat, no words on it
ellipse(96, 700, 46, 9, [222, 92, 84]);
// seed bowl beside the door: what the croissant is being rescued FOR
ellipse(196, 700, 40, 12, C.shadow, 0.3);
poly([[162, 676], [230, 676], [216, 704], [176, 704]], [70, 110, 128]);
ellipse(196, 676, 34, 10, [240, 196, 110]);
for (let i = 0; i < 9; i++) ellipse(172 + rnd() * 48, 670 + rnd() * 8, 6, 3.4, [214, 164, 84]);
// a second, even tinier hamster peeking from the doorway, cheering it home
circle(96, 652, 27, [244, 196, 150]);
circle(76, 630, 11, [232, 170, 120]); circle(116, 630, 11, [232, 170, 120]);
circle(76, 630, 6, C.pink); circle(116, 630, 6, C.pink);
ellipse(96, 664, 17, 13, C.belly);
circle(86, 648, 4.5, C.ink); circle(106, 648, 4.5, C.ink);
circle(96, 658, 4, C.pink);
arc(96, 660, 9, Math.PI * 0.15, Math.PI * 0.85, 3.5, C.ink);
line(120, 664, 140, 640, 11, [244, 196, 150]); // waving paw
circle(142, 637, 8, C.pink);

// ---------- the escape site: empty plate it was stolen from, far right ----------
ellipse(952, 828, 70, 15, C.shadow, 0.3);
ellipse(952, 814, 68, 20, C.cream);
ellipse(952, 812, 48, 13, [234, 222, 198]);
for (let i = 0; i < 8; i++) ellipse(922 + rnd() * 60, 806 + rnd() * 12, 4, 2.6, C.crust, 0.9);

// ---------- THE CROISSANT: enormous, golden, barely budging ----------
// Spine: a smile-arc; fat centre low, horns curling up. Segments taper out.
ellipse(724, 856, 290, 40, C.shadow, 0.30);
const spineC: Pt = [724, 438], spineR = 262;
const segN = 9;
const segs: { x: number; y: number; r: number; ang: number }[] = [];
for (let i = 0; i < segN; i++) {
  const t = i / (segN - 1);                    // 0 = left horn, 1 = right horn
  const ang = Math.PI * (0.93 - 0.86 * t);     // horns curl up, sweep through the bottom
  const x = spineC[0] + spineR * Math.cos(ang);
  const y = spineC[1] + spineR * Math.sin(ang);
  const fat = Math.sin(Math.PI * (0.05 + 0.90 * t));
  segs.push({ x, y, r: 26 + 98 * Math.pow(fat, 1.35), ang });
}
// dark underlay silhouette first so segments read as one pastry
for (const s of segs) rellipse(s.x, s.y + 7, s.r * 1.02, s.r * 0.94, s.ang - Math.PI / 2, C.crustDeep);
// segments, horns first so the fat centre overlaps them
const order = [0, 8, 1, 7, 2, 6, 3, 5, 4];
for (const i of order) {
  const s = segs[i];
  const elong = (i === 0 || i === segN - 1) ? 1.5 : 1; // horn tips stretch, not balls
  rellipse(s.x, s.y, s.r * elong, s.r * 0.92, s.ang - Math.PI / 2, C.crustHi, 1, C.crustDark);
  // toasted ridge on the outer curve
  const ox = s.x + Math.cos(s.ang) * s.r * 0.52, oy = s.y + Math.sin(s.ang) * s.r * 0.48;
  rellipse(ox, oy, s.r * 0.62, s.r * 0.34, s.ang - Math.PI / 2, C.crust, 0.85);
  // flaky highlight
  const hx = s.x - s.r * 0.30, hy = s.y - s.r * 0.42;
  rellipse(hx, hy, s.r * 0.42, s.r * 0.20, s.ang - Math.PI / 2 - 0.5, C.flake, 0.8);
  // segment seams: dark crescent where this roll tucks under the next,
  // plus a pale flaky layer line just inside it
  arc(s.x, s.y, s.r * 0.96, s.ang - 2.35, s.ang - 0.75, Math.max(4, s.r * 0.085), C.crustDeep, 0.5);
  arc(s.x, s.y, s.r * 0.80, s.ang - 2.2, s.ang - 0.9, Math.max(3, s.r * 0.05), C.flake, 0.7);
  arc(s.x, s.y, s.r * 0.96, s.ang + 0.75, s.ang + 2.35, Math.max(4, s.r * 0.085), C.crustDeep, 0.5);
  arc(s.x, s.y, s.r * 0.80, s.ang + 0.9, s.ang + 2.2, Math.max(3, s.r * 0.05), C.flake, 0.7);
}
// buttery sheen + a few loose flakes on top
rellipse(700, 640, 120, 34, -0.25, [255, 226, 160], 0.5);
for (let i = 0; i < 26; i++) {
  const s = segs[Math.floor(rnd() * segN)];
  ellipse(s.x + (rnd() - 0.5) * s.r, s.y - s.r * (0.3 + rnd() * 0.5),
          4 + rnd() * 7, 2.5 + rnd() * 3.5, C.flake, 0.85);
}
// a tiny victory flag already planted in the prize: claimed, not yet home
line(868, 566, 862, 462, 6, [150, 104, 62]);
poly([[862, 462], [924, 480], [864, 502]], C.red);
poly([[862, 462], [924, 480], [863, 482]], [222, 84, 80]);
circle(862, 460, 7, [240, 190, 84]);
// crumbs + flour trail: where it has been dragged from
for (let i = 0; i < 70; i++) {
  const t = rnd();
  const cx = 500 + t * 470, cy = 838 + Math.sin(t * 9) * 16 + (rnd() - 0.5) * 44;
  ellipse(cx, cy, 3 + rnd() * 8, 2.5 + rnd() * 5, rnd() > 0.45 ? C.crust : C.flake, 0.9);
}
for (let i = 0; i < 130; i++) { // flour dusting
  const cx = 380 + rnd() * 620, cy = 790 + rnd() * 110;
  circle(cx, cy, 1.6 + rnd() * 3.2, [255, 250, 238], 0.5);
}

// ---------- rope: tied round the left horn, bar-taut ----------
const horn = segs[1];
// two wrap bands ACROSS the horn (perpendicular to its spine), not a ring
// facing the viewer: they hug the pastry and pinch it slightly
for (const off of [-16, 14]) {
  const bx = horn.x + Math.cos(horn.ang - Math.PI / 2) * off;
  const by = horn.y + Math.sin(horn.ang - Math.PI / 2) * off;
  const pxn = Math.cos(horn.ang), pyn = Math.sin(horn.ang);
  bezier([bx - pxn * horn.r * 0.92, by - pyn * horn.r * 0.92],
         [bx - Math.cos(horn.ang - Math.PI / 2) * 26, by - Math.sin(horn.ang - Math.PI / 2) * 26],
         [bx + pxn * horn.r * 0.92, by + pyn * horn.r * 0.92], 12, C.rope);
  bezier([bx - pxn * horn.r * 0.92, by - pyn * horn.r * 0.92],
         [bx - Math.cos(horn.ang - Math.PI / 2) * 26, by - Math.sin(horn.ang - Math.PI / 2) * 26],
         [bx + pxn * horn.r * 0.92, by + pyn * horn.r * 0.92], 4, C.ropeDark, 0.55);
}
const knot: Pt = [horn.x - horn.r * 0.95, horn.y - 6];
circle(knot[0], knot[1], 15, C.rope);
circle(knot[0], knot[1], 15, C.ropeDark, 0.25);
arc(knot[0], knot[1], 10, 0.4, 4.4, 4, C.ropeDark, 0.8);
const pawGrip: Pt = [392, 648];
// twin taut strands from knot to paws
for (const dy of [-7, 8]) {
  line(knot[0], knot[1] + dy * 0.4, pawGrip[0], pawGrip[1] + dy, 8.5, C.rope);
  line(knot[0], knot[1] + dy * 0.4, pawGrip[0], pawGrip[1] + dy, 3, C.ropeDark, 0.6);
}
for (let i = 1; i < 6; i++) { // rope twist ticks
  const t = i / 6;
  const rx = knot[0] * (1 - t) + pawGrip[0] * t;
  const ry = knot[1] * (1 - t) + pawGrip[1] * t;
  line(rx - 4, ry - 9, rx + 4, ry + 9, 3.5, C.ropeDark, 0.8);
}
// strain vibration marks on the rope
for (const [vx, vy] of [[452, 618], [478, 656], [430, 668]] as Pt[])
  arc(vx, vy, 17, -0.7, 0.7, 5, C.ink, 0.45);

// ---------- THE HAMSTER: tiny, leaning back, giving it everything ----------
// Local frame: origin at feet centre (318, 838), body tilted back (toward -x).
ellipse(322, 846, 104, 20, C.shadow, 0.4);
// skid marks + floury pawprints behind the feet
for (const sy of [840, 858]) bezier([352, sy], [420, sy - 6], [486, sy], 5, [255, 250, 238], 0.45);
for (let i = 0; i < 6; i++)
  ellipse(368 + i * 34, 862 + (i % 2) * 14, 11, 6.5, [255, 250, 238], 0.8);
// tail puff
circle(252, 792, 24, C.belly);
circle(252, 792, 24, C.furDark, 0.18);
// back foot braced, front foot skidding forward
rellipse(282, 838, 34, 15, -0.25, C.pink);
rellipse(366, 846, 36, 15, 0.18, C.pink);
for (const fx of [258, 272, 286]) line(fx, 828, fx - 4, 840, 4, C.ink, 0.5);
for (const fx of [388, 400]) line(fx, 836, fx + 5, 848, 4, C.ink, 0.5);
// legs straining, spread wide against the pull
line(288, 800, 284, 834, 30, C.fur);
line(322, 808, 362, 842, 30, C.fur);
// body: big round teardrop leaning back hard, away from the rope
rellipse(296, 714, 82, 106, 0.78, C.fur, 1, C.furDark);
rellipse(322, 740, 54, 74, 0.78, C.belly);            // cream belly toward the rope
rellipse(254, 652, 38, 62, 0.78, [244, 178, 110], 0.8); // lit back
// head, thrown back, cheeks puffed to bursting
circle(244, 592, 72, C.fur);
ellipse(244, 592, 72, 72, C.fur, 0, C.furDark);
// ears flattened back with effort
rellipse(188, 544, 26, 20, -0.7, C.furDark);
rellipse(190, 546, 15, 11, -0.7, C.pink);
rellipse(274, 524, 24, 18, 0.5, C.furDark);
rellipse(274, 526, 13, 10, 0.5, C.pink);
// red headband + flying knot tails
arc(244, 596, 70, Math.PI * 1.02, Math.PI * 1.98, 22, C.red);
arc(244, 596, 70, Math.PI * 1.02, Math.PI * 1.98, 7, C.redDark, 0.8);
bezier([178, 562], [132, 536], [100, 562], 15, C.red);
bezier([180, 580], [138, 576], [112, 602], 13, C.redDark);
// puffed cheeks
circle(220, 632, 40, C.belly);
circle(288, 618, 36, C.belly);
ellipse(204, 644, 22, 14, [248, 178, 158], 0.85); // blush of effort
ellipse(304, 630, 20, 13, [248, 178, 158], 0.85);
// muzzle + big gritted teeth, bared at the pastry
ellipse(260, 640, 36, 28, C.belly);
rrect(240, 646, 44, 26, 9, [255, 255, 252]);
line(242, 659, 282, 659, 4, C.ink, 0.8); // clenched grin, one seam only
circle(284, 624, 8.5, C.pink); // nose, scrunched
// squeezed-shut eyes + furious determined brows
arc(220, 596, 17, Math.PI * 0.15, Math.PI * 0.95, 7.5, C.ink);
arc(288, 588, 16, Math.PI * 0.1, Math.PI * 0.9, 7.5, C.ink);
line(196, 568, 236, 582, 9.5, C.ink);
line(308, 562, 274, 576, 9.5, C.ink);
// whiskers swept back, short and clear of the face
for (const [wy, bend] of [[622, -9], [634, 0], [646, 8]] as [number, number][])
  bezier([288, wy], [316, wy + bend], [338, wy + bend * 1.5], 2.6, [255, 252, 244], 0.45);
// arms stretched to the rope, paws gripping
line(344, 676, 388, 652, 26, C.fur);
line(330, 700, 386, 664, 24, C.furDark);
circle(392, 650, 17, C.pink);
circle(388, 666, 15, C.pink);
for (const fy of [640, 650, 660]) line(384, fy, 402, fy - 3, 4, C.ink, 0.55);
// sweat flying off in every direction
for (const [sx, sy, sr, rot] of [[196, 500, 15, -0.6], [252, 472, 12, -0.2], [322, 486, 14, 0.4],
                                 [168, 574, 11, -1.0], [356, 540, 10, 0.8]] as [number, number, number, number][]) {
  rellipse(sx, sy, sr * 0.62, sr, rot, C.sweat);
  circle(sx - sr * 0.2, sy - sr * 0.35, sr * 0.24, [230, 246, 255]);
}
// short effort ticks behind the back, clear of the door
for (const [tx, ty, ta] of [[196, 676, 0.5], [186, 716, 0.15], [196, 756, -0.25]] as [number, number, number][])
  line(tx, ty, tx - 30 * Math.cos(ta), ty - 30 * Math.sin(ta), 6, C.ink, 0.4);

// soft warm vignette to finish
for (let y = 0; y < H; y += S) for (let x = 0; x < W; x += S) {
  const d = Math.hypot(x / W - 0.5, y / H - 0.46);
  if (d > 0.52) {
    const a = Math.min(0.30, (d - 0.52) * 0.75);
    for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++)
      blend(x + dx, y + dy, [92, 48, 26], a);
  }
}

// ---------- downsample + PNG encode ----------
const OW = 1024, OH = 1024;
const out = new Uint8Array(OW * OH * 3);
for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
  let r = 0, g = 0, b = 0;
  for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) {
    const i = ((y * S + dy) * W + x * S + dx) * 3;
    r += px[i]; g += px[i + 1]; b += px[i + 2];
  }
  const o = (y * OW + x) * 3, n = S * S;
  out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
}
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const raw = Buffer.alloc(OH * (1 + OW * 3));
for (let y = 0; y < OH; y++) {
  raw[y * (1 + OW * 3)] = 0;
  Buffer.from(out.buffer, y * OW * 3, OW * 3).copy(raw, y * (1 + OW * 3) + 1);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(OW, 0); ihdr.writeUInt32BE(OH, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit truecolour
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', new Uint8Array(0)),
]);
const dest = process.env.ENTRY_OUT || '/output/entry.png';
mkdirSync(dirname(dest), { recursive: true });
writeFileSync(dest, png);
console.log(`wrote ${dest} ${OW}x${OH} ${png.length} bytes`);
if (png.length > 1048576) { console.error('OVER 1 MiB GATE'); process.exit(1); }
