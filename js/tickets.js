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

  const CHAPTERS = [
    { n: 1, name: 'First day sprinkles', blurb: 'Lockouts, passwords and promotions', sticker: 'cupcake' },
    { n: 2, name: 'New friends', blurb: 'Onboarding and giving access', sticker: 'ribbon' },
    { n: 3, name: 'Tidy burrow', blurb: 'Goodbyes and security checks', sticker: 'broom' },
    { n: 4, name: 'Gadget garden', blurb: 'Computers live in AD too', sticker: 'laptop' },
  ];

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
  ];

  // Build the server for ticket i: fresh seed, every earlier ticket's fix, then this ticket's problem.
  function worldFor(i) {
    const w = A.seed();
    for (let j = 0; j < i && j < LIST.length; j++) LIST[j].after.call(LIST[j], w);
    if (LIST[i]) LIST[i].setup.call(LIST[i], w);
    w.log = [];
    return w;
  }
  function sandbox() { const w = worldFor(LIST.length); return w; }

  function grade(t, w, ctx) {
    const items = t.checks.map(c => {
      let ok = false; try { ok = !!c.test(w, ctx); } catch (e) { ok = false; }
      return { ok, label: c.label, fail: typeof c.fail === 'function' ? c.fail(w, ctx) : c.fail };
    });
    const fixed = items.every(i => i.ok);
    const log = w.log.filter(e => e.t >= ctx.start);
    const mods = log.filter(e => e.op !== 'read' && e.op !== 'peek');
    const lastMod = mods.length ? Math.max(...mods.map(e => e.t)) : 0;
    const verified = fixed && (t.verify || []).every(id => log.some(e => e.id === id && e.t >= lastMod && (e.op === 'read' || (t.peekCounts && e.op === 'peek'))));
    const touched = [...new Set(mods.map(e => e.id))];
    const extra = touched.filter(id => !(t.targets || []).includes(id));
    const extraNames = extra.map(id => { const o = A.byId(w, id); return o ? o.name : id.replace(/^[gc]:/, ''); });
    const notes = (t.notes || []).filter(n => { try { return n.test(w, ctx); } catch (e) { return false; } }).map(n => n.msg);
    return { fixed, items, verified, tidy: fixed && extra.length === 0, extraNames, notes };
  }

  window.TICKETS = { CHAPTERS, LIST, worldFor, sandbox, grade, today };
})();
