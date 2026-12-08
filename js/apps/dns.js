// apps/dns.js: DNS Manager (dnsmgmt.msc) on DC01. Chapter 14, "Name that host" (Network Administrator).
// Looks like the real MMC snap-in: DNS > DC01 > Forward Lookup Zones, Reverse Lookup Zones, Conditional Forwarders and Global Logs,
// a records list (Name, Type, Data, Timestamp), the New Host / New Alias / New Pointer boxes, Delete, and Properties for records, zones and the server.
// The data and every change live in window.DNS (js/dns.js). Looking at a zone stamps DNS.readZone; looking at the server stamps DNS.readServer.
// Primary zones can't be deleted here (on purpose: that would take the whole domain down). The global query block list has no box in the real
// DNS Manager either, so it stays a PowerShell job (Get/Set-DnsServerGlobalQueryBlockList).
// onOpen(arg): a zone name ('mochi.local', '0.0.10.in-addr.arpa', 'sugarsupply.example'), 'forwarders', 'server' or 'events'.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const pad = n => String(n).padStart(2, '0');
  // DNS Manager rounds record timestamps down to the hour (aging works in hours).
  const fmtDate = (t, hour) => { const d = new Date(t); if (hour) d.setMinutes(0, 0, 0); const h = d.getHours(); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${(h + 11) % 12 + 1}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${h < 12 ? 'AM' : 'PM'}`; };
  const ttlTxt = sec => { sec = +sec || 0; return `${Math.floor(sec / 86400)} :${Math.floor(sec % 86400 / 3600)} :${Math.floor(sec % 3600 / 60)} :${sec % 60}`; };
  const ipCmp = (a, b) => { const A = /^\d+(\.\d+){3}$/.test(a), B = /^\d+(\.\d+){3}$/.test(b); if (A && B) { const n = s => s.split('.').reduce((x, y) => x * 256 + +y, 0); return n(a) - n(b); } return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true }); };
  const svg = b => `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">${b}</svg>`;
  const ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect x="5" y="5" width="22" height="38" rx="3" fill="#e9edf3" stroke="#6f7a8a" stroke-width="1.5"/><rect x="9" y="10" width="14" height="3" rx="1" fill="#7d8899"/><rect x="9" y="16" width="14" height="3" rx="1" fill="#7d8899"/><circle cx="11" cy="37" r="1.7" fill="#3fb950"/>
    <circle cx="32" cy="29" r="12" fill="#2f7ed8" stroke="#1d4f8f" stroke-width="1.5"/><path d="M20 29h24M32 17c-4 3.5-5.5 7.5-5.5 12s1.5 8.5 5.5 12M32 17c4 3.5 5.5 7.5 5.5 12s-1.5 8.5-5.5 12M22 23h20M22 35h20" fill="none" stroke="#cfe3ff" stroke-width="1.2"/></svg>`;
  const I = {
    dns: svg('<circle cx="8" cy="8" r="6.2" fill="#2f7ed8" stroke="#1d4f8f" stroke-width=".8"/><path d="M1.8 8h12.4M8 1.8c-2 1.8-2.9 3.8-2.9 6.2s.9 4.4 2.9 6.2M8 1.8c2 1.8 2.9 3.8 2.9 6.2s-.9 4.4-2.9 6.2" fill="none" stroke="#cfe3ff" stroke-width=".8"/>'),
    server: svg('<rect x="4" y="1.5" width="8" height="13" rx="1" fill="#e9edf3" stroke="#59606e" stroke-width=".8"/><path d="M5.8 4h4.4M5.8 6h4.4" stroke="#7d8899" stroke-width="1"/><circle cx="6.2" cy="12.2" r=".9" fill="#3fb950"/>'),
    folder: svg('<path d="M1.5 4.5V13a1 1 0 001 1h11a1 1 0 001-1V6a1 1 0 00-1-1H7.4L6 3.5H2.5a1 1 0 00-1 1z" fill="#f4c542" stroke="#b8891a" stroke-width=".8"/>'),
    zone: svg('<path d="M3 1.5h7l3 3v10H3z" fill="#fff" stroke="#59606e" stroke-width=".8"/><path d="M5 6h6M5 8h6M5 10h6M5 12h4" stroke="#2f7ed8" stroke-width=".9"/>'),
    rzone: svg('<path d="M3 1.5h7l3 3v10H3z" fill="#fff" stroke="#59606e" stroke-width=".8"/><path d="M5 6h6M5 8h6M5 10h6M5 12h4" stroke="#2f9e44" stroke-width=".9"/>'),
    fwd: svg('<path d="M3 1.5h7l3 3v10H3z" fill="#fff" stroke="#59606e" stroke-width=".8"/><path d="M5 9h5M8 6.5L10.5 9 8 11.5" fill="none" stroke="#c2410c" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    rec: svg('<rect x="3" y="2" width="10" height="12" rx="1" fill="#f5f7fa" stroke="#7d8696" stroke-width=".8"/><path d="M5 5.5h6M5 8h6M5 10.5h4" stroke="#8a94a6" stroke-width=".9"/>'),
    log: svg('<rect x="3" y="1.5" width="10" height="13" rx="1" fill="#fff" stroke="#59606e" stroke-width=".8"/><path d="M5 4.5h6M5 7h6M5 9.5h4" stroke="#59606e" stroke-width=".8"/><circle cx="11.5" cy="12" r="2.6" fill="#2f7ed8"/><path d="M11.5 10.6v1.6l1 .6" fill="none" stroke="#fff" stroke-width=".8"/>'),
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
    rec: [['name', 'Name', 210], ['type', 'Type', 170], ['data', 'Data', 270], ['ts', 'Timestamp', 170]],
    zones: [['name', 'Name', 220], ['type', 'Type', 250], ['status', 'Status', 80], ['sec', 'DNSSEC Status', 110], ['km', 'Key Master', 100]],
    cf: [['name', 'Name', 220], ['type', 'Type', 200], ['data', 'Master Servers', 220]],
    fz: [['ip', 'IP Address', 160], ['fqdn', 'Server FQDN', 240]],
    list: [['name', 'Name', 260], ['type', 'Type', 200]],
  };
  // The real PTR names of our two public forwarders (Cloudflare and Quad9).
  const KNOWN = { '1.1.1.1': 'one.one.one.one', '9.9.9.9': 'dns9.quad9.net' };

  function mount(el, ctx) {
    const S = { node: 'server', sel: null, sort: null, open: { root: 1, server: 1, fwd: 1, rev: 1 }, w: null, dlg: null, menu: false, then: null, rows: [] };
    el.innerHTML = `<div class="dn-app" tabindex="-1">
      <div class="dn-menu">${['File', 'Action', 'View', 'Help'].map(m => `<button data-menu="${m}">${m}</button>`).join('')}</div>
      <div class="dn-tb"><button data-tb="back" title="Back" disabled>${TB.back}</button><button data-tb="fwd" title="Forward" disabled>${TB.fwd}</button><i class="dn-sep"></i>
        <button data-tb="del" title="Delete">${TB.del}</button><button data-tb="props" title="Properties">${TB.props}</button><button data-tb="refresh" title="Refresh">${TB.refresh}</button><i class="dn-sep"></i><button data-tb="help" title="Help">${TB.help}</button></div>
      <div class="dn-body"><aside class="dn-tree" aria-label="Console tree"></aside>
        <section class="dn-pane"><div class="dn-tblwrap"><table class="dn-tbl"><thead></thead><tbody></tbody></table></div><div class="dn-info" hidden></div></section></div>
      <div class="dn-status"></div>
      <div class="dn-modal" hidden></div><div class="dn-mbox" hidden></div>
      <div class="dn-lock" hidden><div class="dn-lockcard">${ICON}<h2>DNS Manager</h2><p>Opens in <b>chapter 14</b> (Name that host).</p><p class="dn-dim">DNS turns names like dc01.mochi.local into addresses like 10.0.0.10. Every PC at Mochi Co. asks DC01, so when a name is wrong, things break in odd ways.</p></div></div>
    </div>`;
    const root = el.querySelector('.dn-app'), treeEl = root.querySelector('.dn-tree'), thead = root.querySelector('thead'), tbody = root.querySelector('tbody'),
      wrap = root.querySelector('.dn-tblwrap'), info = root.querySelector('.dn-info'), status = root.querySelector('.dn-status'),
      modal = root.querySelector('.dn-modal'), mbox = root.querySelector('.dn-mbox'), lock = root.querySelector('.dn-lock'), body = root.querySelector('.dn-body');
    const D = () => window.DNS;
    const W = () => { const w = ctx.world(); if (w && D()) D().ensure(w); return w; };
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    const changed = () => { if (ctx.changed) ctx.changed(); };
    const q = sel => modal.querySelector(sel);
    const val = f => { const i = q(`[data-f="${f}"]`); return i ? String(i.value == null ? '' : i.value) : ''; };
    const setVal = (f, v) => { const i = q(`[data-f="${f}"]`); if (i) i.value = v; };
    const chk = f => { const i = q(`[data-f="${f}"]`); return !!(i && i.checked); };
    const focusF = f => { const i = q(`[data-f="${f}"]`); if (i && i.focus) i.focus(); };

    // ---------- the console tree ----------
    const zoneOf = n => { if (!n || n.slice(0, 2) !== 'z:') return { z: null, path: '' }; const m = n.slice(2).split('|'); return { z: D().zone(W(), m[0]), path: m[1] || '' }; };
    // What sits at one level of a zone: records, and folders for longer names (_ldap._tcp lives in the _tcp folder).
    function level(z, path) {
      const P = lc(path), folders = new Set(), recs = [];
      const rel = n => (!P ? n : n === P ? '@' : n.endsWith('.' + P) ? n.slice(0, -(P.length + 1)) : null);
      for (const r of D().sortRecs(z.recs)) {
        const x = rel(lc(r.name)); if (x == null) continue;
        if (x !== '@' && x.includes('.')) folders.add(x.split('.').pop() + (P ? '.' + P : ''));
        else recs.push(r);
      }
      const fl = [...folders].sort();
      // A record with the same name as a folder shows inside it as "(same as parent folder)".
      return { folders: fl, recs: recs.filter(r => { const x = rel(lc(r.name)); return x === '@' || !fl.includes(x + (P ? '.' + P : '')); }) };
    }
    const showName = (z, r, path) => {
      const P = lc(path), n = lc(r.name);
      if (n === '@' || n === P) return '(same as parent folder)';
      if (z.rev) return (n + '.' + z.name).replace(/\.in-addr\.arpa$/, '').split('.').reverse().join('.');
      return P ? r.name.slice(0, -(P.length + 1)) : r.name;
    };
    const zoneType = z => (z.kind === 'Primary' ? (z.ad ? 'Active Directory-Integrated Primary' : 'Standard Primary') : 'Conditional Forwarder');
    const typeName = t => (D().TYPES[t] || [0, t])[1];
    function tree() {
      const zs = D().zones(W());
      const kids = (z, p) => level(z, p).folders.map(f => ({ id: 'z:' + z.name + '|' + f, label: f.split('.')[0], icon: I.folder, kids: kids(z, f) }));
      const zn = z => ({ id: 'z:' + z.name, label: z.name, icon: z.rev ? I.rzone : I.zone, kids: kids(z, '') });
      return [{ id: 'root', label: 'DNS', icon: I.dns, kids: [{ id: 'server', label: 'DC01', icon: I.server, kids: [
        { id: 'fwd', label: 'Forward Lookup Zones', icon: I.folder, kids: zs.filter(z => z.kind === 'Primary' && !z.rev).map(zn) },
        { id: 'rev', label: 'Reverse Lookup Zones', icon: I.folder, kids: zs.filter(z => z.kind === 'Primary' && z.rev).map(zn) },
        { id: 'tp', label: 'Trust Points', icon: I.folder, kids: [] },
        { id: 'cf', label: 'Conditional Forwarders', icon: I.folder, kids: zs.filter(z => z.kind === 'Forwarder').map(z => ({ id: 'f:' + z.name, label: z.name, icon: I.fwd, kids: [] })) },
        { id: 'logs', label: 'Global Logs', icon: I.folder, kids: [{ id: 'events', label: 'DNS Events', icon: I.log, kids: [] }] },
      ] }] }];
    }
    function drawTree(nodes, depth) {
      return nodes.map(n => {
        const has = n.kids && n.kids.length, open = has && !!S.open[n.id];
        return `<div class="dn-tn" style="padding-left:${depth * 14}px"><button class="dn-tw" data-tw="${esc(n.id)}" tabindex="-1"${has ? '' : ' disabled'} aria-label="${open ? 'Collapse' : 'Expand'}">${has ? (open ? '&#9662;' : '&#9656;') : ''}</button>`
          + `<button class="dn-node${S.node === n.id ? ' on' : ''}" data-node="${esc(n.id)}">${n.icon}<span>${esc(n.label)}</span></button></div>` + (open ? drawTree(n.kids, depth + 1) : '');
      }).join('');
    }
    function nodeOk(n) {
      if (['root', 'server', 'fwd', 'rev', 'tp', 'cf', 'logs', 'events'].includes(n)) return true;
      if (n.slice(0, 2) === 'f:') { const z = D().zone(W(), n.slice(2)); return !!z && z.kind === 'Forwarder'; }
      const { z } = zoneOf(n); return !!z && z.kind === 'Primary';
    }
    function expandTo(id) {
      Object.assign(S.open, { root: 1, server: 1 });
      if (id.slice(0, 2) === 'f:') S.open.cf = 1;
      if (id === 'events') S.open.logs = 1;
      const { z, path } = zoneOf(id);
      if (z) {
        S.open[z.rev ? 'rev' : 'fwd'] = 1; S.open['z:' + z.name] = 1;
        const L = path ? path.split('.') : [];
        for (let i = L.length - 1; i >= 0; i--) S.open['z:' + z.name + '|' + L.slice(i).join('.')] = 1;
      }
    }
    function looked() {
      if (!isOn()) return;
      const w = W(), n = S.node;
      if (n.slice(0, 2) === 'z:') { const { z } = zoneOf(n); if (z) D().readZone(w, z.name, 'gui'); }
      else if (n.slice(0, 2) === 'f:') D().readZone(w, n.slice(2), 'gui');
      else if (['server', 'fwd', 'rev', 'cf'].includes(n)) D().readServer(w, 'gui');
    }
    function go(id) {
      if (!nodeOk(id)) return;
      S.node = id; S.sel = null; S.sort = null;
      expandTo(id); S.open[id] = 1;
      looked(); render();
    }

    // ---------- the results pane ----------
    function view() {
      const w = W(), n = S.node;
      const nav = (k, l, icon) => ({ key: k, icon: icon || I.folder, cells: { name: l, type: '' }, nav: k });
      if (n === 'root') return { cols: COLS.list, rows: [nav('server', 'DC01', I.server)] };
      if (n === 'server') return { cols: COLS.list, rows: [nav('fwd', 'Forward Lookup Zones'), nav('rev', 'Reverse Lookup Zones'), nav('tp', 'Trust Points'), nav('cf', 'Conditional Forwarders'), nav('logs', 'Global Logs')] };
      if (n === 'fwd' || n === 'rev') return { cols: COLS.zones, rows: D().zones(w).filter(z => z.kind === 'Primary' && !!z.rev === (n === 'rev')).map(z => ({ key: 'z:' + z.name, icon: z.rev ? I.rzone : I.zone, cells: { name: z.name, type: zoneType(z), status: 'Running', sec: 'Not Signed', km: '' }, nav: 'z:' + z.name })) };
      if (n === 'tp') return { cols: COLS.list, rows: [] };
      if (n === 'cf') return { cols: COLS.cf, rows: D().zones(w).filter(z => z.kind === 'Forwarder').map(z => ({ key: 'f:' + z.name, icon: I.fwd, cells: { name: z.name, type: 'Conditional Forwarder', data: (z.masters || []).join(', ') }, nav: 'f:' + z.name, fz: z })) };
      if (n.slice(0, 2) === 'f:') { const z = D().zone(w, n.slice(2)); return { cols: COLS.fz, rows: z ? (z.masters || []).map(ip => ({ key: 'm:' + ip, icon: I.server, cells: { ip, fqdn: KNOWN[ip] || '<Unable to resolve>' } })) : [] }; }
      if (n === 'logs') return { cols: COLS.list, rows: [nav('events', 'DNS Events', I.log)] };
      if (n === 'events') return { info: true, rows: [] };
      const { z, path } = zoneOf(n);
      if (!z) return { cols: COLS.rec, rows: [] };
      const lv = level(z, path);
      return { cols: COLS.rec, rows: lv.folders.map(f => ({ key: 'd:' + f, icon: I.folder, cells: { name: f.split('.')[0], type: '', data: '', ts: '' }, nav: 'z:' + z.name + '|' + f }))
        .concat(lv.recs.map(r => ({ key: `r:${r.type}|${lc(r.name)}|${lc(r.data)}`, icon: I.rec, cells: { name: showName(z, r, path), type: typeName(r.type), data: r.data, ts: r.ts ? fmtDate(r.ts, true) : 'static' }, rec: r, z }))) };
    }
    const selRow = () => S.rows.find(r => r.key === S.sel) || null;
    const canDel = r => !!(r && ((r.rec && r.rec.type !== 'SOA') || r.fz)) || (!r && S.node.slice(0, 2) === 'f:');
    const canProps = r => !!(r && (r.rec || r.fz)) || (!r && (S.node === 'server' || S.node.slice(0, 2) === 'z:' || S.node.slice(0, 2) === 'f:'));
    function sorted(rows) {
      if (!S.sort) return rows;
      const c = S.sort.col, d = S.sort.dir;
      return rows.slice().sort((a, b) => (!!b.nav - !!a.nav) || ipCmp(a.cells[c] || '', b.cells[c] || '') * d);
    }
    function render() {
      const on = isOn();
      lock.hidden = on; body.hidden = !on;
      if (!on) return;
      if (S.w !== W()) { S.w = W(); S.node = 'server'; S.sel = null; S.sort = null; S.open = { root: 1, server: 1, fwd: 1, rev: 1 }; closeDlg(); }
      if (!nodeOk(S.node)) { S.node = S.node.slice(0, 2) === 'f:' ? 'cf' : 'fwd'; S.sel = null; }
      treeEl.innerHTML = drawTree(tree(), 0);
      const v = view();
      S.rows = v.info ? [] : sorted(v.rows);
      if (S.sel && !selRow()) S.sel = null;
      wrap.hidden = !!v.info; info.hidden = !v.info;
      if (v.info) {
        info.innerHTML = `<h3>DNS Events</h3><p>This log shows the DNS Server service itself: starting, stopping and loading zones.</p>
          <p>To see <b>who created or deleted records</b>, and who changed server settings, open the DNS Server <b>Audit</b> log in Event Viewer: Applications and Services Logs &gt; <b>${esc(D().AUDIT)}</b>.</p>
          <p><button class="dn-btn" data-evt>Open the Audit log in Event Viewer</button></p>`;
      } else {
        thead.innerHTML = `<tr>${v.cols.map(([k, l, wd]) => `<th data-col="${k}" style="width:${wd}px">${esc(l)}${S.sort && S.sort.col === k ? `<span class="dn-ar">${S.sort.dir > 0 ? '&#9652;' : '&#9662;'}</span>` : ''}</th>`).join('')}</tr>`;
        tbody.innerHTML = S.rows.length ? S.rows.map(r => `<tr data-row="${esc(r.key)}" class="${r.key === S.sel ? 'on' : ''}">${v.cols.map(([k], i) => `<td${i ? '' : ' class="dn-nm"'} title="${esc(r.cells[k])}">${i ? '' : r.icon}<span>${esc(r.cells[k])}</span></td>`).join('')}</tr>`).join('')
          : `<tr class="dn-empty"><td colspan="${v.cols.length}">There are no items to show in this view.</td></tr>`;
      }
      const r = selRow(), b = k => root.querySelector(`[data-tb="${k}"]`);
      b('del').disabled = !canDel(r); b('props').disabled = !canProps(r);
      const recs = S.rows.filter(x => x.rec).length;
      status.textContent = S.node.slice(0, 2) === 'z:' ? `${recs} record${recs === 1 ? '' : 's'}` : '';
    }

    // ---------- dialogs ----------
    function show(html, menu) { modal.innerHTML = html; modal.hidden = false; S.menu = !!menu; modal.classList[menu ? 'add' : 'remove']('dn-clear'); }
    function closeDlg() { S.dlg = null; S.menu = false; modal.hidden = true; modal.innerHTML = ''; modal.classList.remove('dn-clear'); }
    function closeMbox() { S.then = null; mbox.hidden = true; mbox.innerHTML = ''; }
    // A message box on top of everything. kind: 'info' | 'warn' | 'err' | 'ask' (Yes / No).
    function msg(text, kind, then) {
      S.then = then || null;
      const ic = { info: 'i', warn: '!', err: '&#10006;', ask: '?' }[kind || 'info'];
      mbox.innerHTML = `<div class="dn-dlg dn-msg" role="alertdialog" aria-label="DNS Manager"><header>DNS Manager</header><div class="dn-dlgb"><div class="dn-erow"><i class="dn-ic dn-ic-${kind || 'info'}">${ic}</i><div>${String(text).split('\n\n').map(p => `<p>${esc(p)}</p>`).join('')}</div></div></div>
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
      const n = S.node, it = [];
      if (n.slice(0, 2) === 'z:') { const { z } = zoneOf(n); if (z && z.rev) it.push(['newptr', 'New Pointer (PTR)...'], null); else if (z) it.push(['newhost', 'New Host (A or AAAA)...'], ['newcname', 'New Alias (CNAME)...'], null); }
      if (n.slice(0, 2) === 'f:') it.push(['del', 'Delete'], null);
      if (n === 'events' || n === 'logs') it.push(['evt', 'Open the Audit log in Event Viewer'], null);
      it.push(['refresh', 'Refresh']);
      if (canProps(null)) it.push(null, ['props', 'Properties']);
      it.push(null, ['help', 'Help']);
      return it;
    }
    function rowMenu(r) {
      if (r.rec) return [['del', 'Delete', r.rec.type !== 'SOA'], null, ['props', 'Properties'], null, ['help', 'Help']];
      if (r.fz) return [['open', 'Open'], ['del', 'Delete'], null, ['props', 'Properties'], null, ['help', 'Help']];
      if (r.nav) return [['open', 'Open'], null, ['refresh', 'Refresh'], null, ['help', 'Help']];
      return [['refresh', 'Refresh'], null, ['help', 'Help']];
    }
    const X = '<button class="dn-xb" data-x aria-label="Close">&#10005;</button>';
    const domOf = d => (d.path ? d.path + '.' : '') + d.z;

    // New Host (A or AAAA): stays open so you can add several, like the real one.
    function hostDlg() {
      const { z, path } = zoneOf(S.node); if (!z || z.rev) return;
      S.dlg = { kind: 'host', z: z.name, path };
      show(`<div class="dn-dlg" role="dialog" aria-label="New Host"><header>New Host${X}</header><div class="dn-dlgb dn-form">
        <label>Name (uses parent domain name if blank):<input data-f="name" maxlength="63" autocomplete="off" spellcheck="false"></label>
        <label>Fully qualified domain name (FQDN):<input data-f="fqdn" value="${esc(domOf(S.dlg))}." disabled></label>
        <label>IP address:<input data-f="ip" autocomplete="off" spellcheck="false"></label>
        <label class="dn-ck"><input type="checkbox" data-f="ptr"> Create associated pointer (PTR) record</label>
        <label class="dn-ck dn-dim"><input type="checkbox" disabled> Allow any authenticated user to update DNS records with the same owner name</label></div>
        <div class="dn-btns"><button class="dn-btn dn-pri" data-addhost>Add Host</button><button class="dn-btn" data-x data-done>Cancel</button></div></div>`);
      focusF('name');
    }
    function addHost() {
      const d = S.dlg; if (!d || d.kind !== 'host') return;
      const name = val('name').trim(), ip = val('ip').trim();
      if (!ip) { msg('Type the IP address of the host, like 10.0.0.70.', 'err'); return; }
      if (ip.includes(':')) { msg('Mochi Co.\'s network only uses IPv4 addresses. Type one like 10.0.0.70.', 'err'); return; }
      const r = D().addRecord(W(), d.z, { name: name ? name + (d.path ? '.' + d.path : '') : (d.path || '@'), type: 'A', data: ip, ptr: chk('ptr') }, 'gui');
      if (r.error) { msg(r.error, 'err'); return; }
      changed(); render();
      const f = D().fqdn(D().zone(W(), d.z), r.rec);
      const done = q('[data-done]'); if (done) done.textContent = 'Done';
      msg(`The host record ${f} was successfully created.` + (r.warn ? '\n\nHowever, t' + r.warn.slice(1) : ''), r.warn ? 'warn' : 'info', () => { setVal('name', ''); setVal('ip', ''); setVal('fqdn', domOf(d) + '.'); focusF('name'); });
    }
    function aliasDlg() {
      const { z, path } = zoneOf(S.node); if (!z || z.rev) return;
      S.dlg = { kind: 'alias', z: z.name, path };
      show(`<div class="dn-dlg" role="dialog" aria-label="New Resource Record"><header>New Resource Record${X}</header><nav class="dn-ptabs"><button class="on">Alias (CNAME)</button></nav><div class="dn-dlgb dn-form dn-pbody">
        <label>Alias name (uses parent domain if left blank):<input data-f="name" maxlength="63" autocomplete="off" spellcheck="false"></label>
        <label>Fully qualified domain name (FQDN):<input data-f="fqdn" value="${esc(domOf(S.dlg))}." disabled></label>
        <label>Fully qualified domain name (FQDN) for target host:<span class="dn-inrow"><input data-f="target" autocomplete="off" spellcheck="false"><button class="dn-btn" disabled>Browse...</button></span></label></div>
        <div class="dn-btns"><button class="dn-btn dn-pri" data-addalias>OK</button><button class="dn-btn" data-x>Cancel</button></div></div>`);
      focusF('name');
    }
    function addAlias() {
      const d = S.dlg; if (!d || d.kind !== 'alias') return;
      const name = val('name').trim(), target = val('target').trim();
      if (!target) { msg('Type the full name of the target host, like printer01.mochi.local.', 'err'); return; }
      const r = D().addRecord(W(), d.z, { name: name ? name + (d.path ? '.' + d.path : '') : (d.path || '@'), type: 'CNAME', data: target }, 'gui');
      if (r.error) { msg(r.error, 'err'); return; }
      changed(); closeDlg(); render();
    }
    const revPrefix = z => z.name.replace(/\.in-addr\.arpa$/, '').split('.').reverse().join('.') + '.';
    function ptrDlg() {
      const { z } = zoneOf(S.node); if (!z || !z.rev) return;
      S.dlg = { kind: 'ptr', z: z.name };
      show(`<div class="dn-dlg" role="dialog" aria-label="New Resource Record"><header>New Resource Record${X}</header><nav class="dn-ptabs"><button class="on">Pointer (PTR)</button></nav><div class="dn-dlgb dn-form dn-pbody">
        <label>Host IP Address:<input data-f="ip" value="${esc(revPrefix(z))}" autocomplete="off" spellcheck="false"></label>
        <label>Fully qualified domain name (FQDN):<input data-f="fqdn" value="${esc(z.name)}" disabled></label>
        <label>Host name:<span class="dn-inrow"><input data-f="host" autocomplete="off" spellcheck="false"><button class="dn-btn" disabled>Browse...</button></span></label></div>
        <div class="dn-btns"><button class="dn-btn dn-pri" data-addptr>OK</button><button class="dn-btn" data-x>Cancel</button></div></div>`);
      focusF('ip');
    }
    function addPtr() {
      const d = S.dlg; if (!d || d.kind !== 'ptr') return;
      const z = D().zone(W(), d.z); if (!z) { closeDlg(); return; }
      const ip = val('ip').trim(), host = val('host').trim();
      if (!D().isIp(ip)) { msg('Type the full IP address of the host, like 10.0.0.70.', 'err'); return; }
      const rn = D().revName(D().numIp(D().ipNum(ip)));
      if (!rn.endsWith('.' + z.name)) { msg(`${ip} isn't in this reverse lookup zone. Its addresses start with ${revPrefix(z)}`, 'err'); return; }
      if (!host) { msg('Type the full name of the host, like pos.mochi.local.', 'err'); return; }
      const r = D().addRecord(W(), z.name, { name: D().relName(rn, z.name), type: 'PTR', data: host }, 'gui');
      if (r.error) { msg(r.error, 'err'); return; }
      changed(); closeDlg(); render();
    }
    function delRec(r) {
      if (!r || !r.rec || r.rec.type === 'SOA') return;
      const rec = r.rec, zn = r.z.name;
      confirmBox(`Do you want to delete the record ${r.cells.name} from the server?`, () => { if (D().removeRec(W(), zn, rec, 'gui')) changed(); S.sel = null; render(); });
    }
    function delZone(name) {
      const z = D().zone(W(), name); if (!z || z.kind !== 'Forwarder') return;
      confirmBox(`Do you want to delete the conditional forwarder ${z.name} from the server?\n\nIt is stored in Active Directory, so every DNS server in the domain stops using it.`, () => {
        if (D().removeZone(W(), z.name, 'gui')) changed();
        if (S.node === 'f:' + z.name) S.node = 'cf';
        S.sel = null; render();
      });
    }
    // Properties boxes. Every tab's body is drawn once and shown or hidden, so typing survives a tab switch.
    function propsBox(title, tabs, btns) {
      S.dlg.tab = tabs[0][0];
      show(`<div class="dn-dlg dn-props" role="dialog" aria-label="${esc(title)}"><header>${esc(title)}${X}</header>
        <nav class="dn-ptabs">${tabs.map(([k, l]) => `<button data-ptab="${k}" class="${k === S.dlg.tab ? 'on' : ''}">${esc(l)}</button>`).join('')}</nav>
        ${tabs.map(([k, , h]) => `<div class="dn-dlgb dn-form dn-pbody" data-tabbody="${k}"${k === S.dlg.tab ? '' : ' hidden'}>${h}</div>`).join('')}
        <div class="dn-btns">${btns || '<button class="dn-btn dn-pri" data-pok>OK</button><button class="dn-btn" data-x>Cancel</button>'}</div></div>`);
    }
    function tabTo(k) {
      if (!S.dlg) return; S.dlg.tab = k;
      modal.querySelectorAll('[data-ptab]').forEach(b => b.classList.toggle('on', b.dataset.ptab === k));
      modal.querySelectorAll('[data-tabbody]').forEach(b => { b.hidden = b.dataset.tabbody !== k; });
    }
    const ro = (l, v) => `<label>${esc(l)}<input value="${esc(v)}" disabled></label>`;
    function recProps(r) {
      if (!r || !r.rec) return;
      const rec = r.rec, z = r.z, f = D().fqdn(z, rec);
      S.dlg = { kind: 'rec', z: z.name, rec };
      let h;
      if (rec.type === 'A') h = ro('Host (uses parent domain if left blank):', rec.name === '@' ? '' : rec.name) + ro('Fully qualified domain name (FQDN):', f)
        + `<label>IP address:<input data-f="ip" value="${esc(rec.data)}" autocomplete="off" spellcheck="false"></label><label class="dn-ck"><input type="checkbox" data-f="ptr"> Update associated pointer (PTR) record</label>`;
      else if (rec.type === 'CNAME') h = ro('Alias name (uses parent domain if left blank):', rec.name === '@' ? '' : rec.name) + ro('Fully qualified domain name (FQDN):', f) + ro('Fully qualified domain name (FQDN) for target host:', rec.data);
      else if (rec.type === 'PTR') h = ro('Host IP Address:', r.cells.name) + ro('Fully qualified domain name (FQDN):', f) + ro('Host name:', rec.data);
      else if (rec.type === 'SRV') { const p = (rec.data.match(/\[([^\]]*)\]/g) || []).map(x => x.slice(1, -1)), L = rec.name.split('.'); h = ro('Domain:', (L.slice(2).concat(z.name)).join('.')) + ro('Service:', L[0] || '') + ro('Protocol:', L[1] || '') + ro('Priority:', p[0]) + ro('Weight:', p[1]) + ro('Port number:', p[2]) + ro('Host offering this service:', p[3]); }
      else if (rec.type === 'SOA') { const p = rec.data.split(/,\s*/); h = ro('Serial number:', p[0].replace(/\D/g, '')) + ro('Primary server:', p[1]) + ro('Responsible person:', p[2]); }
      else h = ro(typeName(rec.type) + ':', rec.data);
      h += `<p class="dn-dim">Time to live (TTL): ${ttlTxt(rec.ttl)} (DDDDD:HH.MM.SS)</p><p class="dn-dim">Record time stamp: ${rec.ts ? fmtDate(rec.ts, true) : 'static (made by a person, never scavenged)'}</p>`;
      const edit = rec.type === 'A';
      propsBox(`${r.cells.name} Properties`, [['gen', typeName(rec.type), h]], edit ? '<button class="dn-btn dn-pri" data-rok>OK</button><button class="dn-btn" data-x>Cancel</button><button class="dn-btn" data-rapply>Apply</button>' : null);
    }
    function applyRec() {
      const d = S.dlg; if (!d || d.kind !== 'rec' || d.rec.type !== 'A') return true;
      const ip = val('ip').trim(); if (ip === d.rec.data) return true;
      const r = D().setA(W(), d.z, d.rec, ip, chk('ptr'), 'gui');
      if (r.error) { msg(r.error, 'err'); return false; }
      changed(); render(); return true;
    }
    // The address of a host in one of our zones (for the Name Servers tab).
    const hostIp = h => { h = lc(h).replace(/\.$/, ''); const zz = D().zoneFor(W(), h); const a = zz && zz.recs.find(x => x.type === 'A' && lc(D().fqdn(zz, x)) === h); return a ? a.data : 'Unknown'; };
    function zoneProps(z) {
      D().readZone(W(), z.name, 'gui');
      S.dlg = { kind: 'zone', z: z.name };
      const soa = (z.recs.find(r => r.type === 'SOA') || { data: '[1], dc01.mochi.local., hostmaster.mochi.local.' }).data.split(/,\s*/);
      const ns = z.recs.filter(r => r.type === 'NS' && r.name === '@');
      const gen = `<p class="dn-kv"><span>Status:</span><b>Running</b></p><p class="dn-kv"><span>Type:</span><b>${esc(zoneType(z))}</b></p>
        <p class="dn-kv"><span>Replication:</span><b>All DNS servers in this ${z.rep === 'Forest' ? 'forest' : 'domain'}</b></p><p class="dn-dim">Data is stored in Active Directory.</p>
        <p class="dn-kv"><span>Dynamic updates:</span><b>${z.dyn === 'Secure' ? 'Secure only' : esc(z.dyn || 'None')}</b></p><p class="dn-dim">Secure only: just computers that joined the domain can register their own names.</p>
        <p class="dn-kv"><span>Aging:</span><b>Scavenging of stale resource records is off.</b></p>`;
      const sa = ro('Serial number:', soa[0].replace(/\D/g, '')) + ro('Primary server:', soa[1]) + ro('Responsible person:', soa[2])
        + '<p class="dn-kv"><span>Refresh interval:</span><b>15 minutes</b></p><p class="dn-kv"><span>Retry interval:</span><b>10 minutes</b></p><p class="dn-kv"><span>Expires after:</span><b>1 days</b></p><p class="dn-kv"><span>Minimum (default) TTL:</span><b>1 hours</b></p>';
      const nsb = `<p>Name servers:</p><table class="dn-mini"><tr><th>Server Fully Qualified Domain Name (FQDN)</th><th>IP Address</th></tr>${ns.map(r => `<tr><td>${esc(r.data)}</td><td>[${esc(hostIp(r.data))}]</td></tr>`).join('')}</table>`;
      const zt = '<label class="dn-ck"><input type="checkbox" disabled> Allow zone transfers</label><p class="dn-dim">A zone transfer sends a copy of every record in the zone to another server. It is off: Active Directory already copies the zone to our other DNS servers.</p>';
      propsBox(`${z.name} Properties`, [['gen', 'General', gen], ['soa', 'Start of Authority (SOA)', sa], ['ns', 'Name Servers', nsb], ['zt', 'Zone Transfers', zt]]);
    }
    function fwdProps(name) {
      const z = D().zone(W(), name); if (!z || z.kind !== 'Forwarder') return;
      D().readZone(W(), z.name, 'gui');
      S.dlg = { kind: 'fz', z: z.name };
      const h = `${ro('DNS Domain:', z.name)}<p>Master Servers:</p><table class="dn-mini"><tr><th>IP Address</th><th>Server FQDN</th></tr>${(z.masters || []).map(ip => `<tr><td>${esc(ip)}</td><td>${esc(KNOWN[ip] || '<Unable to resolve>')}</td></tr>`).join('')}</table>
        <label class="dn-ck"><input type="checkbox" checked disabled> Store this conditional forwarder in Active Directory, and replicate it as follows:</label><p class="dn-kv"><span></span><b>All DNS servers in this domain</b></p>
        <p class="dn-kv"><span>Number of seconds before forward queries time out:</span><b>5</b></p>`;
      propsBox(`${z.name} Properties`, [['gen', 'General', h]]);
    }
    function serverProps() {
      const w = W(); D().readServer(w, 'gui');
      S.dlg = { kind: 'server' };
      const ifc = '<p>Select the IP addresses that will serve DNS requests. The server can listen for DNS queries on all IP addresses defined on this computer, or you can limit it to selected IP addresses.</p><p>Listen on:</p><label class="dn-ck"><input type="radio" checked disabled> All IP addresses</label><label class="dn-ck"><input type="radio" disabled> Only the following IP addresses:</label><table class="dn-mini"><tr><th>IP address</th></tr><tr><td>10.0.0.10</td></tr></table>';
      const fw = `<p>Forwarders are DNS servers that this server can use to resolve DNS queries for records that this server cannot resolve.</p><table class="dn-mini"><tr><th>IP Address</th><th>Server FQDN</th></tr>${w.dns.fwd.map(ip => `<tr><td>${esc(ip)}</td><td>${esc(KNOWN[ip] || '<Unable to resolve>')}</td></tr>`).join('') || '<tr><td colspan="2">(none)</td></tr>'}</table>
        <label class="dn-ck"><input type="checkbox" checked disabled> Use root hints if no forwarders are available</label><p class="dn-dim">Note: if conditional forwarders are defined for a domain, they are used instead of these forwarders. To see them, go to the Conditional Forwarders folder in the tree.</p>`;
      const adv = `<p>Server options:</p>${[['Disable recursion (also disables forwarders)', 0], ['Enable BIND secondaries', 0], ['Fail on load if bad zone data', 0], ['Enable round robin', 1], ['Enable netmask ordering', 1], ['Secure cache against pollution', 1]].map(([l, c]) => `<label class="dn-ck"><input type="checkbox"${c ? ' checked' : ''} disabled> ${l}</label>`).join('')}
        <label class="dn-ck"><input type="checkbox" disabled> Enable automatic scavenging of stale records</label><p class="dn-dim">The global query block list (names DC01 refuses to answer, like wpad and isatap) has no box here, in real Windows too. Check it in PowerShell: Get-DnsServerGlobalQueryBlockList.</p>`;
      propsBox('DC01 Properties', [['ifc', 'Interfaces', ifc], ['fwd', 'Forwarders', fw], ['adv', 'Advanced', adv]]);
    }
    function nodeProps() {
      const n = S.node;
      if (n === 'server') serverProps();
      else if (n.slice(0, 2) === 'f:') fwdProps(n.slice(2));
      else if (n.slice(0, 2) === 'z:') { const { z } = zoneOf(n); if (z) zoneProps(z); }
    }
    const openEvt = () => { if (ctx.open) ctx.open('eventvwr', D().AUDIT); };

    function act(k) {
      const r = selRow();
      if (k === 'refresh') { looked(); render(); }
      else if (k === 'help') { if (ctx.help) ctx.help('dns'); }
      else if (k === 'newhost') hostDlg();
      else if (k === 'newcname') aliasDlg();
      else if (k === 'newptr') ptrDlg();
      else if (k === 'del') { if (r && r.rec) delRec(r); else if (r && r.fz) delZone(r.fz.name); else if (!r && S.node.slice(0, 2) === 'f:') delZone(S.node.slice(2)); }
      else if (k === 'props') { if (r && r.rec) recProps(r); else if (r && r.fz) fwdProps(r.fz.name); else if (!r) nodeProps(); }
      else if (k === 'open') { if (r && r.nav) go(r.nav); }
      else if (k === 'evt') openEvt();
      else if (k === 'exit') { if (ctx.close) ctx.close(); }
    }
    const dflt = () => { const k = S.dlg && S.dlg.kind; if (k === 'host') addHost(); else if (k === 'alias') addAlias(); else if (k === 'ptr') addPtr(); else if (k === 'rec') { if (applyRec()) closeDlg(); } else if (k) closeDlg(); };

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
        if (c('[data-addhost]')) { addHost(); return; }
        if (c('[data-addalias]')) { addAlias(); return; }
        if (c('[data-addptr]')) { addPtr(); return; }
        const pt = c('[data-ptab]'); if (pt) { tabTo(pt.dataset.ptab); return; }
        if (c('[data-rapply]')) { applyRec(); return; }
        if (c('[data-rok]')) { if (applyRec()) closeDlg(); return; }
        if (c('[data-pok]')) { closeDlg(); return; }
        return;
      }
      const tw = c('[data-tw]'); if (tw) { if (!tw.disabled) { S.open[tw.dataset.tw] = !S.open[tw.dataset.tw]; render(); } return; }
      const nd = c('[data-node]'); if (nd) { go(nd.dataset.node); return; }
      const tb = c('[data-tb]'); if (tb) { if (!tb.disabled) act(tb.dataset.tb); return; }
      const mn = c('[data-menu]'); if (mn) {
        const k = mn.dataset.menu, b = mn.getBoundingClientRect ? mn.getBoundingClientRect() : { left: 0, bottom: 24 };
        const items = k === 'File' ? [['exit', 'Exit']] : k === 'Action' ? (selRow() ? rowMenu(selRow()) : nodeMenu()) : k === 'View' ? [['refresh', 'Refresh']] : [['help', 'Help Topics']];
        menu(items, b.left, b.bottom); return;
      }
      const th = c('[data-col]'); if (th) { const k = th.dataset.col; S.sort = { col: k, dir: S.sort && S.sort.col === k ? -S.sort.dir : 1 }; render(); return; }
      if (c('[data-evt]')) { openEvt(); return; }
      const tr = c('[data-row]'); if (tr) { S.sel = tr.dataset.row; render(); }
    });
    root.addEventListener('dblclick', e => {
      if (!modal.hidden || !mbox.hidden) return;
      const t = e.target, c = s => (t && t.closest ? t.closest(s) : null);
      const tr = c('[data-row]'); if (tr) { S.sel = tr.dataset.row; const r = selRow(); if (r && r.nav) go(r.nav); else if (r && r.rec) recProps(r); else render(); return; }
      const nd = c('[data-node]'); if (nd) { S.open[nd.dataset.node] = !S.open[nd.dataset.node]; render(); }
    });
    root.addEventListener('contextmenu', e => {
      if (!mbox.hidden) return;
      const t = e.target, c = s => (t && t.closest ? t.closest(s) : null);
      const tr = c('[data-row]'), nd = c('[data-node]');
      if (!tr && !nd) return;
      e.preventDefault();
      if (!modal.hidden && !S.menu) return;
      if (tr) { S.sel = tr.dataset.row; render(); const r = selRow(); if (r) menu(rowMenu(r), e.clientX, e.clientY); }
      else { go(nd.dataset.node); menu(nodeMenu(), e.clientX, e.clientY); }
    });
    root.addEventListener('input', e => {
      const d = S.dlg, t = e.target; if (!d || !t || !t.matches) return;
      if ((d.kind === 'host' || d.kind === 'alias') && t.matches('[data-f="name"]')) { const n = String(t.value || '').trim(); setVal('fqdn', (n ? n + '.' : '') + domOf(d) + '.'); }
      if (d.kind === 'ptr' && t.matches('[data-f="ip"]')) { const ip = String(t.value || '').trim(); setVal('fqdn', D().isIp(ip) ? D().revName(D().numIp(D().ipNum(ip))) : d.z); }
    });
    root.addEventListener('keydown', e => {
      if (e.key === 'Escape') { if (!mbox.hidden) { e.preventDefault(); closeMbox(); return; } if (!modal.hidden) { e.preventDefault(); closeDlg(); return; } }
      if (!mbox.hidden) { if (e.key === 'Enter') { e.preventDefault(); const fn = S.then; closeMbox(); if (fn) fn(); } return; }
      if (!modal.hidden) { if (e.key === 'Enter' && !S.menu && e.target && e.target.matches && e.target.matches('input')) { e.preventDefault(); dflt(); } return; }
      if (e.key === 'F5') { e.preventDefault(); act('refresh'); return; }
      if (e.key === 'Delete') { e.preventDefault(); act('del'); return; }
      if (e.key === 'Enter') { const r = selRow(); if (r) { e.preventDefault(); if (r.nav) go(r.nav); else act('props'); } return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); const L = S.rows; if (!L.length) return;
        const i = L.findIndex(r => r.key === S.sel), n = L[Math.max(0, Math.min(L.length - 1, i < 0 ? 0 : i + (e.key === 'ArrowDown' ? 1 : -1)))];
        S.sel = n.key; render(); const tr = tbody.querySelector('tr.on'); if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
      }
    });

    render();
    return {
      render,
      closeDialogs() { closeDlg(); closeMbox(); },
      onOpen(arg) {
        render();
        if (isOn()) {
          const a = lc(arg || '').replace(/\.$/, '');
          const z = a && D().zone(W(), a);
          if (z) go((z.kind === 'Forwarder' ? 'f:' : 'z:') + z.name);
          else if (a === 'forwarders' || a === 'cf') go('cf');
          else if (a === 'events' || a === 'logs') go('events');
          else if (a === 'server') go('server');
          else looked();
        }
        if (root.focus) root.focus({ preventScroll: true });
      },
      onFocus() { render(); },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.dns = {
    title: 'DNS Manager', short: 'DNS', icon: ICON, size: [0.86, 0.8], kind: 'System',
    keywords: ['dns', 'dns manager', 'dnsmgmt.msc', 'dnsmgmt', 'zone', 'record', 'a record', 'host record', 'cname', 'alias', 'ptr', 'pointer', 'reverse lookup', 'forward lookup', 'conditional forwarder', 'forwarder', 'name server', 'network+'],
    desktop: true, hidden: false, mount,
  };
})();
