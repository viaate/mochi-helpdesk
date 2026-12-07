// world.js: the Mochi Co. office. Map, furniture, movement, camera and drawing.
(function () {
  'use strict';
  const T = 16, MW = 42, MH = 22;

  // ---------- map ----------
  const grid = Array.from({ length: MH }, () => Array(MW).fill('W'));
  const room = (x0, y0, x1, y1, f) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) grid[y][x] = f; };
  room(1, 3, 18, 9, 'o');      // open office
  room(20, 3, 30, 9, 'i');     // IT room
  room(27, 3, 30, 5, 's');     // server corner
  room(1, 13, 10, 20, 'k');    // kitchen
  room(12, 13, 21, 20, 'l');   // lobby / cafe front
  room(23, 13, 30, 20, 'b');   // break room
  room(32, 3, 40, 9, 'c');     // SOC (security operations center)
  room(19, 6, 19, 7, 'o');     // office <-> IT
  room(5, 10, 6, 12, 'k');     // office <-> kitchen
  room(17, 10, 18, 12, 'l');   // office <-> lobby (kept clear of the cafe counter)
  room(27, 10, 28, 12, 'b');   // IT <-> break room
  room(11, 16, 11, 17, 'l');   // kitchen <-> lobby
  room(22, 16, 22, 17, 'l');   // lobby <-> break room
  room(31, 6, 31, 7, 'c');     // IT <-> SOC

  const isWall = (x, y) => x < 0 || y < 0 || x >= MW || y >= MH || grid[y][x] === 'W';
  const AREA = [
    { name: 'Open office', x0: 1, y0: 3, x1: 18, y1: 9 }, { name: 'IT room', x0: 19, y0: 3, x1: 30, y1: 9 },
    { name: 'Bakery kitchen', x0: 1, y0: 13, x1: 10, y1: 20 }, { name: 'Cafe lobby', x0: 11, y0: 10, x1: 22, y1: 20 },
    { name: 'Break room', x0: 23, y0: 10, x1: 30, y1: 20 }, { name: 'SOC', x0: 31, y0: 3, x1: 40, y1: 9 },
  ];

  // ---------- furniture ----------
  // id lets the game attach text or actions. counter: you can talk across it.
  const FURN = [
    // office
    { id: 'shelf-office', k: 'bookshelf', x: 1, y: 3 },
    { id: 'desk-dumpling', k: 'desk', x: 3, y: 5, w: 2, counter: true, items: [{ k: 'pc', x: 3 }, { k: 'mug', x: 24, c: '#ff9cc2' }] },
    { id: 'desk-sprout', k: 'desk', x: 7, y: 5, w: 2, counter: true, items: [{ k: 'pc', x: 3 }, { k: 'miniplant', x: 22 }] },
    { id: 'desk-jelly', k: 'desk', x: 11, y: 5, w: 2, counter: true, items: [{ k: 'papers', x: 4 }, { k: 'mug', x: 22, c: '#86dcb8' }] },
    { id: 'desk-marsha', k: 'desk', x: 14, y: 5, w: 3, counter: true, items: [{ k: 'pc', x: 17 }, { k: 'papers', x: 4 }, { k: 'miniplant', x: 36 }] },
    { id: 'cooler', k: 'cooler', x: 18, y: 3 },
    { id: 'printer', k: 'printer', x: 1, y: 7 },
    { id: 'plant', k: 'plant', x: 1, y: 9, flowers: true },
    { id: 'plant', k: 'plant', x: 12, y: 9 },
    // IT
    { id: 'rack', k: 'rack', x: 27, y: 3 }, { id: 'rack', k: 'rack', x: 28, y: 3 }, { id: 'rack', k: 'rack', x: 29, y: 3 }, { id: 'rack', k: 'rack', x: 30, y: 3 },
    { id: 'desk-kiwi', k: 'desk', x: 21, y: 5, w: 2, counter: true, items: [{ k: 'pc', x: 3 }, { k: 'mug', x: 22, c: '#ffd77a' }] },
    { id: 'mydesk', k: 'desk', x: 24, y: 5, w: 2, counter: true, items: [{ k: 'mypc', x: 9 }, { k: 'miniplant', x: 1 }, { k: 'mug', x: 25, c: '#ff9cc2' }] },
    { id: 'shelf-it', k: 'bookshelf', x: 23, y: 3 },
    { id: 'boxes', k: 'boxes', x: 30, y: 9 },
    { id: 'catbed', k: 'catbed', x: 29, y: 8 },
    { id: 'plant', k: 'plant', x: 20, y: 9, flowers: true },
    { id: 'phone', k: 'phonestand', x: 26, y: 5 },
    // SOC
    { id: 'soc-desk', k: 'desk', x: 33, y: 6, w: 3, counter: true, items: [{ k: 'soc', x: 9 }, { k: 'mug', x: 3, c: '#b8a4ff' }] },
    { id: 'soc-desk2', k: 'desk', x: 37, y: 6, w: 3, counter: true, items: [{ k: 'soc', x: 9 }, { k: 'miniplant', x: 2 }] },
    { id: 'shelf-soc', k: 'bookshelf', x: 40, y: 3 },
    { id: 'plant', k: 'plant', x: 32, y: 3, flowers: true },
    { id: 'plant', k: 'plant', x: 40, y: 9 },
    { id: 'sofa-soc', k: 'sofa', x: 35, y: 9, w: 2, color: '#b6bbe6' },
    // kitchen
    { id: 'oven', k: 'oven', x: 1, y: 13 }, { id: 'oven', k: 'oven', x: 2, y: 13 },
    { id: 'fridge', k: 'fridge', x: 9, y: 13 },
    { id: 'island', k: 'counter', x: 2, y: 16, w: 4, counter: true, front: '#bfe8d4', items: [{ k: 'bowl', x: 3 }, { k: 'cupcakes', x: 20 }, { k: 'dough', x: 46 }] },
    { id: 'counter-biscuit', k: 'counter', x: 8, y: 16, w: 2, counter: true, front: '#ffd8a8', items: [{ k: 'dough', x: 1 }, { k: 'pc', x: 17 }] },
    { id: 'sacks', k: 'sacks', x: 1, y: 20 },
    { id: 'plant', k: 'plant', x: 10, y: 20 },
    // lobby
    { id: 'reception', k: 'reception', x: 13, y: 15, w: 3, counter: true, items: [{ k: 'register', x: 18 }, { k: 'cupcakes', x: 3 }] },
    { id: 'cakecase', k: 'cake', x: 19, y: 13, w: 3 },
    { id: 'plant', k: 'plant', x: 12, y: 13, flowers: true },
    { id: 'sofa-lobby', k: 'sofa', x: 12, y: 19, w: 2, color: '#ffc2d6' },
    { id: 'table', k: 'table', x: 20, y: 18, treat: 'cupcake' },
    { id: 'plant', k: 'plant', x: 21, y: 20 },
    // break room
    { id: 'coffee', k: 'counter', x: 23, y: 13, w: 3, front: '#ffd2bf', items: [{ k: 'coffee', x: 3 }, { k: 'mug', x: 20, c: '#ff9cc2' }, { k: 'mug', x: 28, c: '#86dcb8' }] },
    { id: 'vending', k: 'vending', x: 29, y: 13 },
    { id: 'fridge', k: 'fridge', x: 30, y: 13 },
    { id: 'table', k: 'table', x: 25, y: 17, treat: 'mug' },
    { id: 'table', k: 'table', x: 29, y: 18, treat: 'cupcake' },
    { id: 'sofa-break', k: 'sofa', x: 23, y: 20, w: 2, color: '#c9b6ff' },
    { id: 'plant', k: 'plant', x: 30, y: 20, flowers: true },
  ];
  const DECOR = [ // on wall faces: y is the upper face row
    { k: 'window', x: 3, y: 1 }, { k: 'window', x: 8, y: 1 }, { k: 'board', x: 11, y: 1 }, { k: 'window', x: 15, y: 1 }, { k: 'clock', x: 13, y: 1 },
    { k: 'sign', x: 21, y: 1 }, { k: 'window', x: 24, y: 1 }, { k: 'clock', x: 26, y: 1 },
    { k: 'shelfjars', x: 3, y: 11 }, { k: 'poster', x: 8, y: 11, c: '#ffd77a' },
    { k: 'logo', x: 14, y: 11 }, { k: 'menu', x: 12, y: 11 },
    { k: 'poster', x: 25, y: 11, c: '#b8a4ff' }, { k: 'clock', x: 30, y: 11 },
    { k: 'screens', x: 33, y: 1 }, { k: 'screens', x: 36, y: 1 }, { k: 'clock', x: 39, y: 1 },
  ];
  const RUGS = [{ x: 6, y: 7, w: 6, h: 2, c: '#ffc9dc' }, { x: 15, y: 17, w: 4, h: 2, c: '#d9caff' }, { x: 25, y: 7, w: 4, h: 2, c: '#c8f0d8' }, { x: 16, y: 20, w: 2, h: 1, c: '#ffb3cf', mat: true }];
  const DOOR = { x: 16, y: 21, w: 2 };

  const solid = new Set();
  for (const f of FURN) for (let i = 0; i < (f.w || 1); i++) solid.add((f.x + i) + ',' + f.y);
  const furnAt = (x, y) => FURN.find(f => y === f.y && x >= f.x && x < f.x + (f.w || 1)) || null;

  // ---------- pre-rendered layers ----------
  let mapCv = null;
  const furnCv = new Map(), propCv = new Map();
  function wallPart(x, y) {
    if (!isWall(x, y)) return null;
    if (y + 1 < MH && !isWall(x, y + 1)) return 'low';
    if (y + 2 < MH && isWall(x, y + 1) && !isWall(x, y + 2)) return 'high';
    return 'cap';
  }
  function roomBelow(x, y) { for (let yy = y; yy < MH; yy++) if (!isWall(x, yy)) return grid[yy][x]; return 'o'; }
  function buildMap() {
    mapCv = document.createElement('canvas'); mapCv.width = MW * T; mapCv.height = MH * T;
    const g = mapCv.getContext('2d');
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const px = x * T, py = y * T, part = wallPart(x, y);
      if (!part) SPR.drawFloor(g, px, py, grid[y][x], x, y);
      else if (part === 'cap') SPR.drawCap(g, px, py, { n: y > 0 && !isWall(x, y - 1), s: y < MH - 1 && !isWall(x, y + 1) && false, w: x > 0 && !isWall(x - 1, y), e: x < MW - 1 && !isWall(x + 1, y) });
      else SPR.drawWallFace(g, px, py, roomBelow(x, y), part);
    }
    // soft shadow along the foot of every wall face
    g.fillStyle = 'rgba(74,51,82,.16)';
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (!isWall(x, y) && isWall(x, y - 1)) g.fillRect(x * T, y * T, T, 3);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (!isWall(x, y) && isWall(x - 1, y)) g.fillRect(x * T, y * T, 2, T);
    for (const r of RUGS) drawRug(g, r);
    for (const d of DECOR) drawDecor(g, d);
    const door = SPR.furniture('door', { w: DOOR.w }); g.drawImage(door.cv, DOOR.x * T, DOOR.y * T);
    for (const f of FURN) if (!furnCv.has(f)) furnCv.set(f, SPR.furniture(f.k, f));
  }
  function drawRug(g, r) {
    const x = r.x * T + 2, y = r.y * T + 2, w = r.w * T - 4, h = r.h * T - 4;
    g.fillStyle = SPR.shade(r.c, -0.15); g.fillRect(x + 2, y, w - 4, h); g.fillRect(x, y + 2, w, h - 4);
    g.fillStyle = r.c; g.fillRect(x + 3, y + 1, w - 6, h - 2); g.fillRect(x + 1, y + 3, w - 2, h - 6);
    g.fillStyle = SPR.shade(r.c, 0.45);
    if (r.mat) { g.fillRect(x + 6, y + h / 2 - 1, w - 12, 2); return; }
    for (let i = x + 8; i < x + w - 6; i += 10) { g.fillRect(i, y + h / 2 - 1, 3, 3); g.fillRect(i + 1, y + h / 2 - 2, 1, 5); g.fillRect(i - 1, y + h / 2, 5, 1); }
    g.fillRect(x + 4, y + 3, w - 8, 1); g.fillRect(x + 4, y + h - 4, w - 8, 1);
  }
  const WIDE = ['window', 'board', 'logo', 'menu', 'shelfjars', 'screens'];
  function drawDecor(g, d) {
    const px = d.x * T, py = d.y * T;
    const B = new SPR.Buf(WIDE.includes(d.k) ? 32 : 16, 32);
    switch (d.k) {
      case 'window':
        B.rect(3, 4, 26, 22, '#ffffff'); B.rect(5, 6, 22, 18, '#bfe6ff'); B.rect(5, 15, 22, 9, '#dff3ff');
        B.ell(12, 12, 4, 2, '#ffffff'); B.ell(15, 11, 3, 2.5, '#ffffff'); B.rect(15, 6, 2, 18, '#ffffff');
        B.rect(3, 4, 4, 22, '#ffc2d6'); B.rect(25, 4, 4, 22, '#ffc2d6'); B.rect(4, 5, 1, 20, '#ffd9e6'); B.rect(26, 5, 1, 20, '#ffd9e6');
        B.rect(1, 26, 30, 2, '#f3e4ff'); B.outline(); break;
      case 'board':
        B.rect(2, 5, 28, 17, '#ffffff'); B.rect(2, 5, 28, 1, '#f4f0ff');
        B.rect(5, 8, 8, 1, '#7fb8ff'); B.rect(5, 11, 12, 1, '#7fb8ff'); B.rect(5, 14, 6, 1, '#ff8fb7');
        B.ell(23, 12, 1.6, 1.6, '#ff8fb7'); B.ell(26, 12, 1.6, 1.6, '#ff8fb7'); B.poly([[21.4, 12.5], [27.6, 12.5], [24.5, 16]], '#ff8fb7');
        B.rect(6, 22, 20, 2, '#d9d0e2'); B.rect(8, 22, 3, 1, '#86dcb8'); B.outline(); break;
      case 'clock':
        B.ell(8, 8, 5.5, 5.5, '#ffffff'); B.rect(8, 4, 1, 4, '#4a3352'); B.rect(8, 8, 3, 1, '#4a3352'); B.set(8, 3, '#ff8fb7'); B.outline(); break;
      case 'sign':
        B.rect(1, 6, 14, 12, '#ff9ec4'); B.rect(1, 6, 14, 1, '#ffc2da');
        B.rect(4, 9, 1, 6, '#ffffff'); B.rect(7, 9, 5, 1, '#ffffff'); B.rect(9, 9, 1, 6, '#ffffff');
        B.outline(); break;
      case 'poster':
        B.rect(3, 4, 10, 14, d.c || '#ffd77a'); B.rect(5, 12, 6, 4, '#f2b07a'); B.ell(8, 10, 3.4, 2.6, '#ffffff'); B.set(8, 7, '#ff5f8f'); B.outline(); break;
      case 'logo':
        B.ell(16, 13, 10, 10, '#ffffff'); B.ell(16, 13, 8.5, 8.5, '#ffb3cf');
        B.ell(12.5, 13, 2.6, 2.6, '#fffaf0'); B.ell(16, 13, 2.6, 2.6, '#b8ecc6'); B.ell(19.5, 13, 2.6, 2.6, '#ffc2d6'); B.rect(9, 13, 14, 1, '#d9b38a');
        B.outline(); break;
      case 'menu':
        B.rect(2, 4, 28, 20, '#5a3f4f'); B.rect(2, 4, 28, 1, '#7a5a6e');
        for (let i = 0; i < 4; i++) { B.rect(5, 8 + i * 4, 12, 1, '#fffaf3'); B.rect(22, 8 + i * 4, 4, 1, '#ffd77a'); }
        B.outline(); break;
      case 'screens': // the SOC video wall: a map of sign-ins and a line chart
        B.rect(1, 3, 30, 22, '#5b4f6e'); B.rect(2, 4, 28, 20, '#2f2a4a');
        for (const [x, y] of [[6, 9], [9, 8], [12, 10], [15, 8], [20, 9], [24, 11], [8, 13], [22, 13]]) B.rect(x, y, 2, 1, '#6f6fa8');
        B.set(10, 9, '#86f0c2'); B.set(21, 10, '#86f0c2'); B.set(25, 12, '#ff5f8f');
        for (let i = 0; i < 24; i++) B.set(4 + i, 21 - Math.round(2 + 2 * Math.sin(i * 0.7) + (i > 16 ? (i - 16) * 0.5 : 0)), '#8fc9ff');
        B.rect(2, 24, 28, 2, '#4a3f5e'); B.outline(); break;
      case 'shelfjars':
        B.rect(1, 18, 30, 2, '#d6a27a');
        [['#ffd77a', 4], ['#ff9cc2', 11], ['#86dcb8', 18], ['#b8a4ff', 25]].forEach(([c, x]) => { B.rect(x, 11, 5, 7, '#f5fbff'); B.rect(x + 1, 13, 3, 5, c); B.rect(x, 10, 5, 1, '#d6a27a'); });
        B.outline(); break;
    }
    g.drawImage(B.canvas(), px, py);
  }

  // ---------- state ----------
  const W = {
    T, MW, MH, grid, FURN, DECOR,
    cv: null, g: null, scale: 3, cam: { x: 0, y: 0 },
    player: null, npcs: [], props: [], frozen: true, attract: true, time: 0,
    held: [], onInteract: null, onMenu: null, onStep: null, sparkle: null,
  };
  W.newPlayer = (spec, x, y, dir) => ({ spec, tx: x, ty: y, x: x * T, y: y * T, dir: dir || 'down', moving: false, dist: 0, run: false });

  function occupied(x, y, self) {
    if (isWall(x, y) || solid.has(x + ',' + y)) return true;
    if (W.npcs.some(n => n.visible && n !== self && n.x === x && n.y === y)) return true;
    if (W.props.some(p => p.visible && p.x === x && p.y === y && p.solid)) return true;
    if (self !== W.player && W.player && W.player.tx === x && W.player.ty === y) return true;
    return false;
  }
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  W.facing = () => {
    const p = W.player; const [dx, dy] = DIRS[p.dir];
    const fx = p.tx + dx, fy = p.ty + dy;
    const npc = W.npcs.find(n => n.visible && n.x === fx && n.y === fy);
    if (npc) return { npc };
    const prop = W.props.find(q => q.visible && q.x === fx && q.y === fy);
    if (prop) return { prop };
    const f = furnAt(fx, fy);
    if (f && f.counter) { const beyond = W.npcs.find(n => n.visible && n.x === fx + dx && n.y === fy + dy); if (beyond) return { npc: beyond }; }
    if (f) return { furn: f };
    if (isWall(fx, fy)) {
      const d = DECOR.find(d => fx >= d.x && fx < d.x + (WIDE.includes(d.k) ? 2 : 1) && (fy === d.y || fy === d.y + 1));
      if (d) return { decor: d };
      if (fx >= DOOR.x && fx < DOOR.x + DOOR.w && fy === DOOR.y) return { door: true };
    }
    return null;
  };
  W.area = () => { const p = W.player; const a = AREA.find(a => p.tx >= a.x0 && p.tx <= a.x1 && p.ty >= a.y0 && p.ty <= a.y1); return a ? a.name : ''; };

  // ---------- input ----------
  const KEYDIR = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  W.press = (dir, down) => { W.held = W.held.filter(d => d !== dir); if (down) { W.held.push(dir); W.tap = dir; } };
  W.clearHeld = () => { W.held = []; W.tap = null; if (W.player) W.player.run = false; };
  W.keydown = e => {
    if (KEYDIR[e.code]) { if (!e.repeat) W.press(KEYDIR[e.code], true); return true; }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyX') { if (W.player) W.player.run = true; return true; }
    return false;
  };
  W.keyup = e => {
    if (KEYDIR[e.code]) W.press(KEYDIR[e.code], false);
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyX') && W.player) W.player.run = false;
  };

  // ---------- update ----------
  // Free movement: the player walks smoothly in 8 directions and stops the moment keys are let go.
  // tx/ty is the tile under the player's feet, used for talking, areas and saving.
  const WALK = 5.4 * T, RUN = 9 * T;          // pixels per second
  const BOX = { l: 3, r: 13, t: 9, b: 15 };    // the feet, narrower than a tile so doorways are easy
  function blockedAt(px, py, p) {
    const x0 = Math.floor((px + BOX.l) / T), x1 = Math.floor((px + BOX.r - 0.01) / T);
    const y0 = Math.floor((py + BOX.t) / T), y1 = Math.floor((py + BOX.b - 0.01) / T);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (occupied(x, y, p)) return true;
    return false;
  }
  function moveAxis(p, ax, amt) { // move up to amt pixels along one axis, stopping at anything solid
    let moved = 0, left = Math.abs(amt); const s = Math.sign(amt);
    while (left > 0) {
      const st = Math.min(1, left), nx = ax === 'x' ? p.x + s * st : p.x, ny = ax === 'y' ? p.y + s * st : p.y;
      if (blockedAt(nx, ny, p)) break;
      p.x = nx; p.y = ny; moved += st; left -= st;
    }
    return moved;
  }
  // Walking straight into a corner? Slide sideways onto the open lane (makes doorways painless).
  function cornerAssist(p, ax, s, budget) {
    const other = ax === 'x' ? 'y' : 'x', cur = p[other], lane = Math.round(cur / T) * T, diff = lane - cur;
    if (!diff || Math.abs(diff) > 9) return 0;
    const tx = ax === 'x' ? p.x + s : lane, ty = ax === 'y' ? p.y + s : lane;
    if (blockedAt(tx, ty, p)) return 0;
    return moveAxis(p, other, Math.sign(diff) * Math.min(Math.abs(diff), budget));
  }
  // Tofu (or any follower) walks your path a few steps behind you.
  const trail = [];
  W.follower = null; W.fol = null;
  // Start a step behind you (or beside you, if that spot is a wall), never on top of you.
  const BEHIND = { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] };
  W.resetFollower = () => {
    trail.length = 0; const p = W.player; if (!p) { W.fol = null; return; }
    const b = BEHIND[p.dir] || [0, 1], tries = [b, [b[1], b[0]], [-b[1], -b[0]], [-b[0], -b[1]]];
    const spot = tries.map(([dx, dy]) => ({ x: p.x + dx * 28, y: p.y + dy * 28 })).find(s => !blockedAt(s.x, s.y, p));
    W.fol = { x: spot ? spot.x : p.x, y: spot ? spot.y : p.y, dir: p.dir, moving: false, dist: 0, hide: !spot };
    if (spot) trail.push({ x: spot.x, y: spot.y, dir: p.dir });
  };
  function follow(p, moved) {
    if (!W.follower) return;
    if (!W.fol) W.resetFollower();
    if (moved > 0) { trail.push({ x: p.x, y: p.y, dir: p.dir }); if (trail.length > 600) trail.shift(); }
    // walk back along the path until we are ~28px behind (far enough that the sprites never overlap)
    let need = 28, i = trail.length - 1, px = p.x, py = p.y;
    while (i >= 0) { const q = trail[i], d = Math.hypot(px - q.x, py - q.y); if (d >= need) break; need -= d; px = q.x; py = q.y; i--; }
    if (i < 0) return;
    const q = trail[i], f = W.fol, nd = Math.hypot(q.x - f.x, q.y - f.y);
    f.moving = nd > 0.3; if (f.moving) { f.dist += nd; f.dir = q.dir; } f.x = q.x; f.y = q.y;
    if (f.hide && Math.hypot(p.x - f.x, p.y - f.y) > 12) f.hide = false;
    if (trail.length > 200 && i > 50) trail.splice(0, i - 50);
  }
  function update(dt) {
    W.time += dt;
    const p = W.player;
    if (!p) return;
    const vert = W.held.filter(h => h === 'up' || h === 'down').pop(), horiz = W.held.filter(h => h === 'left' || h === 'right').pop();
    let moved = 0;
    if (!W.frozen) {
      // A quick tap (down and up before the next frame) just turns to face that way.
      if (W.tap && !W.held.length) p.dir = W.tap;
      if (vert || horiz) {
        // Face the newest key, but don't flip-flop while walking diagonally.
        if (!(vert && horiz)) p.dir = vert || horiz;
        else if (p.dir !== vert && p.dir !== horiz) p.dir = W.held[W.held.length - 1];
        const ix = horiz ? DIRS[horiz][0] : 0, iy = vert ? DIRS[vert][1] : 0;
        const sp = (W.boost ? (p.run ? RUN * 1.35 : RUN) : (p.run ? RUN : WALK)) * dt * (ix && iy ? Math.SQRT1_2 : 1);
        const mx = ix ? moveAxis(p, 'x', ix * sp) : 0, my = iy ? moveAxis(p, 'y', iy * sp) : 0;
        moved = mx + my;
        if (!moved && ix && !iy) moved = cornerAssist(p, 'x', ix, sp);
        if (!moved && iy && !ix) moved = cornerAssist(p, 'y', iy, sp);
      }
    }
    W.tap = null;
    p.moving = moved > 0;
    if (p.moving) p.dist += moved;
    follow(p, moved);
    const tx = Math.floor((p.x + 8) / T), ty = Math.floor((p.y + 12) / T);
    if (tx !== p.tx || ty !== p.ty) { p.tx = tx; p.ty = ty; W.onStep && W.onStep(tx, ty); }
  }

  // ---------- drawing ----------
  function camera() {
    const vw = W.cv.width, vh = W.cv.height, mw = MW * T, mh = MH * T;
    let cx, cy;
    if (W.attract || !W.player) { cx = 17 * T + Math.sin(W.time * 0.18) * 7 * T; cy = 11 * T + Math.cos(W.time * 0.13) * 3 * T; }
    else { cx = W.player.x + 8; cy = W.player.y + 4; }
    W.cam.x = vw >= mw ? Math.round((mw - vw) / 2) : Math.round(Math.max(0, Math.min(mw - vw, cx - vw / 2)));
    W.cam.y = vh >= mh ? Math.round((mh - vh) / 2) : Math.round(Math.max(0, Math.min(mh - vh, cy - vh / 2)));
  }
  function bg(g) {
    g.fillStyle = '#2f2340'; g.fillRect(0, 0, W.cv.width, W.cv.height);
    g.fillStyle = '#4a3a5e';
    for (let i = 0; i < 60; i++) { const x = (i * 97 - W.cam.x * 0.3) % W.cv.width, y = (i * 53 - W.cam.y * 0.3) % W.cv.height; g.fillRect((x + W.cv.width) % W.cv.width, (y + W.cv.height) % W.cv.height, 1, 1); }
  }
  function drawCritter(g, spec, x, y, dir, frame, extra) {
    g.fillStyle = 'rgba(74,51,82,.2)';
    g.beginPath(); g.ellipse(x + 8, y + 15, 6, 2.5, 0, 0, Math.PI * 2); g.fill();
    const cv = SPR.critter(spec, dir, frame);
    g.drawImage(cv, Math.round(x - 2), Math.round(y - 14 + (extra || 0)));
  }
  function bubble(g, x, y, kind) {
    const bx = Math.round(x + 4), by = Math.round(y - 25 + Math.sin(W.time * 5) * 1.5);
    g.fillStyle = '#4a3352'; g.fillRect(bx, by, 9, 11); g.fillRect(bx - 1, by + 1, 11, 9);
    g.fillStyle = '#ffffff'; g.fillRect(bx + 1, by + 1, 7, 9); g.fillRect(bx, by + 2, 9, 7);
    g.fillStyle = '#4a3352'; g.fillRect(bx + 3, by + 11, 3, 1); g.fillRect(bx + 4, by + 12, 1, 1);
    if (kind === '!') { g.fillStyle = '#ff5f8f'; g.fillRect(bx + 4, by + 2, 1, 5); g.fillRect(bx + 3, by + 3, 3, 3); g.fillRect(bx + 4, by + 8, 1, 1); }
    else if (kind === '...') { g.fillStyle = '#9b86b5'; g.fillRect(bx + 1, by + 5, 1, 1); g.fillRect(bx + 4, by + 5, 1, 1); g.fillRect(bx + 7, by + 5, 1, 1); }
    else if (kind === 'job') { g.fillStyle = '#b8743a'; g.fillRect(bx + 1, by + 4, 7, 5); g.fillStyle = '#8a5326'; g.fillRect(bx + 3, by + 2, 3, 1); g.fillRect(bx + 3, by + 3, 1, 1); g.fillRect(bx + 5, by + 3, 1, 1); g.fillRect(bx + 1, by + 6, 7, 1); g.fillStyle = '#ffd77a'; g.fillRect(bx + 4, by + 6, 1, 1); }
    else if (kind === '?') { g.fillStyle = '#7a52c7'; g.fillRect(bx + 3, by + 2, 3, 1); g.fillRect(bx + 2, by + 3, 1, 1); g.fillRect(bx + 6, by + 3, 1, 2); g.fillRect(bx + 5, by + 5, 1, 1); g.fillRect(bx + 4, by + 6, 1, 1); g.fillRect(bx + 4, by + 8, 1, 1); }
    else { g.fillStyle = '#ff5f8f'; g.fillRect(bx + 2, by + 3, 2, 2); g.fillRect(bx + 5, by + 3, 2, 2); g.fillRect(bx + 2, by + 4, 5, 2); g.fillRect(bx + 3, by + 6, 3, 1); g.fillRect(bx + 4, by + 7, 1, 1); }
  }
  function render() {
    const g = W.g; camera();
    g.imageSmoothingEnabled = false;
    bg(g);
    g.save(); g.translate(-W.cam.x, -W.cam.y);
    g.drawImage(mapCv, 0, 0);
    const list = [];
    for (const f of FURN) list.push({ y: (f.y + 1) * T, z: 0, draw: () => { let s = furnCv.get(f); if (!s) { s = SPR.furniture(f.k, f); furnCv.set(f, s); } g.drawImage(s.cv, f.x * T + s.ox, f.y * T + s.oy); furnExtra(g, f); } });
    for (const q of W.props) if (q.visible) list.push({ y: (q.y + 1) * T + (q.above ? 1 : 0), z: 0, draw: () => { let s = propCv.get(q.k); if (!s) { s = SPR.furniture(q.k, q); propCv.set(q.k, s); } g.drawImage(s.cv, q.x * T + s.ox, q.y * T + s.oy); } });
    for (const n of W.npcs) if (n.visible) list.push({ y: (n.y + 1) * T, z: 1, draw: () => drawCritter(g, n.spec, n.x * T, n.y * T, n.dir, 0, (Math.floor(W.time * 1.6 + n.x) % 4 === 0) ? 0 : 0) });
    if (W.follower && W.fol && !W.fol.hide && W.player && !W.attract) { const f = W.fol, ph = f.dist / (T * 0.9), fr = f.moving ? ((ph % 1) < 0.5 ? (Math.floor(ph) % 2 ? 1 : 2) : 0) : 0; list.push({ y: f.y + T - 0.5, z: 1.5, draw: () => drawCritter(g, W.follower, f.x, f.y, f.dir, fr) }); }
    if (W.player && !W.attract) { const p = W.player; const ph = p.dist / (T * 0.9), fr = p.moving ? ((ph % 1) < 0.5 ? (Math.floor(ph) % 2 ? 1 : 2) : 0) : 0; list.push({ y: p.y + T, z: 2, draw: () => drawCritter(g, p.spec, p.x, p.y, p.dir, fr) }); }
    list.sort((a, b) => a.y - b.y || a.z - b.z);
    for (const it of list) it.draw();
    for (const n of W.npcs) if (n.visible && n.bubble) bubble(g, n.x * T, n.y * T, n.bubble);
    for (const m of (W.marks || [])) bubble(g, m.x, m.y, m.kind);
    if (W.sparkle) sparkle(g, W.sparkle.x * T + 16, W.sparkle.y * T - 18);
    if (W.pointer && W.player && !W.attract) pointer(g, W.pointer);
    g.restore();
  }
  // A pink arrow that circles your head and points at a tile. Close up, it bounces over the thing itself.
  function pointer(g, to) {
    const p = W.player, cx = p.x + 8, cy = p.y - 4, tx = to.x * T + 8, ty = to.y * T + 4;
    const dx = tx - cx, dy = ty - cy, dist = Math.hypot(dx, dy), bob = Math.sin(W.time * 6) * 1.5;
    const tri = (x, y, ang, len, half) => {
      const ux = Math.cos(ang), uy = Math.sin(ang);
      return [[x + ux * len, y + uy * len], [x - uy * half, y + ux * half], [x + uy * half, y - ux * half]];
    };
    const fill = (pts, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); g.lineTo(pts[1][0], pts[1][1]); g.lineTo(pts[2][0], pts[2][1]); g.closePath(); g.fill(); };
    if (dist < 64) { // getting close: a pulsing ring around the spot itself
      const k = (W.time * 1.6) % 1, rx = 7 + k * 6, a = 1 - k;
      g.strokeStyle = `rgba(255,95,143,${a})`; g.lineWidth = 1.6;
      g.beginPath(); g.ellipse(Math.round(tx), Math.round(to.y * T + 10), rx, rx * 0.55, 0, 0, Math.PI * 2); g.stroke();
    }
    // far away: a round bubble over your head with an arrow inside, turning toward the target
    const ang = Math.atan2(dy, dx), ux = Math.cos(ang), uy = Math.sin(ang);
    const bx = Math.round(p.x + 8), by = Math.round(p.y - 26 + bob);
    g.fillStyle = '#4a3352'; g.beginPath(); g.arc(bx, by, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(bx, by, 7.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ff5f8f'; g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(bx - ux * 4.6, by - uy * 4.6); g.lineTo(bx + ux * 1.5, by + uy * 1.5); g.stroke();
    fill(tri(bx + ux * 0.5, by + uy * 0.5, ang, 5.2, 4), '#ff5f8f');
    // and a little tail pointing down at you
    g.fillStyle = '#4a3352'; g.fillRect(bx - 1, by + 9, 3, 1); g.fillRect(bx, by + 10, 1, 1);
  }
  function furnExtra(g, f) {
    if (f.k === 'rack') {
      const x = f.x * T, y = f.y * T - 18;
      for (let r = 0; r < 7; r++) {
        const on = Math.sin(W.time * (2 + ((f.x * 7 + r * 3) % 5)) + r * 1.7 + f.x) > 0.1;
        g.fillStyle = on ? (r % 3 === 0 ? '#ff9cc2' : '#86f0c2') : '#4b3f63'; g.fillRect(x + 11, y + 4 + r * 4, 2, 1);
        g.fillStyle = (r + f.x) % 2 ? '#86f0c2' : '#4b3f63'; g.fillRect(x + 3, y + 4 + r * 4, 1, 1);
      }
    }
    if ((f.id === 'mydesk' && W.glowPc === true) || (W.glowPc && W.glowPc.id === f.id)) {
      const a = 0.35 + 0.25 * Math.sin(W.time * 4), ix = f.id === 'mydesk' ? 9 : W.glowPc.item;
      g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(f.x * T + ix + 1, f.y * T - 13, 11, 7);
    }
    if (f.id === 'phone' && W.ringing) {
      const t = W.time * 9, j = Math.round(Math.sin(t) * 1);
      g.fillStyle = '#ff7fae'; g.fillRect(f.x * T + 3 + j, f.y * T - 7, 10, 2);
      const n = (W.time * 1.4) % 1, nx = f.x * T + 13 + n * 4, ny = f.y * T - 12 - n * 8;
      g.fillStyle = '#4a3352'; g.fillRect(nx, ny, 1, 4); g.fillRect(nx - 2, ny + 3, 2, 2); g.fillRect(nx, ny, 3, 1);
    }
    if (f.id === 'mydesk' && W.rgb) { // RGB desk lights: a rainbow rim on the monitor and a strip along the desk
      const x0 = f.x * T, y0 = f.y * T, hue = i => `hsl(${(W.time * 120 + i * 24) % 360},95%,66%)`;
      for (let i = 0; i < 15; i++) { g.fillStyle = hue(i); g.fillRect(x0 + 8 + i, y0 - 15, 1, 1); g.fillRect(x0 + 22 - i, y0 - 5, 1, 1); }
      for (let j = 0; j < 9; j++) { g.fillStyle = hue(15 + j); g.fillRect(x0 + 22, y0 - 14 + j, 1, 1); g.fillStyle = hue(j); g.fillRect(x0 + 8, y0 - 6 - j, 1, 1); }
      for (let i = 0; i < 30; i++) { g.fillStyle = hue(i * 0.6); g.fillRect(x0 + 1 + i, y0 + 4, 1, 1); }
    }
    if (f.k === 'catbed' && !f.empty) {
      const t = (W.time * 0.7) % 3;
      g.fillStyle = '#9b86b5'; const zx = f.x * T + 11 + t * 2, zy = f.y * T - 2 - t * 4;
      if (t < 2.4) { g.fillRect(zx, zy, 3, 1); g.fillRect(zx + 1, zy + 1, 1, 1); g.fillRect(zx, zy + 2, 3, 1); }
    }
  }
  function sparkle(g, x, y) {
    const t = W.time * 3, s = 2 + Math.round(Math.sin(t) * 1);
    g.fillStyle = '#ffffff';
    g.fillRect(x - s, y, s * 2 + 1, 1); g.fillRect(x, y - s, 1, s * 2 + 1);
    g.fillStyle = '#ff8fb7'; g.fillRect(x, y, 1, 1);
    g.fillStyle = '#ffe08a'; g.fillRect(x + 6, y + 4 + Math.round(Math.sin(t + 2)), 1, 1); g.fillRect(x - 6, y + 3 + Math.round(Math.cos(t)), 1, 1);
  }

  function resize() {
    const s = Math.max(2, Math.floor(Math.min(innerWidth / (T * 15), innerHeight / (T * 10))));
    W.scale = s;
    W.cv.width = Math.ceil(innerWidth / s); W.cv.height = Math.ceil(innerHeight / s);
    W.cv.style.width = W.cv.width * s + 'px'; W.cv.style.height = W.cv.height * s + 'px';
    W.g.imageSmoothingEnabled = false;
  }
  let last = 0;
  function loop(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
    update(dt); render();
    requestAnimationFrame(loop);
  }
  W.init = cv => {
    W.cv = cv; W.g = cv.getContext('2d');
    buildMap(); resize();
    addEventListener('resize', resize);
    requestAnimationFrame(loop);
  };
  W.isWall = isWall; W.occupied = occupied; W.furnAt = furnAt;
  // Put extra things on a desk (like the rubber duck) and redraw it.
  W.furnFlag = (id, key, val) => { const f = FURN.find(x => x.id === id); if (!f || f[key] === val) return; f[key] = val; furnCv.delete(f); };
  W.deskExtras = (id, extra) => { const f = FURN.find(x => x.id === id); if (!f) return; f.base = f.base || f.items.slice(); f.items = f.base.concat(extra || []); furnCv.delete(f); };
  window.WORLD = W;
})();
