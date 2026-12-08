// ch/ch13.js: Chapter 13 "Cloud kitchen". Mochi Co.'s accounts also live in the cloud, in Microsoft Entra ID.
// You're a Cloud Administrator now: t37 a lost phone (MFA methods, revoke sessions), t38 a password spray through
// legacy authentication (Conditional Access), t39 a sneaky app with permission to read and send mail (consent phishing).
// Played in the Microsoft Entra admin center (js/apps/entra.js) or with Microsoft Graph PowerShell (js/entra.js).
(function () {
  'use strict';
  const TK = window.TICKETS, H = TK.H, U = H.U;
  const E = () => window.ENTRA;
  const DAY = 86400000, HOUR = 3600000, MIN = 60000;
  const since = c => (c && c.start) || 0;
  const read = (w, id) => H.SEC.read(w, id, 'check');
  const when = t => t ? new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'never';

  const ART = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fff" stroke="#4a3352" stroke-width="3"/><path d="M20 44a8 8 0 010-16 11 11 0 0121-4 8 8 0 0110 8 6 6 0 01-1 12z" fill="#c9f1ff" stroke="#4a3352" stroke-width="2.5" stroke-linejoin="round"/><rect x="26.5" y="33" width="11" height="9" rx="2" fill="#ffd77a" stroke="#4a3352" stroke-width="2"/><path d="M29 33v-2.5a3 3 0 016 0V33" fill="none" stroke="#4a3352" stroke-width="2"/></svg>';

  // ---------------- shared bits ----------------
  const LOST = E().guid('ma:hnutmeg:iphone12'), NEWPHONE = E().guid('ma:hnutmeg:iphone16');
  const RSP = E().guid('sp:Recipe Sync Pro');
  const MFA_ALL = E().guid('ca:mfa-all'), MFA_ADMINS = E().guid('ca:mfa-admins');
  const SPRAY_IP = '203.0.113.66';
  const ADDR = sam => sam + '@' + E().DOMAIN;
  const verdict = ev => ev.blocked ? 'Blocked' : ev.mfa ? 'Needs MFA' : 'Password only (no MFA!)';
  // Is this user still asked for MFA in a browser and in the Office apps?
  function mfaCovered(w, sam) {
    const e = E();
    return ['browser', 'mobileAppsAndDesktopClients'].every(ct => { const ev = e.evaluate(w, sam, ct); return ev.mfa && !ev.blocked; });
  }
  function mfaFail(w, sam) {
    const e = E(), p = e.policy(w, MFA_ALL), name = e.dname(w, sam).split(' ')[0];
    if (!p) return `You deleted "Require MFA for all users"! Now ${name} signs in with just a password. Make it again: All users, except Break Glass, require MFA.`;
    if (p.state !== 'enabled') return `"Require MFA for all users" is ${e.STATES[p.state]}, so ${name} signs in with just a password. Set Enable policy back to On.`;
    const u = e.user(w, sam);
    if (u && p.users.exclude.includes(u.id)) return `${name} is excluded from "Require MFA for all users", so a password is enough to get in. Take ${name} out of Users > Exclude.`;
    if (e.evaluate(w, sam, 'browser').blocked) return `${name} can't sign in from a browser at all now. Only block the old sign-ins (Exchange ActiveSync and Other clients).`;
    return `${name} doesn't need MFA in a browser or the Office apps any more. Check "Require MFA for all users".`;
  }

  // ---------------- scenarios ----------------
  function hazelProblem(w) {
    const e = E(); e.ensure(w);
    const s = e.st(w, 'hnutmeg'), now = Date.now();
    s.methods = [{ id: e.PWD_METHOD, type: 'password', created: now - 400 * DAY },
      { id: LOST, type: 'authenticator', name: 'iPhone 12', created: now - 380 * DAY },
      { id: e.PHONE_IDS.mobile, type: 'phone', phone: '+1 5550124', phoneType: 'mobile', created: now - 380 * DAY }];
    s.rereg = false; s.revokedAt = 0;
    const phone = { sam: 'hnutmeg', app: 'Outlook Mobile', client: 'Mobile Apps and Desktop clients', os: 'iOS 17.6 (iPhone 12)', ip: '198.51.100.64', loc: 'Mochi Town, US (mobile network)' };
    e.addSignin(w, Object.assign({}, phone, { ago: 21 * HOUR, mfa: 'Previously satisfied' }));
    for (const h of [17, 13, 9.5, 5, 1.5]) e.addSignin(w, Object.assign({}, phone, { ago: h * HOUR, inter: false, mfa: 'Previously satisfied' }));
    e.addSignin(w, { sam: 'hnutmeg', ago: 58 * MIN, app: 'OfficeHome', client: 'Browser', os: 'Windows 10', code: 50074 });
    e.addSignin(w, { sam: 'hnutmeg', ago: 55 * MIN, app: 'OfficeHome', client: 'Browser', os: 'Windows 10', code: 500121, mfa: 'Mobile app notification (sent to iPhone 12, no answer)' });
    e.addSignin(w, { sam: 'hnutmeg', ago: 41 * MIN, app: 'Mochi POS', client: 'Browser', os: 'Windows 10', code: 500121, mfa: 'Mobile app notification (sent to iPhone 12, no answer)' });
  }
  function hazelFixed(w) {
    const e = E(); e.ensure(w);
    const s = e.st(w, 'hnutmeg');
    s.methods = s.methods.filter(m => m.id !== LOST);
    if (!s.methods.some(m => m.id === NEWPHONE)) s.methods.push({ id: NEWPHONE, type: 'authenticator', name: 'iPhone 16', created: Date.now() - 2 * HOUR });
    s.revokedAt = Date.now() - 3 * HOUR;
  }
  const SPRAYED = ['mmallow', 'kbyteworth', 'dbao', 'snibbles', 'jjellybean', 'bhopkins', 'bhoneypaw', 'cchurro', 'mwhiskers', 'pribbitson', 'llatte', 'hnutmeg', 'zsprinkle', 'it-admin'];
  function sprayProblem(w) {
    const e = E(); e.ensure(w);
    // Last night, a little after 3 AM (at least 4 hours ago).
    const now = Date.now(), d = new Date(now); d.setHours(3, 2, 0, 0);
    let T = +d; if (T > now - 4 * HOUR) T -= DAY;
    const admins = e.policy(w, MFA_ADMINS);
    if (admins) { admins.state = 'disabled'; admins.modified = now - 92 * DAY; }
    e.audit(w, { t: now - 92 * DAY, svc: 'Conditional Access', cat: 'Policy', act: 'Update conditional access policy', by: ADDR('kbyteworth'), target: 'Require MFA for admins',
      detail: 'state On -> Off. Note: "Turning this off for an hour while the new POS installs. -Kiwi"' });
    const att = { app: 'Office 365 Exchange Online', client: 'IMAP4', ip: SPRAY_IP, loc: 'Unknown (hosting provider)', os: '', browser: '' };
    SPRAYED.forEach((sam, i) => e.addSignin(w, Object.assign({}, att, { sam, t: T + i * 64000, code: 50126 })));
    e.addSignin(w, Object.assign({}, att, { sam: 'ttaro', t: T + 15 * MIN, auth: 'Single-factor authentication' }));
    for (const m of [17, 95, 300, 610]) if (T + m * MIN < now - 10 * MIN) e.addSignin(w, Object.assign({}, att, { sam: 'ttaro', t: T + m * MIN, inter: false, auth: 'Single-factor authentication' }));
  }
  function sprayFixed(w) {
    const e = E(); e.ensure(w);
    if (!e.policyByName(w, 'Block legacy authentication')) {
      e.addPolicyRaw(w, { name: 'Block legacy authentication', state: 'enabled', users: { include: ['All'], exclude: [e.bgId()] }, clientAppTypes: ['exchangeActiveSync', 'other'], grant: { controls: ['block'] }, created: Date.now() - 2 * HOUR });
    }
    const a = e.policy(w, MFA_ADMINS); if (a) a.state = 'enabled';
    H.setPwd(w, 'ttaro', 'Matcha-Moon-2938!');
    e.st(w, 'ttaro').revokedAt = Date.now() - HOUR;
  }
  const RSP_SCOPE = 'Mail.Read Mail.Send offline_access User.Read';
  function consentProblem(w) {
    const e = E(); e.ensure(w);
    const now = Date.now();
    e.addApp(w, { id: RSP, name: 'Recipe Sync Pro', publisher: 'Recipe Sync Pro', verified: false, home: 'https://recipesync-pro.example', ago: 6 * DAY, color: '#c2255c',
      about: 'Says it "syncs your favorite recipes across all your devices".' });
    e.addGrant(w, { app: RSP, sam: 'ndashwood', scope: RSP_SCOPE, ago: 6 * DAY });
    e.addGrant(w, { app: RSP, sam: 'tcrumble', scope: RSP_SCOPE, ago: 5 * DAY - 3 * HOUR });
    e.consent(w).user = 'legacy';
    const det = 'ConsentType: Principal (only for themselves). Permissions: ' + RSP_SCOPE + '. Publisher: not verified.';
    e.audit(w, { t: now - 6 * DAY - 2 * MIN, svc: 'Core Directory', cat: 'ApplicationManagement', act: 'Add service principal', by: ADDR('ndashwood'), target: 'Recipe Sync Pro', detail: 'Added when a user consented' });
    e.audit(w, { t: now - 6 * DAY - MIN, svc: 'Core Directory', cat: 'ApplicationManagement', act: 'Add delegated permission grant', by: ADDR('ndashwood'), target: 'Recipe Sync Pro', detail: RSP_SCOPE });
    e.audit(w, { t: now - 6 * DAY, svc: 'Core Directory', cat: 'ApplicationManagement', act: 'Consent to application', by: ADDR('ndashwood'), target: 'Recipe Sync Pro', detail: det });
    e.audit(w, { t: now - 5 * DAY - 3 * HOUR - MIN, svc: 'Core Directory', cat: 'ApplicationManagement', act: 'Add delegated permission grant', by: ADDR('tcrumble'), target: 'Recipe Sync Pro', detail: RSP_SCOPE });
    e.audit(w, { t: now - 5 * DAY - 3 * HOUR, svc: 'Core Directory', cat: 'ApplicationManagement', act: 'Consent to application', by: ADDR('tcrumble'), target: 'Recipe Sync Pro', detail: det });
    e.addSignin(w, { sam: 'ndashwood', t: now - 6 * DAY - 3 * MIN, app: 'Recipe Sync Pro', client: 'Browser', os: 'Android 14', browser: 'Chrome Mobile 131', ip: '198.51.100.61', loc: 'Mochi Town, US (mobile network)', mfa: 'Mobile app notification' });
    e.addSignin(w, { sam: 'tcrumble', t: now - 5 * DAY - 3 * HOUR - 2 * MIN, app: 'Recipe Sync Pro', client: 'Browser', os: 'Windows 10', mfa: 'Mobile app notification' });
    const bot = { app: 'Recipe Sync Pro', client: 'Mobile Apps and Desktop clients', os: '', browser: '', ip: '192.0.2.44', loc: 'Unknown (hosting provider)', inter: false, mfa: 'Previously satisfied' };
    for (const h of [70, 40, 22, 9, 2]) e.addSignin(w, Object.assign({}, bot, { sam: 'ndashwood', ago: h * HOUR }));
    for (const h of [30, 6]) e.addSignin(w, Object.assign({}, bot, { sam: 'tcrumble', ago: h * HOUR }));
  }
  function consentFixed(w) {
    const e = E(); e.ensure(w);
    w.entra.apps = w.entra.apps.filter(a => a.id !== RSP);
    w.entra.grants = w.entra.grants.filter(g => g.app !== RSP);
    e.consent(w).user = 'low';
    for (const sam of ['ndashwood', 'tcrumble']) e.st(w, sam).revokedAt = Date.now() - HOUR;
  }

  // ---------------- the tickets ----------------
  const t37 = {
    id: 't37', ch: 13, num: 1037, npc: 'hazel', title: 'Hazel got a new phone',
    from: 'Hazel Nutmeg (hnutmeg), Front Counter',
    body: 'I lost my phone on the bus last night, so I got a new one (same number). Now the front counter PC keeps asking me to approve the sign-in on my OLD phone! Can you fix it? Or just switch MFA off for me? Pleeease? Oh, and can you add my roommate\'s number too (555-0199), so she can approve for me next time?',
    need: ['Open the Microsoft Entra admin center (on DC01\'s desktop) and find Hazel Nutmeg in Users.',
      'Read her sign-in logs, the Non-interactive tab too: is anything still using her account from the lost phone?',
      'In Authentication methods, delete the Microsoft Authenticator on the lost iPhone 12. Her phone number (555-0124) moved to her new phone, so it can stay.',
      'Revoke her sessions, so the lost phone is signed out everywhere.',
      'Only Hazel\'s own phone may approve her sign-ins, and she still needs MFA.'],
    intro: ['Hiii! Okay so. Don\'t laugh.', 'I left my phone on the number 9 bus last night. Gone. Bye-bye phone.', 'I got a new one this morning, same number and everything! But the front counter PC keeps saying "Approve sign-in request" and sends it to my OLD phone.',
      'Can you fix it? Or... just switch the MFA thing off for me? It\'s sooo annoying.', 'Ooh, and add my roommate\'s number too, 555-0199! Then she can approve for me when I forget my phone. Smart, right?'],
    waiting: ['Is my old phone out of my account yet? The till keeps nagging me!', 'Kiwi says to look at my sign-in logs. Even the non-interactive ones. Whatever those are!'],
    thanks: ['It worked! I signed in with a text code to my number, then set up the Authenticator app on my new phone myself. Easy!', 'And Kiwi says the bus phone can\'t read my email any more. Phew. Sorry about the roommate idea. I get it now: MFA is only MFA if it\'s mine.'],
    lesson: {
      title: 'A lost phone: take its MFA away, and sign it out',
      why: ['MFA (multifactor authentication) means a password plus something you have, like the Microsoft Authenticator app on your phone. When a phone is lost, its Authenticator must go, so whoever finds it can\'t approve sign-ins.',
        'Deleting the method doesn\'t sign the lost phone out, though. When Hazel signed in to Outlook on it, Outlook got a refresh token, and it quietly swaps that for fresh access every hour or so. Those are the Non-interactive sign-ins. Revoke sessions makes every refresh token stop working, everywhere.',
        'Don\'t switch MFA off to stop the nagging, and never add someone else\'s phone: MFA only protects an account if the second step belongs to that person alone.',
        'Hazel came to your desk, so you know it\'s her. When someone phones or emails, call them back on the number HR has on file before you change their MFA. Attackers call help desks pretending they "lost their phone": that\'s how some famous breaches started.'],
      words: [['MFA', 'Multifactor authentication: a password plus a second proof, like an app approval, a text code or a security key.'], ['Authentication methods', 'The ways a user can prove who they are: password, Microsoft Authenticator, phone number, security key.'],
        ['Refresh token', 'What an app keeps after you sign in, so it can get new access for days without asking you again.'], ['Revoke sessions', 'Makes every refresh token for that user stop working. Every device has to sign in again, with MFA.'],
        ['Non-interactive sign-in', 'A sign-in an app does by itself in the background, using a refresh token.']],
      guiLabel: 'Microsoft Entra admin center', guiApp: 'entra',
      gui: ['Open Microsoft Entra admin center on DC01\'s desktop. Go to Users > All users and click Hazel Nutmeg.',
        'Open Sign-in logs on her page and switch to User sign-ins (non-interactive). What kept signing in after she lost the phone?',
        'Open Authentication methods. Next to "Microsoft Authenticator: iPhone 12", press ... > Delete.',
        'Keep her phone number (+1 5550124): it\'s hers, and it\'s on the new phone. Don\'t add her roommate\'s.',
        'Go back to Overview and press Revoke sessions.',
        'Check Protection > Conditional Access: "Require MFA for all users" is still On, and only the break-glass account is excluded.'],
      ps: ['# Sign in to Microsoft Graph',
        "Connect-MgGraph -Scopes 'UserAuthenticationMethod.ReadWrite.All','User.ReadWrite.All','AuditLog.Read.All'",
        '# What is signing in as Hazel? Look at IsInteractive, AppDisplayName and DeviceDetail',
        "Get-MgAuditLogSignIn -Filter \"userPrincipalName eq 'hnutmeg@mochico.onmicrosoft.com'\" | Format-List CreatedDateTime,AppDisplayName,IsInteractive,DeviceDetail,ErrorCode",
        '# Delete the Authenticator on the lost iPhone 12',
        "Get-MgUserAuthenticationMicrosoftAuthenticatorMethod -UserId hnutmeg@mochico.onmicrosoft.com | Where-Object DisplayName -eq 'iPhone 12' | Remove-MgUserAuthenticationMicrosoftAuthenticatorMethod",
        '# Sign the lost phone out everywhere',
        'Revoke-MgUserSignInSession -UserId hnutmeg@mochico.onmicrosoft.com'],
      check: ['Get-MgUserAuthenticationMethod -UserId hnutmeg@mochico.onmicrosoft.com', 'Only her password and her own phone number are left. No iPhone 12, and no 555-0199.'],
      note: 'In real life Hazel now signs in with a text code to her number and adds the Authenticator app on her new phone herself, at mysignins.microsoft.com > Security info. You never need to know her password.',
    },
    findings: [
      { q: 'What was still using Hazel\'s account after she lost the phone?', opts: ['The front counter PC', 'Outlook on the lost iPhone 12, signing in by itself all night', 'Nothing. A lost phone signs itself out'], a: 1,
        why: 'The non-interactive sign-ins show Outlook Mobile on the iPhone 12 refreshing its token at night. Deleting the Authenticator doesn\'t stop that. Revoking sessions does.' },
      { q: 'If someone phoned asking for an MFA reset, how would you check it\'s really them?', opts: ['Call them back on the number they just gave you', 'Reset it fast: they sound stressed', 'Call them back on the number in their HR record (Hazel\'s is 555-0124)'], a: 2,
        why: 'A caller can give you any number. The one HR has on file (it\'s in AD and Entra too) is the real person\'s.' },
    ],
    setup(w) { hazelProblem(w); }, after(w) { hazelFixed(w); },
    checks: [
      { label: 'The lost iPhone 12 can\'t approve sign-ins', test: w => !E().methods(w, 'hnutmeg').some(m => m.id === LOST),
        fail: 'The Microsoft Authenticator on the lost iPhone 12 is still registered, so whoever finds the phone could approve sign-ins. Delete it in Authentication methods.' },
      { label: 'The lost phone is signed out everywhere', test: (w, c) => E().revokedSince(w, 'hnutmeg', since(c)),
        fail: 'Outlook on the lost phone is still signed in: it keeps refreshing its token in the background. Open Hazel\'s Overview and press Revoke sessions.' },
      { label: 'Only Hazel\'s own phone can approve her sign-ins', test: w => E().methods(w, 'hnutmeg').every(m => m.type !== 'phone' || /5550124$/.test(m.phone.replace(/\D/g, ''))),
        fail: 'A phone number that isn\'t Hazel\'s can approve her sign-ins. Her roommate could get in! Delete it: MFA has to be hers alone.' },
      { label: 'Hazel still needs MFA to sign in', test: w => mfaCovered(w, 'hnutmeg'), fail: w => mfaFail(w, 'hnutmeg') },
      { label: 'Hazel\'s account is still on', test: w => !!U(w, 'hnutmeg') && U(w, 'hnutmeg').enabled, fail: 'Hazel\'s account is disabled now. She only lost a phone! Turn it back on in AD Users and Computers.' },
    ],
    targets: ['entra:user:hnutmeg*'], verify: ['entra:methods:hnutmeg'],
    quickFn: w => {
      const e = E(); read(w, 'entra:methods:hnutmeg');
      const s = e.st(w, 'hnutmeg');
      return ['Hazel Nutmeg in Entra ID right now:', '   Sign-in methods: ' + e.methods(w, 'hnutmeg').map(e.methodText).join(', '),
        `   Sessions last revoked: ${when(s.revokedAt)}`, `   Signing in from a browser: ${verdict(e.evaluate(w, 'hnutmeg', 'browser'))}`];
    },
    chips: ['hnutmeg@mochico.onmicrosoft.com', 'iPhone 12'],
  };

  const t38 = {
    id: 't38', ch: 13, num: 1038, npc: 'saffron', title: 'Password spray on the cloud',
    from: 'Saffron Whiskerton, SOC Lead',
    body: 'Overnight someone tried a password on lots of our cloud accounts, and on one of them it worked. The sign-in says "single-factor": MFA never asked! Find out how they got past MFA, shut that door for everyone, and lock down the account they got into.',
    need: ['In Microsoft Entra admin center > Sign-in logs, find the spray: many failures from one IP address, then a success. Which account? Which client app?',
      'Make a Conditional Access policy that blocks legacy authentication (Exchange ActiveSync clients and Other clients) for All users. Exclude the break-glass account. Turn it On, not Report-only.',
      'Normal sign-ins must keep working: browsers and the Office apps still just need MFA. Try the What If tool.',
      '"Require MFA for admins" is Off. Find out why in the audit logs, then switch it back On.',
      'Give the account they got into a new password, and revoke its sessions.'],
    intro: ['Evening. Saffron, from the SOC.', 'At 3 AM our alerts lit up: someone tried one password against lots of our cloud accounts. A password spray.', 'Most tries failed. One worked. And the sign-in says "single-factor". MFA never even asked!',
      'Find the hole, close it for everyone, and lock down the account they got into. Start with the Entra sign-in logs.'],
    waiting: ['Found how they skipped MFA? Look at the Client app column in the sign-in logs.', 'Remember: Report-only only writes things down. It doesn\'t stop anyone.'],
    thanks: ['The old-protocol door is shut for everyone, and the admin MFA policy is back on. Nicely done.', 'Kiwi went very quiet when I showed him that audit entry. "Just for an hour," he said. Ninety-two days ago.'],
    lesson: {
      title: 'Shut the legacy door with Conditional Access',
      why: ['A password spray tries one or two common passwords against many accounts, slowly, so no single account locks out. In the sign-in logs it looks like lots of failures (error 50126, wrong password) from one IP address, across many users.',
        'This one got in with IMAP4, an old mail protocol. Old protocols like IMAP, POP, SMTP and Exchange ActiveSync are called legacy authentication: they can only send a password, so they can\'t do MFA. Our "Require MFA for all users" policy only covered browsers and modern apps, so the old door was wide open.',
        'Conditional Access policies are if-then rules: IF these users sign in to these apps with these client apps, THEN block them, or require MFA. Microsoft recommends blocking legacy authentication for everyone. Leave your break-glass account out of every policy, so one mistake can never lock all the admins out.',
        'Report-only mode just records what a policy would do. It\'s good for testing, but it stops nothing, and the attacker is already inside. The What If tool shows what a policy will do to any user before it bites.'],
      words: [['Password spray', 'Trying a few common passwords against many accounts, slowly, to dodge lockouts.'], ['Legacy authentication', 'Old sign-in protocols (IMAP, POP, SMTP, ActiveSync) that only send a password. No MFA possible.'],
        ['Conditional Access', 'Entra\'s if-then rules for sign-ins: who, to what, with which client app, then block or require MFA.'], ['Break-glass account', 'An emergency admin account left out of every policy and kept somewhere safe, for when everything else fails.'],
        ['Report-only', 'A policy state that only records what the policy would do, without doing it.']],
      guiLabel: 'Microsoft Entra admin center', guiApp: 'entra',
      gui: ['Open Microsoft Entra admin center > Monitoring > Sign-in logs. Look at last night: many failures from one IP address, then a success. Note the user and the Client app.',
        'Protection > Conditional Access > + New policy. Name it Block legacy authentication.',
        'Users: Include All users. Exclude Break Glass (emergency access).',
        'Target resources: All resources. Client apps: Configure Yes, and tick only Exchange ActiveSync clients and Other clients.',
        'Grant: Block access. Enable policy: On. Press Create.',
        'Monitoring > Audit logs: who turned "Require MFA for admins" Off? Then open that policy, set Enable policy to On, and Save.',
        'What If: Mocha Whiskers in a Browser should get "Require multifactor authentication". Taro with Other clients should be blocked.',
        'Users > Taro Puff: Reset password, then Revoke sessions.'],
      ps: ['# Sign in',
        "Connect-MgGraph -Scopes 'Policy.ReadWrite.ConditionalAccess','Policy.Read.All','User.ReadWrite.All','AuditLog.Read.All'",
        '# The spray: failed sign-ins (wrong password), grouped by IP address',
        'Get-MgAuditLogSignIn -Filter "status/errorCode eq 50126" | Group-Object IPAddress',
        '# What worked from that address, and with which client app?',
        "Get-MgAuditLogSignIn -Filter \"ipAddress eq '203.0.113.66' and status/errorCode eq 0\" | Format-List UserPrincipalName,ClientAppUsed,AuthenticationRequirement,ConditionalAccessStatus",
        '# Block legacy authentication for everyone except break-glass',
        '$bg = Get-MgUser -UserId breakglass@mochico.onmicrosoft.com',
        "New-MgIdentityConditionalAccessPolicy -BodyParameter @{ displayName = 'Block legacy authentication'; state = 'enabled'; conditions = @{ users = @{ includeUsers = @('All'); excludeUsers = @($bg.Id) }; applications = @{ includeApplications = @('All') }; clientAppTypes = @('exchangeActiveSync','other') }; grantControls = @{ operator = 'OR'; builtInControls = @('block') } }",
        '# Who switched the admin policy off? Then switch it back on',
        "Get-MgAuditLogDirectoryAudit -Filter \"activityDisplayName eq 'Update conditional access policy'\" | Format-List",
        "$p = Get-MgIdentityConditionalAccessPolicy -Filter \"displayName eq 'Require MFA for admins'\"",
        'Update-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId $p.Id -State enabled',
        '# A new password for the account they got into (in AD, and it syncs up), then sign it out everywhere',
        "Set-ADAccountPassword ttaro -Reset -NewPassword (ConvertTo-SecureString 'Matcha-Moon-2938!' -AsPlainText -Force)",
        'Revoke-MgUserSignInSession -UserId ttaro@mochico.onmicrosoft.com'],
      check: ['Conditional Access > What If: Taro Puff with Other clients is blocked; Mocha Whiskers with Browser needs MFA.', 'Get-MgIdentityConditionalAccessPolicy'],
      note: 'In real life a new policy can take a few minutes to kick in, and Microsoft suggests a few days in Report-only first when nothing is on fire. Real tenants also alert on every break-glass sign-in, since it should almost never be used.',
    },
    findings: [
      { q: 'How did the attacker get past MFA?', opts: ['They guessed Taro\'s MFA code', 'They used IMAP4, an old mail protocol that can\'t do MFA, and no policy covered it', 'They stole a laptop from the office'], a: 1,
        why: 'The successful sign-in says Client app: IMAP4, Single-factor authentication, Conditional Access: Not applied. "Require MFA for all users" only covered browsers and modern apps.' },
      { q: 'Where did the spray come from?', opts: ['198.51.100.12', '10.0.0.10', '203.0.113.66'], a: 2,
        why: '203.0.113.66 tried account after account. 198.51.100.12 is our own office, and 10.0.0.10 is DC01 inside the network.' },
      { q: 'Why leave the break-glass account out of every policy?', opts: ['So one bad policy can never lock every admin out', 'Because it needs IMAP to work', 'Policies run faster with fewer users'], a: 0,
        why: 'If a policy goes wrong (say, it blocks everyone), the break-glass account can still sign in and fix it. Keep it safe and watch its sign-ins.' },
    ],
    setup(w) { sprayProblem(w); }, after(w) { sprayFixed(w); },
    checks: [
      { label: 'Old sign-ins (IMAP, POP, SMTP, ActiveSync) are blocked for everyone', test: w => {
        const e = E(), bg = e.bgId();
        return e.users(w).filter(u => u.id !== bg).every(u => e.evaluate(w, u, 'other').blocked && e.evaluate(w, u, 'exchangeActiveSync').blocked);
      }, fail: w => {
        const e = E(), bg = e.bgId();
        const open = e.users(w).filter(u => u.id !== bg && !(e.evaluate(w, u, 'other').blocked && e.evaluate(w, u, 'exchangeActiveSync').blocked));
        if (open.some(u => e.evaluate(w, u, 'other').reportBlocked)) return 'Your policy is Report-only: it only writes down what it would do. Set Enable policy to On.';
        if (open.length < e.users(w).length - 1) return `Old sign-ins are blocked for some people, but not for ${open.slice(0, 3).map(u => u.display).join(', ')}${open.length > 3 ? ' and others' : ''}. Include All users.`;
        return 'People can still sign in with IMAP and other old protocols, without MFA. Make a Conditional Access policy for All users that blocks Exchange ActiveSync clients and Other clients.';
      } },
      { label: 'The break-glass account is left out', test: w => { const e = E(), bg = e.user(w, 'breakglass'); return e.CLIENTS.every(([ct]) => !e.evaluate(w, bg, ct).blocked); },
        fail: 'A blocking policy catches the break-glass account. Exclude "Break Glass (emergency access)" (Users > Exclude), so a mistake can never lock every admin out.' },
      { label: '"Require MFA for admins" is On again', test: w => { const e = E(), p = e.policy(w, MFA_ADMINS); return !!p && p.state === 'enabled' && e.evaluate(w, 'it-admin', 'browser').applied.some(r => r.p === p); },
        fail: w => { const p = E().policy(w, MFA_ADMINS); return !p ? 'You deleted "Require MFA for admins"! Admins most of all need MFA. Make it again: Directory roles, Require MFA, On.' : `"Require MFA for admins" is ${E().STATES[p.state]}. Set Enable policy to On.`; } },
      { label: 'Normal sign-ins still work, with MFA', test: w => mfaCovered(w, 'mwhiskers'), fail: w => mfaFail(w, 'mwhiskers') },
      { label: 'Taro has a new password', test: (w, c) => H.freshPwd(w, 'ttaro', c), fail: 'The attacker knows Taro\'s password. Reset it (Entra: Users > Taro Puff > Reset password, or in AD Users and Computers).' },
      { label: 'Taro is signed out everywhere', test: (w, c) => E().revokedSince(w, 'ttaro', since(c)), fail: 'The attacker\'s mail program is still signed in as Taro. Revoke his sessions.' },
    ],
    targets: ['ca:*', 'ttaro', 'entra:user:ttaro*'], verify: ['entra:ca'],
    quickFn: w => {
      const e = E(); read(w, 'entra:ca');
      const rows = [['ttaro', 'other', 'Taro Puff, IMAP/POP/SMTP'], ['ttaro', 'exchangeActiveSync', 'Taro Puff, ActiveSync'], ['mwhiskers', 'browser', 'Mocha Whiskers, browser'], ['it-admin', 'browser', 'Mochi IT Admin, browser'], ['breakglass', 'other', 'Break Glass, any app']];
      return ['What If, right now:', ...rows.map(([s, ct, l]) => `   ${l.padEnd(28)} ${verdict(e.evaluate(w, s, ct))}`),
        'Policies: ' + e.policies(w).map(p => `${p.name} (${e.STATES[p.state]})`).join(', '),
        `Taro: password set ${when(U(w, 'ttaro') && U(w, 'ttaro').pwdSet)}, sessions revoked ${when(e.st(w, 'ttaro').revokedAt)}`];
    },
    chips: ['Block legacy authentication', '203.0.113.66', 'ttaro@mochico.onmicrosoft.com'],
  };

  const t39 = {
    id: 't39', ch: 13, num: 1039, npc: 'noodle', title: 'Emails I never sent',
    from: 'Noodle Dashwood (ndashwood), Delivery',
    body: 'Three customers asked me about a "free recipe book" link I emailed them. I never sent that! Last week I tried a recipe app called Recipe Sync Pro. It asked for some permissions and I pressed Accept. Toffee did too. Is that related?',
    need: ['In Microsoft Entra admin center > Enterprise applications, open Recipe Sync Pro. Who published it? What can it do, and for whom (Permissions)?',
      'Check Audit logs for "Consent to application": who let it in?',
      'Cut Recipe Sync Pro off: delete it, or disable it and revoke its permissions. Mochi POS and Delivery Routes are real: leave them alone.',
      'Stop it happening again: in Consent and permissions, don\'t let users say yes to any app any more.',
      'Revoke the sessions of everyone who said yes to it.'],
    intro: ['Um. Hi. So, three customers phoned me today.', 'They asked about the "free recipe book" link I emailed them. But I never emailed them!', 'Last week I tried a recipe app, Recipe Sync Pro. It showed a "Permissions requested" screen and I pressed Accept. I showed Toffee and she did it too.', 'Was that... bad?'],
    waiting: ['Is the recipe app gone yet? Customers keep calling me.', 'Saffron says it\'s called consent phishing. Sounds fancy. Feels bad.'],
    thanks: ['It\'s gone! And no more weird emails from me.', 'Toffee and I are reading those permission screens properly from now on. "Read and send your mail" for a recipe app? Yikes.'],
    lesson: {
      title: 'A sneaky app with permission to your mail',
      why: ['Apps can ask to work with your Microsoft 365 data. The "Permissions requested" screen lists what they want, and pressing Accept is called consent. Consent phishing is a trick: a harmless-looking app asks for big permissions, like reading and sending your mail.',
        'Recipe Sync Pro came from an unverified publisher and asked for Mail.Read, Mail.Send and offline_access (keep working while you\'re away). Noodle and Toffee pressed Accept, so the app could send mail as them, with no password and no MFA prompt.',
        'A new password doesn\'t fix it: the app has its own permission grant. Take its access away: delete the enterprise app (its grants go with it), or disable it and revoke its permissions. Then revoke the users\' sessions.',
        'Then stop it happening again. In Consent and permissions, let users consent only to apps from verified publishers asking for low-risk permissions, or not at all. Anything else needs an admin to say yes.'],
      words: [['Consent', 'Saying yes on a "Permissions requested" screen, which lets an app use your data.'], ['Enterprise application', 'An app that can sign people in or use data in your tenant. Also called a service principal.'],
        ['Permission grant', 'The saved "yes": which app may do what, for whom. Mail.Read and Mail.Send are delegated permissions.'], ['Verified publisher', 'A publisher whose identity Microsoft has checked. It gets a blue badge on the consent screen.'],
        ['offline_access', 'A permission that lets an app keep working when you\'re not there, with a refresh token.']],
      guiLabel: 'Microsoft Entra admin center', guiApp: 'entra',
      gui: ['Open Microsoft Entra admin center > Applications > Enterprise applications. Click Recipe Sync Pro and read its Overview (publisher) and Permissions (who said yes to what).',
        'Monitoring > Audit logs: find "Consent to application". Who, and when?',
        'Recipe Sync Pro > Properties: press Delete (its permissions go with it). Or set "Enabled for users to sign-in?" to No, Save, and revoke each permission.',
        'Leave Mochi POS and Delivery Routes alone: verified publishers, and Kiwi approved them for everyone.',
        'Enterprise applications > Consent and permissions: pick "Allow user consent for apps from verified publishers, for selected permissions" (or "Do not allow user consent"), then Save.',
        'Users > Noodle Dashwood > Revoke sessions. Same for Toffee Crumble.'],
      ps: ['# Sign in',
        "Connect-MgGraph -Scopes 'Application.ReadWrite.All','DelegatedPermissionGrant.ReadWrite.All','Policy.ReadWrite.Authorization','User.ReadWrite.All','AuditLog.Read.All'",
        '# Who let it in?',
        "Get-MgAuditLogDirectoryAudit -Filter \"activityDisplayName eq 'Consent to application'\" | Format-List",
        '# The app, and what it was given',
        "$sp = Get-MgServicePrincipal -Filter \"displayName eq 'Recipe Sync Pro'\"",
        "Get-MgOauth2PermissionGrant -Filter \"clientId eq '$($sp.Id)'\" | Format-List",
        '# Delete it (its permission grants go with it)',
        'Remove-MgServicePrincipal -ServicePrincipalId $sp.Id',
        '# From now on: only verified publishers asking for low-risk permissions',
        "Update-MgPolicyAuthorizationPolicy -DefaultUserRolePermissions @{ PermissionGrantPoliciesAssigned = @('ManagePermissionGrantsForSelf.microsoft-user-default-low') }",
        '# Sign both users out everywhere',
        'Revoke-MgUserSignInSession -UserId ndashwood@mochico.onmicrosoft.com',
        'Revoke-MgUserSignInSession -UserId tcrumble@mochico.onmicrosoft.com'],
      check: ['Get-MgServicePrincipal -All', 'Recipe Sync Pro is gone (or AccountEnabled is False and it has no permission grants left).'],
      note: 'Real tenants also switch on the admin consent workflow, so people can ask IT to approve an app instead of getting stuck. Saffron\'s team found and deleted the phishing emails the app sent.',
    },
    findings: [
      { q: 'How did Recipe Sync Pro get into Noodle\'s mailbox?', opts: ['It guessed Noodle\'s password', 'Kiwi installed it for everyone', 'Noodle pressed Accept on its "Permissions requested" screen'], a: 2,
        why: 'The audit log shows "Consent to application" by ndashwood (and later tcrumble), just for themselves (ConsentType Principal). Kiwi only approved Mochi POS and Delivery Routes.' },
      { q: 'What was the warning sign on that screen?', opts: ['An unverified publisher asking to read and send mail', 'It asked for your name', 'It had a cake picture'], a: 0,
        why: 'A recipe app has no reason to read and send your mail, and nobody had checked who made it.' },
      { q: 'Would a new password for Noodle have stopped the app?', opts: ['Yes, a new password stops everything', 'No: the app has its own permission grant, so take that away', 'Only if Noodle restarts the phone'], a: 1,
        why: 'Consent gives the app its own permission grant and tokens. Delete the app or revoke its permissions, and revoke the sessions.' },
    ],
    setup(w) { consentProblem(w); }, after(w) { consentFixed(w); },
    checks: [
      { label: 'Recipe Sync Pro can\'t reach anyone\'s mail', test: w => !E().appHasAccess(w, RSP), fail: 'Recipe Sync Pro can still read and send mail as Noodle and Toffee. Delete it, or disable it and revoke its permissions.' },
      { label: 'Users can\'t let risky apps in any more', test: w => E().consent(w).user !== 'legacy',
        fail: 'Anyone can still say yes to any app. In Consent and permissions, choose "verified publishers, for selected permissions" or "Do not allow user consent".' },
      { label: 'Mochi POS and Delivery Routes still work', test: w => ['Mochi POS', 'Delivery Routes'].every(n => { const a = E().appByName(w, n); return !!a && a.enabled && E().grants(w, a.id).length > 0; }),
        fail: w => { const bad = ['Mochi POS', 'Delivery Routes'].filter(n => { const a = E().appByName(w, n); return !(a && a.enabled && E().grants(w, a.id).length); }); return `${bad.join(' and ')} ${bad.length > 1 ? 'are' : 'is'} broken now! Those are real apps from verified publishers that Kiwi approved. The tills and the delivery vans need them.`; } },
      { label: 'Noodle and Toffee are signed out everywhere', test: (w, c) => ['ndashwood', 'tcrumble'].every(s => E().revokedSince(w, s, since(c))),
        fail: (w, c) => `Revoke the sessions of ${['ndashwood', 'tcrumble'].filter(s => !E().revokedSince(w, s, since(c))).map(s => E().dname(w, s)).join(' and ')}: everyone who said yes to the app.` },
      { label: 'Noodle and Toffee can still work', test: w => ['ndashwood', 'tcrumble'].every(s => U(w, s) && U(w, s).enabled), fail: 'Noodle or Toffee is disabled now. They were tricked, not bad! Turn the account back on.' },
    ],
    targets: ['entapp:*', 'grant:*', 'entra:consent', 'entra:user:ndashwood*', 'entra:user:tcrumble*'], verify: ['entra:apps'],
    quickFn: w => {
      const e = E(); read(w, 'entra:apps');
      return ['Enterprise applications right now:', ...e.apps(w).map(a => `   ${a.name.padEnd(18)} ${a.enabled ? 'enabled ' : 'DISABLED'}  ${a.verified ? 'verified publisher' : 'UNVERIFIED publisher'}  ${e.grants(w, a.id).length} permission grant(s)`),
        `User consent: ${e.CONSENT[e.consent(w).user]}`, ...['ndashwood', 'tcrumble'].map(s => `${e.dname(w, s)}: sessions revoked ${when(e.st(w, s).revokedAt)}`)];
    },
    chips: ['Recipe Sync Pro', 'ndashwood@mochico.onmicrosoft.com', 'tcrumble@mochico.onmicrosoft.com'],
  };

  // ---------------- the Tools guide page ----------------
  const GUIDE = {
    id: 'entra', app: 'entra', title: 'Microsoft Entra admin center',
    open: 'the <b>Microsoft Entra admin center</b> icon on DC01\'s desktop (from chapter 13). In real life it\'s the website entra.microsoft.com.',
    html: `<p><b>Microsoft Entra ID</b> is where Mochi Co.'s accounts live in the cloud, for Microsoft 365, Teams and the tills. Microsoft Entra Connect copies every AD user up to it (they show <b>On-premises sync: Yes</b>), so their names and passwords match. Change those in AD.</p>
      <ul><li><b>Users</b>: click someone for their <b>Overview</b> (Reset password, Revoke sessions), <b>Authentication methods</b> (their MFA: Authenticator app, phone, security key) and <b>Sign-in logs</b>.</li>
      <li><b>Sign-in logs</b> show every sign-in: who, which app, which client app, IP address, error code and what Conditional Access did. <b>Non-interactive</b> sign-ins are apps refreshing their tokens in the background. Error <code>50126</code> is a wrong password, <code>500121</code> a failed MFA, <code>53003</code> blocked by Conditional Access.</li>
      <li><b>Conditional Access</b> policies are if-then rules: users + target resources + conditions (like client apps), then <b>Block</b> or <b>Require MFA</b>. <b>Report-only</b> just records. <b>What If</b> shows what would happen for any user. Always exclude the break-glass account.</li>
      <li><b>Enterprise applications</b> are the apps that can use our data. <b>Permissions</b> shows who said yes to what. <b>Consent and permissions</b> decides whether users may say yes to apps by themselves.</li>
      <li><b>Audit logs</b> record every change, and who made it.</li></ul>`,
    ps: ["Connect-MgGraph -Scopes 'User.ReadWrite.All','Policy.ReadWrite.ConditionalAccess'", 'Get-MgUser -UserId hnutmeg@mochico.onmicrosoft.com | Format-List',
      "Get-MgAuditLogSignIn -Filter \"userPrincipalName eq 'ttaro@mochico.onmicrosoft.com'\"", 'Get-MgIdentityConditionalAccessPolicy', 'Revoke-MgUserSignInSession -UserId ttaro@mochico.onmicrosoft.com'],
  };

  TK.addLabel((w, id) => E().label(w, id));
  TK.addNote((w, e) => E().note(w, e));
  TK.addChapter({ n: 13, name: 'Cloud kitchen', blurb: 'Mochi Co. in the cloud: MFA, Conditional Access and sneaky apps', sticker: 'cloud', job: 'Cloud Administrator', art: ART }, [t37, t38, t39], {
    job: { emoji: 'cloud', does: 'Runs the company\'s cloud accounts and apps: how people sign in, the Conditional Access rules, and which apps may touch company data.',
      tools: 'Microsoft Entra admin center, Conditional Access, Microsoft Graph PowerShell', certs: 'Microsoft SC-300 (Identity and Access Administrator), then AZ-104 or MS-102' },
    apps: ['entra'],
    guides: [GUIDE],
  });
  window.CH13 = { LOST, NEWPHONE, RSP, MFA_ALL, MFA_ADMINS, SPRAY_IP, hazelProblem, hazelFixed, sprayProblem, sprayFixed, consentProblem, consentFixed };
})();
