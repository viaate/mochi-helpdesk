// services.js: the Services console (services.msc) on DC01 and coworker PCs (unlocked by CompTIA A+).
// Looks like the real MMC snap-in: a list of every Windows service with Status, Startup Type and Log On As,
// an Extended view with "Stop the service" links, and a Properties dialog for the startup type.
// Changes go through SEC.svcStart / svcStop / svcRestart / svcSetStart (sec.js); looking stamps SEC.pcRead(..., 'svcs').
// onOpen(arg): a service name (like 'Spooler') selects it and opens its Properties.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect x="4" y="6" width="40" height="36" rx="6" fill="#eef1f6" stroke="#7d8696" stroke-width="1.5"/><rect x="4" y="6" width="40" height="8" rx="4" fill="#5b7fb5"/>
    <g fill="#8a94a6" stroke="#4d5566" stroke-width="1.2"><path d="M21 19.5h4l.6 2.6 2.3 1 2.3-1.4 2.8 2.8-1.4 2.3 1 2.3 2.6.6v4l-2.6.6-1 2.3 1.4 2.3-2.8 2.8-2.3-1.4-2.3 1-.6 2.6h-4l-.6-2.6-2.3-1-2.3 1.4-2.8-2.8 1.4-2.3-1-2.3-2.6-.6v-4l2.6-.6 1-2.3-1.4-2.3 2.8-2.8 2.3 1.4 2.3-1z"/></g><circle cx="23" cy="31.5" r="4" fill="#eef1f6" stroke="#4d5566" stroke-width="1.2"/>
    <g fill="#f2b33d" stroke="#9a6a12" stroke-width="1"><path d="M34.5 15.5h2.6l.4 1.6 1.4.6 1.4-.9 1.8 1.8-.9 1.4.6 1.4 1.6.4v2.6l-1.6.4-.6 1.4.9 1.4-1.8 1.8-1.4-.9-1.4.6-.4 1.6h-2.6l-.4-1.6-1.4-.6-1.4.9-1.8-1.8.9-1.4-.6-1.4-1.6-.4v-2.6l1.6-.4.6-1.4-.9-1.4 1.8-1.8 1.4.9 1.4-.6z"/></g><circle cx="35.8" cy="23" r="2.4" fill="#fff7e0" stroke="#9a6a12" stroke-width="1"/></svg>`;
  const G = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 1.8h2l.3 1.5 1.2.5 1.3-.8 1.4 1.4-.8 1.3.5 1.2 1.5.3v2l-1.5.3-.5 1.2.8 1.3-1.4 1.4-1.3-.8-1.2.5-.3 1.5H7l-.3-1.5-1.2-.5-1.3.8-1.4-1.4.8-1.3-.5-1.2-1.5-.3v-2l1.5-.3.5-1.2-.8-1.3 1.4-1.4 1.3.8 1.2-.5z" fill="#9aa3b2" stroke="#59606e" stroke-width=".8"/><circle cx="8" cy="8" r="2.1" fill="#f4f6f9" stroke="#59606e" stroke-width=".8"/></svg>';
  const TB = {
    back: '<svg viewBox="0 0 16 16"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fwd: '<svg viewBox="0 0 16 16"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    refresh: '<svg viewBox="0 0 16 16"><path d="M13 8a5 5 0 11-1.5-3.6M13 2.5v3h-3" fill="none" stroke="#2f7d32" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    props: '<svg viewBox="0 0 16 16"><rect x="2.5" y="2.5" width="11" height="11" rx="1.2" fill="#fff" stroke="#59606e"/><path d="M5 6h6M5 8.5h6M5 11h4" stroke="#59606e" stroke-linecap="round"/></svg>',
    help: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="#2f6fd6"/><path d="M6.4 6.4a1.7 1.7 0 113 1c-.6.5-1.4.7-1.4 1.7M8 11.4v.1" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></svg>',
    start: '<svg viewBox="0 0 16 16"><path d="M4.5 3l8 5-8 5z" fill="#2f9e44"/></svg>',
    stop: '<svg viewBox="0 0 16 16"><rect x="4" y="4" width="8" height="8" fill="#3b4250"/></svg>',
    pause: '<svg viewBox="0 0 16 16"><rect x="4" y="3.5" width="3" height="9" fill="#3b4250"/><rect x="9" y="3.5" width="3" height="9" fill="#3b4250"/></svg>',
    restart: '<svg viewBox="0 0 16 16"><rect x="2" y="4.5" width="5" height="7" fill="#3b4250"/><path d="M9 4l5 4-5 4z" fill="#2f9e44"/></svg>',
  };
  const LOCK = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="7" width="9" height="7" rx="1.2" fill="currentColor"/><path d="M5.5 7V5.2a2.5 2.5 0 015 0V7" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';
  const COLS = [['name', 'Name', 210], ['desc', 'Description', 260], ['status', 'Status', 70], ['start', 'Startup Type', 140], ['logon', 'Log On As', 110]];

  function mount(el, ctx) {
    const S = { sel: null, sort: { col: 'name', dir: 1 }, view: 'ext', w: null, busy: null, dlg: null };
    el.innerHTML = `<div class="sv" tabindex="-1">
      <div class="sv-menu">${['File', 'Action', 'View', 'Help'].map(m => `<button data-menu="${m}">${m}</button>`).join('')}</div>
      <div class="sv-tb"><button data-tb="back" title="Back" disabled>${TB.back}</button><button data-tb="fwd" title="Forward" disabled>${TB.fwd}</button><i class="sv-sep"></i>
        <button data-tb="refresh" title="Refresh">${TB.refresh}</button><button data-tb="props" title="Properties">${TB.props}</button><button data-tb="help" title="Help">${TB.help}</button><i class="sv-sep"></i>
        <button data-tb="start" title="Start Service">${TB.start}</button><button data-tb="stop" title="Stop Service">${TB.stop}</button><button data-tb="pause" title="Pause Service" disabled>${TB.pause}</button><button data-tb="restart" title="Restart Service">${TB.restart}</button></div>
      <div class="sv-body"><aside class="sv-tree"><button class="sv-node on">${G}<span>Services (Local)</span></button></aside>
        <section class="sv-pane"><header class="sv-ph">${G}<b>Services (Local)</b></header>
          <div class="sv-split"><div class="sv-ext"></div><div class="sv-tblwrap"><table class="sv-tbl"><thead></thead><tbody></tbody></table></div></div>
          <nav class="sv-tabs"><button data-view="ext">Extended</button><button data-view="std">Standard</button></nav></section></div>
      <div class="sv-modal" hidden></div>
      <div class="sv-lock" hidden><div class="sv-lockcard">${ICON}<h2>Services is locked</h2><p>Earn <b>CompTIA A+</b> at Byte Mart (the vending machine in the break room) to unlock it.</p><p class="sv-dim">Every Windows PC runs dozens of services in the background: printing, updates, antivirus, networking. A+ techs start, stop and fix them every day.</p></div></div>
    </div>`;
    const root = el.querySelector('.sv'), tbody = root.querySelector('tbody'), thead = root.querySelector('thead'), ext = root.querySelector('.sv-ext'), modal = root.querySelector('.sv-modal');
    const W = () => { const w = ctx.world(); if (w && window.SEC) SEC.ensure(w); return w; };
    const pc = () => { const w = W(); return w && w.pcs ? w.pcs[ctx.machine] : null; };
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    const list = () => { const p = pc(); return p ? SEC.svcsOf(p) : []; };
    const sel = () => list().find(s => s.id === S.sel) || null;
    const looked = () => { if (isOn() && pc()) SEC.pcRead(W(), ctx.machine, 'svcs', 'gui'); };
    const canStart = s => s && s.status !== 'Running';
    const canStop = s => s && s.status === 'Running' && !s.noStop;

    function sorted() {
      const c = S.sort.col, d = S.sort.dir;
      return list().slice().sort((a, b) => (String(a[c] || '').localeCompare(String(b[c] || ''), undefined, { sensitivity: 'base' }) || a.name.localeCompare(b.name)) * d);
    }
    function render() {
      const on = isOn();
      root.querySelector('.sv-lock').hidden = on;
      if (!on) return;
      if (S.w !== W()) { S.w = W(); S.sel = null; closeDlg(); }
      if (S.sel && !sel()) S.sel = null;
      root.querySelector('.sv-split').classList.toggle('std', S.view === 'std');
      root.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === S.view));
      thead.innerHTML = `<tr>${COLS.map(([k, l, wd]) => `<th data-col="${k}" style="width:${wd}px">${esc(l)}${S.sort.col === k ? `<span class="sv-ar">${S.sort.dir > 0 ? '▴' : '▾'}</span>` : ''}</th>`).join('')}</tr>`;
      tbody.innerHTML = sorted().map(s => `<tr data-id="${esc(s.id)}" class="${s.id === S.sel ? 'on' : ''}${s.bad ? ' sv-odd' : ''}" tabindex="-1">
        <td class="sv-nm">${G}<span>${esc(s.name)}</span></td><td class="sv-ds" title="${esc(s.desc)}">${esc(s.desc)}</td><td>${s.status === 'Running' ? 'Running' : ''}</td><td>${esc(s.start)}</td><td>${esc(s.logon)}</td></tr>`).join('');
      const s = sel();
      ext.innerHTML = s ? `<h3>${esc(s.name)}</h3>${canStop(s) ? '<p><button class="sv-lk" data-do="stop">Stop</button> the service</p>' : ''}${s.status === 'Running' && !s.noStop ? '<p><button class="sv-lk" data-do="restart">Restart</button> the service</p>' : ''}${canStart(s) ? '<p><button class="sv-lk" data-do="start">Start</button> the service</p>' : ''}
        <p class="sv-dh">Description:</p><p>${esc(s.desc)}</p>` : '<p class="sv-dim">Select an item to view its description.</p>';
      const b = n => root.querySelector(`[data-tb="${n}"]`);
      b('start').disabled = !canStart(s) || !!S.busy; b('stop').disabled = !canStop(s) || !!S.busy; b('restart').disabled = !canStop(s) || !!S.busy; b('props').disabled = !s;
      if (S.dlg && S.dlg.kind === 'props') fillProps();
    }

    // ---------- actions (with the little "Service Control" progress box, like the real one) ----------
    function act(kind, s) {
      if (!s || S.busy) return;
      const verb = { start: 'start', stop: 'stop', restart: 'restart' }[kind];
      if (kind === 'stop' && !canStop(s)) return;
      S.busy = kind; render();
      showModal(`<div class="sv-dlg sv-prog" role="dialog" aria-label="Service Control"><header>Service Control</header><div class="sv-dlgb"><p>Windows is attempting to ${verb} the following service on Local Computer...</p><p><b>${esc(s.name)}</b></p><div class="sv-bar"><i></i></div></div></div>`, true);
      setTimeout(() => {
        S.busy = null; hideModal(true);
        const fn = { start: SEC.svcStart, stop: SEC.svcStop, restart: SEC.svcRestart }[kind];
        const r = fn(W(), ctx.machine, s.id, 'gui');
        if (r && r.err) errDlg(`Windows could not ${verb} the ${s.name} service on Local Computer.`, `Error ${r.code}: ${r.msg}`);
        else if (ctx.changed) ctx.changed();
        render();
      }, kind === 'restart' ? 1300 : 900);
    }
    function showModal(html, keepProps) { modal.innerHTML = (keepProps && S.dlg && S.dlg.kind === 'props' ? '' : '') + html; modal.hidden = false; }
    function hideModal(soft) { if (soft && S.dlg && S.dlg.kind === 'props') { propsDlg(sel(), true); return; } modal.hidden = true; modal.innerHTML = ''; }
    function closeDlg() { S.dlg = null; modal.hidden = true; modal.innerHTML = ''; }
    function errDlg(head, line) {
      const back = S.dlg;
      modal.hidden = false;
      modal.insertAdjacentHTML('beforeend', `<div class="sv-dlg sv-err" role="alertdialog" aria-label="Services"><header>Services</header><div class="sv-dlgb"><div class="sv-erow"><i class="sv-x">✖</i><div><p>${esc(head)}</p><p>${esc(line)}</p></div></div><div class="sv-btns"><button class="sv-btn sv-pri" data-ok>OK</button></div></div></div>`);
      const box = modal.lastElementChild;
      box.querySelector('[data-ok]').focus();
      box.querySelector('[data-ok]').addEventListener('click', () => { box.remove(); if (!back) closeDlg(); });
    }

    // ---------- Properties dialog (General tab) ----------
    function propsDlg(s, keep) {
      if (!s) return;
      if (!keep) S.dlg = { kind: 'props', id: s.id, start: s.start, tab: 'gen' };
      modal.hidden = false;
      modal.innerHTML = `<div class="sv-dlg sv-props" role="dialog" aria-label="${esc(s.name)} Properties (Local Computer)"><header>${esc(s.name)} Properties (Local Computer)<button class="sv-xb" data-x aria-label="Close">✕</button></header>
        <nav class="sv-ptabs">${[['gen', 'General'], ['logon', 'Log On'], ['rec', 'Recovery'], ['dep', 'Dependencies']].map(([k, l]) => `<button data-ptab="${k}" class="${S.dlg.tab === k ? 'on' : ''}">${l}</button>`).join('')}</nav>
        <div class="sv-dlgb sv-pbody"></div>
        <div class="sv-btns"><button class="sv-btn sv-pri" data-pok>OK</button><button class="sv-btn" data-x>Cancel</button><button class="sv-btn" data-apply disabled>Apply</button></div></div>`;
      fillProps();
    }
    function fillProps() {
      const s = list().find(x => S.dlg && x.id === S.dlg.id); if (!s) { closeDlg(); return; }
      const body = modal.querySelector('.sv-pbody'); if (!body) return;
      modal.querySelectorAll('[data-ptab]').forEach(b => b.classList.toggle('on', b.dataset.ptab === S.dlg.tab));
      if (S.dlg.tab === 'gen') {
        body.innerHTML = `<dl class="sv-kv"><dt>Service name:</dt><dd>${esc(s.id)}</dd><dt>Display name:</dt><dd><input value="${esc(s.name)}" disabled></dd><dt>Description:</dt><dd><textarea disabled rows="3">${esc(s.desc)}</textarea></dd></dl>
          <p class="sv-lbl">Path to executable:</p><p class="sv-path">${esc(s.path)}</p>
          <label class="sv-row"><span>Startup type:</span><select data-start${s.noStop && /WinDefend|SecurityHealth/.test(s.id) ? ' disabled' : ''}>${SEC.SVC_START.map(v => `<option${v === S.dlg.start ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
          <hr><p class="sv-row"><span>Service status:</span><b>${s.status}</b></p>
          <div class="sv-sbtns"><button class="sv-btn" data-pdo="start"${canStart(s) && !S.busy ? '' : ' disabled'}>Start</button><button class="sv-btn" data-pdo="stop"${canStop(s) && !S.busy ? '' : ' disabled'}>Stop</button><button class="sv-btn" disabled>Pause</button><button class="sv-btn" disabled>Resume</button></div>
          <p class="sv-dim small">You can specify the start parameters that apply when you start the service from here.</p><label class="sv-row"><span>Start parameters:</span><input disabled></label>`;
      } else if (S.dlg.tab === 'logon') {
        body.innerHTML = `<p>Log on as:</p><label class="sv-row"><input type="radio" checked disabled> <span>${esc(s.logon === 'Local System' ? 'Local System account' : 'This account: NT AUTHORITY\\' + s.logon.replace(' ', ''))}</span></label><p class="sv-dim small">Services run as built-in accounts with only the rights they need. Never set a service to run as a real person's account.</p>`;
      } else if (S.dlg.tab === 'rec') {
        body.innerHTML = `<p>Select the computer's response if this service fails.</p><dl class="sv-kv"><dt>First failure:</dt><dd>Restart the Service</dd><dt>Second failure:</dt><dd>Restart the Service</dd><dt>Subsequent failures:</dt><dd>Take No Action</dd></dl>`;
      } else {
        const dep = { Spooler: ['HTTP Service', 'Remote Procedure Call (RPC)'], wuauserv: ['Remote Procedure Call (RPC)'], Netlogon: ['Workstation'], DBoostSvc: ['(none listed: the publisher didn\'t say)'] }[s.id] || ['Remote Procedure Call (RPC)'];
        body.innerHTML = `<p>Some services depend on other services, system drivers or load order groups.</p><p class="sv-lbl">${esc(s.name)} depends on these system components:</p><ul class="sv-dep">${dep.map(d => `<li>${G}${esc(d)}</li>`).join('')}</ul>`;
      }
      const ap = modal.querySelector('[data-apply]'); if (ap) ap.disabled = S.dlg.start === s.start;
    }
    function applyProps() {
      const s = list().find(x => S.dlg && x.id === S.dlg.id); if (!s) return;
      if (S.dlg.start !== s.start && SEC.svcSetStart(W(), ctx.machine, s.id, S.dlg.start, 'gui') && ctx.changed) ctx.changed();
      render();
    }

    // ---------- events ----------
    tbody.addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (!tr) return; S.sel = tr.dataset.id; render(); });
    tbody.addEventListener('dblclick', e => { const tr = e.target.closest('tr[data-id]'); if (!tr) return; S.sel = tr.dataset.id; render(); propsDlg(sel()); });
    tbody.addEventListener('contextmenu', e => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return; e.preventDefault(); S.sel = tr.dataset.id; render();
      const s = sel(), r = root.getBoundingClientRect();
      const items = [['start', 'Start', canStart(s)], ['stop', 'Stop', canStop(s)], ['pause', 'Pause', false], ['resume', 'Resume', false], ['restart', 'Restart', canStop(s)], null, ['refresh', 'Refresh', true], null, ['props', 'Properties', true], null, ['help', 'Help', true]];
      showModal(`<div class="sv-cm" style="left:${Math.min(e.clientX - r.left, r.width - 170)}px;top:${Math.min(e.clientY - r.top, r.height - 250)}px">${items.map(it => it ? `<button data-cm="${it[0]}"${it[2] ? '' : ' disabled'}>${it[1]}</button>` : '<hr>').join('')}</div>`);
      modal.classList.add('sv-clear');
    });
    thead.addEventListener('click', e => { const th = e.target.closest('th[data-col]'); if (!th) return; const c = th.dataset.col; S.sort = { col: c, dir: S.sort.col === c ? -S.sort.dir : 1 }; render(); });
    root.querySelector('.sv-tb').addEventListener('click', e => {
      const b = e.target.closest('[data-tb]'); if (!b || b.disabled) return;
      const k = b.dataset.tb;
      if (k === 'refresh') { render(); looked(); }
      else if (k === 'props') propsDlg(sel());
      else if (k === 'help') ctx.help && ctx.help('tools');
      else act(k, sel());
    });
    root.querySelector('.sv-menu').addEventListener('click', e => { const b = e.target.closest('[data-menu]'); if (!b) return; if (b.dataset.menu === 'Help') { if (ctx.help) ctx.help('tools'); } else if (b.dataset.menu === 'Action') { if (sel()) propsDlg(sel()); } else if (b.dataset.menu === 'View') { S.view = S.view === 'ext' ? 'std' : 'ext'; render(); } });
    root.querySelector('.sv-tabs').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) { S.view = b.dataset.view; render(); } });
    ext.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) act(b.dataset.do, sel()); });
    modal.addEventListener('click', e => {
      if (modal.classList.contains('sv-clear')) {
        const c = e.target.closest('[data-cm]'); modal.classList.remove('sv-clear'); closeDlg();
        if (!c || c.disabled) return;
        const k = c.dataset.cm;
        if (k === 'refresh') { render(); looked(); } else if (k === 'props') propsDlg(sel()); else if (k === 'help') { if (ctx.help) ctx.help('tools'); } else act(k, sel());
        return;
      }
      const t = e.target;
      if (t.closest('[data-x]')) { closeDlg(); return; }
      const pt = t.closest('[data-ptab]'); if (pt) { S.dlg.tab = pt.dataset.ptab; fillProps(); return; }
      if (t.closest('[data-apply]')) { applyProps(); fillProps(); return; }
      if (t.closest('[data-pok]')) { applyProps(); closeDlg(); return; }
      const pd = t.closest('[data-pdo]'); if (pd && !pd.disabled) { const s = list().find(x => S.dlg && x.id === S.dlg.id); if (S.dlg.start !== s.start) applyProps(); act(pd.dataset.pdo, s); }
    });
    modal.addEventListener('change', e => { if (e.target.matches('[data-start]') && S.dlg) { S.dlg.start = e.target.value; fillProps(); } });
    root.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !modal.hidden) { e.preventDefault(); closeDlg(); modal.classList.remove('sv-clear'); return; }
      if (e.key === 'F5') { e.preventDefault(); render(); looked(); return; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && modal.hidden) {
        e.preventDefault(); const l = sorted(), i = l.findIndex(s => s.id === S.sel), n = l[Math.max(0, Math.min(l.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (n) { S.sel = n.id; render(); const tr = tbody.querySelector('tr.on'); if (tr) tr.scrollIntoView({ block: 'nearest' }); }
      }
      if (e.key === 'Enter' && modal.hidden && sel()) { e.preventDefault(); propsDlg(sel()); }
    });

    render();
    return {
      render,
      closeDialogs() { closeDlg(); modal.classList.remove('sv-clear'); },
      onOpen(arg) {
        render(); looked();
        if (arg && isOn()) { const s = list().find(x => lc(x.id) === lc(arg) || lc(x.name) === lc(arg)); if (s) { S.sel = s.id; render(); propsDlg(s); const tr = tbody.querySelector('tr.on'); if (tr) tr.scrollIntoView({ block: 'center' }); } }
        root.focus({ preventScroll: true });
      },
      onFocus() { render(); },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.services = {
    title: 'Services', short: 'Services', icon: ICON, size: [0.82, 0.78], kind: 'System',
    keywords: ['services', 'services.msc', 'service', 'spooler', 'print spooler', 'windows update', 'wuauserv', 'start service', 'stop service', 'startup type', 'a+'],
    desktop: true, hidden: false, mount,
  };
})();
