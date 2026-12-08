// apps/dhcp.js: the DHCP console (dhcpmgmt.msc) on DC01. Chapter 14, "Name that host" (Network Administrator).
// Looks like the real MMC snap-in: DHCP > dc01.mochi.local > IPv4 > Scope [10.0.0.0] Mochi Co LAN > Address Pool, Address Leases,
// Reservations and Scope Options. Leases can be picked with Ctrl / Shift + click and deleted; the scope's Properties set its range and
// lease duration; Display Statistics shows how full it is; Address Pool takes exclusion ranges.
// The data and every change live in window.DNS (js/dns.js, the DHCP half). Looking at the scope or anything inside it stamps DNS.readScope.
// The scope itself can't be deleted here (on purpose). Shares css/apps/dns.css with DNS Manager.
// onOpen(arg): 'scope', 'pool', 'leases', 'res' or 'options'.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const pad = n => String(n).padStart(2, '0');
  const fmtDate = t => { const d = new Date(t), h = d.getHours(); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${(h + 11) % 12 + 1}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${h < 12 ? 'AM' : 'PM'}`; };
  const ipCmp = (a, b) => { const A = /^\d+(\.\d+){3}$/.test(a), B = /^\d+(\.\d+){3}$/.test(b); if (A && B) { const n = s => s.split('.').reduce((x, y) => x * 256 + +y, 0); return n(a) - n(b); } return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true }); };
  const svg = b => `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">${b}</svg>`;
  const DAY = 86400000, HOUR = 3600000, MIN = 60000;
  const ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect x="16" y="3" width="16" height="22" rx="2.5" fill="#e9edf3" stroke="#6f7a8a" stroke-width="1.5"/><rect x="19.5" y="7" width="9" height="2.5" rx="1" fill="#7d8899"/><rect x="19.5" y="12" width="9" height="2.5" rx="1" fill="#7d8899"/><circle cx="21" cy="20.5" r="1.4" fill="#3fb950"/>
    <path d="M24 25v6M8 31h32M8 31v4.5M24 31v4.5M40 31v4.5" fill="none" stroke="#2f7ed8" stroke-width="2.2" stroke-linecap="round"/>
    <rect x="3" y="35.5" width="10" height="8.5" rx="1.6" fill="#f2b33d" stroke="#9a6a12"/><rect x="19" y="35.5" width="10" height="8.5" rx="1.6" fill="#f2b33d" stroke="#9a6a12"/><rect x="35" y="35.5" width="10" height="8.5" rx="1.6" fill="#f2b33d" stroke="#9a6a12"/></svg>`;
  const I = {
    dhcp: svg('<rect x="5" y="1.5" width="6" height="7" rx="1" fill="#e9edf3" stroke="#59606e" stroke-width=".8"/><path d="M8 8.5v2.5M3 11h10M3 11v1.5M8 11v1.5M13 11v1.5" fill="none" stroke="#2f7ed8" stroke-width="1"/><rect x="1.5" y="12.5" width="3" height="2.5" fill="#f2b33d"/><rect x="6.5" y="12.5" width="3" height="2.5" fill="#f2b33d"/><rect x="11.5" y="12.5" width="3" height="2.5" fill="#f2b33d"/>'),
    server: svg('<rect x="4" y="1.5" width="8" height="13" rx="1" fill="#e9edf3" stroke="#59606e" stroke-width=".8"/><path d="M5.8 4h4.4M5.8 6h4.4" stroke="#7d8899" stroke-width="1"/><circle cx="6.2" cy="12.2" r=".9" fill="#3fb950"/>'),
    v4: svg('<rect x="1.5" y="3.5" width="13" height="9" rx="1.5" fill="#2f7ed8"/><text x="8" y="10.6" font-size="6.2" text-anchor="middle" fill="#fff" font-family="Segoe UI, sans-serif" font-weight="700">IPv4</text>'),
    v6: svg('<rect x="1.5" y="3.5" width="13" height="9" rx="1.5" fill="#6b7a8c"/><text x="8" y="10.6" font-size="6.2" text-anchor="middle" fill="#fff" font-family="Segoe UI, sans-serif" font-weight="700">IPv6</text>'),
    folder: svg('<path d="M1.5 4.5V13a1 1 0 001 1h11a1 1 0 001-1V6a1 1 0 00-1-1H7.4L6 3.5H2.5a1 1 0 00-1 1z" fill="#f4c542" stroke="#b8891a" stroke-width=".8"/>'),
    scope: svg('<path d="M1.5 4.5V13a1 1 0 001 1h11a1 1 0 001-1V6a1 1 0 00-1-1H7.4L6 3.5H2.5a1 1 0 00-1 1z" fill="#f4c542" stroke="#b8891a" stroke-width=".8"/><circle cx="11.5" cy="11.5" r="3" fill="#2f9e44"/><path d="M10.2 11.6l1 1 1.8-2" fill="none" stroke="#fff" stroke-width=".9"/>'),
    scopeOff: svg('<path d="M1.5 4.5V13a1 1 0 001 1h11a1 1 0 001-1V6a1 1 0 00-1-1H7.4L6 3.5H2.5a1 1 0 00-1 1z" fill="#f4c542" stroke="#b8891a" stroke-width=".8"/><circle cx="11.5" cy="11.5" r="3" fill="#c42b1c"/><path d="M11.5 9.8v3.2M10.2 11.8l1.3 1.3 1.3-1.3" fill="none" stroke="#fff" stroke-width=".9"/>'),
    pool: svg('<rect x="2" y="3" width="12" height="10" rx="1" fill="#fff" stroke="#59606e" stroke-width=".8"/><path d="M4 6h8M4 8h8M4 10h5" stroke="#2f7ed8" stroke-width="1"/>'),
    lease: svg('<rect x="4.5" y="1.5" width="7" height="13" rx="1.5" fill="#fff" stroke="#59606e" stroke-width=".8"/><rect x="6" y="3.5" width="4" height="7" fill="#cfe3ff"/><circle cx="8" cy="12.4" r=".8" fill="#59606e"/>'),
    res: svg('<rect x="4.5" y="1.5" width="7" height="13" rx="1.5" fill="#fff" stroke="#59606e" stroke-width=".8"/><rect x="6" y="3.5" width="4" height="7" fill="#cfe3ff"/><path d="M9.5 9.5h4.5v4.5H9.5z" fill="#f2b33d" stroke="#9a6a12" stroke-width=".6"/>'),
    opt: svg('<rect x="2" y="2" width="12" height="12" rx="1" fill="#fff" stroke="#59606e" stroke-width=".8"/><path d="M4.5 5.5h7M4.5 8h7M4.5 10.5h4" stroke="#59606e" stroke-width=".9"/><circle cx="12" cy="12" r="2.4" fill="#8a94a6"/>'),
    excl: svg('<rect x="2" y="3" width="12" height="10" rx="1" fill="#fff" stroke="#59606e" stroke-width=".8"/><path d="M5 5.5l6 5M11 5.5l-6 5" stroke="#c42b1c" stroke-width="1.2"/>'),
  };
  const TB = {
    back: svg('<path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    fwd: svg('<path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    refresh: svg('<path d="M13 8a5 5 0 11-1.5-3.6M13 2.5v3h-3" fill="none" stroke="#2f7d32" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    props: svg('<rect x="2.5" y="2.5" width="11" height="11" rx="1.2" fill="#fff" stroke="#59606e"/><path d="M5 6h6M5 8.5h6M5 11h4" stroke="#59606e" stroke-linecap="round"/>'),
    del: svg('<path d="M4 4l8 8M12 4l-8 8" stroke="#c42b1c" stroke-width="2" stroke-linecap="round"/>'),
    help: svg('<circle cx="8" cy="8" r="6" fill="#2f6fd6"/><path d="M6.4 6.4a1.7 1.7 0 113 1c-.6.5-1.4.7-1.4 1.7M8 11.4v.1" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>'),
  };
  const COLS = {
    list: [['name', 'Name', 280]],
    v4: [['name', 'Contents of DHCP Server', 280], ['status', 'Status', 110], ['desc', 'Description', 280]],
    scope: [['name', 'Contents of Scope', 280]],
    pool: [['a', 'Start IP Address', 140], ['b', 'End IP Address', 140], ['desc', 'Description', 280]],
    leases: [['ip', 'Client IP Address', 130], ['name', 'Name', 170], ['exp', 'Lease Expiration', 175], ['type', 'Type', 60], ['uid', 'Unique ID', 130], ['desc', 'Description', 240]],
    res: [['name', 'Reservations', 200], ['uid', 'Unique ID', 140], ['desc', 'Description', 320]],
    opt: [['name', 'Option Name', 190], ['vendor', 'Vendor', 90], ['value', 'Value', 200], ['pol', 'Policy Name', 100]],
  };
  const IN_SCOPE = ['scope', 'pool', 'leases', 'res', 'opt'];

  function mount(el, ctx) {
    const S = { node: 'v4', sel: [], anchor: null, sort: null, open: { root: 1, server: 1, v4: 1, scope: 1 }, w: null, dlg: null, menu: false, then: null, rows: [] };
    el.innerHTML = `<div class="dn-app dn-dh" tabindex="-1">
      <div class="dn-menu">${['File', 'Action', 'View', 'Help'].map(m => `<button data-menu="${m}">${m}</button>`).join('')}</div>
      <div class="dn-tb"><button data-tb="back" title="Back" disabled>${TB.back}</button><button data-tb="fwd" title="Forward" disabled>${TB.fwd}</button><i class="dn-sep"></i>
        <button data-tb="del" title="Delete">${TB.del}</button><button data-tb="props" title="Properties">${TB.props}</button><button data-tb="refresh" title="Refresh">${TB.refresh}</button><i class="dn-sep"></i><button data-tb="help" title="Help">${TB.help}</button></div>
      <div class="dn-body"><aside class="dn-tree" aria-label="Console tree"></aside>
        <section class="dn-pane"><div class="dn-tblwrap"><table class="dn-tbl"><thead></thead><tbody></tbody></table></div><div class="dn-info" hidden></div></section></div>
      <div class="dn-status"></div>
      <div class="dn-modal" hidden></div><div class="dn-mbox" hidden></div>
      <div class="dn-lock" hidden><div class="dn-lockcard">${ICON}<h2>DHCP</h2><p>Opens in <b>chapter 14</b> (Name that host).</p><p class="dn-dim">DHCP lends addresses to phones, tills and tablets so they can join the network. Each loan is a lease. When the pool runs dry, new devices get nothing.</p></div></div>
    </div>`;
    const root = el.querySelector('.dn-app'), treeEl = root.querySelector('.dn-tree'), thead = root.querySelector('thead'), tbody = root.querySelector('tbody'),
      wrap = root.querySelector('.dn-tblwrap'), info = root.querySelector('.dn-info'), status = root.querySelector('.dn-status'),
      modal = root.querySelector('.dn-modal'), mbox = root.querySelector('.dn-mbox'), lock = root.querySelector('.dn-lock'), body = root.querySelector('.dn-body');
    const D = () => window.DNS;
    const W = () => { const w = ctx.world(); if (w && D()) D().ensure(w); return w; };
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    const changed = () => { if (ctx.changed) ctx.changed(); };
    const sc = () => D().scope(W());
    const q = sel => modal.querySelector(sel);
    const val = f => { const i = q(`[data-f="${f}"]`); return i ? String(i.value == null ? '' : i.value) : ''; };
    const setVal = (f, v) => { const i = q(`[data-f="${f}"]`); if (i) i.value = v; };
    const chk = f => { const i = q(`[data-f="${f}"]`); return !!(i && i.checked); };
    const focusF = f => { const i = q(`[data-f="${f}"]`); if (i && i.focus) i.focus(); };
    const scopeLabel = s => `Scope [${s.id}] ${s.name}`;

    // ---------- the console tree ----------
    function tree() {
      const s = sc();
      const scopeNode = s ? [{ id: 'scope', label: scopeLabel(s), icon: s.state === 'Active' ? I.scope : I.scopeOff, kids: [
        { id: 'pool', label: 'Address Pool', icon: I.pool }, { id: 'leases', label: 'Address Leases', icon: I.lease }, { id: 'res', label: 'Reservations', icon: I.folder }, { id: 'opt', label: 'Scope Options', icon: I.opt }] }] : [];
      return [{ id: 'root', label: 'DHCP', icon: I.dhcp, kids: [{ id: 'server', label: 'dc01.mochi.local', icon: I.server, kids: [
        { id: 'v4', label: 'IPv4', icon: I.v4, kids: [{ id: 'sopt', label: 'Server Options', icon: I.opt }].concat(scopeNode) },
        { id: 'v6', label: 'IPv6', icon: I.v6 }] }] }];
    }
    function drawTree(nodes, depth) {
      return nodes.map(n => {
        const has = n.kids && n.kids.length, open = has && !!S.open[n.id];
        return `<div class="dn-tn" style="padding-left:${depth * 14}px"><button class="dn-tw" data-tw="${n.id}" tabindex="-1"${has ? '' : ' disabled'} aria-label="${open ? 'Collapse' : 'Expand'}">${has ? (open ? '&#9662;' : '&#9656;') : ''}</button>`
          + `<button class="dn-node${S.node === n.id ? ' on' : ''}" data-node="${n.id}">${n.icon}<span>${esc(n.label)}</span></button></div>` + (open ? drawTree(n.kids, depth + 1) : '');
      }).join('');
    }
    const nodeOk = n => ['root', 'server', 'v4', 'v6', 'sopt'].includes(n) || (IN_SCOPE.includes(n) && !!sc());
    function looked() { if (isOn() && IN_SCOPE.includes(S.node) && sc()) D().readScope(W(), 'gui'); }
    function go(id) {
      if (!nodeOk(id)) return;
      S.node = id; S.sel = []; S.anchor = null; S.sort = null;
      Object.assign(S.open, { root: 1, server: 1 });
      if (id !== 'root' && id !== 'server') S.open.v4 = 1;
      if (IN_SCOPE.includes(id)) S.open.scope = 1;
      S.open[id] = 1;
      looked(); render();
    }

    // ---------- the results pane ----------
    function view() {
      const w = W(), s = sc(), n = S.node;
      const nav = (k, l, icon, extra) => Object.assign({ key: k, icon, cells: { name: l }, nav: k }, extra || {});
      if (n === 'root') return { cols: COLS.list, rows: [nav('server', 'dc01.mochi.local', I.server)] };
      if (n === 'server') return { cols: COLS.list, rows: [nav('v4', 'IPv4', I.v4), nav('v6', 'IPv6', I.v6)] };
      if (n === 'v4') return { cols: COLS.v4, rows: [nav('sopt', 'Server Options', I.opt, { cells: { name: 'Server Options', status: '', desc: '' } })].concat(s ? [nav('scope', scopeLabel(s), s.state === 'Active' ? I.scope : I.scopeOff, { cells: { name: scopeLabel(s), status: s.state === 'Active' ? '** Active **' : '** Inactive **', desc: s.desc } })] : []) };
      if (n === 'v6' || n === 'sopt') return { cols: n === 'sopt' ? COLS.opt : COLS.list, rows: [] };
      if (!s) return { cols: COLS.list, rows: [] };
      if (n === 'scope') return { cols: COLS.scope, rows: [nav('pool', 'Address Pool', I.pool), nav('leases', 'Address Leases', I.lease), nav('res', 'Reservations', I.folder), nav('opt', 'Scope Options', I.opt)] };
      if (n === 'pool') return { cols: COLS.pool, rows: [{ key: 'range', icon: I.pool, cells: { a: s.start, b: s.end, desc: 'Address range for distribution' } }]
        .concat(s.excl.map(([a, b]) => ({ key: `x:${a}-${b}`, icon: I.excl, excl: [a, b], cells: { a, b, desc: 'IP Addresses excluded from distribution' } }))) };
      if (n === 'leases') {
        const L = D().leasesOf(w, s), held = new Set(L.map(x => x.ip));
        const rows = L.map(x => ({ key: x.ip, icon: x.res ? I.res : I.lease, lease: x, cells: { ip: x.ip, name: x.host, exp: x.res ? 'Reservation (active)' : x.exp ? fmtDate(x.exp) : 'Unlimited', type: 'DHCP', uid: x.mac.replace(/-/g, ''), desc: x.res ? ((w.dhcp.res.find(r => r.ip === x.ip) || {}).desc || '') : '' } }));
        w.dhcp.res.filter(r => !held.has(r.ip)).forEach(r => rows.push({ key: 'r:' + r.ip, icon: I.res, cells: { ip: r.ip, name: r.name, exp: 'Reservation (inactive)', type: 'DHCP', uid: r.mac.replace(/-/g, ''), desc: r.desc || '' } }));
        return { cols: COLS.leases, rows: rows.sort((a, b) => ipCmp(a.cells.ip, b.cells.ip)) };
      }
      if (n === 'res') return { cols: COLS.res, rows: w.dhcp.res.map(r => ({ key: 'r:' + r.ip, icon: I.res, cells: { name: `[${r.ip}] ${r.name}`, uid: r.mac.replace(/-/g, ''), desc: r.desc || '' } })) };
      if (n === 'opt') return { cols: COLS.opt, rows: w.dhcp.opts.map(([c, l, v]) => ({ key: 'o:' + c, icon: I.opt, cells: { name: `${String(c).padStart(3, '0')} ${l}`, vendor: 'Standard', value: v, pol: 'None' } })) };
      return { cols: COLS.list, rows: [] };
    }
    const selRows = () => S.rows.filter(r => S.sel.includes(r.key));
    const one = () => { const r = selRows(); return r.length === 1 ? r[0] : null; };
    const canDel = () => { const r = selRows(); return r.length > 0 && r.every(x => x.lease || x.excl); };
    const canProps = () => (!S.sel.length && S.node === 'scope') || (S.node === 'v4' && !!one() && one().key === 'scope');
    function sorted(rows) {
      if (!S.sort) return rows;
      const c = S.sort.col, d = S.sort.dir;
      return rows.slice().sort((a, b) => ipCmp(a.cells[c] || '', b.cells[c] || '') * d);
    }
    function render() {
      const on = isOn();
      lock.hidden = on; body.hidden = !on;
      if (!on) return;
      if (S.w !== W()) { S.w = W(); S.node = 'v4'; S.sel = []; S.anchor = null; S.sort = null; S.open = { root: 1, server: 1, v4: 1, scope: 1 }; closeDlg(); }
      if (!nodeOk(S.node)) { S.node = 'v4'; S.sel = []; }
      treeEl.innerHTML = drawTree(tree(), 0);
      const v = view();
      S.rows = sorted(v.rows);
      S.sel = S.sel.filter(k => S.rows.some(r => r.key === k));
      wrap.hidden = false; info.hidden = true;
      thead.innerHTML = `<tr>${v.cols.map(([k, l, wd]) => `<th data-col="${k}" style="width:${wd}px">${esc(l)}${S.sort && S.sort.col === k ? `<span class="dn-ar">${S.sort.dir > 0 ? '&#9652;' : '&#9662;'}</span>` : ''}</th>`).join('')}</tr>`;
      tbody.innerHTML = S.rows.length ? S.rows.map(r => `<tr data-row="${esc(r.key)}" class="${S.sel.includes(r.key) ? 'on' : ''}">${v.cols.map(([k], i) => `<td${i ? '' : ' class="dn-nm"'} title="${esc(r.cells[k])}">${i ? '' : r.icon}<span>${esc(r.cells[k])}</span></td>`).join('')}</tr>`).join('')
        : `<tr class="dn-empty"><td colspan="${v.cols.length}">There are no items to show in this view.</td></tr>`;
      const b = k => root.querySelector(`[data-tb="${k}"]`);
      b('del').disabled = !canDel(); b('props').disabled = !canProps();
      const s = sc();
      if (S.node === 'leases' && s) { const st = D().stats(W(), s); status.textContent = `${S.rows.length} items. ${st.inUse} of ${st.total} addresses in use (${st.pct}%)${S.sel.length > 1 ? `. ${S.sel.length} selected` : ''}`; }
      else status.textContent = S.sel.length > 1 ? `${S.sel.length} selected` : '';
    }

    // ---------- dialogs ----------
    function show(html, menu) { modal.innerHTML = html; modal.hidden = false; S.menu = !!menu; modal.classList[menu ? 'add' : 'remove']('dn-clear'); }
    function closeDlg() { S.dlg = null; S.menu = false; modal.hidden = true; modal.innerHTML = ''; modal.classList.remove('dn-clear'); }
    function closeMbox() { S.then = null; mbox.hidden = true; mbox.innerHTML = ''; }
    function msg(text, kind, then) {
      S.then = then || null;
      const ic = { info: 'i', warn: '!', err: '&#10006;', ask: '?' }[kind || 'info'];
      mbox.innerHTML = `<div class="dn-dlg dn-msg" role="alertdialog" aria-label="DHCP"><header>DHCP</header><div class="dn-dlgb"><div class="dn-erow"><i class="dn-ic dn-ic-${kind || 'info'}">${ic}</i><div>${String(text).split('\n\n').map(p => `<p>${esc(p)}</p>`).join('')}</div></div></div>
        <div class="dn-btns">${kind === 'ask' ? '<button class="dn-btn dn-pri" data-myes>Yes</button><button class="dn-btn" data-mno>No</button>' : '<button class="dn-btn dn-pri" data-mok>OK</button>'}</div></div>`;
      mbox.hidden = false;
      const b = mbox.querySelector(kind === 'ask' ? '[data-myes]' : '[data-mok]'); if (b && b.focus) b.focus();
    }
    const confirmBox = (text, yes) => msg(text, 'ask', yes);
    function menu(items, x, y) {
      const r = root.getBoundingClientRect ? root.getBoundingClientRect() : { left: 0, top: 0, width: 800, height: 600 };
      show(`<div class="dn-cm" role="menu" style="left:${Math.max(0, Math.min(x - r.left, r.width - 210))}px;top:${Math.max(0, Math.min(y - r.top, r.height - 26 * items.length))}px">${items.map(it => it ? `<button data-cm="${it[0]}" role="menuitem"${it[2] === false ? ' disabled' : ''}>${esc(it[1])}</button>` : '<hr>').join('')}</div>`, true);
    }
    function nodeMenu() {
      const n = S.node, s = sc(), it = [];
      if (n === 'scope' && s) it.push(['stats', 'Display Statistics...'], null, [s.state === 'Active' ? 'deact' : 'activ', s.state === 'Active' ? 'Deactivate' : 'Activate'], null);
      if (n === 'v4' && s) it.push(['stats', 'Display Statistics...'], null);
      if (n === 'pool' && s) it.push(['newx', 'New Exclusion Range...'], null);
      it.push(['refresh', 'Refresh']);
      if (n === 'scope') it.push(null, ['props', 'Properties']);
      it.push(null, ['help', 'Help']);
      return it;
    }
    function rowMenu() {
      const r = selRows();
      if (r.length && r.every(x => x.lease || x.excl)) return [['del', 'Delete'], null, ['refresh', 'Refresh'], null, ['help', 'Help']];
      const o = one();
      if (o && o.key === 'scope') return [['open', 'Open'], ['stats', 'Display Statistics...'], null, ['props', 'Properties'], null, ['help', 'Help']];
      if (o && o.nav) return [['open', 'Open'], null, ['refresh', 'Refresh'], null, ['help', 'Help']];
      return [['refresh', 'Refresh'], null, ['help', 'Help']];
    }
    const X = '<button class="dn-xb" data-x aria-label="Close">&#10005;</button>';

    function delSelected() {
      const r = selRows(); if (!r.length || !r.every(x => x.lease || x.excl)) return;
      const ls = r.filter(x => x.lease), xs = r.filter(x => x.excl), s = sc();
      const text = xs.length && !ls.length ? (xs.length === 1 ? `Do you want to delete the exclusion range ${xs[0].excl[0]} - ${xs[0].excl[1]}?` : `Do you want to delete the ${xs.length} selected exclusion ranges?`)
        : ls.length === 1 && !xs.length ? `Do you want to delete the lease for ${ls[0].lease.ip} (${ls[0].lease.host})?` : `Do you want to delete the ${r.length} selected items?`;
      confirmBox(text + (ls.length ? '\n\nA device that is still here will ask for an address again.' : ''), () => {
        const w = W(); let n = 0;
        for (const x of ls) if (D().removeLease(w, x.lease.ip, 'gui')) n++;
        for (const x of xs) if (D().removeExcl(w, s.id, x.excl[0], x.excl[1], 'gui')) n++;
        if (n) changed();
        S.sel = []; S.anchor = null; render();
      });
    }
    function statsDlg() {
      const s = sc(); if (!s) return;
      D().readScope(W(), 'gui');
      const st = D().stats(W(), s), pc = x => (st.total ? Math.round(x / st.total * 100) : 0), wait = W().dhcp.waiting.length;
      S.dlg = { kind: 'stats' };
      show(`<div class="dn-dlg" role="dialog" aria-label="Scope ${esc(s.id)} Statistics"><header>Scope ${esc(s.id)} Statistics${X}</header><div class="dn-dlgb">
        <table class="dn-mini dn-stats"><tr><th>Description</th><th>Details</th></tr><tr><td>Total Addresses</td><td>${st.total}</td></tr><tr><td>In Use</td><td>${st.inUse} (${pc(st.inUse)}%)</td></tr><tr><td>Available</td><td>${st.free} (${pc(st.free)}%)</td></tr></table>
        ${wait ? `<p class="dn-dim">${wait} device${wait === 1 ? ' is' : 's are'} asking for an address and getting no answer.</p>` : ''}</div>
        <div class="dn-btns"><button class="dn-btn" data-srefresh>Refresh</button><button class="dn-btn dn-pri" data-x>Close</button></div></div>`);
    }
    function propsDlg() {
      const s = sc(); if (!s) return;
      D().readScope(W(), 'gui');
      S.dlg = { kind: 'scope', tab: 'gen' };
      const L = s.lease, d = Math.floor(L / DAY), h = Math.floor(L % DAY / HOUR), m = Math.floor(L % HOUR / MIN);
      const gen = `<fieldset><legend>Scope</legend>
          <label>Scope name:<input data-f="name" value="${esc(s.name)}" maxlength="80"></label>
          <label>Start IP address:<input data-f="start" value="${esc(s.start)}" spellcheck="false"></label>
          <label>End IP address:<input data-f="end" value="${esc(s.end)}" spellcheck="false"></label>
          <span class="dn-inrow"><label>Length:<input value="24" disabled></label><label>Subnet mask:<input value="${esc(s.mask)}" disabled></label></span></fieldset>
        <fieldset><legend>Lease duration for DHCP clients</legend>
          <label class="dn-ck"><input type="radio" name="dn-ld" data-f="lim"${L ? ' checked' : ''}> Limited to:</label>
          <span class="dn-inrow dn-dhm"><label>Days:<input data-f="d" type="number" min="0" max="999" value="${L ? d : 8}"></label><label>Hours:<input data-f="h" type="number" min="0" max="23" value="${L ? h : 0}"></label><label>Minutes:<input data-f="m" type="number" min="0" max="59" value="${L ? m : 0}"></label></span>
          <label class="dn-ck"><input type="radio" name="dn-ld" data-f="unl"${L ? '' : ' checked'}> Unlimited</label>
          <p class="dn-dim">Short leases suit places where lots of devices come and go. With an unlimited lease, an address is never given back.</p></fieldset>
        <label>Description:<input data-f="desc" value="${esc(s.desc)}" maxlength="120"></label>`;
      const dns = `<label class="dn-ck"><input type="checkbox" checked disabled> Enable DNS dynamic updates according to the settings below:</label>
        <label class="dn-ck"><input type="radio" checked disabled> Dynamically update DNS records only if requested by the DHCP clients</label><label class="dn-ck"><input type="radio" disabled> Always dynamically update DNS records</label>
        <label class="dn-ck"><input type="checkbox" checked disabled> Discard A and PTR records when lease is deleted</label><label class="dn-ck"><input type="checkbox" disabled> Dynamically update DNS records for DHCP clients that do not request updates</label>
        <p class="dn-dim">Phones and tablets don't register names in DNS. Domain PCs register their own (that's the Timestamp in DNS Manager).</p>`;
      const adv = `<p>Assign IP addresses dynamically to clients of:</p><label class="dn-ck"><input type="radio" checked disabled> DHCP only</label><label class="dn-ck"><input type="radio" disabled> BOOTP only</label><label class="dn-ck"><input type="radio" disabled> Both</label>`;
      const tabs = [['gen', 'General', gen], ['dns', 'DNS', dns], ['adv', 'Advanced', adv]];
      show(`<div class="dn-dlg dn-props" role="dialog" aria-label="${esc(scopeLabel(s))} Properties"><header>${esc(scopeLabel(s))} Properties${X}</header>
        <nav class="dn-ptabs">${tabs.map(([k, l]) => `<button data-ptab="${k}" class="${k === 'gen' ? 'on' : ''}">${l}</button>`).join('')}</nav>
        ${tabs.map(([k, , hh]) => `<div class="dn-dlgb dn-form dn-pbody" data-tabbody="${k}"${k === 'gen' ? '' : ' hidden'}>${hh}</div>`).join('')}
        <div class="dn-btns"><button class="dn-btn dn-pri" data-sok>OK</button><button class="dn-btn" data-x>Cancel</button><button class="dn-btn" data-sapply>Apply</button></div></div>`);
    }
    function tabTo(k) {
      if (!S.dlg) return; S.dlg.tab = k;
      modal.querySelectorAll('[data-ptab]').forEach(b => b.classList.toggle('on', b.dataset.ptab === k));
      modal.querySelectorAll('[data-tabbody]').forEach(b => { b.hidden = b.dataset.tabbody !== k; });
    }
    function applyScope() {
      const s = sc(); if (!s || !S.dlg || S.dlg.kind !== 'scope') return true;
      let lease = 0;
      if (!chk('unl')) {
        const num = (f, max, name) => { const t = val(f).trim(); if (t === '') return 0; if (!/^\d+$/.test(t) || +t > max) throw new Error(`${name} must be a whole number from 0 to ${max}.`); return +t; };
        try { lease = num('d', 999, 'Days') * DAY + num('h', 23, 'Hours') * HOUR + num('m', 59, 'Minutes') * MIN; } catch (e) { msg(e.message, 'err'); return false; }
        if (!lease) { msg('The lease duration must be at least 1 minute. For no time limit, choose Unlimited.', 'err'); return false; }
      }
      const start = val('start').trim(), end = val('end').trim();
      if (!D().isIp(start) || !D().isIp(end)) { msg('Type a valid start and end IP address, like 10.0.0.20.', 'err'); return false; }
      const r = D().setScope(W(), s.id, { name: val('name').trim() || s.name, desc: val('desc'), start, end, lease }, 'gui');
      if (r.error) { msg(r.error, 'err'); return false; }
      changed(); render(); return true;
    }
    function exclDlg() {
      const s = sc(); if (!s) return;
      S.dlg = { kind: 'excl' };
      show(`<div class="dn-dlg" role="dialog" aria-label="Add Exclusion"><header>Add Exclusion${X}</header><div class="dn-dlgb dn-form">
        <p>Type the IP address range that you want to exclude. If you want to exclude a single address, type an address in Start IP address only.</p>
        <label>Start IP address:<input data-f="xa" spellcheck="false" autocomplete="off"></label><label>End IP address:<input data-f="xb" spellcheck="false" autocomplete="off"></label>
        <p class="dn-dim">The scope lends ${esc(s.start)} - ${esc(s.end)}. Exclude addresses that something already uses as a fixed (static) address.</p></div>
        <div class="dn-btns"><button class="dn-btn dn-pri" data-addx>Add</button><button class="dn-btn" data-x>Close</button></div></div>`);
      focusF('xa');
    }
    function addExcl() {
      const s = sc(); if (!s || !S.dlg || S.dlg.kind !== 'excl') return;
      const a = val('xa').trim(), b = val('xb').trim() || a;
      const r = D().addExcl(W(), s.id, a, b, 'gui');
      if (r.error) { msg(r.error, 'err'); return; }
      changed(); setVal('xa', ''); setVal('xb', ''); render(); focusF('xa');
    }
    function setState(on) {
      const s = sc(); if (!s) return;
      const run = () => { const r = D().setScope(W(), s.id, { state: on ? 'Active' : 'Inactive' }, 'gui'); if (r.error) msg(r.error, 'err'); else { changed(); render(); } };
      if (on) run(); else confirmBox(`Deactivating this scope stops DC01 from lending addresses on ${s.id}. Devices whose leases run out get no new address.\n\nDo you want to deactivate this scope?`, run);
    }

    function act(k) {
      if (k === 'refresh') { looked(); render(); }
      else if (k === 'help') { if (ctx.help) ctx.help('dhcp'); }
      else if (k === 'del') delSelected();
      else if (k === 'props') { if (canProps()) propsDlg(); }
      else if (k === 'stats') statsDlg();
      else if (k === 'newx') exclDlg();
      else if (k === 'deact') setState(false);
      else if (k === 'activ') setState(true);
      else if (k === 'open') { const o = one(); if (o && o.nav) go(o.nav); }
      else if (k === 'exit') { if (ctx.close) ctx.close(); }
    }
    const dflt = () => { const k = S.dlg && S.dlg.kind; if (k === 'excl') addExcl(); else if (k === 'scope') { if (applyScope()) closeDlg(); } else if (k) closeDlg(); };
    function pick(key, e) {
      const keys = S.rows.map(r => r.key);
      if (e && (e.ctrlKey || e.metaKey)) { S.sel = S.sel.includes(key) ? S.sel.filter(k => k !== key) : S.sel.concat(key); S.anchor = key; }
      else if (e && e.shiftKey && S.anchor && keys.includes(S.anchor)) { const a = keys.indexOf(S.anchor), b = keys.indexOf(key); S.sel = keys.slice(Math.min(a, b), Math.max(a, b) + 1); }
      else { S.sel = [key]; S.anchor = key; }
      render();
    }

    // ---------- events: one listener per kind, on the root ----------
    root.addEventListener('click', e => {
      const t = e.target, c = s => (t && t.closest ? t.closest(s) : null);
      if (!mbox.hidden) {
        const yes = c('[data-mok]') || c('[data-myes]'), no = c('[data-mno]');
        if (yes || no) { const fn = S.then; closeMbox(); if (yes && fn) fn(); }
        return;
      }
      if (S.menu) { const m = c('[data-cm]'); closeDlg(); if (m && !m.disabled) act(m.dataset.cm); return; }
      if (!modal.hidden) {
        if (c('[data-x]')) { closeDlg(); return; }
        if (c('[data-addx]')) { addExcl(); return; }
        if (c('[data-srefresh]')) { statsDlg(); return; }
        const pt = c('[data-ptab]'); if (pt) { tabTo(pt.dataset.ptab); return; }
        if (c('[data-sapply]')) { applyScope(); return; }
        if (c('[data-sok]')) { if (applyScope()) closeDlg(); return; }
        return;
      }
      const tw = c('[data-tw]'); if (tw) { if (!tw.disabled) { S.open[tw.dataset.tw] = !S.open[tw.dataset.tw]; render(); } return; }
      const nd = c('[data-node]'); if (nd) { go(nd.dataset.node); return; }
      const tb = c('[data-tb]'); if (tb) { if (!tb.disabled) act(tb.dataset.tb); return; }
      const mn = c('[data-menu]'); if (mn) {
        const k = mn.dataset.menu, b = mn.getBoundingClientRect ? mn.getBoundingClientRect() : { left: 0, bottom: 24 };
        const items = k === 'File' ? [['exit', 'Exit']] : k === 'Action' ? (S.sel.length ? rowMenu() : nodeMenu()) : k === 'View' ? [['refresh', 'Refresh']] : [['help', 'Help Topics']];
        menu(items, b.left, b.bottom); return;
      }
      const th = c('[data-col]'); if (th) { const k = th.dataset.col; S.sort = { col: k, dir: S.sort && S.sort.col === k ? -S.sort.dir : 1 }; render(); return; }
      const tr = c('[data-row]'); if (tr) pick(tr.dataset.row, e);
    });
    root.addEventListener('dblclick', e => {
      if (!modal.hidden || !mbox.hidden) return;
      const t = e.target, c = s => (t && t.closest ? t.closest(s) : null);
      const tr = c('[data-row]'); if (tr) { const r = S.rows.find(x => x.key === tr.dataset.row); if (r && r.nav) go(r.nav); return; }
      const nd = c('[data-node]'); if (nd) { S.open[nd.dataset.node] = !S.open[nd.dataset.node]; render(); }
    });
    root.addEventListener('contextmenu', e => {
      if (!mbox.hidden) return;
      const t = e.target, c = s => (t && t.closest ? t.closest(s) : null);
      const tr = c('[data-row]'), nd = c('[data-node]');
      if (!tr && !nd) return;
      e.preventDefault();
      if (!modal.hidden && !S.menu) return;
      if (tr) { if (!S.sel.includes(tr.dataset.row)) { S.sel = [tr.dataset.row]; S.anchor = tr.dataset.row; } render(); menu(rowMenu(), e.clientX, e.clientY); }
      else { go(nd.dataset.node); menu(nodeMenu(), e.clientX, e.clientY); }
    });
    root.addEventListener('keydown', e => {
      if (e.key === 'Escape') { if (!mbox.hidden) { e.preventDefault(); closeMbox(); return; } if (!modal.hidden) { e.preventDefault(); closeDlg(); return; } }
      if (!mbox.hidden) { if (e.key === 'Enter') { e.preventDefault(); const fn = S.then; closeMbox(); if (fn) fn(); } return; }
      if (!modal.hidden) { if (e.key === 'Enter' && !S.menu && e.target && e.target.matches && e.target.matches('input')) { e.preventDefault(); dflt(); } return; }
      if (e.key === 'F5') { e.preventDefault(); act('refresh'); return; }
      if (e.key === 'Delete') { e.preventDefault(); act('del'); return; }
      if ((e.ctrlKey || e.metaKey) && lc(e.key) === 'a') { e.preventDefault(); S.sel = S.rows.map(r => r.key); render(); return; }
      if (e.key === 'Enter') { const o = one(); if (o) { e.preventDefault(); if (o.nav) go(o.nav); } return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); const L = S.rows; if (!L.length) return;
        const cur = S.anchor || S.sel[S.sel.length - 1], i = L.findIndex(r => r.key === cur), n = L[Math.max(0, Math.min(L.length - 1, i < 0 ? 0 : i + (e.key === 'ArrowDown' ? 1 : -1)))];
        pick(n.key, e.shiftKey ? { shiftKey: true } : null); if (e.shiftKey) S.anchor = S.anchor || n.key;
        const tr = tbody.querySelector('tr.on'); if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
      }
    });

    render();
    return {
      render,
      closeDialogs() { closeDlg(); closeMbox(); },
      onOpen(arg) {
        render();
        if (isOn()) {
          const a = { options: 'opt', reservations: 'res', exclusions: 'pool' }[lc(arg)] || lc(arg);
          if (a && nodeOk(a)) go(a); else looked();
        }
        if (root.focus) root.focus({ preventScroll: true });
      },
      onFocus() { render(); },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.dhcp = {
    title: 'DHCP', short: 'DHCP', icon: ICON, size: [0.86, 0.8], kind: 'System',
    keywords: ['dhcp', 'dhcpmgmt.msc', 'dhcpmgmt', 'scope', 'lease', 'leases', 'address pool', 'exclusion', 'reservation', 'ip address', '169.254', 'apipa', 'lease duration', 'network+'],
    desktop: true, hidden: false, mount,
  };
})();
