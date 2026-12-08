// ch15.js: Chapter 15, "Backup bakery" (Infrastructure Engineer). Tickets t43-t45.
// t43 nightly backups failing (the backup disk is full), t44 restore one file to another place, t45 3-2-1-1-0 (share permissions, least privilege, offline copy).
// The model and PowerShell live in js/backup.js (window.BACKUP); the apps in js/apps/backup.js (Windows Server Backup and Shared Folders).
(function () {
  'use strict';
  const TK = window.TICKETS, A = window.AD, SEC = window.SEC;
  if (!TK || !TK.addChapter || !window.BACKUP) return;
  const B = () => window.BACKUP;
  const { U, inGroup } = TK.H;
  const HOUR = 3600000, MIN = 60000;
  const nm = (w, id) => { const o = A.byId(w, id); return o ? (o.display || o.name) : id; };
  const D = k => B().dayName(B().night(k));

  const ART = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M20 47v4M44 47v4" stroke="#4a3352" stroke-width="3" stroke-linecap="round"/>'
    + '<rect x="14" y="16" width="36" height="31" rx="4" fill="#b8a4ff" stroke="#4a3352" stroke-width="2.5"/><rect x="19" y="21" width="26" height="21" rx="2" fill="#d9caff" stroke="#4a3352" stroke-width="2"/>'
    + '<circle cx="32" cy="31.5" r="6.5" fill="#ffd77a" stroke="#4a3352" stroke-width="2.5"/><path d="M32 25v2.5M32 36v2.5M25.5 31.5H28M36 31.5h2.5" stroke="#4a3352" stroke-width="2" stroke-linecap="round"/>'
    + '<path d="M29.5 30.5c0-1.6 2.5-1.6 2.5 0 0-1.6 2.5-1.6 2.5 0 0 1.5-2.5 3-2.5 3s-2.5-1.5-2.5-3z" fill="#ff8fb7"/><circle cx="48" cy="17" r="5" fill="#86dcb8" stroke="#4a3352" stroke-width="2"/><path d="M45.8 17l1.6 1.6 2.8-3" fill="none" stroke="#4a3352" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // ---------- t44: Dumpling's Q3 budget, as saved over the last week ----------
  const Q3 = 'Q3 Budget.xlsx', OFFICE = 'D:\\Shares\\Office';
  const VERS = { draft: 'an older draft', good: 'the good one', blank: 'the blank template saved over it', redo: 'Dumpling\'s retyped one from yesterday' };
  function q3hist() {
    const n = B().night;
    return [{ t: n(6) - 2 * HOUR, size: 58, ver: 'draft' }, { t: n(3) - 3.5 * HOUR, size: 61, ver: 'good' }, { t: n(2) - (10 * HOUR + 45 * MIN), size: 9, ver: 'blank' }, { t: n(1) - (6 * HOUR + 20 * MIN), size: 47, ver: 'redo' }];
  }
  function addQ3(w) {
    const F = w.files[OFFICE]; if (!F) return;
    const hist = q3hist(), cur = hist[hist.length - 1];
    F.files = F.files.filter(f => f.name !== Q3);
    F.files.push({ name: Q3, size: cur.size, t: cur.t, ver: cur.ver, hist });
    for (const s of F.snaps || []) { s.files = s.files.filter(f => f.name !== Q3); const x = B().fileAt({ name: Q3, hist }, s.t); if (x) s.files.push(x); }
  }
  const office = w => (w.files[OFFICE] || { files: [] }).files;
  const restoreKeys = w => Object.keys(w.files || {}).filter(k => /^D:\\Restore(\\|$)/i.test(k));
  const restored = w => restoreKeys(w).flatMap(k => w.files[k].files.filter(f => /Q3 Budget/i.test(f.name)));

  // ---------- t45: the svc-backup account and the NAS share ----------
  function svcBackup(w) {
    let u = U(w, 'svc-backup');
    if (!u) u = A.createUser(w, { sam: 'svc-backup', name: 'svc-backup', parent: A.OU.users, pwd: 'Weekly!Copy2026nas#Q4', enabled: true, desc: 'Writes the weekly backup copy to \\\\NAS01\\Backups' }, 'story');
    u.enabled = true;
    return u;
  }
  const nasBase = () => ({ server: 'NAS01', name: 'Backups', path: 'D:\\Backups', desc: 'Weekly copy of DC01 backups', sharing: true });
  const NAS_FIXED = () => [{ who: 'MOCHI\\svc-backup', id: 'svc-backup', right: 'Change', type: 'Allow' }, { who: 'BUILTIN\\Administrators', id: 'g:administrators', right: 'Read', type: 'Allow' }];
  const offsiteJobs = w => w.backup.jobs.filter(j => j.target === 'F:' && j.status === 'ok' && j.by !== 'story');
  const brief = w => w.backup.nas.sharing ? w.backup.nas.acl.map(e => `   ${e.who.padEnd(34)} ${e.type.padEnd(6)} ${e.right}`) : ['   (not shared)'];

  const tickets = [
    // ---------------- t43: the nightly backup has failed for two weeks ----------------
    {
      id: 't43', ch: 15, num: 1043, npc: 'kiwi', title: 'Backups have been failing',
      from: 'Kiwi Byteworth (kbyteworth), IT Lead',
      body: 'I opened Windows Server Backup on DC01 for the first time in ages and it\'s full of red X\'s. Find out why the nightly backups are failing, fix the cause properly, then run a backup now and make sure it works.',
      need: ['Open Windows Server Backup on DC01 and read the failed backup messages.', 'Find the cause. Double-click a failed message, and check the backup disk under All Backups.',
        'Free up space the safe way: delete the OLDEST backups and keep the newest 14.', 'Run a backup now (Backup Once) and check that it says Successful.', 'Leave the schedule alone: every night at 9:00 PM, the full server.'],
      intro: ['{name}! Hoo boy. Remember how backups saved the Secret Mochi Recipe?', 'I just opened Windows Server Backup on DC01. Red X\'s. Lots of red X\'s.',
        'Find out why the nightly backups are failing and fix it properly. Then run a backup now and make sure it really works.', 'Windows Server Backup is on DC01\'s desktop. Read the messages first: they tell you what went wrong.'],
      waiting: ['Windows Server Backup is on DC01\'s desktop. Double-click a failed message to see why it failed.'],
      thanks: ['Green check marks! I could cry. Actually, I am crying a little. Hoo.', 'Two weeks without a good backup and nobody noticed. From now on we read the backup messages every morning.'],
      lesson: {
        title: 'Fixing failed backups',
        why: ['A backup nobody checks is just a hope. DC01\'s nightly backups have failed for two weeks, and nobody noticed.',
          'The messages say why: "There is not enough space on the disk." The backup disk, E:, is packed with old backups going back months.',
          'The fix: delete the OLDEST backups, keep the recent ones (here, the newest 14), then run a backup now to prove it works. Deleting every backup frees space too, but then you could only go back one day.'],
        words: [['Backup version', 'One saved copy of the server from one backup run. You can recover from any version you still have.'], ['Retention', 'How long you keep old backups before deleting them.'],
          ['Windows Server Backup', 'The backup tool built into Windows Server. wbadmin is its command-line twin.'], ['Bare metal recovery', 'A backup that can rebuild the whole server onto an empty disk.']],
        guiLabel: 'Windows Server Backup', guiApp: 'backup',
        gui: ['Open Windows Server Backup and click Local Backup. Double-click a failed message and read the error.', 'Under All Backups, click View details: E: is almost completely full.',
          'The window can\'t delete old backups, so open PowerShell and run: wbadmin delete backup -keepVersions:14 (answer Y).',
          'Back in Windows Server Backup, click Backup Once..., choose Scheduled backup options, then Backup.', 'When it finishes, click Refresh (or press F5) and check the newest message says Successful.'],
        ps: ['Get-WBSummary', 'wbadmin delete backup -keepVersions:14 -quiet', 'Start-WBBackup -Policy (Get-WBPolicy)'],
        check: ['Get-WBSummary', 'Get-WBJob -Previous 1', 'LastBackupResultHR should be 0, and E: should have lots of free space.'],
        note: 'Windows Server Backup has no Delete button. Admins delete old backups with wbadmin delete backup, or Remove-WBBackupSet -KeepVersions 14 in PowerShell.',
      },
      findings: [
        { q: 'Why were the backups failing?', opts: ['The backup disk (E:) was full of old backups', 'The backup service was switched off', 'Someone deleted the schedule'], a: 0, why: 'Every failed message says "There is not enough space on the disk," and E: had 0.29 GB left.' },
        { q: 'How long were the backups failing before anyone noticed?', opts: ['Just last night', 'Two weeks (14 nights in a row)', 'Since the server was built'], a: 1, why: 'Fourteen failed nights. Check backup results every day, or set up an alert.' },
      ],
      setup(w) {
        const X = B(); X.ensure(w); const b = w.backup;
        b.policy = { on: true, time: '21:00', items: X.FULL.slice(), target: 'E:', dest: 'volume', vss: 'copy' };
        b.versions = []; b.jobs = []; b.disks['F:'].present = false;
        for (let k = 85; k >= 15; k--) X.addNight(w, k, true);
        for (let k = 14; k >= 1; k--) X.addNight(w, k, false);
        // E: is full: 0.29 GB left
        const vs = X.versionsOn(w, 'E:').slice(1), want = X.DISKS['E:'].cap - 0.29 - X.BASE, sum = vs.reduce((s, v) => s + v.delta, 0);
        let acc = 0; vs.forEach((v, i) => { v.delta = i < vs.length - 1 ? Math.round(v.delta * want / sum * 100) / 100 : Math.round((want - acc) * 100) / 100; acc += v.delta; });
        b.pending = 138.4;
      },
      after(w) { const X = B(); X.ensure(w); X.healthy(w); w.backup.disks['F:'].present = false; },
      checks: [
        { label: 'A backup ran and it worked', test: w => { const j = B().lastGood(w, 'E:'); return !!j && j.by !== 'story'; },
          fail: w => { const j = B().lastJob(w); return j && j.by !== 'story' ? `Your backup to ${B().tgtName(j.target)} failed: ${j.msg}` : 'Run a backup now (Backup Once) to prove it works.'; } },
        { label: 'At least a week of backups kept', test: w => B().versionsOn(w, 'E:').length >= 7,
          fail: w => `Only ${B().versionsOn(w, 'E:').length} backup${B().versionsOn(w, 'E:').length === 1 ? ' is' : 's are'} left on E:. Keep at least a week of history (the guide keeps 14), in case a problem is found late.` },
        { label: 'E: has room for the next backups', test: w => B().free(w, 'E:') >= 100, fail: w => `E: only has ${B().fmtGB(B().free(w, 'E:'))} free. Delete the oldest backups and keep the newest 14.` },
        { label: 'The schedule still backs up the full server', test: w => { const p = w.backup.policy; return !!p && B().FULL.every(i => p.items.includes(i)); },
          fail: 'The scheduled backup doesn\'t include everything now (bare metal recovery, system state, C: and D:). Put it back with Backup Schedule > Full server.' },
        { label: 'Nightly backups are still switched on', test: w => !!(w.backup.policy && w.backup.policy.on), fail: 'The scheduled backup is stopped. Turn it back on with Backup Schedule.' },
      ],
      targets: ['backup:*'], verify: ['backup:messages'],
      chips: ['wbadmin delete backup -keepVersions:14'],
      quickFn: w => { const X = B(); X.readMessages(w, 'check'); const j = X.lastJob(w), g = X.lastGood(w, 'E:');
        return ['Windows Server Backup on DC01:', `   Last backup:   ${j ? X.when(j.t) + '  ' + X.jobDesc(j) + (j.status === 'ok' ? '' : ' (' + j.msg + ')') : '(none)'}`, `   Last good one: ${g ? X.when(g.t) : '(none)'}`,
          `   Backups on E:: ${X.versionsOn(w, 'E:').length}`, `   E: free:       ${X.fmtGB(X.free(w, 'E:'))} of ${X.fmtGB(X.DISKS['E:'].cap)}`, `   Schedule:      ${w.backup.policy && w.backup.policy.on ? 'every day at ' + w.backup.policy.time + ', ' + w.backup.policy.items.map(X.itemName).join(', ') : 'stopped'}`]; },
    },
    // ---------------- t44: restore one file, from the right night, to another place ----------------
    {
      id: 't44', ch: 15, num: 1044, npc: 'dumpling', title: 'Prove the backup works',
      from: 'Dumpling Bao (dbao), Office Manager',
      get body() { return `On ${D(3)} afternoon I finished the Q3 budget (D:\\Shares\\Office\\Q3 Budget.xlsx). On ${D(2)} morning I saved a blank template over it by mistake! Please get back the ${D(3)} version from the backup and put it in D:\\Restore so I can compare. Don't touch the one I'm retyping!`; },
      get need() {
        return ['In Windows Server Backup, click Recover... and choose This server.', `Pick the backup from ${D(3)} at 9:00 PM: the last one before the blank template was saved.`,
          'Recover only Q3 Budget.xlsx from D:\\Shares\\Office. Not the whole volume!', 'Send it to another location: D:\\Restore.', 'Leave Dumpling\'s current Q3 Budget.xlsx alone.', 'Open D:\\Restore and check the file.'];
      },
      get intro() {
        return ['{name}! Oh, thank goodness. I did something silly.', `On ${D(3)} afternoon I finished the Q3 budget and sent it to Marsha. Then on ${D(2)} morning I opened it and saved an empty template right over it!`,
          'Since yesterday I\'ve been retyping it from memory, but the numbers are all wrong.', `Kiwi says DC01 backs up every night at 9. Can you get back the ${D(3)} version? Put it in D:\\Restore so I can compare. And please don't touch the one I'm retyping!`];
      },
      waiting: ['Windows Server Backup > Recover... > This server > pick the date > Files and folders.'],
      thanks: ['That\'s it! Every number, right where I left it. You\'re a hero.', 'Kiwi says a backup isn\'t really a backup until you\'ve restored from it. So now we know ours work!'],
      lesson: {
        title: 'Restoring one file from a backup',
        get why() {
          return ['A backup is only proven when you restore from it. Testing restores is the 0 in the 3-2-1-1-0 rule: zero errors when you recover.',
            `Pick the right point in time: the newest backup made BEFORE the mistake. Dumpling broke the file on ${D(2)} morning, so the ${D(3)} 9:00 PM backup has the good copy. Later backups saved the broken or retyped file.`,
            'Recover to ANOTHER location so nothing gets overwritten: Dumpling keeps her current file and can compare both. Never recover a whole volume to get one file back. That rolls back everyone\'s work.'];
        },
        words: [['Recover (restore)', 'Copy something back out of a backup.'], ['Point in time', 'The moment a backup was taken. You get the files exactly as they were then.'],
          ['Alternate location', 'Recovering into a different folder, so the current files stay untouched.'], ['Volume recovery', 'Putting back a WHOLE drive. Everything newer on it is lost.']],
        guiLabel: 'Windows Server Backup', guiApp: 'backup',
        get gui() {
          return ['In Windows Server Backup, click Recover... and choose This server.', `Click the bold date for ${D(3)}, keep the 9:00 PM time, then Next.`,
            'Choose Files and folders. Open DC01 > Data (D:) > Shares > Office and tick Q3 Budget.xlsx.', 'Choose Another location, type D:\\Restore, and keep "Create copies so that I have both versions".',
            'Click Recover. Then open File Explorer > Data (D:) > Restore and check the file (61 KB).'];
        },
        ps: ['Get-WBBackupSet | Select-Object VersionId,BackupTime', '# newest first: skip last night and the night before, take the next one', '$set = Get-WBBackupSet | Sort-Object BackupTime -Descending | Select-Object -Skip 2 -First 1',
          "Start-WBFileRecovery -BackupSet $set -SourcePath 'D:\\Shares\\Office\\Q3 Budget.xlsx' -TargetPath D:\\Restore -Option CreateCopyIfExists"],
        check: ['Get-ChildItem D:\\Restore', 'Get-ChildItem D:\\Shares\\Office', 'The copy in D:\\Restore should be 61 KB (Length 62464). Dumpling\'s own file should still be 47 KB (48128).'],
        note: 'Recovering into a new folder like D:\\Restore is the safe habit: nothing gets overwritten, and the person picks what to keep.',
      },
      findings: [
        { q: 'Which backup has Dumpling\'s good budget?', opts: ['Last night\'s (the newest one)', 'The one from 3 nights ago, before the blank template was saved', 'The oldest one on the disk'], a: 1, why: 'The newer backups saved the blank and retyped files. You want the newest backup from BEFORE the mistake.' },
        { q: 'Why recover to D:\\Restore instead of the original place?', opts: ['So Dumpling keeps her current file and can compare both', 'Backups can\'t go back to the original place', 'It\'s faster'], a: 0, why: 'Recovering somewhere else never overwrites anything. Then the person picks what to keep.' },
      ],
      setup(w) {
        const X = B(); X.ensure(w); X.healthy(w); w.backup.disks['F:'].present = false;
        for (const k of restoreKeys(w)) { delete w.files[k]; delete w.backup.made[k]; }
        addQ3(w);
      },
      after(w) {
        const X = B(); X.ensure(w);
        if (!office(w).some(f => f.name === Q3 && f.hist)) addQ3(w);
        if (!restored(w).some(f => f.ver === 'good')) {
          const good = q3hist()[1];
          if (!w.files['D:\\Restore']) { w.files['D:\\Restore'] = { files: [], snaps: [] }; w.backup.made['D:\\Restore'] = Date.now() - HOUR; }
          w.files['D:\\Restore'].files.push({ name: Q3, size: good.size, t: good.t, ver: 'good' });
        }
      },
      checks: [
        { label: 'The good Q3 budget is in D:\\Restore', test: w => restored(w).some(f => f.ver === 'good'),
          fail: w => { const c = restored(w); if (!c.length) return 'There\'s no Q3 Budget.xlsx in D:\\Restore yet. Recover it to another location: D:\\Restore.'; const v = c[c.length - 1];
            return `The copy in D:\\Restore is ${v.size} KB: ${VERS[v.ver] || 'not the right one'}. Dumpling needs the ${D(3)} 9:00 PM backup.`; } },
        { label: 'Dumpling\'s current file is untouched', test: w => office(w).some(f => f.name === Q3 && f.ver === 'redo'),
          fail: w => office(w).some(f => f.name === Q3) ? 'You overwrote Dumpling\'s current Q3 Budget.xlsx. She wanted to keep it and compare.' : 'Dumpling\'s current Q3 Budget.xlsx is gone from the Office share!' },
        { label: 'Only the one file was recovered', test: w => !(w.backup.recovers || []).some(r => r.kind === 'volume'),
          fail: 'You recovered the whole D: volume. That rolled every share on D: back in time and threw away everyone\'s newer work. Recover just the file.' },
        { label: 'No extra copies next to the original', test: w => !office(w).some(f => /^Copy (\(\d+\) )?of Q3 Budget/i.test(f.name)),
          fail: 'A recovered copy is sitting next to Dumpling\'s file in the Office share. She asked for it in D:\\Restore. Delete the extra copy from Office.' },
      ],
      targets: ['backup:recover', 'file:D:\\Restore*'], verify: ['file:D:\\Restore'],
      chips: ['D:\\Restore', 'Q3 Budget.xlsx', 'D:\\Shares\\Office'],
    },
    // ---------------- t45: 3-2-1-1-0 ----------------
    {
      id: 't45', ch: 15, num: 1045, npc: 'saffron', title: 'Ransomware-proof the backups',
      from: 'Saffron Whiskerton, SOC Lead',
      body: 'Ransomware gangs go after backups first. Ours are easy to reach: \\\\NAS01\\Backups lets Everyone change anything, and svc-backup (the account that writes the weekly copy) is a Domain Admin. Lock it down with 3-2-1-1-0: only svc-backup can write to the share, svc-backup moves from Domain Admins to Backup Operators, and we make an offline copy on the OFFSITE disk (F:).',
      need: ['In Shared Folders (connected to NAS01), open the Backups share\'s Share Permissions.', 'Remove Everyone. Give MOCHI\\svc-backup Change. (Administrators may have Read.)',
        'Take svc-backup out of Domain Admins and add it to Backup Operators. Don\'t delete or disable it: the weekly copy runs as svc-backup.', 'Back up DC01 to the OFFSITE disk (F:) with Backup Once.',
        'Check the share permissions again when you\'re done.'],
      intro: ['{name}, quick question: what\'s the first thing a ransomware gang looks for?', 'The backups. They delete them or scramble them, THEN they lock the real files, so you have no choice but to pay.',
        'After Crumble, Kiwi set up a weekly copy of our backups to \\\\NAS01\\Backups, written by an account called svc-backup. "Just for now" he shared it to Everyone and made svc-backup a Domain Admin.',
        'Let\'s fix that with the 3-2-1-1-0 rule. Marsha plugged the OFFSITE disk into DC01 (it\'s F:) so you can make an offline copy. She\'s taking it home tonight.'],
      waiting: ['Shared Folders is on DC01\'s desktop: Shares > Backups > Properties > Share Permissions.'],
      thanks: ['Locked down. Only svc-backup can write, it\'s not a Domain Admin anymore, and there\'s a copy no ransomware can reach: it\'s in Marsha\'s bag.', 'That\'s 3-2-1-1-0: 3 copies, 2 kinds of storage, 1 offsite, 1 offline, 0 errors. Lovely work.'],
      lesson: {
        title: 'Ransomware-proof backups (3-2-1-1-0)',
        why: ['Ransomware gangs go for the backups first, so make backups hard to reach. Follow 3-2-1-1-0: 3 copies of your data, on 2 kinds of storage, 1 copy offsite, 1 copy offline or immutable (can\'t be changed), and 0 errors when you test a restore.',
          'Everyone with Full Control means ANY infected PC can delete the backups. Only the account that writes them (svc-backup) should be able to change them. Backups hold everything, even payroll, so ordinary users shouldn\'t read them either.',
          'Least privilege: svc-backup only needs to back things up. Windows backups need Administrators or Backup Operators, so Backup Operators is enough. It\'s still a powerful group (it can read every file on DC01), so keep it small.',
          'An offline copy can\'t be reached over the network at all. The OFFSITE disk goes home with Marsha after the backup, which also makes it the offsite copy.'],
        words: [['3-2-1-1-0', '3 copies, 2 kinds of storage, 1 offsite, 1 offline or immutable, 0 errors on restore tests.'], ['Share permissions', 'Who can use a shared folder over the network: Read, Change (read and write), or Full Control.'],
          ['Backup Operators', 'A built-in Windows group that can back up and restore files without being a full admin.'], ['Immutable', 'Locked so nobody can change or delete it, not even an admin, until a date you pick.'],
          ['Air gap', 'A copy with no connection to any network, like a disk in a drawer.']],
        guiLabel: 'Shared Folders', guiApp: 'fsmgmt',
        gui: ['Open Shared Folders and click Shares. Double-click Backups (or select it and click Properties on the right), then open the Share Permissions tab.',
          'Select Everyone and click Remove. Click Add..., type svc-backup, click Check Names, then OK. Tick Allow for Change (Full Control stays unticked). Optional: add Administrators with Read. Click OK.',
          'Open AD Users and Computers > Users > svc-backup > Properties > Member Of. Remove Domain Admins. Click Add..., type Backup Operators, Check Names, OK.',
          'Open Windows Server Backup > Backup Once... > Different options > Full server > Local drives > OFFSITE (F:) > Backup.',
          'In Shared Folders, open Backups > Properties > Share Permissions again to check your work.'],
        ps: ['Get-SmbShareAccess -Name Backups -CimSession NAS01', 'Revoke-SmbShareAccess -Name Backups -AccountName Everyone -CimSession NAS01 -Force',
          "Grant-SmbShareAccess -Name Backups -AccountName 'MOCHI\\svc-backup' -AccessRight Change -CimSession NAS01 -Force",
          "Remove-ADGroupMember 'Domain Admins' -Members svc-backup -Confirm:$false", "Add-ADGroupMember 'Backup Operators' -Members svc-backup",
          'wbadmin start backup -backupTarget:F: -allCritical -include:C:,D: -quiet'],
        check: ['Get-SmbShareAccess -Name Backups -CimSession NAS01', 'Get-ADPrincipalGroupMembership svc-backup | Select-Object Name', 'Get-WBSummary', 'Only svc-backup should have Change or Full. No Everyone, no Domain Admins.'],
        note: 'Big backup systems can also make copies immutable: locked so even an admin can\'t delete them until a date you pick. The OFFSITE disk does the same job here, because once it\'s unplugged nothing on the network can touch it.',
      },
      findings: [
        { q: 'In 3-2-1-1-0, what is the second 1?', opts: ['One copy offline or immutable, so ransomware can\'t reach it', 'One backup every day', 'One admin account just for backups'], a: 0, why: 'Ransomware can only scramble what it can reach. An unplugged disk is out of reach.' },
        { q: 'Why move svc-backup out of Domain Admins?', opts: ['If its password were stolen, the attacker would own the whole domain', 'Domain Admins can\'t run backups', 'It makes backups slower'], a: 0, why: 'Least privilege: an account gets only what its job needs. Backup Operators can back up and restore, and not much else.' },
      ],
      setup(w) {
        const X = B(); X.ensure(w);
        const u = svcBackup(w);
        const da = A.findGroup(w, 'Domain Admins'); if (!da.members.includes(u.id)) da.members.push(u.id);
        const bo = A.findGroup(w, 'Backup Operators'); bo.members = bo.members.filter(m => m !== u.id);
        w.backup.nas = Object.assign(nasBase(), { acl: [{ who: 'Everyone', id: 'everyone', right: 'Full', type: 'Allow' }] });
        w.backup.disks['F:'].present = true;
        w.backup.versions = w.backup.versions.filter(v => v.target !== 'F:');
        w.backup.jobs = w.backup.jobs.filter(j => j.target !== 'F:');
      },
      after(w) {
        const X = B(); X.ensure(w);
        const u = svcBackup(w);
        const da = A.findGroup(w, 'Domain Admins'); da.members = da.members.filter(m => m !== u.id);
        const bo = A.findGroup(w, 'Backup Operators'); if (!bo.members.includes(u.id)) bo.members.push(u.id);
        w.backup.nas = Object.assign(nasBase(), { acl: NAS_FIXED() });
        if (!w.backup.versions.some(v => v.target === 'F:')) {
          const b = w.backup, t = Date.now() - 3 * HOUR, v = { id: 'v' + b.next++, t, target: 'F:', items: X.FULL.slice(), delta: 0, kind: 'once', by: 'story' };
          b.versions.push(v); b.jobs.push({ id: 'j' + b.next++, t, end: t + 38 * MIN, kind: 'once', target: 'F:', items: X.FULL.slice(), status: 'ok', by: 'story', ver: v.id });
        }
        w.backup.disks['F:'].present = false; // Marsha took it home
      },
      checks: [
        { label: '\\\\NAS01\\Backups is still shared', test: w => w.backup.nas.sharing, fail: 'You stopped sharing Backups, so the weekly copy has nowhere to go. Share it again (New-SmbShare on NAS01).' },
        { label: 'svc-backup can still write the backups', test: w => B().writers(w).includes('svc-backup'), fail: 'svc-backup can\'t write to the share anymore, so the weekly copy would fail. Give MOCHI\\svc-backup Change.' },
        { label: 'Nobody else can change the backups', test: w => w.backup.nas.sharing && B().writers(w).every(u => u === 'svc-backup'),
          fail: w => { const o = B().writers(w).filter(u => u !== 'svc-backup'); return `${o.length > 3 ? o.length + ' accounts, like ' + o.slice(0, 3).map(u => nm(w, u)).join(', ') + ',' : o.map(u => nm(w, u)).join(', ')} can still change or delete the backups. Only svc-backup should have Change or Full Control.`; } },
        { label: 'Ordinary users can\'t open the backups', test: w => !B().broadEntries(w).length, fail: w => `${B().broadEntries(w).map(e => e.who).join(', ')} can still open the backups, and they hold everything, even payroll. Remove ${B().broadEntries(w).length > 1 ? 'them' : 'it'} from the share.` },
        { label: 'svc-backup still exists and is enabled', test: w => !!U(w, 'svc-backup') && U(w, 'svc-backup').enabled, fail: w => U(w, 'svc-backup') ? 'svc-backup is disabled, so the weekly copy can\'t run. Enable it again.' : 'svc-backup was deleted, so the weekly copy can\'t run. It only needed fewer rights, not deleting.' },
        { label: 'svc-backup isn\'t a Domain Admin', test: w => !inGroup(w, 'svc-backup', 'Domain Admins'), fail: 'svc-backup is still in Domain Admins.' },
        { label: 'svc-backup is in Backup Operators', test: w => inGroup(w, 'svc-backup', 'Backup Operators'), fail: 'svc-backup isn\'t in Backup Operators, so it can\'t run backups. Add it (the group is in the Builtin folder).' },
        { label: 'An offline copy is on the OFFSITE disk (F:)', test: w => offsiteJobs(w).length > 0,
          fail: w => { const j = B().lastJob(w, x => x.target === 'F:' && x.by !== 'story'); return j ? `The backup to F: failed: ${j.msg}` : 'There\'s no new backup on the OFFSITE disk (F:) yet. Backup Once > Different options > Local drives > F:.'; } },
      ],
      targets: ['nas:share:backups', 'g:domain admins', 'g:backup operators', 'svc-backup', 'backup:*'], verify: ['nas:share:backups'],
      chips: ['svc-backup', 'MOCHI\\svc-backup', 'Backup Operators', 'NAS01'],
      quickFn: w => { B().shareRead(w, 'check');
        return ['\\\\NAS01\\Backups share permissions:', ...brief(w), `svc-backup is in: ${U(w, 'svc-backup') ? TK.H.groupsOf(w, 'svc-backup').join(', ') || '(no groups but Domain Users)' : '(svc-backup is gone!)'}`,
          `Backups on the OFFSITE disk (F:) made today: ${offsiteJobs(w).length}`]; },
    },
  ];

  TK.addChapter({ n: 15, name: 'Backup bakery', blurb: 'Fix failing backups, restore a lost file, and make backups ransomware-proof', sticker: 'safebox', job: 'Infrastructure Engineer', art: ART }, tickets, {
    job: { emoji: 'safebox', does: 'Keeps the servers, storage and backups running: plans for disk space, makes sure every backup works, and practices recovering before a disaster happens.',
      tools: 'Windows Server Backup, wbadmin, Shared Folders, PowerShell, storage and virtualization consoles', certs: 'CompTIA Server+, Microsoft Windows Server Hybrid Administrator Associate (exams AZ-800 and AZ-801)' },
    apps: ['backup', 'fsmgmt'],
    guides: [
      { id: 'backup', app: 'backup', title: 'Windows Server Backup', open: 'the <b>Windows Server Backup</b> icon on DC01\'s desktop, or Start > type <b>wbadmin.msc</b>.',
        html: '<ul><li><b>Local Backup</b> shows the <b>Messages</b> from the last week (double-click one for details), the last and next backup, and <b>All Backups</b>. Its <b>View details</b> shows how full the backup disk is.</li>'
          + '<li><b>Backup Schedule...</b> sets the nightly backup: what to back up (<b>Full server</b> is best), when, and where. <b>Stop backup</b> turns it off.</li>'
          + '<li><b>Backup Once...</b> runs a backup now. <b>Scheduled backup options</b> runs the normal one. <b>Different options</b> backs up to another disk (like an OFFSITE disk) or a shared folder.</li>'
          + '<li><b>Recover...</b> brings things back. Pick a date (dates in <b>bold</b> have backups), then <b>Files and folders</b> or a whole <b>Volume</b>. Recover single files to <b>another location</b> so nothing gets overwritten.</li>'
          + '<li>The window can\'t delete old backups. Use <b>wbadmin delete backup -keepVersions:14</b> in PowerShell to keep the newest 14.</li></ul>',
        ps: ['Get-WBSummary', 'Get-WBBackupSet | Select-Object VersionId,BackupTime', 'wbadmin get versions', 'wbadmin delete backup -keepVersions:14', 'Start-WBBackup -Policy (Get-WBPolicy)'] },
      { id: 'fsmgmt', app: 'fsmgmt', title: 'Shared Folders', open: 'the <b>Shared Folders</b> icon on DC01\'s desktop (it\'s connected to NAS01), or Start > type <b>fsmgmt.msc</b>.',
        html: '<ul><li><b>Shares</b> lists every shared folder. Names ending in $ are hidden admin shares that Windows makes by itself.</li>'
          + '<li>Double-click a share (or select it and click <b>Properties</b>) > <b>Share Permissions</b> shows who can use it: <b>Read</b>, <b>Change</b> (read and write) or <b>Full Control</b>.</li>'
          + '<li><b>Add...</b> an account: type its name and click <b>Check Names</b>. Select an account and click <b>Remove</b> to take it off. <b>Deny</b> beats Allow, so use it carefully.</li>'
          + '<li>Share permissions and the folder\'s NTFS permissions (the <b>Security</b> tab) both apply. Windows uses the stricter of the two.</li>'
          + '<li><b>Stop Sharing</b> takes the share off the network. Nobody can reach the files then, not even the backup account.</li></ul>',
        ps: ['Get-SmbShare -CimSession NAS01', 'Get-SmbShareAccess -Name Backups -CimSession NAS01', "Grant-SmbShareAccess -Name Backups -AccountName 'MOCHI\\svc-backup' -AccessRight Change -CimSession NAS01", 'Revoke-SmbShareAccess -Name Backups -AccountName Everyone -CimSession NAS01'] },
    ],
  });
  TK.addLabel((w, id) => B().label(w, id));
  TK.addNote((w, e) => B().note(w, e));
})();
