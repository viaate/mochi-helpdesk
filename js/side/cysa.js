// side/cysa.js: CompTIA CySA+ side jobs. s9: check a threat bulletin's indicators before blocking them.
// s10: piece together an intrusion from the Security log, then contain it. Both use the Threat Intelligence app (js/intel.js).
(function () {
  'use strict';
  const TK = window.TICKETS, H = TK.H, A = H.A, SEC = H.SEC, U = H.U, inGroup = H.inGroup, toolLog = H.toolLog;
  const I = () => window.INTEL;
  const MIN = 60000;

  // ---------------- s9: the threat bulletin ----------------
  const IOC = () => I().BULLETINS.flash.iocs; // 203.0.113.66, crumble-update.example, invoice hash, 13.107.42.14, 198.51.100.201
  const BAD9 = () => IOC().slice(0, 3), GOOD9 = () => IOC().slice(3);
  const looked = (w, c, v) => toolLog(w, c, 'intel:lookup:' + v);
  const actionOf = (w, v) => { const i = I().indicator(w, v); return i ? i.action : 'none'; };

  TK.addSide({
    id: 's9', side: true, cert: 'cysa', num: 2009, npc: 'saffron', title: 'A threat bulletin with 5 indicators',
    from: 'Saffron Whiskerton, SOC Lead',
    body: 'The Bakery-ISAC just sent a FLASH bulletin about the Crumble gang. It lists 5 indicators. Look up every one in Threat Intelligence, then block the ones that are really bad as custom indicators. Bulletins get things wrong sometimes, so don\'t block anything you haven\'t checked.',
    need: ['Open Threat Intelligence on DC01. Read the FLASH bulletin in Bulletins.', 'Look up all 5 indicators.', 'Add a custom indicator that blocks each one that is really malicious.', 'Don\'t block anything that is clean: check who owns it first.', 'Open Indicators at the end to check your list.'],
    thanks: ['Three blocked, two left alone. That\'s exactly right.', 'If we\'d blocked that Microsoft address, nobody could open OneDrive tomorrow. And blocking Sugar Supply would have stopped our sugar. You checked first. That\'s the whole job.'],
    lesson: {
      title: 'Check indicators before you block them',
      why: ['An indicator of compromise (IOC) is a clue left by an attack: an IP address, a domain, or a file hash. Groups like an ISAC (Information Sharing and Analysis Center) share them so everyone can block the same attackers.',
        'Shared lists make mistakes. Infected PCs also talk to normal services like Microsoft 365, and attackers copy real companies\' names. Look every indicator up first: who owns it, what is it, and has anyone else reported it?',
        'Then block the bad ones as custom indicators in Microsoft Defender. An indicator works on every PC and laptop that has Defender, not just on one server. Files are blocked by their SHA-256 hash, because anyone can rename a file but the hash stays the same.'],
      words: [['IOC', 'Indicator of compromise: a clue an attack left behind, like a bad IP address, domain or file hash.'], ['ISAC', 'Information Sharing and Analysis Center: a group where companies in one industry share threat warnings.'], ['Defanged', 'Written with [.] instead of . so nobody clicks it by accident. 203.0.113[.]66 means 203.0.113.66.'], ['Custom indicator', 'A Defender rule that blocks (or warns about, or allows) one IP, domain or file on every device.'], ['False positive', 'Something flagged as bad that is actually fine.']],
      guiLabel: 'Threat Intelligence', guiApp: 'intel',
      gui: ['Open Threat Intelligence on DC01. Open Bulletins and click the FLASH bulletin.', 'Press Look up next to each indicator. Read Reputation, Owner and the analyst note.', 'For each Malicious one, press Add indicator. Keep the action on Block (Block and remediate for the file), give it a title, and Save.', 'Leave the Clean ones alone. Microsoft 365 and Sugar Supply aren\'t attackers.', 'Open Indicators and check the list: 3 blocks, nothing else.'],
      ps: [], check: ['Indicators lists exactly 3 blocks: 203.0.113.66, crumble-update.example and the invoice_viewer.exe hash.'],
      note: 'Real Defender also has an Allow action. Teams use it carefully for known-good tools that get flagged by mistake.',
    },
    findings: [
      { q: 'Why not block 13.107.42.14?', opts: ['It\'s Microsoft 365: every PC talks to it, so blocking it would break OneDrive and Teams', 'Microsoft addresses can\'t be blocked', 'It\'s already blocked by the firewall'], a: 0, why: 'Infected PCs talk to Microsoft 365 like every other PC. That doesn\'t make Microsoft the attacker.' },
      { q: 'What is 198.51.100.201 really?', opts: ['Sugar Supply\'s real mail server: the phishing only copied their name', 'The Crumble gang\'s mail server', 'A new address nobody has seen'], a: 0, why: 'Its mail passes SPF, DKIM and DMARC, and it\'s been sending our sugar orders for years.' },
      { q: 'DC01\'s firewall already blocks 203.0.113.66. Why add a custom indicator too?', opts: ['The indicator protects every PC and laptop with Defender, not just DC01', 'Two blocks are twice as strong', 'The firewall rule expires tonight'], a: 0, why: 'A firewall rule on DC01 only protects DC01. The laptops and front counter PCs talk to the internet directly.' },
      { q: 'Why block invoice_viewer.exe by its hash and not its name?', opts: ['Anyone can rename a file, but the hash only matches that exact file', 'Hashes are shorter', 'File names are secret'], a: 0, why: 'Change one byte and the SHA-256 hash changes completely. Change the name and the hash stays the same.' },
    ],
    setup(w) { I().ensure(w); I().addBulletin(w, 'flash'); }, after() { },
    checks: [
      { label: 'You looked up all 5 indicators', test: (w, c) => IOC().every(x => looked(w, c, x.value)), fail: (w, c) => `Look these up in Threat Intelligence first: ${IOC().filter(x => !looked(w, c, x.value)).map(x => x.type === 'hash' ? 'the invoice_viewer.exe hash' : x.value).join(', ')}.` },
      { label: '203.0.113.66 is blocked', test: w => I().isBlocked(w, '203.0.113.66'), fail: w => `203.0.113.66 isn't blocked by a custom indicator (now: ${actionOf(w, '203.0.113.66')}). Add an IP address indicator with Block.` },
      { label: 'crumble-update.example is blocked', test: w => I().isBlocked(w, 'crumble-update.example'), fail: 'crumble-update.example isn\'t blocked. Add a Domain indicator with Block.' },
      { label: 'invoice_viewer.exe is blocked by its hash', test: w => I().isBlocked(w, I().HASH.invoice), fail: 'The invoice_viewer.exe hash isn\'t blocked. Add a File hash indicator with Block and remediate.' },
      { label: 'Microsoft 365 still works', test: w => !I().isStopped(w, '13.107.42.14'), fail: 'You blocked (or warned about) 13.107.42.14. That\'s Microsoft 365, not the attacker: delete that indicator.' },
      { label: 'Sugar Supply\'s mail still gets through', test: w => !I().isStopped(w, '198.51.100.201') && !I().isStopped(w, 'sugarsupply.example') && !SEC.isBlocked(w, 'orders@sugarsupply.example'), fail: 'You blocked Sugar Supply, our real supplier. Their mail server is 198.51.100.201 and it\'s clean: remove that block.' },
    ],
    targets: ['ind:*'], verify: ['intel:indicators'],
    quickFn: w => ['Bulletin indicators:'].concat(IOC().map(x => `   ${(x.type === 'hash' ? 'invoice_viewer.exe hash' : x.value).padEnd(24)} ${I().info(x.value).rep.padEnd(10)} indicator: ${actionOf(w, x.value)}`),
      ['', `Custom indicators: ${w.intel ? w.intel.indicators.length : 0}`]),
    chips: ['203.0.113.66', 'crumble-update.example', '13.107.42.14', '198.51.100.201'],
  });

  // ---------------- s10: an old test account woke up ----------------
  const ATK = '198.51.100.99', ATK_PC = 'DESKTOP-R8T3K2V';
  const daExtra = w => { const g = A.findGroup(w, 'Domain Admins'); return g ? g.members.map(id => A.byId(w, id)).filter(o => o && o.type === 'user' && !['administrator', 'kbyteworth'].includes(A.lc(o.sam))) : []; };
  function intrusion(w) {
    const now = Date.now();
    const vendor = w.fw.rules.find(r => r.name === 'Temp vendor RDP access'); if (vendor) vendor.enabled = true; // "the POS vendor needed it for an update"
    const da = A.findGroup(w, 'Domain Admins');
    let m = U(w, 'mtest');
    if (!m) {
      m = A.createUser(w, { sam: 'mtest', name: 'mtest', parent: A.OU.users, pwd: 'Welcome#2Mochi', enabled: true, desc: 'Test account for the POS install (2023). Delete after go-live!' }, 'story');
      m.created = now - 3 * 365 * 86400000; m.pwdSet = m.created; m.pwd = 'Bakery2023';
      if (!da.members.includes(m.id)) da.members.push(m.id);
    }
    // Low and slow: 4 guesses every 35 minutes stays under the lockout policy (5 bad passwords within 30 minutes).
    const t0 = now - 6 * 60 * MIN;
    let t = t0, port = 50211;
    const fail = (user, sub) => { SEC.addEvent(w, 'Security', 4625, t, { user, ip: ATK, ws: ATK_PC, port: port++, type: 3, sub }); t += 20000; };
    for (const [u, sub] of [['administrator', '0xC000006A'], ['admin', '0xC0000064'], ['test', '0xC0000064'], ['backup', '0xC0000064'], ['scanner', '0xC0000064'], ['administrator', '0xC000006A']]) fail(u, sub);
    for (let round = 0; round < 6; round++) { t = t0 + 3 * MIN + round * 35 * MIN; for (let k = 0; k < 4; k++) fail('mtest', '0xC000006A'); }
    t = t0 + 3 * MIN + 6 * 35 * MIN + 40000;
    const tIn = t;
    SEC.addEvent(w, 'Security', 4624, tIn, { user: 'mtest', ip: ATK, ws: ATK_PC, port: port++, type: 10, lid: '0x9C2E41', admin: true });
    SEC.addEvent(w, 'Security', 4672, tIn + 1000, { user: 'mtest', lid: '0x9C2E41' });
    m.lastLogon = tIn;
    let s = U(w, 'svc-maint');
    if (!s) {
      s = A.createUser(w, { sam: 'svc-maint', name: 'svc-maint', parent: A.OU.users, pwd: 'Maint!Svc#20261', enabled: true, desc: '' }, 'story');
      if (!da.members.includes(s.id)) da.members.push(s.id);
    }
    const tMk = tIn + 6 * MIN;
    s.created = tMk; s.modified = tMk + 61000; s.lastLogon = tMk + 19 * MIN;
    SEC.addEvent(w, 'Security', 4720, tMk, { subj: 'mtest', user: 'svc-maint', lid: '0x9C2E41' });
    SEC.addEvent(w, 'Security', 4724, tMk + 5000, { subj: 'mtest', user: 'svc-maint', lid: '0x9C2E41' });
    SEC.addEvent(w, 'Security', 4722, tMk + 8000, { subj: 'mtest', user: 'svc-maint', lid: '0x9C2E41' });
    SEC.addEvent(w, 'Security', 4728, tMk + 61000, { subj: 'mtest', user: 'svc-maint', group: 'Domain Admins', memberDn: 'CN=svc-maint,CN=Users,DC=mochi,DC=local', lid: '0x9C2E41' });
    SEC.addEvent(w, 'Security', 4634, tMk + 9 * MIN, { user: 'mtest', lid: '0x9C2E41' });
    SEC.addEvent(w, 'Security', 4624, tMk + 19 * MIN, { user: 'svc-maint', ip: ATK, ws: ATK_PC, port: port++, type: 10, lid: '0x9D0A17', admin: true });
    SEC.addEvent(w, 'Security', 4672, tMk + 19 * MIN + 1000, { user: 'svc-maint', lid: '0x9D0A17' });
    SEC.addEvent(w, 'Security', 4634, tMk + 52 * MIN, { user: 'svc-maint', lid: '0x9D0A17' });
  }
  const blocksAtk = w => SEC.fwBlocks(w, ATK, 'in');

  TK.addSide({
    id: 's10', side: true, cert: 'cysa', num: 2010, npc: 'marsha', title: 'An old test account woke up',
    from: 'Marsha Mallow (mmallow), CEO',
    body: 'Kiwi\'s weekly report says Domain Admins has two names nobody recognizes: mtest and svc-maint. Kiwi is at the dentist. Can you find out what happened, from the very first step, and lock it all down? Keep the accounts as evidence: disable them, don\'t delete them.',
    need: ['In Event Viewer, build the timeline from the Security log: failed sign-ins (4625), the successful one (4624), the new account (4720) and the group change (4728).', 'Look up the attacker\'s IP address in Threat Intelligence.', 'Block that address on DC01\'s firewall, and close the door it came in through.', 'Disable mtest and svc-maint, and take both out of Domain Admins. Don\'t delete them.', 'Open Domain Admins one last time to check its members.'],
    thanks: ['So it started with a test account from 2023 that nobody deleted. And a firewall rule for the oven repair company that got turned back on. Two small things, one big mess.', 'Thank you. I\'m adding "delete old test accounts" to Kiwi\'s list. In red. Twice.'],
    lesson: {
      title: 'Build the timeline, then contain it',
      why: ['Incident response starts with a timeline: what happened first, and what came next. The Security log has it all. 4625 is a failed sign-in, 4624 a successful one, 4672 means an admin signed in, 4720 means an account was created, and 4728 means someone was added to a group like Domain Admins.',
        'Look for the pattern. Lots of 4625s from one outside address is password guessing. If they come a few at a time, slowly, the attacker is staying under the lockout limit. Then a 4624 from the same address means a guess worked.',
        'Containment comes next: block the address, close the way in, and turn off every account the attacker used or made. Disable, don\'t delete: the accounts and their history are evidence. And look the address up: threat intelligence tells you if others have seen it too.'],
      words: [['Timeline', 'The events of an attack in order, from first step to last.'], ['Brute force', 'Guessing passwords again and again until one works.'], ['Low and slow', 'Guessing just a few times at a time, so the account never locks out.'], ['Persistence', 'A way for an attacker to come back later, like a new admin account.'], ['Containment', 'Stopping the attack from going further: block, disable, isolate.']],
      guiLabel: 'Event Viewer, Threat Intelligence, Firewall and AD Users and Computers', guiApp: 'eventvwr',
      gui: ['Event Viewer > Windows Logs > Security > Filter Current Log: 4625,4624,4672,4720,4728. Read Account Name, Source Network Address and the times.', 'Threat Intelligence: look up 198.51.100.99.', 'Windows Defender Firewall > Inbound Rules > New Rule > Custom > All programs > Any protocol > Remote IP: 198.51.100.99 > Block the connection.', 'In Inbound Rules, find "Temp vendor RDP access" (on again!) and Disable Rule.', 'AD Users and Computers > Users: right-click mtest > Disable Account. Same for svc-maint.', 'Double-click Domain Admins > Members: remove mtest and svc-maint. OK. Then open Domain Admins again to check.'],
      ps: ["Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4720,4728} -MaxEvents 4 | Format-List TimeCreated,Id,Message","New-NetFirewallRule -DisplayName 'Block 198.51.100.99' -Direction Inbound -RemoteAddress 198.51.100.99 -Action Block", "Disable-NetFirewallRule -DisplayName 'Temp vendor RDP access'", 'Disable-ADAccount mtest', 'Disable-ADAccount svc-maint', "Remove-ADGroupMember 'Domain Admins' -Members mtest,svc-maint"],
      check: ["Get-ADGroupMember 'Domain Admins' | Select-Object Name", 'Get-ADUser mtest | Select-Object Name,Enabled', 'Get-ADUser svc-maint | Select-Object Name,Enabled'],
      note: 'In a real incident you\'d also reset passwords for every account the attacker could have seen, and check every PC they signed in to. Kiwi will do that part tomorrow.',
    },
    findings: [
      { q: 'What happened first?', opts: ['Slow password guessing on mtest from 198.51.100.99 (4625)', 'svc-maint was created (4720)', 'mtest signed in (4624)'], a: 0, why: 'Hours of 4625 failures come first. Then one 4624 success, then the new account.' },
      { q: 'Who created svc-maint?', opts: ['mtest, signed in from 198.51.100.99', 'Kiwi (kbyteworth)', 'Administrator'], a: 0, why: 'The 4720 event\'s Subject is mtest, a few minutes after mtest\'s 4624 from 198.51.100.99.' },
      { q: 'Which event shows svc-maint joining Domain Admins?', opts: ['4728', '4720', '4624'], a: 0, why: '4728: a member was added to a security-enabled global group. 4720 is the account being created.' },
      { q: 'Why did mtest never lock out?', opts: ['The attacker guessed 4 times every 35 minutes, under the limit of 5 bad passwords in 30 minutes', 'mtest can\'t be locked out', 'The lockout policy was turned off'], a: 0, why: 'The bad-password counter resets after 30 minutes. Low and slow guessing never reaches 5.' },
    ],
    setup(w) { I().ensure(w); intrusion(w); }, after() { },
    checks: [
      { label: 'svc-maint is disabled', test: w => !!U(w, 'svc-maint') && !U(w, 'svc-maint').enabled, fail: 'svc-maint is still turned on. Disable it.' },
      { label: 'svc-maint isn\'t a Domain Admin', test: w => !inGroup(w, 'svc-maint', 'Domain Admins'), fail: 'svc-maint is still in Domain Admins.' },
      { label: 'mtest is disabled', test: w => !!U(w, 'mtest') && !U(w, 'mtest').enabled, fail: 'mtest is still turned on. That\'s the account the attacker guessed: disable it.' },
      { label: 'Only Administrator and Kiwi are Domain Admins', test: w => !daExtra(w).length, fail: w => `${daExtra(w).map(o => o.sam).join(', ')} is still in Domain Admins.` },
      { label: 'Administrator and Kiwi are still Domain Admins', test: w => inGroup(w, 'Administrator', 'Domain Admins') && inGroup(w, 'kbyteworth', 'Domain Admins'), fail: 'You removed Administrator or Kiwi from Domain Admins!' },
      { label: 'Both accounts still exist (evidence)', test: w => !!U(w, 'mtest') && !!U(w, 'svc-maint'), fail: w => `${['mtest', 'svc-maint'].filter(s => !U(w, s)).join(' and ')} was deleted. We needed it as evidence: disable, don't delete.` },
      { label: 'DC01 blocks 198.51.100.99', test: w => blocksAtk(w), fail: 'DC01 doesn\'t block 198.51.100.99 yet. Make an inbound firewall rule that blocks that remote IP (all programs, any protocol).' },
      { label: 'Remote Desktop is closed to the internet again', test: w => !SEC.fwAllows(w, '198.51.100.123', 3389), fail: 'Remote Desktop (port 3389) still lets the whole internet in. Disable the "Temp vendor RDP access" rule.' },
      { label: 'The block only hits the attacker', test: w => !SEC.fwBlocks(w, '198.51.100.201', 'in') && !SEC.fwBlocks(w, '198.51.100.40', 'in') && SEC.fwAllows(w, '10.0.0.25', 389), fail: 'Your block is too big: it also blocks Sugar Supply, Mochi POS, or the office. Block just 198.51.100.99.' },
      { label: 'You looked up 198.51.100.99 in Threat Intelligence', test: (w, c) => toolLog(w, c, 'intel:lookup:' + ATK), fail: 'Look up 198.51.100.99 in Threat Intelligence: has anyone else seen it?' },
    ],
    targets: ['mtest', 'svc-maint', 'g:domain admins', 'fw:*', 'ind:*'], verify: ['g:domain admins'],
    quickFn: w => {
      const acct = s => { const u = U(w, s); return u ? `${s.padEnd(10)} ${u.enabled ? 'ENABLED ' : 'disabled'}  ${inGroup(w, s, 'Domain Admins') ? 'in Domain Admins' : 'not an admin'}` : `${s.padEnd(10)} DELETED`; };
      return ['Accounts:', '   ' + acct('mtest'), '   ' + acct('svc-maint'), '', `Domain Admins: ${A.findGroup(w, 'Domain Admins').members.map(id => (A.byId(w, id) || {}).sam || id).join(', ')}`, '',
        `Firewall: 198.51.100.99 ${blocksAtk(w) ? 'blocked' : 'NOT blocked'} · Remote Desktop from the internet ${SEC.fwAllows(w, '198.51.100.123', 3389) ? 'OPEN' : 'closed'}`];
    },
    chips: ['198.51.100.99', 'mtest', 'svc-maint', 'Temp vendor RDP access'],
  });

  // ---------------- change-log names ----------------
  TK.addLabel((w, s) => {
    let m;
    if ((m = s.match(/^intel:lookup:(.+)$/))) return `a Threat Intelligence lookup of ${I() ? I().short(m[1]) : m[1]}`;
    if (s === 'intel:indicators') return 'the custom indicators list';
    if ((m = s.match(/^intel:bulletin:(.+)$/))) { const b = w.intel && w.intel.bulletins.find(x => x.id === m[1]); return b ? `the bulletin "${b.title}"` : 'a threat bulletin'; }
    if ((m = s.match(/^ind:(.+)$/))) return `the custom indicator for ${what(m[1])}`;
    return null;
  });
  // "Blocked crumble-update.example with a custom indicator." instead of "Changed ...".
  function what(v) { const nm = I() && I().nameOfHash(v); return /^[0-9a-f]{64}$/.test(v) ? `the hash of ${nm || 'a file'} (${v.slice(0, 12)}...)` : v; }
  if (TK.addNote) TK.addNote((w, e) => {
    const m = String(e.id).match(/^ind:(.+)$/); if (!m) return null;
    if (e.op === 'delete') return `Deleted the custom indicator for ${what(m[1])}.`;
    const act = String(e.d || '');
    const verb = /^Block/.test(act) ? 'Blocked' : act === 'Warn' ? 'Set a warning for' : act === 'Audit' ? 'Started auditing' : act === 'Allow' ? 'Allowed' : 'Changed';
    return `${verb} ${what(m[1])} with a custom indicator${/^Block/.test(act) ? ` (${act})` : ''}.`;
  });
})();
