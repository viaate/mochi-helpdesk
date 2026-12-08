// tickets.js: every ticket, its mini lesson, how the server is set up for it,
// and the grader that checks the server itself (not a quiz answer).
(function () {
  'use strict';
  const A = window.AD;
  const OU = A.OU;
  const today = () => { const d = new Date(); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`; };
  const U = (w, sam) => A.user(w, sam);
  const G = (w, name) => A.findGroup(w, name);
  const C = (w, name) => A.comp(w, name);
  const inGroup = (w, sam, g) => { const x = G(w, g), u = U(w, sam) || C(w, sam); return !!(x && u && x.members.includes(u.id)); };
  const groupsOf = (w, sam) => { const u = U(w, sam); return u ? A.groupsOf(w, u.id).filter(g => g.id !== 'g:domain users').map(g => g.name) : []; };
  const same = (a, b) => A.lc(String(a || '').trim()) === A.lc(String(b || '').trim());

  function ensureUser(w, spec, groups) {
    let u = U(w, spec.sam);
    if (!u) { u = A.createUser(w, Object.assign({ pwd: 'Welcome#2Mochi', enabled: true, company: 'Mochi Co.' }, spec), 'story'); }
    for (const g of groups || []) if (!inGroup(w, spec.sam, g)) G(w, g).members.push(u.id);
    return u;
  }
  const noodle = { sam: 'ndashwood', name: 'Noodle Dashwood', given: 'Noodle', surname: 'Dashwood', display: 'Noodle Dashwood', upn: 'ndashwood@mochi.local', parent: OU.delivery, title: 'Delivery Driver', dept: 'Delivery' };
  const toffee = { sam: 'tcrumble', name: 'Toffee Crumble', given: 'Toffee', surname: 'Crumble', display: 'Toffee Crumble', upn: 'tcrumble@mochi.local', parent: OU.bakery, title: 'Baker', dept: 'Bakery' };
  const DN = {
    bakery: OU.bakery, disabled: OU.disabled, laptops: OU.laptops,
  };
  const SEC = window.SEC;
  const HOUR = 3600000;
  const KITCHEN = 'BAKERY-PC-01', SPROUT = 'OFFICE-PC-02';
  const pcOf = (w, n) => w.pcs[n];
  const threat = (w, n, id) => pcOf(w, n).defender.threats.find(t => t.id === id) || {};
  const gone = s => s === 'quarantined' || s === 'removed';
  const freshPwd = (w, sam, c) => !!U(w, sam) && U(w, sam).pwdSet >= c.start;
  const effVal = (w, dn, k) => { const e = SEC.effective(w, dn)[k]; return e ? (e.value && e.value.state !== undefined ? e.value.state : e.value) : undefined; };
  const reportedMsg = (w, camp) => w.portal.msgs.find(m => m.camp === camp && m.reported) || {};
  const laptopGpo = w => SEC.gpo(w, 'Laptop Settings');
  const setPwd = (w, sam, pwd) => { const u = U(w, sam); if (!u) return; u.pwd = pwd; u.pwdSet = Date.now() - HOUR; u.mustChange = false; u.locked = false; u.badPwd = 0; };
  // What a coworker's PC looks like right now, for the one-click checker. Logs the same "looks" the apps do.
  function pcSummary(w, name, parts) {
    const pc = pcOf(w, name), out = [];
    for (const p of parts) SEC.pcRead(w, name, p, 'check');
    if (parts.includes('procs')) {
      const top = pc.procs.slice().sort((a, b) => b.cpu - a.cpu).slice(0, 4);
      out.push(`Task Manager on ${name}: CPU ${Math.round(SEC.pcCpu(pc))}%`, ...top.map(p => `   ${p.name.padEnd(34)} ${String(p.cpu.toFixed(1)).padStart(5)}% CPU`));
    }
    if (parts.includes('startup')) out.push('Startup apps:', ...pc.startup.map(s => `   ${s.name.padEnd(34)} ${s.enabled ? 'Enabled' : 'Disabled'}${s.broken ? ' (file missing)' : ''}`));
    if (parts.includes('apps')) out.push('Installed apps:', ...pc.apps.map(a => `   ${a.name}`));
    if (parts.includes('defender')) {
      const d = pc.defender;
      out.push(`Windows Security: Real-time protection ${d.rtp ? 'On' : 'OFF'}`, `   Last scan: ${d.lastScanType}, ${new Date(d.lastScan).toLocaleString()}`);
      const th = d.threats.filter(t => t.status !== 'hidden');
      out.push(th.length ? '   Threats:' : '   Current threats: none found yet (run a scan)', ...th.map(t => `      ${t.name}: ${t.status}`));
    }
    return out;
  }

  // Your job title changes as the story goes on. These are real IT and security jobs.
  const JOBS = {
    'Help Desk Intern': { emoji: 'sprout', does: 'Learns the ropes: answers tickets with a buddy watching, resets passwords and unlocks accounts.', tools: 'A ticket queue, Active Directory Users and Computers', certs: 'None needed yet. Curiosity and kindness!' },
    'Help Desk Technician': { emoji: 'headset', does: 'The first person coworkers call. Fixes accounts, access and everyday problems, and writes good ticket notes.', tools: 'AD Users and Computers, PowerShell, a ticket system', certs: 'CompTIA A+, ITIL 4 Foundation' },
    'Desktop Support Technician': { emoji: 'laptop', does: 'Goes desk-side to fix PCs: slow computers, bad software, malware clean-up, new hardware.', tools: 'Task Manager, Settings, Windows Security, remote help tools', certs: 'CompTIA A+, Microsoft 365 Endpoint Administrator (MD-102)' },
    'Security Analyst': { emoji: 'fish', does: 'Looks at reported emails and suspicious activity, decides what is real, and cleans up phishing.', tools: 'An email security portal (like Microsoft Defender), message headers, block lists', certs: 'CompTIA Security+, Microsoft SC-200' },
    'SOC Analyst': { emoji: 'moon', does: 'Watches alerts in a Security Operations Center, digs through logs to find attacks, and stops them.', tools: 'Event Viewer and a SIEM, firewalls, Active Directory', certs: 'CompTIA Security+ or CySA+, Blue Team Level 1, Microsoft SC-200' },
    'Systems Administrator': { emoji: 'scroll', does: 'Runs the servers and sets rules for every computer at once with Group Policy.', tools: 'Group Policy Management, PowerShell, Windows Server', certs: 'Microsoft AZ-800/AZ-801 (Windows Server), CompTIA Server+' },
    'Incident Responder': { emoji: 'shield', does: 'When an attack really happens, contains it, cleans it up, gets things running again, and writes up what happened.', tools: 'Security portals, firewalls, backups, logs', certs: 'GIAC GCIH, CompTIA CySA+' },
    'Threat Hunter': { emoji: 'penguin', does: 'Goes looking for trouble before any alarm goes off: strange devices on the network, fake downloads, odd traffic.', tools: 'Kali Linux, nmap, hashes, threat intel feeds', certs: 'CompTIA CySA+, CompTIA Linux+, GIAC GCTH later on' },
    'Security Engineer': { emoji: 'radar', does: 'Builds the defenses: finds open doors with scans, closes them with firewalls and policy, and re-tests to prove it worked.', tools: 'Kali Linux and nmap, firewalls, Group Policy, scripting', certs: 'CompTIA Security+ then PenTest+ or CySA+, CompTIA SecurityX (CASP+) later' },
    'Digital Forensics Analyst': { emoji: 'magnifier', does: 'Examines evidence after an attack (files, logs, network captures) without changing it, and works out exactly what happened.', tools: 'Kali Linux, tcpdump and Wireshark, strings, hashes, threat intel', certs: 'GIAC GCFA or GCFE, CompTIA CySA+' },
    'Security Architect': { emoji: 'star', does: 'Designs how the whole company stays safe: which defenses go where, how the network is split up, and how it all fits together, so the next attack fails.', tools: 'Everything you used in this game, plus diagrams, policies and lots of meetings', certs: '(ISC)2 CISSP, CompTIA SecurityX (CASP+)' },
  };

  const CHAPTERS = [
    { n: 1, name: 'First day sprinkles', blurb: 'Lockouts, passwords and promotions', sticker: 'cupcake', job: 'Help Desk Intern' },
    { n: 2, name: 'New friends', blurb: 'Onboarding and giving access', sticker: 'ribbon', job: 'Help Desk Technician' },
    { n: 3, name: 'Tidy burrow', blurb: 'Goodbyes and security checks', sticker: 'broom', job: 'Help Desk Technician' },
    { n: 4, name: 'Gadget garden', blurb: 'Computers live in AD too', sticker: 'laptop', job: 'Help Desk Technician' },
    { n: 5, name: 'Desk-side days', blurb: 'Fix PCs at people\'s desks and spot risks around the office', sticker: 'wrench', job: 'Desktop Support Technician' },
    { n: 6, name: 'Phish & chips', blurb: 'Reported emails, scam calls and a hacked inbox', sticker: 'fish', job: 'Security Analyst' },
    { n: 7, name: 'Night shift at the SOC', blurb: 'Hunt through logs and stop attacks', sticker: 'moon', job: 'SOC Analyst' },
    { n: 8, name: 'Policy pastry', blurb: 'Set rules for every computer with Group Policy', sticker: 'scroll', job: 'Systems Administrator' },
    { n: 9, name: 'The Crumble incident', blurb: 'Ransomware! Contain it and bring the recipes back', sticker: 'shield', job: 'Incident Responder' },
    { n: 10, name: 'Penguin pals', blurb: 'Kali Linux! Hidden files, hashes and a stranger on the network', sticker: 'penguin', job: 'Threat Hunter' },
    { n: 11, name: 'Scan & seal', blurb: 'Find open doors with nmap, close them, prove it', sticker: 'radar', job: 'Security Engineer' },
    { n: 12, name: 'Crumb detectives', blurb: 'Forensics, packet hunting and a Capture the Flag', sticker: 'magnifier', job: 'Digital Forensics Analyst' },
  ];
  // Kali Linux helpers (js/kali.js). kfile: a file on the VM. klog: did the player do X (since the ticket started)?
  const KH = '/home/kali', SPR = KH + '/Downloads/sprout', CR = KH + '/cases/crumble', CTF = KH + '/ctf';
  const kfile = (w, p) => (w.kali && w.kali.fs[p]) || null;
  const klog = (w, c, id, d) => w.log.some(e => e.t >= (c.start || 0) && e.id === id && (d == null || e.d === d));
  const kread = (w, ids) => { for (const id of ids) SEC.read(w, id, 'check'); };
  const kports = (w, ip) => { const h = window.KALI.hosts(w).find(x => x.ip === ip); return h ? (h.isolated ? 'down (isolated)' : h.ports.map(p => p[0] + '/' + p[1]).join('  ') || 'no open ports') : 'not on the network'; };

  const LIST = [
    // ---------------- Chapter 1 ----------------
    {
      id: 't1', ch: 1, num: 1001, npc: 'bun', title: 'Locked out with floury paws',
      from: 'Bun Hopkins (bhopkins), Bakery',
      body: 'I typed my password wrong a bunch of times and now it says my account is locked. I DO remember my password, my paws were just floury! The croissants are waiting!!',
      need: ['Unlock Bun\'s account (logon name: bhopkins).', 'Bun remembers her password, so don\'t change it.'],
      intro: ['Oh thank goodness, the new IT intern!', 'I typed my password wrong like five times because my paws were covered in flour...', '...and now the screen says my account is LOCKED.', 'Can you fix it from your computer? The croissants won\'t wait!'],
      waiting: ['Still locked... *sad bunny noises*', 'Your computer is in the IT room, up and to the right!'],
      thanks: ['It let me in!! You\'re a lifesaver.', 'Here, have an imaginary croissant. Still warm!'],
      lesson: {
        title: 'Account lockouts',
        why: ['To stop people from guessing passwords, Active Directory locks an account after too many wrong tries in a row. At Mochi Co. that\'s 5.',
          'Unlocking keeps the same password. Since Bun remembers hers, an unlock is all she needs.'],
        words: [['Active Directory (AD)', 'The big address book of every person, group and computer at work. It lives on the domain controller, DC01.'], ['Logon name', 'The short username, like bhopkins. PowerShell calls it SamAccountName.']],
        gui: ['Open AD Users & Computers.', 'Go to mochi.local, then Mochi Co, then Staff, then Bakery.', 'Double-click Bun Hopkins and open the Account tab.', 'Tick "Unlock account", then OK.'],
        ps: ['Unlock-ADAccount -Identity bhopkins'],
        check: ['Get-ADUser bhopkins -Properties LockedOut', 'LockedOut should say False. In the clicky way, open Bun again and look at the Account tab.'],
      },
      setup(w) { const u = U(w, 'bhopkins'); u.locked = true; u.badPwd = 5; },
      after(w) { const u = U(w, 'bhopkins'); u.locked = false; u.badPwd = 0; },
      checks: [
        { label: 'Bun\'s account is unlocked', test: w => !U(w, 'bhopkins').locked, fail: 'Bun\'s account is still locked out.' },
        { label: 'Bun\'s account is still turned on', test: w => U(w, 'bhopkins').enabled, fail: 'Bun\'s account got disabled. She needs it turned on!' },
      ],
      notes: [{ test: (w, c) => U(w, 'bhopkins').pwdSet >= c.start, msg: 'You also reset Bun\'s password. It works, but she remembered hers, so an unlock was enough.' }],
      targets: ['bhopkins'], verify: ['bhopkins'],
    },
    {
      id: 't2', ch: 1, num: 1002, npc: 'pip', title: 'Forgot password after vacation',
      from: 'Pip Ribbitson (pribbitson), Front Counter',
      body: 'I was at the pond for two weeks and my brain forgot my password. Lily? Lilypad? Lilypad2? None of them work. Help?',
      need: ['Give Pip a temporary password (8+ characters, 3 of: UPPER, lower, number, symbol).', 'Make Pip choose a new password at next logon.', 'Pip\'s account should be unlocked and turned on.'],
      intro: ['Ribbit... hi. Funny story.', 'I just got back from two weeks at the pond.', 'I have NO idea what my password was. I tried everything.', 'Can you give me a new one? I promise to write it down. Somewhere safe. Not on a lily pad.'],
      waiting: ['Is my new password ready? *hopeful croak*'],
      thanks: ['A fresh temporary password, and I get to pick my own after? *happy croak*', 'Okay, choosing something un-forgettable this time.'],
      lesson: {
        title: 'Password resets',
        why: ['Never ask someone for their old password, and never pick their forever-password for them.',
          'You set a temporary password, then turn on "User must change password at next logon". That way only Pip ever knows Pip\'s real password.'],
        words: [['Password policy', 'Mochi Co. passwords need 8+ characters and 3 of these 4: UPPERCASE, lowercase, numbers, symbols. Example: Sprinkles#26'], ['SecureString', 'PowerShell keeps passwords in a special hidden type. ConvertTo-SecureString makes one from text.']],
        gui: ['Find Pip Ribbitson in Mochi Co, then Staff, then Front Counter.', 'Right-click Pip, choose Reset Password.', 'Type the temporary password twice.', 'Keep "User must change password at next logon" ticked, then OK.'],
        ps: ["$pw = ConvertTo-SecureString 'Sprinkles#26' -AsPlainText -Force", 'Set-ADAccountPassword -Identity pribbitson -Reset -NewPassword $pw', 'Set-ADUser -Identity pribbitson -ChangePasswordAtLogon $true'],
        check: ['Get-ADUser pribbitson -Properties PasswordLastSet,PasswordExpired', 'When a user must change their password, AD shows PasswordLastSet as blank and PasswordExpired as True. Weird, but that\'s how it works!'],
        note: 'Order matters: a password reset in PowerShell clears "must change at next logon", so set it after the reset.',
      },
      setup() { },
      after(w) { const u = U(w, 'pribbitson'); u.pwd = 'PipPond#2027'; u.pwdSet = Date.now() - 3600000; u.mustChange = false; },
      checks: [
        { label: 'Pip has a brand new password', test: (w, c) => U(w, 'pribbitson').pwdSet >= c.start, fail: 'Pip\'s password hasn\'t been reset yet.' },
        { label: 'Pip must choose a new password at next logon', test: w => U(w, 'pribbitson').mustChange, fail: '"User must change password at next logon" isn\'t turned on. (Tip: a PowerShell reset turns it off, so set it after.)' },
        { label: 'Pip can sign in (unlocked and enabled)', test: w => !U(w, 'pribbitson').locked && U(w, 'pribbitson').enabled, fail: 'Pip\'s account is locked or disabled.' },
      ],
      targets: ['pribbitson'], verify: ['pribbitson'],
    },
    {
      id: 't3', ch: 1, num: 1003, npc: 'mocha', title: 'Promoted! Update title and access',
      from: 'Mocha Whiskers (mwhiskers), Front Counter',
      body: 'I got promoted to Shift Lead!! Marsha says I can open the shift schedule now, but it says Access Denied. Also my profile still says Cashier. Embarrassing!',
      need: ['Change Mocha\'s job title to: Shift Lead', 'Add Mocha to the group GG-ShiftLeads (that\'s what opens the shift schedule).', 'Mocha still works at the Front Counter, so leave the department alone.'],
      intro: ['Guess who just got promoted to Shift Lead? ME! Meow!', 'Marsha says I should be able to open the shift schedule now...', '...but it says ACCESS DENIED. Rude.', 'Oh, and my profile still says "Cashier". Can you fix both?'],
      waiting: ['Is my Shift Lead sparkle ready yet? ✨'],
      thanks: ['The schedule opened! And my title is right! Meow-velous!', 'First order of business as Shift Lead: free cookie for you.'],
      lesson: {
        title: 'Groups give access',
        why: ['At work you almost never give access to one person directly. Folders and apps trust a group, and you put people in the group.',
          'GG-ShiftLeads opens the shift schedule, so Mocha needs to be in it. Her job title lives on the Organization tab.'],
        words: [['Group', 'A list of accounts. Give a group access once, then just add or remove people.'], ['GG-', 'Mochi Co. starts "global groups" with GG-. Lots of companies use naming rules like this.']],
        gui: ['Open Mocha Whiskers (Mochi Co, Staff, Front Counter).', 'Organization tab: set Job Title to Shift Lead.', 'Member Of tab: click Add..., type GG-ShiftLeads, click Check Names, then OK.', 'Click OK to save.'],
        ps: ["Set-ADUser mwhiskers -Title 'Shift Lead'", 'Add-ADGroupMember -Identity GG-ShiftLeads -Members mwhiskers'],
        check: ['Get-ADUser mwhiskers -Properties Title', 'Get-ADPrincipalGroupMembership mwhiskers | Select-Object Name'],
        note: 'In real life, group changes kick in the next time the person signs in.',
      },
      setup() { },
      after(w) { const u = U(w, 'mwhiskers'); u.title = 'Shift Lead'; if (!inGroup(w, 'mwhiskers', 'GG-ShiftLeads')) G(w, 'GG-ShiftLeads').members.push(u.id); },
      checks: [
        { label: 'Mocha\'s title is Shift Lead', test: w => same(U(w, 'mwhiskers').title, 'Shift Lead'), fail: 'Mocha\'s job title isn\'t "Shift Lead" yet.' },
        { label: 'Mocha is in GG-ShiftLeads', test: w => inGroup(w, 'mwhiskers', 'GG-ShiftLeads'), fail: 'Mocha isn\'t in GG-ShiftLeads, so the schedule still says Access Denied.' },
        { label: 'Mocha\'s department is still Front Counter', test: w => same(U(w, 'mwhiskers').dept, 'Front Counter'), fail: 'Mocha\'s department changed. She still works at the Front Counter!' },
      ],
      targets: ['mwhiskers', 'g:gg-shiftleads'], verify: ['mwhiskers'],
    },
    {
      id: 't4', ch: 1, num: 1004, npc: 'dumpling', title: 'Back from leave',
      from: 'Dumpling Bao (dbao), Office',
      body: 'I\'m back from parental leave (baby panda says hi!). My login says my account is disabled. HR also says my profile still says I\'m on leave.',
      need: ['Turn Dumpling\'s account back on (logon name: dbao).', 'Clear the "On parental leave" description.'],
      intro: ['I\'m back from parental leave! The baby panda says hi.', 'But my computer says my account is DISABLED?', 'Also HR says my profile still says I\'m on leave. Can you tidy that up too?'],
      waiting: ['Still can\'t get in. The baby panda is judging me.'],
      thanks: ['I\'m in! Hello, 600 unread emails...', 'Thanks for making my first day back easy.'],
      lesson: {
        title: 'Disabled vs locked',
        why: ['Locked = AD did it by itself after too many wrong passwords.',
          'Disabled = a person switched the account off on purpose, like during a long leave or after someone quits. Disabled accounts have a little down-arrow in AD Users & Computers.'],
        words: [['Enable / Disable', 'Turning an account on or off. Nothing else about the account changes.'], ['Description', 'A free-text note on an account. Handy, but it gets stale!']],
        gui: ['Go to Mochi Co, Staff, Office.', 'Right-click Dumpling Bao, choose Enable Account.', 'Open Dumpling\'s properties, clear the Description box on the General tab, OK.'],
        ps: ['Enable-ADAccount dbao', 'Set-ADUser dbao -Clear Description'],
        check: ['Get-ADUser dbao -Properties Description', 'Enabled should be True and Description empty.'],
      },
      setup(w) { const u = U(w, 'dbao'); u.enabled = false; u.desc = 'On parental leave until 12/2026'; },
      after(w) { const u = U(w, 'dbao'); u.enabled = true; u.desc = ''; },
      checks: [
        { label: 'Dumpling\'s account is turned on', test: w => U(w, 'dbao').enabled, fail: 'Dumpling\'s account is still disabled.' },
        { label: 'The "on leave" note is gone', test: w => !/leave/i.test(U(w, 'dbao').desc), fail: 'Dumpling\'s description still says she\'s on leave.' },
      ],
      targets: ['dbao'], verify: ['dbao'],
    },
    // ---------------- Chapter 2 ----------------
    {
      id: 't5', ch: 2, num: 1005, npc: 'marsha', title: 'New baker: Toffee Crumble',
      from: 'Marsha Mallow (mmallow), CEO',
      body: 'We hired a wonderful new baker, Toffee Crumble, starting Monday! Please set up the account the Mochi Co. way.',
      need: ['Name: Toffee Crumble (first name Toffee, last name Crumble).', 'Logon name: first initial + last name, lowercase: tcrumble (so the UPN is tcrumble@mochi.local).', 'Put the account in Mochi Co > Staff > Bakery.', 'Job title: Baker. Department: Bakery.', 'Temporary password, must change at next logon, account turned on.', 'Add Toffee to GG-Bakery.'],
      intro: ['Hello, dear! Lovely to meet you properly.', 'We\'ve hired a wonderful new baker: Toffee Crumble! Toffee starts Monday.', 'Please set up Toffee\'s account the Mochi Co. way. I put the details on your ticket.'],
      waiting: ['How is Toffee\'s account coming along, dear?'],
      thanks: ['Splendid! Toffee will feel so welcome.', 'Do say hello in the kitchen. Toffee is already there, measuring flour very seriously.'],
      lesson: {
        title: 'Onboarding a new user',
        why: ['OUs (organizational units) are folders for accounts. Toffee goes in the Bakery OU so bakery settings apply.',
          'Naming rules matter: everyone can guess "tcrumble", and there are no surprises.', 'New accounts usually need a group or two so the person can reach their stuff on day one.'],
        words: [['OU', 'Organizational Unit: a folder in AD.'], ['UPN', 'User Principal Name: the email-style sign-in name, like tcrumble@mochi.local.'], ['DN', 'Distinguished Name: the full address of something in AD, read from the inside out: OU=Bakery,OU=Staff,OU=Mochi Co,DC=mochi,DC=local']],
        gui: ['Click the Bakery OU (Mochi Co, Staff, Bakery).', 'Right-click Bakery, New, User. First name Toffee, last name Crumble, user logon name tcrumble. Next.', 'Type a temporary password twice. Keep "must change password" ticked. Next, Finish.', 'Open Toffee\'s properties. Organization tab: Job Title Baker, Department Bakery.', 'Member Of tab: Add..., type GG-Bakery, Check Names, OK. Then OK.'],
        ps: ["$pw = ConvertTo-SecureString 'Welcome#2Mochi' -AsPlainText -Force",
          "New-ADUser -Name 'Toffee Crumble' -GivenName Toffee -Surname Crumble -SamAccountName tcrumble -UserPrincipalName tcrumble@mochi.local -Path 'OU=Bakery,OU=Staff,OU=Mochi Co,DC=mochi,DC=local' -Title Baker -Department Bakery -AccountPassword $pw -ChangePasswordAtLogon $true -Enabled $true",
          'Add-ADGroupMember GG-Bakery -Members tcrumble'],
        check: ['Get-ADUser tcrumble -Properties Title,Department,MemberOf'],
        note: 'New-ADUser makes accounts DISABLED unless you add -Enabled $true, and it can\'t enable one without a password.',
      },
      setup() { },
      after(w) { ensureUser(w, Object.assign({ mustChange: false }, toffee), ['GG-Bakery', 'FS-Recipes-RW', 'Printer-Kitchen']); },
      checks: [
        { label: 'Toffee\'s account exists with logon name tcrumble', test: w => !!U(w, 'tcrumble'), fail: w => { const t = w.objects.find(o => o.type === 'user' && /toffee/i.test(o.name + o.given)); return t ? `Found Toffee, but the logon name is "${t.sam}". Mochi Co. logon names are first initial + last name: tcrumble.` : 'There\'s no account for Toffee yet.'; } },
        { label: 'First name Toffee, last name Crumble', test: w => U(w, 'tcrumble') && same(U(w, 'tcrumble').given, 'Toffee') && same(U(w, 'tcrumble').surname, 'Crumble'), fail: 'The first or last name isn\'t set right.' },
        { label: 'Sign-in name (UPN) is tcrumble@mochi.local', test: w => U(w, 'tcrumble') && same(U(w, 'tcrumble').upn, 'tcrumble@mochi.local'), fail: 'The UPN (sign-in name) should be tcrumble@mochi.local.' },
        { label: 'Lives in the Bakery OU', test: w => U(w, 'tcrumble') && A.normDN(U(w, 'tcrumble').parent) === A.normDN(DN.bakery), fail: 'Toffee isn\'t in Mochi Co > Staff > Bakery.' },
        { label: 'Job title Baker, department Bakery', test: w => U(w, 'tcrumble') && same(U(w, 'tcrumble').title, 'Baker') && same(U(w, 'tcrumble').dept, 'Bakery'), fail: 'Job title should be Baker and department Bakery.' },
        { label: 'Account is turned on', test: w => U(w, 'tcrumble') && U(w, 'tcrumble').enabled, fail: 'Toffee\'s account is disabled. (New-ADUser starts accounts disabled unless you say -Enabled $true.)' },
        { label: 'Must change password at next logon', test: w => U(w, 'tcrumble') && U(w, 'tcrumble').mustChange, fail: 'Toffee should have to pick a new password at first sign-in.' },
        { label: 'In GG-Bakery', test: w => inGroup(w, 'tcrumble', 'GG-Bakery'), fail: 'Toffee isn\'t in GG-Bakery yet.' },
      ],
      targets: ['tcrumble', 'g:gg-bakery', 'g:fs-recipes-rw', 'g:printer-kitchen'], verify: ['tcrumble'],
    },
    {
      id: 't6', ch: 2, num: 1006, npc: 'waffles', title: 'Same access as Waffles',
      from: 'Waffles Quackley (wquackley), Delivery',
      body: 'My best bud Noodle just started as a delivery driver! HR made his account (ndashwood) but he can\'t open the route app or the VPN. Can you give him exactly the same stuff I have?',
      need: ['Noodle Dashwood (ndashwood) needs the same groups as Waffles Quackley (wquackley).', 'Exactly the same: nothing missing, nothing extra.'],
      intro: ['Quack! Have you met my best bud Noodle? He\'s our new delivery driver!', 'HR made his account, ndashwood, but he can\'t open the route app or the VPN.', 'Can you give him exactly the same stuff I have? Not more, not less!'],
      waiting: ['Noodle keeps trying the route app. It keeps saying no. Quack.'],
      thanks: ['NOODLE GOT IN! Quack quack!', 'Now we can do deliveries together. Best day ever.'],
      lesson: {
        title: 'Copying access the careful way',
        why: ['Look at what Waffles is a member of, then add Noodle to the same groups. Compare the two lists when you\'re done.',
          'Never add someone to a group "just in case". Extra access is a security risk.'],
        words: [['Member Of', 'The list of groups an account belongs to. Domain Users is everyone\'s, so ignore that one.']],
        gui: ['Open Waffles Quackley (Mochi Co, Staff, Delivery). Look at the Member Of tab and remember the groups.', 'Open Noodle Dashwood. Member Of tab, Add..., type the group names separated by ; (semicolons), Check Names, OK. Then OK.'],
        ps: ['Get-ADPrincipalGroupMembership wquackley | Select-Object Name', 'Add-ADPrincipalGroupMembership ndashwood -MemberOf GroupOne,GroupTwo', '# pro move, all in one line:', "Get-ADPrincipalGroupMembership wquackley | Where-Object Name -ne 'Domain Users' | ForEach-Object { Add-ADGroupMember $_ -Members ndashwood }"],
        check: ['Get-ADPrincipalGroupMembership ndashwood | Select-Object Name'],
      },
      setup(w) { ensureUser(w, Object.assign({ mustChange: true }, noodle), []); },
      after(w) { ensureUser(w, noodle, ['GG-Delivery', 'App-DeliveryRoutes', 'VPN-Users']); },
      checks: [
        { label: 'Noodle has every group Waffles has', test: w => groupsOf(w, 'wquackley').every(g => inGroup(w, 'ndashwood', g)), fail: w => `Noodle is still missing: ${groupsOf(w, 'wquackley').filter(g => !inGroup(w, 'ndashwood', g)).join(', ')}.` },
        { label: 'Noodle has nothing extra', test: w => groupsOf(w, 'ndashwood').every(g => groupsOf(w, 'wquackley').includes(g)), fail: w => `Noodle has extra access Waffles doesn't: ${groupsOf(w, 'ndashwood').filter(g => !groupsOf(w, 'wquackley').includes(g)).join(', ')}.` },
      ],
      targets: ['ndashwood', 'g:gg-delivery', 'g:app-deliveryroutes', 'g:vpn-users'], verify: ['ndashwood'],
    },
    {
      id: 't7', ch: 2, num: 1007, npc: 'sprout', title: 'Peek at the Recipes folder',
      from: 'Sprout Nibbles (snibbles), Office',
      body: 'I\'m making the new menu photos and need to LOOK at the Recipes folder so I spell everything right. Just looking! I won\'t touch the secret mochi recipe, promise.',
      need: ['Sprout (snibbles) needs to READ the Recipes share.', 'Two groups control it: FS-Recipes-Read (look only) and FS-Recipes-RW (read and change).'],
      intro: ['Hiii! I\'m the marketing intern! We\'re interns together!', 'I\'m doing the new menu photos and I need to look at the Recipes folder so I spell everything right.', 'Just LOOKING! I won\'t touch the secret mochi recipe. Pinky promise.'],
      waiting: ['Is it "matcha" or "macha"? I really need that folder...'],
      thanks: ['I can see the recipes! It\'s "matcha"! Phew.', 'And I can\'t accidentally change anything. That\'s honestly safer for everyone.'],
      lesson: {
        title: 'Least privilege',
        why: ['Give people the smallest access that lets them do their job. Sprout only needs to look, so read-only is right.',
          'If Sprout had read-and-change access, one wrong drag-and-drop could delete the secret recipe.'],
        words: [['FS-', 'File Share. These groups control a shared folder.'], ['-RW / -Read', 'RW means read and write (change, delete). Read means look only.']],
        gui: ['Open Sprout Nibbles (Mochi Co, Staff, Office).', 'Member Of tab: Add..., type FS-Recipes-Read, Check Names, OK. Then OK.'],
        ps: ['Add-ADGroupMember FS-Recipes-Read -Members snibbles'],
        check: ['Get-ADPrincipalGroupMembership snibbles | Select-Object Name'],
      },
      setup() { },
      after(w) { if (!inGroup(w, 'snibbles', 'FS-Recipes-Read')) G(w, 'FS-Recipes-Read').members.push('snibbles'); },
      checks: [
        { label: 'Sprout can read the Recipes share', test: w => inGroup(w, 'snibbles', 'FS-Recipes-Read'), fail: 'Sprout isn\'t in FS-Recipes-Read yet.' },
        { label: 'Sprout can\'t change recipes (least privilege)', test: w => !inGroup(w, 'snibbles', 'FS-Recipes-RW'), fail: 'Sprout is in FS-Recipes-RW. That lets an intern change or delete recipes! Read-only is enough.' },
      ],
      targets: ['snibbles', 'g:fs-recipes-read'], verify: ['snibbles'],
    },
    // ---------------- Chapter 3 ----------------
    {
      id: 't8', ch: 3, num: 1008, npc: 'marsha', title: 'Goodbye, Waffles',
      from: 'Marsha Mallow (mmallow), CEO',
      body: 'Sad news: Waffles is moving to the seaside to open a waffle stand. Today is his last day. Please do the leaving checklist so his account is safe.',
      need: ['Disable Waffles\' account (wquackley).', 'Remove him from every group (except Domain Users, which AD won\'t let you remove).', 'Put "Left Mochi Co." and today\'s date in his Description.', 'Move the account to Mochi Co > Disabled Accounts.', 'Don\'t delete it! We keep accounts for 30 days in case his files are needed.'],
      intro: ['Some sad news, dear. Waffles is moving to the seaside to open a waffle stand.', 'Today is his last day. We\'ll miss that duck.', 'Please do the leaving checklist so his account is safe. Kindly, and properly.'],
      waiting: ['Waffles is packing up his desk now. Do finish his checklist, dear.'],
      thanks: ['Thank you, dear. That was done just right.', 'Waffles left something in the break room for everyone. Go and see!'],
      lesson: {
        title: 'Offboarding',
        why: ['When someone leaves, their account should stop working right away, but not vanish: their files and emails might still be needed.',
          'Removing their groups means that even if the account got turned back on by mistake, it couldn\'t open anything.'],
        words: [['Offboarding', 'The checklist for when someone leaves. The opposite of onboarding.'], ['Primary group', 'Domain Users is everyone\'s primary group. AD won\'t let you remove it, and that\'s fine.']],
        gui: ['Find Waffles Quackley (Mochi Co, Staff, Delivery). Right-click, Disable Account.', 'Open his properties. General tab: Description "Left Mochi Co. ' + today() + '".', 'Member Of tab: remove every group except Domain Users. OK.', 'Right-click Waffles, Move..., pick Disabled Accounts.'],
        ps: ['Disable-ADAccount wquackley', "Set-ADUser wquackley -Description 'Left Mochi Co. " + today() + "'",
          "Get-ADPrincipalGroupMembership wquackley | Where-Object Name -ne 'Domain Users' | ForEach-Object { Remove-ADGroupMember $_ -Members wquackley -Confirm:$false }",
          "Get-ADUser wquackley | Move-ADObject -TargetPath 'OU=Disabled Accounts,OU=Mochi Co,DC=mochi,DC=local'"],
        check: ['Get-ADUser wquackley -Properties Description,MemberOf'],
        note: 'Move-ADObject needs a DN or GUID, so pipe the user into it from Get-ADUser.',
      },
      setup() { },
      after(w) {
        const u = U(w, 'wquackley'); if (!u) return;
        u.enabled = false; u.desc = 'Left Mochi Co. ' + today(); u.parent = OU.disabled;
        for (const g of A.groupsOf(w, u.id)) if (g.id !== 'g:domain users') g.members = g.members.filter(m => m !== u.id);
      },
      checks: [
        { label: 'Waffles\' account still exists (not deleted)', test: w => !!U(w, 'wquackley'), fail: 'Waffles\' account was deleted! We keep leavers for 30 days in case their files are needed.' },
        { label: 'Account is disabled', test: w => U(w, 'wquackley') && !U(w, 'wquackley').enabled, fail: 'Waffles\' account is still turned on.' },
        { label: 'Removed from every group except Domain Users', test: w => U(w, 'wquackley') && groupsOf(w, 'wquackley').length === 0, fail: w => `He's still in: ${groupsOf(w, 'wquackley').join(', ')}.` },
        { label: 'Description says he left', test: w => U(w, 'wquackley') && /left/i.test(U(w, 'wquackley').desc), fail: 'The Description should say "Left Mochi Co." and the date.' },
        { label: 'Moved to Disabled Accounts', test: w => U(w, 'wquackley') && A.normDN(U(w, 'wquackley').parent) === A.normDN(DN.disabled), fail: 'The account isn\'t in Mochi Co > Disabled Accounts yet.' },
      ],
      targets: ['wquackley', 'g:gg-delivery', 'g:app-deliveryroutes', 'g:vpn-users'], verify: ['wquackley'],
    },
    {
      id: 't9', ch: 3, num: 1009, npc: 'pip', title: 'Lockout party',
      from: 'Pip Ribbitson (pribbitson), Front Counter',
      body: 'Kiwi changed the Wi-Fi password this morning and now everybody\'s phones keep trying the OLD one, so people keep getting locked out. I know I am. And Lulu. And... I don\'t know who else!',
      need: ['Find EVERY account that is locked out.', 'Unlock them all.'],
      intro: ['RIBBIT! Big problem!', 'Kiwi changed the Wi-Fi password this morning, and all our phones keep trying the OLD one...', '...so people keep getting locked out! I\'m locked out. Lulu is locked out.', 'And I don\'t even know who else! Help!!'],
      waiting: ['People are lining up at the register to complain. Ribbit...'],
      thanks: ['Everyone can sign in again! You\'re a hero.', 'I updated the Wi-Fi on my phone so it won\'t happen again. Probably.'],
      lesson: {
        title: 'Finding things with PowerShell',
        why: ['AD Users & Computers can\'t show you who is locked out. You\'d have to open every account one by one!',
          'PowerShell can: Search-ADAccount -LockedOut lists them all. And the | (pipe) passes the results into the next command, so you can find and fix in one line.'],
        words: [['Pipe |', 'Sends what one command finds into the next command.'], ['Search-ADAccount', 'Finds accounts in a certain state: locked out, disabled, expired password...']],
        gui: ['The clicky way works, but you\'d have to open each person\'s Account tab to see if they\'re locked. This is why IT people love PowerShell!'],
        ps: ['Search-ADAccount -LockedOut -UsersOnly | Select-Object Name,SamAccountName', 'Search-ADAccount -LockedOut -UsersOnly | Unlock-ADAccount'],
        check: ['Search-ADAccount -LockedOut -UsersOnly', 'If it prints nothing, nobody is locked out. That\'s the goal!'],
      },
      lockedSet: ['pribbitson', 'llatte', 'ttaro', 'cchurro', 'zsprinkle', 'ndashwood'],
      setup(w) { for (const s of this.lockedSet) { const u = U(w, s); if (u) { u.locked = true; u.badPwd = 5; } } },
      after(w) { for (const s of this.lockedSet) { const u = U(w, s); if (u) { u.locked = false; u.badPwd = 0; } } },
      checks: [
        { label: 'Nobody is locked out', test: w => !w.objects.some(o => o.type === 'user' && o.locked), fail: w => { const n = w.objects.filter(o => o.type === 'user' && o.locked).length; return `${n} ${n === 1 ? 'account is' : 'accounts are'} still locked out.`; } },
      ],
      targets: ['pribbitson', 'llatte', 'ttaro', 'cchurro', 'zsprinkle', 'ndashwood'], verify: ['pribbitson', 'llatte', 'ttaro', 'cchurro', 'zsprinkle', 'ndashwood'],
    },
    {
      id: 't10', ch: 3, num: 1010, npc: 'kiwi', title: 'Who has the keys?',
      from: 'Kiwi Byteworth (kbyteworth), IT Lead',
      body: 'Security check time! Domain Admins can do ANYTHING in the domain. Only two accounts belong there: Administrator and me (kbyteworth). Clean it up. And that old "tempadmin" account from the printer install? Disable it.',
      need: ['Domain Admins should contain only Administrator and kbyteworth.', 'Don\'t remove Administrator or Kiwi!', 'Disable the old tempadmin account.'],
      intro: ['Hoo! Time for your first security check.', 'Domain Admins is the most powerful group in the whole domain. Members can do ANYTHING.', 'Only two accounts belong there: Administrator, and me.', 'Find anyone else in there and take them out. And that dusty old "tempadmin" account from the printer install? Disable it.'],
      waiting: ['Hoo hoo. Check Domain Admins, then deal with tempadmin.'],
      thanks: ['Hoo! Squeaky clean. Fewer admins means fewer ways in for bad guys.', 'I\'ll have a word with whoever made Sprout an admin. It was me. Oops.'],
      lesson: {
        title: 'Least privilege, admin edition',
        why: ['Attackers love admin accounts. If they get one, they get everything. Fewer admins means fewer ways in.',
          'Good IT people check powerful groups often, and get rid of "temporary" accounts that stuck around.'],
        words: [['Domain Admins', 'The most powerful group in the domain. It lives in the Users container.'], ['Stale account', 'An account nobody uses anymore. A favorite door for attackers.']],
        gui: ['Click the Users container (right under mochi.local).', 'Double-click Domain Admins, Members tab. Remove anyone who isn\'t Administrator or Kiwi Byteworth. OK.', 'Right-click tempadmin, Disable Account.'],
        ps: ["Get-ADGroupMember 'Domain Admins' | Select-Object name,SamAccountName", "Remove-ADGroupMember 'Domain Admins' -Members someone", 'Disable-ADAccount tempadmin'],
        check: ["Get-ADGroupMember 'Domain Admins'"],
      },
      setup(w) {
        const t = A.createUser(w, { sam: 'tempadmin', name: 'tempadmin', parent: OU.users, pwd: 'Printer#Setup2024', enabled: true, desc: 'made for printer setup 2024, delete later' }, 'story');
        t.created = Date.now() - 700 * 864e5;
        G(w, 'Domain Admins').members.push('snibbles', 'tempadmin');
      },
      after(w) {
        let t = U(w, 'tempadmin');
        if (!t) { t = A.createUser(w, { sam: 'tempadmin', name: 'tempadmin', parent: OU.users, pwd: 'Printer#Setup2024', enabled: false, desc: 'made for printer setup 2024, delete later' }, 'story'); }
        t.enabled = false;
        const da = G(w, 'Domain Admins'); da.members = da.members.filter(m => m === 'administrator' || m === 'kbyteworth');
      },
      checks: [
        { label: 'Administrator is still a Domain Admin', test: w => inGroup(w, 'Administrator', 'Domain Admins'), fail: 'You removed Administrator from Domain Admins! It needs to stay.' },
        { label: 'Kiwi is still a Domain Admin', test: w => inGroup(w, 'kbyteworth', 'Domain Admins'), fail: 'You removed Kiwi! Hoo... Kiwi needs to stay.' },
        { label: 'Nobody else is a Domain Admin', test: w => G(w, 'Domain Admins').members.every(m => m === 'administrator' || m === 'kbyteworth'), fail: w => `Still in Domain Admins: ${G(w, 'Domain Admins').members.filter(m => m !== 'administrator' && m !== 'kbyteworth').map(m => (A.byId(w, m) || {}).name || m).join(', ')}.` },
        { label: 'tempadmin is disabled', test: w => !U(w, 'tempadmin') || !U(w, 'tempadmin').enabled, fail: 'The tempadmin account is still turned on.' },
      ],
      targets: ['g:domain admins', 'snibbles', 'tempadmin'], verify: ['g:domain admins'],
    },
    // ---------------- Chapter 4 ----------------
    {
      id: 't11', ch: 4, num: 1011, npc: 'kiwi', title: 'Fresh laptops',
      from: 'Kiwi Byteworth (kbyteworth), IT Lead',
      body: 'Three new laptops just joined the domain: LAPTOP-08, LAPTOP-09 and LAPTOP-10. New computers land in the plain Computers container, where none of our laptop settings apply. Please move them.',
      need: ['Move LAPTOP-08, LAPTOP-09 and LAPTOP-10 from the Computers container into Mochi Co > Workstations > Laptops.'],
      intro: ['Hoo! Three shiny new laptops just joined the domain: LAPTOP-08, 09 and 10.', 'New computers land in the plain old "Computers" container...', '...where none of our laptop settings apply. No screen lock, no nothing!', 'Move them into Mochi Co, Workstations, Laptops, please.'],
      waiting: ['Those laptops are still in the Computers container. Hoo.'],
      thanks: ['Perfect. Now they\'ll get the laptop settings next time they start up.', 'You\'re getting really good at this, you know.'],
      lesson: {
        title: 'Computers live in AD too',
        why: ['Every work computer has an account in AD, just like people do. Behind the scenes its logon name ends in $, like LAPTOP-08$.',
          'Settings (Group Policy) are attached to OUs. A computer in the wrong OU misses its settings.'],
        words: [['Container vs OU', 'Computers and Users (the folders with a plain icon) are containers. You can\'t attach settings to them. OUs can have settings.'], ['Group Policy', 'Settings that AD pushes to computers, like "lock the screen after 5 minutes".']],
        gui: ['Click the Computers container (right under mochi.local).', 'Right-click a laptop, Move..., pick Mochi Co, Workstations, Laptops. OK.', 'Do the same for the other two.'],
        ps: ["Get-ADComputer -Filter \"Name -like 'LAPTOP-*'\" -SearchBase 'CN=Computers,DC=mochi,DC=local'",
          "Get-ADComputer -Filter \"Name -like 'LAPTOP-*'\" -SearchBase 'CN=Computers,DC=mochi,DC=local' | Move-ADObject -TargetPath 'OU=Laptops,OU=Workstations,OU=Mochi Co,DC=mochi,DC=local'"],
        check: ["Get-ADComputer -Filter * -SearchBase 'OU=Laptops,OU=Workstations,OU=Mochi Co,DC=mochi,DC=local' | Select-Object Name", 'Or click the Laptops OU in AD Users & Computers.'],
      },
      laptops: ['LAPTOP-08', 'LAPTOP-09', 'LAPTOP-10'],
      setup(w) { for (const n of this.laptops) if (!C(w, n)) A.addComputerRaw(w, n, OU.computers, 'Windows 11 Pro', '', null, Date.now() - 3600000); },
      after(w) { this.setup(w); for (const n of this.laptops) C(w, n).parent = OU.laptops; },
      checks: [
        { label: 'LAPTOP-08 is in Laptops', test: w => C(w, 'LAPTOP-08') && A.normDN(C(w, 'LAPTOP-08').parent) === A.normDN(DN.laptops), fail: 'LAPTOP-08 isn\'t in Mochi Co > Workstations > Laptops.' },
        { label: 'LAPTOP-09 is in Laptops', test: w => C(w, 'LAPTOP-09') && A.normDN(C(w, 'LAPTOP-09').parent) === A.normDN(DN.laptops), fail: 'LAPTOP-09 isn\'t in Mochi Co > Workstations > Laptops.' },
        { label: 'LAPTOP-10 is in Laptops', test: w => C(w, 'LAPTOP-10') && A.normDN(C(w, 'LAPTOP-10').parent) === A.normDN(DN.laptops), fail: 'LAPTOP-10 isn\'t in Mochi Co > Workstations > Laptops.' },
        { label: 'All three are still turned on', test: w => ['LAPTOP-08', 'LAPTOP-09', 'LAPTOP-10'].every(n => C(w, n) && C(w, n).enabled), fail: 'A new laptop got disabled or deleted. They should just move!' },
      ],
      targets: ['c:laptop-08', 'c:laptop-09', 'c:laptop-10'], verify: ['c:laptop-08', 'c:laptop-09', 'c:laptop-10'], peekCounts: true,
    },
    {
      id: 't12', ch: 4, num: 1012, npc: 'biscuit', title: 'Laptop left on the bus',
      from: 'Biscuit Honeypaw (bhoneypaw), Bakery',
      body: 'I left my work laptop on the bus!! It\'s LAPTOP-07 (cinnamon roll sticker). What if someone finds it and gets into our stuff?',
      need: ['Disable the computer account LAPTOP-07 so it can\'t talk to the domain.', 'Don\'t delete it: if the bus company finds it, we\'ll turn it back on.', 'Add the word LOST to its description.', 'Biscuit\'s password might be saved on it: reset Biscuit\'s password (bhoneypaw) and make Biscuit change it at next logon.'],
      intro: ['Oh no oh no oh no.', 'I left my work laptop on the bus! It\'s LAPTOP-07. It has a cinnamon roll sticker on it.', 'What if someone finds it and gets into our stuff?!', 'My password might be saved on it too... Help!'],
      waiting: ['*nervous bear pacing*', 'LAPTOP-07, and my password, please!'],
      thanks: ['Phew. Even if someone finds it, they can\'t get in.', 'And the bus company says they found it! Turns out it was under a seat next to a sandwich.'],
      lesson: {
        title: 'Lost devices',
        why: ['A disabled computer account can\'t sign in to the domain, so nobody can use the laptop to reach work stuff.',
          'Reset the person\'s password too, in case it was saved on the device. Then the old one is useless.'],
        words: [['Computer account', 'The AD account a computer uses to prove it belongs to the domain.'], ['LAPTOP-07$', 'In PowerShell, computer logon names end in $. Quote it, like \'LAPTOP-07$\'.']],
        gui: ['Go to Mochi Co, Workstations, Laptops. Right-click LAPTOP-07, Disable Account.', 'Open LAPTOP-07\'s properties: add LOST to the Description.', 'Find Biscuit Honeypaw (Staff, Bakery). Right-click, Reset Password, keep "must change" ticked.'],
        ps: ["Disable-ADAccount 'LAPTOP-07$'", "Set-ADComputer LAPTOP-07 -Description 'LOST on the bus " + today() + "'",
          "Set-ADAccountPassword bhoneypaw -Reset -NewPassword (ConvertTo-SecureString 'Cinnamon#Roll7' -AsPlainText -Force)", 'Set-ADUser bhoneypaw -ChangePasswordAtLogon $true'],
        check: ['Get-ADComputer LAPTOP-07 -Properties Description', 'Get-ADUser bhoneypaw -Properties PasswordExpired'],
      },
      setup() { },
      after(w) { const c = C(w, 'LAPTOP-07'); c.enabled = false; c.desc = 'LOST on the bus ' + today(); },
      checks: [
        { label: 'LAPTOP-07 still exists', test: w => !!C(w, 'LAPTOP-07'), fail: 'LAPTOP-07 was deleted. We want to turn it back on if it\'s found!' },
        { label: 'LAPTOP-07 is disabled', test: w => C(w, 'LAPTOP-07') && !C(w, 'LAPTOP-07').enabled, fail: 'LAPTOP-07 is still turned on.' },
        { label: 'Its description says LOST', test: w => C(w, 'LAPTOP-07') && /lost/i.test(C(w, 'LAPTOP-07').desc), fail: 'Add the word LOST to LAPTOP-07\'s description.' },
        { label: 'Biscuit has a new password', test: (w, c) => U(w, 'bhoneypaw').pwdSet >= c.start, fail: 'Biscuit\'s password hasn\'t been reset.' },
        { label: 'Biscuit must change it at next logon', test: w => U(w, 'bhoneypaw').mustChange, fail: 'Turn on "must change password at next logon" for Biscuit (after the reset).' },
      ],
      targets: ['c:laptop-07', 'bhoneypaw'], verify: ['c:laptop-07', 'bhoneypaw'],
    },
    // ---------------- Chapter 5: Desktop Support ----------------
    {
      id: 't13', ch: 5, num: 1013, npc: 'biscuit', kind: 'pc', machine: KITCHEN, where: 'the kitchen PC on Biscuit\'s counter', title: 'The kitchen PC is wheezing',
      from: 'Biscuit Honeypaw (bhoneypaw), Bakery',
      body: 'The kitchen display PC (BAKERY-PC-01) is SO slow. Orders take forever to show up and the fan sounds like a hair dryer. It started after I clicked a "Windows update" pop-up last week...',
      need: ['Go to the kitchen and use BAKERY-PC-01, the PC on Biscuit\'s counter.', 'In Task Manager, find what is eating the CPU and end it.', 'Stop it from starting again (Task Manager > Startup apps).', 'Run a scan in Windows Security and quarantine what it finds.', 'Don\'t end Windows\' own processes: some of them crash the PC!'],
      intro: ['Oh, {name}! You fix computers now? Kiwi says you got promoted!', 'The kitchen display PC is SO slow. Orders take a whole minute to show up.', 'And listen to that fan. It sounds like a hair dryer!', 'It started after I clicked a "Windows update" pop-up last week. Can you take a look? It\'s right here on my counter.'],
      waiting: ['The PC is on my counter, right next to me. *fan noises*'],
      thanks: ['Orders pop up instantly now! And it\'s so quiet I can hear the croissants rising.', 'I\'m never clicking a pop-up again. Pinky promise.'],
      lesson: {
        title: 'Slow PC? Check Task Manager',
        why: ['When a PC is suddenly slow, open Task Manager (Ctrl+Shift+Esc) and sort by CPU. One thing using 90% all the time is a big clue.',
          'Look closely at svch0st.exe: it has a zero instead of an o. It\'s pretending to be svchost.exe, a real Windows process, and it runs from a user\'s AppData folder. Real Windows programs live in C:\\Windows. It\'s a crypto-miner: malware that uses the PC to make money for someone else.',
          'Ending the process only stops it until the next restart. Its startup entry brings it back, so turn that off too, then let Windows Security quarantine the file.'],
        words: [['Process', 'A running program. Task Manager lists every one.'], ['Crypto-miner', 'Malware that burns your CPU to make cryptocurrency for the attacker.'], ['Quarantine', 'Windows Security locks the bad file away so it can\'t run, but keeps it in case you need to look at it.']],
        guiLabel: 'Task Manager and Windows Security', guiApp: 'taskmgr',
        gui: ['Open Task Manager (Start, type Task Manager, or press Ctrl+Shift+Esc).', 'On Processes, click the CPU column to sort. Right-click svch0st.exe, then End task.', 'Click Startup apps on the left. Right-click "Windows Update Helper", then Disable. (Look at its command line: where is it sending its work?)', 'Open Windows Security > Virus & threat protection > Quick scan.', 'When it finds Trojan:Win32/CoinMiner, choose Quarantine, then Start actions.', 'Open Task Manager again: the CPU should be calm now.'],
        ps: [],
        check: ['Press Check my work on the sticky note, or open Task Manager again and look at CPU. Protection history in Windows Security should say Quarantined.'],
        note: 'Never end csrss.exe, lsass.exe, wininit.exe, winlogon.exe or System. Windows needs them and crashes without them.',
      },
      findings: [
        { q: 'What was the bad program pretending to be?', opts: ['svchost.exe, a real Windows process', 'Microsoft Edge', 'The Kitchen Display app'], a: 0, why: 'svch0st.exe (with a zero) copies the name of svchost.exe.' },
        { q: 'Where was it sending its mining work? (Hint: its startup command line)', opts: ['192.0.2.88', '10.0.0.21', '10.0.0.10'], a: 0, why: 'Its startup entry runs svch0st.exe -o stratum+tcp://192.0.2.88:3333, a mining server.' },
      ],
      setup(w) { SEC.SC.minerOn(w); },
      after(w) { SEC.SC.minerOn(w); SEC.SC.minerOff(w); },
      checks: [
        { label: 'The miner isn\'t running any more', test: w => !pcOf(w, KITCHEN).procs.some(p => p.bad), fail: 'svch0st.exe is still running on BAKERY-PC-01.' },
        { label: 'It won\'t start again at sign-in', test: w => { const s = pcOf(w, KITCHEN).startup.find(x => x.id === 'stx'); return !s || !s.enabled || !!s.broken; }, fail: 'The "Windows Update Helper" startup app is still on, so the miner comes back after a restart.' },
        { label: 'Windows Security quarantined (or removed) it', test: w => gone(threat(w, KITCHEN, 'th1').status), fail: 'Run a scan in Windows Security and quarantine Trojan:Win32/CoinMiner.' },
        { label: 'Real-time protection is still on', test: w => pcOf(w, KITCHEN).defender.rtp, fail: 'Real-time protection got turned off. Turn it back on!' },
      ],
      notes: [{ test: (w, c) => w.log.some(e => e.t >= c.start && e.id === 'pc:BAKERY-PC-01:crash'), msg: 'You ended a Windows process and the PC restarted. Only end things you\'re sure about!' }],
      targets: ['pc:BAKERY-PC-01:*'], verify: ['pc:BAKERY-PC-01:procs'],
      quickFn: w => pcSummary(w, KITCHEN, ['procs', 'startup', 'defender']),
      chips: ['svch0st.exe', 'Windows Update Helper'],
    },
    {
      id: 't14', ch: 5, num: 1014, npc: 'sprout', kind: 'pc', machine: SPROUT, where: 'Sprout\'s PC on Sprout\'s desk in the office', title: 'Pop-ups and "free" fonts',
      from: 'Sprout Nibbles (snibbles), Office',
      body: 'I installed "FreeFontz Pro" for the new menu and now ads pop up every two minutes. And a little shield says virus protection is OFF?? I did not do that. Probably.',
      need: ['Use Sprout\'s PC, OFFICE-PC-02 (the one on Sprout\'s desk).', 'Uninstall FreeFontz Pro (Settings > Apps > Installed apps).', 'Turn Real-time protection back on (Windows Security > Virus & threat protection > Manage settings).', 'Run a scan and remove the adware it finds.', 'Leave Sprout\'s real apps alone (Canva, GIMP and VLC are fine).'],
      intro: ['Hiii {name}! Okay so. Don\'t be mad.', 'I needed cute fonts for the winter menu, so I found "FreeFontz Pro". It was free!', 'Now ads pop up every two minutes. One said I won a cruise. I did not win a cruise.', 'Also the little shield thing says virus protection is OFF? Can you fix it? My PC is the one on my desk.'],
      waiting: ['*an ad for a cruise pops up again*', 'My PC is right here on my desk!'],
      thanks: ['No pop-ups! And the shield is green again!', 'Next time I need fonts I\'ll ask you first. Cupcake promise.'],
      lesson: {
        title: 'Adware and turned-off protection',
        why: ['"Free" downloads from random sites often come with extra programs bundled in, like adware that shows pop-ups.',
          'Some installers even turn off real-time protection so they can do their thing. Always check Windows Security after cleaning up.',
          'Uninstalling the app removes it and its startup entry. Then a scan catches anything it left behind.'],
        words: [['Adware', 'Software that shows ads you didn\'t ask for. Annoying at best, dangerous at worst.'], ['Real-time protection', 'Windows Security checking files the moment they run. It should always be on.'], ['Bundled software', 'Extra programs hiding in another program\'s installer.']],
        guiLabel: 'Settings and Windows Security', guiApp: 'settings',
        gui: ['Open Settings > Apps > Installed apps. Find FreeFontz Pro, click the ... button, then Uninstall.', 'Open Windows Security > Virus & threat protection > Manage settings. Turn Real-time protection On.', 'Back in Virus & threat protection, run a Quick scan.', 'Choose Remove for Adware:Win32/FontzPopup, then Start actions.'],
        ps: [],
        check: ['Press Check my work, or look at Windows Security again: everything should be green.'],
        note: 'Only install software from places you trust, and at work, ask IT first.',
      },
      findings: [{ q: 'How did the adware get on Sprout\'s PC?', opts: ['It came bundled with the free font program Sprout installed', 'Someone hacked the firewall', 'A Windows update'], a: 0, why: 'FreeFontz Pro brought popupz.exe along with it.' }],
      setup(w) { SEC.SC.fontzOn(w); },
      after(w) { SEC.SC.fontzOn(w); SEC.SC.fontzOff(w); },
      checks: [
        { label: 'FreeFontz Pro is uninstalled', test: w => !pcOf(w, SPROUT).apps.some(a => a.id === 'ax'), fail: 'FreeFontz Pro is still installed.' },
        { label: 'Real-time protection is on', test: w => pcOf(w, SPROUT).defender.rtp, fail: 'Real-time protection is still off.' },
        { label: 'The pop-up adware is removed', test: w => gone(threat(w, SPROUT, 'th2').status), fail: 'Scan with Windows Security and remove Adware:Win32/FontzPopup.' },
        { label: 'Nothing bad is running', test: w => !pcOf(w, SPROUT).procs.some(p => p.bad), fail: 'Something bad is still running on OFFICE-PC-02.' },
        { label: 'Sprout\'s real apps are still installed', test: w => ['a6', 'a7', 'a8'].every(id => pcOf(w, SPROUT).apps.some(a => a.id === id)), fail: 'You uninstalled one of Sprout\'s real apps (Canva, GIMP or VLC)!' },
      ],
      notes: [{ test: (w, c) => w.log.some(e => e.t >= c.start && e.id === 'pc:OFFICE-PC-02:crash'), msg: 'You ended a Windows process and the PC restarted. Only end things you\'re sure about!' }],
      targets: ['pc:OFFICE-PC-02:*'], verify: ['pc:OFFICE-PC-02:defender'],
      quickFn: w => pcSummary(w, SPROUT, ['apps', 'defender']),
      chips: ['FreeFontz Pro'],
    },
    {
      id: 't15', ch: 5, num: 1015, npc: 'kiwi', kind: 'walk', title: 'Security walk before the audit',
      from: 'Kiwi Byteworth (kbyteworth), IT Lead',
      body: 'The insurance auditor visits tomorrow. Walk the whole building (office, kitchen, lobby, break room) and fix every security risk you spot. I count 6. Hoo.',
      need: ['Walk around and look closely at desks, printers, counters, floors and doors.', 'Press Space on anything risky and pick the safe fix.', 'Find all 6, then come back and tell Kiwi.'],
      intro: ['Hoo! Big day tomorrow: the insurance auditor is coming.', 'Before they arrive, I want you to do a security walk.', 'Go through the office, the kitchen, the lobby and the break room. Look for things that could get us hacked or leak secrets.', 'I spotted 6. Press Space on anything that looks risky. Come back when you\'ve fixed them all!'],
      waiting: ['Keep looking! Desks, printers, counters, floors and doors.'],
      thanks: ['All 6! Hoo hoo! The auditor is going to be so bored.', 'Most break-ins start with small stuff like this. You have good eyes.'],
      lesson: {
        title: 'Physical security',
        why: ['Not every attack comes through the internet. Passwords on sticky notes, unlocked screens, papers left on printers and propped-open doors are all ways in.',
          'Attackers even leave USB sticks with tempting labels lying around, hoping someone plugs one in.'],
        words: [['Tailgating', 'Following someone through a door they unlocked, without your own badge.'], ['Clean desk', 'Not leaving passwords or private papers out where anyone can see them.'], ['Smishing', 'Phishing by text message.']],
        guiLabel: 'your own two eyes', guiApp: null,
        gui: ['Walk around the whole building.', 'Face anything that looks risky and press Space.', 'Choose the safe fix. A wrong choice is okay: Kiwi explains and you can try again.'],
        ps: [], check: ['The top of the screen counts how many you\'ve found.'],
      },
      spots: [
        { id: 'note', prop: { k: 'stickynote', x: 3, y: 5 }, area: 'office', text: 'A sticky note on Dumpling\'s monitor says: PAYROLL PASSWORD: Stapler#9',
          opts: [{ label: 'Leave it. It\'s Dumpling\'s desk.', why: 'Anyone walking by (a customer, a delivery person) can read it and sign in as Dumpling.' },
            { label: 'Take it down, and help Dumpling change the password and save it in a password manager', ok: true, done: 'You shred the note. Dumpling picks a new passphrase and saves it in the password manager. "Nine staplers, zero sticky notes!"' }] },
        { id: 'screen', prop: { k: 'unlockedpc', x: 15, y: 5 }, area: 'office', text: 'Marsha\'s PC is unlocked with her email open. She\'s off in a meeting.',
          opts: [{ label: 'Turn the monitor off', why: 'The PC is still signed in. Anyone can turn the monitor back on.' },
            { label: 'Lock it with Windows + L', ok: true, done: 'Click! Locked. Marsha will just type her password when she\'s back.' },
            { label: 'Send a silly email from her account so she learns', why: 'Never use someone else\'s account, even as a joke. Just lock it.' }] },
        { id: 'printer', prop: { k: 'printout', x: 1, y: 7 }, area: 'office', text: 'A printout sits in the printer tray: "Payroll December. CONFIDENTIAL."',
          opts: [{ label: 'Leave it. Whoever printed it will come back', why: 'Anyone can pick it up first. Private papers shouldn\'t sit on a shared printer.' },
            { label: 'Take it to Dumpling (it\'s payroll) and suggest Secure Print next time', ok: true, done: 'Dumpling gasps and hugs the papers. Secure Print only prints when you\'re standing at the printer.' }] },
        { id: 'smish', prop: { k: 'phonetext', x: 3, y: 16 }, area: 'kitchen', text: 'Bun\'s phone on the counter shows a text: "Mochi IT: your account expires today. Reply with your password to keep it."',
          opts: [{ label: 'Tell Bun it\'s a scam. IT never asks for passwords. Report the text and delete it', ok: true, done: 'Bun deletes it. "Phew! I almost replied while my paws were floury."' },
            { label: 'Reply for Bun so her account doesn\'t expire', why: 'Real IT will never ask for your password, by text or any other way. That\'s smishing (SMS phishing).' }] },
        { id: 'usb', prop: { k: 'usb', x: 26, y: 19 }, area: 'break room', text: 'A USB stick on the break room floor. The label says "SALARIES 2026".',
          opts: [{ label: 'Plug it into a PC to see whose it is', why: 'Attackers drop USB sticks with juicy labels on purpose. Plugging one in can run malware.' },
            { label: 'Don\'t plug it in anywhere. Give it to IT to check safely', ok: true, done: 'You drop it in Kiwi\'s "mystery gadgets" box. Kiwi checks those on a special PC that isn\'t on the network.' }] },
        { id: 'door', prop: { k: 'doorwedge', x: 17, y: 20 }, area: 'lobby', text: 'The front door is propped open with a flour sack "so deliveries are easier".',
          opts: [{ label: 'Leave it open. Deliveries ARE easier', why: 'An open door lets anyone wander in. That\'s called tailgating.' },
            { label: 'Move the sack and close the door. Delivery folks can ring the bell', ok: true, done: 'The door clicks shut. The bell goes ding-dong. Much better.' }] },
      ],
      setup() { }, after() { }, checks: [],
    },
    // ---------------- Chapter 6: Security Analyst ----------------
    {
      id: 't16', ch: 6, num: 1016, npc: 'dumpling', title: 'Five reported emails',
      from: 'Dumpling Bao (dbao), Office',
      body: 'I got an email from "Marsha" asking me to buy gift cards, so I pressed Report. Four other people reported emails today too. Can you check them all? Not everything is bad... I think.',
      need: ['Open Mochi Security Center (it\'s a website: desktop icon or Start).', 'Go to Submissions to see the 5 reported emails.', 'Open each one. Look at the sender address, the links, and the SPF/DKIM/DMARC results in the headers.', 'Mark each one Phishing or Clean (no threats). Some of them are real emails!'],
      intro: ['Oh good, it\'s you! I need a security analyst. That\'s you now, right?', 'I got an email from "Marsha" asking me to buy five gift cards and keep it secret.', 'Marsha would never! So I pressed the Report button.', 'Four other people reported emails today too. Can you check them all in the Security Center?'],
      waiting: ['Five reported emails in the Security Center, under Submissions!'],
      thanks: ['Gift card email: fake! Invoice: real! Lunch: very real!', 'Now everyone who reported something gets a little "thanks, it was phishing" (or "it\'s safe") note.'],
      lesson: {
        title: 'Triage reported emails',
        why: ['When people press "Report phishing", a security analyst checks each email and decides: phishing, or clean. That\'s called triage.',
          'Look at the real sender address (not just the name), where links really go, and the authentication results. A lookalike domain like mochi-local.com is a classic trick.',
          'But SPF passing only means that domain sent it. The "Marsha" email passed SPF because it came from a real free email service. It\'s still a scam.'],
        words: [['Phishing', 'A fake message that tries to trick you into giving away passwords, money or access.'], ['SPF, DKIM, DMARC', 'Checks that the sending server is allowed to send for its domain. "fail" is a red flag, but "pass" doesn\'t mean safe.'], ['Lookalike domain', 'A domain made to look like ours: mochi-local.com instead of mochi.local.']],
        guiLabel: 'Mochi Security Center', guiApp: 'portal',
        gui: ['Open Mochi Security Center.', 'Click Submissions.', 'Click a message to open it. Check From, the links, and View headers.', 'Choose Mark as > Phishing or Clean. Do all 5.'],
        ps: [],
        check: ['Press Check my work, or look at Submissions again: all 5 should have a verdict.'],
        note: 'Gift cards + secret + urgent + "I can\'t talk" is the classic CEO scam. Always check with the real person another way.',
      },
      setup(w) { SEC.SC.reportedOn(w); },
      after(w) { SEC.SC.reportedOff(w); },
      checks: [
        { label: '"Mailbox 99% full" is phishing', test: w => reportedMsg(w, 'c-r1').verdict === 'phish', fail: '"ACTION REQUIRED: Your mailbox is 99% full" isn\'t marked Phishing. Look at the sender\'s domain and SPF.' },
        { label: 'Sugar Supply\'s invoice is clean', test: w => reportedMsg(w, 'c-r2').verdict === 'clean', fail: 'The Sugar Supply invoice isn\'t marked Clean. It\'s a real vendor and every check passes.' },
        { label: 'The gift card "Marsha" email is phishing', test: w => reportedMsg(w, 'c-r3').verdict === 'phish', fail: '"Quick favor (confidential)" isn\'t marked Phishing. Look at the address, not just the name.' },
        { label: 'Lulu\'s lunch email is clean', test: w => reportedMsg(w, 'c-r4').verdict === 'clean', fail: '"Team lunch Friday?" isn\'t marked Clean. It came from Lulu on our own server.' },
        { label: 'The "payroll signature" email is phishing', test: w => reportedMsg(w, 'c-r5').verdict === 'phish', fail: '"Payroll change waiting for your signature" isn\'t marked Phishing. Where does the link go?' },
      ],
      targets: ['mail:*', 'block:*'], verify: ['portal:submissions'],
      quickFn: w => { SEC.read(w, 'portal:submissions', 'check'); return ['Submissions in Mochi Security Center:', ...['c-r1', 'c-r2', 'c-r3', 'c-r4', 'c-r5'].map(c => { const m = reportedMsg(w, c); return `   ${String(m.subject).padEnd(46)} ${m.verdict === 'phish' ? 'Phishing' : m.verdict === 'clean' ? 'Clean' : '(no verdict yet)'}`; })]; },
    },
    {
      id: 't17', ch: 6, num: 1017, npc: 'phone', kind: 'call', title: 'An urgent call from "Marsha"',
      from: 'Phone call to the IT desk',
      body: 'Someone on the phone says they\'re Marsha (the CEO) and needs a password reset RIGHT NOW.',
      need: ['Answer the IT phone (the little table next to your desk).', 'Mochi Co. rule: never reset a password for a caller you haven\'t verified.', 'You can look anyone up in AD Users and Computers on your PC, even in the middle of a call.'],
      intro: ['*ring ring* *ring ring*'],
      thanks: ['Hoo! Textbook. That was vishing: phishing, but by phone.', 'Attackers love pretending to be the boss, because people don\'t like to say no to the boss. You verified anyway. That\'s the job!'],
      thanksWho: 'Kiwi',
      steps: [
        { who: '"Marsha"', text: 'Hi, it\'s Marsha! I\'m at the airport and I\'m locked out of my email. Reset my password and text the new one to 555-0199, okay? My flight boards in five minutes!',
          opts: [{ label: 'Reset it and text it to 555-0199', why: 'Anyone can SAY they\'re Marsha. Resetting a password for an unverified caller hands the account to an attacker.' },
            { label: 'Ask "What\'s your birthday?" to check', why: 'Birthdays and pet names are easy to find online. Verify by calling back a number you already trust.' },
            { label: 'Say you\'ll call her right back on the number Mochi Co. has on file', ok: true, reply: 'Ugh, there\'s no TIME for that! Fine. Whatever. *click*' }] },
        { who: 'You', text: 'They hung up fast. Suspicious! Time to call the real Marsha. Which number?',
          opts: [{ label: '555-0199', why: 'That\'s the number the caller gave you. It could be anyone\'s. Use a number from somewhere you trust, like AD.' },
            { label: '555-0100', ok: true },
            { label: '555-0101', why: 'That\'s Kiwi\'s desk! Look up Marsha Mallow in AD Users and Computers (General tab, Telephone number).' },
            { label: 'Let me look it up in AD first', leave: true, reply: 'Good thinking. Look up Marsha Mallow in AD Users and Computers on your PC (General tab), then come back to the phone.' }] },
        { who: 'Marsha', text: 'Hello, dear? I\'m right here in my office! I\'m not at any airport, and I certainly didn\'t call you.',
          opts: [{ label: 'Tell Kiwi and warn the team so nobody else falls for it', ok: true, reply: 'Thank you, dear. I\'ll tell everyone at the winter menu tasting too!' },
            { label: 'Nothing happened, so no need to tell anyone', why: 'Always report it. The same caller will try someone else next.' }] },
      ],
      lesson: {
        title: 'Vishing: phishing by phone',
        why: ['Attackers call the help desk pretending to be someone important and in a hurry. If you reset the password, they\'re in.',
          'The fix is a callback: hang up and call the person back on a number you already trust (like the one in AD), never a number the caller gives you.'],
        words: [['Vishing', 'Voice phishing: a scam phone call.'], ['Social engineering', 'Tricking people instead of computers. Urgency and authority are the favorite tools.'], ['Callback', 'Calling someone back on a number you trust to prove who they are.']],
        guiLabel: 'the phone (and AD to look up the number)', guiApp: 'aduc',
        gui: ['Answer the phone next to your desk.', 'Don\'t reset anything for an unverified caller.', 'Find Marsha\'s real number in AD Users and Computers: Mochi Co > Staff > Office > Marsha Mallow > General tab.', 'Call her back on that number.'],
        ps: ['Get-ADUser mmallow -Properties OfficePhone | Select-Object Name,OfficePhone'],
        check: ['Finish the call.'],
      },
      verifyRead: 'mmallow',
      setup() { }, after() { }, checks: [],
    },
    {
      id: 't18', ch: 6, num: 1018, npc: 'jelly', title: 'Jelly\'s inbox is acting weird',
      from: 'Jelly Bean (jjellybean), Office',
      body: 'Yesterday I got a "mailbox full" email, clicked Verify and typed my password... and now Sugar Supply says I never answer their invoices. Where are my emails going?!',
      need: ['Reset Jelly\'s password and make her change it at next logon. (The attacker knows the old one!)', 'In Mochi Security Center, open Jelly\'s inbox rules and delete the sneaky one that forwards her mail away. Keep her real "Invoices to folder" rule.', 'The same "mailbox full" email went to other people too: remove it from every mailbox (Explorer).', 'Block the phishing domain mochi-local.com.'],
      intro: ['Oh, {name}, thank goodness. I think I did something bad.', 'Yesterday I got an email saying my mailbox was 99% full. I clicked Verify and typed my password.', 'And now Sugar Supply says I never answer their invoices. But I never GOT any invoices!', 'Where are my emails going?!'],
      waiting: ['*worried bear noises*', 'My emails are still disappearing...'],
      thanks: ['Invoices are coming in again! Six of them. Oh no, six of them.', 'And I picked a brand new password. I won\'t type it into any more pop-ups, promise.'],
      lesson: {
        title: 'A hacked mailbox',
        why: ['When someone types their password into a fake page, the attacker signs in as them. Changing the password kicks the attacker out.',
          'Attackers often add a sneaky inbox rule that forwards mail to themselves and hides it, often with a name like "." so nobody notices. Delete it.',
          'The same phishing email usually went to lots of people. Remove every copy so nobody else clicks, and block the sender\'s domain.'],
        words: [['Compromised account', 'An account an attacker can use.'], ['Inbox rule', 'An automatic action on new email, like "move" or "forward". Attackers love forwarding rules.'], ['Purge', 'Removing an email from people\'s mailboxes after it was delivered.']],
        guiLabel: 'AD Users and Computers and Mochi Security Center', guiApp: 'portal',
        gui: ['In AD Users and Computers: Mochi Co > Staff > Office. Right-click Jelly Bean, Reset Password, keep "must change at next logon" ticked.', 'In Mochi Security Center, open Jelly\'s inbox rules. Delete the rule named "." (the one that forwards to freemail). Keep "Invoices to folder".', 'Look at Jelly\'s sign-ins too: which IP address wasn\'t her?', 'Explorer: find "ACTION REQUIRED: Your mailbox is 99% full", select every copy, Take action > Delete.', 'Tenant Allow/Block list: block the domain mochi-local.com.'],
        ps: ["Set-ADAccountPassword jjellybean -Reset -NewPassword (ConvertTo-SecureString 'JellyBean#Ledger26' -AsPlainText -Force)", 'Set-ADUser jjellybean -ChangePasswordAtLogon $true'],
        check: ['Press Check my work, or look at Jelly\'s inbox rules again.'],
      },
      findings: [{ q: 'Which IP address signed in to Jelly\'s mailbox that wasn\'t her?', opts: ['203.0.113.9', '10.0.0.35', '198.51.100.201'], a: 0, why: 'Her sign-ins show 203.0.113.9 (Unknown) right after she clicked. 10.0.0.35 is her own laptop.' }],
      setup(w) { SEC.SC.reportedOff(w); SEC.SC.jellyOn(w); },
      after(w) { SEC.SC.reportedOff(w); SEC.SC.jellyOff(w); setPwd(w, 'jjellybean', 'JellyBean#Ledger26'); },
      checks: [
        { label: 'Jelly has a new password', test: (w, c) => freshPwd(w, 'jjellybean', c), fail: 'Jelly\'s password hasn\'t been reset. The attacker still knows it!' },
        { label: 'Jelly must change it at next logon', test: w => U(w, 'jjellybean').mustChange, fail: 'Turn on "must change password at next logon" for Jelly (after the reset).' },
        { label: 'The forwarding rule is gone', test: w => !SEC.inboxRules(w, 'jjellybean').some(r => r.bad && r.enabled), fail: 'The sneaky inbox rule "." still forwards Jelly\'s mail to accounting.mochi@freemail.example.' },
        { label: 'Jelly\'s own "Invoices to folder" rule is still there', test: w => SEC.inboxRules(w, 'jjellybean').some(r => r.name === 'Invoices to folder'), fail: 'You deleted Jelly\'s real rule "Invoices to folder". Only the bad one should go.' },
        { label: 'The phishing email is gone from every mailbox', test: w => SEC.campaign(w, 'c-r1').every(m => m.deleted), fail: w => `"Your mailbox is 99% full" is still in ${SEC.campaign(w, 'c-r1').filter(m => !m.deleted).length} mailbox(es).` },
        { label: 'mochi-local.com is blocked', test: w => SEC.isBlocked(w, 'it-helpdesk@mochi-local.com'), fail: 'Block the domain mochi-local.com in the Tenant Allow/Block list.' },
      ],
      targets: ['jjellybean', 'mrule:*', 'mail:*', 'block:*'], verify: ['portal:rules:jjellybean'],
      quickFn: w => { SEC.read(w, 'portal:rules:jjellybean', 'check'); const u = U(w, 'jjellybean'); A.read && A.read(w, u, 'check');
        return [`AD: Jelly Bean  PasswordLastSet: ${u.mustChange ? '(blank: must change at next logon)' : new Date(u.pwdSet).toLocaleString()}`, 'Inbox rules for jjellybean:', ...SEC.inboxRules(w, 'jjellybean').map(r => `   "${r.name}"  ${r.enabled ? 'On' : 'Off'}  ${r.actions[0]}`),
          `Copies of "Your mailbox is 99% full" still in inboxes: ${SEC.campaign(w, 'c-r1').filter(m => !m.deleted).length}`, `mochi-local.com blocked: ${SEC.isBlocked(w, 'mochi-local.com') ? 'Yes' : 'No'}`]; },
      chips: ['jjellybean', 'mochi-local.com'],
    },
    // ---------------- Chapter 7: SOC Analyst ----------------
    {
      id: 't19', ch: 7, num: 1019, npc: 'bun', title: 'Locked out every 11 minutes',
      from: 'Bun Hopkins (bhopkins), Bakery',
      body: 'Kiwi unlocked me EIGHT times today and I keep getting locked out again, even when I\'m not typing anything! Is a ghost typing my password?',
      need: ['Unlock Bun\'s account (bhopkins).', 'Find out which computer keeps sending Bun\'s old password: in Event Viewer on DC01, open Windows Logs > Security and look at event 4740 ("A user account was locked out"). "Caller Computer Name" says where it came from.', 'You\'ll answer what you found when you resolve.'],
      intro: ['{name}! You\'re a SOC analyst now? Then you can catch ghosts, right?', 'I keep getting locked out. Every ten minutes or so!', 'Kiwi unlocked me eight times today. I\'m not even typing anything!', 'I changed my password last week, if that matters. Is a ghost typing my OLD password?'],
      waiting: ['Locked out again. *flops ears*'],
      thanks: ['You found the ghost! It was Register 2 still using my old password.', 'Pip removed my old saved password from it. No more lockouts!'],
      lesson: {
        title: 'Reading the Security log',
        why: ['Every lockout is written in DC01\'s Security log as event 4740. It says which account was locked and which computer sent the bad password ("Caller Computer Name").',
          'After a password change, an old password saved on another device (a phone, a mapped drive, a register) keeps trying. Each try counts as a wrong password, so the account locks again and again.'],
        words: [['Event ID', 'A number for each kind of event. 4625 = failed logon, 4624 = good logon, 4740 = lockout.'], ['Event Viewer', 'The Windows app that shows the logs. Type eventvwr.msc to open it.'], ['Filter', 'Show only some events, like only ID 4740.']],
        guiLabel: 'Event Viewer and AD Users and Computers', guiApp: 'eventvwr',
        gui: ['Open Event Viewer. Expand Windows Logs and click Security.', 'On the right, click Filter Current Log... and type 4740 in the Event IDs box. OK.', 'Click an event. In the General tab below, read "Caller Computer Name".', 'Unlock Bun in AD Users and Computers (Account tab, Unlock account).'],
        ps: ["Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4740} | Format-List TimeCreated,Message", 'Unlock-ADAccount bhopkins'],
        check: ['Get-ADUser bhopkins -Properties LockedOut'],
      },
      findings: [
        { q: 'Which computer keeps locking Bun out?', opts: ['FRONT-PC-02 (Register 2)', 'BAKERY-PC-01', 'DC01', 'LAPTOP-07'], a: 0, why: 'Every 4740 event says Caller Computer Name: FRONT-PC-02.' },
        { q: 'What actually fixes it for good?', opts: ['Remove Bun\'s old saved password from FRONT-PC-02', 'Delete Bun\'s account and make a new one', 'Turn off account lockout for everyone'], a: 0, why: 'The old saved password is the "ghost". Lockouts protect everyone, so keep them on.' },
      ],
      setup(w) { SEC.SC.bunOn(w); const u = U(w, 'bhopkins'); u.locked = true; u.badPwd = 5; },
      after(w) { SEC.SC.bunOn(w); const u = U(w, 'bhopkins'); u.locked = false; u.badPwd = 0; },
      checks: [
        { label: 'Bun\'s account is unlocked', test: w => !U(w, 'bhopkins').locked, fail: 'Bun is still locked out.' },
        { label: 'Bun\'s account is still turned on', test: w => U(w, 'bhopkins').enabled, fail: 'Bun\'s account got disabled.' },
      ],
      notes: [{ test: (w, c) => U(w, 'bhopkins').pwdSet >= c.start, msg: 'You reset Bun\'s password. It wasn\'t needed: Bun knows her new one. The problem was an OLD one saved on Register 2.' }],
      targets: ['bhopkins'], verify: ['bhopkins'],
    },
    {
      id: 't20', ch: 7, num: 1020, npc: 'saffron', title: 'Alert: a flood of failed sign-ins',
      from: 'Saffron Whiskerton, SOC Lead',
      body: 'The SIEM spotted a flood of failed sign-ins on DC01 in the last hour. Find out where they came from and whether anyone got in. Then shut the door.',
      need: ['In Event Viewer (Security log), filter for 4625 (failed logon). Which Source Network Address keeps showing up?', 'Then look for a 4624 (successful logon) from that same address. Which account got in?', 'Block that address with an inbound rule in Windows Defender Firewall.', 'Turn off the forgotten "Temp vendor RDP access" rule (it lets Remote Desktop in from anywhere).', 'Reset the password of the account that got in, with "must change at next logon".'],
      intro: ['Welcome to the SOC, {name}. I\'m Saffron. I run the night shift.', 'The SIEM just lit up: hundreds of failed sign-ins on DC01 in the last hour.', 'Find out where they\'re coming from, and if anyone actually got in.', 'Then close the door behind them. The Security log is your best friend.'],
      waiting: ['The failed sign-ins are still in the Security log. 4625 is the one to filter on.'],
      thanks: ['Clean work. Blocked, door closed, account reset.', 'And that old vendor rule? Forgotten firewall rules are how half of all break-ins start. Good catch.'],
      lesson: {
        title: 'Catching a password spray',
        why: ['A password spray tries a few common passwords against MANY accounts, slowly, so no single account locks out. In the Security log it looks like lots of 4625 events from one address, for many different names.',
          'The scary part is a 4624 (success) from the same address. Logon type 10 means Remote Desktop.',
          'Block the address in the firewall, close whatever let them in (here, an old rule allowing Remote Desktop from anywhere), and reset the password of the account they got into.'],
        words: [['4625 / 4624', 'Failed logon / successful logon.'], ['Logon type 10', 'Remote Desktop (RDP).'], ['Firewall rule', 'Allow or block traffic. Block rules win over allow rules.'], ['SIEM', 'A tool that collects logs from everywhere and raises alerts.']],
        guiLabel: 'Event Viewer and Windows Defender Firewall', guiApp: 'eventvwr',
        gui: ['Event Viewer > Windows Logs > Security > Filter Current Log: 4625. Open a few: look at Account Name and Source Network Address.', 'Filter again for 4624 and look for the same address.', 'Open Windows Defender Firewall with Advanced Security > Inbound Rules > New Rule... > Custom. On Scope, add the address under "These IP addresses" (remote). Action: Block the connection. Name it.', 'Find "Temp vendor RDP access" in Inbound Rules, right-click, Disable Rule.', 'Reset the account\'s password in AD Users and Computers.'],
        ps: ["Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4625} | Group-Object { $_.Message }", "# Easier: count by address", "Get-EventLog Security -InstanceId 4625 -Newest 20", "Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4624} -MaxEvents 30 | Format-List TimeCreated,Message",
          "New-NetFirewallRule -DisplayName 'Block spray 203.0.113.66' -Direction Inbound -RemoteAddress 203.0.113.66 -Action Block", "Disable-NetFirewallRule -DisplayName 'Temp vendor RDP access'",
          "Set-ADAccountPassword ttaro -Reset -NewPassword (ConvertTo-SecureString 'TaroPuff#Fresh26' -AsPlainText -Force)", 'Set-ADUser ttaro -ChangePasswordAtLogon $true'],
        check: ["Get-NetFirewallRule -Action Block | Format-Table DisplayName,Enabled,Direction", "Get-NetFirewallRule -DisplayName 'Temp*' | Format-Table DisplayName,Enabled", 'Get-ADUser ttaro -Properties PasswordExpired'],
        note: 'Don\'t turn off ALL Remote Desktop: Kiwi uses it from inside the office. Only the rule open to the whole internet has to go.',
      },
      findings: [
        { q: 'Where did the attack come from?', opts: ['203.0.113.66', '10.0.0.23', '192.0.2.150', '203.0.113.9'], a: 0, why: 'Almost every 4625 says Source Network Address: 203.0.113.66.' },
        { q: 'Which account did the attacker get into?', opts: ['ttaro (Taro Puff)', 'administrator', 'bhopkins', 'Nobody got in'], a: 0, why: 'There\'s a 4624, logon type 10, for ttaro from 203.0.113.66.' },
        { q: 'What kind of attack was it?', opts: ['A password spray: a few passwords tried on many accounts', 'Brute force: thousands of passwords on one account', 'A phishing email'], a: 0, why: 'Many different account names, a few tries each, slowly.' },
      ],
      setup(w) { SEC.SC.sprayOn(w); },
      after(w) { SEC.SC.sprayOff(w); setPwd(w, 'ttaro', 'TaroPuff#Fresh26'); },
      checks: [
        { label: '203.0.113.66 is blocked by the firewall', test: w => SEC.fwBlocks(w, SEC.BAD.spray), fail: 'Nothing blocks 203.0.113.66 yet. Make an inbound Block rule for that remote address (any protocol).' },
        { label: '"Temp vendor RDP access" is off', test: w => { const r = w.fw.rules.find(x => x.name === 'Temp vendor RDP access'); return !r || !r.enabled; }, fail: 'The old "Temp vendor RDP access" rule still lets Remote Desktop in from anywhere.' },
        { label: 'Remote Desktop still works inside the office', test: w => w.fw.rules.some(r => r.name === 'Remote Desktop - User Mode (TCP-In)' && r.enabled && r.action === 'Allow'), fail: 'You turned off the normal Remote Desktop rule. Kiwi needs it! Only the "Temp vendor" one had to go.' },
        { label: 'Taro has a new password', test: (w, c) => freshPwd(w, 'ttaro', c), fail: 'The attacker got in as ttaro. Reset Taro\'s password.' },
        { label: 'Taro must change it at next logon', test: w => U(w, 'ttaro').mustChange, fail: 'Turn on "must change password at next logon" for Taro (after the reset).' },
      ],
      targets: ['fw:*', 'ttaro'], verify: ['fw:list:in', 'ttaro'],
      chips: ['203.0.113.66', 'ttaro', 'Temp vendor RDP access'],
    },
    {
      id: 't21', ch: 7, num: 1021, npc: 'saffron', title: 'A Domain Admin nobody made',
      from: 'Saffron Whiskerton, SOC Lead',
      body: 'Our weekly check found a new Domain Admin called svc-backup2. Kiwi didn\'t make it. Find out who did and when, then lock it down. Don\'t delete it: it\'s evidence.',
      need: ['In Event Viewer, find who created svc-backup2 (event 4720) and who added it to Domain Admins (event 4728), and when.', 'Disable svc-backup2. Don\'t delete it: investigators need it.', 'Take svc-backup2 out of Domain Admins.'],
      intro: ['{name}. Got a minute? This one\'s serious.', 'Our weekly check found a new Domain Admin: svc-backup2. Kiwi swears he didn\'t make it.', 'Find out who made it and when. The Security log keeps track of every account change.', 'Then lock it down. Disable, don\'t delete: we keep it as evidence.'],
      waiting: ['Account changes are events 4720 (created) and 4728 (added to a group).'],
      thanks: ['Made at 3:12 AM with Jelly\'s stolen password, before you reset it. Sneaky.', 'Disabled and out of Domain Admins. If you hadn\'t reset Jelly\'s password yesterday, this could have been much worse.'],
      lesson: {
        title: 'Hunting a rogue admin',
        why: ['Attackers who get in try to make their own admin account so they can come back later. A name like svc-backup2 is chosen to look boring.',
          'Every account change is in the Security log: 4720 (user created), 4728 (added to a security group), 4724 (password reset). The "Subject" part says who did it.',
          'Disable it instead of deleting it. Investigators may need it, and you can\'t undo a delete.'],
        words: [['4720 / 4728', 'A user account was created / A member was added to a security-enabled global group.'], ['Persistence', 'A way for an attacker to get back in later, like a secret admin account.'], ['Evidence', 'Keep things as they are (disabled, not deleted) so the story can be pieced together.']],
        guiLabel: 'Event Viewer and AD Users and Computers', guiApp: 'eventvwr',
        gui: ['Event Viewer > Security > Filter Current Log: 4720,4728. Read Subject > Account Name, and the time.', 'In AD Users and Computers, open the Users container. Right-click svc-backup2, Disable Account.', 'Double-click Domain Admins > Members tab. Remove svc-backup2. OK.'],
        ps: ["Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4720,4728} | Format-List TimeCreated,Id,Message", 'Disable-ADAccount svc-backup2', "Remove-ADGroupMember 'Domain Admins' -Members svc-backup2"],
        check: ["Get-ADGroupMember 'Domain Admins' | Select-Object Name", 'Get-ADUser svc-backup2 | Select-Object Name,Enabled'],
      },
      findings: [
        { q: 'Which account made svc-backup2?', opts: ['jjellybean (Jelly\'s stolen password)', 'kbyteworth (Kiwi)', 'Administrator'], a: 0, why: 'The 4720 event\'s Subject is jjellybean, from 203.0.113.9.' },
        { q: 'When was it made?', opts: ['At 3:12 AM, when nobody works', 'At lunchtime', 'A month ago'], a: 0, why: 'Look at the time of the 4720 event.' },
      ],
      setup(w) { SEC.SC.rogueOn(w); },
      after(w) { SEC.SC.rogueOff(w); },
      checks: [
        { label: 'svc-backup2 still exists (evidence)', test: w => !!U(w, 'svc-backup2'), fail: 'svc-backup2 was deleted. We needed it as evidence!' },
        { label: 'svc-backup2 is disabled', test: w => U(w, 'svc-backup2') && !U(w, 'svc-backup2').enabled, fail: 'svc-backup2 is still turned on.' },
        { label: 'svc-backup2 isn\'t a Domain Admin', test: w => !inGroup(w, 'svc-backup2', 'Domain Admins'), fail: 'svc-backup2 is still in Domain Admins.' },
        { label: 'Administrator and Kiwi are still Domain Admins', test: w => inGroup(w, 'Administrator', 'Domain Admins') && inGroup(w, 'kbyteworth', 'Domain Admins'), fail: 'You removed Administrator or Kiwi from Domain Admins!' },
      ],
      targets: ['svc-backup2', 'g:domain admins'], verify: ['g:domain admins'],
      chips: ['svc-backup2', 'Domain Admins'],
    },
    // ---------------- Chapter 8: Systems Administrator ----------------
    {
      id: 't22', ch: 8, num: 1022, npc: 'kiwi', title: 'Longer passwords for everyone',
      from: 'Kiwi Byteworth (kbyteworth), IT Lead',
      body: 'After that password spray, the auditor says 8 characters is too short. Make domain passwords at least 12 characters. Keep accounts locking after 10 or fewer wrong tries, and keep complexity on.',
      need: ['Open Group Policy Management.', 'Edit the Default Domain Policy (it\'s linked to mochi.local itself).', 'Computer Configuration > Policies > Windows Settings > Security Settings > Account Policies > Password Policy: set Minimum password length to 12 or more.', 'Leave Account lockout threshold between 1 and 10, and complexity Enabled.'],
      intro: ['Hoo. {name}, you\'re a sysadmin now. That means Group Policy!', 'After that password spray, the auditor says 8-character passwords are too short.', 'Please make every domain password at least 12 characters long.', 'Password rules live in the Default Domain Policy. Careful: if you put them in a GPO linked to an OU, they do nothing!'],
      waiting: ['Default Domain Policy, Password Policy, Minimum password length. Hoo.'],
      thanks: ['12 characters! Hoo hoo. Passphrases like "Fluffy-Croissant-2026" are easy to remember and hard to guess.', 'The new rule kicks in the next time each person changes their password.'],
      lesson: {
        title: 'Group Policy: domain password rules',
        why: ['Group Policy sets rules for many computers and accounts at once. A GPO (Group Policy Object) holds the settings, and a link attaches it to the domain or an OU.',
          'Password and lockout rules for domain accounts are special: they only work from a GPO linked to the domain itself, which is usually the Default Domain Policy.',
          'Longer is stronger. Each extra character makes a password much harder to guess.'],
        words: [['GPO', 'Group Policy Object: a bundle of settings.'], ['Link', 'Attaches a GPO to the domain or an OU, so it applies there.'], ['Default Domain Policy', 'The GPO linked to the whole domain. It holds the password rules.']],
        guiLabel: 'Group Policy Management', guiApp: 'gpmc',
        gui: ['Open Group Policy Management. Expand Forest: mochi.local > Domains > mochi.local.', 'Right-click Default Domain Policy, Edit...', 'In the editor go to Computer Configuration > Policies > Windows Settings > Security Settings > Account Policies > Password Policy.', 'Double-click Minimum password length, type 12, OK.', 'Back in Group Policy Management, click the Default Domain Policy and look at the Settings tab to check.'],
        ps: ['Set-ADDefaultDomainPasswordPolicy -Identity mochi.local -MinPasswordLength 12'],
        check: ['Get-ADDefaultDomainPasswordPolicy'],
      },
      setup() { },
      after(w) { const x = SEC.gpo(w, SEC.DDP_ID); x.settings.MinimumPasswordLength = 12; x.ver++; },
      checks: [
        { label: 'Domain passwords need 12+ characters', test: w => SEC.minPwLen(w) >= 12, fail: w => `Domain passwords still only need ${SEC.minPwLen(w)} characters. Password rules only work from a GPO linked to the domain, like the Default Domain Policy.` },
        { label: 'Accounts still lock after 1 to 10 wrong tries', test: w => { const n = SEC.lockoutThreshold(w); return n >= 1 && n <= 10; }, fail: 'Account lockout threshold must be between 1 and 10. (0 means attackers can guess forever!)' },
        { label: 'Complexity is still on', test: w => SEC.domainPolicy(w).PasswordComplexity !== false, fail: '"Password must meet complexity requirements" got turned off.' },
      ],
      notes: [{ test: w => w.gpo.gpos.some(x => x.id !== SEC.DDP_ID && x.settings.MinimumPasswordLength !== undefined), msg: 'One of your other GPOs has a password setting. Linked to an OU, it doesn\'t change domain passwords, so it does nothing.' }],
      targets: ['gpo:' + SEC.DDP_ID], verify: ['gpo:view'],
    },
    {
      id: 't23', ch: 8, num: 1023, npc: 'marsha', title: 'No more mystery USB sticks',
      from: 'Marsha Mallow (mmallow), CEO',
      body: 'After that USB stick in the break room, I want USB storage blocked on all our work computers, desktops and laptops. Not on the server, please: Kiwi uses it for backups.',
      need: ['In Group Policy Management, create a new GPO with a clear name, like "Block USB storage".', 'Edit it: Computer Configuration > Policies > Administrative Templates > System > Removable Storage Access > "All Removable Storage classes: Deny all access" = Enabled.', 'Link it to the Workstations OU (Mochi Co > Workstations): Desktops and Laptops are inside it.', 'Don\'t link it to the whole domain: DC01 would get it too.'],
      intro: ['Hello, dear! Congratulations on the promotion. Sysadmin! My, my.', 'Kiwi told me about the USB stick labeled "SALARIES" in the break room. Brr!', 'I\'d like USB sticks blocked on all our work computers. Desktops and laptops.', 'But not the server, please. Kiwi does backups with a USB drive.'],
      waiting: ['USB blocked on desktops and laptops, but not the server, please!'],
      thanks: ['Wonderful. No more mystery USB sticks.', 'If someone really needs one, they can ask IT, and IT can make an exception group. Very tidy.'],
      lesson: {
        title: 'Make and link your own GPO',
        why: ['To change settings for a group of computers, make a new GPO, put the setting in it, and link it to the OU where those computers live.',
          'GPOs flow down: a GPO linked to Workstations also applies to the Desktops and Laptops OUs inside it. DC01 lives in Domain Controllers, so it won\'t get it.',
          'Make a new GPO instead of stuffing everything into the Default Domain Policy. Small, well-named GPOs are easy to find and undo.'],
        words: [['Administrative Templates', 'The huge list of registry-based settings in Group Policy.'], ['Inheritance', 'Settings linked higher up flow down to the OUs inside.'], ['gpupdate', 'Makes a computer apply Group Policy now instead of waiting about 90 minutes.']],
        guiLabel: 'Group Policy Management', guiApp: 'gpmc',
        gui: ['Open Group Policy Management. Right-click the Workstations OU (under Mochi Co), choose "Create a GPO in this domain, and Link it here...".', 'Name it "Block USB storage". OK.', 'Right-click the new GPO link, Edit...', 'Go to Computer Configuration > Policies > Administrative Templates > System > Removable Storage Access.', 'Double-click "All Removable Storage classes: Deny all access", choose Enabled, OK.'],
        ps: ["New-GPO -Name 'Block USB storage'", "Set-GPRegistryValue -Name 'Block USB storage' -Key 'HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices' -ValueName Deny_All -Type DWord -Value 1",
          "New-GPLink -Name 'Block USB storage' -Target 'OU=Workstations,OU=Mochi Co,DC=mochi,DC=local'"],
        check: ["Get-GPInheritance -Target 'OU=Laptops,OU=Workstations,OU=Mochi Co,DC=mochi,DC=local'", "Get-GPOReport -Name 'Block USB storage' -ReportType Html"],
      },
      setup() { },
      after(w) { const x = SEC.gpoCreate(w, 'Block USB storage', 'story'); SEC.gpSet(w, x, 'DenyAllRemovable', { state: 'Enabled' }, 'story'); SEC.link(w, x, OU.ws, 'story'); },
      checks: [
        { label: 'Desktops block USB storage', test: w => effVal(w, OU.desktops, 'DenyAllRemovable') === 'Enabled', fail: 'Computers in Desktops don\'t get "Deny all access" yet. Is your GPO linked to Workstations (or Desktops)?' },
        { label: 'Laptops block USB storage', test: w => effVal(w, OU.laptops, 'DenyAllRemovable') === 'Enabled', fail: 'Computers in Laptops don\'t get "Deny all access" yet.' },
        { label: 'DC01 doesn\'t get it', test: w => effVal(w, OU.dcs, 'DenyAllRemovable') !== 'Enabled', fail: 'DC01 blocks USB now too! Link the GPO to Workstations, not the whole domain.' },
        { label: 'The Default Domain Policy wasn\'t changed', test: w => !('DenyAllRemovable' in SEC.gpo(w, SEC.DDP_ID).settings), fail: 'You put the USB setting in the Default Domain Policy. Make your own GPO instead.' },
      ],
      targets: ['gpo:*'], verify: ['gpo:view'],
      chips: ['Block USB storage', 'OU=Workstations,OU=Mochi Co,DC=mochi,DC=local'],
    },
    {
      id: 't24', ch: 8, num: 1024, npc: 'noodle', title: 'Laptop Settings stopped working',
      from: 'Noodle Dashwood (ndashwood), Delivery',
      body: 'Kiwi says laptops should lock by themselves after 15 minutes. Mine (LAPTOP-06) never does, and when I plug in my phone, AutoPlay pops up again. Did my laptop forget its settings?',
      need: ['In Group Policy Management, find out why laptops don\'t get "Laptop Settings" any more (look at its link on the Laptops OU) and fix it.', 'Edit "Laptop Settings": Security Settings > Local Policies > Security Options > "Interactive logon: Machine inactivity limit" = 900 seconds or less (not 0).'],
      intro: ['Woof, hi! Quick laptop question.', 'Kiwi says our laptops lock themselves after 15 minutes. Mine never does!', 'And when I plug in my phone, the AutoPlay box pops up. Kiwi said that was turned off for laptops.', 'Did my laptop forget its settings? It\'s LAPTOP-06.'],
      waiting: ['Still no auto-lock on LAPTOP-06. *tail wag of patience*'],
      thanks: ['It locked itself while I was getting a snack! Good laptop.', 'And no more AutoPlay pop-up. Woof!'],
      lesson: {
        title: 'Why isn\'t my GPO applying?',
        why: ['When a GPO "stops working", check the link first. A link can be turned off (Link Enabled: No): the GPO still exists, but it applies nowhere.',
          'Someone turned off the "Laptop Settings" link while testing and forgot to turn it back on, so laptops lost AutoPlay blocking and never got a screen lock.',
          'The machine inactivity limit locks the screen after that many seconds with nobody touching anything.'],
        words: [['Link Enabled', 'On or off for each link. Off means the GPO doesn\'t apply there.'], ['Group Policy Results', 'A report of what really applies to one computer. Great for "why isn\'t it working?"'], ['Machine inactivity limit', 'Seconds of no input before Windows locks the screen. 900 = 15 minutes.']],
        guiLabel: 'Group Policy Management', guiApp: 'gpmc',
        gui: ['Open Group Policy Management. Expand Mochi Co > Workstations > Laptops.', 'Right-click the "Laptop Settings" link and click Link Enabled so it gets a check mark.', 'Right-click it again, Edit...', 'Go to Computer Configuration > Policies > Windows Settings > Security Settings > Local Policies > Security Options.', 'Double-click "Interactive logon: Machine inactivity limit", tick Define, type 900, OK.'],
        ps: ["Set-GPLink -Name 'Laptop Settings' -Target 'OU=Laptops,OU=Workstations,OU=Mochi Co,DC=mochi,DC=local' -LinkEnabled Yes", "Set-GPRegistryValue -Name 'Laptop Settings' -Key 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' -ValueName InactivityTimeoutSecs -Type DWord -Value 900"],
        check: ["Get-GPInheritance -Target 'OU=Laptops,OU=Workstations,OU=Mochi Co,DC=mochi,DC=local'", "Get-GPOReport -Name 'Laptop Settings' -ReportType Html"],
      },
      findings: [{ q: 'Why did laptops stop getting "Laptop Settings"?', opts: ['Its link on the Laptops OU was turned off', 'The laptops were moved to the wrong OU', 'The GPO was deleted'], a: 0, why: 'The link said Link Enabled: No.' }],
      setup(w) { const x = laptopGpo(w); const l = x && SEC.linksAt(w, OU.laptops).find(l => l.gpo === x.id); if (l) l.enabled = false; },
      after(w) { const x = laptopGpo(w); if (!x) return; const l = SEC.linksAt(w, OU.laptops).find(l => l.gpo === x.id); if (l) l.enabled = true; x.settings.InactivityLimit = 900; x.ver++; },
      checks: [
        { label: 'Laptops get "Laptop Settings" again', test: w => { const e = SEC.effective(w, OU.laptops).NoAutorun; return !!e && e.gpo === 'Laptop Settings'; }, fail: '"Laptop Settings" still doesn\'t apply to the Laptops OU. Look at its link.' },
        { label: 'Laptops lock after 15 minutes or less', test: w => { const v = Number(effVal(w, OU.laptops, 'InactivityLimit')); return v > 0 && v <= 900; }, fail: 'Laptops don\'t get a machine inactivity limit between 1 and 900 seconds yet.' },
      ],
      targets: ['gpo:*'], verify: ['gpo:view'],
      chips: ['Laptop Settings', '900'],
    },
    // ---------------- Chapter 9: Incident Responder ----------------
    {
      id: 't25', ch: 9, num: 1025, npc: 'phone', kind: 'call', title: '"My recipes are CRUMBLED!"',
      from: 'Hazel Nutmeg (hnutmeg), Front Counter (phone)',
      body: 'Hazel is calling in a panic: the Recipes folder is full of .crumbled files and there\'s a note asking for bitcoin.',
      need: ['Answer the IT phone.', 'Give Hazel the right first steps for ransomware.'],
      intro: ['*RING RING RING RING*'],
      thanks: ['Hoo... you stayed calm. That\'s the most important part of incident response.', 'Hazel\'s PC is off the network, the evidence is safe, and nobody paid anything. Now let\'s contain it properly.'],
      thanksWho: 'Kiwi',
      steps: [
        { who: 'Hazel', text: 'IT?! It\'s Hazel at the front counter! I opened a cookie order form and now the Recipes folder is full of files ending in .crumbled and there\'s a note asking for BITCOIN!',
          opts: [{ label: 'Pull out the network cable (and turn off Wi-Fi), but leave the PC on', ok: true, reply: 'Okay... cable is out! The screen is still on.' },
            { label: 'Turn the PC off right now', why: 'Unplugging the network stops it spreading. Turning it off can wipe clues in memory that responders need. Disconnect first, leave it on.' },
            { label: 'Pay the ransom so we get the recipes back', why: 'Paying funds criminals and often doesn\'t even work. And we have backups!' }] },
        { who: 'Hazel', text: 'Should I delete the ransom note and those weird files?',
          opts: [{ label: 'No. Don\'t touch anything else. IT will handle it', ok: true, reply: 'Paws off. Got it. *nervous hedgehog noises*' },
            { label: 'Yes, clean it all up', why: 'Those files are evidence. You (the responder) will clean up after looking at what happened.' }] },
        { who: 'Hazel', text: 'Should I warn everyone at the counter?',
          opts: [{ label: 'Yes, tell them not to open any attachments until IT says it\'s safe. IT will email everyone', ok: true, reply: 'On it! Thank you, thank you!' },
            { label: 'Email the whole company from your PC', why: 'Hazel\'s PC is infected and should stay off the network. Let IT send the warning.' }] },
      ],
      lesson: {
        title: 'Ransomware: the first five minutes',
        why: ['Ransomware scrambles files and demands money. The first minutes matter most.',
          'Disconnect the infected computer from the network so it can\'t reach more files, but leave it on: memory holds clues.',
          'Don\'t pay, don\'t delete evidence, and tell people not to open attachments while you contain it.'],
        words: [['Ransomware', 'Malware that locks your files and asks for money.'], ['Containment', 'Stopping an attack from spreading.'], ['Incident response', 'The steps to handle an attack: prepare, detect, contain, get rid of it, recover, learn.']],
        guiLabel: 'the phone', guiApp: null,
        gui: ['Answer the IT phone next to your desk.', 'Pick the safest first steps for Hazel.'], ps: [], check: ['Finish the call.'],
      },
      setup(w) { SEC.SC.ransomOn(w); }, after(w) { SEC.SC.ransomOn(w); }, checks: [],
    },
    {
      id: 't26', ch: 9, num: 1026, npc: 'saffron', title: 'Contain Crumble',
      from: 'Saffron Whiskerton, SOC Lead',
      body: 'Ransomware on FRONT-PC-01. Contain it before it spreads: isolate the device, cut off its command-and-control server, remove the email that started it, and reset the account it ran as.',
      need: ['In Mochi Security Center > Devices, isolate FRONT-PC-01.', 'Read the Crumble alerts. Find the command-and-control (C2) address and block it OUTBOUND in Windows Defender Firewall on DC01.', 'Remove the "Big cookie order!" email from Hazel\'s mailbox and block the sender\'s domain.', 'Reset Hazel\'s password (hnutmeg) with "must change at next logon": the malware may have stolen it.', 'Resolve the 3 Crumble alerts.'],
      intro: ['{name}. All hands. We have ransomware.', 'Hazel opened an email attachment on FRONT-PC-01, and it scrambled the Recipes share on DC01.', 'You\'re our incident responder now. Contain it: cut the PC off, cut off its boss server, clean up the email, reset Hazel\'s password.', 'The Security Center alerts tell the whole story. Go!'],
      waiting: ['Isolate the device, block the C2 outbound, clean the email, reset Hazel. Go go go.'],
      thanks: ['Contained. Nothing else is talking to that C2 server, and FRONT-PC-01 is in a little digital bubble.', 'Now for the fun part: getting the recipes back. Kiwi has the backups.'],
      lesson: {
        title: 'Containing an attack',
        why: ['Containment stops the attack from spreading while you work. Isolating a device cuts it off from everything except the security tools.',
          'Malware "phones home" to a command-and-control (C2) server for orders. Blocking that address outbound means it gets no more orders.',
          'Then remove the email that started it (so nobody else opens it), block the sender, and reset the password of the account it ran as.'],
        words: [['Isolate', 'Cut a device off the network, except for the security portal.'], ['C2 server', 'Command and control: the attacker\'s server that malware talks to.'], ['Double extension', 'Cookie_Order_Form.pdf.exe looks like a PDF but is a program (.exe).']],
        guiLabel: 'Mochi Security Center and Windows Defender Firewall', guiApp: 'portal',
        gui: ['Mochi Security Center > Incidents & alerts: open the Crumble alerts and read the story.', 'Devices > FRONT-PC-01 > Isolate device.', 'Windows Defender Firewall > Outbound Rules > New Rule... > Custom > Scope: remote address 192.0.2.150 > Block.', 'Explorer: find "Big cookie order!", Delete it. Tenant Allow/Block list: block sweet-cookie-wholesale.example.', 'AD Users and Computers: reset Hazel Nutmeg\'s password, must change at next logon.', 'Back in the alerts, set each Crumble alert to Resolved.'],
        ps: ["New-NetFirewallRule -DisplayName 'Block Crumble C2' -Direction Outbound -RemoteAddress 192.0.2.150 -Action Block",
          "Set-ADAccountPassword hnutmeg -Reset -NewPassword (ConvertTo-SecureString 'Hazelnut#Latte26' -AsPlainText -Force)", 'Set-ADUser hnutmeg -ChangePasswordAtLogon $true'],
        check: ['Press Check my work.'],
      },
      findings: [
        { q: 'How did Crumble get in?', opts: ['Hazel opened Cookie_Order_Form.pdf.exe from an email', 'Someone guessed the RDP password', 'A USB stick'], a: 0, why: 'The alert story starts with the email and its attachment.' },
        { q: 'Which address is Crumble\'s C2 server?', opts: ['192.0.2.150', '203.0.113.66', '10.0.0.22'], a: 0, why: 'FRONT-PC-01 connected to 192.0.2.150:443 right after the file opened.' },
        { q: 'What gave the attachment away?', opts: ['Its double extension .pdf.exe: a program pretending to be a PDF', 'It was too big', 'It was a Word file'], a: 0, why: '.pdf.exe ends in .exe, so it\'s a program.' },
      ],
      setup(w) { SEC.SC.ransomOn(w); },
      after(w) {
        SEC.SC.ransomOn(w);
        const d = SEC.device(w, 'FRONT-PC-01'); d.isolated = true;
        for (const a of w.portal.alerts) if (a.camp === 'crumble') a.status = 'Resolved';
        if (!SEC.fwBlocks(w, SEC.BAD.c2, 'out')) SEC.fwAdd(w, { name: 'Block Crumble C2 192.0.2.150', dir: 'out', action: 'Block', remoteAddr: SEC.BAD.c2, protocol: 'Any' }, 'story');
        for (const m of SEC.campaign(w, 'c-ransom')) { m.deleted = true; m.folder = 'Deleted Items'; }
        if (!SEC.isBlocked(w, 'sweet-cookie-wholesale.example')) w.portal.block.push({ value: 'sweet-cookie-wholesale.example', kind: 'domain', action: 'Block', added: Date.now(), by: 'Administrator', expires: 'Never', notes: 'Crumble ransomware email' });
        setPwd(w, 'hnutmeg', 'Hazelnut#Latte26');
      },
      checks: [
        { label: 'FRONT-PC-01 is isolated', test: w => SEC.device(w, 'FRONT-PC-01').isolated, fail: 'FRONT-PC-01 isn\'t isolated yet (Security Center > Devices).' },
        { label: 'The C2 server is blocked outbound', test: w => SEC.fwBlocks(w, SEC.BAD.c2, 'out'), fail: 'DC01 can still talk to the C2 server. Make an OUTBOUND block rule for its address.' },
        { label: 'The cookie email is gone', test: w => SEC.campaign(w, 'c-ransom').every(m => m.deleted), fail: '"Big cookie order! Form attached" is still in Hazel\'s mailbox.' },
        { label: 'The sender\'s domain is blocked', test: w => SEC.isBlocked(w, 'orders@sweet-cookie-wholesale.example'), fail: 'Block sweet-cookie-wholesale.example in the Tenant Allow/Block list.' },
        { label: 'Hazel has a new password', test: (w, c) => freshPwd(w, 'hnutmeg', c), fail: 'Reset Hazel\'s password (hnutmeg).' },
        { label: 'Hazel must change it at next logon', test: w => U(w, 'hnutmeg').mustChange, fail: 'Turn on "must change password at next logon" for Hazel (after the reset).' },
        { label: 'The Crumble alerts are resolved', test: w => w.portal.alerts.filter(a => a.camp === 'crumble').every(a => a.status === 'Resolved'), fail: 'Set the 3 Crumble alerts to Resolved when you\'re done.' },
      ],
      targets: ['dev:FRONT-PC-01', 'fw:*', 'mail:*', 'block:*', 'hnutmeg', 'alert:*'], verify: ['dev:FRONT-PC-01'],
      quickFn: w => { SEC.read(w, 'dev:FRONT-PC-01', 'check'); const d = SEC.device(w, 'FRONT-PC-01'); return [`FRONT-PC-01: ${d.isolated ? 'Isolated' : 'NOT isolated'}`, `Outbound to 192.0.2.150 blocked: ${SEC.fwBlocks(w, SEC.BAD.c2, 'out') ? 'Yes' : 'No'}`,
        `"Big cookie order!" in mailboxes: ${SEC.campaign(w, 'c-ransom').filter(m => !m.deleted).length}`, `sweet-cookie-wholesale.example blocked: ${SEC.isBlocked(w, 'sweet-cookie-wholesale.example') ? 'Yes' : 'No'}`,
        `hnutmeg must change password: ${U(w, 'hnutmeg').mustChange ? 'Yes' : 'No'}`, 'Crumble alerts:', ...w.portal.alerts.filter(a => a.camp === 'crumble').map(a => `   ${a.title}: ${a.status}`)]; },
      chips: ['FRONT-PC-01', '192.0.2.150', 'sweet-cookie-wholesale.example', 'hnutmeg'],
    },
    {
      id: 't27', ch: 9, num: 1027, npc: 'kiwi', title: 'Bring back the recipes',
      from: 'Kiwi Byteworth (kbyteworth), IT Lead',
      body: 'Crumble is contained. Now get the recipes back! DC01 takes a snapshot of the shares every night (Previous Versions). Restore D:\\Shares\\Recipes from before the attack, and clean up what Crumble left behind.',
      need: ['Open File Explorer on DC01 and go to D:\\Shares\\Recipes.', 'Right-click the Recipes folder > Properties > Previous Versions. Restore a version from before the attack (last night).', 'Delete the leftover *.crumbled files and README_RESTORE_FILES.txt.', 'Leave the other shares alone.'],
      intro: ['Hoo... the Secret Mochi Recipe. Crumbled. I need a minute.', '...Okay! Good news: DC01 takes a snapshot of every share at 10 PM each night.', 'Restore the Recipes share from last night\'s snapshot with Previous Versions, then clean up the .crumbled leftovers and the ransom note.', 'Go save the mochi!'],
      waiting: ['File Explorer > D:\\Shares\\Recipes > Properties > Previous Versions. Hoo.'],
      thanks: ['THE SECRET MOCHI RECIPE IS BACK! Hoo hoo hoo!', 'Backups turned a disaster into a long afternoon. That\'s why we test them.'],
      lesson: {
        title: 'Recovering from backups',
        why: ['The best defense against ransomware is a good backup you can restore. Here, DC01 keeps nightly snapshots of each share ("Previous Versions", made by Volume Shadow Copy).',
          'Restore from a snapshot taken BEFORE the attack. Restoring brings back the original files, but the scrambled .crumbled copies have different names, so delete those yourself.'],
        words: [['Snapshot', 'A saved copy of a folder at one moment in time.'], ['Previous Versions', 'The Windows tab that lists snapshots of a folder and restores them.'], ['Recovery', 'Getting back to normal after an incident.']],
        guiLabel: 'File Explorer', guiApp: 'explorer',
        gui: ['Open File Explorer. Go to This PC > Data (D:) > Shares.', 'Right-click Recipes > Properties > Previous Versions tab.', 'Pick last night\'s version (before the attack) and click Restore, then Restore again.', 'Open Recipes. Select every file ending in .crumbled and README_RESTORE_FILES.txt, press Delete.'],
        ps: ["Get-ChildItem D:\\Shares\\Recipes -Filter *.crumbled | Remove-Item", 'Remove-Item D:\\Shares\\Recipes\\README_RESTORE_FILES.txt'],
        check: ['Get-ChildItem D:\\Shares\\Recipes'],
        note: 'There\'s no PowerShell here for restoring Previous Versions: use File Explorer for that part.',
      },
      findings: [{ q: 'What made it possible to recover without paying?', opts: ['Nightly snapshots (backups) of the share', 'The ransom note', 'Turning the server off and on'], a: 0, why: 'Backups! Test them before you need them.' }],
      setup(w) { SEC.SC.ransomOn(w); },
      after(w) { SEC.SC.ransomOff(w); },
      checks: [
        { label: 'Every recipe is back', test: w => { const F = w.files['D:\\Shares\\Recipes']; return F.snaps[0].files.every(s => F.files.some(f => f.name === s.name)); }, fail: w => { const F = w.files['D:\\Shares\\Recipes']; const miss = F.snaps[0].files.filter(s => !F.files.some(f => f.name === s.name)); return `Still missing: ${miss.slice(0, 3).map(f => f.name).join(', ')}${miss.length > 3 ? '...' : ''}. Restore from Previous Versions.`; } },
        { label: 'No .crumbled files are left', test: w => !w.files['D:\\Shares\\Recipes'].files.some(f => /\.crumbled$/i.test(f.name)), fail: 'Some .crumbled files are still in the Recipes share. Delete them.' },
        { label: 'The ransom note is gone', test: w => !w.files['D:\\Shares\\Recipes'].files.some(f => f.note), fail: 'README_RESTORE_FILES.txt is still there.' },
      ],
      targets: ['file:D:\\Shares\\Recipes'], verify: ['file:D:\\Shares\\Recipes'],
      chips: ['D:\\Shares\\Recipes'],
    },
    // ---------------- Chapter 10: Threat Hunter (Kali Linux) ----------------
    {
      id: 't28', ch: 10, num: 1028, npc: 'kiwi', term: true, title: 'Hello, Kali Linux!',
      from: 'Kiwi Byteworth (kbyteworth), IT Lead',
      body: 'I set up a Kali Linux virtual machine on DC01 for you! It\'s on the desktop. Get to know it: read welcome.txt, find its IP address, check it can reach DC01, and make a folder for your cases.',
      need: ['Open Kali Linux from DC01\'s desktop.', 'Read welcome.txt and scope.txt.', 'Find the VM\'s IP address.', 'Ping DC01 (10.0.0.10) and get replies.', 'Make a folder called cases in your home folder.', 'Bonus: find the snack Kiwi hid.'],
      intro: ['Hoo hoo! {name}, you beat ransomware. You\'re ready for the big kid tools.', 'I made you a Kali Linux virtual machine: a whole Linux computer running INSIDE DC01!', 'Security teams use Kali to check networks, files and traffic. You type commands into a terminal, a bit like PowerShell, but Linux.', 'Open it from DC01\'s desktop and read welcome.txt. Oh, and I hid a snack in there somewhere. Hoo!'],
      waiting: ['Kali Linux is on DC01\'s desktop. Type ls and press Enter to look around!'],
      thanks: ['Look at you, typing like a hacker in a movie! A good one, though.', 'And you found my matcha mochi. I was saving that. Hoo.'],
      lesson: {
        title: 'Your first Linux terminal',
        why: ['Linux runs most web servers, routers, phones and smart gadgets, and most security tools run on it. So security people learn the Linux terminal early.',
          'You type a command, press Enter, and it prints an answer. ls lists files, cd moves between folders, cat prints a file. Files whose names start with a dot are hidden from a plain ls.',
          'Before you scan anything, you need permission. scope.txt says what Mochi Co. allows: only our own office network, 10.0.0.0/24.'],
        words: [['Kali Linux', 'A free Linux made for security work, packed with tools for checking networks and computers.'], ['Virtual machine (VM)', 'A computer that runs as a program inside another computer. Hyper-V runs this one on DC01.'],
          ['Terminal and shell', 'The terminal is the window you type in. The shell is the program that reads your commands (Kali uses zsh).'], ['Home folder (~)', 'Your own folder, /home/kali. The ~ sign is short for it.']],
        guiLabel: 'Kali Linux terminal', guiApp: 'kali', term: true,
        gui: ['Open Kali Linux from DC01\'s desktop.', 'See what\'s here: `ls`', 'Read Kiwi\'s note: `cat welcome.txt`, then the rules: `cat scope.txt`', 'Find this VM\'s address: `ip a` (look for inet next to eth0)', 'Check that you can reach DC01: `ping -c 4 10.0.0.10`', 'Make your cases folder: `mkdir cases`', 'Look again to see it: `ls`', 'Bonus: show hidden files with `ls -a`, then `cat` the snack file.'],
        ps: [],
        check: ['Run `ls` again: you should see cases.'],
        note: 'Press Tab to finish a file name for you, and the Up arrow to bring back your last command. Pros use both all day!',
      },
      findings: [
        { q: 'What is the Kali VM\'s IP address?', opts: ['10.0.0.50', '10.0.0.10', '127.0.0.1'], a: 0, why: 'ip a shows inet 10.0.0.50/24 on eth0. 127.0.0.1 is "localhost" (the VM talking to itself) and 10.0.0.10 is DC01.' },
        { q: 'What snack did Kiwi hide in the hidden file?', opts: ['A strawberry daifuku', 'A matcha mochi', 'A cinnamon roll'], a: 1, why: 'ls -a shows .kiwi-snack, and it holds one (1) matcha mochi.' },
      ],
      setup(w) { KALI.SC.vmOn(w); }, after(w) { KALI.SC.vmOff(w); },
      checks: [
        { label: 'DC01 answered your ping', test: (w, c) => klog(w, c, 'kali:ping:10.0.0.10', 'ok'), fail: 'Ping DC01 from Kali and wait for replies: ping -c 4 10.0.0.10' },
        { label: 'You made a cases folder', test: w => !!(kfile(w, KH + '/cases') && kfile(w, KH + '/cases').d), fail: 'Make a folder called cases in your home folder: mkdir cases' },
      ],
      targets: ['kali:*'], verify: ['kali:file:' + KH],
      quickFn: w => { kread(w, ['kali:file:' + KH]); return ['Kali VM (10.0.0.50), your home folder:', '   ' + KALI.kids(w, KH).map(KALI.baseOf).filter(n => !n.startsWith('.')).join('  '), `cases folder: ${kfile(w, KH + '/cases') ? 'yes' : 'not yet'}`]; },
      chips: ['10.0.0.10', 'welcome.txt', 'scope.txt'],
    },
    {
      id: 't29', ch: 10, num: 1029, npc: 'sprout', term: true, title: 'Two downloads, one is a fake',
      from: 'Sprout Nibbles (snibbles), Office',
      body: 'I need MenuMaker for the spring menu! I found it on two websites, and one of them is FREE. Kiwi copied both downloads to the Kali VM (~/Downloads/sprout). Which one is real?',
      need: ['On Kali, go to ~/Downloads/sprout and read Sprout\'s note.', 'The official site publishes a SHA-256 checksum. Check both installers against it.', 'Delete the fake installer. Keep the real one!', 'Block the fake site\'s domain in Mochi Security Center (Tenant Allow/Block list) so nobody else gets mail or links from it.'],
      intro: ['Hiii {name}! I learned my lesson about free fonts. Mostly.', 'Now I need MenuMaker for the spring menu. I found it on the official site, menumaker.example...', '...and ALSO on menumaker-free.example, where it\'s FREE! It\'s the same program, right?', 'Kiwi said not to run either one until you check them on your Linux thing. They\'re in ~/Downloads/sprout.'],
      waiting: ['Which MenuMaker is the real one? They\'re in ~/Downloads/sprout on Kali.'],
      thanks: ['The real one installed perfectly. No pop-ups, no cruises!', 'So a hash is like a fingerprint for a file? That\'s so cool. And a little scary.'],
      lesson: {
        title: 'Hashes: fingerprints for files',
        why: ['A hash is a short fingerprint made from every byte of a file. Change one byte and the SHA-256 hash comes out completely different.',
          'Good software sites publish the hash of their real download. If your file\'s hash matches, it\'s exactly the file they made. If not, someone changed it, like a "free" copy with adware bundled in.',
          'sha256sum prints a file\'s hash. sha256sum -c checks files against a list of hashes and says OK or FAILED.'],
        words: [['Hash', 'A fingerprint of a file\'s contents. Same file, same hash. Different file, totally different hash.'], ['SHA-256', 'A strong kind of hash: 64 characters of 0-9 and a-f.'], ['Checksum file', 'A list of hashes a website publishes so you can check your download.'], ['Repack', 'Someone else\'s re-packaged copy of a program, often with extras you didn\'t ask for.']],
        guiLabel: 'Kali Linux and Mochi Security Center', guiApp: 'kali', term: true,
        gui: ['Go to the folder: `cd ~/Downloads/sprout`, then `ls`', 'Read Sprout\'s note: `cat README-from-Sprout.txt`', 'Fingerprint both installers: `sha256sum *.exe`', 'Compare them with the official hash: `cat menumaker-official-sha256.txt`. Or let Linux compare for you: `sha256sum -c menumaker-official-sha256.txt`', 'Delete the one that doesn\'t match: `rm` and its name. (Press Tab to finish the name.)', 'In Mochi Security Center > Tenant Allow/Block Lists, block the domain menumaker-free.example.'],
        ps: [],
        check: ['Run `ls` in ~/Downloads/sprout again: only the real installer (and the text files) should be left.'],
        note: 'rm has no Recycle Bin. Double-check the name before you press Enter!',
      },
      findings: [{ q: 'Which installer matches the official SHA-256 hash?', opts: ['MenuMaker-Setup-FREE.exe', 'MenuMaker-Setup.exe', 'Both of them'], a: 1, why: 'sha256sum -c says MenuMaker-Setup.exe: OK. The FREE one has a different hash, so somebody changed it.' }],
      setup(w) { KALI.SC.sproutOn(w); }, after(w) { KALI.SC.sproutOff(w); },
      checks: [
        { label: 'The fake installer is deleted', test: w => !kfile(w, SPR + '/MenuMaker-Setup-FREE.exe'), fail: 'MenuMaker-Setup-FREE.exe is still in ~/Downloads/sprout. Its hash doesn\'t match, so delete it.' },
        { label: 'The real installer is still there', test: w => !!kfile(w, SPR + '/MenuMaker-Setup.exe'), fail: 'MenuMaker-Setup.exe is gone, and that was the real one! (Use a checkpoint or reset the server to get it back.)' },
        { label: 'menumaker-free.example is blocked', test: w => SEC.isBlocked(w, 'menumaker-free.example'), fail: 'Block the domain menumaker-free.example in the Tenant Allow/Block list (Mochi Security Center).' },
      ],
      targets: ['kali:*', 'block:*'], verify: ['kali:file:' + SPR],
      quickFn: w => { kread(w, ['kali:file:' + SPR]); return ['~/Downloads/sprout on Kali:', ...KALI.kids(w, SPR).map(p => '   ' + KALI.baseOf(p)), `menumaker-free.example blocked: ${SEC.isBlocked(w, 'menumaker-free.example') ? 'Yes' : 'No'}`]; },
      chips: ['~/Downloads/sprout', 'menumaker-free.example'],
    },
    {
      id: 't30', ch: 10, num: 1030, npc: 'biscuit', term: true, title: 'A stranger on the network',
      from: 'Biscuit Honeypaw (bhoneypaw), Bakery',
      body: 'The kitchen Wi-Fi has been SO slow since Monday, like something new is hogging it. Kiwi says to check what\'s connected to our network.',
      need: ['On Kali, find every device that\'s up on the office network (10.0.0.0/24).', 'Compare them with Kiwi\'s list of approved devices, ~/inventory.csv. One device isn\'t on it.', 'Scan the stranger\'s ports, then read its web page.', 'Add the stranger to inventory.csv (a new line with its IP address) so IT can follow up.'],
      intro: ['Hi {name}! Is it just me, or is the kitchen Wi-Fi super slow this week?', 'The order screen keeps buffering. It\'s like something new is hogging the network!', 'Kiwi says your Kali machine can see everything connected to our network. Can you find out what\'s new?'],
      waiting: ['Still slow! Kiwi says: nmap -sn 10.0.0.0/24, then compare with inventory.csv.'],
      thanks: ['A CAMERA? On top of the fridge?!', 'Noodle says it was to catch whoever keeps eating the croissants. ...It was Tofu. It was always Tofu.', 'Noodle unplugged it, and the Wi-Fi is zippy again!'],
      lesson: {
        title: 'Know what\'s on your network',
        why: ['You can\'t protect what you don\'t know about. IT keeps an inventory: a list of every approved device.',
          'nmap -sn asks every address "are you there?" (a ping sweep). Compare the answers with the inventory, and anything extra is a stranger: maybe harmless, maybe not.',
          'Cheap smart gadgets (cameras, plugs, speakers) often run old software and send data to the internet. A camera streaming the break room to someone\'s cloud is a privacy problem too!'],
        words: [['Ping sweep', 'Asking every address on a network "are you there?". nmap -sn does it.'], ['Port', 'A numbered door on a device for one service. 80 is web pages (HTTP), 554 is live video (RTSP).'], ['Shadow IT', 'Gadgets and apps people add without asking IT.'], ['IoT', 'The "Internet of Things": smart cameras, plugs, fridges...']],
        guiLabel: 'Kali Linux terminal', guiApp: 'kali', term: true,
        gui: ['Sweep the network: `nmap -sn 10.0.0.0/24`', 'Read the approved list: `cat inventory.csv`', 'Find an address from the sweep that isn\'t in the list. grep helps: `grep 10.0.0.60 inventory.csv` prints the line if it\'s approved, and nothing if it isn\'t.', 'Scan the stranger\'s ports. Put its address in place of ADDRESS: `nmap -sV ADDRESS`', 'It has a web page (port 80). Read it: `curl http://ADDRESS`', 'Add it to the inventory: `echo "ADDRESS,MeowCam,Camera,Owner,no" >> inventory.csv` (or edit the file with `nano inventory.csv`)', 'Check the end of the file: `tail -3 inventory.csv`'],
        ps: [],
        check: ['Run `tail -3 inventory.csv`: your new line should be at the bottom.'],
        note: '>> adds to the END of a file. A single > replaces the whole file, so be careful which one you type!',
      },
      findings: [
        { q: 'Which address isn\'t on the inventory?', opts: ['10.0.0.60', '10.0.0.77', '10.0.0.50'], a: 1, why: '10.0.0.60 is PRINTER-01 and 10.0.0.50 is your Kali VM. 10.0.0.77 isn\'t on the list.' },
        { q: 'What is it?', opts: ['A camera streaming the break room to the internet', 'A second printer', 'Someone\'s gaming laptop'], a: 0, why: 'Its web page says MeowCam Mini, pointed at the snack shelf, uploading 24/7 to cloud.meowcam.example.' },
        { q: 'Who set it up? (Its web page says.)', opts: ['Biscuit', 'Noodle', 'Marsha'], a: 1, why: 'Owner account: noodle.d@freemail.example.' },
      ],
      setup(w) { KALI.SC.camOn(w); }, after(w) { KALI.SC.camOff(w); },
      checks: [
        { label: 'You swept the whole office network', test: (w, c) => klog(w, c, 'kali:sweep'), fail: 'Find every device that\'s up: nmap -sn 10.0.0.0/24' },
        { label: 'You scanned the stranger\'s ports', test: (w, c) => klog(w, c, 'kali:scan:10.0.0.77'), fail: 'Scan the unknown device\'s ports with nmap.' },
        { label: 'The stranger is on the inventory now', test: w => { const f = kfile(w, KH + '/inventory.csv'); return !!(f && /^10\.0\.0\.77\b/m.test(f.c || '')); }, fail: 'Add a line that starts with the stranger\'s IP address to ~/inventory.csv.' },
        { label: 'The approved devices are still listed', test: w => { const f = kfile(w, KH + '/inventory.csv'); return !!(f && /^10\.0\.0\.10,DC01/m.test(f.c || '')); }, fail: 'inventory.csv lost its old lines (did you use > instead of >>?). Use a checkpoint or reset the server to get them back.' },
      ],
      targets: ['kali:*'], verify: ['kali:file:' + KH + '/inventory.csv'],
      quickFn: w => { kread(w, ['kali:file:' + KH + '/inventory.csv']); const f = kfile(w, KH + '/inventory.csv'); return ['Last lines of ~/inventory.csv on Kali:', ...((f && f.c) || '').trim().split('\n').slice(-3).map(l => '   ' + l)]; },
      chips: ['10.0.0.0/24', 'inventory.csv'],
    },
    // ---------------- Chapter 11: Security Engineer ----------------
    {
      id: 't31', ch: 11, num: 1031, npc: 'kiwi', term: true, title: 'What does DC01 show the network?',
      from: 'Kiwi Byteworth (kbyteworth), IT Lead',
      body: 'Before the insurance audit, scan DC01 from Kali and look at every open port. Anything we don\'t need gets closed in Windows Defender Firewall. Then scan again to prove it.',
      need: ['On Kali, scan DC01\'s ports and versions (nmap -sV).', 'Find the open port that shouldn\'t be there. (DC01 needs DNS, Kerberos, RPC, LDAP, SMB and the rest of Active Directory.)', 'Close it in Windows Defender Firewall on DC01: disable the rule that allows it.', 'Scan again to check it\'s gone, without breaking the ports DC01 needs.'],
      intro: ['Hoo! Look at your new title. Security Engineers build the defenses, and step one is knowing what\'s exposed.', 'The insurance auditor wants proof that DC01 only has the doors open that it needs.', 'Scan it from Kali with nmap. Most of what you see is normal Active Directory stuff. One thing is... old. Very old. I may have set it up. Years ago.', 'Close it in the firewall, then scan again to prove it\'s shut.'],
      waiting: ['nmap -sV 10.0.0.10 on Kali. Which port looks out of place?'],
      thanks: ['Port 21, closed! That FTP rule sent recipes AND passwords as plain text. Anyone on the Wi-Fi could have read them.', 'Scan, fix, then scan again to prove it: exactly how the pros do it. Hoo!'],
      lesson: {
        title: 'Scan, fix, scan again',
        why: ['Every open port is a door into a computer. A Security Engineer keeps only the doors that are needed and closes the rest. That\'s called shrinking the attack surface.',
          'A domain controller needs lots of ports for Active Directory: 53 (DNS), 88 (Kerberos), 135 (RPC), 389 and 636 (LDAP), 445 (SMB) and more. Those are normal.',
          'FTP (port 21) is ancient. It sends user names, passwords and files as plain text that anyone on the network can read. Nothing at Mochi Co. uses it any more, so close it, then scan again to prove the fix worked.'],
        words: [['Port', 'A numbered door for one service. A web server listens on 80, FTP on 21.'], ['Attack surface', 'All the ways in. Fewer open ports = a smaller attack surface.'], ['Plain text', 'Not encrypted: anyone who sees the traffic can read it.'], ['nmap -sV', 'Scan the ports and guess which program and version answers on each one.']],
        guiLabel: 'Kali Linux and Windows Defender Firewall', guiApp: 'kali', term: true,
        gui: ['On Kali, scan DC01: `nmap -sV 10.0.0.10`', 'Read the list. Which service isn\'t part of Active Directory, and isn\'t something Mochi Co. uses?', 'Open Windows Defender Firewall on DC01 > Inbound Rules. Find the rule that allows that port (look at the Local Port column).', 'Right-click it > Disable Rule. (Leave the Active Directory rules alone!)', 'Back on Kali, scan again to prove it: `nmap -sV 10.0.0.10`'],
        ps: ["Disable-NetFirewallRule -DisplayName 'Recipe FTP (TCP-In)'"],
        check: ['On Kali, `nmap -p 21 10.0.0.10` should say filtered, not open.'],
        note: 'Always re-test after a fix. "I changed the setting" isn\'t proof. "The scan shows it closed" is.',
      },
      findings: [
        { q: 'Which open port on DC01 shouldn\'t be there?', opts: ['53 (DNS)', '21 (FTP)', '389 (LDAP)'], a: 1, why: 'DNS and LDAP are part of Active Directory. FTP on port 21 was left over from an old label printer.' },
        { q: 'Why is FTP risky?', opts: ['It sends passwords and files as plain text', 'It\'s too slow', 'It fills up the disk'], a: 0, why: 'FTP has no encryption. Anyone who can see the traffic can read the password.' },
      ],
      setup(w) { KALI.SC.ftpOn(w); }, after(w) { KALI.SC.ftpOff(w); },
      checks: [
        { label: 'Port 21 (FTP) is closed', test: w => !SEC.fwAllows(w, '10.0.0.50', 21) && !SEC.fwAllows(w, '203.0.113.1', 21), fail: 'Port 21 is still open on DC01. Disable the firewall rule that allows it.' },
        { label: 'Active Directory still works', test: w => { const h = KALI.hosts(w).find(x => x.ip === '10.0.0.10'); const open = h ? h.ports.map(p => p[0]) : []; return [53, 88, 135, 389, 445, 464, 636, 3268].every(p => open.includes(p)); },
          fail: w => { const h = KALI.hosts(w).find(x => x.ip === '10.0.0.10'); const open = h ? h.ports.map(p => p[0]) : []; const gone = [53, 88, 135, 389, 445, 464, 636, 3268].filter(p => !open.includes(p)); return `You closed port${gone.length > 1 ? 's' : ''} ${gone.join(', ')}, and DC01 needs ${gone.length > 1 ? 'them' : 'it'} for Active Directory. Turn that rule back on!`; } },
        { label: 'You scanned DC01 to find it', test: (w, c) => klog(w, c, 'kali:scan:10.0.0.10'), fail: 'Scan DC01 from Kali first: nmap -sV 10.0.0.10' },
      ],
      targets: ['kali:*', 'fw:*'], verify: ['kali:scan:10.0.0.10'],
      quickFn: w => { kread(w, ['kali:scan:10.0.0.10']); return ['What Kali sees open on DC01 right now:', '   ' + kports(w, '10.0.0.10')]; },
      chips: ['10.0.0.10'],
    },
    {
      id: 't32', ch: 11, num: 1032, npc: 'phone', kind: 'call', title: '"Can you scan their website?"',
      from: 'Lulu Latte (llatte), Front Counter (phone)',
      body: 'Lulu is calling: the Sugar Supply ordering website keeps timing out, and she wants you to "hack it with your Kali thing" to find out why.',
      need: ['Answer the IT phone (the little table next to your desk).', 'Mochi Co. rule (scope.txt): only test systems we own, or have written permission to test.'],
      intro: ['*ring ring* *ring ring*'],
      thanks: ['Hoo! Perfect. Kali is a power tool, and power tools come with rules.', 'Scanning someone else\'s website without permission can be against the law, even when you mean well. You helped Lulu without breaking a single rule. That\'s the job!'],
      thanksWho: 'Kiwi',
      steps: [
        { who: 'Lulu', text: 'Hiii, it\'s Lulu at the front counter! The Sugar Supply order website keeps timing out and we\'re almost out of sprinkles! You have that hacker computer now, right? Can you scan their website and find out what\'s wrong?',
          opts: [{ label: 'Sure, a quick nmap scan of sugarsupply.example', why: 'Sugar Supply\'s website isn\'t ours, and they never gave us permission. Scanning it breaks Mochi Co.\'s rules, and it can break the law.' },
            { label: 'Explain that we only scan systems we own or have permission to test, but you can still help', ok: true, reply: 'Ohh, like how I can\'t go behind the counter at the bakery next door? Okay! So what CAN we do?' },
            { label: 'Scan it from home so it doesn\'t count', why: 'Where you scan from doesn\'t matter. Without the owner\'s permission, it\'s still not okay.' }] },
        { who: 'Lulu', text: 'So how do we find out if the problem is them or us?',
          opts: [{ label: 'Try a different website, and ask a coworker to try Sugar Supply too', ok: true, reply: 'Pip says Sugar Supply is slow on his computer too, but every other website is fine!' },
            { label: 'Restart DC01, just in case', why: 'Restarting the server signs everyone out and breaks things for the whole company. Find out where the problem is first.' }] },
        { who: 'Lulu', text: 'Okay, so it\'s their website. What now? We REALLY need sprinkles.',
          opts: [{ label: 'Call Sugar Supply\'s support line, tell them their site is timing out, and order by phone', ok: true, reply: 'Ooh, their number is right on our last invoice! Calling now. Thank you!!' },
            { label: 'Try to sign in to their admin page and fix it for them', why: 'That\'s breaking into someone else\'s system, even if you mean well. Tell the owner and let them fix it.' }] },
      ],
      lesson: {
        title: 'Permission first',
        why: ['Tools like nmap are like a locksmith\'s tools: fine on your own doors, not okay on someone else\'s.',
          'Security testers always get written permission first. It says what they may test (the scope) and what they may not. At Mochi Co. that\'s scope.txt: only 10.0.0.0/24.',
          'If someone else\'s website is broken, tell its owner. Lots of companies list a support or security contact for exactly this.'],
        words: [['Scope', 'The list of systems a tester is allowed to test.'], ['Authorization', 'Written permission from the owner.'], ['Responsible disclosure', 'Telling the owner about a problem privately, so they can fix it.']],
        guiLabel: 'the phone', guiApp: null,
        gui: ['Answer the IT phone next to your desk.', 'Help Lulu without testing anything that isn\'t ours.'], ps: [], check: ['Finish the call.'],
      },
      setup() { }, after() { }, checks: [],
    },
    {
      id: 't33', ch: 11, num: 1033, npc: 'marsha', term: true, title: 'Remote Desktop on the laptops',
      from: 'Marsha Mallow (mmallow), CEO',
      body: 'I read that attackers love laptops with "Remote Desktop" switched on. Are any of ours like that? If so, please switch it off for every laptop at once.',
      need: ['On Kali, scan every laptop (10.0.0.31-40) for Remote Desktop, port 3389.', 'Switch Remote Desktop off for all laptops with Group Policy: in the GPO Laptop Settings, set "Allow users to connect remotely by using Remote Desktop Services" to Disabled.', 'Scan the laptops again to prove it.'],
      intro: ['Hello, dear! I read the most alarming article over breakfast.', 'It said attackers LOVE laptops with "Remote Desktop" switched on. They knock on the door and try passwords all day!', 'Are any of OUR laptops like that? Kiwi says you can check them all at once with your Kali machine.', 'And if they are, please switch it off for every laptop. You do that with policies now, don\'t you? So clever.'],
      waiting: ['Are our laptops safe, dear? Kiwi says to scan port 3389.'],
      thanks: ['All closed? Splendid! I\'ll sleep much better.', 'And Kiwi says you can still help people with Quick Assist when they ask. The best of both worlds!'],
      lesson: {
        title: 'Find it with a scan, fix it with Group Policy',
        why: ['Remote Desktop (RDP, port 3389) lets someone control a computer over the network. It\'s handy on servers, but on laptops it\'s usually just an extra door, and attackers search for it all day long.',
          'One nmap scan checks every laptop. Fixing them one at a time would be slow and easy to forget, so use Group Policy: one setting in the Laptop Settings GPO reaches every laptop in the Laptops OU.',
          'Then scan again. The scan is your proof that the policy really reached the laptops.'],
        words: [['RDP', 'Remote Desktop Protocol, port 3389. Controls a computer from somewhere else.'], ['Address range', '10.0.0.31-40 means every address from .31 to .40. nmap scans them all in one go.'], ['Disabled', 'For "Allow users to connect remotely...", Disabled means nobody can Remote Desktop in.']],
        guiLabel: 'Kali Linux and Group Policy Management', guiApp: 'kali', term: true,
        gui: ['On Kali, check every laptop for RDP: `nmap -p 3389 10.0.0.31-40`', 'Note which ones say open.', 'Open Group Policy Management. Right-click the GPO Laptop Settings > Edit...', 'Computer Configuration > Policies > Administrative Templates > Windows Components > Remote Desktop Services > Remote Desktop Session Host > Connections.', 'Double-click "Allow users to connect remotely by using Remote Desktop Services". Choose Disabled, then OK.', 'Back on Kali, scan again: `nmap -p 3389 10.0.0.31-40`'],
        ps: ["Set-GPRegistryValue -Name 'Laptop Settings' -Key 'HKLM\\Software\\Policies\\Microsoft\\Windows NT\\Terminal Services' -ValueName fDenyTSConnections -Type DWord -Value 1"],
        check: ['On Kali, `nmap -p 3389 10.0.0.31-40` should show no open ports.'],
        note: 'In real life, laptops pick up new policy at their next refresh (about every 90 minutes) or after gpupdate /force. Here it happens right away.',
      },
      findings: [{ q: 'Which laptops had Remote Desktop open?', opts: ['LAPTOP-01, LAPTOP-03 and LAPTOP-05', 'LAPTOP-02, LAPTOP-04 and LAPTOP-06', 'All of them'], a: 1, why: 'The first scan showed 3389/tcp open on LAPTOP-02, LAPTOP-04 and LAPTOP-06.' }],
      setup(w) { KALI.SC.rdpOn(w); }, after(w) { KALI.SC.rdpOff(w); },
      checks: [
        { label: 'Group Policy turns Remote Desktop off for laptops', test: w => effVal(w, DN.laptops, 'AllowRDP') === 'Disabled', fail: 'Laptops still allow Remote Desktop. In the GPO Laptop Settings, set "Allow users to connect remotely by using Remote Desktop Services" to Disabled.' },
        { label: 'No laptop has port 3389 open', test: w => !KALI.hosts(w).some(h => h.kind === 'laptop' && h.ports.some(p => p[0] === 3389)), fail: 'A scan still finds port 3389 open on a laptop.' },
        { label: 'You scanned the laptops', test: (w, c) => klog(w, c, 'kali:scan:10.0.0.34'), fail: 'Scan the laptops from Kali first: nmap -p 3389 10.0.0.31-40' },
      ],
      targets: ['kali:*', 'gpo:*'], verify: ['kali:scan:10.0.0.36'],
      quickFn: w => { kread(w, ['kali:scan:10.0.0.36']); return ['What Kali sees on the laptops right now:', ...KALI.hosts(w).filter(h => h.kind === 'laptop').map(h => `   ${h.name.padEnd(10)} ${h.ports.some(p => p[0] === 3389) ? '3389 OPEN' : '3389 closed'}`)]; },
      chips: ['10.0.0.31-40', 'Laptop Settings'],
    },
    // ---------------- Chapter 12: Digital Forensics Analyst ----------------
    {
      id: 't34', ch: 12, num: 1034, npc: 'saffron', term: true, title: 'What is evidence.bin?',
      from: 'Saffron Whiskerton, SOC Lead',
      body: 'I saved the file Hazel opened in the Crumble attack. It\'s in ~/cases/crumble on Kali. Find out what it really is, check it against our threat intel, and pull out the addresses it talks to. Then block anything we haven\'t blocked yet.',
      need: ['On Kali, go to ~/cases/crumble. Don\'t run evidence.bin, and don\'t delete it!', 'Find out what kind of file it really is, and fingerprint it (SHA-256).', 'Look the hash up in ~/intel/known-bad.txt.', 'Pull the readable text out of it and look for web addresses.', 'One address is new. Look up its IP address, then block the domain in Mochi Security Center and the IP outbound in Windows Defender Firewall on DC01.'],
      intro: ['{name}, got a minute? Forensics time.', 'Before FRONT-PC-01 was wiped, I copied the file Hazel opened: Cookie_Order_Form.pdf.exe. It\'s on Kali as ~/cases/crumble/evidence.bin.', 'I want to know what it is, what our threat intel says about it, and every address it talks to.', 'Rule one of forensics: look, don\'t touch. Never run it, never change it.'],
      waiting: ['~/cases/crumble on Kali. Try file, sha256sum and strings. Look, don\'t touch!'],
      thanks: ['A backup server we didn\'t know about. If Crumble ever woke up again, it would have phoned THAT one.', 'Now it can\'t. That\'s what forensics is for: learn everything from the evidence, then close the last doors.'],
      lesson: {
        title: 'Looking inside a suspicious file',
        why: ['Forensics means studying evidence without changing it. You never run malware to see what it does (that\'s for special locked-down labs), and you never edit or delete the evidence.',
          'file tells you what something really is, whatever its name says. sha256sum fingerprints it, so you can look it up in threat intel: lists of known-bad hashes, addresses and domains shared between security teams.',
          'strings pulls readable text out of a program. Malware often has its server addresses hiding in there in plain sight. Any address you haven\'t blocked yet is an open door.'],
        words: [['Forensics', 'Studying evidence carefully to learn exactly what happened.'], ['Threat intel', 'Shared lists of known-bad hashes, IPs and domains.'], ['IOC', 'Indicator of compromise: a clue like a hash, IP or domain that points to an attack.'], ['C2 server', 'Command and control: the attacker\'s server that malware talks to.']],
        guiLabel: 'Kali Linux, Mochi Security Center and Windows Defender Firewall', guiApp: 'kali', term: true,
        gui: ['`cd ~/cases/crumble`, then read Saffron\'s note: `cat notes-from-saffron.txt`', 'What is it really? `file evidence.bin`', 'Fingerprint it: `sha256sum evidence.bin`', 'Look the hash up in the intel feed. Paste the hash in place of HASH: `grep HASH ~/intel/known-bad.txt`', 'Find the addresses inside: `strings evidence.bin | grep http`', 'One you\'ve seen before (chapter 9). Look up the new one: `dig +short DOMAIN`', 'Mochi Security Center > Tenant Allow/Block Lists: block the new domain.', 'Windows Defender Firewall > Outbound Rules > New Rule... > Custom > Scope: the new IP address as the remote address > Block the connection.'],
        ps: ["New-NetFirewallRule -DisplayName 'Block Crumble backup C2' -Direction Outbound -RemoteAddress 192.0.2.151 -Action Block"],
        check: ['Press Check my work, or look at Outbound Rules in Windows Defender Firewall.'],
        note: 'Typing a hash is no fun. Select it with the mouse and copy it, or let grep find it: sha256sum evidence.bin | cut -d " " -f 1',
      },
      findings: [
        { q: 'What is evidence.bin really?', opts: ['A PDF document', 'A Windows program (PE32+ executable)', 'A text file'], a: 1, why: 'file says PE32+ executable for MS Windows. The attachment was called .pdf.exe, and the .exe part was the truth.' },
        { q: 'What does the threat intel feed call it?', opts: ['GumdropStealer', 'Crumble ransomware loader', 'JellyRoll adware'], a: 1, why: 'Its SHA-256 hash is in known-bad.txt as "Crumble ransomware loader".' },
        { q: 'Which address hadn\'t we blocked yet?', opts: ['192.0.2.150', 'update.crumble-cdn.example', 'sweet-cookie-wholesale.example'], a: 1, why: 'strings shows two addresses. 192.0.2.150 was blocked in chapter 9. update.crumble-cdn.example is a backup we missed.' },
      ],
      setup(w) { KALI.SC.evidenceOn(w); }, after(w) { KALI.SC.evidenceOff(w); },
      checks: [
        { label: 'update.crumble-cdn.example is blocked', test: w => SEC.isBlocked(w, 'update.crumble-cdn.example'), fail: 'Block update.crumble-cdn.example in the Tenant Allow/Block list (Mochi Security Center).' },
        { label: 'Its IP address is blocked outbound', test: w => SEC.fwBlocks(w, '192.0.2.151', 'out'), fail: 'DC01 can still talk to the backup server. Look up update.crumble-cdn.example with dig, then make an OUTBOUND block rule for that IP.' },
        { label: 'The evidence is untouched', test: w => { const f = kfile(w, CR + '/evidence.bin'); return !!(f && f.bin && f.bin.h === KALI.CRUMBLE); }, fail: 'evidence.bin is gone or changed! Evidence has to stay exactly as it was. (A checkpoint or a server reset brings it back.)' },
      ],
      targets: ['kali:*', 'block:*', 'fw:*'], verify: ['fw:list:out'],
      quickFn: w => { kread(w, ['fw:list:out']); return [`update.crumble-cdn.example blocked: ${SEC.isBlocked(w, 'update.crumble-cdn.example') ? 'Yes' : 'No'}`, `Outbound to 192.0.2.151 blocked: ${SEC.fwBlocks(w, '192.0.2.151', 'out') ? 'Yes' : 'No'}`, `evidence.bin still there: ${kfile(w, CR + '/evidence.bin') ? 'Yes' : 'NO'}`]; },
      chips: ['~/cases/crumble', '~/intel/known-bad.txt', 'evidence.bin'],
    },
    {
      id: 't35', ch: 12, num: 1035, npc: 'saffron', term: true, title: 'Something is phoning home',
      from: 'Saffron Whiskerton, SOC Lead',
      body: 'I captured 5 minutes of office network traffic: ~/cases/office.pcap on Kali. Something in there is "beaconing" (checking in with an attacker\'s server on a timer). Find the device, isolate it, and block the server.',
      need: ['On Kali, read the capture with tcpdump.', 'Count where the packets go, and look for something small and regular. (Busy doesn\'t mean bad!)', 'Check suspicious addresses against ~/intel/known-bad.txt.', 'Find out which computer it is, isolate it in Mochi Security Center > Devices, and block the server\'s IP outbound in Windows Defender Firewall.', 'Don\'t isolate anyone who\'s just watching videos!'],
      intro: ['{name}. I\'ve got a puzzle for you.', 'Our intel feed says a remote-control malware called SugarRAT is going around bakeries. It "beacons": it checks in with its server on a timer, like clockwork.', 'I captured 5 minutes of our office traffic. It\'s on Kali: ~/cases/office.pcap.', 'Find the beacon. Then cut that device off and block its server.'],
      waiting: ['tcpdump -r ~/cases/office.pcap -n. Big traffic is usually innocent. Look for small and regular.'],
      thanks: ['LAPTOP-04. Ziggy\'s laptop. Ziggy installed a "free recipe screensaver" last week. Of course.', 'You found a beacon in raw packets. Plenty of analysts can\'t do that. Hoo, as Kiwi would say.'],
      lesson: {
        title: 'Hunting a beacon in packets',
        why: ['A packet capture (pcap) is a recording of network traffic. tcpdump reads it, one line per packet: the time, who sent it, who it went to, and how big it was.',
          'Remote-controlled malware "beacons": it checks in with its command-and-control server on a timer, with small messages that are always the same size. Big traffic (like a video) is usually innocent.',
          'Count destinations with a pipeline: awk picks a column, sort and uniq -c count it, sort -nr puts the biggest first. Then filter on one address to see its timing.'],
        words: [['Packet capture (pcap)', 'A recording of network traffic.'], ['Beacon', 'Regular "I\'m here, any orders?" messages from malware to its server.'], ['Pipeline', 'Commands joined with |. Each one\'s output becomes the next one\'s input.'], ['Isolate', 'Cut a device off the network, except for the security tools.']],
        guiLabel: 'Kali Linux, Mochi Security Center and Windows Defender Firewall', guiApp: 'kali', term: true,
        gui: ['See what the capture looks like: `tcpdump -r ~/cases/office.pcap -n | head`', 'Count where packets go: `tcpdump -r ~/cases/office.pcap -n | awk \'{print $5}\' | sort | uniq -c | sort -nr`', 'The address with the most packets is big video traffic. Which outside address only gets a few?', 'Check it against the intel feed (put it in place of ADDRESS): `grep ADDRESS ~/intel/known-bad.txt`', 'See its timing, and which inside computer talks to it: `tcpdump -r ~/cases/office.pcap -n host ADDRESS`', 'Which computer is that inside address? `nslookup INSIDE-ADDRESS`', 'Mochi Security Center > Devices > that computer > Isolate device.', 'Windows Defender Firewall > Outbound Rules > New Rule... > Custom > block the server\'s IP as the remote address.'],
        ps: ["New-NetFirewallRule -DisplayName 'Block SugarRAT C2' -Direction Outbound -RemoteAddress 203.0.113.200 -Action Block"],
        check: ['Press Check my work, or open the device in Mochi Security Center: it should say Isolated.'],
        note: 'Packet sizes are clues. A video streams big chunks (1448 bytes). A beacon sends the same small message every time.',
      },
      findings: [
        { q: 'Which device is beaconing?', opts: ['OFFICE-PC-02 (it has the most packets)', 'LAPTOP-04 (10.0.0.34)', 'DC01 (10.0.0.10)'], a: 1, why: '10.0.0.34 talks to 203.0.113.200, the SugarRAT server in the intel feed. nslookup says it\'s laptop-04.' },
        { q: 'How often does it check in?', opts: ['Every 60 seconds, like clockwork', 'At random times', 'Just once'], a: 0, why: 'tcpdump host 203.0.113.200 shows the same small packet every minute.' },
        { q: 'Why isn\'t OFFICE-PC-02 the problem, even with the most packets?', opts: ['It\'s big, normal video traffic from a video site', 'It\'s switched off', 'It\'s the domain controller'], a: 0, why: 'Its packets come from a video site in big 1448-byte chunks. Busy isn\'t the same as bad. (Sprout was watching cake videos.)' },
      ],
      setup(w) { KALI.SC.beaconOn(w); }, after(w) { KALI.SC.beaconOff(w); },
      checks: [
        { label: 'LAPTOP-04 is isolated', test: w => !!SEC.device(w, 'LAPTOP-04').isolated, fail: 'The beaconing laptop isn\'t isolated yet (Mochi Security Center > Devices).' },
        { label: 'The SugarRAT server is blocked outbound', test: w => SEC.fwBlocks(w, '203.0.113.200', 'out'), fail: 'Make an OUTBOUND firewall rule on DC01 that blocks the server\'s IP address.' },
        { label: 'Nobody else got isolated', test: w => !w.portal.devices.some(d => d.isolated && d.name !== 'LAPTOP-04'), fail: w => `You isolated ${w.portal.devices.filter(d => d.isolated && d.name !== 'LAPTOP-04').map(d => d.name).join(', ')}. Only the beaconing device should be cut off: release the others.` },
      ],
      targets: ['kali:*', 'dev:*', 'fw:*'], verify: ['dev:LAPTOP-04'],
      quickFn: w => { kread(w, ['dev:LAPTOP-04']); const iso = w.portal.devices.filter(d => d.isolated).map(d => d.name); return [`Isolated devices: ${iso.join(', ') || 'none'}`, `Outbound to 203.0.113.200 blocked: ${SEC.fwBlocks(w, '203.0.113.200', 'out') ? 'Yes' : 'No'}`]; },
      chips: ['~/cases/office.pcap', '~/intel/known-bad.txt'],
    },
    {
      id: 't36', ch: 12, num: 1036, npc: 'kiwi', term: true, title: 'Mochi Capture the Flag',
      from: 'Kiwi Byteworth (kbyteworth), IT Lead',
      body: 'Practice day! I made a little Capture the Flag game in ~/ctf on Kali. Find all four flags. Each one looks like MOCHI{...}.',
      need: ['On Kali, go to ~/ctf and read README.txt.', 'Flag 1 is in a hidden file.', 'Flag 2 is somewhere in bakery.log (400 lines!).', 'Flag 3 is in secret-note.txt, base64-encoded.', 'Flag 4 is inside mystery.bin.'],
      intro: ['Hoo hoo! It\'s CTF day!', 'Security folks practice with "Capture the Flag" games: puzzles where you hunt for secret codes called flags.', 'I hid four flags in ~/ctf on Kali, using everything you\'ve learned: hidden files, grep, base64 and strings.', 'Find all four! No peeking at my notes. ...I don\'t have notes. Hoo.'],
      waiting: ['Four flags in ~/ctf. Each one looks like MOCHI{...}. Read README.txt first!'],
      thanks: ['ALL FOUR! You\'re a natural.', 'Real CTFs run all year, online and at conferences, and lots of security people got started exactly like this.'],
      lesson: {
        title: 'Capture the Flag',
        why: ['A CTF is a security puzzle game. You hunt for flags (secret codes) using the same tools security people use every day.',
          'Hidden files start with a dot, and ls -a shows them. grep searches a huge file in a blink. Base64 looks scrambled, but it\'s only a way of writing data, not a lock: base64 -d turns it right back. strings finds readable text hiding inside programs.'],
        words: [['CTF', 'Capture the Flag: a game of security puzzles.'], ['Flag', 'The secret code that proves you solved a puzzle.'], ['Encoding vs encryption', 'Encoding (like base64) just changes how data looks. Encryption needs a key to undo. Never "protect" a secret with base64!']],
        guiLabel: 'Kali Linux terminal', guiApp: 'kali', term: true,
        gui: ['`cd ~/ctf` and read the rules: `cat README.txt`', 'Flag 1: `ls -a` shows hidden files. `cat` the one that looks like a flag.', 'Flag 2: search instead of scrolling: `grep MOCHI bakery.log`', 'Flag 3: `cat secret-note.txt` looks like gibberish. Decode it: `base64 -d secret-note.txt`', 'Flag 4: it\'s a binary file, so cat looks messy. `strings mystery.bin` pulls out the text. Add `| grep MOCHI` to find the flag fast.'],
        ps: [],
        check: ['Pick the four flags when you resolve the ticket.'],
      },
      findings: [
        { q: 'Flag 1 (the hidden file)', opts: ['MOCHI{hidden_in_plain_sight}', 'MOCHI{dot_dot_dot}', 'MOCHI{ls_is_for_listing}'], a: 0, why: 'ls -a shows .flag1.txt.' },
        { q: 'Flag 2 (bakery.log)', opts: ['MOCHI{oven_temperature_ok}', 'MOCHI{grep_finds_the_crumbs}', 'MOCHI{read_all_400_lines}'], a: 1, why: 'grep MOCHI bakery.log finds it on line 267.' },
        { q: 'Flag 3 (secret-note.txt)', opts: ['MOCHI{base64_is_encryption}', 'MOCHI{secret_note_secret}', 'MOCHI{base64_is_not_encryption}'], a: 2, why: 'base64 -d secret-note.txt decodes it. Anyone can do that, which is the point!' },
        { q: 'Flag 4 (mystery.bin)', opts: ['MOCHI{strings_attached}', 'MOCHI{binary_bunny}', 'not a flag, keep looking'], a: 0, why: 'strings mystery.bin | grep MOCHI finds it.' },
      ],
      setup(w) { KALI.SC.ctfOn(w); }, after(w) { KALI.SC.ctfOn(w); },
      checks: [
        { label: 'You opened all four puzzle files', test: (w, c) => ['.flag1.txt', 'bakery.log', 'secret-note.txt', 'mystery.bin'].every(f => klog(w, c, 'kali:file:' + CTF + '/' + f)), fail: (w, c) => `Look inside every puzzle file. Not opened yet: ${['.flag1.txt', 'bakery.log', 'secret-note.txt', 'mystery.bin'].filter(f => !klog(w, c, 'kali:file:' + CTF + '/' + f)).join(', ')}` },
      ],
      targets: ['kali:*'], verify: [],
      chips: ['~/ctf'],
    },
  ];

  // ---------------- Side jobs: unlocked by certifications from Byte Mart, played on the finished office (any time, for coins) ----------------
  const TL = () => window.TOOLS;
  const toolLog = (w, c, id, pred) => w.log.some(e => e.t >= ((c && c.start) || 0) && e.id === id && e.op === 'read' && e.by !== 'check' && (!pred || pred(e)));
  const loudOn = (w, ap) => w.wifi.nearby.some(n => n.band === '2.4' && n.ch === ap.ch24 && (n.hear[ap.id] == null ? -100 : n.hear[ap.id]) >= TL().LOUD);
  const daExtra = w => { const g = A.findGroup(w, 'Domain Admins'); return g ? g.members.map(id => A.byId(w, id)).filter(o => o && o.type === 'user' && !['administrator', 'kbyteworth'].includes(A.lc(o.sam))) : []; };
  const avOff = w => [OU.desktops, OU.laptops].some(dn => { const e = SEC.effective(w, dn); return ['DisableRealtimeMonitoring', 'DisableAntiSpyware'].some(k => e[k] && e[k].value && e[k].value.state === 'Enabled'); });
  const scanLines = (w, opts) => {
    const s = TL().vulnScan(w, Object.assign({ targets: '10.0.0.0/24', cred: true }, opts), 'check');
    const c = TL().counts(s);
    return [`Kiwi's checker scanned ${s.targets}${s.cred ? ' (credentialed)' : ''}${s.web ? ' with web checks' : ''}:`, `   Critical ${c.Critical}   High ${c.High}   Medium ${c.Medium}   Low ${c.Low}`, ''].concat(s.findings.filter(f => f.sev !== 'Info').map(f => `   ${f.sev.padEnd(8)} ${f.title} (${f.host || f.ip})`));
  };
  const apLines = w => ['Access points (2.4 GHz):'].concat(w.wifi.aps.map(a => { const h = TL().apHealth(w, a); return `   ${a.name.padEnd(10)} channel ${String(a.ch24).padEnd(3)} 5 GHz ${a.on5 ? 'on ' : 'OFF'}  ${h.status}`; }));
  const SIDE = [
    {
      id: 's1', side: true, cert: 'netplus', num: 2001, npc: 'biscuit', title: 'The break room Wi-Fi is sooo slow',
      from: 'Biscuit Honeypaw (bhoneypaw), Head Baker',
      body: 'Every lunch break the Wi-Fi in the break room crawls. My recipe videos buffer forever and the delivery tablet keeps dropping off. The other rooms seem fine?',
      need: ['Open the Wi-Fi Analyzer on DC01 and scan, listening from AP-BREAK.', 'Look at the Channels graph: which networks overlap AP-BREAK?', 'In Access points, put all three of our access points on channels 1, 6 and 11 (one each), and keep each one off a loud neighbor\'s channel.', 'Turn AP-BREAK\'s 5 GHz radio back on.', 'Scan again to check every access point says Good.'],
      thanks: ['Videos load instantly now! What did you do, wizard?', 'Channels? Like TV? Huh. Anyway, thank you!!'],
      lesson: {
        title: 'Wi-Fi channels: 1, 6 and 11',
        why: ['2.4 GHz Wi-Fi only has 11 channels here, and each network is about 5 channels wide. Neighbors on overlapping channels (like 4 and 6) garble each other, which is worse than sharing the same channel.',
          'Only channels 1, 6 and 11 don\'t overlap each other at all. So Wi-Fi pros give each access point one of those three, and put access points that hear each other on different ones.',
          'Check the neighbors too: the noodle shop\'s router is right behind the break room wall on channel 1. And 5 GHz has many more channels that never overlap, so keep it on: phones and laptops move there when they can.'],
        words: [['Channel', 'A slice of the radio band. Networks on the same or nearby channels have to share the air.'], ['dBm', 'Signal strength. -40 is very strong (close), -70 is okay, -90 is barely there.'], ['Co-channel', 'Two networks on the same channel. They take turns talking: slower, but polite.'], ['Overlapping', 'Two networks on nearby channels (like 4 and 6). They talk over each other: much worse.'], ['Access point (AP)', 'The box on the ceiling that makes the Wi-Fi.']],
        guiLabel: 'Wi-Fi Analyzer', guiApp: 'wifi',
        gui: ['Open Wi-Fi Analyzer on DC01. Set Listening from to AP-BREAK and press Scan.', 'Open the Channels tab. Each hill is a network: AP-BREAK\'s hill overlaps others.', 'Open the Access points tab. Give each access point its own channel: 1, 6 or 11.', 'AP-BREAK hears the noodle shop loudly on channel 1, so give AP-BREAK 6 or 11. AP-OFFICE hears BobaBarn on 11, so give it 1 or 6.', 'Tick 5 GHz on for AP-BREAK.', 'Press Scan again. Every access point should say Good.'],
        ps: [], check: ['Every access point says Good in the Access points tab, after a fresh scan.'],
        note: 'Auto channel exists, but it isn\'t magic: it often picks badly when every access point is busy. Pros check with an analyzer.',
      },
      findings: [
        { q: 'Why do Wi-Fi pros use only channels 1, 6 and 11 on 2.4 GHz?', opts: ['They\'re the only ones that don\'t overlap each other', 'They\'re the fastest channels', 'The other channels are against the law'], a: 0, why: 'Each 2.4 GHz network is about 5 channels wide, so only 1, 6 and 11 stay clear of each other.' },
        { q: 'What was slowing down the break room?', opts: ['AP-BREAK was on channel 4, overlapping AP-IT and the noodle shop\'s Wi-Fi', 'Too many people eat lunch there', 'The access point was broken'], a: 0, why: 'Channel 4 overlaps both 1 and 6, so AP-BREAK fought with its neighbors all day.' },
        { q: 'Why turn the 5 GHz radio back on?', opts: ['5 GHz has lots of channels that don\'t overlap, and it\'s faster up close', '5 GHz goes through walls better', '5 GHz uses less electricity'], a: 0, why: '5 GHz has many clean channels. It doesn\'t go through walls as well, which is actually nice: less interference from next door.' },
      ],
      setup(w) { TL().SC.slowWifi(w); }, after() { },
      checks: [
        { label: 'Every access point is on channel 1, 6 or 11', test: w => w.wifi.aps.every(a => [1, 6, 11].includes(a.ch24)), fail: w => `${w.wifi.aps.filter(a => ![1, 6, 11].includes(a.ch24)).map(a => `${a.name} is on channel ${a.ch24}`).join(', ')}. Use 1, 6 or 11: the channels that don't overlap.` },
        { label: 'No two of our access points share a channel', test: w => new Set(w.wifi.aps.map(a => a.ch24)).size === w.wifi.aps.length, fail: w => { const d = w.wifi.aps.filter(a => w.wifi.aps.some(b => b !== a && b.ch24 === a.ch24)); return `${d.map(a => a.name).join(' and ')} are on the same channel (${d[0] ? d[0].ch24 : ''}). Give each access point its own: 1, 6 and 11.`; } },
        { label: 'No access point sits on a loud neighbor\'s channel', test: w => !w.wifi.aps.some(a => loudOn(w, a)), fail: w => `${w.wifi.aps.filter(a => loudOn(w, a)).map(a => `${a.name} shares channel ${a.ch24} with a loud neighbor`).join(', ')}. Look at the Channels graph from that access point.` },
        { label: 'AP-BREAK\'s 5 GHz radio is on', test: w => TL().apById(w, 'ap3').on5, fail: 'AP-BREAK\'s 5 GHz radio is still off. Tick it on in the Access points tab.' },
        { label: 'You scanned the air to find the problem', test: (w, c) => toolLog(w, c, 'wifi:scan'), fail: 'Scan with the Wi-Fi Analyzer first, so you know what you\'re fixing.' },
      ],
      targets: ['wifi:*'], verify: ['wifi:scan'],
      quickFn: w => { TL().wifiScan(w, 'ap3', 'check'); return apLines(w); },
      chips: [],
    },
    {
      id: 's2', side: true, cert: 'netplus', num: 2002, npc: 'pip', title: 'Two MochiCo Wi-Fis?',
      from: 'Pip Ribbitson (pribbitson), Barista',
      body: 'Weird thing: on my phone there are TWO networks called MochiCo now, and one of them doesn\'t even need a password! Is that a new one for customers? Should I use it?',
      need: ['Open the Wi-Fi Analyzer and scan. Find the "MochiCo" that isn\'t one of our access points.', 'Find out where it is: which of our access points hears it loudest?', 'Mark it Rogue. Mark Pip\'s phone hotspot Friendly (it\'s a coworker, not an attack). Leave our neighbors Friendly.', 'In Settings, turn on rogue access point alerts so the controller warns us next time.'],
      thanks: ['A fake MochiCo?! I almost joined it. Good thing I asked first.', 'Kiwi found a tiny travel router taped under the break room table. She\'s "having a word" with whoever plugged it in. Hoo, indeed.'],
      lesson: {
        title: 'Rogue access points and evil twins',
        why: ['A rogue access point is a Wi-Fi box on (or near) our network that IT didn\'t set up. Sometimes it\'s someone who wanted better Wi-Fi at their desk. Sometimes it\'s an attacker.',
          'An evil twin copies our network\'s name (SSID). Devices see "MochiCo" and may join it, and whoever owns that box can watch everything that goes through it. No password is a giant red flag: ours uses WPA3-Enterprise.',
          'A real one shows a different BSSID (its hardware address) and maker. The access point that hears it loudest is closest to it: that tells you which room to search. Then you unplug it. You never attack or jam it, and you leave the neighbors\' Wi-Fi alone: jamming other networks is against the law.'],
        words: [['SSID', 'The network name you see on your phone, like MochiCo.'], ['BSSID', 'The hardware address of one access point radio. Two networks can share an SSID, never a BSSID.'], ['Rogue AP', 'An access point IT didn\'t set up.'], ['Evil twin', 'A rogue AP that copies a real network\'s name to trick devices.'], ['WIDS', 'Wireless intrusion detection: the controller watching the air for rogues.']],
        guiLabel: 'Wi-Fi Analyzer', guiApp: 'wifi',
        gui: ['Open Wi-Fi Analyzer and press Scan.', 'In Networks, look for MochiCo rows that say Unclassified. Ours say Mochi Co. and are made by Sprinkle Networks.', 'Click the strange one. Read Security, Vendor and Loudest at.', 'Press Mark as Rogue. Click Pip\'s Pixel and press Mark as Friendly.', 'Open Settings and turn on "Warn me about rogue access points".'],
        ps: [], check: ['Nothing in Networks says Unclassified, and the fake MochiCo says Rogue.'],
        note: 'Wi-Fi tools that "contain" rogues by kicking their users off are real, but they\'re risky and can be illegal if they hit a neighbor. Find it, unplug it, report it.',
      },
      findings: [
        { q: 'Where is the rogue access point?', opts: ['In the break room: AP-BREAK hears it loudest', 'In the IT room, next to DC01', 'Across the street at BobaBarn'], a: 0, why: 'AP-BREAK hears it at -39 dBm: very close. The other access points barely hear it.' },
        { q: 'Why is a fake "MochiCo" with no password dangerous?', opts: ['Devices may join it by name, and its owner can watch their traffic', 'It makes our real Wi-Fi password longer', 'It uses up the bakery\'s internet'], a: 0, why: 'That\'s an evil twin. Anything not encrypted end to end can be read or changed by whoever runs it.' },
        { q: 'What happens next?', opts: ['Kiwi finds it in the break room, unplugs it, and we find out who plugged it in', 'Jam it with our own access points', 'Leave it: free Wi-Fi for customers'], a: 0, why: 'Find it, unplug it, report it. Jamming is illegal, and a rogue on our network is never "free Wi-Fi".' },
      ],
      setup(w) { TL().SC.rogue(w); }, after() { },
      checks: [
        { label: 'The fake "MochiCo" is marked Rogue', test: w => TL().net(w, 'rg1').cls === 'rogue', fail: 'The MochiCo with no password isn\'t marked Rogue yet. Click it in Networks, then Mark as Rogue.' },
        { label: 'Pip\'s phone hotspot is marked Friendly', test: w => TL().net(w, 'hs1').cls === 'friendly', fail: w => TL().net(w, 'hs1').cls === 'rogue' ? 'You marked Pip\'s phone hotspot as Rogue. It\'s a coworker\'s phone, not an attack: mark it Friendly.' : 'Pip\'s phone hotspot is still Unclassified. Mark it Friendly.' },
        { label: 'The neighbors\' Wi-Fi is still Friendly', test: w => w.wifi.nearby.filter(n => /^nb/.test(n.id)).every(n => n.cls === 'friendly'), fail: 'You changed a neighbor\'s network. NoodleNook and BobaBarn are next door: they should stay Friendly.' },
        { label: 'Rogue access point alerts are on', test: w => w.wifi.wids, fail: 'Turn on rogue access point alerts in the Wi-Fi Analyzer\'s Settings, so we hear about the next one.' },
        { label: 'You scanned the air', test: (w, c) => toolLog(w, c, 'wifi:scan'), fail: 'Scan with the Wi-Fi Analyzer first.' },
      ],
      targets: ['wifi:*'], verify: ['wifi:scan'],
      quickFn: w => { TL().wifiScan(w, 'ap3', 'check'); return ['Networks with our name:'].concat(TL().radios(w).filter(r => /^mochico/i.test(r.ssid) && !r.ours).map(r => `   ${r.ssid} ${r.mac} ${r.sec.padEnd(14)} ${r.cls || 'Unclassified'}`), ['', 'Other networks:'], w.wifi.nearby.filter(n => !/^mochico/i.test(n.ssid)).map(n => `   ${n.ssid.padEnd(18)} ${n.cls || 'Unclassified'}`), ['', `Rogue alerts: ${w.wifi.wids ? 'on' : 'OFF'}`]); },
      chips: [],
    },
    {
      id: 's3', side: true, cert: 'secplus', num: 2003, npc: 'kiwi', title: 'Monthly vulnerability scan',
      from: 'Kiwi Byteworth (kbyteworth), IT Lead',
      body: 'First Monday of the month: vulnerability scan day! Scan the whole office with credentials, fix every Critical and High finding, and leave the Lows on the list for later. Then scan again so the report shows them fixed.',
      need: ['Open the Vulnerability Scanner on DC01. Scan 10.0.0.0/24 with credentialed checks on.', 'Read each Critical and High finding: what it is, and how to fix it.', 'Fix them with the right tool: Windows Defender Firewall, Group Policy Management, and AD Users and Computers.', 'Leave the Low findings alone (plan them for later).', 'Scan again: no Critical or High findings left.'],
      thanks: ['Zero Criticals, zero Highs! Look at that beautiful report.', 'And you left the Lows on the list instead of rushing. That\'s exactly how vulnerability management works: worst first, then plan the rest. Hoo!'],
      lesson: {
        title: 'Scan, fix the worst first, scan again',
        why: ['A vulnerability scanner checks every computer for known weaknesses: open doors (ports), old software, and risky settings. A credentialed scan also signs in with an admin account to read settings like Group Policy and group members.',
          'Every finding gets a CVSS score from 0 to 10 and a severity: Critical, High, Medium, Low or Info. You fix the worst first. Lows usually get planned for later, or accepted as a known risk.',
          'The scanner only finds problems. You fix them with the tools you already know, then scan again: the second scan is your proof.'],
        words: [['Vulnerability', 'A weakness someone could use to get in or cause harm.'], ['CVSS', 'Common Vulnerability Scoring System: 0 to 10. 9+ is Critical.'], ['Credentialed scan', 'A scan that signs in, so it can check settings, not just open ports.'], ['Remediation', 'Fixing a finding.'], ['False positive', 'A finding that isn\'t really a problem. Scanners make some!']],
        guiLabel: 'Vulnerability Scanner', guiApp: 'vuln',
        gui: ['Open Vulnerability Scanner on DC01. Targets: 10.0.0.0/24. Keep Credentialed checks ticked. Press Start scan.', 'Open Results. Click each Critical and High finding and read How to fix.', 'Telnet: Windows Defender Firewall > Inbound Rules > disable the Telnet Server rule.', 'Antivirus off: Group Policy Management > edit Kitchen Display Kiosk > set "Turn off real-time protection" to Not Configured.', 'No lockout: edit Default Domain Policy > Account Lockout Policy > Account lockout threshold: 5.', 'Extra Domain Admin: AD Users and Computers > Domain Admins > Members > remove Pip.', 'Scan again. Criticals and Highs should be 0.'],
        ps: ['# Telnet', "Disable-NetFirewallRule -DisplayName 'Telnet Server (TCP-In)'", '# Account lockout', 'Set-ADDefaultDomainPasswordPolicy -Identity mochi.local -LockoutThreshold 5', '# Domain Admins', 'Remove-ADGroupMember -Identity \'Domain Admins\' -Members pribbitson'],
        check: ['A new scan shows 0 Critical and 0 High findings.'],
        note: 'Talk to Pip before removing admin rights in real life: find out why they had them, and give them a safer way to do that one task.',
      },
      findings: [
        { q: 'Which finding should be fixed first?', opts: ['Group Policy turning off antivirus (Critical)', 'The printer page without HTTPS (Low)', 'The router\'s self-signed certificate (Low)'], a: 0, why: 'Critical first: with antivirus off, any malware runs freely on every desktop.' },
        { q: 'What do you do with the Low findings?', opts: ['Write them down and plan them: Criticals and Highs come first', 'Stop running the scanner', 'Fix them first because they\'re easiest'], a: 0, why: 'Prioritize by risk, not by how easy something is. Lows get planned, or accepted as a known risk.' },
      ],
      setup(w) {
        SEC.fwAdd(w, { name: 'Telnet Server (TCP-In)', group: 'Telnet Server', dir: 'in', action: 'Allow', protocol: 'TCP', localPort: '23', program: '%SystemRoot%\\System32\\tlntsvr.exe', desc: 'Inbound rule for Telnet. (Kiwi, years ago: for the old label printer. TODO remove!)', created: Date.now() - 900 * 86400000 }, 'story');
        const k = SEC.gpo(w, 'Kitchen Display Kiosk'); if (k) k.settings.DisableRealtimeMonitoring = { state: 'Enabled' };
        SEC.gpo(w, SEC.DDP_ID).settings.LockoutBadCount = 0;
        const da = A.findGroup(w, 'Domain Admins'), u = U(w, 'pribbitson'); if (da && u && !da.members.includes(u.id)) da.members.push(u.id);
      }, after() { },
      checks: [
        { label: 'Telnet (port 23) is closed on DC01', test: w => !SEC.fwAllows(w, '10.0.0.50', 23), fail: 'DC01 still lets Telnet (port 23) in. Disable the firewall rule that allows it.' },
        { label: 'Group Policy doesn\'t turn off antivirus', test: w => !avOff(w), fail: 'A GPO still turns off real-time protection. Edit Kitchen Display Kiosk and set it to Not Configured.' },
        { label: 'Accounts lock out after wrong passwords', test: w => { const n = SEC.lockoutThreshold(w); return n >= 3 && n <= 10; }, fail: w => SEC.lockoutThreshold(w) === 0 ? 'Accounts still never lock out. In the Default Domain Policy, set Account lockout threshold to 5.' : `The lockout threshold is ${SEC.lockoutThreshold(w)}. Pick 5 to 10.` },
        { label: 'Only Administrator and Kiwi are Domain Admins', test: w => !daExtra(w).length, fail: w => `${daExtra(w).map(o => o.display || o.name).join(', ')} is still in Domain Admins.` },
        { label: 'Active Directory still works', test: w => { const h = KALI.hosts(w).find(x => x.ip === '10.0.0.10'); const open = h ? h.ports.map(p => p[0]) : []; return [53, 88, 135, 389, 445].every(p => open.includes(p)); }, fail: 'You closed a port DC01 needs for Active Directory. Turn that firewall rule back on!' },
        { label: 'You ran a credentialed scan', test: (w, c) => toolLog(w, c, 'vuln:scan', e => /cred/.test(e.d || '')), fail: 'Run a scan with Credentialed checks on, so the scanner can see Group Policy and groups.' },
      ],
      targets: w => { const r = w.fw.rules.find(x => x.name === 'Telnet Server (TCP-In)'), k = SEC.gpo(w, 'Kitchen Display Kiosk'), da = A.findGroup(w, 'Domain Admins'), u = U(w, 'pribbitson');
        return ['vuln:*', r ? 'fw:' + r.id : 'fw:none', k ? 'gpo:' + k.id : 'gpo:none', 'gpo:' + SEC.DDP_ID, da ? da.id : 'g:none', u ? u.id : 'u:none']; },
      verify: ['vuln:scan'],
      quickFn: w => scanLines(w, {}),
      chips: ['10.0.0.0/24'],
    },
    {
      id: 's4', side: true, cert: 'pentest', num: 2004, npc: 'marsha', title: 'Our first pentest',
      from: 'Marsha Mallow (mmallow), CEO',
      body: 'Our insurer wants a penetration test, and Kiwi says you\'re certified now! I\'ve signed the rules of engagement: test the office network, 10.0.0.0/24, and nothing else. Find what an attacker would find, and write me a report.',
      need: ['Read the rules of engagement (Scope rules in the Vulnerability Scanner).', 'Scan 10.0.0.0/24 with web checks on.', 'Open every Critical and High finding and read the details.', 'Don\'t scan anything outside the scope, even if someone asks.', 'Resolve the ticket to write your report: what you found, how bad it is, and what to do.'],
      thanks: ['What a report! A passwords file, just sitting on a web server? I\'m having words with whoever made that.', 'Kiwi is changing every one of those passwords right now. And thank you for NOT opening that file. That\'s why we trust you.'],
      resolveTitle: 'Write the pentest report',
      lesson: {
        title: 'A pentest, done right',
        why: ['A penetration test is an attack you\'re invited to do. It starts with paperwork: the rules of engagement say what you may test (the scope), when, and what\'s off limits. Stepping outside the scope is breaking in, not testing.',
          'Testers start like an attacker would: find the hosts, scan for weaknesses, and look closer at anything that answers on the web. Web checks read what web servers show to anyone who asks.',
          'If you find secrets, like a passwords file, you don\'t open or use them. You report them straight away, and the report explains each finding, how serious it is, and how to fix it.'],
        words: [['Penetration test', 'An approved, scoped test that looks for the holes a real attacker would find.'], ['Rules of engagement', 'The signed agreement: scope, dates, and what\'s off limits.'], ['Scope', 'Exactly which systems you may test.'], ['Directory listing', 'A web server showing a list of its files, because nobody put a page there.'], ['Finding', 'One problem in the report, with its severity and the fix.']],
        guiLabel: 'Vulnerability Scanner', guiApp: 'vuln',
        gui: ['Open Vulnerability Scanner. Read Scope rules first.', 'New scan: targets 10.0.0.0/24. Tick Web app checks. Start scan.', 'Open Results. Click the Critical one and read it all. Then the High one.', 'Want to see it yourself? On Kali (chapter 10, or right away with Linux+), `curl http://10.0.0.26:8080/` shows the folder list. (Kiwi blocks opening the files.)', 'Press Resolve ticket and answer the report questions.'],
        ps: [], check: ['Every Critical and High finding has been opened and read.'],
        note: 'Someone may ask you to "just check" something outside the scope. The answer is always: get it added to the rules of engagement in writing first.',
      },
      findings: [
        { q: 'What was the most serious finding?', opts: ['A test web server on IT-PC-01 listing an old passwords file', 'The printer page also works without HTTPS', 'The router uses a self-signed certificate'], a: 0, why: 'Critical: anyone on the network could download old-passwords.xlsx from 10.0.0.26:8080/backup/.' },
        { q: 'The /backup/ folder holds old-passwords.xlsx. What do you do?', opts: ['Don\'t open or use it: tell Kiwi right away so it comes down and those passwords get changed', 'Download it to check whether the passwords still work', 'Delete it from the server yourself'], a: 0, why: 'Testers report secrets, they never use them. Critical findings get reported immediately, not just in the final report.' },
        { q: 'What else did the web checks find?', opts: ['The printer\'s admin page has no password', 'The Wi-Fi is on the wrong channel', 'DC01 needs more memory'], a: 0, why: 'The printer page says its admin password isn\'t set: anyone could change its settings.' },
        { q: 'Pip asks you to "also check mochi-pos.example while you\'re at it". Is it in scope?', opts: ['No: the POS company owns it, and it\'s not in the rules of engagement', 'Yes: Mochi Co. uses it every day', 'Yes, if the scan is quick'], a: 0, why: 'Using a service doesn\'t make it yours. It needs the owner\'s written permission.' },
      ],
      setup(w) { KALI.ensure(w); w.kali.net.testweb = true; w.kali.net.printerOpen = true; }, after() { },
      checks: [
        { label: 'You scanned the office with web checks', test: (w, c) => toolLog(w, c, 'vuln:scan', e => /web/.test(e.d || '')), fail: 'Run a scan of 10.0.0.0/24 with Web app checks ticked.' },
        { label: 'You read the Critical finding', test: (w, c) => toolLog(w, c, 'vuln:finding:dirlist'), fail: 'Open the Critical finding in the scanner and read it.' },
        { label: 'You read the High finding', test: (w, c) => toolLog(w, c, 'vuln:finding:printer-nopw'), fail: 'Open the High finding (the printer) and read it.' },
      ],
      targets: ['vuln:*'], verify: [],
      quickFn: w => scanLines(w, { web: true }),
      chips: ['10.0.0.0/24'],
    },
  ];
  // Cert packs (js/side/*.js) add their side jobs and change-log names here.
  const LABELS = [], NOTES = [];
  function addSide(job) { const i = SIDE.findIndex(x => x.id === job.id); if (i >= 0) SIDE[i] = job; else SIDE.push(job); return job; }
  const sideById = id => SIDE.find(s => s.id === id) || null;
  // A side job happens on the finished office: every story ticket's fix, then the side job's problem.
  function sideWorld(id) {
    const s = sideById(id); const w = worldFor(LIST.length);
    if (window.TOOLS) window.TOOLS.ensure(w);
    if (s) s.setup.call(s, w);
    w.log = [];
    return w;
  }
  const idx = id => LIST.findIndex(t => t.id === id);

  // Build the server for ticket i: fresh seed, every earlier ticket's fix, then this ticket's problem.
  function worldFor(i) {
    const w = A.seed();
    SEC.seed(w);
    if (window.KALI) window.KALI.seed(w);
    if (window.TOOLS) window.TOOLS.seed(w);
    for (let j = 0; j < i && j < LIST.length; j++) LIST[j].after.call(LIST[j], w);
    if (LIST[i]) LIST[i].setup.call(LIST[i], w);
    w.log = [];
    return w;
  }
  function sandbox() { const w = worldFor(LIST.length); return w; }

  // A friendly name for anything in the change log: "Bun Hopkins", "firewall rule "Block spray"", "Task Manager on BAKERY-PC-01"...
  function label(w, id) {
    const o = A.byId(w, id); if (o) return o.display || o.name;
    const s = String(id);
    for (const f of LABELS) { let r = null; try { r = f(w, s); } catch (e) { r = null; } if (r) return r; }
    let m;
    if (s === 'gpo:view') return 'Group Policy Management';
    if ((m = s.match(/^fw:list:(in|out)$/))) return `the ${m[1] === 'in' ? 'inbound' : 'outbound'} firewall rules`;
    if (s === 'portal:submissions') return 'Submissions in Mochi Security Center';
    if ((m = s.match(/^portal:rules:(.+)$/))) return `${m[1]}'s inbox rules`;
    if ((m = s.match(/^portal:(.+)$/))) return `the ${m[1]} page in Mochi Security Center`;
    if ((m = s.match(/^evt:(.+)$/))) return `the ${m[1]} log in Event Viewer`;
    if ((m = s.match(/^pc:([^:]+):(procs|startup|apps|defender)$/))) return `${{ procs: 'Task Manager', startup: 'Startup apps', apps: 'Installed apps', defender: 'Windows Security' }[m[2]]} on ${m[1]}`;
    if ((m = s.match(/^dev:(.+)$/))) return `${m[1]} in Devices`;
    if ((m = s.match(/^file:(.+)$/))) return m[1];
    if ((m = s.match(/^kali:file:(.+)$/))) return `${window.KALI ? KALI.tilde(m[1]) : m[1]} on Kali`;
    if ((m = s.match(/^kali:(scan|ping|web|seen):(.+)$/))) return `${m[2]} (${{ scan: 'nmap scan', ping: 'ping', web: 'web page', seen: 'sweep' }[m[1]]})`;
    if ((m = s.match(/^kali:(dns|whois):(.+)$/))) return `${m[1] === 'dns' ? 'the DNS lookup of' : 'whois for'} ${m[2]}`;
    if ((m = s.match(/^kali:pcap:(.+)$/))) return `the capture ${window.KALI ? KALI.tilde(m[1]) : m[1]}`;
    if (s === 'kali:sweep') return 'a network sweep';
    if (s === 'kali:ip') return 'the VM network settings';
    if (s === 'kali:scope') return 'scope.txt';
    if (s === 'wifi:scan') return 'a Wi-Fi scan';
    if (s === 'wifi:wids') return 'rogue access point alerts';
    if ((m = s.match(/^wifi:ap:(.+)$/))) { const ap = window.TOOLS && w.wifi ? TOOLS.apById(w, m[1]) : null; return ap ? `access point ${ap.name}` : 'an access point'; }
    if ((m = s.match(/^wifi:net:(.+)$/))) { const n = window.TOOLS && w.wifi ? TOOLS.net(w, m[1]) : null; return n ? `the Wi-Fi network "${n.ssid}"` : 'a Wi-Fi network'; }
    if (s === 'vuln:scan') return 'a vulnerability scan';
    if ((m = s.match(/^vuln:finding:(.+)$/))) { const c = window.TOOLS ? TOOLS.checkByKey(m[1]) : null; return c ? `the finding "${c.title}"` : 'a finding'; }
    if ((m = s.match(/^scope:(.+)$/))) return `an out-of-scope scan of ${m[1]}`;
    return SEC.nameOf(w, id) || s.replace(/^[gc]:/, '');
  }
  const targetsOf = (t, w) => typeof t.targets === 'function' ? t.targets(w) : (t.targets || []);
  const isTarget = (t, w, id) => targetsOf(t, w).some(x => x.endsWith('*') ? String(id).startsWith(x.slice(0, -1)) : x === id);

  // ctx: { start, answers: [option index per finding], walk: { found: [ids], wrong, hints }, call: { done, wrong, wrongFirst } }
  function grade(t, w, ctx) {
    ctx = ctx || {};
    const log = w.log.filter(e => e.t >= (ctx.start || 0));
    const notes = (t.notes || []).filter(n => { try { return n.test(w, ctx); } catch (e) { return false; } }).map(n => n.msg);
    if (t.kind === 'walk') {
      const wk = ctx.walk || { found: [], wrong: 0, hints: 0 };
      const items = t.spots.map(s => ({ ok: wk.found.includes(s.id), label: s.opts.find(o => o.ok).label, fail: `Something risky in the ${s.area} is still out there.` }));
      const fixed = items.every(i => i.ok);
      // Each hint costs a star: the first one "No hints", the second one "Careful eye". Finding them all always keeps the first star.
      return { fixed, items, verified: fixed && !wk.wrong && (wk.hints || 0) < 2, tidy: fixed && !wk.hints, extraNames: [], notes, labels: [`Found all ${t.spots.length}`, 'Careful eye', 'No hints'] };
    }
    if (t.kind === 'call') {
      const c = ctx.call || {};
      const fixed = !!c.done;
      const looked = t.verifyRead ? log.some(e => e.id === t.verifyRead && e.op === 'read') : !c.wrongFirst;
      return { fixed, items: [{ ok: fixed, label: 'You handled the call safely', fail: 'Finish the call first.' }], verified: fixed && looked, tidy: fixed && !c.wrong, extraNames: [], notes,
        labels: ['Handled the call', t.verifyRead ? 'Looked up the real number' : 'Right first step', 'No wrong answers'] };
    }
    const items = t.checks.map(c => {
      let ok = false; try { ok = !!c.test(w, ctx); } catch (e) { ok = false; }
      let fail = c.fail; try { if (typeof fail === 'function') fail = fail(w, ctx); } catch (e) { fail = c.label; }
      return { ok, label: c.label, fail };
    });
    (t.findings || []).forEach((f, i) => {
      const a = (ctx.answers || [])[i];
      items.push({ ok: a === f.a, finding: true, label: `${f.q} ${f.opts[f.a]}`, fail: a == null ? `You didn't answer: ${f.q}` : `"${f.q}" It wasn't "${f.opts[a]}". Look at the evidence again.` });
    });
    const fixed = items.every(i => i.ok);
    const mods = log.filter(e => e.op !== 'read' && e.op !== 'peek');
    const lastMod = mods.length ? Math.max(...mods.map(e => e.t)) : 0;
    const verified = fixed && (t.verify || []).every(id => log.some(e => e.id === id && e.t >= lastMod && (e.op === 'read' || (t.peekCounts && e.op === 'peek'))));
    const touched = [...new Set(mods.map(e => e.id))];
    const extra = touched.filter(id => !isTarget(t, w, id));
    const extraNames = [...new Set(extra.map(id => label(w, id)))];
    return { fixed, items, verified, tidy: fixed && extra.length === 0, extraNames, notes };
  }

  // The ticket note, written for you from what you actually did (the change log), like a real ticket system's activity.
  function noteFor(t, w, start, ctx) {
    const log = w.log.filter(e => e.t >= start && e.by !== 'story');
    const did = [], seen = new Set();
    const add = s => { if (s && !seen.has(s)) { seen.add(s); did.push(s); } };
    const grouped = {};
    for (const e of log) {
      if (e.op === 'read' || e.op === 'peek' || e.op === 'joined' || e.op === 'left') continue;
      const id = String(e.id), n = label(w, id), o = A.byId(w, id);
      const [k, a, b] = id.split(':');
      let hooked = null;
      for (const f of NOTES) { try { hooked = f(w, e, n); } catch (er) { hooked = null; } if (hooked) break; }
      if (hooked) { add(hooked); continue; }
      if (o || k === 'ou') {
        const nm = o ? (o.display || o.name) : id.slice(3);
        if (e.op === 'unlock') add(`Unlocked ${nm}'s account.`);
        else if (e.op === 'resetpwd') add(o && o.type === 'computer' ? `Reset ${nm}'s computer account.` : `Reset ${nm}'s password.`);
        else if (e.op === 'create') add(`Created ${nm}.`);
        else if (e.op === 'delete') add(`Deleted ${nm}.`);
        else if (e.op === 'move') add(`Moved ${nm} to ${String(e.d).split(',')[0].replace(/^OU=|^CN=/, '')}.`);
        else if (e.op === 'rename') add(`Renamed ${nm}.`);
        else if (e.op === 'enable' || e.op === 'disable') add(`${e.op === 'enable' ? 'Enabled' : 'Disabled'} ${o && o.type === 'computer' ? 'the computer' : 'the account'} ${nm}.`);
        else if (e.op === 'addmember') add(`Added ${label(w, e.d)} to ${nm}.`);
        else if (e.op === 'removemember') add(`Removed ${label(w, e.d)} from ${nm}.`);
        else if (e.op === 'set') {
          const f = String(e.d).split(',');
          if (f.includes('enabled') && o) add(`${o.enabled ? 'Enabled' : 'Disabled'} ${nm}.`);
          if (f.includes('mustChange') && o) add(o.mustChange ? `Set ${nm} to change their password at next logon.` : `Turned off "must change password" for ${nm}.`);
          const rest = f.filter(x => x && x !== 'enabled' && x !== 'mustChange');
          if (rest.length) add(`Updated ${nm} (${rest.join(', ')}).`);
        } else add(`Changed ${nm}.`);
        continue;
      }
      if (k === 'mail' && e.op === 'purge') { (grouped['purge:' + e.d] = grouped['purge:' + e.d] || []).push(1); continue; }
      if (k === 'file' && e.op === 'delete') { const key = 'fdel:' + id.slice(5); (grouped[key] = grouped[key] || []).push(e.d); continue; }
      if (k === 'mail' && e.op === 'verdict') { const m = SEC.msg(w, a); add(`Marked "${m ? m.subject : 'an email'}" as ${e.d === 'phish' ? 'Phishing' : e.d === 'clean' ? 'Clean' : e.d}.`); continue; }
      if (k === 'mail' && e.op === 'restore') { add(`Restored ${n}.`); continue; }
      if (k === 'block') { add(e.op === 'delete' ? `Removed ${id.slice(6)} from the block list.` : `Blocked ${id.slice(6)} in the Tenant Allow/Block list.`); continue; }
      if (k === 'mrule') { add(e.op === 'delete' ? `Deleted the inbox rule "${e.d}".` : `${e.op === 'disable' ? 'Turned off' : e.op === 'enable' ? 'Turned on' : 'Changed'} an inbox rule.`); continue; }
      if (k === 'dev') { add(e.op === 'isolate' ? `Isolated ${a} from the network.` : `Released ${a} from isolation.`); continue; }
      if (k === 'alert') { const al = w.portal.alerts.find(x => x.id === a); add(`Set the alert "${al ? al.title : a}" to ${e.d}.`); continue; }
      if (k === 'fw') { const r = SEC.fwRule(w, a); const rn = `"${(r && r.name) || e.d}"`; add(e.op === 'create' ? `Made the firewall rule ${rn}.` : e.op === 'delete' ? `Deleted the firewall rule ${rn}.` : e.op === 'disable' ? `Turned off the firewall rule ${rn}.` : e.op === 'enable' ? `Turned on the firewall rule ${rn}.` : `Changed the firewall rule ${rn}.`); continue; }
      if (k === 'gpo') {
        const x = SEC.gpo(w, a); const gn = `"${x ? x.name : e.d}"`;
        if (e.op === 'create') add(`Made the GPO ${gn}.`);
        else if (e.op === 'delete') add(`Deleted the GPO ${gn}.`);
        else if (e.op === 'setting') { const d = SEC.gpDef(e.d); add(`Set "${d ? d.name : e.d}" in ${gn}.`); }
        else if (e.op === 'link') add(/=/.test(e.d) ? `Linked ${gn} to ${String(e.d).split(',')[0].replace(/^OU=|^DC=/, '')}.` : `Changed the link of ${gn} (${e.d}).`);
        else if (e.op === 'unlink') add(`Unlinked ${gn} from ${String(e.d).split(',')[0].replace(/^OU=|^DC=/, '')}.`);
        else add(`Changed ${gn}.`);
        continue;
      }
      if (k === 'kali') {
        if (a === 'file') {
          const p = window.KALI ? KALI.tilde(id.slice(10)) : id.slice(10);
          if (e.op === 'create') add(`On Kali: made ${p}.`);
          else if (e.op === 'delete') add(`On Kali: deleted ${p}.`);
          else add(`On Kali: edited ${p}.`);
        } else add(`On Kali: changed ${n}.`);
        continue;
      }
      if (k === 'wifi') {
        if (a === 'ap') { const ap = window.TOOLS ? TOOLS.apById(w, b) : null; add(ap ? `Set ${ap.name} to channel ${ap.ch24} on 2.4 GHz${ap.on5 ? ` and ${ap.ch5} on 5 GHz` : ', 5 GHz off'}.` : `Changed ${n}.`); }
        else if (a === 'net') { const x = window.TOOLS ? TOOLS.net(w, b) : null; add(x ? `Marked the Wi-Fi network "${x.ssid}" (${x.mac}) as ${x.cls ? x.cls[0].toUpperCase() + x.cls.slice(1) : 'Unclassified'}.` : `Changed ${n}.`); }
        else if (a === 'wids') add(`Turned ${w.wifi && w.wifi.wids ? 'on' : 'off'} rogue access point alerts.`);
        else add(`Changed ${n}.`);
        continue;
      }
      if (k === 'scope') { add(`Tried to scan ${id.slice(6)}, which is out of scope. (The scanner refused.)`); continue; }
      if (k === 'file' && e.op === 'restore') { add(`Restored ${id.slice(5)} from Previous Versions.`); continue; }
      if (k === 'evt') { add(`Cleared ${n}. (That deletes evidence!)`); continue; }
      if (k === 'pc') {
        if (b === 'crash') add(`Ended ${e.d} on ${a}, and the PC crashed and restarted.`);
        else if (b === 'proc') add(`Ended ${e.d} on ${a} in Task Manager.`);
        else if (b === 'startup') add(`${e.op === 'disable' ? 'Disabled' : 'Enabled'} the startup app "${e.d}" on ${a}.`);
        else if (b === 'app') add(`Uninstalled ${e.d} from ${a}.`);
        else if (b === 'rtp') add(`Turned ${e.op === 'enable' ? 'on' : 'off'} Real-time protection on ${a}.`);
        else if (b === 'scan') add(`Ran a ${String(e.d).toLowerCase()} on ${a}.`);
        else if (b === 'threat') add(`${e.op === 'quarantine' ? 'Quarantined' : e.op === 'remove' ? 'Removed' : e.op === 'allow' ? 'Allowed' : 'Restored'} ${e.d} on ${a}.`);
        else if (b === 'svc') add(e.op === 'set' ? `Set ${String(e.d).replace(': startup type', "'s startup type to")} on ${a}.` : e.op === 'delete' ? `Removed ${e.d} from ${a} (with its app).` : `${{ start: 'Started', stop: 'Stopped', restart: 'Restarted' }[e.op] || 'Changed'} the ${e.d} service on ${a}.`);
        else if (b === 'printjob') add(`${{ cancel: 'Cancelled', pause: 'Paused', resume: 'Resumed' }[e.op] || 'Changed'} the print job "${e.d}" on ${a}.`);
        else add(`Changed ${n}.`);
        continue;
      }
      add(`Changed ${n}.`);
    }
    for (const [key, v] of Object.entries(grouped)) {
      if (key.startsWith('purge:')) add(`Removed "${key.slice(6)}" from ${v.length} mailbox${v.length === 1 ? '' : 'es'}.`);
      else add(v.length > 2 ? `Deleted ${v.length} files from ${key.slice(5)} (like ${v[0]}).` : `Deleted ${v.join(' and ')} from ${key.slice(5)}.`);
    }
    if (t.kind === 'walk') { for (const s of t.spots) if (ctx && ctx.walk && ctx.walk.found.includes(s.id)) add(s.opts.find(o => o.ok).label + '.'); }
    if (t.kind === 'call') add('Didn\'t reset anything for an unverified caller. Followed the safe steps.');
    if (t.term && window.KALI) {
      const rd = log.filter(e => e.op === 'read' && String(e.id).startsWith('kali:'));
      const ids = new Set(rd.map(e => String(e.id)));
      if (ids.has('kali:sweep')) add('On Kali: swept the office network with nmap.');
      const scans = [...ids].filter(i => i.startsWith('kali:scan:')).map(i => i.slice(10));
      if (scans.length) add(`On Kali: scanned ${scans.length > 3 ? scans.length + ' devices' : scans.join(', ')} with nmap.`);
      const hashed = rd.filter(e => String(e.id).startsWith('kali:file:') && /^(sha|md5)/.test(e.d || '')).map(e => KALI.baseOf(String(e.id).slice(10)));
      if (hashed.length) add(`On Kali: checked the hash of ${[...new Set(hashed)].slice(0, 3).join(', ')}.`);
      if ([...ids].some(i => i.startsWith('kali:pcap:'))) add('On Kali: read the packet capture with tcpdump.');
      const dns = [...ids].filter(i => i.startsWith('kali:dns:')).map(i => i.slice(9));
      if (dns.length) add(`On Kali: looked up ${dns.slice(0, 3).join(', ')}.`);
      if (!did.length) add('Investigated on Kali without changing anything.');
    }
    if (t.side) {
      const rd = log.filter(e => e.op === 'read' && e.by !== 'check');
      const ws = rd.filter(e => e.id === 'wifi:scan').length, vs = rd.filter(e => e.id === 'vuln:scan');
      if (ws) add(`Scanned the air with the Wi-Fi Analyzer${ws > 1 ? ` (${ws} times)` : ''}.`);
      if (vs.length) add(`Ran ${vs.length > 1 ? vs.length + ' vulnerability scans' : 'a vulnerability scan'} of the office${vs.some(e => /cred/.test(e.d || '')) ? ', with credentials' : ''}${vs.some(e => /web/.test(e.d || '')) ? ' and web checks' : ''}.`);
      const fr = [...new Set(rd.filter(e => String(e.id).startsWith('vuln:finding:')).map(e => String(e.id).slice(13)))].map(k2 => window.TOOLS && TOOLS.checkByKey(k2)).filter(Boolean);
      if (fr.length) add(`Read the details of ${fr.length > 2 ? fr.length + ' findings' : fr.map(c => `"${c.title}"`).join(' and ')}.`);
      const tl = [...new Set(rd.filter(e => String(e.id).startsWith('intel:lookup:')).map(e => String(e.id).slice(13)))];
      const hq = rd.filter(e => e.id === 'hunt:query');
      if (hq.length) add(`Ran ${hq.length} Advanced hunting quer${hq.length === 1 ? 'y' : 'ies'} (${[...new Set(hq.map(e => e.d))].join(', ')}).`);
      if (tl.length) add(`Looked up ${tl.length > 3 ? tl.length + ' indicators' : tl.map(v => /^[0-9a-f]{64}$/.test(v) ? 'a file hash' : v).join(', ')} in Threat Intelligence.`);
    }
    const mods = log.filter(e => e.op !== 'read' && e.op !== 'peek');
    const lastMod = mods.length ? Math.max(...mods.map(e => e.t)) : 0;
    const checked = [...new Set(log.filter(e => e.op === 'read' && e.t >= lastMod).map(e => label(w, e.id)))].slice(0, 4);
    const found = (t.findings || []).map((f, i) => ctx && ctx.answers && ctx.answers[i] === f.a ? `${f.q} ${f.opts[f.a]}` : null).filter(Boolean);
    return { did, checked, found };
  }

  // Things you'd otherwise type, as one-click chips: account names, OU paths, IPs...
  function chipsFor(t, w) {
    const out = [];
    const add = s => { if (s && !out.includes(s)) out.push(s); };
    for (const x of t.chips || []) add(x);
    const ps = (t.lesson && t.lesson.ps || []).join('\n');
    // Only names the ticket or its guide actually uses, so a chip is never a wrong hint.
    const said = ((t.need || []).join(' ') + ' ' + ps).toLowerCase();
    for (const id of targetsOf(t, w)) {
      if (id.endsWith('*') || /^(fw|gpo|mail|block|mrule|dev|alert|file|pc|evt):/.test(id)) continue;
      const o = A.byId(w, id);
      if (!o) { if (/^[a-z][a-z0-9.-]+$/.test(id) && said.includes(id)) add(id); continue; }
      const name = o.type === 'user' ? o.sam : o.name;
      if (o.type !== 'user' && !said.includes(String(name).toLowerCase())) continue;
      add(name);
    }
    for (const m of ps.matchAll(/'((?:OU|CN)=[^']+)'/g)) add(m[1]);
    for (const m of ps.matchAll(/ConvertTo-SecureString '([^']+)'/g)) add(m[1]);
    return out.slice(0, 10);
  }
  // The read-only commands "Check my work" runs for you.
  const isCodeLine = c => /^(\$|[A-Z][a-z]+-[A-Z]|gpupdate)/.test(c);
  function quickFor(t) { return t.quick || (t.lesson && t.lesson.check || []).filter(isCodeLine); }
  // The job you have while doing ticket i (and what you get promoted to at the end).
  const chap = n => CHAPTERS.find(c => c.n === n) || CHAPTERS[n - 1];
  function jobAt(i) { const t = LIST[i]; return t ? chap(t.ch).job : 'Security Architect'; }

  // Helpers the side job packs share.
  const H = { A, OU, SEC, U, G, C, inGroup, groupsOf, same, pcOf, pcSummary, threat, gone, freshPwd, setPwd, toolLog, klog, kfile, kread, kports, KITCHEN, SPROUT, HOUR, KH, today, DN };
  // A whole chapter from its own file: TICKETS.addChapter({ n, name, blurb, sticker, job, art }, [tickets], { job: JOBS entry, apps: [DC01 app ids], pcApps: [...], guides: [...] }).
  // Tickets keep chapter order (a stable sort by ch), so existing saves' ticket numbers never move.
  const STICKER_ART = {}, CH_APPS = {}, PC_APPS = {}, GUIDES = [];
  function addChapter(ch, tickets, opt) {
    opt = opt || {};
    const ci = CHAPTERS.findIndex(c => c.n === ch.n);
    if (ci >= 0) CHAPTERS[ci] = ch; else CHAPTERS.push(ch);
    CHAPTERS.sort((a, b) => a.n - b.n);
    for (const t of tickets) { t.ch = ch.n; const i = LIST.findIndex(x => x.id === t.id); if (i >= 0) LIST[i] = t; else LIST.push(t); }
    LIST.sort((a, b) => a.ch - b.ch);
    if (ch.art) STICKER_ART[ch.sticker] = ch.art;
    if (opt.job && !JOBS[ch.job]) JOBS[ch.job] = opt.job;
    for (const a of opt.apps || []) CH_APPS[a] = tickets[0].id;
    for (const a of opt.pcApps || []) PC_APPS[a] = tickets[0].id;
    for (const g of opt.guides || []) { const i = GUIDES.findIndex(x => x.id === g.id); if (i >= 0) GUIDES[i] = g; else GUIDES.push(g); }
  }
  window.TICKETS = { CHAPTERS, LIST, JOBS, SIDE, sideById, sideWorld, worldFor, sandbox, grade, today, noteFor, chipsFor, quickFor, jobAt, label, idx,
    addSide, addLabel: f => LABELS.push(f), addNote: f => NOTES.push(f), H, addChapter, chap, STICKER_ART, CH_APPS, PC_APPS, GUIDES };
})();
