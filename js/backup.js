// backup.js: Windows Server Backup on DC01 and the \\NAS01\Backups share (chapter 15, "Backup bakery").
// The model behind the Windows Server Backup and Shared Folders apps (apps/backup.js), plus the real PowerShell for them:
// the WindowsServerBackup module (Get-WBSummary, Get-WBBackupSet, Remove-WBBackupSet, Start-WBBackup, Start-WBFileRecovery...),
// wbadmin.exe, and the SmbShare cmdlets (Get-SmbShareAccess, Grant-/Revoke-/Block-SmbShareAccess) with -CimSession NAS01.
// Everything here only makes, checks and restores backups. Nothing attacks or opens anything.
//
// w.backup = { policy: { on, time, items, target, dest, vss }, disks: { 'E:': {present}, 'F:': {present} }, versions: [{ id, t, target, items, delta, kind, by, files? }],
//              jobs: [{ id, t, end, kind, target, items, status, code, msg, by, ver, rec }], recovers: [...], pending (GB changed since the last good backup),
//              nas: { server, name, path, desc, sharing, acl: [{ who, id, right, type }] }, made: { folder: t } }
// Change log ids: 'backup:messages' (read: the Messages list, Get-WBSummary, Get-WBJob), 'backup:versions' (read / delete),
// 'backup:schedule' (read / set / stop), 'backup:job' (run), 'backup:recover' (recover), 'file:<folder>' (restore), 'nas:share:backups' (read / grant / revoke / block / unblock / stop / create).
(function () {
  'use strict';
  const A = window.AD, SEC = window.SEC;
  const DAY = 86400000, HOUR = 3600000, MIN = 60000;
  const lc = s => String(s == null ? '' : s).trim().toLowerCase();
  const p2 = n => String(n).padStart(2, '0');
  const r2 = n => Math.round(n * 100) / 100;
  const clone = o => JSON.parse(JSON.stringify(o));
  const stamp = (w, id, op, by, d) => SEC.stamp(w, id, op, by || 'gui', d);
  const read = (w, id, by) => SEC.read(w, id, by || 'gui');

  // ---------- disks and items ----------
  const DISKS = {
    'E:': { label: 'Backup', cap: 931.39, disk: 'Disk 1', model: 'WD Elements 1TB USB 3.0', kind: 'Fixed Disk' },
    'F:': { label: 'OFFSITE', cap: 1863.01, disk: 'Disk 2', model: 'Seagate Expansion 2TB USB 3.0', kind: 'Removable Disk' },
  };
  const VOLS = { 'C:': { label: 'Local disk', cap: 126.45, used: 61.3 }, 'D:': { label: 'Data', cap: 499.87, used: 171.2 } };
  const ITEMS = [['bmr', 'Bare metal recovery'], ['sys', 'System state'], ['C:', 'Local disk (C:)'], ['D:', 'Data (D:)']];
  const FULL = ['bmr', 'sys', 'C:', 'D:'];
  const itemName = k => (ITEMS.find(x => x[0] === k) || [k, k])[1];
  const BASE = 241.62; // GB: the first full backup of the server (bare metal recovery, system state, C: and D:)
  const DELTA = 9.6;   // GB: about how much changes on the server in a day
  const NAS_PATH = '\\\\NAS01\\Backups';
  const ERR = {
    space: { code: '0x80070070', hr: 2147942512, msg: 'There is not enough space on the disk.' },
    gone: { code: '0x80780081', hr: 2155348097, msg: 'The backup storage location could not be found. The disk may be unplugged or turned off.' },
    denied: { code: '0x80070005', hr: 2147942405, msg: 'Access is denied.' },
    noshare: { code: '0x80070043', hr: 2147942467, msg: 'The network name cannot be found.' },
  };
  const isShare = t => /^\\\\/.test(String(t || ''));
  const tgtName = t => isShare(t) ? t : (DISKS[t] ? `${DISKS[t].label} (${t})` : t);
  const capOf = t => isShare(t) ? 3726.02 : (DISKS[t] ? DISKS[t].cap : 0);

  // ---------- time ----------
  // night(k): 9:00 PM, k days ago (the scheduled backup time).
  function night(k, now) { const d = new Date(now || Date.now()); d.setHours(21, 0, 0, 0); d.setDate(d.getDate() - k); return d.getTime(); }
  function nextRun(w) { const b = w.backup; if (!b.policy || !b.policy.on) return 0; const [h, m] = b.policy.time.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1); return d.getTime(); }
  // wbadmin version identifiers are in UTC: MM/DD/YYYY-HH:MM
  function verId(t) { const d = new Date(t); return `${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}/${d.getUTCFullYear()}-${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; }
  function when(t) { const d = new Date(t), h = d.getHours(); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${h % 12 || 12}:${p2(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`; }
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = t => DAYS[new Date(t).getDay()];
  const deltaFor = k => r2(8.9 + ((k * 37) % 15) / 10);
  const fmtGB = n => n >= 1000 ? (n / 1024).toFixed(2) + ' TB' : n.toFixed(2) + ' GB';

  // ---------- seed (a healthy server: nightly backups to E: for the last 14 nights) ----------
  function healthy(w) {
    const b = w.backup;
    b.policy = { on: true, time: '21:00', items: FULL.slice(), target: 'E:', dest: 'volume', vss: 'copy' };
    b.versions = []; b.jobs = [];
    for (let k = 14; k >= 1; k--) addNight(w, k, true);
    b.pending = DELTA;
  }
  function addNight(w, k, ok, by) {
    const b = w.backup, t = night(k);
    const job = { id: 'j' + b.next++, t, end: t + 14 * MIN + (k % 5) * MIN, kind: 'sched', target: 'E:', items: FULL.slice(), status: ok ? 'ok' : 'fail', by: by || 'story' };
    if (ok) { const v = { id: 'v' + b.next++, t, target: 'E:', items: FULL.slice(), delta: deltaFor(k), kind: 'sched', by: by || 'story' }; b.versions.push(v); job.ver = v.id; }
    else Object.assign(job, { code: ERR.space.code, msg: ERR.space.msg, end: t + 2 * MIN });
    b.jobs.push(job);
    return job;
  }
  function seed(w) {
    w.backup = { v: 1, next: 1, policy: null, disks: { 'E:': { present: true }, 'F:': { present: false } }, versions: [], jobs: [], recovers: [], pending: DELTA, perf: 'normal', made: {},
      nas: { server: 'NAS01', name: 'Backups', path: 'D:\\Backups', desc: 'Weekly copy of DC01 backups', sharing: true,
        acl: [{ who: 'MOCHI\\svc-backup', id: 'svc-backup', right: 'Change', type: 'Allow' }, { who: 'BUILTIN\\Administrators', id: 'g:administrators', right: 'Read', type: 'Allow' }] } };
    healthy(w);
    return w;
  }
  // The real built-in group. Windows Server Backup needs Administrators or Backup Operators to run.
  function ensureGroup(w) {
    if (!w || !w.objects || A.findGroup(w, 'Backup Operators')) return;
    const t = Date.now() - 900 * DAY;
    w.objects.push({ id: 'g:backup operators', type: 'group', name: 'Backup Operators', sam: 'Backup Operators', parent: A.OU.builtin, scope: 'DomainLocal', category: 'Security',
      desc: 'Backup Operators can override security restrictions for the sole purpose of backing up or restoring files', members: [], sys: true,
      guid: '5b1d0e94-0c11-4a7e-9d2f-551b0c0a5e51', sid: 'S-1-5-32-551', created: t, modified: t });
  }
  function ensure(w) {
    if (!w) return w;
    if (!w.backup) seed(w);
    ensureGroup(w);
    return w;
  }

  // ---------- lookups ----------
  const versionsOn = (w, tgt) => ensure(w).backup.versions.filter(v => !tgt || v.target === tgt).sort((a, b) => a.t - b.t);
  function versionById(w, id) { ensure(w); return w.backup.versions.find(v => v.id === id || verId(v.t) === id) || null; }
  function used(w, tgt) { const vs = versionsOn(w, tgt); if (!vs.length) return 0; return r2(BASE + vs.slice(1).reduce((s, v) => s + v.delta, 0)); }
  function free(w, tgt) { return r2(Math.max(0, capOf(tgt) - used(w, tgt))); }
  function lastJob(w, filter) { const js = ensure(w).backup.jobs.filter(j => j.kind === 'sched' || j.kind === 'once').filter(filter || (() => true)); return js.length ? js.reduce((a, b) => (b.t >= a.t ? b : a)) : null; }
  function lastGood(w, tgt) { return lastJob(w, j => j.status === 'ok' && (!tgt || j.target === tgt)); }
  function diskPresent(w, t) { return !!(w.backup.disks[t] && w.backup.disks[t].present); }
  function targets(w) { return Object.keys(DISKS).filter(t => diskPresent(w, t)); }
  function messages(w, days) {
    const since = Date.now() - (days || 7) * DAY;
    return ensure(w).backup.jobs.filter(j => j.t >= since).sort((a, b) => b.t - a.t);
  }
  function jobTitle(j) { return j.kind === 'sched' ? 'Backup' : j.kind === 'once' ? 'Backup' : j.kind === 'recover-vol' ? 'Volume recovery' : 'File recovery'; }
  function jobDesc(j) { return j.status === 'ok' ? 'Successful' : j.status === 'warn' ? 'Completed with warnings' : 'Failed'; }

  // ---------- the backup catalog (what each backup holds) ----------
  const shareFolders = w => Object.keys(w.files || {}).filter(k => /^D:\\Shares\\/i.test(k));
  function fileAt(f, t) {
    if (f.hist && f.hist.length) { let e = null; for (const h of f.hist) if (h.t <= t) e = h; return e ? { name: f.name, size: e.size, t: e.t, ver: e.ver } : null; }
    return f.t <= t ? { name: f.name, size: f.size, t: f.t } : null;
  }
  // Folder -> files, as they were when the backup ran. Backups made while you play keep their own copy.
  function catalog(w, v) {
    if (v.files) return v.files;
    const out = {};
    for (const k of shareFolders(w)) {
      const list = [];
      for (const f of w.files[k].files) { const x = fileAt(f, v.t); if (x) list.push(x); }
      for (const r of (w.recycle || [])) if (r.folder === k && r.t > v.t) { const x = fileAt(r.file, v.t); if (x && !list.some(y => y.name === x.name)) list.push(x); }
      out[k] = list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return out;
  }
  function snapshot(w) { const out = {}; for (const k of shareFolders(w)) out[k] = w.files[k].files.map(f => { const x = fileAt(f, Infinity) || f; return { name: x.name, size: x.size, t: x.t, ver: x.ver }; }); return out; }
  const normPath = p => String(p || '').trim().replace(/^["']|["']$/g, '').replace(/\//g, '\\').replace(/\\+$/, '');
  function folderKey(w, p) { const k = Object.keys(w.files || {}).find(f => lc(f) === lc(normPath(p))); return k || null; }

  // ---------- schedule ----------
  function readSchedule(w, by) { ensure(w); read(w, 'backup:schedule', by); return w.backup.policy; }
  function setPolicy(w, spec, by) {
    ensure(w); const b = w.backup, old = b.policy || {};
    const items = (spec.items || old.items || FULL).slice();
    if (!items.length) return { error: 'Select at least one item to back up.' };
    const target = spec.target || old.target || 'E:';
    if (!isShare(target) && !diskPresent(w, target)) return { error: `${target} isn't connected to this server.` };
    const p = { on: true, time: spec.time || old.time || '21:00', items, target, dest: spec.dest || old.dest || 'volume', vss: spec.vss || old.vss || 'copy' };
    const ch = [];
    if (!old.on) ch.push('turned on');
    if (old.time !== p.time) ch.push('time ' + p.time);
    if ((old.items || []).slice().sort().join() !== items.slice().sort().join()) ch.push('items: ' + items.map(itemName).join(', '));
    if (old.target !== p.target) ch.push('destination ' + tgtName(p.target));
    if (old.vss !== p.vss) ch.push(p.vss === 'full' ? 'VSS full backup' : 'VSS copy backup');
    b.policy = p;
    if (ch.length) stamp(w, 'backup:schedule', 'set', by, ch.join('; '));
    return { ok: true, changed: ch };
  }
  function stopPolicy(w, by) {
    ensure(w); const b = w.backup;
    if (!b.policy || !b.policy.on) return false;
    b.policy.on = false;
    stamp(w, 'backup:schedule', 'stop', by);
    return true;
  }

  // ---------- shares on NAS01 ----------
  const SPECIAL = {
    everyone: { id: 'everyone', who: 'Everyone' },
    'authenticated users': { id: 'authenticated users', who: 'NT AUTHORITY\\Authenticated Users' },
    'nt authority\\authenticated users': { id: 'authenticated users', who: 'NT AUTHORITY\\Authenticated Users' },
  };
  const BROAD = ['everyone', 'authenticated users', 'g:domain users', 'g:users', 'g:domain computers'];
  function account(w, name) {
    let s = String(name == null ? '' : name).trim(); if (!s) return null;
    if (SPECIAL[lc(s)]) return Object.assign({}, SPECIAL[lc(s)]);
    s = s.replace(/^(mochi|mochi\.local|builtin|nas01)\\/i, '');
    if (SPECIAL[lc(s)]) return Object.assign({}, SPECIAL[lc(s)]);
    const o = A.resolve(w, s, ['user', 'group', 'computer']);
    if (!o) return null;
    const pre = o.type === 'group' && /^cn=builtin,/i.test(o.parent) ? 'BUILTIN\\' : 'MOCHI\\';
    return { id: o.id, who: pre + (o.type === 'user' ? o.sam : o.name) };
  }
  // Everyone who an entry covers, as user ids (groups are expanded; Everyone covers every user).
  function expand(w, id, seen) {
    seen = seen || new Set(); if (seen.has(id)) return []; seen.add(id);
    if (id === 'everyone' || id === 'authenticated users') return w.objects.filter(o => o.type === 'user' && o.enabled).map(o => o.id);
    const o = A.byId(w, id); if (!o) return [];
    if (o.type === 'group') return o.members.flatMap(m => expand(w, m, seen));
    return o.type === 'user' ? [o.id] : [];
  }
  const WRITE = ['Full', 'Change'];
  // The user accounts that can write to (or read) \\NAS01\Backups, after Deny entries.
  function shareUsers(w, rights) {
    const n = ensure(w).backup.nas; if (!n.sharing) return [];
    const allow = new Set(), deny = new Set();
    for (const e of n.acl) {
      if (e.type === 'Deny') { for (const u of expand(w, e.id)) deny.add(u); continue; }
      if (rights.includes(e.right)) for (const u of expand(w, e.id)) allow.add(u);
    }
    return [...allow].filter(u => !deny.has(u));
  }
  const writers = w => shareUsers(w, WRITE);
  const readers = w => shareUsers(w, ['Full', 'Change', 'Read']);
  const broadEntries = w => ensure(w).backup.nas.acl.filter(e => e.type === 'Allow' && BROAD.includes(e.id));
  function shareRead(w, by) { ensure(w); read(w, 'nas:share:backups', by); return w.backup.nas; }
  function shareGrant(w, name, right, by) {
    ensure(w); const n = w.backup.nas;
    if (!n.sharing) return { error: 'noshare' };
    const ac = account(w, name); if (!ac) return { error: 'account' };
    const r = { full: 'Full', change: 'Change', read: 'Read' }[lc(right)]; if (!r) return { error: 'right' };
    const e = n.acl.find(x => x.id === ac.id && x.type === 'Allow');
    if (e) { if (e.right === r) return { ok: true, same: true }; e.right = r; } else n.acl.push({ who: ac.who, id: ac.id, right: r, type: 'Allow' });
    stamp(w, 'nas:share:backups', 'grant', by, `${ac.who}|${r}`);
    return { ok: true };
  }
  function shareRevoke(w, name, by) {
    ensure(w); const n = w.backup.nas;
    if (!n.sharing) return { error: 'noshare' };
    const ac = account(w, name) || { id: lc(name), who: String(name) };
    const before = n.acl.length; n.acl = n.acl.filter(x => x.id !== ac.id);
    if (n.acl.length === before) return { ok: true, same: true };
    stamp(w, 'nas:share:backups', 'revoke', by, ac.who);
    return { ok: true };
  }
  function shareBlock(w, name, by) {
    ensure(w); const n = w.backup.nas;
    if (!n.sharing) return { error: 'noshare' };
    const ac = account(w, name); if (!ac) return { error: 'account' };
    if (n.acl.some(x => x.id === ac.id && x.type === 'Deny')) return { ok: true, same: true };
    n.acl.push({ who: ac.who, id: ac.id, right: 'Full', type: 'Deny' });
    stamp(w, 'nas:share:backups', 'block', by, ac.who);
    return { ok: true };
  }
  function shareUnblock(w, name, by) {
    ensure(w); const n = w.backup.nas;
    const ac = account(w, name) || { id: lc(name), who: String(name) };
    const before = n.acl.length; n.acl = n.acl.filter(x => !(x.id === ac.id && x.type === 'Deny'));
    if (n.acl.length !== before) stamp(w, 'nas:share:backups', 'unblock', by, ac.who);
    return { ok: true };
  }
  // The Share Permissions tab's OK / Apply: the whole list at once, stamped one change per account.
  function shareSetAcl(w, acl, by) {
    ensure(w); const n = w.backup.nas; if (!n.sharing) return { error: 'noshare' };
    const key = e => `${e.type}|${e.right}`;
    const ids = [...new Set(n.acl.map(e => e.id).concat(acl.map(e => e.id)))];
    let changed = 0;
    for (const id of ids) {
      const was = n.acl.filter(e => e.id === id).map(key).sort().join(), now = acl.filter(e => e.id === id).map(key).sort().join();
      if (was === now) continue;
      const who = (acl.find(e => e.id === id) || n.acl.find(e => e.id === id)).who;
      const ne = acl.filter(e => e.id === id);
      if (!ne.length) stamp(w, 'nas:share:backups', 'revoke', by, who);
      else if (ne.some(e => e.type === 'Deny')) stamp(w, 'nas:share:backups', 'block', by, who);
      else stamp(w, 'nas:share:backups', 'grant', by, `${who}|${ne[0].right}`);
      changed++;
    }
    n.acl = clone(acl);
    return { ok: true, changed };
  }
  function stopShare(w, by) {
    ensure(w); const n = w.backup.nas;
    if (!n.sharing) return false;
    n.sharing = false; n.acl = [];
    stamp(w, 'nas:share:backups', 'stop', by);
    return true;
  }
  function newShare(w, spec, by) {
    ensure(w); const n = w.backup.nas;
    if (n.sharing) return { error: 'exists' };
    const acl = [];
    const add = (names, right) => { for (const nm of names || []) { const ac = account(w, nm); if (!ac) return nm; acl.push({ who: ac.who, id: ac.id, right, type: 'Allow' }); } return null; };
    const bad = add(spec.full, 'Full') || add(spec.change, 'Change') || add(spec.read, 'Read');
    if (bad) return { error: 'account', name: bad };
    if (!acl.length) acl.push({ who: 'Everyone', id: 'everyone', right: 'Read', type: 'Allow' }); // New-SmbShare's default
    n.sharing = true; n.acl = acl; if (spec.desc != null) n.desc = spec.desc;
    stamp(w, 'nas:share:backups', 'create', by);
    return { ok: true };
  }
  // Can this server's Administrator write a backup to the share? (Backup Once > Remote shared folder)
  function adminCanWrite(w) { return writers(w).includes('administrator'); }

  // ---------- backups ----------
  function readMessages(w, by) { ensure(w); read(w, 'backup:messages', by); }
  function readVersions(w, by) { ensure(w); read(w, 'backup:versions', by); }
  // o: { kind: 'sched' | 'once', target, items, vss }
  function runBackup(w, o, by) {
    ensure(w); const b = w.backup; o = o || {};
    const pol = b.policy;
    const tgt = o.target || (pol && pol.target) || 'E:';
    const items = (o.items || (pol && pol.items) || FULL).slice();
    if (!items.length) return { error: 'Select at least one item to back up.' };
    const t = Date.now();
    const job = { id: 'j' + b.next++, t, end: t, kind: o.kind === 'sched' ? 'sched' : 'once', target: tgt, items, status: 'ok', by: by || 'gui', vss: o.vss || 'copy' };
    const fail = e => { Object.assign(job, { status: 'fail', code: e.code, msg: e.msg, end: t + MIN }); b.jobs.push(job); stamp(w, 'backup:job', 'run', by, `${tgt}|fail`); return job; };
    if (isShare(tgt)) {
      if (lc(tgt) !== lc(NAS_PATH) || !b.nas.sharing) return fail(ERR.noshare);
      if (!adminCanWrite(w)) return fail(ERR.denied);
    } else if (!DISKS[tgt] || !diskPresent(w, tgt)) return fail(ERR.gone);
    const first = isShare(tgt) || !versionsOn(w, tgt).length;
    const need = first ? BASE + (tgt === 'E:' ? 0 : b.pending) : (tgt === (pol && pol.target) ? b.pending : DELTA);
    const room = isShare(tgt) ? capOf(tgt) : free(w, tgt);
    if (room < need) return fail(ERR.space);
    if (isShare(tgt)) b.versions = b.versions.filter(v => v.target !== tgt); // a shared folder only ever holds the newest backup
    const v = { id: 'v' + b.next++, t, target: tgt, items, delta: first ? 0 : r2(need), kind: job.kind, by: by || 'gui', vss: job.vss, files: snapshot(w) };
    b.versions.push(v);
    job.ver = v.id; job.end = t + Math.round(need / 40 * MIN) + 2 * MIN;
    if (pol && tgt === pol.target) b.pending = 0.42;
    b.jobs.push(job);
    stamp(w, 'backup:job', 'run', by, `${tgt}|ok`);
    return job;
  }
  // o: { keep: n } | { oldest: true } | { ids: [...] }, and target (default E:)
  function deleteVersions(w, o, by) {
    ensure(w); const b = w.backup; o = o || {};
    const tgt = o.target || 'E:';
    const vs = versionsOn(w, tgt);
    let del = [];
    if (o.keep != null) del = vs.slice(0, Math.max(0, vs.length - Math.max(0, o.keep)));
    else if (o.oldest) del = vs.slice(0, 1);
    else if (o.ids) del = vs.filter(v => o.ids.includes(v.id));
    if (!del.length) return 0;
    for (const v of del) {
      const rest = versionsOn(w, tgt), i = rest.indexOf(v);
      if (i > 0 && rest[i + 1]) rest[i + 1].delta = r2(rest[i + 1].delta + v.delta); // the changes are still needed by the next backup
      b.versions = b.versions.filter(x => x !== v);
    }
    const first = versionsOn(w, tgt)[0]; if (first) first.delta = 0;
    stamp(w, 'backup:versions', 'delete', by, `${del.length}|${tgt}`);
    return del.length;
  }

  // ---------- recovery ----------
  function copyName(name, existing) {
    let n = 'Copy of ' + name, i = 2;
    while (existing.some(f => lc(f.name) === lc(n))) n = `Copy (${i++}) of ${name}`;
    return n;
  }
  function ensureFolder(w, p) {
    const k = folderKey(w, p); if (k) return k;
    w.files[p] = { files: [], snaps: [] };
    w.backup.made[p] = Date.now();
    return p;
  }
  // o: { ver, paths: ['D:\\Shares\\Office\\Q3 Budget.xlsx' or a folder], dest: null (original place) | 'D:\\Restore', conflict: 'copy' | 'overwrite' | 'skip', acl }
  function recoverFiles(w, o, by) {
    ensure(w); const b = w.backup;
    const v = versionById(w, o.ver); if (!v) return { error: 'There is no backup with that version.' };
    const cat = catalog(w, v);
    const dest = o.dest ? normPath(o.dest) : null;
    if (dest && !/^[cd]:(\\|$)/i.test(dest)) return { error: /^[ef]:/i.test(dest) ? 'You can\'t recover onto the backup disk. Pick a folder on C: or D:.' : 'Type a full folder path, like D:\\Restore.' };
    const results = [], touched = new Set();
    const put = (srcFolder, f, dstFolder) => {
      const k = ensureFolder(w, dstFolder), F = w.files[k];
      const have = F.files.find(x => lc(x.name) === lc(f.name));
      const copy = { name: f.name, size: f.size, t: f.t }; if (f.ver) copy.ver = f.ver;
      if (have) {
        if (o.conflict === 'skip') { results.push({ src: srcFolder + '\\' + f.name, dst: k, result: 'skipped' }); return; }
        if (o.conflict === 'overwrite') { F.files = F.files.filter(x => x !== have); F.files.push(copy); results.push({ src: srcFolder + '\\' + f.name, dst: k + '\\' + f.name, result: 'overwritten' }); touched.add(k); return; }
        copy.name = copyName(f.name, F.files);
      }
      F.files.push(copy); touched.add(k);
      results.push({ src: srcFolder + '\\' + f.name, dst: k + '\\' + copy.name, result: have ? 'copy' : 'recovered' });
    };
    for (const raw of o.paths || []) {
      const p = normPath(raw);
      const fk = Object.keys(cat).find(k => lc(k) === lc(p));
      if (fk) { // a whole folder
        const dst = dest ? dest + '\\' + fk.split('\\').pop() : fk;
        for (const f of cat[fk]) put(fk, f, dst);
        if (!cat[fk].length) ensureFolder(w, dst);
        if (dest) ensureFolder(w, dest);
        continue;
      }
      const i = p.lastIndexOf('\\'), folder = Object.keys(cat).find(k => lc(k) === lc(p.slice(0, i)));
      const f = folder && cat[folder].find(x => lc(x.name) === lc(p.slice(i + 1)));
      if (!f) return { error: `The item ${p} isn't in the backup from ${when(v.t)}.` };
      put(folder, f, dest || folder);
    }
    if (!results.length) return { error: 'Select the items to recover.' };
    const rec = { id: 'r' + b.next++, t: Date.now(), kind: 'file', ver: v.id, vt: v.t, paths: (o.paths || []).map(normPath), dest: dest || '(original location)', conflict: o.conflict || 'copy', by: by || 'gui', results };
    b.recovers.push(rec);
    b.jobs.push({ id: 'j' + b.next++, t: rec.t, end: rec.t + MIN, kind: 'recover-file', target: v.target, items: rec.paths, status: 'ok', by: by || 'gui', rec: rec.id });
    for (const k of touched) stamp(w, 'file:' + k, 'restore', by, 'wsb:' + rec.id);
    stamp(w, 'backup:recover', 'recover', by, rec.id);
    return { ok: true, rec };
  }
  // Volume recovery puts the WHOLE volume back the way it was (everything newer is lost). C: can't be done while Windows runs.
  function recoverVolume(w, o, by) {
    ensure(w); const b = w.backup;
    const v = versionById(w, o.ver); if (!v) return { error: 'There is no backup with that version.' };
    const vol = String(o.vol || '').toUpperCase().replace(/\\$/, '');
    if (vol === 'C:') return { error: 'Local disk (C:) holds the running copy of Windows, so it can\'t be recovered from inside Windows. That needs the Windows Recovery Environment (bare metal recovery).' };
    if (vol !== 'D:') return { error: `${vol || 'That'} isn't a volume in this backup.` };
    if (!v.items.includes('D:')) return { error: 'Data (D:) isn\'t in that backup.' };
    const cat = catalog(w, v);
    const rec = { id: 'r' + b.next++, t: Date.now(), kind: 'volume', ver: v.id, vt: v.t, vol, by: by || 'gui' };
    for (const k of Object.keys(w.files)) {
      if (!/^D:\\/i.test(k)) continue;
      if (cat[k]) { w.files[k].files = clone(cat[k]); stamp(w, 'file:' + k, 'restore', by, 'wsb-vol:' + rec.id); }
      else if (b.made[k] && b.made[k] > v.t) { delete w.files[k]; delete b.made[k]; stamp(w, 'file:' + k, 'restore', by, 'wsb-vol:' + rec.id); }
    }
    b.recovers.push(rec);
    b.jobs.push({ id: 'j' + b.next++, t: rec.t, end: rec.t + 26 * MIN, kind: 'recover-vol', target: v.target, items: [vol], status: 'ok', by: by || 'gui', rec: rec.id });
    stamp(w, 'backup:recover', 'recover', by, rec.id);
    return { ok: true, rec };
  }

  // ---------- change-log names and ticket notes (registered by js/ch/ch15.js) ----------
  function label(w, id) {
    if (id === 'backup:messages') return 'the Windows Server Backup messages';
    if (id === 'backup:versions') return 'the backups on E:';
    if (id === 'backup:schedule') return 'the backup schedule';
    if (id === 'backup:job') return 'a backup';
    if (id === 'backup:recover') return 'a recovery';
    if (id === 'nas:share:backups') return 'the \\\\NAS01\\Backups share';
    return null;
  }
  function recNote(w, id) {
    const r = (w.backup && w.backup.recovers || []).find(x => x.id === id); if (!r) return null;
    if (r.kind === 'volume') return `Recovered the whole ${r.vol} volume from the ${when(r.vt)} backup (everything newer on ${r.vol} was rolled back).`;
    const what = r.paths.length === 1 ? r.paths[0].split('\\').pop() : `${r.paths.length} items`;
    return `Recovered ${what} from the ${when(r.vt)} backup to ${r.dest}.`;
  }
  function note(w, e) {
    const id = String(e.id), d = String(e.d == null ? '' : e.d);
    if (id === 'backup:versions' && e.op === 'delete') { const [n, t] = d.split('|'); return `Deleted ${n} old backup${n === '1' ? '' : 's'} from ${tgtName(t || 'E:')}.`; }
    if (id === 'backup:job' && e.op === 'run') { const [t, s] = d.split('|'); return s === 'ok' ? `Ran a backup to ${tgtName(t)}. It finished successfully.` : `Tried a backup to ${tgtName(t)}, but it failed.`; }
    if (id === 'backup:schedule' && e.op === 'set') return `Changed the backup schedule (${d}).`;
    if (id === 'backup:schedule' && e.op === 'stop') return 'Stopped the scheduled backups.';
    if (id === 'backup:recover') return recNote(w, d);
    if (/^file:/.test(id) && e.op === 'restore' && /^wsb(-vol)?:/.test(d)) return recNote(w, d.replace(/^wsb(-vol)?:/, ''));
    if (id === 'nas:share:backups') {
      const [who, right] = d.split('|');
      if (e.op === 'grant') return `Gave ${who} ${right === 'Full' ? 'Full Control' : right} on \\\\NAS01\\Backups.`;
      if (e.op === 'revoke') return `Removed ${who} from \\\\NAS01\\Backups.`;
      if (e.op === 'block') return `Denied ${who} on \\\\NAS01\\Backups.`;
      if (e.op === 'unblock') return `Removed the Deny entry for ${who} on \\\\NAS01\\Backups.`;
      if (e.op === 'stop') return 'Stopped sharing \\\\NAS01\\Backups.';
      if (e.op === 'create') return 'Shared \\\\NAS01\\Backups again.';
    }
    return null;
  }

  // ================================================================
  // PowerShell: WindowsServerBackup module, wbadmin, SmbShare
  // ================================================================
  const PS = window.PS;
  if (PS && PS.lib) {
    const L = PS.lib;
    const { def, P, PSError, hide, list, str, isObj, wild } = L;
    const W = ctx => ensure(SEC.ensure(ctx.w));
    const sgn = hr => hr > 2147483647 ? hr - 4294967296 : hr;
    const hrOf = code => { const e = Object.values(ERR).find(x => x.code === code); return e ? e.hr : 0; };
    const volList = items => (items.includes('bmr') ? ['EFI System Partition', 'Recovery'] : []).concat(items.filter(i => /:$/.test(i)).map(itemName));

    function setObj(w, v) {
      const o = { VersionId: verId(v.t), BackupTime: new Date(v.t), BackupTarget: tgtName(v.target), RecoverableItems: 'Volumes, SystemState, Applications, Files' + (v.items.includes('bmr') ? ', BareMetalRecovery' : ''),
        Volume: '{' + volList(v.items).join(', ') + '}', Application: v.items.includes('sys') ? '{"Registry"}' : '{}', VssBackupOption: v.vss === 'full' ? 'VssFullBackup' : 'VssCopyBackup',
        BackupSetId: '{' + ('00000000' + (v.t % 4294967295).toString(16)).slice(-8) + '-5c1e-4b0d-9c2e-' + ('000000000000' + v.id.slice(1)).slice(-12) + '}' };
      hide(o, '__ver', v.id); hide(o, '__type', 'WBBackupSet');
      return o;
    }
    function polObj(w) {
      const p = w.backup.policy;
      const o = { Schedule: '{' + when(nextRun(w)).replace(/ (AM|PM)$/, ':00 $1') + '}', BackupTargets: '{' + tgtName(p.target) + '}', VolumesToBackup: '{' + volList(p.items).join(', ') + '}',
        FilesSpecsToBackup: '', FilesSpecsToExclude: '', ExcludedFilesSpecs: '', BMR: p.items.includes('bmr'), SystemState: p.items.includes('sys'), VssBackupOptions: p.vss === 'full' ? 'VssFullBackup' : 'VssCopyBackup' };
      hide(o, '__policy', true); hide(o, '__type', 'WBPolicy');
      return o;
    }
    function jobObj(w, j) {
      const hr = j.status === 'ok' ? 0 : sgn(hrOf(j.code));
      const o = { JobType: j.kind === 'recover-file' ? 'FileRecovery' : j.kind === 'recover-vol' ? 'VolumeRecovery' : 'Backup', StartTime: new Date(j.t), EndTime: new Date(j.end || j.t), JobState: 'Completed',
        CurrentOperation: '', HResult: hr, DetailedHResult: hr, ErrorDescription: j.status === 'ok' ? '' : j.msg, JobItems: '{' + volList(j.items || []).join(', ') + '}', VersionId: j.ver ? verId((versionById(w, j.ver) || { t: j.t }).t) : '',
        SuccessLogPath: j.status === 'ok' ? logPath(j) : '', FailureLogPath: j.status === 'ok' ? '' : logPath(j) };
      hide(o, '__type', 'WBJob');
      return o;
    }
    function logPath(j) { const d = new Date(j.t); return `C:\\Windows\\Logs\\WindowsServerBackup\\${j.kind.startsWith('recover') ? 'Recovery' : 'Backup'}${j.status === 'ok' ? '' : '_Error'}-${p2(d.getDate())}-${p2(d.getMonth() + 1)}-${d.getFullYear()}_${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}.log`; }
    function summaryObj(w) {
      const b = w.backup, last = lastJob(w), good = lastGood(w);
      const hr = last && last.status !== 'ok' ? hrOf(last.code) : 0;
      return { NextBackupTime: b.policy && b.policy.on ? new Date(nextRun(w)) : '', NumberOfVersions: b.versions.length, LastSuccessfulBackupTime: good ? new Date(good.t) : '',
        LastSuccessfulBackupTargetPath: good ? good.target : '', LastSuccessfulBackupTargetLabel: good ? (DISKS[good.target] ? DISKS[good.target].label : good.target) : '',
        LastBackupTime: last ? new Date(last.t) : '', LastBackupTarget: last ? last.target : '', DetailedMessage: last && last.status !== 'ok' ? last.msg : '',
        LastBackupResultHR: hr, LastBackupResultDetailedHR: hr, CurrentOperationStatus: 'NoOperationInProgress' };
    }
    function needSet(w, v) {
      if (Array.isArray(v)) { if (v.length === 1) v = v[0]; else throw new PSError('Cannot convert the "System.Object[]" value to type "Microsoft.Windows.ServerBackup.Commands.WBBackupSet". Pick ONE backup.', 'InvalidArgument', 'Sort and pick one: Get-WBBackupSet | Sort-Object BackupTime -Descending | Select-Object -First 1'); }
      if (!v || !isObj(v) || !v.__ver) throw new PSError("Cannot validate argument on parameter 'BackupSet'. The argument is null. Provide a valid value for the argument, and then try running the command again.", 'InvalidData', 'Save a backup in a variable first: $set = Get-WBBackupSet | Select-Object -Last 1');
      const x = versionById(w, v.__ver);
      if (!x) throw new PSError('The backup set no longer exists. It may have been deleted.', 'ObjectNotFound', 'Run Get-WBBackupSet again.');
      return x;
    }
    const tgtArg = v => { if (v == null || v === '') return null; if (isObj(v)) return v.__tgt || null; const s = String(v).toUpperCase().replace(/\\$/, ''); return /^[A-Z]:$/.test(s) ? s : String(v); };
    const lines = arr => [{ __fmt: true, lines: arr }];
    const BANNER = ['wbadmin 1.0 - Backup command-line tool', '(C) Copyright Microsoft Corporation. All rights reserved.', ''];

    def('Get-WBSummary', { params: {}, syn: 'Get-WBSummary', desc: 'Shows how backups are going: the last backup, the last GOOD backup, the next one, and any error.',
      ex: ['Get-WBSummary'],
      run: ctx => { const w = W(ctx); readMessages(w, 'ps'); return [summaryObj(w)]; } });
    def('Get-WBJob', { params: { Previous: P('int') }, syn: 'Get-WBJob [-Previous <n>]', desc: 'Shows the backup job running now, or the last n finished jobs with -Previous.',
      ex: ['Get-WBJob -Previous 1', 'Get-WBJob -Previous 5 | Format-Table StartTime,JobState,HResult,ErrorDescription'],
      run: (ctx, a) => {
        const w = W(ctx); readMessages(w, 'ps');
        if (a.Previous === undefined) return lines(['', 'No backup or recovery job is running right now. Use -Previous 1 to see the last one.', '']);
        return w.backup.jobs.slice().sort((x, y) => y.t - x.t).slice(0, Math.max(1, a.Previous)).map(j => jobObj(w, j));
      } });
    def('Get-WBPolicy', { params: { Editable: P('switch'), PreviousPolicy: P('switch') }, syn: 'Get-WBPolicy [-Editable]', desc: 'Gets the scheduled backup: what it backs up, where, and when.',
      ex: ['Get-WBPolicy', 'Start-WBBackup -Policy (Get-WBPolicy)'],
      run: ctx => { const w = W(ctx); readSchedule(w, 'ps'); return w.backup.policy && w.backup.policy.on ? [polObj(w)] : []; } });
    def('Remove-WBPolicy', { params: { All: P('switch'), Policy: P('any'), Force: P('switch') }, syn: 'Remove-WBPolicy -All [-Force]', desc: 'Stops scheduled backups (the backups already made stay).',
      ex: ['Remove-WBPolicy -All'],
      run: async (ctx, a) => {
        const w = W(ctx);
        if (!a.All && !a.Policy) throw new PSError('Say which policy: Remove-WBPolicy -All', 'InvalidArgument');
        if (!w.backup.policy || !w.backup.policy.on) throw new PSError('There is no scheduled backup to remove.', 'ObjectNotFound');
        if (!a.Force && !(await ctx.confirm(a, 'Remove-WBPolicy', 'the scheduled backup policy'))) return [];
        stopPolicy(w, 'ps');
        return lines(['', 'Scheduled backups are now stopped. Nothing new will be backed up until you schedule them again.', '']);
      } });
    def('Get-WBBackupSet', { params: { BackupTarget: P('any'), MachineName: P('string') }, syn: 'Get-WBBackupSet [-BackupTarget <target>]', desc: 'Lists the backups you can recover from (one per backup run).',
      ex: ['Get-WBBackupSet | Select-Object VersionId,BackupTime', 'Get-WBBackupSet | Measure-Object', '$set = Get-WBBackupSet | Sort-Object BackupTime -Descending | Select-Object -First 1'],
      run: (ctx, a) => {
        const w = W(ctx); readVersions(w, 'ps');
        const tgt = tgtArg(a.BackupTarget);
        return w.backup.versions.slice().sort((x, y) => x.t - y.t).filter(v => !tgt || v.target === tgt).filter(v => isShare(v.target) || diskPresent(w, v.target)).map(v => setObj(w, v));
      } });
    def('Get-WBDisk', { params: {}, syn: 'Get-WBDisk', desc: 'Lists the disks you could back up to.', ex: ['Get-WBDisk'],
      run: ctx => {
        const w = W(ctx);
        const rows = [{ DiskName: 'Msft Virtual Disk', DiskNumber: 0, Properties: 'ValidSource', TotalSpace: '626.32 GB', FreeSpace: '393.82 GB', Volumes: '{EFI System Partition, Recovery, Local disk (C:), Data (D:)}' }];
        for (const t of targets(w)) rows.push({ DiskName: DISKS[t].model, DiskNumber: Number(DISKS[t].disk.slice(-1)), Properties: 'ValidTarget, External', TotalSpace: fmtGB(DISKS[t].cap), FreeSpace: fmtGB(free(w, t)), Volumes: `{${tgtName(t)}}` });
        return rows.map(r => { hide(r, '__table', ['DiskNumber', 'DiskName', 'TotalSpace', 'FreeSpace', 'Volumes']); return r; });
      } });
    def('Get-WBVolume', { params: { VolumePath: P('string', 0), AllVolumes: P('switch'), CriticalVolumes: P('switch') }, syn: 'Get-WBVolume -AllVolumes | -VolumePath D:', desc: 'Lists the volumes on this server.', ex: ['Get-WBVolume -AllVolumes'],
      run: (ctx, a) => {
        W(ctx);
        const all = [['EFI System Partition', '', 0.1, 0.03], ['Recovery', '', 0.75, 0.6], ['Local disk', 'C:', VOLS['C:'].cap, VOLS['C:'].used], ['Data', 'D:', VOLS['D:'].cap, VOLS['D:'].used]];
        const pick = a.VolumePath ? all.filter(v => lc(v[1]) === lc(String(a.VolumePath).replace(/\\$/, ''))) : a.CriticalVolumes ? all.slice(0, 3) : all;
        if (a.VolumePath && !pick.length) throw new PSError(`The volume ${a.VolumePath} was not found.`, 'ObjectNotFound', 'Volumes here: C: and D:');
        return pick.map(([l, m, c, u]) => { const o = { VolumeLabel: l, MountPath: m, FileSystem: l === 'EFI System Partition' ? 'FAT32' : 'NTFS', FreeSpace: fmtGB(c - u), TotalSpace: fmtGB(c) }; hide(o, '__table', ['VolumeLabel', 'MountPath', 'FileSystem', 'FreeSpace', 'TotalSpace']); hide(o, '__vol', m); return o; });
      } });
    def('Remove-WBBackupSet', { params: { BackupSet: P('any'), KeepVersions: P('int'), DeleteOldest: P('switch'), BackupTarget: P('any'), MachineName: P('string'), Force: P('switch') }, pipe: 'BackupSet',
      syn: 'Remove-WBBackupSet -KeepVersions <n> [-Force]\nRemove-WBBackupSet -DeleteOldest\nRemove-WBBackupSet -BackupSet <set>', desc: 'Deletes old backups to free space. -KeepVersions keeps the newest n.',
      ex: ['Remove-WBBackupSet -KeepVersions 14', 'Remove-WBBackupSet -DeleteOldest -Force'],
      run: async (ctx, a) => {
        const w = W(ctx);
        const tgt = tgtArg(a.BackupTarget) || 'E:';
        let spec, what;
        if (a.BackupSet !== undefined) { const v = needSet(w, a.BackupSet); spec = { ids: [v.id], target: v.target }; what = `the backup from ${when(v.t)}`; }
        else if (a.KeepVersions !== undefined) {
          if (a.KeepVersions < 1) throw new PSError("Cannot validate argument on parameter 'KeepVersions'. The 0 argument is less than the minimum allowed range of 1.", 'InvalidArgument', 'Keep at least the newest backups, like -KeepVersions 14.');
          const n = versionsOn(w, tgt).length - a.KeepVersions; if (n <= 0) return lines(['', `There are only ${versionsOn(w, tgt).length} backups on ${tgt}, so there is nothing to delete.`, '']);
          spec = { keep: a.KeepVersions, target: tgt }; what = `${n} backups on ${tgtName(tgt)} (keeping the newest ${a.KeepVersions})`;
        } else if (a.DeleteOldest) { if (!versionsOn(w, tgt).length) throw new PSError(`There are no backups on ${tgt}.`, 'ObjectNotFound'); spec = { oldest: true, target: tgt }; what = `the oldest backup on ${tgtName(tgt)}`; }
        else throw new PSError('Say what to delete: -KeepVersions <n>, -DeleteOldest, or -BackupSet <set>.', 'InvalidArgument', 'Try: Remove-WBBackupSet -KeepVersions 14');
        if (!a.Force && !(await ctx.confirm(a, 'Remove-WBBackupSet', what))) return [];
        const n = deleteVersions(w, spec, 'ps');
        return lines([`Deleted ${n} backup${n === 1 ? '' : 's'}. ${tgtName(spec.target)} now has ${fmtGB(free(w, spec.target))} free.`]);
      } });
    def('Start-WBBackup', { params: { Policy: P('any', 0), Async: P('switch'), Force: P('switch') }, syn: 'Start-WBBackup -Policy (Get-WBPolicy)', desc: 'Runs a backup now, using a policy (like the scheduled one).',
      ex: ['Start-WBBackup -Policy (Get-WBPolicy)'],
      run: (ctx, a) => {
        const w = W(ctx);
        const p = Array.isArray(a.Policy) ? a.Policy[0] : a.Policy;
        if (!p || !isObj(p) || !p.__policy) throw new PSError("Cannot validate argument on parameter 'Policy'. The argument is null. Provide a valid value for the argument, and then try running the command again.", 'InvalidData',
          w.backup.policy && w.backup.policy.on ? 'Try: Start-WBBackup -Policy (Get-WBPolicy)' : 'There is no scheduled backup policy. Use wbadmin start backup, or set a schedule in Windows Server Backup.');
        const j = runBackup(w, { kind: 'once', target: w.backup.policy.target, items: w.backup.policy.items, vss: w.backup.policy.vss }, 'ps');
        const out = ['Initializing the list of items to be processed...', 'Creating a shadow copy of the volumes specified for backup...'];
        if (j.status !== 'ok') { ctx.out(out.join('\n'), 'out'); throw new PSError(`The backup operation that started at '${when(j.t)}' has failed with following error code '${j.code}' (${j.msg}). Please review the event details for a solution, and then rerun the backup operation once the issue is resolved.`, 'InvalidOperation', j.code === ERR.space.code ? `${tgtName(j.target)} is full. Free up space first.` : ''); }
        return lines(out.concat(volList(j.items).map(v => `The backup of volume ${v} completed successfully.`), ['The backup operation completed.', `Log of files successfully backed up: ${logPath(j)}`, '']));
      } });
    function fileRecover(ctx, w, a, by) {
      const v = needSet(w, a.BackupSet);
      if (!a.SourcePath) throw new PSError("Cannot validate argument on parameter 'SourcePath'. The argument is null or empty.", 'InvalidData', "Say which file: -SourcePath 'D:\\Shares\\Office\\file.xlsx'");
      const opt = lc(a.Option || '');
      const conflict = !opt ? 'skip' : opt === 'createcopyifexists' ? 'copy' : opt === 'overwriteifexists' ? 'overwrite' : opt === 'skipifexists' ? 'skip' : null;
      if (!conflict) throw new PSError(`Cannot bind parameter 'Option'. "${a.Option}" isn't one of: SkipIfExists, CreateCopyIfExists, OverwriteIfExists.`, 'InvalidArgument');
      const r = recoverFiles(w, { ver: v.id, paths: [a.SourcePath], dest: a.TargetPath || null, conflict, acl: !a.NoRestoreAcl }, by);
      if (r.error) throw new PSError(r.error, 'InvalidOperation');
      return r;
    }
    def('Start-WBFileRecovery', { params: { BackupSet: P('any'), SourcePath: P('string'), TargetPath: P('string'), Recursive: P('switch'), Option: P('string'), NoRestoreAcl: P('switch'), Async: P('switch'), Force: P('switch') },
      syn: 'Start-WBFileRecovery -BackupSet <set> -SourcePath <file or folder> [-TargetPath <folder>] [-Option SkipIfExists|CreateCopyIfExists|OverwriteIfExists] [-Recursive]',
      desc: 'Recovers files or folders from a backup. Leave out -TargetPath to put them back where they were.',
      ex: ["$set = Get-WBBackupSet | Sort-Object BackupTime -Descending | Select-Object -First 1", "Start-WBFileRecovery -BackupSet $set -SourcePath 'D:\\Shares\\Office\\Supplier Contacts.xlsx' -TargetPath D:\\Restore -Option CreateCopyIfExists"],
      run: (ctx, a) => {
        const w = W(ctx); const r = fileRecover(ctx, w, a, 'ps');
        return lines(['', ...r.rec.results.map(x => x.result === 'skipped' ? `Skipped ${x.src}: it already exists in ${x.dst}. Use -Option CreateCopyIfExists to keep both.` : `Recovered ${x.src} to ${x.dst}`), 'The recovery operation completed.', '']);
      } });
    def('Start-WBVolumeRecovery', { params: { BackupSet: P('any'), VolumeInBackup: P('any'), RecoveryTargetVolume: P('any'), SkipBadClusterCheck: P('switch'), Async: P('switch'), Force: P('switch') },
      syn: 'Start-WBVolumeRecovery -BackupSet <set> -VolumeInBackup <volume> [-Force]', desc: 'Recovers a WHOLE volume. Everything on it goes back to the backup (newer files are lost).',
      ex: ['Start-WBVolumeRecovery -BackupSet $set -VolumeInBackup (Get-WBVolume -VolumePath D:)'],
      run: async (ctx, a) => {
        const w = W(ctx); const v = needSet(w, a.BackupSet);
        let vol = a.VolumeInBackup; if (Array.isArray(vol)) vol = vol[0]; vol = isObj(vol) ? (vol.__vol || vol.MountPath) : vol;
        if (!vol) throw new PSError("Cannot validate argument on parameter 'VolumeInBackup'. The argument is null.", 'InvalidData');
        if (!a.Force && !(await ctx.confirm(a, 'Start-WBVolumeRecovery', `${vol} (everything on it will be replaced)`))) return [];
        const r = recoverVolume(w, { ver: v.id, vol }, 'ps');
        if (r.error) throw new PSError(r.error, 'InvalidOperation');
        return lines(['', `The recovery of volume ${vol} completed. It now matches the backup from ${when(v.t)}.`, '']);
      } });

    // ---- wbadmin.exe ----
    async function wbArgs(ctx, toks) {
      const pos = [], o = {};
      const FLAGS = ['quiet', 'allcritical', 'systemstate', 'deleteoldest', 'vssfull', 'vsscopy', 'recursive', 'notrestoreacl', 'skipbadclustercheck', 'norollforward'];
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        if (t.t === 'param') {
          const k = lc(t.name);
          if (FLAGS.includes(k) && !t.colon) { o[k] = true; continue; }
          const vals = [];
          let j = i + 1;
          while (j < toks.length && toks[j].t !== 'param') { if (toks[j].t !== 'comma') vals.push(str(await ctx.evalTok(toks[j]))); j++; }
          // a value written as -include:C:,D: arrives as words and commas
          o[k] = vals.join(',').replace(/,+/g, ','); i = j - 1; continue;
        }
        if (t.t === 'comma') continue;
        pos.push(lc(str(await ctx.evalTok(t))));
      }
      return { pos, o };
    }
    const wbErr = (msg, hint) => new PSError(msg, 'InvalidOperation', hint);
    function findVer(w, id) {
      const s = String(id || '').trim();
      const v = w.backup.versions.find(x => verId(x.t) === s);
      if (!v) throw wbErr(`ERROR - The version identifier '${s}' is not valid. Run wbadmin get versions to see the backups you can use.`, 'Copy a "Version identifier" exactly, like 12/04/2026-02:00.');
      return v;
    }
    function versionsLines(w, tgt) {
      const vs = w.backup.versions.slice().sort((a, b) => a.t - b.t).filter(v => (!tgt || v.target === tgt) && (isShare(v.target) || diskPresent(w, v.target)));
      if (!vs.length) return ['There are no backups on this computer.'];
      return vs.flatMap(v => [`Backup time: ${when(v.t)}`, `Backup location: ${isShare(v.target) ? 'Network Share labeled ' + v.target : (DISKS[v.target].kind + ' labeled ' + DISKS[v.target].label + '(' + v.target + ')')}`, `Version identifier: ${verId(v.t)}`,
        `Can recover: Volume(s), File(s), Application(s)${v.items.includes('bmr') ? ', Bare Metal Recovery' : ''}${v.items.includes('sys') ? ', System State' : ''}`, `Snapshot ID: {${('0000000' + (v.t % 268435455).toString(16)).slice(-8)}-1f0c-4d3e-8a55-${('000000000000' + v.id.slice(1)).slice(-12)}}`, '']);
    }
    def('wbadmin', { raw: true, params: {}, syn: 'wbadmin get versions | get status | get disks\nwbadmin delete backup -keepVersions:<n> | -deleteOldest | -version:<id> [-quiet]\nwbadmin start backup -backupTarget:<drive> -include:C:,D: -allCritical [-quiet]\nwbadmin start recovery -version:<id> -itemType:File -items:<path> -recoveryTarget:<folder> [-overwrite:CreateCopy]\nwbadmin disable backup',
      desc: 'The Windows Server Backup command-line tool. Works in PowerShell and Command Prompt.',
      ex: ['wbadmin get versions', 'wbadmin delete backup -keepVersions:14', 'wbadmin start backup -backupTarget:F: -allCritical -include:C:,D: -quiet'],
      run: async (ctx, toks) => {
        const w = W(ctx);
        const { pos, o } = await wbArgs(ctx, toks);
        const verb = pos[0] || '', noun = pos[1] || '';
        const ask = async q => o.quiet ? true : /^y/i.test(String(await ctx.ask(q, false)).trim());
        if (!verb || verb === '/?' || verb === 'help') return lines(BANNER.concat(['---- Commands Supported ----', '', 'START BACKUP     -- Runs a one-time backup.', 'GET VERSIONS     -- Lists details of backups recoverable from a specified location.', 'GET STATUS       -- Reports the status of the currently running operation.', 'GET DISKS        -- Lists the disks that are online.', 'DELETE BACKUP    -- Deletes one or more backups.', 'START RECOVERY   -- Runs a recovery.', 'ENABLE BACKUP    -- Creates or modifies a daily backup schedule.', 'DISABLE BACKUP   -- Disables your daily backups.', '']));
        if (verb === 'get' && noun === 'versions') {
          readVersions(w, 'ps');
          return lines(BANNER.concat(versionsLines(w, tgtArg(o.backuptarget))));
        }
        if (verb === 'get' && noun === 'status') { readMessages(w, 'ps'); const j = lastJob(w); return lines(BANNER.concat(['There is no backup or recovery operation currently in progress.', j ? `The last backup ran at ${when(j.t)} and ${j.status === 'ok' ? 'completed successfully' : 'failed: ' + j.msg}` : '', ''])); }
        if (verb === 'get' && noun === 'disks') return lines(BANNER.concat(['Disk name: Msft Virtual Disk', 'Disk number: 0', 'Total space: 626.32 GB', 'Used space : 232.50 GB', 'Volumes: EFI System Partition, Recovery, Local disk (C:), Data (D:)', ''],
          targets(w).flatMap(t => [`Disk name: ${DISKS[t].model}`, `Disk number: ${DISKS[t].disk.slice(-1)}`, `Total space: ${fmtGB(DISKS[t].cap)}`, `Used space : ${fmtGB(used(w, t))}`, `Volumes: ${tgtName(t)}`, ''])));
        if (verb === 'get' && noun === 'items') { const v = findVer(w, o.version); return lines(BANNER.concat(volList(v.items).map((x, i) => `Volume ID = {${i}c0de0${i}a-0000-4000-8000-00000000000${i}}\nVolume '${x}'\nVolume size = ${x === 'Data (D:)' ? '499.87 GB' : x === 'Local disk (C:)' ? '126.45 GB' : '0.75 GB'}\nCan recover = ${/\(/.test(x) ? 'Full volume, Files' : 'Full volume'}\n`).join('\n').split('\n'))); }
        if (verb === 'delete' && noun === 'backup') {
          const tgt = tgtArg(o.backuptarget) || 'E:';
          const vs = versionsOn(w, tgt);
          let spec, n;
          if (o.keepversions != null) {
            const k = Number(o.keepversions);
            if (!/^\d+$/.test(String(o.keepversions))) throw wbErr(`ERROR - The value '${o.keepversions}' for -keepVersions is not valid.`, 'Use a number, like -keepVersions:14');
            spec = { keep: k, target: tgt }; n = Math.max(0, vs.length - k);
            if (!n) return lines(BANNER.concat([`There are ${vs.length} backups on ${tgt}, so there is nothing to delete.`, '']));
            if (!(await ask(`This would delete ${n} backups${k ? ` and keep the ${k} most recent backups` : ' (ALL of the backups)'}.\nDo you want to delete the backups? [Y] Yes [N] No`))) return lines(['', 'The operation was canceled.', '']);
          } else if (o.deleteoldest) {
            if (!vs.length) throw wbErr(`ERROR - There are no backups on ${tgt}.`);
            spec = { oldest: true, target: tgt }; n = 1;
            if (!(await ask('This would delete the oldest backup.\nDo you want to delete the backup? [Y] Yes [N] No'))) return lines(['', 'The operation was canceled.', '']);
          } else if (o.version) {
            const v = findVer(w, o.version); spec = { ids: [v.id], target: v.target }; n = 1;
            if (!(await ask(`This would delete the backup with version identifier ${verId(v.t)}.\nDo you want to delete the backup? [Y] Yes [N] No`))) return lines(['', 'The operation was canceled.', '']);
          } else {
            spec = { keep: 0, target: tgt }; n = vs.length;
            if (!n) return lines(BANNER.concat(['There are no backups to delete.', '']));
            if (!(await ask(`This would delete ALL ${n} backups on ${tgt}.\nDo you want to delete the backups? [Y] Yes [N] No`))) return lines(['', 'The operation was canceled.', '']);
          }
          const sorted = versionsOn(w, spec.target);
          const doomed = spec.keep != null ? sorted.slice(0, sorted.length - spec.keep) : spec.oldest ? sorted.slice(0, 1) : sorted.filter(v => spec.ids.includes(v.id));
          const ids = doomed.map(v => verId(v.t));
          deleteVersions(w, spec, 'ps');
          return lines(BANNER.concat(['Retrieving volume information...'], ids.length > 6 ? ids.slice(0, 3).map((x, i) => `Deleting backup for version ${x} (${i + 1}/${ids.length})...`).concat(['...', `Deleting backup for version ${ids[ids.length - 1]} (${ids.length}/${ids.length})...`]) : ids.map((x, i) => `Deleting backup for version ${x} (${i + 1}/${ids.length})...`),
            ['The backups were deleted successfully.', `${tgtName(spec.target)} now has ${fmtGB(free(w, spec.target))} free.`, '']));
        }
        if (verb === 'start' && noun === 'backup') {
          const tgt = tgtArg(o.backuptarget);
          if (!tgt) throw wbErr('ERROR - The backup target was not specified. Use -backupTarget, like -backupTarget:F:', 'wbadmin start backup -backupTarget:F: -allCritical -include:C:,D: -quiet');
          const inc = String(o.include || '').split(',').map(s => s.trim().toUpperCase().replace(/\\$/, '')).filter(Boolean);
          const bad = inc.find(x => !VOLS[x]); if (bad) throw wbErr(`ERROR - The volume ${bad} was not found. This server has C: and D:.`);
          const items = (o.allcritical ? ['bmr', 'sys', 'C:'] : o.systemstate ? ['sys'] : []).concat(inc);
          const uniq = FULL.filter(x => items.includes(x));
          if (!uniq.length) throw wbErr('ERROR - Nothing to back up. Use -include:C:,D: and/or -allCritical.', 'wbadmin start backup -backupTarget:F: -allCritical -include:C:,D: -quiet');
          if (tgt === 'C:' || tgt === 'D:') throw wbErr(`ERROR - ${tgt} is being backed up, so it can't also be the backup target.`);
          if (!(await ask(`This will back up ${volList(uniq).join(',')} to ${tgt}.\nDo you want to start the backup operation? [Y] Yes [N] No`))) return lines(['', 'The operation was canceled.', '']);
          const j = runBackup(w, { kind: 'once', target: tgt, items: uniq, vss: o.vssfull ? 'full' : 'copy' }, 'ps');
          const head = BANNER.concat(['Retrieving volume information...', `The backup operation to ${tgt} is starting.`, 'Creating a shadow copy of the volumes specified for backup...']);
          if (j.status !== 'ok') { ctx.out(head.join('\n'), 'out'); throw wbErr(`ERROR - The backup operation failed: ${j.msg} (${j.code})`, j.code === ERR.space.code ? `${tgtName(tgt)} is full.` : j.code === ERR.gone.code ? `${tgt} isn't connected to this server.` : ''); }
          return lines(head.concat(volList(uniq).map(v => `Running backup of volume ${v}, copied (100%).`), ['The backup operation successfully completed.', 'Summary of the backup operation:', '------------------', ...volList(uniq).map(v => `The backup of volume ${v} completed successfully.`), `Log of files successfully backed up:`, logPath(j), '']));
        }
        if (verb === 'start' && noun === 'recovery') {
          const v = findVer(w, o.version);
          const type = lc(o.itemtype || '');
          if (!type) throw wbErr('ERROR - Specify the type of item to recover with -itemType:File or -itemType:Volume.');
          if (type === 'file') {
            const items = String(o.items || '').split(',').filter(Boolean);
            if (!items.length) throw wbErr('ERROR - Say what to recover with -items:<path>.', '-items:"D:\\Shares\\Office\\file.xlsx"');
            const ow = lc(o.overwrite || 'skip');
            const conflict = ow === 'createcopy' ? 'copy' : ow === 'overwrite' ? 'overwrite' : ow === 'skip' ? 'skip' : null;
            if (!conflict) throw wbErr(`ERROR - '${o.overwrite}' isn't valid for -overwrite. Use Overwrite, CreateCopy or Skip.`);
            if (!(await ask(`You have chosen to recover ${items.join(', ')} from the backup taken at ${when(v.t)}.\nDo you want to continue? [Y] Yes [N] No`))) return lines(['', 'The operation was canceled.', '']);
            const r = recoverFiles(w, { ver: v.id, paths: items, dest: o.recoverytarget || null, conflict, acl: !o.notrestoreacl }, 'ps');
            if (r.error) throw wbErr('ERROR - ' + r.error);
            return lines(BANNER.concat(['Retrieving volume information...', ...r.rec.results.map(x => x.result === 'skipped' ? `Skipped ${x.src} (it already exists).` : `Recovering ${x.src} to ${x.dst}...`), 'The recovery operation completed.', '']));
          }
          if (type === 'volume') {
            const vol = String(o.items || '').split(',')[0];
            if (!(await ask(`The recovery operation will erase all data on ${vol} and put back the backup from ${when(v.t)}.\nDo you want to continue? [Y] Yes [N] No`))) return lines(['', 'The operation was canceled.', '']);
            const r = recoverVolume(w, { ver: v.id, vol }, 'ps');
            if (r.error) throw wbErr('ERROR - ' + r.error);
            return lines(BANNER.concat([`The recovery of volume ${vol} successfully completed.`, '']));
          }
          throw wbErr(`ERROR - Recovering ${o.itemtype} isn't supported here. Use -itemType:File or -itemType:Volume.`, 'System state is recovered with wbadmin start systemstaterecovery, from the Windows Recovery Environment.');
        }
        if (verb === 'disable' && noun === 'backup') {
          if (!w.backup.policy || !w.backup.policy.on) return lines(BANNER.concat(['Scheduled backups are already disabled.', '']));
          if (!(await ask('Are you sure you want to stop running the scheduled backups? [Y] Yes [N] No'))) return lines(['', 'The operation was canceled.', '']);
          stopPolicy(w, 'ps');
          return lines(BANNER.concat(['The scheduled backup is disabled.', '']));
        }
        if (verb === 'enable' && noun === 'backup') {
          const spec = {};
          if (o.schedule) { const m = /^(\d{1,2}):(\d{2})$/.exec(String(o.schedule).split(',')[0]); if (!m) throw wbErr('ERROR - Use 24-hour times for -schedule, like -schedule:21:00'); spec.time = p2(m[1]) + ':' + m[2]; }
          if (o.include || o.allcritical) spec.items = FULL.filter(x => (o.allcritical ? ['bmr', 'sys', 'C:'] : []).concat(String(o.include || '').split(',').map(s => s.trim().toUpperCase())).includes(x));
          if (o.addtarget) spec.target = tgtArg(String(o.addtarget).replace(/^\{|\}$/g, ''));
          if (!(await ask('Do you want to enable scheduled backups with these settings? [Y] Yes [N] No'))) return lines(['', 'The operation was canceled.', '']);
          const r = setPolicy(w, spec, 'ps');
          if (r.error) throw wbErr('ERROR - ' + r.error);
          return lines(BANNER.concat([`The scheduled backup settings were saved. Next backup: ${when(nextRun(w))}.`, '']));
        }
        throw wbErr(`ERROR - The command '${pos.join(' ')}' is not recognized.`, 'Try: wbadmin get versions, wbadmin delete backup, wbadmin start backup');
      } });

    // ---- SmbShare (on NAS01 with -CimSession; DC01's own shares are read-only here) ----
    const isNas = v => { const s = lc(isObj(v) ? (v.ComputerName || v.Name || '') : Array.isArray(v) ? v[0] : v); return s === 'nas01' || s === 'nas01.mochi.local' || s === '10.0.0.30'; };
    const DC_SHARES = [['ADMIN$', 'C:\\Windows', 'Remote Admin'], ['C$', 'C:\\', 'Default share'], ['D$', 'D:\\', 'Default share'], ['IPC$', '', 'Remote IPC'], ['NETLOGON', 'C:\\Windows\\SYSVOL\\sysvol\\mochi.local\\SCRIPTS', 'Logon server share'],
      ['Office', 'D:\\Shares\\Office', 'Office files'], ['Photos', 'D:\\Shares\\Photos', 'Bakery photos'], ['Recipes', 'D:\\Shares\\Recipes', 'The recipe book'], ['SYSVOL', 'C:\\Windows\\SYSVOL\\sysvol', 'Logon server share']];
    const NAS_SHARES = n => [['ADMIN$', 'C:\\Windows', 'Remote Admin'], ['C$', 'C:\\', 'Default share'], ['D$', 'D:\\', 'Default share'], ['IPC$', '', 'Remote IPC']].concat(n.sharing ? [[n.name, n.path, n.desc]] : []).sort((a, b) => a[0].localeCompare(b[0]));
    const shareRow = (s, scope) => { const o = { Name: s[0], ScopeName: '*', Path: s[1], Description: s[2] }; hide(o, '__table', ['Name', 'ScopeName', 'Path', 'Description']); if (scope) hide(o, '__nas', true); return o; };
    function accessRows(w) { return w.backup.nas.acl.map(e => { const o = { Name: 'Backups', ScopeName: '*', AccountName: e.who, AccessControlType: e.type, AccessRight: e.right }; hide(o, '__table', ['Name', 'ScopeName', 'AccountName', 'AccessControlType', 'AccessRight']); return o; }); }
    const noShare = n => new PSError(`No MSFT_SMBShare objects found with property 'Name' equal to '${n}'. Verify the value of the property and retry.`, 'ObjectNotFound');
    function shareTarget(ctx, w, a, change) {
      const nm = String(Array.isArray(a.Name) ? a.Name[0] : (a.Name || '')).trim();
      if (!nm) throw new PSError("Cannot validate argument on parameter 'Name'. The argument is null or empty.", 'InvalidData', 'Add -Name Backups');
      if (!isNas(a.CimSession)) {
        if (lc(nm) === 'backups') throw new PSError(noShare(nm).message, 'ObjectNotFound', 'Backups is on NAS01, not on this server. Add -CimSession NAS01');
        if (!DC_SHARES.some(s => lc(s[0]) === lc(nm))) throw noShare(nm);
        if (change) throw new PSError(`Leave DC01's ${nm} share as it is: access to it is managed with the FS- groups in Active Directory.`, 'PermissionDenied', 'The backup share is on NAS01: add -CimSession NAS01');
        return null;
      }
      if (lc(nm) !== 'backups' || !w.backup.nas.sharing) throw noShare(nm);
      return 'Backups';
    }
    const smbDef = (name, spec) => def(name, Object.assign({ params: {} }, spec, { params: Object.assign({ CimSession: P('any') }, spec.params) }));
    smbDef('Get-SmbShare', { params: { Name: P('string', 0) }, syn: 'Get-SmbShare [-Name <share>] [-CimSession <computer>]', desc: 'Lists shared folders. Add -CimSession NAS01 to see the NAS.',
      ex: ['Get-SmbShare', 'Get-SmbShare -CimSession NAS01'],
      run: (ctx, a) => {
        const w = W(ctx), nas = isNas(a.CimSession);
        const rows = (nas ? NAS_SHARES(w.backup.nas) : DC_SHARES).filter(s => !a.Name || wild(a.Name).test(s[0]));
        if (a.Name && !rows.length) throw noShare(a.Name);
        return rows.map(s => shareRow(s, nas));
      } });
    smbDef('Get-SmbShareAccess', { params: { Name: P('list', 0) }, syn: 'Get-SmbShareAccess -Name <share> [-CimSession <computer>]', desc: 'Shows who can use a shared folder (the share permissions).',
      ex: ['Get-SmbShareAccess -Name Backups -CimSession NAS01'],
      run: (ctx, a) => {
        const w = W(ctx);
        if (!shareTarget(ctx, w, a, false)) { const o = { Name: String(a.Name[0]), ScopeName: '*', AccountName: 'Everyone', AccessControlType: 'Allow', AccessRight: lc(a.Name[0]).endsWith('$') ? 'Full' : 'Read' }; hide(o, '__table', Object.keys(o)); return [o]; }
        shareRead(w, 'ps');
        return accessRows(w);
      } });
    const accountErr = n => new PSError(`No mapping between account names and security IDs was done. ('${n}')`, 'InvalidArgument', 'Check the spelling. Domain accounts look like MOCHI\\svc-backup.');
    smbDef('Grant-SmbShareAccess', { params: { Name: P('list', 0), AccountName: P('list'), AccessRight: P('string'), Force: P('switch') },
      syn: 'Grant-SmbShareAccess -Name <share> -AccountName <account> -AccessRight Full|Change|Read [-Force] [-CimSession <computer>]', desc: 'Lets an account use a shared folder. Change = read and write. Full = Change + change permissions.',
      ex: ["Grant-SmbShareAccess -Name Backups -AccountName 'MOCHI\\svc-backup' -AccessRight Change -CimSession NAS01"],
      run: async (ctx, a) => {
        const w = W(ctx); shareTarget(ctx, w, a, true);
        const accts = list(a.AccountName); if (!accts.length) throw new PSError("Cannot validate argument on parameter 'AccountName'. The argument is null or empty.", 'InvalidData');
        if (!a.AccessRight || !['full', 'change', 'read'].includes(lc(a.AccessRight))) throw new PSError(`Cannot bind parameter 'AccessRight'. Use Full, Change or Read.`, 'InvalidArgument');
        for (const n of accts) if (!account(w, n)) throw accountErr(n);
        if (!a.Force && !(await ctx.confirm(a, 'Grant-SmbShareAccess', `Grant ${a.AccessRight} access to ${accts.join(', ')} on NAS01\\Backups`))) return [];
        for (const n of accts) shareGrant(w, n, a.AccessRight, 'ps');
        return accessRows(w);
      } });
    smbDef('Revoke-SmbShareAccess', { params: { Name: P('list', 0), AccountName: P('list'), Force: P('switch') },
      syn: 'Revoke-SmbShareAccess -Name <share> -AccountName <account> [-Force] [-CimSession <computer>]', desc: 'Removes an account\'s Allow and Deny entries from a shared folder.',
      ex: ['Revoke-SmbShareAccess -Name Backups -AccountName Everyone -CimSession NAS01'],
      run: async (ctx, a) => {
        const w = W(ctx); shareTarget(ctx, w, a, true);
        const accts = list(a.AccountName); if (!accts.length) throw new PSError("Cannot validate argument on parameter 'AccountName'. The argument is null or empty.", 'InvalidData');
        for (const n of accts) if (!account(w, n) && !w.backup.nas.acl.some(e => lc(e.who) === lc(n))) throw accountErr(n);
        if (!a.Force && !(await ctx.confirm(a, 'Revoke-SmbShareAccess', `Revoke all access for ${accts.join(', ')} on NAS01\\Backups`))) return [];
        for (const n of accts) shareRevoke(w, n, 'ps');
        return accessRows(w);
      } });
    smbDef('Block-SmbShareAccess', { params: { Name: P('list', 0), AccountName: P('list'), Force: P('switch') },
      syn: 'Block-SmbShareAccess -Name <share> -AccountName <account> [-Force] [-CimSession <computer>]', desc: 'Adds a Deny entry. Deny beats Allow, so use it with care.',
      ex: ['Block-SmbShareAccess -Name Backups -AccountName Guest -CimSession NAS01'],
      run: async (ctx, a) => {
        const w = W(ctx); shareTarget(ctx, w, a, true);
        const accts = list(a.AccountName);
        for (const n of accts) if (!account(w, n)) throw accountErr(n);
        if (!a.Force && !(await ctx.confirm(a, 'Block-SmbShareAccess', `Deny ${accts.join(', ')} on NAS01\\Backups`))) return [];
        for (const n of accts) shareBlock(w, n, 'ps');
        return accessRows(w);
      } });
    smbDef('Unblock-SmbShareAccess', { params: { Name: P('list', 0), AccountName: P('list'), Force: P('switch') },
      syn: 'Unblock-SmbShareAccess -Name <share> -AccountName <account> [-CimSession <computer>]', desc: 'Removes a Deny entry.', ex: ['Unblock-SmbShareAccess -Name Backups -AccountName Guest -CimSession NAS01'],
      run: (ctx, a) => { const w = W(ctx); shareTarget(ctx, w, a, true); for (const n of list(a.AccountName)) shareUnblock(w, n, 'ps'); return accessRows(w); } });
    smbDef('Remove-SmbShare', { params: { Name: P('list', 0), Force: P('switch') }, syn: 'Remove-SmbShare -Name <share> [-Force] [-CimSession <computer>]', desc: 'Stops sharing a folder (the files stay, but nobody can reach them over the network).',
      ex: ['Remove-SmbShare -Name Old -CimSession NAS01'],
      run: async (ctx, a) => {
        const w = W(ctx); shareTarget(ctx, w, a, true);
        if (!a.Force && !(await ctx.confirm(a, 'Remove-SmbShare', 'NAS01\\Backups'))) return [];
        stopShare(w, 'ps'); return [];
      } });
    smbDef('New-SmbShare', { params: { Name: P('string', 0), Path: P('string', 1), Description: P('string'), FullAccess: P('list'), ChangeAccess: P('list'), ReadAccess: P('list') },
      syn: 'New-SmbShare -Name <share> -Path <folder> [-ChangeAccess <accounts>] [-ReadAccess <accounts>] [-FullAccess <accounts>] [-CimSession <computer>]', desc: 'Shares a folder. With no access lists, Everyone gets Read.',
      ex: ["New-SmbShare -Name Backups -Path D:\\Backups -ChangeAccess 'MOCHI\\svc-backup' -ReadAccess Administrators -CimSession NAS01"],
      run: (ctx, a) => {
        const w = W(ctx);
        if (!isNas(a.CimSession)) throw new PSError('Make new shares on NAS01, not on the domain controller.', 'PermissionDenied', 'Add -CimSession NAS01');
        if (lc(a.Name) !== 'backups' || lc(normPath(a.Path)) !== 'd:\\backups') throw new PSError('Only the Backups share (D:\\Backups) lives on NAS01 in this game.', 'NotSupported', "New-SmbShare -Name Backups -Path D:\\Backups -ChangeAccess 'MOCHI\\svc-backup' -CimSession NAS01");
        const r = newShare(w, { full: a.FullAccess, change: a.ChangeAccess, read: a.ReadAccess, desc: a.Description }, 'ps');
        if (r.error === 'exists') throw new PSError('The name has already been shared.', 'ResourceExists');
        if (r.error) throw accountErr(r.name);
        return [shareRow([w.backup.nas.name, w.backup.nas.path, w.backup.nas.desc], true)];
      } });

    // ---- Get-ChildItem: true folder listings for D:\ and D:\Shares (so D:\Restore shows up in the right place) ----
    const gci = L.CMDS['get-childitem'];
    if (gci) {
      const prev = gci.run;
      gci.run = (ctx, a, input) => {
        const p = normPath(a.Path);
        if (/^d:\\?$/i.test(p) || /^d:\\shares$/i.test(p)) {
          const w = W(ctx), pre = /shares$/i.test(p) ? 'D:\\Shares\\' : 'D:\\';
          const kids = [...new Set(Object.keys(w.files || {}).filter(k => lc(k).startsWith(lc(pre))).map(k => k.slice(pre.length).split('\\')[0]).filter(Boolean))].sort((x, y) => x.localeCompare(y));
          return lines(['', `    Directory: ${pre === 'D:\\' ? 'D:\\' : 'D:\\Shares'}`, '', 'Mode                 LastWriteTime         Length Name', '----                 -------------         ------ ----', ...kids.map(k => `d-----         ${when(w.backup.made[pre + k] || night(30)).padEnd(21)}        ${k}`), '']);
        }
        return prev(ctx, a, input);
      };
    }

    L.HELP_INDEX.splice(L.HELP_INDEX.findIndex(x => /^  Files/.test(x)) + 1, 0,
      '  Backups           Get-WBSummary  Get-WBJob  Get-WBPolicy  Get-WBBackupSet  Remove-WBBackupSet  Start-WBBackup',
      '                    Start-WBFileRecovery  Remove-WBPolicy  wbadmin (get versions, delete backup, start backup)',
      '  File shares       Get-SmbShare  Get-SmbShareAccess  Grant-SmbShareAccess  Revoke-SmbShareAccess  Block-SmbShareAccess');
  }

  if (window.TOOLS && window.TOOLS.onEnsure) window.TOOLS.onEnsure(ensure);
  window.BACKUP = {
    DISKS, VOLS, ITEMS, FULL, BASE, DELTA, ERR, NAS_PATH, BROAD,
    seed, ensure, healthy, addNight, night, nextRun, verId, when, dayName, fmtGB, itemName, tgtName, isShare,
    versionsOn, versionById, used, free, lastJob, lastGood, targets, diskPresent, messages, jobTitle, jobDesc, catalog, fileAt, folderKey, normPath,
    readSchedule, setPolicy, stopPolicy, readMessages, readVersions, runBackup, deleteVersions, recoverFiles, recoverVolume,
    account, expand, writers, readers, broadEntries, shareRead, shareGrant, shareRevoke, shareBlock, shareUnblock, shareSetAcl, stopShare, newShare, adminCanWrite,
    label, note,
  };
})();
