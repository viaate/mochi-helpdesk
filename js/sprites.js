// sprites.js: all the pixel art, drawn with code into small canvases.
// Critters are built from blobs (ellipses and triangles) and get an automatic plum outline.
(function () {
  'use strict';
  const OUT = '#4a3352';
  const EYE = '#3b2b3f', BLUSH = '#ff9fb8', MOUTH = '#b2506e';

  function hex(c) { c = c.replace('#', ''); if (c.length === 3) c = c.split('').map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); }
  function shade(c, amt) { const [r, g, b] = hex(c); const t = amt < 0 ? 0 : 255, p = Math.abs(amt); const f = v => Math.round(v + (t - v) * p).toString(16).padStart(2, '0'); return '#' + f(r) + f(g) + f(b); }

  class Buf {
    // pad adds empty columns on both sides, so the outline pass can wrap around things that fill their full width.
    constructor(w, h, pad) { this.pad = pad || 0; this.w = w + 2 * this.pad; this.h = h; this.p = new Array(this.w * h).fill(null); }
    set(x, y, c) { x = Math.floor(x) + this.pad; y = Math.floor(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.p[y * this.w + x] = c; }
    get(x, y) { x = Math.floor(x) + this.pad; y = Math.floor(y); return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.p[y * this.w + x] : null; }
    rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
    ell(cx, cy, rx, ry, c, only) {
      for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry); y++)
        for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx); x++) {
          const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
          if (dx * dx + dy * dy <= 1 && (!only || this.get(x, y))) this.set(x, y, c);
        }
    }
    poly(pts, c) {
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
        for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
          const px = x + 0.5, py = y + 0.5; let inside = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const [xi, yi] = pts[i], [xj, yj] = pts[j];
            if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
          }
          if (inside) this.set(x, y, c);
        }
    }
    outline(c) {
      const add = [];
      for (let y = 0; y < this.h; y++) for (let x = -this.pad; x < this.w - this.pad; x++)
        if (!this.get(x, y) && (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1))) add.push([x, y]);
      for (const [x, y] of add) this.set(x, y, c || OUT);
      return this;
    }
    canvas(flip) {
      const cv = document.createElement('canvas'); cv.width = this.w; cv.height = this.h;
      const g = cv.getContext('2d');
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        const c = this.p[y * this.w + x]; if (!c) continue;
        g.fillStyle = c; g.fillRect(flip ? this.w - 1 - x : x, y, 1, 1);
      }
      return cv;
    }
  }

  // ---------------- critters ----------------
  const SPECIES = {
    bunny: { fur: ['#f7f1f3', '#ecd5c0', '#d2cbdc'], inner: '#f6b6ca', ears: 'long', tail: 'puff' },
    cat: { fur: ['#f3b27c', '#b3aabf', '#6a5f72'], inner: '#f6b6ca', ears: 'tri', tail: 'cat', nose: '#e07a96' },
    fox: { fur: ['#f39a5b', '#f6f0ea', '#cf7d5c'], inner: '#7a4a3a', ears: 'tri', tail: 'fox', muzzle: '#fff5ea', nose: EYE },
    bear: { fur: ['#ba8765', '#f6efe6', '#856150'], inner: '#e7c6a6', ears: 'round', muzzle: '#ecd2b6', nose: EYE },
    frog: { fur: ['#8fd6a0', '#f6a9c4', '#9ec7f2'], belly: '#e4f7cf', ears: 'frog' },
    panda: { fur: ['#fbfbfb'], dark: '#3f3646', ears: 'round', nose: EYE, panda: true },
    sheep: { fur: ['#f9dcd0'], wool: '#fffaf0', ears: 'side', sheep: true },
    hamster: { fur: ['#f4c88f', '#e8e0d8', '#cfa57f'], inner: '#f6b6ca', ears: 'small', cheeks: '#fff3e2' },
    duck: { fur: ['#ffe27a', '#fbfbfb', '#f7c6db'], beak: '#ff9e57', ears: 'tuft', tail: 'duck' },
    dog: { fur: ['#d39a66', '#f2e3cf', '#8f6a55'], ears: 'floppy', muzzle: '#f6e2c8', nose: EYE, tail: 'dog' },
    owl: { fur: ['#9cc97a', '#b9a3e6', '#c9a47e'], disc: '#f4f7df', ears: 'tufts', beak: '#f2a94a' },
    hedgehog: { fur: ['#f2dcc0', '#f7e8f0', '#e6d2b0'], spikes: '#9a7058', inner: '#f6b6ca', ears: 'small', muzzle: '#fff6ea', nose: EYE },
  };
  const ACC_WHITE = '#fffdf8';

  function critterBuf(spec, dir, frame) {
    const S = SPECIES[spec.species] || SPECIES.bunny;
    const fur = spec.fur || S.fur[0];
    const dark = shade(fur, -0.28), furL = shade(fur, 0.35);
    const shirt = spec.shirt || '#ff9cc2', shirtD = shade(shirt, -0.2);
    const b = new Buf(20, 30);
    const up = dir === 'up', side = dir === 'left' || dir === 'right';
    const bob = frame ? -1 : 0;
    const feetC = S.panda ? S.dark : dark;
    // feet
    if (!side) { b.rect(6, frame === 1 ? 26 : 27, 3, 2, feetC); b.rect(11, frame === 2 ? 26 : 27, 3, 2, feetC); }
    else { const f = frame === 1 ? 1 : frame === 2 ? -1 : 0; b.rect(6 - f, 27, 3, 2, feetC); b.rect(11 + f, 27, 3, 2, feetC); }
    // tails behind the body
    if (side) {
      if (S.tail === 'fox') { b.ell(16.5, 23 + bob, 3.2, 2.2, fur); b.ell(18.4, 22.6 + bob, 1.4, 1.5, '#fffaf2'); }
      if (S.tail === 'cat') b.ell(16, 21 + bob, 1.1, 3.4, fur);
      if (S.tail === 'dog') b.ell(15.8, 21.5 + bob, 1.1, 2.4, fur);
      if (S.tail === 'puff') b.ell(15.3, 24.5 + bob, 1.8, 1.7, '#ffffff');
      if (S.tail === 'duck') b.ell(15.4, 23.5 + bob, 1.8, 1.2, fur);
    }
    // body
    const bx = side ? 10.5 : 10;
    b.ell(bx, 23.5 + bob, side ? 4.3 : 4.7, 3.7, shirt);
    for (let x = 0; x < 20; x++) if (b.get(x, 26 + bob) === shirt) b.set(x, 26 + bob, shirtD);
    if (spec.apron && !up) { if (side) b.rect(6, 21 + bob, 3, 5, ACC_WHITE); else b.ell(10, 24 + bob, 2.8, 2.6, ACC_WHITE); }
    if (spec.badge && dir === 'down') { b.set(8, 21 + bob, '#7aa8ff'); b.rect(8, 22 + bob, 2, 2, '#ffffff'); b.set(9, 22 + bob, '#7aa8ff'); }
    // arms
    const sw = frame === 1 ? -1 : frame === 2 ? 1 : 0;
    if (!side) { b.ell(5.1, 23 + bob + sw, 1.35, 2.1, shirt); b.ell(14.9, 23 + bob - sw, 1.35, 2.1, shirt); b.set(5, 25 + bob + sw, fur); b.set(14, 25 + bob - sw, fur); }
    else { b.ell(10.5 + sw, 23.3 + bob, 1.3, 2.1, shirtD); b.set(10 + sw, 25 + bob, fur); }
    const outfit = spec.outfit || 'tee';
    if (outfit === 'hoodie') {
      if (side) b.ell(13.2, 19.6 + bob, 2.6, 2.4, shirtD); // hood bunched at the back of the neck
      if (dir === 'down') { b.rect(8, 21 + bob, 1, 2, ACC_WHITE); b.rect(11, 21 + bob, 1, 2, ACC_WHITE); b.rect(8, 25 + bob, 4, 1, shirtD); }
      if (side) b.rect(7, 25 + bob, 3, 1, shirtD);
    }
    if (outfit === 'overalls') {
      const den = spec.pantsC || '#7fa6e0', denD = shade(den, -0.2);
      for (let y = 23; y < 28; y++) for (let x = 0; x < 20; x++) { const c = b.get(x, y + bob); if (c === shirt || c === shirtD) b.set(x, y + bob, y >= 26 ? denD : den); }
      if (dir === 'down') { b.rect(8, 22 + bob, 4, 2, den); b.set(7, 21 + bob, den); b.set(12, 21 + bob, den); b.set(8, 23 + bob, '#ffe27a'); b.set(11, 23 + bob, '#ffe27a'); }
      else if (up) { b.set(8, 21 + bob, den); b.set(9, 22 + bob, den); b.set(12, 21 + bob, den); b.set(11, 22 + bob, den); }
      else { b.rect(9, 21 + bob, 1, 2, den); }
    }
    if (up) {
      if (S.tail === 'puff') b.ell(10, 25.5 + bob, 1.9, 1.7, '#ffffff');
      if (S.tail === 'fox') { b.ell(10, 26.2 + bob, 2.8, 2.6, fur); b.ell(10, 28 + bob, 1.6, 1.1, '#fffaf2'); }
      if (S.tail === 'cat') { b.ell(14.6, 21 + bob, 1.1, 3.2, fur); }
      if (S.tail === 'dog') b.ell(10, 25.8 + bob, 1.2, 1.8, fur);
      if (S.tail === 'duck') b.ell(10, 26 + bob, 1.8, 1.3, fur);
      if (spec.apron) { b.set(9, 22 + bob, ACC_WHITE); b.set(11, 22 + bob, ACC_WHITE); b.set(10, 23 + bob, ACC_WHITE); }
    }
    const hx = side ? 9 : 10, hy = 14.5 + bob;
    // ears behind the head
    const earsBehind = () => {
      if (S.ears === 'long') {
        if (side) { b.ell(13.2, hy - 7.5, 1.7, 4.4, shade(fur, -0.08)); b.ell(11, hy - 8, 1.9, 4.6, fur); b.ell(11, hy - 7.7, 0.8, 3.1, S.inner); }
        else for (const ex of [6.5, 13.5]) { b.ell(ex, hy - 8.5, 1.9, 4.6, fur); if (!up) b.ell(ex, hy - 8.2, 0.8, 3.2, S.inner); }
      }
      if (S.ears === 'tri') {
        if (side) { b.poly([[12.8, hy - 11], [8.6, hy - 5], [15.8, hy - 3.5]], fur); b.poly([[12.7, hy - 9], [10.5, hy - 5.4], [14.2, hy - 4.6]], S.inner); }
        else {
          b.poly([[3.4, hy - 11], [2.4, hy - 3], [8.8, hy - 6.4]], fur); b.poly([[16.6, hy - 11], [17.6, hy - 3], [11.2, hy - 6.4]], fur);
          if (!up) { b.poly([[4.1, hy - 8.8], [3.7, hy - 4.6], [7, hy - 6.2]], S.inner); b.poly([[15.9, hy - 8.8], [16.3, hy - 4.6], [13, hy - 6.2]], S.inner); }
        }
      }
      if (S.ears === 'round' || S.ears === 'small') {
        const r = S.ears === 'small' ? 2.1 : 2.7, ec = S.panda ? S.dark : fur, ic = S.panda ? S.dark : S.inner;
        const xs = side ? [12.4] : [4.4, 15.6];
        for (const ex of xs) { b.ell(ex, hy - 6, r, r, ec); if (!up) b.ell(ex, hy - 6, r * 0.45, r * 0.45, ic); }
      }
      if (S.ears === 'frog') { const xs = side ? [6.8] : [6, 14]; for (const ex of xs) b.ell(ex, hy - 5.5, 3.1, 3, fur); }
      if (S.ears === 'tufts') {
        if (side) b.poly([[12.5, hy - 10], [9.5, hy - 5], [14.5, hy - 4]], fur);
        else { b.poly([[3.2, hy - 10], [3, hy - 3], [8, hy - 5.6]], fur); b.poly([[16.8, hy - 10], [17, hy - 3], [12, hy - 5.6]], fur); }
      }
      if (S.ears === 'side') { const xs = side ? [13.5] : [2.6, 17.4]; for (const ex of xs) b.ell(ex, hy + 0.2, 2.3, 1.2, fur); }
      if (S.ears === 'tuft') b.ell(hx + (side ? 1 : 0), hy - 7, 1.1, 2.1, fur);
    };
    // hedgehog spikes: a spiky dome behind the head (and over it, from behind)
    if (S.spikes) {
      const sc = S.spikes, sl = shade(sc, 0.32), cx = hx + (side ? 2.2 : 0), cy = hy - 0.6;
      b.ell(cx, cy, side ? 8 : 8.6, 7.6, sc);
      const a0 = side ? 1.1 : 1.04, a1 = side ? 2.3 : 1.96;
      for (let a = a0; a <= a1; a += 0.12) {
        const ang = Math.PI * a, ex = cx + Math.cos(ang) * (side ? 8 : 8.6), ey = cy + Math.sin(ang) * 7.6;
        b.poly([[ex - Math.sin(ang) * 1.6, ey + Math.cos(ang) * 1.6], [ex + Math.sin(ang) * 1.6, ey - Math.cos(ang) * 1.6], [ex + Math.cos(ang) * 2.4, ey + Math.sin(ang) * 2.4]], sc);
        b.set(ex, ey, sl);
      }
    }
    earsBehind();
    // shadow of the head on the body, then the head
    b.ell(hx, hy + 1, side ? 7.1 : 7.5, 6.6, shirtD, true);
    b.ell(hx, hy, side ? 7.2 : 7.6, 6.6, fur);
    if (S.spikes && up) { b.ell(hx, hy - 0.3, 7.3, 6.5, S.spikes); for (const [x, y] of [[-4, -3], [-1, -4], [2, -3], [5, -2], [-3, 0], [1, -1], [4, 1], [-1, 2]]) b.set(hx + x, hy + y, shade(S.spikes, 0.32)); }
    if (S.spikes && !up) { for (let x = Math.floor(hx - 5); x <= hx + 5; x += 2) b.set(x + (side ? 2 : 0), hy - 6, S.spikes); }
    if (S.sheep) {
      const wool = S.wool, woolD = '#efe4d2';
      const pts = side ? [[4, -4], [7, -6], [10.5, -6], [13.5, -4], [15, -1], [15, 2.5]] : [[3, -3], [5.5, -5.5], [8.5, -6.5], [11.5, -6.5], [14.5, -5.5], [17, -3]];
      for (const [x, y] of pts) b.ell(x, hy + y, 2.4, 2.2, wool);
      for (const [x, y] of pts) b.set(x, hy + y + 1.5, woolD);
      if (!side && !up) b.ell(10, hy - 4.3, 2.2, 1.6, wool);
      if (up) b.ell(10, hy, 7.6, 6.6, wool);
    }
    if (up) {
      // back of the head: a little hair swirl
      b.set(hx, hy - 4, dark); b.set(hx + 1, hy - 5, dark);
    } else if (side) {
      const ex = 5, ey = hy - 0.5;
      if (S.ears === 'frog') { b.rect(6, hy - 7, 2, 2, EYE); b.set(6, hy - 7, '#fff'); if (S.belly) b.ell(7, hy + 3.5, 4.5, 2.2, S.belly); b.rect(2, hy + 2, 4, 1, shade(fur, -0.35)); }
      else {
        if (S.panda) b.ell(5.6, ey + 0.8, 1.9, 2.3, S.dark);
        if (S.disc) b.ell(5.6, ey + 0.4, 2.5, 2.7, S.disc);
        if (S.muzzle) b.ell(3.3, hy + 2.6, 2.6, 1.9, S.muzzle);
        if (S.cheeks) b.ell(6, hy + 3, 2.6, 1.8, S.cheeks);
        if (S.beak && S.ears === 'tuft') { b.ell(2.3, hy + 2.4, 2.9, 1.3, S.beak); b.rect(0, hy + 2.6, 3, 1, shade(S.beak, -0.2)); }
        if (S.beak && S.ears === 'tufts') { b.poly([[1, hy + 1.6], [4, hy + 0.8], [3.6, hy + 3.4]], S.beak); }
        if (S.nose) b.set(1, hy + 1.6, S.nose);
        b.rect(ex, ey, 2, 2, EYE); b.set(ex, ey, '#ffffff');
        b.rect(5, hy + 2.5, 2, 1, BLUSH);
      }
      if (S.ears === 'floppy') b.ell(12.6, hy - 0.2, 2.1, 4.3, shade(fur, -0.18));
    } else {
      const ey = hy - 0.5;
      if (S.ears === 'frog') {
        for (const ex of [5, 13]) { b.rect(ex, hy - 7, 2, 2, EYE); b.set(ex, hy - 7, '#ffffff'); }
        b.ell(10, hy + 3.8, 5, 2.3, S.belly);
        b.rect(7, hy + 2, 6, 1, shade(fur, -0.35)); b.set(6, hy + 1, shade(fur, -0.35)); b.set(13, hy + 1, shade(fur, -0.35));
        b.rect(3, hy + 2, 2, 1, BLUSH); b.rect(15, hy + 2, 2, 1, BLUSH);
      } else {
        if (S.panda) { b.ell(6.6, ey + 1, 1.9, 2.4, S.dark); b.ell(13.4, ey + 1, 1.9, 2.4, S.dark); }
        if (S.disc) { b.ell(6.6, ey + 0.6, 2.6, 2.7, S.disc); b.ell(13.4, ey + 0.6, 2.6, 2.7, S.disc); }
        if (S.muzzle && S.ears === 'tri') b.ell(10, hy + 3.4, 4.6, 2.5, S.muzzle);
        else if (S.muzzle) b.ell(10, hy + 2.8, 2.9, 2, S.muzzle);
        if (S.cheeks) { b.ell(5.4, hy + 2.6, 2.4, 1.9, S.cheeks); b.ell(14.6, hy + 2.6, 2.4, 1.9, S.cheeks); b.ell(10, hy + 3.6, 3, 1.6, S.cheeks); }
        for (const ex of [6, 13]) { b.rect(ex, ey, 2, 2, EYE); b.set(ex, ey, '#ffffff'); }
        b.rect(4, hy + 2, 2, 1, BLUSH); b.rect(14, hy + 2, 2, 1, BLUSH);
        if (S.beak && S.ears === 'tuft') { b.ell(10, hy + 2.6, 2.7, 1.3, S.beak); b.rect(8, hy + 3, 4, 1, shade(S.beak, -0.2)); }
        else if (S.beak) { b.poly([[8.6, hy + 1.2], [11.4, hy + 1.2], [10, hy + 3.6]], S.beak); }
        else {
          if (S.nose) { b.rect(9, hy + 1.5, 2, 1, S.nose); }
          b.set(9, hy + 2.6, MOUTH); b.set(10, hy + 2.6, MOUTH);
        }
      }
      if (S.ears === 'floppy') { b.ell(3.1, hy - 0.2, 2.1, 4.3, shade(fur, -0.18)); b.ell(16.9, hy - 0.2, 2.1, 4.3, shade(fur, -0.18)); }
    }
    // little light on the head
    if (!S.sheep || !up) { b.set(hx - 3, hy - 4, furL); b.set(hx - 2, hy - 5, furL); }
    // accessories on top
    const a = spec.acc;
    if (a === 'chef') { b.rect(hx - 4, hy - 7, 8, 2, ACC_WHITE); b.ell(hx - 2, hy - 9, 2.6, 2.4, ACC_WHITE); b.ell(hx + 2, hy - 9, 2.6, 2.4, ACC_WHITE); b.ell(hx, hy - 10, 2.6, 2.6, ACC_WHITE); b.rect(hx - 4, hy - 6, 8, 1, '#f1e6e9'); }
    if (a === 'cap') { b.ell(hx, hy - 5.2, 5.6, 2.8, spec.capC || '#7fb8ff'); for (let x = 0; x < 20; x++) if (b.get(x, Math.floor(hy - 3)) === (spec.capC || '#7fb8ff')) b.set(x, Math.floor(hy - 3), shade(spec.capC || '#7fb8ff', -0.2));
      if (dir === 'down') b.rect(hx - 4, hy - 3, 8, 1, shade(spec.capC || '#7fb8ff', -0.25)); if (side) b.rect(hx - 7, hy - 3.5, 4, 1, shade(spec.capC || '#7fb8ff', -0.25)); }
    if (a === 'bow') { const bx2 = side ? hx + 3 : hx + 5; b.ell(bx2 - 1.6, hy - 5, 1.5, 1.3, '#ff7fae'); b.ell(bx2 + 1.6, hy - 5, 1.5, 1.3, '#ff7fae'); b.set(bx2, hy - 5, '#e0558c'); }
    if (a === 'glasses' && !up) {
      const ring = '#6f5a86';
      if (side) { b.set(4, hy - 1, ring); b.set(7, hy - 1, ring); b.set(4, hy + 1.6, ring); b.set(7, hy + 1.6, ring); b.rect(5, hy - 1.5, 2, 1, ring); }
      else for (const ex of [6, 13]) { b.rect(ex - 1, hy - 1.5, 4, 1, ring); b.rect(ex - 1, hy + 1.5, 4, 1, ring); b.set(ex - 1, hy - 0.5, ring); b.set(ex + 2, hy - 0.5, ring); b.set(ex - 1, hy + 0.5, ring); b.set(ex + 2, hy + 0.5, ring); }
      if (!side) b.rect(9, hy - 1, 2, 1, ring);
    }
    if (spec.outfit === 'hoodie' && up) { b.ell(hx, hy + 4.6, 5.6, 2.6, shirt); b.rect(hx - 4, hy + 3, 8, 1, shirtD); }
    if (a === 'headset') {
      const band = '#5b4f6e', cup = spec.accC || '#ff8fb7', cupD = shade(cup, -0.2);
      if (side) {
        for (let y = Math.floor(hy - 6); y <= hy - 1; y++) b.set(hx + 2, y, band);
        b.rect(hx + 1, hy - 1, 3, 4, cup); b.rect(hx + 1, hy + 2, 3, 1, cupD);
        b.rect(hx - 4, hy + 3, 5, 1, band); b.rect(hx - 6, hy + 2.6, 2, 2, cup);
      } else {
        for (let x = Math.floor(hx - 6); x <= hx + 6; x++) { const t = (x + 0.5 - hx) / 7.2; b.set(x, hy - 6.3 * Math.sqrt(Math.max(0, 1 - t * t)) + 0.4, band); }
        b.rect(hx - 9, hy - 1, 3, 4, cup); b.rect(hx + 6, hy - 1, 3, 4, cup); b.rect(hx - 9, hy + 2, 3, 1, cupD); b.rect(hx + 6, hy + 2, 3, 1, cupD);
        if (!up) { b.rect(hx - 7, hy + 3, 3, 1, band); b.rect(hx - 4, hy + 2.6, 2, 2, cup); }
      }
    }
    if (a === 'beanie') {
      const c = spec.accC || '#b8a4ff', cD = shade(c, -0.18);
      b.ell(hx + (side ? 0.5 : 0), hy - 4.2, side ? 6.8 : 7, 3.6, c);
      b.rect(hx - 7, hy - 2.6, 14, 2, cD); for (let x = Math.floor(hx - 6); x < hx + 7; x += 2) b.set(x, hy - 2.6, c);
      b.ell(hx + (side ? 1 : 0), hy - 8.4, 1.9, 1.7, ACC_WHITE);
    }
    if (a === 'flower') { b.ell(hx + (side ? 2 : 5), hy - 5.5, 1.4, 1.4, '#fff07a'); for (const [dx, dy] of [[-1.6, 0], [1.6, 0], [0, -1.6], [0, 1.6]]) b.ell(hx + (side ? 2 : 5) + dx, hy - 5.5 + dy, 1, 1, '#ffffff'); }
    // Byte Mart hats and glasses
    if (a === 'party') {
      const c = '#8fc9ff', px = hx + (side ? 1 : 2);
      b.poly([[px - 3.6, hy - 5], [px + 3.6, hy - 5], [px, hy - 12.5]], c);
      b.rect(px - 2, hy - 8, 4, 1, '#ff8fb7'); b.rect(px - 1, hy - 11, 2, 1, '#ff8fb7');
      b.ell(px, hy - 12.6, 1.4, 1.3, '#ffd77a');
    }
    if (a === 'wizard') {
      const c = '#8c6ff0', cD = shade(c, -0.18), lean = side ? 2 : 1;
      b.ell(hx, hy - 5.2, 8, 2, cD);
      b.poly([[hx - 4.6, hy - 5.5], [hx + 4.6, hy - 5.5], [hx + lean + 1, hy - 13.5]], c);
      b.set(hx - 1, hy - 9, '#ffe46a'); b.set(hx + 1, hy - 11, '#ffe46a'); b.set(hx, hy - 7, '#ffffff');
    }
    if (a === 'crown') {
      const c = '#ffd77a', cD = '#e8b84a';
      b.rect(hx - 4, hy - 8, 8, 3, c); b.rect(hx - 4, hy - 6, 8, 1, cD);
      for (const dx of [-4, -1, 2]) b.rect(hx + dx, hy - 10, 2, 2, c);
      b.set(hx - 1, hy - 7, '#ff5f8f'); b.set(hx + 2, hy - 7, '#8fc9ff'); b.set(hx - 3, hy - 7, '#86dcb8');
    }
    // Certification wearables (one per cert from Byte Mart)
    if (a === 'goggles') { // A+: repair goggles pushed up on the forehead
      const band = '#5b4f6e', rim = '#f2a33a', glass = '#c9f1ff';
      b.rect(hx - 7, hy - 4.6, 14, 1.2, band);
      if (up) { /* just the strap from behind */ }
      else if (side) { b.ell(hx + 3, hy - 5, 2.2, 2, rim); b.ell(hx + 3, hy - 5, 1.2, 1.1, glass); }
      else for (const dx of [-2.8, 2.8]) { b.ell(hx + dx, hy - 5.2, 2.3, 2, rim); b.ell(hx + dx, hy - 5.2, 1.3, 1.1, glass); b.set(hx + dx - 0.6, hy - 5.8, '#ffffff'); }
    }
    if (a === 'antenna') { // Network+: a headband with a little Wi-Fi antenna
      const band = '#2f7fd8';
      if (side) for (let y = Math.floor(hy - 6); y <= hy - 2; y++) b.set(hx + 1, y, band);
      else for (let x = Math.floor(hx - 6); x <= hx + 6; x++) { const t = (x + 0.5 - hx) / 7.2; b.set(x, hy - 6.3 * Math.sqrt(Math.max(0, 1 - t * t)) + 0.4, band); }
      const ax = hx + (side ? 1 : 3);
      b.rect(ax, hy - 12, 1, 6, '#5b4f6e'); b.ell(ax + 0.5, hy - 12.6, 1.4, 1.3, '#ff5f8f');
      if (!up) { b.set(ax + 2.5, hy - 13.5, '#8fc9ff'); b.set(ax + 3, hy - 12.5, '#8fc9ff'); b.set(ax + 2.5, hy - 11.5, '#8fc9ff'); }
    }
    if (a === 'guardcap') { // Security+: a pink security cap with a gold shield
      const c = '#d9457f', cD = shade(c, -0.2);
      b.ell(hx + (side ? 0.5 : 0), hy - 4.6, 7, 3.4, c);
      if (side) b.rect(hx + 3, hy - 2.8, 6, 1.4, cD); else if (!up) b.rect(hx - 6, hy - 2.6, 12, 1.4, cD); else b.rect(hx - 6, hy - 2.6, 12, 1, cD);
      if (!up) { const sx = hx + (side ? 2 : 0); b.rect(sx - 1, hy - 6.5, 2, 2, '#ffd77a'); b.set(sx - 0.5, hy - 4.5, '#ffd77a'); }
    }
    if (a === 'visor') { // SC-200: a SOC analyst's blue visor with a data line
      const v = '#0f6cbd', hi = '#9fe3ff';
      if (up) b.rect(hx - 6, hy - 1, 12, 1, v);
      else if (side) { b.rect(3, hy - 1.5, 6, 3, v); b.rect(4, hy - 0.5, 3, 1, hi); b.rect(9, hy - 1, 3, 1, v); }
      else { b.rect(3.5, hy - 1.5, 13, 3, v); b.rect(5, hy - 0.5, 4, 1, hi); b.rect(11, hy - 0.5, 2, 1, hi); b.set(14, hy - 0.5, '#86f0c2'); }
    }
    if (a === 'detective') { // CySA+: a detective hat (threat hunting!)
      const c = '#9a7655', cD = '#6e5038', band = '#4a3352';
      b.ell(hx, hy - 3.6, 8.6, 1.8, cD);
      b.ell(hx + (side ? 0.5 : 0), hy - 6.2, 6, 3.4, c);
      b.rect(hx - 6, hy - 4.6, 12, 1.2, band);
      if (!up) for (const [dx, dy] of [[-3, -7], [0, -8], [3, -7]]) b.set(hx + dx, hy + dy, shade(c, 0.18));
    }
    if (a === 'ninja') { // PenTest+: the red team headband, with tails
      const r = '#e0663a', rD = shade(r, -0.2);
      b.rect(hx - 7, hy - 4.4, 14, 2, r); b.rect(hx - 7, hy - 3, 14, 0.8, rD);
      if (up) { b.rect(hx - 1, hy - 4.4, 2, 2, rD); b.rect(hx - 2, hy - 2.4, 1, 4, r); b.rect(hx + 1, hy - 2.4, 1, 3.4, r); }
      else if (side) { b.rect(hx - 8.5, hy - 4, 2, 1, r); b.rect(hx - 10, hy - 3.4, 2, 1, r); b.rect(hx - 9.5, hy - 2.2, 2, 1, rD); }
      else { b.rect(hx - 1.5, hy - 4, 3, 1, '#ffffff'); }
    }
    if (a === 'penguin') { // Linux+: a penguin beanie (hello, Tux-ish friend)
      const k = '#2b2b38', wt = '#ffffff';
      b.ell(hx + (side ? 0.5 : 0), hy - 4.4, side ? 6.8 : 7, 3.7, k);
      b.rect(hx - 7, hy - 2.6, 14, 1.6, '#3d3d4e');
      if (up) { /* back of the hat */ }
      else if (side) { b.ell(hx + 3.2, hy - 4.6, 2.4, 2, wt); b.set(hx + 3.8, hy - 5.2, k); b.rect(hx + 5.4, hy - 4.4, 1.6, 1, '#f2a33a'); }
      else { b.ell(hx, hy - 4.6, 3.6, 2.4, wt); b.set(hx - 1.4, hy - 5.4, k); b.set(hx + 1, hy - 5.4, k); b.rect(hx - 0.6, hy - 4.2, 1.6, 1, '#f2a33a'); }
    }
    if (a === 'shades' && !up) {
      const d = '#3d3450', hi = '#9b86b5';
      if (side) { b.rect(3, hy - 1, 5, 3, d); b.set(4, hy - 1, hi); b.rect(8, hy - 1, 4, 1, d); }
      else { b.rect(4, hy - 1, 5, 3, d); b.rect(11, hy - 1, 5, 3, d); b.rect(9, hy - 1, 2, 1, d); b.set(5, hy - 1, hi); b.set(12, hy - 1, hi); }
    }
    return b.outline();
  }

  const cache = new Map();
  function critter(spec, dir, frame) {
    const key = JSON.stringify([spec.species, spec.fur, spec.shirt, spec.acc, spec.apron, spec.badge, spec.capC, spec.outfit, spec.accC, spec.pantsC, dir, frame]);
    let cv = cache.get(key);
    if (!cv) {
      const flip = dir === 'right';
      cv = critterBuf(spec, flip ? 'left' : dir, frame).canvas(flip);
      cache.set(key, cv);
    }
    return cv;
  }

  // ---------------- tiles ----------------
  const FLOORS = {
    o: { a: '#f6dcbc', b: '#e9c69d', hi: '#fbe9d2', kind: 'wood' },        // office
    i: { a: '#ddd2fb', b: '#cdbff5', hi: '#e8e0fd', kind: 'carpet' },      // IT
    s: { a: '#d8e8f6', b: '#bccfe5', hi: '#e8f2fb', kind: 'panel' },       // server corner
    k: { a: '#d2f2e2', b: '#fffaf1', hi: '#e4f8ee', kind: 'check' },       // kitchen
    l: { a: '#ffdbe8', b: '#fff6f9', hi: '#ffe9f1', kind: 'check' },       // lobby
    b: { a: '#fbd6bd', b: '#eebf9f', hi: '#fde5d4', kind: 'wood' },        // break room
    c: { a: '#c9cdee', b: '#b6bbe6', hi: '#dcdff7', kind: 'carpet' },      // SOC (night-shift blue)
  };
  const WALLS = {
    o: { paper: '#fff0c4', pat: '#ffe49e', trim: '#e9c27a', base: '#d9a86a', motif: 'stripe' },
    i: { paper: '#ebe2fd', pat: '#d9cbfa', trim: '#b9a6ef', base: '#9e89dd', motif: 'dot' },
    s: { paper: '#dfeaf8', pat: '#c9dbf1', trim: '#9fb9da', base: '#86a3c8', motif: 'dot' },
    k: { paper: '#d6f3e5', pat: '#ffffff', trim: '#9fd8bd', base: '#7fc3a3', motif: 'tile' },
    l: { paper: '#ffe2ec', pat: '#ffc9dc', trim: '#f4a3c0', base: '#e284a8', motif: 'stripe' },
    b: { paper: '#ffe6d4', pat: '#ffd3b6', trim: '#f2b48e', base: '#df9a72', motif: 'dot' },
    c: { paper: '#d3d5f3', pat: '#c2c5ec', trim: '#9197d2', base: '#767cbf', motif: 'dot' },
  };
  const CAP = '#a98bb8', CAP_HI = '#c6aed2', CAP_LO = '#8b6e9b';

  function drawFloor(g, x, y, f, tx, ty) {
    const F = FLOORS[f];
    g.fillStyle = F.a; g.fillRect(x, y, 16, 16);
    if (F.kind === 'wood') {
      g.fillStyle = F.b; for (let r = 0; r < 4; r++) { g.fillRect(x, y + r * 4 + 3, 16, 1); g.fillRect(x + ((tx * 5 + ty * 3 + r * 7) % 16), y + r * 4, 1, 3); }
      g.fillStyle = F.hi; for (let r = 0; r < 4; r++) g.fillRect(x, y + r * 4, 16, 1);
    } else if (F.kind === 'carpet') {
      g.fillStyle = F.b; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2 === 0) g.fillRect(x + i * 4 + 1, y + j * 4 + 1, 1, 1);
      g.fillStyle = F.hi; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2 === 1) g.fillRect(x + i * 4 + 2, y + j * 4 + 2, 1, 1);
    } else if (F.kind === 'panel') {
      g.fillStyle = F.b; g.fillRect(x, y + 15, 16, 1); g.fillRect(x + 15, y, 1, 16);
      g.fillStyle = F.hi; g.fillRect(x, y, 15, 1); g.fillRect(x, y, 1, 15);
      g.fillStyle = F.b; g.fillRect(x + 2, y + 2, 1, 1); g.fillRect(x + 13, y + 2, 1, 1); g.fillRect(x + 2, y + 13, 1, 1); g.fillRect(x + 13, y + 13, 1, 1);
    } else {
      g.fillStyle = F.b;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if ((i + j + tx + ty) % 2 === 0) g.fillRect(x + i * 8, y + j * 8, 8, 8);
      g.fillStyle = F.hi; g.fillRect(x, y, 16, 1);
    }
  }
  function drawWallFace(g, x, y, room, part) {
    const W = WALLS[room] || WALLS.o;
    g.fillStyle = W.paper; g.fillRect(x, y, 16, 16);
    g.fillStyle = W.pat;
    if (W.motif === 'stripe') for (let i = 0; i < 16; i += 4) g.fillRect(x + i + 1, y, 2, 16);
    else if (W.motif === 'dot') for (let j = 2; j < 16; j += 5) for (let i = 1; i < 16; i += 5) g.fillRect(x + i + ((j / 5 | 0) % 2) * 2, y + j, 2, 2);
    else for (let j = 0; j < 16; j += 6) { g.fillRect(x, y + j, 16, 1); for (let i = (j / 6 % 2) * 4; i < 16; i += 8) g.fillRect(x + i, y + j, 1, 6); }
    if (part === 'high') { g.fillStyle = W.trim; g.fillRect(x, y, 16, 3); g.fillStyle = shade(W.trim, 0.35); g.fillRect(x, y, 16, 1); }
    if (part === 'low') { g.fillStyle = W.base; g.fillRect(x, y + 12, 16, 4); g.fillStyle = shade(W.base, 0.3); g.fillRect(x, y + 12, 16, 1); g.fillStyle = 'rgba(74,51,82,.18)'; g.fillRect(x, y + 16, 16, 0); }
  }
  function drawCap(g, x, y, open) {
    g.fillStyle = CAP; g.fillRect(x, y, 16, 16);
    g.fillStyle = CAP_HI; if (open.n) g.fillRect(x, y, 16, 2);
    g.fillStyle = CAP_LO; if (open.s) g.fillRect(x, y + 14, 16, 2);
    if (open.w) { g.fillStyle = CAP_HI; g.fillRect(x, y, 2, 16); }
    if (open.e) { g.fillStyle = CAP_LO; g.fillRect(x + 14, y, 2, 16); }
  }

  // ---------------- furniture ----------------
  // Each returns { cv, ox, oy }: the canvas and where its top-left sits relative to the footprint's top-left.
  function furniture(kind, o) {
    o = o || {};
    const wT = o.w || 1, W = wT * 16, PAD = kind === 'door' ? 0 : 1;
    let b, oy;
    switch (kind) {
      case 'desk': case 'counter': case 'reception': {
        b = new Buf(W, 30, PAD); oy = -14;
        const top = kind === 'desk' ? '#f6d3a8' : kind === 'counter' ? '#fffaf3' : '#fff1f6';
        const front = kind === 'desk' ? '#e8b585' : kind === 'counter' ? (o.front || '#bfe8d4') : '#ffbfd4';
        // the top slab: rounded back corners and a darker front lip
        b.rect(0, 9, W, 10, top); b.rect(1, 9, W - 2, 1, shade(top, 0.5)); b.set(0, 9, null); b.set(W - 1, 9, null);
        b.rect(0, 17, W, 2, shade(top, -0.1));
        if (kind === 'desk') {
          const leg = shade(front, -0.2);
          b.rect(1, 19, 3, 11, leg); b.rect(1, 19, 1, 11, shade(front, -0.08)); b.rect(W - 4, 19, 3, 11, leg); b.rect(W - 2, 19, 1, 11, shade(front, -0.32));
          b.rect(4, 19, W - 8, 6, front); b.rect(4, 19, W - 8, 1, shade(front, -0.15)); b.rect(4, 24, W - 8, 1, shade(front, -0.2));
          b.rect(W - 13, 20, 8, 4, shade(front, 0.16)); b.rect(W - 10, 22, 2, 1, shade(front, -0.35));
        } else {
          // body with a lit left end, a shaded right end and a kick plate, so it reads as one finished piece
          b.rect(0, 19, W, 11, front); b.rect(0, 19, W, 1, shade(front, -0.15));
          b.rect(0, 20, 2, 10, shade(front, 0.14)); b.rect(W - 2, 20, 2, 10, shade(front, -0.2));
          b.rect(2, 27, W - 4, 3, shade(front, -0.22));
          if (kind === 'counter') {
            for (let i = 0; i < wT; i++) {
              const x0 = i * 16 + 3, w0 = 10;
              b.rect(x0, 21, w0, 5, shade(front, 0.1)); b.rect(x0, 21, w0, 1, shade(front, 0.25)); b.rect(x0, 25, w0, 1, shade(front, -0.12));
              b.rect(i % 2 ? x0 + 1 : x0 + w0 - 2, 23, 1, 1, shade(front, -0.45));
            }
          } else {
            for (let x = 3; x < W - 3; x += 4) b.set(x, 21, '#fff6fa');
            const cx = W / 2; b.ell(cx - 1.6, 23.5, 1.8, 1.6, '#ff7fae'); b.ell(cx + 1.6, 23.5, 1.8, 1.6, '#ff7fae'); b.poly([[cx - 3.4, 24], [cx + 3.4, 24], [cx, 27.5]], '#ff7fae');
          }
        }
        for (const item of (o.items || [])) drawItem(b, item.k, item.x, item);
        b.outline(); break;
      }
      case 'plant': {
        b = new Buf(16, 30, PAD); oy = -14;
        b.poly([[3, 20], [13, 20], [11.5, 29.5], [4.5, 29.5]], '#f2a48b'); b.rect(2, 19, 12, 2, '#f7bba6');
        b.ell(8, 12, 6, 7, '#6fc58d'); b.ell(4.5, 9, 3.4, 5, '#8fdaa6'); b.ell(11.5, 8.5, 3.4, 5, '#5fb67f'); b.ell(8, 5, 2.6, 4, '#8fdaa6');
        if (o.flowers) for (const [x, y] of [[5, 7], [11, 11], [8, 3]]) { b.set(x, y, '#ffb3cf'); b.set(x + 1, y, '#ff8fb7'); }
        b.outline(); break;
      }
      case 'bookshelf': {
        b = new Buf(16, 32, PAD); oy = -16;
        b.rect(0, 0, 16, 32, '#d6a27a'); b.rect(1, 1, 14, 30, '#b9845e');
        const cols = ['#ff9cc2', '#b8a4ff', '#86dcb8', '#ffd77a', '#8fc9ff', '#ffb08a', '#f7f1f3'];
        let k = 3;
        for (const sy of [2, 10, 18]) { let x = 2; while (x < 14) { const w = 1 + (k % 2), h = 5 + (k % 3 === 0 ? 1 : 0); b.rect(x, sy + 7 - h, w, h, cols[k % cols.length]); x += w + (k % 5 === 0 ? 1 : 0); k += 3; } b.rect(1, sy + 7, 14, 1, '#e8b88f'); }
        b.rect(1, 26, 14, 5, '#c79066'); b.rect(6, 28, 4, 1, '#e8b88f');
        b.outline(); break;
      }
      case 'rack': {
        b = new Buf(16, 34, PAD); oy = -18;
        b.rect(0, 0, 16, 34, '#7d6c9c'); b.rect(1, 1, 14, 32, '#5e5078');
        for (let y = 3; y < 31; y += 4) { b.rect(2, y, 12, 3, '#8c7caf'); b.rect(2, y, 12, 1, '#a395c4'); }
        b.ell(13, 30, 1.3, 1.2, '#ff9cc2');
        b.outline(); break;
      }
      case 'oven': {
        b = new Buf(16, 28, PAD); oy = -12;
        b.rect(0, 0, 16, 28, '#f3eef6'); b.rect(0, 0, 16, 3, '#ffffff'); b.rect(0, 3, 16, 1, '#d9d0e2');
        for (const x of [3, 7, 11]) b.rect(x, 5, 2, 2, '#9e8fb0');
        b.rect(2, 10, 12, 12, '#d9d0e2'); b.rect(3, 11, 10, 10, '#5a3f4f'); b.rect(4, 16, 8, 4, '#ffb057'); b.rect(4, 15, 8, 1, '#ffd28f'); b.rect(3, 9, 10, 1, '#b8aac6');
        b.outline(); break;
      }
      case 'fridge': {
        b = new Buf(16, 32, PAD); oy = -16;
        b.rect(0, 0, 16, 32, '#e3f6ee'); b.rect(0, 11, 16, 1, '#a8d8c3'); b.rect(12, 4, 1, 5, '#8fc7af'); b.rect(12, 14, 1, 8, '#8fc7af');
        b.ell(5, 5, 1.5, 1.5, '#ff9cc2'); b.rect(3, 15, 4, 3, '#fff6a8'); b.rect(8, 17, 2, 2, '#b8a4ff');
        b.outline(); break;
      }
      case 'vending': {
        b = new Buf(16, 32, PAD); oy = -16;
        b.rect(0, 0, 16, 32, '#ff9ec4'); b.rect(0, 0, 16, 2, '#ffc2da'); b.rect(2, 4, 9, 18, '#e6f6ff');
        const sn = ['#ffd77a', '#86dcb8', '#b8a4ff', '#ff8fb7', '#f39a5b'];
        for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) b.rect(3 + c * 3, 5 + r * 4, 2, 3, sn[(r + c) % sn.length]);
        b.rect(12, 6, 2, 6, '#ffd6e6'); b.rect(12, 13, 2, 2, '#4a3352'); b.rect(3, 25, 8, 3, '#d97aa3');
        b.outline(); break;
      }
      case 'sofa': {
        b = new Buf(W, 26, PAD); oy = -10;
        const c = o.color || '#c9b6ff';
        b.rect(1, 2, W - 2, 12, c); b.rect(1, 2, W - 2, 2, shade(c, 0.3));
        b.rect(0, 12, W, 10, shade(c, 0.12)); b.rect(0, 12, W, 2, shade(c, 0.4));
        b.rect(0, 6, 4, 18, shade(c, -0.08)); b.rect(W - 4, 6, 4, 18, shade(c, -0.08));
        for (let x = 16; x < W - 4; x += 16) b.rect(x, 13, 1, 8, shade(c, -0.1));
        b.rect(2, 22, W - 4, 2, shade(c, -0.25)); b.rect(2, 24, 2, 2, '#b48a6a'); b.rect(W - 4, 24, 2, 2, '#b48a6a');
        b.outline(); break;
      }
      case 'table': {
        b = new Buf(16, 24, PAD); oy = -8;
        b.ell(8, 9, 7.5, 4, '#fffaf3'); b.ell(8, 8.3, 7, 3.2, '#ffffff'); b.rect(7, 12, 2, 10, '#d9c3b0'); b.rect(4, 22, 8, 2, '#d9c3b0');
        if (o.treat === 'cupcake') { b.rect(6, 6, 4, 3, '#f2b07a'); b.ell(8, 5, 2.6, 2, '#ffb3cf'); b.set(8, 3, '#ff5f8f'); }
        if (o.treat === 'mug') { b.rect(5, 5, 4, 4, '#b8a4ff'); b.set(9, 6, '#b8a4ff'); b.set(10, 7, '#b8a4ff'); b.rect(10, 6, 3, 2, '#ffd77a'); }
        b.outline(); break;
      }
      case 'cake': {
        b = new Buf(W, 30, PAD); oy = -14;
        b.rect(0, 18, W, 12, '#fff1f6'); b.rect(0, 18, W, 1, '#ffd2e2'); b.rect(0, 26, W, 4, '#ffbfd4');
        b.rect(1, 3, W - 2, 15, '#e6f6ff'); b.rect(1, 3, W - 2, 1, '#ffffff'); b.rect(1, 10, W - 2, 1, '#cfe6f2');
        const cakes = [['#ffb3cf', '#fff6fa'], ['#8a5a4a', '#f3d2b8'], ['#fffaf3', '#ff6f91'], ['#c8f0d8', '#ffffff'], ['#ffe08a', '#fff6d0'], ['#d9caff', '#ffffff']];
        let i = 0;
        for (let x = 3; x < W - 6; x += 8) { const [a, t] = cakes[i++ % cakes.length]; b.rect(x, 6, 6, 4, a); b.rect(x, 5, 6, 1, t); b.set(x + 2, 4, '#ff5f8f'); }
        for (let x = 4; x < W - 6; x += 8) { b.ell(x + 1, 15, 1.3, 1.3, '#ffc2d6'); b.ell(x + 3.5, 15, 1.3, 1.3, '#fffaf0'); b.ell(x + 6, 15, 1.3, 1.3, '#b8ecc6'); }
        b.rect(W - 5, 4, 2, 5, '#ffffff');
        b.outline(); break;
      }
      case 'printer': {
        b = new Buf(16, 24, PAD); oy = -8;
        b.rect(1, 6, 14, 9, '#ece8f3'); b.rect(1, 6, 14, 1, '#ffffff'); b.rect(3, 2, 10, 5, '#ffffff'); b.rect(3, 10, 10, 2, '#4a3352'); b.rect(11, 8, 2, 1, '#86dcb8');
        b.rect(2, 15, 12, 9, '#d6cfe2'); b.rect(2, 15, 12, 1, '#bfb5d0');
        b.outline(); break;
      }
      case 'cooler': {
        b = new Buf(16, 32, PAD); oy = -16;
        b.ell(8, 6, 5, 6, '#a9dcff'); b.rect(5, 1, 6, 2, '#cdebff'); b.rect(3, 12, 10, 18, '#fffaf3'); b.rect(3, 12, 10, 1, '#ffffff'); b.rect(6, 16, 2, 2, '#7fb8ff'); b.rect(9, 16, 2, 2, '#ff8fa3'); b.rect(4, 29, 8, 3, '#d9d0e2');
        b.outline(); break;
      }
      case 'boxes': {
        b = new Buf(16, 24, PAD); oy = -8;
        b.rect(1, 10, 14, 13, '#e8c08f'); b.rect(1, 10, 14, 1, '#f6d6ac'); b.rect(7, 10, 2, 13, '#d5a96f');
        b.rect(3, 2, 10, 8, '#f0ca9a'); b.rect(3, 2, 10, 1, '#fbe0bb'); b.rect(7, 2, 2, 8, '#d5a96f'); b.ell(5, 17, 1.2, 1.2, '#ff8fb7');
        b.outline(); break;
      }
      case 'sacks': {
        b = new Buf(16, 22, PAD); oy = -6;
        b.ell(5, 14, 4.5, 6.5, '#f6ecd8'); b.ell(11, 15, 4.5, 6, '#efe2c8'); b.rect(3, 13, 4, 2, '#d6b98a'); b.rect(9, 14, 4, 2, '#d6b98a');
        b.outline(); break;
      }
      case 'catbed': {
        b = new Buf(16, 16, PAD); oy = 0;
        b.ell(8, 10, 7.5, 4.5, '#ffbfd4'); b.ell(8, 9.5, 5.5, 3, '#ffe3ee');
        if (o && o.empty) { b.ell(8, 10, 4.6, 2, '#f7cfe0'); b.outline(); break; } // Tofu is out following you
        b.ell(8, 8.5, 4.4, 2.6, '#fff4e4'); b.ell(5, 7.5, 2.4, 2.2, '#fff4e4'); b.poly([[3, 6.8], [3.6, 4], [5.4, 6]], '#fff4e4'); b.poly([[5.4, 6], [6.6, 4], [7, 6.6]], '#fff4e4');
        b.ell(11, 9, 2, 1, '#f1c9a7'); b.set(4, 8, EYE); b.set(6, 8, EYE);
        b.outline(); break;
      }
      case 'door': {
        b = new Buf(W, 16, PAD); oy = 0;
        b.rect(0, 0, W, 16, '#b48ead'); b.rect(2, 2, W / 2 - 3, 14, '#cdeeff'); b.rect(W / 2 + 1, 2, W / 2 - 3, 14, '#cdeeff');
        b.rect(3, 3, 2, 5, '#ffffff'); b.rect(W / 2 + 2, 3, 2, 5, '#ffffff'); b.rect(W / 2 - 3, 9, 1, 3, '#7d6c9c'); b.rect(W / 2 + 2, 9, 1, 3, '#7d6c9c');
        break;
      }
      case 'postcard': {
        b = new Buf(16, 16, PAD); oy = 0;
        b.rect(3, 6, 10, 7, '#fffaf3'); b.rect(3, 6, 10, 1, '#ffd77a'); b.rect(9, 8, 3, 3, '#8fc9ff'); b.rect(4, 9, 4, 1, '#c9b6ff'); b.rect(4, 11, 3, 1, '#c9b6ff');
        b.outline(); break;
      }
      case 'phonestand': { // a little round table with the pink IT phone
        b = new Buf(16, 26, PAD); oy = -10;
        b.ell(8, 11, 7.5, 3.6, '#fffaf3'); b.ell(8, 10.4, 7, 2.8, '#ffffff'); b.rect(7, 14, 2, 10, '#d9c3b0'); b.rect(4, 24, 8, 2, '#d9c3b0');
        b.rect(3, 6, 10, 5, '#ff9ec4'); b.rect(3, 6, 10, 1, '#ffc2da'); b.rect(6, 8, 4, 2, '#ffe6f0');
        b.ell(4, 4.5, 2, 1.5, '#ff7fae'); b.ell(12, 4.5, 2, 1.5, '#ff7fae'); b.rect(4, 3, 8, 2, '#ff7fae');
        b.outline(); break;
      }
      case 'stickynote': { // a yellow note stuck on a monitor
        b = new Buf(16, 16, PAD); oy = -14;
        b.rect(9, 1, 6, 6, '#ffe46a'); b.rect(9, 1, 6, 1, '#fff3a8'); b.rect(10, 3, 4, 1, '#c77d3a'); b.rect(10, 5, 3, 1, '#c77d3a');
        b.outline(); break;
      }
      case 'unlockedpc': { // Marsha's screen, unlocked, with her email open
        b = new Buf(16, 16, PAD); oy = -14;
        b.rect(1, 1, 11, 7, '#ffffff'); b.rect(1, 1, 11, 1, '#7fb8ff'); b.rect(2, 3, 3, 4, '#e6eefc');
        b.rect(6, 3, 5, 1, '#9b86b5'); b.rect(6, 5, 4, 1, '#c9b6ff'); b.set(11, 3, '#ff5f8f');
        break;
      }
      case 'printout': { // papers left in the printer tray
        b = new Buf(16, 16, PAD); oy = -6;
        b.rect(3, 2, 10, 6, '#ffffff'); b.rect(4, 1, 9, 6, '#fffdf6'); b.rect(5, 3, 6, 1, '#ff5f8f'); b.rect(5, 5, 5, 1, '#c9b6ff');
        b.outline(); break;
      }
      case 'phonetext': { // a phone on the counter with a text bubble popping up
        b = new Buf(16, 18, PAD); oy = -10;
        b.rect(3, 9, 6, 8, '#4a3352'); b.rect(4, 10, 4, 5, '#bfe6ff'); b.rect(4, 11, 3, 1, '#ffffff');
        b.rect(8, 2, 7, 5, '#ffffff'); b.set(9, 7, '#ffffff'); b.rect(9, 3, 5, 1, '#ff8fb7'); b.rect(9, 5, 3, 1, '#c9b6ff');
        b.outline(); break;
      }
      case 'usb': { // a USB stick on the floor
        b = new Buf(16, 16, PAD); oy = 0;
        b.rect(4, 8, 7, 4, '#7fb8ff'); b.rect(4, 8, 7, 1, '#a9d4ff'); b.rect(11, 9, 3, 2, '#d9d0e2'); b.rect(5, 10, 4, 1, '#ffffff');
        b.outline(); break;
      }
      case 'doorwedge': { // a flour sack propping the front door open
        b = new Buf(16, 22, PAD); oy = -6;
        b.ell(8, 14, 5, 6.5, '#f6ecd8'); b.rect(5, 13, 6, 2, '#d6b98a'); b.rect(6, 7, 4, 2, '#efe2c8'); b.rect(6, 17, 4, 1, '#ff9cc2');
        b.outline(); break;
      }
      case 'gate': { // a velvet rope across the SOC doorway
        b = new Buf(16, 26, PAD); oy = -10;
        b.rect(6, 4, 4, 18, '#ffd77a'); b.rect(6, 4, 1, 18, '#fff0b0'); b.ell(8, 4, 2.6, 2.4, '#ffd77a'); b.rect(4, 22, 8, 3, '#e8b84a');
        b.rect(0, 9, 16, 2, '#ff7fae'); b.rect(0, 11, 16, 1, '#e0558c');
        b.rect(1, 13, 5, 4, '#ffffff'); b.rect(2, 14, 3, 1, '#ff5f8f');
        b.outline(); break;
      }
      default: b = new Buf(16, 16, PAD); oy = 0; b.rect(2, 2, 12, 12, '#f0f'); break;
    }
    return { cv: b.canvas(), ox: -PAD, oy };
  }
  // things that sit on desks and counters (drawn into the furniture buffer)
  function drawItem(b, k, x, it) {
    if (k === 'pc' || k === 'mypc') {
      const bez = k === 'mypc' ? '#ff9ec4' : '#efe8ff';
      b.rect(x, 0, 13, 9, bez); b.rect(x + 1, 1, 11, 7, k === 'mypc' ? '#c9f1ff' : '#a9d9f7');
      b.rect(x + 2, 2, 5, 1, '#ffffff'); b.rect(x + 2, 4, 7, 1, shade('#a9d9f7', -0.15)); b.rect(x + 5, 9, 3, 2, shade(bez, -0.15));
      if (k === 'mypc') { b.set(x + 10, 0, '#ff5f8f'); b.set(x + 11, 1, '#ff5f8f'); b.set(x + 9, 1, '#ff5f8f'); }
      b.rect(x + 1, 13, 10, 3, '#ffffff'); b.rect(x + 1, 13, 10, 1, '#e9e2f5');
    }
    if (k === 'soc') { // SOC dual monitors with a graph and an alert dot
      for (const dx of [0, 14]) {
        b.rect(x + dx, 0, 13, 9, '#5b4f6e'); b.rect(x + dx + 1, 1, 11, 7, '#2f2a4a');
        for (let i = 0; i < 9; i++) b.set(x + dx + 2 + i, 6 - ((i * 3 + dx) % 4), dx ? '#86f0c2' : '#8fc9ff');
        b.rect(x + dx + 5, 9, 3, 2, '#4a3f5e');
      }
      b.set(x + 24, 2, '#ff5f8f'); b.rect(x + 3, 13, 22, 3, '#ffffff'); b.rect(x + 3, 13, 22, 1, '#e9e2f5');
    }
    if (k === 'mug') { b.rect(x, 11, 3, 3, it.c || '#b8a4ff'); b.set(x + 3, 12, it.c || '#b8a4ff'); }
    if (k === 'papers') { b.rect(x, 11, 6, 4, '#ffffff'); b.rect(x + 1, 12, 4, 1, '#c9b6ff'); b.rect(x + 1, 13, 3, 1, '#c9b6ff'); }
    if (k === 'duck') { b.ell(x + 3, 12.5, 3.2, 1.8, '#ffe46a'); b.ell(x + 2, 10, 1.9, 1.8, '#ffe46a'); b.rect(x - 0.4, 10, 1, 1, '#ff9d4d'); b.set(x + 2, 9, '#4a3352'); }
    if (k === 'miniplant') { b.rect(x + 1, 10, 4, 4, '#f2a48b'); b.ell(x + 3, 7.5, 3, 3, '#6fc58d'); }
    if (k === 'register') { b.rect(x, 4, 12, 10, '#b8a4ff'); b.rect(x + 1, 5, 10, 4, '#e6f6ff'); b.rect(x + 2, 10, 8, 3, '#d9caff'); b.rect(x + 3, 6, 4, 1, '#86dcb8'); }
    if (k === 'coffee') { b.rect(x, 1, 12, 13, '#ff9ec4'); b.rect(x, 1, 12, 2, '#ffc2da'); b.rect(x + 3, 6, 6, 4, '#5a3f4f'); b.rect(x + 4, 11, 4, 3, '#ffffff'); b.set(x + 9, 3, '#86dcb8'); }
    if (k === 'bowl') { b.ell(x + 5, 13, 5, 2.5, '#c8f0d8'); b.ell(x + 5, 12, 4, 1.2, '#fff6e6'); b.rect(x + 7, 8, 1, 4, '#d9c3b0'); }
    if (k === 'cupcakes') for (let i = 0; i < 3; i++) { b.rect(x + i * 4, 12, 3, 2, '#f2b07a'); b.ell(x + i * 4 + 1.5, 11, 1.8, 1.4, ['#ffb3cf', '#d9caff', '#c8f0d8'][i]); }
    if (k === 'dough') { b.ell(x + 4, 12.5, 4, 2, '#fff3dc'); b.rect(x + 9, 11, 5, 1, '#d9b38a'); }
  }

  window.SPR = { critter, furniture, drawFloor, drawWallFace, drawCap, FLOORS, WALLS, SPECIES, shade, Buf, OUT };
})();
