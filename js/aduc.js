// aduc.js: Active Directory Users and Computers (dsa.msc), built to look and work like the real console
// on Windows Server 2025: menu bar, toolbar, console tree, details pane, right-click menus, and the real
// property sheets and dialog boxes. It reads and changes the pretend domain in ad.js.
(function () {
  'use strict';
  const A = window.AD;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = s => encodeURIComponent(s), dec = s => decodeURIComponent(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const svg = (inner, vb) => `<svg viewBox="0 0 ${vb || 16} ${vb || 16}" aria-hidden="true" focusable="false">${inner}</svg>`;
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

  // ---------- icons (16 px, classic console look) ----------
  const FOLDER = '<path d="M1 3.2c0-.4.3-.7.7-.7h4.1l1.4 1.5h7.1c.4 0 .7.3.7.7v8.6c0 .4-.3.7-.7.7H1.7c-.4 0-.7-.3-.7-.7z" fill="#dfa52c"/><path d="M1 5.8h14v7.5c0 .4-.3.7-.7.7H1.7c-.4 0-.7-.3-.7-.7z" fill="#ffd45e"/><path d="M1 5.8h14" stroke="#f0bd3c" stroke-width=".6"/>';
  const OUCARD = '<rect x="7" y="7.3" width="6.6" height="5.6" rx=".5" fill="#fff" stroke="#3d6797" stroke-width=".7"/><path d="M8.3 8.9h4M8.3 10.2h4M8.3 11.5h2.6" stroke="#3d6797" stroke-width=".6"/>';
  const U_IN = '<circle cx="8" cy="4.9" r="3" fill="#f4caa0" stroke="#8a5a3c" stroke-width=".6"/><path d="M5 4.5c.2-1.9 1.4-2.8 3-2.8s2.8.9 3 2.8c-.8-.8-1.8-1.1-3-1.1s-2.2.3-3 1.1z" fill="#5a3a22"/><path d="M2.4 15.3c0-3.6 2.5-5.6 5.6-5.6s5.6 2 5.6 5.6z" fill="#3b8ad9" stroke="#1d5ca6" stroke-width=".6"/>';
  const G_IN = '<circle cx="5.3" cy="4.1" r="2.3" fill="#f4caa0" stroke="#8a5a3c" stroke-width=".55"/><path d="M1 11.8c0-2.8 1.9-4.3 4.3-4.3s4.3 1.5 4.3 4.3z" fill="#47a84b" stroke="#2c7a31" stroke-width=".55"/><circle cx="10.6" cy="6.5" r="2.4" fill="#f4caa0" stroke="#8a5a3c" stroke-width=".55"/><path d="M6.1 15.2c0-3 2-4.6 4.5-4.6s4.5 1.6 4.5 4.6z" fill="#3b8ad9" stroke="#1d5ca6" stroke-width=".55"/>';
  const C_IN = '<rect x="1" y="2" width="11.4" height="8.4" rx=".6" fill="#e3e9ef" stroke="#56636f" stroke-width=".7"/><rect x="2.1" y="3.1" width="9.2" height="6.2" fill="#3f9be8"/><path d="M5.2 10.4v1.8h3v-1.8" fill="#a3aeb9"/><path d="M3.8 12.8h5.8" stroke="#56636f" stroke-width="1.1"/><rect x="13" y="4" width="2.4" height="9.4" rx=".3" fill="#ccd4dc" stroke="#56636f" stroke-width=".55"/>';
  const D_IN = '<path d="M8 5v3M4.5 8h7M4.5 8v2M11.5 8v2" stroke="#56636f" stroke-width=".9" fill="none"/><rect x="5.1" y="1" width="5.8" height="4.1" rx=".4" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".7"/><rect x="1.1" y="10" width="6.7" height="4.7" rx=".4" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".7"/><rect x="8.2" y="10" width="6.7" height="4.7" rx=".4" fill="#3f9be8" stroke="#1d5ca6" stroke-width=".7"/>';
  const STAR = '<path d="M12.6.6l.95 2 2.15.25-1.6 1.45.45 2.1-1.95-1.1-1.95 1.1.45-2.1-1.6-1.45 2.15-.25z" fill="#f7b500" stroke="#a87800" stroke-width=".45"/>';
  const LENS = '<circle cx="10" cy="9.4" r="2.7" fill="#eaf4ff" stroke="#34404c" stroke-width="1"/><path d="M12 11.5l2.7 2.7" stroke="#34404c" stroke-width="1.7" stroke-linecap="round"/>';
  const small = inner => `<g transform="translate(0 2) scale(.8)">${inner}</g>`;
  const ICON = {
    root: svg('<path d="M2.2 1.8h9.6a2 2 0 0 1 2 2v11.4H4.2a2 2 0 0 1-2-2z" fill="#2f6fbf"/><path d="M4.2 13.2h9.6" stroke="#fff" stroke-width=".8"/><path d="M8 4.2v5.2M5.4 7h5.2M5.4 7v2.2M10.6 7v2.2" stroke="#fff" stroke-width=".9" fill="none"/><circle cx="8" cy="4.2" r="1.2" fill="#ffd45e"/><circle cx="5.4" cy="9.6" r="1.1" fill="#ffd45e"/><circle cx="10.6" cy="9.6" r="1.1" fill="#ffd45e"/>'),
    saved: svg(FOLDER + LENS),
    domain: svg(D_IN), folder: svg(FOLDER), ou: svg(FOLDER + OUCARD),
    user: svg(U_IN), group: svg(G_IN), computer: svg(C_IN),
  };
  const DIS = '<svg class="dis" viewBox="0 0 8 8" aria-label="disabled"><circle cx="4" cy="4" r="3.6" fill="#fff" stroke="#1b1b1b" stroke-width=".7"/><path d="M4 1.7v4.1M2.2 4.1L4 6l1.8-1.9" stroke="#1b1b1b" stroke-width="1" fill="none"/></svg>';
  const CHEV_R = svg('<path d="M6 4l4 4-4 4" stroke="currentColor" fill="none" stroke-width="1.1"/>');
  const CHEV_D = svg('<path d="M4 6l4 4 4-4" stroke="currentColor" fill="none" stroke-width="1.1"/>');
  const XSVG = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M.8.8l8.4 8.4M9.2.8L.8 9.2" stroke="currentColor" stroke-width="1"/></svg>';
  const TI = { // toolbar
    back: svg('<path d="M13.2 8H3.6M7.4 4.1L3.5 8l3.9 3.9" stroke="#2364aa" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
    fwd: svg('<path d="M2.8 8h9.6M8.6 4.1L12.5 8l-3.9 3.9" stroke="#2364aa" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
    up: svg(FOLDER + '<path d="M11.4 13V6.6M8.8 9l2.6-2.6L14 9" stroke="#1f7a33" stroke-width="1.5" fill="none"/>'),
    tree: svg('<rect x="1.5" y="2.5" width="13" height="11" fill="#fff" stroke="#56636f"/><rect x="1.5" y="2.5" width="13" height="2.2" fill="#4f86cf"/><rect x="2.6" y="5.6" width="3.8" height="7" fill="#cfe2f7"/><path d="M3.3 7h2.4M3.3 8.6h2.4M3.3 10.2h2.4" stroke="#4f86cf" stroke-width=".7"/>'),
    delete: svg('<path d="M4 4l8 8M12 4l-8 8" stroke="#d13438" stroke-width="2.3" stroke-linecap="round"/>'),
    props: svg('<rect x="3" y="1.5" width="10" height="13" fill="#fff" stroke="#56636f"/><path d="M5 4.5h6M5 7h6M5 9.5h6M5 12h3.5" stroke="#4f86cf"/>'),
    refresh: svg('<path d="M13 8.2a5 5 0 1 1-1.6-3.8" stroke="#1f7a33" stroke-width="1.6" fill="none"/><path d="M12.8 1.6v3.6H9.2" fill="none" stroke="#1f7a33" stroke-width="1.6"/>'),
    export: svg('<rect x="2" y="1.5" width="9" height="13" fill="#fff" stroke="#56636f"/><path d="M4 4.5h5M4 7h5M4 9.5h2.5" stroke="#97a3ae"/><path d="M7.5 11.3h6.6M12 8.9l2.4 2.4-2.4 2.4" stroke="#1f7a33" stroke-width="1.4" fill="none"/>'),
    help: svg('<rect x="2.5" y="1.5" width="11" height="13" rx="1" fill="#2f6fbf"/><path d="M6 6.2a2 2 0 1 1 2.7 1.9c-.5.2-.7.5-.7 1v.6" stroke="#fff" stroke-width="1.3" fill="none"/><circle cx="8" cy="11.7" r=".85" fill="#fff"/>'),
    newuser: svg(small(U_IN) + STAR), newgroup: svg(small(G_IN) + STAR), newou: svg(small(FOLDER + OUCARD) + STAR),
    filter: svg('<path d="M1.5 2.5h13l-5 6v4.8l-3 1.7V8.5z" fill="#fff" stroke="#56636f" stroke-linejoin="round"/><path d="M3.5 3.5h9" stroke="#4f86cf"/>'),
    find: svg('<g transform="translate(0 0) scale(.85)">' + D_IN + '</g>' + LENS),
    addgroup: svg(small(G_IN) + '<path d="M12.6 1v6M9.6 4h6" stroke="#1f7a33" stroke-width="1.8"/>'),
  };
  const MBI = { // message box icons
    err: svg('<circle cx="16" cy="16" r="14" fill="#d13438"/><path d="M11 11l10 10M21 11L11 21" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>', 32),
    warn: svg('<path d="M16 3.5L29.5 27.5h-27z" fill="#ffc83d" stroke="#b38600" stroke-linejoin="round"/><path d="M16 11.5v8.5" stroke="#1b1b1b" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="23.6" r="1.6" fill="#1b1b1b"/>', 32),
    info: svg('<circle cx="16" cy="16" r="14" fill="#0067c0"/><circle cx="16" cy="9.6" r="1.9" fill="#fff"/><path d="M16 14v10" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>', 32),
    ques: svg('<circle cx="16" cy="16" r="14" fill="#0067c0"/><path d="M12 12.5a4 4 0 1 1 5.6 3.7c-1 .5-1.6 1.2-1.6 2.3v1" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="16" cy="24" r="1.7" fill="#fff"/>', 32),
  };

  const typeLabel = o => o.type === 'user' ? 'User' : o.type === 'computer' ? 'Computer' : o.type === 'group' ? `${o.category === 'Distribution' ? 'Distribution' : 'Security'} Group - ${o.scope === 'DomainLocal' ? 'Domain Local' : o.scope}` : '';
  const cIcon = c => c.kind === 'domain' ? ICON.domain : c.kind === 'ou' ? ICON.ou : ICON.folder;
  const cType = c => c.kind === 'domain' ? 'Domain' : c.kind === 'ou' ? 'Organizational Unit' : c.kind === 'builtin' ? 'builtinDomain' : 'Container';
  const nk = k => k[0] === '#' ? k : A.normDN(k);
  const VIRT = [
    { dn: 'CN=ForeignSecurityPrincipals,' + A.ROOT, name: 'ForeignSecurityPrincipals', kind: 'container', desc: 'Default container for security identifiers (SIDs) associated with objects from external, trusted domains', virt: true },
    { dn: 'CN=Managed Service Accounts,' + A.ROOT, name: 'Managed Service Accounts', kind: 'container', desc: 'Default container for managed service accounts', virt: true },
  ];

  function mount(root, host) {
    const w = () => host.world();
    const S = {
      at: A.OU.mochi, open: new Set(['#root', nk(A.ROOT), nk(A.OU.mochi), nk(A.OU.staff)]), sel: new Set(), anchor: null, focusKey: null,
      sort: null, cols: [210, 170, 320], treeW: 250, tree: true, back: [], fwd: [], pane: 'tree', items: [],
    };
    root.innerHTML = `<div class="mmc" tabindex="-1">
      <div class="mmc-menubar" role="menubar">${[['file', 'File'], ['action', 'Action'], ['view', 'View'], ['help', 'Help']].map(([k, l]) => `<button class="mb" data-mb="${k}" role="menuitem">${l}</button>`).join('')}</div>
      <div class="mmc-tools" role="toolbar">${[
        ['back', 'Back'], ['fwd', 'Forward'], '|', ['up', 'Up one level'], ['tree', 'Show/Hide Console Tree'], '|',
        ['delete', 'Delete'], ['props', 'Properties'], ['refresh', 'Refresh'], ['export', 'Export List'], '|', ['help', 'Help'], '|',
        ['newuser', 'Create a new user in the current container.'], ['newgroup', 'Create a new group in the current container.'], ['newou', 'Create a new organizational unit in the current container.'],
        ['filter', 'Set Filtering Options'], ['find', 'Find objects in Active Directory Domain Services.'], ['addgroup', 'Add the selected object to a group you specify.'],
      ].map(t => t === '|' ? '<span class="tsep"></span>' : `<button class="tbtn" data-t="${t[0]}" title="${esc(t[1])}" aria-label="${esc(t[1])}">${TI[t[0]]}</button>`).join('')}</div>
      <div class="mmc-main">
        <div class="mmc-tree" tabindex="0" role="tree" aria-label="Console tree"></div>
        <div class="mmc-split" aria-hidden="true"></div>
        <div class="mmc-res"><div class="mmc-desc"></div><div class="mmc-lv" tabindex="0" role="grid" aria-label="Details"></div></div>
      </div>
      <div class="mmc-status"><span></span></div>
      <div class="mmc-layer"></div>
    </div>`;
    const $ = s => root.querySelector(s);
    const mmc = $('.mmc'), treeEl = $('.mmc-tree'), lv = $('.mmc-lv'), layer = $('.mmc-layer');
    const menus = document.createElement('div'); menus.className = 'xmenus'; document.body.appendChild(menus); // menus float above every window, like real ones

    // ---------- the console's tree of containers ----------
    function cont(k) { if (!k || k[0] === '#') return null; return A.container(w(), k) || VIRT.find(v => nk(v.dn) === nk(k)) || null; }
    function kidsOf(k) {
      if (k === '#root') return ['#saved', A.ROOT];
      const c = cont(k); if (!c || c.virt) return [];
      const list = A.children(w(), c.dn).containers.slice();
      if (c.kind === 'domain') list.push(...VIRT);
      return list.sort(byName).map(x => x.dn);
    }
    function nodeInfo(k) {
      if (k === '#root') return { name: 'Active Directory Users and Computers [DC01.mochi.local]', icon: ICON.root, type: '', desc: '' };
      if (k === '#saved') return { name: 'Saved Queries', icon: ICON.saved, type: '', desc: 'Folder to store your favorite queries' };
      const c = cont(k); if (!c) return null;
      return { name: c.name, icon: cIcon(c), type: cType(c), desc: c.desc || '', c };
    }
    function items() {
      const k = S.at;
      const ns = kidsOf(k).map(x => { const n = nodeInfo(x); return { key: 'n:' + x, node: x, name: n.name, type: n.type, desc: n.desc, icon: n.icon }; });
      if (k === '#root') return ns;
      const c = cont(k);
      const os = c && !c.virt ? A.children(w(), c.dn).objects.map(o => ({ key: 'o:' + o.id, o, name: o.name, type: typeLabel(o), desc: o.desc || '', icon: ICON[o.type], dis: o.type !== 'group' && !o.enabled })) : [];
      const f = ['name', 'type', 'desc'][S.sort ? S.sort.col : 0], dir = S.sort ? S.sort.dir : 1;
      const cmp = (a, b) => dir * (String(a[f]).localeCompare(String(b[f]), undefined, { sensitivity: 'base' }) || byName(a, b));
      return ns.sort(cmp).concat(os.sort(cmp));
    }
    function treeHTML() {
      let h = '';
      const walk = (k, d) => {
        const n = nodeInfo(k); if (!n) return;
        const ks = kidsOf(k), op = S.open.has(nk(k)), cur = nk(k) === nk(S.at);
        h += `<div class="tn${cur ? ' sel' : ''}" role="treeitem" aria-selected="${cur}"${ks.length ? ` aria-expanded="${op}"` : ''} data-k="${enc(k)}" style="--d:${d}"><span class="tw" data-tw="1">${ks.length ? (op ? CHEV_D : CHEV_R) : ''}</span><i class="ic">${n.icon}</i><span class="tl">${esc(n.name)}</span></div>`;
        if (op) ks.forEach(x => walk(x, d + 1));
      };
      walk('#root', 0);
      return h;
    }
    function listHTML(its) {
      const head = ['Name', 'Type', 'Description'].map((c, i) => `<th data-col="${i}" style="width:${S.cols[i]}px"><span class="th">${c}</span>${S.sort && S.sort.col === i ? `<i class="sa">${S.sort.dir > 0 ? svg('<path d="M4 10l4-4 4 4" stroke="currentColor" fill="none"/>') : svg('<path d="M4 6l4 4 4-4" stroke="currentColor" fill="none"/>')}</i>` : ''}<span class="rz" data-rz="${i}"></span></th>`).join('');
      const rows = its.map(it => `<tr data-k="${enc(it.key)}" class="${S.sel.has(it.key) ? 'sel' : ''}${S.focusKey === it.key ? ' fk' : ''}" role="row"><td><span class="nm"><i class="ic">${it.icon}${it.dis ? DIS : ''}</i><span>${esc(it.name)}</span></span></td><td>${esc(it.type)}</td><td>${esc(it.desc)}</td><td class="fill"></td></tr>`).join('');
      return `<table style="min-width:${S.cols.reduce((a, b) => a + b, 0) + 20}px"><thead><tr>${head}<th class="fill"></th></tr></thead><tbody>${rows}</tbody></table>${its.length ? '' : '<p class="empty">There are no items to show in this view.</p>'}`;
    }
    function render() {
      if (!w()) return;
      if (S.at[0] !== '#' && !cont(S.at)) S.at = A.ROOT;
      const its = items(); S.items = its;
      for (const k of [...S.sel]) if (!its.some(i => i.key === k)) S.sel.delete(k);
      const ts = treeEl.scrollTop, ls = lv.scrollTop, lx = lv.scrollLeft;
      treeEl.innerHTML = treeHTML(); lv.innerHTML = listHTML(its);
      treeEl.scrollTop = ts; lv.scrollTop = ls; lv.scrollLeft = lx;
      $('.mmc-main').classList.toggle('notree', !S.tree);
      treeEl.style.width = S.treeW + 'px';
      const n = nodeInfo(S.at);
      $('.mmc-desc').innerHTML = `<span class="dn">${esc(n.name)}</span>${S.at === '#root' ? '' : `<span class="dc">${its.length} object${its.length === 1 ? '' : 's'}</span>`}`;
      tools();
    }
    function peek() {
      const c = cont(S.at); if (!c || c.virt) return;
      const W = w();
      for (const o of A.children(W, c.dn).objects) W.log.push({ t: Date.now(), op: 'peek', id: o.id, by: 'gui' });
      if (W.log.length > 600) W.log.splice(0, W.log.length - 600);
    }
    function go(k, opt) {
      opt = opt || {};
      if (nk(k) !== nk(S.at) && opt.hist !== false) { S.back.push(S.at); if (S.back.length > 50) S.back.shift(); S.fwd = []; }
      S.at = k; S.sel.clear(); S.anchor = null; S.focusKey = null;
      S.open.add('#root');
      if (k[0] !== '#') { let p = k; while (p && nk(p) !== nk(A.ROOT)) { p = A.parentDN(p); if (p) S.open.add(nk(p)); } }
      peek(); render();
    }
    function upKey(k) { if (k === '#root') return null; if (k === '#saved' || nk(k) === nk(A.ROOT)) return '#root'; return A.parentDN(k); }
    function refresh() { peek(); render(); }
    function changed() { if (host.changed) host.changed(); render(); REFRESH.forEach(f => f()); }

    // What the toolbar and the Action menu work on: the selected items in the details pane, or the tree's current folder.
    function itemByKey(key) {
      if (key.startsWith('o:')) { const o = A.byId(w(), key.slice(2)); return o ? { key, o } : null; }
      if (key.startsWith('n:')) return { key, node: key.slice(2) };
      return null;
    }
    function targets() {
      if (S.pane === 'list' && S.sel.size) return [...S.sel].map(itemByKey).filter(Boolean);
      return [{ key: 'n:' + S.at, node: S.at }];
    }
    const canNewIn = k => { const c = cont(k); return !!c && !c.virt && c.kind !== 'builtin'; };
    const hasProps = k => k[0] !== '#';
    function tools() {
      const tg = targets(), objs = tg.filter(t => t.o).map(t => t.o), node = tg.length === 1 ? tg[0].node : null, c = cont(S.at);
      const st = {
        back: S.back.length > 0, fwd: S.fwd.length > 0, up: S.at !== '#root', tree: true,
        delete: (objs.length > 0 && objs.length === tg.length) || (!!node && !!cont(node) && cont(node).kind === 'ou'),
        props: (objs.length === 1 && tg.length === 1) || (!!node && hasProps(node)), refresh: true, export: false, help: true,
        newuser: canNewIn(S.at), newgroup: canNewIn(S.at), newou: !!c && !c.virt && (c.kind === 'ou' || c.kind === 'domain'),
        filter: false, find: true, addgroup: objs.length > 0 && objs.length === tg.length,
      };
      root.querySelectorAll('.mmc-tools [data-t]').forEach(b => { b.disabled = !st[b.dataset.t]; });
    }

    // ---------- menus: the menu bar and right-click menus ----------
    const SEP = { sep: true };
    let MS = null; // open menu: { levels: [panel...], bar, tg }
    function closeMenus() { menus.innerHTML = ''; MS = null; root.querySelectorAll('.mb.on, .tn.ctx').forEach(b => b.classList.remove('on', 'ctx')); }
    function menuPanel(list, x, y, level) {
      const el = document.createElement('div');
      el.className = 'xm'; el.setAttribute('role', 'menu'); el.tabIndex = -1;
      el.innerHTML = list.map((it, i) => it.sep ? '<div class="xms" role="separator"></div>' : `<button class="xmi" role="menuitem" data-i="${i}"${it.dis ? ' disabled aria-disabled="true"' : ''}><span class="xck">${it.check ? '&#9679;' : ''}</span><span class="xml">${esc(it.label)}</span><span class="xma">${it.sub ? CHEV_R : ''}</span></button>`).join('');
      el._list = list; el._level = level;
      menus.appendChild(el);
      el.style.left = clamp(x, 2, innerWidth - el.offsetWidth - 2) + 'px';
      el.style.top = clamp(y, 2, innerHeight - el.offsetHeight - 2) + 'px';
      return el;
    }
    function openMenu(list, x, y, tg, bar) {
      closeMenus();
      MS = { levels: [], bar: bar || null, tg };
      const p = menuPanel(list, x, y, 0); MS.levels.push(p);
      if (bar) { const b = root.querySelector(`.mb[data-mb="${bar}"]`); if (b) b.classList.add('on'); }
      p.focus();
    }
    function closeLevels(n) { while (MS && MS.levels.length > n) MS.levels.pop().remove(); }
    function openSub(btn) {
      const panel = btn.closest('.xm'), lvl = panel._level, it = panel._list[+btn.dataset.i];
      closeLevels(lvl + 1);
      if (!it || !it.sub || btn.disabled) return null;
      const b = btn.getBoundingClientRect();
      const p = menuPanel(it.sub, b.right - 3, b.top - 4, lvl + 1);
      if (b.right + p.offsetWidth > innerWidth) p.style.left = Math.max(2, b.left - p.offsetWidth + 3) + 'px';
      MS.levels.push(p);
      return p;
    }
    function pickMenu(btn) {
      const it = btn.closest('.xm')._list[+btn.dataset.i];
      if (!it || btn.disabled) return;
      if (it.sub) { const p = openSub(btn); if (p) { const f = p.querySelector('.xmi:not([disabled])'); if (f) f.focus(); } return; }
      const tg = MS && MS.tg; closeMenus();
      if (it.id) run(it.id, tg);
    }
    function barItems(key) {
      if (key === 'file') return [{ label: 'New', dis: true }, { label: 'Open...', dis: true }, { label: 'Save', dis: true }, { label: 'Save As...', dis: true }, SEP, { label: 'Add/Remove Snap-in...', dis: true }, { label: 'Options...', dis: true }, SEP, { label: '1 C:\\Windows\\system32\\dsa.msc', dis: true }, SEP, { id: 'exit', label: 'Exit' }];
      if (key === 'action') return actionItems(targets());
      if (key === 'view') return viewItems();
      return [{ id: 'help', label: 'Help Topics' }, { label: 'TechCenter Web Site', dis: true }, SEP, { id: 'aboutmmc', label: 'About Microsoft Management Console...' }, { id: 'about', label: 'About Active Directory Users and Computers...' }];
    }
    function openBar(key) {
      const br = root.querySelector(`.mb[data-mb="${key}"]`).getBoundingClientRect();
      openMenu(barItems(key), br.left, br.bottom, targets(), key);
    }
    const viewItems = () => [{ label: 'Add/Remove Columns...', dis: true }, SEP, { label: 'Large Icons', dis: true }, { label: 'Small Icons', dis: true }, { label: 'List', dis: true }, { label: 'Detail', check: true }, SEP,
      { label: 'Users, Contacts, Groups, and Computers as containers', dis: true }, { label: 'Advanced Features', dis: true }, SEP, { label: 'Filter Options...', dis: true }, { label: 'Customize...', dis: true }];
    function actionItems(tg) {
      const objs = tg.filter(t => t.o).map(t => t.o);
      if (objs.length && objs.length === tg.length) return objMenu(objs);
      if (tg.length === 1 && tg[0].node) return nodeMenu(tg[0].node);
      return [{ label: 'Cut', dis: true }, { label: 'Delete', dis: true }, SEP, { label: 'Properties', dis: true }, SEP, { id: 'help', label: 'Help' }];
    }
    function objMenu(objs) {
      const one = objs.length === 1 ? objs[0] : null, t = objs.every(o => o.type === objs[0].type) ? objs[0].type : 'mixed';
      const top = [];
      if (one && t === 'user') top.push({ id: 'copy', label: 'Copy...' });
      top.push({ id: 'addgroup', label: 'Add to a group...' });
      if (objs.every(o => o.type !== 'group')) {
        if (one) top.push(one.enabled ? { id: 'disable', label: 'Disable Account' } : { id: 'enable', label: 'Enable Account' });
        else top.push({ id: 'enable', label: 'Enable Account' }, { id: 'disable', label: 'Disable Account' });
      }
      if (one && t === 'user') top.push({ id: 'reset', label: 'Reset Password...' });
      if (one && t === 'computer') top.push({ id: 'resetcomp', label: 'Reset Account' });
      top.push({ id: 'move', label: 'Move...' });
      if (t === 'user') top.push({ label: 'Open Home Page', dis: true }, { label: 'Send Mail', dis: true });
      if (t === 'group') top.push({ label: 'Send Mail', dis: true });
      if (one && t === 'computer') top.push({ label: 'Manage', dis: true });
      const tasks = top.concat(t === 'user' || t === 'computer' ? [{ label: 'Resultant Set of Policy (Planning)...', dis: true }, { label: 'Resultant Set of Policy (Logging)...', dis: true }] : []);
      return top.concat([SEP, { label: 'All Tasks', sub: tasks }, SEP, { label: 'Cut', dis: true }, { id: 'delete', label: 'Delete' }, { id: 'rename', label: 'Rename', dis: !(one && t === 'user') }, SEP, { id: 'props', label: 'Properties', dis: !one }, SEP, { id: 'help', label: 'Help' }]);
    }
    function nodeMenu(k) {
      const view = { label: 'View', sub: viewItems() };
      if (k === '#root') return [{ label: 'Change Domain...', dis: true }, { label: 'Change Domain Controller...', dis: true }, { label: 'Operations Masters...', dis: true }, SEP, view, SEP, { id: 'refresh', label: 'Refresh' }, { label: 'Export List...', dis: true }, SEP, { id: 'help', label: 'Help' }];
      if (k === '#saved') return [{ label: 'New', sub: [{ label: 'Query...', dis: true }, { label: 'Folder', dis: true }] }, { label: 'Import Query Definition...', dis: true }, SEP, view, SEP, { id: 'refresh', label: 'Refresh' }, { label: 'Export List...', dis: true }, SEP, { id: 'help', label: 'Help' }];
      const c = cont(k); if (!c) return [{ id: 'help', label: 'Help' }];
      const isDom = c.kind === 'domain', isOU = c.kind === 'ou', canNew = canNewIn(k);
      const NEW = [['', 'Computer'], ['', 'Contact'], ['newgroup', 'Group'], ['', 'InetOrgPerson'], ['', 'msDS-ShadowPrincipalContainer'], ['', 'msImaging-PSPs'], ['', 'MSMQ Queue Alias'], ['newou', 'Organizational Unit'], ['', 'Printer'], ['newuser', 'User'], ['', 'Shared Folder']]
        .map(([id, label]) => ({ id, label, dis: !id || (id === 'newou' && !(isOU || isDom)) }));
      const it = [{ label: 'Delegate Control...', dis: true }];
      if (isOU) it.push({ label: 'Move...', dis: true });
      it.push({ id: 'find', label: 'Find...' });
      if (isDom) it.push({ label: 'Change Domain...', dis: true }, { label: 'Change Domain Controller...', dis: true }, { label: 'Raise domain functional level...', dis: true }, { label: 'Operations Masters...', dis: true });
      it.push(SEP);
      if (canNew) it.push({ label: 'New', sub: NEW });
      it.push({ label: 'All Tasks', sub: [{ label: 'Delegate Control...', dis: true }, { id: 'find', label: 'Find...' }] }, SEP, view, SEP);
      if (!isDom) it.push({ label: 'Cut', dis: true }, { id: 'delete', label: 'Delete', dis: !isOU }, { label: 'Rename', dis: true });
      it.push({ id: 'refresh', label: 'Refresh' }, { label: 'Export List...', dis: true }, SEP, { id: 'props', label: 'Properties' }, SEP, { id: 'help', label: 'Help' });
      return it;
    }
    menus.addEventListener('mouseover', e => {
      const b = e.target.closest('.xmi'); if (!b || !MS) return;
      b.focus();
      const panel = b.closest('.xm'), it = panel._list[+b.dataset.i];
      if (it && it.sub && !b.disabled) { if (!MS.levels[panel._level + 1] || MS.levels[panel._level + 1]._from !== b) { const p = openSub(b); if (p) p._from = b; } }
      else closeLevels(panel._level + 1);
    });
    menus.addEventListener('click', e => { const b = e.target.closest('.xmi'); if (b) pickMenu(b); });
    menus.addEventListener('contextmenu', e => e.preventDefault());
    menus.addEventListener('keydown', e => {
      if (!MS) return;
      const panel = e.target.closest('.xm') || MS.levels[MS.levels.length - 1];
      const btns = [...panel.querySelectorAll('.xmi:not([disabled])')], i = btns.indexOf(document.activeElement);
      const k = e.key;
      if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); const n = btns[(i + (k === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length] || btns[0]; if (n) n.focus(); }
      else if (k === 'ArrowRight') { e.preventDefault(); const b = btns[i]; const it = b && panel._list[+b.dataset.i]; if (it && it.sub) pickMenu(b); else if (MS.bar) { const keys = ['file', 'action', 'view', 'help']; openBar(keys[(keys.indexOf(MS.bar) + 1) % 4]); } }
      else if (k === 'ArrowLeft') { e.preventDefault(); if (panel._level > 0) { const from = panel._from; closeLevels(panel._level); if (from) from.focus(); } else if (MS.bar) { const keys = ['file', 'action', 'view', 'help']; openBar(keys[(keys.indexOf(MS.bar) + 3) % 4]); } }
      else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); if (panel._level > 0) { const from = panel._from; closeLevels(panel._level); if (from) from.focus(); } else { closeMenus(); (S.pane === 'list' ? lv : treeEl).focus(); } }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (btns[i]) pickMenu(btns[i]); }
      else if (k === 'Tab') { e.preventDefault(); }
    });
    const outside = e => { if (MS && !menus.contains(e.target) && !(e.target.closest && e.target.closest('.mb'))) closeMenus(); };
    document.addEventListener('pointerdown', outside, true);

    // ---------- dialog boxes, drawn like real Win32 dialogs ----------
    const DLGS = [];
    let zTop = 1;
    function popupHost(el) { if (host.popup) host.popup(el); else layer.appendChild(el); }
    function dialog(o) {
      // o: { title, body, buttons: [[key, label, {def, dis, left}]], onButton(key, d) (false keeps it open), owner, modal, width, cls, help, onOpen, onClose }
      const el = document.createElement('div');
      el.className = 'xd' + (o.cls ? ' ' + o.cls : '');
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', o.title);
      const btns = o.buttons === undefined ? [['ok', 'OK', { def: true }], ['cancel', 'Cancel']] : o.buttons;
      el.innerHTML = `<div class="xd-t"><span class="xd-tt">${esc(o.title)}</span>${o.help ? '<button class="xd-tb xd-q" data-b="_help" aria-label="Help" title="Help">?</button>' : ''}<button class="xd-tb xd-x" data-b="${btns && btns.some(b => b[0] === 'cancel') ? 'cancel' : '_x'}" aria-label="Close" title="Close">${XSVG}</button></div>
        <div class="xd-b">${o.body}</div>${btns && btns.length ? `<div class="xd-f">${btns.map(([k, l, f]) => `<button class="xb${f && f.def ? ' def' : ''}${f && f.left ? ' left' : ''}" data-b="${k}"${f && f.dis ? ' disabled' : ''}>${l}</button>`).join('')}</div>` : ''}`;
      if (o.width) el.style.width = typeof o.width === 'number' ? o.width + 'px' : o.width;
      const d = { el, o, owner: o.owner || null, close: () => closeDlg(d), q: s => el.querySelector(s), v: id => el.querySelector('#' + id) };
      popupHost(el);
      if (!host.popup) el.style.zIndex = ++zTop;
      position(d);
      if (o.modal !== false) block(d);
      DLGS.push(d);
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-b]'); if (!b || b.disabled) return;
        e.preventDefault();
        const k = b.dataset.b;
        if (k === '_help') { if (host.help) host.help(); return; }
        if (k === '_x') { closeDlg(d); return; }
        const r = o.onButton ? o.onButton(k, d) : undefined;
        if (r === false) return;
        if (['ok', 'cancel', 'yes', 'no', 'close'].includes(k) || r === true) closeDlg(d);
      });
      el.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); const c = el.querySelector('.xd-f [data-b=cancel], .xd-f [data-b=close], .xd-f [data-b=no]'); if (c) c.click(); else closeDlg(d); return; }
        if (e.key === 'Enter') {
          const t = e.target;
          if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.closest('.xlist')) return;
          const def = el.querySelector('.xd-f .xb.def:not([disabled])');
          if (def) { e.preventDefault(); def.click(); }
        }
      });
      el.addEventListener('pointerdown', () => { if (!host.popup) el.style.zIndex = ++zTop; });
      drag(d);
      if (o.onOpen) o.onOpen(d);
      setTimeout(() => { if (d.closed) return; const f = el.querySelector('[autofocus]') || el.querySelector('.xd-b input:not([disabled]):not([readonly]):not([type=radio]):not([type=checkbox]), .xd-b [contenteditable], .xd-f .xb.def'); if (f) f.focus(); }, 20);
      return d;
    }
    function position(d) {
      const par = d.el.parentElement; if (!par) return;
      const pr = par.getBoundingClientRect(), or = (d.owner ? d.owner.el : mmc).getBoundingClientRect();
      const ww = d.el.offsetWidth, hh = d.el.offsetHeight;
      let x = or.left - pr.left + (or.width - ww) / 2, y = or.top - pr.top + Math.max(10, (or.height - hh) / 2.4);
      if (d.o.modal === false) { const n = DLGS.filter(x2 => x2.o.modal === false && !x2.closed).length; x += n * 22; y += n * 22; }
      d.el.style.left = Math.round(clamp(x, 4, Math.max(4, pr.width - ww - 4))) + 'px';
      d.el.style.top = Math.round(clamp(y, 4, Math.max(4, pr.height - hh - 4))) + 'px';
    }
    function drag(d) {
      const bar = d.el.querySelector('.xd-t');
      bar.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.target.closest('.xd-tb')) return;
        e.preventDefault(); bar.setPointerCapture(e.pointerId);
        const pr = d.el.parentElement.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, ox = d.el.offsetLeft, oy = d.el.offsetTop;
        const mv = ev => { d.el.style.left = clamp(ox + ev.clientX - sx, -d.el.offsetWidth + 80, pr.width - 60) + 'px'; d.el.style.top = clamp(oy + ev.clientY - sy, 0, pr.height - 28) + 'px'; };
        const up = () => { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
        bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
      });
    }
    function block(d) { // a modal box blocks its owner (the console, or the dialog that opened it) until it closes
      const tgt = d.owner ? d.owner.el : mmc;
      let sh = [...tgt.children].find(c => c.classList.contains('xshield'));
      if (!sh) {
        sh = document.createElement('div'); sh.className = 'xshield'; sh._by = [];
        sh.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); const top = sh._by[sh._by.length - 1]; if (top) flash(top); });
        sh.addEventListener('contextmenu', e => e.preventDefault());
        tgt.appendChild(sh);
      }
      sh._by.push(d); d.shield = sh;
    }
    function flash(d) {
      d.el.classList.remove('flash'); void d.el.offsetWidth; d.el.classList.add('flash');
      const f = d.el.querySelector('.xd-f .xb.def') || d.el; if (f.focus) f.focus();
    }
    function closeDlg(d) {
      if (d.closed) return; d.closed = true;
      DLGS.filter(x => x.owner === d).forEach(closeDlg);
      if (d.shield) { d.shield._by = d.shield._by.filter(x => x !== d); if (!d.shield._by.length) d.shield.remove(); }
      d.el.remove(); DLGS.splice(DLGS.indexOf(d), 1);
      if (d.o.onClose) d.o.onClose(d);
      const next = d.owner && !d.owner.closed ? d.owner.el.querySelector('.xd-f .xb.def') : null;
      if (next) next.focus(); else if (!d.owner && !DLGS.some(x => x.o.modal !== false)) (S.pane === 'list' ? lv : treeEl).focus({ preventScroll: true });
    }
    function closeAll() { DLGS.slice().reverse().forEach(closeDlg); closeMenus(); }

    // Message boxes. Kiwi's learning tips sit in their own strip so nobody thinks they're part of Windows.
    function msg(text, opt) {
      opt = opt || {};
      const paras = String(text).split('\n').map(p => p.trim() ? `<p>${esc(p)}</p>` : '').join('');
      return dialog({
        title: opt.title || 'Active Directory Domain Services', cls: 'xmsg', owner: opt.owner, width: 'auto',
        body: `<div class="xmsg-m"><i class="xmsg-i">${MBI[opt.icon || 'info']}</i><div class="xmsg-tx">${paras}</div></div>${opt.hint ? `<div class="kiwi"><b>&#9825; Kiwi's tip</b> <span>(not part of Windows)</span><p>${esc(opt.hint)}</p></div>` : ''}`,
        buttons: opt.buttons || [['ok', 'OK', { def: true }]], onButton: opt.onButton, onClose: opt.onClose,
      });
    }
    const errorBox = (text, hint, owner) => msg(text, { icon: 'err', hint, owner });
    const infoBox = (text, owner) => msg(text, { icon: 'info', owner });
    const ask = (text, yes, owner, icon) => msg(text, { icon: icon || 'warn', owner, buttons: [['yes', 'Yes', { def: true }], ['no', 'No']], onButton: k => { if (k === 'yes') yes(); } });
    function attempt(fn, owner, wrap) {
      try { fn(); return true; } catch (e) {
        if (e instanceof A.ADError) { errorBox(wrap ? wrap(e.message) : e.message, e.hint, owner); return false; }
        throw e;
      }
    }

    // ---------- form bits ----------
    const tb = (id, val, attrs) => `<input class="xt" id="${id}" value="${esc(val)}" ${attrs || ''} autocomplete="off" spellcheck="false">`;
    const ck = (id, label, on, attrs) => `<label class="xc"><input type="checkbox"${id ? ` id="${id}"` : ''}${on ? ' checked' : ''} ${attrs || ''}><span>${label}</span></label>`;
    const rb = (name, id, label, on, attrs) => `<label class="xc"><input type="radio" name="${name}"${id ? ` id="${id}"` : ''}${on ? ' checked' : ''} ${attrs || ''}><span>${label}</span></label>`;
    const bt = (k, label, attrs) => `<button class="xb" data-b="${k}" ${attrs || ''}>${label}</button>`;
    const lbl = t => `<span class="xl">${t}</span>`;
    const hr = '<div class="xhr"></div>';
    const head = (icon, name) => `<div class="xhead"><i class="ic big">${icon}</i><span>${esc(name)}</span></div>`;
    let uid = 0;
    // Win32 tab control. With more tabs than fit, they wrap into rows, and the row you click moves next to the page (like real Windows).
    function tabsHTML(rows) {
      return `<div class="xtabs" data-rows="${rows.length}">${rows.map((r, i) => `<div class="xtr" data-r="${i}">${r.map(t => `<button class="xtab" data-tab="${esc(t)}" role="tab">${esc(t)}</button>`).join('')}</div>`).join('')}</div>`;
    }
    function tabs(d, rows, first) {
      const strip = d.q('.xtabs');
      const show = name => {
        const ri = rows.findIndex(r => r.includes(name));
        if (ri > -1 && ri !== rows.length - 1) { const r = rows.splice(ri, 1)[0]; rows.push(r); strip.innerHTML = tabsHTML(rows).replace(/^<div class="xtabs"[^>]*>|<\/div>$/g, ''); }
        strip.querySelectorAll('.xtab').forEach(b => { const on = b.dataset.tab === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
        d.el.querySelectorAll('.xpg').forEach(p => { p.hidden = p.dataset.pg !== name; });
        d.tab = name;
      };
      strip.addEventListener('click', e => { const b = e.target.closest('.xtab'); if (b) { show(b.dataset.tab); b.focus && strip.querySelector(`.xtab[data-tab="${CSS.escape(b.dataset.tab)}"]`).focus(); } });
      strip.addEventListener('keydown', e => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const all = rows.flat(), i = all.indexOf(d.tab), n = all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
        show(n); strip.querySelector(`.xtab[data-tab="${CSS.escape(n)}"]`).focus(); e.preventDefault();
      });
      show(first || rows[rows.length - 1][0]);
      d.showTab = show;
    }
    // A plain Win32 list view (used inside dialogs). cols: [[title, width]], rows: [{key, cells:[html...]}]
    function listView(cls, cols, rows, opt) {
      opt = opt || {};
      return `<div class="xlist ${cls}" tabindex="0" data-multi="${opt.multi ? 1 : 0}"><table><thead><tr>${cols.map(([t, wd]) => `<th style="width:${wd}px">${t}</th>`).join('')}<th class="fill"></th></tr></thead><tbody>${rows.map(r => `<tr data-k="${enc(r.key)}">${r.cells.map(c => `<td>${c}</td>`).join('')}<td class="fill"></td></tr>`).join('')}</tbody></table>${rows.length || !opt.empty ? '' : `<p class="empty">${opt.empty}</p>`}</div>`;
    }
    function wireList(d, sel, onChange, onOpen) { // click to select (Ctrl/Shift for more when multi), double-click to open
      const box = d.q(sel); if (!box) return;
      let anchor = null;
      const rowsOf = () => [...box.querySelectorAll('tbody tr')];
      box.addEventListener('click', e => {
        const r = e.target.closest('tbody tr'), multi = box.dataset.multi === '1';
        if (!r) { if (!e.ctrlKey) rowsOf().forEach(x => x.classList.remove('sel')); onChange && onChange(); return; }
        const all = rowsOf();
        if (multi && e.shiftKey && anchor) { const a = all.indexOf(anchor), b = all.indexOf(r); all.forEach((x, i) => x.classList.toggle('sel', i >= Math.min(a, b) && i <= Math.max(a, b))); }
        else if (multi && e.ctrlKey) { r.classList.toggle('sel'); anchor = r; }
        else { all.forEach(x => x.classList.toggle('sel', x === r)); anchor = r; }
        onChange && onChange();
      });
      box.addEventListener('dblclick', e => { const r = e.target.closest('tbody tr'); if (r && onOpen) onOpen(dec(r.dataset.k)); });
      box.addEventListener('keydown', e => {
        const all = rowsOf(); if (!all.length) return;
        const cur = all.findIndex(x => x.classList.contains('fk') || x.classList.contains('sel'));
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const n = clamp(cur + (e.key === 'ArrowDown' ? 1 : -1), 0, all.length - 1);
          all.forEach((x, i) => { x.classList.toggle('sel', i === n); x.classList.toggle('fk', i === n); });
          anchor = all[n]; all[n].scrollIntoView({ block: 'nearest' }); onChange && onChange();
        } else if (e.key === 'Enter' && cur > -1 && onOpen) { e.preventDefault(); e.stopPropagation(); onOpen(dec(all[cur].dataset.k)); }
      });
    }
    const selKeys = (d, sel) => [...d.el.querySelectorAll(sel + ' tbody tr.sel')].map(r => dec(r.dataset.k));
    const nameCell = (o) => `<span class="nm"><i class="ic">${ICON[o.type] || ICON.folder}${o.type && o.type !== 'group' && o.enabled === false ? DIS : ''}</i><span>${esc(o.name)}</span></span>`;

    function peekObjs(list) { const W = w(); for (const o of list) W.log.push({ t: Date.now(), op: 'peek', id: o.id, by: 'gui' }); if (W.log.length > 600) W.log.splice(0, W.log.length - 600); }
    function raise(d) { if (host.popup) d.el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); else d.el.style.zIndex = ++zTop; flash(d); }

    // ---------- the real "Select Users, Contacts, Computers, or Groups" box ----------
    function typeText(types) {
      const t = types.slice().sort().join(',');
      if (t === 'group') return 'Groups or Built-in security principals';
      if (t === 'user') return 'User or Contact';
      if (t === 'computer,group,user') return 'Users, Service Accounts, Groups, or Other objects';
      return types.map(x => ({ user: 'Users', group: 'Groups', computer: 'Computers' })[x]).join(', ');
    }
    function picker(opt) { // { title, types, exclude, owner, single } -> Promise<objects[]>
      return new Promise(resolve => {
        let types = opt.types.slice(), done = false;
        const finish = v => { if (!done) { done = true; resolve(v); } };
        const pool = () => w().objects.filter(o => types.includes(o.type) && !(opt.exclude || []).includes(o.id));
        const kindName = () => types.length === 1 ? ({ user: 'User', group: 'Group', computer: 'Computer' })[types[0]] : 'Object';
        function anr(q) { // ambiguous name resolution, like AD: exact names first, then "starts with" on any name field
          q = A.lc(q.trim()).replace(/^mochi\\/, '');
          if (!q) return [];
          const P = pool();
          const ex = P.filter(o => [o.name, o.sam, o.display, o.upn, String(o.sam || '').replace(/\$$/, '')].some(v => v && A.lc(v) === q));
          if (ex.length) return ex;
          return P.filter(o => [o.name, o.sam, o.given, o.surname, o.display, o.upn].some(v => v && A.lc(v).startsWith(q))).sort(byName);
        }
        function tokens(box) {
          const out = [];
          box.childNodes.forEach(n => {
            if (n.nodeType === 1 && n.dataset && n.dataset.id && n.textContent === n.dataset.nm) out.push({ id: n.dataset.id, text: n.textContent });
            else String(n.textContent || '').split(/[;\n]/).forEach(s => { s = s.trim(); if (s) out.push({ text: s, id: null }); });
          });
          return out;
        }
        function setBox(box, toks) {
          box.innerHTML = toks.map(t => t.id ? `<u data-id="${esc(t.id)}" data-nm="${esc(t.text)}">${esc(t.text)}</u>` : esc(t.text)).join('; ');
          if (document.activeElement === box) { const r = document.createRange(); r.selectNodeContents(box); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
        }
        function multiFound(text, list, owner) {
          return new Promise(res => {
            let out = null;
            dialog({
              title: 'Multiple Names Found', owner, width: 560, help: true,
              body: `<p>More than one object matched the name "${esc(text)}". Select one or more names from this list, or, reenter the name.</p><div class="xsp"></div>${lbl('Matching names:')}
                ${listView('mf', [['Name', 160], ['E-Mail Address', 130], ['Description', 150], ['In Folder', 170]], list.map(o => ({ key: o.id, cells: [nameCell(o), esc(o.email || ''), esc(o.desc || ''), esc(A.canonical(o.parent))] })), { multi: !opt.single })}`,
              onOpen: dd => { wireList(dd, '.mf', null, () => dd.q('.xd-f [data-b=ok]').click()); const f = dd.q('.mf tbody tr'); if (f) f.classList.add('sel'); },
              onButton: (k, dd) => { if (k === 'ok') { const ids = selKeys(dd, '.mf'); if (!ids.length) return false; out = ids.map(id => A.byId(w(), id)).filter(Boolean); } },
              onClose: () => res(out),
            });
          });
        }
        function notFound(text, owner) {
          return new Promise(res => {
            let out = null;
            dialog({
              title: 'Name Not Found', owner, width: 460, help: true,
              body: `<p>An object (${kindName()}) with the following name cannot be found:</p><p class="xq">"${esc(text)}"</p><p>Check the selected object types and location for accuracy and ensure that you typed the object name correctly, or remove this object from the selection.</p>
                <div class="xgrp">${rb('nf', 'nf_fix', 'Correct this object information and search again', true)}<div class="xind">${lbl('Select this object type:')}<div class="xrow">${tb('nf_ty', kindName(), 'readonly')}${bt('_none', 'Object Types...', 'disabled')}</div>${lbl('From this location:')}<div class="xrow">${tb('nf_lo', A.DOMAIN, 'readonly')}${bt('_none', 'Locations...', 'disabled')}</div>${lbl('Enter the object name:')}${tb('nf_t', text, 'autofocus')}</div>
                ${rb('nf', 'nf_rem', `Remove "${esc(text)}" from the selection`, false)}</div>`,
              onButton: (k, dd) => { if (k === 'ok') out = dd.v('nf_rem').checked ? '' : dd.v('nf_t').value.trim(); },
              onClose: () => res(out),
            });
          });
        }
        async function checkNames(dd) {
          const box = dd.q('.xnames'), toks = tokens(box);
          for (let i = 0; i < toks.length; i++) {
            const t = toks[i]; if (t.id) continue;
            const m = anr(t.text);
            if (m.length === 1) { t.id = m[0].id; t.text = m[0].name; continue; }
            if (m.length > 1) {
              const pick = await multiFound(t.text, m, dd);
              if (!pick) { setBox(box, toks); return false; }
              toks.splice(i, 1, ...pick.map(o => ({ id: o.id, text: o.name }))); i += pick.length - 1; continue;
            }
            const fix = await notFound(t.text, dd);
            if (fix === null) { setBox(box, toks); return false; }
            if (fix === '') { toks.splice(i, 1); i--; continue; }
            t.text = fix; i--;
          }
          setBox(box, toks);
          return true;
        }
        function objectTypes(owner, after) {
          const label = { user: 'Users', group: 'Groups', computer: 'Computers' };
          dialog({
            title: 'Object Types', owner, width: 380, help: true,
            body: `<p>Select the types of objects you want to find.</p>${lbl('Object types:')}<div class="xckl">${opt.types.map(t => `<label class="xc"><input type="checkbox" data-ty="${t}"${types.includes(t) ? ' checked' : ''}><i class="ic">${ICON[t]}</i><span>${label[t]}</span></label>`).join('')}</div>`,
            onButton: (k, dd) => {
              if (k !== 'ok') return;
              const sel = [...dd.el.querySelectorAll('[data-ty]:checked')].map(i => i.dataset.ty);
              if (!sel.length) { errorBox('You must select at least one object type.', '', dd); return false; }
              types = sel; after();
            },
          });
        }
        const locations = owner => dialog({
          title: 'Locations', owner, width: 360, help: true,
          body: `<p>Select the location you want to search.</p>${lbl('Location:')}<div class="xtreebox"><div class="tn" style="--d:0"><span class="tw">${CHEV_D}</span><i class="ic">${ICON.root}</i><span class="tl">Entire Directory</span></div><div class="tn sel" style="--d:1"><span class="tw"></span><i class="ic">${ICON.domain}</i><span class="tl">${A.DOMAIN}</span></div></div>`,
        });
        function advanced(owner) {
          return new Promise(res => {
            let out = [];
            const upd = dd => { dd.q('.xd-f [data-b=ok]').disabled = !selKeys(dd, '.avr').length; };
            const find = dd => {
              const n = A.lc(dd.v('av_n').value.trim()), de = A.lc(dd.v('av_d').value.trim()), dis = dd.v('av_dis').checked;
              const rows = pool().filter(o => (!n || [o.name, o.sam, o.given, o.surname, o.display].some(v => v && A.lc(v).startsWith(n))) && (!de || A.lc(o.desc || '').startsWith(de)) && (!dis || (o.type !== 'group' && !o.enabled))).sort(byName);
              peekObjs(rows);
              dd.q('.xres').innerHTML = listView('avr', [['Name', 180], ['Description', 190], ['In Folder', 190]], rows.map(o => ({ key: o.id, cells: [nameCell(o), esc(o.desc || ''), esc(A.canonical(o.parent))] })), { multi: !opt.single });
              wireList(dd, '.avr', () => upd(dd), () => dd.q('.xd-f [data-b=ok]').click()); upd(dd);
            };
            dialog({
              title: opt.title, owner, width: 600, help: true, cls: 'xadv',
              body: `${lbl('Select this object type:')}<div class="xrow">${tb('av_t', typeText(types), 'readonly')}${bt('_types', 'Object Types...')}</div>
                ${lbl('From this location:')}<div class="xrow">${tb('av_l', A.DOMAIN, 'readonly')}${bt('_locs', 'Locations...')}</div>
                <fieldset class="xfs"><legend>Common Queries</legend><div class="xcq"><div class="xcq-g">
                  ${lbl('Name:')}<select class="xs"><option>Starts with</option></select>${tb('av_n', '', 'autofocus')}
                  ${lbl('Description:')}<select class="xs"><option>Starts with</option></select>${tb('av_d', '')}
                  <span></span>${ck('av_dis', 'Disabled accounts', false, types.length === 1 && types[0] === 'group' ? 'disabled' : '')}<span></span>
                  <span></span>${ck('av_nx', 'Non expiring password', false, 'disabled')}<span></span>
                  ${lbl('Days since last logon:')}<select class="xs" disabled><option></option></select><span></span></div>
                  <div class="xcq-b">${bt('_none', 'Columns...', 'disabled')}${bt('_find', 'Find Now')}${bt('_none', 'Stop', 'disabled')}</div></div></fieldset>
                ${lbl('Search results:')}<div class="xres">${listView('avr', [['Name', 180], ['Description', 190], ['In Folder', 190]], [])}</div>`,
              buttons: [['ok', 'OK', { def: true, dis: true }], ['cancel', 'Cancel']],
              onOpen: dd => {
                dd.el.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.target.id === 'av_n' || e.target.id === 'av_d')) { e.preventDefault(); e.stopPropagation(); find(dd); } }, true);
              },
              onButton: (k, dd) => {
                if (k === '_find') { find(dd); return false; }
                if (k === '_types') { objectTypes(dd, () => { dd.v('av_t').value = typeText(types); }); return false; }
                if (k === '_locs') { locations(dd); return false; }
                if (k === 'ok') { out = selKeys(dd, '.avr').map(id => A.byId(w(), id)).filter(Boolean); if (!out.length) return false; }
              },
              onClose: () => res(out),
            });
          });
        }
        dialog({
          title: opt.title, owner: opt.owner, width: 470, help: true, cls: 'xpk',
          body: `${lbl('Select this object type:')}<div class="xrow">${tb('pk_t', typeText(types), 'readonly')}${bt('_types', 'Object Types...')}</div>
            ${lbl('From this location:')}<div class="xrow">${tb('pk_l', A.DOMAIN, 'readonly')}${bt('_locs', 'Locations...')}</div>
            ${lbl(`Enter the object name${opt.single ? '' : 's'} to select (<a href="#" class="xa" data-b="_ex">examples</a>):`)}
            <div class="xrow top"><div class="xnames" contenteditable="true" spellcheck="false" role="textbox" aria-multiline="true" aria-label="Object names" autofocus></div>${bt('_check', 'Check Names')}</div>`,
          buttons: [['_adv', 'Advanced...', { left: true }], ['ok', 'OK', { def: true }], ['cancel', 'Cancel']],
          onOpen: dd => {
            const box = dd.q('.xnames');
            box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); dd.q('.xd-f [data-b=ok]').click(); } });
            box.addEventListener('paste', e => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text').replace(/\s*\n\s*/g, '; ')); });
          },
          onClose: () => finish([]),
          onButton: (k, dd) => {
            const box = dd.q('.xnames');
            if (k === '_check') { checkNames(dd); return false; }
            if (k === '_ex') { msg('Examples:\nDisplayName (Example: "FirstName LastName")\nObjectName (Example: "Computer1")\nUserName (Example: "User1")\nObjectName@DomainName (Example: "User1@Domain1")\nDomainName\\ObjectName (Example: "Domain1\\User1")', { title: 'Examples', icon: 'info', owner: dd }); return false; }
            if (k === '_types') { objectTypes(dd, () => { dd.v('pk_t').value = typeText(types); }); return false; }
            if (k === '_locs') { locations(dd); return false; }
            if (k === '_adv') { advanced(dd).then(objs => { if (!objs.length) return; const toks = tokens(box); objs.forEach(o => { if (!toks.some(t => t.id === o.id)) toks.push({ id: o.id, text: o.name }); }); setBox(box, opt.single ? toks.slice(-1) : toks); }); return false; }
            if (k === 'ok') {
              checkNames(dd).then(ok => {
                if (!ok || dd.closed) return;
                const ids = [...new Set(tokens(box).filter(t => t.id).map(t => t.id))];
                const objs = ids.map(id => A.byId(w(), id)).filter(Boolean);
                if (opt.single && objs.length > 1) { errorBox('Only one object can be selected. Remove the other names and try again.', '', dd); return; }
                finish(objs); closeDlg(dd);
              });
              return false;
            }
          },
        });
      });
    }

    // ---------- property sheets ----------
    const snap = dd => { const m = {}; dd.el.querySelectorAll('.xpanel [id]').forEach(i => { if (i.matches('input,select,textarea')) m[i.id] = (i.type === 'checkbox' || i.type === 'radio') ? i.checked : i.value; }); return m; };
    const diffs = dd => { const now = snap(dd), s = new Set(); for (const k in now) if (now[k] !== dd.init[k]) s.add(k); return s; };
    const ADERR = m => 'The following Active Directory Domain Services error occurred: ' + m;
    function sheet(opt) { // { key, title, rows, first, pages, save(dd) -> bool, onOpen, width }
      const ex = DLGS.find(x => x.sheetKey === opt.key && !x.closed);
      if (ex) { raise(ex); return ex; }
      return dialog({
        title: opt.title, width: opt.width || 440, modal: false, cls: 'xsheet', help: true,
        body: tabsHTML(opt.rows.map(r => r.slice())) + `<div class="xpanel">${opt.pages}</div>`,
        buttons: [['ok', 'OK', { def: true }], ['cancel', 'Cancel'], ['apply', 'Apply', { dis: true }], ['_helpb', 'Help']],
        onOpen: dd => {
          dd.sheetKey = opt.key;
          tabs(dd, opt.rows.map(r => r.slice()), opt.first);
          dd.mark = () => { dd.q('[data-b=apply]').disabled = false; };
          dd.q('.xpanel').addEventListener('input', dd.mark); dd.q('.xpanel').addEventListener('change', dd.mark);
          if (opt.onOpen) opt.onOpen(dd);
          dd.init = snap(dd);
        },
        onButton: (k, dd) => {
          if (k === '_helpb') { if (host.help) host.help(); return false; }
          if (k === 'ok' || k === 'apply') {
            if (dd.q('[data-b=apply]').disabled) return k === 'ok' ? undefined : false;
            if (!opt.save(dd)) return false;
            dd.init = snap(dd); dd.q('[data-b=apply]').disabled = true;
            return k === 'ok' ? undefined : false;
          }
        },
      });
    }
    // Member-list editing shared by Member Of / Members tabs. ids live on dd[prop]; saved later as a diff.
    function memberRows(ids, emptyText) {
      const W = w(), objs = ids.map(id => A.byId(W, id)).filter(Boolean).sort(byName);
      return listView('', [['Name', 150], ['Active Directory Domain Services Folder', 228]], objs.map(o => ({ key: o.id, cells: [nameCell(o), esc(A.canonical(o.parent))] })), { multi: true, empty: emptyText || '' }).replace(/^<div class="xlist "/, '<div class="xlist mlist"');
    }
    function refreshMembers(dd, prop, sel) { const box = dd.q(sel); box.innerHTML = memberRows(dd[prop]); wireList(dd, sel + ' .mlist', null, id => props(A.byId(w(), id))); }
    function saveMembership(dd, o) { // apply Member Of changes for o (user, group or computer)
      const W2 = w(), was = dd.groups0, now = dd.groups;
      for (const id of now) if (!was.includes(id)) { const g = A.byId(W2, id); if (g && !g.members.includes(o.id)) A.addMember(W2, g, o, 'gui'); }
      for (const id of was) if (!now.includes(id)) { const g = A.byId(W2, id); if (g && g.members.includes(o.id)) A.removeMember(W2, g, o, 'gui'); }
      dd.groups0 = now.slice();
    }
    function wireMemberOf(dd, o) {
      dd.groups = A.groupsOf(w(), o.id).map(g => g.id); dd.groups0 = dd.groups.slice();
      refreshMembers(dd, 'groups', '.mo-box');
      dd.q('.mo-add').addEventListener('click', () => picker({ title: 'Select Groups', types: ['group'], exclude: o.type === 'group' ? [o.id] : [], owner: dd }).then(gs => {
        let n = 0; gs.forEach(g => { if (!dd.groups.includes(g.id)) { dd.groups.push(g.id); n++; } });
        if (n) { refreshMembers(dd, 'groups', '.mo-box'); dd.mark(); }
      }));
      dd.q('.mo-rem').addEventListener('click', () => {
        const ids = selKeys(dd, '.mo-box .mlist'); if (!ids.length) return;
        if (ids.includes(A.primaryGroupId(o))) { errorBox('The primary group cannot be removed. Set another group as primary if you want to remove this one.', 'Domain Users is everyone\'s primary group. Leave it, and remove the others.', dd); return; }
        ask(o.type === 'user' ? `Do you want to remove ${o.name} from the selected group(s)?` : 'Do you want to remove this object from the selected group(s)?', () => { dd.groups = dd.groups.filter(g => !ids.includes(g)); refreshMembers(dd, 'groups', '.mo-box'); dd.mark(); }, dd, 'ques');
      });
    }
    const memberOfPage = (o) => `<div class="xpg" data-pg="Member Of">${lbl('Member of:')}<div class="mo-box"></div>
      <div class="xrow"><button class="xb mo-add">Add...</button><button class="xb mo-rem">Remove</button></div>
      ${o.type === 'group' ? '' : `<div class="xhr"></div><div class="xg2">${lbl('Primary group:')}<span>${o.type === 'user' ? 'Domain Users' : o.name === 'DC01' ? 'Domain Controllers' : 'Domain Computers'}</span></div>
      <div class="xrow top">${bt('_none', 'Set Primary Group', 'disabled')}<p class="xnote">There is no need to change Primary group unless you have Macintosh clients or POSIX-compliant applications.</p></div>`}</div>`;
    const dialinPage = () => `<div class="xpg" data-pg="Dial-in"><fieldset class="xfs"><legend>Network Access Permission</legend>${rb('dn' + (++uid), '', 'Allow access', false)}${rb('dn' + uid, '', 'Deny access', false)}${rb('dn' + uid, '', 'Control access through NPS Network Policy', true)}</fieldset>
      <div class="xrow">${ck('', 'Verify Caller-ID:', false)}<input class="xt" disabled></div>
      <fieldset class="xfs"><legend>Callback Options</legend>${rb('cb' + (++uid), '', 'No Callback', true)}${rb('cb' + uid, '', 'Set by Caller (Routing and Remote Access Service only)', false)}<div class="xrow">${rb('cb' + uid, '', 'Always Callback to:', false)}<input class="xt" disabled></div></fieldset>
      <div class="xrow sp">${ck('', 'Assign Static IP Addresses', false)}${bt('_none', 'Static IP Addresses...', 'disabled')}</div><p class="xnote ind">Define IP addresses to enable for this Dial-in connection.</p>
      <div class="xrow sp">${ck('', 'Apply Static Routes', false)}</div><div class="xrow sp"><p class="xnote ind">Define routes to enable for this Dial-in connection.</p>${bt('_none', 'Static Routes...', 'disabled')}</div></div>`;
    const managedByPage = () => `<div class="xpg" data-pg="Managed By"><div class="xg2">${lbl('Name:')}<input class="xt" readonly></div><div class="xrow">${bt('_none', 'Change...', 'disabled')}${bt('_none', 'Properties', 'disabled')}${bt('_none', 'Clear', 'disabled')}</div>
      ${ck('', 'Manager can update membership list', false, 'disabled')}<div class="xg2">${['Office:', 'Street:', 'City:', 'State/province:', 'Country/region:', 'Telephone number:', 'Fax number:'].map(l => lbl(l) + '<input class="xt" readonly>').join('')}</div></div>`;
    const rdsPages = () => `<div class="xpg" data-pg="Environment"><p>Use this tab to configure the Remote Desktop Services startup environment. These settings override client-specified settings.</p>
        <fieldset class="xfs"><legend>Starting program</legend>${ck('', 'Start the following program at logon:', false)}<div class="xg2 ind">${lbl('Program file name:')}<input class="xt" disabled>${lbl('Start in:')}<input class="xt" disabled></div></fieldset>
        <fieldset class="xfs"><legend>Client devices</legend><p>Connect at logon:</p>${ck('', 'Connect client drives at logon', true)}${ck('', 'Connect client printers at logon', true)}${ck('', 'Default to main client printer', true)}</fieldset></div>
      <div class="xpg" data-pg="Sessions"><p>Use this tab to set Remote Desktop Services timeout and reconnection settings</p>
        <div class="xg2 wide">${['End a disconnected session:', 'Active session limit:', 'Idle session limit:'].map(l => lbl(l) + '<select class="xs"><option>Never</option><option>1 minute</option><option>5 minutes</option><option>1 hour</option><option>1 day</option></select>').join('')}</div>
        <p>When a session limit is reached or connection is broken:</p>${rb('se' + (++uid), '', 'Disconnect from session', true)}${rb('se' + uid, '', 'End session', false)}
        <p>Allow reconnection:</p>${rb('rc' + (++uid), '', 'From any client', true)}${rb('rc' + uid, '', 'From originating client only', false, 'disabled')}</div>
      <div class="xpg" data-pg="Remote control"><p>Use this tab to configure Remote Desktop Services remote control settings. To remotely control or observe a user's session, select the following check box:</p>
        ${ck('', 'Enable remote control', true)}<div class="ind">${ck('', 'Require user\'s permission', true)}<fieldset class="xfs"><legend>Level of control</legend>${rb('lc' + (++uid), '', 'View the user\'s session', false)}${rb('lc' + uid, '', 'Interact with the session', true)}</fieldset></div></div>
      <div class="xpg" data-pg="Remote Desktop Services Profile"><p>Use this tab to configure the Remote Desktop Services user profile. Settings in this profile apply to Remote Desktop Services.</p>
        <fieldset class="xfs"><legend>Remote Desktop Services User Profile</legend><div class="xg2">${lbl('Profile Path:')}<input class="xt"></div></fieldset>
        <fieldset class="xfs"><legend>Remote Desktop Services Home Folder</legend><div class="xg2">${rb('rh' + (++uid), '', 'Local path:', true)}<input class="xt">${rb('rh' + uid, '', 'Connect:', false)}<div class="xrow"><select class="xs sm"><option>Z:</option></select>${lbl('To:')}<input class="xt"></div></div></fieldset>
        ${ck('', 'Deny this user permissions to log on to Remote Desktop Session Host server', false)}</div>
      <div class="xpg" data-pg="COM+"><div class="xg2">${lbl('Partition Set:')}<select class="xs"><option>&lt;none&gt;</option></select></div></div>`;

    function userProps(o) {
      A.read(w(), o, 'gui');
      const W = w(), mgr = o.manager ? A.byId(W, o.manager) : null;
      const reports = W.objects.filter(u => u.type === 'user' && u.manager === o.id).sort(byName);
      const opts = [['ac_must', 'User must change password at next logon', o.mustChange], ['ac_cant', 'User cannot change password', o.cantChange], ['ac_never', 'Password never expires', o.neverExpires],
        ['ac_rev', 'Store password using reversible encryption', o.reversible], ['ac_dis', 'Account is disabled', !o.enabled], ['ac_smart', 'Smart card is required for interactive logon', o.smartcard],
        ['ac_sens', 'Account is sensitive and cannot be delegated', o.sensitive], ['ac_des', 'Use only Kerberos DES encryption types for this account', o.desOnly],
        ['ac_aes128', 'This account supports Kerberos AES 128 bit encryption.', o.aes128], ['ac_aes256', 'This account supports Kerberos AES 256 bit encryption.', o.aes256], ['ac_pre', 'Do not require Kerberos preauthentication', o.noPreauth]];
      const COUNTRIES = ['', 'Australia', 'Canada', 'France', 'Germany', 'Japan', 'Mexico', 'New Zealand', 'United Kingdom', 'United States'];
      const ex = 'exp' + (++uid), hm = 'hm' + (++uid);
      const other = bt('_none', 'Other...', 'disabled');
      const pages = `
      <div class="xpg" data-pg="General">${head(ICON.user, o.name)}${hr}<div class="xg2">
        ${lbl('First name:')}<div class="xrow">${tb('g_given', o.given)}${lbl('Initials:')}${tb('g_init', o.initials || '', 'maxlength="6" data-w="xs"')}</div>
        ${lbl('Last name:')}${tb('g_sn', o.surname)}${lbl('Display name:')}${tb('g_disp', o.display)}${lbl('Description:')}${tb('g_desc', o.desc)}${lbl('Office:')}${tb('g_office', o.office)}</div>${hr}<div class="xg2">
        ${lbl('Telephone number:')}<div class="xrow">${tb('g_phone', o.phone)}${other}</div>${lbl('E-mail:')}${tb('g_mail', o.email)}
        ${lbl('Web page:')}<div class="xrow">${tb('g_web', o.web || '')}${other}</div></div></div>
      <div class="xpg" data-pg="Address"><div class="xg2">
        ${lbl('Street:')}<textarea class="xt" id="a_street" rows="3" spellcheck="false">${esc(o.street || '')}</textarea>
        ${lbl('P.O. Box:')}${tb('a_pobox', o.pobox || '')}${lbl('City:')}${tb('a_city', o.city || '')}${lbl('State/province:')}${tb('a_state', o.state || '')}${lbl('Zip/Postal Code:')}${tb('a_zip', o.zip || '')}
        ${lbl('Country/region:')}<select class="xs" id="a_country">${COUNTRIES.map(c => `<option${(o.country || '') === c ? ' selected' : ''}>${c}</option>`).join('')}</select></div></div>
      <div class="xpg" data-pg="Account">
        ${lbl('User logon name:')}<div class="xrow">${tb('ac_upn', (o.upn || '').split('@')[0])}<select class="xs" id="ac_sfx"><option>@${A.DOMAIN}</option></select></div>
        ${lbl('User logon name (pre-Windows 2000):')}<div class="xrow">${tb('ac_dom', A.NETBIOS + '\\', 'readonly data-w="sm"')}${tb('ac_sam', o.sam, 'readonly')}</div>
        <div class="xrow">${bt('_none', 'Logon Hours...', 'disabled')}${bt('_none', 'Log On To...', 'disabled')}</div>
        <div class="xunlock">${o.locked ? ck('ac_unlock', 'Unlock account. This account is currently locked out on this Active Directory Domain Controller.', false) : ck('ac_unlock', 'Unlock account', false, 'disabled')}</div>
        ${lbl('Account options:')}<div class="xckl">${opts.map(([id, l, on]) => ck(id, l, on)).join('')}</div>
        <fieldset class="xfs"><legend>Account expires</legend>${rb(ex, 'ac_nx', 'Never', !o.expires)}<div class="xrow">${rb(ex, 'ac_end', 'End of:', !!o.expires)}<input type="date" class="xt" id="ac_date" value="${esc(o.expires || '')}"></div></fieldset></div>
      <div class="xpg" data-pg="Profile"><fieldset class="xfs"><legend>User profile</legend><div class="xg2">${lbl('Profile path:')}${tb('p_path', o.profilePath || '')}${lbl('Logon script:')}${tb('p_script', o.scriptPath || '')}</div></fieldset>
        <fieldset class="xfs"><legend>Home folder</legend><div class="xg2">${rb(hm, 'p_hl', 'Local path:', !o.homeDrive)}${tb('p_local', o.homeDrive ? '' : (o.homeDir || ''))}
          ${rb(hm, 'p_hc', 'Connect:', !!o.homeDrive)}<div class="xrow"><select class="xs" id="p_drive" data-w="xs">${'ZYXWVUTSRQPONMLKJIHGFE'.split('').map(l => `<option${(o.homeDrive || 'Z:') === l + ':' ? ' selected' : ''}>${l}:</option>`).join('')}</select>${lbl('To:')}${tb('p_to', o.homeDrive ? (o.homeDir || '') : '')}</div></div></fieldset></div>
      <div class="xpg" data-pg="Telephones"><fieldset class="xfs"><legend>Telephone numbers</legend><div class="xg2">${[['t_home', 'Home:', 'homePhone'], ['t_pager', 'Pager:', 'pager'], ['t_mobile', 'Mobile:', 'mobile'], ['t_fax', 'Fax:', 'fax'], ['t_ip', 'IP phone:', 'ipPhone']].map(([id, l, k]) => lbl(l) + `<div class="xrow">${tb(id, o[k] || '')}${other}</div>`).join('')}</div></fieldset>
        ${lbl('Notes:')}<textarea class="xt" id="t_notes" rows="5">${esc(o.notes || '')}</textarea></div>
      <div class="xpg" data-pg="Organization"><div class="xg2">${lbl('Job Title:')}${tb('o_title', o.title)}${lbl('Department:')}${tb('o_dept', o.dept)}${lbl('Company:')}${tb('o_comp', o.company)}</div>
        <fieldset class="xfs"><legend>Manager</legend><div class="xg2">${lbl('Name:')}${tb('o_mgr', mgr ? mgr.name : '', 'readonly')}</div><div class="xrow"><button class="xb o-chg">Change...</button><button class="xb o-prop">Properties</button><button class="xb o-clr">Clear</button></div></fieldset>
        ${lbl('Direct reports:')}${listView('o-rep', [['Name', 170], ['Active Directory Domain Services Folder', 240]], reports.map(u => ({ key: u.id, cells: [nameCell(u), esc(A.canonical(u.parent))] })))}</div>
      ${memberOfPage(o)}${dialinPage()}${rdsPages()}`;
      return sheet({
        key: o.id, title: `${o.name} Properties`, pages, width: 450,
        rows: [['Member Of', 'Dial-in', 'Environment', 'Sessions'], ['Remote control', 'Remote Desktop Services Profile', 'COM+'], ['General', 'Address', 'Account', 'Profile', 'Telephones', 'Organization']],
        onOpen: dd => {
          wireMemberOf(dd, o);
          wireList(dd, '.o-rep', null, id => props(A.byId(w(), id)));
          dd.mgr = dd.mgr0 = o.manager || '';
          const showMgr = () => { const m = dd.mgr ? A.byId(w(), dd.mgr) : null; dd.v('o_mgr').value = m ? m.name : ''; dd.q('.o-prop').disabled = dd.q('.o-clr').disabled = !m; };
          showMgr();
          dd.q('.o-chg').addEventListener('click', () => picker({ title: 'Select User or Contact', types: ['user'], exclude: [o.id], owner: dd, single: true }).then(us => { if (!us.length) return; dd.mgr = us[0].id; showMgr(); dd.mark(); }));
          dd.q('.o-prop').addEventListener('click', () => { const m = A.byId(w(), dd.mgr); if (m) props(m); });
          dd.q('.o-clr').addEventListener('click', () => { dd.mgr = ''; showMgr(); dd.mark(); });
        },
        save: dd => {
          const V = id => dd.v(id).value, C = id => dd.v(id).checked;
          let ch = diffs(dd);
          if (C('ac_must') && C('ac_cant') && (ch.has('ac_must') || ch.has('ac_cant'))) { errorBox('You cannot select both \'User must change password at next logon\' and \'User cannot change password\' for the same user.', '', dd); return false; }
          if (C('ac_must') && C('ac_never') && (ch.has('ac_must') || ch.has('ac_never'))) { infoBox('You have selected \'Password never expires\'. The user will not be required to change the password at next logon.', dd); dd.v('ac_must').checked = false; ch = diffs(dd); }
          const ok = attempt(() => {
            const W2 = w(), attrs = {};
            const MAP = { g_given: 'given', g_init: 'initials', g_sn: 'surname', g_disp: 'display', g_desc: 'desc', g_office: 'office', g_phone: 'phone', g_mail: 'email', g_web: 'web',
              a_street: 'street', a_pobox: 'pobox', a_city: 'city', a_state: 'state', a_zip: 'zip', a_country: 'country', p_path: 'profilePath', p_script: 'scriptPath',
              t_home: 'homePhone', t_pager: 'pager', t_mobile: 'mobile', t_fax: 'fax', t_ip: 'ipPhone', t_notes: 'notes', o_title: 'title', o_dept: 'dept', o_comp: 'company',
              ac_must: 'mustChange', ac_cant: 'cantChange', ac_never: 'neverExpires', ac_rev: 'reversible', ac_smart: 'smartcard', ac_sens: 'sensitive', ac_des: 'desOnly', ac_aes128: 'aes128', ac_aes256: 'aes256', ac_pre: 'noPreauth' };
            for (const id in MAP) if (ch.has(id)) attrs[MAP[id]] = dd.v(id).type === 'checkbox' ? C(id) : V(id);
            if (ch.has('ac_upn') || ch.has('ac_sfx')) attrs.upn = V('ac_upn').trim() ? V('ac_upn').trim() + V('ac_sfx') : '';
            if (['p_hl', 'p_hc', 'p_local', 'p_drive', 'p_to'].some(k => ch.has(k))) { const con = C('p_hc'); attrs.homeDrive = con ? V('p_drive') : ''; attrs.homeDir = con ? V('p_to') : V('p_local'); }
            if (['ac_nx', 'ac_end', 'ac_date'].some(k => ch.has(k))) attrs.expires = C('ac_end') ? V('ac_date') : '';
            if (dd.mgr !== dd.mgr0) attrs.manager = dd.mgr || '';
            A.setAttrs(W2, o, attrs, 'gui');
            dd.mgr0 = dd.mgr;
            if (ch.has('ac_unlock') && C('ac_unlock')) A.unlock(W2, o, 'gui');
            if (ch.has('ac_dis')) A.setEnabled(W2, o, !C('ac_dis'), 'gui');
            saveMembership(dd, o);
          }, dd, ADERR);
          changed();
          if (ok && C('ac_unlock')) dd.q('.xunlock').innerHTML = ck('ac_unlock', 'Unlock account', false, 'disabled');
          return ok;
        },
      });
    }

    function groupProps(g) {
      A.read(w(), g, 'gui');
      const sc = 'sc' + (++uid), ty = 'ty' + (++uid);
      const pages = `
      <div class="xpg" data-pg="General">${head(ICON.group, g.name)}${hr}<div class="xg2 wide">
        ${lbl('Group name (pre-Windows 2000):')}${tb('gp_sam', g.sam, 'readonly')}${lbl('Description:')}${tb('gp_desc', g.desc)}${lbl('E-mail:')}${tb('gp_mail', g.email || '')}</div>
        <div class="xcols"><fieldset class="xfs"><legend>Group scope</legend>${['DomainLocal', 'Global', 'Universal'].map(s => rb(sc, '', s === 'DomainLocal' ? 'Domain local' : s, g.scope === s, 'disabled')).join('')}</fieldset>
          <fieldset class="xfs"><legend>Group type</legend>${rb(ty, '', 'Security', g.category !== 'Distribution', 'disabled')}${rb(ty, '', 'Distribution', g.category === 'Distribution', 'disabled')}</fieldset></div>
        ${lbl('Notes:')}<textarea class="xt" id="gp_notes" rows="4">${esc(g.notes || '')}</textarea></div>
      <div class="xpg" data-pg="Members">${lbl('Members:')}<div class="mb-box"></div><div class="xrow"><button class="xb mb-add">Add...</button><button class="xb mb-rem">Remove</button></div></div>
      ${memberOfPage(g)}${managedByPage()}`;
      return sheet({
        key: g.id, title: `${g.name} Properties`, pages, width: 440,
        rows: [['General', 'Members', 'Member Of', 'Managed By']],
        onOpen: dd => {
          wireMemberOf(dd, g);
          dd.members = g.members.slice(); dd.members0 = dd.members.slice();
          refreshMembers(dd, 'members', '.mb-box');
          dd.q('.mb-add').addEventListener('click', () => picker({ title: 'Select Users, Contacts, Computers, Service Accounts, or Groups', types: ['user', 'computer', 'group'], exclude: [g.id], owner: dd }).then(ms => {
            let n = 0; ms.forEach(m => { if (!dd.members.includes(m.id)) { dd.members.push(m.id); n++; } });
            if (n) { refreshMembers(dd, 'members', '.mb-box'); dd.mark(); }
          }));
          dd.q('.mb-rem').addEventListener('click', () => {
            const ids = selKeys(dd, '.mb-box .mlist'); if (!ids.length) return;
            const prim = ids.map(id => A.byId(w(), id)).find(m => m && A.primaryGroupId(m) === g.id);
            if (prim) { errorBox('The user cannot be removed from a group because the group is currently the user\'s primary group.', `${g.name} is the primary group of ${prim.name}, so it stays.`, dd); return; }
            ask('Do you want to remove the selected member(s) from the group?', () => { dd.members = dd.members.filter(m => !ids.includes(m)); refreshMembers(dd, 'members', '.mb-box'); dd.mark(); }, dd, 'ques');
          });
        },
        save: dd => {
          const ch = diffs(dd);
          const ok = attempt(() => {
            const W2 = w(), attrs = {};
            if (ch.has('gp_desc')) attrs.desc = dd.v('gp_desc').value;
            if (ch.has('gp_mail')) attrs.email = dd.v('gp_mail').value;
            if (ch.has('gp_notes')) attrs.notes = dd.v('gp_notes').value;
            A.setAttrs(W2, g, attrs, 'gui');
            for (const id of dd.members) if (!dd.members0.includes(id)) { const m = A.byId(W2, id); if (m && !g.members.includes(id)) A.addMember(W2, g, m, 'gui'); }
            for (const id of dd.members0) if (!dd.members.includes(id)) { const m = A.byId(W2, id); if (m && g.members.includes(id)) A.removeMember(W2, g, m, 'gui'); }
            dd.members0 = dd.members.slice();
            saveMembership(dd, g);
          }, dd, ADERR);
          changed();
          return ok;
        },
      });
    }

    function compProps(c) {
      A.read(w(), c, 'gui');
      const dc = c.name === 'DC01', dg = 'dg' + (++uid);
      const ro = (l, v) => lbl(l) + `<input class="xt" readonly value="${esc(v)}">`;
      const pages = `
      <div class="xpg" data-pg="General">${head(ICON.computer, c.name)}${hr}<div class="xg2 wide">
        ${ro('Computer name (pre-Windows 2000):', c.name)}${ro('DNS name:', c.dns || '')}${ro('DC Type:', dc ? 'GC' : 'Workstation or server')}${ro('Site:', dc ? 'Default-First-Site-Name' : '')}
        ${lbl('Description:')}${tb('c_desc', c.desc)}</div>
        ${dc ? '' : `<p class="xnote">${c.enabled ? '' : 'This computer account is disabled.'}</p>`}</div>
      <div class="xpg" data-pg="Operating System"><div class="xg2">${ro('Name:', c.os || '')}${ro('Version:', c.osVersion || '')}${ro('Service pack:', '')}</div></div>
      ${memberOfPage(c)}
      <div class="xpg" data-pg="Delegation"><p>Delegation is a security-sensitive operation, which allows services to act on behalf of another user.</p>
        ${rb(dg, '', 'Do not trust this computer for delegation', !dc)}${rb(dg, '', 'Trust this computer for delegation to any service (Kerberos only)', dc)}${rb(dg, '', 'Trust this computer for delegation to specified services only', false)}
        <div class="ind">${rb(dg + 'k', '', 'Use Kerberos only', true, 'disabled')}${rb(dg + 'k', '', 'Use any authentication protocol', false, 'disabled')}</div>
        ${lbl('Services to which this account can present delegated credentials:')}${listView('dl', [['Service Type', 110], ['User or Computer', 130], ['Port', 50], ['Service Name', 90]], [])}<div class="xrow">${ck('', 'Expanded', false, 'disabled')}${bt('_none', 'Add...', 'disabled')}${bt('_none', 'Remove', 'disabled')}</div></div>
      <div class="xpg" data-pg="Location"><div class="xg2">${lbl('Location:')}<div class="xrow">${tb('c_loc', c.location || '')}${bt('_none', 'Browse...', 'disabled')}</div></div></div>
      ${managedByPage()}${dialinPage()}`;
      return sheet({
        key: c.id, title: `${c.name} Properties`, pages, width: 440,
        rows: [['Location', 'Managed By', 'Dial-in'], ['General', 'Operating System', 'Member Of', 'Delegation']],
        onOpen: dd => wireMemberOf(dd, c),
        save: dd => {
          const ch = diffs(dd);
          const ok = attempt(() => {
            const attrs = {};
            if (ch.has('c_desc')) attrs.desc = dd.v('c_desc').value;
            if (ch.has('c_loc')) attrs.location = dd.v('c_loc').value;
            A.setAttrs(w(), c, attrs, 'gui');
            saveMembership(dd, c);
          }, dd, ADERR);
          changed();
          return ok;
        },
      });
    }

    function contProps(k) {
      const c = cont(k); if (!c) return;
      const ro = c.virt || c.kind === 'builtin' ? 'readonly' : '';
      const isDom = c.kind === 'domain', isOU = c.kind === 'ou';
      const COUNTRIES = ['', 'Australia', 'Canada', 'France', 'Germany', 'Japan', 'Mexico', 'New Zealand', 'United Kingdom', 'United States'];
      let general = `<div class="xpg" data-pg="General">${head(cIcon(c), isDom ? A.DOMAIN : c.name)}${hr}<div class="xg2 wide">`;
      if (isDom) general += `${lbl('Domain name (pre-Windows 2000):')}<input class="xt" readonly value="${A.NETBIOS}">${lbl('Description:')}${tb('cd_desc', c.desc || '')}${lbl('Domain functional level:')}<input class="xt" readonly value="Windows Server 2025">${lbl('Forest functional level:')}<input class="xt" readonly value="Windows Server 2025">`;
      else if (isOU) general += `${lbl('Description:')}${tb('cd_desc', c.desc || '')}${lbl('Street:')}<textarea class="xt" id="cd_street" rows="3">${esc(c.street || '')}</textarea>${lbl('City:')}${tb('cd_city', c.city || '')}${lbl('State/province:')}${tb('cd_state', c.state || '')}${lbl('Zip/Postal Code:')}${tb('cd_zip', c.zip || '')}
        ${lbl('Country/region:')}<select class="xs" id="cd_country">${COUNTRIES.map(x => `<option${(c.country || '') === x ? ' selected' : ''}>${x}</option>`).join('')}</select>`;
      else general += `${lbl('Description:')}${tb('cd_desc', c.desc || '', ro)}`;
      general += '</div></div>';
      const pages = general + (isDom || isOU ? managedByPage() : '') + (isOU ? '<div class="xpg" data-pg="COM+"><div class="xg2">' + lbl('Partition Set:') + '<select class="xs"><option>&lt;none&gt;</option></select></div></div>' : '');
      return sheet({
        key: 'c:' + nk(c.dn), title: `${isDom ? A.DOMAIN : c.name} Properties`, pages, width: 420,
        rows: [isOU ? ['General', 'Managed By', 'COM+'] : isDom ? ['General', 'Managed By'] : ['General']],
        save: dd => {
          if (c.virt) return true;
          const ch = diffs(dd), attrs = {};
          const MAP = { cd_desc: 'desc', cd_street: 'street', cd_city: 'city', cd_state: 'state', cd_zip: 'zip', cd_country: 'country' };
          for (const id in MAP) if (ch.has(id)) attrs[MAP[id]] = dd.v(id).value;
          const ok = attempt(() => A.setAttrs(w(), A.container(w(), c.dn), attrs, 'gui'), dd, ADERR);
          changed();
          return ok;
        },
      });
    }
    function props(o) { if (!o) return; if (o.type === 'user') return userProps(o); if (o.type === 'group') return groupProps(o); if (o.type === 'computer') return compProps(o); }

    // ---------- New Object wizards ----------
    const createIn = (icon, c) => `<div class="xwiz-h"><i class="ic big">${icon}</i><span>Create in:</span><span class="xwiz-in">${esc(A.canonical(c.dn))}/</span></div>${hr}`;
    function newUser(parentKey, from) {
      const c = cont(from ? from.parent : parentKey);
      if (!c || c.virt || c.kind === 'builtin') return;
      let page = 0;
      return dialog({
        title: from ? 'Copy Object - User' : 'New Object - User', width: 470, cls: 'xwiz',
        body: `${createIn(ICON.user, c)}
          <div class="xwp" data-p="0"><div class="xg2">
            ${lbl('First name:')}<div class="xrow">${tb('n_first', '', 'autofocus')}${lbl('Initials:')}${tb('n_init', '', 'maxlength="6" data-w="xs"')}</div>
            ${lbl('Last name:')}${tb('n_last', '')}${lbl('Full name:')}${tb('n_full', '')}</div>
            ${lbl('User logon name:')}<div class="xrow">${tb('n_sam', '')}<select class="xs" id="n_sfx"><option>@${A.DOMAIN}</option></select></div>
            ${lbl('User logon name (pre-Windows 2000):')}<div class="xrow">${tb('n_dom', A.NETBIOS + '\\', 'readonly data-w="sm"')}${tb('n_pre', '', 'maxlength="20"')}</div></div>
          <div class="xwp" data-p="1" hidden><div class="xg2">${lbl('Password:')}${tb('n_p1', '', 'type="password"')}${lbl('Confirm password:')}${tb('n_p2', '', 'type="password"')}</div><div class="xsp"></div>
            ${ck('n_must', 'User must change password at next logon', true)}${ck('n_cant', 'User cannot change password', !!(from && from.cantChange))}${ck('n_never', 'Password never expires', !!(from && from.neverExpires))}${ck('n_dis', 'Account is disabled', !!(from && !from.enabled))}</div>
          <div class="xwp" data-p="2" hidden><p>When you click Finish, the following object will be created:</p><textarea class="xt xsum" readonly rows="9"></textarea></div>`,
        buttons: [['_back', '&lt; Back', { dis: true }], ['_next', 'Next &gt;', { def: true, dis: true }], ['cancel', 'Cancel']],
        onOpen: dd => {
          let touchedFull = false, touchedPre = false;
          const V = id => dd.v(id).value;
          const can = () => { dd.q('[data-b=_next]').disabled = page === 0 && !(V('n_full').trim() && V('n_pre').trim()); };
          const sync = () => { if (!touchedFull) dd.v('n_full').value = [V('n_first'), V('n_init') ? V('n_init') + '.' : '', V('n_last')].filter(Boolean).join(' '); can(); };
          ['n_first', 'n_init', 'n_last'].forEach(id => dd.v(id).addEventListener('input', sync));
          dd.v('n_full').addEventListener('input', () => { touchedFull = true; can(); });
          dd.v('n_sam').addEventListener('input', () => { if (!touchedPre) dd.v('n_pre').value = V('n_sam').slice(0, 20); can(); });
          dd.v('n_pre').addEventListener('input', () => { touchedPre = true; can(); });
          dd.show = () => {
            dd.el.querySelectorAll('.xwp').forEach(p => { p.hidden = +p.dataset.p !== page; });
            dd.q('[data-b=_back]').disabled = page === 0;
            dd.q('[data-b=_next]').innerHTML = page === 2 ? 'Finish' : 'Next &gt;';
            can();
            const f = dd.q(`.xwp[data-p="${page}"] input:not([readonly])`); if (f) f.focus(); else dd.q('[data-b=_next]').focus();
          };
        },
        onButton: (k, dd) => {
          const V = id => dd.v(id).value, C = id => dd.v(id).checked;
          if (k === '_back') { page = Math.max(0, page - 1); dd.show(); return false; }
          if (k !== '_next') return;
          const full = V('n_full').trim(), sam = V('n_pre').trim(), upn = V('n_sam').trim();
          if (page === 0) {
            if (/["\/\\\[\]:;|=,+*?<>@]/.test(sam)) { errorBox('The pre-Windows 2000 logon name contains one or more of the following illegal characters: "/\\[]:;|=,+*?<>', '', dd); return false; }
            if (w().objects.some(o => A.lc(o.sam) === A.lc(sam) || (upn && A.lc(o.upn) === A.lc(upn + V('n_sfx'))))) { errorBox('The user logon name you have chosen is already in use in this enterprise. Choose another logon name, and then try again.', '', dd); return false; }
            page = 1; dd.show(); return false;
          }
          if (page === 1) {
            if (V('n_p1') !== V('n_p2')) { errorBox('The passwords do not match. Type the new password in both text boxes.', '', dd); return false; }
            if (C('n_must') && C('n_cant')) { errorBox('You cannot select both \'User must change password at next logon\' and \'User cannot change password\' for the same user.', '', dd); return false; }
            if (C('n_must') && C('n_never')) { infoBox('You have selected \'Password never expires\'. The user will not be required to change the password at next logon.', dd); dd.v('n_must').checked = false; }
            dd.q('.xsum').value = `Full name: ${full}\n\nUser logon name: ${upn ? upn + V('n_sfx') : sam}\n\n` +
              [C('n_must') && 'The user must change the password at next logon.', C('n_cant') && 'The user cannot change the password.', C('n_never') && 'The password never expires.', C('n_dis') && 'The account is disabled.', from && `Group memberships and settings are copied from ${from.name}.`].filter(Boolean).join('\n');
            page = 2; dd.show(); return false;
          }
          const prob = A.passwordProblem(V('n_p1'), sam, w());
          if (prob) { errorBox(`Windows cannot set the password for ${full} because:\nThe password does not meet the password policy requirements. Check the minimum password length, password complexity and password history requirements.`, prob, dd); page = 1; dd.show(); return false; }
          const W = w(); let u = null;
          const ok = attempt(() => {
            u = A.createUser(W, { name: full, given: V('n_first').trim(), surname: V('n_last').trim(), display: full, sam, upn: upn ? upn + V('n_sfx') : '', parent: c.dn,
              pwd: V('n_p1'), enabled: !C('n_dis'), mustChange: C('n_must'), company: from ? from.company : '', dept: from ? from.dept : '' }, 'gui');
            const extra = { initials: V('n_init').trim(), cantChange: C('n_cant'), neverExpires: C('n_never') };
            if (from) { Object.assign(extra, { manager: from.manager || '', pobox: from.pobox || '', city: from.city || '', state: from.state || '', zip: from.zip || '', country: from.country || '', profilePath: from.profilePath || '', scriptPath: from.scriptPath || '', homeDrive: from.homeDrive || '', homeDir: from.homeDir || '' }); }
            for (const x in extra) if (!extra[x]) delete extra[x];
            if (Object.keys(extra).length) A.setAttrs(W, u, extra, 'gui');
            if (from) for (const g of A.groupsOf(W, from.id)) if (g.id !== A.primaryGroupId(from)) A.addMember(W, g, u, 'gui');
          }, dd, m => `Windows cannot create the object ${full} because:\n${m}`);
          if (!ok && u) { try { A.remove(W, u, 'gui'); } catch (e) { /* already gone */ } }
          changed();
          if (!ok) return false;
          if (nk(c.dn) === nk(S.at)) { S.sel = new Set(['o:' + u.id]); S.anchor = S.focusKey = 'o:' + u.id; S.pane = 'list'; render(); }
          return true;
        },
      });
    }
    function newGroup(parentKey) {
      const c = cont(parentKey); if (!c || c.virt || c.kind === 'builtin') return;
      const sc = 'sc' + (++uid), ty = 'ty' + (++uid);
      dialog({
        title: 'New Object - Group', width: 440, cls: 'xwiz',
        body: `${createIn(ICON.group, c)}<div class="xstack">${lbl('Group name:')}${tb('ng_name', '', 'autofocus')}${lbl('Group name (pre-Windows 2000):')}${tb('ng_sam', '', 'maxlength="64"')}</div>
          <div class="xcols"><fieldset class="xfs"><legend>Group scope</legend>${rb(sc, 'ng_dl', 'Domain local', false)}${rb(sc, 'ng_gl', 'Global', true)}${rb(sc, 'ng_un', 'Universal', false)}</fieldset>
          <fieldset class="xfs"><legend>Group type</legend>${rb(ty, 'ng_sec', 'Security', true)}${rb(ty, 'ng_dist', 'Distribution', false)}</fieldset></div>`,
        onOpen: dd => {
          let touched = false;
          dd.v('ng_name').addEventListener('input', () => { if (!touched) dd.v('ng_sam').value = dd.v('ng_name').value.slice(0, 64); });
          dd.v('ng_sam').addEventListener('input', () => { touched = true; });
        },
        onButton: (k, dd) => {
          if (k !== 'ok') return;
          const name = dd.v('ng_name').value.trim(), sam = dd.v('ng_sam').value.trim() || name;
          if (!name) return false;
          const ok = attempt(() => A.createGroup(w(), { name, sam, parent: c.dn, scope: dd.v('ng_dl').checked ? 'DomainLocal' : dd.v('ng_un').checked ? 'Universal' : 'Global', category: dd.v('ng_dist').checked ? 'Distribution' : 'Security' }, 'gui'), dd, m => `Windows cannot create the object ${name} because:\n${m}`);
          changed();
          if (!ok) return false;
        },
      });
    }
    function newOU(parentKey) {
      const c = cont(parentKey); if (!c || c.virt || !(c.kind === 'ou' || c.kind === 'domain')) return;
      dialog({
        title: 'New Object - Organizational Unit', width: 440, cls: 'xwiz',
        body: `${createIn(ICON.ou, c)}<div class="xstack">${lbl('Name:')}${tb('no_name', '', 'autofocus')}</div><div class="xsp"></div>${ck('no_prot', 'Protect container from accidental deletion', true)}`,
        onButton: (k, dd) => {
          if (k !== 'ok') return;
          const name = dd.v('no_name').value.trim(); if (!name) return false;
          const ok = attempt(() => A.createOU(w(), { name, parent: c.dn, protect: dd.v('no_prot').checked }, 'gui'), dd, m => `Windows cannot create the object ${name} because:\n${m}`);
          changed();
          if (!ok) return false;
          S.open.add(nk(c.dn)); render();
        },
      });
    }

    // ---------- Reset Password, Move, Find ----------
    function resetPwd(o) {
      dialog({
        title: 'Reset Password', width: 410, help: true,
        body: `<div class="xg2 wide">${lbl('New password:')}${tb('r_p1', '', 'type="password" autofocus')}${lbl('Confirm password:')}${tb('r_p2', '', 'type="password"')}</div><div class="xsp"></div>
          ${ck('r_must', 'User must change password at next logon', true)}
          <p class="xnote">The user must logoff and then logon again for the change to take effect.</p>${hr}
          <p>Account Lockout Status on this Domain Controller: ${o.locked ? 'Locked out' : 'Unlocked'}</p>
          ${ck('r_unlock', 'Unlock the user\'s account', false, o.locked ? '' : 'disabled')}`,
        onButton: (k, dd) => {
          if (k !== 'ok') return;
          if (dd.v('r_p1').value !== dd.v('r_p2').value) { errorBox('The New and Confirm passwords must match. Please re-type them.', '', dd); dd.v('r_p1').value = dd.v('r_p2').value = ''; dd.v('r_p1').focus(); return false; }
          const ok = attempt(() => A.setPassword(w(), o, dd.v('r_p1').value, { mustChange: dd.v('r_must').checked, unlock: dd.v('r_unlock').checked }, 'gui'), dd,
            m => `Windows cannot complete the password change for ${o.sam} because:\n${m === A.PWD_MSG ? 'The password does not meet the password policy requirements. Check the minimum password length, password complexity and password history requirements.' : m}`);
          changed();
          if (!ok) return false;
          infoBox(`The password for ${o.name} has been changed.`);
        },
      });
    }
    // Rename: the name turns into an edit box right in the list; Enter opens the Rename User box for the rest.
    function renameInline(o) {
      const tr = lv.querySelector(`tbody tr[data-k="${enc('o:' + o.id)}"]`), span = tr && tr.querySelector('.nm > span');
      if (!span) { renameDlg(o, o.name); return; }
      const inp = document.createElement('input');
      inp.className = 'xren'; inp.value = o.name; inp.spellcheck = false; inp.setAttribute('aria-label', 'New name');
      span.replaceWith(inp); inp.focus(); inp.select();
      let done = false;
      const outside = e => { if (e.target !== inp) finish(true); };
      const finish = ok => {
        if (done) return; done = true;
        document.removeEventListener('pointerdown', outside, true);
        const v = inp.value.trim();
        render(); lv.focus();
        if (ok && v && v !== o.name) setTimeout(() => renameDlg(o, v));
      };
      inp.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
      inp.addEventListener('blur', () => finish(true));
      ['click', 'dblclick', 'contextmenu'].forEach(t => inp.addEventListener(t, e => e.stopPropagation()));
      document.addEventListener('pointerdown', outside, true);
    }
    function renameDlg(o, name) {
      const upn = (o.upn || '').split('@')[0];
      dialog({
        title: 'Rename User', width: 430,
        body: `<div class="xg2 wide">${lbl('Full name:')}${tb('rn_full', name)}${lbl('First name:')}${tb('rn_first', o.given || '')}${lbl('Last name:')}${tb('rn_last', o.surname || '')}${lbl('Display name:')}${tb('rn_disp', o.display || '')}</div>
          ${lbl('User logon name:')}<div class="xrow">${tb('rn_upn', upn)}<select class="xs" id="rn_sfx"><option>@${A.DOMAIN}</option></select></div>
          ${lbl('User logon name (pre-Windows 2000):')}<div class="xrow">${tb('rn_dom', A.NETBIOS + '\\', 'readonly data-w="sm"')}${tb('rn_pre', o.sam, 'maxlength="20"')}</div>`,
        onOpen: dd => {
          const V = id => dd.v(id).value;
          let touched = false;
          dd.v('rn_full').addEventListener('input', () => { touched = true; });
          const sync = () => { if (!touched) dd.v('rn_full').value = [V('rn_first'), V('rn_last')].filter(Boolean).join(' '); };
          ['rn_first', 'rn_last'].forEach(id => dd.v(id).addEventListener('input', sync));
          setTimeout(() => { dd.v('rn_first').focus(); dd.v('rn_first').select(); });
        },
        onButton: (k, dd) => {
          if (k !== 'ok') return;
          const V = id => dd.v(id).value.trim();
          const full = V('rn_full'), sam = V('rn_pre'), up = V('rn_upn') ? V('rn_upn') + dd.v('rn_sfx').value : '';
          if (!full) { errorBox('The name cannot be blank.', 'Type the person\'s full name in Full name.', dd); return false; }
          if (/["\/\\\[\]:;|=,+*?<>@]/.test(sam)) { errorBox('The pre-Windows 2000 logon name contains one or more of the following illegal characters: "/\\[]:;|=,+*?<>', '', dd); return false; }
          if (w().objects.some(x => x !== o && (A.lc(x.sam) === A.lc(sam) || (up && x.upn && A.lc(x.upn) === A.lc(up))))) { errorBox('The user logon name you have chosen is already in use in this enterprise. Choose another logon name, and then try again.', '', dd); return false; }
          const ok = attempt(() => A.renameUser(w(), o, { name: full, given: V('rn_first'), surname: V('rn_last'), display: V('rn_disp'), sam, upn: up }, 'gui'), dd, m => `Windows cannot rename ${o.name} because:\n${m}`);
          changed();
          if (!ok) return false;
        },
      });
    }
    function moveDlg(objs) {
      let sel = null;
      const open = new Set([nk(A.ROOT)]);
      { let p = objs[0].parent; while (p && nk(p) !== nk(A.ROOT)) { open.add(nk(p)); p = A.parentDN(p); } }
      const treeH = () => {
        let h = '';
        const walk = (k, d) => { const n = nodeInfo(k), ks = kidsOf(k), op = open.has(nk(k)); h += `<div class="tn${sel && nk(sel) === nk(k) ? ' sel' : ''}" data-k="${enc(k)}" style="--d:${d}"><span class="tw" data-tw="1">${ks.length ? (op ? CHEV_D : CHEV_R) : ''}</span><i class="ic">${n.icon}</i><span class="tl">${esc(n.name)}</span></div>`; if (op) ks.forEach(x => walk(x, d + 1)); };
        walk(A.ROOT, 0); return h;
      };
      dialog({
        title: 'Move', width: 400,
        body: `${lbl('Move object into container:')}<div class="xtreebox tall" tabindex="0">${treeH()}</div>`,
        buttons: [['ok', 'OK', { def: true, dis: true }], ['cancel', 'Cancel']],
        onOpen: dd => {
          const box = dd.q('.xtreebox');
          const tog = k => { open.has(nk(k)) ? open.delete(nk(k)) : open.add(nk(k)); };
          box.addEventListener('click', e => { const tn = e.target.closest('.tn'); if (!tn) return; const k = dec(tn.dataset.k); if (e.target.closest('[data-tw]')) tog(k); else sel = k; box.innerHTML = treeH(); dd.q('[data-b=ok]').disabled = !sel; });
          box.addEventListener('dblclick', e => { const tn = e.target.closest('.tn'); if (!tn || e.target.closest('[data-tw]')) return; tog(dec(tn.dataset.k)); box.innerHTML = treeH(); });
        },
        onButton: (k) => {
          if (k !== 'ok' || !sel) return;
          const c = cont(sel);
          for (const o of objs) {
            const ok = attempt(() => { if (c.virt) throw new A.ADError('The requested operation did not satisfy one or more constraints associated with the class of the object.'); A.move(w(), o, c.dn, 'gui'); }, null, m => `Windows cannot move object ${o.name} because:\n${m}`);
            if (!ok) break;
          }
          changed();
        },
      });
    }
    const REFRESH = new Set();
    function findDlg(scopeKey) {
      const scopes = [['#all', 'Entire Directory'], [A.ROOT, A.DOMAIN]];
      const sc = scopeKey && scopeKey[0] !== '#' && nk(scopeKey) !== nk(A.ROOT) ? cont(scopeKey) : null;
      if (sc && !sc.virt) scopes.push([sc.dn, sc.name]);
      const KINDS = { ucg: 'Users, Contacts, and Groups', comp: 'Computers', ou: 'Organizational Units' };
      let last = null;
      const mid = kind => {
        const main = kind === 'comp' ? `<div class="xg2">${lbl('Computer name:')}${tb('f_n', '', 'autofocus')}${lbl('Owner:')}<div class="xrow"><input class="xt" disabled>${bt('_none', 'Browse...', 'disabled')}</div>${lbl('Role:')}<select class="xs" id="f_role"><option value="all">Workstations and Servers</option><option value="dc">Domain Controllers</option></select></div>`
          : kind === 'ou' ? `<div class="xg2">${lbl('Name:')}${tb('f_n', '', 'autofocus')}</div>`
          : `<div class="xg2">${lbl('Name:')}${tb('f_n', '', 'autofocus')}${lbl('Description:')}${tb('f_d', '')}</div>`;
        return tabsHTML([[KINDS[kind], 'Advanced']]) + `<div class="xpanel"><div class="xpg" data-pg="${KINDS[kind]}">${main}</div><div class="xpg" data-pg="Advanced"><div class="xg2">${lbl('Field')}<select class="xs" disabled><option></option></select>${lbl('Condition:')}<select class="xs" disabled><option></option></select>${lbl('Value:')}<input class="xt" disabled></div><div class="xrow">${bt('_none', 'Add', 'disabled')}${bt('_none', 'Remove', 'disabled')}</div>${listView('fa', [['Condition List', 300]], [], { empty: '&lt;Add criteria from above to this list&gt;' })}</div></div>`;
      };
      const d = dialog({
        title: 'Find Users, Contacts, and Groups', width: 640, modal: false, cls: 'xfind',
        body: `<div class="xfind-top">${lbl('Find:')}<select class="xs" id="f_kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}<option disabled>Printers</option><option disabled>Shared Folders</option><option disabled>Custom Search</option><option disabled>Common Queries</option></select>
            ${lbl('In:')}<select class="xs" id="f_in">${scopes.map(([k, l], i) => `<option value="${enc(k)}"${i === scopes.length - 1 ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>${bt('_none', 'Browse...', 'disabled')}</div>
          <div class="xfind-mid"><div class="xfind-form">${mid('ucg')}</div><div class="xfind-btns">${bt('_find', 'Find Now')}${bt('_none', 'Stop', 'disabled')}${bt('_clear', 'Clear All')}<i class="xfind-ic">${svg('<circle cx="13" cy="13" r="8" fill="#eaf4ff" stroke="#34404c" stroke-width="2"/><path d="M19 19l8 8" stroke="#34404c" stroke-width="3.4" stroke-linecap="round"/>', 32)}</i></div></div>
          <div class="xfind-res" hidden>${lbl('Search results:')}<div class="xres"></div></div>`,
        buttons: [],
        onOpen: dd => {
          tabs(dd, [[KINDS.ucg, 'Advanced']]);
          dd.v('f_kind').addEventListener('change', () => { const kd = dd.v('f_kind').value; dd.q('.xfind-form').innerHTML = mid(kd); tabs(dd, [[KINDS[kd], 'Advanced']]); dd.el.querySelector('.xd-tt').textContent = `Find ${KINDS[kd]}`; dd.v('f_n').focus(); });
          dd.el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.xfind-form input')) { e.preventDefault(); search(dd); } }, true);
          dd.refresh = () => { if (last) search(dd, true); };
          REFRESH.add(dd.refresh);
        },
        onClose: dd => REFRESH.delete(dd.refresh),
        onButton: (k, dd) => {
          if (k === '_find') { search(dd); return false; }
          if (k === '_clear') { dd.el.querySelectorAll('.xfind-form input').forEach(i => { i.value = ''; }); dd.q('.xfind-res').hidden = true; dd.el.classList.remove('has-res'); last = null; position(dd); return false; }
        },
      });
      function search(dd, again) {
        const kind = again && last ? last.kind : dd.v('f_kind').value, scope = again && last ? last.scope : dec(dd.v('f_in').value);
        const n = again && last ? last.n : A.lc((dd.v('f_n') || {}).value || '').trim(), de = again && last ? last.de : A.lc((dd.v('f_d') || {}).value || '').trim();
        const role = again && last ? last.role : (dd.v('f_role') || {}).value;
        last = { kind, scope, n, de, role };
        const inScope = dn => scope === '#all' || A.isUnder(dn, scope);
        const starts = (o, fields) => !n || fields.some(f => o[f] && A.lc(o[f]).startsWith(n));
        let rows;
        if (kind === 'ou') rows = w().containers.filter(c => c.kind === 'ou' && inScope(A.parentDN(c.dn)) && (!n || A.lc(c.name).startsWith(n))).sort(byName).map(c => ({ key: 'n:' + c.dn, name: c.name, icon: ICON.ou, type: 'Organizational Unit', desc: c.desc || '' }));
        else {
          const objs = w().objects.filter(o => inScope(o.parent) && (kind === 'comp' ? o.type === 'computer' && (role !== 'dc' || o.name === 'DC01') && starts(o, ['name']) : o.type !== 'computer' && starts(o, ['name', 'sam', 'given', 'surname', 'display', 'upn']) && (!de || A.lc(o.desc || '').startsWith(de)))).sort(byName);
          peekObjs(objs);
          rows = objs.map(o => ({ key: 'o:' + o.id, o, name: o.name, icon: ICON[o.type], dis: o.type !== 'group' && !o.enabled, type: typeLabel(o), desc: o.desc || '' }));
        }
        const res = dd.q('.xfind-res'); res.hidden = false; dd.el.classList.add('has-res');
        res.querySelector('.xres').innerHTML = listView('fr', [['Name', 200], ['Type', 170], ['Description', 220]], rows.map(r => ({ key: r.key, cells: [`<span class="nm"><i class="ic">${r.icon}${r.dis ? DIS : ''}</i><span>${esc(r.name)}</span></span>`, esc(r.type), esc(r.desc)] })), { multi: true }) + `<div class="xfind-st">${rows.length} item(s) found</div>`;
        const open = key => { if (key.startsWith('o:')) props(A.byId(w(), key.slice(2))); else contProps(key.slice(2)); };
        wireList(dd, '.fr', null, open);
        dd.q('.fr').addEventListener('contextmenu', e => {
          e.preventDefault();
          const tr = e.target.closest('tbody tr'); if (!tr) return;
          if (!tr.classList.contains('sel')) { dd.el.querySelectorAll('.fr tbody tr').forEach(x => x.classList.toggle('sel', x === tr)); }
          const tg = selKeys(dd, '.fr').map(itemByKey).filter(Boolean);
          openMenu(actionItems(tg), e.clientX, e.clientY, tg);
        });
        if (!again) position(dd);
      }
      return d;
    }

    // ---------- the actions themselves ----------
    function deleteObjs(objs) {
      const one = objs.length === 1 ? objs[0] : null;
      const kind = o => o.type === 'user' ? 'User' : o.type === 'group' ? 'Group' : 'Computer';
      ask(one ? `Are you sure you want to delete the ${kind(one)} named '${one.name}'?` : `Are you sure you want to delete these ${objs.length} objects?`, () => {
        for (const o of objs) if (!attempt(() => A.remove(w(), o, 'gui'), null, m => `Windows cannot delete object ${o.name} because:\n${m}`)) break;
        S.sel.clear(); changed();
      });
    }
    function deleteNode(k) {
      const c = cont(k); if (!c || c.kind !== 'ou') return;
      ask(`Are you sure you want to delete the Organizational Unit named '${c.name}'?`, () => {
        if (c.protect !== false) { errorBox(`You do not have sufficient privileges to delete ${c.name}, or this object is protected from accidental deletion.`, 'OUs are protected from accidental deletion. That\'s on purpose!'); return; }
        const kids = A.children(w(), c.dn);
        const go2 = () => { attempt(() => A.removeContainer(w(), c.dn, 'gui'), null, m => `Windows cannot delete object ${c.name} because:\n${m}`); if (A.isUnder(S.at, c.dn)) S.at = A.parentDN(c.dn); changed(); };
        if (kids.containers.length || kids.objects.length) ask(`Object ${c.name} contains other objects. Are you sure you want to delete object ${c.name} and all of the objects it contains?`, go2);
        else go2();
      });
    }
    function about() {
      dialog({
        title: 'About Active Directory Users and Computers', width: 420, cls: 'xabout',
        body: `<div class="xmsg-m"><i class="xmsg-i">${ICON.root}</i><div class="xmsg-tx"><p><b>Active Directory Users and Computers</b></p><p>A practice copy of Active Directory Users and Computers (dsa.msc) for Mochi Help Desk. It looks and works like the console on Windows Server 2025, but the domain ${A.DOMAIN} only exists in your browser.</p></div></div>`,
        buttons: [['ok', 'OK', { def: true }]],
      });
    }
    function run(id, tg, fromBar) {
      tg = tg || targets();
      const objs = tg.filter(t => t.o).map(t => t.o), node = tg.length === 1 && tg[0].node ? tg[0].node : null;
      const here = fromBar ? S.at : (node || S.at);
      switch (id) {
        case 'back': if (S.back.length) { S.fwd.push(S.at); go(S.back.pop(), { hist: false }); } return;
        case 'fwd': if (S.fwd.length) { S.back.push(S.at); go(S.fwd.pop(), { hist: false }); } return;
        case 'up': { const u = upKey(S.at); if (u) go(u); return; }
        case 'tree': S.tree = !S.tree; render(); return;
        case 'refresh': refresh(); return;
        case 'help': if (host.help) host.help(); return;
        case 'exit': closeAll(); if (host.close) host.close(); return;
        case 'about': case 'aboutmmc': about(); return;
        case 'find': findDlg(here); return;
        case 'newuser': newUser(here); return;
        case 'newgroup': newGroup(here); return;
        case 'newou': newOU(here); return;
        case 'props': if (objs.length === 1 && tg.length === 1) props(objs[0]); else if (node && hasProps(node)) contProps(node); return;
        case 'delete': if (objs.length && objs.length === tg.length) deleteObjs(objs); else if (node) deleteNode(node); return;
        case 'copy': if (objs[0]) newUser(null, objs[0]); return;
        case 'reset': if (objs[0]) resetPwd(objs[0]); return;
        case 'rename': if (objs.length === 1 && tg.length === 1 && objs[0].type === 'user') renameInline(objs[0]); return;
        case 'move': if (objs.length) moveDlg(objs); return;
        case 'resetcomp': if (objs[0]) { const o = objs[0]; ask(`Are you sure you want to reset this computer account?`, () => { const ok = attempt(() => A.setPassword(w(), o, null, {}, 'gui'), null, m => `Windows cannot reset the computer account ${o.name} because:\n${m}`); changed(); if (ok) infoBox(`Account ${o.name} was successfully reset.`); }); } return;
        case 'enable': case 'disable': {
          let ok = true;
          for (const o of objs) { if (o.type === 'group') continue; ok = attempt(() => A.setEnabled(w(), o, id === 'enable', 'gui'), null, m => `Windows cannot ${id} object ${o.name} because:\n${m}`); if (!ok) break; }
          changed();
          if (ok) infoBox(objs.length === 1 ? `Object ${objs[0].name} has been ${id}d.` : `The selected objects have been ${id}d.`);
          return;
        }
        case 'addgroup':
          if (!objs.length) return;
          picker({ title: 'Select Groups', types: ['group'], exclude: objs.filter(o => o.type === 'group').map(o => o.id) }).then(gs => {
            if (!gs.length) return;
            let ok = true;
            for (const g of gs) for (const o of objs) { if (!ok) break; ok = attempt(() => A.addMember(w(), g, o, 'gui'), null, m => `Windows cannot add ${o.name} to ${g.name} because:\n${m}`); }
            changed();
            if (ok) infoBox('The Add to Group operation was successfully completed.');
          });
      }
    }

    // ---------- mouse and keyboard ----------
    function paintSel() {
      lv.querySelectorAll('tbody tr').forEach(tr => { const k = dec(tr.dataset.k); tr.classList.toggle('sel', S.sel.has(k)); tr.classList.toggle('fk', S.focusKey === k); });
      tools();
    }
    const itemOf = k => S.items.find(i => i.key === k);
    function openItem(k) { const it = itemOf(k); if (!it) return; if (it.node) { go(it.node); } else props(it.o); }
    const isBelow = (k, top) => top === '#root' ? k !== '#root' : k[0] !== '#' && top[0] !== '#' && nk(k) !== nk(top) && A.isUnder(k, top);
    function toggle(k) {
      if (S.open.has(nk(k))) { S.open.delete(nk(k)); if (isBelow(S.at, k)) { go(k); return; } }
      else S.open.add(nk(k));
      render();
    }

    root.querySelector('.mmc-tools').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b && !b.disabled) run(b.dataset.t, null, true); });
    const bar = root.querySelector('.mmc-menubar');
    bar.addEventListener('click', e => { const b = e.target.closest('.mb'); if (!b) return; if (MS && MS.bar === b.dataset.mb) closeMenus(); else openBar(b.dataset.mb); });
    bar.addEventListener('mouseover', e => { const b = e.target.closest('.mb'); if (b && MS && MS.bar && MS.bar !== b.dataset.mb) openBar(b.dataset.mb); });

    treeEl.addEventListener('focusin', () => { S.pane = 'tree'; tools(); });
    lv.addEventListener('focusin', () => { S.pane = 'list'; tools(); });
    treeEl.addEventListener('click', e => {
      const tn = e.target.closest('.tn'); if (!tn) return;
      const k = dec(tn.dataset.k);
      if (e.target.closest('[data-tw]') && kidsOf(k).length) { toggle(k); return; }
      go(k);
    });
    treeEl.addEventListener('dblclick', e => { const tn = e.target.closest('.tn'); if (!tn || e.target.closest('[data-tw]')) return; const k = dec(tn.dataset.k); if (kidsOf(k).length) toggle(k); });
    treeEl.addEventListener('contextmenu', e => {
      e.preventDefault();
      const tn = e.target.closest('.tn'); if (!tn) return;
      treeEl.focus({ preventScroll: true });
      const k = dec(tn.dataset.k); tn.classList.add('ctx');
      openMenu(nodeMenu(k), e.clientX, e.clientY, [{ key: 'n:' + k, node: k }]);
    });
    treeEl.addEventListener('keydown', e => {
      const nodes = [...treeEl.querySelectorAll('.tn')].map(n => dec(n.dataset.k)), i = nodes.findIndex(k => nk(k) === nk(S.at));
      const kids = kidsOf(S.at);
      switch (e.key) {
        case 'ArrowDown': e.preventDefault(); if (i < nodes.length - 1) go(nodes[i + 1]); break;
        case 'ArrowUp': e.preventDefault(); if (i > 0) go(nodes[i - 1]); break;
        case 'ArrowRight': e.preventDefault(); if (kids.length) { if (!S.open.has(nk(S.at))) toggle(S.at); else go(kids[0]); } break;
        case 'ArrowLeft': e.preventDefault(); if (kids.length && S.open.has(nk(S.at))) toggle(S.at); else { const u = upKey(S.at); if (u) go(u); } break;
        case 'Home': e.preventDefault(); go('#root'); break;
        case 'Enter': e.preventDefault(); if (kids.length) toggle(S.at); break;
        case 'Delete': e.preventDefault(); run('delete'); return;
        case 'F10': if (!e.shiftKey) return; // fall through
        case 'ContextMenu': { e.preventDefault(); const tn = treeEl.querySelector('.tn.sel'); if (!tn) return; const r = tn.getBoundingClientRect(); openMenu(nodeMenu(S.at), r.left + 30, r.bottom, [{ key: 'n:' + S.at, node: S.at }]); return; }
        default: return;
      }
      const sel = treeEl.querySelector('.tn.sel'); if (sel) sel.scrollIntoView({ block: 'nearest' });
    });

    lv.addEventListener('click', e => {
      if (e.target.closest('.rz')) return;
      const th = e.target.closest('th[data-col]');
      if (th) { const c = +th.dataset.col; S.sort = S.sort && S.sort.col === c ? { col: c, dir: -S.sort.dir } : { col: c, dir: 1 }; render(); return; }
      if (e.target.closest('thead')) return;
      const tr = e.target.closest('tbody tr');
      if (!tr) { if (!e.ctrlKey && !e.shiftKey) { S.sel.clear(); paintSel(); } return; }
      const k = dec(tr.dataset.k), keys = S.items.map(i => i.key);
      if (e.shiftKey && S.anchor && keys.includes(S.anchor)) { const a = keys.indexOf(S.anchor), b = keys.indexOf(k); if (!e.ctrlKey) S.sel.clear(); keys.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => S.sel.add(x)); }
      else if (e.ctrlKey) { if (S.sel.has(k)) S.sel.delete(k); else S.sel.add(k); S.anchor = k; }
      else { S.sel.clear(); S.sel.add(k); S.anchor = k; }
      S.focusKey = k; paintSel();
    });
    lv.addEventListener('dblclick', e => { const tr = e.target.closest('tbody tr'); if (tr) openItem(dec(tr.dataset.k)); });
    lv.addEventListener('contextmenu', e => {
      e.preventDefault();
      if (e.target.closest('thead')) return;
      lv.focus({ preventScroll: true }); S.pane = 'list';
      const tr = e.target.closest('tbody tr');
      if (tr) {
        const k = dec(tr.dataset.k);
        if (!S.sel.has(k)) { S.sel.clear(); S.sel.add(k); S.anchor = k; }
        S.focusKey = k; paintSel();
        openMenu(actionItems(targets()), e.clientX, e.clientY, targets());
      } else { S.sel.clear(); paintSel(); openMenu(nodeMenu(S.at), e.clientX, e.clientY, [{ key: 'n:' + S.at, node: S.at }]); }
    });
    lv.addEventListener('keydown', e => {
      const keys = S.items.map(i => i.key);
      const i = keys.indexOf(S.focusKey);
      const move = n => {
        if (!keys.length) return;
        n = clamp(n, 0, keys.length - 1); const k = keys[n];
        if (e.shiftKey && S.anchor && keys.includes(S.anchor)) { const a = keys.indexOf(S.anchor); S.sel.clear(); keys.slice(Math.min(a, n), Math.max(a, n) + 1).forEach(x => S.sel.add(x)); }
        else if (!e.ctrlKey) { S.sel.clear(); S.sel.add(k); S.anchor = k; }
        S.focusKey = k; paintSel();
        const tr = lv.querySelector(`tbody tr[data-k="${enc(k)}"]`); if (tr) tr.scrollIntoView({ block: 'nearest' });
      };
      const rows = Math.max(1, Math.floor(lv.clientHeight / 22) - 2);
      switch (e.key) {
        case 'ArrowDown': e.preventDefault(); move(i + 1); break;
        case 'ArrowUp': e.preventDefault(); move(i < 0 ? 0 : i - 1); break;
        case 'PageDown': e.preventDefault(); move(i + rows); break;
        case 'PageUp': e.preventDefault(); move(i - rows); break;
        case 'Home': e.preventDefault(); move(0); break;
        case 'End': e.preventDefault(); move(keys.length - 1); break;
        case ' ': if (e.ctrlKey && S.focusKey) { e.preventDefault(); if (S.sel.has(S.focusKey)) S.sel.delete(S.focusKey); else S.sel.add(S.focusKey); paintSel(); } break;
        case 'a': case 'A': if (e.ctrlKey) { e.preventDefault(); keys.forEach(k => S.sel.add(k)); paintSel(); } break;
        case 'Enter': e.preventDefault(); if (e.altKey) run('props'); else if (S.sel.size === 1) openItem([...S.sel][0]); else if (S.focusKey) openItem(S.focusKey); break;
        case 'Delete': e.preventDefault(); if (S.sel.size) run('delete'); break;
        case 'F2': e.preventDefault(); if (S.sel.size === 1) run('rename'); break;
        case 'Backspace': e.preventDefault(); run('up'); break;
        case 'F10': if (!e.shiftKey) break; // fall through
        case 'ContextMenu': {
          e.preventDefault();
          const tr = S.focusKey && lv.querySelector(`tbody tr[data-k="${enc(S.focusKey)}"]`), r = (tr || lv).getBoundingClientRect();
          if (S.sel.size) openMenu(actionItems(targets()), r.left + 40, tr ? r.bottom : r.top + 30, targets());
          else openMenu(nodeMenu(S.at), r.left + 40, r.top + 30, [{ key: 'n:' + S.at, node: S.at }]);
          break;
        }
      }
    });
    lv.addEventListener('pointerdown', e => {
      const rz = e.target.closest('.rz'); if (!rz) return;
      e.preventDefault(); e.stopPropagation();
      const i = +rz.dataset.rz, th = rz.parentElement, sx = e.clientX, ow = S.cols[i];
      rz.setPointerCapture(e.pointerId);
      const mv = ev => { S.cols[i] = Math.max(36, ow + ev.clientX - sx); th.style.width = S.cols[i] + 'px'; lv.querySelector('table').style.minWidth = S.cols.reduce((a, b) => a + b, 0) + 20 + 'px'; };
      const up = () => { rz.removeEventListener('pointermove', mv); rz.removeEventListener('pointerup', up); rz.removeEventListener('pointercancel', up); };
      rz.addEventListener('pointermove', mv); rz.addEventListener('pointerup', up); rz.addEventListener('pointercancel', up);
    });
    root.querySelector('.mmc-split').addEventListener('pointerdown', e => {
      e.preventDefault();
      const sp = e.currentTarget; sp.setPointerCapture(e.pointerId);
      const sx = e.clientX, ow = S.treeW, max = Math.max(160, mmc.clientWidth - 160);
      const mv = ev => { S.treeW = clamp(ow + ev.clientX - sx, 100, max); treeEl.style.width = S.treeW + 'px'; };
      const up = () => { sp.removeEventListener('pointermove', mv); sp.removeEventListener('pointerup', up); sp.removeEventListener('pointercancel', up); };
      sp.addEventListener('pointermove', mv); sp.addEventListener('pointerup', up); sp.addEventListener('pointercancel', up);
    });
    mmc.addEventListener('keydown', e => {
      if (e.key === 'F5') { e.preventDefault(); refresh(); }
      else if (e.altKey && !e.ctrlKey && ['f', 'a', 'v', 'h'].includes(e.key.toLowerCase())) { e.preventDefault(); openBar({ f: 'file', a: 'action', v: 'view', h: 'help' }[e.key.toLowerCase()]); const p = MS && MS.levels[0]; const f = p && p.querySelector('.xmi:not([disabled])'); if (f) f.focus(); }
    });
    addEventListener('resize', closeMenus);
    addEventListener('blur', closeMenus);

    render();
    return {
      render: () => { render(); REFRESH.forEach(f => f()); },
      closeDialogs: closeAll,
      busy: () => DLGS.length > 0,
    };
  }
  window.ADUC = { mount };
})();
