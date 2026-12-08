// wsus.js: Windows Server Update Services (WSUS) on DC01, for chapter 16 "Patch party".
// The model behind the Update Services console (apps/wsus.js), the Windows Update page in Settings (apps/settings.js)
// and the UpdateServices PowerShell cmdlets (Get-WsusUpdate, Approve-WsusUpdate, Get-WsusComputer...) plus Get-HotFix.
//
// w.wsus = { v, ym, ym0, pt, syncs: [{ t, result, n }], oob: bool,
//   clients: { NAME: { name, group, last (last status report, ms), installed: { updId: t }, pending: { updId: 1 }, postpone, paused (ms), active, boot } },
//   updates: [{ id, key ('kb5091915'), kb, title, cls, sev, removable, month ('cur'|'prev'|'oob'), released, synced, desc, cves, exploited, kev,
//               preview, driver, only: [computer names] | null, bad, approvals: { group|'All Computers': { action: 'install'|'remove', deadline, t, by } }, declined }] }
//
// Approvals work like real WSUS: a computer gets what its own group AND "All Computers" approve. Install beats removal.
// PCs check in whenever you look (in real life: about every 22 hours, or when someone presses "Check for updates").
// A PC that never restarts keeps updates "pending restart" until an approval's deadline has passed.
// Stamps: reads 'wsus:updates' | 'wsus:computers' | 'wsus:report:<key>' | 'wsus:sync' | 'pc:<PC>:updates';
//         changes 'wsus:approve:<key>' (set, d = 'group|action|deadline') | 'wsus:decline:<key>' (decline) |
//         'pc:<PC>:kb:<key>' (delete: uninstalled in Settings) | 'pc:<PC>:wupause' (set) | 'pc:<PC>:activehours' (set).
// KB numbers for the game's own updates are made up (only KB890830, the Malicious Software Removal Tool,
// and KB2267602, Defender security intelligence, are real). CVE-2026-49999 is made up too.
(function () {
  'use strict';
  const SEC = window.SEC;
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const ALL = 'All Computers', UNASSIGNED = 'Unassigned Computers';
  const GROUPS = ['Pilot', 'Office', 'Front', 'Laptops'];
  const CLIENTS = [['IT-PC-01', 'Pilot'], ['LAPTOP-02', 'Pilot'], ['BAKERY-PC-01', 'Pilot'], ['OFFICE-PC-01', 'Office'], ['OFFICE-PC-02', 'Office'],
    ['FRONT-PC-01', 'Front'], ['FRONT-PC-02', 'Front'], ['LAPTOP-01', 'Laptops'], ['LAPTOP-03', 'Laptops'], ['LAPTOP-04', 'Laptops'], ['LAPTOP-05', 'Laptops'],
    ['LAPTOP-06', 'Laptops'], ['LAPTOP-07', 'Laptops'], ['LAPTOP-08', 'Laptops'], ['LAPTOP-09', 'Laptops'], ['LAPTOP-10', 'Laptops']];
  // Marsha and Jelly never restart their laptops, so updates wait for a restart until a deadline forces one.
  const POSTPONE = ['LAPTOP-01', 'LAPTOP-05'];
  const KB = { lcu: '5091915', net: '5091917', msrt: '890830', def: '2267602', prn: '5091980', prev: '5090201', oob: '5092233', lcu0: '5089015', net0: '5089017' };
  const BAD = 'prn', BAKERY = 'BAKERY-PC-01', SPROUT = 'OFFICE-PC-02';
  const ORDERS = [['k1', 'Order #1201 (table 6)', '13.9 KB', 34], ['k2', 'Order #1202 (pickup: Pip)', '12.4 KB', 21], ['k3', 'Order #1203 (delivery: Saffron)', '14.7 KB', 9]];
  const lc = s => String(s == null ? '' : s).toLowerCase();
  const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const pad = n => String(n).padStart(2, '0');

  // ---------------- dates ----------------
  // Patch Tuesday: the second Tuesday of the month. Microsoft releases at about 10:00 AM Pacific time.
  function patchTuesday(y, m) { const d1 = new Date(y, m, 1).getDay(); return new Date(y, m, 1 + ((2 - d1 + 7) % 7) + 7, 10, 0, 0); }
  function lastPT(now) { const d = new Date(now); let pt = patchTuesday(d.getFullYear(), d.getMonth()); if (+pt > now) pt = patchTuesday(d.getFullYear(), d.getMonth() - 1); return pt; }
  const ymOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const endOfToday = () => { const d = new Date(); d.setHours(23, 59, 59, 999); return +d; };
  const fmtDay = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`; };
  const fmtTime = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const fmtDate = t => t == null ? '' : `${fmtDay(t)} ${fmtTime(t)}`;
  const agoText = t => { const m = Math.round((Date.now() - t) / MIN); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : m < 48 * 60 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };
  const DEADLINES = [['none', 'No deadline', null], ['today', 'Today (installs right away)', 0], ['week', 'One week', 7], ['2weeks', 'Two weeks', 14], ['month', 'One month', 30]];
  const deadlineAt = key => { const d = DEADLINES.find(x => x[0] === key); return !d || d[2] == null ? null : d[2] === 0 ? Date.now() : (() => { const x = new Date(Date.now() + d[2] * DAY); x.setHours(3, 0, 0, 0); return +x; })(); };

  // ---------------- the update catalog ----------------
  function catalog(pt, pt0, ym, ym0) {
    const W11 = 'Windows 11 Version 24H2 for x64-based Systems', P = +pt, P0 = +pt0;
    const u = (id, o) => Object.assign({ id, kb: KB[id] || '', key: KB[id] ? 'kb' + KB[id] : id, cls: 'Updates', sev: '', removable: false, month: 'cur', released: P, synced: P + 4 * HOUR,
      desc: '', cves: [], exploited: false, kev: false, preview: false, driver: false, only: null, bad: false, restart: 'Required', approvals: {}, declined: false }, o);
    return [
      u('lcu', { title: `${ym} Cumulative Update for ${W11} (KB${KB.lcu})`, cls: 'Security Updates', sev: 'Critical',
        desc: `Install this update to resolve issues in Windows. This is this month's security update: it fixes security vulnerabilities in Windows and includes every earlier fix (it's cumulative). After you install this item, you may have to restart your computer.` }),
      u('net', { title: `${ym} Cumulative Update for .NET Framework 3.5 and 4.8.1 for ${W11} (KB${KB.net})`, cls: 'Security Updates', sev: 'Important',
        desc: 'A security issue has been identified in the .NET Framework that could allow an attacker to compromise your system. Install this update to help protect your system.' }),
      u('msrt', { key: 'msrt-' + ym, title: `Windows Malicious Software Removal Tool x64 - ${ym} (KB${KB.msrt})`, cls: 'Update Rollups', restart: 'Never',
        desc: 'After the download, this tool runs one time to check your computer for infection by specific, prevalent malicious software and helps remove any infection that is found. A new version comes out every Patch Tuesday.' }),
      u('def', { key: 'def', title: `Security Intelligence Update for Microsoft Defender Antivirus - KB${KB.def} (Version 1.443.${112 + (hash(ym) % 400)}.0)`, cls: 'Definition Updates', restart: 'Never', released: Date.now() - 3 * HOUR, synced: Date.now() - 2 * HOUR,
        desc: 'Install this update to revise the files that are used to detect viruses, spyware, and other potentially unwanted software. They come out several times a day.' }),
      u('prn', { title: `${ym} Update for ${W11} (KB${KB.prn})`, cls: 'Updates', removable: true, bad: true,
        desc: 'This update improves printing: it updates the Windows USB printing components and fixes an issue that slows down printing to receipt printers. (A non-security update: it fixes bugs and adds improvements.)' }),
      u('prev', { title: `${ym0} Cumulative Update Preview for ${W11} (KB${KB.prev})`, preview: true, released: P0 + 15 * DAY, synced: P0 + 15 * DAY + 4 * HOUR, removable: true,
        desc: 'This is an optional preview release (the "fourth week" update). It lets people test next month\'s non-security fixes early. It contains no security fixes.' }),
      u('drv', { key: 'drv-epson-tm', title: 'Epson - Printer - 3.4.1.0 (TM-m30III receipt printer driver)', cls: 'Drivers', driver: true, only: [BAKERY], released: P - 3 * DAY, synced: P - 3 * DAY + 4 * HOUR, removable: true,
        desc: 'A new driver for the Epson TM-m30III receipt printer. Only computers with this printer need it.' }),
      u('lcu0', { month: 'prev', title: `${ym0} Cumulative Update for ${W11} (KB${KB.lcu0})`, cls: 'Security Updates', sev: 'Critical', released: P0, synced: P0 + 4 * HOUR,
        desc: 'Last month\'s security update for Windows. It is replaced (superseded) by this month\'s cumulative update.' }),
      u('net0', { month: 'prev', title: `${ym0} Cumulative Update for .NET Framework 3.5 and 4.8.1 for ${W11} (KB${KB.net0})`, cls: 'Security Updates', sev: 'Important', released: P0, synced: P0 + 4 * HOUR,
        desc: 'Last month\'s security update for the .NET Framework.' }),
      u('msrt0', { key: 'msrt-' + ym0, kb: KB.msrt, month: 'prev', title: `Windows Malicious Software Removal Tool x64 - ${ym0} (KB${KB.msrt})`, cls: 'Update Rollups', released: P0, synced: P0 + 4 * HOUR, restart: 'Never',
        desc: 'Last month\'s version of the Malicious Software Removal Tool.' }),
    ];
  }
  function oobUpdate(ym) {
    const now = Date.now();
    return { id: 'oob', kb: KB.oob, key: 'kb' + KB.oob, title: `${ym} Out-of-band Security Update for Windows 11 Version 24H2 for x64-based Systems (KB${KB.oob})`, cls: 'Security Updates', sev: 'Critical',
      removable: false, month: 'oob', released: now - 3 * HOUR, synced: now - 2 * HOUR, cves: ['CVE-2026-49999'], exploited: true, kev: true, preview: false, driver: false, only: null, bad: false, restart: 'Required',
      desc: 'An out-of-band (OOB) security update: Microsoft released it outside Patch Tuesday because attackers are already using the bug. It fixes a remote code execution vulnerability in the Windows Graphics Component: opening a booby-trapped image could run an attacker\'s code. (CVE-2026-49999 is made up for this game.)',
      approvals: {}, declined: false };
  }

  // ---------------- seed / ensure ----------------
  function seed(w) {
    const now = Date.now(), pt = lastPT(now), pt0 = lastPT(+pt - DAY);
    const ym = ymOf(pt), ym0 = ymOf(pt0);
    const X = { v: 1, ym, ym0, pt: +pt, pt0: +pt0, syncs: [], clients: {}, updates: catalog(pt, pt0, ym, ym0), oob: false };
    // Already approved before you got here: last month's updates (for everyone), and Defender's definitions (an automatic approval rule).
    for (const u of X.updates) if (u.month === 'prev' || u.id === 'def') u.approvals[ALL] = { action: 'install', deadline: null, t: u.synced + HOUR, by: 'story' };
    for (const [name, group] of CLIENTS) {
      const h = hash(name), c = { name, group, last: now - (20 + h % 200) * MIN, installed: {}, pending: {}, postpone: POSTPONE.includes(name), paused: 0, active: '8:00 AM to 5:00 PM', boot: now - (1 + h % 3) * DAY };
      for (const u of X.updates) if (u.month === 'prev') c.installed[u.id] = +pt0 + DAY + (h % 600) * MIN;
      c.installed.def = now - (1 + h % 3) * HOUR;
      if (c.postpone) c.boot = +pt0 - 4 * DAY;
      X.clients[name] = c;
    }
    // Every night at 2 AM WSUS asks Microsoft Update what's new.
    for (let i = 6; i >= 0; i--) { const d = new Date(now - i * DAY); d.setHours(2, 0, 0, 0); if (+d < now) X.syncs.unshift({ t: +d, result: 'Succeeded', n: Math.abs(+d - +pt) < DAY ? 5 : i === 0 ? 1 : 0, type: 'Scheduled' }); }
    w.wsus = X;
    return w;
  }
  function ensure(w) { if (w && !w.wsus) seed(w); return w; }
  if (window.TOOLS && window.TOOLS.onEnsure) window.TOOLS.onEnsure(ensure);
  const X = w => ensure(w).wsus;

  // ---------------- lookups ----------------
  const clients = w => Object.values(X(w).clients);
  const client = (w, n) => X(w).clients[String(n || '').toUpperCase()] || null;
  const updates = w => X(w).updates.filter(u => u.synced <= Date.now() + MIN);
  const upd = (w, id) => { const s = lc(id).replace(/^kb/, ''); return X(w).updates.find(u => u.id === id || lc(u.key) === lc(id) || (s && u.kb === s && u.month !== 'prev' && u.id !== 'msrt0')) || null; };
  const groupOf = (w, n) => { const c = client(w, n); return c ? c.group : null; };
  const groupNames = () => [ALL, UNASSIGNED].concat(GROUPS);
  const groupBy = name => groupNames().find(g => lc(g) === lc(name)) || null;
  const membersOf = (w, g) => g === ALL ? clients(w) : g === UNASSIGNED ? [] : clients(w).filter(c => c.group === g);
  const applies = (u, c) => !u.only || u.only.includes(c.name);
  const ipOf = n => (SEC.IP && SEC.IP[n]) || '';
  const fqdn = n => lc(n) + '.mochi.local';

  // What a group really gets: its own approval and "All Computers" both count. Install beats removal.
  function effective(u, g) {
    if (!u || u.declined) return null;
    const acts = [u.approvals[g], g === ALL ? null : u.approvals[ALL]].filter(Boolean).map(a => a.action);
    return acts.includes('install') ? 'install' : acts.includes('remove') ? 'remove' : null;
  }
  function deadlineFor(u, g) {
    if (!u || u.declined) return null;
    const ds = [u.approvals[g], g === ALL ? null : u.approvals[ALL]].filter(a => a && a.action === 'install' && a.deadline != null).map(a => a.deadline);
    return ds.length ? Math.min(...ds) : null;
  }
  const isDue = (u, g) => { const d = deadlineFor(u, g); return d != null && d <= endOfToday(); };
  const approvedLabel = u => u.declined ? 'Declined' : Object.values(u.approvals).some(a => a.action === 'install') ? 'Install' : Object.values(u.approvals).some(a => a.action === 'remove') ? 'Uninstall' : 'NotApproved';
  const ACTION_NAME = { install: 'Approved for Install', remove: 'Approved for Removal' };
  const approvalText = (u, g) => { const a = u.approvals[g]; return !a ? 'Not approved' : ACTION_NAME[a.action] + (a.deadline != null ? `, deadline ${fmtDate(a.deadline)}` : ''); };

  // Is this PC talking to WSUS? Only the PCs you can sit at (they have services) can break; the rest always report.
  function reporting(w, name) {
    const pc = w.pcs && w.pcs[name]; if (!pc || !SEC.svcBy) return true;
    const s = SEC.svcBy(pc, 'wuauserv'); return !s || s.start !== 'Disabled';
  }
  // installed | pending | needed | na | nostatus
  function status(w, u, c) {
    if (!applies(u, c)) return 'na';
    if (c.installed[u.id]) return 'installed';
    if (c.last < u.synced) return 'nostatus';
    if (c.pending[u.id]) return 'pending';
    return 'needed';
  }
  const STATUS_NAME = { installed: 'Installed', pending: 'Installed/Pending reboot', needed: 'Needed', na: 'Not applicable', nostatus: 'No status' };
  function summary(w, u, group) {
    const list = group ? membersOf(w, group) : clients(w), s = { installed: 0, na: 0, needed: 0, pending: 0, nostatus: 0, failed: 0, total: list.length };
    for (const c of list) s[status(w, u, c)]++;
    s.ok = s.installed + s.na; s.need = s.needed + s.pending;
    s.pct = s.total ? Math.floor(s.ok * 100 / s.total) : 100;
    return s;
  }
  // A computer's own report. pct counts the updates approved for it (like a compliance report): 100% = it has everything it should.
  function compSummary(w, c) {
    const list = updates(w).filter(u => !u.declined), s = { installed: 0, na: 0, needed: 0, pending: 0, nostatus: 0, approvedNeeded: 0, approved: 0, total: list.length };
    for (const u of list) {
      const st = status(w, u, c); s[st]++;
      if (applies(u, c) && effective(u, c.group) === 'install') { s.approved++; if (!c.installed[u.id]) s.approvedNeeded++; }
    }
    s.pct = s.approved ? Math.floor((s.approved - s.approvedNeeded) * 100 / s.approved) : 100;
    s.stale = Date.now() - c.last > 7 * DAY;
    return s;
  }

  // ---------------- the kitchen printer and the bad update ----------------
  const kitchenPr = w => { const pc = w.pcs && w.pcs[BAKERY]; return pc && SEC.printerBy ? SEC.printerBy(SEC.pcExtras(pc), 'pr1') : null; };
  const printerBroken = w => { const c = client(w, BAKERY); return !!(c && c.installed[BAD]); };
  function breakPrinter(w) { const pr = kitchenPr(w); if (!pr) return; for (const j of pr.queue) if (!j.stuck && j.status !== 'Deleting') { j.stuck = true; j.kbStuck = true; j.status = 'Error - Printing'; } }
  // Taking the bad update off means a restart, and the Print Spooler starts fresh: the stuck orders print.
  function fixPrinter(w) {
    const pr = kitchenPr(w); if (!pr) return;
    const js = pr.queue.filter(j => j.kbStuck); if (!js.length) return;
    for (const j of js) { j.stuck = false; j.kbStuck = false; j.status = j.status === 'Deleting' ? 'Deleting' : ''; }
    SEC.svcRestart(w, BAKERY, 'Spooler', 'story');
  }
  function onInstall(w, name, u) { if (u && u.bad && name === BAKERY) breakPrinter(w); }
  function onRemove(w, name, u) { if (u && u.bad && name === BAKERY) fixPrinter(w); }

  // ---------------- check-in: what a PC does when it talks to WSUS ----------------
  function checkIn(w, name) {
    const x = X(w), c = x.clients[String(name || '').toUpperCase()]; if (!c) return { none: true };
    if (!reporting(w, c.name)) return { err: true, code: '0x80070422' };
    const now = Date.now(), pc = w.pcs && w.pcs[c.name];
    if (pc && SEC.svcBy) { const s = SEC.svcBy(pc, 'wuauserv'); if (s && s.status !== 'Running') { s.status = 'Running'; s.pid = 900 + hash(c.name) % 7000; } } // Manual (Trigger Start): it starts when needed
    c.last = now;
    if (c.paused > now) return { ok: true, paused: true, got: [], removed: [] };
    const removed = []; let force = false;
    for (const u of updates(w)) {
      if (!applies(u, c)) continue;
      const act = effective(u, c.group);
      if (act === 'install' && !c.installed[u.id]) { c.pending[u.id] = 1; if (isDue(u, c.group)) force = true; }
      else if (act === 'remove' && (c.installed[u.id] || c.pending[u.id])) { delete c.installed[u.id]; delete c.pending[u.id]; removed.push(u); }
    }
    const got = [];
    if (Object.keys(c.pending).length && (!c.postpone || force)) { for (const id of Object.keys(c.pending)) { c.installed[id] = now; got.push(id); } c.pending = {}; c.boot = now; }
    for (const id of got) onInstall(w, c.name, upd(w, id));
    for (const u of removed) onRemove(w, c.name, u);
    return { ok: true, got, removed: removed.map(u => u.id), pending: Object.keys(c.pending) };
  }
  function checkInAll(w) { for (const c of clients(w)) checkIn(w, c.name); }

  // ---------------- changes ----------------
  // action: 'install' | 'remove' | null (Not approved). deadline: ms or null.
  function approve(w, u, group, action, deadline, by) {
    const g = groupBy(group); if (!g) return { err: 'nogroup' };
    if (!u) return { err: 'noupdate' };
    if (action === 'remove' && !u.removable) return { err: 'noremove' };
    const old = u.approvals[g], dl = action === 'install' && deadline != null ? deadline : null;
    if (!u.declined && (old ? old.action === action && (old.deadline == null ? null : old.deadline) === dl : !action)) return { ok: true, same: true };
    if (action) u.approvals[g] = { action, deadline: dl, t: Date.now(), by: by || 'gui' };
    else delete u.approvals[g];
    if (action) u.declined = false;
    SEC.stamp(w, 'wsus:approve:' + u.key, 'set', by, `${g}|${action || 'none'}|${dl == null ? '' : dl}`);
    return { ok: true };
  }
  // Declined: never offered again, and every approval goes. It does NOT take the update off PCs that have it.
  function decline(w, u, by) {
    if (!u || u.declined) return false;
    u.declined = true; u.approvals = {};
    SEC.stamp(w, 'wsus:decline:' + u.key, 'decline', by, u.title);
    return true;
  }
  function sync(w, by) {
    const x = X(w), now = Date.now();
    x.syncs.unshift({ t: now, result: 'Succeeded', n: 0, type: 'Manual' });
    SEC.read(w, 'wsus:sync', by);
    return x.syncs[0];
  }
  // Looking checks the PCs in first, so what you see is up to date.
  function look(w, what, by) { checkInAll(w); SEC.read(w, what === 'computers' ? 'wsus:computers' : 'wsus:updates', by); }
  function lookReport(w, u, by) { if (!u) return; checkInAll(w); SEC.read(w, 'wsus:report:' + u.key, by); }

  // ---------------- one PC (Settings > Windows Update) ----------------
  function pcLook(w, name, by) { SEC.read(w, `pc:${name}:updates`, by); }
  function pcCheck(w, name, by) { const r = checkIn(w, name); SEC.read(w, `pc:${name}:updates`, by); return r; }
  // Settings > Windows Update > Update history > Uninstall updates. The PC restarts to finish.
  function pcUninstall(w, name, id, by) {
    const c = client(w, name), u = upd(w, id); if (!c || !u || !c.installed[u.id]) return false;
    delete c.installed[u.id]; delete c.pending[u.id]; c.boot = Date.now();
    SEC.stamp(w, `pc:${c.name}:kb:${u.key}`, 'delete', by, u.title);
    onRemove(w, c.name, u);
    return true;
  }
  // Windows 11 lets people pause updates 1 to 5 weeks at a time. 0 = resume.
  function pcPause(w, name, weeks, by) {
    const c = client(w, name); if (!c) return false;
    weeks = Math.max(0, Math.min(5, +weeks || 0));
    if (!weeks && !(c.paused > Date.now())) return false;
    c.paused = weeks ? Date.now() + weeks * 7 * DAY : 0;
    SEC.stamp(w, `pc:${c.name}:wupause`, 'set', by, weeks ? `${weeks} week${weeks > 1 ? 's' : ''}` : 'resume');
    return true;
  }
  const ACTIVE = ['8:00 AM to 5:00 PM', '7:00 AM to 7:00 PM', '6:00 AM to 4:00 PM', '8:00 AM to 8:00 PM', '9:00 AM to 11:00 PM', 'Automatically (based on activity)'];
  function pcActive(w, name, range, by) {
    const c = client(w, name); if (!c || !ACTIVE.includes(range) || c.active === range) return false;
    c.active = range; SEC.stamp(w, `pc:${c.name}:activehours`, 'set', by, range);
    return true;
  }
  // Settings > System > Troubleshoot > Other troubleshooters > Windows Update. It checks the update services and repairs them.
  function pcTroubleshoot(w, name, by) {
    const pc = w.pcs && w.pcs[name], c = client(w, name), found = [];
    if (!pc) return { found };
    const s = SEC.svcBy(pc, 'wuauserv');
    if (s && s.start === 'Disabled') { SEC.svcSetStart(w, name, 'wuauserv', 'Manual', by); SEC.svcStart(w, name, 'wuauserv', by); found.push({ what: 'Windows Update service is disabled', fixed: true, how: 'Set its startup type back to Manual (Trigger Start) and started it.' }); }
    else if (s && s.status !== 'Running') { SEC.svcStart(w, name, 'wuauserv', by); found.push({ what: 'Windows Update service wasn\'t running', fixed: true, how: 'Started it.' }); }
    const b = SEC.svcBy(pc, 'BITS');
    if (b && b.start === 'Disabled') { SEC.svcSetStart(w, name, 'BITS', 'Automatic (Delayed Start)', by); SEC.svcStart(w, name, 'BITS', by); found.push({ what: 'Background Intelligent Transfer Service is disabled', fixed: true, how: 'Set it back to Automatic (Delayed Start) and started it.' }); }
    if (c && c.paused > Date.now()) found.push({ what: 'Updates are paused', fixed: false, how: 'Someone paused updates on purpose, so the troubleshooter left it. Press Resume updates in Windows Update.' });
    return { found };
  }
  // What Settings > Windows Update shows on this PC.
  function pcView(w, name) {
    const c = client(w, name); if (!c) return null;
    const list = updates(w).filter(u => applies(u, c));
    return {
      client: c, reporting: reporting(w, name), paused: c.paused > Date.now() ? c.paused : 0, active: c.active,
      pending: list.filter(u => c.pending[u.id]),
      history: list.filter(u => c.installed[u.id]).sort((a, b) => c.installed[b.id] - c.installed[a.id]).map(u => ({ u, t: c.installed[u.id] })),
      // Uninstall updates lists Windows updates (not Defender definitions, the MSRT or drivers: drivers roll back in Device Manager).
      removable: list.filter(u => c.installed[u.id] && u.id !== 'def' && !/^msrt/.test(u.id) && !u.driver).sort((a, b) => c.installed[b.id] - c.installed[a.id]),
    };
  }
  // Restart now: whatever was waiting for a restart finishes installing. Returns the update ids.
  function pcRestart(w, name) {
    const c = client(w, name); if (!c) return [];
    const got = Object.keys(c.pending), now = Date.now();
    for (const id of got) c.installed[id] = now;
    c.pending = {}; c.boot = now;
    for (const id of got) onInstall(w, c.name, upd(w, id));
    return got;
  }

  // ---------------- DC01's own updates (it's patched in its own maintenance window, not by WSUS) ----------------
  function serverFixes(w) {
    const x = X(w);
    return [{ kb: 'KB5089016', desc: 'Security Update', t: x.pt0 + 5 * DAY }, { kb: 'KB5089018', desc: 'Update', t: x.pt0 + 5 * DAY }, { kb: 'KB5087744', desc: 'Update', t: x.pt0 - 20 * DAY }];
  }

  // ---------------- story (ticket setup / after) ----------------
  const SC = {};
  const setA = (u, g, action, deadline) => { if (action) u.approvals[g] = { action, deadline: deadline == null ? null : deadline, t: Date.now(), by: 'story' }; else delete u.approvals[g]; u.declined = false; };
  // t46: this month's updates arrived on Patch Tuesday. OFFICE-PC-02 stopped reporting 9 days ago.
  SC.patchDay = (w) => {
    ensure(w); const x = X(w);
    for (const u of x.updates) if (u.month === 'cur' && u.id !== 'def') { u.approvals = {}; u.declined = false; }
    const pc = w.pcs && w.pcs[SPROUT];
    if (pc) { const s = SEC.svcBy(SEC.pcExtras(pc), 'wuauserv'); s.start = 'Disabled'; s.status = 'Stopped'; s.pid = 0; }
    x.clients[SPROUT].last = Math.min(x.clients[SPROUT].last, Date.now() - 9 * DAY);
  };
  // t46 done right: Pilot gets everything from Patch Tuesday, with a deadline in a week.
  SC.pilotOn = (w) => {
    const x = X(w), dl = deadlineAt('week');
    for (const id of ['lcu', 'net', 'msrt', 'prn']) setA(upd(w, id), 'Pilot', 'install', dl);
    checkInAll(w);
  };
  // t47: the kitchen PC (in Pilot) got the printing update, and every order since sticks in the queue.
  SC.printerJam = (w) => {
    ensure(w); const c = client(w, BAKERY);
    if (!c.installed[BAD]) c.installed[BAD] = Date.now() - 2 * HOUR;
    const pr = kitchenPr(w), now = Date.now(); if (!pr) return;
    pr.queue = pr.queue.filter(j => !ORDERS.some(o => o[0] === j.id));
    for (const [id, doc, size, ago] of ORDERS) pr.queue.push({ id, doc, owner: 'bhoneypaw', pages: 1, size, t: now - ago * MIN, status: '' });
    breakPrinter(w);
  };
  // t47 done right: the bad update is set to "Approved for Removal" for Pilot and gone from the kitchen PC; the rest goes to everyone.
  SC.printerFixed = (w) => {
    const c = client(w, BAKERY), u = upd(w, BAD);
    u.approvals = {}; setA(u, 'Pilot', 'remove');
    delete c.installed[BAD]; delete c.pending[BAD];
    fixPrinter(w);
    for (const id of ['lcu', 'net', 'msrt']) setA(upd(w, id), ALL, 'install', null);
    checkInAll(w);
  };
  // t48: an out-of-band security update came out this morning, for a bug attackers already use.
  SC.oobOn = (w) => {
    ensure(w); const x = X(w);
    if (!x.updates.some(u => u.id === 'oob')) { x.updates.push(oobUpdate(x.ym)); x.syncs.unshift({ t: Date.now() - 2 * HOUR, result: 'Succeeded', n: 1, type: 'Manual' }); }
    x.oob = true;
  };
  // t48 done right: approved for All Computers with a deadline of today, and Sprout's PC talks to WSUS again.
  SC.oobDone = (w) => {
    setA(upd(w, 'oob'), ALL, 'install', Date.now());
    const pc = w.pcs && w.pcs[SPROUT];
    if (pc) { const s = SEC.svcBy(SEC.pcExtras(pc), 'wuauserv'); if (s.start === 'Disabled') s.start = 'Manual'; s.status = 'Running'; }
    checkInAll(w);
  };

  // ---------------- friendly names in the ticket notes ----------------
  const kbName = (w, key) => { const u = X(w).updates.find(x => x.key === key); return u ? (u.kb ? 'KB' + u.kb : u.title) : key.toUpperCase(); };
  // The ticket notes and labels: tickets.js loads after this file, so ch/ch16.js calls WSUS.hooks(TICKETS).
  let hooked = false;
  function hooks(TK) {
    if (hooked || !TK || !TK.addLabel || !TK.addNote) return;
    hooked = true;
    TK.addLabel((w, id) => {
      let m;
      if (id === 'wsus:updates') return 'the updates list in Update Services';
      if (id === 'wsus:computers') return 'the computers in Update Services';
      if (id === 'wsus:sync') return 'a WSUS synchronization';
      if ((m = id.match(/^wsus:(approve|decline|report):(.+)$/))) return w.wsus ? (m[1] === 'report' ? `the status of ${kbName(w, m[2])}` : `${kbName(w, m[2])} in WSUS`) : m[2];
      if ((m = id.match(/^pc:([^:]+):updates$/))) return `Windows Update on ${m[1]}`;
      if ((m = id.match(/^pc:([^:]+):kb:(.+)$/))) return `${w.wsus ? kbName(w, m[2]) : m[2]} on ${m[1]}`;
      if ((m = id.match(/^pc:([^:]+):wupause$/))) return `Pause updates on ${m[1]}`;
      if ((m = id.match(/^pc:([^:]+):activehours$/))) return `active hours on ${m[1]}`;
      return null;
    });
    TK.addNote((w, e, n) => {
      const id = String(e.id); let m;
      if ((m = id.match(/^wsus:approve:(.+)$/))) {
        const [g, act, dl] = String(e.d).split('|'), kb = w.wsus ? kbName(w, m[1]) : m[1];
        if (act === 'none') return `Set ${kb} to Not approved for ${g} in WSUS.`;
        return `Approved ${kb} for ${act === 'remove' ? 'removal' : 'install'} on ${g}${dl ? `, deadline ${fmtDate(+dl)}` : ''} in WSUS.`;
      }
      if ((m = id.match(/^wsus:decline:(.+)$/))) return `Declined ${w.wsus ? kbName(w, m[1]) : m[1]} in WSUS.`;
      if ((m = id.match(/^pc:([^:]+):kb:(.+)$/))) return `Uninstalled ${w.wsus ? kbName(w, m[2]) : m[2]} from ${m[1]} (Settings > Windows Update > Update history > Uninstall updates).`;
      if ((m = id.match(/^pc:([^:]+):wupause$/))) return e.d === 'resume' ? `Resumed updates on ${m[1]}.` : `Paused updates on ${m[1]} for ${e.d}.`;
      if ((m = id.match(/^pc:([^:]+):activehours$/))) return `Set active hours on ${m[1]} to ${e.d}.`;
      return null;
    });
  }

  // ================================================================
  // PowerShell: the UpdateServices module (on the WSUS server) and Get-HotFix
  // ================================================================
  const PSL = window.PS && window.PS.lib;
  if (PSL) {
    const { def, P, PSError, hide, list, str, isObj } = PSL;
    const W = ctx => ensure(SEC.ensure(ctx.w));
    const guid = s => { const h = hash(s).toString(16).padStart(8, '0'), g = hash(s + '#').toString(16).padStart(8, '0'); return `${h}-${g.slice(0, 4)}-4${g.slice(5, 8)}-a${h.slice(1, 4)}-${g}${h.slice(0, 4)}`; };
    const pick = (v, opts, pname, dflt) => {
      if (v === undefined || v === null || v === '') return dflt;
      const hit = opts.find(o => lc(o) === lc(str(v)));
      if (!hit) throw new PSError(`Cannot bind parameter '${pname}'. Cannot convert value "${str(v)}" to type. Error: "Unable to match the identifier name ${str(v)} to a valid enumerator name. Specify one of the following enumerator names and try again: ${opts.join(', ')}"`, 'InvalidArgument');
      return hit;
    };
    function updObj(w, u) {
      const s = summary(w, u);
      const inner = { Title: u.title, KnowledgebaseArticles: u.kb ? [u.kb] : [], UpdateClassificationTitle: u.cls, MsrcSeverity: u.sev || 'Unspecified', CreationDate: new Date(u.released), ArrivalDate: new Date(u.synced),
        IsDeclined: u.declined, IsApproved: Object.keys(u.approvals).length > 0, Description: u.desc, CveIds: u.cves.slice(), Name: u.title };
      const v = { Title: u.title, Classification: u.cls, InstalledOrNotApplicablePercentage: s.pct, Approved: approvedLabel(u), ComputersNeedingThisUpdate: s.need, ComputersInstalledOrNotApplicable: s.ok,
        ComputersWithNoStatus: s.nostatus, ComputersWithErrors: 0, MsrcNumbers: u.cves.slice(), Removable: !!u.removable, RestartBehavior: u.restart === 'Never' ? 'NeverReboots' : 'CanRequestReboot', Update: inner, UpdateId: guid(u.key) };
      hide(v, '__wsusUpd', u.id); hide(v, '__type', 'WsusUpdate'); hide(v, '__table', ['Title', 'Classification', 'InstalledOrNotApplicablePercentage', 'Approved']);
      return v;
    }
    const updFrom = (w, v) => {
      if (isObj(v) && v.__wsusUpd) return upd(w, v.__wsusUpd);
      throw new PSError(`Cannot bind parameter 'Update'. Cannot convert the "${str(v)}" value of type "System.String" to type "Microsoft.UpdateServices.Commands.WsusUpdate".`, 'InvalidArgument',
        "Pipe updates in from Get-WsusUpdate: Get-WsusUpdate | Where-Object { $_.Update.Title -like '*KB5091980*' } | Approve-WsusUpdate ...");
    };
    const groupArg = (a, cmd) => {
      if (a.TargetGroupName === undefined) throw new PSError(`Cannot process command because of one or more missing mandatory parameters: TargetGroupName.`, 'InvalidArgument', `${cmd} ... -TargetGroupName 'Pilot'   (groups: ${groupNames().join(', ')})`);
      const g = groupBy(str(a.TargetGroupName));
      if (!g) throw new PSError(`The computer target group '${str(a.TargetGroupName)}' was not found on the WSUS server.`, 'ObjectNotFound', `Groups on DC01: ${groupNames().join(', ')}`);
      return g;
    };
    const serverCheck = a => { if (a.UpdateServer !== undefined && isObj(a.UpdateServer) && a.UpdateServer.Name && lc(a.UpdateServer.Name) !== 'dc01') throw new PSError('That WSUS server is not reachable.', 'ConnectionError'); };

    def('Get-WsusServer', { params: { Name: P('string', 0), PortNumber: P('int'), UseSsl: P('switch') },
      syn: 'Get-WsusServer [[-Name] <server>] [-PortNumber 8530] [-UseSsl]',
      desc: 'Connects to a WSUS server (this one, DC01, if you don\'t name one). Other WSUS cmdlets can take it with -UpdateServer.',
      ex: ['Get-WsusServer', 'Get-WsusServer -Name DC01 -PortNumber 8530'],
      run: (ctx, a) => {
        if (a.Name !== undefined && !/^(dc01|dc01\.mochi\.local|localhost|\.)$/i.test(str(a.Name))) throw new PSError(`The remote name could not be resolved: '${str(a.Name)}'`, 'ObjectNotFound', 'The WSUS server here is DC01.');
        if (a.PortNumber !== undefined && +a.PortNumber !== 8530) throw new PSError(`Unable to connect to the remote server (port ${a.PortNumber}).`, 'ConnectionError', 'WSUS listens on port 8530 (HTTP) here. 8531 is the usual HTTPS port, but it isn\'t set up.');
        const v = { Name: 'DC01', PortNumber: 8530, ServerProtocolVersion: '1.20', Version: '10.0.26100.1', UseSecureConnection: false, WebServiceUrl: 'http://DC01.mochi.local:8530/ApiRemoting30/WebService.asmx' };
        hide(v, '__type', 'UpdateServer'); return [v];
      } });

    def('Get-WsusUpdate', { params: { Classification: P('string'), Approval: P('string'), Status: P('string'), UpdateId: P('string'), RevisionNumber: P('int'), UpdateServer: P('any') },
      syn: 'Get-WsusUpdate [-Classification All|Critical|Security|WSUS] [-Approval AnyExceptDeclined|Approved|Unapproved|Declined] [-Status Any|Needed|FailedOrNeeded|InstalledOrNotApplicable|NoStatus]',
      desc: 'Lists the updates WSUS knows. Pipe them into Approve-WsusUpdate or Deny-WsusUpdate. Each one has an Update property with its Title, KB number and severity.',
      ex: ['Get-WsusUpdate -Approval Unapproved -Status FailedOrNeeded', "Get-WsusUpdate -Classification Security | Format-List Title, Approved, InstalledOrNotApplicablePercentage", "Get-WsusUpdate | Where-Object { $_.Update.Title -like '*KB5091980*' }"],
      run: (ctx, a) => {
        serverCheck(a);
        const w = W(ctx);
        const cls = pick(a.Classification, ['All', 'Critical', 'Security', 'WSUS'], 'Classification', 'All');
        const appr = pick(a.Approval, ['AnyExceptDeclined', 'Any', 'Approved', 'Unapproved', 'Declined'], 'Approval', 'AnyExceptDeclined');
        const st = pick(a.Status, ['Any', 'Needed', 'FailedOrNeeded', 'InstalledOrNotApplicableOrNoStatus', 'Failed', 'InstalledOrNotApplicable', 'NoStatus'], 'Status', 'Any');
        look(w, 'updates', ctx.by || 'ps');
        let us = updates(w);
        if (cls === 'Critical') us = us.filter(u => u.cls === 'Critical Updates');
        if (cls === 'Security') us = us.filter(u => u.cls === 'Security Updates');
        if (cls === 'WSUS') us = [];
        us = us.filter(u => appr === 'Any' ? true : appr === 'Declined' ? u.declined : u.declined ? false : appr === 'Approved' ? Object.keys(u.approvals).length > 0 : appr === 'Unapproved' ? !Object.keys(u.approvals).length : true);
        us = us.filter(u => {
          if (st === 'Any') return true;
          const s = summary(w, u);
          return st === 'Needed' || st === 'FailedOrNeeded' ? s.need > 0 : st === 'Failed' ? false : st === 'NoStatus' ? s.nostatus > 0 : st === 'InstalledOrNotApplicable' ? s.ok > 0 : s.ok + s.nostatus > 0;
        });
        if (a.UpdateId !== undefined) us = us.filter(u => lc(guid(u.key)) === lc(str(a.UpdateId)));
        if (!us.length && cls === 'Critical') ctx.tip && ctx.tip('-Classification Critical means the "Critical Updates" classification: non-security bug fixes. Security fixes are -Classification Security.');
        return us.sort((x, y) => y.released - x.released || x.title.localeCompare(y.title)).map(u => updObj(w, u));
      } });

    def('Approve-WsusUpdate', { params: { Update: P('any', 0), Action: P('string'), TargetGroupName: P('string'), UpdateServer: P('any') }, pipe: 'Update',
      syn: "Get-WsusUpdate ... | Approve-WsusUpdate -Action Install|Uninstall|NotApproved -TargetGroupName <group>",
      desc: 'Approves updates for a computer group. Install = Approved for Install, Uninstall = Approved for Removal, NotApproved takes the approval away. It can\'t set a deadline: do that in the Update Services console.',
      ex: ["Get-WsusUpdate -Classification Security -Approval Unapproved | Approve-WsusUpdate -Action Install -TargetGroupName 'Pilot'", "Get-WsusUpdate | Where-Object { $_.Update.Title -like '*KB5091980*' } | Approve-WsusUpdate -Action NotApproved -TargetGroupName 'Pilot'"],
      run: (ctx, a) => {
        serverCheck(a);
        const w = W(ctx);
        if (a.Update === undefined) throw new PSError('Cannot process command because of one or more missing mandatory parameters: Update.', 'InvalidArgument', "Pipe updates in: Get-WsusUpdate ... | Approve-WsusUpdate -Action Install -TargetGroupName 'Pilot'");
        if (a.Action === undefined) throw new PSError('Cannot process command because of one or more missing mandatory parameters: Action.', 'InvalidArgument', '-Action Install, -Action Uninstall (Approved for Removal) or -Action NotApproved');
        const act = pick(a.Action, ['Install', 'Uninstall', 'NotApproved', 'All'], 'Action');
        if (act === 'All') throw new PSError('-Action All is not something Mochi Co. uses.', 'InvalidArgument', 'Use Install, Uninstall or NotApproved.');
        const g = groupArg(a, 'Approve-WsusUpdate'), u = updFrom(w, a.Update);
        const r = approve(w, u, g, act === 'Install' ? 'install' : act === 'Uninstall' ? 'remove' : null, null, ctx.by || 'ps');
        if (r.err === 'noremove') throw new PSError(`The update '${u.title}' can't be uninstalled through WSUS.`, 'InvalidOperation', 'Only updates with Removable = True can be Approved for Removal. Use -Action NotApproved to stop it spreading.');
        if (act === 'Install' && (u.preview || u.driver)) ctx.tip && ctx.tip(`Heads up: ${u.preview ? 'that was a preview update (an optional early test release)' : 'that was a driver'}. Most offices leave those unapproved.`);
        return [];
      } });

    def('Deny-WsusUpdate', { params: { Update: P('any', 0), UpdateServer: P('any') }, pipe: 'Update',
      syn: 'Get-WsusUpdate ... | Deny-WsusUpdate',
      desc: 'Declines updates: WSUS stops offering them and hides them from the default views. It does NOT uninstall them from PCs that already have them.',
      ex: ["Get-WsusUpdate | Where-Object { $_.Update.Title -like '*Preview*' } | Deny-WsusUpdate"],
      run: (ctx, a) => {
        serverCheck(a);
        const w = W(ctx);
        if (a.Update === undefined) throw new PSError('Cannot process command because of one or more missing mandatory parameters: Update.', 'InvalidArgument', 'Pipe updates in from Get-WsusUpdate.');
        const u = updFrom(w, a.Update);
        decline(w, u, ctx.by || 'ps');
        if (u.cls === 'Security Updates') ctx.tip && ctx.tip('You declined a security update. PCs will never get that fix from WSUS. To undo it, approve it again (that un-declines it).');
        return [];
      } });

    function compObj(w, c) {
      const v = { FullDomainName: fqdn(c.name), IPAddress: ipOf(c.name), OSDescription: 'Windows 11 Pro', LastReportedStatusTime: new Date(c.last), LastSyncTime: new Date(c.last), RequestedTargetGroupName: c.group,
        ComputerTargetGroups: [c.group, ALL], Make: 'Mochi Hardware', OSArchitecture: 'AMD64', ClientVersion: '10.0.26100.1' };
      hide(v, '__type', 'WsusComputer'); hide(v, '__table', ['FullDomainName', 'IPAddress', 'OSDescription', 'LastReportedStatusTime']);
      return v;
    }
    def('Get-WsusComputer', { params: { All: P('switch'), ComputerTargetGroups: P('list'), NameIncludes: P('string'), ComputerUpdateStatus: P('string'), IncludeDownstreamComputerTargets: P('switch'), UpdateServer: P('any') },
      syn: "Get-WsusComputer [-All] [-ComputerTargetGroups <group>] [-NameIncludes <text>] [-ComputerUpdateStatus Any|Needed|FailedOrNeeded|InstalledOrNotApplicable|NoStatus]",
      desc: 'Lists the computers that report to WSUS, and when each last reported. A computer that hasn\'t reported for days isn\'t getting updates!',
      ex: ["Get-WsusComputer -ComputerTargetGroups 'Pilot'", 'Get-WsusComputer -ComputerUpdateStatus FailedOrNeeded', "Get-WsusComputer | Sort-Object LastReportedStatusTime | Select-Object -First 3"],
      run: (ctx, a) => {
        serverCheck(a);
        const w = W(ctx);
        const st = pick(a.ComputerUpdateStatus, ['Any', 'Needed', 'FailedOrNeeded', 'InstalledOrNotApplicable', 'InstalledOrNotApplicableOrNoStatus', 'Failed', 'NoStatus'], 'ComputerUpdateStatus', 'Any');
        look(w, 'computers', ctx.by || 'ps');
        let cs = clients(w);
        if (a.ComputerTargetGroups !== undefined) {
          const gs = list(a.ComputerTargetGroups).map(str).map(g => { const x = groupBy(g); if (!x) throw new PSError(`The computer target group '${g}' was not found on the WSUS server.`, 'ObjectNotFound', `Groups on DC01: ${groupNames().join(', ')}`); return x; });
          cs = cs.filter(c => gs.includes(ALL) || gs.includes(c.group));
        }
        if (a.NameIncludes !== undefined) cs = cs.filter(c => lc(fqdn(c.name)).includes(lc(str(a.NameIncludes))));
        if (st !== 'Any') cs = cs.filter(c => { const s = compSummary(w, c); return /Needed/.test(st) ? s.approvedNeeded > 0 : st === 'NoStatus' ? s.nostatus > 0 : st === 'Failed' ? false : s.approvedNeeded === 0; });
        const stale = cs.filter(c => Date.now() - c.last > 7 * DAY);
        if (stale.length && ctx.tip) ctx.tip(`${stale.map(c => c.name).join(', ')} hasn't reported in ${Math.round((Date.now() - stale[0].last) / DAY)} days. Is its Windows Update service (wuauserv) running?`);
        return cs.sort((x, y) => x.name.localeCompare(y.name)).map(c => compObj(w, c));
      } });

    def('Get-HotFix', { params: { Id: P('list', 0), ComputerName: P('list'), Description: P('string') },
      syn: 'Get-HotFix [[-Id] <KBnnnnnnn>] [-ComputerName <computer>] [-Description <text>]',
      desc: 'Lists the Windows updates (hotfixes) installed on a computer, with the date each one went on.',
      ex: ['Get-HotFix -ComputerName BAKERY-PC-01', 'Get-HotFix -Id KB5091980 -ComputerName BAKERY-PC-01', 'Get-HotFix | Sort-Object InstalledOn -Descending'],
      run: (ctx, a) => {
        const w = W(ctx), out = [];
        const names = a.ComputerName === undefined ? ['DC01'] : list(a.ComputerName).map(str).map(n => /^(\.|localhost)$/i.test(n) ? 'DC01' : n.toUpperCase().replace(/\.MOCHI\.LOCAL$/, ''));
        for (const n of names) {
          let rows;
          if (n === 'DC01') rows = serverFixes(w);
          else {
            const c = client(w, n);
            if (!c) throw new PSError('The RPC server is unavailable. (Exception from HRESULT: 0x800706BA)', 'ConnectionError', `No computer called ${n}. Computers: ${clients(w).map(x => x.name).join(', ')}`);
            checkIn(w, n);
            rows = updates(w).filter(u => c.installed[u.id] && u.kb && !/^(msrt|def)/.test(u.id)).map(u => ({ kb: 'KB' + u.kb, desc: u.cls === 'Security Updates' ? 'Security Update' : 'Update', t: c.installed[u.id] }));
          }
          SEC.read(w, `pc:${n}:updates`, ctx.by || 'ps');
          let rs = rows.slice().sort((x, y) => x.t - y.t);
          if (a.Id !== undefined) {
            const ids = list(a.Id).map(str).map(x => x.toUpperCase().replace(/^(?!KB)/, 'KB'));
            rs = rs.filter(r => ids.includes(r.kb));
            for (const id of ids) if (!rs.some(r => r.kb === id)) ctx.printError ? ctx.printError(new PSError(`Cannot find the requested hotfix on the '${n}' computer. Verify the input and run the command again.`, 'ObjectNotFound'), 'Get-HotFix') : null;
          }
          if (a.Description !== undefined) rs = rs.filter(r => PSL.wild(str(a.Description)).test(r.desc));
          for (const r of rs) {
            const d = new Date(r.t); d.setHours(0, 0, 0, 0);
            const v = { Source: n, Description: r.desc, HotFixID: r.kb, InstalledBy: 'NT AUTHORITY\\SYSTEM', InstalledOn: d };
            hide(v, '__type', 'QuickFixEngineering'); hide(v, '__table', ['Source', 'Description', 'HotFixID', 'InstalledBy', 'InstalledOn']);
            out.push(v);
          }
        }
        return out;
      } });

    const L = PSL;
    const at = L.HELP_INDEX.findIndex(x => /^  Other/.test(x));
    L.HELP_INDEX.splice(at < 0 ? L.HELP_INDEX.length - 3 : at, 0, '  Updates (WSUS)    Get-WsusServer  Get-WsusUpdate  Approve-WsusUpdate  Deny-WsusUpdate',
      '                    Get-WsusComputer  Get-HotFix');
  }

  window.WSUS = {
    seed, ensure, hooks, SC, ALL, UNASSIGNED, GROUPS, KB, BAD, BAKERY, SPROUT, ORDERS, DEADLINES, ACTIVE, STATUS_NAME, ACTION_NAME,
    clients, client, updates, upd, groupOf, groupNames, groupBy, membersOf, applies, ipOf, fqdn,
    effective, deadlineFor, isDue, approvedLabel, approvalText, reporting, status, summary, compSummary, printerBroken,
    checkIn, checkInAll, approve, decline, sync, look, lookReport, deadlineAt, endOfToday,
    pcLook, pcCheck, pcUninstall, pcPause, pcActive, pcTroubleshoot, pcView, pcRestart, serverFixes,
    fmtDay, fmtTime, fmtDate, agoText, patchTuesday, lastPT,
  };
})();
