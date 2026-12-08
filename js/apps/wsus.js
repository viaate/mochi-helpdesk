// wsus.js (app): the Update Services console (WSUS) on DC01, like the real MMC snap-in on Windows Server.
// Tree: Updates (All / Critical / Security / WSUS), Computers (All Computers and its groups), Synchronizations, Reports, Options.
// The data and every change live in window.WSUS (js/wsus.js). Opens in chapter 16 (ticket t46).
// Looking stamps reads: a tree node or Refresh = 'wsus:updates' / 'wsus:computers', selecting an update = 'wsus:report:<key>'.
// onOpen(arg): 'updates' | 'security' | 'computers' | 'pilot' (any group) | 'reports' | 'sync' | 'options' | a KB number (selects it).
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const WS = () => window.WSUS;
  const ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect x="9" y="5" width="22" height="38" rx="3" fill="#dfe5ee" stroke="#4d5a6e" stroke-width="1.6"/><path d="M13 11h14M13 15h14M13 19h14" stroke="#7d8aa0" stroke-width="1.6" stroke-linecap="round"/><circle cx="14" cy="37" r="1.6" fill="#45b36b"/>
    <circle cx="33" cy="30" r="12" fill="#1f6fd1" stroke="#164f96" stroke-width="1.5"/><path d="M27.5 28.5a6 6 0 0 1 10.3-3.2M38.5 31.5a6 6 0 0 1-10.3 3.2" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path d="M38.6 22.6v3.6H35M27.4 37.4v-3.6H31" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const S16 = b => `<svg viewBox="0 0 16 16" aria-hidden="true">${b}</svg>`;
  const I = {
    srv: S16('<rect x="3.5" y="1.5" width="9" height="13" rx="1" fill="#dfe5ee" stroke="#4d5a6e"/><path d="M5.5 4h5M5.5 6h5" stroke="#7d8aa0"/><circle cx="6" cy="12" r=".9" fill="#45b36b"/>'),
    top: S16('<circle cx="8" cy="8" r="6.3" fill="#1f6fd1"/><path d="M5 7.3a3.2 3.2 0 0 1 5.6-1.6M11 8.7a3.2 3.2 0 0 1-5.6 1.6" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>'),
    upd: S16('<rect x="2" y="2.5" width="12" height="11" rx="1.2" fill="#fff" stroke="#4d5a6e"/><path d="M4.5 6h7M4.5 8.5h7M4.5 11h4" stroke="#1f6fd1" stroke-width="1.2"/>'),
    comp: S16('<rect x="1.5" y="2.5" width="13" height="8.5" rx="1" fill="#cfe3fb" stroke="#4d5a6e"/><path d="M5.5 13.5h5M8 11v2.5" stroke="#4d5a6e" stroke-width="1.2"/>'),
    grp: S16('<rect x="1" y="4" width="8" height="6" rx=".8" fill="#cfe3fb" stroke="#4d5a6e" stroke-width=".9"/><rect x="7" y="6.5" width="8" height="6" rx=".8" fill="#e5f0fd" stroke="#4d5a6e" stroke-width=".9"/>'),
    sync: S16('<path d="M13 8a5 5 0 0 1-8.6 3.5M3 8a5 5 0 0 1 8.6-3.5" fill="none" stroke="#2f7d32" stroke-width="1.5" stroke-linecap="round"/><path d="M11.8 1.8v2.9H8.9M4.2 14.2v-2.9h2.9" fill="none" stroke="#2f7d32" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'),
    rep: S16('<rect x="2.5" y="1.5" width="11" height="13" rx="1" fill="#fff" stroke="#4d5a6e"/><path d="M5 11.5V9M8 11.5V5.5M11 11.5V7.5" stroke="#1f6fd1" stroke-width="1.6"/>'),
    opt: S16('<circle cx="8" cy="8" r="2.2" fill="none" stroke="#4d5a6e" stroke-width="1.3"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4" stroke="#4d5a6e" stroke-width="1.3" stroke-linecap="round"/>'),
    back: S16('<path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    fwd: S16('<path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    refresh: S16('<path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v3h-3" fill="none" stroke="#2f7d32" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    help: S16('<circle cx="8" cy="8" r="6" fill="#2f6fd6"/><path d="M6.4 6.4a1.7 1.7 0 1 1 3 1c-.6.5-1.4.7-1.4 1.7M8 11.4v.1" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>'),
    ok: S16('<circle cx="8" cy="8" r="6.5" fill="#2e9e4f"/><path d="M4.8 8.2l2.2 2.2 4.2-4.6" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    no: S16('<circle cx="8" cy="8" r="6.5" fill="#c4314b"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'),
    rm: S16('<circle cx="8" cy="8" r="6.5" fill="#d07b18"/><path d="M4.8 8h6.4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>'),
    na: S16('<circle cx="8" cy="8" r="6" fill="#fff" stroke="#8a94a6"/><path d="M8 4.8v4M8 10.8v.1" stroke="#8a94a6" stroke-width="1.6" stroke-linecap="round"/>'),
    warn: S16('<path d="M8 1.8l6.6 12H1.4z" fill="#f2c94c" stroke="#9a7412" stroke-linejoin="round"/><path d="M8 6v4M8 11.8v.1" stroke="#4a3a07" stroke-width="1.5" stroke-linecap="round"/>'),
    apr: S16('<rect x="2" y="2" width="12" height="12" rx="2" fill="#2e9e4f"/><path d="M4.8 8.2l2.2 2.2 4.2-4.6" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    dec: S16('<rect x="2" y="2" width="12" height="12" rx="2" fill="#c4314b"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'),
  };
  const APPR = [['unapproved', 'Unapproved'], ['approved', 'Approved'], ['declined', 'Declined'], ['anyx', 'Any Except Declined']];
  const STAT = [['fon', 'Failed or Needed'], ['inanos', 'Installed/Not Applicable or No Status'], ['failed', 'Failed'], ['needed', 'Needed'], ['inna', 'Installed/Not Applicable'], ['nos', 'No Status'], ['any', 'Any']];
  const CSTAT = [['any', 'Any'], ['fon', 'Failed or Needed'], ['inanos', 'Installed/Not Applicable or No Status'], ['nos', 'No Status']];
  const UPD_NODES = { 'upd:all': ['All Updates', null], 'upd:crit': ['Critical Updates', 'Critical Updates'], 'upd:sec': ['Security Updates', 'Security Updates'], 'upd:wsus': ['WSUS Updates', 'WSUS Updates'] };
  const REAL_KB = ['890830', '2267602'];

  function mount(el, ctx) {
    const S = { node: 'home', appr: 'anyx', stat: 'any', cstat: 'any', sel: [], cur: null, comp: null, dlg: null, menu: null, hist: [], fwd: [], w: null, opt: 'approvals' };
    el.innerHTML = `<div class="wu" tabindex="-1">
      <div class="wu-menu">${['File', 'Action', 'View', 'Window', 'Help'].map(m => `<button class="wu-mb" data-menu="${m}">${m}</button>`).join('')}</div>
      <div class="wu-tb"><button class="wu-tbb" data-tb="back" title="Back" aria-label="Back">${I.back}</button><button class="wu-tbb" data-tb="fwd" title="Forward" aria-label="Forward">${I.fwd}</button><i class="wu-sep"></i>
        <button class="wu-tbb" data-tb="refresh" title="Refresh (F5)" aria-label="Refresh">${I.refresh}</button><button class="wu-tbb" data-tb="help" title="Help" aria-label="Help">${I.help}</button></div>
      <div class="wu-body"><nav class="wu-tree" aria-label="Update Services"></nav><section class="wu-main"></section><aside class="wu-act" aria-label="Actions"></aside></div>
      <div class="wu-cm" hidden></div>
      <div class="wu-modal" hidden></div>
      <div class="wu-lock" hidden><div class="wu-lockcard">${ICON}<h2>Update Services</h2><p><b>Opens in chapter 16.</b></p><p class="wu-dim">Windows Server Update Services (WSUS) downloads Microsoft's updates to DC01, so IT can choose which computers get each one, and when. Kiwi is still setting it up.</p></div></div>
    </div>`;
    const root = el.querySelector('.wu'), tree = root.querySelector('.wu-tree'), main = root.querySelector('.wu-main'), act = root.querySelector('.wu-act'),
      modal = root.querySelector('.wu-modal'), cm = root.querySelector('.wu-cm'), lock = root.querySelector('.wu-lock'), body = root.querySelector('.wu-body');
    const W = () => { const w = ctx.world(); if (w) { if (window.SEC && SEC.ensure) SEC.ensure(w); WS().ensure(w); } return w; };
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    const changed = () => { if (ctx.changed) ctx.changed(); };
    const toast = m => { if (ctx.toast) ctx.toast(m); };
    const isUpd = n => !!UPD_NODES[n];
    const isComp = n => n.startsWith('comp:');
    const groupOfNode = n => n === 'comp:all' ? WS().ALL : n === 'comp:unassigned' ? WS().UNASSIGNED : n.slice(5);
    const kbText = u => u.kb ? 'KB' + u.kb : '';
    const pctBar = p => `<span class="wu-pct"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></span><span class="wu-pctn">${p}%</span>`;

    // ---------------- looking (stamps reads) ----------------
    function looked() {
      const w = W(); if (!w || !isOn()) return;
      if (isUpd(S.node)) WS().look(w, 'updates', 'gui');
      else if (isComp(S.node)) WS().look(w, 'computers', 'gui');
      else if (S.node === 'reports' || S.node === 'home') { WS().look(w, 'updates', 'gui'); WS().look(w, 'computers', 'gui'); }
      changed();
    }
    function go(n, noHist) {
      if (!n || n === S.node) { looked(); render(); return; }
      if (!noHist) { S.hist.push(S.node); S.fwd = []; }
      S.node = n; S.sel = []; S.cur = null; S.comp = null; S.menu = null;
      looked(); render();
    }

    // ---------------- lists ----------------
    function updList(w) {
      const cls = (UPD_NODES[S.node] || [])[1];
      let us = WS().updates(w);
      if (cls) us = us.filter(u => u.cls === cls);
      us = us.filter(u => S.appr === 'anyx' ? !u.declined : S.appr === 'declined' ? u.declined : u.declined ? false : S.appr === 'approved' ? Object.keys(u.approvals).length > 0 : !Object.keys(u.approvals).length);
      us = us.filter(u => {
        if (S.stat === 'any') return true;
        const s = WS().summary(w, u);
        return S.stat === 'fon' || S.stat === 'needed' ? s.need > 0 : S.stat === 'failed' ? false : S.stat === 'nos' ? s.nostatus > 0 : S.stat === 'inna' ? s.need === 0 && s.nostatus === 0 : s.need === 0;
      });
      return us.sort((a, b) => b.released - a.released || a.title.localeCompare(b.title));
    }
    function compList(w) {
      let cs = WS().membersOf(w, groupOfNode(S.node));
      cs = cs.filter(c => { if (S.cstat === 'any') return true; const s = WS().compSummary(w, c); return S.cstat === 'fon' ? s.approvedNeeded > 0 : S.cstat === 'nos' ? s.nostatus > 0 : s.approvedNeeded === 0; });
      return cs.slice().sort((a, b) => a.name.localeCompare(b.name));
    }
    function apprCell(u) {
      if (u.declined) return `<span class="wu-ap dec">${I.dec}Declined</span>`;
      const g = Object.keys(u.approvals);
      if (!g.length) return '<span class="wu-ap">Not approved</span>';
      const ins = g.filter(x => u.approvals[x].action === 'install'), rem = g.filter(x => u.approvals[x].action === 'remove');
      return [ins.length ? `<span class="wu-ap ok">${I.apr}Install: ${esc(ins.join(', '))}</span>` : '', rem.length ? `<span class="wu-ap rm">Removal: ${esc(rem.join(', '))}</span>` : ''].filter(Boolean).join(' ');
    }
    const upIcon = u => u.declined ? I.no : u.kev ? I.warn : Object.values(u.approvals).some(a => a.action === 'install') ? I.ok : Object.values(u.approvals).some(a => a.action === 'remove') ? I.rm : I.na;

    // ---------------- render ----------------
    function treeHTML(w) {
      const node = (id, icon, label, depth, extra) => `<button class="wu-node${S.node === id ? ' on' : ''}" data-node="${id}" style="padding-left:${4 + depth * 14}px" aria-current="${S.node === id}">${icon}<span>${esc(label)}</span>${extra || ''}</button>`;
      const stale = WS().clients(w).filter(c => WS().compSummary(w, c).stale).length;
      return node('top', I.top, 'Update Services', 0) + node('home', I.srv, 'DC01', 1) + node('upds', I.upd, 'Updates', 2) +
        Object.entries(UPD_NODES).map(([k, v]) => node(k, I.upd, v[0], 3)).join('') +
        node('comps', I.comp, 'Computers', 2) + node('comp:all', I.grp, 'All Computers', 3, stale ? `<i class="wu-tw" title="${stale} computer(s) not reporting">${I.warn}</i>` : '') +
        [WS().UNASSIGNED].concat(WS().GROUPS).map(g => node(g === WS().UNASSIGNED ? 'comp:unassigned' : 'comp:' + g, I.grp, g, 4)).join('') +
        node('down', I.srv, 'Downstream Servers', 2) + node('sync', I.sync, 'Synchronizations', 2) + node('reports', I.rep, 'Reports', 2) + node('options', I.opt, 'Options', 2);
    }
    function render() {
      const w = ctx.world(); if (!w) return;
      const on = isOn();
      lock.hidden = on; body.hidden = !on;
      if (!on) { modal.hidden = true; cm.hidden = true; return; }
      W();
      if (S.w !== w) { S.w = w; S.sel = []; S.cur = null; S.comp = null; S.dlg = null; S.menu = null; }
      if (S.node === 'top') S.node = 'home';
      S.sel = S.sel.filter(id => WS().upd(w, id));
      tree.innerHTML = treeHTML(w);
      main.innerHTML = isUpd(S.node) ? updatesHTML(w) : isComp(S.node) ? computersHTML(w) : S.node === 'sync' ? syncHTML(w) : S.node === 'reports' ? reportsHTML(w) : S.node === 'options' ? optionsHTML(w) : S.node === 'down' ? downHTML() : homeHTML(w);
      act.innerHTML = actionsHTML(w);
      cmRender(); dlgRender(w);
      root.querySelectorAll('[data-tb="back"]').forEach(b => { b.disabled = !S.hist.length; });
      root.querySelectorAll('[data-tb="fwd"]').forEach(b => { b.disabled = !S.fwd.length; });
      if (ctx.setTitle) ctx.setTitle('Update Services');
    }
    const head = (icon, title, sub) => `<header class="wu-ph">${icon}<b>${esc(title)}</b>${sub ? `<span class="wu-dim">${sub}</span>` : ''}</header>`;

    function homeHTML(w) {
      const cs = WS().clients(w), us = WS().updates(w).filter(u => !u.declined);
      const stale = cs.filter(c => WS().compSummary(w, c).stale), needing = cs.filter(c => WS().compSummary(w, c).approvedNeeded > 0);
      const unNeeded = us.filter(u => !Object.keys(u.approvals).length && WS().summary(w, u).need > 0);
      const last = WS().ensure(w).wsus.syncs[0];
      const todo = [];
      if (unNeeded.length) todo.push(`<li>${I.na}<span><b>${unNeeded.length} update${unNeeded.length === 1 ? ' is' : 's are'} needed by computers but not approved.</b> <button class="wu-lk" data-node="upd:all" data-appr="unapproved">Review them</button></span></li>`);
      if (stale.length) todo.push(`<li>${I.warn}<span><b>${stale.length} computer${stale.length === 1 ? ' has' : 's have'} not reported status in 7 days or more.</b> <button class="wu-lk" data-node="comp:all">View computers</button></span></li>`);
      const oob = us.find(u => u.month === 'oob' && !Object.keys(u.approvals).length);
      if (oob) todo.push(`<li>${I.warn}<span><b>A new out-of-band security update arrived in the last sync.</b> <button class="wu-lk" data-node="upd:sec">Security Updates</button></span></li>`);
      return head(I.srv, 'Update Services: DC01', 'Windows Server Update Services') + `<div class="wu-scroll wu-home">
        <section class="wu-box"><h3>To Do</h3>${todo.length ? `<ul class="wu-todo">${todo.join('')}</ul>` : '<p class="wu-dim">Nothing to do right now.</p>'}</section>
        <section class="wu-box"><h3>Overview</h3><div class="wu-ov">
          <div><h4>Computers status</h4><dl><dt>Computers with errors</dt><dd>0</dd><dt>Computers needing updates</dt><dd>${needing.length}</dd><dt>Computers installed/not applicable</dt><dd>${cs.length - needing.length}</dd><dt>Computers not reporting (7+ days)</dt><dd>${stale.length}</dd></dl></div>
          <div><h4>Updates status</h4><dl><dt>Updates with errors</dt><dd>0</dd><dt>Updates needed by computers</dt><dd>${us.filter(u => WS().summary(w, u).need > 0).length}</dd><dt>Approved</dt><dd>${us.filter(u => Object.keys(u.approvals).length).length}</dd><dt>Not approved</dt><dd>${us.filter(u => !Object.keys(u.approvals).length).length}</dd></dl></div>
          <div><h4>Synchronization status</h4><dl><dt>Last synchronization</dt><dd>${esc(WS().fmtDate(last.t))}</dd><dt>Result</dt><dd>${esc(last.result)}</dd><dt>Schedule</dt><dd>Daily, 2:00 AM</dd></dl></div>
          <div><h4>Server</h4><dl><dt>Version</dt><dd>10.0.26100</dd><dt>Port</dt><dd>8530 (HTTP)</dd><dt>Groups</dt><dd>${esc(WS().GROUPS.join(', '))}</dd></dl></div></div></section>
        <p class="wu-dim small">Microsoft has deprecated WSUS (announced in 2024): it still works and still gets fixes, but new features go to cloud tools like Windows Autopatch and Intune.</p></div>`;
    }
    function downHTML() { return head(I.srv, 'Downstream Servers') + '<div class="wu-scroll"><p class="wu-empty">There are no downstream servers. (Big companies chain WSUS servers together. Mochi Co. has just one.)</p></div>'; }

    function updatesHTML(w) {
      const list = updList(w), name = UPD_NODES[S.node][0];
      const sel = new Set(S.sel), allOn = list.length && list.every(u => sel.has(u.id));
      const rows = list.map(u => {
        const s = WS().summary(w, u);
        return `<tr class="${sel.has(u.id) ? 'on' : ''}${u.declined ? ' dim' : ''}" data-u="${esc(u.id)}"><td class="wu-ck"><input type="checkbox" data-ck="${esc(u.id)}" aria-label="Select ${esc(u.title)}"${sel.has(u.id) ? ' checked' : ''}></td>
          <td class="wu-tt" title="${esc(u.title)}">${upIcon(u)}<span>${esc(u.title)}</span></td><td>${esc(u.cls)}</td><td>${pctBar(s.pct)}</td><td>${apprCell(u)}</td></tr>`;
      }).join('');
      const opts = (arr, v) => arr.map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('');
      const cur = S.cur && WS().upd(w, S.cur);
      return head(I.upd, name, `${list.length} update${list.length === 1 ? '' : 's'} shown, ${WS().updates(w).length} total`) +
        `<div class="wu-fbar"><label>Approval: <select data-f="appr">${opts(APPR, S.appr)}</select></label><label>Status: <select data-f="stat">${opts(STAT, S.stat)}</select></label><button class="wu-btn" data-act="refresh">${I.refresh}Refresh</button></div>
        <div class="wu-split"><div class="wu-tblwrap"><table class="wu-tbl"><thead><tr><th class="wu-ck"><input type="checkbox" data-ckall="1" aria-label="Select all"${allOn ? ' checked' : ''}></th><th>Title</th><th style="width:130px">Classification</th><th style="width:150px">Installed/Not Applicable Percentage</th><th style="width:190px">Approval</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="5" class="wu-empty">There are no updates in this view.${S.node === 'upd:crit' ? ' (Critical Updates are non-security bug fixes. Security fixes are in Security Updates.)' : S.appr !== 'anyx' || S.stat !== 'any' ? ' Try Approval: Any Except Declined and Status: Any.' : ''}</td></tr>`}</tbody></table></div>
          <div class="wu-det">${cur ? updDetail(w, cur) : `<p class="wu-dim">${S.sel.length > 1 ? `${S.sel.length} updates selected. Click Approve... or Decline in the Actions pane.` : 'Select an update to see its details.'}</p>`}</div></div>`;
    }
    function updDetail(w, u) {
      const s = WS().summary(w, u), WSU = WS();
      const groups = [WSU.ALL].concat(WSU.GROUPS).map(g => `<tr><td>${esc(g)}</td><td>${esc(WSU.approvalText(u, g))}</td><td>${g === WSU.ALL ? '' : WSU.effective(u, g) === 'install' ? 'gets it' : WSU.effective(u, g) === 'remove' ? 'removes it' : ''}</td></tr>`).join('');
      const kv = [['Release date', WSU.fmtDay(u.released)], ['Arrived in WSUS', WSU.fmtDate(u.synced)], ['Classification', u.cls], ['MSRC severity', u.sev || 'Unspecified'],
        ['KB article', u.kb ? 'KB' + u.kb + (REAL_KB.includes(u.kb) ? '' : ' (made up for this game)') : 'None'], ['CVE', u.cves.length ? u.cves.join(', ') + ' (made up for this game)' : 'None'],
        ['Exploited', u.exploited ? 'Yes. Listed in CISA\'s Known Exploited Vulnerabilities (KEV) catalog.' : 'No'], ['Restart behavior', u.restart === 'Never' ? 'Never restarts' : 'Can request restart'],
        ['Removable with WSUS', u.removable ? 'Yes' : 'No'], ['Applies to', u.only ? u.only.join(', ') + ' only' : 'Every Windows 11 PC']];
      return `<h3>${esc(u.title)}</h3>
        <div class="wu-dcols"><div><h4>Status</h4><dl class="wu-dl"><dt>Computers with errors</dt><dd>0</dd><dt>Computers needing this update</dt><dd>${s.need}${s.pending ? ` (${s.pending} waiting for a restart)` : ''}</dd><dt>Computers installed/not applicable</dt><dd>${s.ok}</dd><dt>Computers with no status</dt><dd>${s.nostatus}</dd></dl>
          <h4>Approvals</h4><table class="wu-mini"><tbody>${u.declined ? '<tr><td colspan="3"><b>Declined.</b> WSUS won\'t offer it to any computer. (PCs that already have it keep it.)</td></tr>' : groups}</tbody></table></div>
          <div><h4>Details</h4><dl class="wu-dl">${kv.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl><h4>Description</h4><p>${esc(u.desc)}</p></div></div>`;
    }

    function computersHTML(w) {
      const g = groupOfNode(S.node), list = compList(w), cur = S.comp && WS().client(w, S.comp);
      const rows = list.map(c => {
        const s = WS().compSummary(w, c);
        return `<tr class="${S.comp === c.name ? 'on' : ''}" data-c="${esc(c.name)}"><td class="wu-tt">${s.stale ? I.warn : s.approvedNeeded ? I.na : I.ok}<span>${esc(WS().fqdn(c.name))}</span></td><td>${esc(WS().ipOf(c.name))}</td><td>Windows 11 Pro</td><td>${pctBar(s.pct)}</td><td class="${s.stale ? 'wu-bad' : ''}">${esc(WS().fmtDate(c.last))}</td></tr>`;
      }).join('');
      const opts = CSTAT.map(([k, l]) => `<option value="${k}"${k === S.cstat ? ' selected' : ''}>${esc(l)}</option>`).join('');
      return head(I.grp, g, `${list.length} computer${list.length === 1 ? '' : 's'}`) +
        `<div class="wu-fbar"><label>Status: <select data-f="cstat">${opts}</select></label><button class="wu-btn" data-act="refresh">${I.refresh}Refresh</button></div>
        <div class="wu-split"><div class="wu-tblwrap"><table class="wu-tbl"><thead><tr><th>Name</th><th style="width:96px">IP Address</th><th style="width:120px">Operating System</th><th style="width:150px">Installed/Not Applicable Percentage</th><th style="width:150px">Last Status Report</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="5" class="wu-empty">${g === WS().UNASSIGNED ? 'No computers. Every computer at Mochi Co. is in a group.' : 'No computers match this view.'}</td></tr>`}</tbody></table></div>
          <div class="wu-det">${cur ? compDetail(w, cur) : '<p class="wu-dim">Select a computer to see its updates.</p>'}</div></div>`;
    }
    function compDetail(w, c) {
      const s = WS().compSummary(w, c), WSU = WS();
      const list = WSU.updates(w).filter(u => !u.declined && u.month !== 'prev' && u.id !== 'def');
      const rows = list.map(u => { const st = WSU.status(w, u, c), ap = WSU.effective(u, c.group); return `<tr><td>${esc(kbText(u) || 'Driver')}</td><td class="wu-tt" title="${esc(u.title)}"><span>${esc(u.title)}</span></td><td>${esc(WSU.STATUS_NAME[st])}</td><td>${ap === 'install' ? 'Approved' : ap === 'remove' ? 'Removal' : 'Not approved'}</td></tr>`; }).join('');
      const pc = w.pcs && w.pcs[c.name];
      return `<h3>${esc(WSU.fqdn(c.name))}</h3>
        <div class="wu-dcols"><div><dl class="wu-dl"><dt>Group</dt><dd>${esc(c.group)}</dd><dt>IP address</dt><dd>${esc(WSU.ipOf(c.name))}</dd><dt>Last status report</dt><dd class="${s.stale ? 'wu-bad' : ''}">${esc(WSU.fmtDate(c.last))} (${esc(WSU.agoText(c.last))})</dd>
          <dt>Approved updates installed</dt><dd>${s.approved - s.approvedNeeded} of ${s.approved}</dd><dt>Waiting for a restart</dt><dd>${Object.keys(c.pending).length}</dd>${pc ? `<dt>Windows Update service</dt><dd>${esc((SEC.svcBy(pc, 'wuauserv') || {}).start || '')}</dd>` : ''}</dl>
          ${s.stale ? '<p class="wu-warnp">This computer has not reported to WSUS for more than 7 days, so it isn\'t getting updates. Check it.</p>' : ''}</div>
          <div><h4>This month's updates</h4><table class="wu-mini"><thead><tr><th>KB</th><th>Title</th><th>Status</th><th>Approval</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    }
    function syncHTML(w) {
      const x = WS().ensure(w).wsus;
      return head(I.sync, 'Synchronizations', 'WSUS gets new updates from Microsoft Update every night at 2:00 AM') + `<div class="wu-scroll"><table class="wu-tbl"><thead><tr><th>Started</th><th>Finished</th><th>Type</th><th>Result</th><th>New Updates</th><th>Revised Updates</th><th>Expired Updates</th></tr></thead>
        <tbody>${x.syncs.map(s => `<tr><td>${esc(WS().fmtDate(s.t))}</td><td>${esc(WS().fmtDate(s.t + 4 * 60000))}</td><td>${esc(s.type)}</td><td>${I.ok} ${esc(s.result)}</td><td>${s.n}</td><td>0</td><td>0</td></tr>`).join('')}</tbody></table></div>`;
    }
    function reportsHTML(w) {
      const WSU = WS(), us = WSU.updates(w).filter(u => u.month !== 'prev' && u.id !== 'def' && !u.declined);
      const rows = us.map(u => { const s = WSU.summary(w, u), nr = WSU.clients(w).filter(c => WSU.applies(u, c) && !c.installed[u.id] && !WSU.reporting(w, c.name)).length;
        return `<tr><td class="wu-tt" title="${esc(u.title)}"><span>${esc(kbText(u) || 'Driver')} ${esc(u.preview ? '(preview)' : u.month === 'oob' ? '(out-of-band)' : '')}</span></td><td>${apprCell(u)}</td><td>${s.installed}</td><td>${s.na}</td><td>${s.needed}</td><td>${s.pending}</td><td>${nr}</td><td>${pctBar(s.pct)}</td></tr>`; }).join('');
      const stale = WSU.clients(w).filter(c => WSU.compSummary(w, c).stale);
      const grp = WSU.GROUPS.map(g => { const cs = WSU.membersOf(w, g), ok = cs.filter(c => WSU.compSummary(w, c).approvedNeeded === 0).length; return `<tr><td>${esc(g)}</td><td>${cs.length}</td><td>${ok}</td><td>${pctBar(cs.length ? Math.floor(ok * 100 / cs.length) : 100)}</td></tr>`; }).join('');
      return head(I.rep, 'Reports', 'Update Status Summary') + `<div class="wu-scroll">
        <h3 class="wu-h3">Update status (this month)</h3><table class="wu-tbl wu-rep"><thead><tr><th>Update</th><th>Approval</th><th>Installed</th><th>Not applicable</th><th>Needed</th><th>Waiting for restart</th><th>Not reporting</th><th>Installed/Not Applicable</th></tr></thead><tbody>${rows}</tbody></table>
        <h3 class="wu-h3">Computer groups: all approved updates installed</h3><table class="wu-tbl wu-rep"><thead><tr><th>Group</th><th>Computers</th><th>Up to date</th><th>Compliance</th></tr></thead><tbody>${grp}</tbody></table>
        <h3 class="wu-h3">Computers that have not reported in 7 days</h3>${stale.length ? `<ul class="wu-ul">${stale.map(c => `<li>${I.warn}<b>${esc(c.name)}</b> (${esc(c.group)}): last report ${esc(WSU.fmtDate(c.last))}</li>`).join('')}</ul>` : '<p class="wu-dim">None. Every computer is reporting.</p>'}</div>`;
    }
    const OPTS = [['source', 'Update Source and Proxy Server', 'DC01 synchronizes from Microsoft Update.'], ['products', 'Products and Classifications', 'Windows 11, .NET Framework, Microsoft Defender Antivirus. Classifications: Critical Updates, Security Updates, Definition Updates, Update Rollups, Updates, Drivers.'],
      ['files', 'Update Files and Languages', 'Store update files locally on DC01. English only.'], ['schedule', 'Synchronization Schedule', 'Synchronize automatically, every day at 2:00 AM.'], ['approvals', 'Automatic Approvals', 'Rules that approve some updates for you.'],
      ['computers', 'Computers', 'Use the Update Services console to put computers in groups.'], ['cleanup', 'Server Cleanup Wizard', 'Removes old, superseded and declined updates to save disk space.'], ['email', 'E-Mail Notifications', 'Off.']];
    function optionsHTML() {
      const o = OPTS.find(x => x[0] === S.opt) || OPTS[4];
      const detail = o[0] === 'approvals' ? `<h3>Automatic Approvals</h3><p>Rules approve updates as soon as they arrive. Be careful: an auto-approved update skips the pilot.</p>
        <table class="wu-tbl wu-rep"><thead><tr><th>Rule</th><th>On</th><th>What it does</th></tr></thead><tbody>
          <tr><td>Defender definition updates</td><td>${I.ok} Yes</td><td>Definition Updates go to All Computers right away. They come out several times a day and only teach Defender about new malware.</td></tr>
          <tr><td>Default Automatic Approval Rule</td><td>No</td><td>Would approve every Critical and Security update for All Computers. Mochi Co. keeps it off: updates go to Pilot first.</td></tr></tbody></table>` : `<h3>${esc(o[1])}</h3><p>${esc(o[2])}</p><p class="wu-dim">Nothing to change here for Mochi Co.</p>`;
      return head(I.opt, 'Options') + `<div class="wu-scroll wu-optw"><ul class="wu-opts">${OPTS.map(x => `<li><button class="wu-lk${x[0] === o[0] ? ' on' : ''}" data-opt="${x[0]}">${esc(x[1])}</button><span class="wu-dim">${esc(x[2])}</span></li>`).join('')}</ul><div class="wu-box">${detail}</div></div>`;
    }

    function actionsHTML(w) {
      const a = (k, l, dis) => `<button class="wu-ab" data-act="${k}"${dis ? ' disabled' : ''}>${esc(l)}</button>`;
      let h = '<h3 class="wu-ah">Actions</h3>';
      if (isUpd(S.node)) {
        h += `<h4 class="wu-as">${esc(UPD_NODES[S.node][0])}</h4>` + a('refresh', 'Refresh') + a('help', 'Help');
        const n = S.sel.length, one = n === 1 ? WS().upd(w, S.sel[0]) : null;
        if (n) h += `<h4 class="wu-as">${n === 1 ? esc(one ? (kbText(one) || 'Driver') : '') : `${n} updates selected`}</h4>` + a('approve', 'Approve...') + a('decline', 'Decline', S.sel.every(id => (WS().upd(w, id) || {}).declined)) + (n === 1 ? a('report', 'Status Report') : '');
      } else if (isComp(S.node)) {
        h += `<h4 class="wu-as">${esc(groupOfNode(S.node))}</h4>` + a('refresh', 'Refresh') + a('help', 'Help');
        if (S.comp) h += `<h4 class="wu-as">${esc(S.comp)}</h4>` + a('creport', 'Status Report');
      } else if (S.node === 'sync') h += '<h4 class="wu-as">Synchronizations</h4>' + a('sync', 'Synchronize Now') + a('refresh', 'Refresh');
      else h += `<h4 class="wu-as">${esc(S.node === 'reports' ? 'Reports' : S.node === 'options' ? 'Options' : 'DC01')}</h4>` + a('sync', 'Synchronize Now') + a('refresh', 'Refresh') + a('help', 'Help');
      return h;
    }

    // ---------------- context menu ----------------
    function cmRender() {
      if (!S.menu) { cm.hidden = true; cm.innerHTML = ''; return; }
      cm.hidden = false;
      cm.style.left = S.menu.x + 'px'; cm.style.top = S.menu.y + 'px';
      cm.innerHTML = [['approve', 'Approve...'], ['decline', 'Decline'], ['report', 'Status Report']].map(([k, l]) => `<button class="wu-cmi" data-act="${k}">${l}</button>`).join('');
    }

    // ---------------- dialogs ----------------
    function startApprove(w) {
      const ids = S.sel.slice(); if (!ids.length) return;
      const first = WS().upd(w, ids[0]), rows = {};
      for (const g of WS().groupNames()) {
        const a = first.approvals[g];
        rows[g] = { action: a ? a.action : 'none', dl: a && a.deadline != null ? 'keep' : 'none', keep: a && a.deadline != null ? a.deadline : null };
      }
      S.dlg = { kind: 'approve', ids, rows, init: JSON.parse(JSON.stringify(rows)), canRemove: ids.every(id => (WS().upd(w, id) || {}).removable) };
      S.menu = null; render();
    }
    function dlgRender(w) {
      const d = S.dlg;
      if (!d) { modal.hidden = true; modal.innerHTML = ''; return; }
      modal.hidden = false;
      if (d.kind === 'approve') {
        const WSU = WS();
        const rowHTML = g => {
          const r = d.rows[g], depth = g === WSU.ALL ? 0 : 1;
          const aopts = [['none', 'Not approved'], ['install', 'Approved for Install'], ['remove', 'Approved for Removal']].map(([k, l]) => `<option value="${k}"${r.action === k ? ' selected' : ''}${k === 'remove' && !d.canRemove ? ' disabled' : ''}>${l}${k === 'remove' && !d.canRemove ? ' (not removable)' : ''}</option>`).join('');
          const dopts = (r.keep != null ? [['keep', WSU.fmtDate(r.keep)]] : []).concat(WSU.DEADLINES.map(x => [x[0], x[1]])).map(([k, l]) => `<option value="${k}"${r.dl === k ? ' selected' : ''}>${esc(l)}</option>`).join('');
          return `<tr><td style="padding-left:${6 + depth * 18}px">${I.grp} ${esc(g)}</td><td><select data-dg="${esc(g)}" data-dk="a" aria-label="Approval for ${esc(g)}">${aopts}</select></td><td><select data-dg="${esc(g)}" data-dk="d" aria-label="Deadline for ${esc(g)}"${r.action === 'install' ? '' : ' disabled'}>${dopts}</select></td></tr>`;
        };
        const ups = d.ids.map(id => WSU.upd(w, id)).filter(Boolean);
        modal.innerHTML = `<div class="wu-dlg wu-dlgw" role="dialog" aria-label="Approve Updates"><header><b>Approve Updates</b><button class="wu-xb" data-dx="1" aria-label="Close">&#x2715;</button></header>
          <div class="wu-dlgb"><p>For each computer group, choose an approval. Installs can have a deadline: after it, Windows installs the update and restarts on its own.</p>
          <p class="wu-dim small">${ups.length === 1 ? esc(ups[0].title) : `${ups.length} updates: ${esc(ups.map(u => kbText(u) || 'Driver').join(', '))}`}</p>
          <table class="wu-atbl"><thead><tr><th>Computer Groups</th><th>Approval</th><th>Deadline</th></tr></thead><tbody>${[WSU.ALL, WSU.UNASSIGNED].concat(WSU.GROUPS).map(rowHTML).join('')}</tbody></table>
          <p class="wu-dim small">A computer gets what its own group <b>and</b> All Computers approve. If one says Install, it installs.</p></div>
          <div class="wu-btns"><button class="wu-btn wu-pri" data-dok="1">OK</button><button class="wu-btn" data-dx="1">Cancel</button></div></div>`;
      } else if (d.kind === 'decline') {
        modal.innerHTML = `<div class="wu-dlg" role="dialog" aria-label="Decline Update"><header><b>Decline Update</b><button class="wu-xb" data-dx="1" aria-label="Close">&#x2715;</button></header>
          <div class="wu-dlgb wu-erow">${I.warn}<div><p>Are you sure you want to decline ${d.ids.length === 1 ? 'the selected update' : `the ${d.ids.length} selected updates`}?</p><p class="wu-dim">Declined updates are not offered to any computer, and they are hidden from the default views. Declining does <b>not</b> uninstall them from computers that already have them.</p></div></div>
          <div class="wu-btns"><button class="wu-btn wu-pri" data-dyes="1">Yes</button><button class="wu-btn" data-dx="1">No</button></div></div>`;
      } else if (d.kind === 'result') {
        modal.innerHTML = `<div class="wu-dlg" role="dialog" aria-label="${esc(d.title)}"><header><b>${esc(d.title)}</b><button class="wu-xb" data-dx="1" aria-label="Close">&#x2715;</button></header>
          <div class="wu-dlgb"><p><b>${esc(d.head)}</b></p><ul class="wu-ul">${d.lines.map(l => `<li>${I.ok}${esc(l)}</li>`).join('')}</ul>${d.foot ? `<p class="wu-dim">${esc(d.foot)}</p>` : ''}</div>
          <div class="wu-btns"><button class="wu-btn wu-pri" data-dx="1">Close</button></div></div>`;
      }
    }
    function applyApprove() {
      const w = W(), d = S.dlg, WSU = WS(); if (!w || !d) return;
      const lines = [];
      for (const id of d.ids) {
        const u = WSU.upd(w, id); if (!u) continue;
        for (const g of WSU.groupNames()) {
          // Only the rows you changed are applied (to every selected update).
          const r = d.rows[g], i0 = d.init[g];
          if (r.action === i0.action && r.dl === i0.dl) continue;
          const action = r.action === 'none' ? null : r.action;
          const dl = action === 'install' ? (r.dl === 'keep' ? r.keep : WSU.deadlineAt(r.dl)) : null;
          const res = WSU.approve(w, u, g, action, dl, 'gui');
          if (res.ok && !res.same) lines.push(`${kbText(u) || 'Driver'}: ${g}: ${action ? WSU.ACTION_NAME[action] : 'Not approved'}${dl != null ? `, deadline ${WSU.fmtDate(dl)}` : ''}`);
        }
      }
      S.dlg = lines.length ? { kind: 'result', title: 'Approval Progress', head: `The approval process completed: ${lines.length} change${lines.length === 1 ? '' : 's'}.`, lines, foot: 'Computers pick up approvals when they next check in. Refresh to see their status.' } : null;
      changed(); render();
    }
    function applyDecline() {
      const w = W(), d = S.dlg; if (!w || !d) return;
      const done = d.ids.map(id => WS().upd(w, id)).filter(u => u && WS().decline(w, u, 'gui'));
      S.dlg = null; S.sel = []; S.cur = null;
      changed(); render();
      if (done.length) toast(`Declined ${done.length} update${done.length === 1 ? '' : 's'}.`);
    }

    // ---------------- events ----------------
    function selectUpd(id, add) {
      const w = W(); if (!w) return;
      if (add) { S.sel = S.sel.includes(id) ? S.sel.filter(x => x !== id) : S.sel.concat(id); S.cur = S.sel.length === 1 ? S.sel[0] : S.sel.includes(id) ? id : null; }
      else { S.sel = [id]; S.cur = id; }
      if (S.cur) { WS().lookReport(w, WS().upd(w, S.cur), 'gui'); changed(); }
    }
    function doAct(k) {
      const w = W(); if (!w) return;
      S.menu = null;
      if (k === 'refresh') { looked(); render(); toast('Refreshed. The computers checked in.'); return; }
      if (k === 'help') { if (ctx.help) ctx.help('wsus'); return; }
      if (k === 'approve') { startApprove(w); return; }
      if (k === 'decline') { if (S.sel.length) { S.dlg = { kind: 'decline', ids: S.sel.slice() }; render(); } return; }
      if (k === 'report') { const u = S.cur && WS().upd(w, S.cur); if (u) { WS().lookReport(w, u, 'gui'); changed(); render(); } return; }
      if (k === 'creport') { looked(); render(); return; }
      if (k === 'sync') { const s = WS().sync(w, 'gui'); changed(); render(); toast(`Synchronization ${s.result.toLowerCase()}: no new updates since this morning.`); return; }
    }
    root.addEventListener('click', e => {
      const t = e.target;
      if (!t || !t.closest) return;
      if (!t.closest('[data-cmw]') && S.menu && !t.closest('.wu-cmi')) { S.menu = null; cmRender(); }
      const dx = t.closest('[data-dx]'); if (dx) { S.dlg = null; render(); return; }
      if (t.closest('[data-dok]')) { applyApprove(); return; }
      if (t.closest('[data-dyes]')) { applyDecline(); return; }
      if (S.dlg) return;
      const nd = t.closest('[data-node]');
      if (nd) { const ap = nd.dataset.appr; if (ap) S.appr = ap; const n = nd.dataset.node; go({ top: 'home', upds: 'upd:all', comps: 'comp:all' }[n] || n); return; }
      const tb = t.closest('[data-tb]');
      if (tb && !tb.disabled) {
        const k = tb.dataset.tb;
        if (k === 'back' && S.hist.length) { S.fwd.push(S.node); go(S.hist.pop(), true); }
        else if (k === 'fwd' && S.fwd.length) { S.hist.push(S.node); go(S.fwd.pop(), true); }
        else if (k === 'refresh') doAct('refresh');
        else if (k === 'help') doAct('help');
        return;
      }
      const mb = t.closest('[data-menu]'); if (mb) { if (mb.dataset.menu === 'Help') doAct('help'); else if (mb.dataset.menu === 'Action' && isUpd(S.node) && S.sel.length) doAct('approve'); else toast('Use the Actions pane on the right, or right-click an update.'); return; }
      const ac = t.closest('[data-act]'); if (ac && !ac.disabled) { doAct(ac.dataset.act); return; }
      const op = t.closest('[data-opt]'); if (op) { S.opt = op.dataset.opt; render(); return; }
      if (t.closest('[data-ckall]')) { const w = W(), list = updList(w); S.sel = S.sel.length === list.length && list.length ? [] : list.map(u => u.id); S.cur = S.sel.length === 1 ? S.sel[0] : null; render(); return; }
      const ck = t.closest('[data-ck]'); if (ck) { selectUpd(ck.dataset.ck, true); render(); return; }
      const ur = t.closest('[data-u]'); if (ur) { selectUpd(ur.dataset.u, !!(e.ctrlKey || e.metaKey)); render(); return; }
      const cr = t.closest('[data-c]'); if (cr) { S.comp = cr.dataset.c; render(); return; }
    });
    root.addEventListener('contextmenu', e => {
      const t = e.target; if (!t || !t.closest) return;
      const ur = t.closest('[data-u]'); if (!ur || S.dlg) return;
      e.preventDefault();
      const id = ur.dataset.u;
      if (!S.sel.includes(id)) selectUpd(id, false);
      let x = 40, y = 60;
      try { const r = root.getBoundingClientRect(); x = e.clientX - r.left; y = e.clientY - r.top; } catch (er) { }
      S.menu = { x, y }; render();
    });
    root.addEventListener('change', e => {
      const t = e.target; if (!t || !t.dataset) return;
      if (t.dataset.f) { S[t.dataset.f] = t.value; S.sel = []; S.cur = null; render(); return; }
      if (t.dataset.dg && S.dlg && S.dlg.kind === 'approve') {
        const r = S.dlg.rows[t.dataset.dg]; if (!r) return;
        if (t.dataset.dk === 'a') { r.action = t.value; if (r.action !== 'install') r.dl = r.keep != null ? 'keep' : 'none'; }
        else r.dl = t.value;
        render();
      }
    });
    root.addEventListener('keydown', e => {
      if (e.key === 'F5') { e.preventDefault(); doAct('refresh'); }
      else if (e.key === 'Escape') { if (S.menu) { S.menu = null; cmRender(); } else if (S.dlg) { S.dlg = null; render(); } }
      else if (e.key === 'Enter' && S.dlg && S.dlg.kind === 'approve' && !(e.target && e.target.tagName === 'SELECT')) { e.preventDefault(); applyApprove(); }
    });

    render();
    return {
      render,
      closeDialogs() { S.dlg = null; S.menu = null; render(); },
      onOpen(arg) {
        const a = lc(arg || '').trim(), w = W();
        if (!a) { if (isOn() && S.node === 'home') looked(); render(); return; }
        if (a === 'updates' || a === 'all') go('upd:all');
        else if (a === 'security') go('upd:sec');
        else if (a === 'computers') go('comp:all');
        else if (a === 'reports' || a === 'sync' || a === 'options' || a === 'home') go(a);
        else if (WS().groupBy(a)) go(a === lc(WS().ALL) ? 'comp:all' : a === lc(WS().UNASSIGNED) ? 'comp:unassigned' : 'comp:' + WS().groupBy(a));
        else if (w && WS().upd(w, a)) { S.appr = 'anyx'; S.stat = 'any'; go('upd:all'); selectUpd(WS().upd(w, a).id, false); render(); }
        else render();
        try { root.focus({ preventScroll: true }); } catch (e) { }
      },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.wsus = {
    title: 'Update Services', short: 'WSUS', icon: ICON, size: [0.92, 0.88], kind: 'System',
    keywords: ['wsus', 'update services', 'windows server update services', 'updates', 'patch', 'patching', 'patch tuesday', 'approve', 'kb', 'hotfix', 'out-of-band', 'compliance'],
    desktop: true, hidden: false, mount,
  };
})();
