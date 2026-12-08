// backup.js (apps): Windows Server Backup (wbadmin.msc) on DC01, and Shared Folders (fsmgmt.msc) connected to NAS01. Chapter 15.
// Look like the real MMC snap-ins: Local Backup with Messages / Status / Actions, the Backup Schedule, Backup Once and Recover wizards,
// and a share list with Properties > Share Permissions. Every change goes through window.BACKUP (js/backup.js).
// Looking stamps: opening or refreshing Windows Server Backup and message details read 'backup:messages'; opening Share Permissions reads 'nas:share:backups'.
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lc = s => String(s == null ? '' : s).trim().toLowerCase();
  const X = () => window.BACKUP;
  const p2 = n => String(n).padStart(2, '0');
  const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const tm = t => { const d = new Date(t), h = d.getHours(); return `${h % 12 || 12}:${p2(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`; };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const ICON_WSB = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect x="6" y="9" width="36" height="30" rx="5" fill="#e9eef6" stroke="#53627a" stroke-width="2"/><rect x="6" y="29" width="36" height="10" rx="3" fill="#c7d3e6" stroke="#53627a" stroke-width="2"/>
    <circle cx="12" cy="34" r="1.6" fill="#53627a"/><circle cx="17" cy="34" r="1.6" fill="#53627a"/><circle cx="36" cy="34" r="2.2" fill="#2f9e44"/><path d="M24 12.5v11.5" stroke="#1f6fd1" stroke-width="3.6" stroke-linecap="round"/><path d="M18.5 19.5L24 25l5.5-5.5" fill="none" stroke="#1f6fd1" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const ICON_SF = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M5 13a3 3 0 013-3h10l4 4h18a3 3 0 013 3v16a3 3 0 01-3 3H8a3 3 0 01-3-3z" fill="#ffd36b" stroke="#a87a12" stroke-width="2"/><path d="M5 19h38" stroke="#a87a12" stroke-width="2"/>
    <path d="M24 36v6M13 44h22" stroke="#3a6fb5" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="27" r="5" fill="#fff" stroke="#3a6fb5" stroke-width="2"/><path d="M21.5 27h5M24 24.5v5" stroke="#3a6fb5" stroke-width="1.8" stroke-linecap="round"/></svg>`;
  const I = {
    ok: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#2f9e44"/><path d="M4.8 8.2l2.1 2.1 4.3-4.6" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    err: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#d13438"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/></svg>',
    warn: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5l7 12.5H1z" fill="#f2c200" stroke="#9a7a00" stroke-width=".8"/><path d="M8 6v4M8 12v.2" stroke="#3b3000" stroke-width="1.6" stroke-linecap="round"/></svg>',
    info: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#2f6fd6"/><path d="M8 7v4.5M8 4.6v.2" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/></svg>',
    disk: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="4" width="13" height="8" rx="1.5" fill="#dfe6f1" stroke="#53627a"/><circle cx="12" cy="8" r="1" fill="#2f9e44"/></svg>',
    folder: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 4.5a1 1 0 011-1h3.5l1.5 1.5h6a1 1 0 011 1v6.5a1 1 0 01-1 1h-11a1 1 0 01-1-1z" fill="#ffd36b" stroke="#a87a12" stroke-width=".9"/></svg>',
    share: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 4.5a1 1 0 011-1h3.5l1.5 1.5h6a1 1 0 011 1v5.5a1 1 0 01-1 1h-11a1 1 0 01-1-1z" fill="#ffd36b" stroke="#a87a12" stroke-width=".9"/><path d="M8 12v2.5M5 14.5h6" stroke="#3a6fb5" stroke-width="1.4" stroke-linecap="round"/></svg>',
    file: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 1.5h6l3 3v10h-9z" fill="#fff" stroke="#6b7280"/><path d="M9.5 1.5v3h3" fill="none" stroke="#6b7280"/></svg>',
    xls: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 1.5h6l3 3v10h-9z" fill="#fff" stroke="#1d6f42"/><rect x="5" y="7" width="6" height="5" fill="#1d6f42"/><path d="M6.3 8.2l3.4 2.6M9.7 8.2l-3.4 2.6" stroke="#fff" stroke-width="1"/></svg>',
    server: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="1.5" width="10" height="13" rx="1.2" fill="#dfe6f1" stroke="#53627a"/><path d="M5 4.5h6M5 7h6" stroke="#53627a"/><circle cx="10.5" cy="11.5" r="1" fill="#2f9e44"/></svg>',
    user: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5.2" r="3" fill="#7fa7d9" stroke="#2f5d94" stroke-width=".8"/><path d="M2.5 14.5c.5-3.4 2.8-5 5.5-5s5 1.6 5.5 5z" fill="#7fa7d9" stroke="#2f5d94" stroke-width=".8"/></svg>',
    group: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="5.5" cy="5.6" r="2.4" fill="#9cc0e8" stroke="#2f5d94" stroke-width=".8"/><circle cx="10.8" cy="5" r="2.4" fill="#7fa7d9" stroke="#2f5d94" stroke-width=".8"/><path d="M1 14c.4-2.8 2.2-4.1 4.5-4.1S9.6 11.2 10 14zM7 13.6c.4-2.9 2-4.3 3.8-4.3s3.7 1.3 4.2 4.3z" fill="#7fa7d9" stroke="#2f5d94" stroke-width=".8"/></svg>',
  };
  const TB = {
    back: '<svg viewBox="0 0 16 16"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fwd: '<svg viewBox="0 0 16 16"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    refresh: '<svg viewBox="0 0 16 16"><path d="M13 8a5 5 0 11-1.5-3.6M13 2.5v3h-3" fill="none" stroke="#2f7d32" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    props: '<svg viewBox="0 0 16 16"><rect x="2.5" y="2.5" width="11" height="11" rx="1.2" fill="#fff" stroke="#59606e"/><path d="M5 6h6M5 8.5h6M5 11h4" stroke="#59606e" stroke-linecap="round"/></svg>',
    help: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="#2f6fd6"/><path d="M6.4 6.4a1.7 1.7 0 113 1c-.6.5-1.4.7-1.4 1.7M8 11.4v.1" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/></svg>',
  };
  const radio = (on, attr, label, dis, sub) => `<label class="bk-rad${dis ? ' dis' : ''}" ${dis ? '' : attr}><i class="${on ? 'on' : ''}"></i><span>${label}${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  const check = (on, attr, label, dis, sub) => `<label class="bk-chk${dis ? ' dis' : ''}" ${dis ? '' : attr}><i class="${on ? 'on' : ''}"></i><span>${label}${sub ? `<small>${sub}</small>` : ''}</span></label>`;

  // ======================================================================
  // Windows Server Backup
  // ======================================================================
  function mountWSB(el, ctx) {
    const S = { node: 'local', sel: null, wiz: null, dlg: null, w: null, timer: null };
    el.innerHTML = `<div class="bk" tabindex="-1">
      <div class="bk-menu">${['File', 'Action', 'View', 'Help'].map(m => `<button data-menu="${m}">${m}</button>`).join('')}</div>
      <div class="bk-tb"><button data-tb="back" title="Back" disabled>${TB.back}</button><button data-tb="fwd" title="Forward" disabled>${TB.fwd}</button><i class="bk-sep"></i><button data-tb="refresh" title="Refresh">${TB.refresh}</button><button data-tb="help" title="Help">${TB.help}</button></div>
      <div class="bk-body"><aside class="bk-tree"></aside><section class="bk-main"></section><aside class="bk-act"></aside></div>
      <div class="bk-modal" hidden></div>
      <div class="bk-lock" hidden><div class="bk-lockcard">${ICON_WSB}<h2>Windows Server Backup</h2><p>Opens in <b>chapter 15</b> (Backup bakery).</p><p class="bk-dim">Backups are the safety net under everything: when ransomware, a broken disk or one wrong click hits, a good backup turns a disaster into a long afternoon.</p></div></div>
    </div>`;
    const root = el.querySelector('.bk'), tree = root.querySelector('.bk-tree'), main = root.querySelector('.bk-main'), act = root.querySelector('.bk-act'), modal = root.querySelector('.bk-modal');
    const W = () => { const w = ctx.world(); if (w) { if (window.SEC) window.SEC.ensure(w); X().ensure(w); } return w; };
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    const changed = () => { if (ctx.changed) ctx.changed(); };
    const looked = () => { const w = W(); if (w && isOn()) { X().readMessages(w, 'gui'); changed(); } };

    // ---------- the console ----------
    function render() {
      const on = isOn();
      root.querySelector('.bk-lock').hidden = on;
      root.querySelector('.bk-body').hidden = !on;
      if (!on) { closeAll(); return; }
      const w = W(); if (!w) return;
      if (S.w !== w) { S.w = w; S.sel = null; closeAll(); }
      tree.innerHTML = `<button class="bk-node${S.node === 'root' ? ' on' : ''}" data-tnode="root">${I.server}<span>Windows Server Backup (Local)</span></button>
        <button class="bk-node bk-sub${S.node === 'local' ? ' on' : ''}" data-tnode="local">${I.disk}<span>Local Backup</span></button>`;
      main.innerHTML = S.node === 'root' ? rootHTML(w) : localHTML(w);
      act.innerHTML = `<h3>Actions</h3><p class="bk-ah">${S.node === 'root' ? 'Windows Server Backup (Local)' : 'Local Backup'}</p>
        ${[['schedule', 'Backup Schedule...'], ['once', 'Backup Once...'], ['recover', 'Recover...'], ['perf', 'Configure Performance Settings...'], ['refresh', 'Refresh'], ['help', 'Help']].map(([k, l]) => `<button class="bk-al" data-act="${k}">${l}</button>`).join('')}`;
      if (S.wiz || S.dlg) renderModal();
    }
    function rootHTML() {
      return `<header class="bk-ph">${I.server}<b>Windows Server Backup (Local)</b></header><div class="bk-scroll"><p class="bk-intro">Windows Server Backup makes backups of this server and recovers files, volumes or the whole server from them.</p>
        <p><button class="bk-lk" data-tnode="local">Local Backup</button>: schedule backups, run one now, read the results and recover.</p></div>`;
    }
    function localHTML(w) {
      const B = X(), msgs = B.messages(w), last = B.lastJob(w), next = B.nextRun(w), vs = w.backup.versions.filter(v => B.isShare(v.target) || B.diskPresent(w, v.target)).sort((a, b) => a.t - b.t);
      const st = j => j ? (j.status === 'ok' ? `${I.ok}<span>Successful</span>` : `${I.err}<span>Failed</span>`) : '<span>-</span>';
      return `<header class="bk-ph">${I.disk}<b>Local Backup</b></header><div class="bk-scroll">
        <p class="bk-intro">You can perform a single backup or schedule a regular backup using this application.</p>
        ${last && last.status !== 'ok' ? `<div class="bk-banner">${I.err}<span>The last backup failed. Double-click the message to see why.</span></div>` : ''}
        <section class="bk-sec"><h3>Messages (Activity from last week, double click on the message to see details)</h3>
          <div class="bk-tblwrap"><table class="bk-tbl"><thead><tr><th style="width:160px">Time</th><th style="width:140px">Message</th><th>Description</th></tr></thead><tbody>
          ${msgs.length ? msgs.map(j => `<tr data-msg="${esc(j.id)}" class="${S.sel === j.id ? 'on' : ''}"><td>${j.status === 'ok' ? I.ok : I.err}<span>${esc(X().when(j.t))}</span></td><td>${esc(B.jobTitle(j))}${j.kind === 'once' ? ' (Once)' : ''}</td><td>${esc(B.jobDesc(j))}</td></tr>`).join('') : '<tr class="bk-none"><td colspan="3">There are no messages from the last week.</td></tr>'}
          </tbody></table></div></section>
        <section class="bk-sec"><h3>Status</h3><div class="bk-stat">
          <div class="bk-card"><h4>Last Backup</h4><dl><dt>Status:</dt><dd>${st(last)}</dd><dt>Time:</dt><dd>${last ? esc(B.when(last.t)) : '-'}</dd></dl>${last ? '<button class="bk-lk" data-view="last">View details</button>' : ''}</div>
          <div class="bk-card"><h4>Next Backup</h4><dl><dt>Status:</dt><dd>${next ? `${I.info}<span>Scheduled</span>` : `${I.warn}<span>Not scheduled</span>`}</dd><dt>Time:</dt><dd>${next ? esc(B.when(next)) : '-'}</dd></dl><button class="bk-lk" data-view="next">View details</button></div>
          <div class="bk-card"><h4>All Backups</h4><dl><dt>Total backups:</dt><dd>${vs.length} ${vs.length === 1 ? 'copy' : 'copies'}</dd><dt>Latest copy:</dt><dd>${vs.length ? esc(B.when(vs[vs.length - 1].t)) : '-'}</dd><dt>Oldest copy:</dt><dd>${vs.length ? esc(B.when(vs[0].t)) : '-'}</dd></dl><button class="bk-lk" data-view="all">View details</button></div>
        </div></section></div>`;
    }

    // ---------- dialogs ----------
    function closeAll() { S.wiz = null; S.dlg = null; if (S.timer) { clearTimeout(S.timer); S.timer = null; } modal.hidden = true; modal.innerHTML = ''; }
    function dlgBox(title, body, btns, cls) {
      return `<div class="bk-dlg ${cls || ''}" role="dialog" aria-label="${esc(title)}"><header>${esc(title)}<button class="bk-xb" data-dlg="close" aria-label="Close">✕</button></header><div class="bk-dlgb">${body}</div>
        <div class="bk-btns">${btns || '<button class="bk-btn bk-pri" data-dlg="close">OK</button>'}</div></div>`;
    }
    function jobItems(j) { return (j.items || []).map(k => X().itemName(k)); }
    function dlgHTML(w) {
      const B = X(), d = S.dlg;
      if (d.kind === 'msg' || d.kind === 'last') {
        const j = d.kind === 'last' ? B.lastJob(w) : w.backup.jobs.find(x => x.id === d.id); if (!j) return '';
        const rec = j.rec ? (w.backup.recovers || []).find(r => r.id === j.rec) : null;
        const head = j.status === 'ok' ? `<div class="bk-res ok">${I.ok}<b>${esc(B.jobTitle(j))} ${j.kind.startsWith('recover') ? 'completed' : 'successful'}</b></div>` : `<div class="bk-res bad">${I.err}<b>Backup failed</b></div>`;
        const body = `${head}<dl class="bk-kv"><dt>Time:</dt><dd>${esc(B.when(j.t))}</dd><dt>Type:</dt><dd>${j.kind === 'sched' ? 'Scheduled backup' : j.kind === 'once' ? 'Backup once' : esc(B.jobTitle(j))}</dd><dt>Location:</dt><dd>${esc(B.tgtName(j.target))}</dd>
          ${j.status === 'ok' ? '' : `<dt>Error:</dt><dd class="bk-errtxt">${esc(j.msg)} (${esc(j.code)})</dd>`}</dl>
          ${rec && rec.kind === 'file' ? `<table class="bk-tbl bk-mini"><thead><tr><th>Item</th><th>Destination</th><th>Status</th></tr></thead><tbody>${rec.results.map(r => `<tr><td>${esc(r.src)}</td><td>${esc(r.dst)}</td><td>${r.result === 'skipped' ? 'Skipped' : 'Completed'}</td></tr>`).join('')}</tbody></table>` : ''}
          ${!j.kind.startsWith('recover') ? `<table class="bk-tbl bk-mini"><thead><tr><th>Item</th><th>Status</th></tr></thead><tbody>${jobItems(j).map(n => `<tr><td>${esc(n)}</td><td>${j.status === 'ok' ? 'Completed' : 'Failed'}</td></tr>`).join('')}</tbody></table>` : ''}
          ${j.status !== 'ok' && j.code === B.ERR.space.code ? `<p class="bk-tip">${I.info}<span>The backup disk is out of room. Check how full it is under All Backups > View details.</span></p>` : ''}`;
        return dlgBox(`Details - ${B.jobTitle(j)}`, body, null, 'bk-wide');
      }
      if (d.kind === 'next') {
        const p = w.backup.policy, on = p && p.on;
        return dlgBox('Details - Next Backup', on ? `<dl class="bk-kv"><dt>Time:</dt><dd>${esc(B.when(B.nextRun(w)))} (every day at ${esc(tm(new Date().setHours(...p.time.split(':').map(Number), 0, 0)))})</dd><dt>Backup items:</dt><dd>${p.items.map(B.itemName).map(esc).join(', ')}</dd><dt>Destination:</dt><dd>${esc(B.tgtName(p.target))} (${p.dest === 'volume' ? 'a volume' : 'a dedicated disk'})</dd></dl>`
          : `<p>${I.warn} No backup is scheduled. Use <b>Backup Schedule...</b> to set one up.</p>`);
      }
      if (d.kind === 'all') {
        const ts = Object.keys(B.DISKS).filter(t => B.diskPresent(w, t));
        return dlgBox('Details - All Backups', `<p class="bk-lbl">Destination usage</p><table class="bk-tbl bk-mini"><thead><tr><th>Name</th><th>Capacity</th><th>Used space</th><th>Free space</th><th>Backups available</th></tr></thead><tbody>
          ${ts.map(t => { const fr = B.free(w, t), full = fr < 0.05 * B.DISKS[t].cap; return `<tr class="${full ? 'bk-full' : ''}"><td>${I.disk}<span>${esc(B.tgtName(t))}</span></td><td>${B.fmtGB(B.DISKS[t].cap)}</td><td>${B.fmtGB(B.used(w, t))}</td><td>${full ? I.warn : ''}<span>${B.fmtGB(fr)}</span></td><td>${B.versionsOn(w, t).length}</td></tr>`; }).join('')}</tbody></table>
          ${ts.map(t => { const u = B.used(w, t) / B.DISKS[t].cap; return `<div class="bk-usage"><span>${esc(B.tgtName(t))}</span><i><b style="width:${Math.min(100, u * 100).toFixed(1)}%" class="${u > 0.95 ? 'red' : ''}"></b></i><small>${(u * 100).toFixed(1)}% used</small></div>`; }).join('')}
          <p class="bk-tip">${I.info}<span>To delete old backups and free space, use <b>wbadmin delete backup</b> (for example <b>wbadmin delete backup -keepVersions:14</b>) in PowerShell or Command Prompt.</span></p>`, null, 'bk-wide');
      }
      if (d.kind === 'perf') {
        const v = d.v;
        return dlgBox('Optimize Backup Performance', `<p>Choose how Windows Server Backup copies volumes. Faster backups put more load on the disks while they run.</p>
          ${radio(v === 'normal', 'data-perf="normal"', 'Normal backup performance', false, 'Full backups each time. Least load on the server.')}
          ${radio(v === 'faster', 'data-perf="faster"', 'Faster backup performance', false, 'Only changed blocks are copied. Disks work harder during the day.')}
          ${radio(v === 'custom', 'data-perf="custom"', 'Custom', false, 'Choose per volume.')}`,
          '<button class="bk-btn bk-pri" data-dlg="perfok">OK</button><button class="bk-btn" data-dlg="close">Cancel</button>');
      }
      return '';
    }
    function renderModal() {
      const w = W(); if (!w) return;
      if (!S.wiz && !S.dlg) { modal.hidden = true; modal.innerHTML = ''; return; }
      modal.hidden = false;
      modal.innerHTML = S.dlg ? dlgHTML(w) : wizHTML(w);
    }
    function openDlg(d) { S.wiz = null; S.dlg = d; renderModal(); }

    // ---------- wizards ----------
    function startWiz(kind) {
      const w = W(); if (!w) return;
      const B = X(), p = w.backup.policy, on = !!(p && p.on);
      S.dlg = null;
      if (kind === 'once') S.wiz = { kind, step: 'opts', mode: on ? 'sched' : 'diff', cfg: 'full', items: B.FULL.slice(), dtype: 'local', target: null, path: '', inherit: 'no', err: '' };
      else if (kind === 'sched') {
        const items = on ? p.items.slice() : B.FULL.slice();
        S.wiz = { kind, step: 'start', act: 'modify', cfg: B.FULL.every(i => items.includes(i)) && items.length === B.FULL.length ? 'full' : 'custom', items, time: on ? p.time : '21:00', sdest: 'volume', target: on ? p.target : 'E:', err: '' };
      } else {
        const vs = recVersions(w), last = vs[vs.length - 1];
        const d = last ? new Date(last.t) : new Date();
        S.wiz = { kind: 'rec', step: 'start', src: 'this', month: `${d.getFullYear()}-${p2(d.getMonth() + 1)}`, day: null, ver: null, rtype: 'files', folder: null, paths: [], dmode: 'orig', dest: '', conflict: 'copy', acl: true, vol: null, browse: false, err: '' };
      }
      renderModal();
    }
    const recVersions = w => w.backup.versions.filter(v => !X().isShare(v.target) && X().diskPresent(w, v.target)).sort((a, b) => a.t - b.t);
    const TITLES = { once: 'Backup Once Wizard', sched: 'Backup Schedule Wizard', rec: 'Recovery Wizard' };
    function stepsOf(w, z) {
      const s = [];
      if (z.kind === 'once') {
        s.push(['opts', 'Backup Options']);
        if (z.mode === 'diff') { s.push(['config', 'Select Backup Configuration']); if (z.cfg === 'custom') s.push(['items', 'Select Items for Backup']); s.push(['dtype', 'Specify Destination Type'], z.dtype === 'remote' ? ['remote', 'Specify Remote Folder'] : ['dest', 'Select Backup Destination']); }
        s.push(['confirm', 'Confirmation'], ['progress', 'Backup Progress']);
      } else if (z.kind === 'sched') {
        s.push(['start', 'Getting Started']);
        const p = w.backup.policy; if (p && p.on) s.push(['modify', 'Modify Scheduled Backup Settings']);
        if (z.act === 'stop') s.push(['stopc', 'Confirmation'], ['summary', 'Summary']);
        else { s.push(['config', 'Select Backup Configuration']); if (z.cfg === 'custom') s.push(['items', 'Select Items for Backup']); s.push(['time', 'Specify Backup Time'], ['dtype', 'Specify Destination Type'], ['svol', 'Select Destination Volume'], ['confirm', 'Confirmation'], ['summary', 'Summary']); }
      } else {
        s.push(['start', 'Getting Started'], ['date', 'Select Backup Date'], ['type', 'Select Recovery Type']);
        if (z.rtype === 'vols') s.push(['vols', 'Select Volumes']); else s.push(['items', 'Select Items to Recover'], ['ropts', 'Specify Recovery Options']);
        s.push(['confirm', 'Confirmation'], ['progress', 'Recovery Progress']);
      }
      return s;
    }
    const verOf = (w, z) => z.ver ? X().versionById(w, z.ver) : null;
    function itemsBox(z) {
      return `<p>Select the items that you want to back up.</p><div class="bk-box">${X().ITEMS.map(([k, l]) => check(z.items.includes(k), `data-item="${k}"`, esc(l), false, k === 'bmr' ? 'Includes the EFI System Partition and Recovery volume. Lets you rebuild the whole server on a new disk.' : k === 'sys' ? 'Active Directory, the registry, boot files.' : '')).join('')}</div>`;
    }
    function pageHTML(w, z, id) {
      const B = X(), p = w.backup.policy, on = !!(p && p.on);
      if (z.kind === 'once') {
        if (id === 'opts') return `<p>Create a backup now using:</p>${radio(z.mode === 'sched', 'data-opt="mode=sched"', 'Scheduled backup options', !on, on ? 'Use the same items and destination as the scheduled backup.' : 'There is no scheduled backup.')}${radio(z.mode === 'diff', 'data-opt="mode=diff"', 'Different options', false, 'Pick other items or another destination, like a removable disk or a shared folder.')}`;
        if (id === 'config') return `<p>What type of configuration do you want to schedule?</p>${radio(z.cfg === 'full', 'data-opt="cfg=full"', 'Full server (recommended)', false, 'Back up all server data, applications and system state.')}${radio(z.cfg === 'custom', 'data-opt="cfg=custom"', 'Custom', false, 'Pick the volumes and items yourself.')}`;
        if (id === 'items') return itemsBox(z);
        if (id === 'dtype') return `<p>Choose the type of storage for the backup.</p>${radio(z.dtype === 'local', 'data-opt="dtype=local"', 'Local drives', false, 'For example, a disk plugged into this server.')}${radio(z.dtype === 'remote', 'data-opt="dtype=remote"', 'Remote shared folder', false, 'A shared folder on another computer.')}`;
        if (id === 'dest') {
          const ts = Object.keys(B.DISKS).filter(t => B.diskPresent(w, t));
          return `<p>Select the volume where you want to store the backup.</p><div class="bk-box">${ts.map(t => radio(z.target === t, `data-opt="target=${t}"`, `${esc(B.tgtName(t))}`, false, `${B.DISKS[t].model}. Free space: ${B.fmtGB(B.free(w, t))} of ${B.fmtGB(B.DISKS[t].cap)}`)).join('')}</div>
            ${ts.includes('F:') ? '' : `<p class="bk-dim">${I.info} Only the disks plugged into DC01 are listed.</p>`}`;
        }
        if (id === 'remote') return `<p>Type the path to the shared folder:</p><input class="bk-in" data-f="path" value="${esc(z.path)}" placeholder="\\\\server\\share" spellcheck="false" aria-label="Location">
          <p class="bk-lbl">Access control</p>${radio(z.inherit === 'no', 'data-opt="inherit=no"', 'Do not inherit', false, 'Only the account you give can open the backup.')}${radio(z.inherit === 'inherit', 'data-opt="inherit=inherit"', 'Inherit', false, 'Anyone who can open the shared folder can open the backup.')}
          <p class="bk-tip">${I.info}<span>A shared folder only ever holds ONE backup: each new backup there replaces the last one.</span></p>`;
        if (id === 'confirm') {
          const tgt = z.mode === 'sched' ? p.target : z.dtype === 'remote' ? z.path : z.target, items = z.mode === 'sched' ? p.items : z.cfg === 'full' ? B.FULL : z.items;
          return `<p>A backup of the items below will now be created and saved to the destination.</p><dl class="bk-kv"><dt>Backup items:</dt><dd>${items.map(B.itemName).map(esc).join('<br>')}</dd><dt>Backup destination:</dt><dd>${esc(B.tgtName(tgt))}</dd></dl>`;
        }
        if (id === 'progress') return progressHTML(w, z, 'backup');
      }
      if (z.kind === 'sched') {
        if (id === 'start') return `<p>This wizard helps you set up a daily backup schedule.</p><p>Before you start, make sure the backup destination has enough free space for the full server, plus room for the changes every day.</p>`;
        if (id === 'modify') return `<p>A backup is scheduled every day at ${esc(tm(new Date().setHours(...p.time.split(':').map(Number), 0, 0)))} to ${esc(B.tgtName(p.target))}. What do you want to do?</p>
          ${radio(z.act === 'modify', 'data-opt="act=modify"', 'Modify backup', false, 'Change what is backed up, when, or where.')}${radio(z.act === 'stop', 'data-opt="act=stop"', 'Stop backup', false, 'Stop all scheduled backups. The backups already made stay where they are.')}`;
        if (id === 'stopc') return `<p class="bk-warnp">${I.warn}<span>Are you sure you want to stop all scheduled backups? Nothing new will be backed up until you schedule backups again.</span></p>`;
        if (id === 'config') return `<p>What type of configuration do you want to schedule?</p>${radio(z.cfg === 'full', 'data-opt="cfg=full"', 'Full server (recommended)', false, 'Back up all server data, applications and system state.')}${radio(z.cfg === 'custom', 'data-opt="cfg=custom"', 'Custom', false, 'Pick the volumes and items yourself.')}`;
        if (id === 'items') return itemsBox(z);
        if (id === 'time') {
          const opts = []; for (let h = 0; h < 24; h++) for (const m of ['00', '30']) opts.push(`${p2(h)}:${m}`);
          return `<p>How often and when do you want to run backups?</p>${radio(true, '', 'Once a day', false)}<label class="bk-row"><span>Select time of day:</span><select data-f="time" class="bk-sel">${opts.map(o => `<option value="${o}"${o === z.time ? ' selected' : ''}>${esc(tm(new Date().setHours(...o.split(':').map(Number), 0, 0)))}</option>`).join('')}</select></label>
            ${radio(false, '', 'More than once a day', true, 'Not needed here.')}`;
        }
        if (id === 'dtype') return `<p>Where do you want to store the backups?</p>${radio(z.sdest === 'dedicated', 'data-opt="sdest=dedicated"', 'Back up to a hard disk that is dedicated for backups (recommended)', false, 'The disk is formatted and used only for backups.')}
          ${radio(z.sdest === 'volume', 'data-opt="sdest=volume"', 'Back up to a volume', false, 'Use this if you can\'t dedicate a whole disk. (This is how E: is set up.)')}${radio(z.sdest === 'remote', 'data-opt="sdest=remote"', 'Back up to a shared network folder', false, 'Each backup replaces the last one, so you only ever have one.')}`;
        if (id === 'svol') {
          const ts = Object.keys(B.DISKS).filter(t => B.diskPresent(w, t));
          return `<p>Select the volume where you want to store the backups.</p><div class="bk-box">${ts.map(t => radio(z.target === t, `data-opt="target=${t}"`, esc(B.tgtName(t)), false, `Free space: ${B.fmtGB(B.free(w, t))} of ${B.fmtGB(B.DISKS[t].cap)}`)).join('')}</div>`;
        }
        if (id === 'confirm') { const items = z.cfg === 'full' ? B.FULL : z.items; return `<p>You are about to schedule a backup with these settings:</p><dl class="bk-kv"><dt>Backup times:</dt><dd>${esc(tm(new Date().setHours(...z.time.split(':').map(Number), 0, 0)))} every day</dd><dt>Backup items:</dt><dd>${items.map(B.itemName).map(esc).join('<br>')}</dd><dt>Destination:</dt><dd>${esc(B.tgtName(z.target))}</dd></dl>`; }
        if (id === 'summary') return z.done === 'stop' ? `<div class="bk-res ok">${I.ok}<b>Scheduled backups are stopped.</b></div><p>The backups already on the disk are still there.</p>` : `<div class="bk-res ok">${I.ok}<b>You have successfully created the backup schedule.</b></div><p>The next backup is at ${esc(B.when(B.nextRun(w)))}.</p>`;
      }
      if (z.kind === 'rec') {
        const v = verOf(w, z);
        if (id === 'start') return `<p>You can use this wizard to recover files, applications, volumes or the system state from a backup that was made earlier.</p><p>Where is the backup stored that you want to use for the recovery?</p>
          ${radio(z.src === 'this', 'data-opt="src=this"', 'This server (DC01)', false)}${radio(z.src === 'other', 'data-opt="src=other"', 'A backup stored on another location', false)}`;
        if (id === 'date') return dateHTML(w, z);
        if (id === 'type') return `<p>What do you want to recover?</p>${radio(z.rtype === 'files', 'data-opt="rtype=files"', 'Files and folders', false, 'Pick files and folders to bring back.')}
          ${radio(false, '', 'Hyper-V', true, 'There are no virtual machines in this backup.')}${radio(z.rtype === 'vols', 'data-opt="rtype=vols"', 'Volumes', false, 'Put back a WHOLE volume. Everything newer on it is lost.')}
          ${radio(false, '', 'Applications', true, 'No applications registered with Windows Server Backup.')}${radio(false, '', 'System state', true, 'Recover the system state from the Windows Recovery Environment instead.')}`;
        if (id === 'items') return itemsHTML(w, z, v);
        if (id === 'ropts') return `<p class="bk-lbl">Recovery destination</p>${radio(z.dmode === 'orig', 'data-opt="dmode=orig"', 'Original location', false)}${radio(z.dmode === 'other', 'data-opt="dmode=other"', 'Another location', false)}
          <div class="bk-row"><input class="bk-in" data-f="dest" value="${esc(z.dest)}" ${z.dmode === 'other' ? '' : 'disabled'} placeholder="For example D:\\Restore" spellcheck="false" aria-label="Another location"><button class="bk-btn" data-wiz="browse"${z.dmode === 'other' ? '' : ' disabled'}>Browse...</button></div>
          ${z.browse && z.dmode === 'other' ? `<div class="bk-browse">${browseList(w).map(f => `<button data-bpick="${esc(f)}">${I.folder}<span>${esc(f)}</span></button>`).join('')}<p class="bk-dim">Or type a new folder name. Windows makes it for you.</p></div>` : ''}
          <p class="bk-lbl">When this wizard finds files and folders in the recovery destination</p>${radio(z.conflict === 'copy', 'data-opt="conflict=copy"', 'Create copies so that I have both versions')}${radio(z.conflict === 'overwrite', 'data-opt="conflict=overwrite"', 'Overwrite the existing versions with the recovered versions')}${radio(z.conflict === 'skip', 'data-opt="conflict=skip"', 'Do not recover the items that already exist on the recovery destination')}
          <p class="bk-lbl">Security settings</p>${check(z.acl, 'data-chk="acl"', 'Restore access control list (ACL) permissions to the file or folder being recovered')}`;
        if (id === 'vols') return `<p>Select the volumes you want to recover. The destination volume will be completely replaced by the backup.</p><div class="bk-box">
          ${check(false, '', 'Local disk (C:)', true, 'Holds the running copy of Windows. It can only be recovered from the Windows Recovery Environment.')}${check(z.vol === 'D:', 'data-vol="D:"', 'Data (D:)', !v || !v.items.includes('D:'), 'Destination volume: Data (D:)')}</div>
          <p class="bk-warnp">${I.warn}<span>All data on the destination volume will be lost when you recover. Make sure anything newer that you need is saved somewhere else first.</span></p>`;
        if (id === 'confirm') {
          if (z.rtype === 'vols') return `<p class="bk-warnp">${I.warn}<span>Recovering a volume ERASES it first. Every share on Data (D:) goes back to ${v ? esc(B.when(v.t)) : ''}, and everything saved since then is gone.</span></p><dl class="bk-kv"><dt>Volume:</dt><dd>Data (D:)</dd><dt>Backup:</dt><dd>${v ? esc(B.when(v.t)) : ''}</dd></dl>`;
          return `<p>The items below will be recovered.</p><dl class="bk-kv"><dt>Backup:</dt><dd>${v ? esc(B.when(v.t)) : ''}</dd><dt>Items to recover:</dt><dd>${z.paths.map(esc).join('<br>')}</dd><dt>Recovery destination:</dt><dd>${z.dmode === 'orig' ? 'Original location' : esc(z.dest)}</dd>
            <dt>If items exist:</dt><dd>${{ copy: 'Create copies so that I have both versions', overwrite: 'Overwrite the existing versions', skip: 'Do not recover them' }[z.conflict]}</dd></dl>`;
        }
        if (id === 'progress') return progressHTML(w, z, 'recover');
      }
      return '';
    }
    function browseList(w) {
      const ks = Object.keys(w.files || {});
      const out = new Set(['C:\\', 'D:\\', 'D:\\Shares']);
      for (const k of ks) out.add(k);
      return [...out].sort((a, b) => a.localeCompare(b));
    }
    function dateHTML(w, z) {
      const B = X(), vs = recVersions(w);
      if (!vs.length) return `<p>${I.warn} There are no backups on this server to recover from.</p>`;
      const [yy, mm] = z.month.split('-').map(Number), first = new Date(yy, mm - 1, 1), days = new Date(yy, mm, 0).getDate();
      const have = new Map(); for (const v of vs) { const k = dayKey(v.t); if (!have.has(k)) have.set(k, []); have.get(k).push(v); }
      const cells = []; for (let i = 0; i < first.getDay(); i++) cells.push('<span></span>');
      for (let d = 1; d <= days; d++) { const k = `${yy}-${p2(mm)}-${p2(d)}`; cells.push(have.has(k) ? `<button class="bk-day has${z.day === k ? ' on' : ''}" data-day="${k}">${d}</button>` : `<span class="bk-day">${d}</span>`); }
      const sameDay = z.day ? (have.get(z.day) || []) : [];
      const v = verOf(w, z);
      return `<p>Oldest available backup: ${esc(B.when(vs[0].t))}<br>Newest available backup: ${esc(B.when(vs[vs.length - 1].t))}<br>Available backups: ${vs.length}</p>
        <div class="bk-cal"><div class="bk-calh"><button class="bk-cn" data-cal="-1" aria-label="Previous month">◀</button><b>${MONTHS[mm - 1]} ${yy}</b><button class="bk-cn" data-cal="1" aria-label="Next month">▶</button></div>
          <div class="bk-calg">${['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(x => `<i>${x}</i>`).join('')}${cells.join('')}</div><p class="bk-dim">Dates in <b>bold</b> have backups.</p></div>
        <div class="bk-calside"><label class="bk-row"><span>Time:</span><select class="bk-sel" data-f="ver" data-rerender="1"${sameDay.length ? '' : ' disabled'}>${sameDay.length ? sameDay.map(x => `<option value="${x.id}"${x.id === z.ver ? ' selected' : ''}>${esc(tm(x.t))}</option>`).join('') : '<option>-</option>'}</select></label>
          ${v ? `<dl class="bk-kv"><dt>Location:</dt><dd>${esc(B.tgtName(v.target))}</dd><dt>Status:</dt><dd>Available</dd><dt>Recoverable items:</dt><dd>Volumes, Files${v.items.includes('sys') ? ', System state' : ''}</dd><dt>Day:</dt><dd>${esc(B.dayName(v.t))}</dd></dl>` : '<p class="bk-dim">Click a bold date.</p>'}</div>`;
    }
    function itemsHTML(w, z, v) {
      const B = X(); if (!v) return '<p>Pick a backup date first.</p>';
      const cat = B.catalog(w, v), folders = Object.keys(cat).sort();
      const tree = `<ul class="bk-ft"><li><span class="bk-tn">${I.server}DC01</span><ul><li><span class="bk-tn dis" title="Only the shares on D: can be browsed here">${I.disk}Local disk (C:)</span></li><li><span class="bk-tn">${I.disk}Data (D:)</span><ul><li><span class="bk-tn">${I.folder}Shares</span><ul>
        ${folders.map(f => `<li><button class="bk-tn${z.folder === f ? ' on' : ''}" data-fnode="${esc(f)}">${I.folder}${esc(f.split('\\').pop())}</button></li>`).join('')}</ul></li></ul></li></ul></li></ul>`;
      const files = z.folder ? cat[z.folder] || [] : [];
      const whole = z.folder && z.paths.includes(z.folder);
      const list = z.folder ? `<div class="bk-flh">${check(whole, `data-pick="${esc(z.folder)}"`, `The whole ${esc(z.folder.split('\\').pop())} folder`)}</div>
        <table class="bk-tbl bk-files"><thead><tr><th style="width:26px"></th><th>Name</th><th style="width:150px">Date modified</th><th style="width:70px">Size</th></tr></thead><tbody>
        ${files.map(f => { const pth = z.folder + '\\' + f.name, on = whole || z.paths.includes(pth); return `<tr class="${on ? 'on' : ''}" data-pick="${esc(pth)}"><td><i class="bk-cb${on ? ' on' : ''}"></i></td><td>${/\.xlsx$/i.test(f.name) ? I.xls : I.file}<span>${esc(f.name)}</span></td><td>${esc(B.when(f.t))}</td><td>${f.size} KB</td></tr>`; }).join('') || '<tr class="bk-none"><td colspan="4">This folder was empty.</td></tr>'}</tbody></table>`
        : '<p class="bk-dim">Click a folder on the left to see what was in it on that day.</p>';
      return `<p>Browse the items in the backup from <b>${esc(B.when(v.t))}</b>, and select the ones you want to recover.</p><div class="bk-items"><div class="bk-itree">${tree}</div><div class="bk-ilist">${list}</div></div>
        <p class="bk-dim">${z.paths.length ? `Selected: ${z.paths.map(x => esc(x.split('\\').pop())).join(', ')}` : 'Nothing selected yet.'}</p>`;
    }
    function progressHTML(w, z, kind) {
      const B = X();
      if (z.anim) return `<p>Status: ${kind === 'backup' ? 'Creating a shadow copy of the volumes, then copying data...' : 'Recovering...'}</p><div class="bk-bar"><i></i></div><p class="bk-dim">You can close this wizard. The ${kind === 'backup' ? 'backup' : 'recovery'} keeps going in the background.</p>`;
      if (kind === 'backup') {
        const j = z.job; if (!j) return '';
        return j.status === 'ok' ? `<div class="bk-res ok">${I.ok}<b>Status: Completed.</b></div><table class="bk-tbl bk-mini"><thead><tr><th>Item</th><th>Status</th><th>Data transferred</th></tr></thead><tbody>${jobItems(j).map(n => `<tr><td>${esc(n)}</td><td>Completed</td><td>${n === 'Data (D:)' ? '171.2 GB' : n === 'Local disk (C:)' ? '61.3 GB' : 'Done'}</td></tr>`).join('')}</tbody></table>`
          : `<div class="bk-res bad">${I.err}<b>Status: Failed.</b></div><p class="bk-errtxt">${esc(j.msg)} (${esc(j.code)})</p>`;
      }
      const r = z.result; if (!r) return '';
      if (r.error) return `<div class="bk-res bad">${I.err}<b>Status: Failed.</b></div><p class="bk-errtxt">${esc(r.error)}</p>`;
      if (r.rec.kind === 'volume') return `<div class="bk-res ok">${I.ok}<b>Status: Completed.</b></div><p>Data (D:) now matches the backup from ${esc(B.when(r.rec.vt))}.</p>`;
      return `<div class="bk-res ok">${I.ok}<b>Status: Completed.</b></div><table class="bk-tbl bk-mini"><thead><tr><th>Item</th><th>Destination</th><th>Status</th></tr></thead><tbody>${r.rec.results.map(x => `<tr><td>${esc(x.src)}</td><td>${esc(x.dst)}</td><td>${x.result === 'skipped' ? 'Skipped (already exists)' : 'Completed'}</td></tr>`).join('')}</tbody></table>`;
    }
    function wizHTML(w) {
      const z = S.wiz, steps = stepsOf(w, z), i = Math.max(0, steps.findIndex(s => s[0] === z.step)), id = steps[i][0];
      const last = id === 'progress' || id === 'summary';
      const finalBtn = z.kind === 'once' && id === 'confirm' ? 'Backup' : z.kind === 'rec' && id === 'confirm' ? 'Recover' : z.kind === 'sched' && (id === 'confirm' || id === 'stopc') ? 'Finish' : null;
      const btns = last ? `<button class="bk-btn bk-pri" data-wiz="close"${z.anim ? ' disabled' : ''}>Close</button>`
        : `<button class="bk-btn" data-wiz="prev"${i === 0 ? ' disabled' : ''}>&lt; Previous</button>${finalBtn ? `<button class="bk-btn bk-pri" data-wiz="run">${finalBtn}</button>` : '<button class="bk-btn bk-pri" data-wiz="next">Next &gt;</button>'}<button class="bk-btn" data-wiz="cancel">Cancel</button>`;
      return `<div class="bk-dlg bk-wiz" role="dialog" aria-label="${esc(TITLES[z.kind])}"><header>${esc(TITLES[z.kind])}<button class="bk-xb" data-wiz="cancel" aria-label="Close">✕</button></header>
        <div class="bk-wizb"><ol class="bk-steps">${steps.map((s, k) => `<li class="${k === i ? 'on' : k < i ? 'done' : ''}">${esc(s[1])}</li>`).join('')}</ol>
          <div class="bk-page"><h2>${esc(steps[i][1])}</h2>${pageHTML(w, z, id)}${z.err ? `<p class="bk-errtxt">${I.err}<span>${esc(z.err)}</span></p>` : ''}</div></div>
        <div class="bk-btns">${btns}</div></div>`;
    }
    function validate(w, z, id) {
      const B = X(), p = w.backup.policy;
      if (z.kind === 'once') {
        if (id === 'opts' && z.mode === 'sched' && !(p && p.on)) return 'There is no scheduled backup. Choose Different options.';
        if (id === 'items' && !z.items.length) return 'Select at least one item to back up.';
        if (id === 'dest' && !z.target) return 'Select the volume to store the backup on.';
        if (id === 'remote' && !/^\\\\[^\\]+\\[^\\]+/.test(String(z.path).trim())) return 'Type a shared folder path like \\\\server\\share.';
      }
      if (z.kind === 'sched') {
        if (id === 'items' && !z.items.length) return 'Select at least one item to back up.';
        if (id === 'dtype' && z.sdest === 'dedicated') return 'A dedicated backup disk is formatted first, which would erase every backup already on E:. Choose Back up to a volume to keep them.';
        if (id === 'dtype' && z.sdest === 'remote') return 'A shared folder only keeps one backup, so you couldn\'t go back in time. Choose Back up to a volume.';
        if (id === 'svol' && !z.target) return 'Select a volume.';
      }
      if (z.kind === 'rec') {
        if (id === 'start' && z.src === 'other') return 'No other backup locations are connected to this server. Choose This server.';
        if (id === 'date' && !z.ver) return 'Click a date in bold to pick a backup.';
        if (id === 'type' && !z.rtype) return 'Choose what to recover.';
        if (id === 'items' && !z.paths.length) return 'Select at least one file or folder to recover.';
        if (id === 'ropts' && z.dmode === 'other' && !/^[A-Za-z]:\\/.test(String(z.dest).trim())) return 'Type the folder to recover to, like D:\\Restore.';
        if (id === 'ropts' && z.dmode === 'other' && /^[EeFf]:/.test(String(z.dest).trim())) return 'You can\'t recover onto the backup disk. Pick a folder on C: or D:.';
        if (id === 'vols' && !z.vol) return 'Select the volume to recover.';
      }
      return '';
    }
    function wizMove(dir) {
      const w = W(), z = S.wiz; if (!w || !z) return;
      const steps = stepsOf(w, z), i = steps.findIndex(s => s[0] === z.step);
      if (dir > 0) { const e = validate(w, z, z.step); if (e) { z.err = e; renderModal(); return; } }
      z.err = ''; z.browse = false;
      const n = steps[Math.max(0, Math.min(steps.length - 1, i + dir))]; if (n) z.step = n[0];
      renderModal();
    }
    function wizRun() {
      const w = W(), z = S.wiz, B = X(); if (!w || !z || z.anim) return;
      const steps = stepsOf(w, z), i = steps.findIndex(s => s[0] === z.step);
      if (i < 0 || !steps[i + 1] || !['confirm', 'stopc'].includes(z.step)) return; // only the last page before the run has the Backup / Recover / Finish button
      const e = validate(w, z, z.step); if (e) { z.err = e; renderModal(); return; }
      if (z.kind === 'once') {
        const p = w.backup.policy;
        const o = z.mode === 'sched' ? { kind: 'once', target: p.target, items: p.items, vss: p.vss } : { kind: 'once', target: z.dtype === 'remote' ? String(z.path).trim() : z.target, items: z.cfg === 'full' ? B.FULL : z.items };
        const r = B.runBackup(w, o, 'gui');
        if (r.error) { z.err = r.error; renderModal(); return; }
        z.job = r; z.anim = true; z.step = steps[i + 1][0]; changed();
      } else if (z.kind === 'sched') {
        if (z.step === 'stopc') { B.stopPolicy(w, 'gui'); z.done = 'stop'; }
        else { const r = B.setPolicy(w, { items: z.cfg === 'full' ? B.FULL : z.items, time: z.time, target: z.target, dest: 'volume' }, 'gui'); if (r.error) { z.err = r.error; renderModal(); return; } z.done = 'set'; }
        z.step = 'summary'; changed(); render(); return;
      } else {
        z.result = z.rtype === 'vols' ? B.recoverVolume(w, { ver: z.ver, vol: z.vol }, 'gui') : B.recoverFiles(w, { ver: z.ver, paths: z.paths, dest: z.dmode === 'other' ? String(z.dest).trim() : null, conflict: z.conflict, acl: z.acl }, 'gui');
        if (z.result.error) { z.err = z.result.error; z.result = null; renderModal(); return; }
        z.anim = true; z.step = 'progress'; changed();
      }
      renderModal();
      S.timer = setTimeout(() => { S.timer = null; if (S.wiz === z) { z.anim = false; render(); } }, 1200);
    }
    function action(k) {
      if (!isOn()) return;
      if (k === 'schedule') startWiz('sched');
      else if (k === 'once') startWiz('once');
      else if (k === 'recover') startWiz('rec');
      else if (k === 'perf') { const w = W(); openDlg({ kind: 'perf', v: (w && w.backup.perf) || 'normal' }); }
      else if (k === 'refresh') { render(); looked(); }
      else if (k === 'help') { if (ctx.help) ctx.help('backup'); }
    }

    // ---------- events ----------
    root.addEventListener('click', e => {
      const t = e.target, c = s => (t && t.closest ? t.closest(s) : null);
      let b;
      if ((b = c('[data-menu]'))) { const m = b.dataset.menu; if (m === 'Help') action('help'); else if (m === 'Action') action('once'); else if (m === 'View') action('refresh'); return; }
      if ((b = c('[data-tb]'))) { if (b.disabled) return; action(b.dataset.tb); return; }
      if ((b = c('[data-tnode]'))) { S.node = b.dataset.tnode; render(); return; }
      if ((b = c('[data-act]'))) { action(b.dataset.act); return; }
      if ((b = c('[data-view]'))) { openDlg({ kind: b.dataset.view }); if (b.dataset.view === 'last') looked(); return; }
      if ((b = c('[data-msg]'))) { S.sel = b.dataset.msg; render(); return; }
      if ((b = c('[data-dlg]'))) {
        const k = b.dataset.dlg;
        if (k === 'perfok' && S.dlg) { const w = W(); if (w) w.backup.perf = S.dlg.v; changed(); }
        S.dlg = null; renderModal(); return;
      }
      if ((b = c('[data-perf]'))) { if (S.dlg) { S.dlg.v = b.dataset.perf; renderModal(); } return; }
      const z = S.wiz; if (!z) return;
      if ((b = c('[data-wiz]'))) {
        if (b.disabled) return;
        const k = b.dataset.wiz;
        if (k === 'next') wizMove(1); else if (k === 'prev') wizMove(-1); else if (k === 'run') wizRun();
        else if (k === 'browse') { z.browse = !z.browse; renderModal(); }
        else { closeAll(); render(); }
        return;
      }
      if ((b = c('[data-opt]'))) { const [k, v] = b.dataset.opt.split('='); z[k] = v; z.err = ''; if (k === 'cfg' && v === 'full') z.items = X().FULL.slice(); renderModal(); return; }
      if ((b = c('[data-item]'))) { const k = b.dataset.item; z.items = z.items.includes(k) ? z.items.filter(x => x !== k) : X().FULL.filter(x => x === k || z.items.includes(x)); renderModal(); return; }
      if ((b = c('[data-chk]'))) { z[b.dataset.chk] = !z[b.dataset.chk]; renderModal(); return; }
      if ((b = c('[data-cal]'))) { const [y, m] = z.month.split('-').map(Number), d = new Date(y, m - 1 + Number(b.dataset.cal), 1); z.month = `${d.getFullYear()}-${p2(d.getMonth() + 1)}`; renderModal(); return; }
      if ((b = c('[data-day]'))) { const w = W(); z.day = b.dataset.day; const vs = recVersions(w).filter(v => dayKey(v.t) === z.day); z.ver = vs.length ? vs[vs.length - 1].id : null; z.folder = null; z.paths = []; z.err = ''; renderModal(); return; }
      if ((b = c('[data-fnode]'))) { z.folder = b.dataset.fnode; renderModal(); return; }
      if ((b = c('[data-pick]'))) {
        const pth = b.dataset.pick;
        if (z.folder && pth === z.folder) z.paths = z.paths.includes(pth) ? z.paths.filter(x => x !== pth) : z.paths.filter(x => !x.startsWith(pth + '\\')).concat([pth]);
        else if (z.paths.includes(pth)) z.paths = z.paths.filter(x => x !== pth);
        else { const fold = pth.slice(0, pth.lastIndexOf('\\')); z.paths = z.paths.filter(x => x !== fold).concat([pth]); }
        z.err = ''; renderModal(); return;
      }
      if ((b = c('[data-bpick]'))) { z.dest = b.dataset.bpick; z.browse = false; renderModal(); return; }
      if ((b = c('[data-vol]'))) { z.vol = z.vol === b.dataset.vol ? null : b.dataset.vol; renderModal(); return; }
    });
    root.addEventListener('dblclick', e => {
      const t = e.target, b = t && t.closest ? t.closest('[data-msg]') : null; if (!b) return;
      S.sel = b.dataset.msg; openDlg({ kind: 'msg', id: b.dataset.msg }); looked(); render();
    });
    const field = e => { const t = e.target; if (!S.wiz || !t || !t.dataset || !t.dataset.f) return; S.wiz[t.dataset.f] = t.value; if (t.dataset.rerender) renderModal(); };
    root.addEventListener('input', field);
    root.addEventListener('change', field);
    root.addEventListener('keydown', e => {
      if (e.key === 'F5') { e.preventDefault(); action('refresh'); return; }
      if (e.key === 'Escape' && (S.wiz || S.dlg)) { e.preventDefault(); if (S.wiz && S.wiz.anim) return; closeAll(); render(); return; }
      if (e.key === 'Enter' && !S.wiz && !S.dlg && S.sel && e.target === root) { e.preventDefault(); openDlg({ kind: 'msg', id: S.sel }); looked(); }
    });
    render();
    return {
      render,
      closeDialogs() { if (S.wiz && S.wiz.anim) { S.wiz.anim = false; } closeAll(); },
      onOpen(arg) {
        render();
        if (!isOn()) return;
        looked();
        if (arg === 'recover' || arg === 'once' || arg === 'schedule') action(arg);
        if (root.focus) root.focus({ preventScroll: true });
      },
      onFocus() { render(); },
    };
  }

  // ======================================================================
  // Shared Folders (fsmgmt.msc), connected to NAS01
  // ======================================================================
  const PERMS = ['Full', 'Change', 'Read'];
  const PERM_NAME = { Full: 'Full Control', Change: 'Change', Read: 'Read' };
  const rank = r => r ? 3 - PERMS.indexOf(r) : 0; // Read 1, Change 2, Full 3
  function mountSF(el, ctx) {
    const S = { node: 'shares', sel: null, dlg: null, w: null };
    el.innerHTML = `<div class="sf" tabindex="-1">
      <div class="bk-menu">${['File', 'Action', 'View', 'Help'].map(m => `<button data-menu="${m}">${m}</button>`).join('')}</div>
      <div class="bk-tb"><button data-tb="back" title="Back" disabled>${TB.back}</button><button data-tb="fwd" title="Forward" disabled>${TB.fwd}</button><i class="bk-sep"></i><button data-tb="refresh" title="Refresh">${TB.refresh}</button><button data-tb="props" title="Properties">${TB.props}</button><button data-tb="help" title="Help">${TB.help}</button></div>
      <div class="sf-body"><aside class="bk-tree sf-tree"></aside><section class="bk-main sf-main"></section><aside class="bk-act sf-act"></aside></div>
      <div class="bk-modal sf-modal" hidden></div>
      <div class="bk-lock sf-lock" hidden><div class="bk-lockcard">${ICON_SF}<h2>Shared Folders</h2><p>Opens in <b>chapter 15</b> (Backup bakery).</p><p class="bk-dim">Shared Folders shows every folder a server shares on the network, and who is allowed to open each one.</p></div></div>
    </div>`;
    const root = el.querySelector('.sf'), tree = root.querySelector('.sf-tree'), main = root.querySelector('.sf-main'), act = root.querySelector('.sf-act'), modal = root.querySelector('.sf-modal');
    const W = () => { const w = ctx.world(); if (w) { if (window.SEC) window.SEC.ensure(w); X().ensure(w); } return w; };
    const isOn = () => (ctx.unlocked ? !!ctx.unlocked() : true);
    const changed = () => { if (ctx.changed) ctx.changed(); };
    const shares = w => { const n = w.backup.nas; return [['ADMIN$', 'C:\\Windows', 'Remote Admin', true], ['C$', 'C:\\', 'Default share', true], ['D$', 'D:\\', 'Default share', true], ['IPC$', '', 'Remote IPC', true]].concat(n.sharing ? [[n.name, n.path, n.desc, false]] : []).sort((a, b) => a[0].localeCompare(b[0])); };
    const cur = w => shares(w).find(s => s[0] === S.sel) || null;
    const looked = () => { const w = W(); if (w && isOn() && w.backup.nas.sharing) { X().shareRead(w, 'gui'); changed(); } };

    function render() {
      const on = isOn();
      root.querySelector('.sf-lock').hidden = on; root.querySelector('.sf-body').hidden = !on;
      if (!on) { close(); return; }
      const w = W(); if (!w) return;
      if (S.w !== w) { S.w = w; S.sel = null; close(); }
      if (S.sel && !cur(w)) S.sel = null;
      tree.innerHTML = `<button class="bk-node${S.node === 'root' ? ' on' : ''}" data-tnode="root">${I.share}<span>Shared Folders (\\\\NAS01)</span></button>
        ${[['shares', 'Shares'], ['sessions', 'Sessions'], ['files', 'Open Files']].map(([k, l]) => `<button class="bk-node bk-sub${S.node === k ? ' on' : ''}" data-tnode="${k}">${k === 'shares' ? I.share : k === 'sessions' ? I.user : I.file}<span>${l}</span></button>`).join('')}`;
      main.innerHTML = mainHTML(w);
      const s = cur(w);
      act.innerHTML = `<h3>Actions</h3><p class="bk-ah">${S.node === 'shares' ? 'Shares' : S.node === 'sessions' ? 'Sessions' : S.node === 'files' ? 'Open Files' : 'Shared Folders'}</p>
        ${S.node === 'shares' ? `${w.backup.nas.sharing ? '' : '<button class="bk-al" data-act="new">New Share...</button>'}<button class="bk-al" data-act="refresh">Refresh</button>` : '<button class="bk-al" data-act="refresh">Refresh</button>'}<button class="bk-al" data-act="help">Help</button>
        ${s && S.node === 'shares' ? `<p class="bk-ah">${esc(s[0])}</p>${s[3] ? '' : '<button class="bk-al" data-act="stop">Stop Sharing</button>'}<button class="bk-al" data-act="props">Properties</button>` : ''}`;
      if (S.dlg) renderModal();
    }
    function mainHTML(w) {
      if (S.node === 'root') return `<header class="bk-ph">${I.share}<b>Shared Folders (\\\\NAS01)</b></header><div class="bk-scroll"><p class="bk-intro">NAS01 is the network storage box in the server closet. Click <button class="bk-lk" data-tnode="shares">Shares</button> to see what it shares.</p></div>`;
      if (S.node === 'sessions') {
        const rows = w.backup.nas.sharing && A().user(w, 'svc-backup') ? [['svc-backup', '10.0.0.10', 'Windows', '0', '00:00:00', '17:42:10', 'No']] : [];
        return `<header class="bk-ph">${I.user}<b>Sessions</b></header><div class="bk-tblwrap"><table class="bk-tbl"><thead><tr><th>User</th><th>Computer</th><th>Type</th><th># Open Files</th><th>Connected Time</th><th>Idle Time</th><th>Guest</th></tr></thead><tbody>
          ${rows.length ? rows.map(r => `<tr>${r.map((x, i) => `<td>${i === 0 ? I.user : ''}<span>${esc(x)}</span></td>`).join('')}</tr>`).join('') : '<tr class="bk-none"><td colspan="7">There are no items to show in this view.</td></tr>'}</tbody></table></div>`;
      }
      if (S.node === 'files') return `<header class="bk-ph">${I.file}<b>Open Files</b></header><div class="bk-tblwrap"><table class="bk-tbl"><thead><tr><th>Open File</th><th>Accessed By</th><th>Type</th><th># Locks</th><th>Open Mode</th></tr></thead><tbody><tr class="bk-none"><td colspan="5">There are no items to show in this view.</td></tr></tbody></table></div>`;
      return `<header class="bk-ph">${I.share}<b>Shares</b></header><div class="bk-tblwrap"><table class="bk-tbl"><thead><tr><th style="width:110px">Share Name</th><th style="width:130px">Folder Path</th><th style="width:70px">Type</th><th style="width:140px"># Client Connections</th><th>Description</th></tr></thead><tbody>
        ${shares(w).map(s => `<tr data-share="${esc(s[0])}" class="${S.sel === s[0] ? 'on' : ''}"><td>${I.share}<span>${esc(s[0])}</span></td><td>${esc(s[1])}</td><td>Windows</td><td>${s[0] === 'Backups' && A().user(w, 'svc-backup') ? 1 : 0}</td><td>${esc(s[2])}</td></tr>`).join('')}</tbody></table></div>`;
    }
    const A = () => window.AD;
    function close() { S.dlg = null; modal.hidden = true; modal.innerHTML = ''; }
    function openProps(tab) {
      const w = W(), s = w && cur(w); if (!s) return;
      S.dlg = { kind: 'props', share: s[0], admin: s[3], tab: tab || 'gen', acl: s[3] ? [] : toWork(w.backup.nas.acl), selAcct: null, add: null, dirty: false };
      if (S.dlg.tab === 'perm' && !s[3]) looked();
      S.dlg.selAcct = S.dlg.acl.length ? S.dlg.acl[0].id : null;
      renderModal();
    }
    function toWork(acl) {
      const m = new Map();
      for (const e of acl) { if (!m.has(e.id)) m.set(e.id, { who: e.who, id: e.id, allow: null, deny: null }); const x = m.get(e.id); if (e.type === 'Deny') x.deny = e.right; else x.allow = e.right; }
      return [...m.values()];
    }
    const fromWork = list => list.flatMap(x => (x.allow ? [{ who: x.who, id: x.id, right: x.allow, type: 'Allow' }] : []).concat(x.deny ? [{ who: x.who, id: x.id, right: x.deny, type: 'Deny' }] : []));
    function renderModal() {
      const w = W(); if (!w || !S.dlg) { modal.hidden = true; modal.innerHTML = ''; return; }
      modal.hidden = false;
      const d = S.dlg;
      if (d.kind === 'stop') { modal.innerHTML = `<div class="bk-dlg" role="alertdialog" aria-label="Shared Folders"><header>Shared Folders</header><div class="bk-dlgb"><p class="bk-warnp">${I.warn}<span>Are you sure you wish to stop sharing ${esc(d.share)}?</span></p><p class="bk-dim">If anyone is connected, they may lose data.</p></div><div class="bk-btns"><button class="bk-btn bk-pri" data-sf="stopyes">Yes</button><button class="bk-btn" data-sf="close">No</button></div></div>`; return; }
      if (d.kind === 'new') {
        modal.innerHTML = `<div class="bk-dlg bk-wide" role="dialog" aria-label="Create A Shared Folder Wizard"><header>Create A Shared Folder Wizard<button class="bk-xb" data-sf="close" aria-label="Close">✕</button></header><div class="bk-dlgb">
          <dl class="bk-kv"><dt>Folder path:</dt><dd>D:\\Backups</dd><dt>Share name:</dt><dd>Backups</dd><dt>Description:</dt><dd>Weekly copy of DC01 backups</dd></dl><p class="bk-lbl">Shared Folder Permissions</p>
          ${radio(d.preset === 'read', 'data-preset="read"', 'All users have read-only access')}${radio(d.preset === 'admfull', 'data-preset="admfull"', 'Administrators have full access; other users have read-only access')}${radio(d.preset === 'admonly', 'data-preset="admonly"', 'Administrators have full access; other users have no access')}
          <p class="bk-dim">You can change the permissions afterwards in Properties > Share Permissions.</p></div><div class="bk-btns"><button class="bk-btn bk-pri" data-sf="newok">Finish</button><button class="bk-btn" data-sf="close">Cancel</button></div></div>`;
        return;
      }
      const s = cur(w) || [d.share, '', '', d.admin];
      const tabs = [['gen', 'General'], ['perm', 'Share Permissions'], ['sec', 'Security']];
      let body = '';
      if (d.tab === 'gen') body = `<dl class="bk-kv"><dt>Share name:</dt><dd><input class="bk-in" value="${esc(s[0])}" disabled></dd><dt>Folder path:</dt><dd><input class="bk-in" value="${esc(s[1])}" disabled></dd><dt>Description:</dt><dd><input class="bk-in" value="${esc(s[2])}" disabled></dd></dl>
        <p class="bk-lbl">User limit</p>${radio(true, '', 'Maximum allowed')}${radio(false, '', 'Allow this number of users:', true)}<p class="bk-dim">To change how people use the content while offline, click Offline Settings.</p><button class="bk-btn" disabled>Offline Settings...</button>`;
      else if (d.tab === 'perm' && d.admin) body = `<p class="bk-warnp">${I.info}<span>This has been shared for administrative purposes. The permissions and settings cannot be modified.</span></p>`;
      else if (d.tab === 'perm') {
        const sel = d.acl.find(x => x.id === d.selAcct);
        body = `<p class="bk-lbl">Group or user names:</p><div class="sf-accts">${d.acl.map(x => `<button class="sf-acct${x.id === d.selAcct ? ' on' : ''}" data-acct="${esc(x.id)}">${/^g:|everyone|authenticated/.test(x.id) ? I.group : I.user}<span>${esc(x.who)}</span></button>`).join('') || '<p class="bk-dim">(nobody)</p>'}</div>
          <div class="sf-ab"><button class="bk-btn" data-sf="add">Add...</button><button class="bk-btn" data-sf="remove"${sel ? '' : ' disabled'}>Remove</button></div>
          <table class="sf-perm"><thead><tr><th>Permissions for ${sel ? esc(sel.who.split('\\').pop()) : ''}</th><th>Allow</th><th>Deny</th></tr></thead><tbody>
          ${PERMS.map(r => `<tr><td>${PERM_NAME[r]}</td>${['allow', 'deny'].map(col => `<td><button class="bk-cb${sel && rank(sel[col]) >= rank(r) ? ' on' : ''}" data-perm="${col}|${r}"${sel ? '' : ' disabled'} aria-label="${col} ${PERM_NAME[r]}"></button></td>`).join('')}</tr>`).join('')}</tbody></table>
          <p class="bk-dim">Change lets people add, change and delete files. Read only lets them open files.</p>`;
      } else body = `<p>Object name: D:\\Backups (on NAS01)</p><p class="bk-lbl">Group or user names:</p><ul class="sf-ntfs">${[['SYSTEM', 'Full control'], ['Administrators (NAS01\\Administrators)', 'Full control'], ['svc-backup (MOCHI\\svc-backup)', 'Modify'], ['CREATOR OWNER', 'Special']].map(([n, r]) => `<li>${I.group}<span>${esc(n)}</span><em>${esc(r)}</em></li>`).join('')}</ul>
          <p class="bk-tip">${I.info}<span>These are the folder's NTFS permissions. Share permissions and NTFS permissions both apply over the network, and Windows uses the stricter of the two.</span></p>`;
      const add = d.add ? `<div class="sf-add" role="dialog" aria-label="Select Users, Computers, Service Accounts, or Groups"><header>Select Users, Computers, Service Accounts, or Groups</header><div class="bk-dlgb">
          <dl class="bk-kv"><dt>Object types:</dt><dd>Users, Groups, or Built-in security principals</dd><dt>From this location:</dt><dd>mochi.local</dd></dl>
          <p class="bk-lbl">Enter the object names to select (<u>examples</u>):</p><div class="bk-row"><input class="bk-in${d.add.ok ? ' sf-ok' : ''}" data-f="addtext" value="${esc(d.add.text)}" spellcheck="false" aria-label="Object names"><button class="bk-btn" data-sf="check">Check Names</button></div>
          ${d.add.err ? `<p class="bk-errtxt">${I.err}<span>${esc(d.add.err)}</span></p>` : ''}</div><div class="bk-btns"><button class="bk-btn bk-pri" data-sf="addok">OK</button><button class="bk-btn" data-sf="addcancel">Cancel</button></div></div>` : '';
      modal.innerHTML = `<div class="bk-dlg sf-props" role="dialog" aria-label="${esc(s[0])} Properties"><header>${esc(s[0])} Properties<button class="bk-xb" data-sf="close" aria-label="Close">✕</button></header>
        <nav class="sf-tabs">${tabs.map(([k, l]) => `<button data-ptab="${k}" class="${d.tab === k ? 'on' : ''}">${l}</button>`).join('')}</nav><div class="bk-dlgb sf-pbody">${body}</div>
        <div class="bk-btns"><button class="bk-btn bk-pri" data-sf="ok">OK</button><button class="bk-btn" data-sf="close">Cancel</button><button class="bk-btn" data-sf="apply"${d.dirty ? '' : ' disabled'}>Apply</button></div>${add}</div>`;
    }
    function resolve(w, text) {
      const s = String(text || '').trim(); if (!s) return null;
      const B = X(); let ac = B.account(w, s);
      if (!ac) { const o = w.objects.find(x => (x.type === 'user' || x.type === 'group') && (lc(x.name) === lc(s) || lc(x.display) === lc(s))); if (o) ac = B.account(w, o.sam); }
      return ac;
    }
    function apply() {
      const w = W(), d = S.dlg; if (!w || !d || d.kind !== 'props' || d.admin || !d.dirty) return;
      const r = X().shareSetAcl(w, fromWork(d.acl.filter(x => x.allow || x.deny)), 'gui');
      if (!r.error) { d.acl = d.acl.filter(x => x.allow || x.deny); if (!d.acl.some(x => x.id === d.selAcct)) d.selAcct = d.acl.length ? d.acl[0].id : null; d.dirty = false; changed(); }
    }
    function action(k) {
      const w = W(); if (!w || !isOn()) return;
      if (k === 'refresh') render();
      else if (k === 'help') { if (ctx.help) ctx.help('fsmgmt'); }
      else if (k === 'props') openProps('gen');
      else if (k === 'stop') { const s = cur(w); if (s && !s[3]) { S.dlg = { kind: 'stop', share: s[0] }; renderModal(); } }
      else if (k === 'new') { S.dlg = { kind: 'new', preset: 'admonly' }; renderModal(); }
    }
    root.addEventListener('click', e => {
      const t = e.target, c = s => (t && t.closest ? t.closest(s) : null);
      let b;
      if ((b = c('[data-menu]'))) { const m = b.dataset.menu; if (m === 'Help') action('help'); else if (m === 'Action') action('props'); else action('refresh'); return; }
      if ((b = c('[data-tb]'))) { if (b.disabled) return; action(b.dataset.tb); return; }
      if ((b = c('[data-tnode]'))) { S.node = b.dataset.tnode; S.sel = null; render(); return; }
      if ((b = c('[data-act]'))) { action(b.dataset.act); return; }
      if ((b = c('[data-share]'))) { S.sel = b.dataset.share; render(); return; }
      const d = S.dlg; if (!d) return;
      const w = W();
      if ((b = c('[data-ptab]'))) { d.tab = b.dataset.ptab; if (d.tab === 'perm' && !d.admin) looked(); renderModal(); return; }
      if ((b = c('[data-acct]'))) { d.selAcct = b.dataset.acct; renderModal(); return; }
      if ((b = c('[data-perm]'))) {
        if (b.disabled) return;
        const [col, r] = b.dataset.perm.split('|'), x = d.acl.find(y => y.id === d.selAcct); if (!x) return;
        const on = rank(x[col]) >= rank(r);
        x[col] = on ? (r === 'Read' ? null : PERMS[PERMS.indexOf(r) + 1]) : r;
        d.dirty = true; renderModal(); return;
      }
      if ((b = c('[data-preset]'))) { d.preset = b.dataset.preset; renderModal(); return; }
      if ((b = c('[data-sf]'))) {
        if (b.disabled) return;
        const k = b.dataset.sf;
        if (k === 'close') { close(); render(); }
        else if (k === 'stopyes') { X().stopShare(w, 'gui'); changed(); close(); S.sel = null; render(); if (ctx.toast) ctx.toast('Backups is no longer shared on NAS01.'); }
        else if (k === 'newok') {
          const r = X().newShare(w, d.preset === 'read' ? { read: ['Everyone'] } : d.preset === 'admfull' ? { full: ['Administrators'], read: ['Everyone'] } : { full: ['Administrators'] }, 'gui');
          if (!r.error) changed(); close(); render();
        }
        else if (k === 'apply') { apply(); renderModal(); }
        else if (k === 'ok') { apply(); close(); render(); }
        else if (k === 'add') { d.add = { text: '', err: '', ok: false }; renderModal(); }
        else if (k === 'addcancel') { d.add = null; renderModal(); }
        else if (k === 'check' || k === 'addok') {
          const ac = resolve(w, d.add && d.add.text);
          if (!ac) { d.add.err = `Name Not Found: An object named "${String(d.add.text || '').trim()}" cannot be found. Check the name and try again.`; d.add.ok = false; renderModal(); return; }
          if (k === 'check') { d.add.text = ac.who.split('\\').pop(); d.add.ok = true; d.add.err = ''; renderModal(); return; }
          if (!d.acl.some(x => x.id === ac.id)) { d.acl.push({ who: ac.who, id: ac.id, allow: 'Read', deny: null }); d.dirty = true; }
          d.selAcct = ac.id; d.add = null; renderModal();
        } else if (k === 'remove') { d.acl = d.acl.filter(x => x.id !== d.selAcct); d.selAcct = d.acl.length ? d.acl[0].id : null; d.dirty = true; renderModal(); }
      }
    });
    root.addEventListener('dblclick', e => { const t = e.target, b = t && t.closest ? t.closest('[data-share]') : null; if (!b) return; S.sel = b.dataset.share; render(); openProps('gen'); });
    root.addEventListener('contextmenu', e => { const t = e.target, b = t && t.closest ? t.closest('[data-share]') : null; if (!b) return; if (e.preventDefault) e.preventDefault(); S.sel = b.dataset.share; render(); });
    const field = e => { const t = e.target; if (!S.dlg || !S.dlg.add || !t || !t.dataset || t.dataset.f !== 'addtext') return; S.dlg.add.text = t.value; S.dlg.add.ok = false; };
    root.addEventListener('input', field);
    root.addEventListener('keydown', e => {
      if (e.key === 'F5') { e.preventDefault(); action('refresh'); return; }
      if (e.key === 'Escape' && S.dlg) { e.preventDefault(); if (S.dlg.add) { S.dlg.add = null; renderModal(); } else { close(); render(); } return; }
      if (e.key === 'Enter' && S.dlg && S.dlg.add && e.target && e.target.dataset && e.target.dataset.f === 'addtext') { e.preventDefault(); const ac = resolve(W(), S.dlg.add.text); if (ac) { S.dlg.add.text = ac.who.split('\\').pop(); S.dlg.add.ok = true; S.dlg.add.err = ''; } else S.dlg.add.err = `Name Not Found: An object named "${S.dlg.add.text}" cannot be found.`; renderModal(); return; }
      if (e.key === 'Delete' && !S.dlg && S.sel) { e.preventDefault(); action('stop'); }
      if (e.key === 'Enter' && !S.dlg && S.sel && e.target === root) { e.preventDefault(); openProps('gen'); }
    });
    render();
    return {
      render,
      closeDialogs() { close(); },
      onOpen(arg) {
        render(); if (!isOn()) return;
        if (arg) { const w = W(); if (w && shares(w).some(s => lc(s[0]) === lc(arg))) { S.sel = shares(w).find(s => lc(s[0]) === lc(arg))[0]; render(); openProps('perm'); } }
        if (root.focus) root.focus({ preventScroll: true });
      },
      onFocus() { render(); },
    };
  }

  window.APPS_EXTRA = window.APPS_EXTRA || {};
  window.APPS_EXTRA.backup = {
    title: 'Windows Server Backup', short: 'Server Backup', icon: ICON_WSB, size: [0.86, 0.86], kind: 'System',
    keywords: ['backup', 'windows server backup', 'wbadmin', 'wbadmin.msc', 'restore', 'recover', 'recovery', 'wsb', 'bare metal', 'schedule'],
    desktop: true, hidden: false, mount: mountWSB,
  };
  window.APPS_EXTRA.fsmgmt = {
    title: 'Shared Folders', short: 'Shared Folders', icon: ICON_SF, size: [0.78, 0.76], kind: 'System',
    keywords: ['shared folders', 'shares', 'share', 'fsmgmt', 'fsmgmt.msc', 'smb', 'nas', 'nas01', 'share permissions', 'sessions', 'open files'],
    desktop: true, hidden: false, mount: mountSF,
  };
})();
