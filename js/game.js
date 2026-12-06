// game.js: story, saving, dialogue, menus and the computer you fix things on.
(function () {
  'use strict';
  const A = window.AD, TK = window.TICKETS, W = window.WORLD;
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
  function fresh(player) { return { v: 1, player, ti: 0, phase: 'todo', done: {}, xp: 0, world: null, start: 0, sandbox: null, sound: true, intro: false, grad: false, talks: {} }; }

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
      chat: ['Mochi Co. started as one tiny mochi cart, you know. Now look at us!', 'Do take your breaks, dear. The break room has snacks.'] },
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
  };
  const DECOR_TEXT = { window: 'Outside, snowflakes drift past. Cozy.', clock: 'It\'s ticket o\'clock.', board: 'The whiteboard says: TODO: be kind, label cables, back up the server \u2661',
    sign: '"IT \u2661" Have you tried turning it off and on again?', poster: 'A cupcake poster: "Sprinkle kindness!"', logo: 'Mochi Co.: three little mochi in a row.',
    menu: 'Today\'s specials: strawberry daifuku, matcha latte, honey toast.', shelfjars: 'Jars of sprinkles, sugar, matcha and... mystery.' };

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

  // ---------------- level ----------------
  const LEVELS = ['Intern Sprout', 'Help Desk Bean', 'Ticket Tamer', 'Directory Darling', 'Sysadmin Sweetie', 'IT Legend'];
  const level = xp => Math.min(LEVELS.length - 1, Math.floor(xp / 300));
  function hud() {
    if (!S) return;
    const t = cur();
    let ch = '', text = '';
    if (t) {
      const c = TK.CHAPTERS[t.ch - 1];
      ch = `Chapter ${c.n}: ${c.name}`;
      const n = NPCS.find(n => n.id === t.npc);
      text = S.phase === 'todo' ? `Talk to ${n.name} in ${n.where}` : `Ticket #${t.num}: fix it at your computer in the IT room`;
    } else if (!S.grad) { ch = 'All tickets done!'; text = 'Kiwi wants to see you in the IT room'; }
    else { ch = 'Free play'; text = 'Practice server at your desk. Replay tickets from the menu.'; }
    $('#q-ch').textContent = ch; $('#q-text').textContent = text;
    $('#guide-btn').hidden = !(t && S.phase === 'active');
    const lv = level(S.xp);
    $('#lvl-name').textContent = `${S.player.name} \u00b7 ${LEVELS[lv]}`;
    $('#xp-bar').style.width = (lv === LEVELS.length - 1 ? 100 : (S.xp % 300) / 3) + '%';
    $('#xp-num').textContent = S.xp + ' XP';
    // bubbles and sparkles in the world
    for (const n of W.npcs) {
      n.visible = !n.show || n.show();
      n.bubble = null;
      if (t && n.id === t.npc) n.bubble = S.phase === 'todo' ? '!' : '...';
      if (!t && !S.grad && n.id === 'kiwi') n.bubble = '!';
    }
    W.props = doneId('t8') ? [{ k: 'postcard', x: 29, y: 16, visible: true, solid: true, id: 'postcard' }] : [];
    W.sparkle = t && S.phase === 'active' ? { x: 24, y: 5 } : null;
    W.glowPc = !!(t && S.phase === 'active');
  }

  // ---------------- talking ----------------
  function faceTo(n) { const p = W.player; n.dir = { up: 'down', down: 'up', left: 'right', right: 'left' }[p.dir]; clearTimeout(n._t); n._t = setTimeout(() => { n.dir = n.home; }, 4000); }
  function talk(n) {
    faceTo(n);
    const t = cur();
    const who = n.name;
    if (!S.intro && n.id === 'kiwi') return intro();
    if (t && t.npc === n.id) {
      if (S.phase === 'todo') {
        return say(t.intro.map(x => ({ who, text: x })), () => {
          SFX.open(); toast(`Ticket #${t.num} added: ${t.title}`);
          S.phase = 'active'; S.world = TK.worldFor(S.ti); S.start = Date.now(); save(true); hud();
          showLesson(t, S.ti === 0 ? () => say(['Tip: your computer is the pink one in the IT room, next to Kiwi\'s desk. Fix the ticket there!']) : null);
        });
      }
      const extra = n.id === 'kiwi' ? [{ who, text: 'Want to see the lesson again?', choices: [{ label: 'Yes please', then: () => showLesson(t) }, { label: 'No, I\'ve got this' }] }] : [];
      return say(t.waiting.map(x => ({ who, text: x })).concat(extra));
    }
    if (n.id === 'kiwi' && !t && !S.grad) return graduate();
    if (n.id === 'kiwi' && t && S.phase === 'active') return say([{ who, text: 'Stuck? That\'s normal. Want to see the lesson again?', choices: [{ label: 'Yes please', then: () => showLesson(t) }, { label: 'No thanks' }] }]);
    const lines = n.chat;
    S.talks[n.id] = ((S.talks[n.id] || 0) + 1);
    const doneMine = TK.LIST.filter(x => x.npc === n.id && S.done[x.id]);
    const thanks = doneMine.length && S.talks[n.id] % 3 === 1 ? [`Thanks again for fixing "${doneMine[doneMine.length - 1].title}"!`] : [];
    say(thanks.concat(lines[S.talks[n.id] % lines.length]).map(x => ({ who, text: x })));
    save();
  }
  function intro() {
    const k = npc('kiwi'); if (k) { W.player.dir = 'up'; k.dir = 'down'; }
    const ctl = isTouch ? 'Walk with the pad. Press A to talk and B to scurry. The \u2630 button opens the menu.' : 'Walk with the arrow keys or WASD. Space (or Z) talks. Hold Shift to scurry. Esc opens the menu.';
    say(['Hoo! You must be {name}, our new IT intern! I\'m Kiwi, the IT Lead.',
      'Welcome to Mochi Co.! We make the cutest desserts in town, and you keep our computers happy.',
      'Everyone here signs in with an account on DC01, our domain controller. That\'s the server humming in the corner.',
      'When something breaks, coworkers come to us. Anyone with a ! over their head needs help. Talk to them to get a ticket.',
      'Then fix it at your computer: the pink one, right here. I\'ll teach you each new thing the first time.',
      'When you\'re done, resolve the ticket. My grader checks the server itself, so no guessing!',
      ctl,
      'Oh! I think Bun in the kitchen is already having trouble. Go say hi! The kitchen is down through the lobby, on the left.'].map(x => ({ who: 'Kiwi', text: x })), () => { S.intro = true; save(true); hud(); });
  }
  function graduate() {
    say(['Hoo hoo! {name}, you finished every ticket in the queue!', 'Lockouts, passwords, new hires, goodbyes, security checks, lost laptops... you did it all.',
      'You\'re officially Mochi Co.\'s Help Desk Tech. I\'m so proud I could molt.', 'Your computer still has the practice server, and you can replay any ticket from the menu. Keep practicing!']
      .map(x => ({ who: 'Kiwi', text: x })), () => { S.grad = true; SFX.win(); save(true); hud(); toast('Sticker earned: Help Desk Hero!'); });
  }
  function interact() {
    const f = W.facing();
    if (!f) return;
    if (f.npc) return talk(f.npc);
    if (f.prop && f.prop.id === 'postcard') return say(['A postcard from Waffles: "The seaside is waffley nice! Come visit. Quack!"']);
    if (f.furn) {
      if (f.furn.id === 'mydesk') return useComputer();
      return say([THINGS[f.furn.id] || 'Nothing special here.']);
    }
    if (f.decor) return say([DECOR_TEXT[f.decor.k] || '...']);
    if (f.door) return say(['It\'s chilly outside. Tickets first, then mochi!']);
  }
  function useComputer() {
    const t = cur();
    SFX.open();
    if (t && S.phase === 'active') return openConsole({ mode: 'ticket', t });
    if (!S.sandbox) S.sandbox = TK.sandbox();
    openConsole({ mode: 'sandbox' });
    if (t) toast(`No ticket open yet. Talk to ${NPCS.find(n => n.id === t.npc).name} first. This is the practice server.`);
  }

  // ---------------- guides (the pop-up and the IT Wiki on the PC share these) ----------------
  const isCode = c => /^(\$|[A-Z][a-z]+-[A-Z])/.test(c);
  function codeBlock(lines) { return `<div class="code"><pre>${esc(lines.join('\n'))}</pre><button class="copy" type="button">Copy</button></div>`; }
  function ticketBox(t) {
    return `<div class="tbox"><p class="tfrom"><b>Ticket #${t.num}</b> from ${esc(t.from)}</p><p class="tbody">"${esc(t.body)}"</p>
      <p class="tneed">What's needed</p><ul>${t.need.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>`;
  }
  function lessonBody(t) {
    const L = t.lesson;
    const checkCode = L.check.filter(isCode), checkText = L.check.filter(c => !isCode(c));
    return `${L.why.map(p => `<p>${esc(p)}</p>`).join('')}
      <dl class="words">${L.words.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      <div class="ways"><section><h3>The clicky way (AD Users and Computers)</h3><ol>${L.gui.map(s => `<li>${esc(s)}</li>`).join('')}</ol></section>
      <section><h3>The typey way (PowerShell)</h3>${codeBlock(L.ps)}</section></div>
      <section class="checkit"><h3>Check your work</h3>${checkCode.length ? codeBlock(checkCode) : ''}${checkText.map(p => `<p>${esc(p)}</p>`).join('')}</section>
      ${L.note ? `<p class="note">\u2661 ${esc(L.note)}</p>` : ''}`;
  }
  function showLesson(t, after) {
    const m = modal(`<div class="lesson">
      <div class="lhead"><span class="kiwi"></span><div><p class="kick">Kiwi's guide \u00b7 Ticket #${t.num}</p><h2>${esc(t.lesson.title)}</h2></div></div>
      ${ticketBox(t)}${lessonBody(t)}
      <p class="muted small">This guide is also on your computer: open <b>Mochi IT Wiki</b> from the desktop or the Start menu. Press <b>L</b> or the Guide button any time to see it again.</p>
      <div class="row end"><button class="pri" data-close autofocus>Got it!</button></div></div>`, 'wide', after);
    m.querySelector('.kiwi').appendChild(spriteImg(NPCS[0].spec, 'down', 3));
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.copy'); if (!b) return;
    const txt = b.previousElementSibling.textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => { b.textContent = 'Copied!'; setTimeout(() => b.textContent = 'Copy', 1400); }, () => { b.textContent = 'Select it'; });
  });

  // ---------------- the computer: a Windows 11 / Server 2025 desktop ----------------
  const CON = { open: false, mode: null, t: null, aduc: null, ps: null, desk: null, practice: null, busy: false, pending: null, hist: [], hi: 0, psFresh: true, draft: null };
  const conWorld = () => CON.mode === 'ticket' ? S.world : CON.mode === 'practice' ? CON.practice.world : S.sandbox;
  const onChanged = () => { if (CON.mode !== 'practice') save(); };
  const ADMIN_PROMPT = 'PS C:\\Users\\Administrator> ';
  const APPS = () => [
    { id: 'aduc', title: 'Active Directory Users and Computers', icon: window.DESK.ICONS.aduc, desktop: true, size: [0.84, 0.84], kind: 'System',
      keywords: ['active directory', 'aduc', 'dsa.msc', 'dsa', 'users and computers', 'ad users', 'directory'],
      mount: (el, d) => { CON.aduc = window.ADUC.mount(el, { world: conWorld, changed: onChanged, layer: d.layer, popup: box => d.own('aduc', box), close: () => d.close('aduc'), help: () => d.open('wiki', 'aduc') }); },
      onOpen: () => CON.aduc && CON.aduc.render(), onClose: () => CON.aduc && CON.aduc.closeDialogs() },
    { id: 'ps', title: 'Windows PowerShell', icon: window.DESK.ICONS.ps, desktop: true, size: [0.74, 0.72], kind: 'App',
      keywords: ['powershell', 'ps', 'terminal', 'shell', 'cmd', 'command'],
      mount: mountTerm, onOpen: termOpen, onFocus: () => setTimeout(() => { const i = $('#tin'); if (i && !window.getSelection().toString()) i.focus(); }, 20),
      onClose: () => { CON.psFresh = true; } },
    { id: 'wiki', title: 'Mochi IT Wiki', icon: window.DESK.ICONS.wiki, desktop: true, size: [0.8, 0.88], kind: 'Website',
      keywords: ['wiki', 'docs', 'documentation', 'help', 'guide', 'kb', 'knowledge', 'cheat', 'manual', 'lesson'],
      mount: mountWiki, onOpen: arg => wikiGo(arg || (CON.t ? 'ticket' : 'home')) },
  ];
  function openConsole(opts) {
    CON.open = true; CON.mode = opts.mode; CON.t = opts.t || null; CON.practice = opts.practice || null;
    $('#console').hidden = false; W.frozen = true; W.clearHeld();
    $('.monitor').classList.remove('show-note');
    renderNote();
    if (!CON.desk) {
      CON.desk = window.DESK.mount($('.w11-root'), {
        apps: APPS(), user: 'MOCHI\\Administrator',
        onSignOut: () => closeConsole(),
        recommended: () => (CON.t ? [{ app: 'wiki', arg: 'ticket', title: `Ticket #${CON.t.num} guide`, sub: CON.t.lesson.title }] : [])
          .concat([{ app: 'wiki', arg: 'cmdlets', title: 'PowerShell cheat sheet', sub: 'Mochi IT Wiki' }, { app: 'wiki', arg: 'aduc', title: 'Using AD Users and Computers', sub: 'Mochi IT Wiki' }]),
      });
    }
    if (CON.aduc) { CON.aduc.closeDialogs(); CON.aduc.render(); }
    if (WIKI.el) wikiGo(WIKI.page, true);
    const key = CON.t ? CON.mode + ':' + CON.t.id : null;
    if (key && CON.autoKey !== key) {
      CON.autoKey = key;
      CON.desk.open('aduc'); CON.desk.tile('aduc', 0, 0, 0.58, 1);
      CON.desk.open('wiki', 'ticket'); CON.desk.tile('wiki', 0.58, 0, 0.42, 1);
    } else if (!['aduc', 'ps', 'wiki'].some(id => CON.desk.isOpen(id))) CON.desk.open('aduc');
  }
  function closeConsole(after) {
    if (CON.aduc) CON.aduc.closeDialogs();
    if (CON.desk) CON.desk.closeStart();
    $('#console').hidden = true; CON.open = false; W.frozen = !!blocking(); save(true); hud();
    const cm = $('#console .cmodal'); if (cm) cm.remove();
    if (after) after();
  }
  function noteHTML() {
    if (CON.mode === 'sandbox') return `<p class="tnum">Practice server</p><h3>No ticket, no pressure</h3><p>This DC01 is a copy just for practice. Nothing here counts, so poke at everything!</p>
      <ul><li>Open <b>Active Directory Users and Computers</b> from Start</li><li>In PowerShell, try <code>Get-ADUser -Filter *</code></li><li>Make a user, then delete it</li></ul>
      <div class="nbtns"><button data-n="wiki">Open the IT Wiki</button><button data-n="reset">Reset practice server</button></div>`;
    const t = CON.t;
    return `<p class="tnum">${CON.mode === 'practice' ? 'Practice \u00b7 ' : ''}Ticket #${t.num}</p><p class="from">From: ${esc(t.from)}</p><h3>${esc(t.title)}</h3><p class="body">"${esc(t.body)}"</p>
      <p class="need-h">What's needed</p><ul>${t.need.map(n => `<li>${esc(n)}</li>`).join('')}</ul>
      <div class="nbtns"><button data-n="guide">Open guide</button><button data-n="reset">Reset server</button></div>
      <button class="resolve" data-n="resolve">Resolve ticket \u2661</button>`;
  }
  function renderNote() { $('aside.sticky').innerHTML = noteHTML(); }
  function cmodal(html) {
    const old = $('#console .cmodal'); if (old) old.remove();
    const m = document.createElement('div'); m.className = 'cmodal'; m.innerHTML = `<div class="card">${html}</div>`;
    $('#console').appendChild(m);
    setTimeout(() => { const f = m.querySelector('textarea, button.pri'); if (f) f.focus(); }, 30);
    return m;
  }
  function onNote(k) {
    $('.monitor').classList.remove('show-note');
    if (k === 'guide') return CON.desk.open('wiki', 'ticket');
    if (k === 'wiki') return CON.desk.open('wiki', 'home');
    if (k === 'reset') {
      const m = cmodal(`<h2>Reset the server?</h2><p>This puts DC01 back the way it was when ${CON.mode === 'sandbox' ? 'the practice server was new' : 'you took this ticket'}. Everything you changed is undone.</p><div class="row end"><button data-x="no">Keep my changes</button><button class="pri" data-x="yes">Reset it</button></div>`);
      m.addEventListener('click', e => {
        const b = e.target.closest('[data-x]'); if (!b) return;
        if (b.dataset.x === 'yes') {
          if (CON.mode === 'ticket') { S.world = TK.worldFor(S.ti); S.start = Date.now(); }
          else if (CON.mode === 'practice') { CON.practice.world = TK.worldFor(CON.practice.i); CON.practice.start = Date.now(); }
          else S.sandbox = TK.sandbox();
          save(true); if (CON.aduc) { CON.aduc.closeDialogs(); CON.aduc.render(); }
          if (CON.ps) tprint('[DC01 was reset to how it started]', 'hint'); SFX.ok();
        }
        m.remove();
      });
      return;
    }
    if (k === 'resolve') return resolveForm();
  }
  document.addEventListener('click', e => { const n = e.target.closest('[data-n]'); if (n && n.closest('#console')) onNote(n.dataset.n); });
  $('.note-toggle').addEventListener('click', () => $('.monitor').classList.toggle('show-note'));

  function resolveForm() {
    const draft = CON.draft || { a: '', b: '', c: '' };
    const m = cmodal(`<h2>Resolve ticket #${CON.t.num}</h2><p class="muted">Real help desks write a short note on every ticket. Kiwi's grader will check the server when you submit.</p>
      <label class="ta"><span>What was wrong?</span><textarea id="r_a" rows="2" placeholder="Bun's account was locked after too many wrong passwords.">${esc(draft.a)}</textarea></label>
      <label class="ta"><span>What did you do?</span><textarea id="r_b" rows="2" placeholder="Unlocked bhopkins in AD.">${esc(draft.b)}</textarea></label>
      <label class="ta"><span>How did you check it worked?</span><textarea id="r_c" rows="2" placeholder="Get-ADUser bhopkins -Properties LockedOut showed False.">${esc(draft.c)}</textarea></label>
      <p class="formerr" hidden>Write a few words in each box first.</p>
      <div class="row end"><button data-x="no">Keep working</button><button class="pri" data-x="go">Submit &amp; check</button></div>`);
    m.addEventListener('input', () => { CON.draft = { a: m.querySelector('#r_a').value, b: m.querySelector('#r_b').value, c: m.querySelector('#r_c').value }; });
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b) return;
      if (b.dataset.x === 'no') return m.remove();
      const d = CON.draft || draft;
      if ([d.a, d.b, d.c].some(x => String(x || '').trim().length < 4)) { m.querySelector('.formerr').hidden = false; SFX.bad(); return; }
      grade();
    });
  }
  function grade() {
    const t = CON.t;
    const w = conWorld(), start = CON.mode === 'practice' ? CON.practice.start : S.start;
    const r = TK.grade(t, w, { start });
    const stars = [r.fixed, r.verified, r.tidy];
    const xp = r.fixed ? 100 + (r.verified ? 25 : 0) + (r.tidy ? 25 : 0) : 0;
    const extra = [];
    if (r.fixed && !r.verified) extra.push('No "checked your work" star: after your last change, look at it again (a Get- command, or reopen its Properties).');
    if (r.fixed && !r.tidy) extra.push(`No "tidy" star: you also changed ${r.extraNames.join(', ')}. Only change what the ticket needs!`);
    extra.push(...r.notes);
    const m = cmodal(`<div class="result ${r.fixed ? 'yay' : 'nope'}"><h2>${r.fixed ? 'Ticket resolved! \u2661' : 'Not quite yet'}</h2>
      <p class="muted">${r.fixed ? 'Kiwi\'s grader checked DC01 and everything is right.' : 'Kiwi\'s grader checked DC01. Some things still need fixing:'}</p>
      <ul class="checks">${r.items.map(i => `<li class="${i.ok ? 'ok' : 'no'}"><b>${i.ok ? '\u2713' : '\u2717'}</b><span>${esc(i.ok ? i.label : i.fail)}</span></li>`).join('')}</ul>
      ${r.fixed ? `<div class="stars">${['Fixed it', 'Checked your work', 'Tidy'].map((l, i) => `<span class="${stars[i] ? 'got' : ''}"><i>\u2605</i>${l}</span>`).join('')}</div>` : ''}
      ${extra.map(x => `<p class="tip">\u2661 ${esc(x)}</p>`).join('')}
      ${r.fixed && CON.mode === 'ticket' ? `<p class="xp">+${xp} XP</p>` : ''}
      <div class="row end">${r.fixed ? `<button class="pri" data-x="done">${CON.mode === 'ticket' ? 'Yay! Back to the office' : 'Nice! Close'}</button>` : '<button class="pri" data-x="back">Keep working</button>'}</div></div>`);
    if (r.fixed) { SFX.win(); confetti(m); } else SFX.bad();
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-x]'); if (!b) return;
      m.remove();
      if (b.dataset.x !== 'done') return;
      CON.draft = null;
      if (CON.mode === 'practice') { const best = S.done[t.id]; if (best) { best.stars = best.stars.map((s, i) => s || stars[i]); save(); } return closeConsole(); }
      S.done[t.id] = { stars, at: Date.now() };
      S.xp += xp; S.ti++; S.phase = 'todo'; S.world = null; S.start = 0;
      const chDone = TK.LIST.filter(x => x.ch === t.ch).every(x => S.done[x.id]);
      save(true);
      const n = NPCS.find(n => n.id === t.npc);
      closeConsole(() => {
        hud();
        say(t.thanks.map(x => ({ who: n.name, text: x })), () => {
          if (chDone) { const c = TK.CHAPTERS[t.ch - 1]; SFX.win(); toast(`Chapter ${c.n} complete! Sticker earned: ${c.name}`); }
          const nt = cur();
          if (nt && TK.LIST.indexOf(nt) > 0 && nt.ch !== t.ch) say([{ who: 'Kiwi', text: `Hoo! New chapter: ${TK.CHAPTERS[nt.ch - 1].name}. ${TK.CHAPTERS[nt.ch - 1].blurb}!` }]);
        });
      });
    });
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
    const sync = () => { thl.innerHTML = inp.type === 'password' ? esc('*'.repeat(inp.value.length)) : hl(inp.value); thl.scrollLeft = inp.scrollLeft; };
    CON.syncInput = sync;
    ['input', 'keyup', 'select', 'click', 'scroll'].forEach(ev => inp.addEventListener(ev, sync));
    el.querySelector('.term').addEventListener('click', () => { if (!window.getSelection().toString()) inp.focus(); });
    inp.addEventListener('keydown', termKey);
  }
  function termOpen() {
    if (CON.psFresh) {
      CON.psFresh = false; CON.pending = null; CON.busy = false;
      CON.ps = new window.PS.Session({ world: conWorld, changed: () => { onChanged(); if (CON.aduc) CON.aduc.render(); }, print: tprint, prompt: tprompt,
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
    if (CON.aduc) CON.aduc.render();
    $('.term').scrollTop = $('.term').scrollHeight;
  }
  let comp = null;
  function termKey(e) {
    const inp = e.target;
    if (e.key !== 'Tab') comp = null;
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
    WIKI.el = el;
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
      ${[['home', 'Home'], ['ticket', t ? `Current ticket #${t.num}` : 'Current ticket'], ['guides', 'All ticket guides'], ['aduc', 'Using AD Users and Computers'], ['cmdlets', 'PowerShell cheat sheet'], ['rules', 'Mochi Co. IT rules']]
        .map(([k, l]) => `<a href="#" data-go="${k}" class="${[page === k || (k === 'guides' && page.startsWith('guide:')) ? 'on' : '', k === 'ticket' && t ? 'cur' : ''].join(' ')}">${esc(l)}</a>`).join('')}`;
    WIKI.el.querySelector('[data-wk=back]').disabled = !WIKI.back.length;
    WIKI.el.querySelector('[data-wk=fwd]').disabled = !WIKI.fwd.length;
    if (CON.desk) CON.desk.setTitle('wiki', `${p.title} - Mochi IT Wiki`);
  }
  // The guide page: what to do first, background tucked away at the bottom.
  function wikiGuide(t, current) {
    const L = t.lesson, way = WIKI.way;
    const checkCode = L.check.filter(isCode), checkText = L.check.filter(c => !isCode(c));
    const psSteps = []; let label = '';
    L.ps.forEach(l => { if (/^#/.test(l)) label = l.replace(/^#\s*/, ''); else { psSteps.push({ code: l, label }); label = ''; } });
    const done = S && S.done[t.id];
    return `<div class="wk-hero"><span class="wk-kiwi" data-kiwi></span><div>
        <p class="wk-kick">${current ? `Your ticket right now \u00b7 #${t.num}` : `Guide \u00b7 ticket #${t.num}`}${done ? ' \u00b7 done \u2713' : ''}</p>
        <h1>${esc(L.title)}</h1><p class="wk-lead">${esc(L.why[0])}</p></div></div>
      ${current ? '' : `<div class="wk-note"><p class="wk-from"><b>#${t.num}</b> from ${esc(t.from)}</p><p class="wk-body">"${esc(t.body)}"</p>
        <p class="wk-needh">What's needed</p><ul class="wk-needs">${t.need.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>`}
      <h2 class="wk-h"><span>1</span>Fix it</h2>
      <div class="wk-ways" role="tablist"><button data-way="gui" role="tab" class="${way === 'gui' ? 'on' : ''}">Clicky way<small>AD Users and Computers</small></button><button data-way="ps" role="tab" class="${way === 'ps' ? 'on' : ''}">Typey way<small>PowerShell</small></button></div>
      <div class="wk-way${way === 'gui' ? '' : ' hide'}" data-pane="gui"><ol class="wk-steps">${L.gui.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
        <button class="wk-open" data-app="aduc">Open AD Users and Computers</button></div>
      <div class="wk-way${way === 'ps' ? '' : ' hide'}" data-pane="ps"><ol class="wk-steps">${psSteps.map(s => `<li>${s.label ? `<p class="wk-sub">${esc(s.label)}</p>` : ''}${codeBlock([s.code])}</li>`).join('')}</ol>
        <p class="wk-hint">Copy a line, click in PowerShell, press Ctrl+V, then Enter.</p>
        <button class="wk-open" data-app="ps">Open PowerShell</button></div>
      <h2 class="wk-h"><span>2</span>Check your work</h2><div class="wk-check">${checkCode.length ? codeBlock(checkCode) : ''}${checkText.map(p => `<p>${esc(p)}</p>`).join('')}</div>
      <h2 class="wk-h"><span>3</span>Resolve the ticket</h2><p class="wk-plain">Press <b>Resolve ticket</b> on the sticky note and write what was wrong, what you did, and how you checked.</p>
      ${L.note ? `<p class="wk-tip"><b>Kiwi's tip</b> ${esc(L.note)}</p>` : ''}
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
        ['Pipeline helpers', ['select-object', 'where-object', 'foreach-object', 'sort-object', 'measure-object', 'format-table', 'format-list']]];
      const C = window.PS.CMDS;
      return { title: 'PowerShell cheat sheet', path: 'powershell', html: `<h1>PowerShell cheat sheet</h1><p>These are real cmdlets from the <b>ActiveDirectory</b> module on Windows Server. Type them in <b>Windows PowerShell</b>. Add <code>-?</code> to any command for help, and press <b>Tab</b> to finish names.</p>` +
        groups.map(([h, ks]) => `<h2>${esc(h)}</h2>` + ks.filter(k => C[k]).map(k => { const c = C[k]; return `<div class="wk-cmd"><h3>${esc(c.name)}</h3><p>${esc(c.desc || '')}</p><pre class="wk-syn">${esc(c.syn || '')}</pre>${(c.ex || []).length ? codeBlock(c.ex) : ''}</div>`; }).join('')).join('') +
        `<h2>Handy tricks</h2><ul><li><code>-Properties *</code> shows every field of an object.</li><li>A pipe <code>|</code> hands the results of one command to the next.</li><li><code>$pw = Read-Host -AsSecureString</code> asks for a password without showing it.</li><li>Typing <code>dsa.msc</code> opens AD Users and Computers.</li></ul>` };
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
        <h2>Passwords</h2><p>At least ${A.POLICY.min} characters, with 3 of these 4: uppercase, lowercase, numbers, symbols. It can't contain the logon name. Temporary passwords always get <b>User must change password at next logon</b>. Accounts lock after 5 wrong tries.</p>
        <h2>Groups</h2><ul><li><b>GG-</b> groups are teams (GG-Bakery, GG-ShiftLeads).</li><li><b>FS-</b> groups open shared folders. <b>-Read</b> can look, <b>-RW</b> can change. Give the smallest one that does the job.</li><li><b>App-</b> groups open apps. <b>VPN-Users</b> can work from home.</li><li><b>Domain Admins</b> is only for Administrator and Kiwi.</li></ul>
        <h2>When someone leaves</h2><ol><li>Disable the account (don't delete it: we keep it 30 days).</li><li>Remove every group except Domain Users.</li><li>Set the Description to "Left Mochi Co." and the date.</li><li>Move it to <b>Mochi Co &gt; Disabled Accounts</b>.</li></ol>
        <h2>Lost or stolen laptop</h2><ol><li>Disable the computer account.</li><li>Put LOST and the date in its Description.</li><li>Reset the owner's password with "must change at next logon".</li></ol>
        <h2>Where things live (OUs)</h2><p>Domain: <b>mochi.local</b> (<code>${esc(A.ROOT)}</code>)</p>${w ? tree(A.ROOT) : ''}` };
    }
    return { title: 'Home', path: '', html: `<h1>Mochi IT Wiki</h1><p>Hoo! Everything Kiwi knows, in one place. Open it any time from the desktop or the Start menu.</p>
      ${t ? `<div class="wk-card"><p class="wk-kick">Your current ticket</p><h2>#${t.num}: ${esc(t.title)}</h2><p>From ${esc(t.from)}</p><p><a href="#" data-go="ticket">Open the guide for this ticket \u2192</a></p></div>` : ''}
      <div class="wk-tiles"><a href="#" data-go="guides"><b>Ticket guides</b><span>Step-by-step for every kind of ticket</span></a><a href="#" data-go="aduc"><b>AD Users and Computers</b><span>Find your way around the console</span></a><a href="#" data-go="cmdlets"><b>PowerShell cheat sheet</b><span>Every command this server knows</span></a><a href="#" data-go="rules"><b>Mochi Co. IT rules</b><span>Naming, passwords, leavers, lost laptops</span></a></div>` };
  }

  // ---------------- menu ----------------
  const STICKER = {
    cupcake: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M19 34h26l-4 16H23z" fill="#f2b07a" stroke="#4a3352" stroke-width="2.5"/><path d="M17 34c0-9 7-15 15-15s15 6 15 15z" fill="#ffb3cf" stroke="#4a3352" stroke-width="2.5"/><circle cx="32" cy="16" r="3.5" fill="#ff5f8f" stroke="#4a3352" stroke-width="2"/></svg>',
    ribbon: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M32 30L14 20v20zM32 30l18-10v20z" fill="#b8a4ff" stroke="#4a3352" stroke-width="2.5"/><path d="M28 34l-6 16 6-3 4 4V34zM36 34l6 16-6-3-4 4V34z" fill="#d9caff" stroke="#4a3352" stroke-width="2.5"/><circle cx="32" cy="30" r="5" fill="#ff8fb7" stroke="#4a3352" stroke-width="2.5"/></svg>',
    broom: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M42 12L30 34" stroke="#b48a6a" stroke-width="5" stroke-linecap="round"/><path d="M24 32l12 6-6 14-14-8z" fill="#ffd77a" stroke="#4a3352" stroke-width="2.5"/><circle cx="46" cy="44" r="3" fill="#86dcb8"/><circle cx="18" cy="20" r="2" fill="#8fc9ff"/></svg>',
    laptop: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><rect x="16" y="18" width="32" height="21" rx="3" fill="#c9f1ff" stroke="#4a3352" stroke-width="2.5"/><path d="M11 44h42l-4 5H15z" fill="#d9caff" stroke="#4a3352" stroke-width="2.5"/><path d="M28 27c0-3 4-3 4 0 0-3 4-3 4 0 0 3-4 6-4 6s-4-3-4-6z" fill="#ff8fb7"/></svg>',
    hero: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M32 12l5.6 12 13 1.4-9.8 8.8 2.8 12.8L32 40.4 20.4 47l2.8-12.8-9.8-8.8 13-1.4z" fill="#ffd77a" stroke="#4a3352" stroke-width="2.5" stroke-linejoin="round"/><circle cx="27" cy="31" r="1.8" fill="#4a3352"/><circle cx="37" cy="31" r="1.8" fill="#4a3352"/><path d="M29 36q3 2.5 6 0" stroke="#4a3352" stroke-width="2" fill="none"/></svg>',
  };
  function openMenu(tab) {
    if (!S || D.open) return;
    SFX.open();
    const m = modal(`<div class="menu"><div class="mtabs" role="tablist">${['Tickets', 'Stickers', 'Help', 'Settings'].map((t, i) => `<button data-mt="${i}" class="${i === (tab || 0) ? 'on' : ''}">${t}</button>`).join('')}<button class="mx" data-close aria-label="Close menu">\u2715</button></div><div class="mbody"></div></div>`, 'wide');
    const body = m.querySelector('.mbody');
    const show = i => {
      m.querySelectorAll('[data-mt]').forEach(b => b.classList.toggle('on', +b.dataset.mt === i));
      if (i === 0) body.innerHTML = `<p class="muted">Your queue. Finished tickets can be replayed for practice (no XP, but you can earn missing stars).</p>` + TK.CHAPTERS.map(c => `<h3 class="chh">Chapter ${c.n}: ${esc(c.name)}</h3><ul class="tlist">${TK.LIST.filter(t => t.ch === c.n).map(t => {
        const d = S.done[t.id], i2 = TK.LIST.indexOf(t);
        const gb = d || (i2 === S.ti && S.phase === 'active') ? `<button data-guide="${i2}">Guide</button>` : '';
        const st = d ? `<span class="st">${d.stars.map(s => `<i class="${s ? 'got' : ''}">\u2605</i>`).join('')}</span>${gb}<button data-replay="${i2}">Replay</button>` : i2 === S.ti ? `<span class="now">${S.phase === 'active' ? 'In progress' : 'Up next'}</span>${gb}` : '<span class="later">Coming up</span>';
        return `<li class="${d ? 'done' : ''}"><b>#${t.num}</b><span class="tt">${d || i2 === S.ti ? esc(t.title) : '???'}</span>${st}</li>`;
      }).join('')}</ul>`).join('');
      if (i === 1) {
        const got = TK.CHAPTERS.map(c => TK.LIST.filter(t => t.ch === c.n).every(t => S.done[t.id]));
        const total = Object.values(S.done).reduce((a, d) => a + d.stars.filter(Boolean).length, 0);
        body.innerHTML = `<p class="muted">Finish a chapter to earn its sticker. Stars collected: <b>${total}</b> of ${TK.LIST.length * 3}.</p><div class="stickers">${TK.CHAPTERS.map((c, k) => `<figure class="${got[k] ? 'got' : ''}">${STICKER[c.sticker]}<figcaption>${esc(c.name)}</figcaption></figure>`).join('')}<figure class="${S.grad ? 'got' : ''}">${STICKER.hero}<figcaption>Help Desk Hero</figcaption></figure></div>`;
      }
      if (i === 2) body.innerHTML = `<div class="help"><h3>Controls</h3><ul><li><b>Walk:</b> arrow keys or WASD${isTouch ? ' (or the pad)' : ''}. Hold Shift to scurry.</li><li><b>Talk / use:</b> Space, Enter or Z${isTouch ? ' (or A)' : ''}.</li><li><b>Ticket guide:</b> L, or the Guide button at the top.</li><li><b>Menu:</b> Esc or M.</li><li><b>On the computer:</b> it works like Windows 11. Open apps from the desktop, taskbar or Start. The IT Wiki has every guide.</li><li><b>PowerShell:</b> Tab completes names, Up arrow repeats, Ctrl+C cancels a question.</li></ul>
        <h3>How a ticket works</h3><ol><li>Talk to a coworker with a <b>!</b> to get their ticket.</li><li>Read Kiwi's mini lesson.</li><li>Fix it at your computer (the pink one in the IT room) using AD Users &amp; Computers or PowerShell.</li><li>Press <b>Resolve ticket</b>, write a short note, and the grader checks the server itself.</li><li>Earn stars for fixing it, checking your work, and not touching anything else.</li></ol>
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
      <p class="lbl">Extra</p><div class="chips">${EXTRAS.map(([k, l]) => `<button data-ac="${k}">${l}</button>`).join('')}</div>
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
    W.npcs = NPCS.map(n => ({ id: n.id, name: n.name, spec: n.spec, x: n.x, y: n.y, dir: n.dir, home: n.dir, visible: true, show: n.show, chat: n.chat }));
    const p = S.player;
    W.player = W.newPlayer(p.spec, p.x, p.y, p.dir);
    if (W.occupied(p.x, p.y, W.player)) { W.player = W.newPlayer(p.spec, 24, 7, 'up'); }
    W.attract = false;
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
  $('#guide-btn').addEventListener('click', () => { if (!blocking()) openGuide(); });
  function openGuide() {
    const t = cur();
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
  window.MOCHI = { get S() { return S; }, CON, openConsole, TK, hud };
})();
