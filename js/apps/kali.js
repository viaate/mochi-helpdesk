// apps/kali.js: the Kali Linux virtual machine on DC01 (a Hyper-V VM in the story), opened from DC01's desktop.
// It looks like an Xfce desktop with a zsh terminal: the two-line Kali prompt, Tab completion, history, Ctrl+C, Ctrl+L,
// a nano editor and a cheat sheet. All the work is done by KALI.Shell in js/kali.js; this file is only the screen.
// The VM unlocks in chapter 10 (ctx.unlocked()). Until then it shows "turned off".
// API: render(), closeDialogs(), onOpen(arg): arg is a command to put at the prompt, paste(text).
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const two = n => String(n).padStart(2, '0');

  // An original icon: a terminal window with a prompt, and a little penguin peeking over it.
  const ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><defs><linearGradient id="klg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3f73"/><stop offset="1" stop-color="#141b33"/></linearGradient></defs>
    <rect x="3" y="9" width="42" height="34" rx="5" fill="url(#klg)" stroke="#0b1022" stroke-width="1.2"/><rect x="3" y="9" width="42" height="6" rx="3" fill="#3b5aa6"/>
    <circle cx="8" cy="12" r="1.2" fill="#ff7a8a"/><circle cx="12" cy="12" r="1.2" fill="#ffd166"/><circle cx="16" cy="12" r="1.2" fill="#6be3a0"/>
    <path d="M10 22l6 5-6 5" fill="none" stroke="#5ad1ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 34h11" stroke="#e8f0ff" stroke-width="3" stroke-linecap="round"/>
    <g transform="translate(31 3)"><ellipse cx="7" cy="12" rx="6.5" ry="8" fill="#1b1d24"/><ellipse cx="7" cy="13.5" rx="4.3" ry="6" fill="#fff"/><circle cx="5" cy="9" r="1" fill="#1b1d24"/><circle cx="9" cy="9" r="1" fill="#1b1d24"/><path d="M5.6 11l1.4 1.6 1.4-1.6z" fill="#ffb02e"/></g></svg>`;
  const I = {
    menu: '<svg viewBox="0 0 16 16"><path d="M2 3.5h12M2 8h12M2 12.5h12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    term: '<svg viewBox="0 0 16 16"><rect x="1.5" y="2.5" width="13" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M4 6l2.5 2L4 10M8 10.5h4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>',
    book: '<svg viewBox="0 0 16 16"><path d="M2 3c2-1 4-1 6 .5C10 2 12 2 14 3v10c-2-1-4-1-6 .5C6 12 4 12 2 13z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M8 3.5v10" stroke="currentColor" stroke-width="1.2"/></svg>',
    net: '<svg viewBox="0 0 16 16"><rect x="5.5" y="1.5" width="5" height="4" rx=".6" fill="none" stroke="currentColor" stroke-width="1.1"/><rect x="1.5" y="10.5" width="5" height="4" rx=".6" fill="none" stroke="currentColor" stroke-width="1.1"/><rect x="9.5" y="10.5" width="5" height="4" rx=".6" fill="none" stroke="currentColor" stroke-width="1.1"/><path d="M8 5.5v2.5M4 10.5V8h8v2.5" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>',
    x: '<svg viewBox="0 0 10 10"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" stroke-width="1.3"/></svg>',
  };
  // Keys a beginner will want, shown in the cheat sheet.
  const KEYS = [['Tab', 'Finish a file or command name for you. Press it twice to see the choices.'], ['↑ ↓', 'Bring back earlier commands.'], ['Ctrl+C', 'Stop a command that\'s still running (like ping).'],
    ['Ctrl+L', 'Clear the screen (same as clear).'], ['Ctrl+U', 'Delete what you typed.'], ['|', 'A pipe: send one command\'s output into the next one.'], ['>  >>', 'Save output to a file (> replaces it, >> adds to the end).']];

  function mount(el, ctx) {
    el.innerHTML = `<div class="kl">
      <div class="kl-panel">
        <button class="kl-pb kl-menu" title="Applications" aria-label="Applications">${I.menu}</button>
        <span class="kl-ws"><b class="on">1</b><b>2</b><b>3</b><b>4</b></span>
        <span class="kl-task on">${I.term}<span class="kl-task-t">kali@kali: ~</span></span>
        <span class="kl-sp"></span>
        <button class="kl-pb kl-cheatbtn" title="Kiwi's cheat sheet">${I.book}<span>Cheat sheet</span></button>
        <span class="kl-pi" title="eth0: 10.0.0.50 (Mochi Co office network)">${I.net}</span>
        <span class="kl-clock"></span>
      </div>
      <div class="kl-body">
        <div class="kl-term" tabindex="-1">
          <div class="kl-scroll"><div class="kl-out" aria-live="polite"></div>
            <div class="kl-line"><div class="kl-p1"></div><div class="kl-p2"><span class="kl-p2p"></span><input class="kl-in" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Kali Linux command"></div></div>
          </div>
          <div class="kl-nano" hidden>
            <div class="kn-top"><span>GNU nano 8.3</span><span class="kn-name"></span><span class="kn-mod"></span></div>
            <textarea class="kn-ta" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
            <div class="kn-msg"></div>
            <div class="kn-keys"><button data-kn="save"><b>^O</b> Write Out</button><button data-kn="exit"><b>^X</b> Exit</button><button data-kn="cut"><b>^K</b> Cut line</button><span class="kn-ask" hidden><button data-kn="yes"><b>Y</b> Yes</button><button data-kn="no"><b>N</b> No</button><button data-kn="cancel"><b>^C</b> Cancel</button></span></div>
          </div>
        </div>
        <aside class="kl-cheat" hidden></aside>
      </div>
      <div class="kl-lock" hidden><div class="kl-lockcard"><i>${ICON}</i><h2>kali-linux</h2><p class="kl-lk1">The virtual machine is turned off.</p>
        <p>Kiwi is still setting this one up. It switches on in <b>Chapter 10</b>, when you become a <b>Threat Hunter</b>. Or earn <b>CompTIA Linux+</b> at Byte Mart, the vending machine in the break room, and Kiwi turns it on for you.</p><p class="kl-lk2">Kali Linux is what security teams use to check networks, files and traffic.</p></div></div>
    </div>`;
    const $ = s => el.querySelector(s);
    const root = $('.kl'), term = $('.kl-term'), scroll = $('.kl-scroll'), out = $('.kl-out'), inp = $('.kl-in'), p1 = $('.kl-p1'), p2 = $('.kl-p2p'), line = $('.kl-line');
    const cheat = $('.kl-cheat'), lock = $('.kl-lock'), nano = $('.kl-nano'), ta = $('.kn-ta');
    let sh = null, fresh = true, busy = false, hi = 0, draft = '', lastTab = 0;
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    const setTitle = t => { if (ctx.setTitle) ctx.setTitle(t); $('.kl-task-t').textContent = t; };

    // ---------- printing ----------
    function lineEl(x, cls) {
      const d = document.createElement('div'); d.className = 'kl-l' + (cls ? ' ' + cls : '');
      if (Array.isArray(x)) { for (const [t, c] of x) { const s = document.createElement('span'); if (c) s.className = c; s.textContent = t; d.appendChild(s); } if (!x.length || x.every(p => !p[0])) d.textContent = ' '; }
      else d.textContent = x === '' ? ' ' : String(x);
      return d;
    }
    function print(x, cls) {
      const parts = typeof x === 'string' && x.includes('\n') ? x.split('\n') : [x];
      for (const p of parts) out.appendChild(lineEl(p, cls));
      while (out.children.length > 1500) out.firstChild.remove();
      toBottom();
    }
    const toBottom = () => { scroll.scrollTop = scroll.scrollHeight; };
    const promptHTML = () => {
      const p = sh ? sh.prompt() : { user: 'kali', host: 'kali', path: '~' };
      return [`<span class="kp-l">┌──(</span><span class="kp-u">${esc(p.user)}㉿${esc(p.host)}</span><span class="kp-l">)-[</span><span class="kp-d">${esc(p.path)}</span><span class="kp-l">]</span>`,
        `<span class="kp-l">└─</span><span class="kp-u">$</span> `];
    };
    function showPrompt() { const [a, b] = promptHTML(); p1.innerHTML = a; p2.innerHTML = b; setTitle(`kali@kali: ${sh ? sh.prompt().path : '~'}`); }
    function echo(cmd, extra) {
      const [a, b] = promptHTML();
      const d1 = document.createElement('div'); d1.className = 'kl-l kl-echo'; d1.innerHTML = a;
      const d2 = document.createElement('div'); d2.className = 'kl-l kl-echo'; d2.innerHTML = b; const c = document.createElement('span'); c.className = 'kl-cmd'; c.textContent = cmd + (extra || ''); d2.appendChild(c);
      out.appendChild(d1); out.appendChild(d2); toBottom();
    }

    // ---------- nano ----------
    let ed = null; // { res, saved, canWrite, name }
    function edit(path, text, canWrite) {
      return new Promise(res => {
        ed = { res, saved: null, base: text, canWrite, name: path };
        $('.kn-name').textContent = path; ta.value = text; ta.readOnly = false; mark();
        msg(canWrite ? '' : '[ This file is read-only. You can look, but you can\'t save. ]');
        $('.kn-ask').hidden = true; nano.hidden = false; line.hidden = true;
        setTimeout(() => { ta.focus(); ta.setSelectionRange(0, 0); ta.scrollTop = 0; }, 20);
      });
    }
    const dirty = () => ed && ta.value !== (ed.saved != null ? ed.saved : ed.base);
    const mark = () => { $('.kn-mod').textContent = dirty() ? 'Modified' : ''; };
    const msg = t => { $('.kn-msg').textContent = t; };
    function nanoSave() {
      if (!ed) return false;
      if (!ed.canWrite) { msg(`[ Error writing ${ed.name}: Permission denied ]`); return false; }
      ed.saved = ta.value; mark(); const n = ta.value ? ta.value.replace(/\n$/, '').split('\n').length : 0; msg(`[ Wrote ${n} line${n === 1 ? '' : 's'} ]`); return true;
    }
    function nanoExit(force) {
      if (!ed) return;
      if (!force && dirty() && ed.canWrite) { $('.kn-ask').hidden = false; msg('Save modified buffer?  (Y = yes, N = no, Ctrl+C = cancel)'); ed.asking = true; return; }
      const r = ed.res, v = ed.saved; ed = null; nano.hidden = true; line.hidden = false; r(v); setTimeout(focusIn, 20);
    }
    function nanoAnswer(k) {
      if (!ed || !ed.asking) return false;
      ed.asking = false; $('.kn-ask').hidden = true;
      if (k === 'yes') { if (nanoSave()) nanoExit(true); return true; }
      if (k === 'no') { nanoExit(true); return true; }
      msg('[ Cancelled ]'); ta.focus(); return true;
    }
    function cutLine() {
      const v = ta.value, s = ta.selectionStart, a = v.lastIndexOf('\n', s - 1) + 1; let b = v.indexOf('\n', s); b = b < 0 ? v.length : b + 1;
      ta.value = v.slice(0, a) + v.slice(b); ta.setSelectionRange(a, a); mark();
    }
    ta.addEventListener('input', mark);
    ta.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if (ed && ed.asking) { e.preventDefault(); if (k === 'y') nanoAnswer('yes'); else if (k === 'n') nanoAnswer('no'); else if (k === 'escape' || (e.ctrlKey && k === 'c')) nanoAnswer('cancel'); return; }
      if (e.ctrlKey && k === 'o') { e.preventDefault(); nanoSave(); }
      else if (e.ctrlKey && k === 'x') { e.preventDefault(); nanoExit(); }
      else if (e.ctrlKey && k === 's') { e.preventDefault(); nanoSave(); }
      else if (e.ctrlKey && k === 'k') { e.preventDefault(); cutLine(); }
      else if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('\t', s, ta.selectionEnd, 'end'); mark(); }
    });
    $('.kn-keys').addEventListener('click', e => {
      const b = e.target.closest('[data-kn]'); if (!b) return;
      const k = b.dataset.kn;
      if (k === 'save') nanoSave(); else if (k === 'exit') nanoExit(); else if (k === 'cut') cutLine(); else nanoAnswer(k);
      if (ed) ta.focus();
    });

    // ---------- the shell ----------
    function boot() {
      fresh = false; out.innerHTML = '';
      sh = new window.KALI.Shell({ world: ctx.world, print, clear: () => { out.innerHTML = ''; }, exit: () => { fresh = true; setTimeout(() => ctx.close && ctx.close(), 0); }, edit, changed: () => { if (ctx.changed) ctx.changed(); }, fast: false });
      const d = new Date(Date.now() - 86400000);
      print('Linux kali 6.12.20-amd64 #1 SMP PREEMPT_DYNAMIC Kali 6.12.20-1kali1 (2026-11-02) x86_64', '');
      print('');
      print('The programs included with the Kali GNU/Linux system are free software;', '');
      print('the exact distribution terms for each program are described in the', '');
      print('individual files in /usr/share/doc/*/copyright.', '');
      print('');
      print('Kali GNU/Linux comes with ABSOLUTELY NO WARRANTY, to the extent', '');
      print('permitted by applicable law.', '');
      print(`Last login: ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${String(d.getDate()).padStart(2)} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())} 2026 on tty1`, '');
      print([['♡ Tip from Kiwi (not part of Kali): type ', 'k-tip'], ['ls', 'k-tip k-b'], [' and press Enter to look around, ', 'k-tip'], ['help', 'k-tip k-b'], [' for my command list, or open the Cheat sheet (top right).', 'k-tip']]);
      print('');
      hi = 0; showPrompt();
    }
    async function submit() {
      if (busy || !sh) return;
      const cmd = inp.value; inp.value = ''; draft = ''; lastTab = 0;
      echo(cmd);
      const w = ctx.world(), before = w && w.log ? w.log.length : 0;
      busy = true; root.classList.add('busy');
      try { await sh.run(cmd); } catch (e) { print('zsh: ' + (e && e.message || e), 'k-err'); }
      busy = false; root.classList.remove('busy');
      hi = sh.hist.length;
      showPrompt(); toBottom();
      const w2 = ctx.world();
      if (w2 && w2.log && w2.log.length !== before && ctx.changed) ctx.changed(); // reads count for "Checked your work", so save them
      if (!nano.hidden) return;
      focusIn();
    }
    function complete() {
      const pos = inp.selectionStart ?? inp.value.length, left = inp.value.slice(0, pos), right = inp.value.slice(pos);
      const r = sh.complete(left);
      if (r.line !== left) { inp.value = r.line + right; inp.setSelectionRange(r.line.length, r.line.length); lastTab = 0; return; }
      if (!r.list.length) return;
      const now = Date.now();
      if (now - lastTab < 900 || r.list.length <= 40) { echo(inp.value); print(cols(r.list), 'k-dim'); }
      lastTab = now;
    }
    function cols(list) {
      const wd = Math.max(...list.map(s => s.length)) + 2, per = Math.max(1, Math.floor(76 / wd));
      const rows = [];
      for (let i = 0; i < list.length; i += per) rows.push(list.slice(i, i + per).map(s => s.padEnd(wd)).join('').trimEnd());
      return rows.join('\n');
    }
    inp.addEventListener('keydown', e => {
      const k = e.key;
      if (e.ctrlKey && (k === 'c' || k === 'C')) {
        if (window.getSelection().toString()) return; // let the browser copy selected text
        e.preventDefault();
        if (busy) sh.interrupt(); // the running command prints its own ^C
        else { echo(inp.value, '^C'); inp.value = ''; hi = sh ? sh.hist.length : 0; }
        return;
      }
      if (e.ctrlKey && (k === 'l' || k === 'L')) { e.preventDefault(); out.innerHTML = ''; return; }
      if (e.ctrlKey && (k === 'u' || k === 'U')) { e.preventDefault(); inp.value = ''; return; }
      if (k === 'Enter') { e.preventDefault(); submit(); return; }
      if (k === 'Tab') { e.preventDefault(); if (!busy && sh) complete(); return; }
      if (k === 'ArrowUp' || k === 'ArrowDown') {
        if (!sh || busy) return;
        e.preventDefault();
        const h = sh.hist;
        if (hi === h.length) draft = inp.value;
        hi = Math.max(0, Math.min(h.length, hi + (k === 'ArrowUp' ? -1 : 1)));
        inp.value = hi === h.length ? draft : h[hi];
        setTimeout(() => inp.setSelectionRange(inp.value.length, inp.value.length), 0);
      }
    });
    function focusIn() { if (!nano.hidden) { ta.focus(); return; } if (!window.getSelection().toString()) inp.focus({ preventScroll: true }); }
    term.addEventListener('mouseup', () => { if (nano.hidden && !window.getSelection().toString()) inp.focus({ preventScroll: true }); });

    // ---------- cheat sheet ----------
    function cheatHTML() {
      const K = window.KALI, H = K.HELP || {};
      return `<div class="kc-head"><b>Kiwi's Linux cheat sheet</b><button class="kc-x" aria-label="Close">${I.x}</button></div>
        <p class="kc-tip">Click a command to put it at the prompt. Fill in the CAPITAL words, then press Enter.</p>
        ${K.GROUPS.map(([g, list]) => `<h4>${esc(g)}</h4><ul>${list.filter(c => H[c]).map(c => `<li><button data-kc="${esc(c)} " title="Put ${esc(c)} at the prompt"><code>${esc(H[c][0])}</code></button><span>${esc(H[c][1])}</span></li>`).join('')}</ul>`).join('')}
        <h4>Handy keys</h4><ul class="kc-keys">${KEYS.map(([a, b]) => `<li><kbd>${esc(a)}</kbd><span>${esc(b)}</span></li>`).join('')}</ul>
        <h4>The rule</h4><p class="kc-rule">Only scan and test what Mochi Co. owns: <b>10.0.0.0/24</b>. It's all in <code>scope.txt</code>.</p>`;
    }
    $('.kl-cheatbtn').addEventListener('click', () => { cheat.hidden = !cheat.hidden; $('.kl-cheatbtn').classList.toggle('on', !cheat.hidden); if (!cheat.hidden) cheat.innerHTML = cheatHTML(); toBottom(); focusIn(); });
    cheat.addEventListener('click', e => {
      if (e.target.closest('.kc-x')) { cheat.hidden = true; $('.kl-cheatbtn').classList.remove('on'); toBottom(); focusIn(); return; }
      const b = e.target.closest('[data-kc]'); if (b) paste(b.dataset.kc, true);
    });
    $('.kl-menu').addEventListener('click', () => { if (ctx.toast) ctx.toast('This training VM only has the terminal. That\'s where the real work happens!'); focusIn(); });

    function paste(text, quiet) {
      if (!isOn()) return;
      if (!nano.hidden) { const s = ta.selectionStart; ta.setRangeText(text, s, ta.selectionEnd, 'end'); mark(); ta.focus(); return; }
      inp.value = text; inp.focus(); inp.setSelectionRange(text.length, text.length);
      if (!quiet && ctx.toast) ctx.toast('It\'s at the Kali prompt. Read it, then press Enter.');
    }

    // ---------- clock ----------
    const tick = () => { const d = new Date(); $('.kl-clock').textContent = `${two(d.getHours())}:${two(d.getMinutes())}`; };
    tick(); const clock = setInterval(() => { if (!el.isConnected) { clearInterval(clock); return; } tick(); }, 15000);

    let wref = null;
    function render() {
      const on = isOn();
      lock.hidden = on; $('.kl-panel').hidden = !on; $('.kl-body').hidden = !on;
      if (!on) { setTitle('kali-linux on DC01 - Virtual Machine Connection'); return; }
      // A new ticket, a server reset or a checkpoint swaps the whole world: the VM starts over too.
      const w = ctx.world();
      if (w !== wref) { if (wref && !busy) fresh = true; wref = w; }
      if ((fresh || !sh) && !busy) { if (ed) { const r = ed.res; ed = null; nano.hidden = true; line.hidden = false; r(null); } boot(); }
      else if (!busy) showPrompt();
      if (!cheat.hidden) cheat.innerHTML = cheatHTML();
    }
    render();
    return {
      render,
      closeDialogs() { /* nano stays open with the window, like a real terminal */ },
      paste,
      onOpen(arg) {
        render();
        if (typeof arg === 'string' && arg && isOn()) paste(arg, true);
        setTimeout(focusIn, 40);
      },
      onFocus() { setTimeout(focusIn, 20); },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.kali = {
    title: 'Kali Linux (VM)',
    short: 'Kali Linux',
    icon: ICON,
    size: [0.72, 0.78],
    kind: 'Virtual machine',
    keywords: ['kali', 'kali linux', 'linux', 'vm', 'virtual machine', 'terminal', 'bash', 'zsh', 'nmap', 'ping', 'tcpdump', 'sha256sum', 'hash', 'grep', 'hyper-v'],
    desktop: true,
    hidden: false,
    mount,
  };
})();
