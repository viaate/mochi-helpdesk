// game.js: story, saving, dialogue, menus and the computer you fix things on.
(function () {
  'use strict';
  const A = window.AD, TK = window.TICKETS, W = window.WORLD, SEC = window.SEC;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isTouch = matchMedia('(pointer: coarse)').matches;

  // ---------------- save ----------------
  const KEY = 'mochi-helpdesk-v1';
  let S = null;
  function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 1 ? s : null; } catch (e) { return null; } }
  let saveT = 0;
  function save(now) {
    if (!S) return;
    if (W.player) { S.player.x = W.player.tx; S.player.y = W.player.ty; S.player.dir = W.player.dir; }
    const doIt = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked: keep playing */ } };
    clearTimeout(saveT); if (now) doIt(); else saveT = setTimeout(doIt, 400);
  }
  function fresh(player) { return { v: 1, player, ti: 0, phase: 'todo', done: {}, xp: 0, world: null, start: 0, sandbox: null, sound: true, intro: false, grad: false, final: false, job: null, walk: null, call: null, answers: null, shifts: 0, seenApps: [], talks: {}, side: {},
    coins: 0, earned: 0, inv: {}, certs: {}, retake: {}, streak: 0, quiz: { tokens: 1, seen: [] }, buff: null, wall: null }; }

  // ---------------- sound ----------------
  let AC = null;
  function beep(f, d, type, vol, when) {
    if (!S || !S.sound) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      const t = AC.currentTime + (when || 0), o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol || 0.04, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) { /* no audio, no problem */ }
  }
  const SFX = {
    blip: () => beep(620 + Math.random() * 80, 0.04, 'square', 0.02),
    ok: () => { beep(660, 0.08, 'square', 0.035); beep(990, 0.1, 'square', 0.03, 0.07); },
    open: () => { beep(520, 0.06, 'triangle', 0.05); beep(780, 0.08, 'triangle', 0.05, 0.05); },
    bad: () => { beep(220, 0.12, 'sawtooth', 0.03); beep(180, 0.16, 'sawtooth', 0.03, 0.1); },
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, 0.14, 'square', 0.035, i * 0.09)),
    coin: () => { beep(988, 0.05, 'square', 0.03); beep(1319, 0.16, 'square', 0.03, 0.05); },
  };

  // ---------------- cast ----------------
  const NPCS = [
    { id: 'kiwi', name: 'Kiwi', where: 'the IT room', spec: { species: 'owl', fur: '#9cc97a', shirt: '#b8a4ff', badge: true }, x: 21, y: 4, dir: 'down',
      chat: ['Hoo! The server rack hums when it\'s happy.', 'Tip: in PowerShell, Tab finishes names for you. Up arrow brings back your last command.', 'Always check your work after a fix. It earns you a star!', 'Type "cat notes.txt" in PowerShell for my cheat sheet. Hoo.'] },
    { id: 'bun', name: 'Bun', where: 'the kitchen', spec: { species: 'bunny', shirt: '#ffffff', apron: true, acc: 'bow' }, x: 3, y: 15, dir: 'down',
      chat: ['Croissant count today: 212. Not that I\'m counting.', 'Flour on my paws, flour on my ears, flour EVERYWHERE.'] },
    { id: 'biscuit', name: 'Biscuit', where: 'the kitchen', spec: { species: 'bear', shirt: '#ffffff', apron: true, acc: 'chef' }, x: 8, y: 15, dir: 'down',
      chat: ['Head Baker by morning, head napper by afternoon.', 'Bun\'s croissants are good. Mine are better. Don\'t tell her.'] },
    { id: 'mocha', name: 'Mocha', where: 'the cafe lobby', spec: { species: 'cat', fur: '#f3b27c', shirt: '#ff9cc2', acc: 'bow' }, x: 14, y: 14, dir: 'down',
      chat: ['The cake case is my pride and joy. Don\'t lean on it!', 'Today\'s special is strawberry daifuku. Purr-fect choice.'] },
    { id: 'pip', name: 'Pip', where: 'the break room', spec: { species: 'frog', shirt: '#ffd77a' }, x: 24, y: 16, dir: 'down',
      chat: ['Coffee is just bean soup. Ribbit.', 'Did you know frogs can\'t blink and drink coffee at the same time? I made that up.'] },
    { id: 'dumpling', name: 'Dumpling', where: 'the office', spec: { species: 'panda', shirt: '#b8a4ff', acc: 'glasses' }, x: 3, y: 4, dir: 'down',
      chat: ['Paperwork is my cardio.', 'If you need a stapler, I have nine.'] },
    { id: 'marsha', name: 'Marsha', where: 'the office', spec: { species: 'sheep', shirt: '#ff9cc2', acc: 'flower' }, x: 15, y: 4, dir: 'down',
      chat: ['Mochi Co. started as one tiny mochi cart, you know. Now look at us!', 'Do take your breaks, dear. The break room has snacks.'], show: () => !walkOn() },
    { id: 'jelly', name: 'Jelly', where: 'the office', spec: { species: 'bear', fur: '#f7c6db', shirt: '#ffd77a', acc: 'bow' }, x: 12, y: 4, dir: 'down',
      chat: ['Debits on the left, credits on the right, snacks in the middle.', 'I hover over every link now before I click. Every. Single. One.'], show: () => S.ti >= TK.idx('t16') },
    { id: 'hazel', name: 'Hazel', where: 'the cafe lobby', spec: { species: 'hedgehog', shirt: '#86dcb8', apron: true }, x: 16, y: 14, dir: 'down',
      chat: ['One matcha latte, extra foam, coming right up!', 'I\'m a little prickly before my first coffee. Literally.'] },
    { id: 'saffron', name: 'Saffron', where: 'the SOC (through the IT room)', spec: { species: 'cat', fur: '#6a5f72', shirt: '#8fc9ff', acc: 'headset', accC: '#ffd77a', outfit: 'hoodie' }, x: 34, y: 5, dir: 'down',
      chat: ['Logs don\'t lie. People do. Logs just sit there being honest.', 'Night shift tip: the attackers\' 3 AM is our 3 AM too. Keep snacks.', 'Every alert is a tiny mystery. Some are just a printer being dramatic.'], show: () => socOpen() },
    { id: 'sprout', name: 'Sprout', where: 'the office', spec: { species: 'hamster', shirt: '#86dcb8' }, x: 8, y: 4, dir: 'down',
      chat: ['I took 40 photos of cupcakes today. My camera is sticky.', 'Intern solidarity! *tiny fist bump*'] },
    { id: 'waffles', name: 'Waffles', where: 'the break room', spec: { species: 'duck', shirt: '#7fb8ff', acc: 'cap', capC: '#ffd77a' }, x: 29, y: 16, dir: 'left',
      chat: ['Quack! I once delivered 200 waffles in the rain. Not one got soggy.', 'Delivery tip: always say "careful, it\'s hot!" Even if it isn\'t.'], show: () => !doneId('t8') },
    { id: 'noodle', name: 'Noodle', where: 'the break room', spec: { species: 'dog', shirt: '#7fb8ff', acc: 'cap', capC: '#ff9cc2' }, x: 27, y: 19, dir: 'up',
      chat: ['I\'m a long dog. Great for carrying long cakes.', 'Woof! Waffles taught me all the shortcuts.'], show: () => S.ti >= 5 },
    { id: 'toffee', name: 'Toffee', where: 'the kitchen', spec: { species: 'fox', fur: '#f39a5b', shirt: '#ffffff', apron: true }, x: 6, y: 19, dir: 'up',
      chat: ['Measuring flour is a very serious job.', 'Thank you for setting up my account! Everything just worked.'], show: () => doneId('t5') },
  ];
  const npc = id => W.npcs.find(n => n.id === id);
  const doneId = id => !!(S && S.done[id]);
  const cur = () => TK.LIST[S.ti];
  const kindOf = t => (t && t.kind) || 'dc';
  const walkOn = () => { if (!S) return false; const t = cur(); return !!(t && t.kind === 'walk' && S.phase === 'active' && S.walk); };
  const socOpen = () => !!S && (S.ti >= TK.idx('t19') || S.final);
  // Every ticket done and Kiwi's last talk heard. (S.final alone is from the old 27-ticket ending: those players get chapters 10-12.)
  // Every ticket done and the ending seen. Graduates who play chapters added later see the ending again (and get their Security Architect title back).
  const allDone = () => !!(S && S.final && S.fin >= 2 && S.ti >= TK.LIST.length && S.job === 'Security Architect');
  // The Kali Linux VM switches on in chapter 10 (or right away with CompTIA Linux+).
  const kaliOn = () => !!S && (S.ti >= TK.idx('t28') || allDone() || hasCert('linuxplus'));
  // Certifications from Byte Mart unlock tools on DC01, side jobs in the menu, and a Wi-Fi adapter for Kali.
  const hasCert = id => !!(S && S.certs && S.certs[id]);
  const PERK = { wifi: () => hasCert('netplus'), vuln: () => hasCert('secplus') || hasCert('pentest') || hasCert('cysa'), web: () => hasCert('pentest'), kaliwifi: () => hasCert('linuxplus'),
    services: () => hasCert('aplus'), hunt: () => hasCert('sc200'), intel: () => hasCert('cysa'), linuxadmin: () => hasCert('linuxplus') };
  window.PERKS = k => !!(PERK[k] && PERK[k]());
  const npcName = id => (NPCS.find(n => n.id === id) || { name: 'Kiwi' }).name;
  // Coworker PCs you can sit at, and where they are in the office.
  const PCS = {
    'BAKERY-PC-01': { furn: 'counter-biscuit', item: 17, spark: { x: 8.5, y: 16 } },
    'OFFICE-PC-02': { furn: 'desk-sprout', item: 3, spark: { x: 6.5, y: 5 } },
  };
  const PC_AT = Object.fromEntries(Object.entries(PCS).map(([m, p]) => [p.furn, m]));
  // A stable shuffle, so answer buttons don't always put the right one first (and don't jump around between looks).
  function shuffled(list, seed) {
    const a = list.map((x, i) => ({ x, k: Math.sin((seed || 1) * 97.13 + i * 12.9898) * 43758.5453 % 1 }));
    return a.sort((p, q) => p.k - q.k).map(p => p.x);
  }

  const THINGS = {
    'desk-kiwi': 'Kiwi\'s desk. The mug says WORLD\'S OKAYEST SYSADMIN.',
    'desk-jelly': 'Jelly\'s desk. A sticky note: "At lunch. Back in 5 minutes." It\'s dated Tuesday.',
    'desk-dumpling': 'Dumpling\'s desk. Nine staplers, all lined up.',
    'desk-sprout': 'Sprout\'s desk. Covered in cupcake photos.',
    'desk-marsha': 'Marsha\'s desk. A framed photo of the very first mochi cart.',
    rack: 'DC01, the domain controller, hums happily. Its lights blink like tiny fireflies. You manage it from your computer.',
    'shelf-office': 'Books: "Spreadsheets for Sheep", "Mochi: A History", "Printers Have Feelings Too".',
    'shelf-it': 'Books: "Active Directory for Owls", "Tea & TCP/IP", "The Kind Help Desk".',
    cooler: 'Glug glug. You feel hydrated, and slightly more patient.',
    printer: 'The printer blinks at you. It\'s thinking. It\'s always thinking.',
    plant: 'A happy little plant. Someone waters it every day.',
    boxes: 'Boxes of new keyboards. One says SPARE MICE (not the squeaky kind).',
    catbed: 'Tofu the office cat is asleep. Tofu has never filed a ticket. Tofu is perfect.',
    oven: 'Something golden is baking. It smells like cinnamon.',
    fridge: 'A note on the fridge: "LABEL YOUR LUNCH. Love, Marsha".',
    island: 'Fresh dough, a mixing bowl and three cupcakes. They\'re for customers. Probably.',
    'counter-biscuit': 'Biscuit\'s counter. Very floury.',
    sacks: 'Flour sacks. Heavy. Floury. Very on brand.',
    reception: 'The register plays a tiny song when it opens.',
    cakecase: 'Strawberry shortcake, chocolate, matcha roll and three-color dango. Your tummy rumbles.',
    'sofa-lobby': 'A squishy pink sofa. No napping on the clock!',
    'sofa-break': 'A squishy purple sofa. It has seen many lunch naps.',
    table: 'A tiny table with a treat on it. Someone will be back for that.',
    coffee: 'The coffee machine purrs. You make a tiny latte with a heart in the foam.',
    vending: 'Mochi bites, rice crackers and something called a "Byte Bar".',
    phone: 'The IT phone. It\'s pink, and it plays a little tune when it rings.',
    'soc-desk': 'Saffron\'s desk. Two screens of graphs and a mug that says "I READ LOGS FOR FUN".',
    'soc-desk2': 'A spare SOC desk. The screens show sign-ins from all over the world, blinking like stars.',
    'shelf-soc': 'Books: "The Cuckoo\'s Egg", "Blue Team Field Manual", "Cozy Threat Hunting".',
    'sofa-soc': 'A squishy blue sofa for 3 AM thinking.',
  };
  const DECOR_TEXT = { window: 'Outside, snowflakes drift past. Cozy.', clock: 'It\'s ticket o\'clock.', board: 'The whiteboard says: TODO: be kind, label cables, back up the server \u2661',
    sign: '"IT \u2661" Have you tried turning it off and on again?', poster: 'A cupcake poster: "Sprinkle kindness!"', logo: 'Mochi Co.: three little mochi in a row.',
    menu: 'Today\'s specials: strawberry daifuku, matcha latte, honey toast.', shelfjars: 'Jars of sprinkles, sugar, matcha and... mystery.',
    screens: 'The SOC video wall: sign-ins on a map, and a line chart of alerts. A little red dot blinks. Someone is always trying something.' };

  // ---------------- dialogue ----------------
  const D = { open: false, queue: [], typing: false, full: '', shown: 0, timer: 0, done: null, choices: null };
  function say(lines, done, opts) {
    D.queue = lines.map(l => typeof l === 'string' ? { who: (opts && opts.who) || '', text: l } : l);
    D.done = done || null; D.open = true; W.frozen = true; W.clearHeld();
    $('#dialog').hidden = false;
    next();
  }
  function next() {
    const box = $('#dialog');
    if (!D.queue.length) {
      D.open = false; box.hidden = true; W.frozen = !!blocking();
      const d = D.done; D.done = null; if (d) d();
      return;
    }
    const l = D.queue.shift();
    box.querySelector('.dname').textContent = l.who || '';
    box.querySelector('.dname').hidden = !l.who;
    D.full = l.text.replace(/\{name\}/g, S ? S.player.name : 'friend'); D.shown = 0; D.typing = true;
    D.choices = l.choices || null;
    box.querySelector('.dchoices').innerHTML = '';
    box.querySelector('.dnext').hidden = true;
    clearInterval(D.timer);
    D.timer = setInterval(() => {
      D.shown += 2;
      box.querySelector('.dtext').textContent = D.full.slice(0, D.shown);
      if (D.shown % 4 === 0) SFX.blip();
      if (D.shown >= D.full.length) finishLine();
    }, 28);
  }
  function finishLine() {
    clearInterval(D.timer); D.typing = false;
    const box = $('#dialog');
    box.querySelector('.dtext').textContent = D.full;
    if (D.choices) {
      box.querySelector('.dchoices').innerHTML = D.choices.map((c, i) => `<button data-c="${i}">${esc(c.label)}</button>`).join('');
      box.querySelector('.dchoices button').focus();
    } else box.querySelector('.dnext').hidden = false;
  }
  function advance() {
    if (!D.open) return;
    if (D.typing) { finishLine(); return; }
    if (D.choices) return;
    SFX.blip(); next();
  }
  $('#dialog').addEventListener('click', e => {
    const c = e.target.closest('[data-c]');
    if (c) { const ch = D.choices[+c.dataset.c]; D.choices = null; SFX.ok(); if (ch.then) { D.queue = []; D.done = null; $('#dialog').hidden = true; D.open = false; W.frozen = !!blocking(); ch.then(); } else next(); return; }
    advance();
  });

  // ---------------- modal helpers ----------------
  const layer = $('#modal-layer');
  function modal(html, cls, onClose) {
    const m = document.createElement('div');
    m.className = 'modal ' + (cls || '');
    m.innerHTML = `<div class="card" role="dialog" aria-modal="true">${html}</div>`;
    layer.appendChild(m);
    W.frozen = true; W.clearHeld();
    m.close = () => { m.remove(); W.frozen = !!blocking(); onClose && onClose(); };
    m.addEventListener('click', e => { if (e.target.closest('[data-close]')) { SFX.ok(); m.close(); } });
    setTimeout(() => { const f = m.querySelector('[autofocus], input, button.pri, button'); if (f) f.focus(); }, 30);
    return m;
  }
  const blocking = () => D.open || layer.children.length || !$('#console').hidden || !S;
  function toast(text) {
    const t = $('#toast'); t.textContent = text; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  }
  function spriteImg(spec, dir, scale) {
    const c = window.SPR.critter(spec, dir || 'down', 0), cv = document.createElement('canvas');
    cv.width = c.width * (scale || 4); cv.height = c.height * (scale || 4);
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, cv.width, cv.height);
    return cv;
  }

  // ---------------- level and job ----------------
  const LV = 500;
  const level = xp => 1 + Math.floor(xp / LV);
  const jobNow = () => S.job || TK.jobAt(Math.min(S.ti, TK.LIST.length - 1));
  function hud() {
    if (!S) return;
    const t = cur(), kind = kindOf(t);
    let ch = '', text = '';
    if (t) {
      const c = TK.chap(t.ch);
      ch = `Chapter ${c.n}: ${c.name}`;
      if (kind === 'call') text = S.phase === 'todo' ? 'The IT phone is ringing! It\'s right next to your desk.' : 'Look it up on your computer, then pick up the phone again.';
      else if (S.phase === 'todo') { const n = NPCS.find(n => n.id === t.npc); text = `Talk to ${n.name} in ${n.where}`; }
      else if (kind === 'pc') text = `Ticket #${t.num}: fix ${t.machine}, ${t.where}`;
      else if (kind === 'walk') { const f = S.walk ? S.walk.found.length : 0, n = t.spots.length; text = f >= n ? `All ${n} risks fixed! Go tell Kiwi in the IT room.` : S.walk && S.walk.arrow ? `Security walk: ${f} of ${n} fixed. Follow the pink arrow!` : `Security walk: ${f} of ${n} risks fixed. Stuck? Press Guide (L) for a hint.`; }
      else text = `Ticket #${t.num}: fix it at your computer in the IT room`;
    } else if (!allDone()) { ch = 'All tickets done!'; text = 'Kiwi wants to see you in the IT room'; }
    else { ch = 'Free play'; text = 'Start a shift from the menu (Esc) for bonus tickets, or practice at your desk.'; }
    $('#q-ch').textContent = ch; $('#q-text').textContent = text;
    $('#guide-btn').hidden = !(t && S.phase === 'active');
    const lv = level(S.xp);
    $('#lvl-name').textContent = `${S.player.name} · ${jobNow()}`;
    $('#xp-bar').style.width = ((S.xp % LV) / LV * 100) + '%';
    $('#xp-num').textContent = `Lv ${lv} · ${S.xp} XP`;
    $('#coin-num').textContent = S.coins || 0;
    $('#buff').hidden = S.buff !== 'latte';
    // a "?" over Kiwi's pop quiz board when a question is waiting
    W.marks = S.quiz && S.quiz.tokens > 0 && S.intro ? [{ x: 12 * 16 - 8, y: 2 * 16 + 6, kind: '?' }] : [];
    // bubbles and sparkles in the world
    const walkDone = kind === 'walk' && S.walk && S.walk.found.length >= t.spots.length;
    for (const n of W.npcs) {
      n.visible = !n.show || n.show();
      n.bubble = null;
      if (t && n.id === t.npc && kind !== 'walk') n.bubble = S.phase === 'todo' ? '!' : '...';
      if (t && kind === 'walk' && n.id === 'kiwi') n.bubble = S.phase === 'todo' || walkDone ? '!' : '...';
      if (!t && !allDone() && n.id === 'kiwi') n.bubble = '!';
      if (!n.bubble && n.visible && jobFor(n.id)) n.bubble = 'job';
    }
    const props = doneId('t8') ? [{ k: 'postcard', x: 29, y: 16, visible: true, solid: true, id: 'postcard' }] : [];
    if (walkOn()) for (const s of t.spots) if (!S.walk.found.includes(s.id)) props.push(Object.assign({}, s.prop, { id: 'spot:' + s.id, visible: true, solid: true }));
    if (!socOpen()) for (const y of [6, 7]) props.push({ k: 'gate', x: 31, y, visible: true, solid: true, id: 'gate' });
    W.props = props;
    const active = t && S.phase === 'active';
    const callWaiting = kind === 'call' && (S.phase === 'todo' || (S.call && !S.call.done));
    W.sparkle = callWaiting ? { x: 25.5, y: 5 } : active && kind === 'dc' ? { x: 24, y: 5 } : active && kind === 'pc' ? PCS[t.machine].spark : null;
    W.glowPc = active && kind === 'dc' ? true : active && kind === 'pc' ? { id: PCS[t.machine].furn, item: PCS[t.machine].item } : false;
    W.ringing = kind === 'call' && S.phase === 'todo';
    // The pink arrow over your head: a security walk hint (or, with the on-call pager, wherever the ticket needs you).
    let ptr = null;
    if (walkOn() && S.walk.arrow) { const s = t.spots.find(x => x.id === S.walk.arrow && !S.walk.found.includes(x.id)); if (s) ptr = { x: s.prop.x, y: s.prop.y }; }
    else ptr = pagerTarget(t, kind);
    W.pointer = ptr;
  }
  // the phone rings a little tune every few seconds until you answer
  setInterval(() => { if (S && W.ringing && !blocking()) [880, 988, 880, 988].forEach((f, i) => beep(f, 0.07, 'triangle', 0.035, i * 0.11)); }, 2600);

  // ---------------- talking ----------------
  function faceTo(n) { const p = W.player; n.dir = { up: 'down', down: 'up', left: 'right', right: 'left' }[p.dir]; clearTimeout(n._t); n._t = setTimeout(() => { n.dir = n.home; }, 4000); }
  function takeTicket(t, after) {
    SFX.open(); toast(`Ticket #${t.num} added: ${t.title}`);
    S.phase = 'active'; S.world = TK.worldFor(S.ti); S.start = Date.now(); S.answers = null;
    if (t.kind === 'walk') S.walk = { found: [], wrong: 0, hints: 0 };
    save(true); hud();
    showLesson(t, after);
  }
  // A side job this coworker can offer right now (cert owned, not done yet).
  const jobFor = id => TK.SIDE.find(x => x.npc === id && hasCert(x.cert) && !sideDone(x.id)) || null;
  const teaseFor = id => TK.SIDE.find(x => x.npc === id && !hasCert(x.cert)) || null;
  function offerJob(n, j) {
    const who = n.name, c = SH.CERTS.find(x => x.id === j.cert);
    say([{ who, text: `Oh! You're ${c ? c.name : ''} certified now? Perfect timing.` }, { who, text: j.body },
      { who, text: `Side job #${j.num}: "${j.title}". Can you help?`, choices: [{ label: 'Let\'s do it', then: () => startSide(j.id) }, { label: 'Maybe later' }] }]);
  }
  function talk(n) {
    faceTo(n);
    const t = cur(), kind = kindOf(t);
    const who = n.name;
    if (!S.intro && n.id === 'kiwi') return intro();
    if (t && kind === 'walk' && n.id === 'kiwi') return walkTalk(t, n);
    if (t && t.npc === n.id) {
      if (S.phase === 'todo') {
        return say(t.intro.map(x => ({ who, text: x })), () => takeTicket(t, S.ti === 0 ? () => say(['Tip: your computer is the pink one in the IT room, next to Kiwi\'s desk. Fix the ticket there!']) : null));
      }
      if (kind === 'pc') return say(t.waiting.map(x => ({ who, text: x })).concat([{ who, text: `Want to use ${t.machine} now?`, choices: [{ label: 'Use the PC', then: () => useComputer(t.machine) }, { label: 'Not yet' }] }]));
      const extra = n.id === 'kiwi' ? [{ who, text: 'Want to see the lesson again?', choices: [{ label: 'Yes please', then: () => showLesson(t) }, { label: 'No, I\'ve got this' }] }] : [];
      return say(t.waiting.map(x => ({ who, text: x })).concat(extra));
    }
    if (n.id === 'kiwi' && !t && !allDone()) return finale();
    if (n.id === 'kiwi' && t && S.phase === 'active') return say([{ who, text: 'Stuck? That\'s normal. Want to see the lesson again?', choices: [{ label: 'Yes please', then: () => showLesson(t) }, { label: 'No thanks' }] }]);
    const job = jobFor(n.id);
    if (job && !(t && S.phase === 'active' && t.npc === n.id)) return offerJob(n, job);
    const lines = n.chat;
    S.talks[n.id] = ((S.talks[n.id] || 0) + 1);
    const tease = teaseFor(n.id);
    if (tease && S.talks[n.id] % 3 === 2) {
      const c = SH.CERTS.find(x => x.id === tease.cert);
      save();
      return say([{ who: n.name, text: `Psst. If you ever earn ${c ? c.name : 'a certification'}, I've got a job for you: "${tease.title}". Byte Mart sells the exam, in the break room!` }]);
    }
    const doneMine = TK.LIST.filter(x => x.npc === n.id && S.done[x.id]);
    const thanks = doneMine.length && S.talks[n.id] % 3 === 1 ? [`Thanks again for fixing "${doneMine[doneMine.length - 1].title}"!`] : [];
    say(thanks.concat(lines[S.talks[n.id] % lines.length]).map(x => ({ who, text: x })));
    save();
  }
  function intro() {
    const k = npc('kiwi'); if (k) { W.player.dir = 'up'; k.dir = 'down'; }
    const ctl = isTouch ? 'Walk with the pad. Press A to talk and B to scurry. The ☰ button opens the menu.' : 'Walk with the arrow keys or WASD. Space (or Z) talks. Hold Shift to scurry. Esc opens the menu.';
    say(['Hoo! You must be {name}, our new IT intern! I\'m Kiwi, the IT Lead.',
      'Welcome to Mochi Co.! We make the cutest desserts in town, and you keep our computers happy.',
      'Everyone here signs in with an account on DC01, our domain controller. That\'s the server humming in the corner.',
      'When something breaks, coworkers come to us. Anyone with a ! over their head needs help. Talk to them to get a ticket.',
      'Then fix it at your computer: the pink one, right here. I\'ll teach you each new thing the first time.',
      'When you\'re done, resolve the ticket. My grader checks the server itself, so no guessing!',
      'Do great work and you\'ll get promoted: help desk, desktop support, security analyst, the SOC... all real IT jobs!',
      ctl,
      'Oh! I think Bun in the kitchen is already having trouble. Go say hi! The kitchen is down through the lobby, on the left.'].map(x => ({ who: 'Kiwi', text: x })), () => { S.intro = true; S.job = TK.jobAt(0); save(true); hud(); });
  }
  // The very end: every chapter done.
  function finale() {
    say(['Hoo hoo hoo! {name}, look at you. You finished EVERY ticket in the queue.',
      'Lockouts and new hires. Malware on the kitchen PC. Phishing, a scam call, a password spray, a rogue admin, Group Policy... and you beat ransomware.',
      'Then Kali Linux: a camera on the fridge, a fake download, open doors on DC01, a file full of clues, a beacon hiding in the packets... and a Capture the Flag!',
      'Then the big leagues: MFA and Conditional Access in the cloud, DNS and DHCP, backups that really restore, and patching every computer on time.',
      'You started as our intern. Now you can see the whole picture: every account, every computer, every port, every packet, every name and every backup.',
      'So Marsha and I have a surprise. Mochi Co. needs a Security Architect: someone who designs how ALL of it stays safe, so the next attack fails before it starts.',
      'Want more practice? Open the menu and start a shift: random tickets from the whole game, for bonus XP. Hoo!']
      .map(x => ({ who: 'Kiwi', text: x })), () => {
      const first = !S.final;
      S.final = true; S.fin = 2; S.grad = true; save(true);
      promote('Security Architect', () => { if (first) toast('Sticker earned: Mochi Co. Legend!'); });
    });
  }
  // A promotion card: what the job is, what you'd use, and the real certifications people get for it.
  function promote(job, after) {
    const J = TK.JOBS[job]; if (!J) { if (after) after(); return; }
    S.job = job; save(true); hud(); SFX.win();
    const m = modal(`<div class="promo"><p class="kick">Promotion!</p><h2>You're now a<br>${esc(job)}</h2>
      <p class="pdoes">${esc(J.does)}</p>
      <dl class="pdl"><div><dt>Tools you'll use</dt><dd>${esc(J.tools)}</dd></div><div><dt>Real certifications for this job</dt><dd>${esc(J.certs)}</dd></div></dl>
      <p class="muted small">This is a real job. Search the title on a job site to see what people do (and earn) near you. The wiki on your PC has a careers page too.</p>
      <div class="row end"><button class="pri" data-close autofocus>Let's go! ♡</button></div></div>`, 'wide promo-m', after);
    confetti(m);
  }
  // Promotions you haven't seen yet (also for saves from before jobs existed).
  function checkJob(after) {
    if (!S || S.ti >= TK.LIST.length) { if (after) after(); return; }
    const nj = TK.jobAt(S.ti);
    if (S.job === nj) { if (after) after(); return; }
    if (S.final && S.job === 'Security Architect' && cur() && cur().ch >= 13) {
      const c = TK.chap(cur().ch), last = TK.CHAPTERS[TK.CHAPTERS.length - 1].n;
      return say([{ who: 'Kiwi', text: `Hoo! {name}! Mochi Co. keeps growing, so there are new tickets: chapters ${c.n} to ${last}!` },
        { who: 'Kiwi', text: 'Even a Security Architect needs to know how the pieces really work: the cloud, names and addresses, backups and patching. New tools on DC01 for each one.' },
        { who: 'Kiwi', text: `First up: "${c.name}". You'll be our ${nj} for a while. Your architect badge stays safe in my drawer. Hoo!` }], () => promote(nj, after));
    }
    if (S.final && nj === 'Threat Hunter' && S.job === 'Security Engineer') {
      return say([{ who: 'Kiwi', text: 'Hoo! {name}! Guess what: there are new tickets. Chapters 10, 11 and 12!' },
        { who: 'Kiwi', text: 'Marsha is starting a threat hunting team, and you\'re on it. Threat hunters go looking for trouble before any alarm goes off.' },
        { who: 'Kiwi', text: 'And you get a brand new tool: a Kali Linux virtual machine on DC01. Come find me in the IT room!' }], () => promote(nj, after));
    }
    if (!S.job && S.ti > 0) {
      return say([{ who: 'Kiwi', text: 'Hoo! {name}! Mochi Co. is growing, and so are you. There are new tickets: chapters 5 to 12, all the way up to real security work.' },
        { who: 'Kiwi', text: 'New jobs mean new tools: Task Manager, Windows Security, Event Viewer, the firewall, Group Policy, even a Kali Linux VM... I\'ll teach you each one.' }], () => promote(nj, after));
    }
    promote(nj, after);
  }
  function interact() {
    const f = W.facing();
    if (!f) return;
    if (f.npc) return talk(f.npc);
    if (f.prop) {
      if (f.prop.id === 'postcard') return say(['A postcard from Waffles: "The seaside is waffley nice! Come visit. Quack!"'].concat(walkOn() ? ['(Just a postcard. It\'s not a security risk. Keep looking!)'] : []));
      if (f.prop.id === 'gate') return say(['The SOC: the Security Operations Center. A sign on the rope says "Authorized staff only ♡". (It opens in chapter 7.)']);
      if (String(f.prop.id).startsWith('spot:')) return walkSpot(cur().spots.find(s => 'spot:' + s.id === f.prop.id));
    }
    if (f.furn) {
      if (f.furn.id === 'mydesk') return useComputer('DC01');
      if (f.furn.id === 'phone') return answerPhone();
      if (f.furn.id === 'vending') return say(['Byte Mart: the tech vending machine. It hums a happy little jingle.'], () => openShop());
      if (f.furn.id === 'catbed' && owns('tofu') && S.tofu !== false) return say(['Tofu\'s bed. It\'s empty: Tofu is busy following you around. Purr.']);
      const m = PC_AT[f.furn.id], t = cur();
      if (m && t && t.kind === 'pc' && t.machine === m && S.phase === 'active') return useComputer(m);
      return say([THINGS[f.furn.id] || 'Nothing special here.']);
    }
    if (f.decor && f.decor.k === 'board' && S.intro) return popQuiz();
    if (f.decor) return say([DECOR_TEXT[f.decor.k] || '...']);
    if (f.door) return say(['It\'s chilly outside. Tickets first, then mochi!']);
  }
  function useComputer(machine) {
    const t = cur(), kind = kindOf(t);
    machine = machine || 'DC01';
    SFX.open();
    if (t && S.phase === 'active' && kind !== 'walk') {
      if (kind === 'pc' && machine === 'DC01' && hasQA()) return say([{ who: '', text: `This ticket is on ${t.machine}: ${t.where}. You have Quick Assist, so you can connect from here!`, choices: [{ label: 'Connect with Quick Assist', then: () => quickAssist(t) }, { label: 'Open DC01 instead', then: () => openConsole({ mode: 'ticket', t, machine: 'DC01' }) }, { label: 'Never mind' }] }]);
      if (kind === 'pc' && machine === 'DC01') return say([{ who: '', text: `This ticket gets fixed on ${t.machine}: ${t.where}. Go sit there!`, choices: [{ label: 'On my way' }, { label: 'Open DC01 anyway', then: () => openConsole({ mode: 'ticket', t, machine: 'DC01' }) }] }]);
      return openConsole({ mode: 'ticket', t, machine });
    }
    if (machine !== 'DC01') return say(['Someone else\'s PC. Better not touch it without a ticket!']);
    if (!S.sandbox) S.sandbox = TK.sandbox();
    openConsole({ mode: 'sandbox', machine: 'DC01' });
    if (t && S.phase === 'todo' && kind !== 'call') toast(`No ticket open yet. Talk to ${npcName(t.npc)} first. This is the practice server.`);
  }

  // ---------------- the phone (scam calls and emergencies) ----------------
  function answerPhone() {
    const t = cur();
    if (!t || t.kind !== 'call' || (S.call && S.call.done)) return say([THINGS.phone, 'It\'s quiet right now. Phew.']);
    if (S.phase === 'todo') {
      SFX.open(); toast(`Ticket #${t.num} added: ${t.title}`);
      S.phase = 'active'; S.world = TK.worldFor(S.ti); S.start = Date.now(); S.call = { step: 0, wrong: 0, wrongFirst: false, done: false };
      save(true); hud();
      return say(t.intro.map(x => ({ who: '', text: x })).concat([{ who: 'You', text: 'Mochi Co. IT, this is {name}!' }]), callStep);
    }
    say([{ who: 'You', text: 'Hi, it\'s {name} from IT again.' }], callStep);
  }
  function callStep() {
    const t = cur(), st = t.steps[S.call.step];
    if (!st) return endCall();
    say([{ who: st.who, text: st.text, choices: shuffled(st.opts, t.num + S.call.step).map(o => ({ label: o.label, then: () => pickCall(o) })) }]);
  }
  function pickCall(o) {
    const t = cur();
    if (o.leave) { save(true); hud(); return say([{ who: 'You', text: 'I\'ll call you right back!' }, { who: '', text: o.reply }]); }
    if (!o.ok) {
      S.call.wrong++; if (S.call.step === 0) S.call.wrongFirst = true; SFX.bad(); save();
      return say([{ who: 'Kiwi (whispering)', text: o.why + ' Try again!' }], callStep);
    }
    SFX.ok(); const who = t.steps[S.call.step].who; S.call.step++; save();
    say(o.reply ? [{ who, text: o.reply }] : [], callStep);
  }
  function endCall() {
    const t = cur();
    S.call.done = true; save(true); hud();
    const r = TK.grade(t, S.world, { start: S.start, call: S.call });
    showLesson(t, () => worldResult(t, r));
  }

  // ---------------- the security walk ----------------
  function walkSpot(s) {
    const t = cur(); if (!s || !walkOn()) return;
    say([{ who: '', text: s.text, choices: shuffled(s.opts, t.num + s.id.length).map(o => ({ label: o.label, then: () => {
      if (!o.ok) { S.walk.wrong++; SFX.bad(); save(); return say([{ who: 'Kiwi (on the walkie-talkie)', text: o.why }], () => walkSpot(s)); }
      S.walk.found.push(s.id); if (S.walk.arrow === s.id) S.walk.arrow = null; SFX.ok(); save(true); hud();
      const n = S.walk.found.length, tot = t.spots.length;
      say([{ who: '', text: o.done }], () => toast(n >= tot ? `All ${tot} fixed! Go tell Kiwi.` : `Security walk: ${n} of ${tot} fixed`));
    } })) }]);
  }
  function walkTalk(t, n) {
    const who = n.name;
    if (S.phase === 'todo') return say(t.intro.map(x => ({ who, text: x })), () => takeTicket(t));
    const left = t.spots.filter(s => !S.walk.found.includes(s.id));
    if (!left.length) return say([{ who, text: 'Back already? Let me check my list...' }], () => worldResult(t, TK.grade(t, S.world, { start: S.start, walk: S.walk })));
    say([{ who, text: `${S.walk.found.length} of ${t.spots.length} so far. Hoo!` }], () => walkHint(who));
  }
  // A hint points a pink arrow at the closest risk you haven't found. Each hint costs a star (you always keep "Found all").
  function walkHint(who) {
    const t = cur(); if (!walkOn()) return;
    const left = t.spots.filter(s => !S.walk.found.includes(s.id));
    if (!left.length) return say([{ who, text: 'You found them all! Come tell me in the IT room.' }]);
    if (S.walk.arrow && left.some(s => s.id === S.walk.arrow)) return say([{ who, text: 'Follow the pink arrow over your head. It points right at the next one!' }]);
    const h = S.walk.hints || 0;
    const cost = h === 0 ? 'It costs the "No hints" star.' : h === 1 ? 'Another hint costs the "Careful eye" star too.' : 'Hints are free now. You always keep your "Found all" star.';
    say([{ who, text: `Want a hint? A pink arrow will point at the closest one you haven't found. ${cost}`, choices: [
      { label: 'Yes, show me the arrow', then: () => {
        const p = W.player, d = s => Math.hypot(s.prop.x - p.tx, s.prop.y - p.ty);
        const s = left.slice().sort((a, b) => d(a) - d(b))[0];
        S.walk.hints = h + 1; S.walk.arrow = s.id; save(true); hud(); SFX.ok();
        say([{ who, text: `Follow the pink arrow! It points at something risky in the ${s.area}. Walk up to it and press Space.` }]);
      } },
      { label: 'No, I\'ll keep looking' }] }]);
  }

  // ---------------- guides (the pop-up and the IT Wiki on the PC share these) ----------------
  const isCode = c => /^(\$|[A-Z][a-z]+-[A-Z])/.test(c);
  // paste: adds a "Paste in PowerShell" button (on the PC's wiki), which puts the line at the prompt for you.
  function codeBlock(lines, paste) {
    const one = lines.length === 1 && isCode(lines[0]);
    return `<div class="code"><pre>${esc(lines.join('\n'))}</pre><button class="copy" type="button">Copy</button>${paste && one ? '<button class="topsh" type="button">Paste in PowerShell</button>' : ''}</div>`;
  }
  // Steps can hold `code` in backticks: shown as code. On the PC's wiki a click puts it at the Kali prompt.
  function stepHTML(s, paste) {
    return String(s).split(/`([^`]+)`/).map((p, i) => !(i % 2) ? esc(p)
      : paste ? `<button type="button" class="shc" data-kali="${esc(p)}">${esc(p)}</button>` : `<code class="shc">${esc(p)}</code>`).join('');
  }
  function ticketBox(t) {
    return `<div class="tbox"><p class="tfrom"><b>Ticket #${t.num}</b> from ${esc(t.from)}</p><p class="tbody">"${esc(t.body)}"</p>
      <p class="tneed">What's needed</p><ul>${t.need.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>`;
  }
  function lessonBody(t) {
    const L = t.lesson;
    const checkCode = L.check.filter(isCode), checkText = L.check.filter(c => !isCode(c));
    return `${L.why.map(p => `<p>${esc(p)}</p>`).join('')}
      <dl class="words">${L.words.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      <div class="ways${L.ps.length ? '' : ' one'}"><section><h3>${t.kind === 'walk' || t.kind === 'call' ? 'What to do' : t.term ? `Step by step (${esc(L.guiLabel)})` : `The clicky way (${esc(L.guiLabel || 'AD Users and Computers')})`}</h3><ol>${L.gui.map(s => `<li>${stepHTML(s)}</li>`).join('')}</ol></section>
      ${L.ps.length ? `<section><h3>${t.term ? 'Or type the Windows part (PowerShell)' : 'The typey way (PowerShell)'}</h3>${codeBlock(L.ps)}</section>` : ''}</div>
      <section class="checkit"><h3>Check your work</h3>${checkCode.length ? codeBlock(checkCode) : ''}${checkText.map(p => `<p>${stepHTML(p)}</p>`).join('')}</section>
      ${L.note ? `<p class="note">\u2661 ${stepHTML(L.note)}</p>` : ''}`;
  }
  function showLesson(t, after) {
    const m = modal(`<div class="lesson">
      <div class="lhead"><span class="kiwi"></span><div><p class="kick">Kiwi's guide \u00b7 Ticket #${t.num}</p><h2>${esc(t.lesson.title)}</h2></div></div>
      ${ticketBox(t)}${lessonBody(t)}
      <p class="muted small">${t.kind === 'call' ? 'Kiwi\'s guide for this kind of call. It\'s on the IT Wiki too.' : 'This guide is also on your computer: open <b>Mochi IT Wiki</b> from the desktop or the Start menu. Press <b>L</b> or the Guide button any time to see it again.'}</p>
      <div class="row end"><button class="pri" data-close autofocus>Got it!</button></div></div>`, 'wide', after);
    m.querySelector('.kiwi').appendChild(spriteImg(NPCS[0].spec, 'down', 3));
  }
  document.addEventListener('click', e => {
    const ps = e.target.closest('.topsh');
    if (ps) { pasteToPs(ps.parentElement.querySelector('pre').textContent); return; }
    const kb = e.target.closest('[data-kali]');
    if (kb) { pasteToKali(kb.dataset.kali); return; }
    const b = e.target.closest('.copy'); if (!b) return;
    const txt = b.previousElementSibling.textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => { b.textContent = 'Copied!'; setTimeout(() => b.textContent = 'Copy', 1400); }, () => { b.textContent = 'Select it'; });
  });

  // ---------------- the computer: a Windows 11 / Server 2025 desktop ----------------
  // DC01 is the server in the IT room. Each coworker PC you sit at (BAKERY-PC-01...) gets its own desktop and apps.
  const CON = { open: false, mode: null, t: null, machine: 'DC01', desks: {}, appIds: {}, desk: null, aduc: null, ps: null, practice: null, busy: false, pending: null,
    hist: [], hi: 0, psFresh: true, inst: {}, wikiEls: {}, lastInput: null, ans: null };
  const conWorld = () => { const w = CON.mode === 'ticket' ? S.world : CON.mode === 'practice' ? CON.practice.world : S.sandbox; if (w) { SEC.ensure(w); if (window.KALI) window.KALI.ensure(w); if (window.TOOLS) window.TOOLS.ensure(w); } return w; };
  const conStart = () => CON.mode === 'practice' ? CON.practice.start : S.start;
  // Redraw every open app on this PC (after PowerShell or another app changed something).
  function renderApps(except) {
    if (CON.machine === 'DC01' && CON.aduc && except !== 'aduc') CON.aduc.render();
    for (const [k, api] of Object.entries(CON.inst)) {
      const [m, id] = k.split('|');
      if (m === CON.machine && id !== except && api && api.render) { try { api.render(); } catch (e) { console.error(e); } }
    }
  }
  function closeAppDialogs() {
    if (CON.aduc) CON.aduc.closeDialogs();
    for (const api of Object.values(CON.inst)) if (api && api.closeDialogs) { try { api.closeDialogs(); } catch (e) { console.error(e); } }
  }
  const onChanged = () => { if (CON.mode !== 'practice') save(); };
  const ADMIN_PROMPT = 'PS C:\\Users\\Administrator> ';
  // Every tool is on DC01's desktop from the start, like a real server. Coworker PCs get the PC tools.
  const DC_EXTRA = ['explorer', 'taskmgr', 'settings', 'services', 'winsec', 'portal', 'hunt', 'eventvwr', 'wf', 'gpmc', 'gpme', 'kali', 'wifi', 'vuln', 'intel'], PC_EXTRA = ['taskmgr', 'settings', 'services', 'winsec'];
  const hasApp = id => !!(window.APPS_EXTRA && window.APPS_EXTRA[id]);
  const CERT_APPS = ['wifi', 'vuln', 'services', 'hunt', 'intel'];
  for (const a of Object.keys(TK.CH_APPS || {})) if (!DC_EXTRA.includes(a)) DC_EXTRA.push(a);
  for (const a of Object.keys(TK.PC_APPS || {})) if (!PC_EXTRA.includes(a)) PC_EXTRA.push(a);
  const chApp = id => (TK.CH_APPS && TK.CH_APPS[id]) || (TK.PC_APPS && TK.PC_APPS[id]) || null;
  const chOn = id => !!S && (S.ti >= TK.idx(chApp(id)) || allDone());
  const appOn = id => id === 'kali' ? kaliOn() : CERT_APPS.includes(id) ? window.PERKS(id) : chApp(id) ? chOn(id) : true;
  // Apps that aren't switched on yet stay off the desktop and the Start menu (search still finds them, with a note).
  const LOCK_BY = { wifi: 'CompTIA Network+ at Byte Mart', vuln: 'CompTIA Security+, CySA+ or PenTest+ at Byte Mart', services: 'CompTIA A+ at Byte Mart', hunt: 'Microsoft SC-200 at Byte Mart', intel: 'CompTIA CySA+ at Byte Mart', kali: 'CompTIA Linux+ at Byte Mart, or reach chapter 10' };
  function syncLocked(root) {
    if (!root) return;
    root.querySelectorAll('.w11-dicon[data-app], .w11-grid [data-app]').forEach(b => {
      const id = b.dataset.app; if (!LOCK_BY[id] && !chApp(id)) return;
      const off = !appOn(id);
      b.hidden = false; b.classList.toggle('w11-locked', off);
      if (off) b.title = LOCK_BY[id] ? `Locked: earn ${LOCK_BY[id]}` : `Locked: opens in chapter ${TK.LIST[TK.idx(chApp(id))].ch}`; else b.removeAttribute('title');
    });
  }
  function extraApp(id, machine) {
    const x = window.APPS_EXTRA[id], key = machine + '|' + id;
    return { id, title: x.title, short: x.short, icon: x.icon, size: x.size || [0.8, 0.8], kind: x.kind || 'App', keywords: x.keywords || [], desktop: !x.hidden, hidden: !!x.hidden, searchable: x.searchable,
      mount: (el, d) => {
        CON.inst[key] = x.mount(el, { world: conWorld, changed: () => { onChanged(); renderApps(id); }, layer: d.layer, popup: box => d.own(id, box), close: () => d.close(id),
          open: (a, arg) => d.open(a, arg), help: page => d.open('wiki', page || 'tools'), machine, pc: () => conWorld().pcs[machine], toast,
          setTitle: t => d.setTitle(id, t), unlocked: () => appOn(id) });
      },
      onOpen: arg => { const api = CON.inst[key]; if (api && api.onOpen) api.onOpen(arg); },
      onFocus: () => { const api = CON.inst[key]; if (api && api.onFocus) api.onFocus(); },
      onClose: () => { const api = CON.inst[key]; if (api && api.closeDialogs) api.closeDialogs(); } };
  }
  const wikiApp = () => ({ id: 'wiki', title: 'Mochi IT Wiki', icon: window.DESK.ICONS.wiki, desktop: true, size: [0.8, 0.88], kind: 'Website',
    keywords: ['wiki', 'docs', 'documentation', 'help', 'guide', 'kb', 'knowledge', 'cheat', 'manual', 'lesson', 'careers'],
    mount: mountWiki, onOpen: arg => { WIKI.el = CON.wikiEls[CON.machine] || WIKI.el; wikiGo(arg || (CON.t ? 'ticket' : 'home')); } });
  function APPS(machine) {
    const ex = ids => ids.filter(hasApp).map(id => extraApp(id, machine));
    if (machine !== 'DC01') return ex(PC_EXTRA).concat([wikiApp()]);
    return [
      { id: 'aduc', title: 'Active Directory Users and Computers', icon: window.DESK.ICONS.aduc, desktop: true, size: [0.84, 0.84], kind: 'System',
        keywords: ['active directory', 'aduc', 'dsa.msc', 'dsa', 'users and computers', 'ad users', 'directory'],
        mount: (el, d) => { CON.aduc = window.ADUC.mount(el, { world: conWorld, changed: () => { onChanged(); renderApps('aduc'); }, layer: d.layer, popup: box => d.own('aduc', box), close: () => d.close('aduc'), help: () => d.open('wiki', 'aduc') }); },
        onOpen: () => CON.aduc && CON.aduc.render(), onClose: () => CON.aduc && CON.aduc.closeDialogs() },
      { id: 'ps', title: 'Windows PowerShell', icon: window.DESK.ICONS.ps, desktop: true, size: [0.74, 0.72], kind: 'App',
        keywords: ['powershell', 'ps', 'terminal', 'shell', 'cmd', 'command'],
        mount: mountTerm, onOpen: termOpen, onFocus: () => setTimeout(() => { const i = $('#tin'); if (i && !window.getSelection().toString()) i.focus(); }, 20),
        onClose: () => { CON.psFresh = true; } },
      wikiApp(),
    ].concat(ex(DC_EXTRA));
  }
  function recFor(machine) {
    const t = CON.t, rec = t ? [{ app: 'wiki', arg: 'ticket', title: `Ticket #${t.num} guide`, sub: t.lesson.title }] : [];
    if (machine !== 'DC01') return rec.concat([{ app: 'wiki', arg: 'tools', title: 'Tools guide', sub: 'Mochi IT Wiki' }]);
    if (t && t.term) return rec.concat([{ app: 'wiki', arg: 'linux', title: 'Linux cheat sheet', sub: 'Mochi IT Wiki' }, { app: 'wiki', arg: 'kali', title: 'Kali Linux guide', sub: 'Mochi IT Wiki' }]);
    return rec.concat([{ app: 'wiki', arg: 'cmdlets', title: 'PowerShell cheat sheet', sub: 'Mochi IT Wiki' }, { app: 'wiki', arg: 'tools', title: 'Tools guide', sub: 'Mochi IT Wiki' }]);
  }
  function showDesk(machine) {
    CON.machine = machine;
    let d = CON.desks[machine];
    if (!d) {
      let root = machine === 'DC01' ? $('#console .w11-root') : null;
      if (!root) { root = document.createElement('div'); root.className = 'w11-root'; $('#console .screen').insertBefore(root, $('#console aside.sticky')); }
      root.dataset.m = machine;
      const apps = APPS(machine); CON.appIds[machine] = apps.map(a => a.id);
      const user = machine === 'DC01' ? 'MOCHI\\Administrator' : 'MOCHI\\' + ((conWorld().pcs[machine] || {}).user || 'user');
      d = CON.desks[machine] = { root, api: window.DESK.mount(root, { apps, user, onSignOut: () => closeConsole(), recommended: () => recFor(machine) }) };
      applyWall();
      // Tools that aren't pinned stay off the taskbar until they're open, like a real taskbar.
      if (machine === 'DC01') root.querySelectorAll('.w11-tb.w11-app').forEach(b => { if (DC_EXTRA.includes(b.dataset.app)) { b.classList.add('w11-hidapp'); b.hidden = true; } });
    }
    // One screen at a time (the DC01 root may still be an empty placeholder).
    document.querySelectorAll('#console .screen > .w11-root').forEach(r => { r.hidden = r !== d.root; });
    CON.desk = d.api;
    syncLocked(d.root);
    WIKI.el = CON.wikiEls[machine] || null;
    $('#console .bezel .brand').textContent = `mochi\u2661book \u00b7 ${machine}`;
  }
  function syncUnlocks() {
    const d = CON.desks.DC01; if (!d || CON.machine !== 'DC01') return;
    const seen = S.seenApps || (S.seenApps = []);
    const fresh = DC_EXTRA.filter(id => hasApp(id) && !window.APPS_EXTRA[id].hidden && appOn(id) && !seen.includes(id));
    if (fresh.length && (seen.length || S.ti > 0)) {
      seen.push(...fresh); save();
      setTimeout(() => toast(`New on your desktop: ${fresh.map(id => window.APPS_EXTRA[id].short || window.APPS_EXTRA[id].title).join(', ')}`), 500);
    } else if (fresh.length) seen.push(...fresh);
  }
  function openConsole(opts) {
    CON.open = true; CON.mode = opts.mode; CON.t = opts.t || null; CON.practice = opts.practice || null;
    const machine = opts.machine || (CON.t && CON.t.kind === 'pc' ? CON.t.machine : 'DC01');
    $('#console').hidden = false; W.frozen = true; W.clearHeld();
    $('.monitor').classList.remove('show-note');
    const cm = $('#console .cmodal'); if (cm) cm.remove();
    showDesk(machine);
    renderNote();
    closeAppDialogs(); renderApps();
    if (WIKI.el) wikiGo(WIKI.page, true);
    syncUnlocks();
    const ids = CON.appIds[machine];
    const key = CON.t ? CON.mode + ':' + CON.t.id + ':' + machine : null;
    if (key && CON.autoKey !== key) {
      CON.autoKey = key;
      const g = CON.t.lesson.guiApp;
      const first = ids.includes(g) ? g : machine === 'DC01' ? 'aduc' : ids[0];
      CON.desk.open(first); CON.desk.tile(first, 0, 0, 0.58, 1);
      CON.desk.open('wiki', 'ticket'); CON.desk.tile('wiki', 0.58, 0, 0.42, 1);
    } else if (!ids.some(id => CON.desk.isOpen(id))) CON.desk.open(machine === 'DC01' ? 'aduc' : ids[0]);
  }
  function closeConsole(after) {
    closeAppDialogs();
    if (CON.desk) CON.desk.closeStart();
    $('#console').hidden = true; CON.open = false; W.frozen = !!blocking(); save(true); hud();
    const cm = $('#console .cmodal'); if (cm) cm.remove();
    if (after) after();
  }

  // ---------------- the sticky note: the ticket, click-to-paste chips, Check my work, Resolve ----------------
  function noteHTML() {
    if (CON.mode === 'sandbox') return `<p class="tnum">Practice server</p><h3>No ticket, no pressure</h3><p>This DC01 is a copy just for practice. Nothing here counts, so poke at everything!</p>
      <ul><li>Open <b>Active Directory Users and Computers</b> from Start</li><li>In PowerShell, try <code>Get-ADUser -Filter *</code></li><li>Make a user, then delete it</li></ul>
      <div class="nbtns"><button data-n="wiki">Open the IT Wiki</button><button data-n="reset">Reset practice server</button></div>`;
    const t = CON.t, kind = kindOf(t);
    const chips = TK.chipsFor(t, conWorld());
    const chipBox = chips.length ? `<p class="need-h">Click to paste</p><p class="chiphelp">Click a box in any window, then a chip. No typing!</p><div class="pchips">${chips.map(c => `<button data-chip="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : '';
    if (kind === 'call') return `<p class="tnum">Ticket #${t.num} \u00b7 on a call</p><h3>${esc(t.title)}</h3><p class="body">${esc(t.body)}</p>
      <p>Look up what you need here, then go back to the phone to finish the call.</p>${chipBox}
      <div class="nbtns"><button data-n="guide">Open guide</button></div><button class="resolve" data-n="phone">Back to the phone \u260e</button>`;
    const canCheck = !!(t.quickFn || TK.quickFor(t).length);
    const tag = CON.mode === 'practice' ? (CON.practice.side ? 'Side job \u00b7 ' : CON.practice.shift ? 'Shift \u00b7 ' : 'Practice \u00b7 ') : '';
    const here = kind === 'pc' ? `<p class="where">You're at <b>${esc(CON.machine)}</b>${CON.machine !== t.machine ? `. This ticket is on <b>${esc(t.machine)}</b>!` : ''}</p>` : '';
    return `<p class="tnum">${tag}Ticket #${t.num}</p>${here}<p class="from">From: ${esc(t.from)}</p><h3>${esc(t.title)}</h3><p class="body">"${esc(t.body)}"</p>
      <p class="need-h">What's needed</p><ul>${t.need.map(n => `<li>${esc(n)}</li>`).join('')}</ul>${chipBox}
      <div class="nbtns">${canCheck ? '<button data-n="check" class="chk">Check my work \u2713</button>' : ''}<button data-n="guide">Open guide</button><button data-n="reset">Reset</button></div>
      <button class="resolve" data-n="resolve">Resolve ticket \u2661</button>`;
  }
  // VM checkpoints (from Byte Mart): save the server as it is now, and go back to it later.
  const cpKey = () => CON.mode + ':' + (CON.t ? CON.t.id : 'sandbox') + ':' + (CON.mode === 'ticket' ? S.start : CON.mode === 'practice' ? CON.practice.start : 0);
  function cpHTML() {
    if (CON.t && (kindOf(CON.t) === 'call')) return '';
    const free = hasCert('pentest'), n = count('checkpoint'), has = CON.cp && CON.cp.key === cpKey();
    if (!n && !has && !free) return '';
    return `<div class="cpbox"><p class="need-h">VM checkpoint</p><div class="nbtns">${free ? '<button data-n="cpsave" title="Free with CompTIA PenTest+">Save checkpoint (free with PenTest+)</button>' : n ? `<button data-n="cpsave" title="Uses one checkpoint">Save checkpoint (${n} left)</button>` : ''}${has ? `<button data-n="cpload">Apply checkpoint <small>${esc(new Date(CON.cp.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }))}</small></button>` : ''}</div></div>`;
  }
  function renderNote() { $('aside.sticky').innerHTML = noteHTML() + cpHTML(); }
  function cmodal(html) {
    const old = $('#console .cmodal'); if (old) old.remove();
    const m = document.createElement('div'); m.className = 'cmodal'; m.innerHTML = `<div class="card">${html}</div>`;
    $('#console').appendChild(m);
    setTimeout(() => { const f = m.querySelector('textarea, button.pri'); if (f) f.focus(); }, 30);
    return m;
  }
  function onNote(k, el) {
    if (k !== 'chip') $('.monitor').classList.remove('show-note');
    if (k === 'chip') return pasteChip(el.dataset.chip);
    if (k === 'guide') return CON.desk.open('wiki', 'ticket');
    if (k === 'wiki') return CON.desk.open('wiki', 'home');
    if (k === 'check') return quickCheck();
    if (k === 'cpsave') {
      const free = hasCert('pentest');
      if (!free && !count('checkpoint')) return;
      if (!free) S.inv.checkpoint--;
      CON.cp = { key: cpKey(), world: JSON.parse(JSON.stringify(conWorld())), at: Date.now() };
      save(true); renderNote(); SFX.ok(); toast('Checkpoint saved. Try anything: Apply checkpoint puts every computer back the way it is right now.');
      return;
    }
    if (k === 'cpload') {
      if (!CON.cp || CON.cp.key !== cpKey()) return;
      const w = JSON.parse(JSON.stringify(CON.cp.world));
      if (CON.mode === 'ticket') S.world = w; else if (CON.mode === 'practice') CON.practice.world = w; else S.sandbox = w;
      save(true); closeAppDialogs(); renderApps(); renderNote(); SFX.ok();
      if (CON.ps) tprint('[Applied the VM checkpoint: the server is back to how it was then]', 'hint');
      toast('Checkpoint applied. Everything after it is undone.');
      return;
    }
    if (k === 'phone') return closeConsole(() => answerPhone());
    if (k === 'reset') {
      const m = cmodal(`<h2>Reset the ${CON.machine === 'DC01' ? 'server' : 'PC'}?</h2><p>This puts everything back the way it was when ${CON.mode === 'sandbox' ? 'the practice server was new' : 'you took this ticket'}. Everything you changed is undone.</p><div class="row end"><button data-x="no">Keep my changes</button><button class="pri" data-x="yes">Reset it</button></div>`);
      m.addEventListener('click', e => {
        const b = e.target.closest('[data-x]'); if (!b) return;
        if (b.dataset.x === 'yes') {
          if (CON.mode === 'ticket') { S.world = TK.worldFor(S.ti); S.start = Date.now(); }
          else if (CON.mode === 'practice') { CON.practice.world = CON.practice.side ? TK.sideWorld(CON.practice.side) : TK.worldFor(CON.practice.i); CON.practice.start = Date.now(); }
          else S.sandbox = TK.sandbox();
          save(true); closeAppDialogs(); renderApps(); renderNote();
          if (CON.ps) tprint('[DC01 was reset to how it started]', 'hint'); SFX.ok();
        }
        m.remove();
      });
      return;
    }
    if (k === 'resolve') return resolveForm();
  }
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-chip]'); if (c && c.closest('#console')) { onNote('chip', c); return; }
    const n = e.target.closest('[data-n]'); if (n && n.closest('#console')) onNote(n.dataset.n);
  });
  $('.note-toggle').addEventListener('click', () => $('.monitor').classList.toggle('show-note'));
  // Remember the last text box you clicked in any window, so a chip can fill it.
  document.addEventListener('focusin', e => {
    const el = e.target;
    if (el.closest && el.closest('#console .w11-root') && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]):not([readonly]):not([disabled]), textarea:not([readonly])')) CON.lastInput = el;
  });
  function pasteChip(txt) {
    const el = CON.lastInput;
    if (el && el.isConnected && el.offsetParent !== null && !el.disabled && el.closest('.w11-root') === CON.desks[CON.machine].root) {
      let s = el.value.length, e2 = s;
      try { if (el.selectionStart != null) { s = el.selectionStart; e2 = el.selectionEnd; } } catch (x) { /* number/email boxes */ }
      el.value = el.value.slice(0, s) + txt + el.value.slice(e2);
      try { el.setSelectionRange(s + txt.length, s + txt.length); } catch (x) { /* fine */ }
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      el.focus();
      if (el.id === 'tin' && CON.syncInput) CON.syncInput();
      SFX.blip(); return;
    }
    copyText(txt).then(() => toast(`Copied "${txt}". Click a box in a window, then press the chip (or Ctrl+V).`), () => toast('Click a text box in a window first, then press the chip.'));
  }
  // "Paste in PowerShell" on the wiki: put the line at the prompt, ready for Enter.
  function pasteToPs(txt) {
    if (!CON.open || CON.machine !== 'DC01') { copyText(txt).then(() => toast('Copied! Paste it with Ctrl+V.'), () => {}); return; }
    CON.desk.open('ps');
    setTimeout(() => {
      const i = $('#tin'); if (!i || CON.pending) return;
      i.value = txt; if (CON.syncInput) CON.syncInput(); i.focus(); i.setSelectionRange(txt.length, txt.length);
    }, 80);
    toast('It\'s at the PowerShell prompt. Read it, then press Enter.');
  }
  // Click a command in a Kali guide: it goes to the Kali prompt, ready for Enter.
  function pasteToKali(txt) {
    if (!CON.open || CON.machine !== 'DC01' || !kaliOn()) { copyText(txt).then(() => toast('Copied! Paste it with Ctrl+V.'), () => {}); return; }
    CON.desk.open('kali');
    setTimeout(() => { const api = CON.inst['DC01|kali']; if (api && api.paste) api.paste(txt, true); }, 80);
    toast(/[A-Z]{4,}/.test(txt) ? 'It\'s at the Kali prompt. Swap the CAPITAL word for the real thing, then press Enter.' : 'It\'s at the Kali prompt. Read it, then press Enter.');
  }
  // One click: look at everything the ticket needs and show it. It counts as checking your work.
  async function quickCheck() {
    const t = CON.t; if (!t || CON.checking) return;
    CON.checking = true;
    const out = [], cmds = TK.quickFor(t);
    try {
      if (t.quickFn) out.push(...t.quickFn(conWorld()));
      if (cmds.length) {
        const sess = new window.PS.Session({ world: conWorld, changed() {}, print: x => out.push(String(x)), prompt: async () => null, clear() {}, exit() {} });
        for (const c of cmds) { if (out.length) out.push(''); out.push(ADMIN_PROMPT + c); await sess.run(c); }
      }
    } catch (e) { console.error(e); out.push('(Kiwi\'s checker hiccuped: ' + e.message + ')'); }
    CON.checking = false; onChanged(); renderApps(); SFX.ok();
    const m = cmodal(`<h2>Check my work</h2><p class="muted">Kiwi's checker looked at ${esc(kindOf(t) === 'pc' ? t.machine : 'DC01')} for you${cmds.length ? ' with the same PowerShell commands a pro would use' : ''}. That counts as checking your work, as long as you don't change anything afterward.</p>
      <pre class="qc">${esc(out.join('\n'))}</pre>${duckHTML(t)}
      <div class="row end"><button data-x="no">Back to work</button><button class="pri" data-x="go">Looks right: resolve \u2661</button></div>`);
    m.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; m.remove(); if (b.dataset.x === 'go') resolveForm(); });
  }
  // The rubber duck (from Byte Mart) looks at the ticket's checklist with you.
  function duckHTML(t) {
    if (!owns('duck')) return '';
    let items = [];
    try { items = TK.grade(t, conWorld(), { start: conStart(), answers: [] }).items.filter(i => !i.finding); } catch (e) { return ''; }
    const left = items.filter(i => !i.ok).length;
    return `<div class="duckbox"><i>${SH.ICON.duck}</i><div><p><b>Your duck says:</b> ${left ? `${left} thing${left > 1 ? 's' : ''} still to do. Quack!` : 'Everything on the ticket looks done. Quack quack!'}</p>
      <ul>${items.map(i => `<li class="${i.ok ? 'ok' : 'no'}"><b>${i.ok ? '✓' : '✗'}</b> ${esc(i.ok ? i.label : i.fail)}</li>`).join('')}</ul>${t.findings && t.findings.length ? '<p class="muted small">Then answer the "what did you find?" questions when you resolve.</p>' : ''}</div></div>`;
  }
  // Resolve: answer what you found (if the ticket asks), then grade right away. No typing: the note writes itself.
  function resolveForm() {
    const t = CON.t;
    if (!(t.findings && t.findings.length)) return grade();
    const prev = CON.mode === 'ticket' ? S.answers : CON.ans;
    const ans = prev && prev.id === t.id ? prev.a.slice() : [];
    const m = cmodal(`<h2>${t.resolveTitle ? esc(t.resolveTitle) : `Resolve ticket #${t.num}`}</h2><p class="muted">Good ticket notes say what you found. Pick your answers, then Kiwi's grader checks ${esc(kindOf(t) === 'pc' ? t.machine : 'DC01')}.</p>
      ${t.findings.map((f, i) => `<div class="fq"><p>${esc(f.q)}</p><div class="fopts">${shuffled(f.opts.map((o, j) => j), t.num * 7 + i).map(j => `<button data-f="${i}:${j}" class="${ans[i] === j ? 'on' : ''}">${esc(f.opts[j])}</button>`).join('')}</div></div>`).join('')}
      <p class="formerr" hidden>Answer every question first.</p>
      <div class="row end"><button data-x="no">Keep working</button><button class="pri" data-x="go">Submit &amp; check</button></div>`);
    m.addEventListener('click', e => {
      const f = e.target.closest('[data-f]');
      if (f) { const [i, j] = f.dataset.f.split(':').map(Number); ans[i] = j; m.querySelectorAll(`[data-f^="${i}:"]`).forEach(b => b.classList.toggle('on', b === f)); SFX.blip(); return; }
      const b = e.target.closest('[data-x]'); if (!b) return;
      if (b.dataset.x === 'no') return m.remove();
      if (t.findings.some((x, i) => ans[i] == null)) { m.querySelector('.formerr').hidden = false; SFX.bad(); return; }
      const rec = { id: t.id, a: ans.slice() };
      if (CON.mode === 'ticket') { S.answers = rec; save(); } else CON.ans = rec;
      grade(ans);
    });
  }
  function starTips(t, r) {
    if (!r.fixed) return r.notes;
    const k = kindOf(t), tips = [];
    if (!r.verified) tips.push(k === 'walk' ? (S.walk && S.walk.wrong ? 'No "Careful eye" star: some choices were risky. Kiwi explained why!' : 'No "Careful eye" star: you used 2 hints (each hint costs a star).')
      : k === 'call' ? (t.verifyRead ? 'No "Looked up the real number" star: find the number in AD Users and Computers before you call back.' : 'No "Right first step" star: in an emergency, the very first step matters most.')
        : 'No "Checked your work" star: after your last change, press Check my work on the sticky note (or look again yourself).');
    if (!r.tidy) tips.push(k === 'walk' ? 'No "No hints" star: you asked Kiwi for a hint.' : k === 'call' ? 'No "No wrong answers" star: one of your answers was risky.'
      : `No "Tidy" star: you also changed ${r.extraNames.join(', ')}. Only change what the ticket needs!`);
    return tips.concat(r.notes);
  }
  function noteBox(t, n) {
    if (!n || (!n.did.length && !n.found.length)) return '';
    return `<details class="autonote" open><summary>Ticket note (written for you from what you did)</summary>
      <p class="an-t"><b>#${t.num} ${esc(t.title)}</b> \u00b7 resolved by ${esc(S.player.name)}, ${esc(TK.today())}</p>
      ${n.found.length ? `<p class="an-h">Found</p><ul>${n.found.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${n.did.length ? `<p class="an-h">Did</p><ul>${n.did.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${n.checked.length ? `<p class="an-h">Checked</p><p>${esc(n.checked.join(', '))}</p>` : ''}</details>`;
  }
  function resultHTML(t, r, note, xp, buttons, pay) {
    const k = kindOf(t), labels = r.labels || ['Fixed it', 'Checked your work', 'Tidy'], stars = [r.fixed, r.verified, r.tidy];
    const place = k === 'pc' ? t.machine : 'DC01';
    const sub = k === 'walk' ? 'Kiwi checked every spot.' : k === 'call' ? 'Kiwi listened in on the call.' : r.fixed ? `Kiwi's grader checked ${place} and everything is right.` : `Kiwi's grader checked ${place}. Some things still need fixing:`;
    return `<div class="result ${r.fixed ? 'yay' : 'nope'}"><h2>${r.fixed ? 'Ticket resolved! \u2661' : 'Not quite yet'}</h2><p class="muted">${esc(sub)}</p>
      <ul class="checks">${r.items.map(i => `<li class="${i.ok ? 'ok' : 'no'}"><b>${i.ok ? '\u2713' : '\u2717'}</b><span>${esc(i.ok ? i.label : i.fail)}</span></li>`).join('')}</ul>
      ${r.fixed ? `<div class="stars">${labels.map((l, i) => `<span class="${stars[i] ? 'got' : ''}"><i>\u2605</i>${esc(l)}</span>`).join('')}</div>` : ''}
      ${starTips(t, r).map(x => `<p class="tip">\u2661 ${esc(x)}</p>`).join('')}
      ${r.fixed ? noteBox(t, note) : ''}
      ${r.fixed && pay ? payHTML(xp, pay) : r.fixed && xp ? `<p class="xp">+${xp} XP</p>` : ''}
      <div class="row end">${buttons}</div></div>`;
  }
  const ticketXp = r => r.fixed ? 100 + (r.verified ? 25 : 0) + (r.tidy ? 25 : 0) : 0;
  function grade(answers) {
    const t = CON.t, w = conWorld(), start = conStart();
    const ctx = { start, answers: answers || [] };
    const r = TK.grade(t, w, ctx);
    const stars = [r.fixed, r.verified, r.tidy];
    const shift = CON.mode === 'practice' && CON.practice.shift, side = CON.mode === 'practice' && !!CON.practice.side;
    const firstSide = side && !sideDone(t.id), nst = stars.filter(Boolean).length;
    const xp = !r.fixed ? 0 : xpWith(CON.mode === 'ticket' ? ticketXp(r) : side ? (firstSide ? 120 + 20 * nst : 30 + 10 * nst) : shift ? 30 + 10 * nst : 0);
    const pay = CON.mode === 'ticket' || shift ? payFor(r, shift, t) : side ? sidePay(r, firstSide, t) : null;
    const btns = !r.fixed ? '<button class="pri" data-x="back">Keep working</button>' : CON.mode === 'ticket' ? '<button class="pri" data-x="done">Yay! Back to the office</button>'
      : shift ? '<button data-x="done">End my shift</button><button class="pri" data-x="next">Next ticket \u2192</button>' : '<button class="pri" data-x="done">Nice! Close</button>';
    const m = cmodal(resultHTML(t, r, TK.noteFor(t, w, start, ctx), xp, btns, pay));
    if (r.fixed) { SFX.win(); confetti(m); } else SFX.bad();
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b) return;
      m.remove();
      if (b.dataset.x === 'back') return;
      if (side) {
        const prev = sideDone(t.id);
        S.side = S.side || {}; S.side[t.id] = { stars: prev ? prev.stars.map((s, i) => s || stars[i]) : stars, at: Date.now(), n: (prev ? prev.n || 1 : 0) + 1 };
        collect(xp, pay); save(true); hud();
        return closeConsole(() => { if (firstSide) say(t.thanks.map(x => ({ who: t.thanksWho || npcName(t.npc), text: x }))); else toast('Side job done again. Nice and tidy!'); });
      }
      if (CON.mode === 'practice') {
        const best = S.done[t.id]; if (best) best.stars = best.stars.map((s, i) => s || stars[i]);
        if (shift) { collect(xp, pay); S.shifts = (S.shifts || 0) + 1; }
        save(true); hud();
        if (b.dataset.x === 'next') return startShift();
        return closeConsole();
      }
      finishTicket(t, stars, xp, pay);
    });
  }
  // Results for tickets that don't happen on a computer (the security walk, phone calls).
  function worldResult(t, r) {
    const stars = [r.fixed, r.verified, r.tidy], xp = xpWith(ticketXp(r)), pay = payFor(r, false, t);
    const note = TK.noteFor(t, S.world || { log: [] }, S.start, { walk: S.walk, call: S.call });
    const m = modal(resultHTML(t, r, note, xp, r.fixed ? '<button class="pri" data-x="done">Yay!</button>' : '<button class="pri" data-x="back">Keep going</button>', pay), 'wide');
    if (r.fixed) { SFX.win(); confetti(m); } else SFX.bad();
    m.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (!b) return; m.close(); if (b.dataset.x === 'done') finishTicket(t, stars, xp, pay); });
  }
  function finishTicket(t, stars, xp, pay) {
    S.done[t.id] = { stars, at: Date.now() };
    collect(xp, pay); S.ti++; S.phase = 'todo'; S.world = null; S.start = 0; S.walk = null; S.call = null; S.answers = null;
    const chDone = TK.LIST.filter(x => x.ch === t.ch).every(x => S.done[x.id]);
    save(true);
    const who = t.thanksWho || npcName(t.npc);
    const after = () => {
      hud();
      // Sometimes the coworker slips you a tip.
      const tip = t.npc !== 'kiwi' && kindOf(t) !== 'call' && Math.random() < (hasCert('aplus') ? 0.65 : 0.4) ? 10 + 5 * Math.floor(Math.random() * 5) : 0;
      const tipLine = tip ? [{ who, text: `Oh, and this is for you! *slips you ${tip} coins* ♡` }] : [];
      say(t.thanks.map(x => ({ who, text: x })).concat(tipLine), () => {
        if (tip) earn(tip, true);
        const go = () => {
          if (chDone) { const c = TK.chap(t.ch); SFX.win(); toast(`Chapter ${c.n} complete! Sticker earned: ${c.name}`); }
          checkJob(() => {
            const nt = cur();
            if (nt && TK.LIST.indexOf(nt) > 0 && nt.ch !== t.ch) say([{ who: 'Kiwi', text: `Hoo! New chapter: ${TK.chap(nt.ch).name}. ${TK.chap(nt.ch).blurb}!` }]);
          });
        };
        if (!shopIntroAfterFirstTicket(go)) go();
      });
    };
    if (CON.open) closeConsole(after); else after();
  }
  // Side jobs: extra tickets that certifications unlock. They happen on the finished office, on DC01.
  const sideDone = id => (S && S.side && S.side[id]) || null;
  function sidePay(r, first, t) {
    if (!r.fixed) return null;
    const stars = [r.fixed, r.verified, r.tidy].filter(Boolean).length;
    const lines = [[first ? 'Side job, first time' : 'Side job again', first ? 60 : 20], [`${stars} star${stars > 1 ? 's' : ''}`, (first ? 25 : 10) * stars]];
    if (first && stars === 3) lines.push(['Perfect first try', 100]);
    lines.push(...perkLines(r, t, false, lines.reduce((a, l) => a + l[1], 0)));
    const base = lines.reduce((a, l) => a + l[1], 0), total = Math.round(base * bonus());
    if (certCount()) lines.push([`Certifications +${certCount() * 10}%`, total - base]);
    return { lines, total, streak: S.streak || 0 };
  }
  function startSide(id) {
    const t = TK.sideById(id); if (!t) return;
    const c = SH.CERTS.find(x => x.id === t.cert);
    if (!hasCert(t.cert)) { toast(`Earn ${c ? c.name : 'that certification'} at Byte Mart to unlock this side job.`); return; }
    SFX.open();
    openConsole({ mode: 'practice', t, machine: t.kind === 'pc' ? t.machine : 'DC01', practice: { side: id, i: -1, world: TK.sideWorld(id), start: Date.now() } });
    toast(`Side job: #${t.num} ${t.title}`);
  }
  // Shift mode: random tickets you've already done, on a fresh server, for bonus XP.
  const shiftPool = () => TK.LIST.filter(t => S.done[t.id] && (kindOf(t) === 'dc' || kindOf(t) === 'pc'));
  function startShift() {
    const pool = shiftPool(); if (pool.length < 3) { toast('Finish a few more tickets first!'); return; }
    let t = pool[Math.floor(Math.random() * pool.length)];
    for (let n = 0; n < 6 && CON.t === t; n++) t = pool[Math.floor(Math.random() * pool.length)];
    const i = TK.LIST.indexOf(t);
    SFX.open();
    openConsole({ mode: 'practice', t, machine: kindOf(t) === 'pc' ? t.machine : 'DC01', practice: { i, world: TK.worldFor(i), start: Date.now(), shift: true } });
    toast(`Shift ticket: #${t.num} ${t.title}`);
  }
  function confetti(m) {
    const box = document.createElement('div'); box.className = 'confetti';
    const cols = ['#ff8fb7', '#b8a4ff', '#86dcb8', '#ffd77a', '#8fc9ff'];
    box.innerHTML = Array.from({ length: 28 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${cols[i % 5]};animation-delay:${(i % 7) * 0.08}s;--r:${(i * 53) % 360}deg"></i>`).join('');
    m.querySelector('.card').appendChild(box);
  }

  // ---------------- Windows PowerShell (looks like the real console) ----------------
  // PSReadLine-style colors: commands yellow, parameters grey, strings blue, variables green.
  function hl(src) {
    let out = '', expectCmd = true, m;
    const re = /(\s+)|('(?:[^']|'')*'?)|("(?:[^"`]|`.)*"?)|(\$\{?[\w:?]+\}?)|(#.*$)|(-[A-Za-z][\w]*:?)|(\d+(?:\.\d+)?\b)|([|;(){}=,@\[\]!])|([^\s|;(){}=,'"\[\]!]+)/g;
    while ((m = re.exec(src)) && m[0]) {
      const [tok, ws, s1, s2, v, cm, prm, num, op] = m;
      if (ws) { out += esc(ws); continue; }
      let cls;
      if (s1 || s2) cls = 'str'; else if (v) cls = 'var'; else if (cm) cls = 'com';
      else if (prm && !expectCmd) cls = 'prm'; else if (num && !expectCmd) cls = 'num';
      else if (op) { out += `<span class="op">${esc(tok)}</span>`; if ('|;({=!'.includes(tok)) expectCmd = true; continue; }
      else cls = expectCmd ? 'cmd' : 'arg';
      expectCmd = false;
      out += `<span class="${cls}">${esc(tok)}</span>`;
    }
    return out;
  }
  function mountTerm(el, d) {
    d.setTitle('ps', 'Administrator: Windows PowerShell');
    el.innerHTML = `<div class="term"><div class="tout"></div><div class="tline"><span class="tprompt"></span><span class="tin-wrap"><pre class="thl" aria-hidden="true"></pre><input id="tin" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="PowerShell command"></span></div></div>`;
    const inp = el.querySelector('#tin'), thl = el.querySelector('.thl');
    const sync = () => {
      const ghost = inp.type !== 'password' && !CON.pending && inp.selectionStart === inp.value.length ? predictFor(inp.value) : '';
      CON.ghost = ghost;
      thl.innerHTML = inp.type === 'password' ? esc('*'.repeat(inp.value.length)) : hl(inp.value) + (ghost ? `<span class="ghost">${esc(ghost)}</span>` : '');
      thl.scrollLeft = inp.scrollLeft;
    };
    CON.syncInput = sync;
    ['input', 'keyup', 'select', 'click', 'scroll'].forEach(ev => inp.addEventListener(ev, sync));
    el.querySelector('.term').addEventListener('click', () => { if (!window.getSelection().toString()) inp.focus(); });
    inp.addEventListener('keydown', termKey);
  }
  function termOpen() {
    if (CON.psFresh) {
      CON.psFresh = false; CON.pending = null; CON.busy = false;
      CON.ps = new window.PS.Session({ world: conWorld, changed: () => { onChanged(); renderApps('ps'); }, print: tprint, prompt: tprompt,
        clear: () => { $('.tout').innerHTML = ''; }, exit: () => CON.desk.close('ps') });
      $('.tout').innerHTML = '';
      ['Windows PowerShell', 'Copyright (C) Microsoft Corporation. All rights reserved.', '', 'Install the latest PowerShell for new features and improvements! https://aka.ms/PSWindows', ''].forEach(l => tprint(l, 'out'));
      tprint('\u2661 Tip from Kiwi (not part of Windows): type help to list commands, or cat notes.txt for my cheat sheet.', 'hint');
      tprint('', 'out');
      setPromptLabel(ADMIN_PROMPT);
      const inp = $('#tin'); inp.value = ''; inp.type = 'text'; CON.syncInput();
    }
    setTimeout(() => $('#tin').focus(), 30);
  }
  function tprint(text, cls) {
    const out = $('.tout'); if (!out) return;
    const div = document.createElement('div');
    div.className = 'tl ' + (cls || 'out');
    if (/\berr\b/.test(cls || '')) { const sp = document.createElement('span'); sp.textContent = text; div.appendChild(sp); }
    else div.textContent = text === '' ? '\u00a0' : text;
    out.appendChild(div);
    while (out.children.length > 900) out.firstChild.remove();
    const term = $('.term'); term.scrollTop = term.scrollHeight;
  }
  function techo(prompt, line, masked) {
    const out = $('.tout'), div = document.createElement('div');
    div.className = 'tl echo';
    div.innerHTML = esc(prompt) + (masked ? esc('*'.repeat(line.length)) : hl(line));
    out.appendChild(div); $('.term').scrollTop = $('.term').scrollHeight;
  }
  function setPromptLabel(t) { const p = $('.tprompt'); if (p) p.textContent = t; }
  function tprompt(label, opts) {
    return new Promise(res => {
      const parts = String(label).split('\n');
      parts.slice(0, -1).forEach(p => tprint(p, 'out'));
      const last = parts[parts.length - 1];
      setPromptLabel(last ? last + ': ' : '');
      const inp = $('#tin');
      inp.type = opts && opts.mask ? 'password' : 'text';
      inp.disabled = false; inp.value = ''; CON.syncInput(); inp.focus();
      CON.pending = { res, label: last, mask: opts && opts.mask };
    });
  }
  async function submitLine() {
    const inp = $('#tin');
    const line = inp.value;
    if (CON.pending) {
      const p = CON.pending; CON.pending = null;
      techo(p.label ? p.label + ': ' : '', line, p.mask);
      inp.value = ''; inp.type = 'text'; setPromptLabel(CON.busy ? '' : ADMIN_PROMPT); CON.syncInput();
      p.res(line); return;
    }
    if (CON.busy) return;
    techo(ADMIN_PROMPT, line);
    inp.value = ''; CON.syncInput();
    if (!line.trim()) return;
    if (CON.hist[CON.hist.length - 1] !== line) CON.hist.push(line);
    CON.hi = CON.hist.length;
    // Like real Windows: typing dsa.msc opens AD Users and Computers.
    if (/^\s*(start\s+|mmc\s+)?dsa(\.msc)?\s*$/i.test(line)) { CON.desk.open('aduc'); return; }
    CON.busy = true; setPromptLabel('');
    try { await CON.ps.run(line); } catch (e) { console.error(e); tprint('Something went wrong inside this pretend server: ' + e.message, 'err'); }
    CON.busy = false;
    setPromptLabel(ADMIN_PROMPT); inp.type = 'text'; CON.syncInput();
    onChanged();
    renderApps('ps');
    $('.term').scrollTop = $('.term').scrollHeight;
  }
  let comp = null;
  function termKey(e) {
    const inp = e.target;
    if (e.key !== 'Tab') comp = null;
    if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') clack();
    // PSReadLine predictions (from Byte Mart): Right arrow at the end of the line takes the gray suggestion
    if (e.key === 'ArrowRight' && CON.ghost && !CON.pending && inp.selectionStart === inp.value.length) { e.preventDefault(); inp.value += CON.ghost; CON.syncInput(); return; }
    if (e.key === 'Enter') { e.preventDefault(); submitLine(); return; }
    if (e.key === 'c' && e.ctrlKey && !window.getSelection().toString()) {
      e.preventDefault();
      if (CON.pending) { const p = CON.pending; CON.pending = null; techo(p.label ? p.label + ': ' : '', '^C', false); inp.type = 'text'; setPromptLabel(''); p.res(null); }
      else { techo(ADMIN_PROMPT, inp.value + '^C'); inp.value = ''; CON.syncInput(); }
      return;
    }
    if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); $('.tout').innerHTML = ''; return; }
    if (CON.pending) return;
    if (e.key === 'ArrowUp') { e.preventDefault(); if (CON.hi > 0) { CON.hi--; inp.value = CON.hist[CON.hi]; CON.syncInput(); } return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); if (CON.hi < CON.hist.length) { CON.hi++; inp.value = CON.hist[CON.hi] || ''; CON.syncInput(); } return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); inp.value = ''; CON.syncInput(); return; }
    if (e.key === 'Tab') {
      e.preventDefault();
      if (!comp) { const c = CON.ps.complete(inp.value.slice(0, inp.selectionStart)); if (!c.length) return; comp = { list: c, i: -1, tail: inp.value.slice(inp.selectionStart) }; }
      comp.i = (comp.i + (e.shiftKey ? -1 : 1) + comp.list.length) % comp.list.length;
      inp.value = comp.list[comp.i] + comp.tail;
      const pos = comp.list[comp.i].length; inp.setSelectionRange(pos, pos); CON.syncInput();
    }
  }
  $('#console .logoff').addEventListener('click', () => { SFX.ok(); closeConsole(); });

  // ---------------- Mochi IT Wiki (docs you can open on the PC any time) ----------------
  const WIKI = { el: null, page: 'home', back: [], fwd: [], way: 'gui' };
  function mountWiki(el) {
    el.innerHTML = `<div class="wk"><div class="wk-bar">
        <button data-wk="back" aria-label="Back"><svg viewBox="0 0 16 16"><path d="M13 8H3m4-4L3 8l4 4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button data-wk="fwd" aria-label="Forward"><svg viewBox="0 0 16 16"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button data-wk="reload" aria-label="Refresh"><svg viewBox="0 0 16 16"><path d="M13 8a5 5 0 11-1.5-3.6M13 2.5v2.8h-2.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <div class="wk-url"><svg viewBox="0 0 16 16"><rect x="3.5" y="7" width="9" height="6.5" rx="1.2" fill="none" stroke="currentColor"/><path d="M5.5 7V5.2a2.5 2.5 0 015 0V7" fill="none" stroke="currentColor"/></svg><span></span></div>
        <button data-wk="home" aria-label="Home"><svg viewBox="0 0 16 16"><path d="M2.5 7.5L8 3l5.5 4.5M4 6.5V13h3V9.5h2V13h3V6.5" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/></svg></button>
      </div><div class="wk-main"><nav class="wk-nav"></nav><article class="wk-page"></article></div></div>`;
    WIKI.el = el; CON.wikiEls[CON.machine] = el;
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); wikiGo(a.dataset.go); return; }
      const wy = e.target.closest('[data-way]');
      if (wy) { WIKI.way = wy.dataset.way; el.querySelectorAll('[data-way]').forEach(b => b.classList.toggle('on', b === wy)); el.querySelectorAll('[data-pane]').forEach(p => p.classList.toggle('hide', p.dataset.pane !== WIKI.way)); return; }
      const ap = e.target.closest('.wk-open[data-app]'); if (ap) { CON.desk.open(ap.dataset.app); return; }
      const b = e.target.closest('[data-wk]'); if (!b) return;
      const k = b.dataset.wk;
      if (k === 'back' && WIKI.back.length) { WIKI.fwd.push(WIKI.page); wikiGo(WIKI.back.pop(), true); }
      if (k === 'fwd' && WIKI.fwd.length) { WIKI.back.push(WIKI.page); wikiGo(WIKI.fwd.pop(), true); }
      if (k === 'reload') wikiGo(WIKI.page, true);
      if (k === 'home') wikiGo('home');
    });
  }
  const TOOL_SECS = ['taskmgr', 'settings', 'winsec', 'portal', 'eventvwr', 'firewall', 'gpo', 'explorer', 'kali', 'services', 'wifi', 'vuln', 'hunt', 'intel'].concat((TK.GUIDES || []).map(g => g.id));
  function wikiGo(page, noHist) {
    if (!WIKI.el) return;
    if (!noHist && page !== WIKI.page) { WIKI.back.push(WIKI.page); WIKI.fwd = []; }
    WIKI.page = page;
    const p = wikiPage(page);
    WIKI.el.querySelector('.wk-url span').innerHTML = `<b>wiki.mochi.local</b>/${esc(p.path)}`;
    WIKI.el.querySelector('.wk-page').innerHTML = p.html;
    const kw = WIKI.el.querySelector('[data-kiwi]'); if (kw) kw.appendChild(spriteImg(NPCS[0].spec, 'down', 2));
    WIKI.el.querySelector('.wk-page').scrollTop = 0;
    const t = CON.t;
    WIKI.el.querySelector('.wk-nav').innerHTML = `<p class="wk-brand">Mochi IT Wiki \u2661</p>
      ${[['home', 'Home'], ['ticket', t ? `Current ticket #${t.num}` : 'Current ticket'], ['guides', 'All ticket guides'], ['aduc', 'Using AD Users and Computers'], ['tools', 'Tools guide'], ['cmdlets', 'PowerShell cheat sheet']].concat(kaliOn() ? [['linux', 'Linux cheat sheet']] : [], [['rules', 'Mochi Co. IT rules'], ['careers', 'IT careers']])
        .map(([k, l]) => `<a href="#" data-go="${k}" class="${[page === k || (k === 'guides' && page.startsWith('guide:')) || (k === 'tools' && TOOL_SECS.includes(page)) ? 'on' : '', k === 'ticket' && t ? 'cur' : ''].join(' ')}">${esc(l)}</a>`).join('')}`;
    if (p.anchor) { const a = WIKI.el.querySelector(`#wk-${p.anchor}`); if (a) a.scrollIntoView({ block: 'start' }); }
    WIKI.el.querySelector('[data-wk=back]').disabled = !WIKI.back.length;
    WIKI.el.querySelector('[data-wk=fwd]').disabled = !WIKI.fwd.length;
    if (CON.desk) CON.desk.setTitle('wiki', `${p.title} - Mochi IT Wiki`);
  }
  // The guide page: what to do first, background tucked away at the bottom.
  function wikiGuide(t, current) {
    const L = t.lesson, way = WIKI.way;
    const gw = L.ps.some(l => !/^#/.test(l)) ? way : 'gui';
    const appTitle = id => id === 'aduc' ? 'AD Users and Computers' : id === 'ps' ? 'PowerShell' : (window.APPS_EXTRA && window.APPS_EXTRA[id] ? (window.APPS_EXTRA[id].short || window.APPS_EXTRA[id].title) : '');
    const ga = L.guiApp === undefined ? 'aduc' : L.guiApp;
    const openBtn = ga && CON.open && CON.appIds[CON.machine] && CON.appIds[CON.machine].includes(ga) ? `<button class="wk-open" data-app="${ga}">Open ${esc(appTitle(ga))}</button>` : '';
    const checkCode = L.check.filter(isCode), checkText = L.check.filter(c => !isCode(c));
    const psSteps = []; let label = '';
    L.ps.forEach(l => { if (/^#/.test(l)) label = l.replace(/^#\s*/, ''); else { psSteps.push({ code: l, label }); label = ''; } });
    const done = S && S.done[t.id];
    return `<div class="wk-hero"><span class="wk-kiwi" data-kiwi></span><div>
        <p class="wk-kick">${current ? `Your ticket right now \u00b7 #${t.num}` : `Guide \u00b7 ticket #${t.num}`}${done ? ' \u00b7 done \u2713' : ''}</p>
        <h1>${esc(L.title)}</h1><p class="wk-lead">${esc(L.why[0])}</p></div></div>
      ${current ? '' : `<div class="wk-note"><p class="wk-from"><b>#${t.num}</b> from ${esc(t.from)}</p><p class="wk-body">"${esc(t.body)}"</p>
        <p class="wk-needh">What's needed</p><ul class="wk-needs">${t.need.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>`}
      <h2 class="wk-h"><span>1</span>${t.kind === 'walk' || t.kind === 'call' ? 'What to do' : 'Fix it'}</h2>
      ${psSteps.length ? `<div class="wk-ways" role="tablist"><button data-way="gui" role="tab" class="${gw === 'gui' ? 'on' : ''}">${t.term ? 'Step by step' : 'Clicky way'}<small>${esc(L.guiLabel || 'AD Users and Computers')}</small></button><button data-way="ps" role="tab" class="${gw === 'ps' ? 'on' : ''}">${t.term ? 'Windows part, typed' : 'Typey way'}<small>PowerShell</small></button></div>` : ''}
      <div class="wk-way${gw === 'gui' ? '' : ' hide'}" data-pane="gui"><ol class="wk-steps">${L.gui.map(s => `<li>${stepHTML(s, true)}</li>`).join('')}</ol>
        ${t.term ? '<p class="wk-hint">Click a dark command to put it at the Kali prompt, then press Enter.</p>' : ''}${openBtn}</div>
      ${psSteps.length ? `<div class="wk-way${gw === 'ps' ? '' : ' hide'}" data-pane="ps"><ol class="wk-steps">${psSteps.map(s => `<li>${s.label ? `<p class="wk-sub">${esc(s.label)}</p>` : ''}${codeBlock([s.code], true)}</li>`).join('')}</ol>
        <p class="wk-hint">Press <b>Paste in PowerShell</b>, read the line, then press Enter. (Or Copy, click in PowerShell and press Ctrl+V.)</p>
        <button class="wk-open" data-app="ps">Open PowerShell</button></div>` : ''}
      <h2 class="wk-h"><span>2</span>Check your work</h2><div class="wk-check">${t.kind === 'walk' || t.kind === 'call' ? '' : '<p>Fastest: press <b>Check my work</b> on the sticky note. It looks at everything for you.</p>'}${checkCode.length ? codeBlock(checkCode, true) : ''}${checkText.map(p => `<p>${stepHTML(p, true)}</p>`).join('')}</div>
      <h2 class="wk-h"><span>3</span>Resolve the ticket</h2><p class="wk-plain">${t.kind === 'walk' ? 'Tell Kiwi when you have found them all.' : t.kind === 'call' ? 'Finish the call on the phone.' : 'Press <b>Resolve ticket</b> on the sticky note. If it asks what you found, pick the answers. The grader checks everything and writes the ticket note for you.'}</p>
      ${L.note ? `<p class="wk-tip"><b>Kiwi's tip</b> ${stepHTML(L.note, true)}</p>` : ''}
      <details class="wk-more"><summary>Learn more: why it happens and words to know</summary>${L.why.slice(1).map(p => `<p>${esc(p)}</p>`).join('')}
        <dl class="wk-words">${L.words.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl></details>`;
  }
  function wikiPage(page) {
    const t = CON.t;
    if (page === 'ticket') {
      if (!t) return { title: 'Current ticket', path: 'tickets', html: `<h1>No open ticket</h1><p>You're on the practice server. Take a ticket from a coworker with a <b>!</b> over their head, then come back to your desk.</p><p><a href="#" data-go="guides">Browse all ticket guides</a></p>` };
      return { title: `Ticket #${t.num}`, path: `tickets/${t.num}`, html: wikiGuide(t, true) };
    }
    if (page.startsWith('guide:')) {
      const g = TK.LIST.find(x => x.id === page.slice(6)); if (!g) return wikiPage('guides');
      return { title: g.lesson.title, path: `guides/${g.num}`, html: wikiGuide(g, CON.t && CON.t.id === g.id) };
    }
    if (page === 'guides') {
      return { title: 'Ticket guides', path: 'guides', html: `<h1>Ticket guides</h1><p>Every kind of ticket Mochi Co. gets, with the clicky way, the PowerShell way, and how to check your work.</p>` +
        TK.CHAPTERS.map(c => `<h2>Chapter ${c.n}: ${esc(c.name)}</h2><ul class="wk-list">${TK.LIST.filter(g => g.ch === c.n).map(g => `<li><a href="#" data-go="guide:${g.id}">${esc(g.lesson.title)}</a><span>Ticket #${g.num} \u00b7 ${esc(g.title)}${S && S.done[g.id] ? ' \u00b7 done \u2713' : ''}</span></li>`).join('')}</ul>`).join('') };
    }
    if (page === 'cmdlets') {
      const groups = [['Look things up', ['get-aduser', 'get-adcomputer', 'get-adgroup', 'get-adgroupmember', 'get-adprincipalgroupmembership', 'get-adorganizationalunit', 'search-adaccount', 'get-addomain']],
        ['Fix accounts', ['unlock-adaccount', 'enable-adaccount', 'disable-adaccount', 'set-adaccountpassword', 'set-aduser', 'set-adcomputer', 'convertto-securestring']],
        ['Groups', ['add-adgroupmember', 'remove-adgroupmember', 'add-adprincipalgroupmembership', 'remove-adprincipalgroupmembership']],
        ['Create, move, delete', ['new-aduser', 'new-adgroup', 'move-adobject', 'remove-aduser', 'remove-adcomputer', 'remove-adgroup']],
        ['Event logs', ['get-winevent', 'get-eventlog']],
        ['Firewall and network', ['get-netfirewallrule', 'new-netfirewallrule', 'set-netfirewallrule', 'disable-netfirewallrule', 'enable-netfirewallrule', 'remove-netfirewallrule', 'get-netfirewallprofile', 'test-netconnection']],
        ['Group Policy', ['get-gpo', 'new-gpo', 'new-gplink', 'set-gplink', 'get-gpinheritance', 'set-gpregistryvalue', 'get-gporeport', 'invoke-gpupdate', 'gpupdate', 'get-addefaultdomainpasswordpolicy', 'set-addefaultdomainpasswordpolicy']],
        ['Files', ['get-childitem', 'get-content', 'remove-item']],
        ['Pipeline helpers', ['select-object', 'where-object', 'foreach-object', 'sort-object', 'group-object', 'measure-object', 'format-table', 'format-list']]];
      const C = window.PS.CMDS;
      return { title: 'PowerShell cheat sheet', path: 'powershell', html: `<h1>PowerShell cheat sheet</h1><p>These are real cmdlets from Windows Server: the <b>ActiveDirectory</b>, <b>GroupPolicy</b> and <b>NetSecurity</b> modules, plus the built-in ones. Type them in <b>Windows PowerShell</b>. Add <code>-?</code> to any command for help, and press <b>Tab</b> to finish names. <b>Paste in PowerShell</b> puts an example on the prompt for you.</p>` +
        groups.map(([h, ks]) => `<h2>${esc(h)}</h2>` + ks.filter(k => C[k]).map(k => { const c = C[k]; return `<div class="wk-cmd"><h3>${esc(c.name)}</h3><p>${esc(c.desc || '')}</p><pre class="wk-syn">${esc(c.syn || '')}</pre>${(c.ex || []).map(x => codeBlock([x], true)).join('')}</div>`; }).join('')).join('') +
        `<h2>Handy tricks</h2><ul><li><code>-Properties *</code> shows every field of an object.</li><li>A pipe <code>|</code> hands the results of one command to the next.</li><li><code>$pw = Read-Host -AsSecureString</code> asks for a password without showing it.</li><li>Typing <code>dsa.msc</code> opens AD Users and Computers.</li></ul>` };
    }
    if (page === 'tools' || TOOL_SECS.includes(page)) {
      const sec = (id, h, open, body, ps) => `<section class="wk-tool" id="wk-${id}"><h2>${h}</h2><p class="wk-opens"><b>Open it:</b> ${open}</p>${body}${ps && ps.length ? `<p class="wk-sub">PowerShell</p>${ps.map(x => codeBlock([x], true)).join('')}` : ''}</section>`;
      return { title: 'Tools guide', path: 'tools', anchor: TOOL_SECS.includes(page) ? page : null, html: `<h1>Tools guide</h1><p>Every window you use at Mochi Co. is a copy of the real one in Windows 11 or Windows Server, so all of this works at a real job too.</p>
        <div class="wk-tiles">${[['taskmgr', 'Task Manager'], ['settings', 'Settings: Apps'], ['winsec', 'Windows Security'], ['portal', 'Mochi Security Center'], ['eventvwr', 'Event Viewer'], ['firewall', 'Windows Firewall'], ['gpo', 'Group Policy'], ['explorer', 'File Explorer']].concat(kaliOn() ? [['kali', 'Kali Linux']] : [], window.PERKS('services') ? [['services', 'Services']] : [], window.PERKS('wifi') ? [['wifi', 'Wi-Fi Analyzer']] : [], window.PERKS('vuln') ? [['vuln', 'Vulnerability Scanner']] : [], window.PERKS('hunt') ? [['hunt', 'Advanced hunting']] : [], window.PERKS('intel') ? [['intel', 'Threat Intelligence']] : [], (TK.GUIDES || []).filter(g => appOn(g.app || g.id)).map(g => [g.id, g.title])).map(([k, l]) => `<a href="#" data-go="${k}"><b>${l}</b></a>`).join('')}</div>` +
        sec('taskmgr', 'Task Manager', 'press <b>Ctrl+Shift+Esc</b>, or right-click the taskbar and choose <b>Task Manager</b>.',
          `<ul><li><b>Processes</b> shows what's running. Click the <b>CPU</b> or <b>Memory</b> column to sort, so the hungriest thing is on top.</li><li>Right-click a process and choose <b>End task</b> to stop it now. It may come back at the next restart.</li><li><b>Startup apps</b> lists what starts when you sign in. Right-click and <b>Disable</b> to stop it starting. Look at the <b>Command line</b> column: a weird folder like AppData\\Temp is a red flag.</li><li>Watch for look-alike names: <code>svch0st.exe</code> (a zero) is not the real <code>svchost.exe</code>.</li></ul>`) +
        sec('settings', 'Settings: Apps', 'Start > <b>Settings</b> > <b>Apps</b> > <b>Installed apps</b>.',
          `<ul><li>Find an app, click the <b>...</b> button next to it, then <b>Uninstall</b>.</li><li>Sort by <b>Install date</b> to see what showed up recently.</li><li><b>Apps</b> > <b>Startup</b> is another place to turn off apps that start with Windows.</li></ul>`) +
        sec('winsec', 'Windows Security', 'Start > type <b>Windows Security</b>.',
          `<ul><li><b>Virus &amp; threat protection</b> > <b>Manage settings</b>: <b>Real-time protection</b> must be On. If something turned it off, that's a clue.</li><li><b>Quick scan</b> checks the usual hiding places. When it finds a threat, choose <b>Remove</b> or <b>Quarantine</b>, then <b>Start actions</b>.</li><li><b>Protection history</b> shows everything Defender found and did.</li></ul>`) +
        sec('portal', 'Mochi Security Center', 'the shield icon on the server desktop or Start. It works like the real <b>Microsoft Defender portal</b> (security.microsoft.com).',
          `<ul><li><b>Submissions</b>: emails people reported. Open one, read <b>From</b>, the links and <b>View headers</b>, then <b>Mark as</b> Phishing or Clean.</li><li><b>Headers</b>: <b>SPF</b>, <b>DKIM</b> and <b>DMARC</b> say whether the sender is allowed to send for that domain. <b>fail</b> means fake. A <b>Reply-To</b> that's different from <b>From</b> is a trick.</li><li><b>Explorer</b> finds every copy of a bad email so you can delete them all. <b>Tenant Allow/Block List</b> blocks a sender or domain.</li><li><b>Mailboxes</b>: inbox rules. Attackers hide forwarding rules with names like "." to copy mail out.</li><li><b>Incidents &amp; alerts</b> tells the story of an attack. <b>Devices</b> > <b>Isolate device</b> cuts a PC off the network but keeps it talking to Security Center.</li></ul>`) +
        sec('eventvwr', 'Event Viewer', 'Start > type <b>Event Viewer</b>, or run <code>eventvwr.msc</code>.',
          `<p>Windows writes down everything important. The <b>Security</b> log (under <b>Windows Logs</b>) is the one hackers hate.</p>
          <ul><li>Click <b>Filter Current Log...</b> on the right and type Event IDs, like <code>4625</code> or <code>4720,4728</code>.</li><li>Click an event and read the <b>General</b> tab below. <b>Details</b> shows the raw fields.</li></ul>
          <table class="wk-tbl"><tr><th>Event ID</th><th>Means</th></tr>${[['4624', 'Someone signed in'], ['4625', 'A sign-in failed (wrong password)'], ['4740', 'An account was locked out. Caller Computer Name says where the bad tries came from'], ['4720', 'A user account was created'], ['4726', 'A user account was deleted'], ['4728', 'Someone was added to a global security group (like Domain Admins)'], ['4732', 'Someone was added to a local group (like Administrators)'], ['4672', 'A sign-in got admin powers'], ['1102', 'The Security log was cleared. Very suspicious!'], ['7045', 'A new service was installed (System log)']].map(([a, b]) => `<tr><td><code>${a}</code></td><td>${b}</td></tr>`).join('')}</table>
          <p><b>Logon type</b> in 4624/4625: <b>2</b> at the keyboard, <b>3</b> over the network, <b>10</b> Remote Desktop.</p>`,
          ["Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4625} -MaxEvents 20", "Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4740} | Format-List TimeCreated,Message"]) +
        sec('firewall', 'Windows Defender Firewall with Advanced Security', 'Start > type <b>Windows Defender Firewall with Advanced Security</b>, or run <code>wf.msc</code>.',
          `<ul><li><b>Inbound Rules</b> control what can come in. <b>Outbound Rules</b> control what can go out (like malware phoning home).</li><li><b>New Rule...</b> on the right starts the wizard: <b>Rule Type</b> (Program, Port, Predefined, Custom), then protocol and ports, <b>Scope</b> (which IP addresses), <b>Action</b> (Allow or Block), <b>Profile</b> (Domain, Private, Public) and a <b>Name</b>.</li><li>A <b>Block</b> rule wins over an Allow rule.</li><li>Leave a <b>Description</b> so the next person knows why the rule exists.</li></ul>`,
          ["New-NetFirewallRule -DisplayName 'Block bad IP' -Direction Inbound -RemoteAddress 203.0.113.50 -Action Block", "Get-NetFirewallRule -Direction Outbound -Action Block"]) +
        sec('gpo', 'Group Policy', 'Start > type <b>Group Policy Management</b>, or run <code>gpmc.msc</code>.',
          `<p>A <b>GPO</b> (Group Policy Object) is a bundle of settings. <b>Link</b> it to the domain or an OU, and every user and computer in there gets those settings.</p>
          <ul><li>Right-click a GPO and choose <b>Edit...</b> to open the <b>Group Policy Management Editor</b>. <b>Computer Configuration</b> settings follow the PC. <b>User Configuration</b> settings follow the person.</li><li>Domain password rules live in the <b>Default Domain Policy</b>: Computer Configuration > Policies > Windows Settings > Security Settings > Account Policies.</li><li>A greyed-out link icon means <b>Link Enabled</b> is off, so it does nothing. A blue <b>!</b> on an OU means <b>Block Inheritance</b> is on.</li><li>Order: Local, Site, Domain, OU (<b>LSDOU</b>). The closer one wins, unless a link is <b>Enforced</b>.</li><li>PCs pick up changes in about 90 minutes, or right away with <code>gpupdate /force</code>.</li><li>The <b>Settings</b> tab shows a report of everything a GPO sets.</li></ul>`,
          ['Get-GPO -All | Format-Table DisplayName, GpoStatus', 'Get-GPInheritance -Target "OU=Laptops,OU=Workstations,OU=Mochi Co,DC=mochi,DC=local"', 'Get-ADDefaultDomainPasswordPolicy']) +
        sec('explorer', 'File Explorer and backups', 'press <b>Windows key + E</b>, or click the folder on the taskbar.',
          `<ul><li><b>This PC</b> lists the drives. Mochi Co.'s shared folders live on <b>Data (D:)</b> > <b>Shares</b>.</li><li>Right-click a folder > <b>Properties</b> > <b>Previous Versions</b> shows saved copies (shadow copies). Pick one from <b>before</b> the problem and click <b>Restore</b>.</li><li>Ransomware renames files (like <code>.crumbled</code>) and leaves a ransom note. Restore from backup, then delete the leftovers. Don't pay!</li><li>Backup rule of thumb: <b>3-2-1</b>. 3 copies, on 2 kinds of storage, 1 kept offline or offsite, so ransomware can't reach it.</li></ul>`,
          ['Get-ChildItem D:\\Shares\\Recipes']) +
        (kaliOn() ? sec('kali', 'Kali Linux (a virtual machine)', 'the <b>Kali Linux</b> icon on DC01\'s desktop. It\'s a whole Linux computer running inside DC01 (address <code>10.0.0.50</code>).',
          `<p>Security teams use Kali Linux because it comes with hundreds of tools for checking networks, files and traffic. You type commands in the <b>terminal</b>. The <a href="#" data-go="linux">Linux cheat sheet</a> lists every command this VM knows.</p>
          <ul><li><b>The prompt</b> <code>\u250c\u2500\u2500(kali\u327fkali)-[~]</code> says who you are (kali), which computer (kali) and which folder (<code>~</code> is your home folder, /home/kali).</li><li><b>Tab</b> finishes names, <b>Up arrow</b> repeats, <b>Ctrl+C</b> stops a running command, <b>clear</b> wipes the screen.</li><li><b>Files:</b> <code>ls -la</code> lists everything (dot-files are hidden), <code>cd</code> moves, <code>cat</code> reads, <code>nano</code> edits, <code>rm</code> deletes (no Recycle Bin!).</li><li><b>Search:</b> <code>grep WORD file</code> finds lines. A pipe <code>|</code> feeds one command into the next: <code>strings evidence.bin | grep http</code>.</li><li><b>Hashes:</b> <code>sha256sum file</code> prints a file\'s fingerprint. <code>sha256sum -c list.txt</code> checks files against a list.</li><li><b>Network:</b> <code>ip a</code> (your address), <code>ping</code> (is it up?), <code>nmap -sn 10.0.0.0/24</code> (who\'s on the network), <code>nmap -sV IP</code> (open ports and programs), <code>curl http://IP</code> (read a web page), <code>dig NAME</code> (look up an address).</li><li><b>Packets:</b> <code>tcpdump -r file.pcap -n</code> reads a capture. Add <code>host IP</code> to see one address.</li></ul>
          <p><b>The rule:</b> only scan what you own or have written permission to test. At Mochi Co. that\'s <code>10.0.0.0/24</code>, and it\'s written down in <code>scope.txt</code>. Scanning other people\'s computers can be against the law, even if you mean well.</p>`) : '') +
        (window.PERKS('services') ? sec('services', 'Services (services.msc)', 'the <b>Services</b> icon on any computer\'s desktop, or Start > type <b>services.msc</b>. Task Manager\'s Services tab has <b>Open Services</b> too (unlocked by CompTIA A+).',
          `<p>A <b>service</b> is a program Windows runs in the background, with no window: printing, Windows Update, Defender and more.</p>
          <ul><li><b>Status</b> says if it's running now. <b>Startup type</b> says what happens when the PC starts: <b>Automatic</b> starts it every time, <b>Manual</b> only when something asks, <b>Disabled</b> never (it can't even be started by hand).</li><li>Double-click a service for its <b>Properties</b>: change the Startup type, then <b>Apply</b>. Start, Stop and Restart are on the toolbar and the right-click menu.</li><li>Some services are protected, like Windows Defender. Windows says <b>Access is denied</b> if you try to stop them. That's on purpose.</li><li>A program that keeps coming back after <b>End task</b> usually has a service restarting it. Find the service, or better, uninstall the program in <b>Settings > Apps</b>.</li><li><b>Print queue stuck?</b> In Settings > Bluetooth & devices > Printers, open the printer's queue and cancel only the stuck job. If it just says Deleting, <b>restart the Print Spooler</b> service.</li></ul>`,
          ['Get-Service Spooler', 'Restart-Service Spooler', "Set-Service wuauserv -StartupType Manual"]) : '') +
        (window.PERKS('wifi') ? sec('wifi', 'Wi-Fi Analyzer', 'the <b>Wi-Fi Analyzer</b> icon on DC01\'s desktop (unlocked by CompTIA Network+).',
          `<ul><li><b>Listening from</b> picks which of our access points does the listening. Each one hears the networks near it, so switch to hear another room.</li><li><b>Networks</b> lists every Wi-Fi network heard: signal (dBm: -40 is right next to you, -85 is far away), channel, and security. Click one to see the room where it's loudest.</li><li><b>Channels</b> draws each network as a hill. On 2.4 GHz a network is about 5 channels wide, so only <b>1, 6 and 11</b> don't overlap. 5 GHz channels don't overlap at all.</li><li><b>Access points</b> changes our access points' channels and turns the 5 GHz radio on or off. Scan again to check the status.</li><li><b>Rogue access point:</b> a network that pretends to be ours. Mark it <b>Rogue</b>, find it (it's loudest near where it's plugged in), unplug it and report it. Never attack or jam it.</li></ul>`) : '') +
        (window.PERKS('vuln') ? sec('vuln', 'Vulnerability Scanner', 'the <b>Vulnerability Scanner</b> icon on DC01\'s desktop (unlocked by CompTIA Security+, CySA+ or PenTest+).',
          `<ul><li><b>New scan:</b> type the targets (<code>10.0.0.0/24</code> is the whole office). It refuses anything outside our network.</li><li><b>Credentialed checks</b> let the scanner sign in to DC01 with its own read-only account and read Group Policy and groups. They find far more.</li><li><b>Web app checks</b> (CompTIA PenTest+) read what our web servers show, like open folders.</li><li>Each finding has a <b>CVSS</b> score from 0 to 10. Fix <b>Critical</b> and <b>High</b> first, then plan the rest.</li><li>Fix things in the real tools (Firewall, Group Policy, AD Users and Computers), then <b>scan again</b>. The results show what's fixed since last time.</li><li>Found passwords? Never open or use them. Report them.</li></ul>`) : '') +
        (window.PERKS('hunt') ? sec('hunt', 'Advanced hunting', 'the <b>Advanced hunting</b> icon on DC01\'s desktop, or Mochi Security Center > <b>Hunting</b> (unlocked by Microsoft SC-200).',
          `<p>Advanced hunting asks questions of the security data from every device and mailbox, in <b>KQL</b> (Kusto Query Language).</p>
          <ul><li>Start with a table name (<code>EmailEvents</code>, <code>UrlClickEvents</code>, <code>DeviceProcessEvents</code>, <code>DeviceFileEvents</code>), then add <code>| where</code> lines. Press <b>Shift+Enter</b> to run.</li><li>Click any value and choose <b>Filter on this value</b>. Hunt by <b>SHA256</b>, not by file name, because attackers rename files.</li><li>To act on results, keep the key columns: NetworkMessageId and RecipientEmailAddress for email, DeviceName and SHA256 for files. Tick the rows, then <b>Take actions</b>.</li><li>Alerts only show what was caught. Hunting finds the copy that <b>didn't</b> raise an alert.</li><li>Run the query again to check your work. The <b>Action center</b> lists everything you did.</li></ul>`) : '') +
        (window.PERKS('intel') ? sec('intel', 'Threat Intelligence', 'the <b>Threat Intelligence</b> icon on DC01\'s desktop (unlocked by CompTIA CySA+).',
          `<ul><li><b>Bulletins</b> are threat warnings from the Bakery-ISAC. Indicators are <b>defanged</b> (<code>203.0.113[.]66</code>) so nobody clicks them by accident.</li><li>Press <b>Look up</b> on an indicator, or paste an IP address, domain, URL or SHA-256 hash. Read the <b>Reputation</b>, the <b>Owner</b>, the analyst note and <b>Seen in our network</b>.</li><li><b>Look before you block.</b> Shared lists get things wrong. Services like Microsoft 365 or a real supplier sometimes end up on them, and blocking those breaks the bakery.</li><li>For a Malicious one, press <b>Add indicator</b>. <b>Block execution</b> stops every device with Defender from connecting to it. For files, use <b>Block and remediate</b> with the file's <b>hash</b>, because anyone can rename a file.</li><li>Open <b>Indicators</b> at the end to check your list.</li></ul>`) : '') +
        (TK.GUIDES || []).filter(g => appOn(g.app || g.id)).map(g => sec(g.id, g.title, g.open, g.html, g.ps)).join('') };
    }
    if (page === 'linux') {
      const K = window.KALI, H = (K && K.HELP) || {};
      return { title: 'Linux cheat sheet', path: 'linux', html: `<h1>Linux cheat sheet</h1><p>Every command the Kali Linux VM on DC01 knows. These are real Linux commands, so they work on any Linux computer (and on a Mac, mostly). Click a dark command to put it at the Kali prompt, swap any CAPITAL words, then press Enter. In the terminal, <code>man ls</code> explains a command and <code>help</code> lists them all.</p>` +
        (K ? K.GROUPS.map(([g, list]) => `<h2>${esc(g)}</h2><ul class="wk-lnx">${list.filter(c => H[c]).map(c => `<li><button type="button" class="shc" data-kali="${esc(c)} ">${esc(H[c][0])}</button><span>${esc(H[c][1])}</span></li>`).join('')}</ul>`).join('') : '') +
        `<h2>Linux admin (CompTIA Linux+)</h2>${window.PERKS('linuxadmin') ? '' : '<p class="muted">These need CompTIA Linux+ from Byte Mart. Until then Kali says "command not found".</p>'}<ul>
          <li><code>df -h</code> shows how full each disk is. <code>du -sh /var/log/* | sort -h</code> finds what is using the space.</li>
          <li><code>crontab -l</code> lists your scheduled jobs. <code>sudo crontab -l</code> lists root's. <code>crontab -e</code> edits them in nano.</li>
          <li><code>systemctl status ssh</code> shows if a service is running. <code>sudo systemctl restart ssh</code> loads new settings. <code>journalctl -u ssh</code> shows its log.</li>
          <li><code>ls -l</code> shows who owns a file and its permissions. <code>chmod 600 file</code> makes it private to you.</li>
          <li><code>sudo sshd -t</code> checks the SSH config before you restart. <code>ss -tln</code> shows which ports are listening.</li></ul>` +
        `<h2>Handy tricks</h2><ul><li><b>Tab</b> finishes file names. <b>Up arrow</b> brings back your last command.</li><li><code>|</code> (a pipe) sends one command's output into the next: <code>cat inventory.csv | grep Laptop | wc -l</code> counts the laptops.</li><li><code>&gt;</code> saves output to a file (replacing it). <code>&gt;&gt;</code> adds to the end.</li><li><code>~</code> means your home folder, <code>.</code> is this folder, <code>..</code> is the one above.</li><li><code>sudo</code> runs one command as the boss (root). Only use it when a command says it needs root.</li></ul>` };
    }
    if (page === 'careers') {
      const order = ['Help Desk Intern', 'Help Desk Technician', 'Desktop Support Technician', 'Security Analyst', 'SOC Analyst', 'Systems Administrator', 'Incident Responder', 'Threat Hunter', 'Security Engineer', 'Digital Forensics Analyst', 'Security Architect'];
      for (const c of TK.CHAPTERS) if (!order.includes(c.job)) order.splice(order.indexOf('Security Architect'), 0, c.job);
      const at = S && S.job ? order.indexOf(S.job) : 0;
      return { title: 'IT careers', path: 'careers', html: `<h1>IT careers</h1><p>Every job in this game is a real job. Most people start on the help desk and grow from there, just like you're doing at Mochi Co.</p>
        <ol class="wk-jobs">${order.map((j, i) => { const J = TK.JOBS[j]; const chs = TK.CHAPTERS.filter(c => c.job === j).map(c => c.n); return `<li class="${i < at ? 'past' : i === at ? 'now' : ''}"><h2>${esc(j)}${i === at ? ' <span class="wk-you">You are here</span>' : ''}</h2>
          <p>${esc(J.does)}</p><dl><div><dt>Tools</dt><dd>${esc(J.tools)}</dd></div><div><dt>Certifications</dt><dd>${esc(J.certs)}</dd></div>${chs.length ? `<div><dt>In this game</dt><dd>Chapter ${chs.join(', ')}</dd></div>` : `<div><dt>In this game</dt><dd>${i === order.length - 1 ? 'After the last chapter, plus endless Shift mode' : ''}</dd></div>`}</dl></li>`; }).join('')}</ol>
        <h2>Getting your first IT job</h2><ul><li><b>CompTIA A+</b> is the classic first certification for help desk. <b>Security+</b> is the usual next step into security.</li><li>Build a <b>home lab</b>: Windows Server has a free 180-day evaluation, so you can make your own domain in a virtual machine and practice everything from this game.</li><li>Write down what you've fixed, like your ticket notes here. Interviewers love "tell me about a time you..." stories.</li><li>Help desk is a real career, not just a step. Being kind and clear on the phone is a superpower.</li></ul>` };
    }
    if (page === 'aduc') return { title: 'Using AD Users and Computers', path: 'aduc', html: `<h1>Using Active Directory Users and Computers</h1>
      <p><b>AD Users and Computers</b> (ADUC) is the classic window for managing accounts on Windows Server. It works the same way on a real server.</p>
      <h2>Opening it</h2><ul><li>Click <b>Start</b>, type <b>Active Directory Users and Computers</b>, press Enter.</li><li>Or type <code>dsa.msc</code> in Start search or in PowerShell.</li><li>On a real server it's also in <b>Server Manager &gt; Tools</b>.</li></ul>
      <h2>Finding your way</h2><ul><li>At the top are the <b>menu bar</b> (File, Action, View, Help) and the <b>toolbar</b>. Hover a toolbar button to see what it does.</li><li>The left side is the <b>console tree</b>: the domain (<b>mochi.local</b>) and its folders. Click the little arrow to open a folder. Organizational Units (OUs) are the folders with a little card on them.</li><li>Click a folder to see what's inside on the right. Double-click anything to open its <b>Properties</b>. Click a column title to sort.</li><li>Lost? Click the <b>Find</b> button on the toolbar (or right-click the domain, <b>Find...</b>), type a name, then <b>Find Now</b>. You can right-click the results too.</li><li>A small arrow on an icon means the account is <b>disabled</b>.</li></ul>
      <h2>Right-click is your friend</h2><p>Right-click a user for <b>Reset Password...</b>, <b>Disable Account</b> / <b>Enable Account</b>, <b>Add to a group...</b>, <b>Move...</b> and <b>Properties</b>. Right-click an OU and choose <b>New &gt; User</b> to make someone. Hold Ctrl or Shift to pick more than one thing.</p>
      <h2>Someone changed their name</h2><p>Right-click the user and choose <b>Rename</b> (or press <b>F2</b>). Type the new full name right in the list and press Enter. The <b>Rename User</b> box opens so you can fix the first name, last name, display name and logon names too. Their groups stay the same. The E-mail box doesn't change by itself, so update it on the General tab if needed.</p>
      <h2>Properties tabs</h2><ul><li>The tabs sit in rows. When you click a tab in a top row, that row jumps down next to the page. That's normal on real Windows too!</li><li><b>General</b>: names, description, office, phone, email.</li><li><b>Account</b>: logon names, the <b>Unlock account</b> box, and <b>Account options</b> (scroll the little list) like <b>User must change password at next logon</b> and <b>Account is disabled</b>.</li><li><b>Organization</b>: job title, department, company, manager.</li><li><b>Member Of</b>: the groups. Click <b>Add...</b>, type part of a group name, press <b>Check Names</b> (it gets underlined when it's found), then OK.</li><li>Changes save when you press <b>OK</b> or <b>Apply</b>. Cancel throws them away.</li></ul>
      <h2>Windows on the desktop</h2><ul><li>Drag any edge or corner of a window to resize it.</li><li>Drag a window by its title bar to the left or right edge of the screen to snap it to half the screen, or to the top to fill the screen. Double-click the title bar to maximize.</li></ul>
      <h2>Checking your work</h2><p>After a change, open the object's Properties again (or press F5 to refresh) and look. In PowerShell, use a <code>Get-</code> command.</p>` };
    if (page === 'rules') {
      const w = conWorld();
      const tree = dn => { const kids = A.children(w, dn).containers.filter(c => c.kind === 'ou').sort((a, b) => a.name.localeCompare(b.name)); return kids.length ? `<ul>${kids.map(k => `<li><b>${esc(k.name)}</b> <code>${esc(k.dn)}</code>${tree(k.dn)}</li>`).join('')}</ul>` : ''; };
      return { title: 'Mochi Co. IT rules', path: 'rules', html: `<h1>Mochi Co. IT rules</h1>
        <h2>Logon names</h2><p>First initial + last name, all lowercase. <b>Toffee Crumble</b> is <code>tcrumble</code>, and her UPN is <code>tcrumble@mochi.local</code>.</p>
        <h2>Passwords</h2><p>At least ${A.minLen(CON.mode ? conWorld() : null)} characters (Kiwi may raise this with Group Policy later), with 3 of these 4: uppercase, lowercase, numbers, symbols. It can't contain the logon name. Temporary passwords always get <b>User must change password at next logon</b>. Accounts lock after 5 wrong tries.</p>
        <h2>Groups</h2><ul><li><b>GG-</b> groups are teams (GG-Bakery, GG-ShiftLeads).</li><li><b>FS-</b> groups open shared folders. <b>-Read</b> can look, <b>-RW</b> can change. Give the smallest one that does the job.</li><li><b>App-</b> groups open apps. <b>VPN-Users</b> can work from home.</li><li><b>Domain Admins</b> is only for Administrator and Kiwi.</li></ul>
        <h2>When someone leaves</h2><ol><li>Disable the account (don't delete it: we keep it 30 days).</li><li>Remove every group except Domain Users.</li><li>Set the Description to "Left Mochi Co." and the date.</li><li>Move it to <b>Mochi Co &gt; Disabled Accounts</b>.</li></ol>
        <h2>Lost or stolen laptop</h2><ol><li>Disable the computer account.</li><li>Put LOST and the date in its Description.</li><li>Reset the owner's password with "must change at next logon".</li></ol>
        <h2>Phone and email requests</h2><ul><li>Never reset a password or give out a code for someone you can't see. Hang up and call them back on the number in AD (General tab).</li><li>Reported emails get checked in Mochi Security Center: Mark as Phishing or Clean. Delete every copy of a real phish and block the sender.</li><li>A hacked mailbox: reset the password, delete any forwarding rule the owner didn't make, and check their sign-ins.</li></ul>
        <h2>When something attacks</h2><ol><li>Don't turn the PC off and don't pay. Unplug it from the network (or Isolate it in Security Center).</li><li>Block the attacker's address on the firewall.</li><li>Disable any account the attacker used or made.</li><li>Restore files from last night's backup (Previous Versions).</li><li>Write down what happened, with times. That's the incident report.</li></ol>
        <h2>Around the office</h2><ul><li>Lock your screen when you walk away (Windows key + L).</li><li>No passwords on sticky notes. No mystery USB sticks.</li><li>Doors to the server room stay shut. Visitors get walked to the front.</li><li>Printouts with private info go in the shred bin.</li></ul>
        <h2>Where things live (OUs)</h2><p>Domain: <b>mochi.local</b> (<code>${esc(A.ROOT)}</code>)</p>${w ? tree(A.ROOT) : ''}` };
    }
    return { title: 'Home', path: '', html: `<h1>Mochi IT Wiki</h1><p>Hoo! Everything Kiwi knows, in one place. Open it any time from the desktop or the Start menu.</p>
      ${t ? `<div class="wk-card"><p class="wk-kick">Your current ticket</p><h2>#${t.num}: ${esc(t.title)}</h2><p>From ${esc(t.from)}</p><p><a href="#" data-go="ticket">Open the guide for this ticket \u2192</a></p></div>` : ''}
      <div class="wk-tiles"><a href="#" data-go="guides"><b>Ticket guides</b><span>Step-by-step for every kind of ticket</span></a><a href="#" data-go="aduc"><b>AD Users and Computers</b><span>Find your way around the console</span></a><a href="#" data-go="tools"><b>Tools guide</b><span>Event Viewer, Firewall, Group Policy, Task Manager and more</span></a><a href="#" data-go="cmdlets"><b>PowerShell cheat sheet</b><span>Every command this server knows</span></a>${kaliOn() ? '<a href="#" data-go="linux"><b>Linux cheat sheet</b><span>Every command the Kali VM knows</span></a>' : ''}<a href="#" data-go="rules"><b>Mochi Co. IT rules</b><span>Naming, passwords, leavers, phishing, attacks</span></a><a href="#" data-go="careers"><b>IT careers</b><span>Real jobs and certifications, and where you are</span></a></div>` };
  }

  // ---------------- coins, Byte Mart, certifications and the pop quiz ----------------
  const SH = window.SHOP;
  const owns = id => !!(S && S.inv && S.inv[id]);
  const count = id => (S && S.inv && +S.inv[id]) || 0;
  const hasQA = () => owns('quickassist') || hasCert('aplus'); // CompTIA A+ includes Quick Assist
  const certCount = () => (S && S.certs ? Object.keys(S.certs).length : 0);
  const bonus = () => 1 + 0.1 * certCount(); // every certification: +10% coins and XP
  const labIncome = () => Math.round(SH.ITEMS.filter(i => i.cat === 'lab' && owns(i.id)).reduce((a, i) => a + i.income, 0) * (hasCert('netplus') ? 1.5 : 1)); // Network+: x1.5
  const certPrice = c => (S.retake && S.retake[c.id] ? Math.round(c.price / 2) : c.price);
  const coinIcon = '<i class="coin" aria-hidden="true"></i>';
  const TOFU = { species: 'cat', fur: '#f4efe9', shirt: '#ffd1e1', acc: 'bow' };
  const ACC_NAMES = { party: 'Party hat', shades: 'Shades', wizard: 'Wizard hat', crown: 'Crown' };
  for (const c of SH.CERTS) if (c.bundle) ACC_NAMES[c.bundle.wear[0]] = c.bundle.wear[1];
  const certWears = () => SH.CERTS.filter(c => c.bundle && hasCert(c.id)).map(c => c.bundle.wear);
  // What a certification gives you, as a list (Byte Mart cards, the exam pass screen).
  const sidePotential = (c, got) => Math.round(235 * (1 + 0.1 * (certCount() + (got ? 0 : 1))));
  function bundleHTML(c, got) {
    const b = c.bundle; if (!b) return '';
    const jobs = TK.SIDE.filter(x => x.cert === c.id);
    return `<ul class="bundle">
      <li class="b-tool"><b>Tool:</b> ${esc(b.tool)}</li>
      ${jobs.length ? `<li class="b-jobs"><b>${jobs.length} side job${jobs.length > 1 ? 's' : ''}:</b> ${jobs.map(j => `"${esc(j.title)}"`).join(', ')} <small>(up to ${sidePotential(c, got)} coins each on a perfect first try)</small></li>` : ''}
      <li class="b-perk"><b>Perk:</b> ${esc(b.perk)}</li>
      <li class="b-wear"><span class="bwear" data-wearprev="${esc(b.wear[0])}"></span><b>Wearable:</b> ${esc(b.wear[1])}</li>
      <li class="b-plus"><b>+10% coins and XP</b> on everything, for good.</li></ul>`;
  }
  function fillWearPrev(root) {
    if (!root || !S || !S.player) return;
    root.querySelectorAll('[data-wearprev]').forEach(el => { if (el.firstChild) return; const c = spriteImg(Object.assign({}, S.player.spec, { acc: el.dataset.wearprev }), 'down', 2); el.appendChild(c); });
  }
  const HOWTO = { pager: 'Look for the pink arrow over your head.', duck: 'It\'s on your desk now. Press Check my work on the computer and the duck chimes in.', scooter: 'Zoom zoom! Hold Shift for turbo.',
    predict: 'In PowerShell, start typing and press the Right arrow to take the gray suggestion.', quickassist: 'For a coworker\'s PC ticket, sit at YOUR computer and pick Quick Assist.', tofu: 'Tofu stretches, yawns, and trots over to you.',
    rgb: 'Go look at your desk in the IT room!', kbd: 'Clack clack clack. (Turn sound on in Settings.)', checkpoint: 'On the computer, press Checkpoint on the sticky note.' };
  // New saves start at zero. Saves from before coins existed get back pay for every ticket already done.
  function ecoInit() {
    if (S.coins != null) return;
    const back = Object.values(S.done).reduce((a, d) => a + 40 + 20 * d.stars.filter(Boolean).length, 0);
    Object.assign(S, { coins: back, earned: back, inv: {}, certs: {}, retake: {}, streak: 0, quiz: { tokens: 1, seen: [] }, buff: null, wall: null });
    if (back > 0) S.backpay = back;
  }
  function earn(n, noBonus) {
    n = Math.round(n * (noBonus ? 1 : bonus())); if (n <= 0) return 0;
    S.coins += n; S.earned = (S.earned || 0) + n; save(); hud(); coinPop('+' + n);
    return n;
  }
  function coinPop(txt) {
    const b = $('#coins'); if (!b) return;
    const f = document.createElement('span'); f.className = 'cpop'; f.textContent = txt; b.appendChild(f); setTimeout(() => f.remove(), 1400);
    b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); SFX.coin();
  }
  // What a finished ticket pays: coins for the fix and each star, a 3-star streak bonus, homelab income, certification bonus.
  // Certification perks that show up on the payout.
  function perkLines(r, t, shift, base) {
    const out = [], right = (r.items || []).filter(i => i.finding && i.ok).length;
    if (hasCert('cysa') && right) out.push([`CySA+: ${right} finding${right > 1 ? 's' : ''} right`, 10 * right]);
    if (shift && hasCert('sc200')) out.push(['SC-200: shift pay +50%', Math.round(base * 0.5)]);
    if (t && (t.term || t.cert === 'linuxplus') && hasCert('linuxplus')) out.push(['Linux+: Kali ticket +25%', Math.round(base * 0.25)]);
    return out;
  }
  function payFor(r, shift, t) {
    if (!r.fixed) return null;
    const stars = [r.fixed, r.verified, r.tidy].filter(Boolean).length;
    const lines = [[shift ? 'Shift ticket' : 'Ticket fixed', shift ? 20 : 40], [`${stars} star${stars > 1 ? 's' : ''}`, (shift ? 10 : 20) * stars]];
    const streak = stars === 3 ? (S.streak || 0) + 1 : 0;
    if (streak >= 2) lines.push([`3-star streak ×${streak}`, 10 * Math.min(streak - 1, 5)]);
    const lab = labIncome(); if (lab) lines.push([hasCert('netplus') ? 'Homelab (Network+ \u00d71.5)' : 'Homelab', lab]);
    lines.push(...perkLines(r, t, shift, lines.reduce((a, l) => a + l[1], 0)));
    const base = lines.reduce((a, l) => a + l[1], 0), total = Math.round(base * bonus());
    if (certCount()) lines.push([`Certifications +${certCount() * 10}%`, total - base]);
    return { lines, total, streak };
  }
  const xpWith = xp => Math.round(xp * bonus() * (S.buff === 'latte' ? 2 : 1));
  // Paid when you close the result: XP, coins, a pop quiz question, and the latte is used up.
  function collect(xp, pay) {
    if (!pay) return;
    S.xp += xp; S.streak = pay.streak;
    if (S.buff === 'latte') S.buff = null;
    S.quiz = S.quiz || { tokens: 0, seen: [] }; S.quiz.tokens = Math.min(3, S.quiz.tokens + 1);
    earn(pay.total, true);
  }
  function payHTML(xp, pay) {
    if (!pay) return '';
    return `<div class="pay"><p class="xp">+${xp} XP${S.buff === 'latte' ? ' <small>(matcha latte ×2)</small>' : ''}</p><p class="pcoins">${coinIcon}+${pay.total} coins</p>
      <ul class="payl">${pay.lines.map(([l, n]) => `<li><span>${esc(l)}</span><b>+${n}</b></li>`).join('')}</ul></div>`;
  }
  // Gear that changes the world: scooter, RGB lights, Tofu, the duck on your desk.
  function applyGear() {
    if (!S) return;
    W.boost = owns('scooter'); W.rgb = owns('rgb');
    const tofu = owns('tofu') && S.tofu !== false ? TOFU : null;
    if (tofu && !W.follower) { W.follower = tofu; W.resetFollower(); } else if (!tofu) W.follower = null;
    W.deskExtras('mydesk', owns('duck') ? [{ k: 'duck', x: 3 }] : []);
    W.furnFlag('catbed', 'empty', !!tofu);
    applyWall();
  }
  function applyWall() { document.querySelectorAll('#console .w11-root').forEach(r => { ['sakura', 'night', 'matcha'].forEach(w => r.classList.toggle('wall-' + w, S.wall === w)); }); }
  // On-call pager: where the ticket needs you next.
  function pagerTarget(t, kind) {
    if (!owns('pager')) return null;
    if (!t) return allDone() ? null : { x: 21, y: 4 };
    if (S.phase === 'todo') { if (kind === 'call') return { x: 26, y: 5 }; const n = W.npcs.find(x => x.id === t.npc); return n ? { x: n.x, y: n.y } : null; }
    if (kind === 'walk') return S.walk && S.walk.found.length >= t.spots.length ? { x: 21, y: 4 } : null;
    if (kind === 'call') return { x: 26, y: 5 };
    if (kind === 'pc' && !hasQA()) { const sp = PCS[t.machine].spark; return { x: Math.floor(sp.x), y: Math.ceil(sp.y) }; }
    return { x: 24, y: 5 };
  }
  // Kiwi tells old saves about coins (with back pay) the first time.
  function ecoIntro() {
    if (!S.backpay) return;
    const n = S.backpay; S.backpay = null; S.shopIntro = true; save(true);
    say([{ who: 'Kiwi', text: 'Hoo! Big news, {name}: Mochi Co. now pays bonuses in Mochi Coins!' },
      { who: 'Kiwi', text: `Every ticket pays coins, and every star pays more. Here's back pay for the tickets you've already done: ${n} coins!` },
      { who: 'Kiwi', text: 'Spend them at Byte Mart: the tech vending machine in the break room. Or press the coin counter at the top of the screen.' },
      { who: 'Kiwi', text: 'There\'s real IT gear in there: tools that make the job easier, certification exams, even your own homelab. And my pop quiz board in the office pays coins too. Hoo!' }], () => coinPop('+' + n));
  }
  function shopIntroAfterFirstTicket(after) {
    if (S.shopIntro) return false;
    S.shopIntro = true; save();
    say([{ who: 'Kiwi', text: 'Hoo! See that? Tickets pay Mochi Coins, and every star pays more.' },
      { who: 'Kiwi', text: 'Spend them at Byte Mart, the tech vending machine in the break room (or press the coins at the top). Real IT gear, certification exams, even a homelab!' },
      { who: 'Kiwi', text: 'And my pop quiz board in the office pays coins for right answers. A new question shows up after every ticket.' }], after);
    return true;
  }

  // Kiwi's pop quiz: the whiteboard in the open office. One new question after each ticket (up to 3 waiting).
  function popQuiz() {
    const q = S.quiz || (S.quiz = { tokens: 1, seen: [] });
    if (!q.tokens) return say(['Kiwi\'s pop quiz board. A note says: "New question after your next ticket! ♡ Kiwi"']);
    let pool = SH.TRIVIA.map((x, i) => i).filter(i => !q.seen.includes(i));
    if (!pool.length) { q.seen = []; pool = SH.TRIVIA.map((x, i) => i); }
    const i = pool[Math.floor(Math.random() * pool.length)], it = SH.TRIVIA[i], who = 'Kiwi\'s pop quiz';
    SFX.open();
    say([{ who, text: `${it.q} (${q.tokens} question${q.tokens > 1 ? 's' : ''} waiting)`, choices: shuffled(it.opts.map((o, j) => j), i + 3).map(j => ({ label: it.opts[j], then: () => {
      q.tokens--; q.seen.push(i);
      if (j === 0) { SFX.ok(); const dbl = hasCert('secplus'), n = earn(dbl ? 40 : 20); say([{ who, text: `Correct! +${n} coins${dbl ? ' (Security+ pays double)' : ''}. ${it.why}` }]); }
      else { SFX.bad(); save(); say([{ who, text: `Not quite. It's "${it.opts[0]}". ${it.why}` }]); }
      hud();
    } })) }]);
  }

  // ---------------- Byte Mart: the tech vending machine ----------------
  const CATS = [['gear', 'Gear'], ['supply', 'Supplies'], ['cert', 'Certifications'], ['lab', 'Homelab'], ['style', 'Style']];
  const CAT_BLURB = { gear: 'Tools that make the job easier. Yours forever.', supply: 'Use them up, buy more.', cert: 'Real IT certifications. Pass the mini exam (4 of 5) to earn the badge: each one gives +10% coins and XP. Fail and the voucher is used up, like the real thing (retakes are half price).',
    lab: 'Build a homelab, like real IT pros do at home. Every piece earns coins on every ticket you finish.', style: 'Look cute while you fix things.' };
  function openShop(tab) {
    if (!S || D.open) return;
    SFX.open();
    let cat = tab || S.shopTab || 'gear', confirmId = null;
    const m = modal(`<div class="shop"><div class="shead"><span class="vend" aria-hidden="true"><b>BYTE</b><b>MART</b><i></i><i></i><i></i></span><div class="stitle"><h2>Byte Mart</h2><p class="muted small">The tech vending machine. Real IT gear, paid in Mochi Coins.</p></div>
      <div class="wallet" title="Your Mochi Coins">${coinIcon}<b></b></div><button class="mx" data-close aria-label="Close Byte Mart">✕</button></div>
      <div class="stabs" role="tablist">${CATS.map(([k, l]) => `<button data-cat="${k}">${l}</button>`).join('')}</div><div class="sbody"></div></div>`, 'wide shop-m');
    const body = m.querySelector('.sbody');
    const priceBtn = (it, price, label) => {
      const short = S.coins < price, conf = confirmId === it.id;
      return `<button class="buy${conf ? ' conf' : ''}" data-buy="${it.id}" ${short ? 'disabled' : ''}>${conf ? (label ? `Tap again to pay ${price}` : 'Tap again to buy') : `${label ? esc(label) + ' ' : ''}${coinIcon}${price}`}</button>${short ? `<small class="need">${price - S.coins} more coins</small>` : ''}`;
    };
    const cardOf = (it, side, extra, foot) => `<div class="sitem${owns(it.id) && it.cat !== 'supply' ? ' own' : ''}"><i class="sic">${it.icon}</i><div class="sinfo"><h3>${esc(it.name)}</h3><p>${esc(it.desc || it.about)}</p>${it.real ? `<p class="sreal"><b>Real IT:</b> ${esc(it.real)}</p>` : ''}${extra || ''}</div><div class="sbuy">${side}</div>${foot ? `<div class="sfoot">${foot}</div>` : ''}</div>`;
    function sideFor(it) {
      if (it.cat === 'supply') {
        const n = count(it.id);
        const use = it.id === 'snack' ? `<button data-use="snack" ${n ? '' : 'disabled'}>Eat one</button>` : it.id === 'latte' ? `<button data-use="latte" ${n && S.buff !== 'latte' ? '' : 'disabled'}>${S.buff === 'latte' ? 'Latte active ♡' : 'Drink one'}</button>` : '';
        return priceBtn(it, it.price) + `<small class="have">You have ${n}</small>${use}`;
      }
      if (it.id === 'quickassist' && hasCert('aplus') && !owns(it.id)) return '<span class="owned">Included with A+ ✓</span>';
      if (!owns(it.id)) return priceBtn(it, it.price);
      if (it.acc) return S.player.spec.acc === it.acc ? '<button data-wear="">Wearing ✓</button>' : `<button class="pri" data-wear="${it.acc}">Wear it</button>`;
      if (it.wall) return S.wall === it.wall ? '<button data-wall="">In use ✓</button>' : `<button class="pri" data-wall="${it.wall}">Use it</button>`;
      if (it.id === 'tofu') return `<button data-tofu="1">${S.tofu === false ? 'Wake Tofu up' : 'Let Tofu nap'}</button>`;
      return '<span class="owned">Owned ✓</span>';
    }
    function render() {
      S.shopTab = cat;
      m.querySelector('.wallet b').textContent = S.coins;
      m.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', b.dataset.cat === cat));
      let html = `<p class="sblurb">${esc(CAT_BLURB[cat])}</p>`;
      if (cat === 'cert') {
        html += `<div class="sgrid">${SH.CERTS.map(c => {
          const got = S.certs[c.id], price = certPrice(c), wear = c.bundle && c.bundle.wear[0];
          const side = got ? `<span class="owned">Certified ✓</span><small class="have">${got.score} of 5</small>${wear ? (S.player.spec.acc === wear ? '<button data-wear="">Wearing ✓</button>' : `<button class="pri" data-wear="${wear}">Wear it</button>`) : ''}` : priceBtn(c, price, S.retake[c.id] ? 'Retake' : 'Take the exam');
          return cardOf(Object.assign({}, c, { cat: 'cert', desc: c.about }), side, `<p class="sfor"><b>Jobs:</b> ${esc(c.job)}</p>`, `<p class="sfor"><b>${got ? 'You got' : 'What you get'}:</b></p>${bundleHTML(c, !!got)}`);
        }).join('')}</div>`;
      } else {
        if (cat === 'lab') {
          const labs = SH.ITEMS.filter(i => i.cat === 'lab');
          html += `<div class="lab"><div class="labshelf">${labs.map(i => `<figure class="${owns(i.id) ? 'on' : ''}">${i.icon}<span class="led"></span><figcaption>${esc(i.name)}</figcaption></figure>`).join('')}</div>
            <p>${labIncome() ? `Your homelab earns <b>+${labIncome()} coins</b> on every ticket you finish.` : 'Your homelab shelf is empty. Every piece you add earns coins on every ticket.'}</p></div>`;
        }
        html += `<div class="sgrid">${SH.ITEMS.filter(i => i.cat === cat).map(it => cardOf(it, sideFor(it), it.income ? `<p class="sfor"><b>Earns:</b> +${it.income} coins per ticket</p>` : '')).join('')}</div>`;
      }
      body.innerHTML = html;
      fillWearPrev(body);
    }
    m.addEventListener('click', e => {
      const c = e.target.closest('[data-cat]'); if (c) { cat = c.dataset.cat; confirmId = null; SFX.blip(); render(); return; }
      const b = e.target.closest('[data-buy]');
      if (b) {
        const it = SH.byId(b.dataset.buy), cert = SH.CERTS.includes(it), price = cert ? certPrice(it) : it.price;
        if (S.coins < price) return;
        if (price >= 200 && confirmId !== it.id) { confirmId = it.id; SFX.blip(); render(); return; }
        confirmId = null;
        if (cert) { m.close(); return certExam(it); }
        S.coins -= price;
        S.inv[it.id] = it.cat === 'supply' ? count(it.id) + 1 : true;
        if (it.acc) { S.player.spec.acc = it.acc; if (W.player) W.player.spec = S.player.spec; }
        if (it.wall) S.wall = it.wall;
        save(true); hud(); applyGear(); SFX.coin();
        toast(`${it.name}: yours! ♡ ${HOWTO[it.id] || ''}`);
        render(); return;
      }
      const u = e.target.closest('[data-use]');
      if (u) {
        const id = u.dataset.use; if (!count(id)) return;
        S.inv[id]--;
        if (id === 'snack') { S.xp += 30; toast('Crunch! +30 XP'); }
        if (id === 'latte') { S.buff = 'latte'; toast('Matcha latte: double XP on your next ticket!'); }
        SFX.ok(); save(true); hud(); render(); return;
      }
      const wr = e.target.closest('[data-wear]');
      if (wr) { if (wr.dataset.wear) S.player.spec.acc = wr.dataset.wear; else delete S.player.spec.acc; if (W.player) W.player.spec = S.player.spec; SFX.ok(); save(true); render(); return; }
      const wl = e.target.closest('[data-wall]'); if (wl) { S.wall = wl.dataset.wall || null; applyWall(); SFX.ok(); save(true); render(); return; }
      if (e.target.closest('[data-tofu]')) { S.tofu = S.tofu === false; applyGear(); SFX.ok(); save(true); render(); }
    });
    render();
  }

  // A certification exam: 5 random questions from the pool, one at a time, with the explanation after each.
  function certExam(c) {
    const price = certPrice(c); if (S.coins < price) return;
    S.coins -= price; S.retake[c.id] = true; save(true); hud(); SFX.coin();
    const pick = c.qs.map((q, i) => i).sort(() => Math.random() - 0.5).slice(0, 5);
    let k = 0, score = 0;
    const m = modal(`<div class="exam"><div class="ehead"><i class="eic">${c.icon}</i><div><p class="kick">Certification exam</p><h2>${esc(c.name)}</h2></div></div>
      <div class="edots">${pick.map(() => '<i></i>').join('')}</div><div class="ebody"></div></div>`, 'wide exam-m', () => hud());
    const body = m.querySelector('.ebody'), dots = m.querySelectorAll('.edots i');
    const show = () => {
      const q = c.qs[pick[k]], order = q.opts.map((o, j) => j).sort(() => Math.random() - 0.5);
      body.innerHTML = `<p class="eq">Question ${k + 1} of 5 · pass with 4</p><h3>${esc(q.q)}</h3><div class="eopts">${order.map(j => `<button data-ea="${j}">${esc(q.opts[j])}</button>`).join('')}</div><div class="ewhy" hidden></div>`;
      dots.forEach((d, i) => d.classList.toggle('now', i === k));
      const f = body.querySelector('button'); if (f) f.focus();
    };
    const finish = () => {
      const pass = score >= 4;
      let refund = 0;
      if (pass) {
        S.certs[c.id] = { at: Date.now(), score }; delete S.retake[c.id]; SFX.win();
        if (c.id === 'aplus' && owns('quickassist') && !S.qaRefund) { S.qaRefund = true; refund = SH.byId('quickassist').price; S.coins += refund; S.earned = (S.earned || 0) + refund; }
      } else SFX.bad();
      save(true); hud(); applyGear();
      body.innerHTML = pass ? `<div class="certok"><div class="certcard"><i>${c.icon}</i><p class="kick">Certificate of achievement</p><h3>${esc(S.player.name)}</h3><p>has passed</p><h2>${esc(c.name)}</h2><p class="muted small">Mochi Co. practice exam · ${score} of 5 · ${esc(TK.today())}</p></div>
          <p><b>You unlocked all of this</b> (you have ${certCount()} cert${certCount() > 1 ? 's' : ''}: +${certCount() * 10}% coins and XP):</p>${bundleHTML(c, true)}
          ${refund ? `<p class="refund">${coinIcon}<span><b>+${refund} coins back:</b> A+ includes Quick Assist, so Byte Mart refunded the one you bought.</span></p>` : ''}
          ${TK.SIDE.some(x => x.cert === c.id) ? `<p class="muted small">Coworkers with a job for you now have a <b>briefcase</b> over their head. Or start one from the menu (Esc) > Tickets.</p>` : ''}
          <p class="muted small">The real ${esc(c.name)} exam is longer and harder, with more topics. This was a taste! The wiki's IT careers page says which jobs ask for it.</p>
          <div class="row end">${c.bundle ? `<button data-wearnow="${c.bundle.wear[0]}">Wear the ${esc(c.bundle.wear[1].toLowerCase())}</button>` : ''}<button class="pri" data-close autofocus>Hoo! ♡</button></div></div>`
        : `<div class="certno"><h3>${score} of 5. ${score === 3 ? 'So close!' : score ? 'Not this time.' : 'Time to hit the books!'}</h3><p>You need 4 to pass. The voucher is used up (like a real exam), but a retake is <b>half price</b>: ${coinIcon}${certPrice(c)}.</p>
          <p class="muted small">Read the explanations again, and look things up in the IT Wiki. The real exams reward understanding, not memorizing.</p>
          <div class="row end"><button class="pri" data-close autofocus>OK</button></div></div>`;
      if (pass) { confetti(m); fillWearPrev(body); }
    };
    m.addEventListener('click', e => {
      const wn = e.target.closest('[data-wearnow]');
      if (wn) { S.player.spec.acc = wn.dataset.wearnow; if (W.player) W.player.spec = S.player.spec; save(true); SFX.ok(); wn.textContent = 'Wearing it ✓'; wn.disabled = true; return; }
      const a = e.target.closest('[data-ea]');
      if (a && !body.querySelector('.ewhy:not([hidden])')) {
        const q = c.qs[pick[k]], j = +a.dataset.ea, ok = j === 0;
        if (ok) score++;
        body.querySelectorAll('[data-ea]').forEach(b => { b.disabled = true; if (+b.dataset.ea === 0) b.classList.add('right'); });
        if (!ok) a.classList.add('wrong');
        dots[k].classList.add(ok ? 'ok' : 'no'); ok ? SFX.ok() : SFX.bad();
        const w = body.querySelector('.ewhy'); w.hidden = false;
        w.innerHTML = `<p><b>${ok ? 'Correct!' : 'Not quite.'}</b> ${esc(q.why)}</p><div class="row end"><button class="pri" data-enext>${k < 4 ? 'Next question →' : 'See my score'}</button></div>`;
        w.querySelector('button').focus();
        return;
      }
      if (e.target.closest('[data-enext]')) { k++; if (k < 5) show(); else finish(); }
    });
    show();
  }

  // Quick Assist: connect to a coworker's PC from your own desk.
  function quickAssist(t) {
    const who = npcName(t.npc), code = String(100000 + Math.floor(Math.random() * 900000)).replace(/^(\d{3})/, '$1 ');
    const m = modal(`<div class="qa"><div class="qa-h"><i>${SH.ICON.quickassist}</i><div><p class="kick">Quick Assist</p><h2>Help someone</h2></div></div>
      <p class="qa-code">Security code <b>${code}</b></p>
      <ol class="qa-steps"><li>You send the code to ${esc(who)} in a Teams chat.</li><li>${esc(who)} opens Quick Assist and types it in.</li><li>${esc(who)} chooses <b>Allow</b> to share the screen.</li><li>Connected to <b>${esc(t.machine)}</b>!</li></ol>
      <p class="muted small">Real Quick Assist works like this: the person you help types your code and presses Allow. Scammers use it too, so never type in a code from someone who called <i>you</i>.</p></div>`, 'qa-m');
    const steps = m.querySelectorAll('.qa-steps li');
    steps.forEach((li, i) => setTimeout(() => { li.classList.add('on'); SFX.blip(); }, 350 + i * 650));
    setTimeout(() => { if (!m.isConnected) return; m.close(); openConsole({ mode: 'ticket', t, machine: t.machine }); toast(`Quick Assist: connected to ${t.machine}`); }, 350 + steps.length * 650 + 300);
  }

  // PSReadLine-style prediction: finish the line from your history and the ticket guides.
  function predictFor(v) {
    if (!owns('predict') || !v || v.length < 2) return '';
    const lv = v.toLowerCase(), seen = new Set();
    // your history first, then this ticket's guide, every other guide, the help examples, and plain command names
    const cmds = Object.values(window.PS.CMDS);
    const pool = CON.hist.slice().reverse().concat(CON.t ? CON.t.lesson.ps.concat(CON.t.lesson.check) : [], TK.LIST.flatMap(t => t.lesson.ps),
      ['Get-ADUser -Filter *', 'Get-ADUser -Filter * -Properties *', 'Get-ADComputer -Filter *', 'Get-ADGroup -Filter *', 'Search-ADAccount -LockedOut -UsersOnly'],
      cmds.flatMap(c => c.ex || []), cmds.map(c => c.name));
    for (const c of pool) { if (seen.has(c)) continue; seen.add(c); if (c.length > v.length && c.toLowerCase().startsWith(lv) && isCode(c)) return c.slice(v.length); }
    return '';
  }
  function clack() { if (!owns('kbd') || !S.sound) return; beep(1500 + Math.random() * 400, 0.012, 'square', 0.012); beep(110 + Math.random() * 30, 0.03, 'triangle', 0.06); }

  // ---------------- menu ----------------
  const STICKER = {
    cupcake: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M19 34h26l-4 16H23z" fill="#f2b07a" stroke="#4a3352" stroke-width="2.5"/><path d="M17 34c0-9 7-15 15-15s15 6 15 15z" fill="#ffb3cf" stroke="#4a3352" stroke-width="2.5"/><circle cx="32" cy="16" r="3.5" fill="#ff5f8f" stroke="#4a3352" stroke-width="2"/></svg>',
    ribbon: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M32 30L14 20v20zM32 30l18-10v20z" fill="#b8a4ff" stroke="#4a3352" stroke-width="2.5"/><path d="M28 34l-6 16 6-3 4 4V34zM36 34l6 16-6-3-4 4V34z" fill="#d9caff" stroke="#4a3352" stroke-width="2.5"/><circle cx="32" cy="30" r="5" fill="#ff8fb7" stroke="#4a3352" stroke-width="2.5"/></svg>',
    broom: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M42 12L30 34" stroke="#b48a6a" stroke-width="5" stroke-linecap="round"/><path d="M24 32l12 6-6 14-14-8z" fill="#ffd77a" stroke="#4a3352" stroke-width="2.5"/><circle cx="46" cy="44" r="3" fill="#86dcb8"/><circle cx="18" cy="20" r="2" fill="#8fc9ff"/></svg>',
    laptop: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><rect x="16" y="18" width="32" height="21" rx="3" fill="#c9f1ff" stroke="#4a3352" stroke-width="2.5"/><path d="M11 44h42l-4 5H15z" fill="#d9caff" stroke="#4a3352" stroke-width="2.5"/><path d="M28 27c0-3 4-3 4 0 0-3 4-3 4 0 0 3-4 6-4 6s-4-3-4-6z" fill="#ff8fb7"/></svg>',
    wrench: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M44 14a10 10 0 0 0-12 13L16 43a4 4 0 0 0 6 6l16-16a10 10 0 0 0 13-12l-6 6-6-2-2-6z" fill="#b8c9e8" stroke="#4a3352" stroke-width="2.5" stroke-linejoin="round"/><circle cx="20" cy="45" r="2" fill="#4a3352"/><path d="M46 44c0-3 4-3 4 0 0-3 4-3 4 0 0 3-4 6-4 6s-4-3-4-6z" fill="#ff8fb7"/></svg>',
    fish: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M14 32c6-10 20-12 30-4l8-7v22l-8-7c-10 8-24 6-30-4z" fill="#8fc9ff" stroke="#4a3352" stroke-width="2.5" stroke-linejoin="round"/><circle cx="23" cy="30" r="2.2" fill="#4a3352"/><path d="M30 12v8M30 20q-5 0-5 5" stroke="#4a3352" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M28 36q3 2 6 0" stroke="#4a3352" stroke-width="2" fill="none"/></svg>',
    moon: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#4a3f6b" stroke="#4a3352" stroke-width="3"/><path d="M38 14a18 18 0 1 0 12 30A15 15 0 0 1 38 14z" fill="#ffe7a3" stroke="#4a3352" stroke-width="2.5" stroke-linejoin="round"/><circle cx="31" cy="34" r="1.8" fill="#4a3352"/><path d="M33 40q3 2 5-1" stroke="#4a3352" stroke-width="2" fill="none"/><circle cx="48" cy="20" r="1.8" fill="#fff"/><circle cx="18" cy="18" r="1.4" fill="#fff"/><circle cx="50" cy="32" r="1.2" fill="#fff"/></svg>',
    scroll: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M20 16h24v30a4 4 0 0 1-4 4H18a4 4 0 0 0 4-4V18a2 2 0 0 0-2-2z" fill="#ffe9c7" stroke="#4a3352" stroke-width="2.5" stroke-linejoin="round"/><path d="M14 46h8" stroke="#4a3352" stroke-width="2.5" stroke-linecap="round"/><path d="M27 24h12M27 30h12M27 36h8" stroke="#c9a7d9" stroke-width="2.5" stroke-linecap="round"/><circle cx="40" cy="42" r="4" fill="#ff8fb7" stroke="#4a3352" stroke-width="2"/></svg>',
    shield: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M32 12l16 6v12c0 11-7 18-16 22-9-4-16-11-16-22V18z" fill="#86dcb8" stroke="#4a3352" stroke-width="2.5" stroke-linejoin="round"/><path d="M25 31l5 5 9-10" stroke="#4a3352" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    penguin: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#c9f1ff" stroke="#4a3352" stroke-width="3"/><ellipse cx="32" cy="36" rx="14" ry="17" fill="#3d3a52" stroke="#4a3352" stroke-width="2.5"/><ellipse cx="32" cy="39" rx="9" ry="12" fill="#fff"/><circle cx="27.5" cy="29" r="2" fill="#4a3352"/><circle cx="36.5" cy="29" r="2" fill="#4a3352"/><path d="M29 33l3 3 3-3z" fill="#ffb02e" stroke="#4a3352" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 52h6M34 52h6" stroke="#ffb02e" stroke-width="3.5" stroke-linecap="round"/><circle cx="24" cy="36" r="2" fill="#ff8fb7"/><circle cx="40" cy="36" r="2" fill="#ff8fb7"/><path d="M14 14l4 2M50 14l-4 2M32 8v4" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></svg>',
    radar: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><circle cx="32" cy="32" r="20" fill="#2b3f73" stroke="#4a3352" stroke-width="2.5"/><circle cx="32" cy="32" r="13" fill="none" stroke="#5ad1ff" stroke-width="1.6" opacity=".7"/><circle cx="32" cy="32" r="6" fill="none" stroke="#5ad1ff" stroke-width="1.6" opacity=".7"/><path d="M32 32L46 18A20 20 0 0 1 52 32z" fill="#86dcb8" opacity=".85"/><path d="M32 32L46 18" stroke="#86dcb8" stroke-width="2.5" stroke-linecap="round"/><circle cx="42" cy="26" r="2.6" fill="#ff8fb7" stroke="#4a3352" stroke-width="1.2"/><circle cx="24" cy="38" r="2" fill="#ffd77a"/></svg>',
    magnifier: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M38 38l12 12" stroke="#b48a6a" stroke-width="7" stroke-linecap="round"/><path d="M38 38l12 12" stroke="#4a3352" stroke-width="2" stroke-linecap="round" opacity=".35"/><circle cx="28" cy="28" r="13" fill="#c9f1ff" stroke="#4a3352" stroke-width="3"/><path d="M21 26a8 8 0 0 1 6-6" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/><circle cx="26" cy="31" r="2.2" fill="#f2b07a" stroke="#4a3352" stroke-width="1.2"/><circle cx="31" cy="27" r="1.6" fill="#f2b07a" stroke="#4a3352" stroke-width="1.2"/><circle cx="31" cy="33" r="1.2" fill="#f2b07a"/></svg>',
    hero: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M32 12l5.6 12 13 1.4-9.8 8.8 2.8 12.8L32 40.4 20.4 47l2.8-12.8-9.8-8.8 13-1.4z" fill="#ffd77a" stroke="#4a3352" stroke-width="2.5" stroke-linejoin="round"/><circle cx="27" cy="31" r="1.8" fill="#4a3352"/><circle cx="37" cy="31" r="1.8" fill="#4a3352"/><path d="M29 36q3 2.5 6 0" stroke="#4a3352" stroke-width="2" fill="none"/></svg>',
  };
  Object.assign(STICKER, TK.STICKER_ART || {}); // stickers drawn by chapter files (js/ch/*.js)
  const sideList = () => { const order = SH.CERTS.map(c => c.id); return TK.SIDE.slice().sort((a, b) => order.indexOf(a.cert) - order.indexOf(b.cert) || a.num - b.num); };
  function sideListHTML() {
    const list = sideList(), nd = list.filter(t => sideDone(t.id)).length;
    return `<h3 class="chh">Side jobs <small>${nd} of ${list.length} done \u00b7 certifications from Byte Mart unlock them</small></h3><ul class="tlist sidel">${list.map(t => {
      const c = SH.CERTS.find(x => x.id === t.cert), got = hasCert(t.cert), d = sideDone(t.id);
      const st = !got ? `<span class="later">Needs ${esc(c ? c.short + ' (' + certPrice(c) + ' coins)' : t.cert)}</span><button data-shopcert="1">Byte Mart</button>`
        : d ? `<span class="st">${d.stars.map(s => `<i class="${s ? 'got' : ''}">\u2605</i>`).join('')}</span><button data-side="${t.id}">Replay</button>`
          : `<span class="now">New!</span><button class="pri" data-side="${t.id}">Start</button>`;
      const sub = `${esc(npcName(t.npc))}${t.kind === 'pc' ? ` \u00b7 at ${esc(t.machine)}` : ''} \u00b7 ${d ? 'replays pay a little' : `up to ${sidePotential(c || {}, got)} coins`}`;
      return `<li class="${d ? 'done' : ''}${got ? '' : ' locked'}"><b>#${t.num}</b><i class="cbadge" style="--cc:${c ? c.color : '#999'}" title="${esc(c ? c.name : '')}">${esc(c ? c.short : '?')}</i><span class="tt">${esc(t.title)}<small>${sub}</small></span>${st}</li>`;
    }).join('')}</ul>`;
  }
  function openMenu(tab) {
    if (!S || D.open) return;
    SFX.open();
    const m = modal(`<div class="menu"><div class="mtabs" role="tablist">${['Tickets', 'Stickers', 'Help', 'Settings'].map((t, i) => `<button data-mt="${i}" class="${i === (tab || 0) ? 'on' : ''}">${t}</button>`).join('')}<button class="mshop" data-shopbtn="1">${coinIcon}Byte Mart</button><button class="mx" data-close aria-label="Close menu">\u2715</button></div><div class="mbody"></div></div>`, 'wide');
    const body = m.querySelector('.mbody');
    const show = i => {
      m.querySelectorAll('[data-mt]').forEach(b => b.classList.toggle('on', +b.dataset.mt === i));
      if (i === 0) body.innerHTML = `<div class="shiftbox"><div><h3>Shift mode</h3><p class="muted">Random tickets you've already done, on a fresh server, back to back. +30 XP and 20 coins each, plus more per star.${S.shifts ? ` Shift tickets done: <b>${S.shifts}</b>.` : ''}</p></div><button class="pri" data-shift="1" ${shiftPool().length >= 3 ? '' : 'disabled title="Finish 3 computer tickets first"'}>Start a shift</button></div>
        <p class="muted">You are a <b>${esc(jobNow())}</b>. Finished tickets can be replayed for practice (no XP, but you can earn missing stars).</p>` + sideListHTML() + TK.CHAPTERS.map(c => `<h3 class="chh">Chapter ${c.n}: ${esc(c.name)} <small>${esc(c.job)}</small></h3><ul class="tlist">${TK.LIST.filter(t => t.ch === c.n).map(t => {
        const d = S.done[t.id], i2 = TK.LIST.indexOf(t), k = kindOf(t);
        const gb = d || (i2 === S.ti && S.phase === 'active') ? `<button data-guide="${i2}">Guide</button>` : '';
        const st = d ? `<span class="st">${d.stars.map(s => `<i class="${s ? 'got' : ''}">\u2605</i>`).join('')}</span>${gb}${k === 'dc' || k === 'pc' ? `<button data-replay="${i2}">Replay</button>` : ''}` : i2 === S.ti ? `<span class="now">${S.phase === 'active' ? 'In progress' : 'Up next'}</span>${gb}` : '<span class="later">Coming up</span>';
        return `<li class="${d ? 'done' : ''}"><b>#${t.num}</b><span class="tt">${d || i2 === S.ti ? esc(t.title) : '???'}</span>${st}</li>`;
      }).join('')}</ul>`).join('');
      if (i === 1) {
        const got = TK.CHAPTERS.map(c => TK.LIST.filter(t => t.ch === c.n).every(t => S.done[t.id]));
        const total = Object.values(S.done).reduce((a, d) => a + d.stars.filter(Boolean).length, 0);
        body.innerHTML = `<p class="muted">Finish a chapter to earn its sticker. Stars collected: <b>${total}</b> of ${TK.LIST.length * 3}.</p><div class="stickers">${TK.CHAPTERS.map((c, k) => `<figure class="${got[k] ? 'got' : ''}">${STICKER[c.sticker]}<figcaption>${esc(c.name)}</figcaption></figure>`).join('')}<figure class="${S.final ? 'got' : ''}">${STICKER.hero}<figcaption>Mochi Co. Legend</figcaption></figure></div>
          <h3 class="chh">Certifications <small>${certCount() ? `+${certCount() * 10}% coins and XP` : 'take the exams at Byte Mart'}</small></h3>
          <div class="stickers certs">${SH.CERTS.map(c => `<figure class="${S.certs[c.id] ? 'got' : ''}">${c.icon}<figcaption>${esc(c.name)}</figcaption></figure>`).join('')}</div>
          <p class="muted">Coins earned so far: <b>${S.earned || 0}</b> · Pop quiz questions answered: <b>${(S.quiz && S.quiz.seen.length) || 0}</b></p>`;
      }
      if (i === 2) body.innerHTML = `<div class="help"><h3>Controls</h3><ul><li><b>Walk:</b> arrow keys or WASD${isTouch ? ' (or the pad)' : ''}. Hold Shift to scurry.</li><li><b>Talk / use:</b> Space, Enter or Z${isTouch ? ' (or A)' : ''}.</li><li><b>Ticket guide:</b> L, or the Guide button at the top.</li><li><b>Menu:</b> Esc or M.</li><li><b>On the computer:</b> it works like Windows 11. Open apps from the desktop, taskbar or Start. The IT Wiki has every guide.</li><li><b>PowerShell:</b> Tab completes names, Up arrow repeats, Ctrl+C cancels a question.</li><li><b>Kali Linux</b> (from chapter 10, or with Linux+): the same keys, plus Ctrl+C stops a running command and Ctrl+L clears the screen.</li></ul>
        <h3>How a ticket works</h3><ol><li>Talk to a coworker with a <b>!</b> to get their ticket. Some tickets come in on the <b>phone</b> by your desk (it jiggles), and some are a walk around the office.</li><li>Read Kiwi's mini lesson.</li><li>Fix it at the right computer: yours (the pink one in the IT room) for the server, or the coworker's own PC (it sparkles). The IT Wiki opens beside the right app.</li><li>Click the little name chips on the sticky note to paste names, or <b>Paste in PowerShell</b> in the wiki, so you don't have to type everything.</li><li>Press <b>Check my work</b> to look at everything at once, then <b>Resolve ticket</b>. Answer any "what did you find?" questions. The note writes itself.</li><li>Earn stars for fixing it, checking your work, and not touching anything else.</li></ol>
        <h3>Your career</h3><p>You start as a Help Desk Intern. Each chapter is a real IT or cyber security job: Desktop Support, Security Analyst, SOC Analyst, Systems Administrator, Incident Responder, Threat Hunter, Security Engineer and Digital Forensics Analyst. The wiki's <b>IT careers</b> page lists the real certifications for each one.</p>
        <h3>Mochi Coins and Byte Mart</h3><p>Tickets pay coins: more for every star, a bonus for 3-star streaks, and sometimes a tip. Kiwi's pop quiz board in the office (look for the <b>?</b>) pays coins for right answers. Spend them at <b>Byte Mart</b>, the vending machine in the break room, or press the coin counter at the top: helpful gear, VM checkpoints, real certification exams (+10% coins and XP each), a homelab that earns coins on every ticket, and cute stuff.</p>
        <h3>Shift mode</h3><p>After a few tickets, press <b>Start a shift</b> in the Tickets tab for endless random tickets on a fresh server.</p>
        <h3>Certifications are big upgrades</h3><p>Every certification from Byte Mart comes with a bundle: a <b>tool</b> on the computers (A+ the Services console, Network+ the Wi-Fi Analyzer, Security+ the Vulnerability Scanner, SC-200 Advanced hunting, CySA+ Threat Intelligence, PenTest+ web checks, Linux+ the Kali VM right away), <b>side jobs</b> that pay well the first time, a <b>perk</b> (like double pop quiz coins or free VM checkpoints), a <b>wearable</b>, and +10% coins and XP. Byte Mart's Certifications tab lists everything each one gives. Coworkers with a side job for you show a <b>briefcase</b>.</p>
        <h3>Is this a real server?</h3><p>No: DC01 is a pretend Active Directory that runs in your browser, so it's free and needs nothing installed. It copies how the real ActiveDirectory PowerShell module and AD Users &amp; Computers behave, including their real error messages. When you want the real thing, Windows Server 2025 has a free 180-day evaluation you can run in Hyper-V.</p>
        <h3>Free forever</h3><p>No accounts, no paywall. Your progress is saved in this browser only.</p></div>`;
      if (i === 3) body.innerHTML = `<div class="settings"><label class="ck big"><input type="checkbox" id="set-sound" ${S.sound ? 'checked' : ''}><span>Sound effects</span></label>
        <p class="muted">Playing as <b>${esc(S.player.name)}</b> \u00b7 ${S.xp} XP</p>
        <p><button data-look="1">Change my look</button></p>
        <div class="movebox"><h3>Play on another browser or PC</h3><p>Your progress lives in this browser. To keep playing somewhere else, copy your save code here and load it there.</p>
        <div class="row"><button class="pri" data-xp="out">Get my save code</button><button data-xp="in">Load progress</button></div></div>
        <div class="danger"><h3>Start over</h3><p>Deletes your save in this browser: tickets, stars and XP.</p><button data-reset="1">Erase my progress</button></div></div>`;
    };
    m.addEventListener('click', e => {
      const t = e.target.closest('[data-mt]'); if (t) { SFX.blip(); show(+t.dataset.mt); return; }
      const gd = e.target.closest('[data-guide]'); if (gd) { m.close(); showLesson(TK.LIST[+gd.dataset.guide]); return; }
      if (e.target.closest('[data-look]')) { m.close(); creator(true); return; }
      if (e.target.closest('[data-shopbtn]')) { m.close(); openShop(); return; }
      if (e.target.closest('[data-shift]')) { if (S.phase === 'active' && CON.open) return; m.close(); startShift(); return; }
      if (e.target.closest('[data-shopcert]')) { m.close(); openShop('cert'); return; }
      const sj = e.target.closest('[data-side]'); if (sj) { if (S.phase === 'active' && CON.open) return; m.close(); startSide(sj.dataset.side); return; }
      const xp = e.target.closest('[data-xp]'); if (xp) { m.close(); if (xp.dataset.xp === 'out') exportDialog(); else importDialog(); return; }
      const r = e.target.closest('[data-replay]');
      if (r) { const i = +r.dataset.replay; m.close(); openConsole({ mode: 'practice', t: TK.LIST[i], practice: { i, world: TK.worldFor(i), start: Date.now() } }); SFX.open(); return; }
      const z = e.target.closest('[data-reset]');
      if (z) {
        if (z.dataset.reset === '1') { z.outerHTML = '<p><b>Are you sure?</b> This can\'t be undone.</p><button data-reset="2" class="dangerbtn">Yes, erase everything</button>'; return; }
        try { localStorage.removeItem(KEY); } catch (e2) { }
        location.reload();
      }
    });
    m.addEventListener('change', e => { if (e.target.id === 'set-sound') { S.sound = e.target.checked; save(); SFX.ok(); } });
    show(tab || 0);
  }

  // ---------------- move progress to another browser or PC ----------------
  // A save code is the save, squeezed (deflate) and written in URL-safe base64. Nothing is uploaded anywhere.
  const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)); };
  const squash = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  async function saveCode() {
    save(true);
    // The pretend server is rebuilt on the other side, so the code stays short.
    const raw = new TextEncoder().encode(JSON.stringify(Object.assign({}, S, { world: null, sandbox: null })));
    return window.CompressionStream ? 'MOCHI2.' + b64u(await squash(raw, new CompressionStream('deflate-raw'))) : 'MOCHI1.' + b64u(raw);
  }
  async function readCode(code) {
    const m = /^MOCHI([12])\.([A-Za-z0-9_-]+)$/.exec(String(code || '').replace(/\s+/g, ''));
    if (!m) throw new Error('That doesn\'t look like a Mochi Help Desk save code. It should start with MOCHI.');
    let bytes;
    try { bytes = unb64u(m[2]); if (m[1] === '2') bytes = await squash(bytes, new DecompressionStream('deflate-raw')); }
    catch (e) { throw new Error('That save code is cut off or has a typo. Copy the whole thing again.'); }
    let s; try { s = JSON.parse(new TextDecoder().decode(bytes)); } catch (e) { s = null; }
    if (!s || s.v !== 1 || !s.player || !s.player.spec || typeof s.ti !== 'number' || !s.done) throw new Error('That save code is broken.');
    s.sandbox = null;
    if (s.phase === 'active' && TK.LIST[s.ti]) { s.world = TK.worldFor(s.ti); s.start = Date.now(); } else s.world = null;
    return s;
  }
  function copyText(txt) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(txt);
    const ta = document.createElement('textarea'); ta.value = txt; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok ? Promise.resolve() : Promise.reject();
  }
  async function exportDialog() {
    const code = await saveCode();
    const m = modal(`<div class="xfer"><h2>Take your progress with you</h2>
      <p>This is your <b>save code</b>. On the other browser or PC, open Mochi Help Desk, press <b>Load progress</b> on the title screen, and paste it in.</p>
      <textarea class="xcode" readonly rows="4" spellcheck="false">${esc(code)}</textarea>
      <p class="muted small">It has your name, look, tickets, stars and XP. A ticket you're in the middle of starts fresh on the other side. Nothing is uploaded: the code is the save.</p>
      <div class="row end"><button data-close>Close</button><button data-xf="file">Download as a file</button><button class="pri" data-xf="copy">Copy code</button></div></div>`, 'wide');
    const ta = m.querySelector('.xcode'); ta.addEventListener('focus', () => ta.select());
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-xf]'); if (!b) return;
      if (b.dataset.xf === 'copy') copyText(code).then(() => { b.textContent = 'Copied! \u2661'; SFX.ok(); }, () => { ta.focus(); ta.select(); b.textContent = 'Press Ctrl+C'; });
      if (b.dataset.xf === 'file') {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([code + '\n'], { type: 'text/plain' }));
        a.download = `mochi-helpdesk-${(S.player.name || 'save').replace(/[^\w-]+/g, '')}.txt`; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000); SFX.ok();
      }
    });
  }
  function importDialog() {
    const had = load();
    const m = modal(`<div class="xfer"><h2>Load progress</h2>
      <p>Paste the save code from your other browser or PC, or open the save file you downloaded.</p>
      <textarea class="xcode" rows="4" spellcheck="false" placeholder="MOCHI2.…" autofocus></textarea>
      <p class="formerr" hidden></p>
      ${had ? `<p class="warnbox">This replaces the progress saved in this browser (<b>${esc(had.player.name)}</b>, ${had.xp} XP).</p>` : ''}
      <div class="row end"><button data-close>Cancel</button><label class="filebtn"><input type="file" accept=".txt,text/plain" hidden>Open save file</label><button class="pri" data-xf="load">Load it</button></div></div>`, 'wide');
    const ta = m.querySelector('.xcode'), err = m.querySelector('.formerr');
    const go = async txt => {
      try { const s = await readCode(txt); localStorage.setItem(KEY, JSON.stringify(s)); SFX.win(); location.reload(); }
      catch (e) { err.textContent = e.message; err.hidden = false; SFX.bad(); }
    };
    m.querySelector('input[type=file]').addEventListener('change', e => { const f = e.target.files[0]; if (f) f.text().then(t => { ta.value = t.trim(); go(t); }); });
    m.addEventListener('click', e => { if (e.target.closest('[data-xf="load"]')) go(ta.value); });
  }

  // ---------------- title + character creator ----------------
  const PLAYABLE = ['bunny', 'cat', 'fox', 'bear', 'panda', 'sheep', 'hamster', 'dog', 'frog', 'duck', 'owl'];
  const SHIRTS = ['#ff9cc2', '#b8a4ff', '#86dcb8', '#ffd77a', '#8fc9ff', '#ffb08a', '#fbf6ff', '#6f6486'];
  const OUTFITS = [['hoodie', 'Hoodie'], ['tee', 'T-shirt'], ['overalls', 'Overalls']];
  const EXTRAS = [['headset', 'Headset'], ['beanie', 'Beanie'], ['bow', 'Bow'], ['cap', 'Cap'], ['glasses', 'Glasses'], ['flower', 'Flower'], ['none', 'None']];
  const EXTRA_C = ['#ff8fb7', '#b8a4ff', '#7fb8ff', '#86dcb8', '#ffd77a', '#6f6486'];
  function title() {
    W.attract = true; W.frozen = true;
    $('#hud').hidden = true; $('#touch').hidden = true;
    const saved = load();
    const m = modal(`<div class="title"><div class="parade"></div><h1>Mochi<br>Help Desk</h1><p class="sub">A cozy IT job sim. Fix tickets, learn real Active Directory, earn stickers.</p>
      <div class="tbtns">${saved ? `<button class="pri" data-t="cont" autofocus>Continue as ${esc(saved.player.name)}</button><button data-t="new">New game</button>` : '<button class="pri" data-t="new" autofocus>Start my first day</button>'}</div>
      <p class="fine">Free forever \u00b7 no account \u00b7 saves in this browser</p><button class="linkish" data-t="load">Load progress from another browser or PC</button></div>`, 'title-m');
    const par = m.querySelector('.parade');
    ['bunny', 'cat', 'owl', 'frog', 'sheep', 'bear', 'duck'].forEach((sp, i) => { const n = NPCS.find(n => n.spec.species === sp); const c = spriteImg(n.spec, 'down', 3); c.style.animationDelay = (i * 0.12) + 's'; par.appendChild(c); });
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      if (b.dataset.t === 'load') { SFX.ok(); importDialog(); return; }
      SFX.ok(); m.remove();
      if (b.dataset.t === 'cont') { S = saved; start(); } else creator();
    });
  }
  function creator(edit) {
    const old = edit && S ? S.player : null, os = old ? old.spec : {};
    const furIdx = (sp, c) => Math.max(0, (window.SPR.SPECIES[sp] || window.SPR.SPECIES.bunny).fur.indexOf(c));
    const P = old ? { name: old.name, species: os.species || 'bunny', fur: furIdx(os.species || 'bunny', os.fur), shirt: Math.max(0, SHIRTS.indexOf(os.shirt)), outfit: os.outfit || 'hoodie', acc: os.acc || (os.outfit ? 'none' : 'headset'), accC: Math.max(0, EXTRA_C.indexOf(os.accC || os.capC)) }
      : { name: '', species: 'bunny', fur: 0, shirt: 0, outfit: 'hoodie', acc: 'headset', accC: 0 };
    const m = modal(`<div class="creator"><h2>${old ? 'Change your look' : 'Who\'s the new intern?'}</h2>
      <div class="cgrid"><div class="cprev"><canvas></canvas><p class="muted">Click to spin</p></div>
      <div class="copts"><label class="fl"><span>Your name</span><input id="c-name" maxlength="12" placeholder="Mallow" autocomplete="off" autofocus></label>
      <p class="lbl">Critter</p><div class="species">${PLAYABLE.map(s => `<button data-s="${s}" aria-label="${s}" title="${s}"></button>`).join('')}</div>
      <p class="lbl">Fur</p><div class="sw fur"></div>
      <p class="lbl">Outfit</p><div class="chips">${OUTFITS.map(([k, l]) => `<button data-of="${k}">${l}</button>`).join('')}</div>
      <p class="lbl">Top color</p><div class="sw shirt">${SHIRTS.map((c, i) => `<button data-sh="${i}" style="--c:${c}" aria-label="Top color ${i + 1}"></button>`).join('')}</div>
      <p class="lbl">Extra</p><div class="chips">${EXTRAS.slice(0, -1).concat(old ? SH.ITEMS.filter(i => i.acc && owns(i.id)).map(i => [i.acc, ACC_NAMES[i.acc] || i.name]).concat(certWears()) : [], [EXTRAS[EXTRAS.length - 1]]).map(([k, l]) => `<button data-ac="${k}">${l}</button>`).join('')}</div>
      <div class="accrow"><p class="lbl">Extra color</p><div class="sw acc">${EXTRA_C.map((c, i) => `<button data-acc="${i}" style="--c:${c}" aria-label="Extra color ${i + 1}"></button>`).join('')}</div></div></div></div>
      <div class="row end">${old ? '<button data-close>Cancel</button>' : ''}<button class="pri" data-go>${old ? 'Save my look \u2661' : 'Start my first day \u2661'}</button></div></div>`, 'wide');
    const nameIn = m.querySelector('#c-name'); if (old) nameIn.value = old.name;
    const spec = () => {
      const SP = window.SPR.SPECIES[P.species], c = EXTRA_C[P.accC];
      const s = { species: P.species, fur: SP.fur[P.fur] || SP.fur[0], shirt: SHIRTS[P.shirt], outfit: P.outfit, badge: true };
      if (P.acc !== 'none') s.acc = P.acc;
      if (P.acc === 'cap') s.capC = c; else if (P.acc === 'headset' || P.acc === 'beanie') s.accC = c;
      return s;
    };
    const dirs = ['down', 'left', 'up', 'right']; let di = 0;
    const drawPrev = () => {
      const cv = m.querySelector('.cprev canvas'), src = window.SPR.critter(spec(), dirs[di], 0);
      cv.width = src.width * 7; cv.height = src.height * 7; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(src, 0, 0, cv.width, cv.height);
      m.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === P.species));
      m.querySelector('.sw.fur').innerHTML = window.SPR.SPECIES[P.species].fur.map((c, i) => `<button data-fu="${i}" style="--c:${c}" class="${i === P.fur ? 'on' : ''}" aria-label="Fur color ${i + 1}"></button>`).join('');
      m.querySelectorAll('[data-sh]').forEach(b => b.classList.toggle('on', +b.dataset.sh === P.shirt));
      m.querySelectorAll('[data-of]').forEach(b => b.classList.toggle('on', b.dataset.of === P.outfit));
      m.querySelectorAll('[data-ac]').forEach(b => b.classList.toggle('on', b.dataset.ac === P.acc));
      m.querySelectorAll('[data-acc]').forEach(b => b.classList.toggle('on', +b.dataset.acc === P.accC));
      m.querySelector('.accrow').hidden = !['headset', 'beanie', 'cap'].includes(P.acc);
    };
    m.querySelectorAll('[data-s]').forEach(b => b.appendChild(spriteImg({ species: b.dataset.s, shirt: '#ffffff' }, 'down', 2)));
    const spin = setInterval(() => { if (!m.isConnected) return clearInterval(spin); di = (di + 1) % 4; drawPrev(); }, 1400);
    m.addEventListener('click', e => {
      if (e.target.closest('.cprev')) { di = (di + 1) % 4; drawPrev(); }
      const s = e.target.closest('[data-s]'); if (s) { P.species = s.dataset.s; P.fur = 0; SFX.blip(); drawPrev(); }
      const f = e.target.closest('[data-fu]'); if (f) { P.fur = +f.dataset.fu; SFX.blip(); drawPrev(); }
      const sh = e.target.closest('[data-sh]'); if (sh) { P.shirt = +sh.dataset.sh; SFX.blip(); drawPrev(); }
      const of = e.target.closest('[data-of]'); if (of) { P.outfit = of.dataset.of; SFX.blip(); drawPrev(); }
      const ac = e.target.closest('[data-ac]'); if (ac) { P.acc = ac.dataset.ac; SFX.blip(); drawPrev(); }
      const acc = e.target.closest('[data-acc]'); if (acc) { P.accC = +acc.dataset.acc; SFX.blip(); drawPrev(); }
      if (e.target.closest('[data-go]')) {
        const name = nameIn.value.trim() || 'Mallow';
        clearInterval(spin); m.remove();
        if (old) {
          S.player.name = name; S.player.spec = spec(); S.lookAsked = true;
          if (W.player) W.player.spec = S.player.spec;
          save(true); hud(); SFX.ok(); toast('Looking cute!');
        } else {
          S = fresh({ name, spec: spec(), x: 24, y: 7, dir: 'up' }); S.lookAsked = true;
          save(true); start(); setTimeout(intro, 500);
        }
      }
    });
    nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') m.querySelector('[data-go]').click(); });
    drawPrev();
  }

  // ---------------- start ----------------
  let lastArea = '';
  function start() {
    // Saves from before the security update: give their pretend server the new parts.
    if (S.world) SEC.ensure(S.world); if (S.sandbox) SEC.ensure(S.sandbox);
    ecoInit();
    if (!S.job && S.ti === 0) S.job = TK.jobAt(0);
    if (S.intro && S.job !== TK.jobAt(S.ti) && S.ti < TK.LIST.length) {
      const later = () => { if (blocking() || W.frozen) return setTimeout(later, 900); checkJob(hud); };
      setTimeout(later, 1400);
    }
    W.npcs = NPCS.map(n => ({ id: n.id, name: n.name, spec: n.spec, x: n.x, y: n.y, dir: n.dir, home: n.dir, visible: true, show: n.show, chat: n.chat }));
    const p = S.player;
    W.player = W.newPlayer(p.spec, p.x, p.y, p.dir);
    if (W.occupied(p.x, p.y, W.player)) { W.player = W.newPlayer(p.spec, 24, 7, 'up'); }
    W.attract = false;
    W.follower = null; applyGear();
    if (S.backpay) { const later2 = () => { if (!S.backpay) return; if (blocking() || W.frozen) return setTimeout(later2, 1000); ecoIntro(); }; setTimeout(later2, 2600); }
    $('#hud').hidden = false; $('#touch').hidden = !isTouch;
    hud();
    W.frozen = !!blocking();
    lastArea = W.area();
    toast(lastArea);
    if (!S.lookAsked && !S.player.spec.outfit && S.intro) {
      S.lookAsked = true; save(true);
      setTimeout(() => { if (!blocking()) say([{ who: 'Kiwi', text: 'Hoo! The new IT hoodies and headsets just came in. Want to pick a new look? (You keep all your progress.)', choices: [{ label: 'Yes please!', then: () => creator(true) }, { label: 'Maybe later' }] }]); }, 700);
    }
  }
  W.onStep = () => { const a = W.area(); if (a && a !== lastArea) { lastArea = a; toast(a); } save(); };

  // ---------------- input ----------------
  const ACTION = ['Space', 'Enter', 'KeyZ', 'KeyE', 'NumpadEnter'];
  addEventListener('keydown', e => {
    if (layer.children.length) {
      if (e.key === 'Escape') { const m = layer.lastElementChild; if (m && !m.classList.contains('title-m') && m.close) { m.close(); } }
      return;
    }
    if (!$('#console').hidden) {
      // Like a real PC: Esc never logs you off. It only closes our own overlays.
      if (e.key === 'Escape') {
        const cm = $('#console .cmodal'), mon = $('#console .monitor');
        if (cm) cm.remove();
        else if (CON.desk && CON.desk.startOpen()) CON.desk.closeStart();
        else if (mon.classList.contains('show-note')) mon.classList.remove('show-note');
      }
      return;
    }
    if (D.open) { if (ACTION.includes(e.code) || e.code === 'KeyX') { e.preventDefault(); advance(); } return; }
    if (!S || W.attract) return;
    if (W.keydown(e)) { e.preventDefault(); return; }
    if (ACTION.includes(e.code)) { e.preventDefault(); if (!e.repeat) interact(); return; }
    if (e.code === 'Escape' || e.code === 'KeyM') { e.preventDefault(); openMenu(); return; }
    if (e.code === 'KeyL') { e.preventDefault(); openGuide(); }
  });
  addEventListener('keyup', e => W.keyup(e));
  addEventListener('blur', () => W.clearHeld());
  $('#menu-btn').addEventListener('click', () => openMenu());
  $('#coins').addEventListener('click', () => { if (!blocking()) openShop(); });
  $('#guide-btn').addEventListener('click', () => { if (!blocking()) openGuide(); });
  function openGuide() {
    const t = cur();
    if (t && S.phase === 'active' && walkOn() && S.walk.found.length < t.spots.length) {
      SFX.open();
      return say([{ who: 'Kiwi (walkie-talkie)', text: `Hoo? ${S.walk.found.length} of ${t.spots.length} found. What do you need?`, choices: [
        { label: 'A hint, please', then: () => walkHint('Kiwi (walkie-talkie)') }, { label: 'Show me the guide', then: () => showLesson(t) }, { label: 'Never mind' }] }]);
    }
    if (t && S.phase === 'active') { SFX.open(); showLesson(t); }
    else openMenu(0);
  }

  // touch pad
  document.querySelectorAll('#touch [data-dir]').forEach(b => {
    const ds = b.dataset.dir.split(' ');
    const down = e => { e.preventDefault(); b.setPointerCapture && b.setPointerCapture(e.pointerId); ds.forEach(d => W.press(d, true)); b.classList.add('on'); };
    const up = e => { e.preventDefault(); ds.forEach(d => W.press(d, false)); b.classList.remove('on'); };
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  });
  $('#touch .a').addEventListener('pointerdown', e => { e.preventDefault(); if (D.open) advance(); else if (!blocking()) interact(); });
  $('#touch .b').addEventListener('pointerdown', e => { e.preventDefault(); if (D.open) advance(); else if (W.player) W.player.run = true; });
  $('#touch .b').addEventListener('pointerup', () => { if (W.player) W.player.run = false; });

  // boot
  W.init($('#world'));
  title();
  window.MOCHI = { get S() { return S; }, CON, openConsole, TK, hud, openShop, applyGear };
})();
