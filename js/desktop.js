// desktop.js: a Windows 11 style desktop (Windows Server 2025 uses the same shell).
// Windows with title bars, a centered taskbar, a Start menu with search, and desktop icons.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const ICONS = {
    start: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="9.5" height="9.5" rx="1" fill="#1f86d9"/><rect x="12.5" y="2" width="9.5" height="9.5" rx="1" fill="#1a7ad0"/><rect x="2" y="12.5" width="9.5" height="9.5" rx="1" fill="#156fc6"/><rect x="12.5" y="12.5" width="9.5" height="9.5" rx="1" fill="#0f62b8"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="6.2" fill="none" stroke="#1a1a1a" stroke-width="1.8"/><path d="M14.6 14.6L20 20" stroke="#1a1a1a" stroke-width="1.8" stroke-linecap="round"/></svg>',
    aduc: '<svg viewBox="0 0 32 32"><path d="M3 8.5c0-1.1.9-2 2-2h7l2.4 2.6H27c1.1 0 2 .9 2 2V25c0 1.1-.9 2-2 2H5c-1.1 0-2-.9-2-2z" fill="#e8a822"/><path d="M3 12h26v13c0 1.1-.9 2-2 2H5c-1.1 0-2-.9-2-2z" fill="#ffc83d"/><circle cx="12.5" cy="16.5" r="2.8" fill="#2b6cb0"/><path d="M7.5 24.5c0-3 2.2-4.6 5-4.6s5 1.6 5 4.6z" fill="#2b6cb0"/><circle cx="20.5" cy="16" r="2.5" fill="#3d8bd9"/><path d="M16.2 24.5c.3-2.7 2.1-4.1 4.3-4.1 2.5 0 4.5 1.5 4.5 4.1z" fill="#3d8bd9"/></svg>',
    ps: '<svg viewBox="0 0 32 32"><path d="M8.6 5h20.2c1.1 0 1.8 1 1.5 2L24.9 25.8c-.3 1.3-1.5 2.2-2.8 2.2H3.2c-1.1 0-1.8-1-1.5-2L6.4 7.2C6.7 5.9 7.3 5 8.6 5z" fill="#2457a6"/><path d="M8.6 5h20.2c1.1 0 1.8 1 1.5 2l-1 3.4H5.6l.8-3.2C6.7 5.9 7.3 5 8.6 5z" fill="#2f69bd"/><path d="M9.5 11l6.5 5L8.5 21" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M15.5 22h6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>',
    wiki: '<svg viewBox="0 0 32 32"><rect x="5" y="3" width="22" height="26" rx="2.5" fill="#fff" stroke="#8a8a8a"/><rect x="5" y="3" width="22" height="6" rx="2.5" fill="#d9457f"/><rect x="5" y="7" width="22" height="2" fill="#d9457f"/><path d="M10 14h12M10 18h12M10 22h8" stroke="#9aa5b1" stroke-width="1.6" stroke-linecap="round"/><path d="M22.5 21.2c0-1.6 2.4-1.6 2.4 0 0-1.6 2.4-1.6 2.4 0 0 1.6-2.4 3.4-2.4 3.4s-2.4-1.8-2.4-3.4z" fill="#ff5f8f" transform="translate(-3 1)"/></svg>',
    bin: '<svg viewBox="0 0 32 32"><path d="M8 9h16l-1.6 18.2c-.1 1-1 1.8-2 1.8h-8.8c-1 0-1.9-.8-2-1.8z" fill="#dfe9f5" stroke="#7d8fa5"/><path d="M6.5 7.5h19" stroke="#7d8fa5" stroke-width="2" stroke-linecap="round"/><path d="M13 5h6" stroke="#7d8fa5" stroke-width="2" stroke-linecap="round"/><path d="M13 13l.6 11M19 13l-.6 11M16 13v11" stroke="#9fb1c6" stroke-width="1.2"/></svg>',
    wifi: '<svg viewBox="0 0 16 16"><path d="M1.5 6a9.5 9.5 0 0113 0M3.8 8.4a6.3 6.3 0 018.4 0M6 10.8a3 3 0 014 0" fill="none" stroke="#1a1a1a" stroke-width="1.2" stroke-linecap="round"/><circle cx="8" cy="13" r="1" fill="#1a1a1a"/></svg>',
    vol: '<svg viewBox="0 0 16 16"><path d="M2 6h2.5L8 3v10L4.5 10H2z" fill="none" stroke="#1a1a1a" stroke-width="1.1" stroke-linejoin="round"/><path d="M10.5 5.5a3.5 3.5 0 010 5M12.5 3.8a6 6 0 010 8.4" fill="none" stroke="#1a1a1a" stroke-width="1.1" stroke-linecap="round"/></svg>',
    chev: '<svg viewBox="0 0 16 16"><path d="M4 10l4-4 4 4" fill="none" stroke="#1a1a1a" stroke-width="1.2" stroke-linecap="round"/></svg>',
    power: '<svg viewBox="0 0 16 16"><path d="M8 1.8v6" stroke="#1a1a1a" stroke-width="1.3" stroke-linecap="round"/><path d="M4.6 4a5.5 5.5 0 106.8 0" fill="none" stroke="#1a1a1a" stroke-width="1.3" stroke-linecap="round"/></svg>',
    user: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#dfe3ea"/><circle cx="16" cy="12.5" r="5.5" fill="#8a94a6"/><path d="M6.5 26.5c1.6-5 5.2-7.2 9.5-7.2s7.9 2.2 9.5 7.2a14 14 0 01-19 0z" fill="#8a94a6"/></svg>',
    min: '<svg viewBox="0 0 10 10"><path d="M0 5h10" stroke="currentColor" stroke-width="1"/></svg>',
    max: '<svg viewBox="0 0 10 10"><rect x=".5" y=".5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" stroke-width="1"/></svg>',
    restore: '<svg viewBox="0 0 10 10"><rect x=".5" y="2.5" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1"/><path d="M2.5 2.5V1.8c0-.7.6-1.3 1.3-1.3h4.4c.7 0 1.3.6 1.3 1.3v4.4c0 .7-.6 1.3-1.3 1.3h-.7" fill="none" stroke="currentColor" stroke-width="1"/></svg>',
    close: '<svg viewBox="0 0 10 10"><path d="M.5.5l9 9M9.5.5l-9 9" stroke="currentColor" stroke-width="1"/></svg>',
  };

  function mount(root, opts) {
    const apps = opts.apps;
    root.classList.add('win11');
    root.innerHTML = `
      <div class="w11-desktop">
        <div class="w11-icons">
          <button class="w11-dicon" data-app="bin" tabindex="-1"><i>${ICONS.bin}</i><span>Recycle Bin</span></button>
          ${apps.filter(a => a.desktop).map(a => `<button class="w11-dicon" data-app="${a.id}"><i>${a.icon}</i><span>${esc(a.short || a.title)}</span></button>`).join('')}
        </div>
        <div class="w11-windows"></div>
        <div class="w11-layer"></div>
      </div>
      <div class="w11-start" hidden>
        <div class="w11-sbox">${ICONS.search}<input placeholder="Search for apps, settings, and documents" aria-label="Search" spellcheck="false" autocomplete="off"></div>
        <div class="w11-spinned">
          <div class="w11-sh"><b>Pinned</b><span class="w11-pill">All &gt;</span></div>
          <div class="w11-grid">${apps.map(a => `<button data-app="${a.id}"><i>${a.icon}</i><span>${esc(a.short || a.title)}</span></button>`).join('')}</div>
          <div class="w11-sh"><b>Recommended</b></div>
          <div class="w11-rec"></div>
        </div>
        <div class="w11-sresults" hidden></div>
        <div class="w11-sfoot"><span class="w11-me"><i>${ICONS.user}</i>${esc(opts.user || 'Administrator')}</span><span class="w11-pw"><button class="w11-power" aria-label="Power">${ICONS.power}</button><span class="w11-pmenu" hidden><button data-pw="signout">Sign out</button><button disabled>Shut down</button><button disabled>Restart</button></span></span></div>
      </div>
      <div class="w11-taskbar">
        <div class="w11-tcenter">
          <button class="w11-tb w11-startbtn" aria-label="Start" title="Start">${ICONS.start}</button>
          <button class="w11-tb w11-searchbtn" aria-label="Search" title="Search">${ICONS.search}</button>
          ${apps.map(a => `<button class="w11-tb w11-app" data-app="${a.id}" title="${esc(a.title)}" aria-label="${esc(a.title)}">${a.icon}<em></em></button>`).join('')}
        </div>
        <div class="w11-tray"><span class="w11-ti">${ICONS.chev}</span><span class="w11-ti">${ICONS.wifi}${ICONS.vol}</span><span class="w11-clock"><b></b><small></small></span></div>
      </div>`;
    const $ = s => root.querySelector(s);
    const desk = $('.w11-desktop'), winsEl = $('.w11-windows'), startEl = $('.w11-start'), sInput = $('.w11-sbox input');
    const W = {}; // id -> { el, body, x, y, w, h, max, min, mounted }
    let z = 10, active = null, cascade = 0;

    // ---------- clock ----------
    function tick() {
      const d = new Date();
      $('.w11-clock b').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      $('.w11-clock small').textContent = d.toLocaleDateString();
    }
    tick(); setInterval(tick, 20000);

    // ---------- windows ----------
    const small = () => desk.clientWidth < 720 || desk.clientHeight < 420;
    function fit(win) { // size a window from its app's preferred share of the desktop
      const dw = desk.clientWidth, dh = desk.clientHeight, [fw, fh] = win.app.size || [0.7, 0.75];
      win.w = Math.min(dw - 20, Math.round(dw * fw)); win.h = Math.min(dh - 20, Math.round(dh * fh));
      win.x = Math.max(8, Math.round((dw - win.w) / 2) - 40 + cascade * 28); win.y = Math.max(8, Math.round((dh - win.h) / 2) - 20 + cascade * 24);
      cascade = (cascade + 1) % 4; win.sized = true;
    }
    function place(win) {
      const el = win.el;
      if (!win.max && !small() && !win.sized) fit(win);
      if (win.max || small()) { el.classList.add('max'); el.style.left = '0px'; el.style.top = '0px'; el.style.width = '100%'; el.style.height = '100%'; }
      else { el.classList.remove('max'); el.style.left = win.x + 'px'; el.style.top = win.y + 'px'; el.style.width = win.w + 'px'; el.style.height = win.h + 'px'; }
      el.querySelector('.w11-wmax').innerHTML = win.max ? ICONS.restore : ICONS.max;
      el.querySelector('.w11-wmax').setAttribute('aria-label', win.max ? 'Restore' : 'Maximize');
    }
    function focus(id) {
      active = id;
      for (const k in W) W[k].el.classList.toggle('inactive', k !== id);
      if (id && W[id]) { W[id].el.style.zIndex = ++z; if (W[id].app.onFocus) W[id].app.onFocus(); }
      syncTaskbar();
    }
    function syncTaskbar() {
      root.querySelectorAll('.w11-app').forEach(b => {
        const w = W[b.dataset.app];
        b.classList.toggle('open', !!(w && w.open)); b.classList.toggle('active', !!(w && w.open && !w.min && active === b.dataset.app));
      });
    }
    function create(app) {
      const el = document.createElement('div');
      el.className = 'w11-win';
      el.innerHTML = `<div class="w11-wt"><i class="w11-wi">${app.icon}</i><span class="w11-wtitle">${esc(app.title)}</span><button class="w11-wbtn w11-wmin" aria-label="Minimize">${ICONS.min}</button><button class="w11-wbtn w11-wmax" aria-label="Maximize">${ICONS.max}</button><button class="w11-wbtn w11-wclose" aria-label="Close">${ICONS.close}</button></div><div class="w11-wb"></div><span class="w11-grip"></span>`;
      winsEl.appendChild(el);
      const win = { app, el, body: el.querySelector('.w11-wb'), w: 0, h: 0, x: 0, y: 0, max: false, min: false, open: false, sized: false };
      W[app.id] = win;
      el.addEventListener('pointerdown', () => { if (active !== app.id) focus(app.id); }, true);
      el.querySelector('.w11-wmin').addEventListener('click', () => minimize(app.id));
      el.querySelector('.w11-wmax').addEventListener('click', () => { win.max = !win.max; place(win); });
      el.querySelector('.w11-wclose').addEventListener('click', () => close(app.id));
      // drag by the title bar
      const bar = el.querySelector('.w11-wt');
      bar.addEventListener('dblclick', e => { if (e.target.closest('.w11-wbtn')) return; win.max = !win.max; place(win); });
      bar.addEventListener('pointerdown', e => {
        if (e.target.closest('.w11-wbtn') || e.button !== 0 || small()) return;
        const sx = e.clientX, sy = e.clientY;
        if (win.max) { // drag a maximized window: restore it under the pointer
          const r = desk.getBoundingClientRect(); win.max = false; win.x = Math.round(sx - r.left - win.w / 2); win.y = 0; place(win);
        }
        const ox = win.x, oy = win.y;
        bar.setPointerCapture(e.pointerId);
        const mv = ev => { win.x = Math.round(Math.min(desk.clientWidth - 80, Math.max(-win.w + 120, ox + ev.clientX - sx))); win.y = Math.round(Math.min(desk.clientHeight - 32, Math.max(0, oy + ev.clientY - sy))); place(win); };
        const up = () => { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
        bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
      });
      // resize from the bottom-right corner
      const grip = el.querySelector('.w11-grip');
      grip.addEventListener('pointerdown', e => {
        if (win.max || small()) return;
        e.preventDefault(); grip.setPointerCapture(e.pointerId);
        const sx = e.clientX, sy = e.clientY, ow = win.w, oh = win.h;
        const mv = ev => { win.w = Math.max(320, ow + ev.clientX - sx); win.h = Math.max(220, oh + ev.clientY - sy); place(win); };
        const up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up);
      });
      return win;
    }
    function open(id, arg) {
      if (id === 'bin') return;
      const app = apps.find(a => a.id === id); if (!app) return;
      closeStart();
      const win = W[id] || create(app);
      if (!win.mounted) { app.mount(win.body, api); win.mounted = true; }
      win.open = true; win.min = false; win.el.hidden = false; place(win); focus(id);
      if (app.onOpen) app.onOpen(arg);
      return win;
    }
    function minimize(id) { const w = W[id]; if (!w) return; w.min = true; w.el.hidden = true; const next = Object.keys(W).filter(k => W[k].open && !W[k].min).sort((a, b) => W[b].el.style.zIndex - W[a].el.style.zIndex)[0]; focus(next || null); }
    function close(id) { const w = W[id]; if (!w) return; w.open = false; w.min = false; w.el.hidden = true; if (w.app.onClose) w.app.onClose(); const next = Object.keys(W).filter(k => W[k].open && !W[k].min)[0]; focus(next || null); }
    // Snap a window to part of the screen (fractions of the desktop), like Windows Snap.
    function tile(id, fx, fy, fw, fh) {
      const w = W[id]; if (!w) return;
      const dw = desk.clientWidth, dh = desk.clientHeight;
      w.max = false; w.sized = true; w.x = Math.round(dw * fx); w.y = Math.round(dh * fy); w.w = Math.round(dw * fw); w.h = Math.round(dh * fh);
      place(w);
    }
    function setTitle(id, t) { const w = W[id]; if (w) w.el.querySelector('.w11-wtitle').textContent = t; }
    addEventListener('resize', () => { for (const k in W) if (W[k].open) place(W[k]); });

    // ---------- taskbar + start ----------
    root.querySelectorAll('.w11-app').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.app, w = W[id];
      if (!w || !w.open) return open(id);
      if (w.min) return open(id);
      if (active === id) return minimize(id);
      focus(id);
    }));
    function openStart(focusSearch) {
      startEl.hidden = false; renderRec(); sInput.value = ''; searchRender('');
      root.querySelector('.w11-startbtn').classList.add('on');
      setTimeout(() => sInput.focus(), 30);
    }
    function closeStart() { startEl.hidden = true; root.querySelector('.w11-pmenu').hidden = true; root.querySelector('.w11-startbtn').classList.remove('on'); }
    root.querySelector('.w11-startbtn').addEventListener('click', () => startEl.hidden ? openStart() : closeStart());
    root.querySelector('.w11-searchbtn').addEventListener('click', () => startEl.hidden ? openStart(true) : closeStart());
    startEl.addEventListener('click', e => {
      const a = e.target.closest('[data-app]'); if (a) { open(a.dataset.app, a.dataset.arg); return; }
      if (e.target.closest('.w11-power')) { const m = root.querySelector('.w11-pmenu'); m.hidden = !m.hidden; return; }
      if (e.target.closest('[data-pw="signout"]')) { closeStart(); opts.onSignOut && opts.onSignOut(); }
    });
    function renderRec() {
      const recs = (opts.recommended && opts.recommended()) || [];
      root.querySelector('.w11-rec').innerHTML = recs.map(r => `<button data-app="${r.app}" data-arg="${esc(r.arg || '')}"><i>${apps.find(a => a.id === r.app).icon}</i><span><b>${esc(r.title)}</b><small>${esc(r.sub || '')}</small></span></button>`).join('') || '<p class="w11-none">Your recently opened items will show up here.</p>';
    }
    function matches(q) {
      q = q.trim().toLowerCase(); if (!q) return [];
      return apps.filter(a => [a.title, a.short || ''].concat(a.keywords || []).some(k => k.toLowerCase().includes(q) || q.includes(k.toLowerCase()) && k.length > 2));
    }
    function searchRender(q) {
      const res = root.querySelector('.w11-sresults'), pin = root.querySelector('.w11-spinned');
      if (!q.trim()) { res.hidden = true; pin.hidden = false; return; }
      pin.hidden = true; res.hidden = false;
      const m = matches(q);
      res.innerHTML = m.length ? `<p class="w11-sh2">Best match</p>${m.map((a, i) => `<button data-app="${a.id}" class="${i ? '' : 'best'}"><i>${a.icon}</i><span><b>${esc(a.title)}</b><small>${esc(a.kind || 'App')}</small></span></button>`).join('')}`
        : `<p class="w11-none">No results for "${esc(q)}". Try "Active Directory", "dsa.msc", "PowerShell" or "wiki".</p>`;
    }
    sInput.addEventListener('input', () => searchRender(sInput.value));
    sInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { const m = matches(sInput.value)[0]; if (m) open(m.id); }
      if (e.key === 'Escape') { e.stopPropagation(); closeStart(); }
    });
    root.addEventListener('pointerdown', e => {
      if (!startEl.hidden && !e.target.closest('.w11-start, .w11-startbtn, .w11-searchbtn')) closeStart();
      if (!e.target.closest('.w11-dicon')) root.querySelectorAll('.w11-dicon.sel').forEach(d => d.classList.remove('sel'));
    });
    // desktop icons: click selects, double-click (or tap) opens
    root.querySelector('.w11-icons').addEventListener('click', e => {
      const d = e.target.closest('.w11-dicon'); if (!d) return;
      root.querySelectorAll('.w11-dicon').forEach(x => x.classList.toggle('sel', x === d));
      if (matchMedia('(pointer: coarse)').matches) open(d.dataset.app);
    });
    root.querySelector('.w11-icons').addEventListener('dblclick', e => { const d = e.target.closest('.w11-dicon'); if (d) open(d.dataset.app); });
    root.querySelector('.w11-icons').addEventListener('keydown', e => { const d = e.target.closest('.w11-dicon'); if (d && e.key === 'Enter') open(d.dataset.app); });

    const api = {
      open, close, minimize, focus, setTitle, closeStart, tile,
      layer: root.querySelector('.w11-layer'),
      isOpen: id => !!(W[id] && W[id].open && !W[id].min),
      active: () => active,
      startOpen: () => !startEl.hidden,
      win: id => W[id],
    };
    return api;
  }
  window.DESK = { mount, ICONS };
})();
