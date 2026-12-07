// side/sc200.js: Microsoft SC-200 side jobs. Both use Advanced hunting (js/hunt.js, js/apps/hunt.js).
//   s7: a look-alike supplier invoice hit 6 mailboxes and 2 people clicked.
//   s8: a crypto-miner on 3 PCs, but Defender only alerted on 2 of them.
(function () {
  'use strict';
  const TK = window.TICKETS; if (!TK || !TK.addSide) return;
  const { A, SEC, U, freshPwd, toolLog } = TK.H;
  const HN = () => window.HUNT;
  const OFFICE = 'D:\\Shares\\Office';
  const hunted = (w, c, table) => toolLog(w, c, 'hunt:query', e => e.d === table);
  const lc = s => String(s == null ? '' : s).toLowerCase();

  // ---------------- s7: the look-alike invoice ----------------
  const fakeCopies = w => w.portal.msgs.filter(m => m.camp === HN().FAKE_CAMP);
  const realSugar = w => w.portal.msgs.filter(m => lc(m.from) === 'orders@sugarsupply.example');
  const nameOf = (w, sam) => { const u = U(w, sam); return u ? (u.given || u.display || sam) : sam; };
  TK.addSide({
    id: 's7', side: true, cert: 'sc200', num: 2007, npc: 'dumpling', title: 'Sugar Supply sent a weird invoice',
    from: 'Dumpling Bao (dbao), Office Manager',
    body: 'Sugar Supply just emailed me an "overdue" invoice, #88214, with a late fee at 5 PM today. But we paid them last week, and their mail always comes from orders@sugarsupply.example. This one is from billing@sugarsupp1y.example. I didn\'t click anything. Did anyone else get it?',
    need: ['Open Advanced hunting (on DC01, or Mochi Security Center > Hunting).', 'Hunt EmailEvents: which mailboxes got mail from the look-alike domain?', 'Hunt UrlClickEvents: who clicked the link?', 'Soft delete every copy of the fake invoice. Leave the real Sugar Supply email alone.', 'Block the fake domain in the Tenant Allow/Block List (not the real one!).', 'Reset the passwords of the people who clicked.'],
    thanks: ['Every copy gone in a few minutes? Paperwork wishes it were that fast.', 'Biscuit says the fake page asked for her Microsoft password. Good thing you reset it! I\'m adding "check the spelling" to my sticky notes.'],
    lesson: {
      title: 'Hunting a phishing email with KQL',
      why: ['Advanced hunting lets you ask questions about everything Microsoft Defender saw: emails, link clicks, programs and files. You ask in KQL, the Kusto Query Language. A query starts with a table, then each | pipe sends the rows into the next step.',
        'Look-alike domains are a favorite trick. sugarsupp1y.example has the number 1 where the real one has the letter l. The attacker owns that domain, so SPF, DKIM and DMARC all pass: they prove which domain sent the mail, not that it\'s the company you think.',
        'Hunt wide, then act. EmailEvents shows every mailbox that got the email. UrlClickEvents shows who clicked. Delete every copy, block the domain, and reset the password of everyone who clicked, because the link led to a fake Microsoft sign-in page.'],
      words: [['KQL', 'Kusto Query Language. Start with a table, then filter with | where.'], ['EmailEvents', 'One row for every email delivered to every mailbox.'], ['UrlClickEvents', 'One row for every link someone clicked in an email. Safe Links records it.'], ['NetworkMessageId', 'The ID of one email. Every copy from the same send shares it.'], ['Look-alike domain', 'A domain made to look like a real one at a glance: sugarsupp1y vs sugarsupply.'], ['Soft delete', 'Takes the email out of the mailbox, but an admin can still bring it back.']],
      guiLabel: 'Advanced hunting', guiApp: 'hunt',
      gui: ['Open Advanced hunting on DC01 (or Mochi Security Center > Hunting > Advanced hunting).',
        'Run: `EmailEvents | where SenderFromDomain == "sugarsupp1y.example" | project Timestamp, RecipientEmailAddress, Subject, NetworkMessageId`',
        'Run: `UrlClickEvents | where Url has "sugarsupp1y.example" | project Timestamp, AccountUpn, Url, ActionType`',
        'Run the EmailEvents query again. Tick every row, then Take actions > Soft delete.',
        'Mochi Security Center > Policies & rules > Tenant Allow/Block Lists > Domains & addresses > Block: sugarsupp1y.example.',
        'AD Users and Computers: reset the password of each person who clicked.',
        'Run your EmailEvents query once more: LatestDeliveryLocation should say Deleted items.'],
      ps: ['# Reset the password of each person who clicked (UrlClickEvents shows who)', "Set-ADAccountPassword bhoneypaw -Reset -NewPassword (ConvertTo-SecureString 'Croissant#Moon26' -AsPlainText -Force)", 'Set-ADUser bhoneypaw -ChangePasswordAtLogon $true'],
      check: ['Run your EmailEvents query again: every copy says Deleted items under LatestDeliveryLocation.'],
      note: 'Never block a supplier\'s real domain by mistake: their invoices and order emails would quietly stop arriving. Compare the spelling letter by letter.',
    },
    findings: [
      { q: 'What gave the fake away?', opts: ['The domain sugarsupp1y.example has a 1 instead of an l', 'It came from a mochi.local address', 'SPF failed'], a: 0, why: 'Read domains letter by letter. The real supplier is sugarsupply.example.' },
      { q: 'SPF, DKIM and DMARC all passed. Why?', opts: ['The attacker owns sugarsupp1y.example, so the checks only prove the mail came from that look-alike domain', 'Sugar Supply\'s mail server was hacked', 'Passing checks mean the email is safe'], a: 0, why: 'Email authentication proves which domain sent a message. It can\'t tell you the domain belongs to someone you trust.' },
      { q: 'Who needs a new password?', opts: ['The two people UrlClickEvents shows clicking the link', 'All six people who got the email', 'Nobody: Safe Links allowed the click, so it was safe'], a: 0, why: 'The link went to a fake sign-in page. Anyone who clicked may have typed their password there. People who never clicked don\'t need a reset.' },
    ],
    setup(w) { HN().SC.invoice(w); w.hunt.s7at = Date.now(); }, after() { },
    checks: [
      { label: 'Every copy of the fake invoice is deleted', test: w => fakeCopies(w).length > 0 && fakeCopies(w).every(m => m.deleted), fail: w => { const left = fakeCopies(w).filter(m => !m.deleted); return `${left.length} cop${left.length === 1 ? 'y is' : 'ies are'} still in a mailbox (${left.map(m => m.box).join(', ')}). Hunt EmailEvents for the look-alike domain and soft delete every row.`; } },
      { label: 'The real Sugar Supply email is still there', test: w => realSugar(w).every(m => !m.deleted), fail: 'You deleted the real email from orders@sugarsupply.example. Restore it: only the look-alike is fake.' },
      { label: 'sugarsupp1y.example is blocked', test: w => SEC.isBlocked(w, 'anyone@' + HN().FAKE_DOM), fail: w => SEC.isBlocked(w, HN().FAKE_FROM) ? 'You blocked one address. Block the whole domain sugarsupp1y.example: attackers just change the name before the @.' : 'Block sugarsupp1y.example in Tenant Allow/Block Lists > Domains & addresses.' },
      { label: 'The real sugarsupply.example is not blocked', test: w => !SEC.isBlocked(w, 'orders@sugarsupply.example'), fail: 'You blocked the real supplier, sugarsupply.example! Their invoices and order emails would stop arriving. Remove that block.' },
      { label: 'Everyone who clicked has a new password', test: (w, c) => HN().CLICKERS.every(s => freshPwd(w, s, c)), fail: (w, c) => `${HN().CLICKERS.filter(s => !freshPwd(w, s, c)).map(s => nameOf(w, s)).join(' and ')} clicked the link but still ha${HN().CLICKERS.filter(s => !freshPwd(w, s, c)).length > 1 ? 've' : 's'} the old password. UrlClickEvents shows who clicked.` },
      { label: 'You hunted EmailEvents and UrlClickEvents', test: (w, c) => hunted(w, c, 'EmailEvents') && hunted(w, c, 'UrlClickEvents'), fail: (w, c) => `Run a query on ${hunted(w, c, 'EmailEvents') ? 'UrlClickEvents' : 'EmailEvents'} in Advanced hunting. That's how you know you found every copy and every click.` },
    ],
    targets: w => fakeCopies(w).map(m => 'mail:' + m.id).concat(['block:' + HN().FAKE_DOM, 'block:' + HN().FAKE_FROM], HN().CLICKERS.map(s => { const u = U(w, s); return u ? u.id : 'u:none'; })),
    verify: ['hunt:query'],
    quickFn: w => {
      const e = HN().run(w, 'EmailEvents | where SenderFromDomain in ("sugarsupp1y.example", "sugarsupply.example") | project RecipientEmailAddress, SenderFromDomain, LatestDeliveryLocation | sort by SenderFromDomain asc', 'check');
      const k = HN().run(w, 'UrlClickEvents | where Url has "sugarsupp1y.example" | project AccountUpn, ActionType', 'check');
      const out = ['Kiwi\'s checker ran two hunting queries:', '', 'EmailEvents | where SenderFromDomain in ("sugarsupp1y.example", "sugarsupply.example")'];
      for (const r of (e.rows || [])) out.push(`   ${r.RecipientEmailAddress.padEnd(24)} ${r.SenderFromDomain.padEnd(22)} ${r.LatestDeliveryLocation}`);
      out.push('', 'UrlClickEvents | where Url has "sugarsupp1y.example"');
      for (const r of (k.rows || [])) { const sam = r.AccountUpn.split('@')[0], u = U(w, sam); out.push(`   ${r.AccountUpn.padEnd(24)} ${r.ActionType.padEnd(14)} password changed: ${u && u.pwdSet >= (w.hunt.s7at || 0) ? 'yes' : 'not yet'}`); }
      out.push('', `Blocked: sugarsupp1y.example ${SEC.isBlocked(w, 'x@sugarsupp1y.example') ? 'yes' : 'NO'}   sugarsupply.example (the real one) ${SEC.isBlocked(w, 'x@sugarsupply.example') ? 'YES (oops)' : 'no'}`);
      return out;
    },
    chips: ['sugarsupp1y.example', 'EmailEvents', 'UrlClickEvents'],
  });

  // ---------------- s8: two alerts, three miners ----------------
  const victims = () => HN().VICTIMS;
  const quarOn = (w, v) => HN().isQuarantined(w, v.device, HN().MINER_SHA);
  const batLeft = w => !!(w.files && w.files[OFFICE] && w.files[OFFICE].files.some(f => f.name === 'SpeedUp.bat'));
  const OFFICE_FILES = ['Payroll 2026.xlsx', 'Staff Handbook.pdf', 'Shift Schedule December.xlsx', 'Supplier Contacts.xlsx'];
  TK.addSide({
    id: 's8', side: true, cert: 'sc200', num: 2008, npc: 'kiwi', title: 'Two alerts, three miners',
    from: 'Kiwi Byteworth (kbyteworth), IT Lead',
    body: 'Hoo. Defender raised two \'CoinMiner\' alerts overnight: OFFICE-PC-01 and LAPTOP-05. Where there are two, there are usually more. Hunt down every copy, stop it, and find out how it got in. And please don\'t cut anyone off the network who doesn\'t need it: the cafe opens at 8.',
    need: ['Open the CoinMiner alerts in Mochi Security Center > Alerts and note the file and its SHA256.', 'In Advanced hunting, search DeviceProcessEvents for that SHA256. Which devices ran it?', 'One device has no alert: the file has a different name there.', 'Tick a miner row for each device, then Take actions > Stop and quarantine file.', 'Find how it spread (DeviceFileEvents) and delete the source from \\\\DC01\\Office.', 'Don\'t isolate devices that don\'t need it.'],
    thanks: ['Three for three! And the one without an alert was hiding as MochiPOSHelper.exe. Sneaky.', 'Jelly feels awful about SpeedUp.bat. I told her the truth: asking IT first is the real speed up. Hoo.'],
    lesson: {
      title: 'Alerts miss things: hunt by hash',
      why: ['Alerts are a starting point, not the whole story. Defender alerted on two PCs, but the same file can sit on others that never raised an alert.',
        'File names are easy to change. A file\'s SHA256 hash isn\'t: change one byte and the hash is completely different. Same hash means same file, so hunting by hash finds every copy, whatever it\'s called.',
        'Then find where it came from. DeviceFileEvents shows who created the file and where. Stop and quarantine it on every device, then remove the source so nobody runs it again.'],
      words: [['SHA256', 'A fingerprint of a file. Same file, same hash.'], ['DeviceProcessEvents', 'One row for every program that started on a device.'], ['DeviceFileEvents', 'Files created, changed, renamed or deleted on a device.'], ['Stop and quarantine file', 'Defender stops the running program and locks the file away on that device.'], ['Crypto-miner', 'Malware that burns your CPU to make cryptocurrency for someone else.'], ['Patient zero', 'The first device that got infected.']],
      guiLabel: 'Advanced hunting', guiApp: 'hunt',
      gui: ['Mochi Security Center > Alerts: open a \'CoinMiner\' alert. Note the file name and SHA256.',
        'Advanced hunting: `DeviceProcessEvents | where FileName == "speedup.exe" | project Timestamp, DeviceName, FolderPath, SHA256`',
        'Click a SHA256 value and press Filter on this value. Delete the FileName line and run it again: a third device shows up.',
        'Tick one row for each device, then Take actions > Stop and quarantine file.',
        'Where did it come from? `DeviceFileEvents | where FileName =~ "SpeedUp.bat"`',
        'File Explorer on DC01: open D:\\Shares\\Office (\\\\DC01\\Office) and delete SpeedUp.bat.',
        'Run your query again to check your work.'],
      ps: [],
      check: ['DeviceFileEvents shows FileDeleted for every copy of the miner, and for SpeedUp.bat on DC01.'],
      note: 'Isolating a device cuts it off the network. That\'s right for ransomware, but too much for a miner you can stop and quarantine: the cafe needs FRONT-PC-02 to take orders.',
    },
    findings: [
      { q: 'How did the miner get onto the PCs?', opts: ['People ran SpeedUp.bat from the \\\\DC01\\Office share', 'A phishing email with an attachment', 'It spread over the Wi-Fi by itself'], a: 0, why: 'Jelly downloaded SpeedUp.bat, ran it, then put it on the Office share and told coworkers to try it.' },
      { q: 'How did you find the PC with no alert?', opts: ['Same SHA256 hash, different file name', 'It had the most alerts', 'Its name had "miner" in it'], a: 0, why: 'On FRONT-PC-02 the miner is called MochiPOSHelper.exe, but its SHA256 matches speedup.exe exactly.' },
      { q: 'Where was the miner sending its work?', opts: ['pool.coinpaws.example on port 4444', 'DC01 on port 445', 'login.microsoftonline.com'], a: 0, why: 'Its command line says -o stratum+tcp://pool.coinpaws.example:4444: a mining pool.' },
    ],
    setup(w) { HN().SC.miner(w); }, after() { },
    checks: victims().map(v => ({
      label: `The miner is stopped and quarantined on ${v.device}${v.alert ? '' : ' (no alert there!)'}`,
      test: w => quarOn(w, v),
      fail: v.alert ? `${v.file} is still running on ${v.device}. Select its row in your hunting results and Take actions > Stop and quarantine file.` : 'One device ran the miner without raising an alert. Hunt DeviceProcessEvents by the SHA256, not the file name: the copy there has a different name.',
    })).concat([
      { label: 'SpeedUp.bat is gone from the Office share', test: w => !batLeft(w), fail: 'SpeedUp.bat is still on \\\\DC01\\Office, so anyone can run it again. Delete it in File Explorer (D:\\Shares\\Office).' },
      { label: 'The Office share\'s real files are still there', test: w => OFFICE_FILES.every(n => w.files[OFFICE].files.some(f => f.name === n)), fail: 'You deleted a real file from the Office share. Only SpeedUp.bat had to go: restore the rest from the Recycle Bin or Previous Versions.' },
      { label: 'You hunted the device tables', test: (w, c) => hunted(w, c, 'DeviceProcessEvents') || hunted(w, c, 'DeviceFileEvents'), fail: 'Run a query on DeviceProcessEvents in Advanced hunting. The alerts alone don\'t show every device.' },
    ]),
    notes: [{ test: (w, c) => w.log.some(e => e.t >= c.start && e.op === 'isolate'), msg: 'You isolated a device. For a miner you can stop and quarantine, that\'s more than needed: the device can\'t work until someone releases it.' }],
    targets: w => victims().map(v => `hunt:quarantine:${v.device}:${lc(v.file)}`).concat(['file:' + OFFICE, 'hunt:quarantine:LAPTOP-05:speedup.bat', 'hunt:quarantine:DC01:speedup.bat'],
      w.portal.alerts.filter(a => a.camp === 'miner').map(a => 'alert:' + a.id), w.portal.msgs.filter(m => m.camp === 'c-speedup-tip').map(m => 'mail:' + m.id)),
    verify: ['hunt:query'],
    quickFn: w => {
      const r = HN().run(w, `DeviceProcessEvents | where SHA256 == "${HN().MINER_SHA}" | summarize Launches = count(), LastSeen = max(Timestamp) by DeviceName, FileName`, 'check');
      const out = ['Kiwi\'s checker hunted the miner\'s SHA256:', ''];
      for (const x of (r.rows || [])) out.push(`   ${x.DeviceName.padEnd(14)} ${x.FileName.padEnd(20)} quarantined: ${HN().isQuarantined(w, x.DeviceName, HN().MINER_SHA) ? 'yes' : 'NO'}`);
      out.push('', `SpeedUp.bat on \\\\DC01\\Office: ${batLeft(w) ? 'STILL THERE' : 'deleted'}`);
      const iso = w.portal.devices.filter(d => d.isolated && /^(OFFICE|FRONT|LAPTOP-05|BAKERY|IT-)/.test(d.name)).map(d => d.name);
      out.push(`Office and cafe PCs cut off the network: ${iso.length ? iso.join(', ') : 'none (good: they can keep working)'}`);
      return out;
    },
    chips: ['speedup.exe', 'SpeedUp.bat', 'DeviceProcessEvents', 'SHA256'],
  });

  // ---------------- change log names and ticket notes ----------------
  TK.addLabel((w, id) => {
    if (id === 'hunt:query') return 'an Advanced hunting query';
    const m = /^hunt:quarantine:([^:]+):(.+)$/.exec(id);
    if (m) return `${m[2]} on ${m[1]}`;
    return null;
  });
  TK.addNote((w, e) => {
    const m = /^hunt:quarantine:([^:]+):(.+)$/.exec(String(e.id));
    if (m) return `Stopped and quarantined ${e.d || m[2]} on ${m[1]} (Advanced hunting > Take actions).`;
    return null;
  });
})();
